import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildKamdag } from './Kamdag';
import { DAGO_LOTS, findShortestRoadRoute } from './BandungRoadNetwork';
import { intersectSegmentAabb2D } from './ThirdPersonCameraController';
import { resolveMotorcycleMovementObb } from './DrivableCarController';
import {
  COURTYARD_L2_FLOOR_Y, COURTYARD_RESTROOM_TERRACE_Y, COURTYARD_UPPER_Y,
  getCourtyardGroundY, resolvePlayerMovement,
} from './labLayout';
import plan from './kamdagPlan.json';
import { kamdagCodeLabs, kamdagExit, kamdagGround, kamdagLanePoint, kamdagParking, kamdagStairs, kamdagTurn } from './kamdagLayout';

const coords = ({ x, z }: { x: number, z: number }) => [x, z];
const driveway = (u: number) => coords(kamdagLanePoint(u));
const drive = [
  [-35, 47.6], [-12, 47.6], [2, 48.05], [14, 51.23], [18.7, 51.4],
  [22, 52.15], [39.1, 52.15], [39.1, 43.28], driveway(15), driveway(38.05), [79, 61.797],
];

function traverse(path: number[][], onBike: boolean, startY?: number) {
  let [x,z] = path[0];
  let y = startY ?? getCourtyardGroundY(x, z);
  for (const [u,v] of path.slice(1)) {
    const dx = u - x, dz = v - z;
    const n = Math.ceil(Math.hypot(dx, dz) / (onBike ? .24 : .11));
    const yaw = Math.atan2(-dx, -dz);
    for (let i = 0; i < n; i++) {
      const tx = x + dx / n, tz = z + dz / n;
      const next = onBike
        ? resolveMotorcycleMovementObb(x, z, tx, tz, yaw, y, false, [])
        : resolvePlayerMovement(x, z, tx, tz, undefined, undefined, false, [], y);
      const at = 'at ' + tx.toFixed(2) + ', ' + tz.toFixed(2);
      expect(next.x, at).toBeCloseTo(tx, 5);
      expect(next.z, at).toBeCloseTo(tz, 5);
      const height = getCourtyardGroundY(next.x, next.z, y);
      expect(Math.abs(height - y), at + ', elevation ' + height).toBeLessThan(.17);
      x = next.x;
      z = next.z;
      y = height;
    }
  }
  return y;
}

