import { MONJU_SITE_DRIVES, MONJU_SITE_LAWNS, MONJU_SITE_PLAZA } from './monjuSitePlan';
import monjuApproach from './monjuApproach.json';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  DU_BOULEVARD, DU_FORK_HALF_WIDTH, JUANDA_APPROACH_END, JUANDA_GATE_HALF_WIDTH, isDuBoulevard, isDuSouthTaper,
  isJuandaApproach, isSekeloaApproach, roadHalfWidthAt, roadFrameAt, buildSegmentRibbonGeo,
  buildJunctionCornerFillGeos, pathSlice, straightPath, type RoadFrame,
} from './bandungRoadPaths';
import {
  BANDUNG_DIPATI_ANGLE_RAD, BANDUNG_DUMMY_BUILDINGS, BANDUNG_NODES, BANDUNG_ROADS,
  BANDUNG_ROAD_SEGMENTS, BANDUNG_ROAD_PATHS, snapPointToRoadSegment, BORROMEUS_COMPOUND_ZONES,
  DAGO_CROSSINGS, DAGO_INSET_KERBS, PASUPATI_TURN, DAGO_SIDE_STREETS, DAGO_WEST_LOTS,
  DISTRICT_DRIVEWAYS, DISTRICT_GARDENS, MONJU_COMPOUND_ZONES, JUANDA_GAPURA_LAYOUT, SIMPANG_DAGO_MCD_ACCESS,
  SIMPANG_DAGO_TRIM, UNPAD_COMPOUND_ZONES, monjuSitePoint, pxToGame, type BandungDummyBuilding, type BandungNodeId,
} from './BandungRoadNetwork';
import { COURTYARD_UPPER_Y } from './labLayout';
import { getBandungElevationDeltaY } from './bandungElevationProfile';
import { getDipatiUkurStorefrontLots } from './dipatiUkurStorefrontLayout';
import { getDipatiUkurSidewalkSpans, type DipatiUkurSidewalkSection, type SidewalkFinish } from './dipatiUkurSidewalkProfile';
import { islandEdge, islandRise, sekeloaPoint, SEKELOA_YAW, SEKELOA_SOUTH_MOUTH_M, SPBU_INLET_M } from './sekeloaJunctionLayout';
import { isPertaminaDrivewayCut, SPBU_SEKELOA_RISE_M } from './fuelStations';

// Survey layers consumed by the Blender bake and by the offline fallback.
// All distances are in metres. The grade is applied once, before export.
const ROAD_Y = COURTYARD_UPPER_Y;
const SIDEWALK_Y = ROAD_Y + .08;
const BASE_GROUND_Y = ROAD_Y - .14;
const BANDUNG_ASPHALT_REPEAT_M = 18;
const BANDUNG_SIDEWALK_ATLAS_CELLS = {
  TILES: [0, 0],
  SLABS: [1, 0],
  PAVERS: [0, 1],
  PATTERNED_TILES: [1, 1],
} as const satisfies Record<SidewalkFinish, readonly [number, number]>;

const SIDEWALK_ATLAS_SIZE = 1024;
const SIDEWALK_TILE_GUTTER = 8;
const BANDUNG_SIDEWALK_ATLAS_INSET = SIDEWALK_TILE_GUTTER / SIDEWALK_ATLAS_SIZE;

// The baker constructs a kerb profile and continuous paving from each pair
// of edges. Keep the complete path, including cut ends and bend tangents.
export interface Footpath {
  path: readonly RoadFrame[];
  roadEdge: number;
  outside: number;
  topY: number;
  bottomY: number;
  finish: string;
}

export interface RoadLayer {
  name: string;
  color: number;
  geometry: THREE.BufferGeometry;
}

export function layer(name: string, color: number, parts: THREE.BufferGeometry[]): RoadLayer {
  if (!parts.length) throw new Error(`Empty road layer: ${name}`);
  const geometry = mergeGeometries(parts, false);
  if (!geometry) throw new Error(`Incompatible surfaces: ${name}`);
  parts.forEach(g => g.dispose());
  return { name, color, geometry };
}

// Subdivide long straights for elevation. All layers share the curve samples.
function gradeSamples(path: readonly RoadFrame[], spacing = 8) {
  const result = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const count = Math.ceil((b.m - a.m) / spacing);
    for (let j = 1; j < count; j++) {
      const t = j / count;
      result.push({ m: a.m + t * (b.m - a.m), x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z),
        nx: a.nx + t * (b.nx - a.nx), nz: a.nz + t * (b.nz - a.nz) });
    }
    result.push(b);
  }
  return result;
}

// Two edge samples are sufficient for a flat carriageway. Near Sekeloa the
// shoulder drops away from the crown, so interpolate across narrower strips
// until the vertical error is smaller than the thinnest marking.
function pavementStrips(path: readonly RoadFrame[], half: number) {
  function fits(count: number) {
    for (const frame of path) {
      const grade = (u: number) => getBandungElevationDeltaY(
        frame.x + frame.nx * u * half, frame.z + frame.nz * u * half);
      for (let i = 0; i < count; i++) {
        const a = -1 + 2 * i / count, b = a + 2 / count;
        if (Math.abs(grade((a + b) / 2) - (grade(a) + grade(b)) / 2) > .006) return false;
      }
    }
    return true;
  }
  let count = 1;
  while (count < 16 && !fits(count)) count *= 2;
  return count;
}

function sidewalkEdgeFrame(x: number, z: number) {
  const road = snapPointToRoadSegment(x, z);
  if (!road) return null;
  const path = BANDUNG_ROAD_PATHS.paths.get(road.seg);
  if (!path) return null;
  const frame = roadFrameAt(path, road.distToFrom);
  const halfWidth = roadHalfWidthAt(road.seg, road.distToFrom);
  return { road, frame, edge: halfWidth + road.seg.sidewalkWidth };
}

