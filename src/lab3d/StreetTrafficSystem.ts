import * as THREE from 'three';
import { computeDeformedCarObb } from './CarDamageSystem';
import { resolveCarObbVsObb, type CarObb2D } from './DrivableCarController';
import { getWorldCarDamageState } from './OpenSourceCarLoader';
import { getCourtyardGroundY } from './labLayout';

export type TrafficVehicleKind = 'CAR' | 'ANGKOT' | 'MOTOR';
export type TrafficManeuverState =
  | 'CRUISE'
  | 'AVOID_PLAYER'
  | 'OVERTAKE'
  | 'JAM_BYPASS'
  | 'JAM_BACKUP';
export type TrafficDriverStyle = 'NORMAL' | 'RECKLESS';
export type TrafficRiderState =
  | 'RIDING'
  | 'FALLING'
  | 'DOWN'
  | 'GETTING_UP'
  | 'WALKING_TO_BIKE'
  | 'REMOUNTING';

export interface TrafficRiderRigLimbs {
  bodyPivot: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
}

export const DEFAULT_ROAD_MIN_X = -43.0;
export const DEFAULT_ROAD_MAX_X = -34.0;

export type TrafficEmergencyRole = 'AMBULANCE' | 'POLICE';

export interface TrafficEmergencyLightRig {
  leftLensMat: THREE.MeshStandardMaterial;
  rightLensMat: THREE.MeshStandardMaterial;
  centerLensMat?: THREE.MeshStandardMaterial;
  leftHalo?: THREE.Mesh;
  rightHalo?: THREE.Mesh;
  groundGlow?: THREE.Mesh;
  groundGlowMat?: THREE.MeshBasicMaterial;
}

export interface NearestEmergencyAudioSample {
  dist: number;
  role: TrafficEmergencyRole;
  approachNorm: number;
  sirenActive: boolean;
}

export type TrafficDensityPhase = 'LIGHT' | 'NORMAL' | 'HEAVY';

export interface TrafficDensityState {
  /** 0.0 (lengang/sepi) .. 1.0 (jam sibuk padat merayap) */
  level: number;
  phase: TrafficDensityPhase;
}

/**
 * Smooth organic Jl. Dipati Ukur traffic density wave (~132s main rhythm + secondary harmonic):
 * starts normal (~0.47), swells into heavy "padat merayap" rush-hour waves, and eases into lighter lulls.
 */
export function evaluateTrafficDensityWave(elapsedSec: number): TrafficDensityState {
  const t = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0);
  const raw =
    0.52 +
    0.36 * Math.sin((t - 8) * ((Math.PI * 2) / 132)) +
    0.14 * Math.sin(t * ((Math.PI * 2) / 290) + 0.65);
  const level = THREE.MathUtils.clamp(raw, 0, 1);
  const phase: TrafficDensityPhase =
    level >= 0.66 ? 'HEAVY' : level <= 0.32 ? 'LIGHT' : 'NORMAL';
  return { level, phase };
}

export function isTrafficAgentInactive(agent: TrafficAgent): boolean {
  return agent.emergencyActive === false || agent.poolActive === false;
}

/** Keep moving traffic glued to the sloped Bandung road instead of the flat campus datum. */
export function seatTrafficAgentOnGround(agent: TrafficAgent): void {
  if (isTrafficAgentInactive(agent)) return;
  const groundY = getCourtyardGroundY(
    agent.root.position.x,
    agent.root.position.z,
    agent.root.position.y
  );
  agent.root.position.y = groundY + 0.02;
}

function isPlayerOnStreetLevel(player: TrafficPlayerInput): boolean {
  const streetY = getCourtyardGroundY(player.x, player.z, Math.min(player.groundY, 1.45));
  return player.groundY <= streetY + 0.7;
}

export interface TrafficAgent {
  id: string;
  kind: TrafficVehicleKind;
  carModel?: import('./OpenSourceCarLoader').OpenSourceCarVariant;
  root: THREE.Group;
  pitchGroup?: THREE.Group;
  brakeLights?: THREE.Object3D[];
  brakeMaterial?: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  wheels?: THREE.Object3D[];
  frontSteerPivots?: THREE.Object3D[];
  laneX: number;
  dirZ: 1 | -1;
  minZ: number;
  maxZ: number;
  cruiseSpeed: number;
  currentSpeed: number;
  halfWidth: number;
  halfLength: number;
  hornCooldownSec: number;
  blockedTimeSec: number;
  pitchRad: number;
  vibPhase: number;
  /** Dynamic target lateral lane X during player avoidance or motorcycle overtaking */
  targetLaneX?: number;
  /** Smoothed lateral steering velocity (m/s) for heading yaw & body roll/lean */
  lateralVelX?: number;
  /** Smoothed body roll / motorcycle lean angle (radians) */
  rollRad?: number;
  /** Smoothed lane-change heading yaw offset (radians) so NPC turns never snap */
  steerYawRad?: number;
  /** Smoothed front wheel steer angle (radians) for fluid NPC wheel turning */
  wheelSteerRad?: number;
  /** Active AI maneuver mode */
  maneuver?: TrafficManeuverState;
  /** Remaining hold time (sec) before attempting to merge back into home lane */
  maneuverHoldSec?: number;
  /** Cooldown (sec) between consecutive overtake maneuvers */
  overtakeCooldownSec?: number;
  /** Accumulated congestion/jam duration (sec) while stuck behind stopped traffic or obstacles */
  jamTimeSec?: number;
  /** Throttle cooldown (sec) between multi-lane jam corridor scans */
  jamSearchCooldownSec?: number;
  /** Remaining duration (sec) for a 3-point reverse pull-out when bumper-to-bumper stuck */
  jamBackupTimerSec?: number;
  /** Target bypass X lane remembered during JAM_BACKUP before pulling out into JAM_BYPASS */
  jamBypassTargetX?: number;
  /** Optional drivable asphalt bounds (defaults to Jl. Dipati Ukur [-43.0, -34.0]) */
  roadMinX?: number;
  roadMaxX?: number;
  /** Internal cooldown (sec) to avoid duplicate pass-by whoosh bursts */
  whooshCooldownSec?: number;
  /** Remaining emergency full-stop hold (sec) immediately after contacting/hitting player */
  postHitStopSec?: number;
  /** True for sporty/street Indonesian motorcycles equipped with loud free-flow knalpot brong exhaust */
  hasKnalpotBrong?: boolean;
  /** True while the vehicle is actively speeding ("ngebut") on an open clear stretch */
  isSpeeding?: boolean;
  /** Smoothed open-road throttle multiplier (1.0 normal .. 1.65+ open-road brong surge) */
  speedBurstMultiplier?: number;
  /** Optional ID in the universal world crash registry so this moving traffic vehicle can be dented/pop hood */
  crashCarId?: string;
  /** Optional callback invoked when the traffic vehicle wraps around off-screen to restore factory condition */
  onWrapRepair?: () => void;
  /** Seated rider rig mounted inside pitchGroup (hidden while knocked off motorcycle) */
  seatedRiderGroup?: THREE.Group;
  /** Articulated dismounted rider rig mounted under root (visible while falling/down/walking/remounting) */
  riderGroup?: THREE.Group;
  /** Articulated limb pivots for realistic tumble, get-up, walk-back, and bike-lift animations */
  riderLimbs?: TrafficRiderRigLimbs;
  /** Current motorcycle rider knockdown/remount state */
  riderState?: TrafficRiderState;
  /** Remaining timer (sec) in current knockdown/remount phase */
  riderStateTimerSec?: number;
  /** Brief immunity cooldown (sec) right after remounting so rider can pull away cleanly */
  knockdownCooldownSec?: number;
  /** Dismounted rider world X position */
  riderWorldX?: number;
  /** Dismounted rider world Z position */
  riderWorldZ?: number;
  /** Dismounted rider vertical air height above ground contact hip height (m) */
  riderAirY?: number;
  /** Dismounted rider world velocity (m/s) */
  riderVelX?: number;
  riderVelY?: number;
  riderVelZ?: number;
  /** Dismounted rider world yaw (rad, +Z forward) */
  riderWorldYaw?: number;
  /** Dismounted rider body pitch (0 upright .. PI/2 flat on asphalt) */
  riderPitch?: number;
  /** Dismounted rider body roll (rad) */
  riderRoll?: number;
  /** Bounce counter during airborne tumble */
  riderBounces?: number;
  /** Walk cycle phase (rad) while walking back to fallen motorcycle */
  riderWalkPhase?: number;
  /** Direction (+1 or -1) the fallen motorcycle tipped onto its side */
  bikeTipSide?: 1 | -1;
  /** Current tipped roll angle of motorcycle pitchGroup (rad) */
  bikeTipRad?: number;
  /** Current yaw spin offset of fallen motorcycle root (rad) */
  bikeTipYawOffset?: number;
  /** Target yaw spin offset when tipped (rad) */
  bikeTipTargetYaw?: number;
  /** Residual asphalt slide velocity of tipped motorcycle (world m/s) */
  bikeSlideVelX?: number;
  bikeSlideVelZ?: number;
  fallYaw?: number;
  skidX?: number;
  skidZ?: number;
  /** Driving temperament: NORMAL commuter vs occasional RECKLESS ("ugal-ugalan") speeder */
  driverStyle?: TrafficDriverStyle;
  /** Remaining duration (sec) of an active reckless speeding run */
  recklessTimerSec?: number;
  /** Cooldown (sec) before this car may enter reckless mode again */
  recklessCooldownSec?: number;
  /** Remaining human reaction delay (sec) before hydraulic braking fully engages */
  brakeReactionSec?: number;
  /** Smoothed 0..1 hydraulic brake pressure for progressive deceleration & nose-dive */
  brakePressure?: number;
  /** True while driver has already recognized a braking hazard in the current braking sequence */
  brakeHoldActive?: boolean;
  /** Cooldown (sec) between emergency tire screech audio events */
  screechCooldownSec?: number;
  /** Optional Indonesian emergency service role (Ambulance 118 or Polrestabes Polisi Patroli) */
  emergencyRole?: TrafficEmergencyRole;
  /** False while an intermittent emergency vehicle is parked off-map on standby */
  emergencyActive?: boolean;
  /** Countdown (sec) until an off-map emergency vehicle dispatches onto Jl. Dipati Ukur */
  emergencyStandbySec?: number;
  /** True when running Code 3 (full flashing strobe lightbar + siren + priority bypass) */
  emergencySirenActive?: boolean;
  /** Accumulated strobe animation phase */
  emergencyFlashPhase?: number;
  /** Total dispatches completed so far (first dispatch is guaranteed Code 3) */
  emergencyDispatchCount?: number;
  /** Emissive strobe lightbar + zero-cost additive halo/ground-glow references */
  emergencyLightRig?: TrafficEmergencyLightRig;
  /** True for extra rush-hour commuter vehicles that dynamically enter during heavy traffic waves */
  isRushHourPool?: boolean;
  /** False while a rush-hour pool vehicle is retired off-map during lighter traffic */
  poolActive?: boolean;
  /** Staggered traffic density level (0.50..0.82) at which this rush-hour vehicle enters the street */
  poolDensityThreshold?: number;
  /** When true, this vehicle follows the full Bandung road network instead of the DU corridor. */
  roamCity?: boolean;
  cityRoute?: import('./cityTrafficRoutes').CityTrafficRoute;
  fuelStop?: import('./pertaminaFuelQueue').FuelStop;
  poolOrigin?: { laneX: number; dirZ: 1 | -1 };
}

export interface TrafficPlayerInput {
  x: number;
  groundY: number;
  z: number;
  isRagdoll: boolean;
  /** True when the player is currently driving a car or riding a motorcycle (handled via full vehicle OBB) */
  inVehicle?: boolean;
  vehicleYaw?: number;
  vehicleHalfWidth?: number;
  vehicleHalfLength?: number;
  vehicleSpeed?: number;
  vehicleMassKg?: number;
  vehicleBody?: () => ReturnType<typeof import('./vehicleContact').driverBody>;
  crashSpeed?: number;
  onVehicleImpulse?: (dx: number, dz: number) => void;
  onBikeImpact?: (agent: TrafficAgent, closingSpeed: number, pushX: number, pushZ: number) => void;
}

export interface TrafficVehicleObstacle {
  id: string;
  x: number;
  z: number;
  y: number;
  /** Driving yaw in radians where forward = (-sin(yaw), -cos(yaw)) */
  yaw: number;
  halfWidth: number;
  halfLength: number;
  isCar: boolean;
  /** True when local player is currently inside/riding this vehicle */
  isPlayerOccupied?: boolean;
  /** Current scalar speed (m/s) if moving */
  speed?: number;
}

export interface TrafficObstacleImpactEvent {
  obstacleId: string;
  isPlayerOccupied: boolean;
  isCarObstacle: boolean;
  agent: TrafficAgent;
  impactSpeed: number;
  contactX: number;
  contactZ: number;
}

export interface TrafficPedestrianInput {
  x: number;
  z: number;
  radius?: number;
}

export interface TrafficHornEvent {
  x: number;
  z: number;
  isMotorcycle: boolean;
  urgent: boolean;
}

export type TrafficHitZone = 'FRONT_CENTER' | 'FRONT_CORNER' | 'SIDE_SWIPE' | 'REAR_CLIP';

export interface PlayerVehicleImpactInput {
  playerX: number;
  playerZ: number;
  vehicleX: number;
  vehicleZ: number;
  dirZ: 1 | -1;
  halfWidth: number;
  halfLength: number;
  speed: number;
  lateralVelX?: number;
  isCar: boolean;
}

export interface PlayerVehicleImpactResult {
  hitZone: TrafficHitZone;
  shouldRagdoll: boolean;
  impactVelX: number;
  impactVelZ: number;
  pushOutX: number;
  pushOutZ: number;
  launchUpVel: number;
  ragdollDurationSec: number;
  impactIntensity: number;
}

export interface TrafficHitEvent {
  impactVelX: number;
  impactVelZ: number;
  speed: number;
  isCar: boolean;
  vehicleX: number;
  vehicleZ: number;
  pushOutX: number;
  pushOutZ: number;
  hitZone?: TrafficHitZone;
  launchUpVel?: number;
  ragdollDurationSec?: number;
  impactIntensity?: number;
  agentId?: string;
  crashCarId?: string;
  hitAgent?: TrafficAgent;
  emergencyRole?: TrafficEmergencyRole;
}

/**
 * Classifies player-vs-moving-vehicle contact into 4 physical zones (FRONT_CENTER,
 * FRONT_CORNER, SIDE_SWIPE, REAR_CLIP) and computes non-teleporting eject coordinates
 * plus speed-scaled knockback vectors (near/medium/far).
 */
export function evaluatePlayerVehicleImpact(
  input: PlayerVehicleImpactInput
): PlayerVehicleImpactResult {
  const {
    playerX,
    playerZ,
    vehicleX,
    vehicleZ,
    dirZ,
    halfWidth,
    halfLength,
    speed,
    lateralVelX = 0,
    isCar,
  } = input;

  const signedSide = playerX - vehicleX;
  const absSide = Math.abs(signedSide);
  const signedForward = (playerZ - vehicleZ) * dirZ;
  const sideSign = absSide > 0.06 ? Math.sign(signedSide) : dirZ;
  const vehicleScale = isCar ? 1.0 : 0.72;
  const lateralClosing = Math.max(0, lateralVelX * sideSign);

  // 1. Rear contact: vehicle is moving away from the player — never teleport to front bumper or ragdoll forward
  if (signedForward <= -halfLength * 0.65) {
    return {
      hitZone: 'REAR_CLIP',
      shouldRagdoll: false,
      impactVelX: 0,
      impactVelZ: 0,
      pushOutX: playerX,
      pushOutZ: vehicleZ - dirZ * (halfLength + 0.48),
      launchUpVel: 0,
      ragdollDurationSec: 0,
      impactIntensity: 0,
    };
  }

  // 2. Side flank contact: push strictly outside struck left/right side & launch sideways (preserve Z)
  if (absSide >= halfWidth * 0.58 && signedForward < halfLength * 0.68) {
    const effectiveSideSpeed = speed + lateralClosing * 1.4;
    const shouldRagdoll = effectiveSideSpeed >= 3.2;
    const tSide = THREE.MathUtils.clamp((effectiveSideSpeed - 3.2) / 11.8, 0, 1);
    const lateralMag = (2.2 + tSide * 4.2) * vehicleScale;
    const forwardMag = (0.35 + tSide * 1.15) * vehicleScale;
    return {
      hitZone: 'SIDE_SWIPE',
      shouldRagdoll,
      impactVelX: shouldRagdoll ? sideSign * lateralMag : 0,
      impactVelZ: shouldRagdoll ? dirZ * forwardMag : 0,
      pushOutX: vehicleX + sideSign * (halfWidth + 0.48),
      pushOutZ: playerZ,
      launchUpVel: shouldRagdoll ? (1.45 + tSide * 1.45) * (isCar ? 1.0 : 0.82) : 0,
      ragdollDurationSec: shouldRagdoll ? (1.65 + tSide * 0.85) * (isCar ? 1.0 : 0.9) : 0,
      impactIntensity: shouldRagdoll ? THREE.MathUtils.clamp(0.22 + tSide * 0.52, 0.2, 0.78) : 0,
    };
  }

  // 3. Front-left / front-right corner clip: diagonal eject & glance away from struck corner
  if (absSide >= halfWidth * 0.58) {
    const shouldRagdoll = speed >= 2.2;
    const t = THREE.MathUtils.clamp((speed - 2.2) / 13.8, 0, 1);
    const tCurve = t * 0.65 + t * t * 0.35;
    const totalSpeed = (2.4 + tCurve * 8.4) * vehicleScale;
    return {
      hitZone: 'FRONT_CORNER',
      shouldRagdoll,
      impactVelX: shouldRagdoll ? sideSign * totalSpeed * 0.65 : 0,
      impactVelZ: shouldRagdoll ? dirZ * totalSpeed * 0.76 : 0,
      pushOutX: vehicleX + sideSign * (halfWidth + 0.44),
      pushOutZ: vehicleZ + dirZ * (halfLength + 0.36),
      launchUpVel: shouldRagdoll ? (1.85 + tCurve * 2.75) * (isCar ? 1.0 : 0.82) : 0,
      ragdollDurationSec: shouldRagdoll ? (2.05 + tCurve * 1.35) * (isCar ? 1.0 : 0.88) : 0,
      impactIntensity: shouldRagdoll ? THREE.MathUtils.clamp(0.32 + tCurve * 0.6, 0.3, 0.92) : 0,
    };
  }

  // 4. Direct front center strike: speed-scaled near/medium/far forward launch
  const shouldRagdoll = speed >= 2.2;
  const t = THREE.MathUtils.clamp((speed - 2.2) / 13.8, 0, 1);
  const tCurve = t * 0.6 + t * t * 0.4;
  const forwardMag = (2.2 + tCurve * 11.0) * vehicleScale;
  const offCenterNorm = THREE.MathUtils.clamp(absSide / Math.max(0.25, halfWidth), 0, 1);
  const lateralMag = (0.35 + offCenterNorm * 1.15 + tCurve * 0.7) * vehicleScale;
  return {
    hitZone: 'FRONT_CENTER',
    shouldRagdoll,
    impactVelX: shouldRagdoll ? sideSign * lateralMag : 0,
    impactVelZ: shouldRagdoll ? dirZ * forwardMag : 0,
    pushOutX: playerX + sideSign * 0.14,
    pushOutZ: vehicleZ + dirZ * (halfLength + 0.54),
    launchUpVel: shouldRagdoll ? (1.7 + tCurve * 3.75) * (isCar ? 1.0 : 0.8) : 0,
    ragdollDurationSec: shouldRagdoll ? (2.0 + tCurve * 1.65) * (isCar ? 1.0 : 0.88) : 0,
    impactIntensity: shouldRagdoll ? THREE.MathUtils.clamp(0.3 + tCurve * 0.7, 0.3, 1.0) : 0,
  };
}

