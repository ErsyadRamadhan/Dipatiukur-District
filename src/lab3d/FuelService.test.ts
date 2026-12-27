import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyFuelView, useFuelStore } from '../store/useFuelStore';
import { FuelService, type FuelVehicle } from './FuelService';
import { FUEL_SPECS, fuelCost, FuelOrder, FuelTank, liters, parseLiters, type FuelVariant } from './vehicleFuel';
import { nearestFuelPump, onDagoForecourt, PERTAMINA_PUMPS } from './fuelStations';
import { getCourtyardGroundY } from './labLayout';
import { sanitizeWorldBikeRecord } from '../multiplayer/bikeSync';
import { sanitizeWorldCarRecord } from '../multiplayer/carSync';

const state = useFuelStore.getState;

function vehicle(variant: FuelVariant = 'MATIC', index = 0): FuelVehicle {
  const pump = PERTAMINA_PUMPS[index];
  const sign = pump.station === 'Sekeloa' && index % 2 === 0 ? -1 : 1;
  const x = pump.x + Math.cos(pump.yaw) * sign * 2.8;
  const z = pump.z - Math.sin(pump.yaw) * sign * 2.8;
  return { id: 'vehicle-' + variant, variant, bodyHex: 0x123456, groundY: getCourtyardGroundY(x, z),
    physics: { speed: 0, yaw: pump.yaw },
    visual: { root: { position: { x, z } }, setSeatOpen: vi.fn() } };
}

afterEach(() => useFuelStore.setState(emptyFuelView));

describe('Pertamina forecourts', () => {
  it('uses the real Blender dispenser pairs, rear island and both raised Dago pumps', () => {
    expect(PERTAMINA_PUMPS.map(p => p.station)).toEqual([...Array(7).fill('Sekeloa'), 'Dago', 'Dago']);
    for (const [i, p] of PERTAMINA_PUMPS.entries()) {
      expect(nearestFuelPump(p.x, p.z)).toBe(p);
      const { x, z } = vehicle('MATIC', i).visual.root.position;
      expect(nearestFuelPump(x, z)).toBe(p);
      if (p.station === 'Dago') expect(onDagoForecourt(x, z)).toBe(true);
    }
    expect(nearestFuelPump(0, 0)).toBeNull();
  });

  it('requires a stopped, mounted and available vehicle at a pump', () => {
    const service = new FuelService();
    const v = vehicle();
    service.mount(v);
    v.physics.speed = -0.5;
    service.update(0.02, true);
    expect(state().open()).toBe(false);
    v.physics.speed = 0;
    service.update(0.02, false);
    expect(state().open()).toBe(false);
    service.update(0.02, true);
    expect(state().open()).toBe(true);
    expect(service.update(0.02, true)).toBe(true);
    state().cancel();
    expect(service.update(0.02, true)).toBe(false);
    expect(state().ml).toBe(2520);
    v.visual.root.position.x += 30;
    service.update(0.02, true);
    expect(state().open()).toBe(false);
    service.reset();
    expect(state().capacityMl).toBe(0);
  });
});

describe('litres and tank limits', () => {
  it('keeps exact decimal amounts and rejects zero, overflow and invalid precision', () => {
    for (const input of ['0', 'NaN', '-1', '2.101', '1,5.1', '1e-1', '1.0001', '', ' ', 'Infinity']) {
      expect(parseLiters(input, 2100)).toBeNull();
    }
    expect(parseLiters('2,1', 2100)).toBe(2100);
    expect(parseLiters('0.350', 2100)).toBe(350);
    expect(parseLiters(',25', 2100)).toBe(250);
    expect(parseLiters(liters(1), 1)).toBe(1);
    expect(fuelCost(1325)).toBe(13250);
  });

  it('assigns separate capacities and exposes only scooter filler necks under seats', () => {
    expect(new Set(Object.values(FUEL_SPECS).map(v => v.capacityMl)).size).toBe(11);
    for (const variant of Object.keys(FUEL_SPECS) as FuelVariant[]) {
      const tank = new FuelTank(variant);
      expect(tank.spec.port === 'seat').toBe(['MATIC', 'MAXI', 'SCOOPY_RETRO'].includes(variant));
      expect(() => new FuelOrder(tank, tank.roomMl + 1)).toThrow(RangeError);
      expect(() => new FuelOrder(tank, 0.1)).toThrow(RangeError);
      const max = new FuelOrder(tank, tank.roomMl);
      max.advance(100);
      expect(tank.roomMl).toBe(0);
      expect(max.finished).toBe(true);
    }
  });

  it('charges for distance and boost, independent of frame rate, and allows slow pushing without fuel', () => {
    const tank = new FuelTank('MATIC', 2100);
    tank.travel(0, true);
    tank.travel(Number.NaN, false);
    expect(tank.ml).toBe(2100);
    for (let i = 0; i < 1200; i++) tank.travel(tank.spec.metersPerLiter / 1200, false);
    expect(Math.abs(tank.ml - 1100)).toBeLessThanOrEqual(1);
    tank.travel(tank.spec.metersPerLiter, true);
    expect(tank.ml).toBe(0);
    expect(tank.throttle(1, 3)).toBe(0);
    expect(tank.throttle(-1, 3)).toBe(-1);
    expect(tank.throttle(1, 0)).toBeLessThan(0.25);
    expect(tank.throttle(-1, -1.2)).toBe(0);
  });
});