function buildFrontageSlab(
  cx: number,
  cz: number,
  ox: number,
  oz: number,
  halfDepth: number,
  halfWidth: number,
  topY: number,
  bottomY: number
): THREE.BufferGeometry {
  const tx = -oz;
  const tz = ox;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const inset = BANDUNG_SIDEWALK_ATLAS_INSET;
  const scale = .5 - 2 * inset;
  type Point = [number, number, number];
  const point = (d: number, w: number): Point => [cx + ox * d + tx * w, topY, cz + oz * d + tz * w];
  function quad(a: Point, b: Point, c: Point, d: Point, normal: Point, width: number, height: number) {
    const u = inset + scale * Math.min(1, width / 2.4);
    const v = inset + scale * height / 4.8;
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) normals.push(...normal);
    uvs.push(inset, inset, u, inset, u, v, inset, inset, u, v, inset, v);
  }
  function wall(a: Point, b: Point) {
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const length = Math.hypot(dx, dz);
    quad(a, [a[0], bottomY, a[2]], [b[0], bottomY, b[2]], b,
      [-dz / length, 0, dx / length], topY - bottomY, length);
  }
  // The atlas repeats along V. Keep the longer strips intact on level ground.
  const stride = cz - halfWidth - halfDepth >= -282 && cz + halfWidth + halfDepth <= 86 ? 64 : 7;
  for (let x = -halfDepth; x < halfDepth - 1e-6; x += 2.4) {
    const endX = Math.min(halfDepth, x + 2.4);
    for (let z = -halfWidth; z < halfWidth - 1e-6; z += stride) {
      const endZ = Math.min(halfWidth, z + stride);
      const a = point(x, z), b = point(x, endZ), c = point(endX, endZ), d = point(endX, z);
      quad(b, c, d, a, [0, 1, 0], endX - x, endZ - z);
      if (x === -halfDepth) wall(a, b);
      if (endZ === halfWidth) wall(b, c);
      if (endX === halfDepth) wall(c, d);
      if (z === -halfWidth) wall(d, a);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/** Pave the strip between the sidewalk and a street-facing building with the same trotoar. */
function buildBuildingFrontagePad(
  building: BandungDummyBuilding,
  topY: number,
  bottomY: number
): THREE.BufferGeometry | null {
  const edge = sidewalkEdgeFrame(building.cx, building.cz);
  if (!edge || edge.road.seg.isExistingDetailed) return null;
  const dx = building.cx - edge.frame.x;
  const dz = building.cz - edge.frame.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1) return null;
  const ox = dx / dist;
  const oz = dz / dist;
  const tx = -oz;
  const tz = ox;
  const cos = Math.cos(building.rotY);
  const sin = Math.sin(building.rotY);
  const hw = building.width * 0.5;
  const hd = building.depth * 0.5;
  const corners: Array<[number, number]> = [
    [building.cx - hw * cos - hd * sin, building.cz + hw * sin - hd * cos],
    [building.cx + hw * cos - hd * sin, building.cz - hw * sin - hd * cos],
    [building.cx + hw * cos + hd * sin, building.cz - hw * sin + hd * cos],
    [building.cx - hw * cos + hd * sin, building.cz + hw * sin + hd * cos],
  ];
  let front = Infinity;
  let minT = Infinity;
  let maxT = -Infinity;
  for (const [x, z] of corners) {
    front = Math.min(front, (x - edge.frame.x) * ox + (z - edge.frame.z) * oz);
    const t = (x - building.cx) * tx + (z - building.cz) * tz;
    minT = Math.min(minT, t);
    maxT = Math.max(maxT, t);
  }
  const gap = front - edge.edge;
  if (gap < 0.08 || gap > 18 || maxT - minT < 1.2) return null;
  const inner = edge.edge - 0.08;
  const outer = front + 0.24;
  const midT = (minT + maxT) * 0.5;
  return buildFrontageSlab(
    edge.frame.x + ox * (inner + outer) * 0.5 + tx * midT,
    edge.frame.z + oz * (inner + outer) * 0.5 + tz * midT,
    ox,
    oz,
    (outer - inner) * 0.5,
    (maxT - minT) * 0.5 + 0.12,
    topY,
    bottomY
  );
}

function buildStorefrontFrontagePad(
  lotX: number,
  lotZ: number,
  width: number,
  topY: number,
  bottomY: number
): THREE.BufferGeometry | null {
  const edge = sidewalkEdgeFrame(lotX, lotZ);
  if (!edge) return null;
  const dx = lotX - edge.frame.x;
  const dz = lotZ - edge.frame.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1) return null;
  const ox = dx / dist;
  const oz = dz / dist;
  const inner = edge.edge - 0.12;
  const outer = Math.max(dist, edge.edge) + 1.6;
  return buildFrontageSlab(
    edge.frame.x + ox * (inner + outer) * 0.5,
    edge.frame.z + oz * (inner + outer) * 0.5,
    ox,
    oz,
    (outer - inner) * 0.5,
    width * 0.5 + 0.08,
    topY,
    bottomY
  );
}

