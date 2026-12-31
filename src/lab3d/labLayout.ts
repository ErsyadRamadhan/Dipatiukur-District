import { TOMORO_INDOMARET_SEAM_Z, TOMORO_NORTH_EDGE_Z, TOMORO_SHIFT_Z } from './tomoroFrontage';
import { JACKAL, jackalSurface } from './jackalLayout';
import kamdagPlan from './kamdagPlan.json';
import { HITS, grade, hitsPassageY } from './hitsRadioLayout';
import { onDagoForecourt, sekeloaSpbuSurfaceY } from './fuelStations';
import { ithbStepHeight } from './ithbFrontage';
import { WORKSTATION_IDS, type WorkstationId } from '../store/workstationRegistry';
import {
  getDagoGroundOffset,
  getMonjuGroundOffset,
  isOnMonjuMound,
  queryBandungCollidersNear,
  queryBandungRoadSurface,
  SIMPANG_DAGO_MCD_ACCESS,
} from './BandungRoadNetwork';
import { getBandungElevationDeltaY } from './bandungElevationProfile';
import { isOnAkhbarGadaiLot } from './akhbarToGadaiLayout';
import {
  KOST_NSP_BED_POSES_SX,
  KOST_NSP_L2_COLLIDERS_SX,
  KOST_NSP_L3_COLLIDERS_SX,
  KOST_NSP_PLAN,
  KOST_NSP_ROOMS,
  KOST_NSP_SPAWN_SX,
  KOST_NSP_STAIR_COLLIDERS_SX,
  getKostNspGroundY,
  isInKostNspFootprintSx,
  selectKostRoomIndexForPlayer,
} from './kostNspLayout';

export const ROOM_WIDTH = 10.4; // X: -5.20 .. +5.20 (4 desk columns with 3 wider walkways; 0 walkway on outer left/right walls)
export const ROOM_DEPTH = 14.8; // Z: -7.40 .. +7.40
export const ROOM_HEIGHT = 3.2;

// Real-life scale for the 1.60-1.70 m avatars: eye line ~1.58 m, shoulder half-width ~0.24 m (was 1.66 / 0.30,
// i.e. a ~1.78 m person with a 0.6 m wide body that scraped 0.9 m door frames).
export const PLAYER_EYE_HEIGHT = 1.58;
export const PLAYER_RADIUS = 0.24;

// Two-level UNIKOM campus outdoor elevation matching the top-down courtyard floor plan:
// Lower LUAR LAB (Lab, Lorong, Old Kelas, Gedung Hits Radio, Pos Satpam, 3 triangle trees, Tembok East bike row, lower bike strip) at y = 0,
// connected by the East Tanjakan ramp along Tembok to the upper parking lot and classrooms.
export const COURTYARD_SOUTH_OFFSET = 7.0;
export const COURTYARD_RAMP_AND_CLASS_SHIFT_Z = 3.2;
export const KAMPUS_DAGO_FRONT_SHIFT_Z = 2.0;
export const DIPATI_UKUR_SHIFT_X = -3.0;
// The second north tree lines up with Richeese's pier beside the side entrance.
export const RADEN_PATAH_TREES = [
  { north: -22, south: -22 },
  { north: -8.1, south: -12 },
  { north: -2, south: -2 },
  { north: 8, south: 8 },
  { north: 18, south: 18 },
] as const;
/** Shared UNIKOM Smart Building B1 Underground Basement Parking coordinates (sx = worldX - DIPATI_UKUR_SHIFT_X). */
// Real-life B1 clear height measured from reference photos (Honda Brio 1.49m, Toyota Rush 1.70m, people ~1.68m):
// ~4.30m floor-to-slab with ~0.75m deep beams (≈3.55m clear under beams). Slab soffit stays at SW_Y + 0.36.
export const UNIKOM_BASEMENT_FLOOR_OFFSET = -3.94;
export const UNIKOM_BASEMENT_CEIL_OFFSET = 0.36;
/**
 * Level of the exterior ramp bottoms (South IN landing & North OUT canopy entry). The exterior ramps keep their
 * original 2.65m descent; the remaining 1.29m down to the B1 floor happens INSIDE the building (as in real life,
 * where the grooved ramp keeps descending beside the rock lightwell).
 */
export const UNIKOM_BASEMENT_RAMP_LANDING_OFFSET = -2.65;
/** Interior South IN ramp: descends North from the landing (topZ) beside the lightwell down to the B1 floor (bottomZ). */
export const UNIKOM_BASEMENT_SOUTH_INNER_RAMP = {
  minSx: -65.95,
  maxSx: -58.6,
  topZ: -66.2,
  bottomZ: -74.0,
} as const;
/** Interior North OUT tunnel: rises East from the B1 floor (bottomSx, past the exit gate) to the landing level (topSx). */
export const UNIKOM_BASEMENT_NORTH_INNER_RAMP = {
  bottomSx: -68.0,
  topSx: -58.0,
} as const;

/** Offset from SW_Y of the interior South IN ramp surface at world z (clamped to landing / B1 floor). */
export function getUnikomSouthInnerRampOffset(z: number): number {
  const r = UNIKOM_BASEMENT_SOUTH_INNER_RAMP;
  const t = Math.max(0, Math.min(1, (r.topZ - z) / (r.topZ - r.bottomZ)));
  return (
    UNIKOM_BASEMENT_RAMP_LANDING_OFFSET +
    t * (UNIKOM_BASEMENT_FLOOR_OFFSET - UNIKOM_BASEMENT_RAMP_LANDING_OFFSET)
  );
}

/** Offset from SW_Y of the interior North OUT tunnel floor at street-space sx (clamped to B1 floor / landing). */
export function getUnikomNorthInnerRampOffset(sx: number): number {
  const r = UNIKOM_BASEMENT_NORTH_INNER_RAMP;
  const t = Math.max(0, Math.min(1, (r.topSx - sx) / (r.topSx - r.bottomSx)));
  return (
    UNIKOM_BASEMENT_RAMP_LANDING_OFFSET +
    t * (UNIKOM_BASEMENT_FLOOR_OFFSET - UNIKOM_BASEMENT_RAMP_LANDING_OFFSET)
  );
}
export const UNIKOM_BASEMENT_MIN_SX = -86.0;
export const UNIKOM_BASEMENT_MAX_SX = -58.6;
export const UNIKOM_BASEMENT_MIN_Z = -118.8;
export const UNIKOM_BASEMENT_MAX_Z = -64.4;
export const UNIKOM_BASEMENT_STAIR_BOUNDS = {
  minSx: -85.7,
  midLandingMaxSx: -84.0,
  maxSx: -79.8,
  topLandingMaxSx: -78.2,
  lowerMinZ: -115.0,
  lowerMaxZ: -112.4,
  upperMinZ: -118.6,
  upperMaxZ: -115.8,
  // Mid-landing exactly halfway (2 x 12 risers of 16.4cm over 35cm treads)
  midOffsetY: -1.97,
} as const;
/** Depth of B1's primary ceiling beams below the slab soffit (camera / clearance reference). */
export const UNIKOM_BASEMENT_MAIN_BEAM_DEPTH = 0.75;
/**
 * B1 floor plan (user's hand-drawn "denah basement"), in street space (sx = worldX - DIPATI_UKUR_SHIFT_X).
 * Plan top = West (canteen side), plan left = South (entry), plan right = North (exit).
 * Single source of truth for the 3D build, colliders, and any map/minimap labelling.
 */
export const UNIKOM_BASEMENT_PLAN = {
  /** LIFT 4 & LIFT 5 core on the West wall, South of the canteen (doors face East into the hall) */
  liftLobby: { minSx: -86.0, maxSx: -82.4, minZ: -83.1, maxZ: -73.5 },
  /** UNIKOM canteen room BEYOND the hall's West wall; doorway in the wall between doorMinZ..doorMaxZ */
  canteen: { minSx: -94.0, maxSx: -86.0, minZ: -118.6, maxZ: -83.3, doorMinZ: -92.55, doorMaxZ: -86.95 },
  /** South-wall core between the Miracle steps and the entry ramp: single lift (West part) + room (East part) */
  southCore: { minSx: -75.5, maxSx: -69.6, minZ: -68.4, maxZ: -64.4, splitSx: -72.6 },
  /** Single lift core beside the exit */
  northLift: { minSx: -74.7, maxSx: -71.9, minZ: -112.0, maxZ: -108.2 },
  /** Free-standing wall block ("tembok") in the pedestrian zone in front of the canteen */
  wallBlock: { minSx: -82.35, maxSx: -81.05, minZ: -99.05, maxZ: -97.75 },
  /** Rope-and-cone line separating the pedestrian zone (West) from the vehicle area */
  ropeLine: { sx: -78.6, minZ: -112.4, maxZ: -78.1 },
  /** Two-lane boom gate at the South end of the rope line (lanes run East-West) */
  laneGate: { boomSx: -77.9, eastSx: -74.8, minZ: -84.9, maxZ: -78.1 },
  /** Marked two-way central cross-aisle (arrow East in the South lane, arrow West in the North lane) */
  centralLanes: { minSx: -77.4, maxSx: -63.6, minZ: -95.9, maxZ: -86.1, midZ: -91.0 },
  /** Entry boom gate across the entry lane, with a ticket machine on each side */
  entryGate: { z: -80.3, westSx: -67.05, eastSx: -63.55 },
  /** One-way driving lanes: entry lane along the East side, exit lane along the West side */
  eastLaneSx: -65.3,
  westLaneSx: -76.2,
  /** Car parking row nose-in against the East wall */
  parkingRow: { sx: -61.15, halfLen: 2.2, zs: [-83.1, -85.8, -88.5, -91.2, -93.9, -96.6, -99.3, -102.0, -104.7, -107.4] },
} as const;
/** Shared Gedung Miracle Underpass Tunnel, Open-Air Inner Courtyard & Curved Mossy Stepped Ramp bounds (sx = worldX - DIPATI_UKUR_SHIFT_X). */
export const MIRACLE_COURTYARD_FLOOR_OFFSET = -1.75;
export const MIRACLE_UNDERPASS_BOUNDS = {
  minSx: -74.4,
  maxSx: -60.15,
  minZ: -61.1,
  maxZ: -56.2,
} as const;
export const MIRACLE_COURTYARD_BOUNDS = {
  minSx: -86.0,
  maxSx: -73.8,
  minZ: -63.8,
  maxZ: -47.2,
} as const;
export const MIRACLE_MOSSY_RAMP_BOUNDS = {
  minSx: -79.4,
  maxSx: -75.8,
  minZ: -64.4,
  maxZ: -60.4,
} as const;
export const COURTYARD_PARKING_EXTRA_DEPTH = 17.0 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z;
export const COURTYARD_EAST_BUILDING_OFFSET = 2.6;
export const COURTYARD_EAST_WING_Z_OFFSET = 15.0 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z;
// Historic road datum shared by DU and the rest of the city. Only Kamdag rises above it.
export const COURTYARD_UPPER_Y = 1.18;
export const KAMDAG = {
  road: -32.1 + DIPATI_UKUR_SHIFT_X, sidewalk: -29.8 + DIPATI_UKUR_SHIFT_X,
  foot: -29.05 + DIPATI_UKUR_SHIFT_X, crest: HITS.apron, rise: .64,
  gateNorth: 42 + KAMPUS_DAGO_FRONT_SHIFT_Z, gateSouth: 49.2 + KAMPUS_DAGO_FRONT_SHIFT_Z,
  shelter: 52.8 + KAMPUS_DAGO_FRONT_SHIFT_Z, end: 57.5 + KAMPUS_DAGO_FRONT_SHIFT_Z,
  deckEnd: 40.2 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH,
} as const;
// Leave the HITS walkway and the entire curb cut clear of tree beds.
export const KAMDAG_PLANTER_Z = [KAMDAG.gateNorth - 3.1, KAMDAG.gateSouth + 1.75, KAMDAG.end - .7];
export const COURTYARD_PARKING_Y = COURTYARD_UPPER_Y + .08 + KAMDAG.rise;

export function kamdagDrivewayY(x: number, sidewalkY = COURTYARD_UPPER_Y + .08) {
  return sidewalkY + KAMDAG.rise * grade((x - KAMDAG.foot) / (KAMDAG.crest - KAMDAG.foot));
}
/** Lab room & front veranda floor sits 500mm (0.50m) lower than the outer lower courtyard (y = 0). */
export const LAB_FLOOR_Y = -0.5;
export const LAB_VERANDA_BOUNDS = {
  minX: -7.6,
  maxX: 10.2,
  minZ: ROOM_DEPTH / 2,
  maxZ: 10.6,
} as const;
/** 3-step concrete staircase at the West-left corner (facing Lab from courtyard) climbing 500mm (-0.50m -> 0.0m). */
export const LAB_VERANDA_STAIR_BOUNDS = {
  minX: -6.55,
  maxX: -4.55,
  minZ: 9.64,
  maxZ: 10.6,
} as const;
export const COURTYARD_RESTROOM_TERRACE_Y = COURTYARD_PARKING_Y + 0.16;
export const COURTYARD_L2_FLOOR_Y = COURTYARD_PARKING_Y + 3.79;
export const COURTYARD_BLUE_STAIR_BOUNDS = {
  minX: 18.8 + COURTYARD_EAST_BUILDING_OFFSET, // 21.40 (bottom stair mouth on terrace)
  maxX: 21.55 + COURTYARD_EAST_BUILDING_OFFSET, // 24.15 (top step onto L2 skybridge)
  minZ: 22.9 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, // 46.10
  maxZ: 24.8 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, // 48.00
} as const;
export const COURTYARD_L2_WALK_BOUNDS = {
  skybridgeMinX: 23.45,
  skybridgeMaxX: 27.6,
  skybridgeMinZ: 44.4 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
  skybridgeMaxZ: 51.5 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
  leftWingMinX: 24.4,
  leftWingMaxX: 36.0,
  leftWingMinZ: 33.6 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
  leftWingMaxZ: 44.4 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
  rightWingMinX: 24.2,
  rightWingMaxX: 45.2,
  rightWingMinZ: 51.5 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
  rightWingMaxZ: 62.6 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
} as const;
export const COURTYARD_EAST_RAMP_MIN_X = 15.8;
export const COURTYARD_EAST_RAMP_MAX_X = 20.4;
export const COURTYARD_SOUTH_RAMP_MIN_Z =
  23.4 + COURTYARD_SOUTH_OFFSET + COURTYARD_RAMP_AND_CLASS_SHIFT_Z;
export const COURTYARD_SOUTH_RAMP_MAX_Z =
  26.6 + COURTYARD_SOUTH_OFFSET + COURTYARD_RAMP_AND_CLASS_SHIFT_Z;
// Extend the east ramp into the empty aisle to preserve the original 1:5 grade.
export const COURTYARD_EAST_RAMP_MIN_Z = COURTYARD_SOUTH_RAMP_MAX_Z - 5 * COURTYARD_PARKING_Y;
export const COURTYARD_PARKING_LEDGE_Z = HITS.end;
export const COURTYARD_PARKING_LEDGE_SHIFT_Z = COURTYARD_PARKING_LEDGE_Z - COURTYARD_SOUTH_RAMP_MAX_Z;
export const COURTYARD_SATPAM_LANE_MAX_X = HITS.guardCorner;

export interface CourtyardWcStallSpec {
  index: 0 | 1 | 2 | 3;
  label: string;
  gender: 'MALE' | 'FEMALE';
  toiletStyle: 'SIT' | 'SQUAT';
  doorX: number;
  doorZ: number;
  doorHalfWidth: number;
  minZ: number;
  maxZ: number;
  interiorMinX: number;
  interiorMaxX: number;
}

export const COURTYARD_WC_STALLS: readonly CourtyardWcStallSpec[] = [
  {
    index: 0,
    label: 'WC Pria 1',
    gender: 'MALE',
    toiletStyle: 'SIT',
    doorX: 20.18 + COURTYARD_EAST_BUILDING_OFFSET,
    doorZ: 30.85 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET,
    doorHalfWidth: 0.45,
    minZ: 30.22 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET,
    maxZ: 31.46 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET,
    interiorMinX: 20.22 + COURTYARD_EAST_BUILDING_OFFSET,
    interiorMaxX: 22.85 + COURTYARD_EAST_BUILDING_OFFSET,
  },
  {
    index: 1,
    label: 'WC Pria 2',
    gender: 'MALE',
    toiletStyle: 'SQUAT',
    doorX: 20.18 + COURTYARD_EAST_BUILDING_OFFSET,
    doorZ: 32.15 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET,
    doorHalfWidth: 0.45,
    minZ: 31.54 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET,
    maxZ: 33.16 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET,
    interiorMinX: 20.22 + COURTYARD_EAST_BUILDING_OFFSET,
    interiorMaxX: 22.85 + COURTYARD_EAST_BUILDING_OFFSET,
  },
  {
    index: 2,
    label: 'WC Wanita 1',
    gender: 'FEMALE',
    toiletStyle: 'SIT',
    doorX: 20.18 + COURTYARD_EAST_BUILDING_OFFSET,
    doorZ: 34.25 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET,
    doorHalfWidth: 0.45,
    minZ: 33.24 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET,
    maxZ: 34.86 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET,
    interiorMinX: 20.22 + COURTYARD_EAST_BUILDING_OFFSET,
    interiorMaxX: 22.85 + COURTYARD_EAST_BUILDING_OFFSET,
  },
  {
    index: 3,
    label: 'WC Wanita 2',
    gender: 'FEMALE',
    toiletStyle: 'SQUAT',
    doorX: 20.18 + COURTYARD_EAST_BUILDING_OFFSET,
    doorZ: 35.55 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET,
    doorHalfWidth: 0.45,
    minZ: 34.94 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET,
    maxZ: 36.18 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET,
    interiorMinX: 20.22 + COURTYARD_EAST_BUILDING_OFFSET,
    interiorMaxX: 22.85 + COURTYARD_EAST_BUILDING_OFFSET,
  },
];

/**
 * Returns true strictly when the player is physically inside the UNIKOM Lab classroom walls.
 */
export function isInsideLabRoom(x: number, z: number): boolean {
  return (
    Math.abs(x) <= ROOM_WIDTH / 2 + 0.05 &&
    z >= -ROOM_DEPTH / 2 - 0.05 &&
    z <= ROOM_DEPTH / 2 + 0.05
  );
}

/**
 * Returns true if (x, z) lies inside the climbable blue staircase linking L1 terrace to L2 skybridge.
 */
export function isOnCourtyardBlueStairs(x: number, z: number): boolean {
  return (
    x >= COURTYARD_BLUE_STAIR_BOUNDS.minX - 0.15 &&
    x <= COURTYARD_BLUE_STAIR_BOUNDS.maxX + 0.15 &&
    z >= COURTYARD_BLUE_STAIR_BOUNDS.minZ - 0.08 &&
    z <= COURTYARD_BLUE_STAIR_BOUNDS.maxZ + 0.08
  );
}

/**
 * Returns true if (x, z) lies on the L2 skybridge deck, Left Wing (Left TERAS + KELAS 201/202),
 * or Right Wing (Right TERAS + WC L2 + KELAS 203/204).
 */
export function isOnCourtyardL2Footprint(x: number, z: number): boolean {
  const onSkybridge =
    x >= COURTYARD_L2_WALK_BOUNDS.skybridgeMinX - 0.1 &&
    x <= COURTYARD_L2_WALK_BOUNDS.skybridgeMaxX + 0.1 &&
    z >= COURTYARD_L2_WALK_BOUNDS.skybridgeMinZ - 0.1 &&
    z <= COURTYARD_L2_WALK_BOUNDS.skybridgeMaxZ + 0.1;
  const inLeftWing =
    x >= COURTYARD_L2_WALK_BOUNDS.leftWingMinX - 0.1 &&
    x <= COURTYARD_L2_WALK_BOUNDS.leftWingMaxX + 0.1 &&
    z >= COURTYARD_L2_WALK_BOUNDS.leftWingMinZ - 0.1 &&
    z <= COURTYARD_L2_WALK_BOUNDS.leftWingMaxZ + 0.1;
  const inRightWing =
    x >= COURTYARD_L2_WALK_BOUNDS.rightWingMinX - 0.1 &&
    x <= COURTYARD_L2_WALK_BOUNDS.rightWingMaxX + 0.1 &&
    z >= COURTYARD_L2_WALK_BOUNDS.rightWingMinZ - 0.1 &&
    z <= COURTYARD_L2_WALK_BOUNDS.rightWingMaxZ + 0.1;
  return onSkybridge || inLeftWing || inRightWing;
}

/**
 * Returns the continuous ground elevation Y at any world (x, z) coordinate inside the Lab or UNIKOM courtyard.
 * Pass optional currentGroundY to resolve multi-level blue staircase & Pasca Sarjana L2 skybridge/classroom.
 */
