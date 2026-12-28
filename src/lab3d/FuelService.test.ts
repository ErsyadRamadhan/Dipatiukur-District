import * as THREE from 'three';
import { FuelServiceScene } from './FuelServiceScene';
import { queryBandungCollidersNear } from './BandungRoadNetwork';
import { pertaminaGatePoint } from './pertaminaFuelQueue';
import { RemoteAvatarManager } from './RemoteAvatarManager';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyFuelView, useFuelStore } from '../store/useFuelStore';
import { FuelService, type FuelVehicle } from './FuelService';
import { FUEL_SPECS, fuelCost, FuelOrder, FuelTank, liters, parseLiters, type FuelVariant } from './vehicleFuel';
import { nearestFuelPump, onDagoForecourt, PERTAMINA_PUMPS, sekeloaDrivewayAcrossRanges, sekeloaSpbuSurfaceY, SPBU_SEKELOA_RISE_M, type FuelPump } from './fuelStations';
import { COURTYARD_UPPER_Y, getCourtyardGroundY } from './labLayout';
import { getBandungElevationDeltaY } from './bandungElevationProfile';
import { getDipatiUkurStorefrontLots } from './dipatiUkurStorefrontLayout';
import { BANDUNG_ROAD_SEGMENTS } from './BandungRoadNetwork';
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
  it.each(['Sekeloa', 'Dago'] as const)('staffs every %s pump from the entrance and keeps the same employee after service', station => {
    const gate = pertaminaGatePoint(station, 'MASUK', 'mouth');
    const pumps = PERTAMINA_PUMPS.filter(p => p.station === station);
    const poses = new Map<FuelPump, { position: THREE.Vector3; walking: boolean }>();
    const actors = {
      updateFuelAttendant(pump: FuelPump, position: THREE.Vector3, _yaw: number, walking: boolean) {
        poses.set(pump, { position: position.clone(), walking });
      },
      hideFuelAttendants: vi.fn(),
      updateLocalAvatar: vi.fn(),
      reachForFuelProp: vi.fn(),
    };
    const scene = new FuelServiceScene(new THREE.Scene(), actors as unknown as RemoteAvatarManager);
    expect(nearestFuelPump(gate.x, gate.z)).toBeNull();
    scene.stayNear(gate.x, gate.z, 0.016);
    expect([...poses.keys()]).toEqual(pumps);
    const standby = new Map(poses);
    const wallAt = ({ x, z }: THREE.Vector3) => queryBandungCollidersNear(x, z, 2).find(c =>
      x > c.minX - 0.28 && x < c.maxX + 0.28 && z > c.minZ - 0.28 && z < c.maxZ + 0.28);
    for (const pump of pumps) {
      const start = standby.get(pump)!.position;
      expect(wallAt(start)?.id, `pump ${pump.number}`).toBeUndefined();
      expect(start.y).toBeCloseTo(getCourtyardGroundY(start.x, start.z));
      expect(Math.hypot(start.x - pump.x, start.z - pump.z)).toBeLessThan(2.6);
      expect([...standby].filter(([other]) => other !== pump).every(([, pose]) =>
        start.distanceTo(pose.position) > 0.7)).toBe(true);
      scene.stayNear(pump.x, pump.z, 0.016);
    }
    for (const [pump, { position, walking }] of poses) {
      expect(position.distanceTo(standby.get(pump)!.position)).toBe(0);
      expect(walking).toBe(false);
    }
    const pump = pumps[pumps.length - 1];
    const vehicleAtPump = vehicle('MATIC', PERTAMINA_PUMPS.indexOf(pump));
    const order = new FuelOrder(new FuelTank('MATIC', 1000), 500);
    scene.update(vehicleAtPump, pump, order, new THREE.PerspectiveCamera(), 'player', '#123456', 0.016);
    const servicePosition = poses.get(pump)!.position;
    expect(actors.reachForFuelProp.mock.calls[0][0]).toBe(pump);
    expect(wallAt(servicePosition)?.id).toBeUndefined();
    for (const other of pumps.filter(other => other !== pump)) {
      expect(poses.get(other)!.position.distanceTo(standby.get(other)!.position)).toBe(0);
    }
    const { x, z } = vehicleAtPump.visual.root.position;
    scene.stayNear(x, z, 0.016);
    expect(poses.get(pump)!.position.distanceTo(servicePosition)).toBe(0);
    expect(actors.hideFuelAttendants).not.toHaveBeenCalled();
    let previous = servicePosition;
    for (let i = 0; i < 350; i++) {
      scene.stayNear(gate.x, gate.z, 0.016);
      const current = poses.get(pump)!.position;
      expect(current.distanceTo(previous)).toBeLessThan(0.05);
      expect(wallAt(current)?.id).toBeUndefined();
      previous = current;
    }
    expect(poses.get(pump)!.position.distanceTo(standby.get(pump)!.position)).toBeLessThan(0.03);
    expect(actors.hideFuelAttendants).not.toHaveBeenCalled();
    scene.stayNear(gate.x, gate.z - 150, 0.016);
    expect(actors.hideFuelAttendants).toHaveBeenCalledOnce();
    scene.dispose();
  });

  it('keeps distinct employee avatars in the scene through a fueling order and another visit', () => {
    const world = new THREE.Scene();
    const actors = new RemoteAvatarManager(world, { autoLoadAssets: false });
    const service = new FuelServiceScene(world, actors);
    const gate = pertaminaGatePoint('Sekeloa', 'MASUK', 'mouth');
    const pumps = PERTAMINA_PUMPS.filter(p => p.station === 'Sekeloa');
    const pump = pumps[3];
    const bike = vehicle('MATIC', PERTAMINA_PUMPS.indexOf(pump));
    try {
      service.stayNear(gate.x, gate.z, 0.016);
      const roots = pumps.map(p => world.getObjectByName(`PertaminaAttendant-${p.station}-${p.number}`)!);
      expect(roots.every(root => root?.visible)).toBe(true);
      const initialPositions = roots.map(root => root.position.clone());
      service.update(bike, pump, new FuelOrder(new FuelTank('MATIC', 1000), 500),
        new THREE.PerspectiveCamera(), 'player', '#123456', 0.016);
      expect(roots.every(root => root.visible)).toBe(true);
      for (const [index, root] of roots.entries()) {
        expect(root.position.equals(initialPositions[index])).toBe(pumps[index] !== pump);
      }
      service.stayNear(gate.x, gate.z - 150, 0.016);
      expect(roots.every(root => !root.visible)).toBe(true);
      service.stayNear(gate.x, gate.z, 0.016);
      expect(roots.every(root => root.visible && world.getObjectByName(root.name) === root)).toBe(true);
    } finally {
      service.dispose();
      actors.dispose();
    }
  });

  it('uses the real Blender dispenser pairs, rear island and both Dago pumps', () => {
    expect(PERTAMINA_PUMPS.map(p => p.station)).toEqual([...Array(7).fill('Sekeloa'), 'Dago', 'Dago']);
    for (const [i, p] of PERTAMINA_PUMPS.entries()) {
      expect(nearestFuelPump(p.x, p.z)).toBe(p);
      const { x, z } = vehicle('MATIC', i).visual.root.position;
      expect(nearestFuelPump(x, z)).toBe(p);
      if (p.station === 'Dago') expect(onDagoForecourt(x, z)).toBe(true);
    }
    expect(nearestFuelPump(0, 0)).toBeNull();
  });

  it('raises the Sekeloa MASUK and KELUAR ramps onto the higher forecourt', () => {
    const lot = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS).find(l => l.name === 'SPBU-Sekeloa')!;
    const roadY = COURTYARD_UPPER_Y;
    const sidewalkY = COURTYARD_UPPER_Y + 0.08;
    const padY = sidewalkY + SPBU_SEKELOA_RISE_M;
    const point = (across: number, back: number) => ({
      x: lot.x + across * Math.cos(lot.yaw) - back * Math.sin(lot.yaw),
      z: lot.z - across * Math.sin(lot.yaw) - back * Math.cos(lot.yaw),
    });
    const forecourt = point(0, 6);
    expect(sekeloaSpbuSurfaceY(forecourt.x, forecourt.z, roadY, sidewalkY)).toBeCloseTo(padY);
    expect(getCourtyardGroundY(forecourt.x, forecourt.z)).toBeCloseTo(
      padY + getBandungElevationDeltaY(forecourt.x, forecourt.z)
    );

    const road = BANDUNG_ROAD_SEGMENTS.find(s => s.fromNodeId === 'SEKELOA_UPPER_S' && s.toNodeId === 'DU_MID_CURVE')!;
    const side = Math.sign(
      (lot.x - road.ax) * road.dirZ - (lot.z - road.az) * road.dirX
    ) || 1;
    const station = (lot.x - road.ax) * road.dirX + (lot.z - road.az) * road.dirZ;
    for (const along of [station - 7.2, station + 5.9]) {
      const ramp = {
        x: road.ax + road.dirX * along + road.dirZ * side * (road.halfWidth + road.sidewalkWidth * 0.5),
        z: road.az + road.dirZ * along - road.dirX * side * (road.halfWidth + road.sidewalkWidth * 0.5),
      };
      const y = sekeloaSpbuSurfaceY(ramp.x, ramp.z, roadY, sidewalkY);
      expect(y).not.toBeNull();
      expect(y!).toBeGreaterThan(roadY + 0.04);
      expect(y!).toBeLessThan(padY);
    }
    const beside = {
      x: road.ax + road.dirX * (station + 12) + road.dirZ * side * (road.halfWidth + 0.4),
      z: road.az + road.dirZ * (station + 12) - road.dirX * side * (road.halfWidth + 0.4),
    };
    expect(sekeloaSpbuSurfaceY(beside.x, beside.z, roadY, sidewalkY)).toBeNull();
    const gaps = sekeloaDrivewayAcrossRanges();
    expect(gaps).toHaveLength(2);
    for (const [a, b] of gaps) {
      expect(b - a).toBeGreaterThan(4);
      expect(a).toBeGreaterThan(-11.2);
      expect(b).toBeLessThan(11.2);
    }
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
