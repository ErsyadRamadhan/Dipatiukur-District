import * as THREE from 'three';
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
  const disposed = resources.disposed();
  scene.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const material = mesh.material as THREE.MeshStandardMaterial;
    if (disposed) {
      mesh.geometry.dispose();
      material.map?.dispose();
      material.dispose();
      return;
    }
    resources.trackGeo(mesh.geometry);
    resources.trackMat(material);
    if (material.map) resources.trackTex(material.map);
    mesh.castShadow = mesh.name.endsWith('-Matte') || mesh.name.endsWith('-Satin');
    if (mesh.castShadow || mesh.name.endsWith('-Glass')) {
      resources.streetDetail?.apply(material, !mesh.name.endsWith('-Matte'));
    }
    mesh.receiveShadow = !material.transparent;
    if (material.transparent) mesh.renderOrder = 2;
  });
  if (!disposed) {
    building.clear().add(scene);
    building.updateWorldMatrix(true, true);
  }
}
