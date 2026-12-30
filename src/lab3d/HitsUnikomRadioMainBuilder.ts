import * as THREE from 'three';
import { DIPATI_UKUR_SHIFT_X } from './labLayout';
import { HITS, hitsPassageY } from './hitsRadioLayout';
import { radioGraphics, radioPaving, radioPavingTexture } from './hitsRadioDetails';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';

export interface HitsRadioMainCarSlot {
  carRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceCarVariant;
  bodyHex: number;
  targetLength: number;
}

export interface HitsUnikomRadioMainBuildOptions {
  groundY: number;
}

export interface HitsUnikomRadioMainHandle {
  group: THREE.Group;
  carSlots: HitsRadioMainCarSlot[];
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

/**
 * Builds crisp, bold 2D `THREE.Shape` glyph contours (normalized height = 1.0) for true 3D
 * extruded channel letters for the two lines of the radio station sign.
 */
function createChannelGlyphShape(char: string): { shape: THREE.Shape; width: number } | null {
  const s = new THREE.Shape();
  const rectPath = (x0: number, y0: number, x1: number, y1: number) => {
    const p = new THREE.Path();
    p.moveTo(x0, y0);
    p.lineTo(x1, y0);
    p.lineTo(x1, y1);
    p.lineTo(x0, y1);
    p.closePath();
    return p;
  };
  const poly = (pts: ReadonlyArray<readonly [number, number]>) => {
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) {
      s.lineTo(pts[i][0], pts[i][1]);
    }
    s.closePath();
  };

  switch (char) {
    case 'H':
      poly([
        [0, 0], [0.22, 0], [0.22, 0.39], [0.52, 0.39], [0.52, 0], [0.74, 0],
        [0.74, 1], [0.52, 1], [0.52, 0.61], [0.22, 0.61], [0.22, 1], [0, 1],
      ]);
      return { shape: s, width: 0.74 };
    case 'I':
      poly([[0, 0], [0.24, 0], [0.24, 1], [0, 1]]);
      return { shape: s, width: 0.24 };
    case 'T':
      poly([
        [0.24, 0], [0.48, 0], [0.48, 0.78], [0.72, 0.78], [0.72, 1], [0, 1], [0, 0.78], [0.24, 0.78],
      ]);
      return { shape: s, width: 0.72 };
    case 'S':
      poly([
        [0, 0.16], [0.16, 0], [0.58, 0], [0.72, 0.16], [0.72, 0.44], [0.56, 0.58],
        [0.24, 0.64], [0.22, 0.78], [0.52, 0.78], [0.54, 0.68], [0.72, 0.72],
        [0.68, 0.88], [0.54, 1], [0.16, 1], [0.02, 0.84], [0.02, 0.58], [0.18, 0.44],
        [0.5, 0.38], [0.5, 0.2], [0.2, 0.2], [0.18, 0.3], [0, 0.26],
      ]);
      return { shape: s, width: 0.72 };
    case 'U':
      poly([
        [0, 0.2], [0.18, 0], [0.56, 0], [0.74, 0.2], [0.74, 1], [0.52, 1],
        [0.52, 0.24], [0.44, 0.18], [0.3, 0.18], [0.22, 0.24], [0.22, 1], [0, 1],
      ]);
      return { shape: s, width: 0.74 };
    case 'N':
      poly([
        [0, 0], [0.21, 0], [0.21, 0.6], [0.53, 0], [0.74, 0], [0.74, 1],
        [0.53, 1], [0.53, 0.4], [0.21, 1], [0, 1],
      ]);
      return { shape: s, width: 0.74 };
    case 'K':
      poly([
        [0, 0], [0.22, 0], [0.22, 0.38], [0.5, 0], [0.74, 0], [0.4, 0.5],
        [0.74, 1], [0.49, 1], [0.22, 0.6], [0.22, 1], [0, 1],
      ]);
      return { shape: s, width: 0.74 };
    case 'O':
    case '0': {
      const w = char === 'O' ? 0.78 : 0.68;
      s.absellipse(w * 0.5, 0.5, w * 0.5, 0.5, 0, Math.PI * 2, false, 0);
      const hole = new THREE.Path();
      hole.absellipse(w * 0.5, 0.5, w * 0.24, 0.29, 0, Math.PI * 2, true, 0);
      s.holes.push(hole);
      return { shape: s, width: w };
    }
    case 'M':
      poly([
        [0, 0], [0.2, 0], [0.2, 0.62], [0.38, 0.22], [0.52, 0.22], [0.7, 0.62],
        [0.7, 0], [0.9, 0], [0.9, 1], [0.68, 1], [0.45, 0.48], [0.22, 1], [0, 1],
      ]);
      return { shape: s, width: 0.9 };
    case 'R': {
      poly([
        [0, 0], [0.22, 0], [0.22, 0.38], [0.36, 0.38], [0.52, 0], [0.74, 0],
        [0.56, 0.42], [0.7, 0.56], [0.7, 0.84], [0.54, 1], [0, 1],
      ]);
      s.holes.push(rectPath(0.22, 0.58, 0.48, 0.8));
      return { shape: s, width: 0.74 };
    }
    case 'A': {
      poly([
        [0, 0], [0.22, 0], [0.28, 0.2], [0.52, 0.2], [0.58, 0], [0.8, 0],
        [0.52, 1], [0.28, 1],
      ]);
      const hole = new THREE.Path();
      hole.moveTo(0.32, 0.38);
      hole.lineTo(0.48, 0.38);
      hole.lineTo(0.4, 0.72);
      hole.closePath();
      s.holes.push(hole);
      return { shape: s, width: 0.8 };
    }
    case 'D': {
      poly([
        [0, 0], [0.52, 0], [0.74, 0.22], [0.74, 0.78], [0.52, 1], [0, 1],
      ]);
      const hole = new THREE.Path();
      hole.moveTo(0.22, 0.2);
      hole.lineTo(0.45, 0.2);
      hole.lineTo(0.52, 0.32);
      hole.lineTo(0.52, 0.68);
      hole.lineTo(0.45, 0.8);
      hole.lineTo(0.22, 0.8);
      hole.closePath();
      s.holes.push(hole);
      return { shape: s, width: 0.74 };
    }
    case 'F':
      poly([
        [0, 0], [0.22, 0], [0.22, 0.42], [0.56, 0.42], [0.56, 0.62],
        [0.22, 0.62], [0.22, 0.79], [0.64, 0.79], [0.64, 1], [0, 1],
      ]);
      return { shape: s, width: 0.64 };
    case '1':
      poly([
        [0.06, 0], [0.56, 0], [0.56, 0.19], [0.41, 0.19], [0.41, 1], [0.22, 1],
        [0.04, 0.82], [0.04, 0.64], [0.2, 0.74], [0.2, 0.19], [0.06, 0.19],
      ]);
      return { shape: s, width: 0.58 };
    case '3':
      poly([
        [0.02, 0.16], [0.16, 0], [0.54, 0], [0.68, 0.16], [0.68, 0.42], [0.54, 0.52],
        [0.66, 0.62], [0.66, 0.84], [0.52, 1], [0.16, 1], [0.02, 0.84], [0.18, 0.74],
        [0.24, 0.8], [0.44, 0.8], [0.46, 0.64], [0.26, 0.6], [0.26, 0.44], [0.46, 0.4],
        [0.46, 0.2], [0.22, 0.2], [0.16, 0.28],
      ]);
      return { shape: s, width: 0.68 };
    case '9': {
      poly([
        [0.06, 0.14], [0.2, 0], [0.54, 0], [0.68, 0.18], [0.68, 0.84], [0.52, 1],
        [0.16, 1], [0.02, 0.84], [0.02, 0.52], [0.18, 0.38], [0.46, 0.38],
        [0.46, 0.22], [0.24, 0.2], [0.18, 0.26],
      ]);
      s.holes.push(rectPath(0.22, 0.56, 0.46, 0.8));
      return { shape: s, width: 0.68 };
    }
    case '.':
      poly([[0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]]);
      return { shape: s, width: 0.2 };
    default:
      return null;
  }
}

