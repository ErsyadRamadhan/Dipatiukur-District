import { DU_FORK_HALF_WIDTH, DU_FORK_APPROACH_M } from './bandungRoadPaths';
import type { BandungRoadSegment, BandungDummyBuilding } from './BandungRoadNetwork';
import { GRAHA_CENTER_M, SPBU_CENTER_M } from './sekeloaJunctionLayout';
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

// Fit Cititrans between the SPBU and the next bend at DU_MID_CURVE.
export const sekeloaWest = [
  ['Alfamart-Piercing-DU', 30],
  ['SPBU-Sekeloa', 22],
  ['Cititrans-DU53', 88.25 - (SPBU_CENTER_M + 11)],
] as const;

// Wall lines measured in the Blender assets. Sidewalk lips, trees and projecting
// signs can extend beyond these bounds. Include the passages beside the shops.
export const frontageEdges: Partial<Record<keyof typeof depths, readonly [number, number]>> = {
  'Cititrans-DU53': [-13.2, 13.2],
  'Sambal-Lalap-DU': [-6.45, 6.45],
  'Faus-Store-DU': [-5.04, 5.04],
  'Sunrise-Gang-Bunga-DU': [-5.05, 5.05],
  'Ayam-Bang-Dava-Gang-Putik-DU': [-3.46, 3.64],
  'Sampono-Perfumery-DU': [-2.71, 2.71],
  'Sneakers-One-DU': [-4.18, 4.18],
  'Zack-Store-DU': [-3.17, 3.28],
  'Steak-Warjo-DU': [-2.8, 2.8],
  'Belikopi-DU': [-2.24, 2.24],
  'Gang-Ranting-DU': [-1.38, 1.38],
  'TB-Sumber-Rezeki-DU': [-5.29, 5.29],
  'TB-Tasik-Muda-DU': [-4.1, 4.1],
  'Indomaret-Gang-Cabang-DU': [-5.2, 5.5],
  'Nasgor-Mafia-Haus-DU': [-5.34, 5.36],
  'Nasgor-Madura-DU': [-2.9, 2.9],
  'Sambal-Mang-Ujang-DU': [-4.47, 4.1],
  'Lontong-Medan-Ka-Zahra-DU': [-3.12, 3.12],
  'Ayam-Gepuk-Pak-Gembus-DU': [-3, 3],
  'Ruko-Sebelah-Pak-Gembus-DU': [-4.82, 4.82],
  'Blackshoes-Kickflip-Atar-Jaya-DU': [-7.64, 7.64],
  'Ayam-Bakar-Al-Farizi-DU': [-5.3, 5],
  'Ruko-Abuy-Project-DU': [-4.8, 4.8],
  'MRT-Minuman-Rempah-DU': [-1.9, 1.9],
  'Apotek-DU': [-1.65, 1.65],
};

const oppositeStorefronts = [
  ['Sambal-Lalap-DU', 11.9],
  ['Faus-Store-DU', 9.4],
  ['Sunrise-Gang-Bunga-DU', 9.5],
  ['Ayam-Bang-Dava-Gang-Putik-DU', 6.7],
  ['Sampono-Perfumery-DU', 5.65],
  ['Sneakers-One-DU', 8.1],
  ['Zack-Store-DU', 6],
  ['Steak-Warjo-DU', 5.7],
  ['Belikopi-DU', 4.55],
  ['Gang-Ranting-DU', 2],
  ['TB-Sumber-Rezeki-DU', 10.45],
  ['TB-Tasik-Muda-DU', 8.35],
  ['Indomaret-Gang-Cabang-DU', 10.8],
  ['Nasgor-Mafia-Haus-DU', 10],
  ['Nasgor-Madura-DU', 4],
  ['Sambal-Mang-Ujang-DU', 7],
  ['Lontong-Medan-Ka-Zahra-DU', 5],
  ['Fotokopi-Gugum-DU', 14.9],
] as const;

