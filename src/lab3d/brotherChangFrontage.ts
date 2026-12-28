import { ithbPoint } from './ithbFrontage';

// Chainages along Dipati Ukur from DU_BETUAH_S.
const start = 39.8;
const originalWidth = 27;
const end = start + 2 * originalWidth;
const extraChangWidth = 1.2;

export const changFrontageScale = (originalWidth + extraChangWidth) / originalWidth;
export const foreFrontageScale = (originalWidth - extraChangWidth) / originalWidth;
export const changFrontageOffset = start * (1 - changFrontageScale);
export const foreFrontageOffset = end * (1 - foreFrontageScale);

export const changChainage = (metres: number) => metres * changFrontageScale + changFrontageOffset;
export const foreChainage = (metres: number) => metres * foreFrontageScale + foreFrontageOffset;
export const duCafeYaw = -0.07815;
export const duCafeFrontageOrigin = { x: -32.926, z: -281.329 };

// Blender fronts face -Y. The 71A gate meets Fore at +X, and the return hedge sits at -X.
const foreEdge = {
  x: duCafeFrontageOrigin.x - Math.sin(duCafeYaw) * end + 0.2,
  z: duCafeFrontageOrigin.z - Math.cos(duCafeYaw) * end,
};
const cornerSidewalk = ithbPoint(-17.0, 24.7);
const cornerEdge = { x: cornerSidewalk.x, z: cornerSidewalk.z + 3.65 };
const cornerX = -15.93;
const foreX = 8.46;
const headingX = foreEdge.x - cornerEdge.x;
const headingZ = foreEdge.z - cornerEdge.z;
// The two streets intersect obliquely. Follow both edges to keep the side hedge off the road.
const crossX = headingX / (foreX - cornerX);
const crossZ = headingZ / (foreX - cornerX);
const inlandX = 0.99055;
const inlandZ = -0.13713;

export function foreHousePoint(across: number, inland: number) {
  const along = across - cornerX;
  return { x: cornerEdge.x + crossX * along + inlandX * inland,
    z: cornerEdge.z + crossZ * along + inlandZ * inland };
}

export function isInsideForeHouseLot(x: number, z: number) {
  const dx = x - cornerEdge.x, dz = z - cornerEdge.z;
  const determinant = crossX * inlandZ - crossZ * inlandX;
  const across = cornerX + (dx * inlandZ - dz * inlandX) / determinant;
  const inland = (crossX * dz - crossZ * dx) / determinant;
  return across >= cornerX - 0.4 && across <= foreX + 0.4 && inland >= -0.5 && inland <= 27;
}

export function foreHouseColliders() {
  const boxes: { id: string; minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  const wall = (name: string, minX: number, maxX: number, near: number, far: number) => {
    const length = Math.max(maxX - minX, far - near);
    const count = Math.ceil(length / 1.2);
    for (let i = 0; i < count; i++) {
      const across = (maxX - minX) >= (far - near);
      const a = across ? minX + (maxX - minX) * i / count : minX;
      const b = across ? minX + (maxX - minX) * (i + 1) / count : maxX;
      const c = !across ? near + (far - near) * i / count : near;
      const d = !across ? near + (far - near) * (i + 1) / count : far;
      const points = [foreHousePoint(a, c), foreHousePoint(a, d), foreHousePoint(b, c), foreHousePoint(b, d)];
      boxes.push({ id: `col-fore-house-${name}-${i}`,
        minX: Math.min(...points.map(p => p.x)), maxX: Math.max(...points.map(p => p.x)),
        minZ: Math.min(...points.map(p => p.z)), maxZ: Math.max(...points.map(p => p.z)) });
    }
  };
  wall('front-hedge', -15.93, -5.55, -0.3, 0.35);
  wall('front-gate', -5.55, 4.5, -0.24, 0.23);
  wall('corner-hedge', -15.93, -15.25, 0.35, 26);
  wall('entry-post', 7.68, 8.25, -0.36, 0.31);
  wall('side-gate-left', 4.5, 6.1, -0.15, 0.28);
  wall('side-gate-right', 6.9, 8.05, 0.25, 0.78);
  wall('house', -13.6, 3.9, 6, 18);
  return boxes;
}