export function getCourtyardGroundY(x: number, z: number, currentGroundY = 0): number {
  // The Kamdag paving crosses the old courtyard boundary before reaching
  // the level Juanda forecourt. Match the grade exported by Blender.
  const apron = kamdagPlan.apron;
  if (x >= apron.start && x <= apron.end && z >= apron.minZ && z <= apron.maxZ) {
    return COURTYARD_RESTROOM_TERRACE_Y - apron.drop * (apron.end - x) / (apron.end - apron.start);
  }
  const ramp = kamdagPlan.ramp;
  if (x >= ramp.start && x <= ramp.end && z >= ramp.minZ && z <= ramp.maxZ) {
    return COURTYARD_RESTROOM_TERRACE_Y - ramp.drop * (x - ramp.start) / (ramp.end - ramp.start);
  }
  if (z >= -89.4 && z <= -63.8 && x >= -29.6 + DIPATI_UKUR_SHIFT_X && x <= -8.2 + DIPATI_UKUR_SHIFT_X)
    return COURTYARD_UPPER_Y + .08;
  if (z >= JACKAL.exit.street && z <= JACKAL.entry.right) {
    const ramp = jackalSurface(x - DIPATI_UKUR_SHIFT_X, z);
    if (ramp !== undefined) return COURTYARD_UPPER_Y + 0.08 + ramp;
  }
  // Expanded real-life Bandung Dago–Dipati Ukur city road network outside the existing Kampus Dago & UNIKOM corridor
  const outsideExistingCorridor =
    z < -282.0 ||
    z > 86.0 + KAMPUS_DAGO_FRONT_SHIFT_Z ||
    x > 47.0 ||
    x < -96.0 ||
    (x > -29.6 + DIPATI_UKUR_SHIFT_X &&
      z < -27.0 &&
      !(z >= -161.4 && z <= -113.0 && x <= 19.2) &&
      !(z >= -71.8 && z <= -59.0 && x <= -11.5 + DIPATI_UKUR_SHIFT_X));
  if (outsideExistingCorridor) {
    const elevDelta = getBandungElevationDeltaY(x, z);
    if (onDagoForecourt(x, z)) return COURTYARD_UPPER_Y + 0.08 + elevDelta;
    const sekeloaSpbuY = sekeloaSpbuSurfaceY(x, z, COURTYARD_UPPER_Y, COURTYARD_UPPER_Y + 0.08);
    if (sekeloaSpbuY != null) return sekeloaSpbuY + elevDelta;
    const access = SIMPANG_DAGO_MCD_ACCESS;
    if (x >= access.minX && x <= access.maxX && z >= access.minZ && z <= access.maxZ) {
      return COURTYARD_UPPER_Y + elevDelta + access.surfaceOffset;
    }
    const roadSurf = queryBandungRoadSurface(x, z);
    if (roadSurf.onRoad) return COURTYARD_UPPER_Y + elevDelta;
    // Monumen Perjuangan: stepped mound with two stair flights up to the 6m plaza
    return COURTYARD_UPPER_Y + 0.08 + elevDelta + ithbStepHeight(x, z) +
      getMonjuGroundOffset(x, z) + getDagoGroundOffset(x, z);
  }

  // The driveway crosses the gap in the DU curb, levels out on the sidewalk,
  // then rises to the parking deck. The HITS walk and ticket booth stay level.
  if (z >= HITS.start && z <= KAMDAG.end && x >= KAMDAG.road && x <= KAMDAG.crest) {
    if (x < KAMDAG.sidewalk) {
      if (z >= KAMDAG.gateNorth && z <= KAMDAG.gateSouth)
        return COURTYARD_UPPER_Y + .08 * (x - KAMDAG.road) / (KAMDAG.sidewalk - KAMDAG.road);
      return COURTYARD_UPPER_Y + .08;
    }
    return z >= COURTYARD_PARKING_LEDGE_Z && z < KAMDAG.shelter
      ? kamdagDrivewayY(x) : COURTYARD_UPPER_Y + .08;
  }

  // Expanded Bandung real-life straight street corridor: Kampus Dago UNIKOM -> RIGHT (-Z) down Jl. Dipati Ukur -> Gedung UNIKOM (Miracle + Smart Building)
  // Checked before ROOM_DEPTH cutoff because Jl. Dipati Ukur extends North to z = -116 past the Lab North wall.
  if (x <= -29.6 + DIPATI_UKUR_SHIFT_X) {
    const sx = x - DIPATI_UKUR_SHIFT_X;
    const swY = COURTYARD_UPPER_Y + 0.08;
    const bmFloorY = swY + UNIKOM_BASEMENT_FLOOR_OFFSET;
    // B1 Walkable Two-Tone Tiled Switchback Staircase (lower flight -> West mid-landing -> upper flight -> Ground Lobby landing)
    if (
      sx >= UNIKOM_BASEMENT_STAIR_BOUNDS.minSx - 0.15 &&
      sx <= UNIKOM_BASEMENT_STAIR_BOUNDS.maxSx + 0.2 &&
      z >= UNIKOM_BASEMENT_STAIR_BOUNDS.upperMinZ - 0.1 &&
      z <= UNIKOM_BASEMENT_STAIR_BOUNDS.lowerMaxZ + 0.1 &&
      currentGroundY < COURTYARD_UPPER_Y + 0.25
    ) {
      if (sx <= UNIKOM_BASEMENT_STAIR_BOUNDS.midLandingMaxSx) {
        return swY + UNIKOM_BASEMENT_STAIR_BOUNDS.midOffsetY;
      }
      if (z >= UNIKOM_BASEMENT_STAIR_BOUNDS.lowerMinZ) {
        const t = Math.max(
          0,
          Math.min(
            1,
            (UNIKOM_BASEMENT_STAIR_BOUNDS.maxSx - sx) /
              (UNIKOM_BASEMENT_STAIR_BOUNDS.maxSx - UNIKOM_BASEMENT_STAIR_BOUNDS.midLandingMaxSx)
          )
        );
        return bmFloorY + t * (UNIKOM_BASEMENT_STAIR_BOUNDS.midOffsetY - UNIKOM_BASEMENT_FLOOR_OFFSET);
      }
      if (z <= UNIKOM_BASEMENT_STAIR_BOUNDS.upperMaxZ) {
        const t = Math.max(
          0,
          Math.min(
            1,
            (sx - UNIKOM_BASEMENT_STAIR_BOUNDS.midLandingMaxSx) /
              (UNIKOM_BASEMENT_STAIR_BOUNDS.maxSx - UNIKOM_BASEMENT_STAIR_BOUNDS.midLandingMaxSx)
          )
        );
        return (
          swY +
          UNIKOM_BASEMENT_STAIR_BOUNDS.midOffsetY +
          t * (0 - UNIKOM_BASEMENT_STAIR_BOUNDS.midOffsetY)
        );
      }
    }
    // Curved Mossy Stepped Concrete Ramp connecting Miracle Inner Courtyard (SW_Y - 1.75) down into Smart Building B1 (SW_Y - 2.65)
    if (
      sx >= MIRACLE_MOSSY_RAMP_BOUNDS.minSx &&
      sx <= MIRACLE_MOSSY_RAMP_BOUNDS.maxSx &&
      z >= MIRACLE_MOSSY_RAMP_BOUNDS.minZ &&
      z <= MIRACLE_MOSSY_RAMP_BOUNDS.maxZ &&
      currentGroundY < COURTYARD_UPPER_Y - 1.25
    ) {
      const tRamp = Math.max(
        0,
        Math.min(
          1,
          (MIRACLE_MOSSY_RAMP_BOUNDS.maxZ - z) /
            (MIRACLE_MOSSY_RAMP_BOUNDS.maxZ - MIRACLE_MOSSY_RAMP_BOUNDS.minZ)
        )
      );
      return (
        swY +
        MIRACLE_COURTYARD_FLOOR_OFFSET +
        tRamp * (UNIKOM_BASEMENT_FLOOR_OFFSET - MIRACLE_COURTYARD_FLOOR_OFFSET)
      );
    }
    // Miracle Underpass Tunnel & Sunlit Open-Air Miracle Inner Courtyard (y = SW_Y - 1.75m)
    const inMiracleUnderpass =
      sx >= MIRACLE_UNDERPASS_BOUNDS.minSx &&
      sx <= MIRACLE_UNDERPASS_BOUNDS.maxSx + 0.15 &&
      z >= MIRACLE_UNDERPASS_BOUNDS.minZ - 0.1 &&
      z <= MIRACLE_UNDERPASS_BOUNDS.maxZ + 0.1;
    const inMiracleCourtyard =
      sx >= MIRACLE_COURTYARD_BOUNDS.minSx &&
      sx <= MIRACLE_COURTYARD_BOUNDS.maxSx &&
      z >= MIRACLE_COURTYARD_BOUNDS.minZ - 0.1 &&
      z <= MIRACLE_COURTYARD_BOUNDS.maxZ + 0.1;
    const atMiracleGateThreshold =
      sx >= -62.0 && sx <= -60.0 && z >= -61.1 && z <= -56.2;
    if (
      ((inMiracleUnderpass || inMiracleCourtyard) &&
        currentGroundY < COURTYARD_UPPER_Y - 1.25) ||
      atMiracleGateThreshold
    ) {
      return swY + MIRACLE_COURTYARD_FLOOR_OFFSET;
    }
    // Deep 3D UNIKOM Smart Building Underground B1 Basement Parking Hall floor (full 27.4m x 54.4m footprint)
    const inBasementHall =
      sx >= UNIKOM_BASEMENT_MIN_SX &&
      sx <= UNIKOM_BASEMENT_MAX_SX &&
      z >= UNIKOM_BASEMENT_MIN_Z &&
      z <= UNIKOM_BASEMENT_MAX_Z;
    const belowGrade = currentGroundY < COURTYARD_UPPER_Y - 1.35;
    // North OUT tunnel lane (curving between its two retaining walls): rises East from the B1 floor at the exit gate
    // (sx = -68) up to the exterior ramp's landing level at the canopy entry (sx = -58)
    if (belowGrade && sx >= -68.0 && sx <= -58.0) {
      const tOutIn = Math.max(0, Math.min(1, (-47.15 - sx) / 20.85));
      const curveTIn = Math.max(0, Math.min(1, (tOutIn - 0.4) / 0.6));
      const curveNorthTIn = Math.max(0, Math.min(1, (tOutIn - 0.52) / 0.48));
      const zOutSouthIn = -116.25 + curveTIn * curveTIn * (3 - 2 * curveTIn) * 3.25;
      const zOutNorthIn = -122.15 + curveNorthTIn * curveNorthTIn * (3 - 2 * curveNorthTIn) * 3.45;
      if (z >= zOutNorthIn && z <= zOutSouthIn) {
        return swY + getUnikomNorthInnerRampOffset(sx);
      }
    }
    // South IN: exterior ramp landing (sx = -66..-59.5 at -2.65m), then the interior grooved ramp descending North
    // beside the rock lightwell (z = -66.2 -> -74.0) down to the B1 floor
    const southInner = UNIKOM_BASEMENT_SOUTH_INNER_RAMP;
    const atSouthRampBottom = sx >= -66.0 && sx <= -59.5 && z > southInner.topZ && z <= -61.45;
    if (atSouthRampBottom) {
      return swY + UNIKOM_BASEMENT_RAMP_LANDING_OFFSET;
    }
    if (
      belowGrade &&
      sx >= southInner.minSx &&
      sx <= southInner.maxSx &&
      z <= southInner.topZ &&
      z >= southInner.bottomZ
    ) {
      return swY + getUnikomSouthInnerRampOffset(z);
    }
    // The hall strip East of the landing's retaining wall (z > -66.2) belongs to the exterior ramp, not the hall floor
    const inLandingStrip = sx >= southInner.minSx && z > southInner.topZ;
    if (inBasementHall && !inLandingStrip && belowGrade) {
      return bmFloorY;
    }
    // UNIKOM canteen room beyond the hall's West wall (same floor level as B1)
    const canteenPlan = UNIKOM_BASEMENT_PLAN.canteen;
    if (
      belowGrade &&
      sx >= canteenPlan.minSx - 0.3 &&
      sx < UNIKOM_BASEMENT_MIN_SX &&
      z >= canteenPlan.minZ - 0.3 &&
      z <= canteenPlan.maxZ + 0.2
    ) {
      return bmFloorY;
    }
    // Curved 2-tone stone/concrete retaining wall centerline separating widened Ramp #1 (South) and wide Ramp #2 (North)
    const uDiv = Math.max(0, Math.min(1, (-47.6 - sx) / 11.9));
    const zDivider =
      (1 - uDiv) * (1 - uDiv) * -59.6 + 2 * (1 - uDiv) * uDiv * -60.55 + uDiv * uDiv * -61.45;
    // Ramp #1: Widened walkable Miracle right-side descending concrete basement ramp to recessed silver wrought-iron double gate (-1.75m)
    if (sx >= -60.4 && sx <= -47.2 && z > zDivider && z <= -56.0) {
      const t = Math.max(0, Math.min(1, (-47.2 - sx) / 12.95));
      return swY - t * 1.75;
    }
    // Ramp #2: Walkable wide curved grooved concrete basement vehicle ramp funneling (-59.60..-66.55 -> -61.45..-66.20) down -2.65m!
    const zNorthRamp = -66.55 + Math.max(0, Math.min(1, (-47.15 - sx) / 12.7)) * 0.35;
    if (sx >= -60.2 && sx <= -47.2 && z >= zNorthRamp && z <= zDivider) {
      const t = Math.max(0, Math.min(1, (-47.15 - sx) / 12.7));
      return swY - t * 2.65;
    }
    // North Basement OUT Ramp (widened right side -122.15 with generous pillar clearance, underground descent curving LEFT/+Z beneath Smart Building!)
    if (sx >= -68.0 && sx <= -47.2) {
      const tOut = Math.max(0, Math.min(1, (-47.15 - sx) / 20.85));
      const curveT = Math.max(0, Math.min(1, (tOut - 0.4) / 0.6));
      const curveEase = curveT * curveT * (3 - 2 * curveT);
      const curveNorthT = Math.max(0, Math.min(1, (tOut - 0.52) / 0.48));
      const curveNorthEase = curveNorthT * curveNorthT * (3 - 2 * curveNorthT);
      const zOutSouth = -116.25 + curveEase * 3.25;
      const zOutNorth = -122.15 + curveNorthEase * 3.45;
      if (z >= zOutNorth && z <= zOutSouth) {
        if (sx >= -48.2) return swY;
        const rampSlopeT = Math.max(0, Math.min(1, (-48.2 - sx) / 9.8));
        const smoothSlope = rampSlopeT * rampSlopeT * (3 - 2 * rampSlopeT);
        // Exterior descent (2.65m) + interior tunnel continuation down to the B1 floor West of the canopy entry
        return (
          swY -
          smoothSlope * 2.65 +
          (getUnikomNorthInnerRampOffset(sx) - UNIKOM_BASEMENT_RAMP_LANDING_OFFSET)
        );
      }
    }
    // Kost Premium NSP Lantai 2 (+5.10m), Lantai 3 (+8.50m) & walkable 2-lane black steel switchback staircase above Harald Barbershop
    const kostNspY = getKostNspGroundY(sx, z, currentGroundY, swY);
    if (kostNspY !== null) {
      return kostNspY;
    }
    const onDipatiSidewalk =
      (x >= -47.2 + DIPATI_UKUR_SHIFT_X &&
        x <= -44.9 + DIPATI_UKUR_SHIFT_X &&
        z >= -282.0 &&
        z <= 86.0 + KAMPUS_DAGO_FRONT_SHIFT_Z) ||
      (x >= -32.1 + DIPATI_UKUR_SHIFT_X &&
        x <= -29.8 + DIPATI_UKUR_SHIFT_X &&
        z >= -282.0 &&
        z <= 86.0 + KAMPUS_DAGO_FRONT_SHIFT_Z &&
        (z < -123.7 || z > -114.7) &&
        (z < KAMDAG.gateNorth || z > KAMDAG.gateSouth));
    const onUnikomPlaza =
      x >= -58.5 + DIPATI_UKUR_SHIFT_X && x <= -47.2 + DIPATI_UKUR_SHIFT_X && z >= -142.0 && z <= -23.2;
    const onBetuahApron =
      x >= -48.5 + DIPATI_UKUR_SHIFT_X && x <= -44.9 + DIPATI_UKUR_SHIFT_X && z >= -247.6 && z <= -232.1;
    const onWarungSpg =
      x >= -63.6 + DIPATI_UKUR_SHIFT_X && x <= -47.2 + DIPATI_UKUR_SHIFT_X && z >= -23.35 && z <= -17.95;
    const onWarkopSukaRasa =
      x >= -55.8 + DIPATI_UKUR_SHIFT_X && x <= -47.2 + DIPATI_UKUR_SHIFT_X && z >= -146.3 && z <= -142.95;
    const onKebabMonster =
      x >= -53.7 + DIPATI_UKUR_SHIFT_X && x <= -47.2 + DIPATI_UKUR_SHIFT_X && z >= -154.4 && z <= -148.8;
    const onMixue =
      x >= -55.8 + DIPATI_UKUR_SHIFT_X && x <= -47.2 + DIPATI_UKUR_SHIFT_X && z >= -160.5 && z <= -154.7;
    const onHannaraUdaUjang =
      x >= -56.4 + DIPATI_UKUR_SHIFT_X && x <= -47.2 + DIPATI_UKUR_SHIFT_X && z >= -166.5 && z <= -160.7;
    const onAragonShuttle =
      x >= -55.8 + DIPATI_UKUR_SHIFT_X && x <= -47.2 + DIPATI_UKUR_SHIFT_X && z >= -174.5 && z <= -166.7;
    const onNusaKameraGang =
      x >= -58.6 + DIPATI_UKUR_SHIFT_X && x <= -47.2 + DIPATI_UKUR_SHIFT_X && z >= -174.6 && z <= -172.6;
    const onKabobsForecourt =
      x >= -55.8 + DIPATI_UKUR_SHIFT_X && x <= -47.2 + DIPATI_UKUR_SHIFT_X && z >= -194.5 && z <= -174.7;
    const onRezHaircut =
      x >= -55.4 + DIPATI_UKUR_SHIFT_X && x <= -47.2 + DIPATI_UKUR_SHIFT_X && z >= -200.3 && z <= -194.7;
    const onLaundryDay =
      x >= -55.4 + DIPATI_UKUR_SHIFT_X && x <= -47.2 + DIPATI_UKUR_SHIFT_X && z >= -205.9 && z <= -200.5;
    const onKuePukis =
      x >= -55.4 + DIPATI_UKUR_SHIFT_X && x <= -47.2 + DIPATI_UKUR_SHIFT_X && z >= -211.5 && z <= -206.1;
    return (
      onDipatiSidewalk ||
      onUnikomPlaza ||
      onBetuahApron ||
      onWarungSpg ||
      onWarkopSukaRasa ||
      onKebabMonster ||
      onMixue ||
      onHannaraUdaUjang ||
      onAragonShuttle ||
      onNusaKameraGang ||
      onKabobsForecourt ||
      onRezHaircut ||
      onLaundryDay ||
      onKuePukis ||
      isOnAkhbarGadaiLot(x, z)
    )
      ? COURTYARD_UPPER_Y + 0.08
      : COURTYARD_UPPER_Y;
  }

  // Narrowed Forklik side alley floor (z = -63.8 .. -59.0) & spacious Forklik South IN cobble driveway (z = -71.8 .. -65.2)
  if (
    x > -29.6 + DIPATI_UKUR_SHIFT_X &&
    x <= -11.5 + DIPATI_UKUR_SHIFT_X &&
    ((z >= -63.8 && z <= -59.0) || (z >= -71.8 && z <= -65.2))
  ) {
    return COURTYARD_UPPER_Y + 0.08;
  }

  // Jl. Raden Patah East-branching side street & flanking sidewalks SEJAJAR 1:1 with UNIKOM North OUT ramp (center z = -119.2, extends to x = +19.0!)
  if (
    x > -29.6 + DIPATI_UKUR_SHIFT_X &&
    x <= 19.2 &&
    z >= -125.4 &&
    z <= -113.0
  ) {
    return z < -123.7 || z > -114.7 ? COURTYARD_UPPER_Y + 0.08 : COURTYARD_UPPER_Y;
  }

  // Spacious walkable Richeese Factory & Indomaret Point Jl. Dipati Ukur paving forecourts (world z = -161.4 .. -125.0)
  if (
    x > -29.8 + DIPATI_UKUR_SHIFT_X &&
    x <= (z < -145.2 ? -15.4 : -2.15) + DIPATI_UKUR_SHIFT_X &&
    z >= -161.4 &&
    z <= -125.0
  ) {
    return COURTYARD_UPPER_Y + 0.08;
  }

  // Walk-in Unikommart (Alfamart) 3-step entrance stairs, elevated tiled porch & minimarket floor (aligned at x = -23.2)
  if (x >= -25.9 && x < -24.85 && z >= -13.1 && z <= -2.9) {
    const t = Math.max(0, Math.min(1, (x - -25.9) / 1.05));
    return COURTYARD_UPPER_Y + 0.08 + t * 0.72;
  }
  if (x >= -24.85 && x <= -16.05 && z >= -13.4 && z <= 3.6) {
    return COURTYARD_UPPER_Y + 0.80;
  }

  // The station's two shallow steps lead to the recessed entrance.
  if (x >= -23.11 && x <= -21.15 && z >= 25.15 && z <= 35.15) {
    return COURTYARD_UPPER_Y + .08 + (x < -22.82 ? .09 : .18);
  }
  const radioY = hitsPassageY(x, z, COURTYARD_UPPER_Y + .08);
  if (radioY !== undefined && z < COURTYARD_PARKING_LEDGE_Z) return radioY;
  // Unikommart (Alfamart) deep front parking apron + extended dining pavilion + Inkubator + HITS UNIKOM + Kampus Dago apron + open parking lot South of Warung Nasi SPG
  if (
    (x >= -29.8 + DIPATI_UKUR_SHIFT_X && x <= -19.8 && z >= -14.2 && z <= 3.8) ||
    (x >= -29.8 + DIPATI_UKUR_SHIFT_X && x <= -23.3 && z >= 3.6 && z <= 10.6) ||
    (x >= -29.8 + DIPATI_UKUR_SHIFT_X && x <= -23.2 && z >= 10.3 && z <= 19.2) ||
    (x >= -29.8 + DIPATI_UKUR_SHIFT_X && x <= -16.8 && z >= 19.1 && z <= 25.2) ||
    (x >= -29.8 + DIPATI_UKUR_SHIFT_X && x <= -22.8 && z >= 25.1 && z <= 37.0) ||
    (x >= -67.0 + DIPATI_UKUR_SHIFT_X && x <= -47.2 + DIPATI_UKUR_SHIFT_X && z >= -18.0 && z <= 2.0)
  ) {
    return COURTYARD_UPPER_Y + 0.08;
  }

  if (z <= ROOM_DEPTH / 2 + 0.2) {
    return x >= LAB_VERANDA_BOUNDS.minX && x <= LAB_VERANDA_BOUNDS.maxX ? LAB_FLOOR_Y : 0;
  }

  // 3-step concrete staircase at the West-left corner of the Lab veranda climbing 500mm (-0.50m -> 0.0m)
  if (
    x >= LAB_VERANDA_STAIR_BOUNDS.minX &&
    x <= LAB_VERANDA_STAIR_BOUNDS.maxX &&
    z >= LAB_VERANDA_STAIR_BOUNDS.minZ &&
    z <= LAB_VERANDA_STAIR_BOUNDS.maxZ
  ) {
    const span = LAB_VERANDA_STAIR_BOUNDS.maxZ - LAB_VERANDA_STAIR_BOUNDS.minZ;
    const t = Math.max(0, Math.min(1, (z - LAB_VERANDA_STAIR_BOUNDS.minZ) / span));
    return LAB_FLOOR_Y * (1 - t);
  }

  // Sunken Lab front veranda (selasar teras Lab, -0.50m below lower courtyard)
  if (
    x >= LAB_VERANDA_BOUNDS.minX &&
    x <= LAB_VERANDA_BOUNDS.maxX &&
    z <= LAB_VERANDA_BOUNDS.maxZ
  ) {
    return LAB_FLOOR_Y;
  }

  // Enter the stairs from the west. Someone passing under the top steps on
  // the way out to Dago must stay on L1.
  if (isOnCourtyardBlueStairs(x, z) && (currentGroundY >= 3 || x < COURTYARD_BLUE_STAIR_BOUNDS.maxX - 1)) {
    const span = COURTYARD_BLUE_STAIR_BOUNDS.maxX - COURTYARD_BLUE_STAIR_BOUNDS.minX;
    const t = Math.max(0, Math.min(1, (x - COURTYARD_BLUE_STAIR_BOUNDS.minX) / span));
    return COURTYARD_RESTROOM_TERRACE_Y + t * (COURTYARD_L2_FLOOR_Y - COURTYARD_RESTROOM_TERRACE_Y);
  }

  // L2 Pasca Sarjana Skybridge & Enterable Classroom (only active once player climbed above y = 3.0m)
  if (currentGroundY >= 3.0 && isOnCourtyardL2Footprint(x, z)) {
    return COURTYARD_L2_FLOOR_Y;
  }

  // Raised concrete terrace along Kelas, central motorcycle aisle (starting after tanjakan top landing), breezeway & WC (+0.16m step)
  if (
    (x >= 20.4 && z >= COURTYARD_SOUTH_RAMP_MAX_Z - 0.1) ||
    (x >= 17.2 && z >= COURTYARD_SOUTH_RAMP_MAX_Z + 3.2)
  ) {
    return COURTYARD_RESTROOM_TERRACE_Y;
  }
  // Upper Lapang Parkir and flat east ramp landing.
  if (
    z >= COURTYARD_PARKING_LEDGE_Z ||
    (x >= COURTYARD_EAST_RAMP_MIN_X && z >= COURTYARD_SOUTH_RAMP_MAX_Z)
  ) {
    return x >= KAMDAG.crest && z <= KAMDAG.deckEnd ? COURTYARD_PARKING_Y : COURTYARD_UPPER_Y;
  }
  // East Tanjakan along Tembok, rising south from the lower yard.
  if (
    x >= COURTYARD_EAST_RAMP_MIN_X &&
    x <= COURTYARD_EAST_RAMP_MAX_X + 0.15 &&
    z >= COURTYARD_EAST_RAMP_MIN_Z
  ) {
    const tz = Math.max(
      0,
      Math.min(
        1,
        (z - COURTYARD_EAST_RAMP_MIN_Z) /
          (COURTYARD_SOUTH_RAMP_MAX_Z - COURTYARD_EAST_RAMP_MIN_Z)
      )
    );
    return COURTYARD_PARKING_Y * tz;
  }
  return 0;
}