export interface TrafficPassByEvent {
  dist: number;
  speedNorm: number;
  isMotorcycle: boolean;
  hasKnalpotBrong?: boolean;
  isReckless?: boolean;
}

export interface TrafficBrakeScreechEvent {
  x: number;
  z: number;
  intensity: number;
  isMotorcycle: boolean;
}

export interface TrafficNpcCollisionResult {
  x: number;
  z: number;
  blocked: boolean;
  hitAgent?: TrafficAgent;
  impactSpeed: number;
  pushDirX: number;
  pushDirZ: number;
}

export interface NearestVehicleAudioSample {
  dist: number;
  speedNorm: number;
  /** Normalized radial approach speed (-1 receding .. +1 approaching) for Doppler pitch */
  approachNorm?: number;
  /** True when a fast motorcycle is actively revving through an overtake */
  isOvertaking?: boolean;
  /** True when the vehicle is actively speeding on an open road */
  isSpeeding?: boolean;
  /** True when the motorcycle has an Indonesian knalpot brong exhaust */
  hasKnalpotBrong?: boolean;
  /** True when a reckless ("ugal-ugalan") car is aggressively speeding */
  isReckless?: boolean;
}

export interface TrafficFrameResult {
  horns: TrafficHornEvent[];
  hit: TrafficHitEvent | null;
  nearestCar: NearestVehicleAudioSample | null;
  nearestMotor: NearestVehicleAudioSample | null;
  nearestEmergency?: NearestEmergencyAudioSample | null;
  passBy: TrafficPassByEvent | null;
  obstacleImpacts?: TrafficObstacleImpactEvent[];
  brakeScreeches?: TrafficBrakeScreechEvent[];
  trafficDensity?: TrafficDensityState;
}

export interface TrafficCollisionResult {
  x: number;
  z: number;
  blocked: boolean;
  roofY: number | null;
  hitAgent?: TrafficAgent;
  hitAgents?: TrafficAgent[];
}

function hashCooldownOffset(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 0xffffffff;
}

const MOTOR_TIP_ANGLE_RAD = 1.36;
const RIDER_STANDING_HIP_Y = 0.88;
const RIDER_PRONE_HIP_Y = 0.16;

