import * as THREE from 'three';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import type { PlayerBikeHitBroadcastPayload } from '../multiplayer/types';
import { isInsideLabRoom } from './labLayout';
import { isInsideSeamlessBetuahZone, worldToBetuah } from './betuahLayout';

export interface RiderSeatOffsets {
  /** Vertical offset of avatar bodyGroup relative to groundY (meters) */
  saddleOffsetY: number;
  /** Back offset (+Z in -Z-forward space) placing hips cleanly on saddle */
  saddleBackZ: number;
  /** First-person rider eye height above groundY (meters) */
  eyeHeight: number;
  /** Forward torso lean angle (radians) */
  torsoForwardPitch: number;
  /** Lateral thigh straddle spread in model space */
  legSpreadX: number;
  /** Exact 3D right handlebar grip center in bike-root space (+X right, +Y up from ground, -Z forward); left mirrors -x */
  handlebarGrip: { x: number; y: number; z: number };
}

const RIDER_SEAT_OFFSETS: Record<OpenSourceBikeVariant, RiderSeatOffsets> = {
  MATIC: {
    saddleOffsetY: 0.14,
    saddleBackZ: 0.25,
    eyeHeight: 1.4,
    torsoForwardPitch: 0.16,
    legSpreadX: 0.19,
    handlebarGrip: { x: 0.286, y: 0.865, z: -0.151 },
  },
  SCOOPY_RETRO: {
    saddleOffsetY: 0.14,
    saddleBackZ: 0.21,
    eyeHeight: 1.4,
    torsoForwardPitch: 0.15,
    legSpreadX: 0.18,
    handlebarGrip: { x: 0.235, y: 0.942, z: -0.22 },
  },
  MAXI: {
    saddleOffsetY: 0.18,
    saddleBackZ: 0.26,
    eyeHeight: 1.44,
    torsoForwardPitch: 0.16,
    legSpreadX: 0.21,
    handlebarGrip: { x: 0.315, y: 0.914, z: -0.156 },
  },
  SPORT: {
    saddleOffsetY: 0.08,
    saddleBackZ: 0.14,
    eyeHeight: 1.32,
    torsoForwardPitch: 0.45,
    legSpreadX: 0.24,
    handlebarGrip: { x: 0.26, y: 0.704, z: -0.349 },
  },
  STREET: {
    saddleOffsetY: 0.08,
    saddleBackZ: 0.2,
    eyeHeight: 1.35,
    torsoForwardPitch: 0.22,
    legSpreadX: 0.24,
    handlebarGrip: { x: 0.305, y: 0.857, z: -0.248 },
  },
};

const _ikToTarget = new THREE.Vector3();
const _ikFwd = new THREE.Vector3();
const _ikBend = new THREE.Vector3();

/**
 * Exact zero-allocation analytical 2-bone arm IK solver (Law of Cosines).
 * Writes the exact 3D elbow joint position into `outElbow` so |outElbow - shoulder| = upperLen
 * and |target - outElbow| = foreLen (whenever target is within arm reach), bending naturally toward `poleDir`.
 */
export function computeTwoBoneIkElbow(
  shoulder: THREE.Vector3,
  target: THREE.Vector3,
  upperLen: number,
  foreLen: number,
  poleDir: THREE.Vector3,
  outElbow: THREE.Vector3
): THREE.Vector3 {
  const L1 = Math.max(0.01, upperLen);
  const L2 = Math.max(0.01, foreLen);
  _ikToTarget.subVectors(target, shoulder);
  const rawDist = _ikToTarget.length();
  if (rawDist < 1e-5) {
    _ikFwd.set(0, 0, 1);
  } else {
    _ikFwd.copy(_ikToTarget).multiplyScalar(1 / rawDist);
  }

  const minReach = Math.abs(L1 - L2) + 0.01;
  const maxReach = (L1 + L2) * 0.996;
  const d = THREE.MathUtils.clamp(rawDist, minReach, maxReach);
  const cosAngle = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const sinAngle = Math.sqrt(Math.max(0, 1 - cosAngle * cosAngle));

  // Orthogonalize poleDir against _ikFwd (Gram-Schmidt)
  const poleDot = poleDir.dot(_ikFwd);
  _ikBend.copy(poleDir).addScaledVector(_ikFwd, -poleDot);
  if (_ikBend.lengthSq() < 1e-6) {
    _ikBend.set(0, -1, 0);
    _ikBend.addScaledVector(_ikFwd, -_ikBend.dot(_ikFwd));
  }
  _ikBend.normalize();

  outElbow
    .copy(shoulder)
    .addScaledVector(_ikFwd, L1 * cosAngle)
    .addScaledVector(_ikBend, L1 * sinAngle);
  return outElbow;
}

