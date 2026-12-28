import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BANDUNG_NODES, queryBandungRoadSurface } from './BandungRoadNetwork';
import { beginCityRoute, cityRouteRoadId, resolveTrafficAgainstTraffic, stepCityTraffic } from './cityTrafficRoutes';
import { resolveCarObbVsObb } from './DrivableCarController';
import type { TrafficAgent } from './StreetTrafficSystem';

function makeAgent(x: number, z: number, yaw: number): TrafficAgent {
  const root = new THREE.Group();
  root.position.set(x, 0.2, z);
  root.rotation.y = yaw;
  return {
    id: 'city-test-car',
    kind: 'CAR',
    root,
    laneX: x,
    dirZ: 1,
    minZ: -279,
    maxZ: 84,
    cruiseSpeed: 6,
    currentSpeed: 6,
    halfWidth: 0.82,
    halfLength: 2.04,
    hornCooldownSec: 0,
    blockedTimeSec: 0,
    pitchRad: 0,
    vibPhase: 0,
    roamCity: true,
  };
}

describe('city traffic routes', () => {
  it('drives beyond the old Dipati Ukur corridor and stays on the road network', () => {
    const juanda = BANDUNG_NODES.SIMPANG_DU_SEL;
    const agent = makeAgent(juanda.x, juanda.z, 0);
    beginCityRoute(agent);
    const roads = new Set<string>();
    for (let i = 0; i < 900; i += 1) {
      stepCityTraffic([agent], 0.08);
      const roadId = cityRouteRoadId(agent);
      if (roadId) roads.add(roadId);
      const surface = queryBandungRoadSurface(agent.root.position.x, agent.root.position.z);
      expect(surface.onRoad || surface.onSidewalk).toBe(true);
    }
    expect(roads.size).toBeGreaterThan(1);
    expect(
      agent.root.position.z < -279 ||
      agent.root.position.z > 84 ||
      Math.abs(agent.root.position.x + 40) > 30
    ).toBe(true);
  });

  it('separates overlapping traffic so vehicles cannot pass through each other', () => {
    const a = makeAgent(-40, -80, 0);
    const b = makeAgent(-40, -78.2, 0);
    b.id = 'city-test-car-b';
    a.currentSpeed = 6;
    b.currentSpeed = 5;
    resolveTrafficAgainstTraffic([a, b]);
    const hit = resolveCarObbVsObb(
      { x: a.root.position.x, z: a.root.position.z, yaw: a.root.rotation.y + Math.PI, halfWidth: a.halfWidth, halfLength: a.halfLength },
      { x: b.root.position.x, z: b.root.position.z, yaw: b.root.rotation.y + Math.PI, halfWidth: b.halfWidth, halfLength: b.halfLength }
    );
    expect(hit.hit).toBe(false);
    expect(a.currentSpeed).toBeLessThan(2);
    expect(b.currentSpeed).toBeLessThan(2);
  });

  it('stops before a player standing in the lane', () => {
    const agent = makeAgent(-40, -90, 0);
    beginCityRoute(agent);
    const player = { x: agent.root.position.x, groundY: 0, z: agent.root.position.z + 6, isRagdoll: false };
    for (let i = 0; i < 50; i += 1) stepCityTraffic([agent], 0.08, player, 0.5);
    expect(agent.currentSpeed).toBeLessThan(0.5);
    expect(Math.hypot(agent.root.position.x - player.x, agent.root.position.z - player.z)).toBeGreaterThan(1.4);
  });
});
