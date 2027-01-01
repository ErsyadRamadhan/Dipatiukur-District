import { HITS } from './hitsRadioLayout';
import plan from './kamdagPlan.json';

// The bend is inside the court. From the bend to the kerb the lane is
// perpendicular to Juanda, sharing its bearing with both guard houses.
const { lane } = plan;
export const kamdagArchStation = plan.archStation;
const [ox, oz] = lane.origin;
const [dx, dz] = lane.direction;
export const kamdagBend = { x: ox + lane.turn, z: oz };
export function kamdagLanePoint(u: number, v = 0) {
  if (u <= lane.turn) return { x: ox + u, z: oz + v };
  const along = u - lane.turn;
  return { x: kamdagBend.x + along * dx - v * dz, z: kamdagBend.z + along * dz + v * dx };
}
export const kamdagStreetEdge = kamdagLanePoint(lane.gate);

export function onKamdagLane(x: number, z: number, width = 3.2) {
  if (x < ox) return false;
  if (x <= kamdagBend.x && Math.abs(z - oz) < width) return true;
  const a = x - kamdagBend.x, b = z - kamdagBend.z;
  const along = a * dx + b * dz;
  if (along < 0) return a * a + b * b < width * width;
  return along <= lane.gate - lane.turn + 1.8 && Math.abs(b * dx - a * dz) < width;
}

export const kamdagParking = { x: 22, z: plan.aisle };
export const kamdagStairs = { x: plan.stairs[0] - .75, z: (plan.stairs[2] + plan.stairs[3]) / 2 };
export const kamdagTurn = { x: ox, z: plan.aisle };
export const kamdagExit = kamdagLanePoint(0);
export const kamdagCodeLabs = { x: ox, z: 51.5 };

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

function fromPlan([id, x1, x2, z1, z2]: (string | number)[]) {
  return { id: String(id), minX: Number(x1), maxX: Number(x2), minZ: Number(z1), maxZ: Number(z2) };
}

export const kamdagGround = plan.solids.map(fromPlan);
export const kamdagUpstairs = plan.upstairs.map(fromPlan);

// The hinged L1 doors are built in the WC module's own coordinates.
export type CourtyardWcIndex = 0 | 1 | 2 | 3 | 4;
export type CourtyardWcDoors = [boolean, boolean, boolean, boolean, boolean];
export type CourtyardWcSnapshot = CourtyardWcDoors | [boolean, boolean, boolean, boolean];

export const parkingGap = plan.apron;
// The ramp landing and the stair opening both need a clear path across the
// lot. Fit the seven bikes between them instead of shifting a fixed row.
const firstPost = HITS.end + 1.8;
const ropeLength = parkingGap.minZ - firstPost;
export const classParking = {
  posts: Array.from({ length: 5 }, (_, i) => firstPost + ropeLength * i / 4),
  front: Array.from({ length: 7 }, (_, i) => firstPost + ropeLength * (i + .5) / 7),
  rear: [firstPost, firstPost + 1.6],
};

export const wcOffset = { x: plan.wc[0] - 20.2, z: plan.wc[2] - 29.5 };
export const wcEndZ = plan.wc[3] - wcOffset.z;
export function wcCollider(id: string, x1: number, x2: number, z1: number, z2: number) {
  return {
    id: 'courtyard-wc-' + id, minX: x1 + wcOffset.x, maxX: x2 + wcOffset.x,
    minZ: z1 + wcOffset.z, maxZ: z2 + wcOffset.z,
  };
}
