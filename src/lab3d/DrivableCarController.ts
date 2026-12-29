import * as THREE from 'three';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';
import {
  computeDeformedCarObb,
  type CarDamageState,
  type CarHandlingImpairment,
} from './CarDamageSystem';
import {
  MOTORCYCLE_OBB_HALF_LENGTH,
  MOTORCYCLE_OBB_HALF_WIDTH,
  isMotorcyclePositionIndoors,
} from './DrivableMotorcycleController';
import {
  PLAYER_RADIUS,
  getActiveLabColliders,
  resolvePlayerMovement,
} from './labLayout';

export const DRIVABLE_CAR_LABELS: Record<OpenSourceCarVariant, string> = {
  SEDAN: 'BMW M3 E30 Sedan',
  HATCHBACK: 'Hyundai Ioniq 5 N',
  SUV: 'Audi Q7 V12 SUV',
  CALYA: 'Toyota Calya',
  MPV: 'Suzuki XL7 MPV',
  VAN: 'Minivan Dipati Ukur',
};

export interface CarSpecMetrics {
  halfWidth: number;
  halfLength: number;
  spineOffset: number;
  spineRadius: number;
  wheelRadius: number;
  topSpeed: number;
  boostTopSpeed: number;
  reverseMaxSpeed: number;
  accelRate: number;
  boostAccelRate: number;
  brakeRate: number;
  handbrakeRate: number;
  maxSteerRate: number;
  hoodEyeHeight: number;
  hoodForwardOffset: number;
  chaseDist: number;
  chaseHeight: number;
}

const CAR_METRICS: Record<OpenSourceCarVariant, CarSpecMetrics> = {
  SEDAN: {
    halfWidth: 0.9,
    halfLength: 2.18,
    spineOffset: 1.36,
    spineRadius: 0.82,
    wheelRadius: 0.33,
    topSpeed: 16.5,
    boostTopSpeed: 25.0,
    reverseMaxSpeed: -4.8,
    accelRate: 9.2,
    boostAccelRate: 14.2,
    brakeRate: 19.5,
    handbrakeRate: 26.0,
    maxSteerRate: 2.05,
    hoodEyeHeight: 1.24,
    hoodForwardOffset: 0.42,
    chaseDist: 5.6,
    chaseHeight: 2.05,
  },
  HATCHBACK: {
    halfWidth: 0.9,
    halfLength: 2.08,
    spineOffset: 1.26,
    spineRadius: 0.82,
    wheelRadius: 0.34,
    topSpeed: 17.0,
    boostTopSpeed: 25.5,
    reverseMaxSpeed: -4.8,
    accelRate: 10.2,
    boostAccelRate: 15.2,
    brakeRate: 20.5,
    handbrakeRate: 27.0,
    maxSteerRate: 2.18,
    hoodEyeHeight: 1.28,
    hoodForwardOffset: 0.4,
    chaseDist: 5.4,
    chaseHeight: 2.08,
  },
  SUV: {
    halfWidth: 0.96,
    halfLength: 2.32,
    spineOffset: 1.5,
    spineRadius: 0.82,
    wheelRadius: 0.38,
    topSpeed: 15.8,
    boostTopSpeed: 23.5,
    reverseMaxSpeed: -4.4,
    accelRate: 8.6,
    boostAccelRate: 13.0,
    brakeRate: 18.0,
    handbrakeRate: 24.5,
    maxSteerRate: 1.88,
    hoodEyeHeight: 1.46,
    hoodForwardOffset: 0.45,
    chaseDist: 6.1,
    chaseHeight: 2.32,
  },
  CALYA: {
    halfWidth: 0.825,
    halfLength: 2.035,
    spineOffset: 1.28,
    spineRadius: 0.755,
    wheelRadius: 0.29,
    topSpeed: 15,
    boostTopSpeed: 22,
    reverseMaxSpeed: -4.5,
    accelRate: 7.9,
    boostAccelRate: 12,
    brakeRate: 18,
    handbrakeRate: 24,
    maxSteerRate: 2.12,
    hoodEyeHeight: 1.32,
    hoodForwardOffset: 0.42,
    chaseDist: 5.45,
    chaseHeight: 2.08,
  },
  MPV: {
    halfWidth: 0.91,
    halfLength: 2.22,
    spineOffset: 1.4,
    spineRadius: 0.82,
    wheelRadius: 0.34,
    topSpeed: 15.2,
    boostTopSpeed: 22.5,
    reverseMaxSpeed: -4.5,
    accelRate: 8.2,
    boostAccelRate: 12.6,
    brakeRate: 18.5,
    handbrakeRate: 25.0,
    maxSteerRate: 1.98,
    hoodEyeHeight: 1.38,
    hoodForwardOffset: 0.44,
    chaseDist: 5.8,
    chaseHeight: 2.2,
  },
  VAN: {
    halfWidth: 0.93,
    halfLength: 2.28,
    spineOffset: 1.46,
    spineRadius: 0.82,
    wheelRadius: 0.35,
    topSpeed: 14.5,
    boostTopSpeed: 21.0,
    reverseMaxSpeed: -4.2,
    accelRate: 7.6,
    boostAccelRate: 11.8,
    brakeRate: 17.5,
    handbrakeRate: 24.0,
    maxSteerRate: 1.86,
    hoodEyeHeight: 1.48,
    hoodForwardOffset: 0.46,
    chaseDist: 6.0,
    chaseHeight: 2.32,
  },
};