export function getRiderSeatOffsets(variant: OpenSourceBikeVariant): RiderSeatOffsets {
  return RIDER_SEAT_OFFSETS[variant] ?? RIDER_SEAT_OFFSETS.MATIC;
}

const MOTORCYCLE_WHEEL_RADII: Record<OpenSourceBikeVariant, number> = {
  MATIC: 0.21,
  MAXI: 0.22,
  SCOOPY_RETRO: 0.19,
  SPORT: 0.27,
  STREET: 0.26,
};

export function getMotorcycleWheelRadius(variant: OpenSourceBikeVariant): number {
  return MOTORCYCLE_WHEEL_RADII[variant] ?? 0.24;
}

export interface MotorcyclePhysicsState {
  yaw: number;
  speed: number;
  leanZ: number;
  accelPitchX: number;
  steerSmoothed: number;
}

export interface MotorcycleInput {
  /** +1 forward (W/Up), -1 brake/reverse (S/Down) */
  throttle: number;
  /** +1 left (A/Left), -1 right (D/Right) */
  steer: number;
  /** Shift turbo/boost */
  boost: boolean;
  /** Space handbrake */
  handbrake: boolean;
}

export interface MotorcycleStepResult {
  dx: number;
  dz: number;
  speed: number;
  yaw: number;
  leanZ: number;
  accelPitchX: number;
  steerSmoothed: number;
  wheelDeltaRad: number;
  isBraking: boolean;
  speedKmh: number;
  boosting: boolean;
}

export const MOTORCYCLE_NORMAL_TOP_SPEED = 12.5; // ~45 km/h
export const MOTORCYCLE_BOOST_TOP_SPEED = 19.5; // ~70 km/h
export const MOTORCYCLE_REVERSE_MAX_SPEED = -3.2; // ~11.5 km/h
export const MOTORCYCLE_MAX_LEAN_RAD = 0.34; // ~19.5 degrees
export const MOTORCYCLE_OBB_HALF_WIDTH = 0.29; // ~0.58m true motorcycle chassis/body width (no air outside fairing)
export const MOTORCYCLE_OBB_HALF_LENGTH = 0.78; // ~1.56m true motorcycle tire-to-tire footprint

export function createInitialMotorcyclePhysics(yaw: number): MotorcyclePhysicsState {
  return {
    yaw,
    speed: 0,
    leanZ: 0,
    accelPitchX: 0,
    steerSmoothed: 0,
  };
}

/**
 * Pure arcade motorcycle physics step.
 * Forward direction in world space matches Three.js camera & avatar convention:
 *   forward = (-sin(yaw), 0, -cos(yaw))
 * Positive `steer` turns left (increases yaw) and tilts `leanZ` positive (leftward in -Z-forward space).
 */
