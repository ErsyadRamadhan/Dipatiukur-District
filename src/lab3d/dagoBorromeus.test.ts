import { describe, expect, it } from 'vitest';
import {
  BANDUNG_LANDMARKS, BANDUNG_ROAD_SEGMENTS, DAGO_BORROMEUS_LOTS, DAGO_PASUPATI_LOTS, DAGO_SHOE_SHOP,
  BANDUNG_BUILDING_FOOTPRINTS, DAGO_LOTS, DAGO_GANESHA_LOTS, DAGO_PARK, DAGO_SCHOOL_CROSSING,
  DAGO_SIDE_STREETS, DAGO_WEST_LOTS, JUANDA_GAPURA_LAYOUT,
  getBandungRoadZoneLabel, LIKMI_STOP, PASUPATI_TURN,
  queryBandungCollidersNear, queryBandungRoadSurface, type BandungRoadSegment,
} from './BandungRoadNetwork';
import { resolveCarMovement3Circle, resolveMotorcycleMovementObb } from './DrivableCarController';
import { signalSetback } from './cityTrafficSignals';
import { COURTYARD_UPPER_Y, getCourtyardGroundY } from './labLayout';
import { getBandungElevationDeltaY } from './bandungElevationProfile';

type Point = { x: number; z: number };
function onLane(seg: BandungRoadSegment, along: number, left: number): Point {
  return {
    x: seg.ax + seg.dirX * along - seg.normX * left,
    z: seg.az + seg.dirZ * along - seg.normZ * left,
  };
}

function drive(route: Point[]) {
  for (let i = 1; i < route.length; ++i) {
    const a = route[i - 1], b = route[i];
    const yaw = Math.atan2(a.x - b.x, a.z - b.z);
    const ground = getCourtyardGroundY(a.x, a.z);
    const car = resolveCarMovement3Circle(a.x, a.z, b.x, b.z, yaw, 'SUV', ground, false, []);
    const bike = resolveMotorcycleMovementObb(a.x, a.z, b.x, b.z, yaw, ground, false, []);
    expect(car.blocked || bike.blocked, 'Blocked at ' + JSON.stringify(b)).toBe(false);
  }
}

