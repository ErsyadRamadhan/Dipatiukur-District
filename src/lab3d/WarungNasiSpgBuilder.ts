import * as THREE from 'three';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';

const WARUNG_SPG_POSTER_URL = '/textures/unikom/poster_warung_spg.jpg';
const WARUNG_SPG_NASI_TELOR_URL = '/textures/unikom/poster_spg_nasi_telor.jpg';
const WARUNG_SPG_MENU_BAWAH_URL = '/textures/unikom/poster_spg_menu_bawah.jpg';

export interface WarungSpgOptions {
  groundY: number;
}

export interface WarungSpgBikeSlot {
  bikeRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceBikeVariant;
  bodyHex: number;
  leanZ?: number;
}

export interface WarungSpgHandle {
  group: THREE.Group;
  interiorGroup: THREE.Group;
  bikeSlots: WarungSpgBikeSlot[];
  dispose: () => void;
}

function makeCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function configureClampTex(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function configureRepeatTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Photo 3 exact match: Iconic bright-green "WARUNG NASI SPG" horizontal storefront banner
 * with red white-outlined headline, yellow black-outlined menu lines, Jl. Dipatiukur No.116 address,
 * and 4 yellow-bordered rounded Sundanese food photo cards (2 left, 2 right).
 */
function createMainSpgBannerTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(1024, 256);
  if (!c) return null;
  const { canvas, ctx } = c;

  // Kelly-green sun-weathered vinyl backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#36b247');
  bg.addColorStop(0.5, '#2ea43d');
  bg.addColorStop(1, '#258c34');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle weathered crease lines & edge grime
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(0, 0, 1024, 8);
  ctx.fillRect(0, 246, 1024, 10);

  // Outer crisp yellow frame border
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, 1008, 240);

  // Helper to paint stylized realistic Sundanese food dish cards
  const drawDishCard = (
    x: number,
    y: number,
    w: number,
    h: number,
    plateBg: string,
    dishColors: [string, string, string]
  ) => {
    drawRoundedRect(ctx, x, y, w, h, 10);
    ctx.fillStyle = plateBg;
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    ctx.stroke();

    // White ceramic plate / banana-leaf base
    ctx.fillStyle = '#f3f4f6';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, y + h * 0.54, w * 0.41, h * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main dish mound (ayam serundeng / ayam bakar / sambal / sayur)
    ctx.fillStyle = dishColors[0];
    ctx.beginPath();
    ctx.ellipse(x + w * 0.48, y + h * 0.52, w * 0.28, h * 0.24, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dishColors[1];
    ctx.beginPath();
    ctx.ellipse(x + w * 0.58, y + h * 0.44, w * 0.16, h * 0.14, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dishColors[2];
    ctx.beginPath();
    ctx.arc(x + w * 0.32, y + h * 0.62, 10, 0, Math.PI * 2);
    ctx.fill();
  };

  // 2 stacked dish cards far left, 2 stacked dish cards far right
  drawDishCard(20, 92, 92, 66, '#d6cfc2', ['#b45309', '#f59e0b', '#dc2626']);
  drawDishCard(20, 166, 92, 66, '#d97706', ['#7c2d12', '#c2410c', '#15803d']);
  drawDishCard(912, 92, 92, 66, '#e5e7eb', ['#b91c1c', '#f97316', '#fde047']);
  drawDishCard(912, 166, 92, 66, '#cbd5e1', ['#14532d', '#3f6212', '#d97706']);

  // Top bold red "WARUNG NASI SPG" with thick crisp white outline
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 76px "Impact", "Arial Black", sans-serif';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText('WARUNG NASI SPG', 512, 60);
  ctx.fillStyle = '#dc2626';
  ctx.fillText('WARUNG NASI SPG', 512, 60);

  // Line 2: NASI AYAM GORENG SERUNDENG
  ctx.font = '900 37px "Impact", "Arial Black", sans-serif';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#142615';
  ctx.strokeText('NASI AYAM GORENG SERUNDENG', 512, 134);
  ctx.fillStyle = '#fde047';
  ctx.fillText('NASI AYAM GORENG SERUNDENG', 512, 134);

  // Line 3: AYAM BAKAR JOGJA DAN NASI RAMES
  ctx.font = '900 35px "Impact", "Arial Black", sans-serif';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#142615';
  ctx.strokeText('AYAM BAKAR JOGJA DAN NASI RAMES', 512, 184);
  ctx.fillStyle = '#fde047';
  ctx.fillText('AYAM BAKAR JOGJA DAN NASI RAMES', 512, 184);

  // Bottom small yellow address strip
  ctx.font = '800 17px Arial, sans-serif';
  ctx.fillStyle = '#fef08a';
  ctx.fillText('JL. DIPATIUKUR NO.116 HP. 0812-2353-1910  MENERIMA PESANAN', 512, 224);

  return configureClampTex(canvas);
}

/**
 * Photo 2 exact match: Sweeping red-coral + golden-orange GoFood transom sign
 * ("Warung Nasi SPG, Dipatiukur / dapat dipesan di gofood" + right QR code & "Scan me!").
 */
function createGofoodHeaderTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 192);
  if (!c) return null;
  const { canvas, ctx } = c;

  // Warm golden-orange right background
  ctx.fillStyle = '#e4983f';
  ctx.fillRect(0, 0, 512, 192);

  // Sweeping GoFood coral-red left curved panel + dark maroon arc border
  ctx.fillStyle = '#8b2f24';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(366, 0);
  ctx.quadraticCurveTo(432, 96, 396, 192);
  ctx.lineTo(0, 192);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#c9412e';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(352, 0);
  ctx.quadraticCurveTo(418, 96, 382, 192);
  ctx.lineTo(0, 192);
  ctx.closePath();
  ctx.fill();

  // Crisp white left typography
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Warung Nasi SPG,', 26, 40);
  ctx.fillText('Dipatiukur', 26, 74);

  ctx.fillStyle = '#fde68a';
  ctx.font = '600 15px Arial, sans-serif';
  ctx.fillText('dapat dipesan di', 26, 108);

  // Circular white GoFood fork-knife icon + bold "gofood" wordmark
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(46, 142, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9412e';
  ctx.fillRect(40, 132, 3.5, 20);
  ctx.fillRect(48, 132, 4.5, 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px "Segoe UI", Arial, sans-serif';
  ctx.fillText('gofood', 72, 144);

  // Right white square QR code box
  drawRoundedRect(ctx, 412, 16, 82, 82, 6);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  const qrRng = createRng(7741);
  const cell = 6;
  ctx.fillStyle = '#111827';
  for (let r = 0; r < 11; r += 1) {
    for (let col = 0; col < 11; col += 1) {
      const inFinder =
        (r < 3 && col < 3) || (r < 3 && col >= 8) || (r >= 8 && col < 3);
      if (inFinder || qrRng() > 0.46) {
        ctx.fillRect(420 + col * cell, 24 + r * cell, cell - 1, cell - 1);
      }
    }
  }

  // Yellow "Scan me!" pill & green Gojek badge at bottom right
  drawRoundedRect(ctx, 414, 108, 78, 22, 10);
  ctx.fillStyle = '#fef08a';
  ctx.fill();
  ctx.fillStyle = '#1e293b';
  ctx.font = '800 12px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Scan me!', 453, 120);

  drawRoundedRect(ctx, 422, 148, 64, 30, 8);
  ctx.fillStyle = '#15803d';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 12px Arial, sans-serif';
  ctx.fillText('gojek', 454, 164);

  return configureClampTex(canvas);
}

/**
 * Photo 4 exact match: Weathered dark forest-charcoal "COFFEE [crest] EATERY" banner over L2 window.
 */
function createCoffeeEateryBannerTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(768, 192);
  if (!c) return null;
  const { canvas, ctx } = c;

  const grad = ctx.createLinearGradient(0, 0, 768, 192);
  grad.addColorStop(0, '#1e2a24');
  grad.addColorStop(0.5, '#252f2a');
  grad.addColorStop(1, '#19231e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 192);

  // Subtle tropical foliage print silhouette on left/right edges
  ctx.fillStyle = 'rgba(94, 138, 106, 0.22)';
  for (let i = 0; i < 12; i += 1) {
    ctx.beginPath();
    ctx.ellipse(28 + (i % 3) * 28, 30 + i * 14, 34, 10, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(740 - (i % 3) * 28, 30 + i * 14, 34, 10, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Center circular vintage wreath crest medallion
  ctx.strokeStyle = '#d6d3c8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(384, 92, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(214, 211, 200, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(384, 92, 46, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#e5e2d9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 700 22px Georgia, serif';
  ctx.fillText('Senja', 384, 86);
  ctx.font = '700 13px Arial, sans-serif';
  ctx.fillText('★ ★', 384, 112);

  // Flanking serif typography: COFFEE  [crest]  EATERY
  ctx.fillStyle = '#e7e5dd';
  ctx.font = '600 54px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'right';
  ctx.fillText('COFFEE', 306, 94);
  ctx.textAlign = 'left';
  ctx.fillText('EATERY', 462, 94);

  return configureClampTex(canvas);
}

/**
 * Photos 1 & 5: Classic green projecting street signboard ("WARUNG NASI SPG / JL. DIPATIUKUR NO. 116 WA : 0813 9436 8788").
 */
function createGoFoodBladeSignTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 300);
  if (!c) return null;
  const { canvas, ctx } = c;

  // Leaf-green background with crisp dark perimeter frame matching reference photo
  ctx.fillStyle = '#469843';
  ctx.fillRect(0, 0, 512, 300);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 290);
  ctx.strokeStyle = '#1e3a1e';
  ctx.lineWidth = 3;
  ctx.strokeRect(15, 15, 482, 270);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 44px Arial, sans-serif';
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 5;
  ctx.strokeText('WARUNG NASI', 256, 68);
  ctx.fillStyle = '#b91c1c';
  ctx.fillText('WARUNG NASI', 256, 68);

  ctx.font = '900 124px "Segoe UI", Arial, sans-serif';
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 10;
  ctx.strokeText('SPG', 256, 166);
  ctx.fillStyle = '#dc2626';
  ctx.fillText('SPG', 256, 166);

  ctx.font = '800 19px Arial, sans-serif';
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.lineWidth = 3;
  ctx.strokeText('JL. DIPATIUKUR NO. 116 WA : 0813 9436 8788', 256, 252);
  ctx.fillStyle = '#0f172a';
  ctx.fillText('JL. DIPATIUKUR NO. 116 WA : 0813 9436 8788', 256, 252);

  return configureClampTex(canvas);
}

/**
 * Red circular GoFood hanging lightbox sign underneath the green Warung Nasi SPG signboard.
 */
function createGoFoodRoundSignTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText('TERSEDIA DI', 128, 44);

  // White circular fork & spoon badge in center
  ctx.beginPath();
  ctx.arc(128, 114, 38, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(113, 94, 5, 40);
  ctx.fillRect(109, 94, 13, 12);
  ctx.fillRect(138, 110, 5, 24);
  ctx.beginPath();
  ctx.ellipse(140.5, 102, 7.5, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px "Segoe UI", Arial, sans-serif';
  ctx.fillText('gofood', 128, 192);

  return configureClampTex(canvas);
}

/**
 * Photo-exact black-and-white checkered ceramic tile porch step outside the right doorway.
 */
function createCheckeredTileTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const { canvas, ctx } = c;
  const step = 42.66;
  for (let r = 0; r < 6; r += 1) {
    for (let col = 0; col < 6; col += 1) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#e5e7eb' : '#1f2328';
      ctx.fillRect(col * step, r * step, step + 0.5, step + 0.5);
    }
  }
  return configureRepeatTex(canvas, 1, 1, true);
}

