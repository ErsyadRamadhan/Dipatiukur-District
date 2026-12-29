import {
  BANDUNG_NODES,
  BANDUNG_ROADS,
  BANDUNG_ROAD_SEGMENTS,
  queryBandungRoadSurface,
  type BandungNodeId,
  type BandungRoadSegment,
} from './BandungRoadNetwork';
import { DU_BOULEVARD, isDuBoulevard, isSekeloaApproach, roadHalfWidthAt } from './bandungRoadPaths';
import { resolveCarObbVsObb, type CarObb2D } from './DrivableCarController';
import {
  isTrafficAgentInactive,
  seatTrafficAgentOnGround,
  type TrafficAgent,
  type TrafficHornEvent,
  type TrafficPlayerInput,
  type TrafficPedestrianInput,
  type TrafficVehicleObstacle,
} from './StreetTrafficSystem';
import { signalAt, signalSetback } from './cityTrafficSignals';
import { getCourtyardGroundY } from './labLayout';
import { updatePertaminaFuelQueue } from './pertaminaFuelQueue';
import { integrateTrafficSpeed, trafficSpeedForGap } from './trafficBraking';
import { collideVehicles, slideStep, trafficBody, trafficSlide, vehicleMass } from './vehicleContact';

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
  junctionWait?: number;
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
const junctions = new Set([...outgoing].filter(([, approaches]) => approaches.length >= 3).map(([node]) => node));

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

function laneHalfWidth(seg: BandungRoadSegment): number {
  return isSekeloaApproach(seg) ? roadHalfWidthAt(seg, 0) : seg.halfWidth;
}

function laneOffsetFor(agent: TrafficAgent, segIndex: number): number {
  const seg = BANDUNG_ROAD_SEGMENTS[segIndex];
  const half = laneHalfWidth(seg);
  if (isDuBoulevard(seg)) {
    // Follow the inside lane past the parked buses, leaving room for bikes.
    return DU_BOULEVARD.medianEdge + (half - DU_BOULEVARD.medianEdge) * (agent.kind === 'MOTOR' ? .42 : .25);
  }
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

// Keep the next driving step on the position reached by collision resolution.
function displaceTraffic(agent: TrafficAgent, dx: number, dz: number) {
  agent.root.position.x += dx;
  agent.root.position.z += dz;
  const route = agent.cityRoute;
  if (!route || agent.fuelStop || !agent.roamCity) return;
  if (route.turn) {
    // Preserve contact correction through a bend instead of snapping back into
    // the same collision on every frame. Fade it out toward the exit.
    const turn = route.turn;
    turn.offsetX = (turn.offsetX ?? 0) + dx;
    turn.offsetZ = (turn.offsetZ ?? 0) + dz;
    return;
  }
  const seg = BANDUNG_ROAD_SEGMENTS[route.segIndex];
  const sign = route.forward ? 1 : -1;
  route.dist = Math.max(0, Math.min(seg.length, route.dist + sign * (dx * seg.dirX + dz * seg.dirZ)));
  route.laneOffset += sign * (dx * seg.dirZ - dz * seg.dirX);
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
        displaceTraffic(a, hit.pushX * 0.5, hit.pushZ * 0.5);
        displaceTraffic(b, -hit.pushX * 0.5, -hit.pushZ * 0.5);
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
    if (resolveCarObbVsObb(self, trafficObb(other)).overlap > 1e-6) return true;
  }
  return false;
}

function separateTrafficFromPlayer(agents: readonly TrafficAgent[], player: TrafficPlayerInput | undefined): void {
  if (!player?.inVehicle) return;
  let strongest: TrafficAgent | undefined;
  let closingSpeed = 0, pushX = 0, pushZ = 0;
  const playerObb = {
    x: player.x,
    z: player.z,
    yaw: (player.vehicleYaw ?? 0) + Math.PI,
    halfWidth: player.vehicleHalfWidth ?? 0.4,
    halfLength: player.vehicleHalfLength ?? 1.1,
  };
  for (const agent of agents) {
    if (isTrafficAgentInactive(agent)) continue;
    if (Math.abs(agent.root.position.y-player.groundY) > 1.8) continue;
    const hit = resolveCarObbVsObb(trafficObb(agent), playerObb);
    if (!hit.hit) continue;
    displaceTraffic(agent, hit.pushX, hit.pushZ);
    const speed = collideVehicles(trafficBody(agent), {
      mass: player.vehicleMassKg ?? (playerObb.halfWidth < .6 ? vehicleMass.MOTOR : vehicleMass.CAR),
      vx: Math.sin(playerObb.yaw)*(player.vehicleSpeed ?? 0),
      vz: Math.cos(playerObb.yaw)*(player.vehicleSpeed ?? 0),
      kick: player.onVehicleImpulse ?? (() => {}),
    },hit.pushX,hit.pushZ);
    if (player.onBikeImpact && speed > closingSpeed) {
      strongest = agent;
      closingSpeed = speed;
      pushX = -hit.pushX;
      pushZ = -hit.pushZ;
    }
    seatTrafficAgentOnGround(agent);
  }
  if (strongest) player.onBikeImpact?.(strongest, closingSpeed, pushX, pushZ);
}

