import { fitFuelUniform } from './FuelAttendantUniform';
import { PoolPlayerRig } from './PoolPlayerRig';
import type { PoolStance } from '../components/lab/pool/playerStance';
import { PERTAMINA_PUMPS, type FuelPump } from './fuelStations';
import { liveDriver, pillion, vehicleId } from './peerRides';
import type { RemoteBikeRideState } from '../multiplayer/types';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getWorkstationSlot, LAB_FLOOR_Y, PLAYER_EYE_HEIGHT } from './labLayout';
import { shareClonedSkeletons } from './skinnedCloneUtils';
import type { WorkstationId } from '../store/workstationRegistry';
import {
  createDrivableMotorcycleVisual,
  type DrivableMotorcycleVisualHandle,
} from './OpenSourceMotorcycleLoader';
import {
  createDrivableCarVisual,
  type DrivableCarVisualHandle,
} from './OpenSourceCarLoader';
import {
  computeStandingFootPlant,
  computeTwoBoneIkElbow,
  getMotorcycleWheelRadius,
  getRiderSeatOffsets,
  type BikeRideAnimPhase,
} from './DrivableMotorcycleController';
import {
  getPlayerEmoteSpec,
  isValidPlayerEmote,
  type AnimationState,
  type BikeVariantId,
  type GlobalPlayerRecord,
  type PlayerEmoteId,
  type PlayerStateBroadcastPayload,
  type PunchComboStep,
  type RemoteCarRideState,
} from '../multiplayer/types';
import type { MeleeTargetCandidate } from './MeleeCombatSystem';

export type AvatarVariant = 'male' | 'female';

export const BETUAH_SEATED_EYE_HEIGHT = 1.18;

/**
 * Converts a player's broadcasted camera/eye Y coordinate back into exact floor/ground Y.
 * Seated players on Betuah stools (L1/L2) or Lecturer chair sit lower than standing eye height
 * (1.18m vs 1.66m), so subtracting PLAYER_EYE_HEIGHT would otherwise sink Betuah L2 avatars 48cm
 * through the second-floor slab.
 */
export function computeAvatarFloorY(
  posY: number,
  anim: AnimationState,
  seatedPcId: WorkstationId | null
): number {
  if (anim === 'sleeping') return posY;
  const eyeOffset = anim === 'seated' && !seatedPcId ? BETUAH_SEATED_EYE_HEIGHT : PLAYER_EYE_HEIGHT;
  const raw = posY - eyeOffset;
  if (raw >= LAB_FLOOR_Y - 0.08 && raw <= LAB_FLOOR_Y + 0.14) return LAB_FLOOR_Y; // Sunken Lab / Lecturer chair (-0.50m)
  if (raw < -0.05) return raw; // Jl. Dipati Ukur asphalt street (-0.14)
  if (raw < 0.25) return 0; // Lower courtyard / L1 floor
  return raw;
}

export interface RemoteAvatarManagerOptions {
  autoLoadAssets?: boolean;
}

const _ragdollJointPos = new THREE.Vector3();
const _ragdollClampBox = new THREE.Box3();

export interface RagdollStateParams {
  active: boolean;
  progress: number;
  airborne: boolean;
  spinAngle: number;
  tumblePitch: number;
  tumbleRoll?: number;
  standUpBlend: number;
  velX?: number;
  velY?: number;
  velZ?: number;
  impactJolt?: number;
  faceDown?: boolean;
  seed?: number;
  groundY?: number;
}

interface SpringChannel {
  p: number;
  v: number;
}

interface RagdollSpringState {
  spinePitch: SpringChannel;
  spineTwist: SpringChannel;
  headPitch: SpringChannel;
  headRoll: SpringChannel;
  leftArmFlail: SpringChannel;
  rightArmFlail: SpringChannel;
  leftLegFlail: SpringChannel;
  rightLegFlail: SpringChannel;
  lastJolt: number;
  activeTime: number;
}

function createRagdollSpringState(): RagdollSpringState {
  return {
    spinePitch: { p: 0, v: 0 },
    spineTwist: { p: 0, v: 0 },
    headPitch: { p: 0, v: 0 },
    headRoll: { p: 0, v: 0 },
    leftArmFlail: { p: 0, v: 0 },
    rightArmFlail: { p: 0, v: 0 },
    leftLegFlail: { p: 0, v: 0 },
    rightLegFlail: { p: 0, v: 0 },
    lastJolt: 0,
    activeTime: 0,
  };
}

function resetRagdollSpringState(s: RagdollSpringState): void {
  s.spinePitch.p = 0;
  s.spinePitch.v = 0;
  s.spineTwist.p = 0;
  s.spineTwist.v = 0;
  s.headPitch.p = 0;
  s.headPitch.v = 0;
  s.headRoll.p = 0;
  s.headRoll.v = 0;
  s.leftArmFlail.p = 0;
  s.leftArmFlail.v = 0;
  s.rightArmFlail.p = 0;
  s.rightArmFlail.v = 0;
  s.leftLegFlail.p = 0;
  s.leftLegFlail.v = 0;
  s.rightLegFlail.p = 0;
  s.rightLegFlail.v = 0;
  s.lastJolt = 0;
  s.activeTime = 0;
}

function stepSpring(
  ch: SpringChannel,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): number {
  const h = Math.min(0.05, Math.max(0.001, dt));
  const accel = (target - ch.p) * stiffness - ch.v * damping;
  ch.v = THREE.MathUtils.clamp(ch.v + accel * h, -18, 18);
  ch.p = THREE.MathUtils.clamp(ch.p + ch.v * h, -2.5, 2.5);
  return ch.p;
}

export interface AvatarBikeRideParams {
  variant: BikeVariantId;
  bodyHex: number;
  leanZ: number;
  steer: number;
  speed: number;
  pitchX?: number;
  braking?: boolean;
  boosting?: boolean;
  attachVisual?: boolean;
  mountPhase?: BikeRideAnimPhase;
  mountProgress?: number;
  mountSide?: 1 | -1;
  legSwingArc?: number;
  torsoBend?: number;
  gripReach?: number;
  riderSideOffset?: number;
  riderBackOffset?: number;
  riderYawOffset?: number;
  riderLiftY?: number;
}

export type LocalAvatarArmMask = 'full' | 'noRight' | 'noBoth' | 'bridgeOnly';

const LOCAL_FPP_HEAD_MESH_PATTERN =
  /^(EyeLeft|EyeRight|Wolf3D_Head|Wolf3D_Teeth|Wolf3D_Beard|Wolf3D_Hair|Wolf3D_Glasses|Wolf3D_Headwear|Mesh)$/i;

/**
 * Precomputes zero-allocation index buffers for the local player's skinned body/outfit meshes
 * so True-FPP mode can hide the right arm (when holding an item or waving) or both arms
 * (when boxing/dancing) while keeping the full realistic TPP torso and legs visible below.
 */
export function buildAvatarArmMaskIndices(
  mesh: THREE.SkinnedMesh,
  weightThreshold = 0.35
): {
  fullIndex: THREE.BufferAttribute;
  noRightIndex: THREE.BufferAttribute;
  noBothIndex: THREE.BufferAttribute;
  bridgeOnlyIndex: THREE.BufferAttribute;
} | null {
  const skeleton = mesh.skeleton;
  const geo = mesh.geometry;
  if (!skeleton || !geo) return null;
  const fullIndex = geo.getIndex();
  const skinIndex = geo.getAttribute('skinIndex') as
    | THREE.BufferAttribute
    | THREE.InterleavedBufferAttribute
    | undefined;
  const skinWeight = geo.getAttribute('skinWeight') as
    | THREE.BufferAttribute
    | THREE.InterleavedBufferAttribute
    | undefined;
  if (!fullIndex || !skinIndex || !skinWeight) return null;

  const rightJoints = new Set<number>();
  const leftJoints = new Set<number>();
  for (let i = 0; i < skeleton.bones.length; i += 1) {
    const name = skeleton.bones[i].name;
    if (/^Right(Arm|ForeArm|Hand)/.test(name)) rightJoints.add(i);
    else if (/^Left(Arm|ForeArm|Hand)/.test(name)) leftJoints.add(i);
  }
  if (rightJoints.size === 0 && leftJoints.size === 0) return null;

  const hasJointWeight = (v: number, set: Set<number>): boolean => {
    let sum = 0;
    if (set.has(skinIndex.getX(v))) sum += skinWeight.getX(v);
    if (set.has(skinIndex.getY(v))) sum += skinWeight.getY(v);
    if (set.has(skinIndex.getZ(v))) sum += skinWeight.getZ(v);
    if (set.has(skinIndex.getW(v))) sum += skinWeight.getW(v);
    return sum >= weightThreshold;
  };

  const noRightArr: number[] = [];
  const noBothArr: number[] = [];
  const bridgeOnlyArr: number[] = [];
  for (let i = 0; i < fullIndex.count; i += 3) {
    const a = fullIndex.getX(i);
    const b = fullIndex.getX(i + 1);
    const c = fullIndex.getX(i + 2);
    const isRight =
      hasJointWeight(a, rightJoints) ||
      hasJointWeight(b, rightJoints) ||
      hasJointWeight(c, rightJoints);
    if (!isRight) {
      noRightArr.push(a, b, c);
      const isLeft =
        hasJointWeight(a, leftJoints) ||
        hasJointWeight(b, leftJoints) ||
        hasJointWeight(c, leftJoints);
      if (isLeft) bridgeOnlyArr.push(a, b, c);
      else noBothArr.push(a, b, c);
    }
  }

  const maxVert = geo.getAttribute('position')?.count ?? 0;
  const makeIdx = (arr: number[]): THREE.BufferAttribute =>
    maxVert > 65535
      ? new THREE.Uint32BufferAttribute(arr, 1)
      : new THREE.Uint16BufferAttribute(arr, 1);

  return {
    fullIndex,
    noRightIndex: makeIdx(noRightArr),
    noBothIndex: makeIdx(noBothArr),
    bridgeOnlyIndex: makeIdx(bridgeOnlyArr),
  };
}

interface LocalFppMaskState {
  headMeshes: THREE.Object3D[];
  lowerMeshes: THREE.Object3D[];
  armMeshes: Array<{
    mesh: THREE.SkinnedMesh;
    clonedGeo: THREE.BufferGeometry;
    fullIndex: THREE.BufferAttribute;
    noRightIndex: THREE.BufferAttribute;
    noBothIndex: THREE.BufferAttribute;
    bridgeOnlyIndex: THREE.BufferAttribute;
  }>;
  appliedHideHead: boolean;
  appliedArmMask: LocalAvatarArmMask;
}

export interface LocalAvatarUpdateParams {
  playerId: string;
  avatarColor: string;
  visible: boolean;
  /** True in First-Person mode to hide head/hair/glasses while keeping full TPP torso/arms/legs visible */
  hideHead?: boolean;
  /** Masks right or both arms on the local headless FPP body when camera-space FPP hands are active */
  armMask?: LocalAvatarArmMask;
  poolPose?: PoolStance;
  position: { x: number; y: number; z: number };
  yaw: number;
  animationState: AnimationState;
  isAirborne: boolean;
  verticalVelocity: number;
  jumpPrep?: number;
  jumpLanding?: number;
  airSpeed?: number;
  ragdoll?: RagdollStateParams | null;
  bikeRide?: AvatarBikeRideParams | null;
  emote: PlayerEmoteId | null;
  punch?: { active: boolean; progress: number; combo: PunchComboStep } | null;
  hitRecoil?: number;
  dtSec: number;
}

interface VariantAssetUrls {
  modelUrl: string;
  targetHeight: number;
  clips: Record<Exclude<AnimationState, 'seated' | 'sleeping'>, string>;
}

interface PreparedAvatarTemplate {
  variant: AvatarVariant;
  scene: THREE.Group;
  scale: number;
  groundOffsetY: number;
  restHipsY: number;
  clips: Record<AnimationState, THREE.AnimationClip>;
}

interface FallbackRig {
  group: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  torsoMat: THREE.MeshStandardMaterial;
}

interface RiggedEmoteBones {
  hips: THREE.Object3D | null;
  spine: THREE.Object3D | null;
  spine1: THREE.Object3D | null;
  spine2: THREE.Object3D | null;
  neck: THREE.Object3D | null;
  head: THREE.Object3D | null;
  leftShoulder: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
  leftForeArm: THREE.Object3D | null;
  leftHand: THREE.Object3D | null;
  rightShoulder: THREE.Object3D | null;
  rightArm: THREE.Object3D | null;
  rightForeArm: THREE.Object3D | null;
  rightHand: THREE.Object3D | null;
  leftUpLeg: THREE.Object3D | null;
  leftLeg: THREE.Object3D | null;
  leftFoot: THREE.Object3D | null;
  rightUpLeg: THREE.Object3D | null;
  rightLeg: THREE.Object3D | null;
  rightFoot: THREE.Object3D | null;
  leftPalm: THREE.Object3D | null;
  rightPalm: THREE.Object3D | null;
  leftFingers: THREE.Object3D[];
  rightFingers: THREE.Object3D[];
}

interface RiggedAvatarInstance {
  holder: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Record<AnimationState, THREE.AnimationAction>;
  activeState: AnimationState;
  restHipsY: number;
  bones: RiggedEmoteBones;
}

interface AvatarEntry {
  playerId: string;
  variant: AvatarVariant;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  floorRingMat: THREE.MeshBasicMaterial;
  contactShadowMesh: THREE.Mesh;
  fallback: FallbackRig | null;
  rigged: RiggedAvatarInstance | null;
  localFppMask?: LocalFppMaskState | null;
  poolPose?: PoolStance;
  stanceTable?: number;
  poolRig?: PoolPlayerRig;
  bikeRide: AvatarBikeRideParams | null;
  bikeVisual: DrivableMotorcycleVisualHandle | null;
  bikeVisualSig: string;
  carRide: RemoteCarRideState | null;
  carVisual: DrivableCarVisualHandle | null;
  carVisualSig: string;
  carAppliedImpactCount: number;
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  labelTexture: THREE.CanvasTexture;
  lastLabelKey: string;
  chatSprite: THREE.Sprite | null;
  chatCanvas: HTMLCanvasElement | null;
  chatTexture: THREE.CanvasTexture | null;
  chatExpiresAt: number;
  targetPos: THREE.Vector3;
  targetYaw: number;
  currentYaw: number;
  animationState: AnimationState;
  seatedPcId: WorkstationId | null;
  emote: PlayerEmoteId | null;
  renderedEmote: PlayerEmoteId | null;
  emoteBlend: number;
  emotePhase: number;
  animPhase: number;
  isSpeaking: boolean;
  baseColor: string;
  speakingPulsePhase: number;
  ragdollSpring: RagdollSpringState;
  username: string;
  health: number;
  wasted: boolean;
  ragdoll: boolean;
  ragdollAgeSec: number;
  punchTimerSec: number;
  punchDurationSec: number;
  punchCombo: PunchComboStep;
  hitRecoilTimerSec: number;
  hitRecoilDurationSec: number;
  hitRecoilHeavy: boolean;
}

const VARIANT_ASSETS: Record<AvatarVariant, VariantAssetUrls> = {
  male: {
    modelUrl: '/models/avatars/technician-male.glb',
    targetHeight: 1.7,
    clips: {
      idle: '/models/animations/M_Standing_Idle_001.glb',
      walk: '/models/animations/M_Walk_001.glb',
      sprint: '/models/animations/M_Run_001.glb',
      whiteboard: '/models/animations/M_Standing_Expressions_001.glb',
    },
  },
  female: {
    modelUrl: '/models/avatars/technician-female.glb',
    targetHeight: 1.6,
    clips: {
      idle: '/models/animations/F_Standing_Idle_Variations_001.glb',
      walk: '/models/animations/F_Walk_002.glb',
      sprint: '/models/animations/F_Run_001.glb',
      whiteboard: '/models/animations/M_Standing_Expressions_001.glb',
    },
  },
};

