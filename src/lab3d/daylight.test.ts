import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { applyStorefrontDetail } from './DipatiUkurStorefronts';
import { batchStaticMeshes } from './scenePerfUtils';
import { createDagoSurfaceDetail } from './DagoSurfaceDetail';
import { createDriftingLeavesSystem } from './CourtyardVisualAssets';
import { createPostProcessingPipeline } from './PostProcessingPipeline';
import { FLOOR_ALPHA_BIAS, polishedFloor } from './floorMaterial';

function compile(material: THREE.Material) {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader;
}

describe('Outdoor rendering budgets', () => {
  it('tags only polished floors for reflections, using roughness after texture sampling', () => {
    const cement = new THREE.MeshStandardMaterial({ roughness: .97 });
    const tile = polishedFloor({ roughness: .34 });
    const marker = `gl_FragColor.a = ${FLOOR_ALPHA_BIAS}.0`;
    const shader = compile(tile).fragmentShader;
    expect(shader).toContain(marker);
    expect(shader.indexOf(marker)).toBeGreaterThan(shader.indexOf('#include <roughnessmap_fragment>'));
    expect(compile(cement).fragmentShader).not.toContain(marker);
    expect(tile.customProgramCacheKey()).not.toBe(cement.customProgramCacheKey());
    tile.dispose();
    cement.dispose();
  });

  it('preserves bindings for the cached matte program across LOW and keeps glass sampler-free', () => {
    const detail = createDagoSurfaceDetail();
    const matte = new THREE.MeshStandardMaterial();
    const glass = new THREE.MeshStandardMaterial();
    detail.apply(matte, false);
    detail.apply(glass, true);
    detail.setQuality('HIGH');
    const high = compile(matte);
    expect(high.fragmentShader).toContain('textureGrad(dagoMap');
    expect(high.uniforms.dagoMap).toBeDefined();
    const satin = compile(glass);
    expect(satin.fragmentShader).toContain('float rim');
    expect(satin.uniforms.dagoMap).toBeUndefined();
    const version = matte.version;
    detail.setQuality('MEDIUM');
    expect(matte.version).toBe(version);
    expect(high.uniforms.dagoRange.value).toBe(38);
    detail.setQuality('LOW');
    const low = compile(matte);
    expect(low.fragmentShader).toBe(THREE.ShaderLib.standard.fragmentShader);
    expect(low.uniforms.dagoMap).toBe(high.uniforms.dagoMap);
    detail.setQuality('HIGH');
    expect(low.uniforms.dagoRange.value).toBe(68);
    detail.dispose();
    matte.dispose();
    glass.dispose();
  });

  it('projects plaster onto batched shops while preserving metal, glass and sign artwork', () => {
    const detail = createDagoSurfaceDetail();
    detail.setQuality('HIGH');
    const scene = new THREE.Group();
    const plane = new THREE.PlaneGeometry();
    const wall = new THREE.MeshStandardMaterial({ roughness: 0.82 });
    const metal = new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.52 });
    scene.add(new THREE.Mesh(plane, wall), new THREE.Mesh(plane, wall), new THREE.Mesh(plane, metal));
    const batch = batchStaticMeshes(scene, { preserveIndices: true, mergeByColor: true });
    expect(scene.children).toHaveLength(1);
    const merged = (scene.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    const artwork = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
    const glass = new THREE.MeshStandardMaterial({ roughness: 0.16 });
    scene.add(new THREE.Mesh(plane, artwork), new THREE.Mesh(plane, glass));
    const original = compile(merged);
    applyStorefrontDetail(scene, detail);
    const high = compile(merged);
    expect(high.vertexShader).toContain('vDdRM = rmAttr');
    expect(high.fragmentShader).toContain('metalnessFactor *= vDdRM.y');
    expect(high.fragmentShader).toContain('textureGrad(dagoPlaster');
    expect(high.fragmentShader).toContain('paint.a - 0.773');
    expect(compile(glass).uniforms.dagoPlaster).toBeUndefined();
    expect(compile(artwork).fragmentShader).toEqual(THREE.ShaderLib.standard.fragmentShader);
    detail.setQuality('LOW');
    expect(compile(merged).fragmentShader).toEqual(original.fragmentShader);
    detail.dispose();
    batch.dispose();
    artwork.map!.dispose();
    for (const resource of [wall, metal, artwork, glass, plane]) resource.dispose();
  });

  it('advances all falling leaves without uploading new instance transforms', () => {
    const leaves = createDriftingLeavesSystem(72);
    const shader = compile(leaves.mesh.material as THREE.Material);
    const version = leaves.mesh.instanceMatrix.version;
    leaves.update(1 / 60, 7);
    expect(shader.uniforms.leafTime.value).toBe(7);
    expect(leaves.mesh.geometry.getAttribute('leafMotion').count).toBe(72);
    expect(leaves.mesh.instanceMatrix.version).toBe(version);
    leaves.dispose();
  });

  it('uses three quarter-size bloom draws on HIGH, skips them on MEDIUM and bypasses post on LOW', () => {
    const targets: (THREE.WebGLRenderTarget | null)[] = [];
    let target: THREE.WebGLRenderTarget | null = null;
    const renderer = {
      capabilities: { isWebGL2: true }, domElement: { style: {} },
      getPixelRatio: () => 1, getRenderTarget: () => target,
      setRenderTarget: (rt: THREE.WebGLRenderTarget | null) => { target = rt; },
      toneMapping: THREE.ACESFilmicToneMapping, outputColorSpace: THREE.SRGBColorSpace,
      toneMappingExposure: 1, clear: vi.fn(), render: () => targets.push(target),
    } as unknown as THREE.WebGLRenderer;
    const pipeline = createPostProcessingPipeline(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), 1280, 720, 'HIGH')!;
    pipeline.setMode('COURTYARD');
    pipeline.render(false);
    expect(targets).toHaveLength(5);
    for (const rt of targets.slice(1, 4)) expect(rt).toMatchObject({ width: 320, height: 180, depthBuffer: false });
    expect(targets[1]).toBe(targets[3]);
    targets.length = 0;
    pipeline.applyQuality('MEDIUM');
    pipeline.render(false);
    expect(targets).toHaveLength(2);
    targets.length = 0;
    pipeline.render(true);
    pipeline.applyQuality('LOW');
    pipeline.render(false);
    expect(targets).toEqual([null, null]);
    pipeline.dispose();
  });
});
