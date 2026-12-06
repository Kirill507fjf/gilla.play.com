import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ItemId, ITEM_CATALOG } from '../types/game';
import { MaterialLibrary } from './materials';

export interface OreVein {
  id: number;
  itemId: ItemId;
  group: THREE.Group;
  crystalGroup: THREE.Group;
  position: THREE.Vector3;
  hp: number;
  maxHp: number;
  respawnTimer: number;
  active: boolean;
}

export interface TreasureNode {
  group: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
  baseY: number;
  color: number;
  collected: boolean;
}

export interface DoorButtonRig {
  pos: THREE.Vector3;
  spinner: THREE.Group;
  ledMat: THREE.MeshBasicMaterial;
  haloMat: THREE.MeshBasicMaterial;
}

export interface IronDoor {
  id: string;
  label: string;
  axis: 'x' | 'z';
  center: THREE.Vector3;
  width: number;
  height: number;
  leafGroup: THREE.Group;
  collider: THREE.Box3;
  buttons: DoorButtonRig[];
  doorLedMat: THREE.MeshBasicMaterial;
  isClosed: boolean;
  openProgress: number; // 1 = open, 0 = closed
  movingDir: -1 | 0 | 1;
  crushedThisCycle: Set<string>;
}

export interface ReactorValve {
  index: number;
  pos: THREE.Vector3;
  wheel: THREE.Group;
  turns: number; // 0..5
  targetRotation: number;
  ledMats: THREE.MeshBasicMaterial[];
}

export interface ReactorRig {
  center: THREE.Vector3;
  coreBeam: THREE.Mesh;
  outerRingA: THREE.Mesh;
  outerRingB: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  valves: ReactorValve[];
  cooldownUntil: number;
  statusDraw: (doneValves: number, totalValves: number, cooldownSec: number) => void;
}

export interface AtmosphericLamp {
  pos: THREE.Vector3;
  bulbMat: THREE.MeshBasicMaterial;
  coneMat: THREE.MeshBasicMaterial;
  baseColor: number;
  flickerSeed: number;
}

export interface CrusherRig {
  group: THREE.Group;
  rollerA: THREE.Mesh;
  rollerB: THREE.Mesh;
  hopperGlow: THREE.Mesh;
  triggerPos: THREE.Vector3;
  screenDraw: (status: string, progress: number, coins: number) => void;
}

export interface ShopRig {
  group: THREE.Group;
  triggerPos: THREE.Vector3;
  displayItems: THREE.Object3D[];
}

export interface StorageRig {
  group: THREE.Group;
  triggerPos: THREE.Vector3;
  secondaryPos: THREE.Vector3;
  statusLightMat: THREE.MeshBasicMaterial;
  trophyGroup: THREE.Group;
}

export interface ComputerRig {
  group: THREE.Group;
  screen: THREE.Mesh;
  drawScreen: (statusText?: string, color?: string, collected?: number, total?: number, roomInfo?: string) => void;
}

export interface CampfireSeat {
  id: string;
  pos: THREE.Vector3;
  lookAt: THREE.Vector3;
  seatHeight: number;
}

export interface CampfireRig {
  center: THREE.Vector3;
  light: THREE.PointLight;
  flames: THREE.Mesh[];
  seats: CampfireSeat[];
}

export interface ChristmasTreeRig {
  group: THREE.Group;
  star: THREE.Group;
  garlandMats: THREE.MeshBasicMaterial[];
  light: THREE.PointLight;
}

export interface WorldBuildResult {
  colliders: THREE.Box3[];
  wallColliders: THREE.Box3[];
  oreVeins: OreVein[];
  treasures: TreasureNode[];
  ironDoors: IronDoor[];
  reactor: ReactorRig;
  lamps: AtmosphericLamp[];
  crusher: CrusherRig;
  shop: ShopRig;
  storage: StorageRig;
  computer: ComputerRig;
  revivePodPos: THREE.Vector3;
  safeZoneRing: THREE.Mesh;
  safeZonePillars: THREE.Mesh[];
  mineCart: THREE.Group;
  campfire: CampfireRig;
  christmasTree: ChristmasTreeRig;
}

export const SAFE_ZONE = { x: 0, z: 31, radius: 5.4 };

export function isInSafeZone(x: number, z: number): boolean {
  const dx = x - SAFE_ZONE.x;
  const dz = z - SAFE_ZONE.z;
  return dx * dx + dz * dz < SAFE_ZONE.radius * SAFE_ZONE.radius;
}

function scaleBoxUVs(geo: THREE.BoxGeometry, w: number, h: number, d: number, tile = 4): void {
  const uv = geo.attributes.uv;
  const norm = geo.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    let sx = w;
    let sy = h;
    if (nx > 0.5) {
      sx = d;
      sy = h;
    } else if (ny > 0.5) {
      sx = w;
      sy = d;
    }
    uv.setXY(i, uv.getX(i) * (sx / tile), uv.getY(i) * (sy / tile));
  }
  uv.needsUpdate = true;
}