export const VEHICLE_GRAVITY = 22.0; // m/s^2 crisp arcade-realistic gravity for car/bike drop-offs
export const VEHICLE_DROP_THRESHOLD = 0.12; // meters drop below current wheels to go airborne

export interface VehicleVerticalStepResult {
  groundY: number;
  verticalVelocity: number;
  isAirborne: boolean;
  landed: boolean;
  landingImpactSpeed: number;
}

/**
 * Steps vertical elevation & real gravity fall physics for cars and motorcycles driving off
 * higher roads/ledges onto lower ground surfaces (no invisible ledge wall or hovercraft lerp).
 */
export function stepVehicleVerticalPhysics(
  currentGroundY: number,
  targetGroundY: number,
  currentVy: number,
  dtSec: number,
  followRate = 16
): VehicleVerticalStepResult {
  const dt = Math.min(Math.max(dtSec, 0), 0.1);
  const wasAirborne = currentVy < -1e-4 || currentGroundY - targetGroundY > VEHICLE_DROP_THRESHOLD;

  if (wasAirborne) {
    const nextVy = Math.max(-28, currentVy - VEHICLE_GRAVITY * dt);
    const nextY = currentGroundY + nextVy * dt;
    if (nextY <= targetGroundY) {
      return {
        groundY: targetGroundY,
        verticalVelocity: 0,
        isAirborne: false,
        landed: true,
        landingImpactSpeed: Math.abs(nextVy),
      };
    }
    return {
      groundY: nextY,
      verticalVelocity: nextVy,
      isAirborne: true,
      landed: false,
      landingImpactSpeed: 0,
    };
  }

  const alpha = 1 - Math.exp(-followRate * dt);
  return {
    groundY: THREE.MathUtils.lerp(currentGroundY, targetGroundY, alpha),
    verticalVelocity: 0,
    isAirborne: false,
    landed: false,
    landingImpactSpeed: 0,
  };
}

export function getCarMetrics(variant: OpenSourceCarVariant): CarSpecMetrics {
  return CAR_METRICS[variant] ?? CAR_METRICS.SEDAN;
}

export interface CarPhysicsState {
  yaw: number;
  speed: number;
  steerSmoothed: number;
  bodyRollZ: number;
  accelPitchX: number;
  wheelSpinRad: number;
  /** Smoothed angular yaw velocity (rad/s) for natural turn-in & straightening inertia */
  yawVel: number;
  /** Car-local lateral tire slip velocity (m/s, +right / -left) for fluid cornering & drift */
  lateralVel: number;
  /** Current slip/drift angle (rad) between car heading and velocity vector */
  slipAngleRad: number;
  /** Speed-tapered visible front wheel steer angle (rad, up to ±0.52) */
  visualSteerAngle: number;
}

export interface CarControlInput {
  /** +1 forward (W/Up), -1 brake/reverse (S/Down) */
  throttle: number;
  /** +1 left (A/Left), -1 right (D/Right) */
  steer: number;
  /** Shift turbo boost */
  boost: boolean;
  /** Space handbrake */
  handbrake: boolean;
}

export interface CarStepResult {
  dx: number;
  dz: number;
  speed: number;
  yaw: number;
  steerSmoothed: number;
  bodyRollZ: number;
  accelPitchX: number;
  wheelDeltaRad: number;
  isBraking: boolean;
  boosting: boolean;
  speedKmh: number;
  gear: string;
  lateralVel: number;
  slipAngleRad: number;
  visualSteerAngle: number;
  isDrifting: boolean;
}

export function createInitialCarPhysics(yaw: number): CarPhysicsState {
  return {
    yaw,
    speed: 0,
    steerSmoothed: 0,
    bodyRollZ: 0,
    accelPitchX: 0,
    wheelSpinRad: 0,
    yawVel: 0,
    lateralVel: 0,
    slipAngleRad: 0,
    visualSteerAngle: 0,
  };
}

