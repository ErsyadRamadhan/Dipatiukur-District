import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildKamdag } from './Kamdag';
import { DAGO_LOTS, KAMDAG_PASSAGE, findShortestRoadRoute } from './BandungRoadNetwork';
import { intersectSegmentAabb2D } from './ThirdPersonCameraController';
import { resolveMotorcycleMovementObb } from './DrivableCarController';
import {
  COURTYARD_L2_FLOOR_Y, COURTYARD_PARKING_LEDGE_Z, COURTYARD_RESTROOM_TERRACE_Y, COURTYARD_UPPER_Y,
  getCourtyardGroundY, resolvePlayerMovement,
} from './labLayout';
import plan from './kamdagPlan.json';
import { classParking, kamdagCodeLabs, kamdagExit, kamdagGround, kamdagLanePoint, kamdagParking, kamdagStairs, kamdagTurn } from './kamdagLayout';

const coords = ({ x, z }: { x: number, z: number }) => [x, z];
const drive = [[-35, 47.6], ...KAMDAG_PASSAGE.map(coords)];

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
    expect(spansAt(23)).toEqual([[36.8,50.05]]);
    expect(spansAt(26)).toEqual([[36.8,50.05], [57.05,67.2]]);
    expect(spansAt(30)).toEqual([[36.8,50.05], [50.05,52.45], [52.45,57.05], [57.05,67.2]]);
    expect(spansAt(34)).toEqual([[36.8,50.05], [57.05,67.2]]);
    expect([41, 45, 48, 51, 54].map(x => Math.min(...spansAt(x).map(r => r[0]))))
      .toEqual([57.05, 51.14, 48.32, 45.62, 45.62]);
    const campus = DAGO_LOTS.find(lot => lot.id === 'pascasarjana')!;
    const end = kamdagLanePoint(plan.lane.gate);
    expect(campus.entrance.x).toBeCloseTo(end.x + 1.75 * Math.sin(campus.rotY));
    expect(campus.entrance.z).toBeCloseTo(end.z + 1.75 * Math.cos(campus.rotY));
    // The two street wings follow the Juanda curb, while the rear follows DU.
    for (const b of campus.buildings) expect(b.rotY).toBeCloseTo(campus.rotY, 4);
    const main = campus.buildings.find(b => b.id === 'juanda-pascasarjana-162')!;
    const setback = -(main.cx - campus.front.x) * Math.sin(main.rotY)
      - (main.cz - campus.front.z) * Math.cos(main.rotY) - main.depth / 2;
    expect(setback).toBeCloseTo(6.74, 2);
    expect(plan.driveway).toHaveLength(2);
    const fresh = DAGO_LOTS.find(lot => lot.id === 'indomaret-fresh')!;
    const adjacent = DAGO_LOTS.find(lot => lot.id === 'dago158')!;
    const left = campus.station - campus.parcel.width / 2;
    expect(fresh.station + fresh.parcel.width / 2).toBeCloseTo(left, 4);
    expect(adjacent.station - adjacent.parcel.width / 2).toBeCloseTo(campus.station + campus.parcel.width / 2, 4);
    const mainStation = campus.station + (main.cx - campus.front.x) * Math.cos(main.rotY)
      - (main.cz - campus.front.z) * Math.sin(main.rotY);
    expect(mainStation - main.width / 2).toBeCloseTo(left, 3);
    expect(plan.archStation).toBeGreaterThan(left);
    expect(plan.archStation).toBeLessThan(left + main.width);
    const [dx, dz] = plan.lane.direction;
    expect(dx * Math.cos(campus.rotY) - dz * Math.sin(campus.rotY)).toBeCloseTo(0, 5);
    expect(plan.streetRoofs[0][2]).toEqual(plan.streetRoofs[1][3]);
    expect(plan.streetRoofs[1][2]).toEqual(plan.driveway[0][1]);
    expect(plan.wc[3] - plan.roofs[0][2]).toBeCloseTo(30.4);
  });

  it('faces the original DU parking lot with the WC flush against the right wall', () => {
    expect(plan.stairs).toEqual([21.4, 28.1, 50.35, 52.25]);
    expect(plan.roofs[0]).toEqual([21.4, 35.5, 36.8, 50.05]);
    expect(plan.wc).toEqual([24.8, 31.8, 57.05, 67.2]);
    expect(plan.decks[3][3]).toBe(plan.wc[3]);
    expect(kamdagGround.find(c => c.id === 'kamdag-north-wing')).toMatchObject({
      minX: 21.34, maxX: 35.56, minZ: 36.8, maxZ: 50.1,
    });
  });

  it('climbs straight from midway between the two parking posts without any lateral movement', () => {
    const z = (plan.apron.minZ + plan.apron.maxZ) / 2;
    expect(plan.apron).toMatchObject({ minZ: 49.6, maxZ: 53 });
    expect(kamdagStairs.z).toBeCloseTo(z, 5);
    expect(traverse([[14, z], [30.5, z]], false)).toBeCloseTo(COURTYARD_L2_FLOOR_Y);
    const tree = kamdagGround.find(c => c.id === 'kamdag-tree-0')!;
    expect(tree.minX).toBeGreaterThan(plan.decks[2][1]);
  });

  it('keeps the turn off the ramp and both sides of the stair approach clear of parked bikes', () => {
    const turnZ = COURTYARD_PARKING_LEDGE_Z + .7;
    traverse([[18, turnZ], [12, turnZ], [18, turnZ]], false);
    for (const z of [plan.stairs[2], plan.stairs[3]]) {
      traverse([[14, z], [20.5, z], [14, z]], false);
    }
    expect(classParking.posts.at(-1)).toBeCloseTo(plan.apron.minZ);
    expect(classParking.front).toHaveLength(7);
    for (const [i, z] of classParking.front.entries()) {
      expect(z - .5).toBeGreaterThan(i ? classParking.front[i - 1] + .5 : classParking.posts[0]);
      expect(z + .5).toBeLessThan(plan.apron.minZ);
    }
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

  it('keeps the camera clear along the exit lane and stops it on the parked bikes', () => {
    const wall = kamdagGround.find(c => c.id === 'kamdag-bikes-50')!;
    const start = kamdagLanePoint(12, 3.251);
    const ray = (p: typeof start) => intersectSegmentAabb2D(
      start.x, start.z, p.x - start.x, p.z - start.z, wall, .15
    );
    // This bike row is on the straight campus aisle, before the bend.
    expect(ray({ x: start.x + 4, z: start.z })).toBe(1);
    expect(ray(kamdagLanePoint(16))).toBe(1);
    expect(ray(kamdagLanePoint(12, 4.251))).toBeCloseTo(.20);
  });

  it('prevents cutting through CodeLabs on foot and by motorcycle', () => {
    const from = { x: 43.1, z: 55.8 }, to = { x: 45.1, z: 55.8 };
    const y = COURTYARD_RESTROOM_TERRACE_Y;
    const walk = resolvePlayerMovement(from.x, from.z, to.x, to.z, undefined, undefined, false, [], y);
    expect(walk.x).toBeLessThan(44.35);
    const ride = resolveMotorcycleMovementObb(from.x, from.z, to.x, to.z, -Math.PI / 2, y, false, []);
    expect(ride.blocked).toBe(true);
    expect(ride.x).toBeLessThan(44.35);
  });

  it('separates parking below the bridge from the walkway above', () => {
    const x = 30.5, z = plan.aisle;
    for (const y of [COURTYARD_RESTROOM_TERRACE_Y, COURTYARD_L2_FLOOR_Y]) {
      expect(getCourtyardGroundY(x, z, y)).toBeCloseTo(y);
    }
  });

  it.each([
    [201, 24.925, 40.1], [202, 31.975, 40.1], [203, 34.94, 63.93], [204, 41.21, 63.93],
  ])('walks up the stairs and into classroom %i and back to the parking lot', (room, door, aisle) => {
    const corridor = room < 203 ? 48.65 : 59.48;
    const path = [coords(kamdagStairs), [30.5, kamdagStairs.z], [30.5, corridor], [door, corridor], [door, aisle]];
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
    expect(grade(middleX - plan.lane.origin[0]))
      .toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y - plan.ramp.drop / 2);
    for (const u of [20.6, 21, 28, 34.18, 38.05, 39.8]) {
      expect(grade(u)).toBeCloseTo(COURTYARD_UPPER_Y + .08, 2);
    }
  });

  it('preserves the four classrooms, with a clickable pose per Blender seat', () => {
    const campus = buildKamdag(false);
    campus.group.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    expect(campus.interactables).toHaveLength(32);
    for (const seat of campus.interactables) {
      const pose = seat.userData.seatPose;
      expect(seat.userData.part).toBe('COURTYARD_KELAS_SEAT');
      expect(pose.y).toBeCloseTo(COURTYARD_L2_FLOOR_Y + 1.24);
      expect(pose.floor).toBe(2);
      expect(Math.sin(pose.yaw)).toBeCloseTo(0);
      expect(Math.cos(pose.yaw)).toBeCloseTo(pose.z < 50.05 ? 1 : -1);
      ray.set(new THREE.Vector3(pose.x, pose.y + .5, pose.z), new THREE.Vector3(0, -1, 0));
      expect(ray.intersectObjects(campus.interactables, false)[0]?.object).toBe(seat);
    }
    campus.dispose();
  });
});
