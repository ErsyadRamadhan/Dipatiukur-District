import { createBranchSpray, treeFoliage } from './TreeAssets';
import { coffeeBawaOffset, ndowerChainage, ndowerDepth,
  rowX as ROW_ORIGIN_X, rowZ as ROW_ORIGIN_Z, rowYaw as DU_SEKELOA_ROT_Y } from './ithbFrontage';
import { applyBandungElevationToObject } from './bandungElevationProfile';
import type { StreetSurfaceDetail } from './DagoSurfaceDetail';
import { loadDuBuilding } from './loadDuBuilding';
import gokilMesh from './gokilMesh.json';
import vilourMesh from './vilourMesh.json';
import * as THREE from 'three';
import type {
  NorthToBetuahBikeSlot,
  NorthToBetuahCarSlot,
  NorthToBetuahCullZone,
} from './DipatiUkurNorthToBetuahBuilder';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import { buildIndomaretDipatiUkur80 } from './IndomaretDipatiUkur80Builder';
import { createSignAtlas } from './signAtlas';

export interface IthbToMakaroniOptions {
  groundY: number;
  renderer?: THREE.WebGLRenderer;
  loadExternalModels?: boolean;
  streetDetail?: StreetSurfaceDetail;
}

export interface IthbToMakaroniHandle {
  group: THREE.Group;
  carSlots: NorthToBetuahCarSlot[];
  bikeSlots: NorthToBetuahBikeSlot[];
  cullZones: NorthToBetuahCullZone[];
  northCornerHedge: THREE.Group;
  ndower: THREE.Group;
  assetsReady: Promise<void>;
  dispose: () => void;
}

// Exact yaw aligning local -Z along DU_MULTATULI (-34.16, -375.72) -> DU_SEKELOA (-62.94, -489.84)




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

/**
 * 1:1 Photo-faithful Jl. Dipati Ukur continuation right from the south end of ITHB (Kampus Harapan Bangsa)
 * through Warmindo Gede MiMilik, Indomaret Dipati Ukur 80A / RM Uni Kapau Jaya, Vilour Custom Apparel (No. 76A),
 * Apotek Nusa Indah, Gokil Zone PS4-PS5, and Makaroni Ngehe (No. 76).
 *
 * Mounted directly in WORLD SPACE along DU_MULTATULI -> DU_SEKELOA in 2 distance-culled static-batched zones:
 *  1. IthbEndToIndomaretRow: ITHB South Wing & Veritas Signboard -> Warmindo Gede MiMilik -> Indomaret 80A / RM Uni Kapau Jaya
 *  2. VilourToMakaroniNgeheRow: Red-Brick Heritage Building & VILOUR 76A -> Apotek Nusa Indah / Gokil Zone / Makaroni Ngehe
 */