function makeSignTexture(title: string, subtitle: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#08101e';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 176);
  ctx.fillStyle = accent;
  ctx.font = 'bold 38px Orbitron, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 86);
  ctx.fillStyle = '#dce8ff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(subtitle, 256, 140);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildWorld(scene: THREE.Scene, mat: MaterialLibrary): WorldBuildResult {
  const colliders: THREE.Box3[] = [];
  const wallColliders: THREE.Box3[] = [];
  const lamps: AtmosphericLamp[] = [];

  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const addStaticGeo = (geo: THREE.BufferGeometry, material: THREE.Material) => {
    const list = buckets.get(material);
    if (list) list.push(geo);
    else buckets.set(material, [geo]);
  };

  const addBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    opts: { tile?: number; collider?: boolean; blocksSight?: boolean } = {}
  ) => {
    const { tile = 4, collider = true, blocksSight = false } = opts;
    const geo = new THREE.BoxGeometry(w, h, d);
    scaleBoxUVs(geo, w, h, d, tile);
    geo.translate(x, y + h / 2, z);
    addStaticGeo(geo, material);

    if (collider) {
      const b = new THREE.Box3(
        new THREE.Vector3(x - w / 2, y, z - d / 2),
        new THREE.Vector3(x + w / 2, y + h, z + d / 2)
      );
      colliders.push(b);
      if (blocksSight) wallColliders.push(b);
    }
  };

  // Atmospheric industrial hanging/ceiling lantern with light cone!
  const coneGeo = new THREE.ConeGeometry(2.6, 5.2, 12, 1, true);
  const bulbGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.28, 8);
  const addAtmosphericLamp = (x: number, y: number, z: number, colorHex: number) => {
    const cap = new THREE.BoxGeometry(0.85, 0.16, 0.85);
    cap.translate(x, y + 0.08, z);
    addStaticGeo(cap, mat.dark);

    const cage = new THREE.BoxGeometry(0.55, 0.22, 0.55);
    cage.translate(x, y - 0.12, z);
    addStaticGeo(cage, mat.reactorSteel);

    const bulbMat = new THREE.MeshBasicMaterial({ color: colorHex });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(x, y - 0.18, z);
    scene.add(bulb);

    const coneMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(x, y - 2.75, z);
    scene.add(cone);

    lamps.push({
      pos: new THREE.Vector3(x, y - 0.3, z),
      bulbMat,
      coneMat,
      baseColor: colorHex,
      flickerSeed: Math.random() * 100,
    });
  };

  // ============================================================
  // 1. GLOBAL SEALED FLOOR & OUTDOOR SNOWY COURTYARD TERRAIN
  // ============================================================
  addBox(30, -2.0, -18, 250, 2.0, 175, mat.floor, { tile: 6 });
  // Seamless snowy courtyard ground starting right past Main Entrance exit arch (z: 43..117)
  addBox(0, -1.98, 80, 108, 2.0, 74, mat.snow, { tile: 7 });

  // ============================================================
  // 2. MAIN ENTRANCE / SAFE HUB (x: -18..18, z: 14..42, height 7m)
  // ============================================================
  addBox(-18.5, 0, 28, 1.2, 7, 29, mat.concrete, { blocksSight: true });
  // East wall with doorway into Iron Mine (gap at z: 21..29, width 8m)
  addBox(18.5, 0, 17, 1.2, 7, 8, mat.concrete, { blocksSight: true });
  addBox(18.5, 0, 35.5, 1.2, 7, 13, mat.concrete, { blocksSight: true });
  addBox(18.5, 5.0, 25, 1.2, 2.0, 8, mat.concrete, { blocksSight: true });

  // Grand Festive Exit Archway leading South out to the Snowy Christmas Courtyard (gap x: -6..6, h: 5.5m)
  addBox(-12.5, 0, 42.5, 13.2, 7, 1.2, mat.concrete, { blocksSight: true });
  addBox(12.5, 0, 42.5, 13.2, 7, 1.2, mat.concrete, { blocksSight: true });
  addBox(0, 5.5, 42.5, 12.2, 1.5, 1.2, mat.concrete, { blocksSight: true });

  // Sealed wing walls along z=42.5 outside Main Entrance so courtyard cannot clip behind Bio-Lab/Cargo
  addBox(-33, 0, 42.5, 29, 7.5, 1.6, mat.mineRock, { tile: 4, blocksSight: true });
  addBox(33, 0, 42.5, 29, 7.5, 1.6, mat.mineRock, { tile: 4, blocksSight: true });

  // Outdoor Winter Courtyard Perimeter Cliff Ridges & Timber Fences (x: -46.5..46.5, z: 42.5..114.5)
  addBox(-46.8, 0, 78.5, 1.8, 6.2, 73, mat.mineRock, { tile: 5, blocksSight: true });
  addBox(46.8, 0, 78.5, 1.8, 6.2, 73, mat.mineRock, { tile: 5, blocksSight: true });
  addBox(0, 0, 114.8, 95, 6.5, 2.0, mat.mineRock, { tile: 5, blocksSight: true });
  // Snow drifts topping perimeter ridges
  addBox(-46.8, 6.2, 78.5, 2.1, 0.45, 73.4, mat.snow, { tile: 6, collider: false });
  addBox(46.8, 6.2, 78.5, 2.1, 0.45, 73.4, mat.snow, { tile: 6, collider: false });
  addBox(0, 6.5, 114.8, 95.4, 0.5, 2.3, mat.snow, { tile: 6, collider: false });

  // Courtyard Snow Steps, Parkour Hills & Festive Promenade Borders
  addBox(0, 0.01, 58, 12, 0.06, 28, mat.floor, { tile: 3, collider: false });
  addBox(-24, 0, 84, 9, 1.1, 7, mat.snow, { tile: 4 });
  addBox(-26, 1.1, 86, 5.5, 1.0, 4.5, mat.snow, { tile: 4 });
  addBox(24, 0, 84, 9, 1.1, 7, mat.snow, { tile: 4 });
  addBox(26, 1.1, 86, 5.5, 1.0, 4.5, mat.snow, { tile: 4 });
  addBox(-16, 0, 56, 5.5, 0.65, 4.5, mat.snow, { tile: 3 });
  addBox(16, 0, 56, 5.5, 0.65, 4.5, mat.snow, { tile: 3 });

  // North wall into Corridor (doorway width 8.4m: x -4.2..4.2, height 5.0m)
  addBox(-11.4, 0, 14, 14.4, 7, 1.2, mat.concrete, { blocksSight: true });
  addBox(11.4, 0, 14, 14.4, 7, 1.2, mat.concrete, { blocksSight: true });
  addBox(0, 5.0, 14, 8.4, 2.0, 1.2, mat.concrete, { blocksSight: true });
  addBox(0, 7.0, 28, 38.2, 0.5, 29, mat.ceiling, { tile: 4 });

  addAtmosphericLamp(-10, 6.85, 22, 0x60a5fa);
  addAtmosphericLamp(10, 6.85, 22, 0x60a5fa);
  addAtmosphericLamp(-10, 6.85, 35, 0xf59e0b);
  addAtmosphericLamp(10, 6.85, 35, 0xf59e0b);

  // ============================================================
  // 3. CORRIDOR (z: 0..14) & MASSIVE CENTRAL ATRIUM (x: -32..32, z: -44..0, h: 12.5m)
  // ============================================================
  addBox(-4.8, 0, 7, 1.2, 6, 14, mat.concrete, { blocksSight: true });
  addBox(4.8, 0, 7, 1.2, 6, 14, mat.concrete, { blocksSight: true });
  addBox(0, 5.8, 7, 10.8, 0.5, 14, mat.ceiling, { tile: 3 });
  addAtmosphericLamp(0, 5.65, 7, 0xf59e0b);

  // Atrium South Wall
  addBox(-18.6, 0, 0, 28, 12.5, 1.2, mat.concrete, { blocksSight: true });
  addBox(18.6, 0, 0, 28, 12.5, 1.2, mat.concrete, { blocksSight: true });
  addBox(0, 5.0, 0, 9.2, 7.5, 1.2, mat.concrete, { blocksSight: true });

  // Atrium North Wall (Reactor Gate at x: -5..5, height 5.2m)
  addBox(-19.0, 0, -44, 27.2, 12.5, 1.2, mat.concrete, { blocksSight: true });
  addBox(19.0, 0, -44, 27.2, 12.5, 1.2, mat.concrete, { blocksSight: true });
  addBox(0, 5.2, -44, 10.8, 7.3, 1.2, mat.concrete, { blocksSight: true });

  // Atrium West Wall (Bio-Lab passage at z: -26..-18)
  addBox(-32.5, 0, -9, 1.2, 12.5, 18, mat.concrete, { blocksSight: true });
  addBox(-32.5, 0, -35, 1.2, 12.5, 18, mat.concrete, { blocksSight: true });
  addBox(-32.5, 5.2, -22, 1.2, 7.3, 8, mat.concrete, { blocksSight: true });

  // Atrium East Wall (Cargo Dock passage at z: -26..-18)
  addBox(32.5, 0, -9, 1.2, 12.5, 18, mat.concrete, { blocksSight: true });
  addBox(32.5, 0, -35, 1.2, 12.5, 18, mat.concrete, { blocksSight: true });
  addBox(32.5, 5.2, -22, 1.2, 7.3, 8, mat.concrete, { blocksSight: true });
  addBox(0, 12.5, -22, 66.2, 0.5, 45.2, mat.ceiling, { tile: 5 });

  // Atrium Pillars (well-spaced for smooth monster & gorilla movement!)
  [
    [-14, -10],
    [14, -10],
    [-14, -22],
    [14, -22],
    [-14, -33],
    [14, -33],
  ].forEach(([cx, cz]) => {
    addBox(cx, 0, cz, 2.0, 12.5, 2.0, mat.concrete, { tile: 2, blocksSight: true });
  });

  // Upper Gorilla Catwalk & Double Ramps in Atrium
  addBox(0, 4.3, -38.5, 52, 0.4, 9.5, mat.metal, { tile: 3 });
  addBox(0, 4.7, -33.8, 36, 1.05, 0.18, mat.metal, { tile: 2 });
  [-22, 22].forEach((sx) => {
    const steps = 18;
    const stepH = 4.7 / steps;
    const stepD = 14 / steps;
    for (let i = 0; i < steps; i++) {
      const h = (i + 1) * stepH;
      const sz = -19 - (i + 0.5) * stepD;
      addBox(sx, 0, sz, 4.0, h, stepD + 0.05, mat.metal, { tile: 2 });
    }
  });

  [
    [-16, -8],
    [16, -8],
    [-16, -26],
    [16, -26],
    [-12, -39],
    [12, -39],
  ].forEach(([lx, lz]) => addAtmosphericLamp(lx, 12.2, lz, 0x38bdf8));

  // ============================================================
  // 4. EXPANDED BIO-LAB (x: -68..-32, z: -4..-42, h: 7.2m)
  // ============================================================
  addBox(-68.5, 0, -23, 1.2, 7.2, 39, mat.lab, { blocksSight: true });
  addBox(-50.5, 0, -4, 37.2, 7.2, 1.2, mat.lab, { blocksSight: true });
  addBox(-50.5, 0, -42, 37.2, 7.2, 1.2, mat.lab, { blocksSight: true });
  addBox(-50.5, 7.2, -23, 37.2, 0.5, 39, mat.ceiling, { tile: 4 });
  // Lab containment tanks (gorilla obstacles)
  addBox(-48, 0, -14, 3.2, 4.0, 3.2, mat.reactorSteel, { tile: 2, blocksSight: true });
  addBox(-58, 0, -28, 3.2, 4.0, 3.2, mat.reactorSteel, { tile: 2, blocksSight: true });
  addBox(-44, 0, -32, 4.5, 2.2, 2.4, mat.lab, { tile: 2 });

  addAtmosphericLamp(-40, 7.0, -12, 0x34d399);
  addAtmosphericLamp(-40, 7.0, -34, 0x34d399);
  addAtmosphericLamp(-60, 7.0, -12, 0x34d399);
  addAtmosphericLamp(-60, 7.0, -34, 0x34d399);

  // ============================================================
  // 5. EXPANDED CARGO DOCK (x: 32..68, z: -4..-42, h: 7.5m)
  // ============================================================
  addBox(68.5, 0, -23, 1.2, 7.5, 39, mat.concrete, { blocksSight: true });
  addBox(50.5, 0, -4, 37.2, 7.5, 1.2, mat.concrete, { blocksSight: true });
  addBox(50.5, 0, -42, 37.2, 7.5, 1.2, mat.concrete, { blocksSight: true });
  addBox(50.5, 7.5, -23, 37.2, 0.5, 39, mat.ceiling, { tile: 4 });

  addBox(46, 0, -13, 9.5, 3.2, 3.8, mat.hazard, { tile: 2, blocksSight: true });
  addBox(56, 0, -29, 9.5, 3.2, 3.8, mat.hazard, { tile: 2, blocksSight: true });
  addBox(42, 0, -31, 4.0, 1.8, 3.5, mat.wood, { tile: 2 });
  addAtmosphericLamp(40, 7.3, -12, 0xf59e0b);
  addAtmosphericLamp(40, 7.3, -34, 0xf59e0b);
  addAtmosphericLamp(60, 7.3, -12, 0xf59e0b);
  addAtmosphericLamp(60, 7.3, -34, 0xf59e0b);

  // ============================================================
  // 6. MASSIVE REACTOR CHAMBER (x: -32..32, z: -44..-88, h: 14m) + 10 VALVES!
  // ============================================================
  addBox(0, 0, -88.5, 65.2, 14, 1.2, mat.concrete, { blocksSight: true });
  addBox(-32.5, 0, -66, 1.2, 14, 45, mat.concrete, { blocksSight: true });
  addBox(32.5, 0, -66, 1.2, 14, 45, mat.concrete, { blocksSight: true });
  addBox(0, 14.0, -66, 66.2, 0.6, 45.2, mat.ceiling, { tile: 5 });

  // Reactor Pedestal & Upper Ring
  const reactorCenter = new THREE.Vector3(0, 0, -66);
  addBox(0, 0, -66, 7.2, 1.1, 7.2, mat.reactorSteel, { tile: 2 });
  addBox(0, 10.6, -66, 7.2, 3.4, 7.2, mat.reactorSteel, { tile: 2 });

  const coreMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.85 });
  const coreBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 9.6, 20), coreMat);
  coreBeam.position.set(0, 5.9, -66);
  scene.add(coreBeam);

  const outerRingA = new THREE.Mesh(
    new THREE.TorusGeometry(3.2, 0.18, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.9, roughness: 0.2 })
  );
  outerRingA.position.set(0, 5.9, -66);
  scene.add(outerRingA);

  const outerRingB = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.14, 10, 24),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee })
  );
  outerRingB.position.set(0, 5.9, -66);
  outerRingB.rotation.x = Math.PI / 2;
  scene.add(outerRingB);

  // Reactor Wall Status Screen (near doorway looking inward)
  const rCvs = document.createElement('canvas');
  rCvs.width = 512;
  rCvs.height = 192;
  const rCtx = rCvs.getContext('2d')!;
  const rTex = new THREE.CanvasTexture(rCvs);
  rTex.colorSpace = THREE.SRGBColorSpace;
  const rBoard = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.1), new THREE.MeshBasicMaterial({ map: rTex, side: THREE.DoubleSide }));
  rBoard.position.set(0, 7.8, -45.0);
  scene.add(rBoard);

  const statusDraw = (doneValves: number, totalValves: number, cooldownSec: number) => {
    rCtx.fillStyle = '#090e1a';
    rCtx.fillRect(0, 0, 512, 192);
    rCtx.strokeStyle = cooldownSec > 0 ? '#f43f5e' : '#38bdf8';
    rCtx.lineWidth = 6;
    rCtx.strokeRect(6, 6, 500, 180);
    rCtx.textAlign = 'center';
    if (cooldownSec > 0) {
      const m = String(Math.floor(cooldownSec / 60)).padStart(2, '0');
      const s = String(cooldownSec % 60).padStart(2, '0');
      rCtx.fillStyle = '#f43f5e';
      rCtx.font = 'bold 34px Orbitron, monospace';
      rCtx.fillText('РЕАКТОР ВЗОРВАН!', 256, 72);
      rCtx.fillStyle = '#fde047';
      rCtx.font = 'bold 40px monospace';
      rCtx.fillText(`ВОССТАНОВЛЕНИЕ: ${m}:${s}`, 256, 138);
    } else {
      rCtx.fillStyle = '#38bdf8';
      rCtx.font = 'bold 30px Orbitron, monospace';
      rCtx.fillText('РЕАКТОР СЕКТОРА 09', 256, 64);
      rCtx.fillStyle = doneValves >= totalValves ? '#f43f5e' : '#eaf2ff';
      rCtx.font = 'bold 28px monospace';
      rCtx.fillText(`КЛАПАНЫ (x5): ${doneValves} / ${totalValves}`, 256, 118);
      rCtx.fillStyle = '#94a3b8';
      rCtx.font = '18px sans-serif';
      rCtx.fillText('Закрутите все 10 клапанов по 5 раз для перегрузки', 256, 158);
    }
    rTex.needsUpdate = true;
  };
  statusDraw(0, 10, 0);

  // Build 10 Interactive Reactor Valves in a ring around the core!
  const valves: ReactorValve[] = [];
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.35 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.55, roughness: 0.35 });
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const vx = reactorCenter.x + Math.cos(ang) * 9.8;
    const vz = reactorCenter.z + Math.sin(ang) * 9.8;

    // Pipe running radially from core pedestal to valve stand
    const pipeLen = 6.5;
    const px = reactorCenter.x + Math.cos(ang) * 6.5;
    const pz = reactorCenter.z + Math.sin(ang) * 6.5;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, pipeLen, 8), pipeMat);
    pipe.position.set(px, 0.35, pz);
    pipe.rotation.z = Math.PI / 2;
    pipe.rotation.y = -ang;
    scene.add(pipe);

    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.3, 10), mat.reactorSteel);
    stand.position.set(vx, 0.65, vz);
    scene.add(stand);

    const wheel = new THREE.Group();
    wheel.position.set(vx, 1.42, vz);
    wheel.lookAt(reactorCenter.x, 1.42, reactorCenter.z);
    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.065, 8, 18), rimMat);
    wheel.add(torus);
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.06), rimMat);
      spoke.rotation.z = (s / 3) * Math.PI;
      wheel.add(spoke);
    }
    scene.add(wheel);

    // 5 LED turn pips above each valve stand
    const ledMats: THREE.MeshBasicMaterial[] = [];
    for (let p = 0; p < 5; p++) {
      const lMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
      const pip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.06), lMat);
      pip.position.set((p - 2) * 0.15, 0.62, 0);
      wheel.add(pip);
      ledMats.push(lMat);
    }

    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(vx - 0.5, 0, vz - 0.5),
        new THREE.Vector3(vx + 0.5, 1.8, vz + 0.5)
      )
    );

    valves.push({
      index: i,
      pos: new THREE.Vector3(vx, 1.35, vz),
      wheel,
      turns: 0,
      targetRotation: 0,
      ledMats,
    });
  }

  addAtmosphericLamp(-16, 13.7, -52, 0x38bdf8);
  addAtmosphericLamp(16, 13.7, -52, 0x38bdf8);
  addAtmosphericLamp(-16, 13.7, -79, 0x38bdf8);
  addAtmosphericLamp(16, 13.7, -79, 0x38bdf8);

  // ============================================================
  // 7. MUCH BIGGER IRON MINE & PROCESSING HUB (x: 18.5..124, z: -2..50)
  // ============================================================
  // Connector tunnel from Main Entrance east door (x: 18.5..29, z: 21..29)
  addBox(23.8, 0, 20.5, 11.2, 6, 1.2, mat.mineRock, { blocksSight: true });
  addBox(23.8, 0, 29.5, 11.2, 6, 1.2, mat.mineRock, { blocksSight: true });
  addBox(23.8, 6.0, 25, 11.2, 0.5, 10, mat.mineRock);

  [20, 24, 28].forEach((tx) => {
    addBox(tx, 0, 21.3, 0.45, 5.2, 0.45, mat.wood, { tile: 2 });
    addBox(tx, 0, 28.7, 0.45, 5.2, 0.45, mat.wood, { tile: 2 });
    addBox(tx, 5.2, 25, 0.5, 0.45, 7.6, mat.wood, { tile: 2 });
  });

  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 1.65),
    new THREE.MeshBasicMaterial({
      map: makeSignTexture('ЖЕЛЕЗНАЯ ШАХТА', 'Только железо · Дробилка · Магазин ▸', '#f59e0b'),
      side: THREE.DoubleSide,
    })
  );
  signMesh.position.set(17.7, 3.8, 25);
  signMesh.rotation.y = -Math.PI / 2;
  scene.add(signMesh);

  // Mine dirt floor slightly raised cleanly at y=0.01 (no z-fight)
  addBox(76, -0.1, 24, 96, 0.11, 52, mat.mineFloor, { tile: 5, collider: false });

  // Processing Hall (x: 29..56, z: 6..44, h: 9m)
  addBox(42.5, 0, 6, 28, 9, 1.4, mat.mineRock, { blocksSight: true });
  addBox(42.5, 0, 44, 28, 9, 1.4, mat.mineRock, { blocksSight: true });
  addBox(29, 0, 13.5, 1.4, 9, 15, mat.mineRock, { blocksSight: true });
  addBox(29, 0, 36.5, 1.4, 9, 15, mat.mineRock, { blocksSight: true });
  addBox(29, 6.0, 25, 1.4, 3.0, 9, mat.mineRock, { blocksSight: true });
  addBox(42.5, 9.0, 25, 28, 0.6, 39, mat.mineRock, { tile: 5 });

  // Portal 1 -> Deep Cavern 1 (gap z: 18..32 at x=56)
  addBox(56, 0, 11, 1.6, 10, 12, mat.mineRock, { blocksSight: true });
  addBox(56, 0, 39, 1.6, 10, 12, mat.mineRock, { blocksSight: true });
  addBox(56, 6.8, 25, 1.6, 3.2, 16, mat.mineRock, { blocksSight: true });

  // Deep Iron Cavern 1 (x: 56..90, z: 0..48, h: 11m)
  addBox(73, 0, 0, 35, 11, 1.6, mat.mineRock, { blocksSight: true });
  addBox(73, 0, 48, 35, 11, 1.6, mat.mineRock, { blocksSight: true });
  addBox(73, 11, 24, 35, 0.6, 49, mat.mineRock, { tile: 5 });
  addBox(66, 0, 12, 3.4, 11, 3.4, mat.mineRock, { tile: 2, blocksSight: true });
  addBox(76, 0, 34, 3.4, 11, 3.4, mat.mineRock, { tile: 2, blocksSight: true });

  // Portal 2 -> Abyssal Iron Gallery (x: 90, gap z: 16..34)
  addBox(90, 0, 8, 1.8, 12, 16, mat.mineRock, { blocksSight: true });
  addBox(90, 0, 41, 1.8, 12, 15, mat.mineRock, { blocksSight: true });
  addBox(90, 7.5, 25, 1.8, 4.5, 18, mat.mineRock, { blocksSight: true });

  // Abyssal Iron Gallery (x: 90..124, z: -2..50, h: 12m) — sealed far east wall!
  addBox(107, 0, -2, 35, 12, 1.6, mat.mineRock, { blocksSight: true });
  addBox(107, 0, 50, 35, 12, 1.6, mat.mineRock, { blocksSight: true });
  addBox(124, 0, 24, 1.8, 12, 53.6, mat.mineRock, { blocksSight: true });
  addBox(107, 12, 24, 35, 0.7, 53.6, mat.mineRock, { tile: 5 });

  // Huge Pillars & Gorilla Parkour Ledges across Deep Caverns
  addBox(102, 0, 14, 3.6, 12, 3.6, mat.mineRock, { tile: 2, blocksSight: true });
  addBox(106, 0, 35, 3.6, 12, 3.6, mat.mineRock, { tile: 2, blocksSight: true });

  addBox(62, 0, 38, 7, 1.4, 5.5, mat.mineRock, { tile: 2 });
  addBox(68, 0, 41, 7, 2.7, 5.5, mat.mineRock, { tile: 2 });
  addBox(83, 0, 9, 7, 1.6, 6, mat.mineRock, { tile: 2 });
  addBox(84, 0, 16, 6.5, 3.0, 6, mat.mineRock, { tile: 2 });
  addBox(98, 0, 42, 8, 1.8, 6, mat.mineRock, { tile: 2 });
  addBox(112, 0, 42, 8, 3.2, 6, mat.mineRock, { tile: 2 });
  addBox(116, 0, 8, 7, 2.4, 7, mat.mineRock, { tile: 2 });
  addBox(118, 0, 24, 5.5, 3.8, 8, mat.mineRock, { tile: 2 });

  // Rails running deep into Abyssal Gallery (y=0.05 so zero z-fight)
  for (let rx = 20; rx <= 114; rx += 2.2) {
    addBox(rx, 0.02, 25, 0.9, 0.07, 2.1, mat.wood, { tile: 1, collider: false });
  }
  addBox(67, 0.09, 24.2, 95, 0.1, 0.14, mat.metal, { collider: false });
  addBox(67, 0.09, 25.8, 95, 0.1, 0.14, mat.metal, { collider: false });

  [34, 46, 62, 75, 86, 98, 112].forEach((tx) => {
    addBox(tx, 0, 9, 0.6, 8.8, 0.6, mat.wood, { tile: 2 });
    addBox(tx, 0, 41, 0.6, 8.8, 0.6, mat.wood, { tile: 2 });
  });

  addAtmosphericLamp(24, 5.8, 25, 0xf59e0b);
  addAtmosphericLamp(38, 8.8, 20, 0xf59e0b);
  addAtmosphericLamp(49, 8.8, 28, 0xf59e0b);
  addAtmosphericLamp(66, 10.8, 24, 0x60a5fa);
  addAtmosphericLamp(82, 10.8, 14, 0x60a5fa);
  addAtmosphericLamp(82, 10.8, 36, 0x60a5fa);
  addAtmosphericLamp(100, 11.7, 24, 0xf59e0b);
  addAtmosphericLamp(115, 11.7, 14, 0xef4444);
  addAtmosphericLamp(115, 11.7, 36, 0xef4444);

  for (const [material, geos] of buckets.entries()) {
    if (geos.length === 0) continue;
    const merged = mergeGeometries(geos, false);
    if (merged) {
      const mesh = new THREE.Mesh(merged, material);
      mesh.receiveShadow = true;
      mesh.castShadow = material !== mat.floor && material !== mat.mineFloor && material !== mat.ceiling;
      scene.add(mesh);
    }
    geos.forEach((g) => g.dispose());
  }

  // ============================================================
  // 8. MINECART
  // ============================================================
  const mineCart = new THREE.Group();
  mineCart.position.set(59, 0.16, 25);
  const cartBody = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 1.4), mat.reactorSteel);
  cartBody.position.y = 0.65;
  mineCart.add(cartBody);
  const cartRim = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.14, 1.54), mat.hazard);
  cartRim.position.y = 1.12;
  mineCart.add(cartRim);
  const cartOrePile = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.58, 0),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.3, flatShading: true })
  );
  cartOrePile.scale.set(1.4, 0.65, 0.9);
  cartOrePile.position.y = 1.18;
  mineCart.add(cartOrePile);
  [
    [-0.65, -0.7],
    [0.65, -0.7],
    [-0.65, 0.7],
    [0.65, 0.7],
  ].forEach(([wx, wz]) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 10), mat.dark);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(wx, 0.2, wz);
    mineCart.add(wheel);
  });
  scene.add(mineCart);
  colliders.push(new THREE.Box3(new THREE.Vector3(57.7, 0, 24.1), new THREE.Vector3(60.3, 1.4, 25.9)));

  // ============================================================
  // 9. PRETTIER, BIGGER IRON BLAST DOORS WITH ROTATING BLINKING BUTTONS
  // ============================================================
  const ironDoors: IronDoor[] = [
    buildIronDoor(scene, mat, colliders, wallColliders, {
      id: 'door_corridor',
      label: 'Шлюз Коридора',
      axis: 'z',
      center: new THREE.Vector3(0, 0, 14),
      width: 8.4,
      height: 5.0,
    }),
    buildIronDoor(scene, mat, colliders, wallColliders, {
      id: 'door_mine',
      label: 'Ворота Шахты',
      axis: 'x',
      center: new THREE.Vector3(18.5, 0, 25),
      width: 8.0,
      height: 5.0,
    }),
    buildIronDoor(scene, mat, colliders, wallColliders, {
      id: 'door_reactor',
      label: 'Гермодверь Реактора',
      axis: 'z',
      center: new THREE.Vector3(0, 0, -44),
      width: 10.8,
      height: 5.2,
    }),
  ];

  // ============================================================
  // 10. CRUSHER, SHOP, VAULTS, TERMINAL, REVIVE POD
  // ============================================================
  const crusher = buildCrusherMachine(scene, mat, colliders, new THREE.Vector3(35, 0, 14));
  const shop = buildShopKiosk(scene, mat, colliders, new THREE.Vector3(48, 0, 14));
  const storage = buildStorageVaults(
    scene,
    mat,
    colliders,
    new THREE.Vector3(-4.8, 0, 32.8),
    new THREE.Vector3(41.5, 0, 11.8)
  );
  const computer = buildComputerTerminal(scene, mat, colliders);
  const revivePodPos = buildMedicalRevivePod(scene, mat, colliders, new THREE.Vector3(5.2, 0, 32.8));
  const { ring: safeZoneRing, pillars: safeZonePillars } = buildSafeZoneRing(scene, mat);

  // 28 Iron-Only Ore Veins across Processing Hall + Deep Cavern 1 + Abyssal Gallery!
  const oreVeins = buildIronOnlyVeins(scene);
  const treasures = buildTreasures(scene);

  // ============================================================
  // 11. NEW YEAR HUB CAMPFIRE, HALF-CUT LOG SEATS, FESTIVE GARLANDS & REALISTIC OUTDOOR CHRISTMAS TREE
  // ============================================================
  const campfire = buildCampfireWithLogBenches(scene, mat, colliders, new THREE.Vector3(-9.8, 0, 24.5));
  const christmasTree = buildHeroChristmasTree(scene, mat, colliders, new THREE.Vector3(0, 0, 76));
  const holidayMats = christmasTree.garlandMats;
  buildWinterFestiveDecorations(scene, mat, colliders, holidayMats);

  // Strategic real area lights (7 lights for crisp visibility indoor & outdoor + 60 FPS)
  const keyLights: Array<[number, number, number, number, number, number]> = [
    [0, 5.8, 28, 0x8cc2ff, 38, 42],
    [0, 10.8, -22, 0x7aa8ff, 54, 52],
    [-50, 6.2, -23, 0x44ffbb, 40, 44],
    [46, 7.8, 22, 0xffaa44, 52, 46],
    [76, 9.5, 24, 0x94b8e8, 56, 52],
    [108, 10.5, 24, 0xf59e0b, 56, 54],
    [0, 11, 56, 0xbae6fd, 42, 48],
  ];
  keyLights.forEach(([x, y, z, color, intensity, dist]) => {
    const pl = new THREE.PointLight(color, intensity, dist, 1.35);
    pl.position.set(x, y, z);
    scene.add(pl);
  });

  return {
    colliders,
    wallColliders,
    oreVeins,
    treasures,
    ironDoors,
    reactor: {
      center: reactorCenter,
      coreBeam,
      outerRingA,
      outerRingB,
      coreMat,
      valves,
      cooldownUntil: 0,
      statusDraw,
    },
    lamps,
    crusher,
    shop,
    storage,
    computer,
    revivePodPos,
    safeZoneRing,
    safeZonePillars,
    mineCart,
    campfire,
    christmasTree,
  };
}

