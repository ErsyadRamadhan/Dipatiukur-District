import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ITHB_KIOSKS } from './kiosKiriIthbLayout';

const SHOP_NAMES = [
  'TokoSetiaAqua',
  'WartegDuBahari',
  'MartabakMertua',
  'WarungDisny',
  'MartabakPecenongan78',
];

function disposeModel(model: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
      for (const property of Object.values(material)) {
        if (property instanceof THREE.Texture) textures.add(property);
      }
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  textures.forEach((texture) => texture.dispose());
}

export function buildKiosKiriIthbModel(load: boolean) {
  const group = new THREE.Group();
  group.name = 'KiosKiriIthb';
  group.position.set(ITHB_KIOSKS.x, 0, ITHB_KIOSKS.z);
  group.rotation.y = Math.PI / 2;
  group.scale.x = ITHB_KIOSKS.widthScale;
  const shops = SHOP_NAMES.map((name) => {
    const shop = new THREE.Group();
    shop.name = name;
    group.add(shop);
    return shop;
  });

  let disposed = false;
  if (load) {
    new GLTFLoader().load(
      `${import.meta.env.BASE_URL}models/street/kios-kiri-ithb.glb?v=2`,
      ({ scene }) => {
        const models = shops.map((shop) => scene.getObjectByName(shop.name));
        if (disposed || models.some((model) => !model)) {
          disposeModel(scene);
          return;
        }
        models.forEach((model, index) => {
          model!.traverse((object) => {
            if (!(object instanceof THREE.Mesh)) return;
            object.castShadow = true;
            object.receiveShadow = true;
          });
          shops[index].add(model!);
        });
      },
      undefined,
      (error) => {
        if (!disposed) console.warn('Unable to load the ITHB storefront model', error);
      },
    );
  }

  return {
    group,
    dispose() {
      disposed = true;
      disposeModel(group);
      group.removeFromParent();
    },
  };
}
