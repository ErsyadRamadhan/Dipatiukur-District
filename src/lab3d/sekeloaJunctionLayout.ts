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
export const SEKELOA_SHOPS_YAW = 0.62;
export const SEKELOA_SHOPS_INWARD = 14.4;
export const SEKELOA_SHOPS_SOUTH = 18.8;
const shopCos = Math.cos(SEKELOA_SHOPS_YAW), shopSin = Math.sin(SEKELOA_SHOPS_YAW);
export const islandRise = (s: number) => (s - 8.8) * 0.068;
export const islandEdge = [
  [8.8, 2.5], [8.8, 10.2], [9.4, 10.85], [14.9, 9.55],
  [16.1, 8.5], [20.3, 2.6], [20.55, 1.55], [20, 1.2], [11, 1.55],
] as const;

export function inSekeloaFrontage(x: number, z: number) {
  const s = (x - DU_X) * intoX + (z - DU_Z) * intoZ;
  const q = (x - DU_X) * southX + (z - DU_Z) * southZ;
  return (s >= 7 && s <= 41 && q >= -16 && q <= 15) || inSekeloaShops(x, z);
}

export function sekeloaPoint(inward: number, south: number) {
  return { x: DU_X + inward * intoX + south * southX, z: DU_Z + inward * intoZ + south * southZ };
}

// Blender: X along the facade, Y into the shops, Z up. No scale conversion.
export function sekeloaShopPoint(x: number, y: number) {
  return sekeloaPoint(SEKELOA_SHOPS_INWARD - shopCos * x + shopSin * y,
    SEKELOA_SHOPS_SOUTH + shopSin * x + shopCos * y);
}

export function inSekeloaShops(x: number, z: number) {
  const origin = sekeloaPoint(SEKELOA_SHOPS_INWARD, SEKELOA_SHOPS_SOUTH);
  const s = (x - origin.x) * intoX + (z - origin.z) * intoZ;
  const q = (x - origin.x) * southX + (z - origin.z) * southZ;
  const localX = -shopCos * s + shopSin * q;
  const localY = shopSin * s + shopCos * q;
  return localX >= -7.3 && localX <= 7 && localY >= -1.35 && localY <= 5.8;
}

export const sekeloaShopFootprints = [
  [-6.91, -3.46, 0.89, 5.49], // Pangkas Rambut
  [-3.36, 0.08, 0.57, 5.3],   // Castrol
  [0.18, 6.72, 0.42, 5.08],   // Service HP
] as const;

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Integral of a smoothstep. The grade can ease from flat to constant and back
// without a hard break in vehicle pitch at the crest or foot of the ramp.
function gradedRun(s: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (s - start) / (end - start)));
  return (end - start) * (t ** 3 - t ** 4 / 2) + Math.max(0, s - end);
}

// Visual grade estimate. Hold the DU crown and blend the side valley into the district.
export function sekeloaSurface(zBaseline: (z: number) => number, x: number, z: number, original: number): number {
  const ox = x - DU_X, oz = z - DU_Z;
  const s = ox * intoX + oz * intoZ;
  const q = ox * southX + oz * southZ;
  if (s <= 0 || s >= 320 || q >= 210 || z >= -282) return original;
  const run = Math.min(s, 45);
  const blend = (1 - smooth(92, 320, s)) * (1 - smooth(31, 210, q)) * (1 - smooth(-490, -282, z));
  const valley = 0.088 * (gradedRun(s, 5.5, 12.5) - gradedRun(s, 32, 47));
  const crossSlope = (zBaseline(z - run * intoZ) - original) * smooth(5.5, 12.5, s);
  return original + (crossSlope - valley) * blend;
}
