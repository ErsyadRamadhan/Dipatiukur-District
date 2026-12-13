import * as THREE from 'three';
import {
  createBotanicalFoliageMaterial,
  createBotanicalLeafClusterTexture,
  createCrossedBotanicalCardGeometry,
  createLinearBumpTexture,
  createReflectiveWindowTexture,
} from './CourtyardVisualAssets';
import { DIPATI_UKUR_SHIFT_X, KAMPUS_DAGO_FRONT_SHIFT_Z } from './labLayout';
import { createSignAtlas } from './signAtlas';

export interface KampusDagoSouthSideOptions {
  groundY: number;
  swY: number;
  renderer?: THREE.WebGLRenderer;
}

export interface KampusDagoSouthSideResult {
  group: THREE.Group;
  dispose: () => void;
  signAtlasOverflow: boolean;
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
 * Builds a clean, watertight 6-vertex colonial hipped roof (limasan) BufferGeometry
 * with real-world proportional tile UVs so clay roof tiles never stretch.
 */
function createHippedRoofGeometry(
  widthX: number,
  depthZ: number,
  heightY: number,
  ridgeLenZ: number,
  uvScale = 0.42
): THREE.BufferGeometry {
  const hx = widthX * 0.5;
  const hz = depthZ * 0.5;
  const rz = Math.max(0.05, Math.min(hz - 0.15, ridgeLenZ * 0.5));

  // Base corners (y = 0) and 2 ridge endpoints (y = heightY)
  const bl: [number, number, number] = [-hx, 0, -hz]; // NW
  const br: [number, number, number] = [hx, 0, -hz];  // NE
  const fr: [number, number, number] = [hx, 0, hz];   // SE
  const fl: [number, number, number] = [-hx, 0, hz];  // SW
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

  // West slope (-X, facing Jl. Dipati Ukur): fl -> bl -> rn -> rs (outward normal -X, +Y)
  pushTri(
    fl,
    bl,
    rn,
    [0, 0],
    [depthZ * uvScale, 0],
    [(hz + rz) * uvScale, slopeX * uvScale]
  );
  pushTri(
    fl,
    rn,
    rs,
    [0, 0],
    [(hz + rz) * uvScale, slopeX * uvScale],
    [(hz - rz) * uvScale, slopeX * uvScale]
  );

  // East slope (+X): br -> fr -> rs -> rn (outward normal +X, +Y)
  pushTri(
    br,
    fr,
    rs,
    [0, 0],
    [depthZ * uvScale, 0],
    [(hz + rz) * uvScale, slopeX * uvScale]
  );
  pushTri(
    br,
    rs,
    rn,
    [0, 0],
    [(hz + rz) * uvScale, slopeX * uvScale],
    [(hz - rz) * uvScale, slopeX * uvScale]
  );

  // North hip triangle (-Z): bl -> br -> rn
  pushTri(
    bl,
    br,
    rn,
    [0, 0],
    [widthX * uvScale, 0],
    [hx * uvScale, slopeZ * uvScale]
  );

  // South hip triangle (+Z): fr -> fl -> rs
  pushTri(
    fr,
    fl,
    rs,
    [0, 0],
    [widthX * uvScale, 0],
    [hx * uvScale, slopeZ * uvScale]
  );

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 1:1 Photorealistic Colonial Heritage Villa Compound immediately South of UNIKOM Kampus Dago
 * along Jl. Dipati Ukur East side (z = 58.6 + KZ .. 84.5 + KZ, x = -29.5 + DIPATI_UKUR_SHIFT_X .. -10.0).
 * Matches Photos 2 & 3: black-and-white natural mosaic stone plinth, white dado wall,
 * ornate white wrought-iron fence panels, green-tiled pillar planter boxes, colonial red-terracotta
 * hipped-roof villa with red-and-white independence bunting & Indonesian flag, South red-tiled gazebo,
 * 2 massive Angsana shade trees with Staghorn Ferns, stone bollard seats, street poles, traffic cones,
 * and orange water-filled chevron road barriers.
 */
export function buildKampusDagoSouthSideVilla(
  options: KampusDagoSouthSideOptions
): KampusDagoSouthSideResult {
  const GROUND_Y = options.groundY;
  const SW_Y = options.swY;
  const SX = DIPATI_UKUR_SHIFT_X;
  const KZ = KAMPUS_DAGO_FRONT_SHIFT_Z;
  const maxAniso = options.renderer
    ? Math.min(8, options.renderer.capabilities.getMaxAnisotropy())
    : 4;

  const group = new THREE.Group();
  group.name = 'KampusDagoSouthSideVilla';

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

  // =========================================================================
  // 1. PROCEDURAL TEXTURES & SHARED MATERIALS (<= 22 materials total!)
  // =========================================================================

  // 512x512 Black-and-white natural mosaic stone cladding ("batu tempel hitam nat putih tebal")
  const mosaicStoneTex = makeProceduralTex(
    512,
    512,
    (ctx, w, h) => {
      // Bold crisp bright-white mortar background
      ctx.fillStyle = '#eff1f4';
      ctx.fillRect(0, 0, w, h);

      // Subtle mortar cement grain
      const rng = createRng(4117);
      for (let i = 0; i < 420; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(180,185,192,0.22)' : 'rgba(255,255,255,0.35)';
        ctx.fillRect(rng() * w, rng() * h, 4 + rng() * 6, 4 + rng() * 6);
      }

      // Stratified irregular rounded black river cobbles on a jittered grid (seamless tiling!)
      const cols = 7;
      const rows = 5;
      const cellW = w / cols;
      const cellH = h / rows;

      const drawCobble = (cx: number, cy: number, rx: number, ry: number, rot: number, shade: number) => {
        const verts = 7;
        const pts: [number, number][] = [];
        for (let v = 0; v < verts; v += 1) {
          const ang = (v / verts) * Math.PI * 2 + rot;
          const jitter = 0.8 + rng() * 0.34;
          pts.push([cx + Math.cos(ang) * rx * jitter, cy + Math.sin(ang) * ry * jitter]);
        }

        const tracePoly = (ox: number, oy: number) => {
          ctx.beginPath();
          for (let i = 0; i < verts; i += 1) {
            const p0 = pts[i];
            const p1 = pts[(i + 1) % verts];
            const mx = (p0[0] + p1[0]) * 0.5 + ox;
            const my = (p0[1] + p1[1]) * 0.5 + oy;
            if (i === 0) {
              const prev = pts[verts - 1];
              ctx.moveTo((prev[0] + p0[0]) * 0.5 + ox, (prev[1] + p0[1]) * 0.5 + oy);
            }
            ctx.quadraticCurveTo(p0[0] + ox, p0[1] + oy, mx, my);
          }
          ctx.closePath();
        };

        // Wrap around canvas borders for seamless tiling
        for (const ox of [-w, 0, w]) {
          for (const oy of [-h, 0, h]) {
            if (cx + ox < -rx * 2 || cx + ox > w + rx * 2) continue;
            if (cy + oy < -ry * 2 || cy + oy > h + ry * 2) continue;

            // Thick bright-white mortar halo around each dark stone
            tracePoly(ox, oy);
            ctx.lineWidth = 10;
            ctx.strokeStyle = '#f2f4f7';
            ctx.stroke();

            // Deep charcoal/obsidian natural stone body
            const grad = ctx.createRadialGradient(
              cx + ox - rx * 0.25,
              cy + oy - ry * 0.25,
              3,
              cx + ox,
              cy + oy,
              Math.max(rx, ry) * 1.15
            );
            const hi = Math.min(72, shade + 24);
            const lo = Math.max(12, shade - 12);
            grad.addColorStop(0, `rgb(${hi},${hi + 2},${hi + 5})`);
            grad.addColorStop(0.65, `rgb(${shade},${shade + 1},${shade + 3})`);
            grad.addColorStop(1, `rgb(${lo},${lo + 1},${lo + 2})`);
            ctx.fillStyle = grad;
            ctx.fill();

            // Crisp stone edge recess shadow
            ctx.lineWidth = 2;
            ctx.strokeStyle = 'rgba(10,12,16,0.55)';
            ctx.stroke();
          }
        }
      };

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const offset = (r % 2) * cellW * 0.45;
          const cx = (c + 0.5) * cellW + offset + (rng() - 0.5) * cellW * 0.24;
          const cy = (r + 0.5) * cellH + (rng() - 0.5) * cellH * 0.22;
          const rx = cellW * (0.34 + rng() * 0.12);
          const ry = cellH * (0.32 + rng() * 0.13);
          const rot = rng() * Math.PI;
          const shade = 24 + Math.floor(rng() * 24);
          drawCobble(cx % w, cy % h, rx, ry, rot, shade);
        }
      }
    },
    2.4,
    0.72,
    true
  );
  const mosaicStoneBump = trackTex(createLinearBumpTexture(mosaicStoneTex, 2.4, 0.72, false));

