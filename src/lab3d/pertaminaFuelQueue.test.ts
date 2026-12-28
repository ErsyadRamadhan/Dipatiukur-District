import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PERTAMINA_PUMPS } from './fuelStations';
import { resetPertaminaFuelQueue, updatePertaminaFuelQueue } from './pertaminaFuelQueue';
import type { TrafficAgent } from './StreetTrafficSystem';

function agent(id: string, x: number, z: number): TrafficAgent {
  const root = new THREE.Group();
  root.position.set(x, 0.2, z);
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

describe('Pertamina fuel queue', () => {
  it('sometimes sends nearby traffic to queue at a Pertamina pump, then releases them', () => {
    resetPertaminaFuelQueue();
    const pump = PERTAMINA_PUMPS.find((item) => item.station === 'Sekeloa')!;
    const dago = PERTAMINA_PUMPS.find((item) => item.station === 'Dago')!;
    const cars = [
      agent('fuel-a', pump.x + 8, pump.z + 6),
      agent('fuel-b', pump.x + 12, pump.z + 4),
      agent('fuel-c', pump.x + 16, pump.z + 2),
      agent('fuel-d', dago.x + 6, dago.z + 5),
      agent('fuel-e', dago.x + 10, dago.z + 3),
    ];
    for (let i = 0; i < 400; i += 1) updatePertaminaFuelQueue(cars, 0.08);
    expect(cars.some((car) => car.fuelStop)).toBe(true);
    const queued = cars.filter((car) => car.fuelStop);
    expect(queued.length).toBeGreaterThanOrEqual(2);
    let reachedPump = false;
    for (let i = 0; i < 500; i += 1) {
      updatePertaminaFuelQueue(cars, 0.08);
      if (queued.some((car) => car.fuelStop?.phase === 'WAIT')) reachedPump = true;
    }
    expect(reachedPump).toBe(true);
    let released = false;
    for (let i = 0; i < 1200; i += 1) {
      updatePertaminaFuelQueue(cars, 0.08);
      if (queued.every((car) => !car.fuelStop)) released = true;
    }
    expect(released).toBe(true);
  });
});
