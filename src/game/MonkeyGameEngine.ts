import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SoundEngine } from '../audio/SoundEngine';
import { MultiplayerClient, PlayerHitPayload } from '../net/MultiplayerClient';
import {
  ActiveModal,
  CheatState,
  DeviceMode,
  EndStats,
  GORILLA_COLORS,
  GraphicsQuality,
  HeldBodyPart,
  HudSnapshot,
  InteractionTargetType,
  InventoryMap,
  ITEM_CATALOG,
  ItemId,
  MultiplayerSnapshot,
  PersistentSave,
  SHOP_CATALOG,
  ShopItemId,
  SharedDropPayload,
} from '../types/game';
import { detectDeviceProfile, savePersistentData } from '../utils/storage';
import {
  applyRemoteArmScale,
  buildCompanionMonkeys,
  CompanionMonkey,
  createRemoteGorillaRig,
  DroppedBodyPart,
  RemoteGorillaRig,
  respawnCompanions,
  setCompanionArmColor,
  spawnDroppedPartMesh,
  updateCompanions,
} from './companions';
import { GorillaRig } from './gorillaRig';
import { createMaterialLibrary, MaterialLibrary } from './materials';
import { VRCheatPanel3D } from './vrCheatMenu';
import {
  BoltProjectile,
  buildCrawlers,
  buildDrones,
  buildMonster,
  CrawlerActor,
  DroneActor,
  hasLineOfSight,
  isBlocked,
  isPointInFlashlight,
  MonsterActor,
  updateMonsterActor,
} from './mobs';
import { buildWorld, CampfireSeat, IronDoor, isInSafeZone, ReactorValve, WorldBuildResult } from './worldBuilder';

const P_RADIUS = 0.36;
const P_HEIGHT = 1.85;
const P_EYE = 1.65;
const STEP_HEIGHT = 0.46;
const GRAVITY = 21.5;
const BASE_WALK_SPEED = 6.2;
const BASE_SPRINT_SPEED = 9.6;
const JUMP_VEL = 8.4;
const REACTOR_COOLDOWN_MS = 15 * 60 * 1000;

const ZONES = [
  { name: 'ГЛАВНЫЙ ВХОД', x1: -19, x2: 19, z1: 14, z2: 43 },
  { name: 'ЗИМНЯЯ ПЛОЩАДЬ · ЁЛКА', x1: -47, x2: 47, z1: 43, z2: 115 },
  { name: 'КОРИДОР', x1: -5.5, x2: 5.5, z1: 0, z2: 14 },
  { name: 'ЦЕНТРАЛЬНЫЙ АТРИУМ', x1: -33, x2: 33, z1: -44, z2: 0 },
  { name: 'БИО-ЛАБОРАТОРИЯ', x1: -69, x2: -32, z1: -43, z2: -4 },
  { name: 'ГРУЗОВОЙ ДОК', x1: 32, x2: 69, z1: -43, z2: -4 },
  { name: 'РЕАКТОР', x1: -33, x2: 33, z1: -89, z2: -44 },
  { name: 'ШАХТА · ЦЕХ ДРОБИЛКИ', x1: 18, x2: 56, z1: 5, z2: 45 },
  { name: 'ГЛУБОКАЯ ЖЕЛЕЗНАЯ ШАХТА', x1: 56, x2: 90, z1: 0, z2: 49 },
  { name: 'БЕЗДНА ЖЕЛЕЗА', x1: 90, x2: 125, z1: -3, z2: 51 },
];

const _pn = new THREE.Vector3();
const _px = new THREE.Vector3();
const _tn = new THREE.Vector3();
const _tx = new THREE.Vector3();
const _flashPos = new THREE.Vector3();
const _flashDir = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _ray = new THREE.Ray();
const _hitPt = new THREE.Vector3();
const _ndcCenter = new THREE.Vector2(0, 0);
const _ctrlDelta = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
  gravity: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onToast: (msg: string, durationMs?: number) => void;
  onOpenModal: (modal: ActiveModal) => void;
  onSaveChanged: (save: PersistentSave) => void;
  onGameEnd: (stats: EndStats) => void;
  onDamageFlash: () => void;
  onToggleCheatPanel?: () => void;
}