export function computeCarGear(speed: number): string {
  if (speed < -0.25) return 'R';
  if (Math.abs(speed) <= 0.25) return 'N';
  const kmh = Math.abs(speed) * 3.6;
  if (kmh < 18) return '1';
  if (kmh < 34) return '2';
  if (kmh < 52) return '3';
  if (kmh < 70) return '4';
  return '5';
}

/**
 * Realistic arcade-sim car physics step.
 * Forward vector matches Three.js camera/avatar convention:
 *   forward = (-sin(yaw), 0, -cos(yaw))
 * Positive `steer` turns left (increases yaw when moving forward, decreases yaw when reversing).
 * Cornering body roll tilts OUTWARD (opposite to motorcycles leaning inward).
 */
export function stepCarPhysics(
  state: CarPhysicsState,
  input: CarControlInput,
  variant: OpenSourceCarVariant,
  dtSec: number,
  impairment?: CarHandlingImpairment
): CarStepResult {
  const dt = Math.min(Math.max(dtSec, 0), 0.1);
  const metrics = getCarMetrics(variant);
  const throttle = THREE.MathUtils.clamp(input.throttle, -1, 1);
  const steer = THREE.MathUtils.clamp(input.steer, -1, 1);
  const boosting = Boolean(input.boost && throttle > 0.15 && !input.handbrake);

  const topSpeed = (boosting ? metrics.boostTopSpeed : metrics.topSpeed) * (impairment?.topSpeedScale ?? 1);
  const accelRate = (boosting ? metrics.boostAccelRate : metrics.accelRate) * (impairment?.accelScale ?? 1);
  const coastDrag = 2.6;
  const reverseAccel = 5.6;

  let speed = state.speed;
  let isBraking = false;
  let targetAccelPitch = 0;

  // Asymmetric progressive steering wheel response:
  // - Smooth non-twitchy turn-in on A/D press
  // - Crisp counter-steer when reversing direction
  // - Natural speed-assisted caster self-centering when released
  const prevSteer = state.steerSmoothed;
  const steerRate =
    Math.abs(steer) <= 0.05
      ? 6.8 + Math.min(Math.abs(state.speed), 15) * 0.28
      : steer * prevSteer < -0.05
        ? 11.5
        : THREE.MathUtils.lerp(8.2, 5.8, THREE.MathUtils.clamp(Math.abs(state.speed) / 22, 0, 1));
  const steerAlpha = 1 - Math.exp(-steerRate * dt);
  const steerSmoothed = prevSteer + (steer - prevSteer) * steerAlpha;
  const steerMag = Math.abs(steerSmoothed);
  const progressiveSteer = Math.sign(steerSmoothed) * (steerMag * 0.52 + steerMag * steerMag * 0.48);

  if (input.handbrake) {
    isBraking = Math.abs(speed) > 0.15 || throttle < -0.1;
    const isCornerHandbrake = Math.abs(speed) > 3.5 && Math.abs(steerSmoothed) > 0.12;
    const decel = metrics.handbrakeRate * (isCornerHandbrake ? 0.54 : 1.0) * dt;
    if (Math.abs(speed) <= decel) {
      speed = 0;
    } else {
      speed -= Math.sign(speed) * decel;
    }
    if (speed > 0.6) {
      targetAccelPitch = -0.038;
    }
  } else if (throttle > 0.05) {
    if (speed < -0.1) {
      isBraking = true;
      speed = Math.min(0, speed + metrics.brakeRate * dt);
    } else {
      const target = topSpeed * throttle;
      if (speed < target) {
        speed = Math.min(target, speed + accelRate * throttle * dt);
        targetAccelPitch = boosting ? 0.032 : 0.018;
      } else {
        speed = Math.max(target, speed - coastDrag * 1.4 * dt);
      }
    }
  } else if (throttle < -0.05) {
    if (speed > 0.2) {
      isBraking = true;
      speed = Math.max(0, speed - metrics.brakeRate * Math.abs(throttle) * dt);
      targetAccelPitch = -0.036;
    } else {
      const targetRev = metrics.reverseMaxSpeed * Math.abs(throttle);
      speed = Math.max(targetRev, speed - reverseAccel * Math.abs(throttle) * dt);
      isBraking = true;
    }
  } else {
    const drag = (coastDrag + 0.025 * speed * speed) * dt;
    if (Math.abs(speed) <= drag) {
      speed = 0;
    } else {
      speed -= Math.sign(speed) * drag;
    }
  }

  // Ackerman-like velocity-dependent yaw rate + rotational inertia (zero spin-in-place at rest)
  let absSpeed = Math.abs(speed);
  const hasWheelImpairment = Boolean(impairment && impairment.maxWheelDamage > 0.01);
  const moveRatio = hasWheelImpairment ? THREE.MathUtils.clamp((absSpeed - 0.35) / 5.5, 0, 1) : 0;
  const wheelShimmy =
    hasWheelImpairment && impairment
      ? Math.sin(state.wheelSpinRad) * 0.14 * impairment.wheelWobble * moveRatio
      : 0;
  const effectiveSteer =
    hasWheelImpairment && impairment
      ? THREE.MathUtils.clamp(
          progressiveSteer + (impairment.steerPull + wheelShimmy) * moveRatio,
          -1.15,
          1.15
        )
      : progressiveSteer;

  let targetYawRate = 0;
  if (absSpeed > 0.06) {
    const ramp = Math.pow(THREE.MathUtils.clamp((absSpeed - 0.06) / 1.45, 0, 1), 0.72);
    const highSpeedTaper = 1 / (1 + Math.max(0, absSpeed - 7.5) * 0.065);
    const driftYawBoost = input.handbrake && absSpeed > 3.5 ? 1.32 : 1.0;
    const revSign = speed >= 0 ? 1 : -1;
    targetYawRate =
      metrics.maxSteerRate * ramp * highSpeedTaper * driftYawBoost * effectiveSteer * revSign;
  }

  const prevYawVel = state.yawVel ?? 0;
  const yawAlpha = 1 - Math.exp(-(absSpeed <= 0.06 ? 24.0 : input.handbrake ? 7.5 : 11.5) * dt);
  const yawVel = absSpeed <= 0.06 ? 0 : prevYawVel + (targetYawRate - prevYawVel) * yawAlpha;
  const dYaw = yawVel * dt;
  const yaw = state.yaw + dYaw;

  // Lateral tire slip velocity for fluid, weighted cornering & controllable handbrake drift
  const prevLatVel = state.lateralVel ?? 0;
  let lateralVel = prevLatVel - speed * dYaw * (input.handbrake ? 0.92 : 0.4);
  const baseGripRate =
    input.handbrake && absSpeed > 3.0 ? 2.6 : Math.max(5.8, 8.8 - absSpeed * 0.1);
  const gripRate = baseGripRate * (impairment?.gripScale ?? 1);
  lateralVel *= Math.exp(-gripRate * dt);
  if (absSpeed <= 0.15) {
    lateralVel = 0;
  } else {
    const maxLat = Math.min(absSpeed * 0.65, 8.5);
    lateralVel = THREE.MathUtils.clamp(lateralVel, -maxLat, maxLat);
  }

  // Subtle cornering tire scrub speed bleed during hard high-speed turns/drifts
  if (absSpeed > 3.5 && Math.abs(lateralVel) > 0.35) {
    const cornerScrub = Math.abs(lateralVel) * (input.handbrake ? 0.38 : 0.18) * dt;
    speed = Math.sign(speed) * Math.max(0, absSpeed - cornerScrub);
    absSpeed = Math.abs(speed);
  }

  const slipAngleRad =
    absSpeed > 1.2 ? THREE.MathUtils.clamp(Math.atan2(lateralVel, absSpeed), -0.45, 0.45) : 0;
  const isDrifting =
    absSpeed > 4.2 &&
    (Math.abs(slipAngleRad) > 0.11 || (input.handbrake && Math.abs(lateralVel) > 1.1));

  // Dynamic outward cornering body roll (negative rollZ when turning left in -Z-forward space)
  const lateralG = THREE.MathUtils.clamp(
    ((yawVel * absSpeed) / 14.0) * (speed >= 0 ? 1 : -1) + (absSpeed / 14.0) * steerSmoothed * 0.45,
    -1.2,
    1.2
  );
  const rimVibRoll =
    hasWheelImpairment && impairment
      ? Math.sin(state.wheelSpinRad) * 0.016 * impairment.wheelWobble * moveRatio
      : 0;
  const targetRollZ = -lateralG * 0.068 + (impairment?.staticRollZ ?? 0) + rimVibRoll;
  const effectiveTargetPitch = targetAccelPitch + (impairment?.staticPitchX ?? 0);
  const suspAlpha = 1 - Math.exp(-7.8 * dt);
  const bodyRollZ = state.bodyRollZ + (targetRollZ - state.bodyRollZ) * suspAlpha;
  const accelPitchX = state.accelPitchX + (effectiveTargetPitch - state.accelPitchX) * suspAlpha;

  // Speed-tapered visible front wheel lock (deep 30° lock at parking speed, steady 16° at highway speed)
  const maxWheelSteer = THREE.MathUtils.lerp(0.52, 0.28, THREE.MathUtils.clamp(absSpeed / 22.0, 0, 1));
  const visualSteerAngle = steerSmoothed * maxWheelSteer + wheelShimmy * 0.35;

  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const dx = (fwdX * speed + rightX * lateralVel) * dt;
  const dz = (fwdZ * speed + rightZ * lateralVel) * dt;
  const wheelDeltaRad = (speed * dt) / metrics.wheelRadius;

  state.yaw = yaw;
  state.speed = speed;
  state.steerSmoothed = steerSmoothed;
  state.bodyRollZ = bodyRollZ;
  state.accelPitchX = accelPitchX;
  state.wheelSpinRad += wheelDeltaRad;
  state.yawVel = yawVel;
  state.lateralVel = lateralVel;
  state.slipAngleRad = slipAngleRad;
  state.visualSteerAngle = visualSteerAngle;

  return {
    dx,
    dz,
    speed,
    yaw,
    steerSmoothed,
    bodyRollZ,
    accelPitchX,
    wheelDeltaRad,
    isBraking,
    boosting,
    speedKmh: Math.round(absSpeed * 3.6),
    gear: computeCarGear(speed),
    lateralVel,
    slipAngleRad,
    visualSteerAngle,
    isDrifting,
  };
}

