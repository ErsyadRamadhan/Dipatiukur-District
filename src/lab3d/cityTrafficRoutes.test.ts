import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BANDUNG_NODES, BANDUNG_ROAD_SEGMENTS, queryBandungRoadSurface } from './BandungRoadNetwork';
import { buildCityTrafficSignals, signalAt, signalSetback } from './cityTrafficSignals';
import { beginCityRoute, cityRoutePose, cityRouteRoadId, resolveTrafficAgainstTraffic, stepCityTraffic } from './cityTrafficRoutes';
import { resolveCarObbVsObb } from './DrivableCarController';
import { getCourtyardGroundY } from './labLayout';
import type { TrafficAgent, TrafficHornEvent, TrafficVehicleObstacle } from './StreetTrafficSystem';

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
      stepCityTraffic([agent], 0.08, undefined, 0.5, i * 0.08);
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

  it('stops before the player motorcycle and does not drive through it', () => {
    const agent = makeAgent(-40, -90, 0);
    beginCityRoute(agent);
    const player = {
      x: agent.root.position.x,
      groundY: 0,
      z: agent.root.position.z + 7,
      isRagdoll: false,
      inVehicle: true,
      vehicleYaw: 0,
      vehicleHalfWidth: 0.29,
      vehicleHalfLength: 0.78,
    };
    for (let i = 0; i < 50; i += 1) stepCityTraffic([agent], 0.08, player, 0.5);
    expect(agent.currentSpeed).toBeLessThan(0.5);
    expect(Math.hypot(agent.root.position.x - player.x, agent.root.position.z - player.z)).toBeGreaterThan(2.2);
  });

  it('runs at city-road speeds on a clear arterial even during the rush-hour wave', () => {
    const open = juandaCar('free-arterial', 155);
    const rushHour = juandaCar(open.id, 155);
    for (let i = 0; i < 100; i++) {
      stepCityTraffic([open], 0.05, undefined, 0.25, 1);
      stepCityTraffic([rushHour], 0.05, undefined, 0.85, 1);
    }
    expect(open.currentSpeed * 3.6).toBeGreaterThan(48);
    expect(open.currentSpeed * 3.6).toBeLessThanOrEqual(70);
    expect(rushHour.currentSpeed * 3.6).toBeGreaterThan(43);
    expect(rushHour.currentSpeed).toBeLessThan(open.currentSpeed);
  });

  it('sets slower speeds on local roads and for angkot on the same arterial', () => {
    const car = juandaCar('same-driver', 155);
    const angkot = juandaCar(car.id, 155);
    angkot.kind = 'ANGKOT';
    const local = makeAgent(0, 0, 0);
    const segIndex = BANDUNG_ROAD_SEGMENTS.findIndex(s => s.category === 'LOCAL' && s.length > 123);
    beginCityRoute(local, { segIndex, forward: true, dist: 12 });
    for (let i = 0; i < 85; i++) {
      for (const agent of [car, angkot, local]) stepCityTraffic([agent], 0.05, undefined, 0.45, 1);
    }
    expect(car.currentSpeed).toBeGreaterThan(angkot.currentSpeed + 3);
    expect(angkot.currentSpeed).toBeGreaterThan(local.currentSpeed);
    expect(local.currentSpeed * 3.6).toBeGreaterThan(20);
    expect(local.currentSpeed * 3.6).toBeLessThanOrEqual(33);
  });

  it('crawls behind a slow queue and accelerates once the lane is clear', () => {
    const follower = juandaCar('queue-follower', 145);
    const leader = juandaCar('moving-queue', 137.85);
    leader.roamCity = false;
    leader.currentSpeed = follower.currentSpeed = 2.5;
    const heading = cityRoutePose(leader.cityRoute!);
    for (let i = 0; i < 60; i++) {
      leader.root.position.x += heading.dirX * leader.currentSpeed * 0.05;
      leader.root.position.z += heading.dirZ * leader.currentSpeed * 0.05;
      stepCityTraffic([follower, leader], 0.05, undefined, 0.85, 1);
    }
    expect(follower.currentSpeed).toBeGreaterThan(1.8);
    expect(follower.currentSpeed).toBeLessThan(3.6);
    for (let i = 0; i < 90; i++) stepCityTraffic([follower], 0.05, undefined, 0.85, 1);
    expect(follower.currentSpeed * 3.6).toBeGreaterThan(38);
  });

  it('keeps accelerating when a distant vehicle is crossing on another approach', () => {
    const car = juandaCar('clear-through-lane', 115);
    car.currentSpeed = 13;
    const crossing = makeAgent(0, 0, 0);
    const crossingSegment = BANDUNG_ROAD_SEGMENTS.findIndex(s => s.roadId === 'teuku-umar');
    beginCityRoute(crossing, { segIndex: crossingSegment, forward: true, dist: 20 });
    const pose = cityRoutePose(car.cityRoute!);
    crossing.root.position.set(pose.x + pose.dirX * 19, car.root.position.y, pose.z + pose.dirZ * 19);
    crossing.root.rotation.y = pose.yaw + Math.PI / 2;
    crossing.currentSpeed = 2;
    stepCityTraffic([car, crossing], 0.08, undefined, 0.25, 1);
    expect(car.currentSpeed).toBeGreaterThan(13);
  });
});

