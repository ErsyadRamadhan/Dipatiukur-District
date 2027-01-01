import {
  BANDUNG_NODES,
  BANDUNG_ROADS,
  BANDUNG_ROAD_SEGMENTS,
  PASUPATI_TURN,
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
import { responseStop, updateDispatch, type Incident } from './emergencyDispatch';
import { followingSpeed, integrateTrafficSpeed, trafficSpeedForGap } from './trafficBraking';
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
  clearingSignal?: boolean;
  releaseIn?: number;
  junctionWait?: number;
  exitLane?: number;
  exitSearchAfter?: number;
  stalledSec?: number;
  gapRetrySec?: number;
  yieldSec?: number;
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

function laneBounds(agent: TrafficAgent, route: CityTrafficRoute) {
  const seg = BANDUNG_ROAD_SEGMENTS[route.segIndex];
  const station = route.forward ? route.dist : seg.length - route.dist;
  const half = roadHalfWidthAt(seg, station);
  const margin = agent.halfWidth + .16;
  return {
    min: (seg.oneWay ? -half : isDuBoulevard(seg) ? DU_BOULEVARD.medianEdge : 0) + margin,
    max: half - margin,
  };
}

function centerOutLanes(center: number, min: number, max: number) {
  if (min > max) return [];
  const lanes = [min, max];
  const count = Math.ceil((max - min) / .45);
  for (let i = 1; i < count; i++) lanes.push(min + (max - min) * i / count);
  return lanes.sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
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
  if (seg === PASUPATI_TURN.du && route.forward && along > PASUPATI_TURN.slipStart) {
    return PASUPATI_TURN.outboundPose(along, route.laneOffset);
  }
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

// The two one-way ramps meet at the bottom of the island. A vehicle coming
// downhill must continue into Sekeloa, even when replanning a blocked exit.
function legalContinuation(segIndex: number, edge: CityEdge) {
  return edge.segIndex !== segIndex &&
    !(BANDUNG_ROAD_SEGMENTS[segIndex].roadId === 'sekeloa-down' && edge.roadId === 'sekeloa-up');
}

function chooseNext(agent: TrafficAgent, route: CityTrafficRoute): void {
  const current = edges.find((item) => item.segIndex === route.segIndex && item.forward === route.forward)!;
  const options = (outgoing.get(current.to) ?? [])
    .map((index) => edges[index])
    .filter(edge => legalContinuation(current.segIndex, edge));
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
  offsetRoute(agent,dx,dz);
}

function offsetRoute(agent: TrafficAgent, dx: number, dz: number) {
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
        const first = trafficBody(a), second = trafficBody(b);
        const share = second.mass / (first.mass + second.mass);
        collideVehicles(first, second, hit.pushX, hit.pushZ, trafficObb(a), trafficObb(b));
        displaceTraffic(a, hit.pushX * share, hit.pushZ * share);
        displaceTraffic(b, -hit.pushX * (1-share), -hit.pushZ * (1-share));
        seatTrafficAgentOnGround(a);
        seatTrafficAgentOnGround(b);
      }
    }
    if (!touched) break;
  }
}

// Reuse a tightly packed, ordered broad phase across junction, following,
// overtaking and contact tests. Keep the same order for equal-gap decisions.
// One lane step owns the scratch list until it returns.
class TrafficPositions {
  private coords = new Float64Array(0);
  private readonly matches: TrafficAgent[] = [];
  maxReach = 0;

  begin(agents: readonly TrafficAgent[]) {
    if (this.coords.length < 2 * agents.length) this.coords = new Float64Array(2 * agents.length);
    this.maxReach = 0;
    for (let i=0; i<agents.length; i++) {
      const a = agents[i];
      if (isTrafficAgentInactive(a)) {
        this.coords[2*i] = Infinity;
      } else {
        this.maxReach = Math.max(this.maxReach, a.halfWidth + a.halfLength);
        this.update(i, a);
      }
    }
  }

  end() {
    this.matches.length = 0;
  }

  update(index: number, agent: TrafficAgent) {
    const p = agent.root.position;
    this.coords[2*index] = p.x;
    this.coords[2*index + 1] = p.z;
  }

  within(agents: readonly TrafficAgent[], x: number, z: number, radius: number) {
    const {coords, matches} = this;
    let n = 0;
    for (let i = 0; i < agents.length; i++) {
      if (Math.abs(coords[2*i]-x) <= radius && Math.abs(coords[2*i+1]-z) <= radius) {
        matches[n++] = agents[i];
      }
    }
    matches.length = n;
    return matches;
  }
}

