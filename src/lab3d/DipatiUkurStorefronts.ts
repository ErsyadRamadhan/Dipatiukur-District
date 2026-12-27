import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BANDUNG_ROAD_SEGMENTS } from './BandungRoadNetwork';
import { applyBandungElevationToObject } from './bandungElevationProfile';

import { frontageEdges, getDipatiUkurStorefrontLots } from './dipatiUkurStorefrontLayout';
import { batchStaticMeshes } from './scenePerfUtils';

// Palette IDs from the DU Blender exports. Keep graphic textures and custom maps intact.
// The static batch stores these two PBR factors per vertex without extra material passes.
const surfaces = new Map<string, [number, number]>([
  // Plaster and concrete
  ['DU e7e1cc', [0.82, 0]], ['DU ece6d8', [0.8, 0]], ['DU d2cbc0', [0.84, 0]],
  ['DU eee9da', [0.78, 0]], ['DU aeaaa1', [0.86, 0]], ['DU 938577', [0.87, 0]],
  // Aluminium trim, dark slats and enamel
  ['DU b8baba', [0.34, 0.52]], ['DU 949b9b', [0.39, 0.36]],
  ['DU 242626', [0.42, 0.16]], ['DU 282a2a', [0.4, 0.18]], ['DU 19366e', [0.36, 0]],
  // Glazing
  ['DU 44534c', [0.16, 0]], ['DU 4b5b54', [0.16, 0]], ['DU d3e7ec', [0.18, 0]],
]);

function tuneSurface(material: THREE.Material) {
  if (!(material instanceof THREE.MeshStandardMaterial) || material.map ||
      material.roughnessMap || material.metalnessMap) return;
  const factors = surfaces.get(material.name);
  if (factors) [material.roughness, material.metalness] = factors;
}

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
    lot.position.set(x, groundY, z);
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
        } else if (name === 'Ruko-Depan-SPBU') {
          scene.position.z = -6; // Preserve the Blender scale and shop sign offsets.
        } else {
          const edges = frontageEdges[name];
          const [left, right] = edges ?? [bounds.min.x, bounds.max.x];
          if (edges) {
            // These Blender exports use axis-aligned unit boxes for the paving.
            // Clip only the base slabs so adjacent forecourts never fight for depth.
            for (const slab of scene.children) {
              if (!slab.name.startsWith('box') || slab.position.y > 0 || slab.scale.x < 1) continue;
              const start = Math.max(left, slab.position.x - slab.scale.x / 2);
              const end = Math.min(right, slab.position.x + slab.scale.x / 2);
              if (end > start) {
                slab.position.x = (start + end) / 2;
                slab.scale.x = end - start;
              }
            }
          }
          scene.scale.x = width / (right - left);
          scene.position.x = -(left + right) * scene.scale.x / 2;
          scene.position.z = -bounds.max.z;
        }
        lot.add(scene);
        applyBandungElevationToObject(lot);
        scene.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          object.receiveShadow = true;
          if (Array.isArray(object.material)) object.material.forEach(tuneSurface);
          else tuneSurface(object.material);
        });
        const batch = batchStaticMeshes(scene, {
          includeNamedMeshes: true,
          mergeByColor: true,
          preserveIndices: true,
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
