import * as THREE from 'three';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface RicheeseCarSlot {
  carRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceCarVariant;
  bodyHex: number;
  targetLength: number;
}

export interface RicheeseBikeSlot {
  bikeRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceBikeVariant;
  bodyHex: number;
  leanZ: number;
}

export interface RicheeseFactoryOptions {
  groundY: number;
}

export interface RicheeseFactoryHandle {
  group: THREE.Group;
  carSlots: RicheeseCarSlot[];
  bikeSlots: RicheeseBikeSlot[];
  dispose: () => void;
  signAtlasOverflow: boolean;
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  repeat = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function createPavingBlockTexture(): THREE.CanvasTexture | null {
  const res = makeCanvas(512, 512);
  if (!res) return null;
  const { canvas, ctx } = res;

  ctx.fillStyle = '#aba69c';
  ctx.fillRect(0, 0, 512, 512);

  // Realistic interlocking light-grey Bandung conblock paving
  const blockW = 32;
  const blockH = 16;
  for (let row = 0; row < 512 / blockH; row += 1) {
    const offsetX = (row % 2) * (blockW * 0.5);
    for (let col = -1; col <= 512 / blockW; col += 1) {
      const bx = col * blockW + offsetX;
      const by = row * blockH;
      const shade = 162 + (((row * 29 + col * 43) & 15) - 7) * 2;
      ctx.fillStyle = `rgb(${shade + 3}, ${shade}, ${shade - 5})`;
      ctx.fillRect(bx + 1, by + 1, blockW - 2, blockH - 2);
      ctx.strokeStyle = 'rgba(72, 68, 62, 0.36)';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(bx + 0.5, by + 0.5, blockW - 1, blockH - 1);
    }
  }
  return configureTexture(canvas, 4, 8, true);
}

function createBandungStripedSidewalkTexture(): THREE.CanvasTexture | null {
  const res = makeCanvas(512, 512);
  if (!res) return null;
  const { canvas, ctx } = res;

  // Iconic Bandung Jl. Dipati Ukur / Jl. Raden Patah alternating terracotta-red & light-grey granite stripes
  const stripeW = 64;
  for (let i = 0; i < 8; i += 1) {
    const isRed = i % 2 === 1;
    ctx.fillStyle = isRed ? '#9a7a74' : '#b8b5ae';
    ctx.fillRect(i * stripeW, 0, stripeW, 512);

    // Granite stone tile joints along each stripe
    for (let y = 0; y < 512; y += 64) {
      const delta = (((i * 17 + y * 3) & 7) - 3) * 3;
      ctx.fillStyle = isRed
        ? `rgb(${150 + delta}, ${118 + delta}, ${112 + delta})`
        : `rgb(${182 + delta}, ${179 + delta}, ${172 + delta})`;
      ctx.fillRect(i * stripeW + 2, y + 2, stripeW - 4, 60);
    }
    ctx.strokeStyle = 'rgba(55, 52, 48, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(i * stripeW, 0, stripeW, 512);
  }
  // Subtle yellow tactile paving strip along inner edge
  ctx.fillStyle = '#c2a655';
  ctx.fillRect(0, 0, 512, 22);
  return configureTexture(canvas, 2, 4, true);
}

function createGreyAcpPanelTexture(): THREE.CanvasTexture | null {
  const res = makeCanvas(512, 512);
  if (!res) return null;
  const { canvas, ctx } = res;

  // Matte architectural silver-grey aluminum composite panels (Photos 1–7)
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#858a92');
  grad.addColorStop(0.5, '#787d86');
  grad.addColorStop(1, '#8a8f97');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Crisp architectural panel seam grid
  ctx.strokeStyle = 'rgba(32, 36, 42, 0.72)';
  ctx.lineWidth = 4;
  for (let y = 0; y <= 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (let x = 0; x <= 512; x += 256) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  // Subtle highlight bevel beside each seam
  ctx.strokeStyle = 'rgba(220, 226, 234, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 3; y <= 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  return configureTexture(canvas, 1, 2, true);
}

function drawWoodPlankBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, plankCount: number): void {
  ctx.fillStyle = '#6b482e';
  ctx.fillRect(0, 0, w, h);

  const slatH = h / plankCount;
  for (let idx = 0; idx < plankCount; idx += 1) {
    const y = idx * slatH;
    const tone = ((idx * 37) % 18) - 9;
    ctx.fillStyle = `rgb(${120 + tone}, ${82 + Math.round(tone * 0.7)}, ${53 + Math.round(tone * 0.5)})`;
    ctx.fillRect(0, y + 1.5, w, slatH - 2);

    // Fine wood grain streaks along horizontal plank
    ctx.fillStyle = 'rgba(42, 24, 12, 0.16)';
    for (let g = 0; g < 3; g += 1) {
      const gy = y + 3 + (((idx * 13 + g * 7) % 10) / 10) * Math.max(2, slatH - 5);
      ctx.fillRect(0, gy, w, 1.2);
    }
    // Crisp dark shadow groove between planks
    ctx.fillStyle = '#2d1b0e';
    ctx.fillRect(0, y, w, 2);
    // Warm top bevel highlight
    ctx.fillStyle = 'rgba(228, 188, 146, 0.14)';
    ctx.fillRect(0, y + 2, w, 1.2);
  }
}

function createWoodSlatCladdingTexture(): THREE.CanvasTexture | null {
  const res = makeCanvas(512, 512);
  if (!res) return null;
  drawWoodPlankBackdrop(res.ctx, 512, 512, 20);
  return configureTexture(res.canvas, 2, 1, true);
}

function createDarkCorrugatedMetalTexture(): THREE.CanvasTexture | null {
  const res = makeCanvas(512, 512);
  if (!res) return null;
  const { canvas, ctx } = res;

  // Dark charcoal vertical corrugated metal ribbing (South facade East upper box, Photos 6 & 7)
  ctx.fillStyle = '#23272f';
  ctx.fillRect(0, 0, 512, 512);

  const ribW = 16;
  for (let x = 0; x < 512; x += ribW) {
    const grad = ctx.createLinearGradient(x, 0, x + ribW, 0);
    grad.addColorStop(0, '#16191f');
    grad.addColorStop(0.28, '#383e48');
    grad.addColorStop(0.55, '#2b3038');
    grad.addColorStop(0.85, '#191c22');
    grad.addColorStop(1, '#12151a');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, ribW, 512);
  }
  return configureTexture(canvas, 2, 1, true);
}

function remapUvToTile(geo: THREE.BufferGeometry, tile: SignAtlasTile): void {
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uvAttr) return;
  const du = tile.u1 - tile.u0;
  const dv = tile.v1 - tile.v0;
  for (let i = 0; i < uvAttr.count; i += 1) {
    const u = uvAttr.getX(i);
    const v = uvAttr.getY(i);
    uvAttr.setXY(i, tile.u0 + u * du, tile.v0 + v * dv);
  }
  uvAttr.needsUpdate = true;
}

