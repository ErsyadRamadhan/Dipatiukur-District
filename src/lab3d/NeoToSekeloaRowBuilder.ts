import { loadDuBuilding } from './loadDuBuilding';
import { applyBandungElevationToObject } from './bandungElevationProfile';
import type { StreetSurfaceDetail } from './DagoSurfaceDetail';
import { createTreeCrown, createTreeMaterial } from './TreeAssets';
import { islandEdge, islandRise, sekeloaPoint, SEKELOA_YAW } from './sekeloaJunctionLayout';
import * as THREE from 'three';
import type {
  NorthToBetuahBikeSlot,
  NorthToBetuahCarSlot,
  NorthToBetuahCullZone,
} from './DipatiUkurNorthToBetuahBuilder';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';

export interface NeoToSekeloaHandle {
  group: THREE.Group;
  carSlots: NorthToBetuahCarSlot[];
  bikeSlots: NorthToBetuahBikeSlot[];
  cullZones: NorthToBetuahCullZone[];
  steak: THREE.Group;
  assetsReady: Promise<void>;
  dispose: () => void;
}

// Exact alignment along DU_MULTATULI (-34.16, -375.72) -> DU_SEKELOA (-71.74, -524.74)
const DU_SEKELOA_ROT_Y = 0.24704;
const ROW_ORIGIN_X = -42.5;
const ROW_ORIGIN_Z = -373.62;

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
 * 1:1 Photo-faithful Jl. Dipati Ukur continuation right of Hotel NEO Dipatiukur all the way to Jl. Sekeloa:
 *  1. ZeroScaleRuko (-104.5 .. -111.5): Raw silver corrugated steel 2-story ruko + graffiti shutters + No Parking sign
 *  2. PasteurTransGlassArcade (-111.5 .. -136.0): Sleek dark-blue glass 2-story arcade housing Maujual, Bubble Pop Laundry,
 *     Sincere Cake & Dessert Cafe, Beef & Beer Store, Baraya Travel & Paket, Pasteur Trans, iColor & Luxia Jewelry + 3 HiAce vans
 *  3. SekeloaCornerKiosksAndJunction (-136.0 .. -166.0): Tall 4-tier stacked tenant sign pole, Queen Juice / Es Teler Queen 99 /
 *     Cakwe Odading Sayang street carts, weathered blue corner pillar, massive Jl. Sekeloa Banyan shade tree, blue-tarp corner
 *     warung & Dishub Kota Bandung curb barriers (keeping Jl. Sekeloa stub 100% open & drivable!).
 */
