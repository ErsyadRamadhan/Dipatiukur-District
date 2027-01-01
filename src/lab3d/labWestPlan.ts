// West end of the lowered lab veranda. +Z is toward the parking court.
export const BLUE_RETURN = {
  postX: -7.54, postZ: 9.42,
  jambX: -4.61, jambZ: 7.67,
} as const;

export const HIMA = {
  front: -10.1,
  step: -9.42,
  back: -12.96,
  minZ: 9.33,
  maxZ: 15.47,
  passage: 12.4,
  halfDoor: .62,
  floor: .16,
} as const;

export const RADIO_TREE = { x: -7.95, z: 16.1 } as const;
export const RADIO_BIKES = [16.06, 16.94, 19.66, 20.56, 21.46, 22.36, 23.26] as const;

// Thin, overlapping sections approximate the angled wall without enclosing the
// foot of the steps in its rectangular bounding box.
const sectionCount = 12;
const run = (BLUE_RETURN.jambX - BLUE_RETURN.postX) / sectionCount;
export const LAB_WEST_COLLIDERS = [
  ...Array.from({ length: sectionCount }, (_, i) => ({
    id: 'lab-blue-return-' + i,
    minX: BLUE_RETURN.postX + i * run - .03,
    maxX: BLUE_RETURN.postX + (i + 1) * run + .03,
    minZ: 7.55,
    maxZ: BLUE_RETURN.postZ + (BLUE_RETURN.jambZ - BLUE_RETURN.postZ) * (i + .5) / sectionCount + .04,
  })),
  { id: 'lab-blue-end', minX: -7.61, maxX: -7.43, minZ: 7.55, maxZ: BLUE_RETURN.postZ },
  { id: 'hima-court-north', minX: HIMA.back, maxX: HIMA.front, minZ: HIMA.minZ, maxZ: HIMA.passage - HIMA.halfDoor },
  { id: 'hima-court-south', minX: HIMA.back, maxX: HIMA.front, minZ: HIMA.passage + HIMA.halfDoor, maxZ: HIMA.maxZ },
  { id: 'hits-tree-seat', minX: RADIO_TREE.x - .88, maxX: RADIO_TREE.x + .88, minZ: RADIO_TREE.z - .5, maxZ: RADIO_TREE.z + .5 },
  { id: 'hits-scooter-end', minX: -10.73, maxX: -9.03, minZ: 15.6, maxZ: 16.32 },
  { id: 'hits-scooters-north', minX: -12.65, maxX: -10.91, minZ: RADIO_BIKES[0] - .35, maxZ: RADIO_BIKES[1] + .35 },
  { id: 'hits-scooters-south', minX: -12.65, maxX: -10.91, minZ: RADIO_BIKES[2] - .35, maxZ: RADIO_BIKES[6] + .35 },
];

// A short apron eases the single tiled step for the movement controller.
export function himaStepHeight(x: number, z: number) {
  if (x < HIMA.back || x > HIMA.step || z < HIMA.minZ || z > HIMA.maxZ) return 0;
  return HIMA.floor * Math.min(1, (HIMA.step - x) / .18, (x - HIMA.back) / .18, (HIMA.maxZ - z) / .18, (z - HIMA.minZ) / .18);
}
