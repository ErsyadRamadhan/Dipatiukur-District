import * as THREE from 'three';
import { fitSimpangDagoFrontage } from './simpangDagoFrontage';
import { BANDUNG_NODES } from './BandungRoadNetwork';
import {
  createBotanicalFoliageMaterial,
  createBotanicalLeafClusterTexture,
  createCrossedBotanicalCardGeometry,
  createLinearBumpTexture,
  createReflectiveWindowTexture,
} from './CourtyardVisualAssets';
import type {
  NorthToBetuahBikeSlot,
  NorthToBetuahCarSlot,
  NorthToBetuahCullZone,
} from './DipatiUkurNorthToBetuahBuilder';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface AlmazDayTransRowOptions {
  groundY: number;
  renderer?: THREE.WebGLRenderer;
}

export interface AlmazDayTransRowResult {
  group: THREE.Group;
  carSlots: NorthToBetuahCarSlot[];
  bikeSlots: NorthToBetuahBikeSlot[];
  cullZones: NorthToBetuahCullZone[];
  dispose: () => void;
  signAtlasOverflow: boolean;
}

// ============================================================================
// EXACT ROAD CURVE ANCHORS FROM BandungRoadNetwork.ts (dipati-ukur-north)
// Road width = 12.8m (half = 6.4m), sidewalkWidth = 2.2m -> inner back edge lat = +8.6m
// ============================================================================
const { DU_KAMPUS_N, DU_CURVE_N1, DU_CURVE_N2 } = BANDUNG_NODES;
const INNER_SIDEWALK_LAT = 8.6;

interface SegmentFrame {
  originX: number;
  originZ: number;
  rotY: number;
  length: number;
}

function computeInnerSegmentFrame(
  a: { x: number; z: number },
  b: { x: number; z: number },
  latOffset: number
): SegmentFrame {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  const tx = dx / length;
  const tz = dz / length;
  // Inner-curve East normal: N_inner = (+tz, -tx)
  const nx = tz;
  const nz = -tx;
  // In Three.js right-handed Y-up, rotY = atan2(tx, tz) maps:
  //   local +Z (0, 0, 1) -> (tx, 0, tz) (forward along road A -> B)
  //   local +X (1, 0, 0) -> (tz, 0, -tx) = (nx, 0, nz) (into inner-curve lot)
  //   local -X (-1, 0, 0) -> faces out toward the road
  return {
    originX: a.x + nx * latOffset,
    originZ: a.z + nz * latOffset,
    rotY: Math.atan2(tx, tz),
    length,
  };
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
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
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return null;
  return { canvas, ctx };
}

/**
 * Watertight 6-vertex colonial hipped roof (limasan) with metric tile UVs.
 */
function createHippedRoofGeometry(
  widthX: number,
  depthZ: number,
  heightY: number,
  ridgeLenZ: number,
  uvScale = 0.44
): THREE.BufferGeometry {
  const hx = widthX * 0.5;
  const hz = depthZ * 0.5;
  const rz = Math.max(0.05, Math.min(hz - 0.15, ridgeLenZ * 0.5));

  const bl: [number, number, number] = [-hx, 0, -hz];
  const br: [number, number, number] = [hx, 0, -hz];
  const fr: [number, number, number] = [hx, 0, hz];
  const fl: [number, number, number] = [-hx, 0, hz];
  const rn: [number, number, number] = [0, heightY, -rz];
  const rs: [number, number, number] = [0, heightY, rz];

  const positions: number[] = [];
  const uvs: number[] = [];
  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number]
  ) => {
    positions.push(...a, ...b, ...c);
    uvs.push(...ua, ...ub, ...uc);
  };

  const slopeX = Math.hypot(hx, heightY);
  const slopeZ = Math.hypot(hz - rz, heightY);

  // Road-facing slope (-X)
  pushTri(fl, bl, rn, [0, 0], [depthZ * uvScale, 0], [(hz + rz) * uvScale, slopeX * uvScale]);
  pushTri(fl, rn, rs, [0, 0], [(hz + rz) * uvScale, slopeX * uvScale], [(hz - rz) * uvScale, slopeX * uvScale]);
  // Back slope (+X)
  pushTri(br, fr, rs, [0, 0], [depthZ * uvScale, 0], [(hz + rz) * uvScale, slopeX * uvScale]);
  pushTri(br, rs, rn, [0, 0], [(hz + rz) * uvScale, slopeX * uvScale], [(hz - rz) * uvScale, slopeX * uvScale]);
  // Left hip (-Z)
  pushTri(bl, br, rn, [0, 0], [widthX * uvScale, 0], [hx * uvScale, slopeZ * uvScale]);
  // Right hip (+Z)
  pushTri(fr, fl, rs, [0, 0], [widthX * uvScale, 0], [hx * uvScale, slopeZ * uvScale]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a clean extruded pointed-arch Islamic gable slab (Almaz Fried Chicken signature facade)
 * oriented with its textured front face pointing toward -X (road-facing) and span along Z.
 */
function createPointedArchGableGeometry(
  spanZ: number,
  baseH: number,
  archRiseH: number,
  thicknessX: number
): THREE.BufferGeometry {
  const halfZ = spanZ * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-halfZ, 0);
  shape.lineTo(halfZ, 0);
  shape.lineTo(halfZ, baseH);
  shape.quadraticCurveTo(halfZ * 0.45, baseH + archRiseH * 0.82, 0, baseH + archRiseH);
  shape.quadraticCurveTo(-halfZ * 0.45, baseH + archRiseH * 0.82, -halfZ, baseH);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: thicknessX,
    bevelEnabled: false,
    curveSegments: 10,
  });
  // Extrude builds in XY with thickness along +Z; rotate -PI/2 around Y so front faces -X and width runs along Z
  extrude.rotateY(-Math.PI / 2);
  // Center thickness X around 0 and normalize UVs to metric repeat on the Islamic lattice
  extrude.translate(thicknessX * 0.5, 0, 0);
  const pos = extrude.attributes.position as THREE.BufferAttribute;
  const uv = extrude.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const pz = pos.getZ(i);
    const py = pos.getY(i);
    uv.setXY(i, (pz + halfZ) * 0.85, py * 0.85);
  }
  uv.needsUpdate = true;
  extrude.computeVertexNormals();
  return extrude;
}

/**
 * 1:1 Photorealistic East Inner-Curve Strip from Kampus Dago South Side Villa toward Simpang Dago
 * along `dipati-ukur-north` (`DU_KAMPUS_N -> DU_CURVE_N1 -> DU_CURVE_N2`):
 *   1. Classic Bandung Colonial House w/ Vertical-Striped Fence, Wrought Iron & Tall Cypress Trees (Photo 1)
 *   2. Almaz Fried Chicken Dipatiukur w/ Yellow-Striped Conblock Forecourt, Islamic Arch Gable & Pylon (Photos 2-4)
 *   3. DayTrans Shuttle Pool w/ Bright-Red Corrugated Facade & 3 Custom Red Toyota HiAce Vans (Photos 4-6)
 *   4. Warung Kopi Abah & Gerobak Siomay/Batagor w/ Green 3kg LPG Canister & Leaning Guitar (Photo 7)
 */
