import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadIndomaretSign } from './IndomaretSign';
import { fitFrontage, frontageJoints } from './frontageJoints';
import { BANDUNG_ROAD_SEGMENTS } from './BandungRoadNetwork';
import { applyBandungElevationToObject } from './bandungElevationProfile';

import { frontageEdges, getDipatiUkurStorefrontLots } from './dipatiUkurStorefrontLayout';
import { sekeloaDrivewayAcrossRanges, SPBU_SEKELOA_RISE_M } from './fuelStations';
import type { StreetSurfaceDetail } from './DagoSurfaceDetail';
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

function addSekeloaForecourtSkirt(lot: THREE.Group) {
  const rise = SPBU_SEKELOA_RISE_M;
  const bottom = -rise - 0.08;
  const top = 0.01;
  const height = top - bottom;
  const centerY = (top + bottom) * 0.5;
  const half = 11.08;
  const rear = -38.1;
  const front = 0.12;
  const thick = 0.22;
  const mat = new THREE.MeshStandardMaterial({ color: 0x8f8b84, roughness: 0.94, metalness: 0.02 });
  const skirt = new THREE.Group();
  skirt.name = 'SpbuSekeloaSkirt';
  const addWall = (w: number, d: number, x: number, z: number) => {
    if (w < 0.08 || d < 0.08) return;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), mat);
    mesh.position.set(x, centerY, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    skirt.add(mesh);
  };
  addWall(thick, front - rear, -half, (front + rear) * 0.5);
  addWall(thick, front - rear, half, (front + rear) * 0.5);
  addWall(half * 2 + thick, thick, 0, rear);
  const gaps = sekeloaDrivewayAcrossRanges().sort((a, b) => a[0] - b[0]);
  let cursor = -half;
  for (const [gap0, gap1] of gaps) {
    const start = Math.max(-half, gap0);
    const end = Math.min(half, gap1);
    if (start > cursor + 0.08) addWall(start - cursor, thick, (cursor + start) * 0.5, front);
    cursor = Math.max(cursor, end);
  }
  if (half > cursor + 0.08) addWall(half - cursor, thick, (cursor + half) * 0.5, front);
  lot.add(skirt);
}

function tuneSurface(material: THREE.Material) {
  if (!(material instanceof THREE.MeshStandardMaterial) || material.map ||
      material.roughnessMap || material.metalnessMap) return;
  const factors = surfaces.get(material.name);
  if (factors) {
    [material.roughness, material.metalness] = factors;
    return;
  }
  // The older DU palette exports all finishes at 0.48. Only promote
  // light, low-saturation paint. Keep colored trim and dark windows smooth.
  if (/^(DU )?[0-9a-f]{6}$/i.test(material.name) && Math.abs(material.roughness - 0.48) < 0.01) {
    const { r, g, b } = material.color;
    const light = Math.max(r, g, b);
    if (light > 0.21 && Math.min(r, g, b) > light * 0.52) material.roughness = 0.81;
  }
}

// Patch the finished batches, otherwise a custom shader would prevent
// the storefronts from sharing materials and merging their draw calls.
export function applyStorefrontDetail(scene: THREE.Object3D, detail: StreetSurfaceDetail) {
  scene.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const mat = object.material;
    if (!(mat instanceof THREE.MeshStandardMaterial)) return;
    const merged = object.geometry.hasAttribute('rmAttr');
    if (merged || (mat.roughness >= 0.6 && mat.metalness < 0.3)) detail.apply(mat, false);
    else if (mat.roughness < 0.25) detail.apply(mat, true);
  });
}

