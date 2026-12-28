import { createBranchSpray, treeFoliage } from './TreeAssets';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BANDUNG_NODES, MONJU_FRAME } from './BandungRoadNetwork';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface MonjuOuterPerimeterOptions {
  groundY: number;
  foundationDepth?: number;
  renderer?: THREE.WebGLRenderer;
}

export interface MonjuOuterPerimeterResult {
  group: THREE.Group;
  dispose: () => void;
  signAtlasOverflow: boolean;
}

/**
 * Exact local `lz` intervals along `DU_UNPAD_NE -> DU_UNPAD_SE` for the two open gates
 * (exported for integrator colliders and regression tests).
 */
export const MONJU_OUTER_GATES = {
  mainVehicle: { minLz: 104.5, maxLz: 111.5 },
  southPedestrian: { minLz: 131.0, maxLz: 135.0 },
} as const;

type Draw2D = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

const SIDEWALK_BACK_OFFSET_M = 8.6; // 6.4m road half-width + 2.2m East sidewalk width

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
 * Normalizes a geometry into non-indexed form with `position`, `normal`, `uv`,
 * optionally baking a solid linear vertex color when `rgb` is supplied.
 * Disposes `raw` immediately after baking.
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
  // Remove tangent or extraneous attributes so mergeGeometries never mismatches.
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv' && attrName !== 'color') {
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
 * Builds a 4-sided concave tension-membrane `sarnafil` pyramid tent roof centered at origin,
 * eaves at y = 0 and spire peak at y = peakH.
 */
