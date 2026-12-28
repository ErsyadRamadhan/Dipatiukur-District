import { changChainage, changFrontageOffset, changFrontageScale, foreChainage,
  foreFrontageOffset, foreFrontageScale, duCafeFrontageOrigin, duCafeYaw,
  foreHousePoint } from './brotherChangFrontage';
import { loadDuBuilding } from './loadDuBuilding';
import { applyBandungElevationToObject } from './bandungElevationProfile';
import type { StreetSurfaceDetail } from './DagoSurfaceDetail';
import { createBranchSpray, createTreeMaterial } from './TreeAssets';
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
  assetsReady: Promise<void>;
  storefronts: THREE.Group[];
  dispose: () => void;
}

// The two lots span 39.8–93.8 m from DU_BETUAH_S, immediately past Yamaha.
const LOT_WIDTH = 27;
const CHANG_CENTER = 39.8 + LOT_WIDTH / 2;
const FORE_CENTER = CHANG_CENTER + LOT_WIDTH;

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

export function buildBrotherChangRow(options: {
  groundY: number;
  loadExternalModels?: boolean;
  streetDetail?: StreetSurfaceDetail;
}): BrotherChangHandle {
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
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x523f31, roughness: 0.94 }));
  const hedgeGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2a5422, roughness: 0.86 }));
  const canopyMat = trackMat(createTreeMaterial());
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
  zone.position.set(duCafeFrontageOrigin.x, SW_Y, duCafeFrontageOrigin.z);
  zone.rotation.y = duCafeYaw;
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
  // Remap both Blender lots around their shared boundary. Local X points inland
  // and negative Z follows the street. Parked vehicles keep their own scale.
  const chang = new THREE.Group();
  const fore = new THREE.Group();
  chang.scale.z = changFrontageScale;
  chang.position.z = -changFrontageOffset;
  fore.scale.z = foreFrontageScale;
  fore.position.z = -foreFrontageOffset;
  zone.add(chang, fore);
  const bcRight = new THREE.Group();
  bcRight.name = 'BrotherChangDrivewayAndBrikfast';
  const bcMain = new THREE.Group();
  bcMain.name = 'BrotherChangMainRestaurant';
  chang.add(bcRight, bcMain);
  fore.name = 'BrotherChangSouthGardenHouse';

  // Offline geometry uses the same setbacks, ridges and entry gaps as the GLBs.
  for (const [lot, center] of [[chang, CHANG_CENTER], [fore, FORE_CENTER]] as const) {
    addBox(lot, 24, 0.2, LOT_WIDTH, 12, -0.1, -center, yardPavingMat);
  }
  const hip = (lot: THREE.Group, x: number, z: number, width: number, depth: number,
    eave: number, peak: number, material: THREE.Material) => {
    const roof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1, peak - eave, 4)), material);
    roof.geometry.rotateY(Math.PI / 4);
    roof.scale.set(depth / Math.SQRT2, 1, width / Math.SQRT2);
    roof.position.set(x, (peak + eave) / 2, z);
    roof.castShadow = true;
    lot.add(roof);
    addBox(lot, depth, 0.15, width, x, eave, z, woodBrownMat);
  };
  addBox(bcMain, 8, 3.72, 11.7, 16, 1.86, -54.3, creamWallMat, true);
  addBox(bcMain, 3.6, 0.62, 12.2, 11, 0.31, -54.3, naturalStoneMat);
  hip(bcMain, 16, -54.3, 13.3, 12.8, 3.72, 7.54, roofTaupeMat);
  for (const z of [-59.94, -57.36, -54.42, -48.75]) {
    addBox(bcMain, 0.4, 3.1, 0.36, 10, 2.16, z, creamWallMat, true);
  }
  addBox(bcMain, 0.12, 2.75, 10.8, 11.91, 2.04, -54.4, darkSteelMat);
  addSignPlane(bcMain, 3.3, 1.3, 11.8, 2.05, -51.44, bayGlassTile);
  addBox(bcRight, 9, 3.24, 5.3, 15, 1.62, -45.05, darkSteelMat, true);
  addSignPlane(bcRight, 5.25, 1.89, 10.25, 3.68, -45.05, brikfastTile);
  addBox(bcRight, 2.8, 3.1, 2.85, 1.4, 1.55, -41.25, concreteMat);
  addBox(bcMain, 0.58, 1.28, 15.44, 0.2, 0.64, -53.98, hedgeGreenMat);
  addSignPlane(bcMain, 4.65, 1.69, -0.12, 2.14, -50.38, brotherChangSignMat);
  for (const z of [-46.05, -61.85, -66.24]) {
    addBox(bcMain, 0.56, 1.54, 0.5, 0.19, 0.77, z, naturalStoneMat);
  }
  addSignPlane(bcRight, 0.4, 0.49, -0.18, 1.14, -46.05, gateInTile);
  addSignPlane(bcRight, 0.62, 0.81, -1.42, 0.88, -46.35, aFrameMenuTile);
  addSignPlane(bcRight, 0.46, 0.46, -0.18, 1.1, -66.24, doNotEnterTile);
  addSignPlane(bcRight, 0.6, 0.6, -1.32, 3.58, -47.28, noParkingTile);
  addBox(fore, 8.4, 3.67, 11.4, 18, 1.835, -86.1, creamWallMat, true);
  addBox(fore, 8.4, 3.86, 9, 16.64, 1.93, -74.4, creamWallMat, true);
  hip(fore, 18, -86.1, 13, 10, 3.67, 6.95, roofRedMat);
  hip(fore, 16.64, -74.4, 10.6, 10, 3.86, 7.19, roofRedMat);
  addBox(fore, 0.2, 2.65, 12.8, 12.26, 1.54, -81.82, darkSteelMat);
  addSignPlane(fore, 4.52, 2.11, 11.94, 3.72, -82.02, foreSlatsTile);
  addSignPlane(fore, 1.56, 0.58, 10.86, 2.96, -80.9, foreFasciaLogoTile);
  addBox(fore, 0.29, 0.63, 19.5, 0.14, 0.32, -84.05, naturalStoneMat);
  addBox(fore, 10, 1.68, 0.69, 5, 0.84, -67.19, hedgeGreenMat);
  addBox(fore, 0.22, 1.47, 4.37, 0.14, 1.49, -81.3, concreteMat).name = 'ForeCoffeeStreetMonolith';
  addSignPlane(fore, 4.37, 1.47, -0.02, 1.49, -81.3, foreMonolithTile);

  addBox(zone, 2.5, 0.05, LOT_WIDTH * 2, -0.85, 0.025, -(CHANG_CENTER + FORE_CENTER) / 2, sidewalkStripeMat);
  for (let cy = 5.15; cy <= 5.65; cy += 0.16) {
    addBox(zone, 0.045, 0.045, LOT_WIDTH * 2, 0.15, cy, -66.8, cableBlackMat);
  }
  addCarSlot(4.7, -changChainage(57.8), Math.PI / 2 - 0.1, 'SUV', 0xf8fafc, 4.3);
  addCarSlot(4.7, -changChainage(60.45), Math.PI / 2 + 0.05, 'SEDAN', 0x1f2937, 4.35);
  addCarSlot(3.45, -foreChainage(78.4), Math.PI / 2, 'MPV', 0xf1f5f9, 4.35);
  addCarSlot(3.45, -foreChainage(75.9), Math.PI / 2, 'SUV', 0x363d34, 4.05);
  addCarSlot(3.45, -foreChainage(73.4), Math.PI / 2, 'SEDAN', 0xcbd5e1, 4.35);

  // Smooth organic Staghorn-fern Angsana shade trees (Tanduk Rusa) w/ optional trunk warning sign
  const addFernTree = (parent: THREE.Object3D, x: number, z: number, scale: number, withSign: boolean) => {
    addBox(parent, 1.55, 0.18, 1.55, x, 0.09, z, naturalStoneMat);
    addCyl(parent, 0.28 * scale, 0.4 * scale, 6.2 * scale, 12, x, 3.1 * scale, z, trunkMat, true);
    const canopyA = new THREE.Mesh(trackGeo(createBranchSpray(2 * 2.55 * scale)), canopyMat);
    canopyA.position.set(x, 6.65 * scale, z);
    canopyA.scale.set(1.25, 0.78, 1.32);
    canopyA.castShadow = true;
    const canopyB = new THREE.Mesh(trackGeo(createBranchSpray(2 * 1.75 * scale)), canopyMat);
    canopyB.position.set(x + 0.55, 7.45 * scale, z + 0.65);
    canopyB.scale.set(1.18, 0.74, 1.18);
    const canopyC = new THREE.Mesh(trackGeo(createBranchSpray(2 * 1.55 * scale)), canopyMat);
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
  for (const z of [-54.24, -60.86, -64.93, -76.26, -85.86, -91.93]) {
    addFernTree(zone, -1.12, z, 1, z === -54.24);
  }
  addBox(zone, 0.62, 0.44, 1.15, -1.32, 0.22, -84.4, concreteMat, true);

  // Iconic Blue-Tarpaulin Street Vendor Cart ("Gerobak") at North curbside of Fore Coffee (Photos 5, 7, 8)
  {
    const cart = new THREE.Group();
    cart.name = 'ForeCoffeeCurbsideGerobak';
    cart.position.set(-0.86, 0, -89.15);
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
    zone.add(cart);
  }

  let disposed = false;
  const house = new THREE.Group();
  house.name = 'RumahForeMultatuli69And71A';
  const houseOrigin = foreHousePoint(0, 0);
  const across = foreHousePoint(1, 0);
  const inland = foreHousePoint(0, 1);
  house.matrixAutoUpdate = false;
  house.matrix.set(
    across.x - houseOrigin.x, 0, houseOrigin.x - inland.x, houseOrigin.x,
    0, 1, 0, SW_Y,
    across.z - houseOrigin.z, 0, houseOrigin.z - inland.z, houseOrigin.z,
    0, 0, 0, 1,
  );
  group.add(house);
  // Keep the whole lot in the view bounds while the detailed model streams in.
  const houseFallback = new THREE.Group();
  houseFallback.name = 'RumahForeFallback';
  house.add(houseFallback);
  addBox(houseFallback, 24.39, 0.22, 26.9, -3.735, -0.11, -13.05, yardPavingMat);
  addBox(houseFallback, 10.2, 3.3, 8.2, -6, 1.65, -8, creamWallMat, true);
  hip(houseFallback, -6, -8, 9.1, 11.25, 3.3, 6.4, roofRedMat);
  addBox(houseFallback, 2.5, 1.85, 0.12, -8.05, 1.59, -3.86, glassShopMat);
  addBox(houseFallback, 1.7, 2.4, 0.12, -3.8, 1.2, -3.86, woodBrownMat);
  addBox(houseFallback, 10.38, 0.66, 0.55, -10.74, 0.33, 0, naturalStoneMat);
  addBox(houseFallback, 10.38, 1.46, 0.65, -10.74, 1.39, 0, hedgeGreenMat, true);
  addBox(houseFallback, 0.57, 0.66, 25.65, -15.57, 0.33, -13.175, naturalStoneMat);
  addBox(houseFallback, 0.68, 1.46, 25.65, -15.57, 1.39, -13.175, hedgeGreenMat, true);
  addBox(houseFallback, 10.05, 1.57, 0.25, -0.525, 0.85, 0, darkSteelMat, true);
  for (let x = -5.1; x < 4.4; x += 0.55) {
    addBox(houseFallback, 0.45, 1.17, 0.05, x, 0.95, 0.14, woodBrownMat);
  }
  for (const x of [-5.49, 4.61, 7.94]) {
    addBox(houseFallback, 0.43, 2.12, 0.52, x, 1.06, 0, concreteMat, true);
  }
  addBox(houseFallback, 1.24, 1.55, 0.25, 5.35, 0.79, 0, darkSteelMat);
  addBox(houseFallback, 0.32, 1.82, 13.4, 7.95, 0.91, -7, hedgeGreenMat, true);
  const storefronts = [chang, fore, house];
  const resources = { disposed: () => disposed, trackGeo, trackMat, trackTex, streetDetail: options.streetDetail };
  const loadSite = async (lot: THREE.Group, center: number, file: string) => {
    const model = new THREE.Group();
    model.name = file;
    model.position.z = -center;
    model.rotation.y = -Math.PI / 2;
    try {
      await loadDuBuilding(model, file, resources);
      if (disposed) return;
      lot.add(model);
      model.updateWorldMatrix(true, true);
      for (const geometry of applyBandungElevationToObject(model)) trackGeo(geometry);
      lot.clear().add(model);
    } catch (error) {
      model.removeFromParent();
      if (!disposed) console.warn('Keeping procedural storefront', file, error);
    }
  };
  const loadHouse = async () => {
    const model = new THREE.Group();
    model.name = 'Rumah-ITHB-71A.glb';
    try {
      await loadDuBuilding(model, model.name, resources);
      if (disposed) return;
      house.add(model);
      model.updateWorldMatrix(true, true);
      for (const geometry of applyBandungElevationToObject(model)) trackGeo(geometry);
      houseFallback.visible = false;
    } catch (error) {
      model.removeFromParent();
      if (!disposed) console.warn('Keeping procedural house beside Fore', error);
    }
  };
  const assetsReady = options.loadExternalModels
    ? Promise.all([
        loadSite(chang, CHANG_CENTER, 'Brother-Chang-ITHB.glb'),
        loadSite(fore, FORE_CENTER, 'Fore-ITHB.glb'),
        loadHouse(),
      ]).then(() => undefined)
    : Promise.resolve();


  signAtlas.finalize();
  const signAtlasOverflow = signAtlas.hasOverflowed();

  const cullZones: NorthToBetuahCullZone[] = [
    { group: zone, minZ: -376, maxZ: -320.0, name: 'BrotherChangDipatiUkurRow' },
    { group: house, minZ: -405, maxZ: -372, name: 'RumahForeMultatuli' },
  ];

  const dispose = () => {
    disposed = true;
    signAtlas.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, carSlots, bikeSlots, cullZones, signAtlasOverflow, assetsReady, storefronts, dispose };
}
