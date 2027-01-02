import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildMonjuMonument } from './MonjuMonumentBuilder';
import { MONJU_OUTER_GATES, buildMonjuOuterPerimeter } from './MonjuOuterPerimeterBuilder';
import { MONJU_COLLIDER_SQUARES, MONJU_PLAN as P, monjuLocalGroundOffset, monjuWingHeight } from './monjuLayout';
import {
  BANDUNG_CITY_COLLIDERS,
  BANDUNG_DUMMY_BUILDINGS,
  BANDUNG_NODES,
  BANDUNG_ROAD_SEGMENTS,
  MONJU_FRAME,
  getMonjuGroundOffset,
  isOnMonjuMound,
  isPointInsideMonjuOuterPerimeterStrip,
  queryBandungRoadSurface,
  worldToMonjuLocal,
} from './BandungRoadNetwork';
import { COURTYARD_UPPER_Y, PLAYER_RADIUS, getCourtyardGroundY, resolvePlayerMovement } from './labLayout';
import { resolveCarMovement3Circle } from './DrivableCarController';
import { applyBandungElevationToObject, getBandungElevationDeltaY } from './bandungElevationProfile';

const SW_Y = COURTYARD_UPPER_Y + 0.08;

/** Monument frame (metres East, metres South of the plaza centre) -> world. */
function toWorld(e: number, s: number): { x: number; z: number } {
  return {
    x: MONJU_FRAME.cx + e * MONJU_FRAME.eastX + s * MONJU_FRAME.southX,
    z: MONJU_FRAME.cz + e * MONJU_FRAME.eastZ + s * MONJU_FRAME.southZ,
  };
}

/** Walks the player through monument-frame way-points with the real collision + ground functions. */
function walk(points: ReadonlyArray<readonly [number, number]>): { e: number; s: number; y: number; reached: boolean } {
  let { x, z } = toWorld(points[0][0], points[0][1]);
  let groundY = getCourtyardGroundY(x, z, SW_Y);
  const report = (reached: boolean) => {
    const l = worldToMonjuLocal(x, z);
    return { e: l.e, s: l.s, y: groundY - SW_Y - getBandungElevationDeltaY(x, z), reached };
  };
  for (const [e, s] of points.slice(1)) {
    const target = toWorld(e, s);
    for (let i = 0; i < 1500; i += 1) {
      const dx = target.x - x;
      const dz = target.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.02) break;
      const step = Math.min(0.08, dist);
      const next = resolvePlayerMovement(
        x,
        z,
        x + (dx / dist) * step,
        z + (dz / dist) * step,
        PLAYER_RADIUS,
        undefined,
        false,
        undefined,
        groundY
      );
      if (Math.hypot(next.x - x, next.z - z) < 1e-6) return report(false);
      x = next.x;
      z = next.z;
      groundY = getCourtyardGroundY(x, z, groundY);
    }
    if (Math.hypot(target.x - x, target.z - z) > 0.05) return report(false);
  }
  return report(true);
}