function smoothstep01(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function wrapAngleDelta(delta: number): number {
  let a = delta;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function syncDismountedRiderTransform(agent: TrafficAgent, walkBobY = 0): void {
  const riderGroup = agent.riderGroup;
  if (!riderGroup) return;

  const rootYaw = agent.root.rotation.y;
  const dx = (agent.riderWorldX ?? agent.root.position.x) - agent.root.position.x;
  const dz = (agent.riderWorldZ ?? agent.root.position.z) - agent.root.position.z;
  const cosY = Math.cos(rootYaw);
  const sinY = Math.sin(rootYaw);

  // Convert world-space delta into root-local coordinates so bike slide/yaw never drags airborne/standing rider
  const localX = dx * cosY - dz * sinY;
  const localZ = dx * sinY + dz * cosY;
  riderGroup.position.set(localX, 0, localZ);
  riderGroup.rotation.set(0, (agent.riderWorldYaw ?? rootYaw) - rootYaw, 0);

  const pitch = agent.riderPitch ?? 0;
  const roll = agent.riderRoll ?? 0;
  const airY = Math.max(0, agent.riderAirY ?? 0);
  const groundHipY =
    RIDER_STANDING_HIP_Y * Math.abs(Math.cos(pitch)) +
    RIDER_PRONE_HIP_Y * Math.abs(Math.sin(pitch));

  if (agent.riderLimbs) {
    agent.riderLimbs.bodyPivot.position.y = groundHipY + airY + walkBobY;
    agent.riderLimbs.bodyPivot.rotation.set(pitch, 0, roll);
  } else {
    riderGroup.position.y = airY + walkBobY;
    riderGroup.rotation.x = pitch;
    riderGroup.rotation.z = roll;
  }
}

export function resetTrafficMotorcyclistToRiding(agent: TrafficAgent): void {
  agent.riderState = 'RIDING';
  agent.riderStateTimerSec = 0;
  agent.riderAirY = 0;
  agent.riderVelX = 0;
  agent.riderVelY = 0;
  agent.riderVelZ = 0;
  agent.riderPitch = 0;
  agent.riderRoll = 0;
  agent.riderBounces = 0;
  agent.riderWalkPhase = 0;
  agent.bikeTipRad = 0;
  agent.bikeTipYawOffset = 0;
  agent.bikeTipTargetYaw = 0;
  agent.bikeSlideVelX = 0;
  agent.bikeSlideVelZ = 0;
  agent.pitchRad = 0;
  agent.rollRad = 0;

  if (agent.seatedRiderGroup) {
    agent.seatedRiderGroup.visible = true;
  }
  if (agent.riderGroup) {
    agent.riderGroup.visible = false;
    agent.riderGroup.position.set(0, 0, 0);
    agent.riderGroup.rotation.set(0, 0, 0);
  }
  if (agent.riderLimbs) {
    agent.riderLimbs.bodyPivot.position.set(0, RIDER_STANDING_HIP_Y, 0);
    agent.riderLimbs.bodyPivot.rotation.set(0, 0, 0);
    agent.riderLimbs.leftArm.rotation.set(0, 0, 0);
    agent.riderLimbs.rightArm.rotation.set(0, 0, 0);
    agent.riderLimbs.leftLeg.rotation.set(0, 0, 0);
    agent.riderLimbs.rightLeg.rotation.set(0, 0, 0);
  }
  if (agent.pitchGroup) {
    agent.pitchGroup.position.set(0, 0, 0);
    agent.pitchGroup.rotation.set(0, 0, 0);
  }
}

/**
 * Knocks an NPC motorcycle rider off their traffic bike when hit by a car, motorcycle,
 * or melee impact. The bike tips onto its side and skids briefly, while the rider launches
 * through a parabolic tumble, lies stunned on the asphalt, stands up, walks back to the
 * fallen bike, lifts it upright, remounts, and rides away again.
 */
export function knockDownTrafficMotorcyclist(
  agent: TrafficAgent,
  impactWorldX: number,
  impactWorldZ: number,
  impactSpeed: number,
  impactVelX = 0,
  impactVelZ = 0
): boolean {
  if (agent.kind !== 'MOTOR') return false;
  if ((agent.riderState ?? 'RIDING') !== 'RIDING') return false;
  if ((agent.knockdownCooldownSec ?? 0) > 0) return false;
  const spd = Number.isFinite(impactSpeed) ? Math.abs(impactSpeed) : 0;
  if (spd < 2.0) return false;

  const ax = agent.root.position.x;
  const az = agent.root.position.z;
  const awayX = ax - impactWorldX;
  const awayZ = az - impactWorldZ;
  const awayLen = Math.hypot(awayX, awayZ);
  const velLen = Math.hypot(impactVelX, impactVelZ);

  // Blend impact travel direction with push-away vector + forward bike momentum
  let throwDirX = 0;
  let throwDirZ = 0;
  if (awayLen > 0.08) {
    throwDirX += (awayX / awayLen) * 0.65;
    throwDirZ += (awayZ / awayLen) * 0.65;
  }
  if (velLen > 0.25) {
    throwDirX += (impactVelX / velLen) * 0.72;
    throwDirZ += (impactVelZ / velLen) * 0.72;
  }
  const yaw = agent.roamCity ? agent.root.rotation.y : agent.dirZ === 1 ? 0 : Math.PI;
  agent.fallYaw = yaw;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  throwDirX += sin * .28;
  throwDirZ += cos * .28;

  // Ensure a clean lateral separation so rider lands beside the tipped bike rather than on top of it
  const lateral = throwDirX*cos - throwDirZ*sin;
  const sideSign = (Math.abs(lateral) > .14 ? lateral : awayX*cos-awayZ*sin) >= 0 ? 1 : -1;
  if (Math.abs(lateral) < .36) {
    throwDirX += (sideSign*.48-lateral)*cos;
    throwDirZ -= (sideSign*.48-lateral)*sin;
  }

  const normLen = Math.hypot(throwDirX, throwDirZ) || 1;
  throwDirX /= normLen;
  throwDirZ /= normLen;

  const throwSpeed = THREE.MathUtils.clamp(2.5 + spd * 0.42, 2.9, 6.8);
  const launchVy = THREE.MathUtils.clamp(2.35 + spd * 0.22, 2.45, 4.35);

  // Local tip side: +1 tips top toward local -X, -1 tips toward local +X
  const bikeTipSide: 1 | -1 = sideSign > 0 ? -1 : 1;

  agent.riderState = 'FALLING';
  agent.riderStateTimerSec = 0;
  agent.currentSpeed = 0;
  agent.lateralVelX = 0;
  agent.postHitStopSec = 0;
  agent.blockedTimeSec = 0;
  agent.maneuver = 'CRUISE';
  agent.isSpeeding = false;

  agent.riderWorldX = ax + throwDirX * 0.22;
  agent.riderWorldZ = az + throwDirZ * 0.22;
  agent.riderAirY = 0.22;
  agent.riderVelX = throwDirX * throwSpeed;
  agent.riderVelY = launchVy;
  agent.riderVelZ = throwDirZ * throwSpeed;
  agent.riderWorldYaw = Math.atan2(throwDirX, throwDirZ);
  agent.riderPitch = 0.22;
  agent.riderRoll = sideSign * 0.16;
  agent.riderBounces = 0;
  agent.riderWalkPhase = 0;

  agent.bikeTipSide = bikeTipSide;
  agent.bikeTipRad = agent.rollRad ?? 0;
  agent.bikeTipYawOffset = 0;
  agent.bikeTipTargetYaw = bikeTipSide * THREE.MathUtils.clamp(0.28 + spd * 0.032, 0.28, 0.62);
  const slideSpeed = THREE.MathUtils.clamp(spd * 0.26, 0.9, 3.2);
  agent.bikeSlideVelX = throwDirX * slideSpeed * 0.55;
  agent.bikeSlideVelZ = throwDirZ * slideSpeed * 0.55;

  if (agent.seatedRiderGroup) {
    agent.seatedRiderGroup.visible = false;
  }
  if (agent.riderGroup) {
    agent.riderGroup.visible = true;
  }
  syncDismountedRiderTransform(agent, 0);
  return true;
}

function stepDownedMotorcyclist(agent: TrafficAgent, dtSec: number): void {
  // A roaming bike may be kilometres from its original straight spawn lane.
  const baseYaw = agent.fallYaw ?? agent.root.rotation.y;
  const left = agent.roamCity ? -Infinity : agent.roadMinX ?? DEFAULT_ROAD_MIN_X;
  const right = agent.roamCity ? Infinity : agent.roadMaxX ?? DEFAULT_ROAD_MAX_X;
  const minZ = agent.roamCity ? -Infinity : agent.minZ;
  const maxZ = agent.roamCity ? Infinity : agent.maxZ;
  const minRoadX = left + agent.halfWidth, maxRoadX = right - agent.halfWidth;
  const riderMinX = left - 1.35, riderMaxX = right + 1.35;
  const tipSide = agent.bikeTipSide ?? 1;
  const targetTipRad = tipSide * MOTOR_TIP_ANGLE_RAD;
  const limbs = agent.riderLimbs;

  agent.currentSpeed = 0;
  agent.lateralVelX = 0;

  // Turn off brake lights while motorcycle is downed on asphalt
  if (agent.brakeLights) {
    for (let bl = 0; bl < agent.brakeLights.length; bl += 1) {
      agent.brakeLights[bl].visible = false;
    }
  }
  if (agent.brakeMaterial) {
    agent.brakeMaterial.emissiveIntensity = 0.25;
  }

  // Apply damped asphalt skid to the fallen motorcycle during FALLING / DOWN
  if (agent.riderState === 'FALLING' || agent.riderState === 'DOWN') {
    const slideDecay = Math.exp(-5.4 * dtSec);
    const sx = agent.bikeSlideVelX ?? 0;
    const sz = agent.bikeSlideVelZ ?? 0;
    if (Math.abs(sx) > 0.01 || Math.abs(sz) > 0.01) {
      const beforeX = agent.root.position.x, beforeZ = agent.root.position.z;
      agent.root.position.x = THREE.MathUtils.clamp(
        agent.root.position.x + sx * dtSec,
        minRoadX,
        maxRoadX
      );
      agent.root.position.z = THREE.MathUtils.clamp(
        agent.root.position.z + sz * dtSec,
        minZ + 2,
        maxZ - 2
      );
      if (agent.roamCity) {
        agent.skidX = (agent.skidX ?? 0) + (agent.root.position.x-beforeX);
        agent.skidZ = (agent.skidZ ?? 0) + (agent.root.position.z-beforeZ);
        seatTrafficAgentOnGround(agent);
      }
      agent.bikeSlideVelX = sx * slideDecay;
      agent.bikeSlideVelZ = sz * slideDecay;
    }
    const tipLerp = Math.min(1, dtSec * 9.5);
    agent.bikeTipRad = THREE.MathUtils.lerp(agent.bikeTipRad ?? 0, targetTipRad, tipLerp);
    agent.bikeTipYawOffset = THREE.MathUtils.lerp(
      agent.bikeTipYawOffset ?? 0,
      agent.bikeTipTargetYaw ?? 0,
      Math.min(1, dtSec * 6.5)
    );
  }

  let walkBobY = 0;

  if (agent.riderState === 'FALLING') {
    const airDrag = Math.exp(-0.95 * dtSec);
    agent.riderVelX = (agent.riderVelX ?? 0) * airDrag;
    agent.riderVelZ = (agent.riderVelZ ?? 0) * airDrag;
    agent.riderVelY = (agent.riderVelY ?? 0) - 13.5 * dtSec;

    agent.riderWorldX = THREE.MathUtils.clamp(
      (agent.riderWorldX ?? agent.root.position.x) + agent.riderVelX * dtSec,
      riderMinX,
      riderMaxX
    );
    agent.riderWorldZ = THREE.MathUtils.clamp(
      (agent.riderWorldZ ?? agent.root.position.z) + agent.riderVelZ * dtSec,
      minZ + 1,
      maxZ - 1
    );
    agent.riderAirY = (agent.riderAirY ?? 0) + agent.riderVelY * dtSec;

    // Tumble smoothly into horizontal sprawl on asphalt
    agent.riderPitch = Math.min(Math.PI * 0.495, (agent.riderPitch ?? 0) + dtSec * 3.8);
    agent.riderRoll = THREE.MathUtils.lerp(agent.riderRoll ?? 0, tipSide * 0.24, Math.min(1, dtSec * 5.5));

    if (limbs) {
      limbs.leftArm.rotation.set(-2.15, 0, -0.52);
      limbs.rightArm.rotation.set(-1.95, 0, 0.58);
      limbs.leftLeg.rotation.set(-0.34, 0, -0.18);
      limbs.rightLeg.rotation.set(0.38, 0, 0.22);
    }

    if (agent.riderAirY <= 0) {
      agent.riderAirY = 0;
      const bounces = agent.riderBounces ?? 0;
      if (Math.abs(agent.riderVelY) > 1.75 && bounces < 1) {
        agent.riderVelY = Math.abs(agent.riderVelY) * 0.28;
        agent.riderVelX *= 0.45;
        agent.riderVelZ *= 0.45;
        agent.riderBounces = bounces + 1;
      } else {
        agent.riderVelY = 0;
        agent.riderVelX *= 0.28;
        agent.riderVelZ *= 0.28;
        agent.riderState = 'DOWN';
        agent.riderStateTimerSec = 2.05;
      }
    }
  } else if (agent.riderState === 'DOWN') {
    const skidDecay = Math.exp(-8.5 * dtSec);
    agent.riderVelX = (agent.riderVelX ?? 0) * skidDecay;
    agent.riderVelZ = (agent.riderVelZ ?? 0) * skidDecay;
    agent.riderWorldX = THREE.MathUtils.clamp(
      (agent.riderWorldX ?? agent.root.position.x) + agent.riderVelX * dtSec,
      riderMinX,
      riderMaxX
    );
    agent.riderWorldZ = THREE.MathUtils.clamp(
      (agent.riderWorldZ ?? agent.root.position.z) + agent.riderVelZ * dtSec,
      minZ + 1,
      maxZ - 1
    );
    agent.riderAirY = 0;
    agent.riderPitch = THREE.MathUtils.lerp(agent.riderPitch ?? Math.PI * 0.495, Math.PI * 0.495, Math.min(1, dtSec * 9));
    agent.riderRoll = THREE.MathUtils.lerp(agent.riderRoll ?? 0, tipSide * 0.16, Math.min(1, dtSec * 6));

    const groanWave = Math.sin((agent.riderStateTimerSec ?? 0) * 5.2) * 0.08;
    if (limbs) {
      limbs.leftArm.rotation.set(-1.35 + groanWave, 0, -0.45);
      limbs.rightArm.rotation.set(-1.12 - groanWave, 0, 0.52);
      limbs.leftLeg.rotation.set(0.12, 0, -0.14);
      limbs.rightLeg.rotation.set(-0.16, 0, 0.18);
    }

    agent.riderStateTimerSec = Math.max(0, (agent.riderStateTimerSec ?? 0) - dtSec);
    if (agent.riderStateTimerSec <= 0) {
      agent.riderState = 'GETTING_UP';
      agent.riderStateTimerSec = 0.88;
    }
  } else if (agent.riderState === 'GETTING_UP') {
    agent.riderStateTimerSec = Math.max(0, (agent.riderStateTimerSec ?? 0) - dtSec);
    const p = smoothstep01(1 - agent.riderStateTimerSec / 0.88);
    agent.riderAirY = 0;
    agent.riderPitch = (1 - p) * Math.PI * 0.495;
    agent.riderRoll = (1 - p) * tipSide * 0.16;

    if (limbs) {
      // Push off asphalt with arms then return smoothly to neutral standing pose
      const pushArc = Math.sin(p * Math.PI);
      limbs.leftArm.rotation.set(-0.95 * pushArc, 0, -0.18 * (1 - p));
      limbs.rightArm.rotation.set(-0.95 * pushArc, 0, 0.18 * (1 - p));
      limbs.leftLeg.rotation.set(0.32 * pushArc, 0, 0);
      limbs.rightLeg.rotation.set(-0.24 * pushArc, 0, 0);
    }

    if (agent.riderStateTimerSec <= 0) {
      agent.riderState = 'WALKING_TO_BIKE';
      agent.riderStateTimerSec = 6.0;
      agent.riderPitch = 0;
      agent.riderRoll = 0;
    }
  } else if (agent.riderState === 'WALKING_TO_BIKE') {
    agent.riderStateTimerSec = Math.max(0, (agent.riderStateTimerSec ?? 0) - dtSec);
    agent.riderAirY = 0;
    agent.riderPitch = 0;
    agent.riderRoll = 0;

    // Stand point right beside the tipped motorcycle's saddle
    const rootYaw = baseYaw + (agent.bikeTipYawOffset ?? 0);
    const localStandX = tipSide * 0.56;
    const localStandZ = -0.08;
    const targetX =
      agent.root.position.x + localStandX * Math.cos(rootYaw) + localStandZ * Math.sin(rootYaw);
    const targetZ =
      agent.root.position.z - localStandX * Math.sin(rootYaw) + localStandZ * Math.cos(rootYaw);

    const curX = agent.riderWorldX ?? targetX;
    const curZ = agent.riderWorldZ ?? targetZ;
    const toX = targetX - curX;
    const toZ = targetZ - curZ;
    const dist = Math.hypot(toX, toZ);

    if (dist <= 0.16 || agent.riderStateTimerSec <= 0) {
      agent.riderWorldX = targetX;
      agent.riderWorldZ = targetZ;
      agent.riderState = 'REMOUNTING';
      agent.riderStateTimerSec = 0.96;
    } else {
      const walkSpeed = 2.25;
      const step = Math.min(dist, walkSpeed * dtSec);
      agent.riderWorldX = curX + (toX / dist) * step;
      agent.riderWorldZ = curZ + (toZ / dist) * step;
      const desiredYaw = Math.atan2(toX, toZ);
      const yawDiff = wrapAngleDelta(desiredYaw - (agent.riderWorldYaw ?? desiredYaw));
      agent.riderWorldYaw = (agent.riderWorldYaw ?? desiredYaw) + yawDiff * Math.min(1, dtSec * 10);

      const walkPhase = (agent.riderWalkPhase ?? 0) + dtSec * 9.5;
      agent.riderWalkPhase = walkPhase;
      const swing = Math.sin(walkPhase);
      walkBobY = Math.abs(swing) * 0.045;
      if (limbs) {
        limbs.leftLeg.rotation.set(swing * 0.62, 0, 0);
        limbs.rightLeg.rotation.set(-swing * 0.62, 0, 0);
        limbs.leftArm.rotation.set(-swing * 0.48, 0, 0);
        limbs.rightArm.rotation.set(swing * 0.48, 0, 0);
      }
    }
  } else if (agent.riderState === 'REMOUNTING') {
    agent.riderStateTimerSec = Math.max(0, (agent.riderStateTimerSec ?? 0) - dtSec);
    const p = THREE.MathUtils.clamp(1 - agent.riderStateTimerSec / 0.96, 0, 1);

    if (p < 0.55) {
      // Phase A: lean slightly & lift tipped motorcycle upright
      const t = smoothstep01(p / 0.55);
      agent.bikeTipRad = THREE.MathUtils.lerp(targetTipRad, 0, t);
      agent.bikeTipYawOffset = THREE.MathUtils.lerp(agent.bikeTipTargetYaw ?? 0, 0, t);
      const faceBikeYaw = Math.atan2(
        agent.root.position.x - (agent.riderWorldX ?? agent.root.position.x),
        agent.root.position.z - (agent.riderWorldZ ?? agent.root.position.z)
      );
      const yawDiff = wrapAngleDelta(faceBikeYaw - (agent.riderWorldYaw ?? faceBikeYaw));
      agent.riderWorldYaw = (agent.riderWorldYaw ?? faceBikeYaw) + yawDiff * Math.min(1, dtSec * 10);
      agent.riderPitch = Math.sin(t * Math.PI) * 0.22;
      agent.riderRoll = 0;
      if (limbs) {
        limbs.leftArm.rotation.set(-0.92 * Math.sin(t * Math.PI * 0.85), 0, 0);
        limbs.rightArm.rotation.set(-0.92 * Math.sin(t * Math.PI * 0.85), 0, 0);
        limbs.leftLeg.rotation.set(0.12 * (1 - t), 0, 0);
        limbs.rightLeg.rotation.set(-0.12 * (1 - t), 0, 0);
      }
    } else {
      // Phase B: swing leg over saddle & settle onto bike
      const t = smoothstep01((p - 0.55) / 0.45);
      agent.bikeTipRad = 0;
      agent.bikeTipYawOffset = 0;
      agent.riderWorldX = THREE.MathUtils.lerp(
        agent.riderWorldX ?? agent.root.position.x,
        agent.root.position.x,
        Math.min(1, dtSec * 12 + t * 0.35)
      );
      agent.riderWorldZ = THREE.MathUtils.lerp(
        agent.riderWorldZ ?? agent.root.position.z,
        agent.root.position.z,
        Math.min(1, dtSec * 12 + t * 0.35)
      );
      const yawDiff = wrapAngleDelta(baseYaw - (agent.riderWorldYaw ?? baseYaw));
      agent.riderWorldYaw = (agent.riderWorldYaw ?? baseYaw) + yawDiff * Math.min(1, dtSec * 12);
      agent.riderPitch = 0.08 * t;
      agent.riderAirY = Math.sin(t * Math.PI) * 0.16;
      if (limbs) {
        limbs.leftArm.rotation.set(-0.75 * t, 0, 0);
        limbs.rightArm.rotation.set(-0.75 * t, 0, 0);
        limbs.leftLeg.rotation.set(-0.65 * Math.sin(t * Math.PI), 0, -0.35 * Math.sin(t * Math.PI));
        limbs.rightLeg.rotation.set(0.15 * t, 0, 0);
      }
    }

    if (agent.riderStateTimerSec <= 0) {
      resetTrafficMotorcyclistToRiding(agent);
      agent.knockdownCooldownSec = 2.6;
      agent.targetLaneX = agent.laneX;
      agent.maneuver = 'CRUISE';
      agent.root.rotation.y = baseYaw;
      return;
    }
  }

  // Apply tipped bike root yaw & pitchGroup roll/elevation (flush on asphalt, never underground)
  const tipRad = agent.bikeTipRad ?? 0;
  const tipFrac = THREE.MathUtils.clamp(Math.abs(tipRad) / MOTOR_TIP_ANGLE_RAD, 0, 1);
  agent.root.rotation.y = baseYaw + (agent.bikeTipYawOffset ?? 0);
  if (agent.pitchGroup) {
    agent.pitchGroup.rotation.x = 0;
    agent.pitchGroup.rotation.z = tipRad;
    agent.pitchGroup.position.y = 0.17 * tipFrac;
    agent.pitchGroup.position.x = -tipSide * 0.12 * tipFrac;
  }

  syncDismountedRiderTransform(agent, walkBobY);
}

function computeObbAabbHalfExtents(
  obs: Pick<TrafficVehicleObstacle, 'yaw' | 'halfWidth' | 'halfLength'>
): { halfX: number; halfZ: number } {
  const cY = Math.abs(Math.cos(obs.yaw));
  const sY = Math.abs(Math.sin(obs.yaw));
  return {
    halfX: obs.halfWidth * cY + obs.halfLength * sY,
    halfZ: obs.halfLength * cY + obs.halfWidth * sY,
  };
}

/**
 * Checks whether a candidate lateral position `candidateX` is safely inside road
 * curbs and free of same-direction, oncoming, pedestrian, parked-vehicle, or player
 * collisions over the requested longitudinal window `[ -checkBackZ, +checkFrontZ ]` along `self.dirZ`.
 */
function isLaneCorridorClear(
  agents: readonly TrafficAgent[],
  selfIndex: number,
  candidateX: number,
  checkBackZ: number,
  checkFrontZ: number,
  player?: TrafficPlayerInput,
  requireClearOfPlayer = false,
  pedestrians?: readonly TrafficPedestrianInput[],
  vehicleObstacles?: readonly TrafficVehicleObstacle[],
  extraOpts?: {
    latPad?: number;
    shoulderAllowance?: number;
    checkSideSwipeFromX?: number;
  }
): boolean {
  const self = agents[selfIndex];
  const latPad = extraOpts?.latPad ?? 0.36;
  const shoulderAllowance = extraOpts?.shoulderAllowance ?? 0;
  const sideSwipeFromX = extraOpts?.checkSideSwipeFromX;
  const minRoadX = (self.roadMinX ?? DEFAULT_ROAD_MIN_X) + self.halfWidth - shoulderAllowance;
  const maxRoadX = (self.roadMaxX ?? DEFAULT_ROAD_MAX_X) - self.halfWidth + shoulderAllowance;
  if (candidateX < minRoadX || candidateX > maxRoadX) {
    return false;
  }

  const az = self.root.position.z;
  const loopLen = Math.max(20, self.maxZ - self.minZ);
  const sweepMinX =
    sideSwipeFromX !== undefined ? Math.min(sideSwipeFromX, candidateX) : candidateX;
  const sweepMaxX =
    sideSwipeFromX !== undefined ? Math.max(sideSwipeFromX, candidateX) : candidateX;

  if (requireClearOfPlayer && player && player.groundY < 1.55) {
    const pForward = (player.z - az) * self.dirZ;
    if (
      pForward > -(self.halfLength + 1.5) &&
      pForward < checkFrontZ &&
      Math.abs(player.x - candidateX) < self.halfWidth + 0.72
    ) {
      return false;
    }
  }

  if (pedestrians && pedestrians.length > 0) {
    for (let k = 0; k < pedestrians.length; k += 1) {
      const ped = pedestrians[k];
      const pedR = ped.radius ?? 0.36;
      const pedForward = (ped.z - az) * self.dirZ;
      if (
        pedForward > -(self.halfLength + 1.4) &&
        pedForward < checkFrontZ + 1.2 &&
        Math.abs(ped.x - candidateX) < self.halfWidth + pedR + 0.65
      ) {
        return false;
      }
    }
  }

  if (vehicleObstacles && vehicleObstacles.length > 0) {
    const selfY = self.root.position.y;
    for (let v = 0; v < vehicleObstacles.length; v += 1) {
      const obs = vehicleObstacles[v];
      if (Math.abs(obs.y - selfY) > 1.8) continue;
      const { halfX, halfZ } = computeObbAabbHalfExtents(obs);
      let obsForward = (obs.z - az) * self.dirZ;
      if (obsForward > loopLen * 0.5) obsForward -= loopLen;
      if (obsForward < -loopLen * 0.5) obsForward += loopLen;
      if (Math.abs(obs.x - candidateX) < self.halfWidth + halfX + latPad) {
        if (obsForward > -(checkBackZ + halfZ) && obsForward < checkFrontZ + halfZ) {
          return false;
        }
      }
      if (
        sideSwipeFromX !== undefined &&
        Math.abs(obsForward) < self.halfLength + halfZ - 0.05 &&
        obs.x + halfX > sweepMinX - self.halfWidth - 0.12 &&
        obs.x - halfX < sweepMaxX + self.halfWidth + 0.12
      ) {
        return false;
      }
    }
  }

  for (let j = 0; j < agents.length; j += 1) {
    if (j === selfIndex) continue;
    const other = agents[j];
    if (isTrafficAgentInactive(other)) continue;
    const otherX = other.root.position.x;
    const otherTargetX = other.targetLaneX ?? other.laneX;
    const minLatClear = self.halfWidth + other.halfWidth + latPad;

    let forwardDelta = (other.root.position.z - az) * self.dirZ;
    // Wrap signed delta to [-loopLen/2, +loopLen/2]
    if (forwardDelta > loopLen * 0.5) forwardDelta -= loopLen;
    if (forwardDelta < -loopLen * 0.5) forwardDelta += loopLen;

    if (
      sideSwipeFromX !== undefined &&
      Math.abs(forwardDelta) < self.halfLength + other.halfLength - 0.05 &&
      otherX + other.halfWidth > sweepMinX - self.halfWidth - 0.12 &&
      otherX - other.halfWidth < sweepMaxX + self.halfWidth + 0.12
    ) {
      return false;
    }

    // Check against both other's current X and where other is actively steering
    const overlapsLat =
      Math.abs(otherX - candidateX) < minLatClear ||
      Math.abs(otherTargetX - candidateX) < minLatClear;
    if (!overlapsLat) continue;

    const backMargin = checkBackZ + other.halfLength;
    const frontMargin =
      other.dirZ === self.dirZ
        ? checkFrontZ + other.halfLength
        : checkFrontZ + other.halfLength + Math.max(8.5, other.currentSpeed * 1.7);

    if (forwardDelta > -backMargin && forwardDelta < frontMargin) {
      return false;
    }
  }

  return true;
}

function isReverseCorridorClear(
  agents: readonly TrafficAgent[],
  selfIndex: number,
  backDist: number,
  player?: TrafficPlayerInput,
  pedestrians?: readonly TrafficPedestrianInput[],
  vehicleObstacles?: readonly TrafficVehicleObstacle[]
): boolean {
  const self = agents[selfIndex];
  const ax = self.root.position.x;
  const az = self.root.position.z;
  const loopLen = Math.max(20, self.maxZ - self.minZ);

  if (player && !player.inVehicle && player.groundY < 1.55) {
    const pBack = -(player.z - az) * self.dirZ;
    if (
      pBack > self.halfLength - 0.2 &&
      pBack < self.halfLength + backDist + 0.6 &&
      Math.abs(player.x - ax) < self.halfWidth + 0.65
    ) {
      return false;
    }
  }

  if (pedestrians && pedestrians.length > 0) {
    for (let k = 0; k < pedestrians.length; k += 1) {
      const ped = pedestrians[k];
      const pedR = ped.radius ?? 0.36;
      const pBack = -(ped.z - az) * self.dirZ;
      if (
        pBack > self.halfLength - 0.2 &&
        pBack < self.halfLength + backDist + pedR + 0.45 &&
        Math.abs(ped.x - ax) < self.halfWidth + pedR + 0.4
      ) {
        return false;
      }
    }
  }

  if (vehicleObstacles && vehicleObstacles.length > 0) {
    const selfY = self.root.position.y;
    for (let v = 0; v < vehicleObstacles.length; v += 1) {
      const obs = vehicleObstacles[v];
      if (Math.abs(obs.y - selfY) > 1.8) continue;
      const { halfX, halfZ } = computeObbAabbHalfExtents(obs);
      if (Math.abs(obs.x - ax) >= self.halfWidth + halfX + 0.3) continue;
      let backDelta = -(obs.z - az) * self.dirZ;
      if (backDelta > loopLen * 0.5) backDelta -= loopLen;
      if (backDelta < -loopLen * 0.5) backDelta += loopLen;
      if (backDelta > self.halfLength - 0.2 && backDelta < self.halfLength + halfZ + backDist) {
        return false;
      }
    }
  }

  for (let j = 0; j < agents.length; j += 1) {
    if (j === selfIndex) continue;
    const other = agents[j];
    if (isTrafficAgentInactive(other)) continue;
    if (Math.abs(other.root.position.x - ax) >= self.halfWidth + other.halfWidth + 0.3) continue;
    let backDelta = -(other.root.position.z - az) * self.dirZ;
    if (backDelta > loopLen * 0.5) backDelta -= loopLen;
    if (backDelta < -loopLen * 0.5) backDelta += loopLen;
    if (
      backDelta > self.halfLength - 0.2 &&
      backDelta < self.halfLength + other.halfLength + backDist
    ) {
      return false;
    }
  }

  return true;
}

export interface SmartJamBypassOptions {
  player?: TrafficPlayerInput;
  pedestrians?: readonly TrafficPedestrianInput[];
  vehicleObstacles?: readonly TrafficVehicleObstacle[];
  allowOppositeLane: boolean;
  tightPass?: boolean;
  allowShoulderEdge?: boolean;
  extraBlockerX?: number;
  extraBlockerHalfWidth?: number;
}

/**
 * Full-road multi-corridor scanner for congested traffic NPCs: sweeps across the entire drivable
 * street width (plus optional opposite-lane borrowing when oncoming traffic is clear, tight gaps,
 * and curbside shoulder edge for gridlocked streets) and returns the safest, shortest open X lane.
 */
export function findSmartJamBypassLaneX(
  agents: readonly TrafficAgent[],
  selfIndex: number,
  options: SmartJamBypassOptions
): number | null {
  const self = agents[selfIndex];
  const ax = self.root.position.x;
  const roadMin = self.roadMinX ?? DEFAULT_ROAD_MIN_X;
  const roadMax = self.roadMaxX ?? DEFAULT_ROAD_MAX_X;
  const roadCenterX = (roadMin + roadMax) * 0.5;
  const ownSideSign = self.laneX >= roadCenterX ? 1 : -1;
  const latPad = options.tightPass ? 0.2 : 0.36;
  const shoulderAllowance = options.allowShoulderEdge
    ? self.kind === 'MOTOR'
      ? 0.52
      : 0.4
    : 0;

  const baseMinX = roadMin + self.halfWidth;
  const baseMaxX = roadMax - self.halfWidth;
  const scanMinX = baseMinX - shoulderAllowance;
  const scanMaxX = baseMaxX + shoulderAllowance;
  if (scanMaxX < scanMinX) return null;

  const candidates: number[] = [];
  if (options.extraBlockerX !== undefined) {
    const bHalfW = options.extraBlockerHalfWidth ?? 0.92;
    const edgeOff = bHalfW + self.halfWidth + latPad + 0.16;
    candidates.push(options.extraBlockerX + edgeOff, options.extraBlockerX - edgeOff);
  }
  const step = 0.45;
  for (let cx = scanMinX; cx <= scanMaxX + 1e-4; cx += step) {
    candidates.push(Math.min(scanMaxX, cx));
  }
  candidates.push(scanMaxX);

  const checkBackZ = self.halfLength + (options.tightPass ? 1.2 : 1.8);
  const checkFrontZ = self.halfLength + (options.tightPass ? 7.5 : 10.5);

  let bestX: number | null = null;
  let bestScore = Infinity;

  for (let cIdx = 0; cIdx < candidates.length; cIdx += 1) {
    const candX = candidates[cIdx];
    if (candX < scanMinX || candX > scanMaxX) continue;
    if (Math.abs(candX - ax) < 0.65) continue;

    const sideSigned = (candX - roadCenterX) * ownSideSign;
    if (!options.allowOppositeLane && sideSigned < -0.25) continue;

    const clear = isLaneCorridorClear(
      agents,
      selfIndex,
      candX,
      checkBackZ,
      checkFrontZ,
      options.player,
      Boolean(options.player && !options.player.inVehicle),
      options.pedestrians,
      options.vehicleObstacles,
      {
        latPad,
        shoulderAllowance,
        checkSideSwipeFromX: ax,
      }
    );
    if (!clear) continue;

    const onShoulder = candX < baseMinX - 0.02 || candX > baseMaxX + 0.02;
    const lanePenalty = onShoulder
      ? 4.2
      : sideSigned >= 0.25
        ? 0
        : sideSigned >= -0.25
          ? 1.2
          : 3.2;
    const score = lanePenalty + Math.abs(candX - ax) * 0.55;
    if (score < bestScore) {
      bestScore = score;
      bestX = candX;
    }
  }

  return bestX;
}

/**
 * Evaluates real-time road openness (0.0 = macet/congested .. 1.0 = jalan lengang/sepi)
 * over the next ~60m ahead of `agents[selfIndex]` along its travel direction so reckless
 * speeding ("ugal-ugalan") cars organically appear and surge when the corridor opens up
 * and calm down when traffic gets crowded.
 */
export function evaluateCorridorOpenness(
  agents: readonly TrafficAgent[],
  selfIndex: number,
  pedestrians?: readonly TrafficPedestrianInput[],
  vehicleObstacles?: readonly TrafficVehicleObstacle[]
): number {
  const self = agents[selfIndex];
  const az = self.root.position.z;
  const minRoadX = self.roadMinX ?? DEFAULT_ROAD_MIN_X;
  const maxRoadX = self.roadMaxX ?? DEFAULT_ROAD_MAX_X;
  const loopLen = Math.max(20, self.maxZ - self.minZ);

  let congestion = 0;

  for (let j = 0; j < agents.length; j += 1) {
    if (j === selfIndex) continue;
    const other = agents[j];
    if (isTrafficAgentInactive(other)) continue;
    const ox = other.root.position.x;
    if (ox < minRoadX - 1.0 || ox > maxRoadX + 1.0) continue;

    let fwd = (other.root.position.z - az) * self.dirZ;
    if (fwd > loopLen * 0.5) fwd -= loopLen;
    if (fwd < -loopLen * 0.5) fwd += loopLen;

    if (other.dirZ === self.dirZ) {
      if (fwd > 0 && fwd < 52) {
        congestion += fwd < 24 ? 0.34 : 0.2;
        if (other.currentSpeed < 1.8) {
          congestion += 0.24;
        }
      }
    } else if (fwd > 0 && fwd < 38) {
      // Dense oncoming traffic reduces safe weaving room
      congestion += 0.14;
    }
  }

  if (vehicleObstacles && vehicleObstacles.length > 0) {
    const selfY = self.root.position.y;
    for (let v = 0; v < vehicleObstacles.length; v += 1) {
      const obs = vehicleObstacles[v];
      if (Math.abs(obs.y - selfY) > 1.8) continue;
      if (obs.x < minRoadX - 1.0 || obs.x > maxRoadX + 1.0) continue;
      let fwd = (obs.z - az) * self.dirZ;
      if (fwd > loopLen * 0.5) fwd -= loopLen;
      if (fwd < -loopLen * 0.5) fwd += loopLen;
      if (fwd > -2.0 && fwd < 48) {
        congestion += 0.42;
      }
    }
  }

  if (pedestrians && pedestrians.length > 0) {
    for (let p = 0; p < pedestrians.length; p += 1) {
      const ped = pedestrians[p];
      if (ped.x < minRoadX - 0.8 || ped.x > maxRoadX + 0.8) continue;
      const fwd = (ped.z - az) * self.dirZ;
      if (fwd > -1.0 && fwd < 36) {
        congestion += 0.38;
      }
    }
  }

  return THREE.MathUtils.clamp(1 - congestion, 0, 1);
}

/**
 * Exact 2-pass 2D OBB-vs-circle collision resolver between a pedestrian NPC and every
 * active street traffic vehicle so NPCs never clip through stopped, swerving, or speeding
 * cars, angkots, or motorcycles, and report physical impact speed & push direction.
 */
export function resolveNpcAgainstTraffic(
  x: number,
  z: number,
  npcRadius: number,
  npcGroundY: number,
  agents: readonly TrafficAgent[]
): TrafficNpcCollisionResult {
  let rx = x;
  let rz = z;
  let blocked = false;
  let hitAgent: TrafficAgent | undefined;
  let bestImpactSpeed = 0;
  let bestPushDirX = 0;
  let bestPushDirZ = 0;

  for (let pass = 0; pass < 2; pass += 1) {
    let anyPush = false;
    for (let i = 0; i < agents.length; i += 1) {
      const a = agents[i];
      if (isTrafficAgentInactive(a)) continue;
      const baseY = a.root.position.y;
      if (Math.abs(npcGroundY - baseY) > 1.85) continue;

      const ax = a.root.position.x;
      const az = a.root.position.z;
      const dx = rx - ax;
      const dz = rz - az;
      const maxBroad = a.halfLength + npcRadius + 1.2;
      if (dx * dx + dz * dz > maxBroad * maxBroad) continue;

      // Vehicle local +Z is forward along (sin(yaw), cos(yaw)), local +X is right along (cos(yaw), -sin(yaw))
      const yaw = a.root.rotation.y;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const localX = dx * cosY - dz * sinY;
      const localZ = dx * sinY + dz * cosY;

      const clampedX = THREE.MathUtils.clamp(localX, -a.halfWidth, a.halfWidth);
      const clampedZ = THREE.MathUtils.clamp(localZ, -a.halfLength, a.halfLength);
      const lx = localX - clampedX;
      const lz = localZ - clampedZ;
      const distSq = lx * lx + lz * lz;

      if (distSq >= npcRadius * npcRadius) continue;

      let pLocalX = 0;
      let pLocalZ = 0;
      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = npcRadius - dist + 0.012;
        pLocalX = (lx / dist) * push;
        pLocalZ = (lz / dist) * push;
      } else {
        // NPC center fell inside vehicle OBB -> eject along shortest axis (or front bumper if vehicle is moving fast)
        const penRight = a.halfWidth - localX;
        const penLeft = a.halfWidth + localX;
        const penFront = a.halfLength - localZ;
        const penBack = a.halfLength + localZ;
        if (a.currentSpeed >= 3.5 && localZ >= -a.halfLength * 0.15) {
          pLocalZ = penFront + npcRadius + 0.02;
        } else {
          const minPen = Math.min(penRight, penLeft, penFront, penBack);
          if (minPen === penRight) pLocalX = penRight + npcRadius + 0.015;
          else if (minPen === penLeft) pLocalX = -(penLeft + npcRadius + 0.015);
          else if (minPen === penFront) pLocalZ = penFront + npcRadius + 0.015;
          else pLocalZ = -(penBack + npcRadius + 0.015);
        }
      }

      const worldPushX = pLocalX * cosY + pLocalZ * sinY;
      const worldPushZ = -pLocalX * sinY + pLocalZ * cosY;
      rx += worldPushX;
      rz += worldPushZ;
      blocked = true;
      anyPush = true;

      const pushMag = Math.hypot(worldPushX, worldPushZ) || 1;
      const nx = worldPushX / pushMag;
      const nz = worldPushZ / pushMag;

      const vx = a.lateralVelX ?? 0;
      const vz = a.dirZ * a.currentSpeed;
      const projSpeed = Math.max(0, vx * nx + vz * nz);
      const frontStrikeSpeed = localZ > -0.15 ? a.currentSpeed : 0;
      const impactSpeed = Math.max(projSpeed, frontStrikeSpeed);

      if (!hitAgent || impactSpeed >= bestImpactSpeed) {
        hitAgent = a;
        bestImpactSpeed = impactSpeed;
        bestPushDirX = nx;
        bestPushDirZ = nz;
      }
    }
    if (!anyPush) break;
  }

  return {
    x: rx,
    z: rz,
    blocked,
    hitAgent,
    impactSpeed: bestImpactSpeed,
    pushDirX: bestPushDirX,
    pushDirZ: bestPushDirZ,
  };
}

/**
 * Resolves solid circle-vs-AABB collision between the player and every active
 * street vehicle so the player cannot walk or clip through stopped or moving
 * cars, angkots, or motorcycles (and can cleanly stand on top of roofs if jumping).
 */
export function resolvePlayerAgainstTraffic(
  x: number,
  z: number,
  playerRadius: number,
  playerGroundY: number,
  agents: readonly TrafficAgent[],
  holdPlayer = false
): TrafficCollisionResult {
  let rx = x;
  let rz = z;
  let blocked = false;
  let roofY: number | null = null;
  let hitAgent: TrafficAgent | undefined;

  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < agents.length; i += 1) {
      const a = agents[i];
      if (isTrafficAgentInactive(a)) continue;
      const ax = a.root.position.x;
      const az = a.root.position.z;
      const baseY = a.root.position.y;
      if (Math.abs(playerGroundY - baseY) > 2.4) continue;
      const roofHeight = a.kind === 'MOTOR' ? 1.12 : 1.54;
      const vehicleTopY = baseY + roofHeight;

      const minX = ax - a.halfWidth;
      const maxX = ax + a.halfWidth;
      const minZ = az - a.halfLength;
      const maxZ = az + a.halfLength;

      const closestX = THREE.MathUtils.clamp(rx, minX, maxX);
      const closestZ = THREE.MathUtils.clamp(rz, minZ, maxZ);
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq >= playerRadius * playerRadius) {
        continue;
      }

      // Allow standing cleanly on top of car hood/roof if player jumped above it
      if (playerGroundY >= vehicleTopY - 0.34) {
        roofY = roofY === null ? vehicleTopY : Math.max(roofY, vehicleTopY);
        continue;
      }

      blocked = true;
      hitAgent = a;
      if (holdPlayer) {
        a.currentSpeed = 0;
        const yaw = a.root.rotation.y;
        a.root.position.x -= Math.sin(yaw) * 0.35;
        a.root.position.z -= Math.cos(yaw) * 0.35;
        continue;
      }
      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = playerRadius - dist + 0.008;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      } else {
        // Player center fell inside vehicle hull -> eject along minimum penetration axis
        const penLeft = Math.abs(rx - minX);
        const penRight = Math.abs(maxX - rx);
        const penBack = Math.abs(rz - minZ);
        const penFront = Math.abs(maxZ - rz);
        const minPen = Math.min(penLeft, penRight, penBack, penFront);
        if (minPen === penLeft) rx = minX - playerRadius - 0.01;
        else if (minPen === penRight) rx = maxX + playerRadius + 0.01;
        else if (minPen === penBack) rz = minZ - playerRadius - 0.01;
        else rz = maxZ + playerRadius + 0.01;
      }
    }
  }

  return { x: rx, z: rz, blocked, roofY, hitAgent };
}

