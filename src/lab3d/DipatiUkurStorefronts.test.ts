import { BANDUNG_CITY_COLLIDERS, BANDUNG_DUMMY_BUILDINGS, BANDUNG_ROAD_SEGMENTS } from './BandungRoadNetwork';
import { getDipatiUkurStorefrontLots, overlapsDipatiUkurStorefront } from './dipatiUkurStorefrontLayout';
import { expect, test } from 'vitest';
import { buildDipatiUkurStorefronts } from './DipatiUkurStorefronts';

test('places both storefront rows through Villa Parfum and Gugum', () => {
  const map = buildDipatiUkurStorefronts(1.26);
  const names = map.group.children.map((lot) => lot.name);
  expect(names).toHaveLength(44);
  expect(names[names.indexOf('Villa-Parfum-Pasteur-Jaya-DU') + 1]).toBe('Jaya-Abadi-DU');
  const layout = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS);
  const width = (name: string) => layout.find((lot) => lot.name === name)!.width;
  const pasteur = map.group.getObjectByName('Villa-Parfum-Pasteur-Jaya-DU')!;
  const jaya = map.group.getObjectByName('Jaya-Abadi-DU')!;
  expect(Math.hypot(pasteur.position.x - jaya.position.x, pasteur.position.z - jaya.position.z)).toBeCloseTo((width(pasteur.name) + width(jaya.name)) / 2);
  const aboy = map.group.getObjectByName('A-Boy-Jaya-DU')!;
  expect(Math.hypot(aboy.position.x - jaya.position.x, aboy.position.z - jaya.position.z)).toBeCloseTo((width(jaya.name) + width(aboy.name)) / 2);
  const gerobak = map.group.getObjectByName('Gerobak-Billboard-DU')!;
  expect(Math.hypot(aboy.position.x - gerobak.position.x, aboy.position.z - gerobak.position.z)).toBeCloseTo((width(aboy.name) + width(gerobak.name)) / 2);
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
  expect(road.length - station - vendor.width / 2).toBeCloseTo(32);
});

test('places the shared building opposite both Sekeloa turns, flush with Pertamina and Cititrans', () => {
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
  expect(row[0].north).toBeLessThan(0);
  expect(row[0].south).toBeGreaterThan(road.length);
  expect(row[1].north).toBeCloseTo(row[0].south);
  expect(row[2].north).toBeCloseTo(row[1].south);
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
