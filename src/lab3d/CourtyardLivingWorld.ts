import { TOMORO_SHIFT_Z } from './tomoroFrontage';
import { BANDUNG_ROAD_SEGMENTS } from './BandungRoadNetwork';
import { beginCityRoute } from './cityTrafficRoutes';
import { batchStaticMeshes, type StaticBatchResult } from './scenePerfUtils';
import * as THREE from 'three';
import type { GraphicsQuality } from '../store/useLabStore';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
  COURTYARD_SOUTH_OFFSET,
  COURTYARD_UPPER_Y,
  COURTYARD_PARKING_Y,
  DIPATI_UKUR_SHIFT_X,
  PLAYER_EYE_HEIGHT,
  getCourtyardGroundY,
} from './labLayout';
import {
  applyNpcMultiBoneRagdollPose,
  checkVehicleObbVsNpc,
  createNpcRagdollSpringState,
  createNpcRagdollState,
  evaluateNpcVehicleImpact,
  extractNpcRagdollBoneRig,
  resetNpcRagdollSpringState,
  stepNpcRagdollBody,
  type NpcRagdollBoneRig,
  type NpcRagdollSpringState,
  type NpcRagdollState,
  type NpcVehicleImpactResult,
} from './NpcVehicleRagdoll';
import {
  createOpenSourceCarManager,
  repairWorldCarById,
  type OpenSourceCarVariant,
} from './OpenSourceCarLoader';
import {
  createOpenSourceMotorcycleManager,
  type OpenSourceBikeVariant,
} from './OpenSourceMotorcycleLoader';
import { getRiderSeatOffsets } from './DrivableMotorcycleController';
import {
  collectCharacterDetailLod,
  shareClonedSkeletons,
  updateCharacterDetailLod,
  type CharacterDetailLod,
} from './skinnedCloneUtils';
import {
  DEFAULT_ROAD_MAX_X,
  DEFAULT_ROAD_MIN_X,
  isTrafficAgentInactive,
  resolveNpcAgainstTraffic,
  stepStreetTraffic,
} from './StreetTrafficSystem';
import { stepCityTraffic } from './cityTrafficRoutes';
import { pertaminaApproach, startPertaminaQueue } from './pertaminaFuelQueue';
import {
  type TrafficAgent,
  type TrafficEmergencyLightRig,
  type TrafficEmergencyRole,
  type TrafficPedestrianInput,
  type TrafficRiderRigLimbs,
} from './StreetTrafficSystem';
import {
  createSeatedTypingClip,
  sanitizeRpmClip,
  type AvatarVariant,
} from './RemoteAvatarManager';
import {
  NPC_HUMAN_RADIUS,
  computeNpcHitOutcome,
  getNpcPersona,
  pickNpcDialogueLine,
  resolveActorAgainstNpcs,
  type InteractiveNpcSnapshot,
  type NpcBumpSource,
  type NpcBubbleTone,
  type NpcCollisionResult,
  type NpcHitEffect,
  type NpcInteractContext,
  type NpcInteractOutcome,
  type NpcMood,
  type NpcPersona,
  type NpcTrigger,
} from './NpcInteractionSystem';
import { isMotorcyclePositionIndoors } from './DrivableMotorcycleController';
import type { PlayerEmoteId } from '../multiplayer/types';

export interface LivingWorldHandle {
  group: THREE.Group;
  trafficAgents: TrafficAgent[];
  assetsReady: Promise<void>;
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
  getRoadCrossingPedestrians: () => TrafficPedestrianInput[];
  resolveNpcsAgainstTraffic: (agents: readonly TrafficAgent[], nowMs?: number) => void;
  applyQuality: (quality: GraphicsQuality) => void;
  update: (
    dtSec: number,
    timeSec: number,
    outdoorVisible: boolean,
    stepOwnTraffic?: boolean,
    playerPos?: { x: number; z: number },
    renderDistance?: number,
    externalTrafficAgents?: readonly TrafficAgent[]
  ) => void;
  dispose: () => void;
}

interface NpcVoiceWaveHandle {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  mat: THREE.SpriteMaterial;
  tone: NpcBubbleTone;
  timerSec: number;
  lastPhaseBucket: number;
}

interface NpcAccessorySpec {
  backpackColor?: number;
  toteBagColor?: number;
  lanyard?: boolean;
  almamaterCrest?: boolean;
  glasses?: boolean;
  headphones?: boolean;
  baseballCapColor?: number;
  propInHand?: 'phone' | 'coffee' | 'folder';
}

interface CampusCatAnim {
  id: string;
  root: THREE.Group;
  persona: NpcPersona;
  torso: THREE.Mesh;
  tailPivot: THREE.Group;
  head: THREE.Group;
  phase: number;
  talkCount: number;
  serviceCooldownUntilMs: number;
  happyTimerSec: number;
  startleTimerSec: number;
  bubble: NpcVoiceWaveHandle | null;
}

type NpcBehavior = 'STANDING_IDLE' | 'SEATED_BENCH' | 'PATROL_WALK' | 'CROSSWALK_CROSS';

interface NpcPatrolSpec {
  destinationZ?: number;
  axis: 'x' | 'z';
  min: number;
  max: number;
  speed: number;
  dir: 1 | -1;
}

function lerpAngle(current: number, target: number, alpha: number) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

interface NpcCrossingSpec {
  sidewalkZ?: number;
  returningToCrossing?: boolean;
  minX: number;
  maxX: number;
  z: number;
  speed: number;
  dir: 1 | -1;
  waitSec: number;
  roadMinX: number;
  roadMaxX: number;
  curbY: number;
  roadY: number;
}

// Stay on one continuous sidewalk. The RP junction splits the two walks.
const campusCrossings = [-65.4, -63.4, -61.8, -13.2];
const shopCrossings = [-175.5, -196.5, -233.5];

function planSidewalkTrip(c: NpcCrossingSpec, z: number) {
  const campus = z > -119.2;
  const min = campus ? -108 : -236;
  const max = campus ? -6 : -131;
  const direction = z < min + 10 ? 1 : z > max - 10 ? -1 : Math.random() < .5 ? -1 : 1;
  c.sidewalkZ = THREE.MathUtils.clamp(z + direction * (8 + Math.random() * 25), min, max);
  c.returningToCrossing = false;
}

function walkSidewalk(slot: RealisticNpcSlot, c: NpcCrossingSpec, dt: number) {
  const p = slot.root.position;
  const dz = c.sidewalkZ! - p.z;
  const step = c.speed * dt;
  p.z += THREE.MathUtils.clamp(dz, -step, step);
  const curb = c.dir === 1 ? c.minX : c.maxX;
  p.x += THREE.MathUtils.clamp(curb - p.x, -step, step);
  slot.homeX = curb;
  slot.homeZ = p.z;
  slot.homeY = p.y = c.curbY;
  slot.root.rotation.y = lerpAngle(slot.root.rotation.y, dz > 0 ? 0 : Math.PI, Math.min(1, dt * 6));
  if (Math.abs(dz) > step || Math.abs(curb - p.x) > .1) return;
  if (c.returningToCrossing) {
    c.sidewalkZ = undefined;
    slot.pauseTimerSec = .4 + Math.random() * c.waitSec;
  } else if (Math.random() < .34) {
    planSidewalkTrip(c, p.z);
    slot.pauseTimerSec = Math.random() * 3;
  } else {
    const stops = p.z > -119.2 ? campusCrossings : shopCrossings;
    const nearby = stops.filter(z => z !== c.z && Math.abs(z - p.z) < 42);
    const choices = nearby.length ? nearby : stops;
    c.z = choices[Math.floor(Math.random() * choices.length)];
    c.sidewalkZ = c.z;
    c.returningToCrossing = true;
    slot.pauseTimerSec = Math.random() * 2;
  }
}

interface RealisticNpcSlot {
  name: string;
  persona: NpcPersona;
  root: THREE.Group;
  fallback: THREE.Group;
  variant: AvatarVariant;
  behavior: NpcBehavior;
  outfitTopHex?: number;
  outfitBottomHex?: number;
  addSatpamCap?: boolean;
  accessories?: NpcAccessorySpec;
  heightScale?: number;
  timeOffset: number;
  patrol?: NpcPatrolSpec;
  crossing?: NpcCrossingSpec;
  pauseTimerSec: number;
  crossingCommitted: boolean;
  mixer: THREE.AnimationMixer | null;
  animAccumSec: number;
  riggedModel: THREE.Object3D | null;
  idleAction: THREE.AnimationAction | null;
  walkAction: THREE.AnimationAction | null;
  seatedAction: THREE.AnimationAction | null;
  activeClipKind: 'idle' | 'walk' | 'seated';
  headBone: THREE.Object3D | null;
  rightArmBone: THREE.Object3D | null;
  leftArmBone: THREE.Object3D | null;
  ragdollRig: NpcRagdollBoneRig | null;
  detailLod: CharacterDetailLod | null;
  ragdollSpring: NpcRagdollSpringState;
  ragdoll: NpcRagdollState | null;
  homeX: number;
  homeY: number;
  homeZ: number;
  homeYaw: number;
  mood: NpcMood;
  hp: number;
  stateTimerSec: number;
  gestureTimerSec: number;
  talkCount: number;
  serviceCooldownUntilMs: number;
  proximityGreetCooldownUntilMs: number;
  hitCooldownUntilMs: number;
  bumpCooldownUntilMs: number;
  fleeDirX: number;
  fleeDirZ: number;
  knockVelX: number;
  knockVelZ: number;
  returningHome: boolean;
  bubble: NpcVoiceWaveHandle | null;
}

interface PreparedNpcTemplate {
  scene: THREE.Group;
  scale: number;
  groundOffsetY: number;
  restHipsY: number;
  idleClip: THREE.AnimationClip;
  walkClip: THREE.AnimationClip;
  seatedClip: THREE.AnimationClip;
}

const NPC_VARIANT_URLS: Record<
  AvatarVariant,
  { model: string; idle: string; walk: string; targetHeight: number }
> = {
  male: {
    model: '/models/avatars/technician-male.glb',
    idle: '/models/animations/M_Standing_Idle_001.glb',
    walk: '/models/animations/M_Walk_001.glb',
    targetHeight: 1.7,
  },
  female: {
    model: '/models/avatars/technician-female.glb',
    idle: '/models/animations/F_Standing_Idle_Variations_001.glb',
    walk: '/models/animations/F_Walk_002.glb',
    targetHeight: 1.6,
  },
};

function disposeClonedScene(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.userData?.npcOwnedMaterial) {
        m.dispose();
      }
    }
  });
}

function disposeTemplateScene(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m) continue;
      for (const value of Object.values(m)) {
        if (value && typeof value === 'object' && (value as THREE.Texture).isTexture) {
          (value as THREE.Texture).dispose();
        }
      }
      m.dispose();
    }
  });
}

/**
 * Builds realistic animated life in the UNIKOM courtyard & Bandung street corridor:
 * 1) Jl. Ir. H. Juanda (Dago) West street traffic (Bandung green Angkot, sedans, hatchback & motorcycles)
 * 2) Realistic rigged 3D GLB human NPCs with skeletal animations (zero blocky box people!):
 *    - Pak Satpam guarding Pos Satpam with security cap & skeletal standing idle
 *    - 3 UNIKOM students (male & female) seated naturally on courtyard tree-ring benches
 *    - 2 walking campus pedestrians strolling along Jl. Ir. H. Juanda & Jl. Dipati Ukur sidewalks
 * 3) Relaxed Kucing Kampus curling/napping beside the tree-ring bench
 */