export const SPAWN_POSE = {
  x: 0,
  y: LAB_FLOOR_Y + PLAYER_EYE_HEIGHT,
  z: 5.9,
  yaw: 0,
  pitch: -0.06,
} as const;

export interface KostNspSpawnPose {
  readonly roomNumber: number;
  readonly storey: 0 | 1;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitch: number;
}

/**
 * Wake-up poses for ALL 22 accessible rooms across Lantai 2 (01-11) & Lantai 3 (12-22) of Kost Premium NSP,
 * each facing straight out its open doorway.
 */
export const KOST_NSP_SPAWN_POSES: readonly KostNspSpawnPose[] = KOST_NSP_ROOMS.map((room) => ({
  roomNumber: room.number,
  storey: room.storey,
  x: room.spawn.sx + DIPATI_UKUR_SHIFT_X,
  y: COURTYARD_UPPER_Y + 0.08 + room.floorOffset + PLAYER_EYE_HEIGHT,
  z: room.spawn.z,
  yaw: room.spawn.yawFacingDoor,
  pitch: -0.04,
}));

/**
 * Default fallback wake-up pose inside Room 03 on Lantai 2 of Kost Premium NSP directly above Harald Barbershop,
 * facing the open room door (+Z).
 */
export const KOST_NSP_SPAWN_POSE = {
  x: KOST_NSP_SPAWN_SX.sx + DIPATI_UKUR_SHIFT_X,
  y: COURTYARD_UPPER_Y + 0.08 + KOST_NSP_PLAN.floor2Offset + PLAYER_EYE_HEIGHT,
  z: KOST_NSP_SPAWN_SX.z,
  yaw: KOST_NSP_SPAWN_SX.yawFacingDoor,
  pitch: -0.04,
} as const;

/**
 * Returns the distinct Kost Premium NSP room spawn pose assigned to `playerId` (across all 22 rooms on Lantai 2 & 3).
 * Optionally skips `occupiedRoomNumbers` so simultaneous multiplayer players never spawn in the same room.
 */
export function getKostNspSpawnPoseForPlayer(
  playerId?: string,
  occupiedRoomNumbers?: Iterable<number>
): KostNspSpawnPose {
  const idx = selectKostRoomIndexForPlayer(playerId, occupiedRoomNumbers);
  return KOST_NSP_SPAWN_POSES[idx] ?? KOST_NSP_SPAWN_POSES[0];
}

export interface KostBedPose {
  readonly roomNumber: number;
  readonly storey: 0 | 1;
  readonly floorY: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** World-space mattress center X, top Y, center Z (avatar root & TPP orbit anchor) */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** World-space pillow eye position for FPP lying-down view */
  readonly pillowX: number;
  readonly pillowY: number;
  readonly pillowZ: number;
  /** Yaw facing from pillow toward the foot of the bed */
  readonly yaw: number;
  /** Safe standing wake-up pose inside the same room */
  readonly wakeX: number;
  readonly wakeY: number;
  readonly wakeZ: number;
  readonly wakeYaw: number;
}

/**
 * World-space interactive sleep poses for all 22 beds in Kost Premium NSP (Lantai 2: 01-11, Lantai 3: 12-22).
 */
export const KOST_NSP_BED_POSES: readonly KostBedPose[] = KOST_NSP_BED_POSES_SX.map((b) => {
  const floorY = COURTYARD_UPPER_Y + 0.08 + b.floorOffset;
  const mattressTopY = floorY + 0.5;
  return {
    roomNumber: b.roomNumber,
    storey: b.storey,
    floorY,
    minX: b.minSx + DIPATI_UKUR_SHIFT_X,
    maxX: b.maxSx + DIPATI_UKUR_SHIFT_X,
    minZ: b.minZ,
    maxZ: b.maxZ,
    x: b.centerSx + DIPATI_UKUR_SHIFT_X,
    y: mattressTopY,
    z: b.centerZ,
    pillowX: b.pillowSx + DIPATI_UKUR_SHIFT_X,
    pillowY: mattressTopY + 0.24,
    pillowZ: b.pillowZ,
    yaw: b.yaw,
    wakeX: b.wakeSx + DIPATI_UKUR_SHIFT_X,
    wakeY: floorY + PLAYER_EYE_HEIGHT,
    wakeZ: b.wakeZ,
    wakeYaw: b.wakeYaw,
  };
});

/**
 * Finds the nearest Kost Premium NSP bed within `maxEdgeDist` meters horizontally on the same storey
 * (`|groundY - bed.floorY| <= 1.25`), returning `null` when outside Kost NSP or on a different floor.
 */
export function findNearestKostNspBed(
  worldX: number,
  groundY: number,
  worldZ: number,
  maxEdgeDist = 1.65
): KostBedPose | null {
  let best: KostBedPose | null = null;
  let bestDistSq = maxEdgeDist * maxEdgeDist;
  for (let i = 0; i < KOST_NSP_BED_POSES.length; i += 1) {
    const bed = KOST_NSP_BED_POSES[i];
    if (Math.abs(groundY - bed.floorY) > 1.25) continue;
    const dx = Math.max(bed.minX - worldX, 0, worldX - bed.maxX);
    const dz = Math.max(bed.minZ - worldZ, 0, worldZ - bed.maxZ);
    const dSq = dx * dx + dz * dz;
    if (dSq <= bestDistSq) {
      bestDistSq = dSq;
      best = bed;
    }
  }
  return best;
}

export const KOST_NSP_L2_COLLIDERS: readonly AabbCollider2D[] = KOST_NSP_L2_COLLIDERS_SX.map((c) => ({
  id: `kost-nsp-${c.id}`,
  minX: c.minSx + DIPATI_UKUR_SHIFT_X,
  maxX: c.maxSx + DIPATI_UKUR_SHIFT_X,
  minZ: c.minZ,
  maxZ: c.maxZ,
}));

export const KOST_NSP_L3_COLLIDERS: readonly AabbCollider2D[] = KOST_NSP_L3_COLLIDERS_SX.map((c) => ({
  id: `kost-nsp-${c.id}`,
  minX: c.minSx + DIPATI_UKUR_SHIFT_X,
  maxX: c.maxSx + DIPATI_UKUR_SHIFT_X,
  minZ: c.minZ,
  maxZ: c.maxZ,
}));

export const KOST_NSP_STAIR_COLLIDERS: readonly AabbCollider2D[] = KOST_NSP_STAIR_COLLIDERS_SX.map((c) => ({
  id: `kost-nsp-${c.id}`,
  minX: c.minSx + DIPATI_UKUR_SHIFT_X,
  maxX: c.maxSx + DIPATI_UKUR_SHIFT_X,
  minZ: c.minZ,
  maxZ: c.maxZ,
}));

export const DESK_WIDTH = 1.4;
export const DESK_DEPTH = 0.76;
export const DESK_TOP_Y = 0.74;

export const MONITOR_SCREEN_WIDTH = 0.512;
export const MONITOR_SCREEN_HEIGHT = 0.288;
export const MONITOR_LOCAL_POS = { x: -0.12, y: 0.965, z: -0.1 } as const;
export const MONITOR_TILT_X = -0.05; // subtle upward tilt facing operator

export interface WorkstationSlot {
  pcId: WorkstationId;
  row: number; // 0..3 (front to back)
  col: number; // 0..3 (left to right)
  x: number;
  z: number;
  monitorWorldPos: { x: number; y: number; z: number };
  operatorCamPos: { x: number; y: number; z: number };
  operatorLookAt: { x: number; y: number; z: number };
  approachPos: { x: number; y: number; z: number };
}

// Col 0 (-4.45) & Col 3 (+4.45) sit flush against West (-5.20) & East (+5.20) walls (0 outer gap);
// 3 generous walkable aisles sit between the 4 columns at x = -2.96, x = 0.00, and x = +2.96 (~1.54m-1.58m wide each).
export const COL_X = [-4.45, -1.47, 1.47, 4.45] as const;
export const AISLE_X = [-2.96, 0.0, 2.96] as const;
export const ROW_Z = [-4.3, -1.6, 1.1, 3.8] as const;

export const CEILING_LAMP_POSITIONS: readonly (readonly [number, number])[] = [
  [-3.7, -5.5], // North-West corner
  [3.7, -5.5], // North-East corner
  [-3.7, 5.5], // South-West corner
  [3.7, 5.5], // South-East corner
] as const;

export const GLASS_DOOR_BOUNDS = {
  x: -3.75,
  halfWidth: 0.59,
  z: ROOM_DEPTH / 2,
} as const;

export function shouldShowLabInterior(x: number, z: number, wasVisible: boolean): boolean {
  if (isInsideLabRoom(x, z)) return true;
  const approach = wasVisible ? 7 : 5;
  const lateral = Math.max(0, Math.abs(x - GLASS_DOOR_BOUNDS.x) - GLASS_DOOR_BOUNDS.halfWidth);
  const depth = z - GLASS_DOOR_BOUNDS.z;
  return depth >= -.1 && lateral * lateral + depth * depth <= approach * approach;
}

export const LAB_COURTYARD_BOUNDS = {
  minX: -24.5,
  maxX: 15.2,
  minZ: ROOM_DEPTH / 2,
  maxZ: 38.8 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH,
} as const;

export const POS_SATPAM_PORTAL_POSE = {
  x: -11.4,
  z: 25.6 + COURTYARD_SOUTH_OFFSET,
  triggerZ: 24.8 + COURTYARD_SOUTH_OFFSET,
  halfWidth: 0.96,
  nearRadius: 3.2,
} as const;

export const LECTURER_SEAT_POSE = {
  pos: { x: 3.7, y: LAB_FLOOR_Y + 1.24, z: -6.78 },
  lookAt: { x: 0.4, y: LAB_FLOOR_Y + 1.08, z: 1.2 },
} as const;

export const WORKSTATION_SLOTS: readonly WorkstationSlot[] = WORKSTATION_IDS.map((pcId, index) => {
  const row = Math.floor(index / 4);
  const col = index % 4;
  const x = COL_X[col];
  const z = ROW_Z[row];

  return {
    pcId,
    row,
    col,
    x,
    z,
    monitorWorldPos: {
      x: x + MONITOR_LOCAL_POS.x,
      y: LAB_FLOOR_Y + MONITOR_LOCAL_POS.y,
      z: z + MONITOR_LOCAL_POS.z,
    },
    operatorCamPos: {
      x: x - 0.09,
      y: LAB_FLOOR_Y + 1.015,
      z: z + 0.52,
    },
    operatorLookAt: {
      x: x - 0.1,
      y: LAB_FLOOR_Y + 0.915,
      z: z - 0.1,
    },
    approachPos: {
      x: x - 0.1,
      y: LAB_FLOOR_Y + PLAYER_EYE_HEIGHT,
      z: z + 1.15,
    },
  };
});

export function getWorkstationSlot(pcId: WorkstationId): WorkstationSlot {
  return WORKSTATION_SLOTS.find((s) => s.pcId === pcId) ?? WORKSTATION_SLOTS[0];
}

export interface AabbCollider2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Optional world-space top surface Y for low climbable props (benches, curbs, scooters, cars) */
  topY?: number;
  /** Optional world-space top Y of a retaining wall/ledge: solid from below (groundY < maxY), passable from above (groundY >= maxY) so players & vehicles can drop down cleanly */
  maxY?: number;
}