export function buildRicheeseFactoryBuilding(
  options: RicheeseFactoryOptions
): RicheeseFactoryHandle {
  const SW_Y = options.groundY;
  const group = new THREE.Group();
  group.name = 'DipatiUkurRicheeseFactory';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture | null>(t: T): T => {
    if (t) textures.push(t);
    return t;
  };

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = false
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 0. SHARED MATERIAL PALETTE (19 base materials + 1 SignAtlas = 20 total <= 22)
  // =========================================================================
  const pavingTex = trackTex(createPavingBlockTexture());
  const pavingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(pavingTex ? { map: pavingTex } : {}),
      roughness: 0.9,
    })
  );
  const sidewalkTex = trackTex(createBandungStripedSidewalkTexture());
  const bandungSidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(sidewalkTex ? { map: sidewalkTex } : {}),
      roughness: 0.88,
    })
  );
  const greyAcpTex = trackTex(createGreyAcpPanelTexture());
  const greyAcpMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(greyAcpTex ? { map: greyAcpTex } : {}),
      roughness: 0.42,
      metalness: 0.28,
    })
  );
  const woodSlatTex = trackTex(createWoodSlatCladdingTexture());
  const woodSlatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(woodSlatTex ? { map: woodSlatTex } : {}),
      roughness: 0.72,
      metalness: 0.06,
    })
  );
  const corrugatedTex = trackTex(createDarkCorrugatedMetalTexture());
  const corrugatedDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(corrugatedTex ? { map: corrugatedTex } : {}),
      roughness: 0.48,
      metalness: 0.42,
    })
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.42, metalness: 0.48 })
  );
  const concreteSmoothMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8f949b, roughness: 0.82 })
  );
  const concreteLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc9c4b8, roughness: 0.84 })
  );
  const darkInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x221d1a, roughness: 0.86 })
  );
  const glassCurtainMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.26,
      transparent: true,
      opacity: 0.48,
    })
  );
  const goldYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.3, metalness: 0.5 })
  );
  const chromeSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdce3ec, roughness: 0.2, metalness: 0.84 })
  );
  const warmGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff7ed,
      emissive: 0xfde68a,
      emissiveIntensity: 1.55,
      roughness: 0.24,
    })
  );
  const terracottaMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa8412b, roughness: 0.76 })
  );
  const safetyOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42 })
  );
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x45372b, roughness: 0.94 })
  );
  const foliageMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.84 })
  );
  const greenBinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x16803c, roughness: 0.52 })
  );
  const bluePoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.46, metalness: 0.28 })
  );

  // =========================================================================
  // 0B. SINGLE PACKED 2048x2048 SIGN ATLAS FOR ALL PROCEDURAL SIGNAGE
  // =========================================================================
  const signAtlas = createSignAtlas(2048, 2048);

  // Tile 1: "Richeese™ Factory" wordmark painted over matching wood-plank slats
  const wordmarkTile = signAtlas.addTile(384, 192, (ctx, w, h) => {
    drawWoodPlankBackdrop(ctx, w, h, 11);

    ctx.save();
    ctx.translate(w * 0.46, h * 0.39);
    ctx.rotate(-0.045);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'italic 900 58px Georgia, "Times New Roman", serif';
    ctx.fillStyle = 'rgba(20, 12, 6, 0.82)';
    ctx.fillText('Richeese', 4, 5);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3.2;
    ctx.strokeText('Richeese', 0, 0);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('Richeese', 0, 0);

    // White curved swoosh underline
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-116, 23);
    ctx.quadraticCurveTo(0, 9, 120, 17);
    ctx.stroke();

    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('TM', 132, -19);
    ctx.restore();

    ctx.save();
    ctx.translate(w * 0.65, h * 0.72);
    ctx.rotate(-0.03);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'italic 900 44px Georgia, "Times New Roman", serif';
    ctx.fillStyle = 'rgba(28, 12, 4, 0.78)';
    ctx.fillText('Factory', 3, 4);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.4;
    ctx.strokeText('Factory', 0, 0);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('Factory', 0, 0);
    ctx.restore();
  });

  // Tile 2: Circular yellow-and-white Richeese Chef Mascot medallion
  const chefTile = signAtlas.addTile(192, 192, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = w * 0.49;
    const bg = ctx.createRadialGradient(cx, cy - 8, 14, cx, cy, r);
    bg.addColorStop(0, '#fef08a');
    bg.addColorStop(0.72, '#eab308');
    bg.addColorStop(1, '#a16207');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
    ctx.stroke();

    // White chef uniform shoulders
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.82, 54, 34, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Orange neckerchief
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(cx - 25, h * 0.64);
    ctx.quadraticCurveTo(cx, h * 0.74, cx + 25, h * 0.64);
    ctx.lineTo(cx + 19, h * 0.72);
    ctx.quadraticCurveTo(cx, h * 0.78, cx - 19, h * 0.72);
    ctx.closePath();
    ctx.fill();

    // Smiling chef face
    ctx.fillStyle = '#fcd5b5';
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.49, 29, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Tall puffy white chef toque hat
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 17, h * 0.24, 17, 0, Math.PI * 2);
    ctx.arc(cx, h * 0.2, 21, 0, Math.PI * 2);
    ctx.arc(cx + 17, h * 0.24, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 25, h * 0.26, 50, 18);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(cx - 25, h * 0.3, 50, 10);

    // Glasses & joyful eyes
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx - 10, h * 0.45, 7, 0, Math.PI * 2);
    ctx.arc(cx + 10, h * 0.45, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(cx - 10, h * 0.45, 2.5, 0, Math.PI * 2);
    ctx.arc(cx + 10, h * 0.45, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Open joyful smile
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.arc(cx, h * 0.53, 13, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 10, h * 0.53, 20, 4);

    // Raised OK hand
    ctx.fillStyle = '#fcd5b5';
    ctx.beginPath();
    ctx.arc(cx - 42, h * 0.54, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  // Tile 3: North pier ground-floor black-and-white checkered tile bay + mascot decal window (Photos 1, 2, 5)
  const checkeredBayTile = signAtlas.addTile(192, 192, (ctx, w, h) => {
    // Upper showcase window w/ mascot/ice-cream decal
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h * 0.58);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h * 0.58 - 8);

    // Bright yellow/white mascot & soft-serve decal
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(w * 0.34, h * 0.31, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(w * 0.34, h * 0.24, 15, 0, Math.PI * 2);
    ctx.fill();
    // Waffle cone + swirl
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.moveTo(w * 0.62, h * 0.31);
    ctx.lineTo(w * 0.78, h * 0.31);
    ctx.lineTo(w * 0.7, h * 0.51);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.ellipse(w * 0.7, h * 0.27, 15, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.7, h * 0.2, 11, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lower black-and-white checkered tile wainscot (exact match to Photos 1, 2, 5!)
    const startY = Math.round(h * 0.58);
    const tileSz = 24;
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const isBlack = (r + c) % 2 === 0;
        ctx.fillStyle = isBlack ? '#18181b' : '#f1f5f9';
        ctx.fillRect(c * tileSz, startY + r * tileSz, tileSz - 1, tileSz - 1);
      }
    }
  });

  // Tile 4: Interior counter menu boards (Fire Chicken / Combo Fire / Pink Lava)
  const menuBoardTile = signAtlas.addTile(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, w, h);
    const panels = [
      { x: 8, bg: '#b91c1c', title: 'FIRE CHICKEN' },
      { x: 134, bg: '#d97706', title: 'COMBO FIRE' },
      { x: 260, bg: '#991b1b', title: 'PINK LAVA' },
    ];
    for (const p of panels) {
      ctx.fillStyle = p.bg;
      ctx.fillRect(p.x, 10, 116, h - 20);
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.title, p.x + 58, 32);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(p.x + 14, 44, 88, 60);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(p.x + 58, 74, 20, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Tile 5: Black-and-red "PARKING IN ->" pylon sign (Photos 1 & 2)
  const parkingInTile = signAtlas.addTile(128, 192, (ctx, w, h) => {
    ctx.fillStyle = '#14171c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(18, 16, w - 36, 44);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'italic 900 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Richeese', w * 0.5, 43);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('PARKING', w * 0.5, 92);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillText('IN', w * 0.5, 128);
    // Bold right arrow
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(26, 152, 54, 9);
    ctx.beginPath();
    ctx.moveTo(78, 142);
    ctx.lineTo(104, 156.5);
    ctx.lineTo(78, 171);
    ctx.closePath();
    ctx.fill();
  });

  // Tile 6: Black-and-red "PARKING OUT ->" pylon sign (Photos 5, 6, 7)
  const parkingOutTile = signAtlas.addTile(128, 192, (ctx, w, h) => {
    ctx.fillStyle = '#14171c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(18, 16, w - 36, 44);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'italic 900 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Richeese', w * 0.5, 43);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('PARKING', w * 0.5, 92);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.fillText('OUT', w * 0.5, 128);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(26, 152, 54, 9);
    ctx.beginPath();
    ctx.moveTo(78, 142);
    ctx.lineTo(104, 156.5);
    ctx.lineTo(78, 171);
    ctx.closePath();
    ctx.fill();
  });

  // Tile 7: Vertical "PRIA PUNYA SELERA" blue-pole street banner (Photos 1, 2, 3)
  const priaBannerTile = signAtlas.addTile(128, 192, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.5, '#0f172a');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Red-and-blue chevron accent
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(14, 72);
    ctx.lineTo(w * 0.5, 36);
    ctx.lineTo(w - 14, 72);
    ctx.lineTo(w * 0.5, 134);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('International', w * 0.5, 22);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.fillText('PRIA', w * 0.5, 72);
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillText('PUNYA', w * 0.5, 94);
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.fillText('SELERA', w * 0.5, 114);

    // Health warning strip at bottom
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(8, h - 32, w - 16, 24);
    ctx.fillStyle = '#111827';
    ctx.fillRect(42, h - 28, w - 54, 16);
  });

  // Tile 8: "BATAGOR SASKIA" pushcart signage (Photos 2 & 3)
  const batagorTile = signAtlas.addTile(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#ea580c';
    ctx.font = '900 38px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BATAGOR', w * 0.5, 52);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(36, 68, w - 72, 42);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 68, w - 72, 42);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.fillText('SASKIA', w * 0.5, 99);
  });

  // Tile 9: Counterweighted boom barrier black-and-yellow/white hazard stripes (Photos 5 & 6)
  const boomStripeTile = signAtlas.addTile(384, 48, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    const bandW = 48;
    for (let i = 0; i < w / bandW; i += 1) {
      if (i % 2 === 0) {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(i * bandW, 0, bandW, h);
        // Yellow reflective stripe inside dark band
        ctx.fillStyle = '#facc15';
        ctx.fillRect(i * bandW + 10, 8, bandW - 20, h - 16);
      }
    }
  });

  signAtlas.finalize();

  const addAtlasSign = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    tile: SignAtlasTile,
    x: number,
    y: number,
    z: number,
    rotY = 0
  ): THREE.Mesh => {
    const mesh = signAtlas.createSignMesh(w, h, tile, trackGeo);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 1. CONBLOCK FORECOURT, CORNER BANDUNG SIDEWALK & PERIMETER WALLS
  //    Main forecourt: x = -29.8..-19.2, local z = -141.0..-121.0 (world z = -145.2..-125.2)
  //    South driveway: x = -19.2..-11.4, local z = -123.6..-121.0 (world z = -127.8..-125.2)
  // =========================================================================
  addBox(group, 10.6, 0.12, 20.0, -24.5, SW_Y - 0.06, -131.0, pavingMat);
  addBox(group, 7.8, 0.12, 2.6, -15.3, SW_Y - 0.06, -122.3, pavingMat);

  // Bandung red/grey striped corner sidewalk overlay wrapping West curb & SW corner (Photos 1–6)
  addBox(group, 2.5, 0.04, 15.2, -28.85, SW_Y + 0.015, -128.6, bandungSidewalkMat);
  addBox(group, 10.3, 0.04, 1.45, -22.45, SW_Y + 0.015, -121.15, bandungSidewalkMat);

  // North boundary wall (leaves front sidewalk edge -29.8..-26.5 completely open)
  addBox(group, 15.1, 2.35, 0.24, -18.95, SW_Y + 1.175, -140.95, concreteSmoothMat, true);
  // Subtle low South curb bordering Jl. Raden Patah North sidewalk
  addBox(group, 18.4, 0.14, 0.22, -20.6, SW_Y + 0.07, -121.02, concreteSmoothMat);

  // Smooth grey concrete East boundary wall enclosing South driveway (Photos 5, 6, 7)
  addBox(group, 0.26, 2.65, 2.75, -11.53, SW_Y + 1.325, -122.32, concreteSmoothMat, true);

  // =========================================================================
  // 2. 2-STORY STRUCTURAL SHELL & ROOF PARAPET (x = -19.65..-11.4, local z = -140.6..-123.6)
  // =========================================================================
  // Deep rear building core pulled back behind West/South recessed interiors (x = -14.5..-11.4, z = -140.6..-125.75)
  addBox(group, 3.1, 8.45, 14.85, -12.95, SW_Y + 4.225, -133.175, darkInteriorMat, true);
  // North exterior closure wall bridging ACP pier (x = -17.0) to rear core (x = -14.5)
  addBox(group, 2.5, 8.45, 0.2, -15.75, SW_Y + 4.225, -140.5, greyAcpMat, true);
  // Dark roof slab & parapet coping
  addBox(group, 8.35, 0.56, 17.2, -15.525, SW_Y + 8.27, -132.1, darkSteelMat, true);
  // L2 concrete floor slab spanning full building width
  addBox(group, 8.1, 0.34, 16.8, -15.45, SW_Y + 4.02, -132.1, darkSteelMat);
  // Rooftop HVAC/exhaust housings visible above parapet (Photos 6 & 7)
  for (const hx of [-15.8, -14.6, -12.8]) {
    addBox(group, 0.72, 0.42, 0.65, hx, SW_Y + 8.72, -125.2, concreteSmoothMat);
  }

  // =========================================================================
  // 3. WEST FACADE — NORTH GREY ACP PIER, CHEF MEDALLION, ENTRANCE & L2 BALCONY
  // =========================================================================
  // 3A. North Grey Paneled ACP Pier (local z = -140.6..-137.4, x = -19.65..-17.0)
  addBox(group, 2.65, 8.45, 3.2, -18.325, SW_Y + 4.225, -139.0, greyAcpMat, true);

  // Smooth 48-segment 3D Circular Yellow-and-White Richeese Chef Mascot Medallion Lightbox
  const chefGroup = new THREE.Group();
  chefGroup.position.set(-19.72, SW_Y + 6.12, -139.0);
  const chefDrum = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.22, 1.22, 0.16, 48)),
    goldYellowMat
  );
  chefDrum.rotation.z = Math.PI / 2;
  const chefBezel = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.22, 0.085, 14, 48)),
    goldYellowMat
  );
  chefBezel.rotation.y = Math.PI / 2;
  chefBezel.position.x = -0.05;
  // Circular disc mapped directly onto SignAtlas frontMat (zero extra materials!)
  const chefDiscGeo = trackGeo(new THREE.CircleGeometry(1.16, 48));
  remapUvToTile(chefDiscGeo, chefTile);
  const atlasRefMesh = signAtlas.createSignMesh(0.01, 0.01, chefTile);
  const atlasFrontMat = atlasRefMesh.material as THREE.Material;
  atlasRefMesh.geometry.dispose();
  const chefDisc = new THREE.Mesh(chefDiscGeo, atlasFrontMat);
  chefDisc.rotation.y = -Math.PI / 2;
  chefDisc.position.x = -0.095;
  chefGroup.add(chefDrum, chefBezel, chefDisc);
  group.add(chefGroup);

  // Ground-floor black-and-white checkered tiled window bay w/ mascot decal (Photos 1, 2, 5)
  addBox(group, 0.12, 2.75, 2.52, -19.65, SW_Y + 1.48, -139.0, darkSteelMat);
  addAtlasSign(group, 2.38, 2.6, checkeredBayTile, -19.73, SW_Y + 1.48, -139.0, -Math.PI / 2);
  // Wall-mounted white utility meter box on NW edge (Photo 5)
  addBox(group, 0.24, 0.56, 0.36, -19.75, SW_Y + 1.38, -140.42, concreteLightMat);

  // 3B. Center Recessed Main Entrance Porch + 3 Wide Concrete Steps (local z = -137.4..-132.0)
  for (let step = 0; step < 3; step += 1) {
    addBox(
      group,
      0.38,
      0.12,
      5.36,
      -19.85 + step * 0.34,
      SW_Y + 0.06 + step * 0.12,
      -134.7,
      concreteLightMat
    );
  }
  addBox(group, 2.0, 0.36, 5.36, -17.95, SW_Y + 0.18, -134.7, concreteLightMat);

  // Recessed glass main entrance double doors (x = -17.15)
  addBox(group, 0.08, 3.38, 5.3, -17.15, SW_Y + 2.05, -134.7, glassCurtainMat);
  for (const mz of [-137.3, -136.0, -134.7, -133.4, -132.1]) {
    addBox(group, 0.1, 3.4, 0.08, -17.16, SW_Y + 2.05, mz, darkSteelMat);
  }
  addBox(group, 0.1, 0.1, 5.36, -17.16, SW_Y + 3.74, -134.7, darkSteelMat);
  // Chrome double-door pull handles
  for (const hz of [-134.86, -134.54]) {
    const handle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 12)), chromeSteelMat);
    handle.position.set(-17.24, SW_Y + 1.48, hz);
    group.add(handle);
  }
  // Glowing red/yellow Richeese counter menu boards visible through main entrance glass
  addAtlasSign(group, 4.2, 1.12, menuBoardTile, -15.4, SW_Y + 2.58, -134.7, -Math.PI / 2);
  // Porch ceiling downlights, stainless trash bin & cafe table
  for (const lz of [-136.1, -134.7, -133.3]) {
    const dl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 14)), warmGlowMat);
    dl.position.set(-18.35, SW_Y + 3.84, lz);
    group.add(dl);
  }
  const binMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.16, 0.72, 16)), chromeSteelMat);
  binMesh.position.set(-17.6, SW_Y + 0.72, -132.65);
  group.add(binMesh);
  addBox(group, 0.72, 0.05, 0.72, -18.35, SW_Y + 1.08, -136.45, barkMat);
  addBox(group, 0.06, 0.7, 0.06, -18.35, SW_Y + 0.71, -136.45, darkSteelMat);

  // 3C. Center Recessed Open-Air 2nd-Floor Balcony (local z = -137.4..-132.0, y = 4.12..7.95m)
  addBox(group, 2.3, 0.22, 5.36, -18.1, SW_Y + 4.12, -134.7, concreteLightMat);
  // Dark horizontal steel balcony railing (top, mid, bottom bars + stanchions — Photos 1 & 2)
  for (const ry of [5.22, 4.82, 4.42]) {
    addBox(group, 0.045, 0.045, 5.32, -19.15, SW_Y + ry, -134.7, darkSteelMat);
  }
  for (const rz of [-137.2, -135.95, -134.7, -133.45, -132.2]) {
    addBox(group, 0.05, 1.05, 0.05, -19.15, SW_Y + 4.74, rz, darkSteelMat);
  }
  // L2 balcony interior depth: tables, chairs & warm recessed downlights
  for (const tz of [-136.0, -133.4]) {
    addBox(group, 0.78, 0.05, 0.78, -18.15, SW_Y + 4.96, tz, barkMat);
    addBox(group, 0.06, 0.72, 0.06, -18.15, SW_Y + 4.58, tz, darkSteelMat);
    for (const side of [-1, 1] as const) {
      addBox(group, 0.36, 0.44, 0.36, -18.15, SW_Y + 4.45, tz + side * 0.56, darkSteelMat);
    }
    const l2Lamp = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 14)), warmGlowMat);
    l2Lamp.position.set(-18.15, SW_Y + 7.62, tz);
    group.add(l2Lamp);
  }
  // Upper grey ACP fascia header spanning over West L2 balcony
  addBox(group, 2.65, 0.82, 5.42, -18.325, SW_Y + 8.05, -134.7, greyAcpMat, true);

  // 3D. Heavy Middle Grey Paneled ACP Structural Pier (local z = -132.0..-130.0)
  addBox(group, 2.65, 8.45, 2.0, -18.325, SW_Y + 4.225, -131.0, greyAcpMat, true);

  // =========================================================================
  // 4. SW CORNER WARM WOOD-PLANK CLADDING BOX + WRAPAROUND CORNER DINING GLASS
  //    Wraps cleanly from West facade (local z = -130.0..-123.6) onto South facade (x = -19.65..-16.75)!
  // =========================================================================
  // Upper warm horizontal teak/walnut wood-plank box (y = SW_Y + 4.10..8.00m)
  addBox(group, 2.95, 3.9, 6.42, -18.18, SW_Y + 6.05, -126.8, woodSlatMat, true);
  // Thin matte-black soffit canopy wrapping cleanly around SW corner (y = SW_Y + 3.84..4.10m)
  addBox(group, 3.12, 0.26, 6.56, -18.16, SW_Y + 3.97, -126.8, darkSteelMat, true);
  // Warm soffit downlights tucked underneath West & South corner overhang
  for (const lz of [-129.0, -127.5, -126.0, -124.5]) {
    const dl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.035, 14)), warmGlowMat);
    dl.position.set(-19.18, SW_Y + 3.82, lz);
    group.add(dl);
  }
  for (const lx of [-18.4, -17.3]) {
    const dl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.035, 14)), warmGlowMat);
    dl.position.set(lx, SW_Y + 3.82, -124.05);
    group.add(dl);
  }

  // Prominent "Richeese™ Factory" wordmark on West wood-plank cladding (Photos 1–4)
  addAtlasSign(group, 5.75, 2.35, wordmarkTile, -19.68, SW_Y + 6.14, -126.8, -Math.PI / 2);

  // Ground-floor warm hollow interior dining room visible behind wraparound corner glass
  addBox(group, 2.6, 0.14, 5.4, -15.85, SW_Y + 0.07, -127.15, concreteLightMat);
  addBox(group, 0.16, 3.78, 5.4, -14.58, SW_Y + 1.89, -127.15, concreteLightMat);
  addBox(group, 0.08, 1.45, 3.8, -14.72, SW_Y + 2.15, -127.15, terracottaMat);
  for (const tz of [-128.4, -126.9, -125.4]) {
    addBox(group, 0.78, 0.05, 0.78, -16.15, SW_Y + 0.78, tz, barkMat);
    addBox(group, 0.06, 0.74, 0.06, -16.15, SW_Y + 0.38, tz, darkSteelMat);
    const pendant = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.16, 0.2, 14)), darkSteelMat);
    pendant.position.set(-16.15, SW_Y + 2.95, tz);
    const pGlow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 10, 8)), warmGlowMat);
    pGlow.position.set(-16.15, SW_Y + 2.83, tz);
    group.add(pendant, pGlow);
  }

  // Wraparound floor-to-ceiling corner dining glass (West face at x = -17.15 + South face at z = -124.45)
  addBox(group, 0.08, 3.55, 5.45, -17.15, SW_Y + 2.02, -127.18, glassCurtainMat);
  for (const mz of [-129.85, -128.5, -127.18, -125.85, -124.48]) {
    addBox(group, 0.1, 3.58, 0.075, -17.16, SW_Y + 2.02, mz, darkSteelMat);
  }
  addBox(group, 2.2, 3.55, 0.08, -16.05, SW_Y + 2.02, -124.45, glassCurtainMat);
  for (const mx of [-17.15, -16.05, -14.95]) {
    addBox(group, 0.075, 3.58, 0.1, mx, SW_Y + 2.02, -124.46, darkSteelMat);
  }

  // Slanted black steel columns framing the wraparound corner veranda (Photos 3, 4, 5!)
  // Base positions match labLayout.ts colliders (-19.25, local z = -128.4, -125.6, -123.85)
  const slantedCols: Array<{ x: number; z: number; tiltX: number; tiltZ: number }> = [
    { x: -19.25, z: -128.4, tiltX: 0.065, tiltZ: 0.03 },
    { x: -19.25, z: -125.6, tiltX: -0.055, tiltZ: 0.04 },
    { x: -19.25, z: -123.85, tiltX: -0.06, tiltZ: -0.045 },
    { x: -17.85, z: -123.85, tiltX: 0.035, tiltZ: 0.065 },
  ];
  for (const sc of slantedCols) {
    const col = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 3.9, 0.14)), darkSteelMat);
    col.position.set(sc.x, SW_Y + 1.93, sc.z);
    col.rotation.set(sc.tiltX, 0, sc.tiltZ);
    col.castShadow = true;
    col.receiveShadow = true;
    group.add(col);
  }

  // Low raised concrete waiting bench + low green border shrubs along corner glass base (Photos 4 & 5)
  addBox(group, 0.78, 0.36, 5.2, -17.56, SW_Y + 0.18, -127.2, concreteLightMat, true);
  addBox(group, 1.95, 0.28, 0.35, -16.1, SW_Y + 0.14, -124.22, foliageMat);

  // =========================================================================
  // 5. SOUTH FACADE (JL. RADEN PATAH, facing +Z at local z = -123.6, Photos 5–7!)
  //    - West corner: wood-plank wrap (above)
  //    - Center (x = -16.75..-13.65): Grey ACP piers + 2nd recessed open-air upper balcony + glass side entrance
  //    - East (x = -13.65..-11.4): Dark-charcoal vertical corrugated metal upper box w/ recessed square dark-glass window over service alcove
  // =========================================================================
  // 5A. South Center Grey ACP Piers & Header
  addBox(group, 0.65, 8.45, 2.2, -16.42, SW_Y + 4.225, -124.7, greyAcpMat, true);
  addBox(group, 0.85, 8.45, 2.2, -14.08, SW_Y + 4.225, -124.7, greyAcpMat, true);
  addBox(group, 3.1, 0.85, 2.2, -15.2, SW_Y + 8.03, -124.7, greyAcpMat, true);

  // South 2nd Recessed Open-Air Upper Dining Balcony (x = -16.1..-14.5, y = 4.05..7.62m)
  addBox(group, 1.7, 0.24, 2.1, -15.3, SW_Y + 4.05, -124.7, concreteLightMat);
  // Interior back wall behind South L2 balcony & ground entrance vestibule (z = -125.7)
  addBox(group, 1.9, 7.8, 0.14, -15.3, SW_Y + 3.9, -125.7, darkInteriorMat);
  // Dark steel horizontal railing (Photos 6 & 7)
  for (const ry of [5.15, 4.75, 4.38]) {
    addBox(group, 1.72, 0.04, 0.04, -15.3, SW_Y + ry, -123.72, darkSteelMat);
  }
  for (const rx of [-16.05, -15.3, -14.55]) {
    addBox(group, 0.05, 1.02, 0.05, rx, SW_Y + 4.68, -123.72, darkSteelMat);
  }
  // 2 Warm pendant lights + upper balcony dining table visible from Jl. Raden Patah (Photos 6 & 7)
  for (const px of [-15.65, -14.95]) {
    addBox(group, 0.025, 0.95, 0.025, px, SW_Y + 7.12, -124.3, darkSteelMat);
    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.085, 10, 8)), warmGlowMat);
    bulb.position.set(px, SW_Y + 6.62, -124.3);
    group.add(bulb);
  }
  addBox(group, 0.72, 0.05, 0.62, -15.3, SW_Y + 4.85, -124.5, barkMat);

  // South Ground-Floor Glass Side Entrance below balcony (x = -16.1..-14.5)
  addBox(group, 1.72, 3.5, 0.08, -15.3, SW_Y + 1.82, -124.25, glassCurtainMat);
  for (const mx of [-16.08, -15.3, -14.52]) {
    addBox(group, 0.08, 3.55, 0.1, mx, SW_Y + 1.82, -124.24, darkSteelMat);
  }
  addBox(group, 1.75, 0.12, 0.12, -15.3, SW_Y + 3.58, -124.24, darkSteelMat);
  const southHandle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 10)), chromeSteelMat);
  southHandle.position.set(-15.14, SW_Y + 1.38, -124.16);
  group.add(southHandle);

  // 5B. South East Dramatic Dark-Charcoal Vertical Corrugated Metal Upper Box (x = -13.65..-11.4, Photos 6 & 7!)
  addBox(group, 2.28, 4.48, 2.35, -12.52, SW_Y + 6.22, -124.72, corrugatedDarkMat, true);
  // Thick protruding matte-black surround framing the recessed square dark-glass window
  addBox(group, 1.62, 0.12, 0.24, -12.52, SW_Y + 7.42, -123.56, darkSteelMat);
  addBox(group, 1.62, 0.12, 0.24, -12.52, SW_Y + 5.22, -123.56, darkSteelMat);
  addBox(group, 0.12, 2.28, 0.24, -13.27, SW_Y + 6.32, -123.56, darkSteelMat);
  addBox(group, 0.12, 2.28, 0.24, -11.77, SW_Y + 6.32, -123.56, darkSteelMat);
  // Recessed dark-glass window + dark backing + inner mullion sitting cleanly in front of corrugated face (-123.545) inside rim (-123.44)
  addBox(group, 1.44, 2.08, 0.02, -12.52, SW_Y + 6.32, -123.53, darkInteriorMat);
  addBox(group, 1.44, 2.08, 0.03, -12.52, SW_Y + 6.32, -123.5, glassCurtainMat);
  addBox(group, 0.06, 2.08, 0.04, -12.52, SW_Y + 6.32, -123.48, darkSteelMat);

  // Ground-floor service entrance alcove below corrugated box (Photos 6 & 7)
  addBox(group, 2.22, 3.92, 0.14, -12.52, SW_Y + 1.96, -125.55, concreteLightMat);
  addBox(group, 0.92, 2.15, 0.1, -12.65, SW_Y + 1.08, -125.45, darkSteelMat);
  addBox(group, 0.85, 0.72, 0.52, -11.88, SW_Y + 0.36, -124.65, barkMat);

  // =========================================================================
  // 5C. EAST BOUNDARY DUMPSTER, "PARKING OUT ->" & NEIGHBORING BANDUNG HOUSE ROOF (Photos 5–7)
  // =========================================================================
  // Green wheeled dumpster bin with yellow lid
  addBox(group, 0.95, 0.88, 0.72, -12.25, SW_Y + 0.56, -122.45, greenBinMat, true);
  addBox(group, 1.02, 0.12, 0.78, -12.25, SW_Y + 1.04, -122.45, goldYellowMat);
  for (const [wx, wz] of [
    [-12.58, -122.72],
    [-11.92, -122.72],
    [-12.58, -122.18],
    [-11.92, -122.18],
  ] as const) {
    const wh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12)), darkSteelMat);
    wh.rotation.x = Math.PI / 2;
    wh.position.set(wx, SW_Y + 0.11, wz);
    group.add(wh);
  }

  // Black-and-red "PARKING OUT ->" upright pylon sign at South-East exit (Photos 5, 6, 7)
  addBox(group, 0.52, 1.18, 0.14, -12.75, SW_Y + 0.59, -121.38, darkSteelMat, true);
  addAtlasSign(group, 0.48, 1.1, parkingOutTile, -12.75, SW_Y + 0.6, -121.3, 0);
  addAtlasSign(group, 0.48, 1.1, parkingOutTile, -12.75, SW_Y + 0.6, -121.46, Math.PI);

  // Neighboring Bandung house pitched terracotta clay roof peeking above East rear wall (Photo 7!)
  const neighborGroup = new THREE.Group();
  neighborGroup.name = 'NeighborBandungHouseRoof';
  neighborGroup.position.set(-10.85, SW_Y, -125.4);
  addBox(neighborGroup, 1.2, 2.2, 3.6, 0.15, 4.1, 0, concreteLightMat);
  // Dark wood multi-pane house window on South gable
  addBox(neighborGroup, 0.92, 0.78, 0.08, 0.1, 4.15, 1.82, barkMat);
  addBox(neighborGroup, 0.82, 0.68, 0.09, 0.1, 4.15, 1.83, glassCurtainMat);
  // Pitched terracotta clay roof (angled prism)
  const roofGeo = trackGeo(new THREE.ConeGeometry(2.85, 1.85, 4));
  const roofMesh = new THREE.Mesh(roofGeo, terracottaMat);
  roofMesh.position.set(0.15, 6.08, 0);
  roofMesh.rotation.y = Math.PI / 4;
  roofMesh.scale.set(0.75, 1, 1.05);
  neighborGroup.add(roofMesh);
  group.add(neighborGroup);

  // =========================================================================
  // 6. FORECOURT STREETSCAPE: PARKING IN, BOOM BARRIER, BOLLARDS, HYDRANT,
  //    BILLBOARD PIER, PRIA PUNYA SELERA BANNER, BATAGOR SASKIA CART & ANGSANA TREES
  // =========================================================================
  // 6A. Black-and-red "PARKING IN ->" upright sign stand on West forecourt (matches labLayout collider!)
  addBox(group, 0.14, 1.18, 0.48, -28.65, SW_Y + 0.59, -137.45, darkSteelMat, true);
  addAtlasSign(group, 0.44, 1.1, parkingInTile, -28.73, SW_Y + 0.6, -137.45, -Math.PI / 2);
  addAtlasSign(group, 0.44, 1.1, parkingInTile, -28.57, SW_Y + 0.6, -137.45, Math.PI / 2);

  // 6B. Slanted black-and-yellow striped counterweighted boom barrier gate on Jl. Raden Patah corner (Photos 5 & 6)
  const boomGroup = new THREE.Group();
  boomGroup.name = 'RadenPatahBoomBarrier';
  boomGroup.position.set(-20.45, SW_Y, -120.92);
  // Twin vertical steel pivot posts
  addBox(boomGroup, 0.09, 1.18, 0.09, -0.14, 0.59, 0, darkSteelMat, true);
  addBox(boomGroup, 0.09, 1.18, 0.09, 0.14, 0.59, 0, darkSteelMat, true);
  // Tilted boom arm (raised at ~42 deg like Photos 5 & 6!) + counterweight box
  const armPivot = new THREE.Group();
  armPivot.position.set(0, 0.92, 0);
  armPivot.rotation.z = 0.74;
  addBox(armPivot, 4.1, 0.11, 0.09, 1.55, 0, 0, darkSteelMat, true);
  addAtlasSign(armPivot, 3.8, 0.11, boomStripeTile, 1.65, 0, 0.052, 0);
  addAtlasSign(armPivot, 3.8, 0.11, boomStripeTile, 1.65, 0, -0.052, Math.PI);
  // Heavy counterweight concrete/steel box on tail end
  addBox(armPivot, 0.68, 0.42, 0.46, -0.68, -0.04, 0, concreteSmoothMat, true);
  boomGroup.add(armPivot);
  // Small wooden street table/bench beside boom barrier (Photos 5 & 6)
  addBox(boomGroup, 1.45, 0.07, 0.62, -1.55, 0.58, -0.15, barkMat, true);
  for (const [lx, lz] of [
    [-2.15, -0.38],
    [-0.95, -0.38],
    [-2.15, 0.08],
    [-0.95, 0.08],
  ] as const) {
    addBox(boomGroup, 0.06, 0.56, 0.06, lx, 0.28, lz, barkMat);
  }
  group.add(boomGroup);

  // 6C. Smooth grey granite sphere bollards (paired on West curb + corner + boom barrier, Photos 1, 2, 3, 6)
  const sphereGeo = trackGeo(new THREE.SphereGeometry(0.31, 20, 14));
  const bollardCoords: Array<[number, number]> = [
    [-29.9, -135.75],
    [-29.9, -134.95],
    [-29.45, -126.95],
    [-22.55, -120.82],
  ];
  for (const [bx, bz] of bollardCoords) {
    const sph = new THREE.Mesh(sphereGeo, concreteSmoothMat);
    sph.position.set(bx, SW_Y + 0.29, bz);
    sph.castShadow = true;
    sph.receiveShadow = true;
    group.add(sph);
  }

  // 6D. Yellow fire hydrant at SW corner sidewalk (Photos 3 & 4)
  const hydrantGroup = new THREE.Group();
  hydrantGroup.position.set(-28.45, SW_Y, -124.75);
  const hydBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.62, 14)), goldYellowMat);
  hydBody.position.y = 0.31;
  const hydCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.115, 12, 8)), goldYellowMat);
  hydCap.position.y = 0.62;
  const hydNoz = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.32, 10)), goldYellowMat);
  hydNoz.rotation.z = Math.PI / 2;
  hydNoz.position.y = 0.44;
  hydrantGroup.add(hydBody, hydCap, hydNoz);
  group.add(hydrantGroup);

  // 6E. Tall grey concrete billboard pier (Photos 2 & 3)
  addBox(group, 1.05, 7.2, 1.32, -28.95, SW_Y + 3.6, -126.0, concreteSmoothMat, true);
  addBox(group, 1.18, 0.28, 1.48, -28.95, SW_Y + 7.25, -126.0, concreteSmoothMat);

  // 6F. Blue pole with "PRIA PUNYA SELERA" vertical banner (Photos 1, 2, 3)
  const poleMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.085, 6.4, 12)), bluePoleMat);
  poleMesh.position.set(-29.35, SW_Y + 3.2, -127.65);
  poleMesh.castShadow = true;
  group.add(poleMesh);
  addBox(group, 0.08, 2.05, 1.08, -29.35, SW_Y + 4.95, -127.65, darkSteelMat);
  addAtlasSign(group, 1.02, 1.96, priaBannerTile, -29.4, SW_Y + 4.95, -127.65, -Math.PI / 2);
  addAtlasSign(group, 1.02, 1.96, priaBannerTile, -29.3, SW_Y + 4.95, -127.65, Math.PI / 2);

  // 6G. "BATAGOR SASKIA" silver/glass street pushcart w/ green LPG canister & upright wheels (Photos 2 & 3)
  const cartGroup = new THREE.Group();
  cartGroup.name = 'BatagorSaskiaPushcart';
  cartGroup.position.set(-29.55, SW_Y, -123.65);
  cartGroup.rotation.y = 0.24;
  // Brushed silver lower metal cabinet
  addBox(cartGroup, 1.48, 0.78, 0.72, 0, 0.68, 0, chromeSteelMat, true);
  // Upper glass display vitrine + slim steel corner posts
  addBox(cartGroup, 1.42, 0.72, 0.66, 0, 1.43, 0, glassCurtainMat);
  for (const [px, pz] of [
    [-0.71, -0.33],
    [0.71, -0.33],
    [-0.71, 0.33],
    [0.71, 0.33],
  ] as const) {
    addBox(cartGroup, 0.04, 0.76, 0.04, px, 1.43, pz, chromeSteelMat);
  }
  // Slanted metal pushcart roof canopy
  const cartRoof = addBox(cartGroup, 1.66, 0.05, 0.88, 0, 1.84, 0, chromeSteelMat, true);
  cartRoof.rotation.x = 0.06;
  // Front & back "BATAGOR SASKIA" signs
  addAtlasSign(cartGroup, 1.24, 0.62, batagorTile, 0, 0.7, 0.37, 0);
  addAtlasSign(cartGroup, 1.24, 0.62, batagorTile, 0, 0.7, -0.37, Math.PI);
  // Green 3kg LPG canister resting on side rack
  const lpgBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.3, 14)), greenBinMat);
  lpgBody.position.set(-0.92, 0.42, 0.04);
  const lpgCollar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.09, 0.08, 12)), greenBinMat);
  lpgCollar.position.set(-0.92, 0.6, 0.04);
  cartGroup.add(lpgBody, lpgCollar);
  // Upright spoked wheels (rotation.x = Math.PI / 2 aligns axle along Z so wheel stands upright!)
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 20));
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 16));
  for (const wz of [-0.41, 0.41]) {
    const tire = new THREE.Mesh(wheelGeo, darkSteelMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(0.34, 0.28, wz);
    const hub = new THREE.Mesh(hubGeo, chromeSteelMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(0.34, 0.28, wz);
    cartGroup.add(tire, hub);
  }
  // Rear support legs
  for (const lz of [-0.28, 0.28]) {
    addBox(cartGroup, 0.05, 0.32, 0.05, -0.62, 0.16, lz, darkSteelMat);
  }
  group.add(cartGroup);

  // 6H. 2 Massive Staghorn-Fern Angsana Shade Trees in Raised Curbed Lili-Paris Beds (Photos 1, 2, 4, 5, 6)
  const addAngsanaTree = (tx: number, tz: number, bedW: number, bedD: number, height: number, withStaghorn: boolean) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, SW_Y, tz);
    // Raised curbed planter bed + dense lili-paris foliage groundcover
    addBox(tGroup, bedW, 0.22, bedD, 0, 0.11, 0, concreteSmoothMat);
    addBox(tGroup, bedW - 0.18, 0.18, bedD - 0.18, 0, 0.24, 0, foliageMat);
    // Furrowed Angsana main trunk + Y-fork branches
    const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.42, height * 0.62, 12)), barkMat);
    trunk.position.y = height * 0.31;
    trunk.castShadow = true;
    tGroup.add(trunk);

    for (const [bx, bz, rotZ, rotX] of [
      [-0.55, -0.3, 0.36, -0.18],
      [0.58, 0.25, -0.34, 0.2],
      [0.12, -0.5, -0.12, -0.35],
    ] as const) {
      const br = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.2, 2.8, 8)), barkMat);
      br.position.set(bx, height * 0.62, bz);
      br.rotation.set(rotX, 0, rotZ);
      tGroup.add(br);
    }

    // Epiphytic staghorn-fern (tanduk rusa) fronds clinging to trunk (Photos 1 & 2!)
    if (withStaghorn) {
      const fernNest = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 10, 8)), barkMat);
      fernNest.position.set(-0.34, 2.65, 0.18);
      tGroup.add(fernNest);
      for (const ang of [-0.55, -0.15, 0.25, 0.65]) {
        const frond = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.85, 0.04)), foliageMat);
        frond.position.set(-0.46 + Math.sin(ang) * 0.16, 2.35, 0.22 + Math.cos(ang) * 0.18);
        frond.rotation.set(0.45, ang, 0.32);
        tGroup.add(frond);
      }
    }

    // Lush spreading tropical canopy puffs high overhead (keeps building signs unobstructed!)
    const crownClusters: Array<[number, number, number, number]> = [
      [0, height * 0.86, 0, 2.15],
      [-1.35, height * 0.78, -0.75, 1.55],
      [1.35, height * 0.8, 0.65, 1.6],
      [0.35, height * 0.92, -1.15, 1.45],
      [-0.65, height * 0.84, 1.2, 1.4],
    ];
    for (const [cx, cy, cz, cr] of crownClusters) {
      const puff = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(cr, 1)), foliageMat);
      puff.position.set(cx, cy, cz);
      puff.scale.set(1.12, 0.72, 1.08);
      tGroup.add(puff);
    }
    group.add(tGroup);
  };

  addAngsanaTree(-29.2, -138.85, 1.55, 2.1, 8.8, true);
  addAngsanaTree(-28.45, -129.1, 1.6, 2.95, 9.2, true);
  addAngsanaTree(-15.75, -120.75, 1.35, 1.25, 8.4, false);

  // 6I. Bright orange safety traffic cones with white reflective collars (Photos 1–7)
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.13, 0.66, 14));
  const coneBandGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.082, 0.12, 14));
  const coneCoords: Array<[number, number]> = [
    [-21.2, -132.25],
    [-25.15, -123.25],
    [-24.55, -123.1],
    [-12.25, -121.32],
    [-11.88, -121.42],
  ];
  for (const [cx, cz] of coneCoords) {
    addBox(group, 0.32, 0.04, 0.32, cx, SW_Y + 0.02, cz, safetyOrangeMat);
    const body = new THREE.Mesh(coneGeo, safetyOrangeMat);
    body.position.set(cx, SW_Y + 0.37, cz);
    const band = new THREE.Mesh(coneBandGeo, concreteLightMat);
    band.position.set(cx, SW_Y + 0.45, cz);
    group.add(body, band);
  }

  // =========================================================================
  // 7. REALISTIC GLB VEHICLE SLOTS (ZERO EXTRA FALLBACK MATERIALS!)
  // =========================================================================
  const carSlots: RicheeseCarSlot[] = [];
  const carSpecs: Array<{
    x: number;
    z: number;
    rotY: number;
    variant: OpenSourceCarVariant;
    bodyHex: number;
    targetLength: number;
    fbMat: THREE.Material;
  }> = [
    { x: -24.4, z: -139.2, rotY: Math.PI / 2 - 0.04, variant: 'MPV', bodyHex: 0xf1f5f9, targetLength: 4.35, fbMat: concreteLightMat },
    { x: -24.5, z: -136.4, rotY: Math.PI / 2 + 0.03, variant: 'HATCHBACK', bodyHex: 0xb91c1c, targetLength: 3.95, fbMat: terracottaMat },
    { x: -24.3, z: -133.5, rotY: Math.PI / 2 - 0.05, variant: 'VAN', bodyHex: 0x26292e, targetLength: 4.4, fbMat: darkSteelMat },
  ];
  for (const cs of carSpecs) {
    const carRoot = new THREE.Group();
    carRoot.position.set(cs.x, SW_Y + 0.02, cs.z);
    carRoot.rotation.y = cs.rotY;
    const fallbackGroup = new THREE.Group();
    addBox(fallbackGroup, 1.72, 0.62, cs.targetLength * 0.9, 0, 0.56, 0, cs.fbMat);
    addBox(fallbackGroup, 1.5, 0.54, cs.targetLength * 0.5, 0, 1.12, -0.14, cs.fbMat);
    carRoot.add(fallbackGroup);
    group.add(carRoot);
    carSlots.push({
      carRoot,
      fallbackGroup,
      variant: cs.variant,
      bodyHex: cs.bodyHex,
      targetLength: cs.targetLength,
    });
  }

  // CRITICAL: Every bikeSlot.bikeRoot MUST be a direct child of `group` for RicheeseBikesBatch!
  const bikeSlots: RicheeseBikeSlot[] = [];
  const bikeSpecs: Array<{
    x: number;
    z: number;
    rotY: number;
    variant: OpenSourceBikeVariant;
    bodyHex: number;
    leanZ: number;
    fbMat: THREE.Material;
  }> = [
    { x: -21.85, z: -131.35, rotY: -Math.PI / 2 + 0.25, variant: 'MATIC', bodyHex: 0x18181b, leanZ: 0.08, fbMat: darkSteelMat },
    { x: -21.65, z: -129.35, rotY: -Math.PI / 2 + 0.12, variant: 'MAXI', bodyHex: 0x1e293b, leanZ: -0.07, fbMat: darkSteelMat },
    { x: -21.65, z: -128.35, rotY: -Math.PI / 2 - 0.08, variant: 'SCOOPY_RETRO', bodyHex: 0x991b1b, leanZ: 0.08, fbMat: terracottaMat },
    { x: -19.8, z: -123.15, rotY: -Math.PI / 2 - 0.14, variant: 'MATIC', bodyHex: 0x111827, leanZ: -0.07, fbMat: darkSteelMat },
    { x: -18.5, z: -122.45, rotY: Math.PI / 2 + 0.12, variant: 'STREET', bodyHex: 0x1d4ed8, leanZ: 0.08, fbMat: bluePoleMat },
    { x: -15.25, z: -123.2, rotY: Math.PI + 0.14, variant: 'MATIC', bodyHex: 0x18181b, leanZ: 0.07, fbMat: darkSteelMat },
  ];
  for (const bs of bikeSpecs) {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(bs.x, SW_Y + 0.02, bs.z);
    bikeRoot.rotation.y = bs.rotY;
    const fallbackGroup = new THREE.Group();
    addBox(fallbackGroup, 0.42, 0.52, 1.45, 0, 0.54, 0, bs.fbMat);
    bikeRoot.add(fallbackGroup);
    group.add(bikeRoot);
    bikeSlots.push({
      bikeRoot,
      fallbackGroup,
      variant: bs.variant,
      bodyHex: bs.bodyHex,
      leanZ: bs.leanZ,
    });
  }

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    signAtlas.dispose();
  };

  return {
    group,
    carSlots,
    bikeSlots,
    dispose,
    signAtlasOverflow: signAtlas.hasOverflowed(),
  };
}
