import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  circularizeWheelPivotGeometries,
  extractMotorcycleWheels,
  splitMergedFourCarWheels,
} from './VehicleWheelRig';
import {
  CAR_VARIANT_PROFILES,
  createDrivableCarVisual,
  OPEN_SOURCE_CAR_URLS,
  type OpenSourceCarVariant,
} from './OpenSourceCarLoader';
import {
  computeNormalizedBikeScale,
  createDrivableMotorcycleVisual,
  getMotorcycleAssetProfile,
  OPEN_SOURCE_MOTORCYCLE_URLS,
  type OpenSourceBikeVariant,
} from './OpenSourceMotorcycleLoader';
import { batchStaticMeshes } from './scenePerfUtils';

async function loadRealGlb(publicRelUrl: string): Promise<GLTF> {
  const fsMod = (await import(/* @vite-ignore */ 'node:' + 'fs')) as {
    readFileSync: (p: string) => Uint8Array;
  };
  const pathMod = (await import(/* @vite-ignore */ 'node:' + 'path')) as {
    resolve: (...p: string[]) => string;
    join: (...p: string[]) => string;
  };
  const proc = (globalThis as unknown as { process: { cwd: () => string } }).process;
  await MeshoptDecoder.ready;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const fullPath = pathMod.join(
    pathMod.resolve(proc.cwd(), 'public'),
    publicRelUrl.replace(/^\//, '')
  );
  const buf = fsMod.readFileSync(fullPath);
  const copy = new Uint8Array(buf.byteLength);
  copy.set(buf);
  return new Promise((resolve, reject) => {
    loader.parse(copy.buffer, '', resolve, reject);
  });
}

describe('VehicleWheelRig — real GLB verification for all 4 cars and 4 motorcycles', () => {
  beforeAll(() => {
    // Minimal Node/jsdom texture stubs so GLTFLoader can parse WebP-textured vehicle GLBs offline
    const g = globalThis as unknown as Record<string, unknown>;
    if (!g.self) g.self = globalThis;
    if (!g.createImageBitmap) {
      g.createImageBitmap = async () => ({ width: 1, height: 1, close: () => undefined });
    }
    if (!g.URL) g.URL = URL;
    const urlObj = g.URL as unknown as Record<string, unknown>;
    if (typeof urlObj.createObjectURL !== 'function') {
      urlObj.createObjectURL = () => 'blob:mock';
    }
    if (typeof urlObj.revokeObjectURL !== 'function') {
      urlObj.revokeObjectURL = () => undefined;
    }
  });

  const carVariants: Array<{ variant: OpenSourceCarVariant; label: string }> = [
    { variant: 'SEDAN', label: 'BMW M3 E30 (car-sedan.glb)' },
    { variant: 'HATCHBACK', label: 'Hyundai Ioniq 5 N (car-hatchback.glb)' },
    { variant: 'SUV', label: 'Audi Q7 V12 (car-suv.glb)' },
    { variant: 'MPV', label: 'Suzuki XL7 (car-van.glb)' },
  ];

  for (const { variant, label } of carVariants) {
    it(`extracts 4 circular spinning wheels and 2 front steer pivots from ${label}`, async () => {
      const profile = CAR_VARIANT_PROFILES[variant];
      const gltf = await loadRealGlb(OPEN_SOURCE_CAR_URLS[profile.key]);
      const instance = gltf.scene;

      if (variant === 'SEDAN') {
        const bmwFrontWheelPattern = /^(BMW_E30_M3_(RIM|TIRE)|Brake_disc|Brembo_Calipers|Logo_Plane)/i;
        instance.traverse((obj) => {
          if (bmwFrontWheelPattern.test(obj.name || '') && Math.abs(obj.rotation.y) > 0.01) {
            obj.rotation.y = 0;
          }
        });
      }

      const holder = new THREE.Group();
      instance.rotation.y = profile.alignYaw;
      holder.add(instance);
      holder.updateMatrixWorld(true);

      const rawBox = new THREE.Box3().setFromObject(instance);
      const rawSize = new THREE.Vector3();
      rawBox.getSize(rawSize);
      const baseScale = profile.defaultLength / rawSize.z;
      instance.scale.set(
        baseScale * profile.widthFactor,
        baseScale * profile.heightFactor,
        baseScale
      );
      holder.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3().setFromObject(instance);
      const center = new THREE.Vector3();
      scaledBox.getCenter(center);
      instance.position.set(-center.x, -scaledBox.min.y, -center.z);
      holder.updateMatrixWorld(true);

      const spinPivots: THREE.Object3D[] = [];
      const frontSteerPivots: THREE.Object3D[] = [];
      const frontSteerSet = new Set<THREE.Object3D>();
      const splitSet = new Set<THREE.Object3D>();

      const wheelTargets: THREE.Object3D[] = [];
      const wheelGroupPattern =
        /^(Q7wheel\d+|wheel_rf(\.?\d+)?|BMW_E30_M3_(RIM|TIRE).*|Brake_disc.*)$/i;
      const bodyTrimExcludePattern =
        /(xl6_ext|xl6_int|console|dash|seat|door|boot|bumper|body|chassis|mirror|caliper|dummy)/i;
      const collect = (node: THREE.Object3D) => {
        const name = node.name || '';
        if (name && !bodyTrimExcludePattern.test(name)) {
          if (wheelGroupPattern.test(name) || (node instanceof THREE.Mesh && /wheel/i.test(name))) {
            wheelTargets.push(node);
            return;
          }
        }
        for (const ch of node.children) collect(ch);
      };
      collect(instance);

      for (const wt of wheelTargets) {
        const wBox = new THREE.Box3().setFromObject(wt);
        const wSize = new THREE.Vector3();
        wBox.getSize(wSize);
        const wCenter = new THREE.Vector3();
        wBox.getCenter(wCenter);
        if (wt instanceof THREE.Mesh && /wheel/i.test(wt.name || '') && wSize.x > 1.0 && wSize.z > 1.2) {
          const splitRes = splitMergedFourCarWheels(wt, holder);
          spinPivots.push(...splitRes.spinPivots);
          frontSteerPivots.push(...splitRes.frontSteerPivots);
          splitRes.frontSteerPivots.forEach((p) => frontSteerSet.add(p));
          splitRes.spinPivots.forEach((p) => splitSet.add(p));
          continue;
        }
        const maxDim = Math.max(wSize.x, wSize.y, wSize.z);
        if (maxDim < 0.25 || maxDim > 0.98 || wCenter.y > 0.62 || Math.abs(wCenter.x) < 0.35) {
          continue;
        }
        let spinPivot = spinPivots.find((p) => {
          const host = p.parent && frontSteerSet.has(p.parent) ? p.parent : p;
          return host.position.distanceTo(wCenter) < 0.16;
        });
        if (!spinPivot) {
          spinPivot = new THREE.Group();
          if (wCenter.z > 0.1) {
            const steerPivot = new THREE.Group();
            steerPivot.position.copy(wCenter);
            steerPivot.add(spinPivot);
            holder.add(steerPivot);
            frontSteerPivots.push(steerPivot);
            frontSteerSet.add(steerPivot);
          } else {
            spinPivot.position.copy(wCenter);
            holder.add(spinPivot);
          }
          holder.updateMatrixWorld(true);
          spinPivots.push(spinPivot);
        }
        spinPivot.attach(wt);
      }

      for (const sp of spinPivots) {
        batchStaticMeshes(sp, {
          includeNamedMeshes: true,
          batchNamePrefix: 'TestCarWheel',
          minBucketSize: 1,
        });
        if (!splitSet.has(sp)) {
          const host = sp.parent && frontSteerSet.has(sp.parent) ? sp.parent : sp;
          circularizeWheelPivotGeometries(sp, host);
        }
      }

      expect(spinPivots).toHaveLength(4);
      expect(frontSteerPivots).toHaveLength(2);

      holder.updateMatrixWorld(true);
      for (const sp of spinPivots) {
        const host = sp.parent && frontSteerSet.has(sp.parent) ? sp.parent : sp;
        expect(Math.abs(host.position.x)).toBeGreaterThan(0.55);
        expect(host.position.y).toBeGreaterThan(0.24);
        expect(host.position.y).toBeLessThan(0.46);

        const beforeBox = new THREE.Box3().setFromObject(sp);
        const beforeSize = new THREE.Vector3();
        beforeBox.getSize(beforeSize);
        expect(Math.abs(beforeSize.y - beforeSize.z)).toBeLessThan(0.025);

        // Rotate wheel 90° and verify ground contact minY does not wobble
        sp.rotation.x = Math.PI / 2;
        holder.updateMatrixWorld(true);
        const afterBox = new THREE.Box3().setFromObject(sp);
        expect(Math.abs(afterBox.min.y - beforeBox.min.y)).toBeLessThan(0.02);
      }
    });
  }

  const bikeVariants: Array<{ variant: OpenSourceBikeVariant; label: string }> = [
    { variant: 'MAXI', label: 'Skutik Maxi' },
    { variant: 'MATIC', label: 'Skutik Matic (scooter-matic.glb)' },
    { variant: 'SCOOPY_RETRO', label: 'Skutik Retro (scooter-vespa.glb)' },
    { variant: 'SPORT', label: 'Motor Sport (motorcycle-sport.glb)' },
    { variant: 'STREET', label: 'Motor Street (motorcycle-street.glb)' },
  ];

  for (const { variant, label } of bikeVariants) {
    it(`extracts 2 circular spinning wheels (front & rear) with zero wobble from ${label}`, async () => {
      const profile = getMotorcycleAssetProfile(variant);
      const gltf = await loadRealGlb(OPEN_SOURCE_MOTORCYCLE_URLS[profile.key]);

      const holder = new THREE.Group();
      const aligned = new THREE.Group();
      aligned.rotation.y = profile.alignYaw;
      aligned.add(gltf.scene);
      aligned.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(aligned);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const { sx, sy, sz } = computeNormalizedBikeScale(size, variant);
      const scaleGroup = new THREE.Group();
      scaleGroup.add(aligned);
      scaleGroup.scale.set(sx, sy, sz);
      scaleGroup.position.set(-center.x * sx, -box.min.y * sy, -center.z * sz);
      holder.add(scaleGroup);
      holder.updateMatrixWorld(true);

      const hasSeat = variant === 'MATIC' || variant === 'MAXI' || variant === 'SCOOPY_RETRO';
      const res = extractMotorcycleWheels(holder, hasSeat);
      expect(Boolean(res.seatPivot)).toBe(hasSeat);
      if (res.seatPivot) {
        const closed = new THREE.Box3().setFromObject(res.seatPivot);
        res.seatPivot.rotation.x = 1.22;
        const raised = new THREE.Box3().setFromObject(res.seatPivot);
        expect(raised.max.y).toBeGreaterThan(closed.max.y + 0.3);
        expect(res.wheelPivots).not.toContain(res.seatPivot);
      }
      expect(res.wheelPivots).toHaveLength(2);

      const front = res.wheelPivots.find((p) => p.position.z > 0.15);
      const rear = res.wheelPivots.find((p) => p.position.z < -0.15);
      expect(front).toBeDefined();
      expect(rear).toBeDefined();

      holder.updateMatrixWorld(true);
      for (const wp of [front!, rear!]) {
        const beforeBox = new THREE.Box3().setFromObject(wp);
        const beforeSize = new THREE.Vector3();
        beforeBox.getSize(beforeSize);
        expect(Math.abs(beforeSize.y - beforeSize.z)).toBeLessThan(0.02);
        expect(beforeBox.min.y).toBeGreaterThanOrEqual(-0.02);
        expect(beforeBox.min.y).toBeLessThanOrEqual(0.04);

        wp.rotation.x = Math.PI / 2;
        holder.updateMatrixWorld(true);
        const afterBox = new THREE.Box3().setFromObject(wp);
        expect(Math.abs(afterBox.min.y - beforeBox.min.y)).toBeLessThan(0.02);
      }

      for (const g of res.createdGeometries) g.dispose();
    });
  }

  it('exposes spinWheels and setSteerAngle cleanly on drivable car and motorcycle handles', () => {
    const car = createDrivableCarVisual('HATCHBACK', 0xdc2626, { active: true });
    expect(() => {
      car.spinWheels(0.75);
      car.setSteerAngle(0.32);
    }).not.toThrow();
    car.dispose();

    const bike = createDrivableMotorcycleVisual('SPORT', 0x1d4ed8, { active: true });
    expect(() => {
      bike.spinWheels(1.1);
    }).not.toThrow();
    bike.dispose();
  });
});
