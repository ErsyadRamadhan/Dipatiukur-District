import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createTreeCrown, createTreeMaterial, createTreeTrunk } from './TreeAssets';
import {
  BETUAH_BOUNDS,
  BETUAH_DEPTH,
  BETUAH_L2_BOUNDS,
  BETUAH_L2_DISHWASH_BOUNDS,
  BETUAH_L2_WC_BOUNDS,
  BETUAH_ORIGIN,
  BETUAH_WIDTH,
} from './betuahLayout';
import { buildBetuahPhotoLandmarks } from './betuahPhotoLandmarks';

export const BETUAH_BACKDROP_TEXTURE_URL = '/textures/betuah/bandung_backdrop.jpg';

export const BETUAH_EXTERIOR_TREE_MODELS = {
  common1: '/models/betuah/CommonTree_1.glb',
  common3: '/models/betuah/CommonTree_3.glb',
  common5: '/models/betuah/CommonTree_5.glb',
  palm1: '/models/betuah/PalmTree_1.glb',
} as const;

export type BetuahExteriorTreeKey = keyof typeof BETUAH_EXTERIOR_TREE_MODELS;

export interface BetuahExteriorOptions {
  loadPhotoBackdrop?: boolean;
  embeddedInMainWorld?: boolean;
}

export interface BetuahExteriorHandle {
  group: THREE.Group;
  dispose: () => void;
}

type KampungHouseArchetype =
  | 'TERRACOTTA_GABLE'
  | 'ASBES_SHED'
  | 'RUSTY_ZINC_BRICKS'
  | 'BALCONY_LAUNDRY'
  | 'CREAM_BLOCK_KOST'
  | 'YELLOW_KOST';

interface KampungHouseSpec {
  x: number;
  z: number;
  width: number;
  depth: number;
  wallTopY: number;
  rotY: number;
  archetype: KampungHouseArchetype;
  wallVariant?: 'brick' | 'cement' | 'kost';
  hasWaterTank?: boolean;
  hasAntenna?: boolean;
  seed: number;
}

const FOUNDATION_BOTTOM_Y = -2.65;
const TERRAIN_Y = -2.45;

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(
  width: number,
  height: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  return { canvas, ctx };
}

function toTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
  wrapS: THREE.Wrapping = THREE.RepeatWrapping,
  wrapT: THREE.Wrapping = THREE.RepeatWrapping
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function drawBlotches(
  ctx: CanvasRenderingContext2D,
  rng: () => number,
  w: number,
  h: number,
  count: number,
  colorRgb: string,
  minR: number,
  maxR: number,
  minA: number,
  maxA: number
): void {
  for (let i = 0; i < count; i++) {
    const cx = rng() * w;
    const cy = rng() * h;
    const r = minR + rng() * (maxR - minR);
    const a = minA + rng() * (maxA - minA);
    const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    grad.addColorStop(0, `rgba(${colorRgb}, ${a.toFixed(3)})`);
    grad.addColorStop(0.6, `rgba(${colorRgb}, ${(a * 0.45).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${colorRgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function buildBetuahExterior(
  parent: THREE.Object3D,
  options: BetuahExteriorOptions = {}
): BetuahExteriorHandle {
  const root = new THREE.Group();
  root.name = 'BetuahBandungNeighborhood';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  let disposed = false;

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    materials.push(mat);
    return mat;
  };
  const trackTex = <T extends THREE.Texture | null>(tex: T): T => {
    if (tex) textures.push(tex);
    return tex;
  };

  // =========================================================================
  // 1. PROCEDURAL WEATHERED BANDUNG KAMPUNG PBR TEXTURES
  // =========================================================================

  // 1A. Exposed red Indonesian brick (bata merah) + clean mortar (no vertical black bars)
  const brickC = makeCanvas(256, 256);
  let brickMap: THREE.CanvasTexture | null = null;
  if (brickC.ctx) {
    const rng = createSeededRng(31001);
    const ctx = brickC.ctx;
    ctx.fillStyle = '#a49b8e';
    ctx.fillRect(0, 0, 256, 256);

    const rowH = 16;
    const brickW = 36;
    for (let row = 0; row < 16; row++) {
      const y = row * rowH;
      const offset = (row % 2) * (brickW / 2);
      for (let x = -brickW; x < 256 + brickW; x += brickW) {
        const d = Math.round((rng() - 0.5) * 22);
        const r = Math.max(138, Math.min(204, 178 + d));
        const g = Math.max(76, Math.min(126, 98 + Math.round(d * 0.6)));
        const b = Math.max(52, Math.min(92, 68 + Math.round(d * 0.45)));
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.fillRect(x + offset + 2, y + 2, brickW - 3, rowH - 3);
      }
    }
    drawBlotches(ctx, rng, 256, 256, 10, '92, 74, 58', 18, 52, 0.04, 0.1);
    brickMap = trackTex(toTexture(brickC.canvas, 2, 2, true));
  }

  // 1B. Soft weathered warm-grey cement plaster (plesteran semen, zero barcode vertical stripes)
  const cemC = makeCanvas(256, 256);
  let cementMap: THREE.CanvasTexture | null = null;
  if (cemC.ctx) {
    const rng = createSeededRng(32009);
    const ctx = cemC.ctx;
    ctx.fillStyle = '#c8c2b6';
    ctx.fillRect(0, 0, 256, 256);

    drawBlotches(ctx, rng, 256, 256, 18, '148, 142, 128', 20, 68, 0.04, 0.1);
    drawBlotches(ctx, rng, 256, 256, 14, '104, 98, 86', 16, 54, 0.04, 0.09);
    cementMap = trackTex(toTexture(cemC.canvas, 1, 1, true));
  }

  // 1C. Sunlit Indonesian terracotta clay roof tiles (genteng tanah liat)
  const genC = makeCanvas(256, 256);
  let gentengMap: THREE.CanvasTexture | null = null;
  if (genC.ctx) {
    const rng = createSeededRng(33017);
    const ctx = genC.ctx;
    ctx.fillStyle = '#8b4528';
    ctx.fillRect(0, 0, 256, 256);

    const tileW = 16;
    const tileH = 22;
    for (let row = 0; row < 12; row++) {
      const y = row * tileH;
      for (let col = 0; col < 16; col++) {
        const x = col * tileW;
        const weathered = rng() < 0.16;
        const d = Math.round((rng() - 0.5) * 24);
        const r = weathered ? 142 + d : Math.max(156, Math.min(218, 192 + d));
        const g = weathered ? 84 + Math.round(d * 0.5) : Math.max(82, Math.min(134, 106 + Math.round(d * 0.55)));
        const b = weathered ? 56 + Math.round(d * 0.4) : Math.max(52, Math.min(92, 66 + Math.round(d * 0.4)));
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.fillRect(x + 1, y + 1, tileW - 2, tileH - 3);
        ctx.fillStyle = 'rgba(255, 232, 208, 0.16)';
        ctx.fillRect(x + 2, y + 1, 4, tileH - 4);
      }
    }
    drawBlotches(ctx, rng, 256, 256, 10, '92, 56, 38', 18, 56, 0.05, 0.12);
    gentengMap = trackTex(toTexture(genC.canvas, 2, 2, true));
  }

  // 1D. Smooth sunlit grey corrugated asbestos roof (asbes gelombang, no stark zebra stripes)
  const asbC = makeCanvas(256, 256);
  let asbesMap: THREE.CanvasTexture | null = null;
  if (asbC.ctx) {
    const rng = createSeededRng(34029);
    const ctx = asbC.ctx;
    ctx.fillStyle = '#b2b9c0';
    ctx.fillRect(0, 0, 256, 256);

    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(x, 0, 3, 256);
      ctx.fillStyle = 'rgba(60, 68, 76, 0.14)';
      ctx.fillRect(x + 4, 0, 3, 256);
    }
    for (const sy of [84, 170]) {
      ctx.fillStyle = 'rgba(54, 60, 66, 0.22)';
      ctx.fillRect(0, sy, 256, 2);
    }
    drawBlotches(ctx, rng, 256, 256, 12, '94, 98, 92', 18, 54, 0.05, 0.12);
    asbesMap = trackTex(toTexture(asbC.canvas, 2, 2, true));
  }

  // 1E. Sunlit weathered reddish-brown corrugated zinc roof (seng berkarat)
  const sengC = makeCanvas(256, 256);
  let sengKaratMap: THREE.CanvasTexture | null = null;
  if (sengC.ctx) {
    const rng = createSeededRng(35041);
    const ctx = sengC.ctx;
    ctx.fillStyle = '#8c523c';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = 'rgba(210, 148, 114, 0.16)';
      ctx.fillRect(x, 0, 3, 256);
      ctx.fillStyle = 'rgba(64, 34, 24, 0.16)';
      ctx.fillRect(x + 4, 0, 3, 256);
    }
    drawBlotches(ctx, rng, 256, 256, 16, '142, 74, 44', 16, 52, 0.08, 0.2);
    drawBlotches(ctx, rng, 256, 256, 12, '172, 166, 158', 14, 42, 0.06, 0.14);
    sengKaratMap = trackTex(toTexture(sengC.canvas, 2, 2, true));
  }

  // 1F. Aged painted kost building wall (cream/pale yellow with concrete column ribs & damp lines)
  const kostC = makeCanvas(256, 256);
  let kostWallMap: THREE.CanvasTexture | null = null;
  if (kostC.ctx) {
    const rng = createSeededRng(36053);
    const ctx = kostC.ctx;
    ctx.fillStyle = '#ddd3be';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(104, 98, 84, 0.24)';
    for (let x = 0; x < 256; x += 64) {
      ctx.fillRect(x, 0, 8, 256);
    }
    for (let y = 0; y < 256; y += 64) {
      ctx.fillRect(0, y, 256, 6);
    }
    drawBlotches(ctx, rng, 256, 256, 18, '88, 82, 68', 16, 52, 0.08, 0.2);
    kostWallMap = trackTex(toTexture(kostC.canvas, 1, 1, true));
  }

  // 1G. Sunlit alley asphalt & concrete ground
  const alleyC = makeCanvas(256, 256);
  let alleyGroundMap: THREE.CanvasTexture | null = null;
  if (alleyC.ctx) {
    const rng = createSeededRng(37067);
    const ctx = alleyC.ctx;
    ctx.fillStyle = '#60656a';
    ctx.fillRect(0, 0, 256, 256);
    drawBlotches(ctx, rng, 256, 256, 22, '42, 46, 44', 14, 54, 0.1, 0.24);
    drawBlotches(ctx, rng, 256, 256, 16, '72, 82, 58', 12, 42, 0.08, 0.2);
    drawBlotches(ctx, rng, 256, 256, 14, '132, 130, 122', 10, 36, 0.1, 0.22);
    alleyGroundMap = trackTex(toTexture(alleyC.canvas, 24, 24, true));
  }

  // 1H. Bright daytime Bandung overhead sky dome texture
  const skyC = makeCanvas(512, 256);
  let skyDomeMap: THREE.CanvasTexture | null = null;
  if (skyC.ctx) {
    const rng = createSeededRng(38081);
    const ctx = skyC.ctx;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, 256);
    skyGrad.addColorStop(0, '#a5c7e8');
    skyGrad.addColorStop(0.55, '#d9e9f8');
    skyGrad.addColorStop(0.85, '#edf4fb');
    skyGrad.addColorStop(1, '#f3f6f9');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, 512, 256);
    // Soft bright sunlit cumulus clouds
    drawBlotches(ctx, rng, 512, 210, 22, '172, 188, 206', 26, 92, 0.1, 0.22);
    drawBlotches(ctx, rng, 512, 230, 38, '255, 253, 250', 24, 86, 0.22, 0.48);
    skyDomeMap = trackTex(toTexture(skyC.canvas, 2, 1, true));
  }

  // 1I. Procedural fallback panorama (Bandung skyline + sky, replaced in browser by actual reference photo)
  const panoC = makeCanvas(512, 512);
  let fallbackPanoramaMap: THREE.CanvasTexture | null = null;
  if (panoC.ctx) {
    const rng = createSeededRng(39097);
    const ctx = panoC.ctx;
    // Top 42% cloudy sky
    const g = ctx.createLinearGradient(0, 0, 0, 240);
    g.addColorStop(0, '#8faac9');
    g.addColorStop(0.55, '#c8d4e0');
    g.addColorStop(1, '#eae1d8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 260);
    drawBlotches(ctx, rng, 512, 200, 22, '248, 244, 238', 24, 78, 0.18, 0.42);

    // Distant blue Bandung mountain silhouette
    ctx.fillStyle = '#9db1c7';
    ctx.beginPath();
    ctx.moveTo(0, 228);
    ctx.lineTo(140, 198);
    ctx.lineTo(295, 216);
    ctx.lineTo(430, 192);
    ctx.lineTo(512, 218);
    ctx.lineTo(512, 270);
    ctx.lineTo(0, 270);
    ctx.closePath();
    ctx.fill();

    // Lush green hillside tree crowns + dense layered terracotta/asbestos/brick rooftops
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#274f26' : '#325f2d';
      ctx.beginPath();
      ctx.arc(36 + i * 44, 226 + (i % 3) * 8, 26 + rng() * 18, 0, Math.PI * 2);
      ctx.fill();
    }
    const roofColors = ['#b05434', '#7b8084', '#69372a', '#9c4c30', '#8c887d', '#c7ba9c'];
    for (let tier = 0; tier < 9; tier++) {
      const yBase = 238 + tier * 30;
      for (let x = 0; x < 512; x += 28 + Math.round(rng() * 18)) {
        const w = 24 + Math.round(rng() * 34);
        const h = 24 + Math.round(rng() * 18);
        ctx.fillStyle = roofColors[Math.floor(rng() * roofColors.length)];
        ctx.fillRect(x, yBase, w, h);
        ctx.fillStyle = 'rgba(26, 20, 16, 0.35)';
        ctx.fillRect(x, yBase + h - 4, w, 4);
      }
    }
    fallbackPanoramaMap = trackTex(
      toTexture(panoC.canvas, 10, 1, true, THREE.MirroredRepeatWrapping, THREE.ClampToEdgeWrapping)
    );
  }

  // Shared lightweight Lambert exterior materials (fast fragment shader across ~1,100 distant neighborhood meshes)
  const brickMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: brickMap ?? undefined,
    })
  );
  const cementMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: cementMap ?? undefined,
    })
  );
  const kostCreamMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: 0xebe4d4,
      map: kostWallMap ?? undefined,
    })
  );
  const kostYellowMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: 0xe6ca78,
      map: kostWallMap ?? undefined,
    })
  );
  const gentengMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: gentengMap ?? undefined,
      side: THREE.DoubleSide,
    })
  );
  const asbesMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: asbesMap ?? undefined,
      side: THREE.DoubleSide,
    })
  );
  const sengKaratMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: sengKaratMap ?? undefined,
      side: THREE.DoubleSide,
    })
  );
  const alleyGroundMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: alleyGroundMap ?? undefined,
    })
  );
  const darkWindowMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x181c22 }));
  const darkIronMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x262a30 }));
  const terracottaRidgeMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x8f4328 }));
  const looseBrickMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x9c4b2e }));
  const tankOrangeMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xd97706 }));
  const tankBlueMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x1d4ed8 }));
  const treeTrunkMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x45301f }));
  const foliageMat = trackMat(createTreeMaterial());
  const laundryMats = [
    trackMat(new THREE.MeshLambertMaterial({ color: 0xdc2626, side: THREE.DoubleSide })),
    trackMat(new THREE.MeshLambertMaterial({ color: 0xeab308, side: THREE.DoubleSide })),
    trackMat(new THREE.MeshLambertMaterial({ color: 0xe2e8f0, side: THREE.DoubleSide })),
    trackMat(new THREE.MeshLambertMaterial({ color: 0x2563eb, side: THREE.DoubleSide })),
  ];

  const addBox = (
    target: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    target.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 2. CONTINUOUS GROUNDED BANDUNG HILLSIDE TERRAIN & FOUNDATION SKIRTS
  // =========================================================================
  const terrainGroup = new THREE.Group();
  terrainGroup.name = 'BetuahHillsideTerrain';

  // Continuous hillside ground slab below alleys (kept strictly West behind Betuah when embedded in main world!)
  const embedded = Boolean(options.embeddedInMainWorld);
  const groundSlab = new THREE.Mesh(
    trackGeo(embedded ? new THREE.PlaneGeometry(80, 62) : new THREE.PlaneGeometry(290, 220)),
    alleyGroundMat
  );
  groundSlab.rotation.x = -Math.PI / 2;
  groundSlab.position.set(
    embedded ? BETUAH_ORIGIN.x : BETUAH_ORIGIN.x + 42,
    TERRAIN_Y,
    embedded ? -30 : -4
  );
  terrainGroup.add(groundSlab);

  // Curb edge right outside Betuah L1 entrance porch extending all the way to Kampus UNIKOM (standalone only)
  if (!embedded) {
    addBox(terrainGroup, 160, 0.16, 0.24, BETUAH_ORIGIN.x + 44, -0.06, 9.12, cementMat);
  }

  // Deep weathered-concrete foundation skirts stopping strictly below floor slabs (ZERO z-fighting!)
  const l1SkirtTop = -0.2;
  const l1SkirtH = l1SkirtTop - FOUNDATION_BOTTOM_Y;
  const l1SkirtCenterY = FOUNDATION_BOTTOM_Y + l1SkirtH / 2;
  addBox(
    terrainGroup,
    BETUAH_WIDTH + 0.2,
    l1SkirtH,
    BETUAH_DEPTH + 0.2,
    BETUAH_ORIGIN.x,
    l1SkirtCenterY,
    BETUAH_ORIGIN.z,
    cementMat
  );
  addBox(
    terrainGroup,
    BETUAH_WIDTH + 2.4,
    l1SkirtH,
    3.2,
    BETUAH_ORIGIN.x,
    l1SkirtCenterY,
    BETUAH_BOUNDS.maxZ + 1.65,
    cementMat
  );
  const l2CenterZ = (BETUAH_L2_BOUNDS.minZ + BETUAH_L2_BOUNDS.maxZ) / 2;
  addBox(
    terrainGroup,
    BETUAH_WIDTH + 0.2,
    l1SkirtH,
    BETUAH_DEPTH,
    BETUAH_ORIGIN.x,
    l1SkirtCenterY,
    l2CenterZ,
    cementMat
  );
  // Foundation skirt under Dishwash & enlarged WC East annexes (top strictly at y = 3.16, below 3.20..3.34 floor slabs!)
  const annexMinZ = BETUAH_L2_DISHWASH_BOUNDS.minZ;
  const annexMaxZ = BETUAH_L2_WC_BOUNDS.maxZ;
  const annexMinX = BETUAH_L2_BOUNDS.maxX + 0.18;
  const annexMaxX = Math.max(BETUAH_L2_DISHWASH_BOUNDS.maxX, BETUAH_L2_WC_BOUNDS.maxX) + 0.08;
  const annexW = annexMaxX - annexMinX;
  const annexSkirtTopY = 3.16;
  const annexSkirtH = annexSkirtTopY - FOUNDATION_BOTTOM_Y;
  addBox(
    terrainGroup,
    annexW,
    annexSkirtH,
    annexMaxZ - annexMinZ + 0.16,
    (annexMinX + annexMaxX) / 2,
    FOUNDATION_BOTTOM_Y + annexSkirtH / 2,
    (annexMinZ + annexMaxZ) / 2,
    cementMat
  );
  root.add(terrainGroup);

  // =========================================================================
  // 3. DENSE MULTI-TIER GROUNDED BANDUNG KAMPUNG HOUSES (ZERO FLOATING!)
  // =========================================================================
  const housesGroup = new THREE.Group();
  housesGroup.name = 'BetuahKampungHouses';

  const looseBrickGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.08, 0.14));
  const tankCylGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.44, 0.96, 12));
  const antennaMastGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.024, 2.2, 6));

  const addKampungHouse = (spec: KampungHouseSpec): void => {
    const rng = createSeededRng(spec.seed);
    const hg = new THREE.Group();
    hg.position.set(spec.x, 0, spec.z);
    hg.rotation.y = spec.rotY;

    const totalWallH = spec.wallTopY - FOUNDATION_BOTTOM_Y;
    const wallCenterY = FOUNDATION_BOTTOM_Y + totalWallH / 2;

    const wallMat =
      spec.archetype === 'CREAM_BLOCK_KOST'
        ? kostCreamMat
        : spec.archetype === 'YELLOW_KOST'
          ? kostYellowMat
          : spec.wallVariant === 'brick'
            ? brickMat
            : spec.wallVariant === 'kost'
              ? kostCreamMat
              : cementMat;

    // Grounded main house volume from FOUNDATION_BOTTOM_Y (-2.65) up to wallTopY
    addBox(hg, spec.width, totalWallH, spec.depth, 0, wallCenterY, 0, wallMat);

    // Windows on front (+Z) and back (-Z) facades near upper story
    const winY = Math.max(0.4, spec.wallTopY - 1.15);
    const winCount = spec.archetype === 'YELLOW_KOST' ? 4 : Math.max(1, Math.floor(spec.width / 1.9));
    for (let i = 0; i < winCount; i++) {
      const wx = ((i + 0.5) / winCount - 0.5) * (spec.width - 0.9);
      addBox(hg, 0.56, 0.72, 0.06, wx, winY, spec.depth / 2 + 0.01, darkWindowMat);
      addBox(hg, 0.56, 0.72, 0.06, wx, winY, -spec.depth / 2 - 0.01, darkWindowMat);
    }

    if (spec.archetype === 'TERRACOTTA_GABLE') {
      const slopeRise = Math.min(1.55, Math.max(0.75, spec.depth * 0.24));
      const halfSpan = spec.depth / 2 + 0.22;
      const slopeLen = Math.hypot(halfSpan, slopeRise);
      const tilt = Math.atan2(slopeRise, halfSpan);

      const frontSlope = addBox(
        hg,
        spec.width + 0.34,
        0.1,
        slopeLen,
        0,
        spec.wallTopY + slopeRise * 0.5,
        halfSpan * 0.48,
        gentengMat
      );
      frontSlope.rotation.x = tilt;

      const backSlope = addBox(
        hg,
        spec.width + 0.34,
        0.1,
        slopeLen,
        0,
        spec.wallTopY + slopeRise * 0.5,
        -halfSpan * 0.48,
        gentengMat
      );
      backSlope.rotation.x = -tilt;

      // Ridge cap (wuwungan genteng) + safely recessed interior attic block (zero roof z-fighting)
      addBox(hg, spec.width + 0.38, 0.14, 0.18, 0, spec.wallTopY + slopeRise + 0.04, 0, terracottaRidgeMat);
      addBox(hg, spec.width - 0.16, slopeRise * 0.44, spec.depth * 0.42, 0, spec.wallTopY + slopeRise * 0.22, 0, wallMat);
    } else if (spec.archetype === 'ASBES_SHED') {
      const tilt = 0.22;
      const roof = addBox(
        hg,
        spec.width + 0.36,
        0.08,
        spec.depth + 0.42,
        0,
        spec.wallTopY + 0.24,
        0,
        asbesMat
      );
      roof.rotation.x = tilt;
      // Small sloped corrugated side awning
      const awning = addBox(
        hg,
        spec.width * 0.58,
        0.05,
        0.72,
        0,
        winY + 0.46,
        spec.depth / 2 + 0.32,
        asbesMat
      );
      awning.rotation.x = 0.32;
    } else if (spec.archetype === 'RUSTY_ZINC_BRICKS') {
      const tilt = 0.2;
      const roofY = spec.wallTopY + 0.26;
      const roof = addBox(
        hg,
        spec.width + 0.34,
        0.08,
        spec.depth + 0.4,
        0,
        roofY,
        0,
        sengKaratMat
      );
      roof.rotation.x = tilt;
      // Low exposed brick parapet along sides
      addBox(hg, 0.18, 0.46, spec.depth, -spec.width / 2 + 0.09, spec.wallTopY + 0.23, 0, brickMat);
      addBox(hg, 0.18, 0.46, spec.depth, spec.width / 2 - 0.09, spec.wallTopY + 0.23, 0, brickMat);
      // 7 physical loose bricks/tiles weighing down the rusty corrugated tin roof (signature detail in photo!)
      for (let b = 0; b < 7; b++) {
        const bx = (rng() - 0.5) * (spec.width - 0.7);
        const bz = (rng() - 0.5) * (spec.depth - 0.7);
        const by = roofY + 0.06 - bz * Math.tan(tilt);
        const brick = new THREE.Mesh(looseBrickGeo, looseBrickMat);
        brick.position.set(bx, by, bz);
        brick.rotation.x = tilt;
        brick.rotation.y = (rng() - 0.5) * 1.4;
        hg.add(brick);
      }
    } else if (spec.archetype === 'BALCONY_LAUNDRY') {
      // Flat/shed roof + cantilevered balcony overhang with iron railing & colorful hanging laundry (photo lower-right!)
      const roof = addBox(
        hg,
        spec.width + 0.4,
        0.1,
        spec.depth + 0.55,
        0,
        spec.wallTopY + 0.22,
        0.15,
        asbesMat
      );
      roof.rotation.x = 0.16;

      const balcY = spec.wallTopY - 1.35;
      addBox(hg, spec.width * 0.78, 0.12, 0.85, 0, balcY, spec.depth / 2 + 0.4, cementMat);
      addBox(hg, spec.width * 0.78, 0.05, 0.05, 0, balcY + 0.82, spec.depth / 2 + 0.78, darkIronMat);
      for (const px of [-spec.width * 0.36, 0, spec.width * 0.36]) {
        addBox(hg, 0.05, 0.85, 0.05, px, balcY + 0.42, spec.depth / 2 + 0.78, darkIronMat);
      }
      // Hanging colorful clothes on clothesline
      for (let c = 0; c < 4; c++) {
        const cx = ((c + 0.5) / 4 - 0.5) * (spec.width * 0.62);
        addBox(
          hg,
          0.34,
          0.48,
          0.03,
          cx,
          balcY + 0.56,
          spec.depth / 2 + 0.62,
          laundryMats[(c + spec.seed) % laundryMats.length]
        );
      }
    } else if (spec.archetype === 'CREAM_BLOCK_KOST') {
      // Boxy unpainted concrete-block building with raised stair/tank penthouse (photo mid-left!)
      addBox(hg, spec.width + 0.16, 0.22, spec.depth + 0.16, 0, spec.wallTopY + 0.11, 0, kostCreamMat);
      addBox(
        hg,
        spec.width * 0.48,
        1.75,
        spec.depth * 0.48,
        spec.width * 0.18,
        spec.wallTopY + 0.88,
        0,
        kostCreamMat
      );
      // Horizontal concrete stringcourse bands
      for (let bandY = spec.wallTopY - 2.2; bandY > 0; bandY -= 2.4) {
        addBox(hg, spec.width + 0.12, 0.14, spec.depth + 0.12, 0, bandY, 0, cementMat);
      }
    } else if (spec.archetype === 'YELLOW_KOST') {
      // 2-story yellow painted kost building with cornice & dark sloped roof (photo upper-right!)
      addBox(hg, spec.width + 0.22, 0.18, spec.depth + 0.22, 0, spec.wallTopY + 0.09, 0, cementMat);
      const roof = addBox(
        hg,
        spec.width + 0.45,
        0.12,
        spec.depth + 0.45,
        0,
        spec.wallTopY + 0.45,
        0,
        sengKaratMat
      );
      roof.rotation.x = 0.15;
    }

    if (spec.hasWaterTank) {
      const tank = new THREE.Mesh(
        tankCylGeo,
        spec.seed % 2 === 0 ? tankOrangeMat : tankBlueMat
      );
      tank.position.set(spec.width * 0.28, spec.wallTopY + 0.72, -spec.depth * 0.22);
      hg.add(tank);
    }

    if (spec.hasAntenna) {
      const mast = new THREE.Mesh(antennaMastGeo, darkIronMat);
      mast.position.set(-spec.width * 0.3, spec.wallTopY + 1.35, spec.depth * 0.2);
      hg.add(mast);
      addBox(hg, 0.75, 0.025, 0.025, -spec.width * 0.3, spec.wallTopY + 2.2, spec.depth * 0.2, darkIronMat);
      addBox(hg, 0.48, 0.025, 0.025, -spec.width * 0.3, spec.wallTopY + 1.9, spec.depth * 0.2, darkIronMat);
    }

    housesGroup.add(hg);
  };

  // Verified clearance envelope for Betuah: x in [33.0, 49.0], z in [-19.8, +9.6]
  // Photo-matched foreground & midground hero landmarks (silver spandek roof, dual stainless water tower,
  // West grey concrete kost wall with AC units, wooden orange-tank balcony, neighborhood mosque) are mounted
  // cleanly via buildBetuahPhotoLandmarks(); surrounding hillside houses fill the wider Bandung valley!
  const houseSpecs: KampungHouseSpec[] = [
    // --- RING 1: CLOSE FOREGROUND CARPET (clearing West photo sightline & North spandek roof footprint) ---
    { x: 29.5, z: -13.2, width: 4.2, depth: 3.6, wallTopY: 1.9, rotY: Math.PI / 2, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', seed: 102 },
    { x: 29.4, z: -2.8, width: 5.0, depth: 4.6, wallTopY: 2.1, rotY: Math.PI / 2, archetype: 'ASBES_SHED', wallVariant: 'brick', seed: 104 },
    { x: 29.6, z: 2.2, width: 4.8, depth: 4.4, wallTopY: 2.4, rotY: Math.PI / 2, archetype: 'TERRACOTTA_GABLE', wallVariant: 'kost', seed: 105 },
    { x: 20.4, z: -25.6, width: 5.2, depth: 4.8, wallTopY: 3.1, rotY: 0.03, archetype: 'ASBES_SHED', wallVariant: 'kost', hasWaterTank: true, seed: 121 },

    // East flank (x >= 49.4, outside Dishwash & WC side)
    { x: 52.4, z: -15.6, width: 4.8, depth: 4.4, wallTopY: 2.4, rotY: -Math.PI / 2, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', seed: 116 },
    { x: 52.6, z: -10.4, width: 4.8, depth: 4.8, wallTopY: 2.6, rotY: -Math.PI / 2, archetype: 'ASBES_SHED', wallVariant: 'cement', seed: 117 },
    { x: 52.4, z: -5.4, width: 4.8, depth: 4.6, wallTopY: 2.4, rotY: -Math.PI / 2, archetype: 'RUSTY_ZINC_BRICKS', wallVariant: 'brick', seed: 118 },
    { x: 52.4, z: -0.6, width: 4.8, depth: 4.6, wallTopY: 2.7, rotY: -Math.PI / 2, archetype: 'TERRACOTTA_GABLE', wallVariant: 'cement', seed: 122 },
    { x: 56.2, z: -4.2, width: 5.0, depth: 4.8, wallTopY: 3.0, rotY: 0, archetype: 'BALCONY_LAUNDRY', wallVariant: 'kost', seed: 123 },

    // --- RING 2: MIDGROUND RISING BANDUNG HILLSIDE (d = 12..26m, gently stepped) ---
    { x: 14.2, z: -2.8, width: 5.6, depth: 5.0, wallTopY: 3.7, rotY: -0.05, archetype: 'BALCONY_LAUNDRY', wallVariant: 'brick', seed: 223 },
    { x: 16.5, z: 28.4, width: 5.8, depth: 5.6, wallTopY: 4.4, rotY: Math.PI, archetype: 'TERRACOTTA_GABLE', wallVariant: 'cement', seed: 224 },
    { x: 18.8, z: 34.2, width: 5.6, depth: 5.2, wallTopY: 5.1, rotY: Math.PI, archetype: 'CREAM_BLOCK_KOST', seed: 225 },
    { x: 26.8, z: -26.5, width: 5.2, depth: 4.6, wallTopY: 3.3, rotY: 0.05, archetype: 'ASBES_SHED', wallVariant: 'brick', seed: 206 },
    // Iconic tall unpainted cream concrete-block building on North-West
    { x: 26.2, z: -34.2, width: 6.4, depth: 5.6, wallTopY: 6.2, rotY: 0.12, archetype: 'CREAM_BLOCK_KOST', hasWaterTank: true, seed: 207 },
    { x: 32.8, z: -35.8, width: 5.8, depth: 5.2, wallTopY: 4.4, rotY: 0.04, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', hasAntenna: true, seed: 209 },
    { x: 39.6, z: -35.6, width: 5.8, depth: 5.0, wallTopY: 4.6, rotY: -0.05, archetype: 'RUSTY_ZINC_BRICKS', wallVariant: 'cement', seed: 210 },
    { x: 54.4, z: -34.2, width: 6.0, depth: 5.0, wallTopY: 5.4, rotY: -0.08, archetype: 'YELLOW_KOST', hasWaterTank: true, seed: 212 },
    { x: 58.6, z: -28.8, width: 5.8, depth: 5.0, wallTopY: 4.2, rotY: -0.1, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', seed: 213 },
    { x: 59.2, z: -21.8, width: 5.4, depth: 5.2, wallTopY: 3.9, rotY: 0.06, archetype: 'ASBES_SHED', wallVariant: 'cement', seed: 214 },
    { x: 58.4, z: -15.4, width: 5.6, depth: 5.0, wallTopY: 4.0, rotY: -0.05, archetype: 'BALCONY_LAUNDRY', wallVariant: 'brick', seed: 215 },
    { x: 58.2, z: -8.6, width: 5.4, depth: 5.0, wallTopY: 3.8, rotY: 0.08, archetype: 'TERRACOTTA_GABLE', wallVariant: 'cement', seed: 216 },
    { x: 58.0, z: -1.8, width: 5.6, depth: 5.2, wallTopY: 3.7, rotY: -0.04, archetype: 'RUSTY_ZINC_BRICKS', wallVariant: 'kost', seed: 217 },
    { x: 58.2, z: -2.4, width: 5.6, depth: 5.2, wallTopY: 3.9, rotY: 0.05, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', seed: 226 },
    { x: 65.4, z: -10.8, width: 5.8, depth: 5.4, wallTopY: 4.6, rotY: -Math.PI / 2, archetype: 'ASBES_SHED', wallVariant: 'cement', seed: 227 },
    { x: 64.4, z: 33.8, width: 5.6, depth: 5.2, wallTopY: 4.8, rotY: Math.PI, archetype: 'YELLOW_KOST', seed: 228 },
    { x: 21.8, z: -28.6, width: 5.4, depth: 4.8, wallTopY: 3.8, rotY: 0.14, archetype: 'RUSTY_ZINC_BRICKS', wallVariant: 'brick', seed: 219 },
    { x: 16.4, z: -26.2, width: 5.8, depth: 5.2, wallTopY: 4.4, rotY: -0.08, archetype: 'TERRACOTTA_GABLE', wallVariant: 'cement', seed: 220 },
    { x: 63.6, z: -24.5, width: 6.0, depth: 5.4, wallTopY: 4.8, rotY: 0.1, archetype: 'YELLOW_KOST', seed: 221 },
    { x: 64.2, z: -17.0, width: 5.8, depth: 5.4, wallTopY: 4.6, rotY: -0.06, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', seed: 222 },

    // --- RING 3: UPPER HILLSIDE RIDGE TIER (d = 28..42m, framing the looping photo horizon!) ---
    { x: 13.5, z: -33.5, width: 6.6, depth: 5.6, wallTopY: 5.8, rotY: 0.15, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', seed: 301 },
    { x: 20.5, z: -39.5, width: 6.4, depth: 5.8, wallTopY: 6.2, rotY: -0.08, archetype: 'ASBES_SHED', wallVariant: 'cement', seed: 302 },
    { x: 28.5, z: -41.5, width: 6.8, depth: 5.8, wallTopY: 6.5, rotY: 0.06, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', hasWaterTank: true, seed: 303 },
    { x: 36.2, z: -41.8, width: 6.6, depth: 5.6, wallTopY: 6.4, rotY: -0.04, archetype: 'CREAM_BLOCK_KOST', seed: 304 },
    { x: 43.8, z: -41.6, width: 6.8, depth: 5.8, wallTopY: 6.8, rotY: 0.05, archetype: 'RUSTY_ZINC_BRICKS', wallVariant: 'cement', hasAntenna: true, seed: 305 },
    { x: 51.6, z: -41.0, width: 7.0, depth: 5.8, wallTopY: 7.2, rotY: -0.07, archetype: 'YELLOW_KOST', hasWaterTank: true, seed: 306 },
    { x: 59.2, z: -38.8, width: 6.6, depth: 5.6, wallTopY: 6.8, rotY: 0.1, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', seed: 307 },
    { x: 66.2, z: -33.0, width: 6.4, depth: 5.6, wallTopY: 6.4, rotY: -0.12, archetype: 'ASBES_SHED', wallVariant: 'cement', seed: 308 },
    { x: 11.8, z: -22.5, width: 6.4, depth: 5.8, wallTopY: 5.8, rotY: 0.08, archetype: 'CREAM_BLOCK_KOST', seed: 309 },
    { x: 11.6, z: -13.5, width: 6.2, depth: 5.8, wallTopY: 5.6, rotY: -0.06, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', seed: 310 },
    { x: 12.0, z: -4.5, width: 6.4, depth: 5.8, wallTopY: 5.4, rotY: 0.05, archetype: 'YELLOW_KOST', seed: 311 },
    { x: 11.6, z: 1.8, width: 6.4, depth: 5.4, wallTopY: 5.6, rotY: -0.04, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', hasWaterTank: true, seed: 313 },
    { x: 9.2, z: 25.8, width: 6.4, depth: 5.8, wallTopY: 5.8, rotY: 0.08, archetype: 'RUSTY_ZINC_BRICKS', wallVariant: 'cement', seed: 314 },
    { x: 11.8, z: 33.2, width: 6.6, depth: 5.8, wallTopY: 5.9, rotY: -0.05, archetype: 'ASBES_SHED', wallVariant: 'brick', seed: 315 },
    { x: 5.2, z: -26.0, width: 6.8, depth: 6.0, wallTopY: 6.8, rotY: 0.06, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', seed: 316 },
    { x: 4.8, z: -17.8, width: 6.8, depth: 6.0, wallTopY: 6.6, rotY: -0.08, archetype: 'ASBES_SHED', wallVariant: 'cement', seed: 317 },
    { x: 5.0, z: -9.4, width: 6.8, depth: 6.0, wallTopY: 6.5, rotY: 0.04, archetype: 'CREAM_BLOCK_KOST', seed: 318 },
    { x: 5.2, z: -1.0, width: 6.8, depth: 6.0, wallTopY: 6.6, rotY: -0.05, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', seed: 319 },
    { x: 5.4, z: 3.2, width: 6.8, depth: 5.6, wallTopY: 6.8, rotY: 0.06, archetype: 'YELLOW_KOST', seed: 320 },
    { x: 5.4, z: 24.8, width: 6.8, depth: 6.0, wallTopY: 6.7, rotY: -0.04, archetype: 'RUSTY_ZINC_BRICKS', wallVariant: 'cement', seed: 321 },
    { x: 68.5, z: -9.5, width: 6.4, depth: 5.8, wallTopY: 5.8, rotY: -0.08, archetype: 'TERRACOTTA_GABLE', wallVariant: 'cement', seed: 312 },
    { x: 74.6, z: -12.2, width: 6.4, depth: 5.8, wallTopY: 5.9, rotY: 0.06, archetype: 'ASBES_SHED', wallVariant: 'brick', seed: 322 },
    { x: 82.8, z: -13.4, width: 6.6, depth: 5.4, wallTopY: 6.0, rotY: -0.05, archetype: 'TERRACOTTA_GABLE', wallVariant: 'kost', seed: 323 },
    { x: 69.0, z: 35.6, width: 6.6, depth: 5.8, wallTopY: 6.1, rotY: 0.08, archetype: 'CREAM_BLOCK_KOST', seed: 324 },

    // --- SOUTH SKYLINE BEHIND JL. DIPATI UKUR COLONIAL FRONT (z >= 33.0) ---
    { x: 25.0, z: 33.4, width: 5.4, depth: 5.0, wallTopY: 5.6, rotY: Math.PI, archetype: 'TERRACOTTA_GABLE', wallVariant: 'kost', seed: 401 },
    { x: 31.2, z: 33.4, width: 5.6, depth: 5.0, wallTopY: 5.8, rotY: Math.PI, archetype: 'YELLOW_KOST', seed: 402 },
    { x: 37.6, z: 33.6, width: 5.6, depth: 5.0, wallTopY: 5.6, rotY: Math.PI, archetype: 'ASBES_SHED', wallVariant: 'cement', seed: 403 },
    { x: 43.8, z: 33.4, width: 5.4, depth: 5.0, wallTopY: 5.5, rotY: Math.PI, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', seed: 404 },
    { x: 50.0, z: 33.6, width: 5.6, depth: 5.0, wallTopY: 5.9, rotY: Math.PI, archetype: 'BALCONY_LAUNDRY', wallVariant: 'kost', seed: 405 },
    { x: 56.2, z: 33.4, width: 5.4, depth: 5.0, wallTopY: 5.7, rotY: Math.PI, archetype: 'RUSTY_ZINC_BRICKS', wallVariant: 'cement', seed: 406 },
    // Second elevated South hillside tier closing off the horizon behind Jl. Dipati Ukur
    { x: 18.0, z: 40.4, width: 6.4, depth: 5.6, wallTopY: 7.2, rotY: Math.PI + 0.06, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', seed: 407 },
    { x: 26.2, z: 40.6, width: 6.6, depth: 5.6, wallTopY: 7.4, rotY: Math.PI - 0.04, archetype: 'CREAM_BLOCK_KOST', seed: 408 },
    { x: 34.4, z: 40.8, width: 6.6, depth: 5.6, wallTopY: 7.3, rotY: Math.PI + 0.05, archetype: 'RUSTY_ZINC_BRICKS', wallVariant: 'cement', seed: 409 },
    { x: 42.6, z: 40.6, width: 6.6, depth: 5.6, wallTopY: 7.5, rotY: Math.PI - 0.05, archetype: 'YELLOW_KOST', hasWaterTank: true, seed: 410 },
    { x: 50.8, z: 40.8, width: 6.6, depth: 5.6, wallTopY: 7.4, rotY: Math.PI + 0.04, archetype: 'TERRACOTTA_GABLE', wallVariant: 'brick', seed: 411 },
    { x: 59.0, z: 40.4, width: 6.4, depth: 5.6, wallTopY: 7.2, rotY: Math.PI - 0.06, archetype: 'ASBES_SHED', wallVariant: 'cement', seed: 412 },
  ];

  for (const spec of houseSpecs) {
    if (embedded && spec.z > 2.5) continue;
    addKampungHouse(spec);
  }

  root.add(housesGroup);

  // =========================================================================
  // 4. LUSH MULTI-CLUSTER TROPICAL TREES, UTILITY POLES & OVERHEAD CABLES
  // =========================================================================
  const treesAndCablesGroup = new THREE.Group();
  treesAndCablesGroup.name = 'BetuahKampungTreesAndCables';

  const canopyGeo = trackGeo(createTreeCrown());
  const trunkGeo = trackGeo(createTreeTrunk());

  interface PalmSlot {
    slotGroup: THREE.Group;
    fallbackGroup: THREE.Group;
    targetHeight: number;
    rotY: number;
  }
  const palmSlots: PalmSlot[] = [];
  const loadedTreeRoots: THREE.Object3D[] = [];

  const addTropicalTree = (
    tx: number,
    tz: number,
    canopyCenterY: number,
    radius: number,
    seed: number,
    modelKey: BetuahExteriorTreeKey
  ): void => {
    const rng = createSeededRng(seed);
    const slotGroup = new THREE.Group();
    slotGroup.name = 'BetuahExteriorTree';
    slotGroup.position.set(tx, FOUNDATION_BOTTOM_Y, tz);

    // Match the Blender tree's origin and branch spread to the existing planting.
    const fallbackGroup = new THREE.Group();
    const trunkH = canopyCenterY - FOUNDATION_BOTTOM_Y;
    const heightScale = trunkH / 4.35;
    const reach = radius / 2.55;
    const trunk = new THREE.Mesh(trunkGeo, treeTrunkMat);
    trunk.scale.set(reach, heightScale, reach);
    trunk.position.y = 1.8 * heightScale;
    const canopy = new THREE.Mesh(canopyGeo, foliageMat);
    canopy.position.y = trunkH;
    canopy.scale.set(radius * 1.2, radius * 1.05, radius);
    fallbackGroup.rotation.y = rng() * Math.PI * 2;
    fallbackGroup.add(trunk, canopy);
    slotGroup.add(fallbackGroup);
    treesAndCablesGroup.add(slotGroup);

    // Only palms need a separate model. Never swap the cutouts for solid crowns.
    if (modelKey === 'palm1') {
      palmSlots.push({
        slotGroup,
        fallbackGroup,
        targetHeight: Math.max(4.5, trunkH + radius * 1.05),
        rotY: ((seed * 47) % 628) / 100,
      });
    }
  };

  const treePlacements: Array<[number, number, number, number, number, BetuahExteriorTreeKey]> = [
    [21.8, -37.2, 8.6, 3.2, 501, 'common3'],
    [26.2, -39.8, 9.2, 3.0, 502, 'common1'],
    [18.2, -32.2, 7.2, 2.5, 503, 'common5'],
    [32.5, -39.5, 7.8, 2.4, 504, 'common3'],
    [40.8, -38.5, 7.5, 2.2, 505, 'palm1'],
    [48.2, -38.2, 7.4, 2.1, 506, 'common1'],
    [56.2, -35.0, 7.8, 2.3, 507, 'common5'],
    [49.8, -26.8, 4.6, 1.7, 510, 'palm1'],
    [20.2, -7.8, 5.2, 1.9, 511, 'common3'],
    [15.4, 2.2, 6.2, 2.2, 515, 'common1'],
    [13.8, 22.4, 6.8, 2.3, 516, 'palm1'],
    [56.0, -18.5, 5.6, 1.9, 512, 'common5'],
    [62.0, 2.5, 6.2, 2.2, 517, 'common3'],
    [22.6, 20.1, 6.4, 2.2, 513, 'common1'],
    [56.8, 20.1, 6.2, 2.2, 514, 'common3'],
    [34.6, 20.2, 6.8, 2.4, 518, 'common5'],
    [45.8, 20.2, 6.6, 2.3, 519, 'common1'],
  ];
  for (const [tx, tz, cy, r, seed, key] of treePlacements) {
    if (embedded && tz > 4.0) continue;
    addTropicalTree(tx, tz, cy, r, seed, key);
  }

  // Grounded Bandung utility poles (tiang listrik PLN) + drooping overhead power cables
  const poleTops: Array<[number, number, number]> = [
    [32.6, 6.2, -20.5],
    [42.8, 6.4, -20.6],
    [50.2, 6.2, -20.2],
    [32.4, 6.1, -11.5],
    [32.4, 6.0, -2.5],
    [33.8, 6.4, -29.8],
    [46.8, 6.6, -29.6],
    [34.2, 5.8, 9.05],
  ];
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.13, 1.0, 8));
  for (const [px, topY, pz] of poleTops) {
    if (embedded && pz > 4.0) continue;
    const ph = topY - FOUNDATION_BOTTOM_Y;
    const pole = new THREE.Mesh(poleGeo, darkIronMat);
    pole.scale.set(1, ph, 1);
    pole.position.set(px, FOUNDATION_BOTTOM_Y + ph / 2, pz);
    treesAndCablesGroup.add(pole);
    // Cross-arm insulator bar near top of pole
    addBox(treesAndCablesGroup, 0.72, 0.05, 0.05, px, topY - 0.25, pz, darkIronMat);
  }

  const cablePairs: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [0, 3],
    [3, 4],
    [0, 5],
    [1, 6],
    [5, 6],
  ];
  for (const [aIdx, bIdx] of cablePairs) {
    const a = poleTops[aIdx];
    const b = poleTops[bIdx];
    for (const dropOffset of [0, 0.24]) {
      const midX = (a[0] + b[0]) / 2;
      const midZ = (a[2] + b[2]) / 2;
      const midY = (a[1] + b[1]) / 2 - 0.58 - dropOffset;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(a[0], a[1] - 0.18 - dropOffset, a[2]),
        new THREE.Vector3(midX, midY, midZ),
        new THREE.Vector3(b[0], b[1] - 0.18 - dropOffset, b[2]),
      ]);
      const wire = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(curve, 12, 0.014, 4, false)),
        darkIronMat
      );
      treesAndCablesGroup.add(wire);
    }
  }
  const photoLandmarks = buildBetuahPhotoLandmarks({
    housesGroup,
    treesGroup: treesAndCablesGroup,
    sharedMats: {
      brickMat,
      cementMat,
      gentengMat,
      asbesMat,
      sengKaratMat,
      darkWindowMat,
      darkIronMat,
      terracottaRidgeMat,
      tankOrangeMat,
      treeTrunkMat,
      laundryMats,
    },
  });

  root.add(treesAndCablesGroup);

  // =========================================================================
  // 5. SEAMLESS LOOPING 360-DEGREE BANDUNG PHOTO PANORAMA + CLOUDY SKY DOME
  // =========================================================================
  const skyPanoramaGroup = new THREE.Group();
  skyPanoramaGroup.name = 'BetuahSkyPanorama';

  const panoramaMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: fallbackPanoramaMap ?? undefined,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  // Expanded sky cylinder enclosing both Warmindo Betuah (x=40) and Kampus UNIKOM (x=128..150) seamlessly
  const panoramaCylinder = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(126, 126, 118, 56, 1, true)),
    panoramaMat
  );
  panoramaCylinder.name = 'BetuahLoopingBackdropCylinder';
  panoramaCylinder.position.set(BETUAH_ORIGIN.x + 42, 22.0, -4.0);
  panoramaCylinder.renderOrder = -2;
  skyPanoramaGroup.add(panoramaCylinder);

  // Overhead cloudy sky dome closing the zenith seamlessly above the cylinder top
  const skyDomeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: skyDomeMap ?? undefined,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  const skyDome = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(129, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.48)),
    skyDomeMat
  );
  skyDome.name = 'BetuahCloudySkyDome';
  skyDome.position.set(BETUAH_ORIGIN.x + 42, 22.0, -4.0);
  skyDome.renderOrder = -3;
  skyPanoramaGroup.add(skyDome);

  if (!embedded) {
    root.add(skyPanoramaGroup);
  }
  parent.add(root);

  if (!embedded && options.loadPhotoBackdrop !== false) {
    try {
      const loader = new THREE.TextureLoader();
      loader.load(
        BETUAH_BACKDROP_TEXTURE_URL,
        (photoTex) => {
          if (disposed) {
            photoTex.dispose();
            return;
          }
          photoTex.wrapS = THREE.MirroredRepeatWrapping;
          photoTex.wrapT = THREE.ClampToEdgeWrapping;
          photoTex.repeat.set(10, 1);
          photoTex.colorSpace = THREE.SRGBColorSpace;
          photoTex.needsUpdate = true;
          textures.push(photoTex);
          panoramaMat.map = photoTex;
          panoramaMat.needsUpdate = true;
        },
        undefined,
        () => {
          // Keep procedural Bandung hillside fallback cleanly on offline/asset error
        }
      );
    } catch {
      // Ignore loader errors in constrained test environments
    }

    if (palmSlots.length) {
      const gltfLoader = new GLTFLoader();
      const modelUrl = BETUAH_EXTERIOR_TREE_MODELS.palm1;
      try {
        gltfLoader.load(
          modelUrl,
          (gltf) => {
            if (disposed) {
              gltf.scene.traverse((obj) => {
                if (obj instanceof THREE.Mesh) obj.geometry?.dispose();
              });
              return;
            }
            // Convert heavy PBR tree materials once into fast Lambert preserving original bark/leaf colors
            const matMap = new Map<THREE.Material, THREE.MeshLambertMaterial>();
            gltf.scene.traverse((obj) => {
              if (!(obj instanceof THREE.Mesh)) return;
              const convertMat = (src: THREE.Material): THREE.MeshLambertMaterial => {
                const cached = matMap.get(src);
                if (cached) return cached;
                const std = src as THREE.MeshStandardMaterial;
                const lambert = trackMat(
                  new THREE.MeshLambertMaterial({
                    color: std.color ? std.color.clone() : new THREE.Color(0x3a7a38),
                    map: std.map ?? undefined,
                    side: std.side ?? THREE.FrontSide,
                  })
                );
                if (std.map) textures.push(std.map);
                matMap.set(src, lambert);
                return lambert;
              };
              if (Array.isArray(obj.material)) {
                obj.material = obj.material.map(convertMat);
              } else if (obj.material) {
                obj.material = convertMat(obj.material);
              }
            });

            loadedTreeRoots.push(gltf.scene);
            const rawBox = new THREE.Box3().setFromObject(gltf.scene);
            const rawSize = new THREE.Vector3();
            const rawCenter = new THREE.Vector3();
            rawBox.getSize(rawSize);
            rawBox.getCenter(rawCenter);
            const baseH = Math.max(0.01, rawSize.y);

            for (const slot of palmSlots) {
              const instance = gltf.scene.clone(true);
              const scale = slot.targetHeight / baseH;
              instance.scale.setScalar(scale);
              instance.position.set(
                -rawCenter.x * scale,
                -rawBox.min.y * scale,
                -rawCenter.z * scale
              );
              const wrapper = new THREE.Group();
              wrapper.rotation.y = slot.rotY;
              wrapper.add(instance);
              slot.slotGroup.add(wrapper);
              slot.fallbackGroup.visible = false;
            }
          },
          undefined,
          () => {
            // Keep the Blender trees visible on network/asset failure
          }
        );
      } catch {
        // Ignore loader errors in constrained test environments
      }
    }
  }

  return {
    group: root,
    dispose: () => {
      disposed = true;
      parent.remove(root);
      for (const treeRoot of loadedTreeRoots) {
        treeRoot.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
          }
        });
      }
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
      photoLandmarks.dispose();
    },
  };
}