export function stepMotorcyclePhysics(
  state: MotorcyclePhysicsState,
  input: MotorcycleInput,
  dtSec: number
): MotorcycleStepResult {
  const dt = Math.min(Math.max(dtSec, 0), 0.1);
  const throttle = THREE.MathUtils.clamp(input.throttle, -1, 1);
  const steer = THREE.MathUtils.clamp(input.steer, -1, 1);
  const boosting = Boolean(input.boost && throttle > 0.15 && !input.handbrake);

  const topSpeed = boosting ? MOTORCYCLE_BOOST_TOP_SPEED : MOTORCYCLE_NORMAL_TOP_SPEED;
  const accelRate = boosting ? 14.2 : 9.5;
  const brakeRate = 18.5;
  const handbrakeRate = 27.0;
  const coastDrag = 3.2;
  const reverseAccel = 6.2;

  let speed = state.speed;
  let isBraking = false;
  let targetAccelPitch = 0;

  if (input.handbrake) {
    isBraking = Math.abs(speed) > 0.15 || throttle < -0.1;
    const decel = handbrakeRate * dt;
    if (Math.abs(speed) <= decel) {
      speed = 0;
    } else {
      speed -= Math.sign(speed) * decel;
    }
    if (speed > 0.5) {
      targetAccelPitch = -0.045;
    }
  } else if (throttle > 0.05) {
    if (speed < -0.1) {
      // Braking out of reverse
      isBraking = true;
      speed = Math.min(0, speed + brakeRate * dt);
    } else {
      const target = topSpeed * throttle;
      if (speed < target) {
        speed = Math.min(target, speed + accelRate * throttle * dt);
        targetAccelPitch = boosting ? 0.038 : 0.022;
      } else {
        // Ease down smoothly when releasing Shift boost
        speed = Math.max(target, speed - coastDrag * 1.45 * dt);
      }
    }
  } else if (throttle < -0.05) {
    if (speed > 0.18) {
      isBraking = true;
      speed = Math.max(0, speed - brakeRate * Math.abs(throttle) * dt);
      targetAccelPitch = -0.042;
    } else {
      const targetRev = MOTORCYCLE_REVERSE_MAX_SPEED * Math.abs(throttle);
      speed = Math.max(targetRev, speed - reverseAccel * Math.abs(throttle) * dt);
      isBraking = true;
    }
  } else {
    // Natural engine braking + rolling drag
    const drag = (coastDrag + 0.04 * speed * speed) * dt;
    if (Math.abs(speed) <= drag) {
      speed = 0;
    } else {
      speed -= Math.sign(speed) * drag;
    }
  }

  // Smooth steering response
  const steerAlpha = 1 - Math.exp(-12 * dt);
  const steerSmoothed = state.steerSmoothed + (steer - state.steerSmoothed) * steerAlpha;

  // Speed-sensitive turn rate: no spinning in place at dead stop; nimble low/mid; stable high speed
  const absSpeed = Math.abs(speed);
  let yaw = state.yaw;
  if (absSpeed >= 0.18 && Math.abs(steerSmoothed) > 0.005) {
    const lowRamp = THREE.MathUtils.clamp((absSpeed - 0.18) / 2.2, 0, 1);
    const highRatio = THREE.MathUtils.clamp((absSpeed - 6.0) / 13.5, 0, 1);
    const baseTurnRate = THREE.MathUtils.lerp(2.35, 1.35, highRatio);
    const dirSign = speed >= 0 ? 1 : -1;
    yaw += steerSmoothed * baseTurnRate * lowRamp * dirSign * dt;
  }

  // Banking lean angle: tilts into the turn proportional to speed
  const leanSpeedFactor = THREE.MathUtils.clamp(absSpeed / 10.0, 0, 1);
  const leanDir = speed >= -0.1 ? 1 : -0.4;
  const targetLeanZ = steerSmoothed * leanSpeedFactor * MOTORCYCLE_MAX_LEAN_RAD * leanDir;
  const leanAlpha = 1 - Math.exp(-10 * dt);
  const leanZ = state.leanZ + (targetLeanZ - state.leanZ) * leanAlpha;

  const pitchAlpha = 1 - Math.exp(-8 * dt);
  const accelPitchX = state.accelPitchX + (targetAccelPitch - state.accelPitchX) * pitchAlpha;

  const dist = speed * dt;
  const dx = -Math.sin(yaw) * dist;
  const dz = -Math.cos(yaw) * dist;
  const wheelDeltaRad = dist / 0.24;

  state.yaw = yaw;
  state.speed = speed;
  state.leanZ = leanZ;
  state.accelPitchX = accelPitchX;
  state.steerSmoothed = steerSmoothed;

  return {
    dx,
    dz,
    speed,
    yaw,
    leanZ,
    accelPitchX,
    steerSmoothed,
    wheelDeltaRad,
    isBraking,
    speedKmh: Math.round(Math.abs(speed) * 3.6),
    boosting: boosting && speed > MOTORCYCLE_NORMAL_TOP_SPEED * 0.75,
  };
}

const _tmpBikeQuat = new THREE.Quaternion();
const _tmpBikeFwd = new THREE.Vector3();

/**
 * Converts a parked motorcycle root's world orientation (whose GLB nose points along local +Z)
 * into our -Z-forward yaw convention used by camera, avatar, and drivable motorcycle controller.
 */
export function computeWorldYawFromBikeRoot(bikeRoot: THREE.Object3D): number {
  bikeRoot.updateWorldMatrix(true, false);
  bikeRoot.getWorldQuaternion(_tmpBikeQuat);
  _tmpBikeFwd.set(0, 0, 1).applyQuaternion(_tmpBikeQuat);
  return Math.atan2(-_tmpBikeFwd.x, -_tmpBikeFwd.z);
}