describe('Kamdag campus passage', () => {
  for (const bike of [false, true]) {
    it('connects both gates in both directions ' + (bike ? 'by scooter' : 'on foot'), () => {
      traverse(drive, bike);
      traverse([...drive].reverse(), bike);
    });
  }

  it('places the roof bridge between two open recesses and preserves the stepped CodeLabs side', () => {
    const spansAt = (x: number) => plan.roofs.filter(([a,b]) => x >= a && x < b).map(r => r.slice(2));
    expect(spansAt(23)).toEqual([[54.7,67.2]]);
    expect(spansAt(24)).toEqual([[50.02,54.7], [54.7,67.2]]);
    expect(spansAt(26)).toEqual([[36.8,47.6], [47.6,50.02], [50.02,54.7], [54.7,67.2]]);
    expect(spansAt(30)).toEqual([[36.8,47.6], [54.7,67.2]]);
    expect([41, 43, 44, 47, 50, 54].map(x => Math.min(...spansAt(x).map(r => r[0]))))
      .toEqual([54.7, 49.98, 48.55, 50.91, 53.03, 54.12]);
    const gate = DAGO_LOTS.find(lot => lot.id === 'pascasarjana')!.entrance;
    const end = kamdagLanePoint(plan.lane.gate + 1.75);
    expect(gate.x).toBeCloseTo(end.x);
    expect(gate.z).toBeCloseTo(end.z);
  });

  it('faces the original DU parking lot with the WC flush against the right wall', () => {
    expect(plan.stairs).toEqual([21.4, 24.15, 48.12, 50.02]);
    expect(plan.roofs[0]).toEqual([24.4, 36, 36.8, 47.6]);
    expect(plan.wc).toEqual([22.8, 29.8, 54.7, 67.2]);
    expect(plan.decks[3][3]).toBe(plan.wc[3]);
    expect(kamdagGround.find(c => c.id === 'kamdag-north-wing')).toMatchObject({
      minX: 24.32, maxX: 36.094, minZ: 36.774, maxZ: 47.647,
    });
  });

  it('routes from the map pins through the booths without backtracking to Dipati Ukur', () => {
    const gate = DAGO_LOTS.find(lot => lot.id === 'pascasarjana')!.entrance;
    for (const p of [kamdagParking, kamdagStairs, kamdagCodeLabs]) {
      const route = findShortestRoadRoute(p.x, p.z, gate.x, gate.z);
      const back = findShortestRoadRoute(gate.x, gate.z, p.x, p.z);
      expect(route).toEqual([...back].reverse());
      expect(route.every(pt => pt.x > 17)).toBe(true);
      if (p !== kamdagCodeLabs) expect(route).toContainEqual(kamdagTurn);
      expect(route).toContainEqual(kamdagExit);
      traverse(route.map(coords), false);
      traverse(back.map(coords), false);
    }
    const road = findShortestRoadRoute(kamdagParking.x, kamdagParking.z, 112, 15);
    expect(road).toContainEqual(gate);
  });

  it('follows the east ramp from the lab to all three pins, with the same bends on the way back', () => {
    for (const p of [kamdagParking, kamdagStairs, kamdagCodeLabs]) {
      const route = findShortestRoadRoute(-5.5, 11.5, p.x, p.z).map(coords);
      traverse(route, false);
      const back = findShortestRoadRoute(p.x, p.z, -5.5, 11.5).map(coords);
      expect(back).toEqual([...route].reverse());
      traverse(back, false);
    }
  });

  it('keeps the camera clear along the angled lane and stops it on the parked bikes', () => {
    const wall = kamdagGround.find(c => c.id === 'kamdag-lane-bikes')!;
    const start = kamdagLanePoint(12, -.713);
    const ray = (p: typeof start) => intersectSegmentAabb2D(
      start.x, start.z, p.x - start.x, p.z - start.z, wall, .15
    );
    expect(ray(kamdagLanePoint(16, -.713))).toBe(1);
    expect(ray(kamdagLanePoint(12, -1.713))).toBeCloseTo(.20);
  });

  it('prevents cutting through CodeLabs on foot and by motorcycle', () => {
    const from = { x: 41.3, z: 52.15 }, to = { x: 43.1, z: 52.15 };
    const y = COURTYARD_RESTROOM_TERRACE_Y;
    const walk = resolvePlayerMovement(from.x, from.z, to.x, to.z, undefined, undefined, false, [], y);
    expect(walk.x).toBeLessThan(42.5);
    const ride = resolveMotorcycleMovementObb(from.x, from.z, to.x, to.z, -Math.PI / 2, y, false, []);
    expect(ride.blocked).toBe(true);
    expect(ride.x).toBeLessThan(42.5);
  });

  it('separates parking below the bridge from the walkway above', () => {
    const x = 25.8, z = plan.aisle;
    for (const y of [COURTYARD_RESTROOM_TERRACE_Y, COURTYARD_L2_FLOOR_Y]) {
      expect(getCourtyardGroundY(x, z, y)).toBeCloseTo(y);
    }
  });

  it.each([
    [201, 27.2, 40.1], [202, 33, 40.1], [203, 33.65, 63.93], [204, 41.35, 63.93],
  ])('walks up the stairs and into classroom %i and back to the parking lot', (room, door, aisle) => {
    const corridor = room < 203 ? 46.1 : 56;
    const path = [coords(kamdagStairs), [25.8, 49.07], [25.8, corridor], [door, corridor], [door, aisle]];
    const floor = traverse(path, false);
    expect(floor).toBeCloseTo(COURTYARD_L2_FLOOR_Y);
    expect(traverse([...path].reverse(), false, floor)).toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y);
  });

  it('joins the L1 paving to the two Juanda parking booths without a height jump', () => {
    const grade = (u: number) => {
      const { x, z } = kamdagLanePoint(u);
      return getCourtyardGroundY(x, z);
    };
    expect(grade(0)).toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y);
    const middleX = (plan.ramp.start + plan.ramp.end) / 2;
    expect(grade((middleX - plan.lane.origin[0]) / Math.cos(plan.lane.angle)))
      .toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y - plan.ramp.drop / 2);
    for (const u of [20.6, 21, 28, 34.18, 38.05, 39.8]) {
      expect(grade(u)).toBeCloseTo(COURTYARD_UPPER_Y + .08, 2);
    }
  });

  it('preserves the four classrooms, with a clickable pose per Blender seat', () => {
    const campus = buildKamdag(false);
    campus.group.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    expect(campus.interactables).toHaveLength(24);
    for (const seat of campus.interactables) {
      const pose = seat.userData.seatPose;
      expect(seat.userData.part).toBe('COURTYARD_KELAS_SEAT');
      expect(pose.y).toBeCloseTo(COURTYARD_L2_FLOOR_Y + 1.24);
      expect(pose.floor).toBe(2);
      expect(Math.sin(pose.yaw)).toBeCloseTo(0);
      expect(Math.cos(pose.yaw)).toBeCloseTo(pose.z < 47.6 ? 1 : -1);
      ray.set(new THREE.Vector3(pose.x, pose.y + .5, pose.z), new THREE.Vector3(0, -1, 0));
      expect(ray.intersectObjects(campus.interactables, false)[0]?.object).toBe(seat);
    }
    campus.dispose();
  });
});
