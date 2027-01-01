import type * as THREE from 'three';
import { buildSegmentRibbonGeo, straightPath } from './bandungRoadPaths';
import { buildWalkSkirt, layer, type Footpath, type RoadLayer } from './bandungRoadSurfaces';
import { COURTYARD_UPPER_Y, KAMPUS_DAGO_FRONT_SHIFT_Z } from './labLayout';

// The campus survey is in local street coordinates, just like the adjacent
// storefronts and driveways. Apply DIPATI_UKUR_SHIFT_X only when joining the city.
export function buildCampusPaving(footpaths?: Footpath[]): RoadLayer[] {
  const y = COURTYARD_UPPER_Y, sw = y + .08, kz = KAMPUS_DAGO_FRONT_SHIFT_Z;
  const west = -44.9, east = -32.1;
  const paving = new Map<string, { color: number; parts: THREE.BufferGeometry[] }>();
  function add(name: string, color: number, part: THREE.BufferGeometry) {
    if (!paving.has(name)) paving.set(name, { color, parts: [] });
    paving.get(name)!.parts.push(part);
  }
  // Split the straight runs for independent visibility of distant blocks.
  function run(a: number, b: number, horizontal = false) {
    const [start, end] = horizontal ? straightPath(a, 0, b, 0, 0, 1) : straightPath(0, a, 0, b, 1, 0);
    const count = Math.ceil((b - a) / 12);
    return Array.from({ length: count + 1 }, (_, i) => ({
      ...start, x: start.x + (end.x - start.x) * i / count,
      z: start.z + (end.z - start.z) * i / count, m: end.m * i / count,
    }));
  }
  function strip(name: string, color: number, lat: number, width: number, from: number, to: number,
    height: number, repeat: number, horizontal = false) {
    const geo = buildSegmentRibbonGeo(run(from, to, horizontal), lat - width / 2, lat + width / 2, height, repeat);
    add(name, color, geo);
    return geo;
  }

  strip('JlDipatiUkurAsphaltDeck', 0x515254, -38.5, 12.8, -282, 86, y, 18);
  strip('DipatiUkurJlRadenPatahRoad', 0x515254, -119.2, 9, east, 22, y, 18, true);

  function walk(edge: number, side: number, from: number, to: number, finish = 'CampusSlabs', horizontal = false) {
    const width = horizontal ? 1.7 : 2.3;
    const path = run(from, to, horizontal);
    const inner = edge + Math.min(0, side * width), outer = inner + width;
    const repeat = finish === 'UnikomMedallion' ? 2.95 : 4.8;
    footpaths?.push({ path, roadEdge: edge, outside: edge + side * width, finish, topY: sw, bottomY: y - .09 });
    if (footpaths) return;
    add(finish, 0xa9a59a, buildSegmentRibbonGeo(path, inner, outer, sw, repeat));
    add('CampusKerb', 0x787777, buildWalkSkirt(path, inner, outer, y - .09, sw));
  }
  walk(west, -1, -282, -246.2);
  walk(west, -1, -233, -122.6);
  walk(west, -1, -122.6, -115.2, 'CampusGrooves');
  walk(west, -1, -115.2, -68, 'UnikomMedallion');
  walk(west, -1, -56.8, -24.2, 'MiraclePavers');
  walk(west, -1, -24.2, 84);
  // The vehicle entrance drops to the asphalt over its last 56 cm.
  strip('CampusGrooves', 0x94918b, -46.16, 2.08, -68, -56.8, sw, 4.8);
  const ramp = strip('CampusGrooves', 0x94918b, -44.84, .56, -68, -56.8, y, 4.8);
  const positions = ramp.getAttribute('position'), uv = ramp.getAttribute('uv');
  for (let i = 0; i < positions.count; i++) positions.setY(i, sw - uv.getX(i) * .078);
  ramp.computeVertexNormals();

  // Forklik's dead-end lane connects flush with the east sidewalk.
  strip('DagoTerrazzo', 0xaea498, -61.4, 4.8, -29.8, -27.9, sw, 4.8, true);
  strip('MiraclePavers', 0x9e9b90, -61.4, 4.8, -27.9, -14, sw, 4.8, true);
  walk(east, 1, -282, -123.7);
  walk(east, 1, -114.7, 14.2);
  walk(east, 1, 14.2, 42 + kz, 'DagoTerrazzo');
  walk(east, 1, 49.2 + kz, 86, 'DagoTerrazzo');
  walk(-123.7, -1, -29.8, 22, 'CampusSlabs', true);
  walk(-114.7, 1, -29.8, 22, 'CampusSlabs', true);
  for (const edge of [-125.4, -113]) {
    strip('CampusSlabs', 0xaaa69d, edge + (edge < -119 ? -.25 : .25), .5, -29.8, -7.8, sw, 4.8, true);
  }

  for (const [x, from, to] of [
    [-46.05, -276, -247.6], [-46.05, -232.1, -137], [-46.05, -131, -122.6], [-46.05, -24.2, 82],
    [-30.95, -276, -238.6], [-30.95, -231.8, -142], [-30.95, -142, -124.1],
    [-30.95, -114.3, 40 + kz], [-30.95, 50.6 + kz, 82.6 + kz],
  ]) strip('Tactile', 0xd6ab38, x, .3, from, to, sw + .012, 2.4);

  const paint = (x: number, w: number, a: number, b: number, horizontal = false) =>
    strip('CampusPaint', 0xe2dfd6, x, w, a, b, y + .01, 4, horizontal);
  for (let x = -26; x <= 18; x += 6.2) paint(-119.2, .11, x - 1.3, x + 1.3, true);
  const crossings = [
    { z: 38, length: 3.6, count: 13, start: -44.3, step: .96 },
    { z: -72.8, length: 4.4, count: 14, start: -44.28, step: .89 },
  ];
  const onZebra = (z: number, radius: number) =>
    crossings.some(c => Math.abs(c.z - z) < c.length / 2 + radius + .25);
  for (const { z, length, count, start, step } of crossings) {
    for (let i = 0; i < count; i++) paint(start + i * step, .44, z - length / 2, z + length / 2);
  }
  for (let z = -274; z <= 78; z += 6.6) if (!onZebra(z, 1.4)) paint(-39.2, .11, z - 1.4, z + 1.4);
  const bikeGap = (z: number, radius: number) => onZebra(z, radius) ||
    (z + radius >= -124 && z - radius <= -114) || (z + radius >= 40 + kz && z - radius <= 51 + kz);
  for (let z = -262; z <= 70 + kz; z += 24) {
    if (!bikeGap(z, 1.725)) strip('CampusCycle', 0x608775, -33.24, 1.68, z - 1.725, z + 1.725, y + .008, 3.45);
  }
  for (let z = -274; z <= 78 + kz; z += 4) if (!bikeGap(z, .925)) paint(-34.1, .11, z - .925, z + .925);

  // Drain covers break the painted edge line. Keep them out of driveways.
  for (const isWest of [true, false]) {
    const x = isWest ? -44.52 : -32.36;
    const gaps = isWest ? [[-246.2, -233], [-68, -56.8]] : [[-123.7, -114.7], [42 + kz, 49.2 + kz]];
    for (let z = -270; z <= 78; z += 14) {
      if (onZebra(z, .5) || gaps.some(([a, b]) => z > a - 1 && z < b + 1)) continue;
      strip('Grates', 0x343638, isWest ? -44.62 : -32.38, .44, z - .44, z + .44, y + .009, .88);
      gaps.push([z - .46, z + .46]);
    }
    let start = -281;
    for (const [a, b] of gaps.sort(([a], [b]) => a - b)) {
      if (a > start) paint(x, .1, start, a);
      start = b;
    }
    paint(x, .1, start, 83);
  }
  return Array.from(paving, ([name, { color, parts }]) => layer(name, color, parts));
}
