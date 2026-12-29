import * as THREE from 'three';

// Parcel local +X runs along the facade, -Z into the property.
export type Front = { x: number; z: number; yaw: number; width: number };

export function frontageJoints<T extends Front>(row: readonly T[], tolerance = .05) {
  const joints = new Map<T, Array<{ side: number; dx: number; dz: number; angle: number }>>();
  for (const a of row) for (const b of row) {
    if (a === b) continue;
    const angle = b.yaw - a.yaw;
    if (Math.cos(angle) < .8) continue;
    const dx = b.x - a.x - (Math.cos(a.yaw) * a.width + Math.cos(b.yaw) * b.width) / 2;
    const dz = b.z - a.z + (Math.sin(a.yaw) * a.width + Math.sin(b.yaw) * b.width) / 2;
    if (Math.hypot(dx, dz) > tolerance || (Math.abs(Math.sin(angle)) < 1e-6 && Math.hypot(dx,dz) < .001)) continue;
    // Both edges end at the same midpoint and follow the same angle bisector.
    for (const lot of [a,b]) {
      const side = lot === a ? 1 : -1;
      const c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
      const list = joints.get(lot) ?? [];
      list.push({ side, dx: side * (dx*c - dz*s)/2, dz: side * (dx*s + dz*c)/2,
        angle: side * Math.atan2(Math.sin(angle), Math.cos(angle))/2 });
      joints.set(lot, list);
    }
  }
  return joints;
}

// Run once before terrain fitting and static batching. Work in the parcel
// frame so imported meshes can keep their own origins and transforms.
export function fitFrontage(root: THREE.Group, front: Front, joints: ReturnType<typeof frontageJoints>,
  originX = 0, originZ = 0) {
  const edges = joints.get(front);
  if (!edges) return;
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const p = new THREE.Vector3();
  const seen = new Set<THREE.BufferGeometry>();
  const meshes: THREE.Mesh[] = [];
  root.traverse(child => {
    if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh) return;
    if (seen.has(child.geometry)) child.geometry = child.geometry.clone();
    seen.add(child.geometry);
    meshes.push(child);
  });
  for (const mesh of meshes) {
    const local = inverse.clone().multiply(mesh.matrixWorld);
    const back = local.clone().invert();
    const geo = mesh.geometry, points = geo.getAttribute('position');
    for (let i = 0; i < points.count; ++i) {
      p.fromBufferAttribute(points,i).applyMatrix4(local);
      const x = p.x - originX, z = p.z - originZ;
      for (const e of edges) {
        const weight = 1 - Math.max(0, front.width/2 - e.side*x) / (front.width/2);
        if (weight <= 0) continue;
        p.x += weight * (e.dx + z * Math.sin(e.angle));
        p.z += weight * (e.dz + z * (Math.cos(e.angle)-1));
      }
      p.applyMatrix4(back);
      points.setXYZ(i,p.x,p.y,p.z);
    }
    points.needsUpdate = true;
    geo.boundingBox = geo.boundingSphere = null;
  }
}
