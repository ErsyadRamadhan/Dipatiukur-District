import * as THREE from 'three';
import type {
  NorthToBetuahBikeSlot,
  NorthToBetuahCarSlot,
  NorthToBetuahCullZone,
} from './DipatiUkurNorthToBetuahBuilder';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';

export interface NeoHotelHandle {
  group: THREE.Group;
  carSlots: NorthToBetuahCarSlot[];
  bikeSlots: NorthToBetuahBikeSlot[];
  cullZones: NorthToBetuahCullZone[];
  dispose: () => void;
}

// Exact alignment along DU_MULTATULI (-34.16, -375.72) -> DU_SEKELOA (-62.94, -489.84)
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
 * Street-view interpretation of Hotel NEO Dipatiukur Bandung (by ASTON) — Jl. Dipati Ukur No. 72-74,
 * immediately South (-Z) of Makaroni Ngehe (localZ: -56.5 .. -104.5 along DU_MULTATULI -> DU_SEKELOA).
 *
 * Includes:
 *  - NeoHotelRetailArcade: Citrus Spa, Lemper Purnama, Bottle Union, Importir Laptop, PSTORE, Vaporise, Tianlala
 *  - NeoHotelMainEntranceAndPylon: Curved planter + hydrant + NEO monolith pylon, downward basement ramp
 *    ("SLOWDOWN 2.4m") + convex mirror, twin flagpoles, dark-granite lobby steps, "NEO HOTEL" canopy, Back to 80s billboard
 *  - NeoHotelUpperFacade: 5-story white/charcoal hotel tower with continuous L2 glass band, alternating vertical
 *    perforated diamond lattice screens, projecting metal-framed L4 glass ribbon, cantilevered sloped roof eaves + 12 slender columns
 */
