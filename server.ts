import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const portFlagIdx = process.argv.indexOf('--port');
const cliPort = portFlagIdx !== -1 ? Number(process.argv[portFlagIdx + 1]) : NaN;
const PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : Number(process.env.PORT || 3000);
const REACTOR_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes
const VALVE_COUNT = 10;
const MAX_VALVE_TURNS = 5;

interface PlayerPayload {
  id: string;
  name: string;
  device: string;
  bodyColorHex: number;
  leftArmColorHex: number | null;
  rightArmColorHex: number | null;
  leftArmAttached: boolean;
  rightArmAttached: boolean;
  armLengthScale: number;
  pickaxeTier: 'none' | 'iron' | 'diamond';
  hasFlashlight: boolean;
  flashlightOn: boolean;
  flashlightHand: 'left' | 'right';
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  talking: boolean;
  alive: boolean;
  swingPhase: number;
}

interface SharedDrop {
  id: string;
  kind: 'arm' | 'half_upper' | 'half_lower' | 'pickaxe_iron' | 'pickaxe_diamond' | 'flashlight';
  colorHex: number;
  colorCss: string;
  ownerName: string;
  x: number;
  y: number;
  z: number;
}

interface RoomState {
  code: string;
  isPublic: boolean;
  clients: Map<string, { ws: WebSocket; player: PlayerPayload }>;
  doors: Record<string, boolean>;
  reactorValves: number[];
  reactorCooldownUntil: number;
  drops: Map<string, SharedDrop>;
}

const rooms = new Map<string, RoomState>();

function createRoomCode(): string {
  for (let i = 0; i < 40; i++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  return String(Math.floor(1000 + Math.random() * 9000));
}

function createRoom(code: string, isPublic: boolean): RoomState {
  const room: RoomState = {
    code,
    isPublic,
    clients: new Map(),
    doors: {
      door_corridor: false,
      door_mine: false,
      door_reactor: false,
    },
    reactorValves: new Array<number>(VALVE_COUNT).fill(0),
    reactorCooldownUntil: 0,
    drops: new Map(),
  };
  rooms.set(code, room);
  return room;
}

function sendJson(ws: WebSocket, msg: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(room: RoomState, msg: Record<string, unknown>, excludeId?: string): void {
  const raw = JSON.stringify(msg);
  for (const [id, entry] of room.clients.entries()) {
    if (id !== excludeId && entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(raw);
    }
  }
}

function sanitizePlayer(id: string, input: unknown): PlayerPayload {
  const p = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const clampNum = (v: unknown, min: number, max: number, fallback: number) => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
    return Math.max(min, Math.min(max, n));
  };
  const tier = p.pickaxeTier === 'diamond' || p.pickaxeTier === 'iron' ? p.pickaxeTier : 'none';
  return {
    id,
    name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 20) : `Горилла-${id.slice(0, 4)}`,
    device: typeof p.device === 'string' ? p.device.slice(0, 16) : 'desktop',
    bodyColorHex: typeof p.bodyColorHex === 'number' && Number.isFinite(p.bodyColorHex) ? p.bodyColorHex : 0x3b2f2c,
    leftArmColorHex: typeof p.leftArmColorHex === 'number' && Number.isFinite(p.leftArmColorHex) ? p.leftArmColorHex : null,
    rightArmColorHex: typeof p.rightArmColorHex === 'number' && Number.isFinite(p.rightArmColorHex) ? p.rightArmColorHex : null,
    leftArmAttached: p.leftArmAttached !== false,
    rightArmAttached: p.rightArmAttached !== false,
    armLengthScale: clampNum(p.armLengthScale, 0.5, 4, 1),
    pickaxeTier: tier,
    hasFlashlight: p.hasFlashlight !== false,
    flashlightOn: Boolean(p.flashlightOn),
    flashlightHand: p.flashlightHand === 'right' ? 'right' : 'left',
    x: clampNum(p.x, -180, 220, 0),
    y: clampNum(p.y, -20, 60, 0),
    z: clampNum(p.z, -180, 180, 22),
    yaw: clampNum(p.yaw, -100, 100, Math.PI),
    pitch: clampNum(p.pitch, -2, 2, 0),
    talking: Boolean(p.talking),
    alive: p.alive !== false,
    swingPhase: clampNum(p.swingPhase, -10000, 10000, 0),
  };
}