export const LAB_COURTYARD_COLLIDERS: readonly AabbCollider2D[] = [
  // Flanking exterior Lab building bays (strictly outside interior walls X: -5.2..+5.2)
  { id: 'lab-ext-west-bay', minX: -7.6, maxX: -5.2, minZ: -7.6, maxZ: 7.55 },
  { id: 'lab-ext-east-bay', minX: 5.2, maxX: 10.2, minZ: -7.6, maxZ: 7.55 },
  { id: 'lab-ext-north-shell', minX: -7.6, maxX: 10.2, minZ: -8.0, maxZ: -7.45 },
  // Veranda concrete pillars along z = 10.25 (clear wide opening in front of doorway x = -3.75)
  { id: 'veranda-pillar-1', minX: -7.0, maxX: -6.6, minZ: 10.05, maxZ: 10.45 },
  { id: 'veranda-pillar-2', minX: -1.8, maxX: -1.4, minZ: 10.05, maxZ: 10.45 },
  { id: 'veranda-pillar-3', minX: 2.8, maxX: 3.2, minZ: 10.05, maxZ: 10.45 },
  { id: 'veranda-pillar-4', minX: 7.2, maxX: 7.6, minZ: 10.05, maxZ: 10.45 },
  // Veranda edge parked scooters (Photo 1 right of Lab door, set back cleanly on y=0 courtyard pavers outside z=10.6 step)
  { id: 'veranda-bikes-1', minX: 0.1, maxX: 2.4, minZ: 11.0, maxZ: 12.3 },
  { id: 'veranda-bikes-2', minX: 4.1, maxX: 6.5, minZ: 11.0, maxZ: 12.3 },
  // Light Blue "Tempat HIMA UNIKOM" building flush South of Unikommart (z = 3.8..11.2, opens South onto Lorong HIMA)
  { id: 'old-terracotta-building', minX: -23.2, maxX: -10.2, minZ: 3.8, maxZ: 11.2 },
  // Concrete bench in front of Tempat HIMA UNIKOM
  { id: 'hima-front-bench', minX: -17.0, maxX: -15.2, minZ: 11.18, maxZ: 11.66, topY: 0.5 },
  // Open LORONG rear Fotokopi & Kios Kopi Kampus enclosure + counter + photocopier
  { id: 'lorong-kios-north-wall', minX: -11.8, maxX: -7.5, minZ: -1.85, maxZ: -1.45 },
  { id: 'lorong-kios-west-wall', minX: -11.8, maxX: -11.45, minZ: -1.6, maxZ: 4.2 },
  { id: 'lorong-kios-counter', minX: -11.2, maxX: -7.8, minZ: -0.78, maxZ: 0.08 },
  { id: 'lorong-kios-copier', minX: -10.95, maxX: -10.12, minZ: 0.36, maxZ: 1.14 },
  { id: 'old-building-bike', minX: -11.9, maxX: -10.2, minZ: 14.0, maxZ: 15.3 },
  // Enterable Gedung Hits Radio 103.9 FM Studio (L-shaped West wall clears widened recessed alcove x = -22.8..-16.8, z = 19.1..25.2!)
  { id: 'hits-radio-wall-west', minX: -20.3, maxX: -19.92, minZ: 13.5, maxZ: 19.2 },
  { id: 'hits-radio-alcove-north-brick', minX: -20.3, maxX: -16.7, minZ: 19.05, maxZ: 19.35 },
  { id: 'hits-radio-wall-west-se', minX: -17.0, maxX: -16.72, minZ: 19.2, maxZ: 17.6 + COURTYARD_SOUTH_OFFSET },
  { id: 'hits-radio-wall-north', minX: -20.2, maxX: -13.0, minZ: 13.5, maxZ: 13.86 },
  { id: 'hits-radio-wall-south-east', minX: -15.2, maxX: -13.0, minZ: 17.24 + COURTYARD_SOUTH_OFFSET, maxZ: 17.6 + COURTYARD_SOUTH_OFFSET },
  { id: 'hits-radio-wall-east-north', minX: -13.65, maxX: -12.95, minZ: 13.5, maxZ: 17.4 },
  { id: 'hits-radio-wall-east-south', minX: -13.65, maxX: -12.95, minZ: 19.0, maxZ: 17.6 + COURTYARD_SOUTH_OFFSET },
  { id: 'hits-radio-booth-partition', minX: -20.0, maxX: -14.65, minZ: 15.68, maxZ: 15.94 },
  { id: 'hits-radio-console-desk', minX: -17.6, maxX: -16.0, minZ: 16.2, maxZ: 18.8 },
  // Compact hollow East-corner Pos Satpam guard room + deeply recessed HITS Radio Left Wing facade & parked Brio
  { id: 'pos-satpam-wall-west', minX: -17.0, maxX: -16.72, minZ: 17.5 + COURTYARD_SOUTH_OFFSET, maxZ: 24.85 + COURTYARD_SOUTH_OFFSET },
  { id: 'pos-satpam-wall-east', minX: -13.28, maxX: -13.0, minZ: 17.5 + COURTYARD_SOUTH_OFFSET, maxZ: 24.85 + COURTYARD_SOUTH_OFFSET },
  { id: 'pos-satpam-wall-south', minX: -17.0, maxX: -13.0, minZ: 24.52 + COURTYARD_SOUTH_OFFSET, maxZ: 24.85 + COURTYARD_SOUTH_OFFSET },
  { id: 'pos-satpam-desk', minX: -15.7, maxX: -13.5, minZ: 22.15 + COURTYARD_SOUTH_OFFSET, maxZ: 23.05 + COURTYARD_SOUTH_OFFSET },
  { id: 'pos-satpam-waiting-chairs', minX: -16.65, maxX: -14.74, minZ: 24.18 + COURTYARD_SOUTH_OFFSET, maxZ: 24.72 + COURTYARD_SOUTH_OFFSET },
  { id: 'satpam-terracotta-annex', minX: -17.05, maxX: -16.65, minZ: 19.1, maxZ: 25.2 },
  { id: 'hits-radio-alcove-brio', minX: -21.65, maxX: -18.0, minZ: 20.75, maxZ: 22.45 },
  { id: 'hits-radio-alcove-scooters', minX: -18.65, maxX: -17.18, minZ: 23.85, maxZ: 25.15 },
  { id: 'hits-radio-sidewalk-rope-barrier', minX: -32.72, maxX: -32.52, minZ: 28.5, maxZ: 36.8 },
  ...[-1.08,1.08].map((dz,i) => ({id:'unikom-narkoba-sign-leg-'+(i?'s':'n'),
    minX:HITS.noticeX-.04, maxX:HITS.noticeX+.04, minZ:HITS.noticeZ+dz-.04, maxZ:HITS.noticeZ+dz+.04})),
  ...HITS.trees.map(([x,z,s],i)=>({id:'hits-tree-'+i,
    minX:x-s*.37, maxX:x+s*.37, minZ:z-s*.37, maxZ:z+s*.37})),
  { id:'hits-side-bench', minX:-22.62, maxX:-21.02, minZ:36.92, maxZ:37.38 },
  { id:'hits-parking-bench', minX:-22.65, maxX:-21.06, minZ:39.48, maxZ:40.04 },
  { id:'hits-porch-notice', minX:-23.23, maxX:-23.15, minZ:35.10, maxZ:36.81 },
  { id: 'hits-radio-main-building', minX: -21.23, maxX: -16.8, minZ: 25.15, maxZ: 36.9 },
  { id: 'hits-radio-side-bay', minX:-22.85, maxX:-21.2, minZ:35.15, maxZ:36.9 },
  ...[25.35,30.15,34.95].map((z,i)=>({id:'hits-porch-'+i,
    minX:-22.84, maxX:-22.4, minZ:z-.22, maxZ:z+.22})),
  { id: 'hits-radio-rear-retaining-wall', minX: -20.3, maxX: -16.8, minZ: 31.8, maxZ: 36.9, maxY: COURTYARD_UPPER_Y - 0.14 },
  { id: 'satpam-corner-palm', minX: -16.6, maxX: -15.9, minZ: 24.95 + COURTYARD_SOUTH_OFFSET, maxZ: 25.65 + COURTYARD_SOUTH_OFFSET },
  { id: 'pos-satpam-bollards', minX: -14.2, maxX: -13.2, minZ: 15.2 + COURTYARD_SOUTH_OFFSET, maxZ: 16.7 + COURTYARD_SOUTH_OFFSET },
  { id: 'pos-satpam-bike', minX: -10.55, maxX: -9.35, minZ: 19.7 + COURTYARD_SOUTH_OFFSET, maxZ: 21.15 + COURTYARD_SOUTH_OFFSET },
  // Pos Satpam Betuah Portal frame posts & compact rear stop (leaves South & East wide open to car lot!)
  { id: 'satpam-portal-post-w', minX: -12.65, maxX: -12.22, minZ: 25.3 + COURTYARD_SOUTH_OFFSET, maxZ: 26.05 + COURTYARD_SOUTH_OFFSET },
  { id: 'satpam-portal-post-e', minX: -10.58, maxX: -10.15, minZ: 25.3 + COURTYARD_SOUTH_OFFSET, maxZ: 26.05 + COURTYARD_SOUTH_OFFSET },
  { id: 'satpam-portal-back', minX: -12.6, maxX: -10.2, minZ: 26.05 + COURTYARD_SOUTH_OFFSET, maxZ: 26.45 + COURTYARD_SOUTH_OFFSET },
  // Keep the retaining wall solid from below and allow drops from the parking deck.
  { id: 'courtyard-tanjakan-west-curb', minX: 15.45, maxX: 15.82, minZ: COURTYARD_EAST_RAMP_MIN_Z, maxZ: COURTYARD_PARKING_LEDGE_Z, maxY: COURTYARD_PARKING_Y - 0.14 },
  // The driveway's exposed sides taper down to sidewalk height. Keep the
  // first, nearly flat section open for pedestrians crossing from HITS.
  ...[COURTYARD_PARKING_LEDGE_Z, KAMDAG.shelter].map((z, i) => ({
    id: 'kamdag-drive-edge-' + i, minX: -30.3, maxX: KAMDAG.crest,
    minZ: z - .08, maxZ: z + .08, maxY: COURTYARD_UPPER_Y + .13,
  })),
  { id: 'courtyard-retaining-satpam', minX: KAMDAG.crest, maxX: -12.6, minZ: COURTYARD_PARKING_LEDGE_Z - 0.35, maxZ: COURTYARD_PARKING_LEDGE_Z + 0.15, maxY: COURTYARD_PARKING_Y - 0.14 },
  // South retaining wall behind the lower motorcycle row.
  { id: 'courtyard-retaining-south-drop', minX: -12.6, maxX: 15.82, minZ: COURTYARD_PARKING_LEDGE_Z - 0.35, maxZ: COURTYARD_PARKING_LEDGE_Z + 0.15, maxY: COURTYARD_PARKING_Y - 0.14 },
  // East TEMBOK perimeter wall running continuously from Lab East corner to top of Tanjakan (x = 20.6) + LUAR LAB East bike row
  { id: 'courtyard-back-east-connector', minX: 10.2, maxX: 21.0, minZ: 7.2, maxZ: 8.1 },
  { id: 'courtyard-tembok-east', minX: 20.45, maxX: 21.0, minZ: 7.4, maxZ: COURTYARD_SOUTH_RAMP_MAX_Z + 0.25 },
  { id: 'courtyard-kelas-north-wall', minX: 20.45, maxX: 27.4 + COURTYARD_EAST_BUILDING_OFFSET, minZ: COURTYARD_SOUTH_RAMP_MAX_Z - 0.3, maxZ: COURTYARD_SOUTH_RAMP_MAX_Z + 0.35 },
  { id: 'luar-lab-east-bikes', minX: 18.2, maxX: 20.4, minZ: 10.8, maxZ: 19.8 },
  // 3 LUAR LAB tree-ring concrete benches in the denah 2+1 triangle formation
  { id: 'tree-bench-east', minX: 3.4, maxX: 5.8, minZ: 13.6, maxZ: 16.0 },
  { id: 'tree-bench-center', minX: 3.4, maxX: 5.8, minZ: 25.0, maxZ: 27.4 },
  { id: 'tree-bench-west', minX: -6.4, maxX: -4.0, minZ: 17.8, maxZ: 20.2 },
  // Weathered concrete bollard post (Photo 1 center-right)
  { id: 'courtyard-concrete-bollard', minX: -1.9, maxX: -1.3, minZ: 18.9 + COURTYARD_SOUTH_OFFSET, maxZ: 19.5 + COURTYARD_SOUTH_OFFSET },
  // Foreground mossy concrete slab motorcycle cluster parked cleanly in front of vertical South retaining wall
  { id: 'foreground-pad-bikes', minX: -3.6, maxX: 1.9, minZ: 23.4 + COURTYARD_SOUTH_OFFSET, maxZ: 25.4 + COURTYARD_SOUTH_OFFSET },
  // Two foreground ringed palm trunks with raffia strings (Photo 1 right & Photo 2 foreground)
  { id: 'courtyard-palm-1', minX: 2.85, maxX: 3.55, minZ: 24.45 + COURTYARD_SOUTH_OFFSET, maxZ: 25.15 + COURTYARD_SOUTH_OFFSET },
  { id: 'courtyard-palm-2', minX: 8.45, maxX: 9.15, minZ: 22.85 + COURTYARD_SOUTH_OFFSET, maxZ: 23.55 + COURTYARD_SOUTH_OFFSET },
  // Photo 2 foreground scooters & classic naked/sport motorbike parked in front of vertical South retaining wall
  { id: 'photo2-foreground-bikes', minX: 4.0, maxX: 8.1, minZ: 23.8 + COURTYARD_SOUTH_OFFSET, maxZ: 25.9 + COURTYARD_SOUTH_OFFSET },
  // Hero multi-trunk banyan/ficus tree planter curb (outside shifted Tembok overhanging Tanjakan & Kelas)
  { id: 'courtyard-banyan-planter', minX: 20.5, maxX: 23.5, minZ: 22.1 + COURTYARD_SOUTH_OFFSET, maxZ: 25.1 + COURTYARD_SOUTH_OFFSET },
  // Single LAPANG PARKIR tree-ring bench directly below WC & yellow Pembatas Parkir + West-edge Hero Mossy Tree
  { id: 'tree-bench-se-1', minX: 10.35, maxX: 12.45, minZ: 44.35 + COURTYARD_SOUTH_OFFSET + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 46.45 + COURTYARD_SOUTH_OFFSET + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'hero-mossy-tree-and-bench', minX: -24.5, maxX: -20.35, minZ: 42.5 + COURTYARD_SOUTH_OFFSET + KAMPUS_DAGO_FRONT_SHIFT_Z, maxZ: 45.5 + COURTYARD_SOUTH_OFFSET + KAMPUS_DAGO_FRONT_SHIFT_Z },
  // South-West Car Parking Lot: North car row (White MPV, Black Accord, Silver SUV, Black SUV)
  { id: 'car-white-mpv', minX: -14.95, maxX: -12.85, minZ: COURTYARD_PARKING_LEDGE_Z + .70, maxZ: COURTYARD_PARKING_LEDGE_Z + 5.44 },
  { id: 'car-black-accord', minX: -17.9, maxX: -15.6, minZ: COURTYARD_PARKING_LEDGE_Z + .70, maxZ: COURTYARD_PARKING_LEDGE_Z + 5.44 },
  { id: 'car-silver-suv', minX: -20.8, maxX: -18.5, minZ: COURTYARD_PARKING_LEDGE_Z + .70, maxZ: COURTYARD_PARKING_LEDGE_Z + 5.44 },
  { id: 'car-black-suv', minX: -23.7, maxX: -21.4, minZ: COURTYARD_PARKING_LEDGE_Z + .70, maxZ: COURTYARD_PARKING_LEDGE_Z + 5.44 },
  // South Car Row (Covered Shelter SUV + 3 cars parked directly in front of South yellow Pembatas Parkir)
  { id: 'car-sw-shelter-row', minX: -21.55, maxX: -19.25, minZ: 34.3 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH, maxZ: 39.0 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH },
  { id: 'car-gray-mpv', minX: -6.95, maxX: -4.95, minZ: 27.5 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH, maxZ: 32.0 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH },
  { id: 'car-yellow-hatchback', minX: -3.25, maxX: -1.25, minZ: 27.8 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH, maxZ: 32.0 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH },
  { id: 'car-teal-atoz', minX: 0.55, maxX: 2.35, minZ: 28.5 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH, maxZ: 32.0 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH },
  // Continuous South yellow Pembatas Parkir + PARKIR MOTOR row (leaves open SPACE MOTOR bay behind it walkable!)
  { id: 'south-parking-divider-and-bikes', minX: -8.6, maxX: 15.45, minZ: 32.5 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH, maxZ: 35.3 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH },
  // West return of the deck behind the low motorcycle shelter.
  { id: 'kamdag-shelter-return', minX: KAMDAG.crest, maxX: KAMDAG.crest + .14, minZ: KAMDAG.shelter, maxZ: KAMDAG.end, maxY: COURTYARD_PARKING_Y - .14 },
  { id: 'courtyard-bound-west-carlot-south', minX: -25.5, maxX: -24.5, minZ: KAMDAG.end, maxZ: KAMDAG.deckEnd },
  // Kampus Dago UNIKOM Main Gate sidewalk planters, rope-and-post barriers & South corner shelter/scooters (open driveway at z = 41.5..49.4 + kz)
  ...KAMDAG_PLANTER_Z.map((z, i) => ({
    id: 'kampus-dago-hero-planter-' + (i + 1), minX: -34.1, maxX: KAMDAG.sidewalk,
    minZ: z - 1.55, maxZ: z + 1.55,
  })),
  { id: 'kampus-dago-barrier-north', minX: -32.58, maxX: -32.32, minZ: 37.4 + KAMPUS_DAGO_FRONT_SHIFT_Z, maxZ: 41.5 + KAMPUS_DAGO_FRONT_SHIFT_Z },
  { id: 'kampus-dago-barrier-south', minX: -32.58, maxX: -32.32, minZ: 49.4 + KAMPUS_DAGO_FRONT_SHIFT_Z, maxZ: 57.0 + KAMPUS_DAGO_FRONT_SHIFT_Z },
  { id: 'kampus-dago-gate-shelter-and-scooters', minX: -28.45, maxX: -25.2, minZ: 53.3 + KAMPUS_DAGO_FRONT_SHIFT_Z, maxZ: 57.55 + KAMPUS_DAGO_FRONT_SHIFT_Z },
  // Walkable real-life straight Jl. Dipati Ukur corridor: Kampus Dago UNIKOM (z=45.6) -> RIGHT (-Z) to Gedung UNIKOM Miracle + Smart Building
  { id: 'dipati-west-parking-fence-n', minX: -47.6 + DIPATI_UKUR_SHIFT_X, maxX: -47.15 + DIPATI_UKUR_SHIFT_X, minZ: -17.85, maxZ: -13.8 },
  { id: 'dipati-west-parking-fence-s', minX: -47.6 + DIPATI_UKUR_SHIFT_X, maxX: -47.15 + DIPATI_UKUR_SHIFT_X, minZ: -8.2, maxZ: 2.0 },
  { id: 'unikom-spg-lot-rear', minX: -67.6 + DIPATI_UKUR_SHIFT_X, maxX: -67.0 + DIPATI_UKUR_SHIFT_X, minZ: -17.95, maxZ: 2.2 },
  { id: 'unikom-spg-lot-south', minX: -67.4 + DIPATI_UKUR_SHIFT_X, maxX: -47.2 + DIPATI_UKUR_SHIFT_X, minZ: 1.9, maxZ: 2.4 },
  { id: 'unikom-spg-lot-black-mpv', minX: -52.4 + DIPATI_UKUR_SHIFT_X, maxX: -48.0 + DIPATI_UKUR_SHIFT_X, minZ: -16.75, maxZ: -14.85 },
  { id: 'unikom-spg-lot-guard-booth', minX: -65.65 + DIPATI_UKUR_SHIFT_X, maxX: -63.35 + DIPATI_UKUR_SHIFT_X, minZ: -10.85, maxZ: -8.15 },
  { id: 'unikom-spg-lot-dark-garage', minX: -67.25 + DIPATI_UKUR_SHIFT_X, maxX: -63.45 + DIPATI_UKUR_SHIFT_X, minZ: -17.35, maxZ: -13.25 },
  { id: 'dipati-west-south-ruko', minX: -49.0 + DIPATI_UKUR_SHIFT_X, maxX: -47.2 + DIPATI_UKUR_SHIFT_X, minZ: 2.0, maxZ: 82.0 },
  // Solid core behind Masjid Baiturrahman & South/Opposite kiosks behind x=-49+shift frontage
  { id: 'dipati-west-south-ruko-core', minX: -64.5 + DIPATI_UKUR_SHIFT_X, maxX: -49.0 + DIPATI_UKUR_SHIFT_X, minZ: 2.0, maxZ: 82.0 },
  { id: 'dipati-gerobak-batagor-du-papi', minX: -47.2 + DIPATI_UKUR_SHIFT_X, maxX: -45.95 + DIPATI_UKUR_SHIFT_X, minZ: 10.45, maxZ: 11.85 },
  { id: 'dipati-gerobak-tahu-bulat-basmut', minX: -47.2 + DIPATI_UKUR_SHIFT_X, maxX: -45.95 + DIPATI_UKUR_SHIFT_X, minZ: 21.4, maxZ: 22.85 },
  // Walk-in 3-story Warung Nasi SPG flush against Gedung Miracle (-23.30): open sliding glass doorway z = -20.41 .. -19.33!
  { id: 'warung-spg-north-wall', minX: -63.8 + DIPATI_UKUR_SHIFT_X, maxX: -47.2 + DIPATI_UKUR_SHIFT_X, minZ: -23.6, maxZ: -23.2 },
  { id: 'warung-spg-south-wall', minX: -63.8 + DIPATI_UKUR_SHIFT_X, maxX: -47.3 + DIPATI_UKUR_SHIFT_X, minZ: -18.1, maxZ: -17.7 },
  { id: 'warung-spg-rear-wall', minX: -63.8 + DIPATI_UKUR_SHIFT_X, maxX: -61.0 + DIPATI_UKUR_SHIFT_X, minZ: -23.35, maxZ: -17.95 },
  { id: 'warung-spg-front-left-glass', minX: -51.85 + DIPATI_UKUR_SHIFT_X, maxX: -51.35 + DIPATI_UKUR_SHIFT_X, minZ: -19.33, maxZ: -17.95 },
  { id: 'warung-spg-front-right-door', minX: -51.85 + DIPATI_UKUR_SHIFT_X, maxX: -51.35 + DIPATI_UKUR_SHIFT_X, minZ: -23.35, maxZ: -20.41 },
  { id: 'warung-spg-scoopy', minX: -50.8 + DIPATI_UKUR_SHIFT_X, maxX: -49.5 + DIPATI_UKUR_SHIFT_X, minZ: -22.95, maxZ: -21.65 },
  { id: 'warung-spg-empty-tembok', minX: -56.6 + DIPATI_UKUR_SHIFT_X, maxX: -51.6 + DIPATI_UKUR_SHIFT_X, minZ: -23.15, maxZ: -21.25 },
  { id: 'warung-spg-le-minerale-kiosk', minX: -47.3 + DIPATI_UKUR_SHIFT_X, maxX: -46.0 + DIPATI_UKUR_SHIFT_X, minZ: -17.85, maxZ: -15.95 },
  // Walk-in Warung Nasi SPG interior fixtures & dining tables (root.position.z = +2.25; central aisle z = -19.85 clear)
  { id: 'warung-spg-wastafel', minX: -52.72 + DIPATI_UKUR_SHIFT_X, maxX: -51.98 + DIPATI_UKUR_SHIFT_X, minZ: -18.66, maxZ: -18.12 },
  { id: 'warung-spg-table-2s-1', minX: -53.31 + DIPATI_UKUR_SHIFT_X, maxX: -52.59 + DIPATI_UKUR_SHIFT_X, minZ: -21.23, maxZ: -20.51 },
  { id: 'warung-spg-table-2s-2', minX: -55.11 + DIPATI_UKUR_SHIFT_X, maxX: -54.39 + DIPATI_UKUR_SHIFT_X, minZ: -21.23, maxZ: -20.51 },
  ...([-54.05, -56.05, -57.85, -59.65] as const).map((tx, idx) => ({
    id: `warung-spg-table-4s-s${idx + 1}`,
    minX: tx - 0.38 + DIPATI_UKUR_SHIFT_X,
    maxX: tx + 0.38 + DIPATI_UKUR_SHIFT_X,
    minZ: -19.51,
    maxZ: -18.23,
  })),
  ...([-57.85, -59.65] as const).map((tx, idx) => ({
    id: `warung-spg-table-4s-n${idx + 1}`,
    minX: tx - 0.38 + DIPATI_UKUR_SHIFT_X,
    maxX: tx + 0.38 + DIPATI_UKUR_SHIFT_X,
    minZ: -23.04,
    maxZ: -21.76,
  })),
  { id: 'warung-spg-kasir', minX: -61.95 + DIPATI_UKUR_SHIFT_X, maxX: -60.75 + DIPATI_UKUR_SHIFT_X, minZ: -22.86, maxZ: -22.14 },
  { id: 'unikom-smart-building-front', minX: -58.6 + DIPATI_UKUR_SHIFT_X, maxX: -57.6 + DIPATI_UKUR_SHIFT_X, minZ: -115.6, maxZ: -66.45 },
  // Ground-level solid mass behind UNIKOM Smart Building East facade (underground B1 swaps to LAB_BASEMENT_COLLIDERS; ramps at z=-122..-115.8 & -66.2..-61.8 stay open!)
  { id: 'unikom-smart-building-core', minX: -86.0 + DIPATI_UKUR_SHIFT_X, maxX: -58.6 + DIPATI_UKUR_SHIFT_X, minZ: -115.4, maxZ: -66.6 },
  { id: 'unikom-smart-inner-garden-s', minX: -58.2 + DIPATI_UKUR_SHIFT_X, maxX: -56.0 + DIPATI_UKUR_SHIFT_X, minZ: -77.4, maxZ: -66.55 },
  { id: 'unikom-smart-inner-garden-n', minX: -58.2 + DIPATI_UKUR_SHIFT_X, maxX: -56.0 + DIPATI_UKUR_SHIFT_X, minZ: -115.6, maxZ: -105.8 },
  { id: 'unikom-miracle-building-front', minX: -59.6 + DIPATI_UKUR_SHIFT_X, maxX: -57.4 + DIPATI_UKUR_SHIFT_X, minZ: -56.0, maxZ: -23.2 },
  // Solid ground-level wings behind Gedung Miracle front facade (leaves basement underpass & ramps unobstructed!)
  { id: 'unikom-miracle-building-core', minX: -74.0 + DIPATI_UKUR_SHIFT_X, maxX: -59.4 + DIPATI_UKUR_SHIFT_X, minZ: -56.0, maxZ: -23.2 },
  { id: 'unikom-miracle-bni-atm-kiosk', minX: -57.8 + DIPATI_UKUR_SHIFT_X, maxX: -52.2 + DIPATI_UKUR_SHIFT_X, minZ: -27.3, maxZ: -23.35 },
  { id: 'unikom-miracle-bni-branch-front', minX: -57.8 + DIPATI_UKUR_SHIFT_X, maxX: -52.2 + DIPATI_UKUR_SHIFT_X, minZ: -32.2, maxZ: -27.3 },
  { id: 'unikom-miracle-bni-pylon', minX: -48.7 + DIPATI_UKUR_SHIFT_X, maxX: -48.0 + DIPATI_UKUR_SHIFT_X, minZ: -24.15, maxZ: -23.35 },
  { id: 'unikom-miracle-col-n-outer', minX: -53.6 + DIPATI_UKUR_SHIFT_X, maxX: -52.8 + DIPATI_UKUR_SHIFT_X, minZ: -52.2, maxZ: -51.4 },
  // North of UNIKOM Smart Building (shifted -1.4m North): walkable Gang Kecil (z = -126.5..-124.5), 3-story Harald Barbershop & Eatery, Cuanki cart & inDrive gantry pillars
  { id: 'unikom-north-alley-back', minX: -56.4 + DIPATI_UKUR_SHIFT_X, maxX: -55.5 + DIPATI_UKUR_SHIFT_X, minZ: -127.6, maxZ: -124.2 },
  { id: 'unikom-north-harald-building', minX: -62.4 + DIPATI_UKUR_SHIFT_X, maxX: -49.7 + DIPATI_UKUR_SHIFT_X, minZ: -136.6, maxZ: -127.4 },
  { id: 'unikom-north-cuanki-cart', minX: -49.0 + DIPATI_UKUR_SHIFT_X, maxX: -47.6 + DIPATI_UKUR_SHIFT_X, minZ: -129.0, maxZ: -126.4 },
  { id: 'dipati-indrive-gantry-pillar-w', minX: -47.7 + DIPATI_UKUR_SHIFT_X, maxX: -46.0 + DIPATI_UKUR_SHIFT_X, minZ: -136.8, maxZ: -135.2 },
  { id: 'dipati-indrive-gantry-pillar-e', minX: -31.0 + DIPATI_UKUR_SHIFT_X, maxX: -29.3 + DIPATI_UKUR_SHIFT_X, minZ: -136.8, maxZ: -135.2 },
  { id: 'unikom-monument-sign', minX: -48.55 + DIPATI_UKUR_SHIFT_X, maxX: -47.75 + DIPATI_UKUR_SHIFT_X, minZ: -59.95, maxZ: -59.15 },
  { id: 'unikom-miracle-green-wall', minX: -58.6 + DIPATI_UKUR_SHIFT_X, maxX: -51.0 + DIPATI_UKUR_SHIFT_X, minZ: -56.05, maxZ: -55.45 },
  { id: 'unikom-miracle-basement-gate', minX: -60.6 + DIPATI_UKUR_SHIFT_X, maxX: -59.95 + DIPATI_UKUR_SHIFT_X, minZ: -58.75, maxZ: -56.0 },
  { id: 'unikom-basement-planter-divider-mid', minX: -56.0 + DIPATI_UKUR_SHIFT_X, maxX: -53.2 + DIPATI_UKUR_SHIFT_X, minZ: -60.75, maxZ: -60.25 },
  { id: 'unikom-basement-planter-divider', minX: -62.8 + DIPATI_UKUR_SHIFT_X, maxX: -56.0 + DIPATI_UKUR_SHIFT_X, minZ: -61.55, maxZ: -60.25 },
  { id: 'unikom-west-sidewalk-bollard-s', minX: -45.35 + DIPATI_UKUR_SHIFT_X, maxX: -44.95 + DIPATI_UKUR_SHIFT_X, minZ: -60.7, maxZ: -60.3 },
  { id: 'unikom-west-sidewalk-bollard-n', minX: -45.35 + DIPATI_UKUR_SHIFT_X, maxX: -44.95 + DIPATI_UKUR_SHIFT_X, minZ: -63.7, maxZ: -63.3 },
  { id: 'unikom-basement-ramp-wall-n', minX: -60.2 + DIPATI_UKUR_SHIFT_X, maxX: -49.2 + DIPATI_UKUR_SHIFT_X, minZ: -66.55, maxZ: -66.2 },
  { id: 'unikom-basement-tunnel-end', minX: -75.6 + DIPATI_UKUR_SHIFT_X, maxX: -74.8 + DIPATI_UKUR_SHIFT_X, minZ: -65.6, maxZ: -62.0 },
  { id: 'unikom-north-exit-tunnel-end', minX: -68.3 + DIPATI_UKUR_SHIFT_X, maxX: -67.7 + DIPATI_UKUR_SHIFT_X, minZ: -122.2, maxZ: -118.6 },
  { id: 'unikom-north-exit-wall-n', minX: -68.0 + DIPATI_UKUR_SHIFT_X, maxX: -48.1 + DIPATI_UKUR_SHIFT_X, minZ: -124.75, maxZ: -122.25 },
  { id: 'unikom-north-out-totem', minX: -48.25 + DIPATI_UKUR_SHIFT_X, maxX: -47.25 + DIPATI_UKUR_SHIFT_X, minZ: -124.85, maxZ: -122.9 },
  { id: 'unikom-pos-satpam', minX: -51.1 + DIPATI_UKUR_SHIFT_X, maxX: -48.1 + DIPATI_UKUR_SHIFT_X, minZ: -111.9, maxZ: -109.1 },
  { id: 'unikom-planter-far', minX: -49.0 + DIPATI_UKUR_SHIFT_X, maxX: -47.45 + DIPATI_UKUR_SHIFT_X, minZ: -113.2, maxZ: -103.0 },
  // Smart Building front lawn island + 11 Cloud-Pruned Bonsais (sx = -51.4..-48.0, strictly East of curved lobby driveway!)
  { id: 'unikom-smart-bonsai-lawn-island', minX: -51.4 + DIPATI_UKUR_SHIFT_X, maxX: -48.0 + DIPATI_UKUR_SHIFT_X, minZ: -111.2, maxZ: -70.6 },
  // 5 Carved Dark-Stone Sidewalk Lion-Base Urns positioned forward on sidewalk edge aligned with chain fence (URN_X = -47.02)
  { id: 'unikom-smart-sidewalk-urn-1', minX: -47.63 + DIPATI_UKUR_SHIFT_X, maxX: -46.41 + DIPATI_UKUR_SHIFT_X, minZ: -73.4, maxZ: -72.2 },
  { id: 'unikom-smart-sidewalk-urn-2', minX: -47.63 + DIPATI_UKUR_SHIFT_X, maxX: -46.41 + DIPATI_UKUR_SHIFT_X, minZ: -82.6, maxZ: -81.4 },
  { id: 'unikom-smart-sidewalk-urn-3', minX: -47.63 + DIPATI_UKUR_SHIFT_X, maxX: -46.41 + DIPATI_UKUR_SHIFT_X, minZ: -92.0, maxZ: -90.8 },
  { id: 'unikom-smart-sidewalk-urn-4', minX: -47.63 + DIPATI_UKUR_SHIFT_X, maxX: -46.41 + DIPATI_UKUR_SHIFT_X, minZ: -101.4, maxZ: -100.2 },
  { id: 'unikom-smart-sidewalk-urn-5', minX: -47.63 + DIPATI_UKUR_SHIFT_X, maxX: -46.41 + DIPATI_UKUR_SHIFT_X, minZ: -110.8, maxZ: -109.6 },
  { id: 'unikom-miracle-col-n', minX: -53.6 + DIPATI_UKUR_SHIFT_X, maxX: -52.8 + DIPATI_UKUR_SHIFT_X, minZ: -44.1, maxZ: -43.4 },
  { id: 'unikom-miracle-col-s', minX: -53.6 + DIPATI_UKUR_SHIFT_X, maxX: -52.8 + DIPATI_UKUR_SHIFT_X, minZ: -49.6, maxZ: -48.9 },
  { id: 'unikom-miracle-bonsai-planter', minX: -52.25 + DIPATI_UKUR_SHIFT_X, maxX: -49.45 + DIPATI_UKUR_SHIFT_X, minZ: -49.85, maxZ: -43.5 },
  { id: 'unikom-miracle-north-chain', minX: -49.05 + DIPATI_UKUR_SHIFT_X, maxX: -48.65 + DIPATI_UKUR_SHIFT_X, minZ: -55.6, maxZ: -51.3 },
  { id: 'unikom-plaza-car-near', minX: -56.6 + DIPATI_UKUR_SHIFT_X, maxX: -52.4 + DIPATI_UKUR_SHIFT_X, minZ: -40.9, maxZ: -34.7 },
  { id: 'unikom-plaza-car-red-hatchback', minX: -57.3 + DIPATI_UKUR_SHIFT_X, maxX: -53.5 + DIPATI_UKUR_SHIFT_X, minZ: -43.3, maxZ: -40.7 },
  { id: 'unikom-plaza-car-hyundai', minX: -50.65 + DIPATI_UKUR_SHIFT_X, maxX: -48.45 + DIPATI_UKUR_SHIFT_X, minZ: -42.65, maxZ: -38.55 },
  { id: 'dipati-gerobak-cak-mammat', minX: -31.65 + DIPATI_UKUR_SHIFT_X, maxX: -30.55 + DIPATI_UKUR_SHIFT_X, minZ: -21.5, maxZ: -19.0 },
  { id: 'dipati-gerobak-hokiee-batagor', minX: -31.65 + DIPATI_UKUR_SHIFT_X, maxX: -30.55 + DIPATI_UKUR_SHIFT_X, minZ: -25.1, maxZ: -23.1 },
  { id: 'dipati-gerobak-soto-circlek', minX: -31.05 + DIPATI_UKUR_SHIFT_X, maxX: -29.95 + DIPATI_UKUR_SHIFT_X, minZ: -109.8, maxZ: -107.6 },
  { id: 'dipati-forklik-coffee-trike', minX: -33.05 + DIPATI_UKUR_SHIFT_X, maxX: -32.05 + DIPATI_UKUR_SHIFT_X, minZ: -75.15, maxZ: -72.85 },
  { id: 'dipati-parked-sedan-zebra', minX: -33.95 + DIPATI_UKUR_SHIFT_X, maxX: -32.15 + DIPATI_UKUR_SHIFT_X, minZ: -62.4, maxZ: -58.0 },
  { id: 'dipati-east-north-of-unikommart', minX: -29.8 + DIPATI_UKUR_SHIFT_X, maxX: -28.2 + DIPATI_UKUR_SHIFT_X, minZ: -59.0, maxZ: -14.3 },
  // Solid building mass behind Heritage Houses & SPPG Lebak Gede front fences (x = -28.2..-11.0 in local East frame)
  { id: 'dipati-east-heritage-sppg-core', minX: -28.2 + DIPATI_UKUR_SHIFT_X, maxX: -11.0 + DIPATI_UKUR_SHIFT_X, minZ: -59.0, maxZ: -14.3 },
  // Rear Bandung terracotta-roofed houses strictly North of Lab (z = -66, -50, -34, -18)
  ...([-66, -50, -34, -18] as const).map((hz, idx) => ({
    id: `dipati-east-rear-house-${idx}`,
    minX: -8.5 + DIPATI_UKUR_SHIFT_X,
    maxX: 3.5 + DIPATI_UKUR_SHIFT_X,
    minZ: hz - 6.0,
    maxZ: hz + 6.0,
  })),
  // Narrowed Forklik side alley (z = -63.8 .. -59.0): walls, kupat tahu cart, orange stall, parked white hatchback, dead-end wall
  { id: 'forklik-alley-poster-pillar', minX: -29.45 + DIPATI_UKUR_SHIFT_X, maxX: -28.35 + DIPATI_UKUR_SHIFT_X, minZ: -63.88, maxZ: -63.08 },
  { id: 'forklik-alley-north-wall', minX: -29.5 + DIPATI_UKUR_SHIFT_X, maxX: -13.9 + DIPATI_UKUR_SHIFT_X, minZ: -64.0, maxZ: -63.6 },
  { id: 'forklik-alley-south-wall', minX: -29.5 + DIPATI_UKUR_SHIFT_X, maxX: -13.9 + DIPATI_UKUR_SHIFT_X, minZ: -59.2, maxZ: -58.8 },
  { id: 'forklik-alley-east-wall', minX: -14.4 + DIPATI_UKUR_SHIFT_X, maxX: -13.9 + DIPATI_UKUR_SHIFT_X, minZ: -64.0, maxZ: -58.8 },
  { id: 'forklik-alley-kupat-cart', minX: -26.0 + DIPATI_UKUR_SHIFT_X, maxX: -24.4 + DIPATI_UKUR_SHIFT_X, minZ: -60.55, maxZ: -59.55 },
  { id: 'forklik-alley-orange-stall', minX: -22.0 + DIPATI_UKUR_SHIFT_X, maxX: -20.4 + DIPATI_UKUR_SHIFT_X, minZ: -60.3, maxZ: -59.35 },
  { id: 'forklik-alley-white-hatchback', minX: -22.4 + DIPATI_UKUR_SHIFT_X, maxX: -18.4 + DIPATI_UKUR_SHIFT_X, minZ: -63.3, maxZ: -61.8 },
  // Forklik South Notaris/Guard corner (-65.4 .. -63.8) + walkable 6.4m wide Forklik South IN driveway (-71.8 .. -65.4) + Forklik/CircleK/Jackal front (-114.7 .. -71.8)
  { id: 'dipati-east-forklik-notaris-corner', minX: -29.2 + DIPATI_UKUR_SHIFT_X, maxX: -21.0 + DIPATI_UKUR_SHIFT_X, minZ: -65.4, maxZ: -63.8 },
  { id: 'forklik-lift', minX: -22.51 + DIPATI_UKUR_SHIFT_X, maxX: -18.59 + DIPATI_UKUR_SHIFT_X, minZ: -83.14, maxZ: -81.08 },
  { id: 'forklik-driveway-south-wall', minX: -21.0 + DIPATI_UKUR_SHIFT_X, maxX: -11.5 + DIPATI_UKUR_SHIFT_X, minZ: -64.3, maxZ: -63.8 },
  { id: 'forklik-driveway-east-stop', minX: -12.6 + DIPATI_UKUR_SHIFT_X, maxX: -11.6 + DIPATI_UKUR_SHIFT_X, minZ: -72.2, maxZ: -64.0 },
  { id: 'dipati-east-forklik-side-alley-gap', minX: -29.8 + DIPATI_UKUR_SHIFT_X, maxX: -28.2 + DIPATI_UKUR_SHIFT_X, minZ: JACKAL.entry.right, maxZ: -71.8 },
  { id: 'jackal-vendors', minX: -29.8 + DIPATI_UKUR_SHIFT_X, maxX: -28.2 + DIPATI_UKUR_SHIFT_X, minZ: -114.7, maxZ: JACKAL.entry.left },
  { id: 'jackal-holidays-main-core', minX: JACKAL.front + DIPATI_UKUR_SHIFT_X, maxX: JACKAL.rear + DIPATI_UKUR_SHIFT_X, minZ: JACKAL.north, maxZ: JACKAL.south },
  { id: 'jackal-holidays-service-wall', minX: -21.8 + DIPATI_UKUR_SHIFT_X, maxX: -8.6 + DIPATI_UKUR_SHIFT_X, minZ: JACKAL.south, maxZ: -86.6 },
  { id: 'jackal-holidays-guard-post', minX: JACKAL.exit.right + DIPATI_UKUR_SHIFT_X, maxX: JACKAL.rear + DIPATI_UKUR_SHIFT_X, minZ: -111.3, maxZ: JACKAL.north },
  { id: 'jackal-holidays-front-wall-w', minX: -28.1 + DIPATI_UKUR_SHIFT_X, maxX: JACKAL.front + DIPATI_UKUR_SHIFT_X, minZ: -111.5, maxZ: JACKAL.entry.left },
  { id: 'jackal-holidays-north-wall', minX: -28.1 + DIPATI_UKUR_SHIFT_X, maxX: JACKAL.exit.left + DIPATI_UKUR_SHIFT_X, minZ: -111.4, maxZ: JACKAL.north },
  { id: 'circlek-raised-floor', minX: -28.54 + DIPATI_UKUR_SHIFT_X, maxX: JACKAL.front + DIPATI_UKUR_SHIFT_X, minZ: JACKAL.entry.right, maxZ: -89.8 },
  { id: 'forklik-rear-shear-wall', minX: -8.9 + DIPATI_UKUR_SHIFT_X, maxX: -8.2 + DIPATI_UKUR_SHIFT_X, minZ: -85.3, maxZ: -71.3 },
  { id: 'forklik-north-shear-wall', minX: -22.9 + DIPATI_UKUR_SHIFT_X, maxX: -8.3 + DIPATI_UKUR_SHIFT_X, minZ: -85.35, maxZ: -84.9 },
  { id: 'forklik-lobby-reception-core', minX: -17.1 + DIPATI_UKUR_SHIFT_X, maxX: -16.5 + DIPATI_UKUR_SHIFT_X, minZ: -81.6, maxZ: -75.2 },
  ...([-22.6, -19.2, -15.8, -12.4, -9.0] as const).flatMap((px) =>
    ([-84.8, -78.4, -72.05] as const).map((pz) => ({
      id: `forklik-col-${px}-${pz}`,
      minX: px - 0.28 + DIPATI_UKUR_SHIFT_X,
      maxX: px + 0.28 + DIPATI_UKUR_SHIFT_X,
      minZ: pz - 0.28,
      maxZ: pz + 0.28,
    }))
  ),
  { id: 'dipati-east-north-of-raden-patah', minX: -29.8 + DIPATI_UKUR_SHIFT_X, maxX: -28.2 + DIPATI_UKUR_SHIFT_X, minZ: -270.0, maxZ: TOMORO_NORTH_EDGE_Z },
  { id: 'dipati-east-tomoro-to-betuah-core', minX: -28.2 + DIPATI_UKUR_SHIFT_X, maxX: -14.0 + DIPATI_UKUR_SHIFT_X, minZ: -276.0, maxZ: TOMORO_NORTH_EDGE_Z },
  // Keep the recessed Tomoro forecourt open up to its glass entrance.
  ...[
    { id: 'gate', minX: -30.1, maxX: -29.7, minZ: -193.9 + TOMORO_SHIFT_Z, maxZ: -190.15 + TOMORO_SHIFT_Z },
    { id: 'north-wall', minX: -29.9, maxX: -21.6, minZ: -190.23 + TOMORO_SHIFT_Z, maxZ: -190.01 + TOMORO_SHIFT_Z },
    { id: 'indomaret-wall', minX: -29.9, maxX: -21.6, minZ: TOMORO_INDOMARET_SEAM_Z - .23, maxZ: TOMORO_INDOMARET_SEAM_Z },
    { id: 'cafe', minX: -21.65, maxX: -14.0, minZ: TOMORO_NORTH_EDGE_Z, maxZ: TOMORO_INDOMARET_SEAM_Z },
  ].map(({ id, minX, maxX, minZ, maxZ }) => ({
    id: 'tomoro-du95-' + id, minX: minX + DIPATI_UKUR_SHIFT_X, maxX: maxX + DIPATI_UKUR_SHIFT_X, minZ, maxZ,
  })),
  // Walkable spacious Richeese Factory paving forecourt & open South driveway (world z = -145.2 .. -125.2)
  { id: 'richeese-factory-building-front', minX: -19.8 + DIPATI_UKUR_SHIFT_X, maxX: -2.15 + DIPATI_UKUR_SHIFT_X, minZ: -145.0, maxZ: -127.7 },
  { id: 'richeese-factory-north-wall', minX: -26.8 + DIPATI_UKUR_SHIFT_X, maxX: -2.15 + DIPATI_UKUR_SHIFT_X, minZ: -145.5, maxZ: -144.9 },
  { id: 'richeese-factory-south-driveway-back', minX: -2.41 + DIPATI_UKUR_SHIFT_X, maxX: -2.15 + DIPATI_UKUR_SHIFT_X, minZ: -127.8, maxZ: -125.0 },
  { id: 'richeese-factory-parked-cars', minX: -26.6 + DIPATI_UKUR_SHIFT_X, maxX: -22.0 + DIPATI_UKUR_SHIFT_X, minZ: -144.4, maxZ: -136.7 },
  ...([-132.6, -129.8, -128.05] as const).map((cz, idx) => ({
    id: `richeese-factory-col-${idx + 1}`,
    minX: -19.25 - 0.14 + DIPATI_UKUR_SHIFT_X,
    maxX: -19.25 + 0.14 + DIPATI_UKUR_SHIFT_X,
    minZ: cz - 0.14,
    maxZ: cz + 0.14,
  })),
  { id: 'richeese-factory-standee', minX: -28.9 + DIPATI_UKUR_SHIFT_X, maxX: -28.4 + DIPATI_UKUR_SHIFT_X, minZ: -141.9, maxZ: -141.4 },
  { id: 'richeese-factory-scooters-pier', minX: -22.6 + DIPATI_UKUR_SHIFT_X, maxX: -20.9 + DIPATI_UKUR_SHIFT_X, minZ: -136.2, maxZ: -131.8 },
  { id: 'richeese-factory-scooters-driveway', minX: -20.5 + DIPATI_UKUR_SHIFT_X, maxX: -17.8 + DIPATI_UKUR_SHIFT_X, minZ: -128.0, maxZ: -125.9 },
  // Walkable spacious Indomaret Point Dipati Ukur 95 paving forecourt (world z = -161.2 .. -145.2)
  { id: 'indomaret-du-building-front', minX: -19.6 + DIPATI_UKUR_SHIFT_X, maxX: -11.8 + DIPATI_UKUR_SHIFT_X, minZ: -161.2, maxZ: -145.2 },
  { id: 'indomaret-du-north-wall', minX: -28.8 + DIPATI_UKUR_SHIFT_X, maxX: -11.8 + DIPATI_UKUR_SHIFT_X, minZ: -161.4, maxZ: -160.9 },
  { id: 'indomaret-du-pole-sign', minX: -29.3 + DIPATI_UKUR_SHIFT_X, maxX: -28.3 + DIPATI_UKUR_SHIFT_X, minZ: -146.1, maxZ: -145.2 },
  { id: 'indomaret-du-ext-stairs', minX: -20.95 + DIPATI_UKUR_SHIFT_X, maxX: -18.55 + DIPATI_UKUR_SHIFT_X, minZ: -146.6, maxZ: -145.5 },
  ...([-158.1, -150.7, -147.2] as const).map((tz, idx) => ({
    id: `indomaret-du-table-${idx + 1}`,
    minX: -19.95 - 0.4 + DIPATI_UKUR_SHIFT_X,
    maxX: -19.95 + 0.4 + DIPATI_UKUR_SHIFT_X,
    minZ: tz - 0.4,
    maxZ: tz + 0.4,
  })),
  { id: 'indomaret-du-north-pavilion', minX: -26.2 + DIPATI_UKUR_SHIFT_X, maxX: -21.2 + DIPATI_UKUR_SHIFT_X, minZ: -161.0, maxZ: -158.0 },
  { id: 'indomaret-du-scooters-north', minX: -25.8 + DIPATI_UKUR_SHIFT_X, maxX: -22.6 + DIPATI_UKUR_SHIFT_X, minZ: -157.8, maxZ: -153.8 },
  { id: 'indomaret-du-scooters-south', minX: -25.0 + DIPATI_UKUR_SHIFT_X, maxX: -22.6 + DIPATI_UKUR_SHIFT_X, minZ: -151.0, maxZ: -146.4 },
  { id: 'indomaret-du-scooters-pole', minX: -28.3 + DIPATI_UKUR_SHIFT_X, maxX: -26.7 + DIPATI_UKUR_SHIFT_X, minZ: -148.0, maxZ: -145.8 },
  // 2 photo-matched South colonial villa Staghorn-fern Angsana tree trunks (KampusDagoSouthSideBuilder.ts)
  ...([
    77.5 + KAMPUS_DAGO_FRONT_SHIFT_Z,
    65.5 + KAMPUS_DAGO_FRONT_SHIFT_Z,
  ] as const).map((tz, idx) => ({
    id: `kampus-dago-south-villa-tree-${idx}`,
    minX: -30.55 - 0.44 + DIPATI_UKUR_SHIFT_X,
    maxX: -30.55 + 0.44 + DIPATI_UKUR_SHIFT_X,
    minZ: tz - 0.44,
    maxZ: tz + 0.44,
  })),
  // Jl. Dipati Ukur roadside Angsana tree trunks (tight ±0.34m AABBs keeping sidewalks walkable around every trunk)
  ...([
    32.6,
    15.8,
    2.8,
    -11.5,
    -17.0,
    -22.4,
    -29.2,
    -46.4,
    -59.2,
    -73.8,
    -84.8,
    -92.6,
    -102.5,
    -113.4,
    -125.0,
    -143.6,
    -158,
    -175.8,
    -218,
    -268,
  ] as const).map((tz, idx) => ({
    id: `dipati-east-tree-${idx}`,
    minX: -30.25 - 0.34 + DIPATI_UKUR_SHIFT_X,
    maxX: -30.25 + 0.34 + DIPATI_UKUR_SHIFT_X,
    minZ: tz - 0.34,
    maxZ: tz + 0.34,
  })),
  // 2 photo-exact sidewalk planter tree trunks fronting THE RARAY Sae & Four C's Cafe directly across from LaundryDay
  ...([-204.3, -195.8] as const).map((tz, idx) => ({
    id: `raraysae-fourcs-tree-${idx}`,
    minX: -30.55 - 0.34 + DIPATI_UKUR_SHIFT_X,
    maxX: -30.55 + 0.34 + DIPATI_UKUR_SHIFT_X,
    minZ: tz - 0.34,
    maxZ: tz + 0.34,
  })),
  // 4 photo-exact sidewalk planter tree trunks fronting the colonial white villa estate opposite Warmindo Betuah (driveway -232..-238.4 clear)
  ...([-229.6, -239.8, -250.2, -259.6] as const).map((tz, idx) => ({
    id: `betuah-opposite-estate-tree-${idx}`,
    minX: -30.55 - 0.34 + DIPATI_UKUR_SHIFT_X,
    maxX: -30.55 + 0.34 + DIPATI_UKUR_SHIFT_X,
    minZ: tz - 0.34,
    maxZ: tz + 0.34,
  })),
  ...([70, -172, -213.5, -221.5, -226.5] as const).map((tz, idx) => ({
    id: `dipati-west-tree-${idx}`,
    minX: -46.65 - 0.34 + DIPATI_UKUR_SHIFT_X,
    maxX: -46.65 + 0.34 + DIPATI_UKUR_SHIFT_X,
    minZ: tz - 0.34,
    maxZ: tz + 0.34,
  })),
  // West shophouses split cleanly around walk-in Warkop Suka Rasa (-146.2..-143.05) & real 3D Warmindo Betuah (-265.6..-252.4)
  // Ground-level perimeter walls of the black steel NSP stair tower (leaves South-East ground entry sx=-49.55..-48.20, z=-137.4..-136.3 wide open!)
  { id: 'dipati-west-nsp-stairs-west', minX: -52.0 + DIPATI_UKUR_SHIFT_X, maxX: -49.65 + DIPATI_UKUR_SHIFT_X, minZ: -140.05, maxZ: -136.6 },
  { id: 'dipati-west-nsp-stairs-north', minX: -49.65 + DIPATI_UKUR_SHIFT_X, maxX: -48.1 + DIPATI_UKUR_SHIFT_X, minZ: -140.15, maxZ: -139.85 },
  { id: 'dipati-west-nsp-stairs-east', minX: -48.3 + DIPATI_UKUR_SHIFT_X, maxX: -48.05 + DIPATI_UKUR_SHIFT_X, minZ: -140.05, maxZ: -137.45 },
  // Restored kampung gang dead-end back wall (Kost Premium NSP lives on Lantai 2 & 3 above Harald Barbershop, NOT in the gang!)
  { id: 'dipati-west-nsp-gang-back', minX: -56.4 + DIPATI_UKUR_SHIFT_X, maxX: -55.4 + DIPATI_UKUR_SHIFT_X, minZ: -141.9, maxZ: -139.8 },
  // Walk-in Warkop Suka Rasa (world z = -146.23 .. -143.03; center dining aisle z = -145.20 .. -144.06 open)
  { id: 'warkop-suka-rasa-stair-gate', minX: -55.8 + DIPATI_UKUR_SHIFT_X, maxX: -47.7 + DIPATI_UKUR_SHIFT_X, minZ: -143.05, maxZ: -141.65 },
  { id: 'warkop-suka-rasa-rear-counter', minX: -55.8 + DIPATI_UKUR_SHIFT_X, maxX: -53.55 + DIPATI_UKUR_SHIFT_X, minZ: -146.3, maxZ: -143.0 },
  ...([-48.95, -50.55, -52.15] as const).map((tx, idx) => ({
    id: `warkop-suka-rasa-table-l${idx + 1}`,
    minX: tx - 0.34 + DIPATI_UKUR_SHIFT_X,
    maxX: tx + 0.34 + DIPATI_UKUR_SHIFT_X,
    minZ: -144.06,
    maxZ: -143.14,
  })),
  ...([-48.95, -50.55, -52.15] as const).map((tx, idx) => ({
    id: `warkop-suka-rasa-table-r${idx + 1}`,
    minX: tx - 0.34 + DIPATI_UKUR_SHIFT_X,
    maxX: tx + 0.34 + DIPATI_UKUR_SHIFT_X,
    minZ: -146.12,
    maxZ: -145.2,
  })),
  { id: 'warkop-suka-rasa-scooters-s', minX: -48.1 + DIPATI_UKUR_SHIFT_X, maxX: -46.85 + DIPATI_UKUR_SHIFT_X, minZ: -144.15, maxZ: -142.0 },
  { id: 'warkop-suka-rasa-scooters-n', minX: -48.1 + DIPATI_UKUR_SHIFT_X, maxX: -46.85 + DIPATI_UKUR_SHIFT_X, minZ: -146.55, maxZ: -145.1 },
  // Walk-in Kebab Monster (world z = -154.6 .. -147.2; open monster-mouth doorway z = -152.5 .. -150.7)
  { id: 'dipati-west-between-warkop-and-kebab', minX: -53.8 + DIPATI_UKUR_SHIFT_X, maxX: -47.5 + DIPATI_UKUR_SHIFT_X, minZ: -150.7, maxZ: -146.2 },
  { id: 'kebab-monster-north-front-wall', minX: -49.0 + DIPATI_UKUR_SHIFT_X, maxX: -47.7 + DIPATI_UKUR_SHIFT_X, minZ: -154.6, maxZ: -152.5 },
  { id: 'kebab-monster-rear-wall', minX: -54.0 + DIPATI_UKUR_SHIFT_X, maxX: -53.2 + DIPATI_UKUR_SHIFT_X, minZ: -154.6, maxZ: -148.8 },
  { id: 'kebab-monster-service-counter', minX: -53.3 + DIPATI_UKUR_SHIFT_X, maxX: -50.65 + DIPATI_UKUR_SHIFT_X, minZ: -154.4, maxZ: -151.85 },
  { id: 'kebab-monster-north-interior-wall', minX: -54.0 + DIPATI_UKUR_SHIFT_X, maxX: -48.2 + DIPATI_UKUR_SHIFT_X, minZ: -154.7, maxZ: -154.35 },
  { id: 'kebab-monster-green-sign-pole', minX: -47.72 + DIPATI_UKUR_SHIFT_X, maxX: -47.38 + DIPATI_UKUR_SHIFT_X, minZ: -153.82, maxZ: -153.48 },
  { id: 'kebab-monster-scooters-n', minX: -48.1 + DIPATI_UKUR_SHIFT_X, maxX: -46.85 + DIPATI_UKUR_SHIFT_X, minZ: -154.4, maxZ: -152.7 },
  // Walk-in Mixue + Pahlawan Gadget (world z = -160.6 .. -154.6; open porch & center glass doorway z = -158.45 .. -156.75)
  { id: 'mixue-bar-table-south', minX: -51.4 + DIPATI_UKUR_SHIFT_X, maxX: -48.3 + DIPATI_UKUR_SHIFT_X, minZ: -155.7, maxZ: -154.7 },
  { id: 'mixue-bar-table-north', minX: -51.4 + DIPATI_UKUR_SHIFT_X, maxX: -48.3 + DIPATI_UKUR_SHIFT_X, minZ: -160.5, maxZ: -159.5 },
  { id: 'mixue-glass-front-south', minX: -51.9 + DIPATI_UKUR_SHIFT_X, maxX: -51.45 + DIPATI_UKUR_SHIFT_X, minZ: -156.75, maxZ: -154.7 },
  { id: 'mixue-glass-front-north', minX: -51.9 + DIPATI_UKUR_SHIFT_X, maxX: -51.45 + DIPATI_UKUR_SHIFT_X, minZ: -160.5, maxZ: -158.45 },
  { id: 'mixue-rear-counter', minX: -56.0 + DIPATI_UKUR_SHIFT_X, maxX: -53.4 + DIPATI_UKUR_SHIFT_X, minZ: -160.5, maxZ: -154.7 },
  { id: 'mixue-party-wall-north', minX: -56.0 + DIPATI_UKUR_SHIFT_X, maxX: -48.0 + DIPATI_UKUR_SHIFT_X, minZ: -160.75, maxZ: -160.45 },
  { id: 'mixue-no-parking-cones', minX: -48.1 + DIPATI_UKUR_SHIFT_X, maxX: -47.2 + DIPATI_UKUR_SHIFT_X, minZ: -160.3, maxZ: -158.45 },
  { id: 'mixue-red-pole', minX: -47.52 + DIPATI_UKUR_SHIFT_X, maxX: -47.12 + DIPATI_UKUR_SHIFT_X, minZ: -160.68, maxZ: -160.28 },
  { id: 'mixue-scooters-s', minX: -48.1 + DIPATI_UKUR_SHIFT_X, maxX: -46.85 + DIPATI_UKUR_SHIFT_X, minZ: -156.7, maxZ: -154.75 },
  // Walk-in Hannara (L2) + Soto Padang Uda Ujang (L1) (world z = -166.6 .. -160.6; open center entrance & dining aisle z = -164.45 .. -162.8)
  { id: 'uda-ujang-front-table-south', minX: -49.85 + DIPATI_UKUR_SHIFT_X, maxX: -48.45 + DIPATI_UKUR_SHIFT_X, minZ: -162.7, maxZ: -161.0 },
  { id: 'uda-ujang-front-table-north', minX: -49.85 + DIPATI_UKUR_SHIFT_X, maxX: -48.45 + DIPATI_UKUR_SHIFT_X, minZ: -166.2, maxZ: -164.5 },
  { id: 'uda-ujang-interior-tables-south', minX: -53.8 + DIPATI_UKUR_SHIFT_X, maxX: -51.1 + DIPATI_UKUR_SHIFT_X, minZ: -162.8, maxZ: -160.8 },
  { id: 'uda-ujang-interior-table-north', minX: -53.2 + DIPATI_UKUR_SHIFT_X, maxX: -51.4 + DIPATI_UKUR_SHIFT_X, minZ: -166.3, maxZ: -164.5 },
  { id: 'uda-ujang-rear-kitchen', minX: -56.6 + DIPATI_UKUR_SHIFT_X, maxX: -54.5 + DIPATI_UKUR_SHIFT_X, minZ: -166.5, maxZ: -160.7 },
  { id: 'uda-ujang-party-wall-north', minX: -56.6 + DIPATI_UKUR_SHIFT_X, maxX: -47.6 + DIPATI_UKUR_SHIFT_X, minZ: -166.75, maxZ: -166.45 },
  { id: 'uda-ujang-front-scooter', minX: -48.2 + DIPATI_UKUR_SHIFT_X, maxX: -46.9 + DIPATI_UKUR_SHIFT_X, minZ: -166.15, maxZ: -164.75 },
  { id: 'uda-ujang-green-cone', minX: -47.15 + DIPATI_UKUR_SHIFT_X, maxX: -46.65 + DIPATI_UKUR_SHIFT_X, minZ: -161.6, maxZ: -161.1 },
  // Walk-in Aragon Transport (L1) + Nusa Kamera (L2) + Stacked Sign Tower & Blue-Umbrella Snack Cart (world z = -174.6 .. -166.6)
  { id: 'aragon-hiace-van', minX: -51.85 + DIPATI_UKUR_SHIFT_X, maxX: -46.9 + DIPATI_UKUR_SHIFT_X, minZ: -170.85, maxZ: -168.85 },
  { id: 'aragon-garage-rear', minX: -56.2 + DIPATI_UKUR_SHIFT_X, maxX: -53.2 + DIPATI_UKUR_SHIFT_X, minZ: -172.5, maxZ: -166.7 },
  { id: 'aragon-left-moto-and-sign', minX: -51.6 + DIPATI_UKUR_SHIFT_X, maxX: -47.4 + DIPATI_UKUR_SHIFT_X, minZ: -167.8, maxZ: -166.75 },
  // Walkable open-sky Gang Kecil beside Nusa Kamera (z = -174.6 .. -172.6; clear entry z = -174.38 .. -173.38, deep to x = -58.45)
  { id: 'nusa-gang-south-wall', minX: -58.8 + DIPATI_UKUR_SHIFT_X, maxX: -48.0 + DIPATI_UKUR_SHIFT_X, minZ: -172.8, maxZ: -172.45 },
  { id: 'aragon-sign-tower-and-cart', minX: -48.8 + DIPATI_UKUR_SHIFT_X, maxX: -47.25 + DIPATI_UKUR_SHIFT_X, minZ: -173.38, maxZ: -172.65 },
  { id: 'nusa-gang-north-pole-plinth', minX: -47.72 + DIPATI_UKUR_SHIFT_X, maxX: -47.22 + DIPATI_UKUR_SHIFT_X, minZ: -174.72, maxZ: -174.38 },
  { id: 'nusa-gang-north-wall', minX: -58.8 + DIPATI_UKUR_SHIFT_X, maxX: -48.0 + DIPATI_UKUR_SHIFT_X, minZ: -174.75, maxZ: -174.45 },
  { id: 'nusa-gang-rear-gate', minX: -59.0 + DIPATI_UKUR_SHIFT_X, maxX: -58.45 + DIPATI_UKUR_SHIFT_X, minZ: -174.75, maxZ: -172.45 },
  // Walk-in KABOBS Premium Kebab + RedDoorz Plus + KOST PREMIUM NSP Blue ACP Tower (world z = -194.6 .. -174.6; open center walk-in z = -184.0 .. -181.6)
  { id: 'kabobs-transformer-fence', minX: -56.0 + DIPATI_UKUR_SHIFT_X, maxX: -47.5 + DIPATI_UKUR_SHIFT_X, minZ: -177.9, maxZ: -174.65 },
  { id: 'kabobs-kitchen-window-south', minX: -52.2 + DIPATI_UKUR_SHIFT_X, maxX: -50.4 + DIPATI_UKUR_SHIFT_X, minZ: -181.35, maxZ: -177.9 },
  { id: 'kabobs-order-counter', minX: -56.2 + DIPATI_UKUR_SHIFT_X, maxX: -53.2 + DIPATI_UKUR_SHIFT_X, minZ: -187.5, maxZ: -177.9 },
  { id: 'kabobs-bar-stools-north', minX: -52.2 + DIPATI_UKUR_SHIFT_X, maxX: -50.35 + DIPATI_UKUR_SHIFT_X, minZ: -187.5, maxZ: -184.1 },
  { id: 'kabobs-nsp-lobby-and-tower', minX: -56.2 + DIPATI_UKUR_SHIFT_X, maxX: -47.5 + DIPATI_UKUR_SHIFT_X, minZ: -194.6, maxZ: -187.5 },
  { id: 'kabobs-scooters-south', minX: -49.5 + DIPATI_UKUR_SHIFT_X, maxX: -47.3 + DIPATI_UKUR_SHIFT_X, minZ: -181.5, maxZ: -178.0 },
  { id: 'kabobs-scooters-north', minX: -49.5 + DIPATI_UKUR_SHIFT_X, maxX: -47.3 + DIPATI_UKUR_SHIFT_X, minZ: -187.8, maxZ: -184.5 },
  // Walk-in REZ Haircut & Shaves barbershop (world z = -200.4 .. -194.6; open entrance z = -199.6 .. -197.8)
  { id: 'rez-south-frame-and-bench', minX: -50.6 + DIPATI_UKUR_SHIFT_X, maxX: -48.4 + DIPATI_UKUR_SHIFT_X, minZ: -197.3, maxZ: -194.7 },
  { id: 'rez-south-post-and-sign', minX: -48.5 + DIPATI_UKUR_SHIFT_X, maxX: -47.2 + DIPATI_UKUR_SHIFT_X, minZ: -195.45, maxZ: -194.7 },
  { id: 'rez-scooters', minX: -48.4 + DIPATI_UKUR_SHIFT_X, maxX: -47.2 + DIPATI_UKUR_SHIFT_X, minZ: -197.6, maxZ: -195.5 },
  { id: 'rez-glass-front-south', minX: -50.85 + DIPATI_UKUR_SHIFT_X, maxX: -50.45 + DIPATI_UKUR_SHIFT_X, minZ: -197.8, maxZ: -194.7 },
  { id: 'rez-rear-barber-stations', minX: -55.6 + DIPATI_UKUR_SHIFT_X, maxX: -52.8 + DIPATI_UKUR_SHIFT_X, minZ: -200.3, maxZ: -194.7 },
  { id: 'rez-north-wall', minX: -55.6 + DIPATI_UKUR_SHIFT_X, maxX: -50.6 + DIPATI_UKUR_SHIFT_X, minZ: -200.55, maxZ: -200.25 },
  // Walk-in LaundryDay shop (world z = -206.0 .. -200.4; open walk-in center z = -204.8 .. -202.0 up to 3 blue stools)
  { id: 'laundryday-scooter-south', minX: -49.2 + DIPATI_UKUR_SHIFT_X, maxX: -47.6 + DIPATI_UKUR_SHIFT_X, minZ: -201.95, maxZ: -200.65 },
  { id: 'laundryday-stools-and-counter', minX: -55.6 + DIPATI_UKUR_SHIFT_X, maxX: -51.45 + DIPATI_UKUR_SHIFT_X, minZ: -205.8, maxZ: -200.6 },
  { id: 'laundryday-gate-north', minX: -50.6 + DIPATI_UKUR_SHIFT_X, maxX: -49.6 + DIPATI_UKUR_SHIFT_X, minZ: -205.85, maxZ: -204.85 },
  { id: 'laundryday-north-wall', minX: -55.6 + DIPATI_UKUR_SHIFT_X, maxX: -50.6 + DIPATI_UKUR_SHIFT_X, minZ: -206.15, maxZ: -205.85 },
  // Walk-in Kue Pukis Kota Baru kiosk (world z = -211.6 .. -206.0; open walk-in entry past South end of cart at z = -206.75)
  { id: 'pukis-showcase-cart', minX: -48.9 + DIPATI_UKUR_SHIFT_X, maxX: -47.65 + DIPATI_UKUR_SHIFT_X, minZ: -209.95, maxZ: -207.35 },
  { id: 'pukis-north-steps-and-pillar', minX: -50.6 + DIPATI_UKUR_SHIFT_X, maxX: -47.7 + DIPATI_UKUR_SHIFT_X, minZ: -211.55, maxZ: -210.15 },
  { id: 'pukis-rear-baking-counter', minX: -55.6 + DIPATI_UKUR_SHIFT_X, maxX: -52.8 + DIPATI_UKUR_SHIFT_X, minZ: -211.5, maxZ: -206.1 },
  { id: 'pukis-north-wall', minX: -55.6 + DIPATI_UKUR_SHIFT_X, maxX: -50.4 + DIPATI_UKUR_SHIFT_X, minZ: -211.75, maxZ: -211.45 },
  { id: 'dipati-west-north-of-harald-south', minX: -52.0 + DIPATI_UKUR_SHIFT_X, maxX: -47.2 + DIPATI_UKUR_SHIFT_X, minZ: -234.2, maxZ: -211.6 },
  // Ends at the South wall of Akhbar Printing (z = -252.8); the Dokter Gigi -> Gadai row beyond it has its own
  // per-wall colliders (akhbarToGadaiLayout.ts) so its forecourt, dining terrace and shop are walkable.
  { id: 'dipati-west-north-of-harald-north', minX: -52.0 + DIPATI_UKUR_SHIFT_X, maxX: -47.2 + DIPATI_UKUR_SHIFT_X, minZ: -252.8, maxZ: -245.0 },
  // Parked scooter clusters matched 1:1 to betuahParking.ts 8 conblock motorcycles (center walkway -241.55..-237.65 wide open, zero road spillover!)
  { id: 'betuah-apron-scooters-south', minX: -47.55 + DIPATI_UKUR_SHIFT_X, maxX: -45.65 + DIPATI_UKUR_SHIFT_X, minZ: -237.65, maxZ: -233.65 },
  { id: 'betuah-apron-scooters-north', minX: -47.55 + DIPATI_UKUR_SHIFT_X, maxX: -45.65 + DIPATI_UKUR_SHIFT_X, minZ: -245.35, maxZ: -241.55 },
  // Walkable Jl. Raden Patah East branch bounds SEJAJAR 1:1 with UNIKOM North OUT ramp (z = -123.7 .. -114.7, center -119.2)
  { id: 'raden-patah-north-curb', minX: -29.8 + DIPATI_UKUR_SHIFT_X, maxX: -11.5 + DIPATI_UKUR_SHIFT_X, minZ: -125.6, maxZ: -123.7 },
  { id: 'raden-patah-south-curb', minX: -29.8 + DIPATI_UKUR_SHIFT_X, maxX: -11.5 + DIPATI_UKUR_SHIFT_X, minZ: -114.7, maxZ: -112.8 },
  { id: 'raden-patah-parked-suv', minX: -29.9 + DIPATI_UKUR_SHIFT_X, maxX: -25.7 + DIPATI_UKUR_SHIFT_X, minZ: -123.4, maxZ: -121.4 },
  { id: 'hits-radio-annex-building-north', minX: -23.38, maxX: -21.55, minZ: 10.35, maxZ: 13.6 },
  { id: 'hits-radio-annex-building', minX: -23.38, maxX: -20.2, minZ: 13.6, maxZ: 19.15 },
  { id: 'hits-radio-annex-car-south', minX: -27.45, maxX: -23.22, minZ: 16.6, maxZ: 18.4 },
  // Hollow walk-in Unikommart (Alfamart) storefront (aligned at x = -23.2; open double glass doorway z = -5.95..-3.75) + roomy denah unikomart fixtures
  { id: 'unikommart-wall-front-north', minX: -23.62, maxX: -23.05, minZ: -13.4, maxZ: -5.95 },
  { id: 'unikommart-wall-front-south', minX: -23.62, maxX: -23.05, minZ: -3.75, maxZ: 3.6 },
  { id: 'unikommart-wall-back', minX: -16.1, maxX: -15.6, minZ: -13.5, maxZ: 3.7 },
  { id: 'unikommart-wall-north', minX: -23.62, maxX: -15.6, minZ: -13.5, maxZ: -13.1 },
  { id: 'unikommart-wall-south', minX: -23.62, maxX: -15.6, minZ: 3.3, maxZ: 3.7 },
  { id: 'unikommart-kasir', minX: -22.8, maxX: -20.7, minZ: -11.95, maxZ: -11.25 },
  { id: 'unikommart-chiller-front', minX: -22.95, maxX: -22.4, minZ: -9.6, maxZ: -7.0 },
  { id: 'unikommart-rak-front-south', minX: -23.02, maxX: -22.62, minZ: -2.1, maxZ: 3.1 },
  { id: 'unikommart-rak-mid-south', minX: -21.25, maxX: -20.87, minZ: -2.0, maxZ: 3.1 },
  { id: 'unikommart-kulkas', minX: -19.45, maxX: -18.65, minZ: -1.85, maxZ: 3.15 },
  { id: 'unikommart-rak-gondola-1', minX: -19.6, maxX: -17.25, minZ: -13.05, maxZ: -12.55 },
  { id: 'unikommart-rak-gondola-2', minX: -19.6, maxX: -17.35, minZ: -9.05, maxZ: -8.45 },
  { id: 'unikommart-rak-gondola-3', minX: -19.6, maxX: -17.35, minZ: -5.25, maxZ: -4.65 },
  { id: 'unikommart-rak-gondola-4', minX: -19.6, maxX: -17.35, minZ: -2.4, maxZ: -1.88 },
  { id: 'unikommart-terrace-cafe-furniture', minX: -24.32, maxX: -23.62, minZ: -0.82, maxZ: 0.92 },
  { id: 'unikommart-porch-bin', minX: -24.18, maxX: -23.7, minZ: -8.0, maxZ: -7.5 },
  { id: 'unikommart-porch-crates', minX: -24.18, maxX: -23.7, minZ: -12.75, maxZ: -11.85 },
  { id: 'unikommart-bamboo-gazebos', minX: -31.6, maxX: -26.75, minZ: -13.7, maxZ: -11.8 },
  { id: 'unikommart-pylon-sign', minX: -32.45, maxX: -31.85, minZ: -14.2, maxZ: -12.3 },
  { id: 'unikommart-sidewalk-planter-n', minX: -34.08, maxX: -32.78, minZ: -13.25, maxZ: -9.75 },
  { id: 'unikommart-sidewalk-planter-s', minX: -34.08, maxX: -32.78, minZ: 1.15, maxZ: 4.45 },
  { id: 'unikommart-utility-poles', minX: -33.65, maxX: -33.05, minZ: -8.9, maxZ: -8.1 },
  { id: 'unikommart-dining-pavilion', minX: -25.1, maxX: -23.2, minZ: 3.6, maxZ: 10.5 },
  { id: 'unikommart-apron-north-bound', minX: -29.8 + DIPATI_UKUR_SHIFT_X, maxX: -23.6, minZ: -14.5, maxZ: -14.0 },
  { id: 'unikommart-parked-suv', minX: -29.6, maxX: -25.2, minZ: 0.1, maxZ: 2.0 },
  { id: 'unikommart-parked-xpander', minX: -29.2, maxX: -24.6, minZ: 4.5, maxZ: 6.7 },
  { id: 'unikommart-parked-avanza', minX: -29.1, maxX: -24.7, minZ: 7.7, maxZ: 9.9 },
  { id: 'unikommart-parked-whitesuv', minX: -30.4, maxX: -26.2, minZ: -4.0, maxZ: -2.1 },
  { id: 'unikommart-parked-scooters', minX: -29.1, maxX: -26.5, minZ: -10.9, maxZ: -8.7 },
  // Dipati Ukur East, West & Jl. Raden Patah Angsana street tree trunks (matches DagoToUnikomStreetBuilder exact stops)
  ...([
    32.6, 15.8, 2.8, -11.5, -17.0, -22.4, -29.2, -46.4, -59.2, -73.8, -84.8, -90.56, -103.15,
    -113.4, -125.0, -143.6, -158, -175.8, -218, -268,
  ] as const).map((tz, idx) => ({
    id: `dipati-east-corridor-tree-${idx}`,
    minX: -30.51 + DIPATI_UKUR_SHIFT_X,
    maxX: -29.99 + DIPATI_UKUR_SHIFT_X,
    minZ: tz - 0.26,
    maxZ: tz + 0.26,
  })),
  ...([70, -172, -213.5, -221.5, -226.5] as const).map((tz, idx) => ({
    id: `dipati-west-corridor-tree-${idx}`,
    minX: -46.91 + DIPATI_UKUR_SHIFT_X,
    maxX: -46.39 + DIPATI_UKUR_SHIFT_X,
    minZ: tz - 0.26,
    maxZ: tz + 0.26,
  })),
  ...RADEN_PATAH_TREES.flatMap(({ north, south }, idx) => [
    {
      id: `raden-patah-tree-n-${idx}`,
      minX: north - 0.26 + DIPATI_UKUR_SHIFT_X,
      maxX: north + 0.26 + DIPATI_UKUR_SHIFT_X,
      minZ: -125.46,
      maxZ: -124.94,
    },
    {
      id: `raden-patah-tree-s-${idx}`,
      minX: south - 0.26 + DIPATI_UKUR_SHIFT_X,
      maxX: south + 0.26 + DIPATI_UKUR_SHIFT_X,
      minZ: -113.46,
      maxZ: -112.94,
    },
  ]),
  { id: 'dipati-east-south-of-gate', minX: -29.8 + DIPATI_UKUR_SHIFT_X, maxX: -28.2 + DIPATI_UKUR_SHIFT_X, minZ: 49.4 + KAMPUS_DAGO_FRONT_SHIFT_Z, maxZ: 84.5 + KAMPUS_DAGO_FRONT_SHIFT_Z },
  // Colonial South Villa main masonry body behind East front fence (x = -21.8..-11.6, z = 63.7+KZ..77.5+KZ; keeps z < 63.7+KZ courtyard parking clear!)
  { id: 'dipati-east-south-villa-core', minX: -21.8, maxX: -11.6, minZ: 63.7 + KAMPUS_DAGO_FRONT_SHIFT_Z, maxZ: 77.5 + KAMPUS_DAGO_FRONT_SHIFT_Z },
  // L1 wings, veranda, trees and parked bikes leave a through route to the Juanda booths.
  ...kamdagPlan.solids,
  // East sidewalk PJU streetlamps & utility pole trunks along Straight Dipati Ukur corridor (x=-31.82 / -30.55 + DIPATI_UKUR_SHIFT_X)
  ...([-270.0, -246.0, -222.0, -174.0, -162.5, -124.4, -113.4, -89.5, -60.0, -32.0, -18.0, -8.5, 22.0, 54.0, 82.0] as const).map((pz, idx) => ({
    id: `dipati-east-util-pole-${idx}`,
    minX: -30.75 + DIPATI_UKUR_SHIFT_X,
    maxX: -30.35 + DIPATI_UKUR_SHIFT_X,
    minZ: pz - 0.2,
    maxZ: pz + 0.2,
  })),
  ...([-264, -244.6, -218, -192.5, -174, -152, -127.0, -113.5, -108, -86, -64, -42, -16.5, 2, 24, 68] as const).map((lz, idx) => ({
    id: `dipati-east-pju-lamp-${idx}`,
    minX: -32.02 + DIPATI_UKUR_SHIFT_X,
    maxX: -31.62 + DIPATI_UKUR_SHIFT_X,
    minZ: lz - 0.2,
    maxZ: lz + 0.2,
  })),
  { id: 'courtyard-bound-south-wall', minX: -26.0, maxX: 23.4 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 38.8 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH, maxZ: 40.5 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH },
  // East KELAS front scooter row & rope divider (starts at worldZ = 37.0 leaving 3.4m flat mouth from tanjakan onto LAPANG PARKIR!)
  { id: 'courtyard-east-front-scooters', minX: 15.2, maxX: 17.45, minZ: 15.0 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 24.4 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
  // Blue staircase side parapets guiding player cleanly up the 15 steps into L2 skybridge
  { id: 'courtyard-blue-stair-parapet-n', minX: 18.8 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 21.6 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 22.68 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 22.98 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
  { id: 'courtyard-blue-stair-parapet-s', minX: 18.8 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 21.6 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 24.72 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 25.02 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
  // Limit headroom below the rising stair. Upstairs uses separate colliders.
  { id: 'kamdag-stair-soffit', minX: COURTYARD_BLUE_STAIR_BOUNDS.maxX - 1.16,
    maxX: COURTYARD_BLUE_STAIR_BOUNDS.maxX - 1, minZ: COURTYARD_BLUE_STAIR_BOUNDS.minZ,
    maxZ: COURTYARD_BLUE_STAIR_BOUNDS.maxZ },
  // Rear terrace scooter parked beside breezeway stairs
  { id: 'courtyard-east-breezeway-bike', minX: 17.9 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 19.8 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 21.25 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 22.45 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
  // Only the north wall of the WC wing is solid here. The rest is open below the bridge.
  { id: 'courtyard-wc-north-end', minX: 20.1 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 27.4 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 29.5 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 30.22 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
  // Restroom front parked scooter row — leaves spacious walkway x: 17.45..22.7 clear & stops before SE L-corner!
  { id: 'courtyard-restroom-front-scooters', minX: 15.2, maxX: 17.45, minZ: 28.4 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 34.4 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
  // Restroom Wing back & south structural walls (extended cleanly to expanded South wall)
  { id: 'courtyard-wc-east-back', minX: 22.85 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 27.4 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 29.5 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 39.5 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH },
  { id: 'courtyard-wc-south-end', minX: 20.1 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 27.4 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 36.18 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 39.5 + COURTYARD_SOUTH_OFFSET + COURTYARD_PARKING_EXTRA_DEPTH },
  // Front wall piers between the 4 WC doorways
  { id: 'courtyard-wc-pier-0', minX: 20.1 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 20.28 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 30.2 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 30.4 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
  { id: 'courtyard-wc-pier-1', minX: 20.1 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 20.28 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 31.3 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 31.7 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
  { id: 'courtyard-wc-pier-2', minX: 20.1 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 20.28 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 32.6 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 33.8 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
  { id: 'courtyard-wc-pier-3', minX: 20.1 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 20.28 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 34.7 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 35.1 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
  { id: 'courtyard-wc-pier-4', minX: 20.1 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 20.28 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 36.0 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 36.25 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
  // Interior partition walls separating the 4 WC stalls
  { id: 'courtyard-wc-div-01', minX: 20.1 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 22.9 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 31.46 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 31.54 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
  { id: 'courtyard-wc-div-12', minX: 20.1 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 22.9 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 33.16 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 33.24 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
  { id: 'courtyard-wc-div-23', minX: 20.1 + COURTYARD_EAST_BUILDING_OFFSET, maxX: 22.9 + COURTYARD_EAST_BUILDING_OFFSET, minZ: 34.86 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET, maxZ: 34.94 + COURTYARD_SOUTH_OFFSET + COURTYARD_EAST_WING_Z_OFFSET },
];

export const COURTYARD_WC_DOOR_COLLIDERS: readonly AabbCollider2D[] = COURTYARD_WC_STALLS.map(
  (stall) => ({
    id: `courtyard-wc-door-${stall.index}`,
    minX: stall.doorX - 0.08,
    maxX: stall.doorX + 0.08,
    minZ: stall.doorZ - stall.doorHalfWidth,
    maxZ: stall.doorZ + stall.doorHalfWidth,
  })
);

function buildL2ClassroomFurnitureColliders(
  roomCode: string,
  centerX: number,
  frontWallZ: number,
  dir: 1 | -1
): AabbCollider2D[] {
  const r = COURTYARD_RAMP_AND_CLASS_SHIFT_Z;
  const podiumX = centerX - dir * 1.25;
  const podiumZ = frontWallZ + dir * 1.35 + r;
  const list: AabbCollider2D[] = [
    {
      id: `l2-room-${roomCode}-podium`,
      minX: podiumX - 0.625,
      maxX: podiumX + 0.625,
      minZ: podiumZ - 0.34,
      maxZ: podiumZ + 0.34,
    },
  ];
  const deskCols = [centerX - 1.15, centerX + 1.15] as const;
  const deskOffsets = [3.05, 4.7, 6.35] as const;
  let idx = 1;
  for (const dOff of deskOffsets) {
    const rz = frontWallZ + dir * dOff + r;
    for (const cx of deskCols) {
      list.push({
        id: `l2-room-${roomCode}-desk-${idx}`,
        minX: cx - 0.66,
        maxX: cx + 0.66,
        minZ: rz - 0.31,
        maxZ: rz + 0.31,
      });
      idx += 1;
    }
  }
  return list;
}

// Dedicated L2 H-shaped Pasca Sarjana Skybridge & 5 Enterable Rooms colliders (active when player groundY >= 3.0m)
export const LAB_COURTYARD_L2_COLLIDERS: readonly AabbCollider2D[] = [
  // Skybridge West & East blue safety parapets + stairhead parapets
  { id: 'l2-skybridge-west-rail', minX: 23.1, maxX: 23.52, minZ: 46.82 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 51.55 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-stair-parapet-n', minX: 21.2, maxX: 24.0, minZ: 44.62 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 44.96 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-stair-parapet-s', minX: 21.2, maxX: 24.0, minZ: 46.76 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 47.06 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-skybridge-east-rail', minX: 27.42, maxX: 27.85, minZ: 44.32 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 51.6 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  // Left Wing outer perimeter, Left TERAS South rail east of bridge, partition & corridor doorways (KELAS 201 & 202)
  { id: 'l2-left-wall-north', minX: 24.2, maxX: 36.2, minZ: 33.4 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 33.86 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-left-wall-west', minX: 24.2, maxX: 24.64, minZ: 33.5 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 44.5 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-left-wall-east', minX: 35.8, maxX: 36.2, minZ: 33.5 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 44.5 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-left-teras-south-rail', minX: 27.55, maxX: 36.1, minZ: 44.2 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 44.56 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-left-partition', minX: 30.05, maxX: 30.35, minZ: 33.6 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 41.6 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-left-corridor-w1', minX: 24.4, maxX: 26.4, minZ: 41.36 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 41.72 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-left-corridor-w2', minX: 28.0, maxX: 32.2, minZ: 41.36 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 41.72 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-left-corridor-w3', minX: 33.8, maxX: 36.0, minZ: 41.36 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 41.72 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  // Right Wing outer perimeter, Right TERAS North rail east of bridge, partitions & corridor doorways (WC, KELAS 203 & 204)
  { id: 'l2-right-wall-south', minX: 24.0, maxX: 45.4, minZ: 62.38 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 62.82 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-right-wall-west', minX: 24.0, maxX: 24.45, minZ: 51.4 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 62.8 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-right-wall-east', minX: 45.0, maxX: 45.4, minZ: 51.4 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 62.8 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-right-teras-north-rail', minX: 27.55, maxX: 45.3, minZ: 51.36 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 51.72 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-right-partition-wc', minX: 29.65, maxX: 29.95, minZ: 54.1 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 62.6 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-right-partition-203', minX: 37.35, maxX: 37.65, minZ: 54.1 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 62.6 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-right-corridor-n1', minX: 24.2, maxX: 26.2, minZ: 53.98 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 54.34 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-right-corridor-n2', minX: 27.8, maxX: 32.85, minZ: 53.98 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 54.34 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-right-corridor-n3', minX: 34.45, maxX: 40.55, minZ: 53.98 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 54.34 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-right-corridor-n4', minX: 42.15, maxX: 45.2, minZ: 53.98 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 54.34 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  // L2 Classrooms 201-204 lecturer podiums & student desks (center aisle & clickable chair approach left clear)
  ...buildL2ClassroomFurnitureColliders('201', 27.3, 33.72, 1),
  ...buildL2ClassroomFurnitureColliders('202', 33.1, 33.72, 1),
  ...buildL2ClassroomFurnitureColliders('203', 33.65, 62.38, -1),
  ...buildL2ClassroomFurnitureColliders('204', 41.35, 62.38, -1),
  // L2 WC interior cubicle divider, toilets, and ceramic washbasin vanity
  { id: 'l2-wc-cubicle-divider', minX: 27.02, maxX: 27.18, minZ: 60.2 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 62.4 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-wc-toilet-west', minX: 25.55, maxX: 26.05, minZ: 61.35 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 62.25 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-wc-toilet-east', minX: 28.15, maxX: 28.65, minZ: 61.35 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 62.25 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
  { id: 'l2-wc-vanity', minX: 24.6, maxX: 25.2, minZ: 56.45 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, maxZ: 58.55 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z },
];

export const LAB_COLLIDERS: readonly AabbCollider2D[] = [
  // Room interior perimeter walls (10.4m x 14.8m classroom)
  { id: 'wall-north', minX: -5.6, maxX: 5.6, minZ: -7.7, maxZ: -7.22 },
  { id: 'wall-south', minX: -5.6, maxX: 5.6, minZ: 7.22, maxZ: 7.7 },
  { id: 'wall-west', minX: -5.5, maxX: -5.08, minZ: -7.7, maxZ: 7.7 },
  { id: 'wall-east', minX: 5.08, maxX: 5.5, minZ: -7.7, maxZ: 7.7 },
  // Rear-right 42U server rack (tucked into South-East corner)
  { id: 'server-rack', minX: 4.24, maxX: 5.14, minZ: 6.5, maxZ: 7.36 },
  // Rear-right wooden storage cabinet (lemari kayu beside server rack)
  { id: 'wooden-cabinet', minX: 2.7, maxX: 4.14, minZ: 6.68, maxZ: 7.36 },
  // Front-right lecturer desk & chair (meja dosen)
  { id: 'lecturer-desk', minX: 2.75, maxX: 4.55, minZ: -7.2, maxZ: -5.75 },
  { id: 'utp-bench', minX: -4.95, maxX: -2.85, minZ: -7.29, maxZ: -6.45 },
  // 16 desks + 16 chairs
  ...WORKSTATION_SLOTS.flatMap<AabbCollider2D>((slot) => [
    {
      id: `desk-${slot.pcId}`,
      minX: slot.x - DESK_WIDTH / 2,
      maxX: slot.x + DESK_WIDTH / 2,
      minZ: slot.z - DESK_DEPTH / 2,
      maxZ: slot.z + DESK_DEPTH / 2,
    },
    {
      id: `chair-${slot.pcId}`,
      minX: slot.x - 0.31,
      maxX: slot.x + 0.07,
      minZ: slot.z + 0.35,
      maxZ: slot.z + 0.73,
    },
  ]),
  // Keep outdoor courtyard colliders solid even if a player closes the glass door from outside
  ...LAB_COURTYARD_COLLIDERS,
];

export const LAB_COLLIDERS_DOOR_OPEN: readonly AabbCollider2D[] = [
  ...LAB_COLLIDERS.filter((c) => c.id !== 'wall-south'),
  // South wall split around Rear-Left Glass Doorway (x: -4.34 .. -3.16)
  { id: 'wall-south-left', minX: -5.6, maxX: GLASS_DOOR_BOUNDS.x - GLASS_DOOR_BOUNDS.halfWidth, minZ: 7.22, maxZ: 7.7 },
  { id: 'wall-south-right', minX: GLASS_DOOR_BOUNDS.x + GLASS_DOOR_BOUNDS.halfWidth, maxX: 5.6, minZ: 7.22, maxZ: 7.7 },
];

export const PARKED_BIKE_COLLIDER_IDS: ReadonlySet<string> = new Set([
  'veranda-bikes-1',
  'veranda-bikes-2',
  'old-building-bike',
  'hits-radio-alcove-scooters',
  'pos-satpam-bike',
  'luar-lab-east-bikes',
  'foreground-pad-bikes',
  'photo2-foreground-bikes',
  'south-parking-divider-and-bikes',
  'kampus-dago-gate-shelter-and-scooters',
  'betuah-apron-scooters-south',
  'betuah-apron-scooters-north',
  'unikommart-parked-scooters',
  'courtyard-east-front-scooters',
  'courtyard-east-breezeway-bike',
  'courtyard-restroom-front-scooters',
  'richeese-factory-scooters-pier',
  'richeese-factory-scooters-driveway',
  'indomaret-du-scooters-north',
  'indomaret-du-scooters-south',
  'indomaret-du-scooters-pole',
  'warkop-suka-rasa-scooters-s',
  'warkop-suka-rasa-scooters-n',
  'kebab-monster-scooters-n',
  'mixue-scooters-s',
  'uda-ujang-front-scooter',
  'kabobs-scooters-south',
  'kabobs-scooters-north',
  'rez-scooters',
  'laundryday-scooter-south',
  'warung-spg-scoopy',
]);

export const PARKED_CAR_COLLIDER_IDS: ReadonlySet<string> = new Set([
  'hits-radio-alcove-brio',
  'car-white-mpv',
  'car-black-accord',
  'car-silver-suv',
  'car-black-suv',
  'car-sw-shelter-row',
  'car-gray-mpv',
  'car-yellow-hatchback',
  'car-teal-atoz',
  'unikom-spg-lot-black-mpv',
  'unikom-plaza-car-near',
  'unikom-plaza-car-red-hatchback',
  'unikom-plaza-car-hyundai',
  'dipati-parked-sedan-zebra',
  'forklik-alley-white-hatchback',
  'richeese-factory-parked-cars',
  'aragon-hiace-van',
  'raden-patah-parked-suv',
  'hits-radio-annex-car-south',
  'unikommart-parked-suv',
  'unikommart-parked-xpander',
  'unikommart-parked-avanza',
  'unikommart-parked-whitesuv',
  'basement-car-1',
  'basement-car-2',
  'basement-car-3',
  'basement-car-4',
  'basement-car-5',
  'basement-car-6',
  'basement-car-7',
  'basement-car-8',
  'basement-car-9',
  'basement-car-10',
]);

function colliderPenetration(x: number, z: number, radius: number, c: AabbCollider2D): number {
  const ox = Math.min(x + radius - c.minX, c.maxX - (x - radius));
  if (ox <= 0) return 0;
  const oz = Math.min(z + radius - c.minZ, c.maxZ - (z - radius));
  if (oz <= 0) return 0;
  return Math.min(ox, oz);
}

function intersectsAny(
  x: number,
  z: number,
  radius: number,
  colliders: readonly AabbCollider2D[]
): boolean {
  for (let i = 0; i < colliders.length; i += 1) {
    const c = colliders[i];
    if (
      x + radius > c.minX &&
      x - radius < c.maxX &&
      z + radius > c.minZ &&
      z - radius < c.maxZ
    ) {
      return true;
    }
  }
  return false;
}

function canMoveWithOverlapEscape(
  curX: number,
  curZ: number,
  candX: number,
  candZ: number,
  radius: number,
  colliders: readonly AabbCollider2D[]
): boolean {
  for (let i = 0; i < colliders.length; i += 1) {
    const c = colliders[i];
    const candPen = colliderPenetration(candX, candZ, radius, c);
    if (candPen <= 0) continue;
    const curPen = colliderPenetration(curX, curZ, radius, c);
    if (curPen <= 0) return false;
    // Already overlapping this collider: allow moving strictly closer to exiting it
    if (candPen >= curPen - 1e-6) return false;
  }
  return true;
}

function getActiveCollidersForGround(
  colliders: readonly AabbCollider2D[],
  glassDoorOpen: boolean,
  courtyardWcDoorsOpen: readonly boolean[],
  currentGroundY: number,
  ignoreColliderIds?: ReadonlySet<string>,
  currentX = 0,
  currentZ = 0
): readonly AabbCollider2D[] {
  const inUnikomBasement =
    currentGroundY < COURTYARD_UPPER_Y - 1.35 &&
    currentX < -46.0 + DIPATI_UKUR_SHIFT_X &&
    currentZ >= -124.0 &&
    currentZ <= -46.0;
  const swY = COURTYARD_UPPER_Y + 0.08;
  const inKostNspUpper =
    colliders === LAB_COLLIDERS &&
    currentGroundY >= swY + 1.2 &&
    isInKostNspFootprintSx(currentX - DIPATI_UKUR_SHIFT_X, currentZ);
  const base: readonly AabbCollider2D[] = inKostNspUpper
    ? currentGroundY >= swY + 7.6
      ? KOST_NSP_L3_COLLIDERS
      : currentGroundY >= swY + 4.2 && currentGroundY < swY + 6.2
        ? KOST_NSP_L2_COLLIDERS
        : KOST_NSP_STAIR_COLLIDERS
    : // The lab's upper-floor collider set ONLY applies inside Kampus Dago L2 skybridge bounds;
      // raised terrain/platforms anywhere else in Bandung (e.g., Monju mound, car roofs) keep full city colliders.
      colliders === LAB_COLLIDERS &&
        currentGroundY >= 3.0 &&
        currentX >= -18.0 &&
        currentX <= 56.0 &&
        currentZ >= 12.0 &&
        currentZ <= 78.0 &&
        !isOnMonjuMound(currentX, currentZ)
      ? LAB_COURTYARD_L2_COLLIDERS
      : colliders === LAB_COLLIDERS && inUnikomBasement
        ? LAB_BASEMENT_COLLIDERS
        : colliders === LAB_COLLIDERS
          ? [
              ...(glassDoorOpen ? LAB_COLLIDERS_DOOR_OPEN : colliders),
              ...COURTYARD_WC_DOOR_COLLIDERS.filter((_, idx) => !courtyardWcDoorsOpen[idx]),
              ...(!isInsideLabRoom(currentX, currentZ)
                ? queryBandungCollidersNear(currentX, currentZ, 28)
                : []),
            ]
          : colliders;
  const hasIgnore = Boolean(ignoreColliderIds && ignoreColliderIds.size > 0);
  let needsFilter = hasIgnore;
  if (!needsFilter) {
    for (let i = 0; i < base.length; i += 1) {
      const my = base[i].maxY;
      if (my !== undefined && currentGroundY >= my) {
        needsFilter = true;
        break;
      }
    }
  }
  if (!needsFilter) {
    return base;
  }
  return base.filter(
    (c) =>
      (!hasIgnore || !ignoreColliderIds!.has(c.id)) &&
      (c.maxY === undefined || currentGroundY < c.maxY)
  );
}

export function getActiveLabColliders(
  glassDoorOpen = false,
  courtyardWcDoorsOpen: readonly boolean[] = [false, false, false, false],
  currentGroundY = 0,
  ignoreColliderIds?: ReadonlySet<string>,
  currentX = 0,
  currentZ = 0
): readonly AabbCollider2D[] {
  return getActiveCollidersForGround(
    LAB_COLLIDERS,
    glassDoorOpen,
    courtyardWcDoorsOpen,
    currentGroundY,
    ignoreColliderIds,
    currentX,
    currentZ
  );
}

/**
 * Finds static parked-car collider IDs overlapping a mounted drivable car's footprint
 * so no street/Unikommart/Betuah/campus car can ever spawn trapped inside its own static AABB.
 */
export function findOverlappingParkedCarColliderIds(
  x: number,
  z: number,
  groundY = 0,
  pad = 0.35
): string[] {
  const active = getActiveLabColliders(false, [false, false, false, false], groundY, undefined, x, z);
  const matched: string[] = [];
  for (let i = 0; i < active.length; i += 1) {
    const c = active[i];
    if (!PARKED_CAR_COLLIDER_IDS.has(c.id)) continue;
    if (
      x >= c.minX - pad &&
      x <= c.maxX + pad &&
      z >= c.minZ - pad &&
      z <= c.maxZ + pad
    ) {
      matched.push(c.id);
    }
  }
  return matched;
}

/**
 * Resolves 2D XZ player movement against AABB colliders with smooth wall/desk sliding.
 * When currentGroundY >= 3.0m on the UNIKOM East wing, switches automatically to L2 skybridge & classroom colliders.
 */
export const LAB_BASEMENT_COLLIDERS: readonly AabbCollider2D[] = [
  // Outer structural perimeter walls of full 27.4m x 54.4m UNIKOM Smart Building B1 Basement
  // West wall is solid only behind the LIFT 4/5 core; North of it the wall is the canteen storefront (see below)
  { id: 'basement-west-wall', minX: -86.3 + DIPATI_UKUR_SHIFT_X, maxX: -85.8 + DIPATI_UKUR_SHIFT_X, minZ: -83.3, maxZ: -64.2 },
  { id: 'basement-north-wall', minX: -86.3 + DIPATI_UKUR_SHIFT_X, maxX: -67.8 + DIPATI_UKUR_SHIFT_X, minZ: -119.1, maxZ: -118.6 },
  // South perimeter wall of Smart Building B1 split cleanly around the 3.6m Curved Mossy Stepped Ramp portal (sx = -79.4..-75.8)!
  { id: 'basement-south-wall-far-west', minX: -86.3 + DIPATI_UKUR_SHIFT_X, maxX: -79.4 + DIPATI_UKUR_SHIFT_X, minZ: -64.6, maxZ: -64.15 },
  { id: 'basement-south-wall-mid', minX: -75.8 + DIPATI_UKUR_SHIFT_X, maxX: -66.6 + DIPATI_UKUR_SHIFT_X, minZ: -64.6, maxZ: -64.15 },
  // Retaining walls between the South IN landing/interior ramp (up to 1.29m higher) and the B1 hall floor:
  // South wall closure + curved continuation wall (-65.0,-64.82 -> -65.9,-69.2) approximated by stepped AABBs
  { id: 'basement-south-wall-east-closure', minX: -66.6 + DIPATI_UKUR_SHIFT_X, maxX: -64.85 + DIPATI_UKUR_SHIFT_X, minZ: -64.6, maxZ: -64.15 },
  { id: 'basement-south-ramp-curve-1', minX: -65.95 + DIPATI_UKUR_SHIFT_X, maxX: -64.9 + DIPATI_UKUR_SHIFT_X, minZ: -65.6, maxZ: -64.6 },
  { id: 'basement-south-ramp-curve-2', minX: -65.95 + DIPATI_UKUR_SHIFT_X, maxX: -65.15 + DIPATI_UKUR_SHIFT_X, minZ: -66.6, maxZ: -65.6 },
  { id: 'basement-south-ramp-curve-3', minX: -65.95 + DIPATI_UKUR_SHIFT_X, maxX: -65.4 + DIPATI_UKUR_SHIFT_X, minZ: -67.9, maxZ: -66.6 },
  { id: 'basement-south-ramp-curve-4', minX: -66.2 + DIPATI_UKUR_SHIFT_X, maxX: -65.6 + DIPATI_UKUR_SHIFT_X, minZ: -69.3, maxZ: -67.9 },
  // Gedung Miracle Underpass Tunnel, Sunlit Inner Courtyard & Curved Mossy Stepped Ramp colliders (y = SW_Y - 1.75 .. -2.65)
  { id: 'basement-miracle-gate-south', minX: -60.45 + DIPATI_UKUR_SHIFT_X, maxX: -59.95 + DIPATI_UKUR_SHIFT_X, minZ: -58.75, maxZ: -56.0 },
  { id: 'basement-miracle-underpass-south', minX: -74.2 + DIPATI_UKUR_SHIFT_X, maxX: -60.0 + DIPATI_UKUR_SHIFT_X, minZ: -56.45, maxZ: -55.95 },
  { id: 'basement-miracle-underpass-north', minX: -74.2 + DIPATI_UKUR_SHIFT_X, maxX: -60.0 + DIPATI_UKUR_SHIFT_X, minZ: -61.45, maxZ: -60.95 },
  { id: 'basement-miracle-underpass-bench', minX: -64.4 + DIPATI_UKUR_SHIFT_X, maxX: -61.2 + DIPATI_UKUR_SHIFT_X, minZ: -57.05, maxZ: -56.3 },
  { id: 'basement-miracle-courtyard-west', minX: -86.3 + DIPATI_UKUR_SHIFT_X, maxX: -85.6 + DIPATI_UKUR_SHIFT_X, minZ: -64.4, maxZ: -47.0 },
  { id: 'basement-miracle-courtyard-south', minX: -86.2 + DIPATI_UKUR_SHIFT_X, maxX: -73.6 + DIPATI_UKUR_SHIFT_X, minZ: -47.4, maxZ: -46.9 },
  { id: 'basement-miracle-courtyard-east', minX: -74.2 + DIPATI_UKUR_SHIFT_X, maxX: -73.6 + DIPATI_UKUR_SHIFT_X, minZ: -56.2, maxZ: -47.0 },
  { id: 'basement-miracle-courtyard-north-east', minX: -75.8 + DIPATI_UKUR_SHIFT_X, maxX: -73.8 + DIPATI_UKUR_SHIFT_X, minZ: -64.4, maxZ: -60.95 },
  { id: 'basement-miracle-mossy-parapet-w', minX: -79.8 + DIPATI_UKUR_SHIFT_X, maxX: -79.35 + DIPATI_UKUR_SHIFT_X, minZ: -64.4, maxZ: -60.2 },
  { id: 'basement-miracle-mossy-parapet-e', minX: -75.85 + DIPATI_UKUR_SHIFT_X, maxX: -75.4 + DIPATI_UKUR_SHIFT_X, minZ: -64.4, maxZ: -60.2 },
  { id: 'basement-east-wall-lightwell', minX: -58.95 + DIPATI_UKUR_SHIFT_X, maxX: -58.4 + DIPATI_UKUR_SHIFT_X, minZ: -112.5, maxZ: -66.45 },
  // South IN ramp retaining side walls & curved guide wall
  { id: 'basement-south-ramp-south-wall', minX: -65.9 + DIPATI_UKUR_SHIFT_X, maxX: -49.5 + DIPATI_UKUR_SHIFT_X, minZ: -62.2, maxZ: -61.65 },
  { id: 'basement-south-ramp-north-wall', minX: -59.7 + DIPATI_UKUR_SHIFT_X, maxX: -48.2 + DIPATI_UKUR_SHIFT_X, minZ: -66.65, maxZ: -66.15 },
  // Low gray concrete divider parapets (South IN ramp separator + North Exit viewing parapet)
  { id: 'basement-south-ramp-parapet', minX: -66.2 + DIPATI_UKUR_SHIFT_X, maxX: -65.7 + DIPATI_UKUR_SHIFT_X, minZ: -74.3, maxZ: -69.2 },
  // North OUT tunnel inner curved South wall (-58.2,-115.75 -> -68.0,-113.0): full-height wall between tunnel ramp & hall
  { id: 'basement-north-tunnel-curve-1', minX: -60.6 + DIPATI_UKUR_SHIFT_X, maxX: -58.2 + DIPATI_UKUR_SHIFT_X, minZ: -115.5, maxZ: -114.95 },
  { id: 'basement-north-tunnel-curve-2', minX: -63.05 + DIPATI_UKUR_SHIFT_X, maxX: -60.6 + DIPATI_UKUR_SHIFT_X, minZ: -114.9, maxZ: -114.3 },
  { id: 'basement-north-tunnel-curve-3', minX: -65.5 + DIPATI_UKUR_SHIFT_X, maxX: -63.05 + DIPATI_UKUR_SHIFT_X, minZ: -114.2, maxZ: -113.6 },
  { id: 'basement-north-tunnel-curve-4', minX: -68.0 + DIPATI_UKUR_SHIFT_X, maxX: -65.5 + DIPATI_UKUR_SHIFT_X, minZ: -113.5, maxZ: -112.85 },
  { id: 'basement-north-exit-parapet', minX: -73.0 + DIPATI_UKUR_SHIFT_X, maxX: -61.8 + DIPATI_UKUR_SHIFT_X, minZ: -112.45, maxZ: -111.95 },
  // North OUT ramp retaining walls & structural cantilever pillars (keeps z = -116.5..-113.2 exit drive lane open!)
  { id: 'basement-north-ramp-north-wall', minX: -68.0 + DIPATI_UKUR_SHIFT_X, maxX: -48.2 + DIPATI_UKUR_SHIFT_X, minZ: -122.45, maxZ: -121.9 },
  { id: 'basement-north-ramp-south-outer', minX: -58.2 + DIPATI_UKUR_SHIFT_X, maxX: -48.2 + DIPATI_UKUR_SHIFT_X, minZ: -116.35, maxZ: -115.8 },
  { id: 'basement-north-ramp-pillar-front', minX: -58.96 + DIPATI_UKUR_SHIFT_X, maxX: -58.14 + DIPATI_UKUR_SHIFT_X, minZ: -118.06, maxZ: -117.24 },
  { id: 'basement-north-ramp-pillar-rear', minX: -63.0 + DIPATI_UKUR_SHIFT_X, maxX: -62.2 + DIPATI_UKUR_SHIFT_X, minZ: -118.95, maxZ: -118.15 },
  // B1 Exit Gate Booth: secondary lane closed barrier + attendant desk (main lane z = -116.4..-113.0 clear!)
  { id: 'basement-exit-gate-booth', minX: -71.8 + DIPATI_UKUR_SHIFT_X, maxX: -68.6 + DIPATI_UKUR_SHIFT_X, minZ: -118.6, maxZ: -116.75 },
  // Central structural column grid (0.78m x 0.78m two-tone pillars with yellow-black corner guards)
  ...([
    [-67.8, -70.5],
    [-67.8, -78.0],
    [-67.8, -85.5],
    [-67.8, -96.5],
    [-67.8, -104.0],
    [-67.8, -112.0],
    [-73.2, -70.5],
    [-73.2, -78.0],
    [-73.2, -85.5],
    [-73.2, -96.5],
    [-73.2, -104.0],
    [-73.2, -112.0],
  ] as const).map(([cx, cz], idx) => ({
    id: `basement-col-${idx + 1}`,
    minX: cx - 0.4 + DIPATI_UKUR_SHIFT_X,
    maxX: cx + 0.4 + DIPATI_UKUR_SHIFT_X,
    minZ: cz - 0.4,
    maxZ: cz + 0.4,
  })),
  // Glass-fronted walk-in UNIKOM Canteen (open 2.8m entrance at z = -76.0..-73.2!)
  { id: 'basement-canteen-front-south', minX: -86.2 + DIPATI_UKUR_SHIFT_X, maxX: -85.8 + DIPATI_UKUR_SHIFT_X, minZ: UNIKOM_BASEMENT_PLAN.canteen.doorMaxZ, maxZ: -83.3 },
  { id: 'basement-canteen-front-north', minX: -86.2 + DIPATI_UKUR_SHIFT_X, maxX: -85.8 + DIPATI_UKUR_SHIFT_X, minZ: -119.0, maxZ: UNIKOM_BASEMENT_PLAN.canteen.doorMinZ },
  { id: 'basement-canteen-wall-south', minX: -94.2 + DIPATI_UKUR_SHIFT_X, maxX: -85.8 + DIPATI_UKUR_SHIFT_X, minZ: -83.5, maxZ: -83.1 },
  { id: 'basement-canteen-wall-north', minX: -94.2 + DIPATI_UKUR_SHIFT_X, maxX: -85.8 + DIPATI_UKUR_SHIFT_X, minZ: -119.1, maxZ: -118.6 },
  { id: 'basement-canteen-wall-west', minX: -94.4 + DIPATI_UKUR_SHIFT_X, maxX: -93.9 + DIPATI_UKUR_SHIFT_X, minZ: -119.0, maxZ: -83.3 },
  { id: 'basement-canteen-rear-counter', minX: -93.95 + DIPATI_UKUR_SHIFT_X, maxX: -92.45 + DIPATI_UKUR_SHIFT_X, minZ: -118.6, maxZ: -83.5 },
  // LIFT 4 & LIFT 5 core on the West wall South of the canteen (doors face East; apron in front stays walkable)
  { id: 'basement-lift-lobby-core', minX: -86.0 + DIPATI_UKUR_SHIFT_X, maxX: -82.35 + DIPATI_UKUR_SHIFT_X, minZ: -83.3, maxZ: -73.4 },
  // Lift niche South return wall & North pilaster (5.10m niche, z = -80.75..-75.65)
  { id: 'basement-lift-niche-return-s', minX: -82.65 + DIPATI_UKUR_SHIFT_X, maxX: -81.35 + DIPATI_UKUR_SHIFT_X, minZ: -75.7, maxZ: -75.35 },
  { id: 'basement-lift-niche-pilaster-n', minX: -82.65 + DIPATI_UKUR_SHIFT_X, maxX: -81.95 + DIPATI_UKUR_SHIFT_X, minZ: -81.3, maxZ: -80.7 },
  // South-wall core (single lift + room), North lift core beside the exit, free-standing wall block
  { id: 'basement-south-core', minX: UNIKOM_BASEMENT_PLAN.southCore.minSx + DIPATI_UKUR_SHIFT_X, maxX: UNIKOM_BASEMENT_PLAN.southCore.maxSx + DIPATI_UKUR_SHIFT_X, minZ: UNIKOM_BASEMENT_PLAN.southCore.minZ, maxZ: -64.2 },
  { id: 'basement-north-lift-core', minX: UNIKOM_BASEMENT_PLAN.northLift.minSx + DIPATI_UKUR_SHIFT_X, maxX: UNIKOM_BASEMENT_PLAN.northLift.maxSx + DIPATI_UKUR_SHIFT_X, minZ: UNIKOM_BASEMENT_PLAN.northLift.minZ, maxZ: UNIKOM_BASEMENT_PLAN.northLift.maxZ },
  { id: 'basement-wall-block', minX: UNIKOM_BASEMENT_PLAN.wallBlock.minSx + DIPATI_UKUR_SHIFT_X, maxX: UNIKOM_BASEMENT_PLAN.wallBlock.maxSx + DIPATI_UKUR_SHIFT_X, minZ: UNIKOM_BASEMENT_PLAN.wallBlock.minZ, maxZ: UNIKOM_BASEMENT_PLAN.wallBlock.maxZ },
  // Entry gate ticket machines & lane-gate boom posts (booms and ropes themselves never block)
  { id: 'basement-entry-gate-machine-w', minX: -67.3 + DIPATI_UKUR_SHIFT_X, maxX: -66.8 + DIPATI_UKUR_SHIFT_X, minZ: -80.55, maxZ: -80.05 },
  { id: 'basement-entry-gate-machine-e', minX: -63.8 + DIPATI_UKUR_SHIFT_X, maxX: -63.3 + DIPATI_UKUR_SHIFT_X, minZ: -80.55, maxZ: -80.05 },
  { id: 'basement-lane-gate-post-s', minX: -78.1 + DIPATI_UKUR_SHIFT_X, maxX: -77.7 + DIPATI_UKUR_SHIFT_X, minZ: -78.3, maxZ: -77.9 },
  { id: 'basement-lane-gate-post-m', minX: -78.1 + DIPATI_UKUR_SHIFT_X, maxX: -77.7 + DIPATI_UKUR_SHIFT_X, minZ: -81.7, maxZ: -81.3 },
  { id: 'basement-lane-gate-post-n', minX: -78.1 + DIPATI_UKUR_SHIFT_X, maxX: -77.7 + DIPATI_UKUR_SHIFT_X, minZ: -85.1, maxZ: -84.7 },
  // Walkable Two-Tone Tiled Switchback Staircase in the North-West corner: outer walls & center handrail spine
  { id: 'basement-stair-wall-south', minX: -85.8 + DIPATI_UKUR_SHIFT_X, maxX: -79.8 + DIPATI_UKUR_SHIFT_X, minZ: -112.4, maxZ: -112.05 },
  { id: 'basement-stair-wall-north', minX: -85.8 + DIPATI_UKUR_SHIFT_X, maxX: -79.8 + DIPATI_UKUR_SHIFT_X, minZ: -118.95, maxZ: -118.6 },
  { id: 'basement-stair-center-rail', minX: -84.0 + DIPATI_UKUR_SHIFT_X, maxX: -79.8 + DIPATI_UKUR_SHIFT_X, minZ: -115.75, maxZ: -115.05 },
  // 10 Drivable & Crashable B1 Parked Cars (strictly inside sx = -85.4..-68.3, zero overlap with surface colliders!)
  ...UNIKOM_BASEMENT_PLAN.parkingRow.zs.map((bz, idx) => ({
    id: `basement-car-${idx + 1}`,
    minX: UNIKOM_BASEMENT_PLAN.parkingRow.sx - UNIKOM_BASEMENT_PLAN.parkingRow.halfLen + DIPATI_UKUR_SHIFT_X,
    maxX: UNIKOM_BASEMENT_PLAN.parkingRow.sx + UNIKOM_BASEMENT_PLAN.parkingRow.halfLen + DIPATI_UKUR_SHIFT_X,
    minZ: bz - 1.0,
    maxZ: bz + 1.0,
  })),
];

function resolveColliderClimbTopY(c: AabbCollider2D, refGroundY: number): number | undefined {
  if (c.topY !== undefined) return c.topY;
  if (PARKED_BIKE_COLLIDER_IDS.has(c.id)) {
    const base = getCourtyardGroundY((c.minX + c.maxX) * 0.5, (c.minZ + c.maxZ) * 0.5, refGroundY);
    return base + 1.05;
  }
  if (PARKED_CAR_COLLIDER_IDS.has(c.id)) {
    const base = getCourtyardGroundY((c.minX + c.maxX) * 0.5, (c.minZ + c.maxZ) * 0.5, refGroundY);
    return base + 1.48;
  }
  return undefined;
}

/**
 * Returns the highest climbable top surface Y (bench, scooter, parked car roof) overlapping the
 * player circle when the player's feet are high enough to land/stand on top of it, or null.
 */
export function getClimbableSurfaceY(
  x: number,
  z: number,
  radius: number = PLAYER_RADIUS,
  playerFeetY = 0,
  glassDoorOpen = false,
  courtyardWcDoorsOpen: readonly boolean[] = [false, false, false, false],
  currentGroundY = 0,
  ignoreColliderIds?: ReadonlySet<string>
): number | null {
  const activeColliders = getActiveCollidersForGround(
    LAB_COLLIDERS,
    glassDoorOpen,
    courtyardWcDoorsOpen,
    currentGroundY,
    ignoreColliderIds,
    x,
    z
  );
  let bestTopY: number | null = null;
  for (let i = 0; i < activeColliders.length; i += 1) {
    const c = activeColliders[i];
    const topY = resolveColliderClimbTopY(c, currentGroundY);
    if (topY === undefined || playerFeetY < topY - 0.34) continue;
    const closestX = Math.max(c.minX, Math.min(x, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(z, c.maxZ));
    const dx = x - closestX;
    const dz = z - closestZ;
    if (dx * dx + dz * dz < radius * radius) {
      bestTopY = bestTopY === null ? topY : Math.max(bestTopY, topY);
    }
  }
  return bestTopY;
}

export function resolvePlayerMovement(
  currentX: number,
  currentZ: number,
  targetX: number,
  targetZ: number,
  radius: number = PLAYER_RADIUS,
  colliders: readonly AabbCollider2D[] = LAB_COLLIDERS,
  glassDoorOpen = false,
  courtyardWcDoorsOpen: readonly boolean[] = [false, false, false, false],
  currentGroundY = 0,
  ignoreColliderIds?: ReadonlySet<string>,
  playerFeetY?: number
): { x: number; z: number } {
  const rawActiveColliders = getActiveCollidersForGround(
    colliders,
    glassDoorOpen,
    courtyardWcDoorsOpen,
    currentGroundY,
    ignoreColliderIds,
    currentX,
    currentZ
  );
  const activeColliders =
    playerFeetY !== undefined
      ? rawActiveColliders.filter((c) => {
          const topY = resolveColliderClimbTopY(c, currentGroundY);
          return topY === undefined || playerFeetY < topY - 0.3;
        })
      : rawActiveColliders;
  const totalDx = targetX - currentX;
  const totalDz = targetZ - currentZ;
  const totalDist = Math.hypot(totalDx, totalDz);
  if (totalDist < 1e-6) {
    return { x: currentX, z: currentZ };
  }

  // Swept substepping (<= 0.18m per substep) prevents sprinting, knockback,
  // or traffic/car pushout from tunneling across thin fences or walls.
  const steps = Math.max(1, Math.min(16, Math.ceil(totalDist / 0.18)));
  const stepDx = totalDx / steps;
  const stepDz = totalDz / steps;

  let nextX = currentX;
  let nextZ = currentZ;

  for (let i = 0; i < steps; i += 1) {
    const prevStepX = nextX;
    const prevStepZ = nextZ;
    const candX = nextX + stepDx;
    const candZ = nextZ + stepDz;

    if (canMoveWithOverlapEscape(nextX, nextZ, candX, nextZ, radius, activeColliders)) {
      nextX = candX;
    }
    if (canMoveWithOverlapEscape(nextX, nextZ, nextX, candZ, radius, activeColliders)) {
      nextZ = candZ;
    }

    if (Math.abs(nextX - prevStepX) < 1e-6 && Math.abs(nextZ - prevStepZ) < 1e-6) {
      break;
    }
  }

  return { x: nextX, z: nextZ };
}

/**
 * Finds a guaranteed non-colliding walkable spot beside a motorcycle on dismount so the player
 * can never be trapped inside a static parked-bike collider box or pushed over a retaining wall.
 */
export function findSafeDismountPosition(
  bikeX: number,
  bikeZ: number,
  bikeYaw: number,
  fallbackX: number,
  fallbackZ: number,
  glassDoorOpen = false,
  courtyardWcDoorsOpen: readonly boolean[] = [false, false, false, false],
  currentGroundY = 0,
  radius: number = PLAYER_RADIUS
): { x: number; z: number } {
  const activeColliders = getActiveCollidersForGround(
    LAB_COLLIDERS,
    glassDoorOpen,
    courtyardWcDoorsOpen,
    currentGroundY,
    undefined,
    bikeX,
    bikeZ
  );
  const cosY = Math.cos(bikeYaw);
  const sinY = Math.sin(bikeYaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const leftX = -cosY;
  const leftZ = sinY;

  const isSpotSafe = (cx: number, cz: number, checkRadius: number): boolean => {
    if (isInsideLabRoom(cx, cz)) return false;
    if (intersectsAny(cx, cz, checkRadius, activeColliders)) return false;
    const spotGroundY = getCourtyardGroundY(cx, cz, currentGroundY);
    if (Math.abs(spotGroundY - currentGroundY) > 0.65) return false;
    return true;
  };

  const candidates: Array<{ x: number; z: number }> = [
    { x: bikeX + leftX * 1.0, z: bikeZ + leftZ * 1.0 },
    { x: bikeX - leftX * 1.0, z: bikeZ - leftZ * 1.0 },
    { x: bikeX + leftX * 1.55, z: bikeZ + leftZ * 1.55 },
    { x: bikeX - leftX * 1.55, z: bikeZ - leftZ * 1.55 },
    { x: bikeX + fwdX * 1.5, z: bikeZ + fwdZ * 1.5 },
    { x: bikeX - fwdX * 1.5, z: bikeZ - fwdZ * 1.5 },
  ];

  for (const dist of [1.85, 2.35, 2.9]) {
    for (let k = 0; k < 8; k += 1) {
      const ang = bikeYaw + (k * Math.PI) / 4;
      candidates.push({
        x: bikeX + Math.cos(ang) * dist,
        z: bikeZ + Math.sin(ang) * dist,
      });
    }
  }
  candidates.push({ x: fallbackX, z: fallbackZ });

  // First pass: prefer a spot with comfortable 12cm clearance from colliders
  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    if (isSpotSafe(c.x, c.z, radius + 0.12)) {
      return c;
    }
  }
  // Second pass: exact player radius
  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    if (isSpotSafe(c.x, c.z, radius)) {
      return c;
    }
  }
  // Never drop the rider onto a different floor (Kost L2 / skybridge) just because the street is crowded.
  if (isSpotSafe(fallbackX, fallbackZ, radius) || isSpotSafe(bikeX, bikeZ, radius)) {
    return isSpotSafe(fallbackX, fallbackZ, radius)
      ? { x: fallbackX, z: fallbackZ }
      : { x: bikeX, z: bikeZ };
  }
  return { x: bikeX + leftX * 1.0, z: bikeZ + leftZ * 1.0 };
}
