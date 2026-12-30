import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { batchStaticMeshes, freezeStaticTransforms, GameplayScene } from './scenePerfUtils';
import { createSignAtlas } from './signAtlas';
import { FusedOutputFinishPass } from './PostProcessingPipeline';
import { buildBandungCityMap } from './BandungCityMapBuilder';
import { isNearUnikomBasementOpenings } from './UnikomSmartBasementBuilder';
import { buildUnikomCampusBuildings } from './UnikomBuildingsBuilder';
import { DIPATI_UKUR_SHIFT_X } from './labLayout';
import { createAtmosphericSkyDome } from './GraphicsEnvironment';

describe('scenePerfUtils', () => {
  it('skips hidden groups and brings frozen descendants up to date before their next draw', () => {
    const scene = new GameplayScene();
    const block = new THREE.Group();
    const prop = new THREE.Mesh();
    scene.add(block);
    block.add(prop);
    prop.position.x = 3;
    freezeStaticTransforms(block);
    block.visible = false;
    scene.position.x = 20;
    scene.updateMatrixWorld();
    expect(prop.matrixWorld.elements[12]).toBe(3);
    block.visible = true;
    scene.updateMatrixWorld();
    expect(prop.matrixWorld.elements[12]).toBe(23);
    block.visible = false;
    scene.position.x = 50;
    scene.updateMatrixWorld(true);
    expect(prop.matrixWorld.elements[12]).toBe(53);
  });

  it('updates late frozen attachments after a forced scene move and return', () => {
    const scene = new GameplayScene();
    const group = new THREE.Group();
    group.position.x = 8;
    scene.add(group);
    const original = new THREE.Mesh();
    group.add(original);
    freezeStaticTransforms(original);
    scene.updateMatrixWorld();
    scene.position.x = 42;
    scene.updateMatrixWorld(true);
    expect(original.matrixWorld.elements[12]).toBe(50);
    scene.position.x = 0;
    scene.updateMatrixWorld();
    expect(original.matrixWorld.elements[12]).toBe(8);
    const replacement = new THREE.Mesh();
    replacement.position.x = 2;
    freezeStaticTransforms(replacement);
    group.remove(original).add(replacement);
    scene.updateMatrixWorld();
    expect(replacement.matrixWorld.elements[12]).toBe(10);
  });

  it('updates both levels before a moving vehicle switches LOD and respects custom mesh hooks', () => {
    const scene = new GameplayScene();
    const lod = new THREE.LOD();
    const near = new THREE.Mesh();
    const far = new THREE.Mesh();
    lod.addLevel(near, 0).addLevel(far, 30);
    far.visible = false;
    lod.position.z = -42;
    const camera = new THREE.PerspectiveCamera();
    camera.position.z = 4;
    scene.add(lod, camera);
    scene.updateMatrixWorld();
    expect(far.matrixWorld.elements[14]).toBe(-42);
    expect(camera.matrixWorldInverse.elements[14]).toBe(-4);
  });

  it('keeps indexed PBR vertices and mixes flat and mirrored triangles without losing faces', () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.3 });
    const other = new THREE.MeshStandardMaterial({ roughness: 0.8 });
    const plane = new THREE.PlaneGeometry();
    const mirrored = new THREE.Mesh(plane, other);
    mirrored.scale.x = -1;
    root.add(new THREE.Mesh(plane, mat), new THREE.Mesh(plane.toNonIndexed(), mat), mirrored);
    const batch = batchStaticMeshes(root, { preserveIndices: true, mergeByColor: true });
    expect(root.children).toHaveLength(1);
    const geo = (root.children[0] as THREE.Mesh).geometry;
    expect(geo.index?.count).toBe(18);
    expect(geo.attributes.position.count).toBe(16);
    expect(geo.attributes.rmAttr.getX(0)).toBeCloseTo(0.3);
    expect(geo.attributes.rmAttr.getX(15)).toBeCloseTo(0.8);
    batch.dispose();
  });

  it('merges static unnamed opaque meshes sharing material and shadow flags while preserving exclusions', () => {
    const root = new THREE.Group();
    const sharedMat = new THREE.MeshStandardMaterial({ color: 0x336699 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.4,
    });

    // 4 static unnamed boxes sharing sharedMat -> should merge into 1 draw call
    for (let i = 0; i < 4; i += 1) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedMat);
      m.position.set(i * 2, 0.5, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
    }

    // 2 transparent meshes -> must NOT be merged (preserves back-to-front sorting)
    const pane1 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glassMat);
    const pane2 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glassMat);
    root.add(pane1, pane2);

    // Excluded dynamic subtree & interactable hitbox -> must NOT be merged
    const doorPivot = new THREE.Group();
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.1), sharedMat);
    doorPivot.add(doorLeaf);
    root.add(doorPivot);

    const hitbox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedMat);
    root.add(hitbox);

    const result = batchStaticMeshes(root, {
      excludeSubtrees: [doorPivot],
      excludeObjects: [hitbox],
      batchNamePrefix: 'TestBatch',
    });

    expect(result.sourceMeshCount).toBe(4);
    expect(result.batchCount).toBe(1);
    expect(result.mergedMeshes[0].name).toBe('TestBatch-0');
    expect(result.mergedMeshes[0].castShadow).toBe(true);
    expect(result.mergedMeshes[0].receiveShadow).toBe(true);
    expect(result.mergedMeshes[0].matrixAutoUpdate).toBe(false);
    // Transparent panes, doorPivot child, and hitbox remain untouched in scene graph
    expect(pane1.parent).toBe(root);
    expect(pane2.parent).toBe(root);
    expect(doorLeaf.parent).toBe(doorPivot);
    expect(hitbox.parent).toBe(root);

    result.dispose();
    sharedMat.dispose();
    glassMat.dispose();
  });

  it('freezes static transforms while keeping dynamic subtrees and their ancestor chain dynamic', () => {
    const root = new THREE.Group();
    const staticChild = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial()
    );
    const container = new THREE.Group();
    const dynamicPivot = new THREE.Group();
    const dynamicChild = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial()
    );
    dynamicPivot.add(dynamicChild);
    container.add(dynamicPivot);
    root.add(staticChild, container);

    freezeStaticTransforms(root, [dynamicPivot]);

    expect(staticChild.matrixAutoUpdate).toBe(false);
    expect(root.matrixAutoUpdate).toBe(true);
    expect(container.matrixAutoUpdate).toBe(true);
    expect(dynamicPivot.matrixAutoUpdate).toBe(true);
    expect(dynamicChild.matrixAutoUpdate).toBe(true);
  });

  it('scales atmospheric sky dome cloud shader cost across LOW and HIGH graphics quality cleanly', () => {
    const sky = createAtmosphericSkyDome(new THREE.Vector3(-20, 32, 36));
    expect(sky.material.uniforms.uCloudDetail.value).toBe(1.0);

    sky.setQuality('LOW');
    expect(sky.material.uniforms.uCloudDetail.value).toBe(0.0);

    sky.setQuality('HIGH');
    expect(sky.material.uniforms.uCloudDetail.value).toBe(1.0);

    expect(() => sky.dispose()).not.toThrow();
  });

  it('sanitizes degenerate zero and NaN vertex normals during static batching so PBR shaders never emit NaN', () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    for (let i = 0; i < 2; i += 1) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3)
      );
      geo.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute([0, 0, 0, Number.NaN, 0, 0, 0, 0, 1], 3)
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.x = i * 2;
      root.add(mesh);
    }

    const res = batchStaticMeshes(root, { batchNamePrefix: 'SanitizeNormBatch' });
    expect(res.batchCount).toBe(1);
    const mergedNormal = res.mergedGeometries[0].getAttribute('normal');
    for (let i = 0; i < mergedNormal.count; i += 1) {
      const nx = mergedNormal.getX(i);
      const ny = mergedNormal.getY(i);
      const nz = mergedNormal.getZ(i);
      const lenSq = nx * nx + ny * ny + nz * nz;
      expect(Number.isFinite(lenSq)).toBe(true);
      expect(lenSq).toBeGreaterThan(0.5);
    }

    res.dispose();
    mat.dispose();
  });

  describe('mergeByColor', () => {
    const makeColorScene = () => {
      const root = new THREE.Group();
      const red = new THREE.MeshStandardMaterial({ color: 0xcc3322, roughness: 0.8, metalness: 0.05 });
      const blue = new THREE.MeshStandardMaterial({ color: 0x2244aa, roughness: 0.8, metalness: 0.05 });
      const shinyBlue = new THREE.MeshStandardMaterial({ color: 0x2244aa, roughness: 0.2, metalness: 0.05 });
      const glowing = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.8, metalness: 0.05, emissive: 0xffee88 });
      const glowing2 = new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.8, metalness: 0.05, emissive: 0xffee88 });
      const wind = new THREE.MeshStandardMaterial({ color: 0x336622, roughness: 0.8, metalness: 0.05 });
      wind.onBeforeCompile = () => undefined;
      const wind2 = new THREE.MeshStandardMaterial({ color: 0x447733, roughness: 0.8, metalness: 0.05 });
      wind2.onBeforeCompile = () => undefined;
      const add = (mat: THREE.Material, x: number) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
        m.position.set(x, 0.5, 0);
        root.add(m);
        return m;
      };
      const redMesh = add(red, 0);
      const blueMesh = add(blue, 2);
      const shinyMesh = add(shinyBlue, 4);
      const glowMeshes = [add(glowing, 6), add(glowing2, 8)];
      const windMeshes = [add(wind, 10), add(wind2, 12)];
      return { root, red, blue, shinyBlue, redMesh, blueMesh, shinyMesh, glowMeshes, windMeshes };
    };

    it('is off by default: single-mesh color variants stay separate draw calls', () => {
      const s = makeColorScene();
      const res = batchStaticMeshes(s.root, { batchNamePrefix: 'Off' });
      expect(res.batchCount).toBe(0);
      expect(res.colorGroupCount).toBe(0);
      expect(s.redMesh.parent).toBe(s.root);
      expect(s.blueMesh.parent).toBe(s.root);
      res.dispose();
    });

    it('merges color-only variants into one vertex-colored draw call with identical linear colors', () => {
      const s = makeColorScene();
      const res = batchStaticMeshes(s.root, { batchNamePrefix: 'Color', mergeByColor: true });

      // red + blue + shinyBlue (differ only in color/roughness) -> 1 group; emissive & custom-shader materials stay out
      expect(res.colorGroupCount).toBe(1);
      expect(res.batchCount).toBe(1);
      expect(s.redMesh.parent).toBeNull();
      expect(s.blueMesh.parent).toBeNull();
      expect(s.shinyMesh.parent).toBeNull();
      for (const m of [...s.glowMeshes, ...s.windMeshes]) expect(m.parent).toBe(s.root);

      const batch = res.mergedMeshes[0];
      const mat = batch.material as THREE.MeshStandardMaterial;
      expect(mat.vertexColors).toBe(true);
      expect(mat.color.getHex()).toBe(0xffffff);
      expect(mat.roughness).toBe(1);
      expect(mat.metalness).toBe(1);
      expect(mat).not.toBe(s.red);

      // Per-vertex color == each source's linear color; per-vertex rmAttr == each source's roughness/metalness
      const colors = batch.geometry.getAttribute('color');
      const rm = batch.geometry.getAttribute('rmAttr');
      const vertsPerBox = 36;
      expect(colors.count).toBe(vertsPerBox * 3);
      const found = new Set<string>();
      for (const i of [0, vertsPerBox, vertsPerBox * 2]) {
        found.add(
          `${colors.getX(i).toFixed(5)},${colors.getY(i).toFixed(5)},${colors.getZ(i).toFixed(5)}|${rm.getX(i).toFixed(3)},${rm.getY(i).toFixed(3)}`
        );
      }
      for (const src of [s.red, s.blue, s.shinyBlue]) {
        expect(
          found.has(
            `${src.color.r.toFixed(5)},${src.color.g.toFixed(5)},${src.color.b.toFixed(5)}|${src.roughness.toFixed(3)},${src.metalness.toFixed(3)}`
          )
        ).toBe(true);
      }

      // Shader patch multiplies three.js roughness/metalness factors (incl. any map texel) by the per-vertex values
      const shader = {
        vertexShader: THREE.ShaderLib.standard.vertexShader,
        fragmentShader: THREE.ShaderLib.standard.fragmentShader,
        uniforms: {},
      } as unknown as THREE.WebGLProgramParametersWithUniforms;
      mat.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      expect(shader.vertexShader).toContain('vDdRM = rmAttr;');
      expect(shader.fragmentShader).toContain('roughnessFactor *= vDdRM.x;');
      expect(shader.fragmentShader).toContain('metalnessFactor *= vDdRM.y;');
      expect(mat.customProgramCacheKey()).toBe('dd-vertex-roughness-metalness-v1');
      res.dispose();
    });

    it('reverts a color group to the original meshes when a source material changes later (async texture)', () => {
      const s = makeColorScene();
      const res = batchStaticMeshes(s.root, { batchNamePrefix: 'Async', mergeByColor: true });
      expect(res.refreshChangedMaterials()).toBe(0);
      const batch = res.mergedMeshes[0];

      // Simulate an async poster texture arriving after batching
      s.blue.map = new THREE.Texture();
      s.blue.color.setHex(0xffffff);
      s.blue.needsUpdate = true;

      expect(res.refreshChangedMaterials()).toBe(1);
      expect(batch.parent).toBeNull();
      expect(s.redMesh.parent).toBe(s.root);
      expect(s.blueMesh.parent).toBe(s.root);
      expect(res.mergedMeshes).not.toContain(batch);
      // Idempotent
      expect(res.refreshChangedMaterials()).toBe(0);
      res.dispose();
    });
  });

  describe('High-FPS rendering & culling optimizations', () => {
    it('constructs single-pass FusedOutputFinishPass with tone-mapping and filmic uniforms', () => {
      const pass = new FusedOutputFinishPass();
      expect(pass.isOutputPass).toBe(true);
      expect(pass.uniforms.toneMappingExposure.value).toBe(1);
      expect(pass.uniforms.uSharpenAmount.value).toBeGreaterThan(0);
      expect(pass.material.fragmentShader).toContain('#include <tonemapping_pars_fragment>');
      expect(pass.material.fragmentShader).toContain('#include <colorspace_pars_fragment>');
      pass.dispose();
    });

    it('enables frustum culling on BandungCityMapBuilder InstancedMeshes and disables far roof/pole shadow casting', () => {
      const city = buildBandungCityMap();
      const instancedNames: string[] = [];
      city.group.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh) {
          instancedNames.push(obj.name);
          expect(obj.frustumCulled).toBe(true);
          expect(obj.boundingSphere).not.toBeNull();
        }
        if (
          obj instanceof THREE.Mesh &&
          (obj.name === 'BandungBuildings_ArchTrim' || obj.name === 'BandungStreetLampPoles')
        ) {
          expect(obj.castShadow).toBe(false);
        }
      });
      expect(instancedNames.length).toBeGreaterThan(0);
      city.dispose();
    });

    it('exposes UnikomBuildingsHandle.basementGroup and occlusion-culls B1 from Jl. Dipati Ukur roadway', () => {
      const unikom = buildUnikomCampusBuildings({ groundY: 0.12 });
      expect(unikom.basementGroup).toBeInstanceOf(THREE.Group);
      expect(unikom.basementLights.length).toBe(3);

      // Far East sidewalk / roadway across from Smart Building lobby -> occluded (hidden)
      expect(isNearUnikomBasementOpenings(-35.0 + DIPATI_UKUR_SHIFT_X, -88.0, DIPATI_UKUR_SHIFT_X, 3.5)).toBe(false);
      // South IN ramp mouth -> visible
      expect(isNearUnikomBasementOpenings(-48.0 + DIPATI_UKUR_SHIFT_X, -62.0, DIPATI_UKUR_SHIFT_X, 3.5)).toBe(true);
      // North OUT ramp mouth -> visible
      expect(isNearUnikomBasementOpenings(-48.0 + DIPATI_UKUR_SHIFT_X, -117.0, DIPATI_UKUR_SHIFT_X, 3.5)).toBe(true);
      // Inside B1 garage -> visible
      expect(isNearUnikomBasementOpenings(-72.0 + DIPATI_UKUR_SHIFT_X, -90.0, DIPATI_UKUR_SHIFT_X, 3.5)).toBe(true);
      unikom.dispose();
    });

    it('trims unused SignAtlas vertical/horizontal dead space on finalize() to slash VRAM', () => {
      const atlas = createSignAtlas(2048, 2048, 6);
      // Pack 3 small tiles (fits on a single row < 1024px wide and < 256px tall)
      for (let i = 0; i < 3; i += 1) {
        atlas.addTile(256, 128, () => {});
      }
      expect(atlas.hasOverflowed()).toBe(false);
      atlas.finalize();
      const packed = atlas.getPackedSize();
      expect(packed.width).toBeLessThanOrEqual(1024);
      expect(packed.height).toBeLessThanOrEqual(256);
      atlas.dispose();
    });

    it('seals mergeByColor batches cleanly and distance-culls far BandungCityMap mega-landmarks', () => {
      const root = new THREE.Group();
      const box = new THREE.BoxGeometry(1, 1, 1);
      const m1 = new THREE.MeshStandardMaterial({ color: 0xcc2222, roughness: 0.7 });
      const m2 = new THREE.MeshStandardMaterial({ color: 0x2222cc, roughness: 0.3 });
      root.add(new THREE.Mesh(box, m1), new THREE.Mesh(box, m2));
      const res = batchStaticMeshes(root, { batchNamePrefix: 'SealTest', mergeByColor: true });
      expect(res.colorGroupCount).toBe(1);
      res.sealColorBatches();
      // After sealing, mutating source materials no longer triggers costly reverts
      m1.color.setHex(0x00ff00);
      expect(res.refreshChangedMaterials()).toBe(0);
      expect(res.mergedMeshes.length).toBe(1);
      res.dispose();
      box.dispose();
      m1.dispose();
      m2.dispose();

      // BandungCityMapBuilder mega-landmarks (Simpang Dago, UNPAD, Monju) cull when player is at UNIKOM
      const city = buildBandungCityMap();
      const simpangGroup = city.group.getObjectByName('SimpangDagoIntersectionAndLandmarks');
      const unpadGroup = city.group.getObjectByName('UnpadDipatiUkurFront');
      expect(simpangGroup).toBeDefined();
      expect(unpadGroup).toBeDefined();
      // Player near Lab/UNIKOM (x=-41, z=-101) on LOW quality -> Simpang Dago (~z=+365) & UNPAD (~z=-380) culled
      city.updateDistanceCulling({ x: -41, z: -101 }, 100, 'LOW');
      expect(simpangGroup?.visible).toBe(false);
      expect(unpadGroup?.visible).toBe(false);
      // Warmup forces all landmarks visible
      city.setForceAllVisibleForWarmup(true);
      expect(simpangGroup?.visible).toBe(true);
      expect(unpadGroup?.visible).toBe(true);
      city.dispose();
    });
  });
});