function juandaCar(id: string, distanceToNode: number) {
  const segIndex = BANDUNG_ROAD_SEGMENTS.findIndex(s =>
    s.roadId === 'ir-h-juanda' && s.fromNodeId === 'SIMPANG_DAGO');
  const seg = BANDUNG_ROAD_SEGMENTS[segIndex];
  const route = { segIndex, forward: false, dist: seg.length - distanceToNode,
    laneOffset: seg.halfWidth * 0.42, visits: 0 };
  const { x, z, yaw } = cityRoutePose(route);
  const car = makeAgent(x, z, yaw);
  car.id = id;
  car.cityRoute = route;
  return car;
}

describe('city traffic control', () => {
  it('releases green Juanda traffic while Teuku Umar waits at its red bar', () => {
    function waitingAt(segIndex: number, forward: boolean, room: number) {
      const seg = BANDUNG_ROAD_SEGMENTS[segIndex];
      const route = { segIndex, forward, dist: seg.length - room, laneOffset: seg.halfWidth * .42, visits: 0 };
      const pose = cityRoutePose(route);
      const car = makeAgent(pose.x, pose.z, pose.yaw);
      car.cityRoute = route;
      car.currentSpeed = 0;
      return car;
    }
    const red = waitingAt(BANDUNG_ROAD_SEGMENTS.findIndex(s => s.toNodeId === 'RP_TEUKU_UMAR' &&
      s.fromNodeId === 'JUANDA_TU'), false, 12.04);
    const green = waitingAt(BANDUNG_ROAD_SEGMENTS.findIndex(s => s.toNodeId === 'JUANDA_TU'), true, 14.44);
    green.id = 'green';
    for (let i = 0; i < 40; i++) stepCityTraffic([red, green], .05, undefined, .5, 1);
    expect(red.currentSpeed).toBe(0);
    expect(green.currentSpeed).toBeGreaterThan(2);
  });

  it.each(['CAR', 'MOTOR'] as const)('moves a boxed-in %s past a stopped bumper using the open side', kind => {
    const car = juandaCar('boxed', 120);
    car.kind = kind;
    if (kind === 'MOTOR') { car.halfWidth = .34; car.halfLength = .98; }
    const front = juandaCar('stalled', 120 - car.halfLength - 2.24);
    front.roamCity = false;
    car.currentSpeed = front.currentSpeed = 0;
    const route = car.cityRoute!;
    const side = juandaCar('alongside', 120);
    side.roamCity = false;
    side.currentSpeed = 0;
    side.cityRoute!.laneOffset = route.laneOffset - car.halfWidth - side.halfWidth - .04;
    const pose = cityRoutePose(side.cityRoute!);
    side.root.position.set(pose.x, car.root.position.y, pose.z);
    for (let i = 0; i < 180; i++) stepCityTraffic([car, side, front], .05, undefined, .6, 1);
    expect(route.dist).toBeGreaterThan(front.cityRoute!.dist + car.halfLength + front.halfLength);
  });

  it('leaves a gap for a waiting side road instead of renewing the through queue forever', () => {
    const north = BANDUNG_ROAD_SEGMENTS.findIndex(s => s.toNodeId === 'DU_RP_JUNCTION');
    const south = BANDUNG_ROAD_SEGMENTS.findIndex(s => s.toNodeId === 'DU_BETUAH');
    const branch = BANDUNG_ROAD_SEGMENTS.findIndex(s => s.toNodeId === 'RP_STUB_WEST');
    function approaching(id: string, segIndex: number, room: number) {
      const seg = BANDUNG_ROAD_SEGMENTS[segIndex];
      const route = { segIndex, forward: segIndex === north, dist: seg.length - room,
        laneOffset: seg.halfWidth * .42, visits: 0 };
      const pose = cityRoutePose(route);
      const car = makeAgent(pose.x, pose.z, pose.yaw);
      car.id = id;
      car.cityRoute = { ...route, next: { segIndex: south, forward: true, dist: 0,
        laneOffset: BANDUNG_ROAD_SEGMENTS[south].halfWidth * .42, visits: 1 } };
      return car;
    }
    const crossing = approaching('crossing', north, 8);
    const follower = approaching('follower', north, 14.44);
    const waiting = approaching('waiting', branch, 14.44);
    waiting.cityRoute!.junctionWait = 2;
    follower.currentSpeed = waiting.currentSpeed = 0;
    const cars = [crossing, follower, waiting];
    for (let i = 0; i < 10; i++) stepCityTraffic(cars, .05, undefined, .6, 1);
    expect(follower.currentSpeed).toBeCloseTo(0);
    expect(waiting.currentSpeed).toBeCloseTo(0);
    for (let i = 0; i < 180; i++) stepCityTraffic(cars, .05, undefined, .6, 1);
    // Either legal exit is fine if the first car is still clearing the south lane.
    expect([north, south]).toContain(waiting.cityRoute!.segIndex);
    expect(follower.currentSpeed).toBeGreaterThan(0);
  });

  it('lets both directions of DU cross the unsigned RP junction together', () => {
    const north = BANDUNG_ROAD_SEGMENTS.findIndex(s => s.fromNodeId === 'DU_UNIKOM' && s.toNodeId === 'DU_RP_JUNCTION');
    const south = BANDUNG_ROAD_SEGMENTS.findIndex(s => s.fromNodeId === 'DU_RP_JUNCTION' && s.toNodeId === 'DU_BETUAH');
    const cars = [true, false].map(forward => {
      const segIndex = forward ? north : south;
      const seg = BANDUNG_ROAD_SEGMENTS[segIndex];
      const route = { segIndex, forward, dist: seg.length - 14.44, visits: 0, laneOffset: seg.halfWidth * .42 };
      const pose = cityRoutePose(route);
      const car = makeAgent(pose.x, pose.z, pose.yaw);
      car.id = forward ? 'southbound' : 'northbound';
      car.currentSpeed = 0;
      car.cityRoute = { ...route, next: { ...route, segIndex: forward ? south : north, dist: 0, visits: 1 } };
      return car;
    });
    for (let i = 0; i < 20; i++) stepCityTraffic(cars, .05, undefined, .6, 1);
    for (const car of cars) expect(car.currentSpeed).toBeGreaterThan(1);
  });

  it('keeps conflicting lights red through amber and intersection clearance', () => {
    const signals = buildCityTrafficSignals();
    expect(signalAt('DU_RP_JUNCTION', 'dipati-ukur-existing', 19)).toBeUndefined();
    for (let t = 0; t < 46; t++) {
      signals.update(t);
      const main = signalAt('SIMPANG_DAGO', 'ir-h-juanda', t);
      const cross = signalAt('SIMPANG_DAGO', 'siliwangi', t);
      expect(main === 'red' || cross === 'red').toBe(true);
    }
    expect(signalAt('SIMPANG_DAGO', 'ir-h-juanda', 19)).toBe('amber');
    expect(signalAt('SIMPANG_DAGO', 'siliwangi', 22)).toBe('red');
    expect(signalAt('SIMPANG_DAGO', 'siliwangi', 23)).toBe('green');
    signals.dispose();
  });

  it('stops at the painted line, lights brakes and only rolls wheels while moving', () => {
    const approachDistance = 52;
    const car = juandaCar('red-stop', approachDistance);
    car.currentSpeed = 15;
    const wheel = new THREE.Group(), brake = new THREE.Group();
    car.wheels = [wheel];
    car.brakeLights = [brake];
    for (let i = 0; i < 160; i++) {
      const speed = car.currentSpeed;
      stepCityTraffic([car], 0.05, undefined, 0.25, 24 + i * 0.05);
      expect(speed - car.currentSpeed).toBeLessThanOrEqual(9 * 0.05 + 0.001);
    }
    const route = car.cityRoute!;
    const length = BANDUNG_ROAD_SEGMENTS[route.segIndex].length;
    expect(length - route.dist - car.halfLength).toBeCloseTo(signalSetback(length, 'SIMPANG_DAGO'), 2);
    expect(car.currentSpeed).toBe(0);
    expect(brake.visible).toBe(true);
    expect(wheel.rotation.x * 0.33).toBeCloseTo(
      approachDistance - signalSetback(length, 'SIMPANG_DAGO') - car.halfLength, 2
    );
    const stopped = wheel.rotation.x;
    stepCityTraffic([car], 0.05, undefined, 0.5, 44);
    expect(wheel.rotation.x).toBe(stopped);
    stepCityTraffic([car], 0.05, undefined, 0.5, 46);
    expect(wheel.rotation.x).toBeGreaterThan(stopped);
    expect(car.currentSpeed).toBeGreaterThan(0);
  });

  it.each([
    { kind: 'CAR', dt: 1 / 30 },
    { kind: 'MOTOR', dt: 1 / 60 },
  ] as const)('brakes over multiple frames behind a stopped vehicle ($kind)', ({ kind, dt }) => {
    const vehicle = juandaCar('braking', 110);
    vehicle.kind = kind;
    if (kind === 'MOTOR') {
      vehicle.halfWidth = 0.34;
      vehicle.halfLength = 0.98;
    }
    vehicle.currentSpeed = 16;
    const stopped = juandaCar('queue-tail', 82);
    stopped.roamCity = false;
    stopped.currentSpeed = 0;
    const route = vehicle.cityRoute!;
    if (kind === 'MOTOR') {
      route.laneOffset = BANDUNG_ROAD_SEGMENTS[route.segIndex].halfWidth * 0.55;
      stopped.cityRoute!.laneOffset = route.laneOffset;
    }
    for (const agent of [vehicle, stopped]) {
      const pose = cityRoutePose(agent.cityRoute!);
      agent.root.position.x = pose.x;
      agent.root.position.z = pose.z;
    }
    let brakingFrames = 0;
    let speed = vehicle.currentSpeed;
    const heading = vehicle.root.rotation.y;
    const left = { x: stopped.root.position.x + Math.cos(heading) * 1.6,
      z: stopped.root.position.z - Math.sin(heading) * 1.6, radius: 0.45 };
    const right = { x: stopped.root.position.x - Math.cos(heading) * 1.6,
      z: stopped.root.position.z + Math.sin(heading) * 1.6, radius: 0.45 };
    for (let i = 0; i < 8 / dt; i++) {
      const before = vehicle.root.position.clone();
      stepCityTraffic([vehicle, stopped], dt, undefined, 0.25, 1, [left, right]);
      if (vehicle.currentSpeed < speed) brakingFrames++;
      expect(speed - vehicle.currentSpeed).toBeLessThanOrEqual(9 * dt + 0.001);
      expect(Math.hypot(vehicle.root.position.x - before.x, vehicle.root.position.z - before.z)).toBeLessThanOrEqual(
        (speed + vehicle.currentSpeed) * dt * 0.5 + 0.004
      );
      speed = vehicle.currentSpeed;
    }
    expect(brakingFrames).toBeGreaterThan(30);
    expect(speed).toBe(0);
    const gap = Math.hypot(vehicle.root.position.x - stopped.root.position.x,
      vehicle.root.position.z - stopped.root.position.z) - vehicle.halfLength - stopped.halfLength;
    expect(gap).toBeCloseTo(0.85, 2);
  });

  it.each(['CAR', 'MOTOR'] as const)('passes an angled neighbour with clear space ahead (%s)', kind => {
    const car = juandaCar('clear', 110);
    const other = juandaCar('angled', 109);
    other.kind = kind;
    if (kind === 'MOTOR') { other.halfWidth = .34; other.halfLength = .98; }
    const route = car.cityRoute!;
    const { x, z, dirX, dirZ, yaw } = cityRoutePose(route);
    const offset = car.halfWidth + other.halfWidth + other.halfLength * .16 + .04;
    other.root.position.set(x + dirX + dirZ * offset, car.root.position.y, z + dirZ - dirX * offset);
    other.root.rotation.y = yaw + .16;
    other.roamCity = false;
    car.currentSpeed = other.currentSpeed = 0;
    const start = route.dist;
    for (let i = 0; i < 50; i++) stepCityTraffic([car, other], .05, undefined, .85, 1);
    expect(route.dist - start).toBeGreaterThan(2);
  });

  it.each(['CAR', 'MOTOR'] as const)('keeps a %s moving between close parallel queues', kind => {
    const vehicle = juandaCar('middle', 110);
    vehicle.kind = kind;
    const route = vehicle.cityRoute!;
    if (kind === 'MOTOR') {
      vehicle.halfWidth = .34;
      vehicle.halfLength = .98;
      route.laneOffset = BANDUNG_ROAD_SEGMENTS[route.segIndex].halfWidth * .55;
    }
    const pose = cityRoutePose(route);
    vehicle.root.position.set(pose.x, vehicle.root.position.y, pose.z);
    vehicle.currentSpeed = 0;
    const sides = [-1, 1].map(side => {
      const car = juandaCar('side' + side, 109);
      car.roamCity = false;
      car.currentSpeed = 0;
      const offset = side * (vehicle.halfWidth + car.halfWidth + .1);
      car.root.position.x = pose.x + pose.dirX + pose.dirZ * offset;
      car.root.position.z = pose.z + pose.dirZ - pose.dirX * offset;
      return car;
    });
    const start = route.dist;
    for (let i = 0; i < 50; i++) stepCityTraffic([vehicle, ...sides], .05, undefined, .85, 1);
    expect(route.dist - start).toBeGreaterThan(2);
    expect(route.passLane).toBeUndefined();
  });

  it('passes a stopped car in congestion, stays on its side and merges back', () => {
    const car = juandaCar('pass', 135);
    const slow = juandaCar('slow', 121);
    slow.roamCity = false;
    slow.currentSpeed = 0;
    car.currentSpeed = 2;
    const home = car.cityRoute!.laneOffset;
    const originalSegment = car.cityRoute!.segIndex;
    let maxShift = 0;
    for (let i = 0; i < 280; i++) {
      stepCityTraffic([car, slow], 0.05, undefined, 0.85, 1);
      const offset = car.cityRoute!.laneOffset;
      expect(offset).toBeGreaterThanOrEqual(car.halfWidth);
      maxShift = Math.max(maxShift, Math.abs(offset - home));
      if (car.cityRoute!.segIndex === originalSegment &&
          car.cityRoute!.dist > slow.cityRoute!.dist + 5 && Math.abs(offset - home) < 0.004) break;
    }
    expect(maxShift).toBeGreaterThan(1.7);
    expect(car.cityRoute!.dist).toBeGreaterThan(slow.cityRoute!.dist + 5);
    expect(car.cityRoute!.laneOffset).toBeCloseTo(home);
  });

  it('honks at a blocked lane and goes around a wreck when a side opens', () => {
    const car = juandaCar('blocked-by-wreck', 135);
    const wreckPose = cityRoutePose(juandaCar('wreck', 125).cityRoute!);
    const wreck: TrafficVehicleObstacle = {
      id: 'wreck', x: wreckPose.x, z: wreckPose.z, y: car.root.position.y,
      yaw: wreckPose.yaw + 0.25, halfWidth: 0.85, halfLength: 2.04, isCar: true, speed: 0,
    };
    const blockedSides = [-2.4, 2.4].map((offset, i) => ({
      ...wreck,
      id: 'side-' + i,
      x: wreck.x + wreckPose.dirZ * offset,
      z: wreck.z - wreckPose.dirX * offset,
      halfWidth: 0.8,
    }));
    const horns: TrafficHornEvent[] = [];
    const home = car.cityRoute!.laneOffset;
    for (let i = 0; i < 64; i++) {
      stepCityTraffic([car], 0.05, undefined, 0.4, 1, undefined, [wreck, ...blockedSides], horns);
    }
    expect(car.currentSpeed).toBeLessThan(0.15);
    expect(car.cityRoute!.laneOffset).toBeCloseTo(home);
    expect(horns).toHaveLength(1);
    expect(horns[0].isMotorcycle).toBe(false);

    const wreckDist = juandaCar('wreck', 125).cityRoute!.dist;
    for (let i = 0; i < 220 && car.cityRoute!.dist < wreckDist + 7; i++) {
      stepCityTraffic([car], 0.05, undefined, 0.4, 1, undefined, [wreck, blockedSides[0]], horns);
      const { x, z } = car.root.position;
      expect(resolveCarObbVsObb({ x, z, yaw: car.root.rotation.y + Math.PI,
        halfWidth: car.halfWidth, halfLength: car.halfLength }, wreck).hit).toBe(false);
    }
    expect(car.cityRoute!.dist).toBeGreaterThanOrEqual(wreckDist + 7);
  });

  it('switches to a clear junction exit when the planned one stays blocked', () => {
    const car = juandaCar('find-another-exit', 14.6);
    car.currentSpeed = 0;
    const original = car.cityRoute!;
    const segIndex = BANDUNG_ROAD_SEGMENTS.findIndex(s =>
      s.fromNodeId === 'SIMPANG_DAGO' && s.roadId === 'ir-h-juanda-north-cap');
    original.next = { segIndex, forward: true, dist: 0, laneOffset: 2.94, visits: 1 };
    const blocked = cityRoutePose({ ...original.next, dist: 10.5 });
    const wreck: TrafficVehicleObstacle = {
      id: 'blocked-exit', x: blocked.x, z: blocked.z, y: getCourtyardGroundY(blocked.x, blocked.z),
      yaw: blocked.yaw, halfWidth: 0.9, halfLength: 2, isCar: true, speed: 0,
    };
    for (let i = 0; i < 240 && car.cityRoute === original; i++) {
      stepCityTraffic([car], 0.05, undefined, 0.4, 1, undefined, [wreck]);
    }
    expect(car.cityRoute).not.toBe(original);
    expect(car.cityRoute!.segIndex).not.toBe(segIndex);
  });

  it('lets a bike filter to the front of a red-light queue without crossing the bar', () => {
    const bike = juandaCar('filter-bike', 27.07);
    bike.kind = 'MOTOR';
    bike.halfWidth = 0.34;
    bike.halfLength = 0.98;
    bike.currentSpeed = 0;
    beginCityRoute(bike, bike.cityRoute);
    const front = juandaCar('queue-front', 17.6);
    const rear = juandaCar('queue-rear', 23.2);
    for (const car of [front, rear]) {
      car.roamCity = false;
      car.currentSpeed = 0;
      car.root.position.y = bike.root.position.y;
    }
    const route = bike.cityRoute!;
    const seg = BANDUNG_ROAD_SEGMENTS[route.segIndex];
    const bar = signalSetback(seg.length, 'SIMPANG_DAGO');
    for (let i = 0; i < 190; i++) {
      stepCityTraffic([bike, front, rear], 0.05, undefined, 0.3, 24 + i * 0.05);
      expect(seg.length - bike.cityRoute!.dist - bike.halfLength).toBeGreaterThanOrEqual(bar - 0.01);
    }
    expect(bike.cityRoute!.dist).toBeGreaterThan(front.cityRoute!.dist + 0.5);
    expect(bike.currentSpeed).toBeLessThan(0.1);
    expect(seg.length - bike.cityRoute!.dist - bike.halfLength).toBeCloseTo(bar, 1);
    stepCityTraffic([bike, front, rear], 0.05, undefined, 0.3, 46);
    expect(bike.currentSpeed).toBeGreaterThan(0);
  });
});