/**
 * Exact 2D OBB-vs-OBB SAT collision resolver between a player-driven car and all moving
 * Jl. Dipati Ukur traffic vehicles so bumpers, trunks, and doors stop 100% flush with zero clipping.
 */
function getTrafficAgentObb(
  a: TrafficAgent,
  x: number,
  z: number,
  yaw: number
): CarObb2D {
  if (a.kind === 'MOTOR') {
    return { x, z, yaw, halfWidth: a.halfWidth, halfLength: a.halfLength };
  }
  const damageState = a.crashCarId ? getWorldCarDamageState(a.crashCarId) : null;
  return computeDeformedCarObb(x, z, yaw, a.halfWidth, a.halfLength, damageState, false);
}

export function resolveCarObbAgainstTraffic(
  car: CarObb2D,
  carGroundY: number,
  agents: readonly TrafficAgent[]
): TrafficCollisionResult {
  let rx = car.x;
  let rz = car.z;
  let blocked = false;
  let hitAgent: TrafficAgent | undefined;
  const hitAgents: TrafficAgent[] = [];

  for (let pass = 0; pass < 2; pass += 1) {
    let anyPush = false;
    for (let i = 0; i < agents.length; i += 1) {
      const a = agents[i];
      if (isTrafficAgentInactive(a)) continue;
      const baseY = a.root.position.y;
      if (Math.abs(carGroundY - baseY) > 1.8) continue;

      const ax = a.root.position.x;
      const az = a.root.position.z;
      const dx = rx - ax;
      const dz = rz - az;
      const maxDist = car.halfLength + a.halfLength + 1.5;
      if (dx * dx + dz * dz > maxDist * maxDist) continue;

      // Traffic agent root faces local +Z -> convert to -Z-forward yaw (+PI)
      const agentYaw = a.root.rotation.y + Math.PI;
      const agentObb = getTrafficAgentObb(a, ax, az, agentYaw);
      const res = resolveCarObbVsObb({ ...car, x: rx, z: rz }, agentObb);
      if (res.hit) {
        rx += res.pushX;
        rz += res.pushZ;
        blocked = true;
        anyPush = true;
        hitAgent = a;
        if (!hitAgents.includes(a)) {
          hitAgents.push(a);
        }
      }
    }
    if (!anyPush) break;
  }

  return { x: rx, z: rz, blocked, roofY: null, hitAgent, hitAgents };
}

function updateEmergencyLights(a: TrafficAgent, clampedDt: number) {
  const isCode3Emergency = !!a.emergencySirenActive;
  // Animate roof strobe lightbar & zero-cost additive halos for active Ambulance / Polisi vehicles
  if (a.emergencyRole && a.emergencyLightRig) {
    const rig = a.emergencyLightRig;
    a.emergencyFlashPhase =
      (a.emergencyFlashPhase ?? 0) + clampedDt * (isCode3Emergency ? 9.5 : 4.0);
    const cyc = a.emergencyFlashPhase % 2.0;
    const leftOn = isCode3Emergency
      ? cyc < 0.22 || (cyc >= 0.34 && cyc < 0.56)
      : cyc < 0.9;
    const rightOn = isCode3Emergency
      ? (cyc >= 1.0 && cyc < 1.22) || (cyc >= 1.34 && cyc < 1.56)
      : cyc >= 1.0 && cyc < 1.9;
    const centerOn =
      isCode3Emergency && ((cyc >= 0.62 && cyc < 0.78) || (cyc >= 1.62 && cyc < 1.78));

    rig.leftLensMat.emissiveIntensity = leftOn ? (isCode3Emergency ? 7.6 : 2.2) : 0.32;
    rig.rightLensMat.emissiveIntensity = rightOn ? (isCode3Emergency ? 7.6 : 2.2) : 0.32;
    if (rig.centerLensMat) {
      rig.centerLensMat.emissiveIntensity = centerOn ? 6.8 : 0.25;
    }
    if (rig.leftHalo) rig.leftHalo.visible = Boolean(isCode3Emergency && leftOn);
    if (rig.rightHalo) rig.rightHalo.visible = Boolean(isCode3Emergency && rightOn);
    if (rig.groundGlow && rig.groundGlowMat) {
      const showGlow = Boolean(isCode3Emergency && (leftOn || rightOn));
      rig.groundGlow.visible = showGlow;
      if (showGlow) {
        rig.groundGlowMat.color.setHex(
          a.emergencyRole === 'POLICE'
            ? leftOn
              ? 0x2563eb
              : 0xef4444
            : leftOn
              ? 0xef4444
              : 0xffffff
        );
        rig.groundGlowMat.opacity = 0.24;
      }
    }
  }
}

/**
 * Steps all Jl. Dipati Ukur vehicles with realistic Bandung street AI:
 * - Solid car-following spacing & emergency braking + klakson for blocking players
 * - Adaptive left/right swerve around players who keep blocking the lane
 * - Fast motorcycle lane-splitting / overtaking past slower cars & angkots
 * - Realistic steering yaw, motorcycle banking lean, suspension dive, wheel spin & brake glow
 * - Grounded, physically calibrated vehicle-vs-player ragdoll knockdowns
 * - Spatial Doppler & pass-by whoosh telemetry for street soundscape
 */
