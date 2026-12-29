import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { stepCityTraffic } from './cityTrafficRoutes';
import {
  evaluateMotorcycleTrafficCrash, MOTORCYCLE_OBB_HALF_LENGTH, MOTORCYCLE_OBB_HALF_WIDTH,
} from './DrivableMotorcycleController';
import { resolveCarObbAgainstTraffic, type TrafficAgent } from './StreetTrafficSystem';
import { collideVehicles, driverBody, trafficBody, vehicleMass } from './vehicleContact';

const bike = { x: 0, z: 0, yaw: 0, halfLength: MOTORCYCLE_OBB_HALF_LENGTH, halfWidth: MOTORCYCLE_OBB_HALF_WIDTH };

function traffic(kind: TrafficAgent['kind'], speed: number, yaw = 0): TrafficAgent {
  const root = new Group();
  root.rotation.y = yaw;
  return {
    id: 'impact', kind, root, dirZ: 1, laneX: 0, minZ: -100, maxZ: 100,
    currentSpeed: speed, cruiseSpeed: speed, halfWidth: kind === 'MOTOR' ? 0.3 : 0.9,
    halfLength: kind === 'MOTOR' ? 1 : 2, hornCooldownSec: 0, blockedTimeSec: 0,
    pitchRad: 0, vibPhase: 0,
  };
}

describe('motorcycle traffic impacts', () => {
  it.each([
    ['CAR', 12, 0],
    ['MOTOR', 8, 8],
  ] as const)('retains the frontal impact with a %s even when the impulse nearly stops the bike', (kind, speed, otherSpeed) => {
    const other = traffic(kind, otherSpeed);
    other.root.position.z = -(bike.halfLength + other.halfLength) + 0.002;
    const hit = resolveCarObbAgainstTraffic(bike, 0, [other]);
    const rider = { speed, yaw: bike.yaw };
    const closing = collideVehicles(driverBody(rider, vehicleMass.MOTOR), trafficBody(other), hit.x, hit.z);
    expect(Math.abs(rider.speed)).toBeLessThan(2);
    expect(closing).toBeCloseTo(speed + otherSpeed);
    expect(evaluateMotorcycleTrafficCrash(closing)?.damage).toBeGreaterThan(0);
    expect(evaluateMotorcycleTrafficCrash(closing)?.shouldFallOff).toBe(true);
  });

  it('reports a broadside hit on a stationary rider once, in the push direction', () => {
    const car = traffic('CAR', 10, Math.PI / 2);
    car.root.position.x = -(car.halfLength + bike.halfWidth) + 0.01;
    const onBikeImpact = vi.fn();
    stepCityTraffic([car], 1 / 60, {
      x: 0, z: 0, groundY: 0, isRagdoll: false, inVehicle: true,
      vehicleHalfLength: bike.halfLength, vehicleHalfWidth: bike.halfWidth,
      vehicleYaw: 0, vehicleSpeed: 0, vehicleMassKg: vehicleMass.MOTOR, onBikeImpact,
    });
    expect(onBikeImpact).toHaveBeenCalledTimes(1);
    const [agent, speed, dx] = onBikeImpact.mock.calls[0];
    expect(agent).toBe(car);
    expect(dx).toBeGreaterThan(0);
    expect(evaluateMotorcycleTrafficCrash(speed)?.shouldFallOff).toBe(true);
  });

  it('ignores parallel scrapes, slow bumps and separating vehicles', () => {
    for (const [speed, nx, nz] of [[18, 1, 0], [2, 0, 1], [18, 0, -1]]) {
      const closing = collideVehicles(driverBody({ speed, yaw: 0 }, vehicleMass.MOTOR),
        trafficBody(traffic('CAR', 0)), nx, nz);
      expect(evaluateMotorcycleTrafficCrash(closing)).toBeNull();
    }
  });
});
