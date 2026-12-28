import {
  BANDUNG_NODES,
  BANDUNG_ROADS,
  BANDUNG_ROAD_SEGMENTS,
  queryBandungRoadSurface,
  type BandungNodeId,
} from './BandungRoadNetwork';
import { resolveCarObbVsObb, type CarObb2D } from './DrivableCarController';
import {
  isTrafficAgentInactive,
  seatTrafficAgentOnGround,
  type TrafficAgent,
  type TrafficPlayerInput,
} from './StreetTrafficSystem';
import { updatePertaminaFuelQueue } from './pertaminaFuelQueue';

export interface CityTrafficRoute {
  segIndex: number;
  forward: boolean;
  dist: number;
  laneOffset: number;
  visits: number;
  passLane?: number;
  passSec?: number;
}

interface CityEdge {
  segIndex: number;
  forward: boolean;
  from: BandungNodeId;
  to: BandungNodeId;
  length: number;
  roadId: string;
}

const edges: CityEdge[] = [];
const outgoing = new Map<BandungNodeId, number[]>();

for (let segIndex = 0; segIndex < BANDUNG_ROAD_SEGMENTS.length; segIndex += 1) {
  const seg = BANDUNG_ROAD_SEGMENTS[segIndex];
  const forwardIndex = edges.length;
  edges.push({
    segIndex,
    forward: true,
    from: seg.fromNodeId,
    to: seg.toNodeId,
    length: seg.length,
    roadId: seg.roadId,
  });
  const list = outgoing.get(seg.fromNodeId) ?? [];
  list.push(forwardIndex);
  outgoing.set(seg.fromNodeId, list);
  if (!seg.oneWay) {
    const reverseIndex = edges.length;
    edges.push({
      segIndex,
      forward: false,
      from: seg.toNodeId,
      to: seg.fromNodeId,
      length: seg.length,
      roadId: seg.roadId,
    });
    const back = outgoing.get(seg.toNodeId) ?? [];
    back.push(reverseIndex);
    outgoing.set(seg.toNodeId, back);
  }
}

const closedEnds = new Set(
  BANDUNG_ROADS.flatMap((road) => (road.closedEndNodeId ? [road.closedEndNodeId] : []))
);

function hash01(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function edgeDir(edge: CityEdge): { dirX: number; dirZ: number } {
  const seg = BANDUNG_ROAD_SEGMENTS[edge.segIndex];
  return edge.forward
    ? { dirX: seg.dirX, dirZ: seg.dirZ }
    : { dirX: -seg.dirX, dirZ: -seg.dirZ };
}

function laneOffsetFor(agent: TrafficAgent, segIndex: number): number {
  const half = BANDUNG_ROAD_SEGMENTS[segIndex].halfWidth;
  const wanted = agent.kind === 'MOTOR' ? half * 0.55 : half * 0.42;
  return Math.max(0.7, Math.min(wanted, half - agent.halfWidth - 0.25));
}

export function cityRoutePose(route: CityTrafficRoute): {
  x: number;
  z: number;
  yaw: number;
  dirX: number;
  dirZ: number;
} {
  const edge = edges.find((item) => item.segIndex === route.segIndex && item.forward === route.forward)!;
  const seg = BANDUNG_ROAD_SEGMENTS[route.segIndex];
  const { dirX, dirZ } = edgeDir(edge);
  const along = Math.max(0, Math.min(seg.length, route.dist));
  const cx = edge.forward ? seg.ax + seg.dirX * along : seg.bx - seg.dirX * along;
  const cz = edge.forward ? seg.az + seg.dirZ * along : seg.bz - seg.dirZ * along;
  // Indonesia keeps left: left of travel (dirX, dirZ) is (dirZ, -dirX).
  return {
    x: cx + dirZ * route.laneOffset,
    z: cz - dirX * route.laneOffset,
    yaw: Math.atan2(dirX, dirZ),
    dirX,
    dirZ,
  };
}

function nearestEdge(x: number, z: number, headingX: number, headingZ: number): { edge: CityEdge; dist: number } {
  let best = edges[0];
  let bestDist = 0;
  let bestScore = Infinity;
  for (const edge of edges) {
    const seg = BANDUNG_ROAD_SEGMENTS[edge.segIndex];
    const dx = seg.bx - seg.ax;
    const dz = seg.bz - seg.az;
    const lenSq = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - seg.ax) * dx + (z - seg.az) * dz) / lenSq));
    const cx = seg.ax + dx * t;
    const cz = seg.az + dz * t;
    const gap = Math.hypot(x - cx, z - cz);
    const { dirX, dirZ } = edgeDir(edge);
    const align = dirX * headingX + dirZ * headingZ;
    const score = gap + (align < 0.15 ? 18 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = edge;
      bestDist = edge.forward ? t * seg.length : (1 - t) * seg.length;
    }
  }
  return { edge: best, dist: bestDist };
}