export function buildAlmazDayTransRow(options: AlmazDayTransRowOptions): AlmazDayTransRowResult {
  const GROUND_Y = options.groundY;
  const maxAniso = options.renderer
    ? Math.min(8, options.renderer.capabilities.getMaxAnisotropy())
    : 4;

  const group = new THREE.Group();
  group.name = 'AlmazDayTransEastRow';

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
  const trackTex = <T extends THREE.Texture | null>(t: T): T => {
    if (t) {
      t.anisotropy = maxAniso;
      textures.push(t);
    }
    return t;
  };

  const makeProceduralTex = (
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, cw: number, ch: number) => void,
    repeatX = 1,
    repeatY = 1,
    repeat = true
  ): THREE.CanvasTexture | null => {
    const res = makeCanvas(w, h);
    if (!res) return null;
    draw(res.ctx, w, h);
    const tex = new THREE.CanvasTexture(res.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (repeat) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    tex.needsUpdate = true;
    return trackTex(tex);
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
    name?: string
  ): THREE.Mesh => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    if (name) m.name = name;
    parent.add(m);
    return m;
  };

  const addCyl = (
    parent: THREE.Object3D,
    rTop: number,
    rBot: number,
    h: number,
    seg: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = false
  ): THREE.Mesh => {
    const m = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rTop, rBot, h, seg)), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // =========================================================================
  // 1. PROCEDURAL TEXTURES & SHARED MATERIALS (19 custom + 2 signAtlas = 21 <= 22!)
  // =========================================================================

  // 512x512 Vertical-striped cream/grey Bandung colonial concrete fence wall (Photo 1)
  const stripedWallTex = makeProceduralTex(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(1041);
      ctx.fillStyle = '#ddd7ca';
      ctx.fillRect(0, 0, w, h);
      const stripes = 12;
      const sw = w / stripes;
      for (let i = 0; i < stripes; i += 1) {
        const sx = i * sw;
        // Raised cream pilaster band
        const grad = ctx.createLinearGradient(sx, 0, sx + sw, 0);
        grad.addColorStop(0.0, '#c8c3b6');
        grad.addColorStop(0.14, '#ebe6da');
        grad.addColorStop(0.68, '#dfd9cb');
        grad.addColorStop(0.84, '#9e9b91');
        grad.addColorStop(1.0, '#b5b1a5');
        ctx.fillStyle = grad;
        ctx.fillRect(sx, 0, sw, h);
        // Deep vertical groove recess
        ctx.fillStyle = 'rgba(54, 52, 46, 0.34)';
        ctx.fillRect(sx + sw * 0.78, 0, sw * 0.14, h);
      }
      // Subtle Bandung tropical rain streaks & lower damp weathering
      const damp = ctx.createLinearGradient(0, h * 0.65, 0, h);
      damp.addColorStop(0, 'rgba(62, 64, 54, 0)');
      damp.addColorStop(1, 'rgba(56, 58, 48, 0.38)');
      ctx.fillStyle = damp;
      ctx.fillRect(0, h * 0.65, w, h * 0.35);
      for (let i = 0; i < 65; i += 1) {
        ctx.fillStyle = 'rgba(72, 68, 56, 0.12)';
        ctx.fillRect(rng() * w, rng() * h * 0.5, 4 + rng() * 10, 40 + rng() * 110);
      }
    },
    3,
    1,
    true
  );
  const stripedWallBump = trackTex(createLinearBumpTexture(stripedWallTex, 3, 1, false));

  // 512x512 Black wrought-iron vertical picket fence & gate (alphaTest: 0.45, Photo 1)
  const blackIronFenceTex = makeProceduralTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#14171c';
      // Horizontal rails (top, mid-upper collar, bottom)
      ctx.fillRect(0, 26, w, 16);
      ctx.fillRect(0, 92, w, 12);
      ctx.fillRect(0, h - 28, w, 18);
      // Outer frame posts
      ctx.fillRect(0, 22, 16, h - 32);
      ctx.fillRect(w - 16, 22, 16, h - 32);
      // 14 vertical spear pickets with decorative spear finials
      const pickets = 14;
      const step = w / pickets;
      for (let i = 0; i < pickets; i += 1) {
        const px = Math.round((i + 0.5) * step);
        ctx.fillStyle = '#181c22';
        ctx.fillRect(px - 5, 16, 10, h - 26);
        // Subtle metallic specular edge highlight
        ctx.fillStyle = '#333b46';
        ctx.fillRect(px - 2, 22, 3, h - 38);
        // Spearhead tip above top rail
        ctx.fillStyle = '#14171c';
        ctx.beginPath();
        ctx.moveTo(px, 2);
        ctx.lineTo(px + 9, 20);
        ctx.lineTo(px - 9, 20);
        ctx.closePath();
        ctx.fill();
      }
    },
    2,
    1,
    true
  );

  // 512x512 Weathered brown Javanese clay roof tiles (genteng, Photos 1 & 2)
  const terracottaTex = makeProceduralTex(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(7339);
      ctx.fillStyle = '#5e3b2b';
      ctx.fillRect(0, 0, w, h);
      const cols = 12;
      const rows = 14;
      const tw = w / cols;
      const th = h / rows;
      for (let r = 0; r < rows; r += 1) {
        const y = r * th;
        for (let c = 0; c < cols; c += 1) {
          const x = c * tw;
          const v = (rng() - 0.5) * 24;
          const R = Math.max(58, Math.min(138, Math.round(104 + v)));
          const G = Math.max(36, Math.min(92, Math.round(66 + v * 0.65)));
          const B = Math.max(26, Math.min(70, Math.round(48 + v * 0.5)));
          ctx.fillStyle = `rgb(${R},${G},${B})`;
          ctx.fillRect(x, y, tw, th);
          ctx.fillStyle = 'rgba(255, 222, 194, 0.1)';
          ctx.fillRect(x + tw * 0.2, y + 2, tw * 0.28, th - 4);
          ctx.fillStyle = 'rgba(20, 12, 8, 0.36)';
          ctx.fillRect(x + tw - 4, y, 4, th);
        }
        ctx.fillStyle = 'rgba(18, 10, 6, 0.48)';
        ctx.fillRect(0, y + th - 5, w, 5);
      }
      for (let s = 0; s < 28; s += 1) {
        ctx.fillStyle = 'rgba(38, 42, 32, 0.22)';
        ctx.fillRect(rng() * w, rng() * h, 10 + rng() * 26, 30 + rng() * 64);
      }
    },
    1,
    1,
    true
  );
  const terracottaBump = trackTex(createLinearBumpTexture(terracottaTex, 1, 1, false));

  // 512x512 Light-grey interlocking conblock paving with crisp yellow parking bay lines (Photos 2 & 3!)
  const conblockTex = makeProceduralTex(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(2918);
      ctx.fillStyle = '#aeb0ac';
      ctx.fillRect(0, 0, w, h);
      // Herringbone / staggered rectangular interlocking concrete paving blocks
      const bw = 24;
      const bh = 14;
      for (let row = 0; row < h / bh + 1; row += 1) {
        const y = row * bh;
        const shift = (row % 2) * (bw * 0.5);
        for (let col = -1; col < w / bw + 2; col += 1) {
          const x = col * bw + shift;
          const tone = 166 + Math.floor((rng() - 0.5) * 26);
          ctx.fillStyle = `rgb(${tone},${tone - 1},${tone - 4})`;
          ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2);
          ctx.strokeStyle = 'rgba(72, 74, 68, 0.34)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, bw - 1, bh - 1);
        }
      }
      // Subtle tire wear & dust patches
      for (let i = 0; i < 42; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 92, 86, 0.1)' : 'rgba(218, 216, 206, 0.1)';
        ctx.beginPath();
        ctx.ellipse(rng() * w, rng() * h, 18 + rng() * 38, 12 + rng() * 28, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Iconic yellow painted parking bay lines (4 crisp bays across forecourt, Photo 2!)
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 8;
      // Front/back bay boundary lines & angled stalls
      const bayCount = 4;
      for (let b = 0; b <= bayCount; b += 1) {
        const by = 24 + (b / bayCount) * (h - 48);
        ctx.beginPath();
        ctx.moveTo(28, by);
        ctx.lineTo(w - 34, by - 22);
        ctx.stroke();
      }
      // End T-ticks along storefront edge
      ctx.beginPath();
      ctx.moveTo(w - 34, 10);
      ctx.lineTo(w - 34, h - 10);
      ctx.stroke();
    },
    1,
    1,
    false
  );
  const conblockBump = trackTex(createLinearBumpTexture(conblockTex, 1, 1, true));

  // 512x512 Orange-and-white Islamic 8-point geometric star latticework facade (Almaz gable, Photos 2 & 3!)
  const islamicLatticeTex = makeProceduralTex(
    512,
    512,
    (ctx, w, h) => {
      // Deep warm Almaz terracotta-orange recessed field
      ctx.fillStyle = '#dc531a';
      ctx.fillRect(0, 0, w, h);

      const cells = 6;
      const step = w / cells;
      ctx.strokeStyle = '#f6f3ec';
      ctx.lineWidth = 5.5;
      ctx.lineJoin = 'miter';

      const drawStar = (cx: number, cy: number, rOut: number, rIn: number) => {
        ctx.beginPath();
        for (let i = 0; i < 16; i += 1) {
          const ang = (i * Math.PI) / 8;
          const r = i % 2 === 0 ? rOut : rIn;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      };

      for (let r = -1; r <= cells; r += 1) {
        for (let c = -1; c <= cells; c += 1) {
          const cx = (c + 0.5) * step;
          const cy = (r + 0.5) * step;
          // Shadow under white filigree screen for crisp 3D depth
          ctx.save();
          ctx.translate(2, 2);
          ctx.strokeStyle = 'rgba(104, 30, 6, 0.45)';
          ctx.lineWidth = 6;
          drawStar(cx, cy, step * 0.46, step * 0.22);
          ctx.restore();

          ctx.strokeStyle = '#f6f3ec';
          ctx.lineWidth = 5;
          drawStar(cx, cy, step * 0.46, step * 0.22);
          // Connecting octagon diamonds between stars
          ctx.beginPath();
          ctx.moveTo(cx, cy - step * 0.5);
          ctx.lineTo(cx + step * 0.5, cy);
          ctx.lineTo(cx, cy + step * 0.5);
          ctx.lineTo(cx - step * 0.5, cy);
          ctx.closePath();
          ctx.stroke();
        }
      }
    },
    1,
    1,
    true
  );
  const islamicLatticeBump = trackTex(createLinearBumpTexture(islamicLatticeTex, 1, 1, false));

  // 512x512 Bright-red vertical corrugated steel sheet for DayTrans facade (Photos 5 & 6!)
  const redCorrugatedTex = makeProceduralTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#c81e24';
      ctx.fillRect(0, 0, w, h);
      const ribs = 48;
      const rw = w / ribs;
      for (let i = 0; i < ribs; i += 1) {
        const rx = i * rw;
        const g = ctx.createLinearGradient(rx, 0, rx + rw, 0);
        g.addColorStop(0.0, '#8f1318');
        g.addColorStop(0.28, '#dc2626');
        g.addColorStop(0.52, '#ef4444');
        g.addColorStop(0.76, '#b91c1c');
        g.addColorStop(1.0, '#7f1115');
        ctx.fillStyle = g;
        ctx.fillRect(rx, 0, rw, h);
      }
      // Subtle top eaves shadow
      const topShade = ctx.createLinearGradient(0, 0, 0, 48);
      topShade.addColorStop(0, 'rgba(30, 4, 6, 0.35)');
      topShade.addColorStop(1, 'rgba(30, 4, 6, 0)');
      ctx.fillStyle = topShade;
      ctx.fillRect(0, 0, w, 48);
    },
    2,
    1,
    true
  );
  const redCorrugatedBump = trackTex(createLinearBumpTexture(redCorrugatedTex, 2, 1, false));

  // 256x256 Weathered grey-brown corrugated asbestos roof (Warung Kopi Abah & gerobak, Photo 7)
  const asbestosTex = makeProceduralTex(
    256,
    256,
    (ctx, w, h) => {
      const rng = createRng(6182);
      ctx.fillStyle = '#7e786e';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 12) {
        ctx.fillStyle = '#9b9488';
        ctx.fillRect(x, 0, 5, h);
        ctx.fillStyle = '#534e46';
        ctx.fillRect(x + 7, 0, 4, h);
      }
      for (let i = 0; i < 180; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(66, 52, 34, 0.35)' : 'rgba(42, 48, 36, 0.24)';
        ctx.fillRect(rng() * w, rng() * h, 5 + rng() * 14, 6 + rng() * 18);
      }
    },
    3,
    2,
    true
  );

  // 256x256 Mossy furrowed Bandung street tree bark
  const treeBarkTex = makeProceduralTex(
    256,
    256,
    (ctx, w, h) => {
      const rng = createRng(9924);
      ctx.fillStyle = '#4b433a';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 64; i += 1) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(28,24,20,0.52)' : 'rgba(104,96,84,0.34)';
        ctx.fillRect(rng() * w, 0, 3 + rng() * 7, h);
      }
      for (let m = 0; m < 18; m += 1) {
        ctx.fillStyle = 'rgba(88, 118, 62, 0.25)';
        ctx.beginPath();
        ctx.ellipse(rng() * w, rng() * h, 14 + rng() * 24, 22 + rng() * 38, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    2,
    4,
    true
  );

  const leafClusterTex = trackTex(createBotanicalLeafClusterTexture());
  const windowGlassTex = trackTex(createReflectiveWindowTexture());

  // 19 Shared Materials (+ up to 2 signAtlas materials = <= 21 unique materials total!)
  const whiteStuccoMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf0ede6, roughness: 0.84 }));
  const stripedWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(stripedWallTex ? { map: stripedWallTex } : {}),
      ...(stripedWallBump ? { bumpMap: stripedWallBump, bumpScale: 0.03 } : {}),
      roughness: 0.88,
    })
  );
  const blackIronFenceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(blackIronFenceTex ? { map: blackIronFenceTex } : {}),
      alphaTest: 0.45,
      roughness: 0.5,
      metalness: 0.52,
      side: THREE.DoubleSide,
    })
  );
  const terracottaRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(terracottaTex ? { map: terracottaTex } : {}),
      ...(terracottaBump ? { bumpMap: terracottaBump, bumpScale: 0.04 } : {}),
      roughness: 0.82,
    })
  );
  const conblockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(conblockTex ? { map: conblockTex } : {}),
      ...(conblockBump ? { bumpMap: conblockBump, bumpScale: 0.02 } : {}),
      roughness: 0.88,
    })
  );
  const almazOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6581c, roughness: 0.44, metalness: 0.08 })
  );
  const islamicLatticeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(islamicLatticeTex ? { map: islamicLatticeTex } : {}),
      ...(islamicLatticeBump ? { bumpMap: islamicLatticeBump, bumpScale: 0.03 } : {}),
      roughness: 0.56,
    })
  );
  const dayTransRedCorrugatedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(redCorrugatedTex ? { map: redCorrugatedTex } : {}),
      ...(redCorrugatedBump ? { bumpMap: redCorrugatedBump, bumpScale: 0.03 } : {}),
      roughness: 0.44,
      metalness: 0.26,
    })
  );
  const dayTransVanRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd91c24, roughness: 0.26, metalness: 0.34 })
  );
  const asphaltPoolMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x62676e, roughness: 0.92, metalness: 0.04 })
  );
  const darkStoneTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.56, metalness: 0.36 })
  );
  const silverMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc6cfd9, roughness: 0.36, metalness: 0.68 })
  );
  const warmWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6b4326, roughness: 0.78, metalness: 0.04 })
  );
  const asbestosRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdcd6cc,
      ...(asbestosTex ? { map: asbestosTex } : {}),
      roughness: 0.9,
      metalness: 0.06,
    })
  );
  const greenAccentMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x26853c, roughness: 0.44, metalness: 0.14 })
  );
  const reflectiveGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: windowGlassTex ? 0xffffff : 0x1f3042,
      ...(windowGlassTex ? { map: windowGlassTex } : {}),
      roughness: 0.14,
      metalness: 0.44,
    })
  );
  const treeBarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: treeBarkTex ? 0xffffff : 0x4b433a,
      ...(treeBarkTex ? { map: treeBarkTex } : {}),
      roughness: 0.94,
    })
  );
  const foliageDarkMat = trackMat(createBotanicalFoliageMaterial(leafClusterTex, 0x35642a, 0.85));
  const foliageBrightMat = trackMat(createBotanicalFoliageMaterial(leafClusterTex, 0x72ad43, 0.8));

  // =========================================================================
  // 2. SINGLE SHARED SIGN ATLAS (2048x2048) — ALL SIGNAGE PACKED CLEANLY!
  // =========================================================================
  const signAtlas = createSignAtlas(2048, 2048);

  const addAtlasSign = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    tile: SignAtlasTile,
    rotY = -Math.PI / 2
  ): THREE.Mesh => {
    const m = signAtlas.createSignMesh(w, h, tile, trackGeo);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    parent.add(m);
    return m;
  };

  const addAtlasDiscSign = (
    parent: THREE.Object3D,
    radius: number,
    x: number,
    y: number,
    z: number,
    tile: SignAtlasTile,
    rotY: number
  ): THREE.Mesh => {
    const probe = signAtlas.createSignMesh(0.01, 0.01, tile);
    const mat = probe.material;
    probe.geometry.dispose();
    const discGeo = trackGeo(new THREE.CircleGeometry(radius, 24));
    const uvAttr = discGeo.attributes.uv as THREE.BufferAttribute | undefined;
    if (uvAttr) {
      const du = tile.u1 - tile.u0;
      const dv = tile.v1 - tile.v0;
      for (let i = 0; i < uvAttr.count; i += 1) {
        const u = uvAttr.getX(i);
        const v = uvAttr.getY(i);
        uvAttr.setXY(i, tile.u0 + u * du, tile.v0 + v * dv);
      }
      uvAttr.needsUpdate = true;
    }
    const m = new THREE.Mesh(discGeo, mat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    parent.add(m);
    return m;
  };

  // --- Lot 1 Tiles ---
  const merahPutihFlagTile = signAtlas.addTile(
    192,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#cf142b';
      ctx.fillRect(0, 0, w, h * 0.5);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, h * 0.5, w, h * 0.5);
      for (let x = 20; x < w; x += 48) {
        ctx.fillStyle = 'rgba(0,0,0,0.1)';
        ctx.fillRect(x, 0, 12, h);
      }
    },
    { doubleSide: true }
  );

  const gardenRustBoardTile = signAtlas.addTile(256, 112, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#c29268');
    g.addColorStop(0.55, '#a87042');
    g.addColorStop(1, '#8c5530');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6e4223';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = 'rgba(245, 232, 212, 0.55)';
    ctx.font = '700 18px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JL. DIPATI UKUR', w * 0.5, 44);
    ctx.font = '600 14px Arial, sans-serif';
    ctx.fillText('BANDUNG HERITAGE', w * 0.5, 74);
  });

  const poleStickerTile = signAtlas.addTile(96, 128, (ctx, w, h) => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, h - 30, w, 30);
    ctx.fillStyle = '#18181b';
    ctx.font = '900 18px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SATSET', w * 0.5, 42);
    ctx.fillText('GASKEUN', w * 0.5, 74);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 12px Arial, sans-serif';
    ctx.fillText('BANDUNG', w * 0.5, h - 10);
  });

  // --- Lot 2: Almaz Fried Chicken Tiles ---
  const almazLeftFasciaTile = signAtlas.addTile(384, 112, (ctx, w, h) => {
    ctx.fillStyle = '#e6581c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 28px Arial, sans-serif';
    ctx.fillText('Fried Chicken', w * 0.29, h * 0.52);
    ctx.font = 'italic 700 22px Georgia, serif';
    ctx.fillStyle = '#fef3c7';
    ctx.fillText('The Taste of Middle East', w * 0.72, h * 0.52);
  });

  const almazOnlineBannerTile = signAtlas.addTile(160, 192, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#1e293b';
    ctx.textAlign = 'center';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.fillText('AMBIL', w * 0.5, 44);
    ctx.fillText('PESANAN', w * 0.5, 74);
    ctx.fillStyle = '#e6581c';
    ctx.fillText('ONLINE', w * 0.5, 106);
    ctx.fillStyle = '#1e293b';
    ctx.font = '800 20px Arial, sans-serif';
    ctx.fillText('DI DALAM', w * 0.5, 138);
    // 3 delivery app dots
    const colors = ['#16a34a', '#ea580c', '#dc2626'];
    colors.forEach((col, idx) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(46 + idx * 34, 166, 11, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  const almazCrownEmblemTile = signAtlas.addTile(160, 192, (ctx, w, h) => {
    ctx.fillStyle = '#e6581c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    // Stylized ALMAZ Arabic/crown crest
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ALMAZ', w * 0.5, 32);
    // Crown icon
    ctx.beginPath();
    ctx.moveTo(48, 86);
    ctx.lineTo(42, 48);
    ctx.lineTo(64, 62);
    ctx.lineTo(80, 42);
    ctx.lineTo(96, 62);
    ctx.lineTo(118, 48);
    ctx.lineTo(112, 86);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e6581c';
    ctx.fillRect(58, 70, 44, 8);
    // Arabic الماز
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px Georgia, serif';
    ctx.fillText('الماز', w * 0.5, 126);
    // Crisp white divider bar + DIPATIUKUR
    ctx.fillRect(14, 140, w - 28, 4);
    ctx.font = '900 21px Arial, sans-serif';
    ctx.fillText('DIPATIUKUR', w * 0.5, 172);
  });

  const almazPromoCollabTile = signAtlas.addTile(320, 160, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#b91c1c');
    bg.addColorStop(0.55, '#dc2626');
    bg.addColorStop(1, '#f5f5f4');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 20px Arial, sans-serif';
    ctx.fillText('OPEN', 16, 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 23px Arial, sans-serif';
    ctx.fillText('COLLABORATION', 16, 64);
    ctx.fillText('DAY', 16, 92);
    // Fried chicken platter illustration on right
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.ellipse(244, 78, 52, 34, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(230, 70, 16, 0, Math.PI * 2);
    ctx.arc(258, 78, 18, 0, Math.PI * 2);
    ctx.arc(240, 92, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#991b1b';
    ctx.font = '800 15px Arial, sans-serif';
    ctx.fillText('ALMAZ FRIED CHICKEN • DIPATIUKUR', 16, 142);
  });

  const almazPromoBerduaTile = signAtlas.addTile(320, 160, (ctx, w, h) => {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(w * 0.62, 0, w * 0.38, h);
    ctx.fillStyle = '#18181b';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.fillText('MAKAN BERDUA', 14, 38);
    ctx.fillStyle = '#e6581c';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('LEBIH HEMAT', 14, 68);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.fillText('Rp 32.500', 14, 114);
    // Mystery black pouch with "?" on right (Photo 3!)
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(256, 78, 42, 48, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', 256, 94);
  });

  const almazRollupTile = signAtlas.addTile(112, 192, (ctx, w, h) => {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, h * 0.56);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, h * 0.56, w, h * 0.44);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PROMO', w * 0.5, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 14px Arial, sans-serif';
    ctx.fillText('PAKET', w * 0.5, 58);
    ctx.fillText('SAUDI', w * 0.5, 80);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(w * 0.5, 148, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 14px Arial, sans-serif';
    ctx.fillText('HALAL', w * 0.5, 153);
  });

  const almazRightFasciaTile = signAtlas.addTile(384, 112, (ctx, w, h) => {
    ctx.fillStyle = '#e6581c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 28px Arial, sans-serif';
    ctx.fillText('Ayam Goreng Saudi No.1 di Indonesia', w * 0.5, h * 0.52);
  });

  const almazAhlanHeaderTile = signAtlas.addTile(256, 80, (ctx, w, h) => {
    ctx.fillStyle = '#f5f0e6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7c2d12';
    ctx.font = '700 38px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('أهلا وسهلا', w * 0.5, h * 0.52);
  });

  const almazDoorDecalTile = signAtlas.addTile(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1f2b38';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.font = '900 20px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ALMAZ', w * 0.5, 58);
    ctx.font = '700 14px Arial, sans-serif';
    ctx.fillText('OPEN', w * 0.5, 82);
  });

  const almazNo97Tile = signAtlas.addTile(96, 96, (ctx, w, h) => {
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 8);
    ctx.lineTo(w - 8, h * 0.5);
    ctx.lineTo(w * 0.5, h - 8);
    ctx.lineTo(8, h * 0.5);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('97', w * 0.5, h * 0.52);
  });

  const almazPylonTopTile = signAtlas.addTile(
    192,
    192,
    (ctx, w, h) => {
      ctx.fillStyle = '#4a2010';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e6581c';
      ctx.fillRect(10, 10, w - 20, h - 20);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 5;
      ctx.strokeRect(14, 14, w - 28, h - 28);
      // Crown logo
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(54, 92);
      ctx.lineTo(44, 42);
      ctx.lineTo(74, 62);
      ctx.lineTo(96, 32);
      ctx.lineTo(118, 62);
      ctx.lineTo(148, 42);
      ctx.lineTo(138, 92);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e6581c';
      ctx.fillRect(66, 74, 60, 10);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '900 34px Arial, sans-serif';
      ctx.fillText('ALMAZ', w * 0.5, 134);
      ctx.font = '800 18px Arial, sans-serif';
      ctx.fillText('FRIED CHICKEN', w * 0.5, 164);
    },
    { doubleSide: true }
  );

  const almazPylonMidTile = signAtlas.addTile(
    256,
    112,
    (ctx, w, h) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#e6581c';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#1f2937';
      ctx.textAlign = 'center';
      ctx.font = '900 24px Arial, sans-serif';
      ctx.fillText('Ayam Goreng Saudi No.1', w * 0.5, 48);
      ctx.fillStyle = '#e6581c';
      ctx.font = '800 22px Arial, sans-serif';
      ctx.fillText('untuk Semua', w * 0.5, 84);
    },
    { doubleSide: true }
  );

  const almazPylonHoursTile = signAtlas.addTile(
    256,
    112,
    (ctx, w, h) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = '#18181b';
      ctx.textAlign = 'center';
      ctx.font = '900 24px Arial, sans-serif';
      ctx.fillText('09.00 - 22.00', w * 0.5, 44);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(28, 56, w - 56, 3);
      ctx.fillStyle = '#18181b';
      ctx.fillText('08.00 - 23.00', w * 0.5, 88);
    },
    { doubleSide: true }
  );

  // --- Lot 3: DayTrans Shuttle Pool Tiles ---
  const dayTransMainSignTile = signAtlas.addTile(384, 176, (ctx, w, h) => {
    // Bright-red vertical corrugated background matching steel wall
    ctx.fillStyle = '#c81e24';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.16)';
      ctx.fillRect(x, 0, 4, h);
    }
    // Giant flowing white brush-script "DayTrans" (Photos 5 & 6!)
    ctx.save();
    ctx.fillStyle = 'rgba(40, 0, 4, 0.45)';
    ctx.font = 'italic 900 76px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('DayTrans', w * 0.5 + 3, 98);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('DayTrans', w * 0.5, 94);
    ctx.restore();
    // Raised red plaque "SHUTTLE • TRAVEL • COURIER"
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(104, 114, 212, 34);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(102, 110, 212, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHUTTLE • TRAVEL • COURIER', 208, 131);
  });

  const dayTransFasciaTile = signAtlas.addTile(384, 64, (ctx, w, h) => {
    ctx.fillStyle = '#f4f4f5';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, h - 6, w, 6);
    ctx.fillStyle = '#18181b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('TENANG! DAYTRANS SUDAH DISINI!', w * 0.5, h * 0.48);
  });

  const dayTransRoundSignTile = signAtlas.addTile(
    192,
    192,
    (ctx, w, h) => {
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 0, w, h);
      const grad = ctx.createRadialGradient(w * 0.4, h * 0.36, 12, w * 0.5, h * 0.5, 92);
      grad.addColorStop(0, '#ef4444');
      grad.addColorStop(0.75, '#dc2626');
      grad.addColorStop(1, '#991b1b');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 88, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'italic 900 36px Georgia, serif';
      ctx.fillText('DayTrans', w * 0.5, h * 0.48);
      ctx.font = '700 13px Arial, sans-serif';
      ctx.fillText('SHUTTLE • TRAVEL', w * 0.5, h * 0.7);
    },
    { doubleSide: true }
  );

  const dayTransVanSideTile = signAtlas.addTile(384, 160, (ctx, w, h) => {
    ctx.fillStyle = '#d91c24';
    ctx.fillRect(0, 0, w, h);
    // Upper roofline web & company branding (Photos 4 & 5!)
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px Arial, sans-serif';
    ctx.fillText('www.daytrans.co.id', 16, 26);
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText('PT. DAY TRANS', 36, 44);
    ctx.fillText('ANTAR JEMPUT', 218, 42);
    // Dark tinted side passenger windows band
    ctx.fillStyle = '#18222e';
    ctx.fillRect(18, 52, 268, 52);
    ctx.fillStyle = '#2d3f52';
    ctx.fillRect(24, 56, 256, 14);
    // Vertical window pillars
    ctx.fillStyle = '#11161d';
    ctx.fillRect(108, 52, 8, 52);
    ctx.fillRect(196, 52, 8, 52);
    // Huge sweeping white brush-script "DayTrans" across lower body & window edge!
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic 900 72px Georgia, serif';
    ctx.fillText('DayTrans', 12, 134);
    // Fleet code on front door
    ctx.fillStyle = '#111827';
    ctx.font = '900 18px Arial, sans-serif';
    ctx.fillText('8336', 316, 118);
  });

  const dayTransVanHoodTile = signAtlas.addTile(256, 112, (ctx, w, h) => {
    ctx.fillStyle = '#d91c24';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'italic 900 44px Georgia, serif';
    ctx.fillText('DayTrans', w * 0.5, 58);
    // Chrome Toyota emblem oval
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, 88, 22, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
  });

  // --- Lot 4: Warung Kopi Abah & Gerobak Siomay/Batagor Tiles ---
  const warungKopiAbahTile = signAtlas.addTile(
    320,
    160,
    (ctx, w, h) => {
      // Vintage cream-parchment & warm espresso coffee banner (Photo 7!)
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#f4ebd8');
      g.addColorStop(0.65, '#e8d7b7');
      g.addColorStop(1, '#c9ab80');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#4a2c18';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      // Coffee cup saucer emblem on left
      ctx.fillStyle = '#4a2c18';
      ctx.beginPath();
      ctx.arc(46, 98, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(46, 94, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b1f0e';
      ctx.beginPath();
      ctx.arc(46, 94, 10, 0, Math.PI * 2);
      ctx.fill();
      // Main title
      ctx.fillStyle = '#3b1f0e';
      ctx.textAlign = 'center';
      ctx.font = '800 20px Georgia, serif';
      ctx.fillText('WARUNG', 142, 42);
      ctx.font = '900 42px Impact, Arial, sans-serif';
      ctx.fillText('KOPI', 142, 86);
      ctx.font = '900 32px Georgia, serif';
      ctx.fillText('ABAH', 142, 126);
      // Right-hand menu column
      ctx.fillStyle = '#5c361d';
      ctx.textAlign = 'left';
      ctx.font = '700 14px Arial, sans-serif';
      ctx.fillText('• Kopi Hitam', 216, 44);
      ctx.fillText('• Kopi Susu', 216, 68);
      ctx.fillText('• Indomie', 216, 92);
      ctx.fillText('• Gorengan', 216, 116);
      ctx.fillText('• Teh Manis', 216, 140);
    },
    { doubleSide: true }
  );

  const gerobakSiomayTile = signAtlas.addTile(256, 128, (ctx, w, h) => {
    // Glass display backdrop + warm yellow SIOMAY BATAGOR panel
    ctx.fillStyle = '#2c2621';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(16, 18, w - 32, h - 36);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 6;
    ctx.strokeRect(16, 18, w - 32, h - 36);
    ctx.fillStyle = '#1c1917';
    ctx.textAlign = 'center';
    ctx.font = '900 34px Arial, sans-serif';
    ctx.fillText('SIOMAY', w * 0.5, 58);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '900 30px Arial, sans-serif';
    ctx.fillText('BATAGOR', w * 0.5, 96);
  });

  const gerobakAwningStripeTile = signAtlas.addTile(
    256,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#dc2626';
      for (let x = 0; x < w; x += 32) {
        ctx.fillRect(x, 0, 16, h);
      }
    },
    { doubleSide: true }
  );

  const coolerBlueTile = signAtlas.addTile(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(16, 42, w - 32, 16);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(42, 22, 44, 12);
  });

  // =========================================================================
  // 3. SHARED REUSABLE BUILDER HELPERS (TREES, CYPRESS, CABLES, CHAIRS, VANS)
  // =========================================================================
  const canopyCardGeo = trackGeo(createCrossedBotanicalCardGeometry(2.85));
  const shrubCardGeo = trackGeo(createCrossedBotanicalCardGeometry(1.15));
  const fernShieldGeo = trackGeo(new THREE.SphereGeometry(0.28, 8, 6));
  const fernFrondGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.95, 5));

  const addStaghornFern = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    rotY: number,
    scale = 1.0
  ) => {
    const fern = new THREE.Group();
    fern.position.set(x, y, z);
    fern.rotation.y = rotY;
    const shield = new THREE.Mesh(fernShieldGeo, warmWoodMat);
    shield.scale.set(0.58 * scale, 1.05 * scale, 1.12 * scale);
    fern.add(shield);
    for (let i = 0; i < 6; i += 1) {
      const spread = (i - 2.5) * 0.24;
      const frond = new THREE.Mesh(fernFrondGeo, foliageBrightMat);
      frond.scale.set(scale, scale * (0.85 + (i % 3) * 0.14), scale);
      frond.position.set(-0.14 * scale, -0.38 * scale, spread * 0.34 * scale);
      frond.rotation.z = -0.24 - (i % 2) * 0.14;
      frond.rotation.x = spread * 0.42;
      fern.add(frond);
    }
    parent.add(fern);
  };

  const addRoadsideShadeTree = (
    parent: THREE.Object3D,
    lx: number,
    lz: number,
    opts: {
      trunkH: number;
      trunkR: number;
      crownScale: number;
      withStaghorn: boolean;
      seed: number;
      planterSize?: readonly [number, number];
    }
  ) => {
    const tree = new THREE.Group();
    tree.position.set(lx, 0, lz);
    const trunk = addCyl(
      tree,
      opts.trunkR * 0.72,
      opts.trunkR,
      opts.trunkH,
      10,
      0,
      opts.trunkH * 0.5,
      0,
      treeBarkMat,
      true
    );
    trunk.receiveShadow = true;

    // Forked ascending Angsana branches
    const branchSpecs: ReadonlyArray<readonly [number, number, number, number, number]> = [
      [-0.65, opts.trunkH - 0.1, -0.5, 0.38, 0.42],
      [0.58, opts.trunkH + 0.1, 0.55, -0.36, -0.32],
      [-0.3, opts.trunkH + 0.2, 0.75, 0.26, -0.45],
    ];
    for (const [bx, by, bz, rx, rz] of branchSpecs) {
      const limb = addCyl(tree, opts.trunkR * 0.3, opts.trunkR * 0.52, 2.9, 7, bx, by, bz, treeBarkMat, true);
      limb.rotation.set(rx, 0, rz);
    }

    // Layered alpha-cutout botanical crown cards
    const s = opts.crownScale;
    const crownSpecs: ReadonlyArray<readonly [number, number, number, number, boolean]> = [
      [0, opts.trunkH + 2.2, 0, 1.55 * s, true],
      [-1.35 * s, opts.trunkH + 1.65, -1.1 * s, 1.25 * s, false],
      [1.05 * s, opts.trunkH + 1.8, 1.15 * s, 1.2 * s, true],
      [-1.15 * s, opts.trunkH + 1.5, 1.35 * s, 1.22 * s, false],
      [0.85 * s, opts.trunkH + 1.75, -1.2 * s, 1.18 * s, true],
      [0.05, opts.trunkH + 3.15, 0.05, 1.28 * s, false],
    ];
    crownSpecs.forEach(([cx, cy, cz, sc, isDark], ci) => {
      const card = new THREE.Mesh(canopyCardGeo, isDark ? foliageDarkMat : foliageBrightMat);
      card.position.set(cx, cy, cz);
      card.scale.set(sc * 1.1, sc * 0.78, sc * 1.1);
      card.rotation.set(((ci % 3) - 1) * 0.18, ci * 1.05 + opts.seed * 0.7, ((ci % 5) - 2) * 0.12);
      card.castShadow = true;
      tree.add(card);
    });

    if (opts.withStaghorn) {
      addStaghornFern(tree, -opts.trunkR * 0.92, 2.45, -0.14, 0.15, 1.05);
      addStaghornFern(tree, -opts.trunkR * 0.86, 2.75, 0.22, -0.26, 0.92);
    }

    // Raised stone curb planter ring at base (customizable footprint for narrow sidewalks)
    const [planterW, planterD] = opts.planterSize ?? [1.48, 2.25];
    addBox(tree, planterW, 0.18, planterD, 0.0, 0.09, 0.0, asphaltPoolMat);
    parent.add(tree);
  };

  /**
   * Tall slender Italian Cypress tree ("cemara lilin" — iconic Bandung silhouette in Photos 1, 2, 4, 5!)
   */
  const addItalianCypress = (
    parent: THREE.Object3D,
    lx: number,
    lz: number,
    height: number,
    seed: number
  ) => {
    const cyp = new THREE.Group();
    cyp.position.set(lx, 0, lz);
    addCyl(cyp, 0.06, 0.11, height * 0.72, 7, 0, height * 0.36, 0, treeBarkMat);
    const tiers = 5;
    for (let t = 0; t < tiers; t += 1) {
      const frac = t / (tiers - 1);
      const y = height * (0.24 + frac * 0.66);
      const rad = (1 - frac * 0.68) * 0.62;
      const tierH = height * 0.26;
      const card = new THREE.Mesh(shrubCardGeo, t % 2 === 0 ? foliageDarkMat : foliageBrightMat);
      card.position.set(0, y, 0);
      card.scale.set(rad * 1.65, tierH, rad * 1.65);
      card.rotation.y = seed * 1.3 + t * 0.85;
      if (t === 1 || t === 3) card.castShadow = true;
      cyp.add(card);
    }
    parent.add(cyp);
  };

  /**
   * Bundled sagging Bandung overhead utility cables running along local Z.
   */
  const addOverheadCableBundle = (
    parent: THREE.Object3D,
    lx: number,
    zStart: number,
    zEnd: number,
    baseY: number,
    count = 5
  ) => {
    const zMid = (zStart + zEnd) * 0.5;
    for (let i = 0; i < count; i += 1) {
      const cy = baseY + i * 0.14;
      const sag = 0.22 + (i % 3) * 0.09;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(lx, cy, zStart),
        new THREE.Vector3(lx - 0.08 + (i % 2) * 0.12, cy - sag, zMid),
        new THREE.Vector3(lx, cy, zEnd)
      );
      const tube = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(curve, 12, i === 0 ? 0.024 : 0.014, 5, false)),
        darkStoneTrimMat
      );
      parent.add(tube);
    }
  };

  /**
   * Orange plastic monobloc chair (Almaz outdoor waiting row, Photo 3!)
   */
  const addOrangePlasticChair = (parent: THREE.Object3D, lx: number, lz: number, rotY: number) => {
    const chair = new THREE.Group();
    chair.position.set(lx, 0, lz);
    chair.rotation.y = rotY;
    // Seat pan
    addBox(chair, 0.44, 0.04, 0.44, 0, 0.44, 0, almazOrangeMat);
    // Curved-style slatted backrest + 2 side posts
    addBox(chair, 0.04, 0.44, 0.04, 0.19, 0.66, -0.19, almazOrangeMat);
    addBox(chair, 0.04, 0.44, 0.04, 0.19, 0.66, 0.19, almazOrangeMat);
    addBox(chair, 0.04, 0.22, 0.42, 0.2, 0.74, 0, almazOrangeMat);
    // 4 slender legs
    for (const sx of [-0.18, 0.18]) {
      for (const sz of [-0.18, 0.18]) {
        addBox(chair, 0.036, 0.44, 0.036, sx, 0.22, sz, almazOrangeMat);
      }
    }
    parent.add(chair);
  };

  /**
   * Custom-detailed Bright-Red DayTrans Toyota HiAce Shuttle Van (Photos 4, 5, 6!)
   * Built exclusively from shared static materials so `batchStaticMeshes` merges all 3 vans cleanly.
   * Local orientation: van nose points along -X (out toward Jl. Dipati Ukur), length along X = 4.95m, width along Z = 1.88m.
   */
  const addDayTransHiAceVan = (
    parent: THREE.Object3D,
    lx: number,
    lz: number,
    rotY: number,
    name: string
  ) => {
    const van = new THREE.Group();
    van.name = name;
    van.position.set(lx, 0, lz);
    van.rotation.y = rotY;

    const vanLen = 4.86;
    const vanW = 1.84;

    // 1. Lower sculpted red van body & side skirt
    addBox(van, vanLen, 0.92, vanW, 0, 0.78, 0, dayTransVanRedMat, true);
    // Front nose hood overhang (sloped HiAce cab-over profile)
    addBox(van, 0.62, 0.74, vanW - 0.06, -vanLen * 0.5 - 0.16, 0.72, 0, dayTransVanRedMat, true);
    // Front & rear red bumpers + lower matte air dam
    addBox(van, 0.22, 0.26, vanW + 0.02, -vanLen * 0.5 - 0.42, 0.38, 0, dayTransVanRedMat);
    addBox(van, 0.18, 0.24, vanW + 0.02, vanLen * 0.5 + 0.06, 0.38, 0, dayTransVanRedMat);
    addBox(van, 0.16, 0.14, vanW * 0.68, -vanLen * 0.5 - 0.48, 0.34, 0, darkStoneTrimMat);

    // 2. Upper cabin glasshouse & iconic HiAce high-roof cap
    addBox(van, vanLen - 0.26, 0.72, vanW - 0.12, 0.12, 1.58, 0, reflectiveGlassMat, true);
    // High-roof aerodynamic red roof shell
    addBox(van, vanLen - 0.18, 0.34, vanW - 0.14, 0.1, 2.08, 0, dayTransVanRedMat, true);
    addBox(van, vanLen - 0.55, 0.12, vanW - 0.34, 0.16, 2.28, 0, dayTransVanRedMat);

    // 3. Angled front windshield & A-pillars
    const windshield = addBox(van, 0.08, 0.76, vanW - 0.18, -vanLen * 0.5 + 0.04, 1.54, 0, reflectiveGlassMat);
    windshield.rotation.z = -0.34;
    for (const sz of [-vanW * 0.45, vanW * 0.45]) {
      const pillar = addBox(van, 0.1, 0.8, 0.09, -vanLen * 0.5 + 0.05, 1.54, sz, dayTransVanRedMat);
      pillar.rotation.z = -0.34;
      // Black side wing mirrors
      addBox(van, 0.14, 0.22, 0.16, -vanLen * 0.5 - 0.06, 1.32, sz * 1.18, darkStoneTrimMat);
    }

    // 4. Silver/chrome horizontal HiAce front radiator grille & clear headlights
    addBox(van, 0.08, 0.26, vanW * 0.52, -vanLen * 0.5 - 0.46, 0.68, 0, silverMetalMat);
    addBox(van, 0.09, 0.04, vanW * 0.5, -vanLen * 0.5 - 0.47, 0.62, 0, darkStoneTrimMat);
    addBox(van, 0.09, 0.04, vanW * 0.5, -vanLen * 0.5 - 0.47, 0.74, 0, darkStoneTrimMat);
    for (const sz of [-vanW * 0.36, vanW * 0.36]) {
      addBox(van, 0.1, 0.24, 0.32, -vanLen * 0.5 - 0.45, 0.72, sz, whiteStuccoMat);
      // Rear vertical HiAce taillight clusters
      addBox(van, 0.08, 0.46, 0.18, vanLen * 0.5 + 0.02, 0.88, sz * 1.15, almazOrangeMat);
    }
    // Yellow Indonesian commercial shuttle license plate (front & rear)
    addBox(van, 0.04, 0.14, 0.42, -vanLen * 0.5 - 0.54, 0.38, 0, warmWoodMat);
    addBox(van, 0.04, 0.14, 0.42, vanLen * 0.5 + 0.16, 0.56, 0, warmWoodMat);

    // 5. Crisp DayTrans Side & Hood Livery Decals (from shared signAtlas!)
    // Left side (-Z facing) & Right side (+Z facing)
    addAtlasSign(van, 4.35, 1.48, 0.12, 1.24, -vanW * 0.5 - 0.015, dayTransVanSideTile, Math.PI);
    addAtlasSign(van, 4.35, 1.48, 0.12, 1.24, vanW * 0.5 + 0.015, dayTransVanSideTile, 0);
    // Front hood "DayTrans" script + Toyota emblem
    addAtlasSign(van, 1.42, 0.52, -vanLen * 0.5 - 0.48, 0.96, 0, dayTransVanHoodTile, -Math.PI / 2);

    // 6. Four Detailed Rubber Wheels w/ Silver Alloy Hubcaps
    const wheelXs = [-1.52, 1.48];
    const wheelZs = [-vanW * 0.48, vanW * 0.48];
    for (const wx of wheelXs) {
      for (const wz of wheelZs) {
        const tire = addCyl(van, 0.36, 0.36, 0.22, 12, wx, 0.36, wz, darkStoneTrimMat);
        tire.rotation.x = Math.PI / 2;
        const rim = addCyl(
          van,
          0.21,
          0.21,
          0.24,
          10,
          wx,
          0.36,
          wz,
          silverMetalMat
        );
        rim.rotation.x = Math.PI / 2;
      }
    }

    shuttles.push(van);
    parent.add(van);
  };

  const shuttles: THREE.Group[] = [];
  const carSlots: NorthToBetuahCarSlot[] = [];
  const bikeSlots: NorthToBetuahBikeSlot[] = [];

  const addBikeSlot = (
    cullZoneGroup: THREE.Group,
    lx: number,
    lz: number,
    rotY: number,
    variant: OpenSourceBikeVariant,
    bodyHex: number,
    leanZ: number
  ) => {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(lx, 0.04, lz);
    bikeRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    // Reuse shared materials (ZERO extra materials allocated per bike!)
    addBox(fallbackGroup, 0.42, 0.52, 1.52, 0, 0.54, 0, darkStoneTrimMat);
    addBox(fallbackGroup, 0.52, 0.08, 0.12, 0, 1.0, 0.46, silverMetalMat);
    bikeRoot.add(fallbackGroup);
    cullZoneGroup.add(bikeRoot);
    bikeSlots.push({ bikeRoot, fallbackGroup, variant, bodyHex, leanZ });
  };

  // =========================================================================
  // ZONE 1: SEGMENT 1 (DU_KAMPUS_N -> DU_CURVE_N1)
  //   Lot 1: Classic Bandung Colonial House (lz = 7.8 .. 13.8)
  //   Lot 2: Almaz Fried Chicken Dipatiukur (lz = 13.8 .. 23.2)
  //   Strictly clear of KampusDagoSouthSideVilla (z <= 86.5) & Segment 2 miter!
  // =========================================================================
  const seg1 = computeInnerSegmentFrame(DU_KAMPUS_N, DU_CURVE_N1, INNER_SIDEWALK_LAT);
  const zone1 = new THREE.Group();
  zone1.name = 'AlmazHeritageSegment1';
  zone1.position.set(seg1.originX, GROUND_Y, seg1.originZ);
  zone1.rotation.y = seg1.rotY;
  group.add(zone1);

  // -------------------------------------------------------------------------
  // LOT 1: CLASSIC BANDUNG COLONIAL HOUSE w/ STRIPED FENCE & CYPRESS (Photo 1)
  // -------------------------------------------------------------------------
  const colonialLot = new THREE.Group();
  colonialLot.name = 'BandungColonialHouseLot1';

  // Paved yard & garden floor pad (lz = 7.8 .. 13.8, lx = 0.0 .. 6.2)
  addBox(colonialLot, 6.2, 0.12, 6.0, 3.1, -0.02, 10.8, asphaltPoolMat);

  // Left wrought-iron driveway gate (lz = 7.85 .. 9.6) + plastered pillars
  addBox(colonialLot, 0.36, 2.24, 0.36, 0.05, 1.12, 7.92, whiteStuccoMat, true);
  addBox(colonialLot, 0.44, 0.08, 0.44, 0.05, 2.26, 7.92, whiteStuccoMat);
  addBox(colonialLot, 0.36, 2.24, 0.36, 0.05, 1.12, 9.62, whiteStuccoMat, true);
  addBox(colonialLot, 0.44, 0.08, 0.44, 0.05, 2.26, 9.62, whiteStuccoMat);

  // Black wrought-iron driveway gate leaf
  const drivewayGate = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.56, 2.02)), blackIronFenceMat);
  drivewayGate.position.set(0.05, 1.06, 8.77);
  drivewayGate.rotation.y = -Math.PI / 2;
  colonialLot.add(drivewayGate);
  addBox(colonialLot, 0.06, 0.34, 1.56, 0.05, 0.22, 8.77, darkStoneTrimMat);

  // Main front fence bays (lz = 9.62 .. 13.75): Vertical striped cream/grey base wall + black wrought-iron fence!
  const fencePillarsZ = [9.62, 11.68, 13.72];
  for (let i = 0; i < fencePillarsZ.length; i += 1) {
    if (i > 0) {
      addBox(colonialLot, 0.34, 2.22, 0.34, 0.05, 1.11, fencePillarsZ[i], whiteStuccoMat, true);
      addBox(colonialLot, 0.42, 0.08, 0.42, 0.05, 2.24, fencePillarsZ[i], whiteStuccoMat);
    }
    if (i < fencePillarsZ.length - 1) {
      const z0 = fencePillarsZ[i] + 0.16;
      const z1 = fencePillarsZ[i + 1] - 0.16;
      const midZ = (z0 + z1) * 0.5;
      const bayW = z1 - z0;
      // Vertical-striped cream/grey concrete base wall (h = 1.02m, Photo 1!)
      addBox(colonialLot, 0.24, 1.02, bayW, 0.05, 0.51, midZ, stripedWallMat, true);
      addBox(colonialLot, 0.28, 0.06, bayW + 0.04, 0.05, 1.04, midZ, whiteStuccoMat);
      // Black wrought-iron vertical fence above base wall (y = 1.06 .. 2.16m)
      const ironPanel = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(bayW, 1.1)), blackIronFenceMat);
      ironPanel.position.set(0.05, 1.61, midZ);
      ironPanel.rotation.y = -Math.PI / 2;
      colonialLot.add(ironPanel);
    }
  }

  // Two weathered orange-tan heritage signboards peeking behind the right fence bay (Photo 1!)
  addBox(colonialLot, 0.06, 0.58, 1.08, 0.95, 2.32, 11.75, warmWoodMat);
  addAtlasSign(colonialLot, 1.02, 0.52, 0.91, 2.32, 11.75, gardenRustBoardTile);
  addBox(colonialLot, 0.06, 0.58, 1.08, 0.95, 2.32, 12.95, warmWoodMat);
  addAtlasSign(colonialLot, 1.02, 0.52, 0.91, 2.32, 12.95, gardenRustBoardTile);

  // Classic Bandung Colonial House set back inside (lx = 2.4 .. 5.8, lz = 10.0 .. 13.7)
  // Left garage/verandah wing + 2nd floor white colonial balcony turret (Photo 1 left!)
  addBox(colonialLot, 2.6, 3.25, 2.0, 3.7, 1.625, 10.7, whiteStuccoMat, true);
  // Dark recessed carport / garage opening behind driveway gate
  addBox(colonialLot, 0.2, 2.35, 1.48, 2.42, 1.18, 10.65, darkStoneTrimMat);
  // White cornice molding above garage
  addBox(colonialLot, 2.8, 0.22, 2.2, 3.7, 3.32, 10.7, whiteStuccoMat);
  // 2nd-story white balcony turret with dark wrought-iron railing & small brown-tiled hipped roof
  addBox(colonialLot, 2.1, 2.05, 1.8, 4.15, 4.35, 11.05, whiteStuccoMat, true);
  addBox(colonialLot, 0.14, 1.15, 0.95, 3.08, 4.35, 11.05, reflectiveGlassMat);
  addBox(colonialLot, 0.06, 0.78, 1.85, 2.55, 3.82, 10.72, darkStoneTrimMat);
  const turretRoof = new THREE.Mesh(
    trackGeo(createHippedRoofGeometry(2.6, 2.3, 0.95, 0.4, 0.45)),
    terracottaRoofMat
  );
  turretRoof.position.set(4.15, 5.38, 11.05);
  turretRoof.castShadow = true;
  colonialLot.add(turretRoof);

  // Main Colonial Villa Body & White Verandah (lx = 2.4 .. 5.8, lz = 11.5 .. 13.75)
  addBox(colonialLot, 3.4, 3.4, 2.45, 4.1, 1.7, 12.6, whiteStuccoMat, true);
  // Front verandah overhang, columns & warm wood doors/windows
  addBox(colonialLot, 1.1, 0.18, 2.55, 2.35, 2.95, 12.6, whiteStuccoMat);
  addBox(colonialLot, 0.22, 2.95, 0.22, 1.9, 1.48, 11.65, whiteStuccoMat);
  addBox(colonialLot, 0.22, 2.95, 0.22, 1.9, 1.48, 13.55, whiteStuccoMat);
  addBox(colonialLot, 0.14, 2.15, 1.1, 2.38, 1.15, 12.6, warmWoodMat);
  addBox(colonialLot, 0.16, 1.15, 0.86, 2.36, 1.55, 12.6, reflectiveGlassMat);
  // Classic broad brown clay-tiled colonial hipped roof (limasan, Photo 1 center!)
  const colonialMainRoof = new THREE.Mesh(
    trackGeo(createHippedRoofGeometry(4.4, 3.7, 1.95, 0.75, 0.46)),
    terracottaRoofMat
  );
  colonialMainRoof.position.set(4.0, 3.38, 12.55);
  colonialMainRoof.castShadow = true;
  colonialMainRoof.receiveShadow = true;
  colonialLot.add(colonialMainRoof);

  // Indonesian Merah-Putih flag peeking above the colonial garden foliage (Photo 1!)
  addCyl(colonialLot, 0.022, 0.028, 4.8, 6, 1.45, 2.4, 11.45, silverMetalMat);
  addAtlasSign(colonialLot, 0.92, 0.6, 1.45, 4.45, 11.9, merahPutihFlagTile, -Math.PI * 0.42);

  // Lush garden shrubs behind the fence & 3 Tall Slender Italian Cypress Trees (cemara lilin, Photo 1 right!)
  const gardenShrubCoords: ReadonlyArray<readonly [number, number, number]> = [
    [0.85, 10.25, 1.25],
    [1.1, 11.15, 1.4],
    [0.9, 12.2, 1.3],
    [1.0, 13.2, 1.45],
    [1.55, 12.85, 1.35],
  ];
  gardenShrubCoords.forEach(([sx, sz, sc], idx) => {
    const bush = new THREE.Mesh(shrubCardGeo, idx % 2 === 0 ? foliageDarkMat : foliageBrightMat);
    bush.position.set(sx, 1.15 * sc, sz);
    bush.scale.set(sc * 1.15, sc * 1.35, sc * 1.15);
    bush.rotation.y = idx * 0.85;
    colonialLot.add(bush);
  });
  addItalianCypress(colonialLot, 1.85, 12.55, 7.6, 1);
  addItalianCypress(colonialLot, 2.35, 13.15, 8.6, 2);
  addItalianCypress(colonialLot, 1.65, 13.55, 6.8, 3);

  // Lot 1 Sidewalk Streetscape: Massive Staghorn-fern shade tree, 2 stone bollard seats, utility poles & wires
  addRoadsideShadeTree(colonialLot, -1.15, 9.8, {
    trunkH: 5.4,
    trunkR: 0.42,
    crownScale: 1.05,
    withStaghorn: true,
    seed: 11,
  });
  // Two square grey stone bollard seats (Photo 1 bottom-right!)
  addBox(colonialLot, 0.48, 0.48, 0.48, -1.1, 0.24, 11.7, asphaltPoolMat, true, 'ColonialStoneSeat1');
  addBox(colonialLot, 0.48, 0.48, 0.48, -1.1, 0.24, 13.0, asphaltPoolMat, true, 'ColonialStoneSeat2');

  // Utility poles + yellow Bandung street sticker + dense sagging overhead cables across Zone 1
  addCyl(colonialLot, 0.065, 0.085, 7.6, 8, -1.45, 3.8, 8.35, darkStoneTrimMat);
  addCyl(colonialLot, 0.055, 0.072, 7.4, 8, -1.25, 3.7, 11.2, silverMetalMat);
  addAtlasSign(colonialLot, 0.26, 0.34, -1.33, 2.1, 11.2, poleStickerTile);
  addOverheadCableBundle(colonialLot, -1.35, 7.8, 23.2, 4.65, 6);

  zone1.add(colonialLot);

  // -------------------------------------------------------------------------
  // LOT 2: ALMAZ FRIED CHICKEN DIPATIUKUR (lz = 13.8 .. 23.2, Photos 2, 3, 4)
  // -------------------------------------------------------------------------
  const almazLot = new THREE.Group();
  almazLot.name = 'AlmazFriedChickenDipatiukur';

  // Wide 512x512 procedural light-grey interlocking conblock forecourt w/ yellow parking bay lines (lx = 0..7.8)
  addBox(almazLot, 7.9, 0.1, 9.2, 3.95, -0.01, 18.4, conblockMat);
  // Subtle sidewalk ramp edge transition
  addBox(almazLot, 0.45, 0.08, 9.2, -0.18, -0.02, 18.4, asphaltPoolMat);

  // Left boundary wall (lz = 13.85, lx = 0.0 .. 7.8) with orange cap & "AMBIL PESANAN ONLINE DI DALAM" banner!
  addBox(almazLot, 7.8, 2.05, 0.2, 3.9, 1.025, 13.85, whiteStuccoMat, true);
  addBox(almazLot, 7.85, 0.16, 0.26, 3.9, 2.12, 13.85, almazOrangeMat);
  // White banner & red promo poster on left forecourt wall (Photos 2 & 3 left!)
  addAtlasSign(almazLot, 1.05, 1.25, 5.2, 1.22, 13.98, almazOnlineBannerTile, 0);
  addAtlasSign(almazLot, 1.15, 0.82, 6.45, 1.25, 13.98, almazPromoCollabTile, 0);
  // Electric meter box near left storefront jamb (Photo 3!)
  addBox(almazLot, 0.26, 0.56, 0.38, 7.65, 1.65, 14.08, silverMetalMat);

  // Right boundary wall (lz = 22.8, lx = 1.6 .. 8.2) separating Almaz from DayTrans
  addBox(almazLot, 6.8, 2.1, 0.22, 5.0, 1.05, 22.75, whiteStuccoMat);
  addBox(almazLot, 6.85, 0.16, 0.28, 5.0, 2.16, 22.75, almazOrangeMat);

  // === ALMAZ ORANGE-AND-WHITE STOREFRONT (lx = 7.8 .. 13.8, lz = 13.8 .. 21.8) ===
  const sfFrontX = 7.8;
  const sfDepth = 6.0;
  const sfCenterX = sfFrontX + sfDepth * 0.5; // 10.8

  // Main rear building volume behind the 3 articulated bays
  addBox(almazLot, sfDepth - 1.2, 4.15, 8.0, sfCenterX + 0.6, 2.075, 17.8, whiteStuccoMat, true, 'AlmazMainBody');
  // Recessed interior dark backdrop for open pickup alcove & waiting porch
  addBox(almazLot, 0.2, 3.2, 7.8, sfFrontX + 1.45, 1.6, 17.8, darkStoneTrimMat);

  // --- Bay 2A: Left Wing (lz = 13.8 .. 15.6) ---
  // Orange fascia "Fried Chicken • The Taste of Middle East"
  addBox(almazLot, 0.45, 0.96, 1.82, sfFrontX + 0.15, 3.42, 14.7, almazOrangeMat, true);
  addAtlasSign(almazLot, 1.76, 0.88, sfFrontX - 0.09, 3.42, 14.7, almazLeftFasciaTile);
  // Left orange pillar & recessed orange side wall of pickup alcove
  addBox(almazLot, 0.42, 2.95, 0.36, sfFrontX + 0.18, 1.475, 14.02, almazOrangeMat, true);
  addBox(almazLot, 1.4, 2.95, 0.18, sfFrontX + 0.85, 1.475, 14.1, almazOrangeMat);
  addBox(almazLot, 1.5, 0.16, 1.8, sfFrontX + 0.78, 2.92, 14.7, whiteStuccoMat);

  // --- Bay 2B: Center Pointed-Arch Islamic Geometric Gable Bay (lz = 15.6 .. 18.8) ---
  const gableCenterZ = 17.2;
  const gableSpanZ = 3.22;
  // Extruded pointed-arch gable clad in 512x512 orange-and-white Islamic star latticework!
  const archGableGeo = trackGeo(createPointedArchGableGeometry(gableSpanZ, 0.95, 0.98, 0.42));
  const archGableMesh = new THREE.Mesh(archGableGeo, islamicLatticeMat);
  archGableMesh.name = 'AlmazPointedArchGable';
  archGableMesh.position.set(sfFrontX + 0.1, 3.05, gableCenterZ);
  archGableMesh.castShadow = true;
  archGableMesh.receiveShadow = true;
  almazLot.add(archGableMesh);

  // Crisp white coping trim framing base & sides of the gable
  addBox(almazLot, 0.48, 0.1, gableSpanZ + 0.1, sfFrontX + 0.1, 3.02, gableCenterZ, whiteStuccoMat);
  addBox(almazLot, 0.48, 0.98, 0.1, sfFrontX + 0.1, 3.52, gableCenterZ - gableSpanZ * 0.5, whiteStuccoMat);
  addBox(almazLot, 0.48, 0.98, 0.1, sfFrontX + 0.1, 3.52, gableCenterZ + gableSpanZ * 0.5, whiteStuccoMat);

  // Central tall projecting orange crown emblem tablet "ALMAZ / الماز / DIPATIUKUR" (Photos 2 & 3!)
  addBox(almazLot, 0.24, 1.72, 0.94, sfFrontX - 0.16, 3.92, gableCenterZ, almazOrangeMat, true);
  addAtlasSign(almazLot, 0.88, 1.66, sfFrontX - 0.29, 3.92, gableCenterZ, almazCrownEmblemTile);

  // Recessed waiting verandah below gable: dark charcoal stone base plinth, orange rail, mullioned glass window
  addBox(almazLot, 0.95, 0.88, 3.1, sfFrontX + 0.88, 0.44, gableCenterZ, darkStoneTrimMat);
  addBox(almazLot, 1.0, 0.08, 3.12, sfFrontX + 0.86, 0.92, gableCenterZ, almazOrangeMat);
  addBox(almazLot, 0.16, 1.35, 1.45, sfFrontX + 1.15, 1.65, gableCenterZ + 0.65, reflectiveGlassMat);
  addBox(almazLot, 0.22, 2.95, 0.24, sfFrontX + 0.16, 1.475, 15.68, almazOrangeMat);
  addBox(almazLot, 0.22, 2.95, 0.24, sfFrontX + 0.16, 1.475, 18.72, almazOrangeMat);

  // Two hanging promo banners across center bay eaves (Photo 3!)
  addAtlasSign(almazLot, 1.48, 0.78, sfFrontX - 0.06, 2.48, 16.42, almazPromoCollabTile);
  addAtlasSign(almazLot, 1.46, 0.78, sfFrontX - 0.06, 2.48, 17.98, almazPromoBerduaTile);

  // Vertical blue/white rollup standee at left center pillar (Photo 3!)
  addBox(almazLot, 0.08, 1.56, 0.62, sfFrontX - 0.18, 0.8, 15.86, silverMetalMat);
  addAtlasSign(almazLot, 0.58, 1.48, sfFrontX - 0.23, 0.82, 15.86, almazRollupTile);

  // 4 Iconic Orange Plastic Monobloc Chairs lined up along the dark plinth (Photo 3!)
  addOrangePlasticChair(almazLot, sfFrontX + 0.22, 16.45, 0.05);
  addOrangePlasticChair(almazLot, sfFrontX + 0.22, 16.95, -0.04);
  addOrangePlasticChair(almazLot, sfFrontX + 0.22, 17.45, 0.08);
  addOrangePlasticChair(almazLot, sfFrontX + 0.12, 18.22, -0.18);

  // --- Bay 2C: Right Wing ("Ayam Goreng Saudi No.1 di Indonesia" + Double Glass Entry, lz = 18.8 .. 21.8) ---
  addBox(almazLot, 0.45, 0.96, 3.04, sfFrontX + 0.15, 3.42, 20.32, almazOrangeMat, true);
  addAtlasSign(almazLot, 2.96, 0.88, sfFrontX - 0.09, 3.42, 20.32, almazRightFasciaTile);

  // Sturdy white-trimmed orange entrance piers flanking the double glass doors (Photo 3!)
  addBox(almazLot, 0.44, 2.86, 0.56, sfFrontX + 0.12, 1.52, 19.08, almazOrangeMat, true);
  addBox(almazLot, 0.48, 0.06, 0.62, sfFrontX + 0.12, 2.95, 19.08, whiteStuccoMat);
  addBox(almazLot, 0.44, 2.86, 0.56, sfFrontX + 0.12, 1.52, 20.86, almazOrangeMat, true);
  addBox(almazLot, 0.48, 0.06, 0.62, sfFrontX + 0.12, 2.95, 20.86, whiteStuccoMat);

  // Cream lintel with Arabic "أهلا وسهلا" welcome header & recessed double glass entrance doors
  addAtlasSign(almazLot, 1.24, 0.36, sfFrontX + 0.36, 2.74, 19.97, almazAhlanHeaderTile);
  // Silver aluminum door frame + 2 reflective glass leaves + twin circular orange door decals
  addBox(almazLot, 0.14, 2.38, 1.28, sfFrontX + 0.55, 1.38, 19.97, silverMetalMat);
  addBox(almazLot, 0.16, 2.24, 0.56, sfFrontX + 0.54, 1.38, 19.66, reflectiveGlassMat);
  addBox(almazLot, 0.16, 2.24, 0.56, sfFrontX + 0.54, 1.38, 20.28, reflectiveGlassMat);
  addAtlasSign(almazLot, 0.42, 0.42, sfFrontX + 0.44, 1.48, 19.66, almazDoorDecalTile);
  addAtlasSign(almazLot, 0.42, 0.42, sfFrontX + 0.44, 1.48, 20.28, almazDoorDecalTile);
  // Twin terracotta-orange concrete entrance steps (Photo 3!)
  addBox(almazLot, 0.82, 0.16, 1.62, sfFrontX + 0.18, 0.08, 19.97, almazOrangeMat);
  addBox(almazLot, 0.54, 0.14, 1.38, sfFrontX + 0.34, 0.21, 19.97, asphaltPoolMat);

  // Right side window bay w/ "No. 97" house number plaque & Green Wheeled Municipal Dumpster Bin (Photo 3!)
  addBox(almazLot, 0.42, 2.95, 0.72, sfFrontX + 0.18, 1.475, 21.48, almazOrangeMat);
  addBox(almazLot, 0.46, 0.96, 0.56, sfFrontX + 0.16, 2.02, 21.48, reflectiveGlassMat);
  addAtlasSign(almazLot, 0.28, 0.28, sfFrontX - 0.08, 2.12, 21.48, almazNo97Tile);

  // Green Wheeled Municipal Dumpster Bin (660L wheelie bin, Photo 3 bottom-right!)
  const binGroup = new THREE.Group();
  binGroup.position.set(sfFrontX - 0.42, 0, 21.38);
  addBox(binGroup, 0.68, 0.96, 0.96, 0, 0.62, 0, greenAccentMat, true, 'AlmazGreenDumpster');
  addBox(binGroup, 0.74, 0.12, 1.02, 0, 1.14, 0, greenAccentMat);
  addBox(binGroup, 0.72, 0.08, 1.0, 0, 0.96, 0, darkStoneTrimMat);
  for (const bx of [-0.24, 0.24]) {
    for (const bz of [-0.36, 0.36]) {
      const wheel = addCyl(binGroup, 0.1, 0.1, 0.06, 8, bx, 0.1, bz, darkStoneTrimMat);
      wheel.rotation.x = Math.PI / 2;
    }
  }
  almazLot.add(binGroup);

  // Weathered brown clay hipped tile roof rising behind the modern orange parapet (Photo 2!)
  const almazMainRoof = new THREE.Mesh(
    trackGeo(createHippedRoofGeometry(5.6, 5.4, 2.15, 1.8, 0.46)),
    terracottaRoofMat
  );
  almazMainRoof.position.set(sfCenterX + 0.5, 4.12, 17.2);
  almazMainRoof.castShadow = true;
  almazMainRoof.receiveShadow = true;
  almazLot.add(almazMainRoof);

  const almazRightRoof = new THREE.Mesh(
    trackGeo(createHippedRoofGeometry(4.8, 3.6, 1.75, 0.85, 0.46)),
    terracottaRoofMat
  );
  almazRightRoof.position.set(sfCenterX + 0.2, 4.02, 20.1);
  almazRightRoof.castShadow = true;
  almazLot.add(almazRightRoof);

  // Tall slender Italian Cypress trees flanking the right edge of Almaz (Photos 2, 4, 5!)
  addItalianCypress(almazLot, 7.2, 22.1, 9.2, 4);
  addItalianCypress(almazLot, 9.4, 21.75, 8.5, 5);
  addItalianCypress(almazLot, 11.2, 21.5, 7.9, 6);

  // Iconic Tall Almaz Orange/Brown Pylon Sign at Right Forecourt Corner (lx = 1.2, lz = 22.35, Photos 2, 4, 5!)
  const pylon = new THREE.Group();
  pylon.name = 'AlmazPylonSign';
  pylon.position.set(1.2, 0, 22.35);
  // Concrete plinth + square orange steel mast
  addBox(pylon, 0.58, 0.28, 0.58, 0, 0.14, 0, asphaltPoolMat);
  addBox(pylon, 0.22, 4.95, 0.22, 0, 2.65, 0, almazOrangeMat, true);
  // Top die-cut Crown + ALMAZ FRIED CHICKEN lightbox (y = 3.55 .. 5.25m, faces both directions along road!)
  addBox(pylon, 1.16, 1.65, 0.34, 0, 4.4, 0, almazOrangeMat, true);
  addAtlasSign(pylon, 1.1, 1.58, 0, 4.4, -0.18, almazPylonTopTile, Math.PI);
  addAtlasSign(pylon, 1.1, 1.58, 0, 4.4, 0.18, almazPylonTopTile, 0);
  // Middle white lightbox "Ayam Goreng Saudi No.1 untuk Semua" (y = 2.62 .. 3.30m)
  addBox(pylon, 1.38, 0.64, 0.3, 0, 2.96, 0, whiteStuccoMat, true);
  addAtlasSign(pylon, 1.32, 0.58, 0, 2.96, -0.16, almazPylonMidTile, Math.PI);
  addAtlasSign(pylon, 1.32, 0.58, 0, 2.96, 0.16, almazPylonMidTile, 0);
  // Lower white operating hours lightbox "09.00-22.00 / 08.00-23.00" (y = 1.92 .. 2.48m)
  addBox(pylon, 1.02, 0.52, 0.26, 0, 2.2, 0, whiteStuccoMat);
  addAtlasSign(pylon, 0.96, 0.46, 0, 2.2, -0.14, almazPylonHoursTile, Math.PI);
  addAtlasSign(pylon, 0.96, 0.46, 0, 2.2, 0.14, almazPylonHoursTile, 0);
  almazLot.add(pylon);

  // Left Sidewalk Staghorn-Fern Tree + Orange/White Traffic Cone + Center Pole (Photo 2!)
  addRoadsideShadeTree(almazLot, -1.05, 14.35, {
    trunkH: 5.5,
    trunkR: 0.44,
    crownScale: 1.08,
    withStaghorn: true,
    seed: 22,
  });
  // Orange/white safety traffic cone on sidewalk edge (Photo 2 bottom-left!)
  const cone = new THREE.Group();
  cone.position.set(-1.62, 0, 15.05);
  addBox(cone, 0.34, 0.05, 0.34, 0, 0.025, 0, darkStoneTrimMat);
  const coneBody = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.135, 0.62, 10)), almazOrangeMat);
  coneBody.position.y = 0.35;
  cone.add(coneBody);
  const coneBand = addCyl(cone, 0.06, 0.09, 0.13, 10, 0, 0.42, 0, whiteStuccoMat);
  coneBand.castShadow = false;
  almazLot.add(cone);

  // Slender foreground utility pole in front of Almaz forecourt (Photo 2 center!)
  addCyl(almazLot, 0.055, 0.075, 7.6, 8, -0.42, 3.8, 17.65, silverMetalMat);

  zone1.add(almazLot);

  // 2 Realistic Parked Customer Bike Slots DIRECTLY parented to zone1 (clear of yellow bays & driveway!)
  addBikeSlot(zone1, 2.35, 14.95, -Math.PI * 0.35, 'MATIC', 0x1e293b, 0.08);
  addBikeSlot(zone1, 1.9, 20.85, -Math.PI * 0.62, 'SCOOPY_RETRO', 0x0f172a, -0.07);

  // =========================================================================
  // ZONE 2: SEGMENT 2 (DU_CURVE_N1 -> DU_CURVE_N2)
  //   Lot 3: DayTrans Shuttle Pool w/ 3 Red Toyota HiAce Vans (lz = 1.5 .. 13.5)
  //   Lot 4: Warung Kopi Abah & Gerobak Siomay/Batagor (lz = 13.5 .. 17.5)
  //   Strictly lz <= 17.45 so ZERO overlap with Circle K starting at s2 = 17.5m!
  // =========================================================================
  const seg2 = computeInnerSegmentFrame(DU_CURVE_N1, DU_CURVE_N2, INNER_SIDEWALK_LAT);
  const zone2 = new THREE.Group();
  zone2.name = 'DayTransKopiAbahSegment2';
  zone2.position.set(seg2.originX, GROUND_Y, seg2.originZ);
  zone2.rotation.y = seg2.rotY;
  group.add(zone2);

  // -------------------------------------------------------------------------
  // LOT 3: DAYTRANS SHUTTLE POOL (lz = 1.5 .. 13.5, Photos 4, 5, 6)
  // -------------------------------------------------------------------------
  const dayTransLot = new THREE.Group();
  dayTransLot.name = 'DayTransShuttlePool';

  // Join the forecourts at the shared bend while keeping the shuttle entrance open.
  addBox(almazLot, 11.2, 0.1, 1.4, 5.6, -0.015, 23.7, asphaltPoolMat);
  addBox(dayTransLot, 11.2, 0.1, 13.5, 5.6, -0.015, 6.75, asphaltPoolMat);
  addBox(almazLot, 5.8, 4.8, 1.4, 11.7, 2.4, 23.7, whiteStuccoMat, true);
  addBox(dayTransLot, 4.2, 4.8, 3.7, 12.9, 2.4, 1.85, whiteStuccoMat, true);

  // White adjacent masonry wall wing on left of DayTrans facade (Photo 5 left!)
  addBox(dayTransLot, 4.2, 5.3, 1.1, 12.9, 2.65, 4.25, whiteStuccoMat, true);

  // Tall Bright-Red Vertical Corrugated Steel DayTrans Building (lx = 10.8 .. 17.2, lz = 4.8 .. 13.4, h = 6.2m)
  const dtFrontX = 10.8;
  const dtDepth = 6.4;
  const dtCenterX = dtFrontX + dtDepth * 0.5;
  const dtSpanZ = 8.6;
  const dtCenterZ = 9.1;

  // Main back & side structural building mass
  addBox(dayTransLot, dtDepth, 6.15, dtSpanZ, dtCenterX, 3.075, dtCenterZ, whiteStuccoMat, true, 'DayTransMainBuilding');
  // Ground floor recessed dark-glass shuttle waiting lounge & customer counter (y = 0 .. 3.15m)
  addBox(dayTransLot, 0.3, 3.1, dtSpanZ - 0.3, dtFrontX - 0.02, 1.55, dtCenterZ, reflectiveGlassMat);
  // Dark-charcoal aluminum structural mullions dividing the glass waiting room (Photo 6 bottom!)
  for (let mz = 5.1; mz <= 13.1; mz += 1.6) {
    addBox(dayTransLot, 0.18, 3.12, 0.12, dtFrontX - 0.14, 1.56, mz, darkStoneTrimMat);
  }
  addBox(dayTransLot, 0.18, 0.12, dtSpanZ, dtFrontX - 0.14, 2.45, dtCenterZ, darkStoneTrimMat);

  // Full-width crisp white fascia "TENANG! DAYTRANS SUDAH DISINI!" (y = 3.15 .. 3.68m, Photos 5 & 6!)
  addBox(dayTransLot, 0.42, 0.56, dtSpanZ + 0.12, dtFrontX - 0.08, 3.42, dtCenterZ, whiteStuccoMat, true);
  addAtlasSign(dayTransLot, dtSpanZ, 0.5, dtFrontX - 0.3, 3.42, dtCenterZ, dayTransFasciaTile);

  // Tall Bright-Red Vertical Corrugated Steel Upper Facade (y = 3.68 .. 6.2m, Photos 5 & 6!)
  addBox(
    dayTransLot,
    0.36,
    2.54,
    dtSpanZ + 0.12,
    dtFrontX - 0.05,
    4.95,
    dtCenterZ,
    dayTransRedCorrugatedMat,
    true,
    'DayTransRedCorrugatedFacade'
  );
  // Huge white brush-script "DayTrans" + raised red plaque "SHUTTLE • TRAVEL • COURIER"
  addAtlasSign(dayTransLot, 5.4, 2.28, dtFrontX - 0.24, 4.98, dtCenterZ, dayTransMainSignTile);
  // Thin dark top flashing cornice along roof parapet
  addBox(dayTransLot, 0.46, 0.12, dtSpanZ + 0.22, dtFrontX - 0.05, 6.24, dtCenterZ, darkStoneTrimMat);

  // Protruding Round Red "DayTrans" Hanging Signboard on Left Street Corner (lx = 0.9, lz = 2.4, Photos 4 & 5!)
  const roundSign = new THREE.Group();
  roundSign.name = 'DayTransRoundSignboard';
  roundSign.position.set(0.9, 0, 2.4);
  addCyl(roundSign, 0.06, 0.075, 4.2, 8, 0, 2.1, 0, darkStoneTrimMat);
  addBox(roundSign, 0.65, 0.08, 0.08, -0.32, 3.35, 0, darkStoneTrimMat);
  // Red cylindrical sign housing
  const discHousing = addCyl(roundSign, 0.62, 0.62, 0.22, 18, -0.58, 3.35, 0, dayTransVanRedMat, true);
  discHousing.rotation.x = Math.PI / 2;
  // Circular DayTrans artwork on both faces (true circular disc matching housing, facing road approaches along Z!)
  addAtlasDiscSign(roundSign, 0.59, -0.58, 3.35, -0.115, dayTransRoundSignTile, Math.PI);
  addAtlasDiscSign(roundSign, 0.59, -0.58, 3.35, 0.115, dayTransRoundSignTile, 0);
  dayTransLot.add(roundSign);

  // 3 Custom-Detailed Bright-Red DayTrans Toyota HiAce Shuttle Vans parked nose-out/angled in the pool!
  addDayTransHiAceVan(dayTransLot, 6.8, 4.9, 0.14, 'DayTransHiAceVan_1');
  addDayTransHiAceVan(dayTransLot, 6.1, 7.9, 0.06, 'DayTransHiAceVan_2');
  addDayTransHiAceVan(dayTransLot, 5.2, 11.15, -0.08, 'DayTransHiAceVan_3');

  // Leafy roadside shade tree between DayTrans exit & Warung Kopi Abah (Photos 5 & 7 left!)
  addRoadsideShadeTree(dayTransLot, -1.02, 12.95, {
    trunkH: 4.3,
    trunkR: 0.28,
    crownScale: 0.88,
    withStaghorn: false,
    seed: 33,
    planterSize: [0.86, 1.05],
  });

  // Utility poles & bundled overhead black cables across Zone 2 (lz = 1.5 .. 17.4)
  addCyl(dayTransLot, 0.06, 0.078, 7.5, 8, -1.35, 3.75, 2.15, silverMetalMat);
  addCyl(dayTransLot, 0.055, 0.072, 7.4, 8, -1.35, 3.7, 13.25, darkStoneTrimMat);
  addOverheadCableBundle(dayTransLot, -1.32, 1.5, 17.45, 4.65, 5);

  zone2.add(dayTransLot);

  // -------------------------------------------------------------------------
  // LOT 4: WARUNG KOPI ABAH & GEROBAK SIOMAY/BATAGOR (lz = 13.5 .. 17.5, Photo 7)
  // -------------------------------------------------------------------------
  const warungLot = new THREE.Group();
  warungLot.name = 'WarungKopiAbahAndGerobak';

  // Paved apron & rustic concrete/stone curb step under Warung Kopi Abah (lz = 13.55 .. 17.45)
  addBox(warungLot, 9.6, 0.1, 3.9, 4.8, -0.015, 15.5, asphaltPoolMat);
  addBox(warungLot, 3.7, 0.18, 2.65, 2.45, 0.09, 14.95, asphaltPoolMat, true);

  // Shaded corrugated alley canopy & back wall behind the warung (Photo 7 background!)
  addBox(warungLot, 4.8, 3.1, 3.8, 7.1, 1.55, 15.55, whiteStuccoMat);
  const backAwning = addBox(warungLot, 4.4, 0.08, 3.75, 4.9, 2.95, 15.55, asbestosRoofMat);
  backAwning.rotation.z = 0.14;

  // === WARUNG KOPI ABAH STALL (lx = 0.65 .. 4.35, lz = 13.65 .. 16.2) ===
  // Rustic dark-wood lower counter walls & interior back wall
  addBox(warungLot, 0.14, 1.06, 2.48, 0.82, 0.71, 14.92, warmWoodMat, true, 'WarungKopiAbahCounter');
  addBox(warungLot, 3.4, 1.06, 0.14, 2.52, 0.71, 13.72, warmWoodMat);
  addBox(warungLot, 3.4, 2.35, 0.14, 2.52, 1.35, 16.12, warmWoodMat);
  addBox(warungLot, 0.16, 2.4, 2.48, 4.22, 1.38, 14.92, darkStoneTrimMat);
  // Countertop ledge
  addBox(warungLot, 0.56, 0.06, 2.52, 1.05, 1.25, 14.92, warmWoodMat);

  // 4 slender steel/wood roof support posts
  for (const px of [0.78, 4.18]) {
    for (const pz of [13.72, 16.12]) {
      addBox(warungLot, 0.08, 2.35, 0.08, px, 1.36, pz, silverMetalMat);
    }
  }

  // Sloped weathered corrugated asbestos roof overhanging front sidewalk (Photo 7!)
  const warungRoof = addBox(warungLot, 4.25, 0.09, 2.9, 2.4, 2.66, 14.92, asbestosRoofMat, true, 'WarungKopiAbahRoof');
  warungRoof.rotation.z = 0.16;
  // White cloth eaves awning valance along front edge
  addBox(warungLot, 0.06, 0.34, 1.65, 0.45, 2.22, 15.25, whiteStuccoMat);

  // Iconic "WARUNG KOPI ABAH" cream-and-brown banner prominently hung on left front corner (Photo 7!)
  addBox(warungLot, 0.06, 0.78, 1.48, 0.58, 2.02, 14.32, warmWoodMat);
  addAtlasSign(warungLot, 1.44, 0.74, 0.54, 2.02, 14.32, warungKopiAbahTile);

  // Aluminum-and-glass snack & drink display showcase cabinet ("etalase") on right counter (Photo 7!)
  addBox(warungLot, 0.48, 0.72, 0.92, 0.96, 1.64, 15.48, reflectiveGlassMat);
  addBox(warungLot, 0.52, 0.05, 0.96, 0.96, 2.01, 15.48, silverMetalMat);
  addBox(warungLot, 0.52, 0.05, 0.96, 0.96, 1.64, 15.48, silverMetalMat);
  addBox(warungLot, 0.52, 0.05, 0.96, 0.96, 1.28, 15.48, silverMetalMat);

  // Blue plastic cooler box at left front corner of counter (Photo 7!)
  addBox(warungLot, 0.38, 0.42, 0.48, 0.74, 0.39, 13.95, darkStoneTrimMat);
  addAtlasSign(warungLot, 0.46, 0.4, 0.54, 0.39, 13.95, coolerBlueTile);
  addAtlasSign(warungLot, 0.36, 0.4, 0.74, 0.39, 13.7, coolerBlueTile, Math.PI);

  // Two plastic stools in front of the warung right side (Photo 7!)
  for (const sz of [15.58, 16.06]) {
    addBox(warungLot, 0.32, 0.05, 0.32, 0.25, 0.44, sz, whiteStuccoMat);
    for (const sx of [-0.12, 0.12]) {
      for (const szo of [-0.12, 0.12]) {
        addBox(warungLot, 0.035, 0.44, 0.035, 0.25 + sx, 0.22, sz + szo, whiteStuccoMat);
      }
    }
  }

  // Leaning Acoustic Guitar resting against the right front wooden counter wall (iconic Photo 7 detail!)
  const guitar = new THREE.Group();
  guitar.name = 'WarungAcousticGuitar';
  guitar.position.set(0.56, 0.18, 15.16);
  guitar.rotation.z = -0.14;
  guitar.rotation.y = 0.24;
  // Lower & upper acoustic body bouts + sound hole
  const lowerBout = addCyl(guitar, 0.19, 0.19, 0.1, 10, 0, 0.2, 0, warmWoodMat);
  lowerBout.rotation.z = Math.PI / 2;
  const upperBout = addCyl(guitar, 0.14, 0.14, 0.1, 10, 0, 0.42, 0, warmWoodMat);
  upperBout.rotation.z = Math.PI / 2;
  const soundHole = addCyl(guitar, 0.055, 0.055, 0.11, 8, -0.005, 0.34, 0, darkStoneTrimMat);
  soundHole.rotation.z = Math.PI / 2;
  // Neck & headstock
  addBox(guitar, 0.035, 0.48, 0.055, 0, 0.74, 0, darkStoneTrimMat);
  addBox(guitar, 0.04, 0.14, 0.085, 0, 1.02, 0, warmWoodMat);
  warungLot.add(guitar);

  // === GEROBAK SIOMAY / BATAGOR PUSHCART (lx = -0.15, lz = 16.82, Photo 7 right!) ===
  const gerobak = new THREE.Group();
  gerobak.name = 'GerobakSiomayBatagor';
  gerobak.position.set(-0.15, 0, 16.82);
  gerobak.rotation.y = -0.06;

  // Lower galvanized silver sheet-metal cart body (y = 0.42 .. 1.24m)
  addBox(gerobak, 0.74, 0.82, 1.12, 0, 0.83, 0, silverMetalMat, true);
  // Upper warm-wood framed glass display cabinet (y = 1.24 .. 1.88m)
  addBox(gerobak, 0.7, 0.64, 0.76, 0, 1.56, 0.14, reflectiveGlassMat);
  // Warm wood cabinet corner frame rails
  for (const gx of [-0.34, 0.34]) {
    for (const gz of [-0.24, 0.52]) {
      addBox(gerobak, 0.06, 0.68, 0.06, gx, 1.56, gz, warmWoodMat);
    }
  }
  addBox(gerobak, 0.74, 0.06, 1.14, 0, 1.24, 0, warmWoodMat);
  addBox(gerobak, 0.74, 0.06, 1.14, 0, 1.9, 0, warmWoodMat);
  // SIOMAY / BATAGOR display signboard on road-facing glass
  addAtlasSign(gerobak, 0.68, 0.42, -0.365, 1.56, 0.14, gerobakSiomayTile);

  // Stainless steel Siomay steamer pot ("dandang") on left cart shelf
  addCyl(gerobak, 0.16, 0.15, 0.34, 10, 0, 1.42, -0.36, silverMetalMat);
  addCyl(gerobak, 0.17, 0.17, 0.04, 10, 0, 1.6, -0.36, silverMetalMat);

  // Sloped overhanging corrugated cart roof + iconic red-and-white striped awning lip (Photo 7!)
  const cartRoof = addBox(gerobak, 1.18, 0.05, 1.42, -0.06, 2.04, 0, asbestosRoofMat, true);
  cartRoof.rotation.z = 0.18;
  addAtlasSign(gerobak, 1.4, 0.16, -0.64, 1.88, 0, gerobakAwningStripeTile);

  // Two large spoked cart wheels on main axle + front swivel caster wheel + push bars
  for (const wx of [-0.42, 0.42]) {
    const wheelRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.35, 0.032, 6, 16)), darkStoneTrimMat);
    wheelRim.position.set(wx, 0.36, 0.22);
    wheelRim.rotation.y = Math.PI / 2;
    gerobak.add(wheelRim);
    // Cross spokes
    addBox(gerobak, 0.02, 0.68, 0.025, wx, 0.36, 0.22, silverMetalMat);
    addBox(gerobak, 0.02, 0.025, 0.68, wx, 0.36, 0.22, silverMetalMat);
  }
  const frontCaster = addCyl(gerobak, 0.14, 0.14, 0.06, 10, 0, 0.14, -0.52, darkStoneTrimMat);
  frontCaster.rotation.z = Math.PI / 2;
  // Steel front rack holding the iconic Bright-Green 3kg Pertamina "Gas Melon" LPG Canister (Photo 7!)
  addBox(gerobak, 0.44, 0.04, 0.44, 0, 0.4, -0.44, darkStoneTrimMat);
  addCyl(gerobak, 0.135, 0.135, 0.28, 12, 0, 0.56, -0.44, greenAccentMat);
  addCyl(gerobak, 0.07, 0.135, 0.06, 12, 0, 0.72, -0.44, greenAccentMat);
  addCyl(gerobak, 0.055, 0.055, 0.05, 8, 0, 0.77, -0.44, silverMetalMat);

  warungLot.add(gerobak);

  // Slender leafy roadside shade tree rising right beside the gerobak (Photo 7 right!)
  // Compact 0.64 x 0.72m planter spans lx:[-1.56,-0.92] (clears gerobak wheel at -0.57) & lz:[16.72,17.44] (< 17.5m)
  addRoadsideShadeTree(warungLot, -1.24, 17.08, {
    trunkH: 4.1,
    trunkR: 0.2,
    crownScale: 0.76,
    withStaghorn: false,
    seed: 44,
    planterSize: [0.64, 0.72],
  });

  zone2.add(warungLot);

  // Finalize single shared sign atlas
  signAtlas.finalize();

  fitSimpangDagoFrontage(zone1, 'DU_KAMPUS_N', 'DU_CURVE_N1', carSlots, bikeSlots, geometries, shuttles);
  fitSimpangDagoFrontage(zone2, 'DU_CURVE_N1', 'DU_CURVE_N2', carSlots, bikeSlots, geometries, shuttles);
  const cullZones: NorthToBetuahCullZone[] = [
    { group: zone1, minZ: 74, maxZ: 120, name: 'AlmazHeritageSegment1' },
    { group: zone2, minZ: 96, maxZ: 150, name: 'DayTransKopiAbahSegment2' },
  ];

  const dispose = () => {
    signAtlas.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group,
    carSlots,
    bikeSlots,
    cullZones,
    dispose,
    signAtlasOverflow: signAtlas.hasOverflowed(),
  };
}
