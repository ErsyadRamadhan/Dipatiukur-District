import * as THREE from 'three';
import { polishedFloor } from './floorMaterial';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GraphicsQuality, InteractablePart } from '../store/useLabStore';
import {
  buildCampusCar,
  createCampusVehicleResources,
  type CampusCarSpec,
} from './CampusVehicleBuilder';
import {
  attachFoliageWindSway,
  createBotanicalLeafClusterTexture,
  createCrossedBotanicalCardGeometry,
  createDriftingLeavesSystem,
  createLinearBumpTexture,
  createPalmFrondTexture,
  createReflectiveWindowTexture,
} from './CourtyardVisualAssets';
import {
  createAtmosphericSkyDome,
  createContactShadowTexture,
} from './GraphicsEnvironment';
import {
  COURTYARD_EAST_BUILDING_OFFSET,
  COURTYARD_EAST_RAMP_MAX_X,
  COURTYARD_EAST_RAMP_MIN_X,
  COURTYARD_EAST_RAMP_MIN_Z,
  COURTYARD_EAST_WING_Z_OFFSET,
  COURTYARD_PARKING_EXTRA_DEPTH,
  COURTYARD_PARKING_LEDGE_SHIFT_Z,
  COURTYARD_PARKING_LEDGE_Z,
  COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
  COURTYARD_SOUTH_OFFSET,
  COURTYARD_SOUTH_RAMP_MAX_Z,
  COURTYARD_UPPER_Y,
  COURTYARD_WC_STALLS,
  GLASS_DOOR_BOUNDS,
  KAMPUS_DAGO_FRONT_SHIFT_Z,
  LAB_FLOOR_Y,
  LAB_VERANDA_BOUNDS,
  LAB_VERANDA_STAIR_BOUNDS,
  POS_SATPAM_PORTAL_POSE,
  ROOM_DEPTH,
  ROOM_HEIGHT,
  getCourtyardGroundY,
} from './labLayout';
import { createRealisticPortal } from './RealisticPortalMesh';
import {
  createOpenSourceCarManager,
  type OpenSourceCarVariant,
} from './OpenSourceCarLoader';
import {
  createOpenSourceMotorcycleManager,
  createReversibleParkedBikeBatch,
  type OpenSourceBikeVariant,
  type ReversibleParkedBikeBatch,
} from './OpenSourceMotorcycleLoader';
import {
  batchStaticMeshes,
  freezeStaticTransforms,
} from './scenePerfUtils';
import { buildCourtyardLivingWorld } from './CourtyardLivingWorld';
import type {
  InteractiveNpcSnapshot,
  NpcBumpSource,
  NpcCollisionResult,
  NpcHitEffect,
  NpcInteractContext,
  NpcInteractOutcome,
} from './NpcInteractionSystem';
import type { PlayerEmoteId } from '../multiplayer/types';
import { buildCourtyardExpansions } from './CourtyardExpansions';
import { buildDagoToUnikomStreetCorridor } from './DagoToUnikomStreetBuilder';
import { createDagoSurfaceDetail } from './DagoSurfaceDetail';
import { buildBandungCityMap } from './BandungCityMapBuilder';
import {
  ViewCuller,
  aabbFromObject,
  makeBuildingOccluder,
  type ViewCullTarget,
} from './viewCulling';
import { BANDUNG_DUMMY_BUILDINGS } from './BandungRoadNetwork';
import { getBandungElevationDeltaY } from './bandungElevationProfile';
import {
  evaluateTrafficDensityWave,
  isTrafficAgentInactive,
  knockDownTrafficMotorcyclist,
  resetTrafficMotorcyclistToRiding,
  resolveCarObbAgainstTraffic,
  resolvePlayerAgainstTraffic,
  stepStreetTraffic,
  type TrafficCollisionResult,
  type TrafficFrameResult,
  type TrafficPlayerInput,
  type TrafficVehicleObstacle,
} from './StreetTrafficSystem';
import { buildCityTrafficSignals } from './cityTrafficSignals';
import { stepCityTraffic } from './cityTrafficRoutes';
import { multiplayerService } from '../multiplayer/multiplayerService';
import { useMultiplayerStore } from '../multiplayer/useMultiplayerStore';
import { trafficBody } from './vehicleContact';
import { restoreFuelQueue } from './pertaminaFuelQueue';
import type { CarObb2D } from './DrivableCarController';

export interface LabCourtyardOptions {
  setOutdoorSky?: (sky: THREE.Texture) => void;
  loadExternalModels?: boolean;
  onNpcSpeak?: (event: NpcInteractOutcome) => void;
}

export interface LabCourtyardHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  assetsReady: Promise<void>;
  /** See DagoToUnikomStreetHandle.setForceAllVisibleForWarmup: `focus` is the player's position after warmup / respawn. */
  setForceAllVisibleForWarmup: (forceAll: boolean, focus?: { x: number; z: number }) => void;
  update: (
    dtSec: number,
    nowMs: number,
    outdoorBlend: number,
    glassDoorOpen: boolean,
    courtyardWcDoorsOpen?: readonly boolean[],
    hitsRadioStation?: number,
    playerTrafficInput?: TrafficPlayerInput,
    renderDistance?: number,
    vehicleObstacles?: readonly TrafficVehicleObstacle[],
    camera?: THREE.Camera
  ) => TrafficFrameResult | undefined;
  resolveTrafficCollision: (
    x: number,
    z: number,
    playerRadius: number,
    playerGroundY: number,
    holdPlayer?: boolean
  ) => TrafficCollisionResult;
  resolveCarTrafficCollision?: (
    car: CarObb2D,
    carGroundY: number
  ) => TrafficCollisionResult;
  knockDownTrafficMotorNearPoint?: (
    worldX: number,
    worldZ: number,
    dirX: number,
    dirZ: number,
    impactSpeed: number,
    maxRange?: number
  ) => { agentId: string; x: number; y: number; z: number } | null;
  getInteractiveNpcs: () => InteractiveNpcSnapshot[];
  interactWithNpc: (npcId: string, ctx: NpcInteractContext) => NpcInteractOutcome | null;
  punchNpc: (
    npcId: string,
    damage: number,
    dirX: number,
    dirZ: number,
    heavy: boolean
  ) => NpcHitEffect | null;
  notifyNpcEmote: (
    playerPos: { x: number; y: number; z: number },
    emote: PlayerEmoteId,
    nowMs: number
  ) => NpcInteractOutcome | null;
  notifyNpcHorn: (
    playerPos: { x: number; y: number; z: number },
    nowMs: number
  ) => NpcInteractOutcome | null;
  checkMotorcycleNpcHit: (
    bikeX: number,
    bikeY: number,
    bikeZ: number,
    bikeYaw: number,
    bikeSpeed: number,
    nowMs: number,
    vehicleHalfWidth?: number,
    vehicleHalfLength?: number,
    isCar?: boolean
  ) => NpcHitEffect | null;
  resolveNpcCollision: (
    x: number,
    z: number,
    actorRadius: number,
    actorGroundY: number,
    actorSpeed?: number,
    nowMs?: number,
    actorSource?: NpcBumpSource
  ) => NpcCollisionResult & { bumpReaction?: NpcInteractOutcome };
  applyQuality: (quality: GraphicsQuality) => void;
  dispose: () => void;
}

type CourtyardBikeArchetype = 'MATIC' | 'SCOOPY_RETRO' | 'MAXI' | 'CLASSIC_SPORT';

interface CourtyardBikeSpec {
  x: number;
  y: number;
  z: number;
  rotY: number;
  steerAngle: number;
  archetype: CourtyardBikeArchetype;
  bodyHex: number;
  accentHex?: number;
  helmet?: {
    placement: 'SEAT' | 'HANDLEBAR';
    colorHex: number;
  };
  optional?: boolean;
}

const TREE_MODEL_URLS = {
  common1: '/models/betuah/CommonTree_1.glb',
  common3: '/models/betuah/CommonTree_3.glb',
  common5: '/models/betuah/CommonTree_5.glb',
  palm1: '/models/betuah/PalmTree_1.glb',
} as const;

type TreeModelKey = keyof typeof TREE_MODEL_URLS;

