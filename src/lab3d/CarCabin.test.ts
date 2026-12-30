import { afterEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createCarCabin } from './CarCabin';
import { getCarMetrics } from './DrivableCarController';
import { createInitialCarDamageState } from './CarDamageSystem';
import { createDrivableCarVisual, type OpenSourceCarVariant } from './OpenSourceCarLoader';

afterEach(() => vi.restoreAllMocks());

function photo(cabin: ReturnType<typeof createCarCabin>) {
  return cabin.root.getObjectByName('CarDashboard') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
}

function vehicle(variant: OpenSourceCarVariant, root = new THREE.Group()) {
  const damage = createInitialCarDamageState();
  return {
    variant, bodyHex: 0x416999,
    visual: { root, getDamageState: () => damage, getRecordedImpacts: () => [] },
  };
}

it('keeps front damage through view changes and restores the cabin on repair', () => {
  const car = createDrivableCarVisual('MPV',0x999999,{active:true});
  const cabin = createCarCabin(), camera = new THREE.PerspectiveCamera();
  const spec = getCarMetrics('MPV');
  const active = { visual: car, variant: 'MPV' as const, bodyHex: 0x999999 };
  const update = () => cabin.update(camera,active,0,0,0,1/60);
  update();
  const dash = photo(cabin).geometry.attributes.position;
  const map = photo(cabin).material.map;
  const clean = dash.array.slice();
  const dashPush = (side: number) => {
    let displacement = 0, count = 0;
    for (let i = 0; i < dash.count; i++) {
      if (clean[i*3]*side > .45 && clean[i*3+2] < -.65) {
        displacement += dash.getZ(i)-clean[i*3+2];
        count++;
      }
    }
    return displacement / count;
  };
  car.setCabinView(spec.hoodEyeHeight);
  const crack = car.root.getObjectByName('CarCrackedWindshield')!;
  expect(crack.position.y).toBeCloseTo(spec.hoodEyeHeight-.04);
  car.applyCrashImpact('FRONT',.9,24);
  car.updateEffects(.05,0);
  update();
  expect(dashPush(1)).toBeGreaterThan(.17);
  expect(dashPush(1)-dashPush(-1)).toBeGreaterThan(.07);
  expect(photo(cabin).material.map).toBe(map);
  const damaged = dash.array.slice();
  car.setCabinView();
  expect(crack.position.y).toBeCloseTo(1.12);
  car.setCabinView(spec.hoodEyeHeight);
  update();
  expect(dash.array.every((n,i) => n===damaged[i])).toBe(true);
  car.repair();
  update();
  expect(dash.array.every((n,i) => n===clean[i])).toBe(true);
  expect(photo(cabin).material.map).toBe(map);
  car.applyCrashImpact('FRONT',-.9,24);
  update();
  expect(dashPush(-1)-dashPush(1)).toBeGreaterThan(.07);
  car.dispose();
  cabin.dispose();
});

it('keeps the road visible from the right seat across car sizes', () => {
  const cabin = createCarCabin();
  const car = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  car.position.set(3,2,1);
  car.rotation.y = .7;
  for (const variant of ['SEDAN','HATCHBACK','SUV','CALYA','MPV','VAN'] as const) {
    const spec = getCarMetrics(variant);
    cabin.update(camera,vehicle(variant,car),0,0,0,1/60);
    cabin.root.updateMatrixWorld(true);
    expect(cabin.root.children.length).toBe(2);
    expect(camera.position.y).toBeCloseTo(car.position.y + spec.hoodEyeHeight);
    const down = new THREE.Vector3(0,-.4,-1).normalize().applyQuaternion(car.quaternion);
    expect(new THREE.Raycaster(camera.position,down).intersectObject(photo(cabin)).length,variant).toBeGreaterThan(0);
    expect(car.worldToLocal(camera.position.clone()).x).toBeGreaterThan(0);
    for (const y of [0,-.12,.08]) {
      const dir = new THREE.Vector3(0,y,-1).normalize().applyQuaternion(car.quaternion);
      const ray = new THREE.Raycaster(camera.position,dir);
      expect(ray.intersectObject(cabin.root).length,variant).toBe(0);
    }
  }
  cabin.dispose();
});

