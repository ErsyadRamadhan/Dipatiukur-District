import * as THREE from 'three';
import { polishedFloor } from './floorMaterial';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { BetuahFanId, BetuahSeatPose, InteractablePart } from '../store/useLabStore';
import { buildBetuahUndergroundClub } from './betuahClub';
import { BetuahClubAudioEngine } from './betuahClubAudio';
import { buildBetuahDipatiUkurStreetscape } from './betuahDipatiUkur';
import { buildBetuahExterior } from './betuahExterior';
import { buildBetuahKitchenCooks } from './betuahKitchenCooks';
import { buildBetuahInteriorPhotoDetails } from './betuahInteriorPhotoDetails';
import { buildBetuahL1MenuPosters } from './betuahMenuPosters';
import { buildBetuahMotorcycleParking } from './betuahParking';
import { createBetuahOrderSlipTexture } from './BetuahFoodModels';
import { createBetuahPropTextures } from './betuahPropTextures';
import {
  buildRealisticCashierProps,
  buildRealisticDishwashPrepTable,
  buildRealisticEtalaseMakanan,
  buildRealisticHangingSachets,
  buildRealisticKeripikRack,
  buildRealisticKitchenProps,
  createBetuahRattanStoolFactory,
  enhanceDishwashSinkProps,
  populateRealisticFridgeDrinks,
  populateRealisticTableClutter,
  type BetuahPropContext,
} from './betuahProps';
import { createBetuahWeatheringTextures } from './betuahTextures';
import { BETUAH_TV_CHANNELS } from './betuahTvChannels';
import { batchStaticMeshes, freezeStaticTransforms, splitMultiMaterialMeshes, type StaticBatchResult } from './scenePerfUtils';
import {
  BETUAH_BOUNDS,
  BETUAH_CLUB_DOOR_BOUNDS,
  BETUAH_CLUB_STAIR_LOWER_BOUNDS,
  BETUAH_DEPTH,
  BETUAH_ENTRANCE_BOUNDS,
  BETUAH_L1_ETALASE_FRONT,
  BETUAH_L1_HEIGHT,
  BETUAH_L1_KULKAS,
  BETUAH_L1_RIGHT_TABLE,
  BETUAH_L1_SQUARE_TABLES,
  BETUAH_L2_BOUNDS,
  BETUAH_L2_CENTER_PILLAR,
  BETUAH_L2_CENTER_TABLES,
  BETUAH_L2_DISHWASH_BOUNDS,
  BETUAH_L2_DISHWASH_DIVIDER_BOUNDS,
  BETUAH_L2_TV_Z,
  BETUAH_L2_FLOOR_Y,
  BETUAH_L2_HEIGHT,
  BETUAH_L2_LEFT_TABLES,
  BETUAH_L2_RIGHT_TABLES,
  BETUAH_L2_WC_BOUNDS,
  BETUAH_ORIGIN,
  BETUAH_ROOF_Y,
  BETUAH_SLAB_THICKNESS,
  BETUAH_STAIR_BOUNDS,
  BETUAH_STAIR_LANDING_BOUNDS,
  BETUAH_STAIR_LOWER_BOUNDS,
  BETUAH_STAIR_MID_LANDING_BOUNDS,
  BETUAH_WIDTH,
  getBetuahTableById,
  type RectFurnitureSpec,
} from './betuahLayout';

export const BETUAH_STAIR_POSTER_URL = '/textures/betuah/poster_otot_hadid.jpg';
export const BETUAH_TABLE_EXTRAJOSS_URL = '/textures/betuah/table_extrajoss.jpg';

export const BETUAH_OPEN_SOURCE_MODELS = {
  table: '/models/betuah/table.glb',
  stoolBarSquare: '/models/betuah/stoolBarSquare.glb',
  chairDesk: '/models/betuah/chairDesk.glb',
  kitchenFridgeLarge: '/models/betuah/kitchenFridgeLarge.glb',
  kitchenSink: '/models/betuah/kitchenSink.glb',
  toiletSquare: '/models/betuah/toiletSquare.glb',
  bathroomSink: '/models/betuah/bathroomSink.glb',
  bathroomMirror: '/models/betuah/bathroomMirror.glb',
  laptop: '/models/betuah/laptop.glb',
  pottedPlant: '/models/betuah/pottedPlant.glb',
  trashcan: '/models/betuah/trashcan.glb',
  dishrackPlates: '/models/betuah/dishrack_plates.gltf',
  foodDinner: '/models/betuah/food_dinner.gltf',
  foodStew: '/models/betuah/food_stew.gltf',
  potStew: '/models/betuah/pot_A_stew.gltf',
  ketchup: '/models/betuah/ketchup.gltf',
  baksoStool: '/models/betuah/Stool.glb',
  curtainSingle: '/models/betuah/Curtains_Single.glb',
  shelfLarge: '/models/betuah/Shelf_Large.glb',
  pantryFridge: '/models/betuah/Kitchen_Fridge.glb',
  serviceDoor: '/models/betuah/Door_2.glb',
  ceilingFan: '/models/betuah/ceilingFan.glb',
} as const;

export type BetuahModelKey = keyof typeof BETUAH_OPEN_SOURCE_MODELS;

export interface BetuahBuildOptions {
  autoLoadAssets?: boolean;
  embeddedInMainWorld?: boolean;
}

export interface BetuahUpdateState {
  wcDoorOpen: boolean;
  clubDoorOpen?: boolean;
  clubProximity?: number;
  inClub?: boolean;
  syncedNowMs?: number;
  clubTrackSrc?: string | null;
  clubTrackTitle?: string;
  clubMusicPlaying?: boolean;
  clubTrackStartedAt?: number;
  fansOn?: Partial<Record<BetuahFanId, boolean>>;
  tvPoweredOn?: boolean;
  tvChannelIndex?: number;
  tvMuted?: boolean;
  tvVolume?: number;
  tvExternalOverlayActive?: boolean;
  audioVolume?: number;
  audioMuted?: boolean;
  inBetuah?: boolean;
  distanceToVenue?: number;
  floor?: 1 | 2;
}

export interface BetuahHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  assetsReady: Promise<void>;
  setGeometryVisible: (visible: boolean) => void;
  isGeometryVisible: () => boolean;
  update: (state: BetuahUpdateState, dtSec: number) => void;
  dispose: () => void;
}

function registerInteractable(
  list: THREE.Object3D[],
  mesh: THREE.Object3D,
  part: InteractablePart
): void {
  mesh.userData = { pcId: null, part, active: true };
  list.push(mesh);
}

