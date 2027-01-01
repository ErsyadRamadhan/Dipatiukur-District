import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { buildBandungRoadSurfaces } from './bandungRoadSurfaces';
import { buildCampusPaving } from './dipatiUkurPaving';
import { DIPATI_UKUR_SHIFT_X } from './labLayout';
import { applyBandungElevationToObject } from './bandungElevationProfile';

const SURFACE_CELL_METERS = 192;

// Assign whole triangles to cells so UVs, normals and road seams stay intact.
export function partitionSurface(geometry: THREE.BufferGeometry): THREE.BufferGeometry[] {
  if (geometry.index) return [geometry];
  const position = geometry.getAttribute('position');
  const cells = new Map<string, number[]>();
  for (let i = 0; i < position.count; i += 3) {
    const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
    const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
    const key = Math.floor(x / SURFACE_CELL_METERS) + ',' + Math.floor(z / SURFACE_CELL_METERS);
    let triangles = cells.get(key);
    if (!triangles) {
      triangles = [];
      cells.set(key, triangles);
    }
    triangles.push(i);
  }
  if (cells.size <= 1) return [geometry];

  const surfaces: THREE.BufferGeometry[] = [];
  for (const triangles of cells.values()) {
    const surface = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      const stride = attribute.itemSize;
      const data = new Float32Array(triangles.length * 3 * stride);
      let offset = 0;
      for (const triangle of triangles) {
        const first = triangle * stride;
        for (let j = first; j < first + 3 * stride; j += 1) {
          data[offset++] = attribute.array[j];
        }
      }
      surface.setAttribute(name, new THREE.BufferAttribute(data, stride, attribute.normalized));
    }
    surfaces.push(surface);
  }
  geometry.dispose();
  return surfaces;
}

// An offline build already has the campus strip in its own corridor. A failed
// download in the game needs both strips. This path needs no network or canvas.
function fallbackRoads(includeCampus: boolean) {
  const scene = new THREE.Group();
  const layers = buildBandungRoadSurfaces();
  if (includeCampus) {
    for (const layer of buildCampusPaving()) {
      layer.geometry.translate(DIPATI_UKUR_SHIFT_X, 0, 0);
      layers.push(layer);
    }
  }
  for (const { name, geometry, color } of layers) {
    const material = new THREE.MeshStandardMaterial({ color, roughness: .94, side: THREE.DoubleSide });
    const parts = geometry.getAttribute('position').count > 25000 ? partitionSurface(geometry) : [geometry];
    for (const part of parts) {
      const mesh = new THREE.Mesh(part, material);
      mesh.name = name;
      scene.add(mesh);
    }
  }
  applyBandungElevationToObject(scene);
  return scene;
}

function release(scene: THREE.Group) {
  scene.removeFromParent();
  const materials = new Set<THREE.MeshStandardMaterial>();
  const textures = new Set<THREE.Texture>();
  scene.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material);
  });
  for (const material of materials) {
    if (material.map) textures.add(material.map);
    material.dispose();
  }
  for (const texture of textures) {
    texture.dispose();
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close();
  }
}

export function attachBandungRoads(parent: THREE.Group, external: boolean) {
  const group = new THREE.Group();
  group.name = 'BandungRoadTiles';
  parent.add(group);
  let current: THREE.Group | undefined;
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finishWaiting: (() => void) | undefined;
  const tiles: { mesh: THREE.Mesh; bounds: THREE.Box3 }[] = [];

  function install(scene: THREE.Group) {
    if (disposed) {
      release(scene);
      return;
    }
    // Compute bounds in the city's frame before parenting (also handles any
    // node transforms introduced by the glTF compressor).
    scene.updateMatrixWorld(true);
    if (current) release(current);
    tiles.length = 0;
    scene.traverse(mesh => {
      mesh.matrixAutoUpdate = false;
      if (!(mesh instanceof THREE.Mesh)) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const bounds = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
      tiles.push({ mesh, bounds });
      mesh.receiveShadow = true;
      if (mesh.material.map) mesh.material.map.anisotropy = 4;
    });
    group.add(scene);
    current = scene;
    group.updateMatrixWorld(true);
  }

  // Keep the loading screen bounded on weak connections. A late success
  // atomically replaces the temporary surfaces and releases their resources.
  function useFallback() {
    if (!disposed && !current) install(fallbackRoads(external));
  }
  async function load() {
    if (!external) return useFallback();
    try {
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const { scene } = await loader.loadAsync(import.meta.env.BASE_URL + 'models/street/du/Bandung-Streets.glb');
      const surface = scene.getObjectByProperty('isMesh', true) as THREE.Mesh | undefined;
      if (!(surface?.material instanceof THREE.MeshStandardMaterial) || !surface.material.map) {
        release(scene);
        throw new Error('Missing street geometry or surface atlas');
      }
      install(scene);
    } catch (error) {
      if (!disposed) console.warn('Bandung streets: using local surfaces', error);
      useFallback();
    } finally {
      clearTimeout(timer);
    }
  }
  const ready = external ? Promise.race([
    load(),
    new Promise<void>(resolve => {
      finishWaiting = resolve;
      timer = setTimeout(() => { useFallback(); resolve(); }, 9000);
    }),
  ]) : load();

  return {
    ready,
    showAll() {
      for (const { mesh } of tiles) mesh.visible = true;
    },
    cull(frustum: THREE.Frustum, localToView: THREE.Matrix4, fogFar: number) {
      const v = localToView.elements;
      for (const { mesh, bounds: b } of tiles) {
        // Linear fog uses view-space depth. Keep the tile if its nearest
        // corner could still be visible, even on the edge of a wide FOV.
        const closestZ = v[2] * (v[2] < 0 ? b.min.x : b.max.x) +
          v[6] * (v[6] < 0 ? b.min.y : b.max.y) +
          v[10] * (v[10] < 0 ? b.min.z : b.max.z) + v[14];
        mesh.visible = closestZ >= -fogFar - 10 && frustum.intersectsBox(b);
      }
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      finishWaiting?.();
      finishWaiting = undefined;
      if (current) release(current);
      current = undefined;
      tiles.length = 0;
      group.removeFromParent();
    },
  };
}
