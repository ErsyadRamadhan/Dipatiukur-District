import westPlan from './dagoWestLots.json';
import eastPlan from './dagoLots.json';
import hospitalPlan from './dagoBorromeusLots.json';
import pasupatiPlan from './dagoPasupatiLots.json';
import ganeshaPlan from './dagoGaneshaLots.json';
import tamanPlan from './dagoTamanLots.json';
import shoeShop from './dagoShoeShop.json';
import type { BandungRoadSegment } from './BandungRoadNetwork';

// Match the Blender strip to the road in metres. A single rigid transform per
// parcel keeps vertical walls straight even at the bend beside the campus.
const plans = {
  'Dago-Juanda': eastPlan, 'Dago-Barat': westPlan,
  'Dago-Ganesha': ganeshaPlan, 'Dago-Taman': tamanPlan,
  'Dago-Borromeus': hospitalPlan, 'Dago-Pasupati': pasupatiPlan,
};
export type DagoStrip = keyof typeof plans;

export const isDagoWest = (strip: DagoStrip) =>
  strip === 'Dago-Barat' || strip === 'Dago-Ganesha' || strip === 'Dago-Taman';

export function getDagoLots(segments: readonly BandungRoadSegment[], strip: DagoStrip = 'Dago-Juanda') {
  const west = isDagoWest(strip);
  const plan = plans[strip];
  const sign = west ? -1 : 1;
  const road = segments.filter(s => s.roadId === 'ir-h-juanda');
  let index = 0;
  let start = 0;
  type Parcel = {
    id: string; title: string; start: number; end: number; depth: number; entry: number;
    solids: number[][]; crowns?: number[][];
    cars?: { x: number; back: number; length: number; color: string; yaw?: number }[];
    buildings?: (typeof hospitalPlan.lots[number]['buildings'][number] & { yaw?: number })[];
    plaza?: typeof tamanPlan.lots[number]['plaza'];
    ramp?: typeof ganeshaPlan.lots[number]['ramp'];
    junction?: typeof ganeshaPlan.lots[number]['junction'];
    crossing?: number;
    kerb?: number[][]; offset?: number; turn?: number[][]; busBay?: number[];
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
    const rect = (across: number, back: number, width: number, depth: number, yaw = 0) => {
      const { x, z } = point(across, back);
      return { cx: x, cz: z, width, depth, rotY: rotY + yaw };
    };
    return {
      id: lot.id, title: lot.title, station, rotY,
      segment: road[index], along: station - start,
      origin: point(-sign * station, -plan.front),
      front: point(0, 0), center: point(0, 2),
      entrance: point(lot.entry, lot.id === shoeShop.id ? shoeShop.entryBack : -1.75),
      parcel: rect(0, (lot.offset ?? 0) + lot.depth / 2, lot.end - lot.start, lot.depth),
      turn: lot.turn?.map(([at, back]) => ({ ...point(at - station, back), along: at - start })),
      plaza: lot.plaza, ramp: lot.ramp, junction: lot.junction, crossing: lot.crossing,
      busBay: lot.busBay?.map(at => at - start),
      kerb: lot.kerb?.map(([at, back]) => ({ along: at - start, edge: plan.front + back })),
      cars: (lot.cars ?? []).map(car => ({
        ...point(car.x, car.back), length: car.length, color: parseInt(car.color, 16),
        yaw: car.yaw ?? 0,
      })),
      crowns: (lot.crowns ?? []).map(([across, back, height, radius, vertical, yaw]) => ({
        ...point(across, back), height, radius, vertical, yaw: rotY + yaw,
      })),
      buildings: (lot.buildings ?? []).map(b => ({
        ...rect(b.x, b.back, b.width, b.depth, b.yaw), id: b.id, height: b.height,
        colorHex: parseInt(b.color, 16), roofHex: parseInt(b.roof || b.color, 16),
        roofStyle: b.roof ? 'HIPPED' as const : 'FLAT' as const,
      })),
      solids: lot.solids.map(([a, b, w, d, yaw], i) => ({
        ...rect(a, b, w, d, yaw), id: 'juanda-' + lot.id + (i ? '-' + i : ''),
      })),
    };
  });
}

// The turn is bounded by the two tangent roads and the curb drawn in Blender.
// Use its world polygon for the tires and the same tangencies to trim the sidewalks.
export function pasupatiTurn(lots: ReturnType<typeof getDagoLots>, segments: readonly BandungRoadSegment[]) {
  const { segment, turn } = lots.find(lot => lot.turn)!;
  const polygon = turn!;
  const du = segments.find(s => s.roadId === 'dipati-ukur-south' && s.toNodeId === segment.toNodeId)!;
  const end = polygon[polygon.length - 2];
  const minX = Math.min(...polygon.map(p => p.x)), maxX = Math.max(...polygon.map(p => p.x));
  const minZ = Math.min(...polygon.map(p => p.z)), maxZ = Math.max(...polygon.map(p => p.z));
  return {
    segment, du,
    start: polygon[0].along,
    duEnd: (end.x - du.ax) * du.dirX + (end.z - du.az) * du.dirZ,
    stopDistance: segment.length - polygon[0].along + 3.7,
    contains(x: number, z: number) {
      if (x < minX || x > maxX || z < minZ || z > maxZ) return false;
      let inside = false;
      for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const a = polygon[i], b = polygon[j];
        if ((a.z > z) !== (b.z > z) && x < a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z)) inside = !inside;
      }
      return inside;
    },
  };
}