describe('Juanda from the Ganesa turn and the kiosks by Gapura Dago', () => {
  const byId = (id: string) => [...DAGO_LOTS, ...DAGO_WEST_LOTS].find(l => l.id === id)!;
  const fresh = byId('indomaret-fresh');
  const campus = byId('pascasarjana');
  const point = (lot: typeof fresh, x: number, back: number) => ({
    x: lot.front.x + x * Math.cos(lot.rotY) - back * Math.sin(lot.rotY),
    z: lot.front.z - x * Math.sin(lot.rotY) - back * Math.cos(lot.rotY),
  });

  it('meets the Ganesa turn, then follows the west-side photo order to ASTA', () => {
    const west = DAGO_WEST_LOTS.slice(-9).reverse();
    expect(west.map(l => l.id)).toEqual([
      'sudut-ganesa', 'seabank', 'gudang-ganesa', 'renovasi-ganesa', 'dago-seng',
      'dago-parking', 'dago115', 'dago117', 'asta',
    ]);
    const turn = DAGO_GANESHA_LOTS[0];
    expect(west[0].station + west[0].parcel.width / 2).toBeCloseTo(turn.station - turn.parcel.width / 2);
    expect(byId('seabank').title).toBe('SeaBank Dago');
    expect(byId('asta').title).toBe('ASTA Toko Bahan Kue');
  });

  it('matches the north-side plots and map, with the main arch in front of no. 162', () => {
    expect(DAGO_LOTS.slice(0, 4).map(l => l.id)).toEqual(['trans', 'indomaret-fresh', 'pascasarjana', 'dago158']);
    expect(campus.station - JUANDA_GAPURA_LAYOUT.station).toBeCloseTo(10);
    for (const lot of [byId('trans'), fresh, campus, byId('seabank'), byId('asta')]) {
      expect(lot.buildings.length).toBeGreaterThan(0);
      for (const b of lot.buildings) {
        const footprint = BANDUNG_BUILDING_FOOTPRINTS.filter(f => f.id === b.id);
        expect(footprint).toHaveLength(1);
        expect(footprint[0]).toMatchObject({ ...b, source: 'BLENDER' });
      }
      expect(BANDUNG_LANDMARKS.find(l => l.id === lot.id)).toMatchObject(lot.entrance);
    }
    expect(fresh.cars).toHaveLength(5);
    expect(campus.cars).toHaveLength(1);
  });

  it('allows SUVs and motorbikes to turn behind Fresh and leave on the UNIKOM side', () => {
    const path: Point[] = [];
    const add = (x: number, back: number) => path.push(point(fresh, x, back));
    for (let i = -18; i <= 47; i++) add(-11.46, i / 2);
    // Both rear corners follow a 5 m turning radius.
    for (const sign of [-1, 1]) {
      for (let i = 1; i <= 20; i++) {
        const angle = (sign < 0 ? i : 20 - i) * Math.PI / 40;
        add(sign * (6.46 + 5 * Math.cos(angle)), 23.5 + 5 * Math.sin(angle));
      }
      if (sign < 0) for (let i = 1; i <= 26; i++) add(-6.46 + i * 12.92 / 26, 28.5);
    }
    for (let i = 46; i >= -18; i--) add(11.46, i / 2);
    drive(path);
  });

  it('keeps the booms, gates and street furniture clear of the access lanes', () => {
    for (const [id, x, depth] of [
      ['pascasarjana', 12.28, 17], ['seabank', .67, 4.2], ['asta', 1.24, 10],
      ['dago-parking', -1.12, 3], ['dago117', -2.91, 4],
    ] as const) {
      const lot = byId(id);
      const path = Array.from({ length: Math.floor((depth + 8) * 2) + 1 }, (_, i) => point(lot, x, i / 2 - 8));
      drive(path);
      drive(path.reverse());
    }
  });
});