function normalizeAngleDelta(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function parseTrackTarget(trackName: string): { boneName: string; property: string } | null {
  const lastDot = trackName.lastIndexOf('.');
  if (lastDot <= 0) return null;
  const property = trackName.slice(lastDot + 1);
  const rawNodePath = trackName.slice(0, lastDot);
  const segments = rawNodePath.split(/[/.]/).filter(Boolean);
  const boneName = segments[segments.length - 1];
  if (!boneName) return null;
  return { boneName, property };
}

/**
 * Deterministically assigns a realistic human avatar variant from a player's UUID/ID
 * so every connected client renders the same avatar model for a given user.
 */
export function pickAvatarVariant(playerId: string): AvatarVariant {
  let hash = 2166136261;
  for (let i = 0; i < playerId.length; i += 1) {
    hash ^= playerId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2 === 0 ? 'male' : 'female';
}

/**
 * Strips forward root motion, drops scale and non-Hips translation tracks that can
 * distort Wolf3D/ReadyPlayerMe skeletons, and anchors Hips vertical bounce around
 * the target skeleton's rest Hips height.
 */
export function sanitizeRpmClip(
  clip: THREE.AnimationClip,
  targetHipsRestY: number
): THREE.AnimationClip {
  const sanitizedTracks: THREE.KeyframeTrack[] = [];

  for (const track of clip.tracks) {
    const parsed = parseTrackTarget(track.name);
    if (!parsed) continue;
    const { boneName, property } = parsed;

    if (property === 'scale') continue;

    if (property === 'quaternion') {
      sanitizedTracks.push(
        new THREE.QuaternionKeyframeTrack(
          `${boneName}.quaternion`,
          new Float32Array(track.times),
          new Float32Array(track.values)
        )
      );
      continue;
    }

    if (property === 'position' && boneName === 'Hips') {
      const frameCount = Math.floor(track.values.length / 3);
      const nextValues = new Float32Array(track.values.length);

      if (frameCount > 0) {
        let sumY = 0;
        for (let i = 0; i < frameCount; i += 1) {
          sumY += track.values[i * 3 + 1];
        }
        const meanY = sumY / frameCount;

        for (let i = 0; i < frameCount; i += 1) {
          const offset = i * 3;
          const origX = track.values[offset];
          const origY = track.values[offset + 1];
          nextValues[offset] = origX * 0.25;
          nextValues[offset + 1] = targetHipsRestY + (origY - meanY);
          nextValues[offset + 2] = 0;
        }
      }

      sanitizedTracks.push(
        new THREE.VectorKeyframeTrack('Hips.position', new Float32Array(track.times), nextValues)
      );
    }
  }

  const clean = new THREE.AnimationClip(clip.name || 'rpm-sanitized', clip.duration, sanitizedTracks);
  clean.optimize();
  return clean;
}

function makeEulerTrack(
  boneName: string,
  times: number[],
  poses: Array<[number, number, number]>
): THREE.QuaternionKeyframeTrack {
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'XYZ');
  const values = new Float32Array(times.length * 4);
  for (let i = 0; i < times.length; i += 1) {
    const [rx, ry, rz] = poses[i] ?? poses[poses.length - 1];
    euler.set(rx, ry, rz, 'XYZ');
    quat.setFromEuler(euler);
    const offset = i * 4;
    values[offset] = quat.x;
    values[offset + 1] = quat.y;
    values[offset + 2] = quat.z;
    values[offset + 3] = quat.w;
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

type EulerTriple = [number, number, number];

interface SeatedArmVariantSpec {
  baseHipsY: number;
  hipsZ: number;
  upLegX: number;
  legX: number;
  fingerCurl: EulerTriple;
  leftArm: EulerTriple[];
  rightArm: EulerTriple[];
  leftForeArm: EulerTriple[];
  rightForeArm: EulerTriple[];
  leftHand: EulerTriple[];
  rightHand: EulerTriple[];
}

const SEATED_FINGER_TAP_DELTAS: Record<'Left' | 'Right', number[][]> = {
  Left: [
    [0, 0.08, 0.02, 0.0, 0.06, 0.02, 0],
    [0, 0.02, 0.09, 0.03, 0.0, 0.07, 0],
    [0, 0.0, 0.03, 0.08, 0.02, 0.05, 0],
    [0, 0.04, 0.0, 0.03, 0.07, 0.01, 0],
  ],
  Right: [
    [0, 0.02, 0.07, 0.01, 0.08, 0.03, 0],
    [0, 0.07, 0.01, 0.09, 0.02, 0.0, 0],
    [0, 0.03, 0.06, 0.02, 0.07, 0.04, 0],
    [0, 0.0, 0.04, 0.06, 0.01, 0.05, 0],
  ],
};

function getSeatedVariantSpec(targetHipsRestY: number, variant: AvatarVariant): SeatedArmVariantSpec {
  if (variant === 'female') {
    return {
      baseHipsY: THREE.MathUtils.clamp(targetHipsRestY * 0.6123, 0.6, 0.66),
      hipsZ: 0.045,
      upLegX: -1.55,
      legX: -1.36,
      fingerCurl: [0.15, 0.34, 0.24],
      leftArm: [
        [1.048, -0.388, 0.228],
        [1.049, -0.391, 0.239],
        [1.054, -0.386, 0.229],
        [1.047, -0.39, 0.234],
        [1.049, -0.386, 0.222],
        [1.045, -0.391, 0.233],
        [1.048, -0.388, 0.228],
      ],
      rightArm: [
        [1.048, 0.388, -0.228],
        [1.028, 0.388, -0.209],
        [1.074, 0.388, -0.258],
        [1.024, 0.387, -0.202],
        [1.074, 0.388, -0.256],
        [1.033, 0.388, -0.214],
        [1.048, 0.388, -0.228],
      ],
      leftForeArm: [
        [-0.651, 0.36, 2.266],
        [-0.651, 0.377, 2.231],
        [-0.651, 0.347, 2.298],
        [-0.65, 0.372, 2.24],
        [-0.651, 0.346, 2.297],
        [-0.648, 0.374, 2.231],
        [-0.651, 0.36, 2.266],
      ],
      rightForeArm: [
        [-0.651, -0.36, -2.266],
        [-0.627, -0.339, -2.272],
        [-0.677, -0.385, -2.257],
        [-0.626, -0.338, -2.271],
        [-0.679, -0.383, -2.262],
        [-0.632, -0.343, -2.271],
        [-0.651, -0.36, -2.266],
      ],
      leftHand: [
        [0.081, 0.372, -0.45],
        [0.091, 0.365, -0.431],
        [0.087, 0.374, -0.477],
        [0.085, 0.368, -0.434],
        [0.081, 0.375, -0.472],
        [0.09, 0.366, -0.429],
        [0.081, 0.372, -0.45],
      ],
      rightHand: [
        [0.081, -0.372, 0.45],
        [0.076, -0.38, 0.444],
        [0.1, -0.358, 0.463],
        [0.071, -0.381, 0.439],
        [0.1, -0.357, 0.467],
        [0.074, -0.38, 0.444],
        [0.081, -0.372, 0.45],
      ],
    };
  }

  return {
    baseHipsY: THREE.MathUtils.clamp(targetHipsRestY * 0.5887, 0.56, 0.62),
    hipsZ: 0.035,
    upLegX: -1.5,
    legX: -1.42,
    fingerCurl: [0.16, 0.36, 0.25],
    leftArm: [
      [1.134, -0.366, 0.25],
      [1.133, -0.368, 0.259],
      [1.143, -0.363, 0.251],
      [1.131, -0.368, 0.254],
      [1.138, -0.364, 0.245],
      [1.128, -0.369, 0.253],
      [1.134, -0.366, 0.25],
    ],
    rightArm: [
      [1.134, 0.366, -0.25],
      [1.114, 0.368, -0.233],
      [1.16, 0.363, -0.276],
      [1.11, 0.368, -0.227],
      [1.161, 0.362, -0.274],
      [1.119, 0.368, -0.237],
      [1.134, 0.366, -0.25],
    ],
    leftForeArm: [
      [-0.826, 0.408, 2.419],
      [-0.825, 0.428, 2.386],
      [-0.827, 0.391, 2.448],
      [-0.824, 0.422, 2.395],
      [-0.826, 0.391, 2.448],
      [-0.822, 0.426, 2.387],
      [-0.826, 0.408, 2.419],
    ],
    rightForeArm: [
      [-0.826, -0.408, -2.419],
      [-0.799, -0.39, -2.425],
      [-0.853, -0.429, -2.41],
      [-0.799, -0.389, -2.424],
      [-0.856, -0.427, -2.415],
      [-0.805, -0.394, -2.423],
      [-0.826, -0.408, -2.419],
    ],
    leftHand: [
      [0.024, 0.346, -0.57],
      [0.031, 0.338, -0.549],
      [0.033, 0.349, -0.596],
      [0.026, 0.341, -0.554],
      [0.028, 0.35, -0.592],
      [0.029, 0.338, -0.548],
      [0.024, 0.346, -0.57],
    ],
    rightHand: [
      [0.024, -0.346, 0.57],
      [0.021, -0.356, 0.567],
      [0.041, -0.331, 0.577],
      [0.015, -0.357, 0.563],
      [0.042, -0.33, 0.581],
      [0.019, -0.356, 0.566],
      [0.024, -0.346, 0.57],
    ],
  };
}

/**
 * Generates a smooth looping seated-typing AnimationClip calibrated per Wolf3D /
 * ReadyPlayerMe rig so technicians sit on the 0.488m lab stool with palms down
 * and arched fingers touching and typing directly on the 0.757m keyboard keys.
 */
export function createSeatedTypingClip(
  targetHipsRestY: number,
  variant: AvatarVariant = 'male'
): THREE.AnimationClip {
  const times = [0, 0.35, 0.7, 1.05, 1.4, 1.75, 2.0];
  const spec = getSeatedVariantSpec(targetHipsRestY, variant);
  const breathOffsets = [0, 0.0015, 0.003, 0.0015, -0.0015, -0.0005, 0];
  const repeatPose = (pose: EulerTriple): EulerTriple[] => times.map(() => pose);

  const hipsValues = new Float32Array(times.length * 3);
  for (let i = 0; i < times.length; i += 1) {
    const offset = i * 3;
    hipsValues[offset] = 0;
    hipsValues[offset + 1] = spec.baseHipsY + breathOffsets[i];
    hipsValues[offset + 2] = spec.hipsZ;
  }

  const tracks: THREE.KeyframeTrack[] = [
    new THREE.VectorKeyframeTrack('Hips.position', times, hipsValues),
    // Upright seated pelvis & spine leaning gently toward keyboard & monitor
    makeEulerTrack('Hips', times, repeatPose([-0.08, 0, 0])),
    makeEulerTrack('Spine', times, [
      [0.15, 0, 0],
      [0.152, 0.004, 0],
      [0.153, 0, 0],
      [0.152, -0.004, 0],
      [0.148, 0, 0],
      [0.15, 0.003, 0],
      [0.15, 0, 0],
    ]),
    makeEulerTrack('Spine1', times, [
      [0.08, 0, 0],
      [0.082, 0.003, 0],
      [0.083, 0, 0],
      [0.082, -0.003, 0],
      [0.078, 0, 0],
      [0.08, 0.002, 0],
      [0.08, 0, 0],
    ]),
    makeEulerTrack('Spine2', times, [
      [0.06, 0, 0],
      [0.061, 0, 0],
      [0.062, 0, 0],
      [0.061, 0, 0],
      [0.059, 0, 0],
      [0.06, 0, 0],
      [0.06, 0, 0],
    ]),
    makeEulerTrack('Neck', times, [
      [0.04, 0, 0],
      [0.04, 0.015, 0],
      [0.038, 0, 0],
      [0.04, -0.015, 0],
      [0.038, 0, 0],
      [0.04, 0.01, 0],
      [0.04, 0, 0],
    ]),
    makeEulerTrack('Head', times, [
      [-0.1, 0, 0],
      [-0.095, 0.02, 0],
      [-0.102, 0, 0],
      [-0.098, -0.02, 0],
      [-0.1, 0, 0],
      [-0.095, 0.012, 0],
      [-0.1, 0, 0],
    ]),
    // Legs seated comfortably under the 0.708m desk underside with feet resting forward
    makeEulerTrack('LeftUpLeg', times, repeatPose([spec.upLegX, 0.08, -3.08])),
    makeEulerTrack('RightUpLeg', times, repeatPose([spec.upLegX, -0.08, 3.08])),
    makeEulerTrack('LeftLeg', times, repeatPose([spec.legX, 0, 0])),
    makeEulerTrack('RightLeg', times, repeatPose([spec.legX, 0, 0])),
    makeEulerTrack('LeftFoot', times, repeatPose([1.02, 0, 0])),
    makeEulerTrack('RightFoot', times, repeatPose([1.02, 0, 0])),
    // Natural relaxed shoulders + IK-verified upper arms, forearms, and palms-down wrists
    makeEulerTrack('LeftShoulder', times, repeatPose([1.56, -0.04, -1.56])),
    makeEulerTrack('RightShoulder', times, repeatPose([1.56, 0.04, 1.56])),
    makeEulerTrack('LeftArm', times, spec.leftArm),
    makeEulerTrack('RightArm', times, spec.rightArm),
    makeEulerTrack('LeftForeArm', times, spec.leftForeArm),
    makeEulerTrack('RightForeArm', times, spec.rightForeArm),
    makeEulerTrack('LeftHand', times, spec.leftHand),
    makeEulerTrack('RightHand', times, spec.rightHand),
  ];

  // Arched fingers & thumbs tapping cleanly across the keyboard keycaps
  const fingers = ['Index', 'Middle', 'Ring', 'Pinky'] as const;
  const [c1, c2, c3] = spec.fingerCurl;
  for (const side of ['Left', 'Right'] as const) {
    const isLeft = side === 'Left';
    fingers.forEach((finger, fIdx) => {
      const spread = (fIdx - 1.2) * (isLeft ? -0.04 : 0.04);
      const taps = SEATED_FINGER_TAP_DELTAS[side][fIdx];
      tracks.push(
        makeEulerTrack(
          `${side}Hand${finger}1`,
          times,
          taps.map((tap) => [c1 + tap, 0, spread])
        ),
        makeEulerTrack(
          `${side}Hand${finger}2`,
          times,
          taps.map((tap) => [c2 + tap, 0, 0])
        ),
        makeEulerTrack(`${side}Hand${finger}3`, times, repeatPose([c3, 0, 0]))
      );
    });

    tracks.push(
      makeEulerTrack(
        `${side}HandThumb1`,
        times,
        times.map((_, frameIdx) => [
          0.24 + (frameIdx === 3 || frameIdx === 4 ? 0.04 : 0),
          isLeft ? 0.14 : -0.14,
          isLeft ? 0.58 : -0.58,
        ])
      ),
      makeEulerTrack(`${side}HandThumb2`, times, repeatPose([0.1, 0, 0])),
      makeEulerTrack(`${side}HandThumb3`, times, repeatPose([0.08, 0, 0]))
    );
  }

  return new THREE.AnimationClip('seated_typing', 2.0, tracks);
}

// Zero-allocation scratch objects for model-space bone aiming on RPM/Mixamo skeletons
const _aimRootQuatInv = new THREE.Quaternion();
const _aimParentWorldQ = new THREE.Quaternion();
const _aimParentModelQ = new THREE.Quaternion();
const _aimParentModelQInv = new THREE.Quaternion();
const _aimDesiredModelQ = new THREE.Quaternion();
const _aimBasisMat = new THREE.Matrix4();
const _aimTargetQ = new THREE.Quaternion();
const _aimY = new THREE.Vector3();
const _aimZHint = new THREE.Vector3();
const _aimX = new THREE.Vector3();
const _aimZ = new THREE.Vector3();

/**
 * Aims a ReadyPlayerMe / Mixamo limb bone so its local +Y axis (along the bone shaft)
 * aligns with (dirX, dirY, dirZ) in model space (+X = avatar left, +Y = up, +Z = forward)
 * while its local +Z axis (front of limb / palm / kneecap) faces toward (hintX, hintY, hintZ).
 * Works identically on both male and female rigs regardless of shoulder/hip rest orientation.
 */
function aimBoneInModelSpace(
  modelRoot: THREE.Object3D,
  bone: THREE.Object3D | null,
  dirX: number,
  dirY: number,
  dirZ: number,
  hintX: number,
  hintY: number,
  hintZ: number,
  blend = 1
): void {
  if (!bone || !bone.parent) return;
  modelRoot.getWorldQuaternion(_aimRootQuatInv).invert();
  bone.parent.getWorldQuaternion(_aimParentWorldQ);
  _aimParentModelQ.copy(_aimRootQuatInv).multiply(_aimParentWorldQ);

  _aimY.set(dirX, dirY, dirZ).normalize();
  _aimZHint.set(hintX, hintY, hintZ).normalize();
  _aimX.crossVectors(_aimY, _aimZHint);
  if (_aimX.lengthSq() < 1e-6) {
    _aimX.set(1, 0, 0);
  } else {
    _aimX.normalize();
  }
  _aimZ.crossVectors(_aimX, _aimY).normalize();

  _aimBasisMat.makeBasis(_aimX, _aimY, _aimZ);
  _aimDesiredModelQ.setFromRotationMatrix(_aimBasisMat);
  _aimParentModelQInv.copy(_aimParentModelQ).invert();
  _aimTargetQ.copy(_aimParentModelQInv).multiply(_aimDesiredModelQ);
  if (blend >= 0.999) {
    bone.quaternion.copy(_aimTargetQ);
  } else {
    bone.quaternion.slerp(_aimTargetQ, THREE.MathUtils.clamp(blend, 0, 1));
  }
  bone.updateMatrixWorld(true);
}

const _ikGrip = new THREE.Vector3();
const _ikRestGrip = new THREE.Vector3();
const _ikShoulder = new THREE.Vector3();
const _ikElbow = new THREE.Vector3();
const _ikWrist = new THREE.Vector3();
const _ikPalm = new THREE.Vector3();
const _ikWristTarget = new THREE.Vector3();
const _ikToGripDir = new THREE.Vector3();
const _ikDesiredElbow = new THREE.Vector3();
const _ikPole = new THREE.Vector3();
const _ikUpperDir = new THREE.Vector3();
const _ikForeDir = new THREE.Vector3();
const _ikXAxis = new THREE.Vector3(1, 0, 0);
const _ikZAxis = new THREE.Vector3(0, 0, 1);

function solveArmToGripInModelSpace(
  model: THREE.Object3D,
  upperArm: THREE.Object3D | null,
  foreArm: THREE.Object3D | null,
  hand: THREE.Object3D | null,
  targetModelPos: THREE.Vector3,
  sideSign: 1 | -1,
  palmBone?: THREE.Object3D | null,
  fingerBones?: THREE.Object3D[],
  gripCurl = 1
): void {
  if (!upperArm || !foreArm || !hand) return;
  upperArm.getWorldPosition(_ikShoulder);
  model.worldToLocal(_ikShoulder);
  foreArm.getWorldPosition(_ikElbow);
  model.worldToLocal(_ikElbow);
  hand.getWorldPosition(_ikWrist);
  model.worldToLocal(_ikWrist);

  const upperLen = _ikShoulder.distanceTo(_ikElbow);
  const foreLen = _ikElbow.distanceTo(_ikWrist);
  if (upperLen < 0.05 || foreLen < 0.05) return;

  // Pull wrist target back by palm length so the PALM CENTER wraps flush around the handlebar grip
  let palmLen = 0.085;
  if (palmBone) {
    palmBone.getWorldPosition(_ikPalm);
    model.worldToLocal(_ikPalm);
    const measuredPalm = _ikWrist.distanceTo(_ikPalm);
    if (measuredPalm >= 0.04 && measuredPalm <= 0.16) {
      palmLen = measuredPalm;
    }
  }
  _ikToGripDir.subVectors(targetModelPos, _ikShoulder);
  const distToGrip = _ikToGripDir.length();
  if (distToGrip > palmLen * 1.1) {
    _ikToGripDir.multiplyScalar(1 / distToGrip);
    _ikWristTarget.copy(targetModelPos).addScaledVector(_ikToGripDir, -palmLen * 0.82);
  } else {
    _ikWristTarget.copy(targetModelPos);
  }

  _ikPole.set(sideSign * 0.45, -0.88, -0.18);
  computeTwoBoneIkElbow(_ikShoulder, _ikWristTarget, upperLen, foreLen, _ikPole, _ikDesiredElbow);

  _ikUpperDir.subVectors(_ikDesiredElbow, _ikShoulder);
  aimBoneInModelSpace(
    model,
    upperArm,
    _ikUpperDir.x,
    _ikUpperDir.y,
    _ikUpperDir.z,
    0,
    -0.85,
    0.5,
    1
  );

  _ikForeDir.subVectors(_ikWristTarget, _ikDesiredElbow);
  aimBoneInModelSpace(
    model,
    foreArm,
    _ikForeDir.x,
    _ikForeDir.y,
    _ikForeDir.z,
    0,
    -0.95,
    0.25,
    1
  );
  hand.rotation.set(0.24, 0, 0);
  if (fingerBones && fingerBones.length > 0 && gripCurl > 0.05) {
    const curlRad = 0.62 * THREE.MathUtils.clamp(gripCurl, 0, 1);
    for (let i = 0; i < fingerBones.length; i += 1) {
      fingerBones[i].rotation.x = curlRad;
    }
  }
}

function getEmoteBlendRates(emote: PlayerEmoteId): { inRate: number; outRate: number } {
  switch (emote) {
    case 'SIT_CHILL':
      return { inRate: 1.85, outRate: 2.0 };
    case 'RAISE_HAND':
      return { inRate: 2.65, outRate: 2.9 };
    case 'WAVE':
      return { inRate: 2.85, outRate: 3.0 };
    case 'DANCE':
      return { inRate: 2.4, outRate: 2.8 };
  }
}

function stepEmoteTransition(
  entry: AvatarEntry,
  dtSec: number
): { activeEmote: PlayerEmoteId | null; b: number; w: number } {
  if (entry.emote && entry.renderedEmote === null) {
    entry.renderedEmote = entry.emote;
    entry.emotePhase = 0;
    entry.emoteBlend = 0;
  }

  if (entry.renderedEmote !== null) {
    const { inRate, outRate } = getEmoteBlendRates(entry.renderedEmote);
    if (entry.emote === entry.renderedEmote) {
      entry.emotePhase += dtSec;
      entry.emoteBlend = Math.min(1, entry.emoteBlend + dtSec * inRate);
    } else {
      const outSpeed = entry.emote ? 4.5 : outRate;
      entry.emotePhase += dtSec * 0.35;
      entry.emoteBlend = Math.max(0, entry.emoteBlend - dtSec * outSpeed);
      if (entry.emoteBlend <= 0.004) {
        entry.emoteBlend = 0;
        entry.renderedEmote = entry.emote;
        entry.emotePhase = 0;
      }
    }
  }

  const b = THREE.MathUtils.clamp(entry.emoteBlend, 0, 1);
  const w = b * b * (3 - 2 * b);
  return { activeEmote: entry.renderedEmote, b, w };
}

function disposeObjectResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of materials) {
      if (!mat) continue;
      for (const value of Object.values(mat)) {
        if (value && typeof value === 'object' && (value as THREE.Texture).isTexture) {
          (value as THREE.Texture).dispose();
        }
      }
      mat.dispose();
    }
  });
}

export class RemoteAvatarManager {
  private readonly parentGroup = new THREE.Group();
  private readonly avatars = new Map<string, AvatarEntry>();
  private peers: Record<string, PlayerStateBroadcastPayload> = {};
  private readonly riding = new Set<string>();

  // Sample the same interpolated transform that update() will render this frame.
  public ridePose(id: string, dt: number) {
    const entry = this.avatars.get(id);
    if (!entry?.carRide && !entry?.bikeRide) return;
    const alpha = 1 - Math.exp(-14 * Math.min(dt,.1));
    const {x,y,z} = entry.root.position;
    return { x:x+(entry.targetPos.x-x)*alpha, y:y+(entry.targetPos.y-y)*alpha,
      z:z+(entry.targetPos.z-z)*alpha, yaw:entry.currentYaw+normalizeAngleDelta(entry.currentYaw,entry.targetYaw)*alpha };
  }
  private localAvatar: AvatarEntry | null = null;
  private readonly attendants = new Map<FuelPump, { entry: AvatarEntry; disposeUniform?: () => void }>();
  private readonly reachPoint = new THREE.Vector3();
  private readonly templates = new Map<AvatarVariant, PreparedAvatarTemplate>();
  private readonly loader = new GLTFLoader();
  private lastHiddenSeatedPcId: WorkstationId | null = null;
  private disposed = false;

  // Lightweight fallback primitives (rendered briefly while GLB downloads or inside jsdom tests)
  private readonly headGeo = new THREE.SphereGeometry(0.145, 16, 12);
  private readonly visorGeo = new THREE.BoxGeometry(0.18, 0.055, 0.06);
  private readonly torsoGeo = new THREE.CapsuleGeometry(0.155, 0.36, 6, 12);
  private readonly legGeo = new THREE.CylinderGeometry(0.068, 0.06, 0.62, 10);
  private readonly armGeo = new THREE.CapsuleGeometry(0.048, 0.3, 4, 8);
  private readonly ringGeo = new THREE.RingGeometry(0.26, 0.31, 28);
  private readonly contactShadowGeo = new THREE.CircleGeometry(0.42, 16);
  private readonly contactShadowTex: THREE.CanvasTexture | null = (() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(10, 14, 22, 0.42)');
    grad.addColorStop(0.55, 'rgba(10, 14, 22, 0.22)');
    grad.addColorStop(1, 'rgba(10, 14, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  })();
  private readonly contactShadowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: this.contactShadowTex ?? undefined,
    transparent: true,
    opacity: this.contactShadowTex ? 1 : 0.26,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  private readonly skinMat = new THREE.MeshStandardMaterial({
    color: 0xe6c7b2,
    roughness: 0.7,
    metalness: 0.04,
  });
  private readonly visorMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.25,
    metalness: 0.6,
  });
  private readonly pantsMat = new THREE.MeshStandardMaterial({
    color: 0x262624,
    roughness: 0.85,
    metalness: 0.05,
  });