export function beginCityRoute(agent: TrafficAgent): void {
  const headingX = Math.sin(agent.root.rotation.y);
  const headingZ = Math.cos(agent.root.rotation.y);
  const found = nearestEdge(agent.root.position.x, agent.root.position.z, headingX, headingZ);
  agent.cityRoute = {
    segIndex: found.edge.segIndex,
    forward: found.edge.forward,
    dist: found.dist,
    laneOffset: laneOffsetFor(agent, found.edge.segIndex),
    visits: 0,
  };
  placeAgentOnRoute(agent);
}

function placeAgentOnRoute(agent: TrafficAgent): void {
  const route = agent.cityRoute!;
  const pose = cityRoutePose(route);
  agent.root.position.x = pose.x;
  agent.root.position.z = pose.z;
  agent.root.rotation.y = pose.yaw;
  agent.laneX = pose.x;
  agent.dirZ = pose.dirZ >= 0 ? 1 : -1;
  seatTrafficAgentOnGround(agent);
}

function chooseNext(agent: TrafficAgent, route: CityTrafficRoute): void {
  const current = edges.find((item) => item.segIndex === route.segIndex && item.forward === route.forward)!;
  const options = (outgoing.get(current.to) ?? [])
    .map((index) => edges[index])
    .filter((edge) => !(edge.segIndex === current.segIndex && edge.forward !== current.forward));
  const pool = options.length > 0 ? options : (outgoing.get(current.to) ?? []).map((index) => edges[index]);
  if (pool.length === 0) {
    route.forward = !route.forward;
    route.dist = 0;
    route.laneOffset = laneOffsetFor(agent, route.segIndex);
    return;
  }
  const sameRoad = pool.filter((edge) => edge.roadId === current.roadId);
  const sideRoads = pool.filter((edge) => edge.roadId !== current.roadId);
  const roll = hash01(`${agent.id}:${route.visits}:${current.to}`);
  const pickFrom = sideRoads.length > 0 && roll < 0.48 ? sideRoads : (sameRoad.length > 0 ? sameRoad : pool);
  const chosen = pickFrom[Math.floor(hash01(`${agent.id}:pick:${route.visits}`) * pickFrom.length) % pickFrom.length];
  route.segIndex = chosen.segIndex;
  route.forward = chosen.forward;
  route.dist = 0;
  route.laneOffset = laneOffsetFor(agent, chosen.segIndex);
  route.visits += 1;
}

function trafficObb(agent: TrafficAgent, x = agent.root.position.x, z = agent.root.position.z, yaw = agent.root.rotation.y): CarObb2D {
  return {
    x,
    z,
    yaw: yaw + Math.PI,
    halfWidth: agent.halfWidth,
    halfLength: agent.halfLength,
  };
}

