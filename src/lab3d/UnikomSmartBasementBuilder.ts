import * as THREE from 'three';
import { polishedFloor } from './floorMaterial';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';
import {
  UNIKOM_BASEMENT_CEIL_OFFSET,
  UNIKOM_BASEMENT_FLOOR_OFFSET,
  UNIKOM_BASEMENT_MAX_SX,
  UNIKOM_BASEMENT_MAX_Z,
  UNIKOM_BASEMENT_MAIN_BEAM_DEPTH,
  UNIKOM_BASEMENT_MIN_SX,
  UNIKOM_BASEMENT_MIN_Z,
  UNIKOM_BASEMENT_PLAN,
  UNIKOM_BASEMENT_RAMP_LANDING_OFFSET,
  UNIKOM_BASEMENT_SOUTH_INNER_RAMP,
  UNIKOM_BASEMENT_STAIR_BOUNDS,
  getUnikomSouthInnerRampOffset,
} from './labLayout';

/** Name of the container holding the 10 underground B1 parked car slots (culled by the street builder when far away). */
export const UNIKOM_BASEMENT_PARKED_CARS_GROUP_NAME = 'UnikomBasementParkedCars';

/**
 * True when the player (world x/z) is close enough to one of B1's three openings — South IN ramp, North OUT ramp,
 * or the Miracle courtyard mossy steps — or inside B1 itself, so the underground parked cars may be in view.
 * Everywhere else (Jl. Dipati Ukur roadway & East side) they are fully occluded by the street slab and podium.
 * `margin` adds hysteresis so the toggle never flickers at the boundary.
 */
export function isNearUnikomBasementOpenings(worldX: number, worldZ: number, shiftX: number, margin = 0): boolean {
  const sx = worldX - shiftX;
  if (sx < -95.0 - margin || worldZ < -130.0 - margin || worldZ > -42.0 + margin) return false;
  // South band: South IN ramp mouth (sx -47..-61), Miracle underpass/courtyard & mossy steps, South B1 throat
  if (worldZ >= -70.0 - margin) return sx <= -44.0 + margin;
  // North band: North OUT ramp mouth (z -116..-123) and North B1 exit lanes
  if (worldZ <= -112.0 + margin) return sx <= -44.0 + margin;
  // Middle band: only from inside B1 itself (East wall sx = -58.6); the lobby plaza above is solid podium/facade
  return sx <= -58.0 + margin;
}

export interface SmartBasementCarSlot {
  carRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceCarVariant;
  bodyHex: number;
  targetLength: number;
}

export interface UnikomSmartBasementOptions {
  groundY: number;
}