function serializeRoomJoin(room: RoomState, selfId: string) {
  return {
    type: 'room:joined',
    code: room.code,
    selfId,
    isPublic: room.isPublic,
    players: Array.from(room.clients.values()).map((c) => c.player),
    doors: room.doors,
    reactorValves: room.reactorValves,
    reactorCooldownUntil: room.reactorCooldownUntil,
    drops: Array.from(room.drops.values()),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });

  server.on('error', (err) => {
    console.error('HTTP server error:', err);
  });
  wss.on('error', (err) => {
    console.error('WebSocket server error:', err);
  });

  wss.on('connection', (ws) => {
    const clientId = crypto.randomUUID().slice(0, 8);
    let currentRoom: RoomState | null = null;
    let lastHitAt = 0;

    const leaveCurrentRoom = () => {
      if (!currentRoom) return;
      currentRoom.clients.delete(clientId);
      broadcast(currentRoom, { type: 'player:left', id: clientId });
      if (currentRoom.clients.size === 0 && currentRoom.reactorCooldownUntil <= Date.now()) {
        rooms.delete(currentRoom.code);
      }
      currentRoom = null;
    };

    const joinRoom = (room: RoomState, rawPlayer: unknown) => {
      leaveCurrentRoom();
      const player = sanitizePlayer(clientId, rawPlayer);
      room.clients.set(clientId, { ws, player });
      currentRoom = room;
      sendJson(ws, serializeRoomJoin(room, clientId));
      broadcast(room, { type: 'player:joined', player }, clientId);
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = msg.type;
      if (typeof type !== 'string') return;

      if (type === 'room:create') {
        const isPublic = msg.isPublic !== false;
        const code = createRoomCode();
        const room = createRoom(code, isPublic);
        joinRoom(room, msg.player);
        return;
      }

      if (type === 'room:join') {
        const code = typeof msg.code === 'string' ? msg.code.trim().slice(0, 6) : '';
        if (!/^\d{4}$/.test(code)) {
          sendJson(ws, { type: 'room:error', message: 'Введите 4-значный цифровой код комнаты' });
          return;
        }
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: `Комната ${code} не найдена` });
          return;
        }
        if (room.clients.size >= 16) {
          sendJson(ws, { type: 'room:error', message: 'Комната переполнена (макс. 16 игроков)' });
          return;
        }
        joinRoom(room, msg.player);
        return;
      }

      if (type === 'room:random') {
        let target: RoomState | null = null;
        for (const r of rooms.values()) {
          if (r.isPublic && r.clients.size > 0 && r.clients.size < 16 && r !== currentRoom) {
            target = r;
            break;
          }
        }
        if (!target) {
          target = createRoom(createRoomCode(), true);
        }
        joinRoom(target, msg.player);
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom();
        sendJson(ws, { type: 'room:left' });
        return;
      }

      if (!currentRoom) return;

      if (type === 'player:state') {
        const entry = currentRoom.clients.get(clientId);
        if (!entry) return;
        entry.player = sanitizePlayer(clientId, msg.player);
        broadcast(currentRoom, { type: 'player:state', player: entry.player }, clientId);
        return;
      }

      if (type === 'door:toggle') {
        const doorId = typeof msg.doorId === 'string' ? msg.doorId : '';
        if (!Object.prototype.hasOwnProperty.call(currentRoom.doors, doorId)) return;
        currentRoom.doors[doorId] = !currentRoom.doors[doorId];
        broadcast(currentRoom, {
          type: 'door:state',
          doorId,
          isClosed: currentRoom.doors[doorId],
          actorId: clientId,
        });
        return;
      }

      if (type === 'reactor:turn_valve') {
        const idx = typeof msg.valveIndex === 'number' ? Math.floor(msg.valveIndex) : -1;
        if (idx < 0 || idx >= VALVE_COUNT) return;
        const now = Date.now();
        if (currentRoom.reactorCooldownUntil > now) {
          sendJson(ws, {
            type: 'reactor:state',
            reactorValves: currentRoom.reactorValves,
            reactorCooldownUntil: currentRoom.reactorCooldownUntil,
            explodedNow: false,
          });
          return;
        }
        if (currentRoom.reactorValves[idx] < MAX_VALVE_TURNS) {
          currentRoom.reactorValves[idx]++;
        }
        const allReady = currentRoom.reactorValves.every((v) => v >= MAX_VALVE_TURNS);
        let explodedNow = false;
        if (allReady) {
          explodedNow = true;
          currentRoom.reactorCooldownUntil = now + REACTOR_COOLDOWN_MS;
          currentRoom.reactorValves.fill(0);
        }
        broadcast(currentRoom, {
          type: 'reactor:state',
          valveIndex: idx,
          reactorValves: currentRoom.reactorValves,
          reactorCooldownUntil: currentRoom.reactorCooldownUntil,
          explodedNow,
          actorId: clientId,
        });
        return;
      }

      if (type === 'drop:spawn') {
        const d = (typeof msg.drop === 'object' && msg.drop !== null ? msg.drop : null) as Record<string, unknown> | null;
        if (!d || typeof d.id !== 'string') return;
        const id = d.id.slice(0, 48);
        if (currentRoom.drops.has(id) || currentRoom.drops.size > 60) return;
        const validKind =
          d.kind === 'arm' ||
          d.kind === 'half_upper' ||
          d.kind === 'half_lower' ||
          d.kind === 'pickaxe_iron' ||
          d.kind === 'pickaxe_diamond' ||
          d.kind === 'flashlight'
            ? d.kind
            : 'arm';
        const drop: SharedDrop = {
          id,
          kind: validKind,
          colorHex: typeof d.colorHex === 'number' ? d.colorHex : 0x94a3b8,
          colorCss: typeof d.colorCss === 'string' ? d.colorCss.slice(0, 16) : '#94a3b8',
          ownerName: typeof d.ownerName === 'string' ? d.ownerName.slice(0, 24) : 'Игрок',
          x: typeof d.x === 'number' ? d.x : 0,
          y: typeof d.y === 'number' ? d.y : 0.3,
          z: typeof d.z === 'number' ? d.z : 0,
        };
        currentRoom.drops.set(id, drop);
        broadcast(currentRoom, { type: 'drop:spawn', drop }, clientId);
        return;
      }

      if (type === 'drop:take') {
        const dropId = typeof msg.dropId === 'string' ? msg.dropId.slice(0, 48) : '';
        if (currentRoom.drops.delete(dropId)) {
          broadcast(currentRoom, { type: 'drop:take', dropId, actorId: clientId });
        }
        return;
      }

      if (type === 'player:hit') {
        const now = Date.now();
        if (now - lastHitAt < 220) return;
        lastHitAt = now;
        const targetId = typeof msg.targetId === 'string' ? msg.targetId.slice(0, 16) : '';
        if (!targetId || targetId === clientId) return;
        const target = currentRoom.clients.get(targetId);
        const attacker = currentRoom.clients.get(clientId);
        if (!target || !attacker) return;
        const clampVal = (v: unknown, min: number, max: number, fb: number) => {
          const n = typeof v === 'number' && Number.isFinite(v) ? v : fb;
          return Math.max(min, Math.min(max, n));
        };
        const damage = Math.round(clampVal(msg.damage, 1, 100, 30));
        const knockX = clampVal(msg.knockX, -24, 24, 0);
        const knockY = clampVal(msg.knockY, 0, 18, 4);
        const knockZ = clampVal(msg.knockZ, -24, 24, 0);
        sendJson(target.ws, {
          type: 'player:hit',
          fromId: clientId,
          fromName: attacker.player.name,
          damage,
          knockX,
          knockY,
          knockZ,
        });
        broadcast(currentRoom, { type: 'player:hit_fx', targetId, fromId: clientId });
        return;
      }

      if (type === 'rtc:signal') {
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const peer = currentRoom.clients.get(targetId);
        if (peer) {
          sendJson(peer.ws, { type: 'rtc:signal', fromId: clientId, signal: msg.signal });
        }
      }
    });

    ws.on('close', leaveCurrentRoom);
    ws.on('error', leaveCurrentRoom);
  });

  if (process.env.NODE_ENV !== 'production') {
    // HMR is disabled in AI Studio: serve /@vite/client with style helpers only
    // and no HMR WebSocket so clients never throw WebSocket connection errors.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheets = new Map();
export function createHotContext() {
  return {
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function updateStyle(id, content) {
  let style = sheets.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheets.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheets.get(id);
  if (style) {
    style.remove();
    sheets.delete(id);
  }
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`MONKEY VR server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
