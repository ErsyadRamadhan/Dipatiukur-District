import { it, expect } from 'vitest';
import * as THREE from 'three';
import { buildBandungCityMap } from './BandungCityMapBuilder';

it('limits submitted city geometry near the Juanda approach', { timeout: 15000 }, () => {
  const city = buildBandungCityMap();
  try {
    const camera = new THREE.PerspectiveCamera(70, 1920 / 993, .04, 720);
    camera.position.set(-73.3, 2.8, -533.3);
    const frustum = new THREE.Frustum();
    const projection = new THREE.Matrix4();
    city.group.updateMatrixWorld(true);
    for (const heading of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      camera.rotation.y = heading;
      camera.updateMatrixWorld(true);
      city.updateDistanceCulling(camera.position, 130, 'HIGH');
      city.updateViewCulling(camera, 130 * 1.48);
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      let triangles = 0;
      let drawables = 0;
      city.group.traverseVisible(object => {
        if (!(object instanceof THREE.Mesh) || (object.frustumCulled && !frustum.intersectsObject(object))) return;
        const geometry = object.geometry;
        const count = (geometry.index?.count ?? geometry.attributes.position.count) / 3 *
          (object instanceof THREE.InstancedMesh ? object.count : 1);
        triangles += count;
        if (count > 0) drawables += 1;
      });
      expect(triangles).toBeGreaterThan(0);
      expect(triangles).toBeLessThan(220_000);
      expect(drawables).toBeLessThan(120);
    }
  } finally {
    city.dispose();
  }
});
