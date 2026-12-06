import * as THREE from 'three';
import { isInSafeZone } from './worldBuilder';
import { MaterialLibrary } from './materials';

export interface MonsterActor {
  group: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  heartMesh: THREE.Mesh;
  light: THREE.PointLight;
  state: 'PATROL' | 'INVESTIGATE' | 'CHASE' | 'ATTACK' | 'FLEE';
  patrolNodes: number[];
  patrolIdx: number;
  investigateTarget: THREE.Vector3;
  investigateTimer: number;
  cooldownTimer: number;
  walkPhase: number;
  fleeTimer: number;
  patrolSpeed: number;
  investigateSpeed: number;
  chaseSpeed: number;
  lastCheckPos: THREE.Vector3;
  stuckTimer: number;
  noSightTimer: number;
}

export interface DroneActor {
  group: THREE.Group;
  ringA: THREE.Mesh;
  ringB: THREE.Mesh;
  route: THREE.Vector3[];
  routeIdx: number;
  fireTimer: number;
  fleeTimer: number;
}

export interface CrawlerActor {
  group: THREE.Group;
  legs: Array<{ pivot: THREE.Group; side: number; idx: number }>;
  eyeMat: THREE.MeshBasicMaterial;
  route: THREE.Vector3[];
  routeIdx: number;
  stunTimer: number;
  attackCooldown: number;
  phase: number;
  dazzleNotified: boolean;
}

export interface BoltProjectile {
  active: boolean;
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

// Updated NAV_NODES matching the expanded Base, Reactor & Deep Iron Mine!
export const NAV_NODES: THREE.Vector3[] = [
  new THREE.Vector3(0, 0, 22),     // 0: Entrance front
  new THREE.Vector3(0, 0, 14),     // 1: Corridor Door
  new THREE.Vector3(0, 0, 0),      // 2: Corridor North
  new THREE.Vector3(0, 0, -10),    // 3: Atrium South
  new THREE.Vector3(-20, 0, -22),  // 4: Atrium West
  new THREE.Vector3(20, 0, -22),   // 5: Atrium East
  new THREE.Vector3(0, 0, -28),    // 6: Atrium North Center
  new THREE.Vector3(-32, 0, -22),  // 7: Bio-Lab Portal
  new THREE.Vector3(-42, 0, -22),  // 8: Bio-Lab Center
  new THREE.Vector3(-42, 0, -34),  // 9: Bio-Lab North
  new THREE.Vector3(-58, 0, -14),  // 10: Bio-Lab Far SW
  new THREE.Vector3(-60, 0, -35),  // 11: Bio-Lab Far NW
  new THREE.Vector3(32, 0, -22),   // 12: Cargo Portal
  new THREE.Vector3(44, 0, -22),   // 13: Cargo Center
  new THREE.Vector3(60, 0, -14),   // 14: Cargo Far SE
  new THREE.Vector3(60, 0, -36),   // 15: Cargo Far NE
  new THREE.Vector3(0, 0, -44),    // 16: Reactor Door
  new THREE.Vector3(0, 0, -52),    // 17: Reactor Entry
  new THREE.Vector3(-18, 0, -66),  // 18: Reactor West
  new THREE.Vector3(18, 0, -66),   // 19: Reactor East
  new THREE.Vector3(0, 0, -80),    // 20: Reactor Far North
  // Mine Cavern Nodes
  new THREE.Vector3(23, 0, 25),    // 21: Mine Tunnel
  new THREE.Vector3(40, 0, 25),    // 22: Mine Hub
  new THREE.Vector3(64, 0, 25),    // 23: Deep Cavern 1 West
  new THREE.Vector3(76, 0, 15),    // 24: Deep Cavern 1 North
  new THREE.Vector3(76, 0, 35),    // 25: Deep Cavern 1 South
  new THREE.Vector3(96, 0, 25),    // 26: Abyssal Gallery West
  new THREE.Vector3(110, 0, 12),   // 27: Abyssal Gallery North
  new THREE.Vector3(110, 0, 36),   // 28: Abyssal Gallery South
];

const _ro = new THREE.Vector3();
const _rd = new THREE.Vector3();
const _lr = new THREE.Ray();
const _lh = new THREE.Vector3();
const _mb = new THREE.Box3();
const _mm = new THREE.Vector3();
const _mx = new THREE.Vector3();
const _fleeDir = new THREE.Vector3();
const _fleeTarget = new THREE.Vector3();
const _toTarget = new THREE.Vector3();

export function hasLineOfSight(a: THREE.Vector3, b: THREE.Vector3, wallColliders: THREE.Box3[]): boolean {
  _ro.set(a.x, 1.4, a.z);
  _rd.set(b.x - a.x, 0, b.z - a.z);
  const dist = _rd.length();
  if (dist < 0.1) return true;
  _rd.divideScalar(dist);
  _lr.set(_ro, _rd);
  for (let i = 0; i < wallColliders.length; i++) {
    if (_lr.intersectBox(wallColliders[i], _lh)) {
      if (_lh.distanceTo(_ro) < dist - 0.25) return false;
    }
  }
  return true;
}

export function isBlocked(x: number, z: number, colliders: THREE.Box3[], r = 0.45): boolean {
  _mm.set(x - r, 0.25, z - r);
  _mx.set(x + r, 2.4, z + r);
  _mb.set(_mm, _mx);
  for (let i = 0; i < colliders.length; i++) {
    if (_mb.intersectsBox(colliders[i])) return true;
  }
  return false;
}

export function moveMobToward(
  group: THREE.Group,
  targetPos: THREE.Vector3,
  speed: number,
  dt: number,
  colliders: THREE.Box3[],
  radius = 0.45,
  allowSafeZone = false
): boolean {
  const mPos = group.position;
  const dx = targetPos.x - mPos.x;
  const dz = targetPos.z - mPos.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.05) return false;