function buildIronDoor(
  scene: THREE.Scene,
  mat: MaterialLibrary,
  colliders: THREE.Box3[],
  wallColliders: THREE.Box3[],
  cfg: { id: string; label: string; axis: 'x' | 'z'; center: THREE.Vector3; width: number; height: number }
): IronDoor {
  const { id, label, axis, center, width, height } = cfg;
  const thickness = 0.62;
  const leafW = axis === 'z' ? width : thickness;
  const leafD = axis === 'z' ? thickness : width;

  // Heavy outer industrial door arch pillars (adds collider & visual depth)
  const frameMat = mat.reactorSteel;
  [-1, 1].forEach((side) => {
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(axis === 'z' ? 0.55 : 0.95, height + 0.4, axis === 'z' ? 0.95 : 0.55),
      frameMat
    );
    const px = axis === 'z' ? center.x + side * (width / 2 - 0.15) : center.x;
    const pz = axis === 'z' ? center.z : center.z + side * (width / 2 - 0.15);
    pillar.position.set(px, (height + 0.4) / 2, pz);
    scene.add(pillar);
  });

  const leafGroup = new THREE.Group();
  leafGroup.position.set(center.x, height + height / 2, center.z);

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3b4859,
    roughness: 0.32,
    metalness: 0.9,
    flatShading: true,
  });
  const doorSlab = new THREE.Mesh(new THREE.BoxGeometry(leafW, height, leafD), steelMat);
  doorSlab.castShadow = true;
  doorSlab.receiveShadow = true;
  leafGroup.add(doorSlab);

  // Diagonal X-brace reinforcement ribs + glowing door LED bar on both sides
  const braceGeo = new THREE.BoxGeometry(
    axis === 'z' ? width * 0.86 : thickness + 0.08,
    0.22,
    axis === 'z' ? thickness + 0.08 : width * 0.86
  );
  [-1.1, 0, 1.1].forEach((oy) => {
    const rib = new THREE.Mesh(braceGeo, mat.dark);
    rib.position.y = oy;
    leafGroup.add(rib);
  });

  const doorLedMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  const ledGeo = new THREE.BoxGeometry(
    axis === 'z' ? width * 0.72 : thickness + 0.12,
    0.14,
    axis === 'z' ? thickness + 0.12 : width * 0.72
  );
  const ledStrip = new THREE.Mesh(ledGeo, doorLedMat);
  ledStrip.position.y = 0.55;
  leafGroup.add(ledStrip);

  // Hazard crushing blade bar at bottom
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(leafW + 0.08, 0.36, leafD + 0.08),
    mat.hazard
  );
  blade.position.y = -height / 2 + 0.18;
  leafGroup.add(blade);
  scene.add(leafGroup);

  // Floor hazard threshold plate (offset y=0.025 so zero z-fight)
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(axis === 'z' ? width : 0.85, axis === 'z' ? 0.85 : width),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(center.x, 0.025, center.z);
  scene.add(strip);

  const collider = new THREE.Box3(
    new THREE.Vector3(center.x - leafW / 2, height, center.z - leafD / 2),
    new THREE.Vector3(center.x + leafW / 2, height * 2, center.z + leafD / 2)
  );
  colliders.push(collider);
  wallColliders.push(collider);

  // Rotating + Blinking dual-side buttons!
  const buttons: DoorButtonRig[] = [];
  const postGeo = new THREE.BoxGeometry(0.36, 1.32, 0.36);

  [-1, 1].forEach((side) => {
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const bx = axis === 'z' ? center.x + (width / 2 - 0.85) * side : center.x + 1.35 * side;
    const bz = axis === 'z' ? center.z + 1.35 * side : center.z + (width / 2 - 0.85) * side;

    const post = new THREE.Mesh(postGeo, mat.dark);
    post.position.set(bx, 0.66, bz);
    scene.add(post);

    const spinner = new THREE.Group();
    spinner.position.set(bx, 1.5, bz);
    const coreBtn = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), ledMat);
    spinner.add(coreBtn);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 16), haloMat);
    spinner.add(ring);
    scene.add(spinner);

    buttons.push({
      pos: new THREE.Vector3(bx, 1.4, bz),
      spinner,
      ledMat,
      haloMat,
    });
  });

  return {
    id,
    label,
    axis,
    center,
    width,
    height,
    leafGroup,
    collider,
    buttons,
    doorLedMat,
    isClosed: false,
    openProgress: 1,
    movingDir: 0,
    crushedThisCycle: new Set<string>(),
  };
}