const _carQuat = new THREE.Quaternion();
const _carFwd = new THREE.Vector3();

/**
 * Extracts world-space driving yaw from a parked carRoot (which faces local +Z).
 * Driving forward vector is (-sin(yaw), 0, -cos(yaw)), so matching parked +Z gives:
 *   yaw = atan2(-fwd.x, -fwd.z).
 */
export function computeWorldYawFromCarRoot(carRoot: THREE.Object3D): number {
  carRoot.updateWorldMatrix(true, false);
  carRoot.getWorldQuaternion(_carQuat);
  _carFwd.set(0, 0, 1).applyQuaternion(_carQuat);
  return Math.atan2(-_carFwd.x, -_carFwd.z);
}

export interface CarCollisionMoveResult {
  x: number;
  z: number;
  blocked: boolean;
  hitIndoorWall: boolean;
}

export interface CarObb2D {
  x: number;
  z: number;
  /** Driving yaw in radians where forward = (-sin(yaw), -cos(yaw)), right = (cos(yaw), -sin(yaw)) */
  yaw: number;
  halfWidth: number;
  halfLength: number;
}

export interface CarObbCollisionResult {
  hit: boolean;
  pushX: number;
  pushZ: number;
  overlap: number;
}

/**
 * Exact 4-axis 2D Separating Axis Theorem (SAT) Oriented Bounding Box collision solver.
 * Returns the minimum translation vector pushing `a` cleanly flush outside `b` with zero
 * nose/door/corner penetration.
 */