export function buildCourtyardLivingWorld(
  loadExternalModels = true,
  onNpcSpeak?: (event: NpcInteractOutcome) => void
): LivingWorldHandle {
  const S = COURTYARD_SOUTH_OFFSET;
  const group = new THREE.Group();
  group.name = 'CourtyardLivingWorld';

  let disposed = false;
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const loadedTemplates: THREE.Group[] = [];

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

  // Shared vehicle & prop materials
  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.9 }));
  const rimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.35, metalness: 0.6 }));
  const glassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.22, metalness: 0.35 }));
  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 0.55 })
  );
  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xb91c1c, emissiveIntensity: 0.5 })
  );
  const angkotGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x158a55, roughness: 0.36, metalness: 0.2 }));
  const angkotOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.4 }));
  const carWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.24 }));
  const carSilverMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.45 }));
  const carRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.34, metalness: 0.26 }));
  const carBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.34, metalness: 0.26 }));
  const darkMetalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.55, metalness: 0.5 }));

  // Organic fallback & prop materials (for Pak Satpam cap & Kucing Kampus)
  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdca57c, roughness: 0.72 }));
  const satpamNavyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x102a56, roughness: 0.72 }));
  const satpamGoldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.34, metalness: 0.58 }));
  const shoeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.82 }));
  const catOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.88 }));
  const catCreamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.88 }));
  const catNoseMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.6 }));

  // =========================================================================
  // 1. ANIMATED WEST STREET TRAFFIC (JL. DIPATI UKUR — GLB CARS & MOTORCYCLES)
  // =========================================================================
  const trafficGroup = new THREE.Group();
  trafficGroup.name = 'WestStreetAnimatedTraffic';
  const streetSurfaceY = COURTYARD_UPPER_Y + 0.02;
  const trafficAgents: TrafficAgent[] = [];
  const trafficCarManager = createOpenSourceCarManager();
  const trafficBikeManager = createOpenSourceMotorcycleManager();

  const brakeGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff2222,
      emissive: 0xff1111,
      emissiveIntensity: 3.1,
      roughness: 0.18,
    })
  );
  const riderHairMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.86 }));
  const riderJeansMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.82 }));
  const riderGloveMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.72 }));
  const riderBackpackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 }));
  const riderVisorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.12,
      metalness: 0.35,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    })
  );
  const riderJacketPalette = [0x16a34a, 0x2563eb, 0x9f1239, 0x334155].map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.68 }))
  );
  const riderHelmetPalette = [0xf8fafc, 0x0f766e, 0xdc2626, 0x1e293b].map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.24, metalness: 0.25 }))
  );

  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12));
  const rimGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 10));
  const bikeWheelGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.11, 10));
  const riderUpperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.048, 0.22, 4, 8));
  const riderForeArmGeo = trackGeo(new THREE.CapsuleGeometry(0.042, 0.22, 4, 8));
  const riderHandGeo = trackGeo(new THREE.SphereGeometry(0.046, 8, 8));
  const riderJointGeo = trackGeo(new THREE.SphereGeometry(0.052, 8, 8));
  const riderShoeGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.08, 0.22));
  const riderHelmetGeo = trackGeo(new THREE.SphereGeometry(0.15, 14, 12));
  const riderVisorGeo = trackGeo(
    new THREE.CylinderGeometry(0.156, 0.156, 0.072, 14, 1, true, -Math.PI * 0.36, Math.PI * 0.72)
  );
  const riderUpAxis = new THREE.Vector3(0, 1, 0);

  const connectLimb = (
    parent: THREE.Object3D,
    a: THREE.Vector3,
    b: THREE.Vector3,
    rTop: number,
    rBot: number,
    mat: THREE.Material
  ) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 1e-4) return;
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(rTop, rBot, len, 8)),
      mat
    );
    mesh.position.addVectors(a, b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(riderUpAxis, dir.normalize());
    parent.add(mesh);
  };

  // Only batch rigid parts that share one transform. Hands, transparent
  // visors, bones and the separately articulated crash rig stay independent.
  const propBatches: StaticBatchResult[] = [];
  const rigidProp = (root: THREE.Group) => {
    const batch = batchStaticMeshes(root, {
      mergeByColor: true, preserveIndices: true, batchNamePrefix: root.name,
    });
    batch.sealColorBatches();
    propBatches.push(batch);
    return root;
  };
  const riderModels = new Map<string, THREE.Group>();
  const buildRealisticMotorcycleRider = (
    variant: OpenSourceBikeVariant,
    jacketIdx: number,
    helmetIdx: number,
    hasBackpack: boolean
  ): THREE.Group => {
    const key = [variant, jacketIdx, helmetIdx, hasBackpack].join('/');
    const template = riderModels.get(key);
    if (template) return template.clone();
    const rider = new THREE.Group();
    rider.name = 'MotorcycleRiderRig';
    const jacketMat = riderJacketPalette[jacketIdx % riderJacketPalette.length];
    const helmetMat = riderHelmetPalette[helmetIdx % riderHelmetPalette.length];

    const isScooter = variant === 'MATIC' || variant === 'SCOOPY_RETRO' || variant === 'MAXI';
    const seatSpec = getRiderSeatOffsets(variant);
    const seatY = variant === 'MAXI' ? 0.68 : variant === 'STREET' ? 0.62 : 0.64;
    const seatZ = -seatSpec.saddleBackZ;
    const gripX = seatSpec.handlebarGrip.x;
    const gripY = seatSpec.handlebarGrip.y;
    const gripZ = -seatSpec.handlebarGrip.z;
    const footX = isScooter ? 0.14 : 0.17;
    const footY = isScooter ? 0.27 : 0.34;
    const footZ = isScooter ? 0.08 : -0.04;

    const pelvisPos = new THREE.Vector3(0, seatY + 0.08, seatZ);
    const chestPos = new THREE.Vector3(0, seatY + 0.48, seatZ + (isScooter ? 0.07 : 0.14));
    const neckPos = new THREE.Vector3(0, seatY + 0.6, seatZ + (isScooter ? 0.09 : 0.17));
    const headPos = new THREE.Vector3(0, seatY + 0.73, seatZ + (isScooter ? 0.11 : 0.19));

    // Connected pelvis -> torso -> neck -> helmet + curved flush visor
    const pelvis = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.145, 10, 8)), riderJeansMat);
    pelvis.scale.set(1.15, 0.85, 1.0);
    pelvis.position.copy(pelvisPos);
    rider.add(pelvis);
    connectLimb(rider, pelvisPos, chestPos, 0.15, 0.13, jacketMat);
    const chestCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.15, 10, 8)), jacketMat);
    chestCap.scale.set(1.22, 0.78, 0.85);
    chestCap.position.copy(chestPos);
    rider.add(chestCap);
    connectLimb(rider, chestPos, neckPos, 0.055, 0.065, skinMat);

    const helmet = new THREE.Mesh(riderHelmetGeo, helmetMat);
    helmet.position.copy(headPos);
    const visor = new THREE.Mesh(riderVisorGeo, riderVisorMat);
    visor.position.set(headPos.x, headPos.y - 0.01, headPos.z);
    rider.add(helmet, visor);

    if (hasBackpack) {
      const pack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.32, 0.13)), riderBackpackMat);
      pack.position.set(0, seatY + 0.34, seatZ - 0.14);
      pack.rotation.x = isScooter ? 0.18 : 0.32;
      rider.add(pack);
    }

    // Connected point-to-point Left & Right Arms (shoulder -> elbow -> hand gripping handlebar)
    // and Legs (hip -> knee -> ankle -> sneaker resting on footboard/footpeg)
    for (const side of [-1, 1] as const) {
      const shoulderPos = new THREE.Vector3(side * 0.18, chestPos.y - 0.02, chestPos.z - 0.01);
      const handPos = new THREE.Vector3(side * gripX, gripY, gripZ);
      const elbowPos = new THREE.Vector3(
        side * (gripX + 0.02),
        (shoulderPos.y + handPos.y) * 0.5 - 0.09,
        (shoulderPos.z + handPos.z) * 0.5 - 0.02
      );

      const shJoint = new THREE.Mesh(riderJointGeo, jacketMat);
      shJoint.position.copy(shoulderPos);
      const elJoint = new THREE.Mesh(riderJointGeo, jacketMat);
      elJoint.scale.setScalar(0.84);
      elJoint.position.copy(elbowPos);
      const hand = new THREE.Mesh(riderHandGeo, riderGloveMat);
      hand.name = side < 0 ? 'RiderLeftHand' : 'RiderRightHand';
      hand.position.copy(handPos);
      connectLimb(rider, shoulderPos, elbowPos, 0.048, 0.044, jacketMat);
      connectLimb(rider, elbowPos, handPos, 0.042, 0.036, jacketMat);
      rider.add(shJoint, elJoint, hand);

      const hipPos = new THREE.Vector3(side * 0.11, pelvisPos.y - 0.03, pelvisPos.z + 0.02);
      const anklePos = new THREE.Vector3(side * footX, footY + 0.04, footZ);
      const kneePos = new THREE.Vector3(
        side * (footX + 0.04),
        isScooter ? seatY - 0.04 : seatY - 0.06,
        isScooter ? seatZ + 0.3 : seatZ + 0.28
      );

      const knJoint = new THREE.Mesh(riderJointGeo, riderJeansMat);
      knJoint.scale.setScalar(1.1);
      knJoint.position.copy(kneePos);
      const shoe = new THREE.Mesh(riderShoeGeo, shoeMat);
      shoe.position.set(anklePos.x, footY, anklePos.z + 0.05);
      connectLimb(rider, hipPos, kneePos, 0.064, 0.056, riderJeansMat);
      connectLimb(rider, kneePos, anklePos, 0.054, 0.044, riderJeansMat);
      rider.add(knJoint, shoe);
    }

    riderModels.set(key, rigidProp(rider));
    return rider.clone();
  };

  // Shared geometries for articulated dismounted motorcycle riders (zero per-bike geometry bloat)
  const dismountPelvisGeo = trackGeo(new THREE.SphereGeometry(0.145, 10, 8));
  const dismountTorsoGeo = trackGeo(new THREE.CylinderGeometry(0.155, 0.132, 0.44, 10));
  const dismountChestGeo = trackGeo(new THREE.SphereGeometry(0.15, 10, 8));
  const dismountNeckGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.06, 0.12, 8));
  const dismountUpperArmGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.041, 0.28, 8));
  const dismountLowerArmGeo = trackGeo(new THREE.CylinderGeometry(0.041, 0.035, 0.27, 8));
  const dismountUpperLegGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.056, 0.42, 8));
  const dismountLowerLegGeo = trackGeo(new THREE.CylinderGeometry(0.054, 0.043, 0.41, 8));
  const dismountPackGeo = trackGeo(new THREE.BoxGeometry(0.26, 0.32, 0.13));

  const buildDismountedMotorcycleRider = (
    jacketIdx: number,
    helmetIdx: number,
    hasBackpack: boolean
  ): { group: THREE.Group; limbs: TrafficRiderRigLimbs } => {
    const group = new THREE.Group();
    group.name = 'MotorcycleDismountedRiderRig';
    group.visible = false;

    // bodyPivot sits at hip height (0.88m when standing, 0.16m when flat on asphalt) so tumble & stand stay flush with y=0
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.88, 0);
    group.add(bodyPivot);

    const jacketMat = riderJacketPalette[jacketIdx % riderJacketPalette.length];
    const helmetMat = riderHelmetPalette[helmetIdx % riderHelmetPalette.length];

    const pelvis = new THREE.Mesh(dismountPelvisGeo, riderJeansMat);
    pelvis.scale.set(1.12, 0.85, 0.96);
    pelvis.position.set(0, 0.0, 0);

    const torso = new THREE.Mesh(dismountTorsoGeo, jacketMat);
    torso.position.set(0, 0.26, 0);

    const chest = new THREE.Mesh(dismountChestGeo, jacketMat);
    chest.scale.set(1.22, 0.78, 0.86);
    chest.position.set(0, 0.48, 0);

    const neck = new THREE.Mesh(dismountNeckGeo, skinMat);
    neck.position.set(0, 0.59, 0.01);

    const helmet = new THREE.Mesh(riderHelmetGeo, helmetMat);
    helmet.position.set(0, 0.73, 0.01);
    const visor = new THREE.Mesh(riderVisorGeo, riderVisorMat);
    visor.position.set(0, 0.72, 0.01);

    bodyPivot.add(pelvis, torso, chest, neck, helmet, visor);

    if (hasBackpack) {
      const pack = new THREE.Mesh(dismountPackGeo, riderBackpackMat);
      pack.position.set(0, 0.29, -0.15);
      bodyPivot.add(pack);
    }

    const buildArmPivot = (side: -1 | 1): THREE.Group => {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.2, 0.46, 0);
      const shoulder = new THREE.Mesh(riderJointGeo, jacketMat);
      const upper = new THREE.Mesh(dismountUpperArmGeo, jacketMat);
      upper.position.set(0, -0.14, 0);
      const elbow = new THREE.Mesh(riderJointGeo, jacketMat);
      elbow.scale.setScalar(0.84);
      elbow.position.set(0, -0.28, 0);
      const lower = new THREE.Mesh(dismountLowerArmGeo, jacketMat);
      lower.position.set(0, -0.415, 0.01);
      const hand = new THREE.Mesh(riderHandGeo, riderGloveMat);
      hand.position.set(0, -0.55, 0.015);
      armPivot.add(shoulder, upper, elbow, lower, hand);
      bodyPivot.add(armPivot);
      return armPivot;
    };

    const buildLegPivot = (side: -1 | 1): THREE.Group => {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.11, -0.04, 0);
      const upper = new THREE.Mesh(dismountUpperLegGeo, riderJeansMat);
      upper.position.set(0, -0.21, 0);
      const knee = new THREE.Mesh(riderJointGeo, riderJeansMat);
      knee.scale.setScalar(1.08);
      knee.position.set(0, -0.42, 0);
      const lower = new THREE.Mesh(dismountLowerLegGeo, riderJeansMat);
      lower.position.set(0, -0.625, 0);
      const shoe = new THREE.Mesh(riderShoeGeo, shoeMat);
      shoe.position.set(0, -0.805, 0.05);
      legPivot.add(upper, knee, lower, shoe);
      bodyPivot.add(legPivot);
      return legPivot;
    };

    const leftArm = buildArmPivot(-1);
    const rightArm = buildArmPivot(1);
    const leftLeg = buildLegPivot(-1);
    const rightLeg = buildLegPivot(1);

    return {
      group,
      limbs: {
        bodyPivot,
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
      },
    };
  };

  const addWheelPair = (
    parent: THREE.Group,
    wheels: THREE.Mesh[],
    halfTrack: number,
    zPos: number,
    yPos = 0.3
  ) => {
    for (const wx of [-halfTrack, halfTrack]) {
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wx, yPos, zPos);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      tire.add(rim);
      parent.add(tire);
      wheels.push(tire);
    }
  };

  const DIPATI_UKUR_TRAFFIC_MIN_Z = -279;
  const DIPATI_UKUR_TRAFFIC_MAX_Z = 84;

  const buildBandungAngkot = (
    id: string,
    x: number,
    z: number,
    dirZ: 1 | -1,
    speed: number,
    rushHourThreshold?: number
  ) => {
    const v = new THREE.Group();
    v.name = id;
    const isPool = rushHourThreshold !== undefined;
    v.position.set(x, streetSurfaceY, isPool ? DIPATI_UKUR_TRAFFIC_MIN_Z - 85 : z);
    v.rotation.y = dirZ === 1 ? 0 : Math.PI;
    if (isPool) v.visible = false;
    const pitchGroup = new THREE.Group();
    v.add(pitchGroup);

    const fallbackGroup = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.66, 1.44, 3.6)), angkotGreenMat);
    body.position.set(0, 1.06, -0.1);
    const nose = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.62, 0.72, 0.52)), angkotGreenMat);
    nose.position.set(0, 0.7, 1.88);
    const stripeL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.26, 3.1)), angkotOrangeMat);
    stripeL.position.set(0.84, 0.82, -0.05);
    const stripeR = stripeL.clone();
    stripeR.position.x = -0.84;
    const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.48, 0.56, 0.08)), glassMat);
    windshield.position.set(0, 1.38, 1.72);
    windshield.rotation.x = -0.24;
    const sideGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.7, 0.52, 2.7)), glassMat);
    sideGlass.position.set(0, 1.42, -0.2);

    for (const lx of [-0.56, 0.56]) {
      const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.14, 0.06)), headlightMat);
      hl.position.set(lx, 0.66, 2.15);
      const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.16, 0.06)), taillightMat);
      tl.position.set(lx, 0.72, -1.92);
      fallbackGroup.add(hl, tl);
    }

    fallbackGroup.add(body, nose, stripeL, stripeR, windshield, sideGlass);
    addWheelPair(fallbackGroup, wheels, 0.82, 1.25);
    addWheelPair(fallbackGroup, wheels, 0.82, -1.18);
    pitchGroup.add(fallbackGroup);

    const brakeLights: THREE.Object3D[] = [];
    for (const lx of [-0.56, 0.56]) {
      const bl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.14, 0.06)), brakeGlowMat);
      bl.position.set(lx, 0.72, -1.94);
      bl.visible = false;
      fallbackGroup.add(bl);
      brakeLights.push(bl);
    }

    const agent: TrafficAgent = {
      id,
      kind: 'ANGKOT',
      root: v,
      pitchGroup,
      brakeLights,
      wheels,
      laneX: x,
      dirZ,
      minZ: DIPATI_UKUR_TRAFFIC_MIN_Z,
      maxZ: DIPATI_UKUR_TRAFFIC_MAX_Z,
      roadMinX: -44.45 + DIPATI_UKUR_SHIFT_X,
      roadMaxX: -34.05 + DIPATI_UKUR_SHIFT_X,
      cruiseSpeed: speed,
      currentSpeed: isPool ? 0 : speed,
      halfWidth: 0.8,
      halfLength: 2.02,
      hornCooldownSec: 0,
      blockedTimeSec: 0,
      pitchRad: 0,
      vibPhase: Math.abs(z) * 0.2,
      roamCity: true,
      ...(isPool
        ? {
            isRushHourPool: true,
            poolActive: false,
            poolDensityThreshold: rushHourThreshold,
          }
        : {}),
    };

    const crashCarId = `living-traffic-${id}`;
    agent.crashCarId = crashCarId;
    agent.onWrapRepair = () => repairWorldCarById(crashCarId);
    trafficCarManager.registerSlot({
      carRoot: pitchGroup,
      fallbackGroup,
      variant: 'VAN',
      bodyHex: 0x0e8b56,
      targetLength: 4.15,
      castShadow: false,
      isTraffic: true,
      crashId: crashCarId,
      onWheelsReady: (pivots) => {
        if (pivots.length > 0) {
          agent.wheels = pivots;
        }
      },
      onFrontSteerPivotsReady: (pivots) => {
        if (pivots.length > 0) {
          agent.frontSteerPivots = pivots;
        }
      },
      onTaillightMaterialReady: (mat) => {
        agent.brakeMaterial = mat;
        agent.brakeLights = [];
      },
    });

    trafficGroup.add(v);
    trafficAgents.push(agent);
  };

  const buildTrafficCar = (
    name: string,
    x: number,
    z: number,
    dirZ: 1 | -1,
    speed: number,
    bodyMat: THREE.Material,
    variant: OpenSourceCarVariant,
    bodyHex: number,
    rushHourThreshold?: number
  ) => {
    const v = new THREE.Group();
    v.name = name;
    const isPool = rushHourThreshold !== undefined;
    v.position.set(x, streetSurfaceY, isPool ? DIPATI_UKUR_TRAFFIC_MIN_Z - 85 : z);
    v.rotation.y = dirZ === 1 ? 0 : Math.PI;
    if (isPool) v.visible = false;
    const pitchGroup = new THREE.Group();
    v.add(pitchGroup);

    const fallbackGroup = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.74, 0.66, 4.05)), bodyMat);
    lower.position.set(0, 0.62, 0);
    const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.52, 0.56, 2.15)), bodyMat);
    cabin.position.set(0, 1.2, -0.18);
    const glass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.56, 0.44, 1.92)), glassMat);
    glass.position.set(0, 1.2, -0.18);
    const frontGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.44, 0.08)), glassMat);
    frontGlass.position.set(0, 1.18, 0.9);
    frontGlass.rotation.x = -0.32;

    for (const lx of [-0.58, 0.58]) {
      const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.14, 0.06)), headlightMat);
      hl.position.set(lx, 0.68, 2.04);
      const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.14, 0.06)), taillightMat);
      tl.position.set(lx, 0.68, -2.04);
      fallbackGroup.add(hl, tl);
    }

    fallbackGroup.add(lower, cabin, glass, frontGlass);
    addWheelPair(fallbackGroup, wheels, 0.85, 1.25);
    addWheelPair(fallbackGroup, wheels, 0.85, -1.25);
    pitchGroup.add(fallbackGroup);

    const brakeLights: THREE.Object3D[] = [];
    for (const lx of [-0.58, 0.58]) {
      const bl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.14, 0.06)), brakeGlowMat);
      bl.position.set(lx, 0.68, -2.06);
      bl.visible = false;
      fallbackGroup.add(bl);
      brakeLights.push(bl);
    }

    const agent: TrafficAgent = {
      id: name,
      kind: 'CAR',
      root: v,
      pitchGroup,
      brakeLights,
      wheels,
      laneX: x,
      dirZ,
      minZ: DIPATI_UKUR_TRAFFIC_MIN_Z,
      maxZ: DIPATI_UKUR_TRAFFIC_MAX_Z,
      roadMinX: -44.45 + DIPATI_UKUR_SHIFT_X,
      roadMaxX: -34.05 + DIPATI_UKUR_SHIFT_X,
      cruiseSpeed: speed,
      currentSpeed: isPool ? 0 : speed,
      halfWidth: 0.82,
      halfLength: 2.04,
      hornCooldownSec: 0,
      blockedTimeSec: 0,
      pitchRad: 0,
      vibPhase: Math.abs(z) * 0.17,
      carModel: variant,
      roamCity: true,
      ...(isPool
        ? {
            isRushHourPool: true,
            poolActive: false,
            poolDensityThreshold: rushHourThreshold,
          }
        : {}),
    };

    const crashCarId = `living-traffic-${name}`;
    agent.crashCarId = crashCarId;
    agent.onWrapRepair = () => repairWorldCarById(crashCarId);
    trafficCarManager.registerSlot({
      carRoot: pitchGroup,
      fallbackGroup,
      variant,
      bodyHex,
      targetLength: 4.25,
      castShadow: false,
      isTraffic: true,
      crashId: crashCarId,
      onWheelsReady: (pivots) => {
        if (pivots.length > 0) {
          agent.wheels = pivots;
        }
      },
      onFrontSteerPivotsReady: (pivots) => {
        if (pivots.length > 0) {
          agent.frontSteerPivots = pivots;
        }
      },
      onTaillightMaterialReady: (mat) => {
        agent.brakeMaterial = mat;
        agent.brakeLights = [];
      },
    });

    trafficGroup.add(v);
    trafficAgents.push(agent);
  };

  const buildTrafficMotor = (
    name: string,
    x: number,
    z: number,
    dirZ: 1 | -1,
    speed: number,
    bikeMat: THREE.Material,
    variant: OpenSourceBikeVariant,
    bodyHex: number,
    hasKnalpotBrong = false,
    rushHourThreshold?: number
  ) => {
    const v = new THREE.Group();
    v.name = name;
    const isPool = rushHourThreshold !== undefined;
    v.position.set(x, streetSurfaceY, isPool ? DIPATI_UKUR_TRAFFIC_MIN_Z - 85 : z);
    v.rotation.y = dirZ === 1 ? 0 : Math.PI;
    if (isPool) v.visible = false;
    const pitchGroup = new THREE.Group();
    v.add(pitchGroup);

    const fallbackGroup = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.44, 1.48)), bikeMat);
    frame.position.set(0, 0.58, 0);
    const shield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.54, 0.24)), bikeMat);
    shield.position.set(0, 0.82, 0.58);
    const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.06, 0.06)), darkMetalMat);
    bar.position.set(0, 1.06, 0.54);
    const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.12, 0.06)), headlightMat);
    hl.position.set(0, 0.94, 0.72);
    const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.1, 0.06)), taillightMat);
    tl.position.set(0, 0.72, -0.76);
    fallbackGroup.add(frame, shield, bar, hl, tl);
    for (const wz of [0.6, -0.58]) {
      const w = new THREE.Mesh(bikeWheelGeo, tireMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.24, wz);
      fallbackGroup.add(w);
      wheels.push(w);
    }
    pitchGroup.add(fallbackGroup);

    // Connected point-to-point motorcycle rider sitting flush on saddle with hands gripping handlebars
    const riderIdx = Math.abs(Math.round(z)) % 4;
    const riderRig = buildRealisticMotorcycleRider(
      variant,
      riderIdx,
      riderIdx + 1,
      riderIdx % 2 === 0
    );
    pitchGroup.add(riderRig);

    // Articulated dismounted rider rig (child of root, shown only when knocked off motorcycle)
    const dismountedRider = buildDismountedMotorcycleRider(
      riderIdx,
      riderIdx + 1,
      riderIdx % 2 === 0
    );
    v.add(dismountedRider.group);

    const brakeTail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 0.1, 0.05)),
      brakeGlowMat
    );
    brakeTail.position.set(0, 0.72, -0.78);
    brakeTail.visible = false;
    fallbackGroup.add(brakeTail);

    const agent: TrafficAgent = {
      id: name,
      kind: 'MOTOR',
      root: v,
      pitchGroup,
      seatedRiderGroup: riderRig,
      riderGroup: dismountedRider.group,
      riderLimbs: dismountedRider.limbs,
      riderState: 'RIDING',
      brakeLights: [brakeTail],
      wheels,
      laneX: x,
      dirZ,
      minZ: DIPATI_UKUR_TRAFFIC_MIN_Z,
      maxZ: DIPATI_UKUR_TRAFFIC_MAX_Z,
      roadMinX: -44.45 + DIPATI_UKUR_SHIFT_X,
      roadMaxX: -34.05 + DIPATI_UKUR_SHIFT_X,
      cruiseSpeed: speed,
      currentSpeed: isPool ? 0 : speed,
      halfWidth: 0.3,
      halfLength: 0.78,
      hornCooldownSec: 0,
      blockedTimeSec: 0,
      pitchRad: 0,
      vibPhase: Math.abs(z) * 0.25,
      roamCity: true,
      hasKnalpotBrong,
      ...(isPool
        ? {
            isRushHourPool: true,
            poolActive: false,
            poolDensityThreshold: rushHourThreshold,
          }
        : {}),
    };

    trafficBikeManager.registerSlot({
      bikeRoot: pitchGroup,
      fallbackGroup,
      variant,
      bodyHex,
      leanZ: 0,
      isTraffic: true,
      castShadow: false,
      onWheelsReady: (pivots) => {
        if (pivots.length > 0) {
          agent.wheels = pivots;
        }
      },
      onMounted: ({ bikeBounds, tailMat }) => {
        if (tailMat) {
          agent.brakeMaterial = tailMat;
          agent.brakeLights = [];
        } else {
          // Tiny flush rear brake jewel directly on actual GLB fender (zero floating gap)
          const flushBrake = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(0.11, 0.055, 0.025)),
            brakeGlowMat
          );
          flushBrake.position.set(0, bikeBounds.max.y * 0.54, bikeBounds.min.z + 0.03);
          flushBrake.visible = false;
          pitchGroup.add(flushBrake);
          agent.brakeLights = [flushBrake];
        }
      },
    });

    trafficGroup.add(v);
    trafficAgents.push(agent);
  };

  const createCanvasTex = (
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  ): THREE.CanvasTexture | null => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    draw(ctx, width, height);
    const tex = trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const ambulanceSideTex = createCanvasTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, 18);
    ctx.fillRect(0, h - 22, w, 22);
    // Bold PMI red cross on left
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(46, 30, 22, 64);
    ctx.fillRect(25, 51, 64, 22);
    // Crisp AMBULANS + 118 BANDUNG lettering
    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 42px Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('AMBULANS', 112, 54);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('118 BANDUNG', 114, 90);
  });

  const ambulanceSignTex = createCanvasTex(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 34px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AMBULANS', w / 2, h / 2 + 1);
  });

  const policeSideTex = createCanvasTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, h - 26, w, 26);
    // Gold-yellow Polantas diagonal chevron accent
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(16, 24);
    ctx.lineTo(54, 24);
    ctx.lineTo(84, h - 26);
    ctx.lineTo(46, h - 26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'bold 46px Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('POLISI', 108, 54);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 19px Arial, sans-serif';
    ctx.fillText('PATROLI BANDUNG', 110, 88);
  });

  const policeSignTex = createCanvasTex(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 36px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POLISI', w / 2, h / 2 + 1);
  });

  const strobeHaloTex = createCanvasTex(64, 64, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });

  const buildEmergencyTrafficVehicle = (
    role: TrafficEmergencyRole,
    name: string,
    x: number,
    z: number,
    dirZ: 1 | -1,
    speed: number,
    initialStandbySec: number
  ) => {
    const isAmbulance = role === 'AMBULANCE';
    const v = new THREE.Group();
    v.name = name;
    v.position.set(x, streetSurfaceY, z);
    v.rotation.y = dirZ === 1 ? 0 : Math.PI;
    v.visible = false;
    const pitchGroup = new THREE.Group();
    v.add(pitchGroup);

    const fallbackGroup = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const bodyLen = isAmbulance ? 4.3 : 4.1;
    const lower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.76, isAmbulance ? 1.45 : 0.68, bodyLen)),
      carWhiteMat
    );
    lower.position.set(0, isAmbulance ? 1.05 : 0.62, 0);
    fallbackGroup.add(lower);
    if (!isAmbulance) {
      const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.52, 0.56, 2.15)), carWhiteMat);
      cabin.position.set(0, 1.2, -0.16);
      const glass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.56, 0.44, 1.9)), glassMat);
      glass.position.set(0, 1.2, -0.16);
      fallbackGroup.add(cabin, glass);
    }
    addWheelPair(fallbackGroup, wheels, 0.85, 1.3);
    addWheelPair(fallbackGroup, wheels, 0.85, -1.25);
    pitchGroup.add(fallbackGroup);

    const brakeLights: THREE.Object3D[] = [];
    for (const lx of [-0.58, 0.58]) {
      const bl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.14, 0.06)), brakeGlowMat);
      bl.position.set(lx, 0.68, -(bodyLen * 0.5 + 0.02));
      bl.visible = false;
      fallbackGroup.add(bl);
      brakeLights.push(bl);
    }

    // Persistent Indonesian emergency roof strobe lightbar + flush livery decals + zero-cost additive glow
    const liveryGroup = new THREE.Group();
    liveryGroup.name = `${name}_EmergencyLivery`;

    const roofBarGroup = new THREE.Group();
    roofBarGroup.position.set(0, isAmbulance ? 1.78 : 1.38, -0.05);
    const leftColorHex = isAmbulance ? 0xef4444 : 0x2563eb;
    const rightColorHex = 0xef4444;

    const leftLensMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: leftColorHex,
        emissive: leftColorHex,
        emissiveIntensity: 0.35,
        roughness: 0.18,
        metalness: 0.1,
      })
    );
    const rightLensMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: rightColorHex,
        emissive: rightColorHex,
        emissiveIntensity: 0.35,
        roughness: 0.18,
        metalness: 0.1,
      })
    );
    const centerLensMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0xffffff,
        emissiveIntensity: 0.25,
        roughness: 0.16,
        metalness: 0.1,
      })
    );

    // Low-profile mounting brackets resting flush on the roof
    for (const fx of [-0.46, 0.46]) {
      const foot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.045, 0.22)), darkMetalMat);
      foot.position.set(fx, 0.022, 0);
      roofBarGroup.add(foot);
    }
    const barRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.06, 0.03, 0.24)), darkMetalMat);
    barRail.position.set(0, 0.048, 0);
    roofBarGroup.add(barRail);

    const centerPod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.088, 0.23)), darkMetalMat);
    centerPod.position.set(0, 0.095, 0);
    roofBarGroup.add(centerPod);

    const centerFlash = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.04, 0.24)), centerLensMat);
    centerFlash.position.set(0, 0.105, 0);
    roofBarGroup.add(centerFlash);

    const signTex = isAmbulance ? ambulanceSignTex : policeSignTex;
    if (signTex) {
      const signMat = trackMat(
        new THREE.MeshBasicMaterial({
          map: signTex,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      const signGeo = trackGeo(new THREE.PlaneGeometry(0.32, 0.078));
      const frontSign = new THREE.Mesh(signGeo, signMat);
      frontSign.position.set(0, 0.098, 0.122);
      const rearSign = new THREE.Mesh(signGeo, signMat);
      rearSign.position.set(0, 0.098, -0.122);
      rearSign.rotation.y = Math.PI;
      roofBarGroup.add(frontSign, rearSign);
    }

    const lensGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.086, 0.21));
    const leftLens = new THREE.Mesh(lensGeo, leftLensMat);
    leftLens.position.set(-0.34, 0.096, 0);
    const rightLens = new THREE.Mesh(lensGeo, rightLensMat);
    rightLens.position.set(0.34, 0.096, 0);
    roofBarGroup.add(leftLens, rightLens);

    let leftHalo: THREE.Mesh | undefined;
    let rightHalo: THREE.Mesh | undefined;
    let groundGlow: THREE.Mesh | undefined;
    let groundGlowMat: THREE.MeshBasicMaterial | undefined;

    if (strobeHaloTex) {
      const haloGeo = trackGeo(new THREE.PlaneGeometry(0.75, 0.75));
      const leftHaloMat = trackMat(
        new THREE.MeshBasicMaterial({
          map: strobeHaloTex,
          color: leftColorHex,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const rightHaloMat = trackMat(
        new THREE.MeshBasicMaterial({
          map: strobeHaloTex,
          color: rightColorHex,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      leftHalo = new THREE.Mesh(haloGeo, leftHaloMat);
      leftHalo.position.set(-0.34, 0.12, 0);
      leftHalo.visible = false;
      const leftHaloCross = new THREE.Mesh(haloGeo, leftHaloMat);
      leftHaloCross.rotation.y = Math.PI * 0.5;
      leftHalo.add(leftHaloCross);

      rightHalo = new THREE.Mesh(haloGeo, rightHaloMat);
      rightHalo.position.set(0.34, 0.12, 0);
      rightHalo.visible = false;
      const rightHaloCross = new THREE.Mesh(haloGeo, rightHaloMat);
      rightHaloCross.rotation.y = Math.PI * 0.5;
      rightHalo.add(rightHaloCross);

      roofBarGroup.add(leftHalo, rightHalo);

      groundGlowMat = trackMat(
        new THREE.MeshBasicMaterial({
          map: strobeHaloTex,
          color: leftColorHex,
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const groundGlowGeo = trackGeo(new THREE.PlaneGeometry(3.0, 3.8));
      groundGlowGeo.rotateX(-Math.PI / 2);
      groundGlow = new THREE.Mesh(groundGlowGeo, groundGlowMat);
      groundGlow.position.set(0, 0.045, 0);
      groundGlow.visible = false;
      liveryGroup.add(groundGlow);
    }

    liveryGroup.add(roofBarGroup);

    // Side door livery panels (snapped flush to actual GLB doorOuterX on mount)
    const sideTex = isAmbulance ? ambulanceSideTex : policeSideTex;
    let leftStripe: THREE.Mesh | undefined;
    let rightStripe: THREE.Mesh | undefined;
    if (sideTex) {
      const sideMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: sideTex,
          roughness: 0.32,
          metalness: 0.12,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      const stripeGeo = trackGeo(new THREE.PlaneGeometry(1.72, 0.34));
      leftStripe = new THREE.Mesh(stripeGeo, sideMat);
      leftStripe.position.set(0.88, 0.72, -0.04);
      leftStripe.rotation.y = Math.PI / 2;
      rightStripe = new THREE.Mesh(stripeGeo, sideMat);
      rightStripe.position.set(-0.88, 0.72, -0.04);
      rightStripe.rotation.y = -Math.PI / 2;
      liveryGroup.add(leftStripe, rightStripe);
    }

    // Front grille mini-strobe LEDs
    const grilleLedGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.042, 0.03));
    const grilleLeftLed = new THREE.Mesh(grilleLedGeo, leftLensMat);
    grilleLeftLed.position.set(-0.22, 0.54, bodyLen * 0.49);
    const grilleRightLed = new THREE.Mesh(grilleLedGeo, rightLensMat);
    grilleRightLed.position.set(0.22, 0.54, bodyLen * 0.49);
    liveryGroup.add(grilleLeftLed, grilleRightLed);

    pitchGroup.add(liveryGroup);

    const emergencyLightRig: TrafficEmergencyLightRig = {
      leftLensMat,
      rightLensMat,
      centerLensMat,
      leftHalo,
      rightHalo,
      groundGlow,
      groundGlowMat,
    };

    const agent: TrafficAgent = {
      id: name,
      kind: 'CAR',
      root: v,
      pitchGroup,
      brakeLights,
      wheels,
      laneX: x,
      dirZ,
      minZ: DIPATI_UKUR_TRAFFIC_MIN_Z,
      maxZ: DIPATI_UKUR_TRAFFIC_MAX_Z,
      roadMinX: -44.45 + DIPATI_UKUR_SHIFT_X,
      roadMaxX: -34.05 + DIPATI_UKUR_SHIFT_X,
      cruiseSpeed: speed,
      currentSpeed: 0,
      halfWidth: 0.82,
      halfLength: isAmbulance ? 2.14 : 2.04,
      hornCooldownSec: 0,
      blockedTimeSec: 0,
      pitchRad: 0,
      vibPhase: isAmbulance ? 1.3 : 4.7,
      carModel: isAmbulance ? 'VAN' : 'SEDAN',
      roamCity: true,
      emergencyRole: role,
      emergencyActive: false,
      emergencyStandbySec: initialStandbySec,
      emergencySirenActive: false,
      emergencyFlashPhase: 0,
      emergencyDispatchCount: 0,
      emergencyLightRig,
    };

    const crashCarId = `living-traffic-${name}`;
    agent.crashCarId = crashCarId;
    agent.onWrapRepair = () => repairWorldCarById(crashCarId);
    trafficCarManager.registerSlot({
      carRoot: pitchGroup,
      fallbackGroup,
      variant: isAmbulance ? 'VAN' : 'SEDAN',
      bodyHex: isAmbulance ? 0xf8fafc : 0xf1f5f9,
      targetLength: isAmbulance ? 4.55 : 4.38,
      heightFactor: isAmbulance ? 1.18 : 1.0,
      castShadow: false,
      isTraffic: true,
      crashId: crashCarId,
      onWheelsReady: (pivots) => {
        if (pivots.length > 0) {
          agent.wheels = pivots;
        }
      },
      onFrontSteerPivotsReady: (pivots) => {
        if (pivots.length > 0) {
          agent.frontSteerPivots = pivots;
        }
      },
      onTaillightMaterialReady: (mat) => {
        agent.brakeMaterial = mat;
        agent.brakeLights = [];
      },
      onBodyProfileReady: (profile) => {
        roofBarGroup.position.set(0, profile.roofY - 0.012, profile.roofZ);
        if (leftStripe && rightStripe) {
          const stripeY = profile.size.y * (isAmbulance ? 0.44 : 0.46);
          leftStripe.position.set(profile.doorOuterX + 0.014, stripeY, -0.04);
          rightStripe.position.set(-(profile.doorOuterX + 0.014), stripeY, -0.04);
        }
        grilleLeftLed.position.set(-0.22, profile.size.y * 0.34, profile.size.z * 0.492);
        grilleRightLed.position.set(0.22, profile.size.y * 0.34, profile.size.z * 0.492);
      },
    });

    trafficGroup.add(v);
    trafficAgents.push(agent);
  };

  // Widened 12.8m Jl. Dipati Ukur lanes shifted by DIPATI_UKUR_SHIFT_X (-3.0m), spanning end-to-end (-279..+84)
  buildBandungAngkot('WestTrafficAngkotSouth', -36.8 + DIPATI_UKUR_SHIFT_X, 22.0, 1, 5.4);
  buildTrafficCar('WestTrafficSedanWhite', -36.8 + DIPATI_UKUR_SHIFT_X, -110.0, 1, 5.8, carWhiteMat, 'SEDAN', 0xf1f5f9);
  buildTrafficMotor('WestTrafficMotorFastSouth', -36.8 + DIPATI_UKUR_SHIFT_X, -230.0, 1, 8.6, carRedMat, 'SPORT', 0xdc2626, true);
  buildTrafficMotor('WestTrafficMotorEastLane', -34.8 + DIPATI_UKUR_SHIFT_X, -30.0, 1, 7.6, carBlueMat, 'MATIC', 0x1d4ed8);
  buildTrafficMotor('WestTrafficMotorEastSport', -34.8 + DIPATI_UKUR_SHIFT_X, -175.0, 1, 8.2, carRedMat, 'STREET', 0x1e293b, true);

  buildBandungAngkot('WestTrafficAngkotNorth', -41.8 + DIPATI_UKUR_SHIFT_X, 64.0, -1, 5.3);
  buildTrafficCar('WestTrafficHatchRed', -41.8 + DIPATI_UKUR_SHIFT_X, -55.0, -1, 5.7, carRedMat, 'HATCHBACK', 0xdc2626);
  buildTrafficCar('WestTrafficSedanSilver', -41.8 + DIPATI_UKUR_SHIFT_X, -185.0, -1, 5.6, carSilverMat, 'SUV', 0x94a3b8);
  buildTrafficMotor('WestTrafficMotorFastNorth', -41.8 + DIPATI_UKUR_SHIFT_X, -255.0, -1, 8.8, carBlueMat, 'SPORT', 0x0284c7, true);
  buildTrafficMotor('WestTrafficMotorWestLane', -43.5 + DIPATI_UKUR_SHIFT_X, 12.0, -1, 7.4, carRedMat, 'SCOOPY_RETRO', 0xfef3c7);
  buildTrafficMotor('WestTrafficMotorWestStreet', -43.5 + DIPATI_UKUR_SHIFT_X, -135.0, -1, 7.8, carBlueMat, 'STREET', 0x0f172a);

  // Occasional Indonesian Emergency Vehicles (Ambulance 118 & Polisi Patroli Bandung) on staggered dispatch cooldowns
  buildEmergencyTrafficVehicle(
    'AMBULANCE',
    'WestTrafficAmbulance',
    -36.8 + DIPATI_UKUR_SHIFT_X,
    DIPATI_UKUR_TRAFFIC_MIN_Z - 85,
    1,
    10.6,
    10.0
  );
  buildEmergencyTrafficVehicle(
    'POLICE',
    'WestTrafficPolicePatrol',
    -41.8 + DIPATI_UKUR_SHIFT_X,
    DIPATI_UKUR_TRAFFIC_MIN_Z - 85,
    -1,
    10.2,
    42.0
  );

  // Dynamic Rush-Hour Surge Pool (10 staggered Bandung commuter vehicles entering off-screen when traffic swells)
  buildBandungAngkot('RushHourAngkotSouth1', -36.8 + DIPATI_UKUR_SHIFT_X, -200, 1, 5.2, 0.52);
  buildTrafficCar('RushHourSuvSouth1', -36.8 + DIPATI_UKUR_SHIFT_X, -150, 1, 5.5, carSilverMat, 'SUV', 0x1e293b, 0.58);
  buildTrafficMotor('RushHourMotorSouth1', -34.8 + DIPATI_UKUR_SHIFT_X, -120, 1, 7.8, carRedMat, 'MATIC', 0xb91c1c, false, 0.55);
  buildTrafficCar('RushHourHatchSouth2', -36.8 + DIPATI_UKUR_SHIFT_X, -90, 1, 5.6, carBlueMat, 'HATCHBACK', 0x2563eb, 0.68);
  buildTrafficMotor('RushHourMotorSouth2', -34.8 + DIPATI_UKUR_SHIFT_X, -60, 1, 7.4, carWhiteMat, 'SCOOPY_RETRO', 0xfde68a, false, 0.74);

  buildBandungAngkot('RushHourAngkotNorth1', -41.8 + DIPATI_UKUR_SHIFT_X, 60, -1, 5.1, 0.54);
  buildTrafficCar('RushHourSedanNorth1', -41.8 + DIPATI_UKUR_SHIFT_X, 30, -1, 5.6, carSilverMat, 'SEDAN', 0xcbd5e1, 0.62);
  buildTrafficMotor('RushHourMotorNorth1', -43.5 + DIPATI_UKUR_SHIFT_X, 15, -1, 7.9, carBlueMat, 'STREET', 0x0f172a, false, 0.56);
  buildTrafficCar('RushHourMpvNorth2', -41.8 + DIPATI_UKUR_SHIFT_X, -10, -1, 5.5, carSilverMat, 'MPV', 0x475569, 0.70);
  buildTrafficMotor('RushHourMotorNorth2', -43.5 + DIPATI_UKUR_SHIFT_X, -40, -1, 8.4, carRedMat, 'SPORT', 0xea580c, true, 0.78);

  // Populate both frontage roads at load. These vehicles join normal city routes after service.
  for (const station of ['Sekeloa', 'Dago'] as const) {
    const car = pertaminaApproach(station, 12);
    const bike = pertaminaApproach(station, 20);
    buildTrafficCar('PertaminaCar' + station, car.x, car.z, 1, 5, carSilverMat, 'HATCHBACK', 0x94a3b8);
    buildTrafficMotor('PertaminaBike' + station, bike.x, bike.z, 1, 5, carRedMat, 'MATIC', 0xdc2626);
    const arrivals = trafficAgents.slice(-2);
    for (const arrival of arrivals) {
      arrival.root.rotation.y = car.yaw;
      beginCityRoute(arrival);
    }
    startPertaminaQueue(arrivals, station);
  }

  // Start both directions with traffic along the full length of the main roads.
  // The existing campus stretch already has its own hand-placed vehicles.
  const collectorRoads = new Set(['siliwangi', 'teuku-umar', 'hasanudin', 'multatuli',
    'sekeloa', 'japati', 'singa-perbangsa']);
  const seededCollectors = new Set<string>();
  let citySeed = 0;
  for (const [segIndex, seg] of BANDUNG_ROAD_SEGMENTS.entries()) {
    const arterial = seg.roadId.startsWith('ir-h-juanda') || seg.roadId === 'dipati-ukur-south' ||
      seg.roadId === 'dipati-ukur-north';
    if (seg.length < 34 || (!arterial &&
      (!collectorRoads.has(seg.roadId) || seededCollectors.has(seg.roadId)))) continue;
    if (!arterial) seededCollectors.add(seg.roadId);
    const perDirection = arterial ? Math.max(1, Math.round(seg.length / 82)) : 1;
    for (const forward of seg.oneWay ? [true] : [true, false]) {
      const sign = forward ? 1 : -1;
      for (let slot = 0; slot < perDirection; slot++) {
        const dist = seg.length * (slot + 0.4) / perDirection;
        const along = forward ? dist : seg.length - dist;
        const x = seg.ax + seg.dirX * along;
        const z = seg.az + seg.dirZ * along;
        // Leave space around pre-positioned station traffic and adjoining segments.
        if (trafficAgents.some(agent => !isTrafficAgentInactive(agent) &&
          (agent.root.position.x - x) ** 2 + (agent.root.position.z - z) ** 2 < 11 ** 2)) continue;
        const dirZ = sign * seg.dirZ >= 0 ? 1 : -1;
        const id = `CityTraffic${citySeed}`;
        const motorcycle = perDirection > 1 ? slot === 0 : forward === (segIndex % 2 === 0);
        if (motorcycle) {
          buildTrafficMotor(id, x, z, dirZ, 7.4, carBlueMat, 'MATIC', 0x1d4ed8);
        } else {
          const hatchback = citySeed % 3 === 1;
          buildTrafficCar(id, x, z, dirZ, 5.7, hatchback ? carSilverMat : carWhiteMat,
            hatchback ? 'HATCHBACK' : 'SEDAN', hatchback ? 0x94a3b8 : 0xe2e8f0);
        }
        beginCityRoute(trafficAgents[trafficAgents.length - 1], { segIndex, forward, dist });
        citySeed++;
      }
    }
  }

  group.add(trafficGroup);

  // =========================================================================
  // 2. REALISTIC RIGGED 3D GLB HUMAN NPCS (PAK SATPAM, MAHASISWA, PEDESTRIANS)
  // =========================================================================
  const npcSlots: RealisticNpcSlot[] = [];

  // Smooth rounded organic fallback capsule rig (rendered only before GLB mounts or in jsdom tests)
  const fbHeadGeo = trackGeo(new THREE.SphereGeometry(0.13, 14, 10));
  const fbTorsoGeo = trackGeo(new THREE.CapsuleGeometry(0.15, 0.34, 6, 12));
  const fbLimbGeo = trackGeo(new THREE.CapsuleGeometry(0.055, 0.34, 4, 8));

  const buildSmoothFallback = (topHex: number, bottomHex: number, seated: boolean): THREE.Group => {
    const fb = new THREE.Group();
    const topMat = trackMat(new THREE.MeshStandardMaterial({ color: topHex, roughness: 0.7 }));
    const botMat = trackMat(new THREE.MeshStandardMaterial({ color: bottomHex, roughness: 0.8 }));
    const yBase = seated ? 0.42 : 0.0;

    const torso = new THREE.Mesh(fbTorsoGeo, topMat);
    torso.position.set(0, yBase + (seated ? 0.34 : 0.98), 0);
    torso.castShadow = true;
    const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.058, 0.09, 8)), skinMat);
    neck.position.set(0, yBase + (seated ? 0.6 : 1.24), 0);
    const head = new THREE.Mesh(fbHeadGeo, skinMat);
    head.position.set(0, yBase + (seated ? 0.72 : 1.38), 0);
    head.castShadow = true;
    const hair = new THREE.Mesh(fbHeadGeo, riderHairMat);
    hair.scale.set(1.04, 0.75, 1.04);
    hair.position.set(0, yBase + (seated ? 0.77 : 1.43), -0.02);

    for (const sx of [-0.09, 0.09]) {
      const leg = new THREE.Mesh(fbLimbGeo, botMat);
      if (seated) {
        leg.position.set(sx, 0.25, 0.22);
      } else {
        leg.position.set(sx, 0.38, 0);
      }
      const shoe = new THREE.Mesh(riderShoeGeo, shoeMat);
      shoe.position.set(sx, 0.05, seated ? 0.26 : 0.04);
      fb.add(leg, shoe);
    }
    for (const sx of [-0.21, 0.21]) {
      const upperArm = new THREE.Mesh(riderUpperArmGeo, topMat);
      upperArm.position.set(sx, yBase + (seated ? 0.42 : 1.06), seated ? 0.04 : 0);
      const foreArm = new THREE.Mesh(riderForeArmGeo, skinMat);
      foreArm.position.set(sx, yBase + (seated ? 0.28 : 0.82), seated ? 0.16 : 0.04);
      if (seated) foreArm.rotation.x = -0.85;
      const hand = new THREE.Mesh(riderHandGeo, skinMat);
      hand.position.set(sx, yBase + (seated ? 0.24 : 0.68), seated ? 0.26 : 0.06);
      fb.add(upperArm, foreArm, hand);
    }
    fb.add(torso, neck, head, hair);
    return fb;
  };

  const buildSatpamCapMesh = (): THREE.Group => {
    const cap = new THREE.Group();
    cap.name = 'SatpamPeakedCap';
    const crown = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.115, 0.105, 0.075, 16)),
      satpamNavyMat
    );
    crown.position.set(0, 0.214, 0.0);
    const band = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.108, 0.108, 0.024, 16)),
      shoeMat
    );
    band.position.set(0, 0.18, 0.0);
    const visor = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.112, 0.112, 0.014, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84)),
      shoeMat
    );
    visor.position.set(0, 0.174, 0.055);
    visor.rotation.x = 0.14;
    const emblem = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.018, 8, 8)), satpamGoldMat);
    emblem.position.set(0, 0.218, 0.108);
    cap.add(crown, band, visor, emblem);
    return cap;
  };

  const accDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.55, metalness: 0.25 }));
  const accChromeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.28, metalness: 0.78 }));
  const accLanyardBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.62 }));
  const accIdCardMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
  const accPhoneScreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x7dd3fc,
      emissiveIntensity: 0.55,
      roughness: 0.18,
    })
  );
  const accCoffeeCupMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd6b588, roughness: 0.35, metalness: 0.05 })
  );
  const accCoffeeSleeveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf05a28, roughness: 0.72 })
  );
  const accFolderMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.64 }));
  const accBottleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.2, transparent: true, opacity: 0.75 })
  );
  const accBagMatCache = new Map<number, THREE.MeshStandardMaterial>();
  const getBagMat = (hex: number): THREE.MeshStandardMaterial => {
    const existing = accBagMatCache.get(hex);
    if (existing) return existing;
    const mat = trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.78, metalness: 0.04 }));
    accBagMatCache.set(hex, mat);
    return mat;
  };

  const hashSlotSeed = (s: string): number => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  const resolveDefaultAccessories = (
    slotName: string,
    persona: NpcPersona,
    variant: AvatarVariant,
    explicit?: NpcAccessorySpec
  ): NpcAccessorySpec | undefined => {
    if (explicit) return explicit;
    if (persona.role === 'SATPAM' || persona.role === 'WARUNG_CASHIER' || persona.role === 'CAT') {
      return undefined;
    }
    const seed = hashSlotSeed(slotName);
    const backpackPalette = [0x1f2937, 0x1e3a5f, 0x365314, 0x581c2c, 0x44403c, 0x334155];
    const totePalette = [0xe7e5e4, 0xd6cfc2, 0x1e293b, 0x7c2d12, 0x115e59];
    const capPalette = [0x18181b, 0x1e3a8a, 0x3f6212, 0x7f1d1d];
    const isStudent = persona.role !== 'PEDESTRIAN';
    const acc: NpcAccessorySpec = {};

    if (variant === 'female' && seed % 3 === 0) {
      acc.toteBagColor = totePalette[seed % totePalette.length];
    } else if (isStudent || seed % 2 === 0) {
      acc.backpackColor = backpackPalette[seed % backpackPalette.length];
    }
    if (isStudent && seed % 2 === 0) {
      acc.lanyard = true;
    }
    if (isStudent && seed % 4 === 1) {
      acc.almamaterCrest = true;
    }
    if (seed % 5 === 0) {
      acc.glasses = true;
    }
    if (isStudent && seed % 6 === 2) {
      acc.headphones = true;
    } else if (variant === 'male' && seed % 7 === 3) {
      acc.baseballCapColor = capPalette[seed % capPalette.length];
    }
    const propRoll = (seed >>> 3) % 8;
    if (propRoll === 0 || propRoll === 1) {
      acc.propInHand = 'phone';
    } else if (propRoll === 2 && (/tomoro|indomaret|unikommart|betuah/i.test(slotName) || isStudent)) {
      acc.propInHand = 'coffee';
    } else if (propRoll === 3 && isStudent) {
      acc.propInHand = 'folder';
    }
    return acc;
  };

  const attachMahasiswaAccessories = (cloned: THREE.Object3D, acc: NpcAccessorySpec): void => {
    const spine2 = cloned.getObjectByName('Spine2') ?? cloned.getObjectByName('Spine1');
    const headBone = cloned.getObjectByName('Head');
    const rightHand = cloned.getObjectByName('RightHand');
    const leftHand = cloned.getObjectByName('LeftHand');
    const leftForeArm = cloned.getObjectByName('LeftForeArm');

    if (spine2) {
      if (acc.backpackColor !== undefined) {
        const bagMat = getBagMat(acc.backpackColor);
        const pack = new THREE.Group();
        pack.name = 'MahasiswaBackpack';
        const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.38, 0.14)), bagMat);
        body.position.set(0, -0.02, -0.19);
        const topDome = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 0.27, 10)), bagMat);
        topDome.rotation.z = Math.PI / 2;
        topDome.position.set(0, 0.16, -0.185);
        const frontPocket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.16, 0.045)), bagMat);
        frontPocket.position.set(0, -0.09, -0.275);
        const zipLine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.225, 0.012, 0.01)), accChromeMat);
        zipLine.position.set(0, -0.015, -0.298);
        const bottle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.026, 0.14, 8)), accBottleMat);
        bottle.position.set(0.15, -0.08, -0.19);
        for (const sx of [-0.115, 0.115]) {
          const strap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.28, 0.022)), accDarkMat);
          strap.position.set(sx, 0.02, -0.11);
          pack.add(strap);
        }
        pack.add(body, topDome, frontPocket, zipLine, bottle);
        spine2.add(rigidProp(pack));
      }

      if (acc.toteBagColor !== undefined) {
        const toteMat = getBagMat(acc.toteBagColor);
        const tote = new THREE.Group();
        tote.name = 'MahasiswaToteBag';
        const pouch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 0.3, 0.28)), toteMat);
        pouch.position.set(0.21, -0.22, -0.01);
        const strap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.28, 0.03)), toteMat);
        strap.position.set(0.185, 0.02, -0.01);
        tote.add(pouch, strap);
        spine2.add(rigidProp(tote));
      }

      if (acc.lanyard) {
        const lan = new THREE.Group();
        lan.name = 'UnikomLanyardKtm';
        for (const side of [-1, 1]) {
          const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.16, 0.006)), accLanyardBlueMat);
          strip.position.set(side * 0.032, 0.08, 0.142);
          strip.rotation.z = side * 0.36;
          lan.add(strip);
        }
        const badge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.084, 0.005)), accIdCardMat);
        badge.position.set(0, -0.025, 0.148);
        const header = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.057, 0.022, 0.006)), accLanyardBlueMat);
        header.position.set(0, 0.006, 0.149);
        lan.add(badge, header);
        spine2.add(rigidProp(lan));
      }

      if (acc.almamaterCrest) {
        const crest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.05, 0.006)), satpamGoldMat);
        crest.position.set(0.082, 0.068, 0.142);
        spine2.add(crest);
      }
    }

    if (headBone) {
      if (acc.glasses) {
        const gl = new THREE.Group();
        gl.name = 'MahasiswaGlasses';
        for (const gx of [-0.032, 0.032]) {
          const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.022, 0.0032, 6, 14)), accDarkMat);
          rim.position.set(gx, 0.106, 0.104);
          gl.add(rim);
        }
        const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.004, 0.004)), accDarkMat);
        bridge.position.set(0, 0.108, 0.105);
        gl.add(bridge);
        headBone.add(rigidProp(gl));
      }

      if (acc.headphones) {
        const hp = new THREE.Group();
        hp.name = 'MahasiswaHeadphones';
        const band = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(0.108, 0.011, 8, 18, Math.PI)),
          accDarkMat
        );
        band.position.set(0, 0.115, -0.004);
        hp.add(band);
        for (const hx of [-0.104, 0.104]) {
          const cup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.026, 12)), accDarkMat);
          cup.rotation.z = Math.PI / 2;
          cup.position.set(hx, 0.102, -0.004);
          const ring = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.029, 10)), accChromeMat);
          ring.rotation.z = Math.PI / 2;
          ring.position.set(hx, 0.102, -0.004);
          hp.add(cup, ring);
        }
        headBone.add(rigidProp(hp));
      }

      if (acc.baseballCapColor !== undefined) {
        const capMat = getBagMat(acc.baseballCapColor);
        const cap = new THREE.Group();
        cap.name = 'MahasiswaCap';
        const dome = new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(0.112, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54)),
          capMat
        );
        dome.position.set(0, 0.135, -0.004);
        const brim = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.108, 0.108, 0.01, 14, 1, false, -Math.PI * 0.36, Math.PI * 0.72)),
          capMat
        );
        brim.position.set(0, 0.155, 0.056);
        brim.rotation.x = 0.12;
        cap.add(dome, brim);
        headBone.add(rigidProp(cap));
      }
    }

    if (acc.propInHand === 'phone' && rightHand) {
      const phone = new THREE.Group();
      phone.name = 'MahasiswaSmartphone';
      const casing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, 0.138, 0.009)), accDarkMat);
      const screen = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.126, 0.002)), accPhoneScreenMat);
      screen.position.z = 0.005;
      phone.add(casing, screen);
      phone.position.set(0.02, 0.06, 0.03);
      phone.rotation.set(-0.35, 0.2, 0.12);
      rightHand.add(phone);
    } else if (acc.propInHand === 'coffee' && leftHand) {
      const cup = new THREE.Group();
      cup.name = 'MahasiswaIcedCoffee';
      const body = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.038, 0.028, 0.125, 10)), accCoffeeCupMat);
      const sleeve = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.036, 0.032, 0.048, 10)), accCoffeeSleeveMat);
      const lid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.012, 10)), accIdCardMat);
      lid.position.y = 0.066;
      const straw = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0035, 0.0035, 0.06, 6)), accDarkMat);
      straw.position.set(0.008, 0.092, 0);
      straw.rotation.z = -0.18;
      cup.add(body, sleeve, lid, straw);
      cup.position.set(0.01, 0.04, 0.035);
      leftHand.add(rigidProp(cup));
    } else if (acc.propInHand === 'folder' && leftForeArm) {
      const folder = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.28, 0.21)), accFolderMat);
      folder.name = 'MahasiswaModulFolder';
      folder.position.set(0.045, 0.12, 0.03);
      leftForeArm.add(folder);
    }
  };

  const registerNpc = (spec: {
    name: string;
    x: number;
    y: number;
    z: number;
    rotY: number;
    variant: AvatarVariant;
    behavior: NpcBehavior;
    outfitTopHex?: number;
    outfitBottomHex?: number;
    addSatpamCap?: boolean;
    accessories?: NpcAccessorySpec;
    heightScale?: number;
    timeOffset: number;
    patrol?: NpcPatrolSpec;
    crossing?: NpcCrossingSpec;
  }) => {
    const root = new THREE.Group();
    root.name = spec.name;
    root.position.set(spec.x, spec.y, spec.z);
    root.rotation.y = spec.rotY;

    const fallback = buildSmoothFallback(
      spec.outfitTopHex ?? 0x1d4ed8,
      spec.outfitBottomHex ?? 0x1e293b,
      spec.behavior === 'SEATED_BENCH'
    );
    if (spec.heightScale && spec.heightScale !== 1) {
      fallback.scale.setScalar(spec.heightScale);
    }
    root.add(fallback);
    group.add(root);

    const persona = getNpcPersona(spec.name, spec.variant);

    npcSlots.push({
      name: spec.name,
      persona,
      root,
      fallback,
      variant: spec.variant,
      behavior: spec.behavior,
      outfitTopHex: spec.outfitTopHex,
      outfitBottomHex: spec.outfitBottomHex,
      addSatpamCap: spec.addSatpamCap,
      accessories: resolveDefaultAccessories(spec.name, persona, spec.variant, spec.accessories),
      heightScale: spec.heightScale,
      timeOffset: spec.timeOffset,
      patrol: spec.patrol,
      crossing: spec.crossing,
      pauseTimerSec: spec.crossing ? (spec.timeOffset % 2.4) : 0,
      crossingCommitted: false,
      mixer: null,
      animAccumSec: (npcSlots.length * 0.007) % 0.033,
      riggedModel: null,
      idleAction: null,
      walkAction: null,
      seatedAction: null,
      activeClipKind:
        spec.behavior === 'SEATED_BENCH'
          ? 'seated'
          : spec.behavior === 'PATROL_WALK' || spec.behavior === 'CROSSWALK_CROSS'
            ? 'walk'
            : 'idle',
      headBone: null,
      rightArmBone: null,
      leftArmBone: null,
      ragdollRig: null,
      detailLod: null,
      ragdollSpring: createNpcRagdollSpringState(),
      ragdoll: null,
      homeX: spec.x,
      homeY: spec.y,
      homeZ: spec.z,
      homeYaw: spec.rotY,
      mood: 'CALM',
      hp: 100,
      stateTimerSec: 0,
      gestureTimerSec: 0,
      talkCount: 0,
      serviceCooldownUntilMs: 0,
      proximityGreetCooldownUntilMs: 0,
      hitCooldownUntilMs: 0,
      bumpCooldownUntilMs: 0,
      fleeDirX: 0,
      fleeDirZ: 0,
      knockVelX: 0,
      knockVelZ: 0,
      returningHome: false,
      bubble: null,
    });
  };

  // 2A. Pak Satpam standing guard outside Pos Satpam (crisp white uniform shirt + navy pants + security cap!)
  registerNpc({
    name: 'NpcPakSatpam',
    x: -12.2,
    y: 0.06,
    z: 20.8 + S,
    rotY: Math.PI * 0.42,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0xf8fafc,
    outfitBottomHex: 0x0f254a,
    addSatpamCap: true,
    timeOffset: 0.2,
  });

  // 2B. 3 Realistic UNIKOM Students seated on Courtyard Tree-Ring Benches (floor-grounded so hips rest on 0.48m bench!)
  registerNpc({
    name: 'NpcMahasiswa1',
    x: 3.45,
    y: 0.0,
    z: 14.8,
    rotY: -Math.PI / 2,
    variant: 'male',
    behavior: 'SEATED_BENCH',
    outfitTopHex: 0x1e40af,
    outfitBottomHex: 0x1e293b,
    timeOffset: 0.0,
  });
  registerNpc({
    name: 'NpcMahasiswa2',
    x: 4.6,
    y: 0.0,
    z: 27.32,
    rotY: 0,
    variant: 'female',
    behavior: 'SEATED_BENCH',
    outfitTopHex: 0x9f1239,
    outfitBottomHex: 0x1f2937,
    timeOffset: 0.85,
  });
  registerNpc({
    name: 'NpcMahasiswa3',
    x: 10.4,
    y: COURTYARD_PARKING_Y,
    z: 45.4 + S + COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
    rotY: -Math.PI / 2,
    variant: 'female',
    behavior: 'SEATED_BENCH',
    outfitTopHex: 0x0f766e,
    outfitBottomHex: 0x27272a,
    timeOffset: 1.45,
  });

  // 2C. Realistic Walking Bandung Pedestrians centered cleanly on 2.30m Jl. Dipati Ukur sidewalks!
  registerNpc({
    name: 'NpcPedestrianDago',
    x: -31.65 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: 12.0,
    rotY: 0,
    variant: 'female',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0xe2e8f0,
    outfitBottomHex: 0x1e3a5f,
    timeOffset: 0.4,
    patrol: { axis: 'z', min: -90.0, max: 38.0, speed: 1.32, dir: -1 },
  });
  registerNpc({
    name: 'NpcPedestrianDipatiUkur',
    x: -46.05 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -56.0,
    rotY: Math.PI,
    variant: 'male',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x1d4ed8,
    outfitBottomHex: 0x18181b,
    timeOffset: 1.1,
    patrol: { axis: 'z', min: -120.0, max: -24.0, speed: 1.42, dir: -1 },
  });
  registerNpc({
    name: 'NpcPedestrianUnikomPlaza',
    x: -46.25 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -72.0,
    rotY: 0,
    variant: 'female',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x0f766e,
    outfitBottomHex: 0x1e293b,
    timeOffset: 0.65,
    patrol: { axis: 'z', min: -120.0, max: -30.0, speed: 1.28, dir: 1 },
  });
  registerNpc({
    name: 'NpcPedestrianUnikommart',
    x: -31.65 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -8.0,
    rotY: Math.PI,
    variant: 'male',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x7c2d12,
    outfitBottomHex: 0x1e293b,
    timeOffset: 1.75,
    patrol: { axis: 'z', min: -26.0, max: 28.0, speed: 1.35, dir: -1 },
  });

  // 2D. 8 Realistic Rigged GLB UNIKOM Students across the deep Gedung Miracle Cobble Plaza
  registerNpc({
    name: 'NpcMiracleStudent1',
    x: -56.1 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -52.6,
    rotY: Math.PI * 0.45,
    variant: 'female',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0xf1f5f9,
    outfitBottomHex: 0x1f2937,
    heightScale: 0.98,
    timeOffset: 0.25,
  });
  registerNpc({
    name: 'NpcMiracleStudent2',
    x: -55.4 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -54.8,
    rotY: Math.PI * 0.32,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x1e293b,
    outfitBottomHex: 0x334155,
    heightScale: 1.0,
    timeOffset: 1.1,
  });
  registerNpc({
    name: 'NpcMiracleStudent3',
    x: -52.8 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -51.8,
    rotY: Math.PI * 0.58,
    variant: 'male',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0xd6d3d1,
    outfitBottomHex: 0x4b5563,
    heightScale: 1.02,
    timeOffset: 0.65,
    patrol: { axis: 'z', min: -56.5, max: -44.5, speed: 1.18, dir: 1 },
  });
  registerNpc({
    name: 'NpcMiracleStudent4',
    x: -53.2 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -54.6,
    rotY: Math.PI * 0.5,
    variant: 'female',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0xe5e7eb,
    outfitBottomHex: 0x18181b,
    heightScale: 0.96,
    timeOffset: 1.4,
    patrol: { axis: 'z', min: -55.0, max: -51.4, speed: 0.95, dir: 1 },
  });
  registerNpc({
    name: 'NpcMiracleStudent5',
    x: -51.2 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -52.8,
    rotY: Math.PI * 0.42,
    variant: 'male',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x8f2424,
    outfitBottomHex: 0x3b5984,
    heightScale: 1.01,
    timeOffset: 0.9,
    patrol: { axis: 'z', min: -56.0, max: -46.0, speed: 1.24, dir: -1 },
  });
  registerNpc({
    name: 'NpcMiracleStudent6',
    x: -48.6 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -52.2,
    rotY: Math.PI * 0.64,
    variant: 'male',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x2b5d8a,
    outfitBottomHex: 0x9ca3af,
    heightScale: 0.99,
    timeOffset: 0.45,
    patrol: { axis: 'z', min: -58.0, max: -45.5, speed: 1.3, dir: 1 },
  });
  registerNpc({
    name: 'NpcMiracleStudent7',
    x: -48.2 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -54.0,
    rotY: Math.PI * 0.28,
    variant: 'female',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x1f2937,
    outfitBottomHex: 0x475569,
    heightScale: 0.97,
    timeOffset: 1.85,
  });
  registerNpc({
    name: 'NpcMiracleStudent8',
    x: -47.4 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -55.2,
    rotY: Math.PI * 0.52,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x7f1d1d,
    outfitBottomHex: 0x3b82f6,
    heightScale: 1.03,
    timeOffset: 2.2,
  });

  // 2E. Active Traffic-Aware Students crossing the UNIKOM Smart Building 14-stripe Zebra Crossing & strolling nearby
  const roadMinWorldX = DEFAULT_ROAD_MIN_X + DIPATI_UKUR_SHIFT_X;
  const roadMaxWorldX = DEFAULT_ROAD_MAX_X + DIPATI_UKUR_SHIFT_X;
  const crossMinX = -45.55 + DIPATI_UKUR_SHIFT_X;
  const crossMaxX = -31.65 + DIPATI_UKUR_SHIFT_X;

  // Stagger arrivals on both approaches instead of spawning a crowd on the stripes.
  for (const [i, z] of [-81, -53, -43, -89].entries()) {
    const west = i % 2 === 0;
    const target = campusCrossings[i % 3];
    registerNpc({
      name: 'NpcCampusWalker' + i, x: west ? crossMinX : crossMaxX, z,
      y: COURTYARD_UPPER_Y + .08, rotY: z < target ? 0 : Math.PI,
      variant: i < 2 ? 'female' : 'male', behavior: 'CROSSWALK_CROSS',
      outfitTopHex: [0x364865, 0xc6a67e, 0x727952, 0x892e3b][i],
      outfitBottomHex: 0x242735, timeOffset: i * .73,
      crossing: {
        minX: crossMinX, maxX: crossMaxX, z: target, sidewalkZ: target, returningToCrossing: true,
        speed: 1.15 + Math.random() * .46, dir: west ? 1 : -1, waitSec: 2,
        roadMinX: roadMinWorldX, roadMaxX: roadMaxWorldX,
        curbY: COURTYARD_UPPER_Y + .08, roadY: COURTYARD_UPPER_Y + .01,
      },
    });
  }

  registerNpc({
    name: 'NpcZebraCrossStudent',
    x: -44.1 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.02,
    z: -65.4,
    rotY: Math.PI * 0.5,
    variant: 'male',
    behavior: 'CROSSWALK_CROSS',
    outfitTopHex: 0x4a3428,
    outfitBottomHex: 0x18181b,
    heightScale: 1.0,
    timeOffset: 0.0,
    crossing: {
      minX: crossMinX,
      maxX: crossMaxX,
      z: -65.4,
      speed: 1.42,
      dir: 1,
      waitSec: 2.6,
      roadMinX: roadMinWorldX,
      roadMaxX: roadMaxWorldX,
      curbY: COURTYARD_UPPER_Y + 0.08,
      roadY: COURTYARD_UPPER_Y + 0.01,
    },
  });
  registerNpc({
    name: 'NpcSmartSidewalkGirl1',
    x: -46.05 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -68.4,
    rotY: Math.PI,
    variant: 'female',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0xe7e5e4,
    outfitBottomHex: 0x27272a,
    heightScale: 0.98,
    timeOffset: 0.95,
    patrol: { axis: 'z', min: -92.0, max: -50.0, speed: 1.26, dir: -1 },
  });
  registerNpc({
    name: 'NpcSmartSidewalkGirl2',
    x: -46.45 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -69.1,
    rotY: Math.PI * 0.95,
    variant: 'female',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x57534e,
    outfitBottomHex: 0x1c1917,
    heightScale: 0.97,
    timeOffset: 1.5,
    patrol: { axis: 'z', min: -92.0, max: -50.0, speed: 1.24, dir: 1 },
  });
  registerNpc({
    name: 'NpcZebraEastStudent1',
    x: -31.85 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -63.4,
    rotY: -Math.PI * 0.5,
    variant: 'male',
    behavior: 'CROSSWALK_CROSS',
    outfitTopHex: 0x2b4c7e,
    outfitBottomHex: 0x18181b,
    heightScale: 1.01,
    timeOffset: 1.1,
    crossing: {
      minX: crossMinX,
      maxX: crossMaxX,
      z: -63.4,
      speed: 1.46,
      dir: -1,
      waitSec: 3.4,
      roadMinX: roadMinWorldX,
      roadMaxX: roadMaxWorldX,
      curbY: COURTYARD_UPPER_Y + 0.08,
      roadY: COURTYARD_UPPER_Y + 0.01,
    },
  });
  registerNpc({
    name: 'NpcZebraEastStudent2',
    x: -31.95 + DIPATI_UKUR_SHIFT_X,
    y: COURTYARD_UPPER_Y + 0.08,
    z: -61.8,
    rotY: -Math.PI * 0.5,
    variant: 'female',
    behavior: 'CROSSWALK_CROSS',
    outfitTopHex: 0x1e4d3a,
    outfitBottomHex: 0x18181b,
    heightScale: 0.98,
    timeOffset: 2.1,
    crossing: {
      minX: crossMinX,
      maxX: crossMaxX,
      z: -61.8,
      speed: 1.36,
      dir: -1,
      waitSec: 4.2,
      roadMinX: roadMinWorldX,
      roadMaxX: roadMaxWorldX,
      curbY: COURTYARD_UPPER_Y + 0.08,
      roadY: COURTYARD_UPPER_Y + 0.01,
    },
  });

  // 2F. 7 Rigged GLB Human Scale-Anchor Students & Visitors at Unikommart (exact Street View red boxes!)
  const unikommartSwY = COURTYARD_UPPER_Y + 0.08;
  registerNpc({
    name: 'NpcUnikommartPylonGirl',
    x: -31.8 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -13.2,
    rotY: -Math.PI * 0.5,
    variant: 'female',
    behavior: 'CROSSWALK_CROSS',
    outfitTopHex: 0xe5e7eb,
    outfitBottomHex: 0x18181b,
    heightScale: 0.98,
    timeOffset: 0.7,
    crossing: {
      minX: crossMinX,
      maxX: crossMaxX,
      z: -13.2,
      speed: 1.35,
      dir: -1,
      waitSec: 3.8,
      roadMinX: roadMinWorldX,
      roadMaxX: roadMaxWorldX,
      curbY: unikommartSwY,
      roadY: COURTYARD_UPPER_Y + 0.01,
    },
  });
  registerNpc({
    name: 'NpcUnikommartGroup1',
    x: -28.9 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -10.3,
    rotY: -Math.PI * 0.42,
    variant: 'female',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x1c1917,
    outfitBottomHex: 0x18181b,
    heightScale: 0.97,
    timeOffset: 0.85,
  });
  registerNpc({
    name: 'NpcUnikommartGroup2',
    x: -28.5 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -8.8,
    rotY: -Math.PI * 0.55,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x18181b,
    outfitBottomHex: 0x27272a,
    heightScale: 1.0,
    timeOffset: 1.4,
  });
  registerNpc({
    name: 'NpcUnikommartGroup3',
    x: -27.7 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -8.1,
    rotY: -Math.PI * 0.62,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x4b5563,
    outfitBottomHex: 0x18181b,
    heightScale: 1.01,
    timeOffset: 1.95,
  });
  registerNpc({
    name: 'NpcUnikommartSeatedCube',
    x: -30.98 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -1.6,
    rotY: -Math.PI * 0.5,
    variant: 'female',
    behavior: 'SEATED_BENCH',
    outfitTopHex: 0x334155,
    outfitBottomHex: 0x1e293b,
    heightScale: 0.98,
    timeOffset: 0.55,
  });
  registerNpc({
    name: 'NpcUnikommartDoorStudent',
    x: -24.25,
    y: unikommartSwY + 0.72,
    z: -4.85,
    rotY: -Math.PI * 0.5,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x18181b,
    outfitBottomHex: 0x1f2937,
    heightScale: 0.99,
    timeOffset: 1.15,
  });
  registerNpc({
    name: 'NpcUnikommartPorchSitter',
    x: -23.95,
    y: unikommartSwY + 0.72,
    z: -1.95,
    rotY: -Math.PI * 0.5,
    variant: 'male',
    behavior: 'SEATED_BENCH',
    outfitTopHex: 0xe2e8f0,
    outfitBottomHex: 0x1e293b,
    heightScale: 1.0,
    timeOffset: 1.75,
  });

  // 2G. 11 Animated Rigged GLB Human Scale-Anchor Students at UNIKOM Smart Building (Photos 1, 2, 4 & 5/6 red boxes!)
  // 7 Sidewalk group students walking/hanging out along the widened Smart Building medallion sidewalk
  registerNpc({
    name: 'NpcSmartWalkStudent1',
    x: -46.25 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -84.0,
    rotY: Math.PI * 0.15,
    variant: 'female',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x18181b,
    outfitBottomHex: 0x18181b,
    heightScale: 0.98,
    timeOffset: 0.2,
  });
  registerNpc({
    name: 'NpcSmartWalkStudent2',
    x: -45.85 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -84.9,
    rotY: Math.PI * 0.28,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0xf1f5f9,
    outfitBottomHex: 0x18181b,
    heightScale: 1.01,
    timeOffset: 0.75,
  });
  registerNpc({
    name: 'NpcSmartWalkStudent3',
    x: -46.45 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -85.5,
    rotY: Math.PI * 0.22,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x1c1917,
    outfitBottomHex: 0x334155,
    heightScale: 0.99,
    timeOffset: 1.3,
  });
  registerNpc({
    name: 'NpcSmartWalkStudent4',
    x: -45.65 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -86.8,
    rotY: Math.PI * 0.12,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x273142,
    outfitBottomHex: 0x18181b,
    heightScale: 1.0,
    timeOffset: 1.85,
  });
  registerNpc({
    name: 'NpcSmartWalkStudent5',
    x: -46.3 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -87.7,
    rotY: Math.PI * 0.35,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x4d4b3a,
    outfitBottomHex: 0x1f2937,
    heightScale: 1.02,
    timeOffset: 0.5,
  });
  registerNpc({
    name: 'NpcSmartWalkStudent6',
    x: -45.85 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -88.6,
    rotY: Math.PI * 0.25,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x1e2d4a,
    outfitBottomHex: 0x18181b,
    heightScale: 1.0,
    timeOffset: 1.1,
  });
  registerNpc({
    name: 'NpcSmartWalkStudent7',
    x: -46.15 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -89.4,
    rotY: Math.PI * 0.3,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x6b6052,
    outfitBottomHex: 0x27272a,
    heightScale: 0.99,
    timeOffset: 1.65,
  });
  // 2 Lobby entrance visitors standing inside silver automatic sliding glass doors (centered at smartCenterZ = -91.6!)
  registerNpc({
    name: 'NpcSmartLobbyStudent1',
    x: -57.2 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -91.2,
    rotY: Math.PI * 0.5,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0xe2e8f0,
    outfitBottomHex: 0x475569,
    heightScale: 1.0,
    timeOffset: 0.4,
  });
  registerNpc({
    name: 'NpcSmartLobbyStudent2',
    x: -57.1 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -92.0,
    rotY: Math.PI * 0.42,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0xd6d3d1,
    outfitBottomHex: 0x1e293b,
    heightScale: 0.99,
    timeOffset: 1.2,
  });
  // 2 Students chatting cleanly on the paved West sidewalk beside the North "OUT" exit totem (never inside planter or floating on pedestal!)
  registerNpc({
    name: 'NpcSmartOutTotemStudent1',
    x: -46.35 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -123.2,
    rotY: Math.PI * 0.65,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0xf1f5f9,
    outfitBottomHex: 0x18181b,
    heightScale: 1.0,
    timeOffset: 0.9,
  });
  registerNpc({
    name: 'NpcSmartOutTotemStudent2',
    x: -46.25 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -124.25,
    rotY: Math.PI * 0.25,
    variant: 'female',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0xd6cfc4,
    outfitBottomHex: 0x64748b,
    heightScale: 0.97,
    timeOffset: 1.55,
  });

  // 2H. 5 Rigged GLB Human Scale-Anchor NPCs at Gedung Miracle UTV & BNI
  registerNpc({
    name: 'NpcMiracleBniWalker',
    x: -52.6 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -31.4,
    rotY: Math.PI * 0.48,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x93b4d8,
    outfitBottomHex: 0x9c8b70,
    heightScale: 1.0,
    timeOffset: 0.35,
  });
  registerNpc({
    name: 'NpcMiracleFrontWhiteGuy',
    x: -46.6 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -34.2,
    rotY: Math.PI * 0.25,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0xf1f5f9,
    outfitBottomHex: 0x4b5563,
    heightScale: 1.01,
    timeOffset: 0.85,
  });
  registerNpc({
    name: 'NpcMiracleFrontBeigeGuy',
    x: -46.4 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -38.2,
    rotY: Math.PI * 0.18,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0xb8a890,
    outfitBottomHex: 0x3b3830,
    heightScale: 1.0,
    timeOffset: 1.4,
  });
  registerNpc({
    name: 'NpcMiracleAtmGirl',
    x: -53.1 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -27.8,
    rotY: Math.PI * 0.85,
    variant: 'female',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x1e293b,
    outfitBottomHex: 0x18181b,
    heightScale: 0.97,
    timeOffset: 0.6,
  });
  registerNpc({
    name: 'NpcMiracleBniDoorGirl',
    x: -55.8 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -30.0,
    rotY: Math.PI * 0.52,
    variant: 'female',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0xe5e7eb,
    outfitBottomHex: 0x18181b,
    heightScale: 0.98,
    timeOffset: 1.15,
  });

  // 2I. 3 Rigged GLB Human NPCs inside & outside shifted Warung Nasi SPG!
  registerNpc({
    name: 'NpcWarungSpgCashier',
    x: -55.8 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -21.3,
    rotY: Math.PI * 0.45,
    variant: 'female',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x166534,
    outfitBottomHex: 0x1f2937,
    heightScale: 0.97,
    timeOffset: 0.5,
  });
  registerNpc({
    name: 'NpcWarungSpgDiner',
    x: -55.2 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -19.3,
    rotY: -Math.PI * 0.5,
    variant: 'male',
    behavior: 'SEATED_BENCH',
    outfitTopHex: 0x334155,
    outfitBottomHex: 0x18181b,
    heightScale: 1.0,
    timeOffset: 1.05,
  });
  registerNpc({
    name: 'NpcWarungSpgKioskBuyer',
    x: -47.1 + DIPATI_UKUR_SHIFT_X,
    y: unikommartSwY,
    z: -18.9,
    rotY: -Math.PI * 0.65,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x7f1d1d,
    outfitBottomHex: 0x1e293b,
    heightScale: 1.0,
    timeOffset: 1.55,
  });

  // 2I. Realistic North Jl. Dipati Ukur Mahasiswa & Pedestrians (Richeese -> Indomaret 85 -> TOMORO -> KABOBS -> Betuah)
  const northSwY = COURTYARD_UPPER_Y + 0.08;
  registerNpc({
    name: 'NpcPedestrianNorthEast1',
    x: -31.65 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -146.0,
    rotY: Math.PI,
    variant: 'male',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x1e3a8a,
    outfitBottomHex: 0x18181b,
    accessories: { backpackColor: 0x1f2937, lanyard: true, almamaterCrest: true },
    timeOffset: 0.3,
    patrol: { axis: 'z', min: -214.0, max: -124.0, speed: 1.36, dir: -1 },
  });
  registerNpc({
    name: 'NpcPedestrianNorthEast2',
    x: -31.85 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -188.0,
    rotY: 0,
    variant: 'female',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0xf1f5f9,
    outfitBottomHex: 0x334155,
    accessories: { toteBagColor: 0xe7e5e4, glasses: true, propInHand: 'coffee' },
    timeOffset: 1.25,
    patrol: { axis: 'z', min: -232.0, max: -148.0, speed: 1.22, dir: 1 },
  });
  registerNpc({
    name: 'NpcPedestrianNorthWest1',
    x: -46.05 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -154.0,
    rotY: Math.PI,
    variant: 'female',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x0f766e,
    outfitBottomHex: 0x1e293b,
    accessories: { backpackColor: 0x44403c, lanyard: true, propInHand: 'phone' },
    timeOffset: 0.7,
    patrol: { axis: 'z', min: -230.0, max: -128.0, speed: 1.28, dir: -1 },
  });
  registerNpc({
    name: 'NpcPedestrianNorthWest2',
    x: -46.25 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -212.0,
    rotY: 0,
    variant: 'male',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x374151,
    outfitBottomHex: 0x111827,
    accessories: { backpackColor: 0x1e3a5f, headphones: true, baseballCapColor: 0x18181b },
    timeOffset: 1.85,
    patrol: { axis: 'z', min: -242.0, max: -162.0, speed: 1.42, dir: 1 },
  });
  registerNpc({
    name: 'NpcIndomaretStudent1',
    x: -31.1 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -171.2,
    rotY: Math.PI * 0.15,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x1d4ed8,
    outfitBottomHex: 0x1e293b,
    accessories: { backpackColor: 0x1f2937, lanyard: true, almamaterCrest: true, propInHand: 'coffee' },
    timeOffset: 0.45,
  });
  registerNpc({
    name: 'NpcIndomaretStudent2',
    x: -31.0 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -169.9,
    rotY: Math.PI * 0.92,
    variant: 'female',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x9f1239,
    outfitBottomHex: 0x1f2937,
    accessories: { toteBagColor: 0xd6cfc2, lanyard: true, propInHand: 'phone' },
    timeOffset: 1.1,
  });
  registerNpc({
    name: 'NpcTomoroStudent1',
    x: -31.15 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -184.4 + TOMORO_SHIFT_Z,
    rotY: -Math.PI * 0.25,
    variant: 'female',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0xe2e8f0,
    outfitBottomHex: 0x27272a,
    accessories: { toteBagColor: 0x1e293b, glasses: true, propInHand: 'coffee' },
    timeOffset: 0.9,
  });
  registerNpc({
    name: 'NpcTomoroStudent2',
    x: -31.35 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -185.7 + TOMORO_SHIFT_Z,
    rotY: Math.PI * 0.12,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x0f172a,
    outfitBottomHex: 0x334155,
    accessories: { backpackColor: 0x365314, headphones: true, propInHand: 'folder' },
    timeOffset: 1.5,
  });
  registerNpc({
    name: 'NpcKabobsStudent1',
    x: -46.35 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -186.5,
    rotY: Math.PI * 0.55,
    variant: 'male',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x92400e,
    outfitBottomHex: 0x1e293b,
    accessories: { backpackColor: 0x1f2937, baseballCapColor: 0x1e3a8a, propInHand: 'phone' },
    timeOffset: 0.6,
    patrol: { axis: 'z', min: -199.0, max: -178.0, speed: 1.24, dir: -1 },
  });
  registerNpc({
    name: 'NpcLaundryStudent1',
    x: -46.2 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -206.4,
    rotY: Math.PI * 0.45,
    variant: 'female',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x4338ca,
    outfitBottomHex: 0x18181b,
    accessories: { backpackColor: 0x581c2c, lanyard: true },
    timeOffset: 1.35,
    patrol: { axis: 'z', min: -222.0, max: -200.0, speed: 1.18, dir: -1 },
  });
  registerNpc({
    name: 'NpcFourCsStudent1',
    x: -31.2 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -204.2,
    rotY: -Math.PI * 0.45,
    variant: 'female',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x15803d,
    outfitBottomHex: 0x1e293b,
    accessories: { toteBagColor: 0xe7e5e4, glasses: true, propInHand: 'coffee' },
    timeOffset: 0.8,
    patrol: { axis: 'z', min: -216.0, max: -194.0, speed: 1.22, dir: 1 },
  });

  // 2J. Active Courtyard Strollers & North Jl. Dipati Ukur Traffic-Aware Street Crossers
  registerNpc({
    name: 'NpcCourtyardWalker1',
    x: -6.8,
    y: 0.0,
    z: 18.0,
    rotY: 0,
    variant: 'male',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x1d4ed8,
    outfitBottomHex: 0x18181b,
    accessories: { backpackColor: 0x1f2937, lanyard: true, almamaterCrest: true },
    timeOffset: 0.4,
    patrol: { axis: 'z', min: 11.5, max: 32.0, speed: 1.28, dir: 1 },
  });
  registerNpc({
    name: 'NpcCourtyardWalker2',
    x: 1.8,
    y: 0.0,
    z: 22.0,
    rotY: Math.PI * 0.5,
    variant: 'female',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x0f766e,
    outfitBottomHex: 0x1e293b,
    accessories: { toteBagColor: 0xe7e5e4, lanyard: true, propInHand: 'folder' },
    timeOffset: 1.2,
    patrol: { axis: 'x', min: -8.5, max: 6.8, speed: 1.2, dir: -1 },
  });
  registerNpc({
    name: 'NpcCrossIndomaretStudent',
    x: crossMaxX,
    y: northSwY,
    z: -175.5,
    rotY: -Math.PI * 0.5,
    variant: 'male',
    behavior: 'CROSSWALK_CROSS',
    outfitTopHex: 0x1e3a8a,
    outfitBottomHex: 0x111827,
    accessories: { backpackColor: 0x334155, lanyard: true, propInHand: 'coffee' },
    timeOffset: 0.5,
    crossing: {
      minX: crossMinX,
      maxX: crossMaxX,
      z: -175.5,
      speed: 1.44,
      dir: -1,
      waitSec: 3.1,
      roadMinX: roadMinWorldX,
      roadMaxX: roadMaxWorldX,
      curbY: northSwY,
      roadY: COURTYARD_UPPER_Y + 0.01,
    },
  });
  registerNpc({
    name: 'NpcCrossTomoroStudent',
    x: crossMinX,
    y: northSwY,
    z: -196.5,
    rotY: Math.PI * 0.5,
    variant: 'female',
    behavior: 'CROSSWALK_CROSS',
    outfitTopHex: 0xe2e8f0,
    outfitBottomHex: 0x1f2937,
    accessories: { toteBagColor: 0x1e293b, glasses: true, propInHand: 'coffee' },
    timeOffset: 1.4,
    crossing: {
      minX: crossMinX,
      maxX: crossMaxX,
      z: -196.5,
      speed: 1.38,
      dir: 1,
      waitSec: 3.6,
      roadMinX: roadMinWorldX,
      roadMaxX: roadMaxWorldX,
      curbY: northSwY,
      roadY: COURTYARD_UPPER_Y + 0.01,
    },
  });
  registerNpc({
    name: 'NpcCrossBetuahStudent',
    x: crossMaxX,
    y: northSwY,
    z: -233.5,
    rotY: -Math.PI * 0.5,
    variant: 'male',
    behavior: 'CROSSWALK_CROSS',
    outfitTopHex: 0x9f1239,
    outfitBottomHex: 0x18181b,
    accessories: { backpackColor: 0x1f2937, headphones: true },
    timeOffset: 0.85,
    crossing: {
      minX: crossMinX,
      maxX: crossMaxX,
      z: -233.5,
      speed: 1.48,
      dir: -1,
      waitSec: 2.9,
      roadMinX: roadMinWorldX,
      roadMaxX: roadMaxWorldX,
      curbY: northSwY,
      roadY: COURTYARD_UPPER_Y + 0.01,
    },
  });
  registerNpc({
    name: 'NpcBetuahStudent1',
    x: -46.6 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -235.6,
    rotY: Math.PI * 0.2,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x1e40af,
    outfitBottomHex: 0x18181b,
    accessories: { backpackColor: 0x1f2937, lanyard: true, almamaterCrest: true },
    timeOffset: 0.5,
  });
  registerNpc({
    name: 'NpcBetuahStudent2',
    x: -46.5 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -234.3,
    rotY: Math.PI * 0.9,
    variant: 'male',
    behavior: 'STANDING_IDLE',
    outfitTopHex: 0x334155,
    outfitBottomHex: 0x0f172a,
    accessories: { backpackColor: 0x334155, glasses: true, propInHand: 'phone' },
    timeOffset: 1.65,
  });
  registerNpc({
    name: 'NpcPedestrianBetuahEast',
    x: -31.65 + DIPATI_UKUR_SHIFT_X,
    y: northSwY,
    z: -238.0,
    rotY: 0,
    variant: 'male',
    behavior: 'PATROL_WALK',
    outfitTopHex: 0x475569,
    outfitBottomHex: 0x1e293b,
    accessories: { backpackColor: 0x44403c, propInHand: 'folder' },
    timeOffset: 0.95,
    patrol: { axis: 'z', min: -248.0, max: -206.0, speed: 1.3, dir: 1 },
  });

  // Load & mount realistic rigged ReadyPlayerMe/Mixamo human GLBs onto all NPC slots
  const npcTintMatCache = new Map<string, THREE.Material>();
  const mountRealisticNpc = (slot: RealisticNpcSlot, tpl: PreparedNpcTemplate) => {
    if (disposed || slot.riggedModel) return;
    const cloned = cloneSkinned(tpl.scene);
    // One skeleton per NPC instead of one per skinned mesh (10x fewer bone-matrix passes & bone-texture uploads)
    shareClonedSkeletons(cloned);

    // Subtle realistic clothing tinting while keeping sculpted face, hair, skin & shading textures intact!
    cloned.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;

      const lname = (mesh.name || '').toLowerCase();
      const applyTint = (srcMat: THREE.Material, hex: number): THREE.Material => {
        const key = `${srcMat.uuid}|${hex}`;
        const cached = npcTintMatCache.get(key);
        if (cached) return cached;
        const nextMat = srcMat.clone();
        nextMat.userData = { ...nextMat.userData, npcOwnedMaterial: true };
        const std = nextMat as THREE.MeshStandardMaterial;
        if (std.color) {
          std.color.setHex(hex);
          // For Pak Satpam crisp white uniform, brighten slightly so texture reads cleanly as white shirt
          if (hex === 0xf8fafc) {
            std.roughness = Math.min(0.85, (std.roughness ?? 0.7) + 0.05);
          }
        }
        npcTintMatCache.set(key, nextMat);
        return nextMat;
      };

      if (slot.outfitTopHex !== undefined && /outfit_top|shirt|jacket|torso|top/.test(lname)) {
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map((m) => applyTint(m, slot.outfitTopHex!))
          : applyTint(mesh.material, slot.outfitTopHex);
      } else if (
        slot.outfitBottomHex !== undefined &&
        /outfit_bottom|pants|trouser|bottom/.test(lname)
      ) {
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map((m) => applyTint(m, slot.outfitBottomHex!))
          : applyTint(mesh.material, slot.outfitBottomHex);
      }
    });

    if (slot.addSatpamCap) {
      const headBone = cloned.getObjectByName('Head');
      if (headBone) {
        headBone.add(buildSatpamCapMesh());
      }
    }
    if (slot.accessories) {
      attachMahasiswaAccessories(cloned, slot.accessories);
    }

    const holder = new THREE.Group();
    holder.name = `${slot.name}RiggedGLB`;
    const hScale = slot.heightScale ?? 1;
    cloned.scale.setScalar(tpl.scale * hScale);
    cloned.position.set(0, tpl.groundOffsetY * hScale, 0);
    holder.add(cloned);

    const mixer = new THREE.AnimationMixer(cloned);
    const idleAction = mixer.clipAction(tpl.idleClip);
    const walkAction = mixer.clipAction(tpl.walkClip);
    const seatedAction = mixer.clipAction(tpl.seatedClip);
    idleAction.setLoop(THREE.LoopRepeat, Infinity);
    walkAction.setLoop(THREE.LoopRepeat, Infinity);
    seatedAction.setLoop(THREE.LoopRepeat, Infinity);
    idleAction.timeScale = 0.9;
    walkAction.timeScale = slot.patrol
      ? THREE.MathUtils.clamp(slot.patrol.speed / 1.32, 0.72, 1.25)
      : 0.96;
    seatedAction.timeScale = 0.55;

    const initialAction =
      slot.behavior === 'SEATED_BENCH'
        ? seatedAction
        : slot.behavior === 'PATROL_WALK'
          ? walkAction
          : idleAction;
    initialAction.play();
    mixer.setTime(slot.timeOffset);

    // Detach fallback cleanly so only the realistic rigged 3D human renders!
    slot.fallback.visible = false;
    slot.fallback.parent?.remove(slot.fallback);
    slot.root.add(holder);
    slot.mixer = mixer;
    slot.riggedModel = holder;
    slot.idleAction = idleAction;
    slot.walkAction = walkAction;
    slot.seatedAction = seatedAction;
    slot.headBone = cloned.getObjectByName('Head') ?? null;
    slot.rightArmBone =
      cloned.getObjectByName('RightArm') ?? cloned.getObjectByName('mixamorigRightArm') ?? null;
    slot.leftArmBone =
      cloned.getObjectByName('LeftArm') ?? cloned.getObjectByName('mixamorigLeftArm') ?? null;
    slot.ragdollRig = extractNpcRagdollBoneRig(cloned, tpl.restHipsY);
    slot.detailLod = collectCharacterDetailLod(cloned);
  };

  const isJsdom =
    typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');

  const loadVariantNpcTemplate = async (
    loader: GLTFLoader,
    variant: AvatarVariant
  ): Promise<void> => {
    const cfg = NPC_VARIANT_URLS[variant];
    try {
      const [modelGltf, idleGltf, walkGltf] = await Promise.all([
        loader.loadAsync(cfg.model),
        loader.loadAsync(cfg.idle),
        loader.loadAsync(cfg.walk),
      ]);
      if (disposed) {
        disposeTemplateScene(modelGltf.scene);
        return;
      }

      const tplScene = modelGltf.scene;
      loadedTemplates.push(tplScene);
      tplScene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(tplScene);
      const rawHeight = box.max.y - box.min.y;
      const scale = rawHeight > 0.1 ? cfg.targetHeight / rawHeight : 1;
      const groundOffsetY = Number.isFinite(box.min.y) ? -box.min.y * scale : 0;
      const hipsBone = tplScene.getObjectByName('Hips');
      const restHipsY = hipsBone && hipsBone.position.y > 0.2 ? hipsBone.position.y : 1.0;

      const extractClip = (gltf: GLTF, name: string): THREE.AnimationClip =>
        gltf.animations[0] ?? new THREE.AnimationClip(name, 1, []);

      const prepared: PreparedNpcTemplate = {
        scene: tplScene,
        scale,
        groundOffsetY,
        restHipsY,
        idleClip: sanitizeRpmClip(extractClip(idleGltf, `${variant}_npc_idle`), restHipsY),
        walkClip: sanitizeRpmClip(extractClip(walkGltf, `${variant}_npc_walk`), restHipsY),
        seatedClip: createSeatedTypingClip(restHipsY, variant),
      };

      for (const slot of npcSlots) {
        if (slot.variant === variant) {
          mountRealisticNpc(slot, prepared);
        }
      }
    } catch {
      // Keep smooth rounded fallback cleanly on offline/network errors
    }
  };

  const assetsReady: Promise<void> =
    loadExternalModels && typeof window !== 'undefined' && !isJsdom
      ? (() => {
          const loader = new GLTFLoader();
          return Promise.allSettled([
            loadVariantNpcTemplate(loader, 'male'),
            loadVariantNpcTemplate(loader, 'female'),
            trafficCarManager.startLoading(),
            trafficBikeManager.startLoading(),
          ]).then(() => undefined);
        })()
      : Promise.resolve();

  // =========================================================================
  // 3. NPC: KUCING KAMPUS (SLEEPING/RELAXING ON WEST TREE-RING BENCH)
  // =========================================================================
  const catAnims: CampusCatAnim[] = [];
  const buildSleepingCat = (
    name: string,
    x: number,
    y: number,
    z: number,
    rotY: number,
    furMat: THREE.Material,
    bellyMat: THREE.Material,
    phase: number
  ) => {
    const cat = new THREE.Group();
    cat.name = name;
    cat.position.set(x, y, z);
    cat.rotation.y = rotY;

    const torso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 14, 12)), furMat);
    torso.scale.set(1.35, 0.72, 1.0);
    torso.position.set(0, 0.11, 0);
    torso.castShadow = true;

    const chestPatch = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 12, 10)), bellyMat);
    chestPatch.scale.set(0.9, 0.7, 0.95);
    chestPatch.position.set(0.12, 0.09, 0.04);

    const head = new THREE.Group();
    head.position.set(0.19, 0.14, 0.04);
    const skull = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 12, 10)), furMat);
    const muzzle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.045, 10, 8)), bellyMat);
    muzzle.position.set(0.075, -0.02, 0);
    const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.014, 6, 6)), catNoseMat);
    nose.position.set(0.11, -0.012, 0);
    const earGeo = trackGeo(new THREE.ConeGeometry(0.034, 0.068, 6));
    const earL = new THREE.Mesh(earGeo, furMat);
    earL.position.set(0.01, 0.088, 0.055);
    earL.rotation.z = -0.18;
    const earR = new THREE.Mesh(earGeo, furMat);
    earR.position.set(0.01, 0.088, -0.055);
    earR.rotation.z = -0.18;
    head.add(skull, muzzle, nose, earL, earR);

    for (const pz of [-0.055, 0.055]) {
      const paw = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 8, 6)), bellyMat);
      paw.scale.set(1.3, 0.6, 0.9);
      paw.position.set(0.24, 0.03, pz + 0.03);
      cat.add(paw);
    }

    const tailPivot = new THREE.Group();
    tailPivot.position.set(-0.19, 0.08, 0);
    const tailSeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.028, 0.24, 10)), furMat);
    tailSeg.rotation.z = Math.PI / 2;
    tailSeg.position.set(-0.1, 0, 0.04);
    tailSeg.rotation.y = 0.45;
    tailPivot.add(tailSeg);

    cat.add(torso, chestPatch, head, tailPivot);
    group.add(cat);
    catAnims.push({
      id: name,
      root: cat,
      persona: getNpcPersona(name, 'cat'),
      torso,
      tailPivot,
      head,
      phase,
      talkCount: 0,
      serviceCooldownUntilMs: 0,
      happyTimerSec: 0,
      startleTimerSec: 0,
      bubble: null,
    });
  };

  buildSleepingCat('NpcKucingKampusBench', -4.22, 0.48, 18.85, 0.65, catOrangeMat, catCreamMat, 0.0);

  // =========================================================================
  // 4. INTERACTIVE NPC DIEGETIC VOICE WAVE INDICATOR, AI REACTIONS & COMBAT
  // =========================================================================
  const WAVE_TONE_COLORS: Record<NpcBubbleTone, { bg: string; bar: string; border: string }> = {
    info: { bg: 'rgba(10, 13, 18, 0.78)', bar: '#38BDF8', border: 'rgba(56, 189, 248, 0.55)' },
    warm: { bg: 'rgba(10, 13, 18, 0.78)', bar: '#34D399', border: 'rgba(52, 211, 153, 0.55)' },
    warn: { bg: 'rgba(10, 13, 18, 0.82)', bar: '#F59E0B', border: 'rgba(245, 158, 11, 0.65)' },
    panic: { bg: 'rgba(18, 10, 12, 0.85)', bar: '#F87171', border: 'rgba(248, 113, 113, 0.7)' },
    cat: { bg: 'rgba(10, 13, 18, 0.78)', bar: '#FB923C', border: 'rgba(251, 146, 60, 0.6)' },
  };

  const createVoiceWaveHandle = (
    parent: THREE.Object3D,
    heightY: number
  ): NpcVoiceWaveHandle | null => {
    if (typeof document === 'undefined' || isJsdom) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return null;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.name = 'NpcVoiceWaveIndicator';
    sprite.position.set(0, heightY, 0);
    sprite.scale.set(0.38, 0.19, 1);
    sprite.visible = false;
    parent.add(sprite);
    return { sprite, canvas, ctx, tex, mat, tone: 'info', timerSec: 0, lastPhaseBucket: -1 };
  };

  const drawVoiceWave = (wave: NpcVoiceWaveHandle, phaseSec: number): void => {
    const bucket = Math.floor(phaseSec * 12);
    if (wave.lastPhaseBucket === bucket) return;
    wave.lastPhaseBucket = bucket;

    const { ctx, canvas } = wave;
    const w = canvas.width;
    const h = canvas.height;
    const palette = WAVE_TONE_COLORS[wave.tone] ?? WAVE_TONE_COLORS.info;

    ctx.clearRect(0, 0, w, h);

    // Compact dark obsidian pill with 1px hairline border (zero floating text!)
    const padX = 18;
    const padY = 12;
    const bw = w - padX * 2;
    const bh = h - padY * 2;
    const r = bh * 0.5;
    ctx.beginPath();
    ctx.moveTo(padX + r, padY);
    ctx.lineTo(padX + bw - r, padY);
    ctx.arcTo(padX + bw, padY, padX + bw, padY + r, r);
    ctx.arcTo(padX + bw, padY + bh, padX + bw - r, padY + bh, r);
    ctx.lineTo(padX + r, padY + bh);
    ctx.arcTo(padX, padY + bh, padX, padY + r, r);
    ctx.arcTo(padX, padY, padX + r, padY, r);
    ctx.closePath();
    ctx.fillStyle = palette.bg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    // 5 animated vertical equalizer bars representing live spoken voice
    const barCount = 5;
    const barW = 6;
    const gap = 8;
    const totalW = barCount * barW + (barCount - 1) * gap;
    const startX = (w - totalW) * 0.5;
    const cy = h * 0.5;
    ctx.fillStyle = palette.bar;
    for (let i = 0; i < barCount; i += 1) {
      const env = i === 2 ? 1.0 : i === 1 || i === 3 ? 0.8 : 0.55;
      const amp = 0.35 + 0.65 * Math.abs(Math.sin(phaseSec * 7.5 + i * 1.15));
      const barH = Math.max(6, Math.round(24 * env * amp));
      const bx = startX + i * (barW + gap);
      ctx.fillRect(bx, cy - barH * 0.5, barW, barH);
    }
    wave.tex.needsUpdate = true;
  };

  const showBubbleOnHuman = (
    slot: RealisticNpcSlot,
    _text: string,
    tone: NpcBubbleTone,
    durationSec = 3.4
  ): void => {
    if (!slot.bubble) {
      const waveY = slot.behavior === 'SEATED_BENCH' ? 1.52 : 1.98;
      slot.bubble = createVoiceWaveHandle(slot.root, waveY);
    }
    if (slot.bubble) {
      slot.bubble.tone = tone;
      slot.bubble.timerSec = durationSec;
      slot.bubble.sprite.visible = true;
      slot.bubble.mat.opacity = 1;
      slot.bubble.lastPhaseBucket = -1;
      drawVoiceWave(slot.bubble, 0);
    }
  };

  const showBubbleOnCat = (
    cat: CampusCatAnim,
    _text: string,
    tone: NpcBubbleTone,
    durationSec = 2.6
  ): void => {
    if (!cat.bubble) {
      cat.bubble = createVoiceWaveHandle(cat.root, 0.58);
    }
    if (cat.bubble) {
      cat.bubble.tone = tone;
      cat.bubble.timerSec = durationSec;
      cat.bubble.sprite.visible = true;
      cat.bubble.mat.opacity = 1;
      cat.bubble.lastPhaseBucket = -1;
      drawVoiceWave(cat.bubble, 0);
    }
  };

  const switchNpcClip = (
    slot: RealisticNpcSlot,
    nextKind: 'idle' | 'walk' | 'seated',
    timeScale?: number
  ): void => {
    if (!slot.mixer) return;
    const actionMap = {
      idle: slot.idleAction,
      walk: slot.walkAction,
      seated: slot.seatedAction,
    };
    const nextAction = actionMap[nextKind];
    if (!nextAction) return;
    if (slot.activeClipKind !== nextKind) {
      actionMap[slot.activeClipKind]?.fadeOut(0.16);
      nextAction.reset().fadeIn(0.16).play();
      slot.activeClipKind = nextKind;
    }
    if (timeScale !== undefined) {
      nextAction.timeScale = timeScale;
    }
  };

  let lastAmbientGreetGlobalMs = 0;

  const getInteractiveNpcs = (): InteractiveNpcSnapshot[] => {
    const out: InteractiveNpcSnapshot[] = [];
    for (let i = 0; i < npcSlots.length; i += 1) {
      const s = npcSlots[i];
      if (!s.root.visible) continue;
      out.push({
        id: s.name,
        displayName: s.persona.displayName,
        role: s.persona.role,
        roleLabel: s.persona.roleLabel,
        actionVerb: s.persona.actionVerb,
        x: s.root.position.x,
        y: s.root.position.y,
        z: s.root.position.z,
        isCat: false,
        mood: s.mood,
        hp: s.hp,
      });
    }
    for (let i = 0; i < catAnims.length; i += 1) {
      const c = catAnims[i];
      if (!c.root.visible) continue;
      out.push({
        id: c.id,
        displayName: c.persona.displayName,
        role: c.persona.role,
        roleLabel: c.persona.roleLabel,
        actionVerb: c.persona.actionVerb,
        x: c.root.position.x,
        y: c.root.position.y,
        z: c.root.position.z,
        isCat: true,
        mood: 'CALM',
        hp: 100,
      });
    }
    return out;
  };

  const interactWithNpc = (
    npcId: string,
    ctx: NpcInteractContext
  ): NpcInteractOutcome | null => {
    const cat = catAnims.find((c) => c.id === npcId);
    if (cat) {
      const canHeal =
        cat.persona.canHealHp > 0 && ctx.nowMs >= cat.serviceCooldownUntilMs;
      const picked = pickNpcDialogueLine(
        cat.persona,
        'TALK',
        ctx,
        cat.talkCount,
        canHeal
      );
      cat.talkCount += 1;
      cat.happyTimerSec = 3.5;
      if (picked.healHp > 0) {
        cat.serviceCooldownUntilMs = ctx.nowMs + cat.persona.healCooldownMs;
      }
      showBubbleOnCat(cat, picked.text, picked.tone, 2.2);
      return {
        npcId: cat.id,
        displayName: cat.persona.displayName,
        roleLabel: cat.persona.roleLabel,
        voicePitch: cat.persona.voicePitch,
        voiceClipId: picked.voiceClipId,
        text: picked.text,
        tone: picked.tone,
        healHp: picked.healHp,
        x: cat.root.position.x,
        y: cat.root.position.y,
        z: cat.root.position.z,
      };
    }

    const slot = npcSlots.find((s) => s.name === npcId);
    if (!slot || slot.mood === 'KNOCKED_DOWN') return null;

    const canHeal =
      slot.persona.canHealHp > 0 && ctx.nowMs >= slot.serviceCooldownUntilMs;
    const picked = pickNpcDialogueLine(
      slot.persona,
      'TALK',
      ctx,
      slot.talkCount,
      canHeal
    );
    slot.talkCount += 1;
    slot.mood = 'TALKING';
    slot.stateTimerSec = 4.2;
    slot.gestureTimerSec = 2.4;
    if (picked.healHp > 0) {
      slot.serviceCooldownUntilMs = ctx.nowMs + slot.persona.healCooldownMs;
    }
    if (slot.behavior === 'PATROL_WALK') {
      switchNpcClip(slot, 'idle', 0.9);
    }
    showBubbleOnHuman(slot, picked.text, picked.tone, 3.6);
    return {
      npcId: slot.name,
      displayName: slot.persona.displayName,
      roleLabel: slot.persona.roleLabel,
      voicePitch: slot.persona.voicePitch,
      voiceClipId: picked.voiceClipId,
      text: picked.text,
      tone: picked.tone,
      healHp: picked.healHp,
      x: slot.root.position.x,
      y: slot.root.position.y,
      z: slot.root.position.z,
    };
  };

  const triggerSatpamWitness = (incidentX: number, incidentZ: number): void => {
    const satpam = npcSlots.find((s) => s.persona.role === 'SATPAM');
    if (!satpam || satpam.mood === 'KNOCKED_DOWN' || satpam.mood === 'HOSTILE_WARNING') {
      return;
    }
    const d = Math.hypot(
      satpam.root.position.x - incidentX,
      satpam.root.position.z - incidentZ
    );
    if (d <= 14.5) {
      satpam.mood = 'HOSTILE_WARNING';
      satpam.stateTimerSec = 5.0;
      satpam.gestureTimerSec = 2.2;
      const line = pickNpcDialogueLine(
        satpam.persona,
        'SATPAM_WITNESS',
        {
          playerHealth: 100,
          playerRidingBike: false,
          holdingFood: false,
          holdingUsb: false,
          nowMs: Date.now(),
        },
        satpam.talkCount,
        false
      );
      showBubbleOnHuman(satpam, line.text, line.tone, 3.4);
      onNpcSpeak?.({
        npcId: satpam.name,
        displayName: satpam.persona.displayName,
        roleLabel: satpam.persona.roleLabel,
        voicePitch: satpam.persona.voicePitch,
        voiceClipId: line.voiceClipId,
        text: line.text,
        tone: line.tone,
        healHp: 0,
        x: satpam.root.position.x,
        y: satpam.root.position.y,
        z: satpam.root.position.z,
      });
    }
  };

  const alertNearbyBystanders = (cx: number, cz: number, excludeName: string) => {
    let alerted = 0;
    for (let i = 0; i < npcSlots.length && alerted < 3; i += 1) {
      const other = npcSlots[i];
      if (
        other.name === excludeName ||
        !other.root.visible ||
        other.mood !== 'CALM' ||
        other.behavior === 'SEATED_BENCH'
      ) {
        continue;
      }
      const dx = other.root.position.x - cx;
      const dz = other.root.position.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq > 6.5 * 6.5 || distSq < 0.01) continue;
      other.mood = other.persona.role === 'SATPAM' ? 'HOSTILE_WARNING' : 'STARTLED';
      other.stateTimerSec = 2.1;
      other.gestureTimerSec = 0.9;
      other.crossingCommitted = false;
      alerted += 1;
    }
  };

  const triggerNpcVehicleRagdoll = (
    slot: RealisticNpcSlot,
    impact: NpcVehicleImpactResult,
    fromVehicle = true
  ) => {
    slot.mood = 'KNOCKED_DOWN';
    slot.stateTimerSec = Math.max(2.4, impact.ragdollDurationSec);
    slot.crossingCommitted = false;
    slot.gestureTimerSec = 0;
    slot.knockVelX = 0;
    slot.knockVelZ = 0;

    if (!isMotorcyclePositionIndoors(impact.pushOutX, impact.pushOutZ)) {
      slot.root.position.x = impact.pushOutX;
      slot.root.position.z = impact.pushOutZ;
    }

    slot.ragdoll = createNpcRagdollState(impact, fromVehicle);
    resetNpcRagdollSpringState(slot.ragdollSpring);

    const launchSpeed = Math.hypot(impact.impactVelX, impact.impactVelZ);
    if (launchSpeed > 0.05) {
      slot.root.rotation.y = Math.atan2(-impact.impactVelX, -impact.impactVelZ);
    }
    switchNpcClip(slot, 'idle', 0.06);

    if (fromVehicle && impact.impactIntensity >= 0.45) {
      alertNearbyBystanders(slot.root.position.x, slot.root.position.z, slot.name);
    }
  };

  const applyHitToHumanSlot = (
    slot: RealisticNpcSlot,
    damage: number,
    dirX: number,
    dirZ: number,
    isBikeHit: boolean,
    heavy: boolean,
    vehicleImpact?: NpcVehicleImpactResult
  ): NpcHitEffect => {
    const outcome = computeNpcHitOutcome(slot.persona, slot.hp, damage, isBikeHit);
    slot.hp = outcome.nextHp;
    const forceVehicleKnockdown = Boolean(vehicleImpact?.shouldRagdoll);
    const knockedDown = forceVehicleKnockdown || outcome.knockedDown;
    slot.mood = knockedDown ? 'KNOCKED_DOWN' : outcome.nextMood;

    if (forceVehicleKnockdown && vehicleImpact) {
      triggerNpcVehicleRagdoll(slot, vehicleImpact, true);
    } else {
      const pushSpeed = isBikeHit ? 5.6 : heavy ? 4.2 : 2.6;
      if (slot.behavior !== 'SEATED_BENCH') {
        slot.knockVelX = dirX * pushSpeed;
        slot.knockVelZ = dirZ * pushSpeed;
      }

      if (knockedDown) {
        const meleeImpact: NpcVehicleImpactResult = {
          hitZone: 'FRONT_CENTER',
          shouldRagdoll: true,
          impactVelX: dirX * (heavy ? 3.2 : 2.2),
          impactVelZ: dirZ * (heavy ? 3.2 : 2.2),
          pushOutX: slot.root.position.x,
          pushOutZ: slot.root.position.z,
          launchUpVel: heavy ? 1.65 : 1.15,
          ragdollDurationSec: 5.5,
          impactIntensity: heavy ? 0.45 : 0.3,
          spinRate: (dirX >= 0 ? 1 : -1) * 1.4,
          pitchRate: -3.2,
          rollRate: (dirX >= 0 ? -1 : 1) * 1.4,
          faceDown: false,
          damage,
        };
        triggerNpcVehicleRagdoll(slot, meleeImpact, false);
      } else if (outcome.nextMood === 'FLEEING') {
        slot.stateTimerSec = 4.6;
        slot.fleeDirX = dirX;
        slot.fleeDirZ = dirZ;
        if (slot.behavior !== 'SEATED_BENCH') {
          switchNpcClip(slot, 'walk', 1.65);
        }
      } else if (outcome.nextMood === 'HOSTILE_WARNING') {
        slot.stateTimerSec = 4.5;
        slot.gestureTimerSec = 1.8;
      }
    }

    showBubbleOnHuman(slot, outcome.line, outcome.tone, 4.6);

    if (slot.persona.role !== 'SATPAM') {
      triggerSatpamWitness(slot.root.position.x, slot.root.position.z);
    }

    return {
      npcId: slot.name,
      displayName: slot.persona.displayName,
      roleLabel: slot.persona.roleLabel,
      voicePitch: slot.persona.voicePitch,
      voiceClipId: outcome.voiceClipId,
      text: outcome.line,
      tone: outcome.tone,
      damageApplied: Math.max(0, Math.round(damage)),
      remainingHp: outcome.nextHp,
      knockedDown,
      counterDamage: forceVehicleKnockdown ? 0 : outcome.counterDamage,
      counterCause:
        !forceVehicleKnockdown && outcome.counterDamage > 0
          ? `Didorong ${slot.persona.displayName} (Satpam)`
          : '',
      x: slot.root.position.x,
      y: slot.root.position.y,
      z: slot.root.position.z,
    };
  };

  const punchNpc = (
    npcId: string,
    damage: number,
    dirX: number,
    dirZ: number,
    heavy: boolean
  ): NpcHitEffect | null => {
    const slot = npcSlots.find((s) => s.name === npcId);
    if (!slot || slot.mood === 'KNOCKED_DOWN') return null;
    return applyHitToHumanSlot(slot, damage, dirX, dirZ, false, heavy);
  };

  const notifyNpcEmote = (
    playerPos: { x: number; y: number; z: number },
    emote: PlayerEmoteId,
    nowMs: number
  ): NpcInteractOutcome | null => {
    const trigger: NpcTrigger =
      emote === 'WAVE'
        ? 'EMOTE_WAVE'
        : emote === 'DANCE'
          ? 'EMOTE_DANCE'
          : emote === 'RAISE_HAND'
            ? 'EMOTE_RAISE_HAND'
            : 'EMOTE_SIT';
    const ctx: NpcInteractContext = {
      playerHealth: 100,
      playerRidingBike: false,
      holdingFood: false,
      holdingUsb: false,
      nowMs,
    };

    let closestOutcome: NpcInteractOutcome | null = null;
    let closestDist = 7.5;

    for (let i = 0; i < npcSlots.length; i += 1) {
      const s = npcSlots[i];
      if (!s.root.visible || s.mood === 'KNOCKED_DOWN' || s.mood === 'FLEEING') continue;
      const d = Math.hypot(
        s.root.position.x - playerPos.x,
        s.root.position.z - playerPos.z
      );
      if (d > 7.5 || Math.abs(s.root.position.y - (playerPos.y - PLAYER_EYE_HEIGHT)) > 2.4) continue;

      const picked = pickNpcDialogueLine(s.persona, trigger, ctx, s.talkCount, false);
      s.mood = 'TALKING';
      s.stateTimerSec = 3.2;
      s.gestureTimerSec = 2.0;
      showBubbleOnHuman(s, picked.text, picked.tone, 3.8);
      if (d < closestDist) {
        closestDist = d;
        closestOutcome = {
          npcId: s.name,
          displayName: s.persona.displayName,
          roleLabel: s.persona.roleLabel,
          voicePitch: s.persona.voicePitch,
          voiceClipId: picked.voiceClipId,
          text: picked.text,
          tone: picked.tone,
          healHp: 0,
          x: s.root.position.x,
          y: s.root.position.y,
          z: s.root.position.z,
        };
      }
    }

    for (let i = 0; i < catAnims.length; i += 1) {
      const c = catAnims[i];
      const d = Math.hypot(
        c.root.position.x - playerPos.x,
        c.root.position.z - playerPos.z
      );
      if (d <= 5.5) {
        const picked = pickNpcDialogueLine(c.persona, trigger, ctx, c.talkCount, false);
        c.happyTimerSec = 2.4;
        showBubbleOnCat(c, picked.text, picked.tone, 3.2);
        if (d < closestDist) {
          closestDist = d;
          closestOutcome = {
            npcId: c.id,
            displayName: c.persona.displayName,
            roleLabel: c.persona.roleLabel,
            voicePitch: c.persona.voicePitch,
            voiceClipId: picked.voiceClipId,
            text: picked.text,
            tone: picked.tone,
            healHp: 0,
            x: c.root.position.x,
            y: c.root.position.y,
            z: c.root.position.z,
          };
        }
      }
    }

    return closestOutcome;
  };

  const notifyNpcHorn = (
    playerPos: { x: number; y: number; z: number },
    nowMs: number
  ): NpcInteractOutcome | null => {
    const ctx: NpcInteractContext = {
      playerHealth: 100,
      playerRidingBike: true,
      holdingFood: false,
      holdingUsb: false,
      nowMs,
    };
    let closestOutcome: NpcInteractOutcome | null = null;
    let closestDist = 11.5;

    for (let i = 0; i < npcSlots.length; i += 1) {
      const s = npcSlots[i];
      if (!s.root.visible || s.mood === 'KNOCKED_DOWN') continue;
      const d = Math.hypot(
        s.root.position.x - playerPos.x,
        s.root.position.z - playerPos.z
      );
      if (d > 11.5 || Math.abs(s.root.position.y - (playerPos.y - PLAYER_EYE_HEIGHT)) > 2.6) continue;

      const picked = pickNpcDialogueLine(s.persona, 'HORN', ctx, s.talkCount, false);
      s.mood = s.persona.role === 'SATPAM' ? 'HOSTILE_WARNING' : 'STARTLED';
      s.stateTimerSec = 2.8;
      s.gestureTimerSec = 1.4;
      showBubbleOnHuman(s, picked.text, picked.tone, 3.6);
      if (d < closestDist) {
        closestDist = d;
        closestOutcome = {
          npcId: s.name,
          displayName: s.persona.displayName,
          roleLabel: s.persona.roleLabel,
          voicePitch: s.persona.voicePitch,
          voiceClipId: picked.voiceClipId,
          text: picked.text,
          tone: picked.tone,
          healHp: 0,
          x: s.root.position.x,
          y: s.root.position.y,
          z: s.root.position.z,
        };
      }
    }

    for (let i = 0; i < catAnims.length; i += 1) {
      const c = catAnims[i];
      const d = Math.hypot(
        c.root.position.x - playerPos.x,
        c.root.position.z - playerPos.z
      );
      if (d <= 9.0) {
        const picked = pickNpcDialogueLine(c.persona, 'HORN', ctx, c.talkCount, false);
        c.startleTimerSec = 1.8;
        showBubbleOnCat(c, picked.text, picked.tone, 3.0);
      }
    }

    return closestOutcome;
  };

  const checkMotorcycleNpcHit = (
    bikeX: number,
    bikeY: number,
    bikeZ: number,
    bikeYaw: number,
    bikeSpeed: number,
    nowMs: number,
    vehicleHalfWidth = 0.48,
    vehicleHalfLength = 1.05,
    isCar = false
  ): NpcHitEffect | null => {
    const absSpeed = Math.abs(bikeSpeed);
    if (absSpeed < 2.2) return null;
    const travelSign = bikeSpeed >= 0 ? 1 : -1;
    const fwdX = -Math.sin(bikeYaw) * travelSign;
    const fwdZ = -Math.cos(bikeYaw) * travelSign;
    const broadRad = vehicleHalfLength + vehicleHalfWidth + NPC_HUMAN_RADIUS + 0.5;
    const broadRadSq = broadRad * broadRad;

    for (let i = 0; i < npcSlots.length; i += 1) {
      const s = npcSlots[i];
      if (!s.root.visible || s.mood === 'KNOCKED_DOWN' || s.behavior === 'SEATED_BENCH') {
        continue;
      }
      if (nowMs < s.hitCooldownUntilMs) continue;
      if (Math.abs(s.root.position.y - bikeY) > 1.7) continue;

      const dx = s.root.position.x - bikeX;
      const dz = s.root.position.z - bikeZ;
      if (dx * dx + dz * dz > broadRadSq) continue;

      const obb = checkVehicleObbVsNpc(
        s.root.position.x,
        s.root.position.z,
        NPC_HUMAN_RADIUS + 0.08,
        bikeX,
        bikeZ,
        fwdX,
        fwdZ,
        vehicleHalfWidth,
        vehicleHalfLength
      );
      if (!obb.hit) continue;

      const impact = evaluateNpcVehicleImpact({
        npcX: s.root.position.x,
        npcZ: s.root.position.z,
        vehicleX: bikeX,
        vehicleZ: bikeZ,
        fwdX,
        fwdZ,
        halfWidth: vehicleHalfWidth,
        halfLength: vehicleHalfLength,
        speed: absSpeed,
        isCar,
      });

      if (impact.hitZone === 'REAR_CLIP') continue;

      s.hitCooldownUntilMs = nowMs + 1600;
      const vLen = Math.hypot(impact.impactVelX, impact.impactVelZ);
      const dirX = vLen > 0.05 ? impact.impactVelX / vLen : fwdX;
      const dirZ = vLen > 0.05 ? impact.impactVelZ / vLen : fwdZ;

      if (impact.shouldRagdoll) {
        return applyHitToHumanSlot(s, impact.damage, dirX, dirZ, true, true, impact);
      }

      // Gentle low-speed side brush (2.2-3.0 m/s): shove sideways cleanly & startle without flying
      const sideSign = obb.localSide >= 0 ? 1 : -1;
      s.knockVelX = obb.rightX * sideSign * 2.1;
      s.knockVelZ = obb.rightZ * sideSign * 2.1;
      s.mood = s.persona.role === 'SATPAM' ? 'HOSTILE_WARNING' : 'STARTLED';
      s.stateTimerSec = 1.9;
      return applyHitToHumanSlot(s, 8, obb.rightX * sideSign, obb.rightZ * sideSign, false, false);
    }

    return null;
  };

  const resolveNpcCollision = (
    x: number,
    z: number,
    actorRadius: number,
    actorGroundY: number,
    actorSpeed = 0,
    nowMs = Date.now(),
    actorSource?: NpcBumpSource
  ): NpcCollisionResult & { bumpReaction?: NpcInteractOutcome } => {
    const res = resolveActorAgainstNpcs(x, z, actorRadius, actorGroundY, getInteractiveNpcs());
    if (!res.blocked || !res.bumpedNpcId) {
      return res;
    }

    const resolvedSource: NpcBumpSource =
      actorSource ?? (actorRadius >= 0.8 ? 'CAR' : actorRadius > 0.4 ? 'BIKE' : 'FOOT');
    const slot = npcSlots.find((s) => s.name === res.bumpedNpcId);
    if (slot && slot.mood !== 'KNOCKED_DOWN' && actorSpeed >= 1.1) {
      if (slot.behavior !== 'SEATED_BENCH') {
        const shove = THREE.MathUtils.clamp(actorSpeed * 0.45, 0.85, 2.75);
        slot.knockVelX = res.bumpDirX * shove;
        slot.knockVelZ = res.bumpDirZ * shove;
      }
      if (nowMs >= slot.bumpCooldownUntilMs) {
        slot.bumpCooldownUntilMs = nowMs + 2800;
        slot.mood = slot.persona.role === 'SATPAM' ? 'HOSTILE_WARNING' : 'STARTLED';
        slot.stateTimerSec = 1.85;
        slot.gestureTimerSec = 0.0;
        // Strict context matching: foot bumps NEVER trigger horn/vehicle lines!
        const trigger: NpcTrigger =
          resolvedSource === 'CAR' || resolvedSource === 'BIKE'
            ? 'BUMP_VEHICLE'
            : actorSpeed >= 3.0
              ? 'BUMP_FOOT_HARD'
              : 'BUMP_FOOT_LIGHT';
        const picked = pickNpcDialogueLine(
          slot.persona,
          trigger,
          {
            playerHealth: 100,
            playerRidingBike: resolvedSource === 'BIKE',
            playerDrivingCar: resolvedSource === 'CAR',
            holdingFood: false,
            holdingUsb: false,
            nowMs,
          },
          slot.talkCount,
          false
        );
        slot.talkCount += 1;
        showBubbleOnHuman(slot, picked.text, picked.tone, 2.4);
        const bumpReaction: NpcInteractOutcome = {
          npcId: slot.name,
          displayName: slot.persona.displayName,
          roleLabel: slot.persona.roleLabel,
          voicePitch: slot.persona.voicePitch,
          voiceClipId: picked.voiceClipId,
          text: picked.text,
          tone: picked.tone,
          healHp: 0,
          x: slot.root.position.x,
          y: slot.root.position.y,
          z: slot.root.position.z,
        };
        return { ...res, bumpReaction };
      }
    }

    return res;
  };

  const resolveNpcsAgainstTraffic = (
    agents: readonly TrafficAgent[],
    nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
  ): void => {
    if (!agents || agents.length === 0) return;
    for (let i = 0; i < npcSlots.length; i += 1) {
      const slot = npcSlots[i];
      if (!slot.root.visible || slot.behavior === 'SEATED_BENCH') continue;

      const res = resolveNpcAgainstTraffic(
        slot.root.position.x,
        slot.root.position.z,
        NPC_HUMAN_RADIUS,
        slot.root.position.y,
        agents
      );
      if (!res.blocked) continue;

      if (!isMotorcyclePositionIndoors(res.x, res.z)) {
        slot.root.position.x = res.x;
        slot.root.position.z = res.z;
      }

      if (res.hitAgent && res.impactSpeed >= 2.2 && nowMs >= slot.hitCooldownUntilMs) {
        const agent = res.hitAgent;
        const impact = evaluateNpcVehicleImpact({
          npcX: slot.root.position.x,
          npcZ: slot.root.position.z,
          vehicleX: agent.root.position.x,
          vehicleZ: agent.root.position.z,
          fwdX: 0,
          fwdZ: agent.dirZ,
          halfWidth: agent.halfWidth,
          halfLength: agent.halfLength,
          speed: res.impactSpeed,
          isCar: agent.kind !== 'MOTOR',
          lateralVelX: agent.lateralVelX ?? 0,
          lateralVelZ: 0,
        });

        if (impact.hitZone === 'REAR_CLIP') continue;

        slot.hitCooldownUntilMs = nowMs + 2400;
        if (impact.shouldRagdoll) {
          triggerNpcVehicleRagdoll(slot, impact, true);
        } else {
          const shove = THREE.MathUtils.clamp(1.1 + res.impactSpeed * 0.36, 1.3, 3.2);
          slot.knockVelX = res.pushDirX * shove;
          slot.knockVelZ = res.pushDirZ * shove;
          slot.mood = 'STARTLED';
          slot.stateTimerSec = 1.9;
          slot.gestureTimerSec = 0;
        }

        const picked = pickNpcDialogueLine(
          slot.persona,
          'BUMP_VEHICLE',
          {
            playerHealth: 100,
            playerRidingBike: res.hitAgent.kind === 'MOTOR',
            playerDrivingCar: res.hitAgent.kind !== 'MOTOR',
            holdingFood: false,
            holdingUsb: false,
            nowMs,
          },
          slot.talkCount,
          false
        );
        slot.talkCount += 1;
        showBubbleOnHuman(slot, picked.text, picked.tone, 2.5);
        onNpcSpeak?.({
          npcId: slot.name,
          displayName: slot.persona.displayName,
          roleLabel: slot.persona.roleLabel,
          voicePitch: slot.persona.voicePitch,
          voiceClipId: picked.voiceClipId,
          text: picked.text,
          tone: picked.tone,
          healHp: 0,
          x: slot.root.position.x,
          y: slot.root.position.y,
          z: slot.root.position.z,
        });

        // Normal drivers brake briefly in shock; reckless drivers keep gunning it
        if (res.hitAgent.driverStyle !== 'RECKLESS' && res.impactSpeed >= 4.0) {
          res.hitAgent.postHitStopSec = Math.max(res.hitAgent.postHitStopSec ?? 0, 1.4);
        }
      }
    }
  };

  const getRoadCrossingPedestrians = (): TrafficPedestrianInput[] => {
    const out: TrafficPedestrianInput[] = [];
    const minBandX = DEFAULT_ROAD_MIN_X + DIPATI_UKUR_SHIFT_X - 1.0;
    const maxBandX = DEFAULT_ROAD_MAX_X + DIPATI_UKUR_SHIFT_X + 1.0;
    for (let i = 0; i < npcSlots.length; i += 1) {
      const s = npcSlots[i];
      if (!s.root.visible || s.mood === 'KNOCKED_DOWN') continue;
      const sx = s.root.position.x;
      if (sx >= minBandX && sx <= maxBandX) {
        out.push({ x: sx, z: s.root.position.z, radius: NPC_HUMAN_RADIUS });
      }
    }
    return out;
  };

  let currentQuality: GraphicsQuality = 'HIGH';
  const applyQuality = (quality: GraphicsQuality) => {
    currentQuality = quality;
  };
  // Pre-allocated scratch buffers for zero-GC nearest-NPC culling cap on LOW/MEDIUM
  const npcCandidateOrder: Array<{ idx: number; distSq: number; priority: boolean }> = npcSlots.map(
    (_, idx) => ({ idx, distSq: Infinity, priority: false })
  );
  const npcAllowedMask = new Uint8Array(npcSlots.length);

  const update = (
    dtSec: number,
    timeSec: number,
    outdoorVisible: boolean,
    stepOwnTraffic = true,
    playerPos?: { x: number; z: number },
    renderDistance = 100,
    externalTrafficAgents?: readonly TrafficAgent[]
  ) => {
    if (!outdoorVisible) return;

    const clampedDt = Math.min(0.1, Math.max(0, dtSec));
    const activeTraffic = externalTrafficAgents ?? trafficAgents;

    // 1) Advance Jl. Dipati Ukur street traffic when running standalone + distance-cull far traffic vehicles by renderDistance & quality
    if (stepOwnTraffic) {
      stepStreetTraffic(trafficAgents, clampedDt, undefined, getRoadCrossingPedestrians());
      stepCityTraffic(trafficAgents, clampedDt);
    }
    // Keep oncoming moving traffic visible far ahead on every quality tier so cars never pop in suddenly
    const trafficCullZ = Math.max(72, renderDistance);
    if (playerPos) {
      const pz = playerPos.z;
      for (let i = 0; i < trafficAgents.length; i += 1) {
        const agent = trafficAgents[i];
        const near =
          !isTrafficAgentInactive(agent) &&
          Math.hypot(agent.root.position.x - (playerPos.x ?? agent.root.position.x), agent.root.position.z - pz) <= trafficCullZ;
        if (agent.root.visible !== near) {
          agent.root.visible = near;
        }
      }
    }

    // 2) Update all realistic rigged human NPC skeletal animations, interactive AI, bubbles & patrols
    const npcRadius =
      currentQuality === 'LOW'
        ? Math.min(22, Math.max(18, renderDistance * 0.34))
        : currentQuality === 'MEDIUM'
          ? Math.min(34, Math.max(24, renderDistance * 0.42))
          : Math.min(60, Math.max(28, renderDistance * 0.5));
    const npcCullDistSq = npcRadius * npcRadius;
    const maxVisibleNpcs =
      currentQuality === 'LOW' ? 6 : currentQuality === 'MEDIUM' ? 12 : npcSlots.length;
    const applyNpcCap = Boolean(playerPos) && maxVisibleNpcs < npcSlots.length;
    if (applyNpcCap && playerPos) {
      npcAllowedMask.fill(0);
      for (let i = 0; i < npcSlots.length; i += 1) {
        const slot = npcSlots[i];
        const dx = playerPos.x - slot.root.position.x;
        const dz = playerPos.z - slot.root.position.z;
        const distSq = dx * dx + dz * dz;
        const entry = npcCandidateOrder[i];
        entry.idx = i;
        entry.distSq = distSq;
        entry.priority =
          (slot.bubble !== null && slot.bubble.timerSec > 0) ||
          slot.mood === 'KNOCKED_DOWN' ||
          distSq <= 30.25;
      }
      npcCandidateOrder.sort((a, b) =>
        a.priority !== b.priority ? (a.priority ? -1 : 1) : a.distSq - b.distSq
      );
      let shown = 0;
      for (let i = 0; i < npcCandidateOrder.length; i += 1) {
        const entry = npcCandidateOrder[i];
        if (entry.distSq > npcCullDistSq) continue;
        if (shown < maxVisibleNpcs || entry.priority) {
          npcAllowedMask[entry.idx] = 1;
          shown += 1;
        }
      }
    }
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let i = 0; i < npcSlots.length; i += 1) {
      const slot = npcSlots[i];
      let playerDistSq = Infinity;
      let dxToPlayer = 0;
      let dzToPlayer = 0;
      if (playerPos) {
        dxToPlayer = playerPos.x - slot.root.position.x;
        dzToPlayer = playerPos.z - slot.root.position.z;
        playerDistSq = dxToPlayer * dxToPlayer + dzToPlayer * dzToPlayer;
        const near = playerDistSq <= npcCullDistSq && (!applyNpcCap || npcAllowedMask[i] === 1);
        if (slot.root.visible !== near) {
          slot.root.visible = near;
        }
        if (!near) {
          // Keep approaching students moving without animating offscreen rigs.
          if (slot.crossing?.sidewalkZ !== undefined && slot.mood === 'CALM') {
            if (slot.pauseTimerSec > 0) slot.pauseTimerSec -= clampedDt;
            else walkSidewalk(slot, slot.crossing, clampedDt);
          }
          continue;
        }
        // Eyeballs / teeth are sub-pixel at range: skip their draw calls until the player is close enough to see them
        if (slot.detailLod) updateCharacterDetailLod(slot.detailLod, Math.sqrt(playerDistSq));
      }

      // Diegetic voice wave indicator animation & fade-out
      if (slot.bubble && slot.bubble.timerSec > 0) {
        slot.bubble.timerSec = Math.max(0, slot.bubble.timerSec - clampedDt);
        if (slot.bubble.timerSec <= 0) {
          slot.bubble.sprite.visible = false;
        } else {
          drawVoiceWave(slot.bubble, timeSec + slot.timeOffset);
          slot.bubble.mat.opacity =
            slot.bubble.timerSec < 0.45 ? slot.bubble.timerSec / 0.45 : 1;
        }
      }

      if (slot.mixer && slot.mood !== 'KNOCKED_DOWN') {
        if (playerDistSq <= 400) {
          // <= 20m: full 60Hz crisp skeletal animation
          slot.mixer.update(clampedDt);
          slot.animAccumSec = 0;
        } else {
          // Distance-LOD skeletal throttling: 30Hz (20-36m), 15Hz (>36m) with accumulated dt
          const stepInterval = playerDistSq <= 1296 ? 1 / 30 : 1 / 15;
          slot.animAccumSec += clampedDt;
          if (slot.animAccumSec >= stepInterval) {
            slot.mixer.update(slot.animAccumSec);
            slot.animAccumSec = 0;
          }
        }
      }

      // Full 3D airborne ballistic + bounce + multi-bone spring ragdoll + GTA stand-up choreography
      if (slot.mood === 'KNOCKED_DOWN') {
        if (slot.ragdoll) {
          const groundY = getCourtyardGroundY(
            slot.root.position.x,
            slot.root.position.z,
            slot.homeY
          );
          const stepRes = stepNpcRagdollBody(
            slot.ragdoll,
            slot.root.position,
            clampedDt,
            (cx, cz) => !isMotorcyclePositionIndoors(cx, cz)
          );
          slot.root.position.y = groundY + slot.ragdoll.offsetY;
          slot.stateTimerSec = Math.max(0, slot.ragdoll.totalSec - slot.ragdoll.elapsedSec);

          if (slot.ragdollRig && slot.riggedModel) {
            if (slot.mixer && slot.ragdoll.standUpBlend > 0.35) {
              slot.mixer.update(
                clampedDt * THREE.MathUtils.smoothstep(slot.ragdoll.standUpBlend, 0.4, 0.95)
              );
            }
            applyNpcMultiBoneRagdollPose(
              slot.ragdollRig,
              slot.ragdollSpring,
              slot.ragdoll,
              slot.riggedModel,
              slot.root,
              groundY,
              clampedDt
            );
          } else {
            // Smooth fallback capsule tumble & stand-up (jsdom / pre-GLB mount)
            const standUp = slot.ragdoll.standUpBlend;
            const liePitch = slot.ragdoll.faceDown ? Math.PI * 0.47 : -Math.PI * 0.47;
            slot.root.rotation.x = slot.ragdoll.airborne
              ? slot.ragdoll.tumblePitch
              : THREE.MathUtils.lerp(liePitch, 0, THREE.MathUtils.smoothstep(standUp, 0.1, 0.92));
            slot.root.rotation.z = slot.ragdoll.airborne
              ? slot.ragdoll.tumbleRoll
              : THREE.MathUtils.lerp(slot.ragdoll.tumbleRoll * 0.5, 0, standUp);
          }

          if (stepRes.done) {
            const wasVehicleHit = slot.ragdoll.fromVehicle;
            const fleeSideX = slot.root.position.x >= -39.0 + DIPATI_UKUR_SHIFT_X ? 1 : -1;
            slot.ragdoll = null;
            resetNpcRagdollSpringState(slot.ragdollSpring);
            if (slot.riggedModel) {
              slot.riggedModel.position.y = 0;
              slot.riggedModel.rotation.set(0, 0, 0);
            }
            if (slot.ragdollRig?.hips) {
              slot.ragdollRig.hips.position.y = slot.ragdollRig.restHipsY;
            }
            slot.root.rotation.x = 0;
            slot.root.rotation.z = 0;
            slot.root.position.y = groundY;
            slot.hp = 100;
            if (wasVehicleHit && slot.behavior !== 'SEATED_BENCH') {
              // Step hurriedly off the roadway onto the sidewalk after getting back up
              slot.mood = 'FLEEING';
              slot.stateTimerSec = 2.4;
              slot.fleeDirX = fleeSideX;
              slot.fleeDirZ = 0;
              slot.returningHome = slot.behavior === 'STANDING_IDLE';
              switchNpcClip(slot, 'walk', 1.45);
            } else {
              slot.mood = 'CALM';
              slot.returningHome = slot.behavior === 'STANDING_IDLE';
              switchNpcClip(
                slot,
                slot.behavior === 'SEATED_BENCH'
                  ? 'seated'
                  : slot.behavior === 'PATROL_WALK'
                    ? 'walk'
                    : 'idle'
              );
            }
          }
          continue;
        }

        // Legacy fallback if KNOCKED_DOWN was set externally without ragdoll state
        slot.stateTimerSec = Math.max(0, slot.stateTimerSec - clampedDt);
        slot.root.rotation.x = THREE.MathUtils.lerp(
          slot.root.rotation.x,
          -Math.PI * 0.45,
          Math.min(1, clampedDt * 9)
        );
        slot.root.position.y = THREE.MathUtils.lerp(
          slot.root.position.y,
          slot.homeY + 0.14,
          Math.min(1, clampedDt * 9)
        );
        if (slot.stateTimerSec <= 0) {
          slot.hp = 100;
          slot.mood = 'CALM';
          slot.returningHome = slot.behavior === 'STANDING_IDLE';
          switchNpcClip(
            slot,
            slot.behavior === 'SEATED_BENCH'
              ? 'seated'
              : slot.behavior === 'PATROL_WALK'
                ? 'walk'
                : 'idle'
          );
        }
        continue;
      }

      // Knockback velocity slide (non-ragdoll light bumps)
      if (Math.abs(slot.knockVelX) > 0.03 || Math.abs(slot.knockVelZ) > 0.03) {
        const candX = slot.root.position.x + slot.knockVelX * clampedDt;
        const candZ = slot.root.position.z + slot.knockVelZ * clampedDt;
        if (!isMotorcyclePositionIndoors(candX, candZ)) {
          slot.root.position.x = candX;
          slot.root.position.z = candZ;
        }
        const damp = Math.exp(-7.5 * clampedDt);
        slot.knockVelX *= damp;
        slot.knockVelZ *= damp;
      } else {
        slot.knockVelX = 0;
        slot.knockVelZ = 0;
      }

      // Mood & reaction state machine
      if (slot.stateTimerSec > 0) {
        slot.stateTimerSec = Math.max(0, slot.stateTimerSec - clampedDt);
        if (slot.stateTimerSec <= 0) {
          if (slot.mood === 'FLEEING') {
            slot.mood = 'CALM';
            slot.returningHome = slot.behavior === 'STANDING_IDLE';
            if (slot.behavior === 'PATROL_WALK') {
              switchNpcClip(slot, 'walk', 0.96);
            } else if (slot.behavior === 'STANDING_IDLE') {
              switchNpcClip(slot, 'walk', 0.85);
            }
          } else {
            slot.mood = 'CALM';
            if (slot.behavior === 'PATROL_WALK') {
              switchNpcClip(slot, 'walk', 0.96);
            }
          }
        }
      }

      if (slot.gestureTimerSec > 0) {
        slot.gestureTimerSec = Math.max(0, slot.gestureTimerSec - clampedDt);
      }

      // Smoothly restore upright posture if returning from any residual tilt
      if (
        Math.abs(slot.root.rotation.x) > 0.005 ||
        Math.abs(slot.root.rotation.z) > 0.005 ||
        Math.abs(slot.root.position.y - slot.homeY) > 0.005
      ) {
        slot.root.rotation.x = THREE.MathUtils.lerp(slot.root.rotation.x, 0, Math.min(1, clampedDt * 8));
        slot.root.rotation.z = THREE.MathUtils.lerp(slot.root.rotation.z, 0, Math.min(1, clampedDt * 8));
        slot.root.position.y = THREE.MathUtils.lerp(slot.root.position.y, slot.homeY, Math.min(1, clampedDt * 8));
      }

      // Fleeing sprint movement
      if (slot.mood === 'FLEEING' && slot.behavior !== 'SEATED_BENCH') {
        const fleeSpeed = 2.65;
        const candX = slot.root.position.x + slot.fleeDirX * fleeSpeed * clampedDt;
        const candZ = slot.root.position.z + slot.fleeDirZ * fleeSpeed * clampedDt;
        const distFromHome = Math.hypot(candX - slot.homeX, candZ - slot.homeZ);
        if (distFromHome < 9.5 && !isMotorcyclePositionIndoors(candX, candZ)) {
          slot.root.position.x = candX;
          slot.root.position.z = candZ;
        }
        const fleeYaw = Math.atan2(slot.fleeDirX, slot.fleeDirZ);
        slot.root.rotation.y = lerpAngle(slot.root.rotation.y, fleeYaw, Math.min(1, clampedDt * 9));
        continue;
      }

      // Return to home post after fleeing or knockback
      if (slot.returningHome && slot.behavior === 'STANDING_IDLE') {
        const hx = slot.homeX - slot.root.position.x;
        const hz = slot.homeZ - slot.root.position.z;
        const hDist = Math.hypot(hx, hz);
        if (hDist > 0.25) {
          switchNpcClip(slot, 'walk', 0.88);
          const step = Math.min(hDist, 1.35 * clampedDt);
          slot.root.position.x += (hx / hDist) * step;
          slot.root.position.z += (hz / hDist) * step;
          slot.root.rotation.y = lerpAngle(
            slot.root.rotation.y,
            Math.atan2(hx, hz),
            Math.min(1, clampedDt * 7)
          );
          continue;
        } else {
          slot.returningHome = false;
          switchNpcClip(slot, 'idle', 0.9);
        }
      }

      // Real-life pedestrian awareness: strangers only turn to face you when spoken to, bumped, warned,
      // or if Pak Satpam is glancing at an approaching visitor — never freezing/staring awkwardly at passersby!
      const engagingPlayer =
        playerPos !== undefined &&
        (slot.mood === 'TALKING' ||
          slot.mood === 'HOSTILE_WARNING' ||
          slot.mood === 'STARTLED' ||
          (slot.persona.role === 'SATPAM' && playerDistSq < 3.4 * 3.4));

      if (engagingPlayer && slot.behavior !== 'SEATED_BENCH') {
        const faceYaw = Math.atan2(dxToPlayer, dzToPlayer);
        slot.root.rotation.y = lerpAngle(
          slot.root.rotation.y,
          faceYaw,
          Math.min(1, clampedDt * 6.5)
        );
        // Pause patrol cleanly while directly interacting or startled
        if (slot.behavior === 'PATROL_WALK' && slot.mood !== 'CALM') {
          switchNpcClip(slot, 'idle', 0.9);
        }
      } else if (slot.behavior === 'STANDING_IDLE' && slot.mood === 'CALM') {
        slot.root.rotation.y = lerpAngle(
          slot.root.rotation.y,
          slot.homeYaw,
          Math.min(1, clampedDt * 2.5)
        );
      }

      // Subtle additive nod / wave gesture ONLY when directly talking or reacting to an emote
      if (slot.gestureTimerSec > 0) {
        const wave = Math.sin(timeSec * 9.5 + slot.timeOffset);
        if (slot.headBone) {
          slot.headBone.rotation.x += wave * 0.08;
        }
        if (slot.rightArmBone && slot.behavior !== 'SEATED_BENCH') {
          slot.rightArmBone.rotation.z -= 0.45 + Math.abs(wave) * 0.25;
        }
      }

      // Realistic real-life ambient pedestrian voices: mostly overheard phone calls / everyday thoughts
      // (strangers minding their own business) with occasional brief polite "Permisi/Punten" when passing closely
      if (
        playerPos &&
        slot.mood === 'CALM' &&
        playerDistSq < 5.6 * 5.6 &&
        nowMs >= slot.proximityGreetCooldownUntilMs &&
        nowMs - lastAmbientGreetGlobalMs >= 6800
      ) {
        slot.proximityGreetCooldownUntilMs = nowMs + 26000;
        lastAmbientGreetGlobalMs = nowMs;
        const closePassBy =
          playerDistSq < 2.5 * 2.5 &&
          (slot.persona.role === 'SATPAM' ||
            slot.persona.role === 'WARUNG_CASHIER' ||
            (slot.talkCount + i) % 4 === 0);
        const ambientTrigger: NpcTrigger = closePassBy ? 'GREET_PROXIMITY' : 'AMBIENT_CHATTER';
        const greet = pickNpcDialogueLine(
          slot.persona,
          ambientTrigger,
          {
            playerHealth: 100,
            playerRidingBike: false,
            playerDrivingCar: false,
            holdingFood: false,
            holdingUsb: false,
            nowMs,
          },
          slot.talkCount,
          false
        );
        slot.talkCount += 1;
        showBubbleOnHuman(slot, greet.text, greet.tone, 2.8);
        onNpcSpeak?.({
          npcId: slot.name,
          displayName: slot.persona.displayName,
          roleLabel: slot.persona.roleLabel,
          voicePitch: slot.persona.voicePitch,
          voiceClipId: greet.voiceClipId,
          text: greet.text,
          tone: greet.tone,
          healHp: 0,
          x: slot.root.position.x,
          y: slot.root.position.y,
          z: slot.root.position.z,
        });
      }

      // Active traffic-aware zebra / street crossing AI
      if (slot.crossing?.sidewalkZ !== undefined && slot.mood === 'CALM') {
        if (slot.pauseTimerSec > 0 || playerDistSq < 1.2) {
          slot.pauseTimerSec = Math.max(0, slot.pauseTimerSec - clampedDt);
          switchNpcClip(slot, 'idle', .9);
        } else {
          walkSidewalk(slot, slot.crossing, clampedDt);
          switchNpcClip(slot, 'walk', slot.crossing.speed / 1.32);
        }
      } else if (slot.crossing && slot.mood === 'CALM') {
        const c = slot.crossing;
        const curX = slot.root.position.x;
        const onAsphalt = curX > c.roadMinX + 0.15 && curX < c.roadMaxX - 0.15;

        // Smooth curb <-> asphalt elevation step
        const targetCrossY = onAsphalt ? c.roadY : c.curbY;
        slot.homeY = targetCrossY;
        slot.root.position.y = THREE.MathUtils.lerp(
          slot.root.position.y,
          targetCrossY,
          Math.min(1, clampedDt * 12)
        );

        const crossYaw = c.dir === 1 ? Math.PI / 2 : -Math.PI / 2;

        if (!onAsphalt && !slot.crossingCommitted && slot.pauseTimerSec > 0) {
          slot.pauseTimerSec = Math.max(0, slot.pauseTimerSec - clampedDt);
          switchNpcClip(slot, 'idle', 0.9);
          slot.root.rotation.y = lerpAngle(slot.root.rotation.y, crossYaw, Math.min(1, clampedDt * 6));
          if (slot.headBone) {
            slot.headBone.rotation.y += Math.sin(timeSec * 2.2 + slot.timeOffset) * 0.42;
          }
        } else {
          // Before stepping off curb, check for fast oncoming vehicles in near lane
          let fastVehicleThreat = false;
          let nearbyApproachingCar = false;
          for (let t = 0; t < activeTraffic.length; t += 1) {
            const v = activeTraffic[t];
            if (isTrafficAgentInactive(v)) continue;
            const vx = v.root.position.x;
            const vz = v.root.position.z;
            const fwdToCross = (c.z - vz) * v.dirZ;
            if (fwdToCross > -2.0 && fwdToCross < 15.5) {
              const lateralClear = Math.abs(vx - curX);
              if (lateralClear < 5.6 && v.currentSpeed > 2.4) {
                fastVehicleThreat = true;
              }
              if (lateralClear < 4.5 && fwdToCross < 11.5) {
                nearbyApproachingCar = true;
              }
            }
          }

          if (!onAsphalt && !slot.crossingCommitted && fastVehicleThreat) {
            // Wait patiently at curb looking at oncoming traffic until gap opens or car slows to yield
            switchNpcClip(slot, 'idle', 0.9);
            slot.root.rotation.y = lerpAngle(slot.root.rotation.y, crossYaw, Math.min(1, clampedDt * 6));
            if (slot.headBone) {
              slot.headBone.rotation.y += Math.sin(timeSec * 3.1 + slot.timeOffset) * 0.5;
            }
          } else {
            slot.crossingCommitted = true;
            const crossSpeed = onAsphalt ? c.speed * 1.12 : c.speed;
            let nx = curX + c.dir * crossSpeed * clampedDt;
            const curZ = slot.root.position.z;

            // Mid-crossing traffic awareness: pause for fast oncoming lane threats & detour around stopped cars
            let fastLaneThreat = false;
            let stoppedBlocker: TrafficAgent | null = null;
            for (let t = 0; t < activeTraffic.length; t += 1) {
              const v = activeTraffic[t];
              if (isTrafficAgentInactive(v)) continue;
              const vx = v.root.position.x;
              const vz = v.root.position.z;
              const stepAheadOfNpc = (vx - curX) * c.dir;
              const latBlock = Math.abs(vx - nx) < v.halfWidth + NPC_HUMAN_RADIUS + 0.34;
              const zBlock = Math.abs(vz - curZ) < v.halfLength + NPC_HUMAN_RADIUS + 0.32;

              if (latBlock && zBlock) {
                if (v.currentSpeed <= 1.2) {
                  stoppedBlocker = v;
                } else {
                  fastLaneThreat = true;
                }
                break;
              }
              if (
                onAsphalt &&
                stepAheadOfNpc > 0.25 &&
                stepAheadOfNpc < 3.6 &&
                v.currentSpeed > 6.0
              ) {
                const fwdToNpc = (curZ - vz) * v.dirZ;
                const ttc = fwdToNpc / Math.max(1, v.currentSpeed);
                if (fwdToNpc > -1.0 && ttc < 1.8) {
                  fastLaneThreat = true;
                  break;
                }
              }
            }

            if (fastLaneThreat) {
              // Wait short of the moving vehicle's lane with raised crossing hand instead of walking into its side
              switchNpcClip(slot, 'idle', 0.9);
              slot.root.rotation.y = lerpAngle(slot.root.rotation.y, crossYaw, Math.min(1, clampedDt * 8));
              if (slot.rightArmBone) {
                slot.rightArmBone.rotation.z -= 0.62;
              }
            } else if (stoppedBlocker) {
              // Smoothly sidestep around the unblocked front or rear bumper of a stopped car so pedestrians never freeze on the asphalt
              const frontZ = stoppedBlocker.root.position.z + stoppedBlocker.dirZ * (stoppedBlocker.halfLength + 0.78);
              const rearZ = stoppedBlocker.root.position.z - stoppedBlocker.dirZ * (stoppedBlocker.halfLength + 0.78);
              let frontBlocked = false;
              let rearBlocked = false;
              for (let t = 0; t < activeTraffic.length; t += 1) {
                const other = activeTraffic[t];
                if (other === stoppedBlocker || isTrafficAgentInactive(other) || other.currentSpeed > 1.2) continue;
                if (Math.abs(other.root.position.x - nx) >= other.halfWidth + NPC_HUMAN_RADIUS + 0.34) continue;
                const zClearance = other.halfLength + NPC_HUMAN_RADIUS + 0.32;
                if (Math.abs(other.root.position.z - frontZ) < zClearance) frontBlocked = true;
                if (Math.abs(other.root.position.z - rearZ) < zClearance) rearBlocked = true;
              }
              let detourZ: number;
              if (!frontBlocked && rearBlocked) {
                detourZ = frontZ;
              } else if (frontBlocked && !rearBlocked) {
                detourZ = rearZ;
              } else {
                detourZ = Math.abs(frontZ - curZ) <= Math.abs(rearZ - curZ) ? frontZ : rearZ;
              }
              const clampedDetourZ = THREE.MathUtils.clamp(detourZ, c.z - 4.8, c.z + 4.8);
              const dzDetour = clampedDetourZ - curZ;
              if (Math.abs(dzDetour) > 0.08) {
                switchNpcClip(slot, 'walk', 0.92);
                const stepZ = Math.sign(dzDetour) * Math.min(Math.abs(dzDetour), crossSpeed * clampedDt);
                slot.root.position.z = curZ + stepZ;
                slot.root.rotation.y = lerpAngle(
                  slot.root.rotation.y,
                  dzDetour >= 0 ? 0 : Math.PI,
                  Math.min(1, clampedDt * 8)
                );
              } else {
                // Still inside blocker's Z span at the clamp edge — nudge out toward the nearer bumper instead of idling on the asphalt
                const nudgeDir = curZ >= stoppedBlocker.root.position.z ? 1 : -1;
                switchNpcClip(slot, 'walk', 0.92);
                slot.root.position.z = curZ + nudgeDir * crossSpeed * clampedDt;
                slot.root.rotation.y = lerpAngle(
                  slot.root.rotation.y,
                  nudgeDir >= 0 ? 0 : Math.PI,
                  Math.min(1, clampedDt * 8)
                );
              }
            } else {
              switchNpcClip(slot, 'walk', THREE.MathUtils.clamp(crossSpeed / 1.32, 0.85, 1.35));
              // Gently drift Z back to crosswalk center once past any stopped-car detour
              if (Math.abs(curZ - c.z) > 0.04) {
                slot.root.position.z = THREE.MathUtils.lerp(curZ, c.z, Math.min(1, clampedDt * 2.4));
              }
              if (c.dir === 1 ? nx >= c.maxX : nx <= c.minX) {
                nx = c.dir === 1 ? c.maxX : c.minX;
                c.dir = c.dir === 1 ? -1 : 1;
                slot.crossingCommitted = false;
                planSidewalkTrip(c, slot.root.position.z);
                slot.pauseTimerSec = Math.random() * .6;
              }
              slot.root.position.x = nx;
              slot.root.rotation.y = lerpAngle(slot.root.rotation.y, crossYaw, Math.min(1, clampedDt * 9));
              // Classic Bandung "tangan nyebrang" gesture when a vehicle approaches while crossing
              if (onAsphalt && nearbyApproachingCar && slot.rightArmBone) {
                slot.rightArmBone.rotation.z -= 0.58;
              }
            }
          }
        }
      } else if (slot.patrol && slot.mood === 'CALM' && !(playerPos && playerDistSq < 3.1 * 3.1)) {
        if (slot.pauseTimerSec > 0) {
          slot.pauseTimerSec = Math.max(0, slot.pauseTimerSec - clampedDt);
          switchNpcClip(slot, 'idle', 0.9);
          if (slot.headBone) {
            slot.headBone.rotation.y += Math.sin(timeSec * 1.5 + slot.timeOffset) * 0.25;
          }
        } else {
          const syncedWalkScale = THREE.MathUtils.clamp(slot.patrol.speed / 1.32, 0.72, 1.25);
          switchNpcClip(slot, 'walk', syncedWalkScale);
          const p = slot.patrol;
          if (p.axis === 'z') {
            let nz = slot.root.position.z + p.dir * p.speed * clampedDt;
            const target = p.destinationZ ?? (p.dir > 0 ? p.max : p.min);
            if ((nz - target) * p.dir >= 0) {
              nz = target;
              const margin = (p.max - p.min) * .2;
              p.dir = nz <= p.min + margin ? 1 : nz >= p.max - margin ? -1 : Math.random() < .5 ? 1 : -1;
              const end = p.dir > 0 ? p.max : p.min;
              p.destinationZ = THREE.MathUtils.lerp(nz, end, .4 + .6 * Math.random());
              slot.pauseTimerSec = .45 + Math.random() * 3;
            }
            slot.root.position.z = nz;
            // Subtle polite pedestrian sidestep when player stands right in their sidewalk path
            let targetSideX = slot.homeX;
            if (playerPos) {
              const fwdP = (playerPos.z - nz) * p.dir;
              const latP = playerPos.x - slot.root.position.x;
              if (fwdP > -0.25 && fwdP < 2.15 && Math.abs(latP) < 0.85) {
                const dodgeDir = latP >= 0 ? -1 : 1;
                targetSideX = THREE.MathUtils.clamp(
                  slot.homeX + dodgeDir * 0.46,
                  slot.homeX - 0.52,
                  slot.homeX + 0.52
                );
              }
            }
            slot.root.position.x = THREE.MathUtils.lerp(
              slot.root.position.x,
              targetSideX,
              Math.min(1, clampedDt * 3.6)
            );
            slot.root.rotation.y = lerpAngle(
              slot.root.rotation.y,
              p.dir === 1 ? 0 : Math.PI,
              Math.min(1, clampedDt * 8)
            );
          } else {
            let nx = slot.root.position.x + p.dir * p.speed * clampedDt;
            if (nx >= p.max) {
              nx = p.max;
              p.dir = -1;
              slot.pauseTimerSec = 1.6 + (slot.timeOffset % 1.8);
            } else if (nx <= p.min) {
              nx = p.min;
              p.dir = 1;
              slot.pauseTimerSec = 1.6 + (slot.timeOffset % 1.8);
            }
            slot.root.position.x = nx;
            slot.root.rotation.y = lerpAngle(
              slot.root.rotation.y,
              p.dir === 1 ? Math.PI / 2 : -Math.PI / 2,
              Math.min(1, clampedDt * 8)
            );
          }
        }
      }

      // Keep moving/shoved NPCs solidly outside the player's personal cylinder so they never walk through the player
      if (playerPos && slot.behavior !== 'SEATED_BENCH') {
        const minSep = 0.35 + NPC_HUMAN_RADIUS;
        const rx = slot.root.position.x - playerPos.x;
        const rz = slot.root.position.z - playerPos.z;
        const rDistSq = rx * rx + rz * rz;
        if (rDistSq < minSep * minSep && rDistSq > 1e-6) {
          const rDist = Math.sqrt(rDistSq);
          const pushedX = playerPos.x + (rx / rDist) * minSep;
          const pushedZ = playerPos.z + (rz / rDist) * minSep;
          if (!isMotorcyclePositionIndoors(pushedX, pushedZ)) {
            slot.root.position.x = pushedX;
            slot.root.position.z = pushedZ;
          }
        }
      }
    }

    // Hard zero-clipping OBB resolution between all visible NPCs and active street traffic vehicles
    resolveNpcsAgainstTraffic(activeTraffic, nowMs);

    // 3) Kucing Kampus rhythmic sleeping breath, happy petting tail wag & speech bubble
    for (let i = 0; i < catAnims.length; i += 1) {
      const c = catAnims[i];
      if (c.happyTimerSec > 0) {
        c.happyTimerSec = Math.max(0, c.happyTimerSec - clampedDt);
      }
      if (c.startleTimerSec > 0) {
        c.startleTimerSec = Math.max(0, c.startleTimerSec - clampedDt);
      }
      if (c.bubble && c.bubble.timerSec > 0) {
        c.bubble.timerSec = Math.max(0, c.bubble.timerSec - clampedDt);
        if (c.bubble.timerSec <= 0) {
          c.bubble.sprite.visible = false;
        } else {
          drawVoiceWave(c.bubble, timeSec + c.phase);
          c.bubble.mat.opacity = c.bubble.timerSec < 0.45 ? c.bubble.timerSec / 0.45 : 1;
        }
      }
      const isHappy = c.happyTimerSec > 0;
      const isStartled = c.startleTimerSec > 0;
      const breathRate = isHappy ? 5.2 : 2.1;
      const breath = 1 + Math.sin(timeSec * breathRate + c.phase) * (isHappy ? 0.08 : 0.045);
      c.torso.scale.y = 0.72 * breath;
      c.tailPivot.rotation.y =
        Math.sin(timeSec * (isHappy ? 9.5 : 1.4) + c.phase) * (isHappy ? 0.55 : 0.22);
      c.head.rotation.z = isStartled
        ? Math.sin(timeSec * 18 + c.phase) * 0.24
        : Math.sin(timeSec * (isHappy ? 4.5 : 0.6) + c.phase) * (isHappy ? 0.16 : 0.04);
      c.head.rotation.y = isHappy ? Math.sin(timeSec * 3.8) * 0.25 : 0;
    }
  };

  const dispose = () => {
    disposed = true;
    trafficCarManager.dispose();
    trafficBikeManager.dispose();
    for (const slot of npcSlots) {
      slot.mixer?.stopAllAction();
      if (slot.riggedModel) {
        disposeClonedScene(slot.riggedModel);
      }
      if (slot.bubble) {
        slot.bubble.sprite.parent?.remove(slot.bubble.sprite);
        slot.bubble.tex.dispose();
        slot.bubble.mat.dispose();
        slot.bubble = null;
      }
    }
    for (const cat of catAnims) {
      if (cat.bubble) {
        cat.bubble.sprite.parent?.remove(cat.bubble.sprite);
        cat.bubble.tex.dispose();
        cat.bubble.mat.dispose();
        cat.bubble = null;
      }
    }
    for (const tpl of loadedTemplates) {
      disposeTemplateScene(tpl);
    }
    for (const batch of propBatches) batch.dispose();
    riderModels.clear();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group,
    trafficAgents,
    assetsReady,
    getInteractiveNpcs,
    interactWithNpc,
    punchNpc,
    notifyNpcEmote,
    notifyNpcHorn,
    checkMotorcycleNpcHit,
    resolveNpcCollision,
    getRoadCrossingPedestrians,
    resolveNpcsAgainstTraffic,
    applyQuality,
    update,
    dispose,
  };
}