export function getDipatiUkurStorefrontLots(segments: readonly BandungRoadSegment[]) {
  const lots: Array<{ name: keyof typeof depths; width: number; depth: number; x: number; z: number; yaw: number }> = [];
  const approach = segments.find(s => s.fromNodeId === 'DU_MID_CURVE' && s.toNodeId === 'DU_BEBEK_ALI');
  const exit = segments.find(s => s.fromNodeId === 'DU_BEBEK_ALI' && s.toNodeId === 'DU_UNPAD_NE');
  if (approach && exit) {
    type Shop = (typeof storefronts | typeof oppositeStorefronts)[number];
    const sum = (shops: readonly Shop[]) => shops.reduce((total, [, width]) => total + width, 0);
    const edge = approach.halfWidth + approach.sidewalkWidth;
    const westAnchor = oppositeStorefronts.findIndex(([name]) => name === 'Indomaret-Gang-Cabang-DU');
    const eastAnchor = storefronts.findIndex(([name]) => name === 'Apotek-DU');
    // Gugum's south wall faces the diagonal Teuku Umar approach. Keep the
    // native widths from Indomaret onward and fit only the northern shops.
    const corner = approach.length - DU_FORK_APPROACH_M;
    const anchor = corner - sum(oppositeStorefronts.slice(westAnchor)) + oppositeStorefronts[westAnchor][1] / 2;
    for (const [side, row, split] of [[1, storefronts, eastAnchor], [-1, oppositeStorefronts, westAnchor]] as const) {
      let station = side === 1 ? 5.5 : 0;
      const fit = (anchor - row[split][1] / 2 - station) / sum(row.slice(0, split));
      let offset = edge;
      for (const [i, [name, nativeWidth]] of row.entries()) {
        const width = nativeWidth * (i < split ? fit : 1);
        if (name === 'Gerobak-Billboard-DU') {
          // Pivot at the end of A.Boy, keeping the carts parallel to the new shoulder.
          lots.push({ name, width, depth: depths[name], yaw: Math.atan2(-exit.dirZ, exit.dirX),
            x: approach.ax + station * approach.dirX + offset * approach.dirZ + exit.dirX * width / 2,
            z: approach.az + station * approach.dirZ - offset * approach.dirX + exit.dirZ * width / 2 });
          continue;
        }
        // Rotate the three connected fronts together as the east shoulder opens.
        const angle = side === 1 && i >= storefronts.length - 4
          ? Math.asin((DU_FORK_HALF_WIDTH - approach.halfWidth) / sum(storefronts.slice(-4, -1))) : 0;
        const run = width * Math.cos(angle), rise = width * Math.sin(angle);
        const along = station + run / 2;
        const lateral = side * (offset + rise / 2);
        lots.push({ name, width, depth: depths[name],
          x: approach.ax + along * approach.dirX + lateral * approach.dirZ,
          z: approach.az + along * approach.dirZ - lateral * approach.dirX,
          yaw: Math.atan2(-side * approach.dirZ, side * approach.dirX) + angle });
        offset += rise;
        station += run;
      }
    }
  }
  const teuku = segments.find(s => s.fromNodeId === 'TU_CAMPUS_E' && s.toNodeId === 'DU_BEBEK_ALI');
  if (teuku) {
    // Return frontage across the fork, on the north curb of Teuku Umar.
    const setback = teuku.halfWidth + 4.3;
    lots.push({ name: 'Teuku-Umar-Corner', width: 20.1, depth: depths['Teuku-Umar-Corner'],
      yaw: Math.atan2(-teuku.dirZ, teuku.dirX),
      x: teuku.ax + teuku.dirX * 8.95 - teuku.normX * setback,
      z: teuku.az + teuku.dirZ * 8.95 - teuku.normZ * setback });
  }
  const junction = segments.find((s) => s.fromNodeId === 'DU_SEKELOA' && s.toNodeId === 'SEKELOA_UPPER_S');
  if (junction) {
    const { ax, az, dirX, dirZ, halfWidth, sidewalkWidth } = junction;
    const edge = halfWidth + sidewalkWidth;
    lots.push({ name: 'Ruko-Depan-SPBU', width: 18, depth: depths['Ruko-Depan-SPBU'],
      yaw: Math.atan2(-dirZ, dirX),
      x: ax + GRAHA_CENTER_M * dirX + edge * dirZ, z: az + GRAHA_CENTER_M * dirZ - edge * dirX });
    let south = SPBU_CENTER_M - sekeloaWest[1][1] / 2 - sekeloaWest[0][1];
    // Extend the row from the Piercing Indonesia stairs toward Waroeng Steak.
    const house = ['Rumah-Sekeloa-DU', 38.8] as const;
    south -= house[1];
    for (const [name, width] of [house, ...sekeloaWest]) {
      const mid = south + width / 2;
      lots.push({ name, width, depth: depths[name], yaw: Math.atan2(dirZ, -dirX),
        x: ax + mid * dirX - edge * dirZ, z: az + mid * dirZ + edge * dirX });
      south += width;
    }
  }
  return lots;
}

type Lot = ReturnType<typeof getDipatiUkurStorefrontLots>[number];

export function overlapsDipatiUkurStorefront(
  building: Pick<BandungDummyBuilding, 'cx' | 'cz' | 'width' | 'depth' | 'rotY'>, lot: Lot,
): boolean {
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
