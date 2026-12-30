// World coordinates shared by the station mesh, the parking lot and foot travel.
export const HITS = {
  apron: -25.1, corner: -22.8, landing: -19.45, east: -16.8,
  start: 34.6, side: 36.9, tileEdge: 37.84, end: 40.08,
  noticeX: -25.83, noticeZ: 38.89, noticeY: 2.65,
  drivewayEnd: 44.4, guardCorner: -12.65,
  trees: [[-25.28,35.32,.73],[-23.24,39.67,.62],[-18.94,39.68,.59],
    [-13.05,39.48,.68]] as const,
} as const;

export function hitsPassageY(x:number,z:number,streetY:number) {
  const h = HITS;
  if (x < h.apron || x > h.east || z < h.start || z > h.end ||
      (x > h.corner && z < h.side)) return;
  // Two planar slopes meet diagonally at the porch. The flat landing is
  // outside the sticker window, then the paving descends to the guard post.
  const landingY = .64;
  const drop = Math.min(1, (x-h.apron)/(h.corner-h.apron), (z-h.start)/(h.side-h.start));
  return x > h.landing ? landingY*(h.east-x)/(h.east-h.landing) :
    streetY+(landingY-streetY)*drop;
}
