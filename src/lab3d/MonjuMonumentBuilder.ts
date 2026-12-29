import * as THREE from 'three';
import { polishedFloor } from './floorMaterial';
import { applyBandungElevationToObject } from './bandungElevationProfile';
import { MONJU_PLAN as P, monjuLocalGroundOffset, monjuWingHeight } from './monjuLayout';

export interface MonjuMonumentHandle {
  /** Built in the monument frame: +X = East, +Z = South (the front), Y up from the sidewalk datum. */
  group: THREE.Group;
  dispose: () => void;
}

type Rgb = readonly [number, number, number];
type V3 = readonly [number, number, number];

const DEG = Math.PI / 180;
/** Fluted cladding texture repeat: 1.0m wide (8 flutes) x 1.9m tall (one panel course). */
const FLUTE_U = 1.0;
const FLUTE_V = 1.9;

/** Collects flat triangle soup with position / normal / uv / colour, ready to become one merged mesh. */
class TriAcc {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];

  /**
   * Adds quad a-b-c-d. `n` is the wanted face normal (one, or one per corner); the winding is flipped
   * when needed so the quad always faces along it.
   */
  quad(
    a: V3,
    b: V3,
    c: V3,
    d: V3,
    n: V3 | readonly [V3, V3, V3, V3],
    rgb: Rgb,
    uvs: readonly [number, number, number, number, number, number, number, number] = [0.03, 0.5, 0.03, 0.5, 0.03, 0.5, 0.03, 0.5]
  ): void {
    const ns = (typeof n[0] === 'number' ? [n, n, n, n] : n) as readonly [V3, V3, V3, V3];
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let gx = uy * vz - uz * vy;
    let gy = uz * vx - ux * vz;
    let gz = ux * vy - uy * vx;
    if (gx * gx + gy * gy + gz * gz < 1e-12) {
      // Degenerate first triangle (e.g. a blade tip): judge the winding by the second one
      const wx = d[0] - a[0];
      const wy = d[1] - a[1];
      const wz = d[2] - a[2];
      gx = vy * wz - vz * wy;
      gy = vz * wx - vx * wz;
      gz = vx * wy - vy * wx;
      if (gx * gx + gy * gy + gz * gz < 1e-12) return;
    }
    const flip = gx * ns[0][0] + gy * ns[0][1] + gz * ns[0][2] < 0;
    const order = flip ? [0, 3, 2, 0, 2, 1] : [0, 1, 2, 0, 2, 3];
    const pts = [a, b, c, d];
    for (const i of order) {
      this.pos.push(pts[i][0], pts[i][1], pts[i][2]);
      this.nor.push(ns[i][0], ns[i][1], ns[i][2]);
      this.uv.push(uvs[i * 2], uvs[i * 2 + 1]);
      this.col.push(rgb[0], rgb[1], rgb[2]);
    }
  }

  /** Appends any geometry (already placed) with one colour; its UVs are scaled by (su, sv). */
  append(geo: THREE.BufferGeometry, rgb: Rgb, su = 1, sv = 1): void {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const t = g.getAttribute('uv');
    for (let i = 0; i < p.count; i += 1) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.uv.push(t ? t.getX(i) * su : 0, t ? t.getY(i) * sv : 0);
      this.col.push(rgb[0], rgb[1], rgb[2]);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  }

  toGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeBoundingSphere();
    return geo;
  }
}

interface Station {
  ix: number;
  iz: number;
  ox: number;
  oz: number;
  /** Top height above `baseY` on the inner / outer edge. */
  hi: number;
  ho: number;
}

/**
 * Vertical wall swept along plan stations: an outer face, an inner face, a top and two end caps.
 * Used for the wing shells (arcs), the bambu-runcing blades (arc + chord) and the pleated Garuda wall.
 */
