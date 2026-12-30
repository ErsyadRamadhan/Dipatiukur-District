import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { buildCourtyardLivingWorld } from './CourtyardLivingWorld';
import { FuelProps } from './FuelProps';
import { FuelServiceScene } from './FuelServiceScene';
import { type FuelPump, PERTAMINA_PUMPS } from './fuelStations';
import { queuePump, resetPertaminaFuelQueue, updatePertaminaFuelQueue } from './pertaminaFuelQueue';
import type { RemoteAvatarManager } from './RemoteAvatarManager';

describe('visible SPBU service', () => {
  it.each(['Dago', 'Sekeloa'] as const)('walks to both real traffic stops and inserts the nozzle at %s', station => {
    resetPertaminaFuelQueue();
    const world = buildCourtyardLivingWorld(false);
    const cars = world.trafficAgents.filter(a => a.fuelStop?.station === station);
    const pump = queuePump(station);
    const staff = new Set<FuelPump>();
    const seen = new Set<string>();
    let walked = false;
    const actors = {
      updateFuelAttendant(p: FuelPump, _pos: THREE.Vector3, _yaw: number, walking: boolean) {
        staff.add(p);
        if (p === pump && walking) walked = true;
      },
      reachForFuelProp(p: FuelPump, target: THREE.Vector3, _weight: number, hand: THREE.Vector3) {
        expect(p).toBe(pump);
        hand.copy(target);
      },
      hideFuelAttendants() {},
    };
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const service = new FuelServiceScene(scene, actors as unknown as RemoteAvatarManager);
    const nozzle = vi.spyOn(FuelProps.prototype, 'updateNozzle');
    try {
      for (let frame = 0; frame < 1100; ++frame) {
        updatePertaminaFuelQueue(cars, .05);
        const customer = cars.find(a => a.fuelStop?.phase === 'WAIT');
        service.stayNear(pump.x, pump.z, .05);
        service.updatePeers({}, camera, .05);
        service.updateTraffic(() => customer && {agent: customer, remaining: customer.fuelStop!.waitSec}, .05);
        const call = nozzle.mock.lastCall;
        if (customer && call && call[4] > .99) {
          expect(call[1].distanceTo(call[2])).toBeLessThan(.35);
          seen.add(customer.kind);
        }
        if (seen.size === 2 && !customer) break;
      }
      expect(walked).toBe(true);
      expect(staff.size).toBe(PERTAMINA_PUMPS.filter(p => p.station === station).length);
      expect([...seen]).toEqual(['CAR','MOTOR']);
      expect(scene.children.some(o => o.visible)).toBe(false);
    } finally {
      nozzle.mockRestore();
      service.dispose();
      world.dispose();
      resetPertaminaFuelQueue();
    }
    expect(scene.children).toHaveLength(0);
  });
});
