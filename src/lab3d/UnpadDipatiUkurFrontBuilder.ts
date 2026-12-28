import { createBranchSpray, treeFoliage } from './TreeAssets';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BANDUNG_NODES,
  MONJU_FRAME,
  UNPAD_FOUNTAIN_POS, UNPAD_FORK_FENCE,
} from './BandungRoadNetwork';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface UnpadDipatiUkurFrontOptions {
  groundY: number;
  foundationDepth?: number;
  renderer?: THREE.WebGLRenderer;
}

export interface UnpadDipatiUkurFrontResult {
  group: THREE.Group;
  dispose: () => void;
  signAtlasOverflow: boolean;
}

/**
 * Local UNPAD front coordinate layout constants (metres relative to UNPAD_FOUNTAIN_POS,
 * with +e = real East toward Jl. Dipati Ukur / MONJU, +s = real South toward DU_UNPAD_SE).
 */
export const UNPAD_FRONT_LAYOUT = {
  mainGateS: { minS: -6.5, maxS: 6.5 },
  gedung1BoundsES: { minE: -48.6, maxE: -26.2, minS: -49.4, maxS: 49.4 },
  fountainCenterES: { e: 2.5, s: 0.0 },
  roundaboutBoundsES: { minE: -10.9, maxE: 18.5, minS: -16.3, maxS: 16.3 },
  fenceSpanS: { minS: -60.0, maxS: 60.0 },
} as const;

type Draw2D = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

const ROAD_WEST_SIDEWALK_BACK_OFFSET_M = 8.6; // 6.4m road half-width + 2.2m West sidewalk
const FENCE_CENTER_WEST_OFFSET_M = ROAD_WEST_SIDEWALK_BACK_OFFSET_M + 0.45; // 9.05m -> even 0.74m pier caps stay strictly >= 8.68m West of road center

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

