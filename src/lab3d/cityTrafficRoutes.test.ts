import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BANDUNG_NODES, BANDUNG_ROAD_SEGMENTS, queryBandungRoadSurface } from './BandungRoadNetwork';
import { buildCityTrafficSignals, signalAt, signalSetback } from './cityTrafficSignals';
import { beginCityRoute, cityRoutePose, cityRouteRoadId, resolveTrafficAgainstTraffic, stepCityTraffic } from './cityTrafficRoutes';
import { resolveCarObbVsObb } from './DrivableCarController';
import { collideVehicles, driverBody, slideStep, trafficBody, vehicleMass } from './vehicleContact';
import { getCourtyardGroundY } from './labLayout';
import { lowerStreetStation, MARTABAK_LIMIT_M } from './sekeloaLowerStreet';
import type { TrafficAgent, TrafficHornEvent, TrafficVehicleObstacle } from './StreetTrafficSystem';
import { knockDownTrafficMotorcyclist, stepStreetTraffic } from './StreetTrafficSystem';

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
  it('drives NPCs through the Martabak player limit in both directions', () => {
    const segIndex = BANDUNG_ROAD_SEGMENTS.findIndex(s =>
      s.roadId === 'sekeloa' && s.fromNodeId === 'SEKELOA_FORK');
    const seg = BANDUNG_ROAD_SEGMENTS[segIndex];
    for (const forward of [true, false]) {
      const car = makeAgent(0, 0, 0);
      const atShop = forward ? MARTABAK_LIMIT_M : seg.length - MARTABAK_LIMIT_M;
      beginCityRoute(car, { segIndex, forward, dist: atShop - 3 });
      for (let i = 0; i < 36; i++) stepCityTraffic([car], .05, undefined, .5, i * .05);
      const { x, z } = car.root.position;
      expect((lowerStreetStation(x, z) - MARTABAK_LIMIT_M) * (forward ? 1 : -1)).toBeGreaterThan(2);
    }
  });

  it('continues downhill into Sekeloa and reserves the uphill ramp for outbound traffic', () => {
    for (const forward of [true, false]) {
      const segIndex = BANDUNG_ROAD_SEGMENTS.findIndex(s => forward
        ? s.toNodeId === 'SEKELOA_FORK' : s.fromNodeId === 'SEKELOA_FORK' && s.roadId === 'sekeloa');
      for (let i = 0; i < 16; i++) {
        const car = makeAgent(0, 0, 0);
        car.id = 'sekeloa-' + i;
        beginCityRoute(car, { segIndex, forward, dist: BANDUNG_ROAD_SEGMENTS[segIndex].length - 5 });
        stepCityTraffic([car], .05, undefined, .5, 1);
        expect(BANDUNG_ROAD_SEGMENTS[car.cityRoute!.next!.segIndex].roadId)
          .toBe(forward ? 'sekeloa' : 'sekeloa-up');
      }
    }
  });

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
    // The shallowest separation axis is lateral. No forward momentum is lost.
    expect(a.currentSpeed).toBe(6);
    expect(b.currentSpeed).toBe(5);
  });

  it('transfers momentum in proportion to mass and only while closing', () => {
    const van = {speed:15,yaw:Math.PI};
    const hatch = makeAgent(0,0,0);
    hatch.carModel = 'HATCHBACK';
    hatch.currentSpeed = 0;
    const hit = () => collideVehicles(driverBody(van,vehicleMass.VAN),trafficBody(hatch),0,-1);
    expect(hit()).toBe(15);
    expect(hatch.currentSpeed).toBeGreaterThan(15-van.speed);
    expect(van.speed*vehicleMass.VAN+hatch.currentSpeed*vehicleMass.HATCHBACK)
      .toBeCloseTo(15*vehicleMass.VAN);
    expect(hit()).toBe(0);
  });

  it('dissipates sideways impact speed over braking distance independent of frame rate', () => {
    for (const dt of [.08,1/60]) {
      const v = {x:6.5,z:0};
      let distance = 0;
      for (let i=0;i<80;i++) distance += slideStep(v,dt).dx;
      expect(distance).toBeCloseTo(3.25);
      expect(v.x).toBe(0);
    }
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
  it('fits a motor into a narrow opening between two static rows without touching their flanks', () => {
    const bike = juandaCar('selip', 115);
    bike.kind = 'MOTOR';
    bike.halfLength = .98;
    bike.halfWidth = .34;
    bike.currentSpeed = 0;
    const route = bike.cityRoute!;
    const start = route.dist;
    const agents = [bike];
    for (const lane of [1.4, 4.03, 6.66, 9.29]) {
      for (const ahead of [3.87, 8.6]) {
        const car = juandaCar('park' + agents.length, 115 - ahead);
        car.cityRoute!.laneOffset = lane;
        const pose = cityRoutePose(car.cityRoute!);
        car.root.position.set(pose.x, getCourtyardGroundY(pose.x, pose.z), pose.z);
        car.roamCity = false;
        car.currentSpeed = 0;
        agents.push(car);
      }
    }
    route.laneOffset = 4.03;
    const pos = cityRoutePose(route);
    bike.root.position.set(pos.x, getCourtyardGroundY(pos.x, pos.z), pos.z);
    for (let i = 0; i < 180; i++) {
      stepCityTraffic(agents, .05, undefined, .7, 1);
      if (route.dist > start + 1 && route.dist < start + 10) {
        expect(Math.min(...[2.715, 5.345].map(x => Math.abs(x - route.laneOffset)))).toBeLessThan(.15);
      }
    }
    expect(route.dist - start).toBeGreaterThan(13);
  });

  it.each(['AMBULANCE', 'POLICE'] as const)('dispatches %s along a connected approach and stops at the incident', role => {
    const unit = juandaCar('response', 30);
    unit.cityRoute = undefined;
    unit.emergencyRole = role;
    unit.emergencyActive = false;
    unit.emergencyStandbySec = 100;
    const incident = juandaCar('incident', 85);
    incident.roamCity = false;
    incident.currentSpeed = 0;
    const p = incident.root.position;
    p.y = getCourtyardGroundY(p.x, p.z);
    const player = { x: p.x + 8, z: p.z, groundY: p.y, isRagdoll: false };
    stepCityTraffic([unit, incident], .05, player);
    expect(unit.emergencyActive).toBe(false);
    if (role === 'AMBULANCE') { incident.kind = 'MOTOR'; incident.riderState = 'DOWN'; }
    else incident.postHitStopSec = 2;
    for (let i = 0; i < 10; ++i) stepCityTraffic([unit, incident], .05, player, .4, 1);
    expect(unit.emergencySirenActive).toBe(true);
    expect(unit.root.position.distanceTo(p)).toBeGreaterThan(50);
    let heard = false;
    for (let i = 0; i < 500 && unit.emergencySirenActive; i++) {
      const result = stepStreetTraffic([unit], .05, player);
      heard ||= result.nearestEmergency?.role === role;
      stepCityTraffic([unit, incident], .05, player, .4, 1);
    }
    expect(heard).toBe(true);
    expect(unit.root.position.distanceTo(p)).toBeLessThan(12);
    expect(unit.currentSpeed).toBeLessThan(.5);
    expect(unit.emergencySirenActive).toBe(false);
    expect(unit.emergencyDispatchCount).toBe(1);
  });

  it('gives an approaching emergency unit a clear lane on a city route', () => {
    const car = juandaCar('yield', 115);
    const unit = juandaCar('emergency', 135);
    unit.emergencyRole = 'AMBULANCE';
    unit.emergencyActive = unit.emergencySirenActive = true;
    unit.currentSpeed = 13;
    const lane = car.cityRoute!.laneOffset;
    for (let t = 0; t < 60; ++t) stepCityTraffic([car, unit], .05, undefined, .4, 1);
    expect(car.cityRoute!.laneOffset - lane).toBeGreaterThan(1.7);
    expect(car.cityRoute!.laneOffset + car.halfWidth).toBeLessThan(BANDUNG_ROAD_SEGMENTS[car.cityRoute!.segIndex].halfWidth);
  });

  it('keeps a roaming motorcycle and rider at the crash site through remount', () => {
    const bike = juandaCar('roaming-bike',110);
    bike.kind = 'MOTOR';
    bike.riderGroup = new THREE.Group();
    bike.seatedRiderGroup = new THREE.Group();
    const start = bike.root.position.clone();
    bike.roadMinX = start.x + 100;
    bike.roadMaxX = start.x + 110;
    bike.minZ = start.z + 200;
    bike.maxZ = start.z + 300;
    expect(knockDownTrafficMotorcyclist(bike,start.x-1,start.z,9)).toBe(true);
    for (let i=0;i<300;i++) {
      const { x,z } = bike.root.position;
      stepStreetTraffic([bike],.04);
      stepCityTraffic([bike],.04);
      expect(bike.root.visible).toBe(true);
      expect(Math.hypot(bike.root.position.x-x,bike.root.position.z-z)).toBeLessThan(.13);
      if (bike.riderState === 'RIDING') break;
      expect(bike.riderGroup.visible).toBe(true);
      expect(bike.riderGroup.position.length()).toBeLessThan(10);
    }
    expect(bike.riderState).toBe('RIDING');
    expect(bike.seatedRiderGroup.visible).toBe(true);
  });
  it.each(['CAR','MOTOR'] as const)('brakes before a sudden cut-in without freezing (%s)', kind => {
    const agent = juandaCar('following',110);
    agent.kind = kind;
    if (kind === 'MOTOR') { agent.halfLength = 1; agent.halfWidth = .35; }
    agent.currentSpeed = 12;
    const {x,z,yaw} = cityRoutePose(agent.cityRoute!);
    const ahead = agent.halfLength + 2 + 2.5;
    const player = {x:x+Math.sin(yaw)*ahead,z:z+Math.cos(yaw)*ahead,groundY:agent.root.position.y,
      isRagdoll:false,inVehicle:true,vehicleHalfWidth:.9,vehicleHalfLength:2,
      vehicleSpeed:0,vehicleYaw:yaw+Math.PI};
    for (let i=0;i<4;i++) {
      const before = agent.currentSpeed;
      stepCityTraffic([agent],.05,player);
      expect(agent.currentSpeed).toBeLessThan(before);
      expect(agent.currentSpeed).toBeGreaterThanOrEqual(before-.451);
    }
    expect(Math.hypot(agent.root.position.x-x,agent.root.position.z-z)).toBeGreaterThan(2);
  });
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
    expect(signalAt('SIMPANG_DAGO', 'siliwangi', 21.99)).toBe('red');
    expect(signalAt('SIMPANG_DAGO', 'siliwangi', 22)).toBe('redAmber');
    expect(signalAt('SIMPANG_DAGO', 'siliwangi', 23)).toBe('green');
    signals.dispose();
  });

  it('holds traffic at the BCA crossing before the sweep into Pasupati and releases on green', () => {
    const segIndex = BANDUNG_ROAD_SEGMENTS.findIndex(s =>
      s.roadId === 'ir-h-juanda' && s.toNodeId === 'SIMPANG_DU_SEL');
    const seg = BANDUNG_ROAD_SEGMENTS[segIndex];
    const car = makeAgent(0, 0, 0);
    beginCityRoute(car, { segIndex, forward: true, dist: seg.length - 72 });
    car.currentSpeed = 13;
    for (let i = 0; i < 160; i++) stepCityTraffic([car], .05, undefined, .25, 12 + i * .05);
    const line = signalSetback(seg.length, seg.toNodeId, seg.roadId);
    expect(line).toBeGreaterThan(40);
    expect(seg.length - car.cityRoute!.dist - car.halfLength).toBeCloseTo(line, 2);
    expect(car.currentSpeed).toBe(0);
    for (let i = 0; i < 40; i++) stepCityTraffic([car], .05, undefined, .25, 34 + i * .05);
    expect(car.currentSpeed).toBeGreaterThan(0);
    expect(seg.length - car.cityRoute!.dist - car.halfLength).toBeLessThan(line);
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

  it.each([false, true])('finds an open junction exit (all lanes blocked: %s)', allLanesBlocked => {
    const car = juandaCar('find-another-exit', 16.69);
    car.root.position.y = getCourtyardGroundY(car.root.position.x, car.root.position.z);
    car.currentSpeed = 0;
    const original = car.cityRoute!;
    const segIndex = BANDUNG_ROAD_SEGMENTS.findIndex(s =>
      s.fromNodeId === 'SIMPANG_DAGO' && s.roadId === 'ir-h-juanda-north-cap');
    original.next = { segIndex, forward: true, dist: 0, laneOffset: 2.94, visits: 1 };
    const blocked = cityRoutePose({ ...original.next, dist: 10.5 });
    const wreck: TrafficVehicleObstacle = {
      id: 'blocked-exit', x: blocked.x, z: blocked.z, y: getCourtyardGroundY(blocked.x, blocked.z),
      yaw: blocked.yaw, halfWidth: allLanesBlocked ? 6 : 0.9, halfLength: 2, isCar: true, speed: 0,
    };
    for (let i = 0; i < 20; i++) {
      stepCityTraffic([car], .05, undefined, .4, 45 + i * .05, undefined, [wreck]);
      expect(car.currentSpeed).toBe(0);
    }
    if (!allLanesBlocked) expect(original.exitLane).toBeDefined();
    for (let i = 0; i < 240 && car.cityRoute === original; i++) {
      stepCityTraffic([car], 0.05, undefined, 0.4, 46 + i * .05, undefined, [wreck]);
      const { x, z } = car.root.position;
      expect(resolveCarObbVsObb({ x, z, yaw: car.root.rotation.y + Math.PI,
        halfWidth: car.halfWidth, halfLength: car.halfLength }, wreck).hit).toBe(false);
    }
    expect(car.cityRoute).not.toBe(original);
    if (allLanesBlocked) expect(car.cityRoute!.segIndex).not.toBe(segIndex);
    else {
      expect(car.cityRoute!.segIndex).toBe(segIndex);
      expect(Math.abs(car.cityRoute!.laneOffset - 2.94)).toBeGreaterThan(1.8);
    }
  });

  it('keeps a denied green behind the painted bar and waits for the next green', () => {
    const car = juandaCar('blocked-green', 16.69);
    car.currentSpeed = 0;
    car.root.position.y = getCourtyardGroundY(car.root.position.x, car.root.position.z);
    const route = car.cityRoute!;
    const start = route.dist;
    const segIndex = BANDUNG_ROAD_SEGMENTS.findIndex(s =>
      s.fromNodeId === 'SIMPANG_DAGO' && s.roadId === 'ir-h-juanda-north-cap');
    route.next = { segIndex, forward: true, dist: 0, laneOffset: route.laneOffset, visits: 1 };
    const exit = cityRoutePose({ ...route.next, dist: 11 });
    const wreck = { ...exit, id: 'wreck', y: getCourtyardGroundY(exit.x, exit.z),
      halfWidth: 8, halfLength: 2, isCar: true };
    for (let i = 0; i < 100; i++) {
      stepCityTraffic([car], .05, undefined, .5, 16 + i * .05, undefined, [wreck]);
      expect(route.dist, `frame ${i}`).toBeCloseTo(start, 5);
    }
    // A bumper nudged across the paint by the queue is still waiting for a green.
    route.dist += .08;
    for (let i = 0; i < 40; i++) stepCityTraffic([car], .05, undefined, .5, 21 + i * .05);
    expect(route.dist).toBeCloseTo(start + .08, 5);
    stepCityTraffic([car], .05, undefined, .5, 46);
    expect(car.currentSpeed).toBeGreaterThan(0);
  });

  it('releases side-by-side DU traffic into Siliwangi on green and clears the junction after a phase change', () => {
    const segIndex = BANDUNG_ROAD_SEGMENTS.findIndex(s =>
      s.roadId === 'dipati-ukur-north' && s.toNodeId === 'SIMPANG_DAGO');
    const exit = BANDUNG_ROAD_SEGMENTS.findIndex(s => s.roadId === 'siliwangi' && s.fromNodeId === 'SIMPANG_DAGO');
    const seg = BANDUNG_ROAD_SEGMENTS[segIndex];
    const queue = [1.4, 2.72, 3.6].map((laneOffset, i) => {
      const agent = makeAgent(0, 0, 0);
      agent.id = 'du-' + i;
      if (i) { agent.kind = 'MOTOR'; agent.halfLength = .98; agent.halfWidth = .34; }
      agent.currentSpeed = 0;
      agent.cityRoute = { segIndex, forward: true, laneOffset, visits: 0,
        dist: seg.length - signalSetback(seg.length, 'SIMPANG_DAGO') - agent.halfLength,
        next: { segIndex: exit, forward: true, dist: 0, laneOffset: 2.2, visits: 1 } };
      const pose = cityRoutePose(agent.cityRoute);
      agent.root.position.set(pose.x, getCourtyardGroundY(pose.x, pose.z), pose.z);
      agent.root.rotation.y = pose.yaw;
      return agent;
    });
    for (let i = 0; i < 20; i++) stepCityTraffic(queue, .05, undefined, .5, 22 + i * .05);
    expect(queue.every(a => a.currentSpeed === 0)).toBe(true);
    stepCityTraffic(queue, .05, undefined, .5, 23);
    expect(queue.every(a => a.currentSpeed > 0)).toBe(true);
    for (let i = 1; i < 20; i++) stepCityTraffic(queue, .05, undefined, .5, 23 + i * .05);
    expect(queue[0].currentSpeed).toBeGreaterThan(3.5);
    // The two closely spaced bikes still respect their side clearance.
    expect(queue[1].currentSpeed).toBeGreaterThan(4.2);
    expect(queue[2].currentSpeed).toBeGreaterThan(4.2);
    for (let i = 0; i < 120; i++) stepCityTraffic(queue, .05, undefined, .5, 45 + i * .05);
    expect(queue.every(a => a.cityRoute!.segIndex === exit)).toBe(true);
  });

  it('passes the green to a free lane if the first turn is stuck behind a pedestrian', () => {
    const turn = juandaCar('blocked-turn', 16.69);
    const straight = juandaCar('free-through', 16.72);
    turn.cityRoute!.laneOffset = 1.4;
    straight.cityRoute!.laneOffset = 3.5;
    for (const agent of [turn, straight]) {
      const route = agent.cityRoute!;
      const road = agent === turn ? 'siliwangi' : 'ir-h-juanda-north-cap';
      const segIndex = BANDUNG_ROAD_SEGMENTS.findIndex(s => s.fromNodeId === 'SIMPANG_DAGO' && s.roadId === road);
      route.next = { segIndex, forward: true, dist: 0, laneOffset: route.laneOffset, visits: 1 };
      const pose = cityRoutePose(route);
      agent.root.position.set(pose.x, getCourtyardGroundY(pose.x, pose.z), pose.z);
      agent.currentSpeed = 0;
    }
    const ped = cityRoutePose({ ...turn.cityRoute!, dist: turn.cityRoute!.dist + 2.9 });
    for (let i = 0; i < 40; i++) stepCityTraffic([turn, straight], .05, undefined, .5, 1 + i * .05, [ped]);
    expect(turn.currentSpeed).toBe(0);
    expect(straight.currentSpeed).toBeGreaterThan(1);
    for (let i = 0; i < 200; i++) stepCityTraffic([turn, straight], .05, undefined, .5, 3 + i * .05);
    expect(cityRouteRoadId(turn)).toBe('siliwangi');
  });

  it('releases a queue smoothly regardless of frame rate or agent order', () => {
    const exit = BANDUNG_ROAD_SEGMENTS.findIndex(s =>
      s.fromNodeId === 'SIMPANG_DAGO' && s.roadId === 'ir-h-juanda-north-cap');
    function run(fps: number, reverse: boolean) {
      const dt = 1 / fps;
      const queue = Array.from({ length: 7 }, (_, i) => {
        const car = juandaCar('convoy-' + i, 16.69 + i * (4.08 + .85));
        car.currentSpeed = 0;
        car.root.position.y = getCourtyardGroundY(car.root.position.x, car.root.position.z);
        const route = car.cityRoute!;
        route.next = { segIndex: exit, forward: true, dist: 0, laneOffset: route.laneOffset, visits: 1 };
        return car;
      });
      const agents = reverse ? [...queue].reverse() : queue;
      const starts = queue.map(() => -1);
      const initial = queue.map(a => a.root.position.clone());
      let minGap = Infinity, maxBrake = 0;
      for (let tick = -fps; tick < fps * 11; tick++) {
        const before = queue.map(a => a.currentSpeed);
        stepCityTraffic(agents, dt, undefined, .5, 46 + tick * dt);
        for (const [i, car] of queue.entries()) {
          if (car.currentSpeed > .01 && starts[i] < 0) starts[i] = tick * dt;
          if (i) minGap = Math.min(minGap, car.root.position.distanceTo(queue[i - 1].root.position) - 4.08);
          if (tick >= 0) maxBrake = Math.max(maxBrake, (before[i] - car.currentSpeed) / dt);
        }
      }
      expect(Math.min(...starts)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...starts)).toBeLessThan(.55);
      expect(starts[1]).toBeGreaterThan(starts[0]);
      expect(minGap).toBeGreaterThan(.6);
      expect(maxBrake).toBeLessThan(1);
      expect(queue.every(a => a.cityRoute!.visits > 0 || a.cityRoute!.turn?.next.segIndex === exit)).toBe(true);
      expect(queue.at(-1)!.currentSpeed).toBeGreaterThan(5);
      return queue.map((a, i) => a.root.position.distanceTo(initial[i]));
    }
    const reference = run(60, false);
    for (const [fps, reverse] of [[60, true], [30, true], [120, false]] as const) {
      const distances = run(fps, reverse);
      distances.forEach((d, i) => expect(Math.abs(d - reference[i])).toBeLessThan(fps === 60 ? .08 : .65));
    }
  });

  it('lets a turning queue follow the same path without stopping each car at the bar', () => {
    const exit = BANDUNG_ROAD_SEGMENTS.findIndex(s => s.fromNodeId === 'SIMPANG_DAGO' && s.roadId === 'siliwangi');
    const queue = Array.from({ length: 4 }, (_, i) => {
      const car = juandaCar('turn-queue-' + i, 16.69 + i * 4.93);
      car.currentSpeed = 0;
      car.root.position.y = getCourtyardGroundY(car.root.position.x, car.root.position.z);
      car.cityRoute!.next = { segIndex: exit, forward: true, dist: 0, laneOffset: 2, visits: 1 };
      return car;
    });
    let slowest = Infinity, clearance = Infinity;
    for (let tick = -30; tick < 300; tick++) {
      stepCityTraffic(queue, 1 / 30, undefined, .5, 46 + tick / 30);
      for (let i = 1; i < queue.length; i++) {
        const car = queue[i], front = queue[i - 1];
        if (tick >= 45) slowest = Math.min(slowest, car.currentSpeed);
        clearance = Math.min(clearance, car.root.position.distanceTo(front.root.position) - 4.08);
      }
    }
    expect(slowest).toBeGreaterThan(.8);
    expect(clearance).toBeGreaterThan(.2);
    expect(queue.every(a => cityRouteRoadId(a) === 'siliwangi')).toBe(true);
  });

  it('brakes a moving queue to rest on red without closing the bumper clearance', () => {
    const queue = Array.from({ length: 4 }, (_, i) => {
      const car = juandaCar('braking-line-' + i, 65 + i * 17);
      car.currentSpeed = 14;
      car.root.position.y = getCourtyardGroundY(car.root.position.x, car.root.position.z);
      return car;
    });
    const dt = 1 / 30;
    let maxBrake = 0, minGap = Infinity;
    const settled = new Set<TrafficAgent>();
    for (let tick = 0; tick < 480; tick++) {
      const before = queue.map(a => a.currentSpeed);
      stepCityTraffic(queue, dt, undefined, .5, 24 + tick * dt);
      for (const [i, car] of queue.entries()) {
        maxBrake = Math.max(maxBrake, (before[i] - car.currentSpeed) / dt);
        if (i) minGap = Math.min(minGap, queue[i - 1].cityRoute!.dist - car.cityRoute!.dist - 4.08);
        if (settled.has(car)) expect(car.currentSpeed).toBe(0);
        if (car.currentSpeed === 0) settled.add(car);
      }
    }
    expect(settled.size).toBe(queue.length);
    expect(minGap).toBeGreaterThan(.8);
    expect(maxBrake).toBeLessThan(5);
    const front = queue[0].cityRoute!;
    expect(BANDUNG_ROAD_SEGMENTS[front.segIndex].length - front.dist).toBeCloseTo(16.69, 2);
  });

  it('releases parallel cars from the same green stop line without merging them together', () => {
    const inner = juandaCar('green-inner', 16.71);
    const outer = juandaCar('green-outer', 16.74);
    const incoming = inner.cityRoute!.segIndex;
    const outgoing = BANDUNG_ROAD_SEGMENTS.findIndex(s =>
      s.fromNodeId === 'SIMPANG_DAGO' && s.roadId === 'ir-h-juanda-north-cap');
    outer.cityRoute!.laneOffset += 1.76;
    for (const car of [outer, inner]) {
      const route = car.cityRoute!;
      const pose = cityRoutePose(route);
      car.root.position.set(pose.x, getCourtyardGroundY(pose.x, pose.z), pose.z);
      car.root.rotation.y = pose.yaw;
      car.currentSpeed = 0;
      route.next = { segIndex: outgoing, forward: true, dist: 0, laneOffset: route.laneOffset, visits: 1 };
    }
    for (let frame = 0; frame < 200; frame++) {
      stepCityTraffic([outer, inner], .05, undefined, .5, 1);
      const obb = (agent: TrafficAgent) => ({
        x: agent.root.position.x, z: agent.root.position.z, yaw: agent.root.rotation.y + Math.PI,
        halfLength: agent.halfLength, halfWidth: agent.halfWidth,
      });
      expect(resolveCarObbVsObb(obb(inner), obb(outer)).overlap).toBeLessThan(.015);
    }
    expect(outer.cityRoute!.segIndex).not.toBe(incoming);
    expect(inner.cityRoute!.segIndex).not.toBe(incoming);
    expect(Math.min(outer.currentSpeed, inner.currentSpeed)).toBeGreaterThan(2);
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