export function resolveTrafficAgainstTraffic(agents: readonly TrafficAgent[]): void {
  for (let pass = 0; pass < 3; pass += 1) {
    for (let i = 0; i < agents.length; i += 1) {
      const a = agents[i];
      if (isTrafficAgentInactive(a)) continue;
      for (let j = i + 1; j < agents.length; j += 1) {
        const b = agents[j];
        if (isTrafficAgentInactive(b)) continue;
        if (Math.abs(a.root.position.y - b.root.position.y) > 1.8) continue;
        const hit = resolveCarObbVsObb(trafficObb(a), trafficObb(b));
        if (!hit.hit) continue;
        a.root.position.x += hit.pushX * 0.5;
        a.root.position.z += hit.pushZ * 0.5;
        b.root.position.x -= hit.pushX * 0.5;
        b.root.position.z -= hit.pushZ * 0.5;
        const closing = Math.max(a.currentSpeed, b.currentSpeed);
        if (hit.overlap > 0.02) {
          a.currentSpeed = Math.min(a.currentSpeed, closing * 0.15);
          b.currentSpeed = Math.min(b.currentSpeed, closing * 0.15);
        }
        seatTrafficAgentOnGround(a);
        seatTrafficAgentOnGround(b);
      }
    }
  }
}

function overlapsAny(agent: TrafficAgent, agents: readonly TrafficAgent[], x: number, z: number, yaw: number): boolean {
  const self = trafficObb(agent, x, z, yaw);
  for (const other of agents) {
    if (other === agent || isTrafficAgentInactive(other)) continue;
    if (Math.abs(agent.root.position.y - other.root.position.y) > 1.8) continue;
    if (resolveCarObbVsObb(self, trafficObb(other)).hit) return true;
  }
  return false;
}

function playerBlocks(agent: TrafficAgent, player: TrafficPlayerInput | undefined, dirX: number, dirZ: number): boolean {
  if (!player || player.inVehicle) return false;
  const dx = player.x - agent.root.position.x;
  const dz = player.z - agent.root.position.z;
  const forward = dx * dirX + dz * dirZ;
  const side = Math.abs(dx * dirZ - dz * dirX);
  const look = agent.halfLength + 2.2 + agent.currentSpeed * 0.85;
  return forward > -0.2 && forward < look && side < agent.halfWidth + 0.85;
}

function blockedAhead(agent: TrafficAgent, agents: readonly TrafficAgent[], player: TrafficPlayerInput | undefined, dirX: number, dirZ: number): boolean {
  const ax = agent.root.position.x;
  const az = agent.root.position.z;
  if (playerBlocks(agent, player, dirX, dirZ)) return true;
  for (const other of agents) {
    if (other === agent || isTrafficAgentInactive(other)) continue;
    const dx = other.root.position.x - ax;
    const dz = other.root.position.z - az;
    const forward = dx * dirX + dz * dirZ;
    const side = Math.abs(dx * dirZ - dz * dirX);
    if (forward > 0.2 && forward < agent.halfLength + other.halfLength + 2.2 && side < agent.halfWidth + other.halfWidth + 0.35) {
      return true;
    }
  }
  return false;
}

