// Game-space junction envelope: +inward leaves Dipati Ukur for Sekeloa (toward Cikal),
// +south runs along the DU frontage. The fork is fitted around the existing shops,
// not a survey. The two turn directions are mapped in OSM ways 826502328/826502327.
const DU_X = -71.74, DU_Z = -524.74;
const dx = -25.62, dz = -83.02, len = Math.hypot(dx, dz);
const southX = dx / len, southZ = dz / len;
const intoX = southZ, intoZ = -southX;
export const SEKELOA_SOUTH_MOUTH_M = 15;
// Chainages south of DU_SEKELOA. In Blender +X runs south at Graha and
// north at Pertamina. Align the two shop signs with the inlet grate, not the canopy.
export const GRAHA_CENTER_M = 49.5 + 9;
export const SPBU_INLET_M = GRAHA_CENTER_M + (-2.35 + 1.78) / 2;
export const SPBU_CENTER_M = SPBU_INLET_M - 5.9;
export const SEKELOA_YAW = Math.atan2(-southX, -southZ);
export const islandRise = (s: number) => (s - 8.8) * 0.068;
export const islandEdge = [
  [8.8, 2.5], [8.8, 10.2], [9.4, 10.85], [14.9, 9.55],
  [16.1, 8.5], [20.3, 2.6], [20.55, 1.55], [20, 1.2], [11, 1.55],
] as const;

export function inSekeloaFrontage(x: number, z: number) {
  const s = (x - DU_X) * intoX + (z - DU_Z) * intoZ;
  const q = (x - DU_X) * southX + (z - DU_Z) * southZ;
  return s >= 7 && s <= 41 && q >= -16 && q <= 15;
}

export function sekeloaPoint(inward: number, south: number) {
  return { x: DU_X + inward * intoX + south * southX, z: DU_Z + inward * intoZ + south * southZ };
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Continuous visual calibration, not a measured road grade. Interpolate from the DU
// cross-section (road crown stays put) into a falling side valley. Broad shoulders
// blend into unmodified terrain well past both curbs, never across the campus core.
export function sekeloaSurface(zBaseline: (z: number) => number, x: number, z: number, original: number): number {
  const ox = x - DU_X, oz = z - DU_Z;
  const s = ox * intoX + oz * intoZ;
  const q = ox * southX + oz * southZ;
  if (s <= 0 || s >= 320 || q >= 210 || z >= -282) return original;
  // The valley continues through the Tubagus fork. Level off gradually before
  // blending back into the district slope beyond the old barricade.
  const run = Math.min(s, 45);
  const w = (run < 6 ? run / 12 : 1 - 3 / run)
    * (1 - smooth(92, 320, s)) * (1 - smooth(31, 210, q)) * (1 - smooth(-490, -282, z));
  const target = zBaseline(z - run * intoZ) - 0.048 * run;
  return original + (target - original) * w;
}
