import { getDipatiUkurSidewalkSpans } from './dipatiUkurSidewalkProfile';
import { SEKELOA_SOUTH_MOUTH_M } from './sekeloaJunctionLayout';
import { BANDUNG_CITY_COLLIDERS, BANDUNG_DUMMY_BUILDINGS, BANDUNG_ROAD_SEGMENTS, isPointInsideUnpadCompound, queryBandungRoadSurface } from './BandungRoadNetwork';
import { getDipatiUkurStorefrontLots, overlapsDipatiUkurStorefront } from './dipatiUkurStorefrontLayout';
import { Vector3 } from 'three';
import { buildNeoToSekeloaRow } from './NeoToSekeloaRowBuilder';
import { expect, test } from 'vitest';
import { buildDipatiUkurStorefronts } from './DipatiUkurStorefronts';

test('places both storefront rows through Villa Parfum and Gugum', () => {
  const map = buildDipatiUkurStorefronts(1.26);
  const names = map.group.children.map((lot) => lot.name);
  expect(names).toHaveLength(47);
  expect(names[names.indexOf('Villa-Parfum-Pasteur-Jaya-DU') + 1]).toBe('Jaya-Abadi-DU');
  const layout = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS);
  const width = (name: string) => layout.find((lot) => lot.name === name)!.width;
  const pasteur = map.group.getObjectByName('Villa-Parfum-Pasteur-Jaya-DU')!;
  const jaya = map.group.getObjectByName('Jaya-Abadi-DU')!;
  expect(Math.hypot(pasteur.position.x - jaya.position.x, pasteur.position.z - jaya.position.z)).toBeCloseTo((width(pasteur.name) + width(jaya.name)) / 2);
  const aboy = map.group.getObjectByName('A-Boy-Jaya-DU')!;
  expect(Math.hypot(aboy.position.x - jaya.position.x, aboy.position.z - jaya.position.z)).toBeCloseTo((width(jaya.name) + width(aboy.name)) / 2);
  const gerobak = map.group.getObjectByName('Gerobak-Billboard-DU')!;
  // At the bend the adjacent front corners meet while the two yaws differ.
  const seam = aboy.localToWorld(aboy.position.clone().set(width(aboy.name) / 2, 0, 0));
  const start = gerobak.localToWorld(gerobak.position.clone().set(-width(gerobak.name) / 2, 0, 0));
  expect(seam.distanceTo(start)).toBeLessThan(.01);
  expect(names).toContain('Fotokopi-Gugum-DU');
  expect(names.every((name) => name.length > 0)).toBe(true);
  map.dispose();
  expect(map.group.children).toHaveLength(0);
});

test('keeps imported lots clear of generated buildings and culls distant lots', () => {
  const lots = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS);
  expect(BANDUNG_DUMMY_BUILDINGS.some((building) =>
    lots.some((lot) => overlapsDipatiUkurStorefront(building, lot)))).toBe(false);

  const map = buildDipatiUkurStorefronts(1.26);
  map.updateVisibility({ x: -113.6, z: -781.7 }, 65);
  const visible = map.group.children.filter((lot) => lot.visible).length;
  expect(visible).toBeGreaterThan(0);
  expect(visible).toBeLessThan(lots.length);
  map.dispose();
});
test('aligns Apotek with Indomaret Gang Cabang across Dipati Ukur', () => {
  const lots = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS);
  const apotek = lots.find((lot) => lot.name === 'Apotek-DU')!;
  const indomaret = lots.find((lot) => lot.name === 'Indomaret-Gang-Cabang-DU')!;
  const along = (indomaret.x - apotek.x) * Math.cos(apotek.yaw)
    - (indomaret.z - apotek.z) * Math.sin(apotek.yaw);
  expect(along).toBeCloseTo(0);
  expect(Math.cos(apotek.yaw - indomaret.yaw)).toBeCloseTo(-1);
});
test('ends the photocopy and vendor row before the UNPAD frontage', () => {
  const road = BANDUNG_ROAD_SEGMENTS.find((segment) =>
    segment.fromNodeId === 'DU_BEBEK_ALI' && segment.toNodeId === 'DU_UNPAD_NE')!;
  const lots = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS);
  const vendor = lots.find((lot) => lot.name === 'Gerobak-Billboard-DU')!;
  const station = (vendor.x - road.ax) * road.dirX + (vendor.z - road.az) * road.dirZ;
  expect(road.length - station - vendor.width / 2).toBeGreaterThan(28);
  const approach = BANDUNG_ROAD_SEGMENTS.find(s => s.fromNodeId === 'DU_MID_CURVE')!;
  const corner = lots.find(l => l.name === 'Fotokopi-Gugum-DU')!;
  const toFork = (road.ax - corner.x) * approach.dirX + (road.az - corner.z) * approach.dirZ;
  expect(corner.width).toBeCloseTo(14.9);
  expect(toFork - corner.width / 2).toBeCloseTo(19);
  for (const lot of lots) {
    const cos = Math.cos(lot.yaw), sin = Math.sin(lot.yaw);
    for (const a of [-lot.width / 2, lot.width / 2]) {
      for (const b of [0, lot.depth]) {
        const x = lot.x + a * cos - b * sin, z = lot.z - a * sin - b * cos;
        expect(isPointInsideUnpadCompound(x, z), lot.name).toBe(false);
        expect(queryBandungRoadSurface(x, z).onRoad, lot.name).toBe(false);
      }
    }
  }
});

