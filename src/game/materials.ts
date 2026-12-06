import * as THREE from 'three';

export interface MaterialLibrary {
  floor: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  hazard: THREE.MeshStandardMaterial;
  lab: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  reactorSteel: THREE.MeshStandardMaterial;
  mineRock: THREE.MeshStandardMaterial;
  mineFloor: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  snow: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  spruceDark: THREE.MeshStandardMaterial;
  spruceMid: THREE.MeshStandardMaterial;
  ember: THREE.MeshStandardMaterial;
  safeGlow: THREE.MeshBasicMaterial;
  safeRing: THREE.MeshBasicMaterial;
  emissiveBlue: THREE.MeshBasicMaterial;
  emissiveAmber: THREE.MeshBasicMaterial;
  emissiveEmerald: THREE.MeshBasicMaterial;
  textures: THREE.Texture[];
}

function makeCanvasTex(
  w: number,
  h: number,
  maxAniso: number,
  drawFn: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  isColor = true
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) drawFn(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, maxAniso);
  return t;
}

export function createMaterialLibrary(maxAniso: number): MaterialLibrary {
  const textures: THREE.Texture[] = [];

  const cDiff = makeCanvasTex(256, 256, maxAniso, (g, w, h) => {
    g.fillStyle = '#404b5e';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const v = 46 + Math.random() * 38;
      g.fillStyle = `rgba(${v},${v + 6},${v + 16},0.22)`;
      g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    }
    g.strokeStyle = 'rgba(16,22,34,0.65)';
    g.lineWidth = 3;
    g.strokeRect(2, 2, w - 4, h - 4);
  });
  textures.push(cDiff);

  const fDiff = makeCanvasTex(256, 256, maxAniso, (g, w, h) => {
    g.fillStyle = '#242d3d';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#141924';
    g.lineWidth = 3;
    for (let x = 0; x <= w; x += 64) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h);
      g.stroke();
    }
    for (let y = 0; y <= h; y += 64) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
  });
  textures.push(fDiff);

  const hDiff = makeCanvasTex(128, 128, maxAniso, (g, w, h) => {
    g.fillStyle = '#eab308';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#181c24';
    for (let i = -w; i < w * 2; i += 32) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + 16, 0);
      g.lineTo(i - 16, h);
      g.lineTo(i - 32, h);
      g.closePath();
      g.fill();
    }
  });
  textures.push(hDiff);

  const lDiff = makeCanvasTex(256, 256, maxAniso, (g, w, h) => {
    g.fillStyle = '#4c596b';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2d394b';
    g.lineWidth = 4;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = 'rgba(68, 255, 187, 0.1)';
    g.fillRect(14, 14, w - 28, 12);
  });
  textures.push(lDiff);

  // Gorilla-Tag style stylized faceted mine rock texture
  const rockDiff = makeCanvasTex(256, 256, maxAniso, (g, w, h) => {
    g.fillStyle = '#3a323b';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 42; i++) {
      const rx = Math.random() * w;
      const ry = Math.random() * h;
      const rs = 22 + Math.random() * 44;
      const shade = 38 + Math.floor(Math.random() * 34);
      g.fillStyle = `rgb(${shade + 6},${shade},${shade + 10})`;
      g.beginPath();
      g.moveTo(rx, ry);
      g.lineTo(rx + rs, ry + (Math.random() - 0.5) * 20);
      g.lineTo(rx + rs * 0.6, ry + rs);
      g.closePath();
      g.fill();
    }
    g.strokeStyle = 'rgba(15,12,20,0.45)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, w - 2, h - 2);
  });
  textures.push(rockDiff);

  const mineFloorDiff = makeCanvasTex(256, 256, maxAniso, (g, w, h) => {
    g.fillStyle = '#28232a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 350; i++) {
      const v = 26 + Math.floor(Math.random() * 32);
      g.fillStyle = `rgb(${v + 4},${v},${v + 5})`;
      g.fillRect(Math.random() * w, Math.random() * h, 6, 6);
    }
  });
  textures.push(mineFloorDiff);

  const woodDiff = makeCanvasTex(128, 128, maxAniso, (g, w, h) => {
    g.fillStyle = '#6b472a';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#4a2f1a';
    g.lineWidth = 3;
    for (let y = 8; y < h; y += 16) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y + (Math.random() - 0.5) * 6);
      g.stroke();
    }
  });
  textures.push(woodDiff);

  const snowDiff = makeCanvasTex(256, 256, maxAniso, (g, w, h) => {
    g.fillStyle = '#dbeafe';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const shade = 212 + Math.floor(Math.random() * 43);
      g.fillStyle = `rgba(${shade - 6},${shade},${Math.min(255, shade + 10)},0.45)`;
      g.fillRect(Math.random() * w, Math.random() * h, 5, 5);
    }
    for (let i = 0; i < 120; i++) {
      g.fillStyle = 'rgba(255,255,255,0.65)';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });
  textures.push(snowDiff);

  const barkDiff = makeCanvasTex(128, 128, maxAniso, (g, w, h) => {
    g.fillStyle = '#3d2718';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#24150c';
    g.lineWidth = 4;
    for (let x = 6; x < w; x += 14) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + (Math.random() - 0.5) * 8, h);
      g.stroke();
    }
  });
  textures.push(barkDiff);

  return {
    floor: new THREE.MeshStandardMaterial({ map: fDiff, roughness: 0.72, metalness: 0.22 }),
    concrete: new THREE.MeshStandardMaterial({ map: cDiff, roughness: 0.86, metalness: 0.08 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x52647a, roughness: 0.36, metalness: 0.82 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1c2432, roughness: 0.45, metalness: 0.85 }),
    hazard: new THREE.MeshStandardMaterial({ map: hDiff, roughness: 0.62, metalness: 0.28 }),
    lab: new THREE.MeshStandardMaterial({ map: lDiff, roughness: 0.7, metalness: 0.15 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0x262f3e, roughness: 0.85, metalness: 0.35 }),
    reactorSteel: new THREE.MeshStandardMaterial({ color: 0x2a394e, roughness: 0.32, metalness: 0.86 }),
    mineRock: new THREE.MeshStandardMaterial({ map: rockDiff, roughness: 0.9, metalness: 0.05 }),
    mineFloor: new THREE.MeshStandardMaterial({ map: mineFloorDiff, roughness: 0.92, metalness: 0.04 }),
    wood: new THREE.MeshStandardMaterial({ map: woodDiff, roughness: 0.84, metalness: 0.02 }),
    snow: new THREE.MeshStandardMaterial({ map: snowDiff, roughness: 0.78, metalness: 0.04 }),
    bark: new THREE.MeshStandardMaterial({ map: barkDiff, roughness: 0.92, metalness: 0.02 }),
    spruceDark: new THREE.MeshStandardMaterial({ color: 0x0f3b26, roughness: 0.86, metalness: 0.04, flatShading: true }),
    spruceMid: new THREE.MeshStandardMaterial({ color: 0x175234, roughness: 0.82, metalness: 0.04, flatShading: true }),
    ember: new THREE.MeshStandardMaterial({
      color: 0x2a0c06,
      emissive: 0xff4500,
      emissiveIntensity: 1.4,
      roughness: 0.7,
    }),
    safeGlow: new THREE.MeshBasicMaterial({ color: 0x3eff9e, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }),
    safeRing: new THREE.MeshBasicMaterial({ color: 0x3eff9e, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
    emissiveBlue: new THREE.MeshBasicMaterial({ color: 0x70b8ff }),
    emissiveAmber: new THREE.MeshBasicMaterial({ color: 0xffb347 }),
    emissiveEmerald: new THREE.MeshBasicMaterial({ color: 0x44ffbb }),
    textures,
  };
}
