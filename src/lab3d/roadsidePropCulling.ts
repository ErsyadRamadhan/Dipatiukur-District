import * as THREE from 'three';

// Keep one draw per prop type. Cells hold the original instance IDs so a turn
// can restore culled props, including the original per-tree foliage colors.
export function createPropCuller(mesh: THREE.InstancedMesh, shadowReach = 92) {
  const matrices = mesh.instanceMatrix.array.slice();
  const colors = mesh.instanceColor?.array.slice();
  const cells = new Map<string, { bounds: THREE.Box3; ids: number[]; visible: boolean }>();
  const matrix = new THREE.Matrix4();
  const box = new THREE.Box3();
  mesh.geometry.computeBoundingBox();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    const key = Math.floor(matrix.elements[12] / 48) + ',' + Math.floor(matrix.elements[14] / 48);
    let cell = cells.get(key);
    if (!cell) {
      cell = { bounds: new THREE.Box3(), ids: [], visible: true };
      cells.set(key, cell);
    }
    cell.bounds.union(box.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix));
    cell.ids.push(i);
  }
  // Keep the original conservative sphere even if the first frame is culled.
  mesh.computeBoundingSphere();
  const fullCount = mesh.count;
  let previousLimit = fullCount;
  return (frustum: THREE.Frustum | null, eye: THREE.Vector3, limit = fullCount) => {
    let changed = previousLimit !== limit;
    previousLimit = limit;
    for (const cell of cells.values()) {
      // Allow for the sun's 38m half-width, camera snap and angled shadows.
      const visible = !frustum || frustum.intersectsBox(cell.bounds) ||
        (mesh.castShadow && cell.bounds.distanceToPoint(eye) <= shadowReach);
      if (visible !== cell.visible) changed = true;
      cell.visible = visible;
    }
    if (!changed) return;
    let count = 0;
    for (const cell of cells.values()) {
      if (!cell.visible) continue;
      for (const id of cell.ids) {
        if (id >= limit) break;
        for (let k = 0; k < 16; k++) mesh.instanceMatrix.array[count * 16 + k] = matrices[id * 16 + k];
        if (colors && mesh.instanceColor) {
          for (let k = 0; k < 3; k++) mesh.instanceColor.array[count * 3 + k] = colors[id * 3 + k];
        }
        count++;
      }
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
}
