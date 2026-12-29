import * as THREE from 'three';

export type CarDamageZone = 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT';

export type CarLampCorner = 'FL' | 'FR' | 'RL' | 'RR';

export type CarWheelCorner = 'FL' | 'FR' | 'RL' | 'RR';

export interface CarHandlingImpairment {
  /** Constant steering drift pull (+left, -right) from bent wheel alignment */
  steerPull: number;
  /** Speed-dependent bent-rim steering/chassis wobble amplitude (0..1) */
  wheelWobble: number;
  /** Top speed multiplier (0.56..1.0) from bent-axle drag & engine wear */
  topSpeedScale: number;
  /** Acceleration multiplier (0.60..1.0) */
  accelScale: number;
  /** Cornering lateral tire grip multiplier (0.70..1.0) */
  gripScale: number;
  /** Persistent damaged-suspension chassis lean roll (rad) */
  staticRollZ: number;
  /** Persistent damaged-suspension front/rear sag pitch (rad) */
  staticPitchX: number;
  /** Worst individual wheel damage severity (0..1) */
  maxWheelDamage: number;
}

export interface CarHoodBounds {
  minZ: number;
  maxZ: number;
  hingeY: number;
}

export interface CarDamageState {
  integrity: number;
  zoneDamage: Record<CarDamageZone, number>;
  wheelDamage: Record<CarWheelCorner, number>;
  frontLeftLampBroken: boolean;
  frontRightLampBroken: boolean;
  rearLeftLampBroken: boolean;
  rearRightLampBroken: boolean;
  windshieldCracked: boolean;
  hoodSmokeIntensity: number;
  /** 0 = closed, 0.42 = unlatched/ajar, 0.85..1.0 = popped open ~27 deg revealing engine bay */
  hoodOpenRatio: number;
  hitCount: number;
}

export interface CarImpactEvaluation {
  applied: boolean;
  integrityDelta: number;
  dentStrength: number;
  cabinDamage: number;
  nextState: CarDamageState;
}

export function createInitialCarDamageState(): CarDamageState {
  return {
    integrity: 100,
    zoneDamage: { FRONT: 0, REAR: 0, LEFT: 0, RIGHT: 0 },
    wheelDamage: { FL: 0, FR: 0, RL: 0, RR: 0 },
    frontLeftLampBroken: false,
    frontRightLampBroken: false,
    rearLeftLampBroken: false,
    rearRightLampBroken: false,
    windshieldCracked: false,
    hoodSmokeIntensity: 0,
    hoodOpenRatio: 0,
    hitCount: 0,
  };
}

export function getNewlyBrokenLampCorners(
  prev: CarDamageState,
  next: CarDamageState
): CarLampCorner[] {
  const out: CarLampCorner[] = [];
  if (!prev.frontLeftLampBroken && next.frontLeftLampBroken) out.push('FL');
  if (!prev.frontRightLampBroken && next.frontRightLampBroken) out.push('FR');
  if (!prev.rearLeftLampBroken && next.rearLeftLampBroken) out.push('RL');
  if (!prev.rearRightLampBroken && next.rearRightLampBroken) out.push('RR');
  return out;
}

/**
 * Evaluates a car crash impact and returns updated damage state (integrity, zone crumple,
 * broken headlights/taillights, cracked windshield, engine smoke, and heavy-crash cabin jolt).
 */
export function evaluateCarImpact(
  state: CarDamageState,
  impactSpeed: number,
  zone: CarDamageZone,
  localOffsetX = 0
): CarImpactEvaluation {
  const absSpeed = Math.abs(impactSpeed);
  if (!Number.isFinite(absSpeed) || absSpeed < 2.4) {
    return {
      applied: false,
      integrityDelta: 0,
      dentStrength: 0,
      cabinDamage: 0,
      nextState: state,
    };
  }

  const dentStrength = THREE.MathUtils.clamp((absSpeed - 2.0) / 15.0, 0.18, 1.0);
  const integrityDelta = Math.round(THREE.MathUtils.clamp((absSpeed - 1.9) * 2.1, 3, 38));
  const nextIntegrity = Math.max(0, state.integrity - integrityDelta);

  const zoneDelta = THREE.MathUtils.clamp(dentStrength * 0.58, 0.14, 0.65);
  const nextZoneDamage: Record<CarDamageZone, number> = {
    ...state.zoneDamage,
    [zone]: Math.min(1, state.zoneDamage[zone] + zoneDelta),
  };

  const nextWheelDamage: Record<CarWheelCorner, number> = {
    ...(state.wheelDamage ?? { FL: 0, FR: 0, RL: 0, RR: 0 }),
  };
  if (absSpeed >= 4.2 || nextZoneDamage[zone] >= 0.32) {
    const baseWheelDelta = THREE.MathUtils.clamp((dentStrength - 0.14) * 0.62, 0.08, 0.55);
    if (zone === 'FRONT') {
      const leftW = THREE.MathUtils.clamp(0.78 - localOffsetX * 0.72, 0.18, 1.0);
      const rightW = THREE.MathUtils.clamp(0.78 + localOffsetX * 0.72, 0.18, 1.0);
      nextWheelDamage.FL = Math.min(1, nextWheelDamage.FL + baseWheelDelta * leftW);
      nextWheelDamage.FR = Math.min(1, nextWheelDamage.FR + baseWheelDelta * rightW);
    } else if (zone === 'REAR') {
      const leftW = THREE.MathUtils.clamp(0.78 - localOffsetX * 0.72, 0.18, 1.0);
      const rightW = THREE.MathUtils.clamp(0.78 + localOffsetX * 0.72, 0.18, 1.0);
      nextWheelDamage.RL = Math.min(1, nextWheelDamage.RL + baseWheelDelta * 0.85 * leftW);
      nextWheelDamage.RR = Math.min(1, nextWheelDamage.RR + baseWheelDelta * 0.85 * rightW);
    } else if (zone === 'LEFT') {
      const frontW = THREE.MathUtils.clamp(0.72 + localOffsetX * 0.65, 0.2, 1.0);
      const rearW = THREE.MathUtils.clamp(0.72 - localOffsetX * 0.65, 0.2, 1.0);
      nextWheelDamage.FL = Math.min(1, nextWheelDamage.FL + baseWheelDelta * 1.15 * frontW);
      nextWheelDamage.RL = Math.min(1, nextWheelDamage.RL + baseWheelDelta * 1.15 * rearW);
    } else {
      const frontW = THREE.MathUtils.clamp(0.72 + localOffsetX * 0.65, 0.2, 1.0);
      const rearW = THREE.MathUtils.clamp(0.72 - localOffsetX * 0.65, 0.2, 1.0);
      nextWheelDamage.FR = Math.min(1, nextWheelDamage.FR + baseWheelDelta * 1.15 * frontW);
      nextWheelDamage.RR = Math.min(1, nextWheelDamage.RR + baseWheelDelta * 1.15 * rearW);
    }
  }

  let frontLeftLampBroken = state.frontLeftLampBroken;
  let frontRightLampBroken = state.frontRightLampBroken;
  let rearLeftLampBroken = state.rearLeftLampBroken;
  let rearRightLampBroken = state.rearRightLampBroken;

  if (zone === 'FRONT' && nextZoneDamage.FRONT >= 0.34) {
    if (localOffsetX <= 0.25) frontLeftLampBroken = true;
    if (localOffsetX >= -0.25) frontRightLampBroken = true;
  } else if (zone === 'REAR' && nextZoneDamage.REAR >= 0.34) {
    if (localOffsetX <= 0.25) rearLeftLampBroken = true;
    if (localOffsetX >= -0.25) rearRightLampBroken = true;
  }

  const windshieldCracked = state.windshieldCracked || nextZoneDamage.FRONT >= 0.45;

  let hoodSmokeIntensity = state.hoodSmokeIntensity;
  if (
    nextZoneDamage.FRONT >= 0.85 ||
    (nextZoneDamage.FRONT >= 0.45 && nextIntegrity <= 28)
  ) {
    hoodSmokeIntensity = Math.max(hoodSmokeIntensity, 1.0);
  } else if (
    nextZoneDamage.FRONT >= 0.55 ||
    (nextZoneDamage.FRONT >= 0.3 && nextIntegrity <= 50)
  ) {
    hoodSmokeIntensity = Math.max(hoodSmokeIntensity, 0.45);
  }

  let hoodOpenRatio = state.hoodOpenRatio;
  if (zone === 'FRONT') {
    if (nextZoneDamage.FRONT >= 0.58 || absSpeed >= 9.5) {
      hoodOpenRatio = Math.max(
        hoodOpenRatio,
        Math.min(1, 0.85 + Math.max(0, nextZoneDamage.FRONT - 0.58) * 0.4)
      );
    } else if (nextZoneDamage.FRONT >= 0.3 || absSpeed >= 6.0) {
      hoodOpenRatio = Math.max(hoodOpenRatio, 0.42);
    }
  }

  const cabinDamage =
    absSpeed >= 12.0
      ? Math.round(THREE.MathUtils.clamp((absSpeed - 10.5) * 0.28, 1, 4))
      : 0;

  return {
    applied: true,
    integrityDelta,
    dentStrength,
    cabinDamage,
    nextState: {
      integrity: nextIntegrity,
      zoneDamage: nextZoneDamage,
      wheelDamage: nextWheelDamage,
      frontLeftLampBroken,
      frontRightLampBroken,
      rearLeftLampBroken,
      rearRightLampBroken,
      windshieldCracked,
      hoodSmokeIntensity,
      hoodOpenRatio,
      hitCount: state.hitCount + 1,
    },
  };
}

