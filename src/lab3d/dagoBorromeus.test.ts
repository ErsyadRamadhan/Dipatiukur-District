import { describe, expect, it } from 'vitest';
import {
  BANDUNG_LANDMARKS, BANDUNG_ROAD_SEGMENTS, DAGO_BORROMEUS_LOTS, DAGO_PASUPATI_LOTS, DAGO_SHOE_SHOP,
  BANDUNG_BUILDING_FOOTPRINTS, DAGO_LOTS, DAGO_GANESHA_LOTS, DAGO_PARK, DAGO_SCHOOL_CROSSING,
  DAGO_DIPATI_LOTS, DAGO_GARDENIA_LOTS, DAGO_SINGA_LOTS, DAGO_UNPAD_LOTS, DAGO_SIDE_STREETS, DAGO_WEST_LOTS, JUANDA_GAPURA_LAYOUT,
  getBandungRoadZoneLabel, getDagoGroundOffset, LIKMI_STOP, PASUPATI_TURN,
  queryBandungCollidersNear, queryBandungRoadSurface, type BandungRoadSegment,
} from './BandungRoadNetwork';
import { resolveCarMovement3Circle, resolveMotorcycleMovementObb } from './DrivableCarController';
import { signalSetback } from './cityTrafficSignals';
import { kamdagLanePoint } from './kamdagLayout';
import { COURTYARD_UPPER_Y, getCourtyardGroundY, resolvePlayerMovement } from './labLayout';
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
    expect(JUANDA_GAPURA_LAYOUT.station).toBeCloseTo(106.5);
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
    for (let i = -18; i <= 41; i++) add(-11.46, i / 2);
    // Centre the drive-through between the collection ledge and back wall.
    const rear = fresh.parcel.depth - .21;
    const counter = 21.914 + .299 + .625 / 2;
    const middle = (rear + counter) / 2;
    const radius = 3.8;
    const tangent = 11.46 - radius;
    for (const sign of [-1, 1]) {
      for (let i = 1; i <= 20; i++) {
        const angle = (sign < 0 ? i : 20 - i) * Math.PI / 40;
        add(sign * (tangent + radius * Math.cos(angle)), middle - radius + radius * Math.sin(angle));
      }
      if (sign < 0) for (let i = 1; i <= 32; i++) add(tangent * (i / 16 - 1), middle);
    }
    for (let i = 41; i >= -18; i--) add(11.46, i / 2);
    drive(path);
  });

  it('keeps the booms, gates and street furniture clear of the access lanes', () => {
    const lane = Array.from({ length: 58 }, (_, i) => kamdagLanePoint(44 - i / 2));
    drive(lane);
    drive(lane.reverse());
    for (const [id, x, depth] of [
      ['seabank', .67, 4.2], ['asta', 1.24, 10],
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
      'dago-paviliun', 'jabarano', 'east-indies', 'bca-juanda', 'taman-pasupati',
      'pulau-du', 'warung-bca', 'haji-deno', 'sinar-warisan', 'kozi-du', 'gacoan-du', 'madtari-du',
      'laanor-du', 'dendeng-balado', 'co-co', 'mara-fm', 'tutor-time', 'pasupati-pier',
    ]);
    for (const lot of [...lots, ...DAGO_DIPATI_LOTS, ...DAGO_GARDENIA_LOTS, ...DAGO_SINGA_LOTS, ...DAGO_UNPAD_LOTS].filter(l => l.title)) {
      const pois = BANDUNG_LANDMARKS.filter(l => l.id === lot.id);
      expect(pois, lot.id).toHaveLength(1);
      expect(pois[0]).toMatchObject(lot.entrance);
      for (let t = 0; t < 3; t += .2) {
        const x = lot.entrance.x + Math.sin(lot.parcel.rotY) * t;
        const z = lot.entrance.z + Math.cos(lot.parcel.rotY) * t;
        const blockers = queryBandungCollidersNear(x, z, 1).filter(c =>
          x > c.minX - .32 && x < c.maxX + .32 && z > c.minZ - .32 && z < c.maxZ + .32);
        expect(blockers.map(b => b.id), lot.id).toEqual([]);
      }
    }
    expect(BANDUNG_LANDMARKS.find(l => l.id === 'likmi')?.category).toBe('KAMPUS');
    expect(BANDUNG_LANDMARKS.find(l => l.id === 'simpang-du-selatan')?.title).toContain('Pasupati');
  });
  // The reference sequence follows the left curb when travelling away from BCA.
  const sidePoint = (along: number, depth: number) => onLane(du, duEnd - along, -6.4 - depth);

  it('follows the DU curb from BCA past Kozi to CO&CO and keeps the bank driveway open', () => {
    const row = lots.filter(l => l.side && !l.side.street && !l.slip);
    expect(PASUPATI_TURN.sideLength).toBeCloseTo(125.255);
    for (const [i, lot] of row.entries()) {
      const { start, end } = lot.side!;
      if (i > 0) expect(row[i-1].side!.end).toBeCloseTo(start);
      const curb = sidePoint((start + end) / 2, 0);
      expect(lot.front.x).toBeCloseTo(curb.x, 2);
      expect(lot.front.z).toBeCloseTo(curb.z, 2);
      expect(BANDUNG_LANDMARKS.find(p => p.id === lot.id)?.subtitle).toBe('Jl. Dipati Ukur');
    }
    for (const lane of [-3.2, 3.2]) {
      const path = Array.from({ length: 256 }, (_, i) => onLane(du, duEnd - i * .5, lane));
      drive(lane < 0 ? path.reverse() : path);
    }
    const entry = Array.from({ length: 31 }, (_, i) => sidePoint(27.166, -5 + i * .5));
    drive(entry);
    drive(entry.reverse());
  });

  it('follows the opposite DU curb continuously from the ITB lawn to Penata Yudha', () => {
    const { continuation, pagerToPenata } = PASUPATI_TURN;
    expect(DAGO_DIPATI_LOTS.map(l => l.id)).toEqual([
      'taman-itb', 'halaman-itb', 'mwa-itb', 'dipati-6', 'delapan-padi', 'dipati-10',
      'dipati-12', 'dipati-14', 'dipati-16', 'dipati-18',
      'pager-carport', 'pager-villa', 'penata-lawn', 'penata-yudha',
    ]);
    const bend = DAGO_DIPATI_LOTS.find(lot => lot.id === 'pager-villa')!.side!.start;
    let last: Point | undefined;
    for (const lot of DAGO_DIPATI_LOTS) {
      const { width, rotY } = lot.parcel;
      const dx = Math.cos(rotY) * width / 2, dz = -Math.sin(rotY) * width / 2;
      if (last) expect(Math.hypot(last.x - lot.front.x - dx, last.z - lot.front.z - dz), lot.id).toBeLessThan(.001);
      last = { x: lot.front.x - dx, z: lot.front.z - dz };
      const road = lot.side!.start < duEnd ? du : lot.side!.start < bend ? continuation : pagerToPenata;
      const offset = (lot.front.x - road.ax) * road.normX + (lot.front.z - road.az) * road.normZ;
      expect(offset, lot.id).toBeCloseTo(-road.halfWidth, 3);
    }
    for (const lane of [-3.2, 3.2]) {
      const path = Array.from({ length: 66 }, (_, i) => onLane(continuation, continuation.length - i * .5, lane));
      drive(path);
      drive(path.reverse());
    }
  });

  it('centres the carport gate on Pager Gunung and rounds the hedge into Penata Yudha', () => {
    const { continuation, penata, pagerToPenata } = PASUPATI_TURN;
    const pager = BANDUNG_ROAD_SEGMENTS.find(s => s.roadId === 'pager-gunung' && s.toNodeId === continuation.fromNodeId)!;
    const distance = (seg: BandungRoadSegment, x: number, z: number) =>
      (x - seg.ax) * seg.normX + (z - seg.az) * seg.normZ;
    const carport = DAGO_DIPATI_LOTS.find(lot => lot.id === 'pager-carport')!;
    const gate = carport.solids.find(s => s.width > 3.8 && s.width < 4.1 && s.depth < .2)!;
    expect(distance(pager, gate.cx, gate.cz)).toBeCloseTo(0, 2);
    expect(distance(pager, carport.entrance.x, carport.entrance.z)).toBeCloseTo(0, 2);
    expect(carport.cars).toHaveLength(1);
    const corner = DAGO_DIPATI_LOTS.find(lot => lot.id === 'penata-yudha')!.corner!;
    const first = corner[1], last = corner[corner.length - 1];
    expect(distance(pagerToPenata, first.x, first.z)).toBeCloseTo(-pagerToPenata.halfWidth, 3);
    expect(distance(penata, last.x, last.z)).toBeCloseTo(penata.halfWidth, 3);
    const curve = corner[13];
    expect(surface({ x: (curve.x + corner[0].x) / 2, z: (curve.z + corner[0].z) / 2 }).onRoad).toBe(true);
    for (const seg of [continuation, pagerToPenata, penata]) {
      const length = seg === penata ? 33 : seg.length;
      for (const lane of [-seg.halfWidth / 2, seg.halfWidth / 2]) {
        drive(Array.from({ length: Math.floor(length * 2) + 1 }, (_, i) => onLane(seg, i * .5, lane)));
      }
    }
  });

  it('joins the shuttle corner, fenced garden, house and hotel on the far side of Penata', () => {
    const { penata, penataToLuhur, luhurToWasid, hotelEnd } = PASUPATI_TURN;
    expect(DAGO_GARDENIA_LOTS.map(l => l.id)).toEqual([
      'shuttle-penata', 'kebun-28', 'rumah-28', 'puri-gardenia',
    ]);
    const offset = (s: BandungRoadSegment, p: Point) => (p.x - s.ax) * s.normX + (p.z - s.az) * s.normZ;
    const arc = DAGO_GARDENIA_LOTS[0].corner!;
    expect(offset(penataToLuhur, arc[1])).toBeCloseTo(-penataToLuhur.halfWidth, 4);
    expect(offset(penata, arc.at(-1)!)).toBeCloseTo(-penata.halfWidth, 4);
    expect(surface({ x: (arc[0].x + arc[11].x) / 2, z: (arc[0].z + arc[11].z) / 2 }).onRoad).toBe(true);
    let previous = arc[1];
    for (const [i, lot] of DAGO_GARDENIA_LOTS.entries()) {
      const seg = i < 2 ? penataToLuhur : luhurToWasid;
      expect(offset(seg, lot.front)).toBeCloseTo(-seg.halfWidth, 4);
      const dx = Math.cos(lot.parcel.rotY) * lot.parcel.width / 2;
      const dz = -Math.sin(lot.parcel.rotY) * lot.parcel.width / 2;
      expect(Math.hypot(lot.front.x + dx - previous.x, lot.front.z + dz - previous.z)).toBeLessThan(.001);
      previous = { x: lot.front.x - dx, z: lot.front.z - dz };
    }
    const end = onLane(luhurToWasid, hotelEnd, luhurToWasid.halfWidth);
    expect(Math.hypot(previous.x - end.x, previous.z - end.z)).toBeLessThan(.001);
    for (const seg of [penata, penataToLuhur, luhurToWasid]) {
      const start = seg === luhurToWasid ? hotelEnd : 0;
      const length = seg === penata ? 32 : seg.length - start;
      for (const side of [-1, 1]) {
        drive(Array.from({ length: Math.floor(length * 2) + 1 },
          (_, i) => onLane(seg, start + i * .5, side * seg.halfWidth / 2)));
      }
    }
  });

  it('joins the hotel, shop lots and both Wasid and Singa kerb returns within a millimetre', () => {
    const { wasid, singa, luhurToWasid, singaToWasid } = PASUPATI_TURN;
    const [villa, print, terminal, coffee, rabbani] = DAGO_SINGA_LOTS;
    const edge = (lot: typeof villa, side: number) => ({
      x: lot.front.x + side * Math.cos(lot.parcel.rotY) * lot.parcel.width / 2,
      z: lot.front.z - side * Math.sin(lot.parcel.rotY) * lot.parcel.width / 2,
    });
    const joined = (a: Point, b: Point) => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(.001);
    joined(edge(DAGO_GARDENIA_LOTS.at(-1)!, -1), edge(villa, 1));
    joined(edge(villa, -1), edge(print, 1));
    joined(edge(terminal, -1), edge(coffee, 1));
    joined(edge(coffee, -1), edge(rabbani, 1));
    for (const [lot, seg, sign] of [[print, wasid, 1], [terminal, wasid, -1], [rabbani, singa, 1], [DAGO_UNPAD_LOTS[0], singa, -1]] as const) {
      const arc = lot.corner!;
      joined(edge(lot, -sign), arc[1]);
      const end = arc.at(-1)!;
      expect((end.x - seg.ax) * seg.normX + (end.z - seg.az) * seg.normZ).toBeCloseTo(sign * seg.halfWidth, 4);
      expect(surface({ x: (arc[0].x + arc[11].x) / 2, z: (arc[0].z + arc[11].z) / 2 }).onRoad).toBe(true);
    }
    for (const seg of [wasid, singa, luhurToWasid, singaToWasid]) {
      const distance = seg === singaToWasid ? seg.length : 40;
      for (const side of [-1, 1]) {
        drive(Array.from({ length: Math.floor(distance * 2) + 1 },
          (_, i) => onLane(seg, i * .5, side * seg.halfWidth / 2)));
      }
    }
  });

  it('keeps both DU tangents and the three Unpad driveways open from the Monju approach', () => {
    const [fence, mm, yard, hall, bikes] = DAGO_UNPAD_LOTS;
    const west = BANDUNG_ROAD_SEGMENTS.find(s => s.fromNodeId === 'DU_UNPAD_SE' && s.toNodeId === 'DU_HASANUDIN')!;
    expect(bikes.side!.start + west.length).toBeCloseTo(7, 5);
    expect(fence.side!.end).toBeLessThan(mm.segment.length);
    expect(yard.side!.end).toBe(mm.side!.start);
    for (const seg of [west, mm.segment]) {
      for (const side of [-1, 1]) {
        drive(Array.from({ length: Math.floor(seg.length * 2) + 1 },
          (_, i) => onLane(seg, i * .5, side * seg.halfWidth / 2)));
      }
    }
    for (const [lot, x] of [[mm, 6.19], [mm, 49.07], [hall, 27.5]] as const) {
      const u = x - lot.parcel.width / 2;
      const c = Math.cos(lot.parcel.rotY), s = Math.sin(lot.parcel.rotY);
      drive(Array.from({ length: 52 }, (_, i) => {
        const depth = i * .25 - 3;
        // The new oblique aula leaves an angled forecourt behind its gate.
        const across = u + (lot === hall ? Math.max(0, depth - 6.5) * .86 : 0);
        return { x: lot.front.x + across*c - depth*s, z: lot.front.z - across*s - depth*c };
      }));
    }
  });

  it('keeps the Unpad blocks on the oblique campus footprint', () => {
    const campus = DAGO_UNPAD_LOTS.find(lot => lot.id === 'tapak-unpad')!;
    expect(campus.buildings.map(building => building.id)).toEqual([
      'aula-unpad', 'magister-unpad', 'doktor-manajemen-unpad', 'cisral-unpad',
    ]);
    const roadYaw = Math.atan2(-campus.segment.dirZ, campus.segment.dirX);
    for (const building of campus.buildings) {
      expect(building.rotY - roadYaw).toBeGreaterThan(.35);
      expect(building.rotY - roadYaw).toBeLessThan(.57);
      expect(queryBandungRoadSurface(building.cx, building.cz).onRoad).toBe(false);
    }
    const [aula, magister, doktor, cisral] = campus.buildings;
    expect(Math.hypot(aula.cx - magister.cx, aula.cz - magister.cz)).toBeLessThan(28);
    expect(Math.hypot(doktor.cx - cisral.cx, doktor.cz - cisral.cz)).toBeLessThan(32);
  });

  it('aligns the Delapan Padi forecourt and facade with the axis of Kyai Gede Utama', () => {
    const { kyai } = PASUPATI_TURN;
    const padi = DAGO_DIPATI_LOTS.find(l => l.id === 'delapan-padi')!;
    const b = padi.buildings.find(b => b.id === 'delapan-padi')!;
    const facade = {
      x: b.cx + Math.sin(b.rotY) * b.depth / 2,
      z: b.cz + Math.cos(b.rotY) * b.depth / 2,
    };
    for (const p of [padi.entrance, facade]) {
      expect((p.x - kyai.bx) * kyai.normX + (p.z - kyai.bz) * kyai.normZ).toBeCloseTo(0, 2);
    }
  });

  it('allows SUV and motorbike access into ITB and Delapan Padi while blocking the silver fence', () => {
    for (const [t, depth] of [[58.384, 8.34], [118.92, 10.39]]) {
      const path = Array.from({ length: 49 }, (_, i) => sidePoint(t, -5 - (7.8 + depth) * i / 48));
      drive(path);
      drive(path.reverse());
    }
    const a = sidePoint(70.191, -15.6);
    let p = a;
    for (let i = 1; i <= 20; ++i) {
      const { x, z } = sidePoint(70.191, -15.6 - i * .2);
      p = resolvePlayerMovement(p.x, p.z, x, z, undefined, undefined, false, [], getCourtyardGroundY(p.x, p.z));
    }
    expect(Math.hypot(p.x - a.x, p.z - a.z)).toBeLessThan(2);
  });

  it('sets both tall billboards beyond the curved ITB curb', () => {
    const island = lots.find(l => l.id === 'pulau-du')!;
    const signs = island.solids.filter(s => s.depth === .388);
    expect(signs).toHaveLength(2);
    for (const sign of signs) {
      const lateral = (sign.cx - du.ax) * du.normX + (sign.cz - du.az) * du.normZ;
      expect(lateral).toBeLessThan(-du.halfWidth);
      expect(queryBandungCollidersNear(sign.cx, sign.cz, .45).some(c => c.id.startsWith('col-' + sign.id + '-'))).toBe(true);
    }
    expect(lots.find(l => l.id === 'taman-pasupati')!.solids.filter(s => s.depth === .127)).toHaveLength(0);
    expect(surface(sidePoint(-23, -14)).onRoad).toBe(true);
    for (let t = -6; t < 8; ++t) {
      const { x, z } = sidePoint(t, -6.4);
      expect(queryBandungCollidersNear(x, z, .4).some(c => c.id.startsWith('col-juanda-pulau-du'))).toBe(true);
    }
  });

  it('joins the white line to the painted V before the first solid divider', () => {
    const refuge = lots.find(l => l.id === 'pulau-du')!;
    const split = duEnd - PASUPATI_TURN.duPaintEnd;
    expect(split).toBeCloseTo(refuge.splitTip!);
    const concrete = refuge.solids.filter(s => s.depth === .546);
    expect(concrete).toHaveLength(7);
    const firstEdge = Math.min(...concrete.map(s =>
      (s.cx - du.ax) * du.dirX + (s.cz - du.az) * du.dirZ - s.width / 2));
    expect(firstEdge - PASUPATI_TURN.duPaintEnd).toBeGreaterThan(4);
    for (const side of [-1, 1]) {
      drive(Array.from({ length: 25 }, (_, i) => {
        const distance = split + 6 - i * .5;
        return sidePoint(distance, -6.4 + side * Math.min(3.2, i * .2));
      }));
    }
  });

  it('keeps both lanes open alongside the concrete barriers and stops vehicles crossing them', () => {
    for (const d of [-3.2, -9.6]) {
      const lane = Array.from({ length: 41 }, (_, i) => sidePoint(11 - i * .5, d));
      drive(lane);
      drive(lane.reverse());
      const a = sidePoint(4, d), b = sidePoint(4, -6.4);
      const yaw = Math.atan2(a.x - b.x, a.z - b.z);
      const ground = getCourtyardGroundY(a.x, a.z);
      expect(resolveCarMovement3Circle(a.x, a.z, b.x, b.z, yaw, 'SUV', ground, false, []).blocked).toBe(true);
      expect(resolveMotorcycleMovementObb(a.x, a.z, b.x, b.z, yaw, ground, false, []).blocked).toBe(true);
    }
  });

  it('takes the left branch past the stop line and under the flyover', () => {
    const stop = signalSetback(du.length, du.toNodeId, du.roadId);
    expect(du.length - stop).toBeCloseTo(duEnd + 10.455);
    // Follow the outside bend to the side lane parallel to the deck.
    const { bridge, local } = PASUPATI_TURN;
    const edge = bridge.along - segment.length - bridge.surapati!.halfWidth;
    const path = Array.from({ length: 101 }, (_, i) => {
      const angle = (i / 100 - 1) * 2.542;
      return local(edge - 6.448 + 9.65 * Math.cos(angle), 30.52 + 9.65 * Math.sin(angle));
    });
    drive(path);
    drive(path.reverse());
  });

  it('leaves the two turns and the Mara parking entrance open on Kyai Gede Utama', () => {
    const kyai = BANDUNG_ROAD_SEGMENTS.find(s => s.roadId === 'kyai-gede-utama' && s.toNodeId === du.fromNodeId)!;
    const fromJunction = (a: number, left: number) => onLane(kyai, kyai.length - a, -left);
    for (const lot of lots.filter(l => l.side?.street)) {
      const side = lot.side!;
      const front = fromJunction((side.start + side.end) / 2, side.curb! * kyai.halfWidth);
      expect(Math.hypot(lot.front.x - front.x, lot.front.z - front.z)).toBeLessThan(.01);
      expect(BANDUNG_LANDMARKS.find(p => p.id === lot.id)?.subtitle).toBe('Jl. Kyai Gede Utama');
    }
    for (const sign of [1, -1]) {
      const start = onLane(du, 12 * sign, -sign * 3.2);
      const end = fromJunction(14, sign * 2);
      const turn = Array.from({ length: 51 }, (_, i) => {
        const t = i / 50, u = 1 - t;
        return {
          x: u*u * start.x + 2*u*t * kyai.bx + t*t * end.x,
          z: u*u * start.z + 2*u*t * kyai.bz + t*t * end.z,
        };
      });
      drive(turn);
      drive(Array.from({ length: 108 }, (_, i) => fromJunction(1 + i * .46, sign * 2)));
    }
    const entry = Array.from({ length: 24 }, (_, i) => fromJunction(22.67, 1.8 + i * .348));
    drive(entry);
    drive(entry.reverse());
    // Stop at the centre of the marked bay, short of the covered walkway.
    const ticket = Array.from({ length: 28 }, (_, i) => sidePoint(84.628, -4 + 12.297 * i / 27));
    drive(ticket);
    drive(ticket.reverse());
  });

  it('leaves a pedestrian gap in the Sinar Warisan gates and climbs the Kozi stairs to the terrace', () => {
    for (const [t, end] of [[54.928, 9.2], [67.436, 10]]) {
      let p = sidePoint(t, 0);
      for (let i = 1; i <= end * 5; i++) {
        const { x, z } = sidePoint(t, i / 5);
        p = resolvePlayerMovement(p.x, p.z, x, z, undefined, undefined, false, [], getCourtyardGroundY(p.x, p.z));
        expect(Math.hypot(p.x - x, p.z - z), `DU ${t} at ${i / 5}`).toBeLessThan(.01);
      }
    }
    const height = (t: number, d: number) => {
      const p = sidePoint(t, d);
      return getDagoGroundOffset(p.x, p.z);
    };
    expect(height(67.436, 2)).toBe(0);
    expect(height(67.436, 3.16)).toBeCloseTo(.44);
    expect(height(67.436, 4)).toBeCloseTo(.879);
    expect(height(67.436, 9.5)).toBeCloseTo(.879);
    expect(height(69, 3.16)).toBe(0);
    expect(height(74, 6)).toBe(0);
    expect(height(105.48, 3.252)).toBeCloseTo(.1945, 2);
    expect(height(105.48, 5.2)).toBeCloseTo(.389);
    expect(height(107.77, 3.19)).toBe(0);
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
        const path = Array.from({ length: 59 }, (_, i) => {
          const along = (s === du ? s.length - 41 : 0) + i * .698;
          return s === du && offset > 0 && along > PASUPATI_TURN.slipStart
            ? PASUPATI_TURN.outboundPose(along, offset) : onLane(s, along, offset);
        });
        drive(offset > 0 ? path : path.reverse());
      }
    }
  });

  it('uses all twelve physical pier footprints outside the junction and leaves the deck clear underneath', () => {
    const flyover = lots.find(l => l.id === 'pasupati-pier')!;
    expect(flyover.along).toBeCloseTo(segment.length + 13.5, 3);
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
