import { sekeloaPoint } from './sekeloaJunctionLayout';

// The same metre frame is used by the blender file, the road graph and the
// private player boundary. +Y in Blender goes downhill, +X points to Pempek.
export const SEKELOA_FORK_POINT = sekeloaPoint(28, 2.1);
export const SEKELOA_END_POINT = { x: -155.25, z: -488.34 };
const {x: ox, z: oz} = SEKELOA_FORK_POINT;
const dx = SEKELOA_END_POINT.x - ox, dz = SEKELOA_END_POINT.z - oz;
const length = Math.hypot(dx, dz);
const fx = dx / length, fz = dz / length;
export const SEKELOA_LANE_YAW = Math.atan2(-fx, -fz);
export const MARTABAK_LIMIT_M = 23.8; // clears the nasi kuning cart on the far jamb
export const MARTABAK_WAYPOINT = { ...lowerStreetPoint(19, -2), label: 'Martabak MM · Batas Sekeloa' };

export function lowerStreetPoint(m: number, right: number) {
  return { x: ox + m * fx - right * fz, z: oz + m * fz + right * fx };
}

export function lowerStreetStation(x: number, z: number) {
  return (x - ox) * fx + (z - oz) * fz;
}
export function lowerStreetOffset(x: number, z: number) {
  return -(x - ox) * fz + (z - oz) * fx;
}

export function inLowerFrontage(x: number, z: number) {
  const m = lowerStreetStation(x, z);
  return m > -2 && m < 36 && Math.abs(lowerStreetOffset(x, z)) < 13;
}

// Coarse solids behind the actual shop lines. Nothing spans the carriageway.
// The boundary itself is intentionally absent from world and traffic colliders.
export const SEKELOA_LOTS = [
  // name, start, end, left, right in scripts/build-sekeloa-mm.py
  ['tembok', -2.5, 6.0, -12, -5.15],
  ['gerbang', 6.0, 12.7, -12, -5.65],
  ['gerobak', 6.2, 11.45, -5.55, -4.12],
  ['martabak', 12.7, 21.2, -12, -5.92],
  ['nasi-kuning', 20, 22.45, -6, -5.05],
  ['pempek', 2.8, 6.0, 4.65, 11.85],
  ['pempek-sudut', 1, 3, 7.35, 12],
  ['warung', 6.0, 12.7, 4.92, 11.85],
  ['gudang', 12.7, 17.6, 5.36, 11.85],
  ['rumah', 21.7, 25, 6.5, 11.85],
] as const;