describe('Dago from Toko Sepatu to Hasanudin', () => {
  const lots = DAGO_BORROMEUS_LOTS;
  const juanda = lots[lots.length - 1].segment;
  const hasanudin = BANDUNG_ROAD_SEGMENTS.find(s => s.fromNodeId === juanda.toNodeId && s.roadId === 'hasanudin')!;

  it('keeps the storefront order and the side street before the hospital', () => {
    expect(lots.map(l => l.id)).toEqual([
      'riels-coffee', 'blossom', 'panin-dago', 'block71', 'richeese-pizza', 'circle-k-borromeus',
      'donatello', 'borromeus-igd', 'borromeus-masuk', 'borromeus-wall', 'borromeus-taxi', 'hasanudin',
    ]);
    let end = DAGO_SHOE_SHOP.station + DAGO_SHOE_SHOP.parcel.width / 2;
    for (const lot of lots) {
      const gap = lot.station - lot.parcel.width / 2 - end;
      if (lot.id === 'borromeus-igd') expect(gap).toBeGreaterThan(9);
      else expect(gap, lot.id).toBeCloseTo(0);
      end = lot.station + lot.parcel.width / 2;
    }
  });

  it('allows cars and motorcycles to access the IGD and the main parking gate', () => {
    for (const id of ['borromeus-igd', 'borromeus-masuk']) {
      const lot = lots.find(l => l.id === id)!;
      const gps = BANDUNG_LANDMARKS.find(l => l.id === (id === 'borromeus-igd' ? id : 'rs-borromeus'));
      expect(gps).toMatchObject(lot.entrance);
      const path = Array.from({ length: 23 }, (_, i) => {
        const advance = i * .5 - 5.2;
        return { x: lot.entrance.x - juanda.normX * advance, z: lot.entrance.z - juanda.normZ * advance };
      });
      drive(path);
      drive(path.reverse());
    }
  });

  it('keeps parallel taxis below the raised footpath without using the bike lane', () => {
    const lot = lots.find(l => l.id === 'borromeus-taxi')!;
    const bay = lot.kerb!;
    const middle = (bay[0].along + bay[bay.length - 1].along) / 2;
    const at = (m: number, offset: number) => {
      const { x, z } = onLane(juanda, m, juanda.halfWidth + offset);
      return queryBandungRoadSurface(x, z).onRoad;
    };
    expect(at(middle, 1.3)).toBe(true);
    expect(at(middle, 2.8)).toBe(false);
    expect(at(bay[0].along + .4, 1.3)).toBe(false);
    expect(at(bay[0].along - .1, .6)).toBe(false);
    expect(lot.cars.filter(c => queryBandungRoadSurface(c.x, c.z).onRoad)).toHaveLength(3);
  });

  it('clears the rounded turn, then both lanes past the parked motorcycles', () => {
    const a = onLane(juanda, juanda.length - 14, 6.4);
    const b = onLane(juanda, juanda.length - 2.9, 6.4);
    const c = onLane(hasanudin, 17, 2.35);
    const arc = Array.from({ length: 33 }, (_, i) => {
      const t = i / 32, s = 1 - t;
      return { x: s*s*a.x + 2*s*t*b.x + t*t*c.x, z: s*s*a.z + 2*s*t*b.z + t*t*c.z };
    });
    for (const p of arc) expect(queryBandungRoadSurface(p.x, p.z).onRoad).toBe(true);
    drive(arc);
    drive(arc.reverse());
    for (const lane of [-2.35, 2.35]) {
      const straight = Array.from({ length: 91 }, (_, i) => onLane(hasanudin, 12 + .62*i, lane));
      drive(lane < 0 ? straight.reverse() : straight);
    }
  });
});

