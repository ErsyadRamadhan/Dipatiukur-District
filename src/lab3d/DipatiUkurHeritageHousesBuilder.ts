import * as THREE from 'three';
import { DIPATI_UKUR_SHIFT_X } from './labLayout';
import { createBotanicalLeafClusterTexture } from './CourtyardVisualAssets';

export interface DipatiUkurHeritageHousesOptions {
  groundY: number;
}

export interface DipatiUkurHeritageHousesHandle {
  group: THREE.Group;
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

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Weathered Bandung colonial S-profile terracotta clay roof tiles ("genteng tanah liat tua")
 * with warm burnt-sienna/brown variation, mossy algae patina, and crisp horizontal overlap shadows.
 */
function createTerracottaClayTileRoofTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(512, 512);
  if (!created) return null;
  const { canvas, ctx } = created;
  const rng = makeRng(4411);

  ctx.fillStyle = '#7c4329';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 16;
  const rowH = 512 / rows;
  const colW = 512 / cols;

  for (let r = 0; r < rows; r += 1) {
    const y = r * rowH;
    for (let c = 0; c < cols; c += 1) {
      const x = c * colW;
      const tone = rng();
      const baseR = Math.round(118 + tone * 52);
      const baseG = Math.round(62 + tone * 30);
      const baseB = Math.round(36 + tone * 20);
      const grad = ctx.createLinearGradient(x, y, x + colW, y);
      grad.addColorStop(0, `rgb(${Math.max(30, baseR - 32)},${Math.max(20, baseG - 22)},${Math.max(15, baseB - 14)})`);
      grad.addColorStop(0.45, `rgb(${baseR},${baseG},${baseB})`);
      grad.addColorStop(0.8, `rgb(${Math.min(220, baseR + 18)},${Math.min(180, baseG + 12)},${Math.min(150, baseB + 8)})`);
      grad.addColorStop(1, `rgb(${Math.max(25, baseR - 38)},${Math.max(18, baseG - 26)},${Math.max(12, baseB - 18)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, colW, rowH);

      // Dark moss/soot patches common on mature Bandung heritage roofs
      if (rng() > 0.56) {
        ctx.fillStyle = `rgba(38, 42, 28, ${0.22 + rng() * 0.34})`;
        ctx.fillRect(x + rng() * 6, y + rng() * 8, colW * 0.72, rowH * 0.66);
      }
    }
    // Crisp lower tile lip shadow
    ctx.fillStyle = 'rgba(22, 12, 8, 0.46)';
    ctx.fillRect(0, y + rowH - 3, 512, 3);
    ctx.fillStyle = 'rgba(235, 195, 160, 0.12)';
    ctx.fillRect(0, y, 512, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return trackTex(tex);
}

/**
 * Aged Bandung concrete perimeter wall with mossy green bottom dampness, vertical rain streaks,
 * faded graffiti street tags ("GANK", "DU"), and pasted white street flyers on South section.
 */
function createWeatheredMossyWallTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture,
  withGraffiti: boolean
): THREE.CanvasTexture | null {
  const created = makeCanvas(512, 256);
  if (!created) return null;
  const { canvas, ctx } = created;
  const rng = makeRng(withGraffiti ? 7731 : 7712);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#c8cbc4');
  grad.addColorStop(0.55, '#b6bab2');
  grad.addColorStop(1, '#7f857a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle plaster grain & rain streaks
  for (let i = 0; i < 420; i += 1) {
    const rx = rng() * 512;
    const ry = rng() * 256;
    const rw = 2 + rng() * 14;
    const rh = 6 + rng() * 38;
    ctx.fillStyle =
      rng() > 0.48
        ? `rgba(74, 80, 72, ${0.05 + rng() * 0.1})`
        : `rgba(242, 244, 238, ${0.05 + rng() * 0.08})`;
    ctx.fillRect(rx, ry, rw, rh);
  }

  // Dark mossy damp band along top & bottom edges
  const mossBottom = ctx.createLinearGradient(0, 190, 0, 256);
  mossBottom.addColorStop(0, 'rgba(54, 72, 42, 0)');
  mossBottom.addColorStop(1, 'rgba(42, 58, 32, 0.56)');
  ctx.fillStyle = mossBottom;
  ctx.fillRect(0, 190, 512, 66);

  ctx.fillStyle = 'rgba(48, 56, 44, 0.34)';
  ctx.fillRect(0, 0, 512, 16);

  if (withGraffiti) {
    // Authentic Bandung monochrome street graffiti tags matching Photo 3 low wall
    ctx.save();
    ctx.strokeStyle = 'rgba(42, 46, 52, 0.52)';
    ctx.lineWidth = 4;
    ctx.font = 'italic 900 42px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = 'rgba(58, 62, 68, 0.36)';
    ctx.fillText('979', 36, 128);
    ctx.strokeText('979', 36, 128);

    ctx.font = '900 54px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = 'rgba(48, 52, 58, 0.38)';
    ctx.fillText('GANK', 248, 178);
    ctx.strokeText('GANK', 248, 178);

    // Subtle pasted weathered white paper flyers on right side (Photo 3 far right)
    for (const [fx, fy, fw, fh] of [
      [428, 38, 34, 48],
      [468, 44, 32, 46],
      [442, 102, 46, 58],
    ] as const) {
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(fx, fy, fw, fh);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(fx + 5, fy + 8, fw - 10, 5);
      ctx.fillRect(fx + 5, fy + 18, fw - 14, 3);
      ctx.fillRect(fx + 5, fy + 26, fw - 12, 3);
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(withGraffiti ? 2 : 3, 1);
  return trackTex(tex);
}

/**
 * Photo 2 exact bright yellow & royal-blue "DIJUAL" property sale sign on cream sliding gate.
 */
function createDijualSignTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(512, 320);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 320);

  // Crisp white upper band with bold royal-blue "DIJUAL"
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(14, 14, 484, 152);

  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 304);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1e3a8a';
  ctx.font = '900 106px "Segoe UI", Arial, sans-serif';
  ctx.fillText('DIJUAL', 256, 94);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 44px "Segoe UI", Arial, sans-serif';
  ctx.fillText('HUB: 0812-2041-8890', 256, 214);

  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText('TANPA PERANTARA • DIPATI UKUR', 256, 268);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Photo 1 exact Indonesian "DILARANG PARKIR" red circle with diagonal slash over bold black P.
 */
function createNoParkingSignTexture(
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
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 144px "Segoe UI", Arial, sans-serif';
  ctx.fillText('P', 132, 136);

  // Red prohibition slash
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
 * Dried fallen Angsana leaf-litter roof awning texture for the small open-gate warung beside SPPG.
 */
function createLeafLitterAwningTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 256);
  if (!created) return null;
  const { canvas, ctx } = created;
  ctx.fillStyle = '#3b2b1e';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle dark corrugated roof ribs underneath
  for (let x = 0; x < 256; x += 10) {
    ctx.fillStyle = 'rgba(18, 14, 10, 0.35)';
    ctx.fillRect(x, 0, 4, 256);
  }
  // Dense mottled layer of fallen dried russet/tan/ochre Angsana leaves
  const leafColors = ['#7c4a26', '#9a6335', '#61391c', '#b4824e', '#4b2d18', '#c69963'];
  let s = 4421;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 620; i += 1) {
    ctx.fillStyle = leafColors[i % leafColors.length];
    ctx.save();
    ctx.translate(rand() * 256, rand() * 256);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4 + rand() * 7, 2 + rand() * 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Small sprouting green moss/weed tuft on roof corner
  ctx.fillStyle = '#3d6b28';
  for (let w = 0; w < 14; w += 1) {
    ctx.beginPath();
    ctx.arc(46 + rand() * 26, 36 + rand() * 22, 4 + rand() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  return trackTex(tex);
}

/**
 * Weathered black wooden sign with golden-yellow "SEDIA LOTEK <-" mounted on right BRC gate leaf.
 */
function createSediaLotekSignTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 256);
  if (!created) return null;
  const { canvas, ctx } = created;
  ctx.fillStyle = '#191412';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#785a3c';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eab308';
  ctx.font = '900 54px "Segoe UI", Arial, sans-serif';
  ctx.fillText('SEDIA', 128, 86);
  ctx.font = '900 58px "Segoe UI", Arial, sans-serif';
  ctx.fillText('LOTEK', 128, 154);
  // Bold yellow left-pointing arrow into the warung gate
  ctx.fillRect(92, 194, 96, 16);
  ctx.beginPath();
  ctx.moveTo(96, 176);
  ctx.lineTo(54, 202);
  ctx.lineTo(96, 228);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * 2x2 Indonesian lotek / gado-gado / karedok / kupat tahu food photo collage poster leaning on right gate.
 */
function createLotekFoodCollageTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 256);
  if (!created) return null;
  const { canvas, ctx } = created;
  ctx.fillStyle = '#1e1b18';
  ctx.fillRect(0, 0, 256, 256);
  const dishes: ReadonlyArray<readonly [number, number, string, string, string]> = [
    [64, 64, '#f8fafc', '#854d0e', '#4d7c0f'],
    [192, 64, '#fef3c7', '#92400e', '#dc2626'],
    [64, 192, '#e2e8f0', '#713f12', '#15803d'],
    [192, 192, '#f8fafc', '#a16207', '#eab308'],
  ];
  for (const [cx, cy, plate, sauce, veg] of dishes) {
    ctx.fillStyle = '#2e2620';
    ctx.fillRect(cx - 58, cy - 58, 116, 116);
    ctx.fillStyle = plate;
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sauce;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = veg;
    ctx.beginPath();
    ctx.arc(cx - 10, cy - 8, 13, 0, Math.PI * 2);
    ctx.arc(cx + 12, cy + 6, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(cx + 8, cy - 10, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Vertical warm orange X-banner with cheerful cartoon chef holding a cloche tray (Photo 2 left interior).
 */
function createOrangeChefBannerTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 512);
  if (!created) return null;
  const { canvas, ctx } = created;
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#f59e0b');
  bg.addColorStop(0.55, '#ea7c2a');
  bg.addColorStop(1, '#d96b1f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle top menu lines
  ctx.fillStyle = '#fff7ed';
  ctx.textAlign = 'center';
  ctx.font = '900 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText('WARUNG', 128, 74);
  ctx.fillText('LOTEK & NASI', 128, 112);

  // Cartoon chef figure in lower half
  // Chef white coat
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(56, 360, 118, 148, 22);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Head
  ctx.fillStyle = '#fed7aa';
  ctx.beginPath();
  ctx.arc(115, 326, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Eyes & smile
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(102, 320, 4, 0, Math.PI * 2);
  ctx.arc(128, 320, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(115, 332, 12, 0.1, Math.PI - 0.1);
  ctx.stroke();
  // Tall puffy white chef toque hat
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(92, 272, 22, 0, Math.PI * 2);
  ctx.arc(116, 260, 26, 0, Math.PI * 2);
  ctx.arc(140, 272, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(86, 274, 58, 24);
  // Silver cloche serving tray held up on right
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(192, 312, 38, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(148, 312, 88, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Small white-and-indigo sidewalk standing menu sign ("WARUNG LOTEK / Rp 15.000", Photos 1 & 2).
 */
function createSidewalkMenuStandTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 256);
  if (!created) return null;
  const { canvas, ctx } = created;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#312e81';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);
  ctx.fillStyle = '#312e81';
  ctx.fillRect(10, 10, 236, 76);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 24px "Segoe UI", Arial, sans-serif';
  ctx.fillText('WARUNG LOTEK', 128, 44);
  ctx.font = '700 17px "Segoe UI", Arial, sans-serif';
  ctx.fillText('& MASAKAN SUNDA', 128, 70);
  ctx.fillStyle = '#1e1b4b';
  ctx.font = '800 22px "Segoe UI", Arial, sans-serif';
  ctx.fillText('LOTEK • KAREDOK', 128, 134);
  ctx.fillText('NASI TIMBEL', 128, 170);
  ctx.font = '900 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Rp 15.000', 128, 218);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Black starling coffee bicycle box ("SEDIA KOPI SEDUH & ROKO", Photo 1 bottom-right).
 */
function createKopiSeduhBikeBoxTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 256);
  if (!created) return null;
  const { canvas, ctx } = created;
  ctx.fillStyle = '#15171a';
  ctx.fillRect(0, 0, 256, 256);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 40px "Segoe UI", Arial, sans-serif';
  ctx.fillText('SEDIA', 128, 56);
  ctx.fillText('KOPI', 128, 104);
  ctx.fillText('SEDUH', 128, 152);
  ctx.font = '900 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText('&', 128, 192);
  ctx.font = '900 42px "Segoe UI", Arial, sans-serif';
  ctx.fillText('ROKO', 128, 238);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Weathered concrete gate pillar overlay with black graffiti tags & "DI KOST / KAMAR" white flyer (Photos 1 & 2).
 */
function createPillarGraffitiFlyerTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(128, 256);
  if (!created) return null;
  const { canvas, ctx } = created;
  ctx.fillStyle = '#8e908a';
  ctx.fillRect(0, 0, 128, 256);
  // White "DI KOST / KAMAR" flyer pasted near top
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(10, 24, 108, 48);
  ctx.fillStyle = '#1e293b';
  ctx.textAlign = 'center';
  ctx.font = '900 18px "Segoe UI", Arial, sans-serif';
  ctx.fillText('DI KOST', 64, 46);
  ctx.fillText('KAMAR', 64, 65);
  // Torn weathered paper flyer & black street graffiti scrawl below
  ctx.fillStyle = '#d6d3cb';
  ctx.fillRect(22, 118, 76, 68);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(18, 92);
  ctx.bezierCurveTo(42, 76, 76, 112, 108, 88);
  ctx.moveTo(20, 204);
  ctx.bezierCurveTo(56, 184, 72, 224, 112, 198);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Alpha-cutout feathered tropical palm & banana frond blade texture with central midrib and leaflets.
 */
function createTropicalFrondTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 512);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.clearRect(0, 0, 256, 512);
  // Central stem midrib
  ctx.strokeStyle = '#3f6e28';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(128, 504);
  ctx.lineTo(128, 22);
  ctx.stroke();

  // Feathered pinnate leaflets radiating outward along the frond
  const pairs = 18;
  for (let i = 0; i < pairs; i += 1) {
    const t = i / (pairs - 1);
    const y = 472 - t * 432;
    const span = Math.sin(Math.pow(t, 0.72) * Math.PI) * 108 + 14;
    for (const side of [-1, 1]) {
      ctx.fillStyle = i % 3 === 0 ? '#5c8f38' : i % 2 === 0 ? '#42732a' : '#2d5720';
      ctx.beginPath();
      ctx.moveTo(128, y + 4);
      ctx.quadraticCurveTo(128 + side * span * 0.55, y - 16, 128 + side * span, y - 30);
      ctx.quadraticCurveTo(128 + side * span * 0.5, y - 4, 128, y - 5);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Alpha-cutout drooping forked antler fronds for epiphytic Bandung Staghorn Ferns ("tanduk rusa").
 */
function createStaghornFernTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 512);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.clearRect(0, 0, 256, 512);
  const drawAntler = (x0: number, y0: number, x1: number, y1: number, w: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 24, x1, y1);
    ctx.stroke();
  };

  // Main drooping stalk splitting into twin forked antler lobes
  drawAntler(128, 22, 118, 225, 34, '#6d9b44');
  drawAntler(118, 210, 68, 368, 26, '#5a8736');
  drawAntler(118, 210, 178, 354, 26, '#77a84c');
  drawAntler(68, 360, 34, 474, 18, '#6a9641');
  drawAntler(68, 360, 102, 486, 18, '#4e782e');
  drawAntler(178, 348, 148, 478, 18, '#5f8d3a');
  drawAntler(178, 348, 218, 466, 18, '#7eb052');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Builds a 3-plane crossed botanical leaf-cluster card geometry (identical to high-detail Angsana
 * street tree canopies — ZERO low-poly dodecahedron spheres or cone spikes!).
 */
function createCrossedLeafCardGeometry(): THREE.BufferGeometry {
  const p1 = new THREE.PlaneGeometry(1, 1);
  const p2 = new THREE.PlaneGeometry(1, 1);
  p2.rotateY(Math.PI * 0.5);
  const p3 = new THREE.PlaneGeometry(1, 1);
  p3.rotateX(Math.PI * 0.42);
  p3.rotateY(Math.PI * 0.25);

  const merged = new THREE.BufferGeometry();
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let offset = 0;

  for (const part of [p1, p2, p3]) {
    const pos = part.attributes.position;
    const norm = part.attributes.normal;
    const uv = part.attributes.uv;
    for (let i = 0; i < pos.count; i += 1) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      uvs.push(uv.getX(i), uv.getY(i));
    }
    const idx = part.index;
    if (idx) {
      for (let i = 0; i < idx.count; i += 1) {
        indices.push(idx.getX(i) + offset);
      }
    }
    offset += pos.count;
    part.dispose();
  }

  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

/**
 * Builds the hyper-detailed 1:1 **Jl. Dipati Ukur East-side Bandung Heritage Houses Row**
 * stretching continuously from **SPPG Lebak Gede** (`z = -46.8`) to **Unikommart** (`z = -14.3`),
 * matching the 3 real-life Street View photos:
 * - Zone A (`-46.8 .. -35.8`): Colonial terracotta-tile house, silver spear-top iron fence & gates,
 *   orange snack cart, concrete sitting blocks, sapling planter, "DILARANG PARKIR" sign, and
 *   tarpaulin-roofed 3-wheeled cargo motorcycle (Viar/Tossa) at `z = -37.9`.
 * - Zone B (`-35.8 .. -24.8`): Twin colonial hipped-roof heritage houses, banana & red-gold croton
 *   gardens, cream sliding gate with yellow/blue "DIJUAL" sign, dark-grey Kijang/SUV peeking from
 *   shaded driveway, and purple Camel vertical standing poster.
 * - Zone C (`-24.8 .. -14.3`): Graffiti mossy masonry wall + welded-mesh iron fence overflowing with
 *   dense tropical foliage, heritage roof behind greenery, staghorn ferns on Angsana trunks,
 *   "SOTO AYAM KHAS MADURA" & "SIOMAY & BATAGOR" wooden glass gerobaks, and far-right campaign board.
 */
export function buildDipatiUkurHeritageHouses(
  options: DipatiUkurHeritageHousesOptions
): DipatiUkurHeritageHousesHandle {
  const { groundY } = options;
  const group = new THREE.Group();
  group.name = 'DipatiUkurHeritageHousesRow';
  group.position.set(DIPATI_UKUR_SHIFT_X, groundY, 0);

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
    castShadow = false,
    receiveShadow = true
  ): THREE.Mesh => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    parent.add(m);
    return m;
  };

  // Shared textures
  const roofTileTex = createTerracottaClayTileRoofTexture(trackTex);
  const mossyWallTex = createWeatheredMossyWallTexture(trackTex, false);
  const graffitiWallTex = createWeatheredMossyWallTexture(trackTex, true);
  const dijualTex = createDijualSignTexture(trackTex);
  const noParkTex = createNoParkingSignTexture(trackTex);

  // Shared PBR materials
  const roofTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: roofTileTex ? 0xffffff : 0x8b492e,
      map: roofTileTex ?? undefined,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const roofRidgeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6b3620, roughness: 0.9, metalness: 0.04 })
  );
  const heritagePlasterCreamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdcd6c4, roughness: 0.9, metalness: 0.02 })
  );
  const heritagePlasterSageMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc8cbbd, roughness: 0.9, metalness: 0.02 })
  );
  const mossyWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: mossyWallTex ? 0xffffff : 0xaeb3aa,
      map: mossyWallTex ?? undefined,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const graffitiWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: graffitiWallTex ? 0xffffff : 0xa5aaa2,
      map: graffitiWallTex ?? undefined,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const pillarConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9ea39c, roughness: 0.92, metalness: 0.03 })
  );
  const darkConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x676b66, roughness: 0.94, metalness: 0.04 })
  );
  const drivewayPavingMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8e8b84, roughness: 0.9, metalness: 0.02 })
  );
  const soilDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x45392c, roughness: 0.96 })
  );
  const galvanizedIronMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x949ba2, roughness: 0.46, metalness: 0.56 })
  );
  const creamGateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe3dfd1, roughness: 0.52, metalness: 0.36 })
  );
  const darkTimberMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4a3121, roughness: 0.84, metalness: 0.04 })
  );
  const warmTimberMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c4d2d, roughness: 0.78, metalness: 0.05 })
  );
  const darkInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.92 })
  );
  const windowGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x263440, roughness: 0.16, metalness: 0.42 })
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x252a30, roughness: 0.58, metalness: 0.52 })
  );
  const silverPoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.38, metalness: 0.65 })
  );
  const whitePaintMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xebeff2, roughness: 0.72, metalness: 0.04 })
  );
  const drumBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.08 })
  );
  const tireRubberMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.9, metalness: 0.06 })
  );
  const suvBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.34, metalness: 0.54 })
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdce3ea, roughness: 0.22, metalness: 0.84 })
  );
  const yellowBannerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 })
  );

  // High-detail alpha-cutout botanical foliage textures & materials (ZERO low-poly dodecahedron blobs!)
  const rawLeafClusterTex = createBotanicalLeafClusterTexture();
  const botanicalLeafTex = rawLeafClusterTex ? trackTex(rawLeafClusterTex) : null;
  const botanicalLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: botanicalLeafTex ?? undefined,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const tropicalFrondTex = createTropicalFrondTexture(trackTex);
  const tropicalFrondMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tropicalFrondTex ?? undefined,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.84,
    })
  );
  const staghornTex = createStaghornFernTexture(trackTex);
  const staghornMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: staghornTex ?? undefined,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.84,
    })
  );
  const bananaStemMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b692b, roughness: 0.88 })
  );
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b3b2e, roughness: 0.94 })
  );

  // Graphic sign materials
  const dijualMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: dijualTex ?? undefined,
      roughness: 0.42,
      side: THREE.DoubleSide,
    })
  );
  const noParkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: noParkTex ?? undefined,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.36,
      side: THREE.DoubleSide,
    })
  );
  // =========================================================================
  // 1. CONTINUOUS GROUND COMPOUND SLAB & FOUNDATION SKIRT (z = -46.8 .. -14.3)
  // =========================================================================
  // Compound spans 32.5m (center z = -30.55)
  addBox(group, 17.5, 0.08, 32.5, -20.75, 0.04, -30.55, drivewayPavingMat, false, true);
  addBox(group, 17.5, 1.32, 32.5, -20.75, -0.66, -30.55, darkConcreteMat, false, true);

  // Subtle paved driveway aprons crossing the sidewalk at each gate opening
  for (const [apronZ, apronD] of [
    [-36.8, 3.2], // Photo 1 right driveway gate
    [-32.4, 3.4], // Photo 2 House 2 driveway gate
    [-26.8, 4.4], // Photo 2 DIJUAL + Kijang SUV twin gates
  ] as const) {
    addBox(group, 2.75, 0.04, apronD, -30.85, 0.02, apronZ, drivewayPavingMat, false, true);
  }

  // =========================================================================
  // 2. CONTINUOUS PERIMETER WALL & GALVANIZED IRON FENCE + 5 REAL-LIFE GATES
  //    Using InstancedMesh for iron pickets to keep draw calls tiny while hyper-detailed!
  // =========================================================================
  const fenceGroup = new THREE.Group();
  fenceGroup.name = 'DipatiUkurHeritagePerimeterFence';
  const FENCE_X = -29.48;

  // Low weathered mossy concrete curb wall in Zone A & B (z = -46.8 .. -24.8, h = 0.56m with gate cutouts)
  const lowWallSegments: Array<[number, number, number, THREE.Material]> = [
    [-44.2, -37.8, 0.56, mossyWallMat], // Zone A main fence
    [-35.8, -33.6, 0.56, mossyWallMat], // Zone B north of House 2 gate
    [-31.2, -29.0, 0.56, mossyWallMat], // Zone B between House 2 & DIJUAL gate
    [-24.8, -14.35, 0.96, graffitiWallMat], // Zone C Photo 3 taller graffiti masonry wall!
  ];
  for (const [zMin, zMax, h, mat] of lowWallSegments) {
    const len = zMax - zMin;
    const zMid = (zMin + zMax) * 0.5;
    addBox(fenceGroup, 0.24, h, len, FENCE_X, h * 0.5, zMid, mat, true, true);
    addBox(fenceGroup, 0.28, 0.06, len + 0.04, FENCE_X, h + 0.03, zMid, pillarConcreteMat);
  }

  // Weathered concrete fence pillars at exact gate & bay transitions
  const pillarPositions: Array<[number, number]> = [
    [-46.65, 2.38],
    [-44.2, 2.35],
    [-37.8, 2.35],
    [-35.8, 2.35],
    [-33.6, 2.28],
    [-31.2, 2.28],
    [-29.0, 2.28],
    [-26.6, 2.35],
    [-24.8, 2.35],
    [-14.42, 2.38],
  ];
  for (const [pz, ph] of pillarPositions) {
    addBox(fenceGroup, 0.34, ph, 0.34, FENCE_X, ph * 0.5, pz, pillarConcreteMat, true, true);
    addBox(fenceGroup, 0.4, 0.08, 0.4, FENCE_X, ph + 0.04, pz, darkConcreteMat);
  }

  // Collect iron picket bar matrices for a single super-fast InstancedMesh
  const picketMatrices: THREE.Matrix4[] = [];
  const spearMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const pushPicketRun = (
    zStart: number,
    zEnd: number,
    yBottom: number,
    yTop: number,
    spacing: number,
    withSpears: boolean,
    xPos = FENCE_X
  ) => {
    const h = yTop - yBottom;
    const yMid = (yBottom + yTop) * 0.5;
    // Horizontal steel rails
    addBox(fenceGroup, 0.05, 0.045, zEnd - zStart, xPos, yTop - 0.12, (zStart + zEnd) * 0.5, galvanizedIronMat);
    addBox(fenceGroup, 0.05, 0.045, zEnd - zStart, xPos, yMid, (zStart + zEnd) * 0.5, galvanizedIronMat);
    addBox(fenceGroup, 0.05, 0.045, zEnd - zStart, xPos, yBottom + 0.1, (zStart + zEnd) * 0.5, galvanizedIronMat);

    for (let pz = zStart + 0.08; pz <= zEnd - 0.08; pz += spacing) {
      dummy.position.set(xPos, yMid, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.026, h, 0.026);
      dummy.updateMatrix();
      picketMatrices.push(dummy.matrix.clone());

      if (withSpears) {
        dummy.position.set(xPos, yTop + 0.06, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.036, 0.12, 0.036);
        dummy.updateMatrix();
        spearMatrices.push(dummy.matrix.clone());
      }
    }
  };

  // Zone A & B spear-top galvanized iron picket runs (leave North warung bay z = -46.65 .. -44.20 OPEN!)
  pushPicketRun(-44.05, -37.95, 0.62, 2.3, 0.16, true); // Photo 1 main fence
  pushPicketRun(-37.65, -35.95, 0.12, 2.22, 0.16, true); // Photo 1 South driveway gate
  pushPicketRun(-35.65, -33.75, 0.62, 2.26, 0.16, true); // Zone B north flank
  pushPicketRun(-33.45, -31.35, 0.12, 2.18, 0.17, true); // House 2 double driveway gate
  pushPicketRun(-31.05, -29.15, 0.62, 2.24, 0.16, true); // Between House 2 & DIJUAL
  pushPicketRun(-26.45, -24.95, 0.12, 2.22, 0.17, false); // Kijang SUV silver driveway gate

  // Zone C Photo 3 taller welded-mesh / picket fence rising above 0.96m graffiti masonry wall
  pushPicketRun(-24.65, -14.55, 1.0, 2.46, 0.15, false);
  // Intermediate slim galvanized fence posts along Zone C wall
  for (let postZ = -22.2; postZ <= -16.8; postZ += 2.6) {
    addBox(fenceGroup, 0.06, 1.54, 0.06, FENCE_X, 1.73, postZ, galvanizedIronMat);
  }
  // Extra horizontal welded-mesh wire lines along Zone C (Photo 3 authentic grid look!)
  for (const wireY of [1.26, 1.54, 1.82, 2.1, 2.38]) {
    addBox(fenceGroup, 0.025, 0.02, 10.1, FENCE_X, wireY, -19.6, galvanizedIronMat);
  }

  // Build InstancedMeshes for all iron pickets & spear tips
  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const picketInst = new THREE.InstancedMesh(unitBoxGeo, galvanizedIronMat, picketMatrices.length);
  for (let i = 0; i < picketMatrices.length; i += 1) {
    picketInst.setMatrixAt(i, picketMatrices[i]);
  }
  picketInst.instanceMatrix.needsUpdate = true;
  fenceGroup.add(picketInst);

  if (spearMatrices.length > 0) {
    const spearGeo = trackGeo(new THREE.ConeGeometry(0.6, 1, 4));
    const spearInst = new THREE.InstancedMesh(spearGeo, galvanizedIronMat, spearMatrices.length);
    for (let i = 0; i < spearMatrices.length; i += 1) {
      spearInst.setMatrixAt(i, spearMatrices[i]);
    }
    spearInst.instanceMatrix.needsUpdate = true;
    fenceGroup.add(spearInst);
  }

  // Gate center split frames (North warung bay -46.65..-44.20 is now open!)
  for (const splitZ of [-36.8, -32.4, -25.7]) {
    addBox(fenceGroup, 0.06, 2.15, 0.06, FENCE_X, 1.18, splitZ - 0.04, galvanizedIronMat);
    addBox(fenceGroup, 0.06, 2.15, 0.06, FENCE_X, 1.18, splitZ + 0.04, galvanizedIronMat);
  }
  // Security iron spikes atop the two warung gate pillars (-46.65 & -44.20) + "DI KOST / KAMAR" graffiti flyer on right pillar
  const pillarSpikeGeo = trackGeo(new THREE.ConeGeometry(0.022, 0.14, 4));
  for (const pilZ of [-46.65, -44.2]) {
    for (const dz of [-0.12, 0.0, 0.12]) {
      const spk = new THREE.Mesh(pillarSpikeGeo, galvanizedIronMat);
      spk.position.set(FENCE_X, 2.48, pilZ + dz);
      fenceGroup.add(spk);
    }
  }
  const pillarFlyerTex = createPillarGraffitiFlyerTexture(trackTex);
  const pillarFlyerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pillarFlyerTex ?? undefined,
      roughness: 0.88,
    })
  );
  const rightPillarOverlay = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.32, 1.45)), pillarFlyerMat);
  rightPillarOverlay.position.set(FENCE_X - 0.175, 1.42, -44.2);
  rightPillarOverlay.rotation.y = -Math.PI / 2;
  fenceGroup.add(rightPillarOverlay);
  // Small yellow notice banner on Zone B left fence (Photo 2 left)
  addBox(fenceGroup, 0.03, 0.34, 0.95, FENCE_X - 0.04, 1.72, -34.7, yellowBannerMat);

  // Cream-white sliding iron gate (Photo 2 center: z = -28.85 .. -26.75) + bold yellow-blue "DIJUAL" sign!
  const dijualGateGroup = new THREE.Group();
  dijualGateGroup.name = 'DipatiUkurDijualSlidingGate';
  addBox(dijualGateGroup, 0.07, 0.42, 2.1, FENCE_X, 0.3, -27.8, creamGateMat, true, true);
  addBox(dijualGateGroup, 0.07, 0.06, 2.1, FENCE_X, 2.14, -27.8, creamGateMat);
  addBox(dijualGateGroup, 0.07, 0.06, 2.1, FENCE_X, 1.25, -27.8, creamGateMat);
  addBox(dijualGateGroup, 0.07, 2.08, 0.07, FENCE_X, 1.12, -28.82, creamGateMat);
  addBox(dijualGateGroup, 0.07, 2.08, 0.07, FENCE_X, 1.12, -26.78, creamGateMat);
  for (let gz = -28.68; gz <= -26.92; gz += 0.14) {
    addBox(dijualGateGroup, 0.03, 1.66, 0.03, FENCE_X, 1.32, gz, creamGateMat);
  }
  const dijualSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.86, 0.54)), dijualMat);
  dijualSign.position.set(FENCE_X - 0.055, 1.56, -27.45);
  dijualSign.rotation.y = -Math.PI / 2;
  dijualGateGroup.add(dijualSign);
  fenceGroup.add(dijualGateGroup);

  group.add(fenceGroup);

  // =========================================================================
  // 3. FOUR AUTHENTIC BANDUNG COLONIAL TERRACOTTA-TILED HERITAGE HOUSES
  //    Set back behind lush tropical gardens (x = -24.8 .. -13.0)
  // =========================================================================
  const housesGroup = new THREE.Group();
  housesGroup.name = 'DipatiUkurColonialHeritageHouses';

  const buildHeritageHouse = (
    hx: number,
    hz: number,
    hw: number,
    hd: number,
    wallH: number,
    roofH: number,
    wallMat: THREE.Material,
    withCarportWing: boolean
  ) => {
    const hGroup = new THREE.Group();
    hGroup.position.set(hx, 0, hz);

    // Masonry base plinth + main colonial stucco body
    addBox(hGroup, hw + 0.18, 0.36, hd + 0.18, 0, 0.18, 0, darkConcreteMat);
    addBox(hGroup, hw, wallH, hd, 0, wallH * 0.5, 0, wallMat, true, true);
    // Warm timber fascia eaves trim under roof overhang
    addBox(hGroup, hw + 0.95, 0.16, hd + 0.95, 0, wallH + 0.04, 0, darkTimberMat);

    // Authentic 4-sided Bandung hipped/pyramidal terracotta clay-tile roof ("atap limasan")
    const hipRoof = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(Math.max(hw, hd) * 0.78, roofH, 4)),
      roofTileMat
    );
    hipRoof.rotation.y = Math.PI / 4;
    hipRoof.scale.set(
      (hw + 1.25) / Math.max(hw, hd),
      1,
      (hd + 1.25) / Math.max(hw, hd)
    );
    hipRoof.position.set(0, wallH + roofH * 0.5 + 0.06, 0);
    hipRoof.castShadow = true;
    hipRoof.receiveShadow = true;
    hGroup.add(hipRoof);

    // Terracotta clay ridge cap ("wuwungan genteng") at peak
    addBox(hGroup, 0.28, 0.16, Math.max(0.8, hd * 0.22), 0, wallH + roofH + 0.06, 0, roofRidgeMat);

    // West-facing shaded colonial front veranda porch with dark timber posts & recessed windows
    const frontX = -hw * 0.5;
    addBox(hGroup, 1.5, 0.18, hd * 0.86, frontX - 0.72, 0.12, 0, drivewayPavingMat);
    const porchRoof = addBox(hGroup, 1.75, 0.1, hd * 0.9, frontX - 0.8, wallH - 0.36, 0, roofTileMat, true);
    porchRoof.rotation.z = 0.22;
    for (const pz of [-hd * 0.38, -hd * 0.12, hd * 0.12, hd * 0.38]) {
      addBox(hGroup, 0.14, wallH - 0.4, 0.14, frontX - 1.4, (wallH - 0.4) * 0.5, pz, darkTimberMat);
    }

    // Colonial tall louver windows with concrete rain hood ledges ("topi-topi jendela")
    for (const wz of [-hd * 0.26, 0, hd * 0.26]) {
      addBox(hGroup, 0.12, 1.52, 1.04, frontX - 0.02, 1.82, wz, darkTimberMat);
      addBox(hGroup, 0.15, 1.32, 0.84, frontX - 0.04, 1.82, wz, windowGlassMat);
      addBox(hGroup, 0.34, 0.08, 1.22, frontX - 0.15, 2.64, wz, heritagePlasterCreamMat);
    }

    // Optional shaded timber-slat carport / garage annex on South side (exact Photo 2 House 2!)
    if (withCarportWing) {
      const wingZ = hd * 0.22;
      addBox(hGroup, 3.2, 2.75, 3.1, frontX - 1.5, 1.375, wingZ, darkInteriorMat);
      addBox(hGroup, 3.45, 0.18, 3.35, frontX - 1.55, 2.84, wingZ, darkTimberMat, true);
      // Vertical brown wooden carport privacy slats
      for (let sz = wingZ - 1.45; sz <= wingZ + 1.45; sz += 0.22) {
        addBox(hGroup, 0.04, 2.65, 0.07, frontX - 3.05, 1.35, sz, warmTimberMat);
      }
    }

    housesGroup.add(hGroup);
  };

  // House 1 (Photo 1 behind silver fence: low dark-eaved colonial pavilion + main wing)
  buildHeritageHouse(-20.4, -41.4, 8.8, 9.2, 3.45, 2.65, heritagePlasterCreamMat, false);
  // 1:1 Photo-matched small open-gate warung ("SEDIA LOTEK") between SPPG blue gate (-46.8) & Heritage House fence (-44.2)
  const warungLotekGroup = new THREE.Group();
  warungLotekGroup.name = 'DipatiUkurSppgSideWarungLotek';

  const leafLitterTex = createLeafLitterAwningTexture(trackTex);
  const leafLitterAwningMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: leafLitterTex ?? undefined,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const sediaLotekTex = createSediaLotekSignTexture(trackTex);
  const sediaLotekMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sediaLotekTex ?? undefined,
      roughness: 0.65,
      side: THREE.DoubleSide,
    })
  );
  const lotekCollageTex = createLotekFoodCollageTexture(trackTex);
  const lotekCollageMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: lotekCollageTex ?? undefined,
      roughness: 0.55,
      side: THREE.DoubleSide,
    })
  );
  const orangeChefTex = createOrangeChefBannerTexture(trackTex);
  const orangeChefBannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: orangeChefTex ?? undefined,
      roughness: 0.58,
      side: THREE.DoubleSide,
    })
  );
  const sidewalkMenuTex = createSidewalkMenuStandTexture(trackTex);
  const sidewalkMenuStandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sidewalkMenuTex ?? undefined,
      roughness: 0.48,
      side: THREE.DoubleSide,
    })
  );
  const kopiSeduhTex = createKopiSeduhBikeBoxTexture(trackTex);
  const kopiSeduhBoxMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kopiSeduhTex ?? undefined,
      roughness: 0.62,
      side: THREE.DoubleSide,
    })
  );
  const warungClearGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.25,
      roughness: 0.1,
      metalness: 0.12,
      side: THREE.DoubleSide,
    })
  );

  // Two weathered concrete entrance steps + shaded tiled warung floor & open-front alcove walls
  addBox(warungLotekGroup, 0.34, 0.1, 2.18, -29.9, 0.05, -45.42, pillarConcreteMat);
  addBox(warungLotekGroup, 0.34, 0.18, 2.18, -29.58, 0.09, -45.42, pillarConcreteMat);
  addBox(warungLotekGroup, 3.6, 0.16, 2.55, -27.65, 0.12, -45.42, drivewayPavingMat);
  // Shaded back & side partition walls (front -X completely open!)
  addBox(warungLotekGroup, 0.14, 2.7, 2.55, -25.92, 1.45, -45.42, darkInteriorMat);
  addBox(warungLotekGroup, 3.55, 2.6, 0.12, -27.65, 1.4, -46.65, heritagePlasterCreamMat);
  addBox(warungLotekGroup, 3.55, 2.6, 0.12, -27.65, 1.4, -44.2, darkInteriorMat);

  // Dried-leaf-covered sloped corrugated roof awning (Photos 1 & 2!)
  addBox(warungLotekGroup, 0.08, 0.12, 2.68, -29.5, 2.46, -45.42, darkSteelMat);
  for (const rz of [-46.52, -45.42, -44.32]) {
    addBox(warungLotekGroup, 3.6, 0.06, 0.06, -27.7, 2.52, rz, darkSteelMat);
  }
  const awningRoof = addBox(
    warungLotekGroup,
    3.95,
    0.09,
    2.78,
    -27.72,
    2.76,
    -45.42,
    leafLitterAwningMat,
    true,
    true
  );
  awningRoof.rotation.z = 0.22;

  // Hinged grey BRC wire-grid gate leaves swung open (Photo 2!)
  const buildBrcGateLeaf = (leafW: number) => {
    const leaf = new THREE.Group();
    addBox(leaf, 0.045, 2.12, 0.045, 0, 1.06, 0, galvanizedIronMat);
    addBox(leaf, 0.045, 2.12, 0.045, 0, 1.06, -leafW, galvanizedIronMat);
    for (const ry of [0.14, 0.72, 1.42, 2.08]) {
      addBox(leaf, 0.04, 0.035, leafW, 0, ry, -leafW * 0.5, galvanizedIronMat);
    }
    for (let vi = 1; vi <= 5; vi += 1) {
      addBox(leaf, 0.016, 1.98, 0.016, 0, 1.06, -(vi / 6) * leafW, galvanizedIronMat);
    }
    for (const wy of [0.38, 0.56, 0.96, 1.18, 1.66, 1.88]) {
      addBox(leaf, 0.014, 0.014, leafW, 0, wy, -leafW * 0.5, galvanizedIronMat);
    }
    return leaf;
  };
  // Left gate leaf swung inward against North wall
  const leftGateLeaf = buildBrcGateLeaf(0.84);
  leftGateLeaf.position.set(FENCE_X, 0.14, -46.48);
  leftGateLeaf.rotation.y = Math.PI / 2 - 0.12;
  warungLotekGroup.add(leftGateLeaf);

  // Right gate leaf half-open facing slightly toward Jl. Dipati Ukur with "SEDIA LOTEK <-" & food collage poster (Photo 2!)
  const rightGateLeaf = buildBrcGateLeaf(0.86);
  rightGateLeaf.position.set(FENCE_X, 0.14, -44.38);
  rightGateLeaf.rotation.y = 0.22;
  const lotekSignMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.36, 0.36)), sediaLotekMat);
  lotekSignMesh.position.set(-0.04, 1.48, -0.34);
  lotekSignMesh.rotation.y = -Math.PI / 2;
  rightGateLeaf.add(lotekSignMesh);
  addBox(rightGateLeaf, 0.02, 0.26, 0.3, -0.035, 1.04, -0.34, whitePaintMat);
  const foodCollageMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.68, 0.72)), lotekCollageMat);
  foodCollageMesh.position.set(-0.08, 0.44, -0.44);
  foodCollageMesh.rotation.set(0, -Math.PI / 2, 0.14);
  rightGateLeaf.add(foodCollageMesh);
  warungLotekGroup.add(rightGateLeaf);

  // Cozy warung interior: white aluminum-glass food showcase ("etalase putih") + orange cartoon chef X-banner + table & 3 stools
  addBox(warungLotekGroup, 0.58, 0.62, 0.96, -28.55, 0.51, -45.88, whitePaintMat, true, true);
  addBox(warungLotekGroup, 0.58, 0.24, 0.96, -28.55, 1.72, -45.88, whitePaintMat);
  for (const vx of [-28.82, -28.28]) {
    for (const vz of [-46.34, -45.42]) {
      addBox(warungLotekGroup, 0.035, 0.84, 0.035, vx, 1.22, vz, whitePaintMat);
    }
  }
  const vitrineGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.92, 0.78)), warungClearGlassMat);
  vitrineGlass.position.set(-28.84, 1.22, -45.88);
  vitrineGlass.rotation.y = -Math.PI / 2;
  warungLotekGroup.add(vitrineGlass);
  // Plates/bowls of lotek & lauk on 2 shelves + taped white paper menu sheets on front glass
  for (const sy of [1.02, 1.36]) {
    addBox(warungLotekGroup, 0.48, 0.025, 0.88, -28.55, sy, -45.88, whitePaintMat);
    for (const [pz, mat] of [
      [-46.12, roofRidgeMat],
      [-45.86, yellowBannerMat],
      [-45.6, whitePaintMat],
    ] as const) {
      addBox(warungLotekGroup, 0.22, 0.08, 0.22, -28.55, sy + 0.06, pz, mat);
    }
  }
  addBox(warungLotekGroup, 0.012, 0.22, 0.3, -28.86, 1.18, -45.68, whitePaintMat);

  // Tall vertical orange cartoon-chef X-banner right beside left pillar & white vitrine (Photo 2!)
  const chefBanner = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.54, 1.38)), orangeChefBannerMat);
  chefBanner.position.set(-28.98, 0.94, -46.28);
  chefBanner.rotation.y = -Math.PI / 2;
  warungLotekGroup.add(chefBanner);

  // Wooden dining table + 3 low grey-white plastic stools inside shaded seating alcove
  addBox(warungLotekGroup, 0.72, 0.05, 1.35, -27.55, 0.86, -45.1, warmTimberMat);
  for (const [tx, tz] of [
    [-27.86, -45.72],
    [-27.24, -45.72],
    [-27.86, -44.48],
    [-27.24, -44.48],
  ] as const) {
    addBox(warungLotekGroup, 0.045, 0.72, 0.045, tx, 0.5, tz, warmTimberMat);
  }
  for (const [sx, sz] of [
    [-28.12, -45.36],
    [-28.12, -44.84],
    [-27.15, -44.78],
  ] as const) {
    addBox(warungLotekGroup, 0.28, 0.42, 0.28, sx, 0.41, sz, pillarConcreteMat);
  }

  // Small white-and-indigo sidewalk standing menu sign ("WARUNG LOTEK / Rp 15.000", Photos 1 & 2!)
  addBox(warungLotekGroup, 0.16, 0.14, 0.16, -29.96, 0.07, -45.02, pillarConcreteMat);
  const standPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.014, 0.016, 0.96, 6)),
    galvanizedIronMat
  );
  standPole.position.set(-29.96, 0.56, -45.02);
  const standBoard = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.36, 0.48)), sidewalkMenuStandMat);
  standBoard.position.set(-29.98, 0.92, -45.02);
  standBoard.rotation.y = -Math.PI / 2;
  warungLotekGroup.add(standPole, standBoard);

  // Iconic black starling coffee bicycle with "SEDIA KOPI SEDUH & ROKO" rear box parked beside right pillar (Photo 1!)
  const kopiBike = new THREE.Group();
  kopiBike.position.set(-29.98, 0, -43.45);
  const bikeTireGeo = trackGeo(new THREE.TorusGeometry(0.3, 0.022, 8, 20));
  const bikeRimGeo = trackGeo(new THREE.TorusGeometry(0.275, 0.01, 6, 20));
  const bikeSpokeGeo = trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.54, 4));
  for (const wz of [-0.52, 0.52]) {
    const wh = new THREE.Group();
    wh.position.set(0, 0.3, wz);
    const t = new THREE.Mesh(bikeTireGeo, tireRubberMat);
    t.rotation.y = Math.PI / 2;
    const r = new THREE.Mesh(bikeRimGeo, silverPoleMat);
    r.rotation.y = Math.PI / 2;
    wh.add(t, r);
    for (let si = 0; si < 8; si += 1) {
      const spk = new THREE.Mesh(bikeSpokeGeo, silverPoleMat);
      spk.rotation.x = (si * Math.PI) / 8;
      wh.add(spk);
    }
    kopiBike.add(wh);
  }
  // Matte-black diamond frame, front fork, handlebars & saddle
  const topTube = addBox(kopiBike, 0.03, 0.03, 0.66, 0, 0.72, 0.04, darkSteelMat);
  topTube.rotation.x = -0.14;
  const downTube = addBox(kopiBike, 0.03, 0.03, 0.64, 0, 0.48, 0.14, darkSteelMat);
  downTube.rotation.x = 0.68;
  const seatTube = addBox(kopiBike, 0.03, 0.52, 0.03, 0, 0.56, -0.22, darkSteelMat);
  seatTube.rotation.x = -0.18;
  const forkTube = addBox(kopiBike, 0.035, 0.66, 0.035, 0, 0.6, 0.44, darkSteelMat);
  forkTube.rotation.x = -0.22;
  addBox(kopiBike, 0.46, 0.028, 0.028, 0, 0.94, 0.38, darkSteelMat);
  addBox(kopiBike, 0.14, 0.06, 0.24, 0, 0.84, -0.24, tireRubberMat);
  // Black cloth/vinyl rear cargo box printed "SEDIA KOPI SEDUH & ROKO"
  addBox(kopiBike, 0.38, 0.44, 0.42, 0, 0.78, -0.5, darkInteriorMat, true, true);
  const bikeBoxStreetFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.4, 0.42)), kopiSeduhBoxMat);
  bikeBoxStreetFace.position.set(-0.196, 0.78, -0.5);
  bikeBoxStreetFace.rotation.y = -Math.PI / 2;
  const bikeBoxBackFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.4, 0.42)), kopiSeduhBoxMat);
  bikeBoxBackFace.position.set(0.196, 0.78, -0.5);
  bikeBoxBackFace.rotation.y = Math.PI / 2;
  kopiBike.add(bikeBoxStreetFace, bikeBoxBackFace);
  warungLotekGroup.add(kopiBike);

  housesGroup.add(warungLotekGroup);

  // House 2 (Photo 2 left-center: signature broad terracotta pyramidal roof + timber carport wing!)
  buildHeritageHouse(-20.6, -32.6, 8.8, 7.6, 3.65, 3.15, heritagePlasterCreamMat, true);

  // House 3 (Photo 2 right-center: set deeper behind lush croton & palm garden + DIJUAL gate!)
  buildHeritageHouse(-19.2, -26.8, 9.2, 7.4, 3.85, 3.25, heritagePlasterSageMat, false);

  // House 4 (Photo 3 behind overgrown jungle & graffiti wall: low wide terracotta roof peeking over foliage!)
  buildHeritageHouse(-19.8, -19.4, 9.4, 9.6, 3.55, 2.85, heritagePlasterSageMat, false);

  // Classic dark-grey boxy Kijang/SUV front end parked inside shaded Photo 2 right driveway (z = -25.75!)
  const suvGroup = new THREE.Group();
  suvGroup.name = 'DipatiUkurParkedDrivewaySuv';
  suvGroup.position.set(-27.25, 0, -25.72);
  addBox(suvGroup, 4.1, 0.85, 1.66, 0.3, 0.72, 0, suvBodyMat, true, true); // Lower body & hood
  addBox(suvGroup, 2.55, 0.76, 1.56, 0.88, 1.48, 0, suvBodyMat, true); // Cabin greenhouse
  addBox(suvGroup, 0.08, 0.62, 1.42, -0.4, 1.46, 0, windowGlassMat); // Windshield
  addBox(suvGroup, 0.1, 0.24, 1.68, -1.78, 0.44, 0, darkSteelMat); // Front bumper
  addBox(suvGroup, 0.06, 0.26, 0.86, -1.76, 0.78, 0, darkInteriorMat); // Classic horizontal slat grille
  for (const lz of [-0.62, 0.62]) {
    addBox(suvGroup, 0.07, 0.2, 0.34, -1.76, 0.8, lz, chromeMat); // Rectangular headlights
  }
  const suvWheelGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12));
  for (const [wx, wz] of [
    [-0.95, -0.78],
    [-0.95, 0.78],
    [1.35, -0.78],
    [1.35, 0.78],
  ] as const) {
    const w = new THREE.Mesh(suvWheelGeo, tireRubberMat);
    w.rotation.x = Math.PI / 2;
    w.position.set(wx, 0.32, wz);
    suvGroup.add(w);
  }
  housesGroup.add(suvGroup);

  // Two blue plastic drums tucked behind Photo 2 fence + terracotta potted plants inside Photo 1 fence
  const drumGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.86, 10));
  for (const dz of [-34.2, -33.78]) {
    const drum = new THREE.Mesh(drumGeo, drumBlueMat);
    drum.position.set(-28.7, 0.45, dz);
    housesGroup.add(drum);
  }
  const potGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.13, 0.32, 8));
  for (const pz of [-43.3, -42.6, -41.9, -41.1, -40.2]) {
    const pot = new THREE.Mesh(potGeo, roofRidgeMat);
    pot.position.set(-28.95, 0.74, pz);
    housesGroup.add(pot);
  }

  group.add(housesGroup);

  // =========================================================================
  // 4. LUSH ALPHA-CUTOUT BOTANICAL TROPICAL GARDENS, CROTONS, PALMS & FERNS
  //    Single unified InstancedMesh of 3-plane botanical leaf cards (ZERO low-poly balls!)
  // =========================================================================
  const gardenGroup = new THREE.Group();
  gardenGroup.name = 'DipatiUkurHeritageTropicalGardens';
  const rng = makeRng(8102);

  const leafCards: Array<{ matrix: THREE.Matrix4; colorHex: number }> = [];
  const pushLeafCard = (
    x: number,
    y: number,
    z: number,
    scale: number,
    colorHex: number,
    scaleYMult = 1.0
  ) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(
      (rng() - 0.5) * 0.55,
      rng() * Math.PI * 2,
      (rng() - 0.5) * 0.55
    );
    dummy.scale.set(scale, scale * scaleYMult, scale);
    dummy.updateMatrix();
    leafCards.push({ matrix: dummy.matrix.clone(), colorHex });
  };

  const greenPalette = [0x1f4720, 0x2c5c26, 0x3e7531, 0x528d3a, 0x6ba645] as const;
  const crotonPalette = [0x8f2d1b, 0xb0421c, 0xc7811e, 0x6b1e14, 0x4b6e26] as const;

  // Photo 1 potted plants inside fence: delicate miniature botanical leaf clusters instead of balls!
  for (const pz of [-43.3, -42.6, -41.9, -41.1, -40.2]) {
    for (let c = 0; c < 3; c += 1) {
      pushLeafCard(
        -28.95 + (rng() - 0.5) * 0.16,
        1.04 + rng() * 0.24,
        pz + (rng() - 0.5) * 0.16,
        0.44 + rng() * 0.2,
        greenPalette[2 + (c % 3)],
        0.95
      );
    }
  }

  // Continuous overgrown tropical garden foliage behind fence across Zones A, B & Zone C (Photo 3!)
  for (let gz = -46.2; gz <= -14.8; gz += 0.68) {
    const isDriveway = (gz > -37.5 && gz < -36.0) || (gz > -33.3 && gz < -31.5) || (gz > -26.3 && gz < -25.1);
    if (isDriveway) continue;

    const isZoneC = gz > -24.8; // Photo 3 ultra-lush overflowing jungle behind graffiti wall!
    const cardCount = isZoneC ? 9 : 6;
    for (let k = 0; k < cardCount; k += 1) {
      const bx = -28.95 + rng() * (isZoneC ? 4.3 : 3.5);
      const by = (isZoneC ? 1.0 : 0.72) + rng() * (isZoneC ? 2.85 : 2.35);
      const bz = gz + (rng() - 0.5) * 0.75;
      const sc = (isZoneC ? 1.05 : 0.88) + rng() * 0.78;
      // Deeper shade green lower down, sunlit fresh green higher up
      const heightIdx = Math.min(4, Math.floor(((by - 0.7) / 2.8) * 4) + (rng() > 0.5 ? 1 : 0));
      pushLeafCard(bx, by, bz, sc, greenPalette[Math.max(0, heightIdx)], 0.9 + rng() * 0.24);
    }
    // Branches overflowing gracefully over Zone C welded-mesh fence (exact Photo 3 silhouette!)
    if (isZoneC && rng() > 0.28) {
      for (let o = 0; o < 2; o += 1) {
        pushLeafCard(
          -29.36 + (rng() - 0.5) * 0.24,
          2.38 + rng() * 0.78,
          gz + (rng() - 0.5) * 0.4,
          0.86 + rng() * 0.5,
          greenPalette[2 + Math.floor(rng() * 3)],
          0.88
        );
      }
    }
  }

  // Signature Photo 1 right & Photo 2 center-right vibrant red-orange-gold Croton ("puring") botanical shrubs!
  for (const [cx, cz, height] of [
    [-27.8, -36.0, 2.75], // Photo 1 right red-gold foliage accent
    [-27.6, -28.5, 3.15], // Photo 2 center-right tall red-gold croton beside DIJUAL gate
  ] as const) {
    for (let c = 0; c < 26; c += 1) {
      const a = rng() * Math.PI * 2;
      const r = Math.pow(rng(), 0.6) * 0.95;
      const y = 1.15 + rng() * (height - 0.9);
      const sc = 0.72 + rng() * 0.55;
      pushLeafCard(
        cx + Math.cos(a) * r,
        y,
        cz + Math.sin(a) * r,
        sc,
        crotonPalette[c % crotonPalette.length],
        1.08
      );
    }
  }

  // Tall slender tropical palms ("palem raja / botol") with alpha-cutout feathered fronds!
  const palmTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.18, 6.8, 7));
  const palmFrondGeo = trackGeo(new THREE.PlaneGeometry(0.95, 2.45));
  for (const [px, pz, hScale] of [
    [-26.2, -27.2, 1.0],
    [-25.4, -26.2, 1.12],
    [-26.0, -20.5, 1.05],
    [-25.2, -16.8, 1.1],
  ] as const) {
    const pt = new THREE.Mesh(palmTrunkGeo, pillarConcreteMat);
    pt.scale.set(1, hScale, 1);
    pt.position.set(px, 3.4 * hScale, pz);
    gardenGroup.add(pt);
    const crownY = 6.7 * hScale;
    for (let f = 0; f < 8; f += 1) {
      const ang = (f / 8) * Math.PI * 2;
      const frond = new THREE.Mesh(palmFrondGeo, tropicalFrondMat);
      frond.position.set(px + Math.cos(ang) * 0.95, crownY + 0.12, pz + Math.sin(ang) * 0.95);
      frond.rotation.order = 'YXZ';
      frond.rotation.y = -ang + Math.PI * 0.5;
      frond.rotation.x = 1.08;
      gardenGroup.add(frond);
    }
  }

  // Broad-leaf Banana ("pohon pisang") accents with feathered botanical fronds behind Photo 1 & 2 fences
  const bananaLeafGeo = trackGeo(new THREE.PlaneGeometry(0.82, 1.78));
  for (const [bx, bz] of [
    [-28.2, -43.0],
    [-27.9, -34.1],
    [-28.1, -18.2],
  ] as const) {
    const stem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.14, 2.2, 6)), bananaStemMat);
    stem.position.set(bx, 1.1, bz);
    gardenGroup.add(stem);
    for (let b = 0; b < 6; b += 1) {
      const ang = (b / 6) * Math.PI * 2;
      const bl = new THREE.Mesh(bananaLeafGeo, tropicalFrondMat);
      bl.position.set(bx + Math.cos(ang) * 0.68, 2.3, bz + Math.sin(ang) * 0.68);
      bl.rotation.order = 'YXZ';
      bl.rotation.y = -ang + Math.PI * 0.5;
      bl.rotation.x = 0.88;
      gardenGroup.add(bl);
    }
  }

  group.add(gardenGroup);

  // =========================================================================
  // 5. SIDEWALK PLANTERS, STAGHORN FERNS ("TANDUK RUSA"), SITTING BLOCKS & POLES
  // =========================================================================
  const propsGroup = new THREE.Group();
  propsGroup.name = 'DipatiUkurHeritageSidewalkProps';

  // Raised grey concrete curb tree planters with lush miniature botanical groundcover (ZERO cone spikes!)
  const groundcoverPalette = [0x4b8034, 0x699e44, 0x82b35c, 0x376627] as const;
  const addSidewalkPlanter = (px: number, pz: number, w: number, d: number) => {
    addBox(propsGroup, w, 0.18, d, px, 0.09, pz, pillarConcreteMat, false, true);
    addBox(propsGroup, w - 0.24, 0.16, d - 0.24, px, 0.12, pz, soilDarkMat);
    // Soft clustered organic tropical groundcover leaf cards around planter roots
    for (let t = 0; t < 12; t += 1) {
      const a = (t / 12) * Math.PI * 2 + (rng() - 0.5) * 0.3;
      const rx = w * (0.2 + rng() * 0.22);
      const rz = d * (0.2 + rng() * 0.24);
      pushLeafCard(
        px + Math.cos(a) * rx,
        0.34 + rng() * 0.16,
        pz + Math.sin(a) * rz,
        0.42 + rng() * 0.22,
        groundcoverPalette[t % groundcoverPalette.length],
        0.78
      );
    }
  };

  // Raised planters around the Angsana trees (aligned 1:1 with eastCorridorTrees at -29.2, -22.4, -17.0!)
  addSidewalkPlanter(-30.25, -29.2, 1.45, 2.15);
  addSidewalkPlanter(-30.25, -22.4, 1.45, 2.15);
  addSidewalkPlanter(-30.25, -17.0, 1.55, 2.35);

  // Photo 1 raised sidewalk planter box with slender branching young sapling tree (z = -40.8 — ZERO dodecahedron balls!)
  addSidewalkPlanter(-30.85, -40.8, 1.28, 2.2);
  const saplingTrunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.068, 1.65, 7)), barkMat);
  saplingTrunk.position.set(-30.85, 0.92, -40.8);
  saplingTrunk.rotation.z = -0.06;
  propsGroup.add(saplingTrunk);
  // 3 slender forked sapling branches sprouting naturally from top of trunk
  const saplingBranchGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.036, 1.15, 6));
  for (const [ang, tilt] of [
    [0.4, 0.45],
    [2.5, 0.48],
    [4.6, 0.42],
  ] as const) {
    const br = new THREE.Mesh(saplingBranchGeo, barkMat);
    br.position.set(-30.85 + Math.cos(ang) * 0.22, 1.98, -40.8 + Math.sin(ang) * 0.22);
    br.rotation.set(Math.sin(ang) * tilt, 0, -Math.cos(ang) * tilt);
    propsGroup.add(br);
  }
  // 26 delicate crossed botanical leaf cards forming an airy natural sapling canopy!
  for (let s = 0; s < 26; s += 1) {
    const a = rng() * Math.PI * 2;
    const r = Math.pow(rng(), 0.55) * 0.88;
    const dy = (rng() - 0.5) * 1.18;
    pushLeafCard(
      -30.85 + Math.cos(a) * r,
      2.55 + dy,
      -40.8 + Math.sin(a) * r * 1.15,
      0.66 + rng() * 0.48,
      greenPalette[1 + Math.floor(rng() * 4)],
      0.92
    );
  }

  // Build ONE unified InstancedMesh for all garden, croton, potted, planter & sapling botanical leaf cards!
  const crossedLeafGeo = trackGeo(createCrossedLeafCardGeometry());
  const foliageInst = new THREE.InstancedMesh(crossedLeafGeo, botanicalLeafMat, leafCards.length);
  foliageInst.name = 'DipatiUkurHeritageBotanicalFoliage';
  const instColor = new THREE.Color();
  for (let i = 0; i < leafCards.length; i += 1) {
    foliageInst.setMatrixAt(i, leafCards[i].matrix);
    instColor.setHex(leafCards[i].colorHex);
    foliageInst.setColorAt(i, instColor);
  }
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  foliageInst.receiveShadow = true;
  gardenGroup.add(foliageInst);

  // Epiphytic Staghorn Ferns ("tanduk rusa / simbar menjangan") with alpha-cutout forked antler fronds!
  // Matches Photo 1 (-46.4), Photo 2 (-29.2), and Photo 3 (-22.4 & -17.0)!
  const fernBladeGeo = trackGeo(new THREE.PlaneGeometry(0.46, 0.92));
  for (const tz of [-46.4, -29.2, -22.4, -17.0]) {
    const fernAnchor = new THREE.Group();
    fernAnchor.position.set(-30.25, 2.35, tz);
    // Brown fibrous basal shield frond hugging bark
    const shield = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 7, 6)), barkMat);
    shield.position.set(-0.24, 0.05, 0);
    shield.scale.set(0.6, 1.1, 1.05);
    fernAnchor.add(shield);
    // Drooping alpha-cutout forked antler fronds
    for (let f = 0; f < 5; f += 1) {
      const blade = new THREE.Mesh(fernBladeGeo, staghornMat);
      const ang = (f - 2.0) * 0.42;
      blade.position.set(-0.36, -0.26, Math.sin(ang) * 0.28);
      blade.rotation.set(0.22, ang, -0.32);
      fernAnchor.add(blade);
    }
    propsGroup.add(fernAnchor);
  }

  // Concrete cubic sidewalk sitting blocks (Photo 1 & Photo 3)
  for (const [bx, bz] of [
    [-30.55, -43.5],
    [-30.55, -42.7],
    [-30.55, -21.2],
    [-30.55, -18.35],
  ] as const) {
    addBox(propsGroup, 0.44, 0.44, 0.44, bx, 0.22, bz, pillarConcreteMat, true, true);
  }

  // Photo 1 silver utility pole with 2 white ISP ODP boxes & blue badge (z = -42.0)
  const odpPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.07, 5.4, 8)), silverPoleMat);
  odpPole.position.set(-31.32, 2.7, -42.0);
  propsGroup.add(odpPole);
  addBox(propsGroup, 0.22, 0.34, 0.16, -31.32, 3.85, -42.12, whitePaintMat, true);
  addBox(propsGroup, 0.22, 0.34, 0.16, -31.32, 2.92, -42.12, whitePaintMat, true);
  addBox(propsGroup, 0.04, 0.24, 0.22, -31.38, 2.22, -42.0, drumBlueMat);

  // Photo 1 "DILARANG PARKIR" (red-slashed P) traffic sign pole (z = -38.8)
  const npPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.05, 3.6, 8)), silverPoleMat);
  npPole.position.set(-31.42, 1.8, -38.85);
  propsGroup.add(npPole);
  addBox(propsGroup, 0.32, 0.2, 0.32, -31.42, 0.1, -38.85, pillarConcreteMat);
  const npDisc = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.58, 0.58)), noParkMat);
  npDisc.position.set(-31.48, 2.78, -38.85);
  npDisc.rotation.y = -Math.PI / 2;
  propsGroup.add(npDisc);

  // Weathered brown steel utility pole (z = -14.7, strictly North of Unikommart -14.2!)
  const rightSignGroup = new THREE.Group();
  rightSignGroup.position.set(-31.32, 0, -14.72);
  const brownPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.065, 0.085, 6.2, 8)), darkTimberMat);
  brownPole.position.set(0.16, 3.1, -0.78);
  rightSignGroup.add(brownPole);
  addBox(rightSignGroup, 0.03, 0.42, 0.28, 0.08, 2.45, -0.78, drumBlueMat);
  propsGroup.add(rightSignGroup);

  group.add(propsGroup);

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, dispose };
}
