import westPlan from './dagoWestLots.json';
import eastPlan from './dagoLots.json';
import hospitalPlan from './dagoBorromeusLots.json';
import pasupatiPlan from './dagoPasupatiLots.json';
import dipatiPlan from './dagoDipatiLots.json';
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
  'Dago-Dipati': dipatiPlan,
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
    side?: { back: number; angle: number; start: number; end: number; street?: string; curb?: number; returnLength?: number };
    terrace?: { x: number; width: number; steps: number; start: number; top: number; back: number; height: number };
    kerb?: number[][]; offset?: number; turn?: number[][]; slip?: number[][]; stopLine?: number; splitTip?: number; busBay?: number[];
  };
  const lots: Parcel[] = plan === eastPlan ? [...eastPlan.lots, shoeShop] : plan.lots;
  return lots.map(lot => {
    const station = (lot.start + lot.end) / 2;
    // The Pasupati refuge projects just beyond the final Juanda node.
    // Preserve the end tangent, as in the Blender assembly's frame().
    while (index + 1 < road.length && station > start + road[index].length) start += road[index++].length;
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
    // A few parcels turn off Juanda onto Dipati Ukur at BCA. Their baked
    // meshes still use the Juanda strip frame. Only the footprint, culling
    // centre and pedestrian entrance are measured from the tangent curb.
    const { side } = lot;
    const sc = Math.cos(side?.angle ?? 0), ss = Math.sin(side?.angle ?? 0);
    const sidePoint = (u: number, v: number) => point(sc * u - ss * v, (side?.back ?? 0) + ss * u + sc * v);
    const sideCenter = sidePoint(0, lot.depth / 2);
    const terrace = side && lot.terrace ? {
      ...lot.terrace, ...sidePoint(lot.terrace.x - (side.start + side.end) / 2, 0),
      yaw: rotY + side.angle,
    } : undefined;
    return {
      side, terrace, id: lot.id, title: lot.title, station, rotY,
      segment: road[index], along: station - start,
      origin: point(-sign * station, -plan.front),
      front: sidePoint(0, 0), center: sidePoint(0, 2),
      entrance: side ? sidePoint(lot.entry, 1.32) : point(lot.entry, lot.id === shoeShop.id ? shoeShop.entryBack : -1.75),
      parcel: side ? {
        cx: sideCenter.x, cz: sideCenter.z, rotY: rotY + side.angle, width: side.end - side.start, depth: lot.depth,
      } : rect(0, (lot.offset ?? 0) + lot.depth / 2, lot.end - lot.start, lot.depth),
      turn: lot.turn?.map(([at, back]) => ({ ...point(at - station, back), along: at - start })),
      slip: lot.slip?.map(([at, back]) => point(at - station, back)),
      stopLine: lot.stopLine, splitTip: lot.splitTip,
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
export function pasupatiTurn(
  lots: ReturnType<typeof getDagoLots>, segments: readonly BandungRoadSegment[], opposite: ReturnType<typeof getDagoLots>,
) {
  const { segment, turn } = lots.find(lot => lot.turn)!;
  const polygon = turn!;
  const du = segments.find(s => s.roadId === 'dipati-ukur-south' && s.toNodeId === segment.toNodeId)!;
  const end = polygon[polygon.length - 2];
  const alongDU = (p: { x: number; z: number }) => (p.x - du.ax) * du.dirX + (p.z - du.az) * du.dirZ;
  const island = lots.find(lot => lot.slip)!;
  const slip = island.slip!;
  const turns = [polygon, slip].map(vertices => ({
    vertices,
    minX: Math.min(...vertices.map(p => p.x)), maxX: Math.max(...vertices.map(p => p.x)),
    minZ: Math.min(...vertices.map(p => p.z)), maxZ: Math.max(...vertices.map(p => p.z)),
  }));
  const sideLength = Math.max(...lots.flatMap(({ side }) => side && !side.street ? [side.end] : []));
  const kyaiLength = (curb: number) => lots.find(lot => lot.side?.curb === curb)!.side!.end;
  // The opposite curb runs past the turn. Project the last frontage onto the
  // next tangent, including the offset where the two sidewalks meet.
  const continuation = segments.find(s => s.roadId === du.roadId && s.toNodeId === du.fromNodeId)!;
  const { front, parcel } = opposite[opposite.length - 1];
  const farX = front.x - Math.cos(parcel.rotY) * parcel.width / 2;
  const farZ = front.z + Math.sin(parcel.rotY) * parcel.width / 2;
  const oppositeLength = (continuation.bx - farX) * continuation.dirX + (continuation.bz - farZ) * continuation.dirZ;
  const kyai = segments.find(s => s.roadId === 'kyai-gede-utama' && s.toNodeId === du.fromNodeId)!;
  const tutor = lots.find(lot => lot.side?.returnLength)!.side!;
  // The inner and outer edges of the sidewalk reach the skew junction at
  // different distances. Stop the entire slab short of the cross street.
  const dot = kyai.dirX * continuation.dirX + kyai.dirZ * continuation.dirZ;
  const cross = Math.abs(kyai.dirX * continuation.dirZ - kyai.dirZ * continuation.dirX);
  const tutorCorner = tutor.returnLength!;
  const tutorSidewalk = tutorCorner + continuation.sidewalkWidth * dot / cross;
  return {
    segment, du, continuation, oppositeLength, tutorCorner, tutorSidewalk, kyai, kyaiCorner: tutor.start,
    sideLength, kyaiLength, slipStart: alongDU(slip[0]),
    start: polygon[0].along,
    duEnd: alongDU(end),
    duPaintEnd: alongDU(end) - island.splitTip!,
    duStopDistance: du.length - alongDU(end) + island.stopLine!,
    stopDistance: segment.length - polygon[0].along + 3.7,
    contains(x: number, z: number) {
      for (const { vertices, minX, maxX, minZ, maxZ } of turns) {
        if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
        let inside = false;
        for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
          const a = vertices[i], b = vertices[j];
          if ((a.z > z) !== (b.z > z) && x < a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z)) inside = !inside;
        }
        if (inside) return true;
      }
      return false;
    },
  };
}
