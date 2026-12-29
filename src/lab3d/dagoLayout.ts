import westPlan from './dagoWestLots.json';
import eastPlan from './dagoLots.json';
import shoeShop from './dagoShoeShop.json';
import type { BandungRoadSegment } from './BandungRoadNetwork';

// Match the Blender strip to the road in metres. A single rigid transform per
// parcel keeps vertical walls straight even at the bend beside the campus.
export function getDagoLots(segments: readonly BandungRoadSegment[], west = false) {
  const plan = west ? westPlan : eastPlan;
  const sign = west ? -1 : 1;
  const road = segments.filter(s => s.roadId === 'ir-h-juanda');
  let index = 0;
  let start = 0;
  const lots = west ? westPlan.lots : [...eastPlan.lots, shoeShop];
  return lots.map(lot => {
    const station = (lot.start + lot.end) / 2;
    while (station > start + road[index].length) start += road[index++].length;
    const { ax, az, dirX, dirZ } = road[index];
    const rotY = Math.atan2(-dirZ, dirX) + (west ? Math.PI : 0);
    const point = (across: number, back: number) => ({
      x: ax + dirX * (station - start + sign * across) + sign * dirZ * (plan.front + back),
      z: az + dirZ * (station - start + sign * across) - sign * dirX * (plan.front + back),
    });
    const rect = (across: number, back: number, width: number, depth: number) => {
      const { x, z } = point(across, back);
      return { cx: x, cz: z, width, depth, rotY };
    };
    return {
      id: lot.id, title: lot.title, station, rotY,
      segment: road[index], along: station - start,
      origin: point(-sign * station, -plan.front),
      front: point(0, 0), center: point(0, 2),
      entrance: point(lot.entry, lot.id === shoeShop.id ? shoeShop.entryBack : -1.75),
      parcel: rect(0, lot.depth / 2, lot.end - lot.start, lot.depth),
      cars: (lot.cars ?? []).map(car => ({
        ...point(car.x, car.back), length: car.length, color: parseInt(car.color, 16),
        yaw: 'yaw' in car && typeof car.yaw === 'number' ? car.yaw : 0,
      })),
      crowns: (lot.crowns ?? []).map(([across, back, height, radius, vertical, yaw]) => ({
        ...point(across, back), height, radius, vertical, yaw: rotY + yaw,
      })),
      solids: lot.solids.map(([a, b, w, d], i) => ({
        ...rect(a, b, w, d), id: 'juanda-' + lot.id + (i ? '-' + i : ''),
      })),
    };
  });
}