describe('Dago from Hasanudin through the Pasupati underpass', () => {
  const lots = DAGO_PASUPATI_LOTS;
  const { segment, du, start, duEnd } = PASUPATI_TURN;
  const surface = ({ x, z }: Point) => queryBandungRoadSurface(x, z);
  const cross = lots.find(l => l.turn)!.turn!;

  it('replaces the generic facades in street order with a single, reachable GPS point for each venue', () => {
    expect(lots.map(l => l.id)).toEqual([
      'hasanudin-selatan', 'kisah-manis', 'likmi', 'halte-likmi', 'bosscha', 'palais-dago',
      'adc-dago', 'boven', 'eduplex', 'dago-82', 'asri-dago', 'dago-78', 'samsung-dago',
      'dago-paviliun', 'jabarano', 'east-indies', 'bca-juanda', 'taman-pasupati', 'pasupati-pier',
    ]);
    for (const lot of lots.filter(l => l.title)) {
      const pois = BANDUNG_LANDMARKS.filter(l => l.id === lot.id);
      expect(pois, lot.id).toHaveLength(1);
      expect(pois[0]).toMatchObject(lot.entrance);
      for (let t = 0; t < 3; t += .2) {
        const x = lot.entrance.x + lot.segment.normX * t, z = lot.entrance.z + lot.segment.normZ * t;
        const blockers = queryBandungCollidersNear(x, z, 1).filter(c =>
          x > c.minX - .32 && x < c.maxX + .32 && z > c.minZ - .32 && z < c.maxZ + .32);
        expect(blockers.map(b => b.id), lot.id).toEqual([]);
      }
    }
    expect(BANDUNG_LANDMARKS.find(l => l.id === 'likmi')?.category).toBe('KAMPUS');
    expect(BANDUNG_LANDMARKS.find(l => l.id === 'simpang-du-selatan')?.title).toContain('Pasupati');
  });

  it('clears both LIKMI gates and keeps the bus stop on asphalt', () => {
    const [a, b] = LIKMI_STOP.busBay!;
    for (let s = a; s < b; s += .5) {
      expect(surface(onLane(LIKMI_STOP.segment, s, 8.36)).onRoad).toBe(true);
    }
    const campus = lots.find(l => l.id === 'likmi')!;
    for (const offset of [-15.97, 14.726]) {
      const path = Array.from({ length: 35 }, (_, k) =>
        onLane(campus.segment, campus.along + offset, 6.2 + k * .537));
      drive(path);
      drive(path.reverse());
    }
  });

  it('aligns the LED pedestal with the BCA corner and leaves the ATM driveway accessible', () => {
    const bank = lots.find(l => l.id === 'bca-juanda')!;
    const garden = lots.find(l => l.id === 'taman-pasupati')!;
    const wing = bank.buildings.find(b => b.id === 'bca-finance')!;
    const base = garden.solids.find(s => s.width > 2 && s.depth > 1)!;
    expect(wing.rotY - bank.rotY).toBeCloseTo(Math.PI / 3, 5);
    expect(base.rotY).toBeCloseTo(wing.rotY, 5);
    const dx = base.cx - wing.cx, dz = base.cz - wing.cz;
    const along = dx * Math.cos(wing.rotY) - dz * Math.sin(wing.rotY);
    const outward = dx * Math.sin(wing.rotY) + dz * Math.cos(wing.rotY) - wing.depth / 2;
    expect(Math.abs(along)).toBeLessThan(.01);
    expect(outward).toBeGreaterThan(15);
    expect(surface({ x: base.cx, z: base.cz }).onRoad).toBe(false);
    expect(queryBandungCollidersNear(base.cx, base.cz, 1).some(c => c.id.startsWith('col-' + base.id + '-'))).toBe(true);
    const path = Array.from({ length: 27 }, (_, i) => ({
      x: bank.entrance.x - bank.segment.normX * (i * .5 - 5.5),
      z: bank.entrance.z - bank.segment.normZ * (i * .5 - 5.5),
    }));
    drive(path);
    drive(path.reverse());
  });

  it('keeps columns and parked-vehicle access out of both travel lanes from Hasanudin to the flyover', () => {
    for (const s of [LIKMI_STOP.segment, segment]) {
      for (const offset of [3.15, 6.65, -3.15, -6.65]) {
        const path = Array.from({ length: Math.ceil(s.length / .66) }, (_, i) => onLane(s, i * .66, offset));
        drive(offset > 0 ? path : path.reverse());
      }
    }
    for (const s of [du, BANDUNG_ROAD_SEGMENTS.find(r => r.roadId === 'ir-h-juanda-south-cap')!]) {
      for (const offset of [-2.89, 2.89]) {
        const path = Array.from({ length: 59 }, (_, i) => onLane(s, (s === du ? s.length - 41 : 0) + i * .698, offset));
        drive(offset > 0 ? path : path.reverse());
      }
    }
  });

  it('uses all twelve physical pier footprints outside the junction and leaves the deck clear underneath', () => {
    const flyover = lots.find(l => l.id === 'pasupati-pier')!;
    expect(flyover.along).toBeCloseTo(segment.length, 3);
    const pillars = flyover.solids.filter(s => s.width > 2 && s.depth > 2);
    expect(pillars).toHaveLength(12);
    for (const { cx, cz, id } of pillars) {
      expect(queryBandungRoadSurface(cx, cz).onRoad).toBe(false);
      expect(queryBandungCollidersNear(cx, cz, 1).some(c => c.id.startsWith('col-' + id + '-'))).toBe(true);
    }
    drive(Array.from({ length: 76 }, (_, i) => onLane(segment, segment.length - 21 + i * .5, 4.82)));
  });

  it('places the red-light stop before the zebra crossing and follows the continuous curb into DU', () => {
    const setback = signalSetback(segment.length, segment.toNodeId, segment.roadId);
    expect(segment.length - setback).toBeCloseTo(start - 3.7);
    expect(duEnd).toBeGreaterThan(du.length - 45);
    expect(duEnd).toBeLessThan(du.length - 30);
    const arc = cross.slice(1, -2).map(({ x, z }, i) => {
      const dx = cross[i + 2].x - cross[i].x, dz = cross[i + 2].z - cross[i].z;
      const scale = 3.17 / Math.hypot(dx, dz);
      const p = { x: x - dz * scale, z: z + dx * scale };
      expect(surface(p).onRoad).toBe(true);
      expect(surface({ x: x + dz * scale * .32, z: z - dx * scale * .32 }).onRoad).toBe(false);
      return p;
    });
    drive(arc);
    drive(arc.reverse());
  });
});