export interface DeformedCarObb {
  x: number;
  z: number;
  yaw: number;
  halfWidth: number;
  halfLength: number;
}

export const CAR_BODY_WIDTH_FIT = 0.88;
export const CAR_BODY_LENGTH_FIT = 0.95;
export const MAX_FRONT_HITBOX_INSET = 0.34;
export const MAX_REAR_HITBOX_INSET = 0.3;
export const MAX_SIDE_HITBOX_INSET = 0.18;

/**
 * Computes a tight, contact-accurate 2D car OBB that trims empty mirror/corner air padding
 * and dynamically shrinks & shifts the box inward on whichever side(s) (FRONT/REAR/LEFT/RIGHT)
 * have been crumpled by crash damage.
 */
export function computeDeformedCarObb(
  x: number,
  z: number,
  yaw: number,
  baseHalfWidth: number,
  baseHalfLength: number,
  damageState?: CarDamageState | null,
  applyBodyFit = true
): DeformedCarObb {
  const fitW = applyBodyFit ? baseHalfWidth * CAR_BODY_WIDTH_FIT : baseHalfWidth;
  const fitL = applyBodyFit ? baseHalfLength * CAR_BODY_LENGTH_FIT : baseHalfLength;

  const zd = damageState?.zoneDamage;
  if (!zd) {
    return { x, z, yaw, halfWidth: fitW, halfLength: fitL };
  }

  const frontInset = THREE.MathUtils.clamp(zd.FRONT ?? 0, 0, 1) * MAX_FRONT_HITBOX_INSET;
  const rearInset = THREE.MathUtils.clamp(zd.REAR ?? 0, 0, 1) * MAX_REAR_HITBOX_INSET;
  const leftInset = THREE.MathUtils.clamp(zd.LEFT ?? 0, 0, 1) * MAX_SIDE_HITBOX_INSET;
  const rightInset = THREE.MathUtils.clamp(zd.RIGHT ?? 0, 0, 1) * MAX_SIDE_HITBOX_INSET;

  const halfLength = Math.max(1.05, fitL - (frontInset + rearInset) * 0.5);
  const halfWidth = Math.max(0.52, fitW - (leftInset + rightInset) * 0.5);

  const fwdShift = (rearInset - frontInset) * 0.5;
  const rightShift = (leftInset - rightInset) * 0.5;

  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  return {
    x: x + fwdX * fwdShift + rightX * rightShift,
    z: z + fwdZ * fwdShift + rightZ * rightShift,
    yaw,
    halfWidth,
    halfLength,
  };
}

/**
 * Computes realistic driving handling impairment (alignment pull, bent-rim shimmy, axle drag,
 * grip loss, and damaged-suspension chassis lean) from the car's current crash damage state.
 */
export function computeCarHandlingImpairment(state: CarDamageState): CarHandlingImpairment {
  const wd = state.wheelDamage ?? { FL: 0, FR: 0, RL: 0, RR: 0 };
  const fl = THREE.MathUtils.clamp(wd.FL ?? 0, 0, 1);
  const fr = THREE.MathUtils.clamp(wd.FR ?? 0, 0, 1);
  const rl = THREE.MathUtils.clamp(wd.RL ?? 0, 0, 1);
  const rr = THREE.MathUtils.clamp(wd.RR ?? 0, 0, 1);

  const frontMax = Math.max(fl, fr);
  const allMax = Math.max(fl, fr, rl, rr);
  const avgWheel = (fl + fr + rl + rr) * 0.25;

  const rawDiff = fl - fr + (rl - rr) * 0.4;
  const symBias = Math.abs(rawDiff) < 0.08 && frontMax > 0.25 ? 0.22 * frontMax : 0;
  const steerPull = THREE.MathUtils.clamp((rawDiff + symBias) * 0.34, -0.36, 0.36);
  const wheelWobble = THREE.MathUtils.clamp(frontMax * 0.7 + allMax * 0.3, 0, 1);

  const integrityLoss = 1 - THREE.MathUtils.clamp(state.integrity / 100, 0, 1);
  const topSpeedScale = THREE.MathUtils.clamp(1 - avgWheel * 0.26 - integrityLoss * 0.16, 0.56, 1.0);
  const accelScale = THREE.MathUtils.clamp(1 - avgWheel * 0.24 - integrityLoss * 0.14, 0.6, 1.0);
  const gripScale = THREE.MathUtils.clamp(1 - allMax * 0.26, 0.7, 1.0);

  const staticRollZ = THREE.MathUtils.clamp((fl + rl - (fr + rr)) * 0.032, -0.065, 0.065);
  const staticPitchX = THREE.MathUtils.clamp(-(fl + fr - (rl + rr)) * 0.022, -0.045, 0.045);

  return {
    steerPull,
    wheelWobble,
    topSpeedScale,
    accelScale,
    gripScale,
    staticRollZ,
    staticPitchX,
    maxWheelDamage: allMax,
  };
}

/**
 * Applies visible 3D axle shift, camber tilt, toe skew, and rolling bent-rim wobble to
 * extracted car wheel pivots in GLB `holder` space (+Z front, +X left), and restores exact
 * factory alignment when `wheelDamage` is zero (repaired).
 */
export function applyCarWheelDamageVisuals(
  spinPivots: readonly THREE.Object3D[],
  frontSteerPivots: readonly THREE.Object3D[],
  state: Pick<CarDamageState, 'wheelDamage'>,
  baseSteerAngle = 0
): void {
  if (spinPivots.length === 0) return;
  const frontSet = new Set<THREE.Object3D>(frontSteerPivots);
  const wd = state.wheelDamage ?? { FL: 0, FR: 0, RL: 0, RR: 0 };

  for (let i = 0; i < spinPivots.length; i += 1) {
    const spinPivot = spinPivots[i];
    const isFront = Boolean(spinPivot.parent && frontSet.has(spinPivot.parent));
    const hostPivot = isFront ? spinPivot.parent! : spinPivot;

    let basePos = hostPivot.userData.wheelBasePos as THREE.Vector3 | undefined;
    if (!basePos) {
      basePos = hostPivot.position.clone();
      hostPivot.userData.wheelBasePos = basePos;
    }

    const corner: CarWheelCorner =
      basePos.z >= 0 ? (basePos.x >= 0 ? 'FL' : 'FR') : basePos.x >= 0 ? 'RL' : 'RR';
    const dmg = THREE.MathUtils.clamp(wd[corner] ?? 0, 0, 1);

    // Intrinsic YZX order spins local axle X first, then applies camber Z and toe/steer Y cleanly
    hostPivot.rotation.order = 'YZX';

    if (dmg <= 0.001) {
      hostPivot.position.copy(basePos);
      hostPivot.rotation.y = isFront ? baseSteerAngle : 0;
      hostPivot.rotation.z = 0;
      continue;
    }

    const sideSign = basePos.x >= 0 ? 1 : -1;
    const endSign = basePos.z >= 0 ? 1 : -1;
    const spinAngle = spinPivot.rotation.x;
    const wobbleAmp = dmg * 0.075;
    const wobbleZ = Math.sin(spinAngle) * wobbleAmp;
    const wobbleY = Math.cos(spinAngle) * wobbleAmp * 0.75;

    hostPivot.position.set(
      basePos.x - sideSign * dmg * 0.085,
      basePos.y + dmg * 0.028,
      basePos.z - endSign * dmg * 0.11
    );
    hostPivot.rotation.y = (isFront ? baseSteerAngle : 0) - sideSign * endSign * dmg * 0.22 + wobbleY;
    hostPivot.rotation.z = sideSign * dmg * 0.24 + wobbleZ;
  }
}

/**
 * Computes the closest world-space point on a car's 2D OBB hull (`-Z` forward at `carYaw = 0`)
 * to an external target point `(targetX, targetZ)` for accurate bumper/side contact localization.
 */
export function computeClosestPointOnCarObb(
  carX: number,
  carZ: number,
  carYaw: number,
  halfLength: number,
  halfWidth: number,
  targetX: number,
  targetZ: number
): { x: number; z: number } {
  const dx = targetX - carX;
  const dz = targetZ - carZ;
  const fwdX = -Math.sin(carYaw);
  const fwdZ = -Math.cos(carYaw);
  const rightX = Math.cos(carYaw);
  const rightZ = -Math.sin(carYaw);

  const clampedFwd = THREE.MathUtils.clamp(dx * fwdX + dz * fwdZ, -halfLength, halfLength);
  const clampedRight = THREE.MathUtils.clamp(dx * rightX + dz * rightZ, -halfWidth, halfWidth);
  return {
    x: carX + fwdX * clampedFwd + rightX * clampedRight,
    z: carZ + fwdZ * clampedFwd + rightZ * clampedRight,
  };
}

/**
 * Classifies an impact against another world point `(otherX, otherZ)` into the car's
 * FRONT / REAR / LEFT / RIGHT zone and signed offset along the hit face:
 * - For FRONT/REAR: lateral offset (-1 left .. +1 right).
 * - For LEFT/RIGHT: longitudinal offset (-1 rear .. +1 front).
 */
