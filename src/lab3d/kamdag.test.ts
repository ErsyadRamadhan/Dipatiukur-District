import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildKamdag } from './Kamdag';
import { DAGO_LOTS, findShortestRoadRoute } from './BandungRoadNetwork';
import { resolveMotorcycleMovementObb } from './DrivableCarController';
import {
  COURTYARD_L2_FLOOR_Y, COURTYARD_RESTROOM_TERRACE_Y, COURTYARD_UPPER_Y,
  getCourtyardGroundY, resolvePlayerMovement,
} from './labLayout';
import plan from './kamdagPlan.json';

const drive = [
  [-35, 47.6], [-12, 47.6], [2, 48.05], [14, 51.23], [23.6, 51.64],
  [27.5, 51.15], [40, 51.15], [46, 50.5], [50, 49.89], [53.34, 49.89],
  [56.8, 51.49], [63.26, 54.49], [69.01, 57.16], [72.627, 58.839], [79, 61.797],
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

  it('routes from both map pins through the booths without backtracking to Dipati Ukur', () => {
    const gate = DAGO_LOTS.find(lot => lot.id === 'pascasarjana')!.entrance;
    for (const [x, z] of [[gate.x, gate.z], [79, 61.8], [37.6, 51.15]]) {
      const route = findShortestRoadRoute(20.4, 49.05, x, z);
      const back = findShortestRoadRoute(x, z, 20.4, 49.05);
      expect(route).toEqual([...back].reverse());
      expect(route.every(p => p.x >= 20.4 && p.x <= x)).toBe(true);
      traverse(route.map(p => [p.x, p.z]), false);
      traverse(back.map(p => [p.x, p.z]), false);
    }
    const road = findShortestRoadRoute(37.6, 51.15, 112, 15);
    expect(road).toContainEqual(gate);
  });

  it('follows the east ramp from the lab courtyard to Kamdag', () => {
    const route = findShortestRoadRoute(-5.5, 11.5, 37.6, 51.15).map(p => [p.x, p.z]);
    traverse(route, false);
    traverse([...route].reverse(), false);
  });

  it('keeps the space under the staircase on L1', () => {
    expect(getCourtyardGroundY(24.12, 49.05, COURTYARD_RESTROOM_TERRACE_Y))
      .toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y);
  });

  it.each([[201, 27.3, 46.2, 39.7], [202, 33.1, 46.2, 39.7],
    [203, 33.65, 56, 62.5], [204, 41.35, 56, 62.5]])(
    'walks up the stairs and into classroom %i and back to the parking lot', (_, x, hall, aisle) => {
      const path = [[20.4, 49.05], [25.8, 49.05], [25.8, hall], [x, hall], [x, aisle]];
      const floor = traverse(path, false);
      expect(floor).toBeCloseTo(COURTYARD_L2_FLOOR_Y);
      expect(traverse([...path].reverse(), false, floor)).toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y);
    });

  it('joins the L1 paving to the two Juanda parking booths without a height jump', () => {
    expect(getCourtyardGroundY(39, 51)).toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y);
    expect(getCourtyardGroundY((plan.ramp.start + plan.ramp.end) / 2, 50))
      .toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y - plan.ramp.drop / 2);
    for (const [x,z] of [[56.81, 51.494], [65.2, 55.4], [69, 57.15], [74.2, 59.6]]) {
      expect(getCourtyardGroundY(x, z)).toBeCloseTo(COURTYARD_UPPER_Y + .08, 2);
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
      expect(pose.yaw).toBe(pose.z < 50 ? 0 : Math.PI);
      ray.set(new THREE.Vector3(pose.x, pose.y + .5, pose.z), new THREE.Vector3(0, -1, 0));
      expect(ray.intersectObjects(campus.interactables, false)[0]?.object).toBe(seat);
    }
    campus.dispose();
  });
});
