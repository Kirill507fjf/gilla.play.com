import { MultiplayerSnapshot, RemotePlayerState, SharedDropPayload } from '../types/game';

export interface PlayerHitPayload {
  fromId: string;
  fromName: string;
  damage: number;
  knockX: number;
  knockY: number;
  knockZ: number;
}

export interface MultiplayerCallbacks {
  onSnapshot: (snap: MultiplayerSnapshot) => void;
  onDoorSync: (doorId: string, isClosed: boolean) => void;
  onReactorSync: (valves: number[], cooldownUntil: number, explodedNow: boolean) => void;
  onDropSpawn: (drop: SharedDropPayload) => void;
  onDropTake: (dropId: string) => void;
  onPlayerHit?: (hit: PlayerHitPayload) => void;
  onPlayerHitFx?: (targetId: string) => void;
  onPlayerLeft: (id: string) => void;
  onToast: (msg: string, dur?: number) => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private cb: MultiplayerCallbacks;
  private connected = false;
  private roomCode: string | null = null;
  private selfId: string | null = null;
  private players = new Map<string, RemotePlayerState>();
  private errorMsg: string | null = null;

  // Voice Chat (WebRTC audio mesh)
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private remoteAudios = new Map<string, HTMLAudioElement>();
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private voiceData: Uint8Array<ArrayBuffer> | null = null;
  private voiceMuted = false;
  private voiceActive = false;
  private lastSendAt = 0;

  constructor(cb: MultiplayerCallbacks) {
    this.cb = cb;
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private ensureSocket(): Promise<WebSocket> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(this.ws);
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      try {
        const ws = new WebSocket(this.getWsUrl());
        const timeout = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          try {
            ws.close();
          } catch {
            // ignore
          }
          reject(new Error('Сервер не отвечает (для онлайн-комнат запустите Node.js сервер)'));
        }, 4000);

        ws.onopen = () => {
          clearTimeout(timeout);
          this.ws = ws;
          this.connected = true;
          this.errorMsg = null;
          this.emitSnapshot();
          if (!settled) {
            settled = true;
            resolve(ws);
          }
        };

        ws.onmessage = (ev) => {
          this.handleMessage(String(ev.data));
        };

        ws.onclose = () => {
          clearTimeout(timeout);
          this.connected = false;
          this.ws = null;
          this.cleanupAllPeers();
          this.emitSnapshot();
          if (!settled) {
            settled = true;
            reject(new Error('Онлайн-сервер недоступен (работает локальный режим)'));
          }
        };

