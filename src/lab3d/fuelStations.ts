import { BANDUNG_ROAD_SEGMENTS } from './BandungRoadNetwork';
import { getDipatiUkurStorefrontLots } from './dipatiUkurStorefrontLayout';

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