export function buildIthbToMakaroniNgeheRow(options: IthbToMakaroniOptions): IthbToMakaroniHandle {
  const SW_Y = options.groundY;
  const group = new THREE.Group();
  group.name = 'DipatiUkurIthbToMakaroniRow';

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

  const addSignPlane = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rotY = Math.PI / 2
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, h)), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  const makeBannerMat = (
    w: number,
    h: number,
    drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    opts?: { roughness?: number; emissiveHex?: number; emissiveIntensity?: number; doubleSide?: boolean }
  ): THREE.MeshStandardMaterial => {
    const res = makeCanvas(w, h);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      drawFn(res.ctx, w, h);
      tex = trackTex(makeTex(res.canvas));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: opts?.roughness ?? 0.54,
        emissive: opts?.emissiveHex ?? 0x000000,
        emissiveIntensity: opts?.emissiveIntensity ?? 0,
        side: opts?.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      })
    );
  };

  // =========================================================================
  // SHARED ARCHITECTURAL & PROCEDURAL MATERIALS
  // =========================================================================
  const whiteWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xece9e2, roughness: 0.84 }));
  const ithbTaupeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc2bfb7, roughness: 0.78 }));
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.56, metalness: 0.44 }));
  const silverAlumMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xbac2cb, roughness: 0.36, metalness: 0.52 }));
  const whiteTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.46, metalness: 0.14 }));
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.78 }));
  const copperMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9a5534, roughness: 0.34, metalness: 0.62 }));
  const redAwningMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.68 }));
  const orangeConeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.52 }));
  const greenBinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.62 }));
  const blueSignMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.48 }));
  const concreteFloorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9ea2a6, roughness: 0.9 }));
  const whiteTileMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.62 }));
  const rustedTinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4c3d, roughness: 0.88, metalness: 0.18 }));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4330, roughness: 0.94 }));
  const leafDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x245224, roughness: 0.8 }));
  const leafMidMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b7631, roughness: 0.76 }));
  const shopGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2c3b,
      roughness: 0.16,
      metalness: 0.28,
      transparent: true,
      opacity: 0.62,
    })
  );
  // Procedural exposed red-brick with crisp white mortar (Vilour No. 76A heritage building, Photos 7-8!)
  const vilourRedBrickMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#e5e7eb'; // crisp white mortar lines
      ctx.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 16; r += 1) {
        const off = (r % 2) * 16;
        for (let c = -1; c < 9; c += 1) {
          const j = ((r * 23 + c * 17) % 24) - 12;
          ctx.fillStyle = `rgb(${156 + j}, ${74 + Math.round(j * 0.5)}, ${62 + Math.round(j * 0.4)})`;
          ctx.fillRect(c * 32 + off + 2, r * 16 + 2, 28, 12);
        }
      }
      tex = trackTex(makeTex(canvas, 6, 2, true));
    }
    return trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex ?? undefined, roughness: 0.88 }));
  })();

  // ITHB diamond-grid stone paving
  const ithbDiamondPavingMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#6c6a66';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#d8dad5';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(256, 256);
      ctx.moveTo(256, 0);
      ctx.lineTo(0, 256);
      ctx.stroke();
      tex = trackTex(makeTex(canvas, 4, 2, true));
    }
    return trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex ?? undefined, roughness: 0.86 }));
  })();

  const addShadeTree = (parent: THREE.Object3D, x: number, z: number, scale = 1.0) => {
    addCyl(parent, 0.22 * scale, 0.32 * scale, 3.8 * scale, 7, x, 1.9 * scale, z, trunkMat, true);
    const c1 = new THREE.Mesh(trackGeo(createBranchSpray(2 * 1.85 * scale)), treeFoliage(leafDarkMat));
    c1.position.set(x, 4.5 * scale, z);
    c1.scale.set(1.15, 0.88, 1.15);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(trackGeo(createBranchSpray(2 * 1.4 * scale)), treeFoliage(leafMidMat));
    c2.position.set(x + 0.5 * scale, 5.1 * scale, z - 0.35 * scale);
    parent.add(c1, c2);
  };

  // GLB Vehicle Slot Helpers
  const carSlots: NorthToBetuahCarSlot[] = [];
  const bikeSlots: NorthToBetuahBikeSlot[] = [];

  const addCarSlot = (
    zoneGroup: THREE.Group,
    x: number,
    z: number,
    rotY: number,
    variant: OpenSourceCarVariant,
    bodyHex: number,
    targetLength = 4.35
  ) => {
    const carRoot = new THREE.Group();
    carRoot.position.set(x, 0.02, z);
    carRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    const fbMat = trackMat(new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.35, metalness: 0.32 }));
    addBox(fallbackGroup, 1.72, 1.32, targetLength * 0.9, 0, 0.72, 0, fbMat);
    carRoot.add(fallbackGroup);
    zoneGroup.add(carRoot);
    carSlots.push({ carRoot, fallbackGroup, variant, bodyHex, targetLength });
  };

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
    const fbMat = trackMat(new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.42, metalness: 0.3 }));
    addBox(fallbackGroup, 0.42, 0.52, 1.45, 0, 0.54, 0, fbMat);
    bikeRoot.add(fallbackGroup);
    zoneGroup.add(bikeRoot);
    bikeSlots.push({ bikeRoot, fallbackGroup, variant, bodyHex, leanZ });
  };

  // =========================================================================
  // ZONE 1: ITHB SOUTH END -> WARMINDO GEDE MIMILIK -> INDOMARET 80A / RM UNI KAPAU JAYA
  // =========================================================================
  const zone1 = new THREE.Group();
  zone1.name = 'IthbEndToIndomaretRow';
  zone1.position.set(ROW_ORIGIN_X, SW_Y, ROW_ORIGIN_Z);
  zone1.rotation.y = DU_SEKELOA_ROT_Y;
  group.add(zone1);

  // 1. ITHB SOUTH END WING & GIANT SLATE-GREY "VERITAS VOS LIBERABIT" SIGNBOARD (localZ: +1.0 .. -2.5, Photos 1-3)
  const ithbEnd = new THREE.Group();
  ithbEnd.name = 'IthbSouthEndWing';
  addBox(ithbEnd, 8.2, 0.1, 3.8, -4.1, -0.04, -0.7, ithbDiamondPavingMat);
  // Neoclassical corner wing continuing seamlessly from green glass tower
  addBox(ithbEnd, 9.6, 14.4, 3.6, -13.0, 7.2, -0.8, ithbTaupeMat, true);
  addBox(ithbEnd, 10.0, 0.48, 3.8, -12.9, 11.6, -0.8, whiteTrimMat);
  addBox(ithbEnd, 9.8, 0.44, 3.7, -13.0, 14.5, -0.8, whiteTrimMat);
  // White pedimented multi-pane windows + ground lobby glass
  addBox(ithbEnd, 0.18, 2.8, 2.0, -8.12, 7.2, -0.6, shopGlassMat);
  addBox(ithbEnd, 0.24, 0.22, 2.35, -8.06, 8.7, -0.6, whiteTrimMat);
  const cornerPed = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.2, 0.68, 3)), whiteTrimMat);
  cornerPed.rotation.y = Math.PI / 2;
  cornerPed.position.set(-8.04, 9.15, -0.6);
  ithbEnd.add(cornerPed);
  addBox(ithbEnd, 0.16, 3.2, 3.4, -8.12, 1.65, -0.8, shopGlassMat);
  // Ornamental small tree + green bin + 2 orange traffic cones
  addShadeTree(ithbEnd, -6.9, 0.2, 0.55);
  addBox(ithbEnd, 0.45, 0.72, 0.45, -7.2, 0.36, 0.85, greenBinMat);
  addCyl(ithbEnd, 0.06, 0.18, 0.56, 8, -1.35, 0.28, 0.95, orangeConeMat);
  addCyl(ithbEnd, 0.06, 0.18, 0.56, 8, -1.65, 0.28, 0.45, orangeConeMat);
  // Canonical "Veritas vos liberabit" monument signboard now lives in IthbGlassTowerBuilder.ts (zone3 south end)
  // Big overhanging shade tree right at the ITHB / Warmindo boundary (Photo 2)
  addShadeTree(ithbEnd, -1.2, -2.5, 1.35);
  zone1.add(ithbEnd);
  // 3 GLB Drivable Parked Cars on diamond paving (white MPV, light-blue hatchback, black hatchback)
  addCarSlot(zone1, -3.3, 1.25, -Math.PI / 2 - 0.14, 'MPV', 0xf8fafc, 4.4);
  addCarSlot(zone1, -3.55, -0.15, -Math.PI / 2 - 0.1, 'HATCHBACK', 0x7ea1c4, 3.75);
  addCarSlot(zone1, -3.8, -1.45, -Math.PI / 2 - 0.08, 'HATCHBACK', 0x18181b, 3.7);

  // 2 & 3. WARMINDO GEDE MIMILIK + INDOMARET DIPATIUKUR 80A (L1) + RM UNI KAPAU JAYA (L2) + POLE SIGN + GANTRY
  const indomaret80Result = buildIndomaretDipatiUkur80(options.renderer);
  zone1.add(indomaret80Result.group);
  // 8 GLB Parked Scooters on Indomaret conblock forecourt (4 left in front of stairs/Warmindo, 4 right in front of veranda cafe tables)
  addBikeSlot(zone1, -3.2, -8.8, -Math.PI / 2 + 0.16, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(zone1, -3.25, -10.0, -Math.PI / 2 + 0.12, 'MAXI', 0x1e293b, -0.07);
  addBikeSlot(zone1, -3.2, -11.3, -Math.PI / 2 + 0.08, 'SCOOPY_RETRO', 0x991b1b, 0.08);
  addBikeSlot(zone1, -3.25, -12.6, -Math.PI / 2 - 0.1, 'MATIC', 0xf8fafc, -0.07);
  addBikeSlot(zone1, -3.2, -17.5, -Math.PI / 2 + 0.16, 'MATIC', 0x0f172a, 0.08);
  addBikeSlot(zone1, -3.25, -18.7, -Math.PI / 2 + 0.06, 'SCOOPY_RETRO', 0xd6d3d1, -0.07);
  addBikeSlot(zone1, -3.2, -19.8, -Math.PI / 2 - 0.08, 'MAXI', 0x334155, 0.08);
  addBikeSlot(zone1, -3.25, -20.9, -Math.PI / 2 - 0.14, 'MATIC', 0x7f1d1d, -0.07);

  // =========================================================================
  // ZONE 2: VILOUR RED-BRICK BUILDING (No. 76A) -> APOTEK NUSA INDAH / GOKIL ZONE / MAKARONI NGEHE (No. 76)
  // =========================================================================
  const zone2 = new THREE.Group();
  zone2.name = 'VilourToMakaroniNgeheRow';
  zone2.position.set(ROW_ORIGIN_X, SW_Y, ROW_ORIGIN_Z);
  zone2.rotation.y = DU_SEKELOA_ROT_Y;
  group.add(zone2);

  // 4. RED-BRICK 2-STORY HERITAGE COMMERCIAL BUILDING & VILOUR CUSTOM APPAREL No. 76A (localZ: -22.5 .. -41.5, 9 Street View Photos)
  const vilour = new THREE.Group();
  vilour.name = 'VilourRedBrickBuilding';
  const vilourSignAtlas = createSignAtlas(2048, 2048, 6);

  // Helper: draw authentic VILOUR winged 'V' emblem + VIL[orange-sun-O]UR® wordmark (Photos 3, 4, 6)
  const drawVilourSunO = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
    ctx.save();
    ctx.fillStyle = '#e0a96d';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    for (let k = 0; k < 12; k += 1) {
      const a = (k / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9);
      ctx.lineTo(cx + Math.cos(a) * r * 1.32, cy + Math.sin(a) * r * 1.32);
      ctx.strokeStyle = '#e0a96d';
      ctx.lineWidth = Math.max(1.5, r * 0.22);
      ctx.stroke();
    }
    ctx.strokeStyle = '#334137';
    ctx.lineWidth = Math.max(1.2, r * 0.14);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 1.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.28, 0.4, Math.PI * 2.1);
    ctx.stroke();
    ctx.restore();
  };
  const drawVilourWingV = (ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, color: string) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.58, cy - s * 0.26);
    ctx.quadraticCurveTo(cx - s * 0.2, cy - s * 0.34, cx, cy + s * 0.22);
    ctx.quadraticCurveTo(cx + s * 0.26, cy - s * 0.16, cx + s * 0.58, cy - s * 0.36);
    ctx.quadraticCurveTo(cx + s * 0.22, cy + s * 0.08, cx - s * 0.02, cy + s * 0.42);
    ctx.quadraticCurveTo(cx - s * 0.26, cy - s * 0.04, cx - s * 0.58, cy - s * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const bordirWallTile = vilourSignAtlas.addTile(320, 192, (ctx, w, h) => {
    // Olive-gold upper 62% + dark charcoal-green lower 38% (Photo 5)
    ctx.fillStyle = '#a89652';
    ctx.fillRect(0, 0, w, h * 0.64);
    ctx.fillStyle = '#232924';
    ctx.fillRect(0, h * 0.64, w, h * 0.36);
    ctx.beginPath();
    ctx.arc(36, 38, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#232924';
    ctx.fill();
    drawVilourWingV(ctx, 36, 35, 24, '#e5e7eb');
    ctx.fillStyle = '#1f2922';
    ctx.textAlign = 'left';
    ctx.font = '800 13px Arial, sans-serif';
    ctx.fillText('MENERIMA :', 66, 26);
    ctx.font = '900 15px Arial, sans-serif';
    ctx.fillText('BORDIR KOMPUTER', 66, 44);
    ctx.fillText('SATUAN & BANYAK', 66, 62);
    ctx.font = '700 11px Arial, sans-serif';
    ctx.fillText('JL. DIPATIUKUR NO.76A BANDUNG', 22, 86);
    ctx.fillText('TELP. 022 - 2506643', 42, 102);
    // Stylized white embroidery machine silhouette on right (Photo 5)
    ctx.fillStyle = '#d6d3c9';
    ctx.fillRect(216, 28, 72, 46);
    ctx.fillRect(204, 74, 96, 16);
    ctx.fillRect(216, 90, 12, 74);
    ctx.fillRect(276, 90, 12, 74);
    ctx.fillRect(216, 146, 72, 10);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 10px Arial, sans-serif';
    ctx.fillText('0831 7788 9997 - 0817 022 6587', 16, 174);
  });

  const vilourRoundTile = vilourSignAtlas.addTile(192, 192, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2d3338';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 84, 0, Math.PI * 2);
    ctx.stroke();
    drawVilourWingV(ctx, w / 2, 74, 86, '#3b3e40');
    ctx.fillStyle = '#3b3e40';
    ctx.font = '800 28px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('VIL', w / 2 - 14, 134);
    drawVilourSunO(ctx, w / 2, 133, 10);
    ctx.textAlign = 'left';
    ctx.fillText('UR®', w / 2 + 14, 134);
  });

  // Jl. Multatuli East-corner signs (Photos 2, 3, 4, 5) packed into same auto-trimmed atlas (0 extra materials!)
  const elifBillboardTile = vilourSignAtlas.addTile(320, 192, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#dff1fb');
    bg.addColorStop(0.6, '#c4e6f7');
    bg.addColorStop(1, '#a7daf4');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Stacked water bottle silhouettes on left
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.fillRect(22, 34, 34, 134);
    ctx.fillRect(62, 68, 28, 100);
    ctx.fillRect(94, 104, 22, 64);
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(24, 62, 30, 18);
    ctx.fillRect(64, 92, 24, 14);
    // "Elif — AIR MINUM DENGAN MANFAAT"
    ctx.fillStyle = '#0c4a6e';
    ctx.font = 'italic 900 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Elif', 180, 72);
    ctx.font = '800 13px Arial, sans-serif';
    ctx.fillText('AIR MINUM', 180, 104);
    ctx.fillText('DENGAN MANFAAT', 180, 120);
    // Blue benefit pills on right
    ctx.fillStyle = '#1d4ed8';
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect(244, 24 + i * 36, 62, 26);
    }
  });

  const melbourneIdpTile = vilourSignAtlas.addTile(320, 96, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, 0);
    bg.addColorStop(0, '#1e3a8a');
    bg.addColorStop(0.5, '#1d4ed8');
    bg.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(62, 12, 74, 15);
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '700 10px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Info Session with', 66, 23);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 19px Arial, sans-serif';
    ctx.fillText('The University of Melbourne', 62, 46);
    ctx.font = '600 10px Arial, sans-serif';
    ctx.fillText('IDP Bandung  Jl. Gardujati No. 75', 62, 64);
    ctx.font = '800 11px Arial, sans-serif';
    ctx.fillText('Register for FREE', 192, 78);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 18px Arial, sans-serif';
    ctx.fillText('idp', 268, 24);
    ctx.fillRect(280, 56, 26, 26);
  });

  const sambalWallTile = vilourSignAtlas.addTile(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SIAP MENERIMA PESANAN', w / 2 + 8, 22);
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 3;
    ctx.font = '900 20px Arial, sans-serif';
    ctx.strokeText('8.000 BOX/JAM', w / 2 + 8, 48);
    ctx.fillText('8.000 BOX/JAM', w / 2 + 8, 48);
    // Meal box thumbnails along bottom
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(8, 12, 30, 42);
  });

  // Main "Sambal Ndower" crimson-red fascia signboard (Photo 1 & 3)
  const sambalNdowerFasciaTile = vilourSignAtlas.addTile(320, 112, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, 0);
    bg.addColorStop(0, '#a3161a');
    bg.addColorStop(0.5, '#be1e24');
    bg.addColorStop(1, '#991519');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Cobek sambal dish on top-left
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.arc(30, 32, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(32, 30, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(24, 36, 9, 0, Math.PI * 2);
    ctx.fill();
    // Bold yellow cursive "Sambal Ndower" with thick black outline
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'italic 900 40px Georgia, serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#18181b';
    ctx.strokeText('Sambal Ndower', w / 2 + 12, 54);
    ctx.fillStyle = '#e6e84e';
    ctx.fillText('Sambal Ndower', w / 2 + 12, 54);
    // Tagline below
    ctx.fillStyle = '#fef08a';
    ctx.font = '700 10px Arial, sans-serif';
    ctx.fillText('Pedasnya Bikin NGANYUS & NDUNGIS', w / 2 + 48, 92);
  });

  // Minimalist white "coffee bawa" planter-bench fascia (Photo 4)
  const coffeeBawaTile = vilourSignAtlas.addTile(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#e8e7e2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#27272a';
    ctx.font = '700 26px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('coffee bawa', w / 2, h / 2);
  });

  // Roadside "SUSU MURNI GEBOY" pickup banner & "SERPIS RADIATOR / TAMBAL BAN" cart awning (Photo 1 & 4)
  const susuMurniTile = vilourSignAtlas.addTile(192, 64, (ctx, w, h) => {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SUSU MURNI', w / 2, h / 2);
  });

  const tambalBanTile = vilourSignAtlas.addTile(160, 112, (ctx, w) => {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, 46);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 46, w, 66);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SERPIS', w / 2, 20);
    ctx.fillText('RADIATOR', w / 2, 39);
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 17px Arial, sans-serif';
    ctx.fillText('TAMBAL BAN', w / 2, 72);
    ctx.fillText('CABLES', w / 2, 94);
  });

  const placeVilourSign = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    tile: ReturnType<typeof vilourSignAtlas.addTile>,
    rotY = Math.PI / 2
  ) => {
    const m = vilourSignAtlas.createSignMesh(w, h, tile, trackGeo);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    parent.add(m);
    return m;
  };

  // Forecourt light concrete apron + 2 slim curb stanchion posts w/ rope-chain (Photos 8 & 9)
  addBox(vilour, 8.8, 0.1, 19.0, -4.4, -0.05, -32.0, concreteFloorMat);
  // Blender export in ITHB row space. Copy into owned buffers before terrain deformation.
  function addBlenderFacade(parent: THREE.Group, name: string, mesh: typeof vilourMesh, url: string) {
    const frontage = trackGeo(new THREE.BufferGeometry());
    frontage.setAttribute('position', new THREE.Float32BufferAttribute(mesh.pos, 3));
    frontage.scale(0.001, 0.001, 0.001);
    frontage.setAttribute('uv', new THREE.Float32BufferAttribute(mesh.uv.map(v => v / 1024), 2));
    frontage.setIndex(mesh.indices);
    frontage.computeVertexNormals();
    const atlas = typeof document === 'undefined' ? null :
      trackTex(new THREE.TextureLoader().load(url));
    if (atlas) {
      atlas.colorSpace = THREE.SRGBColorSpace;
      atlas.anisotropy = 4;
    }
    const facade = new THREE.Mesh(frontage, trackMat(new THREE.MeshStandardMaterial({
      map: atlas, roughness: 0.77,
    })));
    facade.name = name;
    facade.castShadow = facade.receiveShadow = true;
    parent.add(facade);
  }
  addBlenderFacade(vilour, 'VilourSalon76A', vilourMesh, new URL('./vilour.png', import.meta.url).href);
  for (let i = 0; i < 10; i++) {
    addCyl(vilour, 0.14, 0.12, 0.09, 8, -4.69, 6.35, -23.49 - 1.89 * i, whiteTrimMat);
  }

  // South boundary wall + olive-gold "MENERIMA: BORDIR KOMPUTER" board facing North (+Z) into forecourt (Photo 5 & 9)
  addBox(vilour, 4.4, 2.45, 0.24, -4.2, 1.22, -41.25, vilourRedBrickMat);
  placeVilourSign(vilour, 2.85, 1.72, -4.15, 1.62, -41.1, bordirWallTile, 0);

  // Round projecting white "VILOUR®" lightbox disc on black tubular L-bracket frame beside South brick pillar (Photo 6 & 9)
  addBox(vilour, 0.82, 2.65, 0.82, -1.65, 1.32, -41.25, vilourRedBrickMat, true);
  addCyl(vilour, 0.045, 0.045, 4.1, 10, -1.65, 2.05, -40.75, darkSteelMat);
  addBox(vilour, 1.35, 0.07, 0.07, -1.05, 4.02, -40.75, darkSteelMat);
  const vilourDiscBody = addCyl(vilour, 0.64, 0.64, 0.18, 20, -1.05, 3.3, -40.75, whiteTrimMat);
  vilourDiscBody.rotation.x = Math.PI / 2;
  placeVilourSign(vilour, 1.18, 1.18, -1.05, 3.3, -40.65, vilourRoundTile, 0);
  placeVilourSign(vilour, 1.18, 1.18, -1.05, 3.3, -40.85, vilourRoundTile, Math.PI);
  addShadeTree(vilour, -1.35, -41.55, 0.65);

  vilourSignAtlas.finalize();
  zone2.add(vilour);

  // 4B. 1:1 PERTIGAAN JL. MULTATULI EAST-SIDE CORNERS (directly across from Vilour 76A, Photos 2, 3, 4, 5)
  const multatuliCorners = new THREE.Group();
  multatuliCorners.name = 'JlMultatuliEastCorners';
  // North corner of Jl. Multatuli (localZ = -22.8 .. -25.8, localX = +16.4 .. +25.0): stone retaining wall + manicured tall green hedge
  const northCornerHedge = new THREE.Group();
  northCornerHedge.name = 'MultatuliNorthCornerHedgeFallback';
  multatuliCorners.add(northCornerHedge);
  addBox(northCornerHedge, 8.2, 0.72, 0.45, 20.6, 0.36, -25.4, concreteFloorMat, true);
  addBox(northCornerHedge, 8.0, 1.45, 0.65, 20.6, 1.42, -25.2, leafDarkMat, true);
  addBox(northCornerHedge, 0.45, 0.72, 3.2, 16.6, 0.36, -24.0, concreteFloorMat, true);
  addBox(northCornerHedge, 0.65, 1.45, 3.0, 16.75, 1.42, -24.0, leafDarkMat, true);

  // Overhead blue "The University of Melbourne / IDP Bandung" banner spanning Jl. Multatuli mouth (Photos 2, 3, 4)
  addCyl(multatuliCorners, 0.08, 0.1, 6.2, 10, 21.4, 3.1, -25.5, darkSteelMat);
  addCyl(multatuliCorners, 0.08, 0.1, 6.2, 10, 21.4, 3.1, -34.0, darkSteelMat);
  placeVilourSign(multatuliCorners, 6.4, 1.55, 21.4, 5.15, -29.75, melbourneIdpTile, -Math.PI / 2);
  placeVilourSign(multatuliCorners, 6.4, 1.55, 21.46, 5.15, -29.75, melbourneIdpTile, Math.PI / 2);

  // South corner of Jl. Multatuli (localZ = -34.2 .. -44.2, localX = +16.4 .. +26.5):
  // Prominent white/cyan "Elif AIR MINUM" billboard on twin dark-steel posts + stone sphere bollard (Photos 2, 4, 5)
  const elifSphere = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 12, 10)), concreteFloorMat);
  elifSphere.position.set(16.65, 0.28, -34.6);
  multatuliCorners.add(elifSphere);
  addCyl(multatuliCorners, 0.08, 0.09, 4.9, 10, 17.15, 2.45, -35.6, darkSteelMat);
  addCyl(multatuliCorners, 0.08, 0.09, 4.9, 10, 17.15, 2.45, -38.4, darkSteelMat);
  addBox(multatuliCorners, 0.28, 2.35, 4.25, 17.1, 3.65, -37.0, silverAlumMat, true);
  placeVilourSign(multatuliCorners, 4.1, 2.2, 16.95, 3.65, -37.0, elifBillboardTile, -Math.PI / 2);
  placeVilourSign(multatuliCorners, 4.1, 2.2, 17.25, 3.65, -37.0, elifBillboardTile, Math.PI / 2);

  const ndower = new THREE.Group();
  ndower.name = 'SambalNdowerMultatuli';
  const ndowerFallback = new THREE.Group();
  ndowerFallback.name = 'SambalNdowerFallback';
  ndowerFallback.position.z = -(ndowerChainage - 40.05);
  ndower.add(ndowerFallback);
  multatuliCorners.add(ndower);
  // Lightweight fallback when the GLB is unavailable.
  // Left/South wing: red fascia signboard "Sambal Ndower" + crimson rolling shutter over brick plinth
  addBox(ndowerFallback, 7.6, 3.25, 11.4, 22.4, 1.62, -40.6, redAwningMat, true);
  // Crimson rolling shutter bay + lower brick plinth (South side of entrance, Photo 1)
  addBox(ndowerFallback, 0.22, 1.1, 4.6, 18.58, 0.55, -43.4, vilourRedBrickMat);
  addBox(ndowerFallback, 0.16, 1.55, 4.6, 18.56, 1.85, -43.4, redAwningMat);
  // Large crimson-red "Sambal Ndower" fascia board above shutter bay (Photos 1 & 3)
  addBox(ndowerFallback, 0.2, 1.5, 5.2, 18.48, 3.35, -43.2, redAwningMat, true);
  placeVilourSign(ndowerFallback, 5.05, 1.38, 18.36, 3.35, -43.2, sambalNdowerFasciaTile, -Math.PI / 2);

  // Center steep dark-wood triangular gable entrance porch + black double glass doors (Photo 1 & 2)
  addBox(ndowerFallback, 0.16, 2.55, 1.85, 18.52, 1.32, -39.5, shopGlassMat);
  for (const dz of [-40.42, -39.5, -38.58]) {
    addBox(ndowerFallback, 0.2, 2.58, 0.08, 18.48, 1.32, dz, darkSteelMat);
  }
  const ndowerGableShape = new THREE.Shape();
  ndowerGableShape.moveTo(-1.35, 0);
  ndowerGableShape.lineTo(1.35, 0);
  ndowerGableShape.lineTo(0, 1.48);
  ndowerGableShape.closePath();
  const ndowerGableGeo = trackGeo(new THREE.ExtrudeGeometry(ndowerGableShape, { depth: 1.45, bevelEnabled: false }));
  ndowerGableGeo.rotateY(-Math.PI / 2);
  const ndowerGableMesh = new THREE.Mesh(ndowerGableGeo, darkWoodMat);
  ndowerGableMesh.position.set(19.05, 2.75, -39.5);
  ndowerGableMesh.castShadow = true;
  ndowerFallback.add(ndowerGableMesh);

  // North/Right corner dining glass pavilion w/ red steel mullions & "SIAP MENERIMA PESANAN 8.000 BOX/JAM" banner (Photo 1 & 2)
  addBox(ndowerFallback, 0.16, 2.65, 3.85, 18.54, 1.45, -36.8, shopGlassMat);
  for (const mz of [-38.45, -37.2, -35.95, -34.9]) {
    addBox(ndowerFallback, 0.2, 2.7, 0.08, 18.48, 1.45, mz, redAwningMat);
  }
  addBox(ndowerFallback, 0.24, 0.12, 4.1, 18.46, 2.82, -36.8, redAwningMat);
  placeVilourSign(ndowerFallback, 3.85, 0.86, 18.38, 0.72, -36.8, sambalWallTile, -Math.PI / 2);

  // Dark weathered brown hipped roof over Sambal Ndower (Photos 1 & 2)
  const restRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(8.4, 2.35, 4)), darkWoodMat);
  restRoof.rotation.y = Math.PI / 4;
  restRoof.scale.set(0.95, 1.0, 1.32);
  restRoof.position.set(22.2, 4.35, -40.2);
  restRoof.castShadow = true;
  ndowerFallback.add(restRoof);

  const coffeeBawa = new THREE.Group();
  coffeeBawa.name = 'CoffeeBawa';
  coffeeBawa.position.z = -coffeeBawaOffset;
  multatuliCorners.add(coffeeBawa);
  // 1:1 Minimalist White Heritage Cafe "coffee bawa" immediately South of Sambal Ndower (localZ = -46.4 .. -55.0, Photo 4)
  addBox(coffeeBawa, 8.2, 0.08, 8.8, 20.6, -0.02, -50.6, concreteFloorMat);
  addBox(coffeeBawa, 6.8, 3.1, 8.4, 23.4, 1.55, -50.6, whiteWallMat, true);
  addBox(coffeeBawa, 0.16, 2.5, 6.8, 19.98, 1.35, -50.6, shopGlassMat);
  // Crisp white veranda fascia & slender round white columns (Photo 4)
  addBox(coffeeBawa, 2.6, 0.26, 8.6, 19.2, 3.05, -50.6, whiteTrimMat, true);
  for (const cz of [-46.8, -49.3, -51.9, -54.4]) {
    addCyl(coffeeBawa, 0.08, 0.08, 2.95, 10, 18.05, 1.48, cz, whiteTrimMat);
  }
  // Low white concrete planter bench w/ crisp black "coffee bawa" typography
  addBox(coffeeBawa, 0.55, 0.56, 7.6, 18.2, 0.28, -50.6, whiteTrimMat);
  placeVilourSign(coffeeBawa, 2.8, 0.52, 17.91, 0.3, -50.6, coffeeBawaTile, -Math.PI / 2);
  // Warm terracotta pitched roof over coffee bawa (Photo 4)
  const cbRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(6.8, 2.25, 4)), copperMat);
  cbRoof.rotation.y = Math.PI / 4;
  cbRoof.scale.set(0.95, 1.0, 1.25);
  cbRoof.position.set(22.4, 4.25, -50.6);
  cbRoof.castShadow = true;
  coffeeBawa.add(cbRoof);

  // Roadside "SUSU MURNI" parked box-pickup (Photo 1 & 4) & "SERPIS RADIATOR / TAMBAL BAN" cart (Photo 4)
  addBox(multatuliCorners, 1.45, 1.35, 2.35, 16.25, 1.08, -42.6, whiteWallMat, true);
  addBox(multatuliCorners, 1.38, 1.1, 1.15, 16.25, 0.92, -40.9, darkSteelMat);
  placeVilourSign(multatuliCorners, 2.2, 0.68, 15.51, 1.02, -42.6, susuMurniTile, -Math.PI / 2);
  // Small blue/yellow Tambal Ban cart + stone bollard at Sambal Ndower / coffee bawa border (Photo 4)
  addBox(multatuliCorners, 0.82, 0.95, 1.25, 16.45, 0.55, -46.8 - coffeeBawaOffset, whiteTileMat);
  placeVilourSign(multatuliCorners, 1.2, 0.82, 16.03, 1.22, -46.8 - coffeeBawaOffset, tambalBanTile, -Math.PI / 2);
  const cbSphere = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 12, 10)), concreteFloorMat);
  cbSphere.position.set(16.65, 0.28, -45.5);
  multatuliCorners.add(cbSphere);

  addShadeTree(multatuliCorners, 17.2, -35.8, 0.92);
  addShadeTree(multatuliCorners, 17.3, -46.0, 0.94);
  zone2.add(multatuliCorners);
  // Bright orange Suzuki Ignis-style GLB drivable hatchback + 2 parked scooters (Photos 7 & 8!)
  addCarSlot(zone2, -3.15, -39.1, -Math.PI / 2 + 0.08, 'HATCHBACK', 0xd9481e, 3.75);
  addBikeSlot(zone2, -4.55, -25.4, -Math.PI / 2 + 0.35, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(zone2, -4.45, -28.0, -Math.PI / 2 + 0.28, 'MATIC', 0x27272a, -0.07);

  // 5. APOTEK NUSA INDAH + GOKIL ZONE PS4-PS5 + MAKARONI NGEHE (localZ: -41.5 .. -56.5, Photos 8-10)
  const makaroni = new THREE.Group();
  makaroni.name = 'ApotekGokilMakaroniNgehe';
  addBox(makaroni, 8.8, 0.1, 15.0, -4.4, -0.05, -49.0, concreteFloorMat);
  addBox(makaroni, 4.6, 0.12, 4.4, -3.2, 0.02, -44.2, whiteTileMat);
  addBlenderFacade(makaroni, 'GokilApotek76', gokilMesh, new URL('./gokil.png', import.meta.url).href);

  const apotikOldMat = makeBannerMat(
    384,
    192,
    (ctx, w, h) => {
      ctx.fillStyle = '#e7e5e4';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#7c2d12';
      ctx.font = '900 44px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('APOTIK', w / 2, 62);
      ctx.fillStyle = '#334155';
      ctx.font = '700 26px Arial, sans-serif';
      ctx.fillText('PHARMACY', w / 2, 102);
      ctx.fillStyle = '#7c2d12';
      ctx.font = '900 38px Georgia, serif';
      ctx.fillText('NUSA INDAH', w / 2, 152);
    },
    { doubleSide: true }
  );
  addBox(makaroni, 2.4, 1.35, 0.16, -2.55, 4.35, -42.2, rustedTinMat);
  addSignPlane(makaroni, 2.32, 1.28, -2.55, 4.35, -42.1, apotikOldMat, 0);
  addSignPlane(makaroni, 2.32, 1.28, -2.55, 4.35, -42.3, apotikOldMat, Math.PI);
  const oskadonMat = makeBannerMat(768, 384, (ctx, w, h) => {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, h * 0.8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, h * 0.8, w, h * 0.2);
    ctx.fillStyle = '#fde047';
    ctx.font = 'italic 900 44px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Oskadon Pancen Oye!', w / 2, 72);
    // 3 colorful blister-box product illustrations
    const boxColors = ['#2563eb', '#dc2626', '#16a34a'];
    for (let i = 0; i < 3; i += 1) {
      const bx = 92 + i * 185;
      ctx.fillStyle = boxColors[i];
      ctx.fillRect(bx, 114, 144, 152);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.strokeRect(bx, 114, 144, 152);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 22px Arial, sans-serif';
      ctx.fillText('OSKADON', bx + 72, 194);
    }
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 40px Arial, sans-serif';
    ctx.fillText('APOTEK NUSA INDAH', w / 2, 358);
  });
  addBox(makaroni, 3.6, 1.55, 0.18, -4.1, 3.1, -43.5, darkSteelMat);
  addSignPlane(makaroni, 3.52, 1.48, -4.1, 3.1, -43.4, oskadonMat, 0);
  addBox(makaroni, 3.4, 0.85, 0.18, -4.1, 1.9, -43.55, redAwningMat);
  const makaroniMat = makeBannerMat(768, 320, (ctx, w, h) => {
    ctx.fillStyle = '#c81e1e';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 18) {
      ctx.fillStyle = x % 36 === 0 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, 0, 8, h);
    }
    // Cute twin white chef-hat mascot faces on left
    for (const mx of [94, 172]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(mx, 124, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(mx - 26, 124, 52, 28);
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(mx, 186, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(mx - 12, 180, 5, 0, Math.PI * 2);
      ctx.arc(mx + 12, 180, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(mx, 190, 14, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 74px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Makaroni Ngehe', w * 0.64, 186);
  });
  // Right curb tall red Makaroni Ngehe mascot pole lightbox + dark-blue "PS5 GOKIL ZONE BUKA 24 JAM" sign (Photo 10 right)
  addCyl(makaroni, 0.06, 0.08, 5.1, 8, -2.2, 2.55, -56.1, redAwningMat, true);
  addBox(makaroni, 0.22, 1.55, 1.05, -2.2, 4.75, -56.1, redAwningMat, true);
  addSignPlane(makaroni, 0.98, 1.46, -2.07, 4.75, -56.1, makaroniMat);
  const ps5SignMat = makeBannerMat(
    192,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(0, 0, w, h * 0.72);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 56px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PS5', w / 2, 102);
      ctx.font = '700 22px Arial, sans-serif';
      ctx.fillText('GOKIL ZONE', w / 2, 152);
      ctx.fillStyle = '#111827';
      ctx.font = '900 24px Arial, sans-serif';
      ctx.fillText('BUKA 24 JAM', w / 2, 232);
    },
    { doubleSide: true }
  );
  addBox(makaroni, 1.05, 1.35, 0.16, -3.55, 4.15, -56.3, blueSignMat);
  addSignPlane(makaroni, 0.98, 1.28, -3.55, 4.15, -56.2, ps5SignMat, 0);
  zone2.add(makaroni);

  // 5 GLB Parked Scooters in front of Apotek Nusa Indah, Gokil Zone & Makaroni Ngehe (Photos 9 & 10!)
  addBikeSlot(zone2, -2.7, -43.5, -Math.PI / 2 + 0.35, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(zone2, -2.9, -45.2, -Math.PI / 2 + 0.22, 'MATIC', 0x991b1b, -0.07);
  addBikeSlot(zone2, -2.7, -47.9, -Math.PI / 2 + 0.12, 'STREET', 0x475569, 0.08);
  addBikeSlot(zone2, -2.9, -51.6, -Math.PI / 2 + 0.08, 'MATIC', 0x0f172a, 0.08);
  addBikeSlot(zone2, -2.8, -53.8, -Math.PI / 2 + 0.14, 'STREET', 0xdc2626, -0.07);

  const cullZones: NorthToBetuahCullZone[] = [
    { group: zone1, minZ: -399.0, maxZ: -368.0, name: 'IthbEndToIndomaretRow' },
    { group: zone2, minZ: -433.0, maxZ: -394.0, name: 'VilourToMakaroniNgeheRow' },
  ];

  let disposed = false;
  const assetsReady = options.loadExternalModels ? (async () => {
    const model = new THREE.Group();
    model.name = 'Sambal-Ndower.glb';
    model.position.set(ndowerDepth, 0, -ndowerChainage);
    model.rotation.y = -Math.PI / 2;
    try {
      await loadDuBuilding(model, 'Sambal-Ndower.glb', {
        disposed: () => disposed, trackGeo, trackMat, trackTex, streetDetail: options.streetDetail,
      });
      if (disposed) return;
      ndower.add(model);
      model.updateWorldMatrix(true, true);
      for (const geometry of applyBandungElevationToObject(model)) trackGeo(geometry);
      ndowerFallback.visible = false;
    } catch (error) {
      model.removeFromParent();
      if (!disposed) console.warn('Keeping Sambal Ndower fallback', error);
    }
  })() : Promise.resolve();

  const dispose = () => {
    disposed = true;
    indomaret80Result.dispose();
    vilourSignAtlas.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, carSlots, bikeSlots, cullZones, northCornerHedge, ndower, assetsReady, dispose };
}
