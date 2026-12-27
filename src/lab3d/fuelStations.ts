import { BANDUNG_ROAD_SEGMENTS } from './BandungRoadNetwork';
import { getDipatiUkurStorefrontLots } from './dipatiUkurStorefrontLayout';
import { SEKELOA_SOUTH_MOUTH_M, SPBU_CENTER_M, SPBU_INLET_M } from './sekeloaJunctionLayout';

export interface FuelPump {
  station: 'Sekeloa' | 'Dago';
  number: number;
  x: number;
  z: number;
  yaw: number;
}

const juanda = BANDUNG_ROAD_SEGMENTS.find(s =>
  s.fromNodeId === 'JUANDA_RP' && s.toNodeId === 'JUANDA_MULTATULI'
)!;
const dago = {
  x: juanda.ax + juanda.dirX * juanda.length * 0.55 + juanda.dirZ * 14.5,
  z: juanda.az + juanda.dirZ * juanda.length * 0.55 - juanda.dirX * 14.5,
  yaw: Math.atan2(juanda.dirX, juanda.dirZ),
};

// Match the raised 11 x 16 m pad in JuandaDagoBoulevardBuilder.
export function onDagoForecourt(x: number, z: number): boolean {
  const dx = x - dago.x, dz = z - dago.z;
  return Math.abs(dx) < 10 && Math.abs(dz) < 10 &&
    Math.abs(dx * juanda.dirZ - dz * juanda.dirX) <= 5.5 &&
    Math.abs(dx * juanda.dirX + dz * juanda.dirZ) <= 8;
}

export const PERTAMINA_PUMPS: readonly FuelPump[] = (() => {
  const pumps: FuelPump[] = [];
  const add = (station: FuelPump['station'], number: number,
    origin: {x: number; z: number; yaw: number}, x: number, z: number) => {
    const cos = Math.cos(origin.yaw), sin = Math.sin(origin.yaw);
    pumps.push({ station, number, yaw: origin.yaw,
      x: origin.x + x * cos + z * sin, z: origin.z - x * sin + z * cos });
  };
  const lot = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS).find(l => l.name === 'SPBU-Sekeloa')!;
  // Blender dispenser centres relative to the street edge, including the rear island.
  for (const back of [11, 19, 27]) {
    for (const across of [-1.03, 1.03]) add('Sekeloa', pumps.length + 1, lot, across, -back);
  }
  add('Sekeloa', 7, lot, 6.47, -31);
  add('Dago', 1, dago, -1.8, -2.4);
  add('Dago', 2, dago, -1.8, 2.4);
  return pumps;
})();

/** Sekeloa forecourt and its MASUK/KELUAR ramps sit above the sidewalk. */
export const SPBU_SEKELOA_RISE_M = 0.6;

const sekeloaLot = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS).find(l => l.name === 'SPBU-Sekeloa')!;
const sekeloaRoad = BANDUNG_ROAD_SEGMENTS.find(s =>
  s.fromNodeId === 'SEKELOA_UPPER_S' && s.toNodeId === 'DU_MID_CURVE'
)!;
const SEKELOA_DRIVEWAYS = [
  [SPBU_CENTER_M - 10.5 - SEKELOA_SOUTH_MOUTH_M, SPBU_CENTER_M - 4 - SEKELOA_SOUTH_MOUTH_M],
  [SPBU_INLET_M - 4.125 - SEKELOA_SOUTH_MOUTH_M, SPBU_INLET_M + 4.125 - SEKELOA_SOUTH_MOUTH_M],
] as const;

export function isPertaminaDrivewayCut(reason: string): boolean {
  return reason === 'Pertamina MASUK' || reason === 'Pertamina KELUAR';
}

/** Driveway mouths in SPBU lot space: +across follows local X, front edge is local Z 0. */
export function sekeloaDrivewayAcrossRanges(): Array<readonly [number, number]> {
  const cos = Math.cos(sekeloaLot.yaw), sin = Math.sin(sekeloaLot.yaw);
  return SEKELOA_DRIVEWAYS.map(([startM, endM]) => {
    const edge = sekeloaRoad.halfWidth + sekeloaRoad.sidewalkWidth;
    const side = Math.sign(
      (sekeloaLot.x - sekeloaRoad.ax) * sekeloaRoad.dirZ - (sekeloaLot.z - sekeloaRoad.az) * sekeloaRoad.dirX
    ) || 1;
    const point = (along: number) => {
      const x = sekeloaRoad.ax + sekeloaRoad.dirX * along + sekeloaRoad.dirZ * side * edge;
      const z = sekeloaRoad.az + sekeloaRoad.dirZ * along - sekeloaRoad.dirX * side * edge;
      return (x - sekeloaLot.x) * cos - (z - sekeloaLot.z) * sin;
    };
    const a = point(startM), b = point(endM);
    return [Math.min(a, b) - 0.15, Math.max(a, b) + 0.15] as const;
  });
}

/** Raised Sekeloa pad, or the sloped MASUK/KELUAR ramp. Null outside those surfaces. */
export function sekeloaSpbuSurfaceY(x: number, z: number, roadY: number, sidewalkY: number): number | null {
  const cos = Math.cos(sekeloaLot.yaw), sin = Math.sin(sekeloaLot.yaw);
  const dx = x - sekeloaLot.x, dz = z - sekeloaLot.z;
  const across = dx * cos - dz * sin;
  const back = -dx * sin - dz * cos;
  const padY = sidewalkY + SPBU_SEKELOA_RISE_M;
  if (back >= -0.05 && back <= 38 && Math.abs(across) <= 11.1) return padY;

  const along = (x - sekeloaRoad.ax) * sekeloaRoad.dirX + (z - sekeloaRoad.az) * sekeloaRoad.dirZ;
  const lat = (x - sekeloaRoad.ax) * sekeloaRoad.dirZ - (z - sekeloaRoad.az) * sekeloaRoad.dirX;
  const side = Math.sign(
    (sekeloaLot.x - sekeloaRoad.ax) * sekeloaRoad.dirZ - (sekeloaLot.z - sekeloaRoad.az) * sekeloaRoad.dirX
  ) || 1;
  const dist = lat * side;
  const inner = sekeloaRoad.halfWidth;
  const outer = inner + sekeloaRoad.sidewalkWidth;
  if (dist < inner - 0.05 || dist > outer + 0.08) return null;
  if (!SEKELOA_DRIVEWAYS.some(([a, b]) => along >= a && along <= b)) return null;
  const t = Math.min(1, Math.max(0, (dist - inner) / Math.max(0.01, outer - inner)));
  return roadY + (padY - roadY) * t;
}

export function nearestFuelPump(x: number, z: number): FuelPump | null {
  let nearest: FuelPump | null = null;
  let closestSq = 5.1 ** 2;
  for (let i = 0; i < PERTAMINA_PUMPS.length; i++) {
    const pump = PERTAMINA_PUMPS[i];
    const distSq = (x - pump.x) ** 2 + (z - pump.z) ** 2;
    if (distSq <= closestSq) {
      nearest = pump;
      closestSq = distSq;
    }
  }
  return nearest;
}
