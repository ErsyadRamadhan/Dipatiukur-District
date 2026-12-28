import { createBranchSpray, treeFoliage } from './TreeAssets';
import * as THREE from 'three';
import { buildKiosKiriIthbModel } from './KiosKiriIthbModel';
import { ITHB_NORTH_ROW } from './kiosKiriIthbLayout';
import type {
  NorthToBetuahBikeSlot,
  NorthToBetuahCarSlot,
  NorthToBetuahCullZone,
} from './DipatiUkurNorthToBetuahBuilder';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import { buildAkhbarToGadaiZone } from './AkhbarToGadaiRowBuilder';
import { buildIthbNeoclassicalMain } from './IthbNeoclassicalBuilder';
import { buildIthbGreenGlassTower } from './IthbGlassTowerBuilder';

export interface AkhbarToIthbHandle {
  group: THREE.Group;
  carSlots: NorthToBetuahCarSlot[];
  bikeSlots: NorthToBetuahBikeSlot[];
  cullZones: NorthToBetuahCullZone[];
  dispose: () => void;
}

const BRAND_URLS = {
  tokoPlastik86: '/textures/unikom/brands/toko_plastik_du86_banner.jpg',
} as const;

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
 * 1:1 Photo-faithful Jl. Dipati Ukur building strip continuing South (-Z) right from Akhbar Digital Printing
 * (world z = -252.8) all the way through Institut Teknologi Harapan Bangsa (ITHB) & Kampus Harapan Bangsa
 * (world z = -370.5, immediately North of Jl. Multatuli).
 *
 * Mounted directly in WORLD SPACE (zero DIPATI_UKUR_SHIFT_X offset) in 3 distance-culled static-batched zones:
 *  1. AkhbarToGadaiRow (z = -252.8 .. -282.0): Dokter Gigi -> Baso Aci Tulang Muda -> Es Teler 88 -> Gadai Elektronik
 *     (built by AkhbarToGadaiRowBuilder.ts)
 *  2. OxvaToPecenonganRow (z = -282.0 .. -318.0): Toko Plastik DU 86 / OXVA -> Toko Setia -> Warteg DU Bahari -> Martabak Mertua -> Warung Disny -> Martabak Pecenongan 78
 *  3. IthbCampusComplex (z = -318.0 .. -370.5): ITHB Neoclassical Main Building + ATM BCA + Kampus Harapan Bangsa Green-Glass Tower
 */
