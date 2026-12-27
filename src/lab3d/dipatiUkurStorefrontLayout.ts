import type { BandungRoadSegment, BandungDummyBuilding } from './BandungRoadNetwork';
import depths from './dipatiUkurStorefrontDepths.json';
const storefronts = [
  ['Gang-Kubang-Selatan-Warkop-Suka-Rasa-DU', 6],
  ['Abon-Gulung-Rajaklana-DU', 6],
  ['Ayam-Gepuk-Pak-Gembus-DU', 5],
  ['Ruko-Sebelah-Pak-Gembus-DU', 8],
  ['Blackshoes-Kickflip-Atar-Jaya-DU', 11],
  ['Ayam-Bakar-Al-Farizi-DU', 7],
  ['Ruko-Abuy-Project-DU', 7],
  ['Moniek-Media-Mandiri-DU', 8],
  ['MRT-Minuman-Rempah-DU', 4],
  ['Bebek-Item-Mas-Wanto-DU', 4],
  ['Sneakin-Laundry-DU', 5],
  ['Pelangi-House-Dinda-Store-DU', 11],
  ['Karya-Baru-DU', 4.7],
  ['Sate-Karmel-Si-Mbok-Kita-Go-DU', 10],
  ['Apotek-DU', 3.32],
  ['Mas-Print-DU', 4.72],
  ['Mekar-Jaya-DU', 5.02],
  ['Mekar-Jaya-Philips-229-DU', 5.76],
  ['AHASS-La-Coga-DU', 15.1],
  ['Villa-Parfum-Pasteur-Jaya-DU', 8.82],
  ['Jaya-Abadi-DU', 13.6],
  ['A-Boy-Jaya-DU', 12],
  ['Gerobak-Billboard-DU', 17.8],
] as const;

// Metres measured south from the northern Sekeloa mouth. Keep both turns
// opposite the shared building and use the native Blender slab widths.
export const sekeloaWest = [
  ['Alfamart-Piercing-DU', 30],
  ['SPBU-Sekeloa', 22],
  ['Cititrans-DU53', 27],
] as const;

const oppositeStorefronts = [
  ['Sambal-Lalap-DU', 9],
  ['Faus-Store-DU', 9],
  ['Sunrise-Gang-Bunga-DU', 8],
  ['Ayam-Bang-Dava-Gang-Putik-DU', 7],
  ['Sampono-Perfumery-DU', 5],
  ['Sneakers-One-DU', 6],
  ['Zack-Store-DU', 6],
  ['Steak-Warjo-DU', 6],
  ['Belikopi-DU', 4],
  ['Gang-Ranting-DU', 2],
  ['TB-Sumber-Rezeki-DU', 10],
  ['TB-Tasik-Muda-DU', 8],
  ['Indomaret-Gang-Cabang-DU', 9],
  ['Nasgor-Mafia-Haus-DU', 10],
  ['Nasgor-Madura-DU', 4],
  ['Sambal-Mang-Ujang-DU', 7],
  ['Lontong-Medan-Ka-Zahra-DU', 5],
  ['Fotokopi-Gugum-DU', 7],
] as const;

