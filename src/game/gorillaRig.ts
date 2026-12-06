import * as THREE from 'three';
import { HeldBodyPart, ShopItemId } from '../types/game';

const _idleTarget = new THREE.Vector3();

export interface GorillaArm {
  root: THREE.Group;
  forearm: THREE.Mesh;
  hand: THREE.Mesh;
  wristBand: THREE.Mesh;
  stump: THREE.Mesh;
  furMat: THREE.MeshStandardMaterial;
  swingTimer: number;
  side: -1 | 1;
  attached: boolean;
}

export class GorillaRig {
  public readonly root = new THREE.Group();
  public leftArm: GorillaArm;
  public rightArm: GorillaArm;
  public pickaxeGroup: THREE.Group;
  private heldPreviewGroup: THREE.Group;
  private pickaxeBladeMat: THREE.MeshStandardMaterial;
  private palmMat: THREE.MeshStandardMaterial;
  private goldMat: THREE.MeshStandardMaterial;
  private normalPalmMat: THREE.MeshStandardMaterial;
  private wristMat: THREE.MeshBasicMaterial;
  private hasGoldenHands = false;
  private hasNeonWrist = false;
  private camera: THREE.Camera;
  private vrAttached = false;
  private flashlightRig: THREE.Group | null = null;
  private flashlightHand: 'left' | 'right' = 'left';
  private flashlightVisibleInHand = false;
  private idleTime = 0;
  private longArms = false;

