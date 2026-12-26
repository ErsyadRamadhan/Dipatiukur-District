import * as THREE from 'three';
import type { BandungDummyBuilding, BandungDummyBuildingKind } from './BandungRoadNetwork';
import type { SidewalkFinish } from './dipatiUkurSidewalkProfile';

export interface PbrTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function makeCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined' || /jsdom/i.test(navigator.userAgent || '')) return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  wrapS: THREE.Wrapping = THREE.RepeatWrapping,
  wrapT: THREE.Wrapping = THREE.RepeatWrapping,
  anisotropy = 8
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds MeshStandardMaterial options without passing `undefined` map/bumpMap keys
 * (prevents Three.js console warnings in headless/jsdom environments).
 */
export function createPbrMaterialParams(
  base: THREE.MeshStandardMaterialParameters,
  pair: PbrTexturePair | null,
  bumpScale = 0.05
): THREE.MeshStandardMaterialParameters {
  if (!pair) return base;
  return {
    ...base,
    map: pair.map,
    bumpMap: pair.bumpMap,
    bumpScale,
    ...(pair.roughnessMap ? { roughnessMap: pair.roughnessMap } : {}),
  };
}

// ============================================================================
// 1. ROAD ASPHALT & JUNCTION APRONS (1:1 HARMONY WITH DagoToUnikomStreetBuilder)
// ============================================================================

export const BANDUNG_ASPHALT_REPEAT_M = 48;

