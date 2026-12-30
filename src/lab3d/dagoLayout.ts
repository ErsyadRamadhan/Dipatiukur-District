import westPlan from './dagoWestLots.json';
import eastPlan from './dagoLots.json';
import hospitalPlan from './dagoBorromeusLots.json';
import shoeShop from './dagoShoeShop.json';
import type { BandungRoadSegment } from './BandungRoadNetwork';

// Match the Blender strip to the road in metres. A single rigid transform per
// parcel keeps vertical walls straight even at the bend beside the campus.
export type DagoStrip = 'Dago-Juanda' | 'Dago-Barat' | 'Dago-Borromeus';

export function getDagoLots(segments: readonly BandungRoadSegment[], strip: DagoStrip = 'Dago-Juanda') {
  const west = strip === 'Dago-Barat';
  const plan = west ? westPlan : strip === 'Dago-Borromeus' ? hospitalPlan : eastPlan;
  const sign = west ? -1 : 1;
  const road = segments.filter(s => s.roadId === 'ir-h-juanda');
  let index = 0;
  let start = 0;
  type Parcel = {
    id: string; title: string; start: number; end: number; depth: number; entry: number;
    solids: number[][]; crowns?: number[][];
    cars?: { x: number; back: number; length: number; color: string; yaw?: number }[];
    buildings?: typeof hospitalPlan.lots[number]['buildings'];
    kerb?: number[][];
  };
  const lots: Parcel[] = plan === eastPlan ? [...eastPlan.lots, shoeShop] : plan.lots;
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
      kerb: lot.kerb?.map(([at, back]) => ({ along: at - start, edge: plan.front + back })),
      cars: (lot.cars ?? []).map(car => ({
        ...point(car.x, car.back), length: car.length, color: parseInt(car.color, 16),
        yaw: car.yaw ?? 0,
      })),
      crowns: (lot.crowns ?? []).map(([across, back, height, radius, vertical, yaw]) => ({
        ...point(across, back), height, radius, vertical, yaw: rotY + yaw,
      })),
      buildings: (lot.buildings ?? []).map(b => ({
        ...rect(b.x, b.back, b.width, b.depth), id: b.id, height: b.height,
        colorHex: parseInt(b.color, 16), roofHex: parseInt(b.roof || b.color, 16),
        roofStyle: b.roof ? 'HIPPED' as const : 'FLAT' as const,
      })),
      solids: lot.solids.map(([a, b, w, d], i) => ({
        ...rect(a, b, w, d), id: 'juanda-' + lot.id + (i ? '-' + i : ''),
      })),
    };
  });
}
