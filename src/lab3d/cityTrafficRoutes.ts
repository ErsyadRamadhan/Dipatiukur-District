import {
  BANDUNG_NODES,
  BANDUNG_ROADS,
  BANDUNG_ROAD_SEGMENTS,
  type BandungNodeId,
} from './BandungRoadNetwork';
import { resolveCarObbVsObb, type CarObb2D } from './DrivableCarController';
import {
  isTrafficAgentInactive,
  seatTrafficAgentOnGround,
  type TrafficAgent,
  type TrafficPlayerInput,
  type TrafficPedestrianInput,
  type TrafficVehicleObstacle,
} from './StreetTrafficSystem';
import { signalAt, signalSetback } from './cityTrafficSignals';
import { getCourtyardGroundY } from './labLayout';
import { updatePertaminaFuelQueue } from './pertaminaFuelQueue';
import { integrateTrafficSpeed, trafficSpeedForGap } from './trafficBraking';

export interface CityTrafficRoute {
  segIndex: number;
  forward: boolean;
  dist: number;
  laneOffset: number;
  visits: number;
  passLane?: number;
  passSec?: number;
  turn?: Turn;
  next?: CityTrafficRoute;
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
  const seg = BANDUNG_ROAD_SEGMENTS[route.segIndex];
  const sign = route.forward ? 1 : -1;
  const dirX = sign * seg.dirX, dirZ = sign * seg.dirZ;
  const along = Math.max(0, Math.min(seg.length, route.dist));
  const cx = (route.forward ? seg.ax : seg.bx) + dirX * along;
  const cz = (route.forward ? seg.az : seg.bz) + dirZ * along;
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

export function attachCityRoute(agent: TrafficAgent): void {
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
}

export function beginCityRoute(agent: TrafficAgent, start?: Pick<CityTrafficRoute, 'segIndex' | 'forward' | 'dist'>): void {
  if (start) {
    agent.cityRoute = { ...start, laneOffset: laneOffsetFor(agent, start.segIndex), visits: 0 };
  } else {
    attachCityRoute(agent);
  }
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
    route.visits += 1;
    route.dist = 0;
    route.laneOffset = laneOffsetFor(agent, route.segIndex);
    return;
  }
  // The main corridors have several road IDs where they cross map sections.
  const corridor = current.roadId.startsWith('dipati-ukur') ? 'dipati-ukur' :
    current.roadId.startsWith('ir-h-juanda') ? 'ir-h-juanda' : current.roadId;
  const continues = (edge: CityEdge) => edge.roadId === current.roadId ||
    ((corridor === 'dipati-ukur' || corridor === 'ir-h-juanda') && edge.roadId.startsWith(corridor));
  // Keep most traffic in the connected network where a main road ends at a short stub.
  const connected = pool.filter(edge => !closedEnds.has(edge.to));
  const candidates = connected.length > 0 ? connected : pool;
  const through = candidates.filter(continues);
  const sideRoads = candidates.filter(edge => !continues(edge));
  const roll = hash01(`${agent.id}:${route.visits}:${current.to}`);
  const pickFrom = through.length && (roll >= 0.19 || !sideRoads.length) ? through : sideRoads;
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
    let touched = false;
    for (let i = 0; i < agents.length; i += 1) {
      const a = agents[i];
      if (isTrafficAgentInactive(a)) continue;
      for (let j = i + 1; j < agents.length; j += 1) {
        const b = agents[j];
        if (isTrafficAgentInactive(b)) continue;
        if (Math.abs(a.root.position.y - b.root.position.y) > 1.8) continue;
        const reach = a.halfLength + b.halfLength + a.halfWidth + b.halfWidth;
        if (Math.abs(a.root.position.x - b.root.position.x) > reach ||
          Math.abs(a.root.position.z - b.root.position.z) > reach) continue;
        const hit = resolveCarObbVsObb(trafficObb(a), trafficObb(b));
        if (!hit.hit) continue;
        touched = true;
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
    if (!touched) break;
  }
}

function overlapsAny(agent: TrafficAgent, agents: readonly TrafficAgent[], x: number, z: number, yaw: number): boolean {
  const self = trafficObb(agent, x, z, yaw);
  for (const other of agents) {
    if (other === agent || isTrafficAgentInactive(other)) continue;
    if (Math.abs(agent.root.position.y - other.root.position.y) > 1.8) continue;
    const reach = agent.halfLength + agent.halfWidth + other.halfLength + other.halfWidth;
    if (Math.abs(x - other.root.position.x) > reach || Math.abs(z - other.root.position.z) > reach) continue;
    if (resolveCarObbVsObb(self, trafficObb(other)).hit) return true;
  }
  return false;
}

function separateTrafficFromPlayer(agents: readonly TrafficAgent[], player: TrafficPlayerInput | undefined): void {
  if (!player?.inVehicle) return;
  const playerObb = {
    x: player.x,
    z: player.z,
    yaw: (player.vehicleYaw ?? 0) + Math.PI,
    halfWidth: player.vehicleHalfWidth ?? 0.4,
    halfLength: player.vehicleHalfLength ?? 1.1,
  };
  for (const agent of agents) {
    if (isTrafficAgentInactive(agent)) continue;
    const hit = resolveCarObbVsObb(trafficObb(agent), playerObb);
    if (!hit.hit) continue;
    agent.root.position.x += hit.pushX;
    agent.root.position.z += hit.pushZ;
    agent.currentSpeed = 0;
    seatTrafficAgentOnGround(agent);
  }
}

type Pose = ReturnType<typeof cityRoutePose>;
interface Turn {
  from: Pose;
  to: Pose;
  next: CityTrafficRoute;
  handle: number;
  length: number;
  distance: number;
}

function planNext(agent: TrafficAgent, route: CityTrafficRoute) {
  if (!route.next) {
    const { segIndex, forward, visits, laneOffset } = route;
    route.next = { segIndex, forward, visits, laneOffset, dist: 0 };
    chooseNext(agent, route.next);
  }
  return route.next;
}

// Connect the two offset lanes with a tangent-continuous cubic, including dead-end U-turns.
function startTurn(route: CityTrafficRoute, next: CityTrafficRoute, trim: number) {
  const from = cityRoutePose(route);
  const reverse = route.segIndex === next.segIndex;
  next.dist = Math.min(trim, BANDUNG_ROAD_SEGMENTS[next.segIndex].length * 0.42);
  const to = cityRoutePose(next);
  const chord = Math.hypot(to.x - from.x, to.z - from.z);
  const alignment = from.dirX * to.dirX + from.dirZ * to.dirZ;
  const handle = chord * (reverse ? 2 / 3 : 1 / 3 + (1 - alignment) * 0.06);
  route.turn = { from, to, next, handle, length: Math.max(0.5, chord * (reverse ? Math.PI / 2 : 1 + (1 - alignment) * 0.11)), distance: 0 };
}

function turnPose(bend: Turn, distance: number): Pose {
  const { from: a, to: b, handle: h } = bend;
  const t = Math.min(1, distance / bend.length), u = 1 - t;
  const blend = t * t * (3 - 2 * t);
  const x = a.x + (b.x - a.x) * blend + 3 * t * u * h * (u * a.dirX - t * b.dirX);
  const z = a.z + (b.z - a.z) * blend + 3 * t * u * h * (u * a.dirZ - t * b.dirZ);
  const dx = 2 * t * u * (b.x - a.x) + h * (u * (1 - 3 * t) * a.dirX + t * (3 * t - 2) * b.dirX);
  const dz = 2 * t * u * (b.z - a.z) + h * (u * (1 - 3 * t) * a.dirZ + t * (3 * t - 2) * b.dirZ);
  const yaw = Math.atan2(dx, dz);
  return { x, z, yaw, dirX: Math.sin(yaw), dirZ: Math.cos(yaw) };
}

function roadSpeed(agent: TrafficAgent, halfWidth: number, density: number) {
  const open = Math.min(agent.kind === 'ANGKOT' ? 13.9 : 19.4, halfWidth * 3.6);
  const normal = Math.min(open, 10 + (agent.cruiseSpeed - 5) * 0.55);
  // Bikes can filter through a queue faster than vans; real gaps still take precedence.
  const crawl = agent.kind === 'MOTOR' ? 3.5 : agent.kind === 'ANGKOT' ? 1.85 : 2.45;
  if (density < 0.5) return open + (normal - open) * Math.max(0, (density - 0.32) / 0.18);
  return normal + (crawl - normal) * Math.min(1, (density - 0.5) / 0.22);
}

function laneClear(agent: TrafficAgent, agents: readonly TrafficAgent[], pose: Pose, shift: number) {
  for (const other of agents) {
    if (other === agent || isTrafficAgentInactive(other)) continue;
    const dx = other.root.position.x - pose.x, dz = other.root.position.z - pose.z;
    const along = dx * pose.dirX + dz * pose.dirZ;
    const side = dx * pose.dirZ - dz * pose.dirX;
    const gap = agent.halfLength + other.halfLength;
    if (along < -gap - 2 - other.currentSpeed * 1.1 || along > gap + 8 + agent.currentSpeed) continue;
    const clearance = agent.halfWidth + other.halfWidth + 0.24;
    if (Math.abs(side - shift) < clearance ||
        (Math.abs(along) < gap + 0.75 && side * shift > 0 && Math.abs(side) < Math.abs(shift))) return false;
  }
  return true;
}

function driveCityLane(agent: TrafficAgent, agents: readonly TrafficAgent[], dt: number,
  density: number, seconds: number, player?: TrafficPlayerInput,
  pedestrians?: readonly TrafficPedestrianInput[], obstacles?: readonly TrafficVehicleObstacle[]) {
  const route = agent.cityRoute!;
  const seg = BANDUNG_ROAD_SEGMENTS[route.segIndex];
  const node = route.forward ? seg.toNodeId : seg.fromNodeId;
  const room = seg.length - route.dist;
  const home = laneOffsetFor(agent, route.segIndex);
  const signal = signalAt(node, seg.roadId, seconds);
  const line = room - signalSetback(seg.length, node) - agent.halfLength;
  const speed = agent.currentSpeed;
  const deceleration = agent.kind === 'MOTOR' ? 2.7 : 2.45;
  const mustStop = !route.turn && line >= -0.01 &&
    (signal === 'red' || (signal === 'amber' && line >= speed * speed / 9));
  let limit = mustStop ? Math.max(0, line) : Infinity;
  let target = roadSpeed(agent, seg.halfWidth, density);
  const next = room < 60 ? planNext(agent, route) : undefined;
  const trim = Math.min(seg.length * 0.3, closedEnds.has(node) ? 6 : 5);
  if (next) {
    const end = cityRoutePose(next);
    const dot = (route.forward ? 1 : -1) * (seg.dirX * end.dirX + seg.dirZ * end.dirZ);
    const corner = dot < -0.6 ? 2.7 : dot < 0.75 ? 5 : target;
    target = Math.min(target, Math.sqrt(corner ** 2 + 7 * Math.max(0, room - trim)));
  }
  const pose = route.turn ? turnPose(route.turn, route.turn.distance) : cityRoutePose(route);
  const { dirX, dirZ } = pose;
  let gap = Infinity, leader: TrafficAgent | undefined;
  for (const other of agents) {
    if (other === agent || isTrafficAgentInactive(other)) continue;
    const dx = other.root.position.x - pose.x, dz = other.root.position.z - pose.z;
    const ahead = dx * dirX + dz * dirZ;
    if (ahead <= 0 || ahead > 100) continue;
    const side = Math.abs(dx * dirZ - dz * dirX);
    if (side > agent.halfWidth + other.halfLength + 0.4) continue;
    const angle = other.root.rotation.y - pose.yaw;
    const cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle));
    if (side >= agent.halfWidth + other.halfWidth * cos + other.halfLength * sin + 0.22) continue;
    const distance = ahead - agent.halfLength - (other.halfLength * cos + other.halfWidth * sin);
    if (distance < gap) { gap = distance; leader = other; }
  }
  function obstacle(x: number, z: number, width: number, length: number) {
    const dx = x - pose.x, dz = z - pose.z;
    const ahead = dx * dirX + dz * dirZ;
    if (ahead >= 0 && Math.abs(dx * dirZ - dz * dirX) < agent.halfWidth + width + 0.32) {
      limit = Math.min(limit, Math.max(0, ahead - length - agent.halfLength - 0.95));
    }
  }
  if (player) {
    const w = player.vehicleHalfWidth ?? 0.45, l = player.vehicleHalfLength ?? 1.1;
    const angle = (player.vehicleYaw ?? pose.yaw) - pose.yaw;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    if (player.inVehicle) obstacle(player.x, player.z, w * c + l * s, l * c + w * s);
    else obstacle(player.x, player.z, 0.4, 0.45);
  }
  if (pedestrians) for (const p of pedestrians) obstacle(p.x, p.z, p.radius ?? 0.42, p.radius ?? 0.42);
  if (obstacles) for (const o of obstacles) {
    if (o.isPlayerOccupied || Math.abs(o.y - agent.root.position.y) > 1.8 ||
        Math.abs(o.x - pose.x) > 100 || Math.abs(o.z - pose.z) > 100) continue;
    const a = o.yaw - pose.yaw, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    obstacle(o.x, o.z, c * o.halfWidth + s * o.halfLength, s * o.halfWidth + c * o.halfLength);
  }

  // Filter past a slow leader only on our half of the road, away from junctions.
  if (route.passLane !== undefined) {
    route.passSec = Math.max(0, (route.passSec ?? 0) - dt);
    if ((!route.passSec || room < 17) && laneClear(agent, agents, pose, home - route.laneOffset)) {
      route.passLane = undefined;
    }
  } else if (leader && !leader.fuelStop && gap < 12 && gap > 0.55 && density > 0.4 &&
      !mustStop && limit > 20 && room > 26 && route.dist > 8 && !route.turn &&
      leader.currentSpeed < Math.min(4.5, target * 0.78) &&
      Math.cos(leader.root.rotation.y - pose.yaw) > 0.95) {
    const side = (leader.root.position.x - pose.x) * dirZ - (leader.root.position.z - pose.z) * dirX;
    const clearance = leader.halfWidth + agent.halfWidth + 0.38;
    const min = agent.halfWidth + 0.28, max = seg.halfWidth - min;
    for (const shift of [side - clearance, side + clearance]) {
      const lane = route.laneOffset + shift;
      // Leave room to steer diagonally before reaching the rear bumper.
      if (gap < 0.95 + Math.abs(shift) / 0.42) continue;
      if (lane >= min && lane <= max && laneClear(agent, agents, pose, shift)) {
        route.passLane = lane;
        route.passSec = 4.5;
        break;
      }
    }
  }
  let stoppingGap = limit;
  let pace = 0;
  if (leader) {
    const alongSpeed = Math.max(0, leader.currentSpeed * Math.cos(leader.root.rotation.y - pose.yaw));
    const space = Math.max(0, gap - 0.85);
    if (space + alongSpeed * dt < stoppingGap) {
      stoppingGap = space;
      pace = alongSpeed;
    }
    target = Math.min(target, trafficSpeedForGap(space, speed, alongSpeed, dt, deceleration));
    if (alongSpeed > 0.2) {
      // Match moving traffic with a speed-dependent following distance.
      target = Math.min(target, Math.max(0, alongSpeed + (space - speed * 0.88) * 0.8));
    }
  }
  target = Math.min(target, trafficSpeedForGap(limit, speed, 0, dt, deceleration));
  const motion = integrateTrafficSpeed(speed, target, dt, 3.4, deceleration, stoppingGap, pace);
  agent.currentSpeed = motion.speed;
  if (next && room <= trim + 0.001 && !route.turn && !mustStop) startTurn(route, next, trim);
  const step = motion.distance;
  const lane = route.passLane ?? home;
  const lateralStep = Math.min(1.3 * dt, step * 0.42, Math.abs(lane - route.laneOffset) * (1 - Math.exp(-5 * dt)));
  const shift = Math.max(-lateralStep, Math.min(lateralStep, lane - route.laneOffset));
  const prevDist = route.dist, prevOffset = route.laneOffset;
  const bend = route.turn;
  let candidate: Pose;
  if (bend) {
    candidate = turnPose(bend, bend.distance + step);
  } else {
    route.laneOffset += shift;
    route.dist += Math.min(step, Math.max(0, room - trim));
    candidate = cityRoutePose(route);
    candidate.yaw += Math.atan2(shift, Math.max(3.5 * dt, step)) * 0.6;
  }
  const root = agent.root;
  const delta = candidate.yaw - root.rotation.y;
  const yaw = root.rotation.y + Math.max(-2.4 * dt, Math.min(2.4 * dt, Math.atan2(Math.sin(delta), Math.cos(delta))));
  const hitsPlayer = player && Math.hypot(candidate.x - player.x, candidate.z - player.z) <
    agent.halfWidth + (player.inVehicle ? player.vehicleHalfWidth ?? 0.45 : 0.45);
  if (hitsPlayer || overlapsAny(agent, agents, candidate.x, candidate.z, yaw)) {
    route.dist = prevDist;
    route.laneOffset = prevOffset;
    agent.currentSpeed = 0;
    return;
  }
  if (bend) {
    bend.distance += step;
    if (bend.distance >= bend.length) agent.cityRoute = bend.next;
  }
  root.position.x = candidate.x;
  root.position.z = candidate.z;
  root.rotation.y = yaw;
  agent.laneX = candidate.x;
  agent.dirZ = candidate.dirZ >= 0 ? 1 : -1;
  seatTrafficAgentOnGround(agent);
}