function hash01(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Converts a raw BufferGeometry into non-indexed normalized form (position, normal, uv,
 * plus optional linear vertex color) and disposes `raw` immediately.
 */
function bakeGeometry(
  raw: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  rgb?: readonly [number, number, number]
): THREE.BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw.clone();
  raw.dispose();
  geo.applyMatrix4(matrix);
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const posAttr = geo.getAttribute('position');
  if (!geo.getAttribute('uv')) {
    const uv = new Float32Array(posAttr.count * 2);
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  for (const attrName of Object.keys(geo.attributes)) {
    if (
      attrName !== 'position' &&
      attrName !== 'normal' &&
      attrName !== 'uv' &&
      attrName !== 'color'
    ) {
      geo.deleteAttribute(attrName);
    }
  }
  if (rgb) {
    const col = new Float32Array(posAttr.count * 3);
    for (let i = 0; i < posAttr.count; i += 1) {
      col[i * 3] = rgb[0];
      col[i * 3 + 1] = rgb[1];
      col[i * 3 + 2] = rgb[2];
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  } else if (geo.getAttribute('color')) {
    geo.deleteAttribute('color');
  }
  return geo;
}

/**
 * Builds a classic 4-sided hipped roof centered at origin, base eaves at y = 0,
 * ridge at y = height. Ridge runs along the longer axis (Z when depth >= width, else X).
 */
function createHippedRoofGeometry(
  widthX: number,
  depthZ: number,
  height: number,
  ridgeRatio = 0.62,
  uvTileM = 3.2
): THREE.BufferGeometry {
  const hw = widthX * 0.5;
  const hd = depthZ * 0.5;
  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    au: number, av: number,
    bu: number, bv: number,
    cu: number, cv: number
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(au, av, bu, bv, cu, cv);
  };

  if (depthZ >= widthX) {
    // Ridge along Z axis
    const rHalf = Math.max(0.4, hd - hw * (1 - ridgeRatio * 0.35));
    const slopeLen = Math.hypot(hw, height);
    const uD = depthZ / uvTileM;
    const uR = (rHalf * 2) / uvTileM;
    const vS = slopeLen / uvTileM;
    const uW = widthX / uvTileM;
    const hipLen = Math.hypot(hd - rHalf, height);
    const vH = hipLen / uvTileM;

    // +X (East) slope
    pushTri(hw, 0, -hd, 0, height, -rHalf, 0, height, rHalf, 0, 0, (uD - uR) * 0.5, vS, (uD + uR) * 0.5, vS);
    pushTri(hw, 0, -hd, 0, height, rHalf, hw, 0, hd, 0, 0, (uD + uR) * 0.5, vS, uD, 0);

    // -X (West) slope
    pushTri(-hw, 0, hd, 0, height, rHalf, 0, height, -rHalf, 0, 0, (uD - uR) * 0.5, vS, (uD + uR) * 0.5, vS);
    pushTri(-hw, 0, hd, 0, height, -rHalf, -hw, 0, -hd, 0, 0, (uD + uR) * 0.5, vS, uD, 0);

    // -Z (North) hip triangle
    pushTri(-hw, 0, -hd, 0, height, -rHalf, hw, 0, -hd, 0, 0, uW * 0.5, vH, uW, 0);
    // +Z (South) hip triangle
    pushTri(hw, 0, hd, 0, height, rHalf, -hw, 0, hd, 0, 0, uW * 0.5, vH, uW, 0);
  } else {
    // Ridge along X axis
    const rHalf = Math.max(0.4, hw - hd * (1 - ridgeRatio * 0.35));
    const slopeLen = Math.hypot(hd, height);
    const uW = widthX / uvTileM;
    const uR = (rHalf * 2) / uvTileM;
    const vS = slopeLen / uvTileM;
    const uD = depthZ / uvTileM;
    const hipLen = Math.hypot(hw - rHalf, height);
    const vH = hipLen / uvTileM;

    // +Z (South) slope
    pushTri(hw, 0, hd, rHalf, height, 0, -rHalf, height, 0, 0, 0, (uW - uR) * 0.5, vS, (uW + uR) * 0.5, vS);
    pushTri(hw, 0, hd, -rHalf, height, 0, -hw, 0, hd, 0, 0, (uW + uR) * 0.5, vS, uW, 0);

    // -Z (North) slope
    pushTri(-hw, 0, -hd, -rHalf, height, 0, rHalf, height, 0, 0, 0, (uW - uR) * 0.5, vS, (uW + uR) * 0.5, vS);
    pushTri(-hw, 0, -hd, rHalf, height, 0, hw, 0, -hd, 0, 0, (uW + uR) * 0.5, vS, uW, 0);

    // +X (East) hip triangle
    pushTri(hw, 0, -hd, rHalf, height, 0, hw, 0, hd, 0, 0, uD * 0.5, vH, uD, 0);
    // -X (West) hip triangle
    pushTri(-hw, 0, hd, -rHalf, height, 0, -hw, 0, -hd, 0, 0, uD * 0.5, vH, uD, 0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an inverted flared cantilevered concrete canopy eaves box (narrower at bottom y=0,
 * flaring outward to wider top at y=height) for Gedung 1's iconic central pavilion crown.
 */
function createFlaredCanopyGeometry(
  botW: number,
  botD: number,
  topW: number,
  topD: number,
  height: number
): THREE.BufferGeometry {
  const bw = botW * 0.5;
  const bd = botD * 0.5;
  const tw = topW * 0.5;
  const td = topD * 0.5;
  const positions: number[] = [];
  const uvs: number[] = [];

  const quad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    uMax: number,
    vMax: number
  ) => {
    positions.push(
      p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2],
      p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]
    );
    uvs.push(0, 0, uMax, 0, uMax, vMax, 0, 0, uMax, vMax, 0, vMax);
  };

  // Bottom soffit (facing down -Y)
  quad([-bw, 0, -bd], [bw, 0, -bd], [bw, 0, bd], [-bw, 0, bd], botW / 4, botD / 4);
  // Top deck (facing up +Y)
  quad([-tw, height, bd], [tw, height, bd], [tw, height, -td], [-tw, height, -td], topW / 4, topD / 4);
  // East (+X) flared face
  quad([bw, 0, bd], [bw, 0, -bd], [tw, height, -td], [tw, height, td], topD / 4, height / 2);
  // West (-X) flared face
  quad([-bw, 0, -bd], [-bw, 0, bd], [-tw, height, td], [-tw, height, -td], topD / 4, height / 2);
  // South (+Z) flared face
  quad([-bw, 0, bd], [bw, 0, bd], [tw, height, td], [-tw, height, td], topW / 4, height / 2);
  // North (-Z) flared face
  quad([bw, 0, -bd], [-bw, 0, -bd], [-tw, height, -td], [tw, height, -td], topW / 4, height / 2);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an arching tropical palm frond extending along local +Z from base (0,0,0),
 * with natural upward arch, V-folded blade, and graceful drooping tip.
 */
function createPalmFrondGeometry(length: number, width: number, droop = 0.28): THREE.BufferGeometry {
  const segs = 5;
  const hw = width * 0.5;
  const positions: number[] = [];
  const uvs: number[] = [];

  const yAt = (t: number) => Math.sin(t * Math.PI * 0.78) * length * 0.28 - t * t * length * droop;
  const wAt = (t: number) => {
    if (t < 0.12) return hw * (0.18 + (t / 0.12) * 0.82);
    if (t > 0.78) return hw * Math.max(0.06, 1 - ((t - 0.78) / 0.22) * 0.94);
    return hw * (0.94 + 0.1 * Math.sin(t * Math.PI));
  };

  for (let i = 0; i < segs; i += 1) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const z0 = t0 * length;
    const z1 = t1 * length;
    const y0 = yAt(t0);
    const y1 = yAt(t1);
    const w0 = wAt(t0);
    const w1 = wAt(t1);
    const f0 = w0 * 0.24;
    const f1 = w1 * 0.24;

    // Left blade
    positions.push(
      -w0, y0 - f0, z0, 0, y0, z0, 0, y1, z1,
      -w0, y0 - f0, z0, 0, y1, z1, -w1, y1 - f1, z1
    );
    uvs.push(0, t0, 0.5, t0, 0.5, t1, 0, t0, 0.5, t1, 0, t1);

    // Right blade
    positions.push(
      0, y0, z0, w0, y0 - f0, z0, w1, y1 - f1, z1,
      0, y0, z0, w1, y1 - f1, z1, 0, y1, z1
    );
    uvs.push(0.5, t0, 1, t0, 1, t1, 0.5, t0, 1, t1, 0.5, t1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a gently billowing flag or scalloped cloth drape mesh along local X (width) and Y (height),
 * facing +Z with subtle Z-wave undulations so sunlight picks up authentic fabric folds.
 */
function createWavyClothGeometry(
  width: number,
  height: number,
  segX: number,
  ampZ: number,
  scallopBottom = 0,
  scallopCycles = 4
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const hw = width * 0.5;
  const hh = height * 0.5;

  for (let i = 0; i < segX; i += 1) {
    const u0 = i / segX;
    const u1 = (i + 1) / segX;
    const x0 = -hw + u0 * width;
    const x1 = -hw + u1 * width;
    const z0 = Math.sin(u0 * Math.PI * 2 * 1.5) * ampZ;
    const z1 = Math.sin(u1 * Math.PI * 2 * 1.5) * ampZ;
    const dip0 = scallopBottom > 0 ? Math.abs(Math.sin(u0 * Math.PI * scallopCycles)) * scallopBottom : 0;
    const dip1 = scallopBottom > 0 ? Math.abs(Math.sin(u1 * Math.PI * scallopCycles)) * scallopBottom : 0;

    const yb0 = -hh - dip0;
    const yb1 = -hh - dip1;
    const yt = hh;

    positions.push(
      x0, yb0, z0, x1, yb1, z1, x1, yt, z1,
      x0, yb0, z0, x1, yt, z1, x0, yt, z0
    );
    uvs.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a closed perimeter curb ring (top + outer wall + inner wall) from a 2D loop
 * of `(e, s)` points in counter-clockwise or clockwise order, with UVs tiled cleanly
 * along the perimeter length so striped yellow-and-black curbs wrap smoothly.
 */
function createCurbLoopGeometry(
  pts: ReadonlyArray<readonly [number, number]>,
  curbWidth: number,
  curbHeight: number,
  yBase: number,
  stripeTileM = 1.6
): THREE.BufferGeometry {
  const n = pts.length;
  const positions: number[] = [];
  const uvs: number[] = [];

  // Ensure consistent loop orientation (area2 > 0 in (x, z)) so top faces point +Y and outer walls point outward
  let area2 = 0;
  for (let i = 0; i < n; i += 1) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[(i + 1) % n];
    area2 += x0 * z1 - x1 * z0;
  }
  const ordered = area2 >= 0 ? pts : [...pts].reverse();

  const outer: Array<[number, number]> = [];
  const inner: Array<[number, number]> = [];
  const hw = curbWidth * 0.5;

  for (let i = 0; i < n; i += 1) {
    const prev = ordered[(i - 1 + n) % n];
    const curr = ordered[i];
    const next = ordered[(i + 1) % n];

    const dx0 = curr[0] - prev[0];
    const dz0 = curr[1] - prev[1];
    const l0 = Math.hypot(dx0, dz0) || 1;
    const dx1 = next[0] - curr[0];
    const dz1 = next[1] - curr[1];
    const l1 = Math.hypot(dx1, dz1) || 1;

    // Outward normal for area2 > 0 in (x, z) is (dz, -dx)
    const n0x = dz0 / l0;
    const n0z = -dx0 / l0;
    const n1x = dz1 / l1;
    const n1z = -dx1 / l1;

    let nx = n0x + n1x;
    let nz = n0z + n1z;
    const nl = Math.hypot(nx, nz) || 1;
    nx /= nl;
    nz /= nl;

    outer.push([curr[0] + nx * hw, curr[1] + nz * hw]);
    inner.push([curr[0] - nx * hw, curr[1] - nz * hw]);
  }

  let accDist = 0;
  const yTop = yBase + curbHeight;

  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    u0: number,
    u1: number,
    v0: number,
    v1: number
  ) => {
    positions.push(
      a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2],
      a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]
    );
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  };

  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    const segLen = Math.hypot(ordered[j][0] - ordered[i][0], ordered[j][1] - ordered[i][1]);
    const u0 = accDist / stripeTileM;
    const u1 = (accDist + segLen) / stripeTileM;
    accDist += segLen;

    const o0 = outer[i];
    const o1 = outer[j];
    const i0 = inner[i];
    const i1 = inner[j];

    // Top face (strictly +Y upward normal)
    pushQuad(
      [o0[0], yTop, o0[1]],
      [i0[0], yTop, i0[1]],
      [i1[0], yTop, i1[1]],
      [o1[0], yTop, o1[1]],
      u0, u0, 0, 1
    );
    // Fix top face UVs so stripes run along the perimeter (u0 -> u1)
    const baseUvIdx = uvs.length - 12;
    uvs[baseUvIdx] = u0; uvs[baseUvIdx + 1] = 0;
    uvs[baseUvIdx + 2] = u0; uvs[baseUvIdx + 3] = 1;
    uvs[baseUvIdx + 4] = u1; uvs[baseUvIdx + 5] = 1;
    uvs[baseUvIdx + 6] = u0; uvs[baseUvIdx + 7] = 0;
    uvs[baseUvIdx + 8] = u1; uvs[baseUvIdx + 9] = 1;
    uvs[baseUvIdx + 10] = u1; uvs[baseUvIdx + 11] = 0;

    // Outer vertical wall (strictly outward normal)
    pushQuad(
      [o1[0], yBase, o1[1]],
      [o0[0], yBase, o0[1]],
      [o0[0], yTop, o0[1]],
      [o1[0], yTop, o1[1]],
      u1, u0, 0, 1
    );
    // Inner vertical wall (strictly inward normal)
    pushQuad(
      [i0[0], yBase, i0[1]],
      [i1[0], yBase, i1[1]],
      [i1[0], yTop, i1[1]],
      [i0[0], yTop, i0[1]],
      u0, u1, 0, 1
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a gently mounded filled polygon cap (for the D-shaped roundabout grass lawn)
 * fanning cleanly from `(cx, cz)` to the perimeter `pts`.
 */
function createMoundedIslandCapGeometry(
  cx: number,
  cz: number,
  pts: ReadonlyArray<readonly [number, number]>,
  yEdge: number,
  yCenter: number,
  uvScale = 6.0
): THREE.BufferGeometry {
  const n = pts.length;
  const positions: number[] = [];
  const uvs: number[] = [];

  // Two radial rings for smooth gentle lawn crown
  const rMid = 0.55;
  const yMid = yEdge + (yCenter - yEdge) * 0.72;

  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    const p0 = pts[i];
    const p1 = pts[j];
    const m0x = cx + (p0[0] - cx) * rMid;
    const m0z = cz + (p0[1] - cz) * rMid;
    const m1x = cx + (p1[0] - cx) * rMid;
    const m1z = cz + (p1[1] - cz) * rMid;

    // Inner fan triangle (CCW upward normal: check sign)
    positions.push(
      cx, yCenter, cz,
      m1x, yMid, m1z,
      m0x, yMid, m0z
    );
    uvs.push(
      cx / uvScale, cz / uvScale,
      m1x / uvScale, m1z / uvScale,
      m0x / uvScale, m0z / uvScale
    );

    // Outer ring quad
    positions.push(
      m0x, yMid, m0z,
      m1x, yMid, m1z,
      p1[0], yEdge, p1[1],
      m0x, yMid, m0z,
      p1[0], yEdge, p1[1],
      p0[0], yEdge, p0[1]
    );
    uvs.push(
      m0x / uvScale, m0z / uvScale,
      m1x / uvScale, m1z / uvScale,
      p1[0] / uvScale, p1[1] / uvScale,
      m0x / uvScale, m0z / uvScale,
      p1[0] / uvScale, p1[1] / uvScale,
      p0[0] / uvScale, p0[1] / uvScale
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an arching parabolic water jet tube (lightweight 4-sided cross-section along 7 segments)
 * spraying from `(x0, y0, z0)` over peak height `peakY` to `(x1, y1, z1)`.
 */
function createWaterJetArcGeometry(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  peakY: number,
  radius = 0.048,
  segs = 7
): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const x = x0 + (x1 - x0) * t;
    const z = z0 + (z1 - z0) * t;
    const yBase = y0 + (y1 - y0) * t;
    const y = yBase + 4 * t * (1 - t) * (peakY - (y0 + y1) * 0.5);
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, segs, radius, 5, false);
}

/**
 * Builds the 1:1 photorealistic front complex of Universitas Padjadjaran —
 * Kampus Iwa Koesoemasoemantri (UNPAD Dipati Ukur No. 35) directly across
 * Jl. Dipati Ukur from Monumen Perjuangan Rakyat Jawa Barat (MONJU).
 */
export function buildUnpadDipatiUkurFront(
  options: UnpadDipatiUkurFrontOptions
): UnpadDipatiUkurFrontResult {
  const group = new THREE.Group();
  group.name = 'UnpadDipatiUkurFront';

  // Anchor to UNPAD_FOUNTAIN_POS in true North-Up / MONJU_FRAME orientation:
  // Local +X = real East (toward Jl. Dipati Ukur & MONJU)
  // Local +Z = real South (toward DU_UNPAD_SE)
  // Local +Y = Up
  group.position.set(UNPAD_FOUNTAIN_POS.x, options.groundY, UNPAD_FOUNTAIN_POS.z);
  group.rotation.y = MONJU_FRAME.rotY;

  const worldToLocalES = (wx: number, wz: number): { e: number; s: number } => {
    const dx = wx - UNPAD_FOUNTAIN_POS.x;
    const dz = wz - UNPAD_FOUNTAIN_POS.z;
    return {
      e: dx * MONJU_FRAME.eastX + dz * MONJU_FRAME.eastZ,
      s: dx * MONJU_FRAME.southX + dz * MONJU_FRAME.southZ,
    };
  };

  // Compute exact West sidewalk back-edge fence line parallel to DU_UNPAD_NE -> DU_UNPAD_SE
  const roadA = worldToLocalES(BANDUNG_NODES.DU_UNPAD_NE.x, BANDUNG_NODES.DU_UNPAD_NE.z);
  const roadB = worldToLocalES(BANDUNG_NODES.DU_UNPAD_SE.x, BANDUNG_NODES.DU_UNPAD_SE.z);
  const segDE = roadB.e - roadA.e;
  const segDS = roadB.s - roadA.s;
  const segLen = Math.hypot(segDE, segDS) || 1;
  const dirE = segDE / segLen;
  const dirS = segDS / segLen;
  // West normal pointing into UNPAD (-E side)
  const rawWestE = -dirS;
  const rawWestS = dirE;
  const westSign = rawWestE < 0 ? 1 : -1;
  const westE = rawWestE * westSign;
  const westS = rawWestS * westSign;

  // Offset line strictly West of the 8.6m road+sidewalk half-envelope
  const fenceStartE = roadA.e + westE * FENCE_CENTER_WEST_OFFSET_M;
  const fenceStartS = roadA.s + westS * FENCE_CENTER_WEST_OFFSET_M;
  const fenceEndE = roadB.e + westE * FENCE_CENTER_WEST_OFFSET_M;
  const fenceEndS = roadB.s + westS * FENCE_CENTER_WEST_OFFSET_M;
  const fenceSlope = (fenceEndE - fenceStartE) / ((fenceEndS - fenceStartS) || 1);
  const fenceAngleY = Math.atan2(fenceEndE - fenceStartE, fenceEndS - fenceStartS);

  const fenceEAtS = (s: number): number => fenceStartE + (s - fenceStartS) * fenceSlope;

  const maxAniso = options.renderer
    ? Math.min(8, options.renderer.capabilities.getMaxAnisotropy())
    : 4;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  let disposed = false;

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

  const makeTex = (
    w: number,
    h: number,
    draw: Draw2D,
    repeat = false
  ): THREE.CanvasTexture | undefined => {
    const res = makeCanvas(w, h);
    if (!res) return undefined;
    draw(res.ctx, w, h);
    const tex = trackTex(new THREE.CanvasTexture(res.canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    if (repeat) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }
    tex.needsUpdate = true;
    return tex;
  };

  // =========================================================================
  // 1. PROCEDURAL TEXTURES & SHARED MATERIALS (18 custom + 1 signAtlas = 19 <= 22!)
  // =========================================================================

  // 1A. Warm Cream/Beige Heritage Campus Stucco (512x512)
  const creamStuccoTex = makeTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#ddd2ba';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2400; i += 1) {
        const x = hash01(i * 1.7 + 3) * w;
        const y = hash01(i * 2.9 + 7) * h;
        const sz = 2 + hash01(i * 4.3) * 8;
        ctx.fillStyle =
          i % 2 === 0
            ? `rgba(255, 250, 238, ${0.03 + hash01(i * 5.1) * 0.05})`
            : `rgba(128, 114, 92, ${0.03 + hash01(i * 6.7) * 0.05})`;
        ctx.fillRect(x, y, sz, sz);
      }
      // Subtle tropical rain weathering streaks
      for (let k = 0; k < 24; k += 1) {
        const sx = hash01(k * 17.3) * w;
        const sw = 6 + hash01(k * 23.1) * 18;
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(92, 82, 66, 0.07)');
        g.addColorStop(0.5, 'rgba(92, 82, 66, 0.02)');
        g.addColorStop(1, 'rgba(72, 66, 52, 0.09)');
        ctx.fillStyle = g;
        ctx.fillRect(sx, 0, sw, h);
      }
    },
    true
  );

  // 1B. Crisp Off-White Architectural Concrete (512x512)
  const whiteConcreteTex = makeTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#e7e4dc';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i += 1) {
        const x = hash01(i * 3.1 + 11) * w;
        const y = hash01(i * 5.3 + 17) * h;
        const sz = 2 + hash01(i * 7.7) * 7;
        ctx.fillStyle =
          i % 3 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(110,108,100,0.045)';
        ctx.fillRect(x, y, sz, sz);
      }
      ctx.strokeStyle = 'rgba(130, 126, 118, 0.14)';
      ctx.lineWidth = 2;
      for (let y = 128; y < h; y += 128) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    },
    true
  );

  // 1C. Weathered Reddish-Brown Indonesian Terracotta Clay Roof Tiles (512x512)
  const terracottaRoofTex = makeTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#7e4938';
      ctx.fillRect(0, 0, w, h);
      const rows = 16;
      const cols = 12;
      const rh = h / rows;
      const cw = w / cols;

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const seed = r * 31 + c * 17 + 5;
          const x = c * cw;
          const y = r * rh;
          const tone = hash01(seed);
          const red = Math.round(112 + tone * 34);
          const grn = Math.round(62 + tone * 22);
          const blu = Math.round(48 + tone * 16);
          ctx.fillStyle = `rgb(${red},${grn},${blu})`;
          ctx.fillRect(x, y, cw, rh);

          // Curved tile ridge highlight + shadow groove
          const g = ctx.createLinearGradient(x, 0, x + cw, 0);
          g.addColorStop(0, 'rgba(20, 10, 8, 0.34)');
          g.addColorStop(0.28, 'rgba(255, 224, 198, 0.14)');
          g.addColorStop(0.68, 'rgba(20, 10, 8, 0.12)');
          g.addColorStop(1, 'rgba(15, 8, 6, 0.36)');
          ctx.fillStyle = g;
          ctx.fillRect(x, y, cw, rh);

          // Bottom overlap shadow
          ctx.fillStyle = 'rgba(18, 12, 10, 0.38)';
          ctx.fillRect(x, y + rh - 4, cw, 4);
        }
      }

      // Authentic Bandung tropical weathered dark lichen / sun-fade blotches (Photo 1 & 6)
      for (let m = 0; m < 46; m += 1) {
        const mx = hash01(m * 13.7 + 9) * w;
        const my = hash01(m * 19.3 + 4) * h;
        const mr = 18 + hash01(m * 29.1) * 44;
        ctx.fillStyle =
          m % 3 === 0 ? 'rgba(42, 36, 32, 0.24)' : 'rgba(186, 152, 130, 0.14)';
        ctx.beginPath();
        ctx.ellipse(mx, my, mr, mr * 0.65, hash01(m) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    true
  );

  // 1D. Dark Natural Split-Stone / Andesite Granite (Pos Satpam & Fountain, 512x512)
  const darkStoneTex = makeTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#3f4448';
      ctx.fillRect(0, 0, w, h);
      const rows = 14;
      const rh = h / rows;
      for (let r = 0; r < rows; r += 1) {
        let x = (r % 2) * -32;
        let idx = 0;
        while (x < w) {
          const bw = 46 + hash01(r * 23 + idx * 11) * 58;
          const v = 54 + Math.floor(hash01(r * 37 + idx * 19) * 34);
          ctx.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
          ctx.fillRect(x + 2, r * rh + 2, bw - 3, rh - 3);
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.fillRect(x + 2, r * rh + 2, bw - 3, 4);
          x += bw;
          idx += 1;
        }
      }
      // Subtle water-stone mineral sheen
      for (let i = 0; i < 600; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
        ctx.fillRect(hash01(i * 3.3) * w, hash01(i * 7.1) * h, 4, 4);
      }
    },
    true
  );

  // 1E. Ornate Black Wrought-Iron Fence & Gate Texture (512x512, alphaTest 0.45)
  const wroughtIronFenceTex = makeTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const dark = '#16191d';
      const hilite = '#39404a';

      // Horizontal rails
      const rails: ReadonlyArray<readonly [number, number]> = [
        [60, 10],
        [114, 10],
        [366, 10],
        [420, 10],
        [496, 14],
      ];
      for (const [ry, rh] of rails) {
        ctx.fillStyle = dark;
        ctx.fillRect(0, ry, w, rh);
        ctx.fillStyle = hilite;
        ctx.fillRect(0, ry, w, 2);
      }

      // Vertical pickets with spear-tip finials
      const pickets = 12;
      const step = w / pickets;
      for (let i = 0; i < pickets; i += 1) {
        const cx = (i + 0.5) * step;
        ctx.fillStyle = dark;
        ctx.fillRect(cx - 3.5, 30, 7, h - 30);
        ctx.fillStyle = hilite;
        ctx.fillRect(cx - 3.5, 30, 2, h - 30);

        // Spear-tip finial
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.moveTo(cx, 6);
        ctx.lineTo(cx + 8, 25);
        ctx.lineTo(cx, 36);
        ctx.lineTo(cx - 8, 25);
        ctx.closePath();
        ctx.fill();
      }

      // Decorative circular wrought-iron rings along upper & lower bands
      for (const cy of [92, 398]) {
        for (let i = 0; i < pickets; i += 1) {
          const cx = (i + 0.5) * step;
          ctx.strokeStyle = dark;
          ctx.lineWidth = 6.5;
          ctx.beginPath();
          ctx.arc(cx, cy, 22, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = hilite;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx - 1, cy - 1, 21, Math.PI * 0.9, Math.PI * 1.75);
          ctx.stroke();
        }
      }
    },
    true
  );

  // 1F. Iconic Open-Frame Monument Lettering (1024x256, alphaTest 0.45, ZERO opaque backing!)
  const monumentLetteringTex = makeTex(
    1024,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Top line: bold bright-red UNIVERSITAS PADJADJARAN
      ctx.font = '900 76px "Arial Black", "Impact", sans-serif';
      const drawStrokedText = (
        text: string,
        y: number,
        fill: string,
        sideShadow: string,
        outline: string,
        scaleX: number
      ) => {
        ctx.save();
        ctx.translate(w * 0.5, y);
        ctx.scale(scaleX, 1);
        // Subtle 3D extruded depth drop
        ctx.fillStyle = sideShadow;
        ctx.fillText(text, 4, 4);
        ctx.lineWidth = 5;
        ctx.strokeStyle = outline;
        ctx.lineJoin = 'round';
        ctx.strokeText(text, 0, 0);
        ctx.fillStyle = fill;
        ctx.fillText(text, 0, 0);
        ctx.restore();
      };

      drawStrokedText(
        'UNIVERSITAS PADJADJARAN',
        86,
        '#e31e1e',
        '#7b0d0d',
        '#9f1212',
        0.84
      );

      // Bottom line: bold vibrant-orange KAMPUS IWA KOESOEMASOEMANTRI
      ctx.font = '900 48px "Arial Black", "Impact", sans-serif';
      drawStrokedText(
        'KAMPUS IWA KOESOEMASOEMANTRI',
        186,
        '#f16e1b',
        '#86360a',
        '#aa440b',
        0.87
      );
    },
    false
  );

  // 1G. Sunlit Bandung Campus Lawn Grass (512x512)
  const grassLawnTex = makeTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#537830';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 3600; i += 1) {
        const x = hash01(i * 1.9 + 5) * w;
        const y = hash01(i * 3.7 + 11) * h;
        const r = 1.5 + hash01(i * 6.1) * 5;
        ctx.fillStyle =
          i % 3 === 0
            ? 'rgba(132, 174, 72, 0.24)'
            : i % 3 === 1
              ? 'rgba(54, 86, 30, 0.24)'
              : 'rgba(104, 146, 56, 0.22)';
        ctx.fillRect(x, y, r, r * 1.4);
      }
      // Subtle mowed lawn bands
      for (let y = 0; y < h; y += 64) {
        ctx.fillStyle = 'rgba(255, 255, 210, 0.045)';
        ctx.fillRect(0, y, w, 32);
      }
    },
    true
  );

  // 1H. Campus Driveway Asphalt (512x512)
  const asphaltDriveTex = makeTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#474a4f';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 3200; i += 1) {
        const x = hash01(i * 2.3 + 13) * w;
        const y = hash01(i * 4.1 + 19) * h;
        const sz = 1.5 + hash01(i * 7.3) * 3.5;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(15,17,20,0.09)';
        ctx.fillRect(x, y, sz, sz);
      }
      for (let k = 0; k < 28; k += 1) {
        ctx.fillStyle = k % 2 === 0 ? 'rgba(28,30,34,0.08)' : 'rgba(120,124,128,0.06)';
        ctx.beginPath();
        ctx.arc(hash01(k * 9.7) * w, hash01(k * 15.1) * h, 18 + hash01(k * 5.5) * 36, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    true
  );

  // 1I. Alternating Yellow-and-Black Painted Roundabout Curb (`kanstin kuning-hitam`, 512x128)
  const curbStripeTex = makeTex(
    512,
    128,
    (ctx, w, h) => {
      // Crisp 50/50 yellow & charcoal-black blocks that tile cleanly along perimeter
      ctx.fillStyle = '#eab71e';
      ctx.fillRect(0, 0, w * 0.5, h);
      ctx.fillStyle = '#202225';
      ctx.fillRect(w * 0.5, 0, w * 0.5, h);

      // Subtle concrete grain & tire scuff weathering
      for (let i = 0; i < 420; i += 1) {
        const x = hash01(i * 3.7) * w;
        const y = hash01(i * 6.3) * h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(x, y, 4, 4);
      }
      // Subtle lower grime band
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0.08)');
      g.addColorStop(0.75, 'rgba(0,0,0,0.02)');
      g.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
    true
  );

  // 1J. Festive Indonesian Merah-Putih Cloth / Bunting / Flag Texture (512x256)
  const redWhiteClothTex = makeTex(
    512,
    256,
    (ctx, w, h) => {
      // Top half vibrant Merah (red), bottom half crisp Putih (white)
      ctx.fillStyle = '#cf1b20';
      ctx.fillRect(0, 0, w, h * 0.52);
      ctx.fillStyle = '#f5f6f7';
      ctx.fillRect(0, h * 0.52, w, h * 0.48);

      // Vertical fabric fold shading creases
      for (let x = 0; x < w; x += 2) {
        const wave = Math.sin((x / w) * Math.PI * 10);
        ctx.fillStyle =
          wave > 0
            ? `rgba(255, 255, 255, ${wave * 0.14})`
            : `rgba(20, 12, 12, ${-wave * 0.18})`;
        ctx.fillRect(x, 0, 2, h);
      }
      // Subtle horizontal seam crease at color join
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(0, h * 0.52 - 2, w, 4);
    },
    true
  );

  // 1K. Dappled Tropical Foliage Canopy Texture (vertex-colored, 512x512)
  const foliageCanopyTex = makeTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#b6c9a8';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1100; i += 1) {
        const lx = hash01(i * 4.3 + 2) * w;
        const ly = hash01(i * 7.9 + 5) * h;
        const lr = 7 + hash01(i * 11.1) * 16;
        const shade = Math.round(145 + hash01(i * 15.7) * 95);
        ctx.fillStyle = `rgb(${shade},${Math.min(255, shade + 14)},${Math.max(90, shade - 22)})`;
        ctx.beginPath();
        ctx.ellipse(lx, ly, lr, lr * 0.62, hash01(i) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    true
  );

  // 1L. Feathery Tropical Palm Frond Alpha-Cutout Texture (512x512, alphaTest 0.42)
  const palmFrondTex = makeTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const midX = w * 0.5;

      // Central woody yellow-green rachis spine
      ctx.fillStyle = '#7ba13f';
      ctx.fillRect(midX - 5, 16, 10, h - 24);

      // Dense feathery radiating leaflets on both sides
      const leaflets = 34;
      for (let i = 0; i < leaflets; i += 1) {
        const t = i / (leaflets - 1);
        const y = 26 + t * (h - 46);
        const span =
          Math.sin(Math.pow(t, 0.78) * Math.PI) * (w * 0.46) + 18;
        const lean = 14 + t * 22;

        for (const side of [-1, 1]) {
          const g = ctx.createLinearGradient(midX, y, midX + side * span, y + lean);
          g.addColorStop(0, '#447626');
          g.addColorStop(0.55, '#599131');
          g.addColorStop(1, '#36601e');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(midX, y - 4);
          ctx.quadraticCurveTo(
            midX + side * span * 0.55,
            y - 5 + lean * 0.4,
            midX + side * span,
            y + lean
          );
          ctx.quadraticCurveTo(
            midX + side * span * 0.52,
            y + 7 + lean * 0.48,
            midX,
            y + 5
          );
          ctx.closePath();
          ctx.fill();
        }
      }
    },
    false
  );

  // 1M. Ringed Palm & Tropical Bark Texture (vertex-colored, 256x512)
  const barkTex = makeTex(
    256,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#c8c4bc';
      ctx.fillRect(0, 0, w, h);
      // Horizontal leaf-scar growth rings (iconic on Royal Palms, natural on tropical bark)
      for (let y = 10; y < h; y += 22) {
        ctx.fillStyle = 'rgba(42, 38, 32, 0.24)';
        ctx.fillRect(0, y, w, 4);
        ctx.fillStyle = 'rgba(255, 252, 245, 0.14)';
        ctx.fillRect(0, y + 4, w, 2);
      }
      // Vertical bark grain
      for (let i = 0; i < 420; i += 1) {
        const x = hash01(i * 3.1) * w;
        const y = hash01(i * 5.7) * h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(52, 44, 34, 0.14)' : 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(x, y, 3, 18 + hash01(i * 8.3) * 28);
      }
    },
    true
  );

  // Shared Materials (18 custom + 1 signAtlas = 19 total <= 22!)
  const creamStuccoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: creamStuccoTex ? 0xffffff : 0xddd2ba,
      ...(creamStuccoTex ? { map: creamStuccoTex } : {}),
      roughness: 0.86,
      metalness: 0.03,
    })
  );

  const whiteConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: whiteConcreteTex ? 0xffffff : 0xe7e4dc,
      ...(whiteConcreteTex ? { map: whiteConcreteTex } : {}),
      roughness: 0.8,
      metalness: 0.04,
    })
  );

  const terracottaRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: terracottaRoofTex ? 0xffffff : 0x7e4938,
      ...(terracottaRoofTex ? { map: terracottaRoofTex } : {}),
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );

  const darkWindowGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d262c,
      roughness: 0.16,
      metalness: 0.42,
    })
  );

  const darkStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: darkStoneTex ? 0xffffff : 0x454a4f,
      ...(darkStoneTex ? { map: darkStoneTex } : {}),
      roughness: 0.84,
      metalness: 0.08,
    })
  );

  const fountainWaterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x267480,
      roughness: 0.12,
      metalness: 0.28,
      transparent: true,
      opacity: 0.88,
    })
  );

  const waterJetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xebf8ff,
      roughness: 0.22,
      metalness: 0.06,
      transparent: true,
      opacity: 0.72,
    })
  );

  const wroughtIronFenceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(wroughtIronFenceTex ? { map: wroughtIronFenceTex } : { color: 0x171a1e }),
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.48,
      metalness: 0.62,
    })
  );

  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f2328,
      roughness: 0.46,
      metalness: 0.64,
    })
  );

  const monumentLetteringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(monumentLetteringTex ? { map: monumentLetteringTex } : { color: 0xe31e1e }),
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.34,
      metalness: 0.12,
    })
  );

  const grassLawnMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: grassLawnTex ? 0xffffff : 0x537830,
      ...(grassLawnTex ? { map: grassLawnTex } : {}),
      roughness: 0.94,
      metalness: 0.0,
    })
  );

  const asphaltDriveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: asphaltDriveTex ? 0xffffff : 0x474a4f,
      ...(asphaltDriveTex ? { map: asphaltDriveTex } : {}),
      roughness: 0.92,
      metalness: 0.02,
    })
  );

  const curbStripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: curbStripeTex ? 0xffffff : 0xdab020,
      ...(curbStripeTex ? { map: curbStripeTex } : {}),
      roughness: 0.84,
      metalness: 0.04,
    })
  );

  const redWhiteClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: redWhiteClothTex ? 0xffffff : 0xd02024,
      ...(redWhiteClothTex ? { map: redWhiteClothTex } : {}),
      roughness: 0.68,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );

  const foliageCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(foliageCanopyTex ? { map: foliageCanopyTex } : {}),
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
    })
  );

  const palmFrondMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(palmFrondTex ? { map: palmFrondTex } : { color: 0x4b802a }),
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.7,
      metalness: 0.02,
    })
  );

  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(barkTex ? { map: barkTex } : {}),
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0,
    })
  );

  const paintedAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.36,
      metalness: 0.24,
    })
  );

  // =========================================================================
  // 2. SINGLE 2048x2048 SIGN ATLAS (ALL PROCEDURAL SIGNAGE, 1 FRONT MATERIAL)
  // =========================================================================
  const signAtlas = createSignAtlas(2048, 2048, 6);

  const tiles = {
    // Crisp dark "GEDUNG 1" lettering on off-white fascia matching Photo 1
    gedung1Fascia: signAtlas.addTile(384, 96, (ctx, w, h) => {
      ctx.fillStyle = '#e7e4dc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#24272b';
      ctx.font = '800 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GEDUNG 1', w * 0.5, h * 0.52);
    }),

    // Iconic Circular Golden-Brown UNPAD Crest Emblem on 3rd floor center pavilion (Photo 1)
    unpadCrest: signAtlas.addTile(192, 192, (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const r = w * 0.48;
      // Outer golden-bronze ring
      const bg = ctx.createRadialGradient(cx, cy - 12, 8, cx, cy, r);
      bg.addColorStop(0, '#f1c74e');
      bg.addColorStop(0.72, '#c89228');
      bg.addColorStop(1, '#7a5216');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Inner dark-brown border ring
      ctx.strokeStyle = '#3c2511';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.88, 0, Math.PI * 2);
      ctx.stroke();

      // Central classic shield silhouette
      ctx.fillStyle = '#e8b93a';
      ctx.strokeStyle = '#2d1c0c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.64);
      ctx.lineTo(cx + r * 0.46, cy - r * 0.34);
      ctx.lineTo(cx + r * 0.38, cy + r * 0.24);
      ctx.quadraticCurveTo(cx, cy + r * 0.66, cx, cy + r * 0.68);
      ctx.quadraticCurveTo(cx, cy + r * 0.66, cx - r * 0.38, cy + r * 0.24);
      ctx.lineTo(cx - r * 0.46, cy - r * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Flaming torch & open book emblem inside shield
      ctx.fillStyle = '#b91d1d';
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.52);
      ctx.quadraticCurveTo(cx + 14, cy - r * 0.24, cx, cy - r * 0.14);
      ctx.quadraticCurveTo(cx - 14, cy - r * 0.24, cx, cy - r * 0.52);
      ctx.fill();

      ctx.fillStyle = '#3c2410';
      ctx.fillRect(cx - 5, cy - r * 0.16, 10, r * 0.46);
      // Horizontal open-book wings
      ctx.fillStyle = '#f8f2dc';
      ctx.strokeStyle = '#3c2410';
      ctx.lineWidth = 3;
      ctx.fillRect(cx - r * 0.28, cy + r * 0.08, r * 0.56, r * 0.18);
      ctx.strokeRect(cx - r * 0.28, cy + r * 0.08, r * 0.56, r * 0.18);
      // Kujang twin curves
      ctx.strokeStyle = '#3c2410';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx - 22, cy - 2, 16, 0.3, 2.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 22, cy - 2, 16, 0.6, 2.8);
      ctx.stroke();
    }),

    // Tall vertical white "79 · Nusantara Baru Indonesia Maju" Independence Billboard (Photo 3)
    billboard79: signAtlas.addTile(192, 320, (ctx, w, h) => {
      // Clean white/cool-grey banner backdrop
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#eef1f5');
      g.addColorStop(0.75, '#f6f7f9');
      g.addColorStop(1, '#e4e8ee');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Top red accent bar & small UNPAD badge
      ctx.fillStyle = '#c81c22';
      ctx.fillRect(0, 0, w, 10);
      ctx.fillStyle = '#253958';
      ctx.fillRect(w - 46, 18, 34, 16);
      ctx.fillStyle = '#e7b52c';
      ctx.fillRect(w - 42, 22, 12, 8);

      // Bold burgundy-red "79" logo graphic
      ctx.fillStyle = '#c51d24';
      ctx.font = '900 94px "Arial Black", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('79', 16, 118);

      // Subtitle text
      ctx.fillStyle = '#232830';
      ctx.font = '800 18px sans-serif';
      ctx.fillText('NUSANTARA', 20, 152);
      ctx.fillText('BARU', 20, 174);
      ctx.fillStyle = '#c51d24';
      ctx.font = '900 19px sans-serif';
      ctx.fillText('INDONESIA', 20, 198);
      ctx.fillText('MAJU', 20, 220);

      // Sweeping red-and-white celebratory ribbon waves along bottom (Photo 3)
      for (let s = 0; s < 5; s += 1) {
        ctx.strokeStyle = s % 2 === 0 ? '#cc1f26' : '#e05056';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(-10, 242 + s * 13);
        ctx.bezierCurveTo(w * 0.35, 212 + s * 11, w * 0.65, 290 + s * 8, w + 10, 232 + s * 12);
        ctx.stroke();
      }
      ctx.fillStyle = '#b91a20';
      ctx.fillRect(0, h - 18, w, 18);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('UNIVERSITAS PADJADJARAN', w * 0.5, h - 5);
    }),

    // Security Booth ("POS SATPAM / KEAMANAN UNPAD") header sign
    posSatpamSign: signAtlas.addTile(320, 96, (ctx, w, h) => {
      ctx.fillStyle = '#183b66';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#e7b932';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 32px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('POS SATPAM', w * 0.5, 42);
      ctx.fillStyle = '#f3cd4f';
      ctx.font = '700 18px sans-serif';
      ctx.fillText('KEAMANAN KAMPUS UNPAD', w * 0.5, 74);
    }),

    // White & red-blue checkered "PATROLI" security motorcycle tank decal (Photo 4)
    patroliDecal: signAtlas.addTile(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#f3f5f8';
      ctx.fillRect(0, 0, w, h);
      // Red & blue checkered patrol stripe
      const cols = 12;
      const cw = w / cols;
      for (let i = 0; i < cols; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? '#cf1e24' : '#1b4992';
        ctx.fillRect(i * cw, h * 0.58, cw, h * 0.16);
        ctx.fillStyle = i % 2 === 0 ? '#1b4992' : '#cf1e24';
        ctx.fillRect(i * cw, h * 0.74, cw, h * 0.16);
      }
      ctx.fillStyle = '#19458c';
      ctx.font = '900 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PATROLI', w * 0.5, 52);
    }),

    // Campus entrance nameplate plaque ("JL. DIPATI UKUR NO. 35")
    dipatiUkurPlaque: signAtlas.addTile(320, 128, (ctx, w, h) => {
      ctx.fillStyle = '#1d2228';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#dfb12e';
      ctx.lineWidth = 5;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#f5d053';
      ctx.font = '900 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('UNIVERSITAS PADJADJARAN', w * 0.5, 44);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 20px sans-serif';
      ctx.fillText('JL. DIPATI UKUR NO. 35', w * 0.5, 80);
      ctx.fillStyle = '#d3d8de';
      ctx.font = '600 15px sans-serif';
      ctx.fillText('BANDUNG 40132', w * 0.5, 108);
    }),

    // Cream breeze-block (roster) ventilation screen between Gedung 1 central pavilion & wings (Photo 1)
    rosterScreen: signAtlas.addTile(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#d8ceb7';
      ctx.fillRect(0, 0, w, h);
      const cols = 6;
      const rows = 8;
      const cw = w / cols;
      const rh = h / rows;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          ctx.fillStyle = '#2d2b28';
          ctx.fillRect(c * cw + 5, r * rh + 4, cw - 10, rh - 8);
          ctx.fillStyle = '#cbc0a8';
          ctx.fillRect(c * cw + cw * 0.44, r * rh + 4, cw * 0.12, rh - 8);
        }
      }
    }),
  };

  signAtlas.finalize();
  const signAtlasOverflow = signAtlas.hasOverflowed();

  // =========================================================================
  // 3. STATIC GEOMETRY BUCKETING (SINGLE-MATERIAL BATCHED MESHES)
  // =========================================================================
  interface BucketEntry {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    parts: THREE.BufferGeometry[];
  }
  const buckets = new Map<string, BucketEntry>();
  const matIds = new Map<THREE.Material, number>();
  let nextMatId = 1;

  const getMatId = (mat: THREE.Material): number => {
    let id = matIds.get(mat);
    if (id === undefined) {
      id = nextMatId++;
      matIds.set(mat, id);
    }
    return id;
  };

  const tmpPos = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3(1, 1, 1);
  const tmpMat4 = new THREE.Matrix4();

  const pushGeo = (
    raw: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts?: {
      rx?: number;
      ry?: number;
      rz?: number;
      sx?: number;
      sy?: number;
      sz?: number;
      castShadow?: boolean;
      receiveShadow?: boolean;
      rgb?: readonly [number, number, number];
    }
  ): void => {
    const castShadow = opts?.castShadow ?? false;
    const receiveShadow = opts?.receiveShadow ?? true;
    tmpPos.set(x, y, z);
    tmpEuler.set(opts?.rx ?? 0, opts?.ry ?? 0, opts?.rz ?? 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(opts?.sx ?? 1, opts?.sy ?? 1, opts?.sz ?? 1);
    tmpMat4.compose(tmpPos, tmpQuat, tmpScale);

    const baked = bakeGeometry(raw, tmpMat4, opts?.rgb);
    const key = `${getMatId(mat)}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material: mat, castShadow, receiveShadow, parts: [] };
      buckets.set(key, bucket);
    }
    bucket.parts.push(baked);
  };

  const addBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts?: Parameters<typeof pushGeo>[5] & { tileUV?: number }
  ) => {
    const raw = new THREE.BoxGeometry(w, h, d);
    if (opts?.tileUV && opts.tileUV > 0) {
      const pos = raw.attributes.position as THREE.BufferAttribute;
      const nrm = raw.attributes.normal as THREE.BufferAttribute;
      const uv = raw.attributes.uv as THREE.BufferAttribute;
      const scale = opts.tileUV;
      for (let i = 0; i < pos.count; i += 1) {
        const nx = Math.abs(nrm.getX(i));
        const ny = Math.abs(nrm.getY(i));
        const px = pos.getX(i);
        const py = pos.getY(i);
        const pz = pos.getZ(i);
        if (ny > 0.5) {
          uv.setXY(i, px / scale, pz / scale);
        } else if (nx > 0.5) {
          uv.setXY(i, pz / scale, py / scale);
        } else {
          uv.setXY(i, px / scale, py / scale);
        }
      }
      uv.needsUpdate = true;
    }
    pushGeo(raw, mat, x, y, z, opts);
  };

  const addCyl = (
    rTop: number,
    rBot: number,
    h: number,
    segs: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts?: Parameters<typeof pushGeo>[5]
  ) => pushGeo(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat, x, y, z, opts);

  const addPlane = (
    w: number,
    h: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts?: Parameters<typeof pushGeo>[5] & { repeatX?: number; repeatY?: number }
  ) => {
    const raw = new THREE.PlaneGeometry(w, h);
    if (opts?.repeatX !== undefined || opts?.repeatY !== undefined) {
      const uv = raw.attributes.uv as THREE.BufferAttribute;
      const rx = opts.repeatX ?? 1;
      const ry = opts.repeatY ?? 1;
      for (let i = 0; i < uv.count; i += 1) {
        uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry);
      }
      uv.needsUpdate = true;
    }
    pushGeo(raw, mat, x, y, z, opts);
  };

  const addSignQuad = (
    planeW: number,
    planeH: number,
    tile: SignAtlasTile,
    x: number,
    y: number,
    z: number,
    ry = Math.PI / 2,
    rx = 0
  ) => {
    const mesh = signAtlas.createSignMesh(planeW, planeH, tile);
    const mat = mesh.material as THREE.Material;
    pushGeo(mesh.geometry, mat, x, y, z, { rx, ry, castShadow: false, receiveShadow: true });
  };

  const addSignCircle = (
    radius: number,
    tile: SignAtlasTile,
    x: number,
    y: number,
    z: number,
    ry = Math.PI / 2
  ) => {
    // Borrow shared material from signAtlas while using a circular geometry for crisp round UNPAD emblem
    const dummy = signAtlas.createSignMesh(1, 1, tile);
    const mat = dummy.material as THREE.Material;
    dummy.geometry.dispose();
    const raw = new THREE.CircleGeometry(radius, 32);
    const uv = raw.attributes.uv as THREE.BufferAttribute;
    const du = tile.u1 - tile.u0;
    const dv = tile.v1 - tile.v0;
    for (let i = 0; i < uv.count; i += 1) {
      uv.setXY(i, tile.u0 + uv.getX(i) * du, tile.v0 + uv.getY(i) * dv);
    }
    uv.needsUpdate = true;
    pushGeo(raw, mat, x, y, z, { ry, castShadow: false, receiveShadow: true });
  };

  // =========================================================================
  // 4. CAMPUS ASPHALT FORECOURT, ROUNDABOUT LOOP & SIDE LAWNS
  // =========================================================================
  // The satellite reference is oriented with the street at the bottom.
  // Register it to the fountain and the two ends of the Gedung 1 wings.
  const fromReference = (x: number, y: number): [number, number] => [
    2.5 + (y - 437) * (y < 437 ? 0.425 : 0.52),
    (x - 434) * 0.34,
  ];
  const loopPixels = [
    [239, 337], [252, 320], [276, 311], [345, 310], [475, 312],
    [580, 312], [643, 305], [680, 305], [704, 311], [720, 322],
    [700, 374], [680, 427], [667, 453], [652, 461], [614, 463],
    [532, 466], [438, 471], [345, 474], [312, 471], [280, 462],
    [263, 448], [247, 428], [240, 402], [235, 367],
  ] as const;
  const accessLoop = loopPixels.map(([x, y]) => fromReference(x, y));

  addPlane(77, 161, grassLawnMat, -13, 0.018, 13, {
    rx: -Math.PI / 2,
    repeatX: 11,
    repeatY: 23,
    castShadow: false,
    receiveShadow: true,
  });
  pushGeo(
    createCurbLoopGeometry(accessLoop, 4.4, 0.012, 0.054, 4.4),
    asphaltDriveMat, 0, 0, 0,
    { castShadow: false, receiveShadow: true }
  );

  const addAccessLink = (start: [number, number], end: [number, number], width: number) => {
    const de = end[0] - start[0];
    const ds = end[1] - start[1];
    addPlane(Math.hypot(de, ds), width, asphaltDriveMat,
      (start[0] + end[0]) / 2, 0.067, (start[1] + end[1]) / 2, {
        rx: -Math.PI / 2,
        ry: Math.atan2(-ds, de),
        repeatX: Math.hypot(de, ds) / 4,
        castShadow: false,
        receiveShadow: true,
      });
  };
  const entrance = fromReference(438, 471);
  addAccessLink(entrance, [fenceEAtS(entrance[1]), entrance[1]], 5.7);
  const westLink = [fromReference(252, 320), fromReference(209, 348), fromReference(168, 378)];
  for (let i = 1; i < westLink.length; i += 1) {
    addAccessLink(westLink[i - 1], westLink[i], 3.8);
  }

  // Twin Lush North & South Front Lawns framed by yellow-and-black striped curbs (Photos 1, 3, 4, 6)
  const addRectLawnWithCurb = (minE: number, maxE: number, minS: number, maxS: number) => {
    const cx = (minE + maxE) * 0.5;
    const cz = (minS + maxS) * 0.5;
    const w = maxE - minE;
    const d = maxS - minS;
    addPlane(w, d, grassLawnMat, cx, 0.14, cz, {
      rx: -Math.PI / 2,
      repeatX: w / 7,
      repeatY: d / 7,
      castShadow: false,
      receiveShadow: true,
    });
    const loopPts: Array<[number, number]> = [
      [minE, minS],
      [maxE, minS],
      [maxE, maxS],
      [minE, maxS],
    ];
    pushGeo(
      createCurbLoopGeometry(loopPts, 0.26, 0.16, 0.01, 1.7),
      curbStripeMat,
      0,
      0,
      0,
      { castShadow: false, receiveShadow: true }
    );
  };
  addRectLawnWithCurb(-24.0, 15.0, -55.0, -26.2); // North front lawn (Royal Palms & 79 Billboard)
  addRectLawnWithCurb(-24.0, 14.0, 26.2, 56.5); // South front lawn

  // Narrow lush planting beds hugging Gedung 1 North & South wing facades
  for (const side of [-1, 1]) {
    const cz = side * 30.0;
    addBox(3.4, 0.18, 36.2, whiteConcreteMat, -31.8, 0.09, cz, { tileUV: 3 });
    addPlane(3.0, 35.6, grassLawnMat, -31.8, 0.19, cz, {
      rx: -Math.PI / 2,
      repeatX: 1,
      repeatY: 8,
    });
  }

  // =========================================================================
  // 5. ICONIC D-SHAPED ROUNDABOUT ISLAND, TIERED GRANITE FOUNTAIN,
  //    FLAGPOLE & OPEN-FRAME `UNIVERSITAS PADJADJARAN` MONUMENT SIGN
  // =========================================================================
  const islandCE = 3.0;
  const islandCS = 0.0;
  const islandPts: Array<[number, number]> = [];
  const islandSegs = 40;
  for (let i = 0; i < islandSegs; i += 1) {
    const a = (i / islandSegs) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    let eOff: number;
    let sOff: number;
    if (ca >= 0) {
      // Smooth semi-circular East arc facing Jl. Dipati Ukur (Photos 1, 3, 6)
      eOff = ca * 15.2;
      sOff = sa * 16.0;
    } else {
      // Gently flattened rounded-D West side facing Gedung 1 (Satellite Photo 6)
      const absC = Math.abs(ca);
      const absS = Math.abs(sa);
      const p = 1.45;
      const denom = Math.pow(Math.pow(absC, p) + Math.pow(absS, p), 1 / p) || 1;
      eOff = (ca / denom) * 13.6;
      sOff = (sa / denom) * 16.0;
    }
    islandPts.push([islandCE + eOff, islandCS + sOff]);
  }

  // Yellow-and-black striped concrete roundabout curb (kanstin kuning-hitam)
  pushGeo(
    createCurbLoopGeometry(islandPts, 0.3, 0.19, 0.01, 1.65),
    curbStripeMat,
    0,
    0,
    0,
    { castShadow: false, receiveShadow: true }
  );

  // Gently crowned green grass roundabout lawn
  pushGeo(
    createMoundedIslandCapGeometry(islandCE, islandCS, islandPts, 0.18, 0.34, 6.2),
    grassLawnMat,
    0,
    0,
    0,
    { castShadow: false, receiveShadow: true }
  );

  // Straight stone pedestrian walkway connecting Gedung 1 side of island to fountain (Satellite Photo 6)
  addBox(7.2, 0.08, 2.3, whiteConcreteMat, -7.1, 0.3, 0.0, { tileUV: 2.4 });

  // Twin Red-Pink Ornamental Flower Beds (Coleus / Bayam Merah) on NE & SE island wings (Photos 1 & 4)
  const coleusColors: ReadonlyArray<readonly [number, number, number]> = [
    [0.64, 0.22, 0.24],
    [0.76, 0.36, 0.34],
    [0.52, 0.16, 0.2],
  ];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 14; k += 1) {
      const ang = side * (0.42 + (k / 13) * 0.68);
      const rad = 11.4 + (k % 3) * 1.15;
      const fx = islandCE + Math.cos(ang) * rad;
      const fz = islandCS + Math.sin(ang) * rad;
      pushGeo(
        new THREE.DodecahedronGeometry(0.68 + hash01(k * 7 + side) * 0.28, 0),
        foliageCanopyMat,
        fx,
        0.38,
        fz,
        {
          sx: 1.35,
          sy: 0.42,
          sz: 1.2,
          ry: k * 0.8,
          rgb: coleusColors[k % coleusColors.length],
        }
      );
    }
  }

  // 6 Classical Carved Stone Urn Planters around front arc of roundabout (Photos 1 & 4)
  const urnAngles = [-1.14, -0.78, -0.44, 0.44, 0.78, 1.14];
  for (let i = 0; i < urnAngles.length; i += 1) {
    const a = urnAngles[i];
    const ux = islandCE + Math.cos(a) * 13.35;
    const uz = islandCS + Math.sin(a) * 13.85;
    // Square stone plinth + tapered pedestal + flared classical urn bowl
    addBox(0.56, 0.24, 0.56, whiteConcreteMat, ux, 0.34, uz);
    addCyl(0.14, 0.22, 0.62, 10, whiteConcreteMat, ux, 0.77, uz);
    addCyl(0.46, 0.2, 0.34, 12, whiteConcreteMat, ux, 1.24, uz);
    addCyl(0.52, 0.48, 0.08, 12, whiteConcreteMat, ux, 1.43, uz);
    // Overflowing lush ornamental green foliage inside urn
    pushGeo(
      new THREE.IcosahedronGeometry(0.42, 1),
      foliageCanopyMat,
      ux,
      1.58,
      uz,
      { sx: 1.15, sy: 0.72, sz: 1.15, rgb: [0.32, 0.52, 0.22] }
    );
  }

  // 4 Modern Flared-Cone Garden Bollard Lamp Posts on roundabout (Photos 1, 3, 4)
  const lampAngles = [-0.94, -0.34, 0.34, 0.94];
  for (const a of lampAngles) {
    const lx = islandCE + Math.cos(a) * 11.4;
    const lz = islandCS + Math.sin(a) * 11.8;
    addCyl(0.18, 0.22, 0.24, 10, whiteConcreteMat, lx, 0.36, lz);
    addCyl(0.055, 0.075, 2.05, 8, darkMetalMat, lx, 1.5, lz);
    // Warm frosted diffuser cone
    addCyl(0.32, 0.14, 0.28, 12, paintedAccentMat, lx, 2.58, lz, { rgb: [0.95, 0.92, 0.8] });
    // Flared wide brushed-metal top hood
    addCyl(0.46, 0.34, 0.1, 12, darkMetalMat, lx, 2.76, lz);
  }

  // --- Multi-Tiered Dark-Grey Granite Circular Fountain (Photo 2 & Satellite Photo 6) ---
  const fE = UNPAD_FRONT_LAYOUT.fountainCenterES.e;
  const fS = UNPAD_FRONT_LAYOUT.fountainCenterES.s;

  // Outer sloped dark-grey granite apron ring & basin wall
  addCyl(6.05, 6.65, 0.54, 32, darkStoneMat, fE, 0.52, fS, { castShadow: true });
  // Upper dark granite coping lip
  addCyl(5.92, 6.08, 0.16, 32, darkStoneMat, fE, 0.85, fS);
  // 12 radial sculptural stepped dark granite buttress wedges around outer fountain wall (Photo 2)
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    const bx = fE + Math.cos(a) * 6.05;
    const bz = fS + Math.sin(a) * 6.05;
    addBox(1.15, 0.62, 0.62, darkStoneMat, bx, 0.56, bz, { ry: -a });
    addBox(0.85, 0.18, 0.54, darkStoneMat, fE + Math.cos(a) * 5.72, 0.88, fS + Math.sin(a) * 5.72, { ry: -a });
  }
  // Shimmering teal-blue fountain basin water disc
  addCyl(5.65, 5.65, 0.08, 32, fountainWaterMat, fE, 0.68, fS, { castShadow: false });
  // Central stepped granite pedestal island
  addCyl(2.2, 2.45, 0.72, 24, darkStoneMat, fE, 0.64, fS, { castShadow: true });
  addCyl(1.9, 2.02, 0.18, 24, whiteConcreteMat, fE, 1.06, fS);
  // Flared green-tinted concrete flagpole collar (Photo 2!)
  addCyl(0.24, 0.76, 0.62, 16, paintedAccentMat, fE, 1.44, fS, { rgb: [0.36, 0.5, 0.36] });

  // 8 Graceful Arching Water-Jet Streams spraying inward from basin ring toward center (Photo 2)
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const x0 = fE + Math.cos(a) * 4.35;
    const z0 = fS + Math.sin(a) * 4.35;
    const x1 = fE + Math.cos(a) * 2.15;
    const z1 = fS + Math.sin(a) * 2.15;
    pushGeo(
      createWaterJetArcGeometry(x0, 0.72, z0, x1, 0.92, z1, 2.85, 0.045, 7),
      waterJetMat,
      0,
      0,
      0,
      { castShadow: false, receiveShadow: false }
    );
    // White splash foam ring at nozzle & landing point
    addCyl(0.22, 0.26, 0.03, 10, waterJetMat, x0, 0.73, z0, { receiveShadow: false });
  }
  // 4 Inner fountain plumes rising near central pedestal
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const x0 = fE + Math.cos(a) * 2.45;
    const z0 = fS + Math.sin(a) * 2.45;
    const x1 = fE + Math.cos(a) * 1.15;
    const z1 = fS + Math.sin(a) * 1.15;
    pushGeo(
      createWaterJetArcGeometry(x0, 0.74, z0, x1, 1.12, z1, 3.45, 0.042, 7),
      waterJetMat,
      0,
      0,
      0,
      { castShadow: false, receiveShadow: false }
    );
  }

  // --- Tall White Flagpole & Billowing Indonesian Merah-Putih Flag (Photo 1) ---
  addCyl(0.055, 0.135, 16.0, 12, whiteConcreteMat, fE, 9.72, fS, { castShadow: true });
  // Gold brass sphere finial at top
  pushGeo(
    new THREE.SphereGeometry(0.16, 10, 8),
    paintedAccentMat,
    fE,
    17.85,
    fS,
    { rgb: [0.92, 0.74, 0.22] }
  );
  // Billowing Merah-Putih flag anchored cleanly to the flagpole hoist
  {
    const flagW = 2.75;
    const flagYaw = Math.PI * 0.44;
    const flagCE = fE + Math.cos(flagYaw) * (flagW * 0.5);
    const flagCS = fS - Math.sin(flagYaw) * (flagW * 0.5);
    pushGeo(
      createWavyClothGeometry(flagW, 1.82, 8, 0.16),
      redWhiteClothMat,
      flagCE,
      16.65,
      flagCS,
      { ry: flagYaw, castShadow: true }
    );
  }

  // --- Iconic Open-Frame `UNIVERSITAS PADJADJARAN / KAMPUS IWA KOESOEMASOEMANTRI` Monument Sign (Photo 2) ---
  const signE = 11.65;
  // White river-pebble planter strip bed & dark stone edging directly beneath lettering
  addBox(1.18, 0.16, 14.0, darkStoneMat, signE, 0.32, 0.0);
  addBox(0.96, 0.06, 13.7, paintedAccentMat, signE, 0.42, 0.0, { rgb: [0.92, 0.91, 0.88] });
  // Low clipped green boxwood hedge fronting the white pebble bed (Photo 1 & 2)
  addBox(0.58, 0.42, 14.6, foliageCanopyMat, signE + 0.88, 0.46, 0.0, {
    rgb: [0.24, 0.44, 0.18],
  });

  // 7 slender black steel vertical support posts & 4 horizontal mounting bars (Photo 2)
  for (let i = -3; i <= 3; i += 1) {
    addBox(0.065, 1.72, 0.065, darkMetalMat, signE - 0.06, 1.24, i * 2.05);
  }
  for (const barY of [0.68, 1.0, 1.46, 2.02]) {
    addBox(0.045, 0.048, 13.2, darkMetalMat, signE - 0.02, barY, 0.0);
  }
  // Open-frame alpha-cutout lettering facing East (+X) toward Jl. Dipati Ukur (alphaTest: 0.45, ZERO opaque backing!)
  addPlane(13.5, 2.02, monumentLetteringMat, signE + 0.05, 1.42, 0.0, {
    ry: Math.PI / 2,
    castShadow: false,
    receiveShadow: true,
  });

  // Flanking tropical cycads & lush garden shrubs on both ends of the monument sign (Photos 1 & 2)
  for (const side of [-1, 1]) {
    const shrubZ = side * 8.1;
    pushGeo(
      new THREE.IcosahedronGeometry(1.15, 1),
      foliageCanopyMat,
      signE - 0.8,
      0.92,
      shrubZ,
      { sx: 1.1, sy: 0.78, sz: 1.25, rgb: [0.28, 0.48, 0.2] }
    );
    pushGeo(
      new THREE.IcosahedronGeometry(0.95, 1),
      foliageCanopyMat,
      signE - 2.4,
      0.98,
      shrubZ + side * 1.4,
      { sx: 1.2, sy: 0.88, sz: 1.1, rgb: [0.34, 0.56, 0.22] }
    );
  }

  // =========================================================================
  // 6. GEDUNG 1 — MAIN HERITAGE CAMPUS BUILDING (Photo 1 & Satellite Photo 6)
  // =========================================================================
  // 6A. Central 3-Story Cantilevered Pavilion (e = -28.6 .. -48.0m, s = -10.4 .. +10.4m)
  const pavFrontE = -28.6;
  const pavBackE = -48.0;
  const pavMidE = (pavFrontE + pavBackE) * 0.5;
  const pavDepthE = pavFrontE - pavBackE; // 19.4m
  const pavWidthS = 20.8;

  // Entrance concrete steps & elevated podium (y = 0 .. 0.48m)
  addBox(2.2, 0.16, 13.4, whiteConcreteMat, pavFrontE + 1.0, 0.08, 0.0, { tileUV: 3 });
  addBox(1.55, 0.32, 12.6, whiteConcreteMat, pavFrontE + 0.65, 0.16, 0.0, { tileUV: 3 });
  addBox(pavDepthE + 0.4, 0.48, pavWidthS + 0.4, whiteConcreteMat, pavMidE + 0.1, 0.24, 0.0, { tileUV: 4 });

  // Ground-floor recessed lobby core + glass entrance wall (e = -31.8 .. -48.0m, y = 0.48 .. 4.25m)
  addBox(-31.8 - pavBackE, 3.78, pavWidthS - 0.6, creamStuccoMat, -39.9, 2.37, 0.0, {
    castShadow: true,
    tileUV: 4,
  });
  // Recessed dark glass portico entrance wall & double doors
  addBox(0.24, 3.35, 17.6, darkWindowGlassMat, -31.72, 2.2, 0.0);
  // Crisp vertical aluminium entrance door & lobby mullions
  for (let i = -4; i <= 4; i += 1) {
    addBox(0.14, 3.38, 0.12, darkMetalMat, -31.58, 2.2, i * 2.15);
  }
  addBox(0.16, 0.14, 17.6, darkMetalMat, -31.56, 2.95, 0.0);

  // 4 Sturdy Square Cream Front Portico Columns + 2 Side Columns (y = 0.48 .. 4.25m)
  const pavPierS = [-9.65, -3.55, 3.55, 9.65];
  for (const ps of pavPierS) {
    addBox(0.72, 3.78, 0.72, creamStuccoMat, pavFrontE - 0.25, 2.37, ps, {
      castShadow: true,
      tileUV: 3,
    });
  }
  // Portico upper lintel beam & floor slab band (y = 3.98 .. 4.48m)
  addBox(pavDepthE + 0.35, 0.5, pavWidthS + 0.3, creamStuccoMat, pavMidE + 0.12, 4.24, 0.0, {
    castShadow: true,
    tileUV: 4,
  });
  addBox(pavDepthE + 0.52, 0.18, pavWidthS + 0.48, whiteConcreteMat, pavMidE + 0.16, 4.46, 0.0, {
    tileUV: 4,
  });

  // Festive Scalloped Red-and-White Independence Cloth draped across central portico (Photo 1)
  pushGeo(
    createWavyClothGeometry(18.6, 0.86, 18, 0.08, 0.22, 6),
    redWhiteClothMat,
    pavFrontE + 0.22,
    3.66,
    0.0,
    { ry: Math.PI / 2, castShadow: false }
  );

  // 2nd Floor Pavilion Mass & Deeply Recessed Window Bays (y = 4.48 .. 8.08m)
  addBox(pavDepthE - 1.35, 3.6, pavWidthS - 0.2, creamStuccoMat, pavMidE - 0.65, 6.28, 0.0, {
    castShadow: true,
    tileUV: 4,
  });
  // Recessed dark horizontal window band across 2nd floor East face
  addBox(0.28, 2.55, 18.8, darkWindowGlassMat, pavFrontE - 1.18, 6.32, 0.0);
  // 2nd Floor projecting cream piers & mullions
  for (const ps of pavPierS) {
    addBox(1.15, 3.62, 0.76, creamStuccoMat, pavFrontE - 0.42, 6.28, ps, {
      castShadow: true,
      tileUV: 3,
    });
  }
  for (const ms of [-7.6, -5.6, -1.2, 1.2, 5.6, 7.6]) {
    addBox(0.18, 2.58, 0.14, darkMetalMat, pavFrontE - 1.02, 6.32, ms);
  }
  // 2nd-to-3rd floor horizontal concrete slab cornice (y = 7.92 .. 8.32m)
  addBox(pavDepthE + 0.4, 0.4, pavWidthS + 0.35, creamStuccoMat, pavMidE + 0.12, 8.12, 0.0, {
    castShadow: true,
    tileUV: 4,
  });

  // 3rd Floor Main Heritage Facade (y = 8.32 .. 11.55m)
  addBox(pavDepthE, 3.24, pavWidthS, creamStuccoMat, pavMidE, 9.94, 0.0, {
    castShadow: true,
    tileUV: 4,
  });
  // Vertical relief pilasters framing the 3 symmetrical 3rd-floor bays
  for (const ps of pavPierS) {
    addBox(0.32, 3.24, 0.74, creamStuccoMat, pavFrontE + 0.08, 9.94, ps, { tileUV: 3 });
  }
  // Iconic Circular Golden-Brown UNPAD Crest Emblem dead-center on 3rd floor (Photo 1)
  addCyl(1.36, 1.4, 0.14, 28, whiteConcreteMat, pavFrontE + 0.07, 9.96, 0.0, { rz: -Math.PI / 2 });
  addSignCircle(1.28, tiles.unpadCrest, pavFrontE + 0.16, 9.96, 0.0, Math.PI / 2);

  // Symmetrical Triplets of Dark Recessed Square Windows flanking the UNPAD crest (3 North + 3 South, Photo 1)
  for (const bayCenterS of [-6.6, 6.6]) {
    // Crisp continuous window sill & header lintel
    addBox(0.36, 0.18, 4.95, whiteConcreteMat, pavFrontE + 0.12, 9.12, bayCenterS);
    addBox(0.32, 0.16, 4.95, whiteConcreteMat, pavFrontE + 0.1, 10.68, bayCenterS);
    for (const off of [-1.52, 0.0, 1.52]) {
      const ws = bayCenterS + off;
      addBox(0.24, 1.42, 1.18, darkWindowGlassMat, pavFrontE + 0.02, 9.9, ws);
      addBox(0.26, 1.46, 0.12, creamStuccoMat, pavFrontE + 0.06, 9.9, ws - 0.62);
      addBox(0.26, 1.46, 0.12, creamStuccoMat, pavFrontE + 0.06, 9.9, ws + 0.62);
    }
  }
  // Side 3rd-floor ribbon windows on North & South faces of central pavilion for 360-deg realism
  for (const side of [-1, 1]) {
    addBox(12.5, 1.28, 0.24, darkWindowGlassMat, pavMidE + 0.8, 9.9, side * (pavWidthS * 0.5 + 0.02));
  }

  // Iconic Flared Wide Overhanging Off-White Concrete Canopy Eaves (y = 11.48 .. 12.68m, Photo 1!)
  pushGeo(
    createFlaredCanopyGeometry(pavDepthE + 0.6, pavWidthS + 0.6, pavDepthE + 3.2, pavWidthS + 4.4, 1.22),
    whiteConcreteMat,
    pavMidE + 0.55,
    11.48,
    0.0,
    { castShadow: true }
  );
  // Shallow Hipped Weathered Terracotta Clay-Tile Roof Cap atop central pavilion (y = 12.68 .. 14.72m)
  pushGeo(
    createHippedRoofGeometry(pavDepthE + 0.2, pavWidthS + 1.0, 2.05, 0.52, 2.8),
    terracottaRoofMat,
    pavMidE + 0.25,
    12.68,
    0.0,
    { castShadow: true }
  );

  // 6B. Twin Long 2-Story Flanking Wings (North: s = -48.5..-10.4m, South: s = +10.4..+48.5m)
  const wingFrontE = -33.5;
  const wingBackE = -47.5;
  const wingMidE = (wingFrontE + wingBackE) * 0.5;
  const wingDepthE = wingFrontE - wingBackE; // 14.0m
  const wingLenS = 38.1; // 10.4 -> 48.5

  for (const side of [-1, 1]) {
    const sInner = side * 10.4;
    const sOuter = side * 48.5;
    const sCenter = (sInner + sOuter) * 0.5;

    // Ground concrete plinth walkway
    addBox(wingDepthE + 0.6, 0.36, wingLenS + 0.2, whiteConcreteMat, wingMidE + 0.18, 0.18, sCenter, {
      tileUV: 4,
    });

    // Main recessed 2-story wing core mass (e = -35.1 .. -47.5m, y = 0.36 .. 7.82m)
    addBox(wingDepthE - 1.6, 7.46, wingLenS, creamStuccoMat, wingMidE - 0.8, 4.09, sCenter, {
      castShadow: true,
      tileUV: 4.5,
    });

    // Transitional textured concrete breeze-block (roster) link bay right next to central pavilion (Photo 1)
    addSignQuad(
      2.85,
      6.8,
      tiles.rosterScreen,
      wingFrontE - 0.32,
      4.02,
      side * 11.95,
      Math.PI / 2
    );

    // 2nd Floor Continuous Recessed Dark-Glass Window Band (s = 13.6 .. 47.8m)
    const winSpanS = 34.4;
    const winCenterS = side * (13.6 + winSpanS * 0.5);
    addBox(0.24, 2.22, winSpanS, darkWindowGlassMat, wingFrontE - 1.48, 6.02, winCenterS);
    // Ground Floor Recessed Corridor & Classroom Windows
    addBox(0.24, 2.68, winSpanS, darkWindowGlassMat, wingFrontE - 1.48, 2.28, winCenterS);

    // Horizontal cream floor slab band between ground & 2nd floor + spandrel sill
    addBox(2.1, 0.44, wingLenS, creamStuccoMat, wingFrontE - 0.9, 4.18, sCenter, {
      castShadow: true,
      tileUV: 3.5,
    });
    addBox(1.85, 0.72, wingLenS, creamStuccoMat, wingFrontE - 0.82, 4.62, sCenter, {
      tileUV: 3.5,
    });

    // Rhythmic Vertical Cream Concrete Colonnade Piers across both floors (10 piers -> 9 bays per wing!)
    const bayCount = 9;
    const bayStart = 13.5;
    const bayEnd = 48.2;
    const bayStep = (bayEnd - bayStart) / bayCount;
    for (let b = 0; b <= bayCount; b += 1) {
      const ps = side * (bayStart + b * bayStep);
      addBox(0.86, 7.48, 0.42, creamStuccoMat, wingFrontE - 0.43, 4.08, ps, {
        castShadow: true,
        tileUV: 3,
      });
      if (b < bayCount) {
        const midBayS = side * (bayStart + (b + 0.5) * bayStep);
        // Slim vertical cream window mullions subdividing each 2nd-floor bay into 3 crisp panes (Photo 1)
        for (const mOff of [-bayStep * 0.17, bayStep * 0.17]) {
          addBox(0.22, 2.26, 0.13, creamStuccoMat, wingFrontE - 1.32, 6.02, midBayS + mOff);
        }
        // Ground-floor wall-mounted white AC outdoor condenser units (every other bay, Photo 1!)
        if (b % 2 === 1) {
          addBox(0.32, 0.58, 0.84, paintedAccentMat, wingFrontE - 1.24, 3.24, midBayS + side * 0.55, {
            rgb: [0.91, 0.91, 0.89],
          });
          addBox(0.05, 0.42, 0.42, darkMetalMat, wingFrontE - 1.07, 3.24, midBayS + side * 0.55 - 0.14);
        }
      }
    }

    // Continuous Projecting Off-White Concrete Roof Fascia Band (y = 7.72 .. 8.54m, Photo 1)
    addBox(wingDepthE + 1.15, 0.82, wingLenS + 0.65, whiteConcreteMat, wingMidE + 0.2, 8.13, sCenter + side * 0.25, {
      castShadow: true,
      tileUV: 4,
    });

    // Crisp Dark "GEDUNG 1" Fascia Sign Plaque on BOTH North & South Wings (Photo 1!)
    addSignQuad(
      3.9,
      0.72,
      tiles.gedung1Fascia,
      wingFrontE + 0.82,
      8.13,
      side * 24.4,
      Math.PI / 2
    );

    // Long Weathered Reddish-Brown Clay-Tile Hipped Roof (y = 8.54 .. 11.48m, Photo 1 & 6!)
    pushGeo(
      createHippedRoofGeometry(wingDepthE + 1.7, wingLenS + 1.4, 2.94, 0.78, 3.0),
      terracottaRoofMat,
      wingMidE + 0.15,
      8.54,
      sCenter + side * 0.35,
      { castShadow: true }
    );
  }

  // =========================================================================
  // 7. FRONT PERIMETER FENCE, OPEN MAIN GATE (s = -6.5..+6.5m) & TWIN POS SATPAM
  // =========================================================================
  // Helper to place objects neatly aligned with the exact Jl. Dipati Ukur West sidewalk back edge
  const fenceWorldPos = (s: number, insetWestM = 0): [number, number] => [
    fenceEAtS(s) - insetWestM,
    s,
  ];

  /** Stepped cream concrete fence pillar */
  const addFencePillar = (
    s: number,
    width: number,
    height: number,
    insetWestM = 0,
    castShadow = false,
    at = fenceWorldPos,
    angle = fenceAngleY
  ) => {
    const [px, pz] = at(s, insetWestM);
    addBox(width + 0.08, 0.14, width + 0.08, creamStuccoMat, px, 0.07, pz, {
      ry: angle,
      castShadow,
    });
    addBox(width, height, width, creamStuccoMat, px, height * 0.5, pz, {
      ry: angle,
      castShadow,
      tileUV: 2.5,
    });
    addBox(width + 0.12, 0.1, width + 0.12, whiteConcreteMat, px, height + 0.05, pz, {
      ry: angle,
      castShadow,
    });
    pushGeo(
      new THREE.ConeGeometry((width + 0.06) * 0.72, 0.24, 4),
      whiteConcreteMat,
      px,
      height + 0.22,
      pz,
      { ry: angle + Math.PI * 0.25, castShadow }
    );
  };

  /** Ornate cream plinth + black wrought-iron fence stretch */
  const addPerimeterFenceStretch = (sStart: number, sEnd: number, bayTarget = 3.85,
    at = fenceWorldPos, angle = fenceAngleY, skipFirst = false) => {
    const span = sEnd - sStart;
    if (span <= 0.2) return;
    const bays = Math.max(1, Math.round(span / bayTarget));
    const step = span / bays;
    const plinthH = 0.76;
    const foundationDepth = options.foundationDepth ?? 0;
    const ironH = 1.48;

    for (let i = 0; i < bays; i += 1) {
      const sa = sStart + i * step;
      const sb = sa + step;
      const sm = (sa + sb) * 0.5;
      const bayLen = sb - sa;
      const [mx, mz] = at(sm);

      // Cream concrete plinth & stepped white coping
      addBox(0.32, plinthH + foundationDepth, bayLen, creamStuccoMat, mx, (plinthH - foundationDepth) * 0.5, mz, {
        ry: angle,
        tileUV: 3,
      });
      addBox(0.38, 0.08, bayLen, whiteConcreteMat, mx, plinthH + 0.04, mz, {
        ry: angle,
      });

      // Ornate black wrought-iron grille panel (alphaTest: 0.45)
      addPlane(bayLen - 0.36, ironH, wroughtIronFenceMat, mx, plinthH + 0.08 + ironH * 0.5, mz, {
        ry: angle + Math.PI / 2,
        repeatX: Math.max(1, Math.round(bayLen / 1.85)),
        repeatY: 1,
        castShadow: false,
      });

      if (i > 0) {
        addFencePillar(sa, 0.44, 2.26, 0, false, at, angle);
      }
    }
    if (!skipFirst) addFencePillar(sStart, 0.48, 2.34, 0, true, at, angle);
    addFencePillar(sEnd, 0.48, 2.34, 0, true, at, angle);
  };

  // Perimeter fence stretches North & South of the main entrance wing walls
  addPerimeterFenceStretch(-60.0, -10.2, 3.85);
  addPerimeterFenceStretch(10.2, 60.0, 3.85);

  const corner = UNPAD_FORK_FENCE.map(p => worldToLocalES(p.x, p.z));
  for (let i = 1; i < corner.length; i++) {
    const a = corner[i - 1], b = corner[i];
    const de = b.e - a.e, ds = b.s - a.s, length = Math.hypot(de, ds);
    const at = (m: number): [number, number] => [a.e + de * m / length, a.s + ds * m / length];
    addPerimeterFenceStretch(0, length, 3.85, at, Math.atan2(de, ds), i > 1);
  }

  // --- Main Entrance Gate Piers, Fluted Wing Walls & Folded Open Double Gate Leaves (Photo 5) ---
  // Main gate opening is strictly s = -6.5 .. +6.5m (13.0m clear!)
  for (const side of [-1, 1]) {
    // Tall main gate pier centered at s = ±6.84m (half-width 0.31m -> inner face at ±6.53m, 100% clear of ±6.5m!)
    addFencePillar(side * 6.84, 0.62, 2.54, 0.02, true);

    // Decorative cream masonry wing wall spanning s = ±6.84 .. ±10.2m (Photo 5 right!)
    const wMidS = side * 8.52;
    const wSpan = 3.36;
    const [wx, wz] = fenceWorldPos(wMidS);
    addBox(0.38, 1.56, wSpan, creamStuccoMat, wx, 0.78, wz, {
      ry: fenceAngleY,
      castShadow: true,
      tileUV: 2.8,
    });
    addBox(0.44, 0.12, wSpan + 0.06, whiteConcreteMat, wx, 1.62, wz, { ry: fenceAngleY });
    // Decorative vertical cream recessed pilasters along wing wall
    for (let k = -1; k <= 1; k += 1) {
      const [rx, rz] = fenceWorldPos(wMidS + k * 0.85, -0.02);
      addBox(0.44, 1.36, 0.16, whiteConcreteMat, rx, 0.82, rz, { ry: fenceAngleY });
    }
    // Upper ornate black iron cresting above wing wall
    addPlane(wSpan - 0.3, 0.86, wroughtIronFenceMat, wx, 2.1, wz, {
      ry: fenceAngleY + Math.PI / 2,
      repeatX: 2,
      repeatY: 0.65,
    });

    // Open black wrought-iron double gate leaf folded neatly back INSIDE the wing wall (Photo 5!)
    // Solid dark steel X-braced lower panel + tall wrought-iron spear picket upper half
    const leafS = side * 9.05;
    const leafW = 4.35;
    const [lx, lz] = fenceWorldPos(leafS, 0.56);
    addBox(0.09, 0.96, leafW, darkMetalMat, lx, 0.52, lz, { ry: fenceAngleY });
    addBox(0.11, 0.08, leafW, darkMetalMat, lx, 1.02, lz, { ry: fenceAngleY });
    addBox(0.11, 0.08, leafW, darkMetalMat, lx, 2.26, lz, { ry: fenceAngleY });
    addPlane(leafW - 0.08, 1.24, wroughtIronFenceMat, lx, 1.64, lz, {
      ry: fenceAngleY + Math.PI / 2,
      repeatX: 3,
      repeatY: 0.85,
    });
  }

  // Campus entrance nameplate plaque mounted on South main gate pier facing Jl. Dipati Ukur (+X)
  {
    const [px, pz] = fenceWorldPos(6.84, -0.34);
    addSignQuad(0.54, 0.24, tiles.dipatiUkurPlaque, px, 1.65, pz, fenceAngleY + Math.PI / 2);
  }

  // 3 Orange-and-White Flexible Plastic Entry Bollards across driveway mouth (Photos 1, 3, 5)
  for (const bs of [-3.25, 0.0, 3.25]) {
    const be = fenceEAtS(bs) - 6.8;
    // Weighted black square rubber base
    addBox(0.28, 0.05, 0.28, darkMetalMat, be, 0.04, bs);
    // Bright orange flexible cylinder body
    addCyl(0.055, 0.062, 0.78, 10, paintedAccentMat, be, 0.45, bs, { rgb: [0.94, 0.32, 0.1] });
    // Twin crisp reflective white collar stripes
    addCyl(0.059, 0.06, 0.11, 10, paintedAccentMat, be, 0.68, bs, { rgb: [0.96, 0.97, 0.98] });
    addCyl(0.061, 0.062, 0.11, 10, paintedAccentMat, be, 0.48, bs, { rgb: [0.96, 0.97, 0.98] });
  }

  // --- Twin Cream-and-Stone Security Booths (`Pos Satpam`, Photos 3 & 4) ---
  for (const side of [-1, 1]) {
    // North booth centered at s = -11.3m, South booth centered at s = +11.3m
    // Inner face at s = ±8.5m -> strictly clear of s = -6.5..+6.5m gate opening!
    const bCenterS = side * 11.3;
    const bW_E = 4.6; // E-W width
    const bD_S = 5.6; // N-S length
    const [bCenterE, _bz] = fenceWorldPos(bCenterS, 4.75);
    void _bz;

    // Raised concrete booth apron + yellow-and-black curb lip (aligned to campus driveway grid)
    addBox(bW_E + 0.9, 0.14, bD_S + 0.8, whiteConcreteMat, bCenterE, 0.07, bCenterS, {
      tileUV: 3,
    });
    const apronLoop: Array<[number, number]> = [
      [bCenterE - bW_E * 0.5 - 0.45, bCenterS - bD_S * 0.5 - 0.4],
      [bCenterE + bW_E * 0.5 + 0.45, bCenterS - bD_S * 0.5 - 0.4],
      [bCenterE + bW_E * 0.5 + 0.45, bCenterS + bD_S * 0.5 + 0.4],
      [bCenterE - bW_E * 0.5 - 0.45, bCenterS + bD_S * 0.5 + 0.4],
    ];
    pushGeo(createCurbLoopGeometry(apronLoop, 0.18, 0.15, 0.01, 1.35), curbStripeMat, 0, 0, 0);

    // Main cream plastered booth core (y = 0.14 .. 2.76m)
    addBox(bW_E, 2.62, bD_S, creamStuccoMat, bCenterE, 1.45, bCenterS, {
      castShadow: true,
      tileUV: 3,
    });
    // Dark natural split-stone (`batu alam`) lower cladding wainscot (y = 0.14 .. 1.12m, Photo 4!)
    addBox(bW_E + 0.08, 0.98, bD_S + 0.08, darkStoneMat, bCenterE, 0.63, bCenterS, {
      tileUV: 2.2,
    });
    // Full-height dark natural split-stone corner pilasters (Photo 4!)
    for (const ce of [-bW_E * 0.48, bW_E * 0.48]) {
      for (const cs of [-bD_S * 0.48, bD_S * 0.48]) {
        addBox(0.56, 2.64, 0.56, darkStoneMat, bCenterE + ce, 1.46, bCenterS + cs, {
          tileUV: 2,
        });
      }
    }

    // Observation glass windows facing the entrance driveway & campus forecourt (Photo 4)
    const driveFaceS = bCenterS - side * (bD_S * 0.5 + 0.03);
    addBox(2.25, 1.28, 0.1, darkWindowGlassMat, bCenterE - 0.25, 1.84, driveFaceS);
    addBox(2.36, 0.08, 0.16, darkMetalMat, bCenterE - 0.25, 1.18, driveFaceS);
    addBox(2.36, 0.08, 0.16, darkMetalMat, bCenterE - 0.25, 2.48, driveFaceS);
    // Security doorway opening recessed near gate corner
    addBox(0.95, 2.15, 0.14, darkMetalMat, bCenterE + 1.45, 1.22, driveFaceS);

    // West observation window facing roundabout
    addBox(0.1, 1.28, 2.6, darkWindowGlassMat, bCenterE - bW_E * 0.5 - 0.03, 1.84, bCenterS);

    // POS SATPAM nameplate sign mounted above driveway window
    addSignQuad(
      1.65,
      0.46,
      tiles.posSatpamSign,
      bCenterE - 0.2,
      2.66,
      driveFaceS - side * 0.05,
      side > 0 ? Math.PI : 0
    );

    // Cantilevered flat overhanging concrete roof slab (y = 2.76 .. 3.12m, Photo 4)
    const roofW = bW_E + 1.15;
    const roofD = bD_S + 1.15;
    addBox(roofW, 0.36, roofD, creamStuccoMat, bCenterE, 2.94, bCenterS, {
      castShadow: true,
      tileUV: 3,
    });

    // Festive scalloped red-and-white independence cloth bunting wrapped around all 4 eaves (Photos 3 & 4!)
    pushGeo(
      createWavyClothGeometry(roofW + 0.08, 0.42, 12, 0.06, 0.16, 4),
      redWhiteClothMat,
      bCenterE,
      2.88,
      bCenterS - side * (roofD * 0.5 + 0.04),
      { ry: side > 0 ? Math.PI : 0 }
    );
    pushGeo(
      createWavyClothGeometry(roofW + 0.08, 0.42, 12, 0.06, 0.16, 4),
      redWhiteClothMat,
      bCenterE,
      2.88,
      bCenterS + side * (roofD * 0.5 + 0.04),
      { ry: side > 0 ? 0 : Math.PI }
    );
    pushGeo(
      createWavyClothGeometry(roofD + 0.08, 0.42, 12, 0.06, 0.16, 4),
      redWhiteClothMat,
      bCenterE - roofW * 0.5 - 0.04,
      2.88,
      bCenterS,
      { ry: -Math.PI / 2 }
    );
    pushGeo(
      createWavyClothGeometry(roofD + 0.08, 0.42, 12, 0.06, 0.16, 4),
      redWhiteClothMat,
      bCenterE + roofW * 0.5 + 0.04,
      2.88,
      bCenterS,
      { ry: Math.PI / 2 }
    );

    // Metal folding security chair tucked outside booth doorway (Photos 4 & 5!)
    const chE = bCenterE + 2.35;
    const chS = bCenterS - side * 2.45;
    const chYaw = side * 0.35;
    const cosCh = Math.cos(chYaw);
    const sinCh = Math.sin(chYaw);
    addBox(0.46, 0.05, 0.44, darkMetalMat, chE, 0.46, chS, { ry: chYaw });
    addBox(
      0.05,
      0.46,
      0.44,
      darkMetalMat,
      chE + 0.2 * cosCh,
      0.72,
      chS - 0.2 * sinCh,
      { ry: chYaw }
    );
    for (const lx of [-0.18, 0.18]) {
      for (const lz of [-0.18, 0.18]) {
        addCyl(
          0.016,
          0.016,
          0.46,
          6,
          darkMetalMat,
          chE + lx * cosCh + lz * sinCh,
          0.23,
          chS - lx * sinCh + lz * cosCh
        );
      }
    }
  }

  // --- Wheeled Plastic Trash Bins: Yellow (North) & Dark-Grey (South) (Photos 3 & 5) ---
  const addWheeledTrashBin = (s: number, rgb: readonly [number, number, number]) => {
    const [bx, bz] = fenceWorldPos(s, 1.65);
    addBox(0.52, 0.86, 0.48, paintedAccentMat, bx, 0.49, bz, { ry: fenceAngleY, rgb });
    addBox(0.56, 0.1, 0.54, paintedAccentMat, bx, 0.96, bz, { ry: fenceAngleY, rgb });
    addCyl(0.08, 0.08, 0.52, 8, darkMetalMat, bx - 0.2, 0.09, bz, { rx: Math.PI / 2 });
  };
  addWheeledTrashBin(-7.8, [0.92, 0.78, 0.1]); // Bright yellow North bin (Photo 3 & 5)
  addWheeledTrashBin(7.9, [0.22, 0.24, 0.26]); // Dark charcoal-grey South bin (Photo 5)

  // --- Static Parked White `PATROLI` Security Motorcycle beside South Pos Satpam (Photo 4) ---
  {
    const mE = fenceEAtS(8.1) - 7.85;
    const mS = 7.75;
    const mYaw = -0.78;
    const cosY = Math.cos(mYaw);
    const sinY = Math.sin(mYaw);
    const toBike = (lx: number, lz: number): [number, number] => [
      mE + lx * cosY + lz * sinY,
      mS - lx * sinY + lz * cosY,
    ];

    // Front & rear rubber tires + silver alloy hubs
    for (const lz of [-0.66, 0.66]) {
      const [wx, wz] = toBike(0, lz);
      addCyl(0.3, 0.3, 0.12, 12, darkMetalMat, wx, 0.31, wz, { ry: mYaw, rz: Math.PI / 2 });
      addCyl(0.16, 0.16, 0.13, 10, paintedAccentMat, wx, 0.31, wz, {
        ry: mYaw,
        rz: Math.PI / 2,
        rgb: [0.76, 0.78, 0.82],
      });
    }
    // Engine block & chrome exhaust pipe
    const [ex, ez] = toBike(0, 0.02);
    addBox(0.32, 0.38, 0.56, darkMetalMat, ex, 0.48, ez, { ry: mYaw });
    const [px, pz] = toBike(0.22, -0.22);
    addCyl(0.055, 0.065, 0.78, 8, darkMetalMat, px, 0.4, pz, { ry: mYaw, rx: Math.PI * 0.44 });
    // White sculpted fuel tank & side cowls
    const [tx, tz] = toBike(0, 0.22);
    addBox(0.38, 0.3, 0.58, paintedAccentMat, tx, 0.84, tz, {
      ry: mYaw,
      rgb: [0.94, 0.95, 0.97],
    });
    // `PATROLI` blue-and-red checkered side tank decal on both flanks (Photo 4)
    for (const side of [-1, 1]) {
      const [dx, dz] = toBike(side * 0.205, 0.22);
      addSignQuad(0.46, 0.22, tiles.patroliDecal, dx, 0.84, dz, mYaw + side * (Math.PI / 2));
    }
    // Black stepped rider seat & white rear tail fairing
    const [sx, sz] = toBike(0, -0.32);
    addBox(0.32, 0.14, 0.68, darkMetalMat, sx, 0.8, sz, { ry: mYaw, rx: -0.08 });
    const [rx, rz] = toBike(0, -0.62);
    addBox(0.26, 0.18, 0.42, paintedAccentMat, rx, 0.88, rz, {
      ry: mYaw,
      rgb: [0.94, 0.95, 0.97],
    });
    // Telescopic front forks, headlight cowl & handlebars
    const [fx, fz] = toBike(0, 0.54);
    addCyl(0.032, 0.036, 0.82, 8, darkMetalMat, fx, 0.68, fz, { ry: mYaw, rx: -0.32 });
    const [hx, hz] = toBike(0, 0.66);
    addBox(0.24, 0.22, 0.22, paintedAccentMat, hx, 0.96, hz, {
      ry: mYaw,
      rgb: [0.95, 0.96, 0.98],
    });
    const [bx, bz] = toBike(0, 0.48);
    addBox(0.74, 0.045, 0.045, darkMetalMat, bx, 1.06, bz, { ry: mYaw });
  }

  // --- 8 Tall Vertical Red-and-White `Umbul-Umbul` Independence Flags (Photos 3 & 5) ---
  const umbulPositionsS = [-18.5, -14.5, -10.8, -8.1, 8.1, 10.8, 14.5, 18.5];
  for (let i = 0; i < umbulPositionsS.length; i += 1) {
    const us = umbulPositionsS[i];
    const [ux, uz] = fenceWorldPos(us, 0.62);
    addCyl(0.028, 0.042, 5.4, 6, darkMetalMat, ux, 2.7, uz);
    pushGeo(
      createWavyClothGeometry(0.68, 3.2, 6, 0.09),
      redWhiteClothMat,
      ux - 0.18,
      3.72,
      uz + (i % 2 === 0 ? 0.28 : -0.28),
      { ry: fenceAngleY + 0.35 + (i % 3) * 0.12 }
    );
  }

  // --- 2 Iconic Sky-Blue Curved Street-Lamp Poles flanking Main Gate (Photos 4 & 5) ---
  for (const side of [-1, 1]) {
    const ls = side * 7.85;
    const [lx, lz] = fenceWorldPos(ls, 0.72);
    const bluePoleRgb: readonly [number, number, number] = [0.16, 0.48, 0.78];
    addCyl(0.065, 0.11, 7.2, 8, paintedAccentMat, lx, 3.6, lz, { rgb: bluePoleRgb });
    // Graceful curving upper mast arm projecting over entry apron
    addBox(0.09, 0.09, 1.65, paintedAccentMat, lx - 0.65, 7.36, lz - side * 0.35, {
      ry: side * 0.45,
      rx: -0.22,
      rgb: bluePoleRgb,
    });
    // White LED luminaire head
    addBox(0.42, 0.12, 0.24, paintedAccentMat, lx - 1.32, 7.52, lz - side * 0.68, {
      rgb: [0.94, 0.95, 0.97],
    });
  }

  // --- Tall Vertical White `79 · Nusantara Baru Indonesia Maju` Billboard on North Lawn (Photo 3) ---
  {
    const bbE = 13.5;
    const bbS = -34.0;
    const bbYaw = 0.22; // Angled slightly SE toward visitors entering the main gate (Photo 3!)
    const sinB = Math.sin(bbYaw);
    const cosB = Math.cos(bbYaw);
    // Twin dark steel support stilts aligned flush under the rotated billboard frame
    addBox(0.18, 1.25, 0.18, darkMetalMat, bbE - 1.1 * cosB, 0.68, bbS + 1.1 * sinB, { ry: bbYaw });
    addBox(0.18, 1.25, 0.18, darkMetalMat, bbE + 1.1 * cosB, 0.68, bbS - 1.1 * sinB, { ry: bbYaw });
    // Billboard steel box frame
    addBox(3.32, 5.64, 0.22, darkMetalMat, bbE, 4.02, bbS, { ry: bbYaw, castShadow: true });
    // Front (+Z facing South-East toward entrance) & rear `79` graphic faces from signAtlas
    addSignQuad(3.16, 5.46, tiles.billboard79, bbE + sinB * 0.13, 4.02, bbS + cosB * 0.13, bbYaw);
    addSignQuad(
      3.16,
      5.46,
      tiles.billboard79,
      bbE - sinB * 0.13,
      4.02,
      bbS - cosB * 0.13,
      bbYaw + Math.PI
    );
  }

  // =========================================================================
  // 8. SIGNATURE TROPICAL LANDSCAPE: ROYAL PALMS (`PALEM RAJA`),
  //    ANGSANA GATE SHADE TREES & LOW FAN PALMS / CYCADS
  // =========================================================================

  /** Towering Royal Palm (`Palem Raja`) with smooth ringed grey trunk, green crownshaft & feathery crown */
  const addRoyalPalm = (x: number, z: number, height: number, seed: number) => {
    const trunkH = height - 2.3;
    const palmGrey: readonly [number, number, number] = [0.76, 0.75, 0.72];
    const crownGreen: readonly [number, number, number] = [0.24, 0.56, 0.2];

    // Lower slightly-swollen pale-grey ringed concrete-smooth trunk
    addCyl(0.32, 0.38, trunkH * 0.45, 9, barkMat, x, trunkH * 0.225, z, {
      castShadow: true,
      rgb: palmGrey,
    });
    // Upper tapered pale-grey ringed trunk
    addCyl(0.22, 0.32, trunkH * 0.55, 9, barkMat, x, trunkH * 0.45 + trunkH * 0.275, z, {
      castShadow: true,
      rgb: palmGrey,
    });
    // Glossy bright-green cylindrical crownshaft
    addCyl(0.24, 0.27, 2.25, 9, foliageCanopyMat, x, trunkH + 1.1, z, {
      castShadow: true,
      rgb: crownGreen,
    });

    // 12 Graceful Arching Feathery Fronds radiating in 2 natural tiers (Photo 1 & 3!)
    const crownY = trunkH + 2.05;
    for (let i = 0; i < 12; i += 1) {
      const upper = i >= 6;
      const yaw = ((i % 6) / 6) * Math.PI * 2 + (upper ? 0.52 : 0) + hash01(seed + i * 3) * 0.26;
      const len = (upper ? 3.55 : 4.25) + hash01(seed + i * 7) * 0.5;
      const pitch = upper ? -0.34 : 0.14;
      pushGeo(
        createPalmFrondGeometry(len, 1.38, upper ? 0.22 : 0.32),
        palmFrondMat,
        x,
        crownY + (upper ? 0.25 : 0),
        z,
        { rx: pitch, ry: yaw, castShadow: i % 2 === 0 }
      );
    }
  };

  /** Low Ornamental Fan Palm / Cycad (`Pakis Haji`, Photos 1 & 4) */
  const addLowPalmCluster = (x: number, z: number, scale: number, seed: number) => {
    addCyl(0.18 * scale, 0.24 * scale, 0.85 * scale, 7, barkMat, x, 0.42 * scale, z, {
      rgb: [0.46, 0.38, 0.3],
    });
    for (let i = 0; i < 8; i += 1) {
      const yaw = (i / 8) * Math.PI * 2 + hash01(seed + i) * 0.3;
      pushGeo(
        createPalmFrondGeometry(1.75 * scale, 0.82 * scale, 0.25),
        palmFrondMat,
        x,
        0.82 * scale,
        z,
        { rx: -0.22 + (i % 2) * 0.28, ry: yaw, castShadow: false }
      );
    }
  };

  /** Spreading Bandung Heritage Angsana / Flamboyant Campus Shade Tree */
  const addShadeTree = (
    x: number,
    z: number,
    trunkH: number,
    canopyR: number,
    seed: number,
    canopyRgb: readonly [number, number, number] = [0.24, 0.44, 0.18]
  ) => {
    const darkBark: readonly [number, number, number] = [0.36, 0.31, 0.26];
    addCyl(canopyR * 0.085, canopyR * 0.14, trunkH, 8, barkMat, x, trunkH * 0.5, z, {
      castShadow: true,
      rgb: darkBark,
    });
    // Spreading main boughs
    for (let b = 0; b < 3; b += 1) {
      const ba = (b / 3) * Math.PI * 2 + hash01(seed + b) * 0.5;
      addCyl(
        canopyR * 0.04,
        canopyR * 0.075,
        trunkH * 0.55,
        6,
        barkMat,
        x + Math.cos(ba) * canopyR * 0.22,
        trunkH * 0.92,
        z + Math.sin(ba) * canopyR * 0.22,
        { rx: Math.sin(ba) * 0.45, rz: -Math.cos(ba) * 0.45, rgb: darkBark }
      );
    }
    // Multi-lobed organic spreading leaf canopy
    const lobes: ReadonlyArray<readonly [number, number, number, number]> = [
      [0, trunkH + canopyR * 0.42, 0, canopyR * 0.96],
      [-canopyR * 0.55, trunkH + canopyR * 0.24, -canopyR * 0.28, canopyR * 0.72],
      [canopyR * 0.52, trunkH + canopyR * 0.26, -canopyR * 0.3, canopyR * 0.74],
      [-canopyR * 0.36, trunkH + canopyR * 0.22, canopyR * 0.54, canopyR * 0.68],
      [canopyR * 0.42, trunkH + canopyR * 0.2, canopyR * 0.46, canopyR * 0.7],
      [0.15, trunkH + canopyR * 0.78, -0.1, canopyR * 0.64],
    ];
    for (let i = 0; i < lobes.length; i += 1) {
      const [ox, oy, oz, r] = lobes[i];
      const tint = 0.92 + hash01(seed + i * 11) * 0.16;
      pushGeo(
        createBranchSpray(2 * r),
        treeFoliage(foliageCanopyMat),
        x + ox,
        oy,
        z + oz,
        {
          sx: 1.24,
          sy: 0.68,
          sz: 1.22,
          ry: hash01(seed + i * 5) * Math.PI,
          castShadow: i === 0 || i === 1 || i === 2,
          rgb: [
            Math.min(1, canopyRgb[0] * tint),
            Math.min(1, canopyRgb[1] * tint),
            Math.min(1, canopyRgb[2] * tint),
          ],
        }
      );
    }
  };

  // Signature Trio (+1) of Towering Royal Palms (`Palem Raja`) on North-East Lawn (Photos 1, 3, 6!)
  addRoyalPalm(0.5, -31.0, 16.2, 11);
  addRoyalPalm(-5.5, -33.2, 17.4, 23);
  addRoyalPalm(-11.5, -35.6, 15.8, 37);
  addRoyalPalm(-17.8, -38.8, 16.6, 51);

  // Towering Heritage Angsana Shade Trees arching over Main Gate, Pos Satpam & Fence Belt (Photos 3, 4, 5)
  const gateAngsanaSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    [-54.0, 6.2, 5.4, 101],
    [-42.5, 6.6, 5.8, 102],
    [-31.0, 6.4, 5.5, 103],
    [-19.5, 6.8, 6.2, 104],
    [-15.2, 7.2, 6.6, 105], // Towering North gate shade canopy arching over North Pos Satpam!
    [15.2, 7.2, 6.6, 106],  // Towering South gate shade canopy arching over South Pos Satpam!
    [20.5, 6.8, 6.0, 107],
    [32.0, 6.5, 5.6, 108],
    [43.5, 6.4, 5.8, 109],
    [54.5, 6.0, 5.2, 110],
  ];
  for (const [ts, trH, canR, seed] of gateAngsanaSpecs) {
    const [tx, tz] = fenceWorldPos(ts, 5.8 + hash01(seed) * 2.4);
    addShadeTree(tx, tz, trH, canR, seed, [0.22, 0.42, 0.17]);
  }

  // Shade the bend behind the railings, leaving the paved shoulders clear.
  for (let i = 0; i < corner.length - 1; i++) {
    const p = corner[i];
    addShadeTree(p.e - 2.5, p.s + 2.6, 6.5, 6.1, 120 + i, [0.22, 0.42, 0.17]);
  }
  addShadeTree(-6, corner[0].s + 2.6, 6.3, 6, 129, [0.22, 0.42, 0.17]);

  // Wide Spreading Ornamental Campus Trees framing Gedung 1 North & South Wings (Photo 1 & 6)
  addShadeTree(-21.0, -29.5, 4.4, 4.4, 201, [0.28, 0.47, 0.21]);
  addShadeTree(-21.5, 30.5, 4.5, 4.6, 202, [0.27, 0.46, 0.2]);
  addShadeTree(-16.0, 44.5, 4.8, 5.0, 203, [0.24, 0.44, 0.19]);
  addShadeTree(-22.0, -49.0, 5.2, 5.2, 204, [0.23, 0.42, 0.18]);
  addShadeTree(-22.0, 52.0, 5.2, 5.2, 205, [0.23, 0.42, 0.18]);

  // Low Fan Palms / Cycads (`Pakis Haji`) lining North & South lawn edges (Photos 1 & 4)
  const lowPalmSpots: ReadonlyArray<readonly [number, number, number, number]> = [
    [-14.5, -28.0, 1.15, 301],
    [-8.5, -28.2, 1.05, 302],
    [-2.5, -28.4, 1.1, 303],
    [4.5, -28.6, 1.0, 304],
    [-14.5, 28.0, 1.15, 305],
    [-8.5, 28.2, 1.05, 306],
    [-2.5, 28.4, 1.1, 307],
    [4.5, 28.6, 1.0, 308],
    [10.6, -7.8, 0.92, 309],
    [10.6, 7.8, 0.92, 310],
  ];
  for (const [px, pz, sc, seed] of lowPalmSpots) {
    addLowPalmCluster(px, pz, sc, seed);
  }

  // =========================================================================
  // 9. FLUSH MERGED BUCKETS INTO SINGLE-MATERIAL STATIC MESHES
  // =========================================================================
  let batchIdx = 0;
  for (const bucket of buckets.values()) {
    if (bucket.parts.length === 0) continue;
    const merged =
      bucket.parts.length === 1
        ? bucket.parts[0]
        : mergeGeometries(bucket.parts, false);
    if (bucket.parts.length > 1) {
      for (const p of bucket.parts) p.dispose();
    }
    if (!merged) continue;
    trackGeo(merged);
    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.name = `UnpadDipatiUkurFrontBatch_${batchIdx++}`;
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    mesh.frustumCulled = true;
    group.add(mesh);
  }

  return {
    group,
    signAtlasOverflow,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      group.parent?.remove(group);
      signAtlas.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