function buildMedicalRevivePod(
  scene: THREE.Scene,
  mat: MaterialLibrary,
  colliders: THREE.Box3[],
  pos: THREE.Vector3
): THREE.Vector3 {
  const g = new THREE.Group();
  g.position.copy(pos);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 0.35, 16), mat.metal);
  base.position.y = 0.175;
  g.add(base);

  const tube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.85, 2.2, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
  );
  tube.position.y = 1.4;
  g.add(tube);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.95, 0.3, 16), mat.reactorSteel);
  cap.position.y = 2.6;
  g.add(cap);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 0.65),
    new THREE.MeshBasicMaterial({
      map: makeSignTexture('МЕД-КАПСУЛА', 'Лечение и сборка обезьян [ E ]', '#22d3ee'),
      side: THREE.DoubleSide,
    })
  );
  sign.position.set(0, 3.1, 0);
  sign.rotation.y = Math.PI;
  g.add(sign);

  scene.add(g);
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(pos.x - 1.15, 0, pos.z - 1.15),
      new THREE.Vector3(pos.x + 1.15, 2.7, pos.z + 1.15)
    )
  );
  return new THREE.Vector3(pos.x, 1.2, pos.z - 1.1);
}

function buildCrusherMachine(
  scene: THREE.Scene,
  mat: MaterialLibrary,
  colliders: THREE.Box3[],
  pos: THREE.Vector3
): CrusherRig {
  const g = new THREE.Group();
  g.position.copy(pos);

  const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.45, 2.8), mat.hazard);
  base.position.y = 0.225;
  g.add(base);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.5, 2.4), mat.reactorSteel);
  chassis.position.y = 1.2;
  g.add(chassis);

  const hopperBack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 0.18), mat.metal);
  hopperBack.position.set(0, 2.45, -0.95);
  hopperBack.rotation.x = -0.25;
  g.add(hopperBack);

  const hopperFront = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 0.18), mat.metal);
  hopperFront.position.set(0, 2.45, 0.95);
  hopperFront.rotation.x = 0.25;
  g.add(hopperFront);

  const hopperLeft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 2.1), mat.metal);
  hopperLeft.position.set(-1.25, 2.45, 0);
  hopperLeft.rotation.z = 0.25;
  g.add(hopperLeft);

  const hopperRight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 2.1), mat.metal);
  hopperRight.position.set(1.25, 2.45, 0);
  hopperRight.rotation.z = -0.25;
  g.add(hopperRight);

  const rollerGeo = new THREE.CylinderGeometry(0.32, 0.32, 1.85, 8);
  const rollerMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.85, flatShading: true });
  const rollerA = new THREE.Mesh(rollerGeo, rollerMat);
  rollerA.rotation.z = Math.PI / 2;
  rollerA.position.set(0, 2.05, -0.34);
  g.add(rollerA);

  const rollerB = new THREE.Mesh(rollerGeo, rollerMat);
  rollerB.rotation.z = Math.PI / 2;
  rollerB.position.set(0, 2.05, 0.34);
  g.add(rollerB);

  const hopperGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.2),
    new THREE.MeshBasicMaterial({ color: 0xff9900, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
  );
  hopperGlow.rotation.x = -Math.PI / 2;
  hopperGlow.position.set(0, 2.22, 0);
  g.add(hopperGlow);

  const cvs = document.createElement('canvas');
  cvs.width = 384;
  cvs.height = 224;
  const ctx = cvs.getContext('2d')!;
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9), new THREE.MeshBasicMaterial({ map: tex }));
  screen.position.set(0, 1.32, 1.25);
  g.add(screen);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 1.0),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('ДРОБИЛКА // CRUSHER', 'Загружай железо [ E ]', '#f59e0b'), side: THREE.DoubleSide })
  );
  sign.position.set(0, 3.65, 0.85);
  g.add(sign);

  const screenDraw = (status: string, progress: number, coins: number) => {
    ctx.fillStyle = '#0c121e';
    ctx.fillRect(0, 0, 384, 224);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 372, 212);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 24px Orbitron, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('IRON CRUSHER v3', 192, 46);
    ctx.fillStyle = '#eaf2ff';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText(status, 192, 98);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(42, 124, 300, 24);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(42, 124, 300 * Math.max(0, Math.min(1, progress)), 24);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(`МОНЕТЫ: ${coins}`, 192, 188);
    tex.needsUpdate = true;
  };
  screenDraw('ГОТОВА К РАБОТЕ [E]', 0, 0);

  scene.add(g);
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(pos.x - 1.85, 0, pos.z - 1.45),
      new THREE.Vector3(pos.x + 1.85, 3.1, pos.z + 1.45)
    )
  );

  return {
    group: g,
    rollerA,
    rollerB,
    hopperGlow,
    triggerPos: new THREE.Vector3(pos.x, 1.4, pos.z + 1.6),
    screenDraw,
  };
}

