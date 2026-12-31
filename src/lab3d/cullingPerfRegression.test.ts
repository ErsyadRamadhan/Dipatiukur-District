import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildBandungCityMap } from './BandungCityMapBuilder';
import { buildLabCourtyard } from './LabCourtyardBuilder';
import { batchStaticMeshes } from './scenePerfUtils';
import { buildDipatiUkurStreetProps } from './StreetPropsLoader';
import { DIPATI_UKUR_SHIFT_X } from './labLayout';
import { kamdagPoint } from './kamdagLayout';

describe('culling and batching performance regressions', () => {
  it('keeps KampusDagoInnerCullZone and UnikommartInteriorGlbAssets culled on Jl. Dipati Ukur after async warmup', { timeout: 20000 }, () => {
    const scene = new THREE.Scene();
    const courtyard = buildLabCourtyard(scene, { loadExternalModels: false });
    try {
      courtyard.applyQuality('LOW');
      // Simulate Frame 1 at Kost NSP spawn BEFORE warmup runs (sets fullCulledKampusInner = true)
      courtyard.update(
        0.016,
        1000,
        1.0,
        true,
        [false, false, false, false],
        0,
        { x: -61.0, groundY: 1.26, z: -135.0, isRagdoll: false, inVehicle: false },
        100
      );

      // Simulate preloadAllAssets Step 3 shader warmup toggling all zones visible then restoring
      courtyard.setForceAllVisibleForWarmup(true);
      const kampusInner = courtyard.group.getObjectByName('KampusDagoInnerCullZone');
      const kampusExterior = courtyard.group.getObjectByName('KampusDagoExterior')!;
      expect(kampusInner).toBeTruthy();
      expect(kampusInner!.visible).toBe(true);
      expect(kampusExterior.visible).toBe(false);

      courtyard.setForceAllVisibleForWarmup(false, { x: -40.9, z: -101.3 });
      expect(kampusInner!.visible).toBe(false);
      expect(kampusExterior.visible).toBe(true);

      courtyard.setForceAllVisibleForWarmup(false, { x: -73.3, z: -533.3 });
      expect(kampusInner!.visible).toBe(false);
      expect(kampusExterior.visible).toBe(true);
      expect(kampusExterior.parent).toBe(courtyard.group);

      // The low-detail silhouette must preserve the two open notches beside
      // the bridge and the stepped setback of the CodeLabs wing.
      kampusExterior.updateWorldMatrix(true, false);
      const covered = (u: number, v: number) => {
        const { x, z } = kamdagPoint(u, v);
        const ray = new THREE.Raycaster(new THREE.Vector3(x, 12, z), new THREE.Vector3(0, -1, 0), 0, 6);
        return ray.intersectObject(kampusExterior).length > 0;
      };
      expect([-11, -7, -5].map(u => covered(u, 11.55))).toEqual([false, true, false]);
      expect([4, 6, 10, 19].map(u => covered(u, 5.5))).toEqual([false, true, true, false]);

      // Subsequent normal frame at (-40.9, -101.3) must keep KampusDagoInnerCullZone & Unikommart interior culled
      courtyard.update(
        0.016,
        2000,
        1.0,
        true,
        [false, false, false, false],
        0,
        { x: -40.9, groundY: 1.26, z: -101.3, isRagdoll: false, inVehicle: false },
        100
      );
      expect(kampusInner!.visible).toBe(false);

      const unikommartInterior = courtyard.group.getObjectByName('UnikommartInteriorGlbAssets');
      expect(unikommartInterior).toBeTruthy();
      expect(unikommartInterior!.visible).toBe(false);

      courtyard.setForceAllVisibleForWarmup(false, { x: -3.75, z: 10 });
      expect(kampusInner!.visible).toBe(true);
      expect(kampusExterior.visible).toBe(false);
    } finally {
      courtyard.dispose();
    }
  });

  it('preserves excluded materials while merging other untextured colored materials via excludeFromColorMergeMaterials', () => {
    const root = new THREE.Group();
    const paintMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25, metalness: 0.4 });
    const trimMatA = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7, metalness: 0.1 });
    const trimMatB = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7, metalness: 0.1 });
    const trimMatC = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7, metalness: 0.1 });

    const paintMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), paintMat);
    const mA = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), trimMatA);
    const mB = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), trimMatB);
    const mC = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), trimMatC);
    root.add(paintMesh, mA, mB, mC);

    const batch = batchStaticMeshes(root, {
      includeNamedMeshes: true,
      minBucketSize: 1,
      mergeByColor: true,
      excludeFromColorMergeMaterials: new Set<THREE.Material>([paintMat]),
    });

    try {
      // 1 batch for preserved paintMat + 1 color-merged batch for the 3 trim materials = 2 total batches
      expect(batch.batchCount).toBe(2);
      expect(batch.colorGroupCount).toBe(1);
      const preservedBatch = batch.mergedMeshes.find((m) => m.material === paintMat);
      expect(preservedBatch).toBeTruthy();
    } finally {
      batch.dispose();
      paintMat.dispose();
      trimMatA.dispose();
      trimMatB.dispose();
      trimMatC.dispose();
    }
  });

  it('exposes setQuality on StreetPropsHandle without throwing across LOW and HIGH transitions', async () => {
    const handle = buildDipatiUkurStreetProps({ groundY: 1.26, shiftX: DIPATI_UKUR_SHIFT_X });
    await handle.ready;
    expect(() => handle.setQuality('LOW')).not.toThrow();
    expect(() => handle.setQuality('MEDIUM')).not.toThrow();
    expect(() => handle.setQuality('HIGH')).not.toThrow();
    handle.dispose();
  });

  it('keeps BandungCityMapBuilder tree canopy polygon count low and scales instances on LOW quality', () => {
    const cityMap = buildBandungCityMap();
    try {
      const crowns = cityMap.group.getObjectByName('BandungRoadsideTreeCrowns') as THREE.InstancedMesh | undefined;
      const planters = cityMap.group.getObjectByName('BandungRoadsideTreePlanters') as THREE.InstancedMesh | undefined;
      expect(crowns).toBeInstanceOf(THREE.InstancedMesh);
      expect(planters).toBeInstanceOf(THREE.InstancedMesh);

      const posAttr = crowns!.geometry.getAttribute('position');
      const trisPerTree = crowns!.geometry.index
        ? crowns!.geometry.index.count / 3
        : posAttr.count / 3;
      const fullCount = crowns!.count;
      expect(crowns!.material).toMatchObject({
        map: expect.any(THREE.Texture),
        side: THREE.DoubleSide,
        alphaTest: 0.32,
        transparent: false,
      });
      expect(trisPerTree).toBeLessThanOrEqual(36);
      expect(trisPerTree * fullCount).toBeLessThan(40_000);

      cityMap.applyQuality('LOW');
      expect(crowns!.count).toBeLessThan(fullCount);
      expect(crowns!.count).toBeGreaterThanOrEqual(120);
      expect(planters!.visible).toBe(false);
      expect(crowns!.castShadow).toBe(false);

      cityMap.applyQuality('HIGH');
      expect(crowns!.count).toBe(fullCount);
      expect(planters!.visible).toBe(true);
      expect(crowns!.castShadow).toBe(true);
    } finally {
      cityMap.dispose();
    }
  });

  it('caps simultaneous visible rigged NPCs on LOW at Unikommart/Miracle (-45.2, -14.1) and culls far corridor zones', () => {
    const scene = new THREE.Scene();
    const courtyard = buildLabCourtyard(scene, { loadExternalModels: false });
    try {
      const livingWorld = courtyard.group.getObjectByName('CourtyardLivingWorld');
      expect(livingWorld).toBeTruthy();

      const countVisibleNpcs = (): number => {
        let count = 0;
        for (const child of livingWorld!.children) {
          if (child.name.startsWith('Npc') && !child.name.startsWith('NpcKucing') && child.visible) {
            count += 1;
          }
        }
        return count;
      };

      courtyard.applyQuality('LOW');
      // Step several frames so staggered zone wake-up settles for nearby zones
      for (let f = 0; f < 10; f += 1) {
        courtyard.update(
          0.016,
          1000 + f * 0.016,
          1.0,
          true,
          [false, false, false, false],
          0,
          { x: -45.2, groundY: 1.26, z: -14.1, isRagdoll: false, inVehicle: false },
          100
        );
      }

      const visibleNpcsLow = countVisibleNpcs();
      expect(visibleNpcsLow).toBeGreaterThanOrEqual(1);
      expect(visibleNpcsLow).toBeLessThanOrEqual(6);

      // Far corridor zones (> 60m away from z=-14.1) must stay culled on LOW
      const richeeseZone = courtyard.group.getObjectByName('RicheeseFactoryBatch-0')?.parent;
      const tomoroZone = courtyard.group.getObjectByName('TomoroCoffeeBatch-0')?.parent;
      const betuahOppZone = courtyard.group.getObjectByName('BetuahOppositeEstateBatch-0')?.parent;
      const unikomZone = courtyard.group.getObjectByName('UnikomBuildingsBatch-0')?.parent;
      expect(richeeseZone?.visible).toBe(false);
      expect(tomoroZone?.visible).toBe(false);
      expect(betuahOppZone?.visible).toBe(false);
      expect(unikomZone?.visible).toBe(true);

      // Switching to HIGH restores full nearby NPC crowd (> 6 at Unikommart/Miracle)
      courtyard.applyQuality('HIGH');
      courtyard.update(
        0.016,
        1010,
        1.0,
        true,
        [false, false, false, false],
        0,
        { x: -45.2, groundY: 1.26, z: -14.1, isRagdoll: false, inVehicle: false },
        100
      );
      expect(countVisibleNpcs()).toBeGreaterThan(6);
    } finally {
      courtyard.dispose();
    }
  });

  it('frustum-culls Bandung building chunks behind the camera after distance culling', () => {
    const cityMap = buildBandungCityMap();
    try {
      cityMap.updateDistanceCulling({ x: -41.5, z: -80 }, 120, 'HIGH');
      const camera = new THREE.PerspectiveCamera(70, 1.6, 0.1, 400);
      camera.position.set(-41.5, 2.8, -80);
      camera.lookAt(-41.5, 2.8, -140);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      cityMap.updateViewCulling(camera);

      let chunks = 0;
      let visible = 0;
      cityMap.group.traverse((obj) => {
        if (!obj.name.startsWith('BandungBuildingChunk_')) return;
        chunks += 1;
        if (obj.visible) visible += 1;
      });
      expect(chunks).toBeGreaterThan(4);
      expect(visible).toBeGreaterThan(0);
      expect(visible).toBeLessThan(chunks);
    } finally {
      cityMap.dispose();
    }
  });

  it('keeps street buildings in front of the camera visible on the first look and after a turn', { timeout: 20000 }, () => {
    const scene = new THREE.Scene();
    const courtyard = buildLabCourtyard(scene, { loadExternalModels: false });
    try {
      courtyard.applyQuality('HIGH');
      const camera = new THREE.PerspectiveCamera(70, 1.6, 0.1, 400);
      const player = { x: -41.5, groundY: 1.26, z: -80, isRagdoll: false, inVehicle: false };

      const look = (lookZ: number, nowMs: number) => {
        camera.position.set(player.x, 2.8, player.z);
        camera.lookAt(player.x, 2.8, lookZ);
        camera.updateMatrixWorld(true);
        camera.updateProjectionMatrix();
        courtyard.update(
          0.016,
          nowMs,
          1.0,
          true,
          [false, false, false, false],
          0,
          player,
          120,
          undefined,
          camera
        );
      };

      look(-140, 1000);

      const unikomZone = courtyard.group.getObjectByName('UnikomBuildingsBatch-0')?.parent;
      expect(unikomZone).toBeTruthy();
      expect(unikomZone!.visible).toBe(true);

      let frontChunks = 0;
      courtyard.group.traverse((obj) => {
        if (obj.name.startsWith('BandungBuildingChunk_') && obj.visible) frontChunks += 1;
      });
      expect(frontChunks).toBeGreaterThan(0);

      look(-20, 1016);
      look(-140, 1032);
      expect(unikomZone!.visible).toBe(true);

      let turnedChunks = 0;
      courtyard.group.traverse((obj) => {
        if (obj.name.startsWith('BandungBuildingChunk_') && obj.visible) turnedChunks += 1;
      });
      expect(turnedChunks).toBeGreaterThan(0);
    } finally {
      courtyard.dispose();
    }
  });
});