export function createBandungRoadAsphaltTextures(lengthRepeats = 1): PbrTexturePair | null {
  const width = 512;
  const height = 1024;
  const diff = makeCanvas(width, height);
  const bump = makeCanvas(512, 512);
  if (!diff || !bump) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(4011);

  ctx.fillStyle = '#63645f';
  ctx.fillRect(0, 0, width, height);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, 512, 512);

  // Longitudinal tire-wear polish tracks along both lanes
  const tireCols = [92, 174, 338, 420];
  for (const cx of tireCols) {
    const grad = ctx.createLinearGradient(cx - 38, 0, cx + 38, 0);
    grad.addColorStop(0, 'rgba(42, 44, 46, 0)');
    grad.addColorStop(0.5, 'rgba(42, 44, 46, 0.19)');
    grad.addColorStop(1, 'rgba(42, 44, 46, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 38, 0, 76, height);
  }

  // Sunlit dusty Bandung curbside gutters
  for (const edgeX of [0, 470]) {
    const g = ctx.createLinearGradient(edgeX, 0, edgeX + 42, 0);
    if (edgeX === 0) {
      g.addColorStop(0, 'rgba(148, 144, 134, 0.34)');
      g.addColorStop(1, 'rgba(148, 144, 134, 0)');
    } else {
      g.addColorStop(0, 'rgba(148, 144, 134, 0)');
      g.addColorStop(1, 'rgba(148, 144, 134, 0.34)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(edgeX, 0, 42, height);
  }

  // Roadside dirt gathers unevenly along the gutter and around drainage points.
  for (let i = 0; i < 18; i += 1) {
    const x = i % 2 === 0 ? 8 + rng() * 28 : width - 8 - rng() * 28;
    const y = rng() * height;
    const radius = 12 + rng() * 24;
    for (const offset of [-height, 0, height]) {
      const centerY = y + offset;
      const dust = ctx.createRadialGradient(x, centerY, 0, x, centerY, radius);
      dust.addColorStop(0, 'rgba(141, 123, 96, 0.30)');
      dust.addColorStop(1, 'rgba(141, 123, 96, 0)');
      ctx.fillStyle = dust;
      ctx.fillRect(x - radius, centerY - radius, radius * 2, radius * 2);
    }
  }

  // Small irregular repairs and a longer cut left by resurfacing part of a lane.
  for (const [cx, cy, halfWidth, halfLength] of [[111, 235, 42, 40], [363, 450, 66, 75], [210, 770, 21, 123]]) {
    ctx.beginPath();
    ctx.moveTo(cx - halfWidth, cy - halfLength * 0.86);
    ctx.lineTo(cx + halfWidth * 0.67, cy - halfLength);
    ctx.lineTo(cx + halfWidth, cy - halfLength * 0.48);
    ctx.lineTo(cx + halfWidth * 0.88, cy + halfLength * 0.79);
    ctx.lineTo(cx + halfWidth * 0.25, cy + halfLength);
    ctx.lineTo(cx - halfWidth * 0.79, cy + halfLength * 0.9);
    ctx.closePath();
    ctx.fillStyle = 'rgba(49, 49, 46, 0.29)';
    ctx.strokeStyle = 'rgba(38, 37, 35, 0.31)';
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
  }

  // The bump tiles repeat at a finer scale than the visible road repairs.
  for (let i = 0; i < 34000; i += 1) {
    const x = Math.floor(rng() * width);
    const y = Math.floor(rng() * height);
    const v = 72 + Math.floor(rng() * 56);
    const warm = rng() > 0.65 ? 5 : 0;
    ctx.fillStyle = `rgb(${v + warm}, ${v + Math.round(warm * 0.7)}, ${v - 2})`;
    ctx.fillRect(x, y, rng() > 0.8 ? 2 : 1, 1);

    if (y < 512) {
      const bv = 72 + Math.floor(rng() * 98);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, 2, 2);
    }
  }

  // Subtle hairline tar cracks
  ctx.strokeStyle = 'rgba(42, 44, 44, 0.38)';
  ctx.lineWidth = 1.2;
  for (let c = 0; c < 4; c += 1) {
    let cx = rng() * 440 + 36;
    let cy = rng() * (height - 120) + 60;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 8; s += 1) {
      cx += (rng() - 0.5) * 28;
      cy += (rng() - 0.5) * 28;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  const map = finalizeTexture(diff.canvas, true);
  const bumpMap = finalizeTexture(bump.canvas, false, THREE.RepeatWrapping, THREE.RepeatWrapping, 4);
  map.repeat.y = lengthRepeats;
  bumpMap.repeat.y = lengthRepeats * 3;
  return { map, bumpMap };
}

/**
 * Seamless isotropic Bandung hotmix asphalt for intersection apron discs (planar XZ UVs).
 * Same `#63645f` tone & aggregate grain without directional lane gutters.
 */
export function createBandungJunctionAsphaltTextures(): PbrTexturePair | null {
  const diff = makeCanvas(512, 512);
  const bump = makeCanvas(512, 512);
  if (!diff || !bump) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(4099);

  ctx.fillStyle = '#63645f';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, 512, 512);

  // Subtle isotropic traffic polish & aggregate patches
  for (let p = 0; p < 10; p += 1) {
    const px = rng() * 512;
    const py = rng() * 512;
    const pr = 36 + rng() * 72;
    const g = ctx.createRadialGradient(px, py, 4, px, py, pr);
    const dark = rng() > 0.45;
    g.addColorStop(0, dark ? 'rgba(56, 58, 56, 0.22)' : 'rgba(116, 114, 108, 0.16)');
    g.addColorStop(1, 'rgba(99, 100, 95, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }

  for (let i = 0; i < 14000; i += 1) {
    const x = Math.floor(rng() * 512);
    const y = Math.floor(rng() * 512);
    const v = 72 + Math.floor(rng() * 56);
    const warm = rng() > 0.65 ? 5 : 0;
    ctx.fillStyle = `rgb(${v + warm}, ${v + Math.round(warm * 0.7)}, ${v - 2})`;
    ctx.fillRect(x, y, rng() > 0.8 ? 2 : 1, 1);

    const bv = 74 + Math.floor(rng() * 94);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  return {
    map: finalizeTexture(diff.canvas, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 8),
    bumpMap: finalizeTexture(bump.canvas, false, THREE.RepeatWrapping, THREE.RepeatWrapping, 4),
  };
}

/**
 * Weathered thermoplastic road-marking paint (yellow double lines, white dashes & zebra).
 */
export function createBandungRoadPaintTexture(
  baseHex: string,
  seed: number
): THREE.CanvasTexture | null {
  const c = makeCanvas(128, 128);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle asphalt aggregate bleed & tire scuffing so markings feel painted onto asphalt
  for (let i = 0; i < 950; i += 1) {
    const x = Math.floor(rng() * 128);
    const y = Math.floor(rng() * 128);
    ctx.fillStyle = rng() > 0.72 ? 'rgba(72, 74, 70, 0.34)' : 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x, y, rng() > 0.8 ? 2 : 1, 1);
  }
  for (let s = 0; s < 5; s += 1) {
    const y = rng() * 128;
    ctx.fillStyle = 'rgba(54, 56, 54, 0.16)';
    ctx.fillRect(0, y, 128, 2 + rng() * 4);
  }

  return finalizeTexture(canvas, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 4);
}

// ============================================================================
// 2. SIDEWALK PAVING TILES + BANDUNG BLACK-AND-WHITE KANSTIN CURB
// ============================================================================

export const BANDUNG_SIDEWALK_ATLAS_CELLS = {
  TILES: [0, 0],
  SLABS: [1, 0],
  PAVERS: [0, 1],
  PATTERNED_TILES: [1, 1],
} as const satisfies Record<SidewalkFinish, readonly [number, number]>;

const SIDEWALK_ATLAS_SIZE = 1024;
const SIDEWALK_TILE_GUTTER = 8;
export const BANDUNG_SIDEWALK_ATLAS_INSET = SIDEWALK_TILE_GUTTER / SIDEWALK_ATLAS_SIZE;

function drawBandungSidewalkFinish(finish: SidewalkFinish) {
  const diff = makeCanvas(512, 512);
  const bump = makeCanvas(512, 512);
  if (!diff || !bump) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(5521);
  const isPaver = finish === 'PAVERS';
  const isSlab = finish === 'SLABS';
  const isPatterned = finish === 'PATTERNED_TILES';
  const rows = isPaver ? 16 : 8;
  const columns = isPaver ? 16 : isSlab ? 3 : 8;
  const stepX = 512 / columns;
  const stepY = 512 / rows;
  const gap = isSlab ? 1.4 : isPaver ? 0.8 : 1.7;

  ctx.fillStyle = isPaver ? '#66645e' : '#777771';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#696969';
  bctx.fillRect(0, 0, 512, 512);

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const stagger = isPaver && row % 2 === 1 ? stepX * 0.5 : 0;
      const x = column * stepX + stagger;
      const y = row * stepY;
      const shade = (isPaver ? 132 : 156) + Math.floor(rng() * (isSlab ? 15 : 26));
      const redTile = isPatterned && ((row + column) % 4 < 2);
      const paint = redTile ? [shade - 11, shade - 47, shade - 55] : [shade + 1, shade, shade - 5];
      const bumpValue = 149 + Math.round(rng() * 25);
      const moss = rng() > (isSlab ? 0.63 : 0.84) ? 0.06 + rng() * 0.14 : 0;

      // Wrap the offset row so whole pavers continue through the texture seam.
      const positions = x + stepX > 512 ? [x, x - 512] : [x];
      for (const left of positions) {
        ctx.fillStyle = `rgb(${paint[0]}, ${paint[1]}, ${paint[2]})`;
        ctx.fillRect(left + gap, y + gap, stepX - 2 * gap, stepY - 2 * gap);
        bctx.fillStyle = `rgb(${bumpValue}, ${bumpValue}, ${bumpValue})`;
        bctx.fillRect(left + gap, y + gap, stepX - 2 * gap, stepY - 2 * gap);

        if (moss > 0) {
          const grime = ctx.createLinearGradient(left, y, left + stepX, y + stepY);
          grime.addColorStop(0, `rgba(62, 70, 45, ${moss})`);
          grime.addColorStop(1, 'rgba(62, 70, 45, 0)');
          ctx.fillStyle = grime;
          ctx.fillRect(left + gap, y + gap, stepX - 2 * gap, stepY - 2 * gap);
        }
      }
    }
  }

  for (let i = 0; i < 5400; i += 1) {
    const x = Math.floor(rng() * 512);
    const y = Math.floor(rng() * 512);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(248, 241, 228, 0.10)' : 'rgba(39, 36, 32, 0.13)';
    ctx.fillRect(x, y, 2, 2);
  }

  return { color: diff.canvas, bump: bump.canvas };
}

export function createBandungSidewalkPavingTextures(): PbrTexturePair | null {
  const diff = makeCanvas(SIDEWALK_ATLAS_SIZE, SIDEWALK_ATLAS_SIZE);
  const bump = makeCanvas(SIDEWALK_ATLAS_SIZE, SIDEWALK_ATLAS_SIZE);
  if (!diff || !bump) return null;

  const cellSize = SIDEWALK_ATLAS_SIZE / 2;
  const artSize = cellSize - 2 * SIDEWALK_TILE_GUTTER;
  const drawCell = (ctx: CanvasRenderingContext2D, source: HTMLCanvasElement, x: number, y: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cellSize, cellSize);
    ctx.clip();
    // Extend each repeating surface into the gutter for filtering at the UV edges.
    for (let row = -1; row <= 1; row += 1) {
      for (let column = -1; column <= 1; column += 1) {
        ctx.drawImage(source, x + SIDEWALK_TILE_GUTTER + column * artSize,
          y + SIDEWALK_TILE_GUTTER + row * artSize, artSize, artSize);
      }
    }
    ctx.restore();
  };

  for (const finish of Object.keys(BANDUNG_SIDEWALK_ATLAS_CELLS) as SidewalkFinish[]) {
    const art = drawBandungSidewalkFinish(finish);
    if (!art) return null;
    const [column, row] = BANDUNG_SIDEWALK_ATLAS_CELLS[finish];
    drawCell(diff.ctx, art.color, column * cellSize, (1 - row) * cellSize);
    drawCell(bump.ctx, art.bump, column * cellSize, (1 - row) * cellSize);
  }

  return {
    map: finalizeTexture(diff.canvas, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
    bumpMap: finalizeTexture(bump.canvas, false, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping, 4),
  };
}

/**
 * Authentic Bandung black-and-white painted kanstin curb diffuse + bump map.
 */
export function createBandungKanstinCurbTextures(): PbrTexturePair | null {
  const diff = makeCanvas(512, 64);
  const bump = makeCanvas(512, 64);
  if (!diff || !bump) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(6123);

  ctx.fillStyle = '#dde1e6';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1c2026';
  ctx.fillRect(256, 0, 256, 64);

  bctx.fillStyle = '#b4b4b4';
  bctx.fillRect(0, 0, 512, 64);
  // Precast concrete kanstin block seams every 128px
  bctx.fillStyle = '#404040';
  for (const sx of [0, 128, 256, 384]) {
    bctx.fillRect(sx, 0, 4, 64);
    ctx.fillStyle = 'rgba(20, 22, 26, 0.35)';
    ctx.fillRect(sx, 0, 3, 64);
  }

  // Road splash & scuffing along lower curb edge (canvas y = 32..64 -> bottom v = 0)
  const dirt = ctx.createLinearGradient(0, 30, 0, 64);
  dirt.addColorStop(0, 'rgba(66, 62, 54, 0)');
  dirt.addColorStop(1, 'rgba(54, 50, 42, 0.55)');
  ctx.fillStyle = dirt;
  ctx.fillRect(0, 30, 512, 34);

  for (let i = 0; i < 900; i += 1) {
    const x = Math.floor(rng() * 512);
    const y = Math.floor(rng() * 64);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(40,40,40,0.12)' : 'rgba(220,220,220,0.08)';
    ctx.fillRect(x, y, 3, 2);
    const bv = 140 + Math.floor(rng() * 60);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  return {
    map: finalizeTexture(diff.canvas, true, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, 8),
    bumpMap: finalizeTexture(bump.canvas, false, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, 4),
  };
}

// ============================================================================
// 3. BANDUNG URBAN PARCEL BASE GROUND (CONCRETE YARDS + TROPICAL GRASS VERGES)
// ============================================================================

export function createBandungUrbanGroundTextures(): PbrTexturePair | null {
  const diff = makeCanvas(512, 512);
  const bump = makeCanvas(512, 512);
  if (!diff || !bump) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(8842);

  // Base warm Bandung urban courtyard concrete/gravel
  ctx.fillStyle = '#8b8a81';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#848484';
  bctx.fillRect(0, 0, 512, 512);

  // Organic grass/soil/moss mottling across lots
  for (let p = 0; p < 48; p += 1) {
    const px = rng() * 512;
    const py = rng() * 512;
    const r = 18 + rng() * 44;
    const g = ctx.createRadialGradient(px, py, 2, px, py, r);
    const isGrass = rng() > 0.45;
    g.addColorStop(0, isGrass ? 'rgba(84, 102, 66, 0.34)' : 'rgba(142, 136, 124, 0.28)');
    g.addColorStop(1, 'rgba(120, 120, 110, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
  }

  // Subtle paving expansion lines on concrete yards
  ctx.strokeStyle = 'rgba(66, 68, 62, 0.085)';
  ctx.lineWidth = 1.5;
  for (let i = 32; i < 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Fine mineral/grass grain + bump
  for (let i = 0; i < 12000; i += 1) {
    const x = Math.floor(rng() * 512);
    const y = Math.floor(rng() * 512);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,252,242,0.08)' : 'rgba(34,38,30,0.12)';
    ctx.fillRect(x, y, 2, 2);
    const bv = 90 + Math.floor(rng() * 88);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  return {
    map: finalizeTexture(diff.canvas, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 8),
    bumpMap: finalizeTexture(bump.canvas, false, THREE.RepeatWrapping, THREE.RepeatWrapping, 4),
  };
}

// ============================================================================
// 4. ARCHETYPE BUILDING FACADES (512x512 TWO-BAND GROUND/UPPER ATLAS + BUMP)
// Canvas y = 0..255  -> Three.js v = 0.50..1.00 (UPPER FLOOR, 2 bays wide)
// Canvas y = 256..511 -> Three.js v = 0.00..0.50 (GROUND FLOOR, 2 bays wide)
// ============================================================================

function drawPlasterWeathering(
  ctx: CanvasRenderingContext2D,
  bctx: CanvasRenderingContext2D,
  rng: () => number,
  x0: number,
  y0: number,
  w: number,
  h: number
): void {
  // Subtle tropical Bandung rain drip streaks under ledges
  for (let s = 0; s < 16; s += 1) {
    const sx = x0 + rng() * w;
    const sh = 26 + rng() * (h * 0.55);
    const g = ctx.createLinearGradient(sx, y0, sx, y0 + sh);
    g.addColorStop(0, 'rgba(42, 46, 38, 0.16)');
    g.addColorStop(1, 'rgba(42, 46, 38, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, y0, 3 + rng() * 9, sh);
  }
  for (let i = 0; i < 2200; i += 1) {
    const px = x0 + Math.floor(rng() * w);
    const py = y0 + Math.floor(rng() * h);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(25,28,32,0.055)';
    ctx.fillRect(px, py, 2, 2);
    const bv = 136 + Math.floor(rng() * 34);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(px, py, 2, 2);
  }
}

function drawGlazedWindow(
  ctx: CanvasRenderingContext2D,
  bctx: CanvasRenderingContext2D,
  rctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  frameHex: string,
  glassTop: string,
  glassBot: string,
  panesX: number,
  panesY = 1
): void {
  // Outer recessed shadow + frame
  ctx.fillStyle = 'rgba(20, 24, 30, 0.42)';
  ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  bctx.fillStyle = '#363636';
  bctx.fillRect(x - 2, y - 2, w + 4, h + 4);

  ctx.fillStyle = frameHex;
  ctx.fillRect(x, y, w, h);
  // Semi-gloss painted aluminum / timber window frame
  rctx.fillStyle = '#686868';
  rctx.fillRect(x, y, w, h);

  // Reflective interior-to-sky glass gradient
  const pad = 5;
  const gx = x + pad;
  const gy = y + pad;
  const gw = w - pad * 2;
  const gh = h - pad * 2;
  const grad = ctx.createLinearGradient(gx, gy, gx, gy + gh);
  grad.addColorStop(0, glassTop);
  grad.addColorStop(0.58, glassBot);
  grad.addColorStop(1, '#1e293b');
  ctx.fillStyle = grad;
  ctx.fillRect(gx, gy, gw, gh);
  bctx.fillStyle = '#222222';
  bctx.fillRect(gx, gy, gw, gh);
  // Glossy glass pane (~0.14 roughness) so outdoorEnvMap sky reflections pop cleanly against matte walls
  rctx.fillStyle = '#242424';
  rctx.fillRect(gx, gy, gw, gh);

  // Diagonal soft sky reflection sheen
  ctx.fillStyle = 'rgba(226, 240, 255, 0.16)';
  ctx.beginPath();
  ctx.moveTo(gx, gy);
  ctx.lineTo(gx + gw * 0.55, gy);
  ctx.lineTo(gx + gw * 0.22, gy + gh);
  ctx.lineTo(gx, gy + gh);
  ctx.closePath();
  ctx.fill();

  // Subtle horizontal interior blind / curtain hints
  ctx.fillStyle = 'rgba(241, 245, 249, 0.11)';
  ctx.fillRect(gx, gy, gw, gh * 0.26);

  // Mullions
  ctx.fillStyle = frameHex;
  bctx.fillStyle = '#929292';
  rctx.fillStyle = '#686868';
  for (let i = 1; i < panesX; i += 1) {
    const mx = gx + (gw * i) / panesX - 2;
    ctx.fillRect(mx, gy, 4, gh);
    bctx.fillRect(mx, gy, 4, gh);
    rctx.fillRect(mx, gy, 4, gh);
  }
  for (let j = 1; j < panesY; j += 1) {
    const my = gy + (gh * j) / panesY - 2;
    ctx.fillRect(gx, my, gw, 4);
    bctx.fillRect(gx, my, gw, 4);
    rctx.fillRect(gx, my, gw, 4);
  }

  // Concrete sill ledge below window
  ctx.fillStyle = '#d4d0c8';
  ctx.fillRect(x - 4, y + h, w + 8, 6);
  ctx.fillStyle = 'rgba(24, 28, 32, 0.28)';
  ctx.fillRect(x - 4, y + h + 6, w + 8, 4);
  bctx.fillStyle = '#dedede';
  bctx.fillRect(x - 4, y + h, w + 8, 6);
  rctx.fillStyle = '#e8e8e8';
  rctx.fillRect(x - 4, y + h, w + 8, 6);
}

function drawAcOutdoorUnit(
  ctx: CanvasRenderingContext2D,
  bctx: CanvasRenderingContext2D,
  x: number,
  y: number
): void {
  ctx.fillStyle = '#d6d8dc';
  ctx.fillRect(x, y, 32, 22);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, 32, 22);
  // Fan grille circle
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(x + 11, y + 11, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.fillRect(x + 22, y + 5, 7, 12);
  bctx.fillStyle = '#e0e0e0';
  bctx.fillRect(x, y, 32, 22);
}

/**
 * Generates a cohesive 512x512 diffuse + bump architectural facade atlas for each Bandung archetype.
 * Two non-bleeding horizontal bands:
 *   - Top half (canvas y 0..255 -> UV v 0.50..1.00): Upper floor (2 architectural bays)
 *   - Bottom half (canvas y 256..511 -> UV v 0.00..0.50): Ground floor (2 architectural bays)
 */
export function createBandungBuildingFacadeTextures(
  kind: BandungDummyBuildingKind
): PbrTexturePair | null {
  const diff = makeCanvas(512, 512);
  const bump = makeCanvas(512, 512);
  const rough = makeCanvas(512, 512);
  if (!diff || !bump || !rough) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const { ctx: rctx } = rough;
  const seedMap: Record<BandungDummyBuildingKind, number> = {
    RUKO: 1011,
    HOUSE: 2022,
    OFFICE: 3033,
    CAMPUS: 4044,
    HOSPITAL: 5055,
  };
  const rng = createRng(seedMap[kind]);

  // Neutral bright base so per-building vertex color tinting harmonizes naturally
  const baseWall =
    kind === 'HOSPITAL'
      ? '#f1f4f7'
      : kind === 'OFFICE'
        ? '#dde3e9'
        : kind === 'CAMPUS'
          ? '#eee9df'
          : '#e7e2d9';
  ctx.fillStyle = baseWall;
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#9a9a9a';
  bctx.fillRect(0, 0, 512, 512);
  // Matte plaster / concrete base roughness (~0.91); glass & metal regions override below
  rctx.fillStyle = '#e8e8e8';
  rctx.fillRect(0, 0, 512, 512);

  drawPlasterWeathering(ctx, bctx, rng, 0, 0, 512, 512);

  // Structural corner & center concrete pilasters (2 bays: x = 0..256 and 256..512)
  const drawPilasters = (y0: number, h: number, col = '#cfcac1', w = 16) => {
    for (const px of [0, 256 - w * 0.5, 512 - w]) {
      ctx.fillStyle = col;
      ctx.fillRect(px, y0, w, h);
      ctx.fillStyle = 'rgba(30, 34, 40, 0.14)';
      ctx.fillRect(px + w - 2, y0, 2, h);
      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(px, y0, w, h);
    }
  };

  if (kind === 'RUKO') {
    // ---- UPPER FLOOR (y = 0..255) ----
    drawPilasters(0, 256, '#d6d1c7', 18);
    // Floor cornice & horizontal concrete slab band
    ctx.fillStyle = '#c4beb3';
    ctx.fillRect(0, 0, 512, 18);
    ctx.fillRect(0, 232, 512, 24);
    ctx.fillStyle = 'rgba(28, 32, 38, 0.24)';
    ctx.fillRect(0, 18, 512, 6);
    bctx.fillStyle = '#dcdcdc';
    bctx.fillRect(0, 0, 512, 18);
    bctx.fillRect(0, 232, 512, 24);

    for (let bay = 0; bay < 2; bay += 1) {
      const bx = bay * 256;
      // Aluminum sliding windows with balcony rail
      drawGlazedWindow(ctx, bctx, rctx, bx + 34, 48, 188, 114, '#334155', '#64839e', '#354b60', 3, 2);
      // Balcony parapet railing bar
      ctx.fillStyle = '#475569';
      ctx.fillRect(bx + 28, 174, 200, 6);
      for (let r = 0; r < 11; r += 1) {
        ctx.fillRect(bx + 36 + r * 18, 180, 4, 48);
      }
      ctx.fillStyle = '#cbc5ba';
      ctx.fillRect(bx + 24, 214, 208, 18);
      bctx.fillStyle = '#d2d2d2';
      bctx.fillRect(bx + 24, 214, 208, 18);
      if (bay === 1) drawAcOutdoorUnit(ctx, bctx, bx + 196, 178);
    }

    // ---- GROUND FLOOR (y = 256..511): Bandung Ruko Folding Gate + Shopfront ----
    drawPilasters(256, 256, '#c8c3b9', 18);
    // Storefront fascia signboard strip & shaded canopy underside
    ctx.fillStyle = '#2d4663';
    ctx.fillRect(16, 260, 480, 42);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(28, 272, 110, 10);
    ctx.fillRect(284, 272, 130, 10);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(28, 287, 74, 6);
    ctx.fillRect(284, 287, 88, 6);
    ctx.fillStyle = 'rgba(18, 22, 28, 0.36)';
    ctx.fillRect(0, 302, 512, 10);
    bctx.fillStyle = '#d6d6d6';
    bctx.fillRect(16, 260, 480, 42);

    // Bay 0: Indonesian corrugated rolling-door / folding-gate shutter (semi-gloss painted steel)
    ctx.fillStyle = '#6c7a89';
    ctx.fillRect(24, 314, 216, 184);
    rctx.fillStyle = '#888888';
    rctx.fillRect(24, 314, 216, 184);
    for (let sy = 318; sy < 496; sy += 10) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(24, sy, 216, 3);
      ctx.fillStyle = 'rgba(15, 20, 26, 0.25)';
      ctx.fillRect(24, sy + 6, 216, 4);
      bctx.fillStyle = '#c4c4c4';
      bctx.fillRect(24, sy, 216, 4);
      bctx.fillStyle = '#4c4c4c';
      bctx.fillRect(24, sy + 6, 216, 4);
    }
    ctx.fillStyle = 'rgba(18, 22, 28, 0.35)';
    ctx.fillRect(130, 314, 4, 184);

    // Bay 1: Glass shopfront with aluminum door & warm interior glow
    drawGlazedWindow(ctx, bctx, rctx, 274, 320, 214, 174, '#334155', '#4b657d', '#2b3e50', 3, 1);
    ctx.fillStyle = 'rgba(253, 224, 155, 0.18)';
    ctx.fillRect(282, 355, 198, 128);
    // Ground sidewalk step plinth
    ctx.fillStyle = '#64686e';
    ctx.fillRect(0, 494, 512, 18);
    bctx.fillStyle = '#c0c0c0';
    bctx.fillRect(0, 494, 512, 18);
  } else if (kind === 'HOUSE') {
    // ---- UPPER FLOOR (y = 0..255): Bandung Residential Plaster + Timber Casements ----
    drawPilasters(0, 256, '#ded8cd', 14);
    ctx.fillStyle = '#c9c1b4';
    ctx.fillRect(0, 0, 512, 14);
    ctx.fillRect(0, 238, 512, 18);
    bctx.fillStyle = '#d4d4d4';
    bctx.fillRect(0, 0, 512, 14);
    bctx.fillRect(0, 238, 512, 18);

    for (let bay = 0; bay < 2; bay += 1) {
      const bx = bay * 256;
      // Warm teak-framed casement windows with terracotta overhang trim
      ctx.fillStyle = '#7c4a38';
      ctx.fillRect(bx + 36, 44, 184, 12);
      ctx.fillStyle = 'rgba(20, 16, 12, 0.25)';
      ctx.fillRect(bx + 36, 56, 184, 6);
      drawGlazedWindow(ctx, bctx, rctx, bx + 44, 64, 168, 120, '#5c3d2e', '#6b859c', '#3b4e61', 2, 2);
    }

    // ---- GROUND FLOOR (y = 256..511): Batu Alam Wainscot + Teak Door + Roster Vents ----
    drawPilasters(256, 256, '#dbd4c8', 14);
    // Natural Bandung andesite stone (batu alam) wainscot plinth along lower wall
    ctx.fillStyle = '#5e5c57';
    ctx.fillRect(0, 430, 512, 82);
    for (let ry = 432; ry < 512; ry += 16) {
      const offset = ((ry / 16) % 2) * 20;
      for (let rx = -20; rx < 512; rx += 40) {
        const tone = 80 + Math.floor(rng() * 34);
        ctx.fillStyle = `rgb(${tone + 3}, ${tone + 1}, ${tone - 3})`;
        ctx.fillRect(rx + offset + 2, ry + 2, 36, 12);
        const bv = 135 + Math.floor(rng() * 65);
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(rx + offset + 2, ry + 2, 36, 12);
      }
    }

    // Bay 0: Wooden paneled residential front door + ventilation bovenlicht
    ctx.fillStyle = '#5c3a28';
    ctx.fillRect(58, 326, 92, 174);
    ctx.fillStyle = '#744b35';
    ctx.fillRect(68, 340, 72, 62);
    ctx.fillRect(68, 414, 72, 72);
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(134, 412, 6, 14);
    bctx.fillStyle = '#5a5a5a';
    bctx.fillRect(58, 326, 92, 174);
    // Terracotta roster ventilation strip above door
    ctx.fillStyle = '#9a543c';
    ctx.fillRect(58, 294, 92, 22);
    ctx.fillStyle = '#2d1c15';
    for (let rx = 64; rx < 144; rx += 16) {
      ctx.fillRect(rx, 299, 10, 12);
    }

    // Bay 1: Living-room casement window
    drawGlazedWindow(ctx, bctx, rctx, 292, 316, 176, 118, '#5c3d2e', '#6f8aa3', '#384c5e', 3, 2);
  } else if (kind === 'OFFICE') {
    // ---- UPPER FLOOR (y = 0..255): Modern Bandung Curtain Wall + Vertical Concrete Fins ----
    // Precast spandrel horizontal bands
    ctx.fillStyle = '#c2cad2';
    ctx.fillRect(0, 0, 512, 36);
    ctx.fillRect(0, 214, 512, 42);
    bctx.fillStyle = '#d8d8d8';
    bctx.fillRect(0, 0, 512, 36);
    bctx.fillRect(0, 214, 512, 42);

    // Continuous tinted architectural ribbon glazing across 2 bays
    drawGlazedWindow(ctx, bctx, rctx, 18, 40, 220, 168, '#263547', '#5a82a6', '#253c52', 4, 2);
    drawGlazedWindow(ctx, bctx, rctx, 274, 40, 220, 168, '#263547', '#5a82a6', '#253c52', 4, 2);
    drawPilasters(0, 256, '#cbd3dc', 20);

    // ---- GROUND FLOOR (y = 256..511): Granite-Clad Lobby + Tall Glazing ----
    ctx.fillStyle = '#525b66';
    ctx.fillRect(0, 256, 512, 256);
    // Granite cladding joints
    ctx.strokeStyle = 'rgba(20, 25, 32, 0.34)';
    ctx.lineWidth = 2;
    for (let y = 256; y < 512; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    drawGlazedWindow(ctx, bctx, rctx, 28, 304, 204, 196, '#1e293b', '#4d6f8c', '#1e3042', 3, 2);
    drawGlazedWindow(ctx, bctx, rctx, 280, 304, 204, 196, '#1e293b', '#4d6f8c', '#1e3042', 3, 2);
    // Brushed aluminum canopy fascia
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 260, 512, 26);
    bctx.fillStyle = '#e0e0e0';
    bctx.fillRect(0, 260, 512, 26);
  } else if (kind === 'CAMPUS') {
    // ---- UPPER FLOOR (y = 0..255): UNPAD Dipati Ukur Heritage Academic Facade ----
    drawPilasters(0, 256, '#dfd8ca', 22);
    // Terracotta-accented institutional cornice band
    ctx.fillStyle = '#8b4636';
    ctx.fillRect(0, 0, 512, 16);
    ctx.fillStyle = '#d6cfc0';
    ctx.fillRect(0, 16, 512, 14);
    ctx.fillRect(0, 230, 512, 26);
    bctx.fillStyle = '#dcdcdc';
    bctx.fillRect(0, 0, 512, 30);
    bctx.fillRect(0, 230, 512, 26);

    for (let bay = 0; bay < 2; bay += 1) {
      const bx = bay * 256;
      drawGlazedWindow(ctx, bctx, rctx, bx + 32, 52, 192, 148, '#473a32', '#647f96', '#334657', 4, 2);
      // Vertical concrete brise-soleil sun-shading fins
      ctx.fillStyle = '#e6dfd2';
      bctx.fillStyle = '#e4e4e4';
      for (const fx of [bx + 76, bx + 124, bx + 172]) {
        ctx.fillRect(fx, 44, 7, 162);
        bctx.fillRect(fx, 44, 7, 162);
      }
    }

    // ---- GROUND FLOOR (y = 256..511): Heritage Colonnade Arcade + Stone Plinth ----
    drawPilasters(256, 256, '#e2dbd0', 26);
    ctx.fillStyle = '#6c6860';
    ctx.fillRect(0, 466, 512, 46);
    for (let bay = 0; bay < 2; bay += 1) {
      const bx = bay * 256;
      // Recessed shaded colonnade corridor
      ctx.fillStyle = '#383d44';
      ctx.fillRect(bx + 32, 296, 192, 174);
      bctx.fillStyle = '#282828';
      bctx.fillRect(bx + 32, 296, 192, 174);
      // Interior glazed lecture-hall doors
      drawGlazedWindow(ctx, bctx, rctx, bx + 54, 326, 148, 138, '#5a3d2b', '#4e677d', '#243442', 3, 2);
      // Upper arch lintel trim
      ctx.fillStyle = '#d9d2c5';
      ctx.fillRect(bx + 26, 270, 204, 28);
      bctx.fillStyle = '#dadada';
      bctx.fillRect(bx + 26, 270, 204, 28);
    }
  } else {
    // ---- HOSPITAL (RS Santo Borromeus): Clean Clinical Institutional Facade ----
    drawPilasters(0, 256, '#e2e8f0', 20);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, 512, 24);
    ctx.fillRect(0, 224, 512, 32);
    // Subtle institutional teal accent stripe
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 232, 512, 8);
    bctx.fillStyle = '#dadada';
    bctx.fillRect(0, 0, 512, 24);
    bctx.fillRect(0, 224, 512, 32);

    for (let bay = 0; bay < 2; bay += 1) {
      const bx = bay * 256;
      drawGlazedWindow(ctx, bctx, rctx, bx + 26, 48, 204, 146, '#475569', '#7aa1bf', '#3f617a', 4, 2);
      // Horizontal precast sun-louver blade
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(bx + 22, 42, 212, 10);
      bctx.fillStyle = '#e6e6e6';
      bctx.fillRect(bx + 22, 42, 212, 10);
    }

    // Ground floor clinical entrance lobby with crimson medical stripe
    drawPilasters(256, 256, '#e2e8f0', 22);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 266, 512, 16);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 282, 512, 18);
    drawGlazedWindow(ctx, bctx, rctx, 28, 312, 204, 184, '#334155', '#6b94b2', '#2c4457', 3, 2);
    drawGlazedWindow(ctx, bctx, rctx, 280, 312, 204, 184, '#334155', '#6b94b2', '#2c4457', 3, 2);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 494, 512, 18);
  }

  return {
    map: finalizeTexture(diff.canvas, true, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, 8),
    bumpMap: finalizeTexture(bump.canvas, false, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, 4),
  };
}

