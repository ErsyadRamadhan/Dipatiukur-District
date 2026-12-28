/** Shared frame of the ITHB and NEO builders. Distances increase inland and south. */
export const rowX = -42.5;
export const rowZ = -373.62;
export const rowYaw = 0.24704;
export const ndowerDepth = 18.75;
export const ndowerChainage = 41.9;
export const coffeeBawaOffset = 1.9;
const c = Math.cos(rowYaw), s = Math.sin(rowYaw);

export function ithbPoint(depth: number, along: number) {
  return { x: rowX - c * depth - s * along, z: rowZ + s * depth - c * along };
}

export function ndowerPoint(across: number, inland: number) {
  return ithbPoint(-(ndowerDepth + inland), ndowerChainage - across);
}

export function isInsideNdowerLot(x: number, z: number) {
  const dx = x - rowX;
  const dz = z - rowZ;
  const across = ndowerChainage + s * dx + c * dz;
  const inland = c * dx - s * dz - ndowerDepth;
  return across >= -6.6 && across <= 8.12 && inland >= -1.22 && inland <= 14.42;
}

export function ithbStepHeight(x: number, z: number) {
  const d = (rowX - x) * c + (z - rowZ) * s;
  const a = (rowX - x) * s + (rowZ - z) * c;
  if (d < 0 || d > 8) return 0;
  if (a >= 8.1 && a <= 22.4 && d >= 4.95) return 0.14;
  if (Math.abs(a - 29.1) < 1.325 || Math.abs(a - 32.26) < 1.36) {
    return d >= 5.605 ? 0.384 : d >= 5.285 ? 0.256 : d >= 4.965 ? 0.128 : 0;
  }
  if (a >= 42 && a <= 46.4 && d >= 0.9 && d <= 5.5) return 0.08;
  if (a >= 56.65 && a <= 83.05 && d >= 5.3) return 0.28;
  if (a >= 91.51 && a <= 101.99 && d >= 4.75) {
    return Math.min(0.8, 0.2 * (1 + Math.floor((d - 4.75) / 0.355)));
  }
  return 0;
}

// Keep the rotated street-facing edge tight. Broad boxes are safe behind the facade.
export function ithbFrontageColliders() {
  const boxes: {id:string; minX:number; maxX:number; minZ:number; maxZ:number}[] = [];
  function wall(name:string, front:number, back:number, start:number, end:number, slice = 0.85) {
    const count = Math.ceil((end-start)/slice);
    const step = (end-start)/count;
    for (let i=0; i<count; i++) {
      const p = ithbPoint((front+back)/2, start+(i+0.5)*step);
      const dx = (c*(back-front)+s*step)/2;
      const dz = (s*(back-front)+c*step)/2;
      boxes.push({id:'col-'+name+'-'+i,minX:p.x-dx,maxX:p.x+dx,minZ:p.z-dz,maxZ:p.z+dz});
    }
  }
  const row = 'ithb-makaroni-';
  wall(row+'campus',8.2,17.8,-1,2.6);
  wall(row+'warmindo',5,9.4,2.6,8);
  wall(row+'indo',6.89,16,8,22.4);
  wall(row+'stairs',5.55,6.9,8.8,13.1);
  for (const a of [14.2,16.95]) wall(row+'column-'+a,5,5.51,a-.25,a+.25);
  wall(row+'tables',5.55,6.3,17.5,20.4);
  wall(row+'boundary',.25,7.45,22.29,22.55);
  wall(row+'salon',5.99,14.6,22.6,34.3,0.32);
  wall(row+'vilour',5.36,14.6,34.3,41.4);
  wall(row+'sign',4.73,5.39,33.28,34.94);
  wall(row+'side',2,6.4,41.13,41.37);
  wall(row+'apotek',6.73,15.6,44.1,51.2);
  wall(row+'counter',6.43,15.6,51.2,56.3);
  for (const a of [44.21,48.91,51.17,56.19]) wall(row+'post-'+a,5.82,6.75,a-.095,a+.095);
  wall(row+'fence',2.85,6,48.78,48.88);
  wall(row+'pylon',2.09,2.31,56,56.2);
  wall('sambal-ndower-main', -ndowerDepth - 13.9, -ndowerDepth - 0.12,
    ndowerChainage - 5.9, ndowerChainage + 5.9);
  wall('sambal-ndower-pole', -ndowerDepth - 9.41, -ndowerDepth - 9.21,
    ndowerChainage - 8.1, ndowerChainage - 7.92);
  wall('coffee-bawa-frontage', -26.8, -19.9, 46.6 + coffeeBawaOffset, 54.4 + coffeeBawaOffset);
  wall('neo-hotel-retail',6.12,20.8,56.5,83.2);
  wall('neo-hotel-planter',3.9,16,83.2,87.2);
  wall('neo-hotel-lobby',6.55,20.8,91.2,104.4);
  wall('neo-hotel-ramp-end',11.99,18,87.2,91.2);
  for (const a of [87.2,91.2]) wall('neo-hotel-rail-'+a,2.55,12,a-.08,a+.08);
  return boxes;
}