  const step = speed * dt;
  const nx = (dx / d) * step;
  const nz = (dz / d) * step;
  const newX = mPos.x + nx;
  const newZ = mPos.z + nz;

  if (!allowSafeZone && isInSafeZone(newX, newZ)) return false;

  let moved = false;
  if (!isBlocked(newX, newZ, colliders, radius)) {
    mPos.x = newX;
    mPos.z = newZ;
    moved = true;
  } else {
    // Try axis slides
    if (!isBlocked(mPos.x + nx, mPos.z, colliders, radius) && (allowSafeZone || !isInSafeZone(mPos.x + nx, mPos.z))) {
      mPos.x += nx;
      moved = true;
    } else if (!isBlocked(mPos.x, mPos.z + nz, colliders, radius) && (allowSafeZone || !isInSafeZone(mPos.x, mPos.z + nz))) {
      mPos.z += nz;
      moved = true;
    } else {
      // Perpendicular slide to steer around doorways & pillars smoothly
      const px = (-dz / d) * step * 0.85;
      const pz = (dx / d) * step * 0.85;
      if (!isBlocked(mPos.x + px, mPos.z + pz, colliders, radius) && (allowSafeZone || !isInSafeZone(mPos.x + px, mPos.z + pz))) {
        mPos.x += px;
        mPos.z += pz;
        moved = true;
      } else if (
        !isBlocked(mPos.x - px, mPos.z - pz, colliders, radius) &&
        (allowSafeZone || !isInSafeZone(mPos.x - px, mPos.z - pz))
      ) {
        mPos.x -= px;
        mPos.z -= pz;
        moved = true;
      }
    }
  }

  const ty = Math.atan2(dx, dz);
  let diff = ty - group.rotation.y;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  group.rotation.y += diff * Math.min(1, 10 * dt);
  return moved;
}

