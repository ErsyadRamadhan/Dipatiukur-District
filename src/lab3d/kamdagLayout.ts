import plan from './kamdagPlan.json';

// The Blender export bakes this rotation into the GLB, while its plan stays
// in site metres. U runs from the parking area towards Dago, V towards CodeLabs.
const [ox, oz] = plan.origin;
const c = Math.cos(plan.angle);
const s = Math.sin(plan.angle);
export const kamdagYaw = -plan.angle;
export const kamdagPoint = (u: number, v: number) => ({
  x: ox + u * c - v * s, z: oz + u * s + v * c,
});
export function toKamdag(x: number, z: number) {
  const dx = x - ox, dz = z - oz;
  return { u: dx * c + dz * s, v: dz * c - dx * s };
}

// Intersect the existing axis-aligned campus wall with the back of rooms
// 201–202. This facade shares the first roof panel's minimum V coordinate.
export function kamdagNorthWallZ(x: number) {
  const faceV = plan.roofs[0][2];
  return oz + (faceV + (x - ox) * s) / c;
}

export const kamdagParking = kamdagPoint(-13.4, plan.aisle);
export const kamdagStairs = kamdagPoint(plan.stairs[0] - .75, (plan.stairs[2] + plan.stairs[3]) / 2);
export const kamdagCodeLabs = kamdagPoint(0, 9.8);

export function inKamdagRect(u: number, v: number, bounds: readonly number[], pad = 0) {
  return u >= bounds[0] - pad && u <= bounds[1] + pad && v >= bounds[2] - pad && v <= bounds[3] + pad;
}

export function isOnKamdagDeck(u: number, v: number) {
  return plan.decks.some(rect => inKamdagRect(u, v, rect, .1));
}

// World AABBs stay cheap for the spatial query. A rotation-aware second
// test preserves the passage below the bridge and both bends in the exit lane.
export function siteCollider(id: string, [u1, u2, v1, v2]: readonly number[]) {
  const { x, z } = kamdagPoint((u1 + u2) / 2, (v1 + v2) / 2);
  const halfWidth = (u2 - u1) / 2, halfLength = (v2 - v1) / 2;
  const rx = c * halfWidth + s * halfLength, rz = s * halfWidth + c * halfLength;
  return {
    id, minX: x - rx, maxX: x + rx, minZ: z - rz, maxZ: z + rz,
    obb: { x, z, halfWidth, halfLength, yaw: kamdagYaw, axisX: c, axisZ: s },
  };
}

function fromPlan([id, ...bounds]: (string | number)[]) {
  return siteCollider(String(id), bounds.map(Number));
}

export const kamdagGround = plan.solids.map(fromPlan);
export const kamdagUpstairs = plan.upstairs.map(fromPlan);

// Hinged doors are built by the game. Keep their frame relative to the
// same south wing as the fixed architecture in Blender.
export const wcOffset = { u: -32.2, v: -16.7 };
export function wcCollider(id: string, x1: number, x2: number, z1: number, z2: number) {
  return siteCollider('courtyard-wc-' + id, [
    x1 + wcOffset.u, x2 + wcOffset.u, z1 + wcOffset.v, z2 + wcOffset.v,
  ]);
}