/** Close the raised Pertamina ramp sides so the slope does not float above the sidewalk. */
function buildRaisedRampSideWalls(
  path: readonly RoadFrame[],
  latA: number,
  latB: number,
  roadY: number,
  outerY: number,
  sidewalkY: number
): THREE.BufferGeometry[] {
  if (path.length < 2) return [];
  const walls: THREE.BufferGeometry[] = [];
  for (const frame of [path[0], path[path.length - 1]]) {
    const steps = 4;
    const positions: number[] = [];
    for (let i = 0; i < steps; i += 1) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const lat0 = latA + (latB - latA) * t0;
      const lat1 = latA + (latB - latA) * t1;
      const top0 = roadY + (outerY - roadY) * t0;
      const top1 = roadY + (outerY - roadY) * t1;
      const bot0 = Math.min(top0, sidewalkY) - 0.03;
      const bot1 = Math.min(top1, sidewalkY) - 0.03;
      const x0 = frame.x + frame.nx * lat0, z0 = frame.z + frame.nz * lat0;
      const x1 = frame.x + frame.nx * lat1, z1 = frame.z + frame.nz * lat1;
      positions.push(
        x0, bot0, z0, x1, bot1, z1, x1, top1, z1,
        x0, bot0, z0, x1, top1, z1, x0, top0, z0
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    const uv = new Float32Array((positions.length / 3) * 2);
    for (let i = 0; i < positions.length / 3; i += 1) {
      uv[i * 2] = positions[i * 3] / 4;
      uv[i * 2 + 1] = positions[i * 3 + 2] / 4;
    }
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    walls.push(geo);
  }
  return walls;
}

/**
 * Builds separate sidewalk paving top geometry and road-facing kanstin curb skirt geometry
 * so top paving tiles and black-and-white Bandung curbs each get dedicated metric textures.
 */
function buildSidewalkTopAndCurbGeo(
  path: readonly RoadFrame[],
  start: number,
  end: number,
  latMin: number,
  latMax: number,
  bottomY: number,
  topY: number,
  finish: SidewalkFinish,
  footpaths?: Footpath[]
): { topParts: THREE.BufferGeometry[]; curb: THREE.BufferGeometry } {
  footpaths?.push({ path: pathSlice(path, start, end),
    roadEdge: latMax <= 0 ? latMax : latMin, outside: latMax <= 0 ? latMin : latMax,
    topY, bottomY, finish });
  const repeatAlong = 4.8;
  const repeatAcross = 2.4;
  const sectionCount = Math.ceil((end - start) / repeatAlong);
  const [column, row] = BANDUNG_SIDEWALK_ATLAS_CELLS[finish];
  const inset = BANDUNG_SIDEWALK_ATLAS_INSET;
  const uvScale = 0.5 - 2 * inset;
  const topParts: THREE.BufferGeometry[] = [];

  // Clip both the paving and the curb at the same atlas boundaries.
  const curbPath: RoadFrame[] = [];
  for (let section = 0; section < sectionCount; section += 1) {
    const from = start + section * repeatAlong;
    const tilePath = pathSlice(path, from, Math.min(end, from + repeatAlong));
    curbPath.push(...tilePath.slice(section === 0 ? 0 : 1));
    for (let left = latMin; left < latMax; left += repeatAcross) {
      const right = Math.min(latMax, left + repeatAcross);
      const tile = buildSegmentRibbonGeo(tilePath, left, right, topY, repeatAlong, repeatAcross);
      const uv = tile.getAttribute('uv');
      for (let i = 0; i < uv.count; i += 1) {
        uv.setXY(i, column * 0.5 + inset + uv.getX(i) * uvScale,
          row * 0.5 + inset + uv.getY(i) * uvScale);
      }
      topParts.push(tile);
    }
  }

  return { topParts, curb: buildWalkSkirt(curbPath, latMin, latMax, bottomY, topY) };
}

export function buildWalkSkirt(
  curbPath: readonly RoadFrame[], latMin: number, latMax: number, bottomY: number, topY: number
) {
  // Close both long edges and the exposed ends at driveways and intersections.
  const sideSegs = curbPath.length * 2;
  const sidePositions = new Float32Array(sideSegs * 18);
  const sideNormals = new Float32Array(sideSegs * 18);
  const sideUvs = new Float32Array(sideSegs * 12);

  function edgePoint(i: number) {
    const forward = i < curbPath.length;
    const frame = curbPath[forward ? i : sideSegs - 1 - i];
    const lat = forward ? latMax : latMin;
    return [frame.x + frame.nx * lat, frame.z + frame.nz * lat];
  }
  let u0 = 0;
  for (let s = 0; s < sideSegs; s += 1) {
    const [sx0, sz0] = edgePoint(s);
    const [sx1, sz1] = edgePoint((s + 1) % sideSegs);
    const length = Math.hypot(sx1 - sx0, sz1 - sz0) || 1;
    const nx = (sz0 - sz1) / length, nz = (sx1 - sx0) / length;
    const u1 = u0 + length / 1.8;
    const pi = s * 18;
    const ui = s * 12;

    sidePositions.set([sx0, bottomY, sz0, sx1, bottomY, sz1, sx1, topY, sz1, sx0, bottomY, sz0, sx1, topY, sz1, sx0, topY, sz0], pi);
    sideUvs.set([u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1], ui);
    u0 = u1;
    sideNormals.set([nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz], pi);
  }

  const curb = new THREE.BufferGeometry();
  curb.setAttribute('position', new THREE.BufferAttribute(sidePositions, 3));
  curb.setAttribute('normal', new THREE.BufferAttribute(sideNormals, 3));
  curb.setAttribute('uv', new THREE.BufferAttribute(sideUvs, 2));

  return curb;
}


function sidewalkDetails(sections: readonly DipatiUkurSidewalkSection[]) {
  const tactile: THREE.BufferGeometry[] = [], grates: THREE.BufferGeometry[] = [], ramps: THREE.BufferGeometry[] = [];
  for (const { record, spans, path, halfWidth, lateralSign: sign } of sections) {
    for (const span of spans) {
      if (record.hasTactilePaving) {
        const lat = sign * (halfWidth + Math.min(1.05, span.widthM * .45));
        tactile.push(buildSegmentRibbonGeo(pathSlice(path, span.startM, span.endM),
          lat - .15, lat + .15, ROAD_Y + span.curbHeightM + .012, 2.4));
      }
      if (record.hasDrainageGrates) {
        const lat = sign * (halfWidth - .28);
        for (let m = span.startM + 6; m < span.endM - 4; m += 22) {
          grates.push(buildSegmentRibbonGeo(pathSlice(path, m - .36, m + .36),
            lat - .19, lat + .19, ROAD_Y + .009, .72));
        }
      }
    }
    for (const cut of record.interruptions) {
      const len = Math.min(.95, (cut.endM - cut.startM) / 2);
      if (len <= 0 || isPertaminaDrivewayCut(cut.reason)) continue;
      for (const first of [true, false]) {
        const join = spans.find(span => first ? span.endM === cut.startM : span.startM === cut.endM);
        if (!join) continue;
        const start = first ? cut.startM : cut.endM - len;
        const ramp = buildSegmentRibbonGeo(pathSlice(path, start, start + len),
          sign * halfWidth, sign * (halfWidth + join.widthM), ROAD_Y, len);
        const position = ramp.getAttribute('position'), uv = ramp.getAttribute('uv');
        for (let i = 0; i < position.count; i++) {
          const t = uv.getY(i);
          position.setY(i, ROAD_Y + .002 + join.curbHeightM * (first ? 1 - t : t));
        }
        ramp.computeVertexNormals();
        ramps.push(ramp);
      }
    }
  }
  return { tactile, grates, ramps };
}

// Rounded aprons connect the actual edges of the four skewed approaches.
function simpangCorners(footpaths?: Footpath[]) {
  const walks: THREE.BufferGeometry[] = [], kerbs: THREE.BufferGeometry[] = [], zebra: THREE.BufferGeometry[] = [];
  const center = BANDUNG_NODES.SIMPANG_DAGO;
  const arm = (id: BandungNodeId, half: number, crossing = 12.2) => {
    const node = BANDUNG_NODES[id];
    const t = new THREE.Vector2(node.x - center.x, node.z - center.z).normalize();
    const n = new THREE.Vector2(t.y, -t.x);
    const at = (m: number, lat: number) => t.clone().multiplyScalar(m).addScaledVector(n, lat);
    const a = at(crossing - 1.55, 0), b = at(crossing + 1.55, 0);
    const strip = straightPath(center.x + a.x, center.z + a.y, center.x + b.x, center.z + b.y, n.x, n.y);
    const width = 2 * half - .85, count = Math.floor(width / .83);
    for (let i = 0; i < count; i++) {
      const lat = width * ((i + .5) / count - .5);
      zebra.push(buildSegmentRibbonGeo(strip, lat - .28, lat + .28, ROAD_Y + .022, 4));
    }
    return { start: at(SIMPANG_DAGO_TRIM, -half), end: at(SIMPANG_DAGO_TRIM, half), n };
  };
  const arms = [arm('SILIWANGI_BEND', 4.8), arm('JUANDA_NORTH_END', DU_BOULEVARD.half),
    arm('DU_CURVE_N2', 6.4, 11.8), arm('JUANDA_KAMPUS', JUANDA_GATE_HALF_WIDTH)];
  for (let i = 0; i < arms.length; i++) {
    const a = arms[i], b = arms[(i + 1) % arms.length];
    const control = a.start.clone().add(b.end).setLength(10.4);
    const points = new THREE.QuadraticBezierCurve(a.start, control, b.end).getPoints(10);
    let m = 0;
    const path = points.map((p, j) => {
      if (j) m += p.distanceTo(points[j - 1]);
      // Interpolate both edges as curves. A normal offset would fold the
      // inner edge over itself where the two wide arms nearly touch.
      const t = j / (points.length - 1);
      const n = a.n.clone().multiplyScalar(-((1 - t) ** 2))
        .addScaledVector(control, 2 * t * (1 - t) / 10.4).addScaledVector(b.n, t * t);
      return { m, x: center.x + p.x, z: center.z + p.y, nx: n.x, nz: n.y };
    });
    const corner = buildSidewalkTopAndCurbGeo(path, 0, m, 0, 1.82, BASE_GROUND_Y, SIDEWALK_Y, 'SLABS', footpaths);
    walks.push(...corner.topParts);
    kerbs.push(corner.curb);
  }
  return { walks, kerbs, zebra };
}

// Keep the cycle lane, median paint and outer pedestrian paths in the same
// survey as the carriageway. The standalone landmark preview uses these too.
export function buildJuandaApproachPaving(roadY: number): RoadLayer[] {
  const road = BANDUNG_ROAD_SEGMENTS.find(isJuandaApproach)!;
  const path = gradeSamples(BANDUNG_ROAD_PATHS.paths.get(road)!, 2);
  const { station } = JUANDA_GAPURA_LAYOUT;
  const lane: THREE.BufferGeometry[] = [], bikes: THREE.BufferGeometry[] = [];
  const paths: THREE.BufferGeometry[] = [], walls: THREE.BufferGeometry[] = [];
  for (const sign of [-1, 1]) {
    const median = sign * .61;
    lane.push(buildSegmentRibbonGeo(pathSlice(path, 14.5, JUANDA_APPROACH_END),
      median - .0475, median + .0475, roadY + .019, 4));
    const divider = sign * (JUANDA_GATE_HALF_WIDTH - 1.47);
    for (let s = 16; s < JUANDA_APPROACH_END; s += 2.8) {
      lane.push(buildSegmentRibbonGeo(pathSlice(path, s - .625, s + .625),
        divider - .05, divider + .05, roadY + .022, 4));
    }
    const x = sign * (JUANDA_GATE_HALF_WIDTH - .84);
    for (const s of [22, 39, 57, 77, 102]) {
      const bike = buildSegmentRibbonGeo(pathSlice(path, s - 1.2, s + 1.2), x - .56, x + .56, roadY + .016, 2.4);
      if (sign > 0) {
        const uv = bike.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getX(i), 1 - uv.getY(i));
      }
      bikes.push(bike);
    }
    const walk = pathSlice(path, station - 17, station + 17);
    const low = sign * 11.51 - 1.225, high = low + 2.45;
    paths.push(buildSegmentRibbonGeo(walk, low, high, roadY + .075, 4.8));
    walls.push(buildWalkSkirt(walk, low, high, roadY - .165, roadY + .075));
  }
  return [
    layer('JuandaApproachCycleMarkings', 0x657d64, bikes),
    layer('JuandaLanePaint', 0xe2dfd6, lane),
    layer('JuandaWalkways', 0xa29f94, paths),
    layer('JuandaWalkwaySides', 0x888880, walls),
  ];
}