  constructor(camera: THREE.Camera) {
    this.camera = camera;
    this.normalPalmMat = new THREE.MeshStandardMaterial({
      color: 0x5c463d,
      roughness: 0.72,
      metalness: 0.05,
      flatShading: true,
    });
    this.goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.2,
      metalness: 0.9,
      flatShading: true,
    });
    this.palmMat = this.normalPalmMat;
    this.wristMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    this.pickaxeBladeMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.3,
      metalness: 0.85,
      flatShading: true,
    });

    this.leftArm = this.buildArm(-1);
    this.rightArm = this.buildArm(1);
    this.pickaxeGroup = this.buildPickaxe();
    this.rightArm.root.add(this.pickaxeGroup);
    this.pickaxeGroup.visible = false;

    this.heldPreviewGroup = new THREE.Group();
    this.heldPreviewGroup.position.set(0.06, 0.08, -0.44);
    this.root.add(this.heldPreviewGroup);

    this.root.add(this.leftArm.root, this.rightArm.root);
    camera.add(this.root);
  }

  private buildArm(side: -1 | 1): GorillaArm {
    const root = new THREE.Group();
    root.position.set(side * 0.36, -0.34, -0.32);

    const furMat = new THREE.MeshStandardMaterial({
      color: 0x3b2f2c,
      roughness: 0.86,
      metalness: 0.05,
      flatShading: true,
    });

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.42, 7), furMat);
    forearm.rotation.x = Math.PI / 2.25;
    forearm.rotation.z = side * -0.18;
    forearm.position.set(0, -0.02, -0.14);
    root.add(forearm);

    const wristBand = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.084, 0.055, 8), this.wristMat);
    wristBand.rotation.x = Math.PI / 2.25;
    wristBand.rotation.z = side * -0.18;
    wristBand.position.set(side * -0.02, -0.01, -0.26);
    wristBand.visible = false;
    root.add(wristBand);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.16), this.palmMat);
    hand.position.set(side * -0.04, 0.02, -0.34);
    root.add(hand);

    for (let f = -1.5; f <= 1.5; f += 1) {
      const finger = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.04, 0.075), this.palmMat);
      finger.position.set(f * 0.032, -0.015, -0.1);
      finger.rotation.x = 0.45;
      hand.add(finger);
    }
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.04, 0.07), this.palmMat);
    thumb.position.set(side * -0.075, 0.01, -0.03);
    thumb.rotation.y = side * 0.55;
    hand.add(thumb);

    // Bandaged stump shown if this arm was severed!
    const stump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.07, 0.12, 7),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.7, flatShading: true })
    );
    stump.rotation.x = Math.PI / 2;
    stump.position.set(0, -0.04, -0.04);
    stump.visible = false;
    root.add(stump);

    return {
      root,
      forearm,
      hand,
      wristBand,
      stump,
      furMat,
      swingTimer: 0,
      side,
      attached: true,
    };
  }

  private buildPickaxe(): THREE.Group {
    const g = new THREE.Group();
    g.position.set(-0.04, 0.04, -0.36);
    g.rotation.set(0.55, 0, -0.2);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.02, 0.48, 6),
      new THREE.MeshStandardMaterial({ color: 0x784b2a, roughness: 0.85 })
    );
    shaft.position.y = 0.14;
    g.add(shaft);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.045), this.pickaxeBladeMat);
    head.position.y = 0.35;
    g.add(head);

    const tipL = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 4), this.pickaxeBladeMat);
    tipL.rotation.z = Math.PI / 2;
    tipL.position.set(-0.2, 0.34, 0);
    g.add(tipL);

    const tipR = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 4), this.pickaxeBladeMat);
    tipR.rotation.z = -Math.PI / 2;
    tipR.position.set(0.2, 0.34, 0);
    g.add(tipR);

    return g;
  }

  public syncAppearance(
    owned: ShopItemId[],
    equipped: ShopItemId[],
    bodyHex: number,
    leftArmHex: number | null,
    rightArmHex: number | null,
    leftAttached: boolean,
    rightAttached: boolean
  ): void {
    this.leftArm.attached = leftAttached;
    this.rightArm.attached = rightAttached;

    this.leftArm.furMat.color.setHex(leftArmHex ?? bodyHex);
    this.rightArm.furMat.color.setHex(rightArmHex ?? bodyHex);

    this.leftArm.forearm.visible = leftAttached;
    this.leftArm.hand.visible = leftAttached;
    this.leftArm.stump.visible = false;
    this.leftArm.root.visible = leftAttached;

    this.rightArm.forearm.visible = rightAttached;
    this.rightArm.hand.visible = rightAttached;
    this.rightArm.stump.visible = false;
    this.rightArm.root.visible = rightAttached;

    const hasDiamond = owned.includes('pickaxe_diamond');
    const hasIron = owned.includes('pickaxe_iron');
    this.pickaxeGroup.visible = rightAttached && (hasDiamond || hasIron);
    if (hasDiamond) {
      this.pickaxeBladeMat.color.setHex(0x38bdf8);
      this.pickaxeBladeMat.emissive.setHex(0x0284c7);
      this.pickaxeBladeMat.emissiveIntensity = 0.4;
    } else {
      this.pickaxeBladeMat.color.setHex(0x94a3b8);
      this.pickaxeBladeMat.emissive.setHex(0x000000);
      this.pickaxeBladeMat.emissiveIntensity = 0;
    }

    const golden = equipped.includes('cosmetic_golden_hands');
    if (golden !== this.hasGoldenHands) {
      this.hasGoldenHands = golden;
      this.palmMat = golden ? this.goldMat : this.normalPalmMat;
      this.leftArm.hand.material = this.palmMat;
      this.rightArm.hand.material = this.palmMat;
      this.leftArm.hand.children.forEach((c) => {
        if (c instanceof THREE.Mesh) c.material = this.palmMat;
      });
      this.rightArm.hand.children.forEach((c) => {
        if (c instanceof THREE.Mesh) c.material = this.palmMat;
      });
    }

    const neon = equipped.includes('cosmetic_neon_wrist');
    this.hasNeonWrist = neon;
    this.leftArm.wristBand.visible = neon && leftAttached;
    this.rightArm.wristBand.visible = neon && rightAttached;
  }

  public attachFlashlightRig(rig: THREE.Group): void {
    this.flashlightRig = rig;
    rig.position.set(0, 0.042, -0.04);
    rig.rotation.set(0.2, 0, 0);
    this.leftArm.hand.add(rig);
  }

  public syncFlashlight(
    hasFlashlight: boolean,
    inBackpack: boolean,
    hand: 'left' | 'right',
    leftAttached: boolean,
    rightAttached: boolean
  ): void {
    this.flashlightHand = hand;
    const arm = hand === 'left' ? this.leftArm : this.rightArm;
    const attached = hand === 'left' ? leftAttached : rightAttached;
    this.flashlightVisibleInHand = hasFlashlight && !inBackpack && attached;

    if (!this.flashlightRig) return;
    if (this.flashlightRig.parent !== arm.hand) {
      arm.hand.add(this.flashlightRig);
    }
    this.flashlightRig.visible = this.flashlightVisibleInHand;
  }

  public syncHeldPart(part: HeldBodyPart | null): void {
    while (this.heldPreviewGroup.children.length > 0) {
      this.heldPreviewGroup.remove(this.heldPreviewGroup.children[0]);
    }
    if (!part) return;
    const mat = new THREE.MeshStandardMaterial({ color: part.colorHex, roughness: 0.78, flatShading: true });
    if (part.kind === 'arm') {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.34, 7), mat);
      m.rotation.z = 0.6;
      this.heldPreviewGroup.add(m);
    } else {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.18), mat);
      this.heldPreviewGroup.add(m);
    }
  }

  public setVRMode(controllers: THREE.Group[]): void {
    if (controllers.length >= 2 && !this.vrAttached) {
      this.vrAttached = true;
      this.camera.remove(this.root);
      this.leftArm.root.position.set(0, 0, 0.15);
      this.leftArm.root.rotation.set(0, 0, 0);
      this.rightArm.root.position.set(0, 0, 0.15);
      this.rightArm.root.rotation.set(0, 0, 0);
      if (this.flashlightRig) {
        this.flashlightRig.rotation.set(0, 0, 0);
      }
      controllers[0].add(this.leftArm.root);
      controllers[1].add(this.rightArm.root);
      controllers[1].add(this.heldPreviewGroup);
    } else if (controllers.length === 0 && this.vrAttached) {
      this.vrAttached = false;
      this.root.add(this.leftArm.root, this.rightArm.root, this.heldPreviewGroup);
      this.camera.add(this.root);
    }
  }

  public setLongArms(enabled: boolean): void {
    if (this.longArms === enabled) return;
    this.longArms = enabled;
    const scale = enabled ? 2.6 : 1.0;

    for (const arm of [this.leftArm, this.rightArm]) {
      arm.forearm.scale.set(1, scale, 1);
      arm.forearm.position.set(0, enabled ? -0.06 : -0.02, enabled ? -0.46 : -0.14);
      arm.wristBand.position.set(arm.side * -0.02, enabled ? -0.04 : -0.01, enabled ? -0.84 : -0.26);
      arm.hand.position.set(arm.side * -0.04, enabled ? -0.02 : 0.02, enabled ? -0.96 : -0.34);
    }
    this.pickaxeGroup.position.set(-0.04, enabled ? 0.0 : 0.04, enabled ? -0.98 : -0.36);
  }

  public triggerSwing(hand: 'left' | 'right'): void {
    const arm = hand === 'left' ? this.leftArm : this.rightArm;
    if (!arm.attached) return;
    arm.swingTimer = 0.28;
  }

  public update(
    dt: number,
    bobPhase: number,
    movingSpeed: number,
    inAir: boolean,
    isVR: boolean,
    armCount = 2
  ): void {
    if (isVR) return;
    this.idleTime += dt;

    const normSpeed = armCount === 1 ? 3.0 : 5.4;
    const pushAmt = Math.min(1, movingSpeed / normSpeed);
    const reachMul = this.longArms ? 1.55 : 1.0;

    const arms = [this.leftArm, this.rightArm];
    for (const arm of arms) {
      if (!arm.attached) continue;
      const baseX = arm.side * 0.36;
      const baseY = -0.35;
      const baseZ = -0.27;

      if (arm.swingTimer > 0) {
        arm.swingTimer = Math.max(0, arm.swingTimer - dt);
        const t = 1 - arm.swingTimer / 0.28;
        const punch = Math.sin(t * Math.PI);
        arm.root.position.set(
          baseX - arm.side * punch * 0.09,
          baseY + punch * 0.14 * reachMul,
          baseZ - punch * 0.3 * reachMul
        );
        arm.root.rotation.set(-punch * 0.92, arm.side * punch * 0.28, arm.side * punch * 0.22);
      } else if (pushAmt > 0.04) {
        // Expressive Gorilla Tag arm propulsion stroke: reach forward -> press down -> push back!
        const phase = bobPhase + (arm.side < 0 ? 0 : Math.PI);
        const sinP = Math.sin(phase);
        const cosP = Math.cos(phase);
        const reachY = sinP * 0.16 * pushAmt * reachMul + (inAir ? 0.13 : 0);
        const pullZ = cosP * 0.21 * pushAmt * reachMul;
        const sweepX = sinP * 0.04 * arm.side * pushAmt;

        arm.root.position.set(baseX + sweepX, baseY + reachY, baseZ + pullZ);
        arm.root.rotation.set(
          (inAir ? 0.38 : -0.22) + sinP * 0.54 * pushAmt,
          arm.side * 0.14 * cosP * pushAmt,
          arm.side * -0.16 * sinP * pushAmt
        );
      } else {
        // Smooth subtle idle breathing pose
        const breath = Math.sin(this.idleTime * 2.2 + (arm.side < 0 ? 0 : 0.7)) * 0.014;
        _idleTarget.set(baseX, baseY + breath + (inAir ? 0.12 : 0), baseZ);
        arm.root.position.lerp(_idleTarget, Math.min(1, dt * 12));
        arm.root.rotation.x += ((inAir ? 0.32 : -0.18) - arm.root.rotation.x) * Math.min(1, dt * 12);
        arm.root.rotation.y += (0 - arm.root.rotation.y) * Math.min(1, dt * 12);
        arm.root.rotation.z += (0 - arm.root.rotation.z) * Math.min(1, dt * 12);
      }

      // Stabilize wrist flashlight tilt slightly while keeping hand-swing motion
      const isFlashHand = (arm.side === -1 ? 'left' : 'right') === this.flashlightHand;
      if (isFlashHand && this.flashlightRig && this.flashlightVisibleInHand) {
        this.flashlightRig.rotation.x = 0.18 - arm.root.rotation.x * 0.55;
      }
    }
  }
}
