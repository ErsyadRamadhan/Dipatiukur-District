import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PERTAMINA_PUMPS } from './fuelStations';
import { getCourtyardGroundY } from './labLayout';
import { queryBandungRoadSurface } from './BandungRoadNetwork';
import { stepCityTraffic } from './cityTrafficRoutes';
import { buildCourtyardLivingWorld } from './CourtyardLivingWorld';
import {
  pertaminaGatePoint,
  pertaminaApproach,
  resetPertaminaFuelQueue,
  updatePertaminaFuelQueue,
} from './pertaminaFuelQueue';
import type { TrafficAgent } from './StreetTrafficSystem';

function agent(id: string, x: number, z: number, yaw = 0): TrafficAgent {
  const root = new THREE.Group();
  root.position.set(x, getCourtyardGroundY(x, z) + 0.02, z);
  root.rotation.y = yaw;
  return {
    id,
    kind: 'CAR',
    root,
    laneX: x,
    dirZ: 1,
    minZ: -279,
    maxZ: 84,
    cruiseSpeed: 5,
    currentSpeed: 5,
    halfWidth: 0.82,
    halfLength: 2.04,
    hornCooldownSec: 0,
    blockedTimeSec: 0,
    pitchRad: 0,
    vibPhase: 0,
    roamCity: true,
  };
}

function nearest(cars: TrafficAgent[], point: { x: number; z: number }): number {
  return Math.min(...cars.map((car) => Math.hypot(car.root.position.x - point.x, car.root.position.z - point.z)));
}

