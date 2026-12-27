import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BANDUNG_ROAD_SEGMENTS } from './BandungRoadNetwork';
import { applyBandungElevationToObject, getBandungElevationDeltaY } from './bandungElevationProfile';

import { getDipatiUkurStorefrontLots, sekeloaWest } from './dipatiUkurStorefrontLayout';
import { batchStaticMeshes } from './scenePerfUtils';

export function buildDipatiUkurStorefronts(groundY: number) {
  const group = new THREE.Group();
  group.name = 'Dipati Ukur storefronts';
  const loader = new GLTFLoader();

  let disposed = false;
  const disposeBatches: Array<() => void> = [];

  const release = (object: THREE.Object3D) => {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    object.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      geometries.add(node.geometry);
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        materials.add(material);
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) textures.add(value);
        }
      }
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    textures.forEach((texture) => texture.dispose());
  };

  for (const { name, width, x, z, yaw } of getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS)) {
    const lot = new THREE.Group();
    lot.name = name;
    const followGrade = sekeloaWest.some(([id]) => id === name);
    lot.position.set(x, groundY + (followGrade ? 0 : getBandungElevationDeltaY(x, z)), z);
    lot.rotation.y = yaw;
    group.add(lot);
    if (typeof window === 'undefined' || import.meta.env.MODE === 'test') continue;

    loader.load(
      `${import.meta.env.BASE_URL}models/street/du/${name}.glb`,
      ({ scene }) => {
        if (disposed) {
          release(scene);
          return;
        }
        const bounds = new THREE.Box3().setFromObject(scene);
        if (bounds.isEmpty()) {
          release(scene);
          return;
        }
        if (name === 'SPBU-Sekeloa') {
          // Forecourt slab spans X ±11, Z -31..7. Tree crowns overhang the lot.
          scene.position.z = -7;
        } else {
          const scale = width / (bounds.max.x - bounds.min.x);
          scene.scale.x = scale;
          scene.position.x = -(bounds.min.x + bounds.max.x) * scale / 2;
          scene.position.z = -bounds.max.z;
        }
        lot.add(scene);
        if (followGrade) applyBandungElevationToObject(lot);
        scene.traverse((object) => {
          if (object instanceof THREE.Mesh) object.receiveShadow = true;
        });
        const batch = batchStaticMeshes(scene, {
          includeNamedMeshes: true,
          mergeByColor: true,
          reversible: true,
        });
        disposeBatches.push(() => {
          batch.unbatch?.();
          batch.dispose();
          release(scene);
        });
      },
      undefined,
      (error) => { if (!disposed) console.warn(`Unable to load ${name}`, error); },
    );
  }

  return {
    group,
    updateVisibility(player: { x: number; z: number }, radius: number) {
      for (const lot of group.children) {
        lot.visible = Math.hypot(lot.position.x - player.x, lot.position.z - player.z) <= radius + 22;
      }
    },
    dispose() {
      disposed = true;
      disposeBatches.forEach((disposeBatch) => disposeBatch());
      group.removeFromParent();
      group.clear();
    },
  };
}
