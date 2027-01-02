import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { describe, expect, it, vi } from 'vitest';
import { BANDUNG_ROAD_PATHS, BANDUNG_ROAD_SEGMENTS, DAGO_MONJU_LOTS, DAGO_SINGA_LOTS, DAGO_UNPAD_LOTS, PASUPATI_TURN, monjuSitePoint } from './BandungRoadNetwork';
import { applyBandungElevationToObject, getBandungElevationDeltaY } from './bandungElevationProfile';
import { roadFrameAt, roadHalfWidthAt } from './bandungRoadPaths';
import { COURTYARD_UPPER_Y, DIPATI_UKUR_SHIFT_X } from './labLayout';
import unpadPlan from './dagoUnpadLots.json';
import singaPlan from './dagoSingaLots.json';
import { MONJU_SITE_DRIVES } from './monjuSitePlan';
import { attachBandungRoads } from './BlenderRoads';

async function readStreets() {
  const fs = await import(/* @vite-ignore */ 'node:' + 'fs') as { readFileSync(path: string): Uint8Array };
  const data = Uint8Array.from(fs.readFileSync('public/models/street/du/Bandung-Streets.glb'));
  const json = data.subarray(20, 20 + new DataView(data.buffer).getUint32(12, true));
  const model = JSON.parse(new TextDecoder().decode(json));
  expect(model.extensionsUsed).toContain('EXT_meshopt_compression');
  expect(model.images).toHaveLength(1);
  expect(model.images[0].mimeType).toBe('image/webp');
  expect(model.materials).toHaveLength(1);
  expect(model.materials[0].pbrMetallicRoughness.baseColorTexture.index).toBe(0);
  expect(data.byteLength).toBeLessThan(2.6e6);
  // jsdom cannot decode WebP. Keep every vertex, UV, transform, material
  // and buffer byte intact, and bypass only the image decoder.
  delete model.materials[0].pbrMetallicRoughness.baseColorTexture;
  json.fill(32);
  json.set(new TextEncoder().encode(JSON.stringify(model)));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.parseAsync(data.buffer, '');
  const mesh = gltf.scene.getObjectByProperty('isMesh', true) as THREE.Mesh;
  (mesh.material as THREE.MeshStandardMaterial).map = new THREE.Texture();
  gltf.scene.updateMatrixWorld(true);
  return gltf;
}