export function stepStreetTraffic(
  agents: readonly TrafficAgent[],
  dtSec: number,
  player?: TrafficPlayerInput,
  pedestrians?: readonly TrafficPedestrianInput[],
  vehicleObstacles?: readonly TrafficVehicleObstacle[],
  trafficDensityLevel?: number,
  replayCity = false
): TrafficFrameResult {
  const clampedDt = Math.min(0.08, Math.max(0, dtSec));
  const effectiveDensity = THREE.MathUtils.clamp(trafficDensityLevel ?? 0.45, 0, 1);
  const trafficDensity: TrafficDensityState = {
    level: effectiveDensity,
    phase: effectiveDensity >= 0.66 ? 'HEAVY' : effectiveDensity <= 0.32 ? 'LIGHT' : 'NORMAL',
  };
  const heavyFactor = THREE.MathUtils.clamp((effectiveDensity - 0.58) / 0.42, 0, 1);
  const horns: TrafficHornEvent[] = [];
  const obstacleImpacts: TrafficObstacleImpactEvent[] = [];
  const brakeScreeches: TrafficBrakeScreechEvent[] = [];
  let hit: TrafficHitEvent | null = null;
  let nearestCar: NearestVehicleAudioSample | null = null;
  let nearestMotor: NearestVehicleAudioSample | null = null;
  let nearestEmergency: NearestEmergencyAudioSample | null = null;
  let passBy: TrafficPassByEvent | null = null;

  for (let seatIdx = 0; seatIdx < agents.length; seatIdx += 1) {
    if (!agents[seatIdx].roamCity) seatTrafficAgentOnGround(agents[seatIdx]);
  }

  const playerOnRoad = Boolean(player && isPlayerOnStreetLevel(player));
  const canTriggerNewHit = Boolean(playerOnRoad && player && !player.isRagdoll && !player.inVehicle);

  // Track how many reckless ("ugal-ugalan") cars and emergency vehicles are currently active (cap at 1 each)
  let activeRecklessCount = 0;
  let activeEmergencyCount = 0;
  for (let r = 0; r < agents.length; r += 1) {
    const ra = agents[r];
    if (ra.emergencyRole && ra.emergencyActive !== false) {
      activeEmergencyCount += 1;
    }
    if (!isTrafficAgentInactive(ra) && ra.kind === 'CAR' && ra.driverStyle === 'RECKLESS') {
      activeRecklessCount += 1;
    }
  }

  for (let i = 0; i < agents.length; i += 1) {
    const a = agents[i];

    // City vehicles (including interpolated peers) skip the legacy DU driver below.
    // Animate the light bar and project siren Doppler along the actual heading here.
    if (a.roamCity && a.emergencyRole) {
      if (a.emergencyActive === false) continue;
      updateEmergencyLights(a, clampedDt);
      if (a.emergencySirenActive && player) {
        const dx = player.x - a.root.position.x, dz = player.z - a.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < (nearestEmergency?.dist ?? 74)) {
          const yaw = a.root.rotation.y;
          const approach = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) * a.currentSpeed / Math.max(.5, 10 * dist);
          nearestEmergency = { dist, role: a.emergencyRole, approachNorm: THREE.MathUtils.clamp(approach, -1, 1), sirenActive: true };
        }
      }
    }

    // A viewer still animates the rider, but must not respawn or move a host vehicle.
    if (replayCity && a.roamCity) {
      if (a.kind === 'MOTOR' && a.riderState && a.riderState !== 'RIDING') {
        stepDownedMotorcyclist(a, clampedDt);
      }
      continue;
    }
    // Intermittent emergency vehicle standby & dispatch lifecycle (Ambulance 118 / Polisi Patroli)
    if (a.emergencyRole && a.emergencyActive === false) {
      a.root.visible = false;
      a.currentSpeed = 0;
      a.lateralVelX = 0;
      a.root.position.z = a.minZ - 85;
      a.emergencyStandbySec = Math.max(0, (a.emergencyStandbySec ?? 30) - clampedDt);
      if (a.emergencyStandbySec <= 0 && activeEmergencyCount === 0) {
        const spawnZ = a.dirZ === 1 ? a.minZ : a.maxZ;
        let spawnClear = true;
        for (let j = 0; j < agents.length; j += 1) {
          if (i === j) continue;
          const b = agents[j];
          if (isTrafficAgentInactive(b) || b.dirZ !== a.dirZ) continue;
          if (Math.abs(b.root.position.x - a.laneX) > a.halfWidth + b.halfWidth + 0.5) continue;
          if (Math.abs(b.root.position.z - spawnZ) < a.halfLength + b.halfLength + 6.0) {
            spawnClear = false;
            break;
          }
        }
        if (spawnClear && vehicleObstacles && vehicleObstacles.length > 0) {
          const selfY = a.root.position.y;
          for (let v = 0; v < vehicleObstacles.length; v += 1) {
            const obs = vehicleObstacles[v];
            if (Math.abs(obs.y - selfY) > 1.8) continue;
            const { halfX, halfZ } = computeObbAabbHalfExtents(obs);
            if (
              Math.abs(obs.x - a.laneX) <= a.halfWidth + halfX + 0.55 &&
              Math.abs(obs.z - spawnZ) <= a.halfLength + halfZ + 6.0
            ) {
              spawnClear = false;
              break;
            }
          }
        }
        if (spawnClear) {
          a.emergencyActive = true;
          activeEmergencyCount += 1;
          a.emergencyDispatchCount = (a.emergencyDispatchCount ?? 0) + 1;
          const code3Roll = hashCooldownOffset(
            `${a.id}:em:${a.emergencyDispatchCount}:${Math.floor(a.vibPhase)}`
          );
          a.emergencySirenActive =
            a.emergencyDispatchCount === 1
              ? true
              : code3Roll < (a.emergencyRole === 'AMBULANCE' ? 0.72 : 0.58);
          a.root.position.x = a.laneX;
          a.root.position.z = spawnZ;
          seatTrafficAgentOnGround(a);
          a.root.rotation.y = a.dirZ === 1 ? 0 : Math.PI;
          a.targetLaneX = a.laneX;
          a.maneuver = 'CRUISE';
          a.lateralVelX = 0;
          a.jamTimeSec = 0;
          a.jamBackupTimerSec = 0;
          a.jamBypassTargetX = undefined;
          a.brakeHoldActive = false;
          a.brakeReactionSec = 0;
          a.brakePressure = 0;
          a.currentSpeed = a.emergencySirenActive ? a.cruiseSpeed * 0.85 : 6.4;
          a.root.visible = true;
          a.onWrapRepair?.();
        }
      }
      continue;
    }

    // Dynamic rush-hour surge pool: spawn off-screen (>=58m from player) when traffic swells
    if (a.isRushHourPool && a.roamCity) {
      const origin = a.poolOrigin ??= { laneX: a.laneX, dirZ: a.dirZ };
      if (a.poolActive && !a.fuelStop && effectiveDensity < (a.poolDensityThreshold ?? 0.62) - 0.12 &&
        (!player || Math.hypot(a.root.position.x - player.x, a.root.position.z - player.z) > 85)) {
        a.poolActive = false;
        a.cityRoute = undefined;
        a.laneX = origin.laneX;
        a.dirZ = origin.dirZ;
      }
    }
    if (a.isRushHourPool && a.poolActive === false) {
      a.root.visible = false;
      a.currentSpeed = 0;
      a.lateralVelX = 0;
      a.root.position.z = a.minZ - 85;
      const threshold = a.poolDensityThreshold ?? 0.62;
      if (effectiveDensity >= threshold) {
        const entryZ = a.dirZ === 1 ? a.minZ : a.maxZ;
        let spawnZ = entryZ;
        let spawnAllowed = true;
        if (player) {
          const upstreamZ = THREE.MathUtils.clamp(
            player.z - a.dirZ * 74,
            a.minZ + 2,
            a.maxZ - 2
          );
          if (Math.abs(upstreamZ - player.z) >= 62) {
            spawnZ = upstreamZ;
          } else if (Math.abs(entryZ - player.z) < 58) {
            spawnAllowed = false;
          }
        }
        if (spawnAllowed) {
          let spawnClear = true;
          for (let j = 0; j < agents.length; j += 1) {
            if (i === j) continue;
            const b = agents[j];
            if (isTrafficAgentInactive(b) || b.dirZ !== a.dirZ) continue;
            if (Math.abs(b.root.position.x - a.laneX) > a.halfWidth + b.halfWidth + 0.55) continue;
            if (Math.abs(b.root.position.z - spawnZ) < a.halfLength + b.halfLength + 7.5) {
              spawnClear = false;
              break;
            }
          }
          if (spawnClear && vehicleObstacles && vehicleObstacles.length > 0) {
            const selfY = a.root.position.y;
            for (let v = 0; v < vehicleObstacles.length; v += 1) {
              const obs = vehicleObstacles[v];
              if (Math.abs(obs.y - selfY) > 1.8) continue;
              const { halfX, halfZ } = computeObbAabbHalfExtents(obs);
              if (
                Math.abs(obs.x - a.laneX) <= a.halfWidth + halfX + 0.55 &&
                Math.abs(obs.z - spawnZ) <= a.halfLength + halfZ + 7.5
              ) {
                spawnClear = false;
                break;
              }
            }
          }
          if (spawnClear) {
            a.poolActive = true;
            a.root.position.set(a.laneX, a.root.position.y, spawnZ);
            seatTrafficAgentOnGround(a);
            a.root.rotation.y = a.dirZ === 1 ? 0 : Math.PI;
            a.targetLaneX = a.laneX;
            a.maneuver = 'CRUISE';
            a.lateralVelX = 0;
            a.jamTimeSec = 0;
            a.jamBackupTimerSec = 0;
            a.jamBypassTargetX = undefined;
            a.brakeHoldActive = false;
            a.brakeReactionSec = 0;
            a.brakePressure = 0;
            a.currentSpeed = a.cruiseSpeed * (a.kind === 'MOTOR' ? 0.85 : 0.72);
            a.root.visible = true;
            a.onWrapRepair?.();
          }
        }
      }
      continue;
    }
    if (!a.roamCity && a.hornCooldownSec > 0) {
      a.hornCooldownSec = Math.max(0, a.hornCooldownSec - clampedDt);
    }
    if ((a.overtakeCooldownSec ?? 0) > 0) {
      a.overtakeCooldownSec = Math.max(0, (a.overtakeCooldownSec ?? 0) - clampedDt);
    }
    if ((a.maneuverHoldSec ?? 0) > 0) {
      a.maneuverHoldSec = Math.max(0, (a.maneuverHoldSec ?? 0) - clampedDt);
    }
    if ((a.whooshCooldownSec ?? 0) > 0) {
      a.whooshCooldownSec = Math.max(0, (a.whooshCooldownSec ?? 0) - clampedDt);
    }
    if ((a.postHitStopSec ?? 0) > 0) {
      a.postHitStopSec = Math.max(0, (a.postHitStopSec ?? 0) - clampedDt);
    }
    if ((a.knockdownCooldownSec ?? 0) > 0) {
      a.knockdownCooldownSec = Math.max(0, (a.knockdownCooldownSec ?? 0) - clampedDt);
    }
    if ((a.screechCooldownSec ?? 0) > 0) {
      a.screechCooldownSec = Math.max(0, (a.screechCooldownSec ?? 0) - clampedDt);
    }
    if ((a.recklessCooldownSec ?? 0) > 0) {
      a.recklessCooldownSec = Math.max(0, (a.recklessCooldownSec ?? 0) - clampedDt);
    }
    if ((a.jamSearchCooldownSec ?? 0) > 0) {
      a.jamSearchCooldownSec = Math.max(0, (a.jamSearchCooldownSec ?? 0) - clampedDt);
    }
    if (a.targetLaneX === undefined) a.targetLaneX = a.laneX;
    if (a.maneuver === undefined) a.maneuver = 'CRUISE';
    if (a.driverStyle === undefined) a.driverStyle = 'NORMAL';

    // Downed motorcycle rider physics: fall/tumble, lie stunned, get up, walk back, lift bike & remount
    if (a.kind === 'MOTOR' && a.riderState && a.riderState !== 'RIDING') {
      stepDownedMotorcyclist(a, clampedDt);
      continue;
    }

    // City-roaming vehicles are advanced later along the full road network.
    if (a.roamCity || a.fuelStop) continue;

    const roadOpenness =
      a.kind === 'CAR' ? evaluateCorridorOpenness(agents, i, pedestrians, vehicleObstacles) : 1.0;

    // Manage road-condition-driven reckless ("ugal-ugalan") mode lifecycle for regular civilian cars
    if (a.kind === 'CAR' && !a.emergencyRole) {
      const personality = hashCooldownOffset(a.id);
      if (a.driverStyle === 'RECKLESS') {
        const currentTimer = a.recklessTimerSec ?? 18;
        // Congestion or heavy rush-hour drains reckless temperament 2.5x faster so jammed roads calm the driver down
        const drainRate = roadOpenness < 0.35 || heavyFactor > 0.35 ? 2.5 : 1.0;
        a.recklessTimerSec = Math.max(0, currentTimer - clampedDt * drainRate);
        if (a.recklessTimerSec <= 0) {
          a.driverStyle = 'NORMAL';
          a.recklessCooldownSec = 24 + personality * 22;
          activeRecklessCount = Math.max(0, activeRecklessCount - 1);
        }
      } else if (
        activeRecklessCount === 0 &&
        heavyFactor <= 0.35 &&
        (a.recklessCooldownSec ?? 0) <= 0 &&
        roadOpenness >= 0.65 &&
        a.currentSpeed >= a.cruiseSpeed * 0.7 &&
        a.maneuver === 'CRUISE'
      ) {
        // Periodic organic roll (~28% chance per check window) so reckless cars appear sometimes, not always
        const bucket = Math.floor(a.vibPhase * 0.08);
        const roll = hashCooldownOffset(`${a.id}:rk:${bucket}`);
        if (roll < 0.28) {
          a.driverStyle = 'RECKLESS';
          a.recklessTimerSec = 16 + personality * 12;
          activeRecklessCount += 1;
        } else {
          a.recklessCooldownSec = 10 + personality * 10;
        }
      }
    }

    const isReckless = a.kind === 'CAR' && !a.emergencyRole && a.driverStyle === 'RECKLESS';
    const isCode3Emergency = Boolean(a.emergencyRole && a.emergencySirenActive);

    const densitySpeedScale = a.emergencyRole
      ? 1.0
      : a.kind === 'MOTOR'
        ? 1 - heavyFactor * 0.2
        : 1 - heavyFactor * 0.38;
    let targetSpeed =
      a.emergencyRole && !a.emergencySirenActive
        ? Math.min(a.cruiseSpeed, 6.6)
        : a.cruiseSpeed * densitySpeedScale;
    let blockedByPlayer = false;
    let blockedByPedestrian = false;
    let blockedByObstacle = false;
    let blockedByTraffic = false;
    let urgentHazard = false;
    let minObstacleBumperGap = Infinity;
    let minHazardBumperGap = Infinity;
    let primaryBlockerX: number | undefined;
    let primaryBlockerHalfW: number | undefined;

    const az = a.root.position.z;
    const ax = a.root.position.x;

    // 1. Check if on-foot player (standing or ragdolled) is in front of or in contact with this vehicle
    if (playerOnRoad && player && !player.inVehicle) {
      const lateralDist = Math.abs(player.x - ax);
      const forwardDist = (player.z - az) * a.dirZ;
      const inHitHull =
        lateralDist < a.halfWidth + 0.4 &&
        Math.abs(player.z - az) < a.halfLength + 0.4;
      const inContactZone =
        lateralDist < a.halfWidth + 0.62 &&
        forwardDist > -(a.halfLength + 0.45) &&
        forwardDist < a.halfLength + 1.35;
      const ragdollAheadCone =
        player.isRagdoll &&
        lateralDist < a.halfWidth + 0.95 &&
        forwardDist > -(a.halfLength + 0.5) &&
        forwardDist < 12.0 + a.currentSpeed * 0.85;
      const isBehindRear = forwardDist <= -(a.halfLength * 0.65);
      const shouldHardStopContact =
        inContactZone && !isBehindRear && (!canTriggerNewHit || a.currentSpeed < 2.2);

      // Physical hit check when vehicle carries momentum into a standing player
      const evalImpact: PlayerVehicleImpactResult | null =
        canTriggerNewHit && !hit && a.currentSpeed >= 2.2 && inHitHull
          ? evaluatePlayerVehicleImpact({
              playerX: player.x,
              playerZ: player.z,
              vehicleX: ax,
              vehicleZ: az,
              dirZ: a.dirZ,
              halfWidth: a.halfWidth,
              halfLength: a.halfLength,
              speed: a.currentSpeed,
              lateralVelX: a.lateralVelX,
              isCar: a.kind !== 'MOTOR',
            })
          : null;

      if (evalImpact?.shouldRagdoll) {
        const speed = a.currentSpeed;
        const isCar = a.kind !== 'MOTOR';

        hit = {
          impactVelX: evalImpact.impactVelX,
          impactVelZ: evalImpact.impactVelZ,
          speed,
          isCar,
          vehicleX: ax,
          vehicleZ: az,
          pushOutX: evalImpact.pushOutX,
          pushOutZ: evalImpact.pushOutZ,
          hitZone: evalImpact.hitZone,
          launchUpVel: evalImpact.launchUpVel,
          ragdollDurationSec: evalImpact.ragdollDurationSec,
          impactIntensity: evalImpact.impactIntensity,
          agentId: a.id,
          crashCarId: a.crashCarId,
          hitAgent: a,
          emergencyRole: a.emergencyRole,
        };

        a.currentSpeed = 0;
        targetSpeed = 0;
        a.postHitStopSec = 2.6;
        a.lateralVelX = 0;
        blockedByPlayer = true;
        a.maneuver = 'CRUISE';
        a.targetLaneX = a.laneX;
        if (a.hornCooldownSec <= 0.4) {
          horns.push({
            x: ax,
            z: az,
            isMotorcycle: a.kind === 'MOTOR',
            urgent: true,
          });
          a.hornCooldownSec = 2.0;
        }
      } else if (
        shouldHardStopContact ||
        ragdollAheadCone ||
        (evalImpact && !evalImpact.shouldRagdoll && evalImpact.hitZone === 'SIDE_SWIPE')
      ) {
        blockedByPlayer = true;
        targetSpeed = 0;
        if (shouldHardStopContact || evalImpact?.hitZone === 'SIDE_SWIPE') {
          a.currentSpeed = 0;
          a.lateralVelX = 0;
          if (Math.sign((a.targetLaneX ?? ax) - ax) === Math.sign(player.x - ax)) {
            a.targetLaneX = ax;
          }
        }
        if (player.isRagdoll) {
          if (a.maneuver === 'AVOID_PLAYER') {
            a.maneuver = 'CRUISE';
            a.targetLaneX = ax;
          }
        }
      } else if (canTriggerNewHit && !isBehindRear) {
        const playerInForwardCone =
          lateralDist < a.halfWidth + 0.62 &&
          forwardDist > a.halfLength * 0.35 &&
          forwardDist < 8.6 + a.currentSpeed * 0.72;

        if (inHitHull || playerInForwardCone) {
          blockedByPlayer = true;
          a.blockedTimeSec += clampedDt;
          const playerGap = Math.max(0.05, forwardDist - a.halfLength - 0.35);
          if (playerGap < minHazardBumperGap) {
            minHazardBumperGap = playerGap;
          }
          if (playerGap < 4.0) {
            urgentHazard = true;
          }

          // Patience threshold before steering around a stubbornly blocking player:
          // Motorcycles react faster (~1.05s); cars/angkots wait & honk first (~1.95s)
          const swervePatienceSec = a.kind === 'MOTOR' ? 1.05 : 1.95;

          if (
            !inHitHull &&
            a.maneuver !== 'AVOID_PLAYER' &&
            a.blockedTimeSec >= swervePatienceSec &&
            forwardDist > a.halfLength + 0.65
          ) {
            const passOffset = a.halfWidth + (a.kind === 'MOTOR' ? 0.88 : 1.02);
            const candRight = player.x + passOffset;
            const candLeft = player.x - passOffset;
            // Prefer staying on own side of road centerline, else whichever has more road room
            const roadCenterX =
              ((a.roadMinX ?? DEFAULT_ROAD_MIN_X) + (a.roadMaxX ?? DEFAULT_ROAD_MAX_X)) * 0.5;
            const ownSideSign = a.laneX >= roadCenterX ? 1 : -1;
            const scoreCandidate = (cx: number): number => {
              const onOwnSide = (cx - roadCenterX) * ownSideSign >= 0 ? 0 : 3.2;
              return onOwnSide + Math.abs(cx - ax);
            };
            const orderedCands =
              scoreCandidate(candRight) <= scoreCandidate(candLeft)
                ? [candRight, candLeft]
                : [candLeft, candRight];

            for (const candX of orderedCands) {
              if (
                isLaneCorridorClear(
                  agents,
                  i,
                  candX,
                  a.halfLength + 1.8,
                  a.halfLength + 9.0,
                  player,
                  true,
                  pedestrians,
                  vehicleObstacles
                )
              ) {
                a.maneuver = 'AVOID_PLAYER';
                a.targetLaneX = candX;
                a.maneuverHoldSec = 1.65;
                if (a.hornCooldownSec <= 0.2) {
                  horns.push({
                    x: ax,
                    z: az,
                    isMotorcycle: a.kind === 'MOTOR',
                    urgent: false,
                  });
                  a.hornCooldownSec = 1.8;
                }
                break;
              }
            }
          }

          // While still in front of player (not yet laterally clear), brake cleanly & honk
          if (
            a.maneuver === 'AVOID_PLAYER' &&
            !inContactZone &&
            !inHitHull &&
            forwardDist > a.halfLength + 1.4
          ) {
            // Creep slowly while actively steering sideways around the player
            targetSpeed = Math.min(targetSpeed, a.kind === 'MOTOR' ? 2.4 : 1.5);
          } else {
            targetSpeed = 0;
            if (inHitHull) {
              a.currentSpeed = 0;
            }
          }

          if (a.hornCooldownSec <= 0) {
            horns.push({
              x: ax,
              z: az,
              isMotorcycle: a.kind === 'MOTOR',
              urgent: a.currentSpeed > 2.0,
            });
            a.hornCooldownSec = 1.65 + hashCooldownOffset(a.id) * 1.35;
          }
        }
      }
    }

    if ((a.postHitStopSec ?? 0) > 0) {
      targetSpeed = 0;
      a.currentSpeed = 0;
      blockedByPlayer = true;
    }

    // 1B. Yield realistically & brake progressively for crossing campus/street pedestrians ahead in lane
    if (pedestrians && pedestrians.length > 0) {
      const pedLookahead = isReckless
        ? 11.5 + a.currentSpeed * 0.85
        : 16.5 + a.currentSpeed * 1.25;
      const stopMargin = isReckless ? 0.9 : 1.65;
      const comfortDecel = isReckless ? 5.6 : 3.4;

      for (let pIdx = 0; pIdx < pedestrians.length; pIdx += 1) {
        const ped = pedestrians[pIdx];
        const pedR = ped.radius ?? 0.36;
        const latDist = Math.abs(ped.x - ax);
        const fwdDist = (ped.z - az) * a.dirZ;
        const bumperGap = fwdDist - a.halfLength - pedR;
        if (
          latDist < a.halfWidth + pedR + 0.62 &&
          bumperGap > -0.35 &&
          bumperGap < pedLookahead
        ) {
          blockedByPedestrian = true;
          a.blockedTimeSec = Math.max(a.blockedTimeSec, 0.3);
          const hazardGap = Math.max(0.05, bumperGap - 0.35);
          if (hazardGap < minHazardBumperGap) {
            minHazardBumperGap = hazardGap;
          }
          if (bumperGap <= stopMargin) {
            targetSpeed = 0;
            urgentHazard = true;
            // Only settle to 0 when already creeping nearly stopped (never teleport from high speed!)
            if (bumperGap <= 0.4 && a.currentSpeed < 0.45) {
              a.currentSpeed = 0;
            }
          } else {
            const avail = Math.max(0.2, bumperGap - stopMargin);
            const yieldSpeed = Math.sqrt(2 * comfortDecel * avail);
            targetSpeed = Math.min(targetSpeed, Math.min(a.cruiseSpeed, yieldSpeed));
          }
          if (bumperGap < 5.0 && a.currentSpeed > 3.2 && a.hornCooldownSec <= 0) {
            horns.push({
              x: ax,
              z: az,
              isMotorcycle: a.kind === 'MOTOR',
              urgent: bumperGap < 2.4 && a.currentSpeed > 4.5,
            });
            a.hornCooldownSec = isReckless ? 1.8 : 3.0;
          }
        }
      }
    }

    // 1C. Yield smoothly, brake, honk & adaptively swerve around parked/occupied player cars & motorcycles
    if (vehicleObstacles && vehicleObstacles.length > 0) {
      const selfY = a.root.position.y;
      const roadCenterX =
        ((a.roadMinX ?? DEFAULT_ROAD_MIN_X) + (a.roadMaxX ?? DEFAULT_ROAD_MAX_X)) * 0.5;
      const ownSideSign = a.laneX >= roadCenterX ? 1 : -1;

      for (let vIdx = 0; vIdx < vehicleObstacles.length; vIdx += 1) {
        const obs = vehicleObstacles[vIdx];
        if (Math.abs(obs.y - selfY) > 1.8) continue;
        const { halfX, halfZ } = computeObbAabbHalfExtents(obs);
        const latDist = Math.abs(obs.x - ax);
        const fwdDist = (obs.z - az) * a.dirZ;
        const bumperGap = fwdDist - a.halfLength - halfZ;

        if (
          latDist < a.halfWidth + halfX + 0.42 &&
          bumperGap > -2.0 &&
          bumperGap < 15.0 + a.currentSpeed * 0.85
        ) {
          if (bumperGap < minObstacleBumperGap) {
            minObstacleBumperGap = bumperGap;
            primaryBlockerX = obs.x;
            primaryBlockerHalfW = halfX;
          }
          const obsHazardGap = Math.max(0.05, bumperGap - 0.5);
          if (obsHazardGap < minHazardBumperGap) {
            minHazardBumperGap = obsHazardGap;
          }
          if (bumperGap < 3.6) {
            urgentHazard = true;
          }
          blockedByObstacle = true;
          if (bumperGap < 7.5) {
            a.blockedTimeSec += clampedDt;
          }

          if (bumperGap <= 1.6) {
            targetSpeed = 0;
            if (bumperGap <= 0.45 && a.currentSpeed < 2.2) {
              a.currentSpeed = 0;
            }
          } else {
            const yieldRatio = THREE.MathUtils.clamp((bumperGap - 1.6) / 9.5, 0, 1);
            targetSpeed = Math.min(targetSpeed, a.cruiseSpeed * yieldRatio * 0.68);
          }

          const nearPlayerForHorn =
            obs.isPlayerOccupied ||
            (player ? Math.hypot(player.x - ax, player.z - az) < 32 : false);
          if (bumperGap < 7.5 && nearPlayerForHorn && a.hornCooldownSec <= 0) {
            horns.push({
              x: ax,
              z: az,
              isMotorcycle: a.kind === 'MOTOR',
              urgent: bumperGap < 2.5 && a.currentSpeed > 2.0,
            });
            a.hornCooldownSec = 2.1 + hashCooldownOffset(a.id) * 1.4;
          }

          const swervePatienceSec = a.kind === 'MOTOR' ? 0.95 : 1.75;
          if (
            a.maneuver === 'CRUISE' &&
            a.blockedTimeSec >= swervePatienceSec &&
            bumperGap > 0.55
          ) {
            const passOffset = halfX + a.halfWidth + 0.72;
            const candRight = obs.x + passOffset;
            const candLeft = obs.x - passOffset;
            const scoreCandidate = (cx: number): number => {
              const onOwnSide = (cx - roadCenterX) * ownSideSign >= 0 ? 0 : 3.2;
              return onOwnSide + Math.abs(cx - ax);
            };
            const orderedCands =
              scoreCandidate(candRight) <= scoreCandidate(candLeft)
                ? [candRight, candLeft]
                : [candLeft, candRight];

            for (const candX of orderedCands) {
              if (
                isLaneCorridorClear(
                  agents,
                  i,
                  candX,
                  a.halfLength + 1.8,
                  a.halfLength + halfZ + 8.5,
                  player,
                  !player?.inVehicle,
                  pedestrians,
                  vehicleObstacles
                )
              ) {
                a.maneuver = 'AVOID_PLAYER';
                a.targetLaneX = candX;
                a.maneuverHoldSec = 1.9;
                break;
              }
            }
          }
        }
      }
    }

    if (!blockedByPlayer && !blockedByObstacle) {
      a.blockedTimeSec = Math.max(0, a.blockedTimeSec - clampedDt * 1.6);
    }

    // While passing beside the player or parked vehicle in AVOID_PLAYER mode, keep cautious passing speed
    if (a.maneuver === 'AVOID_PLAYER') {
      targetSpeed = Math.min(targetSpeed, a.kind === 'MOTOR' ? 5.6 : 4.1);
      const passedPlayer =
        !playerOnRoad ||
        !player ||
        player.inVehicle ||
        (player.z - az) * a.dirZ < -(a.halfLength + 1.8) ||
        Math.hypot(player.x - ax, player.z - az) > 12.0;

      if (
        passedPlayer &&
        (a.maneuverHoldSec ?? 0) <= 0 &&
        isLaneCorridorClear(
          agents,
          i,
          a.laneX,
          a.halfLength + 2.2,
          a.halfLength + 6.5,
          player,
          !player?.inVehicle,
          pedestrians,
          vehicleObstacles
        )
      ) {
        a.maneuver = 'CRUISE';
        a.targetLaneX = a.laneX;
      }
    }

    // 2. Solid convoy / car-following spacing + Fast Motorcycle Overtaking ("motor nyalip")
    const loopLen = Math.max(20, a.maxZ - a.minZ);
    let minAheadBumperGap = Infinity;
    let leadBlockingVehicle: TrafficAgent | null = null;
    let leadBumperGap = Infinity;

    for (let j = 0; j < agents.length; j += 1) {
      if (i === j) continue;
      const b = agents[j];
      if (isTrafficAgentInactive(b)) continue;
      if (b.dirZ !== a.dirZ) continue;
      if (Math.abs(b.root.position.x - ax) > a.halfWidth + b.halfWidth + 0.35) continue;

      let rawDelta = (b.root.position.z - az) * a.dirZ;
      if (rawDelta < 0) rawDelta += loopLen;
      const bumperGap = rawDelta - a.halfLength - b.halfLength;
      if (bumperGap > -2.0 && bumperGap < minAheadBumperGap) {
        minAheadBumperGap = bumperGap;
      }
      const safeFollowGap = isReckless
        ? 2.3 + a.currentSpeed * 0.36
        : (4.0 - heavyFactor * 1.1) + a.currentSpeed * (0.62 - heavyFactor * 0.14);

      if (bumperGap > 0.2 && bumperGap < (isReckless ? 18.5 : 14.5) && bumperGap < leadBumperGap) {
        leadBumperGap = bumperGap;
        leadBlockingVehicle = b;
      }

      if (bumperGap > -1.0 && bumperGap < safeFollowGap) {
        blockedByTraffic = true;
        const followHazardGap = Math.max(0.05, bumperGap - 1.2);
        if (followHazardGap < minHazardBumperGap) {
          minHazardBumperGap = followHazardGap;
        }
        const leadBrakingAhead =
          Boolean(b.brakeHoldActive || b.blockedTimeSec > 0) && bumperGap < 9.5;
        if (bumperGap < 3.0 || leadBrakingAhead) {
          urgentHazard = true;
        }
        const followStopSpeed = leadBrakingAhead
          ? Math.sqrt(2 * 3.6 * Math.max(0.15, bumperGap - 2.0))
          : Infinity;
        const capSpeed =
          bumperGap < (isReckless ? 1.8 : 2.4)
            ? 0
            : Math.min(
                a.cruiseSpeed * (isReckless ? 1.25 : 1.0),
                followStopSpeed,
                Math.max(0, b.currentSpeed * (leadBrakingAhead ? 0.65 : 0.92))
              );
        targetSpeed = Math.min(targetSpeed, capSpeed);

        if (
          b.currentSpeed < 0.4 &&
          bumperGap < 4.5 &&
          a.hornCooldownSec <= 0 &&
          player &&
          Math.hypot(player.x - ax, player.z - az) < 28
        ) {
          horns.push({
            x: ax,
            z: az,
            isMotorcycle: a.kind === 'MOTOR',
            urgent: false,
          });
          a.hornCooldownSec = 2.8 + hashCooldownOffset(a.id) * 1.8;
        }
      }
    }

    // Smart open-road speeding ("ngebut kalo jalan sepi") with organic per-vehicle throttle variation
    const playerForwardDist = player ? (player.z - az) * a.dirZ : Infinity;
    const playerCloseAhead =
      playerOnRoad &&
      Boolean(player) &&
      playerForwardDist > 0 &&
      playerForwardDist < 22 &&
      Math.abs((player?.x ?? 0) - ax) < a.halfWidth + 2.2;
    const openRoadThreshold = a.kind === 'MOTOR' ? 18 : 22;
    const openRoadClear =
      !blockedByPlayer &&
      !blockedByPedestrian &&
      !blockedByObstacle &&
      !blockedByTraffic &&
      a.maneuver !== 'AVOID_PLAYER' &&
      (a.emergencyRole || a.kind === 'MOTOR' || heavyFactor <= 0.35) &&
      minAheadBumperGap > openRoadThreshold &&
      !playerCloseAhead;
    const personality = hashCooldownOffset(a.id);
    if (
      heavyFactor >= 0.45 &&
      blockedByTraffic &&
      !a.emergencyRole &&
      a.currentSpeed < 1.2 &&
      a.hornCooldownSec <= 0 &&
      player &&
      Math.hypot(player.x - ax, player.z - az) < 26
    ) {
      const rushHonkRoll = hashCooldownOffset(`${a.id}:rh:${Math.floor(a.vibPhase * 0.25)}`);
      if (rushHonkRoll < 0.18) {
        horns.push({
          x: ax,
          z: az,
          isMotorcycle: a.kind === 'MOTOR',
          urgent: false,
        });
      }
      a.hornCooldownSec = 5.5 + personality * 4.0;
    }
    const organicWave = Math.sin(a.vibPhase * 0.045 + personality * 6.28) * 0.06;
    const recklessBurst =
      isReckless && !blockedByPlayer && !blockedByPedestrian && !blockedByObstacle && !blockedByTraffic
        ? roadOpenness >= 0.45
          ? 1.88 + personality * 0.34
          : roadOpenness >= 0.3
            ? 1.35 + personality * 0.14
            : 1.0
        : 0;
    const desiredBurst =
      recklessBurst > 0
        ? recklessBurst + organicWave
        : a.emergencyRole
          ? isCode3Emergency && openRoadClear
            ? 1.12
            : 1.0
          : openRoadClear
            ? (a.kind === 'MOTOR'
                ? a.hasKnalpotBrong
                  ? 1.44 + personality * 0.22
                  : 1.24 + personality * 0.16
                : a.kind === 'CAR'
                  ? 1.22 + personality * 0.18
                  : 1.12 + personality * 0.1) + organicWave
            : 1.0;
    const prevBurst = a.speedBurstMultiplier ?? 1.0;
    a.speedBurstMultiplier =
      prevBurst +
      (desiredBurst - prevBurst) *
        Math.min(1, clampedDt * (isReckless && recklessBurst > 1.2 ? 2.4 : openRoadClear ? 1.4 : 3.2));
    if (
      !blockedByPlayer &&
      !blockedByPedestrian &&
      !blockedByObstacle &&
      !blockedByTraffic &&
      a.maneuver !== 'AVOID_PLAYER' &&
      !(a.emergencyRole && !isCode3Emergency)
    ) {
      targetSpeed = Math.max(targetSpeed, a.cruiseSpeed * densitySpeedScale * a.speedBurstMultiplier);
    }
    a.isSpeeding =
      (openRoadClear || (isReckless && roadOpenness >= 0.35 && !blockedByTraffic)) &&
      a.speedBurstMultiplier > 1.15;

    // Fast Indonesian motorcycle overtaking / lane-splitting AND occasional reckless ("ugal-ugalan") car weaving
    // (Respects lead vehicle's brake lights — never blindly overtakes a vehicle braking for a pedestrian!)
    const canMotorOvertake =
      a.kind === 'MOTOR' &&
      leadBlockingVehicle !== null &&
      leadBumperGap > 1.6 &&
      leadBumperGap < 13.8 &&
      a.cruiseSpeed >= 6.6 &&
      leadBlockingVehicle.blockedTimeSec === 0 &&
      !leadBlockingVehicle.brakeHoldActive &&
      leadBlockingVehicle.currentSpeed >= 2.0 &&
      leadBlockingVehicle.cruiseSpeed < a.cruiseSpeed - 0.55 &&
      leadBlockingVehicle.currentSpeed < a.cruiseSpeed - 0.55;
    const canRecklessCarOvertake =
      isReckless &&
      roadOpenness >= 0.3 &&
      leadBlockingVehicle !== null &&
      leadBumperGap > 1.8 &&
      leadBumperGap < 18.0 &&
      leadBlockingVehicle.blockedTimeSec === 0 &&
      !leadBlockingVehicle.brakeHoldActive &&
      leadBlockingVehicle.currentSpeed < a.cruiseSpeed * 1.45;
    const canEmergencyOvertake =
      isCode3Emergency &&
      leadBlockingVehicle !== null &&
      leadBumperGap > 1.2 &&
      leadBumperGap < 22.0 &&
      leadBlockingVehicle.currentSpeed < a.cruiseSpeed - 1.2;

    if (
      (canMotorOvertake || canRecklessCarOvertake || canEmergencyOvertake) &&
      !blockedByPlayer &&
      !blockedByPedestrian &&
      !blockedByObstacle &&
      a.maneuver === 'CRUISE' &&
      (a.overtakeCooldownSec ?? 0) <= 0 &&
      leadBlockingVehicle
    ) {
      const b = leadBlockingVehicle;
      // Classic Bandung overtake: prefer center-line split/adjacent lane first, then outer curbside shoulder
      const innerSign = a.dirZ === 1 ? -1 : 1;
      const latPad = isReckless || canEmergencyOvertake ? 0.85 : 0.66;
      const outerPad = isReckless || canEmergencyOvertake ? 0.82 : 0.62;
      const passInner = b.root.position.x + innerSign * (b.halfWidth + a.halfWidth + latPad);
      const passOuter = b.root.position.x - innerSign * (b.halfWidth + a.halfWidth + outerPad);

      for (const candX of [passInner, passOuter]) {
        if (
          isLaneCorridorClear(
            agents,
            i,
            candX,
            a.halfLength + (isReckless || canEmergencyOvertake ? 3.2 : 2.4),
            b.halfLength + (isReckless || canEmergencyOvertake ? 15.5 : 11.5),
            player,
            !player?.inVehicle,
            pedestrians,
            vehicleObstacles
          )
        ) {
          a.maneuver = 'OVERTAKE';
          a.targetLaneX = candX;
          a.maneuverHoldSec = isReckless || canEmergencyOvertake ? 2.2 : 2.0;
          if (isReckless && a.hornCooldownSec <= 0) {
            horns.push({
              x: ax,
              z: az,
              isMotorcycle: false,
              urgent: true,
            });
            a.hornCooldownSec = 2.6;
          }
          break;
        }
      }
    }

    if (a.maneuver === 'OVERTAKE') {
      // Sporty overtake throttle surge while clear ahead
      if (!blockedByPlayer && !blockedByPedestrian && !blockedByObstacle && !blockedByTraffic) {
        targetSpeed = Math.max(targetSpeed, a.cruiseSpeed * (isReckless ? 1.85 : 1.24));
      }
      // Once hold window completes & home lane is clear, merge smoothly back into home lane
      if (
        (a.maneuverHoldSec ?? 0) <= 0 &&
        isLaneCorridorClear(
          agents,
          i,
          a.laneX,
          a.halfLength + 2.6,
          a.halfLength + 6.5,
          player,
          !player?.inVehicle,
          pedestrians,
          vehicleObstacles
        )
      ) {
        a.maneuver = 'CRUISE';
        a.targetLaneX = a.laneX;
        a.overtakeCooldownSec = isReckless ? 1.8 : 3.2;
      }
    }

    // 2B. Smart Traffic Jam-Break AI: detect stuck/crawling congestion and route around jams cleanly
    if (primaryBlockerX === undefined && leadBlockingVehicle && blockedByTraffic) {
      primaryBlockerX = leadBlockingVehicle.root.position.x;
      primaryBlockerHalfW = leadBlockingVehicle.halfWidth;
    } else if (primaryBlockerX === undefined && blockedByPlayer && player) {
      primaryBlockerX = player.x;
      primaryBlockerHalfW = 0.45;
    }

    let leadWaitingForPed = false;
    if (leadBlockingVehicle && pedestrians && pedestrians.length > 0) {
      const leadX = leadBlockingVehicle.root.position.x;
      const leadZ = leadBlockingVehicle.root.position.z;
      for (let pIdx = 0; pIdx < pedestrians.length; pIdx += 1) {
        const ped = pedestrians[pIdx];
        const pedFwd = (ped.z - leadZ) * a.dirZ;
        if (
          pedFwd > 0 &&
          pedFwd < leadBlockingVehicle.halfLength + 6.5 &&
          Math.abs(ped.x - leadX) < leadBlockingVehicle.halfWidth + 0.9
        ) {
          leadWaitingForPed = true;
          break;
        }
      }
    }

    const isStuckInJam =
      (blockedByTraffic || blockedByObstacle || blockedByPlayer) &&
      !blockedByPedestrian &&
      (a.postHitStopSec ?? 0) <= 0 &&
      a.maneuver !== 'JAM_BACKUP' &&
      a.currentSpeed < 1.35;

    if (isStuckInJam) {
      a.jamTimeSec = (a.jamTimeSec ?? 0) + clampedDt * (leadWaitingForPed ? 0.3 : 1.0);
    } else if (!blockedByTraffic && !blockedByObstacle && !blockedByPlayer && a.currentSpeed >= 2.2) {
      a.jamTimeSec = Math.max(0, (a.jamTimeSec ?? 0) - clampedDt * 2.4);
    }

    const jamPatienceSec = isCode3Emergency
      ? 0.42
      : a.maneuver === 'JAM_BYPASS' || a.maneuver === 'AVOID_PLAYER'
        ? 1.1
        : a.kind === 'MOTOR'
          ? 0.75
          : 1.35;
    const jamElapsed = a.jamTimeSec ?? 0;

    if (
      isStuckInJam &&
      jamElapsed >= jamPatienceSec &&
      (a.jamSearchCooldownSec ?? 0) <= 0
    ) {
      const allowOpposite = isCode3Emergency
        ? jamElapsed >= 0.65
        : jamElapsed >= (a.kind === 'MOTOR' ? 1.15 : 1.85);
      const bypassX = findSmartJamBypassLaneX(agents, i, {
        player,
        pedestrians,
        vehicleObstacles,
        allowOppositeLane: allowOpposite,
        tightPass: jamElapsed >= 2.6,
        allowShoulderEdge: jamElapsed >= 4.2,
        extraBlockerX: primaryBlockerX,
        extraBlockerHalfWidth: primaryBlockerHalfW,
      });

      if (bypassX !== null) {
        const frontGap = Math.min(minAheadBumperGap, minObstacleBumperGap);
        if (
          frontGap < 0.95 &&
          isReverseCorridorClear(agents, i, 2.0, player, pedestrians, vehicleObstacles)
        ) {
          a.maneuver = 'JAM_BACKUP';
          a.jamBypassTargetX = bypassX;
          a.jamBackupTimerSec = 0.75;
          a.targetLaneX = ax;
          a.jamTimeSec = 0;
        } else {
          a.maneuver = 'JAM_BYPASS';
          a.targetLaneX = bypassX;
          a.maneuverHoldSec = a.kind === 'MOTOR' ? 1.9 : 2.4;
          a.jamTimeSec = 0;
        }
        if (
          a.hornCooldownSec <= 0 &&
          player &&
          Math.hypot(player.x - ax, player.z - az) < 30
        ) {
          horns.push({
            x: ax,
            z: az,
            isMotorcycle: a.kind === 'MOTOR',
            urgent: false,
          });
          a.hornCooldownSec = 2.2 + hashCooldownOffset(a.id) * 1.2;
        }
      } else {
        a.jamSearchCooldownSec = 0.35;
      }
    }

    // Active JAM_BYPASS passing & clean merge-back once clear of congestion
    if (a.maneuver === 'JAM_BYPASS') {
      const latToBypass = Math.abs((a.targetLaneX ?? ax) - ax);
      const frontGap = Math.min(minAheadBumperGap, minObstacleBumperGap);
      if (!blockedByPlayer && !blockedByPedestrian && !blockedByObstacle && !blockedByTraffic) {
        targetSpeed = Math.max(targetSpeed, a.kind === 'MOTOR' ? 6.2 : 4.6);
      } else if (latToBypass < 0.75 && frontGap > 1.35) {
        targetSpeed = Math.max(targetSpeed, a.kind === 'MOTOR' ? 4.4 : 3.2);
      } else if (latToBypass >= 0.75 && frontGap > 0.65 && !blockedByPedestrian) {
        targetSpeed = Math.max(targetSpeed, 1.5);
      }

      if (
        (a.maneuverHoldSec ?? 0) <= 0 &&
        isLaneCorridorClear(
          agents,
          i,
          a.laneX,
          a.halfLength + 2.2,
          a.halfLength + 7.0,
          player,
          !player?.inVehicle,
          pedestrians,
          vehicleObstacles
        )
      ) {
        a.maneuver = 'CRUISE';
        a.targetLaneX = a.laneX;
      }
    }

    // 2C. Civilian traffic yields toward curbside when a Code 3 Ambulance/Polisi approaches from behind
    if (!a.emergencyRole && activeEmergencyCount > 0) {
      const roadMin = a.roadMinX ?? DEFAULT_ROAD_MIN_X;
      const roadMax = a.roadMaxX ?? DEFAULT_ROAD_MAX_X;
      const roadCenterX = (roadMin + roadMax) * 0.5;
      const curbSign = a.laneX >= roadCenterX ? 1 : -1;
      for (let j = 0; j < agents.length; j += 1) {
        if (i === j) continue;
        const em = agents[j];
        if (!em.emergencyRole || em.emergencyActive === false || !em.emergencySirenActive) continue;
        if (em.dirZ !== a.dirZ) continue;
        const behindDist = (az - em.root.position.z) * a.dirZ;
        if (behindDist <= 1.5 || behindDist >= 28.0) continue;
        if (Math.abs(em.root.position.x - ax) >= a.halfWidth + em.halfWidth + 1.35) continue;
        const yieldX = THREE.MathUtils.clamp(
          a.laneX + curbSign * 0.9,
          roadMin + a.halfWidth + 0.08,
          roadMax - a.halfWidth - 0.08
        );
        if (
          a.maneuver === 'CRUISE' &&
          Math.abs(yieldX - ax) > 0.25 &&
          isLaneCorridorClear(
            agents,
            i,
            yieldX,
            a.halfLength + 1.5,
            a.halfLength + 6.0,
            player,
            !player?.inVehicle,
            pedestrians,
            vehicleObstacles
          )
        ) {
          a.maneuver = 'AVOID_PLAYER';
          a.targetLaneX = yieldX;
          a.maneuverHoldSec = 1.8;
        }
        targetSpeed = Math.min(targetSpeed, 3.2);
        break;
      }
    }

    // Oncoming head-on safety whenever any vehicle is temporarily outside its home lane
    if (
      a.maneuver === 'JAM_BYPASS' ||
      a.maneuver === 'OVERTAKE' ||
      a.maneuver === 'AVOID_PLAYER'
    ) {
      for (let j = 0; j < agents.length; j += 1) {
        if (i === j) continue;
        const b = agents[j];
        if (isTrafficAgentInactive(b)) continue;
        if (b.dirZ === a.dirZ) continue;
        if (Math.abs(b.root.position.x - ax) >= a.halfWidth + b.halfWidth + 0.35) continue;
        let oncomingFwd = (b.root.position.z - az) * a.dirZ;
        if (oncomingFwd > loopLen * 0.5) oncomingFwd -= loopLen;
        if (oncomingFwd < -loopLen * 0.5) oncomingFwd += loopLen;
        if (oncomingFwd > 0 && oncomingFwd < 22) {
          a.targetLaneX = a.laneX;
          if (oncomingFwd < 12) {
            targetSpeed = Math.min(targetSpeed, Math.max(0.4, (oncomingFwd - 3.0) * 0.35));
            urgentHazard = true;
          }
          break;
        }
      }
    }

    // 3. Smooth lateral steering (X) + heading yaw + realistic motorcycle banking / car roll
    const desiredX = a.targetLaneX ?? a.laneX;
    const latErr = desiredX - ax;
    const maxLatSpeed =
      a.kind === 'MOTOR'
        ? a.maneuver === 'OVERTAKE' || a.maneuver === 'JAM_BYPASS'
          ? 3.8
          : 3.1
        : isReckless
          ? 3.55
          : a.maneuver === 'JAM_BYPASS'
            ? 2.6
            : 2.25;
    const canSteerNow =
      a.maneuver !== 'JAM_BACKUP' &&
      (a.currentSpeed > 0.35 ||
        a.maneuver === 'AVOID_PLAYER' ||
        a.maneuver === 'OVERTAKE' ||
        a.maneuver === 'JAM_BYPASS');
    let nextX = ax;
    if (canSteerNow && Math.abs(latErr) > 0.004) {
      const steerGain = a.kind === 'MOTOR' ? 3.4 : 2.6;
      const steerAccel = a.kind === 'MOTOR' ? 8.5 : 6.4;
      const desiredLatVel = THREE.MathUtils.clamp(latErr * steerGain, -maxLatSpeed, maxLatSpeed);
      const prevLatVel = a.lateralVelX ?? 0;
      const smoothLatVel = prevLatVel + (desiredLatVel - prevLatVel) * (1 - Math.exp(-steerAccel * clampedDt));
      const stepX = smoothLatVel * clampedDt;
      nextX = Math.abs(stepX) >= Math.abs(latErr) ? desiredX : ax + stepX;
      a.lateralVelX = clampedDt > 1e-5 ? (nextX - ax) / clampedDt : 0;
    } else {
      a.lateralVelX = (a.lateralVelX ?? 0) * Math.exp(-10 * clampedDt);
    }
    a.root.position.x = nextX;

    // 4. Realistic human reaction lag + progressive hydraulic braking / acceleration physics
    const wantsBrake = targetSpeed < a.currentSpeed - 0.12;
    let isBraking = false;
    let actualDecel = 0;

    if (wantsBrake) {
      if (a.currentSpeed > 2.2) {
        if (!a.brakeHoldActive) {
          a.brakeHoldActive = true;
          const baseReaction = isReckless ? 0.26 : a.kind === 'MOTOR' ? 0.14 : 0.18;
          a.brakeReactionSec = minHazardBumperGap < 3.5 ? Math.min(baseReaction, 0.08) : baseReaction;
        }
        if ((a.brakeReactionSec ?? 0) > 0) {
          // Foot lifting off throttle during human reaction window: gentle coast only, brake lights off
          a.brakeReactionSec = Math.max(0, (a.brakeReactionSec ?? 0) - clampedDt);
          a.brakePressure = Math.max(0, (a.brakePressure ?? 0) - clampedDt * 4.0);
          actualDecel = 1.4;
          a.currentSpeed = Math.max(targetSpeed, a.currentSpeed - actualDecel * clampedDt);
        } else {
          isBraking = true;
          const maxDecel = isReckless ? 9.2 : a.kind === 'MOTOR' ? 8.2 : 8.8;
          const neededDecel = Number.isFinite(minHazardBumperGap)
            ? (a.currentSpeed * a.currentSpeed) / Math.max(0.6, 2 * minHazardBumperGap)
            : 4.2;
          const minPressure = urgentHazard ? 0.62 : 0.36;
          const desiredPressure = THREE.MathUtils.clamp((neededDecel - 1.2) / 6.8, minPressure, 1.0);
          const rampRate = urgentHazard || neededDecel >= 6.5 ? 5.2 : 2.8;
          const prevPressure = a.brakePressure ?? 0;
          const nextPressure =
            prevPressure < desiredPressure
              ? Math.min(desiredPressure, prevPressure + rampRate * clampedDt)
              : Math.max(desiredPressure, prevPressure - 3.5 * clampedDt);
          a.brakePressure = nextPressure;

          const hydraulicDecel = 1.4 + nextPressure * (maxDecel - 1.4);
          actualDecel =
            urgentHazard || neededDecel >= 6.5
              ? Math.min(maxDecel, hydraulicDecel)
              : Math.min(maxDecel, Math.min(hydraulicDecel, Math.max(3.6, neededDecel * 1.18)));
          a.currentSpeed = Math.max(targetSpeed, a.currentSpeed - actualDecel * clampedDt);

          if (
            actualDecel >= 6.8 &&
            a.currentSpeed >= 4.2 &&
            nextPressure >= 0.65 &&
            (a.screechCooldownSec ?? 0) <= 0
          ) {
            brakeScreeches.push({
              x: ax,
              z: az,
              intensity: THREE.MathUtils.clamp((actualDecel - 6.0) / 3.2, 0.35, 1.0),
              isMotorcycle: a.kind === 'MOTOR',
            });
            a.screechCooldownSec = 2.4;
          }
        }
      } else {
        // Low-speed smooth creep-to-stop braking
        isBraking = true;
        a.brakeHoldActive = true;
        a.brakeReactionSec = 0;
        a.brakePressure = Math.min(0.65, (a.brakePressure ?? 0.2) + 3.2 * clampedDt);
        actualDecel = 5.6;
        a.currentSpeed = Math.max(targetSpeed, a.currentSpeed - actualDecel * clampedDt);
      }
    } else {
      const stillBlocked =
        blockedByPlayer || blockedByPedestrian || blockedByObstacle || blockedByTraffic;
      if (!stillBlocked) {
        a.brakeHoldActive = false;
        a.brakeReactionSec = 0;
      }
      a.brakePressure = Math.max(0, (a.brakePressure ?? 0) - clampedDt * (stillBlocked ? 2.5 : 5.0));
      const accelRate = isReckless
        ? 7.2
        : a.hasKnalpotBrong && a.isSpeeding
          ? 6.8
          : a.maneuver === 'OVERTAKE'
            ? 5.2
            : a.isSpeeding
              ? 4.8
              : 3.8;
      if (a.currentSpeed < targetSpeed) {
        a.currentSpeed = Math.min(targetSpeed, a.currentSpeed + accelRate * clampedDt);
      }
    }

    // Hard solid bumper clamp: never advance closer than 1.25m behind traffic ahead,
    // and never creep closer than 0.65m behind a parked/occupied vehicle obstacle when slow
    let stepDist = a.currentSpeed * clampedDt;
    if (a.maneuver === 'JAM_BACKUP') {
      const frontGapNow = Math.min(minAheadBumperGap, minObstacleBumperGap);
      const rearClear = isReverseCorridorClear(
        agents,
        i,
        1.0,
        player,
        pedestrians,
        vehicleObstacles
      );
      a.jamBackupTimerSec = Math.max(0, (a.jamBackupTimerSec ?? 0) - clampedDt);
      if (rearClear && a.jamBackupTimerSec > 0 && frontGapNow < 1.55) {
        stepDist = -1.65 * clampedDt;
        a.currentSpeed = 0;
      } else {
        a.maneuver = 'JAM_BYPASS';
        a.targetLaneX = a.jamBypassTargetX ?? a.laneX;
        a.maneuverHoldSec = a.kind === 'MOTOR' ? 1.9 : 2.4;
        a.jamBackupTimerSec = 0;
        a.currentSpeed = 0;
        stepDist = 0;
      }
    } else {
      if (minAheadBumperGap < 1.25 + stepDist) {
        stepDist = Math.max(0, minAheadBumperGap - 1.25);
        if (stepDist <= 1e-4) {
          a.currentSpeed = 0;
        }
      }
      if (minObstacleBumperGap < 0.65 + stepDist && a.currentSpeed < 2.2) {
        stepDist = Math.max(0, minObstacleBumperGap - 0.65);
        if (stepDist <= 1e-4) {
          a.currentSpeed = 0;
        }
      }
    }

    // Advance vehicle along Z lane with safe wrap-around occupancy check
    let nextZ = az + a.dirZ * stepDist;
    const wantsWrap =
      (a.dirZ === 1 && nextZ > a.maxZ) || (a.dirZ === -1 && nextZ < a.minZ);
    if (wantsWrap) {
      if (a.emergencyRole) {
        // Retire emergency vehicle off-map for an organic intermittent cooldown before next dispatch
        a.emergencyActive = false;
        a.emergencySirenActive = false;
        a.currentSpeed = 0;
        a.lateralVelX = 0;
        a.root.visible = false;
        a.root.position.x = a.laneX;
        a.root.position.z = a.minZ - 85;
        a.targetLaneX = a.laneX;
        a.maneuver = 'CRUISE';
        a.jamTimeSec = 0;
        a.jamBackupTimerSec = 0;
        a.jamBypassTargetX = undefined;
        a.brakeHoldActive = false;
        a.brakeReactionSec = 0;
        a.brakePressure = 0;
        activeEmergencyCount = Math.max(0, activeEmergencyCount - 1);
        const waitRoll = hashCooldownOffset(
          `${a.id}:wait:${a.emergencyDispatchCount ?? 1}:${Math.floor(a.vibPhase)}`
        );
        a.emergencyStandbySec = 28 + waitRoll * 36;
        if (a.emergencyLightRig) {
          a.emergencyLightRig.leftLensMat.emissiveIntensity = 0.25;
          a.emergencyLightRig.rightLensMat.emissiveIntensity = 0.25;
          if (a.emergencyLightRig.centerLensMat) {
            a.emergencyLightRig.centerLensMat.emissiveIntensity = 0.2;
          }
          if (a.emergencyLightRig.leftHalo) a.emergencyLightRig.leftHalo.visible = false;
          if (a.emergencyLightRig.rightHalo) a.emergencyLightRig.rightHalo.visible = false;
          if (a.emergencyLightRig.groundGlow) a.emergencyLightRig.groundGlow.visible = false;
        }
        a.onWrapRepair?.();
        continue;
      }
      if (a.isRushHourPool && effectiveDensity < (a.poolDensityThreshold ?? 0.62) - 0.12) {
        // Gracefully retire rush-hour vehicle off-map at the far end of the street once traffic eases
        a.poolActive = false;
        a.currentSpeed = 0;
        a.lateralVelX = 0;
        a.root.visible = false;
        a.root.position.set(a.laneX, a.root.position.y, a.minZ - 85);
        a.targetLaneX = a.laneX;
        a.maneuver = 'CRUISE';
        a.jamTimeSec = 0;
        a.jamBackupTimerSec = 0;
        a.jamBypassTargetX = undefined;
        a.brakeHoldActive = false;
        a.brakeReactionSec = 0;
        a.brakePressure = 0;
        a.onWrapRepair?.();
        continue;
      }
      const wrapDest = a.dirZ === 1 ? a.minZ : a.maxZ;
      let destOccupied = false;
      for (let j = 0; j < agents.length; j += 1) {
        if (i === j) continue;
        const b = agents[j];
        if (isTrafficAgentInactive(b)) continue;
        if (b.dirZ !== a.dirZ) continue;
        if (Math.abs(b.root.position.x - a.laneX) > a.halfWidth + b.halfWidth + 0.35) continue;
        if (Math.abs(b.root.position.z - wrapDest) < a.halfLength + b.halfLength + 3.0) {
          destOccupied = true;
          break;
        }
      }
      if (!destOccupied && vehicleObstacles && vehicleObstacles.length > 0) {
        const selfY = a.root.position.y;
        for (let v = 0; v < vehicleObstacles.length; v += 1) {
          const obs = vehicleObstacles[v];
          if (Math.abs(obs.y - selfY) > 1.8) continue;
          const { halfX, halfZ } = computeObbAabbHalfExtents(obs);
          if (
            Math.abs(obs.x - a.laneX) <= a.halfWidth + halfX + 0.5 &&
            Math.abs(obs.z - wrapDest) <= a.halfLength + halfZ + 3.0
          ) {
            destOccupied = true;
            break;
          }
        }
      }
      if (destOccupied) {
        nextZ = az;
        a.currentSpeed = 0;
        stepDist = 0;
      } else {
        nextZ = wrapDest;
        nextX = a.laneX;
        a.root.position.x = a.laneX;
        a.targetLaneX = a.laneX;
        a.maneuver = 'CRUISE';
        a.lateralVelX = 0;
        a.steerYawRad = 0;
        a.wheelSteerRad = 0;
        a.jamTimeSec = 0;
        a.jamBackupTimerSec = 0;
        a.jamBypassTargetX = undefined;
        a.brakeHoldActive = false;
        a.brakeReactionSec = 0;
        a.brakePressure = 0;
        if (a.kind === 'CAR') {
          if (a.driverStyle === 'RECKLESS') {
            a.driverStyle = 'NORMAL';
            a.recklessTimerSec = 0;
            a.recklessCooldownSec = 22 + personality * 20;
            activeRecklessCount = Math.max(0, activeRecklessCount - 1);
          } else if (
            activeRecklessCount === 0 &&
            (a.recklessCooldownSec ?? 0) <= 0 &&
            roadOpenness >= 0.55
          ) {
            const wrapRoll = hashCooldownOffset(`${a.id}:wrap:${Math.floor(a.vibPhase)}`);
            if (wrapRoll < 0.3) {
              a.driverStyle = 'RECKLESS';
              a.recklessTimerSec = 18 + personality * 12;
              activeRecklessCount += 1;
            }
          }
        }
        if (a.kind === 'MOTOR') {
          resetTrafficMotorcyclistToRiding(a);
        }
        a.onWrapRepair?.();
      }
    }
    a.root.position.z = nextZ;
    seatTrafficAgentOnGround(a);

    // Orient heading yaw smoothly along velocity vector (zero abrupt 1-frame snapping)
    const baseYaw = a.dirZ === 1 ? 0 : Math.PI;
    const latVel = a.lateralVelX ?? 0;
    const targetSteerYaw = THREE.MathUtils.clamp(
      Math.atan2(latVel, Math.max(2.2, a.currentSpeed)) * a.dirZ,
      -0.34,
      0.34
    );
    const prevSteerYaw = a.steerYawRad ?? 0;
    const smoothSteerYaw =
      prevSteerYaw + (targetSteerYaw - prevSteerYaw) * (1 - Math.exp(-7.5 * clampedDt));
    a.steerYawRad = smoothSteerYaw;
    a.root.rotation.y = baseYaw + smoothSteerYaw;

    // 4B. HARD ZERO-CLIPPING 2D OBB-vs-OBB SAT CLAMP against all parked/occupied player vehicles
    if (vehicleObstacles && vehicleObstacles.length > 0) {
      const selfY = a.root.position.y;
      const agentYaw = a.root.rotation.y + Math.PI;
      const minRoadX = (a.roadMinX ?? DEFAULT_ROAD_MIN_X) + a.halfWidth;
      const maxRoadX = (a.roadMaxX ?? DEFAULT_ROAD_MAX_X) - a.halfWidth;

      for (let vIdx = 0; vIdx < vehicleObstacles.length; vIdx += 1) {
        const obs = vehicleObstacles[vIdx];
        if (Math.abs(obs.y - selfY) > 1.8) continue;
        const obsObb: CarObb2D = {
          x: obs.x,
          z: obs.z,
          yaw: obs.yaw,
          halfWidth: obs.halfWidth,
          halfLength: obs.halfLength,
        };
        const sat = resolveCarObbVsObb(
          getTrafficAgentObb(a, nextX, nextZ, agentYaw),
          obsObb
        );
        if (!sat.hit) continue;

        const obsSpd = obs.speed ?? 0;
        const obsVx = -Math.sin(obs.yaw) * obsSpd;
        const obsVz = -Math.cos(obs.yaw) * obsSpd;
        const relImpactSpeed = Math.hypot(
          (a.lateralVelX ?? 0) - obsVx,
          a.dirZ * a.currentSpeed - obsVz
        );
        const impactSpeed = Math.max(a.currentSpeed, relImpactSpeed);
        const contactX = obs.x + (nextX - obs.x) * 0.5;
        const contactZ = obs.z + (nextZ - obs.z) * 0.5;

        if (impactSpeed >= 2.2) {
          obstacleImpacts.push({
            obstacleId: obs.id,
            isPlayerOccupied: Boolean(obs.isPlayerOccupied),
            isCarObstacle: obs.isCar,
            agent: a,
            impactSpeed,
            contactX,
            contactZ,
          });
          if (obs.isPlayerOccupied && !hit) {
            const isCarAgent = a.kind !== 'MOTOR';
            const sideDelta = obs.x - ax;
            const sideSign = Math.abs(sideDelta) > 0.06 ? Math.sign(sideDelta) : a.dirZ;
            const forwardThrow =
              (isCarAgent
                ? THREE.MathUtils.clamp(impactSpeed * 0.68, 2.4, 5.6)
                : THREE.MathUtils.clamp(impactSpeed * 0.52, 1.9, 4.2)) * a.dirZ;
            const lateralThrow =
              sideSign *
              (isCarAgent
                ? THREE.MathUtils.clamp(0.95 + impactSpeed * 0.16, 1.0, 2.1)
                : THREE.MathUtils.clamp(0.85 + impactSpeed * 0.14, 0.9, 1.8));
            hit = {
              impactVelX: lateralThrow,
              impactVelZ: forwardThrow,
              speed: impactSpeed,
              isCar: isCarAgent,
              vehicleX: ax,
              vehicleZ: az,
              pushOutX: obs.x,
              pushOutZ: obs.z,
              agentId: a.id,
              crashCarId: a.crashCarId,
              hitAgent: a,
            };
          }
        }

        // Revert to previous frame pose if it was clear of obstacle; else depenetrate cleanly outside OBB
        const prevSat = resolveCarObbVsObb(
          getTrafficAgentObb(a, ax, az, baseYaw + Math.PI),
          obsObb
        );
        if (!prevSat.hit) {
          nextX = ax;
          nextZ = az;
          a.root.rotation.y = baseYaw;
        } else {
          nextX = THREE.MathUtils.clamp(nextX + sat.pushX, minRoadX, maxRoadX);
          nextZ += sat.pushZ;
          const recheck = resolveCarObbVsObb(
            getTrafficAgentObb(a, nextX, nextZ, agentYaw),
            obsObb
          );
          if (recheck.hit) {
            const pushDirZ = Math.sign(az - obs.z) || -a.dirZ;
            nextZ += pushDirZ * (recheck.overlap + 0.02);
          }
        }

        a.currentSpeed = 0;
        a.lateralVelX = 0;
        a.postHitStopSec = Math.max(a.postHitStopSec ?? 0, impactSpeed >= 2.2 ? 1.4 : 0.45);
        a.targetLaneX = nextX;
        blockedByObstacle = true;
        stepDist = 0;
        a.root.position.x = nextX;
        a.root.position.z = nextZ;
        seatTrafficAgentOnGround(a);
      }
    }

    // Spin wheels proportionally to real rolled distance (forward or reverse during JAM_BACKUP)
    if (a.wheels && a.wheels.length > 0 && Math.abs(stepDist) > 1e-5) {
      const wheelRadius = a.kind === 'MOTOR' ? 0.24 : 0.33;
      const spin = stepDist / wheelRadius;
      for (let w = 0; w < a.wheels.length; w += 1) {
        a.wheels[w].rotation.x += spin;
      }
    }
    // Steer front car wheels smoothly during lane changes & swerves
    if (a.frontSteerPivots && a.frontSteerPivots.length > 0) {
      const targetSteer = THREE.MathUtils.clamp(
        ((latVel * a.dirZ) / Math.max(2.5, a.currentSpeed)) * 0.85,
        -0.35,
        0.35
      );
      const prevWheelSteer = a.wheelSteerRad ?? 0;
      const smoothWheelSteer =
        prevWheelSteer + (targetSteer - prevWheelSteer) * (1 - Math.exp(-9.0 * clampedDt));
      a.wheelSteerRad = smoothWheelSteer;
      for (let w = 0; w < a.frontSteerPivots.length; w += 1) {
        a.frontSteerPivots[w].rotation.y = smoothWheelSteer;
      }
    }

    // Suspension pitch dive + realistic motorcycle banking lean / car body roll + idle micro-vibration
    a.vibPhase += clampedDt * (a.currentSpeed < 0.5 ? 28 : 44);
    if (a.pitchGroup) {
      const accelDelta = targetSpeed - a.currentSpeed;
      const targetPitch = isBraking
        ? THREE.MathUtils.clamp(0.015 + (a.brakePressure ?? 0.35) * 0.053, 0.015, 0.068)
        : accelDelta > 1.2
          ? isReckless
            ? -0.048
            : -0.036
          : accelDelta > 0.6
            ? -0.026
            : 0;
      a.pitchRad += (targetPitch - a.pitchRad) * Math.min(1, clampedDt * 10);
      a.pitchGroup.rotation.x = a.pitchRad;

      const targetRoll =
        a.kind === 'MOTOR'
          ? THREE.MathUtils.clamp(-latVel * a.dirZ * 0.095, -0.26, 0.26)
          : THREE.MathUtils.clamp(
              latVel * a.dirZ * (isReckless ? 0.028 : 0.022),
              isReckless ? -0.075 : -0.055,
              isReckless ? 0.075 : 0.055
            );
      const prevRoll = a.rollRad ?? 0;
      a.rollRad = prevRoll + (targetRoll - prevRoll) * Math.min(1, clampedDt * 9);
      a.pitchGroup.rotation.z = a.rollRad;

      a.pitchGroup.position.y =
        Math.sin(a.vibPhase) * (a.currentSpeed < 0.4 ? 0.004 : 0.0024);
    }

    // Illuminate brake taillights only when actually braking (after reaction delay) or held stopped
    const brakeLit =
      isBraking ||
      ((blockedByPlayer ||
        blockedByPedestrian ||
        blockedByObstacle ||
        blockedByTraffic ||
        (a.postHitStopSec ?? 0) > 0) &&
        (a.currentSpeed < 0.85 || (targetSpeed < 0.6 && (a.brakeReactionSec ?? 0) <= 0)));
    if (a.brakeLights) {
      for (let bl = 0; bl < a.brakeLights.length; bl += 1) {
        a.brakeLights[bl].visible = brakeLit;
      }
    }
    if (a.brakeMaterial) {
      a.brakeMaterial.emissiveIntensity = brakeLit ? 3.8 : 0.45;
    }

    if (a.emergencyRole) updateEmergencyLights(a, clampedDt);

    // 5. Track closest car/angkot & closest motorcycle with Doppler approach speed + pass-by whoosh
    if (player) {
      const dxP = player.x - nextX;
      const dzP = player.z - nextZ;
      const dist = Math.hypot(dxP, dzP);
      const speedNorm = THREE.MathUtils.clamp(a.currentSpeed / Math.max(1, a.cruiseSpeed), 0, 1.65);
      // Radial approach velocity projected onto unit vector from vehicle to player (+1 = approaching, -1 = receding)
      const invDist = dist > 0.05 ? 1 / dist : 0;
      const radialVel = (latVel * dxP + a.dirZ * a.currentSpeed * dzP) * invDist;
      const approachNorm = THREE.MathUtils.clamp(radialVel / 10, -1, 1);

      // Detect close high-speed pass-by crossing the player's Z plane for realistic wind/tire whoosh
      const prevSignedZ = az - player.z;
      const nextSignedZ = nextZ - player.z;
      if (
        !passBy &&
        a.currentSpeed >= 4.2 &&
        dist < (isReckless ? 13.5 : 9.5) &&
        (a.whooshCooldownSec ?? 0) <= 0 &&
        prevSignedZ * nextSignedZ <= 0
      ) {
        passBy = {
          dist,
          speedNorm: THREE.MathUtils.clamp(a.currentSpeed / 8.5, 0.35, isReckless ? 1.9 : 1.45),
          isMotorcycle: a.kind === 'MOTOR',
          hasKnalpotBrong: Boolean(a.hasKnalpotBrong),
          isReckless: isReckless && a.currentSpeed > a.cruiseSpeed * 1.3,
        };
        a.whooshCooldownSec = 2.6;
      }

      if (a.kind === 'MOTOR') {
        const effDist =
          a.hasKnalpotBrong && (a.isSpeeding || a.maneuver === 'OVERTAKE') && dist < 34
            ? dist * 0.65
            : dist;
        const bestEffDist =
          nearestMotor &&
          nearestMotor.hasKnalpotBrong &&
          (nearestMotor.isSpeeding || nearestMotor.isOvertaking) &&
          nearestMotor.dist < 34
            ? nearestMotor.dist * 0.65
            : nearestMotor?.dist ?? Infinity;
        if (!nearestMotor || effDist < bestEffDist) {
          nearestMotor = {
            dist,
            speedNorm,
            approachNorm,
            isOvertaking: a.maneuver === 'OVERTAKE',
            isSpeeding: Boolean(a.isSpeeding),
            hasKnalpotBrong: Boolean(a.hasKnalpotBrong),
          };
        }
      } else {
        const carIsRecklessNow = isReckless && a.currentSpeed > a.cruiseSpeed * 1.3;
        const effCarDist = carIsRecklessNow && dist < 42 ? dist * 0.62 : dist;
        const bestCarEffDist =
          nearestCar && nearestCar.isReckless && nearestCar.dist < 42
            ? nearestCar.dist * 0.62
            : nearestCar?.dist ?? Infinity;
        if (!nearestCar || effCarDist < bestCarEffDist) {
          nearestCar = {
            dist,
            speedNorm: THREE.MathUtils.clamp(a.currentSpeed / Math.max(1, a.cruiseSpeed), 0, 2.2),
            approachNorm,
            isSpeeding: Boolean(a.isSpeeding),
            isReckless: carIsRecklessNow,
          };
        }
      }
      if (a.emergencyRole && isCode3Emergency && dist < 74) {
        if (!nearestEmergency || dist < nearestEmergency.dist) {
          nearestEmergency = {
            dist,
            role: a.emergencyRole,
            approachNorm,
            sirenActive: true,
          };
        }
      }
    }
  }

  return {
    horns,
    hit,
    nearestCar,
    nearestMotor,
    nearestEmergency,
    passBy,
    obstacleImpacts,
    brakeScreeches,
    trafficDensity,
  };
}