export function buildMonster(
  scene: THREE.Scene,
  startPos: THREE.Vector3,
  patrolNodes: number[],
  variant: 'base' | 'mine' = 'base'
): MonsterActor {
  const g = new THREE.Group();
  const flesh = new THREE.MeshStandardMaterial({
    color: variant === 'mine' ? 0x110c14 : 0x1b0408,
    roughness: 0.78,
    metalness: 0.12,
    flatShading: true,
  });
  const bloodMat = new THREE.MeshStandardMaterial({
    color: 0x7f0814,
    roughness: 0.35,
    metalness: 0.25,
    flatShading: true,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xd9cdb8,
    roughness: 0.55,
    metalness: 0.1,
    flatShading: true,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: 0x050507,
    roughness: 0.22,
    metalness: 0.8,
    flatShading: true,
  });
  const socketMat = new THREE.MeshBasicMaterial({ color: 0x020102 });
  const eyeGlowMat = new THREE.MeshBasicMaterial({
    color: variant === 'mine' ? 0xff4400 : 0xff0022,
  });

  // Tall gaunt torso + exposed bloody ribcage & glowing pulsing heart
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.2, 1.45, 7), flesh);
  torso.position.set(0, 1.82, 0.08);
  torso.rotation.x = 0.28;
  g.add(torso);

  for (let r = 0; r < 5; r++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.3 - r * 0.02, 0.032, 5, 10, Math.PI * 1.4), boneMat);
    rib.position.set(0, 2.2 - r * 0.17, 0.16 - r * 0.03);
    rib.rotation.x = Math.PI / 2 + 0.24;
    rib.rotation.z = -Math.PI * 0.2;
    g.add(rib);
  }

  // Spine vertebrae spikes
  for (let s = 0; s < 6; s++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.42, 4), boneMat);
    spike.position.set(0, 1.42 + s * 0.22, -0.25);
    spike.rotation.x = -1.15;
    g.add(spike);
  }

  const heartMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: 0xff0028 })
  );
  heartMesh.position.set(0, 1.92, 0.26);
  g.add(heartMesh);

  // Nightmarish Elongated Skull + Jagged Horns + Hollow Eye Sockets + Snapping Fanged Jaw
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.72, 0.34);

  const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), boneMat);
  skull.scale.set(0.84, 1.24, 1.28);
  headGroup.add(skull);

  // Twisted crown horns
  [-1, 1].forEach((side) => {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.68, 5), clawMat);
    horn.position.set(side * 0.24, 0.42, -0.04);
    horn.rotation.z = -side * 0.48;
    horn.rotation.x = -0.28;
    headGroup.add(horn);

    // Deep pitch-black sockets + tiny terrifying glowing pinpoint pupils
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 8), socketMat);
    socket.position.set(side * 0.14, 0.09, 0.32);
    headGroup.add(socket);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeGlowMat);
    iris.position.set(side * 0.14, 0.09, 0.42);
    headGroup.add(iris);
  });

  // Upper bloody teeth
  for (let t = -3; t <= 3; t++) {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.14, 4), boneMat);
    fang.position.set(t * 0.045, -0.15, 0.36);
    fang.rotation.x = Math.PI;
    headGroup.add(fang);
  }

  // Hinged jaw with bloody rim & jagged fangs
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.2, 0.12);
  const jawMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.36), bloodMat);
  jawMesh.position.set(0, -0.05, 0.16);
  jawGroup.add(jawMesh);
  for (let t = -3; t <= 3; t++) {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.14, 4), boneMat);
    fang.position.set(t * 0.042, 0.06, 0.28);
    jawGroup.add(fang);
  }
  headGroup.add(jawGroup);
  g.add(headGroup);

  // Scythe-clawed elongated arms & gaunt legs
  const arms: THREE.Group[] = [];
  const legs: THREE.Group[] = [];
  const upperArmGeo = new THREE.CylinderGeometry(0.09, 0.055, 1.75, 6);
  const clawGeo = new THREE.ConeGeometry(0.035, 0.46, 4);
  const legGeo = new THREE.CylinderGeometry(0.11, 0.06, 1.25, 6);

  for (const side of [-1, 1]) {
    const ap = new THREE.Group();
    ap.position.set(side * 0.48, 2.35, 0.18);
    const am = new THREE.Mesh(upperArmGeo, flesh);
    am.position.y = -0.82;
    ap.add(am);

    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(clawGeo, clawMat);
      claw.position.set(c * 0.055, -1.85, 0.1);
      claw.rotation.x = Math.PI + 0.38;
      ap.add(claw);
    }
    g.add(ap);
    arms.push(ap);

    const lp = new THREE.Group();
    lp.position.set(side * 0.24, 1.2, 0);
    const lm = new THREE.Mesh(legGeo, flesh);
    lm.position.y = -0.6;
    lp.add(lm);
    g.add(lp);
    legs.push(lp);
  }

  const light = new THREE.PointLight(0xff0022, 4.8, 16, 1.4);
  light.position.set(0, 2.4, 0.55);
  g.add(light);

  g.position.copy(startPos);
  scene.add(g);

  return {
    group: g,
    headGroup,
    jawGroup,
    leftArm: arms[0],
    rightArm: arms[1],
    leftLeg: legs[0],
    rightLeg: legs[1],
    heartMesh,
    light,
    state: 'PATROL',
    patrolNodes,
    patrolIdx: 0,
    investigateTarget: new THREE.Vector3(),
    investigateTimer: 0,
    cooldownTimer: 0,
    walkPhase: 0,
    fleeTimer: 0,
    patrolSpeed: 2.9,
    investigateSpeed: 4.3,
    chaseSpeed: 6.7,
    lastCheckPos: startPos.clone(),
    stuckTimer: 0,
    noSightTimer: 0,
  };
}

