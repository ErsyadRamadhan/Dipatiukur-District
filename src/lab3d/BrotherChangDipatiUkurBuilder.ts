import * as THREE from 'three';
import type {
  NorthToBetuahBikeSlot,
  NorthToBetuahCarSlot,
  NorthToBetuahCullZone,
} from './DipatiUkurNorthToBetuahBuilder';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';

export interface BrotherChangHandle {
  group: THREE.Group;
  carSlots: NorthToBetuahCarSlot[];
  bikeSlots: NorthToBetuahBikeSlot[];
  cullZones: NorthToBetuahCullZone[];
  signAtlasOverflow: boolean;
  dispose: () => void;
}

// Continuous East property origin immediately South of Yamaha's "NO PORK LARD" booth (localZ = -39.8 .. -69.2)
// Directly across Jl. Dipati Ukur from ITHB Neoclassical Main Building (localZ = -49.2 .. -68.0).
// The NO PORK LARD booth itself lives in YamahaSentraAnugrahBuilder (localZ -37.2 .. -39.8); it is NOT duplicated here.
const DU_SOUTH_ROT_Y = -0.07815;
const EAST_ORIGIN_X = -32.926;
const EAST_ORIGIN_Z = -281.329;

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function makeTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic pseudo-random in [0,1) so textures are stable between builds. */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * 1:1 Photo-faithful Jl. Dipati Ukur No. 73 ("BROTHER CHANG") & flanking red-tiled garden house
 * directly across Jl. Dipati Ukur from ITHB (localZ = -39.8 .. -69.2 -> world z ~ -321.0 .. -350.3):
 *  1. Driveway, IN-73 gate, iron gate & BRIKFAST covered side patio (-39.8 .. -47.4)
 *  2. Heritage restaurant: 2-tier weathered clay hipped roof, white verandah, bay window, open-frame sign (-44.4 .. -59.2)
 *  3. Red-terracotta neighbor house & shrub belt (-59.2 .. -69.2)
 * All procedural signage lives in ONE 2048x2048 sign atlas.
 */