const trafficPositions = new TrafficPositions();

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
    const speed = collideVehicles(trafficBody(agent), player.vehicleBody?.() ?? {
      mass: player.vehicleMassKg ?? (playerObb.halfWidth < .6 ? vehicleMass.MOTOR : vehicleMass.CAR),
      vx: Math.sin(playerObb.yaw)*(player.vehicleSpeed ?? 0),
      vz: Math.cos(playerObb.yaw)*(player.vehicleSpeed ?? 0),
      kick: player.onVehicleImpulse ?? (() => {}),
    },hit.pushX,hit.pushZ,trafficObb(agent),playerObb);
    displaceTraffic(agent, hit.pushX, hit.pushZ);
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
  const alignment = (from.dirX * to.dirX + from.dirZ * to.dirZ) * (route.forward === next.forward ? 1 : -1);
  if (!route.turn && throughRoad(route) && alignment > .93 &&
      isDuBoulevard(from) === isDuBoulevard(to) && from.oneWay === to.oneWay) {
    const { min, max } = laneBounds(agent, next);
    next.laneOffset = Math.min(max, Math.max(min, route.exitLane ?? route.laneOffset));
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

function freeLane(agent: TrafficAgent, agents: readonly TrafficAgent[], pose: Pose, shift: number | undefined,
  player?: TrafficPlayerInput, pedestrians?: readonly TrafficPedestrianInput[],
  obstacles?: readonly TrafficVehicleObstacle[], prefer = 0) {
  const route = agent.cityRoute!;
  // A single sweep cuts occupied strips out of the usable carriageway. Even a
  // narrow motorcycle gap between two queues can fall between fixed samples.
  const search = shift === undefined;
  const bounds = search ? laneBounds(agent, route) : undefined;
  const gaps = bounds ? [[bounds.min - route.laneOffset, bounds.max - route.laneOffset]] : undefined;
  const motor = agent.kind === 'MOTOR';
  const creeping = Math.max(agent.blockedTimeSec, route.stalledSec ?? 0) > .55 && agent.currentSpeed < 1.3;
  // Keep the selected clearance while centring in the gap. Switching to
  // cruising margins on the first forward step would strand us on its edge.
  const filtering = shift !== undefined && route.passLane !== undefined &&
    Math.abs(route.passLane - route.laneOffset - shift) < .001;
  const safetyMargin = creeping || filtering ? (motor ? .12 : .17) : motor ? 0.22 : 0.32;
  const lookahead = creeping ? (motor ? 3.5 : 5.5) :
    motor ? Math.max(8, agent.currentSpeed * 1.7) : Math.max(18, 8 + agent.currentSpeed);

  function blocksLane(x: number, z: number, width: number, length: number, speed: number) {
    const dx = x - pose.x, dz = z - pose.z;
    const along = dx * pose.dirX + dz * pose.dirZ;
    const gap = agent.halfLength + length;
    const closing = Math.max(0, speed - agent.currentSpeed);
    if (along < -gap - (creeping ? .6 : 1.5) - closing * 1.4 || along > gap + lookahead) return false;
    const side = dx * pose.dirZ - dz * pose.dirX;
    const clearance = agent.halfWidth + width + safetyMargin;
    // A neighbour abreast rules out crossing its entire side of the lane.
    const alongside = Math.abs(along) < gap + .04;
    const lo = alongside && side < 0 ? -Infinity : side - clearance;
    const hi = alongside && side > 0 ? Infinity : side + clearance;
    if (!gaps) return shift! > lo && shift! < hi;
    for (let i = gaps.length - 1; i >= 0; --i) {
      const [left, right] = gaps[i];
      if (lo >= right || hi <= left) continue;
      if (lo <= left && hi >= right) gaps.splice(i, 1);
      else if (lo <= left) gaps[i][0] = hi;
      else {
        gaps[i][1] = lo;
        if (hi < right) gaps.push([hi, right]);
      }
    }
    return gaps.length === 0;
  }
  for (const other of agents) {
    if (other === agent || isTrafficAgentInactive(other) ||
        Math.abs(other.root.position.y - agent.root.position.y) > 1.8) continue;
    const { x, z } = other.root.position;
    if (Math.abs(x - pose.x) > 30 || Math.abs(z - pose.z) > 30) continue;
    const angle = other.root.rotation.y - pose.yaw;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    if (blocksLane(x, z, c * other.halfWidth + s * other.halfLength,
      c * other.halfLength + s * other.halfWidth, other.currentSpeed)) return undefined;
  }
  if (player && Math.abs(player.groundY - agent.root.position.y) < 1.8) {
    const angle = (player.vehicleYaw ?? pose.yaw) - pose.yaw;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    const width = player.vehicleHalfWidth ?? 0.45, length = player.vehicleHalfLength ?? 0.45;
    if (blocksLane(player.x, player.z, c * width + s * length, c * length + s * width, 0)) return undefined;
  }
  // No filtering across a person walking beside the queue. They may take
  // another step while a rider is moving into the opening.
  if (pedestrians?.some(p => {
    const r = p.radius ?? .45;
    const dx = p.x - pose.x, dz = p.z - pose.z;
    const along = dx * pose.dirX + dz * pose.dirZ;
    if (search && along >= 0 && along < agent.halfLength + lookahead + 3 &&
        Math.abs(dx * pose.dirZ - dz * pose.dirX) < agent.halfWidth + r + 1.1) return true;
    return blocksLane(p.x, p.z, r + .45, r, 0);
  })) return undefined;
  if (obstacles) for (const o of obstacles) {
    if (o.isPlayerOccupied || Math.abs(o.y - agent.root.position.y) > 1.8 ||
      Math.abs(o.x - pose.x) > 32 || Math.abs(o.z - pose.z) > 32) continue;
    const angle = o.yaw - pose.yaw;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    if (blocksLane(o.x, o.z, c * o.halfWidth + s * o.halfLength,
      c * o.halfLength + s * o.halfWidth, Math.abs(o.speed ?? 0))) return undefined;
  }
  if (!gaps) return shift;
  let best: number | undefined, cost = Infinity;
  for (const [lo, hi] of gaps) {
    if (hi < lo) continue;
    const pad = Math.min((hi - lo) * .5, motor ? .19 : .28);
    const offset = Math.min(hi - pad, Math.max(lo + pad, prefer));
    const score = Math.abs(offset - prefer) - Math.min(.35, (hi - lo) * .33);
    if (score < cost && Math.abs(offset) > .1) {
      best = offset;
      cost = score;
    }
  }
  return best;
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

function junctionApproach(agent: TrafficAgent, seg: BandungRoadSegment, node: BandungNodeId,
  room: number, seconds: number) {
  const signal = signalAt(node, seg.roadId, seconds);
  // Arbitration and braking must use the same bar as the visible light.
  const setback = signal ? signalSetback(seg.length, node, seg.roadId) : junctionTrim(seg.length, node) + JUNCTION_CLEARANCE;
  const line = room - setback - agent.halfLength;
  // A queue can nudge a bumper over the paint. Only a granted crossing
  // (or a vehicle already inside the box when attached) gets to clear on red.
  const entered = agent.cityRoute!.turn || (signal
    ? room < setback || (agent.cityRoute!.clearingSignal && line < 0)
    : line < -.06);
  const mustStop = !entered &&
    (signal === 'red' || signal === 'redAmber' ||
      (signal === 'amber' && Math.max(0, line) >= agent.currentSpeed ** 2 / 9));
  return { signal, line, entered, mustStop };
}

function canLeaveJunction(agent: TrafficAgent, next: CityTrafficRoute, trim: number,
  agents: readonly TrafficAgent[], obstacles: readonly TrafficVehicleObstacle[] | undefined) {
  const exit = cityRoutePose({ ...next, dist: Math.min(trim, BANDUNG_ROAD_SEGMENTS[next.segIndex].length * 0.42) });
  const horizon = Math.min(2, 2 * trim / Math.max(1, agent.currentSpeed));
  function blocksExit(x: number, z: number, halfWidth: number, halfLength: number, pace = 0, brake = 2.5) {
    const dx = x - exit.x, dz = z - exit.z;
    if (Math.abs(dx) > 13 || Math.abs(dz) > 13) return false;
    const side = Math.abs(dx * exit.dirZ - dz * exit.dirX);
    const along = dx * exit.dirX + dz * exit.dirZ;
    if (side >= agent.halfWidth + halfWidth + .12 || along < -1) return false;
    // Project a comfortable stop, or the actual braking rate if it is harder.
    const t = Math.min(horizon, pace / brake);
    return along + (pace - .5 * brake * t) * t < agent.halfLength + halfLength + 2.4;
  }
  for (const other of trafficPositions.within(agents, exit.x, exit.z, 13)) {
    if (other === agent || Math.abs(other.root.position.y - agent.root.position.y) > 2.2) continue;
    const angle = exit.yaw - other.root.rotation.y;
    const alignment = Math.cos(angle), c = Math.abs(alignment), s = Math.abs(Math.sin(angle));
    if (blocksExit(other.root.position.x, other.root.position.z, c * other.halfWidth + s * other.halfLength,
      c * other.halfLength + s * other.halfWidth,
      alignment > .94 && !other.fuelStop ? Math.max(0, other.currentSpeed * alignment) : 0,
      Math.max(2.5, -previousMotion.get(other)!.acceleration))) return false;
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
  // The straight cross-street changes name at Simpang Dago.
  if ((from.roadId === 'dipati-ukur-north' && to.roadId === 'siliwangi') ||
      (from.roadId === 'siliwangi' && to.roadId === 'dipati-ukur-north')) return 'du-siliwangi';
  if (from.roadId.startsWith('ir-h-juanda') && to.roadId.startsWith('ir-h-juanda') &&
      (from.dirX * to.dirX + from.dirZ * to.dirZ) * (route.forward === next.forward ? 1 : -1) > .93)
    return 'ir-h-juanda';
  if (from.roadId === to.roadId && route.forward === next.forward) return from.roadId;
}

function sameTurn(a: CityTrafficRoute, b: CityTrafficRoute) {
  return a.segIndex === b.segIndex && a.forward === b.forward &&
    a.next && b.next && a.next.segIndex === b.next.segIndex && a.next.forward === b.next.forward &&
    Math.abs(a.laneOffset - b.laneOffset) < .55 && Math.abs(a.next.laneOffset - b.next.laneOffset) < .55;
}

function selectJunctionTraffic(agents: readonly TrafficAgent[], dt: number, seconds: number,
  obstacles: readonly TrafficVehicleObstacle[] | undefined) {
  const grants = new Map<BandungNodeId, { agent: TrafficAgent; priority: number }>();
  // Keep vehicles already committed separate from the next eligible approach.
  // A continuous stream of through traffic must eventually leave a gap.
  const occupied = new Map<BandungNodeId, string | CityTrafficRoute | null>();
  const permitted = new Set<TrafficAgent>();
  const candidates = new Map<TrafficAgent, BandungNodeId>();
  for (const agent of agents) {
    const route = agent.cityRoute;
    if (!agent.roamCity || !route || agent.fuelStop || isTrafficAgentInactive(agent) ||
        (agent.riderState && agent.riderState !== 'RIDING')) continue;
    const seg = BANDUNG_ROAD_SEGMENTS[route.segIndex];
    const node = route.forward ? seg.toNodeId : seg.fromNodeId;
    if (!junctions.has(node)) continue;
    const room = seg.length - route.dist;
    const trim = junctionTrim(seg.length, node);
    const { signal, line: approach, entered, mustStop } = junctionApproach(agent, seg, node, room, seconds);
    // Each queued driver reacts to the light, not to a timer started by the preceding car.
    if (mustStop && approach < 75 && agent.currentSpeed < .2) {
      if (approach < 1) route.releaseIn = 0;
      else route.releaseIn ??= .05 + Math.min(.34, approach * .008) + .045 * hash01(agent.id);
    }
    if (signal === 'green' && route.releaseIn !== undefined) {
      route.releaseIn -= dt;
      if (route.releaseIn < -1.8 || agent.currentSpeed > 5) route.releaseIn = undefined;
    }
    // Check the exit during red + amber, but never reserve or enter the box early.
    const preparing = mustStop && signal === 'redAmber' && approach < 3 && agent.currentSpeed < 1.5;
    if (mustStop && !preparing) continue;
    if (entered) {
      permitted.add(agent);
      const movement = throughRoad(route) ?? (signal ? route : null);
      const current = occupied.get(node);
      if (current === undefined) occupied.set(node, movement);
      else if (current !== movement && !(current && typeof current !== 'string' && sameTurn(current, route))) {
        occupied.set(node, null);
      }
      continue;
    }
    if (approach > 96) continue;
    // A green approach that won priority but couldn't move must not keep
    // winning ahead of the neighbouring queue. Retry once the way is clear.
    if (signal && (route.stalledSec ?? 0) > .65 && agent.currentSpeed < .5) route.junctionWait = 0;
    else if (approach < 3 && agent.currentSpeed < 1.5) route.junctionWait = (route.junctionWait ?? 0) + dt;
    const priority = (route.junctionWait ?? 0) - approach / Math.max(4, agent.currentSpeed)
      + (agent.emergencySirenActive && approach < 24 ? 3 : 0);
    const next = planNext(agent, route);
    const shared = throughRoad(route) !== undefined;
    const lowerPriority = priority <= (grants.get(node)?.priority ?? -Infinity);
    if (lowerPriority && !shared && !signal) continue;
    if (!canLeaveJunction(agent, next, trim, agents, obstacles)) {
      const wait = route.junctionWait ?? 0;
      if (approach > 3 || wait < (route.exitSearchAfter ?? .8)) continue;
      route.exitSearchAfter = wait + .35;
      // Try another lane on the same exit before changing the route.
      const { min, max } = laneBounds(agent, next);
      const exitLane = shared && centerOutLanes(next.laneOffset, min, max).find(lane =>
        canLeaveJunction(agent, { ...next, laneOffset: lane }, trim, agents, obstacles));
      if (typeof exitLane === 'number') {
        route.exitLane = next.laneOffset = exitLane;
      } else {
        if (preparing || wait < 3.5 || agent.emergencySirenActive) continue;
        const open = (outgoing.get(node) ?? []).map(index => edges[index]).find(edge =>
          legalContinuation(route.segIndex, edge) && edge.segIndex !== next.segIndex &&
          !closedEnds.has(edge.to) && canLeaveJunction(agent, {
            segIndex: edge.segIndex, forward: edge.forward, dist: 0,
            laneOffset: laneOffsetFor(agent, edge.segIndex), visits: next.visits,
          }, trim, agents, obstacles));
        if (!open) continue;
        route.exitLane = undefined;
        route.next = { segIndex: open.segIndex, forward: open.forward, dist: 0,
          laneOffset: laneOffsetFor(agent, open.segIndex), visits: next.visits };
      }
    }
    if (preparing) continue;
    if (shared || signal) candidates.set(agent, node);
    if (!lowerPriority) grants.set(node, { agent, priority });
  }
  for (const [node, { agent }] of grants) {
    if (!occupied.has(node)) permitted.add(agent);
  }
  for (const [agent, node] of candidates) {
    const winner = grants.get(node)?.agent;
    const current = occupied.get(node);
    // A protected turn can admit a following vehicle on the same track.
    // Adjacent turn lanes merging into one exit must still take turns.
    if (current && typeof current !== 'string') {
      if (sameTurn(current, agent.cityRoute!)) permitted.add(agent);
      continue;
    }
    const corridor = throughRoad(agent.cityRoute!);
    if (!corridor) continue;
    if (current !== undefined) {
      if (current !== corridor) continue;
      // Stop admitting followers while a conflicting, exit-clear approach waits.
      if (winner && throughRoad(winner.cityRoute!) !== corridor &&
          (winner.cityRoute!.junctionWait ?? 0) >= 1.5) continue;
      permitted.add(agent);
    } else if (winner && throughRoad(winner.cityRoute!) === corridor) permitted.add(agent);
  }
  return permitted;
}

function driveCityLane(agent: TrafficAgent, fleet: readonly TrafficAgent[], dt: number,
  density: number, seconds: number, grants: ReturnType<typeof selectJunctionTraffic>, player?: TrafficPlayerInput,
  pedestrians?: readonly TrafficPedestrianInput[], obstacles?: readonly TrafficVehicleObstacle[],
  horns?: TrafficHornEvent[]) {
  const route = agent.cityRoute!;
  const seg = BANDUNG_ROAD_SEGMENTS[route.segIndex];
  const node = route.forward ? seg.toNodeId : seg.fromNodeId;
  const room = seg.length - route.dist;
  const home = laneOffsetFor(agent, route.segIndex);
  const { signal, line, mustStop } = junctionApproach(agent, seg, node, room, seconds);
  const speed = agent.currentSpeed;
  const recovering = (agent.postHitStopSec ?? 0) > 0;
  const deceleration = recovering ? 6.5 : agent.kind === 'MOTOR' ? 2.7 : 2.45;
  const mayProceed = !mustStop && (route.turn || !junctions.has(node) || grants.has(agent));
  const releasing = signal === 'green' && route.releaseIn !== undefined;
  if (!mayProceed) route.stalledSec = 0;
  const unsticking = mayProceed && (route.stalledSec ?? 0) > .65 && speed < 1.3;
  if (route.gapRetrySec) route.gapRetrySec = Math.max(0, route.gapRetrySec - dt);
  let limit = mayProceed ? Infinity : Math.max(0, line);
  let target = roadSpeed(agent, seg, density);
  if (seg === PASUPATI_TURN.du && route.forward) {
    const approach = Math.max(0, PASUPATI_TURN.slipStart - route.dist);
    target = Math.min(target, Math.sqrt(4.7 ** 2 + 2 * deceleration * approach));
  }
  const trim = junctionTrim(seg.length, node);
  const lookahead = Math.max(60, brakingDistance(Math.max(speed, target), deceleration) + trim);
  const next = room < lookahead ? planNext(agent, route) : undefined;
  if (next) {
    const end = cityRoutePose(next);
    // Approach a slower exit at its own pace instead of accelerating across
    // the box and braking the instant the road category changes.
    const exitSpeed = roadSpeed(agent, BANDUNG_ROAD_SEGMENTS[next.segIndex], density);
    if (exitSpeed < target) {
      const remaining = Math.max(0, room - trim);
      target = Math.min(target, Math.sqrt(exitSpeed ** 2 + 2 * deceleration * remaining));
    }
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
  if (agent.emergencyRole) {
    limit = Math.min(limit, responseStop(agent, dirX, dirZ));
    if (agent.emergencySirenActive) target = Math.min(roadPaceKmh[seg.category] / 3.6, target * 1.14);
  }
  const followingRange = Math.min(100, Math.max(16, brakingDistance(speed, deceleration) + 10));
  const nearby = followingRange + 6; // Includes lateral extent and one frame of movement.
  const radius = Math.max(nearby, 40); // Includes sirens (40 m) and both passing lanes (30 m).
  const agents = trafficPositions.within(fleet, pose.x, pose.z, radius);
  const currentSegmentRange = route.turn ? 8 : Math.max(8, room - trim + 3);
  const throughExit = next && throughRoad(route) ? next : undefined;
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
    const range = other.emergencySirenActive ? Math.max(nearby, 40) : nearby;
    if (other === agent || Math.abs(other.root.position.x - pose.x) > range ||
      Math.abs(other.root.position.z - pose.z) > range || isTrafficAgentInactive(other)) continue;
    const sample = previousMotion.get(other)!;
    const dx = sample.x - pose.x, dz = sample.z - pose.z;
    const ahead = dx * dirX + dz * dirZ;
    if (other.emergencySirenActive && !agent.emergencyRole && ahead < 0 && ahead > -38 &&
        Math.cos(sample.yaw - pose.yaw) > .93 && Math.abs(other.root.position.y - agent.root.position.y) < 1.8 &&
        Math.abs(dx * dirZ - dz * dirX) < agent.halfWidth + other.halfWidth + .7) {
      route.yieldSec = 2.2;
    }
    if (ahead <= 0 || ahead > followingRange) continue;
    const sameLane = other.cityRoute?.segIndex === route.segIndex && other.cityRoute.forward === route.forward;
    // Other approaches can line up with the tangent in the distance without being on our path.
    const sameExit = throughExit && other.cityRoute?.segIndex === throughExit.segIndex &&
      other.cityRoute.forward === throughExit.forward;
    if (!sameLane && !sameExit && ahead > currentSegmentRange) continue;
    const side = dx * dirZ - dz * dirX;
    if (Math.abs(side) > agent.halfWidth + other.halfLength + 0.4) continue;
    if (!sameLane && Math.abs(other.root.position.y - agent.root.position.y) > 2.2) continue;
    const angle = sample.yaw - pose.yaw;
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
      if (!other.fuelStop) blocker = { side, halfWidth: width, gap, speed: sample.speed,
        hazard: sample.speed < 0.75 && (cos < 0.87 || !!other.riderState && other.riderState !== 'RIDING') };
      else blocker = undefined;
    }
  }
  let reserve = 0, playerGap = Infinity, playerPace = 0;
  function obstacle(x: number, z: number, width: number, length: number, vehicle = false, pace = 0, parallel = false, occupied = false) {
    const dx = x - pose.x, dz = z - pose.z;
    const ahead = dx * dirX + dz * dirZ;
    const side = dx * dirZ - dz * dirX;
    if (ahead < 0 || ahead > currentSegmentRange || Math.abs(side) >= agent.halfWidth + width + 0.32) return;
    const gap = ahead - length - agent.halfLength;
    if (clearBeside(Math.abs(side) - agent.halfWidth - width, gap, parallel)) return;
    if (vehicle && pace < 5.5 && gap - 0.95 < limit && gap < (blocker?.gap ?? Infinity)) {
      blocker = { side, halfWidth: width, gap, speed: pace, hazard: pace < 1.2 };
    }
    if (occupied) {
      playerGap = Math.max(0,gap-.95);
      playerPace = pace;
    } else if (gap-.95 < limit) {
      limit = Math.max(0,gap-.95);
      reserve = Math.min(.95,Math.max(0,gap));
    }
  }
  if (player) {
    const w = player.vehicleHalfWidth ?? 0.45, l = player.vehicleHalfLength ?? 1.1;
    const angle = (player.vehicleYaw ?? pose.yaw) - pose.yaw;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    if (player.inVehicle) {
      const occupied = obstacles?.find(o => o.isPlayerOccupied);
      const pace = Math.max(0,-Math.cos(angle)*(player.vehicleSpeed ?? occupied?.speed ?? 0));
      obstacle(player.x, player.z, w * c + l * s, l * c + w * s, true, pace, s < .12, true);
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
  const signalQueue = mustStop && (line < 30 || (leader?.roamCity && line < 75 && !blocker?.hazard));
  warnAboutBlockage(agent, dt, blocker, Boolean(signalQueue), player, horns);
  let passLaneClear = true;
  const canShift = !route.turn && room > trim + .001 && !recovering;
  const jammed = speed < 1.3 && agent.blockedTimeSec > (motor ? .55 : .85);
  const pinched = unsticking && junctions.has(node) && room < trim + 14;
  if (route.yieldSec) {
    route.yieldSec = Math.max(0, route.yieldSec - dt);
    if (canShift && !route.gapRetrySec && line > 1.5) {
      const outer = laneBounds(agent, route).max - route.laneOffset;
      if (outer > .15) {
        const shift = freeLane(agent, agents, pose, undefined, player, pedestrians, obstacles, outer);
        if (shift !== undefined && shift > 0) {
          route.passLane = route.laneOffset + shift;
          route.passSec = 3;
        }
      }
      route.gapRetrySec = .3;
    }
    // Ease off only once a clear shoulder has been found.
    if (route.passLane !== undefined && route.passLane >= route.laneOffset) target = Math.min(target, 6.5);
  }
  // A filtering lane lasts until the rear bumper is clear. A green queue
  // gets a chance to start together before looking for another way out.
  if (route.passLane !== undefined && canShift) {
    route.passSec = Math.max(0, (route.passSec ?? 0) - dt);
    const pending = route.passLane - route.laneOffset;
    passLaneClear = Math.abs(pending) < .02 ||
      freeLane(agent, agents, pose, pending, player, pedestrians, obstacles) !== undefined;
    const returning = !route.yieldSec && (!route.passSec || (motor && !leader && !mustStop && room > 17 && Math.abs(pending) < .15));
    if ((!passLaneClear || returning) && !route.gapRetrySec &&
        freeLane(agent, agents, pose, home - route.laneOffset, player, pedestrians, obstacles) !== undefined) {
      route.passLane = undefined;
    }
  }
  const canFilter = blocker && blocker.gap < (motor ? 17 : 22) &&
    (blocker.hazard || !releasing || jammed) &&
    (motor ? line > .45 : (!signalQueue || blocker.hazard) &&
      room > trim + (jammed ? 1 : 18)) &&
    blocker.speed < Math.min(motor ? 7.5 : 7, target * .72);
  if (canShift && !route.gapRetrySec && !route.yieldSec && (canFilter || pinched) &&
      (route.passLane === undefined || !passLaneClear || (jammed && Math.abs(route.passLane - route.laneOffset) < .15))) {
    route.gapRetrySec = .18 + .12 * hash01(agent.id);
    // Positive is kerb-side in left-hand traffic. Prefer passing on the
    // right in a car, but take the nearest usable channel on a motorcycle.
    const shift = freeLane(agent, agents, pose, undefined, player, pedestrians, obstacles, motor ? .12 : -.4);
    if (shift !== undefined) {
      const minGap = jammed || pinched ? -Infinity : speed < 1.3 ? .7 :
        motor ? .42 + Math.abs(shift) * .55 : .95 + Math.abs(shift) / .42;
      if (!blocker || (blocker.gap >= minGap && Math.abs(blocker.side - shift) >= blocker.halfWidth + agent.halfWidth &&
          (blocker.gap >= 0 || blocker.side * shift < 0))) {
        route.passLane = route.laneOffset + shift;
        route.passSec = motor ? 5.5 : 4.5;
        passLaneClear = true;
      }
    }
  }
  if (route.passLane !== undefined) target = Math.min(target, motor ? (mustStop ? 5.6 : 8.3) : 10);
  const hardLimit = limit + reserve;
  let stoppingGap = limit;
  let pace = 0;
  // Keep braking through the following buffer if a vehicle cuts in too late.
  // Only actual body contact may transfer momentum.
  if (playerGap < Infinity) {
    target = Math.min(target, trafficSpeedForGap(playerGap, speed, playerPace, dt, deceleration),
      followingSpeed(playerGap, speed, playerPace, 0, dt, motor));
    if (playerGap + playerPace*dt < stoppingGap) {
      stoppingGap = playerGap;
      pace = playerPace;
      reserve = Infinity;
    }
  }
  if (leader) {
    const front = previousMotion.get(leader)!;
    const alignment = Math.max(0, Math.cos(front.yaw - pose.yaw));
    const alongSpeed = Math.max(0, front.speed * alignment);
    const space = Math.max(0, gap - 0.85);
    if (space + alongSpeed * dt < stoppingGap + pace * dt) {
      stoppingGap = space;
      pace = alongSpeed;
      reserve = Math.max(0, gap - space - .12);
    }
    target = Math.min(target, trafficSpeedForGap(space, speed, alongSpeed, dt, deceleration));
    target = Math.min(target, followingSpeed(space, speed, alongSpeed, front.acceleration * alignment, dt, motor));
  }
  target = Math.min(target, trafficSpeedForGap(limit, speed, 0, dt, deceleration));
  // Pull away briskly on green, tapering back to cruising acceleration by 25 km/h.
  if (releasing && route.releaseIn! > 0) target = 0;
  const launch = signal === 'green' && (releasing || (mayProceed && line < 25)) ? Math.max(0, 1 - speed / 7) : 0;
  const prev = previousMotion.get(agent)!;
  // Feed in throttle instead of jumping straight to maximum acceleration.
  // Keep the full braking envelope available for a cut-in or a red light.
  const peak = accelerationByKind[agent.kind] * (1 + .7 * launch);
  const ramp = launch ? 27 : motor ? 14 : 10;
  const acceleration = Math.min(peak, Math.max(0, prev.acceleration) + ramp * dt);
  const motion = integrateTrafficSpeed(speed, recovering ? 0 : target, dt, acceleration,
    deceleration, stoppingGap, pace, reserve);
  if (recovering && speed - motion.speed > 6.5 * dt) {
    // A stop line can constrain the drive command, not absorb an impact.
    // Physical obstructions are still resolved in the contact pass.
    const slide = trafficSlide(agent);
    if (slide) {
      const residual = speed - motion.speed;
      slide.x += Math.sin(agent.root.rotation.y) * residual;
      slide.z += Math.cos(agent.root.rotation.y) * residual;
    }
  }
  agent.currentSpeed = motion.speed;
  if (next && room <= trim + 0.001 && !route.turn && mayProceed) startTurn(route, next, trim);
  const step = Math.min(motion.distance,hardLimit);
  // Keep parallel queues in their own tracks through the green light.
  const preferredLane = route.exitLane ?? (next && room < 18 && throughRoad(route) ? route.laneOffset : home);
  const lane = route.passLane === undefined ? preferredLane : passLaneClear ? route.passLane : route.laneOffset;
  const bypassing = route.passLane !== undefined && (!!blocker || !!route.yieldSec || (mayProceed && speed < 1.3)) &&
    (!mustStop || line > 0.45);
  // Accelerate into a lane change and brake laterally before reaching its
  // centre. A closed gap cancels the manoeuvre rather than carrying us into it.
  const error = lane - route.laneOffset;
  const lateralAccel = motor ? 4.5 : 3.1;
  const steerLimit = bypassing ? Math.max(motor ? .8 : .55, step / dt * .8) : step / dt * .42;
  const desired = Math.sign(error) * Math.min(motor ? 1.55 : 1.3, steerLimit,
    Math.sqrt(2 * lateralAccel * Math.abs(error)), Math.abs(error) * 4.5);
  const speedAcross = prev.across + Math.max(-lateralAccel*dt, Math.min(lateralAccel*dt, desired-prev.across));
  const shift = !route.turn && error * speedAcross > 0
    ? Math.sign(error) * Math.min(Math.abs(error), Math.abs(speedAcross)*dt, steerLimit*dt) : 0;
  prev.across = shift / dt;
  const prevDist = route.dist, prevOffset = route.laneOffset;
  const bend = route.turn;
  let candidate: Pose;
  if (bend) {
    candidate = turnPose(bend, bend.distance + step);
  } else {
    route.laneOffset += shift;
    route.dist += Math.min(step, Math.max(0, room - trim));
    candidate = cityRoutePose(route);
    if (step > 0) candidate.yaw += Math.atan2(shift, Math.max(2.6 * dt, step)) * .78;
  }
  const root = agent.root;
  function steerTo(heading: number) {
    if (recovering && Math.abs(trafficSlide(agent)?.spin ?? 0) > .06) return root.rotation.y;
    const delta = heading - root.rotation.y;
    const response = 1 - Math.exp(-dt * (motor ? 15 : 10));
    const maxTurn = dt * (motor ? 2.7 : 1.95);
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta)) * response;
    return root.rotation.y + Math.max(-maxTurn, Math.min(maxTurn, turn));
  }
  let yaw = steerTo(candidate.yaw);
  let advanced = bend ? step : route.dist - prevDist;
  const hitsPlayer = () => player && !player.inVehicle && Math.hypot(candidate.x - player.x, candidate.z - player.z) <
    agent.halfWidth + (player.inVehicle ? player.vehicleHalfWidth ?? 0.45 : 0.45);
  const hitsDuringManeuver = () => (bend || Math.abs(shift) > 0.0001) && (
    (player?.inVehicle && Math.abs(player.groundY - root.position.y) < 1.8 &&
      resolveCarObbVsObb(trafficObb(agent, candidate.x, candidate.z, yaw), {
        x: player.x, z: player.z, yaw: player.vehicleYaw ?? 0,
        halfWidth: player.vehicleHalfWidth ?? .4, halfLength: player.vehicleHalfLength ?? 1.1,
      }).hit) ||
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
  const margin = radius - agent.halfWidth - agent.halfLength - trafficPositions.maxReach;
  const blocked = () => {
    // A route change can put a candidate outside this frame's neighbourhood.
    const local = Math.abs(candidate.x-pose.x) < margin && Math.abs(candidate.z-pose.z) < margin;
    return hitsPlayer() || hitsDuringManeuver() || overlapsAny(agent, local ? agents : fleet, candidate.x, candidate.z, yaw);
  };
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
  if (collision && !bend && bypassing && shift !== 0 && speed < 1.3) {
    // Inch sideways before adding steering yaw or crossing the other bumper.
    route.dist = prevDist;
    route.laneOffset = prevOffset + shift;
    candidate = cityRoutePose(route);
    yaw = root.rotation.y;
    advanced = 0;
    collision = blocked();
  }
  if (collision && (hitsPlayer() || hitsDuringManeuver() || motion.speed < .12 || advanced <= 0)) {
    route.dist = prevDist;
    route.laneOffset = prevOffset;
    prev.across = 0;
    agent.currentSpeed = Math.max(0,speed-9*dt);
    if (mayProceed) route.stalledSec = (route.stalledSec ?? 0) + dt;
    if (!route.turn && route.passSec === 0) route.passLane = undefined;
    return;
  }
  if (!bend && route.laneOffset === prevOffset) prev.across = 0;
  if (signal && mayProceed && advanced > 0 && advanced > line) route.clearingSignal = true;
  if (mayProceed) route.stalledSec = advanced > dt * .5 ? 0 : (route.stalledSec ?? 0) + dt;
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

const previousMotion = new WeakMap<TrafficAgent, {
  x: number; z: number; yaw: number; speed: number; acceleration: number; dt: number; across: number;
}>();

function updateVehicleVisuals(agent: TrafficAgent, dt: number, replay=false) {
  const prev = previousMotion.get(agent);
  if (!prev || isTrafficAgentInactive(agent) || (agent.riderState && agent.riderState !== 'RIDING')) return;
  const { position, rotation } = agent.root;
  const distance = Math.hypot(position.x - prev.x, position.z - prev.z);
  if (agent.pitchGroup && agent.root.visible) {
    // The body leans, never the footprint used by collision detection.
    const motor = agent.kind === 'MOTOR';
    const lateral = Math.sin(rotation.y - prev.yaw) * Math.min(18,agent.currentSpeed) / dt;
    const roll = (motor ? -.31 : .048) * Math.tanh(lateral / 5.8);
    agent.pitchGroup.rotation.z += (roll-agent.pitchGroup.rotation.z) * (1-Math.exp(-8*dt));
  }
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
  if (!replay) {
    const braking = agent.currentSpeed < 0.2 || prev.speed - agent.currentSpeed > dt * 0.6;
    if (agent.brakeLights) for (const light of agent.brakeLights) light.visible = braking;
    if (agent.brakeMaterial) agent.brakeMaterial.emissiveIntensity = braking ? 3.8 : 0.45;
  }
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

// Trace upstream from the incident, keeping the connected approaches as
// explicit turns. Never materialise a responder on top of an existing queue.
function dispatchApproach(unit: TrafficAgent, call: Incident | undefined, agents: readonly TrafficAgent[],
  player?: TrafficPlayerInput, obstacles?: readonly TrafficVehicleObstacle[], pedestrians?: readonly TrafficPedestrianInput[]) {
  const yaw = call?.yaw;
  const arrival = nearestEdge(call?.x ?? unit.laneX, call?.z ?? (unit.dirZ === 1 ? unit.maxZ : unit.minZ),
    yaw === undefined ? 0 : Math.sin(yaw), yaw === undefined ? (call ? 0 : unit.dirZ) : Math.cos(yaw));
  let { edge, dist } = arrival;
  let next: CityTrafficRoute | undefined, traced = 0;
  for (let depth = 0; depth < 6 && traced < 205; ++depth) {
    const route: CityTrafficRoute = {
      segIndex: edge.segIndex, forward: edge.forward, dist, laneOffset: laneOffsetFor(unit, edge.segIndex),
      visits: 0, next,
    };
    const { min, max } = laneBounds(unit, route);
    if (max >= min) {
      if (call) route.laneOffset = Math.min(max, min + .65);
      const end = Math.min(dist, edge.length - 14);
      for (let d = Math.min(end, traced + dist - 72); d > 13 && traced + dist - d < 205; d -= 9) {
        route.dist = d;
        const pose = cityRoutePose(route);
        const near = (p: { x: number; z: number }, radius: number) =>
          Math.abs(p.x - pose.x) < radius && Math.abs(p.z - pose.z) < radius;
        if ((player && near(player, 65)) || agents.some(a => a !== unit && !isTrafficAgentInactive(a) &&
            near(a.root.position, 9 + a.halfLength)) || obstacles?.some(o => near(o, 8 + o.halfLength)) ||
            pedestrians?.some(p => near(p, 8))) continue;
        unit.cityRoute = route;
        unit.currentSpeed = call ? 8 : 6;
        unit.blockedTimeSec = unit.postHitStopSec = 0;
        placeAgentOnRoute(unit);
        return true;
      }
    }
    // Prefer an upstream continuation on the same street, respecting one-way roads.
    const upstream = edges.filter(e => e.to === edge.from && legalContinuation(e.segIndex, edge));
    if (!upstream.length) break;
    traced += dist;
    edge = upstream.find(e => e.roadId === edge.roadId) ?? upstream[0];
    dist = edge.length;
    route.dist = 0;
    next = route;
  }
  return false;
}

export function stepCityTraffic(
  agents: readonly TrafficAgent[],
  dtSec: number,
  player?: TrafficPlayerInput,
  densityLevel = 0.5,
  seconds = performance.now() * 0.001,
  pedestrians?: readonly TrafficPedestrianInput[],
  obstacles?: readonly TrafficVehicleObstacle[],
  horns?: TrafficHornEvent[],
  replay?: () => void
): void {
  const dt = Math.min(0.08, Math.max(0, dtSec));
  if (!dt) return;
  if (!replay) for (const unit of agents) {
    if (unit.roamCity && unit.emergencyRole) {
      updateDispatch(unit, agents, dt, player, call => dispatchApproach(unit, call, agents, player, obstacles, pedestrians));
    }
  }
  // Reuse the wheel animation samples for a consistent start-of-step view of every leader.
  for (const agent of agents) {
    if (isTrafficAgentInactive(agent)) {
      previousMotion.delete(agent);
      continue;
    }
    if (!replay && agent.roamCity && (agent.skidX || agent.skidZ)) {
      offsetRoute(agent,agent.skidX ?? 0,agent.skidZ ?? 0);
      agent.skidX = agent.skidZ = 0;
    }
    if (!replay && agent.roamCity && !agent.cityRoute && !agent.fuelStop &&
        (agent.kind !== 'MOTOR' || !agent.riderState || agent.riderState === 'RIDING')) beginCityRoute(agent);
    let prev = previousMotion.get(agent);
    if (!prev) {
      prev = { x: 0, z: 0, yaw: 0, speed: agent.currentSpeed, acceleration: 0, across: 0, dt };
      previousMotion.set(agent, prev);
    }
    prev.acceleration = Math.max(-9, Math.min(6, (agent.currentSpeed - prev.speed) / prev.dt));
    prev.dt = dt;
    prev.x = agent.root.position.x;
    prev.z = agent.root.position.z;
    prev.yaw = agent.root.rotation.y;
    prev.speed = agent.currentSpeed;
  }
  if (replay) {
    replay();
    for (const agent of agents) if (agent.roamCity) updateVehicleVisuals(agent,dt,true);
    return;
  }
  trafficPositions.begin(agents);
  const grants = selectJunctionTraffic(agents, dt, seconds, obstacles);
  for (let i=0; i<agents.length; i++) {
    const agent = agents[i];
    if (!agent.roamCity || isTrafficAgentInactive(agent)) continue;
    if (agent.kind === 'MOTOR' && agent.riderState && agent.riderState !== 'RIDING') {
      const slide = trafficSlide(agent);
      if (slide) slide.x = slide.z = slide.spin = 0;
      continue;
    }
    agent.hornCooldownSec = Math.max(0, agent.hornCooldownSec - dt);
    if (!agent.fuelStop) driveCityLane(agent, agents, dt, densityLevel, seconds, grants, player, pedestrians, obstacles, horns);
    const slide = trafficSlide(agent);
    if (slide && (slide.x || slide.z || slide.spin)) {
      const {dx,dz,yaw} = slideStep(slide,dt);
      const x = agent.root.position.x+dx, z = agent.root.position.z+dz;
      if (queryBandungRoadSurface(x,z).onRoad && !obstacles?.some(o => !o.isPlayerOccupied &&
        Math.abs(o.y-agent.root.position.y)<1.8 && resolveCarObbVsObb(trafficObb(agent,x,z,agent.root.rotation.y+yaw),o).hit)) {
        agent.root.rotation.y += yaw;
        displaceTraffic(agent,dx,dz);
        seatTrafficAgentOnGround(agent);
      } else slide.x = slide.z = slide.spin = 0;
    }
    trafficPositions.update(i, agent);
  }
  trafficPositions.end();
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
