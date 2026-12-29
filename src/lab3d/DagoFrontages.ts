import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DAGO_LOTS, DAGO_SIDE_STREETS, DAGO_WEST_LOTS } from './BandungRoadNetwork';
import type { createDagoSurfaceDetail } from './DagoSurfaceDetail';
import { createTreeCrown, createTreeMaterial } from './TreeAssets';
import { applyBandungElevationToObject, getBandungElevationDeltaY } from './bandungElevationProfile';
import { createOpenSourceCarManager } from './OpenSourceCarLoader';
import { loadIndomaretSign } from './IndomaretSign';
import { fitFrontage, frontageJoints } from './frontageJoints';

export function buildDagoFrontages(sidewalkY: number, west = false, detail?: ReturnType<typeof createDagoSurfaceDetail>) {
  const lots = west ? DAGO_WEST_LOTS : DAGO_LOTS;
  const model = west ? 'Dago-Barat' : 'Dago-Juanda';
  const group = new THREE.Group();
  group.name = west ? 'Juanda Barat' : 'Juanda • Simpang Dago – Teuku Umar';
  const targets = new Map(lots.map(lot => {
    const root = new THREE.Group();
    root.name = lot.id === 'pascasarjana' ? 'UnikomPascasarjanaJuandaFrontage' : lot.id;
    // The street batches have a 2 cm asphalt surface and raised 9.5 cm sidewalks.
    const street = west && DAGO_SIDE_STREETS.some(lane => lane.id === lot.id);
    root.position.set(lot.origin.x, sidewalkY - (street ? .1 : 0), lot.origin.z);
    root.rotation.y = lot.rotY;
    group.add(root);
    return [lot.id, root];
  }));
  // Keep crown instances in parcel order. Only compact their transforms when
  // a parcel enters or leaves the same distance window as its trunks.
  const crowns = lots.flatMap(lot => lot.crowns.map(crown => ({ ...crown, root: targets.get(lot.id)! })));
  let canopy: THREE.InstancedMesh | undefined;
  let transforms: Float32Array | undefined;
  function syncCrowns() {
    if (!canopy || !transforms) return;
    let count = 0;
    for (let i = 0; i < crowns.length; i++) {
      if (!crowns[i].root.visible) continue;
      for (let j = 0; j < 16; j++) canopy.instanceMatrix.array[count * 16 + j] = transforms[i * 16 + j];
      count++;
    }
    canopy.count = count;
    canopy.visible = count > 0;
    canopy.instanceMatrix.needsUpdate = true;
  }

  let disposed = false;
  const cars = createOpenSourceCarManager(model);
  const materials = new Set<THREE.MeshStandardMaterial>();
  const geometries = new Set<THREE.BufferGeometry>();
  function dispose() {
    disposed = true;
    cars.dispose();
    if (canopy) {
      (canopy.material as THREE.Material).dispose();
      canopy.dispose();
    }
    canopy = undefined;
    transforms = undefined;
    geometries.forEach(geo => geo.dispose());
    materials.forEach(mat => { mat.map?.dispose(); mat.dispose(); });
    geometries.clear();
    materials.clear();
  }
  if (typeof window !== 'undefined' && import.meta.env.MODE !== 'test') {
    new GLTFLoader().load(import.meta.env.BASE_URL + 'models/street/du/' + model + '.glb', async ({ scene }) => {
      if (!west && !disposed) {
        const sign = await loadIndomaretSign(58.2, 0, -14.4, 0);
        if (sign) for (const mesh of [...sign.children]) {
          mesh.name = 'indomaret-fresh-' + mesh.name;
          scene.add(mesh);
        }
      }
      // Batch names end with the surface finish. The packed clinic sign
      // retains its local transform while the vertex-colour batches are at zero.
      for (const mesh of [...scene.children]) {
        if (!(mesh instanceof THREE.Mesh)) continue;
        geometries.add(mesh.geometry);
        materials.add(mesh.material);
        if (disposed) continue;
        const root = targets.get(mesh.name.slice(0, mesh.name.lastIndexOf('-')));
        if (!root) throw new Error('Unmapped Dago mesh ' + mesh.name);
        mesh.receiveShadow = true;
        mesh.castShadow = mesh.name.endsWith('-Matte');
        // Window glazing and polished trim share the Satin batch in both exports.
        const satin = mesh.name.endsWith('-Satin');
        if (mesh.castShadow || satin) {
          detail?.apply(mesh.material, satin);
        }
        root.add(mesh);
      }
      if (disposed) { dispose(); return; }
      const fronts = lots.map(lot => ({
        x: lot.center.x + 2 * Math.sin(lot.rotY), z: lot.center.z + 2 * Math.cos(lot.rotY),
        width: lot.parcel.width, yaw: lot.rotY,
      }));
      const joints = frontageJoints(fronts.filter((_, i) =>
        !west || !DAGO_SIDE_STREETS.some(lane => lane.id === lots[i].id)), 2);
      lots.forEach((lot, i) => {
        const front = fronts[i];
        const dx = front.x - lot.origin.x, dz = front.z - lot.origin.z;
        fitFrontage(targets.get(lot.id)!, front, joints,
          dx * Math.cos(lot.rotY) - dz * Math.sin(lot.rotY),
          dx * Math.sin(lot.rotY) + dz * Math.cos(lot.rotY));
      });
      const material = createTreeMaterial();
      const geo = createTreeCrown();
      geometries.add(geo);
      canopy = new THREE.InstancedMesh(geo, material, crowns.length);
      canopy.name = model + '-Angsana';
      canopy.castShadow = canopy.receiveShadow = true;
      const dummy = new THREE.Object3D();
      crowns.forEach(({ x, z, root, height, yaw, radius, vertical }, i) => {
        dummy.position.set(x, root.position.y + height, z);
        dummy.rotation.y = yaw;
        dummy.scale.set(radius, vertical, radius);
        dummy.updateMatrix();
        canopy!.setMatrixAt(i, dummy.matrix);
      });
      group.add(canopy);
      applyBandungElevationToObject(group);
      // Mount after the terrain pass so the shared car meshes stay rigid.
      for (const lot of lots) for (const [i, car] of lot.cars.entries()) {
        const carRoot = new THREE.Group();
        const parcel = targets.get(lot.id)!;
        carRoot.position.set(car.x, sidewalkY + getBandungElevationDeltaY(car.x, car.z), car.z)
          .sub(parcel.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -lot.rotY);
        carRoot.rotation.y = car.yaw;
        parcel.add(carRoot);
        const fallbackGroup = new THREE.Group();
        carRoot.add(fallbackGroup);
        cars.registerSlot({
          carRoot, fallbackGroup, bodyHex: car.color, targetLength: car.length,
          variant: car.length > 5 ? 'VAN' : i % 2 ? 'SUV' : 'SEDAN',
          drivable: true, drivableId: model + '-' + lot.id + '-' + i, castShadow: false,
        });
      }
      void cars.startLoading();
      transforms = new Float32Array(canopy.instanceMatrix.array);
      syncCrowns();
    }, undefined, e => console.warn(model, e));
  }
  function updateVisibility(player: { x: number; z: number }, distance: number) {
    let changed = false;
    for (const { id, center } of lots) {
      const extra = id === 'bca' || id === 'patra' ? 80 : 20;
      const x = player.x - center.x, z = player.z - center.z;
      const root = targets.get(id)!;
      const visible = x * x + z * z <= (distance + extra) ** 2;
      if (visible !== root.visible) changed = true;
      root.visible = visible;
    }
    if (changed) syncCrowns();
  }
  return { group, updateVisibility, dispose };
}
