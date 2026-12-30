import { BANDUNG_ROAD_SEGMENTS, snapPointToRoadSegment } from './BandungRoadNetwork';
import {
  lowerStreetOffset, lowerStreetPoint, lowerStreetStation, MARTABAK_LIMIT_M, MARTABAK_WAYPOINT,
  SEKELOA_FORK_POINT, SEKELOA_LANE_YAW,
} from './sekeloaLowerStreet';

const ox = SEKELOA_FORK_POINT.x;
const street = BANDUNG_ROAD_SEGMENTS.filter(s => s.roadId === 'sekeloa').map(s => ({
  start: lowerStreetStation(s.ax, s.az), end: lowerStreetStation(s.bx, s.bz),
  a: lowerStreetOffset(s.ax, s.az), b: lowerStreetOffset(s.bx, s.bz),
}));

function streetOffsetAt(m: number) {
  for (const { start, end, a, b } of street) {
    if (m >= start && m <= end) return a + (b - a) * (m - start) / (end - start);
  }
}

// These branches only connect to DU through the restricted section. Keep
// their graph intact for the AI and limit just the player's GPS destination.
export function playerWaypoint<T extends {x: number; z: number; label: string}>(target: T) {
  if (target.x > ox || lowerStreetStation(target.x, target.z) < MARTABAK_LIMIT_M) return target;
  const road = snapPointToRoadSegment(target.x, target.z)?.seg.roadId;
  return road === 'sekeloa' || road === 'sekeloa-selatan' ||
    road === 'kubang-sari-vii' || road === 'tubagus-ismail-dalam' ? MARTABAK_WAYPOINT : target;
}

// A speed envelope lets a driver roll to a stop instead of hitting an
// invisible rigid barrier. Never apply the governor to a reversing escape.
type Driver = { speed: number; yaw: number; lateralVel?: number };
type Step = { dx: number; dz: number; speedKmh: number; isBraking: boolean; boosting: boolean };
export function brakeAtMartabak(x: number, z: number, driver: Driver, nose: number, step: Step, dt: number) {
  if (x > ox + 10 || Math.abs(lowerStreetOffset(x, z)) > 8) return false;
  const gap = MARTABAK_LIMIT_M - lowerStreetStation(x, z) - nose;
  if (gap > 32 || gap < -4) return false;
  const dot = Math.cos(driver.yaw - SEKELOA_LANE_YAW);
  if (driver.speed * dot <= 0) return false;
  const limit = gap <= .001 ? 0 : Math.sqrt(2 * 7.6 * gap) / Math.abs(dot);
  if (Math.abs(driver.speed) <= limit) return false;
  const previous = driver.speed;
  driver.speed = Math.sign(previous) * limit;
  // Physics integrates the average speed over the frame. Cap the actual
  // forward travel so holding the throttle at zero gap can't pull us back.
  const fx = -Math.sin(driver.yaw), fz = -Math.cos(driver.yaw);
  const sign = Math.sign(previous);
  const excess = Math.max(0, sign * (step.dx * fx + step.dz * fz) - limit * dt);
  step.dx -= fx * sign * excess;
  step.dz -= fz * sign * excess;
  step.speedKmh = Math.round(limit * 3.6);
  step.isBraking = true;
  step.boosting = false;
  return true;
}

// Only used after player motion, including jumps and multiplayer pushes.
// Preserve the tangential displacement so the player can immediately turn
// around. The support radius is measured on the damaged, rotated footprint.
export function sekeloaClearance(yaw: number, halfWidth: number, halfLength: number, dx = 0, dz = 0) {
  const angle = yaw - SEKELOA_LANE_YAW;
  return Math.abs(Math.sin(angle)) * halfWidth + Math.abs(Math.cos(angle)) * halfLength - Math.sin(SEKELOA_LANE_YAW) * dx - Math.cos(SEKELOA_LANE_YAW) * dz;
}

export function limitSekeloaPlayer(x: number, z: number, radius: number, driver?: Driver) {
  if (x > ox + 1) return;
  const m = lowerStreetStation(x, z);
  const past = m + radius - MARTABAK_LIMIT_M;
  if (past <= 0) return;
  const offset = lowerStreetOffset(x, z);
  // Follow the rest of Jl. Sekeloa even if someone reaches it cross-country.
  // Project side entries back to the shoulder, never to a distant shop.
  const center = streetOffsetAt(m);
  if (center === undefined) return;
  const edge = 15 - Math.abs(offset - center);
  if (edge <= 0) return;
  if (past > edge && past > 6) {
    return lowerStreetPoint(m, center + (offset >= center ? 15 : -15));
  }
  if (driver) {
    const a = driver.yaw - SEKELOA_LANE_YAW;
    const normal = driver.speed * Math.cos(a) + (driver.lateralVel ?? 0) * Math.sin(a);
    if (normal > 0) {
      driver.speed -= normal * Math.cos(a);
      if (driver.lateralVel !== undefined) driver.lateralVel -= normal * Math.sin(a);
    }
  }
  return lowerStreetPoint(MARTABAK_LIMIT_M - radius, offset);
}
