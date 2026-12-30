import type { TrafficAgent, TrafficPlayerInput } from './StreetTrafficSystem';

export type Incident = { x: number; z: number; yaw?: number };
type Unit = {
  checkIn: number;
  rest: number;
  onScene: number;
  elapsed: number;
  call?: Incident;
  target?: Incident;
};

const units = new WeakMap<TrafficAgent, Unit>();

function incident(unit: TrafficAgent, agents: readonly TrafficAgent[], player?: TrafficPlayerInput) {
  const medic = unit.emergencyRole === 'AMBULANCE';
  if (player && (medic ? player.isRagdoll || (player.crashSpeed ?? 0) >= 17 : (player.crashSpeed ?? 0) >= 8)) {
    return { x: player.x, z: player.z, yaw: player.vehicleYaw === undefined ? undefined : player.vehicleYaw + Math.PI };
  }
  let best: TrafficAgent | undefined;
  let priority = Infinity;
  for (const a of agents) {
    if (a.emergencyRole || a.poolActive === false || a.fuelStop) continue;
    const injured = a.riderState === 'FALLING' || a.riderState === 'DOWN';
    const collision = (a.postHitStopSec ?? 0) > 1.5;
    const obstruction = a.currentSpeed < .5 && a.blockedTimeSec > 9;
    if (medic ? !injured : injured || (!collision && !obstruction)) continue;
    const p = a.root.position;
    const score = (collision || injured ? 0 : 100) + (player ? Math.hypot(p.x - player.x, p.z - player.z) : 0);
    if (score < priority) { best = a; priority = score; }
  }
  if (best) return { x: best.root.position.x, z: best.root.position.z, yaw: best.root.rotation.y };
}

// Only the traffic authority runs dispatch. Viewers reuse the existing pose,
// active and siren flags and never independently activate a second vehicle.
export function updateDispatch(unit: TrafficAgent, agents: readonly TrafficAgent[], dt: number,
  player: TrafficPlayerInput | undefined, depart: (call?: Incident) => boolean) {
  let state = units.get(unit);
  if (!state) {
    state = { checkIn: 0, rest: 0, elapsed: 0, onScene: 0 };
    units.set(unit, state);
  }
  const pos = unit.root.position;
  const far = !player || Math.hypot(pos.x - player.x, pos.z - player.z) > 95;
  if (unit.emergencyActive !== false) {
    state.elapsed += dt;
    if (state.target) {
      const distance = Math.hypot(pos.x - state.target.x, pos.z - state.target.z);
      if (state.onScene > 0 || (distance < 12 && unit.currentSpeed < .35 && !unit.cityRoute?.turn)) {
        unit.emergencySirenActive = false;
        state.onScene += dt;
      }
      if (state.onScene > (unit.emergencyRole === 'AMBULANCE' ? 7 : 5) || state.elapsed > 60) {
        state.target = undefined;
        state.onScene = 0;
        unit.emergencySirenActive = false;
      }
    } else if (state.elapsed > 12 && far) {
      unit.emergencyActive = unit.emergencySirenActive = unit.root.visible = false;
      unit.currentSpeed = 0;
      unit.cityRoute = undefined;
      unit.emergencyStandbySec = 45;
      state.rest = 15;
      state.elapsed = 0;
    }
    return;
  }
  unit.emergencyStandbySec = Math.max(0, (unit.emergencyStandbySec ?? 45) - dt);
  state.rest = Math.max(0, state.rest - dt);
  state.checkIn -= dt;
  if (state.rest || state.checkIn > 0) return;
  state.checkIn = .25;
  state.call ??= incident(unit, agents, player);
  // A routine police patrol runs without a siren. Ambulances wait for a call.
  if (!state.call && (unit.emergencyRole !== 'POLICE' || unit.emergencyStandbySec > 0)) return;
  if (!depart(state.call)) {
    if ((state.elapsed += .25) >= 8) { state.call = undefined; state.elapsed = 0; }
    return;
  }
  state.target = state.call;
  state.call = undefined;
  state.elapsed = state.onScene = 0;
  unit.emergencyActive = unit.root.visible = true;
  unit.emergencySirenActive = !!state.target;
  unit.emergencyDispatchCount = (unit.emergencyDispatchCount ?? 0) + 1;
  unit.onWrapRepair?.();
}

export function responseStop(agent: TrafficAgent, dirX: number, dirZ: number) {
  const state = units.get(agent);
  if (!state?.target) return Infinity;
  if (state.onScene > 0) return 0;
  const dx = state.target.x - agent.root.position.x, dz = state.target.z - agent.root.position.z;
  const along = dx * dirX + dz * dirZ;
  if (along < -1 || Math.abs(dx * dirZ - dz * dirX) > 9 || agent.cityRoute?.turn) return Infinity;
  return Math.max(0, along - agent.halfLength - 4);
}
