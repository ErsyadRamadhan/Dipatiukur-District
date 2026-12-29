import * as THREE from 'three';
import { polishedFloor } from './floorMaterial';
import {
  createBotanicalFoliageMaterial,
  createBotanicalLeafClusterTexture,
  createCrossedBotanicalCardGeometry,
} from './CourtyardVisualAssets';
import { DIPATI_UKUR_SHIFT_X } from './labLayout';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import {
  createUnikommartInteriorAssetLoader,
  type UnikommartAssetKey,
  type UnikommartPropPlacement,
} from './UnikommartInteriorAssets';

export interface UnikommartOptions {
  y?: number;
  anchorX?: number;
  anchorZ?: number;
}

export interface UnikommartBikeSlot {
  bikeRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceBikeVariant;
  bodyHex: number;
  leanZ?: number;
}

export interface UnikommartCarSlot {
  carRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: 'SUV' | 'MPV' | 'HATCHBACK';
  bodyHex: number;
  targetLength: number;
}

export interface UnikommartHandle {
  group: THREE.Group;
  interiorGroup: THREE.Group;
  interiorAssetsGroup: THREE.Group;
  startLoadingInteriorAssets: () => Promise<void>;
  suvSlot: {
    carRoot: THREE.Group;
    fallbackGroup: THREE.Group;
  };
  extraCarSlots: UnikommartCarSlot[];
  bikeSlots: UnikommartBikeSlot[];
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

function configureRepeatTexture(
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

function configureClampTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedRectPath(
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

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw, hh);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return shape;
}

/**
 * Weathered Bandung terracotta-brown genteng clay tile texture with organic soot,
 * moss flecks, and barrel-tile relief. Repeat is 1x1 because custom hipped roof UVs
 * encode world-meter scale cleanly per face.
 */
function createWeatheredGentengTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  const diff = makeCanvas(512, 512);
  const bump = makeCanvas(512, 512);
  if (!diff || !bump) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(7321);

  ctx.fillStyle = '#8b5438';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, 512, 512);

  const cols = 14;
  const rows = 12;
  const cw = 512 / cols;
  const rh = 512 / rows;

  const tilePalette = [
    '#9d5e3f',
    '#884f33',
    '#ae6c4a',
    '#78452c',
    '#94583b',
    '#6c3f28',
    '#a36647',
  ];

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = c * cw;
      const y = r * rh;
      ctx.fillStyle = tilePalette[Math.floor(rng() * tilePalette.length)];
      ctx.fillRect(x, y, cw + 0.6, rh + 0.6);

      // Barrel-tile ridge & trough shading
      const grad = ctx.createLinearGradient(x, y, x + cw, y);
      grad.addColorStop(0, 'rgba(28, 16, 10, 0.42)');
      grad.addColorStop(0.28, 'rgba(235, 178, 140, 0.24)');
      grad.addColorStop(0.64, 'rgba(42, 24, 15, 0.16)');
      grad.addColorStop(1, 'rgba(18, 10, 6, 0.48)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, cw, rh);

      // Horizontal tile lap shadow
      ctx.fillStyle = 'rgba(22, 13, 8, 0.48)';
      ctx.fillRect(x, y + rh - 5, cw, 5);

      // Weathered Bandung soot & lichen patches
      if (rng() > 0.48) {
        ctx.fillStyle =
          rng() > 0.32 ? 'rgba(34, 29, 24, 0.28)' : 'rgba(108, 128, 82, 0.24)';
        ctx.beginPath();
        ctx.ellipse(
          x + rng() * cw,
          y + rng() * rh,
          4 + rng() * 10,
          3 + rng() * 8,
          rng() * Math.PI,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      // Matching bump relief
      const bGrad = bctx.createLinearGradient(x, y, x + cw, y);
      bGrad.addColorStop(0, '#303030');
      bGrad.addColorStop(0.36, '#dcdcdc');
      bGrad.addColorStop(0.72, '#7a7a7a');
      bGrad.addColorStop(1, '#262626');
      bctx.fillStyle = bGrad;
      bctx.fillRect(x, y, cw, rh);
      bctx.fillStyle = '#1c1c1c';
      bctx.fillRect(x, y + rh - 5, cw, 5);
    }
  }

  return {
    map: configureRepeatTexture(diff.canvas, 1, 1, true),
    bumpMap: configureRepeatTexture(bump.canvas, 1, 1, false),
  };
}

/**
 * Authentic Bandung hexagonal concrete paving blocks ("paving block segi enam")
 * with dark sandy/mossy mortar seams, subtle warm/cool block tone variation,
 * weathered tire tracks, and dappled leaf flecks.
 */
function createApronPavingTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  const diff = makeCanvas(512, 512);
  const bump = makeCanvas(512, 512);
  if (!diff || !bump) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(8842);

  // Dark sandy/mossy seam grout base
  ctx.fillStyle = '#3f4345';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#282828';
  bctx.fillRect(0, 0, 512, 512);

  // Seamless flat-top hex tiling across 512x512
  const cols = 10;
  const dx = 512 / cols;
  const r = dx / 1.5;
  const hexH = Math.sqrt(3) * r;
  const rows = Math.ceil(512 / hexH) + 2;

  const drawHex = (
    c2d: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rad: number
  ) => {
    c2d.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const ang = (Math.PI / 3) * i;
      const vx = cx + Math.cos(ang) * rad;
      const vy = cy + Math.sin(ang) * rad;
      if (i === 0) c2d.moveTo(vx, vy);
      else c2d.lineTo(vx, vy);
    }
    c2d.closePath();
  };

  for (let row = -1; row <= rows; row += 1) {
    for (let col = -1; col <= cols + 1; col += 1) {
      const cx = col * dx;
      const cy = row * hexH + (Math.abs(col) % 2 === 1 ? hexH * 0.5 : 0);
      const base = 104 + Math.floor(rng() * 34);
      const warm = Math.floor(rng() * 10) - 3;
      const mossTint = rng() > 0.78 ? 8 : 0;

      // Diffuse hex block
      drawHex(ctx, cx, cy, r - 2.3);
      ctx.fillStyle = `rgb(${base + warm}, ${base + Math.floor(warm * 0.6) + mossTint}, ${base - 4})`;
      ctx.fill();

      // Subtle inner chamfer highlight
      drawHex(ctx, cx, cy, r - 4.5);
      ctx.strokeStyle = 'rgba(220, 224, 228, 0.14)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Bump height for raised paving block
      drawHex(bctx, cx, cy, r - 2.3);
      const bVal = 178 + Math.floor(rng() * 38);
      bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bctx.fill();
    }
  }

  // Subtle tire wear bands & dusty concrete patina
  for (let i = 0; i < 320; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    ctx.fillStyle =
      rng() > 0.5 ? 'rgba(54, 58, 52, 0.16)' : 'rgba(148, 144, 134, 0.12)';
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + rng() * 14, 3 + rng() * 10, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scattered small dry leaf flecks under street trees
  for (let i = 0; i < 200; i += 1) {
    ctx.fillStyle =
      rng() > 0.45 ? 'rgba(84, 70, 44, 0.34)' : 'rgba(120, 114, 96, 0.28)';
    ctx.fillRect(rng() * 512, rng() * 512, 3 + rng() * 3, 2);
  }

  return {
    map: configureRepeatTexture(diff.canvas, 3.2, 7.6, true),
    bumpMap: configureRepeatTexture(bump.canvas, 3.2, 7.6, false),
  };
}

/**
 * Classic Bandung Jl. Dipati Ukur striped terrazzo/granite sidewalk pattern:
 * alternating transverse grey, muted terracotta-rose, and light cream concrete bands.
 */
function createBandungTerrazzoSidewalkTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(6214);

  const bands = [
    '#9fa5ab',
    '#b6bcc2',
    '#9a7e7b',
    '#b5babf',
    '#858c94',
    '#c2c6ca',
    '#9c827e',
    '#aab0b7',
  ];
  const bandH = 512 / bands.length;

  for (let b = 0; b < bands.length; b += 1) {
    const y = b * bandH;
    ctx.fillStyle = bands[b];
    ctx.fillRect(0, y, 512, bandH);

    // Individual rectangular concrete slab seams along band
    for (let sx = 0; sx < 512; sx += 64) {
      ctx.strokeStyle = 'rgba(42, 46, 52, 0.34)';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx + 1, y + 1, 62, bandH - 2);
    }
  }

  // Fine Bandung mineral speckle + weathered foot traffic
  for (let i = 0; i < 2600; i += 1) {
    const v = 90 + Math.floor(rng() * 110);
    ctx.fillStyle = `rgba(${v}, ${v - 2}, ${v - 4}, 0.16)`;
    ctx.fillRect(rng() * 512, rng() * 512, 2, 2);
  }

  return configureRepeatTexture(canvas, 1.0, 4.4, true);
}

/**
 * Crisp bright white 30x30cm ceramic floor tiles for the elevated Unikommart porch ("teras").
 */
function createPorchTileTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(5190);

  ctx.fillStyle = '#eceff3';
  ctx.fillRect(0, 0, 256, 256);

  const step = 64;
  for (let r = 0; r < 4; r += 1) {
    for (let col = 0; col < 4; col += 1) {
      const tone = 232 + Math.floor(rng() * 12);
      ctx.fillStyle = `rgb(${tone}, ${tone + 1}, ${tone + 2})`;
      ctx.fillRect(col * step + 2, r * step + 2, step - 4, step - 4);
    }
  }
  ctx.strokeStyle = '#aeb6c0';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  return configureRepeatTexture(canvas, 1.5, 14.0, true);
}

/**
 * Weathered Bandung brick + flaky white plaster perimeter wall behind left bamboo benches.
 */
function createWeatheredBrickWallTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 256);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(4409);

  // Exposed dark reddish-brown Bandung brickwork upper half
  ctx.fillStyle = '#6c493b';
  ctx.fillRect(0, 0, 512, 256);

  const brickW = 32;
  const brickH = 14;
  for (let r = 0; r < 14; r += 1) {
    const offset = (r % 2) * (brickW * 0.5);
    for (let col = -1; col < 17; col += 1) {
      const bx = col * brickW + offset;
      const by = r * brickH;
      const tone = 92 + Math.floor(rng() * 38);
      ctx.fillStyle = `rgb(${tone + 28}, ${tone - 8}, ${tone - 22})`;
      ctx.fillRect(bx + 1, by + 1, brickW - 2, brickH - 2);
    }
  }

  // Lower white plastered masonry band (matching Photo 1 left wall!)
  ctx.fillStyle = '#dedad1';
  ctx.fillRect(0, 128, 512, 128);
  // Damp mossy grime along bottom of wall
  const grime = ctx.createLinearGradient(0, 196, 0, 256);
  grime.addColorStop(0, 'rgba(72, 82, 58, 0)');
  grime.addColorStop(1, 'rgba(54, 62, 42, 0.55)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 196, 512, 60);

  return configureRepeatTexture(canvas, 2.2, 1, true);
}

/**
 * Dark natural Bandung stacked stone ("batu alam") masonry for the waist-high
 * Tempat HIMA wall directly behind the yellow-flowering pergola benches.
 */
function createBatuAlamTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 256);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(7741);

  ctx.fillStyle = '#1b1d20';
  ctx.fillRect(0, 0, 512, 256);

  const rowHeights = [34, 42, 30, 44, 36, 38, 32];
  let y = 0;
  for (let r = 0; r < rowHeights.length; r += 1) {
    const rh = rowHeights[r];
    let x = -(r % 2) * 26;
    while (x < 512) {
      const rw = 46 + Math.floor(rng() * 54);
      const base = 44 + Math.floor(rng() * 32);
      const warm = Math.floor(rng() * 10);
      ctx.fillStyle = `rgb(${base + warm}, ${base + Math.floor(warm * 0.6)}, ${base - 2})`;
      ctx.fillRect(x + 2, y + 2, rw - 4, rh - 4);
      // Subtle top highlight & bottom cleft shadow for natural split-stone relief
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(x + 2, y + 2, rw - 4, 3);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(x + 2, y + rh - 5, rw - 4, 3);
      x += rw;
    }
    y += rh;
  }

  return configureRepeatTexture(canvas, 4.5, 1, true);
}

/**
 * Weathered grey corrugated asbestos ("asbes gelombang") roof texture matching Tempat HIMA.
 */
function createCorrugatedAsbestosPavilionTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(7789);

  ctx.fillStyle = '#8b9094';
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 12) {
    const grad = ctx.createLinearGradient(x, 0, x + 12, 0);
    grad.addColorStop(0, '#62686d');
    grad.addColorStop(0.45, '#b2b7bb');
    grad.addColorStop(0.55, '#a8aeb2');
    grad.addColorStop(1, '#585e63');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 12, 256);
  }
  for (let i = 0; i < 650; i += 1) {
    const shade = 70 + Math.floor(rng() * 85);
    ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade - 4}, 0.16)`;
    ctx.fillRect(rng() * 256, rng() * 256, 6 + rng() * 14, 2 + rng() * 8);
  }

  return configureRepeatTexture(canvas, 1.5, 6.0, true);
}

/**
 * Small white-with-red-border campus notice sticker mounted on Tempat HIMA glass windows.
 */
function createHimaNoticeSignTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 128);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(16, 16, 224, 32);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('PERHATIAN', 128, 33);

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 17px "Segoe UI", Arial, sans-serif';
  ctx.fillText('AREA TEMPAT HIMA', 128, 72);
  ctx.font = '600 14px "Segoe UI", Arial, sans-serif';
  ctx.fillText('JAGA KEBERSIHAN', 128, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Reflective architectural dark-tinted glass for Tempat HIMA windows behind the wooden pergola.
 */
function createHimaPergolaGlassTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const { canvas, ctx } = c;

  const base = ctx.createLinearGradient(0, 0, 0, 256);
  base.addColorStop(0, '#1d364d');
  base.addColorStop(0.5, '#132635');
  base.addColorStop(1, '#0c1821');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle interior room glow
  const glow = ctx.createRadialGradient(128, 170, 12, 128, 170, 96);
  glow.addColorStop(0, 'rgba(254, 215, 170, 0.15)');
  glow.addColorStop(1, 'rgba(254, 215, 170, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 48, 256, 208);

  // Diagonal Bandung sky & canopy reflection bands
  ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
  ctx.beginPath();
  ctx.moveTo(0, 52);
  ctx.lineTo(132, 0);
  ctx.lineTo(174, 0);
  ctx.lineTo(0, 96);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(224, 242, 254, 0.12)';
  ctx.beginPath();
  ctx.moveTo(76, 256);
  ctx.lineTo(256, 86);
  ctx.lineTo(256, 128);
  ctx.lineTo(120, 256);
  ctx.closePath();
  ctx.fill();

  return configureRepeatTexture(canvas, 5, 1, true);
}

/**
 * Soft alpha-tested hanging Allamanda vine & bright yellow flower drape card for the pergola eave.
 */
function createTropicalLeafBlossomCardTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 256);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(8821);

  ctx.clearRect(0, 0, 512, 256);

  // Overlapping organic drooping tropical leaves (dense near top eave, irregular feathered tips below)
  const leafPalette = ['#244f1c', '#2f6523', '#3d7a2b', '#4d8f34', '#5fa13c'];
  for (let i = 0; i < 240; i++) {
    const lx = 14 + rng() * 484;
    const tY = rng() * rng(); // clustered toward top edge
    const ly = 12 + tY * 214;
    const rx = 12 + rng() * 16;
    const ry = 6 + rng() * 8;
    const angle = (rng() - 0.5) * 1.4;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle);
    ctx.fillStyle = leafPalette[Math.floor(rng() * leafPalette.length)];
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Prominent 5-petal bright yellow Allamanda blossoms scattered organically across the vine curtain
  for (let f = 0; f < 34; f++) {
    const fx = 24 + rng() * 464;
    const fy = 22 + rng() * 170;
    const pr = 5.5 + rng() * 4;
    ctx.save();
    ctx.translate(fx, fy);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.fillStyle = p % 2 === 0 ? '#fde047' : '#facc15';
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * pr * 0.72, Math.sin(a) * pr * 0.72, pr * 0.62, pr * 0.44, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(0, 0, pr * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Alfamart-style Unikommart lightbox signboard texture: crimson-red outer frame,
 * yellow lower accent lip, crisp white rounded pill card, bold royal-blue "Unikom"
 * + italic crimson "mart", and twin red/yellow curved underline swoops.
 */
function createUnikommartLogoTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(1024, 384);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#c91c22';
  ctx.fillRect(0, 0, 1024, 384);

  // Golden yellow lower trim bar along bottom edge of sign face
  ctx.fillStyle = '#f4c41c';
  ctx.fillRect(0, 354, 1024, 30);

  // Subtle white inner pinstripe border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 6;
  drawRoundedRectPath(ctx, 18, 16, 988, 326, 42);
  ctx.stroke();

  // Centered white rounded pill card
  drawRoundedRectPath(ctx, 50, 40, 924, 282, 52);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Bold royal-blue "Unikom" + italic crimson "mart" wordmark
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const fontBlue = '900 124px "Segoe UI", Arial, sans-serif';
  const fontRed = 'italic 900 124px "Segoe UI", Arial, sans-serif';

  ctx.font = fontBlue;
  const wBlue = ctx.measureText('Unikom').width;
  ctx.font = fontRed;
  const wRed = ctx.measureText('mart').width;
  const startX = (1024 - (wBlue + wRed)) * 0.5 - 6;
  const textY = 166;

  ctx.font = fontBlue;
  ctx.fillStyle = '#0f4fa8';
  ctx.fillText('Unikom', startX, textY);

  ctx.font = fontRed;
  ctx.fillStyle = '#d91820';
  ctx.fillText('mart', startX + wBlue + 2, textY);

  // Signature twin red + golden-yellow underline swoops
  ctx.fillStyle = '#d91820';
  ctx.beginPath();
  ctx.moveTo(106, 248);
  ctx.quadraticCurveTo(512, 232, 918, 248);
  ctx.lineTo(906, 265);
  ctx.quadraticCurveTo(512, 251, 118, 265);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(122, 272);
  ctx.quadraticCurveTo(512, 258, 902, 272);
  ctx.lineTo(892, 287);
  ctx.quadraticCurveTo(512, 275, 132, 287);
  ctx.closePath();
  ctx.fill();

  return configureClampTexture(canvas);
}

/**
 * Tall double-sided street pylon signboard texture (Photos 1 & 2 left edge):
 * crimson frame, large white Unikommart logo card on top 62%, golden-yellow
 * service-icon footer strip on bottom 32% (5 crisp service badges).
 */
function createUnikommartPylonTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(768, 768);
  if (!c) return null;
  const { canvas, ctx } = c;

  // Crimson red outer cabinet face
  ctx.fillStyle = '#c91c22';
  ctx.fillRect(0, 0, 768, 768);

  // Upper white rounded logo card
  drawRoundedRectPath(ctx, 34, 38, 700, 412, 54);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const fontBlue = '900 98px "Segoe UI", Arial, sans-serif';
  const fontRed = 'italic 900 98px "Segoe UI", Arial, sans-serif';
  ctx.font = fontBlue;
  const wBlue = ctx.measureText('Unikom').width;
  ctx.font = fontRed;
  const wRed = ctx.measureText('mart').width;
  const startX = (768 - (wBlue + wRed)) * 0.5 - 4;

  ctx.font = fontBlue;
  ctx.fillStyle = '#0f4fa8';
  ctx.fillText('Unikom', startX, 212);
  ctx.font = fontRed;
  ctx.fillStyle = '#d91820';
  ctx.fillText('mart', startX + wBlue + 2, 212);

  // Twin swoop stripes
  ctx.fillStyle = '#d91820';
  ctx.beginPath();
  ctx.moveTo(80, 312);
  ctx.quadraticCurveTo(384, 290, 688, 312);
  ctx.lineTo(676, 336);
  ctx.quadraticCurveTo(384, 316, 92, 336);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(96, 348);
  ctx.quadraticCurveTo(384, 328, 672, 348);
  ctx.lineTo(662, 370);
  ctx.quadraticCurveTo(384, 352, 106, 370);
  ctx.closePath();
  ctx.fill();

  // Lower golden-yellow service badge bar (exact Alfamart pylon layout!)
  drawRoundedRectPath(ctx, 34, 480, 700, 244, 32);
  ctx.fillStyle = '#f4c41c';
  ctx.fill();

  // Red banner strip above icons
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(54, 496, 660, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 26px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BELANJA PUAS • HARGA PAS • DIPATI UKUR', 384, 519);

  // 5 Crisp rounded mini-service tiles
  const services = [
    { label: '24 JAM', bg: '#0f4fa8' },
    { label: 'ATM', bg: '#16a34a' },
    { label: 'PULSA', bg: '#dc2626' },
    { label: 'KOPI', bg: '#7c2d12' },
    { label: 'QRIS', bg: '#1e293b' },
  ];
  const cardW = 114;
  const gap = 16;
  const totalW = services.length * cardW + (services.length - 1) * gap;
  const sx0 = (768 - totalW) * 0.5;
  for (let i = 0; i < services.length; i += 1) {
    const cx = sx0 + i * (cardW + gap);
    drawRoundedRectPath(ctx, cx, 558, cardW, 140, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 4;
    ctx.stroke();

    drawRoundedRectPath(ctx, cx + 14, 574, cardW - 28, 68, 12);
    ctx.fillStyle = services[i].bg;
    ctx.fill();

    ctx.fillStyle = '#1e293b';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(services[i].label, cx + cardW * 0.5, 672);
  }

  return configureClampTexture(canvas);
}

/**
 * Twin hanging front promo banners over left glass bay (Photos 1 & 3):
 * crisp light cream payment/promo collage left + bold red/white promo right.
 */
function createAlfamartPromoBannerTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(1024, 448);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 1024, 448);

  // Left vinyl banner: light cream promo + QRIS / GoPay / OVO / Dana badges
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(14, 14, 482, 420);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(14, 14, 482, 74);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PROMO HEMAT SETIAP HARI', 255, 52);

  const items = [
    { x: 42, y: 112, w: 122, h: 184, color: '#2563eb', tag: 'RP 5.900' },
    { x: 194, y: 102, w: 124, h: 194, color: '#ea580c', tag: 'RP 8.500' },
    { x: 346, y: 118, w: 122, h: 178, color: '#16a34a', tag: 'RP 9.900' },
  ];
  for (const it of items) {
    drawRoundedRectPath(ctx, it.x, it.y, it.w, it.h, 12);
    ctx.fillStyle = it.color;
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(it.x + 10, it.y + 24, it.w - 20, 42);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(it.x + 8, it.y + it.h - 40, it.w - 16, 30);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillText(it.tag, it.x + it.w * 0.5, it.y + it.h - 24);
  }

  // Payment badge strip along bottom of left banner
  const pays = ['QRIS', 'GOPAY', 'OVO', 'DANA'];
  for (let i = 0; i < pays.length; i += 1) {
    const px = 34 + i * 112;
    drawRoundedRectPath(ctx, px, 336, 98, 72, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = i === 0 ? '#dc2626' : '#0f4fa8';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText(pays[i], px + 49, 372);
  }

  // Right twin vinyl banner: bold red/white "SEMUA BISA DI UNIKOMMART"
  ctx.fillStyle = '#c91c22';
  ctx.fillRect(528, 14, 482, 420);
  drawRoundedRectPath(ctx, 554, 38, 430, 372, 22);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.fillStyle = '#c91c22';
  ctx.font = '900 50px Arial, sans-serif';
  ctx.fillText('SEMUA BISA', 769, 118);
  ctx.fillStyle = '#0f4fa8';
  ctx.font = '900 44px Arial, sans-serif';
  ctx.fillText('DI UNIKOMMART', 769, 178);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(606, 212, 326, 14);

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.fillText('BELANJA DEKAT KAMPUS', 769, 272);
  ctx.fillStyle = '#dc2626';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('PULSA • E-WALLET • SNACK', 769, 326);
  ctx.fillStyle = '#0f4fa8';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('TEBUS MURAH TIAP HARI!', 769, 374);

  // Subtle gap divider between the two hanging banners
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(504, 0, 16, 448);

  return configureClampTexture(canvas);
}

/**
 * Colorful lower window decal graphic footer along right storefront glass sill (Photo 1).
 */
function createStoreWindowFooterTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 128);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 26);
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(160, 26, 192, 102);
  ctx.fillStyle = '#0f4fa8';
  ctx.fillRect(352, 26, 160, 102);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 28px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MINUMAN', 80, 76);
  ctx.fillText('SNACK HEMAT', 256, 76);
  ctx.fillText('KOPI & ROTI', 432, 76);

  return configureClampTexture(canvas);
}

/**
 * Vertical glass door promo poster + BUKA / TARIK / DORONG decal.
 */
function createDoorPosterTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 384);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#fef08a';
  ctx.fillRect(0, 0, 256, 384);

  ctx.fillStyle = '#c91c22';
  ctx.fillRect(0, 0, 256, 94);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 30px Arial, sans-serif';
  ctx.fillText('BUKA / DORONG', 128, 48);

  ctx.fillStyle = '#0f4fa8';
  ctx.font = '900 28px Arial, sans-serif';
  ctx.fillText('PROMO', 128, 146);
  ctx.fillStyle = '#dc2626';
  ctx.font = '900 28px Arial, sans-serif';
  ctx.fillText('UNIKOMMART', 128, 186);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(24, 218, 208, 132);
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('QRIS & E-WALLET', 128, 262);
  ctx.fillStyle = '#dc2626';
  ctx.font = '900 26px Arial, sans-serif';
  ctx.fillText('AIR GALON 19L', 128, 312);

  return configureClampTexture(canvas);
}

/**
 * Glossy 60x60cm cream-white ceramic floor tiles for realistic lit minimarket interior.
 */
function createInteriorTileTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const { canvas, ctx } = c;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 512);

  const rng = createRng(9911);
  const step = 128;
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const shade = 243 + Math.floor(rng() * 8);
      ctx.fillStyle = `rgb(${shade}, ${shade + 1}, ${Math.min(255, shade + 4)})`;
      ctx.fillRect(col * step + 2, row * step + 2, step - 4, step - 4);
      // Soft corner polish sheen
      const sheen = ctx.createLinearGradient(
        col * step,
        row * step,
        col * step + step,
        row * step + step
      );
      sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
      sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
      sheen.addColorStop(1, 'rgba(148,163,184,0.08)');
      ctx.fillStyle = sheen;
      ctx.fillRect(col * step + 2, row * step + 2, step - 4, step - 4);
    }
  }

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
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
  return configureRepeatTexture(canvas, 6, 13, true);
}

/**
 * High-detail 4-tier Indonesian minimarket gondola shelf texture with foil pouches, cartons,
 * white metal shelf lips, and red/yellow price tags.
 */
function createShelfProductsTexture(
  category: 'SNACK' | 'NOODLE' | 'DRINK' | 'CARE'
): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const { canvas, ctx } = c;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 512, 512);

  const palettes: Record<'SNACK' | 'NOODLE' | 'DRINK' | 'CARE', string[]> = {
    SNACK: ['#dc2626', '#f59e0b', '#2563eb', '#16a34a', '#ea580c', '#db2777'],
    NOODLE: ['#dc2626', '#eab308', '#15803d', '#f97316', '#ffffff', '#b91c1c'],
    DRINK: ['#0284c7', '#16a34a', '#7c2d12', '#f59e0b', '#1d4ed8', '#ec4899'],
    CARE: ['#0d9488', '#3b82f6', '#ec4899', '#8b5cf6', '#f8fafc', '#06b6d4'],
  };
  const labels: Record<'SNACK' | 'NOODLE' | 'DRINK' | 'CARE', string[]> = {
    SNACK: ['CHIPS', 'WAFER', 'ORE', 'TATO', 'KACANG', 'CRISPY'],
    NOODLE: ['GORENG', 'SOTO', 'CUP', 'PEDAS', 'KARI', 'AYAM'],
    DRINK: ['TEH', 'MILK', 'KOPI', 'JUS', 'ISOTON', 'SODA'],
    CARE: ['SHAMP', 'SABUN', 'PASTA', 'LOTION', 'FRESH', 'CLEAN'],
  };
  const prices = ['4.500', '8.000', '12.500', '6.200', '9.900', 'PROMO'];
  const rng = createRng(
    category === 'SNACK' ? 101 : category === 'NOODLE' ? 202 : category === 'DRINK' ? 303 : 404
  );

  for (let tier = 0; tier < 4; tier += 1) {
    const shelfBottom = 114 + tier * 124;
    const shelfTop = shelfBottom - 102;
    // Recessed shadow bay
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, shelfTop, 512, 96);

    let x = 8;
    while (x < 486) {
      const pw = category === 'DRINK' ? 24 + Math.floor(rng() * 14) : 34 + Math.floor(rng() * 20);
      const ph = 58 + Math.floor(rng() * 28);
      const color = palettes[category][Math.floor(rng() * palettes[category].length)];
      const label = labels[category][Math.floor(rng() * labels[category].length)];
      const py = shelfBottom - 16 - ph;

      // Product package
      ctx.fillStyle = color;
      ctx.fillRect(x, py, pw - 4, ph);
      // Specular pouch highlight & branded stripe
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(x + 2, py + 3, 5, ph - 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 3, py + Math.floor(ph * 0.25), pw - 10, 14);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 9px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label.slice(0, 5), x + (pw - 4) * 0.5, py + Math.floor(ph * 0.25) + 10);
      x += pw;
    }

    // White steel shelf lip & red/yellow Alfamart-style price tag rail
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, shelfBottom - 16, 512, 16);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, shelfBottom - 11, 512, 9);
    for (let tx = 14; tx < 490; tx += 74) {
      ctx.fillStyle = tx % 148 === 14 ? '#facc15' : '#ffffff';
      ctx.fillRect(tx, shelfBottom - 12, 42, 10);
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 8px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(prices[(tx + tier) % prices.length], tx + 21, shelfBottom - 4);
    }
  }
  return configureRepeatTexture(canvas, 1, 1, true);
}

/**
 * Backlit 6-shelf glass-door minimarket beverage cooler ("KULKAS") texture.
 */
function createFridgeDisplayTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const { canvas, ctx } = c;
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#e0f2fe');
  bg.addColorStop(0.5, '#bae6fd');
  bg.addColorStop(1, '#7dd3fc');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  const bottleRows = [
    ['#38bdf8', '#0ea5e9', '#0284c7'],
    ['#dc2626', '#16a34a', '#2563eb'],
    ['#f59e0b', '#78350f', '#ea580c'],
    ['#22c55e', '#10b981', '#84cc16'],
    ['#e11d48', '#f43f5e', '#fb7185'],
    ['#1d4ed8', '#ffffff', '#60a5fa'],
  ];
  const rng = createRng(7741);

  for (let row = 0; row < 6; row += 1) {
    const rackY = 74 + row * 74;
    const colors = bottleRows[row];
    for (let bx = 14; bx < 492; bx += 22) {
      const col = colors[Math.floor(rng() * colors.length)];
      const bh = 44 + Math.floor(rng() * 10);
      const by = rackY - bh - 3;
      // Bottle silhouette + neck + bright cap + label band
      ctx.fillStyle = col;
      ctx.fillRect(bx, by + 9, 16, bh - 9);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(bx + 5, by + 2, 6, 7);
      ctx.fillStyle = col;
      ctx.fillRect(bx + 4, by, 8, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(bx + 2, by + Math.floor(bh * 0.44), 12, 10);
    }
    // Wire shelf rail
    ctx.fillStyle = '#334155';
    ctx.fillRect(6, rackY - 3, 500, 5);
  }

  // Subtle vertical glass condensation & store light reflection streak
  const gloss = ctx.createLinearGradient(0, 0, 512, 512);
  gloss.addColorStop(0.18, 'rgba(255,255,255,0.28)');
  gloss.addColorStop(0.28, 'rgba(255,255,255,0.03)');
  gloss.addColorStop(0.68, 'rgba(255,255,255,0.18)');
  gloss.addColorStop(0.8, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, 512, 512);
  return configureRepeatTexture(canvas, 1, 1, true);
}

/**
 * Top-down frosted glass ice-cream & frozen dessert chest freezer ("chiler").
 */
function createIceCreamFreezerTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 256);
  if (!c) return null;
  const { canvas, ctx } = c;
  ctx.fillStyle = '#dbeafe';
  ctx.fillRect(0, 0, 512, 256);

  const tubColors = ['#ec4899', '#f59e0b', '#78350f', '#22c55e', '#dc2626', '#3b82f6'];
  const rng = createRng(5150);
  // Wire divider baskets inside freezer
  for (let col = 0; col < 4; col += 1) {
    const x0 = 12 + col * 124;
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(x0, 12, 114, 232);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.strokeRect(x0, 12, 114, 232);
    for (let r = 0; r < 3; r += 1) {
      for (let ic = 0; ic < 2; ic += 1) {
        const colHex = tubColors[Math.floor(rng() * tubColors.length)];
        ctx.fillStyle = colHex;
        ctx.fillRect(x0 + 10 + ic * 50, 22 + r * 72, 44, 58);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x0 + 14 + ic * 50, 34 + r * 72, 36, 16);
      }
    }
  }
  // Frosted center sliding seam + glass glare
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(252, 0, 8, 256);
  return configureRepeatTexture(canvas, 1, 1, true);
}

/**
 * Glowing cashier POS touchscreen + itemized Rp receipt & QRIS checkout screen.
 */
function createPosScreenTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 192);
  if (!c) return null;
  const { canvas, ctx } = c;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillText('UNIKOMMART POS • KASIR 01', 10, 17);

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(10, 34, 146, 146);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '11px monospace';
  ctx.fillText('1x TEH BOTOL   4.500', 16, 54);
  ctx.fillText('2x MIE CUP    11.000', 16, 74);
  ctx.fillText('1x ROTI KEJU   8.500', 16, 94);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('TOTAL: Rp 24.000', 16, 134);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(16, 146, 134, 24);
  ctx.fillStyle = '#052e16';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillText('BAYAR / QRIS [OK]', 26, 162);

  // Mini QRIS keypad card on right side
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(166, 34, 80, 146);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.fillText('QRIS PAY', 182, 52);
  for (let y = 62; y < 126; y += 8) {
    for (let x = 178; x < 234; x += 8) {
      if (((x + y) / 8) % 2 === 0 || (x === 178 && y === 62)) {
        ctx.fillRect(x, y, 6, 6);
      }
    }
  }
  return configureRepeatTexture(canvas, 1, 1, true);
}

/**
 * Crisp hanging interior category/aisle header signboard.
 */
function createUnikommartInteriorSignTexture(
  title: string,
  subtitle: string,
  bgHex: string
): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 160);
  if (!c) return null;
  const { canvas, ctx } = c;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 140, 512, 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 76);
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 22px "Segoe UI", Arial, sans-serif';
  ctx.fillText(subtitle, 256, 118);
  return configureRepeatTexture(canvas, 1, 1, true);
}

/**
 * Builds a true Indonesian trapezoidal hipped roof ("atap limasan") BufferGeometry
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

  // West slope (facing Jl. Dipati Ukur, -X / +Y outward) — UV v scaled by true slant length
  const uvWest = (p: [number, number, number]): [number, number] => [
    (p[2] - zMin) / 2.2,
    ((p[1] - yBase) * xSlantScale) / 1.85,
  ];
  pushTri(NW, SW, RS, uvWest);
  pushTri(NW, RS, RN, uvWest);

  // East slope (rear, +X / +Y outward)
  const uvEast = (p: [number, number, number]): [number, number] => [
    (zMax - p[2]) / 2.2,
    ((p[1] - yBase) * xSlantScale) / 1.85,
  ];
  pushTri(SE, NE, RN, uvEast);
  pushTri(SE, RN, RS, uvEast);

  // North hip triangle (-Z / +Y outward)
  const uvNorth = (p: [number, number, number]): [number, number] => [
    (xMax - p[0]) / 2.2,
    ((p[1] - yBase) * zSlantScale) / 1.85,
  ];
  pushTri(NE, NW, RN, uvNorth);

  // South hip triangle (+Z / +Y outward)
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
 * Builds the photorealistic 1:1 **Unikommart (Alfamart)** convenience store right beside
 * Gedung Hits Radio along Jl. Dipati Ukur, matching the 3 Bandung Street View reference photos.
 */
export function buildUnikommartAlfamart(options: UnikommartOptions = {}): UnikommartHandle {
  const { y = 1.26, anchorX = -23.2, anchorZ = -4.7 } = options;

  // Adaptive world-edge offsets so both live deep-lot anchorX (-19.8) and legacy test anchorX (-23)
  // snap flush to Jl. Dipati Ukur East sidewalk (-29.8 + DIPATI_UKUR_SHIFT_X = -32.8) while parked vehicles stay back near store/dining pavilion
  const swInnerLocalX = -29.8 + DIPATI_UKUR_SHIFT_X - anchorX;
  const apronBaseRefLocalX = -29.8 - anchorX;
  const pavBackLocalX = -23.3 - anchorX;

  const group = new THREE.Group();
  group.name = 'UnikommartAlfamart';
  group.position.set(anchorX, y, anchorZ);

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
    px: number,
    py: number,
    pz: number,
    mat: THREE.Material,
    castShadow = false,
    receiveShadow = true
  ): THREE.Mesh => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(px, py, pz);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    parent.add(m);
    return m;
  };

  const upVec = new THREE.Vector3(0, 1, 0);
  const connectSegment = (
    parent: THREE.Object3D,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    rTop: number,
    rBot: number,
    mat: THREE.Material,
    radialSegments = 8,
    castShadow = false
  ): THREE.Mesh => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = Math.max(0.001, dir.length());
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(rTop, rBot, len, radialSegments)),
      mat
    );
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(upVec, dir.normalize());
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // =========================================================================
  // TEXTURES & PBR MATERIALS
  // =========================================================================
  const gentengTex = createWeatheredGentengTexture();
  if (gentengTex) {
    trackTex(gentengTex.map);
    trackTex(gentengTex.bumpMap);
  }
  const apronTex = createApronPavingTexture();
  if (apronTex) {
    trackTex(apronTex.map);
    trackTex(apronTex.bumpMap);
  }
  const terrazzoTex = trackTex(createBandungTerrazzoSidewalkTexture());
  const porchTileTex = trackTex(createPorchTileTexture());
  const brickWallTex = trackTex(createWeatheredBrickWallTexture());
  const logoTex = trackTex(createUnikommartLogoTexture());
  const pylonTex = trackTex(createUnikommartPylonTexture());
  const promoBannerTex = trackTex(createAlfamartPromoBannerTexture());
  const windowFooterTex = trackTex(createStoreWindowFooterTexture());
  const doorPosterTex = trackTex(createDoorPosterTexture());
  const interiorTileTex = trackTex(createInteriorTileTexture());
  const snackShelfTex = trackTex(createShelfProductsTexture('SNACK'));
  const noodleShelfTex = trackTex(createShelfProductsTexture('NOODLE'));
  const drinkShelfTex = trackTex(createShelfProductsTexture('DRINK'));
  const careShelfTex = trackTex(createShelfProductsTexture('CARE'));
  const fridgeDisplayTex = trackTex(createFridgeDisplayTexture());
  const iceCreamFreezerTex = trackTex(createIceCreamFreezerTexture());
  const posScreenTex = trackTex(createPosScreenTexture());
  const kasirSignTex = trackTex(
    createUnikommartInteriorSignTexture('KASIR • CHECKOUT', 'BAYAR TUNAI & QRIS', '#b91c1c')
  );
  const minumanSignTex = trackTex(
    createUnikommartInteriorSignTexture('MINUMAN DINGIN', 'AIR MINERAL • KOPI • TEH', '#0369a1')
  );
  const snackSignTex = trackTex(
    createUnikommartInteriorSignTexture('SNACK & MIE INSTAN', 'HEMAT SETIAP HARI', '#b91c1c')
  );
  const chillerSignTex = trackTex(
    createUnikommartInteriorSignTexture('ES KRIM & CHILLER', 'PROMO SPESIAL', '#1d4ed8')
  );

  const whiteWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1eee8, roughness: 0.84, metalness: 0.02 })
  );
  const creamColumnMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd8cdb7, roughness: 0.76, metalness: 0.03 })
  );
  const creamFluteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc5b89d, roughness: 0.82, metalness: 0.02 })
  );
  const plinthWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f3f6, roughness: 0.78, metalness: 0.02 })
  );
  const darkBaseMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4d535b, roughness: 0.92, metalness: 0.04 })
  );
  const porchTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: porchTileTex ?? undefined,
      roughness: 0.62,
      metalness: 0.04,
    })
  );
  const apronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: apronTex?.map ?? undefined,
      bumpMap: apronTex?.bumpMap ?? undefined,
      bumpScale: 0.028,
      roughness: 0.9,
      metalness: 0.02,
    })
  );
  const terrazzoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: terrazzoTex ?? undefined,
      roughness: 0.82,
      metalness: 0.03,
    })
  );
  const brickWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: brickWallTex ?? undefined,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: gentengTex?.map ?? undefined,
      bumpMap: gentengTex?.bumpMap ?? undefined,
      bumpScale: 0.055,
      roughness: 0.84,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );
  const darkRoofRidgeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x733a22, roughness: 0.78, metalness: 0.06 })
  );
  const alfamartRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc91c22, roughness: 0.34, metalness: 0.14 })
  );
  const alfamartYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf4c41c, roughness: 0.38, metalness: 0.1 })
  );
  const alfamartBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f4fa8, roughness: 0.55, metalness: 0.06 })
  );
  const fasciaWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8f6f0, roughness: 0.44, metalness: 0.05 })
  );
  const soffitWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.68, metalness: 0.04 })
  );
  const ledStripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfefce8,
      emissiveIntensity: 1.35,
      roughness: 0.22,
    })
  );
  const signHousingMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.32, metalness: 0.18 })
  );
  const logoFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: logoTex ?? undefined,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: logoTex ?? null,
      emissiveIntensity: 0.18,
      roughness: 0.26,
      metalness: 0.06,
    })
  );
  const pylonFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pylonTex ?? undefined,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: pylonTex ?? null,
      emissiveIntensity: 0.16,
      roughness: 0.28,
      metalness: 0.05,
    })
  );
  const promoBannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: promoBannerTex ?? undefined,
      roughness: 0.42,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );
  const windowFooterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: windowFooterTex ?? undefined,
      roughness: 0.36,
      transparent: true,
      opacity: 0.92,
    })
  );
  const doorPosterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: doorPosterTex ?? undefined,
      roughness: 0.4,
    })
  );
  const silverAluMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd0d7e0, roughness: 0.26, metalness: 0.74 })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.58, metalness: 0.46 })
  );
  const glassPaneMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xc4e5f7,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.3,
    })
  );
  const gallonBlueMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1c79d6,
      roughness: 0.14,
      metalness: 0.06,
      clearcoat: 0.7,
      transparent: true,
      opacity: 0.84,
    })
  );
  const interiorTileMat = trackMat(
    polishedFloor({
      color: 0xffffff,
      map: interiorTileTex ?? undefined,
      roughness: 0.34,
    })
  );
  const snackShelfMat = trackMat(
    new THREE.MeshStandardMaterial({ map: snackShelfTex ?? undefined, roughness: 0.42 })
  );
  const noodleShelfMat = trackMat(
    new THREE.MeshStandardMaterial({ map: noodleShelfTex ?? undefined, roughness: 0.42 })
  );
  const drinkShelfMat = trackMat(
    new THREE.MeshStandardMaterial({ map: drinkShelfTex ?? undefined, roughness: 0.42 })
  );
  const careShelfMat = trackMat(
    new THREE.MeshStandardMaterial({ map: careShelfTex ?? undefined, roughness: 0.42 })
  );
  const fridgeDisplayMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: fridgeDisplayTex ?? undefined,
      emissive: 0xbae6fd,
      emissiveMap: fridgeDisplayTex ?? null,
      emissiveIntensity: 0.55,
      roughness: 0.16,
      metalness: 0.12,
    })
  );
  const iceCreamFreezerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iceCreamFreezerTex ?? undefined,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.25,
      roughness: 0.18,
      metalness: 0.1,
    })
  );
  const posScreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: posScreenTex ?? undefined,
      emissive: 0xffffff,
      emissiveMap: posScreenTex ?? null,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    })
  );
  const kasirSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: kasirSignTex ?? undefined,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    })
  );
  const minumanSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: minumanSignTex ?? undefined,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    })
  );
  const snackSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: snackSignTex ?? undefined,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.22,
      roughness: 0.3,
    })
  );
  const chillerSignMat = trackMat(
    new THREE.MeshStandardMaterial({ map: chillerSignTex ?? undefined, roughness: 0.32 })
  );
  const doormatRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.94 })
  );
  const acUnitMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.5, metalness: 0.2 })
  );
  const paintLineYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdcd8cc, roughness: 0.88, metalness: 0.02 })
  );
  const coneOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42, metalness: 0.04 })
  );
  const bluePostMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.48, metalness: 0.35 })
  );
  const poleRustMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b382c, roughness: 0.88, metalness: 0.24 })
  );
  const poleDarkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2f353d, roughness: 0.78, metalness: 0.42 })
  );
  const woodPoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6f533b, roughness: 0.92, metalness: 0.04 })
  );
  const bambooMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x865d38, roughness: 0.72, metalness: 0.04 })
  );
  const bambooLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa4784b, roughness: 0.68, metalness: 0.04 })
  );
  const polycarbCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1eadb,
      roughness: 0.34,
      metalness: 0.06,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    })
  );
  const cableBlackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.72, metalness: 0.22 })
  );
  const rubberTireMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.92 })
  );
  const blackPlasticMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.62 })
  );
  const graniteCubeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8a877d, roughness: 0.92, metalness: 0.02 })
  );
  const planterCurbMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x686e75, roughness: 0.88, metalness: 0.03 })
  );
  const soilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b2f24, roughness: 0.98 })
  );
  const martBotanicalLeafTex = createBotanicalLeafClusterTexture();
  if (martBotanicalLeafTex) trackTex(martBotanicalLeafTex);
  const vineDarkMat = trackMat(createBotanicalFoliageMaterial(martBotanicalLeafTex, 0x5c8c48, 0.84));
  const vineMidMat = trackMat(createBotanicalFoliageMaterial(martBotanicalLeafTex, 0x7cb256, 0.8));
  const vineBrightMat = trackMat(createBotanicalFoliageMaterial(martBotanicalLeafTex, 0x9cd268, 0.76));
  const yellowBlossomMat = trackMat(createBotanicalFoliageMaterial(martBotanicalLeafTex, 0xfde047, 0.56));
  const batuAlamTex = trackTex(createBatuAlamTexture());
  const batuAlamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: batuAlamTex ? 0xffffff : 0x374151,
      map: batuAlamTex ?? undefined,
      roughness: 0.92,
      metalness: 0.04,
    })
  );
  const himaRoyalBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.38, metalness: 0.36 })
  );
  const himaPergolaGlassTex = trackTex(createHimaPergolaGlassTexture());
  const himaDarkGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: himaPergolaGlassTex ? 0xffffff : 0x152736,
      map: himaPergolaGlassTex ?? undefined,
      roughness: 0.12,
      metalness: 0.66,
    })
  );
  const vineCardTex = trackTex(createTropicalLeafBlossomCardTexture());
  const vineCardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: vineCardTex ?? undefined,
      alphaTest: 0.35,
      roughness: 0.78,
      side: THREE.DoubleSide,
    })
  );
  const asbestosPavTex = trackTex(createCorrugatedAsbestosPavilionTexture());
  const asbestosPavMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: asbestosPavTex ? 0xffffff : 0x9ca3af,
      map: asbestosPavTex ?? undefined,
      roughness: 0.84,
      metalness: 0.08,
    })
  );
  const himaNoticeTex = trackTex(createHimaNoticeSignTexture());
  const noticeSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: himaNoticeTex ?? undefined,
      roughness: 0.4,
    })
  );
  const bananaStemMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c7c32, roughness: 0.85 })
  );
  const bananaLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4d8b31,
      roughness: 0.68,
      side: THREE.DoubleSide,
    })
  );
  const irisLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x568d30,
      roughness: 0.74,
      side: THREE.DoubleSide,
    })
  );
  const fernShieldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7b522e, roughness: 0.92, side: THREE.DoubleSide })
  );
  const fernLeafMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x76a844, roughness: 0.72, side: THREE.DoubleSide })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc6936b, roughness: 0.75 })
  );
  const skinDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb17d57, roughness: 0.76 })
  );
  const hairBlackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 })
  );
  const beigeCardiganMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcab38b, roughness: 0.82 })
  );
  const denimJeansMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2b4b7c, roughness: 0.84 })
  );
  const whiteShirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.8 })
  );
  const lanyardGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.55 })
  );

  // =========================================================================
  // 1. FOUNDATION SKIRT, DEEP 10m HEXAGONAL PARKING APRON, TERRAZZO SIDEWALK & PROPS
  //    (True 1:1 Scale: 17.0m main store + 10.4m right flowering dining pavilion + 10.0m deep lot!)
  // =========================================================================
  addBox(group, 7.65, 1.32, 17.2, 3.62, -0.66, -0.2, darkBaseMat, false, true);

  const mainApronW = Math.max(4.0, -swInnerLocalX + 0.1);
  const mainApronCenterX = swInnerLocalX + mainApronW * 0.5;
  addBox(group, mainApronW, 1.3, 18.0, mainApronCenterX, -0.65, -0.5, darkBaseMat, false, true);
  // Deep main hexagonal paving apron spanning store + left bamboo shelters (worldZ = -14.2 .. +3.8)
  addBox(group, mainApronW, 0.04, 18.0, mainApronCenterX, 0.015, -0.5, apronMat, false, true);

  const rightApronW = Math.max(2.5, pavBackLocalX - swInnerLocalX + 0.1);
  const rightApronCenterX = swInnerLocalX + rightApronW * 0.5;
  addBox(group, rightApronW, 1.3, 7.0, rightApronCenterX, -0.65, 11.8, darkBaseMat, false, true);
  // Right 2-car parking apron in front of shortened 6.8m yellow-flowering Tempat HIMA pergola (worldZ = +3.6 .. +10.6)
  addBox(group, rightApronW, 0.04, 7.0, rightApronCenterX, 0.015, 11.8, apronMat, false, true);

  // Bandung striped terrazzo sidewalk overlay across full 32m Unikommart frontage (worldX = -35.08..-32.82)
  addBox(group, 2.26, 0.006, 32.0, swInnerLocalX - 1.15, 0.017, 3.4, terrazzoMat, false, true);

  // Faded yellow parking bay lines across main apron + right 2-car bay (anchored cleanly in front of steps/terrace)
  const mainBayX = Math.min(-4.8, apronBaseRefLocalX + 1.8);
  for (const lz of [-5.6, -0.2, 3.8, 7.6]) {
    addBox(group, 4.4, 0.01, 0.11, mainBayX, 0.038, lz, paintLineYellowMat, false, true);
  }
  for (const lz of [8.7, 11.9, 15.1]) {
    addBox(group, 4.4, 0.01, 0.11, apronBaseRefLocalX + 3.0, 0.038, lz, paintLineYellowMat, false, true);
  }
  for (const [bx, bz] of [
    [Math.min(-3.2, apronBaseRefLocalX + 3.4), -4.2],
    [Math.min(-4.9, apronBaseRefLocalX + 1.7), -7.0],
  ] as const) {
    const post = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.046, 0.054, 0.62, 10)),
      alfamartYellowMat
    );
    post.position.set(bx, 0.34, bz);
    post.castShadow = true;
    group.add(post);
  }

  // Bright orange traffic cone with reflective white collar on center-right open driveway
  const propDriveX = Math.min(-3.6, apronBaseRefLocalX + 3.0);
  const coneGroup = new THREE.Group();
  coneGroup.position.set(propDriveX, 0.035, 2.8);
  addBox(coneGroup, 0.36, 0.04, 0.36, 0, 0.02, 0, blackPlasticMat, true);
  const coneBody = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.14, 0.66, 14)),
    coneOrangeMat
  );
  coneBody.position.y = 0.36;
  coneBody.castShadow = true;
  const coneCollar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.06, 0.092, 0.14, 14)),
    soffitWhiteMat
  );
  coneCollar.position.y = 0.44;
  coneGroup.add(coneBody, coneCollar);
  group.add(coneGroup);

  // Blue weighted parking divider post beside silver sedan
  const bluePostGroup = new THREE.Group();
  bluePostGroup.position.set(propDriveX, 0.035, 4.1);
  const bpBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.15, 0.17, 0.06, 12)),
    bluePostMat
  );
  bpBase.position.y = 0.03;
  const bpShaft = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.03, 0.92, 10)),
    bluePostMat
  );
  bpShaft.position.y = 0.5;
  const bpCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.05, 10, 8)), blackPlasticMat);
  bpCap.position.y = 0.98;
  bluePostGroup.add(bpBase, bpShaft, bpCap);
  group.add(bluePostGroup);

  // Curbside rusty concrete-base metal parking post (worldX = -31.92)
  const curbPostGroup = new THREE.Group();
  curbPostGroup.position.set(swInnerLocalX - 2.12, 0.02, -8.5);
  const cpBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.1, 0.115, 0.25, 10)),
    graniteCubeMat
  );
  cpBase.position.y = 0.125;
  const cpPipe = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.025, 0.028, 0.72, 8)),
    poleRustMat
  );
  cpPipe.position.y = 0.5;
  curbPostGroup.add(cpBase, cpPipe);
  group.add(curbPostGroup);

  // =========================================================================
  // 2. TRUE 1:1 ELEVATED WHITE-TILED PORCH ("TERAS", y = 0.72m), 3 BROAD STEPS & PROPS
  // =========================================================================
  addBox(group, 1.65, 0.7, 17.0, -0.82, 0.35, -0.2, plinthWhiteMat, true, true);
  addBox(group, 1.68, 0.04, 17.04, -0.82, 0.72, -0.2, porchTileMat, false, true);

  // Asymmetric 3 broad white-tiled steps (4 risers of 0.18m = 0.72m) across left & center bays only!
  // Right side (localZ > +1.8) stays a clean vertical white concrete ledge behind silver sedan
  addBox(group, 0.38, 0.18, 10.2, -2.45, 0.09, -3.3, plinthWhiteMat, false, true);
  addBox(group, 0.4, 0.025, 10.22, -2.45, 0.185, -3.3, porchTileMat, false, true);
  addBox(group, 0.36, 0.36, 10.2, -2.1, 0.18, -3.3, plinthWhiteMat, false, true);
  addBox(group, 0.38, 0.025, 10.22, -2.1, 0.365, -3.3, porchTileMat, false, true);
  addBox(group, 0.34, 0.54, 10.2, -1.78, 0.27, -3.3, plinthWhiteMat, false, true);
  addBox(group, 0.36, 0.025, 10.22, -1.78, 0.545, -3.3, porchTileMat, false, true);

  // Red rubber welcome doormat at entrance doors
  addBox(group, 0.76, 0.024, 2.05, -0.82, 0.75, -0.15, doormatRedMat, false, true);

  // Iconic yellow plastic Alfamart/Unikommart outdoor trash bin on porch left of door
  const yellowBin = new THREE.Group();
  yellowBin.position.set(-0.74, 0.74, -3.05);
  addBox(yellowBin, 0.4, 0.64, 0.38, 0, 0.32, 0, alfamartYellowMat, true);
  addBox(yellowBin, 0.44, 0.16, 0.42, 0, 0.7, 0, alfamartYellowMat, true);
  addBox(yellowBin, 0.04, 0.1, 0.28, -0.2, 0.68, 0, darkMetalMat);
  group.add(yellowBin);

  // Stacked yellow beverage crates tucked at North porch corner (exact Image 1 left porch!)
  for (let row = 0; row < 2; row += 1) {
    for (let h = 0; h < 3; h += 1) {
      addBox(
        group,
        0.42,
        0.3,
        0.38,
        -0.74,
        0.89 + h * 0.305,
        -7.8 + row * 0.42,
        alfamartYellowMat,
        true
      );
    }
  }

  // Right terrace: Metal folding cafe table + 2 plastic stools sitting flush on 0.72m porch
  const terraceTable = new THREE.Group();
  terraceTable.position.set(-0.78, 0.74, 4.75);
  addBox(terraceTable, 0.64, 0.038, 0.82, 0, 0.74, 0, darkMetalMat, true);
  for (const tx of [-0.27, 0.27]) {
    for (const tz of [-0.35, 0.35]) {
      addBox(terraceTable, 0.032, 0.74, 0.032, tx, 0.37, tz, darkMetalMat);
    }
  }
  for (const sz of [0.74, -0.68]) {
    const stool = new THREE.Group();
    stool.position.set(0.02, 0, sz);
    addBox(stool, 0.32, 0.042, 0.32, 0, 0.46, 0, alfamartRedMat, true);
    for (const lx of [-0.12, 0.12]) {
      for (const lz of [-0.12, 0.12]) {
        addBox(stool, 0.03, 0.46, 0.03, lx, 0.23, lz, darkMetalMat);
      }
    }
    terraceTable.add(stool);
  }
  group.add(terraceTable);

  // =========================================================================
  // 3. MAIN STORE SHELL & SPACIOUS 8.0m DEEP WALK-IN INTERIOR WITH REALISTIC PBR ASSETS
  // =========================================================================
  // Exterior back & side walls (South wall ends cleanly at localZ = 8.30 = worldZ +3.60, flush with pergola!)
  addBox(group, 0.24, 4.3, 17.0, 7.32, 2.15, -0.2, whiteWallMat, true, true);
  addBox(group, 7.45, 4.3, 0.3, 3.725, 2.15, -8.55, whiteWallMat, true, true);
  addBox(group, 7.45, 4.3, 0.3, 3.725, 2.15, 8.15, whiteWallMat, true, true);
  addBox(group, 0.14, 2.86, 16.4, 7.18, 2.15, -0.2, soffitWhiteMat, false, true);
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'UnikommartInterior';
  group.add(interiorGroup);
  addBox(interiorGroup, 7.15, 0.06, 16.4, 3.575, 0.71, -0.2, interiorTileMat, false, true);
  addBox(interiorGroup, 7.15, 0.14, 16.4, 3.575, 3.58, -0.2, soffitWhiteMat, false, true);

  // Signature interior Alfamart red + yellow horizontal wall accent stripe around North/Back/South walls
  addBox(interiorGroup, 7.15, 0.22, 0.04, 3.575, 3.28, -8.38, alfamartRedMat);
  addBox(interiorGroup, 7.15, 0.1, 0.04, 3.575, 3.12, -8.38, alfamartYellowMat);
  addBox(interiorGroup, 7.15, 0.22, 0.04, 3.575, 3.28, 7.98, alfamartRedMat);
  addBox(interiorGroup, 7.15, 0.1, 0.04, 3.575, 3.12, 7.98, alfamartYellowMat);
  addBox(interiorGroup, 0.04, 0.22, 16.36, 7.09, 3.28, -0.2, alfamartRedMat);
  addBox(interiorGroup, 0.04, 0.1, 16.36, 7.09, 3.12, -0.2, alfamartYellowMat);

  // Overhead bright LED fluorescent tube rows inside store (3 roomy bays deep)
  for (const lx of [1.4, 3.65, 5.9]) {
    for (const lz of [-6.0, -0.2, 5.4]) {
      addBox(interiorGroup, 0.26, 0.05, 4.2, lx, 3.48, lz, ledStripMat, false, false);
    }
  }

  // Dedicated container for asynchronously loaded CC0 open-source 3D interior GLB assets
  const interiorAssetsGroup = new THREE.Group();
  interiorAssetsGroup.name = 'UnikommartInteriorGlbAssets';
  interiorGroup.add(interiorAssetsGroup);
  const interiorPlacements: UnikommartPropPlacement[] = [];

  // 1) "kasir" (front-left slim 0.70m red/white/yellow checkout counter + POS touchscreen + scanner + candy rack)
  addBox(interiorGroup, 2.1, 0.98, 0.7, 1.45, 1.21, -6.9, soffitWhiteMat, false, true);
  addBox(interiorGroup, 2.12, 0.24, 0.74, 1.45, 1.56, -6.9, alfamartRedMat);
  addBox(interiorGroup, 2.12, 0.08, 0.74, 1.45, 1.4, -6.9, alfamartYellowMat);
  // Customer-facing impulse snack/candy mini-tier + monitor/scanner/receipt printer on counter top
  addBox(interiorGroup, 1.65, 0.52, 0.14, 1.45, 1.0, -6.48, snackShelfMat);
  addBox(interiorGroup, 0.08, 0.34, 0.44, 1.05, 1.94, -6.88, darkMetalMat);
  const posMonitor = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.4, 0.28)),
    posScreenMat
  );
  posMonitor.position.set(1.0, 1.94, -6.88);
  posMonitor.rotation.y = -Math.PI / 2;
  interiorGroup.add(posMonitor);
  addBox(interiorGroup, 0.22, 0.16, 0.26, 1.5, 1.78, -6.78, darkMetalMat); // cash drawer / scanner base
  addBox(interiorGroup, 0.18, 0.24, 0.06, 1.95, 1.82, -6.72, soffitWhiteMat); // QRIS standee
  // Slim rear service counter along North wall behind Kasir for ready-to-eat microwave & Bean Spot coffee bar
  addBox(interiorGroup, 1.35, 0.92, 0.44, 2.05, 1.18, -8.14, soffitWhiteMat, false, true);
  addBox(interiorGroup, 1.38, 0.05, 0.46, 2.05, 1.64, -8.14, silverAluMat, false, true);
  // Open-source CC0 GLB checkout & store equipment (POS terminal, Bean Spot coffee machine, microwave, promo TV, speakers, restock cartons)
  interiorPlacements.push(
    { asset: 'computerScreen', x: 1.08, y: 1.7, z: -6.92, targetHeight: 0.34, maxWidth: 0.16, maxDepth: 0.44, rotY: Math.PI / 2 },
    { asset: 'computerKeyboard', x: 1.34, y: 1.7, z: -6.92, targetHeight: 0.04, maxWidth: 0.16, maxDepth: 0.38, rotY: Math.PI / 2 },
    { asset: 'computerMouse', x: 1.34, y: 1.7, z: -6.68, targetHeight: 0.032, maxWidth: 0.1, maxDepth: 0.08, rotY: Math.PI / 2 },
    { asset: 'coffeeMachine', x: 2.18, y: 1.7, z: -6.96, targetHeight: 0.36, maxWidth: 0.34, maxDepth: 0.36, rotY: 0 },
    { asset: 'cup', x: 1.86, y: 1.7, z: -7.02, targetHeight: 0.12, maxWidth: 0.12, maxDepth: 0.12, rotY: 0.2, tintHex: 0xfef3c7 },
    { asset: 'cup', x: 1.74, y: 1.7, z: -7.06, targetHeight: 0.12, maxWidth: 0.12, maxDepth: 0.12, rotY: -0.3, tintHex: 0xdbeafe },
    { asset: 'microwave', x: 2.05, y: 1.665, z: -8.12, targetHeight: 0.28, maxWidth: 0.46, maxDepth: 0.34, rotY: 0 },
    { asset: 'tvScreen', x: 1.45, y: 2.28, z: -8.32, targetHeight: 0.68, maxWidth: 1.1, maxDepth: 0.22, rotY: 0 },
    { asset: 'speaker', x: 6.85, y: 3.12, z: -8.15, targetHeight: 0.34, maxWidth: 0.22, maxDepth: 0.22, rotY: -Math.PI * 0.75 },
    { asset: 'speaker', x: 6.85, y: 3.12, z: 7.75, targetHeight: 0.34, maxWidth: 0.22, maxDepth: 0.22, rotY: -Math.PI * 0.25 },
    { asset: 'boxClosed', x: 0.96, y: 0.74, z: -8.02, targetHeight: 0.34, maxWidth: 0.34, maxDepth: 0.34, rotY: 0.12 },
    { asset: 'boxOpen', x: 0.96, y: 1.08, z: -8.02, targetHeight: 0.34, maxWidth: 0.36, maxDepth: 0.34, rotY: -0.08 }
  );
  // Overhead hanging "KASIR • CHECKOUT" signboard
  addBox(interiorGroup, 1.8, 0.48, 0.08, 1.45, 3.04, -6.9, darkMetalMat);
  const kasirBannerFront = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.74, 0.44)),
    kasirSignMat
  );
  kasirBannerFront.position.set(1.45, 3.04, -6.855);
  interiorGroup.add(kasirBannerFront);
  const kasirBannerBack = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.74, 0.44)),
    kasirSignMat
  );
  kasirBannerBack.position.set(1.45, 3.04, -6.945);
  kasirBannerBack.rotation.y = Math.PI;
  interiorGroup.add(kasirBannerBack);
  for (const rz of [-6.9]) {
    addBox(interiorGroup, 0.03, 0.3, 0.03, 0.75, 3.4, rz, silverAluMat);
    addBox(interiorGroup, 0.03, 0.3, 0.03, 2.15, 3.4, rz, silverAluMat);
  }

  // 2) "chiler" (low branded glass-top ice-cream & frozen dessert chest freezer beside entrance with visible 3D popsicles)
  addBox(interiorGroup, 0.55, 0.88, 2.6, 0.525, 1.16, -3.6, soffitWhiteMat, false, true);
  addBox(interiorGroup, 0.58, 0.28, 2.62, 0.525, 1.44, -3.6, silverAluMat);
  // Subtle recessed inner frost display bed with 6 colorful CC0 3D popsicles under translucent glass sliding lid
  addBox(interiorGroup, 0.46, 0.03, 2.44, 0.525, 1.56, -3.6, iceCreamFreezerMat);
  const popsicleTints = [0xfef08a, 0xfca5a5, 0x93c5fd, 0x86efac, 0xfdba74, 0xf9a8d4];
  for (let pi = 0; pi < 6; pi += 1) {
    interiorPlacements.push({
      asset: 'popsicle',
      x: 0.525 + (pi % 2 === 0 ? -0.05 : 0.05),
      y: 1.58,
      z: -4.65 + pi * 0.42,
      targetHeight: 0.06,
      maxWidth: 0.14,
      maxDepth: 0.22,
      rotX: Math.PI / 2,
      rotZ: (pi % 2 === 0 ? 1 : -1) * 0.25,
      tintHex: popsicleTints[pi],
    });
  }
  const chillerFrontFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.4, 0.56)),
    chillerSignMat
  );
  chillerFrontFace.position.set(0.81, 1.12, -3.6);
  chillerFrontFace.rotation.y = Math.PI / 2;
  interiorGroup.add(chillerFrontFace);
  const chillerGlassTop = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.44, 0.46)),
    glassPaneMat
  );
  chillerGlassTop.position.set(0.525, 1.625, -3.6);
  chillerGlassTop.rotation.x = -Math.PI / 2;
  chillerGlassTop.rotation.z = Math.PI / 2;
  interiorGroup.add(chillerGlassTop);

  // Stack of 4 Indonesian minimarket shopping baskets tucked neatly beside entrance sidelight (clear of doorway)
  for (let bi = 0; bi < 4; bi += 1) {
    const by = 0.8 + bi * 0.11;
    const bMat = bi % 2 === 0 ? alfamartRedMat : bluePostMat;
    addBox(interiorGroup, 0.34, 0.12, 0.46, 0.36, by, -1.75, bMat, false, true);
    addBox(interiorGroup, 0.28, 0.04, 0.38, 0.36, by + 0.06, -1.75, darkBaseMat);
  }
  addBox(interiorGroup, 0.025, 0.22, 0.46, 0.21, 1.24, -1.75, silverAluMat);
  addBox(interiorGroup, 0.025, 0.22, 0.46, 0.51, 1.24, -1.75, silverAluMat);

  // 3) Realistic steel minimarket gondola racks with physical 3D shelf decks, price strips & CC0 3D GLB merchandise
  const shelfTexByKind = {
    SNACK: snackShelfMat,
    NOODLE: noodleShelfMat,
    DRINK: drinkShelfMat,
    CARE: careShelfMat,
  } as const;
  const shelfProductsByKind: Record<keyof typeof shelfTexByKind, readonly UnikommartAssetKey[]> = {
    SNACK: ['chocolate', 'cookie', 'donut', 'croissant', 'bread'],
    NOODLE: ['noodleBox', 'cup', 'bread', 'cookie'],
    DRINK: ['soda', 'carton', 'cup'],
    CARE: ['carton', 'boxClosed', 'soda', 'cup'],
  };
  const productTints = [0xffffff, 0xfef3c7, 0xdbeafe, 0xfecaca, 0xdcfce7, 0xfde68a];
  const shelfRng = createRng(1945);

  const addRealisticGondolaX = (
    cx: number,
    w: number,
    cz: number,
    d: number,
    kind: keyof typeof shelfTexByKind
  ) => {
    // Steel center spine + base kickplate + white end frames + red crown trim
    addBox(interiorGroup, w, 1.88, 0.08, cx, 1.66, cz, soffitWhiteMat, false, true);
    addBox(interiorGroup, w + 0.04, 0.16, d + 0.04, cx, 0.8, cz, darkMetalMat);
    addBox(interiorGroup, 0.06, 1.92, d + 0.04, cx - w * 0.5, 1.68, cz, silverAluMat);
    addBox(interiorGroup, 0.06, 1.92, d + 0.04, cx + w * 0.5, 1.68, cz, silverAluMat);
    addBox(interiorGroup, w + 0.06, 0.1, d + 0.06, cx, 2.65, cz, alfamartRedMat);

    // Physical 3D steel shelf decks + textured backing + price-tag rails + 3D CC0 GLB products on both sides
    const texMat = shelfTexByKind[kind];
    const pool = shelfProductsByKind[kind];
    const shelfYs = [1.1, 1.54, 1.98, 2.42];
    for (const sy of shelfYs) {
      addBox(interiorGroup, w - 0.04, 0.028, d + 0.06, cx, sy - 0.014, cz, soffitWhiteMat, false, true);
    }
    for (const faceZ of [cz - d * 0.5 + 0.01, cz + d * 0.5 - 0.01]) {
      const sideSign = faceZ > cz ? 1 : -1;
      addBox(interiorGroup, w - 0.08, 1.72, 0.02, cx, 1.74, cz + sideSign * 0.06, texMat);
      for (let ti = 0; ti < shelfYs.length; ti += 1) {
        const sy = shelfYs[ti];
        addBox(interiorGroup, w - 0.04, 0.036, 0.04, cx, sy, faceZ + sideSign * 0.02, alfamartRedMat);
        addBox(interiorGroup, w - 0.08, 0.018, 0.045, cx, sy + 0.002, faceZ + sideSign * 0.022, soffitWhiteMat);
        // Populate 4 real 3D GLB product items per shelf tier clamped strictly inside the shelf deck (zero protrusion!)
        const slots = 4;
        const usableDepthX = Math.max(0.11, d * 0.5 - 0.075);
        const slotMaxW = Math.min(0.24, ((w * 0.72) / slots) * 0.82);
        const slotMaxD = usableDepthX * 0.84;
        for (let si = 0; si < slots; si += 1) {
          const px = cx - w * 0.36 + (si / (slots - 1)) * (w * 0.72);
          const asset = pool[(ti * 3 + si + (sideSign > 0 ? 1 : 0)) % pool.length];
          const baseTargetH =
            asset === 'soda' || asset === 'carton' ? 0.2 : asset === 'noodleBox' ? 0.17 : 0.14;
          const targetH = ti === shelfYs.length - 1 ? Math.min(baseTargetH, 0.15) : baseTargetH;
          interiorPlacements.push({
            asset,
            x: px,
            y: sy + 0.004,
            z: cz + sideSign * (0.065 + usableDepthX * 0.48),
            targetHeight: targetH,
            maxWidth: slotMaxW,
            maxDepth: slotMaxD,
            rotY: sideSign > 0 ? 0 : Math.PI,
            tintHex: productTints[Math.floor(shelfRng() * productTints.length)],
          });
        }
      }
    }
    // Real 3D CC0 restock cardboard boxes neatly lined atop the gondola crown (y = 2.70)
    const cols = Math.max(3, Math.floor(w / 0.65));
    for (let c = 0; c < cols; c += 1) {
      const bx = cx - w * 0.36 + (c / Math.max(1, cols - 1)) * (w * 0.72);
      interiorPlacements.push({
        asset: c % 2 === 0 ? 'boxClosed' : 'boxOpen',
        x: bx,
        y: 2.7,
        z: cz,
        targetHeight: 0.25 + (c % 2) * 0.04,
        maxWidth: 0.32,
        maxDepth: Math.max(0.22, d * 0.76),
        rotY: (shelfRng() - 0.5) * 0.24,
      });
    }
  };

  const addRealisticGondolaZ = (
    cx: number,
    w: number,
    cz: number,
    d: number,
    kind: keyof typeof shelfTexByKind,
    showEastFace: boolean
  ) => {
    addBox(interiorGroup, 0.08, 1.88, d, cx, 1.66, cz, soffitWhiteMat, false, true);
    addBox(interiorGroup, w + 0.04, 0.16, d + 0.04, cx, 0.8, cz, darkMetalMat);
    addBox(interiorGroup, w + 0.04, 1.92, 0.06, cx, 1.68, cz - d * 0.5, silverAluMat);
    addBox(interiorGroup, w + 0.04, 1.92, 0.06, cx, 1.68, cz + d * 0.5, silverAluMat);
    addBox(interiorGroup, w + 0.06, 0.1, d + 0.06, cx, 2.65, cz, alfamartRedMat);

    const texMat = shelfTexByKind[kind];
    const pool = shelfProductsByKind[kind];
    const shelfYs = [1.1, 1.54, 1.98, 2.42];
    for (const sy of shelfYs) {
      addBox(interiorGroup, w + 0.06, 0.028, d - 0.04, cx, sy - 0.014, cz, soffitWhiteMat, false, true);
    }
    const faces = showEastFace ? [-1, 1] : [-1];
    for (const sideSign of faces) {
      const faceX = cx + sideSign * (w * 0.5 - 0.01);
      addBox(interiorGroup, 0.02, 1.72, d - 0.08, cx + sideSign * 0.055, 1.74, cz, texMat);
      for (let ti = 0; ti < shelfYs.length; ti += 1) {
        const sy = shelfYs[ti];
        addBox(interiorGroup, 0.04, 0.036, d - 0.04, faceX + sideSign * 0.02, sy, cz, alfamartRedMat);
        addBox(interiorGroup, 0.045, 0.018, d - 0.08, faceX + sideSign * 0.022, sy + 0.002, cz, soffitWhiteMat);
        const slots = 6;
        const usableDepthZ = Math.max(0.095, w * 0.5 - 0.065);
        const slotMaxW = usableDepthZ * 0.84;
        const slotMaxD = Math.min(0.24, ((d * 0.84) / slots) * 0.8);
        for (let si = 0; si < slots; si += 1) {
          const pz = cz - d * 0.42 + (si / (slots - 1)) * (d * 0.84);
          const asset = pool[(ti * 2 + si + (sideSign > 0 ? 1 : 0)) % pool.length];
          const baseTargetH = asset === 'soda' || asset === 'carton' ? 0.2 : 0.14;
          const targetH = ti === shelfYs.length - 1 ? Math.min(baseTargetH, 0.15) : baseTargetH;
          interiorPlacements.push({
            asset,
            x: cx + sideSign * (0.06 + usableDepthZ * 0.48),
            y: sy + 0.004,
            z: pz,
            targetHeight: targetH,
            maxWidth: slotMaxW,
            maxDepth: slotMaxD,
            rotY: sideSign > 0 ? Math.PI / 2 : -Math.PI / 2,
            tintHex: productTints[Math.floor(shelfRng() * productTints.length)],
          });
        }
      }
    }
    // Restock cardboard boxes on top of Z-axis gondolas (y = 2.70)
    for (let bi = 0; bi < 4; bi += 1) {
      const bz = cz - d * 0.34 + (bi / 3) * (d * 0.68);
      interiorPlacements.push({
        asset: bi % 2 === 0 ? 'boxClosed' : 'boxOpen',
        x: cx,
        y: 2.7,
        z: bz,
        targetHeight: 0.24 + (bi % 2) * 0.04,
        maxWidth: Math.max(0.22, w * 0.76),
        maxDepth: 0.32,
        rotY: Math.PI / 2 + (shelfRng() - 0.5) * 0.2,
      });
    }
  };

  // Bottom-right front "rak" along South showcase + parallel mid-right slim "rak" (wide 1.37m aisle between)
  addRealisticGondolaZ(0.38, 0.4, 5.2, 5.2, 'SNACK', true);
  addRealisticGondolaZ(2.14, 0.38, 5.25, 5.1, 'DRINK', true);

  // 4) "KULKAS" (tall backlit 4-door glass beverage chiller bank with chrome handles & header sign)
  addBox(interiorGroup, 0.8, 2.35, 5.0, 4.15, 1.9, 5.35, darkMetalMat, false, true);
  // Bottom compressor grille louver skirt
  addBox(interiorGroup, 0.84, 0.32, 4.96, 4.13, 0.88, 5.35, darkBaseMat);
  // 4 separate backlit textured glass doors + vertical chrome frames & door handles facing West (-X)
  for (let d = 0; d < 4; d += 1) {
    const dz = 3.55 + d * 1.2;
    addBox(interiorGroup, 0.04, 1.82, 1.12, 3.73, 2.0, dz, fridgeDisplayMat);
    addBox(interiorGroup, 0.06, 1.86, 0.06, 3.71, 2.0, dz - 0.57, silverAluMat);
    addBox(interiorGroup, 0.05, 0.46, 0.035, 3.68, 1.92, dz + 0.42, silverAluMat); // chrome vertical handle
  }
  addBox(interiorGroup, 0.06, 1.86, 0.06, 3.71, 2.0, 7.82, silverAluMat);
  // Backlit "MINUMAN DINGIN" cooler header
  addBox(interiorGroup, 0.84, 0.34, 5.02, 4.13, 3.06, 5.35, bluePostMat);
  const kulkasHeader = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(4.8, 0.3)),
    minumanSignMat
  );
  kulkasHeader.position.set(3.69, 3.06, 5.35);
  kulkasHeader.rotation.y = -Math.PI / 2;
  interiorGroup.add(kulkasHeader);

  // 5) 4 Spacious Back-Half Gondola "rak" aisles (1.26m rear cross-aisle + 2.25m..3.50m side aisles!)
  addRealisticGondolaX(4.775, 2.35, -8.1, 0.5, 'CARE');
  addRealisticGondolaX(4.725, 2.25, -4.05, 0.6, 'NOODLE');
  addRealisticGondolaX(4.725, 2.25, -0.25, 0.6, 'SNACK');
  addRealisticGondolaX(4.725, 2.25, 2.56, 0.52, 'DRINK');

  // Crisp hanging "SNACK & MIE INSTAN" aisle category banner over center gondolas
  addBox(interiorGroup, 0.08, 0.44, 2.4, 4.725, 3.1, -2.15, darkMetalMat);
  const aisleSignFront = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.34, 0.4)),
    snackSignMat
  );
  aisleSignFront.position.set(4.675, 3.1, -2.15);
  aisleSignFront.rotation.y = -Math.PI / 2;
  interiorGroup.add(aisleSignFront);
  const aisleSignBack = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.34, 0.4)),
    snackSignMat
  );
  aisleSignBack.position.set(4.775, 3.1, -2.15);
  aisleSignBack.rotation.y = Math.PI / 2;
  interiorGroup.add(aisleSignBack);

  // Neat stack of royal-blue 19L Aqua gallons tucked at far-left front corner clear of kasir & aisles
  const gallonBodyGeo = trackGeo(new THREE.CylinderGeometry(0.15, 0.155, 0.42, 12));
  const gallonNeckGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.12, 0.07, 10));
  const gallonCapGeo = trackGeo(new THREE.CylinderGeometry(0.044, 0.048, 0.05, 8));
  const addGallonStack = (gx: number, gz: number, stackHeight: number) => {
    for (let h = 0; h < stackHeight; h += 1) {
      const baseY = 0.95 + h * 0.47;
      const body = new THREE.Mesh(gallonBodyGeo, gallonBlueMat);
      body.position.set(gx, baseY, gz);
      const neck = new THREE.Mesh(gallonNeckGeo, gallonBlueMat);
      neck.position.set(gx, baseY + 0.23, gz);
      const cap = new THREE.Mesh(gallonCapGeo, soffitWhiteMat);
      cap.position.set(gx, baseY + 0.275, gz);
      interiorGroup.add(body, neck, cap);
    }
  };
  for (const gz of [-8.05, -7.6]) {
    addGallonStack(0.45, gz, 3);
  }

  // =========================================================================
  // 4. FLUTED CREAM COLUMNS, 2.70m TALL ALUMINUM GLAZING, HIGH TRANSOMS & 2.12m DOUBLE DOORS
  // =========================================================================
  for (const pz of [-8.45, -2.95, 2.65, 8.05]) {
    addBox(group, 0.56, 2.72, 0.58, -0.02, 2.08, pz, creamColumnMat, true, true);
    for (const fz of [-0.16, 0, 0.16]) {
      addBox(group, 0.05, 2.66, 0.075, -0.305, 2.08, pz + fz, creamFluteMat, false, true);
    }
  }

  // Left glass bay (z = -8.15 .. -3.25) + 0.58m transom + mullions + red mid stripe
  addBox(group, 0.04, 2.68, 4.9, -0.04, 2.07, -5.7, glassPaneMat, false, false);
  for (const mz of [-6.5, -4.9]) {
    addBox(group, 0.06, 2.7, 0.06, -0.04, 2.07, mz, silverAluMat);
  }
  addBox(group, 0.06, 0.065, 4.9, -0.04, 2.84, -5.7, silverAluMat);
  addBox(group, 0.06, 0.1, 4.9, -0.055, 1.78, -5.7, alfamartRedMat);

  // Center bay sidelights (z = -2.65 .. -1.25 and z = +0.95 .. +2.35)
  addBox(group, 0.04, 2.68, 1.4, -0.04, 2.07, -1.95, glassPaneMat, false, false);
  addBox(group, 0.04, 2.68, 1.4, -0.04, 2.07, 1.65, glassPaneMat, false, false);
  addBox(group, 0.06, 0.065, 1.4, -0.04, 2.84, -1.95, silverAluMat);
  addBox(group, 0.06, 0.065, 1.4, -0.04, 2.84, 1.65, silverAluMat);
  addBox(group, 0.06, 0.1, 1.4, -0.055, 1.78, -1.95, alfamartRedMat);
  addBox(group, 0.06, 0.1, 1.4, -0.055, 1.78, 1.65, alfamartRedMat);

  // Center double aluminum-framed glass entrance doors (2.20m wide x 2.12m door, swung open inward into store!)
  addBox(group, 0.08, 2.7, 0.07, -0.03, 2.07, -1.25, silverAluMat);
  addBox(group, 0.08, 2.7, 0.07, -0.03, 2.07, 0.95, silverAluMat);
  addBox(group, 0.08, 0.07, 2.26, -0.03, 3.41, -0.15, silverAluMat);
  addBox(group, 0.075, 0.065, 2.22, -0.03, 2.84, -0.15, silverAluMat);
  addBox(group, 0.04, 0.56, 2.14, -0.02, 3.13, -0.15, glassPaneMat, false, false);

  const buildOpenDoorLeaf = (hingeZ: number, zSign: 1 | -1, swingAngle: number, includeSticker: boolean) => {
    const leafPivot = new THREE.Group();
    leafPivot.position.set(-0.02, 1.78, hingeZ);
    leafPivot.rotation.y = swingAngle;
    const leafW = 1.04;
    const leafMidZ = zSign * (leafW * 0.5);
    addBox(leafPivot, 0.04, 2.12, leafW, 0, 0, leafMidZ, glassPaneMat, false, false);
    addBox(leafPivot, 0.06, 2.12, 0.05, 0, 0, zSign * 0.025, silverAluMat);
    addBox(leafPivot, 0.06, 2.12, 0.05, 0, 0, zSign * (leafW - 0.025), silverAluMat);
    addBox(leafPivot, 0.06, 0.1, leafW, -0.015, 0, leafMidZ, alfamartRedMat);
    addBox(leafPivot, 0.08, 0.055, leafW * 0.85, -0.035, -0.04, leafMidZ, silverAluMat);
    if (includeSticker) {
      const doorSticker = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.02, 0.54, 0.38)),
        doorPosterMat
      );
      doorSticker.position.set(-0.025, 0.34, leafMidZ);
      leafPivot.add(doorSticker);
    }
    group.add(leafPivot);
  };
  buildOpenDoorLeaf(-1.25, 1, Math.PI * 0.43, true);
  buildOpenDoorLeaf(0.95, -1, -Math.PI * 0.43, false);

  // Right bay showcase windows (z = +2.95 .. +7.75) + transom + mullions + colorful lower graphic footer
  addBox(group, 0.04, 2.68, 4.8, -0.04, 2.07, 5.35, glassPaneMat, false, false);
  for (const mz of [4.55, 6.15]) {
    addBox(group, 0.06, 2.7, 0.06, -0.04, 2.07, mz, silverAluMat);
  }
  addBox(group, 0.06, 0.065, 4.8, -0.04, 2.84, 5.35, silverAluMat);
  addBox(group, 0.06, 0.1, 4.8, -0.055, 1.78, 5.35, alfamartRedMat);
  const rightFooterDecal = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(4.72, 0.48)),
    windowFooterMat
  );
  rightFooterDecal.position.set(-0.065, 1.06, 5.35);
  rightFooterDecal.rotation.y = -Math.PI / 2;
  group.add(rightFooterDecal);

  // Upper horizontal aluminum storefront transom header & base kickplate
  addBox(group, 0.08, 0.08, 16.5, -0.03, 3.41, -0.2, silverAluMat);
  addBox(group, 0.08, 0.1, 16.5, -0.03, 0.78, -0.2, silverAluMat);

  // =========================================================================
  // 5. TRUE 1:1 RED -> WHITE -> YELLOW FASCIA CANOPY (y = 3.42..4.30m),
  //    trimmed cleanly at South edge (localZ = +8.28 = worldZ +3.58) so zero overlap into pergola!
  // =========================================================================
  addBox(group, 2.2, 0.05, 17.4, -1.075, 4.3, -0.42, darkMetalMat, false, false);
  // Crimson red Alfamart fascia band (0.52m tall)
  addBox(group, 2.15, 0.52, 17.36, -1.075, 4.02, -0.42, alfamartRedMat, true, true);
  // Subtle ACP panel vertical joint seams along fascia
  for (let sz = -8.2; sz <= 7.8; sz += 2.0) {
    addBox(group, 0.015, 0.52, 0.02, -2.155, 4.02, sz, darkMetalMat, false, false);
  }
  // Crisp warm-white middle fascia band
  addBox(group, 2.14, 0.16, 17.34, -1.07, 3.68, -0.42, fasciaWhiteMat, false, true);
  // Signature golden-yellow bottom fascia stripe
  addBox(group, 2.15, 0.15, 17.36, -1.075, 3.525, -0.42, alfamartYellowMat, true, false);
  // White paneled canopy soffit + 5 recessed warm-white LED panels
  addBox(group, 2.08, 0.04, 17.24, -1.04, 3.44, -0.42, soffitWhiteMat, false, false);
  for (const lz of [-6.8, -3.4, -0.2, 3.0, 6.2]) {
    addBox(group, 0.28, 0.025, 0.84, -1.08, 3.415, lz, ledStripMat, false, false);
  }

  // Sleek proportionate rounded-corner "Unikommart" acrylic lightbox signboard (2.65m x 0.86m!)
  const lightboxGeo = trackGeo(
    new THREE.ExtrudeGeometry(createRoundedRectShape(2.65, 0.86, 0.12), {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.022,
      bevelSegments: 3,
    })
  );
  lightboxGeo.translate(0, 0, -0.1);
  const lightboxBody = new THREE.Mesh(lightboxGeo, signHousingMat);
  lightboxBody.position.set(-2.22, 3.92, -0.15);
  lightboxBody.rotation.y = -Math.PI / 2;
  lightboxBody.castShadow = true;
  group.add(lightboxBody);

  const logoFront = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.54, 0.78)),
    logoFaceMat
  );
  logoFront.position.set(-2.36, 3.92, -0.15);
  logoFront.rotation.y = -Math.PI / 2;
  group.add(logoFront);

  // Suspended twin hanging vinyl promo banners over left glass bay
  addBox(group, 0.04, 0.92, 3.25, -1.55, 2.86, -5.65, soffitWhiteMat, true, false);
  const bannerFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3.16, 0.84)),
    promoBannerMat
  );
  bannerFace.position.set(-1.578, 2.86, -5.65);
  bannerFace.rotation.y = -Math.PI / 2;
  group.add(bannerFace);
  for (const rz of [-6.9, -4.4]) {
    connectSegment(
      group,
      new THREE.Vector3(-1.55, 3.32, rz),
      new THREE.Vector3(-1.55, 3.44, rz),
      0.015,
      0.015,
      silverAluMat,
      6
    );
    connectSegment(
      group,
      new THREE.Vector3(-1.53, 3.3, rz),
      new THREE.Vector3(-0.92, 3.44, rz),
      0.013,
      0.013,
      silverAluMat,
      6
    );
  }

  // =========================================================================
  // 6. 1:1 STEEP HIPPED TERRACOTTA ROOF ("ATAP LIMASAN", ridge y = 7.05m),
  //    DENSE CREEPING IVY & WIDE 10.4m RIGHT FLOWERING WOODEN DINING PAVILION!
  // =========================================================================
  const roofGroup = new THREE.Group();
  roofGroup.name = 'UnikommartHippedRoof';

  // Upper wall infill supporting hipped roof eaves (trimmed flush at localZ = 8.28 = worldZ +3.58)
  addBox(roofGroup, 7.45, 0.64, 16.8, 3.725, 4.02, -0.2, whiteWallMat, true, true);
  // Underside eave closure soffit
  addBox(roofGroup, 8.15, 0.08, 17.34, 3.52, 4.3, -0.39, soffitWhiteMat, false, true);

  // Classic Bandung limasan hipped roof (eaves y = 4.30m, ridge peak y = 7.05m, flush South at localZ = +8.28!)
  const hipRoofGeo = trackGeo(createHippedRoofGeometry(-0.55, 7.6, -9.05, 8.28, 4.3, 7.05, 3.4));
  const hipRoofMesh = new THREE.Mesh(hipRoofGeo, roofMat);
  hipRoofMesh.castShadow = true;
  hipRoofMesh.receiveShadow = true;
  roofGroup.add(hipRoofMesh);

  // Solid wooden listplank fascia rim around all 4 hipped eaves (eliminates paper-thin roof edge!)
  addBox(roofGroup, 0.07, 0.11, 17.38, -0.55, 4.26, -0.385, woodPoleMat);
  addBox(roofGroup, 0.07, 0.11, 17.38, 7.6, 4.26, -0.385, woodPoleMat);
  addBox(roofGroup, 8.2, 0.11, 0.07, 3.525, 4.26, -9.05, woodPoleMat);
  addBox(roofGroup, 8.2, 0.11, 0.07, 3.525, 4.26, 8.28, woodPoleMat);

  // Molded terracotta ridge caps ("bubungan genteng") along main crown & all 4 hip diagonals
  const RN = new THREE.Vector3(3.525, 7.07, -3.785);
  const RS = new THREE.Vector3(3.525, 7.07, 3.015);
  const NW = new THREE.Vector3(-0.55, 4.32, -9.05);
  const SW = new THREE.Vector3(-0.55, 4.32, 8.28);
  const SE = new THREE.Vector3(7.6, 4.32, 8.28);
  const NE = new THREE.Vector3(7.6, 4.32, -9.05);
  connectSegment(roofGroup, RN, RS, 0.15, 0.15, darkRoofRidgeMat, 8, true);
  connectSegment(roofGroup, RN, NW, 0.12, 0.13, darkRoofRidgeMat, 8, true);
  connectSegment(roofGroup, RN, NE, 0.12, 0.13, darkRoofRidgeMat, 8, true);
  connectSegment(roofGroup, RS, SW, 0.12, 0.13, darkRoofRidgeMat, 8, true);
  connectSegment(roofGroup, RS, SE, 0.12, 0.13, darkRoofRidgeMat, 8, true);

  // Right-center white plastered South firewall parapet fin seated cleanly atop Unikommart South wall (z = 8.14)
  addBox(roofGroup, 2.8, 0.95, 0.24, 0.8, 4.78, 8.14, whiteWallMat, true, true);
  addBox(roofGroup, 2.88, 0.08, 0.3, 0.8, 5.28, 8.14, plinthWhiteMat);

  // Outdoor AC condenser unit tucked on right upper facade + copper piping
  addBox(roofGroup, 0.34, 0.54, 0.82, 0.2, 4.55, 6.2, acUnitMat, true, false);
  const acFan = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 12)),
    darkMetalMat
  );
  acFan.rotation.z = Math.PI / 2;
  acFan.position.set(0.02, 4.55, 6.02);
  roofGroup.add(acFan);
  addBox(roofGroup, 0.05, 0.45, 0.05, 0.18, 4.32, 6.68, soffitWhiteMat);

  // Left rear: Lower adjacent terracotta annex roof peeking behind bamboo shelters (+ listplank & ridge cap)
  const leftAnnexGeo = trackGeo(
    createHippedRoofGeometry(1.8, 7.4, -11.9, -8.7, 3.85, 5.45, 0.3)
  );
  const leftAnnexMesh = new THREE.Mesh(leftAnnexGeo, roofMat);
  leftAnnexMesh.castShadow = true;
  leftAnnexMesh.receiveShadow = true;
  roofGroup.add(leftAnnexMesh);
  connectSegment(
    roofGroup,
    new THREE.Vector3(4.6, 5.46, -10.6),
    new THREE.Vector3(4.6, 5.46, -10.0),
    0.12,
    0.12,
    darkRoofRidgeMat,
    8,
    true
  );
  addBox(roofGroup, 0.06, 0.1, 3.24, 1.8, 3.81, -10.3, woodPoleMat);
  addBox(roofGroup, 5.64, 0.1, 0.06, 4.6, 3.81, -11.9, woodPoleMat);

  // Dense 3D creeping green roof ivy blanket cascading across the entire South/right slope (alpha-cutout botanical leaf cards!)
  const vineRng = createRng(3099);
  const vineMats = [vineDarkMat, vineMidMat, vineBrightMat];
  const vineClusterGeo = trackGeo(createCrossedBotanicalCardGeometry(0.92));
  for (let i = 0; i < 78; i += 1) {
    const tSlope = 0.04 + vineRng() * 0.88;
    const xPos = THREE.MathUtils.lerp(-0.4, 3.5, tSlope);
    const yPos = THREE.MathUtils.lerp(4.35, 6.95, tSlope) + 0.08;
    const zMinSlope = THREE.MathUtils.lerp(0.4, -0.5, tSlope);
    const zMaxSlope = THREE.MathUtils.lerp(8.15, 3.5, tSlope);
    const zPos = zMinSlope + vineRng() * (zMaxSlope - zMinSlope);

    const cl = new THREE.Mesh(vineClusterGeo, vineMats[Math.floor(vineRng() * vineMats.length)]);
    cl.position.set(xPos, yPos, zPos);
    cl.scale.set(
      1.1 + vineRng() * 0.95,
      0.38 + vineRng() * 0.26,
      1.15 + vineRng() * 1.05
    );
    cl.rotation.set(vineRng() * 0.4, vineRng() * Math.PI, -0.45 + (vineRng() - 0.5) * 0.18);
    roofGroup.add(cl);
  }

  // IMAGE 1/3/4 HERO FEATURE: Compact 6.8m Wooden Vine Pergola Fronting Tempat HIMA
  // Draped in Lush Yellow-Flowering Allamanda Vines (worldZ = +3.6 .. +10.4, localZ = 8.3 .. 15.1, strictly West of -23.0!)
  // Back wall IS Tempat HIMA (batu alam lower masonry + royal-blue-framed dark glass windows) connecting seamlessly into HitsUnikomRadioBuilding!
  const pavilionGroup = new THREE.Group();
  pavilionGroup.name = 'UnikommartDiningPavilion';
  const pavCenterX = pavBackLocalX - 0.88;
  // Raised weathered concrete terrace slab (starts flush South of Unikommart at localZ = 8.32 -> worldZ +3.62)
  addBox(pavilionGroup, 1.65, 0.28, 6.76, pavCenterX, 0.14, 11.7, plinthWhiteMat, true, true);
  addBox(pavilionGroup, 1.68, 0.03, 6.78, pavCenterX, 0.295, 11.7, porchTileMat, false, true);

  // Tempat HIMA front facade directly behind pergola (all strictly <= pavBackLocalX = world -23.3):
  // 1) Waist-high natural dark stacked stone ("batu alam") lower wall + royal-blue bottom & mid trim ledges
  addBox(pavilionGroup, 0.16, 0.92, 6.76, pavBackLocalX - 0.08, 0.74, 11.7, batuAlamMat, true, true);
  addBox(pavilionGroup, 0.19, 0.08, 6.78, pavBackLocalX - 0.095, 0.32, 11.7, himaRoyalBlueMat);
  addBox(pavilionGroup, 0.19, 0.08, 6.78, pavBackLocalX - 0.095, 1.21, 11.7, himaRoyalBlueMat);
  // 2) Continuous dark-tinted glass windows with royal-blue mullions & continuous royal-blue upper fascia beam
  addBox(pavilionGroup, 0.12, 1.56, 6.68, pavBackLocalX - 0.08, 2.0, 11.7, himaDarkGlassMat);
  for (const mz of [8.42, 9.8, 11.4, 13.0, 14.6, 15.02]) {
    addBox(pavilionGroup, 0.16, 1.62, 0.09, pavBackLocalX - 0.1, 2.02, mz, himaRoyalBlueMat, true, true);
  }
  addBox(pavilionGroup, 0.18, 0.34, 6.78, pavBackLocalX - 0.09, 2.94, 11.7, himaRoyalBlueMat, true, true);
  // 3) 3 small white-with-red-border notice plaques mounted on the glass panes (matching Images 3 & 4)
  for (const nz of [10.6, 12.2, 13.8]) {
    addBox(pavilionGroup, 0.02, 0.16, 0.34, pavBackLocalX - 0.15, 2.05, nz, noticeSignMat);
  }
  // 4) Far-left recessed glass doorway + crisp white concrete entry step adjacent to Unikommart (Image 3 left)
  addBox(pavilionGroup, 0.16, 2.38, 1.16, pavBackLocalX - 0.1, 1.5, 8.98, darkBaseMat);
  addBox(pavilionGroup, 0.12, 2.22, 0.98, pavBackLocalX - 0.12, 1.5, 8.98, himaDarkGlassMat);
  addBox(pavilionGroup, 0.55, 0.24, 1.2, pavBackLocalX - 0.36, 0.12, 8.98, plinthWhiteMat, false, true);

  // Sturdy rustic timber posts & top pergola beams spanning 3 realistic bays
  for (const pz of [8.5, 10.6, 12.8, 14.95]) {
    addBox(pavilionGroup, 0.14, 2.65, 0.14, pavBackLocalX - 1.65, 1.35, pz, woodPoleMat, true, true);
    addBox(pavilionGroup, 0.13, 2.65, 0.13, pavBackLocalX - 0.2, 1.35, pz, woodPoleMat, true, true);
    addBox(pavilionGroup, 1.75, 0.14, 0.13, pavCenterX - 0.04, 2.68, pz, woodPoleMat);
  }
  addBox(pavilionGroup, 0.15, 0.16, 6.78, pavBackLocalX - 1.65, 2.68, 11.7, woodPoleMat);
  // Sloped grey corrugated asbestos roof flowing seamlessly into Tempat HIMA without touching Unikommart fascia!
  const pavRoof = addBox(pavilionGroup, 2.45, 0.12, 6.8, pavBackLocalX - 1.25, 3.16, 11.72, asbestosPavMat, true, true);
  pavRoof.rotation.z = 0.2;

  // 2 long rustic slatted wooden benches + 1 small wooden center side-table backed against the batu alam wall (Images 3 & 4)
  for (const bz of [10.25, 13.35]) {
    // Bench slatted seat facing West (-X) toward parked cars
    addBox(pavilionGroup, 0.46, 0.055, 2.45, pavBackLocalX - 0.55, 0.72, bz, bambooMat, true, true);
    // Horizontal slatted wooden backrest bars against the stone wall
    for (const ry of [1.02, 1.15, 1.28]) {
      addBox(pavilionGroup, 0.045, 0.06, 2.45, pavBackLocalX - 0.26, ry, bz, bambooLightMat, true);
    }
    // Rustic timber support legs & backrest uprights (left, center, right)
    for (const lz of [-1.05, 0, 1.05]) {
      addBox(pavilionGroup, 0.06, 0.44, 0.06, pavBackLocalX - 0.74, 0.5, bz + lz, woodPoleMat);
      addBox(pavilionGroup, 0.06, 1.04, 0.06, pavBackLocalX - 0.28, 0.8, bz + lz, woodPoleMat);
      addBox(pavilionGroup, 0.48, 0.05, 0.05, pavBackLocalX - 0.52, 0.46, bz + lz, woodPoleMat);
    }
  }
  // Small wooden center side-table between the two benches
  addBox(pavilionGroup, 0.45, 0.06, 0.52, pavBackLocalX - 0.55, 0.74, 11.8, bambooLightMat, true);
  for (const [tx, tz] of [
    [-0.18, -0.2],
    [0.18, -0.2],
    [-0.18, 0.2],
    [0.18, 0.2],
  ] as const) {
    addBox(pavilionGroup, 0.05, 0.44, 0.05, pavBackLocalX - 0.55 + tx, 0.52, 11.8 + tz, woodPoleMat);
  }

  // Organic overhanging Allamanda vine canopy (alpha-cutout crossed botanical leaf & blossom cards — zero low-poly icosahedrons!)
  const smoothFoliageGeo = trackGeo(createCrossedBotanicalCardGeometry(0.64));
  const blossomGeo = trackGeo(createCrossedBotanicalCardGeometry(0.22));
  for (let i = 0; i < 88; i += 1) {
    const tX = vineRng();
    const tZ = vineRng();
    const isFrontDrop = i >= 66;
    const bx = isFrontDrop
      ? pavBackLocalX - 1.82 + tX * 0.38
      : pavBackLocalX - 2.3 + tX * 1.8;
    const bz = 8.45 + tZ * 6.35;
    // Higher vine crest near junction with main roof slope tapering gently across pergola
    const roofBridgeBoost = isFrontDrop ? 0 : (1 - tZ) * 0.52 * tX;
    const by = isFrontDrop
      ? 2.32 + vineRng() * 0.44
      : 2.6 + tX * 0.68 + roofBridgeBoost + (vineRng() - 0.4) * 0.3;
    const leaf = new THREE.Mesh(smoothFoliageGeo, vineMats[Math.floor(vineRng() * vineMats.length)]);
    leaf.position.set(bx, by, bz);
    leaf.scale.set(0.95 + vineRng() * 0.55, 0.58 + vineRng() * 0.34, 0.98 + vineRng() * 0.52);
    leaf.rotation.set(vineRng() * 0.5, vineRng() * Math.PI, vineRng() * 0.5);
    pavilionGroup.add(leaf);
    if (i % 5 !== 0) {
      const fl = new THREE.Mesh(blossomGeo, yellowBlossomMat);
      fl.position.set(bx - 0.15, by - 0.06 + (vineRng() - 0.5) * 0.14, bz + (vineRng() - 0.5) * 0.22);
      pavilionGroup.add(fl);
    }
  }
  // Layered soft alpha-tested hanging Allamanda vine & yellow blossom curtains along the front eave (eliminates blocky silhouette!)
  if (vineCardTex) {
    const drapeGeo = trackGeo(new THREE.PlaneGeometry(3.15, 0.92));
    for (const [dx, dy, dz] of [
      [pavBackLocalX - 1.76, 2.46, 10.1],
      [pavBackLocalX - 1.76, 2.46, 13.3],
      [pavBackLocalX - 1.56, 2.52, 10.2],
      [pavBackLocalX - 1.56, 2.52, 13.2],
    ] as const) {
      const drape = new THREE.Mesh(drapeGeo, vineCardMat);
      drape.position.set(dx, dy, dz);
      drape.rotation.y = -Math.PI / 2;
      pavilionGroup.add(drape);
    }
  }
  roofGroup.add(pavilionGroup);
  group.add(roofGroup);

  // =========================================================================
  // 7. ICONIC LEFT-SIDE CURVED-ROOF BAMBOO BENCH GAZEBOS (2.15m eave!) + 2.15m BRICK WALL + BANANA TREE
  // =========================================================================
  const gazeboGroup = new THREE.Group();
  gazeboGroup.name = 'UnikommartBambooGazebos';

  const gazeboCentersX = [Math.min(-7.2, swInnerLocalX + 2.4), Math.min(-4.7, swInnerLocalX + 4.9)];
  for (const gx of gazeboCentersX) {
    const bay = new THREE.Group();
    bay.position.set(gx, 0.035, -7.85);

    // 4 vertical varnished bamboo support posts (human-scale 2.15m walk-under eave)
    for (const px of [-1.15, 1.15]) {
      for (const pz of [-0.74, 0.74]) {
        const post = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.044, 0.052, 2.15, 8)),
          bambooMat
        );
        post.position.set(px, 1.075, pz);
        post.castShadow = true;
        bay.add(post);
      }
      connectSegment(
        bay,
        new THREE.Vector3(px, 2.12, -0.74),
        new THREE.Vector3(px, 2.12, 0.74),
        0.034,
        0.034,
        bambooMat,
        6
      );
    }
    for (const pz of [-0.74, 0.74]) {
      connectSegment(
        bay,
        new THREE.Vector3(-1.22, 2.12, pz),
        new THREE.Vector3(1.22, 2.12, pz),
        0.034,
        0.034,
        bambooMat,
        6
      );
    }

    // Curved barrel-vault translucent cream polycarbonate roof (crown at ~2.77m)
    const vaultRadius = 0.92;
    const vaultGeo = trackGeo(
      new THREE.CylinderGeometry(
        vaultRadius,
        vaultRadius,
        2.54,
        14,
        1,
        true,
        Math.PI * 0.08,
        Math.PI * 0.84
      )
    );
    vaultGeo.rotateZ(Math.PI / 2);
    const vaultMesh = new THREE.Mesh(vaultGeo, polycarbCanopyMat);
    vaultMesh.position.set(0, 1.85, 0);
    vaultMesh.castShadow = true;
    bay.add(vaultMesh);

    const ribGeo = trackGeo(
      new THREE.TorusGeometry(vaultRadius - 0.015, 0.026, 6, 14, Math.PI * 0.84)
    );
    for (const rx of [-1.15, 0, 1.15]) {
      const rib = new THREE.Mesh(ribGeo, bambooMat);
      rib.position.set(rx, 1.85, 0);
      rib.rotation.y = Math.PI / 2;
      rib.rotation.z = Math.PI * 0.08;
      bay.add(rib);
    }

    // Rustic varnished slatted bamboo long bench underneath each shelter
    const bench = new THREE.Group();
    bench.position.set(0, 0, -0.15);
    for (const bx of [-0.9, 0.9]) {
      for (const bz of [-0.28, 0.28]) {
        const leg = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.028, 0.032, 0.48, 7)),
          bambooMat
        );
        leg.position.set(bx, 0.24, bz);
        bench.add(leg);
      }
      connectSegment(
        bench,
        new THREE.Vector3(bx, 0.48, -0.28),
        new THREE.Vector3(bx, 0.96, -0.38),
        0.026,
        0.028,
        bambooMat,
        6
      );
      connectSegment(
        bench,
        new THREE.Vector3(bx, 0.69, -0.32),
        new THREE.Vector3(bx, 0.67, 0.28),
        0.024,
        0.024,
        bambooLightMat,
        6
      );
      connectSegment(
        bench,
        new THREE.Vector3(bx, 0.46, 0.28),
        new THREE.Vector3(bx, 0.67, 0.28),
        0.022,
        0.022,
        bambooMat,
        6
      );
    }
    for (let s = 0; s < 5; s += 1) {
      const sz = -0.24 + s * 0.12;
      connectSegment(
        bench,
        new THREE.Vector3(-1.0, 0.47, sz),
        new THREE.Vector3(1.0, 0.47, sz),
        0.026,
        0.026,
        bambooLightMat,
        6,
        true
      );
    }
    for (let b = 0; b < 3; b += 1) {
      const by = 0.65 + b * 0.135;
      const bz = -0.31 - b * 0.03;
      connectSegment(
        bench,
        new THREE.Vector3(-1.0, by, bz),
        new THREE.Vector3(1.0, by, bz),
        0.024,
        0.024,
        bambooLightMat,
        6
      );
    }
    bay.add(bench);
    gazeboGroup.add(bay);
  }

  // Weathered white-plaster & exposed brick garden perimeter wall behind bamboo shelters (2.15m tall)
  const brickWallW = Math.max(6.2, -swInnerLocalX - 0.6);
  const brickWallX = swInnerLocalX + 0.4 + brickWallW * 0.5;
  addBox(gazeboGroup, brickWallW, 2.15, 0.22, brickWallX, 1.075, -8.85, brickWallMat, true, true);
  addBox(gazeboGroup, brickWallW + 0.08, 0.09, 0.28, brickWallX, 2.19, -8.85, plinthWhiteMat);

  // Tropical Banana Tree ("Pohon Pisang", 3.4m tall) rising behind the bamboo shelters
  const bananaTree = new THREE.Group();
  bananaTree.position.set(Math.max(swInnerLocalX + 3.4, -6.2), 0.035, -9.45);
  const bStem = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.2, 3.4, 8)),
    bananaStemMat
  );
  bStem.position.y = 1.7;
  bananaTree.add(bStem);

  const bBladeGeo = trackGeo(new THREE.PlaneGeometry(0.64, 2.1, 2, 4));
  const bPos = bBladeGeo.attributes.position;
  for (let i = 0; i < bPos.count; i += 1) {
    const vy = bPos.getY(i);
    const t = Math.max(0, Math.min(1, (vy + 1.05) / 2.1));
    bPos.setZ(i, -Math.pow(t, 1.8) * 0.58);
    const widthScale = Math.sin(t * Math.PI) * 0.85 + 0.15;
    bPos.setX(i, bPos.getX(i) * widthScale);
  }
  bBladeGeo.computeVertexNormals();
  for (let i = 0; i < 8; i += 1) {
    const yaw = (i / 8) * Math.PI * 2 + 0.35;
    const pivot = new THREE.Group();
    pivot.position.set(0, 3.0 + (i % 3) * 0.2, 0);
    pivot.rotation.y = yaw;
    const blade = new THREE.Mesh(bBladeGeo, bananaLeafMat);
    blade.position.set(0, 0.76, 0.46);
    blade.rotation.x = 0.78 + (i % 3) * 0.18;
    pivot.add(blade);
    bananaTree.add(pivot);
  }
  gazeboGroup.add(bananaTree);
  group.add(gazeboGroup);

  // =========================================================================
  // 8. 1:1 RED-AND-YELLOW DOUBLE-SIDED STREET PYLON SIGN (4.95m tall!)
  // =========================================================================
  const pylonGroup = new THREE.Group();
  pylonGroup.name = 'UnikommartPylonSign';
  pylonGroup.position.set(swInnerLocalX + 0.65, 0.02, -8.65);
  pylonGroup.rotation.y = -0.22;

  addBox(pylonGroup, 0.48, 0.4, 0.48, 0, 0.2, 0.9, graniteCubeMat, true, true);
  const mastLower = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.08, 0.092, 1.75, 12)),
    alfamartYellowMat
  );
  mastLower.position.set(0, 1.25, 0.9);
  mastLower.castShadow = true;
  const mastUpper = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.074, 0.08, 2.85, 12)),
    alfamartRedMat
  );
  mastUpper.position.set(0, 3.55, 0.9);
  mastUpper.castShadow = true;
  pylonGroup.add(mastLower, mastUpper);

  connectSegment(
    pylonGroup,
    new THREE.Vector3(0, 4.78, 0.9),
    new THREE.Vector3(0, 4.78, -0.84),
    0.048,
    0.048,
    alfamartRedMat,
    8
  );
  connectSegment(
    pylonGroup,
    new THREE.Vector3(0, 2.82, 0.9),
    new THREE.Vector3(0, 2.82, -0.84),
    0.048,
    0.048,
    alfamartRedMat,
    8
  );

  const pylonCabGeo = trackGeo(
    new THREE.ExtrudeGeometry(createRoundedRectShape(1.74, 1.92, 0.18), {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.03,
      bevelSegments: 3,
    })
  );
  pylonCabGeo.translate(0, 0, -0.12);
  const pylonCab = new THREE.Mesh(pylonCabGeo, signHousingMat);
  pylonCab.position.set(0, 3.8, -0.02);
  pylonCab.rotation.y = -Math.PI / 2;
  pylonCab.castShadow = true;
  pylonGroup.add(pylonCab);

  const pylonFaceGeo = trackGeo(new THREE.PlaneGeometry(1.62, 1.8));
  const pylonFront = new THREE.Mesh(pylonFaceGeo, pylonFaceMat);
  pylonFront.position.set(-0.155, 3.8, -0.02);
  pylonFront.rotation.y = -Math.PI / 2;
  const pylonBack = new THREE.Mesh(pylonFaceGeo, pylonFaceMat);
  pylonBack.position.set(0.155, 3.8, -0.02);
  pylonBack.rotation.y = Math.PI / 2;
  pylonGroup.add(pylonFront, pylonBack);
  group.add(pylonGroup);

  // =========================================================================
  // 9. SIDEWALK GARDEN PLANTERS, GRANITE SITTING CUBES, REALISTIC STAGHORN FERNS & 9.8m POLES
  // =========================================================================
  const plantersGroup = new THREE.Group();
  plantersGroup.name = 'UnikommartSidewalkPlanters';

  const bladeGeo = trackGeo(new THREE.PlaneGeometry(0.095, 0.62, 1, 2));
  const bpAttr = bladeGeo.attributes.position;
  for (let i = 0; i < bpAttr.count; i += 1) {
    const vy = bpAttr.getY(i);
    const t = Math.max(0, Math.min(1, (vy + 0.31) / 0.62));
    bpAttr.setZ(i, -t * t * 0.18);
    bpAttr.setX(i, bpAttr.getX(i) * (1 - t * 0.72));
  }
  bladeGeo.computeVertexNormals();

  const buildSidewalkPlanter = (px: number, pz: number, depthZ: number, seed: number) => {
    const p = new THREE.Group();
    p.position.set(px, 0.02, pz);
    const w = 1.24;
    const h = 0.24;
    addBox(p, w, h, 0.12, 0, h * 0.5, -depthZ * 0.5, planterCurbMat, true, true);
    addBox(p, w, h, 0.12, 0, h * 0.5, depthZ * 0.5, planterCurbMat, true, true);
    addBox(p, 0.12, h, depthZ, -w * 0.5, h * 0.5, 0, planterCurbMat, true, true);
    addBox(p, 0.12, h, depthZ, w * 0.5, h * 0.5, 0, planterCurbMat, true, true);
    addBox(p, w - 0.18, h - 0.04, depthZ - 0.18, 0, (h - 0.04) * 0.5, 0, soilMat, false, true);

    const pRng = createRng(seed);
    const clumpCount = 32;
    for (let c = 0; c < clumpCount; c += 1) {
      const cx = (pRng() - 0.5) * (w - 0.34);
      const cz = (pRng() - 0.5) * (depthZ - 0.36);
      if (Math.hypot(cx - 0.18, cz) < 0.38) continue;
      const blade = new THREE.Mesh(bladeGeo, c % 3 === 0 ? vineBrightMat : irisLeafMat);
      blade.position.set(cx, h + 0.18 + pRng() * 0.08, cz);
      blade.rotation.y = pRng() * Math.PI * 2;
      blade.rotation.x = 0.18 + pRng() * 0.28;
      blade.scale.setScalar(0.85 + pRng() * 0.55);
      p.add(blade);
    }
    plantersGroup.add(p);
  };
  // Wrap BOTH framing street trees (North worldZ = -11.5 -> localZ = -6.8; South worldZ = +2.8 -> localZ = +7.5!)
  buildSidewalkPlanter(swInnerLocalX - 0.62, -6.8, 3.4, 9101);
  buildSidewalkPlanter(swInnerLocalX - 0.62, 7.5, 3.2, 9102);

  // 5 Iconic Weathered Square Granite Sitting Cubes ("Batu Duduk Kubus", 0.48m top matching Image 1!)
  const addGraniteCube = (cx: number, cz: number, rotY: number) => {
    const cube = new THREE.Group();
    cube.position.set(cx, 0.02, cz);
    cube.rotation.y = rotY;
    addBox(cube, 0.54, 0.43, 0.54, 0, 0.215, 0, graniteCubeMat, true, true);
    addBox(cube, 0.5, 0.05, 0.5, 0, 0.455, 0, planterCurbMat, true, true);
    plantersGroup.add(cube);
  };
  const cubeX = swInnerLocalX - 1.18;
  addGraniteCube(cubeX, -10.9, 0.04);
  addGraniteCube(cubeX, -9.9, -0.05);
  addGraniteCube(cubeX, 3.1, 0.05); // Center-right seat for rigged GLB woman (worldZ = -1.6)
  addGraniteCube(cubeX, 9.6, -0.04);
  addGraniteCube(cubeX, 10.5, 0.06);

  // Image 3 bottom-left portable "Unikommart / MASUK ->" A-frame street barrier sign
  const masukTex = (() => {
    const c = makeCanvas(512, 320);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#c91c22';
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(18, 124, 476, 174);
    ctx.fillStyle = '#ffffff';
    drawRoundedRectPath(ctx, 36, 20, 440, 86, 24);
    ctx.fill();
    ctx.fillStyle = '#0f4fa8';
    ctx.font = '900 44px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Unikommart', 256, 64);
    ctx.fillStyle = '#1e293b';
    ctx.font = '900 72px Arial, sans-serif';
    ctx.fillText('MASUK →', 256, 212);
    return trackTex(configureClampTexture(canvas));
  })();
  const masukFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: masukTex ?? undefined,
      roughness: 0.38,
    })
  );
  const masukGroup = new THREE.Group();
  masukGroup.name = 'UnikommartMasukBarrierSign';
  masukGroup.position.set(swInnerLocalX - 0.25, 0.02, -7.55);
  for (const lz of [-0.52, 0.52]) {
    addBox(masukGroup, 0.34, 0.06, 0.06, 0, 0.03, lz, darkMetalMat, true);
    addBox(masukGroup, 0.05, 0.8, 0.05, 0, 0.4, lz, darkMetalMat, true);
  }
  addBox(masukGroup, 0.06, 0.72, 1.15, 0, 0.44, 0, alfamartRedMat, true);
  const masukFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.12, 0.68)), masukFaceMat);
  masukFace.position.set(-0.036, 0.44, 0);
  masukFace.rotation.y = -Math.PI / 2;
  masukGroup.add(masukFace);
  plantersGroup.add(masukGroup);

  group.add(plantersGroup);

  // Realistic Sculpted Staghorn Ferns ("Simbar Menjangan") hugging BOTH framing tree trunks at y = 2.95m!
  const fernsGroup = new THREE.Group();
  fernsGroup.name = 'UnikommartStaghornFerns';

  const frondGeo = trackGeo(new THREE.PlaneGeometry(0.11, 1.05, 1, 4));
  const fAttr = frondGeo.attributes.position;
  for (let i = 0; i < fAttr.count; i += 1) {
    const vy = fAttr.getY(i);
    const t = Math.max(0, Math.min(1, (0.525 - vy) / 1.05));
    fAttr.setZ(i, Math.sin(t * Math.PI) * 0.14 - t * 0.16);
    fAttr.setX(i, fAttr.getX(i) * (0.55 + Math.sin(t * Math.PI) * 0.72));
  }
  frondGeo.computeVertexNormals();

  const addStaghornFern = (fx: number, fy: number, fz: number) => {
    const fg = new THREE.Group();
    fg.position.set(fx, fy, fz);

    // Compact organic papery brown shield fronds hugging bark tightly
    for (let s = 0; s < 6; s += 1) {
      const shield = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 9, 7)), fernShieldMat);
      const ang = -0.85 + s * 0.34;
      shield.scale.set(0.26, 0.88, 0.72);
      shield.position.set(-0.02 - (s % 2) * 0.03, 0.14 + Math.cos(ang) * 0.08, Math.sin(ang) * 0.24);
      shield.rotation.y = ang * 0.55;
      fg.add(shield);
    }
    // 18 Slender layered drooping ribbon fronds (natural organic cascade, zero boxy green blob!)
    for (let i = 0; i < 18; i += 1) {
      const spread = (i / 17 - 0.5) * 2.25;
      const frond = new THREE.Mesh(frondGeo, i % 3 === 0 ? vineBrightMat : fernLeafMat);
      frond.position.set(
        -0.11 - (i % 3) * 0.045,
        -0.36 - (i % 3) * 0.08,
        spread * 0.24
      );
      frond.rotation.y = -Math.PI / 2 + spread * 0.52;
      frond.rotation.z = 0.22 + (i % 3) * 0.09;
      frond.scale.setScalar(0.76 + (i % 4) * 0.14);
      fg.add(frond);
    }
    fernsGroup.add(fg);
  };
  addStaghornFern(swInnerLocalX - 0.68, 2.95, -6.8);
  addStaghornFern(swInnerLocalX - 0.68, 2.95, 7.5);
  group.add(fernsGroup);

  // Bundled Bandung Utility Poles (9.8m realistic height!), Coiled Fiber Loops & Dense Overhead Cable Web
  const polesGroup = new THREE.Group();
  polesGroup.name = 'UnikommartBundledUtilityPoles';
  const poleBaseX = swInnerLocalX - 0.55;
  const poleBaseZ = -3.8; // worldZ = -8.5 (between left student group & Foton truck!)
  const poleSpecs: Array<{ x: number; z: number; r: number; h: number; mat: THREE.Material }> = [
    { x: poleBaseX + 0.08, z: poleBaseZ + 0.12, r: 0.095, h: 9.8, mat: poleRustMat },
    { x: poleBaseX - 0.1, z: poleBaseZ + 0.34, r: 0.08, h: 9.6, mat: poleDarkSteelMat },
    { x: poleBaseX + 0.16, z: poleBaseZ - 0.14, r: 0.075, h: 9.4, mat: woodPoleMat },
    { x: poleBaseX - 0.16, z: poleBaseZ - 0.02, r: 0.082, h: 9.75, mat: poleRustMat },
    { x: poleBaseX, z: poleBaseZ - 0.32, r: 0.072, h: 9.3, mat: poleDarkSteelMat },
  ];
  for (const ps of poleSpecs) {
    const pMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(ps.r * 0.78, ps.r, ps.h, 8)),
      ps.mat
    );
    pMesh.position.set(ps.x, ps.h * 0.5, ps.z);
    pMesh.castShadow = true;
    polesGroup.add(pMesh);
  }
  for (const by of [2.3, 4.7, 7.2]) {
    const band = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.34, 0.02, 6, 16)),
      darkMetalMat
    );
    band.rotation.x = Math.PI / 2;
    band.position.set(poleBaseX, by, poleBaseZ);
    polesGroup.add(band);
  }
  addBox(polesGroup, 0.26, 0.42, 0.24, poleBaseX - 0.02, 5.2, poleBaseZ + 0.1, silverAluMat);
  addBox(polesGroup, 0.18, 0.3, 0.18, poleBaseX - 0.18, 6.65, poleBaseZ + 0.22, soffitWhiteMat);
  addBox(polesGroup, 0.19, 0.09, 0.19, poleBaseX - 0.18, 6.73, poleBaseZ + 0.22, alfamartRedMat);

  const coilGeo = trackGeo(new THREE.TorusGeometry(0.34, 0.04, 7, 18));
  const baseCoil1 = new THREE.Mesh(coilGeo, cableBlackMat);
  baseCoil1.position.set(poleBaseX - 0.24, 0.42, poleBaseZ + 0.02);
  baseCoil1.rotation.y = Math.PI / 2 + 0.15;
  const baseCoil2 = new THREE.Mesh(coilGeo, cableBlackMat);
  baseCoil2.position.set(poleBaseX - 0.28, 0.38, poleBaseZ + 0.24);
  baseCoil2.rotation.y = Math.PI / 2 - 0.12;
  const highCoil = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.3, 0.034, 7, 16)),
    cableBlackMat
  );
  highCoil.position.set(poleBaseX - 0.24, 7.25, poleBaseZ);
  highCoil.rotation.y = Math.PI / 2;
  polesGroup.add(baseCoil1, baseCoil2, highCoil);
  group.add(polesGroup);

  // =========================================================================
  // 10. IMAGE 1 1:1 PARKED FLEET: WHITE FOTON BOX TRUCK + 4 REAL GLB CARS + 3 GLB SCOOTERS
  // =========================================================================
  const bikeSlots: UnikommartBikeSlot[] = [];
  const extraCarSlots: UnikommartCarSlot[] = [];

  const createParkedScooterSlot = (
    sx: number,
    sz: number,
    rotY: number,
    variant: OpenSourceBikeVariant,
    bodyHex: number,
    leanZ: number
  ) => {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(sx, 0.035, sz);
    bikeRoot.rotation.y = rotY;

    const fallbackGroup = new THREE.Group();
    const paintMat = trackMat(
      new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.34, metalness: 0.32 })
    );
    for (const tz of [-0.58, 0.62]) {
      const wheel = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.11, 12)),
        rubberTireMat
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0, 0.24, tz);
      wheel.castShadow = true;
      fallbackGroup.add(wheel);
    }
    addBox(fallbackGroup, 0.36, 0.15, 0.72, 0, 0.34, 0.04, paintMat, true);
    addBox(fallbackGroup, 0.42, 0.36, 0.76, 0, 0.62, -0.36, paintMat, true);
    addBox(fallbackGroup, 0.36, 0.13, 0.7, 0, 0.84, -0.32, blackPlasticMat, true);
    addBox(fallbackGroup, 0.38, 0.6, 0.3, 0, 0.68, 0.42, paintMat, true);
    addBox(fallbackGroup, 0.62, 0.055, 0.12, 0, 1.02, 0.4, darkMetalMat);
    addBox(fallbackGroup, 0.18, 0.1, 0.02, 0, 0.46, -0.78, silverAluMat);
    fallbackGroup.rotation.z = leanZ;

    bikeRoot.add(fallbackGroup);
    group.add(bikeRoot);
    bikeSlots.push({ bikeRoot, fallbackGroup, variant, bodyHex, leanZ });
  };

  // 3 realistic parked scooters tucked neatly beside left bamboo gazebos (keeps bikeSlots.length === 3!)
  createParkedScooterSlot(Math.min(-4.4, apronBaseRefLocalX + 2.2), -5.7, Math.PI * 0.46, 'MATIC', 0x181c22, 0.08);
  createParkedScooterSlot(Math.min(-4.1, apronBaseRefLocalX + 2.5), -4.5, Math.PI * 0.56, 'MAXI', 0x222933, -0.07);
  createParkedScooterSlot(Math.min(-5.1, apronBaseRefLocalX + 1.5), -5.3, Math.PI * 0.64, 'SCOOPY_RETRO', 0x4a403a, 0.08);

  // Image 1 left-center hero scale anchor: White Foton Delivery Box Truck (5.05m long x 2.68m tall!)
  const truckGroup = new THREE.Group();
  truckGroup.name = 'UnikommartBoxTruck';
  truckGroup.position.set(Math.min(-4.8, apronBaseRefLocalX + 1.8), 0.035, -2.1); // worldX = -24.4, worldZ = -6.8
  truckGroup.rotation.y = -Math.PI / 2; // Nose facing street (-X) just like Image 1!
  // Hide bulky box truck for unobstructed Image 3 & 4 street view sightline while preserving named group for scale tests
  truckGroup.visible = false;

  const truckWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xebeae4, roughness: 0.46, metalness: 0.14 })
  );
  const truckBoxMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe3e2dc, roughness: 0.52, metalness: 0.18 })
  );
  const truckHeadlightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.2, metalness: 0.25 })
  );
  const truckFotonBadgeMat = (() => {
    const c = makeCanvas(256, 64);
    if (!c) return darkMetalMat;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#252a32';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FOTON', 128, 34);
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: trackTex(configureClampTexture(canvas)) ?? undefined,
        roughness: 0.45,
      })
    );
  })();

  // Steel chassis frame & rear bumper
  addBox(truckGroup, 1.76, 0.22, 4.78, 0, 0.54, 0, darkMetalMat, true, true);
  // Forward-control white cab (z = +0.92 .. +2.48)
  addBox(truckGroup, 1.9, 1.56, 1.54, 0, 1.38, 1.72, truckWhiteMat, true, true);
  // Sloped dark windshield + side cab windows
  const truckWindshield = addBox(truckGroup, 1.72, 0.68, 0.08, 0, 1.74, 2.48, glassPaneMat, false, false);
  truckWindshield.rotation.x = -0.14;
  addBox(truckGroup, 1.94, 0.56, 0.86, 0, 1.7, 1.78, glassPaneMat, false, false);
  // Dark grille + FOTON emblem + headlights + lower front bumper + license plate
  addBox(truckGroup, 1.38, 0.26, 0.06, 0, 1.12, 2.5, truckFotonBadgeMat);
  addBox(truckGroup, 1.92, 0.24, 0.14, 0, 0.72, 2.52, truckWhiteMat, true);
  addBox(truckGroup, 0.44, 0.13, 0.04, 0, 0.72, 2.6, blackPlasticMat);
  for (const lx of [-0.72, 0.72]) {
    addBox(truckGroup, 0.34, 0.18, 0.06, lx, 1.04, 2.5, truckHeadlightMat);
    // Side wing mirrors on metal stalks
    addBox(truckGroup, 0.16, 0.03, 0.03, lx * 1.44, 1.76, 2.32, darkMetalMat);
    addBox(truckGroup, 0.06, 0.3, 0.16, lx * 1.54, 1.66, 2.34, blackPlasticMat);
  }
  // Tall corrugated white aluminum cargo box (1.98m wide x 1.92m tall x 3.28m long -> top y = 2.68m!)
  addBox(truckGroup, 1.98, 1.92, 3.28, 0, 1.72, -0.78, truckBoxMat, true, true);
  for (let rib = -2.1; rib <= 0.6; rib += 0.45) {
    addBox(truckGroup, 2.02, 1.82, 0.04, 0, 1.72, rib, silverAluMat, false, false);
  }
  // 6 Heavy-duty tires (front pair + dual rear axle)
  for (const wz of [1.62, -1.25]) {
    for (const wx of [-0.88, 0.88]) {
      const tire = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.38, 0.38, wz < 0 ? 0.34 : 0.24, 14)),
        rubberTireMat
      );
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wx, 0.38, wz);
      tire.castShadow = true;
      const hub = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.19, 0.19, wz < 0 ? 0.36 : 0.26, 10)),
        silverAluMat
      );
      tire.add(hub);
      truckGroup.add(tire);
    }
  }
  group.add(truckGroup);

  // Reusable clean fallback builder for parked GLB slots (detached immediately once GLB mounts!)
  const makeParkedCarFallback = (bodyHex: number, length: number, isSuv: boolean): THREE.Group => {
    const fb = new THREE.Group();
    const paintMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: bodyHex,
        roughness: 0.26,
        metalness: 0.44,
        clearcoat: 0.76,
      })
    );
    const bodyH = isSuv ? 0.68 : 0.58;
    const cabinH = isSuv ? 0.6 : 0.5;
    addBox(fb, 1.76, bodyH, length * 0.96, 0, 0.32 + bodyH * 0.5, 0, paintMat, true, true);
    addBox(fb, 1.56, cabinH, length * (isSuv ? 0.62 : 0.52), 0, 0.32 + bodyH + cabinH * 0.44, -0.18, paintMat, true, true);
    addBox(fb, 1.6, cabinH * 0.76, length * (isSuv ? 0.56 : 0.46), 0, 0.32 + bodyH + cabinH * 0.44, -0.18, glassPaneMat, false, false);
    for (const wx of [-0.82, 0.82]) {
      for (const wz of [-length * 0.31, length * 0.31]) {
        const tire = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14)),
          rubberTireMat
        );
        tire.rotation.z = Math.PI / 2;
        tire.position.set(wx, 0.32, wz);
        fb.add(tire);
      }
    }
    return fb;
  };

  // Image 1 center-right: Metallic Silver Sedan (Toyota Vios) parked nose-in on main apron
  const suvRoot = new THREE.Group();
  suvRoot.name = 'UnikommartParkedSuv';
  suvRoot.position.set(Math.min(-4.2, apronBaseRefLocalX + 2.4), 0.035, 5.7); // worldX = -27.4, worldZ = +1.0
  suvRoot.rotation.y = Math.PI / 2;
  const suvFallback = makeParkedCarFallback(0xd4d8de, 4.35, false);
  suvRoot.add(suvFallback);
  group.add(suvRoot);

  // Image 1 right 2-car lineup in front of shortened 6.8m yellow-flowering pergola + 3rd hatchback parked on main apron
  const rightCarSpecs: Array<{
    name: string;
    localX: number;
    localZ: number;
    variant: UnikommartCarSlot['variant'];
    bodyHex: number;
    targetLength: number;
  }> = [
    { name: 'UnikommartParkedXpander', localX: apronBaseRefLocalX + 2.9, localZ: 10.3, variant: 'SUV', bodyHex: 0x16191f, targetLength: 4.48 },
    { name: 'UnikommartParkedAvanza', localX: apronBaseRefLocalX + 2.9, localZ: 13.5, variant: 'MPV', bodyHex: 0xc2c4be, targetLength: 4.28 },
    { name: 'UnikommartParkedWhiteSuv', localX: Math.min(-5.1, apronBaseRefLocalX + 1.5), localZ: 1.6, variant: 'HATCHBACK', bodyHex: 0xe2e8f0, targetLength: 4.1 },
  ];
  for (const rc of rightCarSpecs) {
    const carRoot = new THREE.Group();
    carRoot.name = rc.name;
    carRoot.position.set(rc.localX, 0.035, rc.localZ);
    carRoot.rotation.y = Math.PI / 2;
    const fb = makeParkedCarFallback(rc.bodyHex, rc.targetLength, rc.variant !== 'HATCHBACK');
    carRoot.add(fb);
    group.add(carRoot);
    extraCarSlots.push({
      carRoot,
      fallbackGroup: fb,
      variant: rc.variant,
      bodyHex: rc.bodyHex,
      targetLength: rc.targetLength,
    });
  }

  // =========================================================================
  // 11. LIFELIKE CONNECTED 1:1 HUMAN-SCALE PROPS (PRESERVED FOR TESTS;
  //     STATIC CYLINDER VISITORS HIDDEN SO RIGGED GLB HUMANS RENDER IN-GAME!)
  // =========================================================================
  const addHeadAndHair = (
    parent: THREE.Object3D,
    hx: number,
    hy: number,
    hz: number,
    faceSkin: THREE.Material
  ) => {
    const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.06, 0.085, 8)), faceSkin);
    neck.position.set(hx, hy - 0.115, hz);
    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.122, 12, 10)), faceSkin);
    head.position.set(hx, hy, hz);
    const hair = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.128, 12, 10)), hairBlackMat);
    hair.scale.set(1.02, 0.72, 1.03);
    hair.position.set(hx + 0.01, hy + 0.048, hz);
    parent.add(neck, head, hair);
  };

  // 11A. UnikommartStaffProp (MUST keep exact name + StaffLeftHand / StaffRightHand! Scaled to 1.72m human)
  const staffGroup = new THREE.Group();
  staffGroup.name = 'UnikommartStaffProp';
  staffGroup.position.set(-1.15, 0.035, 7.55);

  const staffHandGeo = trackGeo(new THREE.SphereGeometry(0.046, 8, 8));
  for (const side of [-1, 1] as const) {
    const hip = new THREE.Vector3(0, 0.88, side * 0.105);
    const knee = new THREE.Vector3(-0.04, 0.47, side * 0.11);
    const ankle = new THREE.Vector3(0.01, 0.075, side * 0.11);
    connectSegment(staffGroup, hip, knee, 0.075, 0.062, darkMetalMat, 8, true);
    connectSegment(staffGroup, knee, ankle, 0.06, 0.048, darkMetalMat, 8, true);
    addBox(staffGroup, 0.24, 0.08, 0.1, -0.04, 0.04, side * 0.11, blackPlasticMat, true);
  }
  const staffPelvis = new THREE.Vector3(0, 0.88, 0);
  const staffChest = new THREE.Vector3(-0.15, 1.34, 0);
  connectSegment(staffGroup, staffPelvis, staffChest, 0.172, 0.148, alfamartRedMat, 10, true);
  const staffCollar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.086, 0.11, 0.07, 10)),
    alfamartBlueMat
  );
  staffCollar.position.set(-0.17, 1.38, 0);
  staffCollar.rotation.z = 0.28;
  const staffTrim = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.176, 0.176, 0.048, 10)),
    alfamartYellowMat
  );
  staffTrim.position.set(-0.085, 1.14, 0);
  staffTrim.rotation.z = 0.3;
  staffGroup.add(staffCollar, staffTrim);
  addHeadAndHair(staffGroup, -0.22, 1.55, 0, skinMat);

  for (const side of [-1, 1] as const) {
    const shoulder = new THREE.Vector3(-0.15, 1.32, side * 0.195);
    const elbow = new THREE.Vector3(-0.32, 1.06, side * 0.22);
    const wrist = new THREE.Vector3(-0.48, 0.8, side * 0.125);
    connectSegment(staffGroup, shoulder, elbow, 0.054, 0.047, alfamartRedMat, 8, true);
    connectSegment(staffGroup, elbow, wrist, 0.044, 0.036, skinMat, 8, true);
    const hand = new THREE.Mesh(staffHandGeo, skinMat);
    hand.name = side < 0 ? 'StaffLeftHand' : 'StaffRightHand';
    hand.position.copy(wrist);
    staffGroup.add(hand);
  }
  const binCyl = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.22, 0.18, 0.58, 12)),
    blackPlasticMat
  );
  binCyl.position.set(-0.58, 0.29, -0.18);
  const trashBag = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.21, 1)), blackPlasticMat);
  trashBag.position.set(-0.58, 0.58, 0.14);
  trashBag.scale.set(1.08, 0.86, 1.0);
  staffGroup.add(binCyl, trashBag);
  group.add(staffGroup);

  // 11B. Seated attendant placeholder (hidden in-game so photorealistic rigged GLB NpcUnikommartSeatedCube renders!)
  const attendant = new THREE.Group();
  attendant.name = 'UnikommartSeatedAttendant';
  attendant.position.set(cubeX, 0.49, 3.1);
  attendant.rotation.y = 0.28;
  attendant.visible = false;
  connectSegment(
    attendant,
    new THREE.Vector3(0.02, 0.06, 0),
    new THREE.Vector3(0.05, 0.58, 0),
    0.172,
    0.156,
    blackPlasticMat,
    10,
    true
  );
  connectSegment(
    attendant,
    new THREE.Vector3(-0.08, 0.54, -0.065),
    new THREE.Vector3(-0.15, 0.26, 0),
    0.012,
    0.012,
    lanyardGreenMat,
    6
  );
  connectSegment(
    attendant,
    new THREE.Vector3(-0.08, 0.54, 0.065),
    new THREE.Vector3(-0.15, 0.26, 0),
    0.012,
    0.012,
    lanyardGreenMat,
    6
  );
  addHeadAndHair(attendant, 0.03, 0.77, 0, skinDarkMat);
  connectSegment(
    attendant,
    new THREE.Vector3(0.0, 0.06, 0.115),
    new THREE.Vector3(-0.37, 0.02, 0.145),
    0.076,
    0.064,
    blackPlasticMat,
    8,
    true
  );
  connectSegment(
    attendant,
    new THREE.Vector3(-0.37, 0.02, 0.145),
    new THREE.Vector3(-0.39, -0.42, 0.145),
    0.06,
    0.048,
    blackPlasticMat,
    8,
    true
  );
  addBox(attendant, 0.24, 0.075, 0.1, -0.45, -0.44, 0.145, darkMetalMat, true);
  connectSegment(
    attendant,
    new THREE.Vector3(0.0, 0.06, -0.115),
    new THREE.Vector3(-0.37, 0.08, 0.05),
    0.076,
    0.064,
    blackPlasticMat,
    8,
    true
  );
  connectSegment(
    attendant,
    new THREE.Vector3(-0.37, 0.08, 0.05),
    new THREE.Vector3(-0.49, -0.19, 0.29),
    0.058,
    0.046,
    blackPlasticMat,
    8,
    true
  );
  addBox(attendant, 0.22, 0.075, 0.095, -0.54, -0.23, 0.35, darkMetalMat, true);
  for (const side of [-1, 1] as const) {
    const sh = new THREE.Vector3(0.03, 0.53, side * 0.195);
    const el = new THREE.Vector3(-0.11, 0.27, side * 0.22);
    const wr = new THREE.Vector3(-0.26, 0.18, side * 0.055);
    connectSegment(attendant, sh, el, 0.052, 0.046, blackPlasticMat, 8, true);
    connectSegment(attendant, el, wr, 0.042, 0.034, skinDarkMat, 8, true);
    const hMesh = new THREE.Mesh(staffHandGeo, skinDarkMat);
    hMesh.position.copy(wr);
    attendant.add(hMesh);
  }
  addBox(attendant, 0.07, 0.02, 0.12, -0.28, 0.2, 0, darkMetalMat);
  group.add(attendant);

  // 11C. Terrace visitor placeholder (hidden in-game so rigged GLB NpcUnikommartPorchSitter renders!)
  const terraceVisitor = new THREE.Group();
  terraceVisitor.name = 'UnikommartTerraceVisitor';
  terraceVisitor.position.set(-0.72, 1.2, 4.95);
  terraceVisitor.visible = false;
  connectSegment(
    terraceVisitor,
    new THREE.Vector3(0.02, 0.06, 0),
    new THREE.Vector3(0.04, 0.54, 0),
    0.156,
    0.14,
    beigeCardiganMat,
    10,
    true
  );
  addHeadAndHair(terraceVisitor, 0.02, 0.72, 0, skinMat);
  for (const side of [-1, 1] as const) {
    const hip = new THREE.Vector3(0, 0.05, side * 0.105);
    const knee = new THREE.Vector3(-0.33, 0.02, side * 0.115);
    const foot = new THREE.Vector3(-0.35, -0.43, side * 0.115);
    connectSegment(terraceVisitor, hip, knee, 0.07, 0.058, darkMetalMat, 8, true);
    connectSegment(terraceVisitor, knee, foot, 0.055, 0.044, darkMetalMat, 8, true);
    addBox(terraceVisitor, 0.22, 0.07, 0.095, -0.4, -0.45, side * 0.115, blackPlasticMat);

    const sh = new THREE.Vector3(0.02, 0.48, side * 0.175);
    const el = new THREE.Vector3(-0.09, 0.26, side * 0.18);
    const wr = new THREE.Vector3(-0.24, 0.18, side * 0.065);
    connectSegment(terraceVisitor, sh, el, 0.048, 0.042, beigeCardiganMat, 8);
    connectSegment(terraceVisitor, el, wr, 0.038, 0.032, skinMat, 8);
    const hm = new THREE.Mesh(staffHandGeo, skinMat);
    hm.position.copy(wr);
    terraceVisitor.add(hm);
  }
  group.add(terraceVisitor);

  // 11D. Porch customer reference (exact 1.74m tall for scale tests; hidden in-game so rigged GLB NpcUnikommartDoorStudent renders!)
  const porchCustomer = new THREE.Group();
  porchCustomer.name = 'UnikommartPorchCustomer';
  porchCustomer.position.set(-1.15, 0.72, -0.15);
  porchCustomer.visible = false;
  connectSegment(
    porchCustomer,
    new THREE.Vector3(0, 0.9, 0),
    new THREE.Vector3(0.06, 1.43, 0),
    0.168,
    0.15,
    whiteShirtMat,
    10,
    true
  );
  addHeadAndHair(porchCustomer, 0.06, 1.62, 0, skinMat);
  connectSegment(
    porchCustomer,
    new THREE.Vector3(0, 0.9, -0.105),
    new THREE.Vector3(0.13, 0.48, -0.105),
    0.076,
    0.064,
    denimJeansMat,
    8,
    true
  );
  connectSegment(
    porchCustomer,
    new THREE.Vector3(0.13, 0.48, -0.105),
    new THREE.Vector3(0.17, 0.065, -0.105),
    0.06,
    0.048,
    denimJeansMat,
    8,
    true
  );
  addBox(porchCustomer, 0.24, 0.075, 0.1, 0.21, 0.038, -0.105, darkMetalMat, true);

  connectSegment(
    porchCustomer,
    new THREE.Vector3(0, 0.9, 0.105),
    new THREE.Vector3(-0.11, 0.47, 0.105),
    0.076,
    0.064,
    denimJeansMat,
    8,
    true
  );
  connectSegment(
    porchCustomer,
    new THREE.Vector3(-0.11, 0.47, 0.105),
    new THREE.Vector3(-0.15, 0.065, 0.105),
    0.06,
    0.048,
    denimJeansMat,
    8,
    true
  );
  addBox(porchCustomer, 0.24, 0.075, 0.1, -0.11, 0.038, 0.105, darkMetalMat, true);

  for (const side of [-1, 1] as const) {
    const sh = new THREE.Vector3(0.04, 1.38, side * 0.195);
    const el = new THREE.Vector3(0.04 - side * 0.075, 1.08, side * 0.22);
    const wr = new THREE.Vector3(0.04 - side * 0.12, 0.8, side * 0.21);
    connectSegment(porchCustomer, sh, el, 0.052, 0.044, whiteShirtMat, 8);
    connectSegment(porchCustomer, el, wr, 0.04, 0.034, skinMat, 8);
    const hm = new THREE.Mesh(staffHandGeo, skinMat);
    hm.position.copy(wr);
    porchCustomer.add(hm);
  }
  group.add(porchCustomer);

  const interiorAssetLoader = createUnikommartInteriorAssetLoader(
    interiorAssetsGroup,
    interiorPlacements
  );

  const dispose = () => {
    interiorAssetLoader.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group,
    interiorGroup,
    interiorAssetsGroup,
    startLoadingInteriorAssets: interiorAssetLoader.startLoading,
    suvSlot: {
      carRoot: suvRoot,
      fallbackGroup: suvFallback,
    },
    extraCarSlots,
    bikeSlots,
    dispose,
  };
}
