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
import { kamdagCodeLabs, kamdagGround, kamdagParking, kamdagPoint, kamdagStairs, toKamdag } from './kamdagLayout';

const coords = ({ x, z }: { x: number, z: number }) => [x, z];
const at = (u: number, v: number) => coords(kamdagPoint(u, v));
const drive = [
  [-35, 47.6], [-12, 47.6], [2, 48.05], [14, 51.23], [18.7, 51.4], [18.7, 46.6],
  at(-13.4, 11.55), at(0, 11.55), at(0, 0), at(15, 0), at(38.05, 0), [79, 61.797],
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
    const spansAt = (u: number) => plan.roofs.filter(([a,b]) => u >= a && u < b).map(r => r.slice(2));
    expect(spansAt(-13)).toEqual([[-3.8,10], [10,10.4]]);
    expect(spansAt(-11)).toEqual([[-3.8,10], [10,10.4], [12.8,19.8]]);
    expect(spansAt(-7)).toEqual([[-3.8,10], [10,12.8], [12.8,19.8]]);
    expect(spansAt(-5)).toEqual([[-3.8,10], [12.8,19.8]]);
    expect([0, 4, 6, 10, 19].map(u => spansAt(u)[0][0])).toEqual([12.8, 7.2, 4.9, 3.15, 6.5]);
    const gate = DAGO_LOTS.find(lot => lot.id === 'pascasarjana')!.entrance;
    const { u, v } = toKamdag(gate.x, gate.z);
    expect(u).toBeCloseTo(plan.gate + 1.75);
    expect(v).toBeCloseTo(0);
  });

  it('routes from the map pins through the booths without backtracking to Dipati Ukur', () => {
    const gate = DAGO_LOTS.find(lot => lot.id === 'pascasarjana')!.entrance;
    for (const p of [kamdagParking, kamdagStairs, kamdagCodeLabs]) {
      const route = findShortestRoadRoute(p.x, p.z, gate.x, gate.z);
      const back = findShortestRoadRoute(gate.x, gate.z, p.x, p.z);
      expect(route).toEqual([...back].reverse());
      expect(route.every(pt => pt.x > 17)).toBe(true);
      if (p !== kamdagCodeLabs) expect(route).toContainEqual(kamdagPoint(0, plan.aisle));
      expect(route).toContainEqual(kamdagPoint(0, 0));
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

  it('keeps the camera clear along a rotated facade and stops it on the actual wall', () => {
    const wall = kamdagGround.find(c => c.id === 'kamdag-code-2')!;
    const start = kamdagPoint(8, 2.8);
    const ray = (p: typeof start) => intersectSegmentAabb2D(
      start.x, start.z, p.x - start.x, p.z - start.z, wall, .15
    );
    expect(ray(kamdagPoint(17, 2.8))).toBe(1);
    expect(ray(kamdagPoint(8, 3.8))).toBeCloseTo(.20);
  });

  it('prevents cutting through CodeLabs on foot and by motorcycle', () => {
    const from = kamdagPoint(2, 11.52), to = kamdagPoint(4.1, 11.52);
    const y = COURTYARD_RESTROOM_TERRACE_Y;
    const walk = resolvePlayerMovement(from.x, from.z, to.x, to.z, undefined, undefined, false, [], y);
    expect(toKamdag(walk.x, walk.z).u).toBeLessThan(3.4);
    const ride = resolveMotorcycleMovementObb(from.x, from.z, to.x, to.z, -Math.PI / 2 - plan.angle, y, false, []);
    expect(ride.blocked).toBe(true);
    expect(toKamdag(ride.x, ride.z).u).toBeLessThan(3.4);
  });

  it('separates parking below the bridge from the walkway above', () => {
    const { x, z } = kamdagPoint(-7.3, plan.aisle);
    for (const y of [COURTYARD_RESTROOM_TERRACE_Y, COURTYARD_L2_FLOOR_Y]) {
      expect(getCourtyardGroundY(x, z, y)).toBeCloseTo(y);
    }
  });

  it.each([
    [201, -11.96, -.65], [202, -6.49, -.65], [203, -.79, -5.65], [204, 1.384, 6.35],
  ])('walks up the stairs and into classroom %i and back to the parking lot', (room, door, aisle) => {
    const path = [coords(kamdagStairs), at(-9.8, 8.5)];
    if (room < 203) path.push(at(-9.8, 6.4), at(door, 6.4), at(door, aisle));
    else path.push(at(-7.3, 8.5), at(-7.3, 13.8), at(door, 13.8), at(door, 17.2), at(aisle, 17.2));
    const floor = traverse(path, false);
    expect(floor).toBeCloseTo(COURTYARD_L2_FLOOR_Y);
    expect(traverse([...path].reverse(), false, floor)).toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y);
  });

  it('joins the L1 paving to the two Juanda parking booths without a height jump', () => {
    const grade = (u: number) => {
      const { x, z } = kamdagPoint(u, 0);
      return getCourtyardGroundY(x, z);
    };
    expect(grade(0)).toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y);
    expect(grade((plan.ramp.start + plan.ramp.end) / 2))
      .toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y - plan.ramp.drop / 2);
    for (const u of [17.4, 20, 28, 34.18, 38.05, 39.8]) {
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
      const { u, v } = toKamdag(pose.x, pose.z);
      const toBoard = toKamdag(pose.x - Math.sin(pose.yaw), pose.z - Math.cos(pose.yaw));
      if (v < 5.22) expect(toBoard.v).toBeCloseTo(v - 1);
      else expect(toBoard.u).toBeCloseTo(u + (u < .3 ? -1 : 1));
      ray.set(new THREE.Vector3(pose.x, pose.y + .5, pose.z), new THREE.Vector3(0, -1, 0));
      expect(ray.intersectObjects(campus.interactables, false)[0]?.object).toBe(seat);
    }
    campus.dispose();
  });
});
