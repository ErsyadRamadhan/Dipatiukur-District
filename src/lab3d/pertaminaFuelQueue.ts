import * as THREE from 'three';
import { PERTAMINA_PUMPS, type FuelPump } from './fuelStations';
import { getDipatiUkurStorefrontLots } from './dipatiUkurStorefrontLayout';
import { BANDUNG_ROAD_SEGMENTS, DAGO_WEST_LOTS, queryBandungRoadSurface } from './BandungRoadNetwork';
import { SEKELOA_SOUTH_MOUTH_M, SPBU_CENTER_M, SPBU_INLET_M } from './sekeloaJunctionLayout';
import {
  isTrafficAgentInactive,
  seatTrafficAgentOnGround,
  type TrafficAgent,
  type TrafficPlayerInput,
  type TrafficVehicleObstacle,
} from './StreetTrafficSystem';
import { integrateTrafficSpeed, trafficSpeedForGap } from './trafficBraking';

type StationId = FuelPump['station'];
type GateId = 'MASUK' | 'KELUAR';
type GateDepth = 'lane' | 'mouth' | 'ramp' | 'pad';
type PathPoint = { x: number; z: number };

const sekeloaLot = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS).find((lot) => lot.name === 'SPBU-Sekeloa')!;
const sekeloaRoad = BANDUNG_ROAD_SEGMENTS.find((seg) =>
  seg.fromNodeId === 'SEKELOA_UPPER_S' && seg.toNodeId === 'DU_MID_CURVE'
)!;
const dagoLot = DAGO_WEST_LOTS.find((lot) => lot.id === 'spbu')!;
const dagoRoad = dagoLot.segment;

const SEKELOA_SIDE = Math.sign(
  (sekeloaLot.x - sekeloaRoad.ax) * sekeloaRoad.dirZ - (sekeloaLot.z - sekeloaRoad.az) * sekeloaRoad.dirX
) || 1;
const DAGO_SIDE = -1;

const SEKELOA_GATES: Record<GateId, number> = {
  KELUAR: (SPBU_CENTER_M - 10.5 - SEKELOA_SOUTH_MOUTH_M + SPBU_CENTER_M - 4 - SEKELOA_SOUTH_MOUTH_M) / 2,
  MASUK: SPBU_INLET_M - SEKELOA_SOUTH_MOUTH_M,
};
const DAGO_GATES: Record<GateId, number> = {
  MASUK: dagoLot.along + 12,
  KELUAR: dagoLot.along - 14,
};

const cooldown = { Sekeloa: 18, Dago: 18 };
const active = { Sekeloa: false, Dago: false };
let forcedStation: StationId | null = null;

function wrapAngle(delta: number): number {
  let value = delta;
  while (value > Math.PI) value -= Math.PI * 2;
  while (value < -Math.PI) value += Math.PI * 2;
  return value;
}

function roadPoint(
  road: typeof sekeloaRoad,
  along: number,
  lat: number,
  side: number
): PathPoint {
  return {
    x: road.ax + road.dirX * along + road.dirZ * side * lat,
    z: road.az + road.dirZ * along - road.dirX * side * lat,
  };
}

function roadAlong(road: typeof sekeloaRoad, x: number, z: number): number {
  return (x - road.ax) * road.dirX + (z - road.az) * road.dirZ;
}

function stationRoad(station: StationId) {
  return station === 'Sekeloa'
    ? { road: sekeloaRoad, side: SEKELOA_SIDE, gates: SEKELOA_GATES, roadId: sekeloaRoad.roadId }
    : { road: dagoRoad, side: DAGO_SIDE, gates: DAGO_GATES, roadId: dagoRoad.roadId };
}

function gateLat(station: StationId, depth: GateDepth): number {
  const { road } = stationRoad(station);
  if (depth === 'lane') return road.halfWidth - 1.35;
  if (depth === 'mouth') return road.halfWidth + 0.25;
  if (depth === 'ramp') return road.halfWidth + road.sidewalkWidth * 0.5;
  return road.halfWidth + road.sidewalkWidth + 1.35;
}

export function pertaminaGatePoint(station: StationId, gate: GateId, depth: GateDepth): PathPoint {
  const info = stationRoad(station);
  return roadPoint(info.road, info.gates[gate], gateLat(station, depth), info.side);
}