export function classifyWorldImpactZone(
  carX: number,
  carZ: number,
  carYaw: number,
  otherX: number,
  otherZ: number,
  carHalfLength = 2.15,
  carHalfWidth = 0.92
): { zone: CarDamageZone; localOffsetX: number } {
  const dx = otherX - carX;
  const dz = otherZ - carZ;
  const fwdX = -Math.sin(carYaw);
  const fwdZ = -Math.cos(carYaw);
  const rightX = Math.cos(carYaw);
  const rightZ = -Math.sin(carYaw);

  const forwardProj = dx * fwdX + dz * fwdZ;
  const rightProj = dx * rightX + dz * rightZ;
  const safeHalfLen = Math.max(0.5, carHalfLength);
  const safeHalfWid = Math.max(0.4, carHalfWidth);
  const normFwd = Math.abs(forwardProj) / safeHalfLen;
  const normSide = Math.abs(rightProj) / safeHalfWid;

  if (normFwd >= normSide) {
    return {
      zone: forwardProj >= 0 ? 'FRONT' : 'REAR',
      localOffsetX: THREE.MathUtils.clamp(rightProj / safeHalfWid, -0.95, 0.95),
    };
  }
  return {
    zone: rightProj >= 0 ? 'RIGHT' : 'LEFT',
    localOffsetX: THREE.MathUtils.clamp(forwardProj / safeHalfLen, -0.9, 0.9),
  };
}