export function stepCityTraffic(
  agents: readonly TrafficAgent[],
  dtSec: number,
  player?: TrafficPlayerInput,
  densityLevel = 0.5
): void {
  const dt = Math.min(0.08, Math.max(0, dtSec));
  const density = Math.max(0, Math.min(1, densityLevel));
  for (const agent of agents) {
    if (!agent.roamCity || isTrafficAgentInactive(agent)) continue;
    if (agent.kind === 'MOTOR' && agent.riderState && agent.riderState !== 'RIDING') continue;
    if (agent.fuelStop) continue;
    const rank = hash01(agent.id);
    const sparse = density < 0.38 && rank > 0.42;
    if (sparse && player && Math.hypot(agent.root.position.x - player.x, agent.root.position.z - player.z) > 48) {
      agent.root.visible = false;
      agent.currentSpeed = 0;
      continue;
    }
    agent.root.visible = true;
    if (!agent.cityRoute) beginCityRoute(agent);
    const route = agent.cityRoute!;
    const prevDist = route.dist;
    const prevSeg = route.segIndex;
    const prevForward = route.forward;
    let seg = BANDUNG_ROAD_SEGMENTS[route.segIndex];
    let edge = edges.find((item) => item.segIndex === route.segIndex && item.forward === route.forward)!;
    const pose = cityRoutePose(route);
    const playerAhead = playerBlocks(agent, player, pose.dirX, pose.dirZ);
    const blocked = playerAhead || blockedAhead(agent, agents, undefined, pose.dirX, pose.dirZ);
    if (blocked && !playerAhead && (route.passSec ?? 0) <= 0) {
      const home = route.laneOffset;
      const alt = Math.max(0.65, Math.min(seg.halfWidth - agent.halfWidth - 0.2, home + (agent.kind === 'MOTOR' ? 1.15 : 1.7)));
      const saved = route.laneOffset;
      route.laneOffset = alt;
      const trial = cityRoutePose(route);
      if (!overlapsAny(agent, agents, trial.x, trial.z, trial.yaw)) {
        route.passLane = alt;
        route.passSec = 2.4;
      }
      route.laneOffset = saved;
    }
    if ((route.passSec ?? 0) > 0) {
      route.passSec = Math.max(0, (route.passSec ?? 0) - dt);
      route.laneOffset += ((route.passLane ?? route.laneOffset) - route.laneOffset) * Math.min(1, dt * 4);
      if (route.passSec === 0) route.passLane = undefined;
    } else {
      const home = laneOffsetFor(agent, route.segIndex);
      route.laneOffset += (home - route.laneOffset) * Math.min(1, dt * 3);
    }
    const pace = density >= 0.66 ? 0.42 : density <= 0.34 ? 1.48 : 1;
    const target = playerAhead ? 0 : blocked && (route.passSec ?? 0) <= 0 ? agent.cruiseSpeed * 0.18 : agent.cruiseSpeed * pace;
    const brake = playerAhead ? 14 : blocked ? 5.5 : 3.2;
    agent.currentSpeed += (target - agent.currentSpeed) * Math.min(1, dt * brake);
    if ((playerAhead || blocked) && agent.currentSpeed < 0.35) agent.currentSpeed = 0;

    let remain = agent.currentSpeed * dt;
    while (remain > 0) {
      const endNode = edge.forward ? seg.toNodeId : seg.fromNodeId;
      const stopBeforeEnd = closedEnds.has(endNode) ? 6 : 0;
      const limit = Math.max(0.5, seg.length - stopBeforeEnd);
      const room = limit - route.dist;
      if (remain < room) {
        route.dist += remain;
        remain = 0;
      } else {
        remain -= Math.max(0, room);
        if (closedEnds.has(endNode) || !(outgoing.get(endNode)?.length)) {
          route.forward = !route.forward;
          route.dist = 0.4;
          route.laneOffset = laneOffsetFor(agent, route.segIndex);
          route.visits += 1;
        } else {
          chooseNext(agent, route);
        }
        seg = BANDUNG_ROAD_SEGMENTS[route.segIndex];
        edge = edges.find((item) => item.segIndex === route.segIndex && item.forward === route.forward)!;
        break;
      }
    }

    const next = cityRoutePose(route);
    const surface = queryBandungRoadSurface(next.x, next.z);
    if (!surface.onRoad && !surface.onSidewalk) {
      route.forward = !route.forward;
      route.dist = Math.max(0.4, seg.length - route.dist);
    }
    const candidate = cityRoutePose(route);
    const hitsPlayer = player && !player.inVehicle && Math.hypot(candidate.x - player.x, candidate.z - player.z) < agent.halfLength + 0.7;
    if (hitsPlayer || overlapsAny(agent, agents, candidate.x, candidate.z, candidate.yaw)) {
      route.segIndex = prevSeg;
      route.forward = prevForward;
      route.dist = prevDist;
      agent.currentSpeed = 0;
    }
    placeAgentOnRoute(agent);
    agent.root.visible = true;
  }
  updatePertaminaFuelQueue(agents, dt);
  resolveTrafficAgainstTraffic(agents);
}

export function cityRouteRoadId(agent: TrafficAgent): string | null {
  if (!agent.cityRoute) return null;
  return BANDUNG_ROAD_SEGMENTS[agent.cityRoute.segIndex].roadId;
}

export function cityNetworkNodeCount(): number {
  return Object.keys(BANDUNG_NODES).length;
}