export function buildBrotherChangRow(options: { groundY: number }): BrotherChangHandle {
  const SW_Y = options.groundY;
  const group = new THREE.Group();
  group.name = 'DipatiUkurBrotherChangRow';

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

  /** Thin square beam from `a` to `b` (hip ridge caps). */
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

  const signAtlas = createSignAtlas(2048, 2048);

  const addSignPlane = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    matOrTile: THREE.Material | SignAtlasTile,
    rotY = -Math.PI / 2
  ): THREE.Mesh => {
    const mesh =
      'u0' in matOrTile
        ? signAtlas.createSignMesh(w, h, matOrTile, trackGeo)
        : new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, h)), matOrTile);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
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
      tex = trackTex(makeTex(res.canvas, opts?.repeatX ?? 1, opts?.repeatY ?? 1, rep));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: opts?.roughness ?? 0.68,
        metalness: opts?.metalness ?? 0.06,
      })
    );
  };

  // =========================================================================
  // SHARED MATERIALS (<= 22 unique incl. atlas, sign, car fallback)
  // =========================================================================
  // Weathered grey-brown clay tile: staggered rows, per-tile tone variation, moss streaks (512x512)
  const roofTaupeMat = makePatternMat(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#5d554d';
      ctx.fillRect(0, 0, w, h);
      const rows = 16;
      const rowH = h / rows;
      const tileW = 32;
      for (let r = 0; r < rows; r += 1) {
        const off = r % 2 === 0 ? 0 : tileW / 2;
        for (let c = -1; c <= w / tileW; c += 1) {
          const x = c * tileW + off;
          const n = hash2(c + 3, r + 7);
          const base = 92 + Math.floor(n * 30);
          const moss = hash2(c * 1.7, r * 2.3) > 0.86;
          ctx.fillStyle = moss
            ? `rgb(${base - 24}, ${base - 6}, ${base - 30})`
            : `rgb(${base + 8}, ${base - 4}, ${base - 14})`;
          ctx.fillRect(x + 1, r * rowH, tileW - 2, rowH - 1);
          ctx.fillStyle = 'rgba(255,255,255,0.07)';
          ctx.fillRect(x + 1, r * rowH, tileW - 2, 3);
          ctx.fillStyle = 'rgba(0,0,0,0.30)';
          ctx.fillRect(x + 1, r * rowH + rowH - 4, tileW - 2, 3);
        }
        ctx.fillStyle = 'rgba(15,12,10,0.45)';
        ctx.fillRect(0, r * rowH + rowH - 1, w, 2);
      }
    },
    { repeatX: 3, repeatY: 2, roughness: 0.92 }
  );

  const roofRedMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#8b4e38';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 20) {
        ctx.fillStyle = y % 40 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.08)';
        ctx.fillRect(0, y, w, 5);
      }
    },
    { repeatX: 3, repeatY: 3, roughness: 0.88 }
  );

  const yardPavingMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#a3998e';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(48,44,40,0.16)';
      ctx.lineWidth = 2;
      for (let y = 0; y < h; y += 32) {
        ctx.strokeRect(0, y, w, 32);
      }
    },
    { repeatX: 5, repeatY: 6, roughness: 0.92 }
  );

  // Red / grey striped Bandung sidewalk tiles (stripes run along the street)
  const sidewalkStripeMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      const bands = ['#a14a3e', '#8f9094', '#a14a3e', '#8f9094'];
      bands.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect((i * w) / 4, 0, w / 4, h);
      });
      ctx.strokeStyle = 'rgba(30,30,30,0.35)';
      ctx.lineWidth = 2;
      for (let y = 0; y < h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    },
    { repeatX: 2, repeatY: 20, roughness: 0.9 }
  );

  const naturalStoneMat = makePatternMat(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#585652';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 42; i += 1) {
        const x = (i * 37) % w;
        const y = (i * 53) % h;
        ctx.fillStyle = i % 2 === 0 ? '#73706a' : '#3f3d39';
        ctx.fillRect(x, y, 18, 12);
      }
    },
    { repeatX: 2, repeatY: 2, roughness: 0.94 }
  );

  const creamWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.82 }));
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1b2025, roughness: 0.5, metalness: 0.44 }));
  const galvSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xaab1ba, roughness: 0.42, metalness: 0.46 }));
  const concreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9ba0a6, roughness: 0.86 }));
  const cableBlackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.72 }));
  const woodBrownMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x452a1b, roughness: 0.74 }));
  const orangeConeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5 }));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x523f31, roughness: 0.94 }));
  const hedgeGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2a5422, roughness: 0.86 }));
  const bushRedTipMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x993b2e, roughness: 0.84 }));
  const leafDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x265424, roughness: 0.8 }));
  const leafMidMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b7631, roughness: 0.76 }));
  const glassShopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c2733,
      roughness: 0.16,
      metalness: 0.3,
      transparent: true,
      opacity: 0.55,
    })
  );
  // Warm lit dining interior glimpsed through the glass
  const warmInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf2c98a,
      emissive: 0xc77f2a,
      emissiveIntensity: 0.55,
      roughness: 0.9,
    })
  );
  // One shared grey fallback for all parked-car placeholders
  const carFallbackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7b8088, roughness: 0.4, metalness: 0.3 }));

  // Open-frame cut-out "BROTHER / CHANG" lettering: transparent background, NO backing panel
  const brotherChangSignMat = (() => {
    const W = 1024;
    const H = 360;
    const res = makeCanvas(W, H);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.clearRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const letters = (text: string, y: number, size: number, spacing: number) => {
        ctx.font = `700 ${size}px Georgia, "Times New Roman", serif`;
        const widths = [...text].map((ch) => ctx.measureText(ch).width);
        const total = widths.reduce((a, b) => a + b, 0) + spacing * (text.length - 1);
        let x = W / 2 - total / 2;
        [...text].forEach((ch, i) => {
          const cx = x + widths[i] / 2;
          // soft shadow edge, dark outline, then silver-white fill
          ctx.lineJoin = 'round';
          ctx.lineWidth = size * 0.1;
          ctx.strokeStyle = '#3a4048';
          ctx.strokeText(ch, cx, y);
          const g = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.6, '#e6e9ee');
          g.addColorStop(1, '#b4bac4');
          ctx.fillStyle = g;
          ctx.fillText(ch, cx, y);
          x += widths[i] + spacing;
        });
      };
      letters('BROTHER', 82, 108, 46);
      letters('CHANG', 242, 230, 30);
      tex = trackTex(makeTex(canvas));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        alphaTest: 0.45,
        roughness: 0.4,
        metalness: 0.3,
        side: THREE.DoubleSide,
      })
    );
  })();

  // =========================================================================
  // MAIN ZONE CONTAINER ALIGNED WITH YAMAHA AT EAST_ORIGIN
  // =========================================================================
  const zone = new THREE.Group();
  zone.name = 'BrotherChangDipatiUkurRow';
  zone.position.set(EAST_ORIGIN_X, SW_Y, EAST_ORIGIN_Z);
  zone.rotation.y = DU_SOUTH_ROT_Y;
  group.add(zone);

  const carSlots: NorthToBetuahCarSlot[] = [];
  const bikeSlots: NorthToBetuahBikeSlot[] = [];

  const addCarSlot = (
    x: number,
    z: number,
    rotY: number,
    variant: OpenSourceCarVariant,
    bodyHex: number,
    targetLength: number
  ) => {
    const carRoot = new THREE.Group();
    carRoot.position.set(x, 0.03, z);
    carRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    addBox(fallbackGroup, 1.7, 1.28, targetLength * 0.9, 0, 0.7, 0, carFallbackMat);
    carRoot.add(fallbackGroup);
    zone.add(carRoot);
    carSlots.push({ carRoot, fallbackGroup, variant, bodyHex, targetLength });
  };

  // =========================================================================
  // ATLAS SIGNAGE
  // =========================================================================
  // BRIKFAST x BRI billboard: 40% royal-blue promo panel + 60% overhead food spread (aspect ~2.7)
  const brikfastTile = signAtlas.addTile(576, 214, (ctx, w, h) => {
    const bw = w * 0.4;
    ctx.fillStyle = '#1d4fb3';
    ctx.fillRect(0, 0, bw, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, bw, h);
    // top badges
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(10, 8, 86, 22);
    ctx.fillStyle = '#1d4fb3';
    ctx.font = '800 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Danantara', 53, 19);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(104, 8, 44, 22);
    ctx.fillStyle = '#0b4aa8';
    ctx.font = '900 14px Arial, sans-serif';
    ctx.fillText('BRI', 126, 19);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 12px Arial, sans-serif';
    ctx.fillText('BROTHER CHANG X BRI', 10, 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px Arial, sans-serif';
    ctx.fillText('BRIK', 10, 80);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('FAST', 10 + ctx.measureText('BRIK').width, 80);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 14px Arial, sans-serif';
    ctx.fillText('FUN REWARD', 10, 108);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px Arial, sans-serif';
    ctx.fillText('Diskon 20%*', 10, 138);
    ctx.font = '700 11px Arial, sans-serif';
    ctx.fillText('untuk menu breakfast', 10, 158);
    ctx.fillStyle = '#dbeafe';
    ctx.font = '600 10px Arial, sans-serif';
    ctx.fillText('Min. pembelian Rp150.000', 10, 184);
    ctx.fillText('Bayar dengan BRImo', 10, 198);

    // right 60%: warm table with food on vintage floral plates
    ctx.fillStyle = '#5a3a24';
    ctx.fillRect(bw, 0, w - bw, h);
    ctx.fillStyle = 'rgba(255,220,170,0.08)';
    for (let y = 0; y < h; y += 14) ctx.fillRect(bw, y, w - bw, 2);
    const plate = (px: number, py: number, r: number, food: string, accent: string) => {
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = '#f6efe2';
      ctx.fill();
      ctx.strokeStyle = '#2f7d5c';
      ctx.lineWidth = 3;
      ctx.stroke();
      for (let k = 0; k < 8; k += 1) {
        const a = (k / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(px + Math.cos(a) * r * 0.82, py + Math.sin(a) * r * 0.82, r * 0.07, 0, Math.PI * 2);
        ctx.fillStyle = '#d9486b';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(px, py, r * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = food;
      ctx.fill();
      ctx.fillStyle = accent;
      for (let k = 0; k < 4; k += 1) {
        ctx.beginPath();
        ctx.arc(px + (k - 1.5) * r * 0.22, py + ((k % 2) - 0.5) * r * 0.3, r * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    plate(bw + 66, 56, 40, '#e8d6a8', '#f4efe4'); // dimsum
    plate(bw + 160, 48, 36, '#c8782a', '#e9a64b'); // lumpia
    plate(bw + 246, 64, 40, '#f1e7c8', '#b5361f'); // nasi campur
    plate(bw + 110, 148, 46, '#d8a24a', '#7b4a1b'); // bakmi
    plate(bw + 214, 150, 40, '#ece3cf', '#4a8f3a'); // dimsum greens
    ctx.fillStyle = '#7a1f12'; // dipping sauces
    ctx.beginPath();
    ctx.arc(bw + 296, 112, 11, 0, Math.PI * 2);
    ctx.arc(bw + 30, 112, 9, 0, Math.PI * 2);
    ctx.fill();
  });

  const gateInTile = signAtlas.addTile(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 44px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('IN', w / 2, 52);
    ctx.font = '700 15px Arial, sans-serif';
    ctx.fillText('DIPATI UKUR', w / 2, 82);
    ctx.font = '900 28px Arial, sans-serif';
    ctx.fillText('73', w / 2, 112);
  });

  const aFrameMenuTile = signAtlas.addTile(160, 224, (ctx, w, h) => {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(10, 12, w - 20, 56);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BRIKFAST', w / 2, 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px Arial, sans-serif';
    ctx.fillText('BROTHER CHANG', w / 2, 102);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 15px Arial, sans-serif';
    ctx.fillText('NO PORK NO LARD', w / 2, 134);
    ctx.fillText('OPEN DAILY', w / 2, 166);
    ctx.fillText('07.00 - 22.00', w / 2, 194);
  });

  // Rectangular "Dilarang Parkir (P)" pole sign
  const noParkingTile = signAtlas.addTile(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    const cx = w / 2;
    const cy = h / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 11;
    ctx.strokeStyle = '#dc2626';
    ctx.stroke();
    ctx.fillStyle = '#1d4ed8';
    ctx.font = '900 64px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', cx, cy + 3);
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx - 38, cy + 38);
    ctx.lineTo(cx + 38, cy - 38);
    ctx.stroke();
  });

  const trunkWarnTile = signAtlas.addTile(128, 96, (ctx, w, h) => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#111827';
    ctx.font = '900 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DILARANG', w / 2, 22);
    ctx.fillText('MEMBUANG', w / 2, 42);
    ctx.fillText('SAMPAH', w / 2, 62);
    ctx.fillText('DISINI', w / 2, 82);
  });

  // Bay window glass graphic + warm-lit interior hint
  const bayGlassTile = signAtlas.addTile(320, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,214,150,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(80,40,18,0.55)';
    for (let i = 0; i < 4; i += 1) ctx.fillRect(18 + i * 78, 70, 44, 52); // dining chairs/tables
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 22px Georgia, serif';
    ctx.fillText('BROTHER', w / 2, 30);
    ctx.font = '700 34px Georgia, serif';
    ctx.fillText('CHANG', w / 2, 62);
  });

  // Black iron gate lower panel with yellow-gold ornaments
  const goldGateTile = signAtlas.addTile(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#15181c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d4a017';
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i += 1) {
      const cx = 44 + i * 84;
      ctx.beginPath();
      ctx.arc(cx, h / 2, 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, h / 2, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 30, h / 2);
      ctx.lineTo(cx + 30, h / 2);
      ctx.moveTo(cx, h / 2 - 30);
      ctx.lineTo(cx, h / 2 + 30);
      ctx.stroke();
    }
  });

  // Red/white "Do Not Enter" sign on exit driveway stone gate pillar (Photo 2 & 5)
  const doNotEnterTile = signAtlas.addTile(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c81e1e';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(w / 2 - 30, h / 2 - 9, 60, 18);
  });

  // Helper: draw authentic Fore Coffee leaf-cup icon + clean lowercase "fore" wordmark (Photo 6)
  const drawForeLogo = (
    ctx: CanvasRenderingContext2D,
    iconCx: number,
    cy: number,
    iconSize: number,
    wordX: number,
    wordScale: number
  ) => {
    ctx.save();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(255,255,255,0.45)';
    ctx.shadowBlur = 5;

    // Outer rounded square frame of Fore leaf-cup emblem
    const half = iconSize * 0.44;
    const rad = iconSize * 0.22;
    ctx.lineWidth = Math.max(3, iconSize * 0.068);
    ctx.beginPath();
    ctx.moveTo(iconCx - half + rad, cy - half);
    ctx.lineTo(iconCx + half - rad, cy - half);
    ctx.quadraticCurveTo(iconCx + half, cy - half, iconCx + half, cy - half + rad);
    ctx.lineTo(iconCx + half, cy + half - rad);
    ctx.quadraticCurveTo(iconCx + half, cy + half, iconCx + half - rad, cy + half);
    ctx.lineTo(iconCx - half + rad, cy + half);
    ctx.quadraticCurveTo(iconCx - half, cy + half, iconCx - half, cy + half - rad);
    ctx.lineTo(iconCx - half, cy - half + rad);
    ctx.quadraticCurveTo(iconCx - half, cy - half, iconCx - half + rad, cy - half);
    ctx.stroke();

    // Inner organic coffee-leaf loop + central curved stem
    ctx.beginPath();
    ctx.ellipse(iconCx - iconSize * 0.04, cy + iconSize * 0.04, iconSize * 0.19, iconSize * 0.28, -0.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(iconCx + iconSize * 0.02, cy - half - iconSize * 0.1);
    ctx.bezierCurveTo(
      iconCx - iconSize * 0.06,
      cy - iconSize * 0.1,
      iconCx + iconSize * 0.14,
      cy + iconSize * 0.15,
      iconCx - iconSize * 0.1,
      cy + half + iconSize * 0.08
    );
    ctx.stroke();

    // Rounded modern lowercase "fore" lettering (matching Photo 6 geometry)
    ctx.lineWidth = Math.max(3.5, wordScale * 0.11);
    const h2 = wordScale * 0.42;
    // 'f'
    const fx = wordX;
    ctx.beginPath();
    ctx.moveTo(fx, cy + h2);
    ctx.lineTo(fx, cy - h2 * 0.35);
    ctx.quadraticCurveTo(fx, cy - h2, fx + wordScale * 0.48, cy - h2);
    ctx.moveTo(fx, cy - h2 * 0.05);
    ctx.lineTo(fx + wordScale * 0.38, cy - h2 * 0.05);
    ctx.stroke();
    // 'o'
    const ox = wordX + wordScale * 0.92;
    ctx.beginPath();
    ctx.ellipse(ox, cy + h2 * 0.02, wordScale * 0.34, h2 * 0.92, 0, 0, Math.PI * 2);
    ctx.stroke();
    // 'r'
    const rx = wordX + wordScale * 1.56;
    ctx.beginPath();
    ctx.moveTo(rx, cy + h2);
    ctx.lineTo(rx, cy - h2 * 0.35);
    ctx.quadraticCurveTo(rx, cy - h2, rx + wordScale * 0.46, cy - h2);
    ctx.stroke();
    // 'e'
    const ex = wordX + wordScale * 2.48;
    ctx.beginPath();
    ctx.moveTo(ex - wordScale * 0.32, cy + h2 * 0.02);
    ctx.lineTo(ex + wordScale * 0.34, cy + h2 * 0.02);
    ctx.bezierCurveTo(
      ex + wordScale * 0.38,
      cy - h2 * 1.05,
      ex - wordScale * 0.34,
      cy - h2 * 1.05,
      ex - wordScale * 0.32,
      cy + h2 * 0.05
    );
    ctx.bezierCurveTo(
      ex - wordScale * 0.32,
      cy + h2 * 1.05,
      ex + wordScale * 0.14,
      cy + h2 * 1.05,
      ex + wordScale * 0.32,
      cy + h2 * 0.72
    );
    ctx.stroke();
    ctx.restore();
  };

  // Fore Coffee street monolith sign face (matte olive-grey background + glowing white "fore" emblem & wordmark, Photo 6)
  const foreMonolithTile = signAtlas.addTile(384, 168, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#5a5f58');
    bg.addColorStop(0.55, '#525750');
    bg.addColorStop(1, '#464b45');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Subtle matte concrete grain
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 420; i += 1) {
      ctx.fillRect(hash2(i, 9) * w, hash2(i, 19) * h, 2, 2);
    }
    drawForeLogo(ctx, 84, h / 2 + 4, 114, 168, 66);
  });

  // Fore Coffee entrance canopy illuminated logo strip (dark charcoal fascia + crisp white "fore", Photo 8)
  const foreFasciaLogoTile = signAtlas.addTile(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#232629';
    ctx.fillRect(0, 0, w, h);
    drawForeLogo(ctx, 76, h / 2, 40, 112, 26);
  });

  // Fore Coffee signature white horizontal slatted modern fascia box above entrance (Photos 1 & 8)
  const foreSlatsTile = signAtlas.addTile(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#b4b8bc';
    ctx.fillRect(0, 0, w, h);
    for (let y = 2; y < h; y += 7) {
      ctx.fillStyle = '#edf0f2';
      ctx.fillRect(0, y, w, 4.5);
      ctx.fillStyle = 'rgba(30, 35, 42, 0.35)';
      ctx.fillRect(0, y + 4.5, w, 1.5);
    }
  });

  // Blue tarpaulin awning texture packed into shared signAtlas (0 extra materials)
  const tarpBlueTile = signAtlas.addTile(128, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#1d3461');
    g.addColorStop(0.5, '#26437a');
    g.addColorStop(1, '#1a2f57');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    for (let i = 16; i < w; i += 24) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - 10, h);
      ctx.stroke();
    }
  });

  // =========================================================================
  // STREETSCAPE: red/grey striped sidewalk along the whole frontage
  // =========================================================================
  addBox(zone, 2.5, 0.05, 29.4, -0.85, 0.025, -54.5, sidewalkStripeMat);

  // =========================================================================
  // 1. RIGHT SIDE: UTILITY CABINET, IN GATE, IRON GATE, SIDE PATIO & BRIKFAST (localZ = -39.8 .. -47.4)
  // =========================================================================
  const bcRight = new THREE.Group();
  bcRight.name = 'BrotherChangDrivewayAndBrikfast';

  // Grey PLN cabinet + pole + overhead cables beside the Yamaha booth
  addBox(bcRight, 2.2, 0.24, 2.6, 1.3, 0.12, -41.0, concreteMat);
  addBox(bcRight, 0.85, 1.18, 0.95, 1.05, 0.83, -40.6, concreteMat, true);
  addCyl(bcRight, 0.12, 0.15, 7.6, 8, 1.15, 3.8, -41.4, concreteMat, true);
  addBox(bcRight, 0.72, 0.85, 0.85, 1.15, 6.2, -40.8, concreteMat);
  for (let cy = 5.15; cy <= 5.65; cy += 0.16) {
    addBox(bcRight, 0.045, 0.045, 29.0, 0.15, cy, -53.7, cableBlackMat);
  }

  // Paved driveway & forecourt
  addBox(bcRight, 15.2, 0.08, 19.6, 7.5, 0.02, -49.7, yardPavingMat);

  // Black iron gate w/ yellow-gold lower panels between cabinet and IN pillar (Photo 4)
  {
    const gx = 0.55;
    const gzC = -42.75;
    const gw = 1.6;
    addBox(bcRight, 0.07, 0.72, gw, gx, 0.45, gzC, darkSteelMat, true);
    addSignPlane(bcRight, gw - 0.04, 0.68, gx - 0.04, 0.45, gzC, goldGateTile);
    addBox(bcRight, 0.06, 0.06, gw, gx, 1.8, gzC, darkSteelMat);
    addBox(bcRight, 0.06, 0.06, gw, gx, 0.88, gzC, darkSteelMat);
    for (let gz = gzC - gw / 2 + 0.06; gz <= gzC + gw / 2; gz += 0.14) {
      addBox(bcRight, 0.03, 0.92, 0.03, gx, 1.34, gz, darkSteelMat);
    }
  }

  // Stone-clad "IN / DIPATI UKUR 73" gate pillar + sidewalk A-frame menu easel
  addBox(bcRight, 0.76, 1.48, 0.76, 0.45, 0.74, -44.1, naturalStoneMat, true);
  addBox(bcRight, 0.84, 0.14, 0.84, 0.45, 1.52, -44.1, creamWallMat);
  addSignPlane(bcRight, 0.56, 0.56, 0.06, 1.12, -44.1, gateInTile);
  const aFront = addSignPlane(bcRight, 0.58, 0.92, -0.35, 0.5, -44.85, aFrameMenuTile, -Math.PI / 2 - 0.14);
  aFront.rotation.x = 0.12;
  const aBack = addBox(bcRight, 0.04, 0.92, 0.58, -0.15, 0.46, -44.85, woodBrownMat);
  aBack.rotation.z = -0.22;

  // Dark charcoal-steel covered side dining patio with BRIKFAST billboard + 3 gooseneck spotlights
  addBox(bcRight, 6.2, 2.95, 6.4, 9.6, 1.48, -44.0, darkSteelMat, true);
  addBox(bcRight, 6.6, 0.35, 6.7, 9.5, 3.05, -44.0, darkSteelMat);
  addBox(bcRight, 0.12, 2.75, 6.1, 6.55, 1.38, -44.0, glassShopMat);
  addBox(bcRight, 0.06, 2.4, 5.9, 6.5, 1.3, -44.0, warmInteriorMat);
  addBox(bcRight, 0.1, 2.3, 5.9, 6.33, 4.18, -44.0, darkSteelMat);
  addSignPlane(bcRight, 5.8, 2.15, 6.26, 4.18, -44.0, brikfastTile);
  for (const sz of [-46.2, -44.0, -41.8]) {
    addBox(bcRight, 0.05, 0.7, 0.05, 6.15, 5.55, sz, darkSteelMat);
    const lamp = addCyl(bcRight, 0.07, 0.1, 0.2, 8, 6.0, 5.88, sz, darkSteelMat);
    lamp.rotation.z = 0.9;
    addBox(bcRight, 0.5, 0.05, 0.05, 6.35, 5.9, sz, darkSteelMat);
  }

  // Silver coupe in driveway
  addCarSlot(4.4, -42.1, Math.PI - 0.08, 'SEDAN', 0xcbd5e1, 4.35);

  zone.add(bcRight);

  // =========================================================================
  // 2. MAIN HERITAGE RESTAURANT: "BROTHER CHANG" & HEDGED LOT (localZ = -44.4 .. -59.2)
  // =========================================================================
  const bcMain = new THREE.Group();
  bcMain.name = 'BrotherChangMainRestaurant';

  // White stucco body + andesite plinth
  addBox(bcMain, 10.6, 3.35, 10.6, 12.6, 1.68, -52.4, creamWallMat, true);
  addBox(bcMain, 10.8, 0.85, 10.8, 12.5, 0.44, -52.4, naturalStoneMat);

  // Dark timber double door (centre) + glazed windows with warm interior
  addBox(bcMain, 0.24, 2.4, 2.4, 7.25, 1.42, -52.4, woodBrownMat);
  addBox(bcMain, 0.08, 2.1, 0.06, 7.1, 1.4, -52.4, darkSteelMat);
  for (const dz of [-52.9, -51.9]) addBox(bcMain, 0.06, 1.95, 0.9, 7.1, 1.35, dz, woodBrownMat);
  for (const wz of [-49.0, -55.7]) {
    addBox(bcMain, 0.24, 1.75, 2.6, 7.25, 1.78, wz, woodBrownMat);
    addBox(bcMain, 0.28, 1.38, 2.2, 7.21, 1.78, wz, glassShopMat);
    addBox(bcMain, 0.02, 1.3, 2.1, 7.2, 1.78, wz, warmInteriorMat);
  }
  // Right bay window: protruding box with BROTHER CHANG glass graphics, on a rough andesite planter
  addBox(bcMain, 0.9, 0.7, 3.0, 6.7, 0.35, -55.7, naturalStoneMat, true);
  addBox(bcMain, 0.5, 1.5, 2.9, 6.85, 1.45, -55.7, woodBrownMat);
  addSignPlane(bcMain, 2.7, 1.1, 6.59, 1.5, -55.7, bayGlassTile);
  // Foliage + tiny warm flower clusters on the planter (smooth organic spheres)
  for (const fz of [-54.6, -55.7, -56.8]) {
    const shrub = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.34, 10, 8)), leafMidMat);
    shrub.position.set(6.3, 0.9, fz);
    shrub.scale.set(1.05, 0.82, 1.05);
    bcMain.add(shrub);
    const bloom = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.09, 8, 6)), bushRedTipMat);
    bloom.position.set(6.1, 1.05, fz + 0.12);
    bcMain.add(bloom);
  }

  // White verandah: square columns, beam, white soffit, dark timber fascia
  for (const cz of [-47.5, -50.8, -54.0, -57.3]) {
    addBox(bcMain, 0.34, 3.25, 0.34, 5.45, 1.62, cz, creamWallMat, true);
  }
  addBox(bcMain, 0.3, 0.32, 11.0, 5.45, 3.3, -52.4, creamWallMat);
  addBox(bcMain, 2.0, 0.1, 11.2, 6.45, 3.28, -52.4, creamWallMat);

  // Lush potted plant at porch corner
  const potMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.76, 12, 10)), leafMidMat);
  potMesh.position.set(5.45, 0.92, -47.15);
  potMesh.scale.set(1.05, 0.88, 1.05);
  addCyl(bcMain, 0.34, 0.26, 0.52, 10, 5.45, 0.26, -47.15, creamWallMat);
  bcMain.add(potMesh);

  // Two-tier weathered grey-brown hipped roofs w/ hip ridge caps, dark timber fascia
  const lowerCx = 11.1;
  const lowerBaseY = 3.175;
  const lowerRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(8.9, 2.35, 4)), roofTaupeMat);
  lowerRoof.rotation.y = Math.PI / 4;
  lowerRoof.scale.set(1.06, 1.0, 1.08);
  lowerRoof.position.set(lowerCx, 4.35, -52.4);
  lowerRoof.castShadow = true;
  bcMain.add(lowerRoof);

  const upperCx = 12.3;
  const upperBaseY = 4.85;
  const upperRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(6.8, 2.8, 4)), roofTaupeMat);
  upperRoof.rotation.y = Math.PI / 4;
  upperRoof.scale.set(1.04, 1.0, 1.04);
  upperRoof.position.set(upperCx, 6.25, -52.4);
  upperRoof.castShadow = true;
  bcMain.add(upperRoof);

  const addHips = (cx: number, baseY: number, apexY: number, hx: number, hz: number) => {
    const apex = new THREE.Vector3(cx, apexY + 0.04, -52.4);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBeam(bcMain, new THREE.Vector3(cx + sx * hx, baseY + 0.03, -52.4 + sz * hz), apex, 0.16, woodBrownMat);
      }
    }
  };
  addHips(lowerCx, lowerBaseY, 5.525, 6.67, 6.79);
  addHips(upperCx, upperBaseY, 7.65, 4.99, 4.99);
  // Fascia ring under the lower eaves + white soffit
  addBox(bcMain, 0.16, 0.24, 13.6, lowerCx - 6.7, lowerBaseY + 0.05, -52.4, woodBrownMat);
  addBox(bcMain, 0.16, 0.24, 13.6, lowerCx + 6.7, lowerBaseY + 0.05, -52.4, woodBrownMat);
  addBox(bcMain, 13.4, 0.24, 0.16, lowerCx, lowerBaseY + 0.05, -52.4 - 6.8, woodBrownMat);
  addBox(bcMain, 13.4, 0.24, 0.16, lowerCx, lowerBaseY + 0.05, -52.4 + 6.8, woodBrownMat);
  addBox(bcMain, 1.3, 0.05, 13.4, lowerCx - 6.05, lowerBaseY - 0.1, -52.4, creamWallMat);

  // Sidewalk hedge planter + trimmed boxwood hedge on dark plinth
  addBox(bcMain, 0.72, 0.32, 14.5, 0.45, 0.16, -52.1, naturalStoneMat);
  addBox(bcMain, 0.62, 1.02, 14.2, 0.45, 0.78, -52.1, hedgeGreenMat, true);

  // Open-frame sculpted "BROTHER / CHANG" letters on slim dark steel supports behind the hedge
  for (const postZ of [-48.6, -54.4]) {
    addBox(bcMain, 0.08, 2.5, 0.08, 0.85, 1.5, postZ, darkSteelMat);
  }
  addBox(bcMain, 0.06, 0.06, 6.0, 0.85, 0.95, -51.5, darkSteelMat);
  addSignPlane(bcMain, 5.7, 2.0, 0.82, 1.95, -51.5, brotherChangSignMat);

  // 3 customer cars in Brother Chang front yard (4th car is in driveway, 5th car is in Fore Coffee forecourt -> 5 total)
  addCarSlot(3.9, -49.0, Math.PI / 2 - 0.1, 'SUV', 0xf8fafc, 4.3);
  addCarSlot(3.8, -51.75, Math.PI / 2 + 0.05, 'SUV', 0x363d34, 4.05);
  addCarSlot(3.95, -54.65, Math.PI / 2 - 0.04, 'SEDAN', 0x1f2937, 4.35);

  // Smooth organic Staghorn-fern Angsana shade trees (Tanduk Rusa) w/ optional trunk warning sign
  const addFernTree = (parent: THREE.Object3D, x: number, z: number, scale: number, withSign: boolean) => {
    addBox(parent, 1.55, 0.18, 1.55, x, 0.09, z, naturalStoneMat);
    addCyl(parent, 0.28 * scale, 0.4 * scale, 6.2 * scale, 12, x, 3.1 * scale, z, trunkMat, true);
    const canopyA = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.55 * scale, 14, 10)), leafDarkMat);
    canopyA.position.set(x, 6.65 * scale, z);
    canopyA.scale.set(1.25, 0.78, 1.32);
    canopyA.castShadow = true;
    const canopyB = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.75 * scale, 12, 9)), leafMidMat);
    canopyB.position.set(x + 0.55, 7.45 * scale, z + 0.65);
    canopyB.scale.set(1.18, 0.74, 1.18);
    const canopyC = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.55 * scale, 12, 9)), leafDarkMat);
    canopyC.position.set(x - 0.5, 7.1 * scale, z - 0.55);
    canopyC.scale.set(1.15, 0.72, 1.15);
    parent.add(canopyA, canopyB, canopyC);
    // Staghorn fern nests mounted on the trunk, fronds splaying gracefully outward
    for (const ny of [1.95, 2.85]) {
      const nest = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32 * scale, 10, 8)), trunkMat);
      nest.position.set(x - 0.26 * scale, ny * scale, z);
      nest.scale.set(0.95, 0.8, 1.1);
      parent.add(nest);
      for (let f = 0; f < 6; f += 1) {
        const frond = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.85, 0.22)), leafMidMat);
        const ang = (f - 2.5) * 0.36;
        frond.position.set(x - 0.48 * scale, ny * scale + 0.24, z + Math.sin(ang) * 0.46 * scale);
        frond.rotation.set(ang * 0.6, 0, 0.55 + (f % 2) * 0.18);
        parent.add(frond);
      }
    }
    if (withSign) addSignPlane(parent, 0.5, 0.38, x - 0.42 * scale, 1.15, z, trunkWarnTile, -Math.PI / 2);
  };
  addFernTree(bcMain, -0.68, -54.7, 1.0, true);
  addFernTree(bcMain, -0.7, -46.6, 0.9, false);

  // Tall pole "Dilarang Parkir (P)" + overhead cantilevered "P" sign (Photos 2, 3, 9) + concrete bench block
  addBox(bcMain, 0.55, 0.36, 0.55, -1.55, 0.18, -47.25, naturalStoneMat);
  addCyl(bcMain, 0.04, 0.045, 4.95, 10, -1.55, 2.48, -47.25, galvSteelMat);
  addSignPlane(bcMain, 0.62, 0.62, -1.6, 2.75, -47.25, noParkingTile);
  addBox(bcMain, 1.15, 0.05, 0.05, -2.08, 4.78, -47.25, galvSteelMat);
  addSignPlane(bcMain, 0.62, 0.62, -2.55, 4.78, -47.22, noParkingTile, 0);
  addBox(bcMain, 1.3, 0.45, 0.5, -1.4, 0.22, -48.5, concreteMat, true);

  // Concrete sphere bollard + orange cone + stone exit pillar (South side of Brother Chang exit driveway, Photo 2)
  const cornerSphere = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 14, 12)), concreteMat);
  cornerSphere.position.set(-1.35, 0.33, -58.2);
  cornerSphere.castShadow = true;
  const cone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.22, 0.66, 10)), orangeConeMat);
  cone.position.set(-2.05, 0.38, -58.3);
  bcMain.add(cornerSphere, cone);
  addBox(bcMain, 0.58, 1.48, 0.58, 0.45, 0.74, -58.4, naturalStoneMat, true);
  addBox(bcMain, 0.64, 0.12, 0.64, 0.45, 1.52, -58.4, creamWallMat);

  zone.add(bcMain);

  // =========================================================================
  // 3. 1:1 FORE COFFEE DIPATI UKUR & EXIT DRIVEWAY (localZ = -59.2 .. -69.2, Photos 1, 5, 6, 7, 8)
  //    Preserves group name `BrotherChangSouthGardenHouse` for regression test compatibility.
  // =========================================================================
  const southNeighbor = new THREE.Group();
  southNeighbor.name = 'BrotherChangSouthGardenHouse';

  // Continuous light-grey conblock paving for Brother Chang exit driveway & Fore Coffee parking forecourt
  addBox(southNeighbor, 15.2, 0.08, 10.2, 7.5, 0.02, -64.2, yardPavingMat);

  // Divider between Brother Chang exit driveway & Fore Coffee: dark stone "Do Not Enter" pillar + pucuk merah hedge (Photos 2 & 5)
  addBox(southNeighbor, 0.62, 1.54, 0.62, 0.45, 0.77, -60.6, naturalStoneMat, true);
  addBox(southNeighbor, 0.68, 0.12, 0.68, 0.45, 1.58, -60.6, creamWallMat);
  addSignPlane(southNeighbor, 0.42, 0.42, 0.12, 1.15, -60.6, doNotEnterTile);
  // Lush manicured pucuk merah hedge along the driveway divider (running inward +X)
  addBox(southNeighbor, 6.2, 0.28, 0.66, 3.8, 0.14, -60.55, naturalStoneMat);
  addBox(southNeighbor, 6.0, 1.02, 0.58, 3.8, 0.78, -60.55, hedgeGreenMat, true);
  for (let hx = 1.4; hx <= 6.2; hx += 1.15) {
    const tip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 10, 8)), hx % 2 < 1 ? bushRedTipMat : leafMidMat);
    tip.position.set(hx, 1.32, -60.55);
    tip.scale.set(1.1, 0.75, 0.9);
    southNeighbor.add(tip);
  }

  // Fore Coffee front planter curb + low border greenery along sidewalk edge
  addBox(southNeighbor, 0.68, 0.34, 7.4, 0.52, 0.17, -65.4, naturalStoneMat);
  for (let pz = -62.4; pz >= -68.4; pz -= 1.2) {
    const borderPlant = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 10, 8)), leafMidMat);
    borderPlant.position.set(0.55, 0.42, pz);
    borderPlant.scale.set(1.0, 0.7, 1.2);
    southNeighbor.add(borderPlant);
  }

  // Iconic Fore Coffee rounded-top matte olive-grey street monolith sign (Photos 1, 5, 6, 7, 8)
  {
    const monoGroup = new THREE.Group();
    monoGroup.name = 'ForeCoffeeStreetMonolith';
    const mw = 3.35;
    const mh = 1.52;
    const r = 0.42;
    const monoShape = new THREE.Shape();
    monoShape.moveTo(-mw / 2, 0);
    monoShape.lineTo(mw / 2, 0);
    monoShape.lineTo(mw / 2, mh - r);
    monoShape.quadraticCurveTo(mw / 2, mh, mw / 2 - r, mh);
    monoShape.lineTo(-mw / 2 + r, mh);
    monoShape.quadraticCurveTo(-mw / 2, mh, -mw / 2, mh - r);
    monoShape.closePath();
    const monoGeo = trackGeo(new THREE.ExtrudeGeometry(monoShape, { depth: 0.24, bevelEnabled: false }));
    monoGeo.rotateY(Math.PI / 2);
    const monoMesh = new THREE.Mesh(monoGeo, concreteMat);
    monoMesh.position.set(0.84, 0.08, -66.15);
    monoMesh.castShadow = true;
    monoMesh.receiveShadow = true;
    monoGroup.add(monoMesh);
    // Crisp glowing white "fore" emblem + wordmark facing Jl. Dipati Ukur (-X)
    addSignPlane(monoGroup, 3.16, 1.38, 0.83, 0.84, -66.15, foreMonolithTile);
    southNeighbor.add(monoGroup);
  }

  // Fore Coffee Heritage Cafe Building (localZ = -60.8 .. -69.0, x = 7.4 .. 14.8, Photos 1, 5, 7, 8)
  {
    const foreBldg = new THREE.Group();
    foreBldg.name = 'ForeCoffeeCafeBuilding';
    // Clean cream plaster main building mass + right solid wing
    addBox(foreBldg, 7.2, 3.35, 8.2, 11.0, 1.675, -64.9, creamWallMat, true);
    // Large floor-to-ceiling frameless glass storefront facing forecourt (-X)
    addBox(foreBldg, 0.14, 2.65, 5.6, 7.42, 1.4, -65.2, glassShopMat);
    addBox(foreBldg, 0.06, 2.48, 5.4, 7.52, 1.36, -65.2, warmInteriorMat);
    // Thin dark aluminum storefront mullions
    for (const mz of [-62.5, -63.85, -65.2, -66.55, -67.9]) {
      addBox(foreBldg, 0.18, 2.68, 0.06, 7.38, 1.4, mz, darkSteelMat);
    }
    addBox(foreBldg, 0.18, 0.08, 5.65, 7.38, 2.74, -65.2, darkSteelMat);
    // Flat dark charcoal cantilevered entrance canopy + glowing white "fore" fascia logo (Photos 1 & 8)
    addBox(foreBldg, 1.55, 0.24, 6.2, 6.72, 2.9, -65.2, darkSteelMat, true);
    addBox(foreBldg, 1.42, 0.06, 6.0, 6.78, 2.76, -65.2, creamWallMat);
    addSignPlane(foreBldg, 2.2, 0.54, 5.93, 2.9, -66.0, foreFasciaLogoTile);
    // Signature white horizontal-slatted architectural fascia box rising above entrance canopy (Photos 1 & 8)
    addBox(foreBldg, 0.45, 1.38, 3.85, 7.12, 3.72, -66.05, creamWallMat, true);
    addSignPlane(foreBldg, 3.76, 1.3, 6.88, 3.72, -66.05, foreSlatsTile);
    // Warm terracotta clay hipped roof w/ overhanging dark timber eaves (Photos 1, 5, 8)
    const foreRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(6.8, 2.35, 4)), roofRedMat);
    foreRoof.rotation.y = Math.PI / 4;
    foreRoof.scale.set(1.02, 1.0, 1.18);
    foreRoof.position.set(10.85, 4.5, -64.9);
    foreRoof.castShadow = true;
    foreBldg.add(foreRoof);
    // Eaves fascia trim around terracotta roof
    addBox(foreBldg, 0.14, 0.2, 9.6, 6.55, 3.32, -64.9, woodBrownMat);
    southNeighbor.add(foreBldg);
  }

  // 1 customer car parked in Fore Coffee conblock forecourt (brings total carSlots to exact 5)
  addCarSlot(3.85, -64.4, Math.PI / 2 - 0.06, 'MPV', 0xf1f5f9, 4.35);

  // Two lush Staghorn-fern Angsana shade trees along Fore Coffee sidewalk + concrete bench block (Photos 1 & 7)
  addFernTree(southNeighbor, -0.68, -62.5, 0.94, false);
  addFernTree(southNeighbor, -0.68, -67.7, 0.96, false);
  addBox(southNeighbor, 0.62, 0.44, 1.15, -1.32, 0.22, -64.9, concreteMat, true);

  // Iconic Blue-Tarpaulin Street Vendor Cart ("Gerobak") at North curbside of Fore Coffee (Photos 5, 7, 8)
  {
    const cart = new THREE.Group();
    cart.name = 'ForeCoffeeCurbsideGerobak';
    cart.position.set(-0.35, 0, -68.25);
    // Mint/wood vendor cart cabinet + upper glass vitrine
    addBox(cart, 0.72, 0.74, 1.42, 0, 0.72, 0, hedgeGreenMat, true);
    addBox(cart, 0.66, 0.54, 1.34, 0, 1.36, 0, glassShopMat);
    addBox(cart, 0.74, 0.08, 1.48, 0, 1.66, 0, woodBrownMat);
    // Support posts + angled dark-blue tarpaulin rain canopy sloping toward street (-X)
    for (const pz of [-0.66, 0.66]) {
      addCyl(cart, 0.025, 0.025, 1.75, 6, 0.3, 1.35, pz, galvSteelMat);
      addCyl(cart, 0.025, 0.025, 1.45, 6, -0.3, 1.2, pz, galvSteelMat);
    }
    const tarp = signAtlas.createSignMesh(1.75, 2.25, tarpBlueTile, trackGeo);
    tarp.position.set(-0.18, 2.02, 0);
    tarp.rotation.set(-Math.PI / 2, 0.26, 0);
    tarp.castShadow = true;
    cart.add(tarp);
    // Upright bicycle cart wheel (aligned perpendicular to axle along X) + support leg
    const wheel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 14)), darkSteelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0.38, 0.34, -0.25);
    const wheelL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 14)), darkSteelMat);
    wheelL.rotation.z = Math.PI / 2;
    wheelL.position.set(-0.38, 0.34, -0.25);
    addCyl(cart, 0.03, 0.03, 0.36, 6, 0, 0.18, 0.56, darkSteelMat);
    // Green LPG canister beside cart
    addCyl(cart, 0.14, 0.14, 0.38, 10, -0.22, 0.19, 0.92, leafMidMat);
    cart.add(wheel, wheelL);
    southNeighbor.add(cart);
  }

  zone.add(southNeighbor);

  signAtlas.finalize();
  const signAtlasOverflow = signAtlas.hasOverflowed();

  // Distance cull zone spanning localZ = -39.8 .. -69.2 -> world z = -321.0 .. -350.3
  const cullZones: NorthToBetuahCullZone[] = [
    { group: zone, minZ: -351.5, maxZ: -320.0, name: 'BrotherChangDipatiUkurRow' },
  ];

  const dispose = () => {
    signAtlas.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, carSlots, bikeSlots, cullZones, signAtlasOverflow, dispose };
}