        ws.onerror = () => {
          clearTimeout(timeout);
          this.errorMsg = 'Онлайн-сервер недоступен (работает локальный режим)';
          this.emitSnapshot();
          if (!settled) {
            settled = true;
            reject(new Error(this.errorMsg));
          }
        };
      } catch (e) {
        if (!settled) {
          settled = true;
          reject(e);
        }
      }
    });
  }

  private async ensureVoiceMic(): Promise<void> {
    if (this.localStream) return;
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      this.localStream = stream;
      this.voiceActive = true;
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !this.voiceMuted;
      });

      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.audioCtx = new AC();
        const src = this.audioCtx.createMediaStreamSource(stream);
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 256;
        src.connect(this.analyser);
        this.voiceData = new Uint8Array(this.analyser.frequencyBinCount);
      }

      // Add tracks to any existing peer connections
      for (const pc of this.peers.values()) {
        stream.getTracks().forEach((tr) => pc.addTrack(tr, stream));
      }
      this.emitSnapshot();
    } catch {
      this.voiceActive = false;
      this.cb.onToast('Микрофон не разрешён — вы слышите игроков, но вас не слышно', 3000);
      this.emitSnapshot();
    }
  }

  public isTalkingNow(): boolean {
    if (this.voiceMuted || !this.analyser || !this.voiceData) return false;
    this.analyser.getByteTimeDomainData(this.voiceData);
    let sum = 0;
    for (let i = 0; i < this.voiceData.length; i++) {
      const v = (this.voiceData[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / this.voiceData.length) > 0.03;
  }

  public setVoiceMuted(muted: boolean): void {
    this.voiceMuted = muted;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
    this.emitSnapshot();
  }

  public toggleVoiceMute(): boolean {
    this.setVoiceMuted(!this.voiceMuted);
    return this.voiceMuted;
  }

  public async createRoom(player: Omit<RemotePlayerState, 'id'>): Promise<void> {
    try {
      const ws = await this.ensureSocket();
      await this.ensureVoiceMic();
      ws.send(JSON.stringify({ type: 'room:create', isPublic: true, player }));
    } catch {
      this.cb.onToast('Не удалось подключиться к онлайн-серверу', 2800);
    }
  }

  public async joinRoom(code: string, player: Omit<RemotePlayerState, 'id'>): Promise<void> {
    try {
      const ws = await this.ensureSocket();
      await this.ensureVoiceMic();
      ws.send(JSON.stringify({ type: 'room:join', code, player }));
    } catch {
      this.cb.onToast('Не удалось подключиться к комнате', 2800);
    }
  }

  public async joinRandomServer(player: Omit<RemotePlayerState, 'id'>): Promise<void> {
    try {
      const ws = await this.ensureSocket();
      await this.ensureVoiceMic();
      ws.send(JSON.stringify({ type: 'room:random', player }));
    } catch {
      this.cb.onToast('Не удалось подключиться к случайному серверу', 2800);
    }
  }

  public leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:leave' }));
    }
    this.roomCode = null;
    this.players.clear();
    this.cleanupAllPeers();
    this.emitSnapshot();
  }

  public sendPlayerState(player: Omit<RemotePlayerState, 'id'>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.roomCode) return;
    const now = performance.now();
    if (now - this.lastSendAt < 55) return; // ~18 Hz
    this.lastSendAt = now;
    this.ws.send(JSON.stringify({ type: 'player:state', player }));
  }

  public sendDoorToggle(doorId: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.roomCode) return;
    this.ws.send(JSON.stringify({ type: 'door:toggle', doorId }));
  }

  public sendTurnValve(valveIndex: number): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.roomCode) return;
    this.ws.send(JSON.stringify({ type: 'reactor:turn_valve', valveIndex }));
  }

  public sendDropSpawn(drop: SharedDropPayload): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.roomCode) return;
    this.ws.send(JSON.stringify({ type: 'drop:spawn', drop }));
  }

  public sendDropTake(dropId: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.roomCode) return;
    this.ws.send(JSON.stringify({ type: 'drop:take', dropId }));
  }

  public sendPlayerHit(
    targetId: string,
    damage: number,
    knockX: number,
    knockY: number,
    knockZ: number
  ): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.roomCode) return;
    this.ws.send(
      JSON.stringify({
        type: 'player:hit',
        targetId,
        damage,
        knockX,
        knockY,
        knockZ,
      })
    );
  }

  public getRemotePlayers(): RemotePlayerState[] {
    return Array.from(this.players.values());
  }

  public getSnapshot(): MultiplayerSnapshot {
    return {
      connected: this.connected,
      roomCode: this.roomCode,
      selfId: this.selfId,
      playerCount: this.players.size + (this.roomCode ? 1 : 0),
      voiceActive: this.voiceActive,
      voiceMuted: this.voiceMuted,
      error: this.errorMsg,
      players: Array.from(this.players.values()),
    };
  }

  private emitSnapshot(): void {
    this.cb.onSnapshot(this.getSnapshot());
  }

  private handleMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = msg.type;
    if (type === 'room:error') {
      this.errorMsg = String(msg.message || 'Ошибка комнаты');
      this.cb.onToast(this.errorMsg, 3000);
      this.emitSnapshot();
      return;
    }

    if (type === 'room:joined') {
      this.roomCode = String(msg.code || '');
      this.selfId = String(msg.selfId || '');
      this.errorMsg = null;
      this.players.clear();
      this.cleanupAllPeers();

      const list = Array.isArray(msg.players) ? (msg.players as RemotePlayerState[]) : [];
      for (const p of list) {
        if (p.id !== this.selfId) {
          this.players.set(p.id, p);
          void this.connectPeer(p.id);
        }
      }

      const doors = (msg.doors || {}) as Record<string, boolean>;
      for (const [doorId, isClosed] of Object.entries(doors)) {
        this.cb.onDoorSync(doorId, Boolean(isClosed));
      }

      if (Array.isArray(msg.reactorValves)) {
        this.cb.onReactorSync(
          msg.reactorValves as number[],
          Number(msg.reactorCooldownUntil || 0),
          false
        );
      }

      if (Array.isArray(msg.drops)) {
        for (const d of msg.drops as SharedDropPayload[]) {
          this.cb.onDropSpawn(d);
        }
      }

      this.cb.onToast(`Вы в комнате ${this.roomCode} · Голосовой чат включён`, 3000);
      this.emitSnapshot();
      return;
    }

    if (type === 'room:left') {
      this.roomCode = null;
      this.players.clear();
      this.cleanupAllPeers();
      this.emitSnapshot();
      return;
    }

    if (type === 'player:joined') {
      const p = msg.player as RemotePlayerState;
      if (p && p.id !== this.selfId) {
        this.players.set(p.id, p);
        void this.connectPeer(p.id);
        this.cb.onToast(`${p.name} (${p.device}) зашёл на сервер`, 2200);
        this.emitSnapshot();
      }
      return;
    }

    if (type === 'player:left') {
      const id = String(msg.id || '');
      this.players.delete(id);
      this.closePeer(id);
      this.cb.onPlayerLeft(id);
      this.emitSnapshot();
      return;
    }

    if (type === 'player:state') {
      const p = msg.player as RemotePlayerState;
      if (p && p.id !== this.selfId) {
        this.players.set(p.id, p);
      }
      return;
    }

    if (type === 'door:state') {
      this.cb.onDoorSync(String(msg.doorId || ''), Boolean(msg.isClosed));
      return;
    }

    if (type === 'reactor:state') {
      this.cb.onReactorSync(
        (msg.reactorValves as number[]) || [],
        Number(msg.reactorCooldownUntil || 0),
        Boolean(msg.explodedNow)
      );
      return;
    }

    if (type === 'drop:spawn' && msg.drop) {
      this.cb.onDropSpawn(msg.drop as SharedDropPayload);
      return;
    }

    if (type === 'drop:take') {
      this.cb.onDropTake(String(msg.dropId || ''));
      return;
    }

    if (type === 'player:hit') {
      this.cb.onPlayerHit?.({
        fromId: String(msg.fromId || ''),
        fromName: String(msg.fromName || 'Горилла'),
        damage: Number(msg.damage || 30),
        knockX: Number(msg.knockX || 0),
        knockY: Number(msg.knockY || 4),
        knockZ: Number(msg.knockZ || 0),
      });
      return;
    }

    if (type === 'player:hit_fx') {
      this.cb.onPlayerHitFx?.(String(msg.targetId || ''));
      return;
    }

    if (type === 'rtc:signal') {
      void this.handleRtcSignal(String(msg.fromId || ''), msg.signal as Record<string, unknown>);
    }
  }

  private async connectPeer(peerId: string): Promise<void> {
    if (!this.selfId || this.peers.has(peerId)) return;
    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.peers.set(peerId, pc);

    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => pc.addTrack(t, this.localStream!));
    }

    pc.onicecandidate = (e) => {
      if (e.candidate && this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'rtc:signal',
            targetId: peerId,
            signal: { candidate: e.candidate },
          })
        );
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0];
      if (!stream) return;
      let audio = this.remoteAudios.get(peerId);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        this.remoteAudios.set(peerId, audio);
      }
      audio.srcObject = stream;
      void audio.play().catch(() => {});
    };

    // Deterministic initiator avoids SDP glare
    if (this.selfId < peerId) {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this.ws?.send(
          JSON.stringify({
            type: 'rtc:signal',
            targetId: peerId,
            signal: { sdp: pc.localDescription },
          })
        );
      } catch {
        // Ignore transient WebRTC negotiation error
      }
    }
  }

  private async handleRtcSignal(fromId: string, signal: Record<string, unknown>): Promise<void> {
    if (!this.peers.has(fromId)) {
      await this.connectPeer(fromId);
    }
    const pc = this.peers.get(fromId);
    if (!pc || !signal) return;

    try {
      if (signal.sdp) {
        const desc = new RTCSessionDescription(signal.sdp as RTCSessionDescriptionInit);
        await pc.setRemoteDescription(desc);
        if (desc.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.ws?.send(
            JSON.stringify({
              type: 'rtc:signal',
              targetId: fromId,
              signal: { sdp: pc.localDescription },
            })
          );
        }
      } else if (signal.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(signal.candidate as RTCIceCandidateInit));
      }
    } catch {
      // Ignore duplicate/stale ICE candidates
    }
  }

  private closePeer(id: string): void {
    const pc = this.peers.get(id);
    if (pc) {
      pc.close();
      this.peers.delete(id);
    }
    const audio = this.remoteAudios.get(id);
    if (audio) {
      audio.srcObject = null;
      this.remoteAudios.delete(id);
    }
  }

  private cleanupAllPeers(): void {
    for (const id of Array.from(this.peers.keys())) {
      this.closePeer(id);
    }
  }

  public dispose(): void {
    this.leaveRoom();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
