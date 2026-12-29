import * as THREE from 'three';
import type { StreetSurfaceDetail } from './DagoSurfaceDetail';
import { createBotanicalLeafClusterTexture } from './CourtyardVisualAssets';
import { JACKAL, jackalSurface } from './jackalLayout';
import { buildJackalHolidaysComplex } from './JackalHolidaysBuilder';
import { loadDuBuilding } from './loadDuBuilding';

const CIRCLE_K_FASCIA_URL = '/textures/unikom/circlek_fascia_banner.jpg';
const CIRCLE_K_PYLON_K_URL = '/textures/unikom/circlek_pylon_k.webp';
const CIRCLE_K_KORNER_URL = '/textures/unikom/circlek_korner_sign.jpg';

export interface OppositeSmartBlockBuildOptions {
  groundY: number;
  loadExternalModels?: boolean;
  streetDetail?: StreetSurfaceDetail;
}

export interface OppositeSmartCarSlot {
  carRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: 'SEDAN' | 'SUV' | 'MPV';
  bodyHex: number;
  targetLength: number;
}

export interface OppositeSmartBikeSlot {
  bikeRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: 'MATIC' | 'MAXI' | 'SCOOPY_RETRO';
  bodyHex: number;
  leanZ: number;
}

export interface OppositeSmartBlockHandle {
  group: THREE.Group;
  assetsReady: Promise<void>;
  carSlots: OppositeSmartCarSlot[];
  bikeSlots: OppositeSmartBikeSlot[];
  dispose: () => void;
}

function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function createCircleKFasciaTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(512, 128);
  if (!created) return null;
  const { canvas, ctx } = created;

  // Classic Circle K red upper band + white middle + orange bottom accent
  ctx.fillStyle = '#c8102e';
  ctx.fillRect(0, 0, 512, 92);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 92, 512, 18);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 110, 512, 18);

  // Bold white CIRCLE K text + circled K emblem
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(92, 46, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c8102e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 42px "Arial Black", sans-serif';
  ctx.fillText('K', 92, 48);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = '900 48px "Arial Black", "Segoe UI", sans-serif';
  ctx.fillText('CIRCLE K', 142, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

function createCircleKPylonTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture,
  variant: 'K' | 'KORNER'
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, variant === 'K' ? 256 : 128);
  if (!created) return null;
  const { canvas, ctx } = created;

  if (variant === 'K') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#c8102e';
    ctx.lineWidth = 20;
    ctx.strokeRect(10, 10, 236, 236);

    ctx.strokeStyle = '#c8102e';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(128, 128, 82, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#c8102e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 128px "Arial Black", sans-serif';
    ctx.fillText('K', 128, 134);
  } else {
    ctx.fillStyle = '#14332a';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 120);

    ctx.fillStyle = '#fef3c7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 46px "Segoe UI", Arial, sans-serif';
    ctx.fillText('KORNER', 128, 66);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

function createOutRedSignTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(128, 128);
  if (!created) return null;
  const { canvas, ctx } = created;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OUT', 64, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

function createNotarisClinicSignTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 384);
  if (!created) return null;
  const { canvas, ctx } = created;
  // Black steel outer frame background
  ctx.fillStyle = '#181a1e';
  ctx.fillRect(0, 0, 256, 384);

  // Top weathered off-white NOTARIS plaque
  ctx.fillStyle = '#e5e7e6';
  ctx.fillRect(10, 10, 236, 172);
  ctx.fillStyle = 'rgba(70, 68, 60, 0.08)';
  ctx.fillRect(10, 10, 236, 26);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#111827';
  ctx.font = '900 26px "Segoe UI", Arial, sans-serif';
  ctx.fillText('NOTARIS', 128, 48);
  ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Ir. Saeri Wahjuni, M.Sc., S.H., M.H., M.Kn', 128, 84);
  ctx.font = '600 9px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText('SK. MENTERI HUKUM DAN HAK ASASI MANUSIA RI', 128, 114);
  ctx.fillText('NOMOR : AHU-00412.AH.02.01-TAHUN 2012', 128, 130);
  ctx.fillText('JL. DIPATI UKUR NO. 91 BANDUNG • TELP. (022) 2501412', 128, 158);

  // Bottom weathered off-white PPAT plaque (separated by black horizontal bar)
  ctx.fillStyle = '#e2e5e4';
  ctx.fillRect(10, 198, 236, 176);
  ctx.fillStyle = 'rgba(70, 68, 60, 0.08)';
  ctx.fillRect(10, 198, 236, 24);

  ctx.fillStyle = '#111827';
  ctx.font = '900 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText('PEJABAT PEMBUAT AKTA TANAH', 128, 228);
  ctx.font = '900 18px "Segoe UI", Arial, sans-serif';
  ctx.fillText('(PPAT)', 128, 252);
  ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Ir. Sari Wahjuni, M.Sc., S.H., M.H., M.Kn', 128, 286);
  ctx.font = '800 11px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#1e293b';
  ctx.fillText('DAERAH KERJA : KOTA BANDUNG', 128, 316);
  ctx.font = '600 9px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText('SK. KEPALA BADAN PERTANAHAN NASIONAL RI', 128, 344);
  ctx.fillText('JL. DIPATI UKUR NO. 91 BANDUNG', 128, 358);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

function createForklikSignTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(1024, 256);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.clearRect(0, 0, 1024, 256);

  // Photo 1 exact large bright-yellow circular emblem with dark-charcoal megaphone/cursor cutout + two tiny yellow pixel squares
  const cx = 132;
  const cy = 128;
  const r = 98;
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Dark charcoal 3D geometric fork/megaphone cutout inside the yellow circle
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(cx - 40, cy - 18);
  ctx.lineTo(cx + 46, cy - 58);
  ctx.lineTo(cx + 46, cy + 32);
  ctx.lineTo(cx - 40, cy + 8);
  ctx.closePath();
  ctx.fill();
  // Diagonal handle/stand stem downward-left
  ctx.fillRect(cx - 26, cy + 4, 24, 58);
  // Subtle light bevel edge inside cutout
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(cx + 46, cy - 58);
  ctx.lineTo(cx + 58, cy - 46);
  ctx.lineTo(cx + 58, cy + 40);
  ctx.lineTo(cx + 46, cy + 32);
  ctx.closePath();
  ctx.fill();

  // Two crisp tiny glowing yellow pixel squares on the right rim of the circular emblem
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(cx + 68, cy - 28, 24, 22);
  ctx.fillRect(cx + 62, cy + 4, 22, 22);

  // Clean bold modern geometric sans-serif "Forklik" lettering (no accent on 'o', bright glowing yellow!)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '900 182px "Segoe UI", Arial, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(24, 24, 27, 0.72)';
  ctx.strokeText('Forklik', 268, 138);
  ctx.fillStyle = '#fde047';
  ctx.fillText('Forklik', 268, 138);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return trackTex(tex);
}

/**
 * Photo 2 exact iconic black-and-yellow diamond/shield pole sign ("CAFE & BILLIARD")
 * standing tall on the North side of Forklik's planter!
 */
function createCafeBilliardSignTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(512, 512);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.clearRect(0, 0, 512, 512);

  // Classic pentagon/shield shape with bold yellow border and deep matte charcoal fill
  ctx.beginPath();
  ctx.moveTo(72, 26);
  ctx.lineTo(440, 26);
  ctx.lineTo(486, 224);
  ctx.lineTo(256, 488);
  ctx.lineTo(26, 224);
  ctx.closePath();
  ctx.fillStyle = '#181c22';
  ctx.fill();
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#facc15';
  ctx.stroke();

  // Top yellow coffee/billiard emblem circle
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(256, 98, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#181c22';
  ctx.beginPath();
  ctx.moveTo(234, 82);
  ctx.lineTo(278, 82);
  ctx.lineTo(268, 122);
  ctx.lineTo(244, 122);
  ctx.closePath();
  ctx.fill();

  // Bold italicized white "CAFE &" and "BILLIARD" typography with crisp black outline
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 12;
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'italic 900 84px "Segoe UI", Arial, sans-serif';
  ctx.strokeText('CAFE &', 256, 206);
  ctx.fillText('CAFE &', 256, 206);

  ctx.font = 'italic 900 82px "Segoe UI", Arial, sans-serif';
  ctx.strokeText('BILLIARD', 256, 294);
  ctx.fillText('BILLIARD', 256, 294);

  // Subtle yellow accent swoosh below text
  ctx.fillStyle = '#facc15';
  ctx.fillRect(156, 356, 200, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Photo-exact black vertical "MASUK ->" sign with golden-yellow lettering & arrow mounted on South end of Forklik's mesh fence.
 */
function createYellowInSignTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(128, 256);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 120, 248);

  // Vertical stacked golden-yellow "M A S U K" lettering + right-pointing arrow
  ctx.fillStyle = '#facc15';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 32px "Segoe UI", Arial, sans-serif';
  const letters = ['M', 'A', 'S', 'U', 'K'];
  letters.forEach((ch, idx) => {
    ctx.fillText(ch, 64, 34 + idx * 32);
  });

  // Bold right arrow pointing toward Forklik South driveway (+Z)
  ctx.fillStyle = '#facc15';
  ctx.fillRect(28, 206, 44, 14);
  ctx.beginPath();
  ctx.moveTo(70, 190);
  ctx.lineTo(106, 213);
  ctx.lineTo(70, 236);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Photo 4 exact Bandung striped granite sidewalk driveway apron (alternating weathered grey & muted terracotta-red bands).
 */
function createStripedDrivewayApronTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 256);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.fillStyle = '#929699';
  ctx.fillRect(0, 0, 256, 256);

  // Alternating Bandung sidewalk red-terracotta and grey paving stripes across driveway mouth
  const stripes: Array<[number, number, string]> = [
    [0, 34, '#9a9d9e'],
    [34, 46, '#8f5d57'],
    [80, 44, '#888b8d'],
    [124, 42, '#9fa2a3'],
    [166, 46, '#8b5a54'],
    [212, 44, '#8a8d8f'],
  ];
  for (const [sy, sh, col] of stripes) {
    ctx.fillStyle = col;
    ctx.fillRect(0, sy, 256, sh);
  }
  // Subtle paving block mortar grid lines
  ctx.strokeStyle = 'rgba(42, 45, 48, 0.35)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Photo 5 exact undercroft rear white lobby wall circular black "B" crest logo.
 */
function createLobbyEmblemTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 256);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(128, 128, 86, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 112px Georgia, serif';
  ctx.fillText('B', 128, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Photo 1 & 2 exact warm terracotta running-bond exposed brick piers flanking Circle K's glass entrance.
 */
function createTerracottaBrickWallTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 512);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.fillStyle = '#a86538';
  ctx.fillRect(0, 0, 256, 512);

  const rows = 24;
  const cols = 4;
  const rowH = 512 / rows;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r += 1) {
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c += 1) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const hash = ((r * 31 + c * 17) & 15) / 15;
      const red = Math.round(166 + hash * 34);
      const grn = Math.round(92 + hash * 24);
      const blu = Math.round(48 + hash * 16);
      ctx.fillStyle = `rgb(${red},${grn},${blu})`;
      ctx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);
      // Warm top highlight edge
      ctx.fillStyle = 'rgba(255, 224, 185, 0.14)';
      ctx.fillRect(bx + 2, by + 2, colW - 4, 2);
    }
  }

  // Subtle recessed mortar horizontal lines
  ctx.fillStyle = 'rgba(72, 42, 24, 0.42)';
  for (let r = 0; r <= rows; r += 1) {
    ctx.fillRect(0, r * rowH, 256, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.8);
  return trackTex(tex);
}

