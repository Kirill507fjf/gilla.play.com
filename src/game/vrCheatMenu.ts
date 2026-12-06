import * as THREE from 'three';
import { CheatState } from '../types/game';

export type VRCheatAction = keyof CheatState | 'respawn' | 'close';

const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _quat = new THREE.Quaternion();

const ROWS: Array<{ action: VRCheatAction; label: string }> = [
  { action: 'fly', label: 'Fly (Полёт)' },
  { action: 'longArms', label: 'Long Arms (x2.6)' },
  { action: 'speedBoost', label: 'Speed (x2.15)' },
  { action: 'onePunch', label: 'Убойный удар (1-Hit)' },
  { action: 'godMode', label: 'Бессмертие (God)' },
  { action: 'respawn', label: 'Возродить ботов' },
  { action: 'close', label: 'Закрыть панель' },
];

export class VRCheatPanel3D {
  public readonly group = new THREE.Group();
  public readonly laserLine: THREE.Line;
  private readonly plane: THREE.Mesh;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly raycaster = new THREE.Raycaster();
  private visible = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 360;
    this.canvas.height = 360;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;

    this.plane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.3, 0.3),
      new THREE.MeshBasicMaterial({
        map: this.texture,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
      })
    );
    // Positioned above left wrist facing player in VR
    this.group.position.set(0.06, 0.14, -0.06);
    this.group.rotation.set(-0.55, 0.25, 0);
    this.group.visible = false;
    this.group.add(this.plane);

    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -1.6),
    ]);
    this.laserLine = new THREE.Line(
      laserGeo,
      new THREE.LineBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.85 })
    );
    this.laserLine.visible = false;
  }

  public isOpen(): boolean {
    return this.visible;
  }

  public setOpen(open: boolean, cheats: CheatState): void {
    this.visible = open;
    this.group.visible = open;
    this.laserLine.visible = open;
    if (open) this.draw(cheats);
  }

  public draw(cheats: CheatState): void {
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#070e1c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);

    ctx.fillStyle = '#e9d5ff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('ЧИТ-ПАНЕЛЬ VR (БЕСПЛАТНО)', 18, 34);

    const startY = 50;
    const rowH = 42;
    ROWS.forEach((row, idx) => {
      const y = startY + idx * rowH;
      const isCheat =
        row.action !== 'respawn' && row.action !== 'close';
      const active = isCheat ? cheats[row.action as keyof CheatState] : false;

      ctx.fillStyle = active
        ? '#2e1065'
        : row.action === 'respawn'
        ? '#06291e'
        : '#111c33';
      ctx.fillRect(14, y, canvas.width - 28, rowH - 6);

      ctx.strokeStyle = active
        ? '#c084fc'
        : row.action === 'respawn'
        ? '#34d399'
        : '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(14, y, canvas.width - 28, rowH - 6);

      ctx.fillStyle = active ? '#ffffff' : '#cbd5e1';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText(row.label, 24, y + 24);

      if (isCheat) {
        ctx.fillStyle = active ? '#34d399' : '#64748b';
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText(active ? 'ВКЛ' : 'ВЫКЛ', canvas.width - 66, y + 24);
      }
    });

    this.texture.needsUpdate = true;
  }

  public tryTriggerClick(rightController: THREE.Group): VRCheatAction | null {
    if (!this.visible) return null;
    rightController.getWorldPosition(_rayOrigin);
    rightController.getWorldQuaternion(_quat);
    _rayDir.set(0, 0, -1).applyQuaternion(_quat).normalize();

    this.raycaster.far = 2.2;
    this.raycaster.set(_rayOrigin, _rayDir);
    const hits = this.raycaster.intersectObject(this.plane, false);
    if (!hits.length || !hits[0].uv) return null;

    const canvasY = (1 - hits[0].uv.y) * 360;
    if (canvasY < 50) return null;
    const idx = Math.floor((canvasY - 50) / 42);
    if (idx < 0 || idx >= ROWS.length) return null;
    return ROWS[idx].action;
  }
}
