import * as THREE from 'three';
import { expect, it } from 'vitest';
import { createPropCuller } from './roadsidePropCulling';

it('restores roadside transforms and foliage colors after turning and switching quality', () => {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3);
  [60, -60, 300].forEach((z, i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, z));
    mesh.setColorAt(i, new THREE.Color(i, 0, 0));
  });
  const cull = createPropCuller(mesh);
  const eye = new THREE.Vector3();
  const camera = new THREE.PerspectiveCamera(60, 1, 1, 400);
  const view = () => {
    camera.updateMatrixWorld();
    return new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    );
  };
  cull(view(), eye);
  expect(mesh.count).toBe(1);
  expect(mesh.instanceMatrix.array[14]).toBe(-60);
  expect(mesh.instanceColor!.array[0]).toBe(1);
  camera.rotation.y = Math.PI;
  cull(view(), eye);
  expect(mesh.count).toBe(2);
  expect(mesh.instanceColor!.array[3]).toBe(2);
  mesh.castShadow = true;
  cull(view(), eye, 2);
  expect(mesh.count).toBe(2);
  expect(mesh.instanceMatrix.array[30]).toBe(-60);
  cull(null, eye);
  expect(mesh.count).toBe(3);
  expect(mesh.instanceMatrix.array[46]).toBe(300);
});