export function resolveCarObbVsObb(a: CarObb2D, b: CarObb2D): CarObbCollisionResult {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const maxR = a.halfLength + a.halfWidth + b.halfLength + b.halfWidth;
  if (dx * dx + dz * dz >= maxR * maxR) {
    return { hit: false, pushX: 0, pushZ: 0, overlap: 0 };
  }

  const aCos = Math.cos(a.yaw);
  const aSin = Math.sin(a.yaw);
  const aRx = aCos;
  const aRz = -aSin;
  const aFx = -aSin;
  const aFz = -aCos;

  const bCos = Math.cos(b.yaw);
  const bSin = Math.sin(b.yaw);
  const bRx = bCos;
  const bRz = -bSin;
  const bFx = -bSin;
  const bFz = -bCos;

  let minOverlap = Infinity;
  let bestAxisX = 0;
  let bestAxisZ = 0;

  const axes: Array<[number, number]> = [
    [aRx, aRz],
    [aFx, aFz],
    [bRx, bRz],
    [bFx, bFz],
  ];

  for (let i = 0; i < 4; i += 1) {
    const ax = axes[i][0];
    const az = axes[i][1];
    const distProj = Math.abs(dx * ax + dz * az);
    const aProj =
      a.halfWidth * Math.abs(aRx * ax + aRz * az) +
      a.halfLength * Math.abs(aFx * ax + aFz * az);
    const bProj =
      b.halfWidth * Math.abs(bRx * ax + bRz * az) +
      b.halfLength * Math.abs(bFx * ax + bFz * az);
    const overlap = aProj + bProj - distProj;
    if (overlap <= 0) {
      return { hit: false, pushX: 0, pushZ: 0, overlap: 0 };
    }
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxisX = ax;
      bestAxisZ = az;
    }
  }

  // Ensure push vector points from b -> a
  if (dx * bestAxisX + dz * bestAxisZ < 0) {
    bestAxisX = -bestAxisX;
    bestAxisZ = -bestAxisZ;
  }

  const pushMag = minOverlap + 0.004;
  return {
    hit: true,
    pushX: bestAxisX * pushMag,
    pushZ: bestAxisZ * pushMag,
    overlap: minOverlap,
  };
}

