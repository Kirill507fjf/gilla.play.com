import * as THREE from 'three';
import { GORILLA_COLORS, RemotePlayerState } from '../types/game';
import { moveMobToward, NAV_NODES } from './mobs';

export interface CompanionMonkey {
  id: string;
  name: string;
  colorHex: number;
  colorCss: string;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmColorHex: number;
  rightArmColorHex: number;
  leftArmAttached: boolean;
  rightArmAttached: boolean;
  hasPickaxe: 'none' | 'iron' | 'diamond';
  pickaxeMesh: THREE.Group;
  alive: boolean;
  hp: number;
  routeNodes: number[];
  routeIdx: number;
  phase: number;
  doorIgnoreTimer: number;
  stuckTimer: number;
  lastPos: THREE.Vector3;
  aiState: 'patrol' | 'chase_player' | 'flee_monster' | 'seek_arm';
  aggroTimer: number;
  attackCooldown: number;
}

export interface BotCounterAttack {
  botName: string;
  pushX: number;
  pushZ: number;
}

export interface DroppedBodyPart {
  id: string;
  kind: 'arm' | 'half_upper' | 'half_lower' | 'pickaxe_iron' | 'pickaxe_diamond' | 'flashlight';
  colorHex: number;
  colorCss: string;
  ownerName: string;
  mesh: THREE.Group;
  position: THREE.Vector3;
  vy: number;
}

export interface RemoteGorillaRig {
  id: string;
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmMesh: THREE.Mesh;
  rightArmMesh: THREE.Mesh;
  leftHandMesh: THREE.Mesh;
  rightHandMesh: THREE.Mesh;
  leftArmMat: THREE.MeshStandardMaterial;
  rightArmMat: THREE.MeshStandardMaterial;
  pickaxeMesh: THREE.Group;
  pickaxeBladeMat: THREE.MeshStandardMaterial;
  flashlightMesh: THREE.Group;
  flashlightCone: THREE.Mesh;
  flashlightLensMat: THREE.MeshBasicMaterial;
  voiceRing: THREE.Mesh;
  targetPos: THREE.Vector3;
  targetYaw: number;
  armScale: number;
}

function buildPickaxeModel(tier: 'iron' | 'diamond'): { group: THREE.Group; bladeMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const bladeMat = new THREE.MeshStandardMaterial({
    color: tier === 'diamond' ? 0x38bdf8 : 0xcbd5e1,
    emissive: tier === 'diamond' ? 0x0284c7 : 0x1e293b,
    emissiveIntensity: tier === 'diamond' ? 0.55 : 0.25,
    metalness: 0.88,
    roughness: 0.22,
    flatShading: true,
  });
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.026, 0.65, 6),
    new THREE.MeshStandardMaterial({ color: 0x784b2a, roughness: 0.85 })
  );
  shaft.position.y = 0.2;
  g.add(shaft);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.06), bladeMat);
  head.position.y = 0.48;
  g.add(head);
  const tipL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 4), bladeMat);
  tipL.rotation.z = Math.PI / 2;
  tipL.position.set(-0.27, 0.46, 0);
  g.add(tipL);
  const tipR = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 4), bladeMat);
  tipR.rotation.z = -Math.PI / 2;
  tipR.position.set(0.27, 0.46, 0);
  g.add(tipR);
  return { group: g, bladeMat };
}

