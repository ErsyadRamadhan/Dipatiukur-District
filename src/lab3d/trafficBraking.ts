const SOFT_STOP_DISTANCE = 0.9;
const SOFT_DECELERATION = 0.85;
const MAX_DECELERATION = 9;

/** Track the leader's half-second speed forecast with a speed-dependent time gap.
 * Space excludes the bumper clearance. The independent stopping curve still caps travel. */
export function followingSpeed(
  space: number, speed: number, pace: number, acceleration: number, dt: number, motor: boolean
) {
  if (pace <= 0) return Infinity; // The stationary stopping curve lands on the exact gap.
  const headway = (motor ? .22 : .3) + .82 * Math.min(1, speed / 12);
  const forecast = Math.max(0, pace + acceleration * .5);
  const correction = forecast - speed + .85 * (space - speed * headway);
  // Let the gap grow naturally when the leader is already pulling away.
  const opening = Math.min(pace, forecast) > speed + .1;
  return Math.max(opening ? speed : 0, speed + correction * (2 * dt));
}

/** A clear path permits normal cruising. A finite gap defines a braking curve. */
export function trafficSpeedForGap(
  gap: number, speed: number, pace: number, dt: number, deceleration: number
): number {
  // Look half a step ahead so a vehicle already braking doesn't overshoot its line.
  const distance = Math.max(0, gap - Math.max(0, speed - pace) * dt * 0.5);
  const softDistance = Math.min(SOFT_STOP_DISTANCE, distance);
  const speedSquared = pace ** 2 + 2 * (SOFT_DECELERATION * softDistance +
    deceleration * (distance - softDistance));
  return Math.sqrt(speedSquared);
}

export function integrateTrafficSpeed(
  speed: number, target: number, dt: number, acceleration: number, deceleration: number,
  gap = Infinity, pace = 0, reserve = 0
) {
  const closingSpeed = Math.max(0, speed - pace);
  // A tight gap can require an emergency stop. Ordinary braking uses the gentler curve.
  const requiredDeceleration = closingSpeed ** 2 / (2 * Math.max(0.01, gap));
  const brake = Math.min(MAX_DECELERATION, Math.max(deceleration, requiredDeceleration * 1.08));
  const nextSpeed = Math.min(speed + acceleration * dt, Math.max(speed - brake * dt, target));
  const travel = (speed + nextSpeed) * 0.5 * dt;
  // Spend the safety buffer under emergency braking, up to physical contact.
  const available = gap + pace * dt + (nextSpeed > pace + .12 ? reserve : 0);
  if (travel >= available) {
    return { speed: Math.min(nextSpeed, pace), distance: available };
  }
  // Finish the last few millimetres without spending extra frames creeping at walking pace.
  if (pace === 0 && gap < 0.004 && nextSpeed < 0.12) {
    return { speed: 0, distance: gap };
  }
  return { speed: nextSpeed, distance: travel };
}