function buildShopKiosk(
  scene: THREE.Scene,
  mat: MaterialLibrary,
  colliders: THREE.Box3[],
  pos: THREE.Vector3
): ShopRig {
  const g = new THREE.Group();
  g.position.copy(pos);

  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.15, 1.6), mat.wood);
  counter.position.y = 0.575;
  g.add(counter);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 1.75), mat.metal);
  counterTop.position.y = 1.22;
  g.add(counterTop);

  [-1.85, 1.85].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 0.22), mat.wood);
    post.position.set(px, 2.25, 0.65);
    g.add(post);
    const backPost = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 0.22), mat.wood);
    backPost.position.set(px, 2.25, -0.65);
    g.add(backPost);
  });

  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, 2.1), mat.reactorSteel);
  roof.position.set(0, 3.35, 0);
  roof.rotation.x = 0.12;
  g.add(roof);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 1.05),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('МАГАЗИН // SHOP', 'Кирки · Косметика · Улучшения [ E ]', '#34d399'), side: THREE.DoubleSide })
  );
  sign.position.set(0, 3.7, 0.85);
  g.add(sign);

  const displayItems: THREE.Object3D[] = [];
  const glove = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.36, 0.42),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.18 })
  );
  glove.position.set(-1.1, 1.55, 0.2);
  g.add(glove);
  displayItems.push(glove);

  const pick = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 8), mat.wood);
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.12, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4, metalness: 0.8, roughness: 0.2 })
  );
  blade.position.y = 0.3;
  pick.add(handle, blade);
  pick.position.set(0, 1.65, 0.2);
  pick.rotation.z = 0.35;
  g.add(pick);
  displayItems.push(pick);

  const hat = new THREE.Group();
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 16), mat.dark);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.38, 16), mat.dark);
  crown.position.y = 0.2;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.07, 16), new THREE.MeshBasicMaterial({ color: 0xa855f7 }));
  band.position.y = 0.08;
  hat.add(brim, crown, band);
  hat.position.set(1.1, 1.45, 0.2);
  g.add(hat);
  displayItems.push(hat);

  scene.add(g);
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(pos.x - 2.1, 0, pos.z - 0.9),
      new THREE.Vector3(pos.x + 2.1, 3.4, pos.z + 0.9)
    )
  );

  return {
    group: g,
    triggerPos: new THREE.Vector3(pos.x, 1.3, pos.z + 1.1),
    displayItems,
  };
}