test('leaves both paved shoulders open at Teuku Umar and tapers before the median', () => {
  const road = BANDUNG_ROAD_SEGMENTS.find(s => s.fromNodeId === 'DU_BEBEK_ALI')!;
  for (const side of [-1, 1]) {
    for (let m = 0; m <= 20; m += 2) {
      for (let r = 0; r <= 8; r++) {
        const x = road.ax + m * road.dirX + r * side * road.normX;
        const z = road.az + m * road.dirZ + r * side * road.normZ;
        expect(queryBandungRoadSurface(x, z).onRoad).toBe(true);
        const hit = BANDUNG_CITY_COLLIDERS.find(c => x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ);
        expect(hit, hit?.id).toBeUndefined();
      }
    }
    const x = road.bx - 6 * road.dirX + 11 * side * road.normX;
    const z = road.bz - 6 * road.dirZ + 11 * side * road.normZ;
    expect(queryBandungRoadSurface(x, z).onRoad).toBe(false);
  }
});

test('places the shared building opposite the southern Sekeloa turn, flush with Pertamina and Cititrans', () => {
  const lots = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS);
  const road = BANDUNG_ROAD_SEGMENTS.find(s => s.fromNodeId === 'DU_SEKELOA' && s.toNodeId === 'SEKELOA_UPPER_S')!;
  const row = ['Alfamart-Piercing-DU', 'SPBU-Sekeloa', 'Cititrans-DU53'].map(name => {
    const matches = lots.filter(lot => lot.name === name);
    expect(matches).toHaveLength(1);
    const lot = matches[0];
    const dx = lot.x - road.ax, dz = lot.z - road.az;
    expect(dx * road.dirZ - dz * road.dirX).toBeCloseTo(-road.halfWidth - road.sidewalkWidth);
    expect(Math.sin(lot.yaw)).toBeCloseTo(road.dirZ);
    expect(Math.cos(lot.yaw)).toBeCloseTo(-road.dirX);
    const mid = dx * road.dirX + dz * road.dirZ;
    return { north: mid - lot.width / 2, south: mid + lot.width / 2 };
  });
  expect(row[0].north).toBeLessThan(road.length);
  expect(row[0].south).toBeGreaterThan(road.length);
  expect(row[1].north).toBeCloseTo(row[0].south);
  expect(row[2].north).toBeCloseTo(row[1].south);
});

test('joins the house to the Alfamart stairs and leaves its sidewalk open', () => {
  const lots = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS);
  const house = lots.find(l => l.name === 'Rumah-Sekeloa-DU')!;
  const shops = lots.find(l => l.name === 'Alfamart-Piercing-DU')!;
  const cos = Math.cos(house.yaw), sin = Math.sin(house.yaw);
  const spacing = (house.width + shops.width) / 2;
  expect(house.x - shops.x).toBeCloseTo(spacing * cos);
  expect(house.z - shops.z).toBeCloseTo(-spacing * sin);
  for (const back of [-1, 2.54]) {
    const x = house.x + 16 * cos - back * sin;
    const z = house.z - 16 * sin - back * cos;
    expect(BANDUNG_CITY_COLLIDERS.some(c =>
      x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ)).toBe(back > 0);
  }
  const row = buildNeoToSekeloaRow({ groundY: 0 });
  const wall = row.group.getObjectByName('WaroengSteakHouseBoundary')!;
  for (const depth of [-8, 0, 8]) {
    const point = wall.localToWorld(new Vector3(0, 0, depth));
    const across = (point.x - house.x) * cos - (point.z - house.z) * sin;
    expect(across).toBeLessThan(house.width / 2);
    expect(across).toBeGreaterThan(house.width / 2 - 1);
  }
  row.dispose();
});