// ============================================================================
// 5. ROOFS (BANDUNG CLAY TERRACOTTA GENTENG & COMMERCIAL CONCRETE DECK)
// ============================================================================

export function createBandungTerracottaRoofTextures(): PbrTexturePair | null {
  const diff = makeCanvas(512, 512);
  const bump = makeCanvas(512, 512);
  if (!diff || !bump) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(7331);

  // Neutral warm clay base (tinted cleanly by per-building roofHex vertex color)
  ctx.fillStyle = '#c47b60';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, 512, 512);

  // Overlapping horizontal courses of curved Bandung clay genteng tiles
  const rowH = 32;
  const colW = 28;
  for (let y = 0; y < 512; y += rowH) {
    // Course overlap shadow
    ctx.fillStyle = 'rgba(32, 14, 8, 0.34)';
    ctx.fillRect(0, y + rowH - 6, 512, 6);
    ctx.fillStyle = 'rgba(255, 224, 198, 0.14)';
    ctx.fillRect(0, y, 512, 5);
    bctx.fillStyle = '#323232';
    bctx.fillRect(0, y + rowH - 5, 512, 5);

    for (let x = 0; x < 512; x += colW) {
      const g = ctx.createLinearGradient(x, y, x + colW, y);
      g.addColorStop(0, 'rgba(30, 14, 8, 0.24)');
      g.addColorStop(0.45, 'rgba(255, 225, 200, 0.14)');
      g.addColorStop(1, 'rgba(24, 12, 6, 0.3)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, colW, rowH - 5);

      const bg = bctx.createLinearGradient(x, y, x + colW, y);
      bg.addColorStop(0, '#505050');
      bg.addColorStop(0.5, '#d8d8d8');
      bg.addColorStop(1, '#484848');
      bctx.fillStyle = bg;
      bctx.fillRect(x, y, colW, rowH - 5);
    }
  }

  // Subtle tropical moss & soot weathering
  for (let i = 0; i < 1600; i += 1) {
    const x = Math.floor(rng() * 512);
    const y = Math.floor(rng() * 512);
    ctx.fillStyle = rng() > 0.65 ? 'rgba(42, 48, 28, 0.18)' : 'rgba(22, 12, 8, 0.14)';
    ctx.fillRect(x, y, 6, 6);
  }

  return {
    map: finalizeTexture(diff.canvas, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 8),
    bumpMap: finalizeTexture(bump.canvas, false, THREE.RepeatWrapping, THREE.RepeatWrapping, 4),
  };
}