function buildStorageVaults(
  scene: THREE.Scene,
  mat: MaterialLibrary,
  colliders: THREE.Box3[],
  mainPos: THREE.Vector3,
  minePos: THREE.Vector3
): StorageRig {
  const statusLightMat = new THREE.MeshBasicMaterial({ color: 0x3eff9e });
  const trophyGroup = new THREE.Group();

  const buildVaultMesh = (pos: THREE.Vector3, rotY: number, withTrophies: boolean) => {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = rotY;

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.3, 1.2), mat.reactorSteel);
    body.position.y = 1.15;
    g.add(body);

    const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.85, 0.14), mat.metal);
    door.position.set(0, 1.15, 0.64);
    g.add(door);

    const wheel = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.045, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 })
    );
    wheel.position.set(0.28, 1.15, 0.74);
    g.add(wheel);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.08), statusLightMat);
    strip.position.set(0, 2.15, 0.66);
    g.add(strip);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.65),
      new THREE.MeshBasicMaterial({ map: makeSignTexture('СЕЙФ // VAULT', 'Сохранение вещей [ E ]', '#3eff9e'), side: THREE.DoubleSide })
    );
    sign.position.set(0, 2.75, 0.25);
    g.add(sign);

    if (withTrophies) {
      trophyGroup.position.set(0, 2.35, 0);
      g.add(trophyGroup);
    }

    scene.add(g);
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(pos.x - 1.05, 0, pos.z - 0.75),
        new THREE.Vector3(pos.x + 1.05, 2.5, pos.z + 0.75)
      )
    );
    return g;
  };

  const mainVault = buildVaultMesh(mainPos, Math.PI, true);
  buildVaultMesh(minePos, 0, false);

  return {
    group: mainVault,
    triggerPos: new THREE.Vector3(mainPos.x, 1.2, mainPos.z - 0.8),
    secondaryPos: new THREE.Vector3(minePos.x, 1.2, minePos.z + 0.8),
    statusLightMat,
    trophyGroup,
  };
}

function buildComputerTerminal(
  scene: THREE.Scene,
  mat: MaterialLibrary,
  colliders: THREE.Box3[]
): ComputerRig {
  const g = new THREE.Group();
  g.position.set(0, 0, 31);

  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 1.3), mat.metal);
  desk.position.y = 1.02;
  g.add(desk);
  [-1.2, 1.2].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 1.1), mat.dark);
    leg.position.set(lx, 0.5, 0);
    g.add(leg);
  });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.32, 0.16), mat.dark);
  frame.position.set(0, 1.8, -0.34);
  g.add(frame);

  const cvs = document.createElement('canvas');
  cvs.width = 512;
  cvs.height = 340;
  const ctx = cvs.getContext('2d')!;
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.82, 1.12), new THREE.MeshBasicMaterial({ map: tex }));
  screen.position.set(0, 1.8, -0.435);
  screen.rotation.y = Math.PI;
  g.add(screen);

  const kb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.38), mat.dark);
  kb.position.set(-0.1, 1.1, 0.14);
  g.add(kb);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.92, 0.92), mat.dark);
  tower.position.set(1.65, 0.46, -0.05);
  g.add(tower);

  scene.add(g);
  colliders.push(new THREE.Box3(new THREE.Vector3(-1.95, 0, 30.3), new THREE.Vector3(1.95, 2.4, 31.7)));

  const drawScreen = (
    statusText = 'ТЕРМИНАЛ ГОТОВ',
    color = '#4da6ff',
    collected = 0,
    total = 18,
    roomInfo = 'СОЗДАТЬ КОМНАТУ / СЛУЧАЙНЫЙ СЕРВЕР'
  ) => {
    ctx.fillStyle = '#071324';
    ctx.fillRect(0, 0, 512, 340);
    ctx.strokeStyle = 'rgba(60,130,220,0.18)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 340);
      ctx.stroke();
    }
    for (let y = 0; y < 340; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#102c52';
    ctx.fillRect(0, 0, 512, 54);
    ctx.fillStyle = '#a8d4ff';
    ctx.font = 'bold 21px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('MONKEY VR — СЕРВЕР И КОМНАТЫ', 256, 34);
    ctx.fillStyle = color;
    ctx.font = 'bold 22px monospace';
    ctx.fillText(statusText, 256, 126);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(roomInfo, 256, 174);
    ctx.fillStyle = collected >= total ? '#3eff9e' : '#ffd700';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`ЭНЕРГО-ЯДРА: ${collected} / ${total}`, 256, 224);
    ctx.fillStyle = '#7ea6d4';
    ctx.font = '15px monospace';
    ctx.fillText('> Подойдите и нажмите [ E ]', 256, 276);
    tex.needsUpdate = true;
  };
  drawScreen();

  return { group: g, screen, drawScreen };
}

function buildSafeZoneRing(scene: THREE.Scene, mat: MaterialLibrary) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(SAFE_ZONE.radius - 0.14, SAFE_ZONE.radius, 48),
    mat.safeRing
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(SAFE_ZONE.x, 0.04, SAFE_ZONE.z);
  scene.add(ring);

  const fill = new THREE.Mesh(new THREE.CircleGeometry(SAFE_ZONE.radius, 48), mat.safeGlow);
  fill.rotation.x = -Math.PI / 2;
  fill.position.set(SAFE_ZONE.x, 0.025, SAFE_ZONE.z);
  scene.add(fill);

  const pillars: THREE.Mesh[] = [];
  const pGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.0, 6);
  const pMat = new THREE.MeshBasicMaterial({ color: 0x3eff9e, transparent: true, opacity: 0.45 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = new THREE.Mesh(pGeo, pMat);
    p.position.set(SAFE_ZONE.x + Math.cos(a) * SAFE_ZONE.radius, 1.0, SAFE_ZONE.z + Math.sin(a) * SAFE_ZONE.radius);
    scene.add(p);
    pillars.push(p);
  }
  return { ring, pillars };
}

function buildIronOnlyVeins(scene: THREE.Scene): OreVein[] {
  const coords: Array<[number, number, number]> = [
    [32, 0, 38],
    [51, 0, 38],
    [52, 0, 19],
    [59, 0, 9],
    [64, 0, 4],
    [71, 0, 17],
    [76, 0, 6],
    [85, 0, 29],
    [62, 1.4, 38],
    [68, 2.7, 41],
    [83, 1.6, 9],
    [72, 0, 43],
    [84, 3.0, 16],
    [86, 0, 38],
    [86, 0, 22],
    // Abyssal Iron Gallery veins (x: 92..121)
    [94, 0, 8],
    [94, 0, 39],
    [101, 0, 4],
    [104, 0, 25],
    [109, 0, 11],
    [110, 0, 44],
    [98, 1.8, 42],
    [112, 3.2, 42],
    [116, 2.4, 8],
    [118, 3.8, 24],
    [120, 0, 15],
    [120, 0, 34],
    [121, 0, 25],
  ];

  const rockBaseMat = new THREE.MeshStandardMaterial({ color: 0x2c2933, roughness: 0.92, flatShading: true });
  const rockGeo = new THREE.DodecahedronGeometry(0.95, 0);
  const nuggetGeo = new THREE.OctahedronGeometry(0.32, 0);
  const ironMat = new THREE.MeshStandardMaterial({
    color: ITEM_CATALOG.ore_iron.hex,
    emissive: 0x334155,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.88,
    flatShading: true,
  });

  return coords.map((pos, idx) => {
    const g = new THREE.Group();
    g.position.set(pos[0], pos[1], pos[2]);

    const rock = new THREE.Mesh(rockGeo, rockBaseMat);
    rock.scale.set(1.15, 0.85, 1.05);
    rock.position.y = 0.65;
    g.add(rock);

    const crystalGroup = new THREE.Group();
    for (let c = 0; c < 4; c++) {
      const sh = new THREE.Mesh(nuggetGeo, ironMat);
      const ang = (c / 4) * Math.PI * 2 + idx;
      sh.position.set(Math.cos(ang) * 0.42, 0.92 + (c % 2) * 0.22, Math.sin(ang) * 0.42);
      sh.rotation.set(Math.sin(ang) * 0.5, ang, Math.cos(ang) * 0.4);
      sh.scale.set(0.95, 1.25, 0.95);
      crystalGroup.add(sh);
    }
    g.add(crystalGroup);
    scene.add(g);

    return {
      id: idx,
      itemId: 'ore_iron',
      group: g,
      crystalGroup,
      position: new THREE.Vector3(pos[0], pos[1] + 0.8, pos[2]),
      hp: 3,
      maxHp: 3,
      respawnTimer: 0,
      active: true,
    };
  });
}

function buildTreasures(scene: THREE.Scene): TreasureNode[] {
  const coords: Array<[number, number, number]> = [
    [-14.5, 1.2, 20.5],
    [14, 1.2, 36],
    [0, 1.2, 7],
    [-26, 1.2, -10],
    [26, 1.2, -10],
    [0, 1.2, -26],
    [-15, 5.8, -38],
    [0, 5.8, -38],
    [15, 5.8, -38],
    [-62, 1.2, -36],
    [-62, 1.2, -10],
    [-46, 1.2, -22],
    [62, 1.2, -36],
    [62, 1.2, -10],
    [42, 1.2, -22],
    [-25, 1.2, -80],
    [25, 1.2, -80],
    [118, 4.9, 24],
    // Bonus Outdoor Winter Plaza Energy Cores!
    [-26, 3.1, 86],
    [26, 3.1, 86],
  ];
  const colors = [0xffd700, 0x3eff9e, 0x38d9ff, 0xff77dd];
  const coreGeo = new THREE.OctahedronGeometry(0.34, 0);
  const ringGeo = new THREE.TorusGeometry(0.5, 0.025, 6, 20);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xd0e4ff, metalness: 0.9, roughness: 0.2 });

  return coords.map(([x, y, z], idx) => {
    const col = colors[idx % 4];
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const core = new THREE.Mesh(
      coreGeo,
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.9,
        roughness: 0.15,
        metalness: 0.7,
      })
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    g.add(core, ring);
    scene.add(g);
    return { group: g, core, ring, baseY: y, color: col, collected: false };
  });
}

