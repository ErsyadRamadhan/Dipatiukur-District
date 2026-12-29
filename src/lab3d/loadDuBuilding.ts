import * as THREE from 'three';
import { loadIndomaretSign, removeDu95Pole } from './IndomaretSign';
import type { StreetSurfaceDetail } from './DagoSurfaceDetail';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface BuildingResources {
  streetDetail?: StreetSurfaceDetail;
  disposed: () => boolean;
  trackGeo: (geometry: THREE.BufferGeometry) => void;
  trackMat: (material: THREE.Material) => void;
  trackTex: (texture: THREE.Texture) => void;
}

// scripts/du_blender.py exports one mesh per finish plus packed sign artwork.
export async function loadDuBuilding(
  building: THREE.Group,
  filename: string,
  resources: BuildingResources
) {
  const url = import.meta.env.BASE_URL + 'models/street/du/' + filename;
  const { scene } = await new GLTFLoader().loadAsync(url);
  if (filename === 'Indomaret-DU95.glb' && !resources.disposed()) {
    const sign = await loadIndomaretSign(7.52, 0, 9.42, -Math.PI / 2);
    if (sign) {
      removeDu95Pole(scene);
      scene.add(sign);
    }
  }
  const disposed = resources.disposed();
  const textures = new Set<THREE.Texture>();
  scene.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const material = mesh.material as THREE.MeshStandardMaterial;
    for (const map of [material.map, material.normalMap, material.aoMap, material.roughnessMap,
      material.metalnessMap, material.emissiveMap]) {
      if (map) textures.add(map);
    }
    if (disposed) {
      mesh.geometry.dispose();
      material.dispose();
      return;
    }
    resources.trackGeo(mesh.geometry);
    resources.trackMat(material);
    mesh.castShadow = mesh.name.endsWith('-Matte') || mesh.name.endsWith('-Satin') ||
      mesh.name.endsWith('-Wall') || mesh.name.endsWith('-Wood');
    // Wood and satin trim keep their authored finish, without the glass rim.
    const glass = mesh.name.endsWith('-Glass');
    if (glass || mesh.name.endsWith('-Matte') || mesh.name.endsWith('-Wall')) {
      resources.streetDetail?.apply(material, glass);
    }
    mesh.receiveShadow = !material.transparent;
    if (material.transparent) mesh.renderOrder = 2;
  });
  for (const texture of textures) {
    if (disposed) texture.dispose();
    else resources.trackTex(texture);
  }
  if (!disposed) {
    building.clear().add(scene);
    building.updateWorldMatrix(true, true);
  }
}