export function buildDrones(scene: THREE.Scene, mat: MaterialLibrary): DroneActor[] {
  const configs: Array<{ start: [number, number, number]; route: THREE.Vector3[] }> = [
    {
      start: [-44, 2.4, -30],
      route: [
        new THREE.Vector3(-40, 2.4, -32),
        new THREE.Vector3(-60, 2.4, -32),
        new THREE.Vector3(-60, 2.4, -12),
        new THREE.Vector3(-40, 2.4, -12),
      ],
    },
    {
      start: [0, 2.6, -74],
      route: [
        new THREE.Vector3(-18, 2.6, -76),
        new THREE.Vector3(18, 2.6, -76),
        new THREE.Vector3(18, 2.6, -54),
        new THREE.Vector3(-18, 2.6, -54),
      ],
    },
  ];

  const sphereGeo = new THREE.OctahedronGeometry(0.46, 1);
  const rAGeo = new THREE.TorusGeometry(0.68, 0.055, 6, 18);
  const rBGeo = new THREE.TorusGeometry(0.55, 0.04, 6, 18);
  const eyeGeo = new THREE.SphereGeometry(0.16, 8, 8);
  const redMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });

  return configs.map((cfg) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(sphereGeo, mat.dark));
    const rA = new THREE.Mesh(rAGeo, mat.metal);
    g.add(rA);
    const rB = new THREE.Mesh(rBGeo, redMat);
    rB.rotation.x = Math.PI / 2;
    g.add(rB);
    const eye = new THREE.Mesh(eyeGeo, redMat);
    eye.position.set(0, 0, 0.4);
    g.add(eye);
    g.position.set(...cfg.start);
    scene.add(g);
    return {
      group: g,
      ringA: rA,
      ringB: rB,
      route: cfg.route,
      routeIdx: 0,
      fireTimer: 1.4,
      fleeTimer: 0,
    };
  });
}

export function buildCrawlers(scene: THREE.Scene): CrawlerActor[] {
  const configs: Array<{ start: [number, number, number]; route: THREE.Vector3[] }> = [
    {
      start: [42, 0, -22],
      route: [
        new THREE.Vector3(38, 0, -14),
        new THREE.Vector3(58, 0, -14),
        new THREE.Vector3(58, 0, -34),
        new THREE.Vector3(38, 0, -34),
      ],
    },
    {
      start: [74, 0, 24],
      route: [
        new THREE.Vector3(64, 0, 14),
        new THREE.Vector3(84, 0, 14),
        new THREE.Vector3(84, 0, 34),
        new THREE.Vector3(64, 0, 34),
      ],
    },
    {
      start: [104, 0, 24],
      route: [
        new THREE.Vector3(96, 0, 12),
        new THREE.Vector3(116, 0, 12),
        new THREE.Vector3(116, 0, 38),
        new THREE.Vector3(96, 0, 38),
      ],
    },
  ];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x160c14,
    roughness: 0.6,
    metalness: 0.3,
    flatShading: true,
  });
  const bodyGeo = new THREE.DodecahedronGeometry(0.48, 0);
  const eyeGeo = new THREE.SphereGeometry(0.055, 6, 6);
  const upperGeo = new THREE.BoxGeometry(0.55, 0.08, 0.08);
  const lowerGeo = new THREE.ConeGeometry(0.055, 0.65, 4);

  return configs.map((cfg) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.scale.set(1.15, 0.65, 1.45);
    body.position.y = 0.54;
    g.add(body);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3355 });
    [-0.22, -0.1, 0, 0.1, 0.22].forEach((ex, i) => {
      const e = new THREE.Mesh(eyeGeo, eyeMat);
      e.position.set(ex, 0.64 + (i % 2) * 0.06, 0.58);
      g.add(e);
    });

    const legs: Array<{ pivot: THREE.Group; side: number; idx: number }> = [];
    for (const side of [-1, 1]) {
      for (let j = -1; j <= 1; j++) {
        const p = new THREE.Group();
        p.position.set(side * 0.4, 0.52, j * 0.3);
        p.add(new THREE.Mesh(upperGeo, bodyMat));
        const lower = new THREE.Mesh(lowerGeo, bodyMat);
        lower.rotation.x = Math.PI;
        lower.position.set(side * 0.48, -0.22, 0);
        p.add(lower);
        g.add(p);
        legs.push({ pivot: p, side, idx: j });
      }
    }

    g.position.set(...cfg.start);
    scene.add(g);

    return {
      group: g,
      legs,
      eyeMat,
      route: cfg.route,
      routeIdx: 0,
      stunTimer: 0,
      attackCooldown: 0,
      phase: Math.random() * 6,
      dazzleNotified: false,
    };
  });
}

