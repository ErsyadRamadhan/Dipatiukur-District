import {
  PERTAMINA_PUMPS,
  type FuelPump,
} from './fuelStations';
import { getDipatiUkurStorefrontLots } from './dipatiUkurStorefrontLayout';
import { BANDUNG_ROAD_SEGMENTS } from './BandungRoadNetwork';
import {
  isTrafficAgentInactive,
  seatTrafficAgentOnGround,
  type TrafficAgent,
} from './StreetTrafficSystem';

const sekeloaLot = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS).find((lot) => lot.name === 'SPBU-Sekeloa')!;

let cooldownSec = 18;
let active = false;

function lotPoint(across: number, back: number): { x: number; z: number } {
  const cos = Math.cos(sekeloaLot.yaw);
  const sin = Math.sin(sekeloaLot.yaw);
  return {
    x: sekeloaLot.x + across * cos - back * sin,
    z: sekeloaLot.z - across * sin - back * cos,
  };
}

function pumpStop(pump: FuelPump, slot: number): { x: number; z: number; yaw: number } {
  const side = pump.station === 'Sekeloa' && pump.number % 2 === 0 ? 1 : -1;
  const x = pump.x + Math.cos(pump.yaw) * side * 2.8;
  const z = pump.z - Math.sin(pump.yaw) * side * 2.8;
  if (slot === 0) return { x, z, yaw: pump.yaw };
  const back = pump.station === 'Sekeloa' ? 4.5 + slot * 5.2 : 3.5 + slot * 5.0;
  return {
    x: x - Math.sin(pump.yaw) * back,
    z: z - Math.cos(pump.yaw) * back,
    yaw: pump.yaw,
  };
}

function stationCenter(station: FuelPump['station']): { x: number; z: number } {
  const pumps = PERTAMINA_PUMPS.filter((pump) => pump.station === station);
  return {
    x: pumps.reduce((sum, pump) => sum + pump.x, 0) / pumps.length,
    z: pumps.reduce((sum, pump) => sum + pump.z, 0) / pumps.length,
  };
}

function exitPoint(station: FuelPump['station']): { x: number; z: number } {
  if (station === 'Sekeloa') return lotPoint(-6, -3);
  const pump = PERTAMINA_PUMPS.find((item) => item.station === 'Dago')!;
  return {
    x: pump.x + Math.sin(pump.yaw) * 10,
    z: pump.z + Math.cos(pump.yaw) * 10,
  };
}

function moveToward(agent: TrafficAgent, x: number, z: number, dt: number, speed: number): boolean {
  const dx = x - agent.root.position.x;
  const dz = z - agent.root.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.55) {
    agent.currentSpeed = 0;
    return true;
  }
  const step = Math.min(dist, speed * dt);
  agent.root.position.x += (dx / dist) * step;
  agent.root.position.z += (dz / dist) * step;
  agent.root.rotation.y = Math.atan2(dx, dz);
  agent.currentSpeed = speed;
  agent.laneX = agent.root.position.x;
  seatTrafficAgentOnGround(agent);
  return false;
}

function startQueue(agents: readonly TrafficAgent[]): void {
  const station: FuelPump['station'] = Math.random() < 0.62 ? 'Sekeloa' : 'Dago';
  const center = stationCenter(station);
  const pumps = PERTAMINA_PUMPS.filter((pump) => pump.station === station);
  const pump = pumps[Math.floor(Math.random() * pumps.length)];
  const exit = exitPoint(station);
  const candidates = agents
    .filter((agent) =>
      agent.roamCity &&
      !agent.fuelStop &&
      !isTrafficAgentInactive(agent) &&
      (agent.kind !== 'MOTOR' || !agent.riderState || agent.riderState === 'RIDING')
    )
    .map((agent) => ({
      agent,
      dist: Math.hypot(agent.root.position.x - center.x, agent.root.position.z - center.z),
    }))
    .filter((item) => item.dist < 120)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 2 + Math.floor(Math.random() * 3));
  if (candidates.length < 2) {
    cooldownSec = 12;
    return;
  }
  candidates.forEach((item, slot) => {
    const stop = pumpStop(pump, slot);
    item.agent.fuelStop = {
      phase: 'GO',
      x: stop.x,
      z: stop.z,
      yaw: stop.yaw,
      waitSec: 7 + Math.random() * 9,
      exitX: exit.x,
      exitZ: exit.z,
    };
    item.agent.cityRoute = undefined;
  });
  active = true;
}

export function updatePertaminaFuelQueue(agents: readonly TrafficAgent[], dtSec: number): void {
  const dt = Math.min(0.08, Math.max(0, dtSec));
  const queued = agents.filter((agent) => agent.fuelStop);
  if (queued.length === 0) {
    active = false;
    cooldownSec -= dt;
    if (cooldownSec <= 0) startQueue(agents);
    return;
  }
  active = true;
  for (const agent of queued) {
    const stop = agent.fuelStop!;
    if (stop.phase === 'GO') {
      if (moveToward(agent, stop.x, stop.z, dt, agent.kind === 'MOTOR' ? 4.2 : 3.4)) {
        agent.root.rotation.y = stop.yaw;
        stop.phase = 'WAIT';
      }
    } else if (stop.phase === 'WAIT') {
      agent.currentSpeed = 0;
      stop.waitSec -= dt;
      if (stop.waitSec <= 0) stop.phase = 'LEAVE';
    } else if (moveToward(agent, stop.exitX, stop.exitZ, dt, 3.6)) {
      agent.fuelStop = undefined;
      agent.cityRoute = undefined;
    }
  }
  if (!agents.some((agent) => agent.fuelStop)) {
    active = false;
    cooldownSec = 35 + Math.random() * 55;
  }
}

export function pertaminaFuelQueueActive(): boolean {
  return active;
}

export function resetPertaminaFuelQueue(): void {
  cooldownSec = 18;
  active = false;
}
