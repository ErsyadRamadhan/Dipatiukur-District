import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  CAR_VARIANT_PROFILES,
  createOpenSourceCarManager,
  OPEN_SOURCE_CAR_URLS,
} from './OpenSourceCarLoader';
import { batchStaticMeshes } from './scenePerfUtils';

describe('OpenSourceCarLoader', () => {
  it('exposes vehicle GLB URLs and valid alignment profiles', () => {
    expect(OPEN_SOURCE_CAR_URLS.calya).toBe('/models/vehicles/calya.glb');
    expect(OPEN_SOURCE_CAR_URLS.sedan).toBe('/models/vehicles/car-sedan.glb');
    expect(OPEN_SOURCE_CAR_URLS.hatchback).toBe('/models/vehicles/car-hatchback.glb');
    expect(OPEN_SOURCE_CAR_URLS.suv).toBe('/models/vehicles/car-suv.glb');
    expect(OPEN_SOURCE_CAR_URLS.van).toBe('/models/vehicles/car-van.glb');

    for (const variant of ['SEDAN', 'HATCHBACK', 'SUV', 'MPV', 'CALYA', 'VAN'] as const) {
      const profile = CAR_VARIANT_PROFILES[variant];
      expect(profile.defaultLength).toBeGreaterThan(3.0);
      expect(profile.paintMaterialNames.length).toBeGreaterThan(0);
      expect(profile.glassMaterialNames.length).toBeGreaterThan(0);
    }
  });

  it('registers car slots and disposes safely without errors in headless jsdom', () => {
    const manager = createOpenSourceCarManager();
    const carRoot = new THREE.Group();
    const fallbackGroup = new THREE.Group();
    carRoot.add(fallbackGroup);

    manager.registerSlot({
      carRoot,
      fallbackGroup,
      variant: 'SUV',
      bodyHex: 0xc8ced6,
      rimStyle: 'SILVER_ALLOY',
    });

    expect(() => manager.startLoading()).not.toThrow();
    expect(() => manager.dispose()).not.toThrow();
    // In jsdom, procedural fallback remains intact for structural layout tests
    expect(fallbackGroup.visible).toBe(true);
  });

  it('keeps traffic maps past 43m even when a parked car of the same model loaded first', async () => {
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const manager = createOpenSourceCarManager();
    try {
      vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('test');
      const image = document.createElement('canvas');
      const drawImage = vi.fn();
      canvas.mockReturnValue({
        drawImage, clearRect: vi.fn(), getImageData: () => ({ data: new Uint8Array([80, 110, 135, 255]) }),
      } as unknown as CanvasRenderingContext2D);
      const scene = new THREE.Group();
      scene.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4),
        new THREE.MeshStandardMaterial({ map: new THREE.Texture(image), roughness: .35 })));
      vi.spyOn(GLTFLoader.prototype, 'load').mockImplementation((_url, loaded) => loaded({ scene } as GLTF));
      const roots = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
      roots.forEach((carRoot, i) => manager.registerSlot({
        carRoot, fallbackGroup: new THREE.Group(), variant: 'SUV', isTraffic: i > 0,
        bodyHex: i === 2 ? 0xff0000 : 0x888888,
      }));
      await manager.startLoading();
      const camera = new THREE.PerspectiveCamera();
      const lod = roots[1].children.find(o => o instanceof THREE.LOD) as THREE.LOD;
      camera.position.z = 90;
      camera.updateMatrixWorld();
      lod.update(camera);
      const far = lod.levels[1].object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      expect(far.visible).toBe(true);
      expect(far.geometry.getAttribute('uv').count).toBe(far.geometry.getAttribute('position').count);
      expect(far.geometry.getAttribute('carFinish').getX(0)).toBeCloseTo(.35, 2);
      expect(drawImage).toHaveBeenCalledTimes(1);
      const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof far.material.onBeforeCompile>[0];
      far.material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      expect(shader.fragmentShader).toContain('texture(carMaps, vCarUv)');
      expect(shader.uniforms.carMaps.value.image.depth).toBe(2);
      camera.position.z = 25;
      camera.updateMatrixWorld();
      lod.update(camera);
      expect(far.visible).toBe(false);
      expect(lod.levels[0].object.visible).toBe(true);
    } finally {
      manager.dispose();
      vi.restoreAllMocks();
    }
  });

  it('batches KHR_mesh_quantization Int16 normalized & mirrored meshes without coordinate overflow or inverted winding', () => {
    const holder = new THREE.Group();
    const sharedMat = new THREE.MeshStandardMaterial({ color: 0xffffff });

    // Quantized normalized Int16 triangle (simulating KHR_mesh_quantization GLB) translated beyond [-1, 1]
    const makeQuantizedTri = () => {
      const geo = new THREE.BufferGeometry();
      const raw = new Int16Array([
        0, 0, 0,
        16384, 0, 0,
        0, 16384, 0,
      ]);
      geo.setAttribute('position', new THREE.BufferAttribute(raw, 3, true));
      return geo;
    };

    const m1 = new THREE.Mesh(makeQuantizedTri(), sharedMat);
    m1.name = 'FrontRightWheel';
    m1.position.set(1.2, 0.4, 2.4);

    const m2 = new THREE.Mesh(makeQuantizedTri(), sharedMat);
    m2.name = 'FrontLeftWheelMirrored';
    m2.scale.set(-1, 1, 1);
    m2.position.set(-1.2, 0.4, 2.4);

    holder.add(m1, m2);

    const res = batchStaticMeshes(holder, { includeNamedMeshes: true, batchNamePrefix: 'CarBodyBatch' });
    expect(res.batchCount).toBe(1);
    expect(res.mergedMeshes).toHaveLength(1);

    const mergedPos = res.mergedMeshes[0].geometry.getAttribute('position');
    expect(mergedPos.array).toBeInstanceOf(Float32Array);
    expect(mergedPos.normalized).toBe(false);
    // All 6 vertices must sit at z = 2.4 (never wrapped into [-1, 1]!)
    for (let i = 0; i < mergedPos.count; i += 1) {
      expect(mergedPos.getZ(i)).toBeCloseTo(2.4, 3);
    }

    // Check mirrored triangle winding stayed outward (+Z)
    const v0 = new THREE.Vector3(mergedPos.getX(3), mergedPos.getY(3), mergedPos.getZ(3));
    const v1 = new THREE.Vector3(mergedPos.getX(4), mergedPos.getY(4), mergedPos.getZ(4));
    const v2 = new THREE.Vector3(mergedPos.getX(5), mergedPos.getY(5), mergedPos.getZ(5));
    const cross = new THREE.Vector3().subVectors(v1, v0).cross(new THREE.Vector3().subVectors(v2, v0));
    expect(cross.z).toBeGreaterThan(0);

    res.dispose();
    sharedMat.dispose();
  });
});