export function createBandungFlatRoofDeckTextures(): PbrTexturePair | null {
  const diff = makeCanvas(512, 512);
  const bump = makeCanvas(512, 512);
  if (!diff || !bump) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(7441);

  ctx.fillStyle = '#b4b8bc';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#8a8a8a';
  bctx.fillRect(0, 0, 512, 512);

  // Waterproofing concrete membrane grid & expansion seams
  ctx.strokeStyle = 'rgba(45, 50, 56, 0.35)';
  ctx.lineWidth = 3;
  bctx.strokeStyle = '#383838';
  bctx.lineWidth = 4;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(i, 0);
    bctx.lineTo(i, 512);
    bctx.moveTo(0, i);
    bctx.lineTo(512, i);
    bctx.stroke();
  }

  // Rooftop rain-stain mottling + gravel grain
  for (let p = 0; p < 16; p += 1) {
    const px = rng() * 512;
    const py = rng() * 512;
    const r = 24 + rng() * 54;
    const g = ctx.createRadialGradient(px, py, 2, px, py, r);
    g.addColorStop(0, 'rgba(62, 66, 60, 0.24)');
    g.addColorStop(1, 'rgba(62, 66, 60, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
  }
  for (let i = 0; i < 6000; i += 1) {
    const x = Math.floor(rng() * 512);
    const y = Math.floor(rng() * 512);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(30,34,38,0.12)';
    ctx.fillRect(x, y, 2, 2);
    const bv = 90 + Math.floor(rng() * 90);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  return {
    map: finalizeTexture(diff.canvas, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 8),
    bumpMap: finalizeTexture(bump.canvas, false, THREE.RepeatWrapping, THREE.RepeatWrapping, 4),
  };
}

// ============================================================================
// 6. ARCHITECTURAL STONE TRIM, TREE BARK, FOLIAGE, SIGNS & ROADBLOCKS
// ============================================================================

export function createBandungArchTrimTextures(): PbrTexturePair | null {
  const diff = makeCanvas(256, 256);
  const bump = makeCanvas(256, 256);
  if (!diff || !bump) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(8219);

  ctx.fillStyle = '#7c7e7c';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal brushed concrete / andesite stone courses
  for (let y = 0; y < 256; y += 32) {
    const shade = 112 + Math.floor(rng() * 24);
    ctx.fillStyle = `rgb(${shade + 2}, ${shade + 1}, ${shade - 1})`;
    ctx.fillRect(0, y + 2, 256, 28);
    ctx.fillStyle = 'rgba(30, 32, 34, 0.34)';
    ctx.fillRect(0, y, 256, 2);
    bctx.fillStyle = '#424242';
    bctx.fillRect(0, y, 256, 2);
  }
  for (let i = 0; i < 3200; i += 1) {
    const x = Math.floor(rng() * 256);
    const y = Math.floor(rng() * 256);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(20,22,24,0.12)';
    ctx.fillRect(x, y, 2, 2);
    const bv = 100 + Math.floor(rng() * 88);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  return {
    map: finalizeTexture(diff.canvas, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 4),
    bumpMap: finalizeTexture(bump.canvas, false, THREE.RepeatWrapping, THREE.RepeatWrapping, 4),
  };
}

export function createBandungTreeBarkTextures(): PbrTexturePair | null {
  const diff = makeCanvas(256, 256);
  const bump = makeCanvas(256, 256);
  if (!diff || !bump) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(9123);

  ctx.fillStyle = '#5a4635';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#7c7c7c';
  bctx.fillRect(0, 0, 256, 256);

  // Vertical bark furrows & tropical lichen specks
  for (let x = 0; x < 256; x += 4) {
    const ridge = rng() > 0.45;
    ctx.fillStyle = ridge ? 'rgba(116, 92, 68, 0.44)' : 'rgba(42, 30, 22, 0.52)';
    ctx.fillRect(x, 0, 3, 256);
    bctx.fillStyle = ridge ? '#c6c6c6' : '#3a3a3a';
    bctx.fillRect(x, 0, 3, 256);
  }
  for (let i = 0; i < 420; i += 1) {
    const x = Math.floor(rng() * 256);
    const y = Math.floor(rng() * 256);
    ctx.fillStyle = rng() > 0.72 ? 'rgba(92, 114, 72, 0.28)' : 'rgba(34, 24, 16, 0.35)';
    ctx.fillRect(x, y, 3 + Math.floor(rng() * 6), 8 + Math.floor(rng() * 14));
  }

  return {
    map: finalizeTexture(diff.canvas, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 4),
    bumpMap: finalizeTexture(bump.canvas, false, THREE.RepeatWrapping, THREE.RepeatWrapping, 4),
  };
}

export function createBandungFoliageTextures(): PbrTexturePair | null {
  const diff = makeCanvas(256, 256);
  const bump = makeCanvas(256, 256);
  if (!diff || !bump) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(9456);

  // Neutral bright-green botanical canopy base (varied naturally by per-instance tint)
  ctx.fillStyle = '#5f8a4b';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#686868';
  bctx.fillRect(0, 0, 256, 256);

  const leafColors = ['#3d6b34', '#4d7f3e', '#65964e', '#7ba95c', '#2f5629'];
  for (let i = 0; i < 720; i += 1) {
    const x = rng() * 256;
    const y = rng() * 256;
    const rx = 5 + rng() * 8;
    const ry = 3 + rng() * 5;
    const ang = rng() * Math.PI * 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = leafColors[Math.floor(rng() * leafColors.length)];
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    bctx.save();
    bctx.translate(x, y);
    bctx.rotate(ang);
    const bv = 120 + Math.floor(rng() * 115);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.beginPath();
    bctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    bctx.fill();
    bctx.restore();
  }

  return {
    map: finalizeTexture(diff.canvas, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 4),
    bumpMap: finalizeTexture(bump.canvas, false, THREE.RepeatWrapping, THREE.RepeatWrapping, 4),
  };
}

export function createBandungStreetSignTexture(
  title: string,
  subtitle = 'KOTA BANDUNG',
  bgColor = '#0b6b3a'
): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 160);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 160);
  // Subtle enamel sheen gradient
  const sheen = ctx.createLinearGradient(0, 0, 0, 160);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
  sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 140);

  // Metallic corner mounting rivets
  ctx.fillStyle = '#cbd5e1';
  for (const [rx, ry] of [
    [24, 24],
    [488, 24],
    [24, 136],
    [488, 136],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 42px Arial, sans-serif';
  ctx.fillText(title, 256, 68, 456);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.font = '600 22px Arial, sans-serif';
  ctx.fillText(subtitle, 256, 118, 436);

  return finalizeTexture(canvas, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping, 4);
}

export function createBandungBarrierTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 64);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(9911);

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#dc2626';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 48, 64);
    ctx.lineTo(x + 24, 64);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle concrete grime along lower barrier base
  const grime = ctx.createLinearGradient(0, 38, 0, 64);
  grime.addColorStop(0, 'rgba(40, 36, 32, 0)');
  grime.addColorStop(1, 'rgba(40, 36, 32, 0.42)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 38, 256, 26);
  for (let i = 0; i < 420; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(30,30,30,0.14)';
    ctx.fillRect(Math.floor(rng() * 256), Math.floor(rng() * 64), 2, 2);
  }

  const tex = finalizeTexture(canvas, true, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, 4);
  tex.repeat.set(3, 1);
  return tex;
}