describe('West Juanda from Taman Dago to the Ganesa turn', () => {
  const local = (lot: typeof DAGO_PARK, u: number, back: number) => {
    const c = Math.cos(lot.rotY), s = Math.sin(lot.rotY);
    return { x: lot.front.x + u * c - back * s, z: lot.front.z - u * s - back * c };
  };
  const hit = ({ x, z }: Point) => queryBandungCollidersNear(x, z, .5).find(col =>
    x >= col.minX && x <= col.maxX && z >= col.minZ && z <= col.maxZ);
  const surface = ({ x, z }: Point) => queryBandungRoadSurface(x, z);

  it('continues past the parking lot in photo order and faces the BCA corner across Juanda', () => {
    const ordered = [DAGO_PARK, ...DAGO_GANESHA_LOTS.slice().reverse()];
    expect(ordered.map(lot => lot.id)).toEqual([
      'taman-dago', 'dago-79', 'morning-dew', 'dago-83', 'kartika-sari', 'golden-dago',
      'dolarasia', 'seng-utara', 'seng-selatan', 'sman1-dago', 'kantor-95', 'rogers',
      'dago-99', 'dago-101', 'villa-ganesha', 'jl-ganesha',
    ]);
    let end = DAGO_WEST_LOTS.at(-1)!;
    for (const lot of [...DAGO_GANESHA_LOTS, DAGO_PARK]) {
      expect(lot.station - lot.parcel.width / 2, lot.id).toBeCloseTo(end.station + end.parcel.width / 2);
      end = lot;
      if (!lot.title) continue;
      const landmark = BANDUNG_LANDMARKS.find(mark => mark.id === lot.id);
      expect(landmark).toMatchObject(lot.entrance);
      expect(hit(lot.entrance), lot.title).toBeUndefined();
    }
    const bank = DAGO_PASUPATI_LOTS.find(l => l.id === 'taman-pasupati')!;
    expect(bank.segment).toBe(DAGO_PARK.segment);
    expect(Math.cos(bank.rotY - DAGO_PARK.rotY)).toBeCloseTo(-1);
    const dx = bank.front.x - DAGO_PARK.front.x, dz = bank.front.z - DAGO_PARK.front.z;
    expect(Math.abs(dx * bank.segment.dirZ - dz * bank.segment.dirX)).toBeCloseTo(27.4);
    expect(Math.abs(bank.station - DAGO_PARK.station)).toBeLessThan(18);
    expect(getBandungRoadZoneLabel(DAGO_PARK.front.x, DAGO_PARK.front.z)).toBe('TAMAN DAGO');
  });

  it('keeps the compass court open, with nine solid granite spheres and four freestanding letters', () => {
    const plaza = DAGO_PARK.plaza!;
    for (let i = 0; i <= 20; i++) {
      const p = local(DAGO_PARK, -.97, -3 + i * .52);
      expect(hit(p), JSON.stringify(p)).toBeUndefined();
    }
    const spheres = DAGO_PARK.solids.filter(s => s.width > .58 && s.width < .6 && s.depth === s.width);
    const letters = DAGO_PARK.solids.filter(s => s.width === 1.26 && s.depth === .63);
    expect(spheres).toHaveLength(9);
    expect(letters).toHaveLength(4);
    const center = local(DAGO_PARK, 0, plaza.y);
    expect(hit(center)).toBeUndefined();
    for (const s of [...spheres, ...letters]) {
      expect(hit({ x: s.cx, z: s.cz })?.id).toContain('col-' + s.id + '-');
      if (spheres.includes(s)) expect(Math.hypot(s.cx - center.x, s.cz - center.z)).toBeCloseTo(3.877, 2);
    }
  });

  it('walks up each curved step, both straight returns, and the driveway beside SMAN 1', () => {
    const height = ({ x, z }: Point) =>
      getCourtyardGroundY(x, z) - getBandungElevationDeltaY(x, z) - COURTYARD_UPPER_Y - .08;
    const plaza = DAGO_PARK.plaza!;
    expect(height(local(DAGO_PARK, 0, -.31))).toBeCloseTo(0);
    expect(height(local(DAGO_PARK, 0, .48))).toBeCloseTo(plaza.base);
    expect(height(local(DAGO_PARK, 7.4, .48))).toBeCloseTo(0);
    for (let i = 0; i <= 4; ++i) {
      const v = plaza.y + (i - .5) * plaza.run;
      const target = plaza.base + i * plaza.rise;
      expect(height(local(DAGO_PARK, 0, plaza.first + v))).toBeCloseTo(target);
      for (const side of [-1, 1]) expect(height(local(DAGO_PARK, side * 12, v))).toBeCloseTo(target);
    }
    const office = DAGO_GANESHA_LOTS.find(lot => lot.ramp)!;
    const { left, right, start, landing, low, high } = office.ramp!;
    for (let k = 1; k <= 10; k++) {
      const p = local(office, (left + right) / 2, start + (landing - start) * k / 10);
      expect(hit(p)).toBeUndefined();
      expect(height(p)).toBeCloseTo(low + (high - low) * k / 10);
    }
  });

  it('keeps car and motorbike access through the school gate with real railings on either side', () => {
    const school = DAGO_GANESHA_LOTS.find(lot => lot.id === 'sman1-dago')!;
    expect(getBandungRoadZoneLabel(school.entrance.x, school.entrance.z)).toBe(school.title.toUpperCase());
    expect(DAGO_SCHOOL_CROSSING).toBeGreaterThan(14);
    expect(school.crossing).toBeGreaterThan(school.station);
    expect(hit(local(school, -32, .26))?.id).toContain('col-juanda-sman1-dago-');
    expect(hit(local(school, 0, .26))?.id).toContain('col-juanda-sman1-dago-');
    for (const u of [-18, 36.721]) {
      const path = Array.from({ length: 28 }, (_, i) => local(school, u, -7 + i * .5));
      drive(path);
      drive(path.reverse());
    }
  });

  it('follows the flared kerb into Jl. Ganesa and leaves clear room in both directions', () => {
    const lane = DAGO_SIDE_STREETS.find(lot => lot.id === 'jl-ganesha')!;
    const { radius, edge } = lane.junction!;
    for (const sign of [-1, 1]) {
      for (const t of [.2, .5, .8, 1.2]) {
        const v = edge - radius * Math.sin(t);
        const r = lane.width / 2 + radius * (1 - Math.cos(t));
        expect(surface(local(lane, sign * (r - .08), v)).onRoad).toBe(true);
        expect(surface(local(lane, sign * (r + .08), v)).onSidewalk).toBe(true);
      }
      const path = Array.from({ length: 26 }, (_, i) => {
        const t = i / 25, s = 1 - t;
        return local(lane, -sign * (1.79 + 7.7 * s * s), -7.622 + 7.65 * t * t);
      });
      for (let v = .46; v <= 48; v += .5) path.push(local(lane, -sign * 1.79, v));
      for (const p of path) expect(surface(p).onRoad, JSON.stringify(p)).toBe(true);
      drive(sign > 0 ? path : path.reverse());
    }
  });
});