describe('fuel transactions', () => {
  it('locks the order once, meters a partial fill, pays and keeps each vehicle separate through parking', () => {
    const service = new FuelService();
    const v = vehicle('SUV', 7);
    const tank = service.mount(v);
    const before = tank.ml;
    service.update(0.01, true);
    state().open();
    for (const invalid of [0, Number.NaN, Infinity, -12, 3.5, tank.roomMl + 1]) state().confirm(invalid);
    expect(state().service?.phase).toBe('select');
    state().confirm(1875);
    state().confirm(450);
    state().cancel();
    expect(service.update(1, true)).toBe(true);
    expect(tank.ml).toBe(before);
    expect(state().service?.phase).toBe('prepare');
    service.update(1, true);
    expect(state().service?.phase).toBe('fill');
    expect(tank.ml).toBeGreaterThan(before);
    expect(tank.ml).toBeLessThan(before + 1875);
    service.update(2.2, true);
    expect(state().service?.phase).toBe('pay');
    expect(state().service?.deliveredMl).toBe(1875);
    service.update(2.65, true);
    expect(state().service?.phase).toBe('done');
    expect(service.update(2, true)).toBe(false);
    expect(state().service).toBeNull();
    expect(tank.ml).toBe(before + 1875);
    service.reset();
    const second = service.mount({ ...v, id: 'other-suv' });
    expect(second.ml).toBe(before);
    service.reset();
    expect(service.mount(v).ml).toBe(before + 1875);
  });

  it('rolls back incomplete fills on interruption and releases the seat', () => {
    const service = new FuelService();
    const v = vehicle();
    const tank = service.mount(v);
    const before = tank.ml;
    service.update(0.01, true);
    state().open();
    state().confirm(1200);
    service.update(2.2, true);
    expect(tank.ml).toBeGreaterThan(before);
    service.update(0.01, false);
    expect(tank.ml).toBe(before);
    expect(v.visual.setSeatOpen).toHaveBeenCalledWith(0);
    expect(state().service).toBeNull();
  });

  it('clamps peer fuel to its model and accepts old records without refilling', () => {
    const record = { id: 'parked', sourceParkedId: null, bodyHex: 0x122334, status: 'PARKED',
      x: 0, y: 0, z: 0, yaw: 0, updatedAt: 1000, updatedBy: 'other' };
    const bike = { ...record, riderId: null, leanZ: 0, variant: 'MATIC' };
    expect(sanitizeWorldBikeRecord({ ...bike, fuelMl: 50000 })?.fuelMl).toBe(4200);
    expect(sanitizeWorldBikeRecord({ ...bike, fuelMl: 0 })?.fuelMl).toBe(0);
    expect(sanitizeWorldCarRecord({ ...record, variant: 'MPV', driverId: null, impacts: [], fuelMl: -24 })?.fuelMl).toBe(0);
    const service = new FuelService();
    service.sync('parked', 'MATIC', 380);
    service.sync('parked', 'MATIC', sanitizeWorldBikeRecord(bike)?.fuelMl);
    const v = vehicle();
    const tank = service.mount({ ...v, id: 'parked' });
    service.sync('parked', 'MATIC', 3200);
    expect(tank.ml).toBe(380);
  });
});