interface GlbTreeSlot {
  key: TreeModelKey;
  x: number;
  y: number;
  z: number;
  scale: number;
  scaleY?: number;
  rotY: number;
  tintHex: number;
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function safeMakeCanvas(
  width: number,
  height: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return null;
  return { canvas, ctx };
}

function toCanvasTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  clamp = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!clamp) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function drawBlotches(
  ctx: CanvasRenderingContext2D,
  rng: () => number,
  w: number,
  h: number,
  count: number,
  rgb: string,
  minR: number,
  maxR: number,
  minA: number,
  maxA: number
): void {
  for (let i = 0; i < count; i += 1) {
    const cx = rng() * w;
    const cy = rng() * h;
    const r = minR + rng() * (maxR - minR);
    const a = minA + rng() * (maxA - minA);
    const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    grad.addColorStop(0, `rgba(${rgb}, ${a.toFixed(3)})`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function buildLabCourtyard(
  scene: THREE.Scene,
  options: LabCourtyardOptions = {}
): LabCourtyardHandle {
  const loadExternalModels = options.loadExternalModels !== false;
  const group = new THREE.Group();
  group.name = 'UnikomCampusCourtyard';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const interactables: THREE.Object3D[] = [];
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

  const registerInteractable = (obj: THREE.Object3D, part: InteractablePart) => {
    obj.userData = { ...obj.userData, part, active: true };
    interactables.push(obj);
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
    castShadow = false,
    receiveShadow = false
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  };

  const lowQualityOptionalGroup = new THREE.Group();
  lowQualityOptionalGroup.name = 'CourtyardOptionalDetail';
  group.add(lowQualityOptionalGroup);

  const S = COURTYARD_SOUTH_OFFSET;
  const P = COURTYARD_PARKING_EXTRA_DEPTH;
  const L = COURTYARD_PARKING_LEDGE_SHIFT_Z;
  const R = COURTYARD_RAMP_AND_CLASS_SHIFT_Z;
  const E = COURTYARD_EAST_BUILDING_OFFSET;
  const EWZ = COURTYARD_EAST_WING_Z_OFFSET;
  const KZ = KAMPUS_DAGO_FRONT_SHIFT_Z;
  const southZoneGroup = new THREE.Group();
  southZoneGroup.name = 'CourtyardSouthZone';
  southZoneGroup.position.z = S;
  group.add(southZoneGroup);

  // =========================================================================
  // 1. PROCEDURAL WEATHERED TEXTURES (BANDUNG UNIKOM CAMPUS REALISM)
  // =========================================================================

  // 1A. Hexagonal conblock paving with green moss in seams (Photo 3)
  const hexConblockTex = (() => {
    const c = safeMakeCanvas(512, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    const rng = createSeededRng(3011);
    ctx.fillStyle = '#3b4236';
    ctx.fillRect(0, 0, 512, 512);

    const r = 34;
    const dx = r * 1.52;
    const dy = r * Math.sqrt(3) * 0.515;
    for (let row = -2; row < 20; row += 1) {
      for (let col = -2; col < 14; col += 1) {
        const cx = col * dx;
        const cy = row * dy * 2 + (col % 2 === 0 ? 0 : dy);
        const shade = 132 + Math.floor((rng() - 0.5) * 34);
        const warm = Math.floor((rng() - 0.5) * 14);
        ctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const ang = (Math.PI / 3) * i;
          const px = cx + Math.cos(ang) * (r - 2.6);
          const py = cy + Math.sin(ang) * (r - 2.6);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.5)}, ${shade - 8})`;
        ctx.fill();
        ctx.strokeStyle = rng() > 0.35 ? 'rgba(62, 92, 34, 0.72)' : 'rgba(54, 52, 46, 0.75)';
        ctx.lineWidth = 3.2;
        ctx.stroke();
      }
    }
    drawBlotches(ctx, rng, 512, 512, 22, '66, 98, 32', 18, 64, 0.08, 0.24);
    drawBlotches(ctx, rng, 512, 512, 18, '58, 52, 42', 20, 72, 0.06, 0.16);
    // Tiny fallen leaves
    for (let i = 0; i < 42; i += 1) {
      ctx.fillStyle = rng() > 0.5 ? '#8f8743' : '#b2a648';
      ctx.beginPath();
      ctx.ellipse(rng() * 512, rng() * 512, 4.5, 2.2, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    return trackTex(toCanvasTexture(canvas, 4.5, 6.5));
  })();

  // 1B. Weathered rectangular courtyard pavers with moss & rain patina (Photo 1 & 2)
  const courtyardPaverTex = (() => {
    const c = safeMakeCanvas(512, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    const rng = createSeededRng(4022);
    ctx.fillStyle = '#53514a';
    ctx.fillRect(0, 0, 512, 512);

    const bw = 64;
    const bh = 32;
    for (let y = 0; y < 512; y += bh) {
      const offset = ((y / bh) % 2) * (bw / 2);
      for (let x = -bw; x < 512 + bw; x += bw) {
        const base = 128 + Math.floor((rng() - 0.5) * 32);
        const rC = base + Math.floor((rng() - 0.3) * 14);
        const gC = base + Math.floor((rng() - 0.45) * 10);
        const bC = base - 10 + Math.floor((rng() - 0.5) * 8);
        ctx.fillStyle = `rgb(${rC}, ${gC}, ${bC})`;
        ctx.fillRect(x + offset + 2, y + 2, bw - 4, bh - 4);
      }
    }
    drawBlotches(ctx, rng, 512, 512, 34, '76, 102, 42', 22, 84, 0.08, 0.25);
    drawBlotches(ctx, rng, 512, 512, 24, '48, 44, 38', 18, 70, 0.06, 0.18);
    return trackTex(toCanvasTexture(canvas, 11, 8.5));
  })();

  // 1C. Foreground weathered concrete slab with mossy central erosion patch (Photo 1 foreground)
  const mossyConcretePadTex = (() => {
    const c = safeMakeCanvas(512, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    const rng = createSeededRng(5091);
    ctx.fillStyle = '#c4beb2';
    ctx.fillRect(0, 0, 512, 512);
    drawBlotches(ctx, rng, 512, 512, 50, '142, 134, 120', 22, 95, 0.08, 0.2);
    // Concrete expansion grid lines
    ctx.strokeStyle = 'rgba(72, 68, 60, 0.48)';
    ctx.lineWidth = 3;
    for (let x = 128; x < 512; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 170; y < 512; y += 170) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    // Signature central mossy earth patch (Photo 1 bottom-center)
    drawBlotches(ctx, rng, 512, 512, 16, '92, 106, 52', 45, 110, 0.15, 0.34);
    const centerMoss = ctx.createRadialGradient(262, 285, 16, 262, 285, 155);
    centerMoss.addColorStop(0, 'rgba(84, 102, 46, 0.72)');
    centerMoss.addColorStop(0.55, 'rgba(104, 112, 62, 0.42)');
    centerMoss.addColorStop(1, 'rgba(116, 114, 96, 0)');
    ctx.fillStyle = centerMoss;
    ctx.fillRect(0, 0, 512, 512);
    return trackTex(toCanvasTexture(canvas, 1, 1, true));
  })();

  // 1D. Weathered white-cream tropical campus stucco (Pos Satpam, Lab exterior, old building)
  const weatheredStuccoTex = (() => {
    const c = safeMakeCanvas(512, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    const rng = createSeededRng(6123);
    ctx.fillStyle = '#e8e6df';
    ctx.fillRect(0, 0, 512, 512);
    drawBlotches(ctx, rng, 512, 512, 45, '166, 162, 152', 20, 90, 0.05, 0.14);
    // Subtle vertical rainwater streaks from roofline
    for (let i = 0; i < 36; i += 1) {
      const sx = rng() * 512;
      const sh = 60 + rng() * 240;
      const grad = ctx.createLinearGradient(sx, 0, sx, sh);
      grad.addColorStop(0, 'rgba(90, 92, 86, 0.16)');
      grad.addColorStop(1, 'rgba(90, 92, 86, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(sx, 0, 3 + rng() * 8, sh);
    }
    // Damp plinth shading at wall base
    const baseGrad = ctx.createLinearGradient(0, 420, 0, 512);
    baseGrad.addColorStop(0, 'rgba(72, 76, 68, 0)');
    baseGrad.addColorStop(1, 'rgba(62, 66, 58, 0.34)');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 420, 512, 92);
    return trackTex(toCanvasTexture(canvas, 2, 1));
  })();

  // 1E. Terracotta clay roof tiles (genteng oranye-cokelat, Photo 1 back-left)
  const terracottaRoofTex = (() => {
    const c = safeMakeCanvas(512, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    const rng = createSeededRng(7234);
    ctx.fillStyle = '#9a4c2d';
    ctx.fillRect(0, 0, 512, 512);
    const tileW = 24;
    const tileH = 34;
    for (let y = 0; y < 512; y += tileH) {
      for (let x = 0; x < 512; x += tileW) {
        const v = Math.floor((rng() - 0.5) * 28);
        const grad = ctx.createLinearGradient(x, y, x + tileW, y);
        grad.addColorStop(0, `rgb(${128 + v}, ${58 + Math.floor(v * 0.5)}, ${34 + Math.floor(v * 0.3)})`);
        grad.addColorStop(0.55, `rgb(${176 + v}, ${88 + Math.floor(v * 0.5)}, ${50 + Math.floor(v * 0.3)})`);
        grad.addColorStop(1, `rgb(${108 + v}, ${46 + Math.floor(v * 0.4)}, ${28 + Math.floor(v * 0.3)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, tileW, tileH - 2);
        ctx.fillStyle = 'rgba(32, 18, 12, 0.42)';
        ctx.fillRect(x, y + tileH - 3, tileW, 3);
      }
    }
    drawBlotches(ctx, rng, 512, 512, 26, '44, 38, 28', 22, 74, 0.08, 0.22);
    return trackTex(toCanvasTexture(canvas, 4, 2.5));
  })();

  // 1F. Gray square outdoor tiles for Pos Satpam perimeter walkway (Photo 1 left)
  const satpamTileTex = (() => {
    const c = safeMakeCanvas(256, 256);
    if (!c) return null;
    const { canvas, ctx } = c;
    const rng = createSeededRng(8102);
    ctx.fillStyle = '#8b8a84';
    ctx.fillRect(0, 0, 256, 256);
    const step = 64;
    for (let y = 0; y < 256; y += step) {
      for (let x = 0; x < 256; x += step) {
        const s = 152 + Math.floor((rng() - 0.5) * 18);
        ctx.fillStyle = `rgb(${s}, ${s - 2}, ${s - 5})`;
        ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      }
    }
    drawBlotches(ctx, rng, 256, 256, 12, '72, 74, 62', 16, 48, 0.06, 0.15);
    return trackTex(toCanvasTexture(canvas, 2.2, 6));
  })();

  // 1G. Ringed Palm Bark Texture (Photo 1 right edge & Photo 2 foreground)
  const palmBarkTex = (() => {
    const c = safeMakeCanvas(256, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    const rng = createSeededRng(9120);
    ctx.fillStyle = '#978e7f';
    ctx.fillRect(0, 0, 256, 512);
    for (let y = 0; y < 512; y += 20) {
      const shade = 132 + Math.floor((rng() - 0.5) * 26);
      ctx.fillStyle = `rgb(${shade + 8}, ${shade + 2}, ${shade - 10})`;
      ctx.fillRect(0, y, 256, 18);
      ctx.fillStyle = 'rgba(58, 52, 42, 0.55)';
      ctx.fillRect(0, y + 17, 256, 3);
    }
    drawBlotches(ctx, rng, 256, 512, 22, '94, 114, 72', 8, 28, 0.08, 0.22);
    return trackTex(toCanvasTexture(canvas, 1, 3.2));
  })();

  // 1H. Furrowed Banyan / Tropical Tree Bark Texture (Photo 2-3 massive multi-trunk tree)
  const banyanBarkTex = (() => {
    const c = safeMakeCanvas(256, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    const rng = createSeededRng(9412);
    ctx.fillStyle = '#625648';
    ctx.fillRect(0, 0, 256, 512);
    for (let x = 0; x < 256; x += 10) {
      const s = 84 + Math.floor((rng() - 0.5) * 32);
      ctx.fillStyle = `rgb(${s + 10}, ${s + 2}, ${s - 8})`;
      ctx.fillRect(x, 0, 8, 512);
    }
    drawBlotches(ctx, rng, 256, 512, 32, '58, 80, 42', 14, 42, 0.08, 0.24);
    drawBlotches(ctx, rng, 256, 512, 24, '40, 34, 28', 12, 38, 0.1, 0.24);
    return trackTex(toCanvasTexture(canvas, 1.5, 2.5));
  })();

  // 1I. Botanical foliage, palm frond, architectural glass, contact shadow & linear bump maps
  const botanicalLeafTex = trackTex(createBotanicalLeafClusterTexture());
  const palmFrondTex = trackTex(createPalmFrondTexture());
  const reflectiveWindowTex = trackTex(createReflectiveWindowTexture());
  const contactShadowTex = trackTex(createContactShadowTexture(256));

  const hexConblockBumpTex = trackTex(createLinearBumpTexture(hexConblockTex, 4.5, 6.5));
  const courtyardPaverBumpTex = trackTex(createLinearBumpTexture(courtyardPaverTex, 11, 8.5));
  const mossyPadBumpTex = trackTex(createLinearBumpTexture(mossyConcretePadTex, 1, 1, true));
  const weatheredStuccoBumpTex = trackTex(createLinearBumpTexture(weatheredStuccoTex, 2, 1));
  const terracottaBumpTex = trackTex(createLinearBumpTexture(terracottaRoofTex, 4, 2.5));
  const palmBarkBumpTex = trackTex(createLinearBumpTexture(palmBarkTex, 1, 3.2));
  const banyanBarkBumpTex = trackTex(createLinearBumpTexture(banyanBarkTex, 1.5, 2.5));

  const makeSignTex = (
    bgHex: string,
    borderHex: string,
    title: string,
    subtitle: string,
    accentHex = '#bae6fd'
  ): THREE.CanvasTexture | null => {
    const c = safeMakeCanvas(512, 128);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 31px "Segoe UI", Arial, sans-serif';
    ctx.fillText(title, 256, 48);
    ctx.fillStyle = accentHex;
    ctx.font = '600 19px "Segoe UI", Arial, sans-serif';
    ctx.fillText(subtitle, 256, 88);
    return trackTex(toCanvasTexture(canvas, 1, 1, true));
  };

  const labVerandaSignTex = makeSignTex(
    '#0046a8',
    '#ffffff',
    'LAB HARDWARE & JARINGAN',
    'UNIVERSITAS KOMPUTER INDONESIA · UNIKOM'
  );
  const satpamGateSignTex = makeSignTex(
    '#0b3b8c',
    '#f59e0b',
    'GERBANG POS SATPAM',
    'PORTAL KE WARMINDO BETUAH / JL. DIPATI UKUR',
    '#fde68a'
  );
  const posSatpamSignTex = makeSignTex(
    '#ffffff',
    '#0046a8',
    'POS SATPAM',
    'KEAMANAN KAMPUS UNIKOM',
    '#334155'
  );
  if (posSatpamSignTex) {
    // Re-draw dark text on white plaque for Pos Satpam
    const c = safeMakeCanvas(512, 128);
    if (c) {
      const { canvas, ctx } = c;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = '#0046a8';
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, 496, 112);
      ctx.fillStyle = '#0046a8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 38px "Segoe UI", Arial, sans-serif';
      ctx.fillText('POS SATPAM', 256, 50);
      ctx.fillStyle = '#334155';
      ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
      ctx.fillText('KEAMANAN KAMPUS UNIKOM', 256, 92);
      posSatpamSignTex.image = canvas;
      posSatpamSignTex.needsUpdate = true;
    }
  }

  const hitsRadioSignTex = makeSignTex(
    '#0f172a',
    '#f97316',
    'GEDUNG HITS RADIO',
    '103.9 FM BANDUNG · KAMPUS UNIKOM',
    '#e2e8f0'
  );

  // =========================================================================
  // 2. SHARED PBR MATERIALS (WITH BUMP MAPS, CLEARCOAT GLASS & WIND FOLIAGE)
  // =========================================================================
  const windTimeUniform = { value: 0 };

  const baseTerrainMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c5c52, roughness: 0.96, metalness: 0.02 })
  );
  const courtyardPaverMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(courtyardPaverTex ? { map: courtyardPaverTex } : { color: 0x7b786d }),
      ...(courtyardPaverBumpTex ? { bumpMap: courtyardPaverBumpTex, bumpScale: 0.036 } : {}),
      roughness: 0.88,
      metalness: 0.03,
      envMapIntensity: 0.42,
    })
  );
  const mossyConcretePadMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(mossyConcretePadTex ? { map: mossyConcretePadTex } : { color: 0xb6b0a2 }),
      ...(mossyPadBumpTex ? { bumpMap: mossyPadBumpTex, bumpScale: 0.03 } : {}),
      roughness: 0.97,
      metalness: 0,
      envMapIntensity: 0.38,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const weatheredWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(weatheredStuccoTex ? { map: weatheredStuccoTex } : { color: 0xdcd9d0 }),
      ...(weatheredStuccoBumpTex ? { bumpMap: weatheredStuccoBumpTex, bumpScale: 0.02 } : {}),
      color: 0xe6e3da,
      roughness: 0.88,
      metalness: 0.01,
      envMapIntensity: 0.38,
    })
  );
  const weatheredGrayWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(weatheredStuccoTex ? { map: weatheredStuccoTex } : { color: 0x9ca1a6 }),
      ...(weatheredStuccoBumpTex ? { bumpMap: weatheredStuccoBumpTex, bumpScale: 0.022 } : {}),
      color: 0xaab0b5,
      roughness: 0.9,
      metalness: 0.01,
      envMapIntensity: 0.38,
    })
  );
  const darkPlinthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x565c62,
      roughness: 0.88,
      metalness: 0.03,
      envMapIntensity: 0.42,
    })
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa7a399,
      roughness: 0.97,
      metalness: 0,
      envMapIntensity: 0.38,
    })
  );
  const weatheredBenchMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(weatheredStuccoTex ? { map: weatheredStuccoTex } : {}),
      ...(weatheredStuccoBumpTex ? { bumpMap: weatheredStuccoBumpTex, bumpScale: 0.015 } : {}),
      color: 0xb8b3a8,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.38,
    })
  );
  const unikomBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(weatheredStuccoBumpTex ? { bumpMap: weatheredStuccoBumpTex, bumpScale: 0.012 } : {}),
      color: 0x1d63c4,
      roughness: 0.56,
      metalness: 0.08,
    })
  );
  const unikomDeepBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0b3b8c, roughness: 0.5, metalness: 0.14 })
  );
  const terracottaRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(terracottaRoofTex ? { map: terracottaRoofTex } : { color: 0xa85231 }),
      ...(terracottaBumpTex ? { bumpMap: terracottaBumpTex, bumpScale: 0.052 } : {}),
      roughness: 0.78,
      metalness: 0.05,
    })
  );
  const satpamTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(satpamTileTex ? { map: satpamTileTex } : { color: 0x96958e }),
      roughness: 0.68,
      metalness: 0.06,
    })
  );
  const darkAluMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262c35, roughness: 0.36, metalness: 0.68 })
  );
  const silverAluMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.82 })
  );
  const darkWindowGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      ...(reflectiveWindowTex ? { map: reflectiveWindowTex } : {}),
      color: 0x8ea9c4,
      roughness: 0.07,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.96,
      envMapIntensity: 1.85,
    })
  );
  const satpamWindowGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      ...(reflectiveWindowTex ? { map: reflectiveWindowTex } : {}),
      color: 0xb7d4d2,
      roughness: 0.09,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 0.92,
      envMapIntensity: 1.65,
    })
  );
  const palmBarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(palmBarkTex ? { map: palmBarkTex } : { color: 0x968c7b }),
      ...(palmBarkBumpTex ? { bumpMap: palmBarkBumpTex, bumpScale: 0.055 } : {}),
      roughness: 0.9,
      metalness: 0.02,
    })
  );
  const banyanBarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(banyanBarkTex ? { map: banyanBarkTex } : { color: 0x625546 }),
      ...(banyanBarkBumpTex ? { bumpMap: banyanBarkBumpTex, bumpScale: 0.065 } : {}),
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const botanicalCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(botanicalLeafTex ? { map: botanicalLeafTex } : { color: 0x3b7128 }),
      alphaTest: botanicalLeafTex ? 0.36 : 0,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.01,
      envMapIntensity: 0.35,
    })
  );
  attachFoliageWindSway(botanicalCanopyMat, windTimeUniform, 0.085);

  const palmFrondMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(palmFrondTex ? { map: palmFrondTex } : { color: 0x457d2c }),
      alphaTest: palmFrondTex ? 0.34 : 0,
      side: THREE.DoubleSide,
      roughness: 0.62,
      metalness: 0.02,
      envMapIntensity: 0.75,
    })
  );
  attachFoliageWindSway(palmFrondMat, windTimeUniform, 0.12);

  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      ...(contactShadowTex ? { map: contactShadowTex } : { color: 0x0a0d12 }),
      transparent: true,
      opacity: contactShadowTex ? 0.78 : 0.3,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const contactShadowGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const addGroundContactShadow = (
    parent: THREE.Object3D,
    w: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rotY = 0
  ) => {
    const shadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.rotation.z = -rotY;
    shadow.position.set(x, y, z);
    shadow.scale.set(w, d, 1);
    parent.add(shadow);
  };

  const leafMidMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x386b27, roughness: 0.82, metalness: 0.02 })
  );
  const leafSunMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x568d31, roughness: 0.78, metalness: 0.02 })
  );
  const mossCurbMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x586942, roughness: 0.95 })
  );
  const yellowPaintMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.76,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const cableMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.85, metalness: 0.12 })
  );
  const rustOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc26a2b, roughness: 0.72, metalness: 0.25 })
  );
  const trashGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1f6b3b, roughness: 0.62, metalness: 0.06 })
  );
  const trashBagMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.42, metalness: 0.08 })
  );
  const hitboxMat = trackMat(
    new THREE.MeshBasicMaterial({ visible: false, transparent: true, opacity: 0 })
  );
  const tallConcreteUpperMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(weatheredStuccoTex ? { map: weatheredStuccoTex } : { color: 0x8e9398 }),
      ...(weatheredStuccoBumpTex ? { bumpMap: weatheredStuccoBumpTex, bumpScale: 0.025 } : {}),
      color: 0x91969c,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const tallConcreteLowerMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(weatheredStuccoTex ? { map: weatheredStuccoTex } : { color: 0xb9b09f }),
      ...(weatheredStuccoBumpTex ? { bumpMap: weatheredStuccoBumpTex, bumpScale: 0.024 } : {}),
      color: 0xbeb5a2,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const polyBlueCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.28,
      metalness: 0.08,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
    })
  );
  const mintCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x99d6d0,
      roughness: 0.36,
      metalness: 0.08,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    })
  );
  const restroomDoorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x353431, roughness: 0.68, metalness: 0.14 })
  );
  const stairTileMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2ddd2, roughness: 0.72, metalness: 0.04 })
  );
  const stairRiserMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xbac2cc, roughness: 0.8, metalness: 0.04 })
  );
  const dryPalmMat = trackMat(
    new THREE.MeshLambertMaterial({ color: 0x8a724a })
  );
  const trafficConeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd95b26, roughness: 0.62, metalness: 0.05 })
  );
  const waterTankBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2a6fb3, roughness: 0.44, metalness: 0.1 })
  );
  const fadedYellowLineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9b344,
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const shelterRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.74, metalness: 0.36 })
  );

  const greenParkingSignTex = makeSignTex('#15803d', '#ffffff', 'P', 'PARKIR MOBIL', '#dcfce7');

  // =========================================================================
  // 3. ATMOSPHERIC SKY DOME & OUTDOOR DAYLIGHT RIG (CROSSFADED BY outdoorBlend)
  // =========================================================================
  const sunWorldDir = new THREE.Vector3(-18, 36, 14);
  const skyDomeHandle = createAtmosphericSkyDome(sunWorldDir, 310, options.setOutdoorSky);
  skyDomeHandle.mesh.position.set(-28, 6, -18);
  group.add(skyDomeHandle.mesh);

  const courtyardHemi = new THREE.HemisphereLight(0xe0e5f4, 0x77665d, 0.0);
  courtyardHemi.name = 'CourtyardDaylightHemi';
  group.add(courtyardHemi);

  const courtyardSun = new THREE.DirectionalLight(0xffdec1, 0.0);
  courtyardSun.name = 'CourtyardDaylightSun';
  courtyardSun.position.set(-20, 36, 36 + S * 0.6 + P * 0.55);
  courtyardSun.target.position.set(-2, 0, 23 + S * 0.6 + P * 0.55);
  courtyardSun.castShadow = true;
  courtyardSun.shadow.mapSize.set(2048, 2048);
  courtyardSun.shadow.camera.near = 4;
  courtyardSun.shadow.camera.far = 120;
  courtyardSun.shadow.camera.left = -38;
  courtyardSun.shadow.camera.right = 38;
  courtyardSun.shadow.camera.top = 38;
  courtyardSun.shadow.camera.bottom = -38;
  courtyardSun.shadow.bias = -0.00035;
  courtyardSun.shadow.normalBias = 0.035;
  courtyardSun.shadow.radius = 2.6;
  group.add(courtyardSun);
  group.add(courtyardSun.target);
  let lastSnappedSunX = Number.NaN;
  let lastSnappedSunZ = Number.NaN;

  // Subtle neutral sky bounce fill from opposite azimuth so shadows stay deep and grounded
  const courtyardSkyBounce = new THREE.DirectionalLight(0xb6c6dc, 0.0);
  courtyardSkyBounce.name = 'CourtyardSkyBounceFill';
  courtyardSkyBounce.position.set(22, 16, -16);
  courtyardSkyBounce.castShadow = false;
  group.add(courtyardSkyBounce);

  const driftingLeaves = createDriftingLeavesSystem(72);
  group.add(driftingLeaves.mesh);

  // =========================================================================
  // 4. TWO-LEVEL COURTYARD TERRAIN, 3D SLOPED TANJAKAN & UPPER HEX PLAZA
  // =========================================================================
  const baseTerrain = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(180, 180)), baseTerrainMat);
  baseTerrain.rotation.x = -Math.PI / 2;
  baseTerrain.position.set(-2, LAB_FLOOR_Y - 0.06, 22 + (S + P) * 0.5);
  baseTerrain.receiveShadow = true;
  group.add(baseTerrain);

  // Lower Courtyard rectangular paver field split cleanly around sunken Lab veranda pit (x: -7.6..10.2, z: 7.44..9.6)
  const courtyardMinZ = ROOM_DEPTH / 2 + 0.04;
  const verandaSouthZ = LAB_VERANDA_BOUNDS.maxZ;
  const courtyardMaxZ = COURTYARD_PARKING_LEDGE_Z + 0.6;
  const mainCourtyardFloor = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(41.8, courtyardMaxZ - verandaSouthZ)),
    courtyardPaverMat
  );
  mainCourtyardFloor.name = 'MainCourtyardPaverFloor';
  mainCourtyardFloor.rotation.x = -Math.PI / 2;
  mainCourtyardFloor.position.set(0.1, -0.002, (verandaSouthZ + courtyardMaxZ) * 0.5);
  mainCourtyardFloor.receiveShadow = true;
  group.add(mainCourtyardFloor);

  // West & East flanking paver strips beside the sunken Lab veranda (z: 7.44..9.6 at y = 0)
  const flankDepth = verandaSouthZ - courtyardMinZ;
  const flankCenterZ = (courtyardMinZ + verandaSouthZ) * 0.5;
  const westFlankPaver = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(13.2, flankDepth)),
    courtyardPaverMat
  );
  westFlankPaver.rotation.x = -Math.PI / 2;
  westFlankPaver.position.set(-14.2, -0.002, flankCenterZ);
  westFlankPaver.receiveShadow = true;
  const eastFlankPaver = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(10.8, flankDepth)),
    courtyardPaverMat
  );
  eastFlankPaver.rotation.x = -Math.PI / 2;
  eastFlankPaver.position.set(15.6, -0.002, flankCenterZ);
  eastFlankPaver.receiveShadow = true;
  group.add(westFlankPaver, eastFlankPaver);

  // Photo 1 foreground mossy concrete slab on lower level (extends flush to base of shifted vertical South retaining wall)
  const mossyConcretePad = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(14.0, 7.6 + L + R)),
    mossyConcretePadMat
  );
  mossyConcretePad.rotation.x = -Math.PI / 2;
  mossyConcretePad.position.set(-4.2, 0.012, 22.8 + S + (L + R) * 0.5);
  mossyConcretePad.receiveShadow = true;
  group.add(mossyConcretePad);

  // Widened Image 3 lower walkway pad extending West beside Pos Satpam & Terracotta Annex up to shifted retaining wall & HITS UNIKOM gap
  const satpamCorridorPad = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(17.0, 6.2 + R)),
    mossyConcretePadMat
  );
  satpamCorridorPad.rotation.x = -Math.PI / 2;
  satpamCorridorPad.position.set(-17.8, 0.011, 27.2 + S + R * 0.5);
  satpamCorridorPad.receiveShadow = true;
  group.add(satpamCorridorPad);

  // Photo 2 yellow double strip across central lower paving leading toward East Tanjakan
  addBox(group, 7.2, 0.006, 0.11, 5.2, 0.016, 19.6 + S, yellowPaintMat, false, true);
  addBox(group, 7.2, 0.006, 0.11, 5.2, 0.016, 19.85 + S, yellowPaintMat, false, true);

  // Upper Plateau Hexagonal Mossy Conblock Material (y = COURTYARD_UPPER_Y = 1.18m)
  const southHexDepth = 13.6 - L + (P - R);
  const southHexRepeatY = 7.4 * (southHexDepth / 13.6);
  const southHexTex = hexConblockTex ? trackTex(hexConblockTex.clone()) : null;
  if (southHexTex) {
    southHexTex.repeat.set(22, southHexRepeatY);
    southHexTex.needsUpdate = true;
  }
  const southHexBumpTex = hexConblockBumpTex ? trackTex(hexConblockBumpTex.clone()) : null;
  if (southHexBumpTex) {
    southHexBumpTex.repeat.set(22, southHexRepeatY);
    southHexBumpTex.needsUpdate = true;
  }
  const southHexMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(southHexTex ? { map: southHexTex } : { color: 0x828475 }),
      ...(southHexBumpTex ? { bumpMap: southHexBumpTex, bumpScale: 0.044 } : {}),
      roughness: 0.85,
      metalness: 0.03,
      envMapIntensity: 0.42,
    })
  );

  // Dedicated concrete/conblock Tanjakan ramp surface material (world-UV mapped)
  const rampSurfaceTex = hexConblockTex ? trackTex(hexConblockTex.clone()) : null;
  if (rampSurfaceTex) {
    rampSurfaceTex.repeat.set(1, 1);
    rampSurfaceTex.needsUpdate = true;
  }
  const rampSurfaceBumpTex = hexConblockBumpTex ? trackTex(hexConblockBumpTex.clone()) : null;
  if (rampSurfaceBumpTex) {
    rampSurfaceBumpTex.repeat.set(1, 1);
    rampSurfaceBumpTex.needsUpdate = true;
  }
  const tanjakanRampMat = trackMat(
    new THREE.MeshStandardMaterial({
      ...(rampSurfaceTex ? { map: rampSurfaceTex } : { color: 0x88897c }),
      ...(rampSurfaceBumpTex ? { bumpMap: rampSurfaceBumpTex, bumpScale: 0.048 } : {}),
      color: 0xd6d4ca,
      roughness: 0.86,
      metalness: 0.03,
      envMapIntensity: 0.42,
    })
  );

  // 3D SLOPED TANJAKAN GROUP (connecting Lower Courtyard y=0 up to Upper Plaza + UNIKOM Buildings y=1.18m)
  const tanjakanGroup = new THREE.Group();
  tanjakanGroup.name = 'CourtyardTanjakanRamp';

  const buildRampHeightfield = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    segX: number,
    segZ: number
  ) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    for (let i = 0; i < pos.count; i += 1) {
      const wx = pos.getX(i) + cx;
      const wz = pos.getZ(i) + cz;
      const wy = getCourtyardGroundY(wx, wz) + 0.015;
      pos.setXYZ(i, wx, wy, wz);
      // Consistent 1.8m world tiling so hex conblock matches flat upper plaza seamlessly
      uv.setXY(i, wx / 2.1, wz / 2.1);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(trackGeo(geo), tanjakanRampMat);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    tanjakanGroup.add(mesh);
    return mesh;
  };

  // East Tanjakan sloped ramp along Tembok (X: 10.2..14.8, climbs smoothly South +Z from LUAR LAB y=0 up to LAPANG PARKIR y=1.18m!)
  buildRampHeightfield(
    COURTYARD_EAST_RAMP_MIN_X,
    COURTYARD_EAST_RAMP_MAX_X,
    COURTYARD_EAST_RAMP_MIN_Z,
    COURTYARD_SOUTH_RAMP_MAX_Z,
    12,
    18
  );

  // Subtle concrete anti-slip traction ribs embedded flush across the South-climbing East Tanjakan slope
  const rampLenZ = COURTYARD_SOUTH_RAMP_MAX_Z - COURTYARD_EAST_RAMP_MIN_Z;
  const rampHypot = Math.hypot(rampLenZ, COURTYARD_UPPER_Y);
  const rampPitch = Math.atan2(COURTYARD_UPPER_Y, rampLenZ);
  const rampCenterX = (COURTYARD_EAST_RAMP_MIN_X + COURTYARD_EAST_RAMP_MAX_X) * 0.5;
  for (let i = 1; i <= 6; i += 1) {
    const t = i / 7;
    const rz = THREE.MathUtils.lerp(COURTYARD_EAST_RAMP_MIN_Z, COURTYARD_SOUTH_RAMP_MAX_Z, t);
    const ry = t * COURTYARD_UPPER_Y + 0.018;
    const rib = addBox(tanjakanGroup, 4.2, 0.012, 0.08, rampCenterX, ry, rz, darkPlinthMat, false, true);
    rib.rotation.x = -rampPitch;
  }

  // Exposed triangular retaining wedge wall along West edge of Tanjakan (x = 10.2, rises smoothly from y=0 to y=1.18m along +Z)
  const westWedgeShape = new THREE.Shape();
  westWedgeShape.moveTo(0, 0);
  westWedgeShape.lineTo(rampLenZ, 0);
  westWedgeShape.lineTo(rampLenZ, COURTYARD_UPPER_Y);
  westWedgeShape.closePath();
  const westWedgeGeo = trackGeo(
    new THREE.ExtrudeGeometry(westWedgeShape, { depth: 0.28, bevelEnabled: false })
  );
  const westWedgeMesh = new THREE.Mesh(westWedgeGeo, weatheredGrayWallMat);
  westWedgeMesh.rotation.y = -Math.PI / 2;
  westWedgeMesh.position.set(COURTYARD_EAST_RAMP_MIN_X, 0, COURTYARD_EAST_RAMP_MIN_Z);
  westWedgeMesh.castShadow = true;
  westWedgeMesh.receiveShadow = true;
  tanjakanGroup.add(westWedgeMesh);
  // Sloped mossy concrete curb coping along top of West Tanjakan wedge
  const westWedgeCap = addBox(
    tanjakanGroup,
    0.34,
    0.14,
    rampHypot + 0.08,
    COURTYARD_EAST_RAMP_MIN_X - 0.14,
    COURTYARD_UPPER_Y * 0.5 + 0.06,
    (COURTYARD_EAST_RAMP_MIN_Z + COURTYARD_SOUTH_RAMP_MAX_Z) * 0.5,
    mossCurbMat,
    true,
    true
  );
  westWedgeCap.rotation.x = -rampPitch;

  // Continuous 90-degree vertical 1.18m Concrete Retaining Wall along the entire South drop-off
  // Shifted +L South to open a wide Image 3 lower corridor beside Pos Satpam & lower motorcycles!
  const southWallMinX = -25.2;
  const southWallMaxX = COURTYARD_EAST_RAMP_MIN_X + 0.05;
  const southWallLen = southWallMaxX - southWallMinX;
  const southWallCenterX = (southWallMinX + southWallMaxX) * 0.5;
  const southWallZ = COURTYARD_PARKING_LEDGE_Z - 0.14;
  addBox(
    tanjakanGroup,
    southWallLen,
    COURTYARD_UPPER_Y,
    0.38,
    southWallCenterX,
    COURTYARD_UPPER_Y * 0.5,
    southWallZ,
    weatheredGrayWallMat,
    true,
    true
  );
  addBox(
    tanjakanGroup,
    southWallLen + 0.1,
    0.14,
    0.44,
    southWallCenterX,
    COURTYARD_UPPER_Y + 0.02,
    southWallZ,
    concreteMat,
    true,
    true
  );
  addBox(
    tanjakanGroup,
    southWallLen + 0.04,
    0.26,
    0.4,
    southWallCenterX,
    0.13,
    southWallZ,
    darkPlinthMat,
    false,
    true
  );
  // Vertical concrete retaining cheek wall closing Kampus Dago's elevated (-25.10) apron edge across the ~1m gap behind HITS UNIKOM
  const westCheekLen = southWallZ - 36.88;
  const westCheekZ = 36.88 + westCheekLen * 0.5;
  addBox(
    tanjakanGroup,
    0.36,
    COURTYARD_UPPER_Y,
    westCheekLen,
    -25.15,
    COURTYARD_UPPER_Y * 0.5,
    westCheekZ,
    weatheredGrayWallMat,
    true,
    true
  );
  addBox(
    tanjakanGroup,
    0.42,
    0.14,
    westCheekLen + 0.08,
    -25.15,
    COURTYARD_UPPER_Y + 0.02,
    westCheekZ,
    concreteMat,
    true,
    true
  );
  addBox(
    tanjakanGroup,
    0.38,
    0.26,
    westCheekLen,
    -25.15,
    0.13,
    westCheekZ,
    darkPlinthMat,
    false,
    true
  );
  // North-South concrete return wall closing the West drop-off of the East Tanjakan top landing (z = 33.6..37.2)
  const returnWallZ = (COURTYARD_SOUTH_RAMP_MAX_Z + COURTYARD_PARKING_LEDGE_Z) * 0.5;
  const returnWallX = COURTYARD_EAST_RAMP_MIN_X - 0.14;
  addBox(
    tanjakanGroup,
    0.36,
    COURTYARD_UPPER_Y,
    L + 0.16,
    returnWallX,
    COURTYARD_UPPER_Y * 0.5,
    returnWallZ,
    weatheredGrayWallMat,
    true,
    true
  );
  addBox(
    tanjakanGroup,
    0.42,
    0.14,
    L + 0.22,
    returnWallX,
    COURTYARD_UPPER_Y + 0.02,
    returnWallZ,
    concreteMat,
    true,
    true
  );
  addBox(
    tanjakanGroup,
    0.38,
    0.26,
    L + 0.16,
    returnWallX,
    0.13,
    returnWallZ,
    darkPlinthMat,
    false,
    true
  );
  group.add(tanjakanGroup);

  // Expansive Upper LAPANG PARKIR Hexagonal Mossy Conblock Plaza (y = 1.18m, flush with shifted South retaining wall)
  const southHexLot = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(43.6 + E, southHexDepth)),
    southHexMat
  );
  southHexLot.rotation.x = -Math.PI / 2;
  southHexLot.position.set(-3.4 + E * 0.5, COURTYARD_UPPER_Y + 0.015, 33.4 + L * 0.5 + S + (P + R) * 0.5);
  southHexLot.receiveShadow = true;
  group.add(southHexLot);

  // Seamless upper hex-paver patch across the East Tanjakan top landing (x = 15.8..20.4, z = 34.8..38.4)
  const tanjakanLandingPad = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(4.8, L + 0.4)),
    southHexMat
  );
  tanjakanLandingPad.rotation.x = -Math.PI / 2;
  tanjakanLandingPad.position.set(18.1, COURTYARD_UPPER_Y + 0.015, COURTYARD_SOUTH_RAMP_MAX_Z + L * 0.5);
  tanjakanLandingPad.receiveShadow = true;
  group.add(tanjakanLandingPad);

  // Flush bright-concrete East PARKIR MOTOR strip (matches the distinct bright band along Kelas in satellite view)
  const motorStripY = COURTYARD_UPPER_Y + 0.024;
  addBox(southZoneGroup, 4.6, 0.014, 3.2, 18.1, motorStripY, 28.2 + R, concreteMat, false, true);
  addBox(southZoneGroup, 1.9, 0.014, 26.6, 16.3, motorStripY, 43.1 + R, concreteMat, false, true);

  // Parallel weathered parking bay lines across LAPANG PARKIR (6 North-South lanes matching satellite view) & South divider (y = 1.202)
  const upperLineY = COURTYARD_UPPER_Y + 0.022;
  for (const lx of [-11.5, -7.8, -4.1, -0.4, 3.3, 7.0]) {
    addBox(southZoneGroup, 0.12, 0.006, 21.6 - L, lx, upperLineY, 38.0 + L * 0.5 + R, fadedYellowLineMat, false, true);
  }
  // Crisp painted divider separating South PARKIR MOTOR row from open SPACE MOTOR bay behind it
  addBox(southZoneGroup, 23.6, 0.006, 0.14, 3.2, upperLineY, 35.7 + P, fadedYellowLineMat, false, true);
  for (const sx of [-15.3, -18.2, -21.1, -24.0]) {
    addBox(southZoneGroup, 0.11, 0.006, 4.2, sx, upperLineY, 28.8 + L + R, fadedYellowLineMat, false, true);
  }
  for (const sx of [-9.2, -12.2, -15.1, -18.0, -20.9]) {
    addBox(southZoneGroup, 0.11, 0.006, 4.2, sx, upperLineY, 36.2 + P, fadedYellowLineMat, false, true);
  }
  // Subtle diagonal exit-lane stripes along West Pos Satpam lane (matches denah bottom-center strokes)
  for (const dz of [22.8, 23.8, 24.8]) {
    const diagStripe = addBox(southZoneGroup, 1.7, 0.006, 0.14, -11.4, 0.016, dz, fadedYellowLineMat, false, true);
    diagStripe.rotation.y = 0.55;
  }

  // Yellow wheel-stops on Upper Car Lot (shifted +L + R with North car row)
  for (const wx of [-16.8, -19.6, -22.5]) {
    addBox(southZoneGroup, 1.35, 0.12, 0.22, wx, COURTYARD_UPPER_Y + 0.075, 26.85 + L + R, yellowPaintMat, true, true);
  }

  // =========================================================================
  // 5. ZONE A: LAB BUILDING EXTERIOR SHELL & FRONT VERANDA (PHOTO 1 RED BOX)
  // =========================================================================
  const labShellGroup = new THREE.Group();
  labShellGroup.name = 'LabExteriorShell';
  labShellGroup.position.y = LAB_FLOOR_Y;
  const doorMinX = GLASS_DOOR_BOUNDS.x - GLASS_DOOR_BOUNDS.halfWidth;
  const doorMaxX = GLASS_DOOR_BOUNDS.x + GLASS_DOOR_BOUNDS.halfWidth;
  const southExtZ = ROOM_DEPTH / 2 + 0.14;

  // Solid exterior South facade of the Lab split cleanly around doorway opening
  const leftBayW = doorMinX - -7.6;
  addBox(
    labShellGroup,
    leftBayW,
    ROOM_HEIGHT + 0.25,
    0.22,
    -7.6 + leftBayW / 2,
    (ROOM_HEIGHT + 0.25) / 2,
    southExtZ,
    weatheredWhiteMat,
    true,
    true
  );
  const rightBayW = 10.2 - doorMaxX;
  addBox(
    labShellGroup,
    rightBayW,
    ROOM_HEIGHT + 0.25,
    0.22,
    doorMaxX + rightBayW / 2,
    (ROOM_HEIGHT + 0.25) / 2,
    southExtZ,
    weatheredWhiteMat,
    true,
    true
  );
  // Header above glass doorway opening (y: 2.58 .. 3.45)
  const headerH = ROOM_HEIGHT + 0.25 - 2.58;
  addBox(
    labShellGroup,
    GLASS_DOOR_BOUNDS.halfWidth * 2 + 0.12,
    headerH,
    0.22,
    GLASS_DOOR_BOUNDS.x,
    2.58 + headerH / 2,
    southExtZ,
    weatheredWhiteMat,
    true,
    true
  );
  // Lower dark plinth trim along exterior South facade
  addBox(labShellGroup, leftBayW, 0.36, 0.25, -7.6 + leftBayW / 2, 0.18, southExtZ + 0.01, darkPlinthMat);
  addBox(labShellGroup, rightBayW, 0.36, 0.25, doorMaxX + rightBayW / 2, 0.18, southExtZ + 0.01, darkPlinthMat);

  // Solid exterior North, West, East shells + neighboring classroom wings & flat roof slab
  addBox(labShellGroup, 17.8, ROOM_HEIGHT + 0.3, 0.26, 1.3, (ROOM_HEIGHT + 0.3) / 2, -ROOM_DEPTH / 2 - 0.14, weatheredWhiteMat, true, true);
  addBox(labShellGroup, 0.26, ROOM_HEIGHT + 0.3, ROOM_DEPTH + 0.5, -7.6, (ROOM_HEIGHT + 0.3) / 2, 0, weatheredWhiteMat, true, true);
  addBox(labShellGroup, 0.26, ROOM_HEIGHT + 0.3, ROOM_DEPTH + 0.5, 10.2, (ROOM_HEIGHT + 0.3) / 2, 0, weatheredWhiteMat, true, true);
  // Roof slab over the entire Lab row + parapet
  addBox(labShellGroup, 18.2, 0.38, ROOM_DEPTH + 0.65, 1.3, ROOM_HEIGHT + 0.24, 0, concreteMat, true, true);
  addBox(labShellGroup, 18.4, 0.26, 0.24, 1.3, ROOM_HEIGHT + 0.52, southExtZ + 0.08, weatheredGrayWallMat, true, true);

  // Veranda concrete floor slab (selasar teras Lab, Z: 7.4..10.66 tucked seamlessly under 500mm courtyard step)
  addBox(labShellGroup, 17.9, 0.07, 3.26, 1.3, 0.035, 9.03, concreteMat, false, true);
  // Overhanging flat concrete veranda roof canopy (Photo 1 red box)
  addBox(labShellGroup, 18.1, 0.24, 3.35, 1.3, 3.16, 9.12, weatheredGrayWallMat, true, true);
  addBox(labShellGroup, 18.15, 0.1, 0.14, 1.3, 3.02, 10.74, unikomDeepBlueMat, true, false);

  // Veranda support pillars at z = 10.25 (matching collider coordinates)
  for (const px of [-6.8, -1.6, 3.0, 7.4]) {
    addBox(labShellGroup, 0.28, 3.04, 0.28, px, 1.56, 10.25, weatheredWhiteMat, true, true);
    addBox(labShellGroup, 0.32, 0.42, 0.32, px, 0.24, 10.25, darkPlinthMat, false, true);
  }

  // Dark-tinted classroom windows & neighboring classroom door along Lab South veranda facade
  const extWindowXs = [-6.0, -0.35, 1.65, 4.6, 8.4];
  for (const wx of extWindowXs) {
    addBox(labShellGroup, 1.48, 1.24, 0.08, wx, 1.68, southExtZ + 0.1, darkAluMat);
    addBox(labShellGroup, 1.36, 1.12, 0.04, wx, 1.68, southExtZ + 0.13, darkWindowGlassMat);
    addBox(labShellGroup, 0.04, 1.12, 0.06, wx, 1.68, southExtZ + 0.14, darkAluMat);
  }
  // Neighboring classroom dark doorway (East wing, decorative)
  addBox(labShellGroup, 1.16, 2.28, 0.1, 6.4, 1.18, southExtZ + 0.09, darkAluMat);
  addBox(labShellGroup, 1.02, 2.14, 0.05, 6.4, 1.16, southExtZ + 0.12, darkWindowGlassMat);

  // Lab Veranda Room Plaque right above our Lab's RearLeftGlassDoor
  if (labVerandaSignTex) {
    const signMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.72, 0.4, 0.05)),
      trackMat(new THREE.MeshStandardMaterial({ map: labVerandaSignTex, roughness: 0.35 }))
    );
    signMesh.position.set(GLASS_DOOR_BOUNDS.x, 2.78, southExtZ + 0.14);
    labShellGroup.add(signMesh);
  }

  // Two exterior AC condenser boxes mounted high beside Lab wing
  for (const ax of [3.2, 5.1]) {
    addBox(labShellGroup, 0.72, 0.52, 0.28, ax, 2.58, southExtZ + 0.24, weatheredWhiteMat, true, false);
    const fanGrill = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 14)),
      darkAluMat
    );
    fanGrill.rotation.x = Math.PI / 2;
    fanGrill.position.set(ax - 0.12, 2.58, southExtZ + 0.39);
    labShellGroup.add(fanGrill);
  }
  group.add(labShellGroup);

  // 500mm (0.50m) Concrete Retaining Step along sunken Lab veranda perimeter + West-left corner 3-step staircase
  const labVerandaStepGroup = new THREE.Group();
  labVerandaStepGroup.name = 'LabVerandaRetainingAndStairs';
  const dropH = -LAB_FLOOR_Y; // 0.50m
  const dropMidY = LAB_FLOOR_Y * 0.5; // -0.25m
  // South retaining curb at z = 10.62 split cleanly around West-left corner stairs (x = -6.55 .. -4.55)
  const southCurbZ = LAB_VERANDA_BOUNDS.maxZ + 0.02;
  const westCurbW = LAB_VERANDA_STAIR_BOUNDS.minX - LAB_VERANDA_BOUNDS.minX;
  const westCurbCx = (LAB_VERANDA_BOUNDS.minX + LAB_VERANDA_STAIR_BOUNDS.minX) * 0.5;
  addBox(labVerandaStepGroup, westCurbW, dropH, 0.14, westCurbCx, dropMidY, southCurbZ, weatheredGrayWallMat, true, true);
  addBox(labVerandaStepGroup, westCurbW + 0.04, 0.045, 0.18, westCurbCx, -0.02, southCurbZ, concreteMat, false, true);
  const eastCurbW = LAB_VERANDA_BOUNDS.maxX - LAB_VERANDA_STAIR_BOUNDS.maxX;
  const eastCurbCx = (LAB_VERANDA_STAIR_BOUNDS.maxX + LAB_VERANDA_BOUNDS.maxX) * 0.5;
  addBox(labVerandaStepGroup, eastCurbW, dropH, 0.14, eastCurbCx, dropMidY, southCurbZ, weatheredGrayWallMat, true, true);
  addBox(labVerandaStepGroup, eastCurbW + 0.04, 0.045, 0.18, eastCurbCx, -0.02, southCurbZ, concreteMat, false, true);
  // West & East side retaining walls sealing sunken veranda ends against Lorong HIMA & East courtyard
  addBox(labVerandaStepGroup, 0.16, dropH, 3.28, LAB_VERANDA_BOUNDS.minX - 0.04, dropMidY, 9.02, weatheredGrayWallMat, true, true);
  addBox(labVerandaStepGroup, 0.16, dropH, 3.28, LAB_VERANDA_BOUNDS.maxX + 0.04, dropMidY, 9.02, weatheredGrayWallMat, true, true);
  // 3-step concrete/tile staircase at West-left corner (x = -6.55..-4.55, z = 8.64..9.60, climbing -0.50m -> 0.0m)
  const verandaStepCount = 3;
  const verandaStairW = LAB_VERANDA_STAIR_BOUNDS.maxX - LAB_VERANDA_STAIR_BOUNDS.minX;
  const verandaStairCx = (LAB_VERANDA_STAIR_BOUNDS.minX + LAB_VERANDA_STAIR_BOUNDS.maxX) * 0.5;
  const verandaStairRun = (LAB_VERANDA_STAIR_BOUNDS.maxZ - LAB_VERANDA_STAIR_BOUNDS.minZ) / verandaStepCount;
  const verandaStairRise = dropH / verandaStepCount;
  for (let si = 0; si < verandaStepCount; si += 1) {
    const stepH = (si + 1) * verandaStairRise;
    const stepTopY = LAB_FLOOR_Y + stepH;
    const stepMinZ = LAB_VERANDA_STAIR_BOUNDS.minZ + si * verandaStairRun;
    const stepCz = stepMinZ + verandaStairRun * 0.5;
    addBox(
      labVerandaStepGroup,
      verandaStairW,
      stepH - 0.025,
      verandaStairRun,
      verandaStairCx,
      LAB_FLOOR_Y + (stepH - 0.025) * 0.5,
      stepCz,
      stairRiserMat,
      true,
      true
    );
    addBox(
      labVerandaStepGroup,
      verandaStairW,
      0.03,
      verandaStairRun + 0.012,
      verandaStairCx,
      stepTopY - 0.015,
      stepCz,
      stairTileMat,
      false,
      true
    );
    addBox(
      labVerandaStepGroup,
      verandaStairW,
      0.018,
      0.035,
      verandaStairCx,
      stepTopY - 0.008,
      stepMinZ + 0.018,
      darkAluMat,
      false,
      true
    );
  }
  // Slim flanking concrete side cheeks framing the corner staircase
  const cheekLen = LAB_VERANDA_STAIR_BOUNDS.maxZ - LAB_VERANDA_STAIR_BOUNDS.minZ;
  const cheekCz = (LAB_VERANDA_STAIR_BOUNDS.minZ + LAB_VERANDA_STAIR_BOUNDS.maxZ) * 0.5;
  addBox(labVerandaStepGroup, 0.12, dropH, cheekLen, LAB_VERANDA_STAIR_BOUNDS.minX - 0.06, dropMidY, cheekCz, concreteMat, true, true);
  addBox(labVerandaStepGroup, 0.12, dropH, cheekLen, LAB_VERANDA_STAIR_BOUNDS.maxX + 0.06, dropMidY, cheekCz, concreteMat, true, true);
  group.add(labVerandaStepGroup);

  // =========================================================================
  // 6. ZONE B: TEMPAT HIMA UNIKOM (OLD TERRACOTTA BUILDING), LORONG HIMA & GEDUNG HITS RADIO
  // =========================================================================
  const oldBldgGroup = new THREE.Group();
  oldBldgGroup.name = 'OldTerracottaBuilding';
  // Procedural corrugated asbestos/slate texture for Tempat HIMA roofs
  const himaAsbesTex = (() => {
    const c = safeMakeCanvas(256, 256);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#8b929a';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 12) {
      const g = ctx.createLinearGradient(x, 0, x + 12, 0);
      g.addColorStop(0, '#62686f');
      g.addColorStop(0.45, '#b6bcc4');
      g.addColorStop(1, '#585e64');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 12, 256);
    }
    const t = trackTex(new THREE.CanvasTexture(canvas));
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 3);
    t.anisotropy = 4;
    return t;
  })();
  const himaCorrugatedRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: himaAsbesTex ? 0xffffff : 0x868e96,
      map: himaAsbesTex ?? undefined,
      roughness: 0.78,
      metalness: 0.18,
    })
  );
  // Satellite-accurate Light Blue "Tempat HIMA" block flush East of veranda/pergola (x: -22.45 .. -10.2, z: 3.8 .. 11.2)
  // Keeps x = -23.3..-22.45 completely clear so veranda porch & Unikommart pergola never clip!
  addBox(oldBldgGroup, 12.25, 3.45, 7.4, -16.325, 1.72, 7.5, weatheredWhiteMat, true, true);
  addBox(oldBldgGroup, 12.35, 0.65, 7.5, -16.325, 0.32, 7.5, darkPlinthMat, false, true);
  // Sealed masonry triangular East/West gable walls ("gunungan") under double-pitched roof (zero sky holes!)
  const himaGableShape = new THREE.Shape();
  himaGableShape.moveTo(-3.8, 3.44);
  himaGableShape.lineTo(0, 4.86);
  himaGableShape.lineTo(3.8, 3.44);
  himaGableShape.closePath();
  const himaGableGeo = trackGeo(new THREE.ExtrudeGeometry(himaGableShape, { depth: 12.25, bevelEnabled: false }));
  himaGableGeo.rotateY(Math.PI / 2);
  himaGableGeo.translate(-22.45, 0, 7.5);
  const himaGableMesh = new THREE.Mesh(himaGableGeo, weatheredWhiteMat);
  himaGableMesh.castShadow = true;
  himaGableMesh.receiveShadow = true;
  oldBldgGroup.add(himaGableMesh);
  // Grey corrugated/asbes double-pitched roof with flush eave listplank trims & ridge cap
  const roofSlopeFront = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(12.6, 0.16, 4.15)),
    himaCorrugatedRoofMat
  );
  roofSlopeFront.position.set(-16.25, 4.12, 9.35);
  roofSlopeFront.rotation.x = 0.36;
  roofSlopeFront.castShadow = true;
  roofSlopeFront.receiveShadow = true;
  const roofSlopeBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(12.6, 0.16, 4.15)),
    himaCorrugatedRoofMat
  );
  roofSlopeBack.position.set(-16.25, 4.12, 5.65);
  roofSlopeBack.rotation.x = -0.36;
  roofSlopeBack.castShadow = true;
  const ridgeCap = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(12.7, 0.2, 0.32)),
    darkAluMat
  );
  ridgeCap.position.set(-16.25, 4.86, 7.5);
  // Crisp eave fascia trims along North & South slopes
  addBox(oldBldgGroup, 12.64, 0.12, 0.08, -16.25, 3.42, 11.24, darkAluMat);
  addBox(oldBldgGroup, 12.64, 0.12, 0.08, -16.25, 3.42, 3.76, darkAluMat);
  // Stepped terracotta trim strip along West gable edge where Tempat HIMA adjoins pergola/veranda
  const himaWestTrim = addBox(oldBldgGroup, 0.42, 0.14, 7.4, -22.35, 3.48, 7.5, terracottaRoofMat, true, true);
  himaWestTrim.rotation.z = 0.14;

  // Tempat HIMA entrance doorway, windows, student bench & noticeboards facing Lorong HIMA (z = 11.22)
  const himaSubGroup = new THREE.Group();
  himaSubGroup.name = 'TempatHimaUnikom';
  addBox(himaSubGroup, 1.35, 2.25, 0.1, -18.2, 1.15, 11.22, darkAluMat);
  addBox(himaSubGroup, 1.18, 2.08, 0.04, -18.2, 1.15, 11.25, darkWindowGlassMat);
  addBox(himaSubGroup, 0.05, 2.1, 0.06, -18.2, 1.15, 11.27, silverAluMat);
  for (const ox of [-14.8, -12.0]) {
    addBox(himaSubGroup, 1.45, 1.18, 0.08, ox, 1.82, 11.22, darkAluMat);
    addBox(himaSubGroup, 1.3, 1.02, 0.04, ox, 1.82, 11.25, darkWindowGlassMat);
  }
  addBox(himaSubGroup, 1.8, 0.06, 0.42, -16.1, 0.48, 11.42, weatheredBenchMat, true, true);
  addBox(himaSubGroup, 1.7, 0.46, 0.36, -16.1, 0.23, 11.42, darkAluMat);
  oldBldgGroup.add(himaSubGroup);

  // LORONG concrete floor strip between LAB (-7.6) and Tempat HIMA (-10.2) — opens into Fotokopi, Kios Kopi & Lorong HIMA!
  addBox(oldBldgGroup, 2.75, 0.05, 8.2, -8.9, 0.025, 7.8, concreteMat, false, true);
  oldBldgGroup.add(roofSlopeFront, roofSlopeBack, ridgeCap);
  group.add(oldBldgGroup);

  // Satellite-accurate Dark Blue "Lorong Menuju Tempat HIMA" (z = 11.2 .. 13.6, x = -22.6 .. -8.9)
  // Connects East Lab Lorong cleanly straight West along Tempat HIMA & North edge of Gedung Hits Radio!
  const lorongHimaGroup = new THREE.Group();
  lorongHimaGroup.name = 'LorongHimaCoveredCorridor';
  addBox(lorongHimaGroup, 13.7, 0.05, 2.4, -15.75, 0.025, 12.4, concreteMat, false, true);
  const lhSlopeN = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(13.1, 0.14, 1.5)),
    terracottaRoofMat
  );
  lhSlopeN.position.set(-15.65, 3.64, 11.75);
  lhSlopeN.rotation.x = -0.38;
  lhSlopeN.castShadow = true;
  lhSlopeN.receiveShadow = true;
  const lhSlopeS = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(13.1, 0.14, 1.5)),
    terracottaRoofMat
  );
  lhSlopeS.position.set(-15.65, 3.64, 13.05);
  lhSlopeS.rotation.x = 0.38;
  lhSlopeS.castShadow = true;
  const lhRidge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(13.15, 0.18, 0.24)),
    terracottaRoofMat
  );
  lhRidge.position.set(-15.65, 3.92, 12.4);
  lorongHimaGroup.add(lhSlopeN, lhSlopeS, lhRidge);
  for (const px of [-20.2, -17.2, -14.2, -11.2]) {
    addBox(lorongHimaGroup, 0.18, 3.35, 0.18, px, 1.675, 11.32, weatheredWhiteMat, true, true);
    addBox(lorongHimaGroup, 0.18, 3.35, 0.18, px, 1.675, 13.48, weatheredWhiteMat, true, true);
  }
  const lorongLedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfefce8, emissive: 0xfff3c4, emissiveIntensity: 0.72, roughness: 0.3 })
  );
  for (const lx of [-18.7, -15.7, -12.7, -9.8]) {
    addBox(lorongHimaGroup, 1.1, 0.05, 0.22, lx, 3.12, 12.4, lorongLedMat, false, false);
  }
  group.add(lorongHimaGroup);

  // GEDUNG HITS RADIO North-East Broadcast Wing (L2 stops cleanly at z = 19.1; z = 19.1..24.5 keeps only L1 vestibule below wingRoof!)
  const hitsRadioGroup = new THREE.Group();
  hitsRadioGroup.name = 'GedungHitsRadio';
  const hitsNorthEndZ = 19.1;
  const hitsMainDepth = hitsNorthEndZ - 13.6; // 5.5m main studio wing flush North of exposed brick alcove wall
  const hitsMainCenterZ = 13.6 + hitsMainDepth * 0.5; // 16.35
  const hitsFullDepth = 17.5 + S - 13.6; // 10.9m along East spine
  const hitsFullCenterZ = 13.6 + hitsFullDepth * 0.5; // 19.05
  // Main L2 North block (x = -20.2 .. -13.0, z = 13.6 .. 19.1)
  addBox(hitsRadioGroup, 7.2, 3.05, hitsMainDepth, -16.6, 4.875, hitsMainCenterZ, weatheredWhiteMat, true, true);
  addBox(hitsRadioGroup, 7.5, 0.32, hitsMainDepth + 0.24, -16.5, 6.52, hitsMainCenterZ, weatheredGrayWallMat, true, true);
  // Subtle modern radio-station horizontal accent band along East (full) & West (North block) facades
  addBox(hitsRadioGroup, 0.1, 0.28, hitsFullDepth + 0.04, -12.97, 3.35, hitsFullCenterZ, unikomDeepBlueMat);
  addBox(hitsRadioGroup, 0.1, 0.12, hitsFullDepth + 0.04, -12.96, 3.56, hitsFullCenterZ, rustOrangeMat);
  addBox(hitsRadioGroup, 0.1, 0.28, hitsMainDepth + 0.04, -20.23, 3.35, hitsMainCenterZ, unikomDeepBlueMat);
  addBox(hitsRadioGroup, 0.1, 0.12, hitsMainDepth + 0.04, -20.24, 3.56, hitsMainCenterZ, rustOrangeMat);
  // L2 dark aluminum studio windows facing East into LUAR LAB & West toward Jl. Dipati Ukur (North block z <= 19.1)
  for (const wz of [15.2, 17.8]) {
    addBox(hitsRadioGroup, 0.08, 1.48, 1.9, -12.98, 4.95, wz, darkAluMat);
    addBox(hitsRadioGroup, 0.03, 1.32, 1.74, -12.925, 4.95, wz, darkWindowGlassMat);
    addBox(hitsRadioGroup, 0.05, 1.34, 0.06, -12.905, 4.95, wz, darkAluMat);

    addBox(hitsRadioGroup, 0.08, 1.48, 1.9, -20.22, 4.95, wz, darkAluMat);
    addBox(hitsRadioGroup, 0.03, 1.32, 1.74, -20.275, 4.95, wz, darkWindowGlassMat);
    addBox(hitsRadioGroup, 0.05, 1.34, 0.06, -20.295, 4.95, wz, darkAluMat);
  }
  // L1 flanking studio windows north & south of the East entrance doorway (z = 17.4..19.0)
  for (const wz of [15.5, 21.8]) {
    addBox(hitsRadioGroup, 0.08, 1.48, 2.3, -12.98, 1.75, wz, darkAluMat);
    addBox(hitsRadioGroup, 0.03, 1.32, 2.14, -12.925, 1.75, wz, darkWindowGlassMat);
    addBox(hitsRadioGroup, 0.05, 1.34, 0.06, -12.905, 1.75, wz, darkAluMat);
  }
  // Crisp "GEDUNG HITS RADIO" campus signage plaque facing East into LUAR LAB & West toward Jl. Dipati Ukur
  if (hitsRadioSignTex) {
    const radioSignMat = trackMat(new THREE.MeshStandardMaterial({ map: hitsRadioSignTex, roughness: 0.34 }));
    const radioSign = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.06, 0.74, 3.1)),
      radioSignMat
    );
    radioSign.position.set(-12.92, 3.92, hitsFullCenterZ);
    hitsRadioGroup.add(radioSign);

    const radioSignWest = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.06, 0.74, 3.1)),
      radioSignMat
    );
    radioSignWest.position.set(-20.28, 3.92, hitsMainCenterZ);
    radioSignWest.rotation.y = Math.PI;
    hitsRadioGroup.add(radioSignWest);
  }
  // Sealed pitched terracotta clay-tile gable roof + masonry triangular gable infill walls (zero sky holes!)
  const hitsGableShapeX = new THREE.Shape();
  hitsGableShapeX.moveTo(-3.65, 6.66);
  hitsGableShapeX.lineTo(0, 8.12);
  hitsGableShapeX.lineTo(3.65, 6.66);
  hitsGableShapeX.closePath();
  const hitsGableGeoFinal = trackGeo(
    new THREE.ExtrudeGeometry(hitsGableShapeX, { depth: hitsMainDepth, bevelEnabled: false })
  );
  hitsGableGeoFinal.translate(-16.6, 0, 13.6);
  const hitsGableMesh = new THREE.Mesh(hitsGableGeoFinal, weatheredWhiteMat);
  hitsGableMesh.castShadow = true;
  hitsGableMesh.receiveShadow = true;
  hitsRadioGroup.add(hitsGableMesh);

  const hitsRoofEast = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.35, 0.16, hitsMainDepth + 0.5)),
    terracottaRoofMat
  );
  hitsRoofEast.position.set(-14.75, 7.4, hitsMainCenterZ);
  hitsRoofEast.rotation.z = -0.37;
  hitsRoofEast.castShadow = true;
  hitsRoofEast.receiveShadow = true;
  const hitsRoofWest = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.35, 0.16, hitsMainDepth + 0.5)),
    terracottaRoofMat
  );
  hitsRoofWest.position.set(-18.45, 7.4, hitsMainCenterZ);
  hitsRoofWest.rotation.z = 0.37;
  hitsRoofWest.castShadow = true;
  const hitsRoofRidge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.36, 0.24, hitsMainDepth + 0.56)),
    terracottaRoofMat
  );
  hitsRoofRidge.position.set(-16.6, 8.16, hitsMainCenterZ);
  // Clean listplank eave fascia strips
  addBox(hitsRadioGroup, 0.08, 0.12, hitsMainDepth + 0.54, -20.48, 6.64, hitsMainCenterZ, darkAluMat);
  addBox(hitsRadioGroup, 0.08, 0.12, hitsMainDepth + 0.54, -12.72, 6.64, hitsMainCenterZ, darkAluMat);
  hitsRadioGroup.add(hitsRoofEast, hitsRoofWest, hitsRoofRidge);
  group.add(hitsRadioGroup);

  // =========================================================================
  // 7. ZONE C: HITS RADIO TELECOM MAST (MOUNTED CLEANLY ATOP GEDUNG HITS RADIO RIDGE!)
  // =========================================================================
  const skylineGroup = new THREE.Group();
  skylineGroup.name = 'UnikomSkylineTower';
  addBox(skylineGroup, 0.72, 0.24, 0.72, -16.6, 8.2, hitsMainCenterZ, concreteMat, true, true);
  const mastPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.11, 0.22, 10.6, 6)),
    silverAluMat
  );
  mastPole.position.set(-16.6, 13.6, hitsMainCenterZ);
  skylineGroup.add(mastPole);
  group.add(skylineGroup);

  // =========================================================================
  // 8. ZONE D: POS SATPAM + RELOCATED BETUAH DIMENSIONAL PORTAL (PHOTO 1 LEFT)
  // =========================================================================
  const satpamGroup = new THREE.Group();
  satpamGroup.name = 'PosSatpamBuilding';
  // Hollow walk-in compact East-corner Pos Satpam security room (X: -16.8..-13.0, local Z: 17.5..24.8 -> world Z: 24.5..31.8)
  // West wall tucked strictly East of -16.80 so it never peeks through the recessed HITS Radio white facade!
  addBox(satpamGroup, 0.24, 3.25, 7.3, -16.66, 1.625, 21.15, weatheredWhiteMat, true, true);
  addBox(satpamGroup, 0.28, 3.25, 7.3, -13.14, 1.625, 21.15, weatheredWhiteMat, true, true);
  addBox(satpamGroup, 3.8, 3.25, 0.28, -14.9, 1.625, 24.66, weatheredWhiteMat, true, true);
  // Flush white ceiling cap over North vestibule + distinct compact overhanging grey concrete Security roof slab
  addBox(satpamGroup, 3.8, 0.24, 2.7, -14.9, 3.38, 18.85, weatheredWhiteMat, true, true);
  // Compact overhanging grey concrete Security roof slab at East-South corner (x: -16.95..-12.45, local z: 19.95..25.05 -> world z: 27.2..31.8)
  addBox(satpamGroup, 4.5, 0.52, 5.1, -14.7, 3.52, 22.5, weatheredGrayWallMat, true, true);
  addBox(satpamGroup, 4.58, 0.08, 5.18, -14.7, 3.82, 22.5, concreteMat, false, true);
  addBox(satpamGroup, 0.08, 0.2, 4.64, -12.97, 3.16, 22.5, unikomDeepBlueMat);
  addBox(satpamGroup, 0.08, 0.09, 4.64, -12.96, 3.3, 22.5, rustOrangeMat);
  addBox(satpamGroup, 3.9, 0.2, 0.08, -14.9, 3.16, 24.82, unikomDeepBlueMat);
  addBox(satpamGroup, 3.9, 0.09, 0.08, -14.9, 3.3, 24.83, rustOrangeMat);

  // Silver-aluminum framed sliding windows on East wall (staggered X depths -> zero z-fighting)
  addBox(satpamGroup, 0.06, 1.72, 2.86, -12.97, 1.68, 20.0, silverAluMat);
  addBox(satpamGroup, 0.02, 1.54, 2.68, -12.925, 1.68, 20.0, satpamWindowGlassMat);
  addBox(satpamGroup, 0.03, 1.56, 0.06, -12.905, 1.68, 20.0, silverAluMat);
  // Sliding window on South-facing front wall (staggered Z depths -> zero z-fighting)
  addBox(satpamGroup, 2.6, 1.72, 0.06, -15.3, 1.68, 24.83, silverAluMat);
  addBox(satpamGroup, 2.42, 1.54, 0.02, -15.3, 1.68, 24.875, satpamWindowGlassMat);
  addBox(satpamGroup, 0.06, 1.56, 0.03, -15.3, 1.68, 24.895, silverAluMat);

  // Wall speaker/intercom lamp box under roof overhang + blue notice flyer (Photo 1)
  addBox(satpamGroup, 0.42, 0.2, 0.24, -14.2, 3.04, 24.9, darkAluMat);
  addBox(satpamGroup, 0.28, 0.36, 0.04, -12.96, 1.72, 22.8, unikomBlueMat);
  addBox(satpamGroup, 0.24, 0.34, 0.14, -12.94, 1.12, 22.75, weatheredGrayWallMat);

  // Pos Satpam signboard on East fascia
  if (posSatpamSignTex) {
    const plaque = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.05, 0.42, 1.65)),
      trackMat(new THREE.MeshStandardMaterial({ map: posSatpamSignTex, roughness: 0.35 }))
    );
    plaque.position.set(-12.42, 3.52, 22.5);
    satpamGroup.add(plaque);
  }

  // Raised gray tiled walkway apron along East & South side of Pos Satpam
  addBox(satpamGroup, 1.45, 0.06, 7.9, -12.3, 0.03, 21.2, satpamTileMat, false, true);

  // Two rust-orange rope bollards just North of Pos Satpam (Photo 1 detail)
  for (const bz of [15.5, 16.35]) {
    const post = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 0.92, 10)),
      rustOrangeMat
    );
    post.position.set(-13.7, 0.46, bz);
    post.castShadow = true;
    satpamGroup.add(post);
  }
  addBox(satpamGroup, 0.03, 0.03, 0.88, -13.7, 0.72, 15.92, cableMat);

  // Iconic blue rooftop water tank (toren biru) visible behind Pos Satpam flat roof (Photo 8)
  const waterTank = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.68, 0.72, 1.48, 16)),
    waterTankBlueMat
  );
  waterTank.position.set(-14.6, 4.54, 22.5);
  waterTank.castShadow = true;
  satpamGroup.add(waterTank);
  // Tall palm with drooping dried brown lower fronds at terracotta annex corner (clear of PosSatpam roof & HITS UNIKOM East wall)
  const cornerPalm = new THREE.Group();
  cornerPalm.position.set(-16.1, 0, 25.6);
  const cpTrunk = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.18, 0.26, 6.2, 10)),
    palmBarkMat
  );
  cpTrunk.position.y = 3.1;
  cpTrunk.castShadow = true;
  cornerPalm.add(cpTrunk);
  for (let f = 0; f < 9; f += 1) {
    const ang = (f / 9) * Math.PI * 2;
    const frond = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.38, 0.05, 2.55)),
      f % 2 === 0 ? leafMidMat : leafSunMat
    );
    frond.position.set(Math.sin(ang) * 1.15, 6.05, Math.cos(ang) * 1.15);
    frond.rotation.y = ang;
    frond.rotation.x = 0.26;
    cornerPalm.add(frond);
  }
  // Drooping dried brown fronds hugging upper trunk (exact Photo 1 detail)
  for (let d = 0; d < 4; d += 1) {
    const ang = d * 1.55 + 0.3;
    const dryFrond = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 1.75, 0.12)),
      dryPalmMat
    );
    dryFrond.position.set(Math.sin(ang) * 0.24, 4.75, Math.cos(ang) * 0.24);
    dryFrond.rotation.y = ang;
    dryFrond.rotation.z = 0.14;
    cornerPalm.add(dryFrond);
  }
  satpamGroup.add(cornerPalm);

  // Image 3 Real-Life Widened Corridor Landmarks:
  // 1) Row of green & blue plastic campus waiting chairs along Terracotta Annex South veranda
  const chairGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.52 }));
  const chairBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.52 }));
  const waitingBenchXs = [-16.2, -15.6, -15.0];
  waitingBenchXs.forEach((cx, idx) => {
    const cMat = idx === 1 || idx === 2 ? chairBlueMat : chairGreenMat;
    addBox(satpamGroup, 0.48, 0.06, 0.44, cx, 0.45, 24.45, cMat, true, true);
    addBox(satpamGroup, 0.48, 0.46, 0.06, cx, 0.68, 24.24, cMat, true, true);
    addBox(satpamGroup, 0.05, 0.44, 0.36, cx, 0.22, 24.45, darkAluMat);
  });
  // Small blue utility bucket beside the corner pillar (Image 3 bottom-left detail!)
  const bucket = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.16, 0.12, 0.34, 10)),
    chairBlueMat
  );
  bucket.position.set(-16.5, 0.17, 24.5);
  satpamGroup.add(bucket);

  // 2) Iconic White 2-Leg Metal Signboard: "UNIVERSITAS KOMPUTER INDONESIA — BEBAS NARKOBA" (Image 3 center!)
  const narkobaSignGroup = new THREE.Group();
  narkobaSignGroup.name = 'UnikomBebasNarkobaSign';
  narkobaSignGroup.position.set(-16.15, 0, 27.5);
  for (const lz of [-1.08, 1.08]) {
    addBox(narkobaSignGroup, 0.075, 2.9, 0.075, 0, 1.45, lz, weatheredWhiteMat, true, true);
  }
  addBox(narkobaSignGroup, 0.09, 1.48, 2.28, 0, 2.2, 0, weatheredWhiteMat, true, true);

  const narkobaTex = (() => {
    const c = safeMakeCanvas(768, 480);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#ece9e1';
    ctx.fillRect(0, 0, 768, 480);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 748, 460);
    // Top-left blue UNIKOM crest & top-right circular emblem
    ctx.fillStyle = '#0b4da2';
    ctx.beginPath();
    ctx.arc(92, 82, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(92, 82, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(676, 82, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(676, 82, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1f2937';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 42px sans-serif';
    ctx.fillText('UNIVERSITAS KOMPUTER INDONESIA', 384, 185);
    ctx.font = '800 36px sans-serif';
    ctx.fillText('BERKOMITMEN MENCIPTAKAN LINGKUNGAN', 384, 255);
    ctx.font = '900 54px sans-serif';
    ctx.fillText('BEBAS', 278, 342);
    ctx.fillStyle = '#dc2626';
    ctx.fillText('NARKOBA', 486, 342);
    const tex = trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();
  const narkobaFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: narkobaTex ?? undefined,
      roughness: 0.62,
    })
  );
  const narkobaFaceW = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.18, 1.38)), narkobaFaceMat);
  narkobaFaceW.position.set(-0.052, 2.2, 0);
  narkobaFaceW.rotation.y = -Math.PI / 2;
  const narkobaFaceE = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.18, 1.38)), narkobaFaceMat);
  narkobaFaceE.position.set(0.052, 2.2, 0);
  narkobaFaceE.rotation.y = Math.PI / 2;
  narkobaSignGroup.add(narkobaFaceW, narkobaFaceE);
  satpamGroup.add(narkobaSignGroup);

  // 3) Shady tree trunk hugging the shifted South retaining edge behind the BEBAS NARKOBA sign (Image 3 right!)
  const corrTree = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.32, 5.4, 10)),
    palmBarkMat
  );
  corrTree.position.set(-19.1, 2.7, 29.1);
  corrTree.castShadow = true;
  satpamGroup.add(corrTree);

  southZoneGroup.add(satpamGroup);

  // RELOCATED BETUAH DIMENSIONAL PORTAL RIGHT BESIDE POS SATPAM
  const portalArchGroup = new THREE.Group();
  portalArchGroup.name = 'PosSatpamBetuahGate';
  const pxPortal = POS_SATPAM_PORTAL_POSE.x;
  const pzPortal = POS_SATPAM_PORTAL_POSE.z;

  // Sleek dark-steel & UNIKOM-blue campus exit archway flanking the volumetric portal
  addBox(portalArchGroup, 0.24, 2.72, 0.36, pxPortal - 0.96, 1.36, pzPortal, darkAluMat, true, true);
  addBox(portalArchGroup, 0.24, 2.72, 0.36, pxPortal + 0.96, 1.36, pzPortal, darkAluMat, true, true);
  addBox(portalArchGroup, 2.26, 0.32, 0.42, pxPortal, 2.76, pzPortal, unikomDeepBlueMat, true, true);
  addBox(portalArchGroup, 2.18, 0.07, 0.48, pxPortal, 0.035, pzPortal, concreteMat, false, true);
  // Slim rear panel directly behind portal so South & East stay completely open to the car parking lot
  addBox(portalArchGroup, 2.12, 2.66, 0.12, pxPortal, 1.35, pzPortal + 0.52, darkAluMat, true, true);

  if (satpamGateSignTex) {
    const gateSign = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.14, 0.52, 0.06)),
      trackMat(new THREE.MeshStandardMaterial({ map: satpamGateSignTex, roughness: 0.32 }))
    );
    gateSign.position.set(pxPortal, 3.16, pzPortal - 0.14);
    gateSign.rotation.y = Math.PI;
    portalArchGroup.add(gateSign);
    // Double-sided readability
    const gateSignFront = gateSign.clone();
    gateSignFront.position.set(pxPortal, 3.16, pzPortal - 0.18);
    gateSignFront.rotation.y = 0;
    portalArchGroup.add(gateSignFront);
  }

  const betuahPortal = createRealisticPortal({
    variant: 'BETUAH_DOORWAY',
    width: 1.54,
    height: 2.38,
    facingZ: -1,
    includeFloorCaustics: true,
    includePointLight: false,
    name: 'LabBetuahDoorPortal',
  });
  betuahPortal.group.position.set(pxPortal, 1.24, pzPortal);
  betuahPortal.group.visible = true;
  portalArchGroup.add(betuahPortal.group);

  const labExitPortalHitbox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.75, 2.55, 0.72)),
    hitboxMat
  );
  labExitPortalHitbox.name = 'LabExitPortalHitbox';
  labExitPortalHitbox.position.set(pxPortal, 1.28, pzPortal);
  registerInteractable(labExitPortalHitbox, 'LAB_EXIT_PORTAL');
  portalArchGroup.add(labExitPortalHitbox);
  group.add(portalArchGroup);

  // =========================================================================
  // 9. ZONE E: TREE-RING CONCRETE BENCHES, BOLLARD, CABLES & BACK-EAST WALL
  // =========================================================================
  const benchesGroup = new THREE.Group();
  benchesGroup.name = 'CourtyardBenches';

  const addTreeRingBench = (cx: number, cz: number, outerSize: number) => {
    const bg = new THREE.Group();
    bg.position.set(cx, getCourtyardGroundY(cx, cz + S), cz);
    const half = outerSize / 2;
    const seatW = 0.36;
    const seatY = 0.46;
    // 4 concrete slab seats forming square ring around tree trunk
    addBox(bg, outerSize, 0.1, seatW, 0, seatY, -half + seatW / 2, weatheredBenchMat, true, true);
    addBox(bg, outerSize, 0.1, seatW, 0, seatY, half - seatW / 2, weatheredBenchMat, true, true);
    addBox(
      bg,
      seatW,
      0.1,
      outerSize - seatW * 2,
      -half + seatW / 2,
      seatY,
      0,
      weatheredBenchMat,
      true,
      true
    );
    addBox(
      bg,
      seatW,
      0.1,
      outerSize - seatW * 2,
      half - seatW / 2,
      seatY,
      0,
      weatheredBenchMat,
      true,
      true
    );
    // 8 sturdy concrete support legs
    const legOff = half - 0.22;
    for (const [lx, lz] of [
      [-legOff, -legOff],
      [legOff, -legOff],
      [-legOff, legOff],
      [legOff, legOff],
      [0, -legOff],
      [0, legOff],
      [-legOff, 0],
      [legOff, 0],
    ]) {
      addBox(bg, 0.18, 0.42, 0.18, lx, 0.21, lz, concreteMat, true, true);
    }
    // Earth bed inside the square ring
    addBox(bg, outerSize - seatW * 2, 0.08, outerSize - seatW * 2, 0, 0.04, 0, mossCurbMat, false, true);
    benchesGroup.add(bg);
  };

  // 3 LUAR LAB tree-ring benches (denah 2+1 triangle) + 1 LAPANG PARKIR tree-ring bench directly below WC
  addTreeRingBench(4.6, 14.8 - S, 2.2);
  addTreeRingBench(4.6, 26.2 - S, 2.2);
  addTreeRingBench(-5.2, 19.0 - S, 2.2);
  // Single LAPANG PARKIR tree-ring concrete bench directly below WC & yellow Pembatas Parkir
  addTreeRingBench(11.4, 45.4 + R, 2.05);

  // Black trash sack + blue bucket next to West LUAR LAB tree-ring bench
  const trashSack = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.28, 1)), trashBagMat);
  trashSack.scale.set(1.0, 1.15, 0.9);
  trashSack.position.set(-4.4, 0.26, 19.4 - S);
  trashSack.castShadow = true;
  benchesGroup.add(trashSack);

  const blueBucket = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.11, 0.28, 12)),
    unikomBlueMat
  );
  blueBucket.position.set(-3.95, 0.14, 19.1 - S);
  benchesGroup.add(blueBucket);

  // Concrete Bench #5 beside Hero Leaning Mossy Tree along far West Upper Plaza edge (keeps LAPANG PARKIR center open!)
  addBox(
    benchesGroup,
    2.05,
    0.11,
    0.72,
    -21.8,
    COURTYARD_UPPER_Y + 0.48,
    44.0 + KZ,
    weatheredBenchMat,
    true,
    true
  );
  addBox(
    benchesGroup,
    0.2,
    0.44,
    0.62,
    -22.55,
    COURTYARD_UPPER_Y + 0.22,
    44.0 + KZ,
    concreteMat,
    true,
    true
  );
  addBox(
    benchesGroup,
    0.2,
    0.44,
    0.62,
    -21.05,
    COURTYARD_UPPER_Y + 0.22,
    44.0 + KZ,
    concreteMat,
    true,
    true
  );
  addBox(
    benchesGroup,
    0.24,
    0.56,
    0.24,
    -20.5,
    COURTYARD_UPPER_Y + 0.28,
    43.2 + KZ,
    weatheredBenchMat,
    true,
    true
  );

  // Weathered concrete bollard post (Photo 1 center-right)
  addBox(benchesGroup, 0.56, 0.24, 0.56, -1.6, 0.12, 19.2, concreteMat, true, true);
  const bollardShaft = addBox(
    benchesGroup,
    0.24,
    1.18,
    0.24,
    -1.6,
    0.72,
    19.2,
    weatheredBenchMat,
    true,
    true
  );
  bollardShaft.rotation.z = -0.06;
  southZoneGroup.add(benchesGroup);

  // Overhead sagging black utility cables across courtyard (anchored cleanly to updated trees & Gedung Hits Radio)
  const addSaggingCable = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    sag: number
  ) => {
    const mid = p0.clone().lerp(p1, 0.5);
    mid.y -= sag;
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
    const tube = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 14, 0.014, 5, false)), cableMat);
    lowQualityOptionalGroup.add(tube);
  };
  addSaggingCable(new THREE.Vector3(-12.9, 4.6, 18.2), new THREE.Vector3(4.6, 4.9, 14.8), 0.72);
  addSaggingCable(new THREE.Vector3(-12.9, 4.4, 18.4), new THREE.Vector3(-1.5, 3.25 + LAB_FLOOR_Y, 10.6), 0.65);
  addSaggingCable(new THREE.Vector3(-5.2, 4.8, 19.0), new THREE.Vector3(8.8, 5.1, 23.2 + S), 0.65);
  addSaggingCable(new THREE.Vector3(3.0, 3.25 + LAB_FLOOR_Y, 10.6), new THREE.Vector3(4.6, 4.9, 26.2), 0.62);

  // Continuous East TEMBOK perimeter wall running from Lab East corner (z = 7.4) straight to top of Tanjakan (x = 20.6, z = 33.75)
  const backEastGroup = new THREE.Group();
  backEastGroup.name = 'BackEastCampusWall';
  const tembokMinZ = 7.4;
  const tembokMaxZ = COURTYARD_SOUTH_RAMP_MAX_Z + 0.15;
  const tembokLen = tembokMaxZ - tembokMinZ;
  const tembokCenterZ = (tembokMinZ + tembokMaxZ) * 0.5;
  // North connector wall bridging Lab East shell (x = 10.2) seamlessly to shifted TEMBOK (x = 20.75)
  addBox(backEastGroup, 10.6, 2.55, 0.3, 15.45, 1.275, 7.55, weatheredGrayWallMat, true, true);
  addBox(backEastGroup, 10.7, 0.14, 0.38, 15.45, 2.62, 7.55, concreteMat);
  // Straight continuous East TEMBOK wall along x = 20.6 (directly hugging East edge of Tanjakan)
  addBox(backEastGroup, 0.32, 2.55, tembokLen, 20.6, 1.275, tembokCenterZ, weatheredGrayWallMat, true, true);
  addBox(backEastGroup, 0.38, 0.14, tembokLen + 0.1, 20.6, 2.62, tembokCenterZ, concreteMat);
  addBox(backEastGroup, 0.34, 0.42, tembokLen + 0.04, 20.58, 0.22, tembokCenterZ, unikomBlueMat);
  // Older 2-story weathered gray backdrop annex rising behind Lab East & TEMBOK (zero sky void)
  addBox(backEastGroup, 17.6 + E, 6.8, 4.6, 19.0 + E * 0.5, 3.4, 5.2, weatheredGrayWallMat, true, true);
  addBox(backEastGroup, 17.9 + E, 0.24, 5.0, 19.0 + E * 0.5, 6.9, 5.2, darkPlinthMat);
  for (const ax of [12.4, 15.2, 18.0, 20.8, 23.6]) {
    addBox(backEastGroup, 1.5, 1.15, 0.08, ax, 4.8, 7.52, darkAluMat);
    addBox(backEastGroup, 1.38, 1.02, 0.04, ax, 4.8, 7.55, darkWindowGlassMat);
  }
  // Background weathered gray perimeter backdrop behind shifted East TEMBOK & Banyan tree
  addBox(backEastGroup, 0.4, 6.4, tembokLen + 2.0, 25.4 + E, 3.2, tembokCenterZ, weatheredGrayWallMat, false, true);
  // Green plastic trash bin + black garbage bags neatly tucked beside shifted TEMBOK
  const greenBin = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.2, 0.72, 12)),
    trashGreenMat
  );
  greenBin.position.set(19.95, 0.36, 9.8);
  greenBin.castShadow = true;
  backEastGroup.add(greenBin);
  const backSack = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.26, 1)), trashBagMat);
  backSack.position.set(19.95, 0.22, 10.35);
  backEastGroup.add(backSack);
  group.add(backEastGroup);

  // =========================================================================
  // 10. ZONE F: UPGRADED 2-STORY UNIKOM WHITE-BLUE BUILDING (KELAS), SKYBRIDGE STAIRS & RESTROOM WING (WC)
  // Perched atop the Upper Plaza elevation (y = COURTYARD_UPPER_Y = 1.18m) starting flush at the top of Tanjakan (+EWZ)!
  // Shifted +E East to open a roomy empty central motorcycle aisle between the left scooter row & classroom wing.
  // =========================================================================
  const unikomBldgGroup = new THREE.Group();
  unikomBldgGroup.name = 'UnikomTwoStoryBuilding';
  unikomBldgGroup.position.set(E, COURTYARD_UPPER_Y, EWZ);
  // Solid concrete foundation plinth reaching down to y = 0 beneath the upper terrace (starts flush at localZ = 11.6 -> worldZ = 33.6)
  addBox(
    unikomBldgGroup,
    10.6 + E,
    COURTYARD_UPPER_Y,
    30.4,
    22.4 - E * 0.5,
    -COURTYARD_UPPER_Y * 0.5,
    26.8,
    weatheredGrayWallMat,
    false,
    true
  );
  // Raised +0.16m concrete terrace split so the Tanjakan top landing (worldX: 15.8..20.4, localZ: 11.6..14.8) stays flat at y = 1.18m!
  // 1) East strip directly under KELAS, stairs & WC (worldX: 20.4..27.6 + E, localZ: 11.6..42.0)
  addBox(unikomBldgGroup, 7.2 + E, 0.16, 30.4, 24.0 - E * 0.5, 0.08, 26.8, concreteMat, false, true);
  // 2) Central aisle & WC front terrace strip starting right past the 3.2m flat landing (worldX: 17.2..20.4, localZ: 14.8..42.0)
  addBox(unikomBldgGroup, 3.2, 0.16, 27.2, 18.8 - E, 0.08, 28.4, concreteMat, false, true);

  // Short low white-and-UNIKOM-blue North wing wall bridging shifted TEMBOK (x = 20.6) cleanly to flush L1/L2 wing (localX = 21.8)
  addBox(unikomBldgGroup, 4.0, 0.92, 0.34, 19.85, 0.46, 11.65, weatheredWhiteMat, true, true);
  addBox(unikomBldgGroup, 4.04, 0.36, 0.36, 19.85, 0.2, 11.65, unikomBlueMat);

  // NORTH WING (Z: 11.6 .. 22.4): L1 & L2 flush-aligned UNIKOM wing (no freestanding pillars or L2 glass)
  // L1 interior back wall aligned flush with L2 wall line (localX: 21.8..27.2)
  addBox(unikomBldgGroup, 5.4, 3.45, 10.8, 24.5, 1.88, 17.0, weatheredWhiteMat, true, true);
  addBox(unikomBldgGroup, 0.06, 0.56, 10.8, 21.77, 0.44, 17.0, unikomBlueMat);
  // L2 North Wing is now a hollow, sunlit, enterable Classroom / Sekretariat Legislatif UNIKOM
  // built by buildCourtyardExpansions() directly at the exact flush footprint (localX: 21.8..27.2, localZ: 11.6..22.4)!
  // Translucent sky-blue polycarbonate canopy overhang above L2 facade (Photo 9 detail!)
  const l2PolyCanopy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.45, 0.06, 9.8)),
    polyBlueCanopyMat
  );
  l2PolyCanopy.position.set(21.15, 6.26, 17.0);
  l2PolyCanopy.rotation.z = 0.22;
  unikomBldgGroup.add(l2PolyCanopy);

  // Dark-framed horizontal classroom windows recessed inside L1 colonnade (L2 has real transparent glass windows)
  for (const wz of [13.5, 16.4, 19.6]) {
    addBox(unikomBldgGroup, 0.06, 1.5, 2.25, 21.77, 1.88, wz, darkAluMat);
    addBox(unikomBldgGroup, 0.02, 1.36, 2.1, 21.725, 1.88, wz, darkWindowGlassMat);
    addBox(unikomBldgGroup, 0.04, 1.38, 0.06, 21.705, 1.88, wz, darkAluMat);
  }

  // CENTER STAIRCASE + OPEN-AIR SKYBRIDGE & WIDE GROUND BREEZEWAY (Z: 22.4 .. 29.5, Photos 6 & 11!)
  // 15 cream-tiled concrete steps with contrasting risers & anti-slip nosing climbing East into open L2 stairwell (z = 22.92..24.78)
  const stairStepCount = 15;
  const stairMinX = 18.8;
  const stairMaxX = 21.55;
  const stairBaseY = 0.16;
  const stairTopY = 3.79;
  const stepRun = (stairMaxX - stairMinX) / stairStepCount;
  const stepRise = (stairTopY - stairBaseY) / stairStepCount;
  for (let i = 0; i < stairStepCount; i += 1) {
    const stepFrontX = stairMinX + i * stepRun;
    const stepTopY = stairBaseY + (i + 1) * stepRise;
    // Recessed concrete riser/body
    addBox(
      unikomBldgGroup,
      stepRun + 0.04,
      stepRise + 0.02,
      1.72,
      stepFrontX + stepRun * 0.5 + 0.02,
      stepTopY - stepRise * 0.5 - 0.01,
      23.85,
      stairRiserMat,
      true,
      true
    );
    // Overhanging cream ceramic tread cap
    addBox(
      unikomBldgGroup,
      stepRun + 0.055,
      0.036,
      1.72,
      stepFrontX + stepRun * 0.5 + 0.005,
      stepTopY - 0.018,
      23.85,
      stairTileMat,
      true,
      true
    );
    // Crisp dark-charcoal anti-slip nosing strip
    addBox(
      unikomBldgGroup,
      0.032,
      0.018,
      1.72,
      stepFrontX - 0.012,
      stepTopY - 0.009,
      23.85,
      darkAluMat,
      false,
      true
    );
  }
  // Sloped underside structural soffit tucked cleanly beneath the risers
  const stairSpanX = stairMaxX - stairMinX;
  const stairSpanY = stairTopY - stairBaseY;
  const stairSlopeAngle = Math.atan2(stairSpanY, stairSpanX);
  const stairHyp = Math.hypot(stairSpanX, stairSpanY);
  const stairSoffit = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(stairHyp - 0.16, 0.16, 1.74)),
    concreteMat
  );
  stairSoffit.position.set(20.28, 1.84, 23.85);
  stairSoffit.rotation.z = stairSlopeAngle;
  stairSoffit.castShadow = true;
  stairSoffit.receiveShadow = true;
  unikomBldgGroup.add(stairSoffit);

  // Crisp UNIKOM-blue sloped concrete stair side parapets & flush bottom/top posts (Photos 6 & 11)
  const stairStringerGeo = trackGeo(new THREE.BoxGeometry(stairHyp - 0.18, 0.66, 0.14));
  for (const sz of [22.92, 24.78]) {
    const stringer = new THREE.Mesh(stairStringerGeo, unikomBlueMat);
    stringer.position.set(20.16, 2.26, sz);
    stringer.rotation.z = stairSlopeAngle;
    stringer.castShadow = true;
    stringer.receiveShadow = true;
    unikomBldgGroup.add(stringer);
    addBox(unikomBldgGroup, 0.18, 0.8, 0.14, 18.82, 0.56, sz, unikomBlueMat, true, true);
    addBox(unikomBldgGroup, 0.18, 0.84, 0.14, 21.56, 4.18, sz, unikomBlueMat, true, true);
  }
  // Split L2 skybridge deck slab cleanly around the open stairwell cutout (localX: 18.8..21.55, localZ: 22.92..24.78)
  addBox(unikomBldgGroup, 4.15, 0.34, 4.7, 22.925, 3.62, 27.15, weatheredWhiteMat, true, true);
  addBox(unikomBldgGroup, 3.45, 0.34, 2.4, 23.275, 3.62, 23.6, weatheredWhiteMat, true, true);
  addBox(unikomBldgGroup, 0.18, 0.86, 4.7, 20.88, 4.2, 27.15, unikomBlueMat, true, true);
  // U-shaped Pasca Sarjana UNIKOM / Sekretariat Legislatif L1 footprint strictly under L2 Wings + open sunlit atrium
  const pascaWingGroup = new THREE.Group();
  pascaWingGroup.name = 'PascaSarjanaCourtyardWing';
  // L1 Left Rear Wing (localX: 27.2..33.4 -> worldX: 29.8..36.0, localZ: 11.6..22.4 -> worldZ: 33.6..44.4)
  addBox(pascaWingGroup, 6.2, 3.62, 10.8, 30.3, 1.81, 17.0, weatheredWhiteMat, false, true);
  addBox(pascaWingGroup, 6.3, 0.24, 10.9, 30.3, 3.62, 17.0, weatheredGrayWallMat, false, true);
  for (const wx of [29.2, 31.8]) {
    addBox(pascaWingGroup, 1.8, 1.48, 0.06, wx, 1.88, 22.42, darkAluMat);
    addBox(pascaWingGroup, 1.65, 1.34, 0.02, wx, 1.88, 22.46, darkWindowGlassMat);
  }
  // L1 Right Rear Wing (localX: 27.2..42.6 -> worldX: 29.8..45.2, localZ: 29.5..40.6 -> worldZ: 51.5..62.6)
  addBox(pascaWingGroup, 15.4, 3.62, 11.1, 34.9, 1.81, 35.05, weatheredWhiteMat, false, true);
  addBox(pascaWingGroup, 15.5, 0.24, 11.2, 34.9, 3.62, 35.05, weatheredGrayWallMat, false, true);
  for (const wx of [30.2, 34.9, 39.6]) {
    addBox(pascaWingGroup, 2.1, 1.48, 0.06, wx, 1.88, 29.48, darkAluMat);
    addBox(pascaWingGroup, 1.95, 1.34, 0.02, wx, 1.88, 29.44, darkWindowGlassMat);
  }
  // Open-air sunlit inner courtyard floor, mossy square tree planter & slim East L1 garden perimeter wall
  addBox(pascaWingGroup, 15.4, 0.14, 7.1, 34.9, 0.12, 25.95, concreteMat, false, true);
  addBox(pascaWingGroup, 3.0, 0.28, 3.0, 32.0, 0.28, 26.0, mossCurbMat, false, true);
  addBox(pascaWingGroup, 0.36, 3.0, 7.1, 42.42, 1.5, 25.95, weatheredWhiteMat, false, true);
  unikomBldgGroup.add(pascaWingGroup);
  // Weathered orange traffic cone standing at the breezeway entrance (Photos 5 & 6)
  const makeTrafficCone = (parent: THREE.Object3D, cx: number, cy: number, cz: number) => {
    addBox(parent, 0.36, 0.05, 0.36, cx, cy + 0.025, cz, darkAluMat, true, true);
    const cone = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.14, 0.62, 10)),
      trafficConeMat
    );
    cone.position.set(cx, cy + 0.36, cz);
    cone.castShadow = true;
    parent.add(cone);
    const collar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.072, 0.095, 0.11, 10)),
      stairTileMat
    );
    collar.position.set(cx, cy + 0.44, cz);
    parent.add(collar);
  };
  makeTrafficCone(unikomBldgGroup, 15.85 - E, 0.015, 26.85);

  // SOUTH RESTROOM / TOILET ANNEX (Z: 29.5 .. 39.2, 4 interactive hinged WC stalls!)
  const restroomGroup = new THREE.Group();
  restroomGroup.name = 'UnikomRestroomWing';
  const wcDoorPivots: THREE.Group[] = [];
  const wcDoorAngles = [0, 0, 0, 0];

  // Procedural crisp bathroom floor ceramic tile texture
  let wcTileTex: THREE.CanvasTexture | null = null;
  const wcTileC = safeMakeCanvas(128, 128);
  if (wcTileC) {
    const { canvas, ctx } = wcTileC;
    ctx.fillStyle = '#dce7ee';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#9db4c4';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, 61, 61);
    ctx.strokeRect(65.5, 1.5, 61, 61);
    ctx.strokeRect(1.5, 65.5, 61, 61);
    ctx.strokeRect(65.5, 65.5, 61, 61);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(4, 4, 56, 56);
    ctx.fillRect(68, 68, 56, 56);
    wcTileTex = trackTex(toCanvasTexture(canvas, 6, 12, false));
  }

  const wcFloorMat = trackMat(
    polishedFloor({
      color: wcTileTex ? 0xffffff : 0xdce7ee,
      map: wcTileTex ?? undefined,
      roughness: 0.42,
    })
  );
  const wcWallTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6f1f8,
      roughness: 0.28,
      metalness: 0.08,
    })
  );
  const wcUpperWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f7fa,
      roughness: 0.78,
      metalness: 0.02,
    })
  );
  const wcCeramicMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfafcff,
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    })
  );
  const wcWaterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.78,
    })
  );
  const wcTubTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      roughness: 0.26,
      metalness: 0.08,
    })
  );
  const wcGayungBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.32,
    })
  );
  const wcGayungRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      roughness: 0.32,
    })
  );
  const wcChromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.9,
    })
  );
  const wcLampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff8e1,
      emissiveIntensity: 1.45,
      roughness: 0.2,
    })
  );
  const wcDoorHitboxMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );

  // Structural L1 shell capping above all 4 ground-floor WC stalls (leaves L2 Right TERAS & L2 WC open above y = 3.79)
  // 1) L1 ceiling fascia band above WC doorways (y: 2.78 .. 3.62)
  addBox(restroomGroup, 7.0, 0.84, 9.7, 23.7, 3.2, 34.35, weatheredWhiteMat, true, true);
  // 2) Solid East back core behind stalls (x: 22.88 .. 27.2, y: 0.16 .. 2.78)
  addBox(restroomGroup, 4.32, 2.62, 9.7, 25.04, 1.47, 34.35, weatheredWhiteMat, true, true);
  // 3) Solid North end block (z: 29.5 .. 30.22) & South end block reaching cleanly into South concrete wall (local z = 42.0 -> southZone 57.0)
  const wcSouthEndLen = Math.max(3.02, 42.0 - 36.18);
  const wcSouthBackExtra = Math.max(0.5, 42.0 - 39.2);
  addBox(restroomGroup, 2.68, 2.62, 0.72, 21.54, 1.47, 29.86, weatheredWhiteMat, true, true);
  addBox(restroomGroup, 0.08, 0.56, 0.74, 20.16, 0.44, 29.86, unikomBlueMat);
  addBox(restroomGroup, 2.68, 2.62, wcSouthEndLen, 21.54, 1.47, 36.18 + wcSouthEndLen * 0.5, weatheredWhiteMat, true, true);
  addBox(restroomGroup, 0.08, 0.56, wcSouthEndLen + 0.02, 20.16, 0.44, 36.18 + wcSouthEndLen * 0.5, unikomBlueMat);
  // Extend L1 ceiling trim cleanly over the extended South-East wall
  addBox(restroomGroup, 7.0, 0.84, wcSouthBackExtra, 23.7, 3.2, 39.2 + wcSouthBackExtra * 0.5, weatheredWhiteMat, true, true);
  addBox(restroomGroup, 4.32, 2.62, wcSouthBackExtra, 25.04, 1.47, 39.2 + wcSouthBackExtra * 0.5, weatheredWhiteMat, true, true);

  // 4) Front West wall lintel header above doorways (y: 2.46 .. 2.78) & 5 solid vertical piers between doors
  addBox(restroomGroup, 0.16, 0.32, 5.98, 20.2, 2.62, 33.2, weatheredWhiteMat, true, true);
  const frontPierSpans: readonly [number, number][] = [
    [30.22, 30.4],
    [31.3, 31.7],
    [32.6, 33.8],
    [34.7, 35.1],
    [36.0, 36.18],
  ];
  for (const [zMin, zMax] of frontPierSpans) {
    const len = zMax - zMin;
    const zMid = (zMin + zMax) * 0.5;
    addBox(restroomGroup, 0.16, 2.3, len, 20.2, 1.31, zMid, weatheredWhiteMat, true, true);
    addBox(restroomGroup, 0.06, 0.56, len + 0.01, 20.11, 0.44, zMid, unikomBlueMat);
  }

  // 5) Interior stall ceramic floor, ceiling slab & 3 partition walls (z = 31.50, 33.20, 34.90)
  addBox(restroomGroup, 2.74, 0.03, 6.02, 21.54, 0.175, 33.2, wcFloorMat, false, true);
  addBox(restroomGroup, 2.76, 0.08, 6.02, 21.55, 2.76, 33.2, wcUpperWallMat, false, false);
  for (const divZ of [31.5, 33.2, 34.9]) {
    addBox(restroomGroup, 2.68, 2.6, 0.08, 21.54, 1.46, divZ, wcUpperWallMat, false, true);
    addBox(restroomGroup, 2.66, 1.44, 0.095, 21.54, 0.9, divZ, wcWallTileMat, false, true);
  }
  // Glossy ceramic dado on interior East back wall & North/South inner walls
  addBox(restroomGroup, 0.04, 1.44, 5.96, 22.86, 0.9, 33.2, wcWallTileMat, false, true);
  addBox(restroomGroup, 2.66, 1.44, 0.04, 21.54, 0.9, 30.24, wcWallTileMat, false, true);
  addBox(restroomGroup, 2.66, 1.44, 0.04, 21.54, 0.9, 36.16, wcWallTileMat, false, true);

  // Subtle shared interior fill light illuminating all 4 WC stalls cleanly when opened
  // Mounted on root group (outside kampusInnerGroup) so culling Kampus Dago never mutates NUM_POINT_LIGHTS!
  const wcInteriorLight = new THREE.PointLight(0xfff6e5, 1.35, 7.5, 1.8);
  wcInteriorLight.position.set(21.6 + E, COURTYARD_UPPER_Y + 2.45, 33.2 + S + EWZ);
  group.add(wcInteriorLight);

  // Thin translucent mint-blue corrugated roof canopy overhanging the 4 restroom doors (Photo 5!)
  const wcCanopy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.35, 0.06, 8.8)),
    mintCanopyMat
  );
  wcCanopy.position.set(19.55, 2.98, 33.8);
  wcCanopy.rotation.z = 0.12;
  restroomGroup.add(wcCanopy);

  // 6) Build all 4 hinged WC doors + realistic toilet / bak mandi interiors!
  for (const stall of COURTYARD_WC_STALLS) {
    const dz = stall.doorZ - S - EWZ;
    const localMinZ = stall.minZ - S - EWZ;
    const localMaxZ = stall.maxZ - S - EWZ;
    const stallCenterZ = (localMinZ + localMaxZ) * 0.5;
    const doorW = stall.doorHalfWidth * 2 - 0.03; // 0.87m leaf inside 0.90m frame
    const doorH = 2.26;

    // Dark aluminum door jamb frame (North jamb, South jamb, top lintel)
    addBox(restroomGroup, 0.18, 2.32, 0.035, 20.19, 1.32, dz - stall.doorHalfWidth + 0.015, darkAluMat);
    addBox(restroomGroup, 0.18, 2.32, 0.035, 20.19, 1.32, dz + stall.doorHalfWidth - 0.015, darkAluMat);
    addBox(restroomGroup, 0.18, 0.04, stall.doorHalfWidth * 2, 20.19, 2.46, dz, darkAluMat);

    // Hinged door pivot at North jamb (rotates +Y inward East into the WC stall!)
    const doorPivot = new THREE.Group();
    doorPivot.name = `CourtyardWcDoorPivot-${stall.index}`;
    doorPivot.position.set(stall.doorX - E, 0.185, dz - doorW * 0.5);

    // Main dark charcoal door leaf
    addBox(doorPivot, 0.045, doorH, doorW, 0, doorH * 0.5, doorW * 0.5, restroomDoorMat, true, true);
    // Lower bathroom ventilation louver slats
    for (let lv = 0; lv < 4; lv += 1) {
      addBox(doorPivot, 0.056, 0.022, 0.44, 0, 0.28 + lv * 0.06, doorW * 0.5, darkAluMat);
    }
    // Chrome lever handle + interior deadbolt latch on BOTH outside & inside faces
    const handleZ = doorW - 0.12;
    addBox(doorPivot, 0.12, 0.032, 0.032, 0, 1.02, handleZ, wcChromeMat);
    addBox(doorPivot, 0.022, 0.026, 0.12, -0.058, 1.02, handleZ - 0.045, wcChromeMat);
    addBox(doorPivot, 0.022, 0.026, 0.12, 0.058, 1.02, handleZ - 0.045, wcChromeMat);
    addBox(doorPivot, 0.026, 0.055, 0.04, 0.038, 1.14, handleZ, wcChromeMat);
    // Exterior blue (WC Pria) / gold (WC Wanita) icon plaque
    addBox(
      doorPivot,
      0.02,
      0.16,
      0.13,
      -0.03,
      1.92,
      doorW * 0.5,
      stall.gender === 'MALE' ? unikomBlueMat : yellowPaintMat
    );

    // Clickable / E-interactable hitbox bound to the hinged door leaf (works open or closed!)
    const doorPart = `COURTYARD_WC_DOOR_${stall.index}` as InteractablePart;
    const doorHitbox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.24, doorH, doorW)),
      wcDoorHitboxMat
    );
    doorHitbox.name = `CourtyardWcDoorHitbox-${stall.index}`;
    doorHitbox.position.set(0, doorH * 0.5, doorW * 0.5);
    doorHitbox.userData.part = doorPart;
    doorHitbox.userData.wcIndex = stall.index;
    doorPivot.add(doorHitbox);
    interactables.push(doorHitbox);

    restroomGroup.add(doorPivot);
    wcDoorPivots.push(doorPivot);

    // Interior fixtures for this stall
    const stallGroup = new THREE.Group();
    stallGroup.name = `CourtyardWcInterior-${stall.index}`;

    // Warm recessed ceiling LED light + chrome floor drain + side clothes hook
    addBox(stallGroup, 0.24, 0.03, 0.24, 21.55, 2.71, stallCenterZ, wcLampMat);
    addBox(stallGroup, 0.14, 0.008, 0.14, 21.65, 0.194, localMaxZ - 0.24, wcChromeMat);
    addBox(stallGroup, 0.03, 0.08, 0.03, 21.3, 1.62, localMaxZ - 0.03, wcChromeMat);

    if (stall.toiletStyle === 'SIT') {
      // Modern white ceramic sitting flush toilet (kloset duduk) + bidet jet shower + tissue roll
      const tx = 22.35;
      const tz = stallCenterZ;
      // Ceramic cistern tank against East back wall
      addBox(stallGroup, 0.22, 0.44, 0.42, tx + 0.34, 0.74, tz, wcCeramicMat, false, true);
      addBox(stallGroup, 0.05, 0.025, 0.08, tx + 0.34, 0.97, tz, wcChromeMat);
      // Pedestal base & oval toilet bowl
      const ped = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.38, 14)),
        wcCeramicMat
      );
      ped.position.set(tx, 0.37, tz);
      const bowl = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.21, 0.15, 0.2, 16)),
        wcCeramicMat
      );
      bowl.scale.set(1.22, 1, 0.92);
      bowl.position.set(tx - 0.04, 0.49, tz);
      const seatRing = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.18, 0.032, 8, 18)),
        wcCeramicMat
      );
      seatRing.rotation.x = Math.PI / 2;
      seatRing.scale.set(1.18, 0.88, 1);
      seatRing.position.set(tx - 0.04, 0.6, tz);
      const bowlWater = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(0.14, 14)),
        wcWaterMat
      );
      bowlWater.rotation.x = -Math.PI / 2;
      bowlWater.position.set(tx - 0.04, 0.45, tz);
      stallGroup.add(ped, bowl, seatRing, bowlWater);
      // Side bidet jet-shower holder + toilet paper roll on side wall
      addBox(stallGroup, 0.06, 0.14, 0.05, 22.45, 0.64, localMaxZ - 0.06, wcChromeMat);
      const tpRoll = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.11, 12)),
        wcCeramicMat
      );
      tpRoll.rotation.x = Math.PI / 2;
      tpRoll.position.set(22.02, 0.72, localMaxZ - 0.1);
      stallGroup.add(tpRoll);
    } else {
      // Authentic Indonesian squat toilet (kloset jongkok) + tiled bak mandi + gayung + wall faucet!
      const sqX = 22.12;
      const sqZ = stallCenterZ + 0.22;
      // Raised ceramic squat platform + recessed basin + ribbed foot pads
      addBox(stallGroup, 0.76, 0.11, 0.62, sqX, 0.235, sqZ, wcWallTileMat, false, true);
      addBox(stallGroup, 0.56, 0.03, 0.44, sqX, 0.295, sqZ, wcCeramicMat, false, true);
      addBox(stallGroup, 0.34, 0.015, 0.16, sqX + 0.04, 0.305, sqZ, darkAluMat);
      addBox(stallGroup, 0.32, 0.02, 0.1, sqX, 0.315, sqZ - 0.15, wcCeramicMat);
      addBox(stallGroup, 0.32, 0.02, 0.1, sqX, 0.315, sqZ + 0.15, wcCeramicMat);

      // Tiled bak mandi water tub in corner (x: 22.15..22.84, z: localMinZ+0.06 .. stallCenterZ-0.16)
      const tubX = 22.48;
      const tubZ = localMinZ + 0.36;
      addBox(stallGroup, 0.68, 0.58, 0.58, tubX, 0.47, tubZ, wcTubTileMat, false, true);
      // Shimmering water surface inside bak mandi
      const tubWater = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(0.54, 0.44)),
        wcWaterMat
      );
      tubWater.rotation.x = -Math.PI / 2;
      tubWater.position.set(tubX, 0.765, tubZ);
      stallGroup.add(tubWater);
      // Floating plastic gayung water scoop on tub water
      const gayungMat = stall.index === 1 ? wcGayungBlueMat : wcGayungRedMat;
      const gayungCup = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.085, 0.072, 0.11, 14)),
        gayungMat
      );
      gayungCup.position.set(tubX - 0.04, 0.79, tubZ + 0.02);
      const gayungHandle = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.14, 0.022, 0.028)),
        gayungMat
      );
      gayungHandle.position.set(tubX - 0.15, 0.83, tubZ + 0.02);
      gayungHandle.rotation.z = 0.2;
      stallGroup.add(gayungCup, gayungHandle);
      // Chrome wall faucet (keran air) mounted above bak mandi
      addBox(stallGroup, 0.16, 0.032, 0.032, 22.76, 1.02, tubZ, wcChromeMat);
      addBox(stallGroup, 0.032, 0.05, 0.032, 22.69, 0.99, tubZ, wcChromeMat);
    }

    restroomGroup.add(stallGroup);
  }
  unikomBldgGroup.add(restroomGroup);

  // Yellow concrete-base divider posts + dark rope along East scooter row (split cleanly around breezeway!)
  const addRopeDividerSegment = (
    parent: THREE.Object3D,
    points: readonly (readonly [number, number])[]
  ) => {
    for (let i = 0; i < points.length; i += 1) {
      const [rx, rz] = points[i];
      const base = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.15, 0.18, 0.32, 10)),
        yellowPaintMat
      );
      base.position.set(rx, 0.16, rz);
      base.castShadow = true;
      const pole = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.024, 0.028, 1.02, 8)),
        yellowPaintMat
      );
      pole.position.set(rx, 0.67, rz);
      parent.add(base, pole);

      if (i < points.length - 1) {
        const [nx, nz] = points[i + 1];
        const ropeCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(rx, 0.94, rz),
          new THREE.Vector3((rx + nx) * 0.5, 0.78, (rz + nz) * 0.5),
          new THREE.Vector3(nx, 0.94, nz)
        );
        const rope = new THREE.Mesh(
          trackGeo(new THREE.TubeGeometry(ropeCurve, 10, 0.015, 5, false)),
          cableMat
        );
        parent.add(rope);
      }
    }
  };
  const eastRopeLocalX = 15.35 - E;
  addRopeDividerSegment(unikomBldgGroup, [
    [eastRopeLocalX, 15.2],
    [eastRopeLocalX, 17.5],
    [eastRopeLocalX, 19.8],
    [eastRopeLocalX, 22.1],
    [eastRopeLocalX, 24.4],
  ]);
  addRopeDividerSegment(unikomBldgGroup, [
    [eastRopeLocalX, 27.8],
    [eastRopeLocalX, 30.8],
    [eastRopeLocalX, 34.6],
  ]);
  southZoneGroup.add(unikomBldgGroup);

  // =========================================================================
  // 11. HERO MULTI-TRUNK BANYAN TREE, RINGED PALM TRUNKS & TROPICAL CANOPY
  // =========================================================================
  const palmGroup = new THREE.Group();
  palmGroup.name = 'CourtyardPalmTrunks';

  const addRaffiaPalm = (x: number, z: number, height: number) => {
    const pg = new THREE.Group();
    pg.position.set(x, 0, z);
    const trunk = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.16, 0.24, height, 12)),
      palmBarkMat
    );
    trunk.position.y = height / 2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    pg.add(trunk);

    // Colorful raffia strings tied around trunk (signature Photo 1-2 detail!)
    const stringSpecs: Array<{ y: number; color: number }> = [
      { y: 1.05, color: 0x22c55e },
      { y: 2.15, color: 0xf472b6 },
      { y: 2.24, color: 0x1e293b },
      { y: 3.1, color: 0x38bdf8 },
    ];
    for (const s of stringSpecs) {
      const band = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.205 - (s.y / height) * 0.04, 0.016, 6, 14)),
        trackMat(new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.65 }))
      );
      band.rotation.x = Math.PI / 2 + 0.08;
      band.position.y = s.y;
      pg.add(band);
    }
    // Curved arched pinnate palm frond blade geometry (organic droop, alpha-cutout leaflets)
    const createCurvedFrondGeo = (length: number, width: number, droop: number) => {
      const geo = trackGeo(new THREE.PlaneGeometry(width, length, 2, 7));
      const pos = geo.attributes.position;
      for (let vi = 0; vi < pos.count; vi += 1) {
        const vx = pos.getX(vi);
        const vy = pos.getY(vi);
        // Shift origin to frond stem base (t: 0 at trunk -> 1 at frond tip)
        const t = (vy + length * 0.5) / length;
        const archZ = t * length;
        const archY = Math.sin(t * Math.PI * 0.85) * 0.58 - t * t * droop;
        // Slight V-fold across leaflet width for 3D volume
        const vFold = -Math.abs(vx) * 0.28;
        pos.setXYZ(vi, vx, archY + vFold, archZ);
      }
      geo.computeVertexNormals();
      return geo;
    };
    const lowerPalmFrondGeo = createCurvedFrondGeo(3.2, 1.32, 1.25);
    const upperPalmFrondGeo = createCurvedFrondGeo(2.55, 1.08, 0.72);

    // Sculpted layered pinnate palm frond crown atop the ringed trunk
    for (let ring = 0; ring < 2; ring += 1) {
      const frondCount = ring === 0 ? 11 : 8;
      const geo = ring === 0 ? lowerPalmFrondGeo : upperPalmFrondGeo;
      for (let f = 0; f < frondCount; f += 1) {
        const ang = (f / frondCount) * Math.PI * 2 + ring * 0.35;
        const frondMesh = new THREE.Mesh(geo, palmFrondMat);
        frondMesh.position.set(0, height - 0.14 + ring * 0.24, 0);
        frondMesh.rotation.y = ang;
        frondMesh.rotation.x = ring === 0 ? 0.08 : -0.26;
        frondMesh.castShadow = true;
        pg.add(frondMesh);
      }
    }
    palmGroup.add(pg);
  };
  addRaffiaPalm(3.2, 24.8, 7.6);
  addRaffiaPalm(8.8, 23.2, 7.2);
  southZoneGroup.add(palmGroup);

  // Hero Multi-Trunk Banyan/Ficus Tree (tucked just East of shifted TEMBOK overhanging Tanjakan & North KELAS)
  const banyanGroup = new THREE.Group();
  banyanGroup.name = 'CourtyardBanyanTree';
  const bx = 22.0;
  const bz = 23.6;
  // Low mossy brick/concrete planter curb around banyan roots
  addBox(banyanGroup, 3.0, 0.28, 3.0, bx, 0.14, bz, mossCurbMat, true, true);

  // 6 intertwined gnarled trunks rising into sprawling limbs
  const subTrunks: Array<[number, number, number, number, number, number]> = [
    [0.0, 0.0, 0.34, 0.24, 5.2, 0.04],
    [-0.42, 0.28, 0.24, 0.16, 4.9, -0.14],
    [0.44, -0.22, 0.26, 0.18, 5.1, 0.12],
    [-0.28, -0.45, 0.22, 0.15, 4.7, 0.11],
    [0.32, 0.45, 0.22, 0.14, 4.8, -0.1],
    [0.62, 0.18, 0.18, 0.12, 4.5, 0.18],
  ];
  for (const [ox, oz, rBot, rTop, h, tilt] of subTrunks) {
    const tMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(rTop, rBot, h, 9)),
      banyanBarkMat
    );
    tMesh.position.set(bx + ox, h / 2, bz + oz);
    tMesh.rotation.z = tilt;
    tMesh.rotation.x = tilt * 0.7;
    tMesh.castShadow = true;
    tMesh.receiveShadow = true;
    banyanGroup.add(tMesh);
  }
  // Overarching boughs anchored inside the multi-trunk core and staying strictly North of Kelas L2 (world Z < 32.8)
  const boughSpecs: Array<[number, number, number, number, number]> = [
    [bx - 0.8, 5.1, bz - 0.6, 3.6, 0.24],
    [bx - 2.0, 5.3, bz - 1.0, 3.8, 0.22],
    [bx + 0.8, 5.0, bz - 1.2, 3.2, -0.24],
    [bx + 0.2, 5.4, bz - 1.8, 3.4, -0.2],
  ];
  for (const [lx, ly, lz, len, rz] of boughSpecs) {
    const limb = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.2, len, 7)),
      banyanBarkMat
    );
    limb.position.set(lx, ly, lz);
    limb.rotation.z = Math.PI / 2 + rz;
    limb.rotation.y = 0.4;
    limb.castShadow = true;
    banyanGroup.add(limb);
  }

  const crossedLeafCardGeo = trackGeo(createCrossedBotanicalCardGeometry());

  interface FoliageCardInstance {
    matrix: THREE.Matrix4;
    colorHex: number;
  }
  const foliageBuckets = new Map<THREE.Object3D, FoliageCardInstance[]>();
  const foliageDummy = new THREE.Object3D();

  const addFoliageCloud = (
    parent: THREE.Object3D,
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    seed: number,
    density = 24
  ) => {
    const rng = createSeededRng(seed);
    let bucket = foliageBuckets.get(parent);
    if (!bucket) {
      bucket = [];
      foliageBuckets.set(parent, bucket);
    }

    // Layered outer sunlit + mid lush + deep inner shaded tropical leaf clusters
    for (let i = 0; i < density; i += 1) {
      const u = rng();
      const v = rng();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const radial = 0.25 + Math.pow(rng(), 0.58) * 0.78;
      const ox = Math.sin(phi) * Math.cos(theta) * rx * radial;
      const oy = Math.cos(phi) * ry * radial * 0.85;
      const oz = Math.sin(phi) * Math.sin(theta) * rz * radial;

      const cardScale = (1.82 + rng() * 1.32) * Math.min(1.5, Math.max(0.85, (rx + rz) / 8.0));
      foliageDummy.position.set(cx + ox, cy + oy, cz + oz);
      foliageDummy.rotation.set(
        (rng() - 0.5) * 0.7,
        rng() * Math.PI * 2,
        (rng() - 0.5) * 0.7
      );
      foliageDummy.scale.set(cardScale, cardScale * (0.82 + rng() * 0.28), cardScale);
      foliageDummy.updateMatrix();

      // Sunlit upper tips warmer tropical green, deep interior rich dark emerald
      const heightRatio = THREE.MathUtils.clamp((oy / Math.max(0.5, ry) + 1) * 0.5, 0, 1);
      const colorHex =
        heightRatio > 0.68
          ? rng() > 0.45
            ? 0x96ca56
            : 0x7cb646
          : heightRatio > 0.34
            ? rng() > 0.5
              ? 0x5d9938
              : 0x4b802c
            : 0x315c20;

      bucket.push({ matrix: foliageDummy.matrix.clone(), colorHex });
    }
  };

  const flushFoliageBucket = (parent: THREE.Object3D, name: string, castShadow = true) => {
    const list = foliageBuckets.get(parent);
    if (!list || list.length === 0) return;
    const inst = new THREE.InstancedMesh(crossedLeafCardGeo, botanicalCanopyMat, list.length);
    inst.name = name;
    const col = new THREE.Color();
    const white = new THREE.Color();
    for (let i = 0; i < list.length; i += 1) {
      inst.setMatrixAt(i, list[i].matrix);
      col.setHex(list[i].colorHex).lerp(white, 0.62);
      inst.setColorAt(i, col);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    parent.add(inst);
    foliageBuckets.delete(parent);
  };

  // Prune Banyan canopy strictly North of Kelas L2 (world Z < 33.0) so zero leaves clip into classroom windows or cover the signboard
  addFoliageCloud(banyanGroup, bx - 0.6, 6.2, bz - 0.8, 3.6, 2.0, 2.8, 2101, 28);
  addFoliageCloud(banyanGroup, bx - 2.6, 5.8, bz - 1.2, 3.4, 1.8, 2.6, 2102, 24);
  flushFoliageBucket(banyanGroup, 'CourtyardBanyanCanopyInstanced', true);
  southZoneGroup.add(banyanGroup);

  // Courtyard shade trees growing from the 3 tree-ring benches & old building yard
  // Procedural fallback group hidden automatically once crisp GLB trees finish loading
  const shadeTreeGroup = new THREE.Group();
  shadeTreeGroup.name = 'CourtyardShadeTrees';
  const proceduralShadeFallback = new THREE.Group();
  proceduralShadeFallback.name = 'CourtyardShadeTreesFallback';
  const addShadeTree = (tx: number, tz: number, h: number, canopyR: number, seed: number) => {
    const baseY = getCourtyardGroundY(tx, tz + S);
    const trunk = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18, 0.28, h, 9)),
      banyanBarkMat
    );
    trunk.position.set(tx, baseY + h / 2, tz);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    proceduralShadeFallback.add(trunk);
    addFoliageCloud(
      proceduralShadeFallback,
      tx,
      baseY + h + 0.9,
      tz,
      canopyR,
      2.0,
      canopyR,
      seed,
      24
    );
  };
  // Exact 3+1 denah shade trees matching the 3 LUAR LAB triangle benches & 1 large LAPANG PARKIR tree below WC
  addShadeTree(4.6, 14.8 - S, 4.8, 4.2, 3101);
  addShadeTree(4.6, 26.2 - S, 5.0, 4.3, 3102);
  addShadeTree(-5.2, 19.0 - S, 5.1, 4.4, 3103);
  addShadeTree(11.4, 45.4 + R, 5.0, 5.2, 3106);
  flushFoliageBucket(proceduralShadeFallback, 'CourtyardShadeFallbackCanopyInstanced', true);
  shadeTreeGroup.add(proceduralShadeFallback);

  // Pasca Sarjana UNIKOM inner green courtyard atrium tree (visible through ground breezeway & satellite aerial view!)
  const atriumTreeGroup = new THREE.Group();
  atriumTreeGroup.name = 'PascaSarjanaAtriumTree';
  const atriumTrunk = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.36, 4.8, 9)),
    banyanBarkMat
  );
  atriumTrunk.position.set(32.5 + E, COURTYARD_UPPER_Y + 2.55, 24.9 + EWZ);
  atriumTreeGroup.add(atriumTrunk);
  addFoliageCloud(atriumTreeGroup, 32.5 + E, COURTYARD_UPPER_Y + 6.0, 24.9 + EWZ, 3.3, 2.0, 3.4, 3190, 26);
  flushFoliageBucket(atriumTreeGroup, 'PascaSarjanaAtriumCanopyInstanced', false);
  shadeTreeGroup.add(atriumTreeGroup);

  // Hero Massive Leaning Mossy-Bark Shade Tree along far West Upper Plaza edge (keeps LAPANG PARKIR center wide open!)
  const mossyHeroTree = new THREE.Group();
  mossyHeroTree.name = 'CourtyardHeroMossyTree';
  mossyHeroTree.position.set(-22.8, COURTYARD_UPPER_Y, 43.8 + KZ);
  const heroTrunk = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.42, 0.56, 4.9, 10)),
    banyanBarkMat
  );
  heroTrunk.position.set(0, 2.35, 0);
  heroTrunk.rotation.z = -0.22;
  heroTrunk.rotation.x = -0.14;
  heroTrunk.castShadow = true;
  heroTrunk.receiveShadow = true;
  mossyHeroTree.add(heroTrunk);
  // Both primary limbs anchored directly inside the upper trunk crotch (tapered organically to avoid blunt tips)
  const heroLimb1 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.06, 0.3, 3.6, 8)),
    banyanBarkMat
  );
  heroLimb1.position.set(-0.45, 5.25, 0.1);
  heroLimb1.rotation.z = 0.68;
  heroLimb1.rotation.y = 0.18;
  heroLimb1.castShadow = true;
  const heroLimb2 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.06, 0.28, 3.6, 8)),
    banyanBarkMat
  );
  heroLimb2.position.set(1.55, 5.25, 0.25);
  heroLimb2.rotation.z = -0.65;
  heroLimb2.castShadow = true;
  mossyHeroTree.add(heroLimb1, heroLimb2);
  addFoliageCloud(mossyHeroTree, 0.9, 6.85, 0.7, 5.6, 2.5, 5.4, 3201, 38);
  flushFoliageBucket(mossyHeroTree, 'CourtyardMossyHeroCanopyInstanced', true);
  shadeTreeGroup.add(mossyHeroTree);
  southZoneGroup.add(shadeTreeGroup);

  // =========================================================================
  // 11B. ZONE G & H: TALL 8.8m SOUTH CONCRETE WALL, COVERED PARKING SHELTER & CAR LOT
  // =========================================================================
  const southWallGroup = new THREE.Group();
  southWallGroup.name = 'SouthTallConcreteWall';
  southWallGroup.position.set(0, COURTYARD_UPPER_Y, P);
  // Lower aged cream/ochre concrete retaining plinth (y: 0 .. 2.65m, Photos 2, 5, 7, 10)
  addBox(southWallGroup, 58.0 + E, 2.65, 0.55, -2.0 + E * 0.5, 1.325, 39.55, tallConcreteLowerMat, true, true);
  addBox(southWallGroup, 58.1 + E, 0.16, 0.64, -2.0 + E * 0.5, 2.68, 39.55, concreteMat, false, true);
  // Towering weathered raw gray concrete neighbor wall rising up to y = 8.8m (Photos 1, 2, 5, 7, 10!)
  addBox(southWallGroup, 58.0 + E, 6.15, 0.6, -2.0 + E * 0.5, 5.78, 39.7, tallConcreteUpperMat, true, true);
  // Subtle vertical expansion joints along the tall gray concrete wall
  for (let wx = -26; wx <= 22; wx += 6) {
    addBox(southWallGroup, 0.14, 6.1, 0.08, wx, 5.75, 39.38, darkPlinthMat);
  }
  // Red-brown terracotta pitched neighbor roofs peeking behind the tall South wall (matches Google Earth satellite top-center!)
  const southRoofsGroup = new THREE.Group();
  southRoofsGroup.name = 'SouthNeighborTerracottaRoofs';
  const neighborRoofSpecs: Array<{ x: number; z: number; w: number; d: number; wallH: number }> = [
    { x: -12.5, z: 45.2, w: 12.2, d: 8.6, wallH: 8.2 },
    { x: 1.5, z: 46.0, w: 13.6, d: 9.4, wallH: 8.8 },
    { x: 14.5, z: 44.8, w: 11.4, d: 8.2, wallH: 8.4 },
  ];
  for (const nr of neighborRoofSpecs) {
    addBox(southRoofsGroup, nr.w, nr.wallH, nr.d, nr.x, nr.wallH * 0.5, nr.z, weatheredWhiteMat, false, false);
    const slopeN = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(nr.w + 0.9, 0.22, nr.d * 0.62)),
      terracottaRoofMat
    );
    slopeN.position.set(nr.x, nr.wallH + 1.15, nr.z - nr.d * 0.25);
    slopeN.rotation.x = -0.42;
    const slopeS = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(nr.w + 0.9, 0.22, nr.d * 0.62)),
      terracottaRoofMat
    );
    slopeS.position.set(nr.x, nr.wallH + 1.15, nr.z + nr.d * 0.25);
    slopeS.rotation.x = 0.42;
    const ridge = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(nr.w + 1.0, 0.28, 0.38)),
      terracottaRoofMat
    );
    ridge.position.set(nr.x, nr.wallH + 2.25, nr.z);
    southRoofsGroup.add(slopeN, slopeS, ridge);
  }
  southWallGroup.add(southRoofsGroup);
  // Continuous yellow South PEMBATAS PARKIR turning 90° West from SE corner (15.35, 32.6 + P = 49.6) across PARKIR MOTOR!
  addRopeDividerSegment(southWallGroup, [
    [15.35, 32.6],
    [11.8, 32.6],
    [8.2, 32.6],
    [4.6, 32.6],
    [1.0, 32.6],
    [-2.6, 32.6],
    [-6.2, 32.6],
    [-8.6, 32.6],
  ]);
  southZoneGroup.add(southWallGroup);

  // Covered Dark-Roof Parking Shelter along South-West wall (Photos 1 & 7 background!)
  const shelterGroup = new THREE.Group();
  shelterGroup.name = 'CoveredParkingShelter';
  shelterGroup.position.set(0, COURTYARD_UPPER_Y, P);
  const shelterRoof = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(13.4, 0.12, 3.6)),
    shelterRoofMat
  );
  shelterRoof.position.set(-22.0, 2.86, 37.6);
  shelterRoof.rotation.x = 0.12;
  shelterRoof.castShadow = true;
  shelterRoof.receiveShadow = true;
  shelterGroup.add(shelterRoof);
  for (const px of [-28.2, -23.0, -18.4, -15.1]) {
    addBox(shelterGroup, 0.12, 2.75, 0.12, px, 1.38, 36.05, darkAluMat, true, false);
    addBox(shelterGroup, 0.12, 3.05, 0.12, px, 1.52, 39.1, darkAluMat, true, false);
  }
  if (greenParkingSignTex) {
    const pSign = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.68, 0.56, 0.05)),
      trackMat(new THREE.MeshStandardMaterial({ map: greenParkingSignTex, roughness: 0.35 }))
    );
    pSign.position.set(-15.1, 2.38, 35.98);
    shelterGroup.add(pSign);
  }
  southZoneGroup.add(shelterGroup);

  // Realistic Parked Campus Cars (Photos 1, 2, 7, 8, 10)
  const carLotGroup = new THREE.Group();
  carLotGroup.name = 'CarParkingLot';
  const vehicleResources = createCampusVehicleResources();
  const carSpecs: CampusCarSpec[] = [
    // North Car Row in front of Pos Satpam & Terracotta Annex (shifted +L + R with retaining ledge)
    {
      id: 'black-accord',
      x: -16.8,
      y: 0.015,
      z: 28.4 + L + R,
      rotY: 0.12,
      archetype: 'SEDAN_CLASSIC',
      bodyHex: 0x101318,
      rimStyle: 'WHITE_ALLOY',
      hasSpoiler: true,
      plateCode: 'D 1994 UX',
    },
    {
      id: 'silver-brv',
      x: -19.6,
      y: 0.015,
      z: 28.0 + L + R,
      rotY: 0.1,
      archetype: 'SUV',
      bodyHex: 0xc8ced6,
      rimStyle: 'SILVER_ALLOY',
      hasRoofRails: true,
      plateCode: 'D 1428 ABG',
    },
    {
      id: 'black-rush',
      x: -22.5,
      y: 0.015,
      z: 27.8 + L + R,
      rotY: 0.08,
      archetype: 'SUV',
      bodyHex: 0x171a20,
      rimStyle: 'SILVER_ALLOY',
      hasRoofRails: true,
      plateCode: 'D 1760 YTR',
    },
    {
      id: 'white-mpv',
      x: -13.9,
      y: 0.015,
      z: 28.4 + L + R,
      rotY: 0.06,
      archetype: 'MPV',
      bodyHex: 0xf1f5f9,
      rimStyle: 'SILVER_ALLOY',
      plateCode: 'D 1205 KLM',
      optional: true,
    },
    // South Car Row parked directly in front of the South yellow rope divider (pembatas kuning, z_local = 32.6 + P) inside yellow bays
    {
      id: 'yellow-agya',
      x: -2.25,
      y: 0.015,
      z: 29.9 + P,
      rotY: Math.PI + 0.02,
      archetype: 'HATCHBACK',
      bodyHex: 0xfacc15,
      rimStyle: 'SILVER_ALLOY',
      plateCode: 'D 1582 JKL',
    },
    {
      id: 'gray-mpv',
      x: -5.95,
      y: 0.015,
      z: 29.75 + P,
      rotY: Math.PI - 0.03,
      archetype: 'MPV',
      bodyHex: 0x3b3e42,
      rimStyle: 'SILVER_ALLOY',
      plateCode: 'D 1639 FGH',
    },
    {
      id: 'black-sw-suv',
      x: -20.4,
      y: 0.015,
      z: 36.6 + P,
      rotY: Math.PI - 0.05,
      archetype: 'SUV',
      bodyHex: 0x16191e,
      rimStyle: 'SILVER_ALLOY',
      hasRoofRails: true,
      plateCode: 'D 1811 BVN',
      optional: true,
    },
    // Teal-Blue Hatchback parked beside Yellow Hatchback in front of the South yellow rope divider
    {
      id: 'teal-atoz',
      x: 1.45,
      y: 0.015,
      z: 30.25 + P,
      rotY: Math.PI - 0.02,
      archetype: 'HATCHBACK',
      bodyHex: 0x0e7490,
      bumperHex: 0x4b5563,
      rimStyle: 'BLACK_STEEL',
      boxyCityCar: true,
      plateCode: 'D 1148 UDN',
    },
  ];
  const carManager = createOpenSourceCarManager('courtyard');
  const mapCarVariant = (archetype: CampusCarSpec['archetype']): OpenSourceCarVariant => {
    if (archetype === 'SEDAN_CLASSIC') return 'SEDAN';
    if (archetype === 'SUV') return 'SUV';
    if (archetype === 'MPV') return 'MPV';
    return 'HATCHBACK';
  };
  const campusCarColliderMap: Record<string, string> = {
    'white-mpv': 'car-white-mpv',
    'black-accord': 'car-black-accord',
    'silver-brv': 'car-silver-suv',
    'black-rush': 'car-black-suv',
    'black-sw-suv': 'car-sw-shelter-row',
    'gray-mpv': 'car-gray-mpv',
    'yellow-agya': 'car-yellow-hatchback',
    'teal-atoz': 'car-teal-atoz',
  };
  for (const carSpec of carSpecs) {
    const elevatedSpec: CampusCarSpec = {
      ...carSpec,
      y: COURTYARD_UPPER_Y + carSpec.y,
      // Optional cars mount directly under lowQualityOptionalGroup (world Z), while core cars mount under southZoneGroup (+S)
      z: carSpec.optional ? carSpec.z + S : carSpec.z,
    };
    const carMesh = buildCampusCar(elevatedSpec, vehicleResources);
    const fallbackGroup = carMesh.userData.fallbackGroup as THREE.Group | undefined;
    if (fallbackGroup) {
      carManager.registerSlot({
        carRoot: carMesh,
        fallbackGroup,
        variant: mapCarVariant(carSpec.archetype),
        bodyHex: carSpec.bodyHex,
        targetLength: carSpec.boxyCityCar ? 3.42 : undefined,
        heightFactor: carSpec.boxyCityCar ? 1.24 : undefined,
        rimStyle: carSpec.rimStyle,
        castShadow: !carSpec.optional,
        drivable: true,
        drivableId: `courtyard-car-${carSpec.id}`,
        colliderId: campusCarColliderMap[carSpec.id],
      });
    }
    if (carSpec.optional) {
      lowQualityOptionalGroup.add(carMesh);
    } else {
      carLotGroup.add(carMesh);
    }
  }
  const carLoadPromise = loadExternalModels ? carManager.startLoading() : Promise.resolve();
  southZoneGroup.add(carLotGroup);

  // Distant campus driveway treeline & Jl. Dipati Ukur street backdrop (matches Google Earth right edge!)
  const perimeterGroup = new THREE.Group();
  perimeterGroup.name = 'CourtyardPerimeterBackdrop';

  const westStreetGroup = new THREE.Group();
  westStreetGroup.name = 'WestStreetBackdrop';
  // Real-life Jl. Ir. H. Juanda (Dago) -> Simpang Dago -> Jl. Dipati Ukur -> Gedung Baru UNIKOM road & buildings
  // are built in full walkable 3D by DagoToUnikomStreetBuilder right along x = -38.5!
  perimeterGroup.add(westStreetGroup);

  // Distant treeline strictly behind the 8.8m South concrete perimeter wall (z >= 75.5).
  // West street / Unikommart / HITS Radio / Kampus Dago frontage already has its own full-3D roadside trees
  // — never spawn floating trunkless backdrop foliage clouds over Jl. Dipati Ukur or Unikommart!
  const backdropTrees: Array<[number, number, number]> = [
    [-21, 48.3 + S + P, 4.6],
    [-12, 48.8 + S + P, 4.6],
    [-2, 48.8 + S + P, 4.8],
    [9, 48.8 + S + P, 4.8],
    [21, 48.3 + S + P, 4.6],
  ];
  backdropTrees.forEach(([tx, tz, tr], i) => {
    addFoliageCloud(lowQualityOptionalGroup, tx, COURTYARD_UPPER_Y + 8.4, tz, tr, 2.5, tr, 4500 + i, 14);
  });
  flushFoliageBucket(lowQualityOptionalGroup, 'CourtyardBackdropCanopyInstanced', false);
  group.add(perimeterGroup);

  // Optional async CC0 Quaternius GLB sculpted tree trunks + botanical alpha-cutout leaf canopies
  // Keeps organic gnarled branching trunks while completely removing faceted low-poly leaf cones
  const treeLoadPromises: Promise<void>[] = [];
  const isJsdomRuntime =
    typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
  if (loadExternalModels && typeof window !== 'undefined' && !isJsdomRuntime) {
    const glbSlots: GlbTreeSlot[] = [
      { key: 'common5', x: 4.6, y: 0.0, z: 14.8, scale: 2.65, rotY: 0.4, tintHex: 0x3b6e28 },
      { key: 'common3', x: 4.6, y: 0.0, z: 26.2, scale: 2.75, rotY: 1.8, tintHex: 0x346424 },
      { key: 'common5', x: -5.2, y: 0.0, z: 19.0, scale: 2.8, rotY: 3.1, tintHex: 0x2f5e21 },
      { key: 'common5', x: 21.6, y: 0.2, z: 22.0 + S, scale: 2.35, rotY: 2.2, tintHex: 0x2a541d },
      {
        key: 'common3',
        x: 11.4,
        y: COURTYARD_UPPER_Y,
        z: 45.4 + S + R,
        scale: 3.05,
        rotY: 1.1,
        tintHex: 0x366724,
      },
      {
        key: 'common5',
        x: -26.4,
        y: COURTYARD_UPPER_Y,
        z: 31.6 + S + KZ,
        scale: 2.9,
        rotY: 0.8,
        tintHex: 0x356925,
      },
      {
        key: 'common5',
        x: -26.8,
        y: COURTYARD_UPPER_Y,
        z: 46.0 + S + KZ,
        scale: 3.0,
        rotY: 2.7,
        tintHex: 0x3a6f28,
      },
    ];
    const slotsByKey = new Map<TreeModelKey, GlbTreeSlot[]>();
    for (const s of glbSlots) {
      const list = slotsByKey.get(s.key) ?? [];
      list.push(s);
      slotsByKey.set(s.key, list);
    }

    const hiddenLowPolyLeafMat = trackMat(
      new THREE.MeshBasicMaterial({ visible: false })
    );
    const glbCanopyGroup = new THREE.Group();
    glbCanopyGroup.name = 'CourtyardGlbBotanicalCanopies';
    group.add(glbCanopyGroup);
    const glbTreeTrunksGroup = new THREE.Group();
    glbTreeTrunksGroup.name = 'CourtyardGlbTreeTrunks';
    group.add(glbTreeTrunksGroup);

    let loadedTreeKeys = 0;
    const totalTreeKeys = slotsByKey.size;
    const loader = new GLTFLoader();
    for (const [key, slots] of slotsByKey.entries()) {
      treeLoadPromises.push(
        new Promise<void>((resolve) => {
          try {
            loader.load(
              TREE_MODEL_URLS[key],
              (gltf) => {
                if (disposed) {
                  gltf.scene.traverse((obj) => {
                    if (obj instanceof THREE.Mesh) obj.geometry?.dispose();
                  });
                  resolve();
                  return;
                }
                // Quaternius CommonTree GLBs use "Wood" for trunks/limbs and "Green" / "DarkGreen" for faceted canopy blobs
                const isLeafMaterial = (src: THREE.Material): boolean => {
                  const name = (src.name || '').toLowerCase();
                  if (/green|leaf|leaves|foliage|canopy|crown|bush/.test(name)) return true;
                  if (/wood|bark|trunk|brown|stem/.test(name)) return false;
                  const std = src as THREE.MeshStandardMaterial;
                  if (std.color && std.color.g > std.color.r) return true;
                  return false;
                };

                gltf.scene.traverse((obj) => {
                  if (!(obj instanceof THREE.Mesh)) return;
                  if (Array.isArray(obj.material)) {
                    const converted = obj.material.map((m) =>
                      isLeafMaterial(m) ? hiddenLowPolyLeafMat : banyanBarkMat
                    );
                    obj.material = converted;
                    const allHidden = converted.every((m) => m === hiddenLowPolyLeafMat);
                    obj.visible = !allHidden;
                    obj.castShadow = !allHidden;
                    obj.receiveShadow = !allHidden;
                  } else if (obj.material) {
                    if (isLeafMaterial(obj.material)) {
                      obj.visible = false;
                      obj.castShadow = false;
                      obj.receiveShadow = false;
                    } else {
                      obj.material = banyanBarkMat;
                      obj.castShadow = true;
                      obj.receiveShadow = true;
                    }
                  }
                });

                slots.forEach((slot, sIdx) => {
                  const clone = gltf.scene.clone(true);
                  clone.position.set(slot.x, slot.y, slot.z);
                  clone.rotation.y = slot.rotY;
                  clone.scale.set(slot.scale, slot.scaleY ?? slot.scale, slot.scale);
                  glbTreeTrunksGroup.add(clone);
                  freezeStaticTransforms(clone);

                  // Crown each sculpted GLB trunk with dense multi-layered botanical alpha-cutout leaf cards
                  const canopyY = slot.y + slot.scale * 2.15;
                  const canopyR = slot.scale * 1.62;
                  addFoliageCloud(
                    glbCanopyGroup,
                    slot.x,
                    canopyY,
                    slot.z,
                    canopyR,
                    slot.scale * 0.96,
                    canopyR,
                    6100 + loadedTreeKeys * 100 + sIdx * 17,
                    42
                  );
                });
                flushFoliageBucket(
                  glbCanopyGroup,
                  `CourtyardGlbCanopy-${key}`,
                  true
                );
                loadedTreeKeys += 1;
                if (loadedTreeKeys >= totalTreeKeys) {
                  // Hide procedural fallback trunks/blobs once all sculpted GLB trunks + botanical canopies are active
                  proceduralShadeFallback.visible = false;
                }
                resolve();
              },
              undefined,
              () => {
                // Keep procedural foliage cleanly when GLB asset is unavailable
                resolve();
              }
            );
          } catch {
            // Ignore loader errors in headless/offline environments
            resolve();
          }
        })
      );
    }
  }

  // =========================================================================
  // 12. REALISTIC MOTORCYCLE FLEET (OPEN-SOURCE CC-BY GLBS + FALLBACKS)
  // =========================================================================
  const bikesGroup = new THREE.Group();
  bikesGroup.name = 'CourtyardMotorcycles';
  const motorcycleManager = createOpenSourceMotorcycleManager('courtyard');

  const plateCodes = [
    'D 5077 UDN',
    'D 6495 ABG',
    'D 3821 KLM',
    'D 4912 YTR',
    'D 2714 FGH',
    'D 5840 JKL',
    'D 6109 BVN',
    'D 4428 QWE',
  ];
  const plateMats = plateCodes.map((code, idx) => {
    let map: THREE.CanvasTexture | null = null;
    const c = safeMakeCanvas(128, 64);
    if (c) {
      const { canvas, ctx } = c;
      const whitePlate = idx % 3 === 0;
      ctx.fillStyle = whitePlate ? '#f8fafc' : '#0f172a';
      ctx.fillRect(0, 0, 128, 64);
      ctx.strokeStyle = whitePlate ? '#0f172a' : '#f8fafc';
      ctx.lineWidth = 3;
      ctx.strokeRect(3, 3, 122, 58);
      ctx.fillStyle = whitePlate ? '#0f172a' : '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(code, 64, 34);
      ctx.font = 'bold 11px monospace';
      ctx.fillText(`0${(idx % 9) + 1} . 29`, 64, 53);
      map = trackTex(toCanvasTexture(canvas, 1, 1, true));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        ...(map ? { map } : { color: 0x0f172a }),
        roughness: 0.42,
        metalness: 0.14,
      })
    );
  });

  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.92 }));
  const seatMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.8 }));
  const bikeDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262a32, roughness: 0.56, metalness: 0.44 })
  );
  const chromeBikeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.14,
      metalness: 0.94,
      envMapIntensity: 1.65,
    })
  );
  const headlightMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.28,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.6,
    })
  );
  const tailLightMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.2,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );
  const helmetVisorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.06,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.86,
      envMapIntensity: 1.7,
    })
  );

  const bodyMatCache = new Map<number, THREE.MeshPhysicalMaterial>();
  const getBikeBodyMat = (hex: number): THREE.MeshPhysicalMaterial => {
    const cached = bodyMatCache.get(hex);
    if (cached) return cached;
    const mat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: 0.24,
        metalness: 0.36,
        clearcoat: 0.95,
        clearcoatRoughness: 0.1,
        envMapIntensity: 1.4,
      })
    );
    bodyMatCache.set(hex, mat);
    return mat;
  };

  // Shared motorcycle component geometries (low draw overhead & crisp silhouette)
  const tireGeo = trackGeo(new THREE.TorusGeometry(0.2, 0.06, 8, 16));
  const maxiTireGeo = trackGeo(new THREE.TorusGeometry(0.215, 0.07, 8, 16));
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.085, 8));
  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.02, 0.26, 0.024));
  const forkGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.02, 0.56, 7));
  const barGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 8));
  const mirrorStalkGeo = trackGeo(new THREE.CylinderGeometry(0.007, 0.007, 0.15, 5));
  const mirrorHeadGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.058, 0.02));
  const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.05, 0.52, 8));
  const plateGeo = trackGeo(new THREE.BoxGeometry(0.21, 0.095, 0.012));
  const kickstandGeo = trackGeo(new THREE.CylinderGeometry(0.01, 0.013, 0.3, 6));
  const helmetShellGeo = trackGeo(
    new THREE.SphereGeometry(0.13, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.68)
  );
  const helmetVisorGeo = trackGeo(
    new THREE.CylinderGeometry(0.133, 0.133, 0.075, 10, 1, true, -Math.PI * 0.35, Math.PI * 0.7)
  );

  const addWheel = (parent: THREE.Object3D, isMaxi: boolean, y: number, z: number) => {
    const wg = new THREE.Group();
    wg.position.set(0, y, z);
    const tire = new THREE.Mesh(isMaxi ? maxiTireGeo : tireGeo, tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, bikeDarkMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(tire, hub);
    for (let s = 0; s < 3; s += 1) {
      const sp = new THREE.Mesh(spokeGeo, bikeDarkMat);
      sp.rotation.x = (s * Math.PI) / 3;
      wg.add(sp);
    }
    parent.add(wg);
  };

  const addCourtyardBike = (spec: CourtyardBikeSpec, idx: number) => {
    const bikeRoot = new THREE.Group();
    bikeRoot.name = `CourtyardBike-${idx}`;
    // All CourtyardBikeSpec entries specify explicit world Z directly
    const worldZ = spec.z;
    const groundY = getCourtyardGroundY(spec.x, worldZ);
    bikeRoot.position.set(spec.x, groundY + spec.y, worldZ);
    bikeRoot.rotation.y = spec.rotY;

    // Soft ground ambient-occlusion contact shadow anchoring tires & kickstand
    addGroundContactShadow(bikeRoot, 1.05, 1.95, -0.04, 0.008, 0, 0);

    const isMaxi = spec.archetype === 'MAXI';
    const isRetro = spec.archetype === 'SCOOPY_RETRO';
    const isSport = spec.archetype === 'CLASSIC_SPORT';
    const axleY = isMaxi ? 0.285 : 0.26;
    const frontZ = isMaxi ? 0.62 : 0.56;
    const rearZ = isMaxi ? -0.58 : -0.54;
    const bodyMat = getBikeBodyMat(spec.bodyHex);
    const accentMat = getBikeBodyMat(spec.accentHex ?? 0x1e293b);
    const plateMat = plateMats[idx % plateMats.length];

    const lean = new THREE.Group();
    lean.rotation.z = 0.095;
    bikeRoot.add(lean);

    // Wheels
    addWheel(lean, isMaxi, axleY, rearZ);
    // Exhaust + CVT
    addBox(lean, 0.1, 0.16, 0.48, -0.095, axleY + 0.03, rearZ + 0.18, bikeDarkMat);
    const exh = new THREE.Mesh(exhaustGeo, isSport ? chromeBikeMat : bikeDarkMat);
    exh.rotation.x = Math.PI / 2 - 0.18;
    exh.position.set(0.16, axleY + 0.08, rearZ + 0.18);
    lean.add(exh);

    // Kickstand
    const stand = new THREE.Mesh(kickstandGeo, bikeDarkMat);
    stand.position.set(-0.15, 0.14, -0.08);
    stand.rotation.z = 0.42;
    lean.add(stand);

    if (isSport) {
      // Classic street/naked bike (RX-King / CB style from Photo 1 & 2!)
      addBox(lean, 0.24, 0.28, 0.38, 0, 0.46, 0.02, bikeDarkMat, true, false);
      // Sculpted fuel tank
      addBox(lean, 0.3, 0.22, 0.48, 0, 0.78, 0.16, bodyMat, true, false);
      // Long flat bench seat
      addBox(lean, 0.26, 0.11, 0.64, 0, 0.76, -0.34, seatMat, true, false);
      // White/accent rear & front fenders (Photo 2 white-fender classic bike!)
      addBox(lean, 0.16, 0.04, 0.38, 0, 0.58, rearZ - 0.08, accentMat);
    } else {
      // Floorboard + scooter rear fairing body
      addBox(lean, isMaxi ? 0.44 : 0.38, 0.08, 0.46, 0, 0.3, 0.08, bikeDarkMat, true, false);
      addBox(
        lean,
        isRetro ? 0.44 : isMaxi ? 0.46 : 0.38,
        isMaxi ? 0.34 : 0.3,
        0.74,
        0,
        0.6,
        -0.34,
        bodyMat,
        true,
        false
      );
      addBox(lean, isMaxi ? 0.34 : 0.3, 0.11, 0.68, 0, 0.78, -0.32, seatMat, true, false);
    }
    // Tail light + rear plate
    addBox(lean, 0.16, 0.08, 0.05, 0, 0.66, -0.71, tailLightMat);
    const rearPlate = new THREE.Mesh(plateGeo, plateMat);
    rearPlate.position.set(0, 0.44, -0.74);
    rearPlate.rotation.x = 0.22;
    lean.add(rearPlate);

    // Steering assembly (front wheel, forks, front shield, handlebar, mirrors, front plate)
    const steer = new THREE.Group();
    steer.position.set(0, 0, frontZ - 0.14);
    steer.rotation.y = spec.steerAngle;
    lean.add(steer);

    addWheel(steer, isMaxi, axleY, 0.14);
    for (const fx of [-0.085, 0.085]) {
      const fork = new THREE.Mesh(forkGeo, chromeBikeMat);
      fork.position.set(fx, 0.56, 0.06);
      fork.rotation.x = -0.26;
      steer.add(fork);
    }
    if (!isSport) {
      // Sculpted aerodynamic scooter front shield (angled upper nose + tapered lower apron + handlebar cowl)
      const noseW = isRetro ? 0.38 : isMaxi ? 0.44 : 0.35;
      const lowerShield = addBox(
        steer,
        noseW * 0.92,
        0.34,
        0.14,
        0,
        0.52,
        0.04,
        bodyMat,
        true,
        false
      );
      lowerShield.rotation.x = -0.16;
      const upperCowl = addBox(
        steer,
        noseW,
        0.28,
        0.16,
        0,
        0.78,
        0.01,
        bodyMat,
        true,
        false
      );
      upperCowl.rotation.x = -0.28;
      // Sleek inner dark leg-shield panel & handlebar speedometer nacelle
      addBox(steer, noseW * 0.84, 0.5, 0.07, 0, 0.64, -0.05, bikeDarkMat);
      addBox(steer, 0.28, 0.1, 0.14, 0, 0.97, 0.01, bodyMat);
      if (isMaxi) {
        // Smoked aero windscreen on NMAX / PCX maxi scooters
        const screen = addBox(steer, 0.3, 0.24, 0.025, 0, 1.1, 0.06, helmetVisorMat);
        screen.rotation.x = -0.36;
      }
      // Curved front mudguard over front wheel
      const fender = addBox(steer, 0.17, 0.045, 0.34, 0, 0.5, 0.16, bodyMat);
      fender.rotation.x = 0.14;
    } else {
      addBox(steer, 0.16, 0.05, 0.34, 0, 0.52, 0.16, accentMat);
    }

    // Headlight + front plate
    if (isRetro) {
      const roundLamp = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 12)),
        headlightMat
      );
      roundLamp.rotation.x = Math.PI / 2;
      roundLamp.position.set(0, 0.88, 0.14);
      steer.add(roundLamp);
    } else {
      addBox(steer, 0.2, 0.12, 0.06, 0, 0.78, 0.14, headlightMat);
    }
    const frontPlate = new THREE.Mesh(plateGeo, plateMat);
    frontPlate.position.set(0, 0.62, 0.16);
    frontPlate.rotation.x = -0.18;
    steer.add(frontPlate);

    // Handlebar & mirrors
    const hbar = new THREE.Mesh(barGeo, isSport ? chromeBikeMat : bikeDarkMat);
    hbar.rotation.z = Math.PI / 2;
    hbar.position.set(0, 0.96, -0.02);
    steer.add(hbar);
    for (const mx of [-0.24, 0.24]) {
      const stalk = new THREE.Mesh(mirrorStalkGeo, bikeDarkMat);
      stalk.position.set(mx, 1.05, -0.02);
      stalk.rotation.z = mx < 0 ? 0.24 : -0.24;
      const head = new THREE.Mesh(mirrorHeadGeo, bikeDarkMat);
      head.position.set(mx * 1.15, 1.13, -0.02);
      steer.add(stalk, head);
    }

    // Realistic helmet resting on mirror/handlebar or seat
    if (spec.helmet) {
      const hg = new THREE.Group();
      const shell = new THREE.Mesh(helmetShellGeo, getBikeBodyMat(spec.helmet.colorHex));
      const visor = new THREE.Mesh(helmetVisorGeo, helmetVisorMat);
      visor.position.set(0, 0.025, 0.004);
      hg.add(shell, visor);
      if (spec.helmet.placement === 'HANDLEBAR') {
        hg.position.set(-0.24, 1.12, -0.02);
        hg.rotation.set(0.18, 0.4, 0.12);
        steer.add(hg);
      } else {
        hg.position.set(0, 0.86, -0.28);
        hg.rotation.set(0.1, 0.6, 0);
        lean.add(hg);
      }
    }

    const glbVariant: OpenSourceBikeVariant =
      spec.archetype === 'CLASSIC_SPORT'
        ? spec.bodyHex === 0xdc2626
          ? 'SPORT'
          : 'STREET'
        : spec.archetype;
    motorcycleManager.registerSlot({
      bikeRoot,
      fallbackGroup: lean,
      variant: glbVariant,
      bodyHex: spec.bodyHex,
      leanZ: 0.085,
      castShadow: true,
    });

    if (spec.optional) {
      lowQualityOptionalGroup.add(bikeRoot);
    } else {
      bikesGroup.add(bikeRoot);
    }
  };

  const bikeSpecs: CourtyardBikeSpec[] = [
    // Beside Pos Satpam apron (left)
    {
      x: -9.95,
      y: 0.01,
      z: 20.4 + S,
      rotY: 2.85,
      steerAngle: -0.28,
      archetype: 'MATIC',
      bodyHex: 0x1e222a,
      helmet: { placement: 'HANDLEBAR', colorHex: 0xf1f5f9 },
    },
    // Lower parkir motor strip right in front of the 90-degree vertical South retaining wall
    {
      x: -2.9,
      y: 0.012,
      z: 24.3 + S,
      rotY: 2.62,
      steerAngle: -0.24,
      archetype: 'CLASSIC_SPORT',
      bodyHex: 0x7f1d1d,
      accentHex: 0x1e293b,
    },
    {
      x: -1.3,
      y: 0.012,
      z: 24.55 + S,
      rotY: 2.74,
      steerAngle: -0.22,
      archetype: 'MAXI',
      bodyHex: 0x181c22,
      helmet: { placement: 'SEAT', colorHex: 0x111827 },
    },
    {
      x: 0.15,
      y: 0.012,
      z: 24.65 + S,
      rotY: 2.7,
      steerAngle: -0.26,
      archetype: 'MAXI',
      bodyHex: 0x202630,
      helmet: { placement: 'HANDLEBAR', colorHex: 0x1e293b },
    },
    {
      x: 1.45,
      y: 0.012,
      z: 24.5 + S,
      rotY: 2.85,
      steerAngle: -0.2,
      archetype: 'MATIC',
      bodyHex: 0xe5e7eb,
    },
    // Parked along Lab veranda edge (right of doorway, set back cleanly on y=0 courtyard pavers outside z=10.6 step)
    {
      x: 0.85,
      y: 0.01,
      z: 11.65,
      rotY: 0.32,
      steerAngle: -0.25,
      archetype: 'MATIC',
      bodyHex: 0x1e293b,
    },
    {
      x: 1.85,
      y: 0.01,
      z: 11.7,
      rotY: -0.18,
      steerAngle: -0.22,
      archetype: 'MATIC',
      bodyHex: 0xdbeafe,
    },
    {
      x: 4.9,
      y: 0.01,
      z: 11.6,
      rotY: 0.25,
      steerAngle: -0.24,
      archetype: 'SCOOPY_RETRO',
      bodyHex: 0xfef3c7,
    },
    {
      x: 5.95,
      y: 0.01,
      z: 11.7,
      rotY: -0.2,
      steerAngle: -0.2,
      archetype: 'MATIC',
      bodyHex: 0x334155,
      optional: true,
    },
    // Shaded beside Gedung Hits Radio wall (clear of Lorong HIMA corridor z = 11.2..13.6)
    {
      x: -11.0,
      y: 0.01,
      z: 14.6,
      rotY: -1.35,
      steerAngle: -0.26,
      archetype: 'MATIC',
      bodyHex: 0x27272a,
    },
    // Lower parkir motor strip (East half right in front of vertical South retaining wall near palms)
    {
      x: 4.5,
      y: 0.01,
      z: 24.5 + S,
      rotY: 2.55,
      steerAngle: -0.22,
      archetype: 'MAXI',
      bodyHex: 0x171a20,
      helmet: { placement: 'HANDLEBAR', colorHex: 0x1e293b },
    },
    {
      x: 5.85,
      y: 0.01,
      z: 24.6 + S,
      rotY: 2.6,
      steerAngle: -0.24,
      archetype: 'MATIC',
      bodyHex: 0x1e293b,
      helmet: { placement: 'HANDLEBAR', colorHex: 0x60a5fa },
    },
    {
      x: 7.4,
      y: 0.01,
      z: 24.7 + S,
      rotY: -1.48,
      steerAngle: 0.22,
      archetype: 'CLASSIC_SPORT',
      bodyHex: 0x111827,
      accentHex: 0xf8fafc,
      helmet: { placement: 'SEAT', colorHex: 0x18181b },
    },
    // LUAR LAB PARKIR MOTOR row neatly parked along shifted East TEMBOK (x = 19.2, facing West into LUAR LAB)
    {
      x: 19.2,
      y: 0.01,
      z: 11.5,
      rotY: -1.55,
      steerAngle: -0.22,
      archetype: 'MATIC',
      bodyHex: 0x991b1b,
    },
    {
      x: 19.2,
      y: 0.01,
      z: 13.0,
      rotY: -1.6,
      steerAngle: -0.2,
      archetype: 'SCOOPY_RETRO',
      bodyHex: 0xf5f5f0,
    },
    {
      x: 19.2,
      y: 0.01,
      z: 14.5,
      rotY: -1.52,
      steerAngle: -0.24,
      archetype: 'MATIC',
      bodyHex: 0x1f2937,
      helmet: { placement: 'HANDLEBAR', colorHex: 0x0f172a },
    },
    {
      x: 19.2,
      y: 0.01,
      z: 16.0,
      rotY: -1.58,
      steerAngle: -0.22,
      archetype: 'MAXI',
      bodyHex: 0x1e293b,
    },
    {
      x: 19.2,
      y: 0.01,
      z: 17.5,
      rotY: -1.54,
      steerAngle: -0.2,
      archetype: 'SCOOPY_RETRO',
      bodyHex: 0x99d6c0,
      optional: true,
    },
    {
      x: 19.2,
      y: 0.01,
      z: 19.0,
      rotY: -1.56,
      steerAngle: -0.22,
      archetype: 'MATIC',
      bodyHex: 0x334155,
      optional: true,
    },
    // KELAS Row 2: Orderly row of 7 colorful scooters behind yellow PEMBATAS PARKIR (starts past tanjakan landing!)
    {
      x: 16.45,
      y: 0.01,
      z: 15.8 + S + EWZ,
      rotY: -1.58,
      steerAngle: -0.18,
      archetype: 'SCOOPY_RETRO',
      bodyHex: 0xf5f5f0,
    },
    {
      x: 16.45,
      y: 0.01,
      z: 17.1 + S + EWZ,
      rotY: -1.52,
      steerAngle: -0.24,
      archetype: 'MATIC',
      bodyHex: 0x1f2937,
      helmet: { placement: 'HANDLEBAR', colorHex: 0x0f172a },
    },
    {
      x: 16.45,
      y: 0.01,
      z: 18.4 + S + EWZ,
      rotY: -1.6,
      steerAngle: -0.22,
      archetype: 'SCOOPY_RETRO',
      bodyHex: 0x334155,
      helmet: { placement: 'HANDLEBAR', colorHex: 0xdc2626 },
    },
    {
      x: 16.45,
      y: 0.01,
      z: 19.7 + S + EWZ,
      rotY: -1.56,
      steerAngle: -0.2,
      archetype: 'SCOOPY_RETRO',
      bodyHex: 0xf5e9d3,
      helmet: { placement: 'HANDLEBAR', colorHex: 0x334155 },
    },
    {
      x: 16.45,
      y: 0.01,
      z: 21.0 + S + EWZ,
      rotY: -1.54,
      steerAngle: -0.24,
      archetype: 'MATIC',
      bodyHex: 0x991b1b,
      helmet: { placement: 'HANDLEBAR', colorHex: 0x0f172a },
    },
    {
      x: 16.45,
      y: 0.01,
      z: 22.3 + S + EWZ,
      rotY: -1.58,
      steerAngle: -0.2,
      archetype: 'MAXI',
      bodyHex: 0x1e2229,
      helmet: { placement: 'HANDLEBAR', colorHex: 0x1f2937 },
    },
    {
      x: 16.45,
      y: 0.01,
      z: 23.6 + S + EWZ,
      rotY: -1.52,
      steerAngle: -0.22,
      archetype: 'MAXI',
      bodyHex: 0xf8fafc,
      helmet: { placement: 'HANDLEBAR', colorHex: 0xf1f5f9 },
    },
    // KELAS Row 1: Rear row against KELAS facade across the empty 1-motor middle space (x = 18.75 + E)
    {
      x: 18.75 + E,
      y: 0.01,
      z: 15.2 + S + EWZ,
      rotY: -1.45,
      steerAngle: -0.2,
      archetype: 'SCOOPY_RETRO',
      bodyHex: 0x99d6c0,
      optional: true,
    },
    {
      x: 18.75 + E,
      y: 0.01,
      z: 16.8 + S + EWZ,
      rotY: -1.58,
      steerAngle: -0.22,
      archetype: 'MATIC',
      bodyHex: 0x1e293b,
      optional: true,
    },
    {
      x: 18.75 + E,
      y: 0.01,
      z: 18.4 + S + EWZ,
      rotY: -1.52,
      steerAngle: -0.18,
      archetype: 'SCOOPY_RETRO',
      bodyHex: 0xfef3c7,
      optional: true,
    },
    {
      x: 18.75 + E,
      y: 0.01,
      z: 20.0 + S + EWZ,
      rotY: -1.55,
      steerAngle: -0.2,
      archetype: 'MATIC',
      bodyHex: 0x334155,
      optional: true,
    },
    {
      x: 18.75 + E,
      y: 0.01,
      z: 26.2 + S + EWZ,
      rotY: -1.62,
      steerAngle: -0.22,
      archetype: 'MATIC',
      bodyHex: 0x1f2937,
      optional: true,
    },
    // WC Restroom Wing front row (stops cleanly before the South-East yellow L-corner!)
    {
      x: 16.55,
      y: 0.015,
      z: 29.2 + S + EWZ,
      rotY: -1.95,
      steerAngle: -0.22,
      archetype: 'CLASSIC_SPORT',
      bodyHex: 0xdc2626,
      accentHex: 0x111827,
      helmet: { placement: 'HANDLEBAR', colorHex: 0xf1f5f9 },
    },
    {
      x: 16.65,
      y: 0.015,
      z: 30.6 + S + EWZ,
      rotY: -1.75,
      steerAngle: -0.2,
      archetype: 'SCOOPY_RETRO',
      bodyHex: 0xe8e1cf,
      helmet: { placement: 'HANDLEBAR', colorHex: 0x1e293b },
    },
    {
      x: 16.65,
      y: 0.015,
      z: 32.0 + S + EWZ,
      rotY: -1.72,
      steerAngle: -0.22,
      archetype: 'MAXI',
      bodyHex: 0x181c22,
      helmet: { placement: 'HANDLEBAR', colorHex: 0x0f172a },
    },
    {
      x: 16.65,
      y: 0.015,
      z: 33.4 + S + EWZ,
      rotY: -1.68,
      steerAngle: -0.2,
      archetype: 'MATIC',
      bodyHex: 0x1f2937,
      helmet: { placement: 'HANDLEBAR', colorHex: 0x334155 },
    },
    // South PARKIR MOTOR row behind continuous yellow South PEMBATAS PARKIR (leaves open SPACE MOTOR bay behind it!)
    {
      x: 12.6,
      y: 0.015,
      z: 34.2 + S + P,
      rotY: Math.PI - 0.08,
      steerAngle: -0.2,
      archetype: 'MATIC',
      bodyHex: 0x1e293b,
      optional: true,
    },
    {
      x: 10.6,
      y: 0.015,
      z: 34.2 + S + P,
      rotY: Math.PI - 0.12,
      steerAngle: -0.22,
      archetype: 'SCOOPY_RETRO',
      bodyHex: 0xf8fafc,
    },
    {
      x: 8.6,
      y: 0.015,
      z: 34.2 + S + P,
      rotY: Math.PI - 0.08,
      steerAngle: -0.2,
      archetype: 'MATIC',
      bodyHex: 0x991b1b,
    },
    {
      x: 6.6,
      y: 0.015,
      z: 34.2 + S + P,
      rotY: Math.PI - 0.1,
      steerAngle: -0.22,
      archetype: 'MATIC',
      bodyHex: 0x181c22,
      helmet: { placement: 'HANDLEBAR', colorHex: 0x111827 },
    },
    {
      x: 4.6,
      y: 0.015,
      z: 34.2 + S + P,
      rotY: Math.PI - 0.14,
      steerAngle: -0.2,
      archetype: 'SCOOPY_RETRO',
      bodyHex: 0x22d3ee,
      helmet: { placement: 'HANDLEBAR', colorHex: 0xd6c7b2 },
    },
    {
      x: 2.6,
      y: 0.015,
      z: 34.2 + S + P,
      rotY: Math.PI + 0.06,
      steerAngle: -0.22,
      archetype: 'MAXI',
      bodyHex: 0x334155,
    },
    {
      x: 0.6,
      y: 0.015,
      z: 34.2 + S + P,
      rotY: Math.PI + 0.12,
      steerAngle: -0.22,
      archetype: 'MATIC',
      bodyHex: 0x991b1b,
    },
    {
      x: -1.4,
      y: 0.015,
      z: 34.2 + S + P,
      rotY: Math.PI + 0.08,
      steerAngle: -0.2,
      archetype: 'MATIC',
      bodyHex: 0x1e293b,
    },
    {
      x: -3.4,
      y: 0.015,
      z: 34.2 + S + P,
      rotY: Math.PI + 0.1,
      steerAngle: -0.22,
      archetype: 'SCOOPY_RETRO',
      bodyHex: 0xe5e7eb,
      optional: true,
    },
    {
      x: -5.4,
      y: 0.015,
      z: 34.2 + S + P,
      rotY: Math.PI + 0.06,
      steerAngle: -0.2,
      archetype: 'MATIC',
      bodyHex: 0x334155,
      optional: true,
    },
    {
      x: -7.4,
      y: 0.015,
      z: 34.2 + S + P,
      rotY: Math.PI + 0.08,
      steerAngle: -0.22,
      archetype: 'SCOOPY_RETRO',
      bodyHex: 0xfef3c7,
      optional: true,
    },
  ];

  bikeSpecs.forEach((spec, idx) => addCourtyardBike(spec, idx));
  let bikesLotBatch: ReversibleParkedBikeBatch | null = null;
  const bikeLoadPromise = loadExternalModels
    ? motorcycleManager.startLoading().then(() => {
        if (disposed) return;
        // Split 11-material GLB scooter meshes and batch all parked courtyard motorcycles reversibly (~330 -> ~12 draw calls!)
        bikesLotBatch = createReversibleParkedBikeBatch(bikesGroup, 'CourtyardBikesBatch');
      })
    : Promise.resolve();
  group.add(bikesGroup);

  // Mount Living World (West street animated traffic + realistic rigged GLB human NPCs + Kucing Kampus)
  const livingWorld = buildCourtyardLivingWorld(loadExternalModels, options.onNpcSpeak);
  group.add(livingWorld.group);

  // Mount Walkable Map Expansions (L2 Pasca Sarjana Classroom + Hits Radio 103.9 FM Studio + Lorong Fotokopi & Kios Kopi)
  const expansions = buildCourtyardExpansions();
  group.add(expansions.staticGroup, expansions.dynamicGroup);
  interactables.push(...expansions.interactables);

  // Mount Real-Life Walkable Jl. Ir. H. Juanda (Dago) -> Simpang Dago -> Jl. Dipati Ukur -> Gedung Baru UNIKOM Corridor
  // Wrapped in a dedicated toggleable cull zone so static batched meshes live outside 'DagoToUnikomStreetCorridor' AABB audit
  // yet still cull 100% cleanly whenever the player is indoors with the Lab door closed.
  const streetDetail = createDagoSurfaceDetail();
  const dagoToUnikom = buildDagoToUnikomStreetCorridor({
    streetDetail,
    loadExternalModels,
    windTimeUniform,
  });
  interactables.push(...dagoToUnikom.interactables);
  const dagoZoneGroup = new THREE.Group();
  dagoZoneGroup.name = 'DagoStreetCullZone';
  const bandungCity = buildBandungCityMap(streetDetail);
  dagoZoneGroup.add(dagoToUnikom.staticGroup, dagoToUnikom.dynamicGroup, bandungCity.group);
  group.add(dagoZoneGroup);

  const assetsReady = Promise.all([
    carLoadPromise,
    bikeLoadPromise,
    livingWorld.assetsReady,
    dagoToUnikom.assetsReady,
    ...treeLoadPromises,
  ]).then(() => undefined);

  // Wrap ALL Kampus Dago inner-courtyard meshes, lights, vehicles, foliage & expansions into a dedicated cull zone
  // so walking out onto Jl. Dipati Ukur releases 100% of Kampus Dago's draw calls, shadows & CPU updates while keeping
  // the shared sky dome, daylight rig, street traffic, and DagoStreetCullZone active.
  const kampusInnerGroup = new THREE.Group();
  kampusInnerGroup.name = 'KampusDagoInnerCullZone';
  for (const light of dagoToUnikom.persistentLights) {
    group.add(light);
  }
  const sharedWorldObjects = new Set<THREE.Object3D>([
    skyDomeHandle.mesh,
    courtyardHemi,
    courtyardSun,
    courtyardSun.target,
    courtyardSkyBounce,
    wcInteriorLight,
    ...dagoToUnikom.persistentLights,
    livingWorld.group,
    dagoZoneGroup,
  ]);
  for (const child of [...group.children]) {
    if (!sharedWorldObjects.has(child)) {
      kampusInnerGroup.add(child);
    }
  }
  group.add(kampusInnerGroup);

  // Preserve the campus silhouette and ground whenever the detailed courtyard is culled.
  const distantCampusBlocks: [number, number, number, number, number, number, number][] = [
    // X, Y, Z, width, height, depth, colour
    [11, -.22, 29.5, 78, .4, 113, 0x868377],
    [-5.5, .53, 62, 48, 1.2, 47.9, 0x928f84],
    [-3, .24, 19, 49, .5, 36, 0xb5afa1],
    [1.3, LAB_FLOOR_Y + 1.6, 0, 17.8, 3.2, 15.1, 0xe2ded2],
    [1.3, LAB_FLOOR_Y + 3.35, 0, 18.2, .38, 15.45, 0x838785],
    [-1, 2.7, 75, 40, 3.4, 9, 0xe1dcd1],
    [-1, 4.68, 75, 41, .63, 10, 0x984b36],
    [29, 3.52, 59, 18, 7.1, 12, 0xc4bdb1],
    [29, 7.32, 59, 19, .54, 13, 0x999890],
    [24, 3.52, 42, 8, 7.1, 22, 0xece8dc],
    [24, 7.32, 42, 9, .54, 23, 0xa49e94],
    [36, 3.4, 19, 20, 6.9, 14, 0xd4cec3],
    [36, 7.1, 19, 21, .54, 15, 0x818483],
    [7, 3.8, -6, 28, 7.7, 9, 0xded7cc],
    [7, 7.95, -6, 29, .64, 10, 0x965238],
  ];
  const distantCampus = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry()),
    trackMat(new THREE.MeshStandardMaterial({ roughness: .94 })), distantCampusBlocks.length);
  distantCampus.name = 'KampusDagoExterior';
  distantCampus.visible = false;
  distantCampus.receiveShadow = true;
  distantCampusBlocks.forEach(([x, y, z, w, h, d, color], i) => {
    distantCampus.setMatrixAt(i, new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
    distantCampus.setColorAt(i, new THREE.Color(color));
  });
  group.add(distantCampus);

  // Batch each toggleable outdoor zone separately so zone visibility culling hides 100% of its static batched meshes!
  const expansionsStaticBatch = batchStaticMeshes(expansions.staticGroup, {
    excludeObjects: interactables,
    batchNamePrefix: 'ExpansionsStaticBatch',
    mergeByColor: true,
  });
  const dagoStaticBatch = batchStaticMeshes(dagoZoneGroup, {
    excludeSubtrees: [
      dagoToUnikom.dynamicGroup,
      bandungCity.group,
      ...dagoToUnikom.dynamicSubtrees,
      ...dagoToUnikom.culledBuildingGroups,
    ],
    excludeObjects: interactables,
    batchNamePrefix: 'DagoStreetStaticBatch',
    // Merge color/roughness/metalness-only material variants into shared draw calls (identical shading)
    mergeByColor: true,
    includeTransparent: true,
    transparentGlassRenderOrder: 2,
  });
  let lastDagoColorBatchCheckSec = -1;
  const dynamicCourtyardSubtrees: THREE.Object3D[] = [
    lowQualityOptionalGroup,
    carLotGroup,
    bikesGroup,
    proceduralShadeFallback,
    driftingLeaves.mesh,
    betuahPortal.group,
    expansions.staticGroup,
    expansions.dynamicGroup,
    ...wcDoorPivots,
  ];
  const courtyardStaticBatch = batchStaticMeshes(kampusInnerGroup, {
    excludeSubtrees: dynamicCourtyardSubtrees,
    excludeObjects: interactables,
    batchNamePrefix: 'CourtyardStaticBatch',
    mergeByColor: true,
  });
  freezeStaticTransforms(expansions.staticGroup, []);
  freezeStaticTransforms(dagoZoneGroup, [dagoToUnikom.dynamicGroup, ...dagoToUnikom.dynamicSubtrees]);
  freezeStaticTransforms(kampusInnerGroup, dynamicCourtyardSubtrees);

  scene.add(group);

  const signals = buildCityTrafficSignals();
  dagoZoneGroup.add(signals.group);
  const allTrafficAgents = [
    ...livingWorld.trafficAgents,
    ...dagoToUnikom.trafficAgents,
  ];

  // =========================================================================
  // 13. UPDATE, QUALITY SCALING & CLEAN DISPOSAL
  // =========================================================================
  let currentQuality: GraphicsQuality = 'HIGH';
  let qualityAllowsShadows = true;
  let gateCulledKampusDetails = false;
  let fullCulledKampusInner = false;
  let forceAllVisibleForWarmup = false;
  const viewCuller = new ViewCuller();
  const viewCullTargets: ViewCullTarget[] = [];
  let viewCullReady = false;
  const ensureViewCullTargets = () => {
    if (viewCullReady) return;
    group.updateMatrixWorld(true);
    const occluders = BANDUNG_DUMMY_BUILDINGS.map((b) =>
      makeBuildingOccluder(
        b.cx,
        b.cz,
        b.width,
        b.depth,
        b.rotY,
        b.height,
        1.04 + getBandungElevationDeltaY(b.cx, b.cz)
      )
    );
    for (let i = 0; i < dagoToUnikom.culledBuildingGroups.length; i += 1) {
      const object = dagoToUnikom.culledBuildingGroups[i];
      const aabb = aabbFromObject(object);
      // Street zones are long merged batches: frustum-cull only, never occlusion-cull.
      viewCullTargets.push({ object, aabb, occlude: false });
    }
    viewCuller.setOccluders(occluders);
    viewCullReady = true;
  };

  const syncKampusInnerCulling = (px: number, pz: number, forceEvaluate = false) => {
    const outsideKampusGate = px < -31.0 || px > 54.0 || pz < -18.0 || pz > 74.0;
    const insideKampusGate = px > -28.5 && px < 50.0 && pz > -15.0 && pz < 70.0;
    if (forceEvaluate) {
      gateCulledKampusDetails = outsideKampusGate;
    } else if (!gateCulledKampusDetails && outsideKampusGate) {
      gateCulledKampusDetails = true;
    } else if (gateCulledKampusDetails && insideKampusGate) {
      gateCulledKampusDetails = false;
    }
    const wantGateDetails = !gateCulledKampusDetails;
    if (bikesGroup.visible !== wantGateDetails) bikesGroup.visible = wantGateDetails;
    if (expansions.staticGroup.visible !== wantGateDetails) {
      expansions.staticGroup.visible = wantGateDetails;
    }
    if (expansions.dynamicGroup.visible !== wantGateDetails) {
      expansions.dynamicGroup.visible = wantGateDetails;
    }

    const farFromKampusInner =
      (px < -27.5 && (pz < 12.0 || pz > 66.0)) || px > 58.0 || pz < -28.0 || pz > 82.0;
    const nearKampusInner =
      (px >= -25.5 && px <= 54.0 && pz >= -22.0 && pz <= 76.0) ||
      (px < -25.5 && px >= -52.0 && pz > 18.0 && pz < 62.0);
    if (forceEvaluate) {
      fullCulledKampusInner = farFromKampusInner;
    } else if (!fullCulledKampusInner && farFromKampusInner) {
      fullCulledKampusInner = true;
    } else if (fullCulledKampusInner && nearKampusInner) {
      fullCulledKampusInner = false;
    }
    const wantKampusInner = !fullCulledKampusInner;
    distantCampus.visible = !wantKampusInner;
    if (kampusInnerGroup.visible !== wantKampusInner) {
      kampusInnerGroup.visible = wantKampusInner;
    }
  };

  const setForceAllVisibleForWarmup = (forceAll: boolean, focus?: { x: number; z: number }) => {
    forceAllVisibleForWarmup = forceAll;
    dagoToUnikom.setForceAllVisibleForWarmup(forceAll, focus);
    bandungCity.setForceAllVisibleForWarmup(forceAll, focus);
    if (forceAll) {
      dagoZoneGroup.visible = true;
      kampusInnerGroup.visible = true;
      distantCampus.visible = false;
      carLotGroup.visible = true;
      bikesGroup.visible = true;
      expansions.staticGroup.visible = true;
      expansions.dynamicGroup.visible = true;
    } else {
      dagoZoneGroup.visible = Boolean(
        focus && (focus.x < -20 || focus.z < -10 || focus.z > 20)
      );
      if (focus) {
        syncKampusInnerCulling(focus.x, focus.z, true);
      } else {
        gateCulledKampusDetails = false;
        fullCulledKampusInner = false;
        kampusInnerGroup.visible = true;
        distantCampus.visible = false;
      }
      lowQualityOptionalGroup.visible = currentQuality !== 'LOW';
    }
  };

  const update = (
    dtSec: number,
    nowMs: number,
    outdoorBlend: number,
    glassDoorOpen: boolean,
    courtyardWcDoorsOpen: readonly boolean[] = [false, false, false, false],
    hitsRadioStation = 0,
    playerTrafficInput?: TrafficPlayerInput,
    renderDistance = 100,
    vehicleObstacles?: readonly TrafficVehicleObstacle[],
    camera?: THREE.Camera
  ): TrafficFrameResult | undefined => {
    const blend = THREE.MathUtils.clamp(outdoorBlend, 0, 1);
    const timeSec = nowMs * 0.001;
    const outdoorVisible = blend >= 0.05 || glassDoorOpen;

    // Zone-based outdoor culling:
    // 1) Skip far Jl. Dipati Ukur & UNIKOM buildings (including all DagoStreetStaticBatch meshes) when strictly indoors with Lab door closed
    if (!forceAllVisibleForWarmup && dagoZoneGroup.visible !== outdoorVisible) {
      dagoZoneGroup.visible = outdoorVisible;
    }
    // 2) Two-stage Kampus Dago inner courtyard culling when player exits Kampus Dago onto Jl. Dipati Ukur:
    //    Stage A (outside gate, x < -31.0): immediately release occluded inner classrooms, radio studio, kiosks & 40+ bikes
    //    Stage B (walled off North past HITS Radio z < 12.0 or South z > 66.0): release 100% of KampusDagoInnerCullZone!
    if (!forceAllVisibleForWarmup && playerTrafficInput) {
      syncKampusInnerCulling(playerTrafficInput.x, playerTrafficInput.z, false);
    }

    // Keep courtyardSun.castShadow invariant (controlled only by applyQuality) so NUM_DIR_LIGHT_SHADOWS never flips on door open!
    wcInteriorLight.intensity = kampusInnerGroup.visible ? 1.35 : 0;
    const wantSunShadow = qualityAllowsShadows && blend >= 0.05;
    if (wantSunShadow && playerTrafficInput) {
      // Snap shadow camera center to a 16m grid around player (frustum ±38m gives >=22m crisp shadows in every direction with 2.5x fewer rebuilds)
      const snapX = Math.round(playerTrafficInput.x / 16) * 16;
      const snapZ = Math.round(playerTrafficInput.z / 16) * 16;
      if (snapX !== lastSnappedSunX || snapZ !== lastSnappedSunZ) {
        lastSnappedSunX = snapX;
        lastSnappedSunZ = snapZ;
        courtyardSun.target.position.set(snapX, 0, snapZ);
        courtyardSun.position.set(snapX - 18, 36, snapZ + 14);
        courtyardSun.target.updateMatrixWorld();
        courtyardSun.shadow.camera.updateProjectionMatrix();
      }
    }

    let trafficResult: TrafficFrameResult | undefined;
    if (outdoorVisible) {
      windTimeUniform.value = timeSec;
      if (playerTrafficInput) {
        skyDomeHandle.mesh.position.set(playerTrafficInput.x, 6, playerTrafficInput.z);
      }
      skyDomeHandle.update(timeSec);
      livingWorld.update(
        dtSec,
        timeSec,
        outdoorVisible,
        false,
        playerTrafficInput,
        renderDistance,
        allTrafficAgents
      );
      if (kampusInnerGroup.visible && expansions.staticGroup.visible) {
        expansions.update(timeSec, hitsRadioStation);
      }
      dagoToUnikom.update(dtSec, timeSec, outdoorVisible, false, playerTrafficInput, renderDistance);
      if (!forceAllVisibleForWarmup && playerTrafficInput) {
        bandungCity.updateDistanceCulling(playerTrafficInput, renderDistance, currentQuality);
      }
      if (!forceAllVisibleForWarmup && camera) {
        ensureViewCullTargets();
        viewCuller.update(camera, viewCullTargets);
        const fogFar = scene.fog instanceof THREE.Fog ? scene.fog.far : undefined;
        // Both street builders cull by player radius. Keep a visible car's textured
        // LOD until its rear clears the fog, without waking traffic behind the camera.
        if (fogFar !== undefined) for (const agent of allTrafficAgents) {
          if (agent.kind === 'MOTOR' || agent.root.visible || isTrafficAgentInactive(agent)) continue;
          agent.root.visible = viewCuller.sphereInView(agent.root.position, agent.halfLength + 1, fogFar);
        }
        bandungCity.updateViewCulling(camera, fogFar);
      }
      if (timeSec <= 25) {
        if (lastDagoColorBatchCheckSec < 0 || Math.abs(timeSec - lastDagoColorBatchCheckSec) >= 0.5) {
          lastDagoColorBatchCheckSec = timeSec;
          dagoStaticBatch.refreshChangedMaterials();
          expansionsStaticBatch.refreshChangedMaterials();
          courtyardStaticBatch.refreshChangedMaterials();
        }
      } else if (lastDagoColorBatchCheckSec !== -999) {
        lastDagoColorBatchCheckSec = -999;
        dagoStaticBatch.sealColorBatches();
        expansionsStaticBatch.sealColorBatches();
        courtyardStaticBatch.sealColorBatches();
      }
      const crossingPeds = livingWorld.getRoadCrossingPedestrians();
      const mp = useMultiplayerStore.getState();
      const online = mp.connectionState === 'connected';
      const trafficTime = online ? multiplayerService.getSyncedNowMs() * .001 : timeSec;
      const sync = multiplayerService.traffic;
      const shared = online && mp.onlinePlayerIds.length > 1 && !document.hidden;
      const following = sync.begin(allTrafficAgents, shared ? mp.playerId : '',
        performance.now(), multiplayerService.sendTraffic);
      if (!following) sync.resume(restoreFuelQueue, allTrafficAgents);
      sync.drain((agent,hit)=>{
        if (hit.fall) knockDownTrafficMotorcyclist(agent,agent.root.position.x,agent.root.position.z,hit.fall,hit.dx,hit.dz);
        else trafficBody(agent).kick(hit.dx,hit.dz);
      });
      const densityWave = evaluateTrafficDensityWave(trafficTime);
      const effectiveDensity =
        currentQuality === 'LOW' ? Math.min(densityWave.level, 0.35) : densityWave.level;
      trafficResult = stepStreetTraffic(
        allTrafficAgents,
        dtSec,
        playerTrafficInput,
        crossingPeds,
        vehicleObstacles,
        effectiveDensity,
        following
      );
      signals.update(trafficTime);
      stepCityTraffic(allTrafficAgents, dtSec, playerTrafficInput, densityWave.level,
        trafficTime, crossingPeds, vehicleObstacles, trafficResult.horns,
        following ? () => sync.follow(dtSec,(a,down)=>{
          if (down) {
            a.knockdownCooldownSec=0;
            knockDownTrafficMotorcyclist(a,a.root.position.x,a.root.position.z,4);
          } else resetTrafficMotorcyclistToRiding(a);
        }) : undefined);
      // Post-step zero-clipping NPC-vs-traffic pass so cars advancing this frame never overlap any pedestrian
      livingWorld.resolveNpcsAgainstTraffic(allTrafficAgents);
      if (blend >= 0.05 && kampusInnerGroup.visible) {
        driftingLeaves.update(dtSec, timeSec);
        betuahPortal.update(timeSec, 1.0);
      }
    }

    // Broad cool fill keeps shaded shopfronts readable under the softer evening sun.
    courtyardHemi.intensity = 0.78 * blend;
    courtyardSun.intensity = glassDoorOpen ? Math.max(0.36, 0.78 * blend) : 0.78 * blend;
    courtyardSkyBounce.intensity = 0.12 * blend;

    // Smoothly swing all 4 hinged UNIKOM Restroom Wing WC doors inward East (+Y)
    if (kampusInnerGroup.visible) {
      const doorLerp = Math.min(1, Math.max(0.01, dtSec * 9.5));
      for (let i = 0; i < wcDoorPivots.length; i += 1) {
        const targetAngle = courtyardWcDoorsOpen[i] ? Math.PI * 0.52 : 0;
        const diff = targetAngle - wcDoorAngles[i];
        if (Math.abs(diff) > 0.0004) {
          wcDoorAngles[i] = THREE.MathUtils.lerp(wcDoorAngles[i], targetAngle, doorLerp);
          wcDoorPivots[i].rotation.y = wcDoorAngles[i];
        } else if (wcDoorAngles[i] !== targetAngle) {
          wcDoorAngles[i] = targetAngle;
          wcDoorPivots[i].rotation.y = targetAngle;
        }
      }
    }
    return trafficResult;
  };

  const applyQuality = (quality: GraphicsQuality) => {
    currentQuality = quality;
    skyDomeHandle.setQuality(quality);
    bandungCity.applyQuality(quality);
    dagoToUnikom.applyQuality(quality);
    livingWorld.applyQuality(quality);
    if (quality === 'LOW') {
      qualityAllowsShadows = false;
      courtyardSun.castShadow = false;
      lowQualityOptionalGroup.visible = false;
      driftingLeaves.setVisible(false);
    } else if (quality === 'MEDIUM') {
      qualityAllowsShadows = true;
      courtyardSun.castShadow = true;
      courtyardSun.shadow.radius = 2.0;
      lowQualityOptionalGroup.visible = true;
      driftingLeaves.setVisible(true);
      if (courtyardSun.shadow.mapSize.width !== 1024) {
        courtyardSun.shadow.mapSize.set(1024, 1024);
        courtyardSun.shadow.map?.dispose();
        courtyardSun.shadow.map = null;
      }
    } else {
      qualityAllowsShadows = true;
      courtyardSun.castShadow = true;
      courtyardSun.shadow.radius = 2.6;
      lowQualityOptionalGroup.visible = true;
      driftingLeaves.setVisible(true);
      const targetShadowSize = 2048;
      if (courtyardSun.shadow.mapSize.width !== targetShadowSize) {
        courtyardSun.shadow.mapSize.set(targetShadowSize, targetShadowSize);
        courtyardSun.shadow.map?.dispose();
        courtyardSun.shadow.map = null;
      }
    }
  };

  const dispose = () => {
    disposed = true;
    scene.remove(group);
    signals.dispose();
    distantCampus.dispose();
    courtyardStaticBatch.dispose();
    expansionsStaticBatch.dispose();
    dagoStaticBatch.dispose();
    bikesLotBatch?.dispose();
    livingWorld.dispose();
    expansions.dispose();
    bandungCity.dispose();
    dagoToUnikom.dispose();
    skyDomeHandle.dispose();
    driftingLeaves.dispose();
    betuahPortal.dispose();
    vehicleResources.dispose();
    carManager.dispose();
    motorcycleManager.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  const resolveTrafficCollision = (
    x: number,
    z: number,
    playerRadius: number,
    playerGroundY: number,
    holdPlayer = false
  ): TrafficCollisionResult =>
    resolvePlayerAgainstTraffic(x, z, playerRadius, playerGroundY, allTrafficAgents, holdPlayer);

  const resolveCarTrafficCollision = (
    car: CarObb2D,
    carGroundY: number
  ): TrafficCollisionResult =>
    resolveCarObbAgainstTraffic(car, carGroundY, allTrafficAgents);

  const knockDownTrafficMotorNearPoint = (
    worldX: number,
    worldZ: number,
    dirX: number,
    dirZ: number,
    impactSpeed: number,
    maxRange = 2.65
  ): { agentId: string; x: number; y: number; z: number } | null => {
    let bestIdx = -1;
    let bestDist = maxRange;
    for (let i = 0; i < allTrafficAgents.length; i += 1) {
      const a = allTrafficAgents[i];
      if (a.kind !== 'MOTOR' || (a.riderState ?? 'RIDING') !== 'RIDING') continue;
      const dx = a.root.position.x - worldX;
      const dz = a.root.position.z - worldZ;
      const dist = Math.hypot(dx, dz);
      if (dist < bestDist) {
        if (dist > 0.35) {
          const dot = (dx * dirX + dz * dirZ) / dist;
          if (dot < 0.2) continue;
        }
        bestDist = dist;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) return null;
    const target = allTrafficAgents[bestIdx];
    const ok = knockDownTrafficMotorcyclist(
      target,
      worldX,
      worldZ,
      impactSpeed,
      dirX * impactSpeed,
      dirZ * impactSpeed
    );
    if (!ok) return null;
    multiplayerService.traffic.report(target.id,dirX*impactSpeed,dirZ*impactSpeed,impactSpeed);
    return {
      agentId: target.id,
      x: target.root.position.x,
      y: target.root.position.y + 1.1,
      z: target.root.position.z,
    };
  };

  return {
    group,
    interactables,
    assetsReady,
    setForceAllVisibleForWarmup,
    update,
    resolveTrafficCollision,
    resolveCarTrafficCollision,
    knockDownTrafficMotorNearPoint,
    getInteractiveNpcs: livingWorld.getInteractiveNpcs,
    interactWithNpc: livingWorld.interactWithNpc,
    punchNpc: livingWorld.punchNpc,
    notifyNpcEmote: livingWorld.notifyNpcEmote,
    notifyNpcHorn: livingWorld.notifyNpcHorn,
    checkMotorcycleNpcHit: livingWorld.checkMotorcycleNpcHit,
    resolveNpcCollision: livingWorld.resolveNpcCollision,
    applyQuality,
    dispose,
  };
}