it('loads a single matching photo on demand and releases it on model changes', () => {
  const load = vi.spyOn(THREE.TextureLoader.prototype, 'load');
  const cabin = createCarCabin(), camera = new THREE.PerspectiveCamera(), car = new THREE.Group();
  expect(load).not.toHaveBeenCalled();
  const dashboards: Record<OpenSourceCarVariant, string> = {
    SEDAN: 'bmw-m3-e30',
    HATCHBACK: 'hyundai-ioniq-5-n',
    SUV: 'audi-q7-v12',
    CALYA: 'toyota-calya',
    MPV: 'suzuki-xl7',
    VAN: 'suzuki-xl7',
  };
  const disposed = vi.fn();
  let previousMap: THREE.Texture | null = null;
  for (const variant of Object.keys(dashboards) as OpenSourceCarVariant[]) {
    const active = vehicle(variant, car);
    cabin.update(camera, active, 0, 0, 0, 1/60);
    const { material, geometry } = photo(cabin);
    const texture = material.map!;
    expect(load).toHaveBeenLastCalledWith('/images/dashboards/' + dashboards[variant] + '.webp');
    expect(texture.colorSpace).toEqual(THREE.SRGBColorSpace);
    expect(geometry.index!.count / 3).toBeLessThan(250);
    if (variant === 'VAN') expect(texture).toBe(previousMap);
    else expect(texture).not.toBe(previousMap);
    texture.addEventListener('dispose', disposed);
    previousMap = texture;
    cabin.update(camera, active, .03, -.05, .17, 1/60);
    expect(photo(cabin).geometry).toBe(geometry);
    expect(photo(cabin).material.map).toBe(texture);
  }
  expect(load).toHaveBeenCalledTimes(5);
  expect(disposed).toHaveBeenCalledTimes(4);
  cabin.dispose();
  expect(disposed).toHaveBeenCalledTimes(5);
});

it('steers only the photographed wheel, with limited travel per second and no drift', () => {
  const cabin = createCarCabin(), camera = new THREE.PerspectiveCamera();
  for (const variant of ['SEDAN','HATCHBACK','SUV','CALYA','MPV','VAN'] as const) {
    const active = vehicle(variant);
    const turn = (angle: number, dt = 1/60) => cabin.update(camera, active, 0, 0, angle, dt);
    turn(0);
    const { position: p, uv } = photo(cabin).geometry.attributes;
    const rest = p.array.slice(), pixels = uv.array.slice();
    // The first point of the wheel is on its right edge. The panel and
    // the shadow underneath it are in the two stationary depth layers.
    const first = Array.from({length: p.count}, (_,i) => i).find(i => p.getZ(i) > -.7185)!;
    expect(first).toBeGreaterThan(0);
    turn(.45);
    expect(p.getY(first)).toBeGreaterThan(rest[first*3+1]);
    expect(p.getY(first)-rest[first*3+1]).toBeLessThan(.05);
    const at60 = p.array.slice();
    turn(0);
    turn(.45, 1/120);
    turn(.45, 1/120);
    expect(p.array).toEqual(at60);
    turn(0);
    turn(-.45);
    expect(p.getY(first)).toBeLessThan(rest[first*3+1]);
    expect(p.array.slice(0,first*3)).toEqual(rest.slice(0,first*3));
    expect(uv.array).toEqual(pixels);
    for (let i = 0; i < 60; i++) turn(-.45);
    for (let i = 0; i < 60; i++) turn(0);
    expect(p.array).toEqual(rest);
    const version = (p as THREE.BufferAttribute).version;
    turn(0);
    expect((p as THREE.BufferAttribute).version).toBe(version);
  }
  cabin.dispose();
});

it('keeps the back window clear and both side mirrors attached to the same interior batch', () => {
  const cabin = createCarCabin(), camera = new THREE.PerspectiveCamera();
  for (const variant of ['SEDAN','HATCHBACK','SUV','CALYA','MPV','VAN'] as const) {
    const car = vehicle(variant);
    cabin.update(camera, car, 0, 0, 0, 1/60);
    cabin.root.updateMatrixWorld(true);
    const interior = cabin.root.getObjectByName('CarInterior') as THREE.Mesh;
    const look = (x: number,y: number,z: number) => {
      const to = cabin.root.localToWorld(new THREE.Vector3(x,y,z));
      return new THREE.Raycaster(camera.position,to.sub(camera.position).normalize()).intersectObject(interior);
    };
    expect(look(.365, 0, 1.6), variant).toHaveLength(0);
    expect(look(-.016, .129, -.625).length).toBeGreaterThan(0);
    for (const s of [-1,1]) {
      const hit = look(s*1.005, -.119, -.74)[0];
      expect(hit,variant).toBeDefined();
      expect(Math.abs(cabin.root.worldToLocal(hit.point).x),variant).toBeGreaterThan(.93);
    }
    expect(cabin.root.children.filter(c => c instanceof THREE.Camera)).toHaveLength(0);
  }
  cabin.dispose();
});