function createTerracottaTileRoofTextures(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null {
  const created = makeCanvas(512, 512);
  const createdBump = makeCanvas(512, 512);
  if (!created || !createdBump) return null;
  const { canvas, ctx } = created;
  const { canvas: bCanvas, ctx: bctx } = createdBump;

  ctx.fillStyle = '#7e3b22';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, 512, 512);

  const tileBasePalette = [
    ['#b85d38', '#964728', '#682e18'],
    ['#a9522f', '#893e22', '#5e2915'],
    ['#c06640', '#9f4e2d', '#70321b'],
    ['#9d4b2a', '#7c371d', '#542412'],
  ];
  const rows = 14;
  const cols = 14;
  const rowH = 512 / rows;
  const colW = 512 / cols;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tx = c * colW;
      const ty = r * rowH;
      const pal = tileBasePalette[(r * 5 + c * 3) % tileBasePalette.length];
      // Curved Indonesian "genteng" S-profile cylindrical light-to-shadow gradient
      const waveGrad = ctx.createLinearGradient(tx, ty, tx + colW, ty);
      waveGrad.addColorStop(0.0, pal[2]);
      waveGrad.addColorStop(0.32, pal[0]);
      waveGrad.addColorStop(0.68, pal[1]);
      waveGrad.addColorStop(1.0, pal[2]);
      ctx.fillStyle = waveGrad;
      ctx.fillRect(tx + 0.5, ty + 1, colW - 1, rowH - 2);

      ctx.fillStyle = 'rgba(255, 224, 198, 0.14)';
      ctx.fillRect(tx + colW * 0.24, ty + 2, colW * 0.18, rowH - 6);

      // Soft bottom overlap lip shadow under each tile course
      const lipGrad = ctx.createLinearGradient(0, ty + rowH - 8, 0, ty + rowH);
      lipGrad.addColorStop(0, 'rgba(24, 10, 5, 0)');
      lipGrad.addColorStop(1, 'rgba(20, 8, 4, 0.56)');
      ctx.fillStyle = lipGrad;
      ctx.fillRect(tx, ty + rowH - 8, colW, 8);

      // Matching bump relief for crisp curved barrel tiles & overlap lips
      const bGrad = bctx.createLinearGradient(tx, ty, tx + colW, ty);
      bGrad.addColorStop(0.0, '#2e2e2e');
      bGrad.addColorStop(0.34, '#e0e0e0');
      bGrad.addColorStop(0.72, '#787878');
      bGrad.addColorStop(1.0, '#262626');
      bctx.fillStyle = bGrad;
      bctx.fillRect(tx, ty, colW, rowH);
      bctx.fillStyle = '#1b1b1b';
      bctx.fillRect(tx, ty + rowH - 6, colW, 6);
    }
  }

  for (let i = 0; i < 360; i++) {
    const px = (i * 199) % 512;
    const py = (i * 283) % 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(38, 48, 28, 0.14)' : 'rgba(255, 232, 210, 0.05)';
    ctx.fillRect(px, py, 3 + (i % 5), 2 + (i % 4));
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;
  return { map: trackTex(map), bumpMap: trackTex(bumpMap) };
}

function createColonialPlasterTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(512, 512);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.fillStyle = '#f1f0eb';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical tropical rain-wash streaks under roof eaves
  const topWash = ctx.createLinearGradient(0, 0, 0, 140);
  topWash.addColorStop(0, 'rgba(110, 114, 106, 0.16)');
  topWash.addColorStop(1, 'rgba(110, 114, 106, 0)');
  ctx.fillStyle = topWash;
  ctx.fillRect(0, 0, 512, 140);

  for (let i = 0; i < 42; i++) {
    const sx = (i * 47 + 13) % 512;
    const sh = 40 + (i * 29) % 150;
    const sg = ctx.createLinearGradient(0, 0, 0, sh);
    sg.addColorStop(0, 'rgba(100, 105, 98, 0.11)');
    sg.addColorStop(1, 'rgba(100, 105, 98, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx, 0, 5 + (i % 7), sh);
  }

  // Fine stucco sand grain
  for (let i = 0; i < 1600; i++) {
    const gx = (i * 173 + 7) % 512;
    const gy = (i * 251 + 19) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90, 92, 86, 0.055)' : 'rgba(255, 255, 255, 0.09)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = 4;
  return trackTex(tex);
}

function createPlinthDadoTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(512, 256);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.fillStyle = '#c5ccd4';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle horizontal & vertical dado stone-tile joints
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.24)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Ground-line moisture darkening along bottom edge
  const damp = ctx.createLinearGradient(0, 175, 0, 256);
  damp.addColorStop(0, 'rgba(45, 55, 48, 0)');
  damp.addColorStop(1, 'rgba(45, 55, 48, 0.34)');
  ctx.fillStyle = damp;
  ctx.fillRect(0, 175, 512, 81);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.anisotropy = 4;
  return trackTex(tex);
}

function createVerandaTileTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(512, 512);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.fillStyle = '#d8dee4';
  ctx.fillRect(0, 0, 512, 512);

  const step = 64;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const shade = 216 + ((r * 3 + c * 5) % 10);
      ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 4})`;
      ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
    }
  }
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.32)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += step) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  tex.anisotropy = 4;
  return trackTex(tex);
}

function createReflectiveWindowTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 256);
  if (!created) return null;
  const { canvas, ctx } = created;

  // Deep architectural tinted glass base with subtle sky-to-interior depth gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 256);
  baseGrad.addColorStop(0.0, '#1e3a52');
  baseGrad.addColorStop(0.42, '#162a3a');
  baseGrad.addColorStop(1.0, '#0d1922');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal interior studio venetian blinds silhouette
  ctx.fillStyle = 'rgba(255, 240, 214, 0.05)';
  for (let y = 16; y < 170; y += 14) {
    ctx.fillRect(10, y, 236, 4);
  }
  // Faint warm interior lamp glow in lower-center behind glass
  const glow = ctx.createRadialGradient(128, 172, 10, 128, 172, 95);
  glow.addColorStop(0, 'rgba(254, 215, 170, 0.16)');
  glow.addColorStop(1, 'rgba(254, 215, 170, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 60, 256, 196);

  // Crisp diagonal Bandung sky & tree canopy reflection streaks across glass
  ctx.save();
  ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
  ctx.beginPath();
  ctx.moveTo(0, 56);
  ctx.lineTo(132, 0);
  ctx.lineTo(176, 0);
  ctx.lineTo(0, 96);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(224, 242, 254, 0.12)';
  ctx.beginPath();
  ctx.moveTo(70, 256);
  ctx.lineTo(256, 82);
  ctx.lineTo(256, 124);
  ctx.lineTo(116, 256);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return trackTex(tex);
}



function createCampusNoticeBoardTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture,
  variant: 'blue' | 'orange'
): THREE.CanvasTexture | null {
  const created = makeCanvas(512, 320);
  if (!created) return null;
  const { canvas, ctx } = created;

  if (variant === 'blue') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 512, 58);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 312);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
    ctx.fillText('UNIVERSITAS KOMPUTER INDONESIA', 256, 38);

    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(46, 92, 420, 14);
    ctx.fillRect(46, 128, 340, 12);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(46, 176, 180, 92);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(246, 176, 220, 92);
  } else {
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 0, 512, 68);
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 310);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 28px "Segoe UI", Arial, sans-serif';
    ctx.fillText('HITS UNIKOM 103.9 FM', 256, 44);
    ctx.fillStyle = '#14532d';
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.fillText('AREA KAWASAN STUDIO', 256, 152);
    ctx.fillStyle = '#1e293b';
    ctx.font = '20px "Segoe UI", Arial, sans-serif';
    ctx.fillText('JL. DIPATI UKUR BANDUNG', 256, 222);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return trackTex(tex);
}

/**
 * Builds a true 4-sided Indonesian hipped roof ("atap limasan") BufferGeometry
 * with outward-facing CCW winding on all 4 slopes and meter-scaled horizontal tile UVs.
 */
function createHippedRoofGeometry(
  xMin: number,
  xMax: number,
  zMin: number,
  zMax: number,
  yBase: number,
  yTop: number,
  ridgeHalfZ: number
): THREE.BufferGeometry {
  const xMid = (xMin + xMax) * 0.5;
  const zMid = (zMin + zMax) * 0.5;

  const NW: [number, number, number] = [xMin, yBase, zMin];
  const SW: [number, number, number] = [xMin, yBase, zMax];
  const SE: [number, number, number] = [xMax, yBase, zMax];
  const NE: [number, number, number] = [xMax, yBase, zMin];
  const RN: [number, number, number] = [xMid, yTop, zMid - ridgeHalfZ];
  const RS: [number, number, number] = [xMid, yTop, zMid + ridgeHalfZ];

  const pos: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    uvFn: (p: [number, number, number]) => [number, number]
  ) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    const uva = uvFn(a);
    const uvb = uvFn(b);
    const uvc = uvFn(c);
    uvs.push(uva[0], uva[1], uvb[0], uvb[1], uvc[0], uvc[1]);
  };

  const slopeXRun = Math.max(0.1, (xMax - xMin) * 0.5);
  const slopeYRun = Math.max(0.1, yTop - yBase);
  const slopeZRun = Math.max(0.1, (zMax - zMin) * 0.5 - ridgeHalfZ);
  const xSlantScale = Math.hypot(slopeXRun, slopeYRun) / slopeYRun;
  const zSlantScale = Math.hypot(slopeZRun, slopeYRun) / slopeYRun;

  const uvWest = (p: [number, number, number]): [number, number] => [
    (p[2] - zMin) / 2.2,
    ((p[1] - yBase) * xSlantScale) / 1.85,
  ];
  pushTri(NW, SW, RS, uvWest);
  pushTri(NW, RS, RN, uvWest);

  const uvEast = (p: [number, number, number]): [number, number] => [
    (zMax - p[2]) / 2.2,
    ((p[1] - yBase) * xSlantScale) / 1.85,
  ];
  pushTri(SE, NE, RN, uvEast);
  pushTri(SE, RN, RS, uvEast);

  const uvNorth = (p: [number, number, number]): [number, number] => [
    (xMax - p[0]) / 2.2,
    ((p[1] - yBase) * zSlantScale) / 1.85,
  ];
  pushTri(NE, NW, RN, uvNorth);

  const uvSouth = (p: [number, number, number]): [number, number] => [
    (p[0] - xMin) / 2.2,
    ((p[1] - yBase) * zSlantScale) / 1.85,
  ];
  pushTri(SW, SE, RS, uvSouth);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the 1:1 photo-matched colonial **HITS UNIKOM RADIO 103.9 FM Main Station**
 * (`z = +22.80 .. +37.00`, `14.20m` wide) with a `7.00m - 8.55m` deep conblock parking forecourt,
 * L-shaped white colonial house, 3-column symmetric covered front porch, true 4-sided terracotta
 * hipped `atap limasan` roofs, `"UNIKOM RADIO 103.9 FM"` rooftop sign, and `1.70m` scale reference.
 */
export function buildHitsUnikomRadioMainStation(
  options: HitsUnikomRadioMainBuildOptions
): HitsUnikomRadioMainHandle {
  const { groundY } = options;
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

  const upVec = new THREE.Vector3(0, 1, 0);
  const connectSegment = (
    parent: THREE.Object3D,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    rTop: number,
    rBot: number,
    mat: THREE.Material
  ) => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = Math.max(0.001, dir.length());
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(rTop, rBot, len, 8)),
      mat
    );
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(upVec, dir.normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  };

  const group = new THREE.Group();
  group.name = 'HitsUnikomRadioMainStation';
  group.position.set(0, groundY, 0);

  // Calibrated Bandung heritage PBR materials with realistic procedural textures
  const plasterTex = createColonialPlasterTexture(trackTex);
  const colonialWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: plasterTex ? 0xffffff : 0xf4f5f6,
      map: plasterTex ?? undefined,
      roughness: 0.82,
      metalness: 0.03,
    })
  );
  const brightWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.68, metalness: 0.05 })
  );
  const plinthDadoTex = createPlinthDadoTexture(trackTex);
  const plinthDadoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: plinthDadoTex ? 0xffffff : 0xcbd5e1,
      map: plinthDadoTex ?? undefined,
      roughness: 0.74,
    })
  );
  const verandaTileTex = createVerandaTileTexture(trackTex);
  const porchFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: verandaTileTex ? 0xffffff : 0xdbe0e5,
      map: verandaTileTex ?? undefined,
      roughness: 0.56,
    })
  );
  const foundationSkirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92 })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.46, metalness: 0.68 })
  );
  const galvanizedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.36, metalness: 0.72 })
  );
  const rearFlatDeckMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.62, metalness: 0.28 })
  );
  const woodBoxMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c5332, roughness: 0.84 })
  );
  const windowGlassTex = createReflectiveWindowTexture(trackTex);
  const studioGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: windowGlassTex ? 0xffffff : 0x1a3040,
      map: windowGlassTex ?? undefined,
      roughness: 0.31,
      metalness: 0.08,
      emissive: 0x1b2b2c,
    })
  );
  const darkRidgeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7a3b22, roughness: 0.76, metalness: 0.06 })
  );
  const ropeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd6cbb5, roughness: 0.9 })
  );
  const parkingLineMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4b24c, roughness: 0.86 })
  );
  const coneOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 })
  );
  const blueBarrelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.48, metalness: 0.12 })
  );
  const chairGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x049c80, roughness: 0.44 })
  );
  const exposedBrickMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c4a38, roughness: 0.9 })
  );
  const brioWhiteMat = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.18, metalness: 0.28, clearcoat: 0.88, clearcoatRoughness: 0.12 })
  );
  const carGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0x142636, roughness: 0.08, metalness: 0.35, clearcoat: 0.95 })
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.92 })
  );
  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfefce8, emissive: 0xfef9c3, emissiveIntensity: 0.35, roughness: 0.15 })
  );
  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.25, roughness: 0.22 })
  );
  const porchDownlightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef3c7, emissiveIntensity: 0.85, roughness: 0.25 })
  );
  const terracottaPotMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9a4b32, roughness: 0.86 })
  );
  const plantLeafMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2d6a2e, roughness: 0.72, side: THREE.DoubleSide })
  );
  const tireRubberMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.92 })
  );

  const cobbleTex = radioPavingTexture();
  if (cobbleTex) trackTex(cobbleTex);
  const cobbleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: cobbleTex ? 0xffffff : 0x97938b,
      map: cobbleTex ?? undefined,
      roughness: 0.9,
    })
  );

  const terracottaTex = createTerracottaTileRoofTextures(trackTex);
  const terracottaRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: terracottaTex ? 0xffffff : 0x8b4528,
      map: terracottaTex?.map ?? undefined,
      bumpMap: terracottaTex?.bumpMap ?? undefined,
      bumpScale: 0.046,
      roughness: 0.78,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );

  // 3D Channel-Letter Materials ("Huruf Timbul 3D" acrylic face + white metallic side returns + speaker O emblem)

  const channelUnikomBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.26,
      roughness: 0.22,
      metalness: 0.16,
    })
  );
  const channelWhiteSideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.32,
      metalness: 0.28,
    })
  );
  const speakerNavyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.36,
      metalness: 0.35,
    })
  );
  const speakerCyanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.18,
    })
  );

  const blueBoardTex = createCampusNoticeBoardTexture(trackTex, 'blue');
  const blueBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: blueBoardTex ?? undefined,
      roughness: 0.45,
    })
  );



  // =========================================================================
  // 1. DEEP 1:1 CONBLOCK PARKING FORECOURT + FOUNDATION SKIRT (z = +19.2 .. +37.0)
  // =========================================================================
  const courtyardGroup = new THREE.Group();
  courtyardGroup.name = 'HitsRadioMainCourtyard';

  const swInnerX = -29.8 + DIPATI_UKUR_SHIFT_X;

  const paving = new THREE.Mesh(trackGeo(radioPaving(swInnerX,groundY)),cobbleMat);
  paving.name = 'HitsParkingPassage';
  paving.receiveShadow = true;
  courtyardGroup.add(paving);

  // Faded yellow nose-in parking bay lines (4.8m long x 2.5m wide bays matching Image 2)
  for (const [lx, lz, w] of [
    [-23.6, 20.2, 4.4],
    [-23.6, 22.8, 4.4],
    [-24.4, 25.8, 2.9],
  ] as const) {
    addBox(courtyardGroup, w, 0.008, 0.09, lx, 0.03, lz, parkingLineMat);
  }

  // End the raised foundation at the ramp instead of blocking the passage.
  addBox(courtyardGroup,-16.8-swInnerX,1.3,15.4,(swInnerX-16.8)/2,-.65,26.9,foundationSkirtMat);
  addBox(courtyardGroup,HITS.apron-swInnerX,1.3,2.4,(swInnerX+HITS.apron)/2,-.65,35.8,foundationSkirtMat);

  group.add(courtyardGroup);

  // =========================================================================
  // 2. L-SHAPED COLONIAL STATION HOUSE WITH DEEPLY RECESSED LEFT WING ("MENJOROK KE DALAM")
  // =========================================================================
  const verandaGroup = new THREE.Group();
  verandaGroup.name = 'HitsRadioMainColonialVeranda';

  // Deeply Recessed Left (North) Wing Facade at x = -16.80 (z = 19.20 .. 25.15, 5.95m wide!)
  // Slim 0.24m facade wall + grounded skirt strictly at x = -16.80 so walk-in Pos Satpam / Studio behind x > -16.65 stays clear
  addBox(verandaGroup, 0.24, 3.25, 5.95, -16.8, 1.625, 22.175, colonialWhiteMat, undefined, true);
  addBox(verandaGroup, 0.28, 0.62, 5.97, -16.81, 0.31, 22.175, plinthDadoMat);
  if (groundY > 0.05) {
    addBox(verandaGroup, 0.24, groundY, 5.95, -16.8, -groundY * 0.5, 22.175, colonialWhiteMat, undefined, true);
  }

  // Recessed Left Wing threshold, 2-pane window (z = 20.6), UNIKOM blue info board (z = 22.2) & doorway (z = 23.85)
  addBox(verandaGroup, 0.44, 0.1, 5.75, -17.06, 0.05, 22.175, porchFloorMat);
  addBox(verandaGroup, 0.08, 1.24, 1.28, -16.92, 1.62, 20.6, darkMetalMat);
  addBox(verandaGroup, 0.1, 1.1, 1.14, -16.93, 1.62, 20.6, studioGlassMat);
  addBox(verandaGroup, 0.11, 1.12, 0.04, -16.935, 1.62, 20.6, brightWhiteMat);
  addBox(verandaGroup, 0.05, 0.86, 1.15, -16.95, 1.62, 22.2, blueBoardMat);
  addBox(verandaGroup, 0.08, 2.16, 1.06, -16.92, 1.13, 23.85, darkMetalMat);
  addBox(verandaGroup, 0.1, 2.02, 0.92, -16.93, 1.13, 23.85, studioGlassMat);

  // Continuing exposed-brick North boundary wall of the recessed alcove (z = 19.28, x = -20.25 .. -16.80)
  addBox(verandaGroup, 3.45, 2.65, 0.22, -18.525, 1.325, 19.28, exposedBrickMat, undefined, true);
  addBox(verandaGroup, 3.5, 0.08, 0.26, -18.525, 2.68, 19.28, brightWhiteMat);

  // Protruding Main Colonial Station Wing (widened +2.0m North: x = -21.15 .. -16.80, z = 25.15 .. 36.85, 11.70m wide!)
  addBox(verandaGroup, 4.35, 3.45, 11.7, -18.975, 1.725, 31.0, colonialWhiteMat, undefined, true);
  addBox(verandaGroup, 4.39, 0.65, 11.72, -18.985, 0.325, 31.0, plinthDadoMat);
  if (groundY > 0.05) {
    // Grounded courtyard foundation skirt reaching world y = 0 so South/East rear never floats
    addBox(verandaGroup, 4.35, groundY, 11.7, -18.975, -groundY * 0.5, 31.0, colonialWhiteMat, undefined, true);
    addBox(verandaGroup, 4.39, 0.55, 11.72, -18.985, -groundY + 0.275, 31.0, plinthDadoMat);
  }
  // 2 Colonial windows along the exposed protruding North side wall (z = 25.13) facing into recessed alcove
  for (const nwx of [-19.85, -18.05]) {
    addBox(verandaGroup, 1.08, 1.3, 0.08, nwx, 1.64, 25.13, darkMetalMat);
    addBox(verandaGroup, 0.94, 1.16, 0.1, nwx, 1.64, 25.12, studioGlassMat);
    addBox(verandaGroup, 0.04, 1.18, 0.11, nwx, 1.64, 25.115, brightWhiteMat);
  }
  // Courtyard 2-pane windows on thickened East wall (x = -16.79) and South wall (z = 36.86)
  addBox(verandaGroup, 0.08, 1.32, 1.14, -16.79, 1.62, 34.3, darkMetalMat);
  addBox(verandaGroup, 0.1, 1.18, 1.0, -16.78, 1.62, 34.3, studioGlassMat);
  addBox(verandaGroup, 0.11, 1.2, 0.04, -16.775, 1.62, 34.3, brightWhiteMat);
  // The side bay returns flush with the porch towards the guard post.
  addBox(verandaGroup,1.66,3.45+groundY,1.70,-21.974,(3.45-groundY)/2,36,colonialWhiteMat,undefined,true);

  // Boxy Rear Upper Volume strictly over PosSatpam North vestibule (x = -16.80..-13.05, z = 25.02..26.90 -> zero overlap with Left Wing roof!)
  const rearBoxMinY = Math.max(2.36, 3.8 - groundY);
  const rearBoxH = Math.max(0.55, 3.45 - rearBoxMinY);
  addBox(
    verandaGroup,
    3.75,
    rearBoxH,
    1.88,
    -14.925,
    rearBoxMinY + rearBoxH * 0.5,
    25.96,
    colonialWhiteMat,
    undefined,
    true
  );
  addBox(verandaGroup, 3.8, 0.14, 1.94, -14.925, 3.42, 25.96, brightWhiteMat);

  // Covered White Front Porch (widened +2.0m left: x = -22.80 .. -21.15, z = 25.15 .. 35.15 -> 10.00m wide x 1.65m deep!)
  addBox(verandaGroup, 1.68, 0.18, 10.0, -21.98, 0.09, 30.15, porchFloorMat);
  addBox(verandaGroup, 0.3, 0.09, 10.0, -22.96, 0.045, 30.15, plinthDadoMat);

  // Clean flat white fascia beam, upper cornice molding & warm recessed porch downlights
  addBox(verandaGroup, 1.72, 0.28, 10.08, -22.0, 3.18, 30.15, brightWhiteMat, undefined, true);
  addBox(verandaGroup, 1.8, 0.06, 10.16, -22.02, 3.33, 30.15, brightWhiteMat);
  const downlightGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 14));
  for (const lz of [27.75, 31.15, 33.55]) {
    const dl = new THREE.Mesh(downlightGeo, porchDownlightMat);
    dl.position.set(-21.95, 3.03, lz);
    verandaGroup.add(dl);
  }

  // THREE 1:1 Smooth Molded Colonial Round Columns (24-segment tapered shaft, stepped plinth, torus necking & capital)
  const colShaftGeo = trackGeo(new THREE.CylinderGeometry(0.125, 0.148, 2.52, 24));
  const colRingGeo = trackGeo(new THREE.TorusGeometry(0.145, 0.026, 8, 20));
  for (const cz of [25.35, 30.15, 34.95]) {
    addBox(verandaGroup, 0.44, 0.1, 0.44, -22.62, 0.23, cz, plinthDadoMat, undefined, true);
    addBox(verandaGroup, 0.36, 0.1, 0.36, -22.62, 0.33, cz, brightWhiteMat, undefined, true);
    const baseRing = new THREE.Mesh(colRingGeo, brightWhiteMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.set(-22.62, 0.4, cz);
    verandaGroup.add(baseRing);

    const shaft = new THREE.Mesh(colShaftGeo, colonialWhiteMat);
    shaft.position.set(-22.62, 1.66, cz);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    verandaGroup.add(shaft);

    const neckRing = new THREE.Mesh(colRingGeo, brightWhiteMat);
    neckRing.rotation.x = Math.PI / 2;
    neckRing.position.set(-22.62, 2.86, cz);
    verandaGroup.add(neckRing);
    addBox(verandaGroup, 0.36, 0.08, 0.36, -22.62, 2.93, cz, brightWhiteMat);
    addBox(verandaGroup, 0.44, 0.08, 0.44, -22.62, 3.01, cz, brightWhiteMat);
  }

  // Human-Scale Facade Openings along x = -21.15 with protruding concrete window sills & lintel moldings:
  // Bay 1 (z = 27.75): wide 3-pane grey-framed window (2.20m x 1.36m, sill y = 0.96m)
  addBox(verandaGroup, 0.08, 1.36, 2.2, -21.15, 1.62, 27.75, darkMetalMat);
  addBox(verandaGroup, 0.1, 1.24, 2.06, -21.16, 1.62, 27.75, studioGlassMat);
  addBox(verandaGroup, 0.16, 0.08, 2.34, -21.2, 0.91, 27.75, brightWhiteMat);
  addBox(verandaGroup, 0.14, 0.08, 2.32, -21.19, 2.34, 27.75, brightWhiteMat);
  for (const mz of [27.05, 28.45]) {
    addBox(verandaGroup, 0.11, 1.26, 0.04, -21.165, 1.62, mz, brightWhiteMat);
  }

  // Center-Right Entrance (z = 31.15): double dark-aluminum glass entrance doors + chrome handles + transom
  addBox(verandaGroup, 0.08, 2.22, 1.28, -21.15, 1.29, 31.15, darkMetalMat);
  addBox(verandaGroup, 0.1, 2.1, 1.14, -21.16, 1.27, 31.15, studioGlassMat);
  addBox(verandaGroup, 0.11, 2.12, 0.045, -21.165, 1.27, 31.15, darkMetalMat);
  addBox(verandaGroup, 0.14, 0.08, 1.42, -21.19, 2.44, 31.15, brightWhiteMat);
  for (const hz of [31.04, 31.26]) {
    addBox(verandaGroup, 0.04, 0.34, 0.025, -21.23, 1.12, hz, chromeMat);
  }
  // Standing white/blue promo board beside entrance doors (z = 32.05)
  addBox(verandaGroup, 0.05, 1.42, 0.54, -21.45, 0.9, 32.05, blueBoardMat, undefined, true);

  // Bay 2 (z = 33.55): wide dark-tinted studio viewing window (1.85m x 1.48m, sill y = 0.96m)
  addBox(verandaGroup, 0.08, 1.48, 1.85, -21.15, 1.68, 33.55, darkMetalMat);
  addBox(verandaGroup, 0.1, 1.36, 1.71, -21.16, 1.68, 33.55, studioGlassMat);
  addBox(verandaGroup, 0.16, 0.08, 1.98, -21.2, 0.91, 33.55, brightWhiteMat);
  addBox(verandaGroup, 0.14, 0.08, 1.96, -21.19, 2.46, 33.55, brightWhiteMat);
  // Low wooden parcel/bench box tucked below right studio window
  addBox(verandaGroup, 0.48, 0.48, 0.82, -21.48, 0.42, 33.85, woodBoxMat, undefined, true);

  addBox(verandaGroup,.067,1.32,1.07,-22.818,1.60,35.96,darkMetalMat);
  addBox(verandaGroup,.114,1.21,.043,-22.825,1.60,35.96,brightWhiteMat);
  addBox(verandaGroup,.135,.065,1.17,-22.852,.91,35.96,brightWhiteMat);
  addBox(verandaGroup,.074,1.02,1.71,-22.832,.412,36,plinthDadoMat);

  // Two terracotta potted tropical plants flanking the colonial porch entrance steps
  const potGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.16, 0.36, 14));
  const frondGeo = trackGeo(new THREE.PlaneGeometry(0.14, 0.52));
  for (const pz of [25.55, 34.8]) {
    const pot = new THREE.Mesh(potGeo, terracottaPotMat);
    pot.position.set(-22.92, 0.24, pz);
    pot.castShadow = true;
    verandaGroup.add(pot);
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(frondGeo, plantLeafMat);
      frond.position.set(-22.92 + Math.cos(ang) * 0.12, 0.58, pz + Math.sin(ang) * 0.12);
      frond.rotation.y = -ang;
      frond.rotation.z = 0.42;
      verandaGroup.add(frond);
    }
  }

  // Hidden exact 1.70m Human Scale Reference at porch entrance for Stage 3 metric checks
  const humanRef = new THREE.Group();
  humanRef.name = 'HitsRadioHumanScaleRef';
  humanRef.position.set(-22.0, 0.18, 31.15);
  humanRef.visible = false;
  addBox(humanRef, 0.42, 1.7, 0.28, 0, 0.85, 0, colonialWhiteMat);
  verandaGroup.add(humanRef);

  group.add(verandaGroup);

  // =========================================================================
  // 3. TRUE 4-SIDED TERRACOTTA HIPPED ROOFS ("ATAP LIMASAN") & ROOFTOP SIGN
  // =========================================================================
  const roofAndSignGroup = new THREE.Group();
  roofAndSignGroup.name = 'HitsRadioMainRoofAndSign';

  // Recessed Left Wing FULL-DEPTH colonial hipped terracotta roof ("menjorok ke dalam": x = -17.35 .. -13.05, z = 19.15 .. 25.00)
  // Full 4.30m depth now possible because GedungHitsRadio L2 stops cleanly at z = 19.1!
  const wingRoofGeo = trackGeo(createHippedRoofGeometry(-17.35, -13.05, 19.15, 25.0, 3.25, 4.65, 1.45));
  const wingRoofMesh = new THREE.Mesh(wingRoofGeo, terracottaRoofMat);
  wingRoofMesh.castShadow = true;
  wingRoofMesh.receiveShadow = true;
  roofAndSignGroup.add(wingRoofMesh);
  // Crisp white eave soffit & dark timber listplank fascia along Recessed Left Wing eaves
  addBox(roofAndSignGroup, 4.32, 0.08, 5.88, -15.2, 3.24, 22.075, brightWhiteMat);
  addBox(roofAndSignGroup, 0.07, 0.11, 5.88, -17.35, 3.22, 22.075, woodBoxMat);
  addBox(roofAndSignGroup, 0.07, 0.11, 5.88, -13.05, 3.22, 22.075, woodBoxMat);
  addBox(roofAndSignGroup, 4.34, 0.11, 0.07, -15.2, 3.22, 19.15, woodBoxMat);
  addBox(roofAndSignGroup, 4.34, 0.11, 0.07, -15.2, 3.22, 25.0, woodBoxMat);
  // 5 Molded terracotta ridge & diagonal hip caps on Left Wing roof
  const WRN = new THREE.Vector3(-15.2, 4.67, 20.625);
  const WRS = new THREE.Vector3(-15.2, 4.67, 23.525);
  const WNW = new THREE.Vector3(-17.35, 3.27, 19.15);
  const WSW = new THREE.Vector3(-17.35, 3.27, 25.0);
  const WSE = new THREE.Vector3(-13.05, 3.27, 25.0);
  const WNE = new THREE.Vector3(-13.05, 3.27, 19.15);
  connectSegment(roofAndSignGroup, WRN, WRS, 0.11, 0.11, darkRidgeMat);
  connectSegment(roofAndSignGroup, WRN, WNW, 0.09, 0.1, darkRidgeMat);
  connectSegment(roofAndSignGroup, WRN, WNE, 0.09, 0.1, darkRidgeMat);
  connectSegment(roofAndSignGroup, WRS, WSW, 0.09, 0.1, darkRidgeMat);
  connectSegment(roofAndSignGroup, WRS, WSE, 0.09, 0.1, darkRidgeMat);

  // Main station hipped terracotta roof (x = -21.65 .. -16.72, z = 25.05 .. 36.90, y = 3.45 .. 5.45)
  const mainRoofGeo = trackGeo(createHippedRoofGeometry(-23.28,-16.29,24.91,37.55,3.45,5.48,2.83));
  const mainRoofMesh = new THREE.Mesh(mainRoofGeo, terracottaRoofMat);
  mainRoofMesh.castShadow = true;
  mainRoofMesh.receiveShadow = true;
  roofAndSignGroup.add(mainRoofMesh);
  addBox(roofAndSignGroup,6.96,.097,12.58,-19.785,3.387,31.23,brightWhiteMat);
  for(const x of [-23.28,-16.29])
    addBox(roofAndSignGroup,.076,.135,12.68,x,3.405,31.23,woodBoxMat);
  for(const z of [24.91,37.55])
    addBox(roofAndSignGroup,7.02,.135,.076,-19.785,3.405,z,woodBoxMat);
  const RN = new THREE.Vector3(-19.785,5.50,28.40);
  const RS = new THREE.Vector3(-19.785,5.50,34.06);
  const NW = new THREE.Vector3(-23.28,3.47,24.91);
  const SW = new THREE.Vector3(-23.28,3.47,37.55);
  const SE = new THREE.Vector3(-16.29,3.47,37.55);
  const NE = new THREE.Vector3(-16.29,3.47,24.91);
  connectSegment(roofAndSignGroup, RN, RS, 0.13, 0.13, darkRidgeMat);
  connectSegment(roofAndSignGroup, RN, NW, 0.1, 0.11, darkRidgeMat);
  connectSegment(roofAndSignGroup, RN, NE, 0.1, 0.11, darkRidgeMat);
  connectSegment(roofAndSignGroup, RS, SW, 0.1, 0.11, darkRidgeMat);
  connectSegment(roofAndSignGroup, RS, SE, 0.1, 0.11, darkRidgeMat);

  // Satellite-accurate flat light-grey concrete/zinc rear roof deck strictly North of PosSatpam slab & South of Left Wing roof (z = 25.02 .. 26.90)
  addBox(roofAndSignGroup, 3.76, 0.24, 1.88, -14.93, 3.55, 25.96, rearFlatDeckMat, undefined, true);
  addBox(roofAndSignGroup, 3.84, 0.14, 1.94, -14.93, 3.72, 25.96, brightWhiteMat);

  // Two rows of blue channel letters on a steel frame above the porch.
  const channelSignGroup = new THREE.Group();
  channelSignGroup.name = 'HitsRadio3DChannelSign';
  channelSignGroup.position.set(-23.07, 3.98, 29.02);
  channelSignGroup.rotation.y = -Math.PI / 2;

  const glyphGeoCache = new Map<string, { geo: THREE.ExtrudeGeometry; width: number }>();
  const getExtrudedGlyph = (ch: string, depth: number) => {
    const key = `${ch}|${depth.toFixed(3)}`;
    const cached = glyphGeoCache.get(key);
    if (cached) return cached;
    const def = createChannelGlyphShape(ch);
    if (!def) return null;
    const geo = trackGeo(
      new THREE.ExtrudeGeometry(def.shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 1,
        curveSegments: 8,
      })
    );
    const entry = { geo, width: def.width };
    glyphGeoCache.set(key, entry);
    return entry;
  };

  const add3DChannelRow = (
    segments: ReadonlyArray<{ text: string; faceMat: THREE.Material; speakerO?: boolean }>,
    yBottom: number,
    letterHeight: number,
    extrudeDepth: number,
    letterSpacing: number
  ) => {
    const items: Array<{ ch: string; width: number; faceMat: THREE.Material; speakerO?: boolean }> = [];
    let totalW = 0;
    for (const seg of segments) {
      for (const ch of seg.text) {
        if (ch === ' ') {
          items.push({ ch: ' ', width: 0.36, faceMat: seg.faceMat });
          totalW += 0.36 * letterHeight + letterSpacing;
          continue;
        }
        const g = getExtrudedGlyph(ch, extrudeDepth / letterHeight);
        if (!g) continue;
        items.push({ ch, width: g.width, faceMat: seg.faceMat, speakerO: seg.speakerO && ch === 'O' });
        totalW += g.width * letterHeight + letterSpacing;
      }
    }
    totalW = Math.max(0, totalW - letterSpacing);

    let cursorX = -totalW * 0.5;
    for (const item of items) {
      if (item.ch === ' ') {
        cursorX += item.width * letterHeight + letterSpacing;
        continue;
      }
      const g = getExtrudedGlyph(item.ch, extrudeDepth / letterHeight);
      if (!g) continue;
      const mesh = new THREE.Mesh(g.geo, [item.faceMat, channelWhiteSideMat]);
      mesh.scale.setScalar(letterHeight);
      mesh.position.set(cursorX, yBottom, -extrudeDepth * 0.5);
      mesh.castShadow = true;
      channelSignGroup.add(mesh);

      // Sculpted 3D circular speaker/radio-globe emblem nested inside the 'O' of UNIKOM
      if (item.speakerO) {
        const cx = cursorX + item.width * letterHeight * 0.5;
        const cy = yBottom + letterHeight * 0.5;
        const outerRing = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(letterHeight * 0.32, letterHeight * 0.32, extrudeDepth * 0.82, 16)),
          speakerNavyMat
        );
        outerRing.rotation.x = Math.PI / 2;
        outerRing.position.set(cx, cy, 0.01);
        const cyanCone = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(letterHeight * 0.16, letterHeight * 0.2, extrudeDepth * 0.96, 16)),
          speakerCyanMat
        );
        cyanCone.rotation.x = Math.PI / 2;
        cyanCone.position.set(cx, cy, 0.018);
        channelSignGroup.add(outerRing, cyanCone);
      }

      cursorX += item.width * letterHeight + letterSpacing;
    }
  };

  add3DChannelRow([{text:'UNIKOM',faceMat:channelUnikomBlueMat,speakerO:true}],.038,.864,.128,.094);
  add3DChannelRow([{text:'RADIO 103.9 FM',faceMat:channelUnikomBlueMat}],-.488,.355,.104,.054);
  for(const y of [.31,-.33])
    addBox(channelSignGroup,4.94,.038,.048,0,y,-.107,galvanizedSteelMat);
  for(const x of [-2.45,0,2.45]) {
    addBox(channelSignGroup,.051,1.24,.051,x,.071,-.11,brightWhiteMat);
    addBox(channelSignGroup,.87,.045,.045,x,-.41,-.5,darkMetalMat);
  }
  roofAndSignGroup.add(channelSignGroup);

  group.add(roofAndSignGroup);

  // =========================================================================
  // 4. COURTYARD PROPS: CONES, BLUE BIN, SOUTH CHAIRS & ROPE BARRIER
  // =========================================================================
  const propsGroup = new THREE.Group();
  propsGroup.name = 'HitsRadioMainStreetProps';

  // Orange safety traffic cones (left of Column 1 + courtyard foreground, Images 1-3)
  for (const [cx, cz] of [
    [-22.9, 24.6],
    [-25.72,32.67],
    [-27.76,35.36],
  ] as const) {
    const cone = new THREE.Group();
    cone.position.set(cx, 0.024, cz);
    addBox(cone, 0.32, 0.04, 0.32, 0, 0.02, 0, darkMetalMat);
    const body = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.11, 0.54, 12)),
      coneOrangeMat
    );
    body.position.y = 0.29;
    body.castShadow = true;
    const stripe = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.064, 0.082, 0.11, 12)),
      brightWhiteMat
    );
    stripe.position.y = 0.32;
    cone.add(body, stripe);
    propsGroup.add(cone);
  }

  // Blue plastic utility barrel tucked on recessed corner (strictly outside porch Column 1 at z = 25.35)
  const barrel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.22, 0.72, 12)),
    blueBarrelMat
  );
  barrel.position.set(-22.45, 0.42, 24.45);
  barrel.castShadow = true;
  propsGroup.add(barrel);

  // Real textured 3D GLB white hatchback parked inside the widened recessed alcove (x = -19.8, z = 21.6)
  const carSlots: HitsRadioMainCarSlot[] = [];
  const brioCarRoot = new THREE.Group();
  brioCarRoot.position.set(-19.8, 0.06, 21.6);
  brioCarRoot.rotation.y = -Math.PI / 2; // GLB nose faces +Z -> rotated -90 deg faces West (-X)
  const brio = new THREE.Group();
  brio.rotation.y = Math.PI / 2; // Keep procedural fallback aligned West (-X) before GLB swaps in
  const brioShape = new THREE.Shape();
  brioShape.moveTo(-1.76, 0.28);
  brioShape.lineTo(-1.74, 0.64);
  brioShape.quadraticCurveTo(-1.62, 0.78, -0.96, 0.84); // sloped hood
  brioShape.lineTo(-0.42, 1.34); // raked windshield
  brioShape.quadraticCurveTo(0.28, 1.4, 1.12, 1.32); // smooth hatchback roofline
  brioShape.lineTo(1.62, 0.84); // sloped rear hatch
  brioShape.lineTo(1.74, 0.68);
  brioShape.lineTo(1.72, 0.28);
  brioShape.closePath();
  const brioBodyGeo = trackGeo(
    new THREE.ExtrudeGeometry(brioShape, {
      depth: 1.46,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
    })
  );
  brioBodyGeo.translate(0, 0, -0.73);
  const brioMesh = new THREE.Mesh(brioBodyGeo, brioWhiteMat);
  brioMesh.castShadow = true;
  brioMesh.receiveShadow = true;
  brio.add(brioMesh);

  // Recessed tinted wrap-around cabin glass (raked front windshield, side glass & rear hatch glass)
  const brioGlassShape = new THREE.Shape();
  brioGlassShape.moveTo(-0.88, 0.85);
  brioGlassShape.lineTo(-0.38, 1.29);
  brioGlassShape.lineTo(1.06, 1.26);
  brioGlassShape.lineTo(1.48, 0.85);
  brioGlassShape.closePath();
  const brioGlassGeo = trackGeo(
    new THREE.ExtrudeGeometry(brioGlassShape, {
      depth: 1.34,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.02,
      bevelSegments: 2,
    })
  );
  brioGlassGeo.translate(0, 0, -0.67);
  brio.add(new THREE.Mesh(brioGlassGeo, carGlassMat));
  // Front/rear bumpers, chrome grille, LED headlights, taillights, side mirrors & Indonesian license plates
  addBox(brio, 0.12, 0.16, 0.78, -1.78, 0.44, 0, darkMetalMat);
  addBox(brio, 0.06, 0.04, 0.74, -1.81, 0.56, 0, chromeMat);
  addBox(brio, 0.04, 0.1, 0.34, -1.82, 0.34, 0, darkMetalMat);
  addBox(brio, 0.04, 0.1, 0.34, 1.78, 0.4, 0, darkMetalMat);
  for (const lz of [-0.54, 0.54]) {
    addBox(brio, 0.08, 0.12, 0.28, -1.76, 0.6, lz, headlightMat);
    addBox(brio, 0.08, 0.16, 0.26, 1.74, 0.64, lz, taillightMat);
  }
  for (const mz of [-0.82, 0.82]) {
    addBox(brio, 0.14, 0.09, 0.16, -0.58, 0.9, mz, brioWhiteMat);
  }
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.27, 0.27, 0.2, 20));
  const rimGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.215, 16));
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.225, 10));
  for (const wx of [-1.1, 1.08]) {
    for (const wz of [-0.71, 0.71]) {
      const w = new THREE.Mesh(wheelGeo, tireRubberMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.27, wz);
      w.add(new THREE.Mesh(rimGeo, chromeMat), new THREE.Mesh(hubGeo, darkMetalMat));
      brio.add(w);
    }
  }
  brioCarRoot.add(brio);
  propsGroup.add(brioCarRoot);
  carSlots.push({
    carRoot: brioCarRoot,
    fallbackGroup: brio,
    variant: 'HATCHBACK',
    bodyHex: 0xf1f5f9,
    targetLength: 3.75,
  });

  // 2 sculpted Indonesian matic scooters tucked into the inner recessed corner (z = 24.4 / 24.5)
  const scTireGeo = trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.11, 16));
  const scRimGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 12));
  const scHeadGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 12));
  const scMirrorGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 10));
  for (const [sx, sz, sHex] of [
    [-17.5, 24.4, 0x1e293b],
    [-18.3, 24.5, 0x991b1b],
  ] as const) {
    const sc = new THREE.Group();
    sc.position.set(sx, 0.06, sz);
    const scMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: sHex, roughness: 0.26, metalness: 0.32, clearcoat: 0.78 })
    );
    // Front & rear smooth tires with silver rims
    for (const wz of [-0.52, 0.48]) {
      const tire = new THREE.Mesh(scTireGeo, tireRubberMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(0, 0.21, wz);
      tire.add(new THREE.Mesh(scRimGeo, chromeMat));
      sc.add(tire);
    }
    // Lower deck floorboard + rear body fairing + contoured seat
    addBox(sc, 0.34, 0.1, 0.62, 0, 0.24, -0.02, darkMetalMat);
    addBox(sc, 0.36, 0.36, 0.68, 0, 0.46, 0.28, scMat, undefined, true);
    addBox(sc, 0.28, 0.1, 0.62, 0, 0.68, 0.24, tireRubberMat, undefined, true);
    // Curved front leg shield + front fender + steering column + handlebars + mirrors + headlight
    const shield = addBox(sc, 0.34, 0.54, 0.14, 0, 0.56, -0.42, scMat, undefined, true);
    shield.rotation.x = 0.22;
    addBox(sc, 0.16, 0.08, 0.28, 0, 0.38, -0.54, scMat);
    addBox(sc, 0.22, 0.14, 0.18, 0, 0.9, -0.44, scMat);
    addBox(sc, 0.56, 0.04, 0.04, 0, 0.92, -0.44, darkMetalMat);
    const hl = new THREE.Mesh(scHeadGeo, headlightMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.89, -0.54);
    sc.add(hl);
    addBox(sc, 0.16, 0.08, 0.04, 0, 0.62, 0.63, taillightMat);
    // Chrome exhaust muffler on right side + side mirrors
    const exhaust = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.052, 0.48, 10)), chromeMat);
    exhaust.rotation.x = Math.PI / 2 + 0.12;
    exhaust.position.set(0.2, 0.28, 0.34);
    sc.add(exhaust);
    for (const mx of [-0.24, 0.24]) {
      addBox(sc, 0.018, 0.12, 0.018, mx, 1.0, -0.44, chromeMat);
      const mir = new THREE.Mesh(scMirrorGeo, darkMetalMat);
      mir.rotation.x = Math.PI / 2;
      mir.position.set(mx * 1.12, 1.07, -0.44);
      sc.add(mir);
    }
    propsGroup.add(sc);
  }

  // Parking-side arcade. The front wall turns the corner at the veranda,
  // then steps down to the guard-post approach. All heights are local.
  const across = new THREE.Group();
  across.name = 'HitsKamdagArcade';
  propsGroup.add(across);
  const base = (x:number) => (hitsPassageY(x,HITS.side,groundY) ?? 0)-groundY;
  const strip = (x0:number,x1:number,y:number,h:number,z:number,d:number,mat:THREE.Material)=>{
    const rise=base(x1)-base(x0);
    const tread=addBox(across,Math.hypot(x1-x0,rise),h,d,(x0+x1)*.5,
      (base(x1)+base(x0))*.5+y,z,mat);
    tread.rotation.z=Math.atan2(rise,x1-x0);
  };
  for(const [a,b] of [[HITS.corner,HITS.landing],[HITS.landing,HITS.east]]) {
    strip(a,b,.055,.104,37.352,.994,foundationSkirtMat);
    for(let i=0;i<2;i++){
      const n=i?6:7, step=(b-a)/n;
      for(let j=0;j<n;j++)
        strip(a+step*j+.012,a+step*(j+1)-.012,.117,.022,37.113+i*.48,.45,plinthDadoMat);
    }
  }
  addBox(across,5.97,1.11,.05,-19.802,-.141,36.89,plinthDadoMat);
  addBox(across,5.99,.072,.10,-19.802,.425,36.914,brightWhiteMat);
  addBox(across,6.26,.108,1.18,-19.81,2.667,37.401,colonialWhiteMat);
  addBox(across,6.28,.112,.08,-19.81,2.706,37.955,darkMetalMat);
  addBox(across,6.24,.066,1.24,-19.81,2.8,37.43,woodBoxMat).rotation.x=.137;
  for(const x of [-22.69,-19.22,-16.94]){
    addBox(across,.062,.196,1.042,x,2.571,37.394,darkMetalMat);
    connectSegment(across,new THREE.Vector3(x,2.13,36.93),new THREE.Vector3(x,2.53,37.55),.032,.032,darkMetalMat);
  }
  // Grey metal display case and split window, distribution box, exposed cable.
  addBox(across,1.575,1.243,.085,-21.55,1.14,36.918,galvanizedSteelMat);
  addBox(across,.045,1.192,.026,-21.55,1.14,36.969,galvanizedSteelMat);
  addBox(across,1.617,.054,.167,-21.55,.501,36.953,brightWhiteMat);
  addBox(across,1.364,1.012,.066,-20.021,1.225,36.924,colonialWhiteMat);
  addBox(across,.177,.33,.138,-19.19,1.403,36.964,darkMetalMat);
  addBox(across,.023,1.021,.023,-19.188,2.053,36.934,darkMetalMat);
  addBox(across,.623,.364,.062,-18.708,1.703,36.92,studioGlassMat);
  for (const x of [-19,-18.82,-18.6,-18.4])
    addBox(across,.026,.366,.041,x,1.703,36.957,galvanizedSteelMat);
  addBox(across,1.226,2.733,.102,-17.641,.621,36.961,darkMetalMat);
  addBox(across,1.112,1.882,.054,-17.641,.968,37.031,studioGlassMat);
  // Extend the kick plate down to the tile at the low end of the sloping path.
  const kickBottom = base(-17.082)+.05;
  addBox(across,1.118,.03-kickBottom,.052,-17.641,(.03+kickBottom)/2,37.029,galvanizedSteelMat);
  for(const x of [-17.914,-17.37])
    addBox(across,.036,1.899,.05,x,.962,37.067,galvanizedSteelMat);
  addBox(across,.035,.42,.072,-18.112,.291,37.098,chromeMat);

  // Facing banks of moulded, curved polypropylene shells on steel rails.
  const shell = new THREE.BufferGeometry();
  const rows=[[-.29,.858,.183],[-.25,.779,.217],[-.205,.549,.229],
    [-.151,.472,.223],[.073,.441,.224],[.194,.453,.217],[.222,.416,.189]];
  const verts:number[]=[],indices:number[]=[];
  for(const [i,[z,y,w]] of rows.entries()) {
    for(let j=0;j<5;j++){
      const k=j/2-1;
      verts.push(k*w,y+k*k*.028,z+k*k*.016);
      const n=i*5+j;
      if(i && j) indices.push(n-6,n-1,n,n-6,n,n-5);
    }
  }
  shell.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  shell.setIndex(indices);
  shell.computeVertexNormals();
  trackGeo(shell);
  chairGreenMat.side=THREE.DoubleSide;
  for(const facing of [1,-1]){
    const bank = new THREE.Group();
    bank.position.set(-21.86,base(-21.86)+(facing>0?.128:.024),facing>0?37.204:39.777);
    bank.rotation.y=facing>0?0:Math.PI;
    addBox(bank,1.55,.069,.081,0,.372,0,darkMetalMat);
    for(const dx of [-.53,.53]){
      addBox(bank,.055,.381,.066,dx,.192,0,darkMetalMat);
      addBox(bank,.08,.041,.37,dx,.022,0,darkMetalMat);
    }
    for(const dx of [-.515,0,.515]){
      const seat = new THREE.Mesh(shell,chairGreenMat);
      seat.position.x=dx;
      bank.add(seat);
    }
    across.add(bank);
  }
  // Clear a standing avatar under the sign between the two posts.
  const postHeight = HITS.noticeY+.695;
  for(const z of [HITS.noticeZ-1.08,HITS.noticeZ+1.08])
    addBox(across,.065,postHeight,.065,HITS.noticeX,postHeight/2,z,brightWhiteMat);
  addBox(across,.085,1.396,2.267,HITS.noticeX,HITS.noticeY,HITS.noticeZ,galvanizedSteelMat);
  addBox(across,.075,.651,1.726,-23.19,1.626,35.955,darkMetalMat);
  for (const z of [35.17,36.73]) {
    const bottom = hitsPassageY(-23.19,z,groundY)!-groundY;
    addBox(across,.043,1.33-bottom,.049,-23.19,(1.33+bottom)*.5,z,darkMetalMat);
  }
  // Keep the middle of the path clear. Short sagging chains protect the
  // trees on either side of the crossing, leaving room to enter from DU.
  for(const [x0,z0,x1,z1] of [[-25.28,35.32,-23.19,36.73],[-25.83,39.97,-23.24,39.67]]) {
    const tip=(x:number,z:number)=>{
      const y=(hitsPassageY(x,z,groundY)??groundY)-groundY;
      addBox(across,.047,.65,.047,x,y+.325,z,galvanizedSteelMat);
      return new THREE.Vector3(x,y+.56,z);
    };
    const a=tip(x0,z0), b=tip(x1,z1), middle=a.clone().lerp(b,.5);
    middle.y-=.39;
    const line=new THREE.QuadraticBezierCurve3(a,middle,b);
    across.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(line,12,.013,5,false)),ropeMat));
  }
  const graphics=radioGraphics(across,trackGeo);

  // Low galvanized steel rope-and-post barrier along sidewalk edge (z = 28.5 .. 36.8, leaves 22.8..28.5 open)
  const postZs = [28.5, 31.2, 34.0, 36.8];
  const barrierX = -29.62 + DIPATI_UKUR_SHIFT_X;
  for (let i = 0; i < postZs.length; i += 1) {
    const pz = postZs[i];
    const post = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.038, 0.68, 8)),
      galvanizedSteelMat
    );
    post.position.set(barrierX, 0.34, pz);
    propsGroup.add(post);

    if (i < postZs.length - 1) {
      const nextZ = postZs[i + 1];
      const ropeCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(barrierX, 0.56, pz),
        new THREE.Vector3(barrierX, 0.42, (pz + nextZ) * 0.5),
        new THREE.Vector3(barrierX, 0.56, nextZ)
      );
      propsGroup.add(
        new THREE.Mesh(
          trackGeo(new THREE.TubeGeometry(ropeCurve, 8, 0.015, 5, false)),
          ropeMat
        )
      );
    }
  }

  group.add(propsGroup);

  const dispose = () => {
    graphics.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, carSlots, dispose };
}