export function isPointInFlashlight(
  targetPos: THREE.Vector3,
  flashPos: THREE.Vector3,
  flashDir: THREE.Vector3,
  maxDist: number,
  minDot: number
): boolean {
  _toTarget.subVectors(targetPos, flashPos);
  const d = _toTarget.length();
  if (d > maxDist || d < 0.1) return false;
  _toTarget.divideScalar(d);
  return _toTarget.dot(flashDir) > minDot;
}

export function updateMonsterActor(
  m: MonsterActor,
  dt: number,
  elapsed: number,
  playerPos: THREE.Vector3,
  playerNoise: number,
  flashlightOn: boolean,
  flashPos: THREE.Vector3,
  flashDir: THREE.Vector3,
  flashRange: number,
  colliders: THREE.Box3[],
  wallColliders: THREE.Box3[],
  callbacks: {
    onFlee: () => void;
    onChaseStart: () => void;
    onLethalGrab: () => void;
  }
): void {
  const mPos = m.group.position;
  const playerSafe = isInSafeZone(playerPos.x, playerPos.z);
  const dx = playerPos.x - mPos.x;
  const dz = playerPos.z - mPos.z;
  const dist = Math.hypot(dx, dz);

  // Flashlight stun/flee
  if (flashlightOn && isPointInFlashlight(mPos, flashPos, flashDir, flashRange, 0.65) && m.state !== 'FLEE') {
    m.state = 'FLEE';
    m.fleeTimer = 3.2;
    callbacks.onFlee();
  }

  m.heartMesh.scale.setScalar(1 + Math.sin(elapsed * 11) * 0.26);

  if (m.state === 'FLEE') {
    m.fleeTimer -= dt;
    _fleeDir.subVectors(mPos, playerPos).setY(0).normalize();
    _fleeTarget.copy(mPos).addScaledVector(_fleeDir, 5);
    if (isInSafeZone(_fleeTarget.x, _fleeTarget.z)) {
      _fleeTarget.set(mPos.x - _fleeDir.x * 5, 0, mPos.z - _fleeDir.z * 5);
    }
    moveMobToward(m.group, _fleeTarget, m.chaseSpeed * 1.25, dt, colliders, 0.48);
    m.light.color.setHex(0xffffff);
    m.light.intensity = 5 + Math.sin(elapsed * 15) * 2;
    m.headGroup.rotation.y = Math.sin(elapsed * 14) * 0.65;
    m.jawGroup.rotation.x = 0.55;
    if (m.fleeTimer <= 0) {
      m.state = 'PATROL';
      m.light.color.setHex(0xff0022);
    }
    m.walkPhase += dt * 8;
    const swing = Math.sin(m.walkPhase) * 0.7;
    m.leftArm.rotation.x = swing;
    m.rightArm.rotation.x = -swing;
    m.leftLeg.rotation.x = -swing * 0.8;
    m.rightLeg.rotation.x = swing * 0.8;
    return;
  }

  m.cooldownTimer = Math.max(0, m.cooldownTimer - dt);
  const canSee = !playerSafe && dist < 18 && hasLineOfSight(mPos, playerPos, wallColliders);

  if (playerSafe) {
    if (m.state === 'CHASE' || m.state === 'ATTACK') {
      m.state = 'PATROL';
    }
  } else {
    const canHear = playerNoise > 0.5 && dist < 20 && hasLineOfSight(mPos, playerPos, wallColliders);
    if (canSee && m.state !== 'CHASE' && m.state !== 'ATTACK' && m.cooldownTimer <= 0) {
      m.state = 'CHASE';
      m.noSightTimer = 0;
      callbacks.onChaseStart();
    } else if (canHear && (m.state === 'PATROL' || m.state === 'INVESTIGATE')) {
      m.state = 'INVESTIGATE';
      m.investigateTarget.set(playerPos.x, 0, playerPos.z);
      m.investigateTimer = 4.5;
    }
  }

  let targetPos: THREE.Vector3 | null = null;
  let targetSpeed = 0;

  if (m.state === 'PATROL') {
    const goal = NAV_NODES[m.patrolNodes[m.patrolIdx]];
    if (Math.hypot(goal.x - mPos.x, goal.z - mPos.z) < 1.6) {
      m.patrolIdx = (m.patrolIdx + 1) % m.patrolNodes.length;
    } else {
      targetPos = goal;
      targetSpeed = m.patrolSpeed;
    }
  } else if (m.state === 'INVESTIGATE') {
    m.investigateTimer -= dt;
    if (!playerSafe) {
      targetPos = m.investigateTarget;
      targetSpeed = m.investigateSpeed;
    }
    if (m.investigateTimer <= 0) m.state = 'PATROL';
  } else if (m.state === 'CHASE') {
    if (!canSee) {
      m.noSightTimer += dt;
      // Stop banging against a closed Iron Door!
      if (m.noSightTimer > 1.8) {
        m.state = 'PATROL';
        m.patrolIdx = (m.patrolIdx + 1) % m.patrolNodes.length;
      } else {
        targetPos = playerPos;
        targetSpeed = m.chaseSpeed;
      }
    } else {
      m.noSightTimer = 0;
      targetPos = playerPos;
      targetSpeed = m.chaseSpeed;
      // STRICT melee lethal kill ONLY when right next to player AND unobstructed!
      if (dist < 1.52 && Math.abs(playerPos.y - mPos.y) < 2.2) {
        m.state = 'ATTACK';
        m.cooldownTimer = 2.0;
        callbacks.onLethalGrab();
      }
    }
  }

  if (targetPos && targetSpeed > 0) {
    moveMobToward(m.group, targetPos, targetSpeed, dt, colliders, 0.48);

    // Anti-Door-Stuck Detector: if monster fails to progress for 0.55s, hop to next patrol node cleanly
    const movedDist = mPos.distanceTo(m.lastCheckPos);
    if (movedDist < 0.08 * (dt * 60)) {
      m.stuckTimer += dt;
      if (m.stuckTimer > 0.55) {
        m.stuckTimer = 0;
        m.state = 'PATROL';
        m.patrolIdx = (m.patrolIdx + 1) % m.patrolNodes.length;
        // Pick an unblocked node near the monster if needed
        const nextNode = NAV_NODES[m.patrolNodes[m.patrolIdx]];
        if (!hasLineOfSight(mPos, nextNode, wallColliders)) {
          let bestIdx = m.patrolIdx;
          let bestD = 9999;
          for (let i = 0; i < m.patrolNodes.length; i++) {
            const candidate = NAV_NODES[m.patrolNodes[i]];
            if (hasLineOfSight(mPos, candidate, wallColliders)) {
              const cd = candidate.distanceTo(mPos);
              if (cd < bestD && cd > 1.5) {
                bestD = cd;
                bestIdx = i;
              }
            }
          }
          m.patrolIdx = bestIdx;
        }
      }
    } else {
      m.stuckTimer = Math.max(0, m.stuckTimer - dt * 2);
    }
    m.lastCheckPos.copy(mPos);
  }

  m.walkPhase += dt * (targetSpeed > 0 ? targetSpeed * 1.65 : 0);
  const swing = Math.sin(m.walkPhase) * 0.65;
  const isChasing = m.state === 'CHASE' || m.state === 'ATTACK';
  m.leftArm.rotation.x = isChasing ? -1.25 + swing * 0.55 : swing;
  m.rightArm.rotation.x = isChasing ? -1.25 - swing * 0.55 : -swing;
  m.leftLeg.rotation.x = -swing * 0.8;
  m.rightLeg.rotation.x = swing * 0.8;

  const twitch = Math.sin(elapsed * 26) * (isChasing ? 0.28 : 0.06);
  m.headGroup.rotation.z = twitch;
  m.headGroup.rotation.y = Math.sin(elapsed * 1.6) * 0.35;
  m.jawGroup.rotation.x = isChasing
    ? 0.38 + Math.abs(Math.sin(elapsed * 14)) * 0.48
    : 0.12 + Math.sin(elapsed * 3.5) * 0.09;

  m.light.color.setHex(isChasing ? 0xff0022 : 0xff2211);
  m.light.intensity = isChasing ? 5.4 + Math.sin(elapsed * 18) * 2.4 : 2.8 + Math.sin(elapsed * 6) * 0.9;
}
