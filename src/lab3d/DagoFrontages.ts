import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { DAGO_BORROMEUS_LOTS, DAGO_DIPATI_LOTS, DAGO_GARDENIA_LOTS, DAGO_SINGA_LOTS, DAGO_UNPAD_LOTS, DAGO_MONJU_LOTS, DAGO_GANESHA_LOTS, DAGO_LOTS, DAGO_PARK, DAGO_PASUPATI_LOTS, DAGO_SIDE_STREETS, DAGO_WEST_LOTS, queryBandungRoadSurface } from './BandungRoadNetwork';
import { isDagoWest, type DagoStrip } from './dagoLayout';
import type { createDagoSurfaceDetail } from './DagoSurfaceDetail';
import { createTreeCrown, createTreeMaterial } from './TreeAssets';
import { applyBandungElevationToObject, getBandungElevationDeltaY } from './bandungElevationProfile';
import { createOpenSourceCarManager } from './OpenSourceCarLoader';
import { fitFrontage, frontageJoints } from './frontageJoints';

export function buildDagoFrontages(sidewalkY: number, model: DagoStrip = 'Dago-Juanda', detail?: ReturnType<typeof createDagoSurfaceDetail>) {
  const west = isDagoWest(model);
  const streamed = model !== 'Dago-Juanda' && model !== 'Dago-Barat';
  const [lots, name] = ({
    'Dago-Juanda': [DAGO_LOTS, 'Juanda • Simpang Dago – Teuku Umar'],
    'Dago-Barat': [DAGO_WEST_LOTS, 'Juanda Barat'],
    'Dago-Ganesha': [DAGO_GANESHA_LOTS, 'Juanda • Ganesa – Taman Dago'],
    'Dago-Taman': [[DAGO_PARK], 'Taman Dago'],
    'Dago-Borromeus': [DAGO_BORROMEUS_LOTS, 'Juanda • Borromeus – Hasanudin'],
    'Dago-Pasupati': [DAGO_PASUPATI_LOTS, 'Juanda • Hasanudin – Pasupati'],
    'Dago-Dipati': [DAGO_DIPATI_LOTS, 'Dipati Ukur • ITB – Penata Yudha'],
    'Dago-Monju': [DAGO_MONJU_LOTS, 'Dipati Ukur • Haur Pancuh / Monju'],
    'Dago-Unpad': [DAGO_UNPAD_LOTS, 'Dipati Ukur • Singa Perbangsa – Unpad'],
    'Dago-Singa': [DAGO_SINGA_LOTS, 'Dipati Ukur • Puri Gardenia – Singa Perbangsa'],
    'Dago-Gardenia': [DAGO_GARDENIA_LOTS, 'Dipati Ukur • Penata Yudha – Puri Gardenia'],
  } as const)[model];
  const group = new THREE.Group();
  group.name = name;
  const smoothFacades = new Set(lots.filter(lot => !streamed && lot.buildings.length).map(lot => lot.id));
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
    materials.forEach(mat => {
      mat.map?.dispose();
      if (mat.emissiveMap !== mat.map) mat.emissiveMap?.dispose();
      mat.dispose();
    });
    geometries.clear();
    materials.clear();
  }
  let retryAfter = 0;
  function loadStrip() {
    if (disposed || typeof window === 'undefined' || import.meta.env.MODE === 'test' ||
        performance.now() < retryAfter) return;
    retryAfter = Infinity;
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(
      import.meta.env.BASE_URL + 'models/street/du/' + model + '.glb', ({ scene }) => {
        // Batch names end with the surface finish. The packed clinic sign
        // retains its local transform while the vertex-colour batches are at zero.
        const facadePaint = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
        for (const mesh of [...scene.children]) {
          if (!(mesh instanceof THREE.Mesh)) continue;
          geometries.add(mesh.geometry);
          materials.add(mesh.material);
          if (disposed) continue;
          const id = mesh.name.slice(0, mesh.name.lastIndexOf('-'));
          const root = targets.get(id);
          if (!root) throw new Error('Unmapped Dago mesh ' + mesh.name);
          // Keep the self-lit screen legible under the trees, including at dusk.
          mesh.receiveShadow = !mesh.material.emissiveMap;
          mesh.castShadow = mesh.name.endsWith('-Matte');
          // Window glazing and polished trim share the Satin batch.
          const satin = mesh.name.endsWith('-Satin');
          if ((mesh.castShadow || satin) && smoothFacades.has(id)) {
            // Aluminium fascia, painted gates and lettering share a vertex-colour
            // batch. Keep the old strip's masonry shader off these new panels.
            let paint = facadePaint.get(mesh.material);
            if (!paint) {
              paint = mesh.material.clone() as THREE.MeshStandardMaterial;
              paint.color.setScalar(satin ? 1.85 : 1.42);
              if (satin) detail?.apply(paint, true);
              facadePaint.set(mesh.material, paint);
              materials.add(paint);
            }
            mesh.material = paint;
          } else if (mesh.castShadow || satin) {
            // Keep the baked shop signs and tinted glass readable under the
            // trees. Materials are shared across all batches of a given finish.
            if (streamed) mesh.material.color.setScalar(satin ? 1.78 : 1.28);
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
          !lots[i].side && (!west || !DAGO_SIDE_STREETS.some(lane => lane.id === lots[i].id))), 2);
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
          const curbDrop = streamed && queryBandungRoadSurface(car.x, car.z).onRoad ? .08 : 0;
          carRoot.position.set(car.x, sidewalkY - curbDrop + getBandungElevationDeltaY(car.x, car.z), car.z)
            .sub(parcel.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -lot.rotY);
          carRoot.rotation.y = car.yaw;
          parcel.add(carRoot);
          const fallbackGroup = new THREE.Group();
          carRoot.add(fallbackGroup);
          cars.registerSlot({
            carRoot, fallbackGroup, bodyHex: car.color, targetLength: car.length,
            variant: lot.id === 'borromeus-taxi' && curbDrop ? 'MPV' : car.length > 5 ? 'VAN'
              : lot.id === 'pager-carport' || i % 2 ? 'SUV' : 'SEDAN',
            drivable: true, drivableId: model + '-' + lot.id + '-' + i, castShadow: false,
          });
        }
        void cars.startLoading();
        transforms = new Float32Array(canopy.instanceMatrix.array);
        syncCrowns();
      }, undefined, error => {
        retryAfter = performance.now() + 15000;
        console.warn(model, error);
      });
  }
  // Defer the southern strips until the player approaches from any street.
  if (!streamed) loadStrip();
  function updateVisibility(player: { x: number; z: number }, distance: number) {
    let changed = false;
    for (const { id, center, parcel } of lots) {
      const extra = streamed ? Math.max(25, parcel.depth) : id === 'bca' || id === 'patra' ? 80 : 20;
      const x = player.x - center.x, z = player.z - center.z;
      const root = targets.get(id)!;
      const rangeSq = x * x + z * z;
      if (retryAfter !== Infinity && Number.isFinite(distance) && rangeSq <= (distance + extra + 160) ** 2) loadStrip();
      const visible = rangeSq <= (distance + extra) ** 2;
      if (visible !== root.visible) changed = true;
      root.visible = visible;
    }
    if (changed) syncCrowns();
  }
  return { group, updateVisibility, dispose };
}
