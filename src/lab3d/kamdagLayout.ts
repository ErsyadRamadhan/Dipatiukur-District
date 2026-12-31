import plan from './kamdagPlan.json';

// Classrooms, stairs and the terrace use world X/Z, facing DU. Only the last
// stretch of driveway follows the Juanda frontage and its two parking booths.
const { lane } = plan;
const [ox, oz] = lane.origin;
const c = Math.cos(lane.angle), s = Math.sin(lane.angle);
export const kamdagLanePoint = (u: number, v = 0) => ({
  x: ox + u * c - v * s, z: oz + u * s + v * c,
});

export function onKamdagLane(x: number, z: number, width = 3.2) {
  const dx = x - ox, dz = z - oz;
  const u = dx * c + dz * s;
  return u >= 0 && u <= lane.gate + 1.8 && Math.abs(dz * c - dx * s) < width;
}

export const kamdagParking = { x: 22, z: plan.aisle };
export const kamdagStairs = { x: plan.stairs[0] - .75, z: (plan.stairs[2] + plan.stairs[3]) / 2 };
export const kamdagTurn = { x: 39.1, z: plan.aisle };
export const kamdagExit = kamdagLanePoint((kamdagTurn.x - ox) / c);
export const kamdagCodeLabs = { x: kamdagTurn.x, z: 50.4 };

export function inKamdagRect(x: number, z: number, bounds: readonly number[], pad = 0) {
  return x >= bounds[0] - pad && x <= bounds[1] + pad && z >= bounds[2] - pad && z <= bounds[3] + pad;
}

export function isOnKamdagDeck(x: number, z: number) {
  return plan.decks.some(rect => inKamdagRect(x, z, rect, .1));
}

export function onKamdagPaving(x: number, z: number) {
  if (plan.paving.some(rect => inKamdagRect(x, z, rect, .02))) return true;
  // The ramp is clipped against both the stepped wall and the angled street.
  // Test the same convex quads Blender used to cut the pavers.
  return plan.driveway.some(quad => {
    let a = quad[quad.length - 1];
    for (const b of quad) {
      if ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) < -1e-5) return false;
      a = b;
    }
    return true;
  });
}

// A tight oriented collider keeps the exit clear beside the diagonal bike row.
function laneCollider([u1, u2, v1, v2]: readonly number[]) {
  const { x, z } = kamdagLanePoint((u1 + u2) / 2, (v1 + v2) / 2);
  const halfWidth = (u2 - u1) / 2, halfLength = (v2 - v1) / 2;
  const rx = c * halfWidth + s * halfLength, rz = s * halfWidth + c * halfLength;
  return {
    id: 'kamdag-lane-bikes', minX: x - rx, maxX: x + rx, minZ: z - rz, maxZ: z + rz,
    obb: { x, z, halfWidth, halfLength, yaw: -lane.angle, axisX: c, axisZ: s },
  };
}

export type KamdagBox = ReturnType<typeof laneCollider>['obb'];

function fromPlan([id, x1, x2, z1, z2]: (string | number)[]) {
  return { id: String(id), minX: Number(x1), maxX: Number(x2), minZ: Number(z1), maxZ: Number(z2) };
}

export const kamdagGround = [...plan.solids.map(fromPlan), laneCollider(plan.laneBikes)];
export const kamdagUpstairs = plan.upstairs.map(fromPlan);

// The hinged L1 doors are built in the WC module's own coordinates.
export const wcOffset = { x: plan.wc[0] - 20.2, z: plan.wc[2] - 29.5 };
export const wcEndZ = plan.wc[3] - wcOffset.z;
export function wcCollider(id: string, x1: number, x2: number, z1: number, z2: number) {
  return {
    id: 'courtyard-wc-' + id, minX: x1 + wcOffset.x, maxX: x2 + wcOffset.x,
    minZ: z1 + wcOffset.z, maxZ: z2 + wcOffset.z,
  };
}
