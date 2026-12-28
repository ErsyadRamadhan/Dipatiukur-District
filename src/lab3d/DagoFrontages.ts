import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DAGO_LOTS, DAGO_SIDE_STREETS, DAGO_WEST_LOTS } from './BandungRoadNetwork';
import type { createDagoSurfaceDetail } from './DagoSurfaceDetail';
import { applyBandungElevationToObject } from './bandungElevationProfile';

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
  let disposed = false;
  const materials = new Set<THREE.MeshStandardMaterial>();
  const geometries = new Set<THREE.BufferGeometry>();
  function dispose() {
    disposed = true;
    geometries.forEach(geo => geo.dispose());
    materials.forEach(mat => { mat.map?.dispose(); mat.dispose(); });
    geometries.clear();
    materials.clear();
  }
  if (typeof window !== 'undefined' && import.meta.env.MODE !== 'test') {
    new GLTFLoader().load(import.meta.env.BASE_URL + 'models/street/du/' + model + '.glb', ({ scene }) => {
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
      if (disposed) dispose();
      else applyBandungElevationToObject(group);
    }, undefined, e => console.warn(model, e));
  }
  function updateVisibility(player: { x: number; z: number }, distance: number) {
    for (const { id, center } of lots) {
      const extra = id === 'bca' || id === 'patra' ? 80 : 20;
      const x = player.x - center.x, z = player.z - center.z;
      targets.get(id)!.visible = x * x + z * z <= (distance + extra) ** 2;
    }
  }
  return { group, updateVisibility, dispose };
}