// One texture shared by all district shopfronts. Each horizontal tile uses the
// entire width so the mip chain never mixes neighbouring names side by side.
export function createDistrictSignAtlas(sites: readonly BandungDummyBuilding[]): THREE.CanvasTexture | null {
  const tileHeight = 80;
  const page = makeCanvas(512, sites.length * tileHeight);
  if (!page) return null;
  const { ctx, canvas } = page;
  const colours = ['#53342b', '#213e38', '#93382a', '#313337', '#dfc99d'];
  sites.forEach((site, index) => {
    const top = index * tileHeight;
    const light = site.kind === 'RUKO' && index % colours.length === 4;
    const institutional = site.kind === 'HOSPITAL' || site.kind === 'CAMPUS';
    ctx.fillStyle = site.kind === 'HOSPITAL' ? '#006d71'
      : institutional || site.kind === 'OFFICE' ? '#1e3961' : colours[index % colours.length];
    ctx.fillRect(0, top, 512, tileHeight);
    ctx.fillStyle = light ? '#30261d' : '#fff5dc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = institutional ? 'bold 40px Arial' : index % 2 ? 'bold 46px Georgia' : 'bold 43px Arial';
    ctx.fillText(site.frontage!.title, 256, top + 41, 470);
    ctx.fillStyle = institutional ? '#f3be4e' : 'rgba(255,255,255,0.45)';
    ctx.fillRect(0, top + 72, 512, 3);
  });
  return finalizeTexture(canvas, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
}