test('keeps both SPBU aisles accessible from the street and blocks the pump islands', () => {
  const lot = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS).find(l => l.name === 'SPBU-Sekeloa')!;
  function blockers(across: number, back: number) {
    const x = lot.x + across * Math.cos(lot.yaw) - back * Math.sin(lot.yaw);
    const z = lot.z - across * Math.sin(lot.yaw) - back * Math.cos(lot.yaw);
    return BANDUNG_CITY_COLLIDERS.filter(c => x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ);
  }
  for (const side of [-6, 6]) {
    for (let back = -2; back <= 30; back++) expect(blockers(side, back)).toEqual([]);
  }
  for (const back of [11, 19, 27]) expect(blockers(0, back).length).toBeGreaterThan(0);
});

test('matches the recessed Alfamart frontage, stairs and parked vehicles without blocking the apron', () => {
  const lot = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS).find(l => l.name === 'Alfamart-Piercing-DU')!;
  function blocked(across: number, back: number) {
    const x = lot.x + across * Math.cos(lot.yaw) - back * Math.sin(lot.yaw);
    const z = lot.z - across * Math.sin(lot.yaw) - back * Math.cos(lot.yaw);
    return BANDUNG_CITY_COLLIDERS.some(c => x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ);
  }
  expect(blocked(-10, 15.5)).toBe(true);
  expect(blocked(13.39, 9)).toBe(true);
  expect(blocked(-9.68, 11.62)).toBe(true);
  for (const x of [-5.25, -2.25, .75, 3.75]) expect(blocked(x, 6.67)).toBe(true);
  for (let x = -11; x <= 8; x++) expect(blocked(x, 2)).toBe(false);
  for (const x of [-8.25, 6.75]) {
    for (let back = 1; back <= 9; back++) expect(blocked(x, back)).toBe(false);
  }
});

test('both Graha 68 signs face the open MASUK aisle and the forecourt is accessible', () => {
  const lots = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS);
  const graha = lots.find(l => l.name === 'Ruko-Depan-SPBU')!;
  const pump = lots.find(l => l.name === 'SPBU-Sekeloa')!;
  expect(Math.cos(graha.yaw - pump.yaw)).toBeCloseTo(-1);
  const road = BANDUNG_ROAD_SEGMENTS.find(s => s.fromNodeId === 'SEKELOA_UPPER_S' && s.toNodeId === 'DU_MID_CURVE')!;
  const station = (lot: typeof graha) => (lot.x - road.ax) * road.dirX + (lot.z - road.az) * road.dirZ;
  const inlet = station(pump) + 5.9;
  const signs = [-2.35, 1.78].map(offset => station(graha) + offset);
  expect((signs[0] + signs[1]) / 2).toBeCloseTo(inlet);
  for (const sign of signs) {
    expect(Math.abs(sign - inlet)).toBeLessThan(4.125);
    for (const side of ['EAST', 'WEST'] as const) {
      const { spans } = getDipatiUkurSidewalkSpans(road.fromNodeId, road.toNodeId, side, 0, 0, road.length, 2.2, .08);
      expect(spans.some(s => sign >= s.startM && sign <= s.endM)).toBe(false);
    }
  }
  expect(station(graha) + SEKELOA_SOUTH_MOUTH_M - 9).toBeCloseTo(49.5);
  for (let back = -2; back <= 4; back++) {
    const x = graha.x - back * Math.sin(graha.yaw);
    const z = graha.z - back * Math.cos(graha.yaw);
    expect(BANDUNG_CITY_COLLIDERS.filter(c => x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ)).toEqual([]);
  }
});