/**
 * Computes candidate left (primary) and right (fallback) dismount positions beside the motorcycle.
 * In -Z-forward space, right vector is (cos(yaw), 0, -sin(yaw)), so left is (-cos(yaw), 0, +sin(yaw)).
 */
export function computeDismountOffset(
  bikeX: number,
  bikeZ: number,
  bikeYaw: number,
  sideDistance = 0.98
): { left: { x: number; z: number }; right: { x: number; z: number } } {
  const cosY = Math.cos(bikeYaw);
  const sinY = Math.sin(bikeYaw);
  return {
    left: {
      x: bikeX - cosY * sideDistance,
      z: bikeZ + sinY * sideDistance,
    },
    right: {
      x: bikeX + cosY * sideDistance,
      z: bikeZ - sinY * sideDistance,
    },
  };
}

/**
 * Returns true if (x, z) is inside an indoor area where motorcycles should not drive
 * (Lab UNIKOM computer room or Warmindo Betuah interior dining/stairs, while keeping
 * Betuah's outdoor front motorcycle parking plaza drivable).
 */
export function isMotorcyclePositionIndoors(x: number, z: number): boolean {
  if (isInsideLabRoom(x, z)) return true;
  if (isInsideSeamlessBetuahZone(x, z)) {
    const local = worldToBetuah(x, 0, z);
    if (local.z < 7.2) return true;
  }
  return false;
}

export const MOTORCYCLE_WALL_CRASH_MIN_SPEED = 7.2; // ~26 km/h blunt obstacle/wall crash
export const MOTORCYCLE_TRAFFIC_CRASH_MIN_SPEED = 4.8; // ~17 km/h street traffic impact

export interface MotorcycleCrashInput {
  preCrashSpeed: number;
  intendedDist: number;
  actualDist: number;
  hitTraffic: boolean;
  hitIndoorWall: boolean;
}

export interface MotorcycleCrashResult {
  shouldFallOff: boolean;
  damage: number;
  cause: string;
  throwSpeed: number;
  isTrafficCrash: boolean;
}

/**
 * Evaluates whether a motorcycle impact is severe enough to eject the rider off the bike
 * into a ragdoll fall, returning calibrated HP damage and throw speed.
 */
export function evaluateMotorcycleTrafficCrash(speed: number) {
  if (!Number.isFinite(speed) || speed < MOTORCYCLE_TRAFFIC_CRASH_MIN_SPEED) return null;
  return {
    shouldFallOff: true,
    damage: Math.round(THREE.MathUtils.clamp((speed - 3.5) * 3.8, 14, 62)),
    cause: 'Tabrakan Motor di Jl. Dipati Ukur',
    throwSpeed: THREE.MathUtils.clamp(speed * 0.52, 2.6, 5.8),
    isTrafficCrash: true,
  };
}

export function evaluateMotorcycleCrash(input: MotorcycleCrashInput): MotorcycleCrashResult {
  const speed = Math.abs(Number.isFinite(input.preCrashSpeed) ? input.preCrashSpeed : 0);
  const blockedRatio =
    input.intendedDist > 0.01 ? 1 - Math.max(0, input.actualDist) / input.intendedDist : 0;

  if (input.hitTraffic) {
    const crash = evaluateMotorcycleTrafficCrash(speed);
    if (crash) return crash;
  }

  if ((input.hitIndoorWall || blockedRatio >= 0.65) && speed >= MOTORCYCLE_WALL_CRASH_MIN_SPEED) {
    return {
      shouldFallOff: true,
      damage: Math.round(THREE.MathUtils.clamp((speed - 5.5) * 3.5, 14, 58)),
      cause: 'Kecelakaan Motor (Menabrak Pembatas)',
      throwSpeed: THREE.MathUtils.clamp(speed * 0.48, 2.8, 5.4),
      isTrafficCrash: false,
    };
  }

  return {
    shouldFallOff: false,
    damage: 0,
    cause: '',
    throwSpeed: 0,
    isTrafficCrash: false,
  };
}