function deterministicCreaseNoise(x: number, y: number, z: number): number {
  const s = Math.sin(x * 19.37 + y * 31.13 + z * 13.71) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

const MAX_CUMULATIVE_DENT = 0.42;

function ensureFloat32PositionAttribute(
  geo: THREE.BufferGeometry
): THREE.BufferAttribute | undefined {
  const attr = geo.attributes.position as
    | THREE.BufferAttribute
    | THREE.InterleavedBufferAttribute
    | undefined;
  if (!attr || attr.count === 0) return undefined;
  if (
    attr instanceof THREE.BufferAttribute &&
    attr.array instanceof Float32Array &&
    !attr.normalized
  ) {
    return attr;
  }
  const out = new Float32Array(attr.count * 3);
  for (let i = 0; i < attr.count; i += 1) {
    out[i * 3] = attr.getX(i);
    out[i * 3 + 1] = attr.getY(i);
    out[i * 3 + 2] = attr.getZ(i);
  }
  const fresh = new THREE.BufferAttribute(out, 3, false);
  geo.setAttribute('position', fresh);
  return fresh;
}

/**
 * Real-time 3D vertex crumple deformation ("penyok") on per-car bodywork BufferGeometries.
 * Operates in the GLB `holder` coordinate frame (+Z front, -Z rear, +X left, -X right, y=0 ground).
 * Preserves `origPositions` so cumulative dents stay strictly clamped and repairable.
 */
export function deformCarBodyGeometry(
  geometries: readonly THREE.BufferGeometry[],
  zone: CarDamageZone,
  localOffsetX: number,
  dentStrength: number,
  carHalfLength = 2.18,
  carHalfWidth = 0.92
): number {
  const clampedStrength = THREE.MathUtils.clamp(dentStrength, 0.15, 1.0);
  const clampedOffX = THREE.MathUtils.clamp(localOffsetX, -0.85, 0.85);

  // Impact center and inward crush vector in GLB `holder` (+Z forward, -X right) space
  let impX = 0;
  let impY = 0.66;
  let impZ = 0;
  let dirX = 0;
  let dirY = 0.08;
  let dirZ = 0;

  if (zone === 'FRONT') {
    impX = -clampedOffX * carHalfWidth * 0.72;
    impY = 0.58;
    impZ = carHalfLength * 0.96;
    dirX = clampedOffX * 0.18;
    dirY = 0.04;
    dirZ = -1;
  } else if (zone === 'REAR') {
    impX = -clampedOffX * carHalfWidth * 0.72;
    impY = 0.68;
    impZ = -carHalfLength * 0.96;
    dirX = clampedOffX * 0.15;
    dirY = 0.1;
    dirZ = 1;
  } else if (zone === 'LEFT') {
    impX = carHalfWidth * 0.96;
    impY = 0.72;
    impZ = clampedOffX * carHalfLength * 0.78;
    dirX = -1;
    dirY = 0.08;
    dirZ = 0;
  } else {
    impX = -carHalfWidth * 0.96;
    impY = 0.72;
    impZ = clampedOffX * carHalfLength * 0.78;
    dirX = 1;
    dirY = 0.08;
    dirZ = 0;
  }

  const dirLen = Math.hypot(dirX, dirY, dirZ) || 1;
  dirX /= dirLen;
  dirY /= dirLen;
  dirZ /= dirLen;

  const radius = THREE.MathUtils.clamp(0.75 + clampedStrength * 0.65, 0.75, 1.48);
  const radiusSq = radius * radius;
  const maxStepDent = 0.12 + clampedStrength * 0.24;

  let deformedCount = 0;

  for (let gIdx = 0; gIdx < geometries.length; gIdx += 1) {
    const geo = geometries[gIdx];
    const posAttr = ensureFloat32PositionAttribute(geo);
    if (!posAttr || posAttr.count === 0) continue;

    let orig = geo.userData.carOrigPositions as Float32Array | undefined;
    if (!orig || orig.length !== posAttr.array.length) {
      orig = new Float32Array(posAttr.array as ArrayLike<number>);
      geo.userData.carOrigPositions = orig;
    }
    let dentBase = geo.userData.carDentPositions as Float32Array | undefined;
    if (!dentBase || dentBase.length !== posAttr.array.length) {
      dentBase = new Float32Array(orig);
      geo.userData.carDentPositions = dentBase;
    }

    let geoChanged = false;
    for (let i = 0; i < posAttr.count; i += 1) {
      const i3 = i * 3;
      const ox = orig[i3];
      const oy = orig[i3 + 1];
      const oz = orig[i3 + 2];

      // Protect ONLY the central passenger safety-cell floorpan under the seats;
      // outer lower front/rear bumper lips, chin spoilers, lower aprons, diffusers & outer rocker sills
      // MUST crumple inward cohesively with the bodywork above them instead of jutting out!
      const isCentralCabinFloor =
        oy < 0.24 &&
        Math.abs(oz) < carHalfLength * 0.38 &&
        Math.abs(ox) < carHalfWidth * 0.56;
      if (isCentralCabinFloor) continue;

      const vx = dentBase[i3];
      const vy = dentBase[i3 + 1];
      const vz = dentBase[i3 + 2];

      const dx = vx - impX;
      const dy = vy - impY;
      const effDy = dy * 0.65;
      const dz = vz - impZ;
      const distSq = dx * dx + effDy * effDy + dz * dz;
      if (distSq >= radiusSq) continue;

      const dist = Math.sqrt(distSq);
      const falloff = 1 - dist / radius;
      const w = falloff * falloff;

      // Smooth structural stiffness transition from central floorpan to outer crumple overhangs
      let structuralScale = 1.0;
      if (oy < 0.26) {
        const absOzRatio = Math.abs(oz) / Math.max(0.5, carHalfLength);
        const absOxRatio = Math.abs(ox) / Math.max(0.4, carHalfWidth);
        if (absOzRatio >= 0.48 || absOxRatio >= 0.68) {
          structuralScale = 0.94;
        } else {
          const zT = (absOzRatio - 0.38) / 0.1;
          const xT = (absOxRatio - 0.56) / 0.12;
          const edgeT = THREE.MathUtils.clamp(Math.max(zT, xT), 0, 1);
          structuralScale = THREE.MathUtils.lerp(0.55, 0.94, edgeT);
        }
      }

      const stepDent = maxStepDent * w * structuralScale;
      const crease =
        deterministicCreaseNoise(vx, vy, vz) * 0.024 * clampedStrength * falloff * structuralScale;
      const hoodBuckleY =
        zone === 'FRONT' && vy > 0.82 && vz > carHalfLength * 0.26 && vz < carHalfLength * 0.88
          ? w * 0.045 * clampedStrength
          : 0;

      let nx = vx + dirX * stepDent + crease * 0.65;
      let ny = vy + dirY * stepDent + hoodBuckleY + crease * 0.45;
      let nz = vz + dirZ * stepDent + crease * 0.65;

      // Strictly clamp cumulative displacement relative to original factory vertex
      const totalDx = nx - ox;
      const totalDy = ny - oy;
      const totalDz = nz - oz;
      const totalDist = Math.hypot(totalDx, totalDy, totalDz);
      if (totalDist > MAX_CUMULATIVE_DENT) {
        const scale = MAX_CUMULATIVE_DENT / totalDist;
        nx = ox + totalDx * scale;
        ny = oy + totalDy * scale;
        nz = oz + totalDz * scale;
      }

      // Preserve realistic road ground clearance without artificially lifting low chin spoilers
      const minGroundY = Math.min(oy, 0.07);
      if (ny < minGroundY) ny = minGroundY;
      if (oy < 0.34 && ny > oy + 0.055) ny = oy + 0.055;

      dentBase[i3] = nx;
      dentBase[i3 + 1] = ny;
      dentBase[i3 + 2] = nz;
      geoChanged = true;
      deformedCount += 1;
    }

    if (geoChanged) {
      (posAttr.array as Float32Array).set(dentBase);
      geo.userData.carHoodAppliedAngle = -1;
      geo.userData.carLampDetachMask = -1;
      posAttr.needsUpdate = true;
      geo.computeVertexNormals();
    }
  }

  return deformedCount;
}

/**
 * Hinged pop-open hood deformation ("kap mobil terbuka") in GLB `holder` (+Z forward) space.
 * Selects ONLY upward-facing top-skin hood triangles/vertices on painted bodywork (strictly
 * excluding grilles, front bumpers, headlights, fenders, and lower chassis/underbody) and
 * rotates them rigidly around the car's auto-calibrated windshield-base hood hinge.
 */
export function applyHoodOpenDeformation(
  geometries: readonly THREE.BufferGeometry[],
  hoodOpenAngleRad: number,
  carHalfLength = 2.18,
  carHalfWidth = 0.92
): number {
  const clampedAngle = THREE.MathUtils.clamp(hoodOpenAngleRad, 0, 0.56);
  const SLICE_COUNT = 28;
  let movedCount = 0;

  for (let gIdx = 0; gIdx < geometries.length; gIdx += 1) {
    const geo = geometries[gIdx];
    if (geo.userData.carHoodEligible === false) continue;

    const posAttr = ensureFloat32PositionAttribute(geo);
    if (!posAttr || posAttr.count === 0) continue;

    const prevApplied = geo.userData.carHoodAppliedAngle as number | undefined;
    if (prevApplied !== undefined && Math.abs(prevApplied - clampedAngle) < 0.006) {
      continue;
    }

    let orig = geo.userData.carOrigPositions as Float32Array | undefined;
    if (!orig || orig.length !== posAttr.array.length) {
      orig = new Float32Array(posAttr.array as ArrayLike<number>);
      geo.userData.carOrigPositions = orig;
    }
    let dentBase = geo.userData.carDentPositions as Float32Array | undefined;
    if (!dentBase || dentBase.length !== posAttr.array.length) {
      dentBase = new Float32Array(orig);
      geo.userData.carDentPositions = dentBase;
    }

    let hoodIndices = geo.userData.carHoodIndices as Uint32Array | undefined;
    let hoodWeights = geo.userData.carHoodWeights as Float32Array | undefined;
    let yHinge = geo.userData.carHoodYHinge as number | undefined;
    let zHinge = geo.userData.carHoodZHinge as number | undefined;

    if (!hoodIndices || !hoodWeights || yHinge === undefined || zHinge === undefined) {
      let maxZ = -Infinity;
      for (let i = 0; i < posAttr.count; i += 1) {
        const oz = orig[i * 3 + 2];
        if (oz > maxZ) maxZ = oz;
      }

      const frontTipZ = Math.max(maxZ, carHalfLength * 0.85);
      const zFrontCut = frontTipZ * 0.94;
      const hoodHalfWidth = carHalfWidth * 0.66;
      const centerStripHalfW = hoodHalfWidth * 0.62;

      const idxList: number[] = [];
      const wList: number[] = [];
      let computedZHinge = Math.max(carHalfLength * 0.36, frontTipZ * 0.36);
      let computedYHinge = 0.86;
      let maxSelZ = -Infinity;

      const fillBins = (bins: Float32Array, fallbackY: number): void => {
        const len = bins.length;
        for (let b = 0; b < len; b += 1) {
          if (Number.isFinite(bins[b])) continue;
          let found = fallbackY;
          for (let d = 1; d < len; d += 1) {
            if (b - d >= 0 && Number.isFinite(bins[b - d])) {
              found = bins[b - d];
              break;
            }
            if (b + d < len && Number.isFinite(bins[b + d])) {
              found = bins[b + d];
              break;
            }
          }
          bins[b] = found;
        }
      };

      if (geo.index === null) {
        // Non-indexed path (all baked GLB car meshes): detect windshield gap strictly in center strip
        const triCount = Math.floor(posAttr.count / 3);
        let frontMaxY = -Infinity;

        // Pass 1: measure true hood crown height strictly in center nose region ahead of windshield
        for (let t = 0; t < triCount; t += 1) {
          const b0 = t * 9;
          const x0 = orig[b0];
          const y0 = orig[b0 + 1];
          const z0 = orig[b0 + 2];
          const x1 = orig[b0 + 3];
          const y1 = orig[b0 + 4];
          const z1 = orig[b0 + 5];
          const x2 = orig[b0 + 6];
          const y2 = orig[b0 + 7];
          const z2 = orig[b0 + 8];

          const ex1 = x1 - x0;
          const ey1 = y1 - y0;
          const ez1 = z1 - z0;
          const ex2 = x2 - x0;
          const ey2 = y2 - y0;
          const ez2 = z2 - z0;
          const nx = ey1 * ez2 - ez1 * ey2;
          const ny = ez1 * ex2 - ex1 * ez2;
          const nz = ex1 * ey2 - ey1 * ex2;
          const nLen = Math.hypot(nx, ny, nz);
          if (nLen <= 1e-8 || ny / nLen < 0.58) continue;

          const cx = (x0 + x1 + x2) / 3;
          const cy = (y0 + y1 + y2) / 3;
          const cz = (z0 + z1 + z2) / 3;
          if (cz >= frontTipZ * 0.58 && cz <= frontTipZ * 0.92 && Math.abs(cx) <= centerStripHalfW) {
            if (cy > frontMaxY) frontMaxY = cy;
          }
        }

        if (!Number.isFinite(frontMaxY)) {
          for (let t = 0; t < triCount; t += 1) {
            const b0 = t * 9;
            const x0 = orig[b0];
            const y0 = orig[b0 + 1];
            const z0 = orig[b0 + 2];
            const x1 = orig[b0 + 3];
            const y1 = orig[b0 + 4];
            const z1 = orig[b0 + 5];
            const x2 = orig[b0 + 6];
            const y2 = orig[b0 + 7];
            const z2 = orig[b0 + 8];

            const ex1 = x1 - x0;
            const ey1 = y1 - y0;
            const ez1 = z1 - z0;
            const ex2 = x2 - x0;
            const ey2 = y2 - y0;
            const ez2 = z2 - z0;
            const nx = ey1 * ez2 - ez1 * ey2;
            const ny = ez1 * ex2 - ex1 * ez2;
            const nz = ex1 * ey2 - ey1 * ex2;
            const nLen = Math.hypot(nx, ny, nz);
            if (nLen <= 1e-8 || ny / nLen < 0.58) continue;

            const cx = (x0 + x1 + x2) / 3;
            const cy = (y0 + y1 + y2) / 3;
            const cz = (z0 + z1 + z2) / 3;
            if (cz >= frontTipZ * 0.42 && cz <= zFrontCut && Math.abs(cx) <= hoodHalfWidth * 0.85) {
              if (cy > frontMaxY) frontMaxY = cy;
            }
          }
        }

        if (Number.isFinite(frontMaxY)) {
          // Pass 2: build center-strip windshield-gap detector + per-Z-slice top-skin envelope
          const searchMinZ = frontTipZ * 0.28;
          const searchSpan = Math.max(0.1, zFrontCut - searchMinZ);
          const centerSliceHasTri = new Uint8Array(SLICE_COUNT);
          const sliceTopY = new Float32Array(SLICE_COUNT);
          sliceTopY.fill(-Infinity);

          for (let t = 0; t < triCount; t += 1) {
            const b0 = t * 9;
            const x0 = orig[b0];
            const y0 = orig[b0 + 1];
            const z0 = orig[b0 + 2];
            const x1 = orig[b0 + 3];
            const y1 = orig[b0 + 4];
            const z1 = orig[b0 + 5];
            const x2 = orig[b0 + 6];
            const y2 = orig[b0 + 7];
            const z2 = orig[b0 + 8];

            const ex1 = x1 - x0;
            const ey1 = y1 - y0;
            const ez1 = z1 - z0;
            const ex2 = x2 - x0;
            const ey2 = y2 - y0;
            const ez2 = z2 - z0;
            const nx = ey1 * ez2 - ez1 * ey2;
            const ny = ez1 * ex2 - ex1 * ez2;
            const nz = ex1 * ey2 - ey1 * ex2;
            const nLen = Math.hypot(nx, ny, nz);
            if (nLen <= 1e-8 || ny / nLen < 0.58) continue;

            const cx = (x0 + x1 + x2) / 3;
            const cy = (y0 + y1 + y2) / 3;
            const cz = (z0 + z1 + z2) / 3;
            const maxTriY = Math.max(y0, y1, y2);
            if (
              cz < searchMinZ ||
              cz > zFrontCut ||
              Math.abs(cx) > hoodHalfWidth ||
              maxTriY > frontMaxY + 0.08 ||
              cy < frontMaxY - 0.28
            ) {
              continue;
            }
            const minTriZ = Math.min(z0, z1, z2);
            const maxTriZ = Math.max(z0, z1, z2);
            const s0 = Math.max(0, Math.floor(((minTriZ - searchMinZ) / searchSpan) * SLICE_COUNT));
            const s1 = Math.min(
              SLICE_COUNT - 1,
              Math.floor(((maxTriZ - searchMinZ) / searchSpan) * SLICE_COUNT)
            );
            for (let s = s0; s <= s1; s += 1) {
              if (cy > sliceTopY[s]) sliceTopY[s] = cy;
              if (Math.abs(cx) <= centerStripHalfW) centerSliceHasTri[s] = 1;
            }
          }

          let startSlice = Math.floor(SLICE_COUNT * 0.72);
          while (startSlice < SLICE_COUNT - 1 && !centerSliceHasTri[startSlice]) {
            startSlice += 1;
          }
          let rearSlice = startSlice;
          let emptyRun = 0;
          for (let s = startSlice; s >= 0; s -= 1) {
            if (centerSliceHasTri[s]) {
              rearSlice = s;
              emptyRun = 0;
            } else {
              emptyRun += 1;
              if (emptyRun >= 2) break;
            }
          }
          const detectedRearZ = searchMinZ + (rearSlice / SLICE_COUNT) * searchSpan;
          fillBins(sliceTopY, frontMaxY);

          // Pass 3: select ONLY upward-facing top-skin hood triangles ahead of windshield gap
          let minSelZ = Infinity;
          for (let t = 0; t < triCount; t += 1) {
            const b0 = t * 9;
            const x0 = orig[b0];
            const y0 = orig[b0 + 1];
            const z0 = orig[b0 + 2];
            const x1 = orig[b0 + 3];
            const y1 = orig[b0 + 4];
            const z1 = orig[b0 + 5];
            const x2 = orig[b0 + 6];
            const y2 = orig[b0 + 7];
            const z2 = orig[b0 + 8];

            const ex1 = x1 - x0;
            const ey1 = y1 - y0;
            const ez1 = z1 - z0;
            const ex2 = x2 - x0;
            const ey2 = y2 - y0;
            const ez2 = z2 - z0;
            const nx = ey1 * ez2 - ez1 * ey2;
            const ny = ez1 * ex2 - ex1 * ez2;
            const nz = ex1 * ey2 - ey1 * ex2;
            const nLen = Math.hypot(nx, ny, nz);
            if (nLen <= 1e-8 || ny / nLen < 0.58) continue;

            const cx = (x0 + x1 + x2) / 3;
            const cy = (y0 + y1 + y2) / 3;
            const cz = (z0 + z1 + z2) / 3;
            const minTriZ = Math.min(z0, z1, z2);
            const maxTriZ = Math.max(z0, z1, z2);
            const maxTriAbsX = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(x2));
            const minTriY = Math.min(y0, y1, y2);
            const maxTriY = Math.max(y0, y1, y2);

            if (
              cz < detectedRearZ ||
              minTriZ < detectedRearZ - 0.04 ||
              cz > zFrontCut ||
              maxTriZ > frontTipZ * 0.96
            ) {
              continue;
            }
            if (Math.abs(cx) >= hoodHalfWidth || maxTriAbsX > hoodHalfWidth + 0.08) {
              continue;
            }

            const s = Math.min(
              SLICE_COUNT - 1,
              Math.max(0, Math.floor(((cz - searchMinZ) / searchSpan) * SLICE_COUNT))
            );
            const localTopY = sliceTopY[s];
            if (
              cy < localTopY - 0.075 ||
              minTriY < localTopY - 0.12 ||
              cy < frontMaxY - 0.26 ||
              maxTriY > frontMaxY + 0.08
            ) {
              continue;
            }

            const vBase = t * 3;
            idxList.push(vBase, vBase + 1, vBase + 2);
            if (minTriZ < minSelZ) minSelZ = minTriZ;
            if (maxTriZ > maxSelZ) maxSelZ = maxTriZ;
          }

          if (idxList.length > 0 && Number.isFinite(minSelZ)) {
            computedZHinge = minSelZ;
            let hYSum = 0;
            let hYCnt = 0;
            for (let k = 0; k < idxList.length; k += 1) {
              const i3 = idxList[k] * 3;
              const oz = orig[i3 + 2];
              if (oz <= minSelZ + 0.08) {
                hYSum += orig[i3 + 1];
                hYCnt += 1;
              }
            }
            computedYHinge = hYCnt > 0 ? hYSum / hYCnt : frontMaxY;
            for (let k = 0; k < idxList.length; k += 1) {
              const oz = orig[idxList[k] * 3 + 2];
              wList.push(THREE.MathUtils.clamp((oz - computedZHinge) / 0.06, 0, 1));
            }
            geo.userData.carHoodBounds = {
              minZ: computedZHinge,
              maxZ: maxSelZ,
              hingeY: computedYHinge,
            } satisfies CarHoodBounds;
          }
        }
      } else {
        // Indexed path (fallback meshes & unit test geometries): require upward vertex normals + top-skin envelope
        if (!geo.attributes.normal) {
          geo.computeVertexNormals();
        }
        const normAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
        let frontMaxY = -Infinity;
        const idxSearchMinZ = Math.max(carHalfLength * 0.36, frontTipZ * 0.36);
        const zSpan = Math.max(0.05, zFrontCut - idxSearchMinZ);

        for (let i = 0; i < posAttr.count; i += 1) {
          const ny = normAttr ? normAttr.getY(i) : 0;
          if (ny < 0.58) continue;
          const ox = orig[i * 3];
          const oy = orig[i * 3 + 1];
          const oz = orig[i * 3 + 2];
          if (oz >= frontTipZ * 0.42 && oz <= zFrontCut && Math.abs(ox) <= hoodHalfWidth * 0.85) {
            if (oy > frontMaxY) frontMaxY = oy;
          }
        }

        if (Number.isFinite(frontMaxY)) {
          const binTopY = new Float32Array(SLICE_COUNT);
          binTopY.fill(-Infinity);

          for (let i = 0; i < posAttr.count; i += 1) {
            const ny = normAttr ? normAttr.getY(i) : 0;
            if (ny < 0.58) continue;
            const ox = orig[i * 3];
            const oy = orig[i * 3 + 1];
            const oz = orig[i * 3 + 2];
            if (
              oz < idxSearchMinZ ||
              oz > zFrontCut ||
              Math.abs(ox) > hoodHalfWidth ||
              oy > frontMaxY + 0.08
            ) {
              continue;
            }
            const bin = Math.min(
              SLICE_COUNT - 1,
              Math.max(0, Math.floor(((oz - idxSearchMinZ) / zSpan) * SLICE_COUNT))
            );
            if (oy > binTopY[bin]) binTopY[bin] = oy;
          }

          fillBins(binTopY, frontMaxY);
          let minSelZ = Infinity;

          for (let i = 0; i < posAttr.count; i += 1) {
            const ny = normAttr ? normAttr.getY(i) : 0;
            if (ny < 0.58) continue;
            const ox = orig[i * 3];
            const oy = orig[i * 3 + 1];
            const oz = orig[i * 3 + 2];
            if (oz < idxSearchMinZ || oz > zFrontCut || Math.abs(ox) >= hoodHalfWidth) {
              continue;
            }
            const bin = Math.min(
              SLICE_COUNT - 1,
              Math.max(0, Math.floor(((oz - idxSearchMinZ) / zSpan) * SLICE_COUNT))
            );
            const localTopY = binTopY[bin];
            if (oy < localTopY - 0.065 || oy < frontMaxY - 0.26 || oy > frontMaxY + 0.07) {
              continue;
            }
            idxList.push(i);
            if (oz < minSelZ) minSelZ = oz;
            if (oz > maxSelZ) maxSelZ = oz;
          }

          if (idxList.length > 0 && Number.isFinite(minSelZ)) {
            computedZHinge = minSelZ;
            let hYSum = 0;
            let hYCnt = 0;
            for (let k = 0; k < idxList.length; k += 1) {
              const i3 = idxList[k] * 3;
              if (orig[i3 + 2] <= minSelZ + 0.08) {
                hYSum += orig[i3 + 1];
                hYCnt += 1;
              }
            }
            computedYHinge = hYCnt > 0 ? hYSum / hYCnt : frontMaxY;
            for (let k = 0; k < idxList.length; k += 1) {
              const oz = orig[idxList[k] * 3 + 2];
              wList.push(THREE.MathUtils.clamp((oz - computedZHinge) / 0.06, 0, 1));
            }
            geo.userData.carHoodBounds = {
              minZ: computedZHinge,
              maxZ: maxSelZ,
              hingeY: computedYHinge,
            } satisfies CarHoodBounds;
          }
        }
      }

      hoodIndices = new Uint32Array(idxList);
      hoodWeights = new Float32Array(wList);
      yHinge = computedYHinge;
      zHinge = computedZHinge;
      geo.userData.carHoodIndices = hoodIndices;
      geo.userData.carHoodWeights = hoodWeights;
      geo.userData.carHoodYHinge = yHinge;
      geo.userData.carHoodZHinge = zHinge;
    }

    if (hoodIndices.length === 0) {
      geo.userData.carHoodAppliedAngle = clampedAngle;
      continue;
    }

    const arr = posAttr.array as Float32Array;
    let geoMoved = 0;
    for (let k = 0; k < hoodIndices.length; k += 1) {
      const i3 = hoodIndices[k] * 3;
      const bx = dentBase[i3];
      const by = dentBase[i3 + 1];
      const bz = dentBase[i3 + 2];
      const ang = clampedAngle * hoodWeights[k];
      if (ang <= 1e-4) {
        arr[i3] = bx;
        arr[i3 + 1] = by;
        arr[i3 + 2] = bz;
      } else {
        const dy = by - yHinge;
        const dz = bz - zHinge;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        arr[i3] = bx;
        arr[i3 + 1] = yHinge + dy * cosA + dz * sinA;
        arr[i3 + 2] = zHinge + dz * cosA - dy * sinA;
        geoMoved += 1;
      }
    }

    movedCount += geoMoved;
    geo.userData.carHoodAppliedAngle = clampedAngle;
    posAttr.needsUpdate = true;
    if (geoMoved > 0) {
      geo.computeVertexNormals();
    }
  }

  return movedCount;
}

