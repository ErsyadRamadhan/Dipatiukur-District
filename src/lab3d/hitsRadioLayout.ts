// World coordinates shared by the station, the parking entrance and foot travel.
export const HITS = {
  apron: -25.1, corner: -22.8, east: -16.8,
  start: 34.6, side: 36.9, tileEdge: 37.84, end: 40.4,
  noticeX: -25.83, noticeZ: 38.89, noticeY: 2.65,
  guardCorner: -9.6, guardStart: 33.5,
  trees: [[-25.28,35.32,.73],[-23.24,39.67,.62],[-18.94,39.68,.59],
    [-13.05,39.48,.68]] as const,
} as const;

// Ease into and out of a constant grade. Use the same short chords in
// the ground query and the mesh so wheels and feet follow the triangles.
export const GRADE_STEPS = 20;
const heights = Array.from({length: GRADE_STEPS + 1}, (_, i) => {
  const t = i / GRADE_STEPS;
  return t < .2 ? t*t / .32 : t > .8 ? 1 - (1-t)*(1-t) / .32 : (t-.1) / .8;
});

export function grade(t: number) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const s = t * GRADE_STEPS, i = Math.floor(s);
  return heights[i] + (heights[i+1] - heights[i]) * (s-i);
}

export function hitsPassageY(x: number, z: number, sidewalkY: number) {
  const h = HITS;
  if (x < h.apron || x > h.guardCorner || z < h.guardStart || z > h.end) return;
  if (x < h.east) {
    // Both benches, the tiled arcade and the approach to DU share one datum.
    if (z >= h.side || (x <= h.corner && z >= h.start)) return sidewalkY;
    return;
  }
  // Only behind the end of the station do we join the lower security yard.
  const along = (h.guardCorner - x) / (h.guardCorner - h.east);
  const across = (z - h.guardStart) / (h.side - h.guardStart);
  return sidewalkY * grade(Math.min(along, across));
}