/**
 * Photos 4 & 5: Round black projecting vintage coffee blade sign on right edge of L2.
 */
function createRoundCoffeeSignTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#181c1a';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#d4d4c8';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#e7e5dd';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 700 40px Georgia, serif';
  ctx.fillText('Senja', 128, 112);
  ctx.font = '700 18px Arial, sans-serif';
  ctx.fillText('COFFEE & EATERY', 128, 158);

  return configureClampTex(canvas);
}

/**
 * Photo 4 exact match: Bright overcast sky + branching Bandung tree reflection on L2 3-pane window glass.
 */
function createReflectiveTreeWindowTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 384);
  if (!c) return null;
  const { canvas, ctx } = c;

  const sky = ctx.createLinearGradient(0, 0, 0, 384);
  sky.addColorStop(0, '#96a5ae');
  sky.addColorStop(0.55, '#b8c3c8');
  sky.addColorStop(1, '#586268');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 384);

  // Reflected dark branching Bandung tree limbs + leafy clusters
  ctx.strokeStyle = 'rgba(26, 36, 31, 0.78)';
  ctx.lineCap = 'round';
  const branches: Array<[number, number, number, number, number]> = [
    [130, 384, 155, 190, 14],
    [155, 190, 72, 70, 8],
    [155, 190, 236, 82, 9],
    [350, 384, 330, 175, 13],
    [330, 175, 255, 58, 7],
    [330, 175, 445, 74, 8],
  ];
  for (const [x1, y1, x2, y2, lw] of branches) {
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  const rng = createRng(4112);
  for (let i = 0; i < 65; i += 1) {
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(32, 46, 38, 0.62)' : 'rgba(54, 72, 58, 0.44)';
    ctx.beginPath();
    ctx.arc(rng() * 512, rng() * 240, 12 + rng() * 26, 0, Math.PI * 2);
    ctx.fill();
  }

  // Reflected dark horizontal street wires
  ctx.strokeStyle = 'rgba(20, 24, 28, 0.45)';
  ctx.lineWidth = 2;
  for (const wy of [210, 248, 286]) {
    ctx.beginPath();
    ctx.moveTo(0, wy);
    ctx.quadraticCurveTo(256, wy + 16, 512, wy - 6);
    ctx.stroke();
  }

  return configureClampTex(canvas);
}

/**
 * Photos 1 & 5: Weathered grey concrete forecourt floor with lighter pale-grey rectangular cement repair patches.
 */
function createPatchedConcreteTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  const diff = makeCanvas(512, 512);
  const bump = makeCanvas(512, 512);
  if (!diff || !bump) return null;
  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(6291);

  ctx.fillStyle = '#6c6862';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  // Mottled pavement aggregate & tire staining
  for (let i = 0; i < 900; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 2 + rng() * 14;
    const v = 90 + Math.floor(rng() * 44);
    ctx.fillStyle = `rgba(${v},${v - 2},${v - 5},0.16)`;
    ctx.fillRect(x, y, r, r);
    const bv = 100 + Math.floor(rng() * 60);
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
    bctx.fillRect(x, y, r * 0.6, r * 0.6);
  }

  // Characteristic lighter rectangular cement repair patches right in front of the entrance
  const patches: Array<[number, number, number, number]> = [
    [130, 175, 118, 92],
    [235, 198, 128, 76],
    [188, 278, 96, 58],
  ];
  for (const [px, py, pw, ph] of patches) {
    ctx.fillStyle = 'rgba(182, 178, 168, 0.72)';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(72, 68, 62, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(px, py, pw, ph);
  }

  return {
    map: configureClampTex(diff.canvas),
    bumpMap: configureRepeatTex(bump.canvas, 2, 2, false),
  };
}

/**
 * Photos 1 & 5: Right weathered white dividing wall featuring 2 painted turquoise/cyan circles + black diagonal bar.
 */
function createCyanCircleWallTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 256);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(8842);

  // Dirty weathered Bandung cream-white plaster
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#dad6cb');
  g.addColorStop(0.7, '#c7c1b2');
  g.addColorStop(1, '#7f7868');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Rain streaks & mildew near bottom
  for (let i = 0; i < 120; i += 1) {
    ctx.fillStyle = `rgba(74, 68, 56, ${0.06 + rng() * 0.14})`;
    ctx.fillRect(rng() * 512, 140 + rng() * 116, 4 + rng() * 14, 16 + rng() * 60);
  }

  // 2 iconic turquoise/cyan painted circles
  ctx.fillStyle = '#4cb8b5';
  ctx.beginPath();
  ctx.arc(218, 134, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(326, 172, 46, 0, Math.PI * 2);
  ctx.fill();

  // Dark charcoal diagonal stripe slashing downward across the circles
  ctx.strokeStyle = '#1c2321';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(182, 86);
  ctx.lineTo(395, 224);
  ctx.stroke();

  return configureClampTex(canvas);
}

/**
 * Photo 2: Glossy off-white 40x40cm ceramic tile grid for the walk-in interior floor.
 */
function createWhiteCeramicTileTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 512, 512);
  const step = 64;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const shade = ((x / step + y / step) % 2 === 0 ? 236 : 229);
      ctx.fillStyle = `rgb(${shade},${shade + 1},${shade + 2})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }
  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  return configureRepeatTex(canvas, 3, 2, true);
}

/**
 * Weathering crimson-red "Coca-Cola" roadside ice cooler box texture.
 */
function createCocaColaCoolerTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 128);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#a81c22';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.fillRect(0, 0, 256, 16);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 18, 236, 100);

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 900 44px Georgia, serif';
  ctx.fillText('Coca-Cola', 128, 66);

  return configureClampTex(canvas);
}

/**
 * Photo 1 far-left: Bright sky-blue "Le Minerale" street umbrella valance texture.
 */
function createLeMineraleValanceTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 128);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#24a4df';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, 96);
  ctx.quadraticCurveTo(256, 72, 512, 100);
  ctx.lineTo(512, 128);
  ctx.lineTo(0, 128);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 900 44px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Le Minerale', 256, 52);

  return configureClampTex(canvas);
}

/**
 * Photo 2: Small white printed notice papers taped at eye level onto the glass storefront panes.
 */
function createDoorPaperNoticeTexture(title: string, sub: string): THREE.CanvasTexture | null {
  const c = makeCanvas(192, 160);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 192, 160);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 180, 148);
  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 22px Arial, sans-serif';
  ctx.fillText(title, 96, 56);
  ctx.font = '600 15px Arial, sans-serif';
  ctx.fillText(sub, 96, 102);

  return configureClampTex(canvas);
}

/**
 * Photo 1 right front pillar: Small colorful vertical promo/campaign poster.
 */
function createPromoPosterTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(192, 256);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(0, 0, 192, 256);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 192, 56);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 200, 192, 56);
  // Stylized portrait silhouette
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(96, 114, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e5b893';
  ctx.beginPath();
  ctx.arc(96, 122, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(58, 148, 76, 52);

  ctx.fillStyle = '#111827';
  ctx.font = '900 26px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BANDUNG', 96, 232);

  return configureClampTex(canvas);
}

/**
 * 1:1 photo-matched weathered South side wall of Warung Nasi SPG facing the open parking lot:
 * exposed terracotta brickwork upper story, diagonal plaster-scar roof ridge, peeling grey cement
 * patches on the right, and cracked pale-grey lower plaster covered in Bandung street graffiti.
 */
function createSpgSouthWallTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(1024, 640);
  if (!c) return null;
  const { canvas, ctx } = c;

  // 1. Base exposed weathered Bandung red-brown brickwork across entire wall
  ctx.fillStyle = '#6c493b';
  ctx.fillRect(0, 0, 1024, 640);

  let seed = 9143;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  const brickH = 11;
  const brickW = 28;
  for (let row = 0; row < 40; row += 1) {
    const y = row * brickH;
    const offX = (row % 2) * (brickW * 0.5);
    for (let col = -1; col < 38; col += 1) {
      const x = col * brickW + offX;
      const v = rand();
      const r = Math.floor(116 + v * 36);
      const g = Math.floor(72 + v * 26);
      const b = Math.floor(54 + v * 22);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x + 1, y + 1, brickW - 2, brickH - 2);
    }
  }

  // Subtle horizontal concrete tie-beams & damp vertical rain streaks on upper brick
  ctx.fillStyle = 'rgba(130, 128, 122, 0.42)';
  ctx.fillRect(0, 126, 1024, 14);
  ctx.fillRect(0, 268, 1024, 16);
  for (let i = 0; i < 65; i += 1) {
    const sx = rand() * 1024;
    const sy = rand() * 260;
    const sw = 8 + rand() * 26;
    const sh = 70 + rand() * 220;
    const grad = ctx.createLinearGradient(sx, sy, sx, sy + sh);
    grad.addColorStop(0, 'rgba(32, 26, 22, 0.28)');
    grad.addColorStop(1, 'rgba(32, 26, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, sw, sh);
  }

  // 2. Large weathered peeling grey cement plaster patch on upper-right edge (exact Image 1!)
  ctx.fillStyle = '#9b9c96';
  ctx.beginPath();
  ctx.moveTo(860, 12);
  ctx.lineTo(1024, 0);
  ctx.lineTo(1024, 430);
  ctx.lineTo(845, 425);
  ctx.lineTo(868, 320);
  ctx.lineTo(830, 240);
  ctx.lineTo(875, 160);
  ctx.lineTo(842, 82);
  ctx.closePath();
  ctx.fill();

  // Peeling weathered grey plaster across middle-left & diagonal former-roofline ridge
  ctx.fillStyle = '#8f918c';
  ctx.beginPath();
  ctx.moveTo(0, 355);
  ctx.lineTo(190, 305);
  ctx.lineTo(390, 215);
  ctx.lineTo(545, 295);
  ctx.lineTo(685, 245);
  ctx.lineTo(790, 340);
  ctx.lineTo(1024, 340);
  ctx.lineTo(1024, 640);
  ctx.lineTo(0, 640);
  ctx.closePath();
  ctx.fill();

  // Cracked pale-grey plastered lower wall band (y = 395 .. 640)
  ctx.fillStyle = '#b4b6b0';
  ctx.fillRect(0, 405, 1024, 235);
  ctx.fillStyle = '#6c6e68';
  ctx.fillRect(0, 400, 1024, 10);

  // Peeling mortar patches & exposed raw brick scars showing through lower plaster
  for (let i = 0; i < 42; i += 1) {
    const px = rand() * 1024;
    const py = 260 + rand() * 360;
    const pw = 18 + rand() * 68;
    const ph = 14 + rand() * 54;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(92, 88, 80, 0.34)' : 'rgba(205, 206, 200, 0.32)';
    ctx.fillRect(px, py, pw, ph);
  }
  // Dark damp splash & grime along ground base
  const baseGrad = ctx.createLinearGradient(0, 560, 0, 640);
  baseGrad.addColorStop(0, 'rgba(35, 34, 30, 0)');
  baseGrad.addColorStop(1, 'rgba(28, 28, 25, 0.55)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 560, 1024, 80);

  // 3. Authentic Bandung black-and-white street graffiti throw-ups & tags across lower plaster (Image 1!)
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const drawBubbleThrowup = (txt: string, x: number, y: number, size: number, tilt: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Black outer shadow
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#18181b';
    ctx.strokeText(txt, 5, 5);
    // Chunky pale-white fill
    ctx.fillStyle = '#d4d6d1';
    ctx.fillText(txt, 0, 0);
    // Crisp dark outline
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#111317';
    ctx.strokeText(txt, 0, 0);
    ctx.restore();
  };

  drawBubbleThrowup('BO', 470, 530, 118, -0.05);
  drawBubbleThrowup('DK', 690, 535, 122, 0.04);
  drawBubbleThrowup('SM', 845, 540, 106, -0.03);
  drawBubbleThrowup('GU', 210, 510, 74, 0.06);

  // Upper tags ("WERN.", scribbles, smiling doodle character — exact Image 1 vibe!)
  ctx.fillStyle = '#18181b';
  ctx.font = 'italic 900 32px "Segoe UI", Arial, sans-serif';
  ctx.fillText('WERN.', 525, 444);
  ctx.font = 'italic 800 28px Georgia, serif';
  ctx.fillText('vinhsow', 765, 456);
  ctx.fillText('SEKE', 908, 478);

  // Cute round smiley character doodle above 'DK'
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 4;
  ctx.fillStyle = '#d4d6d1';
  ctx.beginPath();
  ctx.arc(732, 466, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(725, 461, 3, 0, Math.PI * 2);
  ctx.arc(739, 461, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(732, 468, 10, 0.15, Math.PI - 0.15);
  ctx.stroke();

  return configureClampTex(canvas);
}

/**
 * Builds the 100% photo-faithful, 3-story, enterable **Warung Nasi SPG** (`Jl. Dipatiukur No. 116`)
 * immediately South (`+Z`) of BNI ATM / Gedung Miracle UNIKOM along Jl. Dipati Ukur.
 */
export function buildWarungNasiSpg(options: WarungSpgOptions): WarungSpgHandle {
  const { groundY: SW_Y } = options;
  const root = new THREE.Group();
  root.name = 'WarungNasiSpgNeighbor';
  // Shift Warung Nasi SPG flush (+2.25m -> North wall at z = -23.35) tightly against Gedung Miracle's South wall (-23.30) with zero sky gap
  root.position.z = 2.25;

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
  const trackTex = <T extends THREE.Texture | null | undefined>(t: T): T => {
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
    name?: string,
    castShadow = false
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    if (name) mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 1. PROCEDURAL TEXTURES & AUTHENTIC BANDUNG MATERIALS
  // =========================================================================
  const mainBannerTex = trackTex(createMainSpgBannerTexture());
  const gofoodHeaderTex = trackTex(createGofoodHeaderTexture());
  const coffeeBannerTex = trackTex(createCoffeeEateryBannerTexture());
  const gofoodBladeTex = trackTex(createGoFoodBladeSignTexture());
  const gofoodRoundTex = trackTex(createGoFoodRoundSignTexture());
  const roundCoffeeTex = trackTex(createRoundCoffeeSignTexture());
  const reflectWindowTex = trackTex(createReflectiveTreeWindowTexture());
  const patchedConcreteTex = createPatchedConcreteTexture();
  if (patchedConcreteTex) {
    trackTex(patchedConcreteTex.map);
    trackTex(patchedConcreteTex.bumpMap);
  }
  const cyanWallTex = trackTex(createCyanCircleWallTexture());
  const tileFloorTex = trackTex(createWhiteCeramicTileTexture());
  const leMineraleTex = trackTex(createLeMineraleValanceTexture());
  const cocaColaTex = trackTex(createCocaColaCoolerTexture());
  const leftNoticeTex = trackTex(createDoorPaperNoticeTexture('BUKA', 'GESER PINTU'));
  const rightNoticeTex = trackTex(createDoorPaperNoticeTexture('MOHON MAAF', 'TUTUP KEMBALI'));
  const promoPosterTex = trackTex(createPromoPosterTexture());

  const limeGreenL2Mat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdedad0, roughness: 0.78, metalness: 0.02 })
  );
  const doorFrameGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9d6cc, roughness: 0.74, metalness: 0.03 })
  );
  const l2TerracottaMullionMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa44026, roughness: 0.64, metalness: 0.04 })
  );
  const checkeredPorchTex = trackTex(createCheckeredTileTexture());
  const checkeredPorchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: checkeredPorchTex ?? undefined,
      roughness: 0.62,
      metalness: 0.04,
    })
  );
  const atticBrightGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc5ced6, roughness: 0.28, metalness: 0.22 })
  );
  const dustyPinkL3Mat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb47a6f, roughness: 0.84, metalness: 0.02 })
  );
  const darkCharcoalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x202427, roughness: 0.78, metalness: 0.22 })
  );
  const corrugatedRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2b2829, roughness: 0.72, metalness: 0.42 })
  );
  const zincCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8d9296, roughness: 0.62, metalness: 0.48 })
  );
  const maroonGateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7a292d, roughness: 0.64, metalness: 0.36 })
  );
  const silverAluMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.74 })
  );
  const whiteWoodDoorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9d8d0, roughness: 0.76, metalness: 0.03 })
  );
  const whiteWindowTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe7e9e4, roughness: 0.66, metalness: 0.04 })
  );
  const styrofoamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeeece6, roughness: 0.88, metalness: 0.0 })
  );
  const weatheredConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x87837a, roughness: 0.92, metalness: 0.02 })
  );
  const weatheredCreamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd5d0c3, roughness: 0.88, metalness: 0.02 })
  );
  const rustyIronMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b352c, roughness: 0.82, metalness: 0.45 })
  );
  const patchedFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: patchedConcreteTex?.map ?? undefined,
      bumpMap: patchedConcreteTex?.bumpMap ?? undefined,
      bumpScale: 0.025,
      roughness: 0.9,
      metalness: 0.02,
    })
  );
  const cyanWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cyanWallTex ?? undefined,
      roughness: 0.88,
    })
  );
  const mainBannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: mainBannerTex ?? undefined,
      roughness: 0.44,
    })
  );
  const nasiTelorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      map: mainBannerTex ?? undefined,
      roughness: 0.42,
    })
  );
  const gofoodHeaderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: gofoodHeaderTex ?? undefined,
      roughness: 0.36,
    })
  );
  const coffeeBannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c5e5d,
      map: coffeeBannerTex ?? undefined,
      roughness: 0.78,
    })
  );
  const gofoodBladeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: gofoodBladeTex ?? undefined,
      roughness: 0.42,
    })
  );
  const gofoodRoundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: gofoodRoundTex ?? undefined,
      roughness: 0.36,
    })
  );
  const roundCoffeeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: roundCoffeeTex ?? undefined,
      roughness: 0.36,
    })
  );
  const reflectWindowMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: reflectWindowTex ?? undefined,
      roughness: 0.08,
      metalness: 0.35,
      clearcoat: 0.9,
    })
  );
  const clearStoreGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.36,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 0.85,
    })
  );
  const darkAtticGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x111518, roughness: 0.2, metalness: 0.35 })
  );
  const tileFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tileFloorTex ?? undefined,
      roughness: 0.24,
      metalness: 0.06,
    })
  );
  const interiorGreenWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbe8c5, roughness: 0.8 })
  );
  const interiorCreamWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f0e8, roughness: 0.82 })
  );
  const ledGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff8e7,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );
  const royalBlueClothMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.56, metalness: 0.05 })
  );
  const blueStoolMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.42, metalness: 0.08 })
  );
  const woodBrownMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.84 })
  );
  const leMineraleBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x24a4df, roughness: 0.52 })
  );
  const leMineraleValanceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: leMineraleTex ?? undefined,
      roughness: 0.48,
      side: THREE.DoubleSide,
    })
  );
  const cocaColaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cocaColaTex ?? undefined,
      roughness: 0.44,
      metalness: 0.08,
    })
  );
  const etalaseBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b93cc, roughness: 0.48, metalness: 0.18 })
  );
  const clearBottleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.62,
      roughness: 0.12,
    })
  );
  const bottleCapBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.35 })
  );
  const redSignMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.38, metalness: 0.18 })
  );
  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.92 })
  );
  const foodGoldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65 })
  );
  const foodBakarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.6 })
  );
  const foodGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.72 })
  );
  const foodSambalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 })
  );
  const helmetBlackMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x14161a,
      roughness: 0.16,
      metalness: 0.24,
      clearcoat: 0.9,
    })
  );
  const leftNoticeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: leftNoticeTex ?? undefined, roughness: 0.7 })
  );
  const rightNoticeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: rightNoticeTex ?? undefined, roughness: 0.7 })
  );
  const promoPosterMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: promoPosterTex ?? undefined, roughness: 0.65 })
  );

  // Structural layout anchors
  const FRONT_X = -51.6;
  const CENTER_Z = -22.9;
  const WIDTH_Z = 5.4; // z = -20.20 .. -25.60
  const DEPTH_X = 12.2; // x = -51.60 .. -63.80 (full 12m walk-in dining + buffet + kitchen!)
  const BODY_CX = FRONT_X - DEPTH_X * 0.5; // -57.70

  // =========================================================================
  // 2. FORECOURT YARD, CYAN-CIRCLE WALL, LE MINERALE KIOSK & PINK SCOOPY
  // =========================================================================
  const forecourtGroup = new THREE.Group();
  forecourtGroup.name = 'WarungSpgForecourt';

  // Patched concrete forecourt slab (x = -51.6 .. -47.2, z = -25.6 .. -20.2)
  addBox(forecourtGroup, 4.4, 0.12, WIDTH_Z, -49.4, SW_Y - 0.055, CENTER_Z, patchedFloorMat);

  // Right weathered white dividing wall with 2 cyan circles & diagonal bar (Photos 1 & 5)
  const cyanWallGroup = new THREE.Group();
  cyanWallGroup.name = 'WarungSpgCyanCircleWall';
  // Stepped wall profile: taller near facade (2.45m), lower toward sidewalk (1.82m)
  addBox(cyanWallGroup, 2.2, 2.45, 0.24, -50.5, SW_Y + 1.225, -25.65, weatheredCreamMat, undefined, true);
  addBox(cyanWallGroup, 2.15, 1.82, 0.24, -48.32, SW_Y + 0.91, -25.65, weatheredCreamMat, undefined, true);
  // Textured inner (+Z) face with exact 2 cyan circles & black diagonal bar
  const cyanFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.28, 1.8)), cyanWallMat);
  cyanFace.position.set(-49.42, SW_Y + 0.92, -25.52);
  cyanWallGroup.add(cyanFace);
  // Small colorful vertical promo poster on front-east pillar face
  const posterFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.42, 0.62)), promoPosterMat);
  posterFace.position.set(-47.23, SW_Y + 1.38, -25.65);
  posterFace.rotation.y = Math.PI / 2;
  cyanWallGroup.add(posterFace);
  // Hinged rusty dark-iron vertical-bar gate leaf resting open against right wall
  addBox(cyanWallGroup, 1.12, 0.05, 0.05, -47.82, SW_Y + 1.32, -25.46, rustyIronMat);
  addBox(cyanWallGroup, 1.12, 0.05, 0.05, -47.82, SW_Y + 0.22, -25.46, rustyIronMat);
  for (let gx = -48.32; gx <= -47.32; gx += 0.16) {
    addBox(cyanWallGroup, 0.03, 1.14, 0.03, gx, SW_Y + 0.77, -25.46, rustyIronMat);
  }
  // Utility meter hood box tucked behind right wall
  addBox(cyanWallGroup, 0.68, 0.56, 0.18, -50.8, SW_Y + 2.52, -25.64, zincCanopyMat);
  forecourtGroup.add(cyanWallGroup);

  // Left weathered mossy gate pillar + white flyers + open rusty iron gate leaf
  addBox(forecourtGroup, 0.42, 1.72, 0.42, -47.5, SW_Y + 0.86, -20.22, weatheredConcreteMat, undefined, true);
  addBox(forecourtGroup, 0.48, 0.1, 0.48, -47.5, SW_Y + 1.75, -20.22, weatheredCreamMat);
  // Pasted white paper flyers on mossy pillar
  addBox(forecourtGroup, 0.02, 0.26, 0.22, -47.28, SW_Y + 1.36, -20.22, styrofoamMat);
  addBox(forecourtGroup, 0.02, 0.22, 0.18, -47.28, SW_Y + 0.96, -20.18, styrofoamMat);
  // Folded rusty iron gate leaf along left forecourt edge
  addBox(forecourtGroup, 1.08, 0.05, 0.05, -48.35, SW_Y + 1.24, -20.26, rustyIronMat);
  addBox(forecourtGroup, 1.08, 0.05, 0.05, -48.35, SW_Y + 0.18, -20.26, rustyIronMat);
  for (let gx = -48.85; gx <= -47.85; gx += 0.16) {
    addBox(forecourtGroup, 0.03, 1.08, 0.03, gx, SW_Y + 0.71, -20.26, rustyIronMat);
  }

  // Photo 1 far-left: Realistic roadside beverage stall under domed "Le Minerale" parasol
  // (Red Coca-Cola cooler box on wood stand, sky-blue 3-tier etalase rack on casters, water bottle packs, snacks, vendor stool)
  const kioskGroup = new THREE.Group();
  kioskGroup.name = 'WarungSpgLeMineraleKiosk';
  // Position roadside beverage stall cleanly in front (East/sidewalk side) of the x = -47.35 black iron fence
  kioskGroup.position.x = 1.85;

  // 1. Red "Coca-Cola" ice cooler box on low dark wooden stand (x = -48.22, z = -18.68)
  const coolerGroup = new THREE.Group();
  coolerGroup.position.set(-48.22, SW_Y, -18.68);
  for (const lx of [-0.21, 0.21]) {
    for (const lz of [-0.29, 0.29]) {
      addBox(coolerGroup, 0.05, 0.34, 0.05, lx, 0.17, lz, woodBrownMat, undefined, true);
    }
  }
  addBox(coolerGroup, 0.52, 0.045, 0.68, 0, 0.32, 0, woodBrownMat);
  addBox(coolerGroup, 0.5, 0.44, 0.66, 0, 0.56, 0, redSignMat, undefined, true);
  addBox(coolerGroup, 0.54, 0.06, 0.7, 0, 0.8, 0, redSignMat, undefined, true);
  const cocaFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.6, 0.34)), cocaColaMat);
  cocaFace.position.set(0.254, 0.56, 0);
  cocaFace.rotation.y = Math.PI / 2;
  coolerGroup.add(cocaFace);
  kioskGroup.add(coolerGroup);

  // 2. Sky-blue 3-tier aluminum/glass beverage etalase rack on 4 caster wheels (x = -48.20, z = -19.48)
  const rackGroup = new THREE.Group();
  rackGroup.position.set(-48.2, SW_Y, -19.48);
  const casterGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 8));
  for (const cx of [-0.18, 0.18]) {
    for (const cz of [-0.3, 0.3]) {
      const wheel = new THREE.Mesh(casterGeo, darkCharcoalMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(cx, 0.035, cz);
      rackGroup.add(wheel);
      addBox(rackGroup, 0.045, 0.98, 0.045, cx, 0.56, cz, etalaseBlueMat, undefined, true);
    }
  }
  // 4 shelf decks + slim translucent front & side glass panels
  for (const sy of [0.1, 0.4, 0.72, 1.05]) {
    addBox(rackGroup, 0.44, 0.04, 0.7, 0, sy, 0, etalaseBlueMat, undefined, sy > 1.0);
  }
  addBox(rackGroup, 0.015, 0.92, 0.64, 0.21, 0.56, 0, clearBottleMat);
  for (const sz of [-0.34, 0.34]) {
    addBox(rackGroup, 0.38, 0.92, 0.015, 0, 0.56, sz, clearBottleMat);
  }

  // Roof pack of 10 shrink-wrapped Le Minerale 600ml water bottles (2 rows x 5 columns)
  const petBodyGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.034, 0.19, 8));
  const petBandGeo = trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.055, 8));
  const petCapGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.018, 0.025, 8));
  for (const bx of [-0.07, 0.07]) {
    for (let bi = 0; bi < 5; bi += 1) {
      const bz = -0.22 + bi * 0.11;
      const bottle = new THREE.Mesh(petBodyGeo, clearBottleMat);
      bottle.position.set(bx, 1.18, bz);
      const band = new THREE.Mesh(petBandGeo, leMineraleBlueMat);
      band.position.set(bx, 1.19, bz);
      const cap = new THREE.Mesh(petCapGeo, bottleCapBlueMat);
      cap.position.set(bx, 1.285, bz);
      rackGroup.add(bottle, band, cap);
    }
  }

  // Top interior shelf (y = 0.72 .. 0.96): colorful snack & sachet packets
  const snackMats = [foodSambalMat, foodGoldMat, nasiTelorMat, foodGreenMat] as const;
  for (let si = 0; si < 6; si += 1) {
    const sz = -0.24 + si * 0.095;
    addBox(rackGroup, 0.14, 0.16, 0.075, 0.06, 0.82, sz, snackMats[si % snackMats.length]);
    addBox(rackGroup, 0.14, 0.14, 0.075, -0.09, 0.81, sz, snackMats[(si + 2) % snackMats.length]);
  }

  // Middle interior shelf (y = 0.40 .. 0.66): dense Teh Kotak / Ultra Milk beverage cartons
  const cartonMats = [foodGreenMat, foodGoldMat, nasiTelorMat, leMineraleBlueMat] as const;
  for (let ci = 0; ci < 7; ci += 1) {
    const cz = -0.25 + ci * 0.082;
    addBox(rackGroup, 0.11, 0.14, 0.065, 0.07, 0.49, cz, cartonMats[ci % cartonMats.length]);
    addBox(rackGroup, 0.11, 0.15, 0.065, -0.07, 0.495, cz, cartonMats[(ci + 1) % cartonMats.length]);
  }

  // Bottom interior shelf (y = 0.10 .. 0.36): row of 7 clear mineral / glass beverage bottles
  for (let bi = 0; bi < 7; bi += 1) {
    const bz = -0.25 + bi * 0.082;
    const bt = new THREE.Mesh(petBodyGeo, clearBottleMat);
    bt.position.set(0.05, 0.215, bz);
    const cp = new THREE.Mesh(petCapGeo, bottleCapBlueMat);
    cp.position.set(0.05, 0.32, bz);
    rackGroup.add(bt, cp);
  }
  kioskGroup.add(rackGroup);

  // 3. Vendor's blue plastic stool ("kursi bakso biru") + small wooden bench behind cooler
  const vendorStool = new THREE.Group();
  vendorStool.position.set(-48.88, SW_Y, -19.86);
  addBox(vendorStool, 0.32, 0.045, 0.32, 0, 0.44, 0, blueStoolMat, undefined, true);
  for (const lx of [-0.12, 0.12]) {
    for (const lz of [-0.12, 0.12]) {
      addBox(vendorStool, 0.04, 0.43, 0.04, lx, 0.215, lz, blueStoolMat);
    }
  }
  kioskGroup.add(vendorStool);

  const woodBench = new THREE.Group();
  woodBench.position.set(-49.02, SW_Y, -18.62);
  addBox(woodBench, 0.34, 0.05, 0.88, 0, 0.42, 0, woodBrownMat, undefined, true);
  for (const bz of [-0.36, 0.36]) {
    addBox(woodBench, 0.28, 0.4, 0.05, 0, 0.2, bz, woodBrownMat);
  }
  kioskGroup.add(woodBench);

  // 4. Realistic domed sky-blue "Le Minerale" beach parasol (x = -48.45, z = -19.18)
  const umbPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.028, 0.032, 2.48, 8)),
    silverAluMat
  );
  umbPole.position.set(-48.45, SW_Y + 1.24, -19.18);
  kioskGroup.add(umbPole);

  const umbDomeGeo = trackGeo(
    new THREE.SphereGeometry(1.06, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.42)
  );
  const umbCanopy = new THREE.Mesh(umbDomeGeo, leMineraleBlueMat);
  umbCanopy.position.set(-48.45, SW_Y + 2.08, -19.18);
  umbCanopy.scale.set(1, 0.52, 1);
  umbCanopy.castShadow = true;
  kioskGroup.add(umbCanopy);

  const umbValance = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.02, 1.04, 0.22, 8, 1, true)),
    leMineraleValanceMat
  );
  umbValance.position.set(-48.45, SW_Y + 2.1, -19.18);
  kioskGroup.add(umbValance);
  forecourtGroup.add(kioskGroup);

  // 2 stacked white styrofoam food boxes right beside the white wooden door + glossy black helmet resting on top
  addBox(forecourtGroup, 0.42, 0.34, 0.38, -51.3, SW_Y + 0.17, -23.95, styrofoamMat, undefined, true);
  addBox(forecourtGroup, 0.42, 0.34, 0.38, -51.3, SW_Y + 0.51, -23.95, styrofoamMat, undefined, true);
  const helmetShell = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.14, 12, 10)),
    helmetBlackMat
  );
  helmetShell.scale.set(1.08, 0.92, 1.0);
  helmetShell.position.set(-51.3, SW_Y + 0.8, -23.95);
  helmetShell.castShadow = true;
  forecourtGroup.add(helmetShell);

  // Parked pastel-pink & cream Honda Scoopy GLB slot (Photo 2 exact diagonal pose in front of white door!)
  const bikeSlots: WarungSpgBikeSlot[] = [];
  const scoopyRoot = new THREE.Group();
  scoopyRoot.name = 'WarungSpgScoopySlot';
  scoopyRoot.position.set(-50.15, SW_Y + 0.02, -24.55);
  scoopyRoot.rotation.y = -0.9;

  const scoopyFallback = new THREE.Group();
  const pinkPaintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf48fb1,
      roughness: 0.26,
      metalness: 0.22,
      clearcoat: 0.78,
    })
  );
  for (const tz of [-0.52, 0.54]) {
    const tire = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.1, 10)),
      rubberMat
    );
    tire.rotation.z = Math.PI / 2;
    tire.position.set(0, 0.21, tz);
    scoopyFallback.add(tire);
  }
  addBox(scoopyFallback, 0.38, 0.36, 0.76, 0, 0.54, -0.24, pinkPaintMat, undefined, true);
  addBox(scoopyFallback, 0.34, 0.14, 0.58, 0, 0.76, -0.22, darkCharcoalMat);
  addBox(scoopyFallback, 0.38, 0.58, 0.32, 0, 0.64, 0.38, pinkPaintMat, undefined, true);
  addBox(scoopyFallback, 0.32, 0.48, 0.14, 0, 0.6, 0.24, styrofoamMat);
  addBox(scoopyFallback, 0.54, 0.05, 0.12, 0, 0.98, 0.36, silverAluMat);
  addBox(scoopyFallback, 0.16, 0.12, 0.06, 0, 0.64, -0.64, redSignMat);
  scoopyFallback.rotation.z = 0.08;
  scoopyRoot.add(scoopyFallback);
  forecourtGroup.add(scoopyRoot);
  bikeSlots.push({
    bikeRoot: scoopyRoot,
    fallbackGroup: scoopyFallback,
    variant: 'SCOOPY_RETRO',
    bodyHex: 0xf48fb1,
    leanZ: 0.08,
  });

  root.add(forecourtGroup);

  // =========================================================================
  // 3. GROUND FLOOR FACADE (y = 0 .. 4.64m, x = -51.60)
  //    Top NASI TELOR 8000! + Middle Frestea WARUNG NASI SPG + Bottom 6-Dish Menu (Image 3 layout!)
  // =========================================================================
  // Middle Full-Width Main Green "WARUNG NASI SPG" Frestea Banner (y = 3.08 .. 4.64m)
  const mainBannerGroup = new THREE.Group();
  mainBannerGroup.name = 'WarungSpgMainBanner';
  addBox(mainBannerGroup, 0.14, 1.58, 5.36, FRONT_X + 0.12, SW_Y + 3.86, CENTER_Z, darkCharcoalMat, undefined, true);
  const mainBannerPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(5.2, 1.54)),
    mainBannerMat
  );
  mainBannerPlane.name = 'WarungSpgMainBannerPoster';
  mainBannerPlane.position.set(FRONT_X + 0.2, SW_Y + 3.86, CENTER_Z);
  mainBannerPlane.rotation.y = Math.PI / 2;
  mainBannerGroup.add(mainBannerPlane);
  // Thin top rain drip hood over banner
  addBox(mainBannerGroup, 0.26, 0.05, 5.42, FRONT_X + 0.16, SW_Y + 4.66, CENTER_Z, zincCanopyMat);
  root.add(mainBannerGroup);

  // Top Yellow "Dapur Nongkrong / NASI TELOR 8000! LANTAI 2" Banner (Image 1 -> 4.64m x 1.12m, y = 4.70 .. 5.82m)
  const nasiTelorGroup = new THREE.Group();
  nasiTelorGroup.name = 'WarungSpgNasiTelorBanner';
  addBox(nasiTelorGroup, 0.12, 1.14, 4.72, FRONT_X + 0.11, SW_Y + 5.26, CENTER_Z, darkCharcoalMat, undefined, true);
  const nasiTelorPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(4.64, 1.12)),
    nasiTelorMat
  );
  nasiTelorPlane.name = 'WarungSpgNasiTelorPoster';
  nasiTelorPlane.position.set(FRONT_X + 0.18, SW_Y + 5.26, CENTER_Z);
  nasiTelorPlane.rotation.y = Math.PI / 2;
  nasiTelorGroup.add(nasiTelorPlane);
  for (const lz of [CENTER_Z - 1.35, CENTER_Z + 1.35]) {
    const spotArm = addBox(nasiTelorGroup, 0.52, 0.04, 0.04, FRONT_X + 0.36, SW_Y + 4.76, lz, darkCharcoalMat);
    spotArm.rotation.z = -0.35;
    addBox(nasiTelorGroup, 0.16, 0.1, 0.18, FRONT_X + 0.62, SW_Y + 4.9, lz, darkCharcoalMat);
  }
  root.add(nasiTelorGroup);

  // Bottom Storefront "WARUNG NASI SPG + 6 Dish Cards" Menu Header (Image 2 -> 2.92m x 0.82m, y = 2.24 .. 3.06m)
  const gofoodHeaderGroup = new THREE.Group();
  gofoodHeaderGroup.name = 'WarungSpgGofoodHeader';
  addBox(gofoodHeaderGroup, 0.12, 0.84, 2.94, FRONT_X + 0.04, SW_Y + 2.65, -22.12, darkCharcoalMat);
  const gofoodHeaderPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.92, 0.82)),
    gofoodHeaderMat
  );
  gofoodHeaderPlane.name = 'WarungSpgBottomMenuPoster';
  gofoodHeaderPlane.position.set(FRONT_X + 0.11, SW_Y + 2.65, -22.12);
  gofoodHeaderPlane.rotation.y = Math.PI / 2;
  gofoodHeaderGroup.add(gofoodHeaderPlane);
  root.add(gofoodHeaderGroup);

  // Folded dark-maroon steel harmonica gate stacks + left dusty-pink concrete structural pier
  addBox(root, 0.26, 3.08, 0.24, FRONT_X + 0.02, SW_Y + 1.54, -20.28, dustyPinkL3Mat, undefined, true);
  for (let i = 0; i < 6; i += 1) {
    // Left jamb stack (z = -20.38 .. -20.68)
    addBox(root, 0.16, 3.16, 0.038, FRONT_X + 0.1, SW_Y + 1.58, -20.38 - i * 0.056, maroonGateMat, undefined, true);
    // Right jamb stack (z = -23.58 .. -23.88)
    addBox(root, 0.16, 3.16, 0.038, FRONT_X + 0.1, SW_Y + 1.58, -23.58 - i * 0.056, maroonGateMat, undefined, true);
  }
  // Vertical pull-handle bars on inner edges of folded maroon gate
  addBox(root, 0.08, 0.32, 0.05, FRONT_X + 0.2, SW_Y + 1.15, -20.66, darkCharcoalMat);
  addBox(root, 0.08, 0.32, 0.05, FRONT_X + 0.2, SW_Y + 1.15, -23.58, darkCharcoalMat);

  // 3-Panel Silver Aluminum Glass Storefront (z = -20.66 .. -23.58, OPEN center doorway z = -21.58 .. -22.66!)
  // Top & bottom aluminum tracks
  addBox(root, 0.1, 0.06, 2.92, FRONT_X + 0.02, SW_Y + 2.24, -22.12, silverAluMat);
  addBox(root, 0.1, 0.05, 0.92, FRONT_X + 0.02, SW_Y + 0.025, -21.12, silverAluMat);
  addBox(root, 0.1, 0.05, 0.92, FRONT_X + 0.02, SW_Y + 0.025, -23.12, silverAluMat);
  // 4 vertical silver aluminum jambs / mullions framing left fixed glass, center OPEN doorway, right fixed glass
  for (const mz of [-20.68, -21.58, -22.66, -23.56]) {
    addBox(root, 0.1, 2.26, 0.055, FRONT_X + 0.02, SW_Y + 1.13, mz, silverAluMat);
  }
  // Left & Right fixed clear glass panels (opacity 0.36 so white tiles, etalase & blue tables show clearly!)
  addBox(root, 0.03, 2.18, 0.86, FRONT_X + 0.02, SW_Y + 1.13, -21.13, clearStoreGlassMat);
  addBox(root, 0.03, 2.18, 0.86, FRONT_X + 0.02, SW_Y + 1.13, -23.11, clearStoreGlassMat);
  // Small white taped paper notices at eye level on left & right glass panels (Photo 2!)
  const leftPaper = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.32, 0.26)), leftNoticeMat);
  leftPaper.position.set(FRONT_X + 0.045, SW_Y + 1.38, -21.13);
  leftPaper.rotation.y = Math.PI / 2;
  const rightPaper = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.34, 0.28)), rightNoticeMat);
  rightPaper.position.set(FRONT_X + 0.045, SW_Y + 1.32, -23.11);
  rightPaper.rotation.y = Math.PI / 2;
  root.add(leftPaper, rightPaper);
  // Dark-grey rubber doormat flat on threshold of open center doorway
  addBox(root, 0.44, 0.015, 0.58, FRONT_X - 0.14, SW_Y + 0.018, -22.12, rubberMat);

  // Right-Side Classic Recessed Entryway + Checkered Tile Porch Step + Hanging Banner (photo exact!)
  const whiteDoorGroup = new THREE.Group();
  whiteDoorGroup.name = 'WarungSpgWhiteWoodDoor';
  // Weathered off-white vertical jamb trims flanking right doorway
  addBox(whiteDoorGroup, 0.22, 3.16, 0.22, FRONT_X - 0.04, SW_Y + 1.58, -24.02, doorFrameGreenMat);
  addBox(whiteDoorGroup, 0.22, 3.16, 0.22, FRONT_X - 0.04, SW_Y + 1.58, -25.44, doorFrameGreenMat);
  addBox(whiteDoorGroup, 0.22, 0.34, 1.62, FRONT_X - 0.04, SW_Y + 3.0, -24.73, doorFrameGreenMat);
  // Checkered black-and-white ceramic tile step pad on porch in front of right doorway
  addBox(whiteDoorGroup, 1.56, 0.06, 1.64, FRONT_X + 0.66, SW_Y + 0.03, -24.73, checkeredPorchMat);
  // Dark recessed doorway passage + small hanging cream header cloth
  addBox(whiteDoorGroup, 0.12, 2.75, 1.18, FRONT_X - 0.16, SW_Y + 1.4, -24.73, darkCharcoalMat);
  addBox(whiteDoorGroup, 0.05, 0.42, 1.02, FRONT_X + 0.02, SW_Y + 2.48, -24.73, nasiTelorMat);
  // Tarp-covered parked bike / stall cart tucked right beside doorway left jamb
  addBox(whiteDoorGroup, 1.35, 1.15, 0.72, FRONT_X + 0.84, SW_Y + 0.62, -23.76, darkCharcoalMat, undefined, true);
  // 3 stacked raised molded door relief panels matching Photo 2
  for (const [py, ph] of [
    [1.82, 0.34],
    [1.36, 0.42],
    [0.58, 0.68],
  ] as const) {
    addBox(whiteDoorGroup, 0.035, ph, 0.72, FRONT_X + 0.035, SW_Y + py, -24.73, weatheredCreamMat);
    addBox(whiteDoorGroup, 0.05, ph - 0.1, 0.56, FRONT_X + 0.045, SW_Y + py, -24.73, whiteWoodDoorMat);
  }
  // Horizontal steel slide bolt + keyhole
  addBox(whiteDoorGroup, 0.05, 0.04, 0.22, FRONT_X + 0.05, SW_Y + 1.02, -24.34, silverAluMat);
  // Black-and-white checkered ceramic doorstep tiles at door base
  for (let i = 0; i < 4; i += 1) {
    addBox(
      whiteDoorGroup,
      0.32,
      0.06,
      0.26,
      FRONT_X + 0.14,
      SW_Y + 0.03,
      -24.34 - i * 0.26,
      i % 2 === 0 ? darkCharcoalMat : whiteWindowTrimMat
    );
  }
  root.add(whiteDoorGroup);

  // =========================================================================
  // 4. WALK-IN GROUND-FLOOR INTERIOR DINING HALL (1:1 FLOORPLAN MATCH!)
  //    x = -51.6 (pintu masuk) .. -63.6 (dapur), z = -20.42 (LEFT) .. -25.38 (RIGHT)
  // =========================================================================
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'WarungSpgInteriorDining';

  // Glossy white 40x40cm ceramic tile floor + interior ceiling + 4 glowing LED tube lamps
  addBox(interiorGroup, 12.0, 0.08, 5.2, -57.6, SW_Y - 0.02, CENTER_Z, tileFloorMat);
  addBox(interiorGroup, 12.2, 0.14, 5.2, -57.7, SW_Y + 3.16, CENTER_Z, interiorCreamWallMat);
  for (const lx of [-53.2, -56.0, -58.8, -61.8]) {
    addBox(interiorGroup, 1.3, 0.05, 0.1, lx, SW_Y + 3.06, -22.35, ledGlowMat);
  }

  // Hollow L1 exterior/interior side walls (South/LEFT z = -20.30, North/RIGHT z = -25.50) + rear closing wall (x = -63.7)
  addBox(root, DEPTH_X, 4.32, 0.22, BODY_CX, SW_Y + 2.16, -20.3, interiorGreenWallMat, undefined, true);
  addBox(root, DEPTH_X, 4.32, 0.22, BODY_CX, SW_Y + 2.16, -25.5, interiorGreenWallMat, undefined, true);
  addBox(root, 0.28, 4.32, WIDTH_Z, -63.68, SW_Y + 2.16, CENTER_Z, interiorCreamWallMat, undefined, true);
  // Interior pale cream upper wall bands along LEFT & RIGHT walls
  addBox(interiorGroup, 11.8, 1.5, 0.04, -57.55, SW_Y + 2.35, -20.42, interiorCreamWallMat);
  addBox(interiorGroup, 11.8, 1.5, 0.04, -57.55, SW_Y + 2.35, -25.38, interiorCreamWallMat);

  // 1) WASTAFEL (Front-Left wall directly inside pintu masuk: x = -52.35, z = -20.66)
  const wastafelGroup = new THREE.Group();
  wastafelGroup.name = 'WarungSpgWastafel';
  addBox(wastafelGroup, 0.68, 0.18, 0.46, -52.35, SW_Y + 0.82, -20.66, whiteWindowTrimMat, undefined, true);
  addBox(wastafelGroup, 0.52, 0.06, 0.34, -52.35, SW_Y + 0.9, -20.66, clearStoreGlassMat); // Recessed basin bowl
  addBox(wastafelGroup, 0.08, 0.78, 0.08, -52.35, SW_Y + 0.4, -20.62, silverAluMat); // Drain pipe pedestal
  addBox(wastafelGroup, 0.04, 0.22, 0.04, -52.35, SW_Y + 1.0, -20.48, silverAluMat); // Chrome faucet stem
  addBox(wastafelGroup, 0.04, 0.04, 0.14, -52.35, SW_Y + 1.1, -20.54, silverAluMat); // Faucet spout
  addBox(wastafelGroup, 0.62, 0.74, 0.04, -52.35, SW_Y + 1.54, -20.45, clearStoreGlassMat); // Wall mirror
  addBox(wastafelGroup, 0.66, 0.78, 0.02, -52.35, SW_Y + 1.54, -20.43, silverAluMat); // Mirror frame
  addBox(wastafelGroup, 0.08, 0.16, 0.08, -52.05, SW_Y + 1.02, -20.54, foodGreenMat); // Green hand-soap bottle
  interiorGroup.add(wastafelGroup);

  // 2) EMPTY TEMBOK (Solid front-right enclosed partition room behind right door: x = -51.65..-56.55, z = -23.50..-25.38)
  const emptyTembokGroup = new THREE.Group();
  emptyTembokGroup.name = 'WarungSpgEmptyTembok';
  addBox(emptyTembokGroup, 4.9, 1.55, 1.88, -54.1, SW_Y + 0.775, -24.44, interiorGreenWallMat, undefined, true);
  addBox(emptyTembokGroup, 4.9, 1.61, 1.88, -54.1, SW_Y + 2.355, -24.44, interiorCreamWallMat, undefined, true);
  interiorGroup.add(emptyTembokGroup);

  // Helper to build authentic Warung Nasi SPG royal-blue plastic stools ("kursi bakso biru")
  const addBlueStool = (sx: number, sz: number) => {
    addBox(interiorGroup, 0.3, 0.05, 0.3, sx, SW_Y + 0.46, sz, blueStoolMat);
    for (const lx of [-0.11, 0.11]) {
      for (const lz of [-0.11, 0.11]) {
        addBox(interiorGroup, 0.04, 0.45, 0.04, sx + lx, SW_Y + 0.225, sz + lz, blueStoolMat);
      }
    }
  };

  // Helper for rectangular 4-seater dining tables ("meja+kursi 4": 0.76m X by 1.28m Z + 4 blue stools)
  const addFourSeaterTable = (tx: number, tz: number) => {
    addBox(interiorGroup, 0.76, 0.16, 1.28, tx, SW_Y + 0.7, tz, royalBlueClothMat, undefined, true);
    for (const lx of [-0.32, 0.32]) {
      for (const lz of [-0.56, 0.56]) {
        addBox(interiorGroup, 0.06, 0.68, 0.06, tx + lx, SW_Y + 0.34, tz + lz, woodBrownMat);
      }
    }
    // Red plastic tissue box + sambal/kecap bottle on center of table
    addBox(interiorGroup, 0.12, 0.09, 0.17, tx, SW_Y + 0.82, tz + 0.16, redSignMat);
    const bottle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.028, 0.16, 8)), foodSambalMat);
    bottle.position.set(tx + 0.05, SW_Y + 0.86, tz - 0.14);
    interiorGroup.add(bottle);
    // 4 royal-blue stools (2 facing +X, 2 facing -X)
    for (const dx of [-0.5, 0.5]) {
      for (const dz of [-0.34, 0.34]) {
        addBlueStool(tx + dx, tz + dz);
      }
    }
  };

  // Helper for compact square 2-seater dining tables ("meja kursi 2": 0.72m x 0.72m + 2 blue stools)
  const addTwoSeaterTable = (tx: number, tz: number) => {
    addBox(interiorGroup, 0.72, 0.16, 0.72, tx, SW_Y + 0.7, tz, royalBlueClothMat, undefined, true);
    for (const lx of [-0.3, 0.3]) {
      for (const lz of [-0.3, 0.3]) {
        addBox(interiorGroup, 0.055, 0.68, 0.055, tx + lx, SW_Y + 0.34, tz + lz, woodBrownMat);
      }
    }
    addBox(interiorGroup, 0.12, 0.08, 0.15, tx, SW_Y + 0.82, tz, redSignMat);
    for (const dx of [-0.48, 0.48]) {
      addBlueStool(tx + dx, tz);
    }
  };

  // 3) 2x MEJA KURSI 2 flush against the left (+Z) wall of empty tembok (z = -23.12)
  addTwoSeaterTable(-52.95, -23.12);
  addTwoSeaterTable(-54.75, -23.12);

  // 4) 4x MEJA+KURSI 4 along the LEFT (South) wall (z = -21.12)
  for (const tx of [-54.05, -56.05, -57.85, -59.65]) {
    addFourSeaterTable(tx, -21.12);
  }

  // 5) 2x MEJA+KURSI 4 along the REAR-RIGHT (North) wall behind empty tembok (z = -24.65)
  for (const tx of [-57.85, -59.65]) {
    addFourSeaterTable(tx, -24.65);
  }

  // 6) KASIR (Rear-Right beside buffet serving counter: x = -61.35, z = -24.75)
  const kasirGroup = new THREE.Group();
  kasirGroup.name = 'WarungSpgKasir';
  addBox(kasirGroup, 1.15, 0.92, 0.66, -61.35, SW_Y + 0.46, -24.75, woodBrownMat, undefined, true);
  addBox(kasirGroup, 1.18, 0.05, 0.7, -61.35, SW_Y + 0.94, -24.75, interiorCreamWallMat);
  // Compact POS cash register + small display & white acrylic QRIS stand
  addBox(kasirGroup, 0.34, 0.14, 0.32, -61.35, SW_Y + 1.04, -24.72, darkCharcoalMat);
  addBox(kasirGroup, 0.04, 0.24, 0.26, -61.5, SW_Y + 1.22, -24.72, darkCharcoalMat);
  addBox(kasirGroup, 0.04, 0.18, 0.12, -60.92, SW_Y + 1.06, -24.55, whiteWindowTrimMat);
  addBlueStool(-62.25, -24.75);
  interiorGroup.add(kasirGroup);

  // 7) MEJA AMBIL NASI AYAM DLL (Long Sundanese glass food vitrine & buffet counter across back: x = -61.55, z = -20.50 .. -23.95)
  const buffetGroup = new THREE.Group();
  buffetGroup.name = 'WarungSpgBuffetCounter';
  const buffetZ = -22.225;
  const buffetLenZ = 3.45;
  addBox(buffetGroup, 0.76, 0.88, buffetLenZ, -61.55, SW_Y + 0.44, buffetZ, interiorCreamWallMat, undefined, true);
  addBox(buffetGroup, 0.8, 0.05, buffetLenZ + 0.04, -61.55, SW_Y + 0.9, buffetZ, silverAluMat);
  // Clear aluminum-framed glass vitrine enclosure (y = 0.90 .. 1.74)
  addBox(buffetGroup, 0.68, 0.84, buffetLenZ - 0.08, -61.55, SW_Y + 1.34, buffetZ, clearStoreGlassMat);
  for (const ez of [-20.56, -21.66, -22.78, -23.88]) {
    addBox(buffetGroup, 0.045, 0.88, 0.045, -61.21, SW_Y + 1.34, ez, silverAluMat);
    addBox(buffetGroup, 0.045, 0.88, 0.045, -61.89, SW_Y + 1.34, ez, silverAluMat);
  }
  addBox(buffetGroup, 0.72, 0.04, buffetLenZ - 0.04, -61.55, SW_Y + 1.78, buffetZ, silverAluMat);
  // 2 tiers of 8 stainless-steel Sundanese food trays (Ayam Serundeng, Ayam Bakar, Telor, Sayur, Sambal)
  const foodMats = [foodGoldMat, foodBakarMat, foodGoldMat, foodGreenMat, foodSambalMat, foodBakarMat, foodGoldMat, foodGreenMat];
  for (let i = 0; i < 8; i += 1) {
    const fz = -20.88 - (i % 4) * 0.78;
    const fy = i < 4 ? SW_Y + 0.97 : SW_Y + 1.37;
    addBox(buffetGroup, 0.44, 0.06, 0.56, -61.55, fy, fz, silverAluMat);
    addBox(buffetGroup, 0.36, 0.11, 0.48, -61.55, fy + 0.06, fz, foodMats[i]);
  }
  // Large stainless rice warmer ("Magic Jar") + stack of white serving plates on right end of buffet top
  const magicJar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.25, 0.44, 12)),
    silverAluMat
  );
  magicJar.position.set(-61.55, SW_Y + 2.02, -23.58);
  buffetGroup.add(magicJar);
  const plateStack = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.13, 0.22, 12)),
    whiteWindowTrimMat
  );
  plateStack.position.set(-61.55, SW_Y + 1.91, -20.85);
  buffetGroup.add(plateStack);
  interiorGroup.add(buffetGroup);

  // 8) DAPUR (Kitchen behind serving counter: x = -62.05..-63.55, z = -20.42..-23.95 + vertical divider at z = -24.02!)
  const dapurGroup = new THREE.Group();
  dapurGroup.name = 'WarungSpgDapur';
  // Right-side vertical partition wall separating Dapur from Kasir/rear-right passage (exact floorplan line!)
  addBox(dapurGroup, 1.85, 3.16, 0.14, -62.72, SW_Y + 1.58, -24.02, interiorCreamWallMat, undefined, true);
  // Commercial stainless prep & cooking stove bench along rear wall (x = -63.15)
  addBox(dapurGroup, 0.72, 0.88, 3.3, -63.15, SW_Y + 0.44, -22.22, silverAluMat, undefined, true);
  // 2-burner gas stove & dark frying woks
  for (const wz of [-21.45, -22.35]) {
    addBox(dapurGroup, 0.52, 0.08, 0.56, -63.15, SW_Y + 0.92, wz, darkCharcoalMat);
    const wok = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.14, 0.12, 12)), darkCharcoalMat);
    wok.position.set(-63.15, SW_Y + 1.0, wz);
    dapurGroup.add(wok);
  }
  // Overhead stainless kitchen exhaust hood + rear menu board
  addBox(dapurGroup, 0.84, 0.52, 2.2, -63.1, SW_Y + 2.48, -21.9, silverAluMat);
  // Blue drinking water gallon dispenser tucked on right kitchen corner
  const gallon = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 10)), blueStoolMat);
  gallon.position.set(-63.12, SW_Y + 1.1, -23.45);
  dapurGroup.add(gallon);
  const interiorMenuPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.6, 0.86)),
    mainBannerMat
  );
  interiorMenuPlane.position.set(-63.5, SW_Y + 2.15, -22.2);
  interiorMenuPlane.rotation.y = Math.PI / 2;
  dapurGroup.add(interiorMenuPlane);
  interiorGroup.add(dapurGroup);

  root.add(interiorGroup);

  // =========================================================================
  // 5. FLOOR 2: LIME-GREEN "COFFEE EATERY" FACADE + 3-PANE WINDOW + BLADE SIGNS (y = 4.32 .. 7.72m)
  // =========================================================================
  const l2Group = new THREE.Group();
  l2Group.name = 'WarungSpgCoffeeEateryL2';

  // Main L2 building shell (rear solid masonry + vibrant kelly-lime-green East facade!)
  addBox(l2Group, DEPTH_X, 3.4, WIDTH_Z, BODY_CX, SW_Y + 6.02, CENTER_Z, weatheredCreamMat, undefined, true);
  addBox(l2Group, 0.14, 3.38, WIDTH_Z - 0.1, FRONT_X + 0.02, SW_Y + 6.02, CENTER_Z, limeGreenL2Mat);

  // Dark charcoal vertical structural edge columns & heavy top header beam (Photos 1 & 4)
  addBox(l2Group, 0.24, 3.45, 0.24, FRONT_X + 0.06, SW_Y + 6.04, -20.28, darkCharcoalMat);
  addBox(l2Group, 0.24, 3.45, 0.24, FRONT_X + 0.06, SW_Y + 6.04, -25.52, darkCharcoalMat);
  addBox(l2Group, 0.28, 0.44, WIDTH_Z + 0.08, FRONT_X + 0.06, SW_Y + 7.94, CENTER_Z, darkCharcoalMat);

  // Large 3-Pane Terracotta-Wood Frame Reflective Window tucked cleanly above NASI TELOR banner (y = 5.86 .. 7.26m)
  addBox(l2Group, 0.16, 1.46, 3.38, FRONT_X + 0.08, SW_Y + 6.56, CENTER_Z, darkCharcoalMat);
  const l2GlassPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3.2, 1.36)),
    reflectWindowMat
  );
  l2GlassPlane.position.set(FRONT_X + 0.17, SW_Y + 6.56, CENTER_Z);
  l2GlassPlane.rotation.y = Math.PI / 2;
  l2Group.add(l2GlassPlane);
  // Crisp terracotta-red wooden mullions dividing into 3 equal window panes (photo accurate!)
  for (const mz of [CENTER_Z - 0.54, CENTER_Z + 0.54]) {
    addBox(l2Group, 0.09, 1.4, 0.12, FRONT_X + 0.18, SW_Y + 6.56, mz, l2TerracottaMullionMat);
  }
  addBox(l2Group, 0.18, 0.09, 3.42, FRONT_X + 0.12, SW_Y + 5.84, CENTER_Z, l2TerracottaMullionMat);

  // Dark weathered "COFFEE EATERY" signboard awning over top of L2 window + vertical right white PVC rainwater pipe
  addBox(l2Group, 0.14, 0.44, 3.16, FRONT_X + 0.2, SW_Y + 7.22, CENTER_Z, darkCharcoalMat);
  const coffeeBannerPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3.08, 0.38)),
    coffeeBannerMat
  );
  coffeeBannerPlane.position.set(FRONT_X + 0.28, SW_Y + 7.22, CENTER_Z);
  coffeeBannerPlane.rotation.y = Math.PI / 2;
  l2Group.add(coffeeBannerPlane);
  const drainPipe = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 7.6, 8)),
    whiteWindowTrimMat
  );
  drainPipe.position.set(FRONT_X + 0.22, SW_Y + 3.8, -25.46);
  l2Group.add(drainPipe);
  // Left bent gooseneck spotlight shining onto COFFEE EATERY sign
  addBox(l2Group, 0.65, 0.04, 0.04, FRONT_X + 0.48, SW_Y + 7.26, -21.2, darkCharcoalMat);
  addBox(l2Group, 0.18, 0.14, 0.16, FRONT_X + 0.76, SW_Y + 7.12, -21.2, silverAluMat);

  // Right (-Z) Round Black Projecting Hanging Coffee Sign + Bracket + Bulb (Photos 4 & 5!)
  const roundSignGroup = new THREE.Group();
  roundSignGroup.position.set(FRONT_X + 0.45, SW_Y + 6.52, -25.66);
  addBox(roundSignGroup, 0.62, 0.04, 0.04, -0.24, 0.44, 0, darkCharcoalMat);
  const discBody = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 20)),
    darkCharcoalMat
  );
  discBody.rotation.x = Math.PI / 2;
  roundSignGroup.add(discBody);
  const discFaceA = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.38, 20)), roundCoffeeMat);
  discFaceA.position.z = 0.055;
  const discFaceB = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.38, 20)), roundCoffeeMat);
  discFaceB.position.z = -0.055;
  discFaceB.rotation.y = Math.PI;
  roundSignGroup.add(discFaceA, discFaceB);
  l2Group.add(roundSignGroup);

  // Roadside Tall Steel Pole + Green "WARUNG NASI SPG" Projecting Signboard + Diagonal Brace + Red "gofood" Round Sign
  const bladeGroup = new THREE.Group();
  bladeGroup.name = 'WarungSpgGoFoodBladeSign';
  const poleX = -48.25;
  const poleZ = -20.32;
  bladeGroup.position.set(poleX, SW_Y, poleZ);

  const mainPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.052, 0.06, 5.45, 10)),
    darkCharcoalMat
  );
  mainPole.position.set(0, 2.725, 0);
  mainPole.castShadow = true;
  bladeGroup.add(mainPole);

  // Projecting green "WARUNG NASI SPG" signboard bolted onto the vertical pole (strictly x <= -47.2)
  addBox(bladeGroup, 2.06, 1.18, 0.12, -0.96, 4.78, 0, darkCharcoalMat, undefined, true);
  const bladeFaceS = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.98, 1.1)), gofoodBladeMat);
  bladeFaceS.position.set(-0.96, 4.78, 0.068);
  const bladeFaceN = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.98, 1.1)), gofoodBladeMat);
  bladeFaceN.position.set(-0.96, 4.78, -0.068);
  bladeFaceN.rotation.y = Math.PI;
  bladeGroup.add(bladeFaceS, bladeFaceN);

  // Diagonal steel support brace from pole up to signboard underside + top spotlight bracket
  const diagBrace = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.99, 6)),
    darkCharcoalMat
  );
  diagBrace.position.set(-0.325, 3.825, 0);
  diagBrace.rotation.z = Math.atan2(0.65, 0.75);
  bladeGroup.add(diagBrace);
  addBox(bladeGroup, 0.04, 0.2, 0.04, -0.96, 5.44, 0, darkCharcoalMat);
  addBox(bladeGroup, 0.34, 0.05, 0.22, -0.96, 5.53, 0, darkCharcoalMat);

  // Double-sided circular red "gofood" lightbox hanging beneath the signboard
  for (const ry of [3.08, 3.42]) {
    addBox(bladeGroup, 0.44, 0.03, 0.03, -0.22, ry, 0, darkCharcoalMat);
  }
  const redDisc = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 20)),
    redSignMat
  );
  redDisc.rotation.x = Math.PI / 2;
  redDisc.position.set(-0.48, 3.25, 0);
  redDisc.castShadow = true;
  const gofoodFaceGeo = trackGeo(new THREE.CircleGeometry(0.32, 20));
  const gofoodFaceS = new THREE.Mesh(gofoodFaceGeo, gofoodRoundMat);
  gofoodFaceS.position.set(-0.48, 3.25, 0.066);
  const gofoodFaceN = new THREE.Mesh(gofoodFaceGeo, gofoodRoundMat);
  gofoodFaceN.position.set(-0.48, 3.25, -0.066);
  gofoodFaceN.rotation.y = Math.PI;
  bladeGroup.add(redDisc, gofoodFaceS, gofoodFaceN);
  l2Group.add(bladeGroup);

  root.add(l2Group);

  // =========================================================================
  // 5B. 1:1 PHOTO-MATCHED WEATHERED SOUTH SIDE WALL (FACING OPEN PARKING LOT)
  //     Exposed red-brown brickwork, peeling grey plaster, street graffiti,
  //     4 recessed windows with corrugated zinc rain awnings & glass-block vents,
  //     3D white AC outdoor condenser, leaning wooden board & wall vine shrub!
  // =========================================================================
  const southWallGroup = new THREE.Group();
  southWallGroup.name = 'WarungSpgSouthWeatheredWall';

  const southWallTex = trackTex(createSpgSouthWallTexture());
  const southWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: southWallTex ? 0xffffff : 0x8b6755,
      map: southWallTex ?? undefined,
      roughness: 0.9,
      metalness: 0.03,
    })
  );
  const zincAwningMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.68, metalness: 0.42 })
  );
  const glassBlockMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.35, metalness: 0.25 })
  );
  const deepCavityMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.92 })
  );
  const warmRoomHintMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb45309,
      emissive: 0x92400e,
      emissiveIntensity: 0.45,
      roughness: 0.5,
    })
  );
  const wallVineMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.88 })
  );

  // Full-span weathered brick + peeling plaster + street graffiti mural panel flush on South facade (z = -20.17)
  const southFaceZ = -20.17;
  const southMural = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(DEPTH_X, 7.72)),
    southWallMat
  );
  southMural.position.set(BODY_CX, SW_Y + 3.86, southFaceZ);
  southMural.receiveShadow = true;
  southWallGroup.add(southMural);

  // Helper for recessed dark 3D windows + optional sloped corrugated zinc rain awning & glass-block vent
  const addSouthWindow = (
    wx: number,
    wy: number,
    w: number,
    h: number,
    opts: { awning?: boolean; glassBlock?: boolean; warmLamp?: boolean } = {}
  ) => {
    addBox(southWallGroup, w + 0.14, h + 0.14, 0.09, wx, SW_Y + wy, southFaceZ + 0.02, darkCharcoalMat);
    addBox(southWallGroup, w, h, 0.06, wx, SW_Y + wy, southFaceZ + 0.04, deepCavityMat);
    if (opts.warmLamp) {
      addBox(southWallGroup, 0.28, 0.42, 0.04, wx - 0.12, SW_Y + wy - 0.24, southFaceZ + 0.055, warmRoomHintMat);
    }
    if (opts.awning) {
      const awning = addBox(
        southWallGroup,
        w + 0.36,
        0.045,
        0.48,
        wx,
        SW_Y + wy + h * 0.5 + 0.14,
        southFaceZ + 0.24,
        zincAwningMat
      );
      awning.rotation.x = 0.28;
    }
    if (opts.glassBlock) {
      addBox(
        southWallGroup,
        Math.min(w * 0.82, 1.05),
        0.34,
        0.07,
        wx,
        SW_Y + wy + h * 0.5 + 0.44,
        southFaceZ + 0.025,
        glassBlockMat
      );
    }
  };

  // 4 photo-accurate recessed South-wall windows matching Image 1
  addSouthWindow(-60.8, 6.28, 0.92, 1.05, {});
  addSouthWindow(-58.4, 4.18, 0.96, 1.08, { awning: true, glassBlock: true });
  addSouthWindow(-56.1, 4.42, 0.98, 1.12, { awning: true });
  addSouthWindow(-53.45, 4.55, 2.02, 1.32, { glassBlock: true, warmLamp: true });
  // Additional upper-left glass-block ventilation louvers
  addBox(southWallGroup, 0.72, 0.34, 0.07, -60.15, SW_Y + 4.95, southFaceZ + 0.025, glassBlockMat);
  addBox(southWallGroup, 0.64, 0.46, 0.07, -62.1, SW_Y + 6.05, southFaceZ + 0.025, glassBlockMat);

  // 3D White AC Outdoor Condenser Unit mounted on steel L-brackets (left-middle wall)
  const acX = -61.15;
  const acY = SW_Y + 4.62;
  addBox(southWallGroup, 0.68, 0.48, 0.28, acX, acY, southFaceZ + 0.16, whiteWindowTrimMat, undefined, true);
  const acFan = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 14)),
    deepCavityMat
  );
  acFan.rotation.x = Math.PI / 2;
  acFan.position.set(acX - 0.1, acY, southFaceZ + 0.3);
  southWallGroup.add(acFan);
  for (const bx of [-0.24, 0.24]) {
    addBox(southWallGroup, 0.04, 0.04, 0.3, acX + bx, acY - 0.26, southFaceZ + 0.15, darkCharcoalMat);
  }

  // Leaning white wooden board / frame with diagonal battens against lower graffiti wall (exact Image 1!)
  const battenWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.85 })
  );
  const leaningBoard = new THREE.Group();
  leaningBoard.position.set(-59.35, SW_Y + 0.52, southFaceZ + 0.18);
  leaningBoard.rotation.x = -0.15;
  addBox(leaningBoard, 1.18, 0.94, 0.045, 0, 0, 0, whiteWindowTrimMat, undefined, true);
  addBox(leaningBoard, 1.22, 0.05, 0.06, 0, 0.47, 0.01, battenWoodMat);
  addBox(leaningBoard, 1.22, 0.05, 0.06, 0, -0.47, 0.01, battenWoodMat);
  for (const lx of [-0.58, -0.18, 0.18, 0.58]) {
    addBox(leaningBoard, 0.045, 0.98, 0.06, lx, 0, 0.01, battenWoodMat);
  }
  southWallGroup.add(leaningBoard);

  // Draped white electrical conduit/cables hugging lower-mid plaster wall horizontally
  for (const [y0, yMid, y1, x0, x1] of [
    [3.15, 2.78, 3.02, -63.6, -57.2],
    [2.72, 2.95, 2.58, -59.5, -52.2],
    [5.2, 4.15, 4.75, -63.6, -61.2],
  ] as const) {
    const conduitCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(x0, SW_Y + y0, southFaceZ + 0.04),
      new THREE.Vector3((x0 + x1) * 0.5, SW_Y + yMid, southFaceZ + 0.08),
      new THREE.Vector3(x1, SW_Y + y1, southFaceZ + 0.04)
    );
    southWallGroup.add(
      new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(conduitCurve, 12, 0.018, 4, false)),
        whiteWindowTrimMat
      )
    );
  }

  // Wall-clinging green vine shrub beside the left AC condenser
  const vineGeo = trackGeo(new THREE.DodecahedronGeometry(0.32, 0));
  for (const [vx, vy, sc] of [
    [-62.15, 4.75, 1.15],
    [-62.45, 4.35, 1.05],
    [-61.95, 4.25, 0.9],
    [-62.3, 3.9, 0.85],
  ] as const) {
    const vCluster = new THREE.Mesh(vineGeo, wallVineMat);
    vCluster.position.set(vx, SW_Y + vy, southFaceZ + 0.16);
    vCluster.scale.set(sc * 1.1, sc * 1.25, sc * 0.55);
    southWallGroup.add(vCluster);
  }

  root.add(southWallGroup);

  // =========================================================================
  // 6. FLOOR 3: CORRUGATED MID CANOPY + DUSTY-PINK ATTIC + DARK CORRUGATED ROOF (y = 7.72 .. 12.25m)
  // =========================================================================
  const l3Group = new THREE.Group();
  l3Group.name = 'WarungSpgAtticL3';

  // Mid-level projecting weathered zinc rain canopy (y = 7.82m) + steel underside brackets
  const midCanopy = addBox(
    l3Group,
    1.38,
    0.07,
    5.42,
    FRONT_X + 0.68,
    SW_Y + 7.88,
    CENTER_Z,
    zincCanopyMat,
    undefined,
    true
  );
  midCanopy.rotation.z = -0.14;
  for (const bz of [-25.1, -23.65, -22.15, -20.7]) {
    const strut = addBox(l3Group, 1.25, 0.045, 0.045, FRONT_X + 0.6, SW_Y + 7.7, bz, darkCharcoalMat);
    strut.rotation.z = 0.24;
  }

  // Dusty-pink / faded terracotta plaster L3 upper room (y = 8.15 .. 10.65m)
  addBox(l3Group, DEPTH_X, 2.5, WIDTH_Z, BODY_CX, SW_Y + 9.4, CENTER_Z, dustyPinkL3Mat, undefined, true);
  // Horizontal recessed 2-pane asymmetric attic window (left frosted grey, right dark tinted)
  addBox(l3Group, 0.16, 1.22, 2.72, FRONT_X + 0.04, SW_Y + 9.48, CENTER_Z, whiteWindowTrimMat);
  addBox(l3Group, 0.18, 1.12, 1.25, FRONT_X + 0.07, SW_Y + 9.48, CENTER_Z + 0.66, atticBrightGlassMat);
  addBox(l3Group, 0.18, 1.12, 1.25, FRONT_X + 0.07, SW_Y + 9.48, CENTER_Z - 0.66, darkAtticGlassMat);
  addBox(l3Group, 0.2, 1.16, 0.07, FRONT_X + 0.09, SW_Y + 9.48, CENTER_Z, whiteWindowTrimMat);

  // Wide overhanging dark-charcoal corrugated metal sloped roof (y = 10.65 .. 12.25m, projecting to x = -50.10!)
  const roofPitch = addBox(
    l3Group,
    DEPTH_X + 1.65,
    0.16,
    5.64,
    BODY_CX + 0.72,
    SW_Y + 11.42,
    CENTER_Z,
    corrugatedRoofMat,
    undefined,
    true
  );
  roofPitch.rotation.z = -0.11;
  // Front vertical corrugated metal roof valence fascia & mottled dark underside soffit
  addBox(l3Group, 0.12, 0.72, 5.64, FRONT_X + 1.48, SW_Y + 11.12, CENTER_Z, corrugatedRoofMat, undefined, true);
  // Corrugated metal ribs along the front roof overhang
  for (let rz = -25.6; rz <= -20.2; rz += 0.34) {
    addBox(l3Group, 0.15, 0.74, 0.04, FRONT_X + 1.5, SW_Y + 11.12, rz, darkCharcoalMat);
  }
  addBox(l3Group, 1.5, 0.1, 5.4, FRONT_X + 0.72, SW_Y + 10.68, CENTER_Z, weatheredConcreteMat);
  // Rear roof ridge massing cleanly bringing total height to ~12.25m
  addBox(l3Group, DEPTH_X - 0.6, 0.85, 5.42, BODY_CX - 0.3, SW_Y + 11.82, CENTER_Z, corrugatedRoofMat);

  root.add(l3Group);

  // =========================================================================
  // 7. BANDUNG UTILITY POLE & TANGLED OVERHEAD BLACK CABLE BUNDLE (Photos 1, 3, 4, 5)
  // =========================================================================
  const cableGroup = new THREE.Group();
  cableGroup.name = 'WarungSpgBandungWires';

  // Dark weathered roadside utility pole at left forecourt corner (strictly x <= -47.45!)
  const pole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.085, 0.11, 10.2, 8)),
    darkCharcoalMat
  );
  pole.position.set(-47.55, SW_Y + 5.1, -19.75);
  pole.castShadow = true;
  cableGroup.add(pole);

  // Coiled black fiber-optic cable loops hanging on the pole (Photo 1 left!)
  for (const cy of [4.85, 5.32]) {
    const coil = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.24, 0.032, 7, 14)),
      darkCharcoalMat
    );
    coil.position.set(-47.54, SW_Y + cy, -19.92);
    coil.rotation.y = Math.PI / 2;
    cableGroup.add(coil);
  }
  root.add(cableGroup);

  let disposed = false;
  const canLoadExternalPoster =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    !/jsdom/i.test(navigator.userAgent || '');
  if (canLoadExternalPoster) {
    const posterLoader = new THREE.TextureLoader();
    posterLoader.load(
      WARUNG_SPG_POSTER_URL,
      (loadedTex) => {
        if (disposed) {
          loadedTex.dispose();
          return;
        }
        loadedTex.wrapS = THREE.ClampToEdgeWrapping;
        loadedTex.wrapT = THREE.ClampToEdgeWrapping;
        loadedTex.colorSpace = THREE.SRGBColorSpace;
        loadedTex.anisotropy = 8;
        loadedTex.needsUpdate = true;
        trackTex(loadedTex);
        mainBannerMat.map = loadedTex;
        mainBannerMat.needsUpdate = true;
      },
      undefined,
      () => {
        // Keep procedural fallback texture on network error
      }
    );
    posterLoader.load(
      WARUNG_SPG_NASI_TELOR_URL,
      (loadedTex) => {
        if (disposed) {
          loadedTex.dispose();
          return;
        }
        loadedTex.wrapS = THREE.ClampToEdgeWrapping;
        loadedTex.wrapT = THREE.ClampToEdgeWrapping;
        loadedTex.colorSpace = THREE.SRGBColorSpace;
        loadedTex.anisotropy = 8;
        loadedTex.needsUpdate = true;
        trackTex(loadedTex);
        nasiTelorMat.color.setHex(0xffffff);
        nasiTelorMat.map = loadedTex;
        nasiTelorMat.needsUpdate = true;
      },
      undefined,
      () => {
        // Keep procedural fallback texture on network error
      }
    );
    posterLoader.load(
      WARUNG_SPG_MENU_BAWAH_URL,
      (loadedTex) => {
        if (disposed) {
          loadedTex.dispose();
          return;
        }
        loadedTex.wrapS = THREE.ClampToEdgeWrapping;
        loadedTex.wrapT = THREE.ClampToEdgeWrapping;
        loadedTex.colorSpace = THREE.SRGBColorSpace;
        loadedTex.anisotropy = 8;
        loadedTex.needsUpdate = true;
        trackTex(loadedTex);
        gofoodHeaderMat.map = loadedTex;
        gofoodHeaderMat.needsUpdate = true;
      },
      undefined,
      () => {
        // Keep procedural fallback texture on network error
      }
    );
  }

  const dispose = () => {
    disposed = true;
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group: root,
    interiorGroup,
    bikeSlots,
    dispose,
  };
}