export class MonkeyGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  public readonly sfx: SoundEngine;
  public readonly mp: MultiplayerClient;
  public save: PersistentSave;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private playerRig!: THREE.Group;
  private mat!: MaterialLibrary;
  private world!: WorldBuildResult;
  private gorillaRig!: GorillaRig;
  private moonLight!: THREE.DirectionalLight;
  private flashlight!: THREE.SpotLight;
  private volumetricBeam!: THREE.Mesh;
  private flashLensMat!: THREE.MeshBasicMaterial;
  private raycaster = new THREE.Raycaster();

  private monsters: MonsterActor[] = [];
  private drones: DroneActor[] = [];
  private crawlers: CrawlerActor[] = [];
  private boltPool: BoltProjectile[] = [];
  private companions: CompanionMonkey[] = [];
  private droppedParts: DroppedBodyPart[] = [];
  private remoteRigs = new Map<string, RemoteGorillaRig>();

  private pPool: ParticleSlot[] = [];
  private pPositions!: Float32Array;
  private pColors!: Float32Array;
  private pGeo!: THREE.BufferGeometry;
  private pPoints!: THREE.Points;
  private snowPositions!: Float32Array;
  private snowSpeeds!: Float32Array;
  private snowGeo!: THREE.BufferGeometry;
  private snowPoints!: THREE.Points;

  private isSoftwareGl = false;
  private resizeObserver: ResizeObserver | null = null;
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private heartbeatTimer = 0;
  private reactorBoardTimer = 0;
  private sparkTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;

  public started = true;
  public paused = false;
  public ended = false;
  private pointerLocked = false;
  private isDragging = false;
  private dragX = 0;
  private dragY = 0;
  private keys: Record<string, boolean> = {};
  public joyVec = { x: 0, y: 0 };
  public mobileSprint = false;
  private vrSupported = false;

  // Player state
  private pos = new THREE.Vector3(0, 0, 24);
  private vel = new THREE.Vector3();
  private yaw = Math.PI;
  private pitch = 0;
  private onGround = false;
  private hp = 100;
  private stamina = 100;
  private battery = 100;
  private noiseLevel = 0;
  private hurtCooldown = 0;
  private knockdownTimer = 0;
  private knockdownRollDir = 1;
  private seatedSeat: CampfireSeat | null = null;
  private seatedHealToastTimer = 0;
  private headBobPhase = 0;
  private camStepOffset = 0;
  private camShake = 0;
  private strafeRoll = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private gorillaPushCooldown = 0;
  private nextSwingHand: 'left' | 'right' = 'right';
  private armSlapCooldown = 0;
  private currentZone = 'ГЛАВНЫЙ ВХОД';

  // Limb & Interaction state
  private leftArmAttached = true;
  private rightArmAttached = true;
  private heldPart: HeldBodyPart | null = null;
  private interactTarget: InteractionTargetType = null;
  private interactLabel: string | null = null;
  private targetDoor: IronDoor | null = null;
  private targetDroppedPart: DroppedBodyPart | null = null;
  private targetCompanion: CompanionMonkey | null = null;
  private targetValve: ReactorValve | null = null;
  private targetCampfireSeat: CampfireSeat | null = null;

  // Jumpscare Screamer state
  private screamerActive = false;
  private screamerTimer = 0;
  private screamerMonster: MonsterActor | null = null;

  // Run state
  private score = 0;
  private readonly totalCores = 20;
  private flashlightOn = false;
  private hasFlashlight = true;
  private flashlightInBackpack = false;
  private flashlightHand: 'left' | 'right' = 'left';
  private backpack: InventoryMap = {};
  private crusherTimer = 0;
  private crusherDuration = 1.4;
  private crusherPendingCoins = 0;
  private crusherPendingShards = 0;
  private stats = { time: 0, hits: 0, chases: 0, dazzles: 0, flees: 0, mined: 0 };
  private mpSnapshot: MultiplayerSnapshot = {
    connected: false,
    roomCode: null,
    selfId: null,
    playerCount: 1,
    voiceActive: false,
    voiceMuted: false,
    error: null,
    players: [],
  };

  // Free Cheat Panel state
  public cheats: CheatState = {
    fly: false,
    longArms: false,
    speedBoost: false,
    onePunch: false,
    godMode: false,
  };

  // Quest 2 / 3 / 3S WebXR controllers
  private xrControllers: THREE.Group[] = [];
  private vrCheatMenu: VRCheatPanel3D | null = null;
  private xrPrevPos: THREE.Vector3[] = [new THREE.Vector3(), new THREE.Vector3()];
  private xrWorldDelta = new THREE.Vector3();
  private xrPrevTrigger = [false, false];
  private xrPrevA = false;
  private xrPrevB = false;
  private xrPrevX = false;
  private xrPrevY = false;
  private xrPrevStickClick = false;

  constructor(container: HTMLElement, initialSave: PersistentSave, callbacks: EngineCallbacks) {
    this.container = container;
    this.save = initialSave;
    this.callbacks = callbacks;
    this.sfx = new SoundEngine();
    this.sfx.volume = initialSave.settings.volume;
    this.sfx.muted = initialSave.settings.muted;

    this.mp = new MultiplayerClient({
      onSnapshot: (snap) => {
        this.mpSnapshot = snap;
        this.updateComputerRoomScreen();
      },
      onDoorSync: (doorId, isClosed) => {
        const door = this.world?.ironDoors.find((d) => d.id === doorId);
        if (door && door.isClosed !== isClosed) {
          this.applyDoorState(door, isClosed, true);
        }
      },
      onReactorSync: (valves, cooldownUntil, explodedNow) => {
        this.applyReactorSync(valves, cooldownUntil, explodedNow);
      },
      onDropSpawn: (drop) => {
        this.spawnSharedDrop(drop);
      },
      onDropTake: (dropId) => {
        const idx = this.droppedParts.findIndex((p) => p.id === dropId);
        if (idx !== -1) {
          this.scene.remove(this.droppedParts[idx].mesh);
          this.droppedParts.splice(idx, 1);
        }
      },
      onPlayerHit: (hit) => {
        this.handleIncomingPlayerHit(hit);
      },
      onPlayerHitFx: (targetId) => {
        const rig = this.remoteRigs.get(targetId);
        if (rig) {
          this.spawnBurst(rig.group.position.x, rig.group.position.y + 1.0, rig.group.position.z, 0xf43f5e, 18, 4.5, 5);
        }
      },
      onPlayerLeft: (id) => {
        const rig = this.remoteRigs.get(id);
        if (rig) {
          this.scene.remove(rig.group);
          this.remoteRigs.delete(id);
        }
      },
      onToast: callbacks.onToast,
    });

    if (navigator.xr) {
      navigator.xr
        .isSessionSupported('immersive-vr')
        .then((s) => {
          this.vrSupported = Boolean(s);
        })
        .catch(() => {
          this.vrSupported = false;
        });
    }

    this.initScene();
    this.bindEvents();
  }

  private getActiveDevice(): Exclude<DeviceMode, 'auto'> {
    return detectDeviceProfile(this.save.settings.deviceMode);
  }

  private isTouchDevice(): boolean {
    const dev = this.getActiveDevice();
    return dev === 'phone' || dev === 'tablet';
  }

  private createSafeRenderer(): THREE.WebGLRenderer {
    const wantAntialias = this.save.settings.quality !== 'low';
    try {
      return new THREE.WebGLRenderer({
        antialias: wantAntialias,
        powerPreference: 'high-performance',
      });
    } catch {
      return new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      });
    }
  }

  private detectRendererSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
    try {
      const gl = renderer.getContext();
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return false;
    }
  }

  private getViewportSize(): { width: number; height: number } {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth || 1280);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight || 720);
    return { width, height };
  }

  private initScene(): void {
    this.renderer = this.createSafeRenderer();
    this.isSoftwareGl = this.detectRendererSoftwareGl(this.renderer);
    const { width, height } = this.getViewportSize();
    this.renderer.setSize(width, height);
    this.applyQualitySettings(this.save.settings.quality);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.xr.enabled = true;
    try {
      this.renderer.xr.setReferenceSpaceType('local-floor');
    } catch {
      // Ignore if WebXR reference space is unavailable
    }

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04070e);
    this.scene.fog = new THREE.FogExp2(0x04070e, 0.015);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    } catch {
      // Fallback safely to scene lights if PMREM float render targets are unsupported
    }

    this.playerRig = new THREE.Group();
    this.scene.add(this.playerRig);

    this.camera = new THREE.PerspectiveCamera(76, width / height, 0.05, 240);
    this.playerRig.add(this.camera);

    this.scene.add(new THREE.HemisphereLight(0x6e92c8, 0x161822, 0.85));
    this.moonLight = new THREE.DirectionalLight(0xffe6c4, 0.8);
    this.moonLight.position.set(-28, 48, 46);
    this.moonLight.castShadow = !this.isSoftwareGl && this.save.settings.quality === 'high';
    this.moonLight.shadow.mapSize.set(1024, 1024);
    this.moonLight.shadow.bias = -0.0005;
    this.moonLight.shadow.normalBias = 0.02;
    this.scene.add(this.moonLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.mat = createMaterialLibrary(maxAniso);
    this.world = buildWorld(this.scene, this.mat);
    this.gorillaRig = new GorillaRig(this.camera);
    this.buildFlashlight();
    this.syncGorillaAppearance();
    this.syncVaultTrophies();

    this.buildParticles();

    this.monsters = [
      buildMonster(this.scene, new THREE.Vector3(-18, 0, -24), [3, 4, 8, 9, 10, 11, 7, 6, 5, 13, 14, 15, 12], 'base'),
      buildMonster(this.scene, new THREE.Vector3(78, 0, 25), [23, 24, 26, 27, 28, 25], 'mine'),
    ];
    this.drones = buildDrones(this.scene, this.mat);
    this.crawlers = buildCrawlers(this.scene);
    this.companions = buildCompanionMonkeys(this.scene);
    this.spawnWorldPickups();

    this.initXR();

    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Defer shader compilation to first render if precompile fails
      }
    }

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private spawnWorldPickups(): void {
    // World tools lying around the expanded Iron Mine so players can grab them!
    this.droppedParts.push(
      spawnDroppedPartMesh(
        this.scene,
        'pickaxe_iron',
        0xcbd5e1,
        '#cbd5e1',
        'Шахтёр',
        new THREE.Vector3(58, 0.3, 27),
        'world_pick_iron_1'
      ),
      spawnDroppedPartMesh(
        this.scene,
        'pickaxe_diamond',
        0x38bdf8,
        '#38bdf8',
        'Секрет Бездны',
        new THREE.Vector3(118, 4.1, 24),
        'world_pick_diamond_1'
      )
    );
  }

  private spawnSharedDrop(drop: SharedDropPayload): void {
    if (this.droppedParts.some((p) => p.id === drop.id)) return;
    this.droppedParts.push(
      spawnDroppedPartMesh(
        this.scene,
        drop.kind,
        drop.colorHex,
        drop.colorCss,
        drop.ownerName,
        new THREE.Vector3(drop.x, drop.y, drop.z),
        drop.id
      )
    );
  }

  private syncGorillaAppearance(): void {
    this.gorillaRig.syncAppearance(
      this.save.ownedShopItems,
      this.save.equippedCosmetics,
      this.save.bodyColorHex,
      this.save.leftArmColorHex,
      this.save.rightArmColorHex,
      this.leftArmAttached,
      this.rightArmAttached
    );
    this.gorillaRig.syncHeldPart(this.heldPart);
    this.gorillaRig.syncFlashlight(
      this.hasFlashlight,
      this.flashlightInBackpack,
      this.flashlightHand,
      this.leftArmAttached,
      this.rightArmAttached
    );
  }

  public applyQualitySettings(quality: GraphicsQuality): void {
    this.save.settings.quality = quality;
    const cap = quality === 'low' ? 1 : quality === 'medium' ? 1.4 : 2;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, cap));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && quality === 'high';
    if (this.moonLight) {
      this.moonLight.castShadow = !this.isSoftwareGl && quality === 'high';
    }
    savePersistentData(this.save);
  }

  private buildFlashlight(): void {
    const rig = new THREE.Group();

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.024, 0.25, 10), this.mat.dark);
    body.rotation.x = Math.PI / 2;
    rig.add(body);

    const bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.032, 0.05, 10),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.75 })
    );
    bezel.rotation.x = Math.PI / 2;
    bezel.position.z = -0.12;
    rig.add(bezel);

    this.flashLensMat = new THREE.MeshBasicMaterial({ color: 0x22262e });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.036, 10), this.flashLensMat);
    lens.rotation.y = Math.PI;
    lens.position.z = -0.148;
    rig.add(lens);

    this.volumetricBeam = new THREE.Mesh(
      new THREE.ConeGeometry(1.5, 8.5, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfff2d8,
        transparent: true,
        opacity: 0.04,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.volumetricBeam.rotation.x = Math.PI / 2;
    this.volumetricBeam.position.z = -4.4;
    this.volumetricBeam.visible = false;
    rig.add(this.volumetricBeam);

    this.flashlight = new THREE.SpotLight(0xfff2d8, 52, 48, Math.PI / 4.2, 0.36, 1.2);
    this.flashlight.position.set(0, 0, -0.16);
    this.flashlight.target.position.set(0, 0, -10);
    this.flashlight.visible = false;
    rig.add(this.flashlight);
    rig.add(this.flashlight.target);

    this.gorillaRig.attachFlashlightRig(rig);
  }

  private buildParticles(): void {
    const MAX_P = 320;
    this.pPositions = new Float32Array(MAX_P * 3);
    this.pColors = new Float32Array(MAX_P * 3);
    for (let i = 0; i < MAX_P; i++) {
      this.pPool.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        r: 1,
        g: 1,
        b: 1,
        gravity: 0,
      });
    }
    this.pGeo = new THREE.BufferGeometry();
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPositions, 3));
    this.pGeo.setAttribute('color', new THREE.BufferAttribute(this.pColors, 3));
    this.pPoints = new THREE.Points(
      this.pGeo,
      new THREE.PointsMaterial({
        size: 0.17,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.pPoints.frustumCulled = false;
    this.scene.add(this.pPoints);

    const boltGeo = new THREE.SphereGeometry(0.16, 8, 8);
    const boltMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(boltGeo, boltMat);
      m.visible = false;
      this.scene.add(m);
      this.boltPool.push({ active: false, mesh: m, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    // Falling Winter Snowflakes across Hub & Outdoor Christmas Courtyard
    const SNOW_COUNT = 460;
    this.snowPositions = new Float32Array(SNOW_COUNT * 3);
    this.snowSpeeds = new Float32Array(SNOW_COUNT);
    for (let i = 0; i < SNOW_COUNT; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.snowPositions[i * 3 + 1] = Math.random() * 17;
      this.snowPositions[i * 3 + 2] = 16 + Math.random() * 98;
      this.snowSpeeds[i] = 1.6 + Math.random() * 1.8;
    }
    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snowPoints = new THREE.Points(
      this.snowGeo,
      new THREE.PointsMaterial({
        color: 0xeff6ff,
        size: 0.19,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count = 16, speed = 4, gravity = 5): void {
    const r = ((colorHex >> 16) & 255) / 255;
    const g = ((colorHex >> 8) & 255) / 255;
    const b = (colorHex & 255) / 255;
    let spawned = 0;
    for (let i = 0; i < this.pPool.length && spawned < count; i++) {
      const p = this.pPool[i];
      if (!p.active) {
        const a = Math.random() * Math.PI * 2;
        const sp = (0.3 + Math.random() * 0.7) * speed;
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = Math.cos(a) * sp;
        p.vy = 1 + Math.random() * sp;
        p.vz = Math.sin(a) * sp;
        p.life = 0.45 + Math.random() * 0.45;
        p.maxLife = p.life;
        p.gravity = gravity;
        p.r = r;
        p.g = g;
        p.b = b;
        spawned++;
      }
    }
  }

  private spawnBolt(x: number, y: number, z: number, tx: number, ty: number, tz: number): void {
    for (let i = 0; i < this.boltPool.length; i++) {
      const b = this.boltPool[i];
      if (!b.active) {
        b.active = true;
        b.life = 2.6;
        b.mesh.position.set(x, y, z);
        b.mesh.visible = true;
        const dx = tx - x;
        const dy = ty - y;
        const dz = tz - z;
        const len = Math.hypot(dx, dy, dz) || 1;
        b.vx = (dx / len) * 12.5;
        b.vy = (dy / len) * 12.5;
        b.vz = (dz / len) * 12.5;
        this.sfx.playLaser();
        return;
      }
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.renderer.xr.isPresenting) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(xrTime?: number): void {
    if (this.disposed) return;
    try {
      const now = xrTime ?? performance.now();
      const dt = Math.min(Math.max(0, (now - this.lastTimestamp) / 1000), 0.05);
      this.lastTimestamp = now;

      this.fpsAccum += dt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.5) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      if (this.screamerActive) {
        this.screamerTimer -= dt;
        this.elapsed += dt;
        if (this.screamerMonster) {
          const mPos = this.screamerMonster.group.position;
          this.camera.lookAt(mPos.x, 2.7, mPos.z);
          this.camera.rotation.z = (Math.random() - 0.5) * 0.45;
        }
        if (this.screamerTimer <= 0) {
          this.screamerActive = false;
          this.endRun(false, 'Монстр разорвал вас в упор!');
        }
        this.pushHud(dt);
        this.renderer.render(this.scene, this.camera);
        this.scheduleNextFrame();
        return;
      }

      if (this.started && !this.paused && !this.ended) {
        this.elapsed += dt;
        this.stats.time += dt;
        this.updatePlayer(dt);
        this.updateIronDoors(dt);
        this.updateReactor(dt);
        this.updateCompanionsAndParts(dt);
        this.updateRemotePlayers(dt);
        this.updateTreasures(dt);
        this.updateOreVeins(dt);
        this.updateCrusher(dt);
        this.updateMobs(dt);
        this.updateBolts(dt);
        this.updateParticles(dt);
        this.updateInteractionFocus();
        this.updateZone();
        this.updatePropsAnimation(dt);
        this.syncMultiplayerState();
        this.pushHud(dt);
      }

      this.renderer.render(this.scene, this.camera);
    } catch (err) {
      console.error('MONKEY VR frame error:', err);
    }
    this.scheduleNextFrame();
  }

  public restartRun(): void {
    this.pos.set(0, 0, 24);
    this.vel.set(0, 0, 0);
    this.yaw = Math.PI;
    this.pitch = 0;
    this.hp = 100;
    this.stamina = 100;
    this.battery = 100;
    this.score = 0;
    this.backpack = {};
    this.leftArmAttached = true;
    this.rightArmAttached = true;
    this.hasFlashlight = true;
    this.flashlightInBackpack = false;
    this.flashlightHand = 'left';
    this.toggleFlashlight(false);
    this.heldPart = null;
    this.seatedSeat = null;
    this.knockdownTimer = 0;
    this.screamerActive = false;
    this.ended = false;
    this.paused = false;
    this.stats = { time: 0, hits: 0, chases: 0, dazzles: 0, flees: 0, mined: 0 };

    this.world.treasures.forEach((t) => {
      t.collected = false;
      t.group.visible = true;
    });
    this.world.oreVeins.forEach((v) => {
      v.active = true;
      v.hp = v.maxHp;
      v.crystalGroup.visible = true;
    });
    this.droppedParts.forEach((p) => this.scene.remove(p.mesh));
    this.droppedParts = [];
    this.spawnWorldPickups();

    this.companions.forEach((c, idx) => {
      c.alive = true;
      c.hp = 100;
      c.leftArmAttached = true;
      c.rightArmAttached = true;
      c.group.visible = true;
      c.group.position.set(idx === 0 ? 3.5 : idx === 1 ? 40 : -6, 0, idx === 0 ? 20 : idx === 1 ? 25 : -14);
    });

    this.monsters[0]?.group.position.set(-18, 0, -24);
    this.monsters[1]?.group.position.set(78, 0, 25);
    this.syncGorillaAppearance();
    this.updateComputerRoomScreen();
    if (!this.isTouchDevice() && !this.renderer.xr.isPresenting) {
      setTimeout(() => this.renderer.domElement.requestPointerLock?.(), 120);
    }
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    this.clearKeys();
    if (p) {
      document.exitPointerLock?.();
    } else if (this.started && !this.ended && !this.isTouchDevice() && !this.renderer.xr.isPresenting) {
      setTimeout(() => this.renderer.domElement.requestPointerLock?.(), 80);
    }
  }

  public async enterVR(): Promise<boolean> {
    if (!navigator.xr) {
      this.callbacks.onToast('WebXR VR недоступен в этом браузере. Откройте через Meta Quest Browser!', 3500);
      return false;
    }
    try {
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });
      await this.renderer.xr.setSession(session);
      this.playerRig.rotation.y = this.yaw;
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
      this.xrControllers.forEach((c, idx) => this.xrPrevPos[idx]?.copy(c.position));
      this.gorillaRig.setVRMode(this.xrControllers);
      this.renderer.setAnimationLoop((t) => this.tick(t));
      this.sfx.init();
      this.hudTimer = 1;
      this.callbacks.onToast('VR 360° активен! Правый стик — плавный поворот, левый стик-клик — ЧИТЫ', 3200);
      return true;
    } catch {
      this.callbacks.onToast('Не удалось запустить VR-сессию', 2500);
      return false;
    }
  }

  public toggleFlashlight(force: boolean | null = null): void {
    if (force === null) {
      if (!this.hasFlashlight) {
        this.callbacks.onToast('У вас нет фонарика! Подберите упавший фонарик [E].', 2400);
        return;
      }
      if (this.flashlightInBackpack) {
        this.callbacks.onToast('Фонарик в портфеле! Нажмите [B], чтобы достать его в руку.', 2400);
        return;
      }
      if (!this.leftArmAttached && !this.rightArmAttached) {
        this.callbacks.onToast('Обе руки оторваны — вы не можете включить фонарик!', 2200);
        return;
      }
      if (!this.flashlightOn && this.battery <= 4) {
        this.callbacks.onToast('Батарея фонарика разряжена');
        return;
      }
    }
    this.flashlightOn = force !== null ? force : !this.flashlightOn;
    const superLamp = this.save.ownedShopItems.includes('super_headlamp');
    this.flashlight.intensity = superLamp ? 82 : 52;
    this.flashlight.distance = superLamp ? 68 : 48;
    this.flashlight.angle = superLamp ? Math.PI / 3.4 : Math.PI / 4.2;
    this.flashlight.visible = this.flashlightOn;
    this.volumetricBeam.visible = this.flashlightOn;
    this.flashLensMat.color.setHex(this.flashlightOn ? 0xffffff : 0x22262e);
    if (force === null) this.sfx.playClick();
  }

  public toggleFlashlightBackpack(): void {
    if (!this.started || this.paused || this.ended || this.screamerActive) return;
    if (!this.hasFlashlight) {
      this.callbacks.onToast('Фонарик выпал — подберите его с пола [E]!', 2400);
      return;
    }
    if (!this.leftArmAttached && !this.rightArmAttached) {
      this.callbacks.onToast('Обе руки оторваны — нельзя достать или убрать фонарик!', 2200);
      return;
    }

    if (this.flashlightInBackpack) {
      if (this.flashlightHand === 'left' && !this.leftArmAttached) this.flashlightHand = 'right';
      else if (this.flashlightHand === 'right' && !this.rightArmAttached) this.flashlightHand = 'left';
      this.flashlightInBackpack = false;
      this.gorillaRig.triggerSwing(this.flashlightHand);
      this.sfx.playVaultLatch();
      this.syncGorillaAppearance();
      this.callbacks.onToast('Фонарик в руке [F — свет, B — в портфель]', 2000);
    } else {
      if (this.flashlightOn) this.toggleFlashlight(false);
      this.flashlightInBackpack = true;
      this.gorillaRig.triggerSwing(this.flashlightHand);
      this.sfx.playVaultLatch();
      this.syncGorillaAppearance();
      this.callbacks.onToast('Фонарик убран в портфель [B — достать в руку]', 2000);
    }
  }

  // ============================================================
  // FREE CHEATS, BOT RESPAWN & MULTIPLAYER PVP
  // ============================================================
  public toggleCheat(key: keyof CheatState): boolean {
    this.cheats[key] = !this.cheats[key];
    const on = this.cheats[key];
    if (key === 'longArms') {
      this.gorillaRig.setLongArms(on);
    } else if (key === 'fly' && !on) {
      this.vel.y = Math.min(this.vel.y, 0);
    }
    const labels: Record<keyof CheatState, string> = {
      fly: 'Fly (Полёт)',
      longArms: 'Long Arms (Длинные руки)',
      speedBoost: 'Speed x2 (Ускорение)',
      onePunch: 'Убойный удар (1-Hit KO)',
      godMode: 'Бессмертие (God Mode)',
    };
    this.sfx.playClick();
    this.hudTimer = 1;
    if (this.vrCheatMenu?.isOpen()) this.vrCheatMenu.draw(this.cheats);
    this.callbacks.onToast(`${labels[key]}: ${on ? 'ВКЛ' : 'ВЫКЛ'}`, 1800);
    return on;
  }

  public resetCheats(): void {
    this.cheats = {
      fly: false,
      longArms: false,
      speedBoost: false,
      onePunch: false,
      godMode: false,
    };
    this.gorillaRig.setLongArms(false);
    this.sfx.playClick();
    this.hudTimer = 1;
    if (this.vrCheatMenu?.isOpen()) this.vrCheatMenu.draw(this.cheats);
    this.callbacks.onToast('Все читы выключены', 1600);
  }

  public respawnAllBots(): void {
    respawnCompanions(this.companions);
    this.sfx.playSewHeal();
    this.spawnBurst(this.pos.x, this.pos.y + 1.2, this.pos.z, 0x34d399, 18, 4, 3);
    this.callbacks.onToast('Все боты-обезьяны возрождены!', 2200);
  }

  private handleIncomingPlayerHit(hit: PlayerHitPayload): void {
    if (this.ended || this.screamerActive) return;
    this.spawnBurst(this.pos.x, this.pos.y + 1.1, this.pos.z, 0xf43f5e, 20, 4.5, 5);
    this.callbacks.onDamageFlash();
    this.vel.x += hit.knockX;
    this.vel.y = Math.max(this.vel.y, hit.knockY);
    this.vel.z += hit.knockZ;
    this.onGround = false;

    if (this.cheats.godMode) {
      this.callbacks.onToast(`Удар от ${hit.fromName} заблокирован (Бессмертие)!`, 1800);
      return;
    }

    this.hp = Math.max(0, this.hp - hit.damage);
    this.camShake = 0.72;
    this.stats.hits++;
    this.sfx.playHurt();
    this.callbacks.onToast(`${hit.fromName} ударил вас (-${hit.damage} HP)!`, 2000);
    if (this.hp <= 0 && !this.ended) {
      this.dropPlayerPickaxeIfAny();
      if (!this.flashlightInBackpack) this.dropPlayerFlashlight(this.pos);
      this.endRun(false, `Игрок ${hit.fromName} нокаутировал вас!`);
    }
  }

  // ============================================================
  // MULTIPLAYER & VOICE CHAT METHODS
  // ============================================================
  private getLocalPlayerPayload() {
    const tier = this.save.ownedShopItems.includes('pickaxe_diamond')
      ? 'diamond'
      : this.save.ownedShopItems.includes('pickaxe_iron')
      ? 'iron'
      : 'none';

    let syncYaw = this.yaw;
    let syncPitch = this.pitch;
    if (this.renderer.xr.isPresenting) {
      this.renderer.xr.getCamera().getWorldDirection(_camDir);
      syncYaw = Math.atan2(-_camDir.x, -_camDir.z);
      syncPitch = Math.asin(Math.max(-0.99, Math.min(0.99, _camDir.y)));
    }

    return {
      name: 'Горилла',
      device: this.getActiveDevice(),
      bodyColorHex: this.save.bodyColorHex,
      leftArmColorHex: this.save.leftArmColorHex,
      rightArmColorHex: this.save.rightArmColorHex,
      leftArmAttached: this.leftArmAttached,
      rightArmAttached: this.rightArmAttached,
      pickaxeTier: tier as 'none' | 'iron' | 'diamond',
      hasFlashlight: this.hasFlashlight && !this.flashlightInBackpack,
      flashlightOn: this.flashlightOn,
      flashlightHand: this.flashlightHand,
      x: this.pos.x,
      y: this.pos.y,
      z: this.pos.z,
      yaw: syncYaw,
      pitch: syncPitch,
      talking: this.mp.isTalkingNow(),
      alive: !this.ended && !this.screamerActive,
      swingPhase: this.headBobPhase,
      armLengthScale: this.cheats.longArms ? 2.6 : 1.0,
    };
  }

  public createMultiplayerRoom(): void {
    void this.mp.createRoom(this.getLocalPlayerPayload());
  }

  public joinMultiplayerRoom(code: string): void {
    void this.mp.joinRoom(code, this.getLocalPlayerPayload());
  }

  public joinRandomServer(): void {
    void this.mp.joinRandomServer(this.getLocalPlayerPayload());
  }

  public leaveMultiplayerRoom(): void {
    this.mp.leaveRoom();
  }

  public toggleVoiceMute(): void {
    const muted = this.mp.toggleVoiceMute();
    this.callbacks.onToast(muted ? 'Микрофон выключен' : 'Микрофон включён — вас слышат игроки', 1800);
  }

  private updateComputerRoomScreen(): void {
    if (!this.world?.computer) return;
    const roomStr = this.mpSnapshot.roomCode
      ? `КОМНАТА: ${this.mpSnapshot.roomCode} (${this.mpSnapshot.playerCount} игр.)`
      : 'СОЗДАТЬ КОМНАТУ / СЛУЧАЙНЫЙ СЕРВЕР';
    this.world.computer.drawScreen(
      this.score >= this.totalCores ? 'ЭВАКУАЦИЯ ГОТОВА!' : 'ТЕРМИНАЛ АКТИВЕН',
      this.score >= this.totalCores ? '#3eff9e' : '#4da6ff',
      this.score,
      this.totalCores,
      roomStr
    );
  }

  private syncMultiplayerState(): void {
    if (!this.mpSnapshot.roomCode) return;
    this.mp.sendPlayerState(this.getLocalPlayerPayload());
  }

  private updateRemotePlayers(dt: number): void {
    const remotes = this.mp.getRemotePlayers();
    const seen = new Set<string>();
    for (const st of remotes) {
      seen.add(st.id);
      let rig = this.remoteRigs.get(st.id);
      if (!rig) {
        rig = createRemoteGorillaRig(this.scene, st);
        this.remoteRigs.set(st.id, rig);
      }
      rig.group.visible = st.alive;
      rig.targetPos.set(st.x, st.y, st.z);
      rig.targetYaw = st.yaw;
      rig.group.position.lerp(rig.targetPos, Math.min(1, dt * 14));
      rig.group.rotation.y = st.yaw + Math.PI;

      rig.bodyMat.color.setHex(st.bodyColorHex);
      rig.leftArmMat.color.setHex(st.leftArmColorHex ?? st.bodyColorHex);
      rig.rightArmMat.color.setHex(st.rightArmColorHex ?? st.bodyColorHex);
      rig.leftArmPivot.visible = st.leftArmAttached;
      rig.rightArmPivot.visible = st.rightArmAttached;
      applyRemoteArmScale(rig, st.armLengthScale || 1);
      rig.pickaxeMesh.visible = st.rightArmAttached && st.pickaxeTier !== 'none';
      if (st.pickaxeTier === 'diamond') {
        rig.pickaxeBladeMat.color.setHex(0x38bdf8);
      } else {
        rig.pickaxeBladeMat.color.setHex(0xcbd5e1);
      }

      const targetPivot = st.flashlightHand === 'right' ? rig.rightArmPivot : rig.leftArmPivot;
      if (rig.flashlightMesh.parent !== targetPivot) {
        targetPivot.add(rig.flashlightMesh);
      }
      const handAttached = st.flashlightHand === 'right' ? st.rightArmAttached : st.leftArmAttached;
      rig.flashlightMesh.visible = st.hasFlashlight && handAttached;
      rig.flashlightCone.visible = st.hasFlashlight && handAttached && st.flashlightOn;
      rig.flashlightLensMat.color.setHex(st.flashlightOn ? 0xfef08a : 0x22262e);

      rig.leftArmPivot.rotation.x = Math.sin(st.swingPhase) * 0.78;
      rig.rightArmPivot.rotation.x = -Math.sin(st.swingPhase) * 0.78;
      rig.voiceRing.visible = st.talking;
      if (st.talking) {
        rig.voiceRing.scale.setScalar(1 + Math.sin(this.elapsed * 18) * 0.14);
      }
    }
    for (const [id, rig] of this.remoteRigs.entries()) {
      if (!seen.has(id)) {
        this.scene.remove(rig.group);
        this.remoteRigs.delete(id);
      }
    }
  }

  // ============================================================
  // REACTOR 10 VALVES & 15-MIN COOLDOWN
  // ============================================================
  private turnReactorValve(valve: ReactorValve): void {
    const now = Date.now();
    if (this.world.reactor.cooldownUntil > now) {
      const rem = Math.ceil((this.world.reactor.cooldownUntil - now) / 1000);
      const m = Math.floor(rem / 60);
      const s = rem % 60;
      this.callbacks.onToast(`Реактор восстанавливается: ${m}:${String(s).padStart(2, '0')}`, 2000);
      return;
    }

    if (this.mpSnapshot.roomCode) {
      this.mp.sendTurnValve(valve.index);
      this.sfx.playValveTurn(valve.turns + 1);
      this.spawnBurst(valve.pos.x, valve.pos.y + 0.3, valve.pos.z, 0xe2e8f0, 12, 3.2, 1);
      return;
    }

    if (valve.turns < 5) {
      valve.turns++;
      valve.targetRotation += Math.PI * 0.85;
      this.sfx.playValveTurn(valve.turns);
      this.spawnBurst(valve.pos.x, valve.pos.y + 0.3, valve.pos.z, 0xe2e8f0, 12, 3.2, 1);
      this.updateValveLeds(valve);

      const allReady = this.world.reactor.valves.every((v) => v.turns >= 5);
      if (allReady) {
        this.triggerReactorExplosion(now + REACTOR_COOLDOWN_MS);
      } else {
        const doneCount = this.world.reactor.valves.filter((v) => v.turns >= 5).length;
        this.callbacks.onToast(
          `Клапан #${valve.index + 1}: ${valve.turns}/5 · Готово клапанов: ${doneCount}/10`,
          1800
        );
      }
    }
  }

  private updateValveLeds(valve: ReactorValve): void {
    for (let p = 0; p < 5; p++) {
      if (p < valve.turns) {
        valve.ledMats[p].color.setHex(valve.turns >= 5 ? 0xf43f5e : 0x34d399);
      } else {
        valve.ledMats[p].color.setHex(0x334155);
      }
    }
  }

  private applyReactorSync(valves: number[], cooldownUntil: number, explodedNow: boolean): void {
    if (!this.world?.reactor) return;
    valves.forEach((turns, i) => {
      const v = this.world.reactor.valves[i];
      if (!v) return;
      if (turns > v.turns) v.targetRotation += Math.PI * 0.85;
      v.turns = turns;
      this.updateValveLeds(v);
    });
    if (explodedNow) {
      this.triggerReactorExplosion(cooldownUntil);
    } else {
      this.world.reactor.cooldownUntil = cooldownUntil;
    }
  }

  private triggerReactorExplosion(cooldownUntil: number): void {
    this.world.reactor.cooldownUntil = cooldownUntil;
    this.world.reactor.valves.forEach((v) => {
      v.turns = 0;
      this.updateValveLeds(v);
    });
    const rc = this.world.reactor.center;
    this.sfx.playReactorExplosion();
    this.camShake = 1.1;
    this.spawnBurst(rc.x, 4.5, rc.z, 0xf97316, 120, 14, 4);
    this.spawnBurst(rc.x, 6.0, rc.z, 0xfef08a, 80, 11, 2);

    // Stun monsters
    this.monsters.forEach((m) => {
      m.state = 'FLEE';
      m.fleeTimer = 8.0;
    });

    // If player is inside the Reactor chamber during explosion, lethal blast (unless God Mode)!
    if (!this.cheats.godMode && this.pos.z < -44 && this.pos.x > -32 && this.pos.x < 32) {
      this.callbacks.onDamageFlash();
      this.endRun(false, 'Взрыв реактора после прокрутки всех 10 клапанов! Нужно было закрыть гермодверь.');
      return;
    }

    this.save.coins += 350;
    savePersistentData(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    this.callbacks.onToast('РЕАКТОР ВЗОРВАН! +350 монет · Восстановление 15 минут!', 5000);
  }

  private updateReactor(dt: number): void {
    const r = this.world.reactor;
    const now = Date.now();
    const cooldownSec = r.cooldownUntil > now ? Math.ceil((r.cooldownUntil - now) / 1000) : 0;

    // Reset if cooldown finished
    if (r.cooldownUntil > 0 && cooldownSec === 0) {
      r.cooldownUntil = 0;
      this.callbacks.onToast('Реактор восстановился — 10 клапанов снова активны!', 3500);
    }

    for (const v of r.valves) {
      const diff = v.targetRotation - v.wheel.rotation.z;
      if (Math.abs(diff) > 0.01) {
        v.wheel.rotation.z += diff * Math.min(1, dt * 10);
      }
    }

    if (cooldownSec > 0) {
      r.coreMat.color.setHex(0x7f1d1d);
      r.coreMat.opacity = 0.28 + Math.sin(this.elapsed * 4) * 0.1;
      r.outerRingA.rotation.y += dt * 0.2;
      r.outerRingB.rotation.z -= dt * 0.2;
    } else {
      const done = r.valves.filter((v) => v.turns >= 5).length;
      r.coreMat.color.setHex(done >= 7 ? 0xf43f5e : 0x38e8ff);
      r.coreMat.opacity = 0.8 + Math.sin(this.elapsed * (done >= 7 ? 12 : 4)) * 0.15;
      r.coreBeam.rotation.y += dt * (1.2 + done * 0.4);
      r.outerRingA.rotation.y += dt * (0.9 + done * 0.3);
      r.outerRingB.rotation.x += dt * (1.1 + done * 0.3);
    }

    this.reactorBoardTimer += dt;
    if (this.reactorBoardTimer >= 0.5) {
      this.reactorBoardTimer = 0;
      const done = r.valves.filter((v) => v.turns >= 5).length;
      r.statusDraw(done, r.valves.length, cooldownSec);
    }
  }

  // ============================================================
  // IRON DOORS, BUTTONS & CRUSH / DISMEMBERMENT PHYSICS
  // ============================================================
  public toggleIronDoor(door: IronDoor): void {
    if (this.mpSnapshot.roomCode) {
      this.mp.sendDoorToggle(door.id);
      return;
    }
    this.applyDoorState(door, !door.isClosed, false);
  }

  private applyDoorState(door: IronDoor, closed: boolean, fromSync: boolean): void {
    door.isClosed = closed;
    if (!closed) {
      door.movingDir = 1;
      this.sfx.playDoorOpen();
      if (!fromSync) this.callbacks.onToast(`${door.label}: открывается`, 1500);
    } else {
      door.movingDir = -1;
      door.crushedThisCycle.clear();
      this.sfx.playDoorSlam();
      if (!fromSync) this.callbacks.onToast(`${door.label}: ЗАКРЫВАЕТСЯ! Отойдите!`, 1800);
    }
  }

  private updateIronDoors(dt: number): void {
    for (const door of this.world.ironDoors) {
      // Rotating + Blinking buttons on BOTH sides!
      const isActive = door.movingDir !== 0;
      const spinRate = isActive ? 9.5 : 2.1;
      const blink = 0.35 + 0.65 * Math.abs(Math.sin(this.elapsed * (isActive ? 14 : 4)));
      const btnColor = isActive ? 0xfbbf24 : door.isClosed ? 0xf43f5e : 0x34d399;

      door.doorLedMat.color.setHex(btnColor);
      for (const b of door.buttons) {
        b.spinner.rotation.y += dt * spinRate;
        b.spinner.rotation.z = Math.sin(this.elapsed * 3) * 0.15;
        b.ledMat.color.setHex(btnColor);
        b.haloMat.color.setHex(btnColor);
        b.haloMat.opacity = blink;
      }

      if (door.movingDir !== 0) {
        const speed = door.movingDir === -1 ? 1.55 : 1.05;
        door.openProgress = Math.max(0, Math.min(1, door.openProgress + door.movingDir * speed * dt));

        const bottomY = door.openProgress * door.height;
        door.leafGroup.position.y = bottomY + door.height / 2;

        const halfW = (door.axis === 'z' ? door.width : 0.62) / 2;
        const halfD = (door.axis === 'z' ? 0.62 : door.width) / 2;
        door.collider.min.set(door.center.x - halfW, bottomY, door.center.z - halfD);
        door.collider.max.set(door.center.x + halfW, bottomY + door.height, door.center.z + halfD);

        if (door.movingDir === -1 && bottomY <= 1.85 && bottomY >= 0.05) {
          this.checkDoorCrush(door, bottomY);
        }

        // Push any monsters out of doorway slab so they NEVER freeze inside closed doors!
        if (bottomY <= 2.2) {
          for (const m of this.monsters) {
            const { perp } = this.getDoorOffsets(door, m.group.position.x, m.group.position.z);
            if (perp < 0.95) {
              if (door.axis === 'z') {
                m.group.position.z += m.group.position.z >= door.center.z ? 1.2 : -1.2;
              } else {
                m.group.position.x += m.group.position.x >= door.center.x ? 1.2 : -1.2;
              }
            }
          }
        }

        if (door.openProgress === 0 || door.openProgress === 1) {
          door.movingDir = 0;
        }
      }
    }
  }

  private getDoorOffsets(door: IronDoor, x: number, z: number) {
    const perp = door.axis === 'z' ? Math.abs(z - door.center.z) : Math.abs(x - door.center.x);
    const lateralSigned = door.axis === 'z' ? x - door.center.x : z - door.center.z;
    const lateralAbs = Math.abs(lateralSigned);
    return { perp, lateralSigned, lateralAbs };
  }

  private checkDoorCrush(door: IronDoor, bottomY: number): void {
    // 1. Check Player
    if (!door.crushedThisCycle.has('player')) {
      const { perp, lateralSigned, lateralAbs } = this.getDoorOffsets(door, this.pos.x, this.pos.z);
      if (lateralAbs < door.width / 2 - 0.15) {
        if (perp < 0.52 && bottomY <= 1.78) {
          door.crushedThisCycle.add('player');
          if (lateralAbs < 0.65) {
            this.killPlayerByDoor(door, 'split_half');
          } else if (lateralAbs < 1.9) {
            this.killPlayerByDoor(door, 'body_head');
          } else {
            this.severPlayerArm(lateralSigned < 0 ? 'left' : 'right', 'железной дверью');
          }
        } else if (perp >= 0.52 && perp <= 1.15 && bottomY <= 1.35) {
          door.crushedThisCycle.add('player');
          this.severPlayerArm(lateralSigned < 0 ? 'left' : 'right', 'железной дверью');
        }
      }
    }

    // 2. Check Companion Monkeys
    for (const m of this.companions) {
      if (!m.alive || m.doorIgnoreTimer > 0 || door.crushedThisCycle.has(m.id)) continue;
      const { perp, lateralSigned, lateralAbs } = this.getDoorOffsets(
        door,
        m.group.position.x,
        m.group.position.z
      );
      if (lateralAbs < door.width / 2 - 0.15 && perp < 1.1 && bottomY <= 1.7) {
        door.crushedThisCycle.add(m.id);
        m.doorIgnoreTimer = 2.0;

        if (perp < 0.48 && lateralAbs < 0.65) {
          m.alive = false;
          m.group.visible = false;
          this.sfx.playSeverCrunch();
          this.spawnBurst(m.group.position.x, 1.0, m.group.position.z, 0xdc2626, 26, 4.5, 6);
          this.spawnAndBroadcastDrop('half_upper', m.colorHex, m.colorCss, m.name, m.group.position.clone().add(new THREE.Vector3(-0.35, 0.3, 0.3)));
          this.spawnAndBroadcastDrop('half_lower', m.colorHex, m.colorCss, m.name, m.group.position.clone().add(new THREE.Vector3(0.35, 0.2, -0.3)));
          if (m.hasPickaxe !== 'none') {
            this.spawnAndBroadcastDrop(
              m.hasPickaxe === 'diamond' ? 'pickaxe_diamond' : 'pickaxe_iron',
              m.hasPickaxe === 'diamond' ? 0x38bdf8 : 0xcbd5e1,
              m.hasPickaxe === 'diamond' ? '#38bdf8' : '#cbd5e1',
              m.name,
              m.group.position
            );
          }
          this.callbacks.onToast(`${m.name} разрублена пополам! Выпала кирка и половины [E]`, 3500);
        } else if (perp < 0.48 && lateralAbs < 1.75) {
          m.alive = false;
          m.group.visible = false;
          this.sfx.playSeverCrunch();
          this.spawnBurst(m.group.position.x, 1.0, m.group.position.z, 0xdc2626, 24, 4, 6);
          this.spawnAndBroadcastDrop('half_upper', m.colorHex, m.colorCss, m.name, m.group.position);
          if (m.hasPickaxe !== 'none') {
            this.spawnAndBroadcastDrop(
              m.hasPickaxe === 'diamond' ? 'pickaxe_diamond' : 'pickaxe_iron',
              m.hasPickaxe === 'diamond' ? 0x38bdf8 : 0xcbd5e1,
              m.hasPickaxe === 'diamond' ? '#38bdf8' : '#cbd5e1',
              m.name,
              m.group.position.clone().add(new THREE.Vector3(0.4, 0.2, 0.2))
            );
          }
          this.callbacks.onToast(`${m.name} раздавлена дверью! Можно забрать её кирку и тело [E]`, 3200);
        } else {
          const side: 'left' | 'right' = lateralSigned < 0 ? 'left' : 'right';
          if (side === 'left' && m.leftArmAttached) {
            m.leftArmAttached = false;
            this.sfx.playSeverCrunch();
            this.spawnBurst(m.group.position.x, 1.1, m.group.position.z, 0xdc2626, 16, 3.5, 5);
            this.spawnAndBroadcastDrop('arm', m.leftArmColorHex, m.colorCss, m.name, m.group.position);
            this.callbacks.onToast(`${m.name} потеряла руку под дверью! Подберите её [E]`, 3200);
          } else if (side === 'right' && m.rightArmAttached) {
            m.rightArmAttached = false;
            this.sfx.playSeverCrunch();
            this.spawnBurst(m.group.position.x, 1.1, m.group.position.z, 0xdc2626, 16, 3.5, 5);
            this.spawnAndBroadcastDrop('arm', m.rightArmColorHex, m.colorCss, m.name, m.group.position);
            this.callbacks.onToast(`${m.name} потеряла руку под дверью! Подберите её [E]`, 3200);
          }
        }
      }
    }
  }

  private spawnAndBroadcastDrop(
    kind: DroppedBodyPart['kind'],
    colorHex: number,
    colorCss: string,
    ownerName: string,
    pos: THREE.Vector3
  ): void {
    const part = spawnDroppedPartMesh(this.scene, kind, colorHex, colorCss, ownerName, pos);
    this.droppedParts.push(part);
    if (this.mpSnapshot.roomCode) {
      this.mp.sendDropSpawn({
        id: part.id,
        kind: part.kind,
        colorHex: part.colorHex,
        colorCss: part.colorCss,
        ownerName: part.ownerName,
        x: part.position.x,
        y: part.position.y,
        z: part.position.z,
      });
    }
  }

  private dropPlayerPickaxeIfAny(): void {
    const tier = this.save.ownedShopItems.includes('pickaxe_diamond')
      ? 'pickaxe_diamond'
      : this.save.ownedShopItems.includes('pickaxe_iron')
      ? 'pickaxe_iron'
      : null;
    if (!tier) return;
    this.spawnAndBroadcastDrop(
      tier,
      tier === 'pickaxe_diamond' ? 0x38bdf8 : 0xcbd5e1,
      tier === 'pickaxe_diamond' ? '#38bdf8' : '#cbd5e1',
      'Игрок',
      this.pos
    );
  }

  private dropPlayerFlashlight(atPos: THREE.Vector3): void {
    if (!this.hasFlashlight) return;
    this.hasFlashlight = false;
    this.flashlightInBackpack = false;
    this.toggleFlashlight(false);
    const dropSpot = atPos.clone().add(new THREE.Vector3(0.28, 0.35, 0.25));
    this.spawnAndBroadcastDrop('flashlight', 0xfacc15, '#facc15', 'Фонарик', dropSpot);
  }

  private killPlayerByDoor(door: IronDoor, mode: 'split_half' | 'body_head'): void {
    if (this.cheats.godMode) {
      this.callbacks.onToast(`Дверь «${door.label}» не пробила Бессмертие!`, 1800);
      return;
    }
    this.sfx.playSeverCrunch();
    this.camShake = 0.9;
    this.callbacks.onDamageFlash();
    const myColorCss = GORILLA_COLORS.find((c) => c.hex === this.save.bodyColorHex)?.css || '#3b2f2c';
    if (mode === 'split_half') {
      this.spawnAndBroadcastDrop('half_upper', this.save.bodyColorHex, myColorCss, 'Игрок', this.pos);
      this.spawnAndBroadcastDrop('half_lower', this.save.bodyColorHex, myColorCss, 'Игрок', this.pos);
    }
    this.dropPlayerPickaxeIfAny();
    if (!this.flashlightInBackpack) this.dropPlayerFlashlight(this.pos);
    this.hp = 0;
    this.endRun(
      false,
      mode === 'split_half'
        ? `Вы стояли прямо посередине под «${door.label}» — вас разрубило пополам!`
        : `Железная дверь «${door.label}» раздавила вас!`
    );
  }

  public severPlayerArm(side: 'left' | 'right', reason = 'другой рукой'): void {
    if (side === 'left' && !this.leftArmAttached) {
      if (this.rightArmAttached) side = 'right';
      else {
        this.callbacks.onToast('Обе руки уже отрублены!');
        return;
      }
    } else if (side === 'right' && !this.rightArmAttached) {
      if (this.leftArmAttached) side = 'left';
      else {
        this.callbacks.onToast('Обе руки уже отрублены!');
        return;
      }
    }

    const lostColorHex =
      side === 'left'
        ? this.save.leftArmColorHex ?? this.save.bodyColorHex
        : this.save.rightArmColorHex ?? this.save.bodyColorHex;
    const lostColorCss = GORILLA_COLORS.find((c) => c.hex === lostColorHex)?.css || '#94a3b8';

    if (side === 'left') this.leftArmAttached = false;
    else this.rightArmAttached = false;

    this.sfx.playSeverCrunch();
    this.camShake = 0.5;
    this.callbacks.onDamageFlash();
    this.hp = Math.max(10, this.hp - 22);

    const dropPos = this.pos.clone().add(new THREE.Vector3(side === 'left' ? -0.5 : 0.5, 0.5, 0));
    this.spawnBurst(dropPos.x, 1.1, dropPos.z, 0xdc2626, 20, 4, 6);
    this.spawnAndBroadcastDrop('arm', lostColorHex, lostColorCss, 'Игрок', dropPos);

    let droppedLightMsg = '';
    if (
      this.hasFlashlight &&
      !this.flashlightInBackpack &&
      (this.flashlightHand === side || (!this.leftArmAttached && !this.rightArmAttached))
    ) {
      this.dropPlayerFlashlight(dropPos);
      droppedLightMsg = ' Фонарик выпал из руки!';
    }

    this.syncGorillaAppearance();
    const armsLeft = (this.leftArmAttached ? 1 : 0) + (this.rightArmAttached ? 1 : 0);
    this.callbacks.onToast(
      armsLeft === 0
        ? `ОБЕ РУКИ ОТОРВАНЫ! Вы не можете двигаться!${droppedLightMsg}`
        : `Оторвана ${side === 'left' ? 'левая' : 'правая'} рука (${reason}) — вы двигаетесь медленнее!${droppedLightMsg}`,
      3800
    );
  }

  public severOwnArmWithOtherHand(): void {
    if (!this.started || this.paused || this.ended) return;
    if (!this.leftArmAttached && !this.rightArmAttached) {
      this.callbacks.onToast('У вас нет рук!');
      return;
    }
    if (this.leftArmAttached && this.rightArmAttached) {
      this.gorillaRig.triggerSwing('right');
      this.severPlayerArm('left', 'отрублена другой рукой');
    } else if (this.leftArmAttached) {
      this.severPlayerArm('left', 'отрублена');
    } else {
      this.severPlayerArm('right', 'отрублена');
    }
  }

  public graftHeldArmToSelf(): void {
    if (!this.heldPart || this.heldPart.kind !== 'arm') return;
    if (!this.leftArmAttached && !this.rightArmAttached) {
      // Shouldn't normally happen, allow emergency reattach if holding somehow
    }

    let slot: 'left' | 'right' = 'left';
    if (!this.leftArmAttached) slot = 'left';
    else if (!this.rightArmAttached) slot = 'right';
    else slot = 'left';

    if (slot === 'left') {
      this.leftArmAttached = true;
      this.save.leftArmColorHex = this.heldPart.colorHex;
    } else {
      this.rightArmAttached = true;
      this.save.rightArmColorHex = this.heldPart.colorHex;
    }

    const colorName = GORILLA_COLORS.find((c) => c.hex === this.heldPart?.colorHex)?.name || 'новая';
    this.heldPart = null;
    this.hp = Math.min(100, this.hp + 20);
    savePersistentData(this.save);
    this.syncGorillaAppearance();
    this.sfx.playSewHeal();
    this.callbacks.onSaveChanged({ ...this.save });
    this.callbacks.onToast(`Рука пришита (${colorName} цвет сохранён)!`, 3000);
  }

  private updateCompanionsAndParts(dt: number): void {
    const monsterPositions = this.monsters.map((m) => m.group.position);
    const botHits = updateCompanions(
      this.companions,
      dt,
      this.world.colliders,
      this.pos,
      !this.ended && !this.screamerActive,
      monsterPositions,
      this.droppedParts
    );

    for (const hit of botHits) {
      this.applyBotCounterAttack(hit.botName, hit.pushX, hit.pushZ);
    }

    for (const p of this.droppedParts) {
      if (p.position.y > 0.25) {
        p.vy -= 14 * dt;
        p.position.y = Math.max(0.25, p.position.y + p.vy * dt);
      }
      p.mesh.rotation.y += dt * 0.85;
    }

    // Companion monkeys pick up severed arms lying nearby and sew them on!
    for (const m of this.companions) {
      if (!m.alive) continue;
      if (!m.leftArmAttached || !m.rightArmAttached) {
        for (let i = 0; i < this.droppedParts.length; i++) {
          const part = this.droppedParts[i];
          if (part.kind !== 'arm') continue;
          if (m.group.position.distanceTo(part.position) < 2.0) {
            if (!m.leftArmAttached) {
              m.leftArmAttached = true;
              setCompanionArmColor(m, 'left', part.colorHex);
            } else {
              m.rightArmAttached = true;
              setCompanionArmColor(m, 'right', part.colorHex);
            }
            this.scene.remove(part.mesh);
            this.droppedParts.splice(i, 1);
            if (this.mpSnapshot.roomCode) this.mp.sendDropTake(part.id);
            this.sfx.playSewHeal();
            this.callbacks.onToast(`${m.name} подобрала руку и пришила её себе!`, 2600);
            break;
          }
        }
      }
    }
  }

  public setGorillaBodyColor(colorHex: number): void {
    this.save.bodyColorHex = colorHex;
    this.save.leftArmColorHex = null;
    this.save.rightArmColorHex = null;
    savePersistentData(this.save);
    this.syncGorillaAppearance();
    this.callbacks.onSaveChanged({ ...this.save });
  }

  // ============================================================
  // PURE ARM-BASED GORILLA SWING & IRON MINING
  // ============================================================
  public gorillaSwing(hand?: 'left' | 'right'): void {
    if (!this.started || this.paused || this.ended || this.screamerActive) return;

    if (!this.leftArmAttached && !this.rightArmAttached) {
      this.callbacks.onToast('Обе руки оторваны! Вы не можете двигаться и бить.');
      return;
    }

    const chosen: 'left' | 'right' = hand || this.nextSwingHand;
    // STRICT CHECK: cannot use an arm that was severed!
    if (chosen === 'left' && !this.leftArmAttached) {
      if (hand) {
        this.callbacks.onToast('Левая рука оторвана! Работайте правой рукой.');
        return;
      }
      if (!this.rightArmAttached) return;
      this.gorillaSwing('right');
      return;
    }
    if (chosen === 'right' && !this.rightArmAttached) {
      if (hand) {
        this.callbacks.onToast('Правая рука оторвана! Работайте левой рукой.');
        return;
      }
      if (!this.leftArmAttached) return;
      this.gorillaSwing('left');
      return;
    }

    this.nextSwingHand = chosen === 'left' ? 'right' : 'left';
    this.gorillaRig.triggerSwing(chosen);
    this.sfx.init();

    if (this.renderer.xr.isPresenting) {
      const xrCam = this.renderer.xr.getCamera();
      xrCam.getWorldDirection(_camDir);
      xrCam.getWorldPosition(_rayOrigin);
    } else {
      _camDir.set(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ')).normalize();
      _rayOrigin.set(this.pos.x, this.pos.y + P_EYE, this.pos.z);
    }

    const longMul = this.cheats.longArms ? 2.5 : 1.0;
    const combatReach = 3.2 * longMul;

    // 1. Check PvP hit against Remote Multiplayer Players
    if (this.mpSnapshot.roomCode) {
      const remotes = this.mp.getRemotePlayers();
      let bestTarget: (typeof remotes)[number] | null = null;
      let bestDist = combatReach;
      for (const rp of remotes) {
        if (!rp.alive) continue;
        const dx = rp.x - _rayOrigin.x;
        const dy = rp.y + 1.0 - _rayOrigin.y;
        const dz = rp.z - _rayOrigin.z;
        const d = Math.hypot(dx, dy, dz);
        if (d < bestDist) {
          const dot = (dx * _camDir.x + dy * _camDir.y + dz * _camDir.z) / (d || 1);
          if (dot > 0.35) {
            bestDist = d;
            bestTarget = rp;
          }
        }
      }
      if (bestTarget) {
        const dmg = this.cheats.onePunch ? 100 : 35;
        const kbPower = this.cheats.onePunch ? 14 : 7.5;
        const kbX = _camDir.x * kbPower;
        const kbZ = _camDir.z * kbPower;
        const kbY = this.cheats.onePunch ? 7.5 : 4.2;
        this.mp.sendPlayerHit(bestTarget.id, dmg, kbX, kbY, kbZ);
        this.sfx.playGorillaSlap(true);
        this.camShake = 0.22;
        this.spawnBurst(bestTarget.x, bestTarget.y + 1.0, bestTarget.z, 0xf43f5e, 18, 4.5, 5);
        this.callbacks.onToast(
          this.cheats.onePunch
            ? `НОКАУТ! ${bestTarget.name} сбит с 1 удара (-100 HP)!`
            : `Удар по ${bestTarget.name} (-${dmg} HP)!`,
          1800
        );
        return;
      }
    }

    // 2. Check punch/kill against Companion Monkey Bots
    let bestBot: CompanionMonkey | null = null;
    let bestBotDist = combatReach;
    for (const bot of this.companions) {
      if (!bot.alive) continue;
      const dx = bot.group.position.x - _rayOrigin.x;
      const dy = bot.group.position.y + 1.0 - _rayOrigin.y;
      const dz = bot.group.position.z - _rayOrigin.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < bestBotDist) {
        const dot = (dx * _camDir.x + dy * _camDir.y + dz * _camDir.z) / (d || 1);
        if (dot > 0.35) {
          bestBotDist = d;
          bestBot = bot;
        }
      }
    }
    if (bestBot) {
      const dmg = this.cheats.onePunch ? 100 : 38;
      bestBot.hp -= dmg;
      this.sfx.playGorillaSlap(true);
      this.camShake = 0.2;

      const pushDist = this.cheats.onePunch ? 2.4 : 0.9;
      const nx = bestBot.group.position.x + _camDir.x * pushDist;
      const nz = bestBot.group.position.z + _camDir.z * pushDist;
      if (!isBlocked(nx, nz, this.world.colliders, 0.45)) {
        bestBot.group.position.x = nx;
        bestBot.group.position.z = nz;
      }

      if (bestBot.hp <= 0) {
        bestBot.alive = false;
        bestBot.group.visible = false;
        this.sfx.playSeverCrunch();
        this.spawnBurst(bestBot.group.position.x, 1.0, bestBot.group.position.z, 0xdc2626, 28, 5, 6);
        this.spawnAndBroadcastDrop(
          'half_upper',
          bestBot.colorHex,
          bestBot.colorCss,
          bestBot.name,
          bestBot.group.position.clone().add(new THREE.Vector3(-0.3, 0.3, 0.2))
        );
        this.spawnAndBroadcastDrop(
          'half_lower',
          bestBot.colorHex,
          bestBot.colorCss,
          bestBot.name,
          bestBot.group.position.clone().add(new THREE.Vector3(0.3, 0.2, -0.2))
        );
        if (bestBot.hasPickaxe !== 'none') {
          this.spawnAndBroadcastDrop(
            bestBot.hasPickaxe === 'diamond' ? 'pickaxe_diamond' : 'pickaxe_iron',
            bestBot.hasPickaxe === 'diamond' ? 0x38bdf8 : 0xcbd5e1,
            bestBot.hasPickaxe === 'diamond' ? '#38bdf8' : '#cbd5e1',
            bestBot.name,
            bestBot.group.position
          );
        }
        this.save.coins += 40;
        savePersistentData(this.save);
        this.callbacks.onSaveChanged({ ...this.save });
        this.callbacks.onToast(`${bestBot.name} повержена! +40 монет (можно возродить в ЧИТАХ)`, 2800);
      } else {
        bestBot.aggroTimer = 14.0;
        bestBot.attackCooldown = 0.45;
        this.spawnBurst(bestBot.group.position.x, 1.1, bestBot.group.position.z, 0xfbbf24, 12, 3.5, 4);
        this.callbacks.onToast(`${bestBot.name}: ${bestBot.hp} HP — разозлилась и бежит бить вас!`, 1800);
      }
      return;
    }

    // 3. Check punch against Monsters / Crawlers / Drones
    for (const c of this.crawlers) {
      const dx = c.group.position.x - _rayOrigin.x;
      const dy = c.group.position.y + 0.4 - _rayOrigin.y;
      const dz = c.group.position.z - _rayOrigin.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < combatReach + 0.3 && (dx * _camDir.x + dy * _camDir.y + dz * _camDir.z) / (d || 1) > 0.35) {
        c.stunTimer = this.cheats.onePunch ? 6.5 : 2.5;
        this.sfx.playGorillaSlap(true);
        this.spawnBurst(c.group.position.x, 0.5, c.group.position.z, 0xff3355, 16, 4.5, 4);
        this.callbacks.onToast(this.cheats.onePunch ? 'Паук оглушён надолго!' : 'Паук отброшен!', 1400);
        return;
      }
    }
    for (const dr of this.drones) {
      const dx = dr.group.position.x - _rayOrigin.x;
      const dy = dr.group.position.y - _rayOrigin.y;
      const dz = dr.group.position.z - _rayOrigin.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < combatReach + 0.6 && (dx * _camDir.x + dy * _camDir.y + dz * _camDir.z) / (d || 1) > 0.35) {
        dr.fleeTimer = this.cheats.onePunch ? 7.0 : 2.5;
        this.sfx.playGorillaSlap(true);
        this.spawnBurst(dr.group.position.x, dr.group.position.y, dr.group.position.z, 0x38bdf8, 16, 4.5, 3);
        this.callbacks.onToast('Дрон отброшен ударом!', 1400);
        return;
      }
    }
    if (this.cheats.onePunch) {
      for (const mob of this.monsters) {
        const dx = mob.group.position.x - _rayOrigin.x;
        const dy = mob.group.position.y + 1.4 - _rayOrigin.y;
        const dz = mob.group.position.z - _rayOrigin.z;
        const d = Math.hypot(dx, dy, dz);
        if (d < combatReach + 1.0 && (dx * _camDir.x + dy * _camDir.y + dz * _camDir.z) / (d || 1) > 0.3) {
          mob.state = 'FLEE';
          mob.fleeTimer = 8.5;
          const nx = mob.group.position.x + _camDir.x * 3.0;
          const nz = mob.group.position.z + _camDir.z * 3.0;
          if (!isBlocked(nx, nz, this.world.colliders, 0.7)) {
            mob.group.position.x = nx;
            mob.group.position.z = nz;
          }
          this.save.coins += 25;
          savePersistentData(this.save);
          this.callbacks.onSaveChanged({ ...this.save });
          this.sfx.playScare();
          this.camShake = 0.28;
          this.spawnBurst(mob.group.position.x, 1.8, mob.group.position.z, 0xf43f5e, 26, 6, 4);
          this.callbacks.onToast('Монстр отброшен убойным ударом! +25 монет', 2200);
          return;
        }
      }
    }

    let hitOre = false;
    const baseReach = this.save.ownedShopItems.includes('pickaxe_diamond')
      ? 4.2
      : this.save.ownedShopItems.includes('pickaxe_iron')
      ? 3.8
      : 3.4;
    const reach = baseReach * longMul;

    for (const vein of this.world.oreVeins) {
      if (!vein.active) continue;
      const dx = vein.position.x - _rayOrigin.x;
      const dy = vein.position.y - _rayOrigin.y;
      const dz = vein.position.z - _rayOrigin.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < reach) {
        const dot = (dx * _camDir.x + dy * _camDir.y + dz * _camDir.z) / (d || 1);
        if (dot > 0.55) {
          this.mineOreVein(vein);
          hitOre = true;
          break;
        }
      }
    }
    if (hitOre) return;

    if (this.gorillaPushCooldown > 0) {
      this.sfx.playGorillaSlap(false);
      return;
    }

    _ray.set(_rayOrigin, _camDir);
    let wallHitDist = 999;
    for (let i = 0; i < this.world.colliders.length; i++) {
      if (_ray.intersectBox(this.world.colliders[i], _hitPt)) {
        const dist = _hitPt.distanceTo(_rayOrigin);
        if (dist < wallHitDist) wallHitDist = dist;
      }
    }

    const armCount = (this.leftArmAttached ? 1 : 0) + (this.rightArmAttached ? 1 : 0);
    const armPower = armCount === 1 ? 0.62 : 1.0;
    const speedCheatMul = this.cheats.speedBoost ? 1.45 : 1.0;
    const longPushMul = this.cheats.longArms ? 1.35 : 1.0;
    const boost = (this.save.ownedShopItems.includes('boost_gloves') ? 1.32 : 1.0) * armPower * speedCheatMul * longPushMul;

    if (wallHitDist <= 1.9 * longMul) {
      this.vel.y = Math.max(this.vel.y, 7.6 * boost);
      this.vel.x -= _camDir.x * 4.5 * boost;
      this.vel.z -= _camDir.z * 4.5 * boost;
      this.onGround = false;
      this.gorillaPushCooldown = armCount === 1 ? 0.36 : 0.24;
      this.camShake = 0.14;
      this.sfx.playGorillaSlap(true);
      this.spawnBurst(_hitPt.x, _hitPt.y, _hitPt.z, 0x94a3b8, 8, 2.5, 4);
    } else if (this.onGround || this.pitch < -0.35 || this.cheats.fly) {
      this.vel.y = Math.max(this.vel.y, 6.2 * boost);
      this.vel.x += _camDir.x * 5.4 * boost;
      this.vel.z += _camDir.z * 5.4 * boost;
      this.onGround = false;
      this.gorillaPushCooldown = armCount === 1 ? 0.4 : 0.28;
      this.sfx.playGorillaSlap(false);
    } else {
      this.sfx.playClick();
    }
  }

  private mineOreVein(vein: WorldBuildResult['oreVeins'][number]): void {
    const hasDiamond = this.save.ownedShopItems.includes('pickaxe_diamond');
    const hasIron = this.save.ownedShopItems.includes('pickaxe_iron');
    const dmg = hasDiamond ? 5 : hasIron ? 2 : 1;
    const yieldAmt = hasDiamond ? 3 : hasIron ? 2 : 1;

    vein.hp -= dmg;
    const def = ITEM_CATALOG.ore_iron;
    this.spawnBurst(vein.position.x, vein.position.y, vein.position.z, def.hex, 18, 4.2, 5);
    this.sfx.playMineHit(false);
    this.camShake = 0.16;

    if (vein.hp <= 0) {
      const cap = this.getBackpackCapacity();
      const curCount = this.getBackpackCount();
      const canTake = Math.max(0, Math.min(yieldAmt, cap - curCount));
      if (canTake <= 0) {
        this.callbacks.onToast('Рюкзак полон! Сложите железо в Сейф или Дробилку', 2600);
        vein.hp = 1;
        return;
      }
      this.backpack.ore_iron = (this.backpack.ore_iron || 0) + canTake;
      vein.active = false;
      vein.crystalGroup.visible = false;
      vein.respawnTimer = 16;
      this.stats.mined += canTake;
      this.save.totalMined += canTake;
      savePersistentData(this.save);
      this.callbacks.onSaveChanged({ ...this.save });
      this.callbacks.onToast(`Добыто: +${canTake} Железной руды`, 2000);
    } else {
      this.callbacks.onToast(`Железная жила: удар (${vein.hp} прочн.)`, 900);
    }
  }

  public getBackpackCapacity(): number {
    return this.save.ownedShopItems.includes('big_backpack') ? 28 : 12;
  }

  public getBackpackCount(): number {
    let total = 0;
    for (const k of Object.keys(this.backpack) as ItemId[]) {
      total += this.backpack[k] || 0;
    }
    return total;
  }

  // ============================================================
  // CRUSHER / SHOP / STORAGE ACTIONS
  // ============================================================
  public crushItem(itemId: ItemId, amount = 1): boolean {
    const have = this.backpack[itemId] || 0;
    const def = ITEM_CATALOG[itemId];
    if (!def.crushable || have <= 0) return false;
    const count = Math.min(have, amount);
    this.backpack[itemId] = have - count;
    if ((this.backpack[itemId] || 0) <= 0) delete this.backpack[itemId];

    this.crusherPendingCoins += def.crushCoins * count;
    this.crusherPendingShards += def.crushShards * count;
    this.crusherTimer = this.crusherDuration;
    this.save.totalCrushed += count;
    this.sfx.playCrusherGrind();
    this.spawnBurst(
      this.world.crusher.group.position.x,
      this.world.crusher.group.position.y + 2.3,
      this.world.crusher.group.position.z,
      0xf59e0b,
      24,
      5,
      6
    );
    return true;
  }

  public crushAll(): number {
    let crushed = 0;
    for (const k of Object.keys(this.backpack) as ItemId[]) {
      const def = ITEM_CATALOG[k];
      const count = this.backpack[k] || 0;
      if (def.crushable && count > 0) {
        if (this.crushItem(k, count)) crushed += count;
      }
    }
    return crushed;
  }

  public buyShopItem(shopId: ShopItemId): { ok: boolean; msg: string } {
    const item = SHOP_CATALOG.find((s) => s.id === shopId);
    if (!item) return { ok: false, msg: 'Товар не найден' };
    if (item.category !== 'consumable' && this.save.ownedShopItems.includes(shopId)) {
      return { ok: false, msg: 'Уже куплено' };
    }
    if (this.save.coins < item.price) {
      return { ok: false, msg: `Не хватает монет (${this.save.coins}/${item.price})` };
    }

    this.save.coins -= item.price;
    if (item.category === 'consumable') {
      if (shopId === 'medkit_pack') {
        this.hp = 100;
        this.battery = 100;
        this.stamina = 100;
      } else if (shopId === 'surgical_kit') {
        this.hp = 100;
        this.battery = 100;
        this.leftArmAttached = true;
        this.rightArmAttached = true;
      }
    } else {
      this.save.ownedShopItems = [...this.save.ownedShopItems, shopId];
      if (item.category === 'cosmetic') {
        this.save.equippedCosmetics = [...this.save.equippedCosmetics, shopId];
      }
    }

    savePersistentData(this.save);
    this.syncGorillaAppearance();
    this.sfx.playCash();
    this.callbacks.onSaveChanged({ ...this.save });
    this.callbacks.onToast(`Куплено: ${item.name}!`, 2400);
    return { ok: true, msg: 'Успешно куплено!' };
  }

  public toggleCosmetic(shopId: ShopItemId): void {
    if (!this.save.ownedShopItems.includes(shopId)) return;
    const isEq = this.save.equippedCosmetics.includes(shopId);
    this.save.equippedCosmetics = isEq
      ? this.save.equippedCosmetics.filter((id) => id !== shopId)
      : [...this.save.equippedCosmetics, shopId];
    savePersistentData(this.save);
    this.syncGorillaAppearance();
    this.sfx.playClick();
    this.callbacks.onSaveChanged({ ...this.save });
  }

  public depositToVault(itemId: ItemId, amount = 1): boolean {
    const have = this.backpack[itemId] || 0;
    if (have <= 0) return false;
    const count = Math.min(have, amount);
    this.backpack[itemId] = have - count;
    if ((this.backpack[itemId] || 0) <= 0) delete this.backpack[itemId];

    this.save.vault[itemId] = (this.save.vault[itemId] || 0) + count;
    savePersistentData(this.save);
    this.syncVaultTrophies();
    this.sfx.playVaultLatch();
    this.callbacks.onSaveChanged({ ...this.save });
    return true;
  }

  public depositAllToVault(): number {
    let moved = 0;
    for (const k of Object.keys(this.backpack) as ItemId[]) {
      const c = this.backpack[k] || 0;
      if (c > 0 && this.depositToVault(k, c)) moved += c;
    }
    return moved;
  }

  public withdrawFromVault(itemId: ItemId, amount = 1): boolean {
    const stored = this.save.vault[itemId] || 0;
    if (stored <= 0) return false;
    const space = this.getBackpackCapacity() - this.getBackpackCount();
    if (space <= 0) {
      this.callbacks.onToast('Рюкзак полон!', 1800);
      return false;
    }
    const count = Math.min(stored, amount, space);
    this.save.vault[itemId] = stored - count;
    if ((this.save.vault[itemId] || 0) <= 0) delete this.save.vault[itemId];

    this.backpack[itemId] = (this.backpack[itemId] || 0) + count;
    savePersistentData(this.save);
    this.syncVaultTrophies();
    this.sfx.playVaultLatch();
    this.callbacks.onSaveChanged({ ...this.save });
    return true;
  }

  public updateSaveObject(newSave: PersistentSave): void {
    this.save = newSave;
    this.sfx.setVolume(newSave.settings.volume);
    this.sfx.setMuted(newSave.settings.muted);
    this.applyQualitySettings(newSave.settings.quality);
    this.syncGorillaAppearance();
    this.syncVaultTrophies();
    this.callbacks.onSaveChanged({ ...newSave });
  }

  private syncVaultTrophies(): void {
    const tg = this.world.storage.trophyGroup;
    while (tg.children.length > 0) {
      tg.remove(tg.children[0]);
    }
    let idx = 0;
    for (const k of Object.keys(this.save.vault) as ItemId[]) {
      const count = this.save.vault[k] || 0;
      if (count <= 0) continue;
      const def = ITEM_CATALOG[k];
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        new THREE.MeshStandardMaterial({
          color: def.hex,
          emissive: def.hex,
          emissiveIntensity: 0.7,
          roughness: 0.2,
          metalness: 0.6,
        })
      );
      gem.position.set(-0.55 + (idx % 5) * 0.27, 0.16 + Math.floor(idx / 5) * 0.28, 0.15);
      tg.add(gem);
      idx++;
      if (idx >= 10) break;
    }
  }

  private applyBotCounterAttack(botName: string, pushX: number, pushZ: number): void {
    if (this.ended || this.screamerActive) return;
    this.seatedSeat = null;
    this.sfx.playGorillaSlap(true);
    this.spawnBurst(this.pos.x, this.pos.y + 1.0, this.pos.z, 0xf43f5e, 18, 4.5, 5);

    if (this.cheats.godMode) {
      this.callbacks.onToast(`Бессмертие заблокировало удар от ${botName}!`, 1600);
      return;
    }

    this.hp = Math.max(0, this.hp - 18);
    this.hurtCooldown = 0.55;
    this.knockdownTimer = 1.35;
    this.knockdownRollDir = Math.random() < 0.5 ? 1 : -1;
    this.vel.x = pushX * 7.8;
    this.vel.z = pushZ * 7.8;
    this.vel.y = 4.6;
    this.onGround = false;
    this.camShake = 0.72;
    this.stats.hits++;
    this.sfx.playHurt();
    this.callbacks.onDamageFlash();
    this.callbacks.onToast(`${botName} ударила и сбила вас с ног! (-18 HP)`, 2200);

    if (this.hp <= 0 && !this.ended) {
      this.dropPlayerPickaxeIfAny();
      if (!this.flashlightInBackpack) this.dropPlayerFlashlight(this.pos);
      this.endRun(false, `${botName} нокаутировала вас в ответ на драку!`);
    }
  }

  private standUpFromSeat(): void {
    if (!this.seatedSeat) return;
    const fireCenter = this.world.campfire.center;
    const dx = this.seatedSeat.pos.x - fireCenter.x;
    const dz = this.seatedSeat.pos.z - fireCenter.z;
    const len = Math.hypot(dx, dz) || 1;
    this.pos.set(
      this.seatedSeat.pos.x + (dx / len) * 1.15,
      0,
      this.seatedSeat.pos.z + (dz / len) * 1.15
    );
    this.vel.set(0, 0, 0);
    this.seatedSeat = null;
    this.onGround = true;
    this.sfx.playClick();
  }

  // ============================================================
  // PLAYER & PURE ARM GORILLA LOCOMOTION + ZERO ESCAPE BOUNDS
  // ============================================================
  private updatePlayer(dt: number): void {
    const armCount = (this.leftArmAttached ? 1 : 0) + (this.rightArmAttached ? 1 : 0);
    let ix = 0;
    let iz = 0;
    let flyVertical = 0;
    let sprint = false;

    const longPushBonus = this.cheats.longArms ? 1.38 : 1.0;
    const speedCheatMul = this.cheats.speedBoost ? 2.15 : 1.0;

    if (this.knockdownTimer > 0) {
      this.knockdownTimer = Math.max(0, this.knockdownTimer - dt);
    }

    // Handle seated position at Campfire Log Bench
    if (this.seatedSeat) {
      let wantsStand = Boolean(this.keys['Space']);
      if (this.isTouchDevice()) {
        if (Math.hypot(this.joyVec.x, this.joyVec.y) > 0.35) wantsStand = true;
      } else if (
        this.keys['KeyW'] ||
        this.keys['KeyS'] ||
        this.keys['KeyA'] ||
        this.keys['KeyD'] ||
        this.keys['ArrowUp'] ||
        this.keys['ArrowDown'] ||
        this.keys['ArrowLeft'] ||
        this.keys['ArrowRight']
      ) {
        wantsStand = true;
      }

      if (wantsStand) {
        this.standUpFromSeat();
      } else {
        this.pos.set(this.seatedSeat.pos.x, this.seatedSeat.seatHeight, this.seatedSeat.pos.z);
        this.vel.set(0, 0, 0);
        this.onGround = true;
        this.hp = Math.min(100, this.hp + dt * 4.5);
        this.stamina = Math.min(100, this.stamina + dt * 22);
        this.seatedHealToastTimer += dt;
        this.playerRig.position.copy(this.pos);
        if (!this.renderer.xr.isPresenting) {
          this.camera.position.set(0, 1.08, 0);
          this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
        }
        this.gorillaRig.update(dt, this.headBobPhase, 0, false, this.renderer.xr.isPresenting, armCount);
        return;
      }
    }

    const canControl = (armCount > 0 || this.cheats.fly) && this.knockdownTimer <= 0.25;

    if (canControl) {
      if (this.renderer.xr.isPresenting) {
        for (let i = 0; i < this.xrControllers.length; i++) {
          const c = this.xrControllers[i];
          const gp = c.userData.src?.gamepad;
          const handAttached = i === 0 ? this.leftArmAttached : this.rightArmAttached;
          if (!gp) continue;

          if (i === 0 && gp.axes.length >= 4) {
            if (Math.abs(gp.axes[2]) > 0.15) ix = gp.axes[2];
            if (Math.abs(gp.axes[3]) > 0.15) iz = gp.axes[3];
            const stickClick = gp.buttons[3]?.pressed || false;
            if (stickClick && !this.xrPrevStickClick) {
              if (this.vrCheatMenu) {
                this.vrCheatMenu.setOpen(!this.vrCheatMenu.isOpen(), this.cheats);
              }
              this.callbacks.onToggleCheatPanel?.();
            }
            this.xrPrevStickClick = stickClick;
          } else if (i === 1 && gp.axes.length >= 4) {
            // Smooth full 360° VR thumbstick rotation (works alongside roomscale 360° head turning!)
            if (Math.abs(gp.axes[2]) > 0.16) {
              this.playerRig.rotation.y -= gp.axes[2] * 2.85 * dt;
            }
            if (this.cheats.fly && Math.abs(gp.axes[3]) > 0.18) {
              flyVertical = -gp.axes[3];
            }
          }

          // Physical 360° Gorilla Tag VR arm velocity push in full world space
          const gripPressed = gp.buttons[1]?.pressed || false;
          _ctrlDelta.subVectors(c.position, this.xrPrevPos[i]);
          if (
            handAttached &&
            gripPressed &&
            _ctrlDelta.y < -0.022 &&
            (this.onGround || c.position.y < 0.78 * longPushBonus || this.cheats.fly)
          ) {
            const boost = (this.save.ownedShopItems.includes('boost_gloves') ? 1.35 : 1.0) * longPushBonus * (this.cheats.speedBoost ? 1.35 : 1.0);
            this.xrWorldDelta.copy(_ctrlDelta).applyAxisAngle(_upAxis, this.playerRig.rotation.y);
            this.vel.x -= this.xrWorldDelta.x * 95 * boost;
            this.vel.z -= this.xrWorldDelta.z * 95 * boost;
            this.vel.y = Math.max(this.vel.y, Math.min(11.5, -_ctrlDelta.y * 140 * boost));
            this.onGround = false;
            this.sfx.playGorillaSlap(true);
          }
          this.xrPrevPos[i].copy(c.position);

          if (gripPressed && handAttached) sprint = true;
          if (i === 1 && gp.buttons[4]?.pressed && !this.xrPrevA) {
            if (this.cheats.fly) flyVertical = 1;
            else this.jumpBufferTimer = 0.16;
          } else if (i === 1 && gp.buttons[4]?.pressed && this.cheats.fly) {
            flyVertical = 1;
          }
          if (i === 1) this.xrPrevA = gp.buttons[4]?.pressed || false;
          if (i === 1 && gp.buttons[5]?.pressed && !this.xrPrevB) this.toggleFlashlight();
          if (i === 1) this.xrPrevB = gp.buttons[5]?.pressed || false;
          if (i === 0 && gp.buttons[4]?.pressed && !this.xrPrevX) this.severOwnArmWithOtherHand();
          if (i === 0) this.xrPrevX = gp.buttons[4]?.pressed || false;
          if (i === 0 && gp.buttons[5]?.pressed && !this.xrPrevY) this.toggleFlashlightBackpack();
          if (i === 0) this.xrPrevY = gp.buttons[5]?.pressed || false;

          const trig = gp.buttons[0]?.pressed || false;
          if (trig && !this.xrPrevTrigger[i]) {
            if (i === 1 && this.vrCheatMenu?.isOpen()) {
              const act = this.vrCheatMenu.tryTriggerClick(c);
              if (act) {
                if (act === 'close') this.vrCheatMenu.setOpen(false, this.cheats);
                else if (act === 'respawn') this.respawnAllBots();
                else this.toggleCheat(act);
                this.xrPrevTrigger[i] = trig;
                continue;
              }
            }
            if (handAttached) {
              if (this.interactTarget) this.tryInteract();
              else this.gorillaSwing(i === 0 ? 'left' : 'right');
            }
          }
          this.xrPrevTrigger[i] = trig;
        }
      } else if (this.isTouchDevice()) {
        ix = this.joyVec.x;
        iz = this.joyVec.y;
        sprint = this.mobileSprint;
        if (this.cheats.fly && Math.abs(iz) > 0.15) {
          flyVertical = Math.sin(this.pitch) * -iz;
        }
      } else {
        if (this.keys['KeyW'] || this.keys['ArrowUp']) iz -= 1;
        if (this.keys['KeyS'] || this.keys['ArrowDown']) iz += 1;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) ix -= 1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) ix += 1;
        sprint = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
        if (this.cheats.fly) {
          if (this.keys['Space']) flyVertical += 1;
          if (this.keys['ControlLeft'] || this.keys['KeyZ']) flyVertical -= 1;
        } else if (this.keys['Space']) {
          this.jumpBufferTimer = 0.16;
        }
      }
    } else {
      // Zero arms or knocked down: CANNOT jump or walk!
      this.jumpBufferTimer = 0;
    }

    const il = Math.hypot(ix, iz);
    if (il > 1) {
      ix /= il;
      iz /= il;
    }
    const moving = il > 0.1 && canControl;

    if (sprint && moving && armCount === 2 && this.stamina > 0) this.stamina = Math.max(0, this.stamina - dt * 20);
    else this.stamina = Math.min(100, this.stamina + dt * 16);

    // One arm left -> noticeably slower crawl & cannot sprint!
    const armSpeedScale = this.cheats.fly ? 1.0 : armCount === 2 ? 1.0 : armCount === 1 ? 0.52 : 0.0;
    const speedBonus = (this.save.ownedShopItems.includes('boost_gloves') ? 1.18 : 1.0) * speedCheatMul;
    const canSprint = this.stamina > 5 && (armCount === 2 || this.cheats.fly);
    const spd = ((sprint && canSprint) ? BASE_SPRINT_SPEED : BASE_WALK_SPEED) * speedBonus * armSpeedScale;

    let desiredVx = 0;
    let desiredVz = 0;
    let desiredVy = 0;
    if (canControl) {
      if (this.renderer.xr.isPresenting) {
        const xrCam = this.renderer.xr.getCamera();
        xrCam.getWorldDirection(_camDir);
        if (this.cheats.fly) {
          desiredVy += _camDir.y * -iz * spd;
        }
        _camDir.y = 0;
        if (_camDir.lengthSq() > 0.01) _camDir.normalize();
        desiredVx = (_camDir.x * -iz + -_camDir.z * ix) * spd;
        desiredVz = (_camDir.z * -iz + _camDir.x * ix) * spd;
      } else {
        desiredVx = (ix * Math.cos(this.yaw) + iz * Math.sin(this.yaw)) * spd;
        desiredVz = (-ix * Math.sin(this.yaw) + iz * Math.cos(this.yaw)) * spd;
        if (this.cheats.fly) {
          desiredVy += Math.sin(this.pitch) * -iz * spd * 0.85;
        }
      }
    }

    const controlBlend = this.cheats.fly
      ? Math.min(1, dt * 12)
      : this.knockdownTimer > 0
      ? Math.min(1, dt * 3.5)
      : this.onGround
      ? Math.min(1, dt * 16)
      : Math.min(1, dt * 5.5);
    this.vel.x += (desiredVx - this.vel.x) * controlBlend;
    this.vel.z += (desiredVz - this.vel.z) * controlBlend;

    if (this.cheats.fly) {
      desiredVy += flyVertical * 8.5 * speedCheatMul;
      this.vel.y += (desiredVy - this.vel.y) * Math.min(1, dt * 12);
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.gorillaPushCooldown = Math.max(0, this.gorillaPushCooldown - dt);
    } else {
      this.vel.y -= GRAVITY * dt;
      this.coyoteTimer = this.onGround ? 0.15 : Math.max(0, this.coyoteTimer - dt);
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      this.gorillaPushCooldown = Math.max(0, this.gorillaPushCooldown - dt);

      if (canControl && armCount > 0 && this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        const jumpCheat = this.cheats.speedBoost ? 1.28 : 1.0;
        this.vel.y =
          JUMP_VEL *
          (armCount === 1 ? 0.68 : 1.0) *
          (this.save.ownedShopItems.includes('boost_gloves') ? 1.12 : 1.0) *
          jumpCheat;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.sfx.playGorillaSlap(true);
      }
    }

    // Sub-stepped horizontal movement prevents tunneling through walls or leaving the map!
    const totalDx = this.vel.x * dt;
    const totalDz = this.vel.z * dt;
    const subSteps = Math.max(1, Math.ceil(Math.hypot(totalDx, totalDz) / 0.18));
    for (let s = 0; s < subSteps; s++) {
      this.pos.x += totalDx / subSteps;
      this.resolveHorizontal();
      this.pos.z += totalDz / subSteps;
      this.resolveHorizontal();
    }

    this.pos.y += this.vel.y * dt;
    const wasG = this.onGround;
    const grounded = this.resolveVertical();
    this.onGround = this.cheats.fly ? false : grounded;
    if (!wasG && grounded && !this.cheats.fly) {
      this.camShake = Math.min(0.25, Math.abs(this.vel.y) * 0.016);
    }
    if (grounded && this.vel.y < 0) this.vel.y = 0;

    // Strict sealed facility & winter courtyard boundary clamp! (Impossible to leave map)
    this.clampInsideFacility();

    const tNoise = moving ? (canSprint && sprint ? 0.85 : 0.48) : 0.05;
    this.noiseLevel += (tNoise - this.noiseLevel) * Math.min(1, dt * 4);
    if (this.noiseLevel > 0.78) this.noiseLevel = 0.78;

    const drainRate = this.save.ownedShopItems.includes('super_headlamp') ? 1.8 : 3.2;
    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - dt * drainRate);
      if (this.battery <= 0) this.toggleFlashlight(false);
    } else {
      this.battery = Math.min(100, this.battery + dt * 3.0);
    }

    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);

    // Arm-pushing rhythmic stroke & slap sound (Gorilla Tag propulsion!)
    if ((moving || horizSpeed > 0.35) && armCount > 0 && this.knockdownTimer <= 0) {
      const rate = armCount === 1 ? 7.0 : (sprint && canSprint ? 12.8 : 9.4);
      this.headBobPhase += dt * (grounded ? rate : rate * 0.55);
      if (grounded) {
        this.armSlapCooldown -= dt;
        if (this.armSlapCooldown <= 0) {
          this.sfx.playGorillaSlap(false);
          this.armSlapCooldown = (sprint && canSprint ? 0.24 : 0.36) * (armCount === 1 ? 1.45 : 1.0);
        }
      }
    }

    this.hurtCooldown = Math.max(0, this.hurtCooldown - dt);
    this.camStepOffset *= Math.pow(0.001, dt);
    if (Math.abs(this.camStepOffset) < 0.005) this.camStepOffset = 0;
    const limpRoll = armCount === 1 && horizSpeed > 0.4 ? (this.leftArmAttached ? -0.028 : 0.028) * Math.sin(this.headBobPhase) : 0;
    const kdFactor = this.knockdownTimer > 0 ? Math.min(1, this.knockdownTimer / 0.8) : 0;
    const targetRoll = ix * 0.035 + limpRoll + kdFactor * 0.44 * this.knockdownRollDir;
    this.strafeRoll += (targetRoll - this.strafeRoll) * Math.min(1, dt * 8);
    this.camShake *= Math.pow(0.001, dt);

    this.playerRig.position.copy(this.pos);
    if (!this.renderer.xr.isPresenting) {
      const eyeY = P_EYE - kdFactor * 1.08;
      this.camera.position.set(0, eyeY, 0);
      this.camera.position.y += Math.sin(this.headBobPhase * (armCount === 1 ? 1 : 2)) * 0.038 + this.camStepOffset;
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      this.camera.rotation.z = this.strafeRoll + (Math.random() - 0.5) * this.camShake;
    }

    this.gorillaRig.update(dt, this.headBobPhase, horizSpeed, !grounded, this.renderer.xr.isPresenting, armCount);
  }

  private clampInsideFacility(): void {
    if (this.pos.y < -0.5 || this.pos.y > 16.5) {
      this.pos.y = Math.max(0, Math.min(15.5, this.pos.y));
      this.vel.y = 0;
    }
    if (this.pos.z > 43.0) {
      // Outdoor Snowy Winter Plaza (x: -45..45, z: 43..113)
      if (this.pos.x < -45.0) {
        this.pos.x = -45.0;
        this.vel.x = 0;
      }
      if (this.pos.x > 45.0) {
        this.pos.x = 45.0;
        this.vel.x = 0;
      }
      if (this.pos.z > 113.0) {
        this.pos.z = 113.0;
        this.vel.z = 0;
      }
      return;
    }
    if (this.pos.x < -67.5) {
      this.pos.x = -67.5;
      this.vel.x = 0;
    }
    if (this.pos.x > 122.5) {
      this.pos.x = 122.5;
      this.vel.x = 0;
    }
    if (this.pos.z < -87.5) {
      this.pos.z = -87.5;
      this.vel.z = 0;
    }
    if (this.pos.z > 48.5) {
      this.pos.z = 48.5;
      this.vel.z = 0;
    }
  }

  private canStepUp(x: number, newY: number, z: number): boolean {
    _tn.set(x - P_RADIUS + 0.03, newY + 0.04, z - P_RADIUS + 0.03);
    _tx.set(x + P_RADIUS - 0.03, newY + P_HEIGHT, z + P_RADIUS - 0.03);
    for (let i = 0; i < this.world.colliders.length; i++) {
      const b = this.world.colliders[i];
      if (_tn.x < b.max.x && _tx.x > b.min.x && _tn.y < b.max.y && _tx.y > b.min.y && _tn.z < b.max.z && _tx.z > b.min.z) {
        return false;
      }
    }
    return true;
  }

  private resolveHorizontal(): void {
    for (let iter = 0; iter < 3; iter++) {
      _pn.set(this.pos.x - P_RADIUS, this.pos.y + 0.03, this.pos.z - P_RADIUS);
      _px.set(this.pos.x + P_RADIUS, this.pos.y + P_HEIGHT, this.pos.z + P_RADIUS);
      for (let i = 0; i < this.world.colliders.length; i++) {
        const b = this.world.colliders[i];
        if (_pn.x < b.max.x && _px.x > b.min.x && _pn.y < b.max.y && _px.y > b.min.y && _pn.z < b.max.z && _px.z > b.min.z) {
          const stepDiff = b.max.y - this.pos.y;
          if (this.vel.y <= 1.5 && stepDiff > 0.01 && stepDiff <= STEP_HEIGHT && this.canStepUp(this.pos.x, b.max.y, this.pos.z)) {
            this.pos.y = b.max.y;
            this.camStepOffset -= stepDiff;
            this.onGround = true;
            _pn.y = this.pos.y + 0.03;
            _px.y = this.pos.y + P_HEIGHT;
            continue;
          }
          const oX = Math.min(_px.x - b.min.x, b.max.x - _pn.x);
          const oZ = Math.min(_px.z - b.min.z, b.max.z - _pn.z);
          if (oX < oZ) {
            const cx = (b.min.x + b.max.x) * 0.5;
            this.pos.x += this.pos.x < cx ? -oX : oX;
            this.vel.x = 0;
          } else {
            const cz = (b.min.z + b.max.z) * 0.5;
            this.pos.z += this.pos.z < cz ? -oZ : oZ;
            this.vel.z = 0;
          }
          _pn.set(this.pos.x - P_RADIUS, this.pos.y + 0.03, this.pos.z - P_RADIUS);
          _px.set(this.pos.x + P_RADIUS, this.pos.y + P_HEIGHT, this.pos.z + P_RADIUS);
        }
      }
    }
  }

  private resolveVertical(): boolean {
    let grounded = false;
    _pn.set(this.pos.x - P_RADIUS + 0.02, this.pos.y, this.pos.z - P_RADIUS + 0.02);
    _px.set(this.pos.x + P_RADIUS - 0.02, this.pos.y + P_HEIGHT, this.pos.z + P_RADIUS - 0.02);
    for (let i = 0; i < this.world.colliders.length; i++) {
      const b = this.world.colliders[i];
      if (_pn.x < b.max.x && _px.x > b.min.x && _pn.y < b.max.y && _px.y > b.min.y && _pn.z < b.max.z && _px.z > b.min.z) {
        const oD = b.max.y - _pn.y;
        const oU = _px.y - b.min.y;
        if (oD <= oU && this.vel.y <= 0) {
          this.pos.y = b.max.y;
          this.vel.y = 0;
          grounded = true;
        } else if (oU < oD && this.vel.y > 0) {
          this.pos.y = b.min.y - P_HEIGHT;
          this.vel.y = 0;
        }
        _pn.y = this.pos.y;
        _px.y = this.pos.y + P_HEIGHT;
      }
    }
    return grounded;
  }

  private updateTreasures(dt: number): void {
    for (const tr of this.world.treasures) {
      if (tr.collected) continue;
      tr.core.rotation.y += dt * 2.5;
      tr.ring.rotation.z += dt * 1.8;
      tr.core.position.y = Math.sin(this.elapsed * 2 + tr.baseY) * 0.08;
      const dx = this.pos.x - tr.group.position.x;
      const dz = this.pos.z - tr.group.position.z;
      const dy = this.pos.y + P_EYE * 0.5 - tr.group.position.y;
      if (dx * dx + dz * dz < 1.8 * 1.8 && Math.abs(dy) < 1.6) {
        tr.collected = true;
        tr.group.visible = false;
        this.score++;
        if (this.getBackpackCount() < this.getBackpackCapacity()) {
          this.backpack.energy_core = (this.backpack.energy_core || 0) + 1;
        }
        this.spawnBurst(tr.group.position.x, tr.group.position.y, tr.group.position.z, tr.color, 20, 4.5, 4);
        this.sfx.playPickup();
        this.callbacks.onToast(`Энерго-ядро ${this.score}/${this.totalCores}`, 1800);
        if (this.score >= this.totalCores) {
          this.updateComputerRoomScreen();
          this.callbacks.onToast('Все ядра собраны! Идите к терминалу для эвакуации!', 4000);
        }
      }
    }
  }

  private updateOreVeins(dt: number): void {
    for (const vein of this.world.oreVeins) {
      if (vein.active) continue;
      vein.respawnTimer -= dt;
      if (vein.respawnTimer <= 0) {
        vein.active = true;
        vein.hp = vein.maxHp;
        vein.crystalGroup.visible = true;
      }
    }
  }

  private updateCrusher(dt: number): void {
    if (this.crusherTimer > 0) {
      this.crusherTimer = Math.max(0, this.crusherTimer - dt);
      this.world.crusher.rollerA.rotation.x += dt * 14;
      this.world.crusher.rollerB.rotation.x -= dt * 14;
      (this.world.crusher.hopperGlow.material as THREE.MeshBasicMaterial).opacity =
        0.35 + Math.sin(this.elapsed * 24) * 0.25;
      if (Math.random() < 0.35) {
        this.spawnBurst(
          this.world.crusher.group.position.x + (Math.random() - 0.5) * 0.8,
          2.1,
          this.world.crusher.group.position.z + (Math.random() - 0.5) * 0.5,
          0xfacc15,
          3,
          2.8,
          6
        );
      }
      const prog = 1 - this.crusherTimer / this.crusherDuration;
      this.world.crusher.screenDraw('ДРОБЛЕНИЕ...', prog, this.save.coins);

      if (this.crusherTimer === 0) {
        this.save.coins += this.crusherPendingCoins;
        if (this.crusherPendingShards > 0) {
          this.save.vault.refined_iron = (this.save.vault.refined_iron || 0) + this.crusherPendingShards;
        }
        const earnedC = this.crusherPendingCoins;
        const earnedS = this.crusherPendingShards;
        this.crusherPendingCoins = 0;
        this.crusherPendingShards = 0;
        savePersistentData(this.save);
        this.syncVaultTrophies();
        this.sfx.playCash();
        this.world.crusher.screenDraw('ГОТОВА К РАБОТЕ [E]', 0, this.save.coins);
        this.callbacks.onSaveChanged({ ...this.save });
        this.callbacks.onToast(
          `Дробилка: +${earnedC} монет${earnedS > 0 ? ` и +${earnedS} слитков железа в Сейф` : ''}!`,
          2800
        );
      }
    } else {
      this.world.crusher.rollerA.rotation.x += dt * 0.6;
      this.world.crusher.rollerB.rotation.x -= dt * 0.6;
      (this.world.crusher.hopperGlow.material as THREE.MeshBasicMaterial).opacity = 0.16;
    }
  }

  private triggerLethalScreamer(m: MonsterActor): void {
    if (this.cheats.godMode || this.screamerActive || this.ended || isInSafeZone(this.pos.x, this.pos.z)) return;
    this.screamerActive = true;
    this.screamerTimer = 1.05;
    this.screamerMonster = m;
    this.dropPlayerPickaxeIfAny();
    if (!this.flashlightInBackpack) this.dropPlayerFlashlight(this.pos);
    this.sfx.playScreamer();
    this.callbacks.onDamageFlash();
  }

  private updateMobs(dt: number): void {
    const superLamp = this.save.ownedShopItems.includes('super_headlamp');
    const flashRange = superLamp ? 24 : 16;
    if (this.flashlightOn) {
      this.flashlight.getWorldPosition(_flashPos);
      this.flashlight.getWorldDirection(_flashDir);
    }

    let minDist = 999;
    for (const m of this.monsters) {
      const d = m.group.position.distanceTo(this.pos);
      if (d < minDist) minDist = d;

      updateMonsterActor(
        m,
        dt,
        this.elapsed,
        this.pos,
        this.noiseLevel,
        this.flashlightOn,
        _flashPos,
        _flashDir,
        flashRange,
        this.world.colliders,
        this.world.wallColliders,
        {
          onFlee: () => {
            this.stats.flees++;
            this.sfx.playScare();
            this.callbacks.onToast('Монстр отступает от света!', 1800);
          },
          onChaseStart: () => {
            this.stats.chases++;
            this.sfx.playMonsterRoar();
          },
          onLethalGrab: () => this.triggerLethalScreamer(m),
        }
      );
    }

    if (minDist < 19 && !isInSafeZone(this.pos.x, this.pos.z)) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        const proximity = Math.max(0, Math.min(1, 1 - minDist / 19));
        this.sfx.playHeartbeat(proximity);
        this.heartbeatTimer = Math.max(0.42, 1.35 - proximity * 0.92);
      }
    }

    const playerSafe = isInSafeZone(this.pos.x, this.pos.z);

    for (const d of this.drones) {
      const dPos = d.group.position;
      const target = d.route[d.routeIdx];
      const dx = target.x - dPos.x;
      const dy = target.y - dPos.y;
      const dz = target.z - dPos.z;
      const dist = Math.hypot(dx, dy, dz);

      if (this.flashlightOn && isPointInFlashlight(dPos, _flashPos, _flashDir, flashRange * 0.8, 0.7)) {
        d.fleeTimer = 2.0;
      }

      if (d.fleeTimer > 0) {
        d.fleeTimer -= dt;
        const fdx = dPos.x - this.pos.x;
        const fdz = dPos.z - this.pos.z;
        const fl = Math.hypot(fdx, fdz) || 1;
        dPos.x += (fdx / fl) * 4.5 * dt;
        dPos.z += (fdz / fl) * 4.5 * dt;
        dPos.y = Math.min(dPos.y + 1.5 * dt, 4.5);
        d.ringA.rotation.z += dt * 6;
        d.ringB.rotation.y += dt * 4;
        continue;
      }

      if (dist < 0.5) d.routeIdx = (d.routeIdx + 1) % d.route.length;
      else {
        const sp = 2.2 * dt;
        dPos.x += (dx / dist) * sp;
        dPos.y += (dy / dist) * sp * 0.5;
        dPos.z += (dz / dist) * sp;
      }
      d.ringA.rotation.z += dt * 2;
      d.ringB.rotation.y += dt * 1.5;

      const pdx = this.pos.x - dPos.x;
      const pdz = this.pos.z - dPos.z;
      const pdist = Math.hypot(pdx, pdz);
      if (pdist < 14 && !playerSafe) {
        d.group.rotation.y = Math.atan2(pdx, pdz);
        d.fireTimer -= dt;
        if (d.fireTimer <= 0 && hasLineOfSight(dPos, this.pos, this.world.wallColliders) && !this.ended) {
          d.fireTimer = 2.1 + Math.random() * 0.6;
          this.spawnBolt(dPos.x, dPos.y, dPos.z, this.pos.x, this.pos.y + P_EYE, this.pos.z);
        }
      }
    }

    for (const c of this.crawlers) {
      c.phase += dt * 8;
      const cPos = c.group.position;
      const dazzled =
        this.flashlightOn && isPointInFlashlight(cPos, _flashPos, _flashDir, flashRange + 2, 0.74);
      if (dazzled) {
        c.stunTimer = Math.max(c.stunTimer, 1.0);
        if (!c.dazzleNotified) {
          this.stats.dazzles++;
          this.sfx.playDazzle();
          c.dazzleNotified = true;
        }
      } else {
        c.dazzleNotified = false;
      }

      c.stunTimer = Math.max(0, c.stunTimer - dt);
      c.attackCooldown = Math.max(0, c.attackCooldown - dt);

      if (c.stunTimer <= 0) {
        const dx = this.pos.x - cPos.x;
        const dz = this.pos.z - cPos.z;
        const d = Math.hypot(dx, dz);
        if (d < 8 && !this.ended && !playerSafe && hasLineOfSight(cPos, this.pos, this.world.wallColliders)) {
          const t = c.route[c.routeIdx];
          if (d < 1.3 && c.attackCooldown <= 0) {
            this.takeDamage(14);
            c.attackCooldown = 1.25;
          } else {
            cPos.x += (dx / (d || 1)) * 4.2 * dt;
            cPos.z += (dz / (d || 1)) * 4.2 * dt;
            if (isBlocked(cPos.x, cPos.z, this.world.colliders, 0.45)) {
              cPos.x -= (dx / (d || 1)) * 4.2 * dt;
              cPos.z -= (dz / (d || 1)) * 4.2 * dt;
            }
            c.group.rotation.y = Math.atan2(dx, dz);
          }
          void t;
        } else {
          const t = c.route[c.routeIdx];
          const tx = t.x - cPos.x;
          const tz = t.z - cPos.z;
          const td = Math.hypot(tx, tz);
          if (td < 0.8) c.routeIdx = (c.routeIdx + 1) % c.route.length;
          else {
            cPos.x += (tx / td) * 2.8 * dt;
            cPos.z += (tz / td) * 2.8 * dt;
            c.group.rotation.y = Math.atan2(tx, tz);
          }
        }
      }
      for (const leg of c.legs) {
        leg.pivot.rotation.y = Math.sin(c.phase + leg.idx * 1.5 + (leg.side > 0 ? 0 : 1.5)) * 0.4;
      }
      c.eyeMat.color.setHex(dazzled ? 0xff88aa : 0xff3355);
    }
  }

  private updateBolts(dt: number): void {
    for (const b of this.boltPool) {
      if (!b.active) continue;
      b.life -= dt;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.position.z += b.vz * dt;
      const dx = b.mesh.position.x - this.pos.x;
      const dz = b.mesh.position.z - this.pos.z;
      const dy = b.mesh.position.y - (this.pos.y + P_EYE * 0.7);
      if (dx * dx + dz * dz + dy * dy < 0.36) {
        this.takeDamage(14);
        this.spawnBurst(b.mesh.position.x, b.mesh.position.y, b.mesh.position.z, 0xff2244, 10, 3, 2);
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      if (isBlocked(b.mesh.position.x, b.mesh.position.z, this.world.colliders, 0.05) || b.life <= 0) {
        b.active = false;
        b.mesh.visible = false;
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.pPool.length; i++) {
      const p = this.pPool[i];
      if (!p.active) {
        this.pPositions[i * 3 + 1] = -999;
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.pPositions[i * 3 + 1] = -999;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const fade = p.life / p.maxLife;
      this.pPositions[i * 3] = p.x;
      this.pPositions[i * 3 + 1] = p.y;
      this.pPositions[i * 3 + 2] = p.z;
      this.pColors[i * 3] = p.r * fade;
      this.pColors[i * 3 + 1] = p.g * fade;
      this.pColors[i * 3 + 2] = p.b * fade;
    }
    this.pGeo.attributes.position.needsUpdate = true;
    this.pGeo.attributes.color.needsUpdate = true;

    // Gentle Falling Winter Snowflakes (Hub & Outdoor Plaza)
    const count = this.snowSpeeds.length;
    for (let i = 0; i < count; i++) {
      let sx = this.snowPositions[i * 3] + Math.sin(this.elapsed * 0.8 + i) * 0.45 * dt;
      let sy = this.snowPositions[i * 3 + 1] - this.snowSpeeds[i] * dt;
      let sz = this.snowPositions[i * 3 + 2] + Math.cos(this.elapsed * 0.6 + i * 0.7) * 0.35 * dt;
      if (sy < 0.06) {
        sy = 16.5;
        sx = (Math.random() - 0.5) * 90;
        sz = 16 + Math.random() * 98;
      }
      this.snowPositions[i * 3] = sx;
      this.snowPositions[i * 3 + 1] = sy;
      this.snowPositions[i * 3 + 2] = sz;
    }
    this.snowGeo.attributes.position.needsUpdate = true;
  }

  private updatePropsAnimation(dt: number): void {
    this.world.shop.displayItems.forEach((item, i) => {
      item.rotation.y += dt * (0.9 + i * 0.25);
    });
    const inSafe = isInSafeZone(this.pos.x, this.pos.z);
    (this.world.safeZoneRing.material as THREE.MeshBasicMaterial).opacity = inSafe
      ? 0.92
      : 0.5 + Math.sin(this.elapsed * 2.5) * 0.2;

    // Campfire flames, warm flickering glow & sparks
    const cf = this.world.campfire;
    cf.light.intensity = 20 + Math.sin(this.elapsed * 19) * 3.5 + Math.cos(this.elapsed * 31) * 2.2;
    cf.flames.forEach((fl, i) => {
      fl.scale.y = 0.88 + Math.sin(this.elapsed * (14 + i * 3) + i) * 0.24;
      fl.rotation.z = Math.sin(this.elapsed * 11 + i) * 0.14;
      fl.rotation.x = Math.cos(this.elapsed * 9 + i) * 0.12;
    });
    this.sparkTimer += dt;
    if (this.sparkTimer >= 0.16) {
      this.sparkTimer = 0;
      this.spawnBurst(cf.center.x, 0.7, cf.center.z, 0xffaa33, 2, 1.4, -0.6);
    }

    // Outdoor Hero Christmas Tree star rotation & twinkling garland lights
    const tree = this.world.christmasTree;
    tree.star.rotation.y += dt * 1.1;
    tree.light.intensity = 58 + Math.sin(this.elapsed * 3.2) * 8;
    const palette = [0xff3b3b, 0xfacc15, 0x38bdf8, 0x34d399];
    const phaseStep = Math.floor(this.elapsed * 2.4);
    tree.garlandMats.forEach((gm, idx) => {
      const active = (idx + phaseStep) % 2 === 0;
      gm.color.setHex(palette[idx % palette.length]).multiplyScalar(active ? 1.0 : 0.45);
    });

    // Atmospheric lamps react to Reactor Meltdown / Monsters!
    const meltdown = this.world.reactor.cooldownUntil > Date.now();
    const armedValves = this.world.reactor.valves.filter((v) => v.turns >= 5).length;
    const emergency = meltdown || armedValves >= 8;

    for (const lamp of this.world.lamps) {
      const flicker = 0.85 + 0.15 * Math.sin(this.elapsed * 14 + lamp.flickerSeed);
      if (emergency) {
        const pulse = Math.sin(this.elapsed * 7) > 0;
        lamp.bulbMat.color.setHex(pulse ? 0xf43f5e : 0x450a0a);
        lamp.coneMat.color.setHex(0xf43f5e);
        lamp.coneMat.opacity = pulse ? 0.08 : 0.02;
      } else {
        lamp.bulbMat.color.setHex(lamp.baseColor);
        lamp.coneMat.color.setHex(lamp.baseColor);
        lamp.coneMat.opacity = 0.052 * flicker;
      }
    }
  }

  private updateInteractionFocus(): void {
    const px = this.pos.x;
    const pz = this.pos.z;
    const hasAnyArm = this.leftArmAttached || this.rightArmAttached;

    this.targetDoor = null;
    this.targetDroppedPart = null;
    this.targetCompanion = null;
    this.targetValve = null;
    this.targetCampfireSeat = null;
    this.interactTarget = null;
    this.interactLabel = null;

    if (this.seatedSeat) {
      this.interactTarget = 'campfire_seat';
      this.targetCampfireSeat = this.seatedSeat;
      this.interactLabel = '[ E / Space ] Встать с бревна у костра';
      return;
    }

    // Without ANY arms you cannot interact with mechanisms
    if (!hasAnyArm) return;

    // 0. Sittable Half-Cut Log Benches around Campfire
    for (const seat of this.world.campfire.seats) {
      if (Math.hypot(px - seat.pos.x, pz - seat.pos.z) < 2.45) {
        this.interactTarget = 'campfire_seat';
        this.targetCampfireSeat = seat;
        this.interactLabel = '[ E ] Сесть на бревно у костра';
        return;
      }
    }

    // 1. Iron Door buttons
    for (const door of this.world.ironDoors) {
      for (const btn of door.buttons) {
        if (Math.hypot(px - btn.pos.x, pz - btn.pos.z) < 2.7) {
          this.interactTarget = 'door_button';
          this.targetDoor = door;
          this.interactLabel = `[ E ] ${door.label}: ${door.isClosed ? 'Открыть дверь' : 'ЗАКРЫТЬ ЖЕЛЕЗНУЮ ДВЕРЬ'}`;
          return;
        }
      }
    }

    // 2. Reactor 10 Valves
    const now = Date.now();
    for (const v of this.world.reactor.valves) {
      if (Math.hypot(px - v.pos.x, pz - v.pos.z) < 2.4) {
        this.interactTarget = 'reactor_valve';
        this.targetValve = v;
        if (this.world.reactor.cooldownUntil > now) {
          const rem = Math.ceil((this.world.reactor.cooldownUntil - now) / 1000);
          const m = Math.floor(rem / 60);
          const s = rem % 60;
          this.interactLabel = `Реактор восстанавливается: ${m}:${String(s).padStart(2, '0')}`;
        } else {
          this.interactLabel = `[ E ] Прокрутить клапан #${v.index + 1} (${v.turns}/5)`;
        }
        return;
      }
    }

    // 3. Heal Companion Monkeys
    for (const m of this.companions) {
      if (Math.hypot(px - m.group.position.x, pz - m.group.position.z) < 2.8) {
        if (m.alive && (!m.leftArmAttached || !m.rightArmAttached)) {
          this.interactTarget = 'heal_monkey';
          this.targetCompanion = m;
          this.interactLabel = this.heldPart?.kind === 'arm'
            ? `[ E ] Пришить руку (${m.name}) и вылечить`
            : `[ E ] Перевязать рану (${m.name})`;
          return;
        }
      }
    }

    // 4. Dropped Pickaxes, Flashlights & Severed Arms / Halves on the floor
    for (const part of this.droppedParts) {
      if (Math.hypot(px - part.position.x, pz - part.position.z) < 2.4 && Math.abs(this.pos.y - part.position.y) < 2.2) {
        if (part.kind === 'flashlight' || part.kind === 'pickaxe_iron' || part.kind === 'pickaxe_diamond') {
          this.interactTarget = 'pickup_item';
          this.targetDroppedPart = part;
          this.interactLabel =
            part.kind === 'flashlight'
              ? '[ E ] Подобрать фонарик'
              : part.kind === 'pickaxe_diamond'
              ? '[ E ] Забрать Алмазную кирку'
              : '[ E ] Забрать Железную кирку';
          return;
        }
        if (!this.heldPart) {
          this.interactTarget = 'pickup_limb';
          this.targetDroppedPart = part;
          const what =
            part.kind === 'arm'
              ? `руку (${part.ownerName})`
              : part.kind === 'half_upper'
              ? `верхнюю половину (${part.ownerName})`
              : `нижнюю половину (${part.ownerName})`;
          this.interactLabel = `[ E ] Подобрать ${what}`;
          return;
        }
      }
    }

    // 5. Medical Revive Pod
    if (Math.hypot(px - this.world.revivePodPos.x, pz - this.world.revivePodPos.z) < 2.8) {
      if (this.heldPart || !this.leftArmAttached || !this.rightArmAttached || this.hp < 100) {
        this.interactTarget = 'revive_pod';
        this.interactLabel = this.heldPart
          ? '[ E ] Поместить часть в Мед-капсулу (+100 монет)'
          : '[ E ] Восстановить здоровье и руки в Мед-капсуле';
        return;
      }
    }

    // 6. Computer Terminal raycast
    this.raycaster.far = 6.0;
    this.raycaster.setFromCamera(_ndcCenter, this.camera);
    const compHit = this.raycaster.intersectObject(this.world.computer.screen)[0];
    if (compHit) {
      this.interactTarget = 'computer';
      this.interactLabel = '[ E ] Терминал: Комнаты · Читы · Эвакуация';
      return;
    }

    // 7. Stations (Crusher, Shop, Vaults, Computer)
    const dComp = Math.hypot(px - 0, pz - 31);
    const dCrusher = Math.hypot(px - this.world.crusher.triggerPos.x, pz - this.world.crusher.triggerPos.z);
    const dShop = Math.hypot(px - this.world.shop.triggerPos.x, pz - this.world.shop.triggerPos.z);
    const dVaultMain = Math.hypot(px - this.world.storage.triggerPos.x, pz - this.world.storage.triggerPos.z);
    const dVaultMine = Math.hypot(px - this.world.storage.secondaryPos.x, pz - this.world.storage.secondaryPos.z);

    let bestDist = 3.8;
    if (dCrusher < bestDist) {
      bestDist = dCrusher;
      this.interactTarget = 'crusher';
      this.interactLabel = '[ E ] Открыть Дробилку железа';
    }
    if (dShop < bestDist) {
      bestDist = dShop;
      this.interactTarget = 'shop';
      this.interactLabel = '[ E ] Открыть Магазин Гориллы';
    }
    if (dVaultMain < bestDist || dVaultMine < bestDist) {
      bestDist = Math.min(dVaultMain, dVaultMine);
      this.interactTarget = 'storage';
      this.interactLabel = '[ E ] Открыть Сейф (сохранение вещей)';
    }
    if (dComp < 3.4 && this.interactTarget === null) {
      this.interactTarget = 'computer';
      this.interactLabel = '[ E ] Терминал: Комнаты · Читы · Эвакуация';
    }
  }

  public tryInteract(): void {
    if (!this.started || this.paused || this.ended || this.screamerActive) return;
    if (this.seatedSeat) {
      this.standUpFromSeat();
      return;
    }
    if (!this.leftArmAttached && !this.rightArmAttached) {
      this.callbacks.onToast('Нет рук для взаимодействия!');
      return;
    }
    if (!this.interactTarget) return;

    if (this.interactTarget === 'campfire_seat' && this.targetCampfireSeat) {
      this.seatedSeat = this.targetCampfireSeat;
      const dx = this.seatedSeat.lookAt.x - this.seatedSeat.pos.x;
      const dz = this.seatedSeat.lookAt.z - this.seatedSeat.pos.z;
      this.yaw = Math.atan2(-dx, -dz);
      this.pitch = -0.12;
      this.vel.set(0, 0, 0);
      this.sfx.playClick();
      this.callbacks.onToast('Вы присели на бревно у костра (+здоровье). Space или E — встать', 2600);
      return;
    }

    if (this.interactTarget === 'door_button' && this.targetDoor) {
      this.toggleIronDoor(this.targetDoor);
      return;
    }

    if (this.interactTarget === 'reactor_valve' && this.targetValve) {
      this.turnReactorValve(this.targetValve);
      return;
    }

    if (this.interactTarget === 'pickup_item' && this.targetDroppedPart) {
      const idx = this.droppedParts.indexOf(this.targetDroppedPart);
      if (idx !== -1) {
        const part = this.droppedParts[idx];
        if (part.kind === 'flashlight') {
          if (this.hasFlashlight) {
            this.callbacks.onToast('У вас уже есть свой фонарик!', 1800);
            return;
          }
          this.hasFlashlight = true;
          this.flashlightInBackpack = false;
          this.flashlightHand = this.leftArmAttached ? 'left' : 'right';
          this.scene.remove(part.mesh);
          this.droppedParts.splice(idx, 1);
          if (this.mpSnapshot.roomCode) this.mp.sendDropTake(part.id);
          this.syncGorillaAppearance();
          this.sfx.playPickup();
          this.callbacks.onToast('Подобран фонарик в руку! [F — свет, B — в портфель]', 2600);
          return;
        }
        const shopId: ShopItemId = part.kind === 'pickaxe_diamond' ? 'pickaxe_diamond' : 'pickaxe_iron';
        if (!this.save.ownedShopItems.includes(shopId)) {
          this.save.ownedShopItems = [...this.save.ownedShopItems, shopId];
          savePersistentData(this.save);
          this.callbacks.onSaveChanged({ ...this.save });
        }
        this.scene.remove(part.mesh);
        this.droppedParts.splice(idx, 1);
        if (this.mpSnapshot.roomCode) this.mp.sendDropTake(part.id);
        this.syncGorillaAppearance();
        this.sfx.playPickup();
        this.callbacks.onToast(
          shopId === 'pickaxe_diamond' ? 'Подобрана Алмазная кирка!' : 'Подобрана Железная кирка!',
          2600
        );
      }
      return;
    }

    if (this.interactTarget === 'pickup_limb' && this.targetDroppedPart) {
      const idx = this.droppedParts.indexOf(this.targetDroppedPart);
      if (idx !== -1) {
        const part = this.droppedParts[idx];
        if (part.kind === 'arm' || part.kind === 'half_upper' || part.kind === 'half_lower') {
          this.heldPart = {
            id: part.id,
            kind: part.kind,
            colorHex: part.colorHex,
            colorCss: part.colorCss,
            ownerName: part.ownerName,
          };
          this.scene.remove(part.mesh);
          this.droppedParts.splice(idx, 1);
          if (this.mpSnapshot.roomCode) this.mp.sendDropTake(part.id);
          this.syncGorillaAppearance();
          this.sfx.playPickup();
          this.callbacks.onToast(
            part.kind === 'arm'
              ? `Взята рука (${part.ownerName})! Нажмите G чтобы пришить себе, или E у обезьянки.`
              : `Взята половина (${part.ownerName})! Отнесите в Мед-капсулу.`,
            3500
          );
        }
      }
      return;
    }

    if (this.interactTarget === 'heal_monkey' && this.targetCompanion) {
      const m = this.targetCompanion;
      if (this.heldPart?.kind === 'arm') {
        if (!m.leftArmAttached) {
          m.leftArmAttached = true;
          setCompanionArmColor(m, 'left', this.heldPart.colorHex);
        } else if (!m.rightArmAttached) {
          m.rightArmAttached = true;
          setCompanionArmColor(m, 'right', this.heldPart.colorHex);
        }
        this.heldPart = null;
        this.save.coins += 65;
        savePersistentData(this.save);
        this.syncGorillaAppearance();
        this.sfx.playSewHeal();
        this.callbacks.onSaveChanged({ ...this.save });
        this.callbacks.onToast(`Вы пришили руку ${m.name}! +65 монет`, 2800);
      } else {
        m.hp = 100;
        this.save.coins += 25;
        savePersistentData(this.save);
        this.sfx.playSewHeal();
        this.callbacks.onSaveChanged({ ...this.save });
        this.callbacks.onToast(`Вы перевязали ${m.name}! +25 монет`, 2800);
      }
      return;
    }

    if (this.interactTarget === 'revive_pod') {
      if (this.heldPart) {
        const part = this.heldPart;
        this.heldPart = null;
        const dead = this.companions.find((c) => !c.alive);
        if (dead) {
          dead.alive = true;
          dead.hp = 100;
          dead.leftArmAttached = true;
          dead.rightArmAttached = true;
          dead.group.visible = true;
          dead.group.position.set(3.2, 0, 26);
        }
        this.save.coins += 100;
        savePersistentData(this.save);
        this.syncGorillaAppearance();
        this.sfx.playSewHeal();
        this.callbacks.onSaveChanged({ ...this.save });
        this.callbacks.onToast(`Мед-капсула восстановила ${part.ownerName}! +100 монет`, 3000);
      } else {
        this.hp = 100;
        this.leftArmAttached = true;
        this.rightArmAttached = true;
        this.syncGorillaAppearance();
        this.sfx.playSewHeal();
        this.callbacks.onToast('Здоровье и руки полностью восстановлены!', 2400);
      }
      return;
    }

    if (
      this.interactTarget === 'computer' ||
      this.interactTarget === 'crusher' ||
      this.interactTarget === 'shop' ||
      this.interactTarget === 'storage'
    ) {
      this.setPaused(true);
      this.sfx.playClick();
      this.callbacks.onOpenModal(this.interactTarget);
    }
  }

  public triggerEvacuation(): void {
    if (this.score < this.totalCores) return;
    this.endRun(true);
  }

  private takeDamage(amount: number): void {
    if (this.cheats.godMode || this.hurtCooldown > 0 || this.ended || this.screamerActive) return;
    if (isInSafeZone(this.pos.x, this.pos.z)) return;
    this.hp = Math.max(0, this.hp - amount);
    this.hurtCooldown = 0.6;
    this.camShake = 0.65;
    this.stats.hits++;
    this.sfx.playHurt();
    this.callbacks.onDamageFlash();
    if (this.hp <= 0 && !this.ended) {
      this.dropPlayerPickaxeIfAny();
      if (!this.flashlightInBackpack) this.dropPlayerFlashlight(this.pos);
      this.endRun(false, 'Существа Сектора 09 уничтожили вас.');
    }
  }

  private endRun(won: boolean, deathReason?: string): void {
    if (this.ended) return;
    this.ended = true;
    this.paused = true;
    document.exitPointerLock?.();
    if (won) {
      this.sfx.playWin();
      if (this.save.bestTimeSec === null || this.stats.time < this.save.bestTimeSec) {
        this.save.bestTimeSec = Math.round(this.stats.time);
        savePersistentData(this.save);
      }
    }
    let vaultCount = 0;
    for (const k of Object.keys(this.save.vault) as ItemId[]) {
      vaultCount += this.save.vault[k] || 0;
    }
    this.callbacks.onGameEnd({
      won,
      deathReason,
      score: this.score,
      totalCores: this.totalCores,
      timeSec: Math.floor(this.stats.time),
      hits: this.stats.hits,
      flees: this.stats.flees,
      dazzles: this.stats.dazzles,
      minedThisRun: this.stats.mined,
      savedInVaultCount: vaultCount,
    });
  }

  private updateZone(): void {
    for (const z of ZONES) {
      if (this.pos.x >= z.x1 && this.pos.x <= z.x2 && this.pos.z >= z.z1 && this.pos.z <= z.z2) {
        this.currentZone = z.name;
        return;
      }
    }
  }

  private pushHud(dt: number): void {
    this.hudTimer += dt;
    if (this.hudTimer < 0.08) return;
    this.hudTimer = 0;

    const inSafe = isInSafeZone(this.pos.x, this.pos.z);
    let minMobDist = 999;
    let anyChase = false;
    let anyFlee = false;
    for (const m of this.monsters) {
      const d = m.group.position.distanceTo(this.pos);
      if (d < minMobDist) minMobDist = d;
      if (m.state === 'CHASE' || m.state === 'ATTACK') anyChase = true;
      if (m.state === 'FLEE') anyFlee = true;
    }

    const threatState: HudSnapshot['threatState'] = inSafe
      ? 'SAFE'
      : anyFlee
      ? 'FLEE'
      : anyChase
      ? 'CHASE'
      : minMobDist < 24
      ? 'NEARBY'
      : 'CLEAR';

    const leftColorHex = this.save.leftArmColorHex ?? this.save.bodyColorHex;
    const rightColorHex = this.save.rightArmColorHex ?? this.save.bodyColorHex;
    const toCss = (hex: number) => '#' + hex.toString(16).padStart(6, '0');
    const now = Date.now();
    const cooldownSec = this.world.reactor.cooldownUntil > now ? Math.ceil((this.world.reactor.cooldownUntil - now) / 1000) : 0;
    const valvesDone = this.world.reactor.valves.filter((v) => v.turns >= 5).length;

    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: 100,
      stamina: Math.round(this.stamina),
      battery: Math.round(this.battery),
      noiseLevel: Math.round(this.noiseLevel * 100),
      score: this.score,
      totalCores: this.totalCores,
      zoneName: this.currentZone,
      threatState,
      monsterDistance: Math.round(minMobDist),
      inSafeZone: inSafe,
      flashlightOn: this.flashlightOn,
      hasFlashlight: this.hasFlashlight,
      flashlightInBackpack: this.flashlightInBackpack,
      flashlightHand: this.flashlightHand,
      interactTarget: this.interactTarget,
      interactLabel: this.interactLabel,
      backpack: { ...this.backpack },
      backpackCount: this.getBackpackCount(),
      backpackCapacity: this.getBackpackCapacity(),
      crusherBusy: this.crusherTimer > 0,
      crusherProgress: this.crusherTimer > 0 ? 1 - this.crusherTimer / this.crusherDuration : 0,
      fps: this.currentFps,
      leftArmAttached: this.leftArmAttached,
      rightArmAttached: this.rightArmAttached,
      leftArmColorCss: toCss(leftColorHex),
      rightArmColorCss: toCss(rightColorHex),
      heldPart: this.heldPart,
      detectedDevice: this.getActiveDevice(),
      nearbyInjuredMonkeyName: this.targetCompanion?.name || null,
      screamerActive: this.screamerActive,
      reactorValvesDone: valvesDone,
      reactorValvesTotal: this.world.reactor.valves.length,
      reactorCooldownSec: cooldownSec,
      vrSupported: this.vrSupported,
      vrActive: Boolean(this.renderer?.xr?.isPresenting),
      cheats: { ...this.cheats },
      multiplayer: this.mpSnapshot,
    });
  }

  // ============================================================
  // INPUT & QUEST 2 / 3 / 3S WEBXR SETUP
  // ============================================================
  private initXR(): void {
    this.vrCheatMenu = new VRCheatPanel3D();
    for (let i = 0; i < 2; i++) {
      const c = this.renderer.xr.getController(i);
      c.addEventListener('connected', (e) => {
        c.userData.src = e.data;
        this.xrPrevPos[i]?.copy(c.position);
      });
      c.addEventListener('disconnected', () => {
        c.userData.src = null;
      });
      c.addEventListener('selectstart', () => {
        if (i === 1 && this.vrCheatMenu?.isOpen()) {
          const act = this.vrCheatMenu.tryTriggerClick(c);
          if (act) {
            if (act === 'close') this.vrCheatMenu.setOpen(false, this.cheats);
            else if (act === 'respawn') this.respawnAllBots();
            else this.toggleCheat(act);
            return;
          }
        }
        const attached = i === 0 ? this.leftArmAttached : this.rightArmAttached;
        if (!attached) return;
        if (this.interactTarget) this.tryInteract();
        else this.gorillaSwing(i === 0 ? 'left' : 'right');
      });
      this.playerRig.add(c);
      this.xrControllers.push(c);
    }
    if (this.xrControllers[0]) this.xrControllers[0].add(this.vrCheatMenu.group);
    if (this.xrControllers[1]) this.xrControllers[1].add(this.vrCheatMenu.laserLine);

    this.renderer.xr.addEventListener('sessionend', () => {
      this.xrPrevTrigger = [false, false];
      this.xrPrevA = false;
      this.xrPrevB = false;
      this.xrPrevX = false;
      this.xrPrevY = false;
      this.xrPrevStickClick = false;
      this.vrCheatMenu?.setOpen(false, this.cheats);
      this.yaw = this.playerRig.rotation.y;
      this.playerRig.rotation.y = 0;
      this.gorillaRig.setVRMode([]);
      this.hudTimer = 1;
      this.renderer.setAnimationLoop(null);
      this.scheduleNextFrame();
    });
  }

  private clearKeys(): void {
    for (const k in this.keys) this.keys[k] = false;
    this.isDragging = false;
  }

  private onMouseDown = (e: MouseEvent) => {
    if (this.isTouchDevice() || !this.started || this.paused || this.ended || this.screamerActive) return;
    this.sfx.init();
    if (!this.pointerLocked) {
      this.isDragging = true;
      this.dragX = e.clientX;
      this.dragY = e.clientY;
      this.renderer.domElement.requestPointerLock?.();
    } else {
      this.gorillaSwing(e.button === 2 ? 'right' : 'left');
    }
  };

  private onMouseUp = () => {
    this.isDragging = false;
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.started && !this.paused) e.preventDefault();
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.started || this.paused || this.ended || this.screamerActive) return;
    const sens = 0.0014 + this.save.settings.sensitivity * 0.00045;
    if (this.pointerLocked) {
      this.yaw -= e.movementX * sens;
      this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch - e.movementY * sens));
    } else if (this.isDragging) {
      this.yaw -= (e.clientX - this.dragX) * sens;
      this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch - (e.clientY - this.dragY) * sens));
      this.dragX = e.clientX;
      this.dragY = e.clientY;
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.started || this.ended || this.screamerActive) return;
    if (e.code === 'Escape') {
      if (this.paused) {
        this.callbacks.onOpenModal(null);
      } else {
        document.exitPointerLock?.();
      }
      return;
    }
    if (this.paused) return;
    this.sfx.init();
    this.keys[e.code] = true;
    if (e.code === 'Space') {
      this.jumpBufferTimer = 0.16;
      e.preventDefault();
    }
    if (e.code === 'KeyC') this.callbacks.onToggleCheatPanel?.();
    if (e.code === 'KeyF') this.toggleFlashlight();
    if (e.code === 'KeyB') this.toggleFlashlightBackpack();
    if (e.code === 'KeyE') this.tryInteract();
    if (e.code === 'KeyQ') this.gorillaSwing('left');
    if (e.code === 'KeyR') this.gorillaSwing('right');
    if (e.code === 'KeyX') this.severOwnArmWithOtherHand();
    if (e.code === 'KeyG') this.graftHeldArmToSelf();
    if (e.code === 'KeyV') this.toggleVoiceMute();
    if (e.code === 'KeyM') {
      const m = this.sfx.toggleMute();
      this.save.settings.muted = m;
      savePersistentData(this.save);
      this.callbacks.onSaveChanged({ ...this.save });
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onResize = () => {
    if (!this.camera || !this.renderer) return;
    const { width, height } = this.getViewportSize();
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private onBlur = () => {
    this.clearKeys();
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('mousedown', this.onMouseDown);
    dom.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onBlur);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  public lookDelta(dx: number, dy: number): void {
    const sens = 0.0014 + this.save.settings.sensitivity * 0.00045;
    this.yaw -= dx * sens;
    this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch - dy * sens));
  }

  public triggerMobileJump(): void {
    if (this.cheats.fly) {
      this.vel.y = 8.5 * (this.cheats.speedBoost ? 2.15 : 1);
      return;
    }
    if (!this.leftArmAttached && !this.rightArmAttached) return;
    this.jumpBufferTimer = 0.16;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.mp.dispose();

    const dom = this.renderer?.domElement;
    if (dom) {
      dom.removeEventListener('mousedown', this.onMouseDown);
      dom.removeEventListener('contextmenu', this.onContextMenu);
    }
    document.removeEventListener('mouseup', this.onMouseUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onBlur);

    this.mat?.textures.forEach((t) => t.dispose());
    this.scene?.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material?.dispose();
      }
    });
    if (this.renderer) {
      this.renderer.setAnimationLoop(null);
      this.renderer.dispose();
    }
    if (dom && dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