function createSarnafilRoofGeometry(
  width: number,
  depth: number,
  peakH: number,
  rings = 5
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const positions: number[] = [];
  const uvs: number[] = [];

  const corners: ReadonlyArray<readonly [number, number]> = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];

  const ringHeight = (t: number): number => peakH * Math.pow(t, 1.55);

  for (let side = 0; side < 4; side += 1) {
    const c0 = corners[side];
    const c1 = corners[(side + 1) % 4];
    for (let r = 0; r < rings; r += 1) {
      const t0 = r / rings;
      const t1 = (r + 1) / rings;
      const s0 = 1 - t0;
      const s1 = 1 - t1;
      const y0 = ringHeight(t0);
      const y1 = ringHeight(t1);

      const ax = c0[0] * s0;
      const az = c0[1] * s0;
      const bx = c1[0] * s0;
      const bz = c1[1] * s0;

      if (r === rings - 1) {
        // Peak triangle (winding outward)
        positions.push(ax, y0, az, 0, peakH, 0, bx, y0, bz);
        uvs.push(0, t0, 0.5, 1, 1, t0);
      } else {
        const cx = c1[0] * s1;
        const cz = c1[1] * s1;
        const dx = c0[0] * s1;
        const dz = c0[1] * s1;
        // Outward winding for CW corner list (-hw,-hd)->(hw,-hd)->(hw,hd)->(-hw,hd)
        positions.push(
          ax, y0, az, dx, y1, dz, cx, y1, cz,
          ax, y0, az, cx, y1, cz, bx, y0, bz
        );
        uvs.push(
          0, t0, 0, t1, 1, t1,
          0, t0, 1, t1, 1, t0
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an arching tropical banana frond (`pohon pisang`) extending along local +Z
 * from stem base (0,0,0) with graceful upward curve and drooping tip.
 */
function createBananaLeafGeometry(length: number, width: number): THREE.BufferGeometry {
  const segs = 4;
  const hw = width * 0.5;
  const positions: number[] = [];
  const uvs: number[] = [];

  const profileY = (t: number): number => Math.sin(t * Math.PI * 0.85) * length * 0.24 - t * t * length * 0.14;
  const profileW = (t: number): number => {
    if (t <= 0.08) return hw * (0.22 + (t / 0.08) * 0.78);
    if (t >= 0.82) return hw * Math.max(0.08, 1 - ((t - 0.82) / 0.18) * 0.92);
    return hw * (0.95 + 0.08 * Math.sin(t * Math.PI));
  };

  for (let i = 0; i < segs; i += 1) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const z0 = t0 * length;
    const z1 = t1 * length;
    const y0 = profileY(t0);
    const y1 = profileY(t1);
    const w0 = profileW(t0);
    const w1 = profileW(t1);
    const fold0 = w0 * 0.16;
    const fold1 = w1 * 0.16;

    // Left blade half (-X to midrib 0)
    positions.push(
      -w0, y0 - fold0, z0, 0, y0, z0, 0, y1, z1,
      -w0, y0 - fold0, z0, 0, y1, z1, -w1, y1 - fold1, z1
    );
    uvs.push(
      0, t0, 0.5, t0, 0.5, t1,
      0, t0, 0.5, t1, 0, t1
    );

    // Right blade half (midrib 0 to +X)
    positions.push(
      0, y0, z0, w0, y0 - fold0, z0, w1, y1 - fold1, z1,
      0, y0, z0, w1, y1 - fold1, z1, 0, y1, z1
    );
    uvs.push(
      0.5, t0, 1, t0, 1, t1,
      0.5, t0, 1, t1, 0.5, t1
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an 8-panel conical street umbrella canopy centered at origin (rim at y = 0, peak at y = h).
 * `sectorMask`: optional predicate selecting which of the 8 sectors to include (for alternating striped umbrellas).
 */
function createUmbrellaCanopyGeometry(
  radius: number,
  height: number,
  sectorMask?: (sectorIdx: number) => boolean
): THREE.BufferGeometry {
  const segs = 8;
  const positions: number[] = [];
  const uvs: number[] = [];

  for (let i = 0; i < segs; i += 1) {
    if (sectorMask && !sectorMask(i)) continue;
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const x0 = Math.cos(a0) * radius;
    const z0 = Math.sin(a0) * radius;
    const x1 = Math.cos(a1) * radius;
    const z1 = Math.sin(a1) * radius;
    const xm0 = x0 * 0.52;
    const zm0 = z0 * 0.52;
    const xm1 = x1 * 0.52;
    const zm1 = z1 * 0.52;
    const ym = height * 0.64;

    // Lower skirt ring (slightly steeper edge droop)
    positions.push(
      x0, 0, z0, xm0, ym, zm0, xm1, ym, zm1,
      x0, 0, z0, xm1, ym, zm1, x1, 0, z1
    );
    uvs.push(0, 0, 0, 0.5, 1, 0.5, 0, 0, 1, 0.5, 1, 0);

    // Upper crown to peak
    positions.push(xm0, ym, zm0, 0, height, 0, xm1, ym, zm1);
    uvs.push(0, 0.5, 0.5, 1, 1, 0.5);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the 1:1 photorealistic outer perimeter fence, gates, white event tents,
 * PKL food pushcarts, guardhouse & streetfront of Monumen Perjuangan Rakyat Jawa Barat (MONJU)
 * facing Jl. Dipati Ukur right across from UNPAD.
 */
export function buildMonjuOuterPerimeter(
  options: MonjuOuterPerimeterOptions
): MonjuOuterPerimeterResult {
  const group = new THREE.Group();
  group.name = 'MonjuOuterPerimeter';

  // Anchor directly to DU_UNPAD_NE (A) -> DU_UNPAD_SE (B)
  const A = BANDUNG_NODES.DU_UNPAD_NE;
  const B = BANDUNG_NODES.DU_UNPAD_SE;
  const dx = B.x - A.x;
  const dz = B.z - A.z;
  const len = Math.hypot(dx, dz) || 1;
  const tx = dx / len;
  const tz = dz / len;

  // Verify East/MONJU side normal using dot product against MONJU_FRAME
  const nAx = tz;
  const nAz = -tx;
  const toMonjuX = MONJU_FRAME.cx - A.x;
  const toMonjuZ = MONJU_FRAME.cz - A.z;
  const dotA = toMonjuX * nAx + toMonjuZ * nAz;
  const flipX = dotA >= 0 ? 1 : -1;
  const nx = nAx * flipX;
  const nz = nAz * flipX;

  // Root at East sidewalk back edge (6.4m road half-width + 2.2m sidewalk = 8.6m into Monju side)
  // Local +Z = (tx, tz) from DU_UNPAD_NE (lz=0) to DU_UNPAD_SE (lz~130.48)
  // Local +X = (tz, -tx) = (nx, nz) into Monju compound (when flipX === 1)
  group.position.set(A.x + nx * SIDEWALK_BACK_OFFSET_M, options.groundY, A.z + nz * SIDEWALK_BACK_OFFSET_M);
  group.rotation.y = Math.atan2(tx, tz);
  if (flipX < 0) {
    // Safeguard: guarantees local +X ALWAYS points toward MONJU_FRAME if road nodes ever invert
    group.rotation.y += Math.PI;
  }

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
  // 1. PROCEDURAL TEXTURES & SHARED MATERIALS (TOTAL <= 20 MATERIALS)
  // =========================================================================

  // 1A. Black Wrought-Iron Double-Circle-Ring & Spear-Tip Fence Texture (512x512, alphaTest 0.45)
  const wroughtIronFenceTex = makeTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const dark = '#191c20';
      const hilite = '#3a414a';

      // Horizontal rails: top double band (rings), lower double band (rings), bottom rail
      const rails: ReadonlyArray<readonly [number, number]> = [
        [58, 10],
        [114, 10],
        [334, 10],
        [390, 10],
        [494, 14],
      ];
      for (const [ry, rh] of rails) {
        ctx.fillStyle = dark;
        ctx.fillRect(0, ry, w, rh);
        ctx.fillStyle = hilite;
        ctx.fillRect(0, ry, w, 2);
      }

      // Vertical pickets with spear-tip finials above top rail
      const pickets = 12;
      const step = w / pickets;
      for (let i = 0; i < pickets; i += 1) {
        const cx = (i + 0.5) * step;
        ctx.fillStyle = dark;
        ctx.fillRect(cx - 3.5, 30, 7, h - 30);
        ctx.fillStyle = hilite;
        ctx.fillRect(cx - 3.5, 30, 2, h - 30);

        // Diamond spear-tip finial
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.moveTo(cx, 6);
        ctx.lineTo(cx + 8, 25);
        ctx.lineTo(cx, 36);
        ctx.lineTo(cx - 8, 25);
        ctx.closePath();
        ctx.fill();
      }

      // Double horizontal bands of interlocking forged iron circles
      const ringBands = [91, 367];
      const ringR = 23;
      for (const cy of ringBands) {
        for (let i = 0; i < pickets; i += 1) {
          const cx = (i + 0.5) * step;
          ctx.strokeStyle = dark;
          ctx.lineWidth = 6.5;
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = hilite;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx - 1, cy - 1, ringR - 1, Math.PI * 0.9, Math.PI * 1.75);
          ctx.stroke();
        }
      }
    },
    true
  );

  // 1B. Scroll-Top Wrought-Iron Gate Leaf Texture (512x512, alphaTest 0.45)
  const scrollGateTex = makeTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const dark = '#181b1f';
      const hilite = '#3c434d';

      // Top sweeping curve: high at right (center meeting stile x=w-10, y=54) sloping gently down to hinge (x=10, y=156)
      const topCurveY = (x: number): number => {
        const u = x / w;
        return 156 - 102 * Math.pow(u, 1.35);
      };

      // Bottom & mid rails
      const hRails: ReadonlyArray<readonly [number, number]> = [
        [244, 10],
        [292, 10],
        [414, 10],
        [460, 10],
        [496, 14],
      ];
      for (const [ry, rh] of hRails) {
        ctx.fillStyle = dark;
        ctx.fillRect(8, ry, w - 16, rh);
        ctx.fillStyle = hilite;
        ctx.fillRect(8, ry, w - 16, 2);
      }

      // Vertical pickets clipped cleanly under the sweeping arched top bar
      const pickets = 16;
      for (let i = 0; i < pickets; i += 1) {
        const cx = 18 + (i / (pickets - 1)) * (w - 36);
        const ty = topCurveY(cx);
        ctx.fillStyle = dark;
        ctx.fillRect(cx - 3, ty, 6, h - ty - 6);
        ctx.fillStyle = hilite;
        ctx.fillRect(cx - 3, ty, 1.6, h - ty - 6);
      }

      // Sweeping arched top chord
      ctx.strokeStyle = dark;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(8, topCurveY(8));
      for (let x = 16; x <= w - 8; x += 12) {
        ctx.lineTo(x, topCurveY(x));
      }
      ctx.stroke();

      // Iconic big spiral C-scroll curl beside the tall center meeting stile
      ctx.strokeStyle = dark;
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.arc(w - 58, 92, 34, -Math.PI * 0.45, Math.PI * 1.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w - 64, 96, 17, Math.PI * 0.1, Math.PI * 1.55);
      ctx.stroke();

      // Double circle-ring horizontal bands in lower gate body
      for (const cy of [273, 442]) {
        for (let i = 0; i < 12; i += 1) {
          const cx = 28 + (i / 11) * (w - 56);
          ctx.strokeStyle = dark;
          ctx.lineWidth = 5.5;
          ctx.beginPath();
          ctx.arc(cx, cy, 18, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Decorative center scrolls & X-bracing panel near center stile
      ctx.strokeStyle = dark;
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.arc(w * 0.48, 355, 28, 0, Math.PI * 1.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w * 0.6, 355, 28, Math.PI * 0.4, Math.PI * 2);
      ctx.stroke();

      // X-brace near center stile
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(w - 110, 296);
      ctx.lineTo(w - 16, 412);
      ctx.moveTo(w - 16, 296);
      ctx.lineTo(w - 110, 412);
      ctx.stroke();

      // Outer vertical stiles
      ctx.fillStyle = dark;
      ctx.fillRect(4, 146, 12, h - 146);
      ctx.fillRect(w - 16, 22, 14, h - 22);
    },
    false
  );

  // 1C. Dark Bandung Volcanic Batu-Kali Stone Plinth Masonry Texture (256x256)
  const volcanicStoneTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#5c5f60'; // light grey mortar background
      ctx.fillRect(0, 0, w, h);
      const rows = 6;
      const rowH = h / rows;
      for (let r = 0; r < rows; r += 1) {
        const cols = 5 + (r % 2);
        const colW = w / cols;
        const offset = (r % 2) * (colW * 0.45);
        for (let c = -1; c <= cols; c += 1) {
          const seed = r * 31 + c * 17 + 7;
          const v = 34 + Math.floor(hash01(seed) * 32);
          const warm = Math.floor(hash01(seed + 3) * 8);
          ctx.fillStyle = `rgb(${v + warm}, ${v + 2}, ${v})`;
          const bx = c * colW + offset + 3;
          const by = r * rowH + 3;
          const bw = colW - 6;
          const bh = rowH - 6;
          ctx.beginPath();
          ctx.moveTo(bx + 4, by);
          ctx.lineTo(bx + bw - 3, by + 2);
          ctx.lineTo(bx + bw, by + bh - 4);
          ctx.lineTo(bx + 2, by + bh);
          ctx.closePath();
          ctx.fill();
        }
      }
      // Subtle moss & damp weathering along bottom
      const grad = ctx.createLinearGradient(0, h * 0.65, 0, h);
      grad.addColorStop(0, 'rgba(26, 36, 22, 0)');
      grad.addColorStop(1, 'rgba(24, 34, 20, 0.48)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, h * 0.65, w, h * 0.35);
    },
    true
  );

  // 1D. Weathered White Painted Bandung Concrete Texture (256x256)
  const whiteConcreteTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#e7e5df';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 600; i += 1) {
        const x = hash01(i * 3.1) * w;
        const y = hash01(i * 7.3) * h;
        const sz = 2 + hash01(i * 11.7) * 6;
        const dark = hash01(i * 5.9) > 0.5;
        ctx.fillStyle = dark ? 'rgba(95, 92, 84, 0.06)' : 'rgba(255, 255, 255, 0.09)';
        ctx.fillRect(x, y, sz, sz);
      }
      // Subtle tropical rain-streak patina
      for (let s = 0; s < 14; s += 1) {
        const sx = hash01(s * 19.3) * w;
        ctx.fillStyle = 'rgba(84, 82, 74, 0.07)';
        ctx.fillRect(sx, 0, 2 + hash01(s * 23) * 5, h);
      }
    },
    true
  );

  // 1E. White Sarnafil PVC Tent Canvas Texture (256x256)
  const tarpWhiteTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#f4f5f7';
      ctx.fillRect(0, 0, w, h);
      // Vertical tension drape folds
      for (let i = 0; i < 16; i += 1) {
        const x = (i / 16) * w;
        const g = ctx.createLinearGradient(x, 0, x + w / 16, 0);
        g.addColorStop(0, 'rgba(130, 138, 148, 0.14)');
        g.addColorStop(0.5, 'rgba(255, 255, 255, 0.10)');
        g.addColorStop(1, 'rgba(130, 138, 148, 0.14)');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, w / 16, h);
      }
      // Subtle lower grime gradient
      const bg = ctx.createLinearGradient(0, h * 0.8, 0, h);
      bg.addColorStop(0, 'rgba(120, 114, 102, 0)');
      bg.addColorStop(1, 'rgba(120, 114, 102, 0.16)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, h * 0.8, w, h * 0.2);
    },
    true
  );

  // 1F. Tropical Shade Foliage Dapple Texture (256x256)
  const foliageTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#2d5324';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i += 1) {
        const x = hash01(i * 4.3) * w;
        const y = hash01(i * 9.1) * h;
        const rx = 5 + hash01(i * 2.7) * 11;
        const ry = 3 + hash01(i * 6.3) * 7;
        const ang = hash01(i * 13.7) * Math.PI;
        const shade = hash01(i * 17.1);
        ctx.fillStyle =
          shade < 0.35 ? '#1f3e1a' : shade < 0.72 ? '#39692d' : '#52873a';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },
    true
  );

  // 1G. Sweeping Banana Leaf Texture (256x256, alphaTest 0.4)
  const bananaLeafTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      // Leaf blade shape
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#3e7325');
      grad.addColorStop(0.46, '#5c9a35');
      grad.addColorStop(0.5, '#89b752');
      grad.addColorStop(0.54, '#548e30');
      grad.addColorStop(1, '#366820');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, 4);
      ctx.quadraticCurveTo(w * 0.96, h * 0.25, w * 0.92, h * 0.84);
      ctx.quadraticCurveTo(w * 0.68, h * 0.98, w * 0.5, h - 4);
      ctx.quadraticCurveTo(w * 0.32, h * 0.98, w * 0.08, h * 0.84);
      ctx.quadraticCurveTo(w * 0.04, h * 0.25, w * 0.5, 4);
      ctx.closePath();
      ctx.fill();

      // Parallel leaf veins
      ctx.strokeStyle = 'rgba(28, 62, 16, 0.35)';
      ctx.lineWidth = 1.6;
      for (let y = 18; y < h - 18; y += 11) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5, y);
        ctx.lineTo(w * 0.92, y + 7);
        ctx.moveTo(w * 0.5, y);
        ctx.lineTo(w * 0.08, y + 7);
        ctx.stroke();
      }
      // Natural wind-splits along blade edges
      ctx.globalCompositeOperation = 'destination-out';
      for (const sy of [62, 118, 168, 208]) {
        ctx.beginPath();
        ctx.moveTo(w, sy);
        ctx.lineTo(w * 0.66, sy + 5);
        ctx.lineTo(w, sy + 9);
        ctx.closePath();
        ctx.fill();
      }
      for (const sy of [86, 148, 192]) {
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(w * 0.34, sy + 5);
        ctx.lineTo(0, sy + 9);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      // Pale central midrib
      ctx.fillStyle = '#97be5d';
      ctx.fillRect(w * 0.5 - 3, 6, 6, h - 12);
    },
    false
  );

  // Shared materials (18 + up to 2 from signAtlas = 20 total <= 22!)
  const wroughtIronFenceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(wroughtIronFenceTex ? { map: wroughtIronFenceTex } : { color: 0x1d2024 }),
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.52,
      metalness: 0.58,
    })
  );

  const scrollGateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(scrollGateTex ? { map: scrollGateTex } : { color: 0x1d2024 }),
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.5,
      metalness: 0.62,
    })
  );

  const volcanicStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: volcanicStoneTex ? 0xffffff : 0x3b3d3e,
      ...(volcanicStoneTex ? { map: volcanicStoneTex } : {}),
      roughness: 0.92,
      metalness: 0.04,
    })
  );

  const whiteConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: whiteConcreteTex ? 0xffffff : 0xe5e3dd,
      ...(whiteConcreteTex ? { map: whiteConcreteTex } : {}),
      roughness: 0.84,
      metalness: 0.04,
    })
  );

  const darkIronSolidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2226,
      roughness: 0.48,
      metalness: 0.66,
    })
  );

  const tarpWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: tarpWhiteTex ? 0xffffff : 0xf2f4f7,
      ...(tarpWhiteTex ? { map: tarpWhiteTex } : {}),
      roughness: 0.56,
      metalness: 0.03,
      side: THREE.DoubleSide,
    })
  );

  const tarpBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2652a3,
      roughness: 0.52,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );

  const tarpLightBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5ca9dd,
      roughness: 0.5,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );

  const foliageDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: foliageTex ? 0xffffff : 0x315928,
      ...(foliageTex ? { map: foliageTex } : {}),
      roughness: 0.88,
      metalness: 0.0,
    })
  );

  const bananaLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: bananaLeafTex ? 0xffffff : 0x4d852d,
      ...(bananaLeafTex ? { map: bananaLeafTex } : {}),
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.02,
    })
  );

  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x544537,
      roughness: 0.93,
      metalness: 0.0,
    })
  );

  const woodCartMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9b7047,
      roughness: 0.78,
      metalness: 0.04,
    })
  );

  const glassShowcaseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbe0ea,
      transparent: true,
      opacity: 0.38,
      roughness: 0.14,
      metalness: 0.25,
    })
  );

  const accentOrangeRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd94b27,
      roughness: 0.44,
      metalness: 0.06,
      side: THREE.DoubleSide,
    })
  );

  const accentGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e7d5a,
      roughness: 0.45,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );

  const accentYellowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdfb128,
      roughness: 0.52,
      metalness: 0.16,
    })
  );

  const pavingGreyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9da1a6,
      roughness: 0.9,
      metalness: 0.04,
    })
  );

  // Vertex-colored bodywork material so static parked scooters render in 1 draw call
  const scooterBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.3,
      metalness: 0.52,
    })
  );

  // =========================================================================
  // 2. SINGLE 2048x2048 SIGN & GRAFFITI ATLAS (signAtlasOverflow === false)
  // =========================================================================
  const signAtlas = createSignAtlas(2048, 2048, 6);

  const drawCorrugatedBase = (ctx: CanvasRenderingContext2D, w: number, h: number, seed: number) => {
    ctx.fillStyle = '#2c2f32';
    ctx.fillRect(0, 0, w, h);
    const ribs = 32;
    const rw = w / ribs;
    for (let i = 0; i < ribs; i += 1) {
      const rx = i * rw;
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(rx, 0, rw * 0.35, h);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(rx + rw * 0.55, 0, rw * 0.25, h);
    }
    // Weathered rust patches
    for (let k = 0; k < 10; k += 1) {
      const rx = hash01(seed + k * 7) * w;
      const ry = hash01(seed + k * 13) * h;
      const rr = 14 + hash01(seed + k * 19) * 34;
      ctx.fillStyle = 'rgba(92, 54, 34, 0.22)';
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const tiles = {
    graffitiNorthPillar: signAtlas.addTile(192, 320, (ctx, w, h) => {
      ctx.fillStyle = '#c8c5bc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(72,70,64,0.22)';
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.rotate(-0.08);
      ctx.strokeStyle = '#141618';
      ctx.lineWidth = 7;
      ctx.font = '900 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText('BOWO', 0, -40);
      ctx.strokeText('BDG', 0, 18);
      ctx.strokeText('2025', 0, 74);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-64, 96);
      ctx.bezierCurveTo(-10, 114, 24, 84, 68, 108);
      ctx.stroke();
      ctx.restore();
    }),

    graffitiZincA: signAtlas.addTile(
      384,
      192,
      (ctx, w, h) => {
        drawCorrugatedBase(ctx, w, h, 11);
        ctx.strokeStyle = 'rgba(232, 236, 240, 0.78)';
        ctx.lineWidth = 5;
        ctx.font = 'italic 900 66px sans-serif';
        ctx.strokeText('RENO', 22, 116);
        ctx.strokeStyle = 'rgba(205, 212, 218, 0.68)';
        ctx.lineWidth = 4;
        ctx.font = '900 54px sans-serif';
        ctx.strokeText('DU-40', 206, 134);
        ctx.beginPath();
        ctx.arc(76, 138, 28, 0, Math.PI * 2);
        ctx.stroke();
      },
      { doubleSide: true }
    ),

    graffitiZincB: signAtlas.addTile(
      384,
      192,
      (ctx, w, h) => {
        drawCorrugatedBase(ctx, w, h, 27);
        ctx.strokeStyle = 'rgba(236, 240, 244, 0.82)';
        ctx.lineWidth = 6;
        ctx.font = '900 76px sans-serif';
        ctx.strokeText('B E T', 18, 128);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(215, 222, 228, 0.65)';
        ctx.font = 'italic 700 42px sans-serif';
        ctx.strokeText('MONJU', 220, 148);
        ctx.beginPath();
        ctx.moveTo(22, 154);
        ctx.quadraticCurveTo(185, 132, 358, 162);
        ctx.stroke();
      },
      { doubleSide: true }
    ),

    graffitiZincC: signAtlas.addTile(
      384,
      192,
      (ctx, w, h) => {
        drawCorrugatedBase(ctx, w, h, 43);
        ctx.strokeStyle = 'rgba(225, 230, 234, 0.74)';
        ctx.lineWidth = 4;
        ctx.font = 'italic 700 46px sans-serif';
        ctx.strokeText('ASLM', 26, 98);
        ctx.font = '700 42px sans-serif';
        ctx.strokeText('BANDUNG', 160, 144);
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 6; i += 1) {
          ctx.beginPath();
          ctx.moveTo(40 + i * 54, 118);
          ctx.lineTo(44 + i * 54, 166);
          ctx.stroke();
        }
      },
      { doubleSide: true }
    ),

    metroJabarBusSign: signAtlas.addTile(
      192,
      192,
      (ctx, w, h) => {
        ctx.fillStyle = '#e5b828';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#1a4587';
        ctx.fillRect(10, 10, w - 20, 96);
        // Bus glyph
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(58, 26, 76, 54);
        ctx.fillStyle = '#1a4587';
        ctx.fillRect(66, 34, 60, 24);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(76, 86, 7, 0, Math.PI * 2);
        ctx.arc(116, 86, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#161b22';
        ctx.font = '900 22px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('METRO JABAR', w * 0.5, 138);
        ctx.font = '800 20px sans-serif';
        ctx.fillText('TRANS BUS', w * 0.5, 168);
      },
      { doubleSide: true }
    ),

    bajulCartSign: signAtlas.addTile(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#1e509b';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#ffe14d';
      ctx.font = '900 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BAJUL', w * 0.5, 74);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 18px sans-serif';
      ctx.fillText('JAJANAN BANDUNG', w * 0.5, 106);
    }),

    lontongKariGlass: signAtlas.addTile(384, 160, (ctx, w, h) => {
      // Warm glass showcase backdrop with bowls & ketupat silhouette
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#a9b5a6');
      g.addColorStop(0.55, '#685947');
      g.addColorStop(1, '#443728');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Warm food bowls inside
      ctx.fillStyle = '#e8dfd1';
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.arc(54 + i * 86, 132, 24, 0, Math.PI);
        ctx.fill();
      }
      // Red/yellow painted glass lettering "LONTONG KARI"
      ctx.font = '900 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#b9261b';
      ctx.strokeText('LONTONG', w * 0.5, 62);
      ctx.fillStyle = '#ffdf42';
      ctx.fillText('LONTONG', w * 0.5, 62);
      ctx.strokeText('KARI', w * 0.5, 114);
      ctx.fillText('KARI', w * 0.5, 114);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 18px sans-serif';
      ctx.fillText('SPESIAL BANDUNG', w * 0.5, 144);
    }),

    lontongKariSide: signAtlas.addTile(256, 160, (ctx, w, h) => {
      ctx.fillStyle = '#e7ddc8';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6f4c2b';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#b9261b';
      ctx.font = '900 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LONTONG', w * 0.5, 68);
      ctx.fillText('KARI', w * 0.5, 112);
      ctx.fillStyle = '#2d4b2d';
      ctx.font = '700 18px sans-serif';
      ctx.fillText('ENAK & MURAH', w * 0.5, 142);
    }),

    kupatTahuGlass: signAtlas.addTile(384, 160, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#c2ad84');
      g.addColorStop(0.55, '#6b5338');
      g.addColorStop(1, '#3b2c1d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Center vertical wood divider
      ctx.fillStyle = '#5a3a20';
      ctx.fillRect(w * 0.5 - 5, 0, 10, h);
      ctx.textAlign = 'center';
      // Left pane: KUPAT TAHU / PETIS
      ctx.font = '900 32px sans-serif';
      ctx.strokeStyle = '#3c210e';
      ctx.lineWidth = 5;
      ctx.strokeText('KUPAT TAHU', w * 0.25, 56);
      ctx.fillStyle = '#fff3d4';
      ctx.fillText('KUPAT TAHU', w * 0.25, 56);
      ctx.font = '900 44px sans-serif';
      ctx.strokeText('PETIS', w * 0.25, 112);
      ctx.fillStyle = '#ffd54a';
      ctx.fillText('PETIS', w * 0.25, 112);
      // Right pane: KUPAT TAHU / SINGAPARNA
      ctx.font = '900 28px sans-serif';
      ctx.strokeText('KUPAT TAHU', w * 0.75, 56);
      ctx.fillStyle = '#fff3d4';
      ctx.fillText('KUPAT TAHU', w * 0.75, 56);
      ctx.fillStyle = '#f5ecd7';
      ctx.fillRect(w * 0.55, 82, w * 0.4, 52);
      ctx.fillStyle = '#992c1b';
      ctx.font = '900 24px sans-serif';
      ctx.fillText('SINGAPARNA', w * 0.75, 116);
    }),

    kupatTahuSide: signAtlas.addTile(256, 160, (ctx, w, h) => {
      ctx.fillStyle = '#eadec9';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#5c3c22';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#753118';
      ctx.font = '900 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KUPAT TAHU', w * 0.5, 62);
      ctx.fillText('PETIS', w * 0.5, 102);
      ctx.fillStyle = '#2e5d34';
      ctx.font = '800 20px sans-serif';
      ctx.fillText('SINGAPARNA', w * 0.5, 138);
    }),

    segelasCeritaStandee: signAtlas.addTile(192, 256, (ctx, w, h) => {
      ctx.fillStyle = '#f4f0e4';
      ctx.fillRect(0, 0, w, h);
      // Green sweeping wave
      ctx.fillStyle = '#1a5a3a';
      ctx.beginPath();
      ctx.moveTo(0, 96);
      ctx.quadraticCurveTo(w * 0.5, 64, w, 92);
      ctx.lineTo(w, 122);
      ctx.lineTo(0, 122);
      ctx.closePath();
      ctx.fill();
      // Barista shoulder silhouette at top
      ctx.fillStyle = '#9e6234';
      ctx.beginPath();
      ctx.arc(w * 0.55, 48, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(w * 0.34, 68, w * 0.42, 40);
      // Title
      ctx.fillStyle = '#174c31';
      ctx.font = '900 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SEGELAS', w * 0.5, 158);
      ctx.fillText('CERITA', w * 0.5, 188);
      // Bottom specs strip
      ctx.fillStyle = '#174c31';
      ctx.fillRect(10, 212, w - 20, 34);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 14px sans-serif';
      ctx.fillText('100% | 250 ml | KOPI', w * 0.5, 234);
    }),

    segelasCeritaCart: signAtlas.addTile(320, 192, (ctx, w, h) => {
      ctx.fillStyle = '#184b31';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f5f0e2';
      ctx.font = '900 32px sans-serif';
      ctx.fillText('SEGELAS', 18, 52);
      ctx.fillText('CERITA', 18, 88);
      // Cute yellow-cream coffee cup badge
      ctx.fillStyle = '#f2d36b';
      ctx.beginPath();
      ctx.arc(64, 140, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#184b31';
      ctx.beginPath();
      ctx.arc(54, 134, 4, 0, Math.PI * 2);
      ctx.arc(74, 134, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#184b31';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(64, 142, 12, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      // Right bottled coffee trio
      for (let i = 0; i < 3; i += 1) {
        const bx = 178 + i * 44;
        ctx.fillStyle = i === 1 ? '#d7b78c' : '#e8dfd1';
        ctx.fillRect(bx, 48, 32, 92);
        ctx.fillStyle = '#184b31';
        ctx.fillRect(bx + 6, 36, 20, 12);
      }
      ctx.fillStyle = '#e7d79d';
      ctx.font = '700 15px sans-serif';
      ctx.fillText('100% BIJI KOPI ASLI', 164, 172);
    }),

    segelasCeritaPastry: signAtlas.addTile(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#efe8da';
      ctx.fillRect(0, 0, w, h);
      // Two glass shelf lines
      ctx.fillStyle = '#b4b8b8';
      ctx.fillRect(0, 58, w, 6);
      ctx.fillRect(0, 114, w, 8);
      // Golden pastries/croissants on shelves
      for (let row = 0; row < 2; row += 1) {
        const py = row === 0 ? 38 : 94;
        for (let i = 0; i < 6; i += 1) {
          ctx.fillStyle = i % 2 === 0 ? '#c8873c' : '#df9f4f';
          ctx.beginPath();
          ctx.ellipse(26 + i * 40, py, 16, 12, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }),

    leMineraleValance: signAtlas.addTile(
      384,
      96,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, '#4ea0d9');
        g.addColorStop(0.5, '#72bce9');
        g.addColorStop(1, '#4ea0d9');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, h - 10, w, 10);
        ctx.fillStyle = '#d32f2f';
        ctx.font = 'italic 900 28px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Le Minerale', w * 0.5, 38);
        ctx.fillStyle = '#0d3f73';
        ctx.font = '800 20px sans-serif';
        ctx.fillText('Kebaikan Mineral Terlindungi', w * 0.5, 72);
      },
      { doubleSide: true }
    ),

    leMineralePeakLogo: signAtlas.addTile(
      256,
      160,
      (ctx, w, h) => {
        ctx.fillStyle = '#62b0e2';
        ctx.fillRect(0, 0, w, h);
        // White emblem ribbon
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(w * 0.5, h * 0.54, 104, 44, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#155499';
        ctx.font = 'italic 900 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Le', w * 0.5, h * 0.46);
        ctx.fillStyle = '#d42c2c';
        ctx.font = 'italic 900 32px sans-serif';
        ctx.fillText('Minerale', w * 0.5, h * 0.68);
      },
      { doubleSide: true }
    ),

    warungSachets: signAtlas.addTile(
      384,
      192,
      (ctx, w, h) => {
        ctx.fillStyle = '#2d241d';
        ctx.fillRect(0, 0, w, h);
        const palette = [
          '#d83226', '#f2c12e', '#1e69b8', '#2a8f47',
          '#e36c20', '#8f2d87', '#e03e70', '#633c20',
        ];
        const cols = 14;
        const rows = 5;
        const cw = w / cols;
        const rh = h / rows;
        for (let c = 0; c < cols; c += 1) {
          const baseCol = palette[c % palette.length];
          for (let r = 0; r < rows; r += 1) {
            const sx = c * cw + 2;
            const sy = r * rh + 2;
            ctx.fillStyle = baseCol;
            ctx.fillRect(sx, sy, cw - 4, rh - 5);
            ctx.fillStyle = 'rgba(255,255,255,0.82)';
            ctx.fillRect(sx + 3, sy + 5, cw - 10, 7);
            ctx.fillStyle = 'rgba(0,0,0,0.28)';
            ctx.fillRect(sx + 3, sy + rh - 13, cw - 10, 4);
          }
        }
      },
      { doubleSide: true }
    ),

    billboardFace: signAtlas.addTile(384, 192, (ctx, w, h) => {
      ctx.fillStyle = '#333639';
      ctx.fillRect(0, 0, w, h);
      // Vertical steel panel seams
      ctx.strokeStyle = '#232629';
      ctx.lineWidth = 3;
      for (let i = 1; i < 12; i += 1) {
        const x = (i / 12) * w;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let j = 1; j < 4; j += 1) {
        const y = (j / 4) * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // Subtle sun weathering
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0.06)');
      g.addColorStop(1, 'rgba(0,0,0,0.18)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }),

    guardhouseVent: signAtlas.addTile(256, 64, (ctx, w, h) => {
      ctx.fillStyle = '#737673';
      ctx.fillRect(0, 0, w, h);
      const blocks = 6;
      const bw = w / blocks;
      for (let i = 0; i < blocks; i += 1) {
        const bx = i * bw + 6;
        const by = 10;
        const s = bw - 12;
        const sh = h - 20;
        ctx.fillStyle = '#2a2e2c';
        ctx.fillRect(bx, by, s, sh);
        // Decorative concrete roster star/cross cutout
        ctx.strokeStyle = '#a4a7a1';
        ctx.lineWidth = 4;
        ctx.strokeRect(bx + 2, by + 2, s - 4, sh - 4);
        ctx.beginPath();
        ctx.moveTo(bx + 4, by + 4);
        ctx.lineTo(bx + s - 4, by + sh - 4);
        ctx.moveTo(bx + s - 4, by + 4);
        ctx.lineTo(bx + 4, by + sh - 4);
        ctx.stroke();
      }
    }),
  };

  signAtlas.finalize();
  const signAtlasOverflow = signAtlas.hasOverflowed();

  // =========================================================================
  // 3. STATIC GEOMETRY BUCKETING (ULTRA-LOW DRAW CALLS, SELECTIVE SHADOWS)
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
    opts?: Parameters<typeof pushGeo>[5]
  ) => pushGeo(new THREE.BoxGeometry(w, h, d), mat, x, y, z, opts);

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

  // Sign atlas quad helper (automatically batches into signAtlas's single shared front/double material!)
  const addSignQuad = (
    planeW: number,
    planeH: number,
    tile: SignAtlasTile,
    x: number,
    y: number,
    z: number,
    ry = -Math.PI / 2,
    rx = 0
  ) => {
    const mesh = signAtlas.createSignMesh(planeW, planeH, tile);
    const mat = mesh.material as THREE.Material;
    pushGeo(mesh.geometry, mat, x, y, z, { rx, ry, castShadow: false, receiveShadow: true });
  };

  // =========================================================================
  // 4. REUSABLE ARCHITECTURAL & PROP SUB-BUILDERS
  // =========================================================================

  /** White pyramid-capped concrete pier */
  const addWhitePier = (
    lx: number,
    lz: number,
    width: number,
    height: number,
    capH = 0.24,
    castShadow = true
  ) => {
    addBox(width + 0.08, 0.14, width + 0.08, whiteConcreteMat, lx, 0.07, lz, { castShadow });
    addBox(width, height, width, whiteConcreteMat, lx, height * 0.5, lz, { castShadow });
    addBox(width + 0.09, 0.08, width + 0.09, whiteConcreteMat, lx, height + 0.04, lz, { castShadow });
    // Stepped pyramid cap (4-sided cone rotated 45 deg)
    pushGeo(
      new THREE.ConeGeometry((width + 0.04) * 0.72, capH, 4),
      whiteConcreteMat,
      lx,
      height + 0.08 + capH * 0.5,
      lz,
      { ry: Math.PI * 0.25, castShadow }
    );
  };

  /** Dark volcanic-stone plinth + black wrought-iron double-circle-ring fence stretch */
  const addWroughtIronStretch = (zStart: number, zEnd: number, bayTarget = 2.85) => {
    const span = zEnd - zStart;
    if (span <= 0.1) return;
    const plinthH = 0.65;
    const copingH = 0.08;
    const fenceBot = plinthH + copingH;
    const fenceH = 2.25;
    const foundationDepth = options.foundationDepth ?? 0;
    const bays = Math.max(1, Math.round(span / bayTarget));
    const bayLen = span / bays;

    // Subdivide the plinth and grille together so each bay follows the grade.
    for (let b = 0; b < bays; b += 1) {
      const midZ = zStart + (b + 0.5) * bayLen;
      const plinthRaw = new THREE.BoxGeometry(0.36, plinthH + foundationDepth, bayLen);
      const uv = plinthRaw.attributes.uv;
      for (let i = 0; i < uv.count; i += 1) {
        uv.setXY(i, uv.getX(i) * (bayLen / 2.2), uv.getY(i) * 0.85);
      }
      pushGeo(plinthRaw, volcanicStoneMat, 0, (plinthH - foundationDepth) * 0.5, midZ, { castShadow: true });
      addBox(0.42, copingH, bayLen, pavingGreyMat, 0, plinthH + copingH * 0.5, midZ, { castShadow: false });
      addBox(0.045, 0.045, bayLen, darkIronSolidMat, 0, fenceBot + fenceH - 0.14, midZ);
      addBox(0.045, 0.045, bayLen, darkIronSolidMat, 0, fenceBot + 0.04, midZ);
      addPlane(bayLen, fenceH, wroughtIronFenceMat, 0, fenceBot + fenceH * 0.5, midZ, {
        ry: -Math.PI / 2,
        repeatX: Math.max(1, Math.round(bayLen / 1.45)),
        repeatY: 1,
        castShadow: false,
      });
    }

    for (let b = 0; b <= bays; b += 1) {
      const pz = zStart + b * bayLen;
      addBox(0.085, fenceH + 0.04, 0.085, darkIronSolidMat, 0, fenceBot + fenceH * 0.5, pz, {
        castShadow: false,
      });
    }
  };

  /** White slotted concrete balustrade stretch */
  const addWhiteSlottedBalustrade = (zStart: number, zEnd: number, lx = 0, rotY = 0) => {
    const span = zEnd - zStart;
    if (span <= 0.2) return;
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const pt = (localAlong: number): [number, number] => [
      lx + sinR * localAlong,
      zStart + cosR * localAlong,
    ];
    const [mx, mz] = pt(span * 0.5);
    // Base curb & top handrail
    addBox(0.24, 0.34, span, whiteConcreteMat, mx, 0.17, mz, { ry: rotY, castShadow: true });
    addBox(0.28, 0.18, span, whiteConcreteMat, mx, 1.46, mz, { ry: rotY, castShadow: true });
    // Vertical concrete balusters forming crisp slotted cutouts
    const step = 0.28;
    const count = Math.max(2, Math.floor((span - 0.16) / step));
    for (let i = 0; i <= count; i += 1) {
      const along = 0.12 + (i / count) * (span - 0.24);
      const [bx, bz] = pt(along);
      addBox(0.18, 1.04, 0.14, whiteConcreteMat, bx, 0.86, bz, { ry: rotY, castShadow: true });
    }
  };

  /** White peaked pyramid `sarnafil` event pavilion tent */
  const addSarnafilTent = (
    lx: number,
    lz: number,
    size: number,
    wallH: number,
    peakH: number,
    openWest = false
  ) => {
    const hs = size * 0.5;
    // 4 galvanized corner poles
    for (const sx of [-hs + 0.06, hs - 0.06]) {
      for (const sz of [-hs + 0.06, hs - 0.06]) {
        addCyl(0.032, 0.036, wallH, 6, darkIronSolidMat, lx + sx, wallH * 0.5, lz + sz, {
          castShadow: false,
        });
      }
    }
    // Side canvas curtains (East, North, South, and optionally West)
    addPlane(size, wallH, tarpWhiteMat, lx + hs, wallH * 0.5, lz, {
      ry: Math.PI / 2,
      castShadow: true,
    });
    addPlane(size, wallH, tarpWhiteMat, lx, wallH * 0.5, lz - hs, {
      ry: Math.PI,
      castShadow: true,
    });
    addPlane(size, wallH, tarpWhiteMat, lx, wallH * 0.5, lz + hs, {
      ry: 0,
      castShadow: true,
    });
    if (openWest) {
      // Partial rolled-back curtains + valance header on West side
      addPlane(size, 0.42, tarpWhiteMat, lx - hs, wallH - 0.21, lz, {
        ry: -Math.PI / 2,
        castShadow: true,
      });
      addPlane(size * 0.24, wallH - 0.42, tarpWhiteMat, lx - hs, (wallH - 0.42) * 0.5, lz - hs + size * 0.12, {
        ry: -Math.PI / 2,
        castShadow: false,
      });
      addPlane(size * 0.24, wallH - 0.42, tarpWhiteMat, lx - hs, (wallH - 0.42) * 0.5, lz + hs - size * 0.12, {
        ry: -Math.PI / 2,
        castShadow: false,
      });
    } else {
      addPlane(size, wallH, tarpWhiteMat, lx - hs, wallH * 0.5, lz, {
        ry: -Math.PI / 2,
        castShadow: true,
      });
    }
    // Concave sweeping pyramid roof + metallic spire finial
    pushGeo(
      createSarnafilRoofGeometry(size + 0.18, size + 0.18, peakH, 5),
      tarpWhiteMat,
      lx,
      wallH,
      lz,
      { castShadow: true }
    );
    addCyl(0.015, 0.04, 0.42, 6, darkIronSolidMat, lx, wallH + peakH + 0.18, lz, {
      castShadow: false,
    });
  };

  /** Tall lush tropical shade tree */
  const addTropicalTree = (
    lx: number,
    lz: number,
    trunkH: number,
    crownR: number,
    seed: number
  ) => {
    const leanX = (hash01(seed) - 0.5) * 0.12;
    const leanZ = (hash01(seed + 1) - 0.5) * 0.12;
    addCyl(
      crownR * 0.065,
      crownR * 0.11,
      trunkH,
      7,
      barkMat,
      lx,
      trunkH * 0.5,
      lz,
      { rx: leanZ, rz: leanX, castShadow: true }
    );
    // 2 spreading upper limbs
    for (let b = 0; b < 2; b += 1) {
      const ang = seed * 2.1 + b * Math.PI + 0.4;
      addCyl(
        crownR * 0.035,
        crownR * 0.055,
        trunkH * 0.44,
        6,
        barkMat,
        lx + Math.cos(ang) * crownR * 0.25,
        trunkH * 0.85,
        lz + Math.sin(ang) * crownR * 0.25,
        { rx: Math.sin(ang) * 0.45, rz: -Math.cos(ang) * 0.45, castShadow: false }
      );
    }
    // Multi-lobe organic foliage crown
    const lobes = 5;
    for (let i = 0; i < lobes; i += 1) {
      const a = (i / lobes) * Math.PI * 2 + seed;
      const dist = i === 0 ? 0 : crownR * (0.42 + hash01(seed + i * 5) * 0.22);
      const r = crownR * (i === 0 ? 0.78 : 0.56 + hash01(seed + i * 9) * 0.18);
      const hy = trunkH + (i === 0 ? crownR * 0.34 : (hash01(seed + i * 13) - 0.2) * crownR * 0.42);
      pushGeo(
        createBranchSpray(2 * r),
        treeFoliage(foliageDarkMat),
        lx + Math.cos(a) * dist,
        hy,
        lz + Math.sin(a) * dist,
        { sx: 1.15, sy: 0.78, sz: 1.15, ry: a, castShadow: true }
      );
    }
  };

  /** Giant tropical banana tree cluster (`pohon pisang`) */
  const addBananaCluster = (lx: number, lz: number, scale: number, seed: number) => {
    const stems = 2;
    for (let s = 0; s < stems; s += 1) {
      const ox = (s === 0 ? 0 : (hash01(seed + 4) - 0.5) * 0.9) * scale;
      const oz = (s === 0 ? 0 : (hash01(seed + 8) - 0.5) * 0.9) * scale;
      const stemH = (2.6 + hash01(seed + s * 11) * 1.1) * scale;
      addCyl(0.11 * scale, 0.17 * scale, stemH, 7, barkMat, lx + ox, stemH * 0.5, lz + oz, {
        castShadow: true,
      });
      const fronds = 8;
      for (let f = 0; f < fronds; f += 1) {
        const yaw = (f / fronds) * Math.PI * 2 + hash01(seed + f * 3) * 0.4;
        const pitch = -0.35 - hash01(seed + f * 7) * 0.42;
        const fLen = (2.2 + hash01(seed + f * 13) * 0.85) * scale;
        const fWid = (0.62 + hash01(seed + f * 17) * 0.18) * scale;
        pushGeo(
          createBananaLeafGeometry(fLen, fWid),
          bananaLeafMat,
          lx + ox,
          stemH - 0.15 * scale,
          lz + oz,
          { rx: pitch, ry: yaw, castShadow: true }
        );
      }
    }
  };

  /** Static parked Indonesian scooter (vertex-colored bodywork -> 0 extra materials) */
  const addStaticScooter = (
    lx: number,
    lz: number,
    yaw: number,
    bodyRgb: readonly [number, number, number]
  ) => {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const localPt = (px: number, pz: number): [number, number] => [
      lx + cosY * px + sinY * pz,
      lz - sinY * px + cosY * pz,
    ];

    // Front & rear tires
    for (const wz of [-0.52, 0.52]) {
      const [wx, wzWorld] = localPt(0, wz);
      pushGeo(new THREE.TorusGeometry(0.22, 0.055, 6, 12), darkIronSolidMat, wx, 0.24, wzWorld, {
        ry: yaw + Math.PI * 0.5,
      });
    }
    // Lower deck & rear fairing (vertex-colored)
    const [bx, bz] = localPt(0, -0.08);
    addBox(0.38, 0.34, 0.96, scooterBodyMat, bx, 0.48, bz, { ry: yaw, rgb: bodyRgb });
    // Front leg shield
    const [fx, fz] = localPt(0, 0.46);
    addBox(0.4, 0.68, 0.24, scooterBodyMat, fx, 0.68, fz, {
      rx: -0.18,
      ry: yaw,
      rgb: bodyRgb,
    });
    // Seat cushion
    const [sx, sz] = localPt(0, -0.2);
    addBox(0.32, 0.12, 0.62, darkIronSolidMat, sx, 0.72, sz, { ry: yaw });
    // Handlebar & mirrors
    const [hx, hz] = localPt(0, 0.42);
    addBox(0.62, 0.06, 0.08, darkIronSolidMat, hx, 1.04, hz, { ry: yaw });
  };

  /** Molded orange/red water-filled plastic road barrier */
  const addPlasticBarrier = (lx: number, lz: number, ry = 0, lenM = 1.0) => {
    addBox(0.42, 0.26, lenM, accentOrangeRedMat, lx, 0.13, lz, { ry });
    addBox(0.32, 0.34, lenM * 0.92, accentOrangeRedMat, lx, 0.43, lz, { ry });
    addBox(0.2, 0.2, lenM * 0.84, accentOrangeRedMat, lx, 0.7, lz, { ry });
  };

  /** Green plastic bakso stool */
  const addGreenStool = (lx: number, lz: number) => {
    addBox(0.27, 0.04, 0.27, accentGreenMat, lx, 0.43, lz);
    for (const ox of [-0.1, 0.1]) {
      for (const oz of [-0.1, 0.1]) {
        addBox(0.035, 0.42, 0.035, accentGreenMat, lx + ox, 0.21, lz + oz);
      }
    }
  };

  /** Detailed Bandung PKL wooden/glass gerobak pushcart facing Jl. Dipati Ukur (-X) */
  const addPklGerobak = (
    lx: number,
    lz: number,
    lengthZ: number,
    frontTile?: SignAtlasTile,
    sideTile?: SignAtlasTile,
    hasBlueRoof = true
  ) => {
    const depthX = 0.74;
    const baseH = 0.84;
    const vitrineH = 0.78;
    const yBase = 0.26;

    // Wooden lower cabinet
    addBox(depthX, baseH, lengthZ, woodCartMat, lx, yBase + baseH * 0.5, lz, { castShadow: true });
    // Counter trim lip
    addBox(depthX + 0.06, 0.05, lengthZ + 0.06, woodCartMat, lx, yBase + baseH + 0.025, lz);
    // Corner posts for upper glass showcase
    for (const ox of [-depthX * 0.46, depthX * 0.46]) {
      for (const oz of [-lengthZ * 0.47, lengthZ * 0.47]) {
        addBox(0.055, vitrineH + 0.12, 0.055, woodCartMat, lx + ox, yBase + baseH + vitrineH * 0.5, lz + oz);
      }
    }
    // Upper wooden roof frame
    addBox(depthX + 0.04, 0.06, lengthZ + 0.04, woodCartMat, lx, yBase + baseH + vitrineH + 0.03, lz);
    // Glass showcase enclosure
    addBox(depthX - 0.08, vitrineH - 0.06, lengthZ - 0.1, glassShowcaseMat, lx, yBase + baseH + vitrineH * 0.5, lz);

    // Front & side painted cart signage
    if (frontTile) {
      addSignQuad(
        lengthZ - 0.14,
        vitrineH - 0.08,
        frontTile,
        lx - depthX * 0.5 - 0.012,
        yBase + baseH + vitrineH * 0.5,
        lz,
        -Math.PI / 2
      );
    }
    if (sideTile) {
      addSignQuad(
        depthX - 0.12,
        baseH - 0.14,
        sideTile,
        lx,
        yBase + baseH * 0.5,
        lz - lengthZ * 0.5 - 0.012,
        Math.PI
      );
      addSignQuad(
        depthX - 0.12,
        baseH - 0.14,
        sideTile,
        lx,
        yBase + baseH * 0.5,
        lz + lengthZ * 0.5 + 0.012,
        0
      );
    }

    // Large spoked bicycle wheel on street-facing side + opposite wheel & wooden stand legs
    for (const wx of [lx - depthX * 0.5 - 0.06, lx + depthX * 0.5 + 0.05]) {
      pushGeo(new THREE.TorusGeometry(0.33, 0.03, 6, 16), darkIronSolidMat, wx, 0.35, lz + 0.18, {
        ry: Math.PI * 0.5,
      });
      // Hub & 4 spoke cross-bars
      addCyl(0.03, 0.03, 0.08, 6, darkIronSolidMat, wx, 0.35, lz + 0.18, { rz: Math.PI * 0.5 });
      for (let sp = 0; sp < 4; sp += 1) {
        addBox(0.014, 0.62, 0.014, darkIronSolidMat, wx, 0.35, lz + 0.18, {
          rx: (sp * Math.PI) / 4,
        });
      }
    }
    // Kickstand legs at North end
    for (const kx of [lx - 0.28, lx + 0.28]) {
      addBox(0.05, 0.28, 0.05, woodCartMat, kx, 0.14, lz - lengthZ * 0.42);
    }

    // Sloped royal-blue tarp roof overhang
    if (hasBlueRoof) {
      addBox(depthX + 0.44, 0.05, lengthZ + 0.38, tarpBlueMat, lx - 0.06, yBase + baseH + vitrineH + 0.16, lz, {
        rz: 0.12,
        castShadow: true,
      });
    }
  };

  // =========================================================================
  // 5. ZONE 1: NORTH TREED & GRAFFITI-BACKED FENCE (lz = 2.0 .. 36.0)
  // =========================================================================
  // North concrete corner pillar with black graffiti tag (Photo 1 far left)
  addWhitePier(0.0, 2.0, 0.72, 2.45, 0.28, true);
  addSignQuad(0.62, 1.65, tiles.graffitiNorthPillar, -0.37, 1.25, 2.0, -Math.PI / 2);

  // Dark stone plinth + wrought-iron double-circle-ring fence
  addWroughtIronStretch(2.38, 36.0, 2.8);

  // Weathered dark corrugated zinc graffiti backing panels behind North fence (lx = +0.10)
  const graffitiTiles = [tiles.graffitiZincA, tiles.graffitiZincB, tiles.graffitiZincC];
  const zincPanels = 11;
  const zincStart = 4.6;
  const zincSpan = 35.6 - zincStart;
  const zincPanelW = zincSpan / zincPanels;
  for (let i = 0; i < zincPanels; i += 1) {
    const pz = zincStart + (i + 0.5) * zincPanelW;
    const panelH = 1.82 + (i % 3 === 1 ? 0.06 : 0);
    addSignQuad(
      zincPanelW - 0.04,
      panelH,
      graffitiTiles[i % graffitiTiles.length],
      0.11,
      0.74 + panelH * 0.5,
      pz,
      -Math.PI / 2
    );
  }

  // Giant sweeping banana tree grove (`pohon pisang`) right behind North fence (Photo 1)
  const bananaSpots: ReadonlyArray<readonly [number, number, number]> = [
    [2.1, 5.2, 1.15],
    [2.6, 9.4, 1.22],
    [2.0, 13.8, 1.05],
    [3.1, 19.6, 1.12],
    [2.2, 26.2, 1.08],
    [2.4, 33.4, 0.96],
  ];
  bananaSpots.forEach(([bx, bz, sc], idx) => addBananaCluster(bx, bz, sc, 10 + idx * 7));

  // Tall tropical shade tree canopy grove behind North & Mid-North fence (Photos 1-3)
  const northTrees: ReadonlyArray<readonly [number, number, number, number]> = [
    [6.4, 4.4, 6.2, 4.2],
    [7.2, 10.6, 7.6, 4.8],
    [8.4, 17.2, 8.2, 5.1],
    [6.2, 23.4, 7.1, 4.5],
    [7.4, 29.8, 7.8, 4.7],
    [5.4, 35.8, 6.6, 4.1],
    [6.2, 41.2, 6.2, 3.8],
    [4.8, 48.2, 5.4, 3.6],
  ];
  northTrees.forEach(([txPos, tzPos, th, cr], idx) =>
    addTropicalTree(txPos, tzPos, th, cr, 33 + idx * 13)
  );

  // Small rustic park shed peeking above the North graffiti fence (Photos 1-2)
  addBox(3.2, 2.7, 5.2, pavingGreyMat, 5.6, 1.35, 13.4, { castShadow: true });
  addBox(3.7, 0.12, 5.6, darkIronSolidMat, 5.6, 2.86, 13.4, { rz: -0.14, castShadow: true });

  // Sidewalk yellow tactile guiding strip (lx = -1.15, strictly inside sidewalk)
  addBox(0.3, 0.016, 59.5, accentYellowMat, -1.15, 0.008, 32.25);

  // Stacked grey paving slabs near curb (Photo 1 foreground, outer edge >= -2.02)
  const slabStacks: ReadonlyArray<readonly [number, number, number]> = [
    [-1.68, 6.4, 5],
    [-1.68, 7.5, 7],
    [-1.68, 8.5, 6],
    [-1.68, 9.6, 4],
  ];
  for (const [sx, sz, layers] of slabStacks) {
    for (let l = 0; l < layers; l += 1) {
      addBox(0.56, 0.055, 0.58, pavingGreyMat, sx, 0.03 + l * 0.058, sz);
    }
  }

  // Low metal bench frames along North plinth base (Photos 1-2)
  for (const bz of [4.2, 7.0, 9.8, 12.6, 15.6, 18.8, 22.4, 27.6, 31.8]) {
    addBox(0.44, 0.04, 0.92, pavingGreyMat, -0.52, 0.34, bz);
    for (const lo of [-0.34, 0.34]) {
      addBox(0.34, 0.32, 0.05, darkIronSolidMat, -0.52, 0.16, bz + lo);
    }
  }

  // Red plastic road barrier on North sidewalk edge (Photo 1 right, lx >= -2.06)
  addPlasticBarrier(-1.82, 24.4, 0.08, 0.96);

  // =========================================================================
  // 6. ZONE 2: MID-NORTH OPEN VISTA, BUS STOP & VENDOR STALLS (lz = 36.0 .. 64.0)
  // =========================================================================
  addWroughtIronStretch(36.0, 64.0, 2.8);

  // Yellow tubular Metro Jabar Trans bus-stop sign pole (Photo 4 left)
  addCyl(0.055, 0.06, 3.2, 8, accentYellowMat, -1.62, 1.6, 46.5, { castShadow: true });
  addBox(0.06, 0.06, 0.72, accentYellowMat, -1.62, 2.9, 46.84);
  addBox(0.05, 0.05, 0.78, accentYellowMat, -1.62, 2.6, 46.78, { rx: 0.65 });
  addSignQuad(0.48, 0.52, tiles.metroJabarBusSign, -1.62, 2.62, 47.06, -Math.PI / 2);

  // Blue-umbrella BAJUL vendor + wooden folding tables + sidewalk scooters (Photos 3-4)
  addCyl(0.025, 0.028, 2.25, 6, darkIronSolidMat, -0.98, 1.125, 51.2);
  pushGeo(createUmbrellaCanopyGeometry(1.02, 0.42), tarpBlueMat, -0.98, 2.02, 51.2);
  // Compact BAJUL cart
  addBox(0.64, 0.76, 1.22, tarpBlueMat, -0.86, 0.62, 51.35, { castShadow: true });
  addBox(0.68, 0.05, 1.26, woodCartMat, -0.86, 1.02, 51.35);
  addSignQuad(1.06, 0.54, tiles.bajulCartSign, -1.195, 0.64, 51.35, -Math.PI / 2);
  pushGeo(new THREE.TorusGeometry(0.28, 0.026, 6, 14), darkIronSolidMat, -1.2, 0.3, 51.5, {
    ry: Math.PI * 0.5,
  });
  // Two wooden folding vendor tables
  for (const tzPos of [53.8, 56.6]) {
    addBox(0.56, 0.045, 1.15, whiteConcreteMat, -0.84, 0.74, tzPos);
    for (const lo of [-0.46, 0.46]) {
      addBox(0.48, 0.72, 0.04, darkIronSolidMat, -0.84, 0.36, tzPos + lo);
    }
  }
  // Static scooters parked neatly on sidewalk (clear of curb lx = -2.2)
  addStaticScooter(-1.12, 43.8, 0.35, [0.16, 0.17, 0.2]);
  addStaticScooter(-1.08, 59.4, -0.28, [0.68, 0.14, 0.14]);

  // Cluster of 4 inner white peaked `sarnafil` event tents behind Mid-North fence (Photo 5 left)
  addSarnafilTent(4.5, 54.4, 4.3, 2.4, 2.65, true);
  addSarnafilTent(4.5, 59.4, 4.3, 2.4, 2.65, true);
  addSarnafilTent(4.5, 64.4, 4.3, 2.4, 2.65, true);
  addSarnafilTent(9.8, 57.6, 4.2, 2.4, 2.55, false);

  // =========================================================================
  // 7. ZONE 3: GRAND CENTRAL OPEN MONJU VISTA & BANDUNG PKL CARTS (lz = 64.0 .. 99.0)
  // =========================================================================
  addWroughtIronStretch(64.0, 99.0, 2.9);

  // Deeper South-plaza cluster of white `sarnafil` tents (Photos 5-8 background)
  addSarnafilTent(17.5, 84.5, 4.1, 2.35, 2.5, false);
  addSarnafilTent(17.5, 89.8, 4.1, 2.35, 2.5, false);
  addSarnafilTent(17.5, 95.1, 4.1, 2.35, 2.5, false);

  // PKL Cart 1: LONTONG KARI gerobak + blue water bucket + 6 green plastic stools (Photo 5)
  addPklGerobak(-1.02, 73.5, 1.64, tiles.lontongKariGlass, tiles.lontongKariSide, true);
  // Blue water bucket beside cart
  addCyl(0.16, 0.13, 0.32, 10, tarpBlueMat, -1.48, 0.16, 72.32);
  // 6 green plastic bakso stools clustered on both sides
  const lontongStools: ReadonlyArray<readonly [number, number]> = [
    [-0.56, 71.75],
    [-0.96, 71.85],
    [-1.36, 71.62],
    [-0.54, 74.75],
    [-0.94, 74.92],
    [-1.34, 74.68],
  ];
  for (const [sx, sz] of lontongStools) addGreenStool(sx, sz);

  // PKL Cart 2: Red-umbrella drink/snack stall + wooden blue-roof food cart (Photo 5 right)
  addCyl(0.025, 0.028, 2.2, 6, darkIronSolidMat, -1.04, 1.1, 80.5);
  pushGeo(createUmbrellaCanopyGeometry(0.98, 0.4), accentOrangeRedMat, -1.04, 1.98, 80.5);
  addBox(0.54, 0.62, 0.92, woodCartMat, -0.92, 0.31, 80.5);
  addGreenStool(-1.45, 79.8);
  addGreenStool(-1.45, 80.9);
  addPklGerobak(-1.02, 82.6, 1.44, undefined, undefined, true);

  // PKL Cart 3: KUPAT TAHU PETIS SINGAPARNA gerobak + green stools + red scooter (Photo 6)
  addPklGerobak(-1.02, 90.5, 1.72, tiles.kupatTahuGlass, tiles.kupatTahuSide, true);
  addGreenStool(-0.62, 89.25);
  addGreenStool(-1.12, 89.18);
  addGreenStool(-0.62, 91.85);
  addGreenStool(-1.12, 91.95);
  addStaticScooter(-1.05, 93.3, 0.42, [0.74, 0.12, 0.12]);

  // =========================================================================
  // 8. ZONE 4: SEGELAS CERITA BOOTH, WHITE BALUSTRADE & OPEN MAIN GATE (lz = 98.0 .. 112.0)
  // =========================================================================
  // SEGELAS CERITA green-and-white striped umbrella booth + pastry cabinet + standee (Photo 8)
  addCyl(0.026, 0.03, 2.35, 6, darkIronSolidMat, -1.02, 1.175, 98.45);
  pushGeo(
    createUmbrellaCanopyGeometry(1.02, 0.44, (idx) => idx % 2 === 0),
    accentGreenMat,
    -1.02,
    2.04,
    98.45
  );
  pushGeo(
    createUmbrellaCanopyGeometry(1.02, 0.44, (idx) => idx % 2 === 1),
    tarpWhiteMat,
    -1.02,
    2.04,
    98.45
  );
  // Booth base cabinet wrapped in SEGELAS CERITA branding
  addBox(0.64, 0.88, 1.24, accentGreenMat, -0.98, 0.44, 98.55, { castShadow: true });
  addSignQuad(1.2, 0.82, tiles.segelasCeritaCart, -1.315, 0.44, 98.55, -Math.PI / 2);
  // Glass pastry showcase cabinet on top of counter
  addBox(0.46, 0.44, 1.12, glassShowcaseMat, -0.98, 1.1, 98.55);
  addSignQuad(1.04, 0.38, tiles.segelasCeritaPastry, -1.16, 1.1, 98.55, -Math.PI / 2);
  // Standing graphic sign board beside booth
  addBox(0.05, 1.12, 0.68, whiteConcreteMat, -1.14, 0.56, 97.35);
  addSignQuad(0.64, 1.06, tiles.segelasCeritaStandee, -1.175, 0.56, 97.35, -Math.PI / 2);

  // White Slotted Concrete Balustrade (lz = 99.5 .. 104.48, Photo 8)
  addWhitePier(0.0, 99.5, 0.52, 1.72, 0.24, true);
  addWhiteSlottedBalustrade(99.74, 101.72, 0.0, 0);
  addWhitePier(0.0, 101.88, 0.46, 1.66, 0.22, true);
  addWhiteSlottedBalustrade(102.08, 103.94, 0.0, 0);
  // North Main Gate Pier at lz = 104.20 (ends at 104.48 < 104.50 so main gate is 100% clear)
  addWhitePier(0.0, 104.2, 0.56, 2.05, 0.3, true);

  // 4 neat parked static scooters along white balustrade (Photo 8, strictly inside sidewalk)
  addStaticScooter(-1.05, 100.15, 0.72, [0.14, 0.15, 0.18]);
  addStaticScooter(-1.08, 100.92, 0.64, [0.85, 0.86, 0.88]);
  addStaticScooter(-1.06, 102.28, 0.58, [0.22, 0.28, 0.38]);
  addStaticScooter(-1.08, 102.98, 0.68, [0.58, 0.14, 0.16]);

  // Twin orange plastic barriers topped with wooden plank table (Photos 8-9)
  addPlasticBarrier(-1.26, 103.75, Math.PI * 0.5, 0.76);
  addPlasticBarrier(-0.82, 103.75, Math.PI * 0.5, 0.76);
  addBox(0.92, 0.05, 0.86, woodCartMat, -1.04, 0.825, 103.75);

  // Wide OPEN Main Vehicle Entrance Gate (lz = 104.5 .. 111.5) — Photo 9!
  // Both scroll-top wrought-iron double leaves swung OPEN ~90 deg inward (+X into Monju),
  // leaving the entire 7.0m (lz = 104.5 .. 111.5) driveway 100% open and passable!
  const openLeafLen = 3.25;
  const openLeafH = 1.92;
  // North open leaf (hinged near lz = 104.20, extending inward along +X at lz = 104.34 < 104.5)
  addPlane(openLeafLen, openLeafH, scrollGateMat, openLeafLen * 0.5 + 0.28, openLeafH * 0.5 + 0.08, 104.34, {
    ry: 0,
    castShadow: false,
  });
  addBox(openLeafLen, 0.06, 0.06, darkIronSolidMat, openLeafLen * 0.5 + 0.28, 0.11, 104.34);
  // South open leaf (hinged near lz = 111.80, extending inward along +X at lz = 111.66 > 111.5)
  addPlane(openLeafLen, openLeafH, scrollGateMat, openLeafLen * 0.5 + 0.28, openLeafH * 0.5 + 0.08, 111.66, {
    ry: 0,
    castShadow: false,
  });
  addBox(openLeafLen, 0.06, 0.06, darkIronSolidMat, openLeafLen * 0.5 + 0.28, 0.11, 111.66);

  // Inner driveway bollard lights (Photos 8-9)
  for (const bx of [4.8, 10.2, 15.6]) {
    addBox(0.24, 1.55, 0.24, darkIronSolidMat, bx, 0.775, 103.2);
    addBox(0.14, 0.95, 0.26, whiteConcreteMat, bx, 0.95, 103.2);
  }

  // =========================================================================
  // 9. ZONE 5: TWIN LARGE SARNAFIL TENTS & CLOSED SCROLL GATE (lz = 111.52 .. 123.5)
  // =========================================================================
  // Flanking large white pyramid-capped gate piers (111.80 starts at 111.52 > 111.50!)
  addWhitePier(0.0, 111.8, 0.56, 2.05, 0.3, true);
  addWhitePier(0.0, 123.45, 0.58, 2.05, 0.3, true);

  // Closed black wrought-iron scroll-top double gate leaves meeting at lz = 117.62 (Photos 9 & 10)
  const closedLeafLen = 5.5;
  const closedLeafH = 2.18;
  // North leaf (center tall scroll meets at lz = 117.58)
  addPlane(closedLeafLen, closedLeafH, scrollGateMat, 0.0, closedLeafH * 0.5 + 0.06, 114.84, {
    ry: -Math.PI / 2,
    castShadow: false,
  });
  // South leaf (mirrored so tall center scroll meets symmetrically at lz = 117.66)
  addPlane(closedLeafLen, closedLeafH, scrollGateMat, 0.0, closedLeafH * 0.5 + 0.06, 120.42, {
    ry: Math.PI / 2,
    castShadow: false,
  });
  // Center meeting stiles & bottom gate rail
  addBox(0.08, 2.32, 0.08, darkIronSolidMat, 0.0, 1.22, 117.57);
  addBox(0.08, 2.32, 0.08, darkIronSolidMat, 0.0, 1.22, 117.69);
  addBox(0.06, 0.06, 11.2, darkIronSolidMat, 0.0, 0.1, 117.63);

  // Twin large dramatic white peaked `sarnafil` pavilions right behind closed gate (Photos 9 & 10)
  addSarnafilTent(4.2, 114.7, 5.4, 2.75, 3.95, false);
  addSarnafilTent(4.2, 120.3, 5.4, 2.75, 4.15, false);

  // Row of 5 smaller white `sarnafil` event tents visible deeper along Monju's South concourse (Photos 8 & 10)
  for (let i = 0; i < 5; i += 1) {
    addSarnafilTent(18.8, 103.5 + i * 5.0, 3.9, 2.3, 2.45, false);
  }

  // =========================================================================
  // 10. ZONE 6: WHITE MID-CENTURY GUARDHOUSE (POS JAGA) & BILLBOARD TRUSS (lz = 123.5 .. 131.0)
  // =========================================================================
  // White slotted concrete balustrade (lz = 123.5 .. 127.2) + solid white wall (127.2 .. 131.0) — Photos 10-11
  addWhiteSlottedBalustrade(123.75, 127.0, 0.0, 0);
  addWhitePier(0.0, 127.2, 0.46, 1.66, 0.22, true);
  // Solid plastered white perimeter wall in front of guardhouse
  addBox(0.24, 1.52, 3.26, whiteConcreteMat, 0.0, 0.76, 128.9, { castShadow: true });
  addBox(0.3, 0.12, 3.3, whiteConcreteMat, 0.0, 1.56, 128.9, { castShadow: true });
  // North corner pier of pedestrian gate at lz = 130.72 (ends at 130.98 < 131.00!)
  addWhitePier(0.0, 130.72, 0.52, 1.85, 0.26, true);

  // White Mid-Century Guardhouse / Pos Jaga (lz = 125.0 .. 130.4, lx = 2.0 .. 5.8) — Photos 10 & 11
  const ghX = 3.9;
  const ghZ = 127.7;
  // Base plinth
  addBox(4.0, 0.24, 5.6, pavingGreyMat, ghX, 0.12, ghZ, { castShadow: true });
  // Enclosed main guardroom body (South portion lz = 126.4 .. 130.2)
  addBox(3.6, 2.45, 3.8, whiteConcreteMat, ghX, 1.46, 128.3, { castShadow: true });
  // Open covered North porch pillars (lz = 125.2 .. 126.4)
  addBox(0.32, 2.45, 0.32, whiteConcreteMat, ghX - 1.55, 1.46, 125.35, { castShadow: true });
  addBox(0.32, 2.45, 0.32, whiteConcreteMat, ghX + 1.55, 1.46, 125.35, { castShadow: true });
  addBox(0.32, 2.45, 0.32, whiteConcreteMat, ghX - 0.1, 1.46, 125.35, { castShadow: true });
  // 3 small recessed square windows on West facade (Photos 10 & 11)
  for (const wz of [127.15, 128.15, 129.15]) {
    addBox(0.08, 0.56, 0.56, darkIronSolidMat, ghX - 1.81, 1.85, wz);
    addBox(0.04, 0.44, 0.44, glassShowcaseMat, ghX - 1.84, 1.85, wz);
  }
  // Overhanging lower flat concrete canopy slab
  addBox(5.1, 0.18, 6.9, whiteConcreteMat, ghX, 2.74, ghZ, { castShadow: true });
  // Upper recessed decorative square breeze-block vent attic (roster)
  addBox(3.75, 0.54, 5.3, pavingGreyMat, ghX, 3.1, ghZ, { castShadow: true });
  addSignQuad(5.15, 0.48, tiles.guardhouseVent, ghX - 1.89, 3.1, ghZ, -Math.PI / 2);
  addSignQuad(3.65, 0.48, tiles.guardhouseVent, ghX, 3.1, ghZ - 2.66, Math.PI);
  addSignQuad(3.65, 0.48, tiles.guardhouseVent, ghX, 3.1, ghZ + 2.66, 0);
  // Crowning cantilevered flat modernist roof slab + stepped parapet
  addBox(4.8, 0.22, 6.5, whiteConcreteMat, ghX, 3.48, ghZ, { castShadow: true });
  addBox(3.8, 0.16, 5.4, pavingGreyMat, ghX, 3.67, ghZ, { castShadow: false });

  // Towering Black Steel-Truss Billboard Frame with 4 Gooseneck Spotlight Arms (Photos 9, 10 & 11)
  const bbX = 7.4;
  const bbZ = 125.2;
  const bbLen = 8.4;
  const bbBotY = 4.2;
  const bbH = 4.6;
  const bbTopY = bbBotY + bbH;
  // Twin vertical main support columns + rear truss uprights
  for (const cz of [bbZ - 3.1, bbZ + 3.1]) {
    addBox(0.24, bbTopY, 0.24, darkIronSolidMat, bbX + 0.28, bbTopY * 0.5, cz, { castShadow: true });
    addBox(0.18, bbTopY, 0.18, darkIronSolidMat, bbX + 1.22, bbTopY * 0.5, cz, { castShadow: true });
    // Horizontal & diagonal truss cross-braces
    for (let y = 1.4; y <= bbTopY - 0.5; y += 1.4) {
      addBox(0.94, 0.08, 0.08, darkIronSolidMat, bbX + 0.75, y, cz);
      addBox(1.45, 0.06, 0.06, darkIronSolidMat, bbX + 0.75, y - 0.7, cz, { rz: 0.92 });
    }
  }
  // Horizontal longitudinal steel truss chords spanning billboard width
  for (const ty of [bbBotY, bbBotY + 1.5, bbBotY + 3.0, bbTopY]) {
    addBox(0.1, 0.1, bbLen, darkIronSolidMat, bbX + 0.26, ty, bbZ);
    addBox(0.08, 0.08, bbLen, darkIronSolidMat, bbX + 1.22, ty, bbZ);
  }
  // Solid billboard frame panel + industrial gridded dark face
  addBox(0.26, bbH, bbLen, darkIronSolidMat, bbX, bbBotY + bbH * 0.5, bbZ, { castShadow: true });
  addSignQuad(bbLen - 0.12, bbH - 0.12, tiles.billboardFace, bbX - 0.14, bbBotY + bbH * 0.5, bbZ, -Math.PI / 2);
  addSignQuad(bbLen - 0.12, bbH - 0.12, tiles.billboardFace, bbX + 0.14, bbBotY + bbH * 0.5, bbZ, Math.PI / 2);

  // 4 Gooseneck Spotlight Arms projecting West from the billboard top (Photos 9, 10, 11)
  for (let i = 0; i < 4; i += 1) {
    const sz = bbZ - 3.15 + i * 2.1;
    // Vertical riser
    addBox(0.06, 0.55, 0.06, darkIronSolidMat, bbX, bbTopY + 0.25, sz);
    // Projecting arm angled slightly upward
    addBox(1.48, 0.055, 0.055, darkIronSolidMat, bbX - 0.72, bbTopY + 0.52, sz, { rz: -0.08 });
    // Floodlight hood & downward stem
    addBox(0.26, 0.14, 0.34, darkIronSolidMat, bbX - 1.44, bbTopY + 0.44, sz, { rz: 0.35 });
  }

  // Tall arched streetlight pole beside the guardhouse corner (Photos 10-11)
  addCyl(0.06, 0.1, 7.6, 8, darkIronSolidMat, 0.65, 3.8, 130.8, { castShadow: false });
  addBox(1.5, 0.07, 0.07, darkIronSolidMat, -0.05, 7.72, 130.8, { rz: -0.22 });
  addBox(0.45, 0.1, 0.22, whiteConcreteMat, -0.78, 7.56, 130.8);

  // =========================================================================
  // 11. ZONE 7: OPEN PEDESTRIAN GATE, BANYAN TREE & BLUE LE MINERALE WARUNG (lz = 131.0 .. 140.5)
  // =========================================================================
  // Narrow OPEN Pedestrian/Motorcycle Gate (lz = 131.0 .. 135.0) — 100% OPEN & PASSABLE!
  // South gate pier at lz = 135.28 (starts at 135.02 > 135.00!)
  addWhitePier(0.0, 135.28, 0.52, 1.85, 0.26, true);
  // Single iron side gate leaf swung OPEN inward (+X) at lz = 130.88 (< 131.00, clear of opening!)
  addPlane(1.25, 1.65, scrollGateMat, 0.88, 0.9, 130.88, { ry: 0 });
  addBox(1.25, 0.05, 0.05, darkIronSolidMat, 0.88, 0.1, 130.88);

  // Short white slotted return balustrade wall along South side of driveway (Photo 11 center)
  addWhiteSlottedBalustrade(135.28, 143.68, 0.25, Math.PI * 0.5);
  addWhitePier(8.8, 135.28, 0.46, 1.72, 0.22, true);

  // Orange water-filled road barriers channeling South edge of driveway (strictly > 135.0!)
  addPlasticBarrier(1.4, 135.62, 0.06, 0.96);
  addPlasticBarrier(4.8, 136.05, 0.18, 0.96);
  addPlasticBarrier(3.6, 137.25, 0.04, 0.98);

  // Towering Shaded Banyan Tree (`Pohon Beringin`) & Shaded Motorbike Parking Lot (Photo 11)
  const banyanX = 11.4;
  const banyanZ = 136.6;
  // Thick gnarled main trunk + aerial prop roots
  addCyl(0.75, 1.15, 5.4, 9, barkMat, banyanX, 2.7, banyanZ, { castShadow: true });
  for (let r = 0; r < 5; r += 1) {
    const a = (r / 5) * Math.PI * 2 + 0.3;
    addCyl(
      0.08,
      0.14,
      4.8,
      6,
      barkMat,
      banyanX + Math.cos(a) * 1.45,
      2.4,
      banyanZ + Math.sin(a) * 1.45,
      { rx: Math.sin(a) * 0.14, rz: -Math.cos(a) * 0.14, castShadow: false }
    );
  }
  // Massive sweeping multi-tiered dark-green banyan canopy
  const banyanLobes: ReadonlyArray<readonly [number, number, number, number]> = [
    [0, 7.6, 0, 5.2],
    [-3.1, 6.4, -1.6, 3.8],
    [2.8, 6.8, -1.8, 3.9],
    [-2.4, 6.1, 2.6, 3.6],
    [3.0, 6.2, 2.2, 3.7],
    [0.2, 9.2, 0.4, 3.6],
  ];
  for (const [ox, oy, oz, rad] of banyanLobes) {
    pushGeo(
      createBranchSpray(2 * rad),
      treeFoliage(foliageDarkMat),
      banyanX + ox,
      oy,
      banyanZ + oz,
      { sx: 1.25, sy: 0.72, sz: 1.25, castShadow: true }
    );
  }

  // Static parked motorbikes tucked inside shaded banyan lot (Photo 11)
  const lotBikes: ReadonlyArray<readonly [number, number, number, readonly [number, number, number]]> = [
    [6.6, 136.8, -0.45, [0.16, 0.17, 0.2]],
    [7.5, 137.4, -0.35, [0.68, 0.15, 0.15]],
    [8.4, 138.0, -0.5, [0.82, 0.84, 0.86]],
    [6.8, 138.8, -0.25, [0.22, 0.36, 0.56]],
    [8.2, 139.4, -0.4, [0.18, 0.2, 0.22]],
  ];
  for (const [bx, bz, byaw, brgb] of lotBikes) addStaticScooter(bx, bz, byaw, brgb);

  // Light-Blue Peaked `Le Minerale` Sachet Warung Canopy Tent (lz = 135.5 .. 140.0, Photo 11 right)
  const lmX = 2.6;
  const lmZ = 138.0;
  const lmSize = 3.5;
  const lmWallH = 2.28;
  const lmPeakH = 1.55;
  const lmHalf = lmSize * 0.5;
  // 4 corner tent legs
  for (const sx of [-lmHalf + 0.08, lmHalf - 0.08]) {
    for (const sz of [-lmHalf + 0.08, lmHalf - 0.08]) {
      addCyl(0.03, 0.032, lmWallH, 6, darkIronSolidMat, lmX + sx, lmWallH * 0.5, lmZ + sz);
    }
  }
  // Light-blue concave pyramid roof
  pushGeo(
    createSarnafilRoofGeometry(lmSize + 0.16, lmSize + 0.16, lmPeakH, 5),
    tarpLightBlueMat,
    lmX,
    lmWallH,
    lmZ,
    { castShadow: true }
  );
  // Light-blue hanging fascia valance skirts on all 4 sides
  addPlane(lmSize + 0.14, 0.38, tarpLightBlueMat, lmX + lmHalf + 0.06, lmWallH - 0.18, lmZ, {
    ry: Math.PI / 2,
  });
  addPlane(lmSize + 0.14, 0.38, tarpLightBlueMat, lmX, lmWallH - 0.18, lmZ - lmHalf - 0.06, {
    ry: Math.PI,
  });
  addPlane(lmSize + 0.14, 0.38, tarpLightBlueMat, lmX, lmWallH - 0.18, lmZ + lmHalf + 0.06, {
    ry: 0,
  });
  // Front `Le Minerale` branded fascia valance & pyramid slope logo facing Jl. Dipati Ukur (-X)
  addSignQuad(lmSize + 0.12, 0.4, tiles.leMineraleValance, lmX - lmHalf - 0.07, lmWallH - 0.18, lmZ, -Math.PI / 2);
  addSignQuad(1.35, 0.82, tiles.leMineralePeakLogo, lmX - 1.14, lmWallH + 0.44, lmZ, -Math.PI / 2, -0.9);

  // Classic Bandung Wooden Warung Cart hung with colorful coffee sachets under the blue tent
  addPklGerobak(lmX + 0.12, lmZ, 1.76, undefined, undefined, false);
  // Vibrant hanging rows of coffee/drink sachets across the front opening of the warung cart
  addSignQuad(1.62, 0.76, tiles.warungSachets, lmX - 0.28, 1.48, lmZ, -Math.PI / 2);
  // Blue water gallon jugs & wooden snack shelf beside cart (Photo 11 bottom right)
  addCyl(0.14, 0.14, 0.42, 10, tarpLightBlueMat, lmX - 0.48, 0.21, lmZ - 1.12);
  addCyl(0.14, 0.14, 0.42, 10, tarpLightBlueMat, lmX - 0.48, 0.21, lmZ + 1.18);
  addBox(0.54, 0.68, 0.52, woodCartMat, lmX - 0.32, 0.34, lmZ + 1.32);
  // Low wooden customer bench under tent
  addBox(0.36, 0.05, 1.32, woodCartMat, lmX - 1.05, 0.44, lmZ - 0.1);
  addBox(0.32, 0.42, 0.06, woodCartMat, lmX - 1.05, 0.21, lmZ - 0.62);
  addBox(0.32, 0.42, 0.06, woodCartMat, lmX - 1.05, 0.21, lmZ + 0.42);

  // =========================================================================
  // 12. FLUSH MERGED BUCKETS INTO SINGLE-MATERIAL STATIC MESHES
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
    mesh.name = `MonjuOuterPerimeterBatch_${batchIdx++}`;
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