export interface UnikomSmartBasementHandle {
  group: THREE.Group;
  basementLight: THREE.PointLight;
  basementLights: THREE.PointLight[];
  carSlots: SmartBasementCarSlot[];
  dispose: () => void;
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function makeCanvas(
  w: number,
  h: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function configureRepeatTex(
  canvas: HTMLCanvasElement,
  repX: number,
  repY: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function configureClampTex(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Weathered broom-finished ramp concrete with diagonal chevron traction grooves (~25cm pitch, reference ramp photos). */
function createGroovedRampTexture(repX: number, repY: number): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(7433);
  ctx.fillStyle = '#7d7f80';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i += 1) {
    const v = 96 + Math.floor(rng() * 56);
    ctx.fillStyle = `rgba(${v}, ${v + 1}, ${v + 2}, 0.2)`;
    ctx.fillRect(rng() * 256, rng() * 256, 2 + rng() * 4, 2 + rng() * 4);
  }
  // Tileable chevron grooves: 8 V-shaped grooves per tile (tile = 2m -> 25cm pitch)
  ctx.strokeStyle = 'rgba(38, 40, 42, 0.78)';
  ctx.lineWidth = 5;
  for (let g = -1; g <= 9; g += 1) {
    const y0 = g * 32;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.lineTo(128, y0 + 32);
    ctx.lineTo(256, y0);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(176, 178, 180, 0.22)';
  ctx.lineWidth = 1.5;
  for (let g = -1; g <= 9; g += 1) {
    const y0 = g * 32 + 4;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.lineTo(128, y0 + 32);
    ctx.lineTo(256, y0);
    ctx.stroke();
  }
  return configureRepeatTex(canvas, repX, repY);
}

/** Glossy dark-gray epoxy/concrete B1 floor with pour seams, subtle mottled wear & tire sheen (Photos 3–6, 8–9). */
function createBasementFloorTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(7401);

  ctx.fillStyle = '#4e5359';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle concrete sheen mottling & damp polish patches
  for (let i = 0; i < 4200; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const v = 56 + Math.floor(rng() * 52);
    ctx.fillStyle = `rgba(${v}, ${v + 2}, ${v + 4}, 0.16)`;
    ctx.fillRect(x, y, 2 + rng() * 6, 2 + rng() * 6);
  }
  for (let i = 0; i < 18; i += 1) {
    const gx = rng() * 512;
    const gy = rng() * 512;
    const rad = 36 + rng() * 64;
    const grad = ctx.createRadialGradient(gx, gy, 4, gx, gy, rad);
    const bright = rng() > 0.5 ? 112 : 42;
    grad.addColorStop(0, `rgba(${bright}, ${bright + 2}, ${bright + 4}, 0.22)`);
    grad.addColorStop(1, `rgba(${bright}, ${bright + 2}, ${bright + 4}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(gx - rad, gy - rad, rad * 2, rad * 2);
  }

  // Crisp concrete expansion joint seams
  ctx.strokeStyle = 'rgba(22, 25, 29, 0.45)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  return configureRepeatTex(canvas, 6.5, 13.0);
}

/** Yellow & black diagonal rubber corner guard / wheel stopper hazard stripes (Photos 1, 4, 5, 6, 8, 9). */
function createHazardStripeTexture(repX = 1, repY = 4): THREE.CanvasTexture | null {
  const c = makeCanvas(128, 128);
  if (!c) return null;
  const { canvas, ctx } = c;
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#18181b';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 128);
    ctx.lineTo(i + 16, 128);
    ctx.lineTo(i + 144, 0);
    ctx.lineTo(i + 128, 0);
    ctx.closePath();
    ctx.fill();
  }
  return configureRepeatTex(canvas, repX, repY);
}

/** Slotted brushed stainless steel linear trench drain grate (Photo 3). */
function createTrenchDrainTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 64);
  if (!c) return null;
  const { canvas, ctx } = c;
  ctx.fillStyle = '#c4cbd2';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1f2429';
  for (let x = 6; x < 250; x += 12) {
    ctx.fillRect(x, 8, 6, 48);
  }
  ctx.fillStyle = '#8b949e';
  ctx.fillRect(0, 0, 256, 5);
  ctx.fillRect(0, 59, 256, 5);
  return configureRepeatTex(canvas, 6, 1);
}

/** Warm horizontal teak/walnut wood-slat cladding for UNIKOM Canteen portal (Photos 8 & 9). */
function createWoodSlatTexture(dark = false): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(dark ? 5521 : 5509);
  ctx.fillStyle = dark ? '#3e2415' : '#8b522c';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const shade = dark ? 44 + Math.floor(rng() * 24) : 118 + Math.floor(rng() * 34);
    ctx.fillStyle = dark
      ? `rgb(${shade + 16}, ${shade}, ${Math.max(10, shade - 14)})`
      : `rgb(${shade + 28}, ${Math.floor(shade * 0.65)}, ${Math.floor(shade * 0.34)})`;
    ctx.fillRect(0, y + 1, 256, 13);
    ctx.fillStyle = 'rgba(18, 10, 6, 0.55)';
    ctx.fillRect(0, y, 256, 2);
  }
  return configureRepeatTex(canvas, 2.5, 2.0);
}

/** Glowing "UNIKOM — canteen —" backlit portal sign with blue Wi-Fi arc over U & orange atom O (Photo 8). */
function createUnikomCanteenSignTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(1024, 384);
  if (!c) return null;
  const { canvas, ctx } = c;

  // Warm vertical teak wood slat background
  ctx.fillStyle = '#8a522c';
  ctx.fillRect(0, 0, 1024, 384);
  for (let x = 0; x < 1024; x += 28) {
    ctx.fillStyle = x % 56 === 0 ? 'rgba(62, 32, 14, 0.25)' : 'rgba(182, 118, 68, 0.14)';
    ctx.fillRect(x, 0, 24, 384);
    ctx.fillStyle = 'rgba(28, 14, 6, 0.45)';
    ctx.fillRect(x, 0, 3, 384);
  }

  // Subtle warm halo behind sign text
  const glow = ctx.createRadialGradient(512, 180, 40, 512, 180, 420);
  glow.addColorStop(0, 'rgba(255, 244, 214, 0.38)');
  glow.addColorStop(1, 'rgba(255, 244, 214, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1024, 384);

  // Blue Wi-Fi arcs above the 'U'
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  for (const r of [24, 42, 60]) {
    ctx.beginPath();
    ctx.arc(178, 116, r, Math.PI * 1.22, Math.PI * 1.78);
    ctx.stroke();
  }

  // Crisp glowing white "U N I K" + orange atom "O" + white "M"
  ctx.shadowColor = 'rgba(255, 255, 255, 0.85)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 132px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('UNIK', 124, 178);
  ctx.fillText('M', 748, 178);

  // Orange glowing atom ring for 'O'
  ctx.save();
  ctx.translate(650, 174);
  ctx.shadowColor = '#fb923c';
  ctx.shadowBlur = 20;
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 10;
  for (const ang of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
    ctx.save();
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, 62, 26, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#fff7ed';
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Cursive amber-orange "— canteen —" subtitle
  ctx.shadowColor = '#fdba74';
  ctx.shadowBlur = 16;
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(154, 286);
  ctx.lineTo(324, 286);
  ctx.moveTo(700, 286);
  ctx.lineTo(870, 286);
  ctx.stroke();

  ctx.fillStyle = '#ffedd5';
  ctx.font = 'italic 700 84px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('canteen', 512, 282);

  return configureClampTex(canvas);
}

/** Glowing red ceiling-hung "[⛔] NO SMOKING AREA [⛔]" LED sign (Photos 8, 9, 10). */
function createNoSmokingLedSignTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(1024, 384);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 1024, 384);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 16;
  ctx.strokeRect(18, 18, 988, 348);

  const drawNoEntryCircle = (cx: number, cy: number, r: number) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - r * 0.54, cy - r * 0.16, r * 1.08, r * 0.32);
  };
  drawNoEntryCircle(154, 192, 92);
  drawNoEntryCircle(870, 192, 92);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NO SMOKING AREA', 512, 96);

  // Center no-smoking icon
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(512, 232, 76, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(512, 232, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(468, 224, 72, 16);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(540, 224, 16, 16);
  ctx.beginPath();
  ctx.moveTo(468, 188);
  ctx.lineTo(556, 276);
  ctx.stroke();

  return configureClampTex(canvas);
}

/** Square red-and-white ceiling-hung NO ENTRY sign (Photos 2 & 6). */
function createSquareNoEntrySignTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const { canvas, ctx } = c;
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 236, 236);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(128, 128, 84, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(128, 128, 66, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(80, 114, 96, 28);
  return configureClampTex(canvas);
}

/** Royal-blue vertical column wayfinding sign ("B1 / NO SMOKING" or "← KELUAR", Photos 9 & 13). */
function createBlueColumnSignTexture(variant: 'B1' | 'KELUAR'): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 384);
  if (!c) return null;
  const { canvas, ctx } = c;
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 256, 384);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 236, 364);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (variant === 'B1') {
    ctx.font = '900 132px "Segoe UI", Arial, sans-serif';
    ctx.fillText('B1', 128, 116);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(28, 198, 200, 4);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 32px Arial, sans-serif';
    ctx.fillText('NO SMOKING', 128, 248);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(128, 318, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(104, 312, 48, 12);
  } else {
    ctx.font = '900 108px Arial, sans-serif';
    ctx.fillText('←', 128, 130);
    ctx.font = '900 52px "Segoe UI", Arial, sans-serif';
    ctx.fillText('KELUAR', 128, 256);
    ctx.font = '700 28px Arial, sans-serif';
    ctx.fillStyle = '#bfdbfe';
    ctx.fillText('EXIT RAMP', 128, 318);
  }
  return configureClampTex(canvas);
}

/** Crimson HYDRANT wall cabinet face texture (Photos 5, 9, 10). */
function createHydrantDoorTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 384);
  if (!c) return null;
  const { canvas, ctx } = c;
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 384);
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 368);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HYDRANT', 128, 168);
  ctx.fillStyle = '#d1d5db';
  ctx.fillRect(204, 152, 16, 62);
  return configureClampTex(canvas);
}

/** Cream-beige veined polished marble for UNIKOM Elevator Lobby (Photo 12). */
function createCreamMarbleTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(6219);
  ctx.fillStyle = '#e7dcc8';
  ctx.fillRect(0, 0, 512, 512);

  // Organic pale marble veins
  for (let v = 0; v < 26; v += 1) {
    ctx.strokeStyle =
      v % 2 === 0 ? 'rgba(176, 154, 126, 0.28)' : 'rgba(255, 250, 242, 0.35)';
    ctx.lineWidth = 1.5 + rng() * 3.5;
    ctx.beginPath();
    let x = rng() * 512;
    let y = 0;
    ctx.moveTo(x, y);
    while (y < 512) {
      x += (rng() - 0.5) * 44;
      y += 28 + rng() * 36;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Subtle large-format marble slab joints
  ctx.strokeStyle = 'rgba(128, 110, 88, 0.35)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  return configureRepeatTex(canvas, 2.5, 1.5);
}

/** Illuminated blue-white "LIFT 4" / "LIFT 5" transom plate & green "LIFT TURUN" indicator (Photo 12). */
function createLiftHeaderTexture(label: string, isGreenIndicator = false): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 96);
  if (!c) return null;
  const { canvas, ctx } = c;
  ctx.fillStyle = isGreenIndicator ? '#052e16' : '#0f172a';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = isGreenIndicator ? '#4ade80' : '#38bdf8';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = isGreenIndicator ? '#4ade80' : '#e0f2fe';
  ctx.font = isGreenIndicator ? '900 32px Arial, sans-serif' : '900 48px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 48);
  return configureClampTex(canvas);
}

/** Artificial dark-gray volcanic rock cliff texture for the East open-air lightwell (Photo 7). */
function createRockCliffTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 256);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(4811);
  ctx.fillStyle = '#3c3e3b';
  ctx.fillRect(0, 0, 512, 256);
  for (let r = 0; r < 14; r += 1) {
    const y = r * 19;
    let x = -16 + (r % 2) * 20;
    while (x < 512) {
      const w = 32 + rng() * 56;
      const h = 15 + rng() * 6;
      const v = 54 + Math.floor(rng() * 44);
      ctx.fillStyle = `rgb(${v + 4}, ${v + 3}, ${v})`;
      ctx.fillRect(x + 2, y + 2, w - 4, h - 2);
      if (rng() > 0.68) {
        ctx.fillStyle = 'rgba(54, 84, 38, 0.34)';
        ctx.fillRect(x + 3, y + 2, w - 6, h * 0.55);
      }
      x += w;
    }
  }
  return configureRepeatTex(canvas, 3.0, 1.5);
}

/** Red-and-white striped boom barrier arm texture (Photo 13). */
function createBoomArmTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 32);
  if (!c) return null;
  const { canvas, ctx } = c;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 32);
  ctx.fillStyle = '#dc2626';
  for (let x = 0; x < 256; x += 48) {
    ctx.fillRect(x, 0, 24, 32);
  }
  return configureRepeatTex(canvas, 2, 1);
}

/** Canteen interior food-stall menu banner texture (Photos 3 & 8). */
function createCanteenMenuBannerTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(1024, 192);
  if (!c) return null;
  const { canvas, ctx } = c;
  const stalls: Array<{ bg: string; title: string; sub: string }> = [
    { bg: '#b45309', title: 'NASI GORENG & AYAM', sub: 'KANTIN UNIKOM B1' },
    { bg: '#0f766e', title: 'MIE AYAM & BAKSO', sub: 'FRESH & HALAL' },
    { bg: '#1d4ed8', title: 'KOPI · TEH · JUS', sub: 'MINUMAN DINGIN' },
    { bg: '#991b1b', title: 'SNACK & GORENGAN', sub: 'HARGA MAHASISWA' },
  ];
  const sw = 256;
  stalls.forEach((st, idx) => {
    const x0 = idx * sw;
    ctx.fillStyle = st.bg;
    ctx.fillRect(x0 + 4, 8, sw - 8, 176);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 4;
    ctx.strokeRect(x0 + 10, 14, sw - 20, 164);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(st.title, x0 + sw * 0.5, 78);
    ctx.fillStyle = '#fef08a';
    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillText(st.sub, x0 + sw * 0.5, 130);
  });
  return configureClampTex(canvas);
}

/**
 * Builds the 1:1 photo-accurate, fully drivable & walkable **UNIKOM Smart Building B1 Basement Parking**
 * (`UnikomSmartBasementGarage`, 27.4m x 54.4m underneath Gedung Baru UNIKOM), matching all 14 reference photos:
 * - Glossy epoxy-concrete floor, structural beam grid, two-tone pillars with yellow-black corner guards
 * - Stainless trench drain grates, low divider parapets, blue utility door
 * - Suspended silver fire sprinkler mains/valves/rods & galvanized HVAC ducts
 * - Glass-fronted walk-in UNIKOM Canteen with warm wood slats & glowing UNIKOM canteen sign
 * - Marble Elevator Lobby (LIFT 4 & LIFT 5) with dark brown emperador portals & blue call panel
 * - Walkable two-tone beige/wood-brown tiled switchback staircase with 3-bar stainless handrails
 * - Open-air East artificial rock cliff garden lightwell
 * - B1 Exit Barrier Gate Booth (B1 / NO SMOKING, ← KELUAR, yellow pedestals, open drive lane)
 * - Illuminated red NO SMOKING AREA & square NO ENTRY ceiling signs, red HYDRANT cabinets
 * - 10 drivable & crashable Open-Source 3D GLB car slots
 */
export function buildUnikomSmartBasement(
  options: UnikomSmartBasementOptions
): UnikomSmartBasementHandle {
  const SW_Y = options.groundY;
  const bmFloorY = SW_Y + UNIKOM_BASEMENT_FLOOR_OFFSET;
  const bmCeilY = SW_Y + UNIKOM_BASEMENT_CEIL_OFFSET;
  const bmWallH = bmCeilY - bmFloorY;
  const bmWallMidY = (bmFloorY + bmCeilY) * 0.5;
  // Real-life proportions measured from the reference photos (Brio roof 1.49m ≈ top of the gray dado band):
  // gray dado 1.42m, 4.30m floor-to-slab, deep primary beams 0.75m (≈3.55m clear) and 0.60m secondary beams.
  const grayBandH = 1.42;
  const mainBeamD = UNIKOM_BASEMENT_MAIN_BEAM_DEPTH;
  const plan = UNIKOM_BASEMENT_PLAN;
  const secondaryBeamD = 0.6;
  const beamSoffitY = bmCeilY - mainBeamD;
  const landingY = SW_Y + UNIKOM_BASEMENT_RAMP_LANDING_OFFSET;
  const southRamp = UNIKOM_BASEMENT_SOUTH_INNER_RAMP;
  const southRampY = (z: number): number => SW_Y + getUnikomSouthInnerRampOffset(z);

  const group = new THREE.Group();
  group.name = 'UnikomSmartBasementGarage';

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
    name?: string
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    if (name) mesh.name = name;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  /** Box spanning z0..z1 whose top face slopes linearly from topAtZ0 to topAtZ1 (world Y), flat bottom at botY. */
  const addSlopedBlock = (
    parent: THREE.Object3D,
    w: number,
    x: number,
    z0: number,
    z1: number,
    botY: number | readonly [number, number],
    topAtZ0: number,
    topAtZ1: number,
    mat: THREE.Material,
    name?: string
  ): THREE.Mesh => {
    const len = Math.abs(z1 - z0);
    const geo = trackGeo(new THREE.BoxGeometry(w, 1, len));
    const pos = geo.getAttribute('position');
    const zMid = (z0 + z1) * 0.5;
    const botAtZ0 = typeof botY === 'number' ? botY : botY[0];
    const botAtZ1 = typeof botY === 'number' ? botY : botY[1];
    for (let i = 0; i < pos.count; i += 1) {
      const worldZ = pos.getZ(i) + zMid;
      const atZ0 = Math.abs(worldZ - z0) < Math.abs(worldZ - z1);
      pos.setY(i, pos.getY(i) > 0 ? (atZ0 ? topAtZ0 : topAtZ1) : atZ0 ? botAtZ0 : botAtZ1);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0, zMid);
    if (name) mesh.name = name;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 1. PROCEDURAL PBR TEXTURES & MATERIALS
  // =========================================================================
  const floorTex = trackTex(createBasementFloorTexture());
  const groovedRampTex = trackTex(createGroovedRampTexture(3.6, 3.9));
  const hazardVertTex = trackTex(createHazardStripeTexture(1, 4));
  const hazardHorizTex = trackTex(createHazardStripeTexture(4, 1));
  const trenchDrainTex = trackTex(createTrenchDrainTexture());
  const warmWoodTex = trackTex(createWoodSlatTexture(false));
  const darkWoodTex = trackTex(createWoodSlatTexture(true));
  const canteenSignTex = trackTex(createUnikomCanteenSignTexture());
  const noSmokingTex = trackTex(createNoSmokingLedSignTexture());
  const noEntryTex = trackTex(createSquareNoEntrySignTexture());
  const blueB1Tex = trackTex(createBlueColumnSignTexture('B1'));
  const blueKeluarTex = trackTex(createBlueColumnSignTexture('KELUAR'));
  const hydrantTex = trackTex(createHydrantDoorTexture());
  const creamMarbleTex = trackTex(createCreamMarbleTexture());
  const lift4Tex = trackTex(createLiftHeaderTexture('LIFT 4', false));
  const lift5Tex = trackTex(createLiftHeaderTexture('LIFT 5', false));
  const liftTurunTex = trackTex(createLiftHeaderTexture('↓ LIFT TURUN', true));
  const rockCliffTex = trackTex(createRockCliffTexture());
  const boomArmTex = trackTex(createBoomArmTexture());
  const canteenMenuTex = trackTex(createCanteenMenuBannerTexture());

  const floorMat = trackMat(
    polishedFloor({
      color: 0xffffff,
      map: floorTex ?? undefined,
      roughness: 0.46,
    })
  );
  const groovedRampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: groovedRampTex ?? undefined,
      roughness: 0.9,
      metalness: 0.02,
    })
  );
  const ceilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e5e8, roughness: 0.88, metalness: 0.02 })
  );
  const whiteWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe9ebed, roughness: 0.82, metalness: 0.02 })
  );
  const grayWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7b8188, roughness: 0.78, metalness: 0.04 })
  );
  const hazardVertMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hazardVertTex ?? undefined,
      roughness: 0.55,
      metalness: 0.06,
    })
  );
  const hazardHorizMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hazardHorizTex ?? undefined,
      roughness: 0.6,
      metalness: 0.05,
    })
  );
  const drainGrateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: trenchDrainTex ?? undefined,
      roughness: 0.36,
      metalness: 0.72,
    })
  );
  const silverPipeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4dae0, roughness: 0.28, metalness: 0.78 })
  );
  const hvacDuctMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb6bec6, roughness: 0.38, metalness: 0.68 })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x22272e, roughness: 0.5, metalness: 0.58 })
  );
  const valveBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.42, metalness: 0.45 })
  );
  const utilityDoorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6f8fa6, roughness: 0.54, metalness: 0.25 })
  );
  const ledStripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe0f2fe,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    })
  );
  const paintYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.72, metalness: 0.02 })
  );
  const paintWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78, metalness: 0.02 })
  );
  const coneOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.48, metalness: 0.04 })
  );
  const warmWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: warmWoodTex ?? undefined,
      roughness: 0.62,
      metalness: 0.04,
    })
  );
  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: darkWoodTex ?? undefined,
      roughness: 0.68,
      metalness: 0.04,
    })
  );
  const canteenSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: canteenSignTex ?? undefined,
      emissive: new THREE.Color(0xfff1d6),
      emissiveMap: canteenSignTex ?? null,
      emissiveIntensity: 0.72,
      roughness: 0.35,
    })
  );
  const canteenGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    })
  );
  const frostedStripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.35,
      transparent: true,
      opacity: 0.78,
    })
  );
  const canteenInteriorFloorMat = trackMat(
    polishedFloor({ color: 0xf1e8d8, roughness: 0.39 })
  );
  const canteenBackGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfff3d6,
      emissiveIntensity: 0.95,
      roughness: 0.3,
    })
  );
  const canteenMenuMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: canteenMenuTex ?? undefined,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: canteenMenuTex ?? null,
      emissiveIntensity: 0.45,
      roughness: 0.4,
    })
  );
  const noSmokingSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: noSmokingTex ?? undefined,
      emissive: new THREE.Color(0xff4444),
      emissiveMap: noSmokingTex ?? null,
      emissiveIntensity: 0.95,
      roughness: 0.25,
    })
  );
  const noEntrySignMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: noEntryTex ?? undefined,
      emissive: new THREE.Color(0xff4444),
      emissiveMap: noEntryTex ?? null,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    })
  );
  const blueB1Mat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: blueB1Tex ?? undefined,
      roughness: 0.35,
      metalness: 0.08,
    })
  );
  const blueKeluarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: blueKeluarTex ?? undefined,
      roughness: 0.35,
      metalness: 0.08,
    })
  );
  const hydrantRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.34, metalness: 0.22 })
  );
  const hydrantDoorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hydrantTex ?? undefined,
      roughness: 0.34,
      metalness: 0.18,
    })
  );
  const creamMarbleMat = trackMat(
    polishedFloor({
      color: 0xffffff,
      map: creamMarbleTex ?? undefined,
      roughness: 0.22,
    })
  );
  const darkMarbleMat = trackMat(
    polishedFloor({ color: 0x3b2a1e, roughness: 0.24 })
  );
  const liftDoorSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.24, metalness: 0.84 })
  );
  const lift4Mat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: lift4Tex ?? undefined,
      emissive: new THREE.Color(0x93c5fd),
      emissiveMap: lift4Tex ?? null,
      emissiveIntensity: 0.78,
      roughness: 0.25,
    })
  );
  const lift5Mat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: lift5Tex ?? undefined,
      emissive: new THREE.Color(0x93c5fd),
      emissiveMap: lift5Tex ?? null,
      emissiveIntensity: 0.78,
      roughness: 0.25,
    })
  );
  const liftTurunMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: liftTurunTex ?? undefined,
      emissive: new THREE.Color(0x4ade80),
      emissiveMap: liftTurunTex ?? null,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    })
  );
  const stairCenterTileMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.32, metalness: 0.04 })
  );
  const stairBorderTileMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8d5b34, roughness: 0.38, metalness: 0.04 })
  );
  const rockCliffMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: rockCliffTex ?? undefined,
      roughness: 0.92,
      metalness: 0.03,
    })
  );
  const foliageDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2f5a22, roughness: 0.88 })
  );
  const foliageBrightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4d8232, roughness: 0.85 })
  );
  const crotonRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8f2d24, roughness: 0.84 })
  );
  const lightwellSkyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0xbae6fd,
      emissiveIntensity: 1.15,
      roughness: 0.2,
    })
  );
  const gateYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.25 })
  );
  const boomArmMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: boomArmTex ?? undefined,
      roughness: 0.4,
      metalness: 0.12,
    })
  );
  const woodCrateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.84, metalness: 0.02 })
  );

  // =========================================================================
  // 2. FULL 27.4m x 54.4m FLOOR SLAB, CEILING SLAB & PERIMETER TWO-TONE WALLS
  // =========================================================================
  const hallW = UNIKOM_BASEMENT_MAX_SX - UNIKOM_BASEMENT_MIN_SX; // 27.4m
  const hallCenterX = (UNIKOM_BASEMENT_MIN_SX + UNIKOM_BASEMENT_MAX_SX) * 0.5; // -72.3
  const hallD = UNIKOM_BASEMENT_MAX_Z - UNIKOM_BASEMENT_MIN_Z; // 54.4m
  const hallCenterZ = (UNIKOM_BASEMENT_MIN_Z + UNIKOM_BASEMENT_MAX_Z) * 0.5; // -91.6

  // Glossy dark epoxy-concrete basement floor
  addBox(group, hallW, 0.16, hallD, hallCenterX, bmFloorY - 0.08, hallCenterZ, floorMat, 'UnikomBasementFloorSlab');

  // Structural concrete ceiling starts strictly at z <= -66.45 (leaving South IN ramp throat under cantilevered white soffit)
  const ceilD = -66.45 - UNIKOM_BASEMENT_MIN_Z; // 52.35m
  const ceilCenterZ = (UNIKOM_BASEMENT_MIN_Z + -66.45) * 0.5; // -92.625
  addBox(group, hallW, 0.18, ceilD, hallCenterX, bmCeilY + 0.09, ceilCenterZ, ceilMat, 'UnikomBasementCeilingSlab');

  const addTwoToneWall = (
    parent: THREE.Object3D,
    w: number,
    d: number,
    x: number,
    z: number
  ) => {
    const upperH = bmWallH - grayBandH;
    addBox(parent, w, grayBandH, d, x, bmFloorY + grayBandH * 0.5, z, grayWallMat);
    addBox(parent, w, upperH, d, x, bmFloorY + grayBandH + upperH * 0.5, z, whiteWallMat);
  };

  // West perimeter wall: solid only behind the LIFT 4/5 core (z = -64.4..-83.3). North of it the wall line is the
  // UNIKOM canteen storefront (floor plan: canteen room lies beyond the West wall, lift core in the South-West).
  {
    const solidLen = UNIKOM_BASEMENT_MAX_Z - plan.canteen.maxZ;
    addTwoToneWall(group, 0.3, solidLen, UNIKOM_BASEMENT_MIN_SX, UNIKOM_BASEMENT_MAX_Z - solidLen * 0.5);
  }
  // North perimeter wall (sx = -86.0..-68.0, leaving North OUT ramp throat open East of -68.0!)
  addTwoToneWall(group, 18.0, 0.3, -77.0, UNIKOM_BASEMENT_MIN_Z);
  // South perimeter wall West of South IN ramp split cleanly around the 3.6m Miracle Mossy Stepped Ramp portal (sx = -79.4..-75.8)!
  addTwoToneWall(group, 6.6, 0.3, -82.7, UNIKOM_BASEMENT_MAX_Z);
  addTwoToneWall(group, 9.2, 0.3, -71.2, UNIKOM_BASEMENT_MAX_Z);
  // Closure up to the curved South IN retaining wall (sx = -66.6..-64.9): the landing behind it is 1.29m above the hall floor
  addTwoToneWall(group, 1.7, 0.3, -65.75, UNIKOM_BASEMENT_MAX_Z);
  // Concrete header lintel above the 3.6m mossy ramp walkway opening (y = SW_Y - 0.55 .. bmCeilY)
  addBox(group, 3.64, bmCeilY - (SW_Y - 0.55), 0.34, -77.6, (bmCeilY + SW_Y - 0.55) * 0.5, UNIKOM_BASEMENT_MAX_Z, whiteWallMat);
  // East perimeter wall: North section (-112.5..-86.0) solid two-tone; South section (-86.0..-72.0) opens to Rock Cliff Lightwell; South corner (-72.0..-66.45) solid pier
  addTwoToneWall(group, 0.3, 26.5, UNIKOM_BASEMENT_MAX_SX, -99.25);
  addTwoToneWall(group, 0.3, 5.55, UNIKOM_BASEMENT_MAX_SX, -69.225);

  // Small blue-gray utility door + wooden crate prop on South-East pier beside the interior South IN ramp (Photos 2 & 3!)
  // (door sill sits on the ramp surface at its own z)
  const utilDoorBaseY = southRampY(-69.5 - 0.46);
  addBox(group, 0.08, 1.88, 0.92, -58.78, utilDoorBaseY + 0.94, -69.5, darkMetalMat);
  addBox(group, 0.06, 1.8, 0.84, -58.82, utilDoorBaseY + 0.92, -69.5, utilityDoorMat, 'UnikomBasementUtilityDoor');
  // Crate base at its downhill edge so it never floats above the slope
  addBox(group, 0.56, 0.44, 0.62, -59.15, southRampY(-68.86) + 0.22, -68.55, woodCrateMat);

  // Interior South IN ramp (real-life: the grooved ramp keeps descending inside the building beside the rock
  // lightwell): 7.8m run from the exterior ramp landing (-2.65m) down to the B1 floor = 16.5% slope.
  const rampW = southRamp.maxSx - (southRamp.minSx + 0.05);
  addSlopedBlock(
    group,
    rampW,
    (southRamp.minSx + 0.05 + southRamp.maxSx) * 0.5,
    southRamp.bottomZ,
    southRamp.topZ,
    bmFloorY + 0.002,
    bmFloorY + 0.012,
    landingY + 0.015,
    groovedRampMat,
    'UnikomBasementSouthInnerRamp'
  );

  // =========================================================================
  // 3. STAINLESS LINEAR TRENCH DRAIN GRATES & LOW GRAY DIVIDER PARAPETS (Photos 2, 3, 5)
  // =========================================================================
  const drainGroup = new THREE.Group();
  drainGroup.name = 'UnikomBasementTrenchDrain';
  // South IN trench drain across the landing right where the interior ramp begins (Photo 3: drain across the grooved ramp)
  addBox(drainGroup, 5.2, 0.024, 0.34, -62.7, landingY + 0.028, southRamp.topZ + 0.2, drainGrateMat);
  // North OUT tunnel foot trench drain (B1 floor level, just past the exit gate)
  addBox(drainGroup, 0.34, 0.024, 5.3, -67.85, bmFloorY + 0.012, -115.85, drainGrateMat);
  group.add(drainGroup);

  // Low gray concrete divider parapets (0.86m above the adjacent driving surface)
  // South IN ramp retaining parapet along the ramp's West edge: top follows the ramp slope, base on the hall floor
  const parapetX = southRamp.minSx;
  addSlopedBlock(
    group,
    0.36,
    parapetX,
    southRamp.bottomZ,
    southRamp.topZ,
    bmFloorY,
    bmFloorY + 0.86,
    landingY + 0.86,
    grayWallMat
  );
  addSlopedBlock(
    group,
    0.4,
    parapetX,
    southRamp.bottomZ,
    southRamp.topZ,
    [bmFloorY + 0.86, landingY + 0.86],
    bmFloorY + 0.92,
    landingY + 0.92,
    whiteWallMat
  );
  // Level end stub past the ramp foot
  addBox(group, 0.36, 0.86, 0.3, parapetX, bmFloorY + 0.43, southRamp.bottomZ - 0.15, grayWallMat);
  addBox(group, 0.4, 0.06, 0.34, parapetX, bmFloorY + 0.89, southRamp.bottomZ - 0.15, whiteWallMat);
  // East side: raised gray curb between the ramp and the lightwell planter (z = -72.0 -> ramp foot)
  addSlopedBlock(
    group,
    0.32,
    -58.6,
    southRamp.bottomZ,
    -72.0,
    bmFloorY,
    bmFloorY + 0.86,
    southRampY(-72.0) + 0.86,
    grayWallMat
  );
  // North Exit viewing parapet (Photo 5: open above y = bmFloorY + 0.90 so yellow exit gates & sunlit OUT ramp are visible!)
  addBox(group, 11.2, 0.88, 0.36, -67.4, bmFloorY + 0.44, -112.2, grayWallMat);
  addBox(group, 11.24, 0.06, 0.4, -67.4, bmFloorY + 0.9, -112.2, whiteWallMat);

  // =========================================================================
  // 4. STRUCTURAL TWO-TONE COLUMNS WITH YELLOW-BLACK CORNER GUARDS + CEILING BEAMS
  // =========================================================================
  const colPositions: ReadonlyArray<readonly [number, number]> = [
    [-67.8, -70.5],
    [-67.8, -78.0],
    [-67.8, -85.5],
    [-67.8, -96.5],
    [-67.8, -104.0],
    [-67.8, -112.0],
    [-73.2, -70.5],
    [-73.2, -78.0],
    [-73.2, -85.5],
    [-73.2, -96.5],
    [-73.2, -104.0],
    [-73.2, -112.0],
  ];
  const colUpperH = bmWallH - grayBandH;
  const colLowGeo = trackGeo(new THREE.BoxGeometry(0.78, grayBandH, 0.78));
  const colHighGeo = trackGeo(new THREE.BoxGeometry(0.78, colUpperH, 0.78));
  const cornerGuardGeo = trackGeo(new THREE.BoxGeometry(0.085, 1.12, 0.085));

  for (const [cx, cz] of colPositions) {
    const lowMesh = new THREE.Mesh(colLowGeo, grayWallMat);
    lowMesh.position.set(cx, bmFloorY + grayBandH * 0.5, cz);
    lowMesh.receiveShadow = true;
    const highMesh = new THREE.Mesh(colHighGeo, whiteWallMat);
    highMesh.position.set(cx, bmFloorY + grayBandH + colUpperH * 0.5, cz);
    highMesh.receiveShadow = true;
    group.add(lowMesh, highMesh);

    for (const dx of [-0.37, 0.37]) {
      for (const dz of [-0.37, 0.37]) {
        const guard = new THREE.Mesh(cornerGuardGeo, hazardVertMat);
        guard.position.set(cx + dx, bmFloorY + 0.62, cz + dz);
        group.add(guard);
      }
    }
  }

  // Structural concrete ceiling drop-beam grid (Photos 3, 4, 5, 6, 10)
  // Deep primary beams on the column lines (0.75m -> 3.55m clear) + shallower secondary beams, as in the reference photos
  for (const bz of [-70.5, -78.0, -85.5, -96.5, -104.0, -112.0]) {
    addBox(group, hallW - 0.6, mainBeamD, 0.5, hallCenterX, bmCeilY - mainBeamD * 0.5, bz, whiteWallMat);
  }
  for (const bx of [-67.8, -73.2]) {
    addBox(group, 0.5, mainBeamD, ceilD - 0.4, bx, bmCeilY - mainBeamD * 0.5, ceilCenterZ, whiteWallMat);
  }
  for (const bx of [-60.2, -80.0]) {
    addBox(group, 0.4, secondaryBeamD, ceilD - 0.4, bx, bmCeilY - secondaryBeamD * 0.5, ceilCenterZ, whiteWallMat);
  }

  // =========================================================================
  // 5. OVERHEAD MEP INFRASTRUCTURE: FIRE SPRINKLER MAINS, HVAC DUCTS & LED BATTENS
  // =========================================================================
  const pipeMainGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 48.0, 8));
  pipeMainGeo.rotateX(Math.PI / 2);
  const pipeBranchGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 22.0, 6));
  pipeBranchGeo.rotateZ(Math.PI / 2);
  // All services hang BELOW the deep beams (Photo: sprinkler mains & hangers run under the beam soffits)
  const pipeMainY = beamSoffitY - 0.16;
  const pipeBranchY = beamSoffitY - 0.07;
  const rodLen = bmCeilY - pipeMainY;
  const rodGeo = trackGeo(new THREE.CylinderGeometry(0.009, 0.009, rodLen, 5));
  const flangeGeo = trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 10));
  flangeGeo.rotateX(Math.PI / 2);

  for (const px of [-63.8, -76.4]) {
    const mainPipe = new THREE.Mesh(pipeMainGeo, silverPipeMat);
    mainPipe.position.set(px, pipeMainY, -92.5);
    group.add(mainPipe);
    for (let pz = -72.0; pz >= -114.0; pz -= 6.0) {
      const rod = new THREE.Mesh(rodGeo, darkMetalMat);
      rod.position.set(px, pipeMainY + rodLen * 0.5, pz);
      const flange = new THREE.Mesh(flangeGeo, silverPipeMat);
      flange.position.set(px, pipeMainY, pz);
      group.add(rod, flange);
    }
  }
  // Blue sprinkler valve handwheels on main manifold (Photo 6)
  const valveWheelGeo = trackGeo(new THREE.TorusGeometry(0.11, 0.018, 6, 12));
  for (const [vx, vz] of [
    [-63.8, -77.2],
    [-76.4, -89.0],
    [-76.4, -106.5],
  ] as const) {
    const wheel = new THREE.Mesh(valveWheelGeo, valveBlueMat);
    wheel.position.set(vx + 0.12, pipeMainY, vz);
    wheel.rotation.y = Math.PI / 2;
    group.add(wheel);
  }
  // Transverse branch sprinkler lines
  for (const bz of [-74.2, -82.0, -91.5, -100.5, -108.5]) {
    const br = new THREE.Mesh(pipeBranchGeo, silverPipeMat);
    br.position.set(-71.2, pipeBranchY, bz);
    group.add(br);
  }

  // Galvanized rectangular HVAC ductwork along West/North-West upper wall, slung under the beams (Photo 4)
  const ductY = beamSoffitY - 0.22;
  addBox(group, 0.72, 0.36, 46.0, -85.3, ductY, -91.8, hvacDuctMat);
  for (let dz = -70.0; dz >= -114.0; dz -= 4.0) {
    addBox(group, 0.78, 0.42, 0.06, -85.3, ductY, dz, darkMetalMat);
  }

  // Ceiling LED tube batten fixtures across every aisle bay
  const ledHousingGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.045, 1.56));
  const ledGlowGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.024, 1.48));
  for (const lx of [-63.6, -70.5, -76.4]) {
    for (const lz of [-74.2, -82.0, -91.5, -100.5, -108.5, -115.2]) {
      if (lx === -70.5 && lz === -115.2) continue;
      const housing = new THREE.Mesh(ledHousingGeo, darkMetalMat);
      housing.position.set(lx, bmCeilY - 0.03, lz);
      const glow = new THREE.Mesh(ledGlowGeo, ledStripMat);
      glow.position.set(lx, bmCeilY - 0.055, lz);
      group.add(housing, glow);
    }
  }

  // =========================================================================
  // 6. ILLUMINATED CEILING SIGNS, RED HYDRANT CABINETS & BLUE COLUMN SIGNS
  // =========================================================================
  // Glowing red "[⛔] NO SMOKING AREA [⛔]" ceiling sign (Photos 8, 9, 10)
  const noSmokingGroup = new THREE.Group();
  noSmokingGroup.name = 'UnikomBasementNoSmokingSign';
  // Measured from the reference photo against the people below it: sign spans ≈2.9m..3.5m above the floor
  const nsCenterY = bmFloorY + 3.2;
  const nsRodLen = bmCeilY - (nsCenterY + 0.31);
  noSmokingGroup.position.set(-76.2, nsCenterY, -88.5);
  addBox(noSmokingGroup, 1.92, 0.62, 0.14, 0, 0, 0, darkMetalMat);
  const nsFront = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.86, 0.56)), noSmokingSignMat);
  nsFront.position.z = 0.075;
  const nsBack = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.86, 0.56)), noSmokingSignMat);
  nsBack.position.z = -0.075;
  nsBack.rotation.y = Math.PI;
  addBox(noSmokingGroup, 0.025, nsRodLen, 0.025, -0.72, 0.31 + nsRodLen * 0.5, 0, silverPipeMat);
  addBox(noSmokingGroup, 0.025, nsRodLen, 0.025, 0.72, 0.31 + nsRodLen * 0.5, 0, silverPipeMat);
  noSmokingGroup.add(nsFront, nsBack);
  group.add(noSmokingGroup);

  // Square red/white ceiling NO ENTRY signs (Photos 2 & 6)
  for (const [nx, nz] of [
    [-65.4, -76.5],
    [-66.2, -108.0],
  ] as const) {
    const ne = new THREE.Group();
    const neCenterY = bmFloorY + 3.15;
    const neRodLen = bmCeilY - (neCenterY + 0.27);
    ne.position.set(nx, neCenterY, nz);
    addBox(ne, 0.54, 0.54, 0.12, 0, 0, 0, darkMetalMat);
    const f1 = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.5, 0.5)), noEntrySignMat);
    f1.position.z = 0.064;
    const f2 = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.5, 0.5)), noEntrySignMat);
    f2.position.z = -0.064;
    f2.rotation.y = Math.PI;
    addBox(ne, 0.022, neRodLen, 0.022, 0, 0.27 + neRodLen * 0.5, 0, silverPipeMat);
    ne.add(f1, f2);
    group.add(ne);
  }

  // Red wall-mounted HYDRANT fire cabinets (Photos 5, 9, 10)
  const hydrantGroup = new THREE.Group();
  hydrantGroup.name = 'UnikomBasementHydrant';
  const hydrantSpecs: ReadonlyArray<{ x: number; z: number; rotY: number }> = [
    { x: -67.8, z: -103.52, rotY: 0 },
    { x: -73.2, z: -77.52, rotY: 0 },
    { x: -58.92, z: -85.5, rotY: -Math.PI / 2 },
  ];
  for (const hs of hydrantSpecs) {
    const cab = new THREE.Group();
    cab.position.set(hs.x, bmFloorY + 0.78, hs.z);
    cab.rotation.y = hs.rotY;
    addBox(cab, 0.66, 1.06, 0.22, 0, 0, 0, hydrantRedMat);
    const door = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.62, 1.0)), hydrantDoorMat);
    door.position.z = 0.114;
    cab.add(door);
    hydrantGroup.add(cab);
  }
  group.add(hydrantGroup);

  // Blue column signs ("B1 / NO SMOKING" & "← KELUAR", Photos 9 & 13)
  const mountColumnSign = (
    cx: number,
    cz: number,
    faceDir: 'east' | 'west' | 'south' | 'north',
    mat: THREE.Material
  ) => {
    const plane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.46, 0.68)), mat);
    const off = 0.405;
    const py = bmFloorY + 2.05;
    if (faceDir === 'east') {
      plane.position.set(cx + off, py, cz);
      plane.rotation.y = Math.PI / 2;
    } else if (faceDir === 'west') {
      plane.position.set(cx - off, py, cz);
      plane.rotation.y = -Math.PI / 2;
    } else if (faceDir === 'south') {
      plane.position.set(cx, py, cz + off);
    } else {
      plane.position.set(cx, py, cz - off);
      plane.rotation.y = Math.PI;
    }
    group.add(plane);
  };
  mountColumnSign(-73.2, -78.0, 'east', blueB1Mat);
  mountColumnSign(-73.2, -85.5, 'west', blueB1Mat);
  mountColumnSign(-73.2, -104.0, 'south', blueB1Mat);
  mountColumnSign(-73.2, -104.0, 'west', blueKeluarMat);
  mountColumnSign(-67.8, -112.0, 'south', blueKeluarMat);

  // =========================================================================
  // 7. ZONE A: GLASS-FRONTED WALK-IN "UNIKOM CANTEEN" (Photos 3, 8, 9)
  // =========================================================================
  const canteenGroup = new THREE.Group();
  canteenGroup.name = 'UnikomBasementCanteen';
  // Floor plan ("denah basement"): the canteen is a long room BEYOND the hall's West wall (sx = -94..-86,
  // z = -118.6..-83.3). Its glazed storefront IS the hall's West wall line, with one wide doorway.
  const ct = plan.canteen;
  const ctFrontX = UNIKOM_BASEMENT_MIN_SX;
  const ctW = ctFrontX - ct.minSx; // 8.0m deep
  const ctLen = ct.maxZ - ct.minZ; // 35.3m long
  const ctMidX = (ct.minSx + ctFrontX) * 0.5;
  const ctMidZ = (ct.minZ + ct.maxZ) * 0.5;
  const ctCeilH = 3.2; // dropped ceiling inside the canteen
  // Structural floor + warm cream tile finish, dropped ceiling, outer walls (West, South, North)
  addBox(canteenGroup, ctW + 0.3, 0.16, ctLen + 0.3, ctMidX - 0.15, bmFloorY - 0.08, ctMidZ, floorMat);
  addBox(canteenGroup, ctW - 0.1, 0.04, ctLen - 0.1, ctMidX, bmFloorY + 0.02, ctMidZ, canteenInteriorFloorMat);
  addBox(canteenGroup, ctW, 0.1, ctLen, ctMidX, bmFloorY + ctCeilH + 0.05, ctMidZ, ceilMat);
  // Structural roof slab level with the hall's ceiling slab (closes the room from above)
  addBox(canteenGroup, ctW + 0.3, 0.18, ctLen + 0.3, ctMidX - 0.15, bmCeilY + 0.09, ctMidZ, ceilMat);
  addBox(canteenGroup, 0.3, bmWallH, ctLen + 0.3, ct.minSx - 0.15, bmWallMidY, ctMidZ, whiteWallMat);
  addBox(canteenGroup, ctW + 0.3, bmWallH, 0.3, ctMidX - 0.15, bmWallMidY, ct.maxZ, whiteWallMat);
  addBox(canteenGroup, ctW + 0.3, bmWallH, 0.3, ctMidX - 0.15, bmWallMidY, ct.minZ - 0.1, whiteWallMat);
  // Bright rear backdrop + food stall counter & menu fascia along the far (West) wall
  addBox(canteenGroup, 0.14, 1.4, ctLen - 0.4, ct.minSx + 0.1, bmFloorY + 2.15, ctMidZ, canteenBackGlowMat);
  addBox(canteenGroup, 1.45, 0.96, ctLen - 0.4, ct.minSx + 0.8, bmFloorY + 0.48, ctMidZ, darkWoodMat);
  const menuSpan = (ctLen - 0.8) / 3;
  for (let m = 0; m < 3; m += 1) {
    const menuPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(menuSpan - 0.3, 0.68)), canteenMenuMat);
    menuPlane.position.set(ct.minSx + 1.56, bmFloorY + 2.42, ct.maxZ - 0.4 - (m + 0.5) * menuSpan);
    menuPlane.rotation.y = Math.PI / 2;
    canteenGroup.add(menuPlane);
  }
  // Recessed LED strips in the dropped ceiling
  for (let lz = ct.maxZ - 3.0; lz > ct.minZ + 2.0; lz -= 5.6) {
    addBox(canteenGroup, 4.6, 0.03, 0.16, ctMidX, bmFloorY + ctCeilH - 0.015, lz, ledStripMat);
  }

  // Storefront proportions from the reference photo (same facade plane, Toyota Rush 1.70m in front):
  // 2.30m glazing, ~0.60m light slatted blind band, then a tall dark wood fascia up to the slab.
  const canteenGlassH = 2.3;
  const canteenBlindH = 0.6;
  const canteenDoorH = 2.45;
  const canteenHeaderH = bmWallH - canteenDoorH;
  const ctDoorMidZ = (ct.doorMinZ + ct.doorMaxZ) * 0.5;
  const ctDoorW = ct.doorMaxZ - ct.doorMinZ; // 5.6m wide doorway (plan)
  // Warm teak wood-slat entrance portal + glowing "UNIKOM — canteen —" sign over the doorway
  addBox(canteenGroup, 0.26, bmWallH, 0.42, ctFrontX, bmWallMidY, ct.doorMaxZ, warmWoodMat);
  addBox(canteenGroup, 0.26, bmWallH, 0.42, ctFrontX, bmWallMidY, ct.doorMinZ, warmWoodMat);
  addBox(canteenGroup, 0.28, canteenHeaderH, ctDoorW + 0.42, ctFrontX, bmCeilY - canteenHeaderH * 0.5, ctDoorMidZ, warmWoodMat);
  const canteenSignFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.32, 0.88)), canteenSignMat);
  canteenSignFace.position.set(ctFrontX + 0.16, bmFloorY + canteenDoorH + 0.62, ctDoorMidZ);
  canteenSignFace.rotation.y = Math.PI / 2;
  canteenGroup.add(canteenSignFace);

  // Glazed bays: South of the doorway (up to the lift core) and North of it (up to the corner stairwell)
  const ctStairWallZ = UNIKOM_BASEMENT_STAIR_BOUNDS.lowerMaxZ + 0.3; // solid wall behind the North-West stairs
  const ctBays: ReadonlyArray<readonly [number, number]> = [
    [ct.maxZ - 0.15, ct.doorMaxZ + 0.21],
    [ct.doorMinZ - 0.21, ctStairWallZ],
  ];
  const canteenFasciaH = bmWallH - canteenGlassH - canteenBlindH;
  const addCanteenGlassBay = (zCenter: number, spanZ: number) => {
    const glassH = canteenGlassH;
    const glassY = bmFloorY + glassH * 0.5;
    // Light slatted blind band + dark horizontal wood-louver fascia above the glazing
    addBox(canteenGroup, 0.2, canteenBlindH, spanZ, ctFrontX, bmFloorY + canteenGlassH + canteenBlindH * 0.5, zCenter, warmWoodMat);
    addBox(canteenGroup, 0.24, canteenFasciaH, spanZ, ctFrontX, bmCeilY - canteenFasciaH * 0.5, zCenter, darkWoodMat);
    // Aluminum-mullioned storefront glazing + twin horizontal frosted privacy stripes (Photos 8 & 9!)
    addBox(canteenGroup, 0.06, glassH, spanZ, ctFrontX, glassY, zCenter, canteenGlassMat);
    addBox(canteenGroup, 0.09, 0.08, spanZ, ctFrontX, bmFloorY + 0.04, zCenter, silverPipeMat);
    addBox(canteenGroup, 0.09, 0.08, spanZ, ctFrontX, bmFloorY + glassH, zCenter, silverPipeMat);
    addBox(canteenGroup, 0.075, 0.09, spanZ, ctFrontX, bmFloorY + 0.88, zCenter, frostedStripeMat);
    addBox(canteenGroup, 0.075, 0.09, spanZ, ctFrontX, bmFloorY + 1.18, zCenter, frostedStripeMat);
    const mullions = Math.max(2, Math.round(spanZ / 1.45));
    for (let i = 0; i <= mullions; i += 1) {
      const mz = zCenter - spanZ * 0.5 + (i / mullions) * spanZ;
      addBox(canteenGroup, 0.09, glassH, 0.06, ctFrontX, glassY, mz, silverPipeMat);
    }
  };
  for (const [zA, zB] of ctBays) addCanteenGlassBay((zA + zB) * 0.5, Math.abs(zA - zB));
  // Solid two-tone wall behind the corner stairwell
  {
    const solidLen = ctStairWallZ - UNIKOM_BASEMENT_MIN_Z;
    addTwoToneWall(canteenGroup, 0.3, solidLen, ctFrontX, UNIKOM_BASEMENT_MIN_Z + solidLen * 0.5);
  }

  // Wooden communal dining tables with slatted benches visible through the storefront glass (Photo 8)
  const addCanteenTable = (tx: number, tz: number) => {
    addBox(canteenGroup, 1.55, 0.07, 0.78, tx, bmFloorY + 0.76, tz, warmWoodMat);
    addBox(canteenGroup, 0.08, 0.74, 0.68, tx - 0.65, bmFloorY + 0.37, tz, darkMetalMat);
    addBox(canteenGroup, 0.08, 0.74, 0.68, tx + 0.65, bmFloorY + 0.37, tz, darkMetalMat);
    for (const dz of [-0.56, 0.56]) {
      addBox(canteenGroup, 1.45, 0.06, 0.28, tx, bmFloorY + 0.44, tz + dz, darkWoodMat);
      addBox(canteenGroup, 0.06, 0.42, 0.24, tx - 0.58, bmFloorY + 0.21, tz + dz, darkMetalMat);
      addBox(canteenGroup, 0.06, 0.42, 0.24, tx + 0.58, bmFloorY + 0.21, tz + dz, darkMetalMat);
    }
  };
  addCanteenTable(ctFrontX - 2.3, ct.maxZ - 1.9);
  for (let tz = ct.doorMinZ - 2.4; tz > ct.minZ + 1.6; tz -= 2.7) addCanteenTable(ctFrontX - 2.3, tz);
  for (let tz = ct.doorMinZ - 3.75; tz > ct.minZ + 1.6; tz -= 5.4) addCanteenTable(ctFrontX - 4.9, tz);

  // Orange traffic cone helper (rope line, exit gate)
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.6, 10));
  const coneCollarGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.096, 0.12, 10));
  const addTrafficCone = (parent: THREE.Object3D, x: number, z: number) => {
    const cg = new THREE.Group();
    cg.position.set(x, bmFloorY, z);
    addBox(cg, 0.34, 0.04, 0.34, 0, 0.02, 0, darkMetalMat);
    const body = new THREE.Mesh(coneGeo, coneOrangeMat);
    body.position.y = 0.33;
    const collar = new THREE.Mesh(coneCollarGeo, paintWhiteMat);
    collar.position.y = 0.39;
    cg.add(body, collar);
    parent.add(cg);
  };
  group.add(canteenGroup);

  // =========================================================================
  // 8. ZONE B: MARBLE ELEVATOR LOBBY — LIFT 4 & LIFT 5 (Photos 6, 9, 12)
  // =========================================================================
  const liftLobbyGroup = new THREE.Group();
  liftLobbyGroup.name = 'UnikomBasementLiftLobby';
  // Dimensions measured from the annotated reference photo (2.10m lift door & ~1.6m passengers as scale):
  // the two dark-marble portals (2.30m wide x 3.05m tall, 0.50m apart) fill a 5.10m niche between a South
  // return wall and a North pilaster; cream marble runs full height above them.
  const liftNicheMidZ = -92.7;
  const liftNicheW = 5.1;
  const liftPortalW = 2.3;
  const liftPortalH = 3.05;
  const liftRecessW = 1.5;
  const liftRecessH = 2.5;
  const liftFrameW = 1.3;
  const liftFrameH = 2.3;
  const liftDoorW = 1.0;
  const liftDoorH = 2.1;
  // Slightly raised glossy marble apron in front of the lifts with a dark curb edge (sx = -80.9..-79.4)
  addBox(liftLobbyGroup, 1.5, 0.05, liftNicheW, -80.15, bmFloorY + 0.025, liftNicheMidZ, creamMarbleMat);
  addBox(liftLobbyGroup, 0.08, 0.05, liftNicheW, -79.38, bmFloorY + 0.025, liftNicheMidZ, darkMarbleMat);
  // Cream marble core wall (full 9.6m), South return wall (photo left) & North pilaster (photo right)
  addBox(liftLobbyGroup, 0.24, bmWallH, 9.6, -80.85, bmWallMidY, -92.8, creamMarbleMat);
  addBox(liftLobbyGroup, 1.2, bmWallH, 0.24, -80.25, bmWallMidY, liftNicheMidZ + liftNicheW * 0.5 + 0.12, creamMarbleMat);
  addBox(liftLobbyGroup, 0.6, bmWallH, 0.5, -80.55, bmWallMidY, liftNicheMidZ - liftNicheW * 0.5 - 0.25, creamMarbleMat);

  // Twin recessed Dark-Brown Emperador Marble elevator portals (LIFT 4 South/left, LIFT 5 North/right)
  const liftOffsetZ = (liftNicheW - liftPortalW) * 0.5; // 1.40m -> portals flush with both niche edges, 0.50m apart
  const liftSpecs: ReadonlyArray<{ z: number; headerMat: THREE.Material }> = [
    { z: liftNicheMidZ + liftOffsetZ, headerMat: lift4Mat },
    { z: liftNicheMidZ - liftOffsetZ, headerMat: lift5Mat },
  ];
  const liftPostW = (liftPortalW - liftRecessW) * 0.5;
  for (const ls of liftSpecs) {
    // Dark brown emperador marble portal surround: two piers + tall header carrying the lift signs
    for (const side of [-1, 1]) {
      addBox(
        liftLobbyGroup,
        0.26,
        liftRecessH,
        liftPostW,
        -80.72,
        bmFloorY + liftRecessH * 0.5,
        ls.z + side * (liftRecessW + liftPostW) * 0.5,
        darkMarbleMat
      );
    }
    addBox(
      liftLobbyGroup,
      0.26,
      liftPortalH - liftRecessH,
      liftPortalW,
      -80.72,
      bmFloorY + (liftPortalH + liftRecessH) * 0.5,
      ls.z,
      darkMarbleMat
    );
    // Dark recess reveal behind the stainless frame
    addBox(liftLobbyGroup, 0.06, liftRecessH, liftRecessW, -80.75, bmFloorY + liftRecessH * 0.5, ls.z, darkMarbleMat);
    // Brushed stainless steel door frame (jambs + head) around the 1.00m x 2.10m centre-opening doors
    const jambW = (liftFrameW - liftDoorW) * 0.5;
    for (const side of [-1, 1]) {
      addBox(
        liftLobbyGroup,
        0.08,
        liftFrameH,
        jambW,
        -80.69,
        bmFloorY + liftFrameH * 0.5,
        ls.z + side * (liftDoorW + jambW) * 0.5,
        liftDoorSteelMat
      );
    }
    addBox(
      liftLobbyGroup,
      0.08,
      liftFrameH - liftDoorH,
      liftDoorW,
      -80.69,
      bmFloorY + (liftFrameH + liftDoorH) * 0.5,
      ls.z,
      liftDoorSteelMat
    );
    addBox(liftLobbyGroup, 0.04, liftDoorH, liftDoorW, -80.71, bmFloorY + liftDoorH * 0.5, ls.z, liftDoorSteelMat);
    addBox(liftLobbyGroup, 0.05, liftDoorH, 0.02, -80.705, bmFloorY + liftDoorH * 0.5, ls.z, darkMetalMat);
    // Small blue "LIFT 4" / "LIFT 5" plate with the green "LIFT TURUN" plate right below it, on the marble header
    const hPlate = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.34, 0.11)), ls.headerMat);
    hPlate.position.set(-80.585, bmFloorY + 2.86, ls.z);
    hPlate.rotation.y = Math.PI / 2;
    liftLobbyGroup.add(hPlate);
    const turunPlate = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.42, 0.15)), liftTurunMat);
    turunPlate.position.set(-80.585, bmFloorY + 2.66, ls.z);
    turunPlate.rotation.y = Math.PI / 2;
    liftLobbyGroup.add(turunPlate);
  }
  // Central brushed-steel elevator call panel on the cream marble strip between LIFT 4 & LIFT 5 (centre 1.28m)
  addBox(liftLobbyGroup, 0.06, 0.56, 0.22, -80.7, bmFloorY + 1.28, liftNicheMidZ, liftDoorSteelMat);
  addBox(liftLobbyGroup, 0.08, 0.12, 0.14, -80.68, bmFloorY + 1.44, liftNicheMidZ, valveBlueMat);
  // Small red/white fire-safety notice above the call panel
  addBox(liftLobbyGroup, 0.03, 0.16, 0.16, -80.715, bmFloorY + 1.72, liftNicheMidZ, hydrantRedMat);
  // Floor plan: the LIFT 4 / LIFT 5 core sits on the West wall SOUTH of the canteen (z = -83.1..-73.5), doors facing East.
  // The lobby was modelled around z = -92.7 / wall plane sx = -80.85; move the whole group into its plan position.
  liftLobbyGroup.position.set(plan.liftLobby.maxSx - 0.2 - -80.85, 0, (plan.liftLobby.minZ + plan.liftLobby.maxZ) * 0.5 - -92.8);
  group.add(liftLobbyGroup);
  // Close the shaft volume behind the lift wall at both ends
  {
    const coreDepth = plan.liftLobby.maxSx - 0.2 - UNIKOM_BASEMENT_MIN_SX;
    for (const cz of [plan.liftLobby.maxZ, plan.liftLobby.minZ]) {
      addBox(group, coreDepth, bmWallH, 0.24, UNIKOM_BASEMENT_MIN_SX + coreDepth * 0.5, bmWallMidY, cz, creamMarbleMat);
    }
  }

  // =========================================================================
  // 9. ZONE C: WALKABLE TWO-TONE TILED SWITCHBACK STAIRCASE (Photos 9, 11, 14)
  // =========================================================================
  const stairGroup = new THREE.Group();
  stairGroup.name = 'UnikomBasementStaircase';
  const sb = UNIKOM_BASEMENT_STAIR_BOUNDS;
  const midLandingY = SW_Y + sb.midOffsetY;

  // Outer stairwell enclosure walls (South & North)
  addBox(stairGroup, 6.0, bmWallH, 0.22, -82.8, bmWallMidY, sb.lowerMaxZ + 0.15, whiteWallMat);
  addBox(stairGroup, 6.0, bmWallH, 0.22, -82.8, bmWallMidY, sb.upperMinZ - 0.18, whiteWallMat);

  // Lower Flight (12 steps climbing West from sx = -79.8 -> -84.0, z = -100.8..-98.2)
  const lowerSteps = 12;
  const lowerSpanX = sb.maxSx - sb.midLandingMaxSx;
  const lowerStepW = lowerSpanX / lowerSteps;
  const lowerRise = (midLandingY - bmFloorY) / lowerSteps;
  const lowerCenterZ = (sb.lowerMinZ + sb.lowerMaxZ) * 0.5;
  const lowerWidthZ = sb.lowerMaxZ - sb.lowerMinZ;
  for (let i = 0; i < lowerSteps; i += 1) {
    const sxStep = sb.maxSx - (i + 0.5) * lowerStepW;
    const stepTopY = bmFloorY + (i + 1) * lowerRise;
    const stepH = stepTopY - bmFloorY;
    // Cream-beige ceramic center tread + warm wood-brown border tiles (Photos 11 & 14!)
    addBox(stairGroup, lowerStepW + 0.01, stepH, lowerWidthZ - 0.44, sxStep, bmFloorY + stepH * 0.5, lowerCenterZ, stairCenterTileMat);
    addBox(stairGroup, lowerStepW + 0.01, stepH, 0.22, sxStep, bmFloorY + stepH * 0.5, sb.lowerMinZ + 0.11, stairBorderTileMat);
    addBox(stairGroup, lowerStepW + 0.01, stepH, 0.22, sxStep, bmFloorY + stepH * 0.5, sb.lowerMaxZ - 0.11, stairBorderTileMat);
  }

  // West Mid-Landing (flat at midLandingY)
  const midW = sb.midLandingMaxSx - sb.minSx;
  const midX = (sb.minSx + sb.midLandingMaxSx) * 0.5;
  const midD = sb.lowerMaxZ - sb.upperMinZ;
  const midZ = (sb.lowerMaxZ + sb.upperMinZ) * 0.5;
  addBox(stairGroup, midW, 0.18, midD - 0.44, midX, midLandingY - 0.09, midZ, stairCenterTileMat);
  addBox(stairGroup, midW, 0.18, 0.22, midX, midLandingY - 0.09, sb.upperMinZ + 0.11, stairBorderTileMat);
  addBox(stairGroup, midW, 0.18, 0.22, midX, midLandingY - 0.09, sb.lowerMaxZ - 0.11, stairBorderTileMat);

  // Upper Flight (12 steps climbing East from sx = -84.0 -> -79.8, z = -104.4..-101.6; 16.4cm risers like the lower flight)
  const upperSteps = 12;
  const upperStepW = lowerSpanX / upperSteps;
  const upperRise = (SW_Y - midLandingY) / upperSteps;
  const upperCenterZ = (sb.upperMinZ + sb.upperMaxZ) * 0.5;
  const upperWidthZ = sb.upperMaxZ - sb.upperMinZ;
  for (let i = 0; i < upperSteps; i += 1) {
    const sxStep = sb.midLandingMaxSx + (i + 0.5) * upperStepW;
    const stepTopY = midLandingY + (i + 1) * upperRise;
    addBox(stairGroup, upperStepW + 0.01, 0.16, upperWidthZ - 0.44, sxStep, stepTopY - 0.08, upperCenterZ, stairCenterTileMat);
    addBox(stairGroup, upperStepW + 0.01, 0.16, 0.22, sxStep, stepTopY - 0.08, sb.upperMinZ + 0.11, stairBorderTileMat);
    addBox(stairGroup, upperStepW + 0.01, 0.16, 0.22, sxStep, stepTopY - 0.08, sb.upperMaxZ - 0.11, stairBorderTileMat);
  }

  // 3-Bar Brushed Stainless Steel Tubular Handrails along center spine & outer edge (Photos 11 & 14)
  const addHandrailRun = (
    pStart: THREE.Vector3,
    pEnd: THREE.Vector3,
    stanchions: number
  ) => {
    const dir = new THREE.Vector3().subVectors(pEnd, pStart);
    const len = dir.length();
    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
    for (const hOff of [0.92, 0.62, 0.34]) {
      const bar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(hOff > 0.8 ? 0.024 : 0.014, hOff > 0.8 ? 0.024 : 0.014, len, 8)),
        silverPipeMat
      );
      bar.position.copy(pStart).add(pEnd).multiplyScalar(0.5);
      bar.position.y += hOff;
      bar.quaternion.copy(quat);
      stairGroup.add(bar);
    }
    for (let s = 0; s <= stanchions; s += 1) {
      const t = s / stanchions;
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.94, 6)), silverPipeMat);
      post.position.lerpVectors(pStart, pEnd, t);
      post.position.y += 0.47;
      stairGroup.add(post);
    }
  };
  addHandrailRun(
    new THREE.Vector3(sb.maxSx, bmFloorY, sb.lowerMinZ - 0.15),
    new THREE.Vector3(sb.midLandingMaxSx, midLandingY, sb.lowerMinZ - 0.15),
    4
  );
  addHandrailRun(
    new THREE.Vector3(sb.midLandingMaxSx, midLandingY, sb.upperMaxZ + 0.15),
    new THREE.Vector3(sb.maxSx, SW_Y, sb.upperMaxZ + 0.15),
    4
  );
  group.add(stairGroup);

  // =========================================================================
  // 10. ZONE D: OPEN-AIR ARTIFICIAL ROCK CLIFF GARDEN LIGHTWELL (Photo 7)
  // =========================================================================
  const lightwellGroup = new THREE.Group();
  lightwellGroup.name = 'UnikomBasementRockLightwell';
  // Low concrete parapet curb + planter bed along East rim (sx = -58.6, z = -86.0..-72.0)
  addBox(lightwellGroup, 0.32, 0.74, 14.0, -58.6, bmFloorY + 0.37, -79.0, grayWallMat);
  addBox(lightwellGroup, 0.72, 0.34, 13.8, -58.12, bmFloorY + 0.17, -79.0, grayWallMat);
  // Sculpted artificial dark volcanic rock cliff wall recessed just East of parapet (sx = -57.25, strictly y <= SW_Y - 0.08!)
  const cliffH = bmWallH - 0.16;
  addBox(lightwellGroup, 0.45, cliffH, 14.2, -57.22, bmFloorY + cliffH * 0.5, -79.0, rockCliffMat);
  // Bright daylight sky lightwell glow panel overhead
  addBox(lightwellGroup, 1.5, 0.08, 13.8, -57.95, bmCeilY + 0.02, -79.0, lightwellSkyMat);
  // Sculpted rock ledges & tropical bushes/bonsai growing along cliff wall & planter bed (Photo 7)
  const cliffRng = createRng(9047);
  const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(0.45, 1));
  const bushGeo = trackGeo(new THREE.IcosahedronGeometry(0.36, 1));
  for (let i = 0; i < 14; i += 1) {
    const rz = -72.8 - i * 0.96;
    // Ledges & shrubs climb the full ~4m cliff (Photo: planted rock tiers rise well above head height)
    const ry = bmFloorY + 0.7 + (i % 4) * 0.84;
    const ledge = new THREE.Mesh(boulderGeo, rockCliffMat);
    ledge.position.set(-57.58, ry, rz);
    ledge.scale.set(0.7, 0.55, 1.35 + cliffRng() * 0.5);
    lightwellGroup.add(ledge);

    const bush = new THREE.Mesh(bushGeo, i % 2 === 0 ? foliageBrightMat : foliageDarkMat);
    bush.position.set(-57.76, ry + 0.32, rz);
    bush.scale.set(0.85, 0.65, 1.15 + cliffRng() * 0.4);
    lightwellGroup.add(bush);

    // Planter bed low croton shrubs
    if (i % 2 === 0) {
      const croton = new THREE.Mesh(bushGeo, i % 4 === 0 ? crotonRedMat : foliageDarkMat);
      croton.position.set(-58.12, bmFloorY + 0.48, rz);
      croton.scale.set(0.55, 0.52, 0.65);
      lightwellGroup.add(croton);
    }
  }
  group.add(lightwellGroup);

  // =========================================================================
  // 11. ZONE E: B1 EXIT BARRIER GATE BOOTH (← KELUAR, Photos 5 & 13)
  // =========================================================================
  const exitGateGroup = new THREE.Group();
  exitGateGroup.name = 'UnikomBasementExitGate';
  // Yellow automatic barrier pedestal #1 (active main exit lane z = -114.9, boom raised OPEN so cars drive smoothly out!)
  addBox(exitGateGroup, 0.42, 1.06, 0.42, -69.5, bmFloorY + 0.53, -116.75, gateYellowMat);
  addBox(exitGateGroup, 0.45, 0.14, 0.45, -69.5, bmFloorY + 1.08, -116.75, darkMetalMat);
  const openBoom = addBox(exitGateGroup, 0.08, 0.09, 2.75, -69.5, bmFloorY + 1.88, -116.1, boomArmMat);
  openBoom.rotation.x = -1.16; // Raised ~66° OPEN!

  // Yellow automatic barrier pedestal #2 (secondary lane closed + cone + tap-card post + attendant desk, Photo 13!)
  addBox(exitGateGroup, 0.42, 1.06, 0.42, -69.5, bmFloorY + 0.53, -118.4, gateYellowMat);
  addBox(exitGateGroup, 0.45, 0.14, 0.45, -69.5, bmFloorY + 1.08, -118.4, darkMetalMat);
  addBox(exitGateGroup, 0.08, 0.09, 1.45, -69.5, bmFloorY + 0.92, -117.65, boomArmMat);
  // Blue RFID tap-card post & small attendant desk
  addBox(exitGateGroup, 0.16, 1.12, 0.16, -71.2, bmFloorY + 0.56, -116.95, valveBlueMat);
  addBox(exitGateGroup, 1.15, 0.76, 0.65, -70.6, bmFloorY + 0.38, -118.0, darkWoodMat);
  addTrafficCone(exitGateGroup, -68.9, -117.5);
  group.add(exitGateGroup);

  // =========================================================================
  // 12. PAINTED PARKING BAYS, WHEEL STOPPERS & 10 DRIVABLE GLB CAR SLOTS
  // =========================================================================
  const baySpecs: ReadonlyArray<{
    sx: number;
    z: number;
    rotY: number;
    variant: OpenSourceCarVariant;
    bodyHex: number;
    targetLength: number;
  }> = [
    // East-wall row from the floor plan: 10 bays at 2.7m pitch, cars along X with the nose (or tail) at the wall
    ...(
      [
        ['SUV', 0xf1f5f9, 4.35, 1],
        ['HATCHBACK', 0x374151, 4.05, -1],
        ['SEDAN', 0x1e3a8a, 4.25, 1],
        ['MPV', 0xcbd5e1, 4.32, 1],
        ['SUV', 0x111827, 4.38, -1],
        ['HATCHBACK', 0x1d4ed8, 4.02, 1],
        ['MPV', 0xe2e8f0, 4.32, 1],
        ['SEDAN', 0x18181b, 4.25, -1],
        ['SUV', 0x94a3b8, 4.36, 1],
        ['HATCHBACK', 0x991b1b, 4.04, 1],
      ] as const
    ).map(([variant, bodyHex, targetLength, dir], i) => ({
      sx: plan.parkingRow.sx,
      z: plan.parkingRow.zs[i],
      rotY: (dir * Math.PI) / 2,
      variant,
      bodyHex,
      targetLength,
    })),
  ];

  // Painted yellow bay stripes & rubber black-yellow wheel stoppers
  const stopperGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.13, 1.55));
  for (const bs of baySpecs) {
    addBox(group, 4.5, 0.012, 0.09, bs.sx + 0.05, bmFloorY + 0.008, bs.z - 1.35, paintYellowMat);
    addBox(group, 4.5, 0.012, 0.09, bs.sx + 0.05, bmFloorY + 0.008, bs.z + 1.35, paintYellowMat);
    const stopper = new THREE.Mesh(stopperGeo, hazardHorizMat);
    stopper.position.set(bs.sx + 1.72, bmFloorY + 0.065, bs.z);
    group.add(stopper);
  }
  // White directional driving lane dashes: entry lane along the East side, exit lane along the West side
  for (let lz = -72.0; lz >= -109.0; lz -= 4.2) {
    // East lane dashes start past the interior South IN ramp foot (z = -74.0) and skip the entry gate
    if (lz < southRamp.bottomZ - 1.0 && Math.abs(lz - plan.entryGate.z) > 1.6) {
      addBox(group, 0.12, 0.012, 1.8, plan.eastLaneSx, bmFloorY + 0.008, lz, paintWhiteMat);
    }
    addBox(group, 0.12, 0.012, 1.8, plan.westLaneSx, bmFloorY + 0.008, lz, paintWhiteMat);
  }

  // Build lightweight fallback silhouettes wrapped in carRoot for OpenSourceCarLoader GLB upgrade
  const carSlots: SmartBasementCarSlot[] = [];
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.22, 10));
  wheelGeo.rotateZ(Math.PI / 2);
  const carGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.18, metalness: 0.55 })
  );

  // Dedicated container for the underground parked cars so the street builder can cull them as one unit while the
  // player is nowhere near a B1 opening (they are fully occluded underground). carRoot.visible stays reserved for
  // the drivable "taken" state in OpenSourceCarLoader.
  const parkedCarsGroup = new THREE.Group();
  parkedCarsGroup.name = UNIKOM_BASEMENT_PARKED_CARS_GROUP_NAME;
  group.add(parkedCarsGroup);

  for (let i = 0; i < baySpecs.length; i += 1) {
    const spec = baySpecs[i];
    const carRoot = new THREE.Group();
    carRoot.name = `UnikomBasementParkedCar_${i + 1}`;
    carRoot.position.set(spec.sx, bmFloorY, spec.z);
    carRoot.rotation.y = spec.rotY;

    const fallbackGroup = new THREE.Group();
    const paintMat = trackMat(
      new THREE.MeshStandardMaterial({ color: spec.bodyHex, roughness: 0.3, metalness: 0.42 })
    );
    addBox(fallbackGroup, 1.76, 0.62, spec.targetLength * 0.94, 0, 0.58, 0, paintMat);
    addBox(fallbackGroup, 1.54, 0.52, spec.targetLength * 0.48, 0, 1.12, -0.14, paintMat);
    addBox(fallbackGroup, 1.58, 0.42, spec.targetLength * 0.43, 0, 1.12, -0.14, carGlassMat);
    for (const wx of [-0.82, 0.82]) {
      for (const wz of [-1.26, 1.26]) {
        const w = new THREE.Mesh(wheelGeo, darkMetalMat);
        w.position.set(wx, 0.31, wz);
        fallbackGroup.add(w);
      }
    }
    carRoot.add(fallbackGroup);
    parkedCarsGroup.add(carRoot);

    carSlots.push({
      carRoot,
      fallbackGroup,
      variant: spec.variant,
      bodyHex: spec.bodyHex,
      targetLength: spec.targetLength,
    });
  }

  // =========================================================================
  // 12B. FLOOR-PLAN ELEMENTS ("denah basement"): South-wall lift + room, North lift, wall block, rope-and-cone
  //      line, two-lane boom gate, entry boom gate, marked two-way central cross-aisle, generator room sign
  // =========================================================================
  const planGroup = new THREE.Group();
  planGroup.name = 'UnikomBasementPlanElements';
  const liftPlainTex = trackTex(createLiftHeaderTexture('LIFT', false));
  const liftPlainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: liftPlainTex ?? undefined,
      emissive: new THREE.Color(0x93c5fd),
      emissiveMap: liftPlainTex ?? null,
      emissiveIntensity: 0.78,
      roughness: 0.25,
    })
  );
  const gensetTex = trackTex(createLiftHeaderTexture('R. GENSET', false));
  const gensetMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: gensetTex ?? undefined, roughness: 0.4 })
  );
  /** Single lift front (1.9m x 2.6m dark marble surround, 1.0m x 2.1m steel doors, small LIFT plate). */
  const addSingleLiftFront = (cx: number, cz: number, facing: 'north' | 'west') => {
    const g = new THREE.Group();
    g.position.set(cx, bmFloorY, cz);
    // Local frame: front faces local +Z, width along local X
    g.rotation.y = facing === 'north' ? Math.PI : -Math.PI / 2;
    addBox(g, 0.45, 2.3, 0.12, -0.725, 1.15, 0.06, darkMarbleMat);
    addBox(g, 0.45, 2.3, 0.12, 0.725, 1.15, 0.06, darkMarbleMat);
    addBox(g, 1.9, 0.3, 0.12, 0, 2.45, 0.06, darkMarbleMat);
    addBox(g, 1.0, 2.1, 0.04, 0, 1.05, 0.03, liftDoorSteelMat);
    addBox(g, 0.02, 2.1, 0.05, 0, 1.05, 0.035, darkMetalMat);
    addBox(g, 1.0, 0.2, 0.05, 0, 2.2, 0.03, liftDoorSteelMat);
    const plate = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.34, 0.12)), liftPlainMat);
    plate.position.set(0, 2.45, 0.125);
    g.add(plate);
    // Call button panel beside the door
    addBox(g, 0.14, 0.3, 0.04, 1.12, 1.25, 0.02, liftDoorSteelMat);
    planGroup.add(g);
  };

  // South-wall core between the Miracle steps and the entry ramp: single lift (West) + room (East)
  {
    const sc = plan.southCore;
    const southFace = UNIKOM_BASEMENT_MAX_Z - 0.15;
    const depth = southFace - sc.minZ;
    const midZ = (southFace + sc.minZ) * 0.5;
    const liftW = sc.splitSx - sc.minSx;
    addBox(planGroup, liftW, bmWallH, depth, (sc.minSx + sc.splitSx) * 0.5, bmWallMidY, midZ, creamMarbleMat);
    addSingleLiftFront((sc.minSx + sc.splitSx) * 0.5, sc.minZ, 'north');
    addTwoToneWall(planGroup, sc.maxSx - sc.splitSx, depth, (sc.splitSx + sc.maxSx) * 0.5, midZ);
    // Blue-gray room door on the North face
    const roomMidX = (sc.splitSx + sc.maxSx) * 0.5;
    addBox(planGroup, 0.92, 1.88, 0.08, roomMidX, bmFloorY + 0.94, sc.minZ - 0.02, darkMetalMat);
    addBox(planGroup, 0.84, 1.8, 0.06, roomMidX, bmFloorY + 0.92, sc.minZ - 0.05, utilityDoorMat);
  }

  // Single lift core beside the exit (absorbs the column at sx = -73.2, z = -112), door facing West
  {
    const nl = plan.northLift;
    addBox(
      planGroup,
      nl.maxSx - nl.minSx,
      bmWallH,
      nl.maxZ - nl.minZ,
      (nl.minSx + nl.maxSx) * 0.5,
      bmWallMidY,
      (nl.minZ + nl.maxZ) * 0.5,
      creamMarbleMat
    );
    addSingleLiftFront(nl.minSx, (nl.minZ + nl.maxZ) * 0.5, 'west');
  }

  // Free-standing wall block ("tembok") in front of the canteen
  {
    const wb = plan.wallBlock;
    addTwoToneWall(planGroup, wb.maxSx - wb.minSx, wb.maxZ - wb.minZ, (wb.minSx + wb.maxSx) * 0.5, (wb.minZ + wb.maxZ) * 0.5);
  }

  // Rope-and-cone line ("tali dan cone") separating the pedestrian zone from the vehicle area
  {
    const rl = plan.ropeLine;
    const len = rl.maxZ - rl.minZ;
    const cones = 13;
    for (let i = 0; i < cones; i += 1) addTrafficCone(planGroup, rl.sx, rl.maxZ - (i / (cones - 1)) * len);
    addBox(planGroup, 0.025, 0.025, len, rl.sx, bmFloorY + 0.56, (rl.minZ + rl.maxZ) * 0.5, paintYellowMat);
  }

  // Two-lane boom gate at the South end of the rope line (plan: red bar on two posts, three lane lines)
  {
    const lg = plan.laneGate;
    const midZ = (lg.minZ + lg.maxZ) * 0.5;
    for (const pz of [lg.maxZ, midZ, lg.minZ]) {
      addBox(planGroup, 0.4, 1.06, 0.4, lg.boomSx, bmFloorY + 0.53, pz, gateYellowMat);
      addBox(planGroup, 0.43, 0.12, 0.43, lg.boomSx, bmFloorY + 1.12, pz, darkMetalMat);
      addBox(planGroup, lg.eastSx - lg.boomSx - 0.2, 0.012, 0.1, (lg.boomSx + 0.2 + lg.eastSx) * 0.5, bmFloorY + 0.008, pz, paintYellowMat);
    }
    const armLen = (lg.maxZ - lg.minZ) * 0.5 - 0.3;
    addBox(planGroup, 0.08, 0.09, armLen, lg.boomSx, bmFloorY + 0.95, lg.maxZ - 0.2 - armLen * 0.5, boomArmMat);
    addBox(planGroup, 0.08, 0.09, armLen, lg.boomSx, bmFloorY + 0.95, lg.minZ + 0.2 + armLen * 0.5, boomArmMat);
  }

  // Entry boom gate across the entry lane: a ticket machine on each side, both arms raised
  {
    const eg = plan.entryGate;
    for (const [mx, dir] of [
      [eg.westSx, 1],
      [eg.eastSx, -1],
    ] as const) {
      addBox(planGroup, 0.42, 1.06, 0.42, mx, bmFloorY + 0.53, eg.z, gateYellowMat);
      addBox(planGroup, 0.45, 0.14, 0.45, mx, bmFloorY + 1.08, eg.z, darkMetalMat);
      const arm = addBox(planGroup, 1.55, 0.09, 0.08, mx + dir * 0.34, bmFloorY + 1.72, eg.z, boomArmMat);
      arm.rotation.z = dir * 1.16;
    }
  }

  // Marked two-way central cross-aisle (plan: rectangle split in two with opposite arrows)
  {
    const cl = plan.centralLanes;
    const lenX = cl.maxSx - cl.minSx;
    const lenZ = cl.maxZ - cl.minZ;
    const midX = (cl.minSx + cl.maxSx) * 0.5;
    const y = bmFloorY + 0.008;
    addBox(planGroup, lenX, 0.012, 0.12, midX, y, cl.maxZ, paintWhiteMat);
    addBox(planGroup, lenX, 0.012, 0.12, midX, y, cl.minZ, paintWhiteMat);
    addBox(planGroup, 0.12, 0.012, lenZ, cl.minSx, y, (cl.minZ + cl.maxZ) * 0.5, paintWhiteMat);
    addBox(planGroup, 0.12, 0.012, lenZ, cl.maxSx, y, (cl.minZ + cl.maxZ) * 0.5, paintWhiteMat);
    addBox(planGroup, lenX, 0.012, 0.1, midX, y, cl.midZ, paintYellowMat);
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(-2.0, -0.3);
    arrowShape.lineTo(0.6, -0.3);
    arrowShape.lineTo(0.6, -0.8);
    arrowShape.lineTo(2.0, 0);
    arrowShape.lineTo(0.6, 0.8);
    arrowShape.lineTo(0.6, 0.3);
    arrowShape.lineTo(-2.0, 0.3);
    arrowShape.closePath();
    const arrowGeo = trackGeo(new THREE.ShapeGeometry(arrowShape));
    arrowGeo.rotateX(-Math.PI / 2);
    // South lane: traffic heads East (plan "down"); North lane: traffic heads West (plan "up")
    const southArrow = new THREE.Mesh(arrowGeo, paintWhiteMat);
    southArrow.position.set(midX, bmFloorY + 0.012, (cl.maxZ + cl.midZ) * 0.5);
    const northArrow = new THREE.Mesh(arrowGeo, paintWhiteMat);
    northArrow.position.set(midX, bmFloorY + 0.012, (cl.minZ + cl.midZ) * 0.5);
    northArrow.rotation.y = Math.PI;
    planGroup.add(southArrow, northArrow);
  }

  // Generator room ("ruang genset") behind the East wall beside the entry: name plate above its door
  {
    const plate = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.86, 0.3)), gensetMat);
    plate.position.set(-58.84, utilDoorBaseY + 2.08, -69.5);
    plate.rotation.y = -Math.PI / 2;
    planGroup.add(plate);
  }
  group.add(planGroup);

  // =========================================================================
  // 13. PERFORMANCE-BUDGETED 3-ZONE INTERIOR POINT LIGHTS (Zero Shadows = 60 FPS)
  // =========================================================================
  const lightSouth = new THREE.PointLight(0xeef6ff, 1.85, 28, 1.7);
  lightSouth.name = 'UnikomSmartBasementLight';
  lightSouth.position.set(-69.5, beamSoffitY - 0.2, -77.5);

  const lightMid = new THREE.PointLight(0xfff4e0, 1.65, 24, 1.7);
  lightMid.name = 'UnikomSmartBasementLightMid';
  lightMid.position.set(-74.5, beamSoffitY - 0.2, -94.0);

  const lightNorth = new THREE.PointLight(0xe0f2fe, 1.75, 24, 1.7);
  lightNorth.name = 'UnikomSmartBasementLightNorth';
  lightNorth.position.set(-70.5, beamSoffitY - 0.2, -112.0);

  const basementLights = [lightSouth, lightMid, lightNorth];

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group,
    basementLight: lightSouth,
    basementLights,
    carSlots,
    dispose,
  };
}