function buildGiftBox(x: number, y: number, z: number, sx: number, sy: number, sz: number, boxColor: number, ribbonColor: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(sx, sy, sz),
    new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.52, metalness: 0.08 })
  );
  box.position.y = sy / 2;
  g.add(box);
  const ribMat = new THREE.MeshStandardMaterial({ color: ribbonColor, roughness: 0.25, metalness: 0.65 });
  const ribA = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.03, sy + 0.025, sz * 0.18), ribMat);
  ribA.position.y = sy / 2;
  const ribB = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.18, sy + 0.025, sz + 0.03), ribMat);
  ribB.position.y = sy / 2;
  const bowL = new THREE.Mesh(new THREE.TorusGeometry(sx * 0.14, sx * 0.035, 6, 12), ribMat);
  bowL.position.set(-sx * 0.1, sy + sx * 0.08, 0);
  bowL.rotation.y = 0.5;
  const bowR = new THREE.Mesh(new THREE.TorusGeometry(sx * 0.14, sx * 0.035, 6, 12), ribMat);
  bowR.position.set(sx * 0.1, sy + sx * 0.08, 0);
  bowR.rotation.y = -0.5;
  g.add(ribA, ribB, bowL, bowR);
  return g;
}

function buildCampfireWithLogBenches(
  scene: THREE.Scene,
  mat: MaterialLibrary,
  colliders: THREE.Box3[],
  center: THREE.Vector3
): CampfireRig {
  const g = new THREE.Group();
  g.position.copy(center);

  // Ember bed
  const ashRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.05, 0.09, 14),
    new THREE.MeshStandardMaterial({ color: 0x1a1514, roughness: 0.95 })
  );
  ashRing.position.y = 0.045;
  g.add(ashRing);

  const emberDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.11, 12), mat.ember);
  emberDisc.position.y = 0.06;
  g.add(emberDisc);

  // Ring of 12 river stones
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.88, flatShading: true });
  const stoneGeo = new THREE.DodecahedronGeometry(0.24, 0);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const st = new THREE.Mesh(stoneGeo, stoneMat);
    st.position.set(Math.cos(a) * 0.96, 0.14, Math.sin(a) * 0.96);
    st.scale.set(1.15, 0.72, 0.95);
    st.rotation.y = a;
    g.add(st);
  }

  // Crossed firewood logs inside pit
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.15, 7), mat.bark);
    log.position.set(Math.cos(a) * 0.22, 0.24, Math.sin(a) * 0.22);
    log.rotation.z = Math.PI / 2 - 0.34;
    log.rotation.y = a;
    g.add(log);
  }

  // Layered animated 3D flames
  const flames: THREE.Mesh[] = [];
  const flameColors = [0xff4500, 0xff7b00, 0xffb703, 0xffe066, 0xff5400];
  const flameOffsets: Array<[number, number, number, number, number]> = [
    [0, 0.56, 0, 0.34, 0.85],
    [-0.18, 0.45, 0.14, 0.22, 0.62],
    [0.18, 0.44, -0.14, 0.22, 0.6],
    [0.12, 0.52, 0.18, 0.19, 0.58],
    [-0.14, 0.48, -0.18, 0.2, 0.55],
  ];
  flameOffsets.forEach(([fx, fy, fz, r, h], idx) => {
    const fl = new THREE.Mesh(
      new THREE.ConeGeometry(r, h, 6),
      new THREE.MeshBasicMaterial({ color: flameColors[idx], transparent: true, opacity: 0.88 })
    );
    fl.position.set(fx, fy, fz);
    g.add(fl);
    flames.push(fl);
  });

  const light = new THREE.PointLight(0xff842b, 22, 16, 1.45);
  light.position.set(center.x, 1.4, center.z);
  scene.add(light);

  scene.add(g);
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(center.x - 1.05, 0, center.z - 1.05),
      new THREE.Vector3(center.x + 1.05, 1.1, center.z + 1.05)
    )
  );

  // 4 Half-Cut Tree Log Benches arranged neatly around the fire!
  const seats: CampfireSeat[] = [];
  const logAngles = [Math.PI * 0.18, Math.PI * 0.68, Math.PI * 1.18, Math.PI * 1.68];
  const cutWoodMat = new THREE.MeshStandardMaterial({ color: 0xc2935b, roughness: 0.78 });

  logAngles.forEach((ang, idx) => {
    const dist = 2.45;
    const sx = center.x + Math.cos(ang) * dist;
    const sz = center.z + Math.sin(ang) * dist;

    const bench = new THREE.Group();
    bench.position.set(sx, 0, sz);
    bench.rotation.y = Math.atan2(center.x - sx, center.z - sz);

    // Half-cylinder split log body (curved bark underside resting on two stump chocks)
    const chockGeo = new THREE.CylinderGeometry(0.2, 0.24, 0.34, 8);
    [-0.65, 0.65].forEach((ox) => {
      const chock = new THREE.Mesh(chockGeo, mat.bark);
      chock.position.set(ox, 0.17, 0);
      bench.add(chock);
    });

    const halfBark = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 1.75, 10, 1, false, 0, Math.PI),
      mat.bark
    );
    halfBark.rotation.z = Math.PI / 2;
    halfBark.rotation.x = Math.PI;
    halfBark.position.y = 0.44;
    bench.add(halfBark);

    // Smooth sawed flat top wood grain plank
    const flatSeat = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.06, 0.62), cutWoodMat);
    flatSeat.position.y = 0.45;
    bench.add(flatSeat);

    // Sawed tree ring end caps
    [-0.88, 0.88].forEach((ox) => {
      const cap = new THREE.Mesh(new THREE.CircleGeometry(0.3, 10, Math.PI, Math.PI), cutWoodMat);
      cap.position.set(ox, 0.44, 0);
      cap.rotation.y = ox > 0 ? Math.PI / 2 : -Math.PI / 2;
      bench.add(cap);
    });

    scene.add(bench);
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(sx - 0.85, 0, sz - 0.85),
        new THREE.Vector3(sx + 0.85, 0.49, sz + 0.85)
      )
    );

    seats.push({
      id: `log_seat_${idx}`,
      pos: new THREE.Vector3(sx, 0, sz),
      lookAt: new THREE.Vector3(center.x, 0.8, center.z),
      seatHeight: 0.48,
    });
  });

  return { center, light, flames, seats };
}

function buildHeroChristmasTree(
  scene: THREE.Scene,
  mat: MaterialLibrary,
  colliders: THREE.Box3[],
  pos: THREE.Vector3
): ChristmasTreeRig {
  const g = new THREE.Group();
  g.position.copy(pos);

  // Decorative stone & snow tree planter curb
  const curb = new THREE.Mesh(
    new THREE.TorusGeometry(4.4, 0.28, 8, 28),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 })
  );
  curb.rotation.x = Math.PI / 2;
  curb.position.y = 0.16;
  g.add(curb);

  const snowMound = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.35, 0.42, 20), mat.snow);
  snowMound.position.y = 0.21;
  g.add(snowMound);

  // Solid textured trunk & flared roots
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.56, 11.2, 12), mat.bark);
  trunk.position.y = 5.6;
  trunk.castShadow = true;
  g.add(trunk);

  for (let r = 0; r < 6; r++) {
    const a = (r / 6) * Math.PI * 2;
    const root = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.3, 6), mat.bark);
    root.position.set(Math.cos(a) * 0.55, 0.42, Math.sin(a) * 0.55);
    root.rotation.z = -Math.cos(a) * 0.85;
    root.rotation.x = Math.sin(a) * 0.85;
    g.add(root);
  }

  // 8 Realistic layered spruce tiers made of overlapping tilted branch boughs + snow tips!
  const boughGeo = new THREE.ConeGeometry(0.68, 2.2, 6);
  const snowCapGeo = new THREE.ConeGeometry(0.46, 1.25, 5);
  const baubleGeo = new THREE.SphereGeometry(0.17, 10, 10);
  const baubleColors = [0xef4444, 0xfacc15, 0x38bdf8, 0xc084fc, 0x34d399];
  const baubleMats = baubleColors.map(
    (col) => new THREE.MeshStandardMaterial({ color: col, metalness: 0.88, roughness: 0.14 })
  );

  const tierCount = 8;
  for (let t = 0; t < tierCount; t++) {
    const frac = t / (tierCount - 1);
    const tierY = 1.85 + t * 1.28;
    const tierRadius = 4.35 * (1 - frac * 0.8) + 0.55;
    const spokeCount = Math.max(5, Math.round(11 - frac * 6));

    // Inner core spruce skirt so there are zero bare trunk gaps
    const coreBough = new THREE.Mesh(
      new THREE.ConeGeometry(tierRadius * 0.68, 1.85 - frac * 0.55, 9),
      t % 2 === 0 ? mat.spruceDark : mat.spruceMid
    );
    coreBough.position.y = tierY + 0.45;
    coreBough.castShadow = true;
    g.add(coreBough);

    for (let s = 0; s < spokeCount; s++) {
      const ang = (s / spokeCount) * Math.PI * 2 + t * 0.47;
      const bLenScale = (1 - frac * 0.68) * (0.9 + ((s * 7 + t) % 3) * 0.08);
      const boughPivot = new THREE.Group();
      boughPivot.position.set(0, tierY, 0);
      boughPivot.rotation.y = ang;

      const foliage = new THREE.Mesh(boughGeo, (s + t) % 2 === 0 ? mat.spruceDark : mat.spruceMid);
      foliage.scale.set(0.95 * bLenScale + 0.25, 1.05 * bLenScale + 0.35, 0.85 * bLenScale + 0.25);
      foliage.rotation.z = -Math.PI / 2 + 0.32;
      foliage.position.set(tierRadius * 0.46, -0.18, 0);
      foliage.castShadow = true;
      foliage.receiveShadow = true;
      boughPivot.add(foliage);

      // Frost snow dusting on top edge of branch
      const snowTip = new THREE.Mesh(snowCapGeo, mat.snow);
      snowTip.scale.set(0.75 * bLenScale + 0.15, 0.85 * bLenScale + 0.2, 0.52 * bLenScale + 0.12);
      snowTip.rotation.z = -Math.PI / 2 + 0.34;
      snowTip.position.set(tierRadius * 0.52, -0.02, 0);
      boughPivot.add(snowTip);

      // Shiny metallic bauble hanging under outer branch tips
      if (t < tierCount - 1 && (s + t) % 2 === 0) {
        const bauble = new THREE.Mesh(baubleGeo, baubleMats[(t + s) % baubleMats.length]);
        bauble.position.set(tierRadius * 0.86, -0.52, 0.12);
        boughPivot.add(bauble);
      }
      g.add(boughPivot);
    }
  }

  // Crown tip bough
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.75, 8), mat.spruceMid);
  crown.position.y = 11.45;
  g.add(crown);

  // Spiraling glowing multi-color festive garland bulbs around the entire tree
  const garlandMats = [
    new THREE.MeshBasicMaterial({ color: 0xff3b3b }),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    new THREE.MeshBasicMaterial({ color: 0x34d399 }),
  ];
  const bulbGeo = new THREE.SphereGeometry(0.11, 7, 7);
  const totalBulbs = 68;
  for (let b = 0; b < totalBulbs; b++) {
    const frac = b / (totalBulbs - 1);
    const angle = frac * Math.PI * 11;
    const by = 1.65 + frac * 9.5;
    const br = (4.45 * (1 - frac * 0.84) + 0.32);
    const bulb = new THREE.Mesh(bulbGeo, garlandMats[b % garlandMats.length]);
    bulb.position.set(Math.cos(angle) * br, by, Math.sin(angle) * br);
    g.add(bulb);
  }

  // Glowing 3D Golden Star Topper
  const star = new THREE.Group();
  star.position.set(0, 12.45, 0);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), starMat);
  const spikeV = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.35, 4), starMat);
  const spikeV2 = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.35, 4), starMat);
  spikeV2.rotation.x = Math.PI;
  const spikeH = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.2, 4), starMat);
  spikeH.rotation.z = Math.PI / 2;
  const spikeH2 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.2, 4), starMat);
  spikeH2.rotation.z = -Math.PI / 2;
  star.add(starCore, spikeV, spikeV2, spikeH, spikeH2);
  g.add(star);

  // Wrapped Gift Piles tucked beneath the tree branches
  const giftSpecs: Array<[number, number, number, number, number, number, number, number]> = [
    [-2.1, 1.4, 0.9, 0.7, 0.9, 0xdc2626, 0xfacc15, 0.3],
    [2.2, 1.3, 1.0, 0.85, 0.95, 0x2563eb, 0xffffff, -0.4],
    [0.8, -2.3, 0.85, 0.65, 0.8, 0x16a34a, 0xf43f5e, 0.6],
    [-1.4, -2.1, 1.1, 0.75, 0.9, 0x9333ea, 0xfbbf24, -0.2],
    [1.6, 2.4, 0.75, 0.55, 0.75, 0xf59e0b, 0xef4444, 0.8],
    [-2.7, -0.6, 0.8, 0.6, 0.8, 0x0891b2, 0xfef08a, 0.1],
    [0.2, 2.8, 0.95, 0.7, 0.85, 0xe11d48, 0xfde047, -0.5],
    [-0.9, 2.6, 0.65, 0.5, 0.65, 0x10b981, 0xffffff, 0.4],
  ];
  giftSpecs.forEach(([gx, gz, sx, sy, sz, bc, rc, rot]) => {
    g.add(buildGiftBox(gx, 0.35, gz, sx, sy, sz, bc, rc, rot));
  });

  const light = new THREE.PointLight(0xffd275, 62, 44, 1.25);
  light.position.set(pos.x, 7.2, pos.z);
  scene.add(light);

  scene.add(g);
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(pos.x - 1.4, 0, pos.z - 1.4),
      new THREE.Vector3(pos.x + 1.4, 12.0, pos.z + 1.4)
    )
  );

  return { group: g, star, garlandMats, light };
}