export function buildNeoHotelDipatiUkur(options: { groundY: number }): NeoHotelHandle {
  const SW_Y = options.groundY;
  const group = new THREE.Group();
  group.name = 'DipatiUkurNeoHotel';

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
  const whiteStuccoMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeaecef, roughness: 0.8 }));
  const lightGreyCanopyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xbdbab5, roughness: 0.68 }));
  const soffitWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.78 }));
  const blackMarbleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.24, metalness: 0.35 }));
  const darkGraniteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.72 }));
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.5, metalness: 0.55 }));
  const silverAlumMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc2c8cf, roughness: 0.32, metalness: 0.6 }));
  const ribbonFrameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8d9397, roughness: 0.58, metalness: 0.25 }));
  const whiteConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.84 }));
  const yellowDropZoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9a81e, roughness: 0.82 }));
  const orangeConeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5 }));
  const redHydrantMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55, metalness: 0.25 }));
  const greenBoxMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.68 }));
  const yellowSignBoxMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 }));
  const leafDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x255926, roughness: 0.8 }));
  const leafMidMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x418236, roughness: 0.76 }));
  const indoRedFlagMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65, side: THREE.DoubleSide }));
  const indoWhiteFlagMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65, side: THREE.DoubleSide }));
  const neoBrownFlagMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4a3d36, roughness: 0.65, side: THREE.DoubleSide }));
  const tintedGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d2b38,
      roughness: 0.14,
      metalness: 0.48,
      transparent: true,
      opacity: 0.78,
    })
  );
  const darkLobbyGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x101820,
      roughness: 0.12,
      metalness: 0.52,
      transparent: true,
      opacity: 0.82,
    })
  );

  // Signature NEO Hotel dark-grey perforated geometric diamond lattice screen texture (Photos 1 & 6!)
  const neoLatticeMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#737c86';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#3f4750';
      ctx.lineWidth = 4;
      const step = 32;
      for (let y = 0; y <= 256; y += step) {
        for (let x = 0; x <= 256; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, y - 14);
          ctx.lineTo(x + 14, y);
          ctx.lineTo(x, y + 14);
          ctx.lineTo(x - 14, y);
          ctx.closePath();
          ctx.stroke();
        }
      }
      tex = trackTex(makeTex(canvas, 2, 4, true));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: 0.55,
        metalness: 0.35,
      })
    );
  })();

  // Forecourt paving and parking marks are separate: the same pavers can run
  // down the entry slope without continuing the parking grid into the basement.
  const neoForecourtMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#55575a';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#484a4d';
      for (let row = 0; row < 8; row += 1) {
        const y = row * 32;
        for (let x = row % 2 ? -32 : 0; x < 256; x += 64) ctx.strokeRect(x, y, 64, 32);
      }
      tex = trackTex(makeTex(canvas, 3, 6, true));
    }
    return trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex ?? undefined, roughness: 0.9 }));
  })();

  // Bottle Union graffiti cream shutter texture (Photo 3)
  const bottleShutterMat = makeBannerMat(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#c4bab0';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 12) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(0, y, w, 2);
    }
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 7;
    ctx.font = 'italic 900 72px Arial, sans-serif';
    ctx.strokeText('B3', 56, 154);
  });

  // GLB Vehicle Slot Helpers
  const carSlots: NorthToBetuahCarSlot[] = [];
  const bikeSlots: NorthToBetuahBikeSlot[] = [];

  const zone = new THREE.Group();
  zone.name = 'NeoHotelDipatiUkurZone';
  zone.position.set(ROW_ORIGIN_X, SW_Y, ROW_ORIGIN_Z);
  zone.rotation.y = DU_SEKELOA_ROT_Y;
  group.add(zone);

  const addCarSlot = (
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
    const fbMat = trackMat(new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.34, metalness: 0.32 }));
    addBox(fallbackGroup, 1.76, 1.38, targetLength * 0.9, 0, 0.74, 0, fbMat);
    carRoot.add(fallbackGroup);
    zone.add(carRoot);
    carSlots.push({ carRoot, fallbackGroup, variant, bodyHex, targetLength });
  };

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
    const fbMat = trackMat(new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.42, metalness: 0.3 }));
    addBox(fallbackGroup, 0.42, 0.52, 1.45, 0, 0.54, 0, fbMat);
    bikeRoot.add(fallbackGroup);
    zone.add(bikeRoot);
    bikeSlots.push({ bikeRoot, fallbackGroup, variant, bodyHex, leanZ });
  };

  // =========================================================================
  // 1. GROUND-FLOOR RETAIL ARCADE (localZ: -56.5 .. -83.2, Photos 1-4)
  // =========================================================================
  const retailArcade = new THREE.Group();
  retailArcade.name = 'NeoHotelRetailArcade';

  // Stone parking forecourt + continuous ground-floor arcade beam & podium
  addBox(retailArcade, 6.8, 0.1, 26.8, -3.4, -0.05, -69.9, neoForecourtMat);
  addBox(retailArcade, 14.5, 4.1, 26.7, -13.6, 2.05, -69.85, darkGraniteMat, true);
  // Crisp light-grey horizontal L1/L2 arcade fascia band
  addBox(retailArcade, 1.2, 1.15, 26.7, -5.85, 4.25, -69.85, lightGreyCanopyMat, true);
  // Raised dark-granite arcade walkway step
  addBox(retailArcade, 1.2, 0.28, 26.4, -5.9, 0.14, -69.85, darkGraniteMat);

  // Painted parking lines sit only on the apron, not on the pedestrian arcade.
  for (const z of [-58.1, -61.8, -65.5, -69.2, -72.9, -76.6, -80.3]) {
    for (const x of [-1.35, -2.65, -3.95]) {
      addBox(retailArcade, 0.73, 0.012, 0.10, x, 0.012, z, whiteStuccoMat);
    }
  }
  addBox(retailArcade, 0.10, 0.015, 25.2, -4.9, 0.013, -69.9, yellowDropZoneMat);

  // 1A. Citrus Spa side banner on left seam + Lemper Purnama + stepped annex entrance (-56.5 .. -62.0, Photo 2)
  const citrusMat = signAtlas.addTile(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#84cc16';
    ctx.font = 'italic 900 46px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Citrus', w / 2, 68);
    ctx.fillStyle = '#4d7c0f';
    ctx.font = '700 24px Georgia, serif';
    ctx.fillText('Spa', w / 2, 102);
    ctx.fillStyle = '#18181b';
    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillText('Open 10 AM - 11 PM', w / 2, 138);
  });
  addBox(retailArcade, 2.6, 1.5, 0.14, -4.4, 2.55, -56.65, whiteConcreteMat);
  addSignPlane(retailArcade, 2.5, 1.4, -4.4, 2.55, -56.56, citrusMat, 0);
  // Lemper Purnama storefront (-57.2 .. -60.0) + stepped glass entrance (-60.0 .. -62.0)
  const lemperMat = signAtlas.addTile(384, 96, (ctx, w, h) => {
    ctx.fillStyle = '#e7e5d8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#365314';
    ctx.font = '800 28px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('LP  LEMPER PURNAMA', w / 2, 58);
  });
  addSignPlane(retailArcade, 2.5, 0.56, -6.28, 3.35, -58.5, lemperMat);
  addBox(retailArcade, 0.14, 2.4, 2.3, -6.32, 1.65, -58.5, tintedGlassMat);
  addBox(retailArcade, 0.14, 2.8, 1.9, -6.32, 1.55, -60.9, darkLobbyGlassMat);
  // The glazed side entry is recessed from Lemper's frontage, approached by
  // three treads and open handrails rather than a black slab across its entry.
  for (let i = 0; i < 3; i += 1) {
    const h = 0.13 * (i + 1);
    addBox(retailArcade, 0.36, h, 1.82, -5.27 - i * 0.36, 0.28 + h / 2, -60.9, darkGraniteMat);
  }
  for (const rz of [-61.85, -59.95]) {
    addCyl(retailArcade, 0.032, 0.032, 0.82, 8, -5.24, 0.73, rz, silverAlumMat);
    addCyl(retailArcade, 0.032, 0.032, 0.84, 8, -6.13, 1.04, rz, silverAlumMat);
    addBox(retailArcade, 0.98, 0.055, 0.055, -5.68, 1.31, rz, silverAlumMat).rotation.z = -0.32;
  }
  // Narrow metal sashes and thresholds distinguish the small occupied shops.
  for (const entryZ of [-58.5, -60.9, -68.4, -72.6, -76.6, -80.9]) {
    addBox(retailArcade, 0.055, 2.24, 0.055, -6.06, 1.46, entryZ, silverAlumMat);
    addBox(retailArcade, 0.07, 0.06, 1.68, -6.06, 2.35, entryZ, darkSteelMat);
  }

  // 1B. BOTTLE UNION Wine & Spirit Shop (-62.0 .. -66.2, Photos 2 & 3)
  addBox(retailArcade, 0.25, 3.5, 4.2, -6.28, 1.85, -64.1, blackMarbleMat);
  const bottleMat = signAtlas.addTile(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#141416';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e11d48';
    ctx.font = '700 42px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOTTLE UNION', w / 2, 68);
    ctx.fillStyle = '#fda4af';
    ctx.font = '600 18px Arial, sans-serif';
    ctx.fillText('WINE & SPIRIT SHOP', w / 2, 102);
  });
  addSignPlane(retailArcade, 3.6, 0.95, -6.14, 3.12, -64.1, bottleMat);
  addBox(retailArcade, 0.16, 2.35, 3.4, -6.2, 1.35, -64.1, bottleShutterMat);
  addCyl(retailArcade, 0.06, 0.18, 0.56, 8, -1.6, 0.28, -64.2, orangeConeMat);

  // 1C. IMPORTIR LAPTOP (-66.2 .. -70.6, Photos 3 & 4)
  addBox(retailArcade, 0.25, 3.5, 4.4, -6.28, 1.85, -68.4, blackMarbleMat);
  const laptopMat = signAtlas.addTile(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#18181b';
    for (let y = 0; y < h; y += 16) {
      ctx.fillRect(0, y, w, 4);
    }
    ctx.fillStyle = '#111827';
    ctx.font = '900 38px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('IMPORTIR', w / 2, 62);
    ctx.fillText('LAPTOP', w / 2, 106);
  });
  addSignPlane(retailArcade, 3.6, 0.98, -6.14, 3.12, -68.4, laptopMat);
  addBox(retailArcade, 0.14, 2.35, 3.4, -6.2, 1.35, -68.4, darkLobbyGlassMat);
  addBox(retailArcade, 0.1, 1.35, 0.65, -5.6, 0.72, -66.7, yellowSignBoxMat);

  // 1D. PSTORE (-70.6 .. -74.6, Photos 3 & 4)
  addBox(retailArcade, 0.25, 3.5, 4.0, -6.28, 1.85, -72.6, blackMarbleMat);
  const pstoreMat = signAtlas.addTile(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#111318';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e0e7ff';
    ctx.font = '900 68px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PSTORE', w / 2, 88);
  });
  addSignPlane(retailArcade, 3.4, 0.98, -6.14, 3.12, -72.6, pstoreMat);
  addBox(retailArcade, 0.14, 2.35, 3.2, -6.2, 1.35, -72.6, tintedGlassMat);
  // Twin white AC outdoor units on left pillar
  addBox(retailArcade, 0.32, 0.45, 0.68, -6.0, 2.35, -70.95, whiteConcreteMat);
  addBox(retailArcade, 0.32, 0.45, 0.68, -6.0, 1.72, -70.95, whiteConcreteMat);

  // 1E. VAPORISE (-74.6 .. -78.6, Photos 3 & 4)
  addBox(retailArcade, 0.25, 3.5, 4.0, -6.28, 1.85, -76.6, blackMarbleMat);
  const vaporiseMat = signAtlas.addTile(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#14161a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 50px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VAPORISE', w / 2, 82);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(w * 0.72, 34, 24, 14);
  });
  addSignPlane(retailArcade, 3.4, 0.98, -6.14, 3.12, -76.6, vaporiseMat);
  addBox(retailArcade, 0.14, 2.35, 3.2, -6.2, 1.35, -76.6, darkLobbyGlassMat);

  // 1F. TIANLALA Fruit Tea & Ice Cream (-78.6 .. -83.2, Photos 1 & 4)
  addBox(retailArcade, 0.25, 3.5, 4.6, -6.28, 1.85, -80.9, yellowSignBoxMat);
  addBox(retailArcade, 0.14, 2.35, 3.8, -6.18, 1.35, -80.9, tintedGlassMat);
  const tianlalaMat = signAtlas.addTile(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    // Cute panda mascot icon on left
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(64, 58, 16, 0, Math.PI * 2);
    ctx.arc(112, 58, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(88, 86, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(76, 82, 8, 0, Math.PI * 2);
    ctx.arc(100, 82, 8, 0, Math.PI * 2);
    ctx.fill();
    // Bold text
    ctx.fillStyle = '#18181b';
    ctx.font = '900 58px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TIANLALA', 142, 84);
    ctx.font = '800 28px Arial, sans-serif';
    ctx.fillText('FRUIT TEA & ICE CREAM', 144, 126);
  });
  addBox(retailArcade, 0.36, 1.25, 4.5, -5.25, 4.35, -80.9, darkSteelMat, true);
  addSignPlane(retailArcade, 4.4, 1.18, -5.05, 4.35, -80.9, tianlalaMat);

  zone.add(retailArcade);

  // Retail arcade vehicles: White Toyota HiAce van (CTU) + 7 parked scooters (Photos 2-4!)
  addCarSlot(-2.85, -60.8, -Math.PI / 2 + 0.04, 'VAN', 0xe2e8f0, 4.95);
  addBikeSlot(-3.4, -65.2, -Math.PI / 2 + 0.25, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(-3.4, -66.5, -Math.PI / 2 + 0.2, 'MAXI', 0x0f172a, -0.07);
  addBikeSlot(-3.4, -68.9, -Math.PI / 2 + 0.18, 'MATIC', 0x1e293b, 0.08);
  addBikeSlot(-3.4, -71.8, -Math.PI / 2 + 0.14, 'SCOOPY_RETRO', 0x334155, -0.07);
  addBikeSlot(-3.4, -73.2, -Math.PI / 2 + 0.1, 'MATIC', 0x991b1b, 0.08);
  addBikeSlot(-3.4, -76.0, -Math.PI / 2 + 0.22, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(-3.4, -78.2, -Math.PI / 2 + 0.16, 'SCOOPY_RETRO', 0xfef3c7, -0.07);

  // =========================================================================
  // 2. MAIN HOTEL ENTRANCE, MONOLITH PYLON, BASEMENT RAMP & LOBBY (localZ: -83.2 .. -104.5, Photos 5-8)
  // =========================================================================
  const mainEntrance = new THREE.Group();
  mainEntrance.name = 'NeoHotelMainEntranceAndPylon';

  // Paved forecourt + yellow drop-off strip + lobby shell
  // Split the apron at the driveway: a full rectangle would cap the ramp.
  addBox(mainEntrance, 7.2, 0.1, 4.0, -3.6, -0.05, -85.2, neoForecourtMat);
  addBox(mainEntrance, 7.2, 0.1, 13.3, -3.6, -0.05, -97.85, neoForecourtMat);
  addBox(mainEntrance, 2.0, 0.1, 4.0, -1, -0.05, -89.2, neoForecourtMat);
  addBox(mainEntrance, 5.2, 0.04, 2.4, -3.2, 0.02, -92.6, yellowDropZoneMat);
  // Keep the lobby shell behind its glass skin, not in front of it.
  addBox(mainEntrance, 13.1, 4.1, 13.3, -14.3, 2.05, -97.85, darkGraniteMat, true);
  // Crisp light-grey cantilevered hotel canopy fascia spanning basement ramp & main lobby
  addBox(mainEntrance, 2.2, 1.35, 21.3, -5.35, 4.35, -93.85, lightGreyCanopyMat, true);

  // 2A. Curved white concrete planter + red fire hydrant + green transformer + convex red mirror (-83.2 .. -87.2, Photos 5-6)
  // Low curb with a radius at the road edge; the pylon rises from turf.
  const islandPlan = new THREE.Shape();
  islandPlan.moveTo(-1.9, -1.8);
  islandPlan.lineTo(0.55, -1.8);
  islandPlan.quadraticCurveTo(1.9, -1.8, 1.9, -0.45);
  islandPlan.lineTo(1.9, 0.55);
  islandPlan.quadraticCurveTo(1.9, 1.8, 0.65, 1.8);
  islandPlan.lineTo(-1.9, 1.8);
  islandPlan.closePath();
  for (const [depth, scale, base, mat] of [
    [0.43, 1, 0, whiteConcreteMat],
    [0.045, 0.92, 0.43, leafDarkMat],
  ] as const) {
    const island = new THREE.Mesh(trackGeo(new THREE.ExtrudeGeometry(islandPlan, {
      depth, bevelEnabled: false, curveSegments: 5,
    })), mat);
    island.rotation.x = -Math.PI / 2;
    island.scale.set(scale, scale, 1);
    island.position.set(-2.5, base, -85);
    island.receiveShadow = true;
    mainEntrance.add(island);
  }
  for (let i = 0; i < 4; i += 1) {
    const bush = new THREE.Mesh(
      trackGeo(new THREE.DodecahedronGeometry(0.55, 0)),
      i % 2 === 0 ? leafMidMat : leafDarkMat
    );
    bush.position.set(-1.7 - i * 0.50, 0.70, -85.5 + (i % 2) * 0.6);
    mainEntrance.add(bush);
  }
  // Red fire hydrant inside planter
  addCyl(mainEntrance, 0.12, 0.14, 0.68, 10, -1.35, 0.80, -85.95, redHydrantMat);
  addBox(mainEntrance, 0.32, 0.1, 0.1, -1.35, 0.90, -85.95, redHydrantMat);
  // Green transformer box + red convex traffic mirror at ramp corner (Photos 5 & 8)
  addBox(mainEntrance, 1.4, 1.9, 1.35, -4.6, 1.35, -85.6, greenBoxMat, true);
  addCyl(mainEntrance, 0.04, 0.04, 2.6, 6, -3.5, 1.3, -86.9, darkSteelMat);
  const mirrorDisc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 16)), redHydrantMat);
  mirrorDisc.rotation.z = Math.PI / 2;
  mirrorDisc.rotation.y = 0.45;
  mirrorDisc.position.set(-3.5, 2.25, -86.9);
  mainEntrance.add(mirrorDisc);

  // 2B. Towering Dark-Charcoal NEO Hotel Monolith Pylon with Red Oval Logo & "IN >>" (Photos 5-6!)
  const neoPylonMat = signAtlas.addTile(
    320,
    768,
    (ctx, w, h) => {
      ctx.fillStyle = '#1c1e22';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#edeae2';
      ctx.fillRect(0, 0, w, 208);
      // Red HOTEL NEO roundel on the pale cap
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.arc(w / 2, 104, 78, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 18px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HOTEL', w / 2, 86);
      ctx.font = '900 44px Arial, sans-serif';
      ctx.fillText('NEO', w / 2, 132);
      ctx.font = '600 14px Arial, sans-serif';
      ctx.fillText('DIPATIUKUR BANDUNG', w / 2, 156);
      ctx.fillText('by ASTON', w / 2, 174);
      // Contact & facilities text
      ctx.fillStyle = '#e5e7eb';
      ctx.font = '700 20px Arial, sans-serif';
      ctx.fillText('dipatiukur.neohotels.com', w / 2, 248);
      ctx.font = '800 22px Arial, sans-serif';
      ctx.fillText('+62 22 82526166', w / 2, 290);
      ctx.font = '700 22px Arial, sans-serif';
      ctx.fillText('GUEST ROOMS', w / 2, 376);
      ctx.fillText('MEETING ROOMS', w / 2, 422);
      ctx.fillText('NOODLES NOW RESTAURANT', w / 2, 468);
      ctx.fillText('FREE WIFI', w / 2, 514);
      ctx.fillText('PARKING AREA', w / 2, 560);
      // Red circular "IN >>" badge
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.arc(w / 2, 668, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 32px Arial, sans-serif';
      ctx.fillText('IN >>', w / 2, 680);
    },
    { doubleSide: true }
  );
  // Faces turn toward traffic, not flat against the shop facade. Separate
  // outward-facing planes keep both approaches readable without mirrored text.
  const pylon = new THREE.Group();
  pylon.position.set(-2.0, 0.47, -84.8);
  pylon.rotation.y = Math.PI * 0.30;
  mainEntrance.add(pylon);
  addBox(pylon, 0.32, 5.0, 1.9, 0, 2.5, 0, darkSteelMat, true);
  addSignPlane(pylon, 1.82, 4.90, 0.17, 2.5, 0, neoPylonMat);
  addSignPlane(pylon, 1.82, 4.90, -0.17, 2.5, 0, neoPylonMat, -Math.PI / 2);
  // Blue hotel event promo banner next to pylon ("Happy Hour 25K / Saturday Movie Night 20K")
  const eventMat = signAtlas.addTile(256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(18, 92, w - 36, 98);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HAPPY HOUR', w / 2, 134);
    ctx.font = '900 36px Arial, sans-serif';
    ctx.fillText('25K', w / 2, 178);
    ctx.font = '800 24px Arial, sans-serif';
    ctx.fillText('Saturday Movie', w / 2, 268);
    ctx.fillText('NIGHT / 20K', w / 2, 306);
  });
  addBox(mainEntrance, 0.14, 2.55, 1.55, -2.9, 2.75, -86.6, darkSteelMat);
  addSignPlane(mainEntrance, 1.48, 2.48, -2.81, 2.75, -86.6, eventMat);

  // 2C. Downward Basement Parking Ramp ("SLOWDOWN 2.4m") (-87.2 .. -91.2, Photos 5 & 8)
  // Visual basement mouth: keep ramp clear of the apron, with cheek walls
  // following the throat instead of a solid wall appearing at road level.
  const rampSlope = addBox(mainEntrance, 10.1, 0.12, 3.80, -6.99, -0.80, -89.2, neoForecourtMat);
  rampSlope.rotation.z = 0.164;
  for (const rz of [-87.28, -91.12]) {
    addBox(mainEntrance, 9.4, 1.45, 0.16, -7.25, -0.07, rz, whiteConcreteMat);
    addBox(mainEntrance, 9.4, 0.09, 0.20, -7.25, 0.69, rz, darkGraniteMat);
  }
  for (const rz of [-88.15, -90.25]) {
    for (let n = 0; n < 5; n += 1) {
      const xx = -0.45 - n * 0.75;
      const yy = xx >= -2 ? 0.012 : (xx + 2) * 0.165 + 0.08;
      const guide = addBox(mainEntrance, 0.44, 0.012, 0.12, xx, yy, rz, whiteStuccoMat);
      if (xx < -2) guide.rotation.z = 0.164;
    }
  }
  addBox(mainEntrance, 0.18, 3.82, 3.84, -12.08, 0.24, -89.2, darkSteelMat);
  // Yellow/black clearance bar "SLOWDOWN 2.4m" + mezzanine glass above ramp
  const slowMat = signAtlas.addTile(384, 64, (ctx, w, h) => {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111827';
    ctx.font = '900 30px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SLOWDOWN  2.4m  SLOWDOWN', w / 2, 42);
  });
  addBox(mainEntrance, 0.12, 0.34, 3.92, -5.52, 2.40, -89.2, yellowSignBoxMat);
  addSignPlane(mainEntrance, 3.8, 0.31, -5.45, 2.40, -89.2, slowMat);
  addBox(mainEntrance, 0.14, 1.35, 3.8, -6.6, 3.15, -89.2, tintedGlassMat);
  // Stainless steel handrail separating ramp from lobby stairs
  for (const x of [-4.5, -5.55, -6.6]) {
    addCyl(mainEntrance, 0.035, 0.035, 0.84, 8, x, 1.15, -91.12, silverAlumMat);
  }
  addBox(mainEntrance, 2.24, 0.055, 0.055, -5.55, 1.58, -91.12, silverAlumMat);

  // 2D. Grand NEO HOTEL Main Lobby, Twin Flagpoles & 3D "NEO HOTEL" Canopy (-91.2 .. -104.5, Photos 5-7)
  // Twin tall stainless-steel flagpoles (Indonesian Red-White & dark-brown NEO flag)
  addCyl(mainEntrance, 0.045, 0.055, 6.4, 8, -4.15, 3.2, -91.6, silverAlumMat);
  addBox(mainEntrance, 0.04, 0.52, 0.95, -4.15, 5.95, -92.1, indoRedFlagMat);
  addBox(mainEntrance, 0.04, 0.52, 0.95, -4.15, 5.43, -92.1, indoWhiteFlagMat);
  addCyl(mainEntrance, 0.045, 0.055, 6.1, 8, -4.15, 3.05, -92.25, silverAlumMat);
  addBox(mainEntrance, 0.04, 0.95, 0.9, -4.15, 5.55, -92.7, neoBrownFlagMat);

  // Slim dimensional letters sit proud of the canopy edge. The fascia
  // remains visible through the O instead of reading as a printed placard.
  const wordmark = new THREE.Group();
  wordmark.name = 'NeoRaisedCanopyWordmark';
  wordmark.rotation.y = Math.PI / 2;
  wordmark.position.set(-4.19, 4.32, -96.6);
  mainEntrance.add(wordmark);
  const outline = (points: ReadonlyArray<readonly [number, number]>): THREE.Shape => {
    const s = new THREE.Shape();
    points.forEach(([x, y], i) => { if (!i) s.moveTo(x, y); else s.lineTo(x, y); });
    s.closePath();
    return s;
  };
  const addGlyph = (s: THREE.Shape, x: number) => {
    const glyph = new THREE.Mesh(trackGeo(new THREE.ExtrudeGeometry(s, {
      depth: 0.08, bevelEnabled: false, curveSegments: 14,
    })), whiteStuccoMat);
    glyph.position.x = x;
    glyph.castShadow = true;
    wordmark.add(glyph);
  };
  addGlyph(outline([[0,0],[0,1.13],[0.14,1.13],[0.86,0.23],[0.86,1.13],[1,1.13],[1,0],[0.87,0],[0.14,0.90],[0.14,0]]), -1.75);
  addGlyph(outline([[0,0],[0,1.13],[0.94,1.13],[0.94,1.0],[0.14,1.0],[0.14,0.63],[0.81,0.63],[0.81,0.50],[0.14,0.50],[0.14,0.13],[0.94,0.13],[0.94,0]]), -0.49);
  const o = new THREE.Shape();
  o.absellipse(0.52, 0.565, 0.52, 0.565, 0, 2 * Math.PI, false, 0);
  const counter = new THREE.Path();
  counter.absellipse(0.52, 0.565, 0.38, 0.43, 0, 2 * Math.PI, true, 0);
  o.holes.push(counter);
  addGlyph(o, 0.70);
  const hotelText = signAtlas.addTile(320, 64, (ctx, w, h) => {
    ctx.fillStyle = '#bdbab5'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff'; ctx.font = '600 48px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('H O T E L', w / 2, 48);
  });
  addSignPlane(mainEntrance, 2.40, 0.45, -4.235, 4.04, -96.6, hotelText);

  // Wide dark-granite lobby steps + polished black granite columns + full-height dark reflective lobby glass
  for (let st = 0; st < 4; st += 1) {
    addBox(mainEntrance, 1.8 - st * 0.35, 0.2, 10.48, -5.65 - st * 0.18, 0.1 + st * 0.2, -96.75, darkGraniteMat);
  }
  for (const pz of [-91.6, -99.8, -103.8]) {
    addBox(mainEntrance, 0.65, 3.65, 0.65, -6.35, 2.0, pz, blackMarbleMat, true);
  }
  // Framed glazing and paired entrance doors remain visible on the front of
  // the recessed podium. A separate narrow approach is on the viewer's right.
  addBox(mainEntrance, 0.16, 3.05, 11.98, -6.74, 2.25, -97.54, darkLobbyGlassMat);
  for (const z of [-102.8, -101.3, -99.8, -98.3, -97.1, -95.9, -94.4, -92.9]) {
    addBox(mainEntrance, 0.10, 3.05, 0.068, -6.60, 2.25, z, silverAlumMat);
  }
  addBox(mainEntrance, 0.10, 0.08, 11.98, -6.60, 3.10, -97.54, silverAlumMat);
  for (const z of [-97.05, -96.91]) {
    addCyl(mainEntrance, 0.025, 0.025, 0.48, 8, -6.51, 1.70, z, silverAlumMat);
  }
  const sideApproach = addBox(mainEntrance, 4.45, 0.12, 1.52, -4.55, 0.35, -103.23, darkGraniteMat);
  sideApproach.rotation.z = -0.16;
  for (const rz of [-102.46, -104.0]) {
    for (const x of [-2.50, -4.50, -6.55]) {
      const rise = (-x - 2.35) * 0.16;
      addCyl(mainEntrance, 0.032, 0.032, 0.91, 8, x, rise + 0.49, rz, silverAlumMat);
    }
    addBox(mainEntrance, 4.35, 0.06, 0.06, -4.53, 1.30, rz, silverAlumMat).rotation.z = -0.16;
  }
  // Orange traffic cone at front parking corner
  addCyl(mainEntrance, 0.06, 0.18, 0.56, 8, -0.75, 0.28, -90.4, orangeConeMat);

  // Right boundary: silver corrugated flank wall & dark-purple "BACK TO THE 80s" party billboard (Photos 6-7)
  addBox(mainEntrance, 5.2, 12.5, 0.25, -8.5, 6.25, -104.35, silverAlumMat);
  const partyMat = signAtlas.addTile(256, 320, (ctx, w, h) => {
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ec4899';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BACK TO THE', w / 2, 72);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '900 78px Arial, sans-serif';
    ctx.fillText('80s', w / 2, 152);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px Arial, sans-serif';
    ctx.fillText('THURSDAY 31 DEC', w / 2, 220);
    ctx.fillText('IDR 155.000 NET', w / 2, 268);
  });
  addBox(mainEntrance, 2.4, 2.75, 0.16, -4.1, 3.85, -104.2, darkSteelMat);
  addSignPlane(mainEntrance, 2.32, 2.66, -4.1, 3.85, -104.1, partyMat, 0);

  zone.add(mainEntrance);

  // 4 GLB Drivable Parked Cars in front of NEO Hotel Lobby (Photos 6-7: white SUV, black NEO MPV, silver Innova, black Xpander!)
  addCarSlot(-2.85, -92.6, -Math.PI / 2 - 0.16, 'SUV', 0xf8fafc, 4.4);
  addCarSlot(-2.85, -95.2, -Math.PI / 2 - 0.14, 'MPV', 0x18181b, 4.35);
  addCarSlot(-2.85, -98.0, -Math.PI / 2 - 0.12, 'MPV', 0xb0b8c1, 4.55);
  addCarSlot(-2.85, -100.8, -Math.PI / 2 - 0.14, 'MPV', 0x111827, 4.45);

  // =========================================================================
  // 3. UPPER 5-STORY SIGNATURE NEO HOTEL FACADE (localZ: -56.5 .. -103.8, y: 4.9 .. 18.8m, Photos 1 & 6)
  // =========================================================================
  const upperFacade = new THREE.Group();
  upperFacade.name = 'NeoHotelUpperFacade';

  // Main 5-story white architectural hotel tower body
  addBox(upperFacade, 14.2, 13.4, 47.2, -13.6, 11.4, -80.1, whiteStuccoMat, true);

  // Floor 2: Continuous recessed dark tinted horizontal glass window band across full 47m frontage
  addBox(upperFacade, 0.24, 2.55, 46.4, -6.38, 6.25, -80.1, tintedGlassMat);
  for (let mz = -57.2; mz >= -103.2; mz -= 3.8) {
    addBox(upperFacade, 0.28, 2.62, 0.12, -6.32, 6.25, mz, silverAlumMat);
  }
  addBox(upperFacade, 0.32, 0.16, 46.8, -6.32, 7.58, -80.1, silverAlumMat);

  // Floors 3-4: 9 alternating vertical columns of dark-grey perforated diamond lattice screens + recessed guestroom windows
  for (let i = 0; i < 9; i += 1) {
    const lz = -59.2 - i * 5.2;
    addBox(upperFacade, 0.26, 6.4, 2.45, -6.32, 10.95, lz, neoLatticeMat, true);
    // Recessed guestroom window right beside each lattice screen
    if (lz - 2.6 > -103.0) {
      addBox(upperFacade, 0.18, 1.95, 1.85, -6.42, 9.5, lz - 2.6, tintedGlassMat);
      addBox(upperFacade, 0.18, 1.95, 1.85, -6.42, 12.4, lz - 2.6, tintedGlassMat);
    }
  }

  // Long projecting silver-gray framed tinted-glass horizontal ribbon box across Floor 4 (localZ: -74.0 .. -103.0)
  addBox(upperFacade, 0.85, 2.65, 29.2, -6.05, 12.6, -88.5, ribbonFrameMat, true);
  addBox(upperFacade, 0.9, 2.25, 28.6, -6.0, 12.6, -88.5, tintedGlassMat);
  for (let mz = -75.0; mz >= -102.5; mz -= 3.4) {
    addBox(upperFacade, 0.94, 2.28, 0.1, -5.98, 12.6, mz, darkSteelMat);
  }

  // Upper and lower edges return around the projecting window band; this
  // catches light in profile rather than reading as a stripe on a flat wall.
  for (const yy of [11.36, 13.85]) {
    addBox(upperFacade, 1.03, 0.14, 29.35, -6.00, yy, -88.5, silverAlumMat);
  }

  // Floor 5 (Penthouse): Rhythmic tall narrow dark-framed rectangular windows
  for (let wz = -58.5; wz >= -102.0; wz -= 3.35) {
    addBox(upperFacade, 0.2, 2.05, 1.35, -6.42, 15.65, wz, tintedGlassMat);
  }

  // Iconic cantilevered sloped white-soffit overhanging roof canopy + 12 slender dark-steel perimeter columns
  const roofCanopy = addBox(upperFacade, 17.8, 0.42, 48.2, -12.6, 18.25, -80.1, soffitWhiteMat, true);
  roofCanopy.rotation.z = -0.012;
  addBox(upperFacade, 0.12, 0.19, 48.2, -3.69, 18.23, -80.1, darkSteelMat);
  for (let i = 0; i < 12; i += 1) {
    const cz = -57.2 - i * 4.18;
    addCyl(upperFacade, 0.08, 0.08, 4.4, 6, -4.35, 16.2, cz, darkSteelMat);
  }

  zone.add(upperFacade);
  signAtlas.finalize();

  const cullZones: NorthToBetuahCullZone[] = [
    { group: zone, minZ: -480.0, maxZ: -424.0, name: 'NeoHotelDipatiUkurZone' },
  ];

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    signAtlas.dispose();
  };

  return { group, carSlots, bikeSlots, cullZones, dispose };
}
