import * as THREE from 'three';
import { simpangDagoFrontageScale, type BandungNodeId } from './BandungRoadNetwork';
import type { NorthToBetuahBikeSlot, NorthToBetuahCarSlot } from './DipatiUkurNorthToBetuahBuilder';

// The four hand-built rows have local +Z along the original block. Keep the
// parking positions on that grid, but never shear the cars, vans or bikes.
export function fitSimpangDagoFrontage(
  zone: THREE.Group, from: BandungNodeId, to: BandungNodeId,
  cars: NorthToBetuahCarSlot[], bikes: NorthToBetuahBikeSlot[], shuttles: THREE.Group[] = []
) {
  const scale = simpangDagoFrontageScale(from, to);
  const vehicles = new Set<THREE.Object3D>([
    ...cars.map(slot => slot.carRoot), ...bikes.map(slot => slot.bikeRoot), ...shuttles,
  ]);
  const buildings = new THREE.Group();
  const children = zone.children.slice();
  zone.clear();
  for (const child of children) {
    if (vehicles.has(child)) {
      child.position.z *= scale;
      zone.add(child);
    } else {
      buildings.add(child);
    }
  }
  zone.add(buildings);
  for (const shuttle of shuttles) {
    if (shuttle.parent === zone || !buildings.getObjectById(shuttle.id)) continue;
    zone.attach(shuttle);
    shuttle.position.z *= scale;
  }
  buildings.scale.z = scale;
}
