import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createDagoSurfaceDetail } from './DagoSurfaceDetail';
import { createDriftingLeavesSystem } from './CourtyardVisualAssets';
import { createPostProcessingPipeline } from './PostProcessingPipeline';

function compile(material: THREE.Material) {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader;
}

describe('Outdoor rendering budgets', () => {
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