export const MOTORCYCLE_PLAYER_HIT_MIN_SPEED = 3.2; // ~11.5 km/h
export const MOTORCYCLE_BIKE_TO_BIKE_EJECT_SPEED = 8.0; // ~29 km/h
export const MOTORCYCLE_PLAYER_HIT_COOLDOWN_MS = 1100;
export const MOTORCYCLE_INCOMING_HIT_COOLDOWN_MS = 900;
export const MOTORCYCLE_INCOMING_HIT_MAX_DIST = 6.5;

export interface MotorcyclePlayerHitCandidate {
  playerId: string;
  x: number;
  y: number;
  z: number;
  wasted: boolean;
  seatedPcId: string | null;
  ridingBike: boolean;
}

export interface MotorcyclePlayerHitResult {
  targetId: string;
  damage: number;
  dirX: number;
  dirZ: number;
  targetRidingBike: boolean;
  riderShouldCrash: boolean;
}

/**
 * Evaluates whether a moving motorcycle hits any nearby live remote player,
 * returning calibrated damage, knockback vector, and bike-vs-bike mutual crash flag.
 */
export function evaluateMotorcyclePlayerHit(input: {
  bikeX: number;
  bikeY: number;
  bikeZ: number;
  bikeYaw: number;
  bikeSpeed: number;
  candidates: readonly MotorcyclePlayerHitCandidate[];
  lastHitByTarget: ReadonlyMap<string, number>;
  nowMs: number;
}): MotorcyclePlayerHitResult | null {
  const absSpeed = Math.abs(Number.isFinite(input.bikeSpeed) ? input.bikeSpeed : 0);
  if (absSpeed < MOTORCYCLE_PLAYER_HIT_MIN_SPEED || input.candidates.length === 0) {
    return null;
  }

  const travelSign = input.bikeSpeed >= 0 ? 1 : -1;
  const fwdX = -Math.sin(input.bikeYaw) * travelSign;
  const fwdZ = -Math.cos(input.bikeYaw) * travelSign;

  let best: MotorcyclePlayerHitCandidate | null = null;
  let bestDistSq = Infinity;

  for (let i = 0; i < input.candidates.length; i += 1) {
    const c = input.candidates[i];
    if (!c.playerId || c.wasted || c.seatedPcId !== null) continue;
    const lastHit = input.lastHitByTarget.get(c.playerId) ?? -Infinity;
    if (input.nowMs - lastHit < MOTORCYCLE_PLAYER_HIT_COOLDOWN_MS) continue;
    if (Math.abs(c.y - input.bikeY) > 1.65) continue;

    const dx = c.x - input.bikeX;
    const dz = c.z - input.bikeZ;
    const hitRadius = c.ridingBike ? 1.35 : 1.15;
    const distSq = dx * dx + dz * dz;
    if (distSq > hitRadius * hitRadius) continue;

    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = c;
    }
  }

  if (!best) return null;

  const offX = best.x - input.bikeX;
  const offZ = best.z - input.bikeZ;
  const offLen = Math.hypot(offX, offZ);
  let dirX = fwdX;
  let dirZ = fwdZ;
  if (offLen > 0.05) {
    dirX = fwdX * 0.72 + (offX / offLen) * 0.28;
    dirZ = fwdZ * 0.72 + (offZ / offLen) * 0.28;
  }
  const dirLen = Math.hypot(dirX, dirZ) || 1;
  dirX /= dirLen;
  dirZ /= dirLen;

  const damage = Math.round(THREE.MathUtils.clamp((absSpeed - 2.4) * 4.2, 12, 65));
  const riderShouldCrash = best.ridingBike && absSpeed >= MOTORCYCLE_BIKE_TO_BIKE_EJECT_SPEED;

  return {
    targetId: best.playerId,
    damage,
    dirX,
    dirZ,
    targetRidingBike: best.ridingBike,
    riderShouldCrash,
  };
}

export interface IncomingBikeHitValidation {
  accepted: boolean;
  damage: number;
  dirX: number;
  dirZ: number;
  speed: number;
  riderName: string;
}

/**
 * Validates an incoming remote `player_bike_hit` payload on the victim client
 * (target match, non-wasted, per-rider cooldown, distance sanity check, clamped damage).
 */
