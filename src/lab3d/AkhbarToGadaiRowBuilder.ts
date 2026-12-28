import { createBranchSpray, treeFoliage } from './TreeAssets';
import * as THREE from 'three';
import type { NorthToBetuahBikeSlot } from './DipatiUkurNorthToBetuahBuilder';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import { AKHBAR_GADAI_ORIGIN, AKHBAR_GADAI_PLAN as P } from './akhbarToGadaiLayout';

export interface AkhbarToGadaiZoneHandle {
  group: THREE.Group;
  bikeSlots: NorthToBetuahBikeSlot[];
  dispose: () => void;
}

const BRAND_URLS = {
  basoAciCheesy: '/textures/unikom/brands/baso_aci_cheesy_mania.jpg',
  esTeler88: '/textures/unikom/brands/es_teler_88_wrap.jpg',
} as const;

/** One corrugated-sheet texture repeat = 4 ribs = 0.72m (0.18m rib pitch counted on the photo). */
const RIB_TILE = 0.72;
const SIGN_ATLAS_W = 2048;
const SIGN_ATLAS_GUTTER = 6;

type Draw2D = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

interface AtlasRect {
  x: number;
  y: number;
  w: number;
  h: number;
  draw: Draw2D;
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

/** Deterministic 0..1 noise so stone and paving patterns are identical on every load. */
function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Photo-matched rebuild of the Jl. Dipati Ukur West-side row between Akhbar Digital Printing and the next
 * ruko (zone-local z = 0 .. -29.2, facing East onto the street):
 *
 *  1. Dokter Gigi            green corrugated fascia, aluminium glass door bay, wall board, post sign, tree + bench
 *  2. Baso Aci Tulang Muda   red corrugated fascia that swings out diagonally over a railed dining terrace,
 *                            round logo, drum lightbox, CHEESY MANIA board with fenced planter, 660L bin
 *  3. Juice kiosk + the three-storey stair building behind it (wood-picket steel stair, Dirgahayu banner)
 *  4. Gadai Elektronik       flagstone driveway, stone-clad shopfront under the BUNGA 5% banner, blade signs on
 *                            the pole cluster, yellow three-storey rear building with the rooftop billboard
 *
 * Heights and widths come from the four street photos of this row (see akhbarToGadaiLayout.ts).
 * The photos are measuring references only; every sign is redrawn on a canvas atlas.
 */
export function buildAkhbarToGadaiZone(options: { groundY: number }): AkhbarToGadaiZoneHandle {
  const group = new THREE.Group();
  group.name = 'AkhbarToGadaiRow';
  group.position.set(AKHBAR_GADAI_ORIGIN.x, options.groundY, AKHBAR_GADAI_ORIGIN.z);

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

  const flat = (hex: number, roughness = 0.82, metalness = 0): THREE.MeshStandardMaterial =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness, metalness }));

  const repeatTex = (size: number, draw: Draw2D): THREE.CanvasTexture | undefined => {
    const res = makeCanvas(size, size);
    if (!res) return undefined;
    draw(res.ctx, size, size);
    const tex = trackTex(new THREE.CanvasTexture(res.canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };

  // ---------------------------------------------------------------------------------------------
  // MATERIALS
  // ---------------------------------------------------------------------------------------------
  // One neutral rib texture tinted per material, so every corrugated sheet shares a single draw call.
  const ribTex = repeatTex(64, (ctx, w, h) => {
    ctx.fillStyle = '#e9e9e9';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i += 1) {
      const x = i * 16;
      ctx.fillStyle = 'rgba(0,0,0,0.30)';
      ctx.fillRect(x, 0, 3, h);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(x + 3, 0, 3, h);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(x + 9, 0, 4, h);
    }
  });
  const ribMat = (hex: number, roughness = 0.56, metalness = 0.18): THREE.MeshStandardMaterial =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, map: ribTex, roughness, metalness }));
  const greenRibMat = ribMat(0x1f8a4c);
  const redRibMat = ribMat(0xc0322b);
  const zincRibMat = ribMat(0xb4b9bd, 0.5, 0.3);
  const whiteRibMat = ribMat(0xe2e3e0, 0.6, 0.12);
  const rustRibMat = ribMat(0xa9683c, 0.74, 0.1);

  // Hexagonal concrete pavers of the shared forecourt (one texture repeat = 0.9m x 0.78m, 0.3m pavers)
  const hexPaveTex = repeatTex(256, (ctx, w, h) => {
    ctx.fillStyle = '#5d5f5e';
    ctx.fillRect(0, 0, w, h);
    const r = w / 6;
    const dx = r * 1.5;
    const dy = (h / 3) * 1.0;
    for (let col = -1; col <= 4; col += 1) {
      for (let row = -1; row <= 3; row += 1) {
        const cx = col * dx + r * 0.5;
        const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
        const tone = 132 + Math.round(hash01((((col % 4) + 4) % 4) * 7 + (((row % 3) + 3) % 3) * 13 + 41) * 26);
        ctx.fillStyle = `rgb(${tone},${tone},${tone - 4})`;
        ctx.beginPath();
        for (let k = 0; k < 6; k += 1) {
          const a = (Math.PI / 3) * k;
          const px = cx + Math.cos(a) * (r - 3);
          const py = cy + Math.sin(a) * (dy / 2 - 3) * 1.15;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  });
  const hexPaveMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: hexPaveTex, roughness: 0.93 }));

  // Irregular pale flagstones with dark joints (Gadai driveway)
  const drawRubble = (ctx: CanvasRenderingContext2D, w: number, h: number, joint: string, base: number, spread: number, warm: number) => {
    ctx.fillStyle = joint;
    ctx.fillRect(0, 0, w, h);
    const cells = 5;
    const cell = w / cells;
    for (let ix = -1; ix <= cells; ix += 1) {
      for (let iz = -1; iz <= cells; iz += 1) {
        const seed = ((ix + cells) % cells) * 17 + ((iz + cells) % cells) * 31;
        const cx = (ix + 0.5 + (hash01(seed + 1) - 0.5) * 0.5) * cell;
        const cy = (iz + 0.5 + (hash01(seed + 2) - 0.5) * 0.5) * cell;
        const tone = base + Math.round(hash01(seed + 3) * spread);
        ctx.fillStyle = `rgb(${tone + warm},${tone},${tone - warm})`;
        ctx.beginPath();
        const sides = 5 + Math.floor(hash01(seed + 4) * 3);
        for (let k = 0; k < sides; k += 1) {
          const a = (Math.PI * 2 * k) / sides + hash01(seed + 5) * 0.8;
          const rad = cell * (0.58 + hash01(seed + 6 + k) * 0.16);
          const px = cx + Math.cos(a) * rad;
          const py = cy + Math.sin(a) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = joint;
        ctx.lineWidth = w / 44;
        ctx.stroke();
      }
    }
  };
  const flagstoneTex = repeatTex(256, (ctx, w, h) => drawRubble(ctx, w, h, '#4a4744', 150, 46, 6));
  const flagstoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: flagstoneTex, roughness: 0.9 }));
  const rubbleTex = repeatTex(256, (ctx, w, h) => drawRubble(ctx, w, h, '#232323', 74, 44, 2));
  const rubbleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: rubbleTex, roughness: 0.94 }));

  const creamWallMat = flat(0xe6dcc0, 0.86);
  const paleCreamMat = flat(0xefe7d2, 0.86);
  const yellowWallMat = flat(0xe3c684, 0.86);
  const ochreLedgeMat = flat(0xd39a3e, 0.8);
  const cementGreyMat = flat(0x8d8c88, 0.93);
  const cementPatchMat = flat(0x77767a, 0.94);
  const ceilingDarkMat = flat(0x2a2b2e, 0.9);
  const darkInteriorMat = flat(0x1b1c1f, 0.92);
  const redInteriorMat = flat(0x8f1f1c, 0.8);
  const warmInteriorMat = flat(0xe7d8ba, 0.84);
  const tileFloorMat = flat(0xb7b1a5, 0.62);
  const porchTileMat = flat(0x76849a, 0.58);
  const whiteTrimMat = flat(0xf2f2ee, 0.5, 0.05);
  const alumMat = flat(0xc3c9cf, 0.34, 0.6);
  const blackSteelMat = flat(0x17181b, 0.5, 0.5);
  const meshPanelMat = flat(0x34373b, 0.7, 0.3);
  const greySteelMat = flat(0x8b9198, 0.45, 0.55);
  const rustSteelMat = flat(0x3e2c24, 0.72, 0.35);
  const woodMat = flat(0x7a5232, 0.8);
  const darkWoodMat = flat(0x3d2819, 0.78);
  const weatheredWoodMat = flat(0x8b7257, 0.9);
  const counterTopMat = flat(0xe5e0d3, 0.5);
  const orangeMat = flat(0xea580c, 0.55);
  const orangeDoorMat = flat(0xb86a2a, 0.7);
  const redMat = flat(0xd42a25, 0.62);
  const boothRedMat = flat(0x7c2a22, 0.7);
  const flagWhiteMat = flat(0xf6f4ef, 0.72);
  const yellowPaintMat = flat(0xe9c21a, 0.55, 0.1);
  const yellowDoorMat = flat(0xd9a521, 0.6);
  const tealPlasticMat = flat(0x1a9c8e, 0.5);
  const binGreenMat = flat(0x1f9a45, 0.6);
  const binLidMat = flat(0x177c37, 0.6);
  const binGreyMat = flat(0x5b6066, 0.66);
  const rubberMat = flat(0x111214, 0.9);
  const meterBoxMat = flat(0xdcdcd6, 0.6, 0.2);
  const tarpWhiteMat = flat(0xe7e9ea, 0.75);
  const polyGreyMat = flat(0x8d96a0, 0.5, 0.1);
  const pvcWhiteMat = flat(0xe9e8e2, 0.5);
  const soilMat = flat(0x4a3a2c, 0.95);
  const trunkMat = flat(0x5a4636, 0.95);
  const leafDarkMat = flat(0x24562a, 0.82);
  const leafMidMat = flat(0x3f7d33, 0.8);
  const leafLightMat = flat(0x5d9a3f, 0.8);
  const leafBurgundyMat = flat(0x6a2338, 0.8);
  const fruitOrangeMat = flat(0xf08a1c, 0.6);
  const fruitGreenMat = flat(0x7fb23a, 0.6);
  const fruitYellowMat = flat(0xf2cf3a, 0.6);
  const bagBlackMat = flat(0x141416, 0.5);
  const blueSignEdgeMat = flat(0x1c3f8a, 0.55);
  const shopGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x223140,
      roughness: 0.14,
      metalness: 0.3,
      transparent: true,
      opacity: 0.55,
    })
  );
  const darkGlassMat = flat(0x1a222b, 0.2, 0.4);

  // ---------------------------------------------------------------------------------------------
  // GEOMETRY HELPERS
  // ---------------------------------------------------------------------------------------------
  const box = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = false
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  /** Box spanning explicit min/max bounds. */
  const span = (
    parent: THREE.Object3D,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    mat: THREE.Material,
    castShadow = false
  ): THREE.Mesh =>
    box(
      parent,
      Math.abs(x1 - x0),
      Math.abs(y1 - y0),
      Math.abs(z1 - z0),
      (x0 + x1) / 2,
      (y0 + y1) / 2,
      (z0 + z1) / 2,
      mat,
      castShadow
    );

  /** Box whose UVs repeat in metres (tileU along the horizontal run, tileV vertically). */
  const texBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    tileU: number,
    tileV: number,
    opts?: { swapTop?: boolean; castShadow?: boolean }
  ): THREE.Mesh => {
    const geo = trackGeo(new THREE.BoxGeometry(w, h, d));
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    // BoxGeometry face order: +x, -x, +y, -y, +z, -z (4 vertices each)
    const scales: Array<[number, number]> = [
      [d / tileU, h / tileV],
      [d / tileU, h / tileV],
      [w / tileU, d / tileV],
      [w / tileU, d / tileV],
      [w / tileU, h / tileV],
      [w / tileU, h / tileV],
    ];
    for (let face = 0; face < 6; face += 1) {
      const [su, sv] = scales[face];
      const top = face === 2 || face === 3;
      for (let k = 0; k < 4; k += 1) {
        const i = face * 4 + k;
        const u = uv.getX(i);
        const v = uv.getY(i);
        if (top && opts?.swapTop) uv.setXY(i, (v * d) / tileU, (u * w) / tileV);
        else uv.setXY(i, u * su, v * sv);
      }
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = opts?.castShadow ?? false;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  /** Vertical corrugated sheet (ribs run up/down). */
  const ribSheet = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true
  ): THREE.Mesh => texBox(parent, w, h, d, x, y, z, mat, RIB_TILE, h, { castShadow });

  /** Corrugated roof sheet whose ribs run along X (down the slope towards the street). */
  const ribRoof = (
    parent: THREE.Object3D,
    w: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    slopeZ = 0
  ): THREE.Mesh => {
    const mesh = texBox(parent, w, 0.05, d, x, y, z, mat, RIB_TILE, w, { swapTop: true, castShadow: true });
    mesh.rotation.z = slopeZ;
    return mesh;
  };

  const cyl = (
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
    const mesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rTop, rBot, h, seg)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const blob = (
    parent: THREE.Object3D,
    r: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    sx = 1,
    sy = 1,
    sz = 1,
    detail = 0
  ): THREE.Mesh => {
    const mesh = detail > 0
      ? new THREE.Mesh(trackGeo(createBranchSpray(2 * r)), treeFoliage(mat))
      : new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(r, 0)), mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = detail > 0;
    parent.add(mesh);
    return mesh;
  };

  /** Flat slab over an arbitrary plan polygon given as [x, z] points (y0 = underside, h = thickness). */
  const polySlab = (
    parent: THREE.Object3D,
    pts: ReadonlyArray<readonly [number, number]>,
    y0: number,
    h: number,
    mat: THREE.Material,
    castShadow = false
  ): THREE.Mesh => {
    const shape = new THREE.Shape();
    pts.forEach(([x, z], i) => {
      if (i === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();
    const geo = trackGeo(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }));
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = y0;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  interface WallSeg {
    len: number;
    kind: 'solid' | 'open' | 'glass';
    sill?: number;
    head?: number;
    mat?: THREE.Material;
  }
  /** East-facing wall built from solid piers, openings and glazed bays, running from zStart towards -Z. */
  const wallRun = (
    parent: THREE.Object3D,
    x: number,
    zStart: number,
    height: number,
    thickness: number,
    segs: readonly WallSeg[],
    wallMat: THREE.Material,
    texTile?: number
  ) => {
    let z = zStart;
    const piece = (h: number, len: number, yc: number, zc: number, mat: THREE.Material) => {
      if (texTile && mat === wallMat) texBox(parent, thickness, h, len, x, yc, zc, mat, texTile, texTile);
      else box(parent, thickness, h, len, x, yc, zc, mat);
    };
    for (const s of segs) {
      const zc = z - s.len / 2;
      const mat = s.mat ?? wallMat;
      if (s.kind === 'solid') {
        piece(height, s.len, height / 2, zc, mat);
      } else {
        const sill = s.sill ?? 0;
        const head = s.head ?? height;
        if (sill > 0) piece(sill, s.len, sill / 2, zc, mat);
        if (head < height) piece(height - head, s.len, (head + height) / 2, zc, mat);
        if (s.kind === 'glass') box(parent, 0.03, head - sill, s.len, x, (sill + head) / 2, zc, shopGlassMat);
      }
      z -= s.len;
    }
  };

  // ---------------------------------------------------------------------------------------------
  // SIGN ATLAS: every drawn sign shares one texture and one draw call
  // ---------------------------------------------------------------------------------------------
  const atlasRects: AtlasRect[] = [];
  const atlasUses: Array<{ geo: THREE.BufferGeometry; rect: AtlasRect }> = [];
  const signAtlasMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 }));

  const defineSign = (w: number, h: number, draw: Draw2D): AtlasRect => {
    const rect: AtlasRect = { x: 0, y: 0, w, h, draw };
    atlasRects.push(rect);
    return rect;
  };

  /** Sign face. rotY: 0 faces +Z, PI/2 faces +X (the street), PI faces -Z. */
  const signPlane = (
    parent: THREE.Object3D,
    rect: AtlasRect,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    rotY = Math.PI / 2
  ): THREE.Mesh => {
    const geo = trackGeo(new THREE.PlaneGeometry(w, h));
    atlasUses.push({ geo, rect });
    const mesh = new THREE.Mesh(geo, signAtlasMat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  const signDisc = (
    parent: THREE.Object3D,
    rect: AtlasRect,
    radius: number,
    x: number,
    y: number,
    z: number,
    rotY = Math.PI / 2
  ): THREE.Mesh => {
    const geo = trackGeo(new THREE.CircleGeometry(radius, 28));
    atlasUses.push({ geo, rect });
    const mesh = new THREE.Mesh(geo, signAtlasMat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  const text = (
    ctx: CanvasRenderingContext2D,
    str: string,
    x: number,
    y: number,
    font: string,
    fill: string,
    maxW?: number,
    align: CanvasTextAlign = 'center'
  ) => {
    ctx.font = font;
    ctx.fillStyle = fill;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    if (maxW) ctx.fillText(str, x, y, maxW);
    else ctx.fillText(str, x, y);
  };

  const starburst = (ctx: CanvasRenderingContext2D, cx: number, cy: number, rOut: number, rIn: number, points: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < points * 2; i += 1) {
      const a = (Math.PI * i) / points - Math.PI / 2;
      const r = i % 2 === 0 ? rOut : rIn;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r * 0.62;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };

  const arrow = (ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, thick: number, fill: string) => {
    const dir = Math.sign(x1 - x0);
    const head = thick * 2.6;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x0, y - thick / 2);
    ctx.lineTo(x1 - dir * head, y - thick / 2);
    ctx.lineTo(x1 - dir * head, y - thick * 1.5);
    ctx.lineTo(x1, y);
    ctx.lineTo(x1 - dir * head, y + thick * 1.5);
    ctx.lineTo(x1 - dir * head, y + thick / 2);
    ctx.lineTo(x0, y + thick / 2);
    ctx.closePath();
    ctx.fill();
  };

  const IMPACT = 'Impact, "Arial Black", "Arial Narrow Bold", sans-serif';
  const SANS = 'Arial, Helvetica, sans-serif';
  const GADAI_YELLOW = '#e9dc3c';
  const GADAI_RED = '#d2452c';

  const signDentistBoard = defineSign(512, 448, (ctx, w, h) => {
    ctx.fillStyle = '#f4f4f1';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    text(ctx, 'DOKTER GIGI', w / 2, 62, `900 60px ${SANS}`, '#111827', w - 60);
    text(ctx, 'drg. Hasiana Tatian, Sp.KG', w / 2, 128, `700 34px ${SANS}`, '#111827', w - 60);
    text(ctx, 'Spesialis Konservasi Gigi', w / 2, 176, `600 28px ${SANS}`, '#1f2937', w - 80);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(40, 206, w - 80, 3);
    text(ctx, 'PRAKTEK', 44, 244, `800 30px ${SANS}`, '#111827', undefined, 'left');
    text(ctx, 'Senin s/d Sabtu  :  08.00 - 11.00', 44, 292, `600 27px ${SANS}`, '#111827', w - 88, 'left');
    text(ctx, 'Senin s/d Kamis :  14.00 - 18.00', 44, 336, `600 27px ${SANS}`, '#111827', w - 88, 'left');
    text(ctx, 'Jl. Dipatiukur No. 88 A, Kota Bandung', w / 2, 398, `600 23px ${SANS}`, '#374151', w - 70);
  });

  const signDentistPost = defineSign(320, 448, (ctx, w, h) => {
    ctx.fillStyle = '#f6f6f3';
    ctx.fillRect(0, 0, w, h);
    text(ctx, 'DOKTER GIGI', w / 2, 58, `900 44px ${SANS}`, '#111827', w - 30);
    text(ctx, 'Drg. Hasiana T. Sp. KG', w / 2, 112, `700 25px ${SANS}`, '#111827', w - 30);
    ctx.fillStyle = '#111827';
    ctx.fillRect(22, 142, w - 44, 3);
    text(ctx, 'Praktek', 26, 180, `800 26px ${SANS}`, '#111827', undefined, 'left');
    text(ctx, 'Senin s/d Sabtu  08.00 - 11.00', 26, 230, `600 20px ${SANS}`, '#1f2937', w - 50, 'left');
    text(ctx, 'Senin s/d Kamis  14.00 - 18.00', 26, 270, `600 20px ${SANS}`, '#1f2937', w - 50, 'left');
    text(ctx, 'Jl. Dipatiukur No. 88 A', 26, 340, `600 19px ${SANS}`, '#374151', w - 50, 'left');
    text(ctx, 'Kota Bandung', 26, 374, `600 19px ${SANS}`, '#374151', w - 50, 'left');
  });

  const signBasoSlogan = defineSign(768, 160, (ctx, w, h) => {
    // Same red sheet as the fascia behind it, so only the raised white letters read
    ctx.fillStyle = '#b62f29';
    ctx.fillRect(0, 0, w, h);
    const pitch = w / (3.5 / 0.18);
    for (let x = 0; x < w; x += pitch) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, 0, pitch * 0.2, h);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + pitch * 0.55, 0, pitch * 0.22, h);
    }
    for (const [str, y] of [
      ['BASO ACI KUAH CIKRUH', 50],
      ['NO 1 DI BANDUNG', 116],
    ] as const) {
      text(ctx, str, w / 2 + 3, y + 4, `900 54px ${SANS}`, 'rgba(60,10,8,0.6)', w - 40);
      text(ctx, str, w / 2, y, `900 54px ${SANS}`, '#f1ece6', w - 40);
    }
  });

  const drawBowl = (ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) => {
    // Crisps standing in the bowl
    ctx.fillStyle = '#f6c443';
    for (const [dx, rot] of [
      [-0.5, -0.35],
      [-0.18, -0.08],
      [0.16, 0.14],
      [0.48, 0.38],
    ] as const) {
      ctx.save();
      ctx.translate(cx + dx * s, cy - s * 0.18);
      ctx.rotate(rot);
      ctx.fillRect(-s * 0.09, -s * 0.72, s * 0.18, s * 0.72);
      ctx.restore();
    }
    ctx.fillStyle = '#f1dba0';
    ctx.beginPath();
    ctx.ellipse(cx, cy - s * 0.12, s * 0.82, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8f1d1a';
    ctx.beginPath();
    ctx.ellipse(cx, cy - s * 0.1, s * 0.9, s * 0.62, 0, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#2a0b0a';
    ctx.lineWidth = s * 0.06;
    ctx.beginPath();
    ctx.ellipse(cx, cy - s * 0.1, s * 0.9, s * 0.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  };

  const signBasoLogo = defineSign(448, 448, (ctx, w, h) => {
    ctx.fillStyle = '#b62f29';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2a0b0a';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2473b';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 22, 0, Math.PI * 2);
    ctx.fill();
    drawBowl(ctx, w / 2, 196, 112);
    text(ctx, 'BASO ACI', w / 2 + 2, 298, `900 60px ${IMPACT}`, '#2a0b0a', 300);
    text(ctx, 'BASO ACI', w / 2, 294, `900 60px ${IMPACT}`, '#fbe9c8', 300);
    ctx.fillStyle = '#f6c443';
    ctx.fillRect(58, 332, w - 116, 62);
    ctx.strokeStyle = '#2a0b0a';
    ctx.lineWidth = 6;
    ctx.strokeRect(58, 332, w - 116, 62);
    text(ctx, 'TULANG MUDA', w / 2, 365, `900 46px ${IMPACT}`, '#7a1512', w - 140);
  });

  const signDrumFace = defineSign(320, 320, (ctx, w, h) => {
    ctx.fillStyle = '#f2f1ec';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c9322b';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 14, 0, Math.PI * 2);
    ctx.fill();
    drawBowl(ctx, w / 2, 132, 70);
    text(ctx, 'BASO ACI', w / 2, 196, `900 44px ${IMPACT}`, '#fbe9c8', 230);
    text(ctx, 'TULANG MUDA', w / 2, 246, `900 36px ${IMPACT}`, '#f6c443', 220);
  });

  const signBasoNeon = defineSign(384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#3a1512';
    ctx.fillRect(0, 0, w, h);
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 22;
    text(ctx, 'Baso Aci', w / 2, h / 2, 'italic 700 92px Georgia, "Times New Roman", serif', '#ffd98a', w - 50);
    ctx.shadowBlur = 0;
  });

  const signBasoMenu = defineSign(256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#f7ecd2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c9322b';
    ctx.fillRect(0, 0, w, 70);
    text(ctx, 'MENU', w / 2, 36, `900 44px ${IMPACT}`, '#fbe9c8');
    // Only the three items legible on the photographed CHEESY MANIA board
    const items: Array<[string, string]> = [
      ['Paket Baso Keju Lumer', '30K'],
      ['Tahu Baso Keju', '15K'],
      ['Keju Aroma', '12K'],
    ];
    text(ctx, 'CHEESY MANIA', w / 2, 112, `900 30px ${IMPACT}`, '#c9322b', w - 30);
    items.forEach(([name, price], i) => {
      const y = 176 + i * 62;
      text(ctx, name, 18, y, `700 21px ${SANS}`, '#3a1512', 170, 'left');
      text(ctx, price, w - 18, y, `900 22px ${SANS}`, '#c9322b', undefined, 'right');
    });
  });

  const signJuiceFlag = defineSign(192, 512, (ctx, w, h) => {
    ctx.fillStyle = '#fdfbf2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f6c443';
    ctx.fillRect(0, 150, w, 190);
    text(ctx, '88', w / 2, 76, `900 104px ${IMPACT}`, '#e43a8a', w - 20);
    text(ctx, 'ANEKA', w / 2, 196, `900 46px ${IMPACT}`, '#1f7a34', w - 20);
    text(ctx, 'JUICE', w / 2, 250, `900 58px ${IMPACT}`, '#d4301f', w - 20);
    text(ctx, 'ES TEH', w / 2, 306, `900 40px ${IMPACT}`, '#1f3f8a', w - 20);
    text(ctx, 'ES', w / 2, 384, `900 44px ${IMPACT}`, '#1f7a34', w - 20);
    text(ctx, 'KELAPA', w / 2, 432, `900 44px ${IMPACT}`, '#1f7a34', w - 20);
    text(ctx, 'MUDA', w / 2, 480, `900 44px ${IMPACT}`, '#d4301f', w - 20);
  });

  const signJuiceSide = defineSign(384, 256, (ctx, w, h) => {
    ctx.fillStyle = '#35a947';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f6c443';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h * 0.42);
    ctx.quadraticCurveTo(w / 2, h * 0.62, 0, h * 0.42);
    ctx.closePath();
    ctx.fill();
    text(ctx, 'ANEKA JUICE', w / 2, 64, `900 58px ${IMPACT}`, '#d4301f', w - 30);
    text(ctx, 'ES KELAPA', w / 2, 168, `900 54px ${IMPACT}`, '#fdfbf2', w - 30);
    text(ctx, 'MUDA', w / 2, 220, `900 48px ${IMPACT}`, '#fff27a', w - 30);
  });

  const signSegar = defineSign(256, 448, (ctx, w, h) => {
    ctx.fillStyle = '#f7f8f4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1f8a3a';
    ctx.fillRect(0, 0, w, 96);
    ctx.strokeStyle = '#1f8a3a';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    text(ctx, 'SEGAR', w / 2, 50, `900 70px ${IMPACT}`, '#f7f8f4', w - 30);
    text(ctx, 'JUMBO', w / 2, 154, `900 60px ${IMPACT}`, '#1f8a3a', w - 30);
    text(ctx, '5.000', w / 2, 222, `900 72px ${IMPACT}`, '#d4301f', w - 30);
    text(ctx, 'SEDANG', w / 2, 312, `900 56px ${IMPACT}`, '#1f8a3a', w - 30);
    text(ctx, '3.000', w / 2, 380, `900 72px ${IMPACT}`, '#d4301f', w - 30);
  });

  const signDirgahayu = defineSign(768, 144, (ctx, w, h) => {
    ctx.fillStyle = '#f4f1ea';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e2362b';
    ctx.fillRect(w * 0.6, 0, w * 0.4, h);
    // Slanted red speed stripes either side of the lettering
    for (const x0 of [26, 330]) {
      ctx.beginPath();
      ctx.moveTo(x0 + 34, 16);
      ctx.lineTo(x0 + 70, 16);
      ctx.lineTo(x0 + 36, h - 16);
      ctx.lineTo(x0, h - 16);
      ctx.closePath();
      ctx.fill();
    }
    text(ctx, 'DIRGAHAYU', 218, 58, `900 62px ${IMPACT}`, '#e2362b', 240);
    text(ctx, 'REPUBLIK INDONESIA', 218, 112, `800 22px ${SANS}`, '#b3261e', 230);
    ctx.fillStyle = '#f4f1ea';
    ctx.beginPath();
    ctx.arc(w * 0.66, h / 2, 46, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, 'RI', w * 0.66, h / 2 + 2, `900 44px ${IMPACT}`, '#e2362b');
  });

  const signRoster = defineSign(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#ecebe5';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2d2d2f';
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        const cx = c * 32 + 16;
        const cy = r * 32 + 16;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 11);
        ctx.lineTo(cx + 11, cy);
        ctx.lineTo(cx, cy + 11);
        ctx.lineTo(cx - 11, cy);
        ctx.closePath();
        ctx.fill();
      }
    }
  });

  const signGadaiBillboard = defineSign(768, 432, (ctx, w, h) => {
    ctx.fillStyle = GADAI_YELLOW;
    ctx.fillRect(0, 0, w, h);
    const split = Math.round(w * 0.69);
    text(ctx, 'GADAI', split / 2, 116, `900 188px ${IMPACT}`, GADAI_RED, split - 50);
    text(ctx, 'ELEKTRONIK', split / 2, 236, `900 58px ${SANS}`, GADAI_RED, split - 70);
    ctx.fillStyle = '#1f2330';
    ctx.fillRect(20, 282, split - 40, 40);
    text(ctx, 'TANPA BIAYA ADMIN  -  PINJAMAN TINGGI', split / 2, 303, `800 23px ${SANS}`, '#f4f1e4', split - 60);
    // Row of pawnable devices
    const icons = 6;
    for (let i = 0; i < icons; i += 1) {
      const ix = 44 + i * ((split - 88) / (icons - 1));
      ctx.fillStyle = '#1f2330';
      if (i % 3 === 0) ctx.fillRect(ix - 14, 342, 28, 54);
      else if (i % 3 === 1) ctx.fillRect(ix - 30, 350, 60, 38);
      else {
        ctx.fillRect(ix - 26, 344, 52, 34);
        ctx.fillRect(ix - 34, 380, 68, 8);
      }
      ctx.fillStyle = '#cfd6dd';
      if (i % 3 === 0) ctx.fillRect(ix - 10, 348, 20, 40);
      else if (i % 3 === 1) ctx.fillRect(ix - 25, 354, 50, 28);
      else ctx.fillRect(ix - 22, 348, 44, 26);
    }
    // Branch panel on the right
    ctx.strokeStyle = '#7a6a12';
    ctx.lineWidth = 4;
    ctx.strokeRect(split + 10, 18, w - split - 28, h - 36);
    const px = (split + w) / 2;
    ctx.strokeStyle = GADAI_RED;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(px, 76, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = GADAI_RED;
    ctx.fillRect(px - 16, 62, 32, 8);
    ctx.fillRect(px - 16, 78, 32, 8);
    ctx.fillRect(split + 44, 138, w - split - 96, 12);
    ctx.fillStyle = '#7a6a12';
    ctx.fillRect(split + 34, 176, w - split - 76, 3);
    text(ctx, 'CABANG', px, 216, `800 24px ${SANS}`, '#2a2a22', w - split - 48);
    text(ctx, 'DIPATIUKUR', px, 250, `900 28px ${SANS}`, '#2a2a22', w - split - 48);
    ctx.fillStyle = '#4a4630';
    for (const [y, inset] of [
      [310, 40],
      [334, 58],
      [358, 46],
    ] as const) {
      ctx.fillRect(split + inset, y, w - split - inset * 2 - 8, 7);
    }
  });

  const drawBlade = (ctx: CanvasRenderingContext2D, w: number, h: number, arrowToLeft: boolean) => {
    ctx.fillStyle = GADAI_YELLOW;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#8a7c16';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    text(ctx, 'GADAI', w / 2, 104, `900 196px ${IMPACT}`, GADAI_RED, w - 50);
    text(ctx, 'ELEKTRONIK', w / 2, 218, `900 62px ${SANS}`, '#1f2330', w - 70);
    text(ctx, 'BUNGA', w * 0.36, 304, `900 104px ${IMPACT}`, GADAI_RED, w * 0.58);
    starburst(ctx, w * 0.8, 302, 118, 74, 12, GADAI_RED);
    text(ctx, '5%', w * 0.8, 304, `900 58px ${SANS}`, '#f4f1e4');
    text(ctx, 'TANPA BIAYA ADMIN', w / 2, 388, `900 46px ${SANS}`, '#1f2330', w - 60);
    if (arrowToLeft) arrow(ctx, w - 60, 60, 452, 26, '#1f2330');
    else arrow(ctx, 60, w - 60, 452, 26, '#1f2330');
  };
  const signBladeNorth = defineSign(640, 512, (ctx, w, h) => drawBlade(ctx, w, h, true));
  const signBladeSouth = defineSign(640, 512, (ctx, w, h) => drawBlade(ctx, w, h, false));

  const signBlueElek = defineSign(384, 320, (ctx, w, h) => {
    ctx.fillStyle = '#2f5fae';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#28509a';
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    // Sun-faded block letter left over from the older sign
    ctx.fillStyle = '#e7a89a';
    ctx.fillRect(w * 0.28, 22, w * 0.44, 36);
    ctx.fillRect(w * 0.41, 58, w * 0.18, 150);
    text(ctx, 'ELEKTRONIK', w / 2, h * 0.86, `900 50px Georgia, "Times New Roman", serif`, '#eef2f8', w - 30);
  });

  const signBunga = defineSign(768, 160, (ctx, w, h) => {
    ctx.fillStyle = GADAI_YELLOW;
    ctx.fillRect(0, 0, w, h);
    text(ctx, 'BUNGA', 216, 66, `900 104px ${IMPACT}`, GADAI_RED, 360);
    starburst(ctx, 566, 70, 150, 92, 12, GADAI_RED);
    text(ctx, '5%', 566, 72, `900 62px ${SANS}`, '#f4f1e4');
    text(ctx, 'TANPA BIAYA ADMIN', 216, 132, `italic 800 30px Georgia, "Times New Roman", serif`, '#1f2330', 380);
  });

  const signGadaiWall = defineSign(512, 384, (ctx, w, h) => {
    ctx.fillStyle = GADAI_YELLOW;
    ctx.fillRect(0, 0, w, h);
    text(ctx, 'GADAI', w / 2, 82, `900 150px ${IMPACT}`, '#c8281f', w - 40);
    text(ctx, 'ELEKTRONIK', w / 2, 176, `900 46px ${SANS}`, '#c8281f', w - 80);
    ctx.fillStyle = '#1f2330';
    ctx.fillRect(16, 208, w - 32, 38);
    text(ctx, 'TANPA BIAYA ADMIN  -  PINJAMAN TINGGI', w / 2, 228, `800 21px ${SANS}`, '#f4f1e4', w - 50);
    for (let i = 0; i < 5; i += 1) {
      const ix = 70 + i * 93;
      ctx.fillStyle = '#1f2330';
      ctx.fillRect(ix - 24, 268, 48, 92);
      ctx.fillStyle = i % 2 === 0 ? '#cfd6dd' : '#9fb4c8';
      ctx.fillRect(ix - 19, 276, 38, 70);
    }
  });

  const signStandee = defineSign(256, 640, (ctx, w, h) => {
    ctx.fillStyle = GADAI_YELLOW;
    ctx.fillRect(0, 0, w, h);
    text(ctx, 'GADAI', w / 2, 70, `900 104px ${IMPACT}`, GADAI_RED, w - 24);
    const lines = ['HP', 'LAPTOP', 'KAMERA', 'TV LED', 'PS4 & NINTENDO SWITCH'];
    lines.forEach((line, i) => {
      text(ctx, line, 22, 170 + i * 52, `800 30px ${SANS}`, '#1f2330', w - 44, 'left');
    });
    text(ctx, 'PINJAMAN TINGGI', 22, 452, `900 28px ${SANS}`, GADAI_RED, w - 44, 'left');
    text(ctx, 'TANPA BIAYA ADMIN', 22, 500, `900 26px ${SANS}`, GADAI_RED, w - 44, 'left');
    arrow(ctx, w - 40, 40, 578, 20, '#1f2330');
  });

  const signGadaiInside = defineSign(256, 256, (ctx, w, h) => {
    ctx.fillStyle = GADAI_YELLOW;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c8281f';
    ctx.beginPath();
    ctx.arc(w / 2, 104, 74, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, '5%', w / 2, 106, `900 76px ${SANS}`, '#f4f1e4');
    text(ctx, 'GADAI', w / 2, 214, `900 62px ${IMPACT}`, '#c8281f', w - 30);
  });

  const signChecker = defineSign(256, 256, (ctx, w, h) => {
    const n = 8;
    const s = w / n;
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        const pick = hash01(r * 11 + c * 5 + 3);
        ctx.fillStyle = pick < 0.34 ? '#16171a' : pick < 0.52 ? '#b3261e' : '#e9e6dd';
        ctx.fillRect(c * s, r * s, s, s);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(c * s + 1, r * s + 1, s - 2, s - 2);
      }
    }
    void h;
  });

  // Image posters that already ship with the project (original artwork), with a drawn fallback
  const texLoader = typeof window !== 'undefined' && typeof Image !== 'undefined' ? new THREE.TextureLoader() : null;
  const imagePosterMat = (url: string, w: number, h: number, draw: Draw2D): THREE.MeshStandardMaterial => {
    const res = makeCanvas(w, h);
    let tex: THREE.CanvasTexture | undefined;
    if (res) {
      draw(res.ctx, w, h);
      tex = trackTex(new THREE.CanvasTexture(res.canvas));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
    }
    const mat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.6 }));
    if (texLoader && typeof navigator !== 'undefined' && !/jsdom/i.test(navigator.userAgent)) {
      texLoader.load(
        url,
        (loaded) => {
          if (disposed) {
            loaded.dispose();
            return;
          }
          loaded.colorSpace = THREE.SRGBColorSpace;
          loaded.anisotropy = 4;
          trackTex(loaded);
          mat.map = loaded;
          mat.needsUpdate = true;
        },
        undefined,
        () => {
          // Keep the drawn fallback when the image cannot be loaded
        }
      );
    }
    return mat;
  };
  const cheesyPosterMat = imagePosterMat(BRAND_URLS.basoAciCheesy, 384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#d4301f';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f6c443';
    ctx.fillRect(0, 0, w, 70);
    text(ctx, 'CHEESY', w / 2, 150, `900 84px ${IMPACT}`, '#fff27a', w - 40);
    text(ctx, 'MANIA', w / 2, 232, `900 84px ${IMPACT}`, '#fff27a', w - 40);
    text(ctx, 'Baso Aci Tulang Muda', w / 2, 300, `700 24px ${SANS}`, '#fdfbf2', w - 40);
    ctx.fillStyle = '#fbe9c8';
    ctx.fillRect(28, 340, w - 56, 140);
  });
  const juiceWrapMat = imagePosterMat(BRAND_URLS.esTeler88, 512, 288, (ctx, w, h) => {
    ctx.fillStyle = '#f6c443';
    ctx.fillRect(0, 0, w / 2, h);
    ctx.fillStyle = '#35a947';
    ctx.fillRect(w / 2, 0, w / 2, h);
    text(ctx, 'ES TELLER 88', w * 0.25, 120, `900 44px ${IMPACT}`, '#d4301f', w / 2 - 30);
    text(ctx, 'ES TEH JUMBO', w * 0.75, 100, `900 44px ${IMPACT}`, '#fdfbf2', w / 2 - 30);
    text(ctx, '5.000', w * 0.75, 176, `900 72px ${IMPACT}`, '#fff27a', w / 2 - 30);
  });

  // ---------------------------------------------------------------------------------------------
  // BIKE SLOTS (GLB scooters are attached by the street builder)
  // ---------------------------------------------------------------------------------------------
  const bikeSlots: NorthToBetuahBikeSlot[] = [];
  const addBikeSlot = (x: number, z: number, rotY: number, variant: OpenSourceBikeVariant, bodyHex: number, leanZ: number) => {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(x, 0.02, z);
    bikeRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    box(fallbackGroup, 0.42, 0.52, 1.45, 0, 0.54, 0, flat(bodyHex, 0.42, 0.3));
    bikeRoot.add(fallbackGroup);
    group.add(bikeRoot);
    bikeSlots.push({ bikeRoot, fallbackGroup, variant, bodyHex, leanZ });
  };

  const F = P.shopFrontX;
  const FA = P.fasciaX;
  const RAIL = P.baso.terraceRailX;
  const FC = P.baso.terraceFasciaX;
  const BACK = P.backX;
  const SHOP_H = P.shopH;
  const WALL_X = F - 0.1;

  // =============================================================================================
  // GROUND: hexagonal pavers along the forecourt, flagstones on the Gadai driveway
  // =============================================================================================
  texBox(group, 2.6, 0.22, 22.6, -1.3, -0.11, -11.3, hexPaveMat, 0.9, 0.78);
  texBox(group, 3.2, 0.22, 6.6, -1.6, -0.11, -25.9, flagstoneMat, 2.4, 2.4);

  // =============================================================================================
  // 1. DOKTER GIGI (z = 0 .. -6.0)
  // =============================================================================================
  const dentist = new THREE.Group();
  dentist.name = 'DokterGigiHasiana';
  group.add(dentist);
  {
    const z1 = P.dentist.z1;
    // Shop storey: cream body set 0.9m behind the front wall so the door bay, alcove and window read as recesses
    span(dentist, BACK, F - 0.9, 0, SHOP_H, 0, z1, creamWallMat, true);
    span(dentist, F - 0.9, F, 0, 0.03, 0, z1, tileFloorMat);
    // Front wall: pier | aluminium door bay | pier with plaque | open alcove | pier | narrow window | pier
    wallRun(dentist, WALL_X, 0, SHOP_H, 0.2, [
      { len: 0.33, kind: 'solid' },
      { len: 1.97, kind: 'glass', head: 2.25 },
      { len: 0.7, kind: 'solid' },
      { len: 1.8, kind: 'open', head: 2.3 },
      { len: 0.5, kind: 'solid' },
      { len: 0.55, kind: 'glass', sill: 0.75, head: 2.35 },
      { len: 0.15, kind: 'solid' },
    ], creamWallMat);
    // Recess cheeks
    for (const z of [-0.33, -2.3, -3.0, -4.8, -5.3, -5.85]) {
      span(dentist, F - 0.9, F - 0.2, 0, SHOP_H, z - 0.04, z + 0.04, creamWallMat);
    }
    span(dentist, F - 0.9, F - 0.86, 0, 2.3, -3.04, -4.76, darkInteriorMat);
    // Aluminium door set: one 0.94m leaf + fixed light with mid rail (leaf 2.1m, frame 2.25m)
    for (const z of [-0.36, -1.3, -2.27]) box(dentist, 0.06, 2.25, 0.06, F - 0.02, 1.125, z, alumMat);
    box(dentist, 0.06, 0.06, 1.97, F - 0.02, 2.22, -1.315, alumMat);
    box(dentist, 0.05, 0.08, 0.9, F - 0.02, 0.06, -0.83, alumMat);
    box(dentist, 0.05, 0.05, 0.95, F - 0.02, 1.0, -1.785, alumMat);
    box(dentist, 0.05, 0.1, 0.95, F - 0.02, 0.07, -1.785, alumMat);
    box(dentist, 0.03, 0.42, 0.03, F + 0.03, 1.1, -1.18, alumMat);
    // Waiting room seen through the glass
    span(dentist, F - 0.88, F - 0.5, 0, 0.95, -1.5, -2.2, whiteTrimMat);
    box(dentist, 0.02, 0.22, 0.3, F + 0.005, 1.5, -2.65, whiteTrimMat);
    // Parking attendant's jackets hanging in the alcove
    box(dentist, 0.07, 0.8, 0.42, F - 0.3, 1.45, -4.25, blackSteelMat);
    box(dentist, 0.06, 0.74, 0.3, F - 0.26, 1.34, -4.6, orangeMat);
    // White-framed display window
    for (const z of [-5.3, -5.85]) box(dentist, 0.06, 1.66, 0.05, F - 0.02, 1.55, z, whiteTrimMat);
    for (const y of [0.75, 2.35]) box(dentist, 0.06, 0.05, 0.6, F - 0.02, y, -5.575, whiteTrimMat);
    box(dentist, 0.015, 0.2, 0.12, F + 0.005, 1.42, -5.93, redMat);
    // Tiled door step + mat
    span(dentist, F, F + 0.65, 0, 0.05, -0.2, -2.9, porchTileMat);
    span(dentist, F + 0.05, F + 0.55, 0.05, 0.065, -0.45, -1.25, woodMat);

    // Roof mass + green corrugated fascia (underside 2.65m, top 5.4m)
    span(dentist, BACK, FA - 0.08, SHOP_H, 5.05, 0, z1, ceilingDarkMat, true);
    ribSheet(dentist, 0.08, P.greenTopY - SHOP_H, 6.0, FA - 0.04, (SHOP_H + P.greenTopY) / 2, -3.0, greenRibMat);
    box(dentist, 0.12, 0.07, 6.0, FA - 0.02, SHOP_H - 0.01, -3.0, blackSteelMat);

    // Wall board on the South end of the fascia (1.35m x 1.15m)
    box(dentist, 0.04, 1.19, 1.39, FA + 0.02, 3.28, -5.28, blackSteelMat);
    signPlane(dentist, signDentistBoard, 1.35, 1.15, FA + 0.045, 3.28, -5.28);

    // Free-standing lightbox on a black post beside the tree, turned towards Akhbar
    cyl(dentist, 0.035, 0.035, 3.25, 8, 0.3, 1.625, -4.0, blackSteelMat);
    const postBox = new THREE.Group();
    postBox.position.set(0.34, 2.52, -3.52);
    postBox.rotation.y = -0.35;
    box(postBox, 0.24, 1.4, 0.95, 0, 0, 0, blackSteelMat, true);
    signPlane(postBox, signDentistPost, 0.89, 1.34, 0.125, 0, 0, Math.PI / 2);
    signPlane(postBox, signDentistPost, 0.89, 1.34, -0.125, 0, 0, -Math.PI / 2);
    dentist.add(postBox);

    // Leaning street tree whose crown hangs over the fascia
    const trunk = cyl(dentist, 0.2, 0.27, 5.4, 9, 0.35, 2.7, -3.3, trunkMat, true);
    trunk.rotation.set(-0.06, 0, 0.05);
    const limbA = cyl(dentist, 0.09, 0.14, 2.8, 7, -0.25, 5.6, -3.9, trunkMat);
    limbA.rotation.set(-0.45, 0, 0.5);
    const limbB = cyl(dentist, 0.08, 0.13, 2.6, 7, 0.75, 5.7, -2.6, trunkMat);
    limbB.rotation.set(0.5, 0, -0.35);
    blob(dentist, 2.1, 0.2, 7.2, -3.0, leafDarkMat, 1.1, 0.75, 1.0, 1);
    blob(dentist, 1.6, -0.9, 6.5, -4.6, leafMidMat, 1.1, 0.7, 1.0, 1);
    blob(dentist, 1.5, 1.2, 6.7, -2.3, leafMidMat, 1.0, 0.72, 0.95, 1);
    blob(dentist, 1.4, 0.6, 8.0, -3.8, leafLightMat, 1.0, 0.7, 1.0, 1);

    // White slatted bench + traffic cone at the kerb side of the tree
    for (const dx of [-0.14, 0, 0.14]) box(dentist, 0.11, 0.03, 1.3, 0.95 + dx, 0.43, -3.9, whiteTrimMat);
    for (const z of [-3.35, -4.45]) {
      box(dentist, 0.42, 0.04, 0.05, 0.95, 0.4, z, whiteTrimMat);
      for (const dx of [-0.19, 0.19]) box(dentist, 0.04, 0.4, 0.04, 0.95 + dx, 0.2, z, whiteTrimMat);
    }
    box(dentist, 0.3, 0.03, 0.3, 1.15, 0.015, -2.95, orangeMat);
    cyl(dentist, 0.03, 0.13, 0.55, 10, 1.15, 0.3, -2.95, orangeMat);
  }
  addBikeSlot(-1.15, -0.8, -Math.PI / 2 + 0.2, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(-0.75, -5.25, -Math.PI / 2 + 0.24, 'STREET', 0x18181b, 0.08);

  // =============================================================================================
  // 2. BASO ACI TULANG MUDA (z = -6.0 .. -18.0)
  // =============================================================================================
  const baso = new THREE.Group();
  baso.name = 'BasoAciTulangMuda';
  group.add(baso);
  {
    const B = P.baso;
    // --- Roof mass following the stepped-out fascia line (its underside is the dining ceiling) ---
    polySlab(
      baso,
      [
        [BACK, B.z0],
        [FA - 0.08, B.z0],
        [FA - 0.08, B.diagZ0],
        [FC - 0.08, B.diagZ1],
        [FC - 0.08, B.z1],
        [BACK, B.z1],
      ],
      SHOP_H,
      2.3,
      ceilingDarkMat,
      true
    );

    // --- Red corrugated fascia: flush part, diagonal part, projecting part, South return ---
    const redH = P.redTopY - SHOP_H;
    const redYc = (P.redTopY + SHOP_H) / 2;
    ribSheet(baso, 0.08, redH, 4.0, FA - 0.04, redYc, -8.0, redRibMat);
    box(baso, 0.12, 0.07, 4.0, FA - 0.02, SHOP_H - 0.01, -8.0, blackSteelMat);
    const diagLen = Math.hypot(FC - FA, B.diagZ1 - B.diagZ0);
    const diagFascia = new THREE.Group();
    diagFascia.position.set((FA + FC) / 2, 0, (B.diagZ0 + B.diagZ1) / 2);
    diagFascia.rotation.y = -Math.atan2(FC - FA, B.diagZ0 - B.diagZ1);
    ribSheet(diagFascia, 0.08, redH, diagLen + 0.04, -0.04, redYc, 0, redRibMat);
    box(diagFascia, 0.14, 0.07, diagLen + 0.04, -0.02, SHOP_H - 0.01, 0, blackSteelMat);
    baso.add(diagFascia);
    const projLen = B.diagZ1 - B.z1;
    ribSheet(baso, 0.08, redH, projLen, FC - 0.04, redYc, (B.diagZ1 + B.z1) / 2, redRibMat);
    box(baso, 0.14, 0.09, projLen, FC, SHOP_H - 0.02, (B.diagZ1 + B.z1) / 2, blackSteelMat);
    ribSheet(baso, FC - P.stairBay.wallX, redH, 0.08, (FC + P.stairBay.wallX) / 2, redYc, B.z1 + 0.04, redRibMat);

    // Raised white lettering "BASO ACI KUAH CIKRUH / NO 1 DI BANDUNG" (3.5m wide, centred 3.85m up)
    signPlane(baso, signBasoSlogan, 3.5, 0.73, FA + 0.012, 3.85, -8.0);
    // Round logo disc (1.4m) on the projecting fascia
    const logoRim = cyl(baso, 0.7, 0.7, 0.14, 28, FC + 0.07, 3.95, -15.2, blackSteelMat, true);
    logoRim.rotation.z = Math.PI / 2;
    signDisc(baso, signBasoLogo, 0.69, FC + 0.145, 3.95, -15.2);

    // --- Entrance room (z = -6.0 .. -10.0): open doorway, red side wall, cashier, two tables ---
    wallRun(baso, WALL_X, B.z0, SHOP_H, 0.2, [
      { len: 0.3, kind: 'solid' },
      { len: 2.4, kind: 'open', head: 2.45 },
      { len: 0.8, kind: 'solid' },
      { len: 0.5, kind: 'solid', mat: blackSteelMat },
    ], creamWallMat);
    signPlane(baso, signBasoMenu, 0.62, 0.93, F + 0.005, 1.55, -9.1);
    span(baso, B.entranceBackX, F - 0.2, 0, SHOP_H, B.z0 - 0.2, B.z0, redInteriorMat);
    span(baso, BACK, B.entranceBackX, 0, SHOP_H, B.z0, B.diagZ0, warmInteriorMat, true);
    signPlane(baso, signBasoNeon, 1.5, 0.75, B.entranceBackX + 0.02, 1.95, -8.1);
    const woodDisc = cyl(baso, 0.42, 0.42, 0.05, 20, B.entranceBackX + 0.04, 1.9, -6.75, woodMat);
    woodDisc.rotation.z = Math.PI / 2;
    span(baso, B.entranceBackX, -5.5, 0, 1.05, -6.9, -9.4, darkWoodMat);
    span(baso, B.entranceBackX, -5.42, 1.05, 1.1, -6.85, -9.45, counterTopMat);
    box(baso, 0.3, 0.3, 0.36, -5.85, 1.25, -7.4, blackSteelMat);

    // Dining floor under the entrance room and the terrace (one polygon up to the rail line)
    polySlab(
      baso,
      [
        [B.entranceBackX, B.z0 - 0.2],
        [F, B.z0 - 0.2],
        [F, B.diagZ0],
        [RAIL, B.diagZ1],
        [RAIL, B.terraceOpenMinZ],
        [B.terraceBackX, B.terraceOpenMinZ],
        [B.terraceBackX, B.diagZ0],
        [B.entranceBackX, B.diagZ0],
      ],
      0,
      0.03,
      tileFloorMat
    );

    const addTable = (x: number, z: number) => {
      box(baso, 0.7, 0.04, 0.7, x, 0.74, z, darkWoodMat);
      cyl(baso, 0.035, 0.035, 0.7, 8, x, 0.37, z, blackSteelMat);
      box(baso, 0.4, 0.03, 0.4, x, 0.035, z, blackSteelMat);
    };
    const addStool = (x: number, z: number, mat: THREE.Material) => {
      cyl(baso, 0.16, 0.16, 0.05, 10, x, 0.46, z, mat);
      cyl(baso, 0.03, 0.09, 0.44, 6, x, 0.22, z, blackSteelMat);
    };
    addTable(-4.2, -7.2);
    addTable(-4.2, -9.1);
    for (const [x, z] of [
      [-3.55, -7.2],
      [-4.85, -7.2],
      [-3.55, -9.1],
      [-4.85, -9.1],
    ] as const) {
      addStool(x, z, redMat);
    }

    // --- Terrace (z = -10.0 .. -14.9): back wall with booth, tables, black steel rail with counter ---
    span(baso, BACK, B.terraceBackX, 0, SHOP_H, B.diagZ0, B.terraceOpenMinZ, warmInteriorMat, true);
    span(baso, B.terraceBackX, B.terraceBackX + 0.6, 0, 0.45, B.diagZ0 - 0.3, B.terraceOpenMinZ + 0.2, boothRedMat);
    span(baso, B.terraceBackX, B.terraceBackX + 0.12, 0.45, 1.15, B.diagZ0 - 0.3, B.terraceOpenMinZ + 0.2, boothRedMat);
    addTable(-3.6, -11.4);
    addTable(-3.6, -13.4);
    addStool(-2.95, -11.4, redMat);
    addStool(-2.95, -13.4, redMat);
    span(baso, B.terraceBackX + 0.01, B.terraceBackX + 0.03, 1.45, 2.25, -11.0, -11.9, redInteriorMat);
    span(baso, B.terraceBackX + 0.01, B.terraceBackX + 0.03, 1.45, 2.25, -12.9, -13.8, woodMat);

    /** Black steel rail with mesh infill and a counter board on the dining side (local +X = street side). */
    const buildRail = (cx: number, cz: number, len: number, rotY: number, stools: number) => {
      const rail = new THREE.Group();
      rail.position.set(cx, 0, cz);
      rail.rotation.y = rotY;
      box(rail, 0.05, 0.05, len, 0, 0.14, 0, blackSteelMat);
      box(rail, 0.05, 0.05, len, 0, 1.0, 0, blackSteelMat);
      box(rail, 0.015, 0.8, len, 0, 0.57, 0, meshPanelMat);
      const posts = Math.max(2, Math.round(len / 0.85) + 1);
      for (let i = 0; i < posts; i += 1) {
        box(rail, 0.05, 1.0, 0.05, 0, 0.5, -len / 2 + (len * i) / (posts - 1), blackSteelMat);
      }
      box(rail, 0.34, 0.04, len, -0.2, 1.04, 0, counterTopMat);
      for (let i = 0; i < stools; i += 1) {
        const z = -len / 2 + (len * (i + 0.5)) / stools;
        cyl(rail, 0.15, 0.15, 0.05, 10, -0.6, 0.74, z, darkWoodMat);
        cyl(rail, 0.025, 0.1, 0.72, 6, -0.6, 0.36, z, blackSteelMat);
      }
      baso.add(rail);
    };
    const railDiagLen = Math.hypot(RAIL - F, B.diagZ1 - B.diagZ0);
    buildRail((F + RAIL) / 2, (B.diagZ0 + B.diagZ1) / 2, railDiagLen, -Math.atan2(RAIL - F, B.diagZ0 - B.diagZ1), 4);
    buildRail(RAIL, (B.diagZ1 + B.terraceOpenMinZ) / 2, B.diagZ1 - B.terraceOpenMinZ, 0, 3);
    // Canopy posts + three track spots under the diagonal eave
    box(baso, 0.1, SHOP_H, 0.1, RAIL, SHOP_H / 2, B.diagZ1, blackSteelMat);
    box(baso, 0.1, SHOP_H, 0.1, (F + RAIL) / 2, SHOP_H / 2, (B.diagZ0 + B.diagZ1) / 2, blackSteelMat);
    for (const t of [0.3, 0.42, 0.54]) {
      const sx = F + (RAIL - F) * t + 0.35;
      const sz = B.diagZ0 + (B.diagZ1 - B.diagZ0) * t;
      cyl(baso, 0.012, 0.012, 0.12, 6, sx, SHOP_H - 0.06, sz, blackSteelMat);
      cyl(baso, 0.05, 0.06, 0.14, 10, sx, SHOP_H - 0.19, sz, blackSteelMat);
    }

    // --- Stone-clad room under the logo (z = -14.9 .. -18.0): white pilaster + hooded white window ---
    span(baso, RAIL - 0.2, RAIL + 0.03, 0, SHOP_H, B.terraceOpenMinZ, B.terraceOpenMinZ - 0.2, whiteTrimMat);
    span(baso, B.terraceBackX, RAIL - 0.2, 0, SHOP_H, B.terraceOpenMinZ, B.terraceOpenMinZ - 0.15, warmInteriorMat);
    span(baso, BACK, RAIL - 0.2, 0, SHOP_H, B.terraceOpenMinZ - 0.15, B.z1, warmInteriorMat, true);
    wallRun(baso, RAIL - 0.1, B.terraceOpenMinZ - 0.2, SHOP_H, 0.2, [
      { len: 0.8, kind: 'solid' },
      { len: 1.0, kind: 'open', sill: 1.25, head: 2.1 },
      { len: 1.1, kind: 'solid' },
    ], rubbleMat, 1.5);
    const winZ = B.terraceOpenMinZ - 0.2 - 0.8 - 0.5;
    box(baso, 0.02, 0.85, 1.0, RAIL - 0.12, 1.675, winZ, darkGlassMat);
    for (const dz of [-0.5, 0, 0.5]) box(baso, 0.07, 0.93, 0.07, RAIL + 0.02, 1.675, winZ + dz, whiteTrimMat);
    for (const y of [1.25, 1.675, 2.1]) box(baso, 0.07, 0.07, 1.07, RAIL + 0.02, y, winZ, whiteTrimMat);
    const hood = box(baso, 0.34, 0.04, 1.16, RAIL + 0.16, 2.2, winZ, whiteTrimMat);
    hood.rotation.z = -0.38;

    // --- Two meter boxes on the utility pole at the corner where the fascia steps out ---
    // (the pole itself and its cables belong to the street's West catenary run: DagoToUnikomStreetBuilder)
    box(baso, 0.3, 0.62, 0.56, 0.57, 2.85, -12.55, meterBoxMat, true);
    box(baso, 0.34, 0.03, 0.62, 0.59, 3.17, -12.55, meterBoxMat);
    box(baso, 0.28, 0.5, 0.48, 0.56, 1.95, -12.55, meterBoxMat);

    // --- 660L wheeled bin, small grey bin and cone in front of the terrace ---
    const bin = new THREE.Group();
    bin.position.set(0.62, 0, -13.9);
    bin.rotation.y = 0.06;
    box(bin, 0.78, 0.92, 1.26, 0, 0.66, 0, binGreenMat, true);
    const lid = box(bin, 0.84, 0.07, 1.32, 0, 1.17, 0, binLidMat);
    lid.rotation.z = 0.07;
    box(bin, 0.06, 0.06, 1.1, 0.42, 1.02, 0, binLidMat);
    for (const [dx, dz] of [
      [-0.3, -0.52],
      [0.3, -0.52],
      [-0.3, 0.52],
      [0.3, 0.52],
    ] as const) {
      const wheel = cyl(bin, 0.1, 0.1, 0.06, 10, dx, 0.1, dz, rubberMat);
      wheel.rotation.x = Math.PI / 2;
    }
    baso.add(bin);
    box(baso, 0.44, 0.62, 0.44, 0.9, 0.31, -12.95, binGreyMat);
    box(baso, 0.48, 0.05, 0.48, 0.9, 0.645, -12.95, rubberMat);
    box(baso, 0.3, 0.03, 0.3, 0.55, 0.015, -11.9, orangeMat);
    cyl(baso, 0.03, 0.13, 0.55, 10, 0.55, 0.3, -11.9, orangeMat);

    // --- Drum lightbox on a black post (1.0m drum, faces along the street) ---
    cyl(baso, 0.04, 0.04, 3.3, 8, -0.05, 1.65, -15.75, blackSteelMat);
    box(baso, 0.5, 0.05, 0.05, 0.2, 2.75, -15.75, blackSteelMat);
    const drum = cyl(baso, 0.5, 0.5, 0.32, 28, 0.45, 2.75, -15.75, whiteTrimMat, true);
    drum.rotation.x = Math.PI / 2;
    signDisc(baso, signDrumFace, 0.49, 0.45, 2.75, -15.585, 0);
    signDisc(baso, signDrumFace, 0.49, 0.45, 2.75, -15.915, Math.PI);

    // --- CHEESY MANIA board (2.0m x 2.75m) over a wire-fenced planter ---
    for (const z of [-16.0, -18.0]) box(baso, 0.06, 3.9, 0.06, 0.52, 1.95, z, blackSteelMat);
    box(baso, 0.05, 2.79, 2.04, 0.52, 2.46, -17.0, blackSteelMat, true);
    const cheesy = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.0, 2.75)), cheesyPosterMat);
    cheesy.position.set(0.55, 2.46, -17.0);
    cheesy.rotation.y = Math.PI / 2;
    baso.add(cheesy);
    span(baso, 0.6, 1.5, 0, 0.12, -15.95, -18.05, soilMat);
    for (const y of [0.3, 0.55, 0.78]) {
      box(baso, 0.02, 0.02, 2.1, 1.5, y, -17.0, blackSteelMat);
      for (const z of [-15.95, -18.05]) box(baso, 0.9, 0.02, 0.02, 1.05, y, z, blackSteelMat);
    }
    for (let i = 0; i <= 4; i += 1) box(baso, 0.025, 0.8, 0.025, 1.5, 0.4, -15.95 - i * 0.525, blackSteelMat);
    for (let i = 0; i < 9; i += 1) {
      const pz = -16.15 - i * 0.22;
      const px = 0.82 + hash01(i * 3 + 1) * 0.5;
      if (i % 3 === 1) {
        // Burgundy cordyline: tall spiky tuft
        const tuft = cyl(baso, 0.32, 0.03, 0.95, 6, px, 0.72, pz, leafBurgundyMat);
        tuft.rotation.z = (hash01(i + 9) - 0.5) * 0.3;
      } else {
        blob(baso, 0.3 + hash01(i + 5) * 0.12, px, 0.5 + hash01(i + 7) * 0.2, pz, i % 2 === 0 ? leafMidMat : leafLightMat, 1, 0.85, 1);
      }
    }
  }
  addBikeSlot(-0.75, -6.25, -Math.PI / 2 + 0.16, 'SCOOPY_RETRO', 0xf1f5f9, -0.07);
  addBikeSlot(-0.75, -8.95, -Math.PI / 2 + 0.1, 'MATIC', 0xc2410c, 0.08);
  addBikeSlot(-0.7, -9.8, -Math.PI / 2 + 0.22, 'SCOOPY_RETRO', 0xfef3c7, -0.07);

  // =============================================================================================
  // 3. JUICE KIOSK + STAIR BUILDING (z = -18.0 .. -22.6)
  // =============================================================================================
  const stairBay = new THREE.Group();
  stairBay.name = 'EsTelerSultan88';
  group.add(stairBay);
  {
    const S = P.stairBay;
    const K = S.kiosk;
    const kz = (K.minZ + K.maxZ) / 2;
    const kw = K.maxZ - K.minZ;
    // --- Kiosk: tiled base, counter with fruit case, wooden frame, yellow awning, white tin roof ---
    span(stairBay, K.minX, K.maxX, 0, 0.95, K.minZ, K.maxZ, whiteTrimMat, true);
    span(stairBay, K.minX - 0.05, K.maxX + 0.12, 0.95, 1.0, K.minZ - 0.05, K.maxZ + 0.05, alumMat);
    const wrap = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(kw, 0.93)), juiceWrapMat);
    wrap.position.set(K.maxX + 0.012, 0.475, kz);
    wrap.rotation.y = Math.PI / 2;
    stairBay.add(wrap);
    signPlane(stairBay, signJuiceSide, K.maxX - K.minX, 0.93, (K.minX + K.maxX) / 2, 0.475, K.minZ - 0.012, Math.PI);
    signPlane(stairBay, signJuiceSide, K.maxX - K.minX, 0.93, (K.minX + K.maxX) / 2, 0.475, K.maxZ + 0.012, 0);
    for (const [x, z, h] of [
      [K.maxX - 0.04, K.maxZ - 0.04, 2.25],
      [K.maxX - 0.04, K.minZ + 0.04, 2.25],
      [K.minX + 0.04, K.maxZ - 0.04, 2.5],
      [K.minX + 0.04, K.minZ + 0.04, 2.5],
    ] as const) {
      box(stairBay, 0.07, h, 0.07, x, h / 2, z, woodMat);
    }
    // Glass fruit case + fruit
    span(stairBay, 0.3, K.maxX, 1.0, 1.45, K.minZ + 0.25, K.maxZ - 0.25, shopGlassMat);
    for (const z of [K.minZ + 0.25, K.maxZ - 0.25]) box(stairBay, 0.03, 0.45, 0.03, K.maxX - 0.015, 1.225, z, alumMat);
    box(stairBay, 0.03, 0.03, kw - 0.5, K.maxX - 0.015, 1.45, kz, alumMat);
    const fruitMats = [fruitOrangeMat, fruitGreenMat, fruitYellowMat];
    for (let i = 0; i < 9; i += 1) {
      blob(stairBay, 0.075, 0.42 + (i % 3) * 0.16, 1.09 + (i % 2) * 0.1, K.minZ + 0.42 + i * 0.17, fruitMats[i % 3]);
    }
    // Back shelf with cups and syrup bottles
    span(stairBay, K.minX + 0.05, K.minX + 0.3, 1.0, 1.9, K.minZ + 0.1, K.maxZ - 0.1, woodMat);
    for (let i = 0; i < 6; i += 1) {
      cyl(stairBay, 0.045, 0.04, 0.2, 8, K.minX + 0.38, 1.1, K.minZ + 0.35 + i * 0.3, i % 2 === 0 ? redMat : fruitGreenMat);
    }
    // Hanging menu flag on the North front post
    signPlane(stairBay, signJuiceFlag, 0.46, 1.22, K.maxX + 0.02, 1.62, K.maxZ - 0.3);
    // Yellow awning with valance, white corrugated roof with timber offcuts on top
    const awning = box(stairBay, 1.15, 0.04, kw + 0.3, K.maxX + 0.5, 2.09, kz, yellowPaintMat, true);
    awning.rotation.z = -0.1;
    box(stairBay, 0.03, 0.14, kw + 0.3, K.maxX + 1.07, 1.97, kz, yellowPaintMat);
    ribRoof(stairBay, 2.0, kw + 0.4, (K.minX + K.maxX) / 2 + 0.1, 2.5, kz, whiteRibMat, -0.14);
    const plank1 = box(stairBay, 1.1, 0.04, 0.16, 0.1, 2.58, kz + 0.5, weatheredWoodMat);
    plank1.rotation.set(0, 0.3, -0.14);
    const plank2 = box(stairBay, 0.9, 0.04, 0.2, 0.2, 2.58, kz - 0.4, woodMat);
    plank2.rotation.set(0, -0.2, -0.14);
    // Teal plastic stools + wooden stool + "SEGAR" A-frame at the South side
    cyl(stairBay, 0.15, 0.19, 0.46, 10, 0.75, 0.23, -21.35, tealPlasticMat);
    cyl(stairBay, 0.15, 0.19, 0.46, 10, 0.3, 0.23, -21.65, tealPlasticMat);
    box(stairBay, 0.32, 0.3, 0.32, -0.05, 0.15, -21.3, woodMat);
    const aFrame = new THREE.Group();
    aFrame.position.set(1.3, 0, -21.55);
    aFrame.rotation.y = 0.62;
    const aBoard = box(aFrame, 0.04, 1.2, 0.68, 0, 0.62, 0, whiteTrimMat);
    aBoard.rotation.z = 0.12;
    const aFace = signPlane(aFrame, signSegar, 0.66, 1.16, 0.03, 0.62, 0, Math.PI / 2);
    aFace.rotation.order = 'ZYX';
    aFace.rotation.set(0, Math.PI / 2, 0.12);
    const aLeg = box(aFrame, 0.03, 1.15, 0.6, -0.28, 0.56, 0, blackSteelMat);
    aLeg.rotation.z = -0.26;
    stairBay.add(aFrame);

    // --- Three-storey stair building: cream front, bare cement South flank, zinc roof ---
    span(stairBay, BACK, S.wallX, 0, S.height, S.z0, S.z1, creamWallMat, true);
    span(stairBay, BACK, S.wallX, P.gadai.shopRoofY, S.height, S.z1 - 0.05, S.z1, cementGreyMat);
    span(stairBay, -8.6, -5.2, 4.4, 6.9, S.z1 - 0.06, S.z1 - 0.02, cementPatchMat);
    span(stairBay, -6.3, -5.1, 8.05, 8.85, S.z1 - 0.07, S.z1 - 0.02, darkGlassMat);
    span(stairBay, -6.36, -5.04, 8.85, 8.92, S.z1 - 0.08, S.z1 - 0.02, whiteTrimMat);
    // White tarpaulin on the North flank above the red sheet
    span(stairBay, -5.6, S.wallX, P.redTopY, 7.6, S.z0, S.z0 + 0.04, tarpWhiteMat);
    const mainRoof = ribRoof(stairBay, 8.9, 5.7, -5.55, S.height + 0.2, (S.z0 + S.z1) / 2 - 0.2, zincRibMat, -0.05);
    mainRoof.castShadow = true;
    // Ground floor: timber door + window behind the stair
    span(stairBay, S.wallX, S.wallX + 0.03, 0, 2.05, -20.0, -20.9, darkWoodMat);
    span(stairBay, S.wallX, S.wallX + 0.03, 1.0, 2.0, -21.3, -22.2, darkGlassMat);
    // First floor: orange door on the landing, roster vent block, polycarbonate screens
    span(stairBay, S.wallX, S.wallX + 0.03, S.landingY, S.landingY + 2.0, -18.3, -19.15, orangeDoorMat);
    signPlane(stairBay, signRoster, 0.9, 0.7, S.wallX + 0.02, S.landingY + 2.5, -18.75);
    box(stairBay, 0.05, 2.6, 0.05, S.laneOuterX, 5.6, -21.4, greySteelMat);
    span(stairBay, S.laneOuterX - 0.01, S.laneOuterX + 0.01, 4.45, 6.85, -20.33, -21.37, polyGreyMat);
    span(stairBay, S.laneOuterX - 0.01, S.laneOuterX + 0.01, 4.45, 6.85, -21.43, -22.47, polyGreyMat);
    // Second floor window band
    span(stairBay, S.wallX, S.wallX + 0.03, 7.95, 8.8, -19.0, -20.7, darkGlassMat);
    span(stairBay, S.wallX, S.wallX + 0.05, 8.8, 8.87, -18.95, -20.75, whiteTrimMat);
    span(stairBay, S.wallX, S.wallX + 0.05, 7.88, 7.95, -18.95, -20.75, whiteTrimMat);
    // Rusty zinc canopy over the stair on grey steel posts
    ribRoof(stairBay, 1.9, 4.5, S.wallX + 0.9, 7.0, (S.z0 + S.z1) / 2, rustRibMat, -0.08);
    for (const z of [-18.1, -20.3, -22.5]) {
      box(stairBay, 0.06, 7.0, 0.06, S.laneOuterX, 3.5, z, greySteelMat);
      box(stairBay, 1.15, 0.05, 0.05, (S.wallX + S.laneOuterX) / 2, 6.9, z, greySteelMat);
    }
    cyl(stairBay, 0.085, 0.085, 7.0, 10, S.laneOuterX + 0.02, 3.5, -22.52, pvcWhiteMat);

    // --- Steel stair with timber treads and weathered picket balustrade ---
    const laneX = (S.wallX + S.laneOuterX) / 2;
    const laneW = S.laneOuterX - S.wallX - 0.1;
    const run = S.landingMinZ - S.flightMinZ;
    const risers = 20;
    const riserH = S.landingY / risers;
    const treadD = run / (risers - 1);
    span(stairBay, S.wallX + 0.05, S.laneOuterX, S.landingY - 0.12, S.landingY, S.z0 - 0.05, S.landingMinZ, weatheredWoodMat, true);
    for (let i = 1; i < risers; i += 1) {
      box(stairBay, laneW, 0.04, treadD + 0.03, laneX, S.landingY - i * riserH - 0.02, S.landingMinZ - (i - 0.5) * treadD, darkWoodMat);
    }
    const stringerLen = Math.hypot(run, S.landingY);
    const stringerPitch = -Math.atan2(S.landingY, run);
    for (const x of [S.wallX + 0.08, S.laneOuterX - 0.03]) {
      const stringer = box(stairBay, 0.05, 0.2, stringerLen, x, S.landingY / 2 - 0.16, (S.landingMinZ + S.flightMinZ) / 2, rustSteelMat);
      stringer.rotation.x = stringerPitch;
    }
    const picket = (x: number, yBase: number, z: number, alongX: boolean) =>
      box(stairBay, alongX ? 0.09 : 0.02, 1.0, alongX ? 0.02 : 0.09, x, yBase + 0.52, z, weatheredWoodMat);
    const flightPickets = 25;
    for (let k = 0; k <= flightPickets; k += 1) {
      const t = k / flightPickets;
      picket(S.laneOuterX + 0.02, S.landingY * (1 - t), S.landingMinZ - run * t, false);
    }
    const handrail = box(stairBay, 0.05, 0.05, stringerLen, S.laneOuterX + 0.02, S.landingY / 2 + 1.02, (S.landingMinZ + S.flightMinZ) / 2, weatheredWoodMat);
    handrail.rotation.x = stringerPitch;
    for (let k = 0; k <= 6; k += 1) picket(S.laneOuterX + 0.02, S.landingY, S.z0 - 0.08 - k * 0.14, false);
    for (let k = 0; k <= 7; k += 1) picket(S.wallX + 0.12 + k * 0.14, S.landingY, S.z0 - 0.08, true);
    box(stairBay, 0.05, 0.05, 0.98, S.laneOuterX + 0.02, S.landingY + 1.02, S.z0 - 0.5, weatheredWoodMat);

    // --- Dirgahayu banner + red/white bunting tied across the front of the stair ---
    const bannerX = S.laneOuterX + 0.07;
    signPlane(stairBay, signDirgahayu, 4.2, 0.74, bannerX, 3.42, (S.z0 + S.z1) / 2);
    box(stairBay, 0.01, 0.74, 4.2, bannerX - 0.012, 3.42, (S.z0 + S.z1) / 2, flagWhiteMat);
    for (let i = 0; i < 7; i += 1) {
      const z = S.z0 - 0.45 - i * 0.62;
      box(stairBay, 0.012, 0.22, 0.6, bannerX, 2.52, z, i % 2 === 0 ? redMat : flagWhiteMat);
      const drop = box(stairBay, 0.012, 0.3, 0.3, bannerX, 2.33, z, i % 2 === 0 ? flagWhiteMat : redMat);
      drop.rotation.x = Math.PI / 4;
    }
    // National flag on a leaning pole fixed to the landing
    const flagPole = cyl(stairBay, 0.018, 0.022, 2.7, 6, S.laneOuterX + 0.62, 5.12, -20.55, weatheredWoodMat);
    flagPole.rotation.z = -0.5;
    box(stairBay, 0.012, 0.32, 0.95, S.laneOuterX + 0.95, 5.72, -21.05, redMat);
    box(stairBay, 0.012, 0.32, 0.95, S.laneOuterX + 0.95, 5.4, -21.05, flagWhiteMat);
  }

  // =============================================================================================
  // 4. GADAI ELEKTRONIK (z = -22.6 .. -29.2)
  // =============================================================================================
  const gadai = new THREE.Group();
  gadai.name = 'GadaiElektronik';
  group.add(gadai);
  {
    const G = P.gadai;
    const SX = G.shopWallX;
    // --- Pole cluster at the North edge of the driveway: big two-sided blade sign + faded blue sign ---
    // (utility pole at local x = 0.25, z = -22.85 comes from the street's West catenary run)
    const yellowPostA = cyl(gadai, 0.05, 0.05, 5.75, 8, -2.42, 2.875, G.signPoleZ, yellowPaintMat);
    yellowPostA.rotation.x = 0.02;
    cyl(gadai, 0.05, 0.05, 5.75, 8, -0.1, 2.875, G.signPoleZ, yellowPaintMat);
    box(gadai, 2.8, 2.5, 0.12, -1.35, 4.45, G.signPoleZ, yellowPaintMat, true);
    signPlane(gadai, signBladeNorth, 2.76, 2.46, -1.35, 4.45, G.signPoleZ + 0.065, 0);
    signPlane(gadai, signBladeSouth, 2.76, 2.46, -1.35, 4.45, G.signPoleZ - 0.065, Math.PI);
    box(gadai, 1.55, 1.25, 0.1, -1.9, 2.5, G.signPoleZ, blueSignEdgeMat, true);
    signPlane(gadai, signBlueElek, 1.51, 1.21, -1.9, 2.5, G.signPoleZ + 0.055, 0);
    signPlane(gadai, signBlueElek, 1.51, 1.21, -1.9, 2.5, G.signPoleZ - 0.055, Math.PI);

    // --- Shopfront, 3.2m behind the sidewalk: stone-clad wall, yellow door, tiled pier ---
    wallRun(gadai, SX, G.z0, 2.4, 0.3, [{ len: G.z0 - G.doorMaxZ, kind: 'solid' }], rubbleMat, 1.5);
    span(gadai, SX - 0.15, SX + 0.15, 2.3, 2.4, G.doorMaxZ, G.doorMinZ, yellowDoorMat);
    span(gadai, SX - 0.15, SX + 0.15, 0, 2.4, G.doorMinZ, G.pierMinZ, whiteTrimMat);
    span(gadai, SX - 0.15, SX + 0.15, 2.4, G.shopRoofY, G.z0, G.pierMinZ, paleCreamMat);
    for (const z of [G.doorMaxZ - 0.04, G.doorMinZ + 0.04]) box(gadai, 0.34, 2.3, 0.08, SX, 1.15, z, yellowDoorMat);
    // Door leaf folded back into the shop
    box(gadai, 0.8, 2.2, 0.05, SX - 0.55, 1.1, G.doorMaxZ - 0.1, yellowDoorMat);
    // Banner leaning on the stone wall (2.3m x 1.75m)
    box(gadai, 0.04, 1.79, 2.34, SX + 0.19, 1.45, -24.55, blackSteelMat);
    signPlane(gadai, signGadaiWall, 2.3, 1.75, SX + 0.215, 1.45, -24.55);

    // --- Shop interior: tiled floor, checker tile wall, counter, poster ---
    span(gadai, G.shopBackX, SX, 0, 0.02, G.z0, G.pierMinZ, tileFloorMat);
    span(gadai, G.shopBackX, SX, 2.5, G.shopRoofY, G.z0, G.pierMinZ, ceilingDarkMat, true);
    span(gadai, G.shopBackX, SX, 0, 2.5, G.pierMinZ, G.pierMinZ - 0.1, warmInteriorMat);
    signPlane(gadai, signChecker, 5.9, 2.5, G.shopBackX + 0.02, 1.25, (G.z0 + G.pierMinZ) / 2);
    signPlane(gadai, signGadaiInside, 0.9, 0.9, G.shopBackX + 0.04, 1.75, -27.1);
    span(gadai, G.shopBackX, -5.5, 0, 1.0, -23.6, -26.4, darkWoodMat);
    span(gadai, G.shopBackX, -5.45, 1.0, 1.05, -23.55, -26.45, counterTopMat);
    for (let i = 0; i < 4; i += 1) {
      box(gadai, 0.3, 0.22, 0.36, -6.0, 1.16, -23.95 - i * 0.62, i % 2 === 0 ? blackSteelMat : alumMat);
    }

    // --- Rusty tin canopy with the BUNGA 5% banner on its front edge + mesh box at the South end ---
    ribRoof(gadai, 1.25, 5.7, SX + 0.55, G.shopRoofY - 0.02, (G.z0 + G.pierMinZ) / 2 - 0.05, rustRibMat, -0.1);
    box(gadai, 0.04, 0.96, 4.44, SX + 1.1, 2.86, -25.6, blackSteelMat);
    signPlane(gadai, signBunga, 4.4, 0.92, SX + 1.125, 2.86, -25.6);
    span(gadai, SX + 0.55, SX + 1.12, 2.45, 3.25, -27.85, -28.42, meshPanelMat);
    const canopyPost = cyl(gadai, 0.05, 0.05, 3.25, 8, SX + 1.05, 1.62, -23.3, yellowPaintMat);
    canopyPost.rotation.z = 0.03;

    // --- South boundary: stone wall back to the shop + stone pillar with a white cap at the sidewalk ---
    texBox(gadai, -0.65 - (SX + 0.15), 2.7, 0.25, (SX + 0.15 - 0.65) / 2, 1.35, G.pierMinZ - 0.13, rubbleMat, 1.5, 1.5);
    texBox(gadai, 0.65, 2.9, 0.65, -0.325, 1.45, G.pierMinZ - 0.325, rubbleMat, 1.5, 1.5, { castShadow: true });
    box(gadai, 0.75, 0.1, 0.75, -0.325, 2.95, G.pierMinZ - 0.325, whiteTrimMat);
    blob(gadai, 0.3, 0.3, 0.2, -28.1, bagBlackMat, 1.1, 0.75, 1.0);
    blob(gadai, 0.26, 0.62, 0.18, -28.3, bagBlackMat, 1.0, 0.8, 1.1);
    blob(gadai, 0.22, 0.35, 0.42, -28.3, bagBlackMat, 1.0, 0.7, 1.0);
    box(gadai, 0.22, 0.11, 0.11, 0.82, 0.055, -28.05, cementGreyMat);

    // --- Tall standee turned towards traffic ---
    const standee = new THREE.Group();
    standee.position.set(0.55, 0, -27.1);
    standee.rotation.y = 0.75;
    box(standee, 0.03, 1.95, 0.7, 0, 1.1, 0, whiteTrimMat);
    signPlane(standee, signStandee, 0.68, 1.93, 0.02, 1.1, 0, Math.PI / 2);
    box(standee, 0.04, 0.04, 0.8, 0, 0.05, 0, rustSteelMat);
    box(standee, 0.7, 0.04, 0.04, 0, 0.05, 0, rustSteelMat);
    gadai.add(standee);

    // --- Yellow three-storey building behind the shop, with the rooftop billboard ---
    const RX = G.shopBackX;
    span(gadai, G.rearBackX, RX, 0, G.rearHeight, G.z0, G.z1, yellowWallMat, true);
    span(gadai, G.rearBackX - 0.1, RX + 0.12, G.rearHeight, G.rearHeight + 0.35, G.z0 + 0.1, G.z1 - 0.1, paleCreamMat);
    span(gadai, RX, RX + 0.6, 6.42, 6.58, -23.4, -27.3, ochreLedgeMat);
    // First-floor window band (three bays) and two second-floor windows
    span(gadai, RX, RX + 0.03, 4.2, 5.65, -23.6, -27.4, darkGlassMat);
    for (const z of [-23.6, -24.87, -26.13, -27.4]) box(gadai, 0.07, 1.55, 0.1, RX + 0.03, 4.925, z, yellowWallMat);
    for (const z of [-24.3, -26.6]) {
      span(gadai, RX, RX + 0.03, 7.3, 8.6, z + 0.55, z - 0.55, darkGlassMat);
      span(gadai, RX, RX + 0.05, 8.6, 8.67, z + 0.6, z - 0.6, paleCreamMat);
    }
    // Rusty steel service frame clamped to the front (platform, rails, raking ladder)
    const frameX = RX + 1.15;
    for (const z of [-23.8, -25.3, -26.8]) {
      box(gadai, 0.05, 2.9, 0.05, frameX, 7.9, z, rustSteelMat);
      box(gadai, 1.15, 0.05, 0.05, RX + 0.575, 6.6, z, rustSteelMat);
      box(gadai, 1.15, 0.05, 0.05, RX + 0.575, 9.3, z, rustSteelMat);
    }
    for (const y of [6.6, 7.55, 8.4, 9.3]) box(gadai, 0.05, 0.05, 3.05, frameX, y, -25.3, rustSteelMat);
    span(gadai, RX + 0.02, frameX, 6.56, 6.6, -23.8, -26.8, meshPanelMat);
    const ladder = box(gadai, 0.05, 0.08, 4.3, frameX + 0.04, 7.6, -25.4, rustSteelMat);
    ladder.rotation.x = 0.68;
    const brace = box(gadai, 0.04, 0.04, 3.9, frameX - 0.5, 5.2, -26.2, rustSteelMat);
    brace.rotation.x = -0.82;
    // Rooftop billboard 4.9m x 2.75m on a steel frame with two gooseneck lamps
    const boardY = G.rearHeight + 0.35 + 0.25 + 1.375;
    for (const z of [-23.6, -25.4, -27.2]) box(gadai, 0.08, 3.2, 0.08, RX - 0.18, G.rearHeight + 1.75, z, blackSteelMat);
    box(gadai, 0.1, 2.79, 4.94, RX - 0.06, boardY, -25.4, blackSteelMat, true);
    signPlane(gadai, signGadaiBillboard, 4.9, 2.75, RX - 0.005, boardY, -25.4);
    for (const z of [-24.4, -26.4]) {
      const arm = cyl(gadai, 0.02, 0.02, 1.5, 6, RX + 0.5, boardY + 1.75, z, blackSteelMat);
      arm.rotation.z = -1.0;
      box(gadai, 0.22, 0.08, 0.14, RX + 1.12, boardY + 2.12, z, blackSteelMat);
    }
  }
  addBikeSlot(-1.9, -24.45, -Math.PI / 2 + 0.5, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(-1.45, -26.75, -Math.PI / 2 - 0.3, 'STREET', 0x1e293b, -0.07);

  // --- Service drops from the Gadai pole to the stair building ---
  for (const [dz, dy] of [
    [0.6, 0.7],
    [-0.5, 1.2],
    [1.4, 0.2],
  ] as const) {
    const drop = box(group, 0.02, 0.02, 3.2, -1.3, 7.3 + dy, -22.85 + dz, rubberMat);
    drop.rotation.y = Math.PI / 2 + dz * 0.2;
    drop.rotation.z = 0.18;
  }

  // ---------------------------------------------------------------------------------------------
  // PACK + PAINT THE SIGN ATLAS, THEN POINT EVERY SIGN FACE AT ITS RECTANGLE
  // ---------------------------------------------------------------------------------------------
  const packOrder = [...atlasRects].sort((a, b) => b.h - a.h);
  // First-fit shelves: tallest signs open a shelf, smaller ones fill whatever shelf still has room
  const shelves: Array<{ y: number; h: number; x: number }> = [];
  let usedH = 0;
  for (const rect of packOrder) {
    let shelf = shelves.find((sh) => sh.x + rect.w <= SIGN_ATLAS_W && rect.h <= sh.h);
    if (!shelf) {
      shelf = { y: usedH === 0 ? 0 : usedH + SIGN_ATLAS_GUTTER, h: rect.h, x: 0 };
      shelves.push(shelf);
      usedH = shelf.y + shelf.h;
    }
    rect.x = shelf.x;
    rect.y = shelf.y;
    shelf.x += rect.w + SIGN_ATLAS_GUTTER;
  }
  const atlasH = usedH <= 1024 ? 1024 : 2048;
  const atlasCanvas = makeCanvas(SIGN_ATLAS_W, atlasH);
  if (atlasCanvas) {
    const { canvas, ctx } = atlasCanvas;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, SIGN_ATLAS_W, atlasH);
    for (const rect of atlasRects) {
      ctx.save();
      ctx.translate(rect.x, rect.y);
      ctx.beginPath();
      ctx.rect(0, 0, rect.w, rect.h);
      ctx.clip();
      rect.draw(ctx, rect.w, rect.h);
      ctx.restore();
    }
    const atlasTex = trackTex(new THREE.CanvasTexture(canvas));
    atlasTex.colorSpace = THREE.SRGBColorSpace;
    atlasTex.anisotropy = 8;
    atlasTex.needsUpdate = true;
    signAtlasMat.map = atlasTex;
    signAtlasMat.needsUpdate = true;
  }
  for (const { geo, rect } of atlasUses) {
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i += 1) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      uv.setXY(i, (rect.x + u * rect.w) / SIGN_ATLAS_W, 1 - (rect.y + (1 - v) * rect.h) / atlasH);
    }
    uv.needsUpdate = true;
  }
  group.userData.signAtlas = { width: SIGN_ATLAS_W, height: atlasH, usedHeight: usedH, signs: atlasRects.length };

  const dispose = () => {
    disposed = true;
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, bikeSlots, dispose };
}