function addRibbon(
  acc: TriAcc,
  st: readonly Station[],
  baseY: number,
  rgb: Rgb,
  topRgb: Rgb,
  opts: { faceted?: boolean; caps?: boolean } = {}
): void {
  const n = st.length;
  // Side reference: which way is "outer" at each station (blade tips are degenerate, so borrow a neighbour's)
  const ref: Array<[number, number]> = [];
  for (let k = 0; k < n; k += 1) {
    let dx = st[k].ox - st[k].ix;
    let dz = st[k].oz - st[k].iz;
    for (let j = 1; j < n && dx * dx + dz * dz < 1e-8; j += 1) {
      const m = k + j < n ? k + j : k - j;
      if (m >= 0 && m < n) {
        dx = st[m].ox - st[m].ix;
        dz = st[m].oz - st[m].iz;
      }
    }
    const len = Math.hypot(dx, dz) || 1;
    ref.push([dx / len, dz / len]);
  }
  const sideNormal = (ax: number, az: number, bx: number, bz: number, rx: number, rz: number): V3 => {
    const tx = bx - ax;
    const tz = bz - az;
    const len = Math.hypot(tx, tz);
    if (len < 1e-8) return [rx, 0, rz];
    let nx = tz / len;
    let nz = -tx / len;
    if (nx * rx + nz * rz < 0) {
      nx = -nx;
      nz = -nz;
    }
    return [nx, 0, nz];
  };
  const outerN: V3[] = [];
  const innerN: V3[] = [];
  for (let k = 0; k < n; k += 1) {
    const a = st[Math.max(0, k - 1)];
    const b = st[Math.min(n - 1, k + 1)];
    outerN.push(sideNormal(a.ox, a.oz, b.ox, b.oz, ref[k][0], ref[k][1]));
    innerN.push(sideNormal(a.ix, a.iz, b.ix, b.iz, -ref[k][0], -ref[k][1]));
  }

  let uOuter = 0;
  let uInner = 0;
  for (let k = 0; k < n - 1; k += 1) {
    const a = st[k];
    const b = st[k + 1];
    const lenO = Math.hypot(b.ox - a.ox, b.oz - a.oz);
    const lenI = Math.hypot(b.ix - a.ix, b.iz - a.iz);
    const nOa = opts.faceted ? sideNormal(a.ox, a.oz, b.ox, b.oz, ref[k][0], ref[k][1]) : outerN[k];
    const nOb = opts.faceted ? nOa : outerN[k + 1];
    const nIa = opts.faceted ? sideNormal(a.ix, a.iz, b.ix, b.iz, -ref[k][0], -ref[k][1]) : innerN[k];
    const nIb = opts.faceted ? nIa : innerN[k + 1];
    // Outer face
    acc.quad(
      [a.ox, baseY, a.oz],
      [b.ox, baseY, b.oz],
      [b.ox, baseY + b.ho, b.oz],
      [a.ox, baseY + a.ho, a.oz],
      [nOa, nOb, nOb, nOa],
      rgb,
      [uOuter / FLUTE_U, 0, (uOuter + lenO) / FLUTE_U, 0, (uOuter + lenO) / FLUTE_U, b.ho / FLUTE_V, uOuter / FLUTE_U, a.ho / FLUTE_V]
    );
    // Inner face
    acc.quad(
      [a.ix, baseY, a.iz],
      [b.ix, baseY, b.iz],
      [b.ix, baseY + b.hi, b.iz],
      [a.ix, baseY + a.hi, a.iz],
      [nIa, nIb, nIb, nIa],
      rgb,
      [uInner / FLUTE_U, 0, (uInner + lenI) / FLUTE_U, 0, (uInner + lenI) / FLUTE_U, b.hi / FLUTE_V, uInner / FLUTE_U, a.hi / FLUTE_V]
    );
    // Top
    acc.quad(
      [a.ix, baseY + a.hi, a.iz],
      [a.ox, baseY + a.ho, a.oz],
      [b.ox, baseY + b.ho, b.oz],
      [b.ix, baseY + b.hi, b.iz],
      [0, 1, 0],
      topRgb
    );
    uOuter += lenO;
    uInner += lenI;
  }
  if (opts.caps !== false) {
    for (const [k, other] of [
      [0, 1],
      [n - 1, n - 2],
    ] as const) {
      const s = st[k];
      const o = st[other];
      const w = Math.hypot(s.ox - s.ix, s.oz - s.iz);
      if (w < 1e-6) continue;
      // Cap faces away from the rest of the wall
      const awayX = (s.ox + s.ix) / 2 - (o.ox + o.ix) / 2;
      const awayZ = (s.oz + s.iz) / 2 - (o.oz + o.iz) / 2;
      const len = Math.hypot(awayX, awayZ) || 1;
      acc.quad(
        [s.ix, baseY, s.iz],
        [s.ox, baseY, s.oz],
        [s.ox, baseY + s.ho, s.oz],
        [s.ix, baseY + s.hi, s.iz],
        [awayX / len, 0, awayZ / len],
        rgb,
        [0, 0, w / FLUTE_U, 0, w / FLUTE_U, s.ho / FLUTE_V, 0, s.hi / FLUTE_V]
      );
    }
  }
}

/** Point at radius r, `deg` degrees from South towards East. */
function polar(r: number, deg: number): [number, number] {
  return [r * Math.sin(deg * DEG), r * Math.cos(deg * DEG)];
}

function addAnnulusTop(acc: TriAcc, r0: number, r1: number, y: number, deg0: number, deg1: number, seg: number, rgb: Rgb): void {
  for (let i = 0; i < seg; i += 1) {
    const a0 = deg0 + ((deg1 - deg0) * i) / seg;
    const a1 = deg0 + ((deg1 - deg0) * (i + 1)) / seg;
    const [x00, z00] = polar(r0, a0);
    const [x01, z01] = polar(r0, a1);
    const [x10, z10] = polar(r1, a0);
    const [x11, z11] = polar(r1, a1);
    acc.quad([x00, y, z00], [x10, y, z10], [x11, y, z11], [x01, y, z01], [0, 1, 0], rgb);
  }
}

function addCylFace(
  acc: TriAcc,
  r: number,
  y0: number,
  y1: number,
  deg0: number,
  deg1: number,
  seg: number,
  outward: boolean,
  rgb: Rgb
): void {
  if (Math.abs(y1 - y0) < 1e-6) return;
  const sgn = outward ? 1 : -1;
  for (let i = 0; i < seg; i += 1) {
    const a0 = deg0 + ((deg1 - deg0) * i) / seg;
    const a1 = deg0 + ((deg1 - deg0) * (i + 1)) / seg;
    const [x0, z0] = polar(r, a0);
    const [x1, z1] = polar(r, a1);
    const n0: V3 = [sgn * Math.sin(a0 * DEG), 0, sgn * Math.cos(a0 * DEG)];
    const n1: V3 = [sgn * Math.sin(a1 * DEG), 0, sgn * Math.cos(a1 * DEG)];
    acc.quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], [n0, n1, n1, n0], rgb);
  }
}

