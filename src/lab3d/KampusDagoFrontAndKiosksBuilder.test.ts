import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { COURTYARD_PARKING_Y, COURTYARD_UPPER_Y, KAMDAG, getCourtyardGroundY } from './labLayout';
import { HITS } from './hitsRadioLayout';
import {
  buildKampusDagoFrontParking,
  buildKampusDagoOppositeKiosks,
} from './KampusDagoFrontAndKiosksBuilder';

describe('KampusDagoFrontAndKiosksBuilder (1:1 Photos 1-4)', () => {
  it('builds Photo 1 Kampus Dago open front parking with staghorn-fern trees and zero Upper Car Lot intrusion', () => {
    const front = buildKampusDagoFrontParking({ y: 1.18, swY: 1.26 });

    expect(front.group.name).toBe('KampusDagoMainGate');
    expect(front.group.getObjectByName('StaghornFernCluster')).toBeDefined();

    front.group.updateMatrixWorld(true);
    const shade = front.group.getObjectByName('HitsShadeTrees')!;
    const trees = new Set<THREE.Object3D>();
    shade.traverse(obj => trees.add(obj));
    expect(shade.children).toHaveLength(HITS.trees.length);
    shade.children.forEach((tree, i) => {
      const [x, z] = HITS.trees[i];
      expect(tree.position.x).toBeCloseTo(x);
      expect(tree.position.z).toBeCloseTo(z);
      expect(tree.position.y).toBeCloseTo(getCourtyardGroundY(x, z) - .03);
    });
    const intruding: string[] = [];
    const box = new THREE.Box3();
    front.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || trees.has(obj)) return;
      box.setFromObject(mesh);
      // Only the trees belonging to the HITS path extend past the driveway.
      if (box.max.x > -24.6 && box.max.z > 31.0 && box.min.z < 40.0) {
        intruding.push(mesh.name || 'unnamed');
      }
    });
    expect(intruding).toEqual([]);
    expect(() => front.dispose()).not.toThrow();
  });

  it('matches the entire 3D entrance to the playable slope and leaves both traffic lanes open', () => {
    const front = buildKampusDagoFrontParking({ y: COURTYARD_UPPER_Y, swY: COURTYARD_UPPER_Y + .08 });
    front.group.updateMatrixWorld(true);
    const curb = front.group.getObjectByName('KamdagCurbCut')!;
    const ramp = front.group.getObjectByName('KamdagDriveway')!;
    const ray = new THREE.Raycaster();
    ray.ray.direction.set(0, -1, 0);
    for (const z of [KAMDAG.gateNorth + .4, KAMDAG.gateSouth - .4]) {
      for (let i = 1; i < 100; i++) {
        const x = THREE.MathUtils.lerp(KAMDAG.road, KAMDAG.crest, i / 100);
        ray.ray.origin.set(x, 3, z);
        const [hit] = ray.intersectObject(front.group, true);
        expect(hit.object).toBe(x < KAMDAG.sidewalk ? curb : ramp);
        const offset = x < KAMDAG.sidewalk
          ? THREE.MathUtils.lerp(.003, .015, (x - KAMDAG.road) / (KAMDAG.sidewalk - KAMDAG.road))
          : .015;
        expect(hit.point.y).toBeCloseTo(getCourtyardGroundY(x, z) + offset, 4);
      }
    }
    expect(new THREE.Box3().setFromObject(ramp).max.y).toBeCloseTo(COURTYARD_PARKING_Y + .015);
    front.dispose();
  });

  it('builds Photos 2-4 1:1 row of 5 opposite kiosks West of Jl. Dipati Ukur asphalt', () => {
    const kiosks = buildKampusDagoOppositeKiosks({ swY: 1.26 });

    expect(kiosks.group.name).toBe('KampusDagoOppositeKiosks');
    expect(kiosks.group.getObjectByName('KiosFamilyPhotocopy')).toBeDefined();
    expect(kiosks.group.getObjectByName('GerobakKacaBlueTarp')).toBeDefined();
    expect(kiosks.group.getObjectByName('KiosHijauTanggaBiru')).toBeDefined();
    expect(kiosks.group.getObjectByName('TanggaPutarBiruKios')).toBeDefined();
    expect(kiosks.group.getObjectByName('KiosMetroPrinting')).toBeDefined();
    expect(kiosks.group.getObjectByName('KiosSambalManggaCakKohar')).toBeDefined();
    expect(kiosks.group.getObjectByName('KiosCanonDigitalCopier')).toBeDefined();

    kiosks.group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(kiosks.group);
    // Must stay strictly West of Jl. Dipati Ukur roadway (asphalt starts at x = -43.7)
    expect(bounds.max.x).toBeLessThanOrEqual(-44.2);

    expect(() => kiosks.dispose()).not.toThrow();
  });
});