/**
 * Cleanly detaches ("copot") broken headlight/taillight corner triangles on geometries
 * tagged `carLampCluster = true` so shattered lamps never float in front of a crushed bumper.
 * Unbroken lamps remain at their exact `dentBase` coordinates; `orig` stays intact for repair.
 */
export function applyBrokenLampDetachment(
  geometries: readonly THREE.BufferGeometry[],
  damageState: Pick<
    CarDamageState,
    'frontLeftLampBroken' | 'frontRightLampBroken' | 'rearLeftLampBroken' | 'rearRightLampBroken'
  >,
  carHalfLength = 2.18,
  _carHalfWidth = 0.92
): number {
  const fl = damageState.frontLeftLampBroken;
  const fr = damageState.frontRightLampBroken;
  const rl = damageState.rearLeftLampBroken;
  const rr = damageState.rearRightLampBroken;
  const mask = (fl ? 1 : 0) | (fr ? 2 : 0) | (rl ? 4 : 0) | (rr ? 8 : 0);
  const zThresh = carHalfLength * 0.62;
  const sideX = 0.14;
  const maxLampY = 1.46;
  let detachedCount = 0;

  const isCornerBroken = (cx: number, cy: number, cz: number): boolean => {
    if (cy > maxLampY) return false;
    if (cz >= zThresh) {
      return (fl && fr) || (fl && cx > sideX) || (fr && cx < -sideX);
    }
    if (cz <= -zThresh) {
      return (rl && rr) || (rl && cx > sideX) || (rr && cx < -sideX);
    }
    return false;
  };

  for (let gIdx = 0; gIdx < geometries.length; gIdx += 1) {
    const geo = geometries[gIdx];
    if (geo.userData.carLampCluster !== true) continue;

    const posAttr = ensureFloat32PositionAttribute(geo);
    if (!posAttr || posAttr.count === 0) continue;

    if (geo.userData.carLampDetachMask === mask) continue;

    let orig = geo.userData.carOrigPositions as Float32Array | undefined;
    if (!orig || orig.length !== posAttr.array.length) {
      orig = new Float32Array(posAttr.array as ArrayLike<number>);
      geo.userData.carOrigPositions = orig;
    }
    let dentBase = geo.userData.carDentPositions as Float32Array | undefined;
    if (!dentBase || dentBase.length !== posAttr.array.length) {
      dentBase = new Float32Array(orig);
      geo.userData.carDentPositions = dentBase;
    }

    const arr = posAttr.array as Float32Array;
    arr.set(dentBase);

    if (mask !== 0) {
      if (geo.index === null) {
        const triCount = Math.floor(posAttr.count / 3);
        for (let t = 0; t < triCount; t += 1) {
          const b0 = t * 9;
          const ocx = (orig[b0] + orig[b0 + 3] + orig[b0 + 6]) / 3;
          const ocy = (orig[b0 + 1] + orig[b0 + 4] + orig[b0 + 7]) / 3;
          const ocz = (orig[b0 + 2] + orig[b0 + 5] + orig[b0 + 8]) / 3;
          if (!isCornerBroken(ocx, ocy, ocz)) continue;
          const rx = ocx * 0.88;
          const ry = Math.max(0.35, ocy - 0.04);
          const rz = ocz * 0.88;
          arr[b0] = rx;
          arr[b0 + 1] = ry;
          arr[b0 + 2] = rz;
          arr[b0 + 3] = rx;
          arr[b0 + 4] = ry;
          arr[b0 + 5] = rz;
          arr[b0 + 6] = rx;
          arr[b0 + 7] = ry;
          arr[b0 + 8] = rz;
          detachedCount += 1;
        }
      } else {
        for (let i = 0; i < posAttr.count; i += 1) {
          const i3 = i * 3;
          const ox = orig[i3];
          const oy = orig[i3 + 1];
          const oz = orig[i3 + 2];
          if (!isCornerBroken(ox, oy, oz)) continue;
          arr[i3] = ox * 0.88;
          arr[i3 + 1] = Math.max(0.35, oy - 0.04);
          arr[i3 + 2] = oz * 0.88;
          detachedCount += 1;
        }
      }
    }

    geo.userData.carLampDetachMask = mask;
    posAttr.needsUpdate = true;
  }

  return detachedCount;
}

