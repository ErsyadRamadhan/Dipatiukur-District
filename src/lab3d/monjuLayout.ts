/**
 * Plan of Monumen Perjuangan Rakyat Jawa Barat (MONJU), in the monument's own frame:
 * `e` = metres East, `s` = metres South of the plaza centre (the monument faces South), heights above
 * the surrounding sidewalk datum. Pure data shared by the 3D builder, the ground-height query and the
 * physics colliders; the world transform lives in BandungRoadNetwork.ts.
 *
 * Sources of the dimensions:
 *  - Plaza radius 23.5m and the 9.3m-deep semicircular museum ring behind it: OpenStreetMap footprint
 *    (way 546634847, (c) OpenStreetMap contributors, ODbL).
 *  - Everything standing on the plaza: measured on the six reference photos, scaled from the 44m overall
 *    width of the two wing walls that sit just inside that plaza edge (cross-checked with the 2.1m steel
 *    door in the wing wall). Estimated accuracy about +/-10%.
 *  - Height of the stepped mound (6.0m) is the weakest figure: it is read off one distant photo.
 */
export const MONJU_PLAN = {
  plazaR: 23.5,
  plazaH: 6.0,
  // Axial ceremonial mast in the foreground of the frontal reference. Its
  // height and plinth size are visual estimates, not survey measurements.
  flagpole: { e: 0, s: 0, height: 13.2, baseR: 0.44 },
  /** Stairs fan around the South side up to this half-angle (degrees from South). */
  stairHalfAngleDeg: 100,
  upperStairR: 31.5,
  upperRisers: 21,
  terraceH: 2.4,
  terraceR: 35.0,
  lowerStairR: 40.0,
  lowerRisers: 14,
  apronR: 44.0,
  /** Museum ring wrapped around the North side of the plaza (stepped roof tiers, not walkable). */
  ringOuterR: 33.0,
  ringTiers: [
    { r0: 23.5, r1: 26.5, h: 5.0 },
    { r0: 26.5, r1: 29.5, h: 3.6 },
    { r0: 29.5, r1: 33.0, h: 2.2 },
  ],
  parapetH: 1.1,
  /** Two sweeping wing walls: three nested shells each, low door end near the front, tall end beside the blades. */
  wing: {
    lowAngleDeg: 20,
    lowH: 2.5,
    profilePower: 2.5,
    shells: [
      { rOut: 22.0, rIn: 20.9, tallH: 9.5, tallAngleDeg: 112 },
      { rOut: 20.9, rIn: 19.8, tallH: 8.3, tallAngleDeg: 108 },
      { rOut: 19.8, rIn: 18.7, tallH: 7.1, tallAngleDeg: 104 },
    ],
  },
  /**
   * Bambu-runcing blades of the East group (the West group is the mirror image). `p0` is the tall outer
   * end of the chord, `p1` the low inner end; the convex face bulges towards the plaza.
   */
  blades: [
    { p0: [12.0, -10.8], p1: [7.65, -14.25], bulge: 1.9, peakH: 19.4, lowH: 15.7 },
    { p0: [15.6, -11.25], p1: [12.4, -14.55], bulge: 1.45, peakH: 17.9, lowH: 15.6 },
    { p0: [17.95, -9.07], p1: [16.05, -12.13], bulge: 1.05, peakH: 15.8, lowH: 14.5 },
  ],
  /** Garuda wall at the back (North) of the plaza. */
  wall: {
    pierHalfW: 4.6,
    pierFrontS: -15.2,
    pierBackS: -17.0,
    pierH: 13.1,
    pleatH: 12.3,
    halfW: 7.6,
    backS: -19.4,
    archSpringH: 12.3,
    archCrownH: 15.4,
    archTiers: 5,
    garudaCenterH: 9.5,
    garudaSpan: 4.3,
  },
} as const;

const P = MONJU_PLAN;
const DEG = Math.PI / 180;

/** Height of a wing shell at `angleDeg` from South (rises fast from the door end, then flattens). */
export function monjuWingHeight(shellIndex: number, angleDeg: number): number {
  const shell = P.wing.shells[shellIndex];
  const t = Math.min(1, Math.max(0, (angleDeg - P.wing.lowAngleDeg) / (shell.tallAngleDeg - P.wing.lowAngleDeg)));
  return P.wing.lowH + (shell.tallH - P.wing.lowH) * (1 - Math.pow(1 - t, P.wing.profilePower));
}

/**
 * Walkable ground height above the sidewalk datum at monument-frame point (e, s).
 * Plaza on top, two stair flights with a terrace around the South 200 degrees, flat everywhere else.
 */