export function buildBandungRoadSurfaces(footpaths?: Footpath[]): RoadLayer[] {
  const bicycle: THREE.BufferGeometry[] = [];
  // Low raised triangular vendor refuge between the two slip lanes, independent of traffic.
  const islandOutline = new THREE.Shape();
  islandEdge.forEach(([s, q], i) => {
    if (i === 0) islandOutline.moveTo(-s, q); else islandOutline.lineTo(-s, q);
  });
  islandOutline.closePath();
  const islandGeo = new THREE.ExtrudeGeometry(islandOutline, { depth: 0.08, bevelEnabled: false });
  islandGeo.rotateX(-Math.PI / 2);
  const vertices = islandGeo.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    vertices.setY(i, vertices.getY(i) > 0.04 ? SIDEWALK_Y + islandRise(-vertices.getX(i)) : ROAD_Y - 0.18);
  }
  islandGeo.computeVertexNormals();
  islandGeo.rotateY(SEKELOA_YAW);
  const origin = sekeloaPoint(0, 0);
  islandGeo.translate(origin.x, 0, origin.z);

  // Track max road half-width meeting at each node so sidewalk trims fit 1:1
  const nodeMaxHalfWidth = new Map<BandungNodeId, number>();
  const nodeHasNewRoad = new Set<BandungNodeId>();
  const nodeDegree = new Map<BandungNodeId, number>();
  for (const seg of BANDUNG_ROAD_SEGMENTS) {
    for (const nid of [seg.fromNodeId, seg.toNodeId]) {
      nodeMaxHalfWidth.set(nid, Math.max(nodeMaxHalfWidth.get(nid) ?? 0, seg.halfWidth));
      nodeDegree.set(nid, (nodeDegree.get(nid) ?? 0) + 1);
      if (!seg.isExistingDetailed) nodeHasNewRoad.add(nid);
    }
  }

  function trimAt(id: BandungNodeId, halfWidth: number) {
    if (id === 'DU_BEBEK_ALI') return DU_FORK_HALF_WIDTH + 2.2;
    if (BANDUNG_ROAD_PATHS.rounded.has(id)) return 0;
    if (id === 'SIMPANG_DAGO') return SIMPANG_DAGO_TRIM;
    if (id === 'SILIWANGI_BEND' || id === 'JUANDA_NORTH_END') return 0;
    return (nodeDegree.get(id) ?? 1) >= 2 ? (nodeMaxHalfWidth.get(id) ?? halfWidth) + 1.4 : 0;
  }

  const asphaltParts: THREE.BufferGeometry[] = [];
  const junctionArms = new Map<BandungNodeId, Array<{ dx: number; dz: number; halfWidth: number }>>();
  for (const seg of BANDUNG_ROAD_SEGMENTS) {
    if (seg.isExistingDetailed) continue;
    const path = BANDUNG_ROAD_PATHS.paths.get(seg)!;
    const pushArm = (nid: BandungNodeId, fromStart: boolean) => {
      const a = fromStart ? path[0] : path[path.length - 1];
      const b = fromStart ? path[1] : path[path.length - 2];
      const list = junctionArms.get(nid) ?? [];
      list.push({
        dx: b.x - a.x,
        dz: b.z - a.z,
        halfWidth: roadHalfWidthAt(seg, fromStart ? 0 : seg.length),
      });
      junctionArms.set(nid, list);
    };
    pushArm(seg.fromNodeId, true);
    pushArm(seg.toNodeId, false);
  }
  // Pave the shoulders around the triangular island, below the two traffic ribbons.
  for (const [s0,s1,q0,q1] of [[5,10,-4.4,15.2], [10,16,-4.4,14], [16,21,-4.4,9.2], [21,28,-3.2,4.8]]) {
    const a = sekeloaPoint(s0,0), b = sekeloaPoint(s1,0);
    asphaltParts.push(buildSegmentRibbonGeo(straightPath(a.x,a.z,b.x,b.z,-Math.sin(SEKELOA_YAW),
      -Math.cos(SEKELOA_YAW)),q0,q1,ROAD_Y-0.014,12,12));
  }
  const sidewalkTopParts: THREE.BufferGeometry[] = [];
  const sidewalkSections: DipatiUkurSidewalkSection[] = [];
  const sidewalkCurbParts: THREE.BufferGeometry[] = [];
  const rampWalls: THREE.BufferGeometry[] = [];
  const yellowLineParts: THREE.BufferGeometry[] = [];
  const whiteLineParts: THREE.BufferGeometry[] = [];

  for (const road of BANDUNG_ROADS) {
    if (road.isExistingDetailed) continue;
    let asphaltDistance = 0;
    let dashPhase = 1.5;
    for (const seg of BANDUNG_ROAD_SEGMENTS) {
      if (seg.roadId !== road.id) continue;
      const nA = BANDUNG_NODES[seg.fromNodeId], nB = BANDUNG_NODES[seg.toNodeId];
      const { length: len, dirX, normX } = seg;
      const gateway = isJuandaApproach(seg);
      const sekeloa = isSekeloaApproach(seg);
      const steepApproach = sekeloa || road.id === 'sekeloa-up' || road.id === 'sekeloa-down';
      const path = gradeSamples(BANDUNG_ROAD_PATHS.paths.get(seg)!, gateway || steepApproach ? 2 : 4);
      const hw = seg.halfWidth;
      const westStreets = DAGO_SIDE_STREETS.filter(lane => lane.segment === seg);
      const crossing = DAGO_CROSSINGS.find(c => c.segment === seg);
      const boulevard = isDuBoulevard(seg);
      const taper = isDuSouthTaper(seg);
      const fork = road.id === 'dipati-ukur-south' && (nA.id === 'DU_BEBEK_ALI' || nB.id === 'DU_BEBEK_ALI');
      const variableWidth = fork || gateway || sekeloa || taper;
      const asphaltPath = variableWidth ? path.map(p => {
        const scale = roadHalfWidthAt(seg, p.m) / hw;
        return { ...p, nx: p.nx * scale, nz: p.nz * scale };
      }) : path.slice();
      // Kyai Luhur joins DU opposite the white fence. Both halves of the
      // through road must end on the same miter as the Blender pavement.
      const { penataToLuhur, luhurToWasid } = PASUPATI_TURN;
      if (seg === penataToLuhur || seg === luhurToWasid) {
        const i = seg === penataToLuhur ? 0 : asphaltPath.length - 1;
        const scale = 1 + penataToLuhur.normX * luhurToWasid.normX + penataToLuhur.normZ * luhurToWasid.normZ;
        asphaltPath[i] = {
          ...asphaltPath[i],
          nx: (penataToLuhur.normX + luhurToWasid.normX) / scale,
          nz: (penataToLuhur.normZ + luhurToWasid.normZ) / scale,
        };
      }
      // Subtle hierarchy Y offset eliminates z-fighting wherever roads intersect
      const segRoadY =
        road.category === 'ARTERIAL'
          ? ROAD_Y
          : road.category === 'COLLECTOR'
            ? ROAD_Y - 0.0015
            : ROAD_Y - 0.003;

      // Carry UVs continuously across the strips and along road segments.
      const strips = pavementStrips(asphaltPath, hw);
      const openA = trimAt(nA.id, hw), openB = trimAt(nB.id, hw);
      for (let i = 0; i < strips; i++) {
        const strip = buildSegmentRibbonGeo(asphaltPath, hw * (2 * i / strips - 1),
          hw * (2 * (i + 1) / strips - 1), segRoadY, BANDUNG_ASPHALT_REPEAT_M,
          undefined, asphaltDistance / BANDUNG_ASPHALT_REPEAT_M);
        const uv = strip.getAttribute('uv');
        for (let j = 0; j < uv.count; j++) {
          const u = (i + uv.getX(j)) / strips;
          // Fade out gutter wear where an open intersection replaces the kerb.
          const station = uv.getY(j) * BANDUNG_ASPHALT_REPEAT_M - asphaltDistance;
          const fade = Math.max(openA > 0 ? (openA - station) / 4 : 0, openB > 0 ? (openB - len + station) / 4 : 0);
          const inset = .055 * THREE.MathUtils.clamp(fade, 0, 1);
          uv.setX(j, inset + u * (1 - 2 * inset));
        }
        asphaltParts.push(strip);
      }
      asphaltDistance += len;

      // Clip sidewalks cleanly outside intersection radii so curbs NEVER cross intersecting streets
      // At Pasupati, the elevated deck and the surface road sit beyond
      // the intersection. Keep both curbs and the centre paint out of it.
      const trimA = road.id === 'ir-h-juanda-south-cap' ? PASUPATI_TURN.southStart + 1.1 : trimAt(nA.id, hw);
      const trimB = trimAt(nB.id, hw);
      if (len > trimA + trimB + 2.0) {
        const sw = road.sidewalkWidth;
        if (road.id === 'sekeloa-up' || road.id === 'sekeloa-down') continue;

        // Per-segment, side-independent sidewalk widths, curb heights & real driveway interruptions
        const atPertamina = nA.id === 'SEKELOA_UPPER_S' && nB.id === 'DU_MID_CURVE';
        const posSideLabel = !boulevard && normX >= 0 ? 'EAST' : 'WEST';
        const negSideLabel = posSideLabel === 'EAST' ? 'WEST' : 'EAST';
        const posSwRes = getDipatiUkurSidewalkSpans(
          nA.id,
          nB.id,
          posSideLabel,
          trimA,
          trimB,
          len,
          sw,
          SIDEWALK_Y - ROAD_Y
        );
        const negSwRes = getDipatiUkurSidewalkSpans(
          nA.id,
          nB.id,
          negSideLabel,
          trimA,
          trimB,
          len,
          sw,
          SIDEWALK_Y - ROAD_Y
        );

        for (const [side, result] of [[1, posSwRes], [-1, negSwRes]] as const) {
          const curbPath = variableWidth ? path.map(p => {
            const extra = side * (roadHalfWidthAt(seg, p.m) - hw);
            return { ...p, x: p.x + p.nx * extra, z: p.z + p.nz * extra };
          }) : path;
          const { record } = result;
          let { spans } = result;
          if (side === -1 && road.id === 'ir-h-juanda') {
            for (const { segment, start, end } of DAGO_INSET_KERBS) {
              if (segment !== seg) continue;
              spans = spans.flatMap(span => [
                { ...span, endM: Math.min(span.endM, start) },
                { ...span, startM: Math.max(span.startM, end) },
              ].filter(piece => piece.endM > piece.startM));
            }
          }
          // The Blender strip supplies the garden, slip road and both corner
          // pavements on Kyai Gede. End the generic curb at the same vertices.
          let curbEnd = len;
          if (side === -1 && seg === PASUPATI_TURN.segment) curbEnd = PASUPATI_TURN.start;
          if (seg === PASUPATI_TURN.du) {
            curbEnd = side === 1 ? PASUPATI_TURN.duEnd - PASUPATI_TURN.sideLength : 0;
          }
          if (seg === PASUPATI_TURN.continuation) {
            curbEnd = side === 1 ? len - PASUPATI_TURN.tutorSidewalk : 0;
          }
          if (side === -1) {
            if (seg.fromNodeId === 'DU_HASANUDIN' && seg.toNodeId === 'DU_SINGA') curbEnd = 0;
            // Keep the rounded approach up to the start of the motorcycle court.
            if (taper) curbEnd = 7;
            if (seg.toNodeId === 'DU_UNPAD_NE') curbEnd = len - 13;
            if (seg === PASUPATI_TURN.pagerToPenata || seg === PASUPATI_TURN.penataToLuhur) curbEnd = 0;
            if (seg === PASUPATI_TURN.luhurToWasid || seg === PASUPATI_TURN.singaToWasid) curbEnd = 0;
          }
          if (road.id === 'haur-pancuh') {
            // The Blender corners include the apron and sloped shoulders.
            spans = spans.map(span => ({ ...span, startM: Math.max(span.startM, 24) }))
              .filter(span => span.endM > span.startM);
          }
          const turn = PASUPATI_TURN;
          let start = 0;
          if (boulevard && side === -1) start = monjuApproach.frontageEnd;
          if (seg === turn.penata) start = side === 1 ? turn.penataReturn : turn.shuttleReturn;
          if (seg === turn.wasid) start = side === 1 ? turn.wasidEast : turn.wasidWest;
          if (seg === turn.singa) start = side === 1 ? turn.singaReturn : turn.unpadReturn;
          if (start > 0) {
            spans = spans.map(span => ({ ...span, startM: Math.max(span.startM, start) }))
              .filter(span => span.endM > span.startM);
          }
          if (seg === PASUPATI_TURN.kyai) {
            curbEnd = len - PASUPATI_TURN.kyaiLength(side);
          }
          if (curbEnd < len) {
            spans = spans.map(span => ({ ...span, endM: Math.min(span.endM, curbEnd) }))
              .filter(span => span.endM > span.startM);
          }
          if (road.id === 'hasanudin' && nA.id === 'JUANDA_HASANUDIN') {
            // The court and the villa model both sides of this turn.
            spans = spans.map(span => ({ ...span, startM: Math.max(span.startM, 14.4) }))
              .filter(span => span.endM > span.startM);
          }
          if (side === 1 && road.id === 'ir-h-juanda') {
            const cuts = westStreets.map(lane => ({ at: lane.along, width: lane.mouthWidth, ramp: false }));
            const station = DAGO_WEST_LOTS.find(lot => lot.id === 'spbu' && lot.segment === seg);
            if (station) {
              cuts.push({ at: station.along + 12, width: 8, ramp: true },
                { at: station.along - 14, width: 7, ramp: true });
            }
            for (const { at, width, ramp } of cuts) {
              const start = at - width / 2, end = at + width / 2;
              spans = spans.flatMap(span => [
                { ...span, endM: Math.min(span.endM, start) },
                { ...span, startM: Math.max(span.startM, end) },
              ].filter(piece => piece.endM > piece.startM));
              if (ramp) {
                const apron = buildSegmentRibbonGeo(pathSlice(path, start, end), hw, hw + sw, ROAD_Y, 5);
                const pos = apron.getAttribute('position'), uv = apron.getAttribute('uv');
                for (let i = 0; i < pos.count; i++) if (uv.getX(i)) pos.setY(i, SIDEWALK_Y);
                apron.computeVertexNormals();
                asphaltParts.push(apron);
              }
            }
          }
          if (road.id === 'siliwangi' && nA.id === 'SIMPANG_DAGO' && side === 1) {
            const start = (SIMPANG_DAGO_MCD_ACCESS.minX - nA.x - normX * hw) / dirX;
            const end = (SIMPANG_DAGO_MCD_ACCESS.maxX - nA.x - normX * (hw + sw)) / dirX;
            spans = spans.flatMap((span) => [
              { ...span, endM: Math.min(span.endM, start) },
              { ...span, startM: Math.max(span.startM, end) },
            ].filter((piece) => piece.endM > piece.startM));
          }
          if (record && spans.length > 0) {
            sidewalkSections.push({ record, spans, path: curbPath, halfWidth: hw, lateralSign: side });
          }

          if (atPertamina && record) {
            // Slope the driveway from the asphalt up to the imported slab.
            // Pertamina MASUK/KELUAR meet the raised forecourt, a little above the sidewalk.
            for (const cut of record.interruptions) {
              const section = pathSlice(path, cut.startM, cut.endM);
              const ramp = buildSegmentRibbonGeo(section, side * hw, side * (hw + sw), ROAD_Y, 5);
              const pos = ramp.getAttribute('position'), uv = ramp.getAttribute('uv');
              const outerY = SIDEWALK_Y + (isPertaminaDrivewayCut(cut.reason) ? SPBU_SEKELOA_RISE_M : 0);
              for (let i = 0; i < pos.count; i++) pos.setY(i, uv.getX(i) ? outerY : ROAD_Y);
              ramp.computeVertexNormals();
              asphaltParts.push(ramp);
              if (isPertaminaDrivewayCut(cut.reason)) {
                rampWalls.push(...buildRaisedRampSideWalls(section, side * hw, side * (hw + sw), ROAD_Y, outerY, SIDEWALK_Y));
              }
            }
          }
          for (const sp of spans) {
            const curb = side * hw;
            const outer = side * (hw + sp.widthM);
            const sidewalk = buildSidewalkTopAndCurbGeo(
              curbPath, sp.startM, sp.endM,
              Math.min(curb, outer),
              Math.max(curb, outer),
              ROAD_Y - 0.04,
              ROAD_Y + sp.curbHeightM,
              sekeloa ? 'SLABS' : record?.surfaceFinish ?? 'TILES',
              footpaths
            );
            sidewalkTopParts.push(...sidewalk.topParts);
            sidewalkCurbParts.push(sidewalk.curb);
          }
        }

        // Lane markings along trimmed segment (crisp multi-lane Bandung asphalt markings)
        // Skip painted DOUBLE_YELLOW centerline on DU_UNPAD_NE -> DU_UNPAD_SE (replaced by physical landscaped median!)
        const markY = ROAD_Y + 0.016;
        const duApproach = seg === PASUPATI_TURN.du;
        // Leave room for the full zebra and the stop line on both approaches.
        const paintStart = nA.id === 'SIMPANG_DAGO' ? 14.5
          : nA.id === 'JUANDA_HASANUDIN' && road.id === 'hasanudin' ? 14.4 : trimA;
        const paintEnd = duApproach ? PASUPATI_TURN.duPaintEnd : len - (nB.id === 'SIMPANG_DAGO' ? 14.5 : trimB);
        const marked = pathSlice(gateway || taper ? asphaltPath : path, paintStart, paintEnd);
        if (atPertamina) {
          const at = SPBU_INLET_M - SEKELOA_SOUTH_MOUTH_M;
          const patch = buildSegmentRibbonGeo(pathSlice(path, at + 4, at + 7.6), hw - 1.22, hw - .12, markY, 4);
          bicycle.push(patch);
        }
        const doubleYellow = !duApproach && road.dividerStyle === 'DOUBLE_YELLOW' && !boulevard && !atPertamina && (!variableWidth || taper);
        const dashed = fork || atPertamina || road.dividerStyle === 'DASHED_WHITE';
        if (duApproach) {
          // The single line meets the painted V in Dago-Pasupati.glb.
          whiteLineParts.push(buildSegmentRibbonGeo(marked, -.074, .074, markY, 8));
        } else if (doubleYellow) {
          yellowLineParts.push(buildSegmentRibbonGeo(marked, -0.22, -0.07, markY, 8),
            buildSegmentRibbonGeo(marked, 0.07, 0.22, markY, 8));
        }
        if (!atPertamina && !fork && !sekeloa && (doubleYellow || dashed || road.width >= 7)) {
          const inner = hw - (doubleYellow ? .35 : dashed ? .28 : .26);
          const outer = hw - (doubleYellow ? .2 : dashed ? .16 : .15);
          // Break the curb stripe at the same tangencies as the sidewalk,
          // including the flared corners at the Ganesa turn.
          let west = [{ start: paintStart, end: len - trimB }];
          for (const { along, mouthWidth } of westStreets) {
            west = west.flatMap(({ start, end }) => [
              { start, end: Math.min(end, along - mouthWidth / 2) },
              { start: Math.max(start, along + mouthWidth / 2), end },
            ].filter(p => p.end > p.start));
          }
          for (const { start, end } of west) {
            const piece = duApproach ? pathSlice(path, start, PASUPATI_TURN.duEnd) :
              seg === PASUPATI_TURN.continuation ? pathSlice(path, start, len - PASUPATI_TURN.tutorCorner) :
              westStreets.length ? pathSlice(marked, start, end) : marked;
            whiteLineParts.push(buildSegmentRibbonGeo(piece, inner, outer, markY, 8));
          }
          const east = duApproach ? pathSlice(path, trimA, PASUPATI_TURN.slipStart) :
            seg === PASUPATI_TURN.kyai ? pathSlice(path, trimA, len - PASUPATI_TURN.kyaiCorner) :
            seg === PASUPATI_TURN.segment
              ? pathSlice(marked, trimA, Math.min(len - trimB, PASUPATI_TURN.start)) : marked;
          const eastPaint = boulevard ? pathSlice(east, monjuApproach.entry[1], paintEnd)
            : nB.id === 'DU_UNPAD_NE' ? pathSlice(east, paintStart, Math.min(paintEnd, len - 13))
            : east;
          whiteLineParts.push(buildSegmentRibbonGeo(eastPaint, -outer, -inner, markY, 8));
        }
        if (boulevard || dashed || (doubleYellow && road.width >= 11)) {
          // Carry the dash pattern around a bend, including split dashes at the seam.
          const step = 6.5, dash = 2.8;
          const divider = (hw + (boulevard ? DU_BOULEVARD.medianEdge : 0)) / 2;
          const lanes = atPertamina ? [0, hw - 1.35, 1.35 - hw] : dashed ? [0] : [-divider, divider];
          const halfPaint = dashed ? .09 : .075;
          const continuous = BANDUNG_ROAD_PATHS.rounded.has(nB.id);
          const end = paintEnd;
          let d = paintStart + dashPhase;
          for (; d < end; d += step) {
            if (!continuous && d + dash > end - 1.5) break;
            const from = Math.max(paintStart, d), to = Math.min(end, d + dash);
            if (to - from < .001) continue;
            if (boulevard && from < 74 && to > 56) continue;
            const part = pathSlice(taper ? asphaltPath : path, from, to);
            for (const lane of lanes) {
              if (crossing) {
                const clearance = lane > 0 ? crossing.westHalf : crossing.half;
                if (from < crossing.along + clearance && to > crossing.along - clearance) continue;
              }
              whiteLineParts.push(buildSegmentRibbonGeo(part, lane - halfPaint, lane + halfPaint, markY, 4));
            }
          }
          dashPhase = continuous ? d - step - end : 1.5;
        } else {
          dashPhase = 1.5;
        }
      }
    }
  }

  // Fill the asphalt corners at turns and junctions so the ribbons meet without a circular patch.
  for (const nid of nodeHasNewRoad) {
    if (nid === 'DU_BEBEK_ALI' || BANDUNG_ROAD_PATHS.rounded.has(nid)) continue;
    const arms = junctionArms.get(nid);
    if (!arms || arms.length < 2) continue;
    const n = BANDUNG_NODES[nid];
    asphaltParts.push(...buildJunctionCornerFillGeos(n.x, n.z, arms, ROAD_Y - 0.005, BANDUNG_ASPHALT_REPEAT_M));
  }

  // Zebra crossings at major junctions
  const zebraNodes: readonly BandungNodeId[] = [
    'DU_HASANUDIN',
    'JUANDA_TU',
    // Pasupati's two crossings are split by the refuge in the Blender strip.
  ];
  for (const nid of zebraNodes) {
    const seg = BANDUNG_ROAD_SEGMENTS.find(
      (s) => !s.isExistingDetailed && (s.fromNodeId === nid || s.toNodeId === nid)
    );
    if (!seg) continue;
    const n = BANDUNG_NODES[nid];
    const sign = seg.fromNodeId === nid ? 1 : -1;
    const cx = n.x + seg.dirX * sign * (seg.halfWidth + 2.6);
    const cz = n.z + seg.dirZ * sign * (seg.halfWidth + 2.6);
    const stripes = Math.max(4, Math.floor((seg.width - 1.4) / 1.15));
    for (let k = 0; k < stripes; k += 1) {
      const lat = -seg.halfWidth + 0.9 + k * 1.15;
      whiteLineParts.push(
        buildSegmentRibbonGeo(
          straightPath(cx - seg.dirX * 1.4, cz - seg.dirZ * 1.4,
            cx + seg.dirX * 1.4, cz + seg.dirZ * 1.4, seg.normX, seg.normZ),
          lat,
          lat + 0.52,
          ROAD_Y + 0.016,
          4
        )
      );
    }
  }

  // North approach at BCA. Keep the median exposed and align the stripes
  // with the stop bar used by the traffic simulation.
  const { segment, along, half } = DAGO_CROSSINGS.find(c => c.id === 'pasupati')!;
  const zebra = pathSlice(BANDUNG_ROAD_PATHS.paths.get(segment)!, along - half, along + half);
  for (const side of [-1, 1]) for (let k = 0; k < 9; k++) {
    const start = side * (1.04 + k * .983);
    whiteLineParts.push(buildSegmentRibbonGeo(zebra, start - .225, start + .225, ROAD_Y + .023, 4));
  }

  // The crossing in front of the corner court spans Hasanudin, not the Dago median.
  const hasanudin = BANDUNG_ROAD_SEGMENTS.find(s => s.fromNodeId === 'JUANDA_HASANUDIN' && s.roadId === 'hasanudin')!;
  const crossing = pathSlice(BANDUNG_ROAD_PATHS.paths.get(hasanudin)!, 10.95, 14.05);
  for (let i = 0; i < 11; ++i) {
    const start = -.2 + (i - 5) * .84;
    whiteLineParts.push(buildSegmentRibbonGeo(crossing, start, start + .4, ROAD_Y + .016, 4));
  }

  const frontageParts: THREE.BufferGeometry[] = [];
  // Keep overlapping filler edges below both the sidewalk tiles and shop floors.
  const frontageY = SIDEWALK_Y - 0.015;
  for (const building of BANDUNG_DUMMY_BUILDINGS) {
    if (building.source === 'BLENDER') continue;
    const pad = buildBuildingFrontagePad(building, frontageY, BASE_GROUND_Y - 0.02);
    if (pad) frontageParts.push(pad);
  }
  for (const lot of getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS)) {
    if (lot.name === 'SPBU-Sekeloa') continue;
    const pad = buildStorefrontFrontagePad(lot.x, lot.z, lot.width, frontageY, BASE_GROUND_Y - 0.02);
    if (pad) frontageParts.push(pad);
  }
  // Campus driveways, parking bays and gardens.
  const buildOrientedGroundSlab = (
    cx: number,
    cz: number,
    width: number,
    depth: number,
    rotY: number,
    y: number,
    uvScale: number
  ): THREE.BufferGeometry => {
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const hw = width * 0.5;
    const hd = depth * 0.5;
    const toW = (lx: number, lz: number): [number, number] => [
      cx + lx * cos + lz * sin,
      cz - lx * sin + lz * cos,
    ];
    const [x0, z0] = toW(-hw, -hd);
    const [x1, z1] = toW(hw, -hd);
    const [x2, z2] = toW(hw, hd);
    const [x3, z3] = toW(-hw, hd);
    const uW = Math.max(0.5, width / uvScale);
    const uD = Math.max(0.5, depth / uvScale);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [x0, y, z0, x3, y, z3, x2, y, z2, x0, y, z0, x2, y, z2, x1, y, z1],
        3
      )
    );
    geo.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)
    );
    geo.setAttribute(
      'uv',
      new THREE.Float32BufferAttribute([0, 0, 0, uD, uW, uD, 0, 0, uW, uD, uW, 0], 2)
    );
    return geo;
  };

  const sitePolygon = (outline: readonly (readonly [number, number])[], y: number) => {
    const vertices = outline.map(([east, south]) => new THREE.Vector2(east, south));
    const triangles = THREE.ShapeUtils.triangulateShape(vertices, []);
    const position: number[] = [], uv: number[] = [];
    for (const [a, b, c] of triangles) {
      const up = (vertices[b].y - vertices[a].y) * (vertices[c].x - vertices[a].x) -
        (vertices[b].x - vertices[a].x) * (vertices[c].y - vertices[a].y);
      for (const k of up > 0 ? [a, b, c] : [a, c, b]) {
        const p = vertices[k];
        const { x, z } = monjuSitePoint(p.x, p.y);
        position.push(x, y, z);
        uv.push(p.x / 8, p.y / 8);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.computeVertexNormals();
    return geometry;
  };

  const monjuRibbon = (points: readonly (readonly [number, number])[], width: number, y: number) => {
    const world = [monjuSitePoint(...points[0])];
    for (let i = 1; i < points.length; ++i) {
      const [e0, s0] = points[i - 1], [e1, s1] = points[i];
      const count = Math.ceil(Math.hypot(e1 - e0, s1 - s0) / 8);
      for (let j = 1; j <= count; ++j) {
        world.push(monjuSitePoint(THREE.MathUtils.lerp(e0, e1, j / count), THREE.MathUtils.lerp(s0, s1, j / count)));
      }
    }
    const last = world.length - 1;
    const closed = Math.hypot(world[0].x - world[last].x, world[0].z - world[last].z) < 1e-6;
    let station = 0;
    const path = world.map((p, i) => {
      const a = world[i === 0 ? closed ? last - 1 : 0 : i - 1];
      const b = world[i === last ? closed ? 1 : last : i + 1];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      if (i > 0) station += Math.hypot(p.x - a.x, p.z - a.z);
      return { ...p, m: station, nx: (a.z - b.z) / length, nz: (b.x - a.x) / length };
    });
    return buildSegmentRibbonGeo(path, -width / 2, width / 2, y, 18, 18);
  };

  asphaltParts.push(...MONJU_SITE_DRIVES.map(({ width, points }) => monjuRibbon(points, width, SIDEWALK_Y - .008)));
  const stoneInlay: THREE.BufferGeometry[] = [];
  for (const radius of [46, 48.1, 62.7, 65]) {
    const arc = Array.from({ length: 24 }, (_, i) => {
      const angle = (2 * i / 23 - 1) * (radius < 50 ? 1.39 : .78);
      return [radius * Math.sin(angle), radius * Math.cos(angle)] as const;
    });
    stoneInlay.push(monjuRibbon(arc, .27, SIDEWALK_Y + .007));
  }
  for (const east of [-37, -26, -15, -4, 7, 18, 29, 40]) {
    const south = Math.sqrt(55 ** 2 - east ** 2);
    for (const radius of [3.15, 4.46]) {
      const loop = Array.from({ length: 17 }, (_, i) => {
        const a = i * Math.PI / 8;
        return [east + radius * Math.cos(a), south + radius * Math.sin(a)] as const;
      });
      stoneInlay.push(monjuRibbon(loop, .24, SIDEWALK_Y + .007));
    }
  }

  const compoundPavingParts = [sitePolygon(MONJU_SITE_PLAZA, SIDEWALK_Y + .001)];
  const compoundGardenParts = MONJU_SITE_LAWNS.map(outline => sitePolygon(outline, SIDEWALK_Y - .019));
  const tamanZones = MONJU_COMPOUND_ZONES.filter(zone => zone.id.startsWith('monju-taman1-'));
  for (const zones of [BORROMEUS_COMPOUND_ZONES, UNPAD_COMPOUND_ZONES, tamanZones, DISTRICT_GARDENS, DISTRICT_DRIVEWAYS]) {
    for (let i = 0; i < zones.length; i += 1) {
      const zone = zones[i];
      // Long gardens and driveways need intermediate elevation samples.
      if (zones === DISTRICT_GARDENS || zones === DISTRICT_DRIVEWAYS || zones === BORROMEUS_COMPOUND_ZONES) {
        const garden = zone.kind === 'GARDEN';
        const plane = new THREE.PlaneGeometry(zone.width, zone.depth,
          Math.ceil(zone.width / 6), Math.ceil(zone.depth / 6));
        plane.rotateX(-Math.PI / 2);
        plane.rotateY(zone.rotY);
        plane.translate(zone.cx, SIDEWALK_Y - (garden ? 0.006 : 0.012), zone.cz);
        const uv = plane.getAttribute('uv');
        for (let j = 0; j < uv.count; j++) {
          uv.setXY(j, uv.getX(j) * zone.width / 8, uv.getY(j) * zone.depth / 8);
        }
        const target = garden ? compoundGardenParts : compoundPavingParts;
        target.push(plane.toNonIndexed());
        plane.dispose();
      } else if (zone.kind === 'PARKING') {
        compoundPavingParts.push(
          buildOrientedGroundSlab(
            zone.cx,
            zone.cz,
            zone.width,
            zone.depth,
            zone.rotY,
            SIDEWALK_Y - 0.012,
            10
          )
        );
      } else {
        compoundGardenParts.push(
          buildOrientedGroundSlab(
            zone.cx,
            zone.cz,
            zone.width,
            zone.depth,
            zone.rotY,
            SIDEWALK_Y - 0.006,
            8
          )
        );
      }
    }
  }

  // The Borromeus parking markings are in the Blender model.
  const bormeRot = -BANDUNG_DIPATI_ANGLE_RAD;
  for (let px = 290; px <= 316; px += 3.2) {
    const nBay = pxToGame(px - 7, 502);
    whiteLineParts.push(
      buildOrientedGroundSlab(nBay.x, nBay.z, 0.14, 4.6, bormeRot, SIDEWALK_Y - 0.004, 2)
    );
    const sBay = pxToGame(px + 2, 616.5);
    whiteLineParts.push(
      buildOrientedGroundSlab(sBay.x, sBay.z, 0.14, 4.6, bormeRot, SIDEWALK_Y - 0.004, 2)
    );
  }
  // Painted parking stall ticks along Monju east perimeter driveway
  for (let py = 514; py <= 586; py += 2.8) {
    const eBay = pxToGame(443.2, py);
    whiteLineParts.push(
      buildOrientedGroundSlab(eBay.x, eBay.z, 4.6, 0.14, bormeRot, SIDEWALK_Y - 0.004, 2)
    );
  }


  const { tactile, grates, ramps } = sidewalkDetails(sidewalkSections);
  const { walks, kerbs, zebra: simpangZebra } = simpangCorners(footpaths);
  return [
    ...buildJuandaApproachPaving(ROAD_Y),
    { name: 'SekeloaVendorIsland', color: 0x999994, geometry: islandGeo },
    layer('BandungRoadsAsphaltMesh', 0x555555, asphaltParts),
    layer('BandungSidewalksMesh', 0xa6a49c, sidewalkTopParts),
    layer('BandungSidewalkCurbsMesh', 0x858580, sidewalkCurbParts),
    layer('BandungBuildingFrontageMesh', 0x96928c, frontageParts),
    layer('BandungYellowMarkingsMesh', 0xe8b735, yellowLineParts),
    layer('BandungWhiteMarkingsMesh', 0xe4e2d9, [...whiteLineParts, ...simpangZebra]),
    layer('MonjuStoneInlay', 0xbab19a, stoneInlay),
    layer('BandungCompoundPaving', 0x787671, compoundPavingParts),
    layer('BandungCompoundGardens', 0x4b6b3c, compoundGardenParts),
    layer('PertaminaCycleMarking', 0x659077, bicycle),
    layer('SimpangPaving', 0x98958e, walks),
    layer('SimpangKerb', 0x999994, kerbs),
    layer('Tactile', 0xe4ae26, tactile),
    layer('Grates', 0x343434, grates),
    layer('DrivewayRamp', 0xa8aba5, ramps),
    ...(rampWalls.length ? [layer('StationRampWalls', 0x868580, rampWalls)] : []),
  ];
}
