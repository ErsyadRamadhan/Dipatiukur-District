import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { JUANDA_GAPURA_LAYOUT } from './BandungRoadNetwork';

// Match the silhouette and clear openings of the Blender mesh while it loads
// and from the far side of the junction. Both meshes use the same local origin.
function gateSilhouette() {
  const shape = new THREE.Shape();
  shape.moveTo(-10.5, 0);
  for (const [x, y] of [
    [-10.5, 3.23], [-8.28, 3.23], [-8.28, 8.28], [-4.47, 9.05], [-4.47, 9.41],
    [-3.22, 9.41], [-3.22, 9.05], [0, 8.42], [3.22, 9.05], [3.22, 9.41],
    [4.47, 9.41], [4.47, 9.05], [8.28, 8.28],
  ]) shape.lineTo(x, y);
  shape.lineTo(8.28, 3.23);
  shape.lineTo(10.5, 3.23);
  shape.lineTo(10.5, 0);
  for (const [right, left, spring, crown, r] of [
    [9.73, 8.28, 2.08, 2.8, .72], [6.96, .475, 5.02, 7.13, 2.1],
    [-.475, -6.96, 5.02, 7.13, 2.1], [-8.28, -9.73, 2.08, 2.8, .72],
  ]) {
    shape.lineTo(right, 0);
    shape.lineTo(right, spring);
    shape.quadraticCurveTo(right, crown, right - r, crown);
    shape.lineTo(left + r, crown);
    shape.quadraticCurveTo(left, crown, left, spring);
    shape.lineTo(left, 0);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: false, curveSegments: 6 });
  geo.translate(0, 0, -.6);
  return geo;
}

export function createJuandaGate(plaster: THREE.MeshStandardMaterial) {
  const group = new THREE.Group();
  group.name = 'GapuraJlDagoTwinArch';
  group.scale.setScalar(JUANDA_GAPURA_LAYOUT.scale);
  const far = gateSilhouette();
  const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(far, plaster);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);

  let near: typeof mesh | undefined;
  let requested = false;
  let disposed = false;
  let close = false;
  function selectGeometry() {
    const chosen = close ? near : undefined;
    mesh.geometry = chosen?.geometry ?? far;
    mesh.material = chosen?.material ?? plaster;
  }
  function updateDistance(player: { x: number; z: number }) {
    const d2 = (player.x - group.position.x) ** 2 + (player.z - group.position.z) ** 2;
    close = d2 < (close ? 105 : 95) ** 2;
    selectGeometry();
    if (requested || disposed || d2 > 145 ** 2 || typeof WebGL2RenderingContext === 'undefined') return;
    requested = true;
    new GLTFLoader().load(import.meta.env.BASE_URL + 'models/street/du/Gapura-Djuanda.glb', ({ scene }) => {
      // scripts/export-gapura.py emits one untransformed vertex-colour primitive.
      const detail = scene.children[0] as typeof mesh;
      if (disposed) {
        detail.material.dispose();
        detail.geometry.dispose();
        return;
      }
      near = detail;
      near.material.roughness = .84;
      near.material.metalness = .04;
      selectGeometry();
    }, undefined, error => console.warn('Gapura Djuanda GLB', error));
  }
  function dispose() {
    disposed = true;
    near?.geometry.dispose();
    near?.material.dispose();
    far.dispose();
  }
  return { group, updateDistance, dispose };
}