export function validateIncomingBikeHit(
  payload: PlayerBikeHitBroadcastPayload,
  localPos: { x: number; y: number; z: number },
  myId: string,
  isLocalWasted: boolean,
  lastHitFromRiderMs: number,
  nowMs: number
): IncomingBikeHitValidation {
  const reject: IncomingBikeHitValidation = {
    accepted: false,
    damage: 0,
    dirX: 0,
    dirZ: 0,
    speed: 0,
    riderName: '',
  };

  if (!payload || payload.target_id !== myId || isLocalWasted) return reject;
  if (nowMs - lastHitFromRiderMs < MOTORCYCLE_INCOMING_HIT_COOLDOWN_MS) return reject;

  const pos = payload.impact_pos;
  if (
    !pos ||
    !Number.isFinite(pos.x) ||
    !Number.isFinite(pos.y) ||
    !Number.isFinite(pos.z) ||
    !Number.isFinite(payload.damage) ||
    !Number.isFinite(payload.speed)
  ) {
    return reject;
  }

  const dist = Math.hypot(pos.x - localPos.x, pos.z - localPos.z);
  if (dist > MOTORCYCLE_INCOMING_HIT_MAX_DIST) return reject;

  const rawDirX = Number.isFinite(payload.dir_x) ? payload.dir_x : 0;
  const rawDirZ = Number.isFinite(payload.dir_z) ? payload.dir_z : -1;
  const len = Math.hypot(rawDirX, rawDirZ);
  const dirX = len > 0.001 ? rawDirX / len : 0;
  const dirZ = len > 0.001 ? rawDirZ / len : -1;

  const damage = Math.round(THREE.MathUtils.clamp(payload.damage, 8, 70));
  const speed = THREE.MathUtils.clamp(Math.abs(payload.speed), 3.0, 22.0);
  const riderName = (payload.rider_name || 'Praktikan').trim().slice(0, 24) || 'Praktikan';

  return {
    accepted: true,
    damage,
    dirX,
    dirZ,
    speed,
    riderName,
  };
}

export type BikeTransitionMode = 'MOUNT' | 'LIFT_AND_MOUNT' | 'DISMOUNT';
export type BikeRideAnimPhase = 'LIFTING' | 'MOUNTING' | 'RIDING' | 'DISMOUNTING';

export interface BikeTransitionEvaluation {
  phase: BikeRideAnimPhase;
  phaseProgress: number;
  overallProgress: number;
  done: boolean;
  bikeLeanRad: number;
  bikeLiftY: number;
  riderSideOffset: number;
  riderBackOffset: number;
  riderYawOffset: number;
  riderLiftY: number;
  legSwingArc: number;
  torsoBend: number;
  gripReach: number;
}