describe('Blender street asset', () => {
  it('matches both lanes and the grade on every mapped road, including campus', async () => {
    const { scene } = await readStreets();
    const ray = new THREE.Raycaster();
    ray.ray.direction.set(0, -1, 0);
    const tiles: THREE.Mesh[] = [];
    let tris = 0;
    scene.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.computeBoundingBox();
      tiles.push(node);
      tris += node.geometry.index!.count / 3;
    });
    expect(tris).toBeLessThan(100000);
    expect(tiles.length).toBeGreaterThan(1);
    const misses: string[] = [];
    for (const seg of BANDUNG_ROAD_SEGMENTS) {
      const path = BANDUNG_ROAD_PATHS.paths.get(seg)!;
      const samples = Math.max(4, Math.ceil(seg.length / 11));
      for (let i = 0; i < samples; i++) {
        const m = seg.length * (i + .5) / samples;
        const { x, z, nx, nz } = roadFrameAt(path, m);
        for (const side of [-.8, 0, .8]) {
          const offset = side * roadHalfWidthAt(seg, m);
          const px = x + offset * nx, pz = z + offset * nz;
          const height = COURTYARD_UPPER_Y + getBandungElevationDeltaY(px, pz);
          ray.ray.origin.set(px, height + 1, pz);
          const hits = ray.intersectObjects(tiles, false);
          if (!hits.some(hit => Math.abs(hit.point.y - height) < .035)) {
            misses.push(`${seg.roadId} ${seg.fromNodeId} at ${m.toFixed(1)} side ${side} delta ${hits.map(h => (h.point.y-height).toFixed(3))}`);
          }
        }
      }
    }
    expect(misses).toEqual([]);
    // Check across the joint itself. Sampling inside each road segment
    // misses a triangular opening on the outside of this shallow bend.
    const { penataToLuhur: a, luhurToWasid: b } = PASUPATI_TURN;
    for (const side of [-1, 1]) {
      for (const t of [.2, .5, .8]) {
        const x = a.ax + side * 5.8 * (a.normX * (1 - t) + b.normX * t);
        const z = a.az + side * 5.8 * (a.normZ * (1 - t) + b.normZ * t);
        const height = COURTYARD_UPPER_Y + getBandungElevationDeltaY(x, z);
        ray.ray.origin.set(x, height + 1, z);
        expect(ray.intersectObjects(tiles, false).some(hit => Math.abs(hit.point.y - height) < .035)).toBe(true);
      }
    }
  });

  it('covers the party lines in the shipped Singa mesh from the kerb to the back of the shops', async () => {
    const fs = await import(/* @vite-ignore */ 'node:' + 'fs') as { readFileSync(path: string): Uint8Array };
    const data = Uint8Array.from(fs.readFileSync('public/models/street/du/Dago-Singa.glb'));
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const { scene } = await loader.parseAsync(data.buffer, '');
    scene.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    ray.ray.direction.set(0, -1, 0);
    for (const lot of DAGO_SINGA_LOTS) {
      for (const finish of ['Matte', 'Satin']) {
        const mesh = scene.getObjectByName(lot.id + '-' + finish) as THREE.Mesh;
        expect(mesh.geometry.getAttribute('color')).toBeDefined();
      }
      // Positive X faces the previous plot, except at the Wasid crossing.
      if (lot.id === 'kencana-pajajaran') continue;
      const angle = lot.parcel.rotY - lot.rotY;
      for (let y = .09; y < 20; y += .75) {
        const x = lot.parcel.width / 2;
        ray.ray.origin.set(lot.station + x * Math.cos(angle) - y * Math.sin(angle), 24,
          -(singaPlan.front + lot.side!.back + x * Math.sin(angle) + y * Math.cos(angle)));
        expect(ray.intersectObject(scene).length, lot.id + ' at ' + y).toBeGreaterThan(0);
      }
    }
  });

  it('covers the Unpad property joins in the compressed model including the Hasanudin mitre', async () => {
    const fs = await import(/* @vite-ignore */ 'node:' + 'fs') as { readFileSync(path: string): Uint8Array };
    const data = Uint8Array.from(fs.readFileSync('public/models/street/du/Dago-Unpad.glb'));
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const { scene } = await loader.parseAsync(data.buffer, '');
    scene.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    ray.ray.direction.set(0, -1, 0);
    for (const lot of DAGO_UNPAD_LOTS) {
      for (const finish of ['Matte', 'Satin']) {
        const mesh = scene.getObjectByName(lot.id + '-' + finish) as THREE.Mesh;
        expect(mesh.geometry.getAttribute('color')).toBeDefined();
      }
      if (lot.corner || lot.id === 'tapak-unpad') continue;
      const { angle, back, end } = lot.side!;
      for (let y = .16; y < lot.parcel.depth; y += .52) {
        const inset = end === 0 ? (lot.segment.halfWidth + y) * Math.tan(-angle / 2) : 0;
        const u = lot.parcel.width / 2 - inset;
        ray.ray.origin.set(lot.station + u * Math.cos(angle) - y * Math.sin(angle), .1,
          -(unpadPlan.front + back + u * Math.sin(angle) + y * Math.cos(angle)));
        expect(ray.intersectObject(scene).length, lot.id + ' at ' + y).toBeGreaterThan(0);
      }
    }
  });

  it('ships a continuous low entrance to north Monju and joins the boulevard sidewalk', async () => {
    const fs = await import(/* @vite-ignore */ 'node:' + 'fs') as { readFileSync(path: string): Uint8Array };
    const data = Uint8Array.from(fs.readFileSync('public/models/street/du/Dago-Monju.glb'));
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const { scene } = await loader.parseAsync(data.buffer, '');
    const { segment, rotY, origin } = DAGO_MONJU_LOTS[0];
    scene.position.set(origin.x, COURTYARD_UPPER_Y + .08, origin.z);
    scene.rotation.y = rotY;
    applyBandungElevationToObject(scene);
    scene.updateMatrixWorld(true);

    const streets = await readStreets();
    const ray = new THREE.Raycaster();
    ray.ray.direction.set(0, -1, 0);
    const surface = (station: number, back: number) => {
      const x = origin.x + segment.dirX * station - segment.normX * back;
      const z = origin.z + segment.dirZ * station - segment.normZ * back;
      const grade = COURTYARD_UPPER_Y + getBandungElevationDeltaY(x, z);
      ray.ray.origin.set(x, grade + 1, z);
      return [
        ...ray.intersectObject(scene).map(hit => hit.point.y - grade),
        ...ray.intersectObject(streets.scene).map(hit => hit.point.y - grade),
      ];
    };

    for (const x of [19, 23, 27]) {
      for (const back of [9.46, 9.64, 10.25, 10.88, 11.6, 12.1]) {
        const hits = surface(x, back);
        expect(hits.length, 'lateral station ' + x + ', depth ' + back).toBeGreaterThan(0);
        expect(Math.max(...hits)).toBeLessThan(.11);
      }
    }
    for (const x of [45.8, 46, 46.2]) {
      expect(surface(x, 10.65).some(y => y > .105 && y < .18)).toBe(true);
    }
  });

  it('covers the Monju access loop and campus link in the shipped street mesh', async () => {
    const { scene } = await readStreets();
    const ray = new THREE.Raycaster();
    ray.ray.direction.set(0, -1, 0);
    for (const { points } of MONJU_SITE_DRIVES) {
      for (let i = 1; i < points.length; ++i) {
        const [e0, s0] = points[i - 1], [e1, s1] = points[i];
        const { x, z } = monjuSitePoint((e0 + e1) / 2, (s0 + s1) / 2);
        const grade = COURTYARD_UPPER_Y + getBandungElevationDeltaY(x, z);
        ray.ray.origin.set(x, grade + 1, z);
        expect(ray.intersectObject(scene).some(hit => Math.abs(hit.point.y - grade - .082) < .06)).toBe(true);
      }
    }
  });

  it('settles loading when the city is removed and releases a late download', async () => {
    const gltf = await readStreets();
    const mesh = gltf.scene.getObjectByProperty('isMesh', true) as THREE.Mesh;
    const release = vi.spyOn(mesh.geometry, 'dispose');
    let finish!: (asset: typeof gltf) => void;
    const pending = new Promise<typeof gltf>(resolve => { finish = resolve; });
    const mock = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockReturnValueOnce(pending);
    const parent = new THREE.Group();
    try {
      const roads = attachBandungRoads(parent, true);
      roads.dispose();
      await roads.ready;
      finish(gltf);
      await pending;
      expect(release).toHaveBeenCalledTimes(1);
      expect(parent.children).toHaveLength(0);
    } finally {
      mock.mockRestore();
    }
  });

  it('culls per tile in city space and disposes the shared atlas once', async () => {
    const gltf = await readStreets();
    const mesh = gltf.scene.getObjectByProperty('isMesh', true) as THREE.Mesh;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const textureDispose = vi.spyOn(mat.map!, 'dispose');
    const materialDispose = vi.spyOn(mat, 'dispose');
    const mock = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValueOnce(gltf);
    const parent = new THREE.Group();
    const roads = attachBandungRoads(parent, true);
    try {
      await roads.ready;
      const camera = new THREE.PerspectiveCamera(68, 16 / 9, .05, 900);
      camera.position.set(-38.5 + DIPATI_UKUR_SHIFT_X, 2.8, -76);
      camera.updateMatrixWorld();
      const clip = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      roads.cull(new THREE.Frustum().setFromProjectionMatrix(clip), camera.matrixWorldInverse, 160);
      const visible = gltf.scene.children.filter(tile => tile.visible);
      expect(visible.length).toBeGreaterThan(0);
      expect(visible.length).toBeLessThan(15);
      roads.showAll();
      expect(gltf.scene.children.every(tile => tile.visible)).toBe(true);
    } finally {
      roads.dispose();
      mock.mockRestore();
    }
    expect(parent.children).toHaveLength(0);
    expect(textureDispose).toHaveBeenCalledTimes(1);
    expect(materialDispose).toHaveBeenCalledTimes(1);
  });
});
