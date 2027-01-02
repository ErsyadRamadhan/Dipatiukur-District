import westPlan from './dagoWestLots.json';
import eastPlan from './dagoLots.json';
import hospitalPlan from './dagoBorromeusLots.json';
import pasupatiPlan from './dagoPasupatiLots.json';
import dipatiPlan from './dagoDipatiLots.json';
import monjuPlan from './dagoMonjuLots.json';
import unpadPlan from './dagoUnpadLots.json';
import singaPlan from './dagoSingaLots.json';
import gardeniaPlan from './dagoGardeniaLots.json';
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
  'Dago-Dipati': dipatiPlan, 'Dago-Gardenia': gardeniaPlan, 'Dago-Singa': singaPlan,
  'Dago-Unpad': unpadPlan, 'Dago-Monju': monjuPlan,
};
export type DagoStrip = keyof typeof plans;

export const isDagoWest = (strip: DagoStrip) =>
  strip === 'Dago-Barat' || strip === 'Dago-Ganesha' || strip === 'Dago-Taman';

export function getDagoLots(segments: readonly BandungRoadSegment[], strip: DagoStrip = 'Dago-Juanda') {
  const west = isDagoWest(strip);
  const plan = plans[strip];
  const sign = west ? -1 : 1;
  // These DU models bake the bends around their own junction origins.
  const gardenia = strip === 'Dago-Gardenia';
  const road = segments.filter(s => {
    if (strip === 'Dago-Monju') return s.fromNodeId === 'DU_UNPAD_NE' && s.toNodeId === 'DU_UNPAD_SE';
    if (strip === 'Dago-Unpad') return s.roadId === 'dipati-ukur-south' && s.fromNodeId === 'DU_HASANUDIN';
    if (strip === 'Dago-Singa') return s.roadId === 'dipati-ukur-south' && s.fromNodeId === 'DU_WASID_N';
    if (gardenia) return s.roadId === 'dipati-ukur-south' && s.toNodeId === 'DU_H_WASID';
    return s.roadId === 'ir-h-juanda';
  });
  let index = 0;
  let start = gardenia ? -road[0].length : 0;
  type Parcel = {
    id: string; title: string; start: number; end: number; depth: number; entry: number;
    solids: number[][]; crowns?: number[][];
    cars?: { x: number; back: number; length: number; color: string; yaw?: number }[];
    buildings?: (typeof hospitalPlan.lots[number]['buildings'][number] & { yaw?: number })[];
    plaza?: typeof tamanPlan.lots[number]['plaza'];
    ramp?: typeof ganeshaPlan.lots[number]['ramp'];
    junction?: typeof ganeshaPlan.lots[number]['junction'];
    crossing?: number;
    side?: { back: number; angle: number; start: number; end: number; street?: string; curb?: number; returnLength?: number; corner?: number[][] };
    terrace?: { x: number; width: number; steps: number; start: number; top: number; back: number; height: number };
    kerb?: number[][]; offset?: number; turn?: number[][]; slip?: number[][]; stopLine?: number; splitTip?: number; busBay?: number[];
    surapati?: { halfWidth: number; halfLength: number; refuge: number[]; median: number };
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
      corner: side?.corner?.map(([u, v]) => sidePoint(u - (side.end - side.start) / 2, v)),
      segment: road[index], along: station - start,
      origin: point(-sign * station, -plan.front),
      front: sidePoint(0, 0), center: sidePoint(0, 2),
      entrance: side ? sidePoint(lot.entry, 1.32) : point(lot.entry, lot.id === shoeShop.id ? shoeShop.entryBack : -1.75),
      parcel: side ? {
        cx: sideCenter.x, cz: sideCenter.z, rotY: rotY + side.angle, width: side.end - side.start, depth: lot.depth,
      } : rect(0, (lot.offset ?? 0) + lot.depth / 2,
        lot.surapati ? 2 * lot.surapati.halfWidth : lot.end - lot.start, lot.depth),
      turn: lot.turn?.map(([at, back]) => ({ ...point(at - station, back), along: at - start })),
      slip: lot.slip?.map(([at, back]) => point(at - station, back)),
      stopLine: lot.stopLine, splitTip: lot.splitTip, surapati: lot.surapati,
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
  const bridge = lots.find(lot => lot.surapati)!;
  const { halfWidth, halfLength, median, refuge } = bridge.surapati!;
  const deck = bridge.along - segment.length;
  const southStart = deck + halfWidth;
  // The flyover is transverse to Juanda, no longer over the DU junction.
  const local = (station: number, across: number) => ({
    x: segment.bx + station * segment.dirX + across * segment.dirZ,
    z: segment.bz + station * segment.dirZ - across * segment.dirX,
  });
  const signal = local(deck - median + .587, refuge[1]);
  const alongEnd = alongDU(end);
  const turnStart = alongDU(slip[0]);
  // Centreline through the gap between the crescent and the ITB pavement.
  // Leave room for the tail of a turning SUV at the nose of the island.
  const lane = du.halfWidth / 2;
  const mouth = {
    x: du.ax + du.dirX * turnStart + du.dirZ * lane,
    z: du.az + du.dirZ * turnStart - du.dirX * lane,
  };
  const apex = 21.74;
  const nose = local(deck - halfWidth - 6.448, apex);
  const merge = local(deck - halfWidth + 4.08, 11.4);
  const path = [
    [mouth, { x: mouth.x + du.dirX * 3.5, z: mouth.z + du.dirZ * 3.5 },
      local(deck - halfWidth - 10.12, apex), nose],
    [nose, local(deck - halfWidth + .94, apex), local(deck - halfWidth + 4.08, 17.72), merge],
    [merge, local(deck - halfWidth + 4.08, 7.1), local(3.53, 4.85), local(2.64, 1.81)],
  ];
  const penataLot = opposite.find(lot => lot.id === 'penata-yudha')!;
  const terminal = opposite.find(lot => lot.id === 'shuttle-penata')!;
  const turns = [polygon, slip, ...opposite.flatMap(lot => lot.corner ? [lot.corner] : [])].map(vertices => ({
    vertices,
    minX: Math.min(...vertices.map(p => p.x)), maxX: Math.max(...vertices.map(p => p.x)),
    minZ: Math.min(...vertices.map(p => p.z)), maxZ: Math.max(...vertices.map(p => p.z)),
  }));
  const sideLength = Math.max(...lots.flatMap(({ side }) => side && !side.street ? [side.end] : []));
  const kyaiLength = (curb: number) => lots.find(lot => lot.side?.curb === curb)!.side!.end;
  // Blender owns the south pavement on both full DU segments and around
  // the corner to the first straight section of Penata Yudha.
  const continuation = segments.find(s => s.roadId === du.roadId && s.toNodeId === du.fromNodeId)!;
  const pagerToPenata = segments.find(s => s.roadId === du.roadId && s.toNodeId === continuation.fromNodeId)!;
  const penata = segments.find(s => s.roadId === 'penata-yudha' && s.fromNodeId === pagerToPenata.fromNodeId)!;
  const penataReturn = penataLot.side!.returnLength!;
  const penataToLuhur = terminal.segment;
  const luhurToWasid = segments.find(s => s.roadId === du.roadId && s.toNodeId === penataToLuhur.fromNodeId)!;
  const singaToWasid = segments.find(s => s.roadId === du.roadId && s.toNodeId === luhurToWasid.fromNodeId)!;
  const wasid = segments.find(s => s.roadId === 'h-wasid' && s.fromNodeId === luhurToWasid.fromNodeId)!;
  const singa = segments.find(s => s.roadId === 'singa-perbangsa' && s.fromNodeId === singaToWasid.fromNodeId)!;
  const returnLength = (id: string) => opposite.find(lot => lot.id === id)!.side!.returnLength!;
  // Measure the hotel driveway's far edge on the second tangent.
  const hotel = opposite.find(lot => lot.id === 'puri-gardenia')!;
  const hotelEnd = (hotel.front.x - luhurToWasid.ax) * luhurToWasid.dirX +
    (hotel.front.z - luhurToWasid.az) * luhurToWasid.dirZ - hotel.parcel.width / 2;
  const kyai = segments.find(s => s.roadId === 'kyai-gede-utama' && s.toNodeId === du.fromNodeId)!;
  const tutor = lots.find(lot => lot.side?.returnLength)!.side!;
  // The inner and outer edges of the sidewalk reach the skew junction at
  // different distances. Stop the entire slab short of the cross street.
  const dot = kyai.dirX * continuation.dirX + kyai.dirZ * continuation.dirZ;
  const cross = Math.abs(kyai.dirX * continuation.dirZ - kyai.dirZ * continuation.dirX);
  const tutorCorner = tutor.returnLength!;
  const tutorSidewalk = tutorCorner + continuation.sidewalkWidth * dot / cross;
  return {
    singaToWasid, wasid, singa, singaReturn: returnLength('rabbani'), unpadReturn: returnLength('seng-singa'),
    wasidEast: returnLength('kip-bingsu'), wasidWest: returnLength('kencana-pajajaran'),
    penataToLuhur, luhurToWasid, hotelEnd, shuttleReturn: terminal.side!.returnLength!,
    segment, du, continuation, pagerToPenata, penata, penataReturn, tutorCorner, tutorSidewalk, kyai, kyaiCorner: tutor.start,
    sideLength, kyaiLength, slipStart: turnStart, bridge, southStart, signal, local,
    surapatiDistance(x: number, z: number) {
      const dx = x - segment.bx, dz = z - segment.bz;
      if (Math.abs(dx) > 110 || Math.abs(dz) > 110) return Infinity;
      const across = dx * segment.dirZ - dz * segment.dirX;
      if (Math.abs(across) > halfLength || Math.abs(across) < segment.halfWidth) return Infinity;
      const dist = Math.abs(dx * segment.dirX + dz * segment.dirZ - deck);
      if (dist > halfWidth) return Infinity;
      if (dist < median && (across <= refuge[0] + 2.23 || across >= refuge[1] - 2.23)) return Infinity;
      return Math.abs(dist - (halfWidth + median) / 2);
    },
    outboundPose(along: number, offset: number) {
      const q = (along - turnStart) / (du.length - turnStart);
      const i = q < .29 ? 0 : q < .72 ? 1 : 2;
      const t = i === 0 ? q / .29 : i === 1 ? (q - .29) / .43 : (q - .72) / .28;
      const u = 1 - t;
      const [a,b,c,d] = path[i];
      const dx = u*u*(b.x-a.x) + 2*t*u*(c.x-b.x) + t*t*(d.x-c.x);
      const dz = u*u*(b.z-a.z) + 2*t*u*(c.z-b.z) + t*t*(d.z-c.z);
      const length = Math.hypot(dx,dz);
      const dirX = dx/length, dirZ = dz/length;
      const lateral = (offset-lane) * (1-Math.min(1,q*4)*.68);
      const x = u**3*a.x + 3*u*u*t*b.x + 3*u*t*t*c.x + t**3*d.x + dirZ*lateral;
      const z = u**3*a.z + 3*u*u*t*b.z + 3*u*t*t*c.z + t**3*d.z - dirX*lateral;
      return { x, z, dirX, dirZ, yaw: Math.atan2(dirX,dirZ) };
    },
    start: polygon[0].along,
    duEnd: alongEnd,
    duPaintEnd: alongEnd - island.splitTip!,
    duStopDistance: du.length - alongEnd + island.stopLine!,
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