describe('Monumen Perjuangan Rakyat Jawa Barat (MONJU)', () => {
  it('builds the photo-matched monument in four draw calls at the measured size', () => {
    const m = buildMonjuMonument();
    m.group.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    m.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
    });
    expect(meshes.map((x) => x.name).sort()).toEqual([
      'BandungMonjuGaruda',
      'BandungMonjuMonument',
      'BandungMonjuPlazaGranite',
      'BandungMonjuStonework',
    ]);
    const tris = meshes.reduce((sum, x) => sum + x.geometry.getAttribute('position').count / 3, 0);
    expect(tris).toBeLessThan(16000);
    for (const mesh of meshes) {
      const pos = mesh.geometry.getAttribute('position');
      const nor = mesh.geometry.getAttribute('normal');
      for (let i = 0; i < pos.count; i += 97) {
        expect(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i))).toBe(true);
        expect(Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i))).toBeCloseTo(1, 2);
      }
    }

    // White structure: tallest blade 19.4m above the 6m plaza, wings 44m across, mirror-symmetric
    const white = new THREE.Box3().setFromObject(m.group.getObjectByName('BandungMonjuMonument')!);
    expect(white.max.y).toBeCloseTo(P.plazaH + P.blades[0].peakH, 1);
    expect(white.min.y).toBeCloseTo(P.plazaH, 2);
    expect(white.max.x).toBeCloseTo(P.wing.shells[0].rOut, 1);
    expect(white.min.x).toBeCloseTo(-P.wing.shells[0].rOut, 1);
    // Garuda wall at the back (North = -Z), wing door ends at the front
    expect(white.min.z).toBeCloseTo(P.wall.backS - 0.05, 0);
    expect(white.max.z).toBeGreaterThan(18);
    // Mound: apron radius 44m, nothing below the datum
    const stone = new THREE.Box3().setFromObject(m.group.getObjectByName('BandungMonjuStonework')!);
    expect(stone.max.x).toBeCloseTo(P.apronR, 0);
    expect(stone.min.y).toBeGreaterThanOrEqual(-0.001);
    // Garuda emblem: about 4.3m span, centred on the wall at 9.5m above the plaza
    const garuda = new THREE.Box3().setFromObject(m.group.getObjectByName('BandungMonjuGaruda')!);
    expect(garuda.max.x - garuda.min.x).toBeGreaterThan(3.6);
    expect(garuda.max.x - garuda.min.x).toBeLessThan(5.0);
    expect(garuda.max.y).toBeGreaterThan(P.plazaH + P.wall.garudaCenterH + 1.5);
    expect(garuda.max.y).toBeLessThan(P.plazaH + P.wall.pierH);

    expect(() => m.dispose()).not.toThrow();
  });

  it('keeps the proportions read off the photos', () => {
    // Blades step down from the Garuda wall outwards and each top is cut on a slant
    expect(P.blades[0].peakH).toBeGreaterThan(P.blades[1].peakH);
    expect(P.blades[1].peakH).toBeGreaterThan(P.blades[2].peakH);
    for (const b of P.blades) expect(b.peakH).toBeGreaterThan(b.lowH);
    // Wing: 2.5m at the door end, about half the tallest blade at the tall end, three shells stepping down inwards
    expect(monjuWingHeight(0, P.wing.lowAngleDeg)).toBeCloseTo(P.wing.lowH, 5);
    expect(monjuWingHeight(0, P.wing.shells[0].tallAngleDeg)).toBeCloseTo(9.5, 5);
    expect(monjuWingHeight(0, 90) / P.blades[0].peakH).toBeGreaterThan(0.44);
    expect(monjuWingHeight(0, 90) / P.blades[0].peakH).toBeLessThan(0.55);
    expect(monjuWingHeight(1, 100)).toBeLessThan(monjuWingHeight(0, 100));
    expect(monjuWingHeight(2, 100)).toBeLessThan(monjuWingHeight(1, 100));
    // Arch crown above the 13.1m pier, below the blade that stands next to it
    expect(P.wall.archCrownH).toBeGreaterThan(P.wall.pierH);
    expect(P.wall.archCrownH).toBeLessThan(P.blades[0].lowH);
    // Everything standing on the plaza fits inside its 23.5m radius
    for (const b of P.blades) {
      expect(Math.hypot(b.p0[0], b.p0[1])).toBeLessThan(P.plazaR - 1);
      expect(Math.hypot(b.p1[0], b.p1[1])).toBeLessThan(P.plazaR - 1);
    }
    expect(P.wing.shells[0].rOut).toBeLessThan(P.plazaR);
  });

  it('makes the mound walkable: two stair flights up to the plaza, flat ground outside', () => {
    const at = (e: number, s: number) => {
      const w = toWorld(e, s);
      return getCourtyardGroundY(w.x, w.z, SW_Y) - SW_Y - getBandungElevationDeltaY(w.x, w.z);
    };
    expect(at(0, 0)).toBeCloseTo(P.plazaH, 5);
    expect(at(10, 15)).toBeCloseTo(P.plazaH, 5);
    expect(at(0, 27.5)).toBeCloseTo((P.plazaH + P.terraceH) / 2, 5);
    expect(at(0, 33)).toBeCloseTo(P.terraceH, 5);
    expect(at(0, 37.5)).toBeCloseTo(P.terraceH / 2, 5);
    expect(at(0, 42)).toBeCloseTo(0, 5);
    expect(at(60, 0)).toBeCloseTo(0, 5);
    // Stairs wrap around to the sides, the museum ring takes over behind
    expect(at(30, 0)).toBeCloseTo(monjuLocalGroundOffset(30, 0), 5);
    expect(at(30, 0)).toBeGreaterThan(P.terraceH);
    // None of the northern museum roof tiers may lift a passing player.
    for (const tier of P.ringTiers) {
      const middle = (tier.r0 + tier.r1) / 2;
      expect(at(0, -middle)).toBeCloseTo(0, 5);
    }
    expect(getMonjuGroundOffset(MONJU_FRAME.cx, MONJU_FRAME.cz)).toBe(P.plazaH);
    expect(isOnMonjuMound(MONJU_FRAME.cx + 60, MONJU_FRAME.cz)).toBe(false);

    // The drawn steps follow the walkable ramp within half a riser
    const m = buildMonjuMonument();
    m.group.position.set(MONJU_FRAME.cx, SW_Y, MONJU_FRAME.cz);
    m.group.rotation.y = MONJU_FRAME.rotY;
    applyBandungElevationToObject(m.group);
    m.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) (mesh.material as THREE.Material).side = THREE.DoubleSide;
    });
    const ray = new THREE.Raycaster();
    const halfRiser = (P.plazaH - P.terraceH) / P.upperRisers / 2;
    for (const [e, s] of [
      [0, 5],
      [3, 21],
      [0, 24.2],
      [0, 27.7],
      [8, 29],
      [-20, 20],
      [0, 33.3],
      [0, 36.1],
      [0, 39.2],
      [25, 28],
      [0, 42],
    ] as const) {
      const { x, z } = toWorld(e, s);
      const floorY = getCourtyardGroundY(x, z, SW_Y);
      ray.set(new THREE.Vector3(x, floorY + 30, z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObject(m.group, true)[0];
      expect(hit, `no surface at ${e},${s}`).toBeDefined();
      expect(Math.abs(hit.point.y - floorY), `step vs ramp at ${e},${s}`).toBeLessThanOrEqual(halfRiser + 0.02);
    }
    m.dispose();
  });

  it('lets the player climb the stairs, cross the plaza between the wings and reach the Garuda wall', () => {
    const climb = walk([
      [0, 43],
      [0, 20],
      [1.5, 2], // go around the ceremonial mast, not through its plinth
      [1.5, -2],
      [0, -8],
      [-3, -13.5],
    ]);
    expect(climb.reached, `stopped at ${climb.e.toFixed(2)}, ${climb.s.toFixed(2)}`).toBe(true);
    expect(climb.y).toBeCloseTo(P.plazaH, 5);
    // Around a wing's door end and along its inner face
    const alongWing = walk([
      [0, 20],
      [0, 12],
      [14, 8],
      [16, -1],
    ]);
    expect(alongWing.reached, `stopped at ${alongWing.e.toFixed(2)}, ${alongWing.s.toFixed(2)}`).toBe(true);
    // Up the side of the stair fan as well
    const side = walk([
      [43, 8],
      [24.5, 4.5],
    ]);
    expect(side.reached, `stopped at ${side.e.toFixed(2)}, ${side.s.toFixed(2)}`).toBe(true);
  });

  it('keeps wings, blades, Garuda wall and the back edge of the plaza solid', () => {
    const blocked = (from: readonly [number, number], to: readonly [number, number]) => walk([from, to]);
    // The new axial mast occupies a small part of the plaza, not the stairs.
    const mast = blocked([P.flagpole.e, P.flagpole.s + 2], [P.flagpole.e, P.flagpole.s]);
    expect(mast.reached).toBe(false);
    // Through a wing wall from the plaza
    const wing = blocked([8, 6], [22, 12.7]);
    expect(wing.reached).toBe(false);
    expect(Math.hypot(wing.e, wing.s)).toBeLessThan(P.wing.shells[2].rIn);
    // Up the stairs straight into the outside of a wing
    const wingOutside = blocked([24, 32], [12.6, 16.8]);
    expect(wingOutside.reached).toBe(false);
    expect(Math.hypot(wingOutside.e, wingOutside.s)).toBeGreaterThan(P.wing.shells[0].rOut);
    // Into the Garuda wall and into the tallest blade
    const wall = blocked([0, -8], [0, -18]);
    expect(wall.reached).toBe(false);
    expect(wall.s).toBeGreaterThan(P.wall.pierFrontS);
    const blade = blocked([3, -5], [10.5, -13.2]);
    expect(blade.reached).toBe(false);
    // Off the back of the plaza onto the museum roof
    const back = blocked([-16, -3], [-23, -14]);
    expect(back.reached).toBe(false);
    expect(Math.hypot(back.e, back.s)).toBeLessThan(P.plazaR);
    expect(back.y).toBeCloseTo(P.plazaH, 5);
    // From the garden behind into the museum ring, and sideways off the stairs into the cheek wall
    const ring = blocked([0, -40], [0, -30]);
    expect(ring.reached).toBe(false);
    expect(ring.y).toBeCloseTo(0, 5);

    const wanted = new Set(MONJU_COLLIDER_SQUARES.map((sq) => `col-monju-${sq.id}`));
    const cols = BANDUNG_CITY_COLLIDERS.filter((c) => wanted.has(c.id));
    expect(cols.length).toBe(MONJU_COLLIDER_SQUARES.length);
    for (const c of cols) {
      expect(queryBandungRoadSurface((c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2).onRoad, c.id).toBe(false);
      expect(isOnMonjuMound((c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2), c.id).toBe(true);
    }
  });

  it('builds the 1:1 Monju outer perimeter strictly on the Monju side with bounded materials, zero dummy-building overlap, and open passable gates', () => {
    const outer = buildMonjuOuterPerimeter({ groundY: 0 });
    outer.group.updateMatrixWorld(true);
    expect(outer.signAtlasOverflow).toBe(false);

    const a = BANDUNG_NODES.DU_UNPAD_NE;
    const b = BANDUNG_NODES.DU_UNPAD_SE;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    // Verified East/Monju normal pointing from road toward MONJU_FRAME
    const nx = tz;
    const nz = -tx;
    expect((MONJU_FRAME.cx - a.x) * nx + (MONJU_FRAME.cz - a.z) * nz).toBeGreaterThan(50);

    const mats = new Set<THREE.Material>();
    let meshCount = 0;
    let multiMaterialMeshCount = 0;
    const v = new THREE.Vector3();
    let minLat = Infinity;

    outer.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        meshCount += 1;
        if (Array.isArray(mesh.material)) {
          multiMaterialMeshCount += 1;
          mesh.material.forEach((m) => mats.add(m));
        } else if (mesh.material) {
          mats.add(mesh.material);
        }
        const pos = mesh.geometry.getAttribute('position');
        expect(pos).toBeDefined();
        const step = Math.max(1, Math.floor(pos.count / 400));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          const lat = (v.x - a.x) * nx + (v.z - a.z) * nz;
          if (lat < minLat) minLat = lat;
        }
      }
    });

    expect(meshCount).toBeGreaterThan(0);
    expect(multiMaterialMeshCount).toBe(0);
    expect(mats.size).toBeLessThanOrEqual(22);
    // Strictly on the Monju side of DU_UNPAD_NE -> DU_UNPAD_SE (road half-width = 6.4m; zero road or UNPAD overlap!)
    expect(minLat).toBeGreaterThan(6.4);
    expect(() => outer.dispose()).not.toThrow();

    // Zero dummy buildings intrude into the Monju outer perimeter strip (including SW gate / Le Minerale warung corner lz = 130..141m)
    const intruders = BANDUNG_DUMMY_BUILDINGS.filter((bld) => {
      const cos = Math.cos(bld.rotY);
      const sin = Math.sin(bld.rotY);
      const hw = bld.width * 0.5;
      const hd = bld.depth * 0.5;
      const pts: Array<[number, number]> = [
        [0, 0],
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd],
      ];
      return pts.some(([lx, lz]) =>
        isPointInsideMonjuOuterPerimeterStrip(bld.cx + lx * cos + lz * sin, bld.cz - lx * sin + lz * cos)
      );
    });
    expect(intruders).toEqual([]);

    // Static fence & guardhouse colliders exist and stay strictly off the road and sidewalk
    const fenceCols = BANDUNG_CITY_COLLIDERS.filter(
      (c) =>
        c.id.startsWith('col-monju-fence-') ||
        c.id.startsWith('col-monju-guardhouse-') ||
        c.id === 'col-monju-le-minerale-warung'
    );
    expect(fenceCols.length).toBeGreaterThan(40);
    for (const c of fenceCols) {
      const cx = (c.minX + c.maxX) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      const surf = queryBandungRoadSurface(cx, cz);
      expect(surf.onRoad, `${c.id} must not overlap road`).toBe(false);
      expect(surf.onSidewalk, `${c.id} must not overlap sidewalk`).toBe(false);
    }

    // Walk across the fence line from sidewalk (lat = 7.4m) into Monju plaza (lat = 13.5m)
    const walkAcrossLine = (lz: number): boolean => {
      let x = a.x + tx * lz + nx * 7.4;
      let z = a.z + tz * lz + nz * 7.4;
      const goalX = a.x + tx * lz + nx * 13.5;
      const goalZ = a.z + tz * lz + nz * 13.5;
      for (let i = 0; i < 160; i += 1) {
        const remX = goalX - x;
        const remZ = goalZ - z;
        const dist = Math.hypot(remX, remZ);
        if (dist < 0.05) return true;
        const step = Math.min(0.08, dist);
        const next = resolvePlayerMovement(
          x,
          z,
          x + (remX / dist) * step,
          z + (remZ / dist) * step,
          PLAYER_RADIUS,
          undefined,
          false,
          undefined,
          SW_Y
        );
        if (Math.hypot(next.x - x, next.z - z) < 1e-6) return false;
        x = next.x;
        z = next.z;
      }
      return Math.hypot(goalX - x, goalZ - z) < 0.2;
    };

    // Both gates MUST remain open & passable
    const mainMidLz = (MONJU_OUTER_GATES.mainVehicle.minLz + MONJU_OUTER_GATES.mainVehicle.maxLz) * 0.5;
    const pedMidLz = (MONJU_OUTER_GATES.southPedestrian.minLz + MONJU_OUTER_GATES.southPedestrian.maxLz) * 0.5;
    expect(walkAcrossLine(mainMidLz), 'Main vehicle gate must be open and passable').toBe(true);
    expect(walkAcrossLine(MONJU_OUTER_GATES.mainVehicle.minLz + 1.0), 'Main vehicle gate North half passable').toBe(true);
    expect(walkAcrossLine(MONJU_OUTER_GATES.mainVehicle.maxLz - 1.0), 'Main vehicle gate South half passable').toBe(true);
    expect(walkAcrossLine(pedMidLz), 'South pedestrian gate must be open and passable').toBe(true);
    expect(walkAcrossLine(MONJU_OUTER_GATES.southPedestrian.minLz + 0.9), 'South ped gate North half passable').toBe(true);
    expect(walkAcrossLine(MONJU_OUTER_GATES.southPedestrian.maxLz - 0.9), 'South ped gate South half passable').toBe(true);

    const northParking = MONJU_OUTER_GATES.northParking;
    expect(walkAcrossLine((northParking.minLz + northParking.maxLz) / 2)).toBe(true);
    expect(walkAcrossLine(northParking.minLz + 1)).toBe(true);
    expect(walkAcrossLine(northParking.maxLz - 1)).toBe(true);
    expect(walkAcrossLine(37)).toBe(false);

    // Closed wrought-iron fence & closed double gate stretches MUST block walking straight through
    expect(walkAcrossLine(50.0), 'Closed wrought-iron fence must block').toBe(false);
    expect(walkAcrossLine(118.0), 'Closed scroll-top double gate must block').toBe(false);
  });

  it('lets a car turn into Haur Pancuh and enter the separate north Monju parking gate', () => {
    const du = BANDUNG_ROAD_SEGMENTS.find(s => s.fromNodeId === 'DU_UNPAD_NE' && s.toNodeId === 'DU_UNPAD_SE')!;
    const haur = BANDUNG_ROAD_SEGMENTS.find(s => s.roadId === 'haur-pancuh')!;
    expect(haur.fromNodeId).toBe(du.fromNodeId);
    const drive = (start: { x: number; z: number }, end: { x: number; z: number }) => {
      const yaw = Math.atan2(start.x - end.x, start.z - end.z);
      const steps = Math.ceil(Math.hypot(end.x - start.x, end.z - start.z) / .27);
      for (let i = 0; i < steps; ++i) {
        const px = THREE.MathUtils.lerp(start.x, end.x, i / steps);
        const pz = THREE.MathUtils.lerp(start.z, end.z, i / steps);
        const x = THREE.MathUtils.lerp(start.x, end.x, (i + 1) / steps);
        const z = THREE.MathUtils.lerp(start.z, end.z, (i + 1) / steps);
        const y = getCourtyardGroundY(px, pz, SW_Y);
        const result = resolveCarMovement3Circle(px, pz, x, z, yaw, 'SUV', y, false, []);
        expect(result.blocked, 'SUV at ' + JSON.stringify({ x, z })).toBe(false);
      }
    };
    const lane = (m: number) => ({ x: haur.ax + m * haur.dirX, z: haur.az + m * haur.dirZ });
    for (const m of [10, 16, 24, 35, 43]) {
      const point = lane(m);
      expect(queryBandungRoadSurface(point.x, point.z)).toMatchObject({ onRoad: true, roadId: 'haur-pancuh' });
    }
    const point = (station: number, back: number) => ({
      x: du.ax + du.dirX * station - du.normX * back,
      z: du.az + du.dirZ * station - du.normZ * back,
    });
    const turn = Array.from({ length: 13 }, (_, i) => {
      const angle = (Math.PI / 2) * i / 12;
      return point(6.25 - 5.75 * Math.sin(angle), 12.5 - 6.8 * Math.cos(angle));
    });
    drive(point(14, 5.7), turn[0]);
    for (let i = 1; i < turn.length; ++i) drive(turn[i - 1], turn[i]);
    drive(turn.at(-1)!, lane(45));
    const gate = (MONJU_OUTER_GATES.northParking.minLz + MONJU_OUTER_GATES.northParking.maxLz) / 2;
    drive(point(gate, 6.5), point(gate, 19));
  });

});
