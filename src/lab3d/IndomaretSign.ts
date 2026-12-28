import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export async function loadIndomaretSign(x: number, y: number, z: number, yaw: number) {
  try {
    const { scene } = await new GLTFLoader().loadAsync(
      import.meta.env.BASE_URL + 'models/street/du/Indomaret-Sign.glb'
    );
    // Keep meshes directly accessible to the street batchers.
    const placement = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    for (const mesh of scene.children) mesh.applyMatrix4(placement);
    return scene;
  } catch (error) {
    console.warn('Indomaret sign unavailable', error);
  }
}

// DU95 has the old pole baked into two indexed facade batches.
export function removeDu95Pole(scene: THREE.Group) {
  for (const mesh of scene.children) {
    if (!(mesh instanceof THREE.Mesh) || !/^Indomaret-(Matte|Satin)$/.test(mesh.name)) continue;
    const geometry = mesh.geometry as THREE.BufferGeometry;
    const index = geometry.index;
    if (!index) continue;
    const p = geometry.getAttribute('position');
    const onPole = (i: number) => p.getX(i) >= 7.39 && p.getX(i) <= 7.66 && p.getZ(i) > 9.27;
    const keep = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      if (!(onPole(a) && onPole(b) && onPole(c))) keep.push(a, b, c);
    }
    geometry.setIndex(keep);
  }
}