/**
 * Computes player HP damage from a moving street vehicle impact.
 * Cars/Angkots deal 30–85 HP based on impact speed; motorcycles deal 18–55 HP.
 */
export function computeVehicleHitDamage(
  hit: Pick<TrafficHitEvent, 'isCar' | 'speed' | 'hitZone'>
): number {
  const speed = Math.max(0, Number.isFinite(hit.speed) ? hit.speed : 0);
  const zoneMult =
    hit.hitZone === 'SIDE_SWIPE'
      ? 0.58
      : hit.hitZone === 'FRONT_CORNER'
        ? 0.82
        : 1.0;
  if (hit.isCar) {
    const base = THREE.MathUtils.clamp(32 + speed * 3.8, 30, 85);
    if (hit.hitZone === 'SIDE_SWIPE') {
      return Math.round(THREE.MathUtils.clamp(base * zoneMult, 14, 52));
    }
    if (hit.hitZone === 'FRONT_CORNER') {
      return Math.round(THREE.MathUtils.clamp(base * zoneMult, 22, 72));
    }
    return Math.round(base);
  }
  const base = THREE.MathUtils.clamp(18 + speed * 2.5, 18, 55);
  if (hit.hitZone === 'SIDE_SWIPE') {
    return Math.round(THREE.MathUtils.clamp(base * zoneMult, 10, 34));
  }
  if (hit.hitZone === 'FRONT_CORNER') {
    return Math.round(THREE.MathUtils.clamp(base * zoneMult, 14, 46));
  }
  return Math.round(base);
}

/**
 * Computes player HP damage when crashing a ridden motorcycle into street traffic at speed.
 * Low-speed bumps below 5.5 m/s deal 0 damage; high-speed impacts deal 12–60 HP.
 */
export function computeBikeCrashDamage(speedMps: number): number {
  if (!Number.isFinite(speedMps) || speedMps < 5.5) return 0;
  return Math.round(THREE.MathUtils.clamp((speedMps - 4.5) * 4.2, 12, 60));
}