function buildSpruceTreeSmall(mat: MaterialLibrary, x: number, z: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 2.2, 7), mat.bark);
  trunk.position.y = 1.1;
  g.add(trunk);

  const layers = [
    { y: 2.2, r: 1.9, h: 2.3 },
    { y: 3.6, r: 1.5, h: 2.1 },
    { y: 4.9, r: 1.05, h: 1.85 },
    { y: 6.0, r: 0.62, h: 1.4 },
  ];
  layers.forEach((l, i) => {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(l.r, l.h, 7),
      i % 2 === 0 ? mat.spruceDark : mat.spruceMid
    );
    cone.position.y = l.y;
    cone.rotation.y = i * 0.4;
    g.add(cone);

    const snowCap = new THREE.Mesh(new THREE.ConeGeometry(l.r * 0.62, l.h * 0.42, 7), mat.snow);
    snowCap.position.y = l.y + l.h * 0.3;
    g.add(snowCap);
  });

  return g;
}

function buildSnowman(mat: MaterialLibrary, x: number, z: number, rotY: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10), mat.snow);
  b1.position.y = 0.6;
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), mat.snow);
  b2.position.y = 1.5;
  const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 10), mat.snow);
  b3.position.y = 2.18;
  g.add(b1, b2, b3);

  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 });
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 6, 14), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.9;
  g.add(scarf);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.06, 0.34, 6),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 2.18, 0.44);
  g.add(nose);

  const coalMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  [-0.11, 0.11].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), coalMat);
    eye.position.set(ex, 2.27, 0.3);
    g.add(eye);
  });

  // Top hat
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.05, 12), hatMat);
  brim.position.y = 2.48;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.42, 12), hatMat);
  top.position.y = 2.7;
  g.add(brim, top);

  return g;
}

function buildWinterFestiveDecorations(
  scene: THREE.Scene,
  mat: MaterialLibrary,
  colliders: THREE.Box3[],
  garlandMats: THREE.MeshBasicMaterial[]
): void {
  const bulbGeo = new THREE.SphereGeometry(0.09, 6, 6);

  // 1. Indoor Main Entrance New Year Ceiling & Exit Arch Garlands
  const addStringGarland = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, count: number, sag = 0.55) => {
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const x = x1 + (x2 - x1) * t;
      const z = z1 + (z2 - z1) * t;
      const y = y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * sag;
      const b = new THREE.Mesh(bulbGeo, garlandMats[i % garlandMats.length]);
      b.position.set(x, y, z);
      scene.add(b);
    }
  };

  addStringGarland(-16, 6.2, 18, 16, 6.2, 18, 18, 0.8);
  addStringGarland(-16, 6.2, 29, 16, 6.2, 29, 18, 0.8);
  addStringGarland(-16, 6.2, 39, 16, 6.2, 39, 18, 0.8);
  addStringGarland(-5.8, 5.2, 42.9, 5.8, 5.2, 42.9, 14, 0.45);

  // Exit Arch Festive Spruce Wreath Sign
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 1.4),
    new THREE.MeshBasicMaterial({
      map: makeSignTexture('НОВОГОДНЯЯ ПЛОЩАДЬ', 'Выход на улицу · Большая Ёлка · Снег ▾', '#34d399'),
      side: THREE.DoubleSide,
    })
  );
  exitSign.position.set(0, 6.1, 41.75);
  exitSign.rotation.y = Math.PI;
  scene.add(exitSign);

  // Indoor Gift Stacks near Safe Zone Terminal
  scene.add(buildGiftBox(-2.9, 0, 32.0, 0.75, 0.55, 0.75, 0xdc2626, 0xfacc15, 0.25));
  scene.add(buildGiftBox(2.8, 0, 32.1, 0.8, 0.6, 0.7, 0x2563eb, 0xfde047, -0.35));

  // 2. Outdoor Spruce Forest Framing Perimeter (natural snowy woodland look!)
  const treeCoords: Array<[number, number, number]> = [
    [-41, 48, 1.15],
    [-42, 60, 1.3],
    [-40, 74, 1.2],
    [-42, 88, 1.35],
    [-41, 104, 1.25],
    [41, 48, 1.2],
    [42, 62, 1.35],
    [40, 76, 1.15],
    [42, 92, 1.3],
    [41, 106, 1.25],
    [-30, 108, 1.35],
    [-16, 109, 1.25],
    [0, 110, 1.4],
    [16, 109, 1.25],
    [30, 108, 1.35],
    [-28, 50, 1.05],
    [28, 50, 1.1],
    [-32, 68, 1.15],
    [32, 68, 1.1],
  ];
  treeCoords.forEach(([tx, tz, sc]) => {
    scene.add(buildSpruceTreeSmall(mat, tx, tz, sc));
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(tx - 0.85 * sc, 0, tz - 0.85 * sc),
        new THREE.Vector3(tx + 0.85 * sc, 4.5, tz + 0.85 * sc)
      )
    );
  });

  // 3. Three Outdoor Snowmen cheering by the Winter Courtyard
  const snowmenCoords: Array<[number, number, number]> = [
    [-8.2, 52, 0.45],
    [8.2, 52, -0.45],
    [11.5, 78, -0.9],
  ];
  snowmenCoords.forEach(([sx, sz, rot]) => {
    scene.add(buildSnowman(mat, sx, sz, rot));
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(sx - 0.7, 0, sz - 0.7),
        new THREE.Vector3(sx + 0.7, 2.5, sz + 0.7)
      )
    );
  });

  // 4. Festive Street Lamps along the Promenade to the Christmas Tree
  const postMat = mat.dark;
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffdf8e });
  [
    [-7, 50],
    [7, 50],
    [-7, 63],
    [7, 63],
    [-12, 76],
    [12, 76],
    [-9, 92],
    [9, 92],
  ].forEach(([lx, lz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 4.6, 8), postMat);
    pole.position.set(lx, 2.3, lz);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), lanternMat);
    globe.position.set(lx, 4.75, lz);
    scene.add(pole, globe);
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(lx - 0.25, 0, lz - 0.25),
        new THREE.Vector3(lx + 0.25, 4.8, lz + 0.25)
      )
    );
  });
}
