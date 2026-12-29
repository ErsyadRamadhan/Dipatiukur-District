import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  ViewCuller,
  aabbIntersectsFrustum,
  isAabbOccluded,
  makeBuildingOccluder,
  OccluderGrid,
  rayAabbDistance,
  type CullAabb,
  type ViewCullTarget,
} from './viewCulling';

function box(minX: number, minZ: number, maxX: number, maxZ: number, height = 10): CullAabb {
  return { minX, maxX, minZ, maxZ, minY: 0, maxY: height };
}

describe('viewCulling', () => {
  it('keeps distant cars in the camera view until the entire car fades into fog', () => {
    const culler = new ViewCuller();
    const camera = new THREE.PerspectiveCamera(70, 2, .1, 300);
    camera.position.set(10, 0, 0);
    camera.lookAt(20, 0, 0);
    culler.update(camera, []);
    expect(culler.sphereInView(new THREE.Vector3(150, 0, 90), 3, 148)).toBe(true);
    expect(culler.sphereInView(new THREE.Vector3(160, 0, 0), 3, 148)).toBe(true);
    expect(culler.sphereInView(new THREE.Vector3(162, 0, 0), 3, 148)).toBe(false);
    expect(culler.sphereInView(new THREE.Vector3(-100, 0, 0), 3, 148)).toBe(false);
  });

  it('hits a building AABB with a camera ray and misses a ray beside it', () => {
    const wall = box(-4, 8, 4, 12, 9);
    expect(rayAabbDistance(0, 1.6, 0, 0, 0, 10, wall)).toBeGreaterThan(0.7);
    expect(rayAabbDistance(0, 1.6, 0, 10, 0, 0, wall)).toBeNull();
  });

  it('frustum-culls a chunk behind the camera and keeps a chunk in front', () => {
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 200);
    camera.position.set(0, 1.6, 0);
    camera.lookAt(0, 1.6, -20);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const proj = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(proj);

    expect(aabbIntersectsFrustum(box(-6, -30, 6, -18), frustum)).toBe(true);
    expect(aabbIntersectsFrustum(box(-6, 18, 6, 30), frustum)).toBe(false);
  });

  it('occlusion-culls a far block fully hidden by a nearer facade', () => {
    const grid = new OccluderGrid();
    const wall = makeBuildingOccluder(0, -18, 28, 10, 0, 14, 0);
    grid.setOccluders([wall]);
    const hidden = box(-5, -42, 5, -34, 8);
    const camera = new THREE.Vector3(0, 1.6, 0);
    expect(isAabbOccluded(camera, hidden, grid, [])).toBe(true);

    const beside = box(36, -42, 48, -34, 8);
    expect(isAabbOccluded(camera, beside, grid, [])).toBe(false);
  });

  it('never occlusion-culls geometry next to the camera', () => {
    const grid = new OccluderGrid();
    grid.setOccluders([makeBuildingOccluder(0, -8, 20, 8, 0, 12, 0)]);
    const near = box(-4, -16, 4, -12, 8);
    expect(isAabbOccluded(new THREE.Vector3(0, 1.6, 0), near, grid, [], 20)).toBe(false);
  });

  it('does not occlusion-cull a large street chunk just because some sample rays hit buildings', () => {
    const grid = new OccluderGrid();
    grid.setOccluders([
      makeBuildingOccluder(-8, -18, 10, 8, 0, 12, 0),
      makeBuildingOccluder(10, -22, 10, 8, 0, 12, 0),
    ]);
    const chunk = box(-140, -160, 140, 20, 18);
    expect(isAabbOccluded(new THREE.Vector3(0, 1.6, 0), chunk, grid, [])).toBe(false);
  });

  it('keeps a target visible when two separate facades each block only some samples', () => {
    const grid = new OccluderGrid();
    grid.setOccluders([
      makeBuildingOccluder(-10, -18, 8, 8, 0, 14, 0),
      makeBuildingOccluder(10, -18, 8, 8, 0, 14, 0),
    ]);
    const gapTarget = box(-4, -42, 4, -34, 8);
    expect(isAabbOccluded(new THREE.Vector3(0, 1.6, 0), gapTarget, grid, [])).toBe(false);
  });

  it('hides out-of-view and occluded targets without reviving distance-culled ones', () => {
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 200);
    camera.position.set(0, 1.6, 0);
    camera.lookAt(0, 1.6, -30);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();

    const front = new THREE.Object3D();
    const behind = new THREE.Object3D();
    const far = new THREE.Object3D();
    far.visible = false;
    const hidden = new THREE.Object3D();

    const targets: ViewCullTarget[] = [
      { object: front, aabb: box(-5, -28, 5, -20, 8), occlude: false },
      { object: behind, aabb: box(-5, 18, 5, 28, 8), occlude: false },
      { object: far, aabb: box(-5, -80, 5, -70, 8), occlude: false },
      { object: hidden, aabb: box(-5, -50, 5, -42, 8), occlude: true },
    ];

    const culler = new ViewCuller();
    culler.setOccluders([makeBuildingOccluder(0, -34, 30, 10, 0, 16, 0)]);
    const stats = culler.update(camera, targets);

    expect(front.visible).toBe(true);
    expect(behind.visible).toBe(false);
    expect(far.visible).toBe(false);
    expect(hidden.visible).toBe(false);
    expect(stats.frustumCulled).toBeGreaterThanOrEqual(1);
    expect(stats.occlusionCulled).toBeGreaterThanOrEqual(1);
  });

  it('shows a previously frustum-hidden target as soon as the camera turns toward it', () => {
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 200);
    camera.position.set(0, 1.6, 0);
    camera.lookAt(0, 1.6, 30);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();

    const street = new THREE.Object3D();
    const targets: ViewCullTarget[] = [
      { object: street, aabb: box(-8, -36, 8, -18, 10), occlude: false },
    ];
    const culler = new ViewCuller();
    culler.update(camera, targets);
    expect(street.visible).toBe(false);

    street.visible = true;
    camera.lookAt(0, 1.6, -30);
    camera.updateMatrixWorld();
    culler.update(camera, targets);
    expect(street.visible).toBe(true);
  });
});