// Printed terrace ads share the same red stock and border. The narrow face
// is also visible from the driveway.
function createCircleKStandee(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture,
  coffee: boolean
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 512);
  if (!created) return null;
  const { canvas, ctx } = created;
  const grad = ctx.createLinearGradient(0, 0, 130, 512);
  grad.addColorStop(0, coffee ? '#b11d30' : '#450f18');
  grad.addColorStop(.6, coffee ? '#d33339' : '#9b222b');
  grad.addColorStop(1, '#6b1218');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = '#edb69a';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 244, 500);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff5df';
  ctx.font = 'bold 18px Arial';
  ctx.fillText('CIRCLE K', 128, 45);
  ctx.font = 'italic bold 42px Georgia';
  ctx.fillText(coffee ? 'Americano' : 'Sosis', 128, 121, 225);
  ctx.font = 'bold 26px Arial';
  ctx.fillStyle = '#ffd981';
  ctx.fillText(coffee ? 'Series' : 'KÖRNER', 128, 157);
  ctx.lineCap = 'round';
  if (coffee) {
    for (const x of [80, 165]) {
      ctx.save();
      ctx.translate(x, x === 80 ? 233 : 260);
      ctx.rotate(x === 80 ? -.13 : .12);
      const body = ctx.createLinearGradient(-42, 0, 42, 0);
      body.addColorStop(0, '#48271e');
      body.addColorStop(.42, x === 80 ? '#99421f' : '#e5b282');
      body.addColorStop(1, '#572b1b');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(-42, 0);
      ctx.lineTo(42, 0);
      ctx.lineTo(31, 126);
      ctx.lineTo(-31, 126);
      ctx.fill();
      ctx.fillStyle = '#f2e6d6';
      ctx.fillRect(-45, -6, 90, 10);
      ctx.fillStyle = '#df3132';
      ctx.fillRect(-36, 40, 72, 32);
      ctx.fillStyle = 'white';
      ctx.font = 'bold 12px Arial';
      ctx.fillText('CIRCLE K', 0, 61);
      ctx.restore();
    }
  } else {
    for (const y of [230, 322]) {
      ctx.save();
      ctx.translate(128, y);
      ctx.rotate(-.31);
      for (const [dy, width, color] of [[13,72,'#82391a'],[3,70,'#ffb44c'],[0,41,'#8e2117'],[-5,29,'#de5030']] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(-76, dy);
        ctx.lineTo(76, dy);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.lineWidth = 6;
      ctx.strokeStyle = y === 230 ? '#ffe377' : '#ffefcc';
      for (let i=0; i<=52; i++) ctx.lineTo(-78+i*3, -5+11*Math.sin(i*.87));
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.fillStyle = '#fff1db';
  ctx.font = 'bold 19px Arial';
  ctx.fillText('CIRCLE K  •  KÖRNER', 128, 472);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Photo 2 & 3 exact yellow-bordered "ES KOPI SUSU" iced coffee poster on Circle K's white North wall.
 */
function createCircleKKopiSusuPosterTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 448);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 256, 448);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 244, 436);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#14532d';
  ctx.beginPath();
  ctx.arc(128, 44, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 26px "Segoe UI", Arial, sans-serif';
  ctx.fillText('ES KOPI SUSU', 128, 92);

  // Tall iced coffee cup graphic
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.moveTo(76, 134);
  ctx.lineTo(180, 134);
  ctx.lineTo(164, 344);
  ctx.lineTo(92, 344);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(88, 134, 80, 28);
  ctx.fillStyle = '#166534';
  ctx.fillRect(92, 214, 72, 58);
  ctx.fillStyle = '#fef08a';
  ctx.font = '900 18px "Segoe UI", Arial, sans-serif';
  ctx.fillText('K-COFFEE', 128, 250);

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(42, 370, 172, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px "Segoe UI", Arial, sans-serif';
  ctx.fillText('ONLY 15K!', 128, 398);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Photo 1 exact Indonesian "DILARANG PARKIR" red circle with diagonal slash over bold black P.
 */
function createCircleKNoParkingTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 256);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.clearRect(0, 0, 256, 256);
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();

  ctx.lineWidth = 26;
  ctx.strokeStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(128, 128, 106, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#111827';
  ctx.font = '900 144px "Segoe UI", Arial, sans-serif';
  ctx.fillText('P', 132, 136);

  ctx.beginPath();
  ctx.moveTo(52, 52);
  ctx.lineTo(204, 204);
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#dc2626';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Builds the 1:1 photo-matched commercial block directly across Jl. Dipati Ukur
 * from **UNIKOM Smart Building** (`z = -104.2 .. -67.2`, `x = -29.75 .. -7.5`):
 * - **Jackal Holidays boarding lounge and shuttle bays** (`DipatiUkurBlueCommercialBuilding`)
 * - **Circle K Dipati Ukur & K-Korner Street Pylon** (`DipatiUkurCircleK`)
 * - **Forklik 4-Story Glass & Steel Building on White Columns (~19.25m, matching Miracle!)** (`DipatiUkurForklikGlassBuilding`)
 * - **Street-Food & Coffee Gerobaks** (`DipatiUkurSmartOppositeGerobaks`)
 */
export function buildDipatiUkurOppositeSmartBlock(
  options: OppositeSmartBlockBuildOptions
): OppositeSmartBlockHandle {
  const { groundY } = options;
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  let blockDisposed = false;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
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
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    if (name) mesh.name = name;
    parent.add(mesh);
    return mesh;
  };

  const group = new THREE.Group();
  group.name = 'DipatiUkurOppositeWhiteHall';
  group.position.set(0, groundY, 0);

  // Calibrated Bandung commercial materials
  const forecourtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa1a098, roughness: 0.9 })
  );
  const cobbleDriveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9b9384, roughness: 0.88 })
  );
  const brightWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.08 })
  );
  const concretePlasterMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb0b5ba, roughness: 0.86 })
  );
  const darkConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x52565c, roughness: 0.9 })
  );
  const circleKRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.38, metalness: 0.14 })
  );
  const warmTeakWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9c5a2c, roughness: 0.65, metalness: 0.04 })
  );
  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.78 })
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.68 })
  );
  const galvPoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.62 })
  );
  const darkWindowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x13222e, roughness: 0.14, metalness: 0.74 })
  );
  const shrubGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x265c24, roughness: 0.86 })
  );
  const rawOppLeafTex = createBotanicalLeafClusterTexture();
  const oppBotanicalLeafTex = rawOppLeafTex ? trackTex(rawOppLeafTex) : null;
  const oppBotanicalLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: oppBotanicalLeafTex ?? undefined,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.86,
    })
  );
  // Reusable 3-plane crossed botanical leaf cluster geometry (zero low-poly dodecahedron balls!)
  const buildOppCrossedLeafGeo = (): THREE.BufferGeometry => {
    const p1 = new THREE.PlaneGeometry(1, 1);
    const p2 = new THREE.PlaneGeometry(1, 1);
    p2.rotateY(Math.PI * 0.5);
    const p3 = new THREE.PlaneGeometry(1, 1);
    p3.rotateX(Math.PI * 0.42);
    p3.rotateY(Math.PI * 0.25);
    const merged = new THREE.BufferGeometry();
    const posArr: number[] = [];
    const normArr: number[] = [];
    const uvArr: number[] = [];
    const idxArr: number[] = [];
    let vOff = 0;
    for (const part of [p1, p2, p3]) {
      const p = part.attributes.position;
      const n = part.attributes.normal;
      const u = part.attributes.uv;
      for (let i = 0; i < p.count; i += 1) {
        posArr.push(p.getX(i), p.getY(i), p.getZ(i));
        normArr.push(n.getX(i), n.getY(i), n.getZ(i));
        uvArr.push(u.getX(i), u.getY(i));
      }
      if (part.index) {
        for (let i = 0; i < part.index.count; i += 1) idxArr.push(part.index.getX(i) + vOff);
      }
      vOff += p.count;
      part.dispose();
    }
    merged.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
    merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    merged.setIndex(idxArr);
    return trackGeo(merged);
  };
  const oppCrossedLeafGeo = buildOppCrossedLeafGeo();
  const vanOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38 })
  );

  const ckFasciaTex = createCircleKFasciaTexture(trackTex);
  const ckFasciaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: ckFasciaTex ? 0xffffff : 0xc8102e,
      map: ckFasciaTex ?? undefined,
      roughness: 0.34,
    })
  );

  const ckLogoTex = createCircleKPylonTexture(trackTex, 'K');
  const ckLogoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ckLogoTex ?? undefined,
      roughness: 0.28,
    })
  );

  const kornerTex = createCircleKPylonTexture(trackTex, 'KORNER');
  const kornerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: kornerTex ? 0xffffff : 0x4b5d33,
      map: kornerTex ?? undefined,
      roughness: 0.36,
    })
  );

  const ckBrickTex = createTerracottaBrickWallTexture(trackTex);
  const ckBrickMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: ckBrickTex ? 0xffffff : 0xb5693a,
      map: ckBrickTex ?? undefined,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const ckComboPosterTex = createCircleKStandee(trackTex, false);
  const ckComboPosterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: ckComboPosterTex ? 0xffffff : 0x7f1d1d,
      map: ckComboPosterTex ?? undefined,
      roughness: 0.36,
      side: THREE.DoubleSide,
    })
  );
  const ckKopiPosterTex = createCircleKKopiSusuPosterTexture(trackTex);
  const ckKopiPosterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: ckKopiPosterTex ? 0xffffff : 0xeab308,
      map: ckKopiPosterTex ?? undefined,
      roughness: 0.38,
    })
  );
  const ckMenuStandTex = createCircleKStandee(trackTex, true);
  const ckMenuStandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: ckMenuStandTex ? 0xffffff : 0xf8fafc,
      map: ckMenuStandTex ?? undefined,
      roughness: 0.38,
      side: THREE.DoubleSide,
    })
  );
  const ckNoParkTex = createCircleKNoParkingTexture(trackTex);
  const ckNoParkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ckNoParkTex ?? undefined,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.36,
      side: THREE.DoubleSide,
    })
  );
  const ckStoreGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1a2832,
      roughness: 0.12,
      metalness: 0.26,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    })
  );
  const ckInteriorFloorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 })
  );
  const ckChillerBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.28,
    })
  );
  const ckSoffitLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfef08a,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );
  const ckCorrugatedEaveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.62, metalness: 0.28 })
  );
  const ckKornerBoxMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b5d33, roughness: 0.45, metalness: 0.12 })
  );

  // Load the 3 official user-provided Circle K signage textures in browser runtime (jsdom-safe!)
  const canLoadExternalCircleK =
    typeof window !== 'undefined' && !/jsdom/i.test(window.navigator?.userAgent ?? '');
  if (canLoadExternalCircleK) {
    const ckLoader = new THREE.TextureLoader();
    const bindOfficialTex = (
      url: string,
      targetMat: THREE.MeshStandardMaterial,
      cropRightMargin = false
    ) => {
      ckLoader.load(
        url,
        (loadedTex) => {
          if (blockDisposed) {
            loadedTex.dispose();
            return;
          }
          loadedTex.colorSpace = THREE.SRGBColorSpace;
          if (cropRightMargin) {
            loadedTex.repeat.set(0.84, 1);
            loadedTex.offset.set(0.01, 0);
          }
          loadedTex.needsUpdate = true;
          textures.push(loadedTex);
          targetMat.color.setHex(0xffffff);
          targetMat.map = loadedTex;
          targetMat.needsUpdate = true;
        },
        undefined,
        () => {
          // Keep procedural fallback if offline/missing
        }
      );
    };
    bindOfficialTex(CIRCLE_K_FASCIA_URL, ckFasciaMat);
    bindOfficialTex(CIRCLE_K_PYLON_K_URL, ckLogoMat, true);
    bindOfficialTex(CIRCLE_K_KORNER_URL, kornerMat);
  }

  const outRedSignTex = createOutRedSignTexture(trackTex);
  const outRedSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: outRedSignTex ?? undefined,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.34,
    })
  );

  const notarisSignTex = createNotarisClinicSignTexture(trackTex);
  const notarisSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: notarisSignTex ?? undefined,
      roughness: 0.42,
    })
  );

  const forklikTex = createForklikSignTexture(trackTex);
  const forklikMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: forklikTex ?? undefined,
      emissive: 0xfacc15,
      emissiveMap: forklikTex ?? null,
      emissiveIntensity: 0.32,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.3,
    })
  );

  const forklikGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1c3139,
      roughness: 0.12,
      metalness: 0.32,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
    })
  );
  const forklikCeilingLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf0f9ff,
      emissiveIntensity: 1.9,
      roughness: 0.18,
    })
  );
  const forklikPlanterMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7b8188, roughness: 0.88, metalness: 0.02 })
  );
  const forklikInteriorWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4d9dd, roughness: 0.85, metalness: 0.02 })
  );
  const forklikSoilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2d241c, roughness: 0.96 })
  );
  const forklikAgaveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x365b25, roughness: 0.72, side: THREE.DoubleSide })
  );
  const warmUplightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.45,
      roughness: 0.25,
    })
  );
  const corrugatedFenceMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.56, metalness: 0.42 })
  );
  const meshFenceGreyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x525a62, roughness: 0.52, metalness: 0.55 })
  );
  const cafeBilliardTex = createCafeBilliardSignTexture(trackTex);
  const cafeBilliardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cafeBilliardTex ?? undefined,
      transparent: true,
      alphaTest: 0.35,
      roughness: 0.38,
      side: THREE.DoubleSide,
    })
  );
  const yellowInTex = createYellowInSignTexture(trackTex);
  const yellowInSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: yellowInTex ? 0xffffff : 0xeab308,
      map: yellowInTex ?? undefined,
      roughness: 0.4,
      side: THREE.DoubleSide,
    })
  );
  const stripedApronTex = createStripedDrivewayApronTexture(trackTex);
  const stripedApronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: stripedApronTex ? 0xffffff : 0x8f8e8c,
      map: stripedApronTex ?? undefined,
      roughness: 0.9,
      metalness: 0.02,
    })
  );
  const lobbyEmblemTex = createLobbyEmblemTexture(trackTex);
  const lobbyEmblemMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: lobbyEmblemTex ?? undefined,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.4,
    })
  );

  // =========================================================================
  // 1. 1:1 PHOTOREALISTIC "JACKAL HOLIDAYS" DIPATI UKUR & RADEN PATAH COMPLEX
  //    (Built by JackalHolidaysBuilder; groundY: 0 because `group` is already at `groundY`!)
  // =========================================================================
  const jackalComplex = buildJackalHolidaysComplex({
    groundY: 0, loadExternalModels: options.loadExternalModels, streetDetail: options.streetDetail,
  });
  group.add(jackalComplex.group);

  // Paved driveway across the footpath, then a continuous climb to the lobby.
  const { left, right, street } = JACKAL.entry;
  const centerZ = (left + right) / 2;
  const crosswalk = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(street + 32.1, right - left)), stripedApronMat
  );
  crosswalk.position.set((street - 32.1) / 2, .026, centerZ);
  crosswalk.rotation.x = -Math.PI / 2;
  jackalComplex.group.add(crosswalk);
  const run = JACKAL.front - street;
  for (const x of [-27.6, -25.2, -22.8]) {
    const y = jackalSurface(x, centerZ) ?? 0;
    const line = addBox(jackalComplex.group, .025, .012, right - left, x, y + .005, centerZ, darkConcreteMat);
    line.rotation.z = Math.atan2(JACKAL.deck - .02, run);
  }
  addBox(jackalComplex.group, .12, .03, right - left, street + .08, .04, centerZ, warmTeakWoodMat);
  addBox(jackalComplex.group, .14, .021, right - left, street - .16, .038, centerZ, darkSteelMat);

  // =========================================================================
  // 2. Circle K and KÖRNER beside the Jackal drop-off
  // =========================================================================
  const ckGroup = new THREE.Group();
  ckGroup.name = 'DipatiUkurCircleK';
  // Local store Z coordinates are offset by -9.2 m to end at the Forklik wall.
  const terraceY = .62;
  ckGroup.position.set(0, JACKAL.deck - terraceY, -9.2);
  // The terrace and terminal share the same landing. The sidewalk is lower.
  addBox(ckGroup, 7.54, JACKAL.deck - .46, 5.92, -24.77, terraceY - (JACKAL.deck + .46) / 2, -83.6, darkConcreteMat);
  addBox(ckGroup, 7.55, .46, 5.98, -24.77, terraceY - .23, -83.6, brightWhiteMat);

  // Ground-level slab and divider along the south wall.
  addBox(ckGroup, 8.2, 0.08, 6.8, -24.9, 0.04 - ckGroup.position.y, -83.6, forecourtMat);
  addBox(ckGroup, 10.6, 1.85, 0.32, -21.8, 0.925, -80.2, concretePlasterMat, undefined, true);

  // Main Circle K Storefront Shell (hollow translucent front & North glass corner revealing lit interior!)
  // Solid rear (+X), South (+Z), ceiling slab, and bright tiled interior floor
  addBox(ckGroup, 0.28, 4.42, 6.0, -21.14, 2.21, -83.6, brightWhiteMat, undefined, true); // East back wall
  addBox(ckGroup, 6.2, 4.42, 0.28, -24.1, 2.21, -80.74, brightWhiteMat, undefined, true); // South wall
  addBox(ckGroup, 6.2, 0.28, 6.0, -24.1, 4.28, -83.6, brightWhiteMat, undefined, true); // Roof slab
  addBox(ckGroup, 5.9, 0.22, 5.7, -24.1, terraceY - 0.1, -83.6, ckInteriorFloorMat, undefined, true); // Interior tile floor

  // North wall white corner pier + rear warm timber slat strip (exact Photo 2 & 3 left!)
  addBox(ckGroup, 1.35, 3.65, 0.28, -26.52, 1.825, -86.46, brightWhiteMat, undefined, true);
  addBox(ckGroup, 1.15, 3.65, 0.28, -21.65, 1.825, -86.46, warmTeakWoodMat, undefined, true);
  addBox(ckGroup, 3.65, 1.25, 0.28, -24.05, 0.625, -86.46, brightWhiteMat); // Low sill under North glass
  addBox(ckGroup, 3.65, 0.56, 0.28, -24.05, 3.38, -86.46, brightWhiteMat); // Transom above North glass

  // West front exposed warm terracotta brick piers flanking the glass entrance (exact Photo 1 & 2!)
  addBox(ckGroup, 0.32, 3.62, 1.82, -27.08, 1.81, -85.64, ckBrickMat, undefined, true); // Left/North brick pier
  addBox(ckGroup, 0.32, 3.62, 1.48, -27.08, 1.81, -81.36, ckBrickMat, undefined, true); // Right/South brick pier
  addBox(ckGroup, 0.32, 0.52, 2.74, -27.08, 3.36, -83.42, ckBrickMat); // Brick header lintel above glass
  // Photo 1 right brick pier details: electrical meter box + small drink poster
  addBox(ckGroup, 0.16, 0.34, 0.24, -27.3, 2.75, -81.65, darkConcreteMat);
  const sideDrinkPoster = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.46, 0.64)), ckMenuStandMat);
  sideDrinkPoster.position.set(-27.25, 2.28, -81.02);
  sideDrinkPoster.rotation.y = -Math.PI / 2;
  ckGroup.add(sideDrinkPoster);

  // Lit Convenience Store Interior visible right through the West & North black-framed glass!
  for (const lz of [-85.0, -82.4]) {
    addBox(ckGroup, 3.8, 0.06, 0.22, -24.2, 3.45, lz, forklikCeilingLightMat); // Bright fluorescent ceiling tubes
  }
  // Illuminated blue/red beverage chiller coolers along East back wall + stocked middle snack gondola
  addBox(ckGroup, 0.68, 2.25, 3.8, -21.75, 1.75, -83.4, darkSteelMat);
  for (let c = 0; c < 4; c += 1) {
    const cz = -84.8 + c * 0.92;
    addBox(ckGroup, 0.08, 1.82, 0.78, -22.12, 1.82, cz, c % 2 === 0 ? ckChillerBlueMat : brightWhiteMat);
  }
  addBox(ckGroup, 0.72, 1.55, 2.5, -24.4, 1.4, -83.4, darkSteelMat);
  for (const sy of [1.05, 1.45, 1.82]) {
    addBox(ckGroup, 0.76, 0.16, 2.38, -24.4, sy, -83.4, sy === 1.45 ? vanOrangeMat : circleKRedMat);
  }

  // Black Aluminum Multi-Pane Storefront Glass (West front & North side) + Red Safety Stripe + Door Handle
  addBox(ckGroup, 0.06, 2.50, 2.74, -27.14, 1.87, -83.42, ckStoreGlassMat);
  addBox(ckGroup, 0.08, 0.09, 2.72, -27.18, 1.65, -83.42, circleKRedMat); // Iconic red glass safety band!
  for (const mz of [-84.74, -83.85, -82.96, -82.08]) {
    addBox(ckGroup, 0.1, 2.54, 0.08, -27.15, 1.87, mz, darkSteelMat);
  }
  for (const my of [0.66, 2.75, 3.12]) {
    addBox(ckGroup, 0.1, 0.08, 2.78, -27.15, my, -83.42, darkSteelMat);
  }
  addBox(ckGroup, 0.06, 0.42, 0.04, -27.22, 1.76, -83.95, galvPoleMat); // Vertical silver door pull handle
  // Slim white vertical rainwater downspout pipe right beside front glass (exact Photo 1 & 2!)
  const ckPipe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 3.05, 8)), brightWhiteMat);
  ckPipe.position.set(-27.32, 1.98, -84.28);
  ckGroup.add(ckPipe);

  // North multi-pane black-framed glass window bay + red stripe (exact Photo 2 & 3 left!)
  addBox(ckGroup, 3.65, 1.85, 0.06, -24.05, 2.17, -86.48, ckStoreGlassMat);
  addBox(ckGroup, 3.6, 0.09, 0.08, -24.05, 1.64, -86.52, circleKRedMat);
  for (const mx of [-25.82, -24.64, -23.46, -22.28]) {
    addBox(ckGroup, 0.08, 1.9, 0.1, mx, 2.17, -86.48, darkSteelMat);
  }
  for (const my of [1.25, 2.78, 3.08]) {
    addBox(ckGroup, 3.68, 0.08, 0.1, -24.05, my, -86.48, darkSteelMat);
  }

  // Yellow-bordered "ES KOPI SUSU" wall poster mounted cleanly on white North corner wall (exact Photo 2 & 3!)
  addBox(ckGroup, 0.84, 1.44, 0.04, -26.52, 2.02, -86.62, brightWhiteMat);
  const kopiWallPoster = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.78, 1.38)), ckKopiPosterMat);
  kopiWallPoster.position.set(-26.52, 2.02, -86.65);
  kopiWallPoster.rotation.y = Math.PI;
  ckGroup.add(kopiWallPoster);

  // Corrugated Overhanging Terrace Eave Canopy + 4 Warm Recessed Downlights (exact Photo 1 & 2!)
  const ckEave = addBox(ckGroup, 1.56, 0.08, 6.28, -27.85, 3.48, -83.6, ckCorrugatedEaveMat, undefined, true);
  ckEave.rotation.z = 0.08;
  addBox(ckGroup, 1.48, 0.08, 6.22, -27.82, 3.42, -83.6, brightWhiteMat);
  for (const lz of [-85.6, -84.2, -82.8, -81.4]) {
    addBox(ckGroup, 0.18, 0.03, 0.18, -27.78, 3.37, lz, ckSoffitLightMat);
  }

  // OFFICIAL 3-PANEL CIRCLE K RED-WHITE-ORANGE FASCIA BANNER (loaded from circlek_fascia_banner.jpg!)
  addBox(ckGroup, 1.72, 0.94, 6.38, -27.68, 4.04, -83.6, brightWhiteMat, undefined, true);
  addBox(ckGroup, 6.18, 0.94, 0.24, -24.1, 4.04, -86.58, brightWhiteMat, undefined, true);
  const ckFrontSign = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(6.28, 0.88)),
    ckFasciaMat
  );
  ckFrontSign.rotation.y = -Math.PI / 2;
  ckFrontSign.position.set(-28.56, 4.04, -83.6);
  ckGroup.add(ckFrontSign);

  const ckNorthSign = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(6.1, 0.88)),
    ckFasciaMat
  );
  ckNorthSign.rotation.y = Math.PI;
  ckNorthSign.position.set(-24.85, 4.04, -86.72);
  ckGroup.add(ckNorthSign);

  // Elevated Two-Tone Concrete Outdoor Terrace (black lower splash band + white upper band, exact Photo 2 & 3!)

  addBox(ckGroup, 1.44, 0.06, 5.45, -27.84, 0.607, -83.52, brightWhiteMat, undefined, true);
  // White end pier on South terrace edge (Photo 1 far right!)
  addBox(ckGroup, 0.44, 1.42, 0.42, -28.32, 0.71, -80.92, brightWhiteMat, undefined, true);

  // Dark-Brown Wooden 4-Bay Terrace Guardrail + Warm Wood Bar Counter + Bar Stools (exact Photo 1 & 2!)
  addBox(ckGroup, 0.06, 0.78, 4.92, -28.47, 1.04, -83.58, darkWoodMat, undefined, true);
  addBox(ckGroup, 0.42, 0.07, 4.92, -28.28, 1.57, -83.58, warmTeakWoodMat);
  for (let pz = -86.0; pz <= -81.1; pz += 1.22) {
    addBox(ckGroup, 0.068, 0.96, 0.068, -28.48, 1.1, pz, darkSteelMat);
  }
  for (const sz of [-85.2, -83.9, -82.6, -81.5]) {
    addBox(ckGroup, 0.34, 0.05, 0.34, -27.78, 1.27, sz, warmTeakWoodMat);
    addBox(ckGroup, 0.06, 0.64, 0.06, -27.78, 0.94, sz, darkSteelMat);
  }

  // Freestanding red posters face DU and the shuttle driveway.
  addBox(ckGroup, 0.08, 1.62, 0.78, -28.54, 1.44, -85.15, darkSteelMat, undefined, true);
  const comboFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.7, 1.52)), ckComboPosterMat);
  comboFace.position.set(-28.59, 1.44, -85.15);
  comboFace.rotation.y = -Math.PI / 2;
  ckGroup.add(comboFace);

  addBox(ckGroup, 0.08, 1.52, 0.58, -28.54, 1.38, -86.18, brightWhiteMat, undefined, true);
  const menuStandFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.52, 1.42)), ckMenuStandMat);
  menuStandFace.position.set(-28.59, 1.38, -86.18);
  menuStandFace.rotation.y = -Math.PI / 2;
  ckGroup.add(menuStandFace);
  // Second printed face towards motorists entering the shuttle ramp.
  const rampMenu = menuStandFace.clone();
  rampMenu.rotation.y = Math.PI;
  rampMenu.position.set(-27.88, 1.38, -86.28);
  addBox(ckGroup, .58, 1.52, .08, -27.88, 1.38, -86.23, brightWhiteMat);
  ckGroup.add(rampMenu);

  // Lush alpha-cutout botanical hedge bushes along South-West terrace front edge (Photo 1 & 2 — zero low-poly balls!)
  const ckBushDummy = new THREE.Object3D();
  const ckBushCards: Array<{ matrix: THREE.Matrix4; colorHex: number }> = [];
  const ckBushColors = [0x265424, 0x386e2e, 0x4f8a39, 0x67a047] as const;
  for (let i = 0; i < 18; i += 1) {
    const t = i / 17;
    const bx = -28.68 + ((i % 3) - 1) * 0.12;
    const by = 0.36 + (i % 4) * 0.14 - ckGroup.position.y;
    const bz = -82.55 + t * 1.6;
    const sc = 0.56 + (i % 3) * 0.14;
    ckBushDummy.position.set(bx, by, bz);
    ckBushDummy.rotation.set(((i % 5) - 2) * 0.14, i * 1.15, ((i % 3) - 1) * 0.14);
    ckBushDummy.scale.set(sc, sc * 0.92, sc);
    ckBushDummy.updateMatrix();
    ckBushCards.push({ matrix: ckBushDummy.matrix.clone(), colorHex: ckBushColors[i % ckBushColors.length] });
  }
  const ckBushInst = new THREE.InstancedMesh(oppCrossedLeafGeo, oppBotanicalLeafMat, ckBushCards.length);
  const ckBushColor = new THREE.Color();
  for (let i = 0; i < ckBushCards.length; i += 1) {
    ckBushInst.setMatrixAt(i, ckBushCards[i].matrix);
    ckBushColor.setHex(ckBushCards[i].colorHex);
    ckBushInst.setColorAt(i, ckBushColor);
  }
  ckBushInst.instanceMatrix.needsUpdate = true;
  if (ckBushInst.instanceColor) ckBushInst.instanceColor.needsUpdate = true;
  ckGroup.add(ckBushInst);

  // Angle the double-sided pylon slightly toward approaching DU traffic.
  const pylonX = -27.08;
  const pylonZ = -85.48;
  const kPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.085, 0.1, 7.82, 10)),
    darkSteelMat
  );
  kPole.position.set(pylonX, 3.91, pylonZ);
  ckGroup.add(kPole);

  const pylonSignGroup = new THREE.Group();
  pylonSignGroup.position.set(pylonX - .86, -.35, pylonZ + .22);
  pylonSignGroup.rotation.y = Math.PI / 2 + .26;
  // Horizontal steel mounting brackets matching Photo 3 pylon pole
  for (const by of [5.65, 6.25, 6.85, 7.95]) {
    addBox(pylonSignGroup, 0.10, 0.067, 0.98, 0, by, .43, darkSteelMat);
  }
  // Upper Square Illuminated "K" Lightbox (y = 7.45, official circlek_pylon_k.webp on BOTH sides!)
  addBox(pylonSignGroup, 0.32, 1.62, 1.58, 0, 7.45, 0, brightWhiteMat, undefined, true);
  const kFaceFront = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.52, 1.56)), ckLogoMat);
  kFaceFront.position.set(-0.168, 7.45, 0);
  kFaceFront.rotation.y = -Math.PI / 2;
  const kFaceBack = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.52, 1.56)), ckLogoMat);
  kFaceBack.position.set(0.168, 7.45, 0);
  kFaceBack.rotation.y = Math.PI / 2;
  pylonSignGroup.add(kFaceFront, kFaceBack);

  // Lower Olive-Green "KÖRNER — SIMPLY GREAT TASTE" Signbox (y = 5.95, official circlek_korner_sign.jpg on BOTH sides!)
  addBox(pylonSignGroup, 0.28, 0.66, 1.6, 0, 5.95, 0, ckKornerBoxMat, undefined, true);
  const kornerFaceFront = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.54, 0.62)), kornerMat);
  kornerFaceFront.position.set(-0.148, 5.95, 0);
  kornerFaceFront.rotation.y = -Math.PI / 2;
  const kornerFaceBack = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.54, 0.62)), kornerMat);
  kornerFaceBack.position.set(0.148, 5.95, 0);
  kornerFaceBack.rotation.y = Math.PI / 2;
  pylonSignGroup.add(kornerFaceFront, kornerFaceBack);
  ckGroup.add(pylonSignGroup);

  // Photo 1 exact galvanized pole with readable "DILARANG PARKIR (P dicoret merah)" circular road sign near terrace
  const noParkPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.038, 0.044, 3.35, 8)),
    galvPoleMat
  );
  noParkPole.position.set(-29.1, 1.675 - ckGroup.position.y, -82.2);
  const noParkSign = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.64, 0.64)),
    ckNoParkMat
  );
  noParkSign.rotation.y = -Math.PI / 2;
  noParkSign.position.set(-29.15, 2.95 - ckGroup.position.y, -82.2);
  ckGroup.add(noParkPole, noParkSign);

  group.add(ckGroup);

  // =========================================================================
  // 3. 1:1 PHOTO-MATCHED SPACIOUS "Forklik" 4-STORY GLASS & STEEL TOWER ON WHITE COLUMNS
  //    (z = -89.4 .. -63.8 [25.6m wide!], x = -29.6 .. -8.2, height ~19.25 m matching Gedung Miracle!)
  //    Features wide unobstructed 6.4m South IN herringbone cobble driveway (z = -71.8..-65.4),
  //    5 deep white columns with steel knee braces, 13.6m glass tower, front planter & 6-bay mesh fence!
  // =========================================================================
  const forklikGroup = new THREE.Group();
  forklikGroup.name = 'DipatiUkurForklikGlassBuilding';

  // Full spacious weathered cobblestone/conblock lot (North OUT exit + undercroft garage + wide 6.4m South IN driveway)
  addBox(forklikGroup, 21.4, 0.08, 25.6, -18.9, 0.04, -76.6, cobbleDriveMat);
  // Concrete drainage slot & expansion joint across the wide 6.4m South IN driveway mouth (Photo 1!)
  addBox(forklikGroup, 0.22, 0.09, 6.4, -28.05, 0.045, -68.6, darkConcreteMat);
  addBox(forklikGroup, 0.08, 0.095, 6.4, -28.05, 0.046, -68.6, darkSteelMat);

  // FLOOR 1 (y = 0 .. 4.26m): Spacious row of 5 crisp square white columns receding deep East along the wide driveway (exact Photo 1 & Photo 3!)
  for (const px of [-22.6, -19.2, -15.8, -12.4, -9.0]) {
    for (const pz of [-84.8, -78.4, -72.05]) {
      addBox(forklikGroup, 0.42, 3.92, 0.42, px, 1.96, pz, brightWhiteMat, undefined, true);
      addBox(forklikGroup, 0.56, 0.14, 0.56, px, 0.11, pz, brightWhiteMat);
      addBox(forklikGroup, 0.5, 0.12, 0.5, px, 3.86, pz, brightWhiteMat);
    }
    // Signature diagonal steel knee-braces supporting cantilevered South glass overhang along the wide driveway (Photo 1 & 3!)
    const brace = addBox(forklikGroup, 0.09, 0.95, 0.09, px, 3.68, -71.55, darkSteelMat);
    brace.rotation.x = 0.72;
  }
  // Exposed dark steel girder ceiling slab & cantilevered soffit (y = 3.92 .. 4.26m, z = -85.4 .. -71.2) + exposed beams + linear lights
  // Keep the opening at the same position as the two flights in Forklik-L2.blend.
  const shaft = { x0: -22.44, x1: -18.72, z0: -81.06, z1: -79.19 };
  function piercedSlab(width: number, depth: number, y: number, height: number, mat: THREE.Material) {
    const left = -15.65 - width / 2, right = -15.65 + width / 2;
    const back = -78.3 - depth / 2, front = -78.3 + depth / 2;
    for (const [x0,x1,z0,z1] of [
      [left,right,back,shaft.z0], [left,right,shaft.z1,front],
      [left,shaft.x0,shaft.z0,shaft.z1], [shaft.x1,right,shaft.z0,shaft.z1],
    ]) {
      addBox(forklikGroup,x1-x0,height,z1-z0,(x0+x1)/2,y,(z0+z1)/2,mat);
    }
  }
  piercedSlab(14.9,14.2,4.09,.34,darkSteelMat);
  for (const bx of [-22.6, -19.2, -15.8, -12.4, -9.0]) {
    const spans = bx > shaft.x0 && bx < shaft.x1
      ? [[-85.2,shaft.z0],[shaft.z1,-71.4]] : [[-85.2,-71.4]];
    for (const [start,end] of spans)
      addBox(forklikGroup,.18,.22,end-start,bx,3.88,(start+end)/2,darkSteelMat);
  }
  for (const lx of [-21.4, -17.6, -13.8]) {
    for (const lz of [-81.6, -77.6, -74.0]) {
      addBox(forklikGroup, 1.85, 0.05, 0.16, lx, 3.9, lz, forklikCeilingLightMat);
    }
  }

  // Recessed white ground-floor lobby reception core tucked deep inside undercroft with circular black "B" crest logo!
  addBox(forklikGroup, 0.28, 3.92, 6.2, -16.8, 1.96, -78.4, brightWhiteMat, undefined, true);
  addBox(forklikGroup, 0.4, 0.12, 6.24, -16.86, 3.82, -78.4, darkSteelMat);
  const lobbyEmblem = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.18, 1.18)), lobbyEmblemMat);
  lobbyEmblem.position.set(-16.96, 2.52, -78.4);
  lobbyEmblem.rotation.y = -Math.PI / 2;
  forklikGroup.add(lobbyEmblem);

  // Far-back rear courtyard dark wooden gate & terracotta tiled roof peeking behind the deep driveway (Photo 1 & 3 background!)
  addBox(forklikGroup, 0.24, 2.95, 7.6, -8.35, 1.475, -67.8, darkWoodMat, undefined, true);
  const rearGateRoof = addBox(forklikGroup, 1.8, 0.28, 6.4, -8.85, 3.18, -68.4, ckBrickMat, undefined, true);
  rearGateRoof.rotation.z = 0.28;

  // Tall dark-grey concrete South driveway perimeter wall + upper silver corrugated zinc extension at far South edge (z = -63.95, clear of 6.4m driveway!)
  addBox(forklikGroup, 15.8, 2.65, 0.24, -16.1, 1.325, -63.95, darkConcreteMat, undefined, true);
  addBox(forklikGroup, 15.4, 1.55, 0.14, -16.0, 3.4, -63.95, corrugatedFenceMat, undefined, true);
  for (let fx = -23.6; fx <= -8.6; fx += 2.1) {
    addBox(forklikGroup, 0.08, 4.2, 0.26, fx, 2.1, -63.95, darkSteelMat);
  }
  // Gnarled mature garden tree rising cleanly beside South driveway wall (exact Photo 1 & 3, strictly <= -63.8 maxZ!)
  const southWallTrunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.3, 4.4, 8)), darkWoodMat);
  southWallTrunk.position.set(-23.6, 2.2, -64.85);
  southWallTrunk.rotation.z = 0.08;
  forklikGroup.add(southWallTrunk);
  const swTreeDummy = new THREE.Object3D();
  const swTreeCards: Array<{ matrix: THREE.Matrix4; colorHex: number }> = [];
  const swTreeColors = [0x1f4720, 0x32642a, 0x4b8236, 0x5d963f] as const;
  for (let c = 0; c < 18; c += 1) {
    const a = (c / 18) * Math.PI * 2;
    const r = 0.28 + (c % 3) * 0.3;
    const cz = Math.min(-64.75, -65.05 + Math.sin(a) * r * 0.42);
    swTreeDummy.position.set(-23.5 + Math.cos(a) * r, 4.5 + (c % 4) * 0.36, cz);
    swTreeDummy.rotation.set(((c % 3) - 1) * 0.2, c * 1.1, ((c % 5) - 2) * 0.12);
    const sc = 0.62 + (c % 3) * 0.14;
    swTreeDummy.scale.set(sc, sc * 0.9, sc);
    swTreeDummy.updateMatrix();
    swTreeCards.push({ matrix: swTreeDummy.matrix.clone(), colorHex: swTreeColors[c % swTreeColors.length] });
  }
  const swTreeInst = new THREE.InstancedMesh(oppCrossedLeafGeo, oppBotanicalLeafMat, swTreeCards.length);
  const swTreeCol = new THREE.Color();
  for (let i = 0; i < swTreeCards.length; i += 1) {
    swTreeInst.setMatrixAt(i, swTreeCards[i].matrix);
    swTreeCol.setHex(swTreeCards[i].colorHex);
    swTreeInst.setColorAt(i, swTreeCol);
  }
  swTreeInst.instanceMatrix.needsUpdate = true;
  if (swTreeInst.instanceColor) swTreeInst.instanceColor.needsUpdate = true;
  forklikGroup.add(swTreeInst);

  // Row of 8 warm golden wall-washer uplights glowing along North exit concrete wall
  for (let u = 0; u < 8; u += 1) {
    const ux = -24.8 + u * 0.62;
    addBox(forklikGroup, 0.14, 0.08, 0.12, ux, 0.12, -85.32, darkSteelMat);
    addBox(forklikGroup, 0.22, 0.52, 0.04, ux, 0.42, -85.36, warmUplightMat);
  }

  // Textured 3D GLB Parked Cars & Motorcycles underneath spacious Forklik undercroft (registered with curbsideCarManager & curbsideBikeManager!)
  const carSlots: OppositeSmartCarSlot[] = [];
  const bikeSlots: OppositeSmartBikeSlot[] = [];

  const registerForklikCarSlot = (
    cx: number,
    cz: number,
    rotY: number,
    variant: 'SEDAN' | 'SUV' | 'MPV',
    bodyHex: number,
    targetLength: number,
    name?: string
  ) => {
    const carRoot = new THREE.Group();
    if (name) carRoot.name = name;
    carRoot.position.set(cx, 0.08, cz);
    carRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    const paintMat = trackMat(
      new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.34, metalness: 0.32 })
    );
    const bodyH = variant === 'SEDAN' ? 0.62 : 0.76;
    const cabH = variant === 'SEDAN' ? 0.54 : 0.68;
    addBox(fallbackGroup, 1.78, bodyH, targetLength, 0, 0.28 + bodyH * 0.5, 0, paintMat, undefined, true);
    addBox(fallbackGroup, 1.62, cabH, targetLength * 0.58, 0, 0.28 + bodyH + cabH * 0.44, -0.1, paintMat, undefined, true);
    carRoot.add(fallbackGroup);
    forklikGroup.add(carRoot);
    carSlots.push({ carRoot, fallbackGroup, variant, bodyHex, targetLength });
  };

  // 1) Mint-Sage SUV parked under front left bay (exact Photo 1 & Photo 3!)
  registerForklikCarSlot(-21.2, -76.2, Math.PI / 2, 'SUV', 0xc2cec0, 4.25, 'ForklikVintageBeigeJeep');
  // 2) Bright Cherry-Red Compact Sedan right beside white column #1/#2 (exact Photo 1 & Photo 3!)
  registerForklikCarSlot(-19.2, -73.45, Math.PI / 2 - 0.05, 'SEDAN', 0xb91c1c, 3.9);
  // 3) Dark-Charcoal SUV deeper behind column #2/#3 + Crisp White MPV deep in rear bay (exact Photo 1!)
  registerForklikCarSlot(-15.0, -74.0, Math.PI / 2, 'SUV', 0x16241b, 4.55);
  registerForklikCarSlot(-11.8, -76.2, Math.PI / 2 + 0.02, 'MPV', 0xf1f5f9, 4.35);
  // 4) Second Red Sedan parked in spacious front landscaped court behind the yellow Forklik fence (exact Photo 3!)
  registerForklikCarSlot(-25.2, -77.6, Math.PI / 2 + 0.18, 'SEDAN', 0xb91c1c, 3.9);

  // Parked motorcycles along the terminal ramp, Circle K and Forklik.
  const parkedBikeSpecs: Array<{
    x: number;
    z: number;
    rotY: number;
    variant: 'MATIC' | 'MAXI' | 'SCOOPY_RETRO';
    bodyHex: number;
    leanZ: number;
  }> = [
    // Circle K frontage, the inclined parking strip and the level shuttle bays.
    { x: -29.58, z: -94.81, rotY: .64, variant: 'MATIC', bodyHex: 0x242733, leanZ: .08 },
    { x: -29.51, z: -93.28, rotY: .72, variant: 'SCOOPY_RETRO', bodyHex: 0x363442, leanZ: .07 },
    { x: -27.23, z: -96.99, rotY: .65, variant: 'MATIC', bodyHex: 0x16171a, leanZ: .08 },
    { x: -25.79, z: -96.95, rotY: .61, variant: 'MAXI', bodyHex: 0x244249, leanZ: .08 },
    { x: -24.35, z: -96.98, rotY: .56, variant: 'MATIC', bodyHex: 0x871722, leanZ: .06 },
    { x: -22.91, z: -96.91, rotY: .63, variant: 'SCOOPY_RETRO', bodyHex: 0x202937, leanZ: .08 },
    { x: -21.47, z: -96.99, rotY: .61, variant: 'MATIC', bodyHex: 0x17202e, leanZ: .07 },
    { x: -19.03, z: -96.92, rotY: 1.23, variant: 'MAXI', bodyHex: 0x1b2531, leanZ: .08 },
    { x: -19.02, z: -95.73, rotY: 1.24, variant: 'MATIC', bodyHex: 0x722323, leanZ: .08 },
    { x: -19.04, z: -94.6, rotY: 1.17, variant: 'MATIC', bodyHex: 0x26303a, leanZ: .09 },
    { x: -19.06, z: -93.45, rotY: 1.29, variant: 'SCOOPY_RETRO', bodyHex: 0x252330, leanZ: .08 },
    { x: -12.2, z: -67.6, rotY: 0.28, variant: 'MATIC', bodyHex: 0x18181b, leanZ: 0.08 },
    { x: -11.4, z: -67.2, rotY: 0.22, variant: 'SCOOPY_RETRO', bodyHex: 0x991b1b, leanZ: -0.07 },
    { x: -10.6, z: -66.8, rotY: 0.35, variant: 'MAXI', bodyHex: 0x334155, leanZ: 0.08 },
    { x: -28.45, z: -73.5, rotY: 0.24, variant: 'MATIC', bodyHex: 0x1f2937, leanZ: 0.08 },
  ];
  for (const bs of parkedBikeSpecs) {
    const bikeRoot = new THREE.Group();
    const ramp = jackalSurface(bs.x, bs.z);
    const atTerminal = bs.z < -89.4;
    const height = ramp ?? (atTerminal ? (bs.x > JACKAL.front ? JACKAL.deck : 0) : .08);
    bikeRoot.position.set(bs.x, height + (atTerminal ? .008 : 0), bs.z);
    const tilt = ramp === undefined ? 0 : Math.atan2(JACKAL.deck - .02, JACKAL.front - JACKAL.entry.street);
    bikeRoot.rotation.set(0, bs.rotY, tilt, 'ZXY');
    const fallbackGroup = new THREE.Group();
    const bMat = trackMat(
      new THREE.MeshStandardMaterial({ color: bs.bodyHex, roughness: 0.4, metalness: 0.24 })
    );
    addBox(fallbackGroup, 0.42, 0.5, 1.48, 0, 0.52, 0, bMat);
    addBox(fallbackGroup, 0.52, 0.06, 0.08, 0, 0.96, 0.44, darkSteelMat);
    bikeRoot.add(fallbackGroup);
    if (atTerminal) {
      // The shared bike library normalises to 1.62/1.72 m. Match the 1.8–1.9 m
      // parking references here without changing the bikes elsewhere in town.
      bikeRoot.scale.setScalar(1.1);
      jackalComplex.group.add(bikeRoot);
    } else {
      forklikGroup.add(bikeRoot);
    }
    bikeSlots.push({
      bikeRoot,
      fallbackGroup,
      variant: bs.variant,
      bodyHex: bs.bodyHex,
      leanZ: bs.leanZ,
    });
  }

  // FLOORS 2, 3 & 4 (y = 4.26 .. 19.25m — EXACT 4-STORY HEIGHT MATCHING GEDUNG MIRACLE ~19.2m & WIDE 13.6m GLASS FACADE!)
  piercedSlab(14.2,13.6,4.39,.26,forklikInteriorWallMat);
  addBox(forklikGroup, 14.2, 0.28, 13.6, -15.65, 8.8, -78.3, forklikInteriorWallMat);
  addBox(forklikGroup, 14.2, 0.28, 13.6, -15.65, 13.35, -78.3, forklikInteriorWallMat);
  // Roof deck + overhanging dark-steel canopy + crisp white top parapet crown (maxY = 19.25m!)
  addBox(forklikGroup, 14.6, 0.3, 14.0, -15.65, 18.82, -78.3, darkSteelMat, undefined, true);
  addBox(forklikGroup, 14.75, 0.28, 14.1, -15.65, 19.11, -78.3, brightWhiteMat, undefined, true);

  // Full-height structural concrete shear walls on Rear (-8.55) & North (-85.1) rising to y = 19.1m (Photo 3!)
  addBox(forklikGroup, 0.34, 19.05, 13.7, -8.55, 9.525, -78.3, forklikInteriorWallMat);
  addBox(forklikGroup, 14.2, 19.05, 0.34, -15.65, 9.525, -85.1, forklikPlanterMat);

  // Span the second-floor doorway with the beam above the billiard lounge.
  for (const ix of [-20.8, -15.6, -10.8]) {
    for (const iz of [-82.2, -78.3, -74.4]) {
      const base = ix === -15.6 && iz === -78.3 ? 8.66 : 4.35;
      addBox(forklikGroup, 0.38, 18.75-base, 0.38, ix, (18.75+base)/2, iz, brightWhiteMat);
    }
  }

  // Interior cafe/billiard tables across L2, L3, L4 + white potted indoor plants along L2 front glass sill!
  for (const fy of [8.94, 13.49]) {
    for (const tz of [-82.4, -79.6, -76.8, -74.0]) {
      addBox(forklikGroup, 1.15, 0.06, 1.35, -19.6, fy + 0.72, tz, darkWoodMat);
      addBox(forklikGroup, 0.12, 0.72, 0.12, -19.6, fy + 0.36, tz, darkSteelMat);
    }
  }
  const fkPlantDummy = new THREE.Object3D();
  const fkPlantCards: THREE.Matrix4[] = [];
  for (let pz = -83.8; pz <= -72.8; pz += 1.55) {
    addBox(forklikGroup, 0.26, 0.28, 0.26, -22.25, 4.66, pz, brightWhiteMat);
    for (let k = 0; k < 2; k += 1) {
      fkPlantDummy.position.set(-22.25, 4.98 + k * 0.14, pz);
      fkPlantDummy.rotation.set(0.1 * k, pz * 1.3 + k, -0.08 * k);
      fkPlantDummy.scale.set(0.46, 0.48, 0.46);
      fkPlantDummy.updateMatrix();
      fkPlantCards.push(fkPlantDummy.matrix.clone());
    }
  }
  const fkPlantInst = new THREE.InstancedMesh(oppCrossedLeafGeo, oppBotanicalLeafMat, fkPlantCards.length);
  const fkLeafColor = new THREE.Color(0x3a702e);
  for (let i = 0; i < fkPlantCards.length; i += 1) {
    fkPlantInst.setMatrixAt(i, fkPlantCards[i]);
    fkPlantInst.setColorAt(i, fkLeafColor);
  }
  fkPlantInst.instanceMatrix.needsUpdate = true;
  if (fkPlantInst.instanceColor) fkPlantInst.instanceColor.needsUpdate = true;
  forklikGroup.add(fkPlantInst);

  // Bright linear fluorescent ceiling tubes shining through glass L2, L3 & L4
  for (const ly of [8.54, 13.08, 17.65]) {
    for (const [lx, lz, rotY] of [
      [-21.0, -81.8, 0.18],
      [-21.0, -78.2, 0.0],
      [-21.0, -74.6, -0.18],
      [-17.4, -81.2, 0.0],
      [-17.4, -75.4, 0.0],
    ] as const) {
      const tube = addBox(forklikGroup, 2.3, 0.1, 0.26, lx, ly, lz, forklikCeilingLightMat);
      tube.rotation.y = rotY;
    }
  }

  // Translucent dark-tinted glass curtain wall wrapping West (-X) & South (+Z) facades across L2, L3 & L4 (y = 4.26..17.95)
  addBox(forklikGroup, 0.08, 13.7, 13.6, -22.74, 11.1, -78.3, forklikGlassMat);
  addBox(forklikGroup, 14.2, 13.7, 0.08, -15.65, 11.1, -71.5, forklikGlassMat);

  // Upper L4 bright-white concrete clerestory spandrel band & recessed dark penthouse windows (y = 17.45..18.7)
  addBox(forklikGroup, 0.26, 0.42, 13.78, -22.7, 17.65, -78.3, brightWhiteMat);
  addBox(forklikGroup, 14.3, 0.42, 0.26, -15.65, 17.65, -71.48, brightWhiteMat);
  addBox(forklikGroup, 0.22, 0.92, 13.7, -22.52, 18.28, -78.3, darkWindowMat);
  for (let pz = -84.6; pz <= -71.8; pz += 1.8) {
    addBox(forklikGroup, 0.28, 1.0, 0.34, -22.7, 18.28, pz, brightWhiteMat);
  }

  // Crisp exterior dark-steel curtain-wall horizontal floor spandrels, balcony ledges & safety handrails (Photo 3!)
  for (const my of [4.26, 6.55, 8.8, 11.08, 13.35, 15.65, 17.45, 18.82]) {
    addBox(forklikGroup, 0.2, 0.16, 13.8, -22.8, my, -78.3, darkSteelMat);
    addBox(forklikGroup, 14.42, 0.16, 0.2, -15.65, my, -71.46, darkSteelMat);
  }
  for (const railY of [5.32, 9.86, 14.42]) {
    addBox(forklikGroup, 0.05, 0.05, 13.78, -22.88, railY, -78.3, darkSteelMat);
    addBox(forklikGroup, 14.4, 0.05, 0.05, -15.65, railY, -71.42, darkSteelMat);
  }
  // Full-height vertical aluminum mullions wrapping West & South curtain walls (y = 4.26..18.82)
  for (let mz = -85.0; mz <= -71.5; mz += 1.68) {
    addBox(forklikGroup, 0.14, 14.6, 0.08, -22.8, 11.55, mz, darkSteelMat);
  }
  for (let mx = -22.6; mx <= -8.6; mx += 2.3) {
    addBox(forklikGroup, 0.08, 14.6, 0.14, mx, 11.55, -71.46, darkSteelMat);
  }
  // Signature slim vertical exterior steel louver fins wrapping South-West corner & South edge across all 3 upper glass floors (Photo 3!)
  for (let fl = 0; fl < 6; fl += 1) {
    addBox(forklikGroup, 0.05, 14.6, 0.05, -22.94, 11.55, -73.15 + fl * 0.34, darkSteelMat);
  }
  for (let sl = 0; sl < 6; sl += 1) {
    addBox(forklikGroup, 0.05, 14.6, 0.05, -22.65 + sl * 0.45, 11.55, -71.36, darkSteelMat);
  }

  // Left (North) concrete boundary wall separating Forklik from Circle K, electrical cabinet & iconic "CAFE & BILLIARD" shield pole sign (Photo 3 left!)
  addBox(forklikGroup, 11.8, 2.55, 0.28, -23.6, 1.275, -89.26, forklikPlanterMat, undefined, true);
  addBox(forklikGroup, 0.42, 1.48, 0.36, -29.22, 0.74, -89.05, darkConcreteMat, undefined, true);
  addBox(forklikGroup, 0.32, 0.92, 0.04, -29.22, 0.88, -88.86, galvPoleMat);

  // Tall black steel pole + black-and-yellow "CAFE & BILLIARD" shield sign right beside North exit gate (Photo 3 left!)
  const cbPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.075, 4.4, 10)), darkSteelMat);
  cbPole.position.set(-27.45, 2.2, -85.1);
  forklikGroup.add(cbPole);
  const cbSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.52, 1.62)), cafeBilliardMat);
  cbSign.position.set(-27.54, 4.52, -85.1);
  cbSign.rotation.y = -Math.PI / 2;
  forklikGroup.add(cbSign);

  // Wide Smooth Grey Concrete Front Planter Wall (x = -27.9, z = -85.4 .. -71.8 [13.6m wide!], h = 0.88m — exact Photo 1 & 3!)
  addBox(forklikGroup, 0.74, 0.86, 13.6, -27.9, 0.43, -78.6, forklikPlanterMat, undefined, true);
  addBox(forklikGroup, 0.8, 0.06, 13.66, -27.9, 0.88, -78.6, brightWhiteMat);
  addBox(forklikGroup, 0.56, 0.08, 13.4, -27.9, 0.87, -78.6, forklikSoilMat);
  // Rounded concrete nose curb curving smoothly into the wide South IN driveway (exact Photo 1 left!)
  const planterNose = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.52, 0.54, 0.46, 14)),
    forklikPlanterMat
  );
  planterNose.position.set(-27.58, 0.23, -71.8);
  forklikGroup.add(planterNose);

  // FULL-WIDTH 6-BAY GREY STEEL WELDED-MESH FENCE & MATCHING NORTH/SOUTH DRIVEWAY GATES (exact Photo 1 & 3!)
  const fkFenceX = -28.08;
  const fkMeshBars: THREE.Matrix4[] = [];
  const fkBarDummy = new THREE.Object3D();
  const pushMeshPanel = (zMin: number, zMax: number, yMin: number, yMax: number, xPos = fkFenceX) => {
    const span = zMax - zMin;
    const zMid = (zMin + zMax) * 0.5;
    const h = yMax - yMin;
    const yMid = (yMin + yMax) * 0.5;
    addBox(forklikGroup, 0.05, 0.05, span, xPos, yMax, zMid, meshFenceGreyMat);
    addBox(forklikGroup, 0.05, 0.05, span, xPos, yMid, zMid, meshFenceGreyMat);
    addBox(forklikGroup, 0.05, 0.05, span, xPos, yMin, zMid, meshFenceGreyMat);
    addBox(forklikGroup, 0.055, h + 0.04, 0.055, xPos, yMid, zMin, meshFenceGreyMat);
    addBox(forklikGroup, 0.055, h + 0.04, 0.055, xPos, yMid, zMax, meshFenceGreyMat);
    for (let wz = zMin + 0.18; wz < zMax - 0.08; wz += 0.18) {
      fkBarDummy.position.set(xPos, yMid, wz);
      fkBarDummy.rotation.set(0, 0, 0);
      fkBarDummy.scale.set(0.014, h, 0.014);
      fkBarDummy.updateMatrix();
      fkMeshBars.push(fkBarDummy.matrix.clone());
    }
    for (let wy = yMin + 0.2; wy < yMax - 0.08; wy += 0.2) {
      fkBarDummy.position.set(xPos, wy, zMid);
      fkBarDummy.rotation.set(0, 0, 0);
      fkBarDummy.scale.set(0.014, 0.014, span);
      fkBarDummy.updateMatrix();
      fkMeshBars.push(fkBarDummy.matrix.clone());
    }
  };
  // 1) 6-bay welded-mesh fence spanning z = -85.4 .. -71.8 — leaving a HUGE 6.4m wide open South IN driveway (z = -71.8 .. -65.4)!
  for (let bay = 0; bay < 6; bay += 1) {
    const z0 = -85.4 + bay * (13.6 / 6);
    pushMeshPanel(z0, z0 + 13.6 / 6, 0.9, 2.24);
  }
  // 2) North exit ramp steel mesh gate (solid grey bottom skirt + upper mesh, z = -89.1 .. -85.5, Photo 3 far left!)
  addBox(forklikGroup, 0.06, 0.78, 3.55, fkFenceX, 0.48, -87.3, meshFenceGreyMat, undefined, true);
  pushMeshPanel(-89.08, -85.52, 0.88, 2.22);
  // 3) South entry driveway steel mesh gate leaf folded cleanly OPEN along far South edge (z = -64.15, 100% clear of 6.4m driveway!)
  addBox(forklikGroup, 1.35, 0.58, 0.06, fkFenceX + 0.68, 0.36, -64.15, meshFenceGreyMat, undefined, true);
  addBox(forklikGroup, 1.35, 0.05, 0.05, fkFenceX + 0.68, 2.16, -64.15, meshFenceGreyMat);
  addBox(forklikGroup, 0.05, 1.62, 0.05, fkFenceX + 1.34, 1.37, -64.15, meshFenceGreyMat);
  addBox(forklikGroup, 0.05, 1.62, 0.05, fkFenceX + 0.04, 1.37, -64.15, meshFenceGreyMat);

  const fkMeshInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(1, 1, 1)), meshFenceGreyMat, fkMeshBars.length);
  for (let i = 0; i < fkMeshBars.length; i += 1) {
    fkMeshInst.setMatrixAt(i, fkMeshBars[i]);
  }
  fkMeshInst.instanceMatrix.needsUpdate = true;
  forklikGroup.add(fkMeshInst);

  // Red "OUT" sign on North corner + Photo 1 & 3 exact golden-yellow vertical "IN" sign on South corner of mesh fence!
  const outSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.4, 0.4)), outRedSignMat);
  outSign.position.set(fkFenceX - 0.045, 1.56, -85.46);
  outSign.rotation.y = -Math.PI / 2;
  forklikGroup.add(outSign);

  const inSignFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.34, 0.68)), yellowInSignMat);
  inSignFace.position.set(fkFenceX - 0.045, 1.24, -71.92);
  inSignFace.rotation.y = -Math.PI / 2;
  forklikGroup.add(inSignFace);

  // Lush botanical planter palms & agave shrubs growing behind the mesh fence & Forklik letters (alpha-cutout foliage — zero low-poly balls!)
  const agaveBladeGeo = trackGeo(new THREE.PlaneGeometry(0.11, 0.68));
  for (const pz of [-84.2, -82.0, -79.8, -77.6, -75.4, -73.2, -72.1]) {
    for (let b = 0; b < 6; b += 1) {
      const ang = (b / 6) * Math.PI * 2;
      const blade = new THREE.Mesh(agaveBladeGeo, b % 2 === 0 ? forklikAgaveMat : shrubGreenMat);
      blade.position.set(-27.68 + Math.cos(ang) * 0.12, 1.15, pz + Math.sin(ang) * 0.12);
      blade.rotation.y = -ang;
      blade.rotation.z = 0.42;
      forklikGroup.add(blade);
    }
  }
  // 2 slender ornamental fan palms rising cleanly behind the yellow Forklik emblem & IN corner (exact Photo 1 & 3!)
  for (const [ppx, ppz, pph] of [
    [-26.95, -78.6, 2.75],
    [-27.1, -72.35, 2.2],
  ] as const) {
    const pTrunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.085, pph, 8)), darkWoodMat);
    pTrunk.position.set(ppx, pph * 0.5, ppz);
    forklikGroup.add(pTrunk);
    for (let f = 0; f < 7; f += 1) {
      const ang = (f / 7) * Math.PI * 2;
      const frond = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.32, 1.28)), oppBotanicalLeafMat);
      frond.position.set(ppx + Math.sin(ang) * 0.52, pph + 0.04, ppz + Math.cos(ang) * 0.52);
      frond.rotation.y = ang;
      frond.rotation.x = 0.62;
      forklikGroup.add(frond);
    }
  }

  // Giant Freestanding Illuminated Yellow "Forklik" + Circular Emblem Sign seated behind the welded-mesh fence (Photo 3!)
  for (const lz of [-80.4, -78.2, -75.8, -73.4]) {
    addBox(forklikGroup, 0.045, 0.45, 0.045, -27.78, 1.06, lz, darkSteelMat);
  }
  const forklikSign = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(7.2, 1.48)),
    forklikMat
  );
  forklikSign.rotation.y = -Math.PI / 2;
  forklikSign.position.set(-27.82, 1.58, -76.9);
  forklikGroup.add(forklikSign);

  // FOREGROUND SIDEWALK: 4 Weathered Concrete Seating Cubes clustered right in front of the yellow "Forklik" emblem (Photo 2!)
  for (const [cx, cz] of [
    [-28.88, -78.1],
    [-28.88, -77.15],
    [-28.36, -77.95],
    [-28.36, -76.95],
  ] as const) {
    addBox(forklikGroup, 0.46, 0.46, 0.46, cx, 0.23, cz, darkConcreteMat, undefined, true);
  }

  // 2 Raised stone-curbed sidewalk tree planters with lush alpha-cutout botanical groundcover (aligned with Angsana trees at -84.8 & -73.8!)
  const swPlanterCards: Array<{ matrix: THREE.Matrix4; colorHex: number }> = [];
  const swPlanterDummy = new THREE.Object3D();
  const swPlanterColors = [0x3b702c, 0x528c38, 0x6ba645, 0x2a5422] as const;
  for (const pz of [-84.8, -73.8]) {
    addBox(forklikGroup, 1.14, 0.16, 2.24, -28.74, 0.08, pz, forklikPlanterMat, undefined, true);
    addBox(forklikGroup, 0.92, 0.14, 2.02, -28.74, 0.1, pz, forklikSoilMat);
    for (let k = 0; k < 12; k += 1) {
      const a = (k / 12) * Math.PI * 2;
      swPlanterDummy.position.set(-28.74 + Math.cos(a) * 0.34, 0.34 + (k % 3) * 0.06, pz + Math.sin(a) * 0.78);
      swPlanterDummy.rotation.set(((k % 3) - 1) * 0.18, k * 0.9, ((k % 5) - 2) * 0.12);
      const sc = 0.44 + (k % 3) * 0.1;
      swPlanterDummy.scale.set(sc, sc * 0.78, sc);
      swPlanterDummy.updateMatrix();
      swPlanterCards.push({ matrix: swPlanterDummy.matrix.clone(), colorHex: swPlanterColors[k % swPlanterColors.length] });
    }
  }
  const swPlanterInst = new THREE.InstancedMesh(oppCrossedLeafGeo, oppBotanicalLeafMat, swPlanterCards.length);
  const swPCol = new THREE.Color();
  for (let i = 0; i < swPlanterCards.length; i += 1) {
    swPlanterInst.setMatrixAt(i, swPlanterCards[i].matrix);
    swPCol.setHex(swPlanterCards[i].colorHex);
    swPlanterInst.setColorAt(i, swPCol);
  }
  swPlanterInst.instanceMatrix.needsUpdate = true;
  if (swPlanterInst.instanceColor) swPlanterInst.instanceColor.needsUpdate = true;
  forklikGroup.add(swPlanterInst);

  // Photo 1 & 3 exact WIDE 6.4m Bandung striped terracotta-red & grey granite sidewalk driveway apron (z = -71.8..-65.4!)
  const stripedApron = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.48, 6.4)), stripedApronMat);
  stripedApron.rotation.x = -Math.PI / 2;
  stripedApron.position.set(-29.02, 0.085, -68.6);
  forklikGroup.add(stripedApron);
  // Subtle weathered broken-stone repair patch on left/North corner of driveway apron (exact Photo 1 bottom-left!)
  addBox(forklikGroup, 1.05, 0.025, 1.15, -29.02, 0.082, -71.55, forklikSoilMat);
  for (const [rx, rz] of [
    [-29.2, -71.7],
    [-28.85, -71.45],
    [-29.15, -71.3],
    [-28.78, -71.72],
  ] as const) {
    addBox(forklikGroup, 0.24, 0.04, 0.28, rx, 0.09, rz, concretePlasterMat);
  }

  // Far-South Edge of Forklik (z = -65.5 .. -63.82 — 100% CLEAR of the 6.4m wide driveway & side alley, strictly x >= -29.85!):
  // 1:1 Photo-exact Dark Glass Rear Kiosk + Blue Plastic Armchair + Weathered Concrete Pos Satpam + Wooden Bench +
  // Flush 2-Tier Black-Framed NOTARIS/PPAT Sign + Dark-Grey Wire-Mesh Security Gate + Creeping Tropical Vines!
  const weatheredPosWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd6d5ce, roughness: 0.9, metalness: 0.02 })
  );
  const weatheredCanopyConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa4a39b, roughness: 0.94, metalness: 0.02 })
  );
  const posWoodBenchMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4d3a2c, roughness: 0.85 })
  );
  const posPlasticBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42, metalness: 0.05 })
  );
  const posDarkGateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b3f46, roughness: 0.72, metalness: 0.42 })
  );

  // A. Dark Glass-and-Steel Rear Kiosk Booth (Photo 2 left side, x = -23.1 .. -21.2)
  addBox(forklikGroup, 1.9, 2.32, 1.44, -22.15, 1.16, -64.56, darkSteelMat, undefined, true);
  addBox(forklikGroup, 1.72, 1.85, 0.06, -22.15, 1.24, -65.28, darkWindowMat);
  for (const kx of [-22.62, -21.68]) {
    addBox(forklikGroup, 0.045, 2.25, 0.08, kx, 1.16, -65.28, darkSteelMat);
  }
  const rearKioskRoof = addBox(forklikGroup, 2.1, 0.08, 1.62, -22.15, 2.38, -64.58, darkSteelMat, undefined, true);
  rearKioskRoof.rotation.x = -0.08;
  // Royal-blue molded plastic monobloc armchair + leaning mop/broom beside dark kiosk (Photo 2 left!)
  const blueChair = new THREE.Group();
  blueChair.position.set(-23.08, 0.14, -65.16);
  blueChair.rotation.y = 0.12;
  addBox(blueChair, 0.46, 0.05, 0.44, 0, 0.42, 0, posPlasticBlueMat);
  const chairBack = addBox(blueChair, 0.46, 0.44, 0.05, 0, 0.65, 0.2, posPlasticBlueMat);
  chairBack.rotation.x = 0.12;
  addBox(blueChair, 0.05, 0.22, 0.42, -0.21, 0.54, 0.02, posPlasticBlueMat);
  addBox(blueChair, 0.05, 0.22, 0.42, 0.21, 0.54, 0.02, posPlasticBlueMat);
  for (const [lx, lz] of [
    [-0.19, -0.18],
    [0.19, -0.18],
    [-0.19, 0.18],
    [0.19, 0.18],
  ] as const) {
    addBox(blueChair, 0.04, 0.42, 0.04, lx, 0.21, lz, posPlasticBlueMat);
  }
  forklikGroup.add(blueChair);
  const mopStick = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 1.18, 6)),
    galvPoleMat
  );
  mopStick.position.set(-22.78, 0.72, -65.24);
  mopStick.rotation.z = -0.18;
  forklikGroup.add(mopStick);

  // B. Weathered Concrete Pos Satpam on Raised Tiled Veranda Plinth (Photo 2 center!)
  addBox(forklikGroup, 3.45, 0.14, 1.82, -25.18, 0.07, -64.64, concretePlasterMat, undefined, true);
  addBox(forklikGroup, 3.48, 0.14, 0.06, -25.18, 0.07, -65.54, darkSteelMat);
  // Dirty-white weathered concrete booth body + thick cantilevered rain-streaked concrete canopy slab
  addBox(forklikGroup, 2.45, 2.64, 1.42, -25.15, 1.46, -64.54, weatheredPosWhiteMat, undefined, true);
  addBox(forklikGroup, 3.45, 0.38, 1.98, -25.2, 2.94, -64.62, weatheredCanopyConcreteMat, undefined, true);
  addBox(forklikGroup, 3.48, 0.05, 2.0, -25.2, 2.74, -64.62, darkConcreteMat);
  // Recessed dark doorway (North driveway side), side window (West gate side), & small blue wall notice decal
  addBox(forklikGroup, 0.86, 2.04, 0.08, -25.84, 1.16, -65.24, darkWindowMat);
  addBox(forklikGroup, 0.08, 1.02, 0.76, -26.36, 1.66, -64.45, darkWindowMat);
  addBox(forklikGroup, 0.22, 0.34, 0.02, -24.72, 1.54, -65.26, posPlasticBlueMat);
  // Weathered dark-wood slatted veranda bench sitting on tiled plinth against North wall (Photo 2!)
  const benchGrp = new THREE.Group();
  benchGrp.position.set(-24.62, 0.14, -65.34);
  addBox(benchGrp, 1.12, 0.055, 0.38, 0, 0.44, 0, posWoodBenchMat);
  addBox(benchGrp, 1.12, 0.14, 0.045, 0, 0.72, 0.17, posWoodBenchMat);
  addBox(benchGrp, 1.12, 0.12, 0.045, 0, 0.9, 0.17, posWoodBenchMat);
  for (const bx of [-0.48, 0.48]) {
    addBox(benchGrp, 0.05, 0.44, 0.05, bx, 0.22, -0.15, posWoodBenchMat);
    addBox(benchGrp, 0.05, 0.94, 0.05, bx, 0.47, 0.17, posWoodBenchMat);
    addBox(benchGrp, 0.04, 0.04, 0.34, bx, 0.18, 0.01, posWoodBenchMat);
  }
  forklikGroup.add(benchGrp);

  // C. Flush Black-Framed 2-Tier "NOTARIS / PPAT" Sign mounted at Pos Satpam Front-North Corner (Photo 2!)
  addBox(forklikGroup, 0.56, 0.42, 0.96, -26.68, 0.21, -65.12, weatheredCanopyConcreteMat);
  for (const sz of [-65.58, -64.66]) {
    addBox(forklikGroup, 0.045, 3.22, 0.045, -26.54, 1.61, sz, darkSteelMat);
  }
  addBox(forklikGroup, 0.06, 1.48, 1.04, -26.56, 2.38, -65.12, darkSteelMat);
  const notarisFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.98, 1.42)),
    notarisSignMat
  );
  notarisFace.position.set(-26.6, 2.38, -65.12);
  notarisFace.rotation.y = -Math.PI / 2;
  forklikGroup.add(notarisFace);

  // D. Dark-Grey Steel & Wire-Mesh Security Gate + Lush Creeping Tropical Vines (Photo 2 right!)
  const gateX = -27.25;
  addBox(forklikGroup, 0.06, 0.38, 1.24, gateX, 0.19, -64.44, posDarkGateMat);
  addBox(forklikGroup, 0.06, 0.06, 1.24, gateX, 0.88, -64.44, posDarkGateMat);
  addBox(forklikGroup, 0.06, 0.06, 1.24, gateX, 1.66, -64.44, posDarkGateMat);
  for (const gz of [-65.04, -63.84]) {
    addBox(forklikGroup, 0.07, 1.68, 0.07, gateX, 0.84, gz, posDarkGateMat);
  }
  for (let vi = 1; vi <= 6; vi += 1) {
    const vz = -65.04 + (vi / 7) * 1.2;
    addBox(forklikGroup, 0.018, 1.28, 0.018, gateX, 1.02, vz, posDarkGateMat);
  }
  for (const hy of [0.56, 0.72, 1.12, 1.38]) {
    addBox(forklikGroup, 0.016, 0.016, 1.2, gateX, hy, -64.44, posDarkGateMat);
  }

  // Lush dark-green creeping vines climbing out of corner planter behind NOTARIS sign & canopy edge (Photo 2!)
  const vinePositions: ReadonlyArray<readonly [number, number, number, number]> = [
    [-26.68, 0.65, -65.05, 0.56],
    [-26.62, 1.15, -65.18, 0.58],
    [-26.55, 1.55, -64.82, 0.52],
    [-26.48, 2.05, -64.55, 0.54],
    [-26.52, 2.85, -64.5, 0.62],
    [-26.6, 3.18, -65.15, 0.64],
    [-26.82, 1.35, -64.42, 0.52],
    [-26.95, 0.88, -64.1, 0.48],
  ];
  const vineInst = new THREE.InstancedMesh(oppCrossedLeafGeo, oppBotanicalLeafMat, vinePositions.length);
  const vineDummy = new THREE.Object3D();
  const vineCol = new THREE.Color();
  vinePositions.forEach(([vx, vy, vz, sc], idx) => {
    vineDummy.position.set(vx, vy, vz);
    vineDummy.rotation.set((idx % 3) * 0.25, idx * 1.1, ((idx % 2) - 0.5) * 0.22);
    vineDummy.scale.set(sc, sc * 0.9, sc);
    vineDummy.updateMatrix();
    vineInst.setMatrixAt(idx, vineDummy.matrix);
    vineCol.setHex(idx % 2 === 0 ? 0x254d1e : 0x366927);
    vineInst.setColorAt(idx, vineCol);
  });
  vineInst.instanceMatrix.needsUpdate = true;
  if (vineInst.instanceColor) vineInst.instanceColor.needsUpdate = true;
  forklikGroup.add(vineInst);

  group.add(forklikGroup);
  const levelTwo = new THREE.Group();
  levelTwo.name = 'Forklik-L2';
  levelTwo.position.set(-22.75,4.52,-85.1);
  levelTwo.rotation.y = -Math.PI / 2;
  forklikGroup.add(levelTwo);
  const floorReady = options.loadExternalModels
    ? loadDuBuilding(levelTwo,'Forklik-L2.glb',{
        disposed: () => blockDisposed, trackGeo, trackMat, trackTex,
      }).catch(error => console.warn('Forklik L2',error))
    : Promise.resolve();

  // =========================================================================
  // 4. STREET-FOOD & COFFEE GEROBACKS CONTAINER
  //    (Jackal Holidays West & North sidewalk PKL carts are now built inside JackalHolidaysBuilder!)
  // =========================================================================
  const gerobaksGroup = new THREE.Group();
  gerobaksGroup.name = 'DipatiUkurSmartOppositeGerobaks';
  group.add(gerobaksGroup);

  const dispose = () => {
    blockDisposed = true;
    jackalComplex.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  const assetsReady = Promise.all([jackalComplex.assetsReady,floorReady]).then(() => {});
  return { group, assetsReady, carSlots, bikeSlots, dispose };
}
