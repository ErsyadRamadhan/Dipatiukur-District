import * as THREE from 'three';
import { simpangDagoFrontageMap, simpangDagoFrontageScale, type BandungNodeId } from './BandungRoadNetwork';
import type { NorthToBetuahBikeSlot, NorthToBetuahCarSlot } from './DipatiUkurNorthToBetuahBuilder';

// The four hand-built rows have local +Z along the original block. Keep the
// parking positions on that grid, but never shear the cars, vans or bikes.
export function fitSimpangDagoFrontage(
  zone: THREE.Group, from: BandungNodeId, to: BandungNodeId,
  cars: NorthToBetuahCarSlot[], bikes: NorthToBetuahBikeSlot[], geometries: THREE.BufferGeometry[],
  shuttles: THREE.Group[] = []
) {
  const scale = simpangDagoFrontageScale(from, to);
  const map = simpangDagoFrontageMap(from, to);
  const vehicles = new Set<THREE.Object3D>([
    ...cars.map(slot => slot.carRoot), ...bikes.map(slot => slot.bikeRoot), ...shuttles,
  ]);
  const buildings = new THREE.Group();
  const children = zone.children.slice();
  zone.clear();
  for (const child of children) {
    if (vehicles.has(child)) {
      zone.add(child);
    } else {
      buildings.add(child);
    }
  }
  zone.add(buildings);
  for (const shuttle of shuttles) {
    if (shuttle.parent === zone || !buildings.getObjectById(shuttle.id)) continue;
    zone.attach(shuttle);
  }
  for (const vehicle of vehicles) {
    if (vehicle.parent !== zone) continue;
    const { x, z } = vehicle.position;
    const p = map(x, z * scale);
    const ahead = map(x, z * scale + .1);
    vehicle.position.set(p.x, vehicle.position.y, p.z);
    vehicle.rotation.y += Math.atan2(ahead.x - p.x, ahead.z - p.z);
  }
  buildings.scale.z = scale;
  buildings.updateWorldMatrix(true, true);
  const inverseZone = zone.matrixWorld.clone().invert();
  const vertex = new THREE.Vector3();
  buildings.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return;
    const local = new THREE.Matrix4().multiplyMatrices(inverseZone, obj.matrixWorld);
    const inverse = local.clone().invert();
    // Meshes may share a box or cylinder. Deform each instance only once at load time.
    const source = obj.geometry;
    let geometry: THREE.BufferGeometry;
    if (source instanceof THREE.BoxGeometry && source.parameters.depth > 2) {
      const { width, height, depth } = source.parameters;
      geometry = new THREE.BoxGeometry(width, height, depth, 1, 1, Math.ceil(depth / 2));
    } else {
      geometry = source.clone();
    }
    const positions = geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      vertex.fromBufferAttribute(positions, i).applyMatrix4(local);
      const p = map(vertex.x, vertex.z);
      vertex.set(p.x, vertex.y, p.z).applyMatrix4(inverse);
      positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
    }
    geometry.computeVertexNormals();
    geometry.boundingBox = null;
    geometry.boundingSphere = null;
    geometries.push(geometry);
    obj.geometry = geometry;
  });
}
