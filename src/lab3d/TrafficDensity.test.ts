import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { resolveCarObbVsObb } from './DrivableCarController';
import { BANDUNG_NODES } from './BandungRoadNetwork';
import { buildCourtyardLivingWorld } from './CourtyardLivingWorld';
import {
  evaluateTrafficDensityWave,
  isTrafficAgentInactive,
  resolveCarObbAgainstTraffic,
  resolveNpcAgainstTraffic,
  resolvePlayerAgainstTraffic,
  stepStreetTraffic,
  type TrafficAgent,
} from './StreetTrafficSystem';

const ROAD_MIN_X = -47.45;
const ROAD_MAX_X = -37.05;
const SOUTH_LANE_X = -39.8;

function makePoolAgent(
  id: string,
  kind: 'CAR' | 'MOTOR',
  threshold: number,
  opts: Partial<TrafficAgent> = {}
): TrafficAgent {
  const root = new THREE.Group();
  const minZ = opts.minZ ?? -200;
  const maxZ = opts.maxZ ?? 80;
  root.position.set(SOUTH_LANE_X, 0, minZ - 85);
  root.visible = false;
  return {
    id,
    kind,
    root,
    laneX: SOUTH_LANE_X,
    dirZ: 1,
    minZ,
    maxZ,
    roadMinX: ROAD_MIN_X,
    roadMaxX: ROAD_MAX_X,
    cruiseSpeed: kind === 'MOTOR' ? 8.2 : 5.6,
    currentSpeed: 0,
    halfWidth: kind === 'MOTOR' ? 0.44 : 0.92,
    halfLength: kind === 'MOTOR' ? 0.98 : 2.15,
    hornCooldownSec: 0,
    blockedTimeSec: 0,
    pitchRad: 0,
    vibPhase: 0,
    isRushHourPool: true,
    poolActive: false,
    poolDensityThreshold: threshold,
    ...opts,
  };
}

