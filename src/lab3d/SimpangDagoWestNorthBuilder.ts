import { createBranchSpray, createTreeMaterial } from './TreeAssets';
import * as THREE from 'three';
import { fitSimpangDagoFrontage } from './simpangDagoFrontage';
import { BANDUNG_NODES } from './BandungRoadNetwork';
import type {
  NorthToBetuahBikeSlot,
  NorthToBetuahCarSlot,
  NorthToBetuahCullZone,
} from './DipatiUkurNorthToBetuahBuilder';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface SimpangDagoWestNorthOptions {
  groundY: number;
  renderer?: THREE.WebGLRenderer;
}

export interface SimpangDagoWestNorthResult {
  group: THREE.Group;
  carSlots: NorthToBetuahCarSlot[];
  bikeSlots: NorthToBetuahBikeSlot[];
  cullZones: NorthToBetuahCullZone[];
  dispose: () => void;
  signAtlasOverflow: boolean;
}

const ROAD_HALF_WIDTH = 6.4;
const SIDEWALK_WIDTH = 2.2;
const OUTER_SIDEWALK_BACK_LAT = ROAD_HALF_WIDTH + SIDEWALK_WIDTH; // 8.6m

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function makeTex(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  repeat = false,
  anisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Computes the local coordinate frame for Segment 3 reversed (`SIMPANG_DAGO -> DU_CURVE_N2`).
 * - Local +Z (`lz`) runs from SIMPANG_DAGO (0) toward DU_CURVE_N2 (~40.61m).
 * - Local +X (`lx`) runs along N_outer = (+tz, -tx) INTO the outer (North/West) building lots.
 * - Local -X (`lx < 0`) points across the sidewalk (-2.2m curb) toward Jl. Dipati Ukur road center (-8.6m).
 */
function computeOuterSegmentFrame(ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax;
  const dz = bz - az;
  const length = Math.hypot(dx, dz);
  const tx = dx / length;
  const tz = dz / length;
  const nx = tz;
  const nz = -tx;
  return {
    originX: ax + nx * OUTER_SIDEWALK_BACK_LAT,
    originZ: az + nz * OUTER_SIDEWALK_BACK_LAT,
    rotY: Math.atan2(tx, tz),
    length,
    tx,
    tz,
    nx,
    nz,
  };
}

/**
 * 1:1 Photorealistic Outer (North/West) strip of `dipati-ukur-north` starting from
 * Lampu Merah Simpang Dago (`SIMPANG_DAGO -> DU_CURVE_N2`, directly across from Lintas Shuttle & Circle K):
 *  1. Warteg Simpang Dago (`lz = 9.0 .. 15.4`)
 *  2. Bhisa Shuttle (2 custom silver-grey HiAce vans) + Pusat Oleh-Oleh Bolu Susu Lembang (`lz = 15.4 .. 22.0`)
 *  3. Pasteur Trans & RM Pondok Kamu / Rumah Dijual (2 custom purple-stripe HiAce vans) (`lz = 22.0 .. 28.4`)
 *  4. Toko Sumber Rezeki & Gerobak Bubur Lemu (`lz = 28.4 .. 31.6`)
 *  5. King Photo Copy + 2 bikeSlots + traffic cones (`lz = 31.6 .. 35.4`)
 *  6. Pusat Gadai Indonesia + 1 bikeSlot (`lz = 35.4 .. 37.8`)
 *  7. Rindu 99 Printing (`lz = 37.8 .. 40.4`)
 */
export function buildSimpangDagoWestNorthRow(
  options: SimpangDagoWestNorthOptions
): SimpangDagoWestNorthResult {
  const SW_Y = options.groundY;
  const maxAniso = options.renderer ? Math.min(8, options.renderer.capabilities.getMaxAnisotropy()) : 4;

  const group = new THREE.Group();
  group.name = 'SimpangDagoWestNorthRow';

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
    if (t) textures.push(t);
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
    castShadow = false
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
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
    const mesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rTop, rBot, h, seg)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addBeam = (
    parent: THREE.Object3D,
    a: THREE.Vector3,
    b: THREE.Vector3,
    thick: number,
    mat: THREE.Material
  ): THREE.Mesh => {
    const len = a.distanceTo(b);
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(thick, thick, len)), mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.lookAt(b);
    parent.add(mesh);
    return mesh;
  };

  const makePatternMat = (
    w: number,
    h: number,
    drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    opts?: { repeatX?: number; repeatY?: number; roughness?: number; metalness?: number }
  ): THREE.MeshStandardMaterial => {
    const res = makeCanvas(w, h);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      drawFn(res.ctx, w, h);
      const rep = (opts?.repeatX ?? 1) !== 1 || (opts?.repeatY ?? 1) !== 1;
      tex = trackTex(makeTex(res.canvas, opts?.repeatX ?? 1, opts?.repeatY ?? 1, rep, maxAniso));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: opts?.roughness ?? 0.84,
        metalness: opts?.metalness ?? 0.04,
      })
    );
  };

  // =========================================================================
  // SHARED ARCHITECTURAL & PROP MATERIALS (20 base + 1 signAtlas = 21 <= 22)
  // =========================================================================
  const apronConcreteMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#73716c';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 240; i += 1) {
        const x = hash2(i, 4.1) * w;
        const y = hash2(i, 9.3) * h;
        const s = 92 + Math.floor(hash2(i, 15.7) * 42);
        ctx.fillStyle = `rgba(${s},${s - 2},${s - 6},0.24)`;
        ctx.fillRect(x, y, 12, 10);
      }
      // Subtle concrete slab joints & tire-worn patches
      ctx.strokeStyle = 'rgba(42,40,36,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.beginPath();
      ctx.moveTo(0, h * 0.5);
      ctx.lineTo(w, h * 0.5);
      ctx.stroke();
    },
    { repeatX: 5, repeatY: 12, roughness: 0.92 }
  );

  const weatheredWhiteMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#e8e9eb';
      ctx.fillRect(0, 0, w, h);
      const g = ctx.createLinearGradient(0, 0, 0, h * 0.34);
      g.addColorStop(0, 'rgba(84,88,82,0.3)');
      g.addColorStop(1, 'rgba(84,88,82,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h * 0.34);
      ctx.strokeStyle = 'rgba(130,136,142,0.18)';
      ctx.lineWidth = 2;
      for (let x = 64; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    },
    { repeatX: 2, repeatY: 1, roughness: 0.84 }
  );

  const weatheredGreyMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#7e8388';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i += 1) {
        const x = hash2(i, 2.7) * w;
        const len = 40 + hash2(i, 6.4) * 140;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(92,98,66,0.24)' : 'rgba(44,48,52,0.24)';
        ctx.fillRect(x, 0, 10 + hash2(i, 8.9) * 16, len);
      }
    },
    { repeatX: 2, repeatY: 1, roughness: 0.9 }
  );

  // Iconic bright vertical corrugated green zinc sheet (Warteg Simpang Dago, Photos 1 & 2)
  const corrugatedGreenMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#339944';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = '#47b857';
        ctx.fillRect(x, 0, 6, h);
        ctx.fillStyle = '#247332';
        ctx.fillRect(x + 8, 0, 5, h);
        ctx.fillStyle = 'rgba(20,45,22,0.28)';
        ctx.fillRect(x + 13, 0, 3, h);
      }
      // Subtle tropical rain streaks near bottom edge
      const g = ctx.createLinearGradient(0, h * 0.72, 0, h);
      g.addColorStop(0, 'rgba(24,38,24,0)');
      g.addColorStop(1, 'rgba(24,38,24,0.32)');
      ctx.fillStyle = g;
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
    },
    { repeatX: 3, repeatY: 1, roughness: 0.56, metalness: 0.26 }
  );

  // Royal-blue folding steel shutter gate (Rindu 99 Printing, Photos 4 & 5)
  const blueShutterMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#1b5cb8';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 18) {
        ctx.fillStyle = '#266fd1';
        ctx.fillRect(x + 2, 0, 7, h);
        ctx.fillStyle = '#103e82';
        ctx.fillRect(x + 13, 0, 4, h);
      }
      // Horizontal folding-gate lock bar & bottom splash weathering
      ctx.fillStyle = 'rgba(15,35,68,0.45)';
      ctx.fillRect(0, h * 0.52, w, 6);
      const g = ctx.createLinearGradient(0, h * 0.8, 0, h);
      g.addColorStop(0, 'rgba(38,40,42,0)');
      g.addColorStop(1, 'rgba(38,40,42,0.38)');
      ctx.fillStyle = g;
      ctx.fillRect(0, h * 0.8, w, h * 0.2);
    },
    { repeatX: 2, repeatY: 1, roughness: 0.48, metalness: 0.34 }
  );

  // Beige/cream folding steel shutter gate (Pasteur Trans / RM Pondok Kamu, Photo 3)
  const beigeShutterMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#b9ad97';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = '#ccc1ab';
        ctx.fillRect(x + 1, 0, 6, h);
        ctx.fillStyle = '#8b7f6b';
        ctx.fillRect(x + 11, 0, 4, h);
      }
      ctx.fillStyle = 'rgba(55,48,38,0.28)';
      ctx.fillRect(0, h * 0.54, w, 5);
    },
    { repeatX: 3, repeatY: 1, roughness: 0.64, metalness: 0.2 }
  );

  // Weathered red-brick masonry (RM Pondok Kamu center plaque, Photos 3 & 4)
  const brickRedMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#a85b4c';
      ctx.fillRect(0, 0, w, h);
      for (let row = 0; row < 16; row += 1) {
        const y = row * 16;
        const offset = (row % 2) * 16;
        for (let col = -1; col < 9; col += 1) {
          const x = col * 32 + offset;
          const v = Math.floor(hash2(col + 10, row + 5) * 24) - 12;
          ctx.fillStyle = `rgb(${168 + v}, ${88 + Math.floor(v * 0.6)}, ${74 + Math.floor(v * 0.5)})`;
          ctx.fillRect(x + 1, y + 1, 30, 14);
        }
      }
    },
    { repeatX: 2, repeatY: 2, roughness: 0.88 }
  );

  const galvSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb6bec6, roughness: 0.36, metalness: 0.62 })
  );
  const hiaceSilverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcfd4da, roughness: 0.32, metalness: 0.48 })
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e232a, roughness: 0.62, metalness: 0.3 })
  );
  const darkGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.14, metalness: 0.54 })
  );
  const warmGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff4d6,
      emissive: 0xffefc2,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    })
  );
  const bhisaRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc9262c, roughness: 0.46 }));
  const bhisaOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xea6a18, roughness: 0.46 }));
  const skyBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e88e5, roughness: 0.48 }));
  const pasteurPurpleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6d3b9e, roughness: 0.46 }));
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6e4e34, roughness: 0.88 }));
  const canopyMat = trackMat(createTreeMaterial());
  const leafDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2d5a24, roughness: 0.86 }));
  const leafMidMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4d8232, roughness: 0.82 }));
  const yellowAccentMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 }));

  // =========================================================================
  // SINGLE SHARED SIGN ATLAS (2048x2048, all front-side -> 1 material)
  // =========================================================================
  const signAtlas = createSignAtlas(2048, 2048);

  const addSignPlane = (
    parent: THREE.Object3D,
    planeW: number,
    planeH: number,
    x: number,
    y: number,
    z: number,
    tile: SignAtlasTile,
    rotY = -Math.PI / 2
  ): THREE.Mesh => {
    const mesh = signAtlas.createSignMesh(planeW, planeH, tile, trackGeo);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  // 1. WARTEG SIMPANG DAGO signboard (Photos 1 & 2)
  const wartegSignTile = signAtlas.addTile(384, 112, (ctx, w, h) => {
    ctx.fillStyle = '#f8f2cf';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1d7a36';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.textAlign = 'center';
    ctx.font = '900 54px Arial Black, Arial, sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#facc15';
    ctx.strokeText('WARTEG', w * 0.5, 62);
    ctx.fillStyle = '#15803d';
    ctx.fillText('WARTEG', w * 0.5, 62);
    ctx.font = '900 26px Arial, sans-serif';
    ctx.fillStyle = '#b91c1c';
    ctx.fillText('SIMPANG DAGO', w * 0.5, 96);
  });

  // 2. BHISA SHUTTLE garage fascia (Photo 2)
  const bhisaFasciaTile = signAtlas.addTile(384, 112, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#c81e2b');
    g.addColorStop(0.28, '#ea580c');
    g.addColorStop(0.58, '#f8fafc');
    g.addColorStop(1, '#f97316');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, h - 18, w, 18);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 44px Arial Black, Arial, sans-serif';
    ctx.fillText('BHISA', 22, 56);
    ctx.fillStyle = '#1e293b';
    ctx.font = '800 18px Arial, sans-serif';
    ctx.fillText('SHUTTLE · BANDUNG - JKT', 178, 44);
    ctx.fillStyle = '#c81e2b';
    ctx.font = '700 15px Arial, sans-serif';
    ctx.fillText('PT Bhinneka Sangkuriang Transport', 178, 68);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.font = '700 11px Arial, sans-serif';
    ctx.fillText('POOL SIMPANG DAGO  ·  BHISA.ID  ·  0812 2255 214', w * 0.5, h - 5);
  });

  // 3. BHISA HiAce silver-grey van side livery (Photos 1 & 2)
  const bhisaVanSideTile = signAtlas.addTile(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#cfd4da';
    ctx.fillRect(0, 0, w, h);
    // Top fleet text
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1f2937';
    ctx.font = '700 14px Arial, sans-serif';
    ctx.fillText('PT Bhinneka Sangkuriang Transport', 14, 20);
    ctx.textAlign = 'right';
    ctx.font = '800 15px Arial, sans-serif';
    ctx.fillText('BS. 524', w - 16, 20);
    // Sweeping dark charcoal & crimson Bhisa stripe
    ctx.fillStyle = '#23262d';
    ctx.beginPath();
    ctx.moveTo(0, 42);
    ctx.lineTo(w, 64);
    ctx.lineTo(w, 108);
    ctx.lineTo(0, 96);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(0, 94);
    ctx.lineTo(w, 104);
    ctx.lineTo(w, 120);
    ctx.lineTo(0, 112);
    ctx.closePath();
    ctx.fill();
    // White BHISA winged wordmark
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 32px Arial Black, Arial, sans-serif';
    ctx.fillText('BHISA', w * 0.54, 84);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '700 10px Arial, sans-serif';
    ctx.fillText('BHINNEKA SANGKURIANG', w * 0.54, 98);
  });

  // 4. PUSAT OLEH-OLEH BANDUNG / BOLU SUSU LEMBANG fascia (Photo 2)
  const boluFasciaTile = signAtlas.addTile(384, 160, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#38bdf8');
    g.addColorStop(0.55, '#0284c7');
    g.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('PUSAT OLEH-OLEH BANDUNG', w * 0.5, 32);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 24px Arial Black, Arial, sans-serif';
    ctx.fillText('BOLU SUSU LEMBANG ASLI', w * 0.5, 62);
    // Red PROMO badge
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(w * 0.24, 74, w * 0.52, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 20px Arial, sans-serif';
    ctx.fillText('PROMO 100rb 3 BOX', w * 0.5, 102);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText('TIRAMISU · BROWNIES · ALMOND CRISPY · PIA SUSU', w * 0.5, 142);
  });

  // 5. Tall roadside pole signboard: tiramisu BOLU SUSU LEMBANG ASLI (Photo 2)
  const boluPoleTile = signAtlas.addTile(192, 192, (ctx, w, h) => {
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(6, 6, w - 12, h - 12);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'italic 800 22px Georgia, serif';
    ctx.fillText('tiramisu', w * 0.5, 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px Arial Black, Arial, sans-serif';
    ctx.fillText('BOLU', w * 0.5, 76);
    ctx.fillText('SUSU', w * 0.5, 110);
    ctx.fillStyle = '#0c4a6e';
    ctx.font = '900 18px Arial, sans-serif';
    ctx.fillText('LEMBANG ASLI', w * 0.5, 134);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(14, 146, w - 28, 34);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 16px Arial, sans-serif';
    ctx.fillText('PROMO 100rb 3 BOX', w * 0.5, 169);
  });

  // 6. Yellow BAKMIE MAMAM vinyl banner (Photo 2)
  const bakmieBannerTile = signAtlas.addTile(256, 144, (ctx, w, h) => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 30px Arial Black, Arial, sans-serif';
    ctx.fillText('BAKMIE MAMAM', w * 0.5, 42);
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 15px Arial, sans-serif';
    ctx.fillText('MIE AYAM · YAMIN · PANGSIT', w * 0.5, 72);
    ctx.fillText('BASO · KWETIAU · BIHUN', w * 0.5, 96);
    ctx.fillStyle = '#15803d';
    ctx.font = '800 15px Arial, sans-serif';
    ctx.fillText('Jl. Simpang Dago', w * 0.5, 126);
  });

  // 7. Tall purple vertical PASTEUR TRANS billboard (Photo 3)
  const pasteurBillboardTile = signAtlas.addTile(160, 192, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#7c3aed');
    g.addColorStop(0.55, '#6b21a8');
    g.addColorStop(1, '#4c1d95');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Top white logo pill
    ctx.fillStyle = '#f3e8ff';
    ctx.fillRect(14, 8, w - 28, 28);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#581c87';
    ctx.font = '900 16px Arial Black, Arial, sans-serif';
    ctx.fillText('PASTEUR', w * 0.5, 24);
    ctx.font = '700 9px Arial, sans-serif';
    ctx.fillText('TRANS', w * 0.5, 33);
    // Bold NOW OPENING
    ctx.fillStyle = '#fde047';
    ctx.font = '900 22px Arial Black, Arial, sans-serif';
    ctx.fillText('NOW', w * 0.5, 62);
    ctx.fillText('OPENING', w * 0.5, 84);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px Arial, sans-serif';
    ctx.fillText('JATINANGOR', w * 0.5, 106);
    ctx.fillText('BANDUNG', w * 0.5, 122);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 20px Arial Black, Arial, sans-serif';
    ctx.fillText('RP. 13.000', w * 0.5, 148);
    ctx.fillStyle = '#e9d5ff';
    ctx.font = '700 10px Arial, sans-serif';
    ctx.fillText('SHUTTLE · PAKET · DAGO', w * 0.5, 174);
  });

  // 8. Red-brick RUMAH MAKAN PONDOK KAMU plaque (Photos 3 & 4)
  const pondokKamuTile = signAtlas.addTile(224, 160, (ctx, w, h) => {
    ctx.fillStyle = '#a85a4c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#7c3f34';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde68a';
    ctx.font = '800 18px Arial, sans-serif';
    ctx.fillText('RUMAH MAKAN', w * 0.5, 48);
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '900 26px Arial Black, Arial, sans-serif';
    ctx.fillText('PONDOK KAMU', w * 0.5, 86);
    ctx.fillStyle = '#fef3c7';
    ctx.font = '800 16px Arial, sans-serif';
    ctx.fillText('MASAKAN PADANG', w * 0.5, 120);
  });

  // 9. Yellow vertical RUMAH DIJUAL banner (Photo 3)
  const rumahDijualTile = signAtlas.addTile(144, 192, (ctx, w, h) => {
    ctx.fillStyle = '#fde047';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#111827';
    ctx.font = '900 28px Arial Black, Arial, sans-serif';
    ctx.fillText('RUMAH', w * 0.5, 52);
    ctx.fillText('DIJUAL', w * 0.5, 86);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(10, 102, w - 20, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 12px Arial, sans-serif';
    ctx.fillText('TANPA PERANTARA', w * 0.5, 119);
    ctx.fillStyle = '#111827';
    ctx.font = '800 13px Arial, sans-serif';
    ctx.fillText('HUB. 081214475001', w * 0.5, 158);
  });

  // 10. PASTEUR TRANS purple-stripe HiAce van side livery (Photo 3)
  const pasteurVanSideTile = signAtlas.addTile(384, 112, (ctx, w, h) => {
    ctx.fillStyle = '#cfd4da';
    ctx.fillRect(0, 0, w, h);
    // Sweeping purple livery wave
    ctx.fillStyle = '#7c3aed';
    ctx.beginPath();
    ctx.moveTo(0, 62);
    ctx.quadraticCurveTo(w * 0.45, 22, w, 58);
    ctx.lineTo(w, 102);
    ctx.quadraticCurveTo(w * 0.45, 76, 0, 106);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4c1d95';
    ctx.fillRect(0, 96, w, 12);
    // Crisp PASTEUR TRANS brand text
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 32px Arial Black, Arial, sans-serif';
    ctx.fillText('PASTEUR TRANS', w * 0.5, 74);
  });

  // 11. Blue TOKO SUMBER REZEKI signboard (Photos 2, 3, 4)
  const sumberRezekiTile = signAtlas.addTile(320, 112, (ctx, w, h) => {
    ctx.fillStyle = '#1d6ec9';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    // Left circular AQUA crest
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(46, h * 0.5, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d6ec9';
    ctx.textAlign = 'center';
    ctx.font = '900 13px Arial, sans-serif';
    ctx.fillText('AQUA', 46, h * 0.5 + 5);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px Arial Black, Arial, sans-serif';
    ctx.fillText('TOKO', 194, 48);
    ctx.font = '900 24px Arial Black, Arial, sans-serif';
    ctx.fillText('SUMBER REZEKI', 194, 84);
  });

  // 12. Glowing blue L.A ICE lightbox (Photos 3 & 4)
  const laIceTile = signAtlas.addTile(320, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0f172a');
    g.addColorStop(0.5, '#1d4ed8');
    g.addColorStop(1, '#38bdf8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Icy cyan halo ring
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(68, 60, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 44px Arial Black, Arial, sans-serif';
    ctx.fillText('L.A', 214, 64);
    ctx.fillStyle = '#bae6fd';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.fillText('ICE', 214, 92);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '700 12px Arial, sans-serif';
    ctx.fillText('NEW SENSATION OF ICE', 160, 114);
  });

  // 13. Red DRP banner (Photos 3 & 4)
  const drpBannerTile = signAtlas.addTile(288, 112, (ctx, w, h) => {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.62, 0);
    ctx.lineTo(w * 0.74, h * 0.5);
    ctx.lineTo(w * 0.62, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 46px Arial Black, Arial, sans-serif';
    ctx.fillText('DRP', 28, 72);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e4e4e7';
    ctx.font = '700 14px Arial, sans-serif';
    ctx.fillText('TOKO', w * 0.85, 48);
    ctx.fillText('SUMBER', w * 0.85, 68);
    ctx.fillText('REZEKI', w * 0.85, 88);
  });

  // 14. Classic BUBUR LEMU wooden pushcart panel (Photo 3)
  const buburLemuTile = signAtlas.addTile(224, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '900 42px Arial Black, Arial, sans-serif';
    ctx.fillText('BU BUR', w * 0.5, 56);
    ctx.fillText('LE MU', w * 0.5, 104);
  });

  // 15. Red KING upper banner (Photo 4)
  const kingRedBannerTile = signAtlas.addTile(384, 112, (ctx, w, h) => {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(0, 0, w, 26);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fde047';
    ctx.font = '900 44px Arial Black, Arial, sans-serif';
    ctx.fillText('KING', 24, 82);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px Arial, sans-serif';
    ctx.fillText('ATK · STATIONERY · ZEBRA', 158, 66);
    ctx.fillStyle = '#fecaca';
    ctx.font = '700 14px Arial, sans-serif';
    ctx.fillText('LENGKAP & TERJANGKAU', 158, 92);
  });

  // 16. Light-blue KING PHOTO COPY fascia (Photo 4)
  const kingPhotoCopyTile = signAtlas.addTile(384, 112, (ctx, w, h) => {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.textAlign = 'center';
    ctx.font = '900 32px Arial Black, Arial, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#0c4a6e';
    ctx.strokeText('KING PHOTO COPY', w * 0.5, 42);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('KING PHOTO COPY', w * 0.5, 42);
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 14px Arial, sans-serif';
    ctx.fillText('COPY COLOUR, SCAN, PRINT A4-A3, JILID HARD COVER', w * 0.5, 70);
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText('JILID LANGSUNG · RING KAWAT · LAMINATING · ATK', w * 0.5, 94);
  });

  // 17. Tall vertical sky-blue PUSAT GADAI INDONESIA signboard (Photo 4)
  const pusatGadaiTile = signAtlas.addTile(144, 192, (ctx, w, h) => {
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, w, h);
    // White top brand header
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, 46);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0369a1';
    ctx.font = '900 13px Arial Black, Arial, sans-serif';
    ctx.fillText('PUSAT GADAI', w * 0.5, 22);
    ctx.font = '800 11px Arial, sans-serif';
    ctx.fillText('INDONESIA', w * 0.5, 38);
    // Main slogan
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 19px Arial Black, Arial, sans-serif';
    ctx.fillText('GADAIKAN', w * 0.5, 82);
    ctx.fillText('DENGAN', w * 0.5, 108);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('RASA AMAN', w * 0.5, 134);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '700 11px Arial, sans-serif';
    ctx.fillText('Aman Diasuransikan', w * 0.5, 156);
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(8, 166, w - 16, 20);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 11px Arial, sans-serif';
    ctx.fillText('0811 1977 8344', w * 0.5, 180);
  });

  // 18. Weathered rindu 99 PRINTING banner (Photos 4 & 5)
  const rindu99Tile = signAtlas.addTile(384, 112, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#cbd5e1');
    g.addColorStop(0.55, '#94a3b8');
    g.addColorStop(1, '#334155');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, h - 22, w, 22);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1d4ed8';
    ctx.font = 'italic 900 42px Arial Black, Arial, sans-serif';
    ctx.fillText('rindu', 18, 52);
    ctx.fillStyle = '#ea580c';
    ctx.fillText('99', 156, 52);
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 22px Arial Black, Arial, sans-serif';
    ctx.fillText('PRINTING', 228, 48);
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText('PRINT LASER · SPANDUK · X-BANNER · STICKER', 18, 78);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 11px Arial, sans-serif';
    ctx.fillText('081220228081   ·   JL. DIPATI UKUR NO. 99', 18, h - 7);
  });

  // =========================================================================
  // VEHICLE SLOT & PROP HELPERS
  // =========================================================================
  const shuttles: THREE.Group[] = [];
  const carSlots: NorthToBetuahCarSlot[] = [];
  const bikeSlots: NorthToBetuahBikeSlot[] = [];

  const addBikeSlot = (
    zoneGroup: THREE.Group,
    x: number,
    z: number,
    rotY: number,
    variant: OpenSourceBikeVariant,
    bodyHex: number,
    leanZ: number
  ) => {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(x, 0.02, z);
    bikeRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    addBox(fallbackGroup, 0.42, 0.52, 1.45, 0, 0.54, 0, darkSteelMat);
    bikeRoot.add(fallbackGroup);
    zoneGroup.add(bikeRoot);
    bikeSlots.push({ bikeRoot, fallbackGroup, variant, bodyHex, leanZ });
  };

  const addTropicalTree = (
    parent: THREE.Object3D,
    x: number,
    z: number,
    height: number,
    canopyRadius: number,
    leanX = 0,
    castShadow = true
  ) => {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    const trunkH = height * 0.54;
    const trunk = addCyl(tree, 0.16, 0.26, trunkH, 8, leanX * 0.35, trunkH * 0.5, 0, woodMat, castShadow);
    trunk.rotation.z = -leanX * 0.14;
    const c1 = new THREE.Mesh(trackGeo(createBranchSpray(2 * canopyRadius)), canopyMat);
    c1.position.set(leanX, trunkH + canopyRadius * 0.52, 0);
    c1.scale.set(1.24, 0.82, 1.2);
    c1.castShadow = castShadow;
    c1.receiveShadow = true;
    const c2 = new THREE.Mesh(trackGeo(createBranchSpray(2 * canopyRadius * 0.78)), canopyMat);
    c2.position.set(leanX + canopyRadius * 0.42, trunkH + canopyRadius * 0.82, canopyRadius * 0.38);
    c2.scale.set(1.16, 0.84, 1.12);
    const c3 = new THREE.Mesh(trackGeo(createBranchSpray(2 * canopyRadius * 0.72)), canopyMat);
    c3.position.set(leanX - canopyRadius * 0.42, trunkH + canopyRadius * 0.46, -canopyRadius * 0.36);
    tree.add(c1, c2, c3);
    parent.add(tree);
  };

  /**
   * Custom-detailed static silver-grey Toyota HiAce shuttle van (length ~4.72m, width 1.86m, height 2.24m).
   * Local +Z = front nose (+2.42m), -Z = rear tailgate (-2.30m).
   */
  const addShuttleHiAceVan = (
    parent: THREE.Object3D,
    x: number,
    z: number,
    rotY: number,
    livery: 'BHISA' | 'PASTEUR'
  ) => {
    const van = new THREE.Group();
    van.position.set(x, 0, z);
    van.rotation.y = rotY;

    const accentMat = livery === 'BHISA' ? bhisaRedMat : pasteurPurpleMat;
    const sideTile = livery === 'BHISA' ? bhisaVanSideTile : pasteurVanSideTile;

    // Lower silver-grey body shell + nose + bumpers
    addBox(van, 1.84, 0.9, 4.32, 0, 0.78, -0.06, hiaceSilverMat, true);
    addBox(van, 1.82, 0.66, 0.52, 0, 0.68, 2.16, hiaceSilverMat, true);
    addBox(van, 1.88, 0.24, 0.14, 0, 0.42, 2.42, hiaceSilverMat);
    addBox(van, 1.88, 0.24, 0.14, 0, 0.42, -2.28, hiaceSilverMat);

    // Upper tinted cabin glazing + silver structural pillars
    addBox(van, 1.78, 0.74, 4.14, 0, 1.56, -0.12, darkGlassMat);
    for (const pz of [-2.14, -1.04, 0.08, 1.24, 1.9]) {
      addBox(van, 1.82, 0.76, 0.1, 0, 1.56, pz, hiaceSilverMat);
    }

    // Silver-grey HiAce roof crown + livery side trim stripe
    addBox(van, 1.82, 0.28, 4.26, 0, 2.06, -0.08, hiaceSilverMat, true);
    addBox(van, 1.7, 0.12, 3.82, 0, 2.22, -0.12, hiaceSilverMat);
    addBox(van, 1.86, 0.12, 4.3, 0, 1.18, -0.08, accentMat);
    if (livery === 'BHISA') {
      // Secondary dark-charcoal lower band for Bhisa Shuttle livery
      addBox(van, 1.86, 0.16, 4.28, 0, 0.96, -0.08, darkSteelMat);
    }

    // Sloped front windshield
    const windshield = addBox(van, 1.72, 0.76, 0.08, 0, 1.52, 1.98, darkGlassMat);
    windshield.rotation.x = -0.34;
    // Front chrome grille, warm headlights & yellow commercial plate
    addBox(van, 1.04, 0.24, 0.06, 0, 0.74, 2.43, galvSteelMat);
    addBox(van, 0.34, 0.2, 0.06, -0.68, 0.76, 2.42, warmGlowMat);
    addBox(van, 0.34, 0.2, 0.06, 0.68, 0.76, 2.42, warmGlowMat);
    addBox(van, 0.42, 0.14, 0.04, 0, 0.44, 2.49, bhisaOrangeMat);

    // Vertical rear HiAce red taillights + rear commercial plate
    addBox(van, 0.16, 0.54, 0.06, -0.8, 0.88, -2.27, bhisaRedMat);
    addBox(van, 0.16, 0.54, 0.06, 0.8, 0.88, -2.27, bhisaRedMat);
    addBox(van, 0.44, 0.14, 0.04, 0, 0.74, -2.28, bhisaOrangeMat);

    // Side wing mirrors
    addBox(van, 0.16, 0.2, 0.09, -0.98, 1.32, 1.78, darkSteelMat);
    addBox(van, 0.16, 0.2, 0.09, 0.98, 1.32, 1.78, darkSteelMat);

    // 4 rubber tires + silver alloy rims
    for (const [wx, wz] of [
      [-0.88, 1.44],
      [0.88, 1.44],
      [-0.88, -1.36],
      [0.88, -1.36],
    ]) {
      const tire = addCyl(van, 0.35, 0.35, 0.24, 12, wx, 0.35, wz, darkSteelMat);
      tire.rotation.z = Math.PI / 2;
      const rim = addCyl(van, 0.2, 0.2, 0.26, 10, wx, 0.35, wz, galvSteelMat);
      rim.rotation.z = Math.PI / 2;
    }

    // Crisp livery side decals on both sides
    addSignPlane(van, 3.1, 0.86, -0.935, 0.86, -0.1, sideTile, -Math.PI / 2);
    addSignPlane(van, 3.1, 0.86, 0.935, 0.86, -0.1, sideTile, Math.PI / 2);

    shuttles.push(van);
    parent.add(van);
  };

  // =========================================================================
  // ZONE 1: OUTER (NORTH/WEST) SEGMENT 3 REVERSED (SIMPANG_DAGO -> DU_CURVE_N2)
  // =========================================================================
  const p0 = BANDUNG_NODES.SIMPANG_DAGO;
  const p1 = BANDUNG_NODES.DU_CURVE_N2;
  const seg = computeOuterSegmentFrame(p0.x, p0.z, p1.x, p1.z);

  const zone1 = new THREE.Group();
  zone1.name = 'SimpangDagoWartegToRindu99';
  zone1.position.set(seg.originX, SW_Y, seg.originZ);
  zone1.rotation.y = seg.rotY;
  group.add(zone1);

  // Continuous weathered forecourt concrete apron flush with sidewalk (y = 0)
  addBox(zone1, 14.0, 0.24, 31.8, 7.0, -0.12, 24.7, apronConcreteMat);

  // Subtle weathered concrete sidewalk-back curb segments (broken at shuttle driveways)
  addBox(zone1, 0.22, 0.14, 6.2, 0.12, 0.07, 12.1, weatheredGreyMat);
  addBox(zone1, 0.22, 0.14, 11.8, 0.12, 0.07, 34.4, weatheredGreyMat);

  // Bandung roadside steel utility poles & overhead bundled cables (strictly clear of road curb at lx=-2.2)
  const poleZs = [9.45, 22.15, 31.45, 40.25];
  for (const pz of poleZs) {
    addCyl(zone1, 0.065, 0.09, 7.4, 8, -0.78, 3.7, pz, darkSteelMat, true);
    addBox(zone1, 0.08, 0.08, 0.62, -0.78, 6.65, pz, galvSteelMat);
  }
  for (const [cy, xOff] of [
    [5.55, -0.78],
    [5.85, -0.72],
    [6.15, -0.84],
    [6.45, -0.76],
  ]) {
    addBeam(
      zone1,
      new THREE.Vector3(xOff, cy, 9.45),
      new THREE.Vector3(xOff, cy - 0.12, 40.25),
      0.03,
      darkSteelMat
    );
  }

  // =========================================================================
  // LOT 1: WARTEG SIMPANG DAGO (lz = 9.0 .. 15.4, Photos 1 & 2)
  // =========================================================================
  const wartegGroup = new THREE.Group();
  wartegGroup.name = 'WartegSimpangDago';

  // 2-story weathered white structural backing mass (lx = 1.4 .. 9.0)
  addBox(wartegGroup, 7.6, 6.4, 6.4, 5.2, 3.2, 12.2, weatheredWhiteMat, true);
  // Rear upper concrete parapet wall rising slightly above roof
  addBox(wartegGroup, 0.4, 0.85, 6.4, 2.2, 6.65, 12.2, weatheredGreyMat);

  // Ground-floor recessed open Warteg counter & tiled food display (y = 0 .. 2.75)
  addBox(wartegGroup, 0.9, 2.75, 6.2, 2.15, 1.375, 12.2, darkSteelMat); // dark interior depth
  addBox(wartegGroup, 0.82, 0.96, 5.2, 1.55, 0.48, 12.1, weatheredWhiteMat, true); // white tiled serving counter
  addBox(wartegGroup, 0.56, 0.62, 2.8, 1.48, 1.28, 11.9, darkGlassMat); // glass food showcase (etalase)
  addBox(wartegGroup, 0.44, 0.08, 2.6, 1.48, 1.22, 11.9, warmGlowMat); // warm display light
  addBox(wartegGroup, 0.2, 0.06, 5.0, 1.35, 2.58, 12.2, warmGlowMat); // ceiling fluorescent tube

  // Projecting galvanized metal canopy over ground-floor counter (lx = 0.35 .. 1.65, y = 2.74)
  const wartegCanopy = addBox(wartegGroup, 1.45, 0.12, 6.42, 0.98, 2.74, 12.2, galvSteelMat, true);
  wartegCanopy.rotation.z = 0.08;
  for (const pz of [9.2, 11.3, 13.4, 15.2]) {
    addBox(wartegGroup, 0.08, 2.72, 0.08, 0.48, 1.36, pz, galvSteelMat);
  }

  // Iconic bright vertical corrugated green zinc upper facade (y = 2.82 .. 5.45)
  addBox(wartegGroup, 0.24, 1.32, 6.42, 0.78, 3.48, 12.2, corrugatedGreenMat, true);
  // Dark-green framed upper gallery windows (y = 4.14 .. 5.18)
  addBox(wartegGroup, 0.22, 1.06, 6.28, 1.05, 4.66, 12.2, darkGlassMat);
  for (let wz = 9.25; wz <= 15.15; wz += 0.98) {
    addBox(wartegGroup, 0.26, 1.1, 0.1, 0.96, 4.66, wz, leafDarkMat);
  }
  addBox(wartegGroup, 0.26, 0.12, 6.42, 0.92, 4.14, 12.2, leafDarkMat);
  // Sloped corrugated green upper roof eave
  const wartegUpperEave = addBox(wartegGroup, 1.28, 0.18, 6.5, 0.94, 5.34, 12.2, corrugatedGreenMat, true);
  wartegUpperEave.rotation.z = 0.14;

  // Bold yellow-outlined green WARTEG SIMPANG DAGO signboard centered on green zinc fascia
  addBox(wartegGroup, 0.12, 0.98, 2.84, 0.64, 3.54, 11.85, yellowAccentMat, true);
  addSignPlane(wartegGroup, 2.76, 0.9, 0.565, 3.54, 11.85, wartegSignTile, -Math.PI / 2);

  // Prominent galvanized angled metal kitchen exhaust hood duct jutting out on right side (Photos 1 & 2)
  addBox(wartegGroup, 0.52, 0.44, 0.56, 1.12, 3.04, 13.95, galvSteelMat, true);
  const exhaustRiser = addBox(wartegGroup, 0.48, 1.12, 0.52, 0.76, 3.54, 13.95, galvSteelMat, true);
  exhaustRiser.rotation.z = 0.36;
  const exhaustElbow = addBox(wartegGroup, 0.62, 0.42, 0.56, 0.42, 3.92, 13.95, galvSteelMat, true);
  exhaustElbow.rotation.z = -0.18;
  addBox(wartegGroup, 0.08, 0.32, 0.46, 0.1, 3.86, 13.95, darkSteelMat); // dark exhaust vent opening

  zone1.add(wartegGroup);

  // =========================================================================
  // LOT 2: BHISA SHUTTLE + PUSAT OLEH-OLEH BOLU SUSU LEMBANG (lz = 15.4 .. 22.0)
  // =========================================================================
  const bhisaBoluGroup = new THREE.Group();
  bhisaBoluGroup.name = 'BhisaShuttleAndBoluSusuLembang';

  // Leafy roadside tropical shade tree at lx = -0.5, lz = 15.6 (Photo 2!)
  addTropicalTree(bhisaBoluGroup, -0.5, 15.6, 6.8, 2.25, -0.35, true);

  // Bhisa Shuttle 2-story recessed garage/office bay (lz = 15.4 .. 19.2, lx = 6.2 .. 12.6)
  addBox(bhisaBoluGroup, 6.4, 3.2, 3.8, 9.4, 5.0, 17.3, weatheredWhiteMat, true);
  addBox(bhisaBoluGroup, 5.2, 3.4, 3.8, 10.0, 1.7, 17.3, weatheredGreyMat, true);
  // Dark recessed shuttle garage bay opening & warm interior light
  addBox(bhisaBoluGroup, 0.4, 2.95, 3.2, 7.25, 1.475, 17.3, darkSteelMat);
  addBox(bhisaBoluGroup, 0.25, 0.08, 2.8, 6.95, 2.88, 17.3, warmGlowMat);
  // Red & white side piers framing the garage bay
  addBox(bhisaBoluGroup, 0.52, 3.4, 0.42, 6.46, 1.7, 15.62, bhisaRedMat, true);
  addBox(bhisaBoluGroup, 0.52, 3.4, 0.42, 6.46, 1.7, 18.98, weatheredWhiteMat);
  // Red/orange/white BHISA fascia signboard
  addBox(bhisaBoluGroup, 0.22, 1.04, 3.76, 6.32, 3.38, 17.3, bhisaOrangeMat, true);
  addSignPlane(bhisaBoluGroup, 3.68, 0.96, 6.19, 3.38, 17.3, bhisaFasciaTile, -Math.PI / 2);

  // 2 Custom static silver-grey Toyota HiAce BHISA shuttle vans parked nose-out (strictly lx >= 0.4!)
  addShuttleHiAceVan(bhisaBoluGroup, 3.45, 16.45, -Math.PI / 2 + 0.12, 'BHISA');
  addShuttleHiAceVan(bhisaBoluGroup, 3.62, 18.72, -Math.PI / 2 - 0.08, 'BHISA');

  // Pusat Oleh-Oleh Bandung / Bolu Susu Lembang Asli (lz = 19.2 .. 22.0, lx = 4.2 .. 10.8)
  addBox(bhisaBoluGroup, 6.6, 5.4, 2.8, 7.5, 2.7, 20.6, weatheredWhiteMat, true);
  // Glass storefront & warm lit bakery interior
  addBox(bhisaBoluGroup, 0.14, 2.65, 2.45, 4.35, 1.325, 20.6, darkGlassMat);
  addBox(bhisaBoluGroup, 0.22, 0.08, 2.2, 4.75, 2.55, 20.6, warmGlowMat);
  addBox(bhisaBoluGroup, 0.52, 0.92, 2.2, 4.95, 0.46, 20.6, weatheredWhiteMat);
  // Sky-blue & white PROMO 100rb 3 BOX fascia
  addBox(bhisaBoluGroup, 0.24, 1.18, 2.82, 4.28, 3.22, 20.6, skyBlueMat, true);
  addSignPlane(bhisaBoluGroup, 2.74, 1.12, 4.14, 3.22, 20.6, boluFasciaTile, -Math.PI / 2);

  // Bright blue tarpaulin awning projecting forward over Bolu Susu forecourt (Photo 2)
  const blueTarp = addBox(bhisaBoluGroup, 2.8, 0.08, 2.68, 2.88, 2.48, 20.65, skyBlueMat, true);
  blueTarp.rotation.z = 0.14;
  addBox(bhisaBoluGroup, 0.07, 2.34, 0.07, 1.56, 1.17, 19.45, galvSteelMat);
  addBox(bhisaBoluGroup, 0.07, 2.34, 0.07, 1.56, 1.17, 21.85, galvSteelMat);

  // Tall roadside pole signboard: tiramisu BOLU SUSU LEMBANG ASLI (lx = 0.55, lz = 21.1, Photo 2)
  addCyl(bhisaBoluGroup, 0.06, 0.075, 4.45, 8, 0.55, 2.225, 21.1, galvSteelMat, true);
  addBox(bhisaBoluGroup, 0.18, 1.36, 1.24, 0.55, 3.76, 21.1, skyBlueMat, true);
  addSignPlane(bhisaBoluGroup, 1.18, 1.3, 0.45, 3.76, 21.1, boluPoleTile, -Math.PI / 2);
  addSignPlane(bhisaBoluGroup, 1.18, 1.3, 0.65, 3.76, 21.1, boluPoleTile, Math.PI / 2);

  // Yellow BAKMIE MAMAM vinyl banner along right edge (Photo 2)
  addBox(bhisaBoluGroup, 0.06, 1.22, 1.55, 1.48, 1.38, 21.82, yellowAccentMat);
  addSignPlane(bhisaBoluGroup, 1.48, 1.14, 1.44, 1.38, 21.82, bakmieBannerTile, -Math.PI / 2);

  zone1.add(bhisaBoluGroup);

  // =========================================================================
  // LOT 3: PASTEUR TRANS & RM PONDOK KAMU / RUMAH DIJUAL (lz = 22.0 .. 28.4)
  // =========================================================================
  const pasteurGroup = new THREE.Group();
  pasteurGroup.name = 'PasteurTransAndPondokKamu';

  // 2-story white commercial building (lx = 6.4 .. 13.0, lz = 22.0 .. 28.4)
  addBox(pasteurGroup, 6.6, 7.5, 6.4, 9.7, 3.75, 25.2, weatheredWhiteMat, true);
  addBox(pasteurGroup, 6.72, 0.24, 6.52, 9.7, 7.58, 25.2, weatheredGreyMat);

  // Upper recessed horizontal windows beneath billboards (Photo 3)
  addBox(pasteurGroup, 0.16, 0.56, 1.45, 6.38, 3.92, 23.65, darkGlassMat);
  addBox(pasteurGroup, 0.16, 0.56, 1.45, 6.38, 3.92, 26.75, darkGlassMat);

  // Central red-brick RUMAH MAKAN PONDOK KAMU plaque (y = 4.35 .. 7.25, Photo 3)
  addBox(pasteurGroup, 0.2, 2.95, 1.56, 6.36, 5.78, 25.2, brickRedMat, true);
  addSignPlane(pasteurGroup, 1.48, 1.18, 6.245, 6.18, 25.2, pondokKamuTile, -Math.PI / 2);

  // 2 Tall symmetric purple vertical PASTEUR TRANS · NOW OPENING billboards (Photo 3)
  for (const bz of [23.38, 27.02]) {
    addBox(pasteurGroup, 0.18, 2.86, 1.88, 6.3, 5.74, bz, pasteurPurpleMat, true);
    addSignPlane(pasteurGroup, 1.8, 2.78, 6.195, 5.74, bz, pasteurBillboardTile, -Math.PI / 2);
  }

  // Ground-floor corrugated awning + closed beige folding-gate shutter doors (y = 0 .. 3.25)
  const pasteurAwning = addBox(pasteurGroup, 1.4, 0.12, 6.46, 5.82, 3.24, 25.2, galvSteelMat, true);
  pasteurAwning.rotation.z = 0.09;
  addBox(pasteurGroup, 0.16, 3.12, 5.9, 6.42, 1.56, 25.2, beigeShutterMat);
  // Structural vertical pilasters dividing shutter bays
  for (const pz of [22.25, 25.2, 28.15]) {
    addBox(pasteurGroup, 0.34, 3.22, 0.32, 6.35, 1.61, pz, weatheredWhiteMat);
  }

  // Red-and-white bunting pennant strip along left eave (Photo 3)
  for (let i = 0; i < 8; i += 1) {
    const bz = 22.35 + i * 0.28;
    const mat = i % 2 === 0 ? bhisaRedMat : weatheredWhiteMat;
    addBox(pasteurGroup, 0.05, 0.22, 0.2, 5.18, 3.04, bz, mat);
  }

  // Bold yellow vertical RUMAH DIJUAL banner hanging on left shutter bay (Photo 3)
  addBox(pasteurGroup, 0.06, 1.48, 0.94, 6.24, 2.15, 24.35, yellowAccentMat);
  addSignPlane(pasteurGroup, 0.88, 1.42, 6.195, 2.15, 24.35, rumahDijualTile, -Math.PI / 2);

  // Small potted plants along shutter base (Photo 3)
  for (const pz of [25.65, 26.25, 26.85, 27.45]) {
    addCyl(pasteurGroup, 0.14, 0.11, 0.26, 8, 6.08, 0.13, pz, darkSteelMat);
    const bush = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.18, 0)), leafDarkMat);
    bush.position.set(6.08, 0.34, pz);
    pasteurGroup.add(bush);
  }

  // Rustic wooden passenger bench in the forecourt (lx = 2.15, lz = 26.95, Photo 3)
  addBox(pasteurGroup, 0.38, 0.07, 1.75, 2.15, 0.44, 26.95, woodMat, true);
  addBox(pasteurGroup, 0.34, 0.42, 0.08, 2.15, 0.21, 26.25, woodMat);
  addBox(pasteurGroup, 0.34, 0.42, 0.08, 2.15, 0.21, 27.65, woodMat);

  // 2 Custom static silver-grey PASTEUR TRANS purple-stripe HiAce shuttle vans (strictly lx >= 0.4!)
  addShuttleHiAceVan(pasteurGroup, 3.52, 23.18, -Math.PI / 2 + 0.14, 'PASTEUR');
  addShuttleHiAceVan(pasteurGroup, 3.65, 25.48, -Math.PI / 2 + 0.06, 'PASTEUR');

  zone1.add(pasteurGroup);

  // =========================================================================
  // LOT 4: TOKO SUMBER REZEKI & GEROBAK BUBUR LEMU (lz = 28.4 .. 31.6)
  // =========================================================================
  const sumberGroup = new THREE.Group();
  sumberGroup.name = 'TokoSumberRezekiAndBuburLemu';

  // Single-story weathered warung/toko structure (lx = 2.2 .. 8.8, y = 0 .. 4.35)
  addBox(sumberGroup, 6.6, 4.15, 3.2, 5.5, 2.075, 30.0, weatheredGreyMat, true);
  const sumberRoof = addBox(sumberGroup, 7.2, 0.14, 3.3, 5.2, 4.24, 30.0, galvSteelMat, true);
  sumberRoof.rotation.z = 0.1;
  // Open dark shopfront interior + warm bulb + front wooden counter
  addBox(sumberGroup, 0.4, 2.55, 2.8, 2.32, 1.275, 30.0, darkSteelMat);
  addBox(sumberGroup, 0.2, 0.08, 2.2, 2.45, 2.42, 30.0, warmGlowMat);
  addBox(sumberGroup, 0.55, 0.88, 2.4, 2.25, 0.44, 30.0, weatheredWhiteMat);
  // Stacked red/orange beverage crates beside counter (Photo 3)
  addBox(sumberGroup, 0.44, 0.34, 0.36, 1.92, 0.17, 29.85, bhisaRedMat);
  addBox(sumberGroup, 0.44, 0.34, 0.36, 1.92, 0.52, 29.85, bhisaOrangeMat);

  // Blue TOKO SUMBER REZEKI upper signboard (Photos 3 & 4)
  addBox(sumberGroup, 0.14, 0.84, 1.56, 2.08, 3.48, 29.22, skyBlueMat, true);
  addSignPlane(sumberGroup, 1.5, 0.78, 1.995, 3.48, 29.22, sumberRezekiTile, -Math.PI / 2);

  // Glowing electric-blue L.A ICE lightbox (Photos 3 & 4)
  addBox(sumberGroup, 0.28, 0.94, 1.48, 1.98, 3.28, 30.76, darkSteelMat, true);
  addSignPlane(sumberGroup, 1.42, 0.86, 1.825, 3.28, 30.76, laIceTile, -Math.PI / 2);

  // Red DRP banner under the awning (Photos 3 & 4)
  addBox(sumberGroup, 0.08, 0.68, 2.25, 2.04, 2.28, 30.2, bhisaRedMat);
  addSignPlane(sumberGroup, 2.18, 0.62, 1.985, 2.28, 30.2, drpBannerTile, -Math.PI / 2);

  // Classic wooden BUBUR LEMU pushcart (gerobak) with rainbow umbrella (lx = 1.05, lz = 28.95, Photo 3)
  const cart = new THREE.Group();
  cart.position.set(1.05, 0, 28.95);
  cart.rotation.y = 0.08;
  // Wooden cart lower box + painted BUBUR LEMU front panel
  addBox(cart, 0.78, 0.72, 1.24, 0, 0.66, 0, woodMat, true);
  addSignPlane(cart, 1.12, 0.58, -0.4, 0.68, 0, buburLemuTile, -Math.PI / 2);
  // Glass topping display box + stainless porridge pot
  addBox(cart, 0.58, 0.52, 0.68, 0.02, 1.28, 0.2, darkGlassMat);
  addCyl(cart, 0.18, 0.16, 0.34, 10, -0.02, 1.19, -0.34, galvSteelMat);
  // 2 spoked cart wheels + front support legs
  for (const wz of [-0.42, 0.42]) {
    const wheel = addCyl(cart, 0.28, 0.28, 0.06, 12, 0.12, 0.28, wz, darkSteelMat);
    wheel.rotation.x = Math.PI / 2;
  }
  addBox(cart, 0.06, 0.32, 0.06, -0.32, 0.16, -0.48, woodMat);
  addBox(cart, 0.06, 0.32, 0.06, -0.32, 0.16, 0.48, woodMat);
  // Colorful rainbow umbrella mounted above the Bubur Lemu cart (4 angled wedges: red, yellow, blue, green)
  addCyl(cart, 0.025, 0.03, 2.35, 8, 0.04, 1.25, 0, galvSteelMat);
  const umbrellaColors = [bhisaRedMat, yellowAccentMat, skyBlueMat, leafMidMat];
  umbrellaColors.forEach((uMat, idx) => {
    const angle = (idx * Math.PI) / 2;
    const panel = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.95, 0.38, 4, 1, false, angle, Math.PI / 2)), uMat);
    panel.position.set(0.04, 2.38, 0);
    cart.add(panel);
  });
  sumberGroup.add(cart);

  // 2 Potted green shrubs along right edge (Photo 4)
  for (const [px, pz, r] of [
    [0.72, 30.78, 0.38],
    [0.88, 31.32, 0.34],
  ]) {
    addCyl(sumberGroup, 0.22, 0.16, 0.38, 8, px, 0.19, pz, weatheredGreyMat);
    const shrub = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(r, 1)), leafMidMat);
    shrub.position.set(px, 0.62, pz);
    shrub.scale.set(1.05, 1.15, 1.05);
    sumberGroup.add(shrub);
  }

  zone1.add(sumberGroup);

  // =========================================================================
  // LOT 5: KING PHOTO COPY (lz = 31.6 .. 35.4, Photo 4)
  // =========================================================================
  const kingGroup = new THREE.Group();
  kingGroup.name = 'KingPhotoCopy';

  // 2-story shophouse shell (lx = 2.2 .. 9.0, y = 0 .. 5.65)
  addBox(kingGroup, 6.8, 2.85, 3.8, 5.6, 4.225, 33.5, weatheredWhiteMat, true);
  addBox(kingGroup, 5.6, 2.85, 3.8, 6.2, 1.425, 33.5, weatheredGreyMat, true);
  // Open copy shop ground floor with warm fluorescent lighting & glass display counter
  addBox(kingGroup, 0.3, 2.75, 3.1, 3.45, 1.375, 33.5, darkSteelMat);
  addBox(kingGroup, 0.24, 0.08, 2.8, 3.1, 2.66, 33.5, warmGlowMat);
  addBox(kingGroup, 0.65, 0.92, 1.95, 2.95, 0.46, 33.85, weatheredWhiteMat);
  addBox(kingGroup, 0.56, 0.46, 1.85, 2.95, 1.12, 33.85, darkGlassMat);
  // Iconic red KING left corner pillar (Photo 4)
  addBox(kingGroup, 0.48, 2.85, 0.62, 2.34, 1.425, 31.92, bhisaRedMat, true);
  addBox(kingGroup, 0.36, 2.85, 0.34, 2.34, 1.425, 35.22, weatheredWhiteMat);

  // Red KING upper banner (y = 4.28, Photo 4)
  addBox(kingGroup, 0.16, 0.98, 3.48, 2.12, 4.28, 33.5, bhisaRedMat, true);
  addSignPlane(kingGroup, 3.4, 0.92, 2.025, 4.28, 33.5, kingRedBannerTile, -Math.PI / 2);

  // Light-blue KING PHOTO COPY fascia (y = 3.22, Photo 4)
  addBox(kingGroup, 0.22, 0.98, 3.68, 2.08, 3.22, 33.5, skyBlueMat, true);
  addSignPlane(kingGroup, 3.6, 0.92, 1.955, 3.22, 33.5, kingPhotoCopyTile, -Math.PI / 2);

  // 2 Orange/white traffic cones on concrete bases near sidewalk edge (Photo 4)
  for (const cz of [34.45, 36.82]) {
    addCyl(kingGroup, 0.16, 0.18, 0.22, 8, 0.36, 0.11, cz, weatheredGreyMat);
    const cone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.14, 0.52, 8)), bhisaOrangeMat);
    cone.position.set(0.36, 0.48, cz);
    kingGroup.add(cone);
    addCyl(kingGroup, 0.08, 0.1, 0.1, 8, 0.36, 0.52, cz, weatheredWhiteMat);
  }

  zone1.add(kingGroup);

  // 2 Parked motorcycle slots directly parented to zone1 in front of King Photo Copy (Photo 4)
  addBikeSlot(zone1, 1.38, 32.52, -Math.PI / 2 + 0.32, 'MATIC', 0xd4d7dc, 0.08);
  addBikeSlot(zone1, 1.44, 33.38, -Math.PI / 2 + 0.18, 'MATIC', 0x20252d, 0.07);

  // =========================================================================
  // LOT 6: PUSAT GADAI INDONESIA (lz = 35.4 .. 37.8, Photo 4)
  // =========================================================================
  const gadaiGroup = new THREE.Group();
  gadaiGroup.name = 'PusatGadaiIndonesia';

  // Narrow 2-story shophouse (lx = 2.2 .. 9.0, y = 0 .. 5.9)
  addBox(gadaiGroup, 6.8, 3.05, 2.4, 5.6, 4.375, 36.6, weatheredWhiteMat, true);
  addBox(gadaiGroup, 5.4, 2.85, 2.4, 6.3, 1.425, 36.6, weatheredWhiteMat, true);
  // Blue-framed open entrance + blue interior reception counter + warm ceiling light
  addBox(gadaiGroup, 0.26, 2.75, 0.24, 2.34, 1.375, 35.54, skyBlueMat);
  addBox(gadaiGroup, 0.26, 2.75, 0.24, 2.34, 1.375, 37.66, skyBlueMat);
  addBox(gadaiGroup, 0.3, 2.72, 1.95, 3.55, 1.36, 36.6, darkSteelMat);
  addBox(gadaiGroup, 0.58, 1.02, 1.65, 3.05, 0.51, 36.6, skyBlueMat);
  addBox(gadaiGroup, 0.22, 0.08, 1.6, 2.95, 2.66, 36.6, warmGlowMat);

  // Tall vertical sky-blue PUSAT GADAI INDONESIA signboard (Photo 4)
  addBox(gadaiGroup, 0.22, 2.82, 2.28, 2.08, 4.38, 36.6, skyBlueMat, true);
  addSignPlane(gadaiGroup, 2.2, 2.74, 1.955, 4.38, 36.6, pusatGadaiTile, -Math.PI / 2);
  // Tall slim roof billboard support frame above Pusat Gadai (Photo 4)
  addBox(gadaiGroup, 0.08, 1.85, 0.08, 2.45, 6.65, 36.6, galvSteelMat);
  addBox(gadaiGroup, 0.06, 0.06, 0.85, 2.45, 7.35, 36.6, galvSteelMat);

  zone1.add(gadaiGroup);

  // 1 Parked motorcycle slot directly parented to zone1 in front of Pusat Gadai Indonesia (Photo 4)
  addBikeSlot(zone1, 1.38, 36.75, -Math.PI / 2 - 0.14, 'MATIC', 0x1a1e24, 0.09);

  // =========================================================================
  // LOT 7: RINDU 99 PRINTING (lz = 37.8 .. 40.4, Photos 4 & 5)
  // =========================================================================
  const rinduGroup = new THREE.Group();
  rinduGroup.name = 'Rindu99Printing';

  // 2-story shophouse volume (lx = 2.2 .. 9.0, y = 0 .. 5.15)
  addBox(rinduGroup, 6.8, 5.05, 2.8, 5.6, 2.525, 39.2, weatheredGreyMat, true);
  // Sloped corrugated roof eave
  const rinduRoof = addBox(rinduGroup, 7.1, 0.16, 2.68, 5.45, 5.12, 39.1, darkSteelMat, true);
  rinduRoof.rotation.z = 0.08;
  // Dark recessed upper horizontal gallery windows (Photo 5)
  addBox(rinduGroup, 0.18, 1.02, 2.38, 2.18, 4.18, 39.1, darkGlassMat);
  for (const wz of [38.3, 39.1, 39.9]) {
    addBox(rinduGroup, 0.22, 1.06, 0.08, 2.15, 4.18, wz, darkSteelMat);
  }

  // Bright royal-blue folding steel shutter gate (y = 0 .. 2.74, Photos 4 & 5)
  addBox(rinduGroup, 0.16, 2.74, 2.44, 2.18, 1.37, 39.1, blueShutterMat, true);
  // Narrow white framing piers
  addBox(rinduGroup, 0.24, 2.82, 0.14, 2.2, 1.41, 37.88, weatheredWhiteMat);
  addBox(rinduGroup, 0.24, 2.82, 0.14, 2.2, 1.41, 40.32, weatheredWhiteMat);

  // Weathered rindu 99 PRINTING banner above the blue shutter gate (Photos 4 & 5)
  addBox(rinduGroup, 0.18, 0.84, 2.58, 2.08, 3.16, 39.1, weatheredGreyMat, true);
  addSignPlane(rinduGroup, 2.52, 0.78, 1.975, 3.16, 39.1, rindu99Tile, -Math.PI / 2);

  // Glossy black tied trash sack at right corner (lx = 1.82, lz = 40.12, Photos 4 & 5)
  const trashBag = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.28, 1)), darkSteelMat);
  trashBag.position.set(1.82, 0.28, 40.12);
  trashBag.scale.set(0.95, 1.22, 0.92);
  rinduGroup.add(trashBag);
  addCyl(rinduGroup, 0.09, 0.04, 0.14, 6, 1.82, 0.62, 40.12, darkSteelMat);

  zone1.add(rinduGroup);

  // =========================================================================
  // FINALIZE ATLAS, CULL ZONES & IDEMPOTENT DISPOSE
  // =========================================================================
  signAtlas.finalize();
  const signAtlasOverflow = signAtlas.hasOverflowed();

  fitSimpangDagoFrontage(zone1, 'SIMPANG_DAGO', 'DU_CURVE_N2', carSlots, bikeSlots, geometries, shuttles);
  const cullZones: NorthToBetuahCullZone[] = [
    { group: zone1, minZ: 139, maxZ: 188, name: 'SimpangDagoWartegToRindu99' },
  ];

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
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
    signAtlasOverflow,
  };
}