  readonly assetsReady: Promise<void>;

  constructor(scene: THREE.Scene, options?: RemoteAvatarManagerOptions) {
    this.parentGroup.name = 'remote-player-avatars';
    scene.add(this.parentGroup);

    const isJsdom =
      typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent ?? '');
    const shouldAutoLoad =
      options?.autoLoadAssets ?? (typeof window !== 'undefined' && !isJsdom);
    this.assetsReady = shouldAutoLoad ? this.preloadTemplates() : Promise.resolve();
  }

  private async preloadTemplates(): Promise<void> {
    await Promise.allSettled([
      this.loadVariantTemplate('male'),
      this.loadVariantTemplate('female'),
    ]);
  }

  private async loadVariantTemplate(variant: AvatarVariant): Promise<void> {
    const config = VARIANT_ASSETS[variant];
    const [modelGltf, idleGltf, walkGltf, sprintGltf, wbGltf] = await Promise.all([
      this.loader.loadAsync(config.modelUrl),
      this.loader.loadAsync(config.clips.idle),
      this.loader.loadAsync(config.clips.walk),
      this.loader.loadAsync(config.clips.sprint),
      this.loader.loadAsync(config.clips.whiteboard),
    ]);

    if (this.disposed) {
      disposeObjectResources(modelGltf.scene);
      return;
    }

    const templateScene = modelGltf.scene;
    templateScene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(templateScene);
    const rawHeight = box.max.y - box.min.y;
    const scale = rawHeight > 0.1 ? config.targetHeight / rawHeight : 1;
    const groundOffsetY = Number.isFinite(box.min.y) ? -box.min.y * scale : 0;

    const hipsBone = templateScene.getObjectByName('Hips');
    const restHipsY =
      hipsBone && hipsBone.position.y > 0.2 ? hipsBone.position.y : 1.0;

    templateScene.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        // Prevents skinned bounding-box frustum culling flicker on animated characters
        mesh.frustumCulled = false;
      }
    });

    const extractFirstClip = (gltf: GLTF, fallbackName: string): THREE.AnimationClip =>
      gltf.animations[0] ?? new THREE.AnimationClip(fallbackName, 1, []);

    const idleClip = sanitizeRpmClip(extractFirstClip(idleGltf, `${variant}_idle`), restHipsY);
    const prepared: PreparedAvatarTemplate = {
      variant,
      scene: templateScene,
      scale,
      groundOffsetY,
      restHipsY,
      clips: {
        idle: idleClip,
        walk: sanitizeRpmClip(extractFirstClip(walkGltf, `${variant}_walk`), restHipsY),
        sprint: sanitizeRpmClip(extractFirstClip(sprintGltf, `${variant}_sprint`), restHipsY),
        whiteboard: sanitizeRpmClip(extractFirstClip(wbGltf, `${variant}_whiteboard`), restHipsY),
        seated: createSeatedTypingClip(restHipsY, variant),
        sleeping: idleClip,
      },
    };

    this.templates.set(variant, prepared);

    for (const entry of this.avatars.values()) {
      if (entry.variant === variant && !entry.rigged) {
        this.attachRealisticModel(entry, prepared);
      }
    }
    for (const attendant of this.attendants.values()) {
      const { entry } = attendant;
      if (entry.variant === variant && !entry.rigged) {
        this.attachRealisticModel(entry, prepared);
        attendant.disposeUniform = fitFuelUniform(entry.rigged!.model);
      }
    }
    if (this.localAvatar && this.localAvatar.variant === variant && !this.localAvatar.rigged) {
      this.attachRealisticModel(this.localAvatar, prepared);
    }
  }

  private buildFallbackRig(colorHex: string): FallbackRig {
    const group = new THREE.Group();
    const torsoMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex || '#f07b3f'),
      roughness: 0.55,
      metalness: 0.08,
    });

    // Hip-pivoted legs (pivot at y = 0.62 so seated/dance bends swing cleanly from the hips)
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.085, 0.62, 0);
    const leftLegMesh = new THREE.Mesh(this.legGeo, this.pantsMat);
    leftLegMesh.position.set(0, -0.31, 0);
    leftLegMesh.castShadow = true;
    leftLeg.add(leftLegMesh);
    group.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.085, 0.62, 0);
    const rightLegMesh = new THREE.Mesh(this.legGeo, this.pantsMat);
    rightLegMesh.position.set(0, -0.31, 0);
    rightLegMesh.castShadow = true;
    rightLeg.add(rightLegMesh);
    group.add(rightLeg);

    const torso = new THREE.Mesh(this.torsoGeo, torsoMat);
    torso.position.set(0, 0.92, 0);
    torso.castShadow = true;
    group.add(torso);

    // Shoulder-pivoted arms (pivot at y = 1.10 so raise-hand/wave swing cleanly from the shoulders)
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.22, 1.1, 0);
    const leftArmMesh = new THREE.Mesh(this.armGeo, torsoMat);
    leftArmMesh.position.set(0, -0.18, 0);
    leftArmMesh.castShadow = true;
    leftArm.add(leftArmMesh);
    group.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.22, 1.1, 0);
    const rightArmMesh = new THREE.Mesh(this.armGeo, torsoMat);
    rightArmMesh.position.set(0, -0.18, 0);
    rightArmMesh.castShadow = true;
    rightArm.add(rightArmMesh);
    group.add(rightArm);

    const head = new THREE.Mesh(this.headGeo, this.skinMat);
    head.position.set(0, 1.38, 0);
    head.castShadow = true;
    group.add(head);

    const visor = new THREE.Mesh(this.visorGeo, this.visorMat);
    visor.position.set(0, 1.4, -0.125);
    group.add(visor);

    return { group, leftArm, rightArm, leftLeg, rightLeg, torsoMat };
  }

  private attachRealisticModel(
    entry: AvatarEntry,
    template: PreparedAvatarTemplate
  ): void {
    if (entry.fallback) {
      entry.bodyGroup.remove(entry.fallback.group);
      entry.fallback.torsoMat.dispose();
      entry.fallback = null;
    }

    entry.bodyGroup.position.set(0, 0, 0);
    entry.bodyGroup.rotation.set(0, 0, 0);

    const model = cloneSkinned(template.scene);
    // One skeleton per avatar instead of one per skinned mesh
    shareClonedSkeletons(model);
    const holder = new THREE.Group();
    // Ready Player Me GLB models face +Z while LAB-UNIKOM player yaw=0 faces -Z
    holder.rotation.y = Math.PI;
    holder.scale.setScalar(template.scale);
    holder.position.y = template.groundOffsetY;
    holder.add(model);
    entry.bodyGroup.add(holder);

    const mixer = new THREE.AnimationMixer(model);
    const actions: Record<AnimationState, THREE.AnimationAction> = {
      idle: mixer.clipAction(template.clips.idle),
      walk: mixer.clipAction(template.clips.walk),
      sprint: mixer.clipAction(template.clips.sprint),
      seated: mixer.clipAction(template.clips.seated),
      whiteboard: mixer.clipAction(template.clips.whiteboard),
      sleeping: mixer.clipAction(template.clips.idle),
    };

    const initialState = entry.animationState;
    actions[initialState].reset().play();
    mixer.update(0);

    const bones: RiggedEmoteBones = {
      hips: model.getObjectByName('Hips') ?? null,
      spine: model.getObjectByName('Spine') ?? null,
      spine1: model.getObjectByName('Spine1') ?? null,
      spine2: model.getObjectByName('Spine2') ?? null,
      neck: model.getObjectByName('Neck') ?? null,
      head: model.getObjectByName('Head') ?? null,
      leftShoulder: model.getObjectByName('LeftShoulder') ?? null,
      leftArm: model.getObjectByName('LeftArm') ?? null,
      leftForeArm: model.getObjectByName('LeftForeArm') ?? null,
      leftHand: model.getObjectByName('LeftHand') ?? null,
      rightShoulder: model.getObjectByName('RightShoulder') ?? null,
      rightArm: model.getObjectByName('RightArm') ?? null,
      rightForeArm: model.getObjectByName('RightForeArm') ?? null,
      rightHand: model.getObjectByName('RightHand') ?? null,
      leftUpLeg: model.getObjectByName('LeftUpLeg') ?? null,
      leftLeg: model.getObjectByName('LeftLeg') ?? null,
      leftFoot: model.getObjectByName('LeftFoot') ?? null,
      rightUpLeg: model.getObjectByName('RightUpLeg') ?? null,
      rightLeg: model.getObjectByName('RightLeg') ?? null,
      rightFoot: model.getObjectByName('RightFoot') ?? null,
      leftPalm: model.getObjectByName('LeftHandMiddle1') ?? null,
      rightPalm: model.getObjectByName('RightHandMiddle1') ?? null,
      leftFingers: [
        'LeftHandIndex1',
        'LeftHandIndex2',
        'LeftHandMiddle1',
        'LeftHandMiddle2',
        'LeftHandRing1',
        'LeftHandRing2',
        'LeftHandPinky1',
        'LeftHandPinky2',
      ]
        .map((n) => model.getObjectByName(n))
        .filter((b): b is THREE.Object3D => b != null),
      rightFingers: [
        'RightHandIndex1',
        'RightHandIndex2',
        'RightHandMiddle1',
        'RightHandMiddle2',
        'RightHandRing1',
        'RightHandRing2',
        'RightHandPinky1',
        'RightHandPinky2',
      ]
        .map((n) => model.getObjectByName(n))
        .filter((b): b is THREE.Object3D => b != null),
    };

    entry.rigged = {
      holder,
      model,
      mixer,
      actions,
      activeState: initialState,
      restHipsY: template.restHipsY,
      bones,
    };
    entry.labelSprite.position.y = initialState === 'seated' ? 1.54 : 1.98;
  }

  private createAvatar(playerId: string, colorHex: string, variant = pickAvatarVariant(playerId)): AvatarEntry {
    const root = new THREE.Group();
    root.name = `remote-avatar-${playerId}`;

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const floorRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex || '#f07b3f'),
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const floorRing = new THREE.Mesh(this.ringGeo, floorRingMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.015;
    root.add(floorRing);

    // 60fps grounded soft radial contact shadow disc (zero directional shadow-map overhead!)
    const contactShadow = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
    contactShadow.name = 'avatarContactShadow';
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.012;
    contactShadow.renderOrder = 1;
    root.add(contactShadow);

    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 400;
    labelCanvas.height = 68;
    const labelTexture = new THREE.CanvasTexture(labelCanvas);
    labelTexture.colorSpace = THREE.SRGBColorSpace;
    const labelMat = new THREE.SpriteMaterial({
      map: labelTexture,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.scale.set(1.24, 0.22, 1);
    labelSprite.position.set(0, 1.76, 0);
    root.add(labelSprite);

    this.parentGroup.add(root);

    const entry: AvatarEntry = {
      playerId,
      variant,
      root,
      bodyGroup,
      floorRingMat,
      contactShadowMesh: contactShadow,
      fallback: null,
      rigged: null,
      bikeRide: null,
      bikeVisual: null,
      bikeVisualSig: '',
      carRide: null,
      carVisual: null,
      carVisualSig: '',
      carAppliedImpactCount: 0,
      labelSprite,
      labelCanvas,
      labelTexture,
      lastLabelKey: '',
      chatSprite: null,
      chatCanvas: null,
      chatTexture: null,
      chatExpiresAt: 0,
      targetPos: new THREE.Vector3(0, 0, 5.9),
      targetYaw: 0,
      currentYaw: 0,
      animationState: 'idle',
      seatedPcId: null,
      emote: null,
      renderedEmote: null,
      emoteBlend: 0,
      emotePhase: 0,
      animPhase: 0,
      isSpeaking: false,
      baseColor: colorHex || '#f07b3f',
      speakingPulsePhase: 0,
      ragdollSpring: createRagdollSpringState(),
      username: '',
      health: 100,
      wasted: false,
      ragdoll: false,
      ragdollAgeSec: 0,
      punchTimerSec: 0,
      punchDurationSec: 0.36,
      punchCombo: 0,
      hitRecoilTimerSec: 0,
      hitRecoilDurationSec: 0.28,
      hitRecoilHeavy: false,
    };

    const template = this.templates.get(variant);
    if (template) {
      this.attachRealisticModel(entry, template);
    } else {
      const fallback = this.buildFallbackRig(colorHex);
      entry.fallback = fallback;
      entry.bodyGroup.add(fallback.group);
    }

    return entry;
  }

  private drawNametag(
    entry: AvatarEntry,
    username: string,
    accentHex: string,
    seatedPcId: string | null,
    emote: PlayerEmoteId | null,
    speaking = false,
    health = 100,
    wasted = false
  ): void {
    const safeHp = Math.max(0, Math.min(100, Math.round(health)));
    const key = `${username}|${accentHex}|${seatedPcId ?? ''}|${emote ?? ''}|${speaking ? '1' : '0'}|${safeHp}|${wasted ? '1' : '0'}`;
    if (entry.lastLabelKey === key) return;
    entry.lastLabelKey = key;

    const ctx = entry.labelCanvas.getContext('2d');
    if (!ctx) return;

    const w = entry.labelCanvas.width;
    const h = entry.labelCanvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = wasted ? 'rgba(69, 10, 10, 0.94)' : 'rgba(10, 29, 61, 0.92)';
    ctx.fillRect(10, 8, w - 20, h - 16);
    ctx.strokeStyle = wasted ? '#EF4444' : speaking ? '#10B981' : emote ? '#38BDF8' : '#0B66E4';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 8, w - 20, h - 16);

    // Crisp UNIKOM white top highlight bar (red while KO, emerald while speaking, gold while emoting)
    ctx.fillStyle = wasted ? '#F87171' : speaking ? '#34D399' : emote ? '#FCD34D' : '#ffffff';
    ctx.fillRect(10, 8, w - 20, 4);

    ctx.fillStyle = wasted ? '#EF4444' : speaking ? '#10B981' : accentHex || '#0B66E4';
    ctx.fillRect(18, 18, 10, h - 34);

    const emoteSpec = getPlayerEmoteSpec(emote);
    const badge = wasted
      ? ' [KO]'
      : speaking
        ? ' [BICARA]'
        : emoteSpec
          ? ` [${emoteSpec.shortTag}]`
          : seatedPcId
            ? ` [${seatedPcId}]`
            : '';
    const text = `${username}${badge}`.slice(0, 32);
    const maxTextW = w - 54;
    let fontSize = 22;
    ctx.font = `bold ${fontSize}px "IBM Plex Mono", "Consolas", monospace`;
    while (fontSize > 14 && ctx.measureText(text).width > maxTextW) {
      fontSize -= 2;
      ctx.font = `bold ${fontSize}px "IBM Plex Mono", "Consolas", monospace`;
    }
    ctx.fillStyle = wasted ? '#FECACA' : '#ffffff';
    ctx.textBaseline = 'middle';
    const showHpBar = safeHp < 100 || wasted;
    ctx.fillText(text, 38, showHpBar ? h / 2 - 2 : h / 2 + 2, maxTextW);

    if (showHpBar) {
      const barX = 38;
      const barY = h - 20;
      const barW = w - 58;
      const barH = 6;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(barX, barY, barW, barH);
      const fillW = Math.round((barW * safeHp) / 100);
      if (fillW > 0) {
        ctx.fillStyle = safeHp <= 25 ? '#EF4444' : safeHp <= 50 ? '#F59E0B' : '#22C55E';
        ctx.fillRect(barX, barY, fillW, barH);
      }
    }

    entry.labelTexture.needsUpdate = true;
  }

  public showChatBubble(playerId: string, text: string, durationMs = 6000): void {
    const entry = this.avatars.get(playerId);
    if (!entry) return;
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean) return;

    if (!entry.chatSprite || !entry.chatCanvas || !entry.chatTexture) {
      const chatCanvas = document.createElement('canvas');
      chatCanvas.width = 440;
      chatCanvas.height = 112;
      const chatTexture = new THREE.CanvasTexture(chatCanvas);
      chatTexture.colorSpace = THREE.SRGBColorSpace;
      const chatMat = new THREE.SpriteMaterial({
        map: chatTexture,
        transparent: true,
        depthTest: true,
        depthWrite: false,
      });
      const chatSprite = new THREE.Sprite(chatMat);
      chatSprite.scale.set(1.42, 0.36, 1);
      chatSprite.position.set(0, entry.labelSprite.position.y + 0.32, 0);
      entry.root.add(chatSprite);
      entry.chatSprite = chatSprite;
      entry.chatCanvas = chatCanvas;
      entry.chatTexture = chatTexture;
    }

    const ctx = entry.chatCanvas.getContext('2d');
    if (ctx) {
      const w = entry.chatCanvas.width;
      const h = entry.chatCanvas.height;
      ctx.clearRect(0, 0, w, h);

      // Wrap into at most 2 crisp lines
      const maxChars = 28;
      const words = clean.split(' ');
      const lines: string[] = [];
      let curr = '';
      for (const word of words) {
        const next = curr ? `${curr} ${word}` : word;
        if (next.length <= maxChars) {
          curr = next;
        } else {
          if (curr) lines.push(curr);
          curr = word.length > maxChars ? `${word.slice(0, maxChars - 1)}...` : word;
          if (lines.length === 1) break;
        }
      }
      if (curr && lines.length < 2) {
        lines.push(curr);
      }
      if (lines.length === 2 && clean.length > lines.join(' ').length + 1) {
        lines[1] = `${lines[1].slice(0, maxChars - 3)}...`;
      }

      const boxH = lines.length > 1 ? 82 : 56;
      const boxY = h - 18 - boxH;
      const boxX = 16;
      const boxW = w - 32;

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0046A8';
      ctx.lineWidth = 4;
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeRect(boxX, boxY, boxW, boxH);

      // Downward pointer notch
      ctx.beginPath();
      ctx.moveTo(w / 2 - 12, boxY + boxH - 1);
      ctx.lineTo(w / 2, boxY + boxH + 14);
      ctx.lineTo(w / 2 + 12, boxY + boxH - 1);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.stroke();

      ctx.font = '600 22px "IBM Plex Sans", "Segoe UI", sans-serif';
      ctx.fillStyle = '#0B1D3A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (lines.length === 1) {
        ctx.fillText(lines[0], w / 2, boxY + boxH / 2);
      } else {
        ctx.fillText(lines[0], w / 2, boxY + boxH / 2 - 14);
        ctx.fillText(lines[1], w / 2, boxY + boxH / 2 + 15);
      }
      ctx.textAlign = 'left';

      entry.chatTexture.needsUpdate = true;
    }

    entry.chatExpiresAt = Date.now() + durationMs;
    entry.chatSprite.visible = true;
    (entry.chatSprite.material as THREE.SpriteMaterial).opacity = 1;
  }

  public syncState(
    localPlayerId: string,
    players: GlobalPlayerRecord[],
    remoteStates: Record<string, PlayerStateBroadcastPayload>,
    voiceStates: Record<string, { speaking?: boolean; localMuted?: boolean }> = {}
  ): void {
    const playerMap = new Map<string, GlobalPlayerRecord>();
    this.peers = remoteStates;
    for (const p of players) {
      if (p.player_id !== localPlayerId && p.connection_status === 'online') {
        playerMap.set(p.player_id, p);
      }
    }

    const activeIds = new Set<string>([...playerMap.keys()]);
    for (const uid of Object.keys(remoteStates)) {
      if (uid !== localPlayerId) {
        activeIds.add(uid);
      }
    }

    for (const [uid, entry] of this.avatars.entries()) {
      if (!activeIds.has(uid)) {
        this.disposeEntry(entry);
        this.avatars.delete(uid);
        this.riding.delete(uid);
      }
    }

    for (const uid of activeIds) {
      const record = playerMap.get(uid);
      const live = remoteStates[uid];
      const color = record?.avatar_color ?? live?.avatar_color ?? '#f07b3f';
      const username = record?.username ?? live?.username ?? 'Technician';
      const seatedPcId = live?.seated_pc_id ?? record?.seated_pc_id ?? null;
      const anim: AnimationState = seatedPcId
        ? 'seated'
        : live?.animation_state ?? record?.animation_state ?? 'idle';

      let entry = this.avatars.get(uid);
      if (!entry) {
        entry = this.createAvatar(uid, color);
        const startX = live?.position.x ?? record?.pos_x ?? 0;
        const startFloorY = computeAvatarFloorY(
          live?.position.y ?? record?.pos_y ?? PLAYER_EYE_HEIGHT,
          anim,
          seatedPcId
        );
        const startZ = live?.position.z ?? record?.pos_z ?? 5.9;
        const startYaw = live?.rotation.yaw ?? record?.rot_yaw ?? 0;
        entry.root.position.set(startX, startFloorY, startZ);
        entry.targetPos.set(startX, startFloorY, startZ);
        entry.currentYaw = startYaw;
        entry.targetYaw = startYaw;
        this.avatars.set(uid, entry);
      }

      const emote: PlayerEmoteId | null = isValidPlayerEmote(live?.emote) ? live.emote : null;
      const isSpeaking = Boolean(voiceStates[uid]?.speaking && !voiceStates[uid]?.localMuted);
      const hp =
        typeof live?.hp === 'number' && Number.isFinite(live.hp)
          ? THREE.MathUtils.clamp(Math.round(live.hp), 0, 100)
          : entry.health;
      const wasted = live ? Boolean(live.wasted) : entry.wasted;
      const ragdoll = live ? Boolean(live.ragdoll) : false;
      entry.username = username;
      entry.health = hp;
      entry.wasted = wasted;
      entry.ragdoll = ragdoll;
      if (!ragdoll) {
        entry.ragdollAgeSec = 0;
      }
      entry.baseColor = color;
      entry.isSpeaking = isSpeaking;
      if (!isSpeaking) {
        entry.floorRingMat.color.set(wasted ? '#ef4444' : color);
      }
      entry.fallback?.torsoMat.color.set(color);
      if (entry.emote !== emote) {
        entry.emote = emote;
      }
      entry.root.userData.activeEmote = emote;
      entry.root.userData.voiceSpeaking = isSpeaking;
      this.drawNametag(entry, username, color, seatedPcId, emote, isSpeaking, hp, wasted);
      entry.animationState = anim;
      entry.seatedPcId = seatedPcId;
      entry.root.visible = !(
        this.lastHiddenSeatedPcId !== null && entry.seatedPcId === this.lastHiddenSeatedPcId
      );

      const clearRemoteCar = () => {
        entry.carRide = null;
        entry.carAppliedImpactCount = 0;
        if (entry.carVisual) {
          entry.carVisual.dispose();
          entry.carVisual = null;
          entry.carVisualSig = '';
        }
        entry.bodyGroup.visible = true;
      };

      if (seatedPcId) {
        entry.bikeRide = null;
        if (entry.bikeVisual) {
          entry.bikeVisual.dispose();
          entry.bikeVisual = null;
          entry.bikeVisualSig = '';
        }
        clearRemoteCar();
        const slot = getWorkstationSlot(seatedPcId);
        // Center seated technician on StudentLabStool directly facing the keyboard and Acer monitor
        entry.targetPos.set(slot.x - 0.12, LAB_FLOOR_Y, slot.z + 0.56);
        entry.targetYaw = 0;
      } else if (live) {
        const remoteCar = live.car ?? null;
        const remoteBike = remoteCar ? null : (live.bike ?? null);
        if (remoteCar) {
          entry.bikeRide = null;
          if (entry.bikeVisual) {
            entry.bikeVisual.dispose();
            entry.bikeVisual = null;
            entry.bikeVisualSig = '';
          }
          entry.carRide = remoteCar;
          const carSig = `${remoteCar.variant}|${remoteCar.bodyHex}|${remoteCar.targetLength ?? ''}|${remoteCar.heightFactor ?? ''}|${remoteCar.worldCarId ?? ''}`;
          if (!entry.carVisual || entry.carVisualSig !== carSig) {
            entry.carVisual?.dispose();
            entry.carVisual = createDrivableCarVisual(remoteCar.variant, remoteCar.bodyHex, {
              active: true,
              targetLength: remoteCar.targetLength,
              heightFactor: remoteCar.heightFactor,
            });
            entry.carVisualSig = carSig;
            entry.carAppliedImpactCount = 0;
            entry.root.add(entry.carVisual.root);
          }
          const impacts = remoteCar.impacts ?? [];
          if (impacts.length < entry.carAppliedImpactCount) {
            entry.carVisual.repair();
            entry.carAppliedImpactCount = 0;
          }
          for (let i = entry.carAppliedImpactCount; i < impacts.length; i += 1) {
            const imp = impacts[i];
            entry.carVisual.applyCrashImpact(imp.zone, imp.localOffsetX, imp.impactSpeed);
          }
          entry.carAppliedImpactCount = impacts.length;
          entry.bodyGroup.visible = false;
          const groundY = live.position.y - PLAYER_EYE_HEIGHT;
          entry.targetPos.set(live.position.x, groundY, live.position.z);
          entry.targetYaw = live.rotation.yaw;
        } else if (remoteBike) {
          clearRemoteCar();
          entry.bikeRide = {
            variant: remoteBike.variant,
            bodyHex: remoteBike.bodyHex,
            leanZ: remoteBike.leanZ,
            steer: THREE.MathUtils.clamp(remoteBike.leanZ / 0.34, -1, 1),
            speed: remoteBike.speed,
            pitchX:
              typeof remoteBike.pitchX === 'number' && Number.isFinite(remoteBike.pitchX)
                ? THREE.MathUtils.clamp(remoteBike.pitchX, -0.35, 0.35)
                : 0,
            braking:
              typeof remoteBike.braking === 'boolean'
                ? remoteBike.braking
                : remoteBike.speed < -0.1,
            attachVisual: true,
          };
          const bikeSig = `${remoteBike.variant}|${remoteBike.bodyHex}`;
          if (!entry.bikeVisual || entry.bikeVisualSig !== bikeSig) {
            entry.bikeVisual?.dispose();
            entry.bikeVisual = createDrivableMotorcycleVisual(remoteBike.variant, remoteBike.bodyHex, {
              active: true,
            });
            entry.bikeVisualSig = bikeSig;
            entry.root.add(entry.bikeVisual.root);
          }
          const groundY = live.position.y - PLAYER_EYE_HEIGHT;
          entry.targetPos.set(live.position.x, groundY, live.position.z);
          entry.targetYaw = live.rotation.yaw;
        } else {
          clearRemoteCar();
          entry.bikeRide = null;
          if (entry.bikeVisual) {
            entry.bikeVisual.dispose();
            entry.bikeVisual = null;
            entry.bikeVisualSig = '';
          }
          const liveFloorY = computeAvatarFloorY(live.position.y, anim, null);
          entry.targetPos.set(live.position.x, liveFloorY, live.position.z);
          entry.targetYaw = live.rotation.yaw;
        }
      } else if (record) {
        clearRemoteCar();
        entry.bikeRide = null;
        if (entry.bikeVisual) {
          entry.bikeVisual.dispose();
          entry.bikeVisual = null;
          entry.bikeVisualSig = '';
        }
        const recFloorY = computeAvatarFloorY(record.pos_y ?? PLAYER_EYE_HEIGHT, anim, null);
        entry.targetPos.set(record.pos_x, recFloorY, record.pos_z);
        entry.targetYaw = record.rot_yaw;
      }
    }
  }

  public update(
    dtSec: number,
    cameraPos?: THREE.Vector3,
    hiddenSeatedPcId: WorkstationId | null = null,
    localRide?: {seats:string[]; position:THREE.Vector3; yaw:number; bike:RemoteBikeRideState | null},
    poolPoses?: ReadonlyMap<string, PoolStance>,
    localTable?: number
  ): void {
    this.lastHiddenSeatedPcId = hiddenSeatedPcId;
    const clampedDt = Math.min(dtSec, 0.1);
    const alpha = 1 - Math.exp(-14 * clampedDt);

    for (const entry of this.avatars.values()) {
      const peer = this.peers[entry.playerId];
      const atPool = peer?.poolSeat && !entry.wasted && !entry.ragdoll && !entry.carRide &&
        !entry.bikeRide && !entry.seatedPcId && !peer.passenger && Date.now() - peer.sent_at < 6500;
      const pose = atPool ? poolPoses?.get(entry.playerId) : undefined;
      entry.poolPose = pose;
      if (pose) {
        entry.stanceTable = peer.poolSeat;
        entry.root.position.copy(pose.feet);
        entry.currentYaw = pose.yaw;
      } else {
        entry.poolRig?.restore();
        // The roaming position remains at the join point. Stand up at the
        // current cushion instead of walking through the table after a shot.
        if (entry.stanceTable && atPool && entry.stanceTable === peer.poolSeat) continue;
        const blend = entry.stanceTable ? 1 : alpha;
        entry.stanceTable = undefined;
        entry.root.position.lerp(entry.targetPos, blend);
        entry.currentYaw += normalizeAngleDelta(entry.currentYaw, entry.targetYaw) * blend;
      }
      entry.root.rotation.y = entry.currentYaw;
    }

    // Resolve occupants after all driver transforms, regardless of join order.
    for (const entry of this.avatars.values()) {
      const id = entry.playerId, peer = this.peers[id];
      // During a duel the names already appear in the score strip. World labels
      // and floor rings would cover the player's line of sight at cue height.
      const atTable = !!localTable && localTable === peer?.poolSeat;
      entry.labelSprite.visible = !atTable;
      entry.floorRingMat.visible = !atTable;
      const request = peer?.passenger;
      if (request?.seatedCar && !peer.car && !peer.bike && !peer.wasted) {
        entry.root.visible = false;
        continue;
      }
      const driver = request && this.peers[request.driverId];
      const remote = request && liveDriver(driver,Date.now()) && vehicleId(driver) === request.vehicleId &&
        driver.passengers?.includes(id) ? this.avatars.get(request.driverId) : undefined;
      const local = localRide?.seats.includes(id) ? localRide : undefined;
      if ((local || remote) && !peer?.car && !peer?.bike && !peer?.wasted) {
        this.riding.add(id);
        if (local) {
          entry.root.position.copy(local.position);
          entry.root.position.y -= PLAYER_EYE_HEIGHT;
          entry.currentYaw = local.yaw;
        } else if (remote) {
          entry.root.position.copy(remote.root.position);
          entry.currentYaw = remote.currentYaw;
        }
        entry.root.rotation.y = entry.currentYaw;
        const bike = local ? local.bike : driver?.bike;
        entry.bodyGroup.visible = !!bike;
        entry.bikeRide = bike ? pillion(bike) : null;
        if (!bike) {
          entry.root.visible = false;
          continue;
        }
      } else if (this.riding.delete(id) && !entry.carRide && !entry.bikeVisual) {
        entry.bodyGroup.visible = true;
        entry.bikeRide = null;
      }

      const hiddenForSeat =
        hiddenSeatedPcId !== null && entry.seatedPcId === hiddenSeatedPcId;
      const hiddenTooClose =
        hiddenSeatedPcId !== null &&
        cameraPos !== undefined &&
        Math.hypot(
          entry.root.position.x - cameraPos.x,
          entry.root.position.z - cameraPos.z
        ) < 0.75;
      entry.root.visible = !(hiddenForSeat || hiddenTooClose);
      if (!entry.root.visible) continue;

      if (entry.isSpeaking) {
        entry.speakingPulsePhase += clampedDt;
        const pulse = 0.55 + 0.4 * (0.5 + 0.5 * Math.sin(entry.speakingPulsePhase * 9));
        entry.floorRingMat.color.setHex(0x10b981);
        entry.floorRingMat.opacity = pulse;
      } else {
        entry.speakingPulsePhase = 0;
        entry.floorRingMat.color.set(entry.baseColor);
        entry.floorRingMat.opacity = 0.55;
      }

      if (entry.punchTimerSec > 0) {
        entry.punchTimerSec = Math.max(0, entry.punchTimerSec - clampedDt);
      }
      if (entry.hitRecoilTimerSec > 0) {
        entry.hitRecoilTimerSec = Math.max(0, entry.hitRecoilTimerSec - clampedDt);
      }

      if (entry.ragdoll) {
        entry.ragdollAgeSec += clampedDt;
      }
      const remoteRagdoll: RagdollStateParams | null =
        entry.wasted || entry.ragdoll
          ? {
              active: true,
              progress: entry.wasted ? 1 : Math.min(1, entry.ragdollAgeSec / 0.45),
              airborne: !entry.wasted && entry.ragdollAgeSec < 0.24,
              spinAngle: entry.wasted ? 0 : Math.min(0.65, entry.ragdollAgeSec * 2.2),
              tumblePitch: -Math.PI * 0.47,
              tumbleRoll: entry.wasted ? 0.12 : 0.24,
              standUpBlend: 0,
              faceDown: false,
              impactJolt: !entry.wasted && entry.ragdollAgeSec < 0.22 ? 1 : 0,
              seed: 2.3,
              groundY: entry.root.position.y,
            }
          : null;
      const remotePunch =
        entry.punchTimerSec > 0
          ? {
              active: true,
              progress: 1 - entry.punchTimerSec / Math.max(0.05, entry.punchDurationSec),
              combo: entry.punchCombo,
            }
          : null;
      const remoteRecoil =
        entry.hitRecoilTimerSec > 0
          ? entry.hitRecoilTimerSec / Math.max(0.05, entry.hitRecoilDurationSec)
          : 0;

      this.animateAvatarEntry(
        entry,
        clampedDt,
        alpha,
        false,
        0,
        0,
        0,
        0,
        remoteRagdoll,
        remotePunch,
        remoteRecoil
      );
    }
  }

  public triggerRemotePunch(playerId: string, combo: PunchComboStep): void {
    const entry = this.avatars.get(playerId);
    if (!entry) return;
    entry.punchDurationSec = 0.36;
    entry.punchTimerSec = 0.36;
    entry.punchCombo = combo;
  }

  public triggerRemoteHitRecoil(playerId: string, heavy: boolean): void {
    const entry = this.avatars.get(playerId);
    if (!entry) return;
    entry.hitRecoilDurationSec = heavy ? 0.44 : 0.28;
    entry.hitRecoilTimerSec = entry.hitRecoilDurationSec;
    entry.hitRecoilHeavy = heavy;
  }

  public getRemoteCombatTargets(): MeleeTargetCandidate[] {
    const targets: MeleeTargetCandidate[] = [];
    for (const entry of this.avatars.values()) {
      if (!entry.root.visible) continue;
      targets.push({
        playerId: entry.playerId,
        username: entry.username || 'Pemain',
        x: entry.root.position.x,
        y: entry.root.position.y + PLAYER_EYE_HEIGHT,
        z: entry.root.position.z,
        wasted: entry.wasted,
        seatedPcId: entry.seatedPcId,
      });
    }
    return targets;
  }

  public isLocalAvatarRigged(): boolean {
    return Boolean(this.localAvatar?.rigged);
  }

  private ensureLocalFppMask(entry: AvatarEntry): LocalFppMaskState | null {
    if (!entry.rigged) return null;
    if (entry.localFppMask) return entry.localFppMask;

    const headMeshes: THREE.Object3D[] = [];
    const lowerMeshes: THREE.Object3D[] = [];
    const armMeshes: LocalFppMaskState['armMeshes'] = [];
    entry.rigged.model.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (LOCAL_FPP_HEAD_MESH_PATTERN.test(mesh.name || '')) {
        headMeshes.push(mesh);
        return;
      }
      if (/^Wolf3D_Outfit_(Bottom|Footwear)$/i.test(mesh.name)) lowerMeshes.push(mesh);
      const skinned = obj as THREE.SkinnedMesh;
      if (skinned.isSkinnedMesh && /^Wolf3D_(Body|Outfit_Top)$/i.test(skinned.name || '')) {
        const clonedGeo = skinned.geometry.clone();
        skinned.geometry = clonedGeo;
        const indices = buildAvatarArmMaskIndices(skinned, 0.35);
        if (indices) {
          armMeshes.push({
            mesh: skinned,
            clonedGeo,
            fullIndex: indices.fullIndex,
            noRightIndex: indices.noRightIndex,
            noBothIndex: indices.noBothIndex,
            bridgeOnlyIndex: indices.bridgeOnlyIndex,
          });
        } else {
          armMeshes.push({
            mesh: skinned,
            clonedGeo,
            fullIndex: clonedGeo.getIndex()!,
            noRightIndex: clonedGeo.getIndex()!,
            noBothIndex: clonedGeo.getIndex()!,
            bridgeOnlyIndex: new THREE.Uint16BufferAttribute([], 1),
          });
        }
      }
    });

    const maskState: LocalFppMaskState = {
      headMeshes,
      lowerMeshes,
      armMeshes,
      appliedHideHead: false,
      appliedArmMask: 'full',
    };
    entry.localFppMask = maskState;
    return maskState;
  }

  /**
   * Synchronizes and animates the local player's 3D character mesh for Third-Person Perspective (TPP)
   * and True First-Person headless body mode (FPP), reusing the exact same preloaded RPM templates,
   * animation clips, 2-bone motorcycle handlebar IK, and calibrated emotes.
   */
  public updateLocalAvatar(params: LocalAvatarUpdateParams): void {
    if (this.disposed) return;
    const effectiveId = params.playerId || 'local-player';
    if (this.localAvatar && this.localAvatar.playerId !== effectiveId) {
      this.disposeEntry(this.localAvatar);
      this.localAvatar = null;
    }

    if (!this.localAvatar) {
      const entry = this.createAvatar(effectiveId, params.avatarColor || '#0B66E4');
      entry.root.name = 'local-player-avatar';
      entry.labelSprite.visible = false;
      // Hide floor ring on the local player character so TPP/FPP looks clean and cinematic
      entry.floorRingMat.visible = false;
      entry.currentYaw = params.yaw;
      entry.targetYaw = params.yaw;
      entry.root.position.set(params.position.x, params.position.y, params.position.z);
      entry.root.rotation.y = params.yaw;
      this.localAvatar = entry;
    }

    const entry = this.localAvatar;
    entry.poolPose = params.poolPose;
    if (!entry.poolPose) entry.poolRig?.restore();
    const hideHead = Boolean(params.hideHead);
    const armMask: LocalAvatarArmMask = params.armMask ?? 'full';
    // Never show boxy fallback rig in True-FPP headless mode; wait until realistic GLB avatar is attached
    const effectiveVisible = params.visible && (!hideHead || Boolean(entry.rigged));
    entry.root.visible = effectiveVisible;

    if (entry.rigged && (hideHead || entry.localFppMask)) {
      const fppMask = this.ensureLocalFppMask(entry);
      if (fppMask) {
        if (fppMask.appliedHideHead !== hideHead) {
          for (let i = 0; i < fppMask.headMeshes.length; i += 1) {
            fppMask.headMeshes[i].visible = !hideHead;
          }
          fppMask.appliedHideHead = hideHead;
        }
        if (fppMask.appliedArmMask !== armMask) {
          for (const mesh of fppMask.lowerMeshes) mesh.visible = armMask !== 'bridgeOnly';
          for (let i = 0; i < fppMask.armMeshes.length; i += 1) {
            const am = fppMask.armMeshes[i];
            if (!am.fullIndex) continue;
            am.mesh.geometry.setIndex(am[`${armMask}Index`]);
          }
          fppMask.appliedArmMask = armMask;
        }
      }
    }

    entry.targetPos.set(params.position.x, params.position.y, params.position.z);
    entry.root.position.set(params.position.x, params.position.y, params.position.z);
    entry.targetYaw = params.yaw;
    entry.currentYaw = params.yaw;
    entry.root.rotation.y = params.yaw;
    entry.animationState = params.animationState;
    entry.seatedPcId = null;
    entry.bikeRide = params.bikeRide ?? null;

    if (entry.emote !== params.emote) {
      entry.emote = params.emote;
    }
    entry.root.userData.activeEmote = entry.emote;

    if (!effectiveVisible) return;
    const clampedDt = Math.min(params.dtSec, 0.1);
    const alpha = 1 - Math.exp(-16 * clampedDt);
    this.animateAvatarEntry(
      entry,
      clampedDt,
      alpha,
      params.isAirborne,
      params.verticalVelocity,
      params.jumpPrep ?? 0,
      params.jumpLanding ?? 0,
      params.airSpeed ?? 0,
      params.ragdoll ?? null,
      params.punch ?? null,
      params.hitRecoil ?? 0
    );
  }

  // Each pump has its own skeleton and mixer, sharing the loaded model and clips.
  /** Draw one real uniform during preload to warm skinned and shadow variants. */
  public showFuelAttendantForWarmup(): void {
    const pump = PERTAMINA_PUMPS[0];
    if (pump) this.getFuelAttendant(pump).root.visible = true;
  }

  private getFuelAttendant(pump: FuelPump): AvatarEntry {
    let attendant = this.attendants.get(pump);
    if (!attendant) {
      const id = `${pump.station}-${pump.number}`;
      const entry = this.createAvatar(`pertamina-${id}`, '#c81725', 'male');
      entry.root.name = `PertaminaAttendant-${id}`;
      entry.labelSprite.visible = false;
      entry.floorRingMat.visible = false;
      attendant = { entry, disposeUniform: entry.rigged ? fitFuelUniform(entry.rigged.model) : undefined };
      this.attendants.set(pump, attendant);
    }
    return attendant.entry;
  }

  public updateFuelAttendant(pump: FuelPump, position: THREE.Vector3, yaw: number, walking: boolean, dt: number) {
    const npc = this.getFuelAttendant(pump);
    npc.root.visible = true;
    npc.root.position.copy(position);
    npc.targetPos.copy(position);
    npc.root.rotation.y = yaw;
    npc.animationState = walking ? 'walk' : 'idle';
    this.animateAvatarEntry(npc, dt, 1 - Math.exp(-16 * dt), false, 0);
  }

  public hideFuelAttendants() {
    for (const { entry } of this.attendants.values()) entry.root.visible = false;
  }

  // Resolve the grip after the normal walk/idle mixer so the prop can follow the real palm.
  public poseFuelCustomer(id: string, position?: THREE.Vector3, yaw = 0, open = 0, dt = 0) {
    const entry = this.avatars.get(id);
    if (!entry) return;
    entry.bikeVisual?.setSeatOpen?.(open);
    entry.bodyGroup.visible = !!position || !entry.carRide;
    if (!position) {
      entry.bodyGroup.position.set(0,0,0);
      entry.bodyGroup.rotation.set(0,0,0);
      return;
    }
    // Pose just the person beside the stationary vehicle, keeping the vehicle attached.
    const {carRide,bikeRide,animationState} = entry;
    entry.carRide = entry.bikeRide = null;
    entry.animationState = 'idle';
    try {
      this.animateAvatarEntry(entry,dt,1,false,0);
    } finally {
      Object.assign(entry,{carRide,bikeRide,animationState});
    }
    entry.root.worldToLocal(entry.bodyGroup.position.copy(position));
    entry.bodyGroup.rotation.y = yaw - entry.root.rotation.y;
  }

  public reachForFuelProp(actor: string | FuelPump, target: THREE.Vector3,
    weight: number, palmOut: THREE.Vector3, lean = 0, left = false) {
    const entry = actor === 'player' ? this.localAvatar : typeof actor === 'string'
      ? this.avatars.get(actor) : this.attendants.get(actor)?.entry;
    const rig = entry?.rigged;
    if (!entry || !rig) {
      if (entry?.fallback) (left ? entry.fallback.leftArm : entry.fallback.rightArm).rotation.x = -weight * 1.32;
      palmOut.copy(target);
      return;
    }
    const { model, bones } = rig;
    const palm = left ? (bones.leftPalm ?? bones.leftHand) : (bones.rightPalm ?? bones.rightHand);
    if (!palm) { palmOut.copy(target); return; }
    if (actor === 'player' && bones.head) {
      bones.head.rotation.y *= 1 - weight;
      bones.head.rotation.x = THREE.MathUtils.lerp(bones.head.rotation.x, -0.09, weight);
    }
    if (lean > 0) {
      if (bones.spine) bones.spine.rotation.x = lean * 0.34;
      if (bones.spine1) bones.spine1.rotation.x = lean * 0.28;
      if (bones.head) bones.head.rotation.x = lean * 0.23;
    }
    palm.getWorldPosition(palmOut);
    if (weight <= 0) return;
    model.worldToLocal(this.reachPoint.lerpVectors(palmOut, target, weight));
    solveArmToGripInModelSpace(model, left ? bones.leftArm : bones.rightArm,
      left ? bones.leftForeArm : bones.rightForeArm, left ? bones.leftHand : bones.rightHand,
      this.reachPoint, left ? 1 : -1, palm, left ? bones.leftFingers : bones.rightFingers, weight * 0.55);
    const hand = left ? bones.leftHand : bones.rightHand;
    if (hand && (typeof actor === 'string' || left)) hand.rotation.x -= 0.52 * weight;
    palm.getWorldPosition(palmOut);
  }

  private animateAvatarEntry(
    entry: AvatarEntry,
    clampedDt: number,
    alpha: number,
    isAirborne: boolean,
    verticalVelocity: number,
    jumpPrep = 0,
    jumpLanding = 0,
    airSpeed = 0,
    ragdoll: RagdollStateParams | null = null,
    punch: { active: boolean; progress: number; combo: PunchComboStep } | null = null,
    hitRecoil = 0
  ): void {
      const isSeated = entry.animationState === 'seated';
      const bikeRide = entry.bikeRide;
      const carRide = entry.carRide;
      entry.contactShadowMesh.visible = !bikeRide && !carRide;
      if (carRide && entry.carVisual) {
        entry.carVisual.setSuspension(carRide.pitchX ?? 0, carRide.rollZ ?? 0);
        entry.carVisual.setSteerAngle(THREE.MathUtils.clamp(carRide.steer * 0.48, -0.52, 0.52));
        entry.carVisual.setBraking(
          typeof carRide.braking === 'boolean' ? carRide.braking : carRide.speed < -0.1
        );
        if (Math.abs(carRide.speed) > 0.05) {
          entry.carVisual.spinWheels((carRide.speed * clampedDt) / 0.34);
        }
        entry.carVisual.updateEffects(clampedDt, Math.abs(carRide.speed));
        entry.labelSprite.position.y = 2.05;
        if (entry.chatSprite) {
          const remaining = entry.chatExpiresAt - Date.now();
          entry.chatSprite.visible = remaining > 0;
          if (remaining > 0) {
            entry.chatSprite.position.y = entry.labelSprite.position.y + 0.32;
            const mat = entry.chatSprite.material as THREE.SpriteMaterial;
            mat.opacity = remaining < 700 ? Math.max(0, remaining / 700) : 1;
          }
        }
        return;
      }
      if (bikeRide && entry.bikeVisual) {
        entry.bikeVisual.setLean(bikeRide.leanZ);
        entry.bikeVisual.setPitch(bikeRide.pitchX ?? 0);
        entry.bikeVisual.setBraking(
          typeof bikeRide.braking === 'boolean' ? bikeRide.braking : bikeRide.speed < -0.1
        );
        if (Math.abs(bikeRide.speed) > 0.05) {
          entry.bikeVisual.spinWheels(
            (bikeRide.speed * clampedDt) / getMotorcycleWheelRadius(bikeRide.variant)
          );
        }
      }

      const syncChatBubble = () => {
        if (!entry.chatSprite) return;
        const remaining = entry.chatExpiresAt - Date.now();
        if (remaining <= 0) {
          entry.chatSprite.visible = false;
          return;
        }
        entry.chatSprite.visible = true;
        entry.chatSprite.position.y = entry.labelSprite.position.y + 0.32;
        const mat = entry.chatSprite.material as THREE.SpriteMaterial;
        mat.opacity = remaining < 700 ? Math.max(0, remaining / 700) : 1;
      };

      if (entry.poolPose) {
        const pose = entry.poolPose;
        entry.bodyGroup.position.set(0, 0, 0);
        entry.bodyGroup.rotation.set(0, 0, 0);
        entry.labelSprite.position.y = 1.95 - .42 * pose.weight;
        syncChatBubble();
        if (entry.rigged) {
          const {bones, model, restHipsY} = entry.rigged;
          entry.poolRig ??= new PoolPlayerRig(bones, model, restHipsY);
          entry.poolRig.apply(pose, entry.root);
        } else if (entry.fallback) {
          entry.bodyGroup.rotation.x = -.26 * pose.weight;
          entry.fallback.leftArm.rotation.x = 1.08;
          entry.fallback.rightArm.rotation.x = .7 - .4 * pose.effort;
        }
        return;
      }

      if (bikeRide) {
        const seatOffsets = getRiderSeatOffsets(bikeRide.variant);
        const steer = THREE.MathUtils.clamp(bikeRide.steer, -1, 1);
        const phase: BikeRideAnimPhase = bikeRide.mountPhase ?? 'RIDING';
        const mountProgress = THREE.MathUtils.clamp(bikeRide.mountProgress ?? 1, 0, 1);
        const mountSide: 1 | -1 = bikeRide.mountSide ?? -1;
        const legSwingArc = THREE.MathUtils.clamp(bikeRide.legSwingArc ?? 0, 0, 1);
        const torsoBend = THREE.MathUtils.clamp(bikeRide.torsoBend ?? 0, 0, 1);
        const gripReach = THREE.MathUtils.clamp(bikeRide.gripReach ?? 1, 0, 1);
        const sideOff = bikeRide.riderSideOffset ?? 0;
        const backOff = bikeRide.riderBackOffset ?? 0;
        const yawOff = bikeRide.riderYawOffset ?? 0;
        const liftY = bikeRide.riderLiftY ?? 0;
        const speedAbs = Math.abs(bikeRide.speed);

        const seatBlend =
          phase === 'LIFTING'
            ? 0
            : phase === 'MOUNTING'
              ? mountProgress
              : phase === 'DISMOUNTING'
                ? 1 - mountProgress
                : 1;

        entry.emotePhase += clampedDt;
        const footPlant = phase === 'RIDING' ? computeStandingFootPlant(speedAbs) : 0;
        const aeroTuck =
          phase === 'RIDING'
            ? THREE.MathUtils.clamp((speedAbs - 5.5) / 13.5, 0, 1) * 0.26 +
              (bikeRide.boosting ? 0.12 : 0)
            : 0;
        const brakeBrace = phase === 'RIDING' && bikeRide.braking ? -0.1 : 0;
        const engineVibe =
          phase === 'RIDING'
            ? Math.sin(entry.emotePhase * (speedAbs < 0.8 ? 18 : 26)) *
              (speedAbs < 0.8 ? 0.004 : 0.007)
            : 0;

        const bodyX = sideOff;
        const bodyY = THREE.MathUtils.lerp(liftY, seatOffsets.saddleOffsetY + liftY, seatBlend);
        const bodyZ = THREE.MathUtils.lerp(backOff, seatOffsets.saddleBackZ + backOff, seatBlend);
        const bodyLeanZ = bikeRide.leanZ * seatBlend - footPlant * 0.045;
        entry.bodyGroup.position.set(bodyX, bodyY, bodyZ);
        entry.bodyGroup.rotation.set(
          (bikeRide.pitchX ?? 0) * 0.65 * seatBlend,
          yawOff,
          bodyLeanZ
        );
        entry.labelSprite.position.y = 2.04;
        syncChatBubble();

        if (entry.rigged) {
          const rigged = entry.rigged;
          if (rigged.activeState !== 'idle') {
            rigged.actions[rigged.activeState]?.fadeOut(0.1);
            rigged.actions.idle?.reset().fadeIn(0.1).play();
            rigged.activeState = 'idle';
          }
          rigged.mixer.update(clampedDt * 0.45);
          const { bones, model } = rigged;

          const grip = seatOffsets.handlebarGrip;
          const steerShiftZ = steer * 0.055;
          const bikeLiftOffsetY = Math.min(0.14, Math.abs(bikeRide.leanZ) * 0.11);

          if (phase === 'LIFTING') {
            if (bones.hips) {
              bones.hips.position.y = rigged.restHipsY - 0.1 - torsoBend * 0.16;
              bones.hips.rotation.set(0.14 + torsoBend * 0.24, 0, -mountSide * torsoBend * 0.08);
            }
            if (bones.spine) {
              bones.spine.rotation.set(0.22 + torsoBend * 0.34, -mountSide * 0.12, 0);
            }
            if (bones.spine1) {
              bones.spine1.rotation.set(0.18 + torsoBend * 0.24, -mountSide * 0.08, 0);
            }
            if (bones.head) {
              bones.head.rotation.set(-0.22 - torsoBend * 0.25, -mountSide * 0.15, 0);
            }
            entry.root.updateMatrixWorld(true);

            // Braced wide stance with knees flexing as rider heaves fallen bike upright
            const kneeFwd = 0.26 + torsoBend * 0.38;
            const shinBack = -0.18 - torsoBend * 0.32;
            aimBoneInModelSpace(model, bones.leftUpLeg, 0.22, -0.92, kneeFwd, 0, 0.35, 0.92, 1);
            aimBoneInModelSpace(model, bones.leftLeg, 0.06, -0.96, shinBack, 0, 0.35, 0.92, 1);
            aimBoneInModelSpace(model, bones.rightUpLeg, -0.22, -0.92, kneeFwd, 0, 0.35, 0.92, 1);
            aimBoneInModelSpace(model, bones.rightLeg, -0.06, -0.96, shinBack, 0, 0.35, 0.92, 1);

            // Both hands track the rising handlebar/frame grips in bike-root space
            const bikePitchX = bikeRide.pitchX ?? 0;
            _ikGrip
              .set(-grip.x * 0.9, grip.y, grip.z)
              .applyAxisAngle(_ikZAxis, bikeRide.leanZ)
              .applyAxisAngle(_ikXAxis, bikePitchX);
            _ikGrip.y = Math.max(0.28, _ikGrip.y + bikeLiftOffsetY);
            entry.root.localToWorld(_ikGrip);
            model.worldToLocal(_ikGrip);
            _ikRestGrip.set(0.24, 0.84, 0.22);
            _ikGrip.lerpVectors(_ikRestGrip, _ikGrip, gripReach);
            solveArmToGripInModelSpace(
              model,
              bones.leftArm,
              bones.leftForeArm,
              bones.leftHand,
              _ikGrip,
              1,
              bones.leftPalm,
              bones.leftFingers,
              gripReach
            );

            _ikGrip
              .set(grip.x * 0.9, grip.y, grip.z)
              .applyAxisAngle(_ikZAxis, bikeRide.leanZ)
              .applyAxisAngle(_ikXAxis, bikePitchX);
            _ikGrip.y = Math.max(0.28, _ikGrip.y + bikeLiftOffsetY);
            entry.root.localToWorld(_ikGrip);
            model.worldToLocal(_ikGrip);
            _ikRestGrip.set(-0.24, 0.84, 0.22);
            _ikGrip.lerpVectors(_ikRestGrip, _ikGrip, gripReach);
            solveArmToGripInModelSpace(
              model,
              bones.rightArm,
              bones.rightForeArm,
              bones.rightHand,
              _ikGrip,
              -1,
              bones.rightPalm,
              bones.rightFingers,
              gripReach
            );
            return;
          }

          if (phase === 'MOUNTING' || phase === 'DISMOUNTING') {
            if (bones.hips) {
              bones.hips.position.y =
                THREE.MathUtils.lerp(rigged.restHipsY - 0.04, rigged.restHipsY - 0.34, seatBlend) +
                legSwingArc * 0.06;
              bones.hips.rotation.set(
                THREE.MathUtils.lerp(0.06, 0.08, seatBlend) + legSwingArc * 0.08,
                0,
                -mountSide * legSwingArc * 0.14
              );
            }
            const pitchTarget = seatOffsets.torsoForwardPitch;
            if (bones.spine) {
              bones.spine.rotation.set(
                THREE.MathUtils.lerp(0.14, pitchTarget * 0.65, seatBlend) + legSwingArc * 0.1,
                0,
                0
              );
            }
            if (bones.spine1) {
              bones.spine1.rotation.set(
                THREE.MathUtils.lerp(0.08, pitchTarget * 0.45, seatBlend),
                0,
                0
              );
            }
            if (bones.head) {
              bones.head.rotation.set(
                THREE.MathUtils.lerp(-0.1, -pitchTarget * 0.7, seatBlend),
                steer * 0.22 * seatBlend,
                -bikeRide.leanZ * 0.35 * seatBlend
              );
            }
            entry.root.updateMatrixWorld(true);

            const spread = seatOffsets.legSpreadX;
            const leftIsStanding = mountSide < 0;
            // Standing leg stays grounded beside the bike then smoothly tucks onto footpeg
            const standUpX = leftIsStanding
              ? THREE.MathUtils.lerp(0.16, spread, seatBlend)
              : THREE.MathUtils.lerp(-0.16, -spread, seatBlend);
            const standUpY = THREE.MathUtils.lerp(-0.96, -0.3, seatBlend);
            const standUpZ = THREE.MathUtils.lerp(0.1, 0.9, seatBlend);
            const standLowX = leftIsStanding ? 0.1 : -0.1;
            const standLowY = THREE.MathUtils.lerp(-0.98, -0.95, seatBlend);
            const standLowZ = THREE.MathUtils.lerp(0.04, -0.22, seatBlend);

            // Outer leg swings wide & high over the saddle driven by legSwingArc
            const swingSign = leftIsStanding ? -1 : 1; // model-space +X is left, -X is right
            const swingUpX =
              swingSign * (THREE.MathUtils.lerp(0.16, spread, seatBlend) + legSwingArc * 0.78);
            const swingUpY = THREE.MathUtils.lerp(-0.92, -0.3, seatBlend) + legSwingArc * 0.56;
            const swingUpZ = THREE.MathUtils.lerp(0.08, 0.9, seatBlend) - legSwingArc * 0.68;
            const swingLowX = swingSign * (0.1 + legSwingArc * 0.22);
            const swingLowY = -0.92 + legSwingArc * 0.14;
            const swingLowZ = THREE.MathUtils.lerp(-0.06, -0.22, seatBlend) - legSwingArc * 0.62;

            if (leftIsStanding) {
              aimBoneInModelSpace(model, bones.leftUpLeg, standUpX, standUpY, standUpZ, 0, 0.35, 0.92, 1);
              aimBoneInModelSpace(model, bones.leftLeg, standLowX, standLowY, standLowZ, 0, 0.35, 0.92, 1);
              aimBoneInModelSpace(model, bones.rightUpLeg, swingUpX, swingUpY, swingUpZ, 0, 0.35, 0.92, 1);
              aimBoneInModelSpace(model, bones.rightLeg, swingLowX, swingLowY, swingLowZ, 0, 0.35, 0.92, 1);
            } else {
              aimBoneInModelSpace(model, bones.leftUpLeg, swingUpX, swingUpY, swingUpZ, 0, 0.35, 0.92, 1);
              aimBoneInModelSpace(model, bones.leftLeg, swingLowX, swingLowY, swingLowZ, 0, 0.35, 0.92, 1);
              aimBoneInModelSpace(model, bones.rightUpLeg, standUpX, standUpY, standUpZ, 0, 0.35, 0.92, 1);
              aimBoneInModelSpace(model, bones.rightLeg, standLowX, standLowY, standLowZ, 0, 0.35, 0.92, 1);
            }

            // Smoothly reach arms onto (or release from) handlebar grips
            const bikePitchX = bikeRide.pitchX ?? 0;
            _ikGrip
              .set(-grip.x, grip.y, grip.z + steerShiftZ)
              .applyAxisAngle(_ikZAxis, bikeRide.leanZ)
              .applyAxisAngle(_ikXAxis, bikePitchX);
            _ikGrip.y = Math.max(0.32, _ikGrip.y + bikeLiftOffsetY);
            entry.root.localToWorld(_ikGrip);
            model.worldToLocal(_ikGrip);
            _ikRestGrip.set(0.28, 0.86, 0.12);
            _ikGrip.lerpVectors(_ikRestGrip, _ikGrip, gripReach);
            solveArmToGripInModelSpace(
              model,
              bones.leftArm,
              bones.leftForeArm,
              bones.leftHand,
              _ikGrip,
              1,
              bones.leftPalm,
              bones.leftFingers,
              gripReach
            );

            _ikGrip
              .set(grip.x, grip.y, grip.z - steerShiftZ)
              .applyAxisAngle(_ikZAxis, bikeRide.leanZ)
              .applyAxisAngle(_ikXAxis, bikePitchX);
            _ikGrip.y = Math.max(0.32, _ikGrip.y + bikeLiftOffsetY);
            entry.root.localToWorld(_ikGrip);
            model.worldToLocal(_ikGrip);
            _ikRestGrip.set(-0.28, 0.86, 0.12);
            _ikGrip.lerpVectors(_ikRestGrip, _ikGrip, gripReach);
            solveArmToGripInModelSpace(
              model,
              bones.rightArm,
              bones.rightForeArm,
              bones.rightHand,
              _ikGrip,
              -1,
              bones.rightPalm,
              bones.rightFingers,
              gripReach
            );
            return;
          }

          // Active RIDING pose: left-foot asphalt plant at dead stop, aero tuck & engine micro-vibe at speed
          const torsoPitch = seatOffsets.torsoForwardPitch + aeroTuck + brakeBrace;
          if (bones.hips) {
            bones.hips.position.y = rigged.restHipsY - 0.34 + engineVibe;
            bones.hips.rotation.set(0.08 + aeroTuck * 0.18, 0, -footPlant * 0.05);
          }
          if (bones.spine) {
            bones.spine.rotation.set(torsoPitch * 0.65, 0, 0);
          }
          if (bones.spine1) {
            bones.spine1.rotation.set(torsoPitch * 0.45, 0, 0);
          }
          if (bones.head) {
            bones.head.rotation.set(
              -torsoPitch * 0.68,
              steer * 0.28,
              -bikeRide.leanZ * 0.38 + footPlant * 0.04
            );
          }
          entry.root.updateMatrixWorld(true);

          const spread = seatOffsets.legSpreadX;
          // Left leg plants cleanly onto the asphalt when stopped (0 km/h) and tucks up onto footpeg as speed rises
          const leftUpX = THREE.MathUtils.lerp(spread, spread + 0.24, footPlant);
          const leftUpY = THREE.MathUtils.lerp(-0.3, -0.82, footPlant);
          const leftUpZ = THREE.MathUtils.lerp(0.9, 0.34, footPlant);
          const leftLowX = THREE.MathUtils.lerp(0.1, 0.12, footPlant);
          const leftLowY = THREE.MathUtils.lerp(-0.95, -0.98, footPlant);
          const leftLowZ = THREE.MathUtils.lerp(-0.22, 0.06, footPlant);
          aimBoneInModelSpace(model, bones.leftUpLeg, leftUpX, leftUpY, leftUpZ, 0, 0.35, 0.92, 1);
          aimBoneInModelSpace(model, bones.leftLeg, leftLowX, leftLowY, leftLowZ, 0, 0.35, 0.92, 1);

          // Right leg stays on rear brake / footpeg with subtle turn lean-out
          const turnKneeOut = Math.max(0, -bikeRide.leanZ) * 0.22;
          aimBoneInModelSpace(
            model,
            bones.rightUpLeg,
            -(spread + turnKneeOut),
            -0.3,
            0.9,
            0,
            0.35,
            0.92,
            1
          );
          aimBoneInModelSpace(model, bones.rightLeg, -0.1, -0.95, -0.22, 0, 0.35, 0.92, 1);

          // Left grip in bike-root space (-X is left, -Z is forward) -> transform into avatar model space
          const bikePitchX = bikeRide.pitchX ?? 0;
          _ikGrip
            .set(-grip.x, grip.y, grip.z + steerShiftZ)
            .applyAxisAngle(_ikZAxis, bikeRide.leanZ)
            .applyAxisAngle(_ikXAxis, bikePitchX);
          entry.root.localToWorld(_ikGrip);
          model.worldToLocal(_ikGrip);
          solveArmToGripInModelSpace(
            model,
            bones.leftArm,
            bones.leftForeArm,
            bones.leftHand,
            _ikGrip,
            1,
            bones.leftPalm,
            bones.leftFingers,
            1
          );

          // Right grip in bike-root space (+X is right, -Z is forward)
          _ikGrip
            .set(grip.x, grip.y, grip.z - steerShiftZ)
            .applyAxisAngle(_ikZAxis, bikeRide.leanZ)
            .applyAxisAngle(_ikXAxis, bikePitchX);
          entry.root.localToWorld(_ikGrip);
          model.worldToLocal(_ikGrip);
          solveArmToGripInModelSpace(
            model,
            bones.rightArm,
            bones.rightForeArm,
            bones.rightHand,
            _ikGrip,
            -1,
            bones.rightPalm,
            bones.rightFingers,
            1
          );
          return;
        }

        const fallback = entry.fallback;
        if (fallback) {
          if (phase === 'LIFTING') {
            fallback.leftArm.rotation.set(-0.65 - torsoBend * 0.55, 0, -0.12);
            fallback.rightArm.rotation.set(-0.65 - torsoBend * 0.55, 0, 0.12);
            fallback.leftLeg.rotation.set(-0.2 - torsoBend * 0.32, 0, 0.14);
            fallback.rightLeg.rotation.set(-0.2 - torsoBend * 0.32, 0, -0.14);
            entry.bodyGroup.rotation.x = 0.28 + torsoBend * 0.45;
          } else if (phase === 'MOUNTING' || phase === 'DISMOUNTING') {
            const armPitch = THREE.MathUtils.lerp(-0.22, -0.92, gripReach);
            fallback.leftArm.rotation.set(armPitch, 0, -0.18 * gripReach);
            fallback.rightArm.rotation.set(armPitch, 0, 0.18 * gripReach);
            const standPitch = THREE.MathUtils.lerp(-0.08, -0.88, seatBlend);
            const swingPitch = THREE.MathUtils.lerp(-0.08, -0.88, seatBlend) - legSwingArc * 0.45;
            if (mountSide < 0) {
              fallback.leftLeg.rotation.set(standPitch, 0, 0.16 * seatBlend);
              fallback.rightLeg.rotation.set(swingPitch, 0, -0.16 * seatBlend - legSwingArc * 0.65);
            } else {
              fallback.leftLeg.rotation.set(swingPitch, 0, 0.16 * seatBlend + legSwingArc * 0.65);
              fallback.rightLeg.rotation.set(standPitch, 0, -0.16 * seatBlend);
            }
            entry.bodyGroup.rotation.x = seatOffsets.torsoForwardPitch * 0.6 * seatBlend;
          } else {
            fallback.leftArm.rotation.set(-0.92 - aeroTuck * 0.22, 0, -0.18);
            fallback.rightArm.rotation.set(-0.92 - aeroTuck * 0.22, 0, 0.18);
            fallback.leftLeg.rotation.set(
              THREE.MathUtils.lerp(-0.88, -0.18, footPlant),
              0,
              0.16 + footPlant * 0.16
            );
            fallback.rightLeg.rotation.set(-0.88, 0, -0.16);
            entry.bodyGroup.rotation.x = (seatOffsets.torsoForwardPitch + aeroTuck) * 0.6;
          }
        }
        return;
      }

      if (entry.bodyGroup.position.x !== 0) {
        entry.bodyGroup.position.x = 0;
      }
      if (entry.bodyGroup.position.z !== 0) {
        entry.bodyGroup.position.z = 0;
      }
      if (entry.bodyGroup.rotation.y !== 0) {
        entry.bodyGroup.rotation.y = 0;
      }

      if (entry.rigged) {
        const rigged = entry.rigged;
        const { activeEmote, b, w } = stepEmoteTransition(entry, clampedDt);
        const t = entry.emotePhase;
        const baseSeatY = isSeated && !entry.seatedPcId ? -0.11 : 0;
        const danceGroove = Math.sin(t * 7.2);
        const danceHalf = Math.sin(t * 3.6);
        const danceBounce = Math.abs(danceGroove);

        const isSleeping = entry.animationState === 'sleeping';
        if (isSleeping) {
          if (rigged.activeState !== 'idle') {
            rigged.actions[rigged.activeState]?.fadeOut(0.12);
            rigged.actions.idle?.reset().fadeIn(0.12).play();
            rigged.activeState = 'idle';
          }
          rigged.mixer.update(clampedDt * 0.25);
          const breath = Math.sin(t * 1.45);
          entry.bodyGroup.position.set(0, 0.11 + breath * 0.008, -0.8);
          entry.bodyGroup.rotation.set(Math.PI / 2, 0, 0);
          const { bones } = rigged;
          if (bones.spine1) bones.spine1.rotation.set(breath * 0.025, 0, 0);
          if (bones.spine2) bones.spine2.rotation.set(breath * 0.02, 0, 0);
          if (bones.head) bones.head.rotation.set(0.06, 0.08, 0.05);
          if (bones.leftArm) bones.leftArm.rotation.set(0.08, 0, -0.14);
          if (bones.rightArm) bones.rightArm.rotation.set(0.08, 0, 0.14);
          return;
        }

        const ragdollActive = Boolean(ragdoll?.active && !isSeated);
        if (ragdollActive && ragdoll) {
          const sp = entry.ragdollSpring;
          sp.activeTime += clampedDt;
          const standUp = THREE.MathUtils.clamp(ragdoll.standUpBlend, 0, 1);
          const sprawl = 1 - standUp;
          const seed = ragdoll.seed ?? 1.7;
          const asym = Math.sin(seed * 2.13) >= 0 ? 1 : -1;
          const velY = ragdoll.velY ?? 0;
          const horizSpeed = Math.hypot(ragdoll.velX ?? 0, ragdoll.velZ ?? 0);
          const jolt = ragdoll.impactJolt ?? 0;

          // Inject crisp physical shock impulses into independent spring channels on hit & each asphalt bounce
          if (jolt > sp.lastJolt + 0.14) {
            const kick = jolt * 11.5;
            sp.spinePitch.v += (ragdoll.airborne ? -0.8 : 0.9) * kick;
            sp.spineTwist.v += asym * 0.75 * kick;
            sp.headPitch.v += (ragdoll.airborne ? -1.1 : 1.2) * kick;
            sp.headRoll.v += -asym * 0.95 * kick;
            sp.leftArmFlail.v += (0.85 + 0.3 * Math.sin(seed)) * kick;
            sp.rightArmFlail.v += -(0.85 + 0.3 * Math.cos(seed)) * kick;
            sp.leftLegFlail.v += -asym * 0.7 * kick;
            sp.rightLegFlail.v += asym * 0.65 * kick;
          }
          sp.lastJolt = jolt;

          const airFlailWave = Math.sin(sp.activeTime * 9.5 + seed);
          const airFlailCos = Math.cos(sp.activeTime * 8.2 + seed * 0.7);
          const slideDrag = THREE.MathUtils.clamp(horizSpeed / 6.5, 0, 1);
          const vertDrag = THREE.MathUtils.clamp(-velY / 6.0, -1, 1);

          const spineP = stepSpring(
            sp.spinePitch,
            ragdoll.airborne ? -0.35 + vertDrag * 0.45 : 0.14 + slideDrag * 0.18,
            ragdoll.airborne ? 24 : 30,
            5.2,
            clampedDt
          );
          const spineT = stepSpring(
            sp.spineTwist,
            ragdoll.airborne ? asym * 0.42 * airFlailWave : asym * 0.22 * (1 - standUp),
            20,
            4.8,
            clampedDt
          );
          const headP = stepSpring(
            sp.headPitch,
            ragdoll.airborne ? -0.42 + vertDrag * 0.55 : -0.26 + slideDrag * 0.2,
            26,
            4.4,
            clampedDt
          );
          const headR = stepSpring(
            sp.headRoll,
            ragdoll.airborne ? asym * 0.45 * airFlailCos : asym * 0.32,
            22,
            4.2,
            clampedDt
          );
          const lArmF = stepSpring(
            sp.leftArmFlail,
            ragdoll.airborne ? 0.65 * airFlailWave + vertDrag * 0.5 : 0.35 * slideDrag,
            18,
            3.8,
            clampedDt
          );
          const rArmF = stepSpring(
            sp.rightArmFlail,
            ragdoll.airborne ? -0.65 * airFlailCos + vertDrag * 0.5 : -0.32 * slideDrag,
            18,
            3.8,
            clampedDt
          );
          const lLegF = stepSpring(
            sp.leftLegFlail,
            ragdoll.airborne ? 0.55 * airFlailCos - vertDrag * 0.35 : 0.18 * slideDrag,
            20,
            4.2,
            clampedDt
          );
          const rLegF = stepSpring(
            sp.rightLegFlail,
            ragdoll.airborne ? -0.55 * airFlailWave - vertDrag * 0.35 : -0.2 * slideDrag,
            20,
            4.2,
            clampedDt
          );

          // Multi-phase GTA get-up choreography: early roll/brace -> arm push-up -> staggered crouch rise -> upright idle blend
          const rollT = THREE.MathUtils.smoothstep(standUp, 0.0, 0.30);
          const pushT = THREE.MathUtils.smoothstep(standUp, 0.25, 0.62);
          const riseT = THREE.MathUtils.smoothstep(standUp, 0.56, 0.90);
          const crouchPeak = Math.sin(
            THREE.MathUtils.clamp((standUp - 0.18) / 0.72, 0, 1) * Math.PI
          );
          const poseW = 1 - THREE.MathUtils.smoothstep(standUp, 0.72, 1.0);

          const liePitch = ragdoll.faceDown ? Math.PI * 0.47 : -Math.PI * 0.47;
          const bodyPitch = ragdoll.airborne
            ? ragdoll.tumblePitch
            : THREE.MathUtils.lerp(
                liePitch,
                0.46 * crouchPeak * (1 - riseT),
                THREE.MathUtils.smoothstep(standUp, 0.06, 0.78)
              );
          const sideRollArc =
            !ragdoll.airborne && !ragdoll.faceDown
              ? asym * 0.55 * Math.sin(rollT * Math.PI) * (1 - pushT * 0.7)
              : 0;
          const bodyRoll = ragdoll.airborne
            ? (ragdoll.tumbleRoll ?? 0.26 * asym)
            : THREE.MathUtils.lerp(
                (ragdoll.tumbleRoll ?? 0.14 * asym) * 0.55 + spineT * 0.16,
                0,
                standUp
              ) + sideRollArc;

          const floorRefY = ragdoll.groundY ?? entry.root.position.y;
          const airHeightNorm = THREE.MathUtils.clamp((entry.root.position.y - floorRefY) / 0.55, 0, 1);
          entry.bodyGroup.position.y = ragdoll.airborne
            ? 0.08 + airHeightNorm * 0.16
            : THREE.MathUtils.lerp(0.1, 0, THREE.MathUtils.smoothstep(standUp, 0.25, 0.96));
          entry.bodyGroup.rotation.x = bodyPitch;
          entry.bodyGroup.rotation.y = THREE.MathUtils.lerp(0, ragdoll.spinAngle, sprawl);
          entry.bodyGroup.rotation.z = bodyRoll;

          if (rigged.activeState !== 'idle') {
            rigged.actions[rigged.activeState]?.fadeOut(0.06);
            rigged.actions.idle?.reset().fadeIn(0.06).play();
            rigged.activeState = 'idle';
          }
          // Pause mixer during sprawl so idle doesn't stiffen limbs, then blend breathing smoothly during rise
          if (standUp > 0.35) {
            rigged.mixer.update(clampedDt * THREE.MathUtils.smoothstep(standUp, 0.40, 0.95));
          }

          const { bones, model } = rigged;
          if (bones.hips) {
            bones.hips.position.set(
              0,
              rigged.restHipsY - crouchPeak * 0.26 * (1 - riseT * 0.65),
              0
            );
            bones.hips.rotation.set(spineP * 0.22 * sprawl, spineT * 0.32 * sprawl, headR * 0.12 * sprawl);
          }
          if (bones.spine) {
            bones.spine.rotation.set(
              (spineP * 0.55 + crouchPeak * 0.38) * poseW,
              spineT * 0.45 * sprawl,
              spineT * 0.22 * sprawl
            );
          }
          if (bones.spine1) {
            bones.spine1.rotation.set(
              (spineP * 0.38 + crouchPeak * 0.22) * poseW,
              spineT * 0.35 * sprawl,
              -headR * 0.16 * sprawl
            );
          }
          if (bones.spine2) {
            bones.spine2.rotation.set(spineP * 0.24 * sprawl, spineT * 0.25 * sprawl, 0);
          }
          if (bones.neck) {
            bones.neck.rotation.set(headP * 0.4 * sprawl, headR * 0.3 * sprawl, headR * 0.25 * sprawl);
          }
          if (bones.head) {
            bones.head.rotation.set(headP * 0.65 * sprawl, headR * 0.55 * sprawl, headR * 0.35 * sprawl);
          }
          if (bones.leftHand) {
            bones.leftHand.rotation.set(0.35 * lArmF * sprawl, 0, 0.25 * sprawl);
          }
          if (bones.rightHand) {
            bones.rightHand.rotation.set(0.35 * rArmF * sprawl, 0, -0.25 * sprawl);
          }
          if (bones.leftFoot) {
            bones.leftFoot.rotation.set((0.45 + 0.25 * lLegF) * sprawl, 0, 0);
          }
          if (bones.rightFoot) {
            bones.rightFoot.rotation.set((0.45 + 0.25 * rLegF) * sprawl, 0, 0);
          }

          model.updateMatrixWorld(true);
          // faceDown-aware dynamic limb kinematics: splayed above asphalt during sprawl -> arm push-up & staggered knee tuck -> upright
          const upZ = ragdoll.faceDown ? -1 : 1;
          const braceWeight = THREE.MathUtils.clamp(rollT * 0.75 + pushT * 0.9, 0, 1) * (1 - riseT * 0.85);
          const armBraceFwd = braceWeight * 0.82;
          const armBraceDown = -braceWeight * 0.52;
          const legCrouchFwd = crouchPeak * 0.68 * (1 - riseT * 0.75);
          const legUpZ = THREE.MathUtils.lerp(upZ * 0.22, 0.42, braceWeight);

          aimBoneInModelSpace(
            model,
            bones.leftUpLeg,
            0.22 + 0.14 * lLegF * (1 - braceWeight * 0.6),
            -0.88 + 0.16 * lLegF * (1 - riseT),
            legUpZ + 0.32 * lLegF * (1 - braceWeight * 0.6) + legCrouchFwd * 1.05,
            0,
            0.3,
            0.95,
            poseW
          );
          aimBoneInModelSpace(
            model,
            bones.leftLeg,
            0.12 + 0.1 * lLegF * (1 - braceWeight * 0.6),
            -0.88,
            upZ * 0.12 - 0.32 * Math.abs(lLegF) * (1 - braceWeight * 0.6) - legCrouchFwd * 0.95,
            0,
            0.3,
            0.95,
            poseW
          );
          aimBoneInModelSpace(
            model,
            bones.rightUpLeg,
            -0.2 + 0.14 * rLegF * (1 - braceWeight * 0.6),
            -0.9 + 0.14 * rLegF * (1 - riseT),
            legUpZ * 0.85 + 0.32 * rLegF * (1 - braceWeight * 0.6) + legCrouchFwd * 0.72,
            0,
            0.3,
            0.95,
            poseW
          );
          aimBoneInModelSpace(
            model,
            bones.rightLeg,
            -0.12 + 0.1 * rLegF * (1 - braceWeight * 0.6),
            -0.92,
            upZ * 0.12 - 0.28 * Math.abs(rLegF) * (1 - braceWeight * 0.6) - legCrouchFwd * 0.8,
            0,
            0.3,
            0.95,
            poseW
          );
          aimBoneInModelSpace(
            model,
            bones.leftArm,
            0.84 - armBraceFwd * 0.45,
            -0.06 + 0.42 * lArmF * (1 - braceWeight * 0.5) + armBraceDown,
            upZ * 0.24 * (1 - braceWeight) + 0.4 * lArmF * (1 - braceWeight * 0.5) + armBraceFwd,
            -0.3,
            0.5,
            0.8,
            poseW
          );
          aimBoneInModelSpace(
            model,
            bones.leftForeArm,
            0.6 - armBraceFwd * 0.3,
            0.22 + 0.4 * lArmF * (1 - braceWeight * 0.5) + armBraceDown * 0.55,
            upZ * 0.28 * (1 - braceWeight) + 0.32 * Math.abs(lArmF) * (1 - braceWeight * 0.5) + armBraceFwd * 0.45,
            -0.4,
            0.5,
            0.7,
            poseW
          );
          aimBoneInModelSpace(
            model,
            bones.rightArm,
            -0.82 + armBraceFwd * 0.45,
            -0.12 + 0.42 * rArmF * (1 - braceWeight * 0.5) + armBraceDown,
            upZ * 0.24 * (1 - braceWeight) + 0.4 * rArmF * (1 - braceWeight * 0.5) + armBraceFwd,
            0.3,
            0.5,
            0.8,
            poseW
          );
          aimBoneInModelSpace(
            model,
            bones.rightForeArm,
            -0.56 + armBraceFwd * 0.3,
            0.14 + 0.4 * rArmF * (1 - braceWeight * 0.5) + armBraceDown * 0.55,
            upZ * 0.28 * (1 - braceWeight) + 0.32 * Math.abs(rArmF) * (1 - braceWeight * 0.5) + armBraceFwd * 0.45,
            0.4,
            0.5,
            0.7,
            poseW
          );

          // Real-time anatomical ground-plane clearance clamp: prevents head, spine, arms, hands, knees, or feet clipping road/ground
          entry.root.updateMatrixWorld(true);
          const boneSpecs: ReadonlyArray<[THREE.Object3D | null | undefined, number]> = [
            [bones.hips, 0.14],
            [bones.spine, 0.13],
            [bones.spine1, 0.13],
            [bones.spine2, 0.14],
            [bones.neck, 0.09],
            [bones.head, 0.14],
            [bones.leftArm, 0.08],
            [bones.rightArm, 0.08],
            [bones.leftForeArm, 0.065],
            [bones.rightForeArm, 0.065],
            [bones.leftHand, 0.06],
            [bones.rightHand, 0.06],
            [bones.leftUpLeg, 0.095],
            [bones.rightUpLeg, 0.095],
            [bones.leftLeg, 0.075],
            [bones.rightLeg, 0.075],
            [bones.leftFoot, 0.075],
            [bones.rightFoot, 0.075],
          ];
          let minClearanceY = Infinity;
          for (let bi = 0; bi < boneSpecs.length; bi += 1) {
            const [bone, radius] = boneSpecs[bi];
            if (!bone) continue;
            bone.getWorldPosition(_ragdollJointPos);
            const clearanceY = _ragdollJointPos.y - radius;
            if (clearanceY < minClearanceY) {
              minClearanceY = clearanceY;
            }
          }
          const floorY = floorRefY + 0.005;
          if (Number.isFinite(minClearanceY)) {
            if (!ragdoll.airborne) {
              // Two-way ground snap when lying/rising on asphalt so body never floats above ground
              entry.bodyGroup.position.y += floorY - minClearanceY;
              entry.bodyGroup.updateMatrixWorld(true);
            } else if (minClearanceY < floorY) {
              entry.bodyGroup.position.y += floorY - minClearanceY;
              entry.bodyGroup.updateMatrixWorld(true);
            }
          }
          return;
        }
        if (entry.ragdollSpring.activeTime > 0) {
          resetRagdollSpringState(entry.ragdollSpring);
        }

        entry.bodyGroup.position.y = baseSeatY;
        entry.bodyGroup.rotation.x = 0;
        entry.bodyGroup.rotation.z =
          activeEmote === 'DANCE'
            ? danceHalf * 0.045 * w
            : activeEmote === 'WAVE'
              ? Math.sin(t * 4.25) * 0.028 * w
              : 0;
        entry.bodyGroup.rotation.y = activeEmote === 'DANCE' ? danceHalf * 0.14 * w : 0;

        entry.labelSprite.position.y =
          isSeated
            ? entry.seatedPcId
              ? 1.54
              : 1.44
            : activeEmote === 'SIT_CHILL'
              ? THREE.MathUtils.lerp(1.98, 1.18, w)
              : 1.98 + (activeEmote === 'DANCE' ? danceBounce * 0.04 * w : 0);
        syncChatBubble();

        const horizDist = entry.stanceTable ? 0 : Math.hypot(
          entry.targetPos.x - entry.root.position.x,
          entry.targetPos.z - entry.root.position.z
        );
        const airborneJumpActive = isAirborne && !isSeated && !(activeEmote && w > 0.02);
        const effectiveState: AnimationState = airborneJumpActive
          ? 'idle'
          : entry.animationState === 'idle' && horizDist > 0.1
            ? 'walk'
            : entry.animationState;

        if (rigged.activeState !== effectiveState) {
          const fadeDur = airborneJumpActive ? 0.08 : 0.16;
          rigged.actions[rigged.activeState]?.fadeOut(fadeDur);
          rigged.actions[effectiveState]?.reset().fadeIn(fadeDur).play();
          rigged.activeState = effectiveState;
        }
        rigged.mixer.update(airborneJumpActive ? clampedDt * 0.15 : clampedDt);

        // Apply calibrated model-space bone poses on top of the active clip for emotes with smooth entry/exit process
        // Model space: +X = avatar left, +Y = up, +Z = forward (works identically on male & female RPM rigs)
        if (activeEmote && w > 0.002) {
          const { bones, model } = rigged;
          // Refresh world matrices ONCE after mixer update (instead of per-bone inside aimBoneInModelSpace)
          model.updateMatrixWorld(true);
          if (activeEmote === 'RAISE_HAND') {
            const sway = Math.sin(t * 3.6) * 0.045 * w;
            const liftArc = Math.sin(w * Math.PI) * 0.32;
            if (bones.spine1) {
              bones.spine1.rotation.x = THREE.MathUtils.lerp(bones.spine1.rotation.x, -0.04, w);
            }
            if (bones.head) {
              bones.head.rotation.x = THREE.MathUtils.lerp(bones.head.rotation.x, -0.05, w);
              bones.head.rotation.y = THREE.MathUtils.lerp(
                bones.head.rotation.y,
                Math.sin(t * 2.0) * 0.12,
                w
              );
            }
            aimBoneInModelSpace(model, bones.rightArm, -0.18 + sway * 0.4, 0.94, 0.28 + liftArc * 0.5, 0, 0, 1, w);
            aimBoneInModelSpace(model, bones.rightForeArm, -0.06 + sway, 0.97, 0.22 + liftArc, 0, 0, 1, w);
            aimBoneInModelSpace(model, bones.rightHand, -0.04 + sway * 1.2, 0.98, 0.18 + liftArc * 0.6, 0, 0, 1, w);
          } else if (activeEmote === 'WAVE') {
            const wArm = THREE.MathUtils.smoothstep(b, 0, 0.72);
            const wFore = THREE.MathUtils.smoothstep(b, 0.18, 1.0);
            const waveSwing = Math.sin(t * 8.5) * wFore;
            if (bones.spine) {
              bones.spine.rotation.z = THREE.MathUtils.lerp(
                bones.spine.rotation.z,
                0.04 + Math.sin(t * 4.25) * 0.03 * wFore,
                w
              );
              bones.spine.updateMatrixWorld(true);
            }
            if (bones.head) {
              bones.head.rotation.z = THREE.MathUtils.lerp(
                bones.head.rotation.z,
                -0.07 + Math.sin(t * 4.25) * 0.06 * wFore,
                w
              );
              bones.head.rotation.y = THREE.MathUtils.lerp(bones.head.rotation.y, 0.06, w);
            }
            aimBoneInModelSpace(model, bones.rightArm, -0.78, 0.48, 0.38, 0, 0, 1, wArm);
            aimBoneInModelSpace(
              model,
              bones.rightForeArm,
              -0.28 + waveSwing * 0.42,
              0.88,
              0.3,
              0,
              0,
              1,
              wFore
            );
            aimBoneInModelSpace(
              model,
              bones.rightHand,
              -0.24 + waveSwing * 0.56,
              0.86,
              0.26,
              0,
              0,
              1,
              wFore
            );
          } else if (activeEmote === 'DANCE') {
            if (!isSeated && bones.hips) {
              // Subtle rhythmic knee-bend bounce keeping feet planted near floor
              const kneeDip = (1 - danceBounce) * 0.075;
              bones.hips.position.y = THREE.MathUtils.lerp(
                bones.hips.position.y,
                rigged.restHipsY - kneeDip,
                w
              );
              bones.hips.rotation.y = THREE.MathUtils.lerp(bones.hips.rotation.y, danceHalf * 0.18, w);
              bones.hips.updateMatrixWorld(true);
              // Gently flex knees in sync with hip dip
              aimBoneInModelSpace(
                model,
                bones.leftUpLeg,
                0.1 + danceHalf * 0.05,
                -0.96,
                0.22 * (1 - danceBounce) + 0.04,
                0,
                0.2,
                1,
                w
              );
              aimBoneInModelSpace(
                model,
                bones.leftLeg,
                0.04,
                -0.98,
                -0.24 * (1 - danceBounce),
                0,
                0.1,
                1,
                w
              );
              aimBoneInModelSpace(
                model,
                bones.rightUpLeg,
                -0.1 + danceHalf * 0.05,
                -0.96,
                0.22 * (1 - danceBounce) + 0.04,
                0,
                0.2,
                1,
                w
              );
              aimBoneInModelSpace(
                model,
                bones.rightLeg,
                -0.04,
                -0.98,
                -0.24 * (1 - danceBounce),
                0,
                0.1,
                1,
                w
              );
            }
            if (bones.spine) {
              bones.spine.rotation.y = THREE.MathUtils.lerp(bones.spine.rotation.y, danceHalf * 0.22, w);
              bones.spine.rotation.z = THREE.MathUtils.lerp(bones.spine.rotation.z, danceHalf * 0.08, w);
            }
            if (bones.spine1) {
              bones.spine1.rotation.x = THREE.MathUtils.lerp(
                bones.spine1.rotation.x,
                0.06 + (1 - danceBounce) * 0.06,
                w
              );
            }
            bones.spine?.updateMatrixWorld(true);
            if (bones.head) {
              bones.head.rotation.x = THREE.MathUtils.lerp(bones.head.rotation.x, 0.09 * danceBounce, w);
              bones.head.rotation.y = THREE.MathUtils.lerp(bones.head.rotation.y, -danceHalf * 0.15, w);
            }
            // Rhythmic alternating arms bent cleanly in front of chest
            aimBoneInModelSpace(
              model,
              bones.leftArm,
              0.58,
              -0.58 + danceGroove * 0.22,
              0.54,
              -0.5,
              0.5,
              0.7,
              w
            );
            aimBoneInModelSpace(
              model,
              bones.leftForeArm,
              -0.22 + danceHalf * 0.22,
              0.52 + danceGroove * 0.44,
              0.72,
              -0.6,
              0.4,
              0.6,
              w
            );
            aimBoneInModelSpace(
              model,
              bones.leftHand,
              -0.18 + danceHalf * 0.28,
              0.6 + danceGroove * 0.48,
              0.66,
              -0.6,
              0.5,
              0.5,
              w
            );
            aimBoneInModelSpace(
              model,
              bones.rightArm,
              -0.58,
              -0.58 - danceGroove * 0.22,
              0.54,
              0.5,
              0.5,
              0.7,
              w
            );
            aimBoneInModelSpace(
              model,
              bones.rightForeArm,
              0.22 + danceHalf * 0.22,
              0.52 - danceGroove * 0.44,
              0.72,
              0.6,
              0.4,
              0.6,
              w
            );
            aimBoneInModelSpace(
              model,
              bones.rightHand,
              0.18 + danceHalf * 0.28,
              0.6 - danceGroove * 0.48,
              0.66,
              0.6,
              0.5,
              0.5,
              w
            );
          } else if (activeEmote === 'SIT_CHILL') {
            if (!isSeated) {
              // 2-stage grounded floor sit (lesehan) process: crouch balance arc -> smooth settle -> reverse stand-up
              const crouchArc = Math.sin(w * Math.PI);
              if (bones.hips) {
                bones.hips.position.y = THREE.MathUtils.lerp(bones.hips.position.y, 0.2, w);
                bones.hips.rotation.set(
                  THREE.MathUtils.lerp(bones.hips.rotation.x, 0, w),
                  THREE.MathUtils.lerp(bones.hips.rotation.y, 0, w),
                  THREE.MathUtils.lerp(bones.hips.rotation.z, 0, w)
                );
              }
              if (bones.spine) {
                bones.spine.rotation.x = THREE.MathUtils.lerp(
                  bones.spine.rotation.x,
                  -0.04 + crouchArc * 0.28,
                  Math.max(w, crouchArc * 0.6)
                );
                bones.spine.rotation.z = THREE.MathUtils.lerp(
                  bones.spine.rotation.z,
                  Math.sin(t * 1.4) * 0.02,
                  w
                );
              }
              if (bones.spine1) {
                bones.spine1.rotation.x = THREE.MathUtils.lerp(
                  bones.spine1.rotation.x,
                  -0.04 + crouchArc * 0.14,
                  Math.max(w, crouchArc * 0.5)
                );
              }
              bones.hips?.updateMatrixWorld(true);
              if (bones.head) {
                bones.head.rotation.x = THREE.MathUtils.lerp(bones.head.rotation.x, -0.14, w);
                bones.head.rotation.y = THREE.MathUtils.lerp(
                  bones.head.rotation.y,
                  Math.sin(t * 1.1) * 0.16,
                  w
                );
              }
              aimBoneInModelSpace(model, bones.leftUpLeg, 0.44, -0.1, 0.89, 0.18, 0.97, 0.12, w);
              aimBoneInModelSpace(model, bones.leftLeg, -0.32, -0.34, 0.88, 0.12, 0.94, 0.32, w);
              aimBoneInModelSpace(model, bones.leftFoot, -0.22, -0.16, 0.96, 0, 1, 0, w);
              aimBoneInModelSpace(model, bones.rightUpLeg, -0.44, -0.1, 0.89, -0.18, 0.97, 0.12, w);
              aimBoneInModelSpace(model, bones.rightLeg, 0.32, -0.34, 0.88, -0.12, 0.94, 0.32, w);
              aimBoneInModelSpace(model, bones.rightFoot, 0.22, -0.16, 0.96, 0, 1, 0, w);
              // Arms reach slightly forward for balance while lowering/standing, then rest naturally on thighs
              const armFwdBalance = crouchArc * 0.22;
              aimBoneInModelSpace(model, bones.leftArm, 0.32, -0.78, 0.54 + armFwdBalance, -0.5, 0.3, 0.8, w);
              aimBoneInModelSpace(model, bones.leftForeArm, -0.06, -0.42, 0.9, -0.4, 0.7, 0.5, w);
              aimBoneInModelSpace(model, bones.rightArm, -0.32, -0.78, 0.54 + armFwdBalance, 0.5, 0.3, 0.8, w);
              aimBoneInModelSpace(model, bones.rightForeArm, 0.06, -0.42, 0.9, 0.4, 0.7, 0.5, w);
            } else {
              // Already seated on chair/stool: relaxed lean-back with hands resting on lap
              if (bones.spine) {
                bones.spine.rotation.x = THREE.MathUtils.lerp(bones.spine.rotation.x, -0.12, w);
                bones.spine.rotation.z = THREE.MathUtils.lerp(
                  bones.spine.rotation.z,
                  Math.sin(t * 1.4) * 0.025,
                  w
                );
                bones.spine.updateMatrixWorld(true);
              }
              if (bones.head) {
                bones.head.rotation.y = THREE.MathUtils.lerp(
                  bones.head.rotation.y,
                  Math.sin(t * 1.2) * 0.16,
                  w
                );
              }
              aimBoneInModelSpace(model, bones.leftArm, 0.28, -0.82, 0.48, -0.5, 0.2, 0.8, w);
              aimBoneInModelSpace(model, bones.leftForeArm, -0.18, -0.35, 0.92, -0.4, 0.8, 0.4, w);
              aimBoneInModelSpace(model, bones.rightArm, -0.28, -0.82, 0.48, 0.5, 0.2, 0.8, w);
              aimBoneInModelSpace(model, bones.rightForeArm, 0.18, -0.35, 0.92, 0.4, 0.8, 0.4, w);
            }
          }
        } else if (!isSeated && (isAirborne || jumpPrep > 0.02 || jumpLanding > 0.02)) {
          // Realistic 5-phase human athletic jump kinematics with zero mid-air sprint torso/hip wobble
          const { bones, model } = rigged;
          const isLocomoting =
            entry.animationState === 'walk' || entry.animationState === 'sprint';

          if (isAirborne) {
            const rise = THREE.MathUtils.clamp(verticalVelocity / 5.0, -1, 1);
            const ascendT = THREE.MathUtils.clamp(rise, 0, 1);
            const fallT = THREE.MathUtils.clamp(-rise, 0, 1);
            const apexT = 1 - Math.abs(rise);
            const stride = THREE.MathUtils.clamp(airSpeed, 0, 1);

            if (bones.hips) {
              // Anchor pelvis centered & zero out running sway/twist in mid-air
              bones.hips.position.set(0, rigged.restHipsY + apexT * 0.04, 0);
              bones.hips.rotation.set(0, 0, 0);
            }
            if (bones.spine) {
              bones.spine.rotation.set(
                0.06 + fallT * 0.12 - ascendT * 0.05 + stride * 0.05,
                0,
                0
              );
            }
            if (bones.spine1) {
              bones.spine1.rotation.set(0.03 + fallT * 0.06, 0, 0);
            }
            if (bones.spine2) {
              bones.spine2.rotation.set(0, 0, 0);
            }
            if (bones.neck) {
              bones.neck.rotation.set(0, 0, 0);
            }
            if (bones.head) {
              bones.head.rotation.set(fallT * 0.08 - ascendT * 0.04, 0, 0);
            }
            model.updateMatrixWorld(true);

            // Lead leg (Left): drives high forward on launch, tucks at apex, reaches forward-down for touchdown
            const lThighZ = 0.56 * ascendT + 0.52 * apexT + 0.28 * fallT + stride * 0.18;
            const lThighY = -(0.68 * ascendT + 0.72 * apexT + 0.92 * fallT);
            const lShinZ = -(0.62 * ascendT + 0.56 * apexT + 0.24 * fallT);
            const lShinY = -(0.72 * ascendT + 0.78 * apexT + 0.94 * fallT);

            // Trail leg (Right): pushes off straight behind during launch, tucks slightly at apex, reaches down for landing
            const rThighZ = -0.22 * ascendT + 0.34 * apexT + 0.16 * fallT - stride * 0.16;
            const rThighY = -(0.94 * ascendT + 0.84 * apexT + 0.96 * fallT);
            const rShinZ = -(0.28 * ascendT + 0.48 * apexT + 0.22 * fallT);
            const rShinY = -(0.92 * ascendT + 0.82 * apexT + 0.95 * fallT);

            aimBoneInModelSpace(model, bones.leftUpLeg, 0.11, lThighY, lThighZ, 0, 0.35, 0.94, 1.0);
            aimBoneInModelSpace(model, bones.leftLeg, 0.05, lShinY, lShinZ, 0, 0.35, 0.94, 1.0);
            aimBoneInModelSpace(model, bones.rightUpLeg, -0.11, rThighY, rThighZ, 0, 0.3, 0.95, 1.0);
            aimBoneInModelSpace(model, bones.rightLeg, -0.05, rShinY, rShinZ, 0, 0.3, 0.95, 1.0);

            // Dynamic balance arms: thrust up-forward on takeoff, open out at apex & falling to stabilize
            const armOut = 0.38 + apexT * 0.24 + fallT * 0.3;
            const armY = -0.22 * ascendT - 0.36 * apexT - 0.18 * fallT;
            const armFwd = 0.62 * ascendT + 0.44 * apexT + 0.38 * fallT;
            aimBoneInModelSpace(model, bones.leftArm, armOut, armY, armFwd, -0.4, 0.45, 0.78, 1.0);
            aimBoneInModelSpace(model, bones.leftForeArm, 0.12, 0.42 * ascendT + 0.28 * fallT, 0.86, -0.5, 0.5, 0.7, 1.0);
            aimBoneInModelSpace(model, bones.rightArm, -armOut, armY, armFwd, 0.4, 0.45, 0.78, 1.0);
            aimBoneInModelSpace(model, bones.rightForeArm, -0.12, 0.42 * ascendT + 0.28 * fallT, 0.86, 0.5, 0.5, 0.7, 1.0);
          } else if (jumpPrep > 0.02) {
            const w = THREE.MathUtils.clamp(jumpPrep, 0, 1);
            if (isLocomoting) {
              // Subtle mid-stride compression so push-off stays fluid without fighting running leg cycle
              if (bones.hips) {
                bones.hips.position.y = Math.min(bones.hips.position.y, rigged.restHipsY - 0.045 * w);
              }
              if (bones.spine) {
                bones.spine.rotation.x += 0.08 * w;
              }
            } else {
              // Crisp standing crouch anticipation just before pushing off the ground
              model.updateMatrixWorld(true);
              if (bones.hips) {
                bones.hips.position.y = rigged.restHipsY - 0.1 * w;
                bones.hips.rotation.z = 0;
              }
              if (bones.spine) {
                bones.spine.rotation.x += 0.2 * w;
                bones.spine.updateMatrixWorld(true);
              }
              aimBoneInModelSpace(model, bones.leftUpLeg, 0.1, -0.82, 0.56, 0, 0.35, 0.94, w * 0.85);
              aimBoneInModelSpace(model, bones.leftLeg, 0.04, -0.84, -0.52, 0, 0.35, 0.94, w * 0.85);
              aimBoneInModelSpace(model, bones.rightUpLeg, -0.1, -0.82, 0.56, 0, 0.35, 0.94, w * 0.85);
              aimBoneInModelSpace(model, bones.rightLeg, -0.04, -0.84, -0.52, 0, 0.35, 0.94, w * 0.85);
              aimBoneInModelSpace(model, bones.leftArm, 0.26, -0.78, -0.42, -0.4, 0.3, 0.85, w * 0.8);
              aimBoneInModelSpace(model, bones.rightArm, -0.26, -0.78, -0.42, 0.4, 0.3, 0.85, w * 0.8);
            }
          } else if (jumpLanding > 0.02) {
            const w = THREE.MathUtils.clamp(jumpLanding, 0, 1);
            if (isLocomoting) {
              // Damped running-stride landing cushion so touchdown blends smoothly back into sprint
              if (bones.hips) {
                bones.hips.position.y = Math.min(bones.hips.position.y, rigged.restHipsY - 0.075 * w);
              }
              if (bones.spine) {
                bones.spine.rotation.x += 0.1 * w;
              }
            } else {
              // Stationary two-foot landing shock absorption
              model.updateMatrixWorld(true);
              if (bones.hips) {
                bones.hips.position.y = rigged.restHipsY - 0.14 * w;
                bones.hips.rotation.z = 0;
              }
              if (bones.spine) {
                bones.spine.rotation.x += 0.22 * w;
                bones.spine.updateMatrixWorld(true);
              }
              aimBoneInModelSpace(model, bones.leftUpLeg, 0.12, -0.76, 0.64, 0, 0.35, 0.94, w * 0.9);
              aimBoneInModelSpace(model, bones.leftLeg, 0.05, -0.78, -0.6, 0, 0.35, 0.94, w * 0.9);
              aimBoneInModelSpace(model, bones.rightUpLeg, -0.12, -0.76, 0.64, 0, 0.35, 0.94, w * 0.9);
              aimBoneInModelSpace(model, bones.rightLeg, -0.05, -0.78, -0.6, 0, 0.35, 0.94, w * 0.9);
              aimBoneInModelSpace(model, bones.leftArm, 0.44, -0.62, 0.54, -0.4, 0.4, 0.82, w * 0.82);
              aimBoneInModelSpace(model, bones.leftForeArm, 0.12, -0.15, 0.92, -0.4, 0.5, 0.75, w * 0.82);
              aimBoneInModelSpace(model, bones.rightArm, -0.44, -0.62, 0.54, 0.4, 0.4, 0.82, w * 0.82);
              aimBoneInModelSpace(model, bones.rightForeArm, -0.12, -0.15, 0.92, 0.4, 0.5, 0.75, w * 0.82);
            }
          }
        }

        // Procedural melee punch & hit-recoil overlay on top of rigged RPM skeleton
        if (punch?.active && !isSeated) {
          const { bones, model } = rigged;
          const p = THREE.MathUtils.clamp(punch.progress, 0, 1);
          const strike =
            p < 0.34
              ? THREE.MathUtils.smoothstep(p, 0, 0.34)
              : 1 - THREE.MathUtils.smoothstep(p, 0.34, 1);
          const guardW = THREE.MathUtils.smoothstep(p, 0, 0.14) * (1 - THREE.MathUtils.smoothstep(p, 0.82, 1));
          model.updateMatrixWorld(true);
          if (punch.combo === 0) {
            // Left Jab
            if (bones.spine1) bones.spine1.rotation.y = THREE.MathUtils.lerp(bones.spine1.rotation.y, -0.34 * strike, 0.9);
            bones.spine1?.updateMatrixWorld(true);
            aimBoneInModelSpace(model, bones.leftArm, 0.12 * (1 - strike), 0.12 * strike, 0.96, 0, 1, 0, Math.max(guardW * 0.7, strike));
            aimBoneInModelSpace(model, bones.leftForeArm, 0.04, 0.14 * strike, 0.98, 0, 1, 0, Math.max(guardW * 0.7, strike));
            aimBoneInModelSpace(model, bones.rightArm, -0.36, -0.35, 0.72, 0.4, 0.5, 0.6, guardW * 0.8);
            aimBoneInModelSpace(model, bones.rightForeArm, 0.18, 0.55, 0.72, 0.4, 0.5, 0.6, guardW * 0.8);
          } else if (punch.combo === 1) {
            // Right Cross
            if (bones.spine1) bones.spine1.rotation.y = THREE.MathUtils.lerp(bones.spine1.rotation.y, 0.38 * strike, 0.9);
            bones.spine1?.updateMatrixWorld(true);
            aimBoneInModelSpace(model, bones.rightArm, -0.1 * (1 - strike), 0.14 * strike, 0.97, 0, 1, 0, Math.max(guardW * 0.7, strike));
            aimBoneInModelSpace(model, bones.rightForeArm, -0.04, 0.16 * strike, 0.98, 0, 1, 0, Math.max(guardW * 0.7, strike));
            aimBoneInModelSpace(model, bones.leftArm, 0.36, -0.35, 0.72, -0.4, 0.5, 0.6, guardW * 0.8);
            aimBoneInModelSpace(model, bones.leftForeArm, -0.18, 0.55, 0.72, -0.4, 0.5, 0.6, guardW * 0.8);
          } else {
            // Combo 2: Heavy Right Hook
            if (bones.spine1) {
              bones.spine1.rotation.y = THREE.MathUtils.lerp(bones.spine1.rotation.y, 0.52 * strike, 0.92);
              bones.spine1.rotation.x = THREE.MathUtils.lerp(bones.spine1.rotation.x, 0.12 * strike, 0.8);
            }
            bones.spine1?.updateMatrixWorld(true);
            aimBoneInModelSpace(model, bones.rightArm, -0.68 + strike * 0.86, 0.16 * strike, 0.62 + strike * 0.35, 0, 1, 0, Math.max(guardW * 0.75, strike));
            aimBoneInModelSpace(model, bones.rightForeArm, 0.45 * strike, 0.14, 0.85, 0, 1, 0, Math.max(guardW * 0.75, strike));
            aimBoneInModelSpace(model, bones.leftArm, 0.4, -0.32, 0.68, -0.4, 0.5, 0.6, guardW * 0.85);
            aimBoneInModelSpace(model, bones.leftForeArm, -0.2, 0.55, 0.7, -0.4, 0.5, 0.6, guardW * 0.85);
          }
        }
        if (hitRecoil > 0.02 && !isSeated) {
          const { bones } = rigged;
          const flinch = Math.sin(THREE.MathUtils.clamp(hitRecoil, 0, 1) * Math.PI);
          if (bones.spine1) bones.spine1.rotation.x -= 0.28 * flinch;
          if (bones.head) {
            bones.head.rotation.x -= 0.36 * flinch;
            bones.head.rotation.z += 0.22 * flinch;
          }
        }
        return;
      }

      const fallback = entry.fallback;
      if (!fallback) return;

      const { activeEmote, w } = stepEmoteTransition(entry, clampedDt);
      const t = entry.emotePhase;
      const targetBodyY = isSeated ? -0.26 : activeEmote === 'SIT_CHILL' ? -0.5 * w : 0;
      entry.bodyGroup.position.y += (targetBodyY - entry.bodyGroup.position.y) * alpha;
      entry.labelSprite.position.y = isSeated
        ? 1.48
        : activeEmote === 'SIT_CHILL'
          ? THREE.MathUtils.lerp(1.76, 1.24, w)
          : 1.76;
      syncChatBubble();

      fallback.leftArm.rotation.z *= 1 - alpha;
      fallback.rightArm.rotation.z *= 1 - alpha;
      entry.bodyGroup.rotation.z *= 1 - alpha;
      entry.bodyGroup.rotation.y *= 1 - alpha;

      // Fallback rig faces -Z, so +X rotation swings downward limbs forward (-Z) and up (+Y)
      if (entry.animationState === 'sleeping') {
        entry.animPhase += clampedDt * 1.45;
        const breath = Math.sin(entry.animPhase);
        entry.bodyGroup.position.set(0, 0.11 + breath * 0.008, -0.8);
        entry.bodyGroup.rotation.set(Math.PI / 2, 0, 0);
        fallback.leftArm.rotation.set(0.08, 0, -0.12);
        fallback.rightArm.rotation.set(0.08, 0, 0.12);
        fallback.leftLeg.rotation.set(0.04, 0, 0.04);
        fallback.rightLeg.rotation.set(0.04, 0, -0.04);
      } else if (ragdoll?.active && !isSeated) {
        const sp = entry.ragdollSpring;
        sp.activeTime += clampedDt;
        const standUp = THREE.MathUtils.clamp(ragdoll.standUpBlend, 0, 1);
        const sprawl = 1 - standUp;
        const seed = ragdoll.seed ?? 1.7;
        const jolt = ragdoll.impactJolt ?? 0;
        if (jolt > sp.lastJolt + 0.14) {
          sp.leftArmFlail.v += jolt * 10;
          sp.rightArmFlail.v -= jolt * 10;
          sp.leftLegFlail.v += jolt * 7;
          sp.rightLegFlail.v -= jolt * 7;
        }
        sp.lastJolt = jolt;
        const flailL = stepSpring(
          sp.leftArmFlail,
          ragdoll.airborne ? Math.sin(sp.activeTime * 9.5 + seed) * 0.7 : 0.2,
          18,
          3.8,
          clampedDt
        );
        const flailR = stepSpring(
          sp.rightArmFlail,
          ragdoll.airborne ? -Math.cos(sp.activeTime * 8.5 + seed) * 0.7 : -0.2,
          18,
          3.8,
          clampedDt
        );
        const liePitch = ragdoll.faceDown ? Math.PI * 0.47 : -Math.PI * 0.47;
        const asym = Math.sin(seed * 2.13) >= 0 ? 1 : -1;
        const rollT = THREE.MathUtils.smoothstep(standUp, 0.0, 0.30);
        const pushT = THREE.MathUtils.smoothstep(standUp, 0.25, 0.62);
        const riseT = THREE.MathUtils.smoothstep(standUp, 0.56, 0.90);
        const crouchPeak = Math.sin(
          THREE.MathUtils.clamp((standUp - 0.18) / 0.72, 0, 1) * Math.PI
        );
        const braceW = (rollT * 0.7 + pushT * 0.9) * (1 - riseT * 0.85);
        const limbW = 1 - THREE.MathUtils.smoothstep(standUp, 0.72, 1.0);

        const floorRefY = ragdoll.groundY ?? entry.root.position.y;
        const airHeightNorm = THREE.MathUtils.clamp((entry.root.position.y - floorRefY) / 0.55, 0, 1);
        entry.bodyGroup.position.y = ragdoll.airborne
          ? 0.08 + airHeightNorm * 0.16
          : THREE.MathUtils.lerp(0.1, 0, THREE.MathUtils.smoothstep(standUp, 0.25, 0.96));
        entry.bodyGroup.rotation.x = ragdoll.airborne
          ? ragdoll.tumblePitch
          : THREE.MathUtils.lerp(
              liePitch,
              0.42 * crouchPeak * (1 - riseT),
              THREE.MathUtils.smoothstep(standUp, 0.06, 0.78)
            );
        entry.bodyGroup.rotation.y = THREE.MathUtils.lerp(0, ragdoll.spinAngle, sprawl);
        entry.bodyGroup.rotation.z =
          THREE.MathUtils.lerp(
            0,
            ragdoll.tumbleRoll ?? (ragdoll.airborne ? 0.26 : 0.14),
            sprawl
          ) + (!ragdoll.airborne && !ragdoll.faceDown ? asym * 0.42 * Math.sin(rollT * Math.PI) * (1 - pushT * 0.7) : 0);

        fallback.leftArm.rotation.x = ((0.95 + flailL * 0.65) * sprawl + 1.05 * braceW) * limbW;
        fallback.rightArm.rotation.x = ((-0.62 + flailR * 0.65) * sprawl + 1.05 * braceW) * limbW;
        fallback.leftArm.rotation.z = (-0.78 - Math.abs(flailL) * 0.35) * sprawl * (1 - braceW * 0.55);
        fallback.rightArm.rotation.z = (0.82 + Math.abs(flailR) * 0.35) * sprawl * (1 - braceW * 0.55);
        fallback.leftLeg.rotation.x = ((0.46 + flailR * 0.4) * sprawl + 0.68 * crouchPeak) * limbW;
        fallback.rightLeg.rotation.x = ((-0.24 + flailL * 0.4) * sprawl + 0.42 * crouchPeak) * limbW;

        entry.root.updateMatrixWorld(true);
        _ragdollClampBox.setFromObject(entry.bodyGroup);
        const floorY = floorRefY + 0.005;
        if (Number.isFinite(_ragdollClampBox.min.y)) {
          if (!ragdoll.airborne && standUp < 0.99) {
            // Two-way ground snap so sprawled/rising fallback avatar rests flush on ground (zero hover)
            entry.bodyGroup.position.y += floorY - _ragdollClampBox.min.y;
            entry.bodyGroup.updateMatrixWorld(true);
          } else if (_ragdollClampBox.min.y < floorY) {
            entry.bodyGroup.position.y += floorY - _ragdollClampBox.min.y;
            entry.bodyGroup.updateMatrixWorld(true);
          }
        }
      } else if (activeEmote === 'RAISE_HAND' && w > 0.002) {
        fallback.rightArm.rotation.x = (2.85 + Math.sin(t * 3.6) * 0.08 * w) * w;
        fallback.rightArm.rotation.z = 0.14 * w;
        fallback.leftArm.rotation.x *= 1 - alpha;
        if (isSeated) {
          fallback.leftLeg.rotation.x = 1.15;
          fallback.rightLeg.rotation.x = 1.15;
        } else {
          fallback.leftLeg.rotation.x *= 1 - alpha;
          fallback.rightLeg.rotation.x *= 1 - alpha;
        }
        entry.bodyGroup.rotation.x *= 1 - alpha;
      } else if (activeEmote === 'WAVE' && w > 0.002) {
        fallback.rightArm.rotation.x = 2.35 * w;
        fallback.rightArm.rotation.z = (0.42 + Math.sin(t * 8.5) * 0.42 * w) * w;
        fallback.leftArm.rotation.x *= 1 - alpha;
        if (isSeated) {
          fallback.leftLeg.rotation.x = 1.15;
          fallback.rightLeg.rotation.x = 1.15;
        } else {
          fallback.leftLeg.rotation.x *= 1 - alpha;
          fallback.rightLeg.rotation.x *= 1 - alpha;
        }
        entry.bodyGroup.rotation.z = Math.sin(t * 4.25) * 0.05 * w;
      } else if (activeEmote === 'DANCE' && w > 0.002) {
        const groove = Math.sin(t * 7.2);
        const halfGroove = Math.sin(t * 3.6);
        fallback.leftArm.rotation.x = (1.35 + groove * 0.52) * w;
        fallback.rightArm.rotation.x = (1.35 - groove * 0.52) * w;
        fallback.leftArm.rotation.z = -0.32 * w;
        fallback.rightArm.rotation.z = 0.32 * w;
        if (!isSeated) {
          fallback.leftLeg.rotation.x = groove * 0.24 * w;
          fallback.rightLeg.rotation.x = -groove * 0.24 * w;
        } else {
          fallback.leftLeg.rotation.x = 1.15;
          fallback.rightLeg.rotation.x = 1.15;
        }
        entry.bodyGroup.position.y += Math.abs(groove) * 0.055 * w;
        entry.bodyGroup.rotation.z = halfGroove * 0.08 * w;
        entry.bodyGroup.rotation.y = halfGroove * 0.14 * w;
      } else if (activeEmote === 'SIT_CHILL' && w > 0.002) {
        const crouchArc = Math.sin(w * Math.PI);
        fallback.leftArm.rotation.x = (0.42 + crouchArc * 0.2) * w;
        fallback.rightArm.rotation.x = (0.42 + crouchArc * 0.2) * w;
        fallback.leftArm.rotation.z = -0.18 * w;
        fallback.rightArm.rotation.z = 0.18 * w;
        fallback.leftLeg.rotation.x = 1.48 * w;
        fallback.rightLeg.rotation.x = 1.48 * w;
        entry.bodyGroup.rotation.x = (0.12 + crouchArc * 0.16) * w;
        entry.bodyGroup.rotation.z = Math.sin(t * 1.4) * 0.025 * w;
      } else if (isAirborne && !isSeated) {
        fallback.leftArm.rotation.x = 0.75;
        fallback.rightArm.rotation.x = 0.75;
        fallback.leftArm.rotation.z = -0.38;
        fallback.rightArm.rotation.z = 0.38;
        fallback.leftLeg.rotation.x = 0.52;
        fallback.rightLeg.rotation.x = 0.24;
        entry.bodyGroup.rotation.x = -0.06;
      } else if (entry.animationState === 'walk' || entry.animationState === 'sprint') {
        const rate = entry.animationState === 'sprint' ? 14 : 9.5;
        const amp = entry.animationState === 'sprint' ? 0.52 : 0.34;
        entry.animPhase += clampedDt * rate;
        const swing = Math.sin(entry.animPhase) * amp;
        fallback.leftArm.rotation.x = swing;
        fallback.rightArm.rotation.x = -swing;
        fallback.leftLeg.rotation.x = -swing * 0.75;
        fallback.rightLeg.rotation.x = swing * 0.75;
        entry.bodyGroup.rotation.x = entry.animationState === 'sprint' ? -0.09 : -0.03;
        entry.bodyGroup.position.y += Math.abs(Math.sin(entry.animPhase)) * 0.028;
      } else if (entry.animationState === 'seated') {
        entry.animPhase += clampedDt * 7;
        fallback.leftArm.rotation.x = -0.55 + Math.sin(entry.animPhase) * 0.08;
        fallback.rightArm.rotation.x = -0.55 - Math.sin(entry.animPhase) * 0.08;
        fallback.leftLeg.rotation.x = -0.8;
        fallback.rightLeg.rotation.x = -0.8;
        entry.bodyGroup.rotation.x = 0.04;
      } else if (entry.animationState === 'whiteboard') {
        entry.animPhase += clampedDt * 5;
        fallback.rightArm.rotation.x = -0.75 + Math.sin(entry.animPhase) * 0.18;
        fallback.leftArm.rotation.x *= 1 - alpha;
        fallback.leftLeg.rotation.x *= 1 - alpha;
        fallback.rightLeg.rotation.x *= 1 - alpha;
        entry.bodyGroup.rotation.x = 0;
      } else {
        entry.animPhase += clampedDt * 2;
        fallback.leftArm.rotation.x *= 1 - alpha;
        fallback.rightArm.rotation.x *= 1 - alpha;
        fallback.leftLeg.rotation.x *= 1 - alpha;
        fallback.rightLeg.rotation.x *= 1 - alpha;
        entry.bodyGroup.rotation.x = 0;
        entry.bodyGroup.position.y += Math.sin(entry.animPhase) * 0.004;
      }

      if (punch?.active && !isSeated && !(ragdoll?.active)) {
        const p = THREE.MathUtils.clamp(punch.progress, 0, 1);
        const strike =
          p < 0.34
            ? THREE.MathUtils.smoothstep(p, 0, 0.34)
            : 1 - THREE.MathUtils.smoothstep(p, 0.34, 1);
        if (punch.combo === 0) {
          fallback.leftArm.rotation.x = 1.65 * strike;
          entry.bodyGroup.rotation.y = -0.32 * strike;
        } else {
          fallback.rightArm.rotation.x = (punch.combo === 2 ? 1.85 : 1.7) * strike;
          fallback.rightArm.rotation.z = punch.combo === 2 ? -0.48 * strike : 0;
          entry.bodyGroup.rotation.y = (punch.combo === 2 ? 0.46 : 0.34) * strike;
        }
      }
      if (hitRecoil > 0.02 && !isSeated && !(ragdoll?.active)) {
        const flinch = Math.sin(THREE.MathUtils.clamp(hitRecoil, 0, 1) * Math.PI);
        entry.bodyGroup.rotation.x -= 0.28 * flinch;
      }
  }

  private disposeEntry(entry: AvatarEntry): void {
    this.parentGroup.remove(entry.root);
    if (entry.bikeVisual) {
      entry.bikeVisual.dispose();
      entry.bikeVisual = null;
      entry.bikeVisualSig = '';
    }
    if (entry.carVisual) {
      entry.carVisual.dispose();
      entry.carVisual = null;
      entry.carVisualSig = '';
      entry.carRide = null;
      entry.carAppliedImpactCount = 0;
    }
    if (entry.localFppMask) {
      for (let i = 0; i < entry.localFppMask.armMeshes.length; i += 1) {
        entry.localFppMask.armMeshes[i].clonedGeo.dispose();
      }
      entry.localFppMask = null;
    }
    if (entry.rigged) {
      entry.rigged.mixer.stopAllAction();
      entry.rigged.mixer.uncacheRoot(entry.rigged.model);
      entry.rigged = null;
    }
    if (entry.fallback) {
      entry.fallback.torsoMat.dispose();
      entry.fallback = null;
    }
    entry.floorRingMat.dispose();
    entry.labelTexture.dispose();
    (entry.labelSprite.material as THREE.SpriteMaterial).dispose();
    if (entry.chatTexture) {
      entry.chatTexture.dispose();
      entry.chatTexture = null;
    }
    if (entry.chatSprite) {
      (entry.chatSprite.material as THREE.SpriteMaterial).dispose();
      entry.chatSprite = null;
    }
    entry.chatCanvas = null;
  }

  public dispose(): void {
    this.disposed = true;
    for (const entry of this.avatars.values()) {
      this.disposeEntry(entry);
    }
    this.avatars.clear();
    this.riding.clear();
    for (const { entry, disposeUniform } of this.attendants.values()) {
      disposeUniform?.();
      this.disposeEntry(entry);
    }
    this.attendants.clear();
    if (this.localAvatar) {
      this.disposeEntry(this.localAvatar);
      this.localAvatar = null;
    }
    this.parentGroup.parent?.remove(this.parentGroup);
    this.headGeo.dispose();
    this.visorGeo.dispose();
    this.torsoGeo.dispose();
    this.legGeo.dispose();
    this.armGeo.dispose();
    this.ringGeo.dispose();
    this.contactShadowGeo.dispose();
    this.contactShadowMat.dispose();
    this.contactShadowTex?.dispose();
    this.skinMat.dispose();
    this.visorMat.dispose();
    this.pantsMat.dispose();

    for (const template of this.templates.values()) {
      disposeObjectResources(template.scene);
    }
    this.templates.clear();
  }
}