export interface FuelStop {
  station: StationId;
  phase: 'GO' | 'WAIT' | 'LEAVE';
  waitSec: number;
  // Signed distance from the dispenser. Negative while approaching.
  distance: number;
  exitDistance: number;
  yieldDistance: number;
  path: THREE.CatmullRomCurve3;
  length: number;
}

export function queuePump(station: StationId) {
  return PERTAMINA_PUMPS.find(p => p.station === station && p.number === (station === 'Sekeloa' ? 3 : 1))!;
}

// Peers already receive the remaining seconds. A shared duration lets a late
// observer join the nozzle animation at the correct stage without extra data.
export const serviceSeconds = (agent: Pick<TrafficAgent, 'kind'>) => agent.kind === 'MOTOR' ? 6.8 : 9.2;
export type FuelCustomer = {agent: TrafficAgent; remaining: number};

function routePoints(station: StationId) {
  const info = stationRoad(station);
  const { road, gates, side } = info;
  const lane = (along: number) => roadPoint(road, along, road.halfWidth * 0.42, side);
  const gate = (id: GateId, depth: GateDepth) => pertaminaGatePoint(station, id, depth);
  const pump = queuePump(station);
  // Local coordinates along the island, using the same transform as fuelStations.
  function pad(across: number, back: number) {
    const x = across + (station === 'Sekeloa' ? 1.03 : 1.8);
    const depth = back - (station === 'Sekeloa' ? 19 : 18.6);
    const c = Math.cos(pump.yaw), s = Math.sin(pump.yaw);
    return { x: pump.x + c * x - s * depth, z: pump.z - s * x - c * depth };
  }
  const entry = [
    lane(gates.MASUK - side * 5.5),
    roadPoint(road, gates.MASUK - side * 2.3, road.halfWidth - 2.1, side),
    gate('MASUK', 'mouth'), gate('MASUK', 'pad'),
  ];
  const exit = [
    gate('KELUAR', 'pad'), gate('KELUAR', 'mouth'),
    roadPoint(road, gates.KELUAR + side * 2.3, road.halfWidth - 2.1, side),
    lane(gates.KELUAR + side * 5.5),
  ];
  // Sekeloa has a transverse aisle between rows 2 and 3. Dago has continuous
  // pump islands, so traffic must go around the far ends before turning out.
  if (station === 'Sekeloa') {
    entry.push(pad(-5.4, 5), pad(-4.2, 10), pad(-4.2, 15), pad(-4.2, 19));
    exit.unshift(pad(-3.5, 22), pad(-1.5, 23), pad(2, 23), pad(4.8, 21.5),
      pad(5.7, 18), pad(6, 10), pad(7, 5));
  } else {
    entry.push(pad(-12, 2), pad(-10.8, 6.7), pad(-6.2, 9.6), pad(-1, 11),
      pad(0.9, 14.3), pad(1.1, 18.6));
    exit.unshift(pad(1.1, 24), pad(2, 28.2), pad(5, 29.8), pad(8.8, 29.6),
      pad(10.5, 27), pad(10.7, 22), pad(14, 18), pad(14, 10), pad(14, 2));
  }
  return { entry, exit, lane };
}

function curve(points: PathPoint[]) {
  return new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p.x, 0, p.z)));
}

// The rest of the driveway is identical on every client. Rebuild it once at
// handoff from the two variable endpoints instead of transmitting a Three curve.
export function restoreFuelQueue(agent: TrafficAgent, state: number[]) {
  const [site,phase,waitSec,distance,x,z,endX,endZ] = state;
  if (state.length !== 8 || !state.every(Number.isFinite) || ![0,1].includes(site) ||
      ![0,1,2].includes(phase) || waitSec>11 || waitSec<0 || Math.abs(distance)>300) return;
  const station = site ? 'Dago' : 'Sekeloa';
  const {entry,exit} = routePoints(station);
  const path = curve([{x,z}, ...entry, ...exit, {x:endX,z:endZ}]);
  path.arcLengthDivisions = (path.points.length-1)*12;
  const lengths=path.getLengths(), length=path.getLength(), offset=lengths[entry.length*12];
  if (length>500 || distance < -offset-.1 || distance > length-offset+.1) return;
  agent.fuelStop={station,phase:phase===0?'GO':phase===1?'WAIT':'LEAVE',waitSec,distance,
    exitDistance:length-offset,yieldDistance:lengths[(entry.length+exit.length-3)*12]-offset,length,path};
  active[station]=true;
}