describe('Pertamina fuel queue', () => {
  afterEach(() => resetPertaminaFuelQueue());

  it('serves both initial car and motorcycle queues in order during city simulation', () => {
    resetPertaminaFuelQueue();
    const world = buildCourtyardLivingWorld(false);
    try {
      const arrivals = world.trafficAgents.filter(a => a.fuelStop);
      expect(arrivals).toHaveLength(4);
      const served = { Sekeloa: new Set<string>(), Dago: new Set<string>() };
      for (let frame = 0; frame < 1200; frame++) {
        stepCityTraffic(world.trafficAgents, 0.05, undefined, 0.5, frame * 0.05);
        for (const station of ['Sekeloa', 'Dago'] as const) {
          const filling = arrivals.filter(a => a.fuelStop?.station === station && a.fuelStop.phase === 'WAIT');
          if (filling.length) {
            if (filling.length > 1) throw new Error('Two vehicles at the same dispenser');
            served[station].add(filling[0].kind);
          }
        }
        if (arrivals.every(a => !a.fuelStop)) break;
      }
      expect([...served.Sekeloa]).toEqual(['CAR', 'MOTOR']);
      expect([...served.Dago]).toEqual(['CAR', 'MOTOR']);
      expect(arrivals.every(a => a.cityRoute && !a.fuelStop)).toBe(true);
    } finally {
      world.dispose();
    }
  });

  it.each(['Sekeloa', 'Dago'] as const)('holds on the %s exit pad until the near lane clears', station => {
    resetPertaminaFuelQueue(station);
    const p = pertaminaApproach(station, 15);
    const car = agent('joining', p.x, p.z, p.yaw);
    const exit = pertaminaGatePoint(station, 'KELUAR', 'lane');
    const other = agent('priority', exit.x, exit.z, p.yaw);
    other.roamCity = false;
    other.currentSpeed = 0;
    for (let i = 0; i < 900; i++) updatePertaminaFuelQueue([car, other], 0.06);
    expect(car.fuelStop?.phase).toBe('LEAVE');
    expect(car.currentSpeed).toBe(0);
    expect(car.root.position.distanceTo(other.root.position)).toBeGreaterThan(3);
    for (let i = 0; i < 450 && car.fuelStop; i++) updatePertaminaFuelQueue([car], 0.06);
    expect(car.fuelStop).toBeUndefined();
    expect(car.cityRoute).toBeDefined();
  });

  it('sometimes sends nearby traffic to queue at a Pertamina pump, then releases them', () => {
    resetPertaminaFuelQueue();
    // Line up on the left-hand approach lane, not behind the station or on the opposite road.
    const start = pertaminaGatePoint('Sekeloa', 'MASUK', 'lane');
    const end = pertaminaGatePoint('Sekeloa', 'KELUAR', 'lane');
    const yaw = Math.atan2(end.x - start.x, end.z - start.z);
    const cars = [10, 16, 22].map((d, i) =>
      agent('fuel-' + i, start.x - Math.sin(yaw) * d, start.z - Math.cos(yaw) * d, yaw));
    const distantPump = PERTAMINA_PUMPS.find(item => item.station === 'Dago')!;
    const unrelated = agent('not-on-road', distantPump.x + 6, distantPump.z + 5);
    cars.push(unrelated);
    let queued: TrafficAgent[] = [];
    let reachedPump = false;
    for (let i = 0; i < 900; i += 1) {
      updatePertaminaFuelQueue(cars, 0.08);
      if (queued.length === 0 && cars.some((car) => car.fuelStop)) {
        queued = cars.filter((car) => car.fuelStop);
      }
      if (cars.some((car) => car.fuelStop?.phase === 'WAIT')) reachedPump = true;
    }
    expect(queued).not.toContain(unrelated);
    expect(queued.length).toBe(3);
    expect(reachedPump).toBe(true);
    const finished = new Set<string>();
    for (let i = 0; i < 2400; i += 1) {
      updatePertaminaFuelQueue(cars, 0.08);
      for (const car of queued) if (!car.fuelStop) finished.add(car.id);
    }
    expect(finished.size).toBe(queued.length);
  });

  it('enters Sekeloa through MASUK, leaves through KELUAR, and stays on the ground', () => {
    resetPertaminaFuelQueue('Sekeloa');
    const masuk = pertaminaGatePoint('Sekeloa', 'MASUK', 'lane');
    const keluar = pertaminaGatePoint('Sekeloa', 'KELUAR', 'lane');
    const masukPad = pertaminaGatePoint('Sekeloa', 'MASUK', 'pad');
    const keluarPad = pertaminaGatePoint('Sekeloa', 'KELUAR', 'pad');
    const alongX = keluar.x - masuk.x;
    const alongZ = keluar.z - masuk.z;
    const alongLen = Math.hypot(alongX, alongZ) || 1;
    const dirX = alongX / alongLen;
    const dirZ = alongZ / alongLen;
    const roadYaw = Math.atan2(dirX, dirZ);
    const cars = [
      agent('road-a', masuk.x - dirX * 8, masuk.z - dirZ * 8, roadYaw),
      agent('road-b', masuk.x - dirX * 13, masuk.z - dirZ * 13, roadYaw),
      agent('road-c', masuk.x - dirX * 18, masuk.z - dirZ * 18, roadYaw),
    ];
    for (const car of cars) {
      const surface = queryBandungRoadSurface(car.root.position.x, car.root.position.z);
      expect(surface.onRoad || surface.onSidewalk).toBe(true);
    }

    let enteredMasuk = false;
    let reachedPump = false;
    let leftKeluar = false;
    let maxGroundGap = 0;
    let maxStep = 0;
    const fueled = new Set<string>();
    let prev = cars.map((car) => ({ x: car.root.position.x, z: car.root.position.z }));
    for (let i = 0; i < 2200; i += 1) {
      updatePertaminaFuelQueue(cars, 0.08);
      for (const car of cars) if (car.fuelStop) fueled.add(car.id);
      if (nearest(cars, masukPad) < 3.4) enteredMasuk = true;
      if (cars.some((car) => car.fuelStop?.phase === 'WAIT')) reachedPump = true;
      if (reachedPump && nearest(cars, keluarPad) < 3.4) leftKeluar = true;
      for (let c = 0; c < cars.length; c += 1) {
        const car = cars[c];
        maxStep = Math.max(maxStep, Math.hypot(car.root.position.x - prev[c].x, car.root.position.z - prev[c].z));
        prev[c] = { x: car.root.position.x, z: car.root.position.z };
        if (!car.fuelStop) continue;
        const ground = getCourtyardGroundY(car.root.position.x, car.root.position.z, car.root.position.y);
        maxGroundGap = Math.max(maxGroundGap, Math.abs(car.root.position.y - (ground + 0.02)));
      }
      if (enteredMasuk && reachedPump && leftKeluar && cars.every((car) => !car.fuelStop)) break;
    }
    expect(enteredMasuk).toBe(true);
    expect(reachedPump).toBe(true);
    expect(leftKeluar).toBe(true);
    expect(fueled.size).toBeGreaterThanOrEqual(2);
    expect(cars.every((car) => !car.fuelStop)).toBe(true);
    expect(maxGroundGap).toBeLessThan(0.18);
    expect(maxStep).toBeLessThan(0.7);
    const released = cars.filter((car) => fueled.has(car.id));
    for (const car of released) {
      const surface = queryBandungRoadSurface(car.root.position.x, car.root.position.z);
      expect(surface.onRoad || surface.onSidewalk).toBe(true);
    }

    let prevMerge = released.map((car) => ({ x: car.root.position.x, z: car.root.position.z }));
    for (let i = 0; i < 12; i += 1) {
      stepCityTraffic(released, 0.08);
      for (let c = 0; c < released.length; c += 1) {
        const jump = Math.hypot(released[c].root.position.x - prevMerge[c].x, released[c].root.position.z - prevMerge[c].z);
        expect(jump).toBeLessThan(1.6);
        prevMerge[c] = { x: released[c].root.position.x, z: released[c].root.position.z };
      }
    }
  });

  it('enters Dago through MASUK and leaves through KELUAR', () => {
    resetPertaminaFuelQueue('Dago');
    const masuk = pertaminaGatePoint('Dago', 'MASUK', 'lane');
    const keluar = pertaminaGatePoint('Dago', 'KELUAR', 'lane');
    const masukPad = pertaminaGatePoint('Dago', 'MASUK', 'pad');
    const keluarPad = pertaminaGatePoint('Dago', 'KELUAR', 'pad');
    const alongX = keluar.x - masuk.x;
    const alongZ = keluar.z - masuk.z;
    const alongLen = Math.hypot(alongX, alongZ) || 1;
    const dirX = alongX / alongLen;
    const dirZ = alongZ / alongLen;
    const roadYaw = Math.atan2(dirX, dirZ);
    const cars = [
      agent('dago-road-a', masuk.x - dirX * 8, masuk.z - dirZ * 8, roadYaw),
      agent('dago-road-b', masuk.x - dirX * 13, masuk.z - dirZ * 13, roadYaw),
      agent('dago-road-c', masuk.x - dirX * 18, masuk.z - dirZ * 18, roadYaw),
    ];
    let enteredMasuk = false;
    let reachedPump = false;
    let leftKeluar = false;
    for (let i = 0; i < 2200; i += 1) {
      updatePertaminaFuelQueue(cars, 0.08);
      if (nearest(cars, masukPad) < 3.6) enteredMasuk = true;
      if (cars.some((car) => car.fuelStop?.phase === 'WAIT')) reachedPump = true;
      if (reachedPump && nearest(cars, keluarPad) < 3.6) leftKeluar = true;
      if (enteredMasuk && reachedPump && leftKeluar && cars.every((car) => !car.fuelStop)) break;
    }
    expect(enteredMasuk).toBe(true);
    expect(reachedPump).toBe(true);
    expect(leftKeluar).toBe(true);
    expect(cars.filter((car) => car.fuelStop).length).toBe(0);
  });
});