describe('Dynamic Bandung Traffic Density Waves ("Padat Merayap")', () => {
  it('starts with cars and motorcycles across both main corridors outside rush hour', () => {
    const world = buildCourtyardLivingWorld(false);
    try {
      for (const node of [BANDUNG_NODES.JUANDA_KAMPUS, BANDUNG_NODES.DU_MID_CURVE]) {
        const nearby = world.trafficAgents.filter(agent => !isTrafficAgentInactive(agent) &&
          Math.hypot(agent.root.position.x - node.x, agent.root.position.z - node.z) < 95);
        expect(nearby.length).toBeGreaterThanOrEqual(4);
        expect(nearby.some(agent => agent.kind === 'CAR')).toBe(true);
        expect(nearby.some(agent => agent.kind === 'MOTOR')).toBe(true);
      }
    } finally {
      world.dispose();
    }
  });
  it('cycles smoothly across NORMAL, HEAVY, and LIGHT phases within [0, 1]', () => {
    const phases = new Set<string>();
    for (let t = 0; t <= 180; t += 2) {
      const state = evaluateTrafficDensityWave(t);
      expect(state.level).toBeGreaterThanOrEqual(0);
      expect(state.level).toBeLessThanOrEqual(1);
      phases.add(state.phase);
    }
    expect(phases.has('NORMAL')).toBe(true);
    expect(phases.has('HEAVY')).toBe(true);
    expect(phases.has('LIGHT')).toBe(true);
  });

  it('produces zero phantom collisions while retired, spawns off-screen (>=55m) during HEAVY, and retires cleanly on wrap during LIGHT', () => {
    const poolCar = makePoolAgent('rush-car-1', 'CAR', 0.6, { minZ: -120, maxZ: 50 });
    // Probe phantom collision at (SOUTH_LANE_X, 0) while poolActive === false
    poolCar.root.position.set(SOUTH_LANE_X, 0, 0);
    expect(resolvePlayerAgainstTraffic(SOUTH_LANE_X, 0, 0.35, 0, [poolCar]).blocked).toBe(false);
    expect(resolveNpcAgainstTraffic(SOUTH_LANE_X, 0, 0.35, 0, [poolCar]).blocked).toBe(false);
    expect(
      resolveCarObbAgainstTraffic(
        { x: SOUTH_LANE_X, z: 0, yaw: Math.PI, halfWidth: 0.92, halfLength: 2.15 },
        0,
        [poolCar]
      ).blocked
    ).toBe(false);

    const player = { x: SOUTH_LANE_X + 3.5, groundY: 0, z: 0, isRagdoll: false };

    // During LIGHT traffic (0.25), stays inactive
    stepStreetTraffic([poolCar], 1 / 30, player, undefined, undefined, 0.25);
    expect(poolCar.poolActive).toBe(false);
    expect(poolCar.root.visible).toBe(false);

    // During HEAVY traffic (0.85), activates off-screen >= 55m away from player
    const heavyRes = stepStreetTraffic([poolCar], 1 / 30, player, undefined, undefined, 0.85);
    expect(heavyRes.trafficDensity?.phase).toBe('HEAVY');
    expect(poolCar.poolActive).toBe(true);
    expect(poolCar.root.visible).toBe(true);
    expect(Math.abs(poolCar.root.position.z - player.z)).toBeGreaterThanOrEqual(55);

    // Drop density to LIGHT (0.20) while car is mid-road -> must NOT vanish mid-road
    poolCar.root.position.z = 5;
    stepStreetTraffic([poolCar], 1 / 30, player, undefined, undefined, 0.2);
    expect(poolCar.poolActive).toBe(true);
    expect(poolCar.root.visible).toBe(true);

    // Drive past maxZ during LIGHT -> retires cleanly off-map on wrap
    poolCar.root.position.z = poolCar.maxZ - 0.05;
    poolCar.currentSpeed = 5.0;
    stepStreetTraffic([poolCar], 0.05, player, undefined, undefined, 0.2);
    expect(poolCar.poolActive).toBe(false);
    expect(poolCar.root.visible).toBe(false);
  });

  it('slows civilian cars into dense padat-merayap crawl during HEAVY density while keeping motorcycles nimbler and zero OBB clipping', () => {
    const carNormal = makePoolAgent('car-norm', 'CAR', 0.4, {
      isRushHourPool: false,
      poolActive: undefined,
      cruiseSpeed: 6.0,
      currentSpeed: 6.0,
      minZ: -200,
      maxZ: 200,
    });
    carNormal.root.position.set(SOUTH_LANE_X, 0, 0);
    carNormal.root.visible = true;

    const carHeavy = makePoolAgent('car-heavy', 'CAR', 0.4, {
      isRushHourPool: false,
      poolActive: undefined,
      cruiseSpeed: 6.0,
      currentSpeed: 6.0,
      minZ: -200,
      maxZ: 200,
    });
    carHeavy.root.position.set(SOUTH_LANE_X, 0, 0);
    carHeavy.root.visible = true;

    const motorHeavy = makePoolAgent('motor-heavy', 'MOTOR', 0.4, {
      isRushHourPool: false,
      poolActive: undefined,
      laneX: SOUTH_LANE_X + 2.0,
      cruiseSpeed: 8.0,
      currentSpeed: 8.0,
      minZ: -200,
      maxZ: 200,
    });
    motorHeavy.root.position.set(SOUTH_LANE_X + 2.0, 0, 0);
    motorHeavy.root.visible = true;

    let anyClip = false;
    for (let step = 0; step < 30 * 5; step += 1) {
      stepStreetTraffic([carNormal], 1 / 30, undefined, undefined, undefined, 0.42);
      stepStreetTraffic([carHeavy, motorHeavy], 1 / 30, undefined, undefined, undefined, 0.92);
      const obb = resolveCarObbVsObb(
        {
          x: carHeavy.root.position.x,
          z: carHeavy.root.position.z,
          yaw: carHeavy.root.rotation.y + Math.PI,
          halfWidth: carHeavy.halfWidth,
          halfLength: carHeavy.halfLength,
        },
        {
          x: motorHeavy.root.position.x,
          z: motorHeavy.root.position.z,
          yaw: motorHeavy.root.rotation.y + Math.PI,
          halfWidth: motorHeavy.halfWidth,
          halfLength: motorHeavy.halfLength,
        }
      );
      if (obb.hit && Math.hypot(obb.pushX, obb.pushZ) > 0.03) {
        anyClip = true;
      }
    }

    expect(anyClip).toBe(false);
    expect(carHeavy.currentSpeed).toBeLessThan(carNormal.currentSpeed - 1.2);
    expect(motorHeavy.currentSpeed).toBeGreaterThan(carHeavy.currentSpeed + 1.5);
  });
});