export function resolveCarObbVsAabb(
  car: CarObb2D,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): CarObbCollisionResult {
  return resolveCarObbVsObb(car, {
    x: (minX + maxX) * 0.5,
    z: (minZ + maxZ) * 0.5,
    yaw: 0,
    halfWidth: (maxX - minX) * 0.5,
    halfLength: (maxZ - minZ) * 0.5,
  });
}

/**
 * Full-size 2D OBB-vs-AABB SAT car collision resolver matching exact bumper length & body width.
 * Slides smoothly along parallel walls/curbs without deadlocking forward or reverse, while
 * solidly blocking walls, buildings, and indoor rooms with zero bumper clipping.
 */
export function resolveCarMovement3Circle(
  prevX: number,
  prevZ: number,
  candX: number,
  candZ: number,
  yaw: number,
  variant: OpenSourceCarVariant,
  groundY: number,
  glassDoorOpen: boolean,
  wcDoorsOpen: readonly boolean[],
  skipColliderIds?: ReadonlySet<string>,
  targetLength?: number,
  damageState?: CarDamageState | null,
  body?: CarObb2D
): CarCollisionMoveResult {
  const m = getCarMetrics(variant);
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const baseHalfLength = targetLength ? targetLength * 0.49 : m.halfLength;
  const obb = body ?? computeDeformedCarObb(0, 0, yaw, m.halfWidth, baseHalfLength, damageState);
  const offsetX = obb.x;
  const offsetZ = obb.z;
  const halfWidth = obb.halfWidth;
  const halfLength = obb.halfLength;
  const boundR = Math.hypot(halfWidth, halfLength);

  // Continuous swept substepping prevents high-speed cars from tunneling through thin fences/walls
  // or being pushed out the far side of a 0.4m wall during a frame hitch.
  const moveDist = Math.hypot(candX - prevX, candZ - prevZ);
  const substeps = Math.min(8, Math.max(1, Math.ceil(moveDist / 0.35)));
  let curX = prevX;
  let curZ = prevZ;
  let blocked = false;

  const activeColliders = getActiveLabColliders(
    glassDoorOpen,
    wcDoorsOpen,
    groundY,
    skipColliderIds,
    (prevX + candX) * 0.5,
    (prevZ + candZ) * 0.5
  );

  for (let step = 1; step <= substeps; step += 1) {
    const frac = step / substeps;
    const prevStepX = curX;
    const prevStepZ = curZ;
    curX = prevX + (candX - prevX) * frac;
    curZ = prevZ + (candZ - prevZ) * frac;

    let stepBlocked = false;
    for (let pass = 0; pass < 3; pass += 1) {
      let anyPush = false;
      for (let j = 0; j < activeColliders.length; j += 1) {
        const c = activeColliders[j];
        const boxX = curX + offsetX;
        const boxZ = curZ + offsetZ;
        if (
          boxX + boundR <= c.minX ||
          boxX - boundR >= c.maxX ||
          boxZ + boundR <= c.minZ ||
          boxZ - boundR >= c.maxZ
        ) {
          continue;
        }
        const res = resolveCarObbVsAabb(
          { x: boxX, z: boxZ, yaw, halfWidth, halfLength },
          c.minX,
          c.maxX,
          c.minZ,
          c.maxZ
        );
        if (res.hit) {
          blocked = true;
          stepBlocked = true;
          anyPush = true;
          curX += res.pushX;
          curZ += res.pushZ;
        }
      }
      if (!anyPush) break;
    }

    if (stepBlocked && substeps > 1) {
      // Slide remainder along wall instead of re-teleporting into the same collider
      const remX = candX - (prevX + (candX - prevX) * frac);
      const remZ = candZ - (prevZ + (candZ - prevZ) * frac);
      const dxActual = curX - prevStepX;
      const dzActual = curZ - prevStepZ;
      const actualLen = Math.hypot(dxActual, dzActual);
      if (actualLen < 1e-4) break;
      const slideDot = (remX * dxActual + remZ * dzActual) / actualLen;
      if (slideDot <= 0) break;
    }
  }

  const indoorCheckOff = halfLength * 0.85;
  const checkCenterX = curX + offsetX;
  const checkCenterZ = curZ + offsetZ;
  const hitIndoorWall =
    isMotorcyclePositionIndoors(checkCenterX, checkCenterZ) ||
    isMotorcyclePositionIndoors(checkCenterX + fwdX * indoorCheckOff, checkCenterZ + fwdZ * indoorCheckOff) ||
    isMotorcyclePositionIndoors(checkCenterX - fwdX * indoorCheckOff, checkCenterZ - fwdZ * indoorCheckOff);

  if (hitIndoorWall) {
    return { x: prevX, z: prevZ, blocked: true, hitIndoorWall: true };
  }

  return { x: curX, z: curZ, blocked, hitIndoorWall: false };
}