export function buildBetuahVenue(
  scene: THREE.Scene,
  options: BetuahBuildOptions = {}
): BetuahHandle {
  const group = new THREE.Group();
  group.name = 'RumahMakanBetuahGroup';
  const interactables: THREE.Object3D[] = [];

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const createdTextures: THREE.Texture[] = [];
  const loadedRoots: THREE.Object3D[] = [];
  let disposed = false;

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    materials.push(mat);
    return mat;
  };
  const trackTex = <T extends THREE.Texture>(tex: T): T => {
    createdTextures.push(tex);
    return tex;
  };
  const sharedHitboxMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));

  interface ModelSlotSpec {
    modelKey: BetuahModelKey;
    slotGroup: THREE.Group;
    fallbackGroup: THREE.Group;
    width: number;
    height: number;
    depth: number;
    uniform?: boolean;
    tintHex?: number;
    tintBlend?: number;
    roughnessOverride?: number;
  }

  const pendingSlots = new Map<BetuahModelKey, ModelSlotSpec[]>();

  const registerModelSlot = (
    parent: THREE.Object3D,
    modelKey: BetuahModelKey,
    x: number,
    y: number,
    z: number,
    rotY: number,
    width: number,
    height: number,
    depth: number,
    opts: {
      name?: string;
      uniform?: boolean;
      tintHex?: number;
      tintBlend?: number;
      roughnessOverride?: number;
    } = {}
  ): { slotGroup: THREE.Group; fallbackGroup: THREE.Group } => {
    const slotGroup = new THREE.Group();
    if (opts.name) slotGroup.name = opts.name;
    slotGroup.position.set(x, y, z);
    slotGroup.rotation.y = rotY;

    const fallbackGroup = new THREE.Group();
    slotGroup.add(fallbackGroup);
    parent.add(slotGroup);

    const list = pendingSlots.get(modelKey) ?? [];
    list.push({
      modelKey,
      slotGroup,
      fallbackGroup,
      width,
      height,
      depth,
      uniform: opts.uniform,
      tintHex: opts.tintHex,
      tintBlend: opts.tintBlend,
      roughnessOverride: opts.roughnessOverride,
    });
    pendingSlots.set(modelKey, list);
    return { slotGroup, fallbackGroup };
  };

  const populateSlot = (template: THREE.Group, slot: ModelSlotSpec): void => {
    const clone = template.clone(true);
    const tintColor = slot.tintHex !== undefined ? new THREE.Color(slot.tintHex) : null;
    const blend = slot.tintBlend ?? 0.82;

    if (tintColor || slot.roughnessOverride !== undefined) {
      clone.traverse((child) => {
        if (!(child instanceof THREE.Mesh) || !child.material) return;
        const applyMat = (orig: THREE.Material): THREE.Material => {
          const next = orig.clone();
          if (next instanceof THREE.MeshStandardMaterial) {
            if (tintColor) {
              next.color.lerp(tintColor, blend);
            }
            if (slot.roughnessOverride !== undefined) {
              next.roughness = slot.roughnessOverride;
            }
          }
          trackMat(next);
          return next;
        };
        if (Array.isArray(child.material)) {
          child.material = child.material.map(applyMat);
        } else {
          child.material = applyMat(child.material);
        }
      });
    }

    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.x > 1e-4 && size.y > 1e-4 && size.z > 1e-4) {
      if (slot.uniform) {
        const s = Math.min(slot.width / size.x, slot.height / size.y, slot.depth / size.z);
        clone.scale.setScalar(s);
      } else {
        clone.scale.set(slot.width / size.x, slot.height / size.y, slot.depth / size.z);
      }
      clone.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(clone);
      const center = new THREE.Vector3();
      scaledBox.getCenter(center);
      clone.position.set(-center.x, -scaledBox.min.y, -center.z);
    }

    slot.fallbackGroup.visible = false;
    slot.slotGroup.remove(slot.fallbackGroup);
    slot.slotGroup.add(clone);
    freezeStaticTransforms(clone);
  };

  // Weathered procedural PBR texture pack (deterministic, jsdom-safe)
  const weatheredTex = createBetuahWeatheringTextures();

  // Shared materials (crisp uniform wall paint + matching L1/L2 Betuah environment)
  const l2FloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: weatheredTex.l2TerracottaMap ?? undefined,
      roughnessMap: weatheredTex.l2TerracottaRoughness ?? undefined,
      bumpMap: weatheredTex.l2TerracottaBump ?? undefined,
      bumpScale: 0.012,
      roughness: 0.68,
      metalness: 0.05,
    })
  );
  // L1 glossy off-white 40x40cm square ceramic tile floor (Photo 7: aafeb123.jpg)
  let l1WhiteTileTex: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const tc = document.createElement('canvas');
    tc.width = 256;
    tc.height = 256;
    let tctx: CanvasRenderingContext2D | null = null;
    try {
      tctx = tc.getContext('2d');
    } catch {
      tctx = null;
    }
    if (tctx) {
      tctx.fillStyle = '#edf1f5';
      tctx.fillRect(0, 0, 256, 256);
      tctx.fillStyle = '#f5f7fa';
      tctx.fillRect(4, 4, 120, 120);
      tctx.fillRect(132, 132, 120, 120);
      tctx.fillStyle = '#eef2f6';
      tctx.fillRect(132, 4, 120, 120);
      tctx.fillRect(4, 132, 120, 120);
      // Crisp ceramic grout lines
      tctx.fillStyle = '#94a3b8';
      tctx.fillRect(0, 0, 256, 4);
      tctx.fillRect(0, 126, 256, 4);
      tctx.fillRect(0, 0, 4, 256);
      tctx.fillRect(126, 0, 4, 256);
      l1WhiteTileTex = trackTex(new THREE.CanvasTexture(tc));
      l1WhiteTileTex.wrapS = THREE.RepeatWrapping;
      l1WhiteTileTex.wrapT = THREE.RepeatWrapping;
      l1WhiteTileTex.repeat.set(13, 15);
      l1WhiteTileTex.colorSpace = THREE.SRGBColorSpace;
      l1WhiteTileTex.anisotropy = 4;
      l1WhiteTileTex.needsUpdate = true;
    }
  }
  const l1WhiteTileMat = trackMat(
    polishedFloor({
      color: 0xffffff,
      map: l1WhiteTileTex ?? undefined,
      roughness: 0.34,
    })
  );
  const formicaPaleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdce5dd,
      roughness: 0.32,
      metalness: 0.04,
    })
  );
  const l2CeilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: weatheredTex.l2CeilingMap ?? undefined,
      bumpMap: weatheredTex.l2CeilingBump ?? undefined,
      bumpScale: 0.018,
      roughnessMap: weatheredTex.l2CeilingRoughness ?? undefined,
      roughness: 0.92,
      metalness: 0.01,
    })
  );
  const triColorWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: weatheredTex.triColorWallMap ? 0xffffff : 0xdc2626,
      map: weatheredTex.triColorWallMap ?? undefined,
      bumpMap: weatheredTex.triColorWallBump ?? undefined,
      bumpScale: 0.004,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  const redWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      bumpMap: weatheredTex.triColorWallBump ?? undefined,
      bumpScale: 0.004,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  const yellowBandWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      bumpMap: weatheredTex.triColorWallBump ?? undefined,
      bumpScale: 0.004,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  const greenWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      bumpMap: weatheredTex.triColorWallBump ?? undefined,
      bumpScale: 0.004,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  const greenParapetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: weatheredTex.greenParapetMap ? 0xffffff : 0x16a34a,
      map: weatheredTex.greenParapetMap ?? undefined,
      bumpMap: weatheredTex.triColorWallBump ?? undefined,
      bumpScale: 0.004,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  const yellowTableMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: weatheredTex.yellowTableMap ? 0xffffff : 0xf2c21a,
      map: weatheredTex.yellowTableMap ?? undefined,
      roughness: 0.42,
      metalness: 0.06,
    })
  );
  // Glossy ExtraJoss vinyl table covers (full 16:9 for rectangular tables, center-cropped for square tables)
  const extraJossRectMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: weatheredTex.yellowTableMap ? 0xffffff : 0xfacc15,
      map: weatheredTex.yellowTableMap ?? undefined,
      roughness: 0.28,
      metalness: 0.04,
    })
  );
  const extraJossSquareMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: weatheredTex.yellowTableMap ? 0xffffff : 0xfacc15,
      map: weatheredTex.yellowTableMap ?? undefined,
      roughness: 0.28,
      metalness: 0.04,
    })
  );
  const shouldLoadTableBanner =
    options.autoLoadAssets !== false &&
    !(typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent));
  if (shouldLoadTableBanner) {
    try {
      const tableBannerLoader = new THREE.TextureLoader();
      tableBannerLoader.load(
        BETUAH_TABLE_EXTRAJOSS_URL,
        (loadedTex) => {
          if (disposed) {
            loadedTex.dispose();
            return;
          }
          loadedTex.colorSpace = THREE.SRGBColorSpace;
          loadedTex.anisotropy = 4;
          loadedTex.wrapS = THREE.ClampToEdgeWrapping;
          loadedTex.wrapT = THREE.ClampToEdgeWrapping;
          loadedTex.needsUpdate = true;
          trackTex(loadedTex);

          // Center-cropped clone for square tables so logos & characters are never horizontally squished
          const squareTex = loadedTex.clone();
          squareTex.colorSpace = THREE.SRGBColorSpace;
          squareTex.anisotropy = 4;
          squareTex.wrapS = THREE.ClampToEdgeWrapping;
          squareTex.wrapT = THREE.ClampToEdgeWrapping;
          squareTex.repeat.set(0.62, 1);
          squareTex.offset.set(0.19, 0);
          squareTex.needsUpdate = true;
          trackTex(squareTex);

          extraJossRectMat.color.setHex(0xffffff);
          extraJossRectMat.map = loadedTex;
          extraJossRectMat.needsUpdate = true;

          extraJossSquareMat.color.setHex(0xffffff);
          extraJossSquareMat.map = squareTex;
          extraJossSquareMat.needsUpdate = true;
        },
        undefined,
        () => {
          // Keep yellow laminated fallback cleanly on network/test error
        }
      );
    } catch {
      // Ignore loader errors in headless environments
    }
  }
  const bambooBlindMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: weatheredTex.bambooBlindMap ?? undefined,
      transparent: true,
      alphaTest: 0.16,
      side: THREE.DoubleSide,
      roughness: 0.92,
    })
  );
  const balconyWireMeshMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: weatheredTex.balconyWireMeshMap ?? undefined,
      transparent: true,
      alphaTest: 0.12,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.42,
    })
  );
  const polycarbonateAwningMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: weatheredTex.polycarbonateAwningMap ?? undefined,
      emissive: 0xcbe0f8,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.48,
      roughness: 0.28,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );
  const redCurtainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc92222,
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const fanBladeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9bfb0,
      roughness: 0.62,
      metalness: 0.18,
    })
  );
  const wetFloorMat = trackMat(
    polishedFloor({
      color: 0xf4f7f8,
      map: weatheredTex.wetTileMap ?? undefined,
      roughness: 0.3,
    })
  );
  const creamWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: weatheredTex.creamWallMap ?? undefined,
      bumpMap: weatheredTex.creamWallBump ?? undefined,
      bumpScale: 0.012,
      roughness: 0.9,
      metalness: 0.02,
    })
  );
  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf3eee4,
      map: weatheredTex.l2CeilingMap ?? undefined,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const woodBrownMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: weatheredTex.weatheredWoodMap ?? undefined,
      roughness: 0.64,
      metalness: 0.05,
    })
  );
  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f6e56,
      map: weatheredTex.weatheredWoodMap ?? undefined,
      roughness: 0.72,
      metalness: 0.04,
    })
  );
  const chairSeatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x733a1b,
      roughness: 0.64,
      metalness: 0.05,
    })
  );
  const baksoPlasticMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd62626,
      roughness: 0.44,
      metalness: 0.03,
    })
  );
  const etalaseYellowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeeb816,
      roughness: 0.44,
      metalness: 0.12,
    })
  );
  const kulkasBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.4,
      metalness: 0.18,
    })
  );
  const metalChromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0d7df,
      roughness: 0.34,
      metalness: 0.74,
    })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a313a,
      roughness: 0.54,
      metalness: 0.54,
    })
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdff2ff,
      transparent: true,
      opacity: 0.36,
      roughness: 0.14,
      metalness: 0.06,
      side: THREE.DoubleSide,
    })
  );
  const stairTreadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: weatheredTex.weatheredStairTreadMap ?? undefined,
      roughness: 0.78,
      metalness: 0.05,
    })
  );
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: weatheredTex.weatheredSidewalkMap ?? undefined,
      roughness: 0.94,
      metalness: 0.03,
    })
  );
  const ceramicWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f3f5,
      roughness: 0.36,
      metalness: 0.06,
    })
  );
  const wcDoorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: weatheredTex.weatheredServiceDoorMap ?? undefined,
      roughness: 0.64,
      metalness: 0.05,
    })
  );
  const lampEmissiveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xffedd5,
      emissiveIntensity: 0.95,
      roughness: 0.24,
    })
  );
  const darkCableMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2024,
      roughness: 0.78,
      metalness: 0.08,
    })
  );
  const rustTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c4738,
      roughness: 0.82,
      metalness: 0.38,
    })
  );
  const grimeDecalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2b221a,
      map: weatheredTex.grimeDecalMap ?? undefined,
      transparent: true,
      opacity: 0.72,
      roughness: 0.95,
      metalness: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide,
    })
  );
  const wetPuddleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5e7c92,
      map: weatheredTex.grimeDecalMap ?? undefined,
      transparent: true,
      opacity: 0.34,
      roughness: 0.1,
      metalness: 0.15,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Reusable helpers
  const addBox = (
    parent: THREE.Object3D,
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
    parent.add(mesh);
    return mesh;
  };

  const propTex = createBetuahPropTextures();
  const propCtx: BetuahPropContext = {
    trackGeo,
    trackMat,
    addBox,
    propTex,
    mats: {
      metalChromeMat,
      darkMetalMat,
      ceramicWhiteMat,
      woodBrownMat,
      darkWoodMat,
      etalaseYellowMat,
      kulkasBlueMat,
      baksoPlasticMat,
      yellowBandWallMat,
      glassMat,
    },
  };

  const createRattanStool = createBetuahRattanStoolFactory(propCtx);
  const stoolSeatHitboxGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.48, 0.42));

  const addPlasticBaksoStool = (
    parent: THREE.Object3D,
    x: number,
    floorY: number,
    z: number,
    name: string,
    _tintHex = 0x7e543e,
    wearSeed = 0,
    seatTarget?: { lookX: number; lookZ: number; floor: 1 | 2 }
  ): THREE.Group => {
    const stool = createRattanStool(parent, x, floorY, z, name, wearSeed);
    if (seatTarget) {
      const seatHitbox = new THREE.Mesh(stoolSeatHitboxGeo, sharedHitboxMat);
      seatHitbox.name = 'BetuahChairHitbox';
      seatHitbox.position.set(0, 0.24, 0);
      const seatPose: BetuahSeatPose = {
        x,
        y: floorY + 1.18,
        z,
        yaw: Math.atan2(-(seatTarget.lookX - x), -(seatTarget.lookZ - z)),
        floor: seatTarget.floor,
      };
      registerInteractable(interactables, seatHitbox, 'BETUAH_CHAIR');
      seatHitbox.userData.seatPose = seatPose;
      stool.add(seatHitbox);
    }
    return stool;
  };

  const diningTops = new THREE.Group();
  const addDiningTable = (
    parent: THREE.Object3D,
    spec: RectFurnitureSpec,
    floorY: number,
    seatingMode: 'PLASTIC_BAKSO_L1' | 'PLASTIC_BAKSO_L2' | 'NONE',
    tableIndex = 0
  ): void => {
    const tableHeight = 0.76;
    const topThickness = 0.055;
    const isLongZ = spec.depth > spec.width;
    const tableRotY = isLongZ ? Math.PI / 2 : 0;
    const localWidth = isLongZ ? spec.depth : spec.width;
    const localDepth = isLongZ ? spec.width : spec.depth;
    const aspectRatio = localWidth / Math.max(0.01, localDepth);

    if (aspectRatio >= 1.35) {
      const { slotGroup, fallbackGroup } = registerModelSlot(
        parent,
        'table',
        spec.x,
        floorY,
        spec.z,
        tableRotY,
        localWidth,
        tableHeight,
        localDepth,
        {
          name: 'BetuahDiningTable',
          uniform: false,
          tintHex: 0x9a5528,
          tintBlend: 0.84,
          roughnessOverride: 0.54,
        }
      );

      // Fallback tabletop + 4 legs aligned with table local axes
      addBox(
        fallbackGroup,
        localWidth,
        topThickness,
        localDepth,
        0,
        tableHeight - topThickness / 2,
        0,
        woodBrownMat
      );
      const legInsetX = Math.max(0.08, localWidth / 2 - 0.09);
      const legInsetZ = Math.max(0.08, localDepth / 2 - 0.09);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(
            fallbackGroup,
            0.06,
            tableHeight - topThickness,
            0.06,
            sx * legInsetX,
            (tableHeight - topThickness) / 2,
            sz * legInsetZ,
            darkWoodMat
          );
        }
      }

      // Keep the fixed laminate separate from replaceable GLB table bases.
      // - West L2 balcony long tables (l2-tbl-left-mid / low): pale grey-mint Formica (Photos 5 & 6)
      // - Other customer dining tables: yellow ExtraJoss vinyl; cashier counter: plain yellow
      const isWestFormicaTable =
        spec.id === 'l2-tbl-left-mid' || spec.id === 'l2-tbl-left-low';
      const rectTopMesh = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(localWidth - 0.006, 0.008, localDepth - 0.02)),
        seatingMode === 'NONE'
          ? yellowTableMat
          : isWestFormicaTable
            ? [
                woodBrownMat,
                woodBrownMat,
                formicaPaleMat,
                woodBrownMat,
                woodBrownMat,
                woodBrownMat,
              ]
            : [
                yellowTableMat,
                yellowTableMat,
                extraJossRectMat,
                yellowTableMat,
                yellowTableMat,
                yellowTableMat,
              ]
      );
      rectTopMesh.position.set(0, tableHeight + 0.004, 0);
      if (seatingMode === 'NONE') {
        rectTopMesh.name = 'BetuahCashierTop';
        slotGroup.add(rectTopMesh);
      } else {
        const top = new THREE.Group();
        top.name = isWestFormicaTable ? 'BetuahTableFormicaTop' : 'BetuahTableExtraJossTop';
        top.position.copy(slotGroup.position);
        top.quaternion.copy(slotGroup.quaternion);
        top.add(rectTopMesh);
        diningTops.add(top);
      }
    } else {
      // Square table built unstretched (avoid stretching 1.88:1 rectangular table.glb onto 1:1)
      const squareTableGroup = new THREE.Group();
      squareTableGroup.name = 'BetuahDiningTable';
      squareTableGroup.position.set(spec.x, floorY, spec.z);
      squareTableGroup.rotation.y = 0;

      addBox(
        squareTableGroup,
        localWidth,
        topThickness,
        localDepth,
        0,
        tableHeight - topThickness / 2,
        0,
        woodBrownMat
      );
      const legInsetX = Math.max(0.08, localWidth / 2 - 0.09);
      const legInsetZ = Math.max(0.08, localDepth / 2 - 0.09);
      const legH = tableHeight - topThickness;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(
            squareTableGroup,
            0.06,
            legH,
            0.06,
            sx * legInsetX,
            legH / 2,
            sz * legInsetZ,
            darkWoodMat
          );
        }
      }
      // Under-table wooden apron beams spanning cleanly between legs
      const apronY = tableHeight - topThickness - 0.038;
      addBox(squareTableGroup, legInsetX * 2 - 0.04, 0.075, 0.032, 0, apronY, legInsetZ, darkWoodMat);
      addBox(squareTableGroup, legInsetX * 2 - 0.04, 0.075, 0.032, 0, apronY, -legInsetZ, darkWoodMat);
      addBox(squareTableGroup, 0.032, 0.075, legInsetZ * 2 - 0.04, legInsetX, apronY, 0, darkWoodMat);
      addBox(squareTableGroup, 0.032, 0.075, legInsetZ * 2 - 0.04, -legInsetX, apronY, 0, darkWoodMat);

      const squareTopMesh = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(localWidth - 0.006, 0.008, localDepth - 0.02)),
        seatingMode === 'NONE'
          ? yellowTableMat
          : [
              yellowTableMat,
              yellowTableMat,
              extraJossSquareMat,
              yellowTableMat,
              yellowTableMat,
              yellowTableMat,
            ]
      );
      squareTopMesh.name = seatingMode === 'NONE' ? 'BetuahCashierTop' : 'BetuahTableExtraJossTop';
      squareTopMesh.position.set(0, tableHeight + 0.004, 0);
      squareTableGroup.add(squareTopMesh);
      parent.add(squareTableGroup);
    }

    if (seatingMode === 'NONE') return;

    // Tabletop interactable hitbox so players carrying Indomie / Es Teh can place it cleanly on any dining table
    const tableHitMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.width + 0.04, 0.14, spec.depth + 0.04)),
      sharedHitboxMat
    );
    tableHitMesh.name = 'BetuahTableHitbox';
    tableHitMesh.position.set(spec.x, floorY + tableHeight + 0.04, spec.z);
    registerInteractable(interactables, tableHitMesh, 'BETUAH_TABLE');
    tableHitMesh.userData.tableTopY = floorY + tableHeight + 0.008;
    tableHitMesh.userData.tableFloor = seatingMode === 'PLASTIC_BAKSO_L2' ? 2 : 1;
    const numberedTable = getBetuahTableById(spec.id);
    if (numberedTable) {
      tableHitMesh.userData.tableNumber = numberedTable.number;
      const tentGroup = new THREE.Group();
      tentGroup.name = 'BetuahTableNumberTent';
      tentGroup.userData.tableNumber = numberedTable.number;
      const tentX = spec.x - spec.width / 2 + 0.14;
      const tentZ = spec.z - spec.depth / 2 + 0.14;
      const tentY = floorY + tableHeight + 0.008;
      tentGroup.position.set(tentX, tentY, tentZ);

      let tentTex: THREE.CanvasTexture | null = null;
      if (typeof document !== 'undefined') {
        const tc = document.createElement('canvas');
        tc.width = 128;
        tc.height = 128;
        let tctx: CanvasRenderingContext2D | null = null;
        try {
          tctx = tc.getContext('2d');
        } catch {
          tctx = null;
        }
        if (tctx) {
          tctx.fillStyle = '#991B1B';
          tctx.fillRect(0, 0, 128, 128);
          tctx.fillStyle = '#FEF3C7';
          tctx.fillRect(8, 8, 112, 112);
          tctx.fillStyle = '#991B1B';
          tctx.fillRect(8, 8, 112, 32);
          tctx.fillStyle = '#FDE68A';
          tctx.font = 'bold 18px "Segoe UI", sans-serif';
          tctx.textAlign = 'center';
          tctx.fillText('MEJA', 64, 30);
          tctx.fillStyle = '#0F172A';
          tctx.font = 'bold 54px "Segoe UI", sans-serif';
          tctx.fillText(String(numberedTable.number).padStart(2, '0'), 64, 98);
          tentTex = trackTex(new THREE.CanvasTexture(tc));
          tentTex.colorSpace = THREE.SRGBColorSpace;
        }
      }
      const tentBaseMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.45 })
      );
      const tentFaceMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: tentTex ?? undefined,
          roughness: 0.35,
        })
      );
      // Small acrylic A-frame table number tent (0.08m wide x 0.095m tall)
      addBox(tentGroup, 0.082, 0.01, 0.056, 0, 0.005, 0, tentBaseMat);
      const faceFront = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.076, 0.088)), tentFaceMat);
      faceFront.position.set(0, 0.05, 0.015);
      faceFront.rotation.x = -0.22;
      tentGroup.add(faceFront);
      const faceBack = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.076, 0.088)), tentFaceMat);
      faceBack.position.set(0, 0.05, -0.015);
      faceBack.rotation.y = Math.PI;
      faceBack.rotation.x = -0.22;
      tentGroup.add(faceBack);
      parent.add(tentGroup);
    }
    parent.add(tableHitMesh);

    const isL2 = seatingMode === 'PLASTIC_BAKSO_L2';
    const stoolName = isL2 ? 'BetuahL2Chair' : 'BetuahL1PlasticStool';
    const stoolTint = isL2 ? (tableIndex % 2 === 0 ? 0x27272a : 0x7c5332) : 0xdc2626;
    const offset = 0.24;
    const seatFloor: 1 | 2 = isL2 ? 2 : 1;

    if (spec.depth > spec.width * 1.45) {
      const rows = spec.depth > 2.2 ? [-0.72, 0, 0.72] : [-0.48, 0.48];
      for (const [ri, rz] of rows.entries()) {
        const seatTarget = { lookX: spec.x, lookZ: spec.z + rz, floor: seatFloor };
        addPlasticBaksoStool(parent, spec.x - spec.width / 2 - offset, floorY, spec.z + rz, stoolName, stoolTint, tableIndex * 7 + ri * 2 + 1, seatTarget);
        addPlasticBaksoStool(parent, spec.x + spec.width / 2 + offset, floorY, spec.z + rz, stoolName, stoolTint, tableIndex * 7 + ri * 2 + 2, seatTarget);
      }
    } else if (spec.width > spec.depth * 1.45) {
      const cols = spec.width > 1.9 ? [-0.68, 0, 0.68] : [-0.44, 0.44];
      for (const [ci, cx] of cols.entries()) {
        const seatTarget = { lookX: spec.x + cx, lookZ: spec.z, floor: seatFloor };
        addPlasticBaksoStool(parent, spec.x + cx, floorY, spec.z - spec.depth / 2 - offset, stoolName, stoolTint, tableIndex * 9 + ci * 2 + 1, seatTarget);
        addPlasticBaksoStool(parent, spec.x + cx, floorY, spec.z + spec.depth / 2 + offset, stoolName, stoolTint, tableIndex * 9 + ci * 2 + 2, seatTarget);
      }
    } else {
      // Square table: 4 plastic bakso stools around all 4 sides
      const seatTarget = { lookX: spec.x, lookZ: spec.z, floor: seatFloor };
      addPlasticBaksoStool(parent, spec.x, floorY, spec.z - spec.depth / 2 - offset, stoolName, stoolTint, tableIndex * 5 + 1, seatTarget);
      addPlasticBaksoStool(parent, spec.x, floorY, spec.z + spec.depth / 2 + offset, stoolName, stoolTint, tableIndex * 5 + 2, seatTarget);
      addPlasticBaksoStool(parent, spec.x - spec.width / 2 - offset, floorY, spec.z, stoolName, stoolTint, tableIndex * 5 + 3, seatTarget);
      addPlasticBaksoStool(parent, spec.x + spec.width / 2 + offset, floorY, spec.z, stoolName, stoolTint, tableIndex * 5 + 4, seatTarget);
    }
  };

  // =========================================================================
  // 1. FLOOR SLABS & PERIMETER WALLS (L1 + L2)
  // =========================================================================

  // L1 ground floor (bright white 40x40cm square ceramic tiles matching Photo 7 aafeb123.jpg)
  const l1FloorSlab = addBox(
    group,
    BETUAH_WIDTH + 0.16,
    0.16,
    BETUAH_DEPTH + 0.08,
    BETUAH_ORIGIN.x,
    -0.08,
    BETUAH_ORIGIN.z - 0.04,
    l1WhiteTileMat
  );
  l1FloorSlab.name = 'BetuahL1FloorSlab';

  // Exterior entrance sidewalk porch south of Pintu Masuk L1
  addBox(
    group,
    BETUAH_WIDTH + 2.4,
    0.14,
    3.2,
    BETUAH_ORIGIN.x,
    -0.07,
    BETUAH_BOUNDS.maxZ + 1.6,
    sidewalkMat
  );

  // =========================================================================
  // 1A. LANTAI 1 PERIMETER WALLS & ROOF SLAB (z in [-6.0, +6.0], y = 0..3.34)
  // =========================================================================
  // L1 North back wall (z = -6.0) - matching crisp Red-Yellow-Green tri-color wall
  const l1NorthWall = addBox(
    group,
    BETUAH_WIDTH + 0.32,
    BETUAH_L2_FLOOR_Y,
    0.16,
    BETUAH_ORIGIN.x,
    BETUAH_L2_FLOOR_Y / 2,
    BETUAH_BOUNDS.minZ - 0.08,
    triColorWallMat
  );
  l1NorthWall.name = 'BetuahL1NorthWall';
  // L1 East wall (+X = 45.2, exact depth BETUAH_DEPTH so zero corner overlap)
  const l1EastWall = addBox(
    group,
    0.16,
    BETUAH_L2_FLOOR_Y,
    BETUAH_DEPTH,
    BETUAH_BOUNDS.maxX + 0.08,
    BETUAH_L2_FLOOR_Y / 2,
    BETUAH_ORIGIN.z,
    triColorWallMat
  );
  l1EastWall.name = 'BetuahL1EastWall';
  // L1 West wall (-X = 34.8, exact depth BETUAH_DEPTH so zero corner overlap)
  const l1WestWall = addBox(
    group,
    0.16,
    BETUAH_L2_FLOOR_Y,
    BETUAH_DEPTH,
    BETUAH_BOUNDS.minX - 0.08,
    BETUAH_L2_FLOOR_Y / 2,
    BETUAH_ORIGIN.z,
    triColorWallMat
  );
  l1WestWall.name = 'BetuahL1WestWall';
  // L1 South storefront (z = +6.0): completely open (no front wall, only top ceiling fascia trim)
  const l1SouthOpenHeader = addBox(
    group,
    BETUAH_WIDTH + 0.32,
    BETUAH_SLAB_THICKNESS,
    0.16,
    BETUAH_ORIGIN.x,
    BETUAH_L1_HEIGHT + BETUAH_SLAB_THICKNESS / 2,
    BETUAH_BOUNDS.maxZ + 0.08,
    redWallMat
  );
  l1SouthOpenHeader.name = 'BetuahL1SouthOpenHeader';

  // L1 Roof slabs (matching L2 gypsum ceiling with stairhead cutout at Back-Center/Back-Right; tucked 4cm into perimeter walls)
  addBox(
    group,
    BETUAH_WIDTH + 0.08,
    BETUAH_SLAB_THICKNESS,
    BETUAH_BOUNDS.maxZ + 0.04 - BETUAH_STAIR_BOUNDS.maxZ,
    BETUAH_ORIGIN.x,
    BETUAH_L1_HEIGHT + BETUAH_SLAB_THICKNESS / 2,
    (BETUAH_STAIR_BOUNDS.maxZ + BETUAH_BOUNDS.maxZ + 0.04) / 2,
    l2CeilingMat
  );
  addBox(
    group,
    BETUAH_STAIR_LANDING_BOUNDS.minX - (BETUAH_BOUNDS.minX - 0.04),
    BETUAH_SLAB_THICKNESS,
    BETUAH_STAIR_BOUNDS.maxZ - (BETUAH_BOUNDS.minZ - 0.04),
    (BETUAH_BOUNDS.minX - 0.04 + BETUAH_STAIR_LANDING_BOUNDS.minX) / 2,
    BETUAH_L1_HEIGHT + BETUAH_SLAB_THICKNESS / 2,
    (BETUAH_BOUNDS.minZ - 0.04 + BETUAH_STAIR_BOUNDS.maxZ) / 2,
    l2CeilingMat
  );

  // Flat Top Stair Landing Slab (y = 3.34) + Raised Stairhead Dormer Enclosure (y = 3.34..6.34)
  const landingW = BETUAH_STAIR_LANDING_BOUNDS.maxX - BETUAH_STAIR_LANDING_BOUNDS.minX;
  const landingMinZ = BETUAH_BOUNDS.minZ - 0.04;
  const landingD = BETUAH_STAIR_BOUNDS.maxZ - landingMinZ;
  const landingCx = (BETUAH_STAIR_LANDING_BOUNDS.minX + BETUAH_STAIR_LANDING_BOUNDS.maxX) / 2;
  const landingCz = (landingMinZ + BETUAH_STAIR_BOUNDS.maxZ) / 2;
  addBox(
    group,
    landingW,
    BETUAH_SLAB_THICKNESS,
    landingD,
    landingCx,
    BETUAH_L1_HEIGHT + BETUAH_SLAB_THICKNESS / 2,
    landingCz,
    l2CeilingMat
  );
  const landingTileMinZ = BETUAH_BOUNDS.minZ - 0.005;
  const landingTileD = BETUAH_STAIR_BOUNDS.maxZ - landingTileMinZ;
  const landingTileCz = (landingTileMinZ + BETUAH_STAIR_BOUNDS.maxZ) / 2;
  addBox(
    group,
    landingW,
    0.018,
    landingTileD,
    landingCx,
    BETUAH_L2_FLOOR_Y + 0.005,
    landingTileCz,
    l2FloorMat
  );

  const dormerMinX = BETUAH_STAIR_LANDING_BOUNDS.minX;
  const dormerMaxX = BETUAH_BOUNDS.maxX;
  const dormerW = dormerMaxX - dormerMinX;
  const dormerCx = (dormerMinX + dormerMaxX) / 2;
  const dormerSouthMaxZ = BETUAH_STAIR_BOUNDS.maxZ + 0.14;
  const dormerCeilMinZ = BETUAH_L2_BOUNDS.maxZ + 0.2;
  // Dormer ceiling (butts flush with L2 ceiling at z = -5.80), south wall, west wall, east wall (flush with L1/L2 East walls)
  addBox(
    group,
    dormerW + 0.32,
    0.14,
    dormerSouthMaxZ - dormerCeilMinZ,
    dormerCx,
    BETUAH_ROOF_Y + 0.07,
    (dormerCeilMinZ + dormerSouthMaxZ) / 2,
    l2CeilingMat
  );
  addBox(
    group,
    dormerW,
    BETUAH_L2_HEIGHT,
    0.14,
    dormerCx,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    BETUAH_STAIR_BOUNDS.maxZ + 0.07,
    triColorWallMat
  );
  addBox(
    group,
    0.16,
    BETUAH_L2_HEIGHT,
    dormerSouthMaxZ - (BETUAH_BOUNDS.minZ - 0.04),
    dormerMinX - 0.08,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    (BETUAH_BOUNDS.minZ - 0.04 + dormerSouthMaxZ) / 2,
    triColorWallMat
  );
  addBox(
    group,
    0.16,
    BETUAH_L2_HEIGHT,
    dormerSouthMaxZ - BETUAH_BOUNDS.minZ,
    dormerMaxX + 0.08,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    (BETUAH_BOUNDS.minZ + dormerSouthMaxZ) / 2,
    triColorWallMat
  );

  // =========================================================================
  // 1B. STAGGERED LANTAI 2 SHELL (z in [-18.0, -6.0], y = 3.34..6.34)
  // =========================================================================
  const l2CenterZ = (BETUAH_L2_BOUNDS.minZ + BETUAH_L2_BOUNDS.maxZ) / 2; // -12.0

  // Hillside weathered concrete substructure shell below L2 (strictly behind L1 North wall z <= -6.16, top strictly at y = 3.16)
  // Hollowed inside to house the secret soundproof underground club while keeping outer exterior appearance identical.
  const subMinZ = BETUAH_L2_BOUNDS.minZ - 0.12;
  const subMaxZ = BETUAH_BOUNDS.minZ - 0.16;
  const subMinX = BETUAH_ORIGIN.x - (BETUAH_WIDTH + 0.24) / 2;
  const subMaxX = BETUAH_ORIGIN.x + (BETUAH_WIDTH + 0.24) / 2;
  const subH = BETUAH_L1_HEIGHT + 0.12;
  const subCy = (BETUAH_L1_HEIGHT - 0.2) / 2;
  const subWallT = 0.18;
  const subD = subMaxZ - subMinZ;
  const subCz = (subMinZ + subMaxZ) / 2;
  const l2Substructure = new THREE.Group();
  l2Substructure.name = 'BetuahL2ConcreteSubstructure';
  // West, North, South exterior foundation walls
  addBox(l2Substructure, subWallT, subH, subD, subMinX + subWallT / 2, subCy, subCz, creamWallMat);
  addBox(l2Substructure, BETUAH_WIDTH + 0.24, subH, subWallT, BETUAH_ORIGIN.x, subCy, subMinZ + subWallT / 2, creamWallMat);
  addBox(l2Substructure, BETUAH_WIDTH + 0.24, subH, subWallT, BETUAH_ORIGIN.x, subCy, subMaxZ - subWallT / 2, creamWallMat);
  // East foundation wall split around underground club stair doorway (z in [-16.85, -15.65], y in [0, 2.35])
  const clubOpenMinZ = BETUAH_CLUB_STAIR_LOWER_BOUNDS.minZ;
  const clubOpenMaxZ = BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ;
  const subEastSouthLen = subMaxZ - clubOpenMaxZ;
  addBox(
    l2Substructure,
    subWallT,
    subH,
    subEastSouthLen,
    subMaxX - subWallT / 2,
    subCy,
    clubOpenMaxZ + subEastSouthLen / 2,
    creamWallMat
  );
  const subEastNorthLen = clubOpenMinZ - subMinZ;
  addBox(
    l2Substructure,
    subWallT,
    subH,
    subEastNorthLen,
    subMaxX - subWallT / 2,
    subCy,
    subMinZ + subEastNorthLen / 2,
    creamWallMat
  );
  const subTopY = subCy + subH / 2;
  const subHeaderH = Math.max(0.08, subTopY - 3.04);
  addBox(
    l2Substructure,
    subWallT,
    subHeaderH,
    clubOpenMaxZ - clubOpenMinZ,
    subMaxX - subWallT / 2,
    3.04 + subHeaderH / 2,
    (clubOpenMinZ + clubOpenMaxZ) / 2,
    creamWallMat
  );
  group.add(l2Substructure);

  // L2 Main floor slab (ends at z = -6.04 so zero z-fighting against L1 North wall z = -6.00)
  // + warm terracotta tile finish extending to z = -6.005 so open stairwell lip is cleanly tiled
  const l2SlabMaxZ = BETUAH_L2_BOUNDS.maxZ - 0.04;
  const l2SlabDepth = l2SlabMaxZ - BETUAH_L2_BOUNDS.minZ;
  const l2SlabCenterZ = (BETUAH_L2_BOUNDS.minZ + l2SlabMaxZ) / 2;
  const l2TileMaxZ = BETUAH_L2_BOUNDS.maxZ - 0.005;
  const l2TileDepth = l2TileMaxZ - BETUAH_L2_BOUNDS.minZ;
  const l2TileCenterZ = (BETUAH_L2_BOUNDS.minZ + l2TileMaxZ) / 2;
  addBox(
    group,
    BETUAH_WIDTH,
    BETUAH_SLAB_THICKNESS,
    l2SlabDepth,
    BETUAH_ORIGIN.x,
    BETUAH_L1_HEIGHT + BETUAH_SLAB_THICKNESS / 2,
    l2SlabCenterZ,
    l2CeilingMat
  );
  addBox(
    group,
    BETUAH_WIDTH,
    0.018,
    l2TileDepth,
    BETUAH_ORIGIN.x,
    BETUAH_L2_FLOOR_Y + 0.005,
    l2TileCenterZ,
    l2FloorMat
  );

  // L2 Gypsum panel ceiling (y = 6.34)
  addBox(
    group,
    BETUAH_WIDTH + 0.4,
    0.16,
    BETUAH_DEPTH + 0.4,
    BETUAH_ORIGIN.x,
    BETUAH_ROOF_Y + 0.08,
    l2CenterZ,
    l2CeilingMat
  );

  // L2 South wall (West section only: x in [34.8, 39.25]; stairwell x in [39.25, 45.2] stays open directly into L2)
  const stairDoorMinX = BETUAH_STAIR_LANDING_BOUNDS.minX;
  const stairDoorMaxX = BETUAH_STAIR_LANDING_BOUNDS.maxX;
  const l2SouthWallDepth = 0.04;
  const l2SouthWallCenterZ = BETUAH_L2_BOUNDS.maxZ - 0.02;
  const l2SouthLeftWall = addBox(
    group,
    stairDoorMinX - BETUAH_L2_BOUNDS.minX,
    BETUAH_L2_HEIGHT,
    l2SouthWallDepth,
    (BETUAH_L2_BOUNDS.minX + stairDoorMinX) / 2,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    l2SouthWallCenterZ,
    triColorWallMat
  );
  l2SouthLeftWall.name = 'BetuahL2SouthLeftWall';

  // Neat low dark-wood stairwell floor-edge trim between top landing (40.90) and TOILET corner partition (43.94)
  const stairEdgeTrim = addBox(
    group,
    43.94 - stairDoorMaxX,
    0.045,
    0.055,
    (stairDoorMaxX + 43.94) / 2,
    BETUAH_L2_FLOOR_Y + 0.022,
    BETUAH_L2_BOUNDS.maxZ - 0.025,
    darkWoodMat
  );
  stairEdgeTrim.name = 'BetuahL2StairwellEdgeTrim';

  // L2 East wall (+X = 45.2, right of Image 2): Red-Yellow-Green with Club Service Door, Dishwash & WC openings
  const wcDoorMinZ = BETUAH_L2_WC_BOUNDS.doorCenterZ - BETUAH_L2_WC_BOUNDS.doorHalfWidth;
  const wcDoorMaxZ = BETUAH_L2_WC_BOUNDS.doorCenterZ + BETUAH_L2_WC_BOUNDS.doorHalfWidth;
  const clubDoorMinZ = BETUAH_CLUB_DOOR_BOUNDS.centerZ - BETUAH_CLUB_DOOR_BOUNDS.halfWidth;
  const clubDoorMaxZ = BETUAH_CLUB_DOOR_BOUNDS.centerZ + BETUAH_CLUB_DOOR_BOUNDS.halfWidth;
  // North section (z = -18.0 to Service Door north jamb)
  addBox(
    group,
    0.16,
    BETUAH_L2_HEIGHT,
    clubDoorMinZ - BETUAH_L2_BOUNDS.minZ,
    BETUAH_L2_BOUNDS.maxX + 0.08,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    (BETUAH_L2_BOUNDS.minZ + clubDoorMinZ) / 2,
    triColorWallMat
  );
  // Transom above Club Service Door (solid red top zone)
  addBox(
    group,
    0.16,
    BETUAH_L2_HEIGHT - 2.12,
    clubDoorMaxZ - clubDoorMinZ,
    BETUAH_L2_BOUNDS.maxX + 0.08,
    BETUAH_L2_FLOOR_Y + 2.12 + (BETUAH_L2_HEIGHT - 2.12) / 2,
    BETUAH_CLUB_DOOR_BOUNDS.centerZ,
    redWallMat
  );
  // Narrow wall pillar between Club Service Door and Dishwash doorway
  addBox(
    group,
    0.16,
    BETUAH_L2_HEIGHT,
    BETUAH_L2_DISHWASH_BOUNDS.doorMinZ - clubDoorMaxZ,
    BETUAH_L2_BOUNDS.maxX + 0.08,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    (clubDoorMaxZ + BETUAH_L2_DISHWASH_BOUNDS.doorMinZ) / 2,
    triColorWallMat
  );
  // Transom above Dishwash doorway (solid red top zone)
  addBox(
    group,
    0.16,
    BETUAH_L2_HEIGHT - 2.18,
    BETUAH_L2_DISHWASH_BOUNDS.doorMaxZ - BETUAH_L2_DISHWASH_BOUNDS.doorMinZ,
    BETUAH_L2_BOUNDS.maxX + 0.08,
    BETUAH_L2_FLOOR_Y + 2.18 + (BETUAH_L2_HEIGHT - 2.18) / 2,
    (BETUAH_L2_DISHWASH_BOUNDS.doorMinZ + BETUAH_L2_DISHWASH_BOUNDS.doorMaxZ) / 2,
    redWallMat
  );
  // Wall between Dishwash doorway and WC doorway
  addBox(
    group,
    0.16,
    BETUAH_L2_HEIGHT,
    wcDoorMinZ - BETUAH_L2_DISHWASH_BOUNDS.doorMaxZ,
    BETUAH_L2_BOUNDS.maxX + 0.08,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    (BETUAH_L2_DISHWASH_BOUNDS.doorMaxZ + wcDoorMinZ) / 2,
    triColorWallMat
  );
  // Transom above WC door (solid red top zone) + detailed black louvered vent grille above WC sign (Photo 2)
  addBox(
    group,
    0.16,
    BETUAH_L2_HEIGHT - 2.12,
    wcDoorMaxZ - wcDoorMinZ,
    BETUAH_L2_BOUNDS.maxX + 0.08,
    BETUAH_L2_FLOOR_Y + 2.12 + (BETUAH_L2_HEIGHT - 2.12) / 2,
    BETUAH_L2_WC_BOUNDS.doorCenterZ,
    redWallMat
  );
  addBox(
    group,
    0.04,
    0.36,
    0.84,
    BETUAH_L2_BOUNDS.maxX - 0.01,
    BETUAH_L2_FLOOR_Y + 2.66,
    BETUAH_L2_WC_BOUNDS.doorCenterZ,
    darkMetalMat
  );
  for (let slat = 0; slat < 6; slat++) {
    const slatMesh = addBox(
      group,
      0.032,
      0.018,
      0.76,
      BETUAH_L2_BOUNDS.maxX - 0.03,
      BETUAH_L2_FLOOR_Y + 2.52 + slat * 0.052,
      BETUAH_L2_WC_BOUNDS.doorCenterZ,
      darkCableMat
    );
    slatMesh.rotation.z = 0.28;
  }
  // Wall south of WC door to South-East corner (z = -6.0)
  addBox(
    group,
    0.16,
    BETUAH_L2_HEIGHT,
    BETUAH_L2_BOUNDS.maxZ - wcDoorMaxZ,
    BETUAH_L2_BOUNDS.maxX + 0.08,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    (wcDoorMaxZ + BETUAH_L2_BOUNDS.maxZ) / 2,
    triColorWallMat
  );

  // L2 Open-Air Balcony Railing, Green Parapet, Columns, Canopy & Bamboo Blinds
  // North (-Z = -18.0, -> LUAR) + West (-X = 34.8, bamboo blinds side)
  const balconyGroup = new THREE.Group();
  balconyGroup.name = 'BetuahL2BalconyRailing';

  // North (-> LUAR) low green parapet (0.72m) & steel railings
  addBox(
    balconyGroup,
    BETUAH_WIDTH,
    0.72,
    0.14,
    BETUAH_ORIGIN.x,
    BETUAH_L2_FLOOR_Y + 0.36,
    BETUAH_L2_BOUNDS.minZ - 0.05,
    greenParapetMat
  );
  addBox(
    balconyGroup,
    BETUAH_WIDTH + 0.14,
    0.05,
    0.06,
    BETUAH_ORIGIN.x,
    BETUAH_L2_FLOOR_Y + 1.12,
    BETUAH_L2_BOUNDS.minZ - 0.05,
    darkMetalMat
  );
  addBox(
    balconyGroup,
    BETUAH_WIDTH + 0.14,
    0.04,
    0.04,
    BETUAH_ORIGIN.x,
    BETUAH_L2_FLOOR_Y + 0.92,
    BETUAH_L2_BOUNDS.minZ - 0.05,
    darkMetalMat
  );
  for (let px = BETUAH_L2_BOUNDS.minX + 0.2; px <= BETUAH_L2_BOUNDS.maxX + 0.05; px += 2.0) {
    addBox(
      balconyGroup,
      0.06,
      BETUAH_L2_HEIGHT,
      0.06,
      px,
      BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
      BETUAH_L2_BOUNDS.minZ - 0.05,
      darkMetalMat
    );
  }

  // West (-X = 34.8) low green parapet (0.72m), railings & steel balcony posts (stops cleanly at curtain room North wall z = -7.67)
  const westBalconyMaxZ = -7.67;
  const westBalconyLen = westBalconyMaxZ - BETUAH_L2_BOUNDS.minZ;
  const westBalconyCenterZ = (BETUAH_L2_BOUNDS.minZ + westBalconyMaxZ) / 2;
  addBox(
    balconyGroup,
    0.14,
    0.72,
    westBalconyLen,
    BETUAH_L2_BOUNDS.minX - 0.05,
    BETUAH_L2_FLOOR_Y + 0.36,
    westBalconyCenterZ,
    greenParapetMat
  );
  addBox(
    balconyGroup,
    0.06,
    0.05,
    westBalconyLen + 0.07,
    BETUAH_L2_BOUNDS.minX - 0.05,
    BETUAH_L2_FLOOR_Y + 1.12,
    westBalconyCenterZ - 0.035,
    darkMetalMat
  );
  addBox(
    balconyGroup,
    0.04,
    0.04,
    westBalconyLen + 0.07,
    BETUAH_L2_BOUNDS.minX - 0.05,
    BETUAH_L2_FLOOR_Y + 0.92,
    westBalconyCenterZ - 0.035,
    darkMetalMat
  );
  for (const pz of [-7.8, -11.8, -15.8, -17.95]) {
    addBox(
      balconyGroup,
      0.095,
      BETUAH_L2_HEIGHT,
      0.095,
      BETUAH_L2_BOUNDS.minX - 0.05,
      BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
      pz,
      darkMetalMat
    );
  }
  // Beige ceiling soffit trim band above bamboo blinds (Image 1)
  addBox(
    balconyGroup,
    0.42,
    0.06,
    4.6,
    BETUAH_L2_BOUNDS.minX + 0.2,
    BETUAH_ROOF_Y - 0.03,
    -10.1,
    creamWallMat
  );

  // Two tri-color painted balcony columns along North -> LUAR edge (Photos 2 & 5)
  for (const [cx, cz] of [
    [37.4, BETUAH_L2_BOUNDS.minZ + 0.22],
    [42.9, BETUAH_L2_BOUNDS.minZ + 0.22],
  ]) {
    addBox(
      balconyGroup,
      0.26,
      BETUAH_L2_HEIGHT,
      0.26,
      cx,
      BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
      cz,
      triColorWallMat
    );
  }

  // Sloped dark polycarbonate canopy + hollow-steel truss lattice framing (Image 1 & Photo 5)
  const northAwning = addBox(
    balconyGroup,
    BETUAH_WIDTH + 1.6,
    0.04,
    1.55,
    BETUAH_ORIGIN.x - 0.65,
    BETUAH_ROOF_Y - 0.16,
    BETUAH_L2_BOUNDS.minZ - 0.72,
    polycarbonateAwningMat
  );
  northAwning.rotation.x = -0.16;
  const westAwning = addBox(
    balconyGroup,
    1.55,
    0.04,
    BETUAH_DEPTH + 0.2,
    BETUAH_L2_BOUNDS.minX - 0.72,
    BETUAH_ROOF_Y - 0.16,
    l2CenterZ,
    polycarbonateAwningMat
  );
  westAwning.rotation.z = 0.16;

  // Hollow-steel canopy truss beams, purlins & diagonal struts under West & North canopy (Image 1)
  addBox(
    balconyGroup,
    0.05,
    0.05,
    BETUAH_DEPTH + 0.4,
    BETUAH_L2_BOUNDS.minX - 0.05,
    BETUAH_ROOF_Y - 0.12,
    l2CenterZ,
    darkMetalMat
  );
  addBox(
    balconyGroup,
    0.05,
    0.05,
    BETUAH_DEPTH + 0.4,
    BETUAH_L2_BOUNDS.minX - 1.35,
    BETUAH_ROOF_Y - 0.34,
    l2CenterZ,
    darkMetalMat
  );
  for (let pz = -17.8; pz <= -6.4; pz += 1.9) {
    const rafter = addBox(
      balconyGroup,
      1.45,
      0.045,
      0.045,
      BETUAH_L2_BOUNDS.minX - 0.7,
      BETUAH_ROOF_Y - 0.22,
      pz,
      darkMetalMat
    );
    rafter.rotation.z = 0.16;
    const brace = addBox(
      balconyGroup,
      0.72,
      0.032,
      0.032,
      BETUAH_L2_BOUNDS.minX - 0.38,
      BETUAH_ROOF_Y - 0.42,
      pz,
      darkMetalMat
    );
    brace.rotation.z = 0.55;
  }
  addBox(
    balconyGroup,
    BETUAH_WIDTH + 0.4,
    0.05,
    0.05,
    BETUAH_ORIGIN.x,
    BETUAH_ROOF_Y - 0.34,
    BETUAH_L2_BOUNDS.minZ - 1.35,
    darkMetalMat
  );
  for (let px = 35.2; px <= 44.8; px += 2.0) {
    const rafter = addBox(
      balconyGroup,
      0.045,
      0.045,
      1.45,
      px,
      BETUAH_ROOF_Y - 0.22,
      BETUAH_L2_BOUNDS.minZ - 0.7,
      darkMetalMat
    );
    rafter.rotation.x = -0.16;
  }

  // 2 woven bamboo krey blind panels hanging between southern & center posts (Image 1)
  const bambooGroup = new THREE.Group();
  bambooGroup.name = 'BetuahL2BambooBlind';
  addBox(
    bambooGroup,
    0.025,
    1.72,
    2.25,
    BETUAH_L2_BOUNDS.minX - 0.01,
    BETUAH_ROOF_Y - 0.9,
    -9.0,
    bambooBlindMat
  );
  addBox(
    bambooGroup,
    0.025,
    1.58,
    2.25,
    BETUAH_L2_BOUNDS.minX - 0.01,
    BETUAH_ROOF_Y - 0.84,
    -11.35,
    bambooBlindMat
  );
  balconyGroup.add(bambooGroup);
  group.add(balconyGroup);

  // =========================================================================
  // 2. ENTRANCE PORTAL HITBOX (only in standalone dimension; omitted when embedded directly on Jl. Dipati Ukur!)
  // =========================================================================
  const entranceShimmerUniforms = {
    uTime: { value: 0 },
  };
  let entranceShimmerMesh: THREE.Mesh | null = null;
  if (!options.embeddedInMainWorld) {
    // Interactive Betuah -> Lab exit portal hitbox at Pintu Masuk L1
    const betuahExitPortalHitbox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.2, 2.3, 0.5)),
      sharedHitboxMat
    );
    betuahExitPortalHitbox.name = 'BetuahExitPortalHitbox';
    betuahExitPortalHitbox.position.set(
      BETUAH_ENTRANCE_BOUNDS.x,
      1.15,
      BETUAH_ENTRANCE_BOUNDS.z
    );
    group.add(betuahExitPortalHitbox);
    registerInteractable(interactables, betuahExitPortalHitbox, 'BETUAH_EXIT_PORTAL');

    // Subtle floor-level optical threshold shimmer at Betuah L1 entrance (flat on ground, zero overhead clutter)
    const entranceShimmerMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: entranceShimmerUniforms,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(vec2(p.x * 0.92, p.y * 1.35));
            float ring = exp(-pow((r - (0.68 + 0.04 * sin(uTime * 2.6))) / 0.14, 2.0));
            float wave = 0.5 + 0.5 * sin(r * 16.0 - uTime * 3.4);
            float edge = 1.0 - smoothstep(0.75, 1.0, r);
            float alpha = (ring * 0.42 + wave * 0.16 * edge) * edge;
            if (alpha <= 0.004) discard;
            vec3 col = mix(vec3(0.05, 0.45, 0.95), vec3(0.55, 0.88, 1.0), ring);
            gl_FragColor = vec4(col, alpha * 0.65);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    entranceShimmerMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.15, 0.95)),
      entranceShimmerMat
    );
    entranceShimmerMesh.name = 'BetuahEntrancePortalShimmer';
    entranceShimmerMesh.rotation.x = -Math.PI / 2;
    entranceShimmerMesh.position.set(
      BETUAH_ENTRANCE_BOUNDS.x,
      0.015,
      BETUAH_ENTRANCE_BOUNDS.z
    );
    group.add(entranceShimmerMesh);
  }

  // =========================================================================
  // 3. LANTAI 1 FURNITURE (IMAGE 1)
  // =========================================================================
  // Keep the facade, balcony and staircase at street range. Batch the small
  // indoor props separately so a distant view doesn't submit both floors.
  const furnishings = new THREE.Group();
  furnishings.name = 'BetuahFurnishings';
  group.add(furnishings);
  furnishings.add(diningTops);
  for (const spec of BETUAH_L1_SQUARE_TABLES) {
    addDiningTable(furnishings, spec, 0, 'PLASTIC_BAKSO_L1');
  }

  // Potted plants tucked cleanly outside the outer storefront corners (keeps interior front-right stone corner clear)
  for (const px of [BETUAH_BOUNDS.minX + 0.34, BETUAH_BOUNDS.maxX - 0.34]) {
    const { fallbackGroup } = registerModelSlot(
      group,
      'pottedPlant',
      px,
      0,
      BETUAH_BOUNDS.maxZ + 0.28,
      0,
      0.52,
      1.15,
      0.52,
      { uniform: true }
    );
    addBox(fallbackGroup, 0.28, 0.34, 0.28, 0, 0.17, 0, chairSeatMat);
  }

  // Front-Right long vertical rectangular counter: Meja Kasir with 1 chair inside
  const cashierGroup = new THREE.Group();
  cashierGroup.name = 'BetuahL1CashierCounter';
  addDiningTable(cashierGroup, BETUAH_L1_RIGHT_TABLE, 0, 'NONE');
  // Front modesty panel on West dining side + lower wooden shelf with white helmet (Photo 7 aafeb123.jpg)
  addBox(
    cashierGroup,
    0.05,
    0.72,
    BETUAH_L1_RIGHT_TABLE.depth - 0.12,
    BETUAH_L1_RIGHT_TABLE.x - BETUAH_L1_RIGHT_TABLE.width / 2 + 0.04,
    0.36,
    BETUAH_L1_RIGHT_TABLE.z,
    darkWoodMat
  );
  addBox(
    cashierGroup,
    BETUAH_L1_RIGHT_TABLE.width - 0.12,
    0.03,
    BETUAH_L1_RIGHT_TABLE.depth - 0.16,
    BETUAH_L1_RIGHT_TABLE.x,
    0.14,
    BETUAH_L1_RIGHT_TABLE.z,
    woodBrownMat
  );
  // White half-face motorcycle helmet resting cleanly on lower cashier shelf (Photo 7!)
  const helmetGroup = new THREE.Group();
  helmetGroup.name = 'BetuahCashierWhiteHelmet';
  helmetGroup.position.set(
    BETUAH_L1_RIGHT_TABLE.x - 0.04,
    0.155,
    BETUAH_L1_RIGHT_TABLE.z + 0.42
  );
  helmetGroup.rotation.y = -0.65;
  const helmetShell = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.125, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68)),
    ceramicWhiteMat
  );
  helmetShell.position.y = 0.095;
  const helmetVisor = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.128, 0.128, 0.068, 16, 1, true, -Math.PI * 0.32, Math.PI * 0.64)),
    darkMetalMat
  );
  helmetVisor.position.y = 0.092;
  const helmetRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.116, 0.011, 8, 18)),
    darkCableMat
  );
  helmetRim.rotation.x = Math.PI / 2;
  helmetRim.position.y = 0.024;
  helmetGroup.add(helmetShell, helmetVisor, helmetRim);
  cashierGroup.add(helmetGroup);

  // Open-source laptop POS register on cashier inner (East) half at exact surfY = 0.768 (clear of order pad)
  const { fallbackGroup: laptopFallback } = registerModelSlot(
    cashierGroup,
    'laptop',
    BETUAH_L1_RIGHT_TABLE.x + 0.12,
    0.768,
    BETUAH_L1_RIGHT_TABLE.z - 0.16,
    Math.PI / 2,
    0.34,
    0.26,
    0.28,
    { uniform: true }
  );
  addBox(laptopFallback, 0.28, 0.04, 0.34, 0, 0.02, 0, darkMetalMat);
  addBox(laptopFallback, 0.03, 0.2, 0.28, -0.1, 0.14, 0, darkMetalMat);
  buildRealisticCashierProps(propCtx, cashierGroup);

  // Tabletop "KASIR BETUAH · PESAN MIE & ES TEH" acrylic desk sign at South customer corner (surfY = 0.768)
  const signBaseMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.35 }));
  addBox(
    cashierGroup,
    0.04,
    0.025,
    0.34,
    BETUAH_L1_RIGHT_TABLE.x - BETUAH_L1_RIGHT_TABLE.width / 2 + 0.12,
    0.7805,
    BETUAH_L1_RIGHT_TABLE.z + 0.58,
    signBaseMat
  );
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 160;
  const sctx = signCanvas.getContext('2d');
  if (sctx) {
    sctx.fillStyle = '#991B1B';
    sctx.fillRect(0, 0, 512, 160);
    sctx.strokeStyle = '#FCD34D';
    sctx.lineWidth = 10;
    sctx.strokeRect(8, 8, 496, 144);
    sctx.fillStyle = '#FCD34D';
    sctx.font = 'bold 42px "Segoe UI", sans-serif';
    sctx.textAlign = 'center';
    sctx.fillText('KASIR WARMINDO', 256, 66);
    sctx.fillStyle = '#FFFFFF';
    sctx.font = 'bold 28px "Segoe UI", sans-serif';
    sctx.fillText('Indomie Goreng / Rebus · Es Teh', 256, 118);
  }
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signCardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.32,
      emissive: 0x3b0b0b,
      emissiveIntensity: 0.25,
    })
  );
  const signCard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.14, 0.32)), signCardMat);
  signCard.position.set(
    BETUAH_L1_RIGHT_TABLE.x - BETUAH_L1_RIGHT_TABLE.width / 2 + 0.12,
    0.86,
    BETUAH_L1_RIGHT_TABLE.z + 0.58
  );
  cashierGroup.add(signCard);

  // Interactive cashier counter hitbox (front & top of Meja Kasir L1)
  const cashierHitbox = new THREE.Mesh(
    trackGeo(
      new THREE.BoxGeometry(
        BETUAH_L1_RIGHT_TABLE.width + 0.32,
        1.32,
        BETUAH_L1_RIGHT_TABLE.depth + 0.2
      )
    ),
    sharedHitboxMat
  );
  cashierHitbox.name = 'BetuahCashierHitbox';
  cashierHitbox.position.set(
    BETUAH_L1_RIGHT_TABLE.x - 0.08,
    0.66,
    BETUAH_L1_RIGHT_TABLE.z
  );
  registerInteractable(interactables, cashierHitbox, 'BETUAH_CASHIER');
  cashierGroup.add(cashierHitbox);

  // Stack of blank lined-table order-slip paper + resting blue ballpoint pen on front customer edge of Meja Kasir
  const orderPadGroup = new THREE.Group();
  orderPadGroup.name = 'BetuahCashierOrderPadGroup';
  const padX = BETUAH_L1_RIGHT_TABLE.x - 0.21;
  const padY = 0.768;
  const padZ = BETUAH_L1_RIGHT_TABLE.z + 0.1;
  orderPadGroup.position.set(padX, padY, padZ);
  orderPadGroup.rotation.y = -Math.PI / 2; // Top of order slip oriented neatly toward West customers

  const padBoardMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.74 })
  );
  const padStackSideMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf5f0df, roughness: 0.88 })
  );
  const blankSlipTex = createBetuahOrderSlipTexture(false);
  if (blankSlipTex) trackTex(blankSlipTex);
  const padTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffdf4,
      map: blankSlipTex ?? undefined,
      roughness: 0.82,
    })
  );
  const padClipMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.8 })
  );
  const padPenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.35, metalness: 0.12 })
  );

  // Wooden clipboard tray + thick stack of blank lined-table paper sheets
  addBox(orderPadGroup, 0.19, 0.008, 0.25, 0, 0.004, 0, padBoardMat);
  addBox(orderPadGroup, 0.165, 0.024, 0.225, 0, 0.02, 0, padStackSideMat);
  const padTopSheet = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.162, 0.222)),
    padTopMat
  );
  padTopSheet.rotation.x = -Math.PI / 2;
  padTopSheet.position.set(0, 0.0332, 0);
  orderPadGroup.add(padTopSheet);
  // Metal binder clip at top of stack
  addBox(orderPadGroup, 0.068, 0.016, 0.022, 0, 0.038, -0.104, padClipMat);
  // Blue ballpoint pen resting diagonally on the paper pad
  const padPen = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0048, 0.0048, 0.15, 10)),
    padPenMat
  );
  padPen.rotation.z = Math.PI / 2;
  padPen.rotation.y = 0.42;
  padPen.position.set(0.035, 0.038, 0.055);
  orderPadGroup.add(padPen);

  // Small upright red/yellow mini stand next to stack: "KERTAS PESANAN"
  const padTagBase = addBox(orderPadGroup, 0.15, 0.008, 0.028, 0, 0.004, -0.145, signBaseMat);
  padTagBase.name = 'BetuahOrderPadTagBase';
  addBox(orderPadGroup, 0.142, 0.055, 0.008, 0, 0.035, -0.145, signBaseMat);

  // Clickable hitbox slightly wider/taller so players can easily grab the blank lined paper pad
  const orderPadHitbox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.3, 0.22, 0.34)),
    sharedHitboxMat
  );
  orderPadHitbox.name = 'BetuahOrderPadHitbox';
  orderPadHitbox.position.set(0, 0.09, 0);
  registerInteractable(interactables, orderPadHitbox, 'BETUAH_ORDER_PAD');
  orderPadGroup.add(orderPadHitbox);

  cashierGroup.add(orderPadGroup);

  furnishings.add(cashierGroup);

  // Single plastic bakso stool placed INSIDE behind Meja Kasir
  addPlasticBaksoStool(
    furnishings,
    BETUAH_L1_RIGHT_TABLE.x + BETUAH_L1_RIGHT_TABLE.width / 2 + 0.42,
    0,
    BETUAH_L1_RIGHT_TABLE.z,
    'BetuahL1CashierChair',
    0x27272a,
    0,
    { lookX: BETUAH_L1_RIGHT_TABLE.x, lookZ: BETUAH_L1_RIGHT_TABLE.z, floor: 1 }
  );

  // Realistic 4-tier snack & keripik rack flush against L1 East wall beside Meja Kasir
  furnishings.add(buildRealisticKeripikRack(propCtx));

  // Wide Yellow L-shaped Etalase Makanan with open stainless steel tray rack (no glass)
  furnishings.add(buildRealisticEtalaseMakanan(propCtx));

  // Overhead hanging rows of instant drink sachets (rencengan sachet minuman berjejer) above L1 Etalase
  furnishings.add(buildRealisticHangingSachets(propCtx));

  // Expanded Dapur / Kitchen area behind the widened L-shaped Etalase
  const kitchenGroup = new THREE.Group();
  kitchenGroup.name = 'BetuahL1KitchenArea';

  // Wide North commercial open-frame stainless prep & gas-stove table + backsplash (reveals LPG & rice sack below)
  addBox(kitchenGroup, 4.1, 0.055, 0.82, 37.0, 0.8225, -5.52, metalChromeMat);
  addBox(kitchenGroup, 4.1, 0.08, 0.035, 37.0, 0.76, -5.125, metalChromeMat);
  for (const lx of [35.02, 37.0, 38.98]) {
    for (const lz of [-5.88, -5.16]) {
      addBox(kitchenGroup, 0.045, 0.8, 0.045, lx, 0.4, lz, metalChromeMat);
    }
  }
  addBox(kitchenGroup, 4.02, 0.024, 0.72, 37.0, 0.06, -5.52, metalChromeMat);
  addBox(kitchenGroup, 4.1, 0.55, 0.04, 37.0, 1.12, -5.94, metalChromeMat);
  // Dual commercial gas stove grates on East side of North counter
  for (const burnerX of [38.15, 38.65]) {
    addBox(kitchenGroup, 0.36, 0.04, 0.36, burnerX, 0.87, -5.52, darkMetalMat);
  }
  // Two large stew/kuah pots + commercial stainless rice warmer (magic jar)
  for (const potX of [35.65, 38.15]) {
    const { fallbackGroup: stewPotFb } = registerModelSlot(
      kitchenGroup,
      'potStew',
      potX,
      0.85,
      -5.5,
      0,
      0.55,
      0.45,
      0.55,
      { uniform: true }
    );
    addBox(stewPotFb, 0.48, 0.42, 0.48, 0, 0.21, 0, ceramicWhiteMat);
  }
  const riceWarmerBody = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.25, 0.44, 16)),
    metalChromeMat
  );
  riceWarmerBody.position.set(36.6, 1.07, -5.5);
  kitchenGroup.add(riceWarmerBody);
  const riceWarmerLid = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.25, 0.25, 0.06, 16)),
    darkMetalMat
  );
  riceWarmerLid.position.set(36.6, 1.32, -5.5);
  kitchenGroup.add(riceWarmerLid);

  // Wide West-wall open-frame stainless worktable with sink basin & stacked plates (reveals oil jerrycan below)
  addBox(kitchenGroup, 0.76, 0.055, 3.6, 35.24, 0.8225, -2.75, metalChromeMat);
  addBox(kitchenGroup, 0.035, 0.08, 3.6, 35.602, 0.76, -2.75, metalChromeMat);
  for (const lx of [34.9, 35.58]) {
    for (const lz of [-4.48, -2.75, -1.02]) {
      addBox(kitchenGroup, 0.045, 0.8, 0.045, lx, 0.4, lz, metalChromeMat);
    }
  }
  addBox(kitchenGroup, 0.68, 0.024, 3.5, 35.24, 0.06, -2.75, metalChromeMat);
  addBox(kitchenGroup, 0.46, 0.03, 0.62, 35.24, 0.865, -3.55, darkMetalMat);
  const plateStack = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.13, 0.22, 14)),
    ceramicWhiteMat
  );
  plateStack.position.set(35.28, 0.96, -2.55);
  kitchenGroup.add(plateStack);

  // Wall-mounted stainless kitchen shelves along North & West walls
  addBox(kitchenGroup, 3.2, 0.04, 0.34, 37.0, 1.78, -5.8, metalChromeMat);
  addBox(kitchenGroup, 0.36, 0.04, 2.6, 35.02, 1.72, -2.75, metalChromeMat);
  buildRealisticKitchenProps(propCtx, kitchenGroup);
  furnishings.add(kitchenGroup);
  const kitchenCooks = buildBetuahKitchenCooks(furnishings);

  // White glass showcase beverage chiller in front of the brown wooden under-stair wall
  const fridgeGroup = new THREE.Group();
  fridgeGroup.name = 'BetuahL1WhiteGlassFridge';
  fridgeGroup.position.set(BETUAH_L1_KULKAS.x, 0, BETUAH_L1_KULKAS.z);

  const fw = BETUAH_L1_KULKAS.width;
  const fh = 2.04;
  const fd = BETUAH_L1_KULKAS.depth - 0.06;
  const wt = 0.055;
  const cavityBottomY = 0.34;
  const cavityTopY = 1.88;
  const cavityH = cavityTopY - cavityBottomY;
  const cavityCy = (cavityBottomY + cavityTopY) / 2;

  const fridgeWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.28,
      metalness: 0.08,
    })
  );
  const fridgeInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.42,
      metalness: 0.04,
      emissive: 0xdbeafe,
      emissiveIntensity: 0.24,
    })
  );
  const fridgeGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xeef8ff,
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      metalness: 0.1,
      depthWrite: false,
    })
  );
  // Leveling feet and compressor housing at base (y = 0..0.34)
  for (const fx of [-fw / 2 + 0.08, fw / 2 - 0.08]) {
    for (const fz of [-fd / 2 + 0.08, fd / 2 - 0.08]) {
      addBox(fridgeGroup, 0.06, 0.03, 0.06, fx, 0.015, fz, darkMetalMat);
    }
  }
  addBox(fridgeGroup, fw, 0.31, fd, 0, 0.185, 0, fridgeWhiteMat);
  addBox(fridgeGroup, fw - 0.14, 0.21, 0.025, 0, 0.175, fd / 2 - 0.008, darkMetalMat);
  for (let i = 0; i < 5; i++) {
    addBox(
      fridgeGroup,
      fw - 0.18,
      0.014,
      0.014,
      0,
      0.095 + i * 0.04,
      fd / 2 + 0.002,
      darkMetalMat
    );
  }

  // Plain white top canopy cap (y = 1.88..2.04)
  addBox(fridgeGroup, fw, fh - cavityTopY, fd, 0, (fh + cavityTopY) / 2, 0, fridgeWhiteMat);

  // Side and rear white cabinet walls + cool-white interior cavity + LED light bar
  addBox(fridgeGroup, fw, cavityH, wt, 0, cavityCy, -fd / 2 + wt / 2, fridgeWhiteMat);
  addBox(fridgeGroup, wt, cavityH, fd, -fw / 2 + wt / 2, cavityCy, 0, fridgeWhiteMat);
  addBox(fridgeGroup, wt, cavityH, fd, fw / 2 - wt / 2, cavityCy, 0, fridgeWhiteMat);
  addBox(
    fridgeGroup,
    fw - wt * 2,
    cavityH - 0.02,
    0.012,
    0,
    cavityCy,
    -fd / 2 + wt + 0.006,
    fridgeInteriorMat
  );
  addBox(
    fridgeGroup,
    fw - wt * 2,
    0.01,
    fd - wt - 0.04,
    0,
    cavityBottomY + 0.005,
    0.01,
    fridgeInteriorMat
  );
  addBox(fridgeGroup, fw - 0.18, 0.025, 0.06, 0, cavityTopY - 0.02, fd / 2 - 0.14, lampEmissiveMat);

  // 4 chrome wire shelves inside the beverage chiller
  const shelfLevels = [0.64, 0.94, 1.24, 1.54];
  const shelfSpanW = fw - 0.13;
  for (const sy of shelfLevels) {
    addBox(fridgeGroup, shelfSpanW, 0.016, 0.018, 0, sy, fd / 2 - 0.12, metalChromeMat);
    addBox(fridgeGroup, shelfSpanW, 0.016, 0.018, 0, sy, -fd / 2 + wt + 0.04, metalChromeMat);
    for (let bar = 0; bar < 4; bar++) {
      addBox(
        fridgeGroup,
        shelfSpanW,
        0.008,
        0.008,
        0,
        sy,
        -0.18 + bar * 0.13,
        metalChromeMat
      );
    }
  }

  // Stocked sculpted PET beverage bottles & cans with printed labels across all 5 interior levels
  populateRealisticFridgeDrinks(propCtx, fridgeGroup, cavityBottomY);

  // White-framed transparent glass door facing South (+Z) into L1
  const doorBorder = 0.065;
  const doorZ = fd / 2;
  addBox(fridgeGroup, fw - 0.02, 0.016, 0.016, 0, cavityTopY - 0.02, doorZ - 0.024, darkMetalMat);
  addBox(
    fridgeGroup,
    fw - 0.02,
    0.016,
    0.016,
    0,
    cavityBottomY + 0.02,
    doorZ - 0.024,
    darkMetalMat
  );
  addBox(
    fridgeGroup,
    0.016,
    cavityH - 0.04,
    0.016,
    -fw / 2 + 0.02,
    cavityCy,
    doorZ - 0.024,
    darkMetalMat
  );
  addBox(
    fridgeGroup,
    0.016,
    cavityH - 0.04,
    0.016,
    fw / 2 - 0.02,
    cavityCy,
    doorZ - 0.024,
    darkMetalMat
  );

  // Outer white door frame rails & stiles
  addBox(fridgeGroup, doorBorder, cavityH, 0.042, -fw / 2 + doorBorder / 2, cavityCy, doorZ, fridgeWhiteMat);
  addBox(fridgeGroup, doorBorder, cavityH, 0.042, fw / 2 - doorBorder / 2, cavityCy, doorZ, fridgeWhiteMat);
  addBox(fridgeGroup, fw - doorBorder * 2, doorBorder, 0.042, 0, cavityTopY - doorBorder / 2, doorZ, fridgeWhiteMat);
  addBox(fridgeGroup, fw - doorBorder * 2, doorBorder, 0.042, 0, cavityBottomY + doorBorder / 2, doorZ, fridgeWhiteMat);

  // Clear transparent showcase glass pane + brushed-chrome vertical handle
  addBox(
    fridgeGroup,
    fw - doorBorder * 2,
    cavityH - doorBorder * 2,
    0.014,
    0,
    cavityCy,
    doorZ,
    fridgeGlassMat
  );
  const handleX = -fw / 2 + 0.036;
  addBox(fridgeGroup, 0.024, 0.48, 0.024, handleX, 1.18, doorZ + 0.048, metalChromeMat);
  addBox(fridgeGroup, 0.022, 0.024, 0.038, handleX, 1.38, doorZ + 0.028, metalChromeMat);
  addBox(fridgeGroup, 0.022, 0.024, 0.038, handleX, 0.98, doorZ + 0.028, metalChromeMat);

  furnishings.add(fridgeGroup);

  // Interactive hitbox over L1 glass beverage fridge (kept separate from fridgeGroup to preserve fridge Box3 bounds)
  const fridgeHitbox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(fw + 0.14, fh, fd + 0.14)),
    sharedHitboxMat
  );
  fridgeHitbox.name = 'BetuahFridgeHitbox';
  fridgeHitbox.position.set(BETUAH_L1_KULKAS.x, fh / 2, BETUAH_L1_KULKAS.z);
  registerInteractable(interactables, fridgeHitbox, 'BETUAH_FRIDGE');
  group.add(fridgeHitbox);

  // =========================================================================
  // 4. TANGGA KEATAS / KEBAWAH (L-SHAPED OPEN-STRINGER STAIRCASE)
  // =========================================================================
  const stairGroup = new THREE.Group();
  stairGroup.name = 'BetuahLShapedStaircase';

  // 4A. Lower 3-step flight climbing NORTH (-Z) at Back-Right (x in [43.80, 45.12], z: -3.46 -> -4.60)
  const lowerCount = BETUAH_STAIR_LOWER_BOUNDS.stepCount;
  const lowerWidthX = BETUAH_STAIR_LOWER_BOUNDS.maxX - BETUAH_STAIR_LOWER_BOUNDS.minX;
  const lowerCx = (BETUAH_STAIR_LOWER_BOUNDS.minX + BETUAH_STAIR_LOWER_BOUNDS.maxX) / 2;
  const lowerRunZ = BETUAH_STAIR_LOWER_BOUNDS.bottomZ - BETUAH_STAIR_LOWER_BOUNDS.topZ;
  const lowerStepD = lowerRunZ / lowerCount;
  const lowerStepRise = BETUAH_STAIR_LOWER_BOUNDS.midLandingY / lowerCount;

  for (let i = 0; i < lowerCount; i++) {
    const stepH = (i + 1) * lowerStepRise;
    const stepZ = BETUAH_STAIR_LOWER_BOUNDS.bottomZ - (i + 0.5) * lowerStepD;
    addBox(stairGroup, lowerWidthX, stepH, lowerStepD + 0.01, lowerCx, stepH / 2, stepZ, stairTreadMat);
    // Worn metallic nosing strip on South front edge of each lower step
    addBox(
      stairGroup,
      lowerWidthX - 0.04,
      0.018,
      0.025,
      lowerCx,
      stepH + 0.004,
      stepZ + lowerStepD / 2 - 0.012,
      rustTrimMat
    );
  }
  // West side stringer along the 3 lower steps
  const lowerSlopeLen = Math.hypot(lowerRunZ, BETUAH_STAIR_LOWER_BOUNDS.midLandingY);
  const lowerSlopeAngle = Math.atan2(BETUAH_STAIR_LOWER_BOUNDS.midLandingY, lowerRunZ);
  const lowerMidZ = (BETUAH_STAIR_LOWER_BOUNDS.bottomZ + BETUAH_STAIR_LOWER_BOUNDS.topZ) / 2;
  const lowerStringer = addBox(
    stairGroup,
    0.06,
    0.16,
    lowerSlopeLen + 0.12,
    BETUAH_STAIR_LOWER_BOUNDS.minX,
    BETUAH_STAIR_LOWER_BOUNDS.midLandingY / 2,
    lowerMidZ,
    darkWoodMat
  );
  lowerStringer.rotation.x = lowerSlopeAngle;

  // 4B. Square Corner Mid-Landing (bordes sudut) where stairs turn 90 degrees left (West -X)
  const midLandW = BETUAH_STAIR_MID_LANDING_BOUNDS.maxX - BETUAH_STAIR_MID_LANDING_BOUNDS.minX;
  const midLandD = BETUAH_STAIR_MID_LANDING_BOUNDS.maxZ - BETUAH_STAIR_MID_LANDING_BOUNDS.minZ;
  const midLandCx = (BETUAH_STAIR_MID_LANDING_BOUNDS.minX + BETUAH_STAIR_MID_LANDING_BOUNDS.maxX) / 2;
  const midLandCz = (BETUAH_STAIR_MID_LANDING_BOUNDS.minZ + BETUAH_STAIR_MID_LANDING_BOUNDS.maxZ) / 2;
  const midLandY = BETUAH_STAIR_MID_LANDING_BOUNDS.elevationY;
  addBox(stairGroup, midLandW, midLandY, midLandD, midLandCx, midLandY / 2, midLandCz, stairTreadMat);

  // 4C. Upper 11-step open-underside sloped flight climbing WEST (-X) from mid-landing to top landing
  const stepCount = BETUAH_STAIR_BOUNDS.stepCount;
  const stairRun = BETUAH_STAIR_BOUNDS.bottomX - BETUAH_STAIR_BOUNDS.topX;
  const stairRise = BETUAH_L2_FLOOR_Y - BETUAH_STAIR_BOUNDS.startY;
  const stepWidthX = stairRun / stepCount;
  const stepRiseY = stairRise / stepCount;
  const stepDepthZ = BETUAH_STAIR_BOUNDS.maxZ - BETUAH_STAIR_BOUNDS.minZ;
  const stairCenterZ = (BETUAH_STAIR_BOUNDS.minZ + BETUAH_STAIR_BOUNDS.maxZ) / 2;
  const upperMidX = (BETUAH_STAIR_BOUNDS.bottomX + BETUAH_STAIR_BOUNDS.topX) / 2;
  const upperMidY = (BETUAH_STAIR_BOUNDS.startY + BETUAH_L2_FLOOR_Y) / 2;
  const slopeLen = Math.hypot(stairRun, stairRise);
  const slopeAngle = Math.atan2(stairRise, stairRun);

  // Parallel sloped diagonal side stringer beams (South & North edges) + angled waist soffit slab underneath
  for (const sz of [BETUAH_STAIR_BOUNDS.maxZ + 0.01, BETUAH_STAIR_BOUNDS.minZ - 0.01]) {
    const stringer = addBox(
      stairGroup,
      slopeLen + 0.16,
      0.18,
      0.065,
      upperMidX,
      upperMidY - 0.08,
      sz,
      darkWoodMat
    );
    stringer.rotation.z = -slopeAngle;
  }
  const waistSlab = addBox(
    stairGroup,
    slopeLen + 0.1,
    0.11,
    stepDepthZ - 0.04,
    upperMidX,
    upperMidY - 0.15,
    stairCenterZ,
    darkWoodMat
  );
  waistSlab.rotation.z = -slopeAngle;

  // Solid brown wooden under-stair foundation wall enclosing the space beneath the upper flight
  const underWallGroup = new THREE.Group();
  underWallGroup.name = 'BetuahStairUnderWall';
  const underWallDepth = BETUAH_STAIR_BOUNDS.maxZ - BETUAH_BOUNDS.minZ - 0.02;
  const underWallRightY = BETUAH_STAIR_MID_LANDING_BOUNDS.elevationY - 0.02;
  const underWallShape = new THREE.Shape();
  underWallShape.moveTo(0, 0);
  underWallShape.lineTo(stairRun, 0);
  underWallShape.lineTo(stairRun, underWallRightY);
  underWallShape.lineTo(0, BETUAH_L1_HEIGHT);
  underWallShape.closePath();
  const underWallMesh = new THREE.Mesh(
    trackGeo(new THREE.ExtrudeGeometry(underWallShape, { depth: underWallDepth, bevelEnabled: false })),
    woodBrownMat
  );
  underWallMesh.position.set(BETUAH_STAIR_BOUNDS.topX, 0, BETUAH_BOUNDS.minZ);
  underWallGroup.add(underWallMesh);

  // Dark brown wooden baseboard plinth, vertical panel battens & West corner post
  const underWallTrimZ = BETUAH_STAIR_BOUNDS.maxZ - 0.012;
  addBox(underWallGroup, stairRun, 0.12, 0.024, upperMidX, 0.06, underWallTrimZ, darkWoodMat);
  for (const frac of [0.02, 0.26, 0.5, 0.74, 0.98]) {
    const bx = BETUAH_STAIR_BOUNDS.topX + frac * stairRun;
    const topY = BETUAH_L1_HEIGHT - frac * (BETUAH_L1_HEIGHT - (underWallRightY - 0.02));
    const battenH = Math.max(0.2, topY - 0.12);
    addBox(underWallGroup, 0.042, battenH, 0.022, bx, 0.12 + battenH / 2, underWallTrimZ, darkWoodMat);
  }
  addBox(
    underWallGroup,
    0.06,
    BETUAH_L1_HEIGHT,
    underWallDepth,
    BETUAH_STAIR_BOUNDS.topX,
    BETUAH_L1_HEIGHT / 2,
    BETUAH_BOUNDS.minZ + underWallDepth / 2,
    darkWoodMat
  );
  stairGroup.add(underWallGroup);

  // 11 individual open-underside step treads + vertical risers + worn metallic edge nosings
  for (let i = 0; i < stepCount; i++) {
    const stepTopY = BETUAH_STAIR_BOUNDS.startY + (i + 1) * stepRiseY;
    const stepX = BETUAH_STAIR_BOUNDS.bottomX - (i + 0.5) * stepWidthX;
    // Horizontal tread slab
    addBox(stairGroup, stepWidthX + 0.03, 0.055, stepDepthZ, stepX, stepTopY - 0.0275, stairCenterZ, stairTreadMat);
    // Vertical riser panel on East face of step
    addBox(
      stairGroup,
      0.038,
      stepRiseY,
      stepDepthZ - 0.02,
      stepX + stepWidthX / 2 - 0.015,
      stepTopY - stepRiseY / 2,
      stairCenterZ,
      darkWoodMat
    );
    // Worn metallic nosing strip on East leading edge
    addBox(
      stairGroup,
      0.025,
      0.018,
      stepDepthZ - 0.04,
      stepX + stepWidthX / 2 - 0.012,
      stepTopY + 0.004,
      stairCenterZ,
      rustTrimMat
    );
  }
  group.add(stairGroup);

  // =========================================================================
  // 5. LANTAI 2 FURNITURE & ANNEXES (STAGGERED NORTH PAVILION, z in [-18, -6])
  // =========================================================================
  // Image 2 Right: Hollow corner room behind Red Curtain (widened East to x in [34.8, 37.53], z in [-7.6, -6.0])
  const curtainRoomGroup = new THREE.Group();
  curtainRoomGroup.name = 'BetuahL2CurtainRoom';
  // Thin East divider wall of curtain room (trimmed at z = -7.53 to avoid corner overlap with North wall)
  addBox(
    curtainRoomGroup,
    0.14,
    BETUAH_L2_HEIGHT,
    1.47,
    37.46,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    -6.765,
    triColorWallMat
  );
  // Solid full-height West wall closing the outdoor side of the red-curtain room (z in [-7.67, -6.00])
  const curtainWestWall = addBox(
    curtainRoomGroup,
    0.14,
    BETUAH_L2_HEIGHT,
    1.67,
    BETUAH_L2_BOUNDS.minX - 0.05,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    -6.835,
    triColorWallMat
  );
  curtainWestWall.name = 'BetuahL2CurtainRoomWestWall';
  // Thin North front wall left/right/header around doorway (doorway open x in [35.55, 36.55]; butts flush to West wall at x = 34.82)
  addBox(
    curtainRoomGroup,
    0.73,
    BETUAH_L2_HEIGHT,
    0.14,
    35.185,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    -7.6,
    triColorWallMat
  );
  addBox(
    curtainRoomGroup,
    0.98,
    BETUAH_L2_HEIGHT,
    0.14,
    37.04,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    -7.6,
    triColorWallMat
  );
  addBox(
    curtainRoomGroup,
    1.04,
    BETUAH_L2_HEIGHT - 2.18,
    0.14,
    36.05,
    BETUAH_L2_FLOOR_Y + 2.18 + (BETUAH_L2_HEIGHT - 2.18) / 2,
    -7.6,
    redWallMat
  );
  // Dark wooden door jamb trim + wider interior shelves inside the hollow curtain room
  addBox(curtainRoomGroup, 0.05, 2.18, 0.16, 35.56, BETUAH_L2_FLOOR_Y + 1.09, -7.6, darkWoodMat);
  addBox(curtainRoomGroup, 0.05, 2.18, 0.16, 36.54, BETUAH_L2_FLOOR_Y + 1.09, -7.6, darkWoodMat);
  addBox(curtainRoomGroup, 1.02, 0.05, 0.16, 36.05, BETUAH_L2_FLOOR_Y + 2.18, -7.6, darkWoodMat);
  addBox(curtainRoomGroup, 1.9, 0.06, 0.42, 36.1, BETUAH_L2_FLOOR_Y + 0.9, -6.32, woodBrownMat);
  addBox(curtainRoomGroup, 1.9, 0.06, 0.42, 36.1, BETUAH_L2_FLOOR_Y + 1.55, -6.32, woodBrownMat);
  // Dark metal curtain rod spanning solidly between left & right wooden door jambs
  const curtainRod = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.98, 10)),
    darkMetalMat
  );
  curtainRod.rotation.z = Math.PI / 2;
  curtainRod.position.set(36.05, BETUAH_L2_FLOOR_Y + 2.14, -7.58);
  curtainRoomGroup.add(curtainRod);

  // Grounded storage supplies visible beneath the hem of the red curtain (Photos 5 & 7)
  const storageProps = new THREE.Group();
  storageProps.name = 'BetuahL2CurtainStorageProps';
  // Blue wheeled hand-truck frame & wheel resting on floor
  addBox(storageProps, 0.42, 0.04, 0.3, 35.92, BETUAH_L2_FLOOR_Y + 0.06, -6.78, kulkasBlueMat);
  addBox(storageProps, 0.04, 0.85, 0.04, 35.74, BETUAH_L2_FLOOR_Y + 0.46, -6.66, kulkasBlueMat);
  addBox(storageProps, 0.04, 0.85, 0.04, 36.1, BETUAH_L2_FLOOR_Y + 0.46, -6.66, kulkasBlueMat);
  const trolleyWheel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.036, 12)),
    darkCableMat
  );
  trolleyWheel.rotation.z = Math.PI / 2;
  trolleyWheel.position.set(35.72, BETUAH_L2_FLOOR_Y + 0.08, -6.86);
  storageProps.add(trolleyWheel);
  // Leaning white PVC / aluminum pipes tucked on right inside storage room
  for (let p = 0; p < 3; p++) {
    const pipe = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 1.15, 8)),
      ceramicWhiteMat
    );
    pipe.position.set(36.45 + p * 0.06, BETUAH_L2_FLOOR_Y + 0.56, -6.62);
    pipe.rotation.z = -0.14;
    storageProps.add(pipe);
  }
  // 12kg red/pink LPG storage cylinder standing on floor behind curtain
  const lpgTank = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.52, 14)),
    baksoPlasticMat
  );
  lpgTank.position.set(36.85, BETUAH_L2_FLOOR_Y + 0.26, -6.55);
  storageProps.add(lpgTank);
  curtainRoomGroup.add(storageProps);
  group.add(curtainRoomGroup);

  // Draped open-source red curtain hanging from curtain rod down to 34cm above floor (revealing stored supplies, Photos 5 & 7)
  const { fallbackGroup: curtainFb } = registerModelSlot(
    group,
    'curtainSingle',
    35.97,
    BETUAH_L2_FLOOR_Y + 0.34,
    -7.58,
    Math.PI,
    0.86,
    1.8,
    0.16,
    {
      name: 'BetuahL2RedCurtain',
      uniform: false,
      tintHex: 0xdc2626,
      tintBlend: 0.92,
      roughnessOverride: 0.78,
    }
  );
  for (const offset of [-0.32, -0.16, 0, 0.16, 0.32]) {
    addBox(curtainFb, 0.11, 1.78, 0.08, offset, 0.89, 0, redCurtainMat);
  }

  // Freestanding center tri-color pillar beside Row 0 center tables + South-wall white RSA chest freezer, nested stools & stair rail
  const centerPillarMesh = addBox(
    group,
    BETUAH_L2_CENTER_PILLAR.size,
    BETUAH_L2_HEIGHT,
    BETUAH_L2_CENTER_PILLAR.size,
    BETUAH_L2_CENTER_PILLAR.x,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    BETUAH_L2_CENTER_PILLAR.z,
    triColorWallMat
  );
  centerPillarMesh.name = 'BetuahL2CenterPillar';

  // White RSA chest freezer (x in [37.95, 38.57], z in [-6.50, -6.06], cleanly separated from stacked stools at x = 37.74)
  const chestFreezerGroup = new THREE.Group();
  chestFreezerGroup.name = 'BetuahL2ChestFreezer';
  chestFreezerGroup.position.set(38.26, BETUAH_L2_FLOOR_Y, -6.28);
  addBox(chestFreezerGroup, 0.62, 0.64, 0.44, 0, 0.32, 0, ceramicWhiteMat);
  // Hinged top lid + dark gasket seam + front handle + grey control bezel
  addBox(chestFreezerGroup, 0.63, 0.075, 0.45, 0, 0.68, 0, ceramicWhiteMat);
  addBox(chestFreezerGroup, 0.625, 0.012, 0.445, 0, 0.64, 0, darkMetalMat);
  addBox(chestFreezerGroup, 0.16, 0.025, 0.028, 0, 0.68, -0.23, darkMetalMat);
  addBox(chestFreezerGroup, 0.14, 0.06, 0.012, 0.18, 0.12, -0.222, darkMetalMat);
  furnishings.add(chestFreezerGroup);

  // Neatly nested stack of 4 brown rattan stools beside red-curtain room (Photos 5 & 7, 4cm clear of chest freezer)
  for (let s = 0; s < 4; s++) {
    addPlasticBaksoStool(
      group,
      37.74,
      BETUAH_L2_FLOOR_Y + s * 0.075,
      -6.3,
      'BetuahL2StackedStool',
      0x27272a,
      0
    );
  }

  // Black tubular iron stairwell safety railing along drop-off East of top landing (keeps landing mouth [39.25..40.90] 100% open!)
  const l2StairRailGroup = new THREE.Group();
  l2StairRailGroup.name = 'BetuahL2StairwellRailing';
  const railPostH = 0.86;
  for (const rx of [40.96, 41.65, 42.34]) {
    addBox(l2StairRailGroup, 0.036, railPostH, 0.036, rx, BETUAH_L2_FLOOR_Y + railPostH / 2, -5.96, darkMetalMat);
  }
  addBox(l2StairRailGroup, 1.44, 0.038, 0.042, 41.65, BETUAH_L2_FLOOR_Y + railPostH, -5.96, darkMetalMat);
  addBox(l2StairRailGroup, 1.44, 0.028, 0.028, 41.65, BETUAH_L2_FLOOR_Y + 0.46, -5.96, darkMetalMat);
  // Sloping handrail continuation dipping gently down into the stairwell along the upper flight
  const slopedRail = addBox(l2StairRailGroup, 1.35, 0.036, 0.036, 42.85, BETUAH_L2_FLOOR_Y + 0.36, -5.96, darkMetalMat);
  slopedRail.rotation.z = -0.68;
  group.add(l2StairRailGroup);

  // Image 2 Far-Left: Lower (~2.25m) protruding Red-Yellow-Green TOILET corner partition
  // Built as 3 exact world-height bands inset cleanly from South & East walls (zero corner z-fighting)
  const toiletPartGroup = new THREE.Group();
  toiletPartGroup.name = 'BetuahL2ToiletPartition';
  addBox(
    toiletPartGroup,
    1.24,
    1.14,
    0.83,
    44.565,
    BETUAH_L2_FLOOR_Y + 0.57,
    -6.425,
    greenWallMat
  );
  addBox(
    toiletPartGroup,
    1.24,
    0.3,
    0.83,
    44.565,
    BETUAH_L2_FLOOR_Y + 1.29,
    -6.425,
    yellowBandWallMat
  );
  addBox(
    toiletPartGroup,
    1.24,
    0.81,
    0.83,
    44.565,
    BETUAH_L2_FLOOR_Y + 1.845,
    -6.425,
    redWallMat
  );
  group.add(toiletPartGroup);

  // Protruding tri-color WC North wall on right/South side of the brown Dishwash prep table
  const wcNorthWallGroup = new THREE.Group();
  wcNorthWallGroup.name = 'BetuahL2WcNorthWall';
  addBox(
    wcNorthWallGroup,
    1.12,
    1.14,
    0.16,
    44.64,
    BETUAH_L2_FLOOR_Y + 0.57,
    -8.98,
    greenWallMat
  );
  addBox(
    wcNorthWallGroup,
    1.12,
    0.3,
    0.16,
    44.64,
    BETUAH_L2_FLOOR_Y + 1.29,
    -8.98,
    yellowBandWallMat
  );
  addBox(
    wcNorthWallGroup,
    1.12,
    0.81,
    0.16,
    44.64,
    BETUAH_L2_FLOOR_Y + 1.845,
    -8.98,
    redWallMat
  );
  group.add(wcNorthWallGroup);

  // Image 4 + Photo 6: East wall interactive TV solidly mounted via steel VESA bracket & top rails (zero air gap!)
  const wallTvGroup = new THREE.Group();
  wallTvGroup.name = 'BetuahL2WallTv';
  // Black steel VESA wall-mount plate bolted flush against East wall (x = 45.20) bridging cleanly to TV back (45.145)
  addBox(wallTvGroup, 0.056, 0.36, 0.74, 45.172, BETUAH_L2_FLOOR_Y + 2.12, BETUAH_L2_TV_Z, darkMetalMat);
  // Twin vertical black VESA steel mounting rails extending ~6cm above top edge of TV (exact Photo 6 detail!)
  for (const rz of [-0.32, 0.32]) {
    addBox(wallTvGroup, 0.024, 0.96, 0.032, 45.154, BETUAH_L2_FLOOR_Y + 2.17, BETUAH_L2_TV_Z + rz, darkCableMat);
  }
  // Small white wall junction box above TV + vertical power conduit cable running up to ceiling
  addBox(wallTvGroup, 0.024, 0.07, 0.07, 45.188, BETUAH_L2_FLOOR_Y + 2.76, BETUAH_L2_TV_Z, ceramicWhiteMat);
  addBox(wallTvGroup, 0.012, 0.46, 0.012, 45.188, BETUAH_L2_FLOOR_Y + 2.77, BETUAH_L2_TV_Z, darkCableMat);
  addBox(wallTvGroup, 0.06, 0.86, 1.48, 45.12, BETUAH_L2_FLOOR_Y + 2.12, BETUAH_L2_TV_Z, darkMetalMat);

  const tvScreenMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x0c0e12,
    })
  );
  const tvScreenMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.38, 0.78)), tvScreenMat);
  tvScreenMesh.name = 'BetuahL2WallTvScreen';
  tvScreenMesh.position.set(45.084, BETUAH_L2_FLOOR_Y + 2.12, BETUAH_L2_TV_Z);
  tvScreenMesh.rotation.y = -Math.PI / 2;
  wallTvGroup.add(tvScreenMesh);

  const tvLedMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xdc2626,
    })
  );
  const tvLedMesh = addBox(
    wallTvGroup,
    0.015,
    0.018,
    0.018,
    45.086,
    BETUAH_L2_FLOOR_Y + 1.71,
    BETUAH_L2_TV_Z + 0.69,
    tvLedMat
  );
  tvLedMesh.name = 'BetuahL2WallTvLed';

  const tvHitbox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.98, 1.6)), sharedHitboxMat);
  tvHitbox.name = 'BetuahL2WallTvHitbox';
  tvHitbox.position.set(45.06, BETUAH_L2_FLOOR_Y + 2.12, BETUAH_L2_TV_Z);
  wallTvGroup.add(tvHitbox);
  registerInteractable(interactables, tvHitbox, 'BETUAH_TV');
  group.add(wallTvGroup);

  const canUseDomTvVideo =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    !/jsdom/i.test(window.navigator?.userAgent ?? '');

  let tvFallbackCanvas: HTMLCanvasElement | null = null;
  let tvFallbackCtx: CanvasRenderingContext2D | null = null;
  let tvFallbackTex: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 288;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = c.getContext('2d');
    } catch {
      ctx = null;
    }
    if (ctx) {
      tvFallbackCanvas = c;
      tvFallbackCtx = ctx;
      tvFallbackTex = new THREE.CanvasTexture(c);
      tvFallbackTex.colorSpace = THREE.SRGBColorSpace;
      tvFallbackTex.minFilter = THREE.LinearFilter;
      tvFallbackTex.magFilter = THREE.LinearFilter;
    }
  }

  let tvVideoEl: HTMLVideoElement | null = null;
  let tvVideoTex: THREE.VideoTexture | null = null;
  let tvVideoReady = false;
  let tvBlobUrl: string | null = null;
  let tvFetchController: AbortController | null = null;
  let activeTvPowered = false;
  let activeTvChannelIdx = -1;
  let activeTvInBetuah = true;

  const revokeTvBlobUrl = (): void => {
    if (tvBlobUrl) {
      URL.revokeObjectURL(tvBlobUrl);
      tvBlobUrl = null;
    }
  };

  const renderTvFallbackScreen = (channelIdx: number, statusLabel: string): void => {
    if (!tvFallbackCtx || !tvFallbackCanvas || !tvFallbackTex) return;
    const w = tvFallbackCanvas.width;
    const h = tvFallbackCanvas.height;
    const ch = BETUAH_TV_CHANNELS[channelIdx] ?? BETUAH_TV_CHANNELS[0];

    const bars = ['#e5e7eb', '#facc15', '#22d3ee', '#22c55e', '#d946ef', '#ef4444', '#2563eb'];
    const barW = w / bars.length;
    for (const [i, col] of bars.entries()) {
      tvFallbackCtx.fillStyle = col;
      tvFallbackCtx.fillRect(i * barW, 0, Math.ceil(barW), h * 0.72);
    }

    tvFallbackCtx.fillStyle = '#0f172a';
    tvFallbackCtx.fillRect(0, h * 0.72, w, h * 0.28);

    // Translucent dark center OSD card
    tvFallbackCtx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    tvFallbackCtx.fillRect(28, 72, w - 56, 128);
    tvFallbackCtx.strokeStyle = '#38bdf8';
    tvFallbackCtx.lineWidth = 2;
    tvFallbackCtx.strokeRect(28, 72, w - 56, 128);

    // Top-right green OSD channel badge
    tvFallbackCtx.fillStyle = '#15803d';
    tvFallbackCtx.fillRect(w - 134, 16, 114, 34);
    tvFallbackCtx.fillStyle = '#ffffff';
    tvFallbackCtx.font = 'bold 20px monospace';
    tvFallbackCtx.textAlign = 'center';
    tvFallbackCtx.fillText(`CH ${String(ch.number).padStart(2, '0')}`, w - 77, 40);

    // Center channel label & local file drop path
    tvFallbackCtx.textAlign = 'center';
    tvFallbackCtx.fillStyle = '#f8fafc';
    tvFallbackCtx.font = 'bold 20px sans-serif';
    tvFallbackCtx.fillText(ch.name, w / 2, 108);

    tvFallbackCtx.fillStyle = '#93c5fd';
    tvFallbackCtx.font = 'bold 14px monospace';
    tvFallbackCtx.fillText(statusLabel, w / 2, 138);

    tvFallbackCtx.fillStyle = '#fde047';
    tvFallbackCtx.font = 'bold 15px monospace';
    tvFallbackCtx.fillText(`public${ch.src}`, w / 2, 164);

    tvFallbackCtx.fillStyle = '#cbd5e1';
    tvFallbackCtx.font = '14px sans-serif';
    tvFallbackCtx.fillText('[E] Nyala / Mati   |   [N] Next Channel   |   [P] Prev', w / 2, h - 26);

    tvFallbackTex.needsUpdate = true;
  };

  const applyTvVideoFrameToMaterial = (): void => {
    if (!activeTvPowered || !tvVideoTex || !tvVideoReady) return;
    tvScreenMat.map = tvVideoTex;
    tvScreenMat.color.setHex(0xffffff);
    tvScreenMat.needsUpdate = true;
  };

  const onTvVideoLoaded = (): void => {
    tvVideoReady = true;
    applyTvVideoFrameToMaterial();
  };

  const onTvVideoError = (): void => {
    tvVideoReady = false;
    if (!activeTvPowered) return;
    const safeIdx = Math.max(0, activeTvChannelIdx);
    renderTvFallbackScreen(safeIdx, 'ISI FILE VIDEO:');
    tvScreenMat.map = tvFallbackTex;
    tvScreenMat.color.setHex(tvFallbackTex ? 0xffffff : 0x1e3a8a);
    tvScreenMat.needsUpdate = true;
  };

  const loadTvChannelMedia = async (channelIdx: number): Promise<void> => {
    if (!tvVideoEl) return;
    tvFetchController?.abort();
    const controller = new AbortController();
    tvFetchController = controller;
    const channel = BETUAH_TV_CHANNELS[channelIdx] ?? BETUAH_TV_CHANNELS[0];

    try {
      const res = await fetch(channel.src, {
        signal: controller.signal,
        headers: { 'X-Betuah-Inline-Media': '1' },
      });
      if (disposed || controller.signal.aborted) return;
      const ctype = (res.headers.get('content-type') ?? '').toLowerCase();
      if (!res.ok || (!ctype.startsWith('video/') && !ctype.includes('application/vnd.betuah.tv-stream'))) {
        onTvVideoError();
        return;
      }
      const buf = await res.arrayBuffer();
      if (disposed || controller.signal.aborted || !activeTvPowered || !activeTvInBetuah || activeTvChannelIdx !== channelIdx) {
        return;
      }
      const blob = new Blob([buf], { type: 'video/mp4' });
      revokeTvBlobUrl();
      tvBlobUrl = URL.createObjectURL(blob);
      tvVideoEl.src = tvBlobUrl;
      tvVideoEl.play().catch(() => {
        // Ignore autoplay rejection
      });
    } catch {
      if (!disposed && !controller.signal.aborted) {
        onTvVideoError();
      }
    }
  };

  if (canUseDomTvVideo) {
    const video = document.createElement('video');
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';
    video.addEventListener('loadeddata', onTvVideoLoaded);
    video.addEventListener('playing', onTvVideoLoaded);
    video.addEventListener('error', onTvVideoError);
    tvVideoEl = video;
    tvVideoTex = new THREE.VideoTexture(video);
    tvVideoTex.colorSpace = THREE.SRGBColorSpace;
    tvVideoTex.minFilter = THREE.LinearFilter;
    tvVideoTex.magFilter = THREE.LinearFilter;
  }

  // Weathered brown paneled door with 3-piece dark wood frame, louver slats, lever handle & black vent grille above
  // Hinged on the South jamb so when unlocked by Ersyad it swings cleanly inward (+X, hugging South vestibule wall)
  const serviceDoorGroup = new THREE.Group();
  serviceDoorGroup.name = 'BetuahL2ServiceDoor';
  const sdZ = BETUAH_CLUB_DOOR_BOUNDS.centerZ;
  // Clean dark wooden door jambs & lintel (no white/cream border frame)
  addBox(serviceDoorGroup, 0.14, 2.16, 0.07, 45.18, BETUAH_L2_FLOOR_Y + 1.08, sdZ - 0.495, darkWoodMat);
  addBox(serviceDoorGroup, 0.14, 2.16, 0.07, 45.18, BETUAH_L2_FLOOR_Y + 1.08, sdZ + 0.495, darkWoodMat);
  addBox(serviceDoorGroup, 0.14, 0.07, 1.06, 45.18, BETUAH_L2_FLOOR_Y + 2.125, sdZ, darkWoodMat);

  const clubDoorPivot = new THREE.Group();
  clubDoorPivot.name = 'BetuahClubDoorPivot';
  clubDoorPivot.position.set(45.18, BETUAH_L2_FLOOR_Y, sdZ + 0.46);
  serviceDoorGroup.add(clubDoorPivot);

  // Open-source Door_2.glb leaf fitted inside wooden frame
  const { fallbackGroup: sdFb } = registerModelSlot(
    clubDoorPivot,
    'serviceDoor',
    -0.02,
    0,
    -0.46,
    -Math.PI / 2,
    0.92,
    2.1,
    0.06,
    { uniform: false, tintHex: 0x8c5a38, tintBlend: 0.72, roughnessOverride: 0.64 }
  );
  addBox(sdFb, 0.92, 2.1, 0.05, 0, 1.05, 0, wcDoorMat);
  // Weathered front face panel overlay facing L2 (-X)
  const sdFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.9, 2.08)), wcDoorMat);
  sdFace.position.set(-0.055, 1.05, -0.46);
  sdFace.rotation.y = -Math.PI / 2;
  clubDoorPivot.add(sdFace);
  // Dark acoustic interior door face facing stairwell vestibule (+X)
  const sdBackFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.9, 2.08)), darkWoodMat);
  sdBackFace.position.set(0.036, 1.05, -0.46);
  sdBackFace.rotation.y = Math.PI / 2;
  clubDoorPivot.add(sdBackFace);
  // Brushed chrome door lever handles on both sides (latch side at local z = -0.80)
  addBox(clubDoorPivot, 0.032, 0.032, 0.032, -0.07, 1.02, -0.8, metalChromeMat);
  addBox(clubDoorPivot, 0.02, 0.024, 0.11, -0.086, 1.02, -0.76, metalChromeMat);
  addBox(clubDoorPivot, 0.032, 0.032, 0.032, 0.05, 1.02, -0.8, metalChromeMat);
  addBox(clubDoorPivot, 0.02, 0.024, 0.11, 0.066, 1.02, -0.76, metalChromeMat);
  // Interactive hitbox for Ersyad's VIP Club door (clickable from both L2 and dark vestibule)
  const clubDoorHitbox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.28, 2.12, 0.96)),
    sharedHitboxMat
  );
  clubDoorHitbox.name = 'BetuahClubDoorHitbox';
  clubDoorHitbox.position.set(0, 1.06, -0.46);
  clubDoorPivot.add(clubDoorHitbox);
  registerInteractable(interactables, clubDoorHitbox, 'BETUAH_CLUB_DOOR');

  // Large black horizontal louvered exhaust grille directly above brown door
  addBox(serviceDoorGroup, 0.05, 0.44, 0.96, 45.13, BETUAH_L2_FLOOR_Y + 2.46, sdZ, darkMetalMat);
  for (let slat = 0; slat < 7; slat++) {
    const slatMesh = addBox(
      serviceDoorGroup,
      0.036,
      0.02,
      0.88,
      45.095,
      BETUAH_L2_FLOOR_Y + 2.28 + slat * 0.056,
      sdZ,
      darkCableMat
    );
    slatMesh.rotation.z = 0.28;
  }
  group.add(serviceDoorGroup);

  const prepTableSpec = BETUAH_L2_RIGHT_TABLES[3];
  const l2Tables: RectFurnitureSpec[] = [
    ...BETUAH_L2_LEFT_TABLES,
    ...BETUAH_L2_CENTER_TABLES,
    ...BETUAH_L2_RIGHT_TABLES.filter((t) => t.id !== 'l2-tbl-right-dishwash'),
  ];
  for (const [idx, spec] of l2Tables.entries()) {
    addDiningTable(furnishings, spec, BETUAH_L2_FLOOR_Y, 'PLASTIC_BAKSO_L2', idx);
  }

  // Full-brown wooden prep table flush against divider wall & WC North wall with realistic ingredients & 1 stool
  const prepW = prepTableSpec.width;
  furnishings.add(buildRealisticDishwashPrepTable(propCtx, prepTableSpec));

  // ONLY 1 stool placed on the West side of the brown Dishwash prep table
  addPlasticBaksoStool(
    group,
    prepTableSpec.x - prepW / 2 - 0.18,
    BETUAH_L2_FLOOR_Y,
    prepTableSpec.z,
    'BetuahL2Chair',
    0x27272a,
    1,
    { lookX: prepTableSpec.x, lookZ: prepTableSpec.z, floor: 2 }
  );

  // --- Annex 1: Tempat cuci piring (Image 3: navy upper walls, white tile lower backsplash, black showcase fridge & shelf rack) ---
  const dw = BETUAH_L2_DISHWASH_BOUNDS;
  const dwWidth = dw.maxX - dw.minX;
  const dwDepth = dw.maxZ - dw.minZ;
  const dwCx = (dw.minX + dw.maxX) / 2;
  const dwCz = (dw.minZ + dw.maxZ) / 2;
  const navyWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: weatheredTex.navyWallMap ?? undefined,
      roughness: 0.82,
      metalness: 0.05,
    })
  );
  // Dishwash floor slab + flush ceramic tile finish starting cleanly at x = 45.20
  addBox(
    group,
    dwWidth + 0.08,
    BETUAH_SLAB_THICKNESS,
    dwDepth + 0.08,
    dwCx + 0.04,
    BETUAH_L1_HEIGHT + BETUAH_SLAB_THICKNESS / 2,
    dwCz,
    l2CeilingMat
  );
  addBox(
    group,
    dwWidth + 0.08,
    0.018,
    dwDepth + 0.08,
    dwCx + 0.04,
    BETUAH_L2_FLOOR_Y + 0.005,
    dwCz,
    wetFloorMat
  );
  addBox(group, dwWidth, 0.14, dwDepth + 0.16, dwCx + 0.16, BETUAH_ROOF_Y + 0.07, dwCz, ceilingMat);
  // Dark navy upper walls + white glossy tile lower backsplash (Image 3; start cleanly at outer East wall face x = 45.36)
  addBox(
    group,
    0.16,
    BETUAH_L2_HEIGHT,
    dwDepth + 0.16,
    dw.maxX + 0.08,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    dwCz,
    navyWallMat
  );
  addBox(
    group,
    0.04,
    1.28,
    dwDepth - 0.14,
    dw.maxX - 0.032,
    BETUAH_L2_FLOOR_Y + 0.64,
    dwCz,
    wetFloorMat
  );
  addBox(
    group,
    dwWidth,
    BETUAH_L2_HEIGHT,
    0.14,
    dwCx + 0.16,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    dw.minZ - 0.07,
    navyWallMat
  );
  // Dishwash-facing half of shared South divider wall (z in [-9.02, -8.95]); WC side uses creamWallMat below
  addBox(
    group,
    dwWidth,
    BETUAH_L2_HEIGHT,
    0.07,
    dwCx + 0.16,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    -8.985,
    navyWallMat
  );
  addBox(
    group,
    dwWidth - 0.14,
    1.28,
    0.04,
    dwCx,
    BETUAH_L2_FLOOR_Y + 0.64,
    dw.maxZ - 0.05,
    wetFloorMat
  );
  // Stainless vertical support pipe at front pass-through (Image 3)
  addBox(
    group,
    0.09,
    BETUAH_L2_HEIGHT,
    0.09,
    dw.minX + 0.12,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    dwCz + 0.25,
    metalChromeMat
  );

  // Small half-height divider wall at the South side of the Dishwash pass-through opening
  const dishDivider = BETUAH_L2_DISHWASH_DIVIDER_BOUNDS;
  const dividerW = 0.2;
  const dividerD = dishDivider.maxZ - dishDivider.minZ;
  const dividerCx = (dishDivider.minX + dishDivider.maxX) / 2;
  const dividerCz = (dishDivider.minZ + dishDivider.maxZ) / 2;
  const dividerGroup = new THREE.Group();
  dividerGroup.name = 'BetuahL2DishwashDividerWall';
  addBox(
    dividerGroup,
    dividerW,
    0.96,
    dividerD,
    dividerCx,
    BETUAH_L2_FLOOR_Y + 0.48,
    dividerCz,
    greenWallMat
  );
  addBox(
    dividerGroup,
    dividerW,
    0.25,
    dividerD,
    dividerCx,
    BETUAH_L2_FLOOR_Y + 1.085,
    dividerCz,
    yellowBandWallMat
  );
  addBox(
    dividerGroup,
    dividerW + 0.03,
    0.04,
    dividerD + 0.02,
    dividerCx,
    BETUAH_L2_FLOOR_Y + dishDivider.height - 0.02,
    dividerCz,
    woodBrownMat
  );
  group.add(dividerGroup);

  // Stainless steel commercial twin-sink bench along the South/right wall (replaces removed black fridge spot)
  const sinkGroup = new THREE.Group();
  sinkGroup.name = 'BetuahL2DishwashSink';

  const sinkCx = 46.95;
  const sinkCz = -9.42;
  const sinkW = 2.6;
  const sinkD = 0.72;
  const sinkH = 0.86;
  const sinkY = BETUAH_L2_FLOOR_Y;

  // 6 stainless legs + lower storage rack shelf + clean plates & soap jerrycans
  for (const lx of [sinkCx - sinkW / 2 + 0.08, sinkCx, sinkCx + sinkW / 2 - 0.08]) {
    for (const lz of [sinkCz - sinkD / 2 + 0.08, sinkCz + sinkD / 2 - 0.08]) {
      addBox(sinkGroup, 0.045, sinkH - 0.06, 0.045, lx, sinkY + (sinkH - 0.06) / 2, lz, metalChromeMat);
    }
  }
  addBox(sinkGroup, sinkW - 0.08, 0.03, sinkD - 0.08, sinkCx, sinkY + 0.2, sinkCz, metalChromeMat);
  const stackGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.13, 0.18, 14));
  for (const sx of [46.2, 46.65]) {
    const stack = new THREE.Mesh(stackGeo, ceramicWhiteMat);
    stack.position.set(sx, sinkY + 0.305, sinkCz);
    sinkGroup.add(stack);
  }
  addBox(sinkGroup, 0.22, 0.28, 0.16, 47.45, sinkY + 0.355, sinkCz, kulkasBlueMat);
  addBox(sinkGroup, 0.2, 0.25, 0.15, 47.78, sinkY + 0.34, sinkCz, yellowBandWallMat);

  // Main brushed stainless countertop deck + apron + rear splashback along South wall
  addBox(sinkGroup, sinkW, 0.06, sinkD, sinkCx, sinkY + sinkH - 0.03, sinkCz, metalChromeMat);
  addBox(sinkGroup, sinkW, 0.16, 0.04, sinkCx, sinkY + sinkH - 0.09, sinkCz - sinkD / 2 + 0.02, metalChromeMat);
  addBox(sinkGroup, sinkW, 0.18, 0.035, sinkCx, sinkY + sinkH + 0.09, sinkCz + sinkD / 2 - 0.018, metalChromeMat);

  // Twin deep wash basins + soapy water + arched gooseneck faucets facing North (-Z)
  const soapWaterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.72,
    })
  );
  for (const basinX of [46.22, 47.02]) {
    addBox(sinkGroup, 0.62, 0.16, 0.48, basinX, sinkY + sinkH - 0.1, sinkCz - 0.03, metalChromeMat);
    addBox(sinkGroup, 0.54, 0.02, 0.4, basinX, sinkY + sinkH - 0.008, sinkCz - 0.03, darkMetalMat);
    addBox(sinkGroup, 0.52, 0.014, 0.38, basinX, sinkY + sinkH + 0.002, sinkCz - 0.03, soapWaterMat);
    const fz = sinkCz + 0.28;
    const post = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.016, 0.02, 0.24, 10)),
      metalChromeMat
    );
    post.position.set(basinX, sinkY + sinkH + 0.12, fz);
    sinkGroup.add(post);
    const spout = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 10)),
      metalChromeMat
    );
    spout.rotation.x = Math.PI / 2;
    spout.position.set(basinX, sinkY + sinkH + 0.23, fz - 0.075);
    sinkGroup.add(spout);
    const nozzle = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.014, 0.012, 0.045, 10)),
      metalChromeMat
    );
    nozzle.position.set(basinX, sinkY + sinkH + 0.205, fz - 0.145);
    sinkGroup.add(nozzle);
    addBox(sinkGroup, 0.07, 0.022, 0.026, basinX + 0.05, sinkY + sinkH + 0.035, fz, kulkasBlueMat);
  }
  enhanceDishwashSinkProps(propCtx, sinkGroup, sinkCz, sinkY, sinkH);
  furnishings.add(sinkGroup);

  // North stainless open shelf rack stocked with kitchenware + white wall box
  const { fallbackGroup: shelfFb } = registerModelSlot(
    furnishings,
    'shelfLarge',
    46.85,
    BETUAH_L2_FLOOR_Y,
    -11.55,
    0,
    1.15,
    1.52,
    0.48,
    { uniform: false, tintHex: 0xcbd5e1, tintBlend: 0.78, roughnessOverride: 0.32 }
  );
  addBox(shelfFb, 1.12, 1.48, 0.44, 0, 0.74, 0, metalChromeMat);
  addBox(group, 0.28, 0.28, 0.08, 46.85, BETUAH_L2_FLOOR_Y + 2.15, -11.92, ceramicWhiteMat);

  // Plate drying rack sitting cleanly on East end of the South-side dishwash sink counter
  const { fallbackGroup: rackFb } = registerModelSlot(
    furnishings,
    'dishrackPlates',
    47.82,
    BETUAH_L2_FLOOR_Y + 0.87,
    sinkCz - 0.02,
    Math.PI,
    0.58,
    0.34,
    0.46,
    { uniform: true }
  );
  addBox(rackFb, 0.52, 0.26, 0.45, 0, 0.13, 0, ceramicWhiteMat);

  registerModelSlot(
    furnishings,
    'trashcan',
    dw.minX + 1.2,
    BETUAH_L2_FLOOR_Y,
    dw.minZ + 0.4,
    0,
    0.44,
    0.66,
    0.44,
    { uniform: true }
  );

  // --- Annex 2: WC (Bottom-Right extending EAST +X with recessed 1m corridor & hinged door) ---
  const wc = BETUAH_L2_WC_BOUNDS;
  const wcWidth = wc.maxX - wc.minX;
  const wcDepth = wc.maxZ - wc.minZ;
  const wcCx = (wc.minX + wc.maxX) / 2;
  const wcCz = (wc.minZ + wc.maxZ) / 2;
  // Sealed structural WC slab + flush ceramic tile cap (starts cleanly at outer East wall face x = 45.36 so zero stairwell z-fighting!)
  addBox(
    group,
    wcWidth - 0.08,
    BETUAH_SLAB_THICKNESS,
    wcDepth + 0.12,
    wcCx + 0.12,
    BETUAH_L1_HEIGHT + BETUAH_SLAB_THICKNESS / 2,
    wcCz,
    l2CeilingMat
  );
  const wcFloorMesh = addBox(
    group,
    wcWidth - 0.08,
    0.018,
    wcDepth + 0.12,
    wcCx + 0.12,
    BETUAH_L2_FLOOR_Y + 0.005,
    wcCz,
    wetFloorMat
  );
  wcFloorMesh.name = 'BetuahWcFloor';
  // Doorway threshold floor patch strictly within WC doorway opening (x in [45.20, 45.36], z in [wcDoorMinZ, wcDoorMaxZ])
  addBox(
    group,
    0.16,
    BETUAH_SLAB_THICKNESS,
    wcDoorMaxZ - wcDoorMinZ,
    BETUAH_L2_BOUNDS.maxX + 0.08,
    BETUAH_L1_HEIGHT + BETUAH_SLAB_THICKNESS / 2,
    wc.doorCenterZ,
    l2CeilingMat
  );
  addBox(
    group,
    0.16,
    0.018,
    wcDoorMaxZ - wcDoorMinZ,
    BETUAH_L2_BOUNDS.maxX + 0.08,
    BETUAH_L2_FLOOR_Y + 0.005,
    wc.doorCenterZ,
    wetFloorMat
  );
  // Floor drain grate inside WC stall
  const wcInteriorCx = (wc.doorX + wc.maxX) / 2;
  addBox(group, 0.14, 0.006, 0.14, wcInteriorCx, BETUAH_L2_FLOOR_Y + 0.016, wcCz, darkMetalMat);

  addBox(group, wcWidth, 0.14, wcDepth + 0.16, wcCx + 0.16, BETUAH_ROOF_Y + 0.07, wcCz, ceilingMat);
  // WC exterior East, South, and extended North walls (start cleanly at outer East wall face x = 45.36, zero protrusion into stairwell!)
  addBox(
    group,
    0.16,
    BETUAH_L2_HEIGHT,
    wcDepth + 0.16,
    wc.maxX + 0.08,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    wcCz,
    creamWallMat
  );
  const wcSouthWall = addBox(
    group,
    wcWidth,
    BETUAH_L2_HEIGHT,
    0.14,
    wcCx + 0.16,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    wc.maxZ + 0.07,
    creamWallMat
  );
  wcSouthWall.name = 'BetuahWcSouthWall';
  // Continuous seamless cream interior North wall across entire WC width (starts at outer East wall face x = 45.36)
  const wcNorthWall = addBox(
    group,
    wcWidth,
    BETUAH_L2_HEIGHT,
    0.07,
    wcCx + 0.16,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    -8.915,
    creamWallMat
  );
  wcNorthWall.name = 'BetuahWcInteriorNorthWall';
  if (wc.maxX > dw.maxX) {
    const extNorthMinX = dw.maxX;
    const extNorthMaxX = wc.maxX + 0.16;
    addBox(
      group,
      extNorthMaxX - extNorthMinX,
      BETUAH_L2_HEIGHT,
      0.07,
      (extNorthMinX + extNorthMaxX) / 2,
      BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
      -8.985,
      creamWallMat
    );
  }

  // WC Interior rotated 90 deg clockwise onto South wall (facing North -Z):
  // Sitting toilet on South wall, sink to the right (West) of toilet, bucket + faucet on left (East) wall
  const { fallbackGroup: toiletFb } = registerModelSlot(
    furnishings,
    'toiletSquare',
    48.95,
    BETUAH_L2_FLOOR_Y + 0.014,
    wc.maxZ - 0.42,
    Math.PI,
    0.72,
    0.82,
    0.54,
    { name: 'BetuahWcToilet', uniform: true }
  );
  addBox(toiletFb, 0.56, 0.42, 0.42, 0, 0.21, 0.08, ceramicWhiteMat);
  addBox(toiletFb, 0.48, 0.48, 0.24, 0, 0.62, -0.2, ceramicWhiteMat);

  const { fallbackGroup: bathSinkFb } = registerModelSlot(
    furnishings,
    'bathroomSink',
    47.85,
    BETUAH_L2_FLOOR_Y + 0.014,
    wc.maxZ - 0.38,
    Math.PI,
    0.64,
    0.88,
    0.52,
    { name: 'BetuahWcSink', uniform: true }
  );
  addBox(bathSinkFb, 0.52, 0.16, 0.42, 0, 0.78, 0, ceramicWhiteMat);

  // Water bucket (ember), dipper (gayung) & wall faucet (kran) on East wall left of the South-wall toilet
  const bucketGroup = new THREE.Group();
  bucketGroup.name = 'BetuahWcBucketAndFaucet';
  const bucketX = wc.maxX - 0.36;
  const bucketZ = -6.12;
  const bucketMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.04 })
  );
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      roughness: 0.16,
      metalness: 0.1,
      transparent: true,
      opacity: 0.78,
    })
  );
  const faucetHandleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.12 })
  );
  const bucketMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.22, 0.17, 0.42, 16)),
    bucketMat
  );
  bucketMesh.position.set(bucketX, BETUAH_L2_FLOOR_Y + 0.224, bucketZ);
  bucketGroup.add(bucketMesh);
  const bucketRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.22, 0.014, 8, 20)),
    bucketMat
  );
  bucketRim.rotation.x = Math.PI / 2;
  bucketRim.position.set(bucketX, BETUAH_L2_FLOOR_Y + 0.434, bucketZ);
  bucketGroup.add(bucketRim);
  const waterDisc = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 16)),
    waterMat
  );
  waterDisc.position.set(bucketX, BETUAH_L2_FLOOR_Y + 0.344, bucketZ);
  bucketGroup.add(waterDisc);
  // Plastic gayung (dipper) resting across bucket top
  const gayungCup = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.07, 0.06, 0.09, 12)),
    kulkasBlueMat
  );
  gayungCup.position.set(bucketX - 0.03, BETUAH_L2_FLOOR_Y + 0.475, bucketZ);
  bucketGroup.add(gayungCup);
  addBox(
    bucketGroup,
    0.14,
    0.018,
    0.03,
    bucketX - 0.13,
    BETUAH_L2_FLOOR_Y + 0.495,
    bucketZ,
    kulkasBlueMat
  );
  // Chrome wall faucet (kran air) directly above the bucket on the East wall
  const faucetY = BETUAH_L2_FLOOR_Y + 0.68;
  addBox(bucketGroup, 0.025, 0.075, 0.075, wc.maxX - 0.012, faucetY, bucketZ, metalChromeMat);
  addBox(bucketGroup, 0.18, 0.028, 0.028, wc.maxX - 0.1, faucetY, bucketZ, metalChromeMat);
  addBox(bucketGroup, 0.026, 0.045, 0.026, wc.maxX - 0.18, faucetY - 0.025, bucketZ, metalChromeMat);
  addBox(bucketGroup, 0.028, 0.025, 0.085, wc.maxX - 0.09, faucetY + 0.032, bucketZ, faucetHandleMat);
  furnishings.add(bucketGroup);

  // Recessed ~1m WC entry corridor (butts cleanly between L2 East wall x = 45.36 and WC partition x = 46.14)
  const wcCorridorGroup = new THREE.Group();
  wcCorridorGroup.name = 'BetuahL2WcCorridor';
  const corridorStartX = BETUAH_L2_BOUNDS.maxX + 0.16;
  const corridorEndX = wc.doorX - 0.06;
  const corridorLen = corridorEndX - corridorStartX;
  const corridorCx = (corridorStartX + corridorEndX) / 2;
  addBox(
    wcCorridorGroup,
    corridorLen,
    BETUAH_L2_HEIGHT,
    0.12,
    corridorCx,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    wcDoorMinZ - 0.06,
    creamWallMat
  );
  addBox(
    wcCorridorGroup,
    corridorLen,
    BETUAH_L2_HEIGHT,
    0.12,
    corridorCx,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    wcDoorMaxZ + 0.06,
    creamWallMat
  );
  // Interior WC partition flanks + transom framing the recessed WC door at x = wc.doorX
  addBox(
    wcCorridorGroup,
    0.12,
    BETUAH_L2_HEIGHT,
    wcDoorMinZ - wc.minZ,
    wc.doorX,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    (wc.minZ + wcDoorMinZ) / 2,
    creamWallMat
  );
  addBox(
    wcCorridorGroup,
    0.12,
    BETUAH_L2_HEIGHT,
    wc.maxZ - wcDoorMaxZ,
    wc.doorX,
    BETUAH_L2_FLOOR_Y + BETUAH_L2_HEIGHT / 2,
    (wcDoorMaxZ + wc.maxZ) / 2,
    creamWallMat
  );
  addBox(
    wcCorridorGroup,
    0.12,
    BETUAH_L2_HEIGHT - 2.12,
    wcDoorMaxZ - wcDoorMinZ,
    wc.doorX,
    BETUAH_L2_FLOOR_Y + 2.12 + (BETUAH_L2_HEIGHT - 2.12) / 2,
    wc.doorCenterZ,
    creamWallMat
  );
  group.add(wcCorridorGroup);

  // Full sealed door frame (jambs, top lintel & floor sill) eliminating any gap/slit around WC door
  const wcDoorFrameGroup = new THREE.Group();
  wcDoorFrameGroup.name = 'BetuahWcDoorFrame';
  addBox(
    wcDoorFrameGroup,
    0.14,
    2.12,
    0.05,
    wc.doorX,
    BETUAH_L2_FLOOR_Y + 1.06,
    wcDoorMinZ + 0.025,
    darkWoodMat
  );
  addBox(
    wcDoorFrameGroup,
    0.14,
    2.12,
    0.05,
    wc.doorX,
    BETUAH_L2_FLOOR_Y + 1.06,
    wcDoorMaxZ - 0.025,
    darkWoodMat
  );
  addBox(
    wcDoorFrameGroup,
    0.14,
    0.05,
    wcDoorMaxZ - wcDoorMinZ,
    wc.doorX,
    BETUAH_L2_FLOOR_Y + 2.095,
    wc.doorCenterZ,
    darkWoodMat
  );
  addBox(
    wcDoorFrameGroup,
    0.14,
    0.016,
    wcDoorMaxZ - wcDoorMinZ,
    wc.doorX,
    BETUAH_L2_FLOOR_Y + 0.012,
    wc.doorCenterZ,
    metalChromeMat
  );
  group.add(wcDoorFrameGroup);

  // Hinged WC Door Pivot snugly fitted inside BetuahWcDoorFrame (opens inward East into WC stall)
  const wcDoorPivot = new THREE.Group();
  wcDoorPivot.name = 'BetuahWcDoorPivot';
  const doorHingeZ = wcDoorMinZ + 0.045;
  wcDoorPivot.position.set(wc.doorX, BETUAH_L2_FLOOR_Y + 0.014, doorHingeZ);
  const doorWidth = wcDoorMaxZ - wcDoorMinZ - 0.09;
  addBox(wcDoorPivot, 0.06, 2.07, doorWidth, 0, 1.035, doorWidth / 2, wcDoorMat);
  addBox(wcDoorPivot, 0.1, 0.05, 0.14, 0, 1.0, doorWidth - 0.12, metalChromeMat);
  // Small rectangular grid ventilation window on upper half of WC door (Photo 12)
  addBox(wcDoorPivot, 0.072, 0.24, 0.18, 0, 1.46, doorWidth / 2, darkWoodMat);
  for (let vg = -1; vg <= 1; vg++) {
    addBox(wcDoorPivot, 0.076, 0.014, 0.16, 0, 1.46 + vg * 0.055, doorWidth / 2, ceramicWhiteMat);
  }
  addBox(wcDoorPivot, 0.076, 0.22, 0.014, 0, 1.46, doorWidth / 2, ceramicWhiteMat);

  const wcDoorHitbox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 2.07, doorWidth)),
    sharedHitboxMat
  );
  wcDoorHitbox.name = 'BetuahWcDoorHitbox';
  wcDoorHitbox.position.set(0, 1.035, doorWidth / 2);
  wcDoorPivot.add(wcDoorHitbox);
  registerInteractable(interactables, wcDoorHitbox, 'BETUAH_WC_DOOR');
  group.add(wcDoorPivot);

  // =========================================================================
  // 6. CEILING BOHLAM BULBS, SPINNING FANS, EXTERIOR NEIGHBORHOOD & LIGHTING
  // =========================================================================
  const bulbRosetteGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.056, 0.032, 16));
  const bulbCordGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.08, 8));
  const bulbSocketGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.032, 0.048, 14));
  const bulbRingGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 12));
  const bulbNeckGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.042, 0.045, 14));
  const bulbDomeGeo = trackGeo(new THREE.SphereGeometry(0.048, 16, 12));

  const bulbLitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff6dc,
      emissiveIntensity: 2.2,
      roughness: 0.12,
    })
  );
  const bulbUnlitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.45,
      metalness: 0.08,
    })
  );

  // Soft radial LED bulb glow halo sprite (jsdom-safe)
  let bulbHaloTex: THREE.CanvasTexture | null = null;
  let bulbHaloMat: THREE.SpriteMaterial | null = null;
  if (typeof document !== 'undefined') {
    const hc = document.createElement('canvas');
    hc.width = 128;
    hc.height = 128;
    let hctx: CanvasRenderingContext2D | null = null;
    try {
      hctx = hc.getContext('2d');
    } catch {
      hctx = null;
    }
    if (hctx) {
      const grad = hctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0, 'rgba(255, 250, 232, 0.92)');
      grad.addColorStop(0.32, 'rgba(255, 240, 200, 0.44)');
      grad.addColorStop(0.7, 'rgba(255, 232, 180, 0.12)');
      grad.addColorStop(1, 'rgba(255, 232, 180, 0)');
      hctx.fillStyle = grad;
      hctx.fillRect(0, 0, 128, 128);
      bulbHaloTex = new THREE.CanvasTexture(hc);
      bulbHaloTex.colorSpace = THREE.SRGBColorSpace;
      bulbHaloMat = trackMat(
        new THREE.SpriteMaterial({
          map: bulbHaloTex,
          color: 0xfff8e6,
          transparent: true,
          opacity: 0.58,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
    }
  }

  const addCeilingBulb = (
    parent: THREE.Object3D,
    bx: number,
    ceilingY: number,
    bz: number,
    hasCord: boolean,
    lit = true
  ): void => {
    const bulbGroup = new THREE.Group();
    bulbGroup.name = 'BetuahCeilingBulb';
    bulbGroup.position.set(bx, ceilingY, bz);

    const rosette = new THREE.Mesh(bulbRosetteGeo, ceramicWhiteMat);
    rosette.position.set(0, -0.016, 0);
    bulbGroup.add(rosette);

    let dropY = -0.032;
    if (hasCord) {
      const cord = new THREE.Mesh(bulbCordGeo, darkCableMat);
      cord.position.set(0, dropY - 0.04, 0);
      bulbGroup.add(cord);
      dropY -= 0.08;
    }

    const socket = new THREE.Mesh(bulbSocketGeo, ceramicWhiteMat);
    socket.position.set(0, dropY - 0.024, 0);
    bulbGroup.add(socket);

    const ring = new THREE.Mesh(bulbRingGeo, metalChromeMat);
    ring.position.set(0, dropY - 0.052, 0);
    bulbGroup.add(ring);

    const neck = new THREE.Mesh(bulbNeckGeo, ceramicWhiteMat);
    neck.position.set(0, dropY - 0.078, 0);
    bulbGroup.add(neck);

    const dome = new THREE.Mesh(bulbDomeGeo, lit ? bulbLitMat : bulbUnlitMat);
    dome.scale.set(1, 1.12, 1);
    dome.position.set(0, dropY - 0.118, 0);
    bulbGroup.add(dome);

    if (lit && bulbHaloMat) {
      const halo = new THREE.Sprite(bulbHaloMat);
      halo.position.set(0, dropY - 0.125, 0);
      halo.scale.set(0.46, 0.46, 1);
      bulbGroup.add(halo);
    }

    parent.add(bulbGroup);
  };

  // Hanging bohlam ceiling bulbs across L1 dining/kitchen (each lit bulb aligns 1:1 with a PointLight dome center)
  const l1LitBulbAnchors: Array<{ x: number; y: number; z: number; color: number; intensity: number; distance: number }> = [
    { x: 37.4, y: BETUAH_L1_HEIGHT - 0.23, z: 3.8, color: 0xfff5e4, intensity: 3.4, distance: 12.0 },
    { x: 42.8, y: BETUAH_L1_HEIGHT - 0.23, z: 3.8, color: 0xfff7ea, intensity: 3.4, distance: 12.0 },
    { x: 37.4, y: BETUAH_L1_HEIGHT - 0.23, z: 0.4, color: 0xfff6e6, intensity: 3.2, distance: 11.5 },
    { x: 42.6, y: BETUAH_L1_HEIGHT - 0.23, z: -1.2, color: 0xfff7ea, intensity: 3.5, distance: 12.0 },
    { x: 37.4, y: BETUAH_L1_HEIGHT - 0.23, z: -3.4, color: 0xfff9f0, intensity: 3.8, distance: 12.0 },
  ];
  for (const b of l1LitBulbAnchors) {
    addCeilingBulb(furnishings, b.x, BETUAH_L1_HEIGHT, b.z, true, true);
  }

  // Hanging bohlam ceiling bulbs across L2 dining hall + flush bulbs in Dishwash & WC (exact 1:1 PointLight alignment)
  const l2LitBulbAnchors: Array<{ x: number; y: number; z: number; color: number; intensity: number; distance: number; hasCord: boolean }> = [
    { x: 37.8, y: BETUAH_ROOF_Y - 0.23, z: -8.8, color: 0xfff6e6, intensity: 3.4, distance: 12.5, hasCord: true },
    { x: 42.0, y: BETUAH_ROOF_Y - 0.23, z: -12.6, color: 0xfff6e6, intensity: 3.6, distance: 13.0, hasCord: true },
    { x: 39.2, y: BETUAH_ROOF_Y - 0.23, z: -16.0, color: 0xf8fbff, intensity: 3.2, distance: 12.0, hasCord: true },
    { x: 47.0, y: BETUAH_ROOF_Y - 0.15, z: -10.5, color: 0xf0f8ff, intensity: 3.4, distance: 9.5, hasCord: false },
    { x: wcInteriorCx, y: BETUAH_ROOF_Y - 0.15, z: wcCz, color: 0xf2f9ff, intensity: 3.4, distance: 9.5, hasCord: false },
  ];
  for (const b of l2LitBulbAnchors) {
    addCeilingBulb(furnishings, b.x, BETUAH_ROOF_Y, b.z, b.hasCord, true);
  }
  // Authentic unlit spare socket in L2 South-East & flush corridor bulb
  addCeilingBulb(furnishings, 41.5, BETUAH_ROOF_Y, -8.5, true, false);
  addCeilingBulb(furnishings, (wc.minX + wc.doorX) / 2, BETUAH_ROOF_Y, wc.doorCenterZ, false, true);

  // Authentic Indonesian KDK/Panasonic 3-blade ceiling fans (Photo 3):
  // Stationary ceiling canopy + slender downrod; strictly concentric zero-wobble spinning rotor
  const fanCanopyGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.032, 0.065, 18));
  const fanDownrodGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.34, 12));
  const fanCollarGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.056, 0.045, 16));
  const fanMotorDrumGeo = trackGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.052, 24));
  const fanVentRingGeo = trackGeo(new THREE.CylinderGeometry(0.128, 0.128, 0.014, 24));
  const fanMotorCapGeo = trackGeo(new THREE.CylinderGeometry(0.112, 0.088, 0.026, 24));
  const fanEmblemGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.006, 14));
  const fanBracketGeo = trackGeo(new THREE.BoxGeometry(0.062, 0.012, 0.15));
  const fanRivetGeo = trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.014, 8));
  const fanBladeGeo = trackGeo(new THREE.BoxGeometry(0.125, 0.007, 0.56));
  const fanBladeRibGeo = trackGeo(new THREE.BoxGeometry(0.018, 0.009, 0.52));
  const fanBladeEdgeGeo = trackGeo(new THREE.BoxGeometry(0.014, 0.008, 0.555));

  const fanEmblemMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc26a2b, roughness: 0.45, metalness: 0.2 })
  );
  const fanDustEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9e9588, roughness: 0.78, metalness: 0.1 })
  );

  interface BetuahFanController {
    id: BetuahFanId;
    label: string;
    rotor: THREE.Group;
    axis: 'y' | 'z';
    direction: 1 | -1;
    maxSpeed: number;
    currentSpeed: number;
    ledMats: THREE.MeshBasicMaterial[];
  }
  const betuahFans: BetuahFanController[] = [];
  const registerFanHitbox = (
    parentObj: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    id: BetuahFanId,
    label: string
  ): THREE.Mesh => {
    const hitbox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), sharedHitboxMat);
    hitbox.name = `BetuahFanHitbox-${id}`;
    hitbox.position.set(x, y, z);
    parentObj.add(hitbox);
    registerInteractable(interactables, hitbox, 'BETUAH_FAN');
    hitbox.userData.fanId = id;
    hitbox.userData.fanLabel = label;
    return hitbox;
  };

  const buildCeilingFan = (
    id: BetuahFanId,
    label: string,
    name: string,
    fx: number,
    ceilingY: number,
    fz: number
  ): BetuahFanController => {
    const fanGroup = new THREE.Group();
    fanGroup.name = name;
    fanGroup.position.set(fx, ceilingY, fz);

    // Stationary ceiling mount canopy, slender vertical downrod & lower collar bell
    const canopy = new THREE.Mesh(fanCanopyGeo, fanBladeMat);
    canopy.position.set(0, -0.032, 0);
    fanGroup.add(canopy);

    const downrod = new THREE.Mesh(fanDownrodGeo, fanBladeMat);
    downrod.position.set(0, -0.2, 0);
    fanGroup.add(downrod);

    const collar = new THREE.Mesh(fanCollarGeo, fanBladeMat);
    collar.position.set(0, -0.35, 0);
    fanGroup.add(collar);

    // Strictly concentric spinning rotor hub + 3 pitched stamped-steel blades (zero wobble!)
    const rotor = new THREE.Group();
    rotor.name = 'CeilingFanRotor';
    rotor.position.set(0, -0.39, 0);

    const motorDrum = new THREE.Mesh(fanMotorDrumGeo, fanBladeMat);
    rotor.add(motorDrum);

    const ventRing = new THREE.Mesh(fanVentRingGeo, darkMetalMat);
    ventRing.position.set(0, -0.028, 0);
    rotor.add(ventRing);

    const motorCap = new THREE.Mesh(fanMotorCapGeo, fanBladeMat);
    motorCap.position.set(0, -0.042, 0);
    rotor.add(motorCap);

    const emblem = new THREE.Mesh(fanEmblemGeo, fanEmblemMat);
    emblem.position.set(0, -0.056, 0);
    rotor.add(emblem);

    for (let b = 0; b < 3; b++) {
      const bladeHolder = new THREE.Group();
      bladeHolder.rotation.y = (b * Math.PI * 2) / 3;

      const bracket = new THREE.Mesh(fanBracketGeo, fanBladeMat);
      bracket.position.set(0, 0.008, 0.15);
      bladeHolder.add(bracket);

      for (const rx of [-0.016, 0.016]) {
        const rivet = new THREE.Mesh(fanRivetGeo, darkMetalMat);
        rivet.position.set(rx, 0.008, 0.19);
        bladeHolder.add(rivet);
      }

      const bladeUnit = new THREE.Group();
      bladeUnit.position.set(0, 0.006, 0.42);
      bladeUnit.rotation.z = 0.14; // ~8 degree aerodynamic pitch

      const bladeMesh = new THREE.Mesh(fanBladeGeo, fanBladeMat);
      bladeUnit.add(bladeMesh);

      const rib = new THREE.Mesh(fanBladeRibGeo, fanBladeMat);
      rib.position.set(0, 0.002, 0);
      bladeUnit.add(rib);

      const dustyEdge = new THREE.Mesh(fanBladeEdgeGeo, fanDustEdgeMat);
      dustyEdge.position.set(0.056, 0, 0);
      bladeUnit.add(dustyEdge);

      bladeHolder.add(bladeUnit);
      rotor.add(bladeHolder);
    }

    fanGroup.add(rotor);
    registerFanHitbox(fanGroup, 1.15, 0.44, 1.15, 0, -0.36, 0, id, label);
    furnishings.add(fanGroup);

    const ctrl: BetuahFanController = {
      id,
      label,
      rotor,
      axis: 'y',
      direction: -1,
      maxSpeed: 6.5,
      currentSpeed: 6.5,
      ledMats: [],
    };
    betuahFans.push(ctrl);
    return ctrl;
  };
  const l1CeilingFanCtrl = buildCeilingFan(
    'l1-ceiling',
    'Kipas Plafon L1',
    'BetuahL1CeilingFan',
    40.4,
    BETUAH_L1_HEIGHT,
    2.6
  );
  const l2CeilingFanCtrl = buildCeilingFan(
    'l2-ceiling',
    'Kipas Plafon L2',
    'BetuahL2CeilingFan',
    40.0,
    BETUAH_ROOF_Y,
    -12.8
  );

  // Realistic oscillating wall-mounted fans on West balcony posts, center pillar, dishwash & L1 walls
  const pullCordGeo = trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.22, 6));
  const pullBeadGeo = trackGeo(new THREE.SphereGeometry(0.012, 8, 8));
  const addWallCageFan = (
    id: BetuahFanId,
    label: string,
    fx: number,
    fy: number,
    fz: number,
    rotY: number,
    bladeHex: number,
    hubHex: number,
    name?: string
  ): void => {
    const fg = new THREE.Group();
    if (name) {
      fg.name = name;
    }
    fg.position.set(fx, fy, fz);
    fg.rotation.y = rotY;
    // White teardrop wall-mount bracket + angled support arm + power LED + pull-cord switch
    addBox(fg, 0.11, 0.22, 0.05, 0, -0.14, -0.1, ceramicWhiteMat);
    addBox(fg, 0.06, 0.06, 0.14, 0, -0.02, -0.06, ceramicWhiteMat);

    const ledMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    addBox(fg, 0.024, 0.024, 0.016, 0, -0.2, -0.072, ledMat);
    const cord = new THREE.Mesh(pullCordGeo, darkCableMat);
    cord.position.set(0.025, -0.34, -0.09);
    fg.add(cord);
    const bead = new THREE.Mesh(pullBeadGeo, ceramicWhiteMat);
    bead.position.set(0.025, -0.45, -0.09);
    fg.add(bead);

    // Tilted fan head facing slightly downward toward diners
    const head = new THREE.Group();
    head.rotation.x = 0.26;
    head.position.set(0, 0.06, 0.02);
    const motorHousing = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 12)),
      ceramicWhiteMat
    );
    motorHousing.rotation.x = Math.PI / 2;
    motorHousing.position.set(0, 0, -0.07);
    head.add(motorHousing);

    const outerRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.24, 0.014, 8, 24)),
      darkMetalMat
    );
    head.add(outerRing);
    const innerRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.14, 0.008, 6, 18)),
      darkMetalMat
    );
    innerRing.position.z = 0.04;
    head.add(innerRing);

    const bladeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: bladeHex, roughness: 0.36, metalness: 0.1 })
    );
    const hubMat = trackMat(
      new THREE.MeshStandardMaterial({ color: hubHex, roughness: 0.4, metalness: 0.15 })
    );
    const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14)), hubMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = 0.045;
    head.add(cap);

    const rotor = new THREE.Group();
    rotor.position.z = 0.01;
    for (let b = 0; b < 3; b++) {
      const bh = new THREE.Group();
      bh.rotation.z = (b * Math.PI * 2) / 3;
      addBox(bh, 0.085, 0.19, 0.01, 0, 0.1, 0, bladeMat);
      rotor.add(bh);
    }
    head.add(rotor);
    fg.add(head);
    registerFanHitbox(fg, 0.56, 0.62, 0.34, 0, 0.0, 0.02, id, label);
    betuahFans.push({
      id,
      label,
      rotor,
      axis: 'z',
      direction: 1,
      maxSpeed: 9.0,
      currentSpeed: 9.0,
      ledMats: [ledMat],
    });
    furnishings.add(fg);
  };
  // 2 West balcony steel post fans centered directly on the steel posts (pz = -11.80, -15.80)
  addWallCageFan(
    'l2-west-mid',
    'Kipas Dinding Barat Tengah L2',
    34.9,
    BETUAH_L2_FLOOR_Y + 2.42,
    -11.8,
    Math.PI / 2,
    0x27272a,
    0x18181b
  );
  addWallCageFan(
    'l2-west-north',
    'Kipas Dinding Barat Utara L2',
    34.9,
    BETUAH_L2_FLOOR_Y + 2.42,
    -15.8,
    Math.PI / 2,
    0x86efac,
    0x22c55e
  );
  // High pillar fan mounted on freestanding center tri-color pillar beside Row 0 center tables
  addWallCageFan(
    'l2-center-pillar',
    'Kipas Pilar Tengah L2',
    BETUAH_L2_CENTER_PILLAR.x,
    BETUAH_L2_FLOOR_Y + 2.48,
    BETUAH_L2_CENTER_PILLAR.z - BETUAH_L2_CENTER_PILLAR.size / 2 - 0.12,
    Math.PI,
    0x475569,
    0xe2e8f0,
    'BetuahL2CenterPillarFan'
  );
  // Small exhaust fan inside Tempat Cuci Piring mounted flush on dark navy North wall (z = -12.00)
  addWallCageFan(
    'l2-dishwash',
    'Kipas Exhaust Cuci Piring',
    46.2,
    BETUAH_L2_FLOOR_Y + 2.12,
    -11.88,
    0,
    0x334155,
    0x94a3b8
  );
  // Matching oscillating wall fans on L1 West & East walls so L1 matches L2 environment
  addWallCageFan('l1-west', 'Kipas Dinding Barat L1', 34.92, 2.48, 3.2, Math.PI / 2, 0x9ca3af, 0xeab308);
  addWallCageFan('l1-east', 'Kipas Dinding Timur L1', 45.08, 2.48, 1.2, -Math.PI / 2, 0x475569, 0xe2e8f0);

  // Eye-level rotary wall regulator switches linked to L1 & L2 ceiling fans for effortless access
  const buildCeilingFanWallSwitch = (
    name: string,
    ctrl: BetuahFanController,
    sx: number,
    sy: number,
    sz: number,
    rotY: number
  ): void => {
    const swGroup = new THREE.Group();
    swGroup.name = name;
    swGroup.position.set(sx, sy, sz);
    swGroup.rotation.y = rotY;
    addBox(swGroup, 0.11, 0.13, 0.024, 0, 0, 0, ceramicWhiteMat);
    const knob = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.022, 0.025, 0.022, 14)),
      darkMetalMat
    );
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0, -0.012, 0.02);
    swGroup.add(knob);
    const swLedMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    addBox(swGroup, 0.018, 0.018, 0.012, 0, 0.036, 0.012, swLedMat);
    ctrl.ledMats.push(swLedMat);
    registerFanHitbox(swGroup, 0.22, 0.24, 0.14, 0, 0, 0.03, ctrl.id, ctrl.label);
    group.add(swGroup);
  };
  buildCeilingFanWallSwitch(
    'BetuahL1CeilingFanSwitch',
    l1CeilingFanCtrl,
    45.11,
    1.38,
    4.45,
    -Math.PI / 2
  );
  buildCeilingFanWallSwitch(
    'BetuahL2CeilingFanSwitch',
    l2CeilingFanCtrl,
    38.58,
    BETUAH_L2_FLOOR_Y + 1.38,
    -6.045,
    Math.PI
  );

  const isJsdomEnv =
    typeof window !== 'undefined' && /jsdom/i.test(window.navigator?.userAgent ?? '');
  const shouldLoadModels = options.autoLoadAssets !== false && !isJsdomEnv;

  // Grounded, dense, looping Bandung hillside kampung exterior + real-photo panorama sky
  const exteriorHandle = buildBetuahExterior(group, {
    loadPhotoBackdrop: shouldLoadModels,
    embeddedInMainWorld: options.embeddedInMainWorld,
  });
  const dipatiUkurHandle = buildBetuahDipatiUkurStreetscape(group, interactables, {
    loadExternalModels: shouldLoadModels,
    embeddedInMainWorld: options.embeddedInMainWorld,
  });
  const parkingHandle = buildBetuahMotorcycleParking(group, {
    embeddedInMainWorld: options.embeddedInMainWorld,
  });
  const menuPostersHandle = buildBetuahL1MenuPosters(furnishings);
  const interiorPhotoDetailsHandle = buildBetuahInteriorPhotoDetails(furnishings);
  addPlasticBaksoStool(
    parkingHandle.group,
    45.95,
    0,
    7.25,
    'BetuahParkingAttendantStool',
    0x2563eb,
    3,
    { lookX: 41.5, lookZ: 8.5, floor: 1 }
  );

  // =========================================================================
  // 7. PHOTO-ACCURATE WEATHERING, DAMAGE, EXPOSED WIRING & LIVED-IN CLUTTER
  // =========================================================================

  // 7A. L2 Ceiling Damage: sagging dark gypsum cracks, 9 physical 3D peeling paint curls, & tan patch board
  const ceilingDamageGroup = new THREE.Group();
  ceilingDamageGroup.name = 'BetuahL2CeilingDamage';

  const crackDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x171412,
      roughness: 0.96,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const paintFlakeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1ece2,
      roughness: 0.9,
      metalness: 0.01,
      side: THREE.DoubleSide,
    })
  );
  const tanPatchBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2b299,
      roughness: 0.92,
      metalness: 0.02,
    })
  );

  // Diagonal dark jagged gypsum crack in South-East ceiling corner above TOILET partition (Photos 1 & 2)
  const seCrack = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.48, 0.075)), crackDarkMat);
  seCrack.rotation.x = Math.PI / 2;
  seCrack.rotation.z = 0.24;
  seCrack.position.set(43.25, BETUAH_ROOF_Y - 0.008, -7.05);
  ceilingDamageGroup.add(seCrack);

  // Secondary sagging gypsum board seam crack near center-east ceiling (Photo 2)
  const midCrack = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.12, 0.042)), crackDarkMat);
  midCrack.rotation.x = Math.PI / 2;
  midCrack.rotation.z = -0.11;
  midCrack.position.set(42.1, BETUAH_ROOF_Y - 0.008, -11.45);
  ceilingDamageGroup.add(midCrack);

  // Mismatched unpainted tan gypsum patch board nailed proud over West bamboo blinds (Photo 4 & Crop 1)
  addBox(
    ceilingDamageGroup,
    0.72,
    0.026,
    2.68,
    BETUAH_L2_BOUNDS.minX + 0.36,
    BETUAH_ROOF_Y - 0.016,
    -10.2,
    tanPatchBoardMat
  );
  // Subtle recessed dark seam trim & screw heads on patch board
  addBox(
    ceilingDamageGroup,
    0.74,
    0.01,
    2.7,
    BETUAH_L2_BOUNDS.minX + 0.36,
    BETUAH_ROOF_Y - 0.004,
    -10.2,
    crackDarkMat
  );

  // 9 physical 3D curled peeling white paint flakes around ceiling fan & downlights (Photo 3)
  const flakeBackGeo = trackGeo(new THREE.PlaneGeometry(0.068, 0.052));
  const flakeCurlGeo = trackGeo(new THREE.BoxGeometry(0.056, 0.032, 0.003));
  const peelingFlakeSpots: Array<[number, number, number, number]> = [
    [39.45, -12.35, 0.55, 0.4],
    [40.62, -12.55, 0.72, 1.3],
    [39.72, -13.42, 0.64, 2.2],
    [40.35, -11.95, 0.48, -0.7],
    [38.95, -13.05, 0.8, 0.9],
    [41.15, -13.25, 0.58, 2.8],
    [38.25, -10.85, 0.66, -1.2],
    [40.85, -9.95, 0.52, 0.25],
    [39.15, -15.1, 0.7, 1.7],
  ];
  for (const [fx, fz, tiltX, yawY] of peelingFlakeSpots) {
    const backSpot = new THREE.Mesh(flakeBackGeo, crackDarkMat);
    backSpot.rotation.x = Math.PI / 2;
    backSpot.rotation.z = yawY;
    backSpot.position.set(fx, BETUAH_ROOF_Y - 0.006, fz);
    ceilingDamageGroup.add(backSpot);

    const curl = new THREE.Mesh(flakeCurlGeo, paintFlakeMat);
    curl.position.set(fx, BETUAH_ROOF_Y - 0.022, fz);
    curl.rotation.y = yawY;
    curl.rotation.x = tiltX;
    ceilingDamageGroup.add(curl);
  }
  furnishings.add(ceilingDamageGroup);

  // 7B. Exposed Drooping Wiring across Ceiling, Pillars, Brown Door, Wi-Fi Box & Balcony Posts (Photos 1-4)
  const exposedWiringGroup = new THREE.Group();
  exposedWiringGroup.name = 'BetuahL2ExposedWiring';

  const addDroopingCable = (
    points: Array<[number, number, number]>,
    radius = 0.009,
    mat: THREE.Material = darkCableMat
  ): void => {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([px, py, pz]) => new THREE.Vector3(px, py, pz))
    );
    const tube = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, 14, radius, 5, false)),
      mat
    );
    exposedWiringGroup.add(tube);
  };

  // 1. Loose wire from L2 ceiling fan mount across ceiling down to center pillar wall fan (Photo 3)
  addDroopingCable([
    [40.0, BETUAH_ROOF_Y - 0.025, -12.8],
    [39.88, BETUAH_ROOF_Y - 0.06, -11.6],
    [39.78, BETUAH_ROOF_Y - 0.08, -10.5],
    [BETUAH_L2_CENTER_PILLAR.x + 0.03, BETUAH_L2_FLOOR_Y + 2.75, BETUAH_L2_CENTER_PILLAR.z - BETUAH_L2_CENTER_PILLAR.size / 2 - 0.14],
    [BETUAH_L2_CENTER_PILLAR.x, BETUAH_L2_FLOOR_Y + 2.48, BETUAH_L2_CENTER_PILLAR.z - BETUAH_L2_CENTER_PILLAR.size / 2 - 0.12],
  ]);

  // 2. Long dark black power cable snaking across ceiling from NE tri-color column to East wall (Photo 2)
  addDroopingCable([
    [42.9, BETUAH_ROOF_Y - 0.04, -17.75],
    [43.55, BETUAH_ROOF_Y - 0.09, -16.1],
    [44.25, BETUAH_ROOF_Y - 0.07, -14.6],
    [45.08, BETUAH_ROOF_Y - 0.06, -13.2],
  ], 0.011);

  // 3. Messy drooping wires & coil right above brown service door & black vent grille (Crop 4)
  addDroopingCable([
    [45.1, BETUAH_ROOF_Y - 0.05, -13.35],
    [45.06, BETUAH_ROOF_Y - 0.16, -12.85],
    [45.08, BETUAH_ROOF_Y - 0.08, -12.4],
    [45.05, BETUAH_ROOF_Y - 0.21, -12.15],
    [45.1, BETUAH_ROOF_Y - 0.06, -11.95],
  ], 0.009);
  addDroopingCable([
    [45.09, BETUAH_ROOF_Y - 0.08, -13.1],
    [45.05, BETUAH_ROOF_Y - 0.19, -12.6],
    [45.09, BETUAH_ROOF_Y - 0.12, -12.1],
  ], 0.007);

  // 4. Tangled South-wall Wi-Fi router / outlet cords + pillar fan power cord (Photo 1 / Crop 2)
  addDroopingCable([
    [38.05, BETUAH_L2_FLOOR_Y + 1.98, -6.05],
    [38.22, BETUAH_L2_FLOOR_Y + 1.62, -6.08],
    [38.42, BETUAH_L2_FLOOR_Y + 1.48, -6.05],
    [38.35, BETUAH_L2_FLOOR_Y + 1.15, -6.07],
  ], 0.008);
  addDroopingCable([
    [38.0, BETUAH_L2_FLOOR_Y + 2.82, -6.05],
    [38.08, BETUAH_L2_FLOOR_Y + 2.38, -6.06],
    [38.04, BETUAH_L2_FLOOR_Y + 1.98, -6.06],
  ], 0.007);
  addDroopingCable([
    [BETUAH_L2_CENTER_PILLAR.x, BETUAH_L2_FLOOR_Y + 2.34, BETUAH_L2_CENTER_PILLAR.z - BETUAH_L2_CENTER_PILLAR.size / 2 - 0.015],
    [BETUAH_L2_CENTER_PILLAR.x - 0.03, BETUAH_L2_FLOOR_Y + 1.72, BETUAH_L2_CENTER_PILLAR.z - BETUAH_L2_CENTER_PILLAR.size / 2 - 0.02],
    [BETUAH_L2_CENTER_PILLAR.x + 0.02, BETUAH_L2_FLOOR_Y + 1.05, BETUAH_L2_CENTER_PILLAR.z - BETUAH_L2_CENTER_PILLAR.size / 2 - 0.012],
    [BETUAH_L2_CENTER_PILLAR.x - 0.01, BETUAH_L2_FLOOR_Y + 0.35, BETUAH_L2_CENTER_PILLAR.z - BETUAH_L2_CENTER_PILLAR.size / 2 - 0.015],
  ], 0.008);

  // 5. Power cords taped down the 3 West balcony steel posts from wall fans (Crop 1)
  for (const postZ of [-7.85, -11.85, -15.85]) {
    addDroopingCable([
      [34.86, BETUAH_L2_FLOOR_Y + 2.3, postZ],
      [34.83, BETUAH_L2_FLOOR_Y + 1.7, postZ + 0.03],
      [34.84, BETUAH_L2_FLOOR_Y + 1.12, postZ - 0.02],
      [34.86, BETUAH_L2_FLOOR_Y + 0.72, postZ],
    ], 0.007);
  }

  // 6. TV hanging power cord down East wall
  addDroopingCable([
    [45.1, BETUAH_L2_FLOOR_Y + 1.72, BETUAH_L2_TV_Z],
    [45.06, BETUAH_L2_FLOOR_Y + 1.38, BETUAH_L2_TV_Z + 0.07],
    [45.1, BETUAH_L2_FLOOR_Y + 1.12, BETUAH_L2_TV_Z + 0.17],
  ], 0.008);
  group.add(exposedWiringGroup);

  // 7C. L2 Details: balcony diamond wire mesh, clean wall switches, wet puddles & subtle floor scraps
  const l2WeatheringGroup = new THREE.Group();
  l2WeatheringGroup.name = 'BetuahL2WeatheringDetails';

  // Balcony diamond wire mesh (kawat ram) between green parapet & steel rail (Photos 1, 4, 5)
  const northWireMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(BETUAH_WIDTH, 0.4)),
    balconyWireMeshMat
  );
  northWireMesh.position.set(BETUAH_ORIGIN.x, BETUAH_L2_FLOOR_Y + 0.92, BETUAH_L2_BOUNDS.minZ - 0.05);
  l2WeatheringGroup.add(northWireMesh);

  const westWireMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(westBalconyLen, 0.4)),
    balconyWireMeshMat
  );
  westWireMesh.rotation.y = Math.PI / 2;
  westWireMesh.position.set(BETUAH_L2_BOUNDS.minX - 0.05, BETUAH_L2_FLOOR_Y + 0.92, westBalconyCenterZ);
  l2WeatheringGroup.add(westWireMesh);

  // Clean wall outlet plates on East painted wall (South plate upgraded to interactive BetuahL2CeilingFanSwitch)
  for (const [sx, sy, sz, rotY] of [
    [45.11, BETUAH_L2_FLOOR_Y + 1.32, -12.02, -Math.PI / 2],
    [45.11, BETUAH_L2_FLOOR_Y + 1.18, BETUAH_L2_TV_Z + 0.19, -Math.PI / 2],
  ]) {
    const plate = addBox(l2WeatheringGroup, 0.095, 0.095, 0.018, sx, sy, sz, ceramicWhiteMat);
    plate.rotation.y = rotY;
  }

  // Glossy translucent wet water puddles on Tempat Cuci Piring & WC floors (Crop 3)
  const puddleGeo = trackGeo(new THREE.CircleGeometry(0.46, 14));
  for (const [px, pz, scaleX, scaleZ] of [
    [47.55, -10.85, 1.2, 0.85],
    [47.2, -9.85, 0.9, 1.15],
    [46.8, -7.85, 0.85, 0.72],
    [47.85, -7.2, 0.75, 0.95],
  ]) {
    const puddle = new THREE.Mesh(puddleGeo, wetPuddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.scale.set(scaleX, scaleZ, 1);
    puddle.position.set(px, BETUAH_L2_FLOOR_Y + 0.018, pz);
    l2WeatheringGroup.add(puddle);
  }

  // Subtle floor litter scraps tucked under tables & beside dishwash trashcan (Photo 5)
  const tissueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeae5db, roughness: 0.92 })
  );
  const tissueGeo = trackGeo(new THREE.DodecahedronGeometry(0.024, 0));
  for (const [lx, lz] of [
    [36.35, -13.1],
    [39.2, -16.25],
    [41.45, -11.4],
    [46.25, -11.45],
  ]) {
    const bit = new THREE.Mesh(tissueGeo, tissueMat);
    bit.scale.set(1.2, 0.45, 0.9);
    bit.position.set(lx, BETUAH_L2_FLOOR_Y + 0.022, lz);
    l2WeatheringGroup.add(bit);
  }
  furnishings.add(l2WeatheringGroup);

  // 7D. Photo-authentic non-overlapping dining table props (clean stainless ashtrays on L2, spaced warmindo set on L1)
  const tableClutterGroup = new THREE.Group();
  tableClutterGroup.name = 'BetuahTableClutter';
  populateRealisticTableClutter(
    propCtx,
    tableClutterGroup,
    l2Tables,
    BETUAH_L2_FLOOR_Y + 0.768,
    1,
    'L2_PHOTO_CLEAN'
  );
  populateRealisticTableClutter(
    propCtx,
    tableClutterGroup,
    BETUAH_L1_SQUARE_TABLES,
    0.768,
    15,
    'L1_WARMINDO'
  );
  furnishings.add(tableClutterGroup);

  // 7E. Cohesive L1 Weathering: etalase/kulkas floor grime & cracked porch stains
  const l1WeatheringGroup = new THREE.Group();
  l1WeatheringGroup.name = 'BetuahL1WeatheringDetails';

  // Grease/water grime decals along floor behind yellow Etalase & under blue Kulkas
  const etalaseGrime = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(BETUAH_L1_ETALASE_FRONT.width - 0.3, 0.55)),
    grimeDecalMat
  );
  etalaseGrime.rotation.x = -Math.PI / 2;
  etalaseGrime.position.set(BETUAH_L1_ETALASE_FRONT.x, 0.008, BETUAH_L1_ETALASE_FRONT.z - 0.58);
  l1WeatheringGroup.add(etalaseGrime);

  const kulkasPuddle = new THREE.Mesh(puddleGeo, wetPuddleMat);
  kulkasPuddle.rotation.x = -Math.PI / 2;
  kulkasPuddle.scale.set(1.1, 0.75, 1);
  kulkasPuddle.position.set(
    BETUAH_L1_KULKAS.x,
    0.009,
    BETUAH_L1_KULKAS.z + BETUAH_L1_KULKAS.depth / 2 + 0.14
  );
  l1WeatheringGroup.add(kulkasPuddle);

  // Cracked damp moss/dirt patches on exterior entrance sidewalk porch
  for (const [sx, sz, sw, sd] of [
    [37.2, BETUAH_BOUNDS.maxZ + 1.1, 1.8, 0.85],
    [42.8, BETUAH_BOUNDS.maxZ + 1.9, 2.2, 0.95],
  ]) {
    const porchPatch = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(sw, sd)), grimeDecalMat);
    porchPatch.rotation.x = -Math.PI / 2;
    porchPatch.position.set(sx, 0.008, sz);
    l1WeatheringGroup.add(porchPatch);
  }

  furnishings.add(l1WeatheringGroup);

  // Secret soundproof underground nightclub beneath Lantai 2 + stair-gated procedural/custom audio
  const clubHandle = buildBetuahUndergroundClub(group);
  registerInteractable(interactables, clubHandle.djConsoleHitbox, 'BETUAH_DJ_CONSOLE');
  const clubAudio = new BetuahClubAudioEngine();

  // Fixed 5-PointLight zone-aware pool (L1 / L2 / CLUB) so scene stays locked at 5 shader PointLights (60 FPS)
  const activeBulbLights: THREE.PointLight[] = l1LitBulbAnchors.map((b, idx) => {
    const pt = new THREE.PointLight(b.color, b.intensity, b.distance, 1.35);
    pt.name = `BetuahBulbPointLight-${idx}`;
    pt.position.set(b.x, b.y, b.z);
    return pt;
  });
  let activeLightZone: 'L1' | 'L2' | 'CLUB' = 'L1';
  const syncFloorLights = (zone: 'L1' | 'L2' | 'CLUB'): void => {
    if (zone === activeLightZone) return;
    activeLightZone = zone;
    const targets =
      zone === 'CLUB'
        ? clubHandle.clubLightPresets
        : zone === 'L1'
          ? l1LitBulbAnchors
          : l2LitBulbAnchors;
    for (let i = 0; i < activeBulbLights.length; i++) {
      const pt = activeBulbLights[i];
      const b = targets[i];
      if (!b) continue;
      pt.position.set(b.x, b.y, b.z);
      pt.color.setHex(b.color);
      pt.intensity = b.intensity;
      pt.distance = b.distance;
    }
  };

  const isEmbeddedInMainWorld = Boolean(options.embeddedInMainWorld);
  const betuahDaylight = new THREE.HemisphereLight(0xe8f3ff, 0x6b5b4b, isEmbeddedInMainWorld ? 0 : 0.95);
  betuahDaylight.name = 'BetuahDaylightHemisphere';
  const daySkyColor = new THREE.Color(0xe8f3ff);
  const dayGroundColor = new THREE.Color(0x6b5b4b);
  const clubSkyColor = new THREE.Color(0x1e1b4b);
  const clubGroundColor = new THREE.Color(0x2a0a24);
  const tmpClubColorA = new THREE.Color();
  const tmpClubColorB = new THREE.Color();
  const betuahSunLight = new THREE.DirectionalLight(0xfff6e5, isEmbeddedInMainWorld ? 0 : 1.15);
  betuahSunLight.name = 'BetuahDaytimeSunLight';
  betuahSunLight.position.set(20, 32, -38);
  betuahSunLight.target.position.set(40, 2, -12);
  if (isEmbeddedInMainWorld) {
    // Embedded in main world: share the unified outdoor Bandung daylight rig from LabCourtyardBuilder
    // and only mount local Betuah ceiling/club PointLights (prevents double-sun pop-in at z < -105).
    betuahDaylight.visible = false;
    betuahSunLight.visible = false;
    group.add(...activeBulbLights);
  } else {
    group.add(...activeBulbLights, betuahDaylight, betuahSunLight, betuahSunLight.target);
  }

  const persistentLightSet = new Set<THREE.Object3D>([
    ...activeBulbLights,
    betuahDaylight,
    betuahSunLight,
    betuahSunLight.target,
  ]);
  let geometryVisible = true;
  const setGeometryVisible = (visible: boolean) => {
    if (geometryVisible === visible) return;
    geometryVisible = visible;
    for (let i = 0; i < group.children.length; i += 1) {
      const child = group.children[i];
      if (persistentLightSet.has(child)) continue;
      child.visible = visible;
    }
    const targets =
      activeLightZone === 'CLUB'
        ? clubHandle.clubLightPresets
        : activeLightZone === 'L1'
          ? l1LitBulbAnchors
          : l2LitBulbAnchors;
    for (let i = 0; i < activeBulbLights.length; i += 1) {
      activeBulbLights[i].intensity = visible ? (targets[i]?.intensity ?? 1.2) : 0;
    }
  };

  scene.add(group);

  const modelLoadPromises: Promise<void>[] = [];
  if (shouldLoadModels) {
    const loader = new GLTFLoader();
    for (const [key, slots] of pendingSlots.entries()) {
      const url = BETUAH_OPEN_SOURCE_MODELS[key];
      modelLoadPromises.push(
        new Promise<void>((resolve) => {
          try {
            loader.load(
              url,
              (gltf) => {
                if (disposed) {
                  gltf.scene.traverse((obj) => {
                    if (obj instanceof THREE.Mesh) {
                      obj.geometry?.dispose();
                    }
                  });
                  resolve();
                  return;
                }
                loadedRoots.push(gltf.scene);
                for (const slot of slots) {
                  populateSlot(gltf.scene, slot);
                }
                resolve();
              },
              undefined,
              () => {
                // Keep procedural fallback visible on network/asset failure
                resolve();
              }
            );
          } catch {
            // Ignore loader errors in constrained test environments
            resolve();
          }
        })
      );
    }
  }
  const assetsReady = Promise.allSettled([...modelLoadPromises, parkingHandle.assetsReady]).then(
    () => undefined
  );

  // Realistic "OTOT HADID GYM" art-paper wall poster pasted on the wall right after the L1->L2 stairs
  // (dormerSouthWall facing North -Z at top landing x in [39.25, 40.90], z = -4.68)
  const stairPosterGroup = new THREE.Group();
  stairPosterGroup.name = 'BetuahStairOtotHadidPoster';
  const posterW = 0.92;
  const posterH = 1.227; // Exact 768x1024 (3:4) aspect ratio
  const posterX = (BETUAH_STAIR_LANDING_BOUNDS.minX + BETUAH_STAIR_LANDING_BOUNDS.maxX) / 2; // 40.075
  const posterY = BETUAH_L2_FLOOR_Y + 1.66;
  const posterZ = BETUAH_STAIR_BOUNDS.maxZ - 0.005;
  stairPosterGroup.position.set(posterX, posterY, posterZ);
  stairPosterGroup.rotation.y = Math.PI; // Face North (-Z) toward top stair landing & L2

  const stairPosterDisposables: THREE.Texture[] = [];

  // 1. Soft feathered contact shadow on red-yellow-green plaster wall behind poster
  let posterShadowTex: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const sc = document.createElement('canvas');
    sc.width = 128;
    sc.height = 128;
    try {
      const sctx = sc.getContext('2d');
      if (sctx) {
        sctx.clearRect(0, 0, 128, 128);
        sctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        sctx.filter = 'blur(6px)';
        sctx.fillRect(10, 10, 108, 108);
        posterShadowTex = new THREE.CanvasTexture(sc);
        posterShadowTex.needsUpdate = true;
        stairPosterDisposables.push(posterShadowTex);
      }
    } catch {
      posterShadowTex = null;
    }
  }
  const posterShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      map: posterShadowTex ?? undefined,
      transparent: true,
      opacity: posterShadowTex ? 0.65 : 0.22,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const posterShadowMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(posterW + 0.06, posterH + 0.06)),
    posterShadowMat
  );
  posterShadowMesh.position.set(0.006, -0.008, 0.001);
  stairPosterGroup.add(posterShadowMesh);

  // 2. Subtle paper-grain & gentle fold-crease bump map for realistic 150gsm glossy art-paper sheen
  let posterPaperBumpTex: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const bc = document.createElement('canvas');
    bc.width = 256;
    bc.height = 256;
    try {
      const bctx = bc.getContext('2d');
      if (bctx) {
        bctx.fillStyle = '#808080';
        bctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 1800; i++) {
          const px = (i * 73) % 256;
          const py = (i * 41 + (i % 5) * 17) % 256;
          bctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
          bctx.fillRect(px, py, 2, 2);
        }
        // Subtle horizontal fold memory line from rolled poster shipping
        const foldGrad = bctx.createLinearGradient(0, 122, 0, 134);
        foldGrad.addColorStop(0, 'rgba(128,128,128,0)');
        foldGrad.addColorStop(0.5, 'rgba(215,215,215,0.38)');
        foldGrad.addColorStop(1, 'rgba(128,128,128,0)');
        bctx.fillStyle = foldGrad;
        bctx.fillRect(0, 122, 256, 12);
        posterPaperBumpTex = new THREE.CanvasTexture(bc);
        posterPaperBumpTex.needsUpdate = true;
        stairPosterDisposables.push(posterPaperBumpTex);
      }
    } catch {
      posterPaperBumpTex = null;
    }
  }

  // 3. Gently undulating art-paper geometry (slight corner lift + subtle mid-sheet wave)
  const posterGeo = trackGeo(new THREE.PlaneGeometry(posterW, posterH, 10, 14));
  const posAttr = posterGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const nx = vx / (posterW / 2); // -1..1
    const ny = vy / (posterH / 2); // -1..1
    // Gentle vertical wave from wall mounting + subtle bottom-right corner curl (4mm)
    const wave = Math.sin((ny + 0.3) * Math.PI) * 0.0022 * (1 - Math.abs(nx) * 0.45);
    const brCurl =
      nx > 0.45 && ny < -0.55
        ? Math.pow((nx - 0.45) / 0.55, 2) * Math.pow((-0.55 - ny) / 0.45, 2) * 0.007
        : 0;
    const blCurl =
      nx < -0.55 && ny < -0.6
        ? Math.pow((-0.55 - nx) / 0.45, 2) * Math.pow((-0.6 - ny) / 0.4, 2) * 0.004
        : 0;
    posAttr.setZ(i, 0.004 + wave + brCurl + blCurl);
  }
  posterGeo.computeVertexNormals();

  // Crisp printed fallback canvas (replaced immediately by real uploaded photo texture in browser)
  let posterFallbackTex: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const fc = document.createElement('canvas');
    fc.width = 256;
    fc.height = 340;
    try {
      const fctx = fc.getContext('2d');
      if (fctx) {
        fctx.fillStyle = '#0f0f12';
        fctx.fillRect(0, 0, 256, 340);
        fctx.fillStyle = '#facc15';
        fctx.fillRect(0, 316, 256, 24);
        fctx.fillStyle = '#ffffff';
        fctx.textAlign = 'center';
        fctx.font = '900 34px Arial, sans-serif';
        fctx.fillText('OTOT', 100, 56);
        fctx.fillStyle = '#facc15';
        fctx.font = '900 38px Arial, sans-serif';
        fctx.fillText('HADID', 158, 96);
        fctx.font = 'bold 20px Arial, sans-serif';
        fctx.fillStyle = '#f8fafc';
        fctx.fillText('GYM', 194, 46);
        posterFallbackTex = new THREE.CanvasTexture(fc);
        posterFallbackTex.colorSpace = THREE.SRGBColorSpace;
        posterFallbackTex.needsUpdate = true;
        stairPosterDisposables.push(posterFallbackTex);
      }
    } catch {
      posterFallbackTex = null;
    }
  }

  const posterPaperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: posterFallbackTex ?? undefined,
      bumpMap: posterPaperBumpTex ?? undefined,
      bumpScale: 0.003,
      roughness: 0.42,
      metalness: 0.03,
      side: THREE.FrontSide,
    })
  );
  const posterMesh = new THREE.Mesh(posterGeo, posterPaperMat);
  posterMesh.name = 'BetuahStairOtotHadidPosterSheet';
  stairPosterGroup.add(posterMesh);

  // 4. Translucent hand-applied cream masking-tape strips (lakban kertas) across corners & top center
  const tapeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe9dec4,
      roughness: 0.78,
      metalness: 0.02,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    })
  );
  const tapeConfigs: Array<[number, number, number, number, number]> = [
    [-posterW / 2 + 0.02, posterH / 2 - 0.02, 0.13, 0.028, 0.74],
    [posterW / 2 - 0.02, posterH / 2 - 0.02, 0.13, 0.028, -0.78],
    [-posterW / 2 + 0.022, -posterH / 2 + 0.022, 0.125, 0.028, -0.72],
    [posterW / 2 - 0.025, -posterH / 2 + 0.025, 0.12, 0.028, 0.82],
    [0, posterH / 2 - 0.002, 0.09, 0.026, 0.03],
  ];
  for (const [tx, ty, tw, th, rz] of tapeConfigs) {
    const tape = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(tw, th)), tapeMat);
    tape.position.set(tx, ty, 0.009);
    tape.rotation.z = rz;
    stairPosterGroup.add(tape);
  }
  furnishings.add(stairPosterGroup);

  if (shouldLoadModels) {
    const posterTexLoader = new THREE.TextureLoader();
    posterTexLoader.load(
      BETUAH_STAIR_POSTER_URL,
      (loadedTex) => {
        if (disposed) {
          loadedTex.dispose();
          return;
        }
        loadedTex.colorSpace = THREE.SRGBColorSpace;
        loadedTex.anisotropy = 4;
        loadedTex.needsUpdate = true;
        stairPosterDisposables.push(loadedTex);
        posterPaperMat.map = loadedTex;
        posterPaperMat.needsUpdate = true;
      },
      undefined,
      () => {
        // Keep fallback texture on network error
      }
    );
  }

  // Batch static opaque Betuah meshes (architecture, L1/L2 props, Jl. Dipati Ukur streetscape, kampung exterior)
  // BEFORE computing nonClubBetuahObjects so every generated batch is automatically occlusion-culled inside the club.
  const modelSlotGroups: THREE.Object3D[] = [];
  for (const slots of pendingSlots.values()) {
    for (let i = 0; i < slots.length; i += 1) {
      modelSlotGroups.push(slots[i].slotGroup);
    }
  }
  const dynamicBetuahSubtrees: THREE.Object3D[] = [
    clubHandle.group,
    wcDoorPivot,
    clubDoorPivot,
    parkingHandle.group,
    kitchenCooks.group,
    ...(entranceShimmerMesh ? [entranceShimmerMesh] : []),
    tvScreenMesh,
    betuahDaylight,
    betuahSunLight,
    betuahSunLight.target,
    ...activeBulbLights,
    ...betuahFans.map((f) => f.rotor),
    ...dipatiUkurHandle.vehicleGroups,
    ...modelSlotGroups,
  ];
  // Batch static opaque Betuah meshes in WebGL runtime (keeps jsdom structural node-count tests intact
  // while collapsing ~2,500+ static Betuah geometries into ~30-50 GPU-batched draw calls in browsers).
  const betuahStaticBatches: StaticBatchResult[] = [];
  let betuahColorBatchAccumSec = 0.5;
  if (!isJsdomEnv) {
    // Six draw groups per box become shared top and edge batches across both floors.
    splitMultiMaterialMeshes(diningTops);
    betuahStaticBatches.push(
      batchStaticMeshes(clubHandle.stairwellGroup, {
        batchNamePrefix: 'BetuahClubStairBatch',
        includeNamedMeshes: true,
      }),
      batchStaticMeshes(furnishings, {
        excludeSubtrees: dynamicBetuahSubtrees,
        excludeObjects: interactables,
        batchNamePrefix: 'BetuahFurnishingsBatch',
        mergeByColor: true,
        includeTransparent: true,
        transparentGlassRenderOrder: 2,
      }),
      batchStaticMeshes(group, {
        excludeSubtrees: [...dynamicBetuahSubtrees, furnishings],
        excludeObjects: interactables,
        batchNamePrefix: 'BetuahStaticBatch',
        mergeByColor: true,
        includeTransparent: true,
        transparentGlassRenderOrder: 2,
      })
    );
  }
  freezeStaticTransforms(group, dynamicBetuahSubtrees);

  // Occlusion culling partition: everything in Betuah outside the underground club
  // is hidden while inside the club (inClub === true), and the heavy club hall
  // is hidden while outside in Betuah (inClub === false && clubProximity < 0.30).
  const keepAlwaysVisible = new Set<THREE.Object3D>([
    clubHandle.group,
    betuahDaylight,
    betuahSunLight,
    ...activeBulbLights,
  ]);
  const nonClubBetuahObjects = group.children.filter((child) => !keepAlwaysVisible.has(child));
  let lastRenderBetuahExterior: boolean | null = null;
  let lastRenderClubHall: boolean | null = null;
  // Default on initial spawn (L1 outside club): club hall culled until approaching stairs
  clubHandle.hallGroup.visible = false;

  let currentDoorAngle = 0;
  let currentClubDoorAngle = 0;
  let portalElapsedSec = 0;

  return {
    group,
    interactables,
    assetsReady,
    setGeometryVisible,
    isGeometryVisible: () => geometryVisible,
    update: (state, dtSec) => {
      const {
        wcDoorOpen,
        clubDoorOpen = false,
        clubProximity = 0,
        inClub = false,
        syncedNowMs = Date.now(),
        clubTrackSrc = null,
        clubTrackTitle,
        clubMusicPlaying = true,
        clubTrackStartedAt = 0,
        tvPoweredOn = false,
        tvChannelIndex = 0,
        tvMuted = false,
        audioVolume = 0.6,
        audioMuted = false,
        inBetuah = true,
        floor = 1,
      } = state;

      if (betuahStaticBatches.length > 0) {
        betuahColorBatchAccumSec += dtSec;
        if (betuahColorBatchAccumSec >= 0.5) {
          betuahColorBatchAccumSec = 0;
          for (let i = 0; i < betuahStaticBatches.length; i += 1) {
            betuahStaticBatches[i].refreshChangedMaterials();
          }
        }
      }

      // Update stair-gated club music first so leaving Betuah immediately cuts sound to zero
      clubAudio.update({
        inBetuah,
        proximity: inBetuah ? clubProximity : 0,
        muted: Boolean(audioMuted),
        volume: audioVolume,
        syncedNowMs,
        trackSrc: clubTrackSrc,
        musicPlaying: clubMusicPlaying,
        trackStartedAt: clubTrackStartedAt,
      });

      const targetZone: 'L1' | 'L2' | 'CLUB' = inClub ? 'CLUB' : floor === 2 ? 'L2' : 'L1';

      // Mutual occlusion culling between Betuah (L1/L2/exterior/Jl. Dipati Ukur/parking) and Night Club Hall
      const renderBetuahExterior = !inClub;
      const renderClubHall = inClub || clubProximity >= 0.3;

      if (renderBetuahExterior !== lastRenderBetuahExterior) {
        lastRenderBetuahExterior = renderBetuahExterior;
        for (let i = 0; i < nonClubBetuahObjects.length; i++) {
          nonClubBetuahObjects[i].visible = renderBetuahExterior;
        }
        if (!isEmbeddedInMainWorld) {
          betuahSunLight.visible = renderBetuahExterior;
        }
      }
      furnishings.visible = geometryVisible && renderBetuahExterior &&
        (inBetuah || (state.distanceToVenue ?? 0) < (furnishings.visible ? 52 : 44));
      if (renderClubHall !== lastRenderClubHall) {
        lastRenderClubHall = renderClubHall;
        clubHandle.hallGroup.visible = renderClubHall;
      }

      if (inBetuah) {
        syncFloorLights(targetZone);
        if (!isEmbeddedInMainWorld) {
          const darkness = inClub ? 1 : 0;
          betuahDaylight.intensity = 0.95 * (1 - darkness) + 0.14 * darkness;
          betuahDaylight.color.copy(daySkyColor).lerp(clubSkyColor, darkness);
          betuahDaylight.groundColor.copy(dayGroundColor).lerp(clubGroundColor, darkness);
          betuahSunLight.intensity = 1.15 * (1 - darkness) + 0.01 * darkness;
        }
      }

      const tvExternalOverlayActive = Boolean(state.tvExternalOverlayActive);
      const tvVisibleInBetuah = inBetuah && renderBetuahExterior && !tvExternalOverlayActive;
      const chCount = BETUAH_TV_CHANNELS.length;
      const normalizedCh = ((tvChannelIndex % chCount) + chCount) % chCount;
      const channelChanged = normalizedCh !== activeTvChannelIdx;
      const powerChanged = tvPoweredOn !== activeTvPowered;
      const venueChanged = tvVisibleInBetuah !== activeTvInBetuah;

      activeTvPowered = tvPoweredOn;
      activeTvChannelIdx = normalizedCh;
      activeTvInBetuah = tvVisibleInBetuah;

      tvLedMat.color.setHex(tvPoweredOn ? 0x22c55e : 0xdc2626);
      tvScreenMesh.visible = !(tvPoweredOn && tvExternalOverlayActive && inBetuah && renderBetuahExterior);

      if (!tvPoweredOn) {
        tvFetchController?.abort();
        if (tvVideoEl && !tvVideoEl.paused) {
          tvVideoEl.pause();
        }
        if (powerChanged) {
          tvVideoReady = false;
          tvScreenMat.map = null;
          tvScreenMat.color.setHex(0x0c0e12);
          tvScreenMat.needsUpdate = true;
        }
      } else if (!tvVisibleInBetuah) {
        tvFetchController?.abort();
        if (tvVideoEl) {
          tvVideoEl.muted = true;
          if (!tvVideoEl.paused) {
            tvVideoEl.pause();
          }
        }
      } else {
        if (tvVideoEl) {
          const tvVolScale =
            typeof state.tvVolume === 'number'
              ? Math.max(0, Math.min(1, state.tvVolume / 100))
              : 1;
          tvVideoEl.muted = Boolean(tvMuted || audioMuted || tvVolScale <= 0);
          tvVideoEl.volume = Math.max(0, Math.min(1, audioVolume * tvVolScale));
        }
        if (powerChanged || channelChanged || venueChanged) {
          tvVideoReady = false;
          renderTvFallbackScreen(normalizedCh, 'ISI FILE VIDEO:');
          tvScreenMat.map = tvFallbackTex;
          tvScreenMat.color.setHex(tvFallbackTex ? 0xffffff : 0x1e3a8a);
          tvScreenMat.needsUpdate = true;
          void loadTvChannelMedia(normalizedCh);
        }
      }

      if (!inBetuah) return;

      if (renderClubHall) {
        const beatPulse = clubAudio.getBeatPulse(syncedNowMs);
        clubHandle.update(dtSec, syncedNowMs, beatPulse, true, clubTrackTitle);
        if (activeLightZone === 'CLUB') {
          const syncedSec = (((syncedNowMs % 86_400_000) + 86_400_000) % 86_400_000) * 0.001;
          const colorMix = 0.5 + 0.5 * Math.sin(syncedSec * 0.39);
          for (let i = 0; i < activeBulbLights.length; i++) {
            const preset = clubHandle.clubLightPresets[i];
            if (!preset) continue;
            activeBulbLights[i].intensity = preset.intensity * (1 + beatPulse * preset.pulseScale);
            if (preset.altColor !== undefined) {
              tmpClubColorA.setHex(preset.color);
              tmpClubColorB.setHex(preset.altColor);
              activeBulbLights[i].color.copy(tmpClubColorA).lerp(tmpClubColorB, colorMix);
            }
          }
        }
      }

      // Skip Betuah doors, fans & kitchen cook CPU animations while culled inside the underground club
      if (!renderBetuahExterior) return;

      const alpha = Math.min(1, dtSec * 10);
      const targetAngle = wcDoorOpen ? Math.PI * 0.48 : 0;
      if (Math.abs(targetAngle - currentDoorAngle) > 0.0004) {
        currentDoorAngle += (targetAngle - currentDoorAngle) * alpha;
        wcDoorPivot.rotation.y = currentDoorAngle;
      } else if (currentDoorAngle !== targetAngle) {
        currentDoorAngle = targetAngle;
        wcDoorPivot.rotation.y = targetAngle;
      }

      const targetClubAngle = clubDoorOpen ? -Math.PI * 0.48 : 0;
      if (Math.abs(targetClubAngle - currentClubDoorAngle) > 0.0004) {
        currentClubDoorAngle += (targetClubAngle - currentClubDoorAngle) * alpha;
        clubDoorPivot.rotation.y = currentClubDoorAngle;
      } else if (currentClubDoorAngle !== targetClubAngle) {
        currentClubDoorAngle = targetClubAngle;
        clubDoorPivot.rotation.y = targetClubAngle;
      }

      for (let i = 0; i < betuahFans.length; i++) {
        const fan = betuahFans[i];
        const isOn = state.fansOn?.[fan.id] ?? true;
        const targetSpeed = isOn ? fan.maxSpeed : 0;
        const ramp = Math.min(1, dtSec * (isOn ? 5.5 : 3.0));
        fan.currentSpeed += (targetSpeed - fan.currentSpeed) * ramp;
        if (!isOn && fan.currentSpeed < 0.02) {
          fan.currentSpeed = 0;
        }
        if (fan.currentSpeed > 0) {
          if (fan.axis === 'y') {
            fan.rotor.rotation.y += fan.direction * dtSec * fan.currentSpeed;
          } else {
            fan.rotor.rotation.z += fan.direction * dtSec * fan.currentSpeed;
          }
        }
        const ledHex = isOn ? 0x22c55e : 0x334155;
        for (let l = 0; l < fan.ledMats.length; l++) {
          fan.ledMats[l].color.setHex(ledHex);
        }
      }
      portalElapsedSec += dtSec;
      entranceShimmerUniforms.uTime.value = portalElapsedSec;
      dipatiUkurHandle.update(portalElapsedSec);
      if (furnishings.visible) kitchenCooks.update(dtSec);
    },
    dispose: () => {
      disposed = true;
      tvFetchController?.abort();
      revokeTvBlobUrl();
      clubAudio.dispose();
      clubHandle.dispose();
      kitchenCooks.dispose();
      if (tvVideoEl) {
        tvVideoEl.removeEventListener('loadeddata', onTvVideoLoaded);
        tvVideoEl.removeEventListener('playing', onTvVideoLoaded);
        tvVideoEl.removeEventListener('error', onTvVideoError);
        tvVideoEl.pause();
        tvVideoEl.removeAttribute('src');
        tvVideoEl.load();
      }
      tvVideoTex?.dispose();
      tvFallbackTex?.dispose();
      bulbHaloTex?.dispose();
      for (const pTex of stairPosterDisposables) pTex.dispose();
      scene.remove(group);
      betuahStaticBatches.forEach((b) => b.dispose());
      for (const root of loadedRoots) {
        root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (!m) continue;
            if ('map' in m && m.map instanceof THREE.Texture) {
              m.map.dispose();
            }
            m.dispose();
          }
        });
      }
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of createdTextures) tex.dispose();
      exteriorHandle.dispose();
      dipatiUkurHandle.dispose();
      parkingHandle.dispose();
      menuPostersHandle.dispose();
      interiorPhotoDetailsHandle.dispose();
      propTex.dispose();
      weatheredTex.dispose();
    },
  };
}