export function buildAkhbarToIthbRow(options: {
  groundY: number;
  renderer?: THREE.WebGLRenderer;
}): AkhbarToIthbHandle {
  const SW_Y = options.groundY;
  const row = ITHB_NORTH_ROW;
  const group = new THREE.Group();
  group.name = 'DipatiUkurAkhbarToIthbRow';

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

  const texLoader = typeof window !== 'undefined' && typeof Image !== 'undefined' ? new THREE.TextureLoader() : null;
  const makeImgBannerMat = (
    url: string,
    w: number,
    h: number,
    drawFallback: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    opts?: { roughness?: number; doubleSide?: boolean }
  ): THREE.MeshStandardMaterial => {
    const mat = makeBannerMat(w, h, drawFallback, opts);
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
          loaded.needsUpdate = true;
          trackTex(loaded);
          mat.map = loaded;
          mat.needsUpdate = true;
        },
        undefined,
        () => {
          // Keep crisp canvas fallback if image fails to load
        }
      );
    }
    return mat;
  };

  // =========================================================================
  // SHARED ARCHITECTURAL & PROCEDURAL MATERIALS
  // =========================================================================
  const whiteWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeae7e0, roughness: 0.84 }));
  const concreteApronMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8b8f94, roughness: 0.9 }));
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.56, metalness: 0.44 }));
  const whiteTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.46, metalness: 0.14 }));
  const oliveBinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5f6b45, roughness: 0.7 }));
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

  // Helper: roadside shade tree
  const addShadeTree = (parent: THREE.Object3D, x: number, z: number, scale = 1.0) => {
    addCyl(parent, 0.2 * scale, 0.3 * scale, 3.6 * scale, 7, x, 1.8 * scale, z, trunkMat, true);
    const c1 = new THREE.Mesh(trackGeo(createBranchSpray(2 * 1.7 * scale)), treeFoliage(leafDarkMat));
    c1.position.set(x, 4.3 * scale, z);
    c1.scale.set(1.15, 0.85, 1.15);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(trackGeo(createBranchSpray(2 * 1.35 * scale)), treeFoliage(leafMidMat));
    c2.position.set(x + 0.55 * scale, 4.9 * scale, z - 0.35 * scale);
    parent.add(c1, c2);
  };

  // Helper: GLB vehicle slots
  const carSlots: NorthToBetuahCarSlot[] = [];
  const bikeSlots: NorthToBetuahBikeSlot[] = [];

  const addCarSlot = (
    zoneGroup: THREE.Group,
    x: number,
    z: number,
    rotY: number,
    variant: OpenSourceCarVariant,
    bodyHex: number,
    targetLength = 4.45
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
  // ZONE 1: AKHBAR TO GADAI ELEKTRONIK (world z = -252.8 .. -282.0, straight)
  // Photo-matched rebuild lives in AkhbarToGadaiRowBuilder.ts (plan + colliders: akhbarToGadaiLayout.ts)
  // =========================================================================
  const akhbarToGadai = buildAkhbarToGadaiZone({ groundY: SW_Y });
  const zone1 = akhbarToGadai.group;
  group.add(zone1);
  bikeSlots.push(...akhbarToGadai.bikeSlots);

  // =========================================================================
  // ZONE 2: TOKO PLASTIK DU 86 / OXVA TO MARTABAK PECENONGAN 78 (s = 0 .. -36.0)
  // Aligned 1:1 with dipati-ukur-south (DU_BETUAH_S -> DU_MULTATULI)
  // =========================================================================
  const zone2 = new THREE.Group();
  zone2.name = 'OxvaToPecenonganRow';
  zone2.position.set(row.x, SW_Y, row.z);
  zone2.rotation.y = row.yaw;
  group.add(zone2);

  // Continuous paving apron along Zone 2 (localZ: 0 .. -36.0)
  addBox(zone2, 9.0, 0.1, 36.0, -4.5, -0.05, -18.0, concreteApronMat);

  // 5. TOKO PLASTIK DU 86 (L1 left) + OXVA VAPING REIMAGINED (L1 right + L2) (localZ: 0.0 .. -10.5, Photos 5 & 6)
  const oxvaPlastik = new THREE.Group();
  oxvaPlastik.name = 'TokoPlastikOxva';
  addBox(oxvaPlastik, 7.8, 7.6, 10.4, -8.2, 3.8, -5.25, whiteWallMat, true);
  addBox(oxvaPlastik, 8.8, 0.35, 10.5, -7.8, 7.72, -5.25, darkSteelMat);
  // Left bay: L2 awning canopy + white steel exterior stairs + red DISEWAKAN banner + Toko Plastik DU 86
  addBox(oxvaPlastik, 4.4, 0.16, 4.8, -3.2, 6.4, -2.4, darkSteelMat, true);
  addBox(oxvaPlastik, 0.12, 3.6, 0.12, -1.25, 4.6, -0.4, whiteTrimMat);
  addBox(oxvaPlastik, 0.12, 3.6, 0.12, -1.25, 4.6, -4.4, whiteTrimMat);
  addBox(oxvaPlastik, 2.4, 1.05, 4.6, -2.2, 3.4, -2.4, whiteTrimMat);
  // Red "DISEWAKAN HUB: 0812 2122 5475" banner
  const disewakanMat = makeBannerMat(384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 48px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DISEWAKAN', w / 2, 66);
    ctx.font = '700 28px Arial, sans-serif';
    ctx.fillText('HUB:', w / 2, 112);
    ctx.font = '900 34px Arial, sans-serif';
    ctx.fillText('0812 2122 5475', w / 2, 162);
  });
  addSignPlane(oxvaPlastik, 2.9, 1.35, -1.16, 4.75, -1.8, disewakanMat);
  // Vertical "TOKO PLASTIK DU 86 WE ARE OPEN" banner on front stone pillar
  const plastikMat = makeImgBannerMat(BRAND_URLS.tokoPlastik86, 256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = '900 34px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TOKO', w / 2, 58);
    ctx.fillText('PLASTIK', w / 2, 98);
    ctx.fillText('DU 86', w / 2, 138);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(22, 165, w - 44, 64);
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '900 26px Arial, sans-serif';
    ctx.fillText('WE ARE OPEN', w / 2, 206);
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, h - 54, w, 54);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillText('Jl. Dipatiukur No. 86', w / 2, h - 22);
  });
  addBox(oxvaPlastik, 0.12, 2.25, 1.45, -1.05, 1.15, -1.25, whiteTrimMat, true);
  addSignPlane(oxvaPlastik, 1.4, 2.18, -0.97, 1.15, -1.25, plastikMat);
  // Glass display counter inside Toko Plastik
  addBox(oxvaPlastik, 0.85, 1.25, 2.6, -4.1, 0.65, -3.5, shopGlassMat);
  addSignPlane(oxvaPlastik, 2.4, 0.72, -3.6, 2.85, -3.5, plastikMat);
  // Right bay: HUGE matte-black 2-story "OXVA VAPING REIMAGINED" billboard + red/black "OXVA | OX PASSION" fascia
  const oxvaMainMat = makeBannerMat(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#1c1e21';
    ctx.fillRect(0, 0, w, h);
    ctx.font = '900 116px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f1f5f9';
    ctx.fillText('O', 110, 160);
    ctx.fillStyle = '#e11d48';
    ctx.fillText('X', 214, 160);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillText('V', 318, 160);
    ctx.fillText('A', 412, 160);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 32px Arial, sans-serif';
    ctx.fillText('VAPING REIMAGINED', w / 2, 226);
  });
  addBox(oxvaPlastik, 0.35, 3.65, 5.4, -3.5, 5.85, -7.6, darkSteelMat, true);
  addSignPlane(oxvaPlastik, 5.28, 3.55, -3.3, 5.85, -7.6, oxvaMainMat);
  const oxvaLowerMat = makeBannerMat(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(0, 0, w * 0.62, h);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(w * 0.62, 0, w * 0.38, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OXVA', w * 0.31, 82);
    ctx.font = '800 34px Arial, sans-serif';
    ctx.fillText('OX', w * 0.81, 56);
    ctx.font = '700 24px Arial, sans-serif';
    ctx.fillText('PASSION', w * 0.81, 96);
  });
  addBox(oxvaPlastik, 0.3, 1.15, 5.4, -3.35, 3.45, -7.6, darkSteelMat, true);
  addSignPlane(oxvaPlastik, 5.3, 1.08, -3.18, 3.45, -7.6, oxvaLowerMat);
  // White-framed vape store glass doors + white brick right party wall + olive bin
  addBox(oxvaPlastik, 0.14, 2.75, 4.4, -4.15, 1.4, -7.4, shopGlassMat);
  for (const gz of [-5.4, -6.7, -8.0, -9.3]) {
    addBox(oxvaPlastik, 0.16, 2.8, 0.1, -4.1, 1.4, gz, whiteTrimMat);
  }
  addBox(oxvaPlastik, 4.2, 2.8, 0.28, -2.5, 1.4, -10.35, whiteWallMat);
  addBox(oxvaPlastik, 0.56, 0.88, 0.56, -1.35, 0.44, -9.8, oliveBinMat);
  zone2.add(oxvaPlastik);
  addBikeSlot(zone2, -2.35, -6.2, -Math.PI / 2 + 0.14, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(zone2, -2.35, -7.6, -Math.PI / 2 - 0.12, 'MAXI', 0x0f172a, -0.07);

  const kiosks = buildKiosKiriIthbModel(typeof WebGLRenderingContext !== 'undefined');
  zone2.add(kiosks.group);
  addShadeTree(zone2, -1.25, -35.3, 1.2);
  addBikeSlot(zone2, -1.45, -11.55, -Math.PI / 2 + 0.24, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(zone2, -1.45, -15.65, -Math.PI / 2 - 0.1, 'SCOOPY_RETRO', 0x334155, -0.07);
  addBikeSlot(zone2, -1.45, -21.8, -Math.PI / 2 + 0.35, 'STREET', 0x1e3a8a, 0.08);
  addBikeSlot(zone2, -1.45, -23.1, -Math.PI / 2 + 0.25, 'STREET', 0xf8fafc, -0.07);
  addBikeSlot(zone2, -1.4, -27.8, -Math.PI / 2 + 0.3, 'MATIC', 0x991b1b, 0.08);
  addBikeSlot(zone2, -1.45, -34.4, -Math.PI / 2 + 0.18, 'MATIC', 0x18181b, 0.08);

  // =========================================================================
  // ZONE 3: INSTITUT TEKNOLOGI HARAPAN BANGSA (ITHB) & KAMPUS HARAPAN BANGSA
  // Aligned 1:1 with dipati-ukur-south (localZ: -36.0 .. -88.0)
  // =========================================================================
  const zone3 = new THREE.Group();
  zone3.name = 'IthbCampusComplex';
  zone3.position.set(row.x, SW_Y, row.z);
  zone3.rotation.y = row.yaw;
  group.add(zone3);

  // 11. 1:1 ITHB Neoclassical Main Building + Diamond-Grid Stone Forecourt + ATM BCA + Pos Security + Basement Ramp
  const ithbMainResult = buildIthbNeoclassicalMain(options.renderer);
  zone3.add(ithbMainResult.group);

  // 12. 1:1 Kampus Harapan Bangsa Modern Green-Glass Tower + 4 Tilted Navy Pylons + Flagpole + Veritas Monument
  const ithbGlassResult = buildIthbGreenGlassTower(options.renderer);
  zone3.add(ithbGlassResult.group);

  // 7 GLB Drivable Parked Cars across ITHB's diamond-paved front parking forecourt
  // Kept strictly clear of the 4 tilted navy pylons (localX = -0.75, localZ = -52.5/-62.5/-73.0/-81.5),
  // Pos Security (-65.8..-67.8), basement ramp (-66.95), portico columns, cones, and flagpole (-83.8)
  addCarSlot(zone3, -3.15, -40.2, -Math.PI / 2 - 0.12, 'MPV', 0xcbd5e1, 4.45);
  addCarSlot(zone3, -2.75, -43.2, -Math.PI / 2 - 0.08, 'HATCHBACK', 0x94a3b8, 3.85);
  addCarSlot(zone3, -2.85, -46.2, -Math.PI / 2 + 0.06, 'MPV', 0xf8fafc, 4.35);
  addCarSlot(zone3, -2.05, -56.0, 0.04, 'SUV', 0x18181b, 4.4);
  addCarSlot(zone3, -3.25, -60.5, -Math.PI / 2 + 0.1, 'SEDAN', 0xb0b8c1, 4.35);
  addCarSlot(zone3, -2.1, -75.4, -0.04, 'SUV', 0x334155, 4.35);
  addCarSlot(zone3, -2.15, -80.5, 0.05, 'SEDAN', 0xe2e8f0, 4.2);

  // 4 GLB Parked Scooters neatly beside/in front of Pos Security (Photo 10)
  // Directly parented to zone3 so batchBikeSlotsUnder batches them cleanly
  addBikeSlot(zone3, -1.55, -65.05, -Math.PI / 2 + 0.2, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(zone3, -1.55, -65.85, -Math.PI / 2 + 0.14, 'MAXI', 0x0f172a, -0.07);
  addBikeSlot(zone3, -2.55, -64.55, Math.PI + 0.12, 'SCOOPY_RETRO', 0x991b1b, 0.08);
  addBikeSlot(zone3, -3.35, -64.55, Math.PI - 0.08, 'MATIC', 0x334155, -0.07);

  const cullZones: NorthToBetuahCullZone[] = [
    { group: zone1, minZ: -283.0, maxZ: -252.0, name: 'AkhbarToGadaiRow' },
    { group: zone2, minZ: -319.0, maxZ: -281.5, name: 'OxvaToPecenonganRow' },
    { group: zone3, minZ: -371.5, maxZ: -317.5, name: 'IthbCampusComplex' },
  ];

  const dispose = () => {
    disposed = true;
    kiosks.dispose();
    akhbarToGadai.dispose();
    ithbMainResult.dispose();
    ithbGlassResult.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, carSlots, bikeSlots, cullZones, dispose };
}