function bikeSmoothstep(x: number): number {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Returns 0..1 blend for planting the rider's left foot on the asphalt when stopped or creeping.
 * 1.0 at dead stop (<= 0.45 m/s), smoothly tucking onto the footpeg across 0.45..2.6 m/s.
 */
export function computeStandingFootPlant(speedAbs: number): number {
  if (!Number.isFinite(speedAbs) || speedAbs <= 0.45) return 1;
  if (speedAbs >= 2.6) return 0;
  const t = (speedAbs - 0.45) / (2.6 - 0.45);
  return 1 - bikeSmoothstep(t);
}

/**
 * Pure procedural timeline evaluator for mounting a parked motorcycle, lifting & remounting a
 * fallen motorcycle, or dismounting onto the kickstand.
 */
export function evaluateBikeTransition(params: {
  mode: BikeTransitionMode;
  elapsedSec: number;
  durationSec: number;
  fromTipRad: number;
  side: 1 | -1;
}): BikeTransitionEvaluation {
  const { mode, elapsedSec, durationSec, fromTipRad, side } = params;
  const safeDuration = Math.max(0.05, Number.isFinite(durationSec) ? durationSec : 0.62);
  const safeFromTip = Number.isFinite(fromTipRad) ? fromTipRad : 0;
  const u = THREE.MathUtils.clamp(
    (Number.isFinite(elapsedSec) ? elapsedSec : 0) / safeDuration,
    0,
    1
  );
  const done = u >= 1;

  let phase: BikeRideAnimPhase = 'MOUNTING';
  let phaseProgress = u;
  let bikeLeanRad = 0;
  let riderSideOffset = 0;
  let riderBackOffset = 0;
  let riderYawOffset = 0;
  let riderLiftY = 0;
  let legSwingArc = 0;
  let torsoBend = 0;
  let gripReach = 1;

  if (mode === 'LIFT_AND_MOUNT') {
    const LIFT_SPLIT = 0.52;
    const tipSign = safeFromTip !== 0 ? Math.sign(safeFromTip) : side;
    const endLiftLean = tipSign * 0.045;
    if (u < LIFT_SPLIT) {
      phase = 'LIFTING';
      const p = THREE.MathUtils.clamp(u / LIFT_SPLIT, 0, 1);
      phaseProgress = p;
      const liftEase = bikeSmoothstep(Math.pow(p, 1.18));
      const sp = bikeSmoothstep(p);
      bikeLeanRad = THREE.MathUtils.lerp(safeFromTip, endLiftLean, liftEase);
      riderSideOffset = side * THREE.MathUtils.lerp(0.72, 0.58, sp);
      riderBackOffset = THREE.MathUtils.lerp(-0.08, 0.06, sp);
      riderYawOffset = -side * THREE.MathUtils.lerp(0.95, 0.62, sp);
      torsoBend = Math.sin(Math.min(1, p * 1.08) * Math.PI * 0.85) * 0.92 + 0.08 * (1 - p);
      gripReach = THREE.MathUtils.lerp(0.25, 0.88, bikeSmoothstep(Math.min(1, p * 1.4)));
      legSwingArc = 0;
      riderLiftY = 0;
    } else {
      phase = 'MOUNTING';
      const p = THREE.MathUtils.clamp((u - LIFT_SPLIT) / (1 - LIFT_SPLIT), 0, 1);
      phaseProgress = p;
      const ep = bikeSmoothstep(p);
      bikeLeanRad =
        THREE.MathUtils.lerp(endLiftLean, 0, ep) + Math.sin(p * Math.PI) * (-side * 0.045);
      riderSideOffset = side * THREE.MathUtils.lerp(0.58, 0, ep);
      riderBackOffset = THREE.MathUtils.lerp(0.06, 0, ep);
      riderYawOffset = -side * THREE.MathUtils.lerp(0.62, 0, ep);
      legSwingArc = Math.sin(p * Math.PI);
      const settleBounce =
        p > 0.65 ? Math.sin(((p - 0.65) / 0.35) * Math.PI) * 0.028 : 0;
      riderLiftY = legSwingArc * 0.075 - settleBounce;
      torsoBend = THREE.MathUtils.lerp(0.18, 0, ep);
      gripReach = THREE.MathUtils.lerp(0.88, 1.0, ep);
    }
  } else if (mode === 'MOUNT') {
    phase = 'MOUNTING';
    const p = u;
    phaseProgress = p;
    const ep = bikeSmoothstep(p);
    bikeLeanRad =
      THREE.MathUtils.lerp(safeFromTip, 0, ep) + Math.sin(p * Math.PI) * (-side * 0.035);
    riderSideOffset = side * THREE.MathUtils.lerp(0.66, 0, ep);
    riderBackOffset = THREE.MathUtils.lerp(0.12, 0, ep);
    riderYawOffset = -side * THREE.MathUtils.lerp(0.68, 0, ep);
    legSwingArc = Math.sin(p * Math.PI);
    const settleBounce = p > 0.68 ? Math.sin(((p - 0.68) / 0.32) * Math.PI) * 0.025 : 0;
    riderLiftY = legSwingArc * 0.08 - settleBounce;
    torsoBend = 0;
    gripReach = bikeSmoothstep((p - 0.18) / 0.72);
  } else {
    phase = 'DISMOUNTING';
    const p = u;
    phaseProgress = p;
    const ep = bikeSmoothstep(p);
    bikeLeanRad = THREE.MathUtils.lerp(safeFromTip, 0.085, ep);
    riderSideOffset = side * THREE.MathUtils.lerp(0, 0.72, ep);
    riderBackOffset = THREE.MathUtils.lerp(0, 0.12, ep);
    riderYawOffset = -side * THREE.MathUtils.lerp(0, 0.45, ep);
    legSwingArc = Math.sin(p * Math.PI);
    riderLiftY = legSwingArc * 0.075;
    torsoBend = 0;
    gripReach = 1 - bikeSmoothstep(p / 0.48);
  }

  const bikeLiftY = Math.min(0.14, Math.abs(bikeLeanRad) * 0.11);

  return {
    phase,
    phaseProgress,
    overallProgress: u,
    done,
    bikeLeanRad,
    bikeLiftY,
    riderSideOffset,
    riderBackOffset,
    riderYawOffset,
    riderLiftY,
    legSwingArc,
    torsoBend,
    gripReach,
  };
}