const previousMotion = new WeakMap<TrafficAgent, { x: number; z: number; yaw: number; speed: number }>();

function updateVehicleVisuals(agent: TrafficAgent, dt: number) {
  const prev = previousMotion.get(agent);
  if (!prev || isTrafficAgentInactive(agent)) return;
  const { position, rotation } = agent.root;
  const distance = Math.hypot(position.x - prev.x, position.z - prev.z);
  if (agent.wheels && distance > 1e-5 && distance < 2.5) {
    const spin = distance / (agent.kind === 'MOTOR' ? 0.24 : 0.33);
    for (const wheel of agent.wheels) wheel.rotation.x += spin;
  }
  if (agent.frontSteerPivots) {
    const delta = rotation.y - prev.yaw;
    const steer = Math.atan2(1.3 * agent.halfLength * Math.sin(delta), Math.max(distance, 0.05));
    const last = agent.wheelSteerRad ?? 0;
    agent.wheelSteerRad = last + (Math.max(-0.42, Math.min(0.42, steer)) - last) * (1 - Math.exp(-10 * dt));
    for (const pivot of agent.frontSteerPivots) pivot.rotation.y = agent.wheelSteerRad;
  }
  const braking = agent.currentSpeed < 0.2 || prev.speed - agent.currentSpeed > dt * 0.6;
  if (agent.brakeLights) for (const light of agent.brakeLights) light.visible = braking;
  if (agent.brakeMaterial) agent.brakeMaterial.emissiveIntensity = braking ? 3.8 : 0.45;
  if (agent.pitchGroup && agent.root.visible && (distance > 1e-5 || !agent.pitchGroup.position.y)) {
    const axle = 0.65 * agent.halfLength;
    const dx = Math.sin(rotation.y) * axle, dz = Math.cos(rotation.y) * axle;
    const front = getCourtyardGroundY(position.x + dx, position.z + dz, position.y);
    const rear = getCourtyardGroundY(position.x - dx, position.z - dz, position.y);
    const pitch = Math.atan2(rear - front, 2 * axle);
    agent.pitchGroup.rotation.x = Math.max(-0.28, Math.min(0.28, pitch));
    // The GLB tyre bottoms sit at local y=0. Centre the chassis on the axle contacts
    // while keeping the collision root on its normal street datum.
    agent.pitchGroup.position.y = Math.max(-0.18, Math.min(0.18, (front + rear) * 0.5 - position.y));
  }
}

