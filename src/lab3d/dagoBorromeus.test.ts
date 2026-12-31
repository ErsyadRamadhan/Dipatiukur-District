import { describe, expect, it } from 'vitest';
import {
  BANDUNG_LANDMARKS, BANDUNG_ROAD_SEGMENTS, DAGO_BORROMEUS_LOTS, DAGO_PASUPATI_LOTS, DAGO_SHOE_SHOP,
  LIKMI_STOP, PASUPATI_TURN, queryBandungCollidersNear, queryBandungRoadSurface, type BandungRoadSegment,
} from './BandungRoadNetwork';
import { resolveCarMovement3Circle, resolveMotorcycleMovementObb } from './DrivableCarController';
import { signalSetback } from './cityTrafficSignals';
import { getCourtyardGroundY } from './labLayout';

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