type Pose = ReturnType<typeof cityRoutePose>;
interface Turn {
  offsetX?: number;
  offsetZ?: number;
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
  // Parallel queues must not converge on a single lane at the zebra crossing.
  const next = route.next;
  const from = BANDUNG_ROAD_SEGMENTS[route.segIndex], to = BANDUNG_ROAD_SEGMENTS[next.segIndex];
  if (!route.turn && throughRoad(route) && from.dirX * to.dirX + from.dirZ * to.dirZ > .98 &&
      isDuBoulevard(from) === isDuBoulevard(to) && from.oneWay === to.oneWay) {
    const edge = laneHalfWidth(to) - agent.halfWidth - .15;
    const inner = to.oneWay ? -edge : (isDuBoulevard(to) ? DU_BOULEVARD.medianEdge : 0) + agent.halfWidth;
    next.laneOffset = Math.min(edge, Math.max(inner, route.laneOffset));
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
  const decay = Math.exp(-Math.max(0, distance - bend.distance) * .6);
  return { x: x + (bend.offsetX ?? 0) * decay, z: z + (bend.offsetZ ?? 0) * decay,
    yaw, dirX: Math.sin(yaw), dirZ: Math.cos(yaw) };
}

const roadPaceKmh = { ARTERIAL: 70, COLLECTOR: 48, LOCAL: 33, STUB: 40 };
const vehiclePace = { CAR: 1, MOTOR: 0.97, ANGKOT: 0.75 };
const accelerationByKind = { CAR: 2.5, MOTOR: 3.4, ANGKOT: 1.65 };
const driverPace = new WeakMap<TrafficAgent, number>();

function roadSpeed(agent: TrafficAgent, road: BandungRoadSegment, density: number) {
  let preference = driverPace.get(agent);
  if (preference === undefined) {
    preference = 0.77 + 0.23 * hash01(`speed:${agent.id}:traffic`);
    driverPace.set(agent, preference);
  }
  const roadLimit = Math.min(roadPaceKmh[road.category] / 3.6, road.halfWidth * 3.6);
  // Rush hour adds vehicles. Actual queues, signals and turns decide where those vehicles crawl.
  const rushHourCaution = 1 - 0.1 * density;
  return roadLimit * vehiclePace[agent.kind] * preference * rushHourCaution;
}

function laneClear(agent: TrafficAgent, agents: readonly TrafficAgent[], pose: Pose, shift: number,
  player?: TrafficPlayerInput, pedestrians?: readonly TrafficPedestrianInput[],
  obstacles?: readonly TrafficVehicleObstacle[]) {
  const motor = agent.kind === 'MOTOR';
  const creeping = agent.blockedTimeSec > .8 && agent.currentSpeed < 1;
  const safetyMargin = creeping ? .14 : motor ? 0.22 : 0.32;
  const lookahead = creeping ? (motor ? 4 : 7) :
    motor ? Math.max(8, agent.currentSpeed * 1.7) : Math.max(18, 8 + agent.currentSpeed);

  function blocksLane(x: number, z: number, width: number, length: number, speed: number) {
    const dx = x - pose.x, dz = z - pose.z;
    const along = dx * pose.dirX + dz * pose.dirZ;
    const gap = agent.halfLength + length;
    if (along < -gap - 1.5 - speed || along > gap + lookahead) return false;
    const side = dx * pose.dirZ - dz * pose.dirX;
    const clearance = agent.halfWidth + width + safetyMargin;
    if (Math.abs(side - shift) < clearance) return true;
    // Also keep the part of the lateral move beside our current footprint clear.
    return Math.abs(along) < gap && side * shift > 0 && Math.abs(side) < Math.abs(shift);
  }
  for (const other of agents) {
    if (other === agent || isTrafficAgentInactive(other) ||
        Math.abs(other.root.position.y - agent.root.position.y) > 1.8) continue;
    const { x, z } = other.root.position;
    if (Math.abs(x - pose.x) > 30 || Math.abs(z - pose.z) > 30) continue;
    const angle = other.root.rotation.y - pose.yaw;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    if (blocksLane(x, z, c * other.halfWidth + s * other.halfLength,
      c * other.halfLength + s * other.halfWidth, other.currentSpeed)) return false;
  }
  if (player) {
    const angle = (player.vehicleYaw ?? pose.yaw) - pose.yaw;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    const width = player.vehicleHalfWidth ?? 0.45, length = player.vehicleHalfLength ?? 0.45;
    if (blocksLane(player.x, player.z, c * width + s * length, c * length + s * width, 0)) return false;
  }
  if (pedestrians?.some(p => blocksLane(p.x, p.z, p.radius ?? 0.45, p.radius ?? 0.45, 0))) return false;
  if (obstacles) for (const o of obstacles) {
    if (o.isPlayerOccupied || Math.abs(o.y - agent.root.position.y) > 1.8 ||
      Math.abs(o.x - pose.x) > 32 || Math.abs(o.z - pose.z) > 32) continue;
    const angle = o.yaw - pose.yaw;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    if (blocksLane(o.x, o.z, c * o.halfWidth + s * o.halfLength,
      c * o.halfLength + s * o.halfWidth, Math.abs(o.speed ?? 0))) return false;
  }
  return true;
}

function junctionTrim(length: number, node: BandungNodeId) {
  if (junctions.has(node)) return Math.min(length * 0.3, 9);
  return Math.min(length * 0.3, closedEnds.has(node) ? 6 : 5);
}

const JUNCTION_CLEARANCE = 3.4;

function brakingDistance(speed: number, deceleration: number) {
  return speed ** 2 / (2 * deceleration);
}

interface LaneBlocker {
  side: number;
  halfWidth: number;
  gap: number;
  speed: number;
  hazard: boolean;
}

function warnAboutBlockage(agent: TrafficAgent, dt: number, blocker: LaneBlocker | undefined,
  stoppedForSignal: boolean, player: TrafficPlayerInput | undefined, horns: TrafficHornEvent[] | undefined) {
  const close = blocker && blocker.gap < 6 && blocker.speed < 1.3 && (!stoppedForSignal || blocker.hazard);
  agent.blockedTimeSec = close ? agent.blockedTimeSec + dt : 0;
  const urgent = close && blocker.hazard && blocker.gap < 3.2 && agent.currentSpeed > 2.6;
  if (!horns || agent.hornCooldownSec > 0 || (!urgent && agent.blockedTimeSec < 1.25)) return;
  const { x, z } = agent.root.position;
  if (player && Math.hypot(x - player.x, z - player.z) > 65) return;
  horns.push({ x, z, isMotorcycle: agent.kind === 'MOTOR', urgent: Boolean(urgent) });
  agent.hornCooldownSec = 4 + 2.5 * hash01(`horn:${agent.id}`);
}

function obeysStopSignal(agent: TrafficAgent, seg: BandungRoadSegment, node: BandungNodeId,
  room: number, seconds: number) {
  const signal = signalAt(node, seg.roadId, seconds);
  const line = room - signalSetback(seg.length, node) - agent.halfLength;
  return line >= -0.01 &&
    (signal === 'red' || (signal === 'amber' && line >= agent.currentSpeed ** 2 / 9));
}

function canLeaveJunction(agent: TrafficAgent, next: CityTrafficRoute, trim: number,
  agents: readonly TrafficAgent[], obstacles: readonly TrafficVehicleObstacle[] | undefined) {
  const exit = cityRoutePose({ ...next, dist: Math.min(trim, BANDUNG_ROAD_SEGMENTS[next.segIndex].length * 0.42) });
  function blocksExit(x: number, z: number, halfWidth: number, halfLength: number) {
    const dx = x - exit.x, dz = z - exit.z;
    if (Math.abs(dx) > 13 || Math.abs(dz) > 13) return false;
    const side = Math.abs(dx * exit.dirZ - dz * exit.dirX);
    const along = dx * exit.dirX + dz * exit.dirZ;
    return side < agent.halfWidth + halfWidth &&
      along >= -1 && along < agent.halfLength + halfLength + 2.4;
  }
  for (const other of agents) {
    if (other === agent || isTrafficAgentInactive(other)) continue;
    const angle = exit.yaw - other.root.rotation.y;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    if (blocksExit(other.root.position.x, other.root.position.z, c * other.halfWidth + s * other.halfLength,
      c * other.halfLength + s * other.halfWidth)) return false;
  }
  if (obstacles) for (const obstacle of obstacles) {
    if (Math.abs(obstacle.y - agent.root.position.y) > 2.2) continue;
    const angle = exit.yaw - obstacle.yaw;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    if (blocksExit(obstacle.x, obstacle.z, c * obstacle.halfWidth + s * obstacle.halfLength,
      c * obstacle.halfLength + s * obstacle.halfWidth)) return false;
  }
  return true;
}

function throughRoad(route: CityTrafficRoute) {
  const next = route.turn?.next ?? route.next;
  if (!next || next.segIndex === route.segIndex) return;
  const from = BANDUNG_ROAD_SEGMENTS[route.segIndex];
  const to = BANDUNG_ROAD_SEGMENTS[next.segIndex];
  if (from.roadId.startsWith('ir-h-juanda') && to.roadId.startsWith('ir-h-juanda') &&
      (from.dirX * to.dirX + from.dirZ * to.dirZ) * (route.forward === next.forward ? 1 : -1) > .93)
    return 'ir-h-juanda';
  if (from.roadId === to.roadId && route.forward === next.forward) return from.roadId;
}

function selectJunctionTraffic(agents: readonly TrafficAgent[], dt: number, seconds: number,
  obstacles: readonly TrafficVehicleObstacle[] | undefined) {
  const grants = new Map<BandungNodeId, { agent: TrafficAgent; priority: number }>();
  // Keep vehicles already committed separate from the next eligible approach.
  // A continuous stream of through traffic must eventually leave a gap.
  const occupied = new Map<BandungNodeId, string | null>();
  const permitted = new Set<TrafficAgent>();
  const through = new Map<TrafficAgent, BandungNodeId>();
  for (const agent of agents) {
    const route = agent.cityRoute;
    if (!agent.roamCity || !route || agent.fuelStop || isTrafficAgentInactive(agent) ||
        (agent.riderState && agent.riderState !== 'RIDING')) continue;
    const seg = BANDUNG_ROAD_SEGMENTS[route.segIndex];
    const node = route.forward ? seg.toNodeId : seg.fromNodeId;
    if (!junctions.has(node)) continue;
    const room = seg.length - route.dist;
    const trim = junctionTrim(seg.length, node);
    const holdingRoom = trim + agent.halfLength + JUNCTION_CLEARANCE;
    // Some painted stop bars are closer to the centre than the reservation
    // boundary. A red queue at that bar does not occupy the crossing.
    if (!route.turn && obeysStopSignal(agent, seg, node, room, seconds)) continue;
    // Once the nose enters the junction, keep the grant until the vehicle clears it.
    if (route.turn || room < holdingRoom - 0.06) {
      permitted.add(agent);
      const corridor = throughRoad(route) ?? null;
      occupied.set(node, occupied.has(node) && occupied.get(node) !== corridor ? null : corridor);
      continue;
    }
    const approach = room - holdingRoom;
    if (approach > 96) continue;
    if (approach < 3 && agent.currentSpeed < 1.5) route.junctionWait = (route.junctionWait ?? 0) + dt;
    const priority = (route.junctionWait ?? 0) - approach / Math.max(4, agent.currentSpeed);
    const next = planNext(agent, route);
    const shared = throughRoad(route) !== undefined;
    const lowerPriority = priority <= (grants.get(node)?.priority ?? -Infinity);
    if (lowerPriority && !shared) continue;
    if (!canLeaveJunction(agent, next, trim, agents, obstacles)) {
      if (approach > 3 || (route.junctionWait ?? 0) < 3.5) continue;
      // Choose another legal exit when our planned lane has stayed blocked.
      const open = (outgoing.get(node) ?? []).map(index => edges[index]).find(edge =>
        edge.segIndex !== route.segIndex && edge.segIndex !== next.segIndex &&
        !closedEnds.has(edge.to) && canLeaveJunction(agent, {
          segIndex: edge.segIndex, forward: edge.forward, dist: 0,
          laneOffset: laneOffsetFor(agent, edge.segIndex), visits: next.visits,
        }, trim, agents, obstacles));
      if (!open) continue;
      route.next = { segIndex: open.segIndex, forward: open.forward, dist: 0,
        laneOffset: laneOffsetFor(agent, open.segIndex), visits: next.visits };
    }
    if (shared && throughRoad(route)) through.set(agent, node);
    if (!lowerPriority) grants.set(node, { agent, priority });
  }
  for (const [node, { agent }] of grants) {
    if (!occupied.has(node)) permitted.add(agent);
  }
  // Opposing through lanes and their followers can share an unsignalled junction.
  for (const [agent, node] of through) {
    const winner = grants.get(node)?.agent;
    const corridor = throughRoad(agent.cityRoute!);
    if (occupied.has(node)) {
      if (occupied.get(node) !== corridor) continue;
      // Stop admitting followers while a conflicting, exit-clear approach waits.
      if (winner && throughRoad(winner.cityRoute!) !== corridor &&
          (winner.cityRoute!.junctionWait ?? 0) >= 1.5) continue;
      permitted.add(agent);
    } else if (winner && throughRoad(winner.cityRoute!) === corridor) permitted.add(agent);
  }
  return permitted;
}

function driveCityLane(agent: TrafficAgent, agents: readonly TrafficAgent[], dt: number,
  density: number, seconds: number, grants: ReturnType<typeof selectJunctionTraffic>, player?: TrafficPlayerInput,
  pedestrians?: readonly TrafficPedestrianInput[], obstacles?: readonly TrafficVehicleObstacle[],
  horns?: TrafficHornEvent[]) {
  const route = agent.cityRoute!;
  const seg = BANDUNG_ROAD_SEGMENTS[route.segIndex];
  const node = route.forward ? seg.toNodeId : seg.fromNodeId;
  const room = seg.length - route.dist;
  const home = laneOffsetFor(agent, route.segIndex);
  const line = room - signalSetback(seg.length, node) - agent.halfLength;
  const speed = agent.currentSpeed;
  const deceleration = agent.kind === 'MOTOR' ? 2.7 : 2.45;
  const mustStop = !route.turn && obeysStopSignal(agent, seg, node, room, seconds);
  let limit = mustStop ? Math.max(0, line) : Infinity;
  let target = roadSpeed(agent, seg, density);
  const trim = junctionTrim(seg.length, node);
  if (!route.turn && junctions.has(node) && !grants.has(agent)) {
    const holdingRoom = trim + agent.halfLength + JUNCTION_CLEARANCE;
    limit = Math.min(limit, Math.max(0, room - holdingRoom));
  }
  const lookahead = Math.max(60, brakingDistance(Math.max(speed, target), deceleration) + trim);
  const next = room < lookahead ? planNext(agent, route) : undefined;
  if (next) {
    const end = cityRoutePose(next);
    const dot = (route.forward ? 1 : -1) * (seg.dirX * end.dirX + seg.dirZ * end.dirZ);
    if (dot < 0.995) {
      // A small bend can carry more speed than a right-angle turn or a U-turn.
      const nextTrim = Math.min(trim, BANDUNG_ROAD_SEGMENTS[next.segIndex].length * 0.42);
      const radius = Math.max(2.6, nextTrim * Math.sqrt(Math.max(0, 1 + dot) / (1 - dot)));
      const cornerSpeedSquared = 2.9 * radius;
      target = Math.min(target, Math.sqrt(cornerSpeedSquared + 2 * deceleration * Math.max(0, room - trim)));
    }
  }
  const pose = route.turn ? turnPose(route.turn, route.turn.distance) : cityRoutePose(route);
  const { dirX, dirZ } = pose;
  const followingRange = Math.min(100, Math.max(16, brakingDistance(speed, deceleration) + 10));
  const currentSegmentRange = route.turn ? 8 : Math.max(8, room - trim + 3);
  let gap = Infinity, leader: TrafficAgent | undefined;
  let blocker: LaneBlocker | undefined;
  // Close parallel traffic calls for a cautious pass, not a stop in an open lane.
  function clearBeside(clearance: number, distance: number, parallel: boolean) {
    if (clearance < 0 || !parallel) return false;
    const crawl = 2 + 12 * clearance;
    target = Math.min(target, Math.sqrt(crawl * crawl + 2 * deceleration * Math.max(0, distance)));
    return true;
  }
  for (const other of agents) {
    if (other === agent || isTrafficAgentInactive(other)) continue;
    const dx = other.root.position.x - pose.x, dz = other.root.position.z - pose.z;
    const ahead = dx * dirX + dz * dirZ;
    if (ahead <= 0 || ahead > followingRange) continue;
    const sameLane = other.cityRoute?.segIndex === route.segIndex && other.cityRoute.forward === route.forward;
    // Other approaches can line up with the tangent in the distance without being on our path.
    if (!sameLane && ahead > currentSegmentRange) continue;
    const side = dx * dirZ - dz * dirX;
    if (Math.abs(side) > agent.halfWidth + other.halfLength + 0.4) continue;
    if (!sameLane && Math.abs(other.root.position.y - agent.root.position.y) > 2.2) continue;
    const angle = other.root.rotation.y - pose.yaw;
    const cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle));
    const width = other.halfWidth * cos + other.halfLength * sin;
    if (Math.abs(side) >= agent.halfWidth + width + 0.22) continue;
    if (ahead > 11 && !sameLane && other.roamCity && Math.cos(angle) < 0.72) continue;
    const distance = ahead - agent.halfLength - (other.halfLength * cos + other.halfWidth * sin);
    // A staggered neighbour can still be angled from a merge. Its projected
    // width already includes that angle. Keep the final swept step collision-checked.
    const beside = sameLane && !route.turn && !other.cityRoute?.turn && distance <= 0 && cos > .94;
    const clearance = Math.abs(side) - agent.halfWidth - width;
    if (clearBeside(clearance + 1e-6, distance, beside || sin < .12)) continue;
    // At a bend the projected corners can overlap while the actual bodies
    // are clear. Probe a short forward move before treating a neighbour as a leader.
    if (distance < 0 && speed < 2 && cos > .85 && Math.abs(side) > agent.halfWidth &&
        !resolveCarObbVsObb(trafficObb(agent, pose.x + dirX * .35, pose.z + dirZ * .35,
          agent.root.rotation.y), trafficObb(other)).hit) {
      target = Math.min(target, 1.6);
      continue;
    }
    if (distance < gap) {
      gap = distance;
      leader = other;
      if (!other.fuelStop) blocker = { side, halfWidth: width, gap, speed: other.currentSpeed,
        hazard: other.currentSpeed < 0.75 && (cos < 0.87 || !!other.riderState && other.riderState !== 'RIDING') };
      else blocker = undefined;
    }
  }
  function obstacle(x: number, z: number, width: number, length: number, vehicle = false, pace = 0, parallel = false) {
    const dx = x - pose.x, dz = z - pose.z;
    const ahead = dx * dirX + dz * dirZ;
    const side = dx * dirZ - dz * dirX;
    if (ahead < 0 || ahead > currentSegmentRange || Math.abs(side) >= agent.halfWidth + width + 0.32) return;
    const gap = ahead - length - agent.halfLength;
    if (clearBeside(Math.abs(side) - agent.halfWidth - width, gap, parallel)) return;
    if (vehicle && pace < 5.5 && gap - 0.95 < limit && gap < (blocker?.gap ?? Infinity)) {
      blocker = { side, halfWidth: width, gap, speed: pace, hazard: pace < 1.2 };
    }
    limit = Math.min(limit, Math.max(0, gap - 0.95));
  }
  if (player) {
    const w = player.vehicleHalfWidth ?? 0.45, l = player.vehicleHalfLength ?? 1.1;
    const angle = (player.vehicleYaw ?? pose.yaw) - pose.yaw;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    if (player.inVehicle) {
      const occupied = obstacles?.find(o => o.isPlayerOccupied);
      obstacle(player.x, player.z, w * c + l * s, l * c + w * s, true, Math.abs(occupied?.speed ?? 0), s < .12);
    }
    else obstacle(player.x, player.z, 0.4, 0.45);
  }
  if (pedestrians) for (const p of pedestrians) obstacle(p.x, p.z, p.radius ?? 0.42, p.radius ?? 0.42);
  if (obstacles) for (const o of obstacles) {
    if (o.isPlayerOccupied || Math.abs(o.y - agent.root.position.y) > 1.8 ||
        Math.abs(o.x - pose.x) > 100 || Math.abs(o.z - pose.z) > 100) continue;
    const a = o.yaw - pose.yaw, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    obstacle(o.x, o.z, c * o.halfWidth + s * o.halfLength, s * o.halfWidth + c * o.halfLength,
      true, Math.abs(o.speed ?? 0), s < .12);
  }

  const motor = agent.kind === 'MOTOR';
  warnAboutBlockage(agent, dt, blocker, mustStop, player, horns);
  let passLaneClear = true;
  // Bikes can keep a filtering lane up to the stop bar. The signal and junction grant still apply.
  if (route.passLane !== undefined) {
    route.passSec = Math.max(0, (route.passSec ?? 0) - dt);
    const pendingShift = route.passLane - route.laneOffset;
    passLaneClear = Math.abs(pendingShift) <= 0.55 ||
      laneClear(agent, agents, pose, pendingShift, player, pedestrians, obstacles);
    if ((!passLaneClear || !route.passSec || (!motor && room < 17) || (motor && !leader && !mustStop)) &&
        laneClear(agent, agents, pose, home - route.laneOffset, player, pedestrians, obstacles)) {
      route.passLane = undefined;
    }
  } else if (blocker && blocker.gap < (motor ? 17 : 22) && !route.turn &&
      (motor ? room > trim + 1 : room > trim + (agent.blockedTimeSec > .8 ? 3 : 18) && (!mustStop || blocker.hazard)) &&
      blocker.speed < Math.min(motor ? 7.5 : 7, target * 0.72)) {
    const deadStop = speed < 1.3 && blocker.speed < 0.9;
    const inchOut = deadStop && agent.blockedTimeSec > .8 && !mustStop;
    const clearance = blocker.halfWidth + agent.halfWidth + (inchOut && !blocker.hazard ? .2 : .38);
    const margin = agent.halfWidth + 0.28;
    const half = laneHalfWidth(seg);
    const min = margin + (seg.oneWay ? -half : isDuBoulevard(seg) ? DU_BOULEVARD.medianEdge : 0);
    const max = half - margin;
    const preferOuter = motor && hash01(`filter:${agent.id}:${route.visits}`) > 0.5;
    const preferred = preferOuter ? 1 : -1;
    for (const direction of [preferred, -preferred]) {
      const shift = blocker.side + direction * clearance;
      const lane = route.laneOffset + shift;
      // A stopped bike can ease sideways first and then roll past the bumper.
      if (blocker.gap < 0 && blocker.side * shift >= 0) continue;
      const steeringRoom = inchOut ? -Infinity : deadStop ? 0.7 :
        motor ? 0.42 + Math.abs(shift) * 0.55 : 0.95 + Math.abs(shift) / 0.42;
      if (blocker.gap < steeringRoom) continue;
      if (lane >= min && lane <= max && laneClear(agent, agents, pose, shift, player, pedestrians, obstacles)) {
        route.passLane = lane;
        route.passSec = motor ? 5.5 : 4.5;
        break;
      }
    }
  }
  if (route.passLane !== undefined) target = Math.min(target, motor ? (mustStop ? 5.6 : 8.3) : 10);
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
  const motion = integrateTrafficSpeed(speed, target, dt, accelerationByKind[agent.kind],
    deceleration, stoppingGap, pace);
  agent.currentSpeed = motion.speed;
  if (next && room <= trim + 0.001 && !route.turn && !mustStop) startTurn(route, next, trim);
  const step = motion.distance;
  const lane = route.passLane === undefined ? home : passLaneClear ? route.passLane : route.laneOffset;
  const bypassing = route.passLane !== undefined && !!blocker && (!mustStop || line > 0.45);
  const steeringStep = bypassing ? Math.max((motor ? 0.8 : 0.55) * dt, step * 0.8) : step * 0.42;
  const lateralStep = Math.min(1.3 * dt, steeringStep, Math.abs(lane - route.laneOffset) * (1 - Math.exp(-5 * dt)));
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
    if (step > 0) candidate.yaw += Math.atan2(shift, Math.max(3.5 * dt, step)) * 0.6;
  }
  const root = agent.root;
  function steerTo(heading: number) {
    const delta = heading - root.rotation.y;
    return root.rotation.y + Math.max(-2.4 * dt, Math.min(2.4 * dt, Math.atan2(Math.sin(delta), Math.cos(delta))));
  }
  let yaw = steerTo(candidate.yaw);
  const hitsPlayer = () => player && Math.hypot(candidate.x - player.x, candidate.z - player.z) <
    agent.halfWidth + (player.inVehicle ? player.vehicleHalfWidth ?? 0.45 : 0.45);
  const hitsDuringLaneChange = () => Math.abs(shift) > 0.0001 && (
    pedestrians?.some(p => {
      const dx = p.x - candidate.x, dz = p.z - candidate.z;
      const radius = p.radius ?? 0.42;
      return Math.abs(dx * dirX + dz * dirZ) < agent.halfLength + radius &&
        Math.abs(dx * dirZ - dz * dirX) < agent.halfWidth + radius;
    }) || obstacles?.some(o => !o.isPlayerOccupied &&
      Math.abs(o.x - candidate.x) < 7 && Math.abs(o.z - candidate.z) < 7 &&
      Math.abs(o.y - root.position.y) < 1.8 &&
      resolveCarObbVsObb(trafficObb(agent, candidate.x, candidate.z, yaw), o).hit)
  );
  const blocked = () => hitsPlayer() || hitsDuringLaneChange() || overlapsAny(agent, agents, candidate.x, candidate.z, yaw);
  let collision = blocked();
  if (collision && !bend && shift !== 0) {
    // If merging is unsafe, keep advancing in the current gap.
    route.laneOffset = prevOffset;
    candidate = cityRoutePose(route);
    yaw = steerTo(candidate.yaw);
    collision = blocked();
  }
  if (collision && !bend && step > 0 && yaw !== root.rotation.y) {
    // Straightening can swing the tail into the next lane. Roll clear first.
    yaw = root.rotation.y;
    collision = blocked();
  }
  if (collision) {
    route.dist = prevDist;
    route.laneOffset = prevOffset;
    agent.currentSpeed = 0;
    if (!route.turn && route.passSec === 0) route.passLane = undefined;
    return;
  }
  if (bend) {
    bend.distance += step;
    const decay = Math.exp(-step * .6);
    if (bend.offsetX) bend.offsetX *= decay;
    if (bend.offsetZ) bend.offsetZ *= decay;
    if (bend.distance >= bend.length) {
      agent.cityRoute = bend.next;
      const dx = candidate.x - bend.to.x, dz = candidate.z - bend.to.z;
      bend.next.laneOffset += dx * candidate.dirZ - dz * candidate.dirX;
      bend.next.dist = Math.max(0, bend.next.dist + dx * candidate.dirX + dz * candidate.dirZ);
    }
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
  obstacles?: readonly TrafficVehicleObstacle[],
  horns?: TrafficHornEvent[]
): void {
  const dt = Math.min(0.08, Math.max(0, dtSec));
  if (!dt) return;
  const grants = selectJunctionTraffic(agents, dt, seconds, obstacles);
  for (const agent of agents) {
    if (!agent.roamCity || isTrafficAgentInactive(agent)) continue;
    if (agent.kind === 'MOTOR' && agent.riderState && agent.riderState !== 'RIDING') {
      previousMotion.delete(agent);
      const slide = trafficSlide(agent);
      if (slide) slide.x = slide.z = 0;
      continue;
    }
    if (!agent.cityRoute && !agent.fuelStop) beginCityRoute(agent);
    agent.hornCooldownSec = Math.max(0, agent.hornCooldownSec - dt);
    let prev = previousMotion.get(agent);
    if (!prev) {
      prev = { x: 0, z: 0, yaw: 0, speed: 0 };
      previousMotion.set(agent, prev);
    }
    prev.x = agent.root.position.x;
    prev.z = agent.root.position.z;
    prev.yaw = agent.root.rotation.y;
    prev.speed = agent.currentSpeed;
    if (!agent.fuelStop) driveCityLane(agent, agents, dt, densityLevel, seconds, grants, player, pedestrians, obstacles, horns);
    const slide = trafficSlide(agent);
    if (slide && (slide.x || slide.z)) {
      const {dx,dz} = slideStep(slide,dt);
      const x = agent.root.position.x+dx, z = agent.root.position.z+dz;
      if (queryBandungRoadSurface(x,z).onRoad && !obstacles?.some(o => !o.isPlayerOccupied &&
          Math.abs(o.y-agent.root.position.y)<1.8 && resolveCarObbVsObb(trafficObb(agent,x,z),o).hit)) {
        displaceTraffic(agent,dx,dz);
        seatTrafficAgentOnGround(agent);
      } else slide.x = slide.z = 0;
    }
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