/**
 * Restores all deformed car bodywork vertices and hood hinge back to exact original factory positions.
 */
export function repairCarBodyGeometry(geometries: readonly THREE.BufferGeometry[]): void {
  for (let gIdx = 0; gIdx < geometries.length; gIdx += 1) {
    const geo = geometries[gIdx];
    const orig = geo.userData.carOrigPositions as Float32Array | undefined;
    const posAttr = ensureFloat32PositionAttribute(geo);
    if (!orig || !posAttr || orig.length !== posAttr.array.length) continue;
    (posAttr.array as Float32Array).set(orig);
    const dentBase = geo.userData.carDentPositions as Float32Array | undefined;
    if (dentBase && dentBase.length === orig.length) {
      dentBase.set(orig);
    }
    geo.userData.carHoodAppliedAngle = 0;
    geo.userData.carLampDetachMask = 0;
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
  }
}

export interface CarCrashEffectsHandle {
  setCabinView: (eyeHeight?: number) => void;
  triggerImpactBurst: (zone: CarDamageZone, localOffsetX: number, strength: number) => void;
  triggerLampDetachBurst: (corners: readonly CarLampCorner[]) => void;
  syncHoodBounds: (bounds: CarHoodBounds) => void;
  syncDamageVisuals: (state: CarDamageState) => void;
  update: (dtSec: number, carSpeed: number) => number;
  getHoodAngleRad: () => number;
  dispose: () => void;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface SmokePuff {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vx: number;
  vy: number;
  vz: number;
  rotSpeed: number;
  swirlPhase: number;
  baseScale: number;
  maxScale: number;
  maxOpacity: number;
  heavy: boolean;
  life: number;
  maxLife: number;
}

let sharedSmokePuffTex: THREE.CanvasTexture | null | undefined;

/**
 * Generates and caches a single 128x128 soft volumetric cloud-puff CanvasTexture shared
 * across all cars so engine smoke looks organic and wispy with near-zero GPU/memory cost.
 */
function getSharedSmokePuffTexture(): THREE.CanvasTexture | null {
  if (sharedSmokePuffTex !== undefined) return sharedSmokePuffTex;
  if (typeof document === 'undefined' || /jsdom/i.test(navigator.userAgent || '')) {
    sharedSmokePuffTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    sharedSmokePuffTex = null;
    return null;
  }

  ctx.clearRect(0, 0, 128, 128);
  // 7 overlapping off-center soft radial lobes produce a natural billowing smoke cloud
  const lobes: Array<[number, number, number, number]> = [
    [64, 64, 46, 0.42],
    [48, 56, 36, 0.34],
    [80, 58, 34, 0.32],
    [56, 76, 35, 0.30],
    [76, 74, 32, 0.28],
    [62, 46, 30, 0.26],
    [64, 64, 58, 0.16],
  ];
  for (const [lx, ly, r, alpha] of lobes) {
    const grad = ctx.createRadialGradient(lx, ly, r * 0.08, lx, ly, r);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(0.45, `rgba(248, 250, 252, ${alpha * 0.62})`);
    grad.addColorStop(0.8, `rgba(235, 240, 245, ${alpha * 0.18})`);
    grad.addColorStop(1, 'rgba(235, 240, 245, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sharedSmokePuffTex = tex;
  return tex;
}

function createCrackedWindshieldTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined' || /jsdom/i.test(navigator.userAgent || '')) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 256, 128);
  const cx = 148;
  const cy = 62;
  ctx.strokeStyle = 'rgba(235, 245, 255, 0.78)';
  ctx.lineWidth = 1.6;

  // Radial spiderweb fracture rays
  const rays = 14;
  for (let i = 0; i < rays; i += 1) {
    const ang = (i / rays) * Math.PI * 2 + (i % 2) * 0.14;
    const len = 32 + ((i * 29) % 58);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * len * 0.55, cy + Math.sin(ang) * len * 0.45);
    ctx.lineTo(cx + Math.cos(ang + 0.08) * len, cy + Math.sin(ang + 0.08) * len * 0.72);
    ctx.stroke();
  }
  // Concentric shatter rings
  ctx.lineWidth = 1.1;
  for (const r of [12, 26, 44]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * 0.72, 0.12, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lightweight 3D crash VFX attached to the car's `suspensionGroup` (-Z forward space):
 * - Impact sparks & paint-shard debris burst
 * - Rising engine hood smoke puffs when damaged
 * - Procedural spiderweb cracked windshield overlay
 */
export function createCarCrashEffects(
  parent: THREE.Group,
  carHalfLength: number,
  forwardSign: 1 | -1 = -1
): CarCrashEffectsHandle {
  const fxGroup = new THREE.Group();
  fxGroup.name = 'CarCrashEffectsGroup';
  parent.add(fxGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const sparkGeo = new THREE.BoxGeometry(0.055, 0.045, 0.14);
  geos.push(sparkGeo);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
  const debrisMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.7 });
  mats.push(sparkMat, debrisMat);

  const sparks: SparkParticle[] = [];
  for (let i = 0; i < 14; i += 1) {
    const mesh = new THREE.Mesh(sparkGeo, i % 3 === 0 ? debrisMat : sparkMat);
    mesh.visible = false;
    fxGroup.add(mesh);
    sparks.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.5 });
  }

