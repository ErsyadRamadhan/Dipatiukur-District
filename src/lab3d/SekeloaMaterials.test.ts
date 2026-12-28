// @vitest-environment node
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, test, vi } from 'vitest';
import { createDagoSurfaceDetail } from './DagoSurfaceDetail';
import { applyStorefrontDetail } from './DipatiUkurStorefronts';
import { batchStaticMeshes } from './scenePerfUtils';

test('Sekeloa plaster and apron keep their UVs and packed PBR maps through batching and LOW', async () => {
  // Read the actual export. Only image decoding needs a browser substitute.
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
  try {
    const { readFileSync } = await import(/* @vite-ignore */ 'node:' + 'fs') as {
      readFileSync(path: string): Uint8Array;
    };
    const data = readFileSync('public/models/street/du/SPBU-Sekeloa.glb');
    const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '');
    const surfaces = () => {
      const names: string[] = [];
      scene.traverse(mesh => {
        if (!(mesh instanceof THREE.Mesh)) return;
        const mat = mesh.material;
        if (!mat.name.startsWith('Sekeloa ')) return;
        names.push(mat.name);
        expect(mat.map).toBeInstanceOf(THREE.Texture);
        expect(mat.normalMap).toBeInstanceOf(THREE.Texture);
        expect(mat.roughnessMap).toBeInstanceOf(THREE.Texture);
        expect(mat.aoMap).toBe(mat.roughnessMap);
        const uv = mesh.geometry.getAttribute('uv');
        expect(uv.count).toBe(mesh.geometry.getAttribute('position').count);
        expect(Math.max(...uv.array) - Math.min(...uv.array)).toBeGreaterThan(0.9);
      });
      return names.sort();
    };
    expect(surfaces()).toHaveLength(13);
    const batch = batchStaticMeshes(scene, {
      includeNamedMeshes: true, mergeByColor: true, preserveIndices: true,
    });
    const detail = createDagoSurfaceDetail();
    applyStorefrontDetail(scene, detail);
    for (const level of ['HIGH', 'LOW'] as const) {
      detail.setQuality(level);
      expect(surfaces()).toEqual(['Sekeloa concrete', 'Sekeloa plaster']);
    }
    detail.dispose();
    batch.dispose();
  } finally {
    vi.unstubAllGlobals();
  }
});
