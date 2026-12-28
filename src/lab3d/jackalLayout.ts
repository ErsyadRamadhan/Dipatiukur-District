// Metres in DU street coordinates, before DIPATI_UKUR_SHIFT_X.
// Matches the cut corner, deck and ramps in scripts/build-jackal.py.
export const JACKAL = {
  front: -20.35,
  rear: 9.25,
  north: -108.3,
  south: -91.6,
  cut: 3.4,
  deck: 1.15,
  entry: { street: -28.6, left: -102.55, right: -95.85 },
  exit: { street: -112.5, left: 2.95, right: 6.35 },
} as const;

export function jackalRampHeight(distance: number, run: number) {
  return 0.02 + (JACKAL.deck - 0.02) * Math.min(1, Math.max(0, distance / run));
}

export function jackalSurface(sx: number, z: number) {
  const { entry, exit, front, north } = JACKAL;
  if (z >= entry.left && z <= entry.right && sx >= entry.street && sx <= front) {
    return jackalRampHeight(sx - entry.street, front - entry.street);
  }
  if (sx >= exit.left && sx <= exit.right && z >= exit.street && z <= north) {
    return jackalRampHeight(z - exit.street, north - exit.street);
  }
  return undefined;
}