/**
 * Exact 2D OBB-vs-AABB SAT collision resolver for motorcycles against static world walls/pillars/curbs,
 * replacing oversized circular player-radius collision so narrow bikes don't hit invisible air.
 */
export function resolveMotorcycleMovementObb(
  prevX: number,
  prevZ: number,
  candX: number,
  candZ: number,
  yaw: number,
  groundY: number,
  glassDoorOpen: boolean,
  wcDoorsOpen: readonly boolean[],
  skipColliderIds?: ReadonlySet<string>
): CarCollisionMoveResult {
  const halfWidth = MOTORCYCLE_OBB_HALF_WIDTH;
  const halfLength = MOTORCYCLE_OBB_HALF_LENGTH;
  const boundR = Math.hypot(halfWidth, halfLength);

  // Continuous swept substepping prevents fast motorcycles from tunneling through thin fences/walls
  const moveDist = Math.hypot(candX - prevX, candZ - prevZ);
  const substeps = Math.min(8, Math.max(1, Math.ceil(moveDist / 0.3)));
  let curX = prevX;
  let curZ = prevZ;
  let blocked = false;

  const activeColliders = getActiveLabColliders(
    glassDoorOpen,
    wcDoorsOpen,
    groundY,
    skipColliderIds,
    (prevX + candX) * 0.5,
    (prevZ + candZ) * 0.5
  );

  for (let step = 1; step <= substeps; step += 1) {
    const frac = step / substeps;
    const prevStepX = curX;
    const prevStepZ = curZ;
    curX = prevX + (candX - prevX) * frac;
    curZ = prevZ + (candZ - prevZ) * frac;

    let stepBlocked = false;
    for (let pass = 0; pass < 3; pass += 1) {
      let anyPush = false;
      for (let j = 0; j < activeColliders.length; j += 1) {
        const c = activeColliders[j];
        if (
          curX + boundR <= c.minX ||
          curX - boundR >= c.maxX ||
          curZ + boundR <= c.minZ ||
          curZ - boundR >= c.maxZ
        ) {
          continue;
        }
        const res = resolveCarObbVsAabb(
          { x: curX, z: curZ, yaw, halfWidth, halfLength },
          c.minX,
          c.maxX,
          c.minZ,
          c.maxZ
        );
        if (res.hit) {
          blocked = true;
          stepBlocked = true;
          anyPush = true;
          curX += res.pushX;
          curZ += res.pushZ;
        }
      }
      if (!anyPush) break;
    }

    if (stepBlocked && substeps > 1) {
      const dxActual = curX - prevStepX;
      const dzActual = curZ - prevStepZ;
      if (Math.hypot(dxActual, dzActual) < 1e-4) break;
    }
  }

  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const indoorCheckOff = halfLength * 0.8;
  const hitIndoorWall =
    isMotorcyclePositionIndoors(curX, curZ) ||
    isMotorcyclePositionIndoors(curX + fwdX * indoorCheckOff, curZ + fwdZ * indoorCheckOff) ||
    isMotorcyclePositionIndoors(curX - fwdX * indoorCheckOff, curZ - fwdZ * indoorCheckOff);

  if (hitIndoorWall) {
    return { x: prevX, z: prevZ, blocked: true, hitIndoorWall: true };
  }

  return { x: curX, z: curZ, blocked, hitIndoorWall: false };
}

/**
 * Finds a guaranteed walkable, wall-free dismount position outside the car's driver door
 * (fallback: passenger door, rear, front, diagonals, then pre-mount spot).
 */
