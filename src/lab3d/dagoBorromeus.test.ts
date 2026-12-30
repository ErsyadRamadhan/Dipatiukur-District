import { describe, expect, it } from 'vitest';
import {
  BANDUNG_LANDMARKS, BANDUNG_ROAD_SEGMENTS, DAGO_BORROMEUS_LOTS, DAGO_SHOE_SHOP,
  queryBandungRoadSurface, type BandungRoadSegment,
} from './BandungRoadNetwork';
import { resolveCarMovement3Circle, resolveMotorcycleMovementObb } from './DrivableCarController';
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