export function buildCompanionMonkeys(scene: THREE.Scene): CompanionMonkey[] {
  const specs = [
    {
      id: 'monkey_blue',
      name: 'Синяя Горилла',
      color: GORILLA_COLORS[2], // cobalt
      start: new THREE.Vector3(3.5, 0, 20),
      routeNodes: [0, 1, 2, 3, 5, 13, 12, 5, 3, 2, 1],
      pickaxe: 'iron' as const,
    },
    {
      id: 'monkey_lime',
      name: 'Лаймовая Горилла',
      color: GORILLA_COLORS[3], // lime
      start: new THREE.Vector3(40, 0, 25),
      routeNodes: [22, 23, 24, 26, 27, 28, 25, 23, 22],
      pickaxe: 'diamond' as const,
    },
    {
      id: 'monkey_orange',
      name: 'Оранжевая Горилла',
      color: GORILLA_COLORS[4], // orange
      start: new THREE.Vector3(-6, 0, -14),
      routeNodes: [3, 4, 7, 8, 9, 8, 7, 4, 6, 3],
      pickaxe: 'iron' as const,
    },
  ];

  return specs.map((s) => {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({
      color: s.color.hex,
      roughness: 0.82,
      metalness: 0.05,
      flatShading: true,
    });
    const faceMat = new THREE.MeshStandardMaterial({
      color: 0xd6b49c,
      roughness: 0.72,
      flatShading: true,
    });

    // Gorilla Tag legless torso + head
    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.78, 0.48), furMat);
    bodyMesh.position.y = 0.82;
    g.add(bodyMesh);

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), furMat);
    head.position.set(0, 1.44, 0.04);
    g.add(head);

    const face = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.14), faceMat);
    face.position.set(0, 1.4, 0.25);
    g.add(face);

    const eyeGeo = new THREE.SphereGeometry(0.042, 6, 6);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0b0f17 });
    [-0.08, 0.08].forEach((ex) => {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(ex, 1.46, 0.33);
      g.add(eye);
    });

    const makeArmPivot = (side: -1 | 1) => {
      const p = new THREE.Group();
      p.position.set(side * 0.44, 1.12, 0);
      const armMat = furMat.clone();
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.72, 7), armMat);
      arm.position.y = -0.32;
      arm.name = 'limb_mesh';
      p.add(arm);
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.18), faceMat);
      hand.position.y = -0.68;
      p.add(hand);
      g.add(p);
      return p;
    };

    const leftArmPivot = makeArmPivot(-1);
    const rightArmPivot = makeArmPivot(1);
    const { group: pickaxeMesh } = buildPickaxeModel(s.pickaxe);
    pickaxeMesh.position.set(0, -0.68, 0.12);
    pickaxeMesh.rotation.x = Math.PI / 2;
    rightArmPivot.add(pickaxeMesh);

    g.position.copy(s.start);
    scene.add(g);

    return {
      id: s.id,
      name: s.name,
      colorHex: s.color.hex,
      colorCss: s.color.css,
      group: g,
      bodyMesh,
      leftArmPivot,
      rightArmPivot,
      leftArmColorHex: s.color.hex,
      rightArmColorHex: s.color.hex,
      leftArmAttached: true,
      rightArmAttached: true,
      hasPickaxe: s.pickaxe,
      pickaxeMesh,
      alive: true,
      hp: 100,
      routeNodes: s.routeNodes,
      routeIdx: 0,
      phase: Math.random() * 5,
      doorIgnoreTimer: 0,
      stuckTimer: 0,
      lastPos: s.start.clone(),
      aiState: 'patrol',
      aggroTimer: 0,
      attackCooldown: 0,
    };
  });
}

export function setCompanionArmColor(monkey: CompanionMonkey, side: 'left' | 'right', colorHex: number): void {
  const pivot = side === 'left' ? monkey.leftArmPivot : monkey.rightArmPivot;
  if (side === 'left') monkey.leftArmColorHex = colorHex;
  else monkey.rightArmColorHex = colorHex;

  pivot.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name === 'limb_mesh') {
      (obj.material as THREE.MeshStandardMaterial).color.setHex(colorHex);
    }
  });
}