export function pertaminaApproach(station: StationId, upstream: number) {
  const { road, side, gates } = stationRoad(station);
  const p = roadPoint(road, gates.MASUK - side * upstream, road.halfWidth * 0.42, side);
  return { ...p, yaw: Math.atan2(side * road.dirX, side * road.dirZ) };
}

export function startPertaminaQueue(agents: readonly TrafficAgent[], station: StationId): number {
  const { road, gates, side } = stationRoad(station);
  const candidates: { agent: TrafficAgent; upstream: number }[] = [];
  for (const agent of agents) {
    if (!agent.roamCity || agent.fuelStop || isTrafficAgentInactive(agent) || agent.emergencyRole ||
        (agent.riderState && agent.riderState !== 'RIDING') || agent.cityRoute?.turn) continue;
    const { x, z } = agent.root.position;
    const upstream = (gates.MASUK - roadAlong(road, x, z)) * side;
    const lateral = ((x - road.ax) * road.dirZ - (z - road.az) * road.dirX) * side;
    const align = side * (Math.sin(agent.root.rotation.y) * road.dirX + Math.cos(agent.root.rotation.y) * road.dirZ);
    const brakingRoom = Math.max(7, 5.5 + (agent.currentSpeed ** 2 - 4.4 ** 2) / 7.6);
    if (upstream < brakingRoom || upstream > 55 || lateral < 0.5 ||
        lateral > road.halfWidth || align < 0.85) continue;
    if (queryBandungRoadSurface(x, z).roadId !== road.roadId) continue;
    candidates.push({ agent, upstream });
  }
  if (!candidates.length) return 0;
  candidates.sort((a, b) => a.upstream - b.upstream);
  const { entry, exit, lane } = routePoints(station);
  let count = 0, tail = -Infinity;
  for (const { agent, upstream } of candidates) {
    if (count === 3) break;
    if (upstream - tail < agent.halfLength + 0.65) continue;
    // End the lead car farther down the same lane, leaving room for the next merge.
    const destination = gates.KELUAR + side * (21 - 6 * count);
    const path = curve([agent.root.position, ...entry, ...exit, lane(destination)]);
    path.arcLengthDivisions = (path.points.length - 1) * 12;
    const lengths = path.getLengths();
    const length = lengths[lengths.length - 1];
    const distance = -lengths[entry.length * 12];
    agent.fuelStop = { station, phase: 'GO', waitSec: serviceSeconds(agent), distance,
      exitDistance: length + distance,
      yieldDistance: lengths[(entry.length + exit.length - 3) * 12] + distance,
      length, path };
    agent.cityRoute = undefined;
    tail = upstream + agent.halfLength;
    count++;
  }
  if (count) active[station] = true;
  return count;
}

const point = new THREE.Vector3();
const ahead = new THREE.Vector3();