export function getDipatiUkurStorefrontLots(segments: readonly BandungRoadSegment[]) {
  const lots: Array<{ name: keyof typeof depths; width: number; depth: number; x: number; z: number; yaw: number }> = [];
  const segmentStarts = ['DU_MID_CURVE', 'DU_BEBEK_ALI'] as const;
  const roads = segmentStarts
    .map((id) => segments.find((road) =>
      road.roadId === 'dipati-ukur-south' && road.fromNodeId === id))
    .filter((road) => road !== undefined);
  for (const [side, row] of [[1, storefronts], [-1, oppositeStorefronts]] as const) {
    let roadIndex = 0;
    // Register the opposite row to the pharmacy instead of independently packing from the junction.
    const pharmacy = lots.find((lot) => lot.name === 'Apotek-DU');
    const anchorRoad = roads[1];
    const oppositeAnchor = pharmacy && anchorRoad
      ? (pharmacy.x - anchorRoad.ax) * anchorRoad.dirX + (pharmacy.z - anchorRoad.az) * anchorRoad.dirZ
      : undefined;
    const indomaretHalfWidth = oppositeStorefronts.find(([name]) => name === 'Indomaret-Gang-Cabang-DU')![1] / 2;
    const setback = (index: number) => {
      if (side === 1) return index === 0 ? 5.5 : 6.5;
      if (index === 0) return 3.8;
      return (oppositeAnchor ?? 13.5) - indomaretHalfWidth;
    };
    let station = setback(roadIndex);
    for (const [name, width] of row) {
      if (name === 'Indomaret-Gang-Cabang-DU') {
        roadIndex = 1;
        station = setback(roadIndex);
      }
      while (roads[roadIndex] && station + width > roads[roadIndex].length - setback(roadIndex)) {
        roadIndex++;
        station = setback(roadIndex);
      }
      const road = roads[roadIndex];
      if (!road) break;
      const along = station + width / 2;
      station += width;
      const offset = road.halfWidth + road.sidewalkWidth;
      const x = road.ax + along * road.dirX + side * offset * road.dirZ;
      const z = road.az + along * road.dirZ - side * offset * road.dirX;
      lots.push({ name, width, depth: depths[name], x, z, yaw: Math.atan2(-side * road.dirZ, side * road.dirX) });
    }
  }
  // The screenshot places the vendor row between Teuku Umar and the UNPAD frontage.
  // Use the southern frontage edge as the tie point for both sides of the street.
  const finalRoad = roads[1];
  const vendorLot = lots.find((lot) => lot.name === 'Gerobak-Billboard-DU');
  if (finalRoad && vendorLot) {
    const stationOf = (lot: (typeof lots)[number]) =>
      (lot.x - finalRoad.ax) * finalRoad.dirX + (lot.z - finalRoad.az) * finalRoad.dirZ;
    const start = 6.5;
    const targetEnd = finalRoad.length - 32;
    const sourceEnd = stationOf(vendorLot) + vendorLot.width / 2;
    const scale = (targetEnd - start) / (sourceEnd - start);
    if (scale > 0 && scale < 1) {
      for (const lot of lots) {
        const station = stationOf(lot);
        if (station <= start) continue;
        const delta = (station - start) * (scale - 1);
        lot.x += delta * finalRoad.dirX;
        lot.z += delta * finalRoad.dirZ;
        lot.width *= scale;
      }
    }
  }
  const junction = segments.find((s) => s.fromNodeId === 'DU_SEKELOA' && s.toNodeId === 'SEKELOA_UPPER_S');
  if (junction) {
    const { ax, az, dirX, dirZ, halfWidth, sidewalkWidth } = junction;
    const edge = halfWidth + sidewalkWidth;
    let south = -6;
    for (const [name, width] of sekeloaWest) {
      const mid = south + width / 2;
      lots.push({ name, width, depth: depths[name], yaw: Math.atan2(dirZ, -dirX),
        x: ax + mid * dirX - edge * dirZ, z: az + mid * dirZ + edge * dirX });
      south += width;
    }
  }
  return lots;
}

type Lot = ReturnType<typeof getDipatiUkurStorefrontLots>[number];

export function overlapsDipatiUkurStorefront(building: BandungDummyBuilding, lot: Lot): boolean {
  const ux = Math.cos(lot.yaw), uz = -Math.sin(lot.yaw);
  const vx = -uz, vz = ux;
  const dx = building.cx - lot.x + vx * lot.depth / 2;
  const dz = building.cz - lot.z + vz * lot.depth / 2;
  const bx = Math.cos(building.rotY), bz = -Math.sin(building.rotY);
  const axes = [[ux, uz], [vx, vz], [bx, bz], [-bz, bx]];
  return axes.every(([x, z]) => {
    const lotRadius = (lot.width * Math.abs(x * ux + z * uz) + lot.depth * Math.abs(x * vx + z * vz)) / 2;
    const buildingRadius = (building.width * Math.abs(x * bx + z * bz) + building.depth * Math.abs(-x * bz + z * bx)) / 2;
    return Math.abs(dx * x + dz * z) < lotRadius + buildingRadius;
  });
}