export function findSafeCarDismountPosition(
  carX: number,
  carZ: number,
  carYaw: number,
  fallbackX: number,
  fallbackZ: number,
  glassDoorOpen: boolean,
  wcDoorsOpen: readonly boolean[],
  groundY: number,
  skipColliderIds?: ReadonlySet<string>
): { x: number; z: number } {
  const fwdX = -Math.sin(carYaw);
  const fwdZ = -Math.cos(carYaw);
  const rightX = Math.cos(carYaw);
  const rightZ = -Math.sin(carYaw);

  // Driver side (Indonesian right-hand drive -> right door first, then left door, rear, front)
  const candidates: Array<[number, number]> = [
    [carX + rightX * 1.68, carZ + rightZ * 1.68],
    [carX - rightX * 1.68, carZ - rightZ * 1.68],
    [carX - fwdX * 2.85, carZ - fwdZ * 2.85],
    [carX + fwdX * 2.85, carZ + fwdZ * 2.85],
    [carX + rightX * 1.75 - fwdX * 1.5, carZ + rightZ * 1.75 - fwdZ * 1.5],
    [carX - rightX * 1.75 - fwdX * 1.5, carZ - rightZ * 1.75 - fwdZ * 1.5],
    [fallbackX, fallbackZ],
  ];

  for (const [cx, cz] of candidates) {
    if (isMotorcyclePositionIndoors(cx, cz)) continue;
    const res = resolvePlayerMovement(
      cx,
      cz,
      cx,
      cz,
      PLAYER_RADIUS,
      undefined,
      glassDoorOpen,
      wcDoorsOpen,
      groundY,
      skipColliderIds
    );
    if (Math.hypot(res.x - cx, res.z - cz) < 0.08) {
      return { x: res.x, z: res.z };
    }
  }

  return { x: fallbackX, z: fallbackZ };
}

export interface CarWallCrashInput {
  preSignedSpeed: number;
  driveFwdX: number;
  driveFwdZ: number;
  intendedDx: number;
  intendedDz: number;
  actualDx: number;
  actualDz: number;
  wallBlocked: boolean;
  wallPushX: number;
  wallPushZ: number;
}

export interface CarWallCrashResult {
  blockedAlongTravel: boolean;
  wallNormalSpeed: number;
  wallCrashTriggered: boolean;
  wallContactDirX: number;
  wallContactDirZ: number;
}

/**
 * Frame-rate-independent wall/pillar/building crash detector (works from 30Hz up to 240Hz+).
 * Computes both longitudinal blockage and exact normal closing speed into angled walls, plus
 * the contact direction vector so side-slams dent the struck door instead of blindly denting FRONT.
 */
export function evaluateCarWallCrash(input: CarWallCrashInput): CarWallCrashResult {
  const {
    preSignedSpeed,
    driveFwdX,
    driveFwdZ,
    intendedDx,
    intendedDz,
    actualDx,
    actualDz,
    wallBlocked,
    wallPushX,
    wallPushZ,
  } = input;

  const signedIntended = intendedDx * driveFwdX + intendedDz * driveFwdZ;
  const moveDotFwd = actualDx * driveFwdX + actualDz * driveFwdZ;
  const blockedAlongTravel =
    Math.abs(signedIntended) > 1e-4 &&
    moveDotFwd * Math.sign(signedIntended) < Math.abs(signedIntended) * 0.45;

  const pushLen = Math.hypot(wallPushX, wallPushZ);
  let wallNormalSpeed = 0;
  let wallContactDirX = driveFwdX * Math.sign(preSignedSpeed || 1);
  let wallContactDirZ = driveFwdZ * Math.sign(preSignedSpeed || 1);

  if (wallBlocked && pushLen > 1e-4) {
    const wnx = wallPushX / pushLen;
    const wnz = wallPushZ / pushLen;
    const vx = driveFwdX * preSignedSpeed;
    const vz = driveFwdZ * preSignedSpeed;
    wallNormalSpeed = Math.max(0, -(vx * wnx + vz * wnz));
    wallContactDirX = -wnx;
    wallContactDirZ = -wnz;
  }

  const wallCrashTriggered =
    (blockedAlongTravel && Math.abs(preSignedSpeed) >= 2.4) ||
    (wallBlocked && wallNormalSpeed >= 2.4);

  return {
    blockedAlongTravel,
    wallNormalSpeed,
    wallCrashTriggered,
    wallContactDirX,
    wallContactDirZ,
  };
}

/**
 * Smart crash cooldown: prevents same-frame / micro-bounce spam while ensuring a light graze
 * can never swallow a major high-speed impact >= 90ms later.
 */
export function shouldAllowCarCrashCooldown(
  nowMs: number,
  lastCrashMs: number,
  lastCrashSpeed: number,
  impactSpeed: number
): boolean {
  if (lastCrashMs <= 0) return true;
  const elapsed = nowMs - lastCrashMs;
  if (elapsed >= 200) return true;
  if (elapsed >= 90 && impactSpeed >= lastCrashSpeed * 1.35) return true;
  return false;
}
