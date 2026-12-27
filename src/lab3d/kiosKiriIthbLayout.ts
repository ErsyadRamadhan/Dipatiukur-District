export const ITHB_NORTH_ROW = { x: -50.1, z: -282, yaw: -0.07815 };

// The five Blender storefronts fill the existing frontage between OXVA and campus.
export const ITHB_KIOSKS = {
  x: -2.05,
  z: -23.25,
  widthScale: 25.5 / 22,
};

// Footprints in the Blender floor plane. Canopies, banners and pavement are overhead or walkable.
const footprints = [
  { name: 'rear-wall', left: -11, right: 11, front: 2.5, back: 8.6 },
  { name: 'setia-shutter', left: -8.285, right: -4.955, front: 1.57, back: 2.5 },
  { name: 'setia-counter', left: -10.82, right: -9.18, front: 1.505, back: 2.5 },
  { name: 'warteg-display', left: -3.925, right: -1.435, front: -1.64, back: 0.64 },
  { name: 'mertua-shutter', left: -0.345, right: 2.885, front: 1.57, back: 2.5 },
  { name: 'warkop-table', left: 3.17, right: 6.83, front: 0.505, back: 1.175 },
  { name: 'pecenongan-counter', left: 7.125, right: 9.535, front: -0.03, back: 0.67 },
  { name: 'pecenongan-rear-counter', left: 8.64, right: 10.48, front: 1.07, back: 1.77 },
];

export function ithbKioskColliders() {
  const cos = Math.cos(ITHB_NORTH_ROW.yaw);
  const sin = Math.sin(ITHB_NORTH_ROW.yaw);
  return footprints.flatMap(({ name, left, right, front, back }) => {
    const width = (right - left) * ITHB_KIOSKS.widthScale;
    const slices = Math.ceil(width / 0.8);
    const step = width / slices;
    return Array.from({ length: slices }, (_, i) => {
      const localX = ITHB_KIOSKS.x - (front + back) / 2;
      const localZ = ITHB_KIOSKS.z - left * ITHB_KIOSKS.widthScale - (i + 0.5) * step;
      const x = ITHB_NORTH_ROW.x + localX * cos + localZ * sin;
      const z = ITHB_NORTH_ROW.z - localX * sin + localZ * cos;
      const halfX = (cos * (back - front) + Math.abs(sin) * step) / 2;
      const halfZ = (Math.abs(sin) * (back - front) + cos * step) / 2;
      return {
        id: `col-ithb-kiosks-${name}-${i}`,
        minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ,
      };
    });
  });
}