export function buildNeoToSekeloaRow(options: { groundY: number; loadExternalModels?: boolean; streetDetail?: StreetSurfaceDetail }): NeoToSekeloaHandle {
  const SW_Y = options.groundY;
  const group = new THREE.Group();
  group.name = 'DipatiUkurNeoToSekeloaRow';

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
    rotY = Math.PI / 2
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
        roughness: opts?.roughness ?? 0.52,
        emissive: opts?.emissiveHex ?? 0x000000,
        emissiveIntensity: opts?.emissiveIntensity ?? 0,
        side: opts?.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      })
    );
  };

  // =========================================================================
  // SHARED ARCHITECTURAL & PROCEDURAL MATERIALS
  // =========================================================================
  const whiteConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6e8ec, roughness: 0.82 }));
  const greyConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8b9096, roughness: 0.9 }));
  const darkGraniteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.74 }));
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.52, metalness: 0.48 }));
  const silverAlumMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc2c8d0, roughness: 0.34, metalness: 0.58 }));
  const champagneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9d0be, roughness: 0.7 }));
  const plywoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9c7b58, roughness: 0.86 }));
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.8 }));
  const bluePillarMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x255b8a, roughness: 0.86 }));
  const blueTarpMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.78, side: THREE.DoubleSide }));
  const dishubOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9481e, roughness: 0.56 }));
  const redPlasticMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }));
  const bluePlasticMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5 }));
  const stonePlinthMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c5b58, roughness: 0.92 }));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x534234, roughness: 0.94 }));
  const canopyMat = trackMat(createTreeMaterial());
  const leafMidMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x387030, roughness: 0.78 }));
  const arcadeBlueGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a4563,
      roughness: 0.14,
      metalness: 0.62,
      transparent: true,
      opacity: 0.88,
    })
  );
  const shopGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c2836,
      roughness: 0.16,
      metalness: 0.34,
      transparent: true,
      opacity: 0.68,
    })
  );

  // Raw silver vertical corrugated galvanized-steel texture (Zero Scale Photo 1!)
  const silverCorrugMat = makeBannerMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#aeb6bf';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 14) {
        ctx.fillStyle = x % 28 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(30,41,59,0.22)';
        ctx.fillRect(x, 0, 7, h);
      }
    },
    { roughness: 0.42 }
  );

  // Heavy graffiti-tagged rolling shutter texture (Zero Scale Photo 1)
  const zeroGraffitiShutterMat = makeBannerMat(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8f8b84';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 10) {
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(0, y, w, 2);
    }
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 8;
    ctx.font = 'italic 900 72px Arial, sans-serif';
    ctx.strokeText('ZERO', 28, 152);
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 3;
    ctx.strokeText('DU', 90, 214);
  });

  // Cream rolling shutter texture (Maujual / Beef & Beer / Luxia)
  const creamShutterMat = makeBannerMat(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#c9c2b8';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 12) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(0, y, w, 2);
    }
  });

  // Yellow-striped stone parking forecourt (Pasteur Trans Glass Arcade Photos 2-4)
  const arcadeForecourtMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#6f7378';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#d4a31e';
      ctx.fillRect(0, 12, 256, 8);
      ctx.fillRect(0, 140, 256, 8);
      tex = trackTex(makeTex(canvas, 2, 8, true));
    }
    return trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex ?? undefined, roughness: 0.9 }));
  })();

  // GLB Vehicle Slot Helpers
  const carSlots: NorthToBetuahCarSlot[] = [];
  const bikeSlots: NorthToBetuahBikeSlot[] = [];

  const zone = new THREE.Group();
  zone.name = 'NeoToSekeloaZone';
  zone.position.set(ROW_ORIGIN_X, SW_Y, ROW_ORIGIN_Z);
  zone.rotation.y = DU_SEKELOA_ROT_Y;
  group.add(zone);

  const addCarSlot = (
    x: number,
    z: number,
    rotY: number,
    variant: OpenSourceCarVariant,
    bodyHex: number,
    targetLength = 4.95
  ) => {
    const carRoot = new THREE.Group();
    carRoot.position.set(x, 0.02, z);
    carRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    const fbMat = trackMat(new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.34, metalness: 0.28 }));
    addBox(fallbackGroup, 1.84, 1.88, targetLength * 0.92, 0, 0.96, 0, fbMat);
    carRoot.add(fallbackGroup);
    zone.add(carRoot);
    carSlots.push({ carRoot, fallbackGroup, variant, bodyHex, targetLength });
  };

  const bikePaints = new Map<number, THREE.MeshStandardMaterial>();
  const addBikeSlot = (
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
    const fbMat = bikePaints.get(bodyHex) ??
      trackMat(new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.42, metalness: 0.3 }));
    bikePaints.set(bodyHex, fbMat);
    addBox(fallbackGroup, 0.42, 0.52, 1.45, 0, 0.54, 0, fbMat);
    bikeRoot.add(fallbackGroup);
    zone.add(bikeRoot);
    bikeSlots.push({ bikeRoot, fallbackGroup, variant, bodyHex, leanZ });
  };

  // =========================================================================
  // 1. ZERO SCALE SILVER CORRUGATED-STEEL RUKO (localZ: -104.5 .. -111.5, Photo 1)
  // =========================================================================
  const zeroScale = new THREE.Group();
  zeroScale.name = 'ZeroScaleRuko';
  addBox(zeroScale, 6.2, 0.1, 7.0, -3.1, -0.05, -108.0, greyConcreteMat);
  // Concrete grey ground floor + tall raw silver corrugated galvanized steel upper cladding
  addBox(zeroScale, 11.2, 3.6, 6.95, -10.8, 1.8, -108.0, greyConcreteMat, true);
  addBox(zeroScale, 11.2, 7.6, 6.95, -10.8, 7.4, -108.0, silverCorrugMat, true);
  addBox(zeroScale, 0.22, 2.2, 7.0, -5.1, 10.2, -108.0, silverCorrugMat);
  // Square black "ZERO SCALE" plaque
  const zeroPlaqueMat = signAtlas.addTile(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 28px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ZERO', w / 2, 54);
    ctx.fillText('SCALE', w / 2, 92);
  });
  addBox(zeroScale, 0.12, 0.65, 0.65, -5.12, 3.05, -106.5, darkSteelMat);
  addSignPlane(zeroScale, 0.58, 0.58, -5.04, 3.05, -106.5, zeroPlaqueMat);
  // Twin heavy graffiti rolling shutters + concrete ramp + plywood hoarding on right
  addBox(zeroScale, 0.16, 2.45, 2.8, -5.22, 1.32, -106.2, zeroGraffitiShutterMat);
  addBox(zeroScale, 0.16, 2.45, 2.8, -5.22, 1.32, -109.6, zeroGraffitiShutterMat);
  addBox(zeroScale, 1.4, 0.18, 1.6, -4.5, 0.09, -107.2, greyConcreteMat);
  addBox(zeroScale, 0.16, 1.8, 1.65, -4.6, 1.35, -110.5, plywoodMat);
  // Roadside "No Parking" (P dicoret) red-and-white traffic sign pole
  addCyl(zeroScale, 0.04, 0.045, 2.9, 6, -1.1, 1.45, -111.2, silverAlumMat);
  const noParkMat = makeBannerMat(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.font = '900 64px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('P', w / 2, 86);
      ctx.beginPath();
      ctx.moveTo(26, 26);
      ctx.lineTo(102, 102);
      ctx.stroke();
    },
    { doubleSide: true }
  );
  const noParkDisc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 16)), noParkMat);
  noParkDisc.rotation.z = Math.PI / 2;
  noParkDisc.position.set(-1.1, 2.25, -111.2);
  zeroScale.add(noParkDisc);
  zone.add(zeroScale);
  // 2 GLB sporty street bikes outside Zero Scale (Photo 1)
  addBikeSlot(-2.85, -105.6, -Math.PI / 2 + 0.35, 'STREET', 0xb91c1c, 0.08);
  addBikeSlot(-2.45, -108.4, -Math.PI / 2 - 0.12, 'STREET', 0xf8fafc, -0.07);

  // =========================================================================
  // 2. PASTEUR TRANS / BARAYA / SINCERE / MAUJUAL 2-STORY BLUE GLASS ARCADE (-111.5 .. -136.0, Photos 2-4)
  // =========================================================================
  const glassArcade = new THREE.Group();
  glassArcade.name = 'PasteurTransGlassArcade';
  addBox(glassArcade, 6.8, 0.1, 24.5, -3.4, -0.05, -123.75, arcadeForecourtMat);
  // Ground-floor dark stone arcade step + recessed shell + white structural beam & columns
  addBox(glassArcade, 1.4, 0.24, 24.4, -5.8, 0.12, -123.75, darkGraniteMat);
  addBox(glassArcade, 12.2, 4.1, 24.4, -12.6, 2.05, -123.75, whiteConcreteMat, true);
  addBox(glassArcade, 2.2, 0.72, 24.5, -5.4, 4.35, -123.75, whiteConcreteMat, true);
  for (const pz of [-111.7, -118.6, -125.2, -132.0, -135.8]) {
    addBox(glassArcade, 0.55, 4.1, 0.55, -4.65, 2.05, pz, whiteConcreteMat, true);
  }
  // Upper Floor 2: Sleek dark-blue reflective curtain-wall glass facade + clerestory skylights + rooftop palms
  addBox(glassArcade, 12.6, 5.2, 24.4, -11.4, 7.3, -123.75, darkSteelMat, true);
  addBox(glassArcade, 0.24, 4.85, 24.2, -4.98, 7.3, -123.75, arcadeBlueGlassMat);
  for (let mz = -112.0; mz >= -135.5; mz -= 2.35) {
    addBox(glassArcade, 0.28, 4.9, 0.1, -4.92, 7.3, mz, silverAlumMat);
  }
  for (const fy of [6.0, 7.6, 9.2]) {
    addBox(glassArcade, 0.28, 0.1, 24.2, -4.92, fy, -123.75, silverAlumMat);
  }
  // Rooftop skylight frames & tropical palm crown tips peeking over top
  addBox(glassArcade, 2.2, 0.65, 20.5, -7.2, 10.2, -123.75, silverAlumMat);
  for (const pz of [-114.0, -120.5, -128.0, -133.5]) {
    const palm = new THREE.Mesh(trackGeo(createTreeCrown(1.15)), canopyMat);
    palm.position.set(-7.5, 10.75, pz);
    glassArcade.add(palm);
  }

  // Tenant Bay 1: mj maujual carousell (-111.5 .. -115.2, Photos 2-3)
  const maujualMat = signAtlas.addTile(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#0f1114';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.arc(68, h / 2, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('mj', 68, h / 2 + 14);
    ctx.fillStyle = '#22c55e';
    ctx.font = '800 46px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('maujual', 124, 68);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '600 20px Arial, sans-serif';
    ctx.fillText('by carousell', 128, 102);
  });
  addBox(glassArcade, 0.25, 1.15, 3.4, -6.15, 3.35, -113.4, darkSteelMat);
  addSignPlane(glassArcade, 3.32, 1.08, -6.01, 3.35, -113.4, maujualMat);
  addBox(glassArcade, 0.16, 2.5, 3.2, -6.38, 1.4, -113.4, creamShutterMat);

  // Tenant Bay 2: BUBBLE POP LAUNDRY Rp 6.500 (-115.2 .. -118.6, Photos 2-3)
  const bubblePopMat = signAtlas.addTile(384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, w, h * 0.45);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, h * 0.45, w, h * 0.55);
    ctx.fillStyle = '#fbcfe8';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BUBBLE POP LAUNDRY', w / 2, 56);
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 46px Arial, sans-serif';
    ctx.fillText('Rp 6.500', w / 2, 138);
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillText('3 JAM BERES • FREE PICKUP DELIVERY', w / 2, 174);
  });
  addSignPlane(glassArcade, 3.2, 1.55, -6.28, 3.05, -116.9, bubblePopMat);
  addBox(glassArcade, 0.14, 2.2, 3.0, -6.4, 1.25, -116.9, shopGlassMat);

  // Tenant Bay 3: SINCERE CAKE & DESSERT CAFE (-118.6 .. -121.8, Photos 2-3)
  addBox(glassArcade, 0.25, 1.45, 3.1, -6.2, 3.2, -120.2, champagneMat);
  const sincereMat = signAtlas.addTile(384, 160, (ctx, w, h) => {
    ctx.fillStyle = '#d9d0be';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#786c58';
    ctx.font = '700 50px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('S I N C E R E', w / 2, 88);
    ctx.font = '600 18px Arial, sans-serif';
    ctx.fillText('CAKE & DESSERT CAFE', w / 2, 132);
  });
  addSignPlane(glassArcade, 3.02, 1.38, -6.06, 3.2, -120.2, sincereMat);
  addBox(glassArcade, 0.14, 2.4, 2.8, -6.38, 1.35, -120.2, shopGlassMat);
  addBox(glassArcade, 0.08, 0.95, 0.52, -5.2, 0.65, -121.4, whiteConcreteMat);

  // Tenant Bay 4: BEEF & BEER STORE (-121.8 .. -125.2, Photos 2-4)
  const beefBeerMat = signAtlas.addTile(384, 144, (ctx, w, h) => {
    ctx.fillStyle = '#1c1a19';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 18, w - 48, h - 36);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '800 36px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('BEEF & BEER', w / 2, 74);
    ctx.font = '700 22px Arial, sans-serif';
    ctx.fillText('STORE', w / 2, 112);
  });
  addBox(glassArcade, 0.25, 1.25, 3.2, -6.18, 3.3, -123.5, darkSteelMat);
  addSignPlane(glassArcade, 3.12, 1.18, -6.04, 3.3, -123.5, beefBeerMat);
  addBox(glassArcade, 0.16, 2.45, 3.0, -6.38, 1.38, -123.5, creamShutterMat);

  // Tenant Bay 5: BARAYA TRAVEL & BARAYA PAKET (-125.2 .. -128.6, Photo 4)
  const barayaMat = signAtlas.addTile(384, 144, (ctx, w, h) => {
    ctx.fillStyle = '#172554';
    ctx.fillRect(0, 0, w, h * 0.78);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, h * 0.78, w, h * 0.22);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 30px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BARAYA TRAVEL  •  PAKET', w / 2, 68);
    ctx.fillStyle = '#172554';
    ctx.font = '800 18px Arial, sans-serif';
    ctx.fillText('DIPATIUKUR - JABODETABEK', w / 2, 134);
  });
  addBox(glassArcade, 0.25, 1.25, 3.2, -6.18, 3.3, -126.9, darkSteelMat);
  addSignPlane(glassArcade, 3.12, 1.18, -6.04, 3.3, -126.9, barayaMat);
  addBox(glassArcade, 0.14, 2.45, 3.0, -6.38, 1.38, -126.9, shopGlassMat);

  // Tenant Bay 6: PASTEUR TRANS Shuttle Bandung - Jabodetabek (-128.6 .. -132.0, Photo 4)
  const pasteurMat = signAtlas.addTile(384, 144, (ctx, w, h) => {
    ctx.fillStyle = '#4c1d95';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 42px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('P PASTEUR', w / 2, 62);
    ctx.font = '700 24px Arial, sans-serif';
    ctx.fillText('TRANS', w / 2, 96);
    ctx.fillStyle = '#e9d5ff';
    ctx.font = '600 16px Arial, sans-serif';
    ctx.fillText('Shuttle Bandung - Jabodetabek', w / 2, 128);
  });
  addBox(glassArcade, 0.25, 1.25, 3.2, -6.18, 3.3, -130.3, darkSteelMat);
  addSignPlane(glassArcade, 3.12, 1.18, -6.04, 3.3, -130.3, pasteurMat);
  addBox(glassArcade, 0.14, 2.45, 3.0, -6.38, 1.38, -130.3, shopGlassMat);

  // Tenant Bay 7: iCOLOR & LUXIA JEWELRY (-132.0 .. -136.0, Photo 4)
  const luxiaMat = signAtlas.addTile(384, 144, (ctx, w, h) => {
    ctx.fillStyle = '#27272a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e4e4e7';
    ctx.font = '700 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('LUXIA', w / 2, 74);
    ctx.font = '600 22px Arial, sans-serif';
    ctx.fillText('JEWELRY', w / 2, 114);
  });
  addBox(glassArcade, 0.25, 1.25, 3.6, -6.18, 3.3, -134.0, darkSteelMat);
  addSignPlane(glassArcade, 3.52, 1.18, -6.04, 3.3, -134.0, luxiaMat);
  addBox(glassArcade, 0.16, 2.45, 3.4, -6.38, 1.38, -134.0, creamShutterMat);

  zone.add(glassArcade);

  // 3 GLB Drivable White Toyota HiAce Pasteur Trans Shuttle Vans + 3 scooters (Photos 2-4!)
  addCarSlot(-2.75, -126.2, -Math.PI / 2 - 0.12, 'VAN', 0xf1f5f9, 5.0);
  addCarSlot(-2.75, -129.4, -Math.PI / 2 - 0.12, 'VAN', 0xf8fafc, 5.0);
  addCarSlot(-2.75, -132.6, Math.PI / 2 - 0.14, 'VAN', 0xe2e8f0, 5.0);
  addBikeSlot(-2.6, -112.8, -Math.PI / 2 + 0.22, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(-2.6, -114.2, -Math.PI / 2 + 0.14, 'MATIC', 0x1e293b, -0.07);
  addBikeSlot(-3.4, -117.2, -Math.PI / 2 + 0.1, 'SCOOPY_RETRO', 0x334155, 0.08);

  // =========================================================================
  // 3. STACKED SIGN POLE, STREET-FOOD GEROBACK ROW & JL. SEKELOA CORNER JUNCTION (-136.0 .. -166.0, Photos 5-9)
  // =========================================================================
  const sekeloaCorner = new THREE.Group();
  sekeloaCorner.name = 'SekeloaCornerKiosksAndJunction';

  // 3A. Tall Stacked 4-Tier Vertical Multi-Tenant Sign Pole at -136.4 (Photo 5!)
  addCyl(sekeloaCorner, 0.11, 0.13, 7.6, 8, -1.65, 3.8, -136.4, darkSteelMat, true);
  const stackSigns: Array<{ y: number; h: number; bg: string; fg: string; title: string; sub: string }> = [
    { y: 7.0, h: 1.05, bg: '#18181b', fg: '#ffffff', title: 'iCOLOR', sub: 'SERVICE DIPATIUKUR' },
    { y: 5.8, h: 1.05, bg: '#27272a', fg: '#f4f4f5', title: 'LUXIA', sub: 'JEWELRY' },
    { y: 4.7, h: 0.78, bg: '#f8fafc', fg: '#15803d', title: 'mj maujual', sub: 'Jual • Beli • Servis' },
    { y: 3.55, h: 1.05, bg: '#f1f5f9', fg: '#0284c7', title: 'BUBBLE POP', sub: 'LAUNDRY' },
  ];
  for (const ss of stackSigns) {
    const sMat = signAtlas.addTile(
      256,
      192,
      (ctx, w, h) => {
        ctx.fillStyle = ss.bg;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = ss.fg;
        ctx.font = '900 40px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(ss.title, w / 2, 86);
        ctx.font = '700 20px Arial, sans-serif';
        ctx.fillText(ss.sub, w / 2, 138);
      },
      { doubleSide: true }
    );
    addBox(sekeloaCorner, 0.24, ss.h, 1.35, -1.65, ss.y, -136.9, darkSteelMat);
    addSignPlane(sekeloaCorner, 1.28, ss.h - 0.08, -1.52, ss.y, -136.9, sMat);
  }

  // 3B. Street-Food Gerobak Cart Row under Corrugated Tin Awning (-137.0 .. -145.6, Photos 5-7)
  addBox(sekeloaCorner, 3.2, 0.1, 8.8, -2.5, 2.75, -141.3, silverCorrugMat, true);
  // Colorful upper vinyl valances ("BERRY JUICE 26.500", "Es Teler Queen 99 10K", "18.000")
  const esTeler99Mat = signAtlas.addTile(512, 192, (ctx, w, h) => {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#15803d';
    ctx.font = '900 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Es Teler Queen 99', w / 2, 68);
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.fillText('HARGA MULAI 10K • NAGIH', w / 2, 136);
  });
  addSignPlane(sekeloaCorner, 3.2, 1.08, -0.95, 2.25, -140.8, esTeler99Mat);
  const berryMat = signAtlas.addTile(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#7e22ce';
    ctx.fillRect(0, 0, w * 0.55, h);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(w * 0.55, 0, w * 0.45, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BERRY JUICE', w / 2, 54);
    ctx.fillText('Rp 26.500', w / 2, 98);
  });
  addSignPlane(sekeloaCorner, 2.4, 0.92, -0.95, 2.25, -138.0, berryMat);
  // 3 Detailed Indonesian Gerobak Carts (Queen Juice, Es Teler Queen 99, Cakwe Odading Sayang GrabCar)
  // Cart 1: QUEEN JUICE
  addBox(sekeloaCorner, 1.15, 1.75, 2.1, -2.3, 0.88, -138.2, darkWoodMat, true);
  addBox(sekeloaCorner, 1.18, 0.82, 2.02, -2.28, 1.32, -138.2, shopGlassMat);
  // Cart 2: Es Teler Queen 99 with spoked wheel
  addBox(sekeloaCorner, 1.15, 1.85, 2.2, -2.3, 0.95, -140.8, whiteConcreteMat, true);
  addBox(sekeloaCorner, 1.18, 0.88, 2.1, -2.28, 1.42, -140.8, shopGlassMat);
  const wheel1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 14)), darkSteelMat);
  wheel1.rotation.z = Math.PI / 2;
  wheel1.position.set(-1.68, 0.44, -141.3);
  sekeloaCorner.add(wheel1);
  // Cart 3: CAKWE ODADING SAYANG GrabCar Hemat green wrap + spoked wheel
  const cakweMat = signAtlas.addTile(384, 160, (ctx, w, h) => {
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GrabCar  •  MURAH NON-STOP', w / 2, 68);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 108, w, 52);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 24px Arial, sans-serif';
    ctx.fillText('CAKWE ODADING SAYANG', w / 2, 142);
  });
  addBox(sekeloaCorner, 1.25, 1.9, 2.4, -2.3, 0.98, -143.8, whiteConcreteMat, true);
  addBox(sekeloaCorner, 1.28, 0.92, 2.3, -2.28, 1.45, -143.8, shopGlassMat);
  addSignPlane(sekeloaCorner, 2.34, 0.85, -1.64, 0.56, -143.8, cakweMat);
  const wheel2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 14)), darkSteelMat);
  wheel2.rotation.z = Math.PI / 2;
  wheel2.position.set(-1.62, 0.44, -144.4);
  sekeloaCorner.add(wheel2);
  // Weathered blue corner utility pillar right at the north corner of Jl. Sekeloa (-146.0, Photo 8)
  addBox(sekeloaCorner, 1.4, 3.2, 0.72, -2.2, 1.6, -145.9, bluePillarMat, true);
  addBikeSlot(-1.45, -137.4, -Math.PI / 2 + 0.16, 'MATIC', 0x18181b, 0.08);

  // Sekeloa fork. Local -X descends into the neighbourhood, -Z follows DU south.
  const refuge = new THREE.Group();
  refuge.name = 'SekeloaIslandWarung';
  const origin = sekeloaPoint(0, 0);
  refuge.position.copy(zone.worldToLocal(new THREE.Vector3(origin.x, SW_Y, origin.z)));
  refuge.rotation.y = SEKELOA_YAW - DU_SEKELOA_ROT_Y;
  sekeloaCorner.add(refuge);

  const label = (title: string, detail: string, bg: string, ink = '#fff6da') =>
    signAtlas.addTile(384, 128, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.font = '900 46px Arial';
      ctx.fillText(title, w / 2, 62, w - 28);
      ctx.font = 'bold 24px Arial';
      ctx.fillText(detail, w / 2, 101, w - 24);
    });

  // Stone courses on the high, downhill faces of the retaining wall.
  islandEdge.forEach(([s, q], i) => {
    const [endS, endQ] = islandEdge[(i + 1) % islandEdge.length];
    const count = Math.ceil(Math.hypot(endS - s, endQ - q) / 0.41);
    const yaw = Math.atan2(endQ - q, s - endS);
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count;
      const x = s + (endS - s) * t, z = q + (endQ - q) * t;
      const rows = Math.floor((islandRise(x) + 0.05) / 0.2);
      for (let k = 0; k < rows; k++) {
        const stone = addBox(refuge, Math.hypot(endS-s, endQ-q)/count - 0.018,
          0.18, 0.085, -x, islandRise(x) - 0.14 - k * 0.2, -z,
          (j + 2*k) % 3 ? stonePlinthMat : darkGraniteMat);
        stone.rotation.y = yaw;
      }
    }
  });

  const yellow = trackMat(new THREE.MeshStandardMaterial({color: 0xf6ca4a}));
  const pink = trackMat(new THREE.MeshStandardMaterial({color: 0xe55371}));
  const carts = [
    ['KING CRYSTAL GUAVA', 'FRESH & CHILLED', '#fff0ce', '#68492d', whiteConcreteMat],
    ['WARUNG SEDUH', 'KELILING   •   Rp 3.000', '#d92c53', '#fff6de', pink],
    ['CIMOL    CIRENG', 'PISANG GORENG   •   BESTIE', '#39732c', '#ffe374', leafMidMat],
    ['GORENGAN', 'Panas • Gurih • Renyah', '#35332c', '#ffe5a2', silverCorrugMat],
  ] as const;
  carts.forEach(([name, detail, bg, ink, paint], i) => {
    const cart = new THREE.Group();
    cart.name = name;
    cart.position.set(-9.78, islandRise(9.78), -3.22 - i * 2.03);
    refuge.add(cart);
    addBox(cart, 0.93, 0.72, 1.68, 0, 0.63, 0, paint, true);
    addBox(cart, 1, 0.055, 1.76, 0, 1, 0, silverAlumMat);
    addSignPlane(cart, 1.62, 0.6, 0.472, 0.66, 0, label(name, detail, bg, ink));
    for (const z of [-0.68,0.68]) {
      const wheel = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.27,0.032,5,18)), darkSteelMat);
      wheel.rotation.y = Math.PI/2;
      wheel.position.set(0.49,0.302,z);
      cart.add(wheel);
      for (let j=0;j<6;j++) {
        addBox(cart,0.018,0.53,0.014,0.49,0.302,z,silverAlumMat).rotation.x = j*Math.PI/6;
      }
      addCyl(cart,0.025,0.025,0.32,6,-0.35,0.16,z,darkSteelMat);
    }
    if (!i) {
      addCyl(cart,0.027,0.027,1.53,8,-0.26,1.76,0,silverAlumMat);
      for (let j=0;j<8;j++) {
        const panel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(
          0.055,1.17,0.55,4,1,true,j*Math.PI/4,Math.PI/4
        )), [yellow,redPlasticMat,bluePlasticMat,whiteConcreteMat][j%4]);
        panel.position.set(-0.26,2.29,0);
        cart.add(panel);
      }
      for (let j=0;j<10;j++) {
        const fruit = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.09,0)),leafMidMat);
        fruit.position.set(0.13+(j%2)*0.16,1.11,-0.66+Math.floor(j/2)*0.18);
        cart.add(fruit);
      }
      addBox(cart,0.55,0.37,0.98,0.1,1.21,-0.3,shopGlassMat);
    } else {
      for (const z of [-0.8,0.8]) for (const x of [-0.41,0.41])
        addBox(cart,0.045,1.03,0.045,x,1.51,z,i===1 ? redPlasticMat : silverAlumMat);
      addBox(cart,0.84,0.84,1.55,0,1.46,0,shopGlassMat);
      if (i===1) {
        for (let j=0;j<12;j++) {
          const stripe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(
            0.61,0.61,0.162,10,1,true,-Math.PI/2,Math.PI
          )),j%2 ? redPlasticMat : whiteConcreteMat);
          stripe.rotation.x = -Math.PI/2;
          stripe.position.set(0,1.91,(j-5.5)*0.162);
          cart.add(stripe);
          for (let k=0;k<3;k++) addBox(cart,0.024,0.16,0.11,0.418,1.8-k*0.18,(j-5.5)*0.125,
            [yellow,pink,bluePlasticMat,whiteConcreteMat][(k+j)%4]);
        }
      } else {
        addBox(cart,2.28,0.07,2.03,-0.42,2.13,0,blueTarpMat,true).rotation.z = -0.18;
        addSignPlane(cart,1.54,0.41,0.43,1.7,0,label(i===2?'CIMOL  •  CIRENG':'GORENGAN','Rp 5.000','#b34421'));
      }
    }
  });

  // Multiple twisted aerial roots and radiating limbs silhouette the banyan above the tarps.
  const tree = new THREE.Group();
  tree.name = 'Beringin Sekeloa';
  tree.position.set(-13.85,islandRise(13.85),-5.9);
  refuge.add(tree);
  addCyl(tree,0.72,1.04,5.7,12,0,2.85,0,trunkMat,true);
  for (let j=0;j<15;j++) {
    const a = j*Math.PI*2/15;
    const point = (r:number,y:number,twist:number) =>
      new THREE.Vector3(r*Math.cos(a+twist),y,r*Math.sin(a+twist));
    const path = new THREE.CatmullRomCurve3([
      point(1.22,-0.1,0),point(0.91,1.9,0.3),point(0.8,3.6,-0.13),point(0.5,5,0.4),
    ]);
    tree.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(path,9,0.09+(j%3)*0.04,5)),j%3?trunkMat:plywoodMat));
    if (j%2) continue;
    const tip = point(3.4+j%3,6.3+j%4,0);
    const limb = tip.clone().sub(new THREE.Vector3(0,3.3,0));
    const branch = addCyl(tree,0.15,0.43,limb.length(),7,tip.x/2,(tip.y+3.3)/2,tip.z/2,trunkMat);
    branch.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),limb.normalize());
    const crown = new THREE.Mesh(trackGeo(createTreeCrown(3.65)), canopyMat);
    crown.rotation.y = a;
    crown.position.copy(tip);
    crown.scale.y = 0.63;
    crown.castShadow = true;
    tree.add(crown);
  }

  // Kiosks face the descending lane. Keep their foundations below the sloped pavement.
  addBox(refuge,12,0.34,2.25,-17,-0.18,5.22,greyConcreteMat);
  addBox(refuge,12,3.24,5,-17,1.25,8.35,greyConcreteMat,true);
  addBox(refuge,12.5,0.16,6,-17,2.9,8.1,silverCorrugMat,true);
  addSignPlane(refuge,3.72,1.6,-13.1,1.62,5.83,
    label('BIG FAMILY SEKELOA','MIKANYA’AH DAERAH','#211d24'),Math.PI);
  for (const s of [16.9,20.9]) {
    addBox(refuge,3.74,2.54,0.16,-s,1.12,5.8,darkWoodMat);
    addBox(refuge,3.62,1.35,0.18,-s,1.51,5.68,shopGlassMat);
    addBox(refuge,3.8,0.79,0.62,-s,0.33,5.48,bluePillarMat);
  }
  for (const [s,q,title] of [[25,8.4,'PANGKAS RAMBUT'],[30,5.6,'WARUNG NASI'],[35,5.6,'SOTO AYAM']] as const) {
    addBox(refuge,4.99,0.34,1.65,-s,-0.18,-q+0.63,greyConcreteMat);
    addBox(refuge,4.96,3.45,5,-s,1.36,-q-2.5,champagneMat,true);
    addBox(refuge,4.54,2.68,0.12,-s,1.08,-q,darkWoodMat);
    addBox(refuge,2.7,1.8,0.12,-s+0.79,1.29,-q+0.07,shopGlassMat);
    addBox(refuge,5.03,0.14,6.4,-s,3.12,-q-1.88,silverCorrugMat,true).rotation.x=0.09;
    addSignPlane(refuge,4.52,0.77,-s,2.49,-q+0.16,label(title,
      s===25?'✂   PRIA   •   ANAK':'SEKELOA',s===25?'#c39b4c':'#b84921',s===25?'#241c19':'#fff6d3'),0);
    for (const x of [-2.27,2.27]) addBox(refuge,0.12,3.2,0.12,-s+x,1.27,-q+0.47,darkSteelMat);
  }
  const parked = sekeloaPoint(25.7,7.46);
  const bikeLocal = zone.worldToLocal(new THREE.Vector3(parked.x, SW_Y, parked.z));
  addBikeSlot(bikeLocal.x,bikeLocal.z,SEKELOA_YAW-DU_SEKELOA_ROT_Y+1.44,'MATIC',0x18181b,0.08);
  for (const [s,q,angle,entry] of [[15.4,8.1,0.4,false],[19.3,2.3,-Math.PI/2,true]] as const) {
    const pole = new THREE.Group();
    pole.position.set(-s,islandRise(s),-q);
    pole.rotation.y = angle;
    refuge.add(pole);
    addCyl(pole,0.035,0.04,2.3,7,0,1.15,0,silverAlumMat);
    addCyl(pole,0.335,0.335,0.05,20,0,2.21,0.04,entry?redPlasticMat:bluePlasticMat).rotation.x=Math.PI/2;
    addBox(pole,0.49,0.092,0.02,0,2.21,0.074,whiteConcreteMat).rotation.z=entry?0:Math.PI/4;
    if (!entry) for (const angle of [0,Math.PI/2])
      addBox(pole,0.25,0.075,0.02,angle? -0.16:-0.07,angle?2.14:2.05,0.074,whiteConcreteMat).rotation.z=angle;
  }
  // Dishub Kota Bandung orange/black road barriers neatly parked along the south curb edge (Photo 9)
  const dishubMat = signAtlas.addTile(
    256,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#d9481e';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#111827';
      ctx.fillRect(24, 52, w - 48, 36);
      ctx.fillStyle = '#facc15';
      ctx.font = '900 22px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DISHUB KOTA BANDUNG', w / 2, 38);
      ctx.fillText('◄◄◄  ►►►', w / 2, 78);
    },
    { doubleSide: true }
  );

  for (const q of [3,5,7,9]) {
    addBox(refuge,0.4,0.74,1.45,-6.9,0.3,-q,dishubOrangeMat,true);
    addSignPlane(refuge,1.36,0.68,-6.69,0.3,-q,dishubMat);
  }
  zone.add(sekeloaCorner);
  // Opposite the seam between Zero Scale and Maujual. This row starts 8.6 m
  // west of the centreline. In the GLB, +X points to OUT, -Z into the lot.
  const steak = new THREE.Group();
  steak.name = 'WaroengSteakAndShake';
  steak.position.set(17.45, 0, -112);
  steak.rotation.y = -Math.PI / 2;
  zone.add(steak);
  addBox(steak, 28.675, 0.18, 22, -1.3375, -0.09, -11, greyConcreteMat);
  const houseWall = addBox(steak, 0.2, 2.68, Math.hypot(22, 1.15), -15.575, 1.34, -11, whiteConcreteMat);
  houseWall.name = 'WaroengSteakHouseBoundary';
  houseWall.rotation.y = Math.atan2(1.15, 22);
  addBox(steak, 17.8, 5.82, 9.36, 0.3, 2.91, -17.32, whiteConcreteMat, true);
  addBox(steak, 15.35, 1.73, 0.36, -0.92, 4.45, -12.32, plywoodMat);
  addBox(steak, 16, 2.95, 0.2, -0.5, 1.68, -12.47, darkGraniteMat);
  addBox(steak, 17.55, 0.12, 2.52, -0.65, 3.45, -11.78, whiteConcreteMat);
  addBox(steak, 3.7, 2.74, 4.34, 10.92, 1.37, -10.02, greyConcreteMat);
  addBox(steak, 13.8, 1.17, 0.86, -0.9, 0.585, -0.6, whiteConcreteMat);
  const steakLogo = signAtlas.addTile(512, 128, (ctx, w) => {
    ctx.fillStyle = '#161619';
    ctx.fillRect(0, 0, w, 128);
    ctx.textAlign = 'center';
    ctx.font = '900 78px Arial';
    ctx.fillStyle = '#ffbf08';
    ctx.fillText('WAROENG', w / 2, 75);
    ctx.font = '900 41px Arial';
    ctx.fillStyle = '#fffdf1';
    ctx.fillText('STEAK & SHAKE', w / 2, 119);
  });
  addSignPlane(steak, 6.65, 1.66, -1.28, 2, -0.79, steakLogo, 0);

  let disposed = false;
  const assetsReady = options.loadExternalModels
    ? loadDuBuilding(steak, 'Waroeng-Steak-DU.glb', {
        disposed: () => disposed, trackGeo, trackMat, trackTex, streetDetail: options.streetDetail,
      }).then(() => {
        if (!disposed) {
          for (const geometry of applyBandungElevationToObject(steak)) trackGeo(geometry);
        }
      }).catch((error) => console.warn('Waroeng Steak DU', error))
    : Promise.resolve();

  // The sidewalk and parked scooters remain live when the storefront loads.
  for (const z of [-118.85, -110.12]) {
    addBox(zone, 1.34, 0.14, 1.66, 16.32, 0.07, z, greyConcreteMat);
    addCyl(zone, 0.25, 0.36, 6.8, 10, 16.32, 3.4, z, trunkMat, true);
    const crown = new THREE.Mesh(trackGeo(createTreeCrown(3.15)), canopyMat);
    crown.position.set(16.32, 7.05, z);
    crown.castShadow = true;
    zone.add(crown);
  }
  addBox(zone, 0.62, 0.44, 1.66, 16.14, 0.22, -117.06, greyConcreteMat);
  const bollard = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.31, 10, 8)), greyConcreteMat);
  bollard.position.set(16.07, 0.3, -108.73);
  zone.add(bollard);
  addBikeSlot(23.54, -103.87, Math.PI / 2 + 0.15, 'MATIC', 0x26272c, 0.08);
  addBikeSlot(22.35, -114.13, Math.PI / 2 - 0.15, 'SCOOPY_RETRO', 0xe7b41c, -0.08);


  signAtlas.finalize();

  const cullZones: NorthToBetuahCullZone[] = [
    { group: zone, minZ: -545.0, maxZ: -470.0, name: 'NeoToSekeloaZone' },
  ];

  const dispose = () => {
    disposed = true;
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    signAtlas.dispose();
  };

  return { group, carSlots, bikeSlots, cullZones, steak, assetsReady, dispose };
}