export function monjuLocalGroundOffset(e: number, s: number): number {
  const r = Math.hypot(e, s);
  if (r >= P.lowerStairR) return 0;
  if (r <= P.plazaR) return P.plazaH;
  const phi = Math.abs(Math.atan2(e, s)) / DEG;
  // The northern museum ring is a blocking structure, not a floor.
  // Using its visual roof tiers as ground creates abrupt multi-metre climbs
  // when a player brushes the ring. Keep the surrounding ground level;
  // the existing ring colliders stop the player horizontally.
  if (phi > P.stairHalfAngleDeg) return 0;
  if (r <= P.upperStairR) {
    return P.plazaH + ((P.terraceH - P.plazaH) * (r - P.plazaR)) / (P.upperStairR - P.plazaR);
  }
  if (r <= P.terraceR) return P.terraceH;
  return P.terraceH * (1 - (r - P.terraceR) / (P.lowerStairR - P.terraceR));
}

export interface MonjuColliderSquare {
  id: string;
  e: number;
  s: number;
  half: number;
}

/**
 * Solid parts as small squares in the monument frame (the physics only knows axis-aligned boxes and the
 * monument is turned ~20 degrees to the world axes, so curved walls are covered by overlapping squares).
 */
export const MONJU_COLLIDER_SQUARES: readonly MonjuColliderSquare[] = (() => {
  const out: MonjuColliderSquare[] = [];
  const polar = (r: number, deg: number): [number, number] => [r * Math.sin(deg * DEG), r * Math.cos(deg * DEG)];
  const arcRow = (id: string, r: number, deg0: number, deg1: number, half: number, spacing: number) => {
    const n = Math.max(1, Math.ceil((Math.abs(deg1 - deg0) * DEG * r) / spacing));
    for (let i = 0; i <= n; i += 1) {
      const [e, s] = polar(r, deg0 + ((deg1 - deg0) * i) / n);
      out.push({ id: `${id}-${i}`, e, s, half });
    }
  };

  for (const side of [1, -1] as const) {
    const tag = side === 1 ? 'east' : 'west';
    // Wing walls (3.3m thick from r = 18.7 to 22.0)
    const wingMidR = (P.wing.shells[0].rOut + P.wing.shells[2].rIn) / 2;
    arcRow(`wing-${tag}`, wingMidR, side * P.wing.lowAngleDeg, side * P.wing.shells[0].tallAngleDeg, 1.5, 1.3);
    // Blades: three squares along each chord, pushed half the bulge towards the convex face
    P.blades.forEach((b, bi) => {
      const dx = b.p1[0] - b.p0[0];
      const dz = b.p1[1] - b.p0[1];
      const len = Math.hypot(dx, dz);
      let nx = -dz / len;
      let nz = dx / len;
      const midE = (b.p0[0] + b.p1[0]) / 2;
      const midS = (b.p0[1] + b.p1[1]) / 2;
      if (nx * -midE + nz * -midS < 0) {
        nx = -nx;
        nz = -nz;
      }
      for (let i = 0; i < 3; i += 1) {
        const t = 0.2 + i * 0.3;
        out.push({
          id: `blade-${tag}-${bi}-${i}`,
          e: side * (b.p0[0] + dx * t + nx * b.bulge * 0.35),
          s: b.p0[1] + dz * t + nz * b.bulge * 0.35,
          half: Math.max(0.75, len * 0.17),
        });
      }
    });
    // Stair cheek walls between the stairs and the museum ring / garden (r = 33 .. 40)
    for (let i = 0; i < 7; i += 1) {
      const [e, s] = polar(33.4 + i * 1.1, side * P.stairHalfAngleDeg);
      out.push({ id: `cheek-${tag}-${i}`, e, s, half: 0.65 });
    }
  }

  // Garuda wall with its pleats and arch crown
  for (let i = -3; i <= 3; i += 1) {
    out.push({ id: `garuda-wall-${i + 3}`, e: i * 2.3, s: (P.wall.pierFrontS + P.wall.backS) / 2, half: 2.15 });
  }
  // Footprint of the freestanding flagpole at the centre of the level plaza.
  out.push({ id: 'flagpole-plinth', e: P.flagpole.e, s: P.flagpole.s, half: P.flagpole.baseR });
  // Stand of the steel stay in front of the emblem
  out.push({ id: 'garuda-stay-stand', e: 0.35, s: -12.4, half: 0.5 });

  // Museum ring around the North side: parapet row at the plaza edge + two rows filling the roof tiers
  const ringFrom = P.stairHalfAngleDeg;
  const ringTo = 360 - P.stairHalfAngleDeg;
  arcRow('ring-parapet', P.plazaR + 0.75, ringFrom, ringTo, 0.85, 1.15);
  arcRow('ring-mid', 27.4, ringFrom, ringTo, 2.2, 2.6);
  arcRow('ring-outer', 31.0, ringFrom, ringTo, 2.1, 2.5);
  return out;
})();