export function spawnDroppedPartMesh(
  scene: THREE.Scene,
  kind: DroppedBodyPart['kind'],
  colorHex: number,
  colorCss: string,
  ownerName: string,
  pos: THREE.Vector3,
  fixedId?: string
): DroppedBodyPart {
  const g = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.8,
    flatShading: true,
  });
  const stumpMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.65,
    flatShading: true,
  });

  if (kind === 'flashlight') {
    const fl = new THREE.Group();
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.042, 0.36, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.8 })
    );
    barrel.rotation.z = Math.PI / 2;
    fl.add(barrel);
    const bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.052, 0.08, 10),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.7 })
    );
    bezel.rotation.z = Math.PI / 2;
    bezel.position.x = 0.19;
    fl.add(bezel);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.06, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    lens.rotation.y = Math.PI / 2;
    lens.position.x = 0.235;
    fl.add(lens);
    fl.position.y = 0.16;
    fl.rotation.y = 0.4;
    g.add(fl);
  } else if (kind === 'pickaxe_iron' || kind === 'pickaxe_diamond') {
    const { group: pMesh } = buildPickaxeModel(kind === 'pickaxe_diamond' ? 'diamond' : 'iron');
    pMesh.position.y = 0.25;
    pMesh.rotation.z = 0.55;
    g.add(pMesh);
  } else if (kind === 'arm') {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.56, 7), furMat);
    seg.rotation.z = Math.PI / 2;
    g.add(seg);
    const palm = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.12, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xd6b49c, roughness: 0.72, flatShading: true })
    );
    palm.position.x = 0.32;
    g.add(palm);
    const endCap = new THREE.Mesh(new THREE.CircleGeometry(0.085, 7), stumpMat);
    endCap.rotation.y = -Math.PI / 2;
    endCap.position.x = -0.285;
    g.add(endCap);
  } else if (kind === 'half_upper') {
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.46), furMat);
    torso.position.y = 0.22;
    g.add(torso);
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), furMat);
    head.position.set(0, 0.6, 0);
    g.add(head);
    const cut = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 0.42), stumpMat);
    cut.position.y = 0.02;
    g.add(cut);
  } else {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.36, 0.42), furMat);
    lower.position.y = 0.18;
    g.add(lower);
    const cut = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.04, 0.38), stumpMat);
    cut.position.y = 0.36;
    g.add(cut);
  }

  const ringColor =
    kind === 'flashlight'
      ? 0xfacc15
      : kind === 'pickaxe_diamond'
      ? 0x38bdf8
      : kind === 'pickaxe_iron'
      ? 0xfbbf24
      : colorHex;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.46, 16),
    new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  g.add(ring);

  g.position.set(pos.x, Math.max(0.25, pos.y), pos.z);
  scene.add(g);

  return {
    id: fixedId || `${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind,
    colorHex,
    colorCss,
    ownerName,
    mesh: g,
    position: g.position,
    vy: 3.5,
  };
}

const _botFleeTarget = new THREE.Vector3();

export function updateCompanions(
  companions: CompanionMonkey[],
  dt: number,
  colliders: THREE.Box3[],
  playerPos: THREE.Vector3,
  playerAlive: boolean,
  monsterPositions: THREE.Vector3[],
  droppedParts: DroppedBodyPart[]
): BotCounterAttack[] {
  const hits: BotCounterAttack[] = [];

  for (const m of companions) {
    if (!m.alive) continue;
    m.doorIgnoreTimer = Math.max(0, m.doorIgnoreTimer - dt);
    m.aggroTimer = Math.max(0, m.aggroTimer - dt);
    m.attackCooldown = Math.max(0, m.attackCooldown - dt);

    // Gorilla without ANY arms cannot walk or fight!
    if (!m.leftArmAttached && !m.rightArmAttached) {
      m.leftArmPivot.visible = false;
      m.rightArmPivot.visible = false;
      m.group.position.y = 0;
      m.aiState = 'patrol';
      continue;
    }

    const baseSpeed = m.leftArmAttached && m.rightArmAttached ? 3.8 : 2.25;
    let speed = baseSpeed;
    let goal: THREE.Vector3 = NAV_NODES[m.routeNodes[m.routeIdx]];
    let allowSafe = false;

    // 1. Retaliate against player if provoked!
    if (m.aggroTimer > 0 && playerAlive) {
      m.aiState = 'chase_player';
      goal = playerPos;
      speed = baseSpeed * 1.48;
      allowSafe = true;

      const pdx = playerPos.x - m.group.position.x;
      const pdz = playerPos.z - m.group.position.z;
      const pDist = Math.hypot(pdx, pdz);
      if (pDist < 2.15 && Math.abs(playerPos.y - m.group.position.y) < 2.1 && m.attackCooldown <= 0) {
        m.attackCooldown = 1.65;
        const len = pDist || 1;
        hits.push({
          botName: m.name,
          pushX: pdx / len,
          pushZ: pdz / len,
        });
      }
    } else {
      // 2. Evade nearby horror monsters
      let nearestMob: THREE.Vector3 | null = null;
      let nearestMobDist = 9.5;
      for (const mp of monsterPositions) {
        const md = mp.distanceTo(m.group.position);
        if (md < nearestMobDist) {
          nearestMobDist = md;
          nearestMob = mp;
        }
      }

      if (nearestMob) {
        m.aiState = 'flee_monster';
        const fdx = m.group.position.x - nearestMob.x;
        const fdz = m.group.position.z - nearestMob.z;
        const fl = Math.hypot(fdx, fdz) || 1;
        _botFleeTarget.set(m.group.position.x + (fdx / fl) * 6, 0, m.group.position.z + (fdz / fl) * 6);
        goal = _botFleeTarget;
        speed = baseSpeed * 1.38;
      } else if (!m.leftArmAttached || !m.rightArmAttached) {
        // 3. Seek nearest dropped arm to reattach!
        let bestArm: DroppedBodyPart | null = null;
        let bestArmDist = 14.0;
        for (const p of droppedParts) {
          if (p.kind !== 'arm') continue;
          const ad = p.position.distanceTo(m.group.position);
          if (ad < bestArmDist) {
            bestArmDist = ad;
            bestArm = p;
          }
        }
        if (bestArm) {
          m.aiState = 'seek_arm';
          goal = bestArm.position;
          speed = baseSpeed * 1.15;
          allowSafe = true;
        } else {
          m.aiState = 'patrol';
        }
      } else {
        m.aiState = 'patrol';
      }
    }

    m.phase += dt * (m.aiState === 'chase_player' ? 12.5 : m.aiState === 'flee_monster' ? 11 : 7.5);

    const dx = goal.x - m.group.position.x;
    const dz = goal.z - m.group.position.z;
    const dist = Math.hypot(dx, dz);

    if (m.aiState === 'patrol' && dist < 1.5) {
      m.routeIdx = (m.routeIdx + 1) % m.routeNodes.length;
      m.stuckTimer = 0;
    } else if (dist > 0.6) {
      moveMobToward(m.group, goal, speed, dt, colliders, 0.42, allowSafe);
      if (m.group.position.distanceTo(m.lastPos) < 0.045 * (dt * 60)) {
        m.stuckTimer += dt;
        if (m.stuckTimer > 0.65) {
          m.stuckTimer = 0;
          if (m.aiState === 'patrol') {
            m.routeIdx = (m.routeIdx + 1) % m.routeNodes.length;
          } else {
            // Side-step slightly when blocked while chasing/fleeing
            const sideSign = Math.random() < 0.5 ? 1 : -1;
            const sx = m.group.position.x + (-dz / (dist || 1)) * sideSign * 0.45;
            const sz = m.group.position.z + (dx / (dist || 1)) * sideSign * 0.45;
            moveMobToward(m.group, _botFleeTarget.set(sx, 0, sz), speed, dt, colliders, 0.42, allowSafe);
          }
        }
      } else {
        m.stuckTimer = 0;
      }
      m.lastPos.copy(m.group.position);
    }

    const attackSwingBoost = m.aiState === 'chase_player' ? 1.25 : 0.85;
    m.group.position.y = Math.abs(Math.sin(m.phase)) * (m.aiState === 'chase_player' ? 0.28 : 0.2);
    m.leftArmPivot.rotation.x = Math.sin(m.phase) * attackSwingBoost;
    m.rightArmPivot.rotation.x = -Math.sin(m.phase) * attackSwingBoost;
    m.leftArmPivot.visible = m.leftArmAttached;
    m.rightArmPivot.visible = m.rightArmAttached;
    m.pickaxeMesh.visible = m.hasPickaxe !== 'none' && m.rightArmAttached;
  }

  return hits;
}

export function createRemoteGorillaRig(scene: THREE.Scene, state: RemotePlayerState): RemoteGorillaRig {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: state.bodyColorHex, roughness: 0.82, flatShading: true });
  const faceMat = new THREE.MeshStandardMaterial({ color: 0xd6b49c, roughness: 0.72, flatShading: true });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.78, 0.48), bodyMat);
  body.position.y = 0.82;
  g.add(body);

  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), bodyMat);
  head.position.set(0, 1.44, 0.04);
  g.add(head);

  const face = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.14), faceMat);
  face.position.set(0, 1.4, -0.25);
  g.add(face);

  const leftArmMat = bodyMat.clone();
  const rightArmMat = bodyMat.clone();
  const makePivot = (side: -1 | 1, mat: THREE.MeshStandardMaterial) => {
    const p = new THREE.Group();
    p.position.set(side * 0.44, 1.12, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.72, 7), mat);
    arm.position.y = -0.32;
    p.add(arm);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.18), faceMat);
    hand.position.y = -0.68;
    p.add(hand);
    g.add(p);
    return { pivot: p, armMesh: arm, handMesh: hand };
  };

  const leftBuilt = makePivot(-1, leftArmMat);
  const rightBuilt = makePivot(1, rightArmMat);
  const leftArmPivot = leftBuilt.pivot;
  const rightArmPivot = rightBuilt.pivot;
  const { group: pickaxeMesh, bladeMat: pickaxeBladeMat } = buildPickaxeModel('iron');
  pickaxeMesh.position.set(0, -0.68, -0.14);
  pickaxeMesh.rotation.x = -Math.PI / 2;
  rightArmPivot.add(pickaxeMesh);

  const flashlightMesh = new THREE.Group();
  flashlightMesh.position.set(0, -0.68, -0.14);
  const flBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.03, 0.28, 8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.8 })
  );
  flBody.rotation.x = Math.PI / 2;
  flashlightMesh.add(flBody);
  const flashlightLensMat = new THREE.MeshBasicMaterial({ color: 0x22262e });
  const flLens = new THREE.Mesh(new THREE.CircleGeometry(0.04, 8), flashlightLensMat);
  flLens.position.z = -0.145;
  flLens.rotation.y = Math.PI;
  flashlightMesh.add(flLens);
  const flashlightCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 3.2, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfff2d8,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  flashlightCone.rotation.x = Math.PI / 2;
  flashlightCone.position.z = -1.75;
  flashlightCone.visible = false;
  flashlightMesh.add(flashlightCone);
  (state.flashlightHand === 'right' ? rightArmPivot : leftArmPivot).add(flashlightMesh);

  const voiceRing = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.56, 16),
    new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide })
  );
  voiceRing.rotation.x = -Math.PI / 2;
  voiceRing.position.y = 1.9;
  voiceRing.visible = false;
  g.add(voiceRing);

  g.position.set(state.x, state.y, state.z);
  scene.add(g);

  const rig: RemoteGorillaRig = {
    id: state.id,
    group: g,
    bodyMat,
    leftArmPivot,
    rightArmPivot,
    leftArmMesh: leftBuilt.armMesh,
    rightArmMesh: rightBuilt.armMesh,
    leftHandMesh: leftBuilt.handMesh,
    rightHandMesh: rightBuilt.handMesh,
    leftArmMat,
    rightArmMat,
    pickaxeMesh,
    pickaxeBladeMat,
    flashlightMesh,
    flashlightCone,
    flashlightLensMat,
    voiceRing,
    targetPos: new THREE.Vector3(state.x, state.y, state.z),
    targetYaw: state.yaw,
    armScale: 1,
  };
  applyRemoteArmScale(rig, state.armLengthScale || 1);
  return rig;
}

export function applyRemoteArmScale(rig: RemoteGorillaRig, scale: number): void {
  const safeScale = Math.max(0.5, Math.min(4, scale || 1));
  if (Math.abs(rig.armScale - safeScale) < 0.01) return;
  rig.armScale = safeScale;
  rig.leftArmMesh.scale.set(1, safeScale, 1);
  rig.rightArmMesh.scale.set(1, safeScale, 1);
  rig.leftArmMesh.position.y = -0.32 * safeScale;
  rig.rightArmMesh.position.y = -0.32 * safeScale;
  rig.leftHandMesh.position.y = -0.68 * safeScale;
  rig.rightHandMesh.position.y = -0.68 * safeScale;
  rig.pickaxeMesh.position.y = -0.68 * safeScale;
  rig.flashlightMesh.position.y = -0.68 * safeScale;
}

export function respawnCompanions(companions: CompanionMonkey[]): void {
  const starts = [
    new THREE.Vector3(3.5, 0, 20),
    new THREE.Vector3(40, 0, 25),
    new THREE.Vector3(-6, 0, -14),
  ];
  companions.forEach((m, idx) => {
    m.alive = true;
    m.hp = 100;
    m.leftArmAttached = true;
    m.rightArmAttached = true;
    m.leftArmPivot.visible = true;
    m.rightArmPivot.visible = true;
    setCompanionArmColor(m, 'left', m.colorHex);
    setCompanionArmColor(m, 'right', m.colorHex);
    m.group.visible = true;
    m.doorIgnoreTimer = 1.0;
    m.stuckTimer = 0;
    m.aiState = 'patrol';
    m.aggroTimer = 0;
    m.attackCooldown = 0;
    const pos = starts[idx] || starts[0];
    m.group.position.copy(pos);
    m.lastPos.copy(pos);
  });
}