  // Lightweight broken headlight/taillight lens & housing shard pool (0 draw calls when intact!)
  const lampShardGeo = new THREE.BoxGeometry(0.085, 0.048, 0.065);
  geos.push(lampShardGeo);
  const frontGlassShardMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.78,
  });
  const rearLensShardMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.18,
    metalness: 0.12,
    transparent: true,
    opacity: 0.82,
  });
  const housingShardMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.45,
  });
  mats.push(frontGlassShardMat, rearLensShardMat, housingShardMat);

  const lampShards: SparkParticle[] = [];
  for (let i = 0; i < 12; i += 1) {
    const mesh = new THREE.Mesh(lampShardGeo, i % 3 === 0 ? housingShardMat : frontGlassShardMat);
    mesh.visible = false;
    fxGroup.add(mesh);
    lampShards.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.9 });
  }
  let lampShardCursor = 0;

  // Soft camera-facing billowing smoke sprites (12 sprites = 24 tris total vs 288 tris for dodecahedrons!)
  const smokeTex = getSharedSmokePuffTexture();
  const smokePuffs: SmokePuff[] = [];
  for (let i = 0; i < 12; i += 1) {
    const mat = new THREE.SpriteMaterial({
      map: smokeTex ?? undefined,
      color: 0xe5e7eb,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    mats.push(mat);
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    fxGroup.add(sprite);
    smokePuffs.push({
      sprite,
      mat,
      vx: 0,
      vy: 0,
      vz: 0,
      rotSpeed: 0,
      swirlPhase: i * 1.13,
      baseScale: 0.34,
      maxScale: 1.4,
      maxOpacity: 0.44,
      heavy: false,
      life: 0,
      maxLife: 1.3,
    });
  }

  // Cracked windshield quad (aligned to forwardSign: -1 for player suspensionGroup, +1 for world carRoot)
  const crackTex = createCrackedWindshieldTexture();
  if (crackTex) textures.push(crackTex);
  const crackGeo = new THREE.PlaneGeometry(1.32, 0.58);
  geos.push(crackGeo);
  const crackMat = new THREE.MeshBasicMaterial({
    map: crackTex ?? undefined,
    color: 0xffffff,
    transparent: true,
    opacity: crackTex ? 0.85 : 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  mats.push(crackMat);
  const crackMesh = new THREE.Mesh(crackGeo, crackMat);
  crackMesh.name = 'CarCrackedWindshield';
  crackMesh.position.set(0, 1.12, forwardSign * carHalfLength * 0.24);
  crackMesh.rotation.x = forwardSign === -1 ? -0.68 : 0.68;
  crackMesh.visible = false;
  fxGroup.add(crackMesh);

  // Compact dark engine-bay compartment revealed only when hood pops open (0 draw calls when undamaged!)
  const engineBayGroup = new THREE.Group();
  engineBayGroup.name = 'CarEngineBayGroup';
  engineBayGroup.visible = false;
  const bayDarkMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.9, metalness: 0.25 });
  const valveMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.45, metalness: 0.7 });
  const intakeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.8 });
  mats.push(bayDarkMat, valveMat, intakeMat);

  const bayGeo = new THREE.BoxGeometry(1.04, 0.22, carHalfLength * 0.48);
  const blockGeo = new THREE.BoxGeometry(0.56, 0.24, 0.58);
  const railGeo = new THREE.BoxGeometry(0.76, 0.08, 0.14);
  const radGeo = new THREE.BoxGeometry(0.86, 0.26, 0.08);
  geos.push(bayGeo, blockGeo, railGeo, radGeo);

  let bayBaseFloorY = 0.64;
  let bayBaseScaleZ = 1.0;
  let bayBaseMidZ = carHalfLength * 0.56;
  let engineBaseZ = carHalfLength * 0.54;
  let intakeBaseY = 0.87;
  let intakeBaseZ = carHalfLength * 0.46;
  let radiatorBaseZ = carHalfLength * 0.8;
  let frontCrushRatio = 0;
  let frontImpactBiasX = 0;

  const bayFloor = new THREE.Mesh(bayGeo, bayDarkMat);
  bayFloor.name = 'CarEngineBayFloor';
  const engineBlock = new THREE.Mesh(blockGeo, valveMat);
  engineBlock.name = 'CarEngineBlock';
  const intakeRail = new THREE.Mesh(railGeo, intakeMat);
  intakeRail.name = 'CarEngineIntakeRail';
  const radiator = new THREE.Mesh(radGeo, bayDarkMat);
  radiator.name = 'CarEngineRadiator';
  engineBayGroup.add(bayFloor, engineBlock, intakeRail, radiator);
  fxGroup.add(engineBayGroup);

  const applyEngineBayCrushLayout = () => {
    const crush = THREE.MathUtils.clamp(frontCrushRatio, 0, 1);
    const rightSign = -forwardSign;
    const bias = Math.abs(frontImpactBiasX) > 0.08 ? frontImpactBiasX : 0.32;

    bayFloor.scale.set(1, 1, bayBaseScaleZ * (1 - crush * 0.42));
    bayFloor.position.set(
      0,
      bayBaseFloorY - crush * 0.03,
      forwardSign * (bayBaseMidZ - crush * 0.22)
    );
    bayFloor.rotation.set(-forwardSign * crush * 0.09, 0, 0);

    const radPushBack = crush > 0.001 ? 0.06 + crush * 0.34 : 0;
    radiator.scale.set(1 - crush * 0.08, 1, 1 - crush * 0.28);
    radiator.position.set(
      -rightSign * frontImpactBiasX * crush * 0.06,
      bayBaseFloorY + 0.09 - crush * 0.05,
      forwardSign * (radiatorBaseZ - radPushBack)
    );
    radiator.rotation.set(
      forwardSign * crush * 0.34,
      -rightSign * frontImpactBiasX * crush * 0.28,
      rightSign * bias * crush * 0.08
    );

    engineBlock.position.set(
      -rightSign * frontImpactBiasX * crush * 0.04,
      bayBaseFloorY + 0.11 - crush * 0.065,
      forwardSign * (engineBaseZ - crush * 0.2)
    );
    engineBlock.rotation.set(
      forwardSign * crush * 0.16,
      -rightSign * frontImpactBiasX * crush * 0.1,
      rightSign * bias * crush * 0.14
    );

    intakeRail.position.set(
      -rightSign * frontImpactBiasX * crush * 0.05,
      intakeBaseY - crush * 0.075,
      forwardSign * (intakeBaseZ - crush * 0.21)
    );
    intakeRail.rotation.set(
      forwardSign * crush * 0.18,
      -rightSign * frontImpactBiasX * crush * 0.12,
      rightSign * bias * crush * 0.16
    );
  };
  applyEngineBayCrushLayout();

  let smokeIntensity = 0;
  let smokeSpawnAccum = 0;
  let smokeCursor = 0;
  let targetHoodAngle = 0;
  let currentHoodAngle = 0;
  let hoodVel = 0;
  let flutterClock = 0;

  return {
    triggerImpactBurst: (zone, localOffsetX, strength) => {
      // Convert zone into parent local space (forwardSign = -1 -> -Z fwd/+X right; forwardSign = +1 -> +Z fwd/-X right)
      const rightSign = -forwardSign;
      let ox = 0;
      let oy = 0.68;
      let oz = 0;
      let nx = 0;
      let nz = 0;
      if (zone === 'FRONT') {
        frontImpactBiasX = THREE.MathUtils.clamp(localOffsetX, -0.85, 0.85);
        ox = rightSign * localOffsetX * 0.65;
        oz = forwardSign * carHalfLength * 0.96;
        nz = forwardSign;
      } else if (zone === 'REAR') {
        ox = rightSign * localOffsetX * 0.65;
        oz = -forwardSign * carHalfLength * 0.96;
        nz = -forwardSign;
      } else if (zone === 'RIGHT') {
        ox = rightSign * 0.92;
        oz = forwardSign * localOffsetX * carHalfLength * 0.75;
        nx = rightSign;
      } else {
        ox = -rightSign * 0.92;
        oz = forwardSign * localOffsetX * carHalfLength * 0.75;
        nx = -rightSign;
      }

      const speedScale = 2.4 + strength * 4.5;
      for (let i = 0; i < sparks.length; i += 1) {
        const sp = sparks[i];
        const a1 = ((i * 73) % 100) / 100 - 0.5;
        const a2 = ((i * 41) % 100) / 100;
        sp.mesh.position.set(ox + a1 * 0.25, oy + (a2 - 0.3) * 0.2, oz + a1 * 0.25);
        sp.vx = nx * speedScale * (0.5 + a2 * 0.7) + a1 * speedScale * 1.4;
        sp.vy = 1.6 + a2 * 3.4 * strength;
        sp.vz = nz * speedScale * (0.5 + a2 * 0.7) + ((i % 2 === 0 ? 1 : -1) * a2 * 1.6);
        sp.maxLife = 0.35 + a2 * 0.35;
        sp.life = sp.maxLife;
        sp.mesh.scale.setScalar(0.75 + strength * 0.6);
        sp.mesh.visible = true;
      }
    },

    triggerLampDetachBurst: (corners) => {
      if (corners.length === 0) return;
      const rightSign = -forwardSign;
      const shardsPerCorner = corners.length > 1 ? 5 : 6;
      for (let c = 0; c < corners.length; c += 1) {
        const corner = corners[c];
        const isFront = corner === 'FL' || corner === 'FR';
        const isRight = corner === 'FR' || corner === 'RR';
        const ox = (isRight ? 1 : -1) * rightSign * 0.66;
        const oy = 0.72;
        const oz = (isFront ? 1 : -1) * forwardSign * carHalfLength * 0.95;
        const nx = (isRight ? 1 : -1) * rightSign;
        const nz = (isFront ? 1 : -1) * forwardSign;
        const lensMat = isFront ? frontGlassShardMat : rearLensShardMat;

        for (let k = 0; k < shardsPerCorner; k += 1) {
          const sh = lampShards[lampShardCursor % lampShards.length];
          lampShardCursor += 1;
          const a1 = ((lampShardCursor * 67) % 100) / 100 - 0.5;
          const a2 = ((lampShardCursor * 43) % 100) / 100;
          sh.mesh.material = k % 3 === 0 ? housingShardMat : lensMat;
          sh.mesh.position.set(ox + a1 * 0.16, oy + (a2 - 0.35) * 0.16, oz + a1 * 0.1);
          sh.vx = nx * (1.5 + a2 * 2.4) + a1 * 2.2;
          sh.vy = 1.4 + a2 * 2.6;
          sh.vz = nz * (2.2 + a2 * 3.1) + a1 * 1.4;
          sh.maxLife = 0.65 + a2 * 0.5;
          sh.life = sh.maxLife;
          sh.mesh.scale.set(0.85 + a2 * 0.55, 0.75 + a2 * 0.5, 0.8 + a2 * 0.45);
          sh.mesh.visible = true;
        }
      }
    },

    syncHoodBounds: (bounds) => {
      if (
        !Number.isFinite(bounds.minZ) ||
        !Number.isFinite(bounds.maxZ) ||
        !Number.isFinite(bounds.hingeY)
      ) {
        return;
      }
      const hoodLen = Math.max(0.45, bounds.maxZ - bounds.minZ);
      const zMid = (bounds.minZ + bounds.maxZ) * 0.5;
      const topY = Math.min(bounds.hingeY - 0.05, 1.05);
      bayBaseFloorY = Math.max(0.42, topY - 0.24);
      bayBaseScaleZ = THREE.MathUtils.clamp((hoodLen * 0.78) / Math.max(0.3, carHalfLength * 0.48), 0.55, 1.2);
      bayBaseMidZ = zMid;
      engineBaseZ = zMid - hoodLen * 0.04;
      intakeBaseY = Math.min(topY - 0.02, bayBaseFloorY + 0.21);
      intakeBaseZ = zMid - hoodLen * 0.12;
      radiatorBaseZ = bounds.maxZ - 0.14;
      applyEngineBayCrushLayout();
    },

    setCabinView: (eyeHeight) => {
      if (eyeHeight === undefined) {
        crackMesh.position.set(0,1.12,forwardSign*carHalfLength*.24);
        crackMesh.scale.setScalar(1);
        crackMesh.rotation.x = forwardSign === -1 ? -.68 : .68;
      } else {
        crackMesh.position.set(0,eyeHeight-.04,-carHalfLength*.38);
        crackMesh.scale.set(1.27,1.18,1);
        crackMesh.rotation.x = .78;
      }
    },
    syncDamageVisuals: (state) => {
      crackMesh.visible = state.windshieldCracked && Boolean(crackTex);
      smokeIntensity = state.hoodSmokeIntensity;
      targetHoodAngle = THREE.MathUtils.clamp(state.hoodOpenRatio, 0, 1) * 0.48;
      engineBayGroup.visible = state.hoodOpenRatio >= 0.14;
      frontCrushRatio = state.hitCount === 0 ? 0 : THREE.MathUtils.clamp(state.zoneDamage.FRONT, 0, 1);
      if (state.hitCount === 0 || frontCrushRatio <= 0.001) {
        frontImpactBiasX = 0;
      }
      applyEngineBayCrushLayout();
      if (targetHoodAngle <= 0.001) {
        currentHoodAngle = 0;
        hoodVel = 0;
      } else if (currentHoodAngle < targetHoodAngle * 0.5) {
        // Immediate spring kick so hood pops up visibly on impact
        hoodVel = Math.max(hoodVel, 2.2);
      }
      if (smokeIntensity <= 0) {
        for (const p of smokePuffs) {
          p.life = 0;
          p.mat.opacity = 0;
          p.sprite.visible = false;
        }
      }
      if (state.hitCount === 0) {
        for (const sh of lampShards) {
          sh.life = 0;
          sh.mesh.visible = false;
        }
      }
    },

    update: (dtSec, carSpeed) => {
      const dt = Math.min(0.08, Math.max(0, dtSec));

      // Animate realistic spring-open hood + wind flutter at driving speed
      if (targetHoodAngle > 0.001 || currentHoodAngle > 0.001) {
        flutterClock += dt;
        const speedNorm = Math.min(1, Math.abs(carSpeed) / 14);
        const windFlutter =
          targetHoodAngle > 0.1 && speedNorm > 0.08
            ? Math.sin(flutterClock * 10.5) * 0.045 * speedNorm + speedNorm * 0.055
            : 0;
        const goal = Math.min(0.54, targetHoodAngle + windFlutter);
        const springForce = (goal - currentHoodAngle) * 42;
        hoodVel += springForce * dt;
        hoodVel *= Math.exp(-7.5 * dt);
        currentHoodAngle = THREE.MathUtils.clamp(currentHoodAngle + hoodVel * dt, 0, 0.56);
      }

      // Update sparks & debris
      for (let i = 0; i < sparks.length; i += 1) {
        const sp = sparks[i];
        if (sp.life <= 0) continue;
        sp.life -= dt;
        if (sp.life <= 0) {
          sp.mesh.visible = false;
          continue;
        }
        sp.vy -= 11.5 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        if (sp.mesh.position.y < 0.05) {
          sp.mesh.position.y = 0.05;
          sp.vy *= -0.35;
          sp.vx *= 0.65;
          sp.vz *= 0.65;
        }
        sp.mesh.rotation.x += dt * 12;
        sp.mesh.rotation.y += dt * 9;
        sp.mesh.scale.setScalar(Math.max(0.15, sp.life / sp.maxLife));
      }

      // Update detached broken lamp lens & housing shards
      for (let i = 0; i < lampShards.length; i += 1) {
        const sh = lampShards[i];
        if (sh.life <= 0) continue;
        sh.life -= dt;
        if (sh.life <= 0) {
          sh.mesh.visible = false;
          continue;
        }
        sh.vy -= 11.5 * dt;
        sh.mesh.position.x += sh.vx * dt;
        sh.mesh.position.y += sh.vy * dt;
        sh.mesh.position.z += sh.vz * dt;
        if (sh.mesh.position.y < 0.04) {
          sh.mesh.position.y = 0.04;
          sh.vy *= -0.32;
          sh.vx *= 0.62;
          sh.vz *= 0.62;
        }
        sh.mesh.rotation.x += dt * 10;
        sh.mesh.rotation.z += dt * 8;
        if (sh.life < 0.2) {
          sh.mesh.scale.setScalar(Math.max(0.1, sh.life / 0.2));
        }
      }

      // Emit & animate soft billowing hood smoke when engine/front damaged
      if (smokeIntensity > 0) {
        const spawnInterval = smokeIntensity >= 0.85 ? 0.11 : 0.21;
        smokeSpawnAccum += dt;
        if (smokeSpawnAccum >= spawnInterval) {
          smokeSpawnAccum = 0;
          const puff = smokePuffs[smokeCursor % smokePuffs.length];
          smokeCursor += 1;
          const jitter = ((smokeCursor * 37) % 100) / 100 - 0.5;
          const heavy = smokeIntensity >= 0.85;
          puff.sprite.position.set(
            jitter * 0.42,
            0.84,
            forwardSign * (engineBaseZ - frontCrushRatio * 0.22)
          );
          puff.vx = jitter * 0.36;
          puff.vy = 0.85 + smokeIntensity * 0.55;
          puff.vz = -forwardSign * Math.min(2.8, Math.max(0.12, Math.abs(carSpeed) * 0.28));
          puff.rotSpeed = (smokeCursor % 2 === 0 ? 1 : -1) * (0.6 + ((smokeCursor * 19) % 50) * 0.01);
          puff.swirlPhase = smokeCursor * 0.97;
          puff.baseScale = 0.34;
          puff.maxScale = 1.35 + smokeIntensity * 0.45;
          puff.maxOpacity = heavy ? 0.64 : 0.44;
          puff.heavy = heavy;
          puff.maxLife = 1.25 + smokeIntensity * 0.45;
          puff.life = puff.maxLife;
          puff.mat.rotation = ((smokeCursor * 53) % 628) / 100;
          puff.mat.color.setHex(heavy ? 0x2f343c : 0xe5e7eb);
          puff.mat.opacity = 0;
          puff.sprite.scale.set(puff.baseScale, puff.baseScale, 1);
          puff.sprite.visible = true;
        }
      }

      for (let i = 0; i < smokePuffs.length; i += 1) {
        const p = smokePuffs[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mat.opacity = 0;
          p.sprite.visible = false;
          continue;
        }
        const progress = 1 - p.life / p.maxLife;
        // Organic upward buoyancy deceleration + soft wind swirl
        p.vy *= Math.max(0.5, 1 - 0.55 * dt);
        const swirlX = Math.sin(progress * 5.2 + p.swirlPhase) * 0.22;
        p.sprite.position.x += (p.vx + swirlX) * dt;
        p.sprite.position.y += p.vy * dt;
        p.sprite.position.z += p.vz * dt;

        // Smooth ease-out expansion & slow curl rotation
        const easeOut = 1 - (1 - progress) * (1 - progress);
        const s = p.baseScale + (p.maxScale - p.baseScale) * easeOut;
        p.sprite.scale.set(s, s * 0.94, 1);
        p.mat.rotation += p.rotSpeed * dt;

        // Smooth fade-in (0..0.16) and dissolve fade-out (0.42..1.0) so puffs never pop
        let alphaFactor = 1;
        if (progress < 0.16) {
          alphaFactor = progress / 0.16;
        } else if (progress > 0.42) {
          const fadeT = (progress - 0.42) / 0.58;
          alphaFactor = (1 - fadeT) * (1 - fadeT);
        }
        p.mat.opacity = p.maxOpacity * alphaFactor;

        // Heavy oil smoke gently lightens from dark soot core to wispy gray as it disperses
        if (p.heavy) {
          const gray = 0.18 + progress * 0.2;
          p.mat.color.setRGB(gray, gray + 0.01, gray + 0.025);
        }
      }

      return currentHoodAngle;
    },

    getHoodAngleRad: () => currentHoodAngle,

    dispose: () => {
      fxGroup.parent?.remove(fxGroup);
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