/** Box placed at (x, yBottom, z), turned by rotY (its local +Z then points at `rotY` degrees from South). */
function addBox(
  acc: TriAcc,
  w: number,
  h: number,
  d: number,
  x: number,
  yBottom: number,
  z: number,
  rotYDeg: number,
  rgb: Rgb,
  su = 1,
  sv = 1
): void {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.rotateY(rotYDeg * DEG);
  geo.translate(x, yBottom + h / 2, z);
  acc.append(geo, rgb, su, sv);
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

function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Monumen Perjuangan Rakyat Jawa Barat rebuilt from the reference photos:
 * stepped mound with two stair flights around the South side, polished granite plaza, museum ring behind,
 * two three-shell wing walls, two groups of three bambu-runcing blades, and the pleated Garuda wall with
 * its stepped arch crown and the Garuda Pancasila emblem. Four draw calls.
 */
export function buildMonjuMonument(foundationDepth = 0): MonjuMonumentHandle {
  const group = new THREE.Group();
  group.name = 'BandungMonjuMonumentGroup';

  const WHITE: Rgb = [0.93, 0.94, 0.95];
  const WHITE_TOP: Rgb = [0.97, 0.97, 0.97];
  const WHITE_SHADE: Rgb = [0.86, 0.88, 0.9];

  const flute = new TriAcc();
  const stone = new TriAcc();
  const granite = new TriAcc();
  const gold = new TriAcc();

  const HP = P.plazaH;

  // ===========================================================================================
  // 1. MOUND: plaza, upper stair flight, terrace, lower stair flight, apron (stairs on the South 200 deg)
  // ===========================================================================================
  const A = P.stairHalfAngleDeg;
  const STAIR_SEG = 50;
  // Polished granite plaza with its own planar UVs (radial joint pattern is painted on the texture)
  {
    const seg = 72;
    for (let i = 0; i < seg; i += 1) {
      const a0 = (360 * i) / seg;
      const a1 = (360 * (i + 1)) / seg;
      const [x0, z0] = polar(P.plazaR, a0);
      const [x1, z1] = polar(P.plazaR, a1);
      const uvOf = (x: number, z: number): [number, number] => [0.5 + x / (2 * P.plazaR), 0.5 - z / (2 * P.plazaR)];
      const [u0, v0] = uvOf(x0, z0);
      const [u1, v1] = uvOf(x1, z1);
      granite.quad([0, HP, 0], [x0, HP, z0], [x1, HP, z1], [0, HP, 0], [0, 1, 0], [1, 1, 1], [0.5, 0.5, u0, v0, u1, v1, 0.5, 0.5]);
    }
  }
  const upperRise = (HP - P.terraceH) / P.upperRisers;
  const upperTread = (P.upperStairR - P.plazaR) / P.upperRisers;
  let prevY: number = HP;
  for (let i = 1; i <= P.upperRisers; i += 1) {
    const r0 = P.plazaR + (i - 1) * upperTread;
    const y = HP - (i - 0.5) * upperRise;
    const tone = 0.27 + hash01(i * 3.1) * 0.03;
    addCylFace(stone, r0, y, prevY, -A, A, STAIR_SEG, true, [tone * 0.8, tone * 0.82, tone * 0.84]);
    addAnnulusTop(stone, r0, r0 + upperTread, y, -A, A, STAIR_SEG, [tone, tone * 1.02, tone * 1.04]);
    prevY = y;
  }
  addCylFace(stone, P.upperStairR, P.terraceH, prevY, -A, A, STAIR_SEG, true, [0.22, 0.23, 0.24]);
  addAnnulusTop(stone, P.upperStairR, P.terraceR, P.terraceH, -A, A, STAIR_SEG, [0.4, 0.4, 0.4]);
  const lowerRise = P.terraceH / P.lowerRisers;
  const lowerTread = (P.lowerStairR - P.terraceR) / P.lowerRisers;
  prevY = P.terraceH;
  for (let j = 1; j <= P.lowerRisers; j += 1) {
    const r0 = P.terraceR + (j - 1) * lowerTread;
    const y = P.terraceH - (j - 0.5) * lowerRise;
    const tone = 0.52 + hash01(j * 5.3) * 0.03;
    addCylFace(stone, r0, y, prevY, -A, A, STAIR_SEG, true, [tone * 0.82, tone * 0.82, tone * 0.81]);
    addAnnulusTop(stone, r0, r0 + lowerTread, y, -A, A, STAIR_SEG, [tone, tone, tone * 0.98]);
    prevY = y;
  }
  addCylFace(stone, P.lowerStairR, 0.012, prevY, -A, A, STAIR_SEG, true, [0.42, 0.42, 0.41]);
  addAnnulusTop(stone, P.lowerStairR, P.apronR, 0.012, -A, A, STAIR_SEG, [0.44, 0.44, 0.45]);
  addAnnulusTop(stone, P.ringOuterR, P.apronR, 0.012, A, 360 - A, 40, [0.44, 0.44, 0.45]);
  if (foundationDepth > 0) {
    addCylFace(stone, P.apronR, -foundationDepth, 0.012, -A, A, STAIR_SEG, true, [0.38, 0.38, 0.39]);
    addCylFace(stone, P.apronR, -foundationDepth, 0.012, A, 360 - A, 40, true, [0.38, 0.38, 0.39]);
  }

  // ===========================================================================================
  // Freestanding flagpole in front of the Garuda. Merged into the existing
  // stonework batch so the silhouette adds no material or draw call. The
  // reference shows the bare mast; a raised flag isn't assumed.
  {
    const pole = P.flagpole;
    const addTier = (bottom: number, top: number, rBottom: number, rTop: number, rgb: Rgb) => {
      const geo = new THREE.CylinderGeometry(rTop, rBottom, top-bottom, 12);
      geo.translate(pole.e, HP + (bottom+top)/2, pole.s);
      stone.append(geo,rgb);
    };
    addTier(0,0.16,pole.baseR,pole.baseR,[0.33,0.34,0.34]);
    addTier(0.16,0.32,0.30,0.26,[0.54,0.55,0.54]);
    addTier(0.32,0.48,0.15,0.12,[0.41,0.43,0.43]);
    addTier(0.48,pole.height,0.085,0.040,[0.79,0.80,0.79]);
    addTier(pole.height-0.08,pole.height,0.065,0.065,[0.57,0.59,0.59]);
    const finial = new THREE.SphereGeometry(0.078,8,6);
    finial.translate(pole.e, HP + pole.height + 0.06, pole.s);
    stone.append(finial,[0.77,0.72,0.57]);
  }

  // ===========================================================================================
  // 2. MUSEUM RING behind the plaza (stepped roof tiers), red parapet on the plaza edge, stair cheeks
  // ===========================================================================================
  const RING_SEG = 40;
  addCylFace(stone, P.plazaR, P.ringTiers[0].h, HP, A, 360 - A, RING_SEG, true, [0.6, 0.6, 0.6]);
  P.ringTiers.forEach((tier, k) => {
    const below = k + 1 < P.ringTiers.length ? P.ringTiers[k + 1].h : 0;
    addAnnulusTop(stone, tier.r0, tier.r1, tier.h, A, 360 - A, RING_SEG, [0.63, 0.63, 0.62]);
    addCylFace(stone, tier.r1, below, tier.h, A, 360 - A, RING_SEG, true, [0.7, 0.7, 0.69]);
  });
  {
    // Dark red stone parapet along the back half of the plaza edge
    const st: Station[] = [];
    for (let i = 0; i <= RING_SEG; i += 1) {
      const deg = A + ((360 - 2 * A) * i) / RING_SEG;
      const [ix, iz] = polar(P.plazaR - 0.35, deg);
      const [ox, oz] = polar(P.plazaR, deg);
      st.push({ ix, iz, ox, oz, hi: P.parapetH, ho: P.parapetH });
    }
    const red = new TriAcc();
    addRibbon(red, st, HP, [0.42, 0.25, 0.21], [0.46, 0.28, 0.24]);
    // The ribbon carries fluted-wall UVs; the stone mesh is untextured, so only its colours matter here
    stone.pos.push(...red.pos);
    stone.nor.push(...red.nor);
    stone.uv.push(...red.uv);
    stone.col.push(...red.col);
  }
  for (const side of [1, -1]) {
    // Stepped cheek blocks where the stairs meet the ring, with the three air-conditioner condensers of the museum
    for (let k = 0; k < 6; k += 1) {
      const r0 = P.plazaR + k * 2.75;
      const [gx, gz] = polar(r0 + 0.1, side * (A - 1));
      const top = monjuLocalGroundOffset(gx, gz) + 0.95;
      const [cx, cz] = polar(r0 + 1.375, side * A);
      addBox(stone, 1.25, top, 2.8, cx, 0, cz, side * A, [0.72, 0.72, 0.71]);
      if (k >= 1 && k <= 3) {
        const [ax, az] = polar(r0 + 1.375, side * (A + 0.6));
        addBox(stone, 0.86, 0.62, 0.34, ax, top, az, side * A + 90, [0.84, 0.85, 0.85]);
        addBox(stone, 0.5, 0.5, 0.36, ax, top + 0.06, az, side * A + 90, [0.2, 0.21, 0.22]);
      }
    }
  }
  // Roof vent pedestals on the ring
  for (const deg of [128, 152, 180, 208, 232]) {
    const [vx, vz] = polar(28.0, deg);
    addBox(stone, 1.6, 0.9, 1.6, vx, P.ringTiers[1].h, vz, deg, [0.74, 0.74, 0.73]);
    addBox(stone, 1.9, 0.12, 1.9, vx, P.ringTiers[1].h + 0.9, vz, deg, [0.55, 0.55, 0.55]);
  }

  // ===========================================================================================
  // 3. WING WALLS: three nested fluted shells per side, rising from the 2.5m door end to 9.5m
  // ===========================================================================================
  for (const side of [1, -1]) {
    P.wing.shells.forEach((shell, si) => {
      const st: Station[] = [];
      const N = 30;
      for (let i = 0; i <= N; i += 1) {
        const deg = P.wing.lowAngleDeg + ((shell.tallAngleDeg - P.wing.lowAngleDeg) * i) / N;
        const [ix, iz] = polar(shell.rIn, side * deg);
        const [ox, oz] = polar(shell.rOut, side * deg);
        const h = monjuWingHeight(si, deg);
        st.push({ ix, iz, ox, oz, hi: h, ho: h });
      }
      addRibbon(flute, st, HP, si === 0 ? WHITE : WHITE_SHADE, WHITE_TOP);
    });
    // Steel service door in the inner face near the low end (0.95m x 2.05m)
    const innerR = P.wing.shells[2].rIn;
    const [dx, dz] = polar(innerR - 0.03, side * (P.wing.lowAngleDeg + 5));
    addBox(stone, 0.95, 2.05, 0.08, dx, HP, dz, side * (P.wing.lowAngleDeg + 5), [0.34, 0.36, 0.38]);
    const [fx, fz] = polar(innerR - 0.02, side * (P.wing.lowAngleDeg + 5));
    addBox(stone, 1.11, 2.13, 0.05, fx, HP, fz, side * (P.wing.lowAngleDeg + 5), [0.6, 0.62, 0.63]);
  }

  // ===========================================================================================
  // 4. BAMBU-RUNCING BLADES: convex face towards the plaza, flat back, top cut on a slant
  // ===========================================================================================
  for (const side of [1, -1]) {
    for (const blade of P.blades) {
      const p0x = side * blade.p0[0];
      const p0z = blade.p0[1];
      const p1x = side * blade.p1[0];
      const p1z = blade.p1[1];
      const cdx = p1x - p0x;
      const cdz = p1z - p0z;
      const len = Math.hypot(cdx, cdz);
      let nx = -cdz / len;
      let nz = cdx / len;
      // Bulge towards the plaza centre
      if (nx * -(p0x + p1x) + nz * -(p0z + p1z) < 0) {
        nx = -nx;
        nz = -nz;
      }
      const st: Station[] = [];
      const N = 16;
      for (let i = 0; i <= N; i += 1) {
        const t = i / N;
        const cx = p0x + cdx * t;
        const cz = p0z + cdz * t;
        const off = blade.bulge * (1 - (2 * t - 1) * (2 * t - 1));
        const h = blade.peakH + (blade.lowH - blade.peakH) * t;
        st.push({ ix: cx, iz: cz, ox: cx + nx * off, oz: cz + nz * off, hi: h, ho: h });
      }
      addRibbon(flute, st, HP, WHITE, WHITE_TOP, { caps: false });
    }
  }

  // ===========================================================================================
  // 5. GARUDA WALL: projecting pier, pleated flanks, stepped arch crown
  // ===========================================================================================
  const W = P.wall;
  addBox(flute, W.pierHalfW * 2, W.pierH, W.pierFrontS - W.pierBackS, 0, HP, (W.pierFrontS + W.pierBackS) / 2, 0, WHITE, W.pierHalfW * 2 / FLUTE_U, W.pierH / FLUTE_V);
  addBox(flute, W.halfW * 2, W.pleatH, W.pierBackS - W.backS, 0, HP, (W.pierBackS + W.backS) / 2, 0, WHITE_SHADE, W.halfW * 2 / FLUTE_U, W.pleatH / FLUTE_V);
  for (const side of [1, -1]) {
    const zig: Array<[number, number]> = [
      [4.6, -16.2],
      [5.1, -15.6],
      [5.6, -16.0],
      [6.1, -15.4],
      [6.6, -15.8],
      [7.1, -15.2],
      [7.6, -15.6],
    ];
    const st: Station[] = zig.map(([e, s]) => ({
      ix: side * e,
      iz: W.pierBackS - 0.2,
      ox: side * e,
      oz: s,
      hi: W.pleatH,
      ho: W.pleatH,
    }));
    addRibbon(flute, st, HP, WHITE, WHITE_TOP, { faceted: true });
  }
  for (let k = 0; k < W.archTiers; k += 1) {
    const crown = W.archSpringH + 1.0 + ((W.archCrownH - W.archSpringH - 1.0) * k) / (W.archTiers - 1);
    const shape = new THREE.Shape();
    shape.moveTo(-W.halfW, W.archSpringH - 0.02);
    const steps = 24;
    for (let i = 0; i <= steps; i += 1) {
      const x = -W.halfW + (2 * W.halfW * i) / steps;
      const u = x / W.halfW;
      shape.lineTo(x, W.archSpringH + (crown - W.archSpringH) * (1 - u * u));
    }
    shape.lineTo(W.halfW, W.archSpringH - 0.02);
    shape.closePath();
    const depth = 0.85;
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 });
    const frontS = W.pierFrontS - 0.2 - k * 0.8;
    geo.translate(0, HP, frontS - depth);
    flute.append(geo, k % 2 === 0 ? WHITE : WHITE_SHADE, 1 / FLUTE_U, 1 / FLUTE_V);
  }

  // ===========================================================================================
  // 6. GARUDA PANCASILA fallback relief + its steel stay and floor stand
  // ===========================================================================================
  {
    // Model-space x/y face the viewer from the south. Keep one vertex-coloured
    // mesh for the entire fallback relief.
    type XY = readonly [number, number];
    const GOLD: Rgb = [0.80, 0.49, 0.105];
    const LIGHT: Rgb = [0.98, 0.72, 0.24];
    const AMBER: Rgb = [0.62, 0.34, 0.07];
    const BRONZE: Rgb = [0.38, 0.19, 0.045];
    const scale = W.garudaSpan / 4.7;
    const gz = W.pierFrontS + 0.12;
    const gy = HP + W.garudaCenterH;

    // Silhouette layers are shallow, closed plates, not independent cuboids.
    const relief = (points: readonly XY[], back: number, depth: number, rgb: Rgb) => {
      const outline = new THREE.Shape();
      points.forEach(([x, y], i) => {
        if (i === 0) outline.moveTo(x * scale, y * scale);
        else outline.lineTo(x * scale, y * scale);
      });
      outline.closePath();
      const geo = new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false, steps: 1 });
      geo.translate(0, gy, gz + back);
      gold.append(geo, rgb);
    };
    const mirror = (points: readonly XY[], sign: number): XY[] => points.map(([x, y]) => [sign * x, y]);
    // Each vane has a raised shaft and two sloping faces; the light catches
    // the fold when the player moves rather than relying on painted stripes.
    const feather = (root: XY, tip: XY, half: number, z: number, bright: Rgb, shade: Rgb) => {
      const dx = tip[0] - root[0], dy = tip[1] - root[1];
      const length = Math.hypot(dx, dy);
      const nx = -dy / length, ny = dx / length;
      const p = (t: number, across: number, lift = 0): V3 => [
        (root[0] + dx * t + nx * across) * scale,
        gy + (root[1] + dy * t + ny * across) * scale,
        gz + z + lift,
      ];
      const a = p(0, 0), b = p(0.40, half), c = p(0.68, half * 0.70);
      const d = p(1, 0), e = p(0.60, -half * 0.72), f = p(0.29, -half);
      const ridge = p(0.48, 0, half * 0.34);
      const edges = [a, b, c, d, e, f];
      // Emit outward faces only: all vanes are backed by the bronze wing
      // silhouette or the wall. Check winding for left/right handed feathers.
      for (let i = 0; i < edges.length; i++) {
        const v = edges[i], w = edges[(i + 1) % edges.length];
        const u = new THREE.Vector3(v[0] - ridge[0], v[1] - ridge[1], v[2] - ridge[2]);
        const t = new THREE.Vector3(w[0] - ridge[0], w[1] - ridge[1], w[2] - ridge[2]);
        const n = u.cross(t).normalize();
        const front = n.z >= 0;
        if (!front) n.negate();
        const rgb = i < 3 ? bright : shade;
        for (const pt of (front ? [ridge, v, w] : [ridge, w, v])) {
          gold.pos.push(...pt); gold.nor.push(n.x, n.y, n.z);
          gold.uv.push(0, 0); gold.col.push(...rgb);
        }
      }
    };

    for (const side of [-1, 1]) {
      // Broad shoulder and rounded inner web taper into the original wingtips.
      relief(mirror([[0.10,0.12],[0.22,0.61],[0.45,0.96],[0.87,1.15],[1.50,1.58],
        [2.05,1.98],[1.87,1.20],[1.55,0.59],[1.27,0.24],[0.95,-0.04],
        [0.64,-0.28],[0.34,-0.31]], side), 0.00, 0.078, AMBER);
      // 10 long primaries + 7 overlapping coverts per spread wing. The tips
      // follow an ascending open fan, leaving notches against the stone.
      for (let i = 0; i < 10; i++) {
        const t = i / 9;
        feather([side * (0.43 + 0.85*t), -0.14 + 1.12*t],
          [side * (1.46 + 0.89*Math.sin(t*Math.PI/2)), -0.04 + 2.26*t],
          0.183 - 0.073*t, 0.078 + 0.0015*i, i % 3 === 0 ? LIGHT : GOLD, AMBER);
      }
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        feather([side * (0.26 + 0.56*t), -0.10 + 0.76*t],
          [side * (1.06 + 0.59*t), -0.12 + 1.45*t], 0.186 - 0.056*t,
          0.118 + i*0.0025, LIGHT, i % 2 ? AMBER : GOLD);
      }
    }

    // Tail fan and three-toed feet behind the shield and over the scroll.
    for (let i = 0; i < 8; i++) {
      const t = (i - 3.5) / 3.5;
      feather([0.13*t,-0.43], [0.78*t,-1.60 + 0.39*t*t], 0.11, 0.072, GOLD, AMBER);
    }
    relief([[-0.72,0.60],[-0.53,0.83],[-0.27,1.04],[-0.28,1.35],[0.11,1.38],[0.29,1.03],
      [0.60,0.79],[0.76,0.51],[0.74,0.06],[0.64,-0.34],[0.39,-0.65],
      [0.24,-0.75],[0,-0.93],[-0.35,-0.62],[-0.61,-0.35],[-0.73,0.06]], 0.061, 0.116, GOLD);
    // Single legible profile: backswept crest, brow, hooked tip, throat.
    relief([[0.27,0.67],[0.22,1.06],[0.35,1.33],[0.20,1.32],[0.27,1.51],
      [0.10,1.47],[0.15,1.60],[-0.07,1.63],[-0.30,1.58],[-0.41,1.47],
      [-0.60,1.43],[-0.73,1.33],[-0.75,1.18],[-0.68,1.07],[-0.64,1.19],
      [-0.53,1.26],[-0.34,1.26],[-0.20,1.14],[-0.13,0.89],[-0.19,0.64]],
      0.116, 0.105, GOLD);
    relief([[-0.64,1.37],[-0.46,1.46],[-0.34,1.46],[-0.45,1.37],[-0.63,1.31],[-0.71,1.19]],
      0.219, 0.012, LIGHT);
    relief([[-0.42,1.45],[-0.31,1.48],[-0.27,1.45],[-0.35,1.40]], 0.224, 0.018, BRONZE);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = 0.16 + i * 0.13;
        feather([side*x,0.92-i*0.07],[side*(x+0.16),0.44-i*0.13],
          0.10,0.179+i*0.005,LIGHT,GOLD);
      }
    }

    // Pointed shield with a raised rim, quartered enamel and a central star.
    const shield: XY[] = [[-0.49,0.40],[0.49,0.40],[0.46,-0.18],[0.33,-0.43],
      [0,-0.67],[-0.33,-0.43],[-0.46,-0.18]];
    relief(shield, 0.159, 0.075, LIGHT);
    relief(shield.map(([x,y]): XY => [x*0.9,y*0.91]), 0.231, 0.018, BRONZE);
    const red: Rgb = [0.53,0.07,0.045], ivory: Rgb = [0.85,0.80,0.65];
    for (const side of [-1, 1]) {
      relief(mirror([[0.015,0.32],[0.404,0.32],[0.39,-0.025],[0.015,-0.025]],side),
        0.248,0.012,side < 0 ? red : ivory);
      relief(mirror([[0.015,-0.065],[0.384,-0.065],[0.37,-0.17],[0.27,-0.36],[0.015,-0.545]],side),
        0.248,0.012,side < 0 ? ivory : red);
    }
    relief([[-0.15,0.11],[0.15,0.11],[0.14,-0.10],[0,-0.22],[-0.14,-0.10]],0.259,0.016,[0.07,0.055,0.035]);
    const star: XY[] = Array.from({length:10},(_,i): XY => {
      const a = Math.PI/2 + i*Math.PI/5, r = i%2 ? 0.043 : 0.098;
      return [Math.cos(a)*r, -0.037+Math.sin(a)*r];
    });
    relief(star,0.274,0.014,LIGHT);

    // Curved folded ribbon. Claws wrap in front rather than ending behind it.
    const BANNER: Rgb = [0.86,0.83,0.71];
    for (const side of [-1, 1]) {
      relief(mirror([[0.79,-1.25],[1.13,-1.13],[1.58,-1.05],[1.43,-1.24],
        [1.61,-1.34],[1.11,-1.42],[0.85,-1.52]],side), 0.091,0.044,BANNER);
      relief(mirror([[0.83,-1.23],[1.09,-1.31],[0.88,-1.49]],side),0.137,0.025,AMBER);
    }
    relief([[-1.02,-1.20],[-0.61,-1.30],[0,-1.35],[0.61,-1.30],[1.02,-1.20],
      [0.94,-1.49],[0.58,-1.58],[0,-1.63],[-0.58,-1.58],[-0.94,-1.49]],0.155,0.05,BANNER);
    for (const side of [-1, 1]) {
      relief(mirror([[0.18,-0.56],[0.32,-0.52],[0.42,-0.89],[0.55,-1.08],
        [0.47,-1.17],[0.34,-1.00],[0.26,-0.84]],side),0.169,0.043,AMBER);
      for (let i=0; i<3; i++) {
        const x=0.42+i*0.085;
        relief(mirror([[x,-1.04],[x+0.08,-1.08],[x+0.11,-1.21],[x+0.07,-1.30],
          [x+0.055,-1.20],[x+0.005,-1.16]],side),0.207,0.031,LIGHT);
      }
    }

    // Steel stay from the floor stand up to the emblem
    const STEEL: Rgb = [0.62, 0.64, 0.66];
    const from = new THREE.Vector3(0.35, HP + 0.95, -12.4);
    const to = new THREE.Vector3(0.12, gy - 0.3, gz + 0.1);
    const dir = to.clone().sub(from);
    const stay = new THREE.CylinderGeometry(0.035, 0.035, dir.length(), 6);
    stay.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
    stay.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    // Keep the support even when the image replaces the fallback relief.
    stone.append(stay, STEEL);
    for (const [lx, lz] of [
      [-0.45, -0.45],
      [0.45, -0.45],
      [-0.45, 0.45],
      [0.45, 0.45],
    ] as const) {
      addBox(stone, 0.05, 0.95, 0.05, 0.35 + lx, HP, -12.4 + lz, 0, STEEL);
    }
    for (const y of [0.3, 0.92]) {
      addBox(stone, 0.95, 0.05, 0.05, 0.35, HP + y, -12.85, 0, STEEL);
      addBox(stone, 0.95, 0.05, 0.05, 0.35, HP + y, -11.95, 0, STEEL);
      addBox(stone, 0.05, 0.05, 0.95, -0.1, HP + y, -12.4, 0, STEEL);
      addBox(stone, 0.05, 0.05, 0.95, 0.8, HP + y, -12.4, 0, STEEL);
    }
  }

  // ===========================================================================================
  // MATERIALS + MESHES
  // ===========================================================================================
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  let fluteTex: THREE.CanvasTexture | undefined;
  const fluteCanvas = makeCanvas(256, 512);
  if (fluteCanvas) {
    const { canvas, ctx } = fluteCanvas;
    ctx.fillStyle = '#eceeef';
    ctx.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 8; i += 1) {
      const x = i * 32;
      const g = ctx.createLinearGradient(x, 0, x + 32, 0);
      g.addColorStop(0, 'rgba(70,78,88,0.55)');
      g.addColorStop(0.16, 'rgba(120,128,138,0.2)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.22)');
      g.addColorStop(0.86, 'rgba(120,128,138,0.14)');
      g.addColorStop(1, 'rgba(70,78,88,0.4)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 32, 512);
    }
    // Rain streaks under the panel joint, then the joint itself
    for (let i = 0; i < 26; i += 1) {
      const x = hash01(i * 2.7) * 256;
      const len = 60 + hash01(i * 4.1) * 220;
      ctx.fillStyle = `rgba(88,96,104,${0.05 + hash01(i * 6.3) * 0.07})`;
      ctx.fillRect(x, 6, 3 + hash01(i) * 5, len);
    }
    ctx.fillStyle = 'rgba(52,58,66,0.75)';
    ctx.fillRect(0, 0, 256, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, 5, 256, 3);
    fluteTex = track(new THREE.CanvasTexture(canvas));
    fluteTex.colorSpace = THREE.SRGBColorSpace;
    fluteTex.wrapS = THREE.RepeatWrapping;
    fluteTex.wrapT = THREE.RepeatWrapping;
    fluteTex.anisotropy = 8;
    fluteTex.needsUpdate = true;
  }

  let graniteTex: THREE.CanvasTexture | undefined;
  const graniteCanvas = makeCanvas(1024, 1024);
  if (graniteCanvas) {
    const { canvas, ctx } = graniteCanvas;
    ctx.fillStyle = '#4b5452';
    ctx.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 9000; i += 1) {
      const tone = 52 + Math.floor(hash01(i * 1.7) * 70);
      ctx.fillStyle = `rgba(${tone},${tone + 6},${tone + 4},0.5)`;
      ctx.fillRect(hash01(i * 3.3) * 1024, hash01(i * 5.9) * 1024, 2 + hash01(i * 7.1) * 3, 2 + hash01(i * 9.2) * 3);
    }
    const pxPerM = 1024 / (2 * P.plazaR);
    ctx.strokeStyle = 'rgba(22,26,26,0.7)';
    ctx.lineWidth = 2;
    for (const rM of [3.9, 7.8, 11.7, 15.6, 19.5, 23.2]) {
      ctx.beginPath();
      ctx.arc(512, 512, rM * pxPerM, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let a = 0; a < 360; a += 15) {
      ctx.beginPath();
      ctx.moveTo(512 + Math.sin(a * DEG) * 3.9 * pxPerM, 512 + Math.cos(a * DEG) * 3.9 * pxPerM);
      ctx.lineTo(512 + Math.sin(a * DEG) * 512, 512 + Math.cos(a * DEG) * 512);
      ctx.stroke();
    }
    graniteTex = track(new THREE.CanvasTexture(canvas));
    graniteTex.colorSpace = THREE.SRGBColorSpace;
    graniteTex.anisotropy = 8;
    graniteTex.needsUpdate = true;
  }

  const fluteMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: fluteTex, vertexColors: true, roughness: 0.74, metalness: 0.04 })
  );
  const stoneMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.88, metalness: 0.02 }));
  const graniteMat = track(
    polishedFloor({ color: graniteTex ? 0xffffff : 0x4b5452, map: graniteTex, vertexColors: true, roughness: 0.3 })
  );
  const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.42, metalness: 0.55 }));

  const addMesh = (acc: TriAcc, mat: THREE.Material, name: string, castShadow: boolean) => {
    if (acc.pos.length === 0) return;
    const merged = track(acc.toGeometry());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  addMesh(flute, fluteMat, 'BandungMonjuMonument', true);
  addMesh(stone, stoneMat, 'BandungMonjuStonework', false);
  addMesh(granite, graniteMat, 'BandungMonjuPlazaGranite', false);
  const garudaRelief = addMesh(gold, goldMat, 'BandungMonjuGaruda', false);
  let disposed = false;
  // Load the bundled transparent emblem only in the browser. Until it has
  // loaded (or if it cannot load), the sculpted relief remains in place.
  if (garudaRelief && typeof window !== 'undefined' && typeof Image !== 'undefined') {
    const texture = track(new THREE.TextureLoader().load(
      `${import.meta.env.BASE_URL}images/monju-garuda-pancasila.png`,
      (loaded) => {
        if (disposed) return;
        const image = loaded.image as HTMLImageElement;
        if (!image.naturalWidth || !image.naturalHeight) return;
        const aspect = image.naturalWidth / image.naturalHeight;
        const width = Math.min(P.wall.garudaSpan, 4.7 * aspect);
        const geometry = track(new THREE.PlaneGeometry(width, width / aspect));
        const material = track(new THREE.MeshBasicMaterial({
          map: loaded,
          alphaTest: 0.35,
          toneMapped: false,
        }));
        const emblem = new THREE.Mesh(geometry, material);
        emblem.name = 'BandungMonjuGarudaArtwork';
        // Place the artwork just in front of the same pier face as the relief.
        emblem.position.set(0, HP + P.wall.garudaCenterH, P.wall.pierFrontS + 0.02);
        group.add(emblem);
        // This texture callback runs after the city's one-time terrain pass.
        // Grade the new mesh once in the mounted world frame, as the wall was.
        emblem.updateWorldMatrix(true, false);
        applyBandungElevationToObject(emblem);
        garudaRelief.visible = false;
      },
    ));
    texture.colorSpace = THREE.SRGBColorSpace;
  }

  return {
    group,
    dispose: () => {
      disposed = true;
      for (const d of disposables) d.dispose();
    },
  };
}