function advance(agent: TrafficAgent, agents: readonly TrafficAgent[], dt: number,
  player?: TrafficPlayerInput, obstacles?: readonly TrafficVehicleObstacle[]) {
  const stop = agent.fuelStop!;
  if (stop.phase === 'WAIT') {
    agent.currentSpeed = 0;
    stop.waitSec -= dt;
    if (stop.waitSec <= 0) stop.phase = 'LEAVE';
    return;
  }
  const { path, distance, exitDistance, length } = stop;
  const leaving = stop.phase === 'LEAVE';
  const remaining = exitDistance - distance;
  const progress = 1 - remaining / length;
  path.getPointAt(Math.min(1, progress + 1.6 / length), ahead);
  const pos = agent.root.position;
  const yaw = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  let clear = leaving ? Infinity : -distance;
  const toYield = stop.yieldDistance - distance;
  const merge = leaving && toYield >= 0 && toYield < 12 ? stationRoad(stop.station) : undefined;
  // Stay on the pad while a vehicle on the near lane would reach KELUAR during our turn.
  function yieldAtExit(x: number, z: number, speed: number, halfLength: number) {
    if (!merge) return;
    const { road, side, gates } = merge;
    const lateral = ((x - road.ax) * road.dirZ - (z - road.az) * road.dirX) * side;
    const upstream = (gates.KELUAR - roadAlong(road, x, z)) * side;
    if (lateral > 0 && lateral < road.halfWidth + 0.25 && upstream > -halfLength - 3 &&
        upstream < speed * 2.1 + halfLength + 3) clear = Math.min(clear, toYield);
  }
  function yieldTo(x: number, z: number, halfWidth: number, halfLength: number) {
    const forward = (x - pos.x) * dx + (z - pos.z) * dz;
    if (forward <= 0 || Math.abs((x - pos.x) * dz - (z - pos.z) * dx) > agent.halfWidth + halfWidth + 0.32) return;
    clear = Math.min(clear, Math.max(0, forward - halfLength - agent.halfLength - 0.8));
  }
  if (player) {
    yieldTo(player.x, player.z, player.vehicleHalfWidth ?? 0.45, player.vehicleHalfLength ?? 0.45);
    yieldAtExit(player.x, player.z, 0, player.vehicleHalfLength ?? 0.45);
  }
  if (obstacles) for (const o of obstacles) {
    if (Math.abs(o.y - pos.y) > 1.8) continue;
    if (!o.isPlayerOccupied) yieldTo(o.x, o.z, o.halfWidth, o.halfLength);
    yieldAtExit(o.x, o.z, Math.abs(o.speed ?? 0), o.halfLength);
  }
  for (const other of agents) {
    if (other === agent || isTrafficAgentInactive(other)) continue;
    if (other.fuelStop?.station === stop.station) {
      const gap = other.fuelStop.distance - distance;
      if (gap > 0) clear = Math.min(clear, Math.max(0, gap - agent.halfLength - other.halfLength - 1.2));
    } else {
      const p = other.root.position;
      yieldTo(p.x, p.z, other.halfWidth, other.halfLength);
      yieldAtExit(p.x, p.z, other.currentSpeed, other.halfLength);
    }
  }
  const turn = wrapAngle(yaw - agent.root.rotation.y);
  const speed = agent.currentSpeed;
  const target = Math.min(4.4 / (1 + 1.8 * Math.abs(turn)), trafficSpeedForGap(clear, speed, 0, dt, 2.5));
  const motion = integrateTrafficSpeed(speed, target, dt, 2.1, 2.5, clear);
  const step = Math.min(motion.distance, remaining);
  agent.currentSpeed = motion.speed;
  if (step < 1e-6) return;
  stop.distance += step;
  path.getPointAt(Math.min(1, progress + step / length), point);
  agent.root.rotation.y += Math.max(-1.65 * dt, Math.min(1.65 * dt, turn));
  pos.x = point.x;
  pos.z = point.z;
  agent.laneX = pos.x;
  seatTrafficAgentOnGround(agent);
  if (!leaving && stop.distance >= -0.001) {
    stop.distance = 0;
    stop.phase = 'WAIT';
    agent.currentSpeed = 0;
  } else if (leaving && remaining - step < 0.001) {
    const { road, side } = stationRoad(stop.station);
    const along = roadAlong(road, pos.x, pos.z);
    agent.cityRoute = { segIndex: BANDUNG_ROAD_SEGMENTS.indexOf(road), forward: side > 0,
      dist: side > 0 ? along : road.length - along, laneOffset: road.halfWidth * 0.42, visits: 0 };
    agent.fuelStop = undefined;
  }
}

export function updatePertaminaFuelQueue(agents: readonly TrafficAgent[], dtSec: number,
  player?: TrafficPlayerInput, obstacles?: readonly TrafficVehicleObstacle[]): void {
  const dt = Math.min(0.08, Math.max(0, dtSec));
  let sekeloa = false, dago = false;
  for (const agent of agents) {
    if (!agent.fuelStop) continue;
    if (isTrafficAgentInactive(agent) || (agent.riderState && agent.riderState !== 'RIDING')) {
      agent.fuelStop = undefined;
      continue;
    }
    advance(agent, agents, dt, player, obstacles);
    if (agent.fuelStop?.station === 'Sekeloa') sekeloa = true;
    if (agent.fuelStop?.station === 'Dago') dago = true;
  }
  for (const station of ['Sekeloa', 'Dago'] as const) {
    if (forcedStation && forcedStation !== station) continue;
    if (station === 'Sekeloa' ? sekeloa : dago) continue;
    if (active[station]) {
      active[station] = false;
      cooldown[station] = 18 + Math.random() * 20;
    }
    cooldown[station] -= dt;
    if (cooldown[station] <= 0 && !startPertaminaQueue(agents, station)) cooldown[station] = 0.5;
  }
}

export function pertaminaFuelQueueActive(): boolean {
  return active.Sekeloa || active.Dago;
}

export function resetPertaminaFuelQueue(station?: StationId): void {
  cooldown.Sekeloa = cooldown.Dago = station ? 0 : 18;
  active.Sekeloa = active.Dago = false;
  forcedStation = station ?? null;
}
