import { expect, it } from 'vitest';
import * as THREE from 'three';
import { createCarCabin } from './CarCabin';
import { getCarMetrics } from './DrivableCarController';
import { createDrivableCarVisual } from './OpenSourceCarLoader';

it('keeps front damage through view changes and restores the cabin on repair', () => {
  const car = createDrivableCarVisual('MPV',0x999999,{active:true});
  const cabin = createCarCabin(), camera = new THREE.PerspectiveCamera();
  const spec = getCarMetrics('MPV');
  const update = () => cabin.update(camera,car.root,spec,0,0,0,0,car.getDamageState(),undefined,car.getRecordedImpacts);
  const dash = (cabin.root.children[0] as THREE.Mesh).geometry.attributes.position;
  update();
  const clean = dash.array.slice();
  const wheel = cabin.root.children[1];
  const wheelHome = wheel.position.clone();
  const needle = cabin.root.children[2];
  const needleHome = needle.position.clone();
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
  expect(wheel.position.z-wheelHome.z).toBeGreaterThan(.1);
  expect(needle.position.z-needleHome.z).toBeGreaterThan(.15);
  const damaged = dash.array.slice();
  car.setCabinView();
  expect(crack.position.y).toBeCloseTo(1.12);
  car.setCabinView(spec.hoodEyeHeight);
  update();
  expect(dash.array.every((n,i) => n===damaged[i])).toBe(true);
  car.repair();
  update();
  expect(dash.array.every((n,i) => n===clean[i])).toBe(true);
  expect(wheel.position.equals(wheelHome)).toBe(true);
  expect(needle.position.equals(needleHome)).toBe(true);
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
    cabin.update(camera,car,spec,0,0,.25,10);
    cabin.root.updateMatrixWorld(true);
    expect(cabin.root.children.length).toBe(3);
    expect(car.worldToLocal(camera.position.clone()).x).toBeGreaterThan(0);
    for (const y of [0,-.12,.08]) {
      const dir = new THREE.Vector3(0,y,-1).normalize().applyQuaternion(car.quaternion);
      const ray = new THREE.Raycaster(camera.position,dir);
      expect(ray.intersectObject(cabin.root).length,variant).toBe(0);
    }
  }
  cabin.dispose();
});