function fitShopApron(scene: THREE.Group, name: string, front: number) {
  if (!name.endsWith('-DU') || /Gang-|Gerobak-|Alfamart-|Fotokopi-Gugum|Sambal-Lalap/.test(name)) return;
  const slabs = scene.children.filter((obj): obj is THREE.Mesh =>
    obj instanceof THREE.Mesh && obj.name.startsWith('box') && obj.position.y <= 0 &&
    obj.scale.x > 1 && obj.scale.y < .5 && obj.scale.z > .5 &&
    Math.abs(obj.position.y + obj.scale.y / 2) < .035 &&
    obj.position.z + obj.scale.z / 2 >= front - 1);
  if (!slabs.length) return;
  // Move the shop, keeping the outer edge of the concrete flush with the sidewalk.
  const advance = Math.min(.75, Math.max(0, Math.max(...slabs.map(s => s.scale.z)) - 1.55));
  scene.position.z += advance;
  // Keep recessed gutter strips behind the sidewalk boundary too.
  for (const strip of scene.children) {
    if (strip.name.startsWith('box') && strip.position.y < 0 && strip.scale.x > 1 &&
        strip.position.y + strip.scale.y / 2 < -.035 && strip.scale.z < 1) {
      strip.position.z -= advance;
    }
  }
  const cement = new THREE.MeshStandardMaterial({color: 0xa7a8a6, roughness: .92});
  for (const slab of slabs) {
    const back = slab.position.z - slab.scale.z / 2;
    const depth = front - advance - back;
    if (depth <= 0) {
      slab.visible = false;
      continue;
    }
    slab.scale.z = depth;
    slab.position.z = back + depth / 2;
    slab.position.y = .012 - slab.scale.y / 2;
    slab.material = cement;
  }
}

export function buildDipatiUkurStorefronts(groundY: number, detail?: StreetSurfaceDetail) {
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

  const fronts = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS);
  const joints = frontageJoints(fronts);
  for (const front of fronts) {
    const { name, width, x, z, yaw } = front;
    const lot = new THREE.Group();
    lot.name = name;
    lot.position.set(x, name === 'SPBU-Sekeloa' ? groundY + SPBU_SEKELOA_RISE_M : groundY, z);
    lot.rotation.y = yaw;
    group.add(lot);
    if (typeof window === 'undefined' || import.meta.env.MODE === 'test') continue;

    const version = name === 'SPBU-Sekeloa' ? '?v=plaster-1' : '';
    loader.load(
      `${import.meta.env.BASE_URL}models/street/du/${name}.glb${version}`,
      async ({ scene }) => {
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
        } else if (name !== 'Rumah-Sekeloa-DU') {
          // The house is already metric at the pavement edge. Its trees overhang the street.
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
          fitShopApron(scene, name, bounds.max.z);
        }
        if (name === 'Indomaret-Gang-Cabang-DU') {
          const sign = await loadIndomaretSign(3.3, 0, 2.92, Math.PI);
          if (sign) {
            for (const child of [...scene.children]) {
              if (['rod', 'box227', 'Grafis_7652a8ae001'].includes(child.name)) {
                child.removeFromParent();
                if (child instanceof THREE.Mesh) child.geometry.dispose();
              }
            }
            scene.add(sign);
          }
          if (disposed) { release(scene); return; }
        }
        lot.add(scene);
        if (name === 'SPBU-Sekeloa') {
          addSekeloaForecourtSkirt(lot);
          disposeBatches.push(() => {
            const skirt = lot.getObjectByName('SpbuSekeloaSkirt');
            const materials = new Set<THREE.Material>();
            skirt?.traverse((object) => {
              if (!(object instanceof THREE.Mesh)) return;
              object.geometry.dispose();
              const material = object.material;
              if (Array.isArray(material)) material.forEach((entry) => materials.add(entry));
              else materials.add(material);
            });
            materials.forEach((material) => material.dispose());
          });
        }
        fitFrontage(lot, front, joints);
        applyBandungElevationToObject(lot);
        scene.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          object.receiveShadow = true;
          if (name === 'Rumah-Sekeloa-DU') object.castShadow = object.name !== 'Rumah-Floor';
          if (Array.isArray(object.material)) object.material.forEach(tuneSurface);
          else tuneSurface(object.material);
        });
        const batch = batchStaticMeshes(scene, {
          includeNamedMeshes: true,
          mergeByColor: true,
          preserveIndices: true,
          reversible: true,
        });
        if (detail) applyStorefrontDetail(scene, detail);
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