export function stepCityTraffic(
  agents: readonly TrafficAgent[],
  dtSec: number,
  player?: TrafficPlayerInput,
  densityLevel = 0.5,
  seconds = performance.now() * 0.001,
  pedestrians?: readonly TrafficPedestrianInput[],
  obstacles?: readonly TrafficVehicleObstacle[]
): void {
  const dt = Math.min(0.08, Math.max(0, dtSec));
  if (!dt) return;
  for (const agent of agents) {
    if (!agent.roamCity || isTrafficAgentInactive(agent)) continue;
    if (agent.kind === 'MOTOR' && agent.riderState && agent.riderState !== 'RIDING') {
      previousMotion.delete(agent);
      continue;
    }
    if (!agent.cityRoute && !agent.fuelStop) beginCityRoute(agent);
    let prev = previousMotion.get(agent);
    if (!prev) {
      prev = { x: 0, z: 0, yaw: 0, speed: 0 };
      previousMotion.set(agent, prev);
    }
    prev.x = agent.root.position.x;
    prev.z = agent.root.position.z;
    prev.yaw = agent.root.rotation.y;
    prev.speed = agent.currentSpeed;
    if (!agent.fuelStop) driveCityLane(agent, agents, dt, densityLevel, seconds, player, pedestrians, obstacles);
  }
  updatePertaminaFuelQueue(agents, dt, player, obstacles);
  resolveTrafficAgainstTraffic(agents);
  separateTrafficFromPlayer(agents, player);
  for (const agent of agents) if (agent.roamCity) updateVehicleVisuals(agent, dt);
}

export function cityRouteRoadId(agent: TrafficAgent): string | null {
  if (!agent.cityRoute) return null;
  return BANDUNG_ROAD_SEGMENTS[agent.cityRoute.segIndex].roadId;
}

export function cityNetworkNodeCount(): number {
  return Object.keys(BANDUNG_NODES).length;
}