  // 512x512 Ornate white wrought-iron fence lattice (alphaTest transparent!)
  // Diamond/X frieze on top & bottom + tall vertical rounded-arch spear pickets
  const wroughtIronTex = makeProceduralTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);

      const drawBar = (
        x0: number,
        y0: number,
        x1: number,
        y1: number,
        thick: number
      ) => {
        // Subtle grey depth shadow behind bar
        ctx.strokeStyle = '#9aa3ae';
        ctx.lineWidth = thick + 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x0 + 2, y0 + 2);
        ctx.lineTo(x1 + 2, y1 + 2);
        ctx.stroke();

        // Crisp white painted wrought iron
        ctx.strokeStyle = '#f3f5f8';
        ctx.lineWidth = thick;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      };

      const topFriezeY0 = 16;
      const topFriezeY1 = 96;
      const botFriezeY0 = 424;
      const botFriezeY1 = 496;

      // Outer & horizontal rails
      drawBar(0, topFriezeY0, w, topFriezeY0, 12);
      drawBar(0, topFriezeY1, w, topFriezeY1, 10);
      drawBar(0, botFriezeY0, w, botFriezeY0, 10);
      drawBar(0, botFriezeY1, w, botFriezeY1, 12);
      drawBar(8, 12, 8, h - 12, 12);
      drawBar(w - 8, 12, w - 8, h - 12, 12);

      // Diamond / X top and bottom ornamental friezes
      const xCells = 8;
      const dx = w / xCells;
      for (let i = 0; i < xCells; i += 1) {
        const x0 = i * dx;
        const x1 = (i + 1) * dx;
        // Top X
        drawBar(x0 + 4, topFriezeY0 + 6, x1 - 4, topFriezeY1 - 6, 7);
        drawBar(x1 - 4, topFriezeY0 + 6, x0 + 4, topFriezeY1 - 6, 7);
        // Bottom X
        drawBar(x0 + 4, botFriezeY0 + 6, x1 - 4, botFriezeY1 - 6, 7);
        drawBar(x1 - 4, botFriezeY0 + 6, x0 + 4, botFriezeY1 - 6, 7);
      }

      // Vertical rounded-arch spear pickets filling middle field (8 arches + central spear posts)
      for (let i = 0; i < xCells; i += 1) {
        const cx = (i + 0.5) * dx;
        const xL = i * dx + 6;
        const xR = (i + 1) * dx - 6;

        // Vertical outer picket posts
        drawBar(i * dx, topFriezeY1, i * dx, botFriezeY0, 8);
        // Central spear vertical bar
        drawBar(cx, topFriezeY1 + 14, cx, botFriezeY0, 7);

        // Tall ovoid / Gothic arch loop hugging each picket bay (iconic Photo 2 & 3 silhouette!)
        const drawArch = (ox: number, oy: number, color: string, lw: number) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(xL + ox, botFriezeY0 - 6 + oy);
          ctx.lineTo(xL + ox, topFriezeY1 + 66 + oy);
          ctx.quadraticCurveTo(xL + ox, topFriezeY1 + 14 + oy, cx + ox, topFriezeY1 + 12 + oy);
          ctx.quadraticCurveTo(xR + ox, topFriezeY1 + 14 + oy, xR + ox, topFriezeY1 + 66 + oy);
          ctx.lineTo(xR + ox, botFriezeY0 - 6 + oy);
          ctx.stroke();
        };
        drawArch(2, 2, '#9aa3ae', 9);
        drawArch(0, 0, '#f3f5f8', 7);

        // Ornamental diamond collar ring at mid-height of each arch
        ctx.strokeStyle = '#f3f5f8';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(cx, (topFriezeY1 + botFriezeY0) * 0.5, 9, 0, Math.PI * 2);
        ctx.stroke();
      }
    },
    1,
    1,
    false
  );

  // 512x512 Reddish-brown Javanese terracotta clay roof tile texture ("genteng tanah liat")
  const terracottaTex = makeProceduralTex(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(7331);
      ctx.fillStyle = '#753322';
      ctx.fillRect(0, 0, w, h);

      const cols = 12;
      const rows = 14;
      const tw = w / cols;
      const th = h / rows;

      for (let r = 0; r < rows; r += 1) {
        const y = r * th;
        for (let c = 0; c < cols; c += 1) {
          const x = c * tw;
          const v = (rng() - 0.5) * 26;
          const R = Math.max(76, Math.min(168, Math.round(134 + v)));
          const G = Math.max(32, Math.min(92, Math.round(58 + v * 0.55)));
          const B = Math.max(20, Math.min(68, Math.round(38 + v * 0.4)));

          const g = ctx.createLinearGradient(x, y, x + tw, y + th);
          g.addColorStop(0, `rgb(${Math.min(200, R + 16)},${Math.min(110, G + 10)},${Math.min(82, B + 8)})`);
          g.addColorStop(0.6, `rgb(${R},${G},${B})`);
          g.addColorStop(1, `rgb(${Math.max(40, R - 26)},${Math.max(18, G - 16)},${Math.max(12, B - 12)})`);
          ctx.fillStyle = g;
          ctx.fillRect(x, y, tw, th);

          // Curved clay tile ridge highlight & overlap groove shadow
          ctx.fillStyle = 'rgba(255, 206, 172, 0.14)';
          ctx.fillRect(x + tw * 0.22, y + 2, tw * 0.28, th - 4);
          ctx.fillStyle = 'rgba(26, 10, 6, 0.34)';
          ctx.fillRect(x + tw - 4, y, 4, th);
        }
        // Horizontal course shadow under overlapping tile lip
        ctx.fillStyle = 'rgba(24, 9, 5, 0.45)';
        ctx.fillRect(0, y + th - 5, w, 5);
      }
      // Subtle Bandung tropical roof moss weathering streaks
      for (let s = 0; s < 24; s += 1) {
        ctx.fillStyle = 'rgba(42, 46, 32, 0.14)';
        ctx.fillRect(rng() * w, rng() * h, 10 + rng() * 24, 34 + rng() * 68);
      }
    },
    1,
    1,
    true
  );
  const terracottaBump = trackTex(createLinearBumpTexture(terracottaTex, 1, 1, false));

  // 256x256 Mottled sage-green glazed ceramic tile texture for projecting pillar planter boxes
  const greenTileTex = makeProceduralTex(
    256,
    256,
    (ctx, w, h) => {
      const rng = createRng(5209);
      ctx.fillStyle = '#536850';
      ctx.fillRect(0, 0, w, h);
      const grid = 6;
      const step = w / grid;
      for (let r = 0; r < grid; r += 1) {
        for (let c = 0; c < grid; c += 1) {
          const j = Math.floor((rng() - 0.5) * 24);
          ctx.fillStyle = `rgb(${84 + j},${112 + j},${84 + Math.floor(j * 0.7)})`;
          ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
        }
      }
      // Darker weathered top rim grime
      ctx.fillStyle = 'rgba(32, 42, 30, 0.28)';
      ctx.fillRect(0, 0, w, 24);
    },
    1,
    1,
    true
  );

  // 512x256 Festive scalloped red-and-white Indonesian independence bunting (alphaTest transparent!)
  const buntingTex = makeProceduralTex(
    512,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const scallops = 4;
      const sw = w / scallops;

      for (let i = 0; i < scallops; i += 1) {
        const x0 = i * sw;
        const cx = x0 + sw * 0.5;
        const x1 = (i + 1) * sw;

        // White lower ruffled swag drape
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(x0, 12);
        ctx.lineTo(x1, 12);
        ctx.quadraticCurveTo(x1, h * 0.44, cx, h * 0.92);
        ctx.quadraticCurveTo(x0, h * 0.44, x0, 12);
        ctx.closePath();
        ctx.fill();

        // Vibrant crimson red upper swag band
        ctx.fillStyle = '#d61f26';
        ctx.beginPath();
        ctx.moveTo(x0, 10);
        ctx.lineTo(x1, 10);
        ctx.quadraticCurveTo(x1 - sw * 0.06, h * 0.34, cx, h * 0.56);
        ctx.quadraticCurveTo(x0 + sw * 0.06, h * 0.34, x0, 10);
        ctx.closePath();
        ctx.fill();

        // Soft fabric pleat shadows radiating from top corners
        ctx.strokeStyle = 'rgba(120, 18, 22, 0.24)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x0 + sw * 0.14, 16);
        ctx.quadraticCurveTo(cx, h * 0.44, x1 - sw * 0.14, 16);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x0 + sw * 0.08, h * 0.28);
        ctx.quadraticCurveTo(cx, h * 0.72, x1 - sw * 0.08, h * 0.28);
        ctx.stroke();
      }
    },
    1,
    1,
    true
  );

  // 256x256 Mossy furrowed Bandung street tree bark
  const treeBarkTex = makeProceduralTex(
    256,
    256,
    (ctx, w, h) => {
      const rng = createRng(9912);
      ctx.fillStyle = '#4a433a';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 64; i += 1) {
        const bx = rng() * w;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(30,26,22,0.52)' : 'rgba(98,92,80,0.34)';
        ctx.fillRect(bx, 0, 3 + rng() * 7, h);
      }
      // Lichen & tropical moss patches
      for (let m = 0; m < 18; m += 1) {
        ctx.fillStyle = 'rgba(94, 122, 68, 0.24)';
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

  // 19 shared materials + up to 2 signAtlas materials = <= 21 materials total!
  const whiteStuccoMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1efe9, roughness: 0.84 })
  );
  const mosaicStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: mosaicStoneTex ?? undefined,
      bumpMap: mosaicStoneBump ?? undefined,
      bumpScale: 0.035,
      roughness: 0.86,
    })
  );
  const wroughtIronLatticeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: wroughtIronTex ?? undefined,
      alphaTest: 0.45,
      roughness: 0.42,
      metalness: 0.24,
      side: THREE.DoubleSide,
    })
  );
  const terracottaRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: terracottaTex ?? undefined,
      bumpMap: terracottaBump ?? undefined,
      bumpScale: 0.04,
      roughness: 0.78,
    })
  );
  const greenTilePlanterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: greenTileTex ?? undefined,
      roughness: 0.48,
    })
  );
  const woodTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6b3b1e, roughness: 0.68 })
  );
  const windowGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      map: windowGlassTex ?? undefined,
      roughness: 0.16,
      metalness: 0.28,
    })
  );
  const buntingRedWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: buntingTex ?? undefined,
      alphaTest: 0.45,
      roughness: 0.62,
      side: THREE.DoubleSide,
    })
  );
  const concreteGreyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x90928d, roughness: 0.9 })
  );
  const darkCurbMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b3f3a, roughness: 0.94 })
  );
  const galvSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a0ac, roughness: 0.42, metalness: 0.64 })
  );
  const treeBarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: treeBarkTex ?? undefined,
      roughness: 0.94,
    })
  );
  const foliageDarkMat = trackMat(
    createBotanicalFoliageMaterial(leafClusterTex, 0x4b7d39, 0.85)
  );
  const foliageBrightMat = trackMat(
    createBotanicalFoliageMaterial(leafClusterTex, 0x80b950, 0.8)
  );
  const fernShieldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x825732, roughness: 0.88 })
  );
  const bambooMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c8d48, roughness: 0.62 })
  );
  const safetyOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf05218, roughness: 0.36 })
  );
  const reflectiveWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
  );
  const wireBlackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.82 })
  );

  // Single shared SignAtlas (2048x2048) for flag, chevron warning plates, gate plaque, & street sign
  const signAtlas = createSignAtlas(2048, 2048);

  const merahPutihTile = signAtlas.addTile(
    256,
    160,
    (ctx, w, h) => {
      ctx.fillStyle = '#ce1126';
      ctx.fillRect(0, 0, w, h * 0.5);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, h * 0.5, w, h * 0.5);
      // Soft cloth ripple folds
      for (let x = 22; x < w; x += 54) {
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(x, 0, 14, h);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(x + 18, 0, 12, h);
      }
    },
    { doubleSide: true }
  );

  const chevronPlateTile = signAtlas.addTile(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#facc15';
    const stripeW = 36;
    for (let x = -40; x < w + 40; x += stripeW * 2) {
      ctx.beginPath();
      ctx.moveTo(x + 28, 12);
      ctx.lineTo(x + 28 + stripeW, 12);
      ctx.lineTo(x + stripeW, h * 0.5);
      ctx.lineTo(x + 28 + stripeW, h - 12);
      ctx.lineTo(x + 28, h - 12);
      ctx.lineTo(x, h * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  });

  const gateNoticeTile = signAtlas.addTile(192, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(24, 28, w - 48, 56);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 22px sans-serif';
    ctx.fillText('DIPATI UKUR', w * 0.5, 56);
    ctx.fillStyle = '#1e293b';
    ctx.font = '800 18px sans-serif';
    ctx.fillText('VILLA HERITAGE', w * 0.5, 134);
    ctx.fillStyle = '#475569';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('AREA PRIBADI', w * 0.5, 184);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(42, 212, w - 84, 18);
  });

  const poleSignTile = signAtlas.addTile(
    192,
    192,
    (ctx, w, h) => {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, w * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, w * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(w * 0.26, h * 0.26);
      ctx.lineTo(w * 0.74, h * 0.74);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 58px sans-serif';
      ctx.fillText('P', w * 0.5, h * 0.52);
    },
    { doubleSide: true }
  );

  // =========================================================================
  // 2. ICONIC COMPOUND PERIMETER FENCE & NORTH DOUBLE GATE
  //    x = -29.45 + SX, z = 58.6 + KZ .. 84.0 + KZ
  // =========================================================================
  const fenceGroup = new THREE.Group();
  fenceGroup.name = 'ColonialMosaicFenceAndGate';

  const fenceX = -29.45 + SX;
  const yardFloorTopY = SW_Y + 0.015;
  const compoundBaseH = Math.max(0.12, yardFloorTopY - (GROUND_Y - 0.1));

  // Paved colonial compound ground deck & garden apron behind the fence (x = fenceX .. -10.0, z = 58.6+KZ .. 84.5+KZ)
  const lotWestX = fenceX;
  const lotEastX = -10.0;
  const lotWidthX = lotEastX - lotWestX;
  const lotCenterX = (lotWestX + lotEastX) * 0.5;
  addBox(
    fenceGroup,
    lotWidthX,
    compoundBaseH,
    25.9,
    lotCenterX,
    yardFloorTopY - compoundBaseH * 0.5,
    71.55 + KZ,
    concreteGreyMat
  );

  // North corner white gate pillar (connects seamlessly with Kampus Dago wall at z = 58.6 + KZ)
  addBox(fenceGroup, 0.46, 2.48, 0.46, fenceX, SW_Y + 1.24, 58.85 + KZ, whiteStuccoMat, true);
  addBox(fenceGroup, 0.54, 0.09, 0.54, fenceX, SW_Y + 2.52, 58.85 + KZ, whiteStuccoMat);

  // Stacked white burlap sandbags at the North gate pillar base (Photos 2 & 3 left edge!)
  const sandbagGeo = trackGeo(new THREE.SphereGeometry(0.18, 10, 8));
  const sandbagPos: ReadonlyArray<readonly [number, number, number, number]> = [
    [fenceX - 0.28, SW_Y + 0.09, 58.78 + KZ, 0.12],
    [fenceX - 0.26, SW_Y + 0.09, 59.1 + KZ, -0.18],
    [fenceX - 0.29, SW_Y + 0.24, 58.92 + KZ, 0.06],
    [fenceX - 0.54, SW_Y + 0.09, 58.96 + KZ, 0.25],
    [fenceX - 0.5, SW_Y + 0.23, 58.84 + KZ, -0.1],
  ];
  for (const [bx, by, bz, ry] of sandbagPos) {
    const bag = new THREE.Mesh(sandbagGeo, whiteStuccoMat);
    bag.position.set(bx, by, bz);
    bag.scale.set(1.05, 0.52, 1.35);
    bag.rotation.y = ry;
    bag.receiveShadow = true;
    fenceGroup.add(bag);
  }

  // White-framed freestanding notice sign right beside the North gate pillar (Photo 2 & 3 left!)
  addBox(fenceGroup, 0.08, 1.15, 0.62, fenceX - 0.34, SW_Y + 0.62, 58.74 + KZ, whiteStuccoMat);
  const gateSignFace = signAtlas.createSignMesh(0.56, 0.86, gateNoticeTile, trackGeo);
  gateSignFace.position.set(fenceX - 0.388, SW_Y + 0.72, 58.74 + KZ);
  gateSignFace.rotation.y = -Math.PI / 2;
  fenceGroup.add(gateSignFace);

  // North White Double Wrought-Iron Driveway Gate (z = 59.1 + KZ .. 63.1 + KZ)
  const gateLeafCentersZ = [60.1 + KZ, 62.1 + KZ];
  for (const gz of gateLeafCentersZ) {
    // Solid white steel kickplate lower panel
    addBox(fenceGroup, 0.08, 0.64, 1.92, fenceX, SW_Y + 0.36, gz, reflectiveWhiteMat, true);
    // White tubular frame top & side stiles
    addBox(fenceGroup, 0.08, 0.06, 1.94, fenceX, SW_Y + 2.34, gz, reflectiveWhiteMat);
    addBox(fenceGroup, 0.08, 0.06, 1.94, fenceX, SW_Y + 0.68, gz, reflectiveWhiteMat);
    addBox(fenceGroup, 0.08, 2.34, 0.07, fenceX, SW_Y + 1.19, gz - 0.93, reflectiveWhiteMat);
    addBox(fenceGroup, 0.08, 2.34, 0.07, fenceX, SW_Y + 1.19, gz + 0.93, reflectiveWhiteMat);
    // Upper ornate wrought-iron grille pane
    const gateGrille = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.86, 1.62)),
      wroughtIronLatticeMat
    );
    gateGrille.position.set(fenceX, SW_Y + 1.5, gz);
    gateGrille.rotation.y = -Math.PI / 2;
    fenceGroup.add(gateGrille);
  }

  // Main Fence Pillars + Projecting Square Green-Tiled Planter Boxes + Ornamental Bays (z = 63.1+KZ .. 84.0+KZ)
  const pillarZs = [63.25, 66.7, 70.15, 73.6, 77.05, 80.5, 83.85].map((z) => z + KZ);
  const planterPlantGeo = trackGeo(createCrossedBotanicalCardGeometry(0.62));

  pillarZs.forEach((pz, idx) => {
    // Main white concrete fence pillar + cap
    addBox(fenceGroup, 0.4, 2.46, 0.42, fenceX, SW_Y + 1.23, pz, whiteStuccoMat, true);
    addBox(fenceGroup, 0.48, 0.08, 0.5, fenceX, SW_Y + 2.49, pz, whiteStuccoMat);

    // Projecting square green-tiled planter box cantilevered on street side (-X) of each pillar
    const pBoxX = fenceX - 0.36;
    const pBoxY = SW_Y + 1.16;
    addBox(fenceGroup, 0.5, 0.44, 0.56, pBoxX, pBoxY, pz, greenTilePlanterMat, true);
    addBox(fenceGroup, 0.54, 0.05, 0.6, pBoxX, pBoxY + 0.23, pz, concreteGreyMat);
    addBox(fenceGroup, 0.42, 0.05, 0.48, pBoxX, pBoxY + 0.24, pz, darkCurbMat);

    // Upright ornamental Dracaena / mini-palm foliage rising from each green-tiled pillar planter
    const bushMain = new THREE.Mesh(
      planterPlantGeo,
      idx % 2 === 0 ? foliageDarkMat : foliageBrightMat
    );
    bushMain.position.set(pBoxX, pBoxY + 0.56, pz);
    bushMain.scale.set(0.82, 1.38, 0.82);
    bushMain.rotation.y = idx * 0.72;
    fenceGroup.add(bushMain);

    const bushAccent = new THREE.Mesh(planterPlantGeo, idx === 0 ? fernShieldMat : foliageBrightMat);
    bushAccent.position.set(pBoxX - 0.03, pBoxY + 0.38, pz + 0.04);
    bushAccent.scale.set(0.75, 0.82, 0.75);
    bushAccent.rotation.y = idx * 0.72 + 0.6;
    fenceGroup.add(bushAccent);
  });

  // 6 Fence Bays between pillars: Black-and-white Mosaic Stone Plinth + White Dado + Ornate White Wrought-Iron Panel
  for (let b = 0; b < pillarZs.length - 1; b += 1) {
    const z0 = pillarZs[b];
    const z1 = pillarZs[b + 1];
    const bayMidZ = (z0 + z1) * 0.5;
    const bayLen = z1 - z0 - 0.4;

    // 1. Bottom plinth (y = 0 .. 0.74m): crisp black-and-white natural mosaic stone cladding
    addBox(
      fenceGroup,
      0.28,
      0.74,
      bayLen + 0.06,
      fenceX,
      SW_Y + 0.37,
      bayMidZ,
      mosaicStoneMat,
      true
    );
    // 2. Middle white plastered dado wall (y = 0.74 .. 1.32m) + projecting coping ledge
    addBox(
      fenceGroup,
      0.22,
      0.58,
      bayLen + 0.04,
      fenceX,
      SW_Y + 0.74 + 0.29,
      bayMidZ,
      whiteStuccoMat,
      true
    );
    addBox(fenceGroup, 0.28, 0.06, bayLen + 0.06, fenceX, SW_Y + 1.33, bayMidZ, whiteStuccoMat);

    // 3. Upper ornate white wrought-iron fence panel (y = 1.32 .. 2.38m)
    const ironPanel = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(bayLen, 1.06)),
      wroughtIronLatticeMat
    );
    ironPanel.position.set(fenceX, SW_Y + 1.35 + 0.53, bayMidZ);
    ironPanel.rotation.y = -Math.PI / 2;
    fenceGroup.add(ironPanel);
  }

  // South return perimeter wall closing the compound neatly at z = 84.0 + KZ
  addBox(fenceGroup, 8.5, 2.35, 0.28, fenceX + 4.35, SW_Y + 1.175, 83.92 + KZ, whiteStuccoMat, true);
  group.add(fenceGroup);

  // =========================================================================
  // 3. COLONIAL RED-TERRACOTTA TILED HERITAGE VILLA INSIDE
  //    x = -23.5 .. -11.5, z = 62.5 + KZ .. 83.0 + KZ
  // =========================================================================
  const villaGroup = new THREE.Group();
  villaGroup.name = 'ColonialHeritageVillaMain';

  const villaFrontX = -21.8;
  const villaBackX = -11.6;
  const villaW = villaBackX - villaFrontX; // 10.2m
  const villaCenterX = (villaFrontX + villaBackX) * 0.5; // -16.7
  const villaCenterZ = 70.6 + KZ;
  const villaDepthZ = 13.8; // z = 63.7 + KZ .. 77.5 + KZ
  const villaWallH = 3.85;

  // Raised colonial stone plinth + white stucco main villa body
  addBox(villaGroup, villaW + 0.3, 0.42, villaDepthZ + 0.3, villaCenterX, SW_Y + 0.21, villaCenterZ, concreteGreyMat);
  addBox(
    villaGroup,
    villaW,
    villaWallH,
    villaDepthZ,
    villaCenterX,
    SW_Y + 0.42 + villaWallH * 0.5,
    villaCenterZ,
    whiteStuccoMat,
    true,
    'HeritageVillaBody'
  );
  // Crisp white overhanging colonial roof fascia / eaves cornice
  addBox(
    villaGroup,
    villaW + 1.4,
    0.16,
    villaDepthZ + 1.4,
    villaCenterX,
    SW_Y + 0.42 + villaWallH + 0.04,
    villaCenterZ,
    whiteStuccoMat
  );

  // Primary pitched reddish-brown terracotta hipped clay tile roof (with realistic horizontal ridge!)
  const mainRoofGeo = trackGeo(createHippedRoofGeometry(villaW + 1.65, villaDepthZ + 1.65, 2.65, 7.2, 0.45));
  const mainRoof = new THREE.Mesh(mainRoofGeo, terracottaRoofMat);
  mainRoof.name = 'HeritageVillaTerracottaRoof';
  mainRoof.position.set(villaCenterX, SW_Y + 0.42 + villaWallH + 0.1, villaCenterZ);
  mainRoof.castShadow = true;
  mainRoof.receiveShadow = true;
  villaGroup.add(mainRoof);

  // Crisp terracotta ridge cap beam crowning the main roof
  addBox(
    villaGroup,
    0.26,
    0.2,
    7.4,
    villaCenterX,
    SW_Y + 0.42 + villaWallH + 2.75,
    villaCenterZ,
    terracottaRoofMat
  );

  // Secondary elevated North-center colonial roof hip/gable peak (visible right behind the flagpole in Photo 2!)
  const peakRoofGeo = trackGeo(createHippedRoofGeometry(6.8, 6.4, 2.15, 1.2, 0.45));
  const peakRoof = new THREE.Mesh(peakRoofGeo, terracottaRoofMat);
  peakRoof.position.set(villaCenterX - 1.3, SW_Y + 0.42 + villaWallH + 0.85, 69.8 + KZ);
  peakRoof.castShadow = true;
  peakRoof.receiveShadow = true;
  villaGroup.add(peakRoof);

  // Front recessed veranda overhang, square colonial porch columns & warm wood-framed multi-pane windows
  const addColonialWindow = (wx: number, wy: number, wz: number, winW: number, winH: number) => {
    // Warm teak outer frame
    addBox(villaGroup, 0.14, winH + 0.14, winW + 0.14, wx, wy, wz, woodTrimMat);
    // Reflective glass pane
    addBox(villaGroup, 0.16, winH - 0.04, winW - 0.04, wx - 0.01, wy, wz, windowGlassMat);
    // Horizontal & vertical wooden colonial mullions
    addBox(villaGroup, 0.18, 0.055, winW, wx - 0.02, wy, wz, woodTrimMat);
    addBox(villaGroup, 0.18, winH, 0.055, wx - 0.02, wy, wz, woodTrimMat);
    addBox(villaGroup, 0.18, winH, 0.045, wx - 0.02, wy, wz - winW * 0.25, woodTrimMat);
    addBox(villaGroup, 0.18, winH, 0.045, wx - 0.02, wy, wz + winW * 0.25, woodTrimMat);
  };

  // Multi-pane colonial teak windows flanking the portico
  addColonialWindow(villaFrontX - 0.04, SW_Y + 2.32, 66.2 + KZ, 2.1, 1.55);
  addColonialWindow(villaFrontX - 0.04, SW_Y + 2.32, 74.2 + KZ, 2.35, 1.55);
  // Central colonial double teak entrance doors behind portico
  addBox(villaGroup, 0.14, 2.45, 1.85, villaFrontX - 0.04, SW_Y + 1.64, 70.5 + KZ, woodTrimMat);
  addBox(villaGroup, 0.16, 1.15, 0.72, villaFrontX - 0.05, SW_Y + 2.08, 70.05 + KZ, windowGlassMat);
  addBox(villaGroup, 0.16, 1.15, 0.72, villaFrontX - 0.05, SW_Y + 2.08, 70.95 + KZ, windowGlassMat);

  // Prominent Front Portico (x = -24.5 .. -21.8, z = 68.4 + KZ .. 72.6 + KZ)
  const porticoZ = 70.5 + KZ;
  const porticoFrontX = -24.3;
  const porticoW = villaFrontX - porticoFrontX; // 2.5m
  const porticoCenterX = (porticoFrontX + villaFrontX) * 0.5;
  const porticoDepthZ = 4.2;

  // Portico deck floor & 2 stout colonial square white columns with base plinths
  addBox(villaGroup, porticoW + 0.3, 0.36, porticoDepthZ + 0.3, porticoCenterX, SW_Y + 0.18, porticoZ, concreteGreyMat);
  for (const cz of [porticoZ - 1.82, porticoZ + 1.82]) {
    addBox(villaGroup, 0.44, 0.42, 0.44, porticoFrontX + 0.24, SW_Y + 0.56, cz, whiteStuccoMat);
    addBox(villaGroup, 0.32, 2.95, 0.32, porticoFrontX + 0.24, SW_Y + 2.15, cz, whiteStuccoMat, true);
  }
  // Portico white cornice beam
  addBox(villaGroup, porticoW + 0.24, 0.26, porticoDepthZ + 0.22, porticoCenterX, SW_Y + 3.68, porticoZ, whiteStuccoMat, true);

  // Pitched dark-glass / metal canopy roof crowning the portico (matches glossy dark triangle in Photos 2 & 3!)
  const porticoRoofGeo = trackGeo(createHippedRoofGeometry(porticoW + 0.55, porticoDepthZ + 0.55, 1.18, 0.55, 0.5));
  const porticoRoof = new THREE.Mesh(porticoRoofGeo, windowGlassMat);
  porticoRoof.name = 'PorticoDarkGlassCanopy';
  porticoRoof.position.set(porticoCenterX, SW_Y + 3.8, porticoZ);
  porticoRoof.castShadow = true;
  villaGroup.add(porticoRoof);
  // Crisp metallic ridge & eaves trim framing the dark-glass portico canopy
  addBox(villaGroup, porticoW + 0.6, 0.07, porticoDepthZ + 0.6, porticoCenterX, SW_Y + 3.82, porticoZ, galvSteelMat);

  // Festive Red-and-White Scalloped Indonesian Independence Bunting draped around Portico & South Veranda!
  const addBuntingStrip = (w: number, h: number, x: number, y: number, z: number, rotY: number) => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, h)), buntingRedWhiteMat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    villaGroup.add(mesh);
  };
  // Portico West front face + North & South side eaves
  addBuntingStrip(porticoDepthZ + 0.35, 0.52, porticoFrontX - 0.14, SW_Y + 3.52, porticoZ, -Math.PI / 2);
  addBuntingStrip(porticoW + 0.2, 0.48, porticoCenterX, SW_Y + 3.52, porticoZ - porticoDepthZ * 0.5 - 0.14, Math.PI);
  addBuntingStrip(porticoW + 0.2, 0.48, porticoCenterX, SW_Y + 3.52, porticoZ + porticoDepthZ * 0.5 + 0.14, 0);
  // Continuing along adjacent South veranda eaves (matching Photos 2 & 3!)
  addBox(villaGroup, 1.45, 0.12, 4.6, villaFrontX - 0.72, SW_Y + 3.54, 75.0 + KZ, whiteStuccoMat);
  addBuntingStrip(4.5, 0.48, villaFrontX - 1.46, SW_Y + 3.36, 75.0 + KZ, -Math.PI / 2);

  // Tall Silver Flagpole flying the Indonesian Merah-Putih Flag!
  const poleX = porticoFrontX - 0.12;
  const poleZ = porticoZ + 0.18;
  const flagPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.036, 8.2, 8)),
    galvSteelMat
  );
  flagPole.name = 'IndonesianFlagpole';
  flagPole.position.set(poleX, SW_Y + 4.1, poleZ);
  flagPole.castShadow = true;
  villaGroup.add(flagPole);
  const poleFinial = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.055, 8, 8)), galvSteelMat);
  poleFinial.position.set(poleX, SW_Y + 8.22, poleZ);
  villaGroup.add(poleFinial);

  // Gently rippled Merah-Putih flag geometry
  const flagMesh = signAtlas.createSignMesh(1.48, 0.94, merahPutihTile, trackGeo);
  flagMesh.name = 'IndonesianMerahPutihFlag';
  flagMesh.position.set(poleX, SW_Y + 7.64, poleZ + 0.76);
  flagMesh.rotation.y = -Math.PI * 0.44;
  villaGroup.add(flagMesh);

  group.add(villaGroup);

  // =========================================================================
  // 4. SOUTH SECONDARY RED-TILED PAVILION / GAZEBO & BACKYARD TROPICAL FOLIAGE
  //    z = 77.2 + KZ .. 83.2 + KZ
  // =========================================================================
  const gardenGroup = new THREE.Group();
  gardenGroup.name = 'ColonialSouthGazeboAndGarden';

  const gazX = -21.0;
  const gazZ = 79.8 + KZ;
  // Light steel carport trellis connecting villa to South gazebo (visible in Photos 2 & 3!)
  addBox(gardenGroup, 3.8, 0.08, 2.2, -21.2, SW_Y + 3.22, 77.6 + KZ, galvSteelMat);
  for (const rz of [76.9 + KZ, 77.6 + KZ, 78.3 + KZ]) {
    addBox(gardenGroup, 3.8, 0.05, 0.06, -21.2, SW_Y + 3.16, rz, whiteStuccoMat);
  }

  // Secondary South colonial pavilion/gazebo with white walls & tiered terracotta clay tile hipped roof
  addBox(gardenGroup, 5.2, 3.05, 4.4, gazX + 0.8, SW_Y + 1.525, gazZ, whiteStuccoMat, true);
  // Open front veranda columns on gazebo West edge
  for (const gz of [gazZ - 1.9, gazZ + 1.9]) {
    addBox(gardenGroup, 0.26, 3.0, 0.26, gazX - 2.35, SW_Y + 1.5, gz, whiteStuccoMat);
  }
  // Tiered reddish-brown terracotta clay tile roof over South pavilion/gazebo
  const gazRoofGeo = trackGeo(createHippedRoofGeometry(6.8, 5.4, 1.92, 1.8, 0.45));
  const gazRoof = new THREE.Mesh(gazRoofGeo, terracottaRoofMat);
  gazRoof.name = 'SouthGazeboTerracottaRoof';
  gazRoof.position.set(gazX - 0.1, SW_Y + 3.02, gazZ);
  gazRoof.castShadow = true;
  gazRoof.receiveShadow = true;
  gardenGroup.add(gazRoof);

  // Courtyard ornamental palm arching just North of the portico (Photos 2 & 3!)
  const palmTrunk = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 4.4, 8)),
    treeBarkMat
  );
  palmTrunk.position.set(-25.4, SW_Y + 2.2, 67.2 + KZ);
  palmTrunk.rotation.z = 0.08;
  gardenGroup.add(palmTrunk);

  const canopyCardGeo = trackGeo(createCrossedBotanicalCardGeometry(2.6));
  const palmCrown = new THREE.Mesh(canopyCardGeo, foliageBrightMat);
  palmCrown.position.set(-25.55, SW_Y + 4.55, 67.2 + KZ);
  palmCrown.scale.set(0.95, 0.72, 0.95);
  gardenGroup.add(palmCrown);

  // Dense lush backyard tropical tree backdrop framing the heritage villa & South gazebo
  const backdropCanopies: ReadonlyArray<readonly [number, number, number, number, boolean]> = [
    [-24.2, SW_Y + 6.4, 60.8 + KZ, 1.85, true],
    [-19.5, SW_Y + 7.2, 61.6 + KZ, 2.05, false],
    [-14.2, SW_Y + 7.6, 63.4 + KZ, 2.1, true],
    [-11.8, SW_Y + 7.4, 72.0 + KZ, 1.95, true],
    [-13.5, SW_Y + 6.8, 78.5 + KZ, 2.1, false],
    [-18.2, SW_Y + 6.2, 82.8 + KZ, 1.85, true],
    [-24.5, SW_Y + 5.6, 83.2 + KZ, 1.65, false],
  ];
  backdropCanopies.forEach(([bx, by, bz, sc, isDark], bi) => {
    const puff = new THREE.Mesh(canopyCardGeo, isDark ? foliageDarkMat : foliageBrightMat);
    puff.position.set(bx, by, bz);
    puff.scale.set(sc * 1.15, sc * 0.85, sc * 1.15);
    puff.rotation.set(0.12, bi * 1.12, -0.08);
    gardenGroup.add(puff);
  });

  group.add(gardenGroup);

  // =========================================================================
  // 5. FOREGROUND SIDEWALK & STREETSCAPE
  //    x = -32.1 + SX .. -29.5 + SX, z = 58.2 + KZ .. 84.0 + KZ
  // =========================================================================
  const streetGroup = new THREE.Group();
  streetGroup.name = 'ColonialSouthSideStreetscape';

  // Helper: Lush Staghorn Fern (Tanduk Rusa / Platycerium) hugging a tree trunk facing Jl. Dipati Ukur
  const fernShieldGeo = trackGeo(new THREE.SphereGeometry(0.32, 10, 8));
  const fernFrondGeo = trackGeo(new THREE.BoxGeometry(0.13, 0.92, 0.028));
  const addStaghornFern = (
    parent: THREE.Object3D,
    fx: number,
    fy: number,
    fz: number,
    rotY: number,
    scale = 1.0
  ) => {
    const fern = new THREE.Group();
    fern.name = 'StaghornFernTandukRusa';
    fern.position.set(fx, fy, fz);
    fern.rotation.y = rotY;

    // Dried amber-brown basal shield leaves hugging the tree trunk
    const shield = new THREE.Mesh(fernShieldGeo, fernShieldMat);
    shield.scale.set(0.58, 1.12, 1.18);
    fern.add(shield);

    // Cascading green antler-like drooping fronds
    for (let i = 0; i < 8; i += 1) {
      const spread = (i - 3.5) * 0.22;
      const frond = new THREE.Mesh(fernFrondGeo, foliageBrightMat);
      frond.scale.set(scale, scale * (0.85 + (i % 3) * 0.14), scale);
      frond.position.set(
        -0.14 * scale - Math.abs(spread) * 0.06 * scale,
        -0.42 * scale,
        spread * 0.34 * scale
      );
      frond.rotation.z = -0.24 - (i % 2) * 0.14;
      frond.rotation.x = spread * 0.44;
      fern.add(frond);
    }
    parent.add(fern);
  };

  // 5a. Two Massive Roadside Shade Trees (z = 65.5 + KZ and z = 77.5 + KZ)
  //     with Staghorn Ferns (Tanduk Rusa) & Raised Stone-Curbed Lili-Paris/Fern Planter Beds
  const bedTuftGeo = trackGeo(createCrossedBotanicalCardGeometry(0.56));
  const addRoadsideShadeTree = (
    tz: number,
    bedLenZ: number,
    fernScale: number,
    seed: number
  ) => {
    const tx = -30.55 + SX;
    const tree = new THREE.Group();
    tree.name = `VillaRoadsideShadeTree_${seed}`;
    tree.position.set(tx, SW_Y, tz);

    // Towering mossy Angsana trunk (rBot = 0.48m, h = 6.9m)
    const trunk = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.34, 0.48, 6.9, 12)),
      treeBarkMat
    );
    trunk.position.y = 3.45;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    // Forked main arching limbs
    const limbs: ReadonlyArray<readonly [number, number, number, number, number]> = [
      [-0.85, 6.65, -0.7, 0.48, 0.45],
      [0.75, 6.9, 0.65, -0.45, -0.35],
      [-0.45, 7.1, 1.0, 0.32, -0.52],
      [0.5, 6.75, -0.95, -0.32, 0.48],
    ];
    for (const [lx, ly, lz, rx, rz] of limbs) {
      const limb = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.14, 0.25, 3.8, 8)),
        treeBarkMat
      );
      limb.position.set(lx, ly, lz);
      limb.rotation.set(rx, 0, rz);
      limb.castShadow = true;
      tree.add(limb);
    }

    // Lush layered overhead botanical crown (alpha-cutout leaf cards)
    const crownSpecs: ReadonlyArray<readonly [number, number, number, number, boolean]> = [
      [0, 9.4, 0, 1.75, true],
      [-1.7, 8.7, -1.5, 1.45, false],
      [1.2, 8.9, 1.3, 1.4, true],
      [-1.5, 8.5, 1.8, 1.42, false],
      [1.1, 8.8, -1.6, 1.35, true],
      [0.0, 10.6, 0.1, 1.48, false],
      [-0.8, 9.8, 0.9, 1.32, false],
      [0.7, 9.6, -0.8, 1.28, true],
    ];
    crownSpecs.forEach(([cx, cy, cz, sc, isDark], ci) => {
      const card = new THREE.Mesh(canopyCardGeo, isDark ? foliageDarkMat : foliageBrightMat);
      card.position.set(cx, cy, cz);
      card.scale.set(sc * 1.15, sc * 0.78, sc * 1.15);
      card.rotation.set(((ci % 3) - 1) * 0.2, ci * 1.1 + seed * 0.6, ((ci % 5) - 2) * 0.14);
      card.castShadow = true;
      tree.add(card);
    });

    // Iconic Staghorn Ferns (Tanduk Rusa) hugging the street-facing (-X) trunk
    addStaghornFern(tree, -0.42, 2.75, -0.14, 0.18, fernScale);
    addStaghornFern(tree, -0.38, 3.05, 0.24, -0.28, fernScale * 0.9);

    // Raised stone-curbed green lili-paris / fern planter bed around the trunk
    const bedW = 1.62;
    addBox(tree, bedW, 0.22, bedLenZ, -0.08, 0.11, 0, concreteGreyMat, true);
    addBox(tree, bedW - 0.18, 0.23, bedLenZ - 0.18, -0.08, 0.12, 0, darkCurbMat);

    // Dense lush lili-paris / sword-fern foliage clumps filling the planter bed
    const rows = Math.max(4, Math.round(bedLenZ / 0.65));
    for (let r = 0; r < rows; r += 1) {
      const fz = -bedLenZ * 0.4 + (r / Math.max(1, rows - 1)) * bedLenZ * 0.8;
      for (const fx of [-0.46, 0.28]) {
        // Keep clear right inside the trunk core
        if (Math.abs(fz) < 0.45 && Math.abs(fx) < 0.35) continue;
        const tuft = new THREE.Mesh(
          bedTuftGeo,
          (r + seed) % 2 === 0 ? foliageBrightMat : foliageDarkMat
        );
        tuft.position.set(fx, 0.36, fz);
        tuft.scale.set(1.15, 0.78, 1.15);
        tuft.rotation.y = r * 0.92 + fx * 2.1;
        tree.add(tuft);
      }
    }

    streetGroup.add(tree);
  };

  addRoadsideShadeTree(65.5 + KZ, 3.3, 1.05, 1);
  addRoadsideShadeTree(77.5 + KZ, 4.3, 1.35, 2);

  // Tropical Bamboo Clump rising right beside the South tree planter (Photo 2 right!)
  const bambooStalkGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.044, 6.8, 6));
  const bambooOffsets: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.18, 78.75 + KZ, 6.4, 0.05],
    [0.08, 78.95 + KZ, 7.2, -0.04],
    [-0.26, 79.15 + KZ, 6.9, 0.07],
    [0.14, 79.3 + KZ, 7.6, -0.06],
    [-0.08, 79.48 + KZ, 6.5, 0.03],
    [0.24, 79.05 + KZ, 7.0, -0.03],
    [-0.14, 79.68 + KZ, 6.1, 0.08],
    [0.04, 79.75 + KZ, 7.4, -0.05],
    [-0.32, 79.4 + KZ, 5.8, 0.09],
    [0.18, 79.55 + KZ, 6.8, -0.04],
  ];
  for (const [ox, bz, bh, lean] of bambooOffsets) {
    const stalk = new THREE.Mesh(bambooStalkGeo, bambooMat);
    stalk.scale.y = bh / 6.8;
    stalk.position.set(-30.35 + SX + ox, SW_Y + bh * 0.5, bz);
    stalk.rotation.z = lean;
    stalk.rotation.x = lean * 0.6;
    streetGroup.add(stalk);
  }
  const bambooFoliage = new THREE.Mesh(canopyCardGeo, foliageBrightMat);
  bambooFoliage.position.set(-30.35 + SX, SW_Y + 6.9, 79.25 + KZ);
  bambooFoliage.scale.set(1.1, 1.25, 1.1);
  streetGroup.add(bambooFoliage);

  // 5b. Two Square Grey Stone Bollard Seats on the striped sidewalk between the two tree planters
  for (const sz of [69.75 + KZ, 72.1 + KZ]) {
    addBox(
      streetGroup,
      0.46,
      0.48,
      0.46,
      -30.88 + SX,
      SW_Y + 0.24,
      sz,
      concreteGreyMat,
      true,
      'SidewalkStoneBollardSeat'
    );
  }

  // 5c. Two Tall Grey Steel Street Poles near the North Gate (z = 59.5 + KZ and 61.5 + KZ)
  const streetPoleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.082, 7.8, 10));
  for (const pz of [59.5 + KZ, 61.5 + KZ]) {
    addBox(streetGroup, 0.44, 0.16, 0.44, -31.38 + SX, SW_Y + 0.08, pz, concreteGreyMat);
    const pole = new THREE.Mesh(streetPoleGeo, galvSteelMat);
    pole.position.set(-31.38 + SX, SW_Y + 0.16 + 3.9, pz);
    pole.castShadow = true;
    streetGroup.add(pole);
  }
  // Circular street sign mounted on the South pole (z = 61.5 + KZ)
  const streetSignMesh = signAtlas.createSignMesh(0.56, 0.56, poleSignTile, trackGeo);
  streetSignMesh.position.set(-31.38 + SX, SW_Y + 3.25, 61.5 + KZ - 0.1);
  streetGroup.add(streetSignMesh);

  // Subtle bundled overhead utility cables spanning along the compound frontage (Photos 2 & 3!)
  const cableHeights = [4.68, 4.92, 5.18];
  for (const ch of cableHeights) {
    const cableCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-31.32 + SX, SW_Y + ch, 58.6 + KZ),
      new THREE.Vector3(-31.18 + SX, SW_Y + ch - 0.24, 71.2 + KZ),
      new THREE.Vector3(-31.32 + SX, SW_Y + ch, 84.0 + KZ)
    );
    const cable = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(cableCurve, 14, 0.018, 5, false)),
      wireBlackMat
    );
    streetGroup.add(cable);
  }

  // 5d. Four Orange/White Safety Traffic Cones spaced along the road curb
  const coneBaseGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.045, 0.34));
  const coneBodyGeo = trackGeo(new THREE.ConeGeometry(0.135, 0.64, 12));
  const coneCollarGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.088, 0.14, 12));
  const coneZs = [60.2 + KZ, 62.6 + KZ, 65.2 + KZ, 73.2 + KZ];
  for (const cz of coneZs) {
    const coneGrp = new THREE.Group();
    coneGrp.name = 'SafetyTrafficCone';
    coneGrp.position.set(-31.92 + SX, SW_Y, cz);

    const base = new THREE.Mesh(coneBaseGeo, darkCurbMat);
    base.position.y = 0.0225;
    base.receiveShadow = true;

    const body = new THREE.Mesh(coneBodyGeo, safetyOrangeMat);
    body.position.y = 0.36;
    body.castShadow = true;

    const collar = new THREE.Mesh(coneCollarGeo, reflectiveWhiteMat);
    collar.position.y = 0.44;

    coneGrp.add(base, body, collar);
    streetGroup.add(coneGrp);
  }

  // 5e. Two Orange Plastic Water-Filled Road Barriers with Black-and-Yellow Chevron Warning Plates
  //     Barrier 1 near North gate (~z = 58.65 + KZ, clear of Kamdag Tree 3 planter) & Barrier 2 at South corner (z = 82.0 + KZ)
  const addWaterFilledBarrier = (bx: number, bz: number, rotY: number, name: string) => {
    const barrier = new THREE.Group();
    barrier.name = name;
    barrier.position.set(bx, SW_Y, bz);
    barrier.rotation.y = rotY;

    // Stepped jersey-barrier plastic profile (wide lower ballast foot + mid waist + upper crest)
    addBox(barrier, 0.46, 0.28, 1.18, 0, 0.14, 0, safetyOrangeMat, true);
    addBox(barrier, 0.34, 0.34, 1.12, 0, 0.45, 0, safetyOrangeMat, true);
    addBox(barrier, 0.24, 0.24, 1.06, 0, 0.74, 0, safetyOrangeMat, true);
    // Interlocking end lugs & top water fill cap
    addBox(barrier, 0.18, 0.62, 0.08, 0, 0.38, -0.61, safetyOrangeMat);
    addBox(barrier, 0.18, 0.62, 0.08, 0, 0.38, 0.61, safetyOrangeMat);
    const fillCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8)),
      darkCurbMat
    );
    fillCap.position.set(0, 0.88, 0);
    barrier.add(fillCap);

    // Crisp black-and-yellow chevron warning plates on both faces
    const plateFront = signAtlas.createSignMesh(0.56, 0.24, chevronPlateTile, trackGeo);
    plateFront.position.set(-0.13, 0.72, 0);
    plateFront.rotation.y = -Math.PI / 2;
    const plateBack = signAtlas.createSignMesh(0.56, 0.24, chevronPlateTile, trackGeo);
    plateBack.position.set(0.13, 0.72, 0);
    plateBack.rotation.y = Math.PI / 2;
    barrier.add(plateFront, plateBack);

    streetGroup.add(barrier);
  };

  // Barrier 1: near North gate approach (Photo 3 left, rotated across sidewalk axis facing street)
  addWaterFilledBarrier(-31.12 + SX, 58.65 + KZ, Math.PI * 0.44, 'WaterBarrierNorthGate');
  // Barrier 2: at South corner curb (Photo 2 bottom-right!)
  addWaterFilledBarrier(-31.42 + SX, 82.0 + KZ, -0.22, 'WaterBarrierSouthCorner');

  group.add(streetGroup);

  signAtlas.finalize();

  return {
    group,
    signAtlasOverflow: signAtlas.hasOverflowed(),
    dispose: () => {
      signAtlas.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
