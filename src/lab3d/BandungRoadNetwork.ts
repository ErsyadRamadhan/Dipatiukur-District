import { getDagoLots, pasupatiTurn } from './dagoLayout';
import { kamdagArchStation, kamdagBend, kamdagExit, kamdagLanePoint, kamdagParking, kamdagStairs, kamdagStreetEdge, kamdagTurn, onKamdagLane } from './kamdagLayout';
import { buildRoadPaths, DU_BOULEVARD, DU_FORK_HALF_WIDTH, JUANDA_APPROACH_END, roadFrameAt, roadHalfWidthAt } from './bandungRoadPaths';
import { changChainage, foreChainage, foreHouseColliders, isInsideForeHouseLot } from './brotherChangFrontage';
import { getDipatiUkurStorefrontLots, overlapsDipatiUkurStorefront } from './dipatiUkurStorefrontLayout';
import { isInsideNdowerLot, ithbFrontageColliders } from './ithbFrontage';
import { DISTRICT_FOOTPRINTS } from './bandungDistrictFootprints';
import { createDistrictLots } from './bandungDistrictLots';
import {
  OSM_DU_ANCHOR_NODE_IDS,
  OSM_DU_BUILDING_ROWS,
  OSM_DU_INTERVAL_REAL_M,
  OSM_DU_KIND_CODES,
} from './bandungOsmDipatiUkurData';
import { AKHBAR_GADAI_COLLIDERS } from './akhbarToGadaiLayout';
import { ithbKioskColliders } from './kiosKiriIthbLayout';
import { MONJU_COLLIDER_SQUARES, MONJU_PLAN, monjuLocalGroundOffset } from './monjuLayout';

import { inSekeloaFrontage, sekeloaPoint, sekeloaShopFootprints, sekeloaShopPoint, SEKELOA_SOUTH_MOUTH_M, SPBU_CENTER_M } from './sekeloaJunctionLayout';
import { inLowerFrontage, lowerStreetPoint, SEKELOA_FORK_POINT, SEKELOA_END_POINT,
  SEKELOA_LANE_YAW, SEKELOA_LOTS } from './sekeloaLowerStreet';

export interface BandungAabb2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface BandungPoint2D {
  x: number;
  z: number;
}

// Simpang Dago is the origin for the four approaches. The north-up grid in
// the reference is about 30.7 m per arcsecond. The DU campus portal stays fixed.
const DAGO_CENTER = { x: 38, z: 166 };
export const SIMPANG_DAGO_UTILITY_POLES = [
  { x: 51.8, z: 187.8, height: 10.4 },
  { x: 14.5, z: 178.0, height: 9.6 },
  { x: 29.0, z: 143.0, height: 10.1 },
  { x: 60.6, z: 149.2, height: 9.9 },
] as const;

export const SIMPANG_DAGO_RADIUS = 11.3;
export const SIMPANG_DAGO_TRIM = 10;
export const SIMPANG_DAGO_TREES = [
  [46.2, 181, 9.6], [46, 185.5, 10.4], [45.2, 192, 9.2], [44.1, 199, 10],
  [49.2, 209.9, 8.6], [56, 210.5, 9.4], [40, 205, 11.3],
  [36, 200, 12.7], [33, 211, 10.5], [82, 173, 11.3], [93, 175, 9.7],
  [70, 170, 10.9], [63, 164, 8.8],
] as const;
export const SIMPANG_DAGO_POS_GATUR = { x: 57.5, z: 158.0, width: 3.0, depth: 4.4 };
export const SIMPANG_DAGO_MCDONALDS = { x: 54, z: 199 };
export const SIMPANG_DAGO_TOWER = { x: 73, z: 222 };
export const SIMPANG_DAGO_MCD_ACCESS = { minX: 61.15, maxX: 66.05, minZ: 182, maxZ: 205, surfaceOffset: 0.008 };
export const SIMPANG_DAGO_SIGNS = {
  pylon: [51, 181], video: [47, 180.1], promo: [48, 186], garpit: [39, 194],
  south: [31.5, 150], baic: [16.8, 178],
} as const;

// Keep the arch opposite the Pascasarjana car park in both scenes.
const gateScale = 1.16;
export const JUANDA_GAPURA_LAYOUT = {
  station: kamdagArchStation, scale: gateScale, outerPier: 7.62 * gateScale, pedestrianPier: 10.08 * gateScale,
  vehicleSpring: 5.02 * gateScale, vehicleCrown: 7.13 * gateScale,
  // Station, lateral offset (+east), height. Keep the first two shop signs clear.
  cypress: [
    // The east-side trees from the kiosk to UNIKOM are part of Dago-Juanda.
    [25, 10.6, 14.5],
    [20.6, -11.4, 13.5], [42, -11.2, 15.8], [59.2, -11.4, 14.6],
  ],
  shadeTrees: [[62, -12.6], [74, -12.3], [86, -13.4], [97, -12.8], [110, -12.6]],
} as const;

// ============================================================================
// 1:1 REAL-LIFE BANDUNG COORDINATE CALIBRATION
// Anchored directly to existing UNIKOM Smart Building (-41.5, -85.0) &
// Warmindo / RM Betuah (-41.5, -239.6) against real Google Maps Web Mercator
// (375 x 921 px, 154.6m UNIKOM <-> RM Betuah => 1.65104 m/px).
// ============================================================================
const ANCHOR_UNIKOM_PX = 158.0;
const ANCHOR_UNIKOM_PY = 118.0;
const ANCHOR_BETUAH_PX = 190.0;
const ANCHOR_BETUAH_PY = 206.0;
const ANCHOR_DX = ANCHOR_BETUAH_PX - ANCHOR_UNIKOM_PX; // +32 px
const ANCHOR_DY = ANCHOR_BETUAH_PY - ANCHOR_UNIKOM_PY; // +88 px
const ANCHOR_DIST_PX = Math.hypot(ANCHOR_DX, ANCHOR_DY);

export const BANDUNG_MAP_SCALE_M_PER_PX = 154.6 / ANCHOR_DIST_PX; // ~1.65104 m/px
export const BANDUNG_DIPATI_ANGLE_RAD = Math.atan2(ANCHOR_DX, ANCHOR_DY); // ~19.98 deg East of South

// Real Dipati Ukur South unit vector on screenshot (+X east, +Y south) -> maps to Game -Z
const U_SOUTH_X = ANCHOR_DX / ANCHOR_DIST_PX;
const U_SOUTH_Y = ANCHOR_DY / ANCHOR_DIST_PX;
// Real West perpendicular unit vector (right of South) -> maps to Game +X
const U_WEST_X = -U_SOUTH_Y;
const U_WEST_Y = U_SOUTH_X;

const ANCHOR_GAME_X = -41.5;
const ANCHOR_GAME_Z = -85.0;

/**
 * Converts Google Maps screenshot pixel coordinates (px, py) into 1:1 game world (x, z) meters.
 */
export function pxToGame(px: number, py: number): BandungPoint2D {
  const dx = px - ANCHOR_UNIKOM_PX;
  const dy = py - ANCHOR_UNIKOM_PY;
  const southPx = dx * U_SOUTH_X + dy * U_SOUTH_Y;
  const westPx = dx * U_WEST_X + dy * U_WEST_Y;
  return {
    x: Number((ANCHOR_GAME_X + westPx * BANDUNG_MAP_SCALE_M_PER_PX).toFixed(2)),
    z: Number((ANCHOR_GAME_Z - southPx * BANDUNG_MAP_SCALE_M_PER_PX).toFixed(2)),
  };
}

/**
 * Rigid orthogonal transform from game world (wx, wz) to true real-life North-Up map meters
 * relative to UNIKOM: +mx = East (right on map), +mz = South (down on map).
 */
export function worldToNorthUpMap(wx: number, wz: number): { mx: number; mz: number } {
  const westM = wx - ANCHOR_GAME_X;
  const southAlongM = ANCHOR_GAME_Z - wz;
  return {
    mx: southAlongM * U_SOUTH_X + westM * U_WEST_X,
    mz: southAlongM * U_SOUTH_Y + westM * U_WEST_Y,
  };
}

/**
 * Exact inverse of `worldToNorthUpMap`: converts North-Up map meters (mx East, mz South)
 * back into game world (x, z) meters.
 */
export function northUpMapToWorld(mx: number, mz: number): BandungPoint2D {
  const southAlongM = mx * U_SOUTH_X + mz * U_SOUTH_Y;
  const westM = mx * U_WEST_X + mz * U_WEST_Y;
  return {
    x: ANCHOR_GAME_X + westM,
    z: ANCHOR_GAME_Z - southAlongM,
  };
}

// ============================================================================
// EXACT JUNCTION NODES & ROAD GRAPH (SINGLE SOURCE OF TRUTH)
// ============================================================================
export type BandungNodeId =
  | 'DU_KAMPUS_N'
  | 'DU_UNIKOM'
  | 'DU_RP_JUNCTION'
  | 'RP_STUB_WEST'
  | 'DU_BETUAH'
  | 'DU_BETUAH_S'
  | 'DU_CURVE_N1'
  | 'DU_CURVE_N2'
  | 'SIMPANG_DAGO'
  | 'TUBAGUS_ISMAIL_END'
  | 'JUANDA_NORTH_END'
  | 'SILIWANGI_BEND'
  | 'JUANDA_NORTH_BEND'
  | 'JUANDA_UPPER_END'
  | 'SILIWANGI_END'
  | 'JUANDA_KAMPUS'
  | 'JUANDA_RP'
  | 'JUANDA_MULTATULI'
  | 'JUANDA_TU'
  | 'JUANDA_BORROMEUS'
  | 'JUANDA_HASANUDIN'
  | 'JUANDA_SEL_MID'
  | 'SIMPANG_DU_SEL'
  | 'JUANDA_SOUTH_END'
  | 'DU_MULTATULI'
  | 'DU_MULTATULI_JUNCTION'
  | 'DU_SEKELOA'
  | 'SEKELOA_END'
  | 'SEKELOA_UPPER_S'
  | 'SEKELOA_IN_MOUTH'
  | 'SEKELOA_IN_BEND'
  | 'SEKELOA_OUT_MOUTH'
  | 'SEKELOA_OUT_BEND'
  | 'SEKELOA_FORK'
  | 'DU_MID_CURVE'
  | 'DU_BEBEK_ALI'
  | 'DU_UNPAD_NE'
  | 'DU_UNPAD_SE'
  | 'DU_HASANUDIN'
  | 'DU_SINGA'
  | 'SINGA_END'
  | 'DU_WASID_N'
  | 'H_WASID_END'
  | 'DU_KYAI_LUHUR'
  | 'DU_H_WASID'
  | 'PENATA_YUDHA_END'
  | 'DU_PAGER_GUNUNG'
  | 'DU_KYAI_GEDE'
  | 'RP_NORTH'
  | 'RP_MULTATULI'
  | 'MULTATULI_ANGKASA'
  | 'ANGKASA_MID'
  | 'ANGKASA_BEND'
  | 'RP_TEUKU_UMAR'
  | 'TU_MID_W'
  | 'TU_CAMPUS_N'
  | 'TU_CAMPUS_E'
  | 'TU_ANGKASA'
  | 'SURYA_BORROMEUS'
  | 'KYAI_GEDE_N'
  | 'KYAI_GEDE_MID'
  | 'SURYA_HASANUDIN'
  | 'HASAN_PAGER'
  | 'PAGER_GUNUNG_MID'
  | 'HASAN_MID'
  | 'HASAN_KYAI_LUHUR'
  | 'KYAI_LUHUR_MID'
  | 'HASAN_UNPAD'
  | 'UNPAD_INNER_N'
  | 'UNPAD_INNER_E'
  | 'SEKELOA_SELATAN'
  | 'SEKELOA_RSGM'
  | 'KUBANG_VII'
  | 'KUBANG_UTARA'
  | 'TUBAGUS_DALAM'
  | 'TUBAGUS_BEND'
  | 'KUBANG_I'
  | 'PENATA_HASAN'
  | 'HASAN_BARAT'
  | 'BAGUS_HASAN'
  | 'JAPATI_HASAN'
  | 'BAGUS_BEND'
  | 'JAPATI_SINGA'
  | 'JAPATI_MONJU'
  | 'JAPATI_SELATAN'
  | 'WIRAYUDA_SINGA'
  | 'WIRAYUDA_HASAN'
  | 'WIRAYUDA_MONJU';

export interface BandungRoadNode {
  id: BandungNodeId;
  x: number;
  z: number;
  label?: string;
}

function makeNode(id: BandungNodeId, pt: BandungPoint2D, label?: string): BandungRoadNode {
  return label ? { id, x: pt.x, z: pt.z, label } : { id, x: pt.x, z: pt.z };
}

export const BANDUNG_NODES: Readonly<Record<BandungNodeId, BandungRoadNode>> = {
  // Existing detailed Jl. Dipati Ukur & Jl. Raden Patah corridor portals (locked 1:1 to 3D asphalt ends!)
  DU_KAMPUS_N: makeNode('DU_KAMPUS_N', { x: -41.5, z: 86.0 }),
  DU_UNIKOM: makeNode('DU_UNIKOM', { x: -41.5, z: -85.0 }, 'UNIKOM'),
  DU_RP_JUNCTION: makeNode('DU_RP_JUNCTION', { x: -41.5, z: -119.2 }),
  RP_STUB_WEST: makeNode('RP_STUB_WEST', { x: 19.0, z: -119.2 }),
  DU_BETUAH: makeNode('DU_BETUAH', { x: -41.5, z: -239.6 }, 'RM Betuah'),
  DU_BETUAH_S: makeNode('DU_BETUAH_S', { x: -41.5, z: -282.0 }),

  // The DU arc turns from the fixed campus street into the east arm.
  DU_CURVE_N1: makeNode('DU_CURVE_N1', { x: -29.6, z: 112.5 }),
  DU_CURVE_N2: makeNode('DU_CURVE_N2', { x: -4.2, z: 141.9 }),
  SIMPANG_DAGO: makeNode('SIMPANG_DAGO', DAGO_CENTER, 'Simpang Dago'),
  TUBAGUS_ISMAIL_END: makeNode('TUBAGUS_ISMAIL_END', { x: -118, z: 209 }),
  JUANDA_NORTH_END: makeNode('JUANDA_NORTH_END', { x: 13.5, z: 205 }),
  JUANDA_UPPER_END: makeNode('JUANDA_UPPER_END', { x: -32, z: 262 }),
  JUANDA_NORTH_BEND: makeNode('JUANDA_NORTH_BEND', { x: -9, z: 236 }),
  SILIWANGI_BEND: makeNode('SILIWANGI_BEND', { x: 77, z: 184.6 }),
  SILIWANGI_END: makeNode('SILIWANGI_END', { x: 120, z: 197.5 }),

  // West Artery: Jl. Ir. H. Juanda (Dago)
  JUANDA_KAMPUS: makeNode('JUANDA_KAMPUS', { x: 115.5, z: -1 }),
  JUANDA_RP: makeNode('JUANDA_RP', pxToGame(64, 220)),
  JUANDA_MULTATULI: makeNode('JUANDA_MULTATULI', pxToGame(54, 326)),
  JUANDA_TU: makeNode('JUANDA_TU', pxToGame(44, 434), 'Simpang Teuku Umar'),
  JUANDA_BORROMEUS: makeNode('JUANDA_BORROMEUS', pxToGame(34, 544), 'RS Santo Borromeus'),
  JUANDA_HASANUDIN: makeNode('JUANDA_HASANUDIN', pxToGame(24, 652), 'Simpang Hasanudin'),
  JUANDA_SEL_MID: makeNode('JUANDA_SEL_MID', pxToGame(18, 760)),
  SIMPANG_DU_SEL: makeNode('SIMPANG_DU_SEL', pxToGame(12, 916), 'Simpang Dipati Ukur Selatan'),
  JUANDA_SOUTH_END: makeNode('JUANDA_SOUTH_END', pxToGame(8, 948)),

  // East Artery: Jl. Dipati Ukur South -> UNPAD East curve -> SW return to Juanda
  DU_MULTATULI: makeNode('DU_MULTATULI', pxToGame(214, 285)),
  // Collinear T-junction node 29.5m South of DU_MULTATULI (strictly AFTER Indomaret 80A & Overhead Gantry per Street View!)
  DU_MULTATULI_JUNCTION: makeNode('DU_MULTATULI_JUNCTION', { x: -41.37, z: -404.32 }),
  DU_SEKELOA: makeNode('DU_SEKELOA', { x: -71.74, z: -524.74 }),
  // Two DU contacts enclose the raised vendor island; the legs meet at the downhill apex.
  SEKELOA_UPPER_S: makeNode('SEKELOA_UPPER_S', sekeloaPoint(0, SEKELOA_SOUTH_MOUTH_M)),
  SEKELOA_IN_MOUTH: makeNode('SEKELOA_IN_MOUTH', sekeloaPoint(8, -2.5)),
  SEKELOA_IN_BEND: makeNode('SEKELOA_IN_BEND', sekeloaPoint(19.5, -2.3)),
  SEKELOA_OUT_MOUTH: makeNode('SEKELOA_OUT_MOUTH', sekeloaPoint(8, 15.2)),
  SEKELOA_OUT_BEND: makeNode('SEKELOA_OUT_BEND', sekeloaPoint(16, 13.2)),
  SEKELOA_FORK: makeNode('SEKELOA_FORK', SEKELOA_FORK_POINT),
  SEKELOA_END: makeNode('SEKELOA_END', SEKELOA_END_POINT),
  DU_MID_CURVE: makeNode('DU_MID_CURVE', pxToGame(298, 404)),
  DU_BEBEK_ALI: makeNode('DU_BEBEK_ALI', pxToGame(340, 489.5), 'Simpang Teuku Umar'),
  DU_UNPAD_NE: makeNode('DU_UNPAD_NE', pxToGame(356, 515)),
  DU_UNPAD_SE: makeNode('DU_UNPAD_SE', pxToGame(358, 594)),
  DU_HASANUDIN: makeNode('DU_HASANUDIN', pxToGame(314, 650)),
  DU_SINGA: makeNode('DU_SINGA', pxToGame(274, 710)),
  SINGA_END: makeNode('SINGA_END', pxToGame(318, 740)),
  DU_WASID_N: makeNode('DU_WASID_N', pxToGame(252, 740)),
  H_WASID_END: makeNode('H_WASID_END', pxToGame(286, 797)),
  DU_KYAI_LUHUR: makeNode('DU_KYAI_LUHUR', pxToGame(216, 774)),
  DU_H_WASID: makeNode('DU_H_WASID', pxToGame(196, 792)),
  PENATA_YUDHA_END: makeNode('PENATA_YUDHA_END', pxToGame(224, 918)),
  DU_PAGER_GUNUNG: makeNode('DU_PAGER_GUNUNG', pxToGame(162, 814)),
  DU_KYAI_GEDE: makeNode('DU_KYAI_GEDE', pxToGame(98, 862)),

  // Inner Street Grid (Raden Patah, Multatuli, Tengku Angkasa, Teuku Umar, Surya Kencana, Hasanudin, Kyai Gede, Pager Gunung, Kyai Luhur, UNPAD links)
  RP_NORTH: makeNode('RP_NORTH', { x: 48.0, z: -178.0 }),
  RP_MULTATULI: makeNode('RP_MULTATULI', pxToGame(138, 326)),
  MULTATULI_ANGKASA: makeNode('MULTATULI_ANGKASA', pxToGame(182, 322)),
  ANGKASA_MID: makeNode('ANGKASA_MID', pxToGame(218, 384)),
  ANGKASA_BEND: makeNode('ANGKASA_BEND', pxToGame(238, 428)),
  RP_TEUKU_UMAR: makeNode('RP_TEUKU_UMAR', pxToGame(122, 436)),
  TU_MID_W: makeNode('TU_MID_W', pxToGame(178, 444)),
  TU_CAMPUS_N: makeNode('TU_CAMPUS_N', pxToGame(282, 460)),
  TU_CAMPUS_E: makeNode('TU_CAMPUS_E', pxToGame(312, 489.5)),
  TU_ANGKASA: makeNode('TU_ANGKASA', pxToGame(230, 454)),
  SURYA_BORROMEUS: makeNode('SURYA_BORROMEUS', pxToGame(117, 544)),
  KYAI_GEDE_N: makeNode('KYAI_GEDE_N', pxToGame(94, 652)),
  KYAI_GEDE_MID: makeNode('KYAI_GEDE_MID', pxToGame(96, 760)),
  SURYA_HASANUDIN: makeNode('SURYA_HASANUDIN', pxToGame(112, 652)),
  HASAN_PAGER: makeNode('HASAN_PAGER', pxToGame(156, 652)),
  PAGER_GUNUNG_MID: makeNode('PAGER_GUNUNG_MID', pxToGame(159, 760)),
  HASAN_MID: makeNode('HASAN_MID', pxToGame(180, 652)),
  HASAN_KYAI_LUHUR: makeNode('HASAN_KYAI_LUHUR', pxToGame(204, 652)),
  KYAI_LUHUR_MID: makeNode('KYAI_LUHUR_MID', pxToGame(212, 742)),
  HASAN_UNPAD: makeNode('HASAN_UNPAD', pxToGame(230, 652)),
  UNPAD_INNER_N: makeNode('UNPAD_INNER_N', pxToGame(178, 478)),
  UNPAD_INNER_E: makeNode('UNPAD_INNER_E', pxToGame(230, 484)),
  SEKELOA_SELATAN: makeNode('SEKELOA_SELATAN', pxToGame(373, 278)),
  SEKELOA_RSGM: makeNode('SEKELOA_RSGM', pxToGame(385, 355)),
  KUBANG_VII: makeNode('KUBANG_VII', pxToGame(410, 258)),
  KUBANG_UTARA: makeNode('KUBANG_UTARA', pxToGame(328, 181)),
  TUBAGUS_DALAM: makeNode('TUBAGUS_DALAM', pxToGame(235, 87)),
  TUBAGUS_BEND: makeNode('TUBAGUS_BEND', pxToGame(268, 238)),
  KUBANG_I: makeNode('KUBANG_I', pxToGame(304, 223)),
  PENATA_HASAN: makeNode('PENATA_HASAN', pxToGame(233, 879)),
  HASAN_BARAT: makeNode('HASAN_BARAT', pxToGame(184, 873)),
  BAGUS_HASAN: makeNode('BAGUS_HASAN', pxToGame(309, 887)),
  JAPATI_HASAN: makeNode('JAPATI_HASAN', pxToGame(380, 885)),
  BAGUS_BEND: makeNode('BAGUS_BEND', pxToGame(306, 774)),
  JAPATI_SINGA: makeNode('JAPATI_SINGA', pxToGame(377, 740)),
  JAPATI_MONJU: makeNode('JAPATI_MONJU', pxToGame(377, 681)),
  JAPATI_SELATAN: makeNode('JAPATI_SELATAN', pxToGame(381, 922)),
  WIRAYUDA_SINGA: makeNode('WIRAYUDA_SINGA', pxToGame(430, 740)),
  WIRAYUDA_HASAN: makeNode('WIRAYUDA_HASAN', pxToGame(433, 884)),
  WIRAYUDA_MONJU: makeNode('WIRAYUDA_MONJU', pxToGame(430, 681)),
};

// Authored lengths used by the shop fronts, driveways and collision bands.
export function simpangDagoFrontageScale(from: BandungNodeId, to: BandungNodeId): number {
  const a = BANDUNG_NODES[from], b = BANDUNG_NODES[to];
  const connects = (one: BandungNodeId, two: BandungNodeId) =>
    (from === one && to === two) || (to === one && from === two);
  const metres = connects('DU_KAMPUS_N', 'DU_CURVE_N1') ? 24.4 :
    connects('DU_CURVE_N1', 'DU_CURVE_N2') ? 31 :
    connects('DU_CURVE_N2', 'SIMPANG_DAGO') ? 40.6 : 0;
  return metres ? Math.hypot(b.x - a.x, b.z - a.z) / metres : 1;
}

export type BandungRoadCategory = 'ARTERIAL' | 'COLLECTOR' | 'LOCAL' | 'STUB';
export type BandungDividerStyle = 'DOUBLE_YELLOW' | 'DASHED_WHITE' | 'NONE';

export interface BandungRoadSpec {
  id: string;
  name: string;
  shortName: string;
  category: BandungRoadCategory;
  width: number;
  sidewalkWidth: number;
  dividerStyle: BandungDividerStyle;
  nodeIds: readonly BandungNodeId[];
  /** Direction of traffic for GPS; never blocks free player movement. */
  oneWay?: boolean;
  /** True for the existing hand-crafted UNIKOM / Kampus Dago corridor (skip duplicate 3D asphalt) */
  isExistingDetailed?: boolean;
  /** Node ID at the closed outer map boundary (if this road ends in a map barrier) */
  closedEndNodeId?: BandungNodeId;
}

export const BANDUNG_ROADS: readonly BandungRoadSpec[] = [
  {
    id: 'dipati-ukur-existing',
    name: 'JL. DIPATI UKUR',
    shortName: 'Jl. Dipati Ukur',
    category: 'ARTERIAL',
    width: 12.8,
    sidewalkWidth: 2.3,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['DU_KAMPUS_N', 'DU_UNIKOM', 'DU_RP_JUNCTION', 'DU_BETUAH', 'DU_BETUAH_S'],
    isExistingDetailed: true,
  },
  {
    id: 'raden-patah-existing',
    name: 'JL. RADEN PATAH',
    shortName: 'Jl. Raden Patah',
    category: 'COLLECTOR',
    width: 9.0,
    sidewalkWidth: 1.9,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['DU_RP_JUNCTION', 'RP_STUB_WEST'],
    isExistingDetailed: true,
  },
  {
    id: 'dipati-ukur-north',
    name: 'JL. DIPATI UKUR',
    shortName: 'Jl. Dipati Ukur',
    category: 'ARTERIAL',
    width: 12.8,
    sidewalkWidth: 2.2,
    dividerStyle: 'DOUBLE_YELLOW',
    nodeIds: ['DU_KAMPUS_N', 'DU_CURVE_N1', 'DU_CURVE_N2', 'SIMPANG_DAGO'],
  },
  {
    id: 'dipati-ukur-south',
    name: 'JL. DIPATI UKUR',
    shortName: 'Jl. Dipati Ukur',
    category: 'ARTERIAL',
    width: 12.8,
    sidewalkWidth: 2.2,
    dividerStyle: 'DOUBLE_YELLOW',
    nodeIds: [
      'DU_BETUAH_S',
      'DU_MULTATULI',
      'DU_MULTATULI_JUNCTION',
      'DU_SEKELOA',
      'SEKELOA_UPPER_S',
      'DU_MID_CURVE',
      'DU_BEBEK_ALI',
      'DU_UNPAD_NE',
      'DU_UNPAD_SE',
      'DU_HASANUDIN',
      'DU_SINGA',
      'DU_WASID_N',
      'DU_KYAI_LUHUR',
      'DU_H_WASID',
      'DU_PAGER_GUNUNG',
      'DU_KYAI_GEDE',
      'SIMPANG_DU_SEL',
    ],
  },
  {
    id: 'ir-h-juanda-north-cap',
    name: 'JL. IR. H. JUANDA (DAGO)',
    shortName: 'Jl. Ir. H. Juanda',
    category: 'STUB',
    width: DU_BOULEVARD.half * 2,
    sidewalkWidth: 2.3,
    dividerStyle: 'DOUBLE_YELLOW',
    nodeIds: ['SIMPANG_DAGO', 'JUANDA_NORTH_END', 'JUANDA_NORTH_BEND', 'JUANDA_UPPER_END'],
    closedEndNodeId: 'JUANDA_UPPER_END',
  },
  {
    id: 'siliwangi',
    name: 'JL. SILIWANGI',
    shortName: 'Jl. Siliwangi',
    category: 'STUB',
    width: 9.6,
    sidewalkWidth: 1.4,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['SIMPANG_DAGO', 'SILIWANGI_BEND', 'SILIWANGI_END'],
    closedEndNodeId: 'SILIWANGI_END',
  },
  {
    id: 'tubagus-ismail-east',
    name: 'JL. TUBAGUS ISMAIL',
    shortName: 'Jl. Tubagus Ismail',
    category: 'STUB',
    width: 10.6,
    sidewalkWidth: 1.9,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['JUANDA_NORTH_BEND', 'TUBAGUS_ISMAIL_END'],
    closedEndNodeId: 'TUBAGUS_ISMAIL_END',
  },
  {
    id: 'ir-h-juanda',
    name: 'JL. IR. H. JUANDA (DAGO)',
    shortName: 'Jl. Ir. H. Juanda',
    category: 'ARTERIAL',
    width: DU_BOULEVARD.half * 2,
    sidewalkWidth: 2.3,
    dividerStyle: 'DOUBLE_YELLOW',
    nodeIds: [
      'SIMPANG_DAGO',
      'JUANDA_KAMPUS',
      'JUANDA_RP',
      'JUANDA_MULTATULI',
      'JUANDA_TU',
      'JUANDA_BORROMEUS',
      'JUANDA_HASANUDIN',
      'JUANDA_SEL_MID',
      'SIMPANG_DU_SEL',
    ],
  },
  {
    id: 'ir-h-juanda-south-cap',
    name: 'JL. IR. H. JUANDA (DAGO)',
    shortName: 'Jl. Ir. H. Juanda',
    category: 'STUB',
    width: DU_BOULEVARD.half * 2,
    sidewalkWidth: 2.3,
    dividerStyle: 'DOUBLE_YELLOW',
    nodeIds: ['SIMPANG_DU_SEL', 'JUANDA_SOUTH_END'],
    closedEndNodeId: 'JUANDA_SOUTH_END',
  },
  {
    id: 'raden-patah',
    name: 'JL. RADEN PATAH',
    shortName: 'Jl. Raden Patah',
    category: 'COLLECTOR',
    width: 9.0,
    sidewalkWidth: 1.8,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['RP_STUB_WEST', 'RP_NORTH', 'RP_MULTATULI', 'RP_TEUKU_UMAR'],
  },
  {
    id: 'juanda-raden-patah-north',
    name: 'AKSES RADEN PATAH',
    shortName: 'Akses Raden Patah',
    category: 'LOCAL',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['JUANDA_RP', 'RP_NORTH'],
  },
  {
    id: 'multatuli',
    name: 'JL. MULTATULI',
    shortName: 'Jl. Multatuli',
    category: 'LOCAL',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['JUANDA_MULTATULI', 'RP_MULTATULI', 'MULTATULI_ANGKASA', 'DU_MULTATULI_JUNCTION'],
  },
  {
    id: 'tengku-angkasa',
    name: 'JL. TENGKU ANGKASA',
    shortName: 'Jl. Tengku Angkasa',
    category: 'LOCAL',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['MULTATULI_ANGKASA', 'ANGKASA_MID', 'ANGKASA_BEND', 'TU_ANGKASA'],
  },
  {
    id: 'teuku-umar',
    name: 'JL. TEUKU UMAR',
    shortName: 'Jl. Teuku Umar',
    category: 'COLLECTOR',
    width: 9.6,
    sidewalkWidth: 1.8,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['JUANDA_TU', 'RP_TEUKU_UMAR', 'TU_MID_W', 'TU_ANGKASA', 'TU_CAMPUS_N', 'TU_CAMPUS_E', 'DU_BEBEK_ALI'],
  },
  {
    id: 'surya-kencana',
    name: 'JL. SURYA KENCANA',
    shortName: 'Jl. Surya Kencana',
    category: 'COLLECTOR',
    width: 9.0,
    sidewalkWidth: 1.8,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['RP_TEUKU_UMAR', 'SURYA_BORROMEUS', 'SURYA_HASANUDIN'],
  },
  {
    id: 'borromeus-cross',
    name: 'JL. BORROMEUS',
    shortName: 'Jl. Borromeus',
    category: 'LOCAL',
    width: 8.6,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['JUANDA_BORROMEUS', 'SURYA_BORROMEUS'],
  },
  {
    id: 'hasanudin',
    name: 'JL. HASANUDIN',
    shortName: 'Jl. Hasanudin',
    category: 'COLLECTOR',
    width: 9.6,
    sidewalkWidth: 1.8,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: [
      'JUANDA_HASANUDIN',
      'KYAI_GEDE_N',
      'SURYA_HASANUDIN',
      'HASAN_PAGER',
      'HASAN_MID',
      'HASAN_KYAI_LUHUR',
      'HASAN_UNPAD',
      'DU_HASANUDIN',
    ],
  },
  {
    id: 'imam-bonjol',
    name: 'JL. IMAM BONJOL',
    shortName: 'Jl. Imam Bonjol',
    category: 'LOCAL',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['MULTATULI_ANGKASA', 'TU_MID_W', 'UNPAD_INNER_N', 'HASAN_MID'],
  },
  {
    id: 'tengku-angkasa-south',
    name: 'JL. TENGKU ANGKASA',
    shortName: 'Jl. Tengku Angkasa',
    category: 'LOCAL',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['TU_ANGKASA', 'UNPAD_INNER_E', 'HASAN_UNPAD'],
  },
  {
    id: 'taman-fitness',
    name: 'TAMAN FITNESS',
    shortName: 'Taman Fitness',
    category: 'LOCAL',
    width: 8.4,
    sidewalkWidth: 1.5,
    dividerStyle: 'NONE',
    nodeIds: ['UNPAD_INNER_N', 'UNPAD_INNER_E'],
  },
  {
    id: 'kyai-gede-utama',
    name: 'JL. KYAI GEDE UTAMA',
    shortName: 'Jl. Kyai Gede Utama',
    category: 'LOCAL',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['KYAI_GEDE_N', 'KYAI_GEDE_MID', 'DU_KYAI_GEDE'],
  },
  {
    id: 'pager-gunung',
    name: 'JL. PAGER GUNUNG',
    shortName: 'Jl. Pager Gunung',
    category: 'LOCAL',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['HASAN_PAGER', 'PAGER_GUNUNG_MID', 'DU_PAGER_GUNUNG'],
  },
  {
    id: 'kyai-luhur',
    name: 'JL. KYAI LUHUR',
    shortName: 'Jl. Kyai Luhur',
    category: 'LOCAL',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['HASAN_KYAI_LUHUR', 'KYAI_LUHUR_MID', 'DU_KYAI_LUHUR'],
  },
  // Distinct one-way mouths; from the lower street the left-hand exit climbs to DU.
  {
    id: 'sekeloa-down', name: 'JL. SEKELOA', shortName: 'Jl. Sekeloa',
    category: 'LOCAL', width: 4.1, sidewalkWidth: 0.45, dividerStyle: 'NONE', oneWay: true,
    nodeIds: ['DU_SEKELOA', 'SEKELOA_IN_MOUTH', 'SEKELOA_IN_BEND', 'SEKELOA_FORK'],
  },
  {
    id: 'sekeloa-up', name: 'JL. SEKELOA', shortName: 'Jl. Sekeloa',
    category: 'LOCAL', width: 4.2, sidewalkWidth: 0.45, dividerStyle: 'NONE', oneWay: true,
    nodeIds: ['SEKELOA_FORK', 'SEKELOA_OUT_BEND', 'SEKELOA_OUT_MOUTH', 'SEKELOA_UPPER_S'],
  },
  // Sekeloa neighbourhood and the southern grid around Japati.
  {
    id: 'sekeloa', name: 'JL. SEKELOA', shortName: 'Jl. Sekeloa',
    category: 'LOCAL', width: 8.4, sidewalkWidth: 1.4, dividerStyle: 'NONE',
    nodeIds: ['SEKELOA_FORK', 'SEKELOA_END', 'SEKELOA_SELATAN', 'KUBANG_VII'],
  },
  {
    id: 'sekeloa-selatan', name: 'JL. SEKELOA SELATAN', shortName: 'Jl. Sekeloa Selatan',
    category: 'STUB', width: 6, sidewalkWidth: 1.4, dividerStyle: 'NONE',
    nodeIds: ['SEKELOA_SELATAN', 'SEKELOA_RSGM'],
    closedEndNodeId: 'SEKELOA_RSGM',
  },
  {
    id: 'kubang-sari-vii', name: 'JL. KUBANG SARI VII', shortName: 'Jl. Kubang Sari VII',
    category: 'LOCAL', width: 5.6, sidewalkWidth: 1.4, dividerStyle: 'NONE',
    nodeIds: ['KUBANG_VII', 'KUBANG_UTARA', 'KUBANG_I', 'TUBAGUS_BEND'],
  },
  {
    id: 'tubagus-ismail-dalam', name: 'JL. TUBAGUS ISMAIL DALAM', shortName: 'Jl. Tubagus Ismail Dalam',
    category: 'STUB', width: 6, sidewalkWidth: 1.4, dividerStyle: 'NONE',
    nodeIds: ['SEKELOA_END', 'TUBAGUS_BEND', 'TUBAGUS_DALAM'],
    closedEndNodeId: 'TUBAGUS_DALAM',
  },
  {
    id: 'singa-perbangsa', name: 'JL. SINGAPERBANGSA', shortName: 'Jl. Singaperbangsa',
    category: 'LOCAL', width: 8.4, sidewalkWidth: 1.4, dividerStyle: 'NONE',
    nodeIds: ['DU_SINGA', 'SINGA_END', 'JAPATI_SINGA', 'WIRAYUDA_SINGA'],
  },
  {
    id: 'h-wasid', name: 'JL. H. WASID', shortName: 'Jl. H. Wasid',
    category: 'LOCAL', width: 6.4, sidewalkWidth: 1.4, dividerStyle: 'NONE',
    nodeIds: ['DU_WASID_N', 'H_WASID_END', 'BAGUS_BEND'],
  },
  {
    id: 'penata-yudha', name: 'JL. PENATA YUDHA', shortName: 'Jl. Penata Yudha',
    category: 'STUB', width: 7, sidewalkWidth: 1.4, dividerStyle: 'NONE',
    nodeIds: ['DU_H_WASID', 'PENATA_HASAN', 'PENATA_YUDHA_END'],
    closedEndNodeId: 'PENATA_YUDHA_END',
  },
  {
    id: 'h-hasan', name: 'JL. H. HASAN', shortName: 'Jl. H. Hasan',
    category: 'LOCAL', width: 7, sidewalkWidth: 1.4, dividerStyle: 'NONE',
    nodeIds: ['HASAN_BARAT', 'PENATA_HASAN', 'BAGUS_HASAN', 'JAPATI_HASAN', 'WIRAYUDA_HASAN'],
  },
  {
    id: 'panatayuda', name: 'JL. PANATAYUDA', shortName: 'Jl. Panatayuda',
    category: 'LOCAL', width: 7, sidewalkWidth: 1.4, dividerStyle: 'NONE',
    nodeIds: ['HASAN_BARAT', 'H_WASID_END'],
  },
  {
    id: 'ki-bagus-rangin', name: 'JL. KI BAGUS RANGIN', shortName: 'Jl. Ki Bagus Rangin',
    category: 'LOCAL', width: 7, sidewalkWidth: 1.4, dividerStyle: 'NONE',
    nodeIds: ['SINGA_END', 'BAGUS_BEND', 'BAGUS_HASAN'],
  },
  {
    id: 'japati', name: 'JL. JAPATI', shortName: 'Jl. Japati',
    category: 'STUB', width: 9.6, sidewalkWidth: 1.4, dividerStyle: 'NONE',
    nodeIds: ['JAPATI_MONJU', 'JAPATI_SINGA', 'JAPATI_HASAN', 'JAPATI_SELATAN'],
    closedEndNodeId: 'JAPATI_SELATAN',
  },
  {
    id: 'wirayuda', name: 'JL. WIRAYUDA TIMUR', shortName: 'Jl. Wirayuda Timur',
    category: 'LOCAL', width: 8.4, sidewalkWidth: 1.4, dividerStyle: 'NONE',
    nodeIds: ['JAPATI_MONJU', 'WIRAYUDA_MONJU', 'WIRAYUDA_SINGA', 'WIRAYUDA_HASAN'],
  },
];

// ============================================================================
// MAJOR REAL-LIFE BANDUNG LANDMARKS ALONG THE LOOP
// ============================================================================
export interface BandungLandmarkSpec {
  id: string;
  x: number;
  z: number;
  label: string;
  title: string;
  subtitle: string;
  category: 'KAMPUS' | 'KULINER' | 'LAYANAN';
}

const buildMajorLandmarks = (hospitalEntrance: { x: number; z: number }): readonly BandungLandmarkSpec[] => [
  {
    id: 'simpang-dago',
    x: BANDUNG_NODES.SIMPANG_DAGO.x,
    z: BANDUNG_NODES.SIMPANG_DAGO.z,
    label: 'SD',
    title: 'Simpang Dago',
    subtitle: 'Jl. Ir. H. Juanda · Jl. Siliwangi · Jl. Dipati Ukur',
    category: 'LAYANAN',
  },
  {
    id: 'mcd-simpang-dago',
    x: (SIMPANG_DAGO_MCD_ACCESS.minX + SIMPANG_DAGO_MCD_ACCESS.maxX) / 2,
    z: SIMPANG_DAGO_MCD_ACCESS.minZ + 1,
    label: 'MD', title: 'McDonald’s Dago', subtitle: 'Akses Jl. Siliwangi', category: 'KULINER',
  },
  {
    id: 'yamaha-sentra-du',
    x: -24.7,
    z: -304.9,
    label: 'YM',
    title: 'Yamaha Sentra Anugrah Motor',
    subtitle: 'Dealer & Service Yamaha · Depan Martabak Mertua',
    category: 'LAYANAN',
  },
  {
    id: 'brother-chang-du',
    x: -22.5,
    z: -333.4,
    label: 'BC',
    title: 'Brother Chang · Dipati Ukur 73',
    subtitle: 'Cafe & Dimsum No Pork No Lard · Depan ITHB',
    category: 'KULINER',
  },
  {
    id: 'ithb-dipati-ukur',
    x: -54.0,
    z: -336.0,
    label: 'IH',
    title: 'Institut Teknologi Harapan Bangsa (ITHB)',
    subtitle: 'Kampus ITHB · Jl. Dipati Ukur No. 80-84',
    category: 'KAMPUS',
  },
  {
    id: 'makaroni-ngehe-du',
    x: -60.0,
    z: -420.8,
    label: 'MN',
    title: 'Makaroni Ngehe · Dipati Ukur',
    subtitle: 'Makaroni Ngehe, Vilour & Indomaret 80A · Jl. Dipati Ukur No. 76-80A',
    category: 'KULINER',
  },
  {
    id: 'hotel-neo-du',
    x: -68.8,
    z: -451.6,
    label: 'NH',
    title: 'Hotel NEO Dipatiukur',
    subtitle: 'Hotel NEO by ASTON · Jl. Dipati Ukur No. 72-74',
    category: 'LAYANAN',
  },
  {
    id: 'sekeloa-dipati-ukur',
    ...sekeloaPoint(0, SEKELOA_SOUTH_MOUTH_M / 2),
    label: 'SK',
    title: 'Simpang Sekeloa · Pasteur Trans',
    subtitle: 'Pasteur Trans, Baraya Travel, Sincere Cafe & Jl. Sekeloa',
    category: 'LAYANAN',
  },
  {
    id: 'optik-rizki-eye-du',
    x: -100.31,
    z: -576.62,
    label: 'RE',
    title: 'Graha 68 · Optik Rizki Eye+',
    subtitle: "d'BestO, Martabak Orins, Vapeboss 24J & Optik Rizki Eye+ · Jl. Dipati Ukur No. 68",
    category: 'LAYANAN',
  },
  {
    id: 'unpad-dipati-ukur',
    ...pxToGame(303, 553),
    label: 'UP',
    title: 'Universitas Padjadjaran (UNPAD)',
    subtitle: 'Kampus UNPAD Jl. Dipati Ukur No. 35',
    category: 'KAMPUS',
  },
  {
    id: 'monumen-perjuangan',
    ...pxToGame(407, 555),
    label: 'MP',
    title: 'Monumen Perjuangan (MONJU)',
    subtitle: 'Monumen Perjuangan Rakyat Jawa Barat · Jl. Dipati Ukur',
    category: 'LAYANAN',
  },
  {
    id: 'rs-borromeus',
    ...hospitalEntrance,
    label: 'RS',
    title: 'RS Santo Borromeus',
    subtitle: 'Rumah Sakit Jl. Ir. H. Juanda No. 100',
    category: 'LAYANAN',
  },
  {
    id: 'bebek-ali-borme',
    ...pxToGame(276, 444),
    label: 'BA',
    title: 'Bebek Ali Borme',
    subtitle: 'Kuliner Legendaris Jl. Teuku Umar · Dipati Ukur',
    category: 'KULINER',
  },
  {
    id: 'simpang-du-selatan',
    x: BANDUNG_NODES.SIMPANG_DU_SEL.x,
    z: BANDUNG_NODES.SIMPANG_DU_SEL.z,
    label: 'DS',
    title: 'Simpang Dipati Ukur Selatan · Pasupati',
    subtitle: 'Jl. Layang Prof. Mochtar Kusumaatmadja · Dago',
    category: 'LAYANAN',
  },
];

// ============================================================================
// FLATTENED ROAD SEGMENTS + SPATIAL HASH GRID (O(1) QUERIES)
// ============================================================================
export interface BandungRoadSegment {
  oneWay?: boolean;
  roadId: string;
  roadName: string;
  category: BandungRoadCategory;
  width: number;
  halfWidth: number;
  sidewalkWidth: number;
  isExistingDetailed: boolean;
  fromNodeId: BandungNodeId;
  toNodeId: BandungNodeId;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  length: number;
  dirX: number;
  dirZ: number;
  normX: number;
  normZ: number;
}

export const BANDUNG_ROAD_SEGMENTS: readonly BandungRoadSegment[] = (() => {
  const segs: BandungRoadSegment[] = [];
  for (const road of BANDUNG_ROADS) {
    for (let i = 0; i + 1 < road.nodeIds.length; i += 1) {
      const a = BANDUNG_NODES[road.nodeIds[i]];
      const b = BANDUNG_NODES[road.nodeIds[i + 1]];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length < 1e-4) continue;
      const dirX = dx / length;
      const dirZ = dz / length;
      let width = road.width;
      if (a.id === 'DU_BEBEK_ALI' && b.id === 'DU_UNPAD_NE') width = DU_FORK_HALF_WIDTH * 2;
      if (a.id === 'DU_UNPAD_NE' && b.id === 'DU_UNPAD_SE') width = DU_BOULEVARD.half * 2;
      segs.push({
        roadId: road.id,
        roadName: road.name,
        oneWay: road.oneWay === true,
        category: road.category,
        width,
        halfWidth: width * 0.5,
        sidewalkWidth: road.sidewalkWidth,
        isExistingDetailed: Boolean(road.isExistingDetailed),
        fromNodeId: a.id,
        toNodeId: b.id,
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
        length,
        dirX,
        dirZ,
        normX: -dirZ,
        normZ: dirX,
      });
    }
  }
  return segs;
})();

function pointToSegmentDistSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { distSq: number; t: number; cx: number; cz: number } {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq)) : 0;
  const cx = ax + dx * t;
  const cz = az + dz * t;
  const ex = px - cx;
  const ez = pz - cz;
  return { distSq: ex * ex + ez * ez, t, cx, cz };
}

const SPATIAL_CELL = 40;
function spatialKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export const BANDUNG_ROAD_PATHS = buildRoadPaths(BANDUNG_ROAD_SEGMENTS);

// Both neighbours use the same sidewalk edge and party-wall direction at a bend.
export function simpangDagoFrontageMap(from: BandungNodeId, to: BandungNodeId) {
  const seg = BANDUNG_ROAD_SEGMENTS.find(s =>
    (s.fromNodeId === from && s.toNodeId === to) || (s.fromNodeId === to && s.toNodeId === from))!;
  const path = BANDUNG_ROAD_PATHS.paths.get(seg)!;
  const sign = seg.fromNodeId === from ? 1 : -1;
  const first = sign === 1 ? path[0] : path[path.length - 1];
  const last = sign === 1 ? path[path.length - 1] : path[0];
  const origin = BANDUNG_NODES[from];
  const tx = sign * seg.dirX, tz = sign * seg.dirZ;
  const edge = seg.halfWidth + seg.sidewalkWidth;
  return (depth: number, along: number) => {
    const m = Math.max(0, Math.min(seg.length, along));
    const frame = roadFrameAt(path, sign === 1 ? m : seg.length - m);
    // Spread the change of wall angle over the block so deep buildings don't fold.
    const t = m / seg.length;
    const nx = first.nx + (last.nx - first.nx) * t;
    const nz = first.nz + (last.nz - first.nz) * t;
    const dx = frame.x - origin.x - sign * (edge * frame.nx + depth * nx);
    const dz = frame.z - origin.z - sign * (edge * frame.nz + depth * nz);
    return { x: dx * tz - dz * tx - edge, z: dx * tx + dz * tz + (along - m) };
  };
}

// Index just the short chords at bends, retaining one entry per straight.
// The routing graph and its node IDs stay unchanged.
const surfaceChords = BANDUNG_ROAD_SEGMENTS.flatMap(source => {
  const path = BANDUNG_ROAD_PATHS.paths.get(source)!;
  return path.slice(1).map((b, i) => {
    const a = path[i];
    const halfWidth = roadHalfWidthAt(source, a.m), endWidth = roadHalfWidthAt(source, b.m);
    return { source, ax: a.x, az: a.z, bx: b.x, bz: b.z, start: a.m, end: b.m,
      halfWidth, endWidth, sidewalkWidth: source.sidewalkWidth };
  });
});
const roadSegmentsByCell = new Map<string, typeof surfaceChords>();
for (const seg of surfaceChords) {
  const pad = Math.max(seg.halfWidth, seg.endWidth) + seg.sidewalkWidth + 4.0;
  const x0 = Math.floor((Math.min(seg.ax, seg.bx) - pad) / SPATIAL_CELL);
  const x1 = Math.floor((Math.max(seg.ax, seg.bx) + pad) / SPATIAL_CELL);
  const z0 = Math.floor((Math.min(seg.az, seg.bz) - pad) / SPATIAL_CELL);
  const z1 = Math.floor((Math.max(seg.az, seg.bz) + pad) / SPATIAL_CELL);
  for (let cx = x0; cx <= x1; cx += 1) {
    for (let cz = z0; cz <= z1; cz += 1) {
      const k = spatialKey(cx, cz);
      let arr = roadSegmentsByCell.get(k);
      if (!arr) {
        arr = [];
        roadSegmentsByCell.set(k, arr);
      }
      arr.push(seg);
    }
  }
}

export interface BandungRoadSurfaceHit {
  onRoad: boolean;
  onSidewalk: boolean;
  roadId: string | null;
  roadName: string | null;
  distToCenter: number;
}

/**
 * O(1) spatial-hash surface query returning whether (x, z) lies on a Bandung asphalt road
 * or flanking raised sidewalk, plus the nearest street name.
 */
export function queryBandungRoadSurface(x: number, z: number): BandungRoadSurfaceHit {
  for (const lane of DAGO_SIDE_STREETS) {
    const dx = x - lane.center.x, dz = z - lane.center.z;
    const back = 2 - dx * lane.sin - dz * lane.cos;
    if (back < -6.7 || back > lane.parcel.depth - .5) continue;
    const dist = Math.abs(dx * lane.cos - dz * lane.sin);
    if (dist > lane.parcel.width / 2) continue;
    let half = lane.width / 2;
    if (lane.junction && back < lane.junction.edge) {
      const { edge, radius } = lane.junction;
      if (back < edge - radius) {
        // The entire approach is part of the main carriageway.
        if (dist > half) continue;
      } else {
        half += radius - Math.sqrt(Math.max(0, radius ** 2 - (edge - back) ** 2));
      }
    }
    const onRoad = dist <= half;
    return { onRoad, onSidewalk: !onRoad, roadId: lane.id, roadName: lane.title, distToCenter: dist };
  }
  const cx = Math.floor(x / SPATIAL_CELL);
  const cz = Math.floor(z / SPATIAL_CELL);
  const surapati = PASUPATI_TURN.surapatiDistance(x, z);
  if (Number.isFinite(surapati)) {
    return { onRoad: true, onSidewalk: false, roadId: 'surapati', roadName: 'Jl. Surapati', distToCenter: surapati };
  }
  const list = roadSegmentsByCell.get(spatialKey(cx, cz));
  if (!list || list.length === 0) {
    return { onRoad: false, onSidewalk: false, roadId: null, roadName: null, distToCenter: Infinity };
  }

  const hub = BANDUNG_NODES.SIMPANG_DAGO;
  let onRoad = (x - hub.x) ** 2 + (z - hub.z) ** 2 <= SIMPANG_DAGO_RADIUS ** 2;
  let onSidewalk = false;
  let bestDist = Infinity;
  let bestRoadId: string | null = null;
  let bestRoadName: string | null = null;

  for (let i = 0; i < list.length; i += 1) {
    const seg = list[i];
    const hit = pointToSegmentDistSq(x, z, seg.ax, seg.az, seg.bx, seg.bz);
    // Caps on each 1 m slice would leak the widest cross section onto the taper.
    if (seg.halfWidth !== seg.endWidth && (hit.t === 0 || hit.t === 1)) {
      const along = (x - seg.source.ax) * seg.source.dirX + (z - seg.source.az) * seg.source.dirZ;
      if (along < seg.start - .001 || along > seg.end + .001) continue;
    }
    const dist = Math.sqrt(hit.distSq);
    const halfWidth = seg.halfWidth + (seg.endWidth - seg.halfWidth) * hit.t;
    if (dist <= halfWidth + 0.15) {
      onRoad = true;
    } else if (dist <= halfWidth + seg.sidewalkWidth + 0.15) {
      onSidewalk = true;
    }
    if (dist < bestDist) {
      bestDist = dist;
      bestRoadId = seg.source.roadId;
      bestRoadName = seg.source.roadName;
    }
  }

  if (!onRoad && PASUPATI_TURN.contains(x, z)) onRoad = true;
  if (onSidewalk && !onRoad) {
    for (const kerb of DAGO_INSET_KERBS) {
      const { segment: s, profile, start, end } = kerb;
      const dx = x - s.ax, dz = z - s.az;
      const along = dx * s.dirX + dz * s.dirZ;
      if (along < start || along > end) continue;
      const across = dx * s.dirZ - dz * s.dirX;
      if (across < s.halfWidth) continue;
      for (let i = 1; i < profile.length; i++) {
        const a = profile[i - 1], b = profile[i];
        if (along > b.along) continue;
        const t = (along - a.along) / (b.along - a.along);
        onRoad = across <= a.edge + t * (b.edge - a.edge);
        break;
      }
    }
  }
  return {
    onRoad,
    onSidewalk: !onRoad && onSidewalk,
    roadId: bestDist <= 18 ? bestRoadId : null,
    roadName: bestDist <= 18 ? bestRoadName : null,
    distToCenter: bestDist,
  };
}

// ============================================================================
// CLOSED OUTER STUB ROADBLOCKS ("nanti di game hanya segini jalannya/map")
// ============================================================================
export interface BandungRoadblockSpec {
  id: string;
  roadId: string;
  roadName: string;
  nodeId: BandungNodeId;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  yaw: number;
  width: number;
  colliders: readonly BandungAabb2D[];
}

export const BANDUNG_ROADBLOCKS: readonly BandungRoadblockSpec[] = (() => {
  const blocks: BandungRoadblockSpec[] = [];
  for (const road of BANDUNG_ROADS) {
    if (!road.closedEndNodeId) continue;
    const endIdx = road.nodeIds.indexOf(road.closedEndNodeId);
    if (endIdx < 0) continue;
    const prevIdx = endIdx > 0 ? endIdx - 1 : 1;
    const endNode = BANDUNG_NODES[road.nodeIds[endIdx]];
    const prevNode = BANDUNG_NODES[road.nodeIds[prevIdx]];
    const dx = endNode.x - prevNode.x;
    const dz = endNode.z - prevNode.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;
    const normX = -dirZ;
    const normZ = dirX;
    // Place barrier 3.5m inside the stub endpoint so the asphalt extends cleanly under the barricade
    const bx = endNode.x - dirX * 3.5;
    const bz = endNode.z - dirZ * 3.5;
    const barrierSpan = road.width + road.sidewalkWidth * 2 + 1.0;
    // Build 2 backing rows of tight overlapping AABBs along the perpendicular barrier line (zero diagonal gap & zero tunneling!)
    const colliders: BandungAabb2D[] = [];
    const steps = 5;
    for (const depthOff of [0, 2.2]) {
      for (let s = 0; s < steps; s += 1) {
        const u = (s / (steps - 1) - 0.5) * barrierSpan;
        const px = bx + dirX * depthOff + normX * u;
        const pz = bz + dirZ * depthOff + normZ * u;
        const half = Math.max(1.4, barrierSpan / (steps * 1.45));
        colliders.push({
          id: `bandung-roadblock-${road.id}-${depthOff > 0 ? 'b' : 'f'}-${s}`,
          minX: px - half,
          maxX: px + half,
          minZ: pz - half,
          maxZ: pz + half,
        });
      }
    }
    blocks.push({
      id: `roadblock-${road.id}`,
      roadId: road.id,
      roadName: road.name,
      nodeId: endNode.id,
      x: bx,
      z: bz,
      dirX,
      dirZ,
      yaw: Math.atan2(normX, normZ),
      width: barrierSpan,
      colliders,
    });
  }
  return blocks;
})();

// ============================================================================
// DETERMINISTIC ZERO-OVERLAP DUMMY BUILDINGS + LANDMARK COMPLEXES
// ============================================================================
export type BandungDummyBuildingKind = 'RUKO' | 'CAMPUS' | 'HOSPITAL' | 'HOUSE' | 'OFFICE';

export interface BandungDummyBuilding {
  id: string;
  cx: number;
  cz: number;
  width: number;
  depth: number;
  height: number;
  rotY: number;
  colorHex: number;
  roofHex: number;
  kind: BandungDummyBuildingKind;
  /** Optional explicit roof archetype override (e.g. heritage maroon hipped roofs on RS Santo Borromeus) */
  roofStyle?: 'HIPPED' | 'FLAT';
  label?: string;
  /** Blender footprints provide collision and map data. Their meshes come from the street GLB. */
  source?: 'OSM' | 'BLENDER';
  frontage?: { title: string; street: string };
}

// ============================================================================
// RS SANTO BORROMEUS SATELLITE COMPOUND MAPPING (Jl. Ir. H. Juanda x Jl. Hasanudin x Jl. Surya Kencana)
// ============================================================================
export const BORROMEUS_COMPOUND_BOUNDS_PX = {
  minPx: 32,
  maxPx: 112,
  minPy: 546,
  maxPy: 649,
} as const;

export function isPointInsideBorromeusCompound(x: number, z: number): boolean {
  const { mx, mz } = worldToNorthUpMap(x, z);
  const px = ANCHOR_UNIKOM_PX + mx / BANDUNG_MAP_SCALE_M_PER_PX;
  const py = ANCHOR_UNIKOM_PY + mz / BANDUNG_MAP_SCALE_M_PER_PX;
  return (
    px >= BORROMEUS_COMPOUND_BOUNDS_PX.minPx &&
    px <= BORROMEUS_COMPOUND_BOUNDS_PX.maxPx &&
    py >= BORROMEUS_COMPOUND_BOUNDS_PX.minPy &&
    py <= BORROMEUS_COMPOUND_BOUNDS_PX.maxPy
  );
}

export interface BorromeusCompoundZone {
  id: string;
  kind: 'PARKING' | 'GARDEN';
  cx: number;
  cz: number;
  width: number;
  depth: number;
  rotY: number;
}

export const BORROMEUS_COMPOUND_ZONES: readonly BorromeusCompoundZone[] = (() => {
  const rotY = -BANDUNG_DIPATI_ANGLE_RAD;
  const mk = (
    id: string,
    kind: 'PARKING' | 'GARDEN',
    px: number,
    py: number,
    width: number,
    depth: number
  ): BorromeusCompoundZone => {
    const pt = pxToGame(px, py);
    return { id, kind, cx: pt.x, cz: pt.z, width, depth, rotY };
  };
  return [
    // Paved internal hospital parking & circulation aprons
    mk('borromeus-west-drive', 'PARKING', 42.5, 597.5, 17.5, 144),
    mk('borromeus-south-forecourt', 'PARKING', 69.5, 639.8, 98, 15.5),
    mk('borromeus-east-drive', 'PARKING', 98.5, 598.0, 10.5, 138),
    mk('borromeus-central-parking', 'PARKING', 49.5, 610.0, 16, 36),
    // Inner courtyard gardens & lush Surya Kencana east tree belt
    mk('borromeus-north-garden', 'GARDEN', 58.0, 556.0, 34, 14),
    mk('borromeus-inner-courtyard', 'GARDEN', 78.5, 581.5, 50, 16),
    mk('borromeus-east-trees-strip', 'GARDEN', 104.2, 597.5, 8.5, 144),
  ];
})();

// ============================================================================
// UNIVERSITAS PADJADJARAN (UNPAD) KAMPUS DIPATI UKUR SATELLITE COMPOUND MAPPING
// ============================================================================
export const UNPAD_COMPOUND_BOUNDS_PX = {
  minPx: 234,
  maxPx: 352,
  minPy: 462,
  maxPy: 648,
} as const;

export const UNPAD_FOUNTAIN_POS: BandungPoint2D = pxToGame(325, 555);

// Continue the campus fence around the wide shoulder to the south curb of Teuku Umar.
// Both the visual bays and the collision strips use this centreline.
export const UNPAD_FORK_FENCE = [
  pxToGame(312, 495), pxToGame(331, 495), pxToGame(336, 503),
  pxToGame(341, 509), pxToGame(347, 514), pxToGame(348.95, 518.65),
];

export function isPointInsideUnpadCompound(x: number, z: number): boolean {
  const { mx, mz } = worldToNorthUpMap(x, z);
  const px = ANCHOR_UNIKOM_PX + mx / BANDUNG_MAP_SCALE_M_PER_PX;
  const py = ANCHOR_UNIKOM_PY + mz / BANDUNG_MAP_SCALE_M_PER_PX;
  if (py < UNPAD_COMPOUND_BOUNDS_PX.minPy || py > UNPAD_COMPOUND_BOUNDS_PX.maxPy) {
    return false;
  }
  // The campus starts on the far side of Teuku Umar, behind the corner shops.
  if (px > 282 && py < 464 + Math.min(1, (px - 282) / 30) * 29.5) return false;
  const eastLimitPx =
    py < 515
      ? 324 + 32 * ((py - 464) / 51) - 5.5
      : py <= 594
        ? 352.0
        : 358 - 44 * ((py - 594) / 56) - 5.5;
  return px >= UNPAD_COMPOUND_BOUNDS_PX.minPx && px <= eastLimitPx;
}

export const UNPAD_COMPOUND_ZONES: readonly BorromeusCompoundZone[] = (() => {
  const rotY = -BANDUNG_DIPATI_ANGLE_RAD;
  const mk = (
    id: string,
    kind: 'PARKING' | 'GARDEN',
    px: number,
    py: number,
    width: number,
    depth: number
  ): BorromeusCompoundZone => {
    const pt = pxToGame(px, py);
    return { id, kind, cx: pt.x, cz: pt.z, width, depth, rotY };
  };
  return [
    // Paved campus parking plazas & internal circulation spine
    mk('unpad-north-parking', 'PARKING', 296, 502, 44, 25),
    mk('unpad-fountain-plaza', 'PARKING', 326, 555, 36, 20),
    mk('unpad-south-parking', 'PARKING', 307, 614, 34, 34),
    mk('unpad-inner-spine-drive', 'PARKING', 286, 575, 14, 105),
    // Twin lush green front lawns along Jl. Dipati Ukur
    mk('unpad-north-lawn', 'GARDEN', 326, 531, 36, 38),
    mk('unpad-south-lawn', 'GARDEN', 325, 579, 34, 36),
  ];
})();

// ============================================================================
// MONUMEN PERJUANGAN RAKYAT JAWA BARAT (MONJU) & TAMAN 1 SATELLITE COMPOUND
// Directly east across Jl. Dipati Ukur from UNPAD (aligned 1:1 with crosswalk py=555)
// ============================================================================
export const MONJU_COMPOUND_BOUNDS_PX = {
  minPx: 310,
  maxPx: 458,
  minPy: 486,
  maxPy: 676,
} as const;

export const MONJU_CENTER_POS: BandungPoint2D = pxToGame(407, 555);
export const MONJU_SOUTH_POOL_POS: BandungPoint2D = pxToGame(407, 626);

/**
 * Monument frame of MONJU in game space: plaza centre plus the unit vectors of real East and real South.
 * The monument faces real South (towards Gedung Sate); `rotY` turns a builder frame with +X = East, +Z = South.
 */
export const MONJU_FRAME = {
  cx: MONJU_CENTER_POS.x,
  cz: MONJU_CENTER_POS.z,
  eastX: -Math.cos(BANDUNG_DIPATI_ANGLE_RAD),
  eastZ: -Math.sin(BANDUNG_DIPATI_ANGLE_RAD),
  southX: Math.sin(BANDUNG_DIPATI_ANGLE_RAD),
  southZ: -Math.cos(BANDUNG_DIPATI_ANGLE_RAD),
  rotY: Math.PI - BANDUNG_DIPATI_ANGLE_RAD,
} as const;

/** World (x, z) -> metres East / South of the MONJU plaza centre. */
export function worldToMonjuLocal(x: number, z: number): { e: number; s: number } {
  const dx = x - MONJU_FRAME.cx;
  const dz = z - MONJU_FRAME.cz;
  return {
    e: dx * MONJU_FRAME.eastX + dz * MONJU_FRAME.eastZ,
    s: dx * MONJU_FRAME.southX + dz * MONJU_FRAME.southZ,
  };
}

/** True on the stepped MONJU mound (plaza, stairs, terrace, museum ring). */
export function isOnMonjuMound(x: number, z: number): boolean {
  const dx = x - MONJU_FRAME.cx;
  const dz = z - MONJU_FRAME.cz;
  return dx * dx + dz * dz <= (MONJU_PLAN.lowerStairR + 1.5) * (MONJU_PLAN.lowerStairR + 1.5);
}

/** Walkable height above the sidewalk datum on the MONJU mound (0 everywhere else). */
export function getMonjuGroundOffset(x: number, z: number): number {
  if (!isOnMonjuMound(x, z)) return 0;
  const { e, s } = worldToMonjuLocal(x, z);
  return monjuLocalGroundOffset(e, s);
}

/**
 * True when `(x, z)` lies inside the 1:1 photo-detailed Jl. Dipati Ukur front building corridor
 * stretching from Dokter Gigi / Baso Aci Tulang Muda (south of Akhbar Print, z = -252.8)
 * through OXVA / Martabak Pecenongan 78 and ITHB / Kampus Harapan Bangsa (z = -370.5).
 * Capped to lateral depth <= 28.5m so deeper back-row residential OSM blocks remain intact.
 */
export function isPointInsideAkhbarToIthbStrip(x: number, z: number): boolean {
  if (z > -252.5 || z < -371.5) return false;
  if (z >= -282.5) {
    return x >= -74.0 && x <= -47.0;
  }
  const a = BANDUNG_NODES.DU_BETUAH_S;
  const b = BANDUNG_NODES.DU_MULTATULI;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const dirX = dx / len;
  const dirZ = dz / len;
  const leftX = dirZ;
  const leftZ = -dirX;
  const along = (x - a.x) * dirX + (z - a.z) * dirZ;
  const lat = (x - a.x) * leftX + (z - a.z) * leftZ;
  return along >= -0.5 && along <= 89.5 && lat >= 6.0 && lat <= 28.5;
}

/**
 * True when `(x, z)` lies inside the 1:1 photo-detailed East-side frontage opposite Martabak Mertua & ITHB
 * along DU_BETUAH_S -> DU_MULTATULI (Classic White Villa -> Black Gable -> Yamaha -> NO PORK LARD -> Brother Chang 73 -> Fore).
 */
export function isPointInsideYamahaOppositeStrip(x: number, z: number): boolean {
  if (z > -276.0 || z < -376.0) return false;
  const a = BANDUNG_NODES.DU_BETUAH_S;
  const b = BANDUNG_NODES.DU_MULTATULI;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const dirX = dx / len;
  const dirZ = dz / len;
  const leftX = dirZ;
  const leftZ = -dirX;
  const along = (x - a.x) * dirX + (z - a.z) * dirZ;
  const lat = (x - a.x) * leftX + (z - a.z) * leftZ;
  return along >= -5.0 && along <= 94.0 && lat >= -38.0 && lat <= -8.0;
}

/**
 * True when `(x, z)` lies inside the 1:1 photo-detailed Jl. Dipati Ukur continuation
 * from ITHB South End / Warmindo Gede MiMilik / Indomaret 80A through Vilour 76A, Makaroni Ngehe 76,
 * AND the opposite East corners of Jl. Multatuli (North hedge, Sambal Ndower, coffee bawa).
 */
export function isPointInsideIthbToMakaroniStrip(x: number, z: number): boolean {
  if (z > -367.5 || z < -438.0) return false;
  const a = BANDUNG_NODES.DU_MULTATULI;
  const b = BANDUNG_NODES.DU_SEKELOA;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const dirX = dx / len;
  const dirZ = dz / len;
  const leftX = dirZ;
  const leftZ = -dirX;
  const along = (x - a.x) * dirX + (z - a.z) * dirZ;
  const lat = (x - a.x) * leftX + (z - a.z) * leftZ;
  const onWestRow = along >= -4.5 && along <= 58.0 && lat >= 6.0 && lat <= 28.5;
  const onEastMultatuliRow = along >= 20.0 && along <= 58.5 && lat >= -28.5 && lat <= -6.5;
  return onWestRow || onEastMultatuliRow;
}

/**
 * True when `(x, z)` lies inside the 1:1 photo-detailed Hotel NEO Dipatiukur (by ASTON) lot
 * immediately South of Makaroni Ngehe along DU_MULTATULI -> DU_SEKELOA (Jl. Dipati Ukur No. 72-74).
 */
export function isPointInsideNeoHotelStrip(x: number, z: number): boolean {
  if (z > -422.0 || z < -484.0) return false;
  const a = BANDUNG_NODES.DU_MULTATULI;
  const b = BANDUNG_NODES.DU_SEKELOA;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const dirX = dx / len;
  const dirZ = dz / len;
  const leftX = dirZ;
  const leftZ = -dirX;
  const along = (x - a.x) * dirX + (z - a.z) * dirZ;
  const lat = (x - a.x) * leftX + (z - a.z) * leftZ;
  return along >= 55.5 && along <= 106.5 && lat >= 6.0 && lat <= 29.0;
}

/**
 * True when `(x, z)` lies inside the 1:1 photo-detailed strip from Zero Scale & Pasteur Trans Glass Arcade
 * through the Queen Juice / Es Teler Queen 99 / Cakwe Odading street carts & Jl. Sekeloa corner warung.
 */
export function isPointInsideNeoToSekeloaStrip(x: number, z: number): boolean {
  if (z > -468.0 || z < -548.0) return false;
  const a = BANDUNG_NODES.DU_MULTATULI;
  const b = BANDUNG_NODES.DU_SEKELOA;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const dirX = dx / len;
  const dirZ = dz / len;
  const leftX = dirZ;
  const leftZ = -dirX;
  const along = (x - a.x) * dirX + (z - a.z) * dirZ;
  const lat = (x - a.x) * leftX + (z - a.z) * leftZ;
  return (
    // Waroeng Steak, east of the Zero Scale / Maujual boundary.
    (along >= 98 && along <= 126 && lat <= -7 && lat >= -32) ||
    (along >= 104.0 && along <= 147.0 && lat >= 6.0 && lat <= 29.0) ||
    (along >= 158.0 && along <= 168.0 && lat >= 7.5 && lat <= 24.0)
  );
}

/**
 * True when `(x, z)` lies inside the 1:1 photo-detailed strip from Jl. Sekeloa south corner
 * through Service HP Disini, d'BestO, Jawara Group, Epson/Canon Photo Copy, Yakiniku Noki,
 * Graha 68 (Martabak Orins / Cloud Laundry), Vapeboss 24 Jam & Optik Rizki Eye+.
 */
export function isPointInsideSekeloaToRizkiEyeStrip(x: number, z: number): boolean {
  if (z > -526.0 || z < -604.0) return false;
  const a = BANDUNG_NODES.DU_SEKELOA;
  const b = BANDUNG_NODES.DU_MID_CURVE;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const dirX = dx / len;
  const dirZ = dz / len;
  const leftX = dirZ;
  const leftZ = -dirX;
  const along = (x - a.x) * dirX + (z - a.z) * dirZ;
  const lat = (x - a.x) * leftX + (z - a.z) * leftZ;
  return along >= 15.5 && along <= 77.5 && lat >= 6.0 && lat <= 29.0;
}

/**
 * True when `(x, z)` lies inside the 1:1 photo-detailed inner-curve East strip along `dipati-ukur-north`
 * (`DU_KAMPUS_N -> DU_CURVE_N1 -> DU_CURVE_N2 -> SIMPANG_DAGO`):
 * Heritage House, Almaz Fried Chicken Dipatiukur, DayTrans Shuttle Pool, Warung Kopi Abah,
 * Mie Ayam Djadoel GODAGO, Circle K Simpang Dago & Lintas Shuttle Office.
 * Stays strictly clear of `SIMPANG_DAGO` junction & Jl. Ir. H. Juanda and preserves outer-side OSM buildings!
 */
export function isPointInsideSimpangDagoEastStrip(x: number, z: number): boolean {
  if (x < -44 || x > DAGO_CENTER.x + 4 || z < 60 || z > DAGO_CENTER.z + 2) return false;
  const segs: ReadonlyArray<{
    a: BandungRoadNode;
    b: BandungRoadNode;
    minAlong: number;
    maxAlong: number;
  }> = [
    { a: BANDUNG_NODES.DU_KAMPUS_N, b: BANDUNG_NODES.DU_CURVE_N1, minAlong: 0.0, maxAlong: 30 },
    { a: BANDUNG_NODES.DU_CURVE_N1, b: BANDUNG_NODES.DU_CURVE_N2, minAlong: -1.0, maxAlong: 40 },
    { a: BANDUNG_NODES.DU_CURVE_N2, b: BANDUNG_NODES.SIMPANG_DAGO, minAlong: -1.0, maxAlong: 39 },
  ];
  for (let i = 0; i < segs.length; i += 1) {
    const { a, b, minAlong, maxAlong } = segs[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    // Inner-curve East normal: N_inner = (+tz, -tx)
    const nx = tz;
    const nz = -tx;
    const along = (x - a.x) * tx + (z - a.z) * tz;
    const lat = (x - a.x) * nx + (z - a.z) * nz;
    if (along >= minAlong && along <= maxAlong && lat >= 7.5 && lat <= 30.0) {
      return true;
    }
  }
  return false;
}

/**
 * True when `(x, z)` lies inside the 1:1 photo-detailed OUTER (North/West) strip along `dipati-ukur-north`
 * (`SIMPANG_DAGO -> DU_CURVE_N2 -> DU_CURVE_N1 -> DU_KAMPUS_N`):
 * Warteg Simpang Dago, Bhisa Shuttle, Bolu Susu Lembang, Pasteur Trans / RM Pondok Kamu,
 * Toko Sumber Rezeki / Bubur Lemu, King Photo Copy, Pusat Gadai Indonesia, Rindu 99 Printing,
 * Villa Parfum, Sultan Global, Tiga Putra / MLD SPOT, Vape Bandung Store, Heritage Yellow House,
 * Saji Rasa Sambal Bakar / Caffé, Gadai Express / Dipati Ukur Motor (Shell HELIX) & Bengkel Mizzle.
 * Starts at `along >= 8.5m` from `SIMPANG_DAGO` so `SIMPANG_DAGO` junction & Jl. Ir. H. Juanda stay 100% clear!
 */
export function isPointInsideSimpangDagoWestStrip(x: number, z: number): boolean {
  if (x < -72 || x > DAGO_CENTER.x || z < 80 || z > DAGO_CENTER.z + 34) return false;
  const segs: ReadonlyArray<{
    a: BandungRoadNode;
    b: BandungRoadNode;
    minAlong: number;
    maxAlong: number;
  }> = [
    { a: BANDUNG_NODES.SIMPANG_DAGO, b: BANDUNG_NODES.DU_CURVE_N2, minAlong: 8.5, maxAlong: 50 },
    { a: BANDUNG_NODES.DU_CURVE_N2, b: BANDUNG_NODES.DU_CURVE_N1, minAlong: -1.0, maxAlong: 40 },
    { a: BANDUNG_NODES.DU_CURVE_N1, b: BANDUNG_NODES.DU_KAMPUS_N, minAlong: -1.0, maxAlong: 30 },
  ];
  for (let i = 0; i < segs.length; i += 1) {
    const { a, b, minAlong, maxAlong } = segs[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    // Outer (North/West) normal when traversing SIMPANG_DAGO -> DU_KAMPUS_N: N_outer = (+tz, -tx)
    const nx = tz;
    const nz = -tx;
    const along = (x - a.x) * tx + (z - a.z) * tz;
    const lat = (x - a.x) * nx + (z - a.z) * nz;
    if (along >= minAlong && along <= maxAlong && lat >= 7.5 && lat <= 30.0) {
      return true;
    }
  }
  return false;
}

export function isPointInsideSimpangDagoHub(x: number, z: number): boolean {
  // Reserve the tower, parking apron, access road and the three smaller corners.
  if (x >= 31 && x <= 86 && z >= 172 && z <= 239) return true;
  if (x >= 53 && x <= 79 && z >= 127 && z <= 166) return true;
  if (x >= 23 && x <= 40 && z >= 143 && z <= 154) return true;
  if (x >= -3 && x <= 26 && z >= 174 && z <= 209) return true;
  return false;
}

/**
 * True when `(x, z)` lies inside the 1:1 Monju outer perimeter fence, gates, guardhouse,
 * banyan motorcycle lot & Le Minerale warung strip along `DU_UNPAD_NE -> DU_UNPAD_SE`
 * (`lz = -1.0 .. 143.0`, strictly on the Monju East side `lat = 7.5 .. 26.0`).
 * Prevents procedural or OSM dummy buildings from intruding into the South-West gate / warung corner.
 */
export function isPointInsideMonjuOuterPerimeterStrip(x: number, z: number): boolean {
  const a = BANDUNG_NODES.DU_UNPAD_NE;
  const b = BANDUNG_NODES.DU_UNPAD_SE;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const tx = dx / len;
  const tz = dz / len;
  // Verified East/Monju normal N_monju = (+tz, -tx) pointing from road toward MONJU_FRAME
  const nx = tz;
  const nz = -tx;
  const along = (x - a.x) * tx + (z - a.z) * tz;
  const lat = (x - a.x) * nx + (z - a.z) * nz;
  return along >= -1.0 && along <= 143.0 && lat >= 7.5 && lat <= 26.0;
}

export function isPointInsideMonjuCompound(x: number, z: number): boolean {
  const { mx, mz } = worldToNorthUpMap(x, z);
  const px = ANCHOR_UNIKOM_PX + mx / BANDUNG_MAP_SCALE_M_PER_PX;
  const py = ANCHOR_UNIKOM_PY + mz / BANDUNG_MAP_SCALE_M_PER_PX;
  if (py < MONJU_COMPOUND_BOUNDS_PX.minPy || py > MONJU_COMPOUND_BOUNDS_PX.maxPy) {
    return false;
  }
  const westLimitPx =
    py < 515
      ? 324 + 32 * ((py - 464) / 51) + 6.0
      : py <= 594
        ? 363.5
        : py <= 650
          ? 358 - 44 * ((py - 594) / 56) + 6.5
          : 314 - 40 * ((py - 650) / 60) + 6.5;
  return px >= westLimitPx && px <= MONJU_COMPOUND_BOUNDS_PX.maxPx;
}

export const MONJU_COMPOUND_ZONES: readonly BorromeusCompoundZone[] = (() => {
  const rotY = -BANDUNG_DIPATI_ANGLE_RAD;
  const mk = (
    id: string,
    kind: 'PARKING' | 'GARDEN',
    px: number,
    py: number,
    width: number,
    depth: number
  ): BorromeusCompoundZone => {
    const pt = pxToGame(px, py);
    return { id, kind, cx: pt.x, cz: pt.z, width, depth, rotY };
  };
  return [
    // Grand north parking plaza, east perimeter parking driveway, south concourse & Taman 1 central promenade
    mk('monju-north-plaza', 'PARKING', 408, 497, 124, 28),
    mk('monju-east-drive', 'PARKING', 445, 548, 22, 144),
    mk('monju-south-concourse', 'PARKING', 407, 602, 110, 36),
    mk('monju-taman1-axis', 'PARKING', 407, 654, 36, 42),
    // Elliptical north park garden & Taman 1 twin shaded lawns flanking the fountain pool
    mk('monju-north-garden', 'GARDEN', 407, 524, 96, 44),
    mk('monju-taman1-west-lawn', 'GARDEN', 382, 646, 30, 62),
    mk('monju-taman1-east-lawn', 'GARDEN', 432, 646, 30, 62),
  ];
})();

/** Game node chain of the whole Jl. Dipati Ukur centreline, North (Simpang Dago) -> South (Juanda South). */
const DIPATI_UKUR_FULL_NODE_CHAIN: readonly BandungNodeId[] = [
  'SIMPANG_DAGO',
  'DU_CURVE_N2',
  'DU_CURVE_N1',
  'DU_KAMPUS_N',
  'DU_UNIKOM',
  'DU_RP_JUNCTION',
  'DU_BETUAH',
  'DU_BETUAH_S',
  'DU_MULTATULI',
  'DU_SEKELOA',
  'DU_MID_CURVE',
  'DU_BEBEK_ALI',
  'DU_UNPAD_NE',
  'DU_UNPAD_SE',
  'DU_HASANUDIN',
  'DU_SINGA',
  'DU_WASID_N',
  'DU_KYAI_LUHUR',
  'DU_H_WASID',
  'DU_PAGER_GUNUNG',
  'DU_KYAI_GEDE',
  'SIMPANG_DU_SEL',
];

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

// Reserve the actual hand-built blocks. The rear parcels on both sides
// of the DU shops extend to Raden Patah and the Sekeloa neighbourhood.
const detailedBlocks = [
  [-80, 52, -32, 88],      // Dago campus, lab and sunken courtyard
  [-104, -6, -128, -32],  // UNIKOM, ramps and Jackal
  [-73, -6, -284, -128],  // Kost NSP, Betuah and the opposing shopfronts
].map(([x0, x1, z0, z1]) => ({
  cx: (x0 + x1) / 2, cz: (z0 + z1) / 2,
  width: x1 - x0, depth: z1 - z0, rotY: 0,
}));

function isPointInsideExistingDetailedZone(x: number, z: number): boolean {
  return detailedBlocks.some(b =>
    Math.abs(x - b.cx) <= b.width / 2 && Math.abs(z - b.cz) <= b.depth / 2);
}

/** True when `(x, z)` lies inside any 1:1 detailed strip or satellite compound where dummy blocks must not intrude. */
/**
 * True when `(x, z)` lies inside any 1:1 reconstructed Jl. Ir. H. Juanda (Jl. Dago) landmark footprint
 * (Indomaret Fresh before Gapura, Flyover Pasupati piers). Dago lots are reserved separately.
 * so procedural dummy buildings never intersect these custom 1:1 structures.
 */
export function isPointInsideJuandaBoulevardLandmarks(x: number, z: number): boolean {
  const checkSegBox = (
    idA: BandungNodeId,
    idB: BandungNodeId,
    sMin: number,
    sMax: number,
    wMin: number,
    wMax: number
  ): boolean => {
    const a = BANDUNG_NODES[idA];
    const b = BANDUNG_NODES[idB];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    const wx = tz;
    const wz = -tx;
    const s = (x - a.x) * tx + (z - a.z) * tz;
    const w = (x - a.x) * wx + (z - a.z) * wz;
    return s >= sMin && s <= sMax && w >= wMin && w <= wMax;
  };
  // Protect the angkot lay-by and shops on both sides of the arch.
  if (checkSegBox('SIMPANG_DAGO', 'JUANDA_KAMPUS', 12, 112, -29, -8)) return true;
  // Indomaret Fresh before Gapura (east side)
  if (checkSegBox('SIMPANG_DAGO', 'JUANDA_KAMPUS', 55, 116, 8, 38)) return true;
  return false;
}

function isPointInsideExcludedDetailZone(x: number, z: number): boolean {
  return (
    isPointInsideExistingDetailedZone(x, z) || isInsideForeHouseLot(x, z) ||
    isPointInsideBorromeusCompound(x, z) ||
    isPointInsideUnpadCompound(x, z) ||
    isPointInsideMonjuCompound(x, z) ||
    isPointInsideMonjuOuterPerimeterStrip(x, z) ||
    isPointInsideAkhbarToIthbStrip(x, z) ||
    isPointInsideYamahaOppositeStrip(x, z) ||
    isPointInsideIthbToMakaroniStrip(x, z) || isInsideNdowerLot(x, z) ||
    isPointInsideNeoHotelStrip(x, z) ||
    isPointInsideNeoToSekeloaStrip(x, z) ||
    inSekeloaFrontage(x, z) || inLowerFrontage(x, z) ||
    isPointInsideSekeloaToRizkiEyeStrip(x, z) ||
    isPointInsideSimpangDagoEastStrip(x, z) ||
    isPointInsideSimpangDagoWestStrip(x, z) ||
    isPointInsideSimpangDagoHub(x, z) ||
    isPointInsideJuandaBoulevardLandmarks(x, z)
  );
}

function getFootprintSamplePoints(
  cx: number,
  cz: number,
  width: number,
  depth: number,
  rotY: number
): Array<[number, number]> {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const localPts: Array<[number, number]> = [
    [0, 0],
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
    [0, -hd],
    [0, hd],
    [-hw, 0],
    [hw, 0],
  ];
  return localPts.map(([lx, lz]) => [cx + lx * cos + lz * sin, cz - lx * sin + lz * cos]);
}

function isPointClearOfAllRoads(x: number, z: number, extraMargin: number): boolean {
  const cx = Math.floor(x / SPATIAL_CELL);
  const cz = Math.floor(z / SPATIAL_CELL);
  for (let ox = -1; ox <= 1; ox += 1) {
    for (let oz = -1; oz <= 1; oz += 1) {
      const list = roadSegmentsByCell.get(spatialKey(cx + ox, cz + oz));
      if (!list) continue;
      for (let i = 0; i < list.length; i += 1) {
        const seg = list[i];
        const minClear = Math.max(seg.halfWidth, seg.endWidth) + seg.sidewalkWidth + extraMargin;
        const hit = pointToSegmentDistSq(x, z, seg.ax, seg.az, seg.bx, seg.bz);
        if (hit.distSq < minClear * minClear) return false;
      }
    }
  }
  return true;
}

function isPointClearOfRoadAsphalt(x: number, z: number, extraMargin: number): boolean {
  const cx = Math.floor(x / SPATIAL_CELL);
  const cz = Math.floor(z / SPATIAL_CELL);
  for (let ox = -1; ox <= 1; ox += 1) {
    for (let oz = -1; oz <= 1; oz += 1) {
      const list = roadSegmentsByCell.get(spatialKey(cx + ox, cz + oz));
      if (!list) continue;
      for (let i = 0; i < list.length; i += 1) {
        const seg = list[i];
        const minClear = Math.max(seg.halfWidth, seg.endWidth) + extraMargin;
        const hit = pointToSegmentDistSq(x, z, seg.ax, seg.az, seg.bx, seg.bz);
        if (hit.distSq < minClear * minClear) return false;
      }
    }
  }
  return true;
}

function isFootprintValid(
  cx: number,
  cz: number,
  width: number,
  depth: number,
  rotY: number,
  accepted: readonly BandungDummyBuilding[],
  roadMargin = 1.6
): boolean {
  const pts = getFootprintSamplePoints(cx, cz, width, depth, rotY);
  for (let i = 0; i < pts.length; i += 1) {
    const [px, pz] = pts[i];
    if (isPointInsideExcludedDetailZone(px, pz)) return false;
    if (!isPointClearOfAllRoads(px, pz, roadMargin)) return false;
  }
  const rad = Math.hypot(width * 0.5, depth * 0.5);
  for (let i = 0; i < accepted.length; i += 1) {
    const other = accepted[i];
    const otherRad = Math.hypot(other.width * 0.5, other.depth * 0.5);
    const minDist = (rad + otherRad) * 0.78 + 2.0;
    const dx = cx - other.cx;
    const dz = cz - other.cz;
    if (dx * dx + dz * dz < minDist * minDist) return false;
  }
  return true;
}

const DUMMY_WALL_PALETTE = [
  0xd8d2c7, // warm Bandung off-white concrete
  0xc8c2b7, // weathered limestone
  0xe2ddd5, // crisp cream plaster
  0xbec5cc, // cool architectural gray
  0xd4c3ae, // warm sandstone
  0xc5bfb6, // muted stucco
] as const;

const DUMMY_ROOF_PALETTE = [
  0x57534e, // charcoal flat parapet
  0x7c4a38, // muted Bandung terracotta tile
  0x475569, // slate metal roof
  0x6b4f3d, // warm brown tile
] as const;

// North-up parcel centres, frontage width, depth, eave height and street-facing angle.
// The reference views give relative positions. Heights without surveys are estimates.
type DistrictSite = [id: string, title: string, street: string, kind: BandungDummyBuildingKind,
  px: number, py: number, width: number, depth: number, height: number, degrees: number];

const DISTRICT_SITES: DistrictSite[] = [
  ['kyomi', 'Kyomi Space', 'Jl. Ir. H. Juanda', 'RUKO', 94, 310, 16, 18, 6, 180],
  ['baitussalam', 'Masjid Baitussalam LDII', 'Tubagus Ismail Dalam', 'CAMPUS', 281, 197, 18, 17, 8, 76],
  ['rsgm-unpad', 'RSGM Unpad', 'Jl. Sekeloa Selatan', 'HOSPITAL', 424, 372, 48, 34, 14, 80],

  ['one-eighty', 'One Eighty Coffee and Music', 'Jl. Ir. H. Juanda', 'RUKO', 10, 587, 29, 24, 7, -90],
  ['pondok-indah', 'Pondok Indah Kost', 'Tubagus Ismail Dalam', 'HOUSE', 223, 114, 14, 20, 10, -70],
  ['mas-boy', 'Waroeng Mas Boy', 'Tubagus Ismail Dalam', 'RUKO', 237, 166, 10, 12, 5, -80],
  ['maju-jaya', 'Warteg Maju Jaya 2', 'Tubagus Ismail Dalam', 'RUKO', 240, 179, 10, 10, 5, -80],
  ['surya-guest', 'Suryakencana Boutique Guest House', 'Jl. Surya Kencana', 'OFFICE', 106, 493, 19, 19, 9, -90],
  ['blond', 'Blond the Bakery', 'Jl. Imam Bonjol', 'RUKO', 165, 466, 14, 14, 5, -90],
  ['ib23', 'IB23 Inn', 'Jl. Imam Bonjol', 'OFFICE', 164, 501, 16, 19, 12, -90],
  ['bakeslane', 'Bakeslane', 'Jl. Imam Bonjol', 'RUKO', 191, 534, 12, 15, 5, 90],
  ['angkasa-14', 'Teuku Angkasa 14 Guest House', 'Jl. Tengku Angkasa', 'OFFICE', 216, 533, 16, 18, 9, -90],
  ['bebeke-om-aris', 'Bebeke Om Aris', 'Jl. Hasanudin', 'RUKO', 267, 664, 15, 12, 5, 0],
  ['lavie', 'Lavie Baby House', 'Jl. Tengku Angkasa', 'RUKO', 217, 617, 13, 16, 7, -90],
  ['dreezel', 'Dreezel Coffee', 'Jl. Hasanudin', 'RUKO', 165, 639, 13, 13, 5, 180],
  ['sendja', 'Sendja Dago', 'Jl. Hasanudin', 'RUKO', 123, 669, 14, 19, 8, 0],
  ['ayam-sajolna', 'Ayam Sajolna', 'Jl. Pager Gunung', 'RUKO', 144, 729, 17, 15, 5, -90],
  ['rebel', 'Rebel Gym', 'Jl. Kyai Gede Utama', 'OFFICE', 110, 751, 18, 21, 8, 90],
  ['madalangu', 'Madalangu Bakehouse', 'Jl. Pager Gunung', 'RUKO', 146, 766, 12, 15, 6, -90],
  ['ekspansi', 'Ekspansi Space', 'Jl. Pager Gunung', 'RUKO', 147, 782, 11, 14, 6, -90],
  ['toko-you', 'Toko You', 'Jl. Hasanudin', 'RUKO', 143, 665, 16, 16, 5, 0],
  ['deu', 'De.u Coffee', 'Jl. Dipati Ukur', 'RUKO', 241, 726, 15, 14, 6, -139],
  ['sushi-yay', 'Sushi Yay!', 'Jl. Dipati Ukur', 'RUKO', 219, 792, 12, 16, 7, 47],
  ['rs-pasundan', 'RS Pasundan', 'Jl. Dipati Ukur', 'HOSPITAL', 130, 861, 28, 23, 13, 52],
  ['hyphen', 'Hyphen', 'Jl. Kyai Luhur', 'RUKO', 221, 680, 11, 14, 7, 90],
  ['naughty-neighbors', 'Naughty Neighbors', 'Jl. Panatayuda', 'RUKO', 287, 817, 12, 11, 6, 35],
  ['penthaus', 'Penthaus', 'Jl. H. Hasan', 'RUKO', 273, 869, 14, 15, 7, 180],
  ['sei-sapi', 'Se’i Sapi Lamalera', 'Jl. H. Hasan', 'RUKO', 298, 873, 13, 14, 6, 180],
  ['surapati', 'Surapati Apotek', 'Jl. H. Hasan', 'RUKO', 209, 892, 14, 14, 6, 0],
  ['third-space', 'Third Space Signature', 'Jl. H. Hasan', 'RUKO', 285, 899, 17, 14, 7, 0],
];

export const DISTRICT_GARDENS: BorromeusCompoundZone[] = ([
  ['fitness', 204, 468, 66, 23],
  ['panatayuda', 214, 866, 22, 18],
  ['bagus-rangin', 296, 808, 15, 39],
  ['japati-north', 403, 710, 57, 68],
  ['japati', 405, 812, 57, 206],
  ['panyawangan', 86, 374, 54, 35],
] as const).map(([id, px, py, width, depth]) => {
  const { x, z } = pxToGame(px, py);
  return { id, kind: 'GARDEN', cx: x, cz: z, width, depth,
    rotY: -BANDUNG_DIPATI_ANGLE_RAD };
});

const TILE_COLORS = [0x914b35, 0x754638, 0x865237, 0x995940, 0x655851, 0x665348] as const;

const districtDriveways: BorromeusCompoundZone[] = [];

export const DAGO_LOTS = getDagoLots(BANDUNG_ROAD_SEGMENTS);
export const DAGO_SHOE_SHOP = DAGO_LOTS.find(lot => lot.id === 'toko-sepatu')!;
const shopCos = Math.cos(DAGO_SHOE_SHOP.rotY), shopSin = Math.sin(DAGO_SHOE_SHOP.rotY);
export function insideDagoShoeShop(x: number, z: number): boolean {
  const dx = x - DAGO_SHOE_SHOP.front.x, dz = z - DAGO_SHOE_SHOP.front.z;
  const back = -dx * shopSin - dz * shopCos;
  return back >= 6.6 && back <= DAGO_SHOE_SHOP.parcel.depth && Math.abs(dx * shopCos - dz * shopSin) <= 7;
}
export const DAGO_WEST_LOTS = getDagoLots(BANDUNG_ROAD_SEGMENTS, 'Dago-Barat');
export const DAGO_BORROMEUS_LOTS = getDagoLots(BANDUNG_ROAD_SEGMENTS, 'Dago-Borromeus');
export const DAGO_PASUPATI_LOTS = getDagoLots(BANDUNG_ROAD_SEGMENTS, 'Dago-Pasupati');
export const DAGO_DIPATI_LOTS = getDagoLots(BANDUNG_ROAD_SEGMENTS, 'Dago-Dipati');
export const DAGO_SINGA_LOTS = getDagoLots(BANDUNG_ROAD_SEGMENTS, 'Dago-Singa');
export const DAGO_GARDENIA_LOTS = getDagoLots(BANDUNG_ROAD_SEGMENTS, 'Dago-Gardenia');
export const DAGO_GANESHA_LOTS = getDagoLots(BANDUNG_ROAD_SEGMENTS, 'Dago-Ganesha');
export const DAGO_PARK = getDagoLots(BANDUNG_ROAD_SEGMENTS, 'Dago-Taman')[0];
const dipatiLots = [...DAGO_DIPATI_LOTS, ...DAGO_GARDENIA_LOTS, ...DAGO_SINGA_LOTS];
export const PASUPATI_TURN = pasupatiTurn(DAGO_PASUPATI_LOTS, BANDUNG_ROAD_SEGMENTS, dipatiLots);
export const LIKMI_STOP = DAGO_PASUPATI_LOTS.find(lot => lot.busBay)!;
const southLots = [...DAGO_BORROMEUS_LOTS, ...DAGO_PASUPATI_LOTS, ...dipatiLots, ...DAGO_GANESHA_LOTS, DAGO_PARK];
const borromeusGate = DAGO_BORROMEUS_LOTS.find(lot => lot.id === 'borromeus-masuk')!;
const MAJOR_LANDMARKS = buildMajorLandmarks(borromeusGate.entrance);
export const DAGO_HOSPITAL_CROSSING = borromeusGate.along - 4.92;
// The school straddles the Hasanudin bend. Its sign lies on the
// next road segment, so convert its absolute chainage on that segment.
const school = DAGO_GANESHA_LOTS.find(lot => lot.id === 'sman1-dago')!;
const southFence = DAGO_GANESHA_LOTS.find(lot => lot.id === 'seng-selatan')!;
export const DAGO_SCHOOL_CROSSING = southFence.along + school.crossing! - southFence.station;

// Shared by the asphalt paint, cycle lane and zebra meshes. Only the school
// side of Juanda has a red ZoSS extending beyond the white stripes.
export const DAGO_CROSSINGS = [
  { id: 'borromeus', segment: borromeusGate.segment, along: DAGO_HOSPITAL_CROSSING, half: 1.5, westHalf: 1.5 },
  { id: 'sman1', segment: southFence.segment, along: DAGO_SCHOOL_CROSSING, half: 1.5, westHalf: 4.75 },
  { id: 'pasupati', segment: PASUPATI_TURN.segment,
    along: PASUPATI_TURN.segment.length - PASUPATI_TURN.stopDistance + 2.28, half: 1.36, westHalf: 1.36 },
] as const;

const incline = DAGO_GANESHA_LOTS.find(lot => lot.ramp)!;
const ramp = incline.ramp!;
const rampCos = Math.cos(incline.rotY), rampSin = Math.sin(incline.rotY);
const parkCos = Math.cos(DAGO_PARK.rotY), parkSin = Math.sin(DAGO_PARK.rotY);
const plaza = DAGO_PARK.plaza!;
const terraces = DAGO_PASUPATI_LOTS.flatMap(lot => lot.terrace ? [lot.terrace] : []);

// Local X follows the west frontage northwards. Local Y runs into the lot.
// The four curved steps flatten out to straight returns on either side.
export function getDagoGroundOffset(x: number, z: number) {
  // Kozi and Laanor have separate stairs and raised outdoor seating.
  for (const pavilion of terraces) {
    if (Math.abs(x - pavilion.x) > 15 || Math.abs(z - pavilion.z) > 15) continue;
    const dx = x - pavilion.x, dz = z - pavilion.z;
    const c = Math.cos(pavilion.yaw), s = Math.sin(pavilion.yaw);
    const across = Math.abs(dx * c - dz * s);
    const depth = -dx * s - dz * c;
    if (across <= pavilion.width / 2 && depth >= pavilion.top && depth <= pavilion.back) return pavilion.height;
    if (across <= pavilion.steps / 2 && depth >= pavilion.start && depth < pavilion.top) {
      return pavilion.height * (depth - pavilion.start) / (pavilion.top - pavilion.start);
    }
  }
  const dx = x - DAGO_PARK.front.x, dz = z - DAGO_PARK.front.z;
  if (dx * dx + dz * dz < plaza.halfWidth ** 2 + plaza.back ** 2) {
    const u = dx * parkCos - dz * parkSin;
    const v = -dx * parkSin - dz * parkCos;
    if (v < 0 || Math.abs(u) > plaza.halfWidth || v > plaza.back) return 0;
    const radial = Math.hypot(u, v - plaza.y);
    if (v < plaza.apron && radial > plaza.radius) return 0;
    const distance = Math.min(v - plaza.y, radial - plaza.first);
    const level = Math.max(0, Math.min(plaza.tiers, 1 + Math.floor(distance / plaza.run)));
    return plaza.base + level * plaza.rise;
  }
  const rx = x - incline.front.x, rz = z - incline.front.z;
  const u = rx * rampCos - rz * rampSin;
  if (u < ramp.left || u > ramp.right) return 0;
  const v = -rx * rampSin - rz * rampCos;
  if (v < ramp.start || v > ramp.end) return 0;
  const progress = Math.min(1, (v - ramp.start) / (ramp.landing - ramp.start));
  return ramp.low + (ramp.high - ramp.low) * progress;
}
// World and vehicle surfaces share the kerb profiles on both sides of Hasanudin.
export const DAGO_INSET_KERBS = southLots.flatMap(({ segment, kerb }) =>
  kerb ? [{ segment, profile: kerb, start: kerb[0].along, end: kerb[kerb.length - 1].along }] : []);
// Short westbound streets in the Blender strip end at the edge of the model.
export const DAGO_SIDE_STREETS = [...DAGO_WEST_LOTS, ...DAGO_GANESHA_LOTS].flatMap(lot => {
  const width = lot.junction?.width ?? (lot.id === 'dayang-sumbi' ? 8.4 : lot.id === 'jl-ix' ? 6 : 0);
  const mouthWidth = width + 2 * (lot.junction?.radius ?? 0);
  return width ? [{ ...lot, width, mouthWidth, cos: Math.cos(lot.rotY), sin: Math.sin(lot.rotY) }] : [];
});
const dagoSites = [...DAGO_LOTS, ...DAGO_WEST_LOTS, ...southLots];
const dagoParcels = dagoSites.map(lot => lot.parcel);
const storefrontLots = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS);

export const BANDUNG_DUMMY_BUILDINGS: readonly BandungDummyBuilding[] = (() => {
  const rng = createSeededRng(20261209);
  const out: BandungDummyBuilding[] = [];
  let seq = 0;

  // 1. Bespoke Landmark Satellite Complexes (UNPAD Dipati Ukur & RS Santo Borromeus & Bebek Ali Borme)
  const unpadBaseRotY = -BANDUNG_DIPATI_ANGLE_RAD;
  const mkUnpad = (
    id: string,
    px: number,
    py: number,
    width: number,
    depth: number,
    height: number,
    roofStyle: 'HIPPED' | 'FLAT',
    colorHex: number,
    roofHex: number,
    rotOffset = 0,
    label?: string
  ): BandungDummyBuilding => {
    const pt = pxToGame(px, py);
    return {
      id,
      cx: pt.x,
      cz: pt.z,
      width,
      depth,
      height,
      rotY: unpadBaseRotY + rotOffset,
      colorHex,
      roofHex,
      kind: 'CAMPUS',
      roofStyle,
      ...(label ? { label } : {}),
    };
  };
  const unpadBuildings: readonly BandungDummyBuilding[] = [
    // 1-2. NW angled dark-brown heritage hall & adjacent flat-roof annex
    mkUnpad('unpad-nw-angled-hall', 256, 474, 28, 16, 10.5, 'HIPPED', 0xe6dfd3, 0x4b3835, -0.36),
    mkUnpad('unpad-nw-kiosk', 274, 479, 12, 10, 6.5, 'FLAT', 0xe5e7eb, 0x8b929a, -0.36),
    // 3. Large dark-maroon north multipurpose hall
    mkUnpad('unpad-north-gym-hall', 264, 496, 48, 23, 12.5, 'HIPPED', 0xe8e2d7, 0x6b2e28),
    // 4-5. Upper-west colonial wing & square concrete flat-roof academic block
    mkUnpad('unpad-west-upper-block', 247, 532, 24, 48, 11.5, 'HIPPED', 0xe5e0d6, 0x4c4443),
    mkUnpad('unpad-mid-west-flat', 272, 524, 22, 22, 13.5, 'FLAT', 0xe4e7eb, 0x8b929a),
    // 6. Rear cross wing behind the 1:1 UnpadDipatiUkurFrontBuilder Gedung 1 complex
    //    (Old front placeholder boxes unpad-main-north-wing, unpad-main-center-pavilion,
    //     unpad-main-south-wing removed — replaced 1:1 by UnpadDipatiUkurFrontBuilder!)
    mkUnpad('unpad-main-rear-cross', 276, 553, 30, 18, 13.0, 'HIPPED', 0xebe5da, 0x4f3834),
    // 10. Signature long slender orange-terracotta west wing
    mkUnpad('unpad-west-long-terracotta', 243, 594, 14, 74, 9.5, 'HIPPED', 0xeae1d3, 0xa65336),
    // 11-13. Mid-south academic wings & light-grey modern curved annex
    mkUnpad('unpad-mid-south-a', 271, 573, 20, 16, 10.5, 'HIPPED', 0xe6dfd4, 0x523e3a),
    mkUnpad('unpad-mid-south-b', 269, 588, 26, 17, 11.5, 'HIPPED', 0xe9e3d9, 0x554440),
    mkUnpad('unpad-curved-annex', 272, 605, 26, 16, 12.0, 'FLAT', 0xe5e8ec, 0x9ca3af),
    // 14. Iconic diagonal Graha Sanusi Hardjadinata Auditorium at south end
    mkUnpad(
      'unpad-graha-sanusi',
      275,
      625,
      46,
      28,
      15.5,
      'HIPPED',
      0xebe6dd,
      0x453533,
      0.42,
      'GRAHA SANUSI UNPAD'
    ),
  ];
  for (const b of unpadBuildings) {
    const pts = getFootprintSamplePoints(b.cx, b.cz, b.width, b.depth, b.rotY);
    let clear = true;
    for (let p = 0; p < pts.length; p += 1) {
      if (
        isPointInsideExistingDetailedZone(pts[p][0], pts[p][1]) ||
        !isPointClearOfAllRoads(pts[p][0], pts[p][1], 1.4)
      ) {
        clear = false;
        break;
      }
    }
    if (clear) {
      out.push(b);
    }
  }

  // Reserve the exact metric Blender footprints before fitting procedural lots.
  for (const lot of southLots) {
    for (const building of lot.buildings) {
      out.push({
        ...building, source: 'BLENDER',
        kind: building.id.startsWith('borromeus-') ? 'HOSPITAL' :
          ['likmi', 'eduplex', 'sman1-dago', 'mwa-itb', 'taman-itb', 'halaman-itb'].includes(lot.id) ? 'CAMPUS' : 'RUKO',
      });
    }
  }

  // Monumen Perjuangan & Taman 1 flanking structures (1:1 satellite layout)
  const monjuBuildings: readonly BandungDummyBuilding[] = [
    // North park terracotta gazebo at apex of elliptical garden
    {
      id: 'monju-north-gazebo',
      ...(() => {
        const pt = pxToGame(404, 509);
        return { cx: pt.x, cz: pt.z };
      })(),
      width: 9,
      depth: 9,
      height: 5.2,
      rotY: -BANDUNG_DIPATI_ANGLE_RAD,
      colorHex: 0xebe4d8,
      roofHex: 0x9a4b34,
      kind: 'CAMPUS',
      roofStyle: 'HIPPED',
    },
    // SW institutional square hipped building with central skylight west of Taman 1
    {
      id: 'monju-sw-office',
      ...(() => {
        const pt = pxToGame(354, 642);
        return { cx: pt.x, cz: pt.z };
      })(),
      width: 30,
      depth: 28,
      height: 10.5,
      rotY: -BANDUNG_DIPATI_ANGLE_RAD,
      colorHex: 0xe8e4dc,
      roofHex: 0x7c746d,
      kind: 'OFFICE',
      roofStyle: 'HIPPED',
    },
    // SW brown-roofed institutional hall directly south of monju-sw-office
    {
      id: 'monju-sw-hall',
      ...(() => {
        const pt = pxToGame(353, 665);
        return { cx: pt.x, cz: pt.z };
      })(),
      width: 32,
      depth: 16,
      height: 9.5,
      rotY: -BANDUNG_DIPATI_ANGLE_RAD,
      colorHex: 0xe5dfd5,
      roofHex: 0x5c4742,
      kind: 'OFFICE',
      roofStyle: 'HIPPED',
    },
  ];
  for (const b of monjuBuildings) {
    const pts = getFootprintSamplePoints(b.cx, b.cz, b.width, b.depth, b.rotY);
    let clear = true;
    for (let p = 0; p < pts.length; p += 1) {
      if (
        isPointInsideExistingDetailedZone(pts[p][0], pts[p][1]) ||
        !isPointClearOfAllRoads(pts[p][0], pts[p][1], 1.4)
      ) {
        clear = false;
        break;
      }
    }
    if (clear) {
      out.push(b);
    }
  }

  const bebekCenter = pxToGame(276, 444);
  if (
    isFootprintValid(
      bebekCenter.x,
      bebekCenter.z,
      16,
      12,
      -BANDUNG_DIPATI_ANGLE_RAD,
      out,
      2.0
    )
  ) {
    out.push({
      id: `dummy-bebek-ali-${++seq}`,
      cx: bebekCenter.x,
      cz: bebekCenter.z,
      width: 16,
      depth: 12,
      height: 7.5,
      rotY: -BANDUNG_DIPATI_ANGLE_RAD,
      colorHex: 0xe5d3b3,
      roofHex: 0x9a3412,
      kind: 'RUKO',
      label: 'BEBEK ALI BORME',
    });
  }

  const lots = createDistrictLots(BANDUNG_ROAD_SEGMENTS, [...out, ...DISTRICT_GARDENS, ...detailedBlocks, ...dagoParcels]);
  for (const seg of BANDUNG_ROAD_SEGMENTS) {
    if (seg.roadId !== 'dipati-ukur-south') continue;
    const entering = seg.toNodeId === 'DU_BEBEK_ALI';
    if (!entering && seg.fromNodeId !== 'DU_BEBEK_ALI') continue;
    const depth = entering ? 20 : seg.length;
    const along = entering ? seg.length - depth / 2 : depth / 2;
    lots.reserve({ cx: seg.ax + along * seg.dirX, cz: seg.az + along * seg.dirZ,
      width: 2 * (DU_FORK_HALF_WIDTH + seg.sidewalkWidth), depth, rotY: Math.atan2(seg.dirX, seg.dirZ) });
  }
  function place(building: BandungDummyBuilding, scales: readonly number[]): boolean {
    for (const scale of scales) {
      const width = building.width * scale;
      const depth = building.depth * scale;
      const candidate = { ...building, width, depth };
      if (width < 3.5 || depth < 3 || !lots.fits(candidate)) continue;
      const points = getFootprintSamplePoints(building.cx, building.cz, width, depth, building.rotY);
      if (points.some(([x, z]) => isPointInsideExcludedDetailZone(x, z))) continue;
      lots.reserve(candidate);
      out.push(candidate);
      return true;
    }
    return false;
  }

  for (const [id, title, street, kind, px, py, width, depth, height, degrees] of DISTRICT_SITES) {
    const { x, z } = pxToGame(px, py);
    place({
      id, cx: x, cz: z, width, depth, height, kind,
      rotY: degrees * Math.PI / 180 - BANDUNG_DIPATI_ANGLE_RAD,
      colorHex: kind === 'RUKO' ? 0xe4d4be : 0xe2e4e5,
      roofHex: id === 'baitussalam' ? 0x287260 : kind === 'RUKO' ? 0x984c34 : 0x5f6468,
      roofStyle: id === 'baitussalam' || (kind === 'RUKO' && height < 7) ? 'HIPPED' : 'FLAT',
      frontage: { title, street },
    }, [1, 0.86, 0.72]);
  }

  // Keep the frontage of each signed property open to its street. Project
  // the door onto the nearest road and reserve a narrow entrance across the lot.
  for (const building of out) {
    if (!building.frontage) continue;
    const sin = Math.sin(building.rotY);
    const cos = Math.cos(building.rotY);
    const x = building.cx + sin * building.depth / 2;
    const z = building.cz + cos * building.depth / 2;
    const road = snapPointToRoadSegment(x, z);
    if (!road) continue;
    const dx = road.projX - x;
    const dz = road.projZ - z;
    const distance = Math.hypot(dx, dz);
    const depth = distance - road.seg.halfWidth - road.seg.sidewalkWidth;
    if (depth <= 0) continue;
    const driveway: BorromeusCompoundZone = {
      id: building.id, kind: 'PARKING', width: 4, depth,
      cx: x + dx * depth / (2 * distance), cz: z + dz * depth / (2 * distance),
      rotY: Math.atan2(dx, dz),
    };
    lots.reserve(driveway);
    districtDriveways.push(driveway);
  }

  // 2. REAL building footprints along Jl. Dipati Ukur from OpenStreetMap (© OpenStreetMap contributors, ODbL).
  //    Rows are road-relative (junction interval + fraction + lateral offset), so each real building keeps its
  //    real order, frontage width, depth, side of the road and orientation while following the game's own road.
  {
    const chain = DIPATI_UKUR_FULL_NODE_CHAIN.map((id) => BANDUNG_NODES[id]);
    const chainS: number[] = [0];
    for (let i = 1; i < chain.length; i += 1) {
      chainS.push(chainS[i - 1] + Math.hypot(chain[i].x - chain[i - 1].x, chain[i].z - chain[i - 1].z));
    }
    const anchorS = OSM_DU_ANCHOR_NODE_IDS.map((id) => chainS[DIPATI_UKUR_FULL_NODE_CHAIN.indexOf(id)]);
    const anchorsOk =
      anchorS.every((s) => Number.isFinite(s)) && anchorS.every((s, i) => i === 0 || s > anchorS[i - 1]);
    const frontClear = 6.4 + 2.2 + 0.9; // half road + sidewalk + margin: real setbacks never sit on the game sidewalk
    // Front rows first so a pushed-back front building wins over the one behind it
    const order = OSM_DU_BUILDING_ROWS.map((_, i) => i).sort(
      (p, q) => Math.abs(OSM_DU_BUILDING_ROWS[p][2]) - Math.abs(OSM_DU_BUILDING_ROWS[q][2])
    );
    for (const idx of anchorsOk ? order : []) {
      const [iv, frac, off, alongReal, perp, delta, height, kindCode, seed] = OSM_DU_BUILDING_ROWS[idx];
      const s0 = anchorS[iv];
      const s1 = anchorS[iv + 1];
      const realLen = OSM_DU_INTERVAL_REAL_M[iv];
      if (!(s1 > s0) || !(realLen > 0)) continue;
      const station = s0 + frac * (s1 - s0);
      let segI = 0;
      while (segI + 2 < chainS.length && station >= chainS[segI + 1]) segI += 1;
      const a = chain[segI];
      const b = chain[segI + 1];
      const segLen = chainS[segI + 1] - chainS[segI];
      if (segLen < 1e-3) continue;
      const dirX = (b.x - a.x) / segLen;
      const dirZ = (b.z - a.z) / segLen;
      const t = (station - chainS[segI]) / segLen;
      // Left of travel in game space (heading South = -Z puts UNIKOM's side at -X)
      const leftX = dirZ;
      const leftZ = -dirX;
      const along = alongReal * ((s1 - s0) / realLen);
      const lateral = Math.sign(off || 1) * Math.max(Math.abs(off), frontClear + perp * 0.5);
      const cx = a.x + (b.x - a.x) * t + leftX * lateral;
      const cz = a.z + (b.z - a.z) * t + leftZ * lateral;
      const rotY = Math.atan2(dirX, dirZ) + delta;
      const kind = OSM_DU_KIND_CODES[kindCode] ?? 'RUKO';
      place({
        id: `osm-du-${idx + 1}`,
        cx: Number(cx.toFixed(2)),
        cz: Number(cz.toFixed(2)),
        width: Number(perp.toFixed(2)),
        depth: Number(along.toFixed(2)),
        height,
        rotY,
        colorHex: DUMMY_WALL_PALETTE[seed % DUMMY_WALL_PALETTE.length],
        roofHex: DUMMY_ROOF_PALETTE[(seed >> 3) % DUMMY_ROOF_PALETTE.length],
        kind,
        source: 'OSM',
      }, [1, 0.85, 0.7]);
    }
  }

  // RSGM outpatient and teaching wings around the open west forecourt.
  for (const [id, px, py, width, depth, height] of [
    ['clinic', 414, 396, 30, 17, 9],
    ['teaching', 445, 367, 19, 46, 11],
    ['annex', 399, 335, 17, 32, 8],
  ] as const) {
    const { x, z } = pxToGame(px, py);
    place({
      id: `rsgm-${id}`, cx: x, cz: z, width, depth, height, kind: 'HOSPITAL',
      rotY: -BANDUNG_DIPATI_ANGLE_RAD + 0.14, colorHex: 0xe0ded5,
      roofHex: 0x864737, roofStyle: 'HIPPED',
    }, [1, 0.8]);
  }

  // Fit surveyed parcels between the existing DU frontages and the surrounding streets.
  // Width follows the major edge in north-up space. A game-local +X points west,
  // and positive rotation turns it south, hence the two negative angles.
  for (const [way, px, py, width, depth, angle, levels, code] of DISTRICT_FOOTPRINTS) {
    const { x, z } = pxToGame(px, py);
    if (isPointInsideExcludedDetailZone(x, z)) continue;
    const road = queryBandungRoadSurface(x, z);
    const commercial = road.distToCenter < 25 && /JUANDA|DIPATI UKUR|TEUKU UMAR|HASANUDIN/.test(road.roadName ?? '');
    const kind = OSM_DU_KIND_CODES[code] ?? (commercial ? 'RUKO' : 'HOUSE');
    const floors = levels || (kind === 'HOUSE' ? 1 + (way % 3 === 0 ? 1 : 0) : 2 + way % 3);
    const hipped = kind === 'HOUSE' || (floors <= 2 && way % 3 === 0);
    place({
      id: `osm-district-${way}`, cx: x, cz: z, width, depth,
      rotY: -BANDUNG_DIPATI_ANGLE_RAD - angle,
      height: Math.min(60, 0.8 + floors * (kind === 'HOUSE' ? 3.2 : 3.65)),
      kind, source: 'OSM',
      roofStyle: hipped ? 'HIPPED' : 'FLAT',
      colorHex: DUMMY_WALL_PALETTE[way % DUMMY_WALL_PALETTE.length],
      roofHex: hipped ? TILE_COLORS[way % TILE_COLORS.length] : DUMMY_ROOF_PALETTE[way % 4],
    }, [1, 0.9, 0.8, 0.68]);
  }

  // Infill street frontage only where the surveyed parcels leave a gap.
  for (const seg of BANDUNG_ROAD_SEGMENTS) {
    if (seg.isExistingDetailed) continue;
    const step = seg.category === 'ARTERIAL' ? 12 : 13;
    const count = Math.floor(seg.length / step);
    const rotY = Math.atan2(seg.dirX, seg.dirZ);

    for (let i = 0; i < count; i += 1) {
      const distAlong = (i + 0.5) * step;
      if (distAlong < 14 || distAlong > seg.length - 14) continue;
      const baseX = seg.ax + seg.dirX * distAlong;
      const baseZ = seg.az + seg.dirZ * distAlong;

      for (const side of [-1, 1] as const) {
        const isArterial = seg.category === 'ARTERIAL';
        const w = isArterial ? 11 + rng() * 6 : 9 + rng() * 5;
        const d = isArterial ? 12 + rng() * 7 : 9 + rng() * 6;
        const h = isArterial
          ? 7.5 + rng() * 9.5
          : seg.category === 'COLLECTOR'
            ? 6.0 + rng() * 6.5
            : 4.5 + rng() * 4.5;
        const offset = seg.halfWidth + seg.sidewalkWidth + w * 0.5 + 3.2;
        const cx = baseX + seg.normX * side * offset;
        const cz = baseZ + seg.normZ * side * offset;

        if (isPointInsideExcludedDetailZone(cx, cz)) continue;

        const colorHex = DUMMY_WALL_PALETTE[Math.floor(rng() * DUMMY_WALL_PALETTE.length)];
        const roofHex = DUMMY_ROOF_PALETTE[Math.floor(rng() * DUMMY_ROOF_PALETTE.length)];
        place({
          id: `dummy-road-${++seq}`,
          cx: Number(cx.toFixed(2)),
          cz: Number(cz.toFixed(2)),
          width: Number(w.toFixed(2)),
          depth: Number(d.toFixed(2)),
          height: Number(h.toFixed(2)),
          rotY,
          colorHex,
          roofHex,
          kind: isArterial ? (h > 12 ? 'OFFICE' : 'RUKO') : 'HOUSE',
        }, [1, 0.74, 0.56]);
      }
    }
  }

  // Short terraces behind the northbound shops and across from the apartment.
  for (const [x, z, count] of [[-40, 145, 6], [-55, 160, 7], [-57, 174, 7], [-34, 132, 5], [-29, 187, 4],
    [42, 183, 6], [46, 197, 6], [98, 155, 4], [100, 117, 3]]) {
    for (let i = 0; i < count; i++) {
      place({
        id: `dago-rear-${x}-${i}`, cx: x + 10 * i, cz: z + (i % 2),
        width: 8.3, depth: 11.5, height: 4.3 + (i % 3) * 1.55, kind: 'HOUSE',
        rotY: -0.08, colorHex: DUMMY_WALL_PALETTE[i % DUMMY_WALL_PALETTE.length],
        roofHex: TILE_COLORS[i % TILE_COLORS.length], roofStyle: i % 4 ? 'HIPPED' : 'FLAT',
      }, [1, 0.8]);
    }
  }

  // Narrow, staggered rows of kos and houses in the less completely mapped
  // back streets. Breaks between pairs of rows leave space for pedestrian alleys.
  const kampung = [
    // centre px, py, block width/depth in metres, clockwise orientation
    [220, 164, 91, 285, -0.32], [268, 101, 90, 184, -0.32],
    [349, 339, 140, 136, -0.58], [367, 422, 165, 109, -0.42],
    [416, 288, 118, 108, -0.21], [422, 440, 105, 82, -0.2],
    [309, 397, 100, 76, -0.63], [399, 149, 143, 215, -0.55],
    [235, 46, 174, 119, -0.48], [333, 105, 145, 278, -0.3],
    [204, 737, 69, 85, -0.18], [165, 862, 116, 83, -0.58],
    [127, 738, 64, 218, -0.05], [178, 711, 51, 145, -0.04],
    [140, 537, 47, 224, 0.03], [202, 567, 51, 220, 0.04],
    [95, 239, 61, 196, 0.10], [242, 862, 71, 113, -0.35],
    [20, 210, 93, 340, 0.06], [22, 404, 95, 204, 0.04],
    [138, 163, 84, 246, -BANDUNG_DIPATI_ANGLE_RAD],
    [209, 177, 53, 162, -BANDUNG_DIPATI_ANGLE_RAD],
    [168, 51, 46, 112, -BANDUNG_DIPATI_ANGLE_RAD],
    [23, 705, 97, 442, -0.04], [294, 701, 96, 120, -0.47],
    [343, 788, 63, 265, -0.04], [440, 783, 58, 242, -0.05],
    [173, 246, 85, 138, -0.35], [123, 334, 112, 143, -0.08],
  ];
  for (const [px, py, span, length, angle] of kampung) {
    const center = pxToGame(px, py);
    const rotY = -BANDUNG_DIPATI_ANGLE_RAD - angle;
    const sin = Math.sin(rotY);
    const cos = Math.cos(rotY);
    for (let row = 0; row * 13.5 < length; row++) {
      const z = Math.floor(row / 2) * 27 + (row % 2) * 12 - length / 2;
      for (let x = -span / 2 + rng() * 5; x < span / 2; x += 8 + rng() * 3) {
        const cx = center.x + x * cos + z * sin;
        const cz = center.z - x * sin + z * cos;
        if (isPointInsideExcludedDetailZone(cx, cz)) continue;
        place({
          id: `dummy-kos-${++seq}`, cx, cz, width: 6 + rng() * 2, depth: 8 + rng() * 3,
          height: rng() < 0.66 ? 4 + rng() : 7 + rng(), kind: 'HOUSE',
          rotY: rotY + (rng() - 0.5) * 0.1, roofStyle: rng() < 0.2 ? 'FLAT' : 'HIPPED',
          colorHex: DUMMY_WALL_PALETTE[Math.floor(rng() * DUMMY_WALL_PALETTE.length)],
          roofHex: TILE_COLORS[Math.floor(rng() * TILE_COLORS.length)],
        }, [1, 0.8]);
      }
    }
  }
  return out.filter((building) => !storefrontLots.some((lot) => overlapsDipatiUkurStorefront(building, lot)));
})();

// The northern storefronts sit in the hand-built district reserved from
// procedural infill. Share their real footprints with physics, culling and GPS.
export const BANDUNG_BUILDING_FOOTPRINTS: readonly BandungDummyBuilding[] = [
  ...BANDUNG_DUMMY_BUILDINGS,
  ...[...DAGO_LOTS, ...DAGO_WEST_LOTS].flatMap(lot =>
    lot.buildings.map((b): BandungDummyBuilding => ({
      ...b, source: 'BLENDER', kind: lot.id === 'pascasarjana' ? 'CAMPUS' : 'RUKO',
    }))),
];

export const DISTRICT_DRIVEWAYS: readonly BorromeusCompoundZone[] = districtDriveways;

// Recessed infill between separate rectangular footprints around a bend.
export const BANDUNG_FRONTAGE_LINKS = (() => {
  const clear = createDistrictLots(BANDUNG_ROAD_SEGMENTS, [
    ...DISTRICT_GARDENS, ...DISTRICT_DRIVEWAYS, ...dagoParcels, ...detailedBlocks,
  ]);
  const links = [];
  const seen = new Set<string>();
  for (const a of BANDUNG_ROAD_SEGMENTS) for (const b of BANDUNG_ROAD_SEGMENTS) {
    if (a.toNodeId !== b.fromNodeId) continue;
    const dot = a.dirX*b.dirX + a.dirZ*b.dirZ;
    if (dot < .55 || dot > .99999) continue;
    const length = Math.sqrt(2 + 2*dot);
    const tx = (a.dirX+b.dirX)/length, tz = (a.dirZ+b.dirZ)/length;
    for (const side of [-1, 1]) {
      const row = [];
      for (const house of BANDUNG_DUMMY_BUILDINGS) {
        const dx = house.cx-a.bx, dz = house.cz-a.bz;
        const along = dx*tx + dz*tz, out = side*(dz*tx-dx*tz);
        if (Math.abs(along) > 40 || out < 2 || out > 38) continue;
        // OSM can use either local axis as its street-facing edge.
        let ux = Math.cos(house.rotY), uz = -Math.sin(house.rotY);
        let w = house.width, d = house.depth;
        if (Math.abs(ux*tx+uz*tz) < Math.SQRT1_2) {
          [ux,uz] = [-uz,ux];
          [w,d] = [d,w];
        }
        if (ux*tx+uz*tz < 0) { ux = -ux; uz = -uz; }
        if (ux*tx+uz*tz < .85) continue;
        const edge = (end: number) => ({
          x: house.cx + end*ux*w/2 + side*uz*(d/2-.5),
          z: house.cz + end*uz*w/2 - side*ux*(d/2-.5),
        });
        row.push({house, along, start: edge(-1), end: edge(1)});
      }
      row.sort((l,r) => l.along-r.along);
      for (let i=1; i<row.length; i++) {
        const left = row[i-1], right = row[i];
        const p = left.end, q = right.start;
        const dx = q.x-p.x, dz = q.z-p.z, gap = Math.hypot(dx,dz);
        if (gap < .03 || gap > 7 || dx*tx+dz*tz < gap*.65) continue;
        const id = 'infill-' + [left.house.id,right.house.id].sort().join('/');
        const link = {id, cx:(p.x+q.x)/2, cz:(p.z+q.z)/2, rotY:Math.atan2(-dz,dx),
          width:gap+.4, depth:.55, height:Math.min(left.house.height,right.house.height,6),
          colorHex:left.house.colorHex};
        if (seen.has(id) || !clear.fits(link) ||
          storefrontLots.some(lot => overlapsDipatiUkurStorefront(link,lot))) continue;
        seen.add(id);
        links.push(link);
        clear.reserve(link);
      }
    }
  }
  return links;
})();

const districtLandmarks = BANDUNG_DUMMY_BUILDINGS.flatMap(
  (building): BandungLandmarkSpec[] => {
    if (!building.frontage) return [];
    const { title, street } = building.frontage;
    const entrance = building.depth / 2 + 1.5;
    const x = building.cx + Math.sin(building.rotY) * entrance;
    const z = building.cz + Math.cos(building.rotY) * entrance;
    const category = building.kind === 'RUKO' && !['lavie', 'surapati'].includes(building.id)
      ? 'KULINER' : 'LAYANAN';
    return [{
      id: building.id, x, z, title, subtitle: street, category,
      label: title.slice(0, 2).toUpperCase(),
    }];
  }
);

const dagoLandmarks = dagoSites.filter(lot => lot.title).map(({ id, title, entrance, side }): BandungLandmarkSpec => ({
  id, title, ...entrance, label: title.slice(0, 2).toUpperCase(),
  subtitle: side?.street ?? (side ? 'Jl. Dipati Ukur' : 'Jl. Ir. H. Juanda'),
  category: ['pascasarjana', 'likmi', 'eduplex', 'sman1-dago', 'mwa-itb'].includes(id) ? 'KAMPUS' :
    ['lounge', 'hokben-dago', 'shu-guo', 'seuri', 'aroem', 'saisan', 'gacoan', 'dago-panyawangan',
      'riels-coffee', 'richeese-pizza', 'kisah-manis', 'bosscha', 'boven', 'jabarano', 'kartika-sari',
      'warung-bca', 'haji-deno', 'kozi-du', 'gacoan-du', 'madtari-du', 'laanor-du', 'dendeng-balado',
      'co-co', 'delapan-padi'].includes(id) ? 'KULINER' : 'LAYANAN',
}));

export const BANDUNG_LANDMARKS: readonly BandungLandmarkSpec[] = [...MAJOR_LANDMARKS, ...districtLandmarks, ...dagoLandmarks];

// ============================================================================
// DETERMINISTIC STREET FURNITURE PLACEMENTS (SHARED BY MESHES & COLLIDERS)
// ============================================================================
export const BANDUNG_INTERSECTION_SIGN_SPECS: ReadonlyArray<{
  nodeId: BandungNodeId;
  title: string;
  offsetSign: 1 | -1;
}> = [
  { nodeId: 'SIMPANG_DAGO', title: 'SIMPANG DAGO', offsetSign: 1 },
  { nodeId: 'JUANDA_TU', title: 'JL. IR. H. JUANDA', offsetSign: -1 },
  { nodeId: 'JUANDA_HASANUDIN', title: 'JL. HASANUDIN', offsetSign: -1 },
  { nodeId: 'SIMPANG_DU_SEL', title: 'JL. DIPATI UKUR', offsetSign: 1 },
  { nodeId: 'DU_MULTATULI_JUNCTION', title: 'JL. MULTATULI', offsetSign: 1 },
  { nodeId: 'DU_SEKELOA', title: 'JL. SEKELOA', offsetSign: -1 },
  { nodeId: 'DU_BEBEK_ALI', title: 'JL. TEUKU UMAR', offsetSign: 1 },
  { nodeId: 'DU_HASANUDIN', title: 'JL. HASANUDIN', offsetSign: 1 },
  { nodeId: 'DU_SINGA', title: 'JL. SINGA PERBANGSA', offsetSign: -1 },
  { nodeId: 'DU_KYAI_LUHUR', title: 'JL. KYAI LUHUR', offsetSign: 1 },
  { nodeId: 'DU_PAGER_GUNUNG', title: 'JL. PAGER GUNUNG', offsetSign: 1 },
  { nodeId: 'DU_KYAI_GEDE', title: 'JL. KYAI GEDE UTAMA', offsetSign: 1 },
  { nodeId: 'RP_MULTATULI', title: 'JL. RADEN PATAH', offsetSign: 1 },
  { nodeId: 'RP_TEUKU_UMAR', title: 'JL. SURYA KENCANA', offsetSign: -1 },
];

export const BANDUNG_STREET_FURNITURE_PLACEMENTS = (() => {
  const nodeMaxHalfWidth = new Map<BandungNodeId, number>();
  for (const seg of BANDUNG_ROAD_SEGMENTS) {
    for (const nid of [seg.fromNodeId, seg.toNodeId]) {
      nodeMaxHalfWidth.set(nid, Math.max(nodeMaxHalfWidth.get(nid) ?? 0, seg.halfWidth));
    }
  }

  const signPositions: Array<{ x: number; z: number; title: string; rotY: number }> = [];
  for (const spec of BANDUNG_INTERSECTION_SIGN_SPECS) {
    const n = BANDUNG_NODES[spec.nodeId];
    const seg = BANDUNG_ROAD_SEGMENTS.find(
      (s) => !s.isExistingDetailed && (s.fromNodeId === spec.nodeId || s.toNodeId === spec.nodeId)
    );
    if (!seg) continue;
    const distOut = (spec.nodeId === 'DU_BEBEK_ALI' ? DU_FORK_HALF_WIDTH : seg.halfWidth) + seg.sidewalkWidth * 0.65;
    signPositions.push({
      x: n.x + seg.normX * spec.offsetSign * distOut + seg.dirX * (seg.halfWidth + 2.0),
      z: n.z + seg.normZ * spec.offsetSign * distOut + seg.dirZ * (seg.halfWidth + 2.0),
      title: spec.title,
      rotY: Math.atan2(seg.normX, seg.normZ),
    });
  }

  const lampTransforms: Array<{ x: number; z: number; rotY: number }> = [];
  const treeTransforms: Array<{ x: number; z: number; scale: number }> = [];

  for (const seg of BANDUNG_ROAD_SEGMENTS) {
    if (seg.isExistingDetailed || seg.category === 'STUB') continue;
    if (seg.roadId === 'ir-h-juanda') continue;
    const lampSpacing = seg.category === 'ARTERIAL' ? 38 : 52;
    const treeSpacing = seg.category === 'ARTERIAL' ? 18 : 22;
    const startTrim = (nodeMaxHalfWidth.get(seg.fromNodeId) ?? seg.halfWidth) + 5.0;
    const endTrim = (nodeMaxHalfWidth.get(seg.toNodeId) ?? seg.halfWidth) + 5.0;
    if (seg.length <= startTrim + endTrim + 10) continue;

    for (let d = startTrim; d < seg.length - endTrim; d += lampSpacing) {
      const side = Math.floor(d / lampSpacing) % 2 === 0 ? 1 : -1;
      const lat = roadHalfWidthAt(seg, d) + seg.sidewalkWidth * 0.45;
      lampTransforms.push({
        x: seg.ax + seg.dirX * d + seg.normX * side * lat,
        z: seg.az + seg.dirZ * d + seg.normZ * side * lat,
        rotY: Math.atan2(-seg.normX * side, -seg.normZ * side),
      });
    }

    // Keep the return shopfronts visible. The UNPAD builder supplies the shade trees opposite.
    if (seg.fromNodeId === 'TU_CAMPUS_E') continue;
    for (let d = startTrim + 8; d < seg.length - endTrim; d += treeSpacing) {
      for (const side of [-1, 1] as const) {
        const lat = roadHalfWidthAt(seg, d) + seg.sidewalkWidth * 0.72;
        const tx = seg.ax + seg.dirX * d + seg.normX * side * lat;
        const tz = seg.az + seg.dirZ * d + seg.normZ * side * lat;
        if (
          isPointInsideExistingDetailedZone(tx, tz) ||
          isPointInsideYamahaOppositeStrip(tx, tz) ||
          isPointInsideIthbToMakaroniStrip(tx, tz) || isInsideNdowerLot(tx, tz) ||
          isPointInsideSimpangDagoHub(tx, tz) ||
          isPointInsideSimpangDagoEastStrip(tx, tz) ||
          isPointInsideSimpangDagoWestStrip(tx, tz) ||
          (seg.fromNodeId === 'DU_UNPAD_NE' && seg.toNodeId === 'DU_UNPAD_SE')
        ) {
          continue;
        }
        treeTransforms.push({
          x: tx,
          z: tz,
          scale: 1.26 + ((Math.abs(Math.round(tx * 13 + tz * 7)) % 10) * 0.074),
        });
      }
    }
  }

  for (const garden of DISTRICT_GARDENS) {
    const sin = Math.sin(garden.rotY);
    const cos = Math.cos(garden.rotY);
    for (let dx = 4 - garden.width / 2; dx < garden.width / 2 - 2; dx += 12) {
      for (const dz of [4 - garden.depth / 2, garden.depth / 2 - 4]) {
        treeTransforms.push({
          x: garden.cx + dx * cos + dz * sin, z: garden.cz - dx * sin + dz * cos, scale: 1.1,
        });
      }
    }
  }

  for (let py = 553; py <= 642; py += 6.5) {
    const eastTree = pxToGame(104.2, py);
    treeTransforms.push({
      x: eastTree.x,
      z: eastTree.z,
      scale: 1.08 + ((Math.abs(Math.round(py * 7)) % 5) * 0.06),
    });
  }
  for (const [px, py] of [
    [47, 556],
    [56, 555],
    [65, 557],
    [70, 581],
    [82, 582],
    [92, 581],
    [48, 643],
    [64, 643],
    [84, 643],
    [96, 643],
  ] as const) {
    const pt = pxToGame(px, py);
    treeTransforms.push({ x: pt.x, z: pt.z, scale: 0.96 });
  }
  for (const [px, py, sc] of [
    [304, 480, 1.12],
    [314, 485, 1.16],
    [323, 492, 1.18],
    [331, 502, 1.15],
    [336, 513, 1.12],
    [326, 601, 1.14],
    [318, 610, 1.12],
    [312, 622, 1.1],
    [304, 634, 1.14],
    [292, 640, 1.12],
    [278, 642, 1.1],
    [262, 642, 1.08],
    [290, 514, 1.06],
    [302, 512, 1.08],
    [314, 513, 1.08],
    [324, 514, 1.06],
    [290, 536, 1.02],
    [290, 566, 1.04],
    [290, 586, 1.06],
    [295, 598, 1.08],
    [306, 600, 1.1],
    [316, 596, 1.1],
  ] as const) {
    const pt = pxToGame(px, py);
    treeTransforms.push({ x: pt.x, z: pt.z, scale: sc });
  }
  for (const [px, py, sc] of [
    [380, 492, 1.12],
    [396, 491, 1.08],
    [416, 491, 1.08],
    [434, 492, 1.14],
    [378, 514, 1.18],
    [386, 510, 1.16],
    [418, 511, 1.14],
    [429, 516, 1.18],
    [375, 528, 1.2],
    [388, 526, 1.16],
    [402, 525, 1.14],
    [416, 526, 1.18],
    [431, 530, 1.2],
    [374, 540, 1.16],
    [434, 542, 1.18],
    [452, 508, 1.22],
    [453, 524, 1.22],
    [453, 542, 1.22],
    [453, 560, 1.18],
    [451, 578, 1.2],
    [445, 592, 1.22],
    [426, 616, 1.22],
    [433, 632, 1.16],
    [432, 648, 1.18],
    [430, 664, 1.16],
    [383, 622, 1.12],
    [382, 636, 1.14],
    [384, 650, 1.16],
    [386, 664, 1.18],
    [396, 658, 1.12],
    [418, 658, 1.12],
    [372, 612, 1.08],
  ] as const) {
    const pt = pxToGame(px, py);
    treeTransforms.push({ x: pt.x, z: pt.z, scale: sc });
  }

  // Fit shade trees into larger yards only. Leave narrow alleys clear and
  // keep the canopy away from roofs, driveways and handcrafted landmarks.
  const yards = createDistrictLots(BANDUNG_ROAD_SEGMENTS, [
    ...BANDUNG_DUMMY_BUILDINGS, ...DISTRICT_DRIVEWAYS, ...detailedBlocks, ...DISTRICT_GARDENS, ...dagoParcels,
  ]);
  const rng = createSeededRng(41536);
  for (const house of BANDUNG_DUMMY_BUILDINGS) {
    if (house.kind !== 'HOUSE') continue;
    const side = rng() < 0.5 ? 1 : -1;
    const dx = side * (house.width / 2 + 5.8);
    const dz = house.depth * (rng() - 0.5);
    const x = house.cx + dx * Math.cos(house.rotY) + dz * Math.sin(house.rotY);
    const z = house.cz - dx * Math.sin(house.rotY) + dz * Math.cos(house.rotY);
    const canopy = { cx: x, cz: z, width: 7, depth: 7, rotY: house.rotY };
    if (!yards.fits(canopy) || isPointInsideExcludedDetailZone(x, z)) continue;
    yards.reserve(canopy);
    treeTransforms.push({ x, z, scale: 1.15 + rng() * 0.54 });
  }

  function clearOfDriveways({ x, z }: BandungPoint2D): boolean {
    if (inLowerFrontage(x, z)) return false;
    for (const { cx, cz, rotY, width, depth } of dagoParcels) {
      const dx = x - cx, dz = z - cz;
      const along = dx * Math.cos(rotY) - dz * Math.sin(rotY);
      const back = dx * Math.sin(rotY) + dz * Math.cos(rotY);
      if (Math.abs(along) <= width / 2 && Math.abs(back) <= depth / 2 + 2.4) return false;
    }
    for (const lot of storefrontLots) {
      const dx = x - lot.x, dz = z - lot.z;
      const along = dx * Math.cos(lot.yaw) - dz * Math.sin(lot.yaw);
      const back = -dx * Math.sin(lot.yaw) - dz * Math.cos(lot.yaw);
      if (Math.abs(along) < lot.width / 2 && back >= -2.2 && back <= lot.depth) return false;
    }
    return DISTRICT_DRIVEWAYS.every(drive => {
      const dx = x - drive.cx;
      const dz = z - drive.cz;
      const sin = Math.sin(drive.rotY);
      const cos = Math.cos(drive.rotY);
      return Math.abs(dx * cos - dz * sin) > drive.width / 2 + 0.5
        || Math.abs(dx * sin + dz * cos) > drive.depth / 2 + 2.5;
    });
  }
  return {
    // Keep placements and colliders in lockstep. If a prop would intrude on
    // a carriageway, omit the prop before building both visual and collision data.
    signPositions: signPositions.filter(clearOfDriveways).filter(({ x, z }) => isPointClearOfRoadAsphalt(x, z, 0.25)),
    lampTransforms: lampTransforms.filter(clearOfDriveways).filter(({ x, z }) => isPointClearOfRoadAsphalt(x, z, 0.25)),
    treeTransforms: [
      ...treeTransforms.filter(clearOfDriveways),
      { ...sekeloaPoint(-8.05, SPBU_CENTER_M - 2.6), scale: 1.9 },
      { ...sekeloaPoint(-8.1, SPBU_CENTER_M + 11.35), scale: 1.7 },
      { ...sekeloaPoint(-9.8, 12.4), scale: 2.1 },
    ].filter(({ x, z }) => isPointClearOfRoadAsphalt(x, z, 0.82)),
  };
})();

// ============================================================================
// COLLIDERS (ROADBLOCKS + FULL BUILDING / BOULEVARD / POLE AABBs) + SPATIAL HASH
// ============================================================================
export const BANDUNG_CITY_COLLIDERS: readonly BandungAabb2D[] = (() => {
  const cols: BandungAabb2D[] = [];

  // 1. Closed outer map roadblock barriers
  for (const rb of BANDUNG_ROADBLOCKS) {
    for (const c of rb.colliders) {
      cols.push(c);
    }
  }

  // Cover each rotated rectangle with contiguous horizontal strips. The
  // previous grid of inset squares left walkable gaps in long, narrow houses.
  const solids = BANDUNG_BUILDING_FOOTPRINTS.map(({id, cx, cz, width, depth, rotY}) =>
    ({id, cx, cz, width, depth, rotY}));
  solids.push(...BANDUNG_FRONTAGE_LINKS);
  for (const lot of dagoSites) solids.push(...lot.solids);
  for (const lot of storefrontLots) {
    const addSolid = (id: string, across: number, back: number, width: number, depth: number) => {
      const cos = Math.cos(lot.yaw), sin = Math.sin(lot.yaw);
      solids.push({ id, width, depth, rotY: lot.yaw,
        cx: lot.x + across * cos - back * sin, cz: lot.z - across * sin - back * cos });
    };
    if (lot.name === 'Fotokopi-Gugum-DU') {
      // The 14.9 m Blender lot includes an L-shaped apron. Keep both sidewalks open.
      addSolid('gugum-shop', .55, 8.1, 9.82, 5.8);
    }
    if (lot.name === 'Teuku-Umar-Corner') addSolid('teuku-umar-corner', 0, 3.45, lot.width, 4.7);
    if (lot.name === 'Rumah-Sekeloa-DU') {
      addSolid('rumah-sekeloa-gates', 0, 2.54, lot.width, .22);
      addSolid('rumah-sekeloa-side-wall', lot.width / 2 - .12, 12.27, .2, 19.46);
      addSolid('rumah-sekeloa-house', .5, 15.1, 34, 13.8);
      addSolid('rumah-sekeloa-stall', 10.4, 1.31, 1.4, .73);
      addSolid('rumah-sekeloa-bench', 8.92, 1.31, .37, 1.84);
      for (const [x, y] of [[-10, .92], [-5.5, 1], [1.2, 1.25], [11.99, 1.46]]) {
        addSolid('rumah-sekeloa-tree-' + x, x, y, .84, .84);
      }
    }
    if (lot.name === 'Alfamart-Piercing-DU') {
      // Blender +Y is distance back from the edge of the parking apron.
      addSolid('alfamart-piercing', -1.35, 21.3, 26.9, 13.4);
      addSolid('alfamart-stairs', 13.39, 18, 2.51, 20);
      addSolid('alfamart-cabinets', -14.52, 12.07, .82, 4.94);
      addSolid('alfamart-pylon', -13.18, 2.48, .53, .61);
      for (const x of [10.15, 14.82]) addSolid('alfamart-rail-' + x, x, 7.99, .1, 8.8);
      addSolid('alfamart-med-sign', 12.62, 4.75, 2.98, .18);
      addSolid('alfamart-scooters', -8.2, 11.62, 9.24, 1.86);
      addSolid('med-scooters', 2.36, 11.62, 3.59, 1.86);
      [4.42, 4.23, 4.48, 4.02].forEach((length, i) =>
        addSolid('alfamart-car-' + i, -5.25 + 3 * i, 6.67, 1.86, length));
    }
    if (lot.name === 'Ruko-Depan-SPBU') {
      addSolid('graha68-facade', 0, 10.95, 15, 10.3);
      for (const x of [-8.2, 8.2]) addSolid('graha68-stairs-' + x, x, 4, 1.4, 6.5);
    }
    if (lot.name === 'SPBU-Sekeloa') {
      addSolid('spbu-island', 1.25, 2.52, 5.14, 4.5);
      // Local distances from the front of the Blender forecourt, leaving both drive aisles open.
      for (const back of [11, 19, 27]) addSolid('spbu-pump-' + back, 0, back, 4.6, 1);
      addSolid('spbu-pump-31', 6.47, 31, 3.79, 1);
      for (const side of [-10.9, 10.9]) addSolid('spbu-wall-' + side, side, 19, .2, 38);
      addSolid('spbu-office', -4, 34.5, 13.5, 5);
      addSolid('spbu-rear', 0, 37, 22, 1.9);
    }
  }
  for (let i = 1; i < UNPAD_FORK_FENCE.length; i++) {
    const a = UNPAD_FORK_FENCE[i - 1], b = UNPAD_FORK_FENCE[i];
    solids.push({ id: 'unpad-fork-fence-' + i, cx: (a.x + b.x) / 2, cz: (a.z + b.z) / 2,
      width: .38, depth: Math.hypot(b.x - a.x, b.z - a.z), rotY: Math.atan2(b.x - a.x, b.z - a.z) });
  }
  for (const [name, start, end, left, right] of SEKELOA_LOTS) {
    const { x, z } = lowerStreetPoint((start + end) / 2, (left + right) / 2);
    solids.push({ id: 'sekeloa-mm-' + name, cx: x, cz: z,
      width: right - left, depth: end - start, rotY: SEKELOA_LANE_YAW });
  }
  for (const b of solids) {
    const corners = getFootprintSamplePoints(b.cx, b.cz, b.width, b.depth, b.rotY).slice(1, 5);
    const bottom = Math.min(...corners.map(point => point[1]));
    const top = Math.max(...corners.map(point => point[1]));
    // Smaller than the reserved setback, even for a diagonal edge.
    const count = Math.ceil((top - bottom) / 0.8);
    for (let row = 0; row < count; row++) {
      const minZ = bottom + (top - bottom) * row / count;
      const maxZ = row === count - 1 ? top : bottom + (top - bottom) * (row + 1) / count;
      let minX = Infinity;
      let maxX = -Infinity;
      for (let edge = 0; edge < 4; edge++) {
        const [ax, az] = corners[edge];
        const [bx, bz] = corners[(edge + 1) % 4];
        if (az >= minZ && az <= maxZ) {
          minX = Math.min(minX, ax);
          maxX = Math.max(maxX, ax);
        }
        if (az === bz) continue;
        for (const z of [minZ, maxZ]) {
          const t = (z - az) / (bz - az);
          if (t < 0 || t > 1) continue;
          const x = ax + t * (bx - ax);
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
        }
      }
      cols.push({ id: `col-${b.id}-${row}`, minX, maxX, minZ, maxZ });
    }
  }

  // 3. Monumen Perjuangan: wing walls, blades, Garuda wall, museum ring and stair cheeks as small squares
  //    (the mound itself is walkable: see getMonjuGroundOffset)
  for (const sq of MONJU_COLLIDER_SQUARES) {
    const wx = MONJU_FRAME.cx + sq.e * MONJU_FRAME.eastX + sq.s * MONJU_FRAME.southX;
    const wz = MONJU_FRAME.cz + sq.e * MONJU_FRAME.eastZ + sq.s * MONJU_FRAME.southZ;
    cols.push({
      id: `col-monju-${sq.id}`,
      minX: wx - sq.half,
      maxX: wx + sq.half,
      minZ: wz - sq.half,
      maxZ: wz + sq.half,
    });
  }

  // 4. Solid building colliders for the 1:1 detailed Akhbar-to-ITHB strip (Es Teler 88 -> Gadai -> OXVA -> Pecenongan 78 -> ITHB)
  //    Leaves sidewalks and ITHB's diamond-paved front parking forecourt 100% open & walkable!
  {
    const pushSafeAabb = (id: string, minX: number, maxX: number, minZ: number, maxZ: number) => {
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      const pts: Array<[number, number]> = [
        [minX, minZ],
        [maxX, minZ],
        [maxX, maxZ],
        [minX, maxZ],
        [cx, cz],
      ];
      if (pts.every(([px, pz]) => isPointClearOfAllRoads(px, pz, 0.6))) {
        cols.push({ id, minX, maxX, minZ, maxZ });
      }
    };
    const pushAsphaltSafeAabb = (id: string, minX: number, maxX: number, minZ: number, maxZ: number) => {
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      const pts: Array<[number, number]> = [
        [minX, minZ],
        [maxX, minZ],
        [maxX, maxZ],
        [minX, maxZ],
        [cx, cz],
      ];
      if (pts.every(([px, pz]) => isPointClearOfRoadAsphalt(px, pz, 0.35))) {
        cols.push({ id, minX, maxX, minZ, maxZ });
      }
    };

    // Small overlapping boxes follow the diagonal refuge without closing either lane.
    for (const [s, q, r] of [
      [10, 3.2, 0.86], [10, 5.3, 1], [10, 7.4, 1], [10, 9.4, 0.85],
      [12, 4, 1.25], [12, 7, 1.35], [14, 5.5, 1.55], [16, 3.8, 1.3], [18.5, 2.8, 0.85],
      [13,-8,2], [17,-8,2], [21,-8,2],
    ]) {
      const p = sekeloaPoint(s, q);
      pushAsphaltSafeAabb(`col-sekeloa-vendor-${s}-${q}`, p.x-r, p.x+r, p.z-r, p.z+r);
    }
    for (const [index, [left, right, front, rear]] of sekeloaShopFootprints.entries()) {
      // Overlapping boxes follow the diagonal walls while leaving the apron clear.
      const columns = Math.ceil((right - left) / 1.35);
      const rows = Math.ceil((rear - front) / 1.35);
      for (let col = 0; col < columns; col++) {
        for (let row = 0; row < rows; row++) {
          const p = sekeloaShopPoint(left + (col + 0.5) * (right - left) / columns,
            front + (row + 0.5) * (rear - front) / rows);
          pushAsphaltSafeAabb(`col-sekeloa-shops-${index}-${col}-${row}`, p.x - 0.78, p.x + 0.78, p.z - 0.78, p.z + 0.78);
        }
      }
    }

    // Dokter Gigi -> Baso Aci -> juice kiosk + stair building -> Gadai Elektronik (z = -252.8 .. -282.0):
    // per-wall colliders from the shared plan, so the Baso Aci dining floor and the Gadai shop stay walk-in.
    cols.push(...AKHBAR_GADAI_COLLIDERS);

    // Segment 2 along DU_BETUAH_S -> DU_MULTATULI
    const a = BANDUNG_NODES.DU_BETUAH_S;
    const b = BANDUNG_NODES.DU_MULTATULI;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;
    const leftX = dirZ;
    const leftZ = -dirX;

    // Existing OXVA and Toko Plastik footprint.
    for (let i = 0; i < 2; i += 1) {
      const along = 2.0 + i * 6.0;
      for (const lat of [11.4, 16.5]) {
        const cx = a.x + dirX * along + leftX * lat;
        const cz = a.z + dirZ * along + leftZ * lat;
        pushAsphaltSafeAabb(`col-akhbar-ithb-ruko-${i}-${lat}`, cx - 3.0, cx + 3.0, cz - 3.0, cz + 3.0);
      }
    }
    for (const box of ithbKioskColliders()) {
      pushAsphaltSafeAabb(box.id, box.minX, box.maxX, box.minZ, box.maxZ);
    }

    // ITHB Neoclassical Main Building & Kampus Harapan Bangsa Green-Glass Tower (behind diamond forecourt!)
    for (let i = 0; i < 8; i += 1) {
      const along = 37.5 + i * 6.2;
      for (const lat of [15.5, 22.0]) {
        const cx = a.x + dirX * along + leftX * lat;
        const cz = a.z + dirZ * along + leftZ * lat;
        pushAsphaltSafeAabb(`col-akhbar-ithb-campus-${i}-${lat}`, cx - 3.2, cx + 3.2, cz - 3.2, cz + 3.2);
      }
    }
    // ITHB ATM Center booth & Beasiswa masonry wall along North/front edge of forecourt (forecourt paving clear!)
    {
      const cxB = a.x + dirX * 36.2 + leftX * 12.2;
      const czB = a.z + dirZ * 36.2 + leftZ * 12.2;
      pushAsphaltSafeAabb('col-ithb-beasiswa-wall', cxB - 1.8, cxB + 1.8, czB - 1.8, czB + 1.8);
      const cxA = a.x + dirX * 45.6 + leftX * 14.2;
      const czA = a.z + dirZ * 45.6 + leftZ * 14.2;
      pushAsphaltSafeAabb('col-ithb-atm-kiosk', cxA - 2.0, cxA + 2.0, czA - 2.4, czA + 2.4);
    }
    // ITHB Pos Security guard booth (strictly North of basement semicircular arch at along = 66.95)
    {
      const cx = a.x + dirX * 62.45 + leftX * 10.2;
      const cz = a.z + dirZ * 62.45 + leftZ * 10.2;
      pushAsphaltSafeAabb('col-ithb-pos-security', cx - 1.15, cx + 1.15, cz - 1.15, cz + 1.15);
    }

    // 4B. East-side Yamaha Sentra Anugrah Motor, Classic White Villa & Pos Satpam directly across from Martabak Mertua
    //     (-left = East; leaves conblock forecourt apron lat in [-8.6, -14.2] & Red Car driveway walkable/drivable!)
    for (const [i, along] of [-5.8, -1.6, 2.6, 6.2].entries()) {
      const eastDist = 17.5;
      const cx = a.x + dirX * along - leftX * eastDist;
      const cz = a.z + dirZ * along - leftZ * eastDist;
      pushAsphaltSafeAabb(`col-yamaha-du-villa-${i}`, cx - 3.6, cx + 3.6, cz - 3.2, cz + 3.2);
    }
    // White Villa front garden fence piers (-5.5 .. +4.2) leaving Red Car driveway (-11.3 .. -7.5) open!
    for (const [i, along] of [-5.2, -1.8, 1.6, 4.2].entries()) {
      const cx = a.x + dirX * along - leftX * 9.0;
      const cz = a.z + dirZ * along - leftZ * 9.0;
      pushAsphaltSafeAabb(`col-yamaha-du-villa-fence-${i}`, cx - 0.35, cx + 0.35, cz - 1.4, cz + 1.4);
    }
    for (const [i, along] of [15.0, 20.5, 26.0, 31.5, 35.5].entries()) {
      const eastDist = 18.0;
      const cx = a.x + dirX * along - leftX * eastDist;
      const cz = a.z + dirZ * along - leftZ * eastDist;
      pushAsphaltSafeAabb(`col-yamaha-du-showroom-${i}`, cx - 4.4, cx + 4.4, cz - 3.4, cz + 3.4);
    }
    for (const [i, along] of [16.5, 22.0, 27.5, 33.0].entries()) {
      const cx = a.x + dirX * along - leftX * 13.8;
      const cz = a.z + dirZ * along - leftZ * 13.8;
      pushAsphaltSafeAabb(`col-yamaha-du-front-piers-${i}`, cx - 0.55, cx + 0.55, cz - 2.4, cz + 2.4);
    }
    for (const [i, along] of [14.5, 19.5, 29.5, 34.5].entries()) {
      const cx = a.x + dirX * along - leftX * 9.35;
      const cz = a.z + dirZ * along - leftZ * 9.35;
      pushAsphaltSafeAabb(`col-yamaha-du-curb-display-${i}`, cx - 0.55, cx + 0.55, cz - 0.55, cz + 0.55);
    }
    for (const [idx, pickupAlong] of [24.2, 26.7].entries()) {
      const eastDist = 11.4;
      const cx = a.x + dirX * pickupAlong - leftX * eastDist;
      const cz = a.z + dirZ * pickupAlong - leftZ * eastDist;
      pushAsphaltSafeAabb(`col-yamaha-du-pickup-${idx}`, cx - 1.4, cx + 1.4, cz - 0.72, cz + 0.72);
    }
    {
      const cx = a.x + dirX * 38.1 - leftX * 10.65;
      const cz = a.z + dirZ * 38.1 - leftZ * 10.65;
      pushAsphaltSafeAabb('col-yamaha-du-pos-satpam', cx - 1.25, cx + 1.25, cz - 1.65, cz + 1.65);
    }

    // The Blender sites start 8.6 metres east of the road centre. Split long
    // walls so the rotated bounds leave both driveways open.
    const cafeWall = (id: string, front: number, back: number, start: number, end: number) => {
      const steps = Math.ceil((end - start) / 3);
      const step = (end - start) / steps;
      const depth = (back - front) / 2;
      const east = 8.6 + front + depth;
      const hx = Math.abs(leftX) * depth + Math.abs(dirX) * step / 2;
      const hz = Math.abs(leftZ) * depth + Math.abs(dirZ) * step / 2;
      for (let i = 0; i < steps; i++) {
        const along = start + (i + 0.5) * step;
        const cx = a.x + dirX * along - leftX * east;
        const cz = a.z + dirZ * along - leftZ * east;
        pushAsphaltSafeAabb(i ? `${id}-${i}` : id, cx - hx, cx + hx, cz - hz, cz + hz);
      }
    };
    cafeWall('col-brother-chang-main', 9.2, 20, changChainage(48.2), changChainage(60.4));
    cafeWall('col-brother-chang-wing', 10.4, 19.5, changChainage(42.4), changChainage(47.7));
    cafeWall('col-brother-chang-post', 0, 2.84, changChainage(39.8), changChainage(42.65));
    cafeWall('col-brother-chang-hedge', 0, 0.55, changChainage(45.8), changChainage(62.1));
    cafeWall('col-fore-coffee-cafe', 11.85, 20.85, foreChainage(69.75), foreChainage(78.9));
    cafeWall('col-fore-coffee-entrance', 12.25, 22.2, foreChainage(78.9), foreChainage(91.8));
    cafeWall('col-fore-coffee-monolith', 0, 0.35, foreChainage(79.1), foreChainage(83.5));
    cafeWall('col-fore-coffee-curb', 0, 0.3, foreChainage(74.3), foreChainage(79.1));
    cafeWall('col-fore-coffee-border', 0, 0.3, foreChainage(83.5), foreChainage(93.8));
    cafeWall('col-fore-coffee-divider', 0.45, 10.1, foreChainage(66.85), foreChainage(67.55));
    for (const box of foreHouseColliders()) {
      pushAsphaltSafeAabb(box.id, box.minX, box.maxX, box.minZ, box.maxZ);
    }

    // 5. Continuation ITHB South End -> Indomaret 80A -> Vilour 76A -> Makaroni Ngehe 76 (DU_MULTATULI -> DU_SEKELOA)
    const m = BANDUNG_NODES.DU_MULTATULI;
    const s = BANDUNG_NODES.DU_SEKELOA;
    const mdx = s.x - m.x;
    const mdz = s.z - m.z;
    const mlen = Math.hypot(mdx, mdz) || 1;
    const mDirX = mdx / mlen;
    const mDirZ = mdz / mlen;
    const mLeftX = mDirZ;
    const mLeftZ = -mDirX;
    cols.push(...ithbFrontageColliders());

    // 5B. Indomaret 80A Roadside Pole Sign & Overhead Gantry Columns + Jl. Multatuli East Corners
    //     (North hedge, Elif billboard, 1:1 Sambal Ndower, 1:1 coffee bawa, Susu Murni pickup, Tambal Ban cart)
    {
      const pushMultatuliLocal = (id: string, localX: number, localZ: number, halfSize: number) => {
        const along = -localZ;
        const lat = 8.6 - localX; // +lat = West, -lat = East
        const cx = m.x + mDirX * along + mLeftX * lat;
        const cz = m.z + mDirZ * along + mLeftZ * lat;
        pushAsphaltSafeAabb(id, cx - halfSize, cx + halfSize, cz - halfSize, cz + halfSize);
      };

      // Indomaret 80A roadside pole sign & West/East steel gantry columns (strictly on sidewalk curb, clear of road asphalt)
      const pushCurbPillar = (id: string, localX: number, localZ: number, halfSize: number) => {
        const along = -localZ;
        const lat = 8.6 - localX;
        const cx = m.x + mDirX * along + mLeftX * lat;
        const cz = m.z + mDirZ * along + mLeftZ * lat;
        cols.push({ id, minX: cx - halfSize, maxX: cx + halfSize, minZ: cz - halfSize, maxZ: cz + halfSize });
      };
      pushMultatuliLocal('col-indomaret80-pole-sign', -1.6, -22.1, 0.35);
      pushCurbPillar('col-indomaret80-gantry-west', 0.35, -22.48, 0.28);
      pushCurbPillar('col-indomaret80-gantry-east', 16.05, -22.48, 0.28);

      // Jl. Multatuli South-East corner: Elif AIR MINUM billboard posts
      pushMultatuliLocal('col-multatuli-elif-billboard', 17.15, -37.0, 0.75);

      // Roadside SUSU MURNI parked box-pickup & SERPIS RADIATOR / TAMBAL BAN cart
      pushMultatuliLocal('col-multatuli-susu-murni', 16.25, -42.1, 1.05);
      pushMultatuliLocal('col-multatuli-tambal-ban', 16.45, -48.7, 0.65);
    }

    // 7. Zero Scale + Pasteur Trans Glass Arcade solid building colliders (along = 104..134m, safely clear of Jl. Sekeloa)
    for (let i = 0; i < 6; i += 1) {
      const along = 104.5 + i * 5.5;
      for (const lat of [11.6, 17.2]) {
        const cx = m.x + mDirX * along + mLeftX * lat;
        const cz = m.z + mDirZ * along + mLeftZ * lat;
        pushAsphaltSafeAabb(`col-neo-sekeloa-${i}-${lat}`, cx - 2.9, cx + 2.9, cz - 2.9, cz + 2.9);
      }
    }

    // Waroeng Steak. Tile rotated walls so the long planter doesn't block either driveway.
    const steakWall = (name: string, x: number, y: number, width: number, depth: number) => {
      const nx = Math.ceil(width / 2.5);
      const ny = Math.ceil(depth / 2.5);
      const w = width / nx;
      const d = depth / ny;
      const hx = (Math.abs(mDirX) * w + Math.abs(mLeftX) * d) / 2;
      const hz = (Math.abs(mDirZ) * w + Math.abs(mLeftZ) * d) / 2;
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < ny; j++) {
          const along = 112 - x + (i + 0.5) * w - width / 2;
          const east = 8.85 + y + (j + 0.5) * d - depth / 2;
          const cx = m.x + mDirX * along - mLeftX * east;
          const cz = m.z + mDirZ * along - mLeftZ * east;
          pushAsphaltSafeAabb(`col-waroeng-steak-${name}-${i}-${j}`, cx - hx, cx + hx, cz - hz, cz + hz);
        }
      }
    };
    steakWall('dining', 0.3, 17.12, 17.8, 9.76);
    steakWall('booth', 10.92, 10.02, 3.7, 4.34);
    steakWall('wing', 9.94, 16.09, 1.33, 7.94);
    steakWall('sign', -0.65, 0.66, 17.6, 1.02);
    // Follow the tapered boundary beside the house, matching the Blender wall.
    for (let i = 0; i < 10; i++) {
      const depth = 22 / 10;
      const back = (i + 0.5) * depth;
      steakWall('left-' + i, -15 - 1.15 * back / 22, back, 0.2 + 1.15 / 10, depth);
    }
    steakWall('right', 12.9, 11, 0.2, 22);
    steakWall('rear', -1.6, 21.9, 29, 0.2);

    // 8. Jl. Sekeloa south corner -> Service HP -> d'BestO -> Graha 68 -> Vapeboss -> Optik Rizki Eye+ solid building colliders
    const sk = BANDUNG_NODES.DU_SEKELOA;
    const mc = BANDUNG_NODES.DU_MID_CURVE;
    const sdx = mc.x - sk.x;
    const sdz = mc.z - sk.z;
    const slen = Math.hypot(sdx, sdz) || 1;
    const sDirX = sdx / slen;
    const sDirZ = sdz / slen;
    const sLeftX = sDirZ;
    const sLeftZ = -sDirX;
    for (let i = 2; i < 12; i += 1) {
      const along = 17.0 + i * 5.4;
      // The imported Graha 68 has its own facade and stairs, with a clear apron.
      if (along > 47 && along < 70) continue;
      for (const lat of [17.8, 23.4]) {
        const cx = sk.x + sDirX * along + sLeftX * lat;
        const cz = sk.z + sDirZ * along + sLeftZ * lat;
        pushAsphaltSafeAabb(`col-sekeloa-rizki-${i}-${lat}`, cx - 2.9, cx + 2.9, cz - 2.9, cz + 2.9);
      }
    }

    // 9. Simpang Dago East inner-curve strip (`DU_KAMPUS_N -> DU_CURVE_N1 -> DU_CURVE_N2 -> SIMPANG_DAGO`)
    //    Full tiled building walls & piers (leaving driveways, forecourts & roads 100% open!)
    const pushInnerCurveAabb = (
      id: string,
      segA: BandungRoadNode,
      segB: BandungRoadNode,
      lz: number,
      lx: number,
      halfSize: number
    ) => {
      const sdx = segB.x - segA.x;
      const sdz = segB.z - segA.z;
      const slen = Math.hypot(sdx, sdz) || 1;
      const tx = sdx / slen;
      const tz = sdz / slen;
      const nx = tz;
      const nz = -tx;
      const map = simpangDagoFrontageMap(segA.id, segB.id);
      const point = map(lx, lz * simpangDagoFrontageScale(segA.id, segB.id));
      const lat = 8.6 + point.x;
      const cx = segA.x + tx * point.z + nx * lat;
      const cz = segA.z + tz * point.z + nz * lat;
      if (isPointClearOfAllRoads(cx, cz, 0.2)) {
        pushAsphaltSafeAabb(id, cx - halfSize, cx + halfSize, cz - halfSize, cz + halfSize);
      }
    };
    const pushCurveBand = (
      prefix: string,
      segA: BandungRoadNode,
      segB: BandungRoadNode,
      lzStart: number,
      lzEnd: number,
      lxStart: number,
      lxEnd: number,
      step = 2.2
    ) => {
      const sdx = segB.x - segA.x;
      const sdz = segB.z - segA.z;
      const slen = Math.hypot(sdx, sdz) || 1;
      const tx = sdx / slen;
      const tz = sdz / slen;
      const nx = tz;
      const nz = -tx;
      const scale = simpangDagoFrontageScale(segA.id, segB.id);
      const map = simpangDagoFrontageMap(segA.id, segB.id);
      lzStart *= scale;
      lzEnd *= scale;
      const zSpan = Math.max(0.2, lzEnd - lzStart);
      const xSpan = Math.max(0.2, lxEnd - lxStart);
      const nzCount = Math.max(1, Math.ceil(zSpan / step));
      const nxCount = Math.max(1, Math.ceil(xSpan / step));
      const half = Math.max(0.65, Math.min(zSpan / nzCount, xSpan / nxCount) * 0.56);
      for (let iz = 0; iz < nzCount; iz += 1) {
        const lz = lzStart + ((iz + 0.5) / nzCount) * zSpan;
        for (let ix = 0; ix < nxCount; ix += 1) {
          const lx = lxStart + ((ix + 0.5) / nxCount) * xSpan;
          const point = map(lx, lz);
          const lat = 8.6 + point.x;
          const cx = segA.x + tx * point.z + nx * lat;
          const cz = segA.z + tz * point.z + nz * lat;
          const pts: Array<[number, number]> = [
            [cx - half, cz - half],
            [cx + half, cz - half],
            [cx + half, cz + half],
            [cx - half, cz + half],
            [cx, cz],
          ];
          if (
            isPointClearOfAllRoads(cx, cz, 0.2) &&
            pts.every(([px, pz]) => isPointClearOfRoadAsphalt(px, pz, 0.35))
          ) {
            cols.push({
              id: `${prefix}-${iz}-${ix}`,
              minX: cx - half,
              maxX: cx + half,
              minZ: cz - half,
              maxZ: cz + half,
            });
          }
        }
      }
    };

    pushCurveBand('col-almaz-bend', BANDUNG_NODES.DU_KAMPUS_N, BANDUNG_NODES.DU_CURVE_N1, 23, 24.4, 8.8, 14.6);
    pushCurveBand('col-daytrans-bend', BANDUNG_NODES.DU_CURVE_N1, BANDUNG_NODES.DU_CURVE_N2, 0, 3.7, 10.8, 15);
    pushCurveBand('col-circlek-bend', BANDUNG_NODES.DU_CURVE_N1, BANDUNG_NODES.DU_CURVE_N2, 30.2, 31, 8.8, 13.8);
    pushCurveBand('col-lintas-bend', BANDUNG_NODES.DU_CURVE_N2, BANDUNG_NODES.SIMPANG_DAGO, 0, 4.5, 8.8, 13.8);

    // 9A. Classic Bandung Heritage House & Warung/Almaz Fried Chicken (Segment 1)
    pushCurveBand('col-simpang-dago-heritage-house', BANDUNG_NODES.DU_KAMPUS_N, BANDUNG_NODES.DU_CURVE_N1, 9.5, 14.0, 1.4, 7.5, 2.1);
    pushCurveBand('col-simpang-dago-almaz', BANDUNG_NODES.DU_KAMPUS_N, BANDUNG_NODES.DU_CURVE_N1, 14.0, 23.0, 4.2, 14.5, 2.2);

    // 9B. DayTrans Shuttle Pool (building + 3 parked HiAce vans), Kopi Abah & Circle K Simpang Dago (Segment 2)
    pushCurveBand('col-simpang-dago-daytrans', BANDUNG_NODES.DU_CURVE_N1, BANDUNG_NODES.DU_CURVE_N2, 3.5, 14.2, 10.2, 17.5, 2.2);
    for (const [vIdx, vlz] of [4.2, 7.8, 11.4].entries()) {
      pushInnerCurveAabb(`col-simpang-dago-daytrans-van-${vIdx}`, BANDUNG_NODES.DU_CURVE_N1, BANDUNG_NODES.DU_CURVE_N2, vlz, 5.8, 1.35);
    }
    pushCurveBand('col-simpang-dago-kopiabah', BANDUNG_NODES.DU_CURVE_N1, BANDUNG_NODES.DU_CURVE_N2, 14.2, 22.5, 1.8, 14.0, 2.2);
    pushCurveBand('col-simpang-dago-circlek', BANDUNG_NODES.DU_CURVE_N1, BANDUNG_NODES.DU_CURVE_N2, 22.5, 30.2, 1.8, 14.0, 2.2);

    // 9C. Lintas Shuttle Simpang Dago & Annexes (Segment 3)
    pushCurveBand('col-simpang-dago-lintas', BANDUNG_NODES.DU_CURVE_N2, BANDUNG_NODES.SIMPANG_DAGO, 4.5, 22.0, 2.2, 17.0, 2.2);
    pushInnerCurveAabb('col-simpang-dago-lintas-sign', BANDUNG_NODES.DU_CURVE_N2, BANDUNG_NODES.SIMPANG_DAGO, 7.2, 1.5, 0.55);

    // 10. Monju Outer Perimeter Fence, Guardhouse (Pos Jaga) & Le Minerale Warung Corner
    //     Along DU_UNPAD_NE -> DU_UNPAD_SE on the Monju (East) side, leaving BOTH gates 100% OPEN & passable:
    //     - Main Vehicle Entrance Gate: lz = 104.5 .. 111.5
    //     - South Pedestrian/Motorcycle Gate: lz = 131.0 .. 135.0
    {
      const mA = BANDUNG_NODES.DU_UNPAD_NE;
      const mB = BANDUNG_NODES.DU_UNPAD_SE;
      const mdx = mB.x - mA.x;
      const mdz = mB.z - mA.z;
      const mlen = Math.hypot(mdx, mdz) || 1;
      const mtx = mdx / mlen;
      const mtz = mdz / mlen;
      // Verified East/Monju normal pointing from road toward MONJU_FRAME
      const mnx = mtz;
      const mnz = -mtx;
      const pushMonjuOuterAabb = (id: string, lz: number, lat: number, halfSize: number) => {
        // Perimeter landmarks were surveyed from the original sidewalk back (8.6 m).
        lat += DU_BOULEVARD.monjuBack - 8.6;
        const cx = mA.x + mtx * lz + mnx * lat;
        const cz = mA.z + mtz * lz + mnz * lat;
        pushAsphaltSafeAabb(id, cx - halfSize, cx + halfSize, cz - halfSize, cz + halfSize);
      };

      const pushMonjuFenceSpan = (prefix: string, startLz: number, endLz: number, step = 1.4) => {
        const span = endLz - startLz;
        const count = Math.max(1, Math.ceil(span / step));
        for (let i = 0; i <= count; i += 1) {
          const lz = startLz + (i / count) * span;
          // lat = 9.82m with half = 0.45m -> road-facing corner >= 9.25m (> 8.6m sidewalk edge)
          pushMonjuOuterAabb(`${prefix}-${i}`, lz, 9.82, 0.45);
        }
      };

      // 10A. North treed graffiti fence + central wrought-iron vista + North white balustrade (ends before main gate 104.5)
      pushMonjuFenceSpan('col-monju-fence-north', 2.4, 103.8, 1.4);
      // 10B. Closed scroll-top double gate + South balustrade + guardhouse front wall (between main gate 111.5 and ped gate 131.0)
      pushMonjuFenceSpan('col-monju-fence-mid', 112.2, 130.3, 1.4);
      // 10C. Pos Jaga white mid-century guardhouse solid body (lx = 3.9 => lat = 12.5, clears ped gate 131.0)
      pushMonjuOuterAabb('col-monju-guardhouse-0', 126.7, 12.5, 1.5);
      pushMonjuOuterAabb('col-monju-guardhouse-1', 128.8, 12.5, 1.5);
      // 10D. South pier & Le Minerale warung corner strictly past ped gate 135.0
      pushMonjuFenceSpan('col-monju-fence-south', 135.8, 139.2, 1.4);
      pushMonjuOuterAabb('col-monju-le-minerale-warung', 138.0, 11.3, 1.65);
      // 10E. Inside Monju compound: Rustic shed, Twin Sarnafil tents, 5 smaller concourse tents, billboard truss legs, Banyan tree trunk, PKL gerobak & Segelas Cerita booth
      pushMonjuOuterAabb('col-monju-rustic-shed', 13.4, 8.6 + 5.6, 2.2);
      pushMonjuOuterAabb('col-monju-sarnafil-lg-0', 114.7, 8.6 + 4.2, 2.65);
      pushMonjuOuterAabb('col-monju-sarnafil-lg-1', 120.3, 8.6 + 4.2, 2.65);
      for (let ti = 0; ti < 5; ti += 1) {
        pushMonjuOuterAabb(`col-monju-sarnafil-sm-${ti}`, 103.5 + ti * 5.0, 8.6 + 18.8, 1.9);
      }
      pushMonjuOuterAabb('col-monju-billboard-pier-0', 122.1, 8.6 + 7.9, 0.75);
      pushMonjuOuterAabb('col-monju-billboard-pier-1', 128.3, 8.6 + 7.9, 0.75);
      pushMonjuOuterAabb('col-monju-banyan-trunk', 136.6, 8.6 + 11.4, 1.25);
      for (const [gi, glz] of [73.5, 82.6, 90.5].entries()) {
        pushMonjuOuterAabb(`col-monju-pkl-gerobak-${gi}`, glz, 7.58, 0.65);
      }
      pushMonjuOuterAabb('col-monju-segelas-cerita', 100.8, 9.6, 1.15);
      // Monju perimeter canopy trees inside fence belt (North & East edge)
      for (const [ti, [tlz, tlat]] of [
        [6.5, 13.2],
        [16.0, 14.2],
        [24.5, 13.6],
        [33.0, 14.0],
        [44.0, 14.4],
      ].entries()) {
        pushMonjuOuterAabb(`col-monju-north-tree-${ti}`, tlz, tlat, 0.55);
      }

      // 10F. Monju South Taman Reflecting Fountain Pool (r = 9.2m stone basin & spire)
      for (let hx = -7.2; hx <= 7.2; hx += 3.6) {
        for (let hz = -7.2; hz <= 7.2; hz += 3.6) {
          if (hx * hx + hz * hz <= 7.8 * 7.8) {
            pushSafeAabb(
              `col-monju-taman-pool-${hx}-${hz}`,
              MONJU_SOUTH_POOL_POS.x + hx - 1.95,
              MONJU_SOUTH_POOL_POS.x + hx + 1.95,
              MONJU_SOUTH_POOL_POS.z + hz - 1.95,
              MONJU_SOUTH_POOL_POS.z + hz + 1.95
            );
          }
        }
      }
    }

    // 11. UNPAD Kampus Dipati Ukur (Iwa Koesoemasoemantri) 1:1 Front Complex Colliders
    //     Anchored to UNPAD_FOUNTAIN_POS in MONJU_FRAME (+e = real East toward Jl. Dipati Ukur, +s = real South).
    //     Strictly West of Jl. Dipati Ukur sidewalk (>= 8.8m West of road center) and leaves the
    //     Main Entrance Gate (s = -6.5 .. +6.5m) 100% OPEN & passable for players and vehicles!
    {
      const pushUnpadEsAabb = (id: string, e: number, s: number, halfSize: number) => {
        const cx = UNPAD_FOUNTAIN_POS.x + e * MONJU_FRAME.eastX + s * MONJU_FRAME.southX;
        const cz = UNPAD_FOUNTAIN_POS.z + e * MONJU_FRAME.eastZ + s * MONJU_FRAME.southZ;
        pushSafeAabb(id, cx - halfSize, cx + halfSize, cz - halfSize, cz + halfSize);
      };

      // 11A. Gedung 1 Central 3-Story Pavilion (e = -48.0 .. -28.6m, s = -10.4 .. +10.4m) + Portico Piers
      let g1Idx = 0;
      for (const pe of [-28.8, -33.2, -38.4, -43.6, -47.2]) {
        for (const ps of [-8.0, -3.5, 0.0, 3.5, 8.0]) {
          pushUnpadEsAabb(`col-unpad-gedung1-pavilion-${g1Idx++}`, pe, ps, 2.6);
        }
      }
      // 11B. Gedung 1 North & South 2-Story Wings (e = -47.5 .. -33.5m, s = ±10.4 .. ±52.0m)
      const wingSStops = [13.2, 18.2, 23.2, 28.2, 33.2, 38.2, 43.2, 48.2];
      for (const side of [-1, 1] as const) {
        const wingTag = side < 0 ? 'north' : 'south';
        let wIdx = 0;
        for (const ws of wingSStops) {
          for (const we of [-34.2, -39.2, -44.2]) {
            pushUnpadEsAabb(`col-unpad-gedung1-${wingTag}-${wIdx++}`, we, side * ws, 2.8);
          }
        }
      }

      // 11C. Front Roundabout Tiered Granite Fountain (center e = +2.5, s = 0, r = 6.65m)
      //      + Open-Frame "UNIVERSITAS PADJADJARAN" Monument Sign Bed (e = +11.65, s = -6.5 .. +6.5m)
      pushUnpadEsAabb('col-unpad-fountain-island-core', 2.5, 0.0, 3.6);
      for (let k = 0; k < 8; k += 1) {
        const ang = (k / 8) * Math.PI * 2;
        pushUnpadEsAabb(
          `col-unpad-fountain-island-rim-${k}`,
          2.5 + Math.cos(ang) * 3.8,
          Math.sin(ang) * 3.8,
          2.2
        );
      }
      for (const [si, ss] of [-5.6, -2.8, 0.0, 2.8, 5.6].entries()) {
        pushUnpadEsAabb(`col-unpad-fountain-island-sign-${si}`, 11.65, ss, 1.15);
      }

      // 11D. Front Perimeter Fence along West side of DU_UNPAD_NE -> DU_UNPAD_SE & Twin Pos Satpam Booths
      //      Exact road-parallel fence line offset West by 9.90m (with half = 0.48m -> road-facing corner >= 9.28m > 8.8m!)
      //      Leaves Main Entrance Gate s = -6.5 .. +6.5m 100% OPEN & passable!
      const uA = BANDUNG_NODES.DU_UNPAD_NE;
      const uB = BANDUNG_NODES.DU_UNPAD_SE;
      const worldToUnpadEs = (wx: number, wz: number) => {
        const ddx = wx - UNPAD_FOUNTAIN_POS.x;
        const ddz = wz - UNPAD_FOUNTAIN_POS.z;
        return {
          e: ddx * MONJU_FRAME.eastX + ddz * MONJU_FRAME.eastZ,
          s: ddx * MONJU_FRAME.southX + ddz * MONJU_FRAME.southZ,
        };
      };
      const roadAEs = worldToUnpadEs(uA.x, uA.z);
      const roadBEs = worldToUnpadEs(uB.x, uB.z);
      const segDE = roadBEs.e - roadAEs.e;
      const segDS = roadBEs.s - roadAEs.s;
      const segLen = Math.hypot(segDE, segDS) || 1;
      const rawWestE = -segDS / segLen;
      const rawWestS = segDE / segLen;
      const westSign = rawWestE < 0 ? 1 : -1;
      const westE = rawWestE * westSign;
      const westS = rawWestS * westSign;
      const fenceLineE0 = roadAEs.e + westE * DU_BOULEVARD.unpadFence;
      const fenceLineS0 = roadAEs.s + westS * DU_BOULEVARD.unpadFence;
      const fenceLineE1 = roadBEs.e + westE * DU_BOULEVARD.unpadFence;
      const fenceLineS1 = roadBEs.s + westS * DU_BOULEVARD.unpadFence;
      const fenceSlope = (fenceLineE1 - fenceLineE0) / ((fenceLineS1 - fenceLineS0) || 1);
      const fenceColliderEAtS = (s: number) => fenceLineE0 + (s - fenceLineS0) * fenceSlope;

      // North fence (s = -59.5 .. -7.35m) & South fence (s = +7.35 .. +59.5m) -> Main gate s = -6.5 .. +6.5m stays 100% OPEN!
      const pushUnpadFenceSpanSafe = (prefix: string, startS: number, endS: number, step = 1.2) => {
        const span = endS - startS;
        const count = Math.max(1, Math.ceil(span / step));
        for (let i = 0; i <= count; i += 1) {
          const sPos = startS + (i / count) * span;
          const ePos = fenceColliderEAtS(sPos);
          const cx = UNPAD_FOUNTAIN_POS.x + ePos * MONJU_FRAME.eastX + sPos * MONJU_FRAME.southX;
          const cz = UNPAD_FOUNTAIN_POS.z + ePos * MONJU_FRAME.eastZ + sPos * MONJU_FRAME.southZ;
          pushAsphaltSafeAabb(`${prefix}-${i}`, cx - 0.48, cx + 0.48, cz - 0.48, cz + 0.48);
        }
      };
      pushUnpadFenceSpanSafe('col-unpad-fence-north', -59.5, -7.35, 1.2);
      pushUnpadFenceSpanSafe('col-unpad-fence-south', 7.35, 59.5, 1.2);

      // Tall `79 · Nusantara Baru` North-lawn billboard, Royal Palms, Heritage Angsana & flank campus trees
      pushUnpadEsAabb('col-unpad-billboard-79', 13.5, -34.0, 1.65);
      for (const [pi, [pe, ps]] of [
        [0.5, -31.0],
        [-5.5, -33.2],
        [-11.5, -35.6],
        [-17.8, -38.8],
      ].entries()) {
        pushUnpadEsAabb(`col-unpad-royal-palm-${pi}`, pe, ps, 0.45);
      }
      for (const [ti, [te, ts]] of [
        [-21.0, -29.5],
        [-21.5, 30.5],
        [-16.0, 44.5],
        [-22.0, -49.0],
        [-22.0, 52.0],
      ].entries()) {
        pushUnpadEsAabb(`col-unpad-flank-tree-${ti}`, te, ts, 0.55);
      }
      for (const [gi, ts] of [-54.0, -42.5, -31.0, -19.5, -15.2, 15.2, 20.5, 32.0, 43.5, 54.5].entries()) {
        const te = fenceColliderEAtS(ts) - 6.8;
        pushUnpadEsAabb(`col-unpad-gate-angsana-${gi}`, te, ts, 0.65);
      }

      // Twin Pos Satpam security booths (s = ±11.3m, inner edge ±8.5m strictly clear of ±6.5m gate)
      for (const side of [-1, 1] as const) {
        const tag = side < 0 ? 'north' : 'south';
        const boothCenterE = fenceColliderEAtS(side * 11.3) - 3.9;
        pushUnpadEsAabb(`col-unpad-pos-satpam-${tag}-0`, boothCenterE, side * 10.2, 1.85);
        pushUnpadEsAabb(`col-unpad-pos-satpam-${tag}-1`, boothCenterE, side * 12.4, 1.85);
      }
    }

    // 12. Simpang Dago West outer-curve strip (`SIMPANG_DAGO -> DU_CURVE_N2 -> DU_CURVE_N1 -> DU_KAMPUS_N`)
    //     Full tiled storefront & building walls across Warteg .. Rindu 99, Villa Parfum .. Caffe, and Gadai Express .. Mizzle!
    // 12A. Seg 3 (`SIMPANG_DAGO -> DU_CURVE_N2`): Warteg (9..15.4) .. Rindu 99 (37.8..40.4), lx = 1.4 .. 9.0
    pushCurveBand('col-simpang-west-seg3-bldg', BANDUNG_NODES.SIMPANG_DAGO, BANDUNG_NODES.DU_CURVE_N2, 8.8, 40.4, 1.4, 9.0, 2.1);
    // Front sidewalk counters/booths/carts on Warteg..Sumber Rezeki edge (lx = 1.45)
    for (const [idx, lz] of [11.5, 13.8, 28.9, 30.2, 32.0, 35.5, 39.0].entries()) {
      pushInnerCurveAabb(
        `col-simpang-west-seg3-front-${idx}`,
        BANDUNG_NODES.SIMPANG_DAGO,
        BANDUNG_NODES.DU_CURVE_N2,
        lz,
        1.45,
        0.55
      );
    }

    // 12B. Seg 2 (`DU_CURVE_N2 -> DU_CURVE_N1`): Villa Parfum -> Sultan Global -> Tiga Putra -> Vape -> Heritage House -> Saji Rasa / Caffé
    pushCurveBand('col-simpang-west-seg2-bldg', BANDUNG_NODES.DU_CURVE_N2, BANDUNG_NODES.DU_CURVE_N1, 0, 31, 1.4, 9.5, 2.1);

    // 12C. Seg 1 (`DU_CURVE_N1 -> DU_KAMPUS_N`): Gadai Express -> Dipati Ukur Motor -> Bengkel Mizzle / Championship Parts
    pushCurveBand('col-simpang-west-seg1-bldg', BANDUNG_NODES.DU_CURVE_N1, BANDUNG_NODES.DU_KAMPUS_N, 0, 22.5, 1.4, 9.5, 2.1);

    // 13. Simpang Dago 4-corner iconic landmark hub (`SimpangDagoIntersectionBuilder.ts`)
    for (const [index, [x, z]] of SIMPANG_DAGO_TREES.entries()) {
      pushSafeAabb(`col-simpang-dago-hub-tree-${index}`, x - 0.23, x + 0.23, z - 0.23, z + 0.23);
    }
    const tower = SIMPANG_DAGO_TOWER;
    const mcd = SIMPANG_DAGO_MCDONALDS;
    pushSafeAabb('col-simpang-dago-hub-dago-suites', tower.x - 8, tower.x + 8, tower.z - 14, tower.z + 14);
    pushSafeAabb('col-simpang-dago-hub-mcdonalds', mcd.x - 5.6, mcd.x + 5.6, mcd.z - 7.2, mcd.z + 7.2);
    pushSafeAabb('col-simpang-dago-hub-mcd-terrace', mcd.x - 6.0, mcd.x - 4.9, mcd.z - 7.5, mcd.z + 7.5);
    const signs = SIMPANG_DAGO_SIGNS;
    const signFoot = (id: string, [x, z]: readonly [number, number], radius: number) =>
      pushSafeAabb('col-simpang-dago-hub-' + id, x - radius, x + radius, z - radius, z + radius);
    signFoot('mcd-pylon', signs.pylon, 0.5);
    signFoot('ne-videotron', signs.video, 0.7);
    signFoot('ne-promo', signs.promo, 0.65);
    signFoot('rasa-garpit', signs.garpit, 0.5);
    signFoot('sw-videotron', signs.south, 0.45);
    signFoot('baic-billboard', signs.baic, 0.6);
    const booth = SIMPANG_DAGO_POS_GATUR;
    pushSafeAabb('col-simpang-dago-hub-pos-gatur', booth.x - booth.width / 2, booth.x + booth.width / 2,
      booth.z - booth.depth / 2, booth.z + booth.depth / 2);
    for (const [i, { x, z }] of SIMPANG_DAGO_UTILITY_POLES.entries()) {
      pushSafeAabb(`col-simpang-dago-hub-utility-${i}`, x - 0.16, x + 0.16, z - 0.16, z + 0.16);
    }

    // NW Corner: 2-story Jl. Dago North weathered ruko aligned along `ir-h-juanda-north-cap` West side
    {
      const na = BANDUNG_NODES.SIMPANG_DAGO;
      const nb = BANDUNG_NODES.JUANDA_NORTH_END;
      const ndx = nb.x - na.x;
      const ndz = nb.z - na.z;
      const nlen = Math.hypot(ndx, ndz) || 1;
      const ntx = ndx / nlen;
      const ntz = ndz / nlen;
      const nnx = -ntz;
      const nnz = ntx;
      for (const s of [21.5, 26.0, 30.5, 35.0]) {
        for (const offWest of [11.4, 15.2]) {
          const cx = na.x + ntx * s + nnx * offWest;
          const cz = na.z + ntz * s + nnz * offWest;
          pushSafeAabb(`col-simpang-dago-hub-nw-ruko-${s}-${offWest}`, cx - 2.3, cx + 2.3, cz - 2.3, cz + 2.3);
        }
      }
    }

    // 14. Jl. Ir. H. Juanda (Jl. Dago) Boulevard & Iconic Landmarks
    //     (`SimpangDagoIntersectionBuilder.ts` Gapura/Indomaret Fresh/SW Angkot Pool +
    //      `JuandaDagoBoulevardBuilder.ts` RS Borromeus Wall,
    //      SMA Negeri 1 Bandung & Flyover Pasupati Viaduct piers)
    {
      const makeJuandaBasis = (idA: BandungNodeId, idB: BandungNodeId) => {
        const aNode = BANDUNG_NODES[idA];
        const bNode = BANDUNG_NODES[idB];
        const jdx = bNode.x - aNode.x;
        const jdz = bNode.z - aNode.z;
        const jlen = Math.hypot(jdx, jdz) || 1;
        const tx = jdx / jlen;
        const tz = jdz / jlen;
        // Local +X (+tz, -tx) points East when heading South along Jl. Ir. H. Juanda
        return { ax: aNode.x, az: aNode.z, tx, tz, wx: tz, wz: -tx, len: jlen };
      };

      const pushJuandaLocal = (
        basis: ReturnType<typeof makeJuandaBasis>,
        id: string,
        sAlong: number,
        westOff: number,
        halfSize: number,
        allowMedian = false
      ) => {
        const cx = basis.ax + basis.tx * sAlong + basis.wx * westOff;
        const cz = basis.az + basis.tz * sAlong + basis.wz * westOff;
        if (allowMedian) {
          cols.push({ id, minX: cx - halfSize, maxX: cx + halfSize, minZ: cz - halfSize, maxZ: cz + halfSize });
        } else {
          pushSafeAabb(id, cx - halfSize, cx + halfSize, cz - halfSize, cz + halfSize);
        }
      };

      // 14A. Seg 0 (`SIMPANG_DAGO -> JUANDA_KAMPUS`): Gapura Jl. Dago piers, Indomaret Fresh & SW Angkot Pool
      const seg0 = makeJuandaBasis('SIMPANG_DAGO', 'JUANDA_KAMPUS');
      const north = makeJuandaBasis('SIMPANG_DAGO', 'JUANDA_NORTH_END');
      for (const [basis, end, side] of [[north, 46, 'north'], [seg0, JUANDA_APPROACH_END, 'south']] as const) {
        // Begin beyond the zebra crossings. Overlap neighbouring squares
        // so scooters cannot cut through the median between lamp posts.
        for (let i = 0; i <= (end - 14) * 2; i++) {
          pushJuandaLocal(basis, `col-juanda-island-${side}-${i}`, 14 + i / 2, 0, 0.34, true);
        }
      }
      const gate = JUANDA_GAPURA_LAYOUT;
      pushJuandaLocal(seg0, 'col-juanda-gapura-median-pier', gate.station, 0, .58 * gate.scale, true);
      for (const [side, sign] of [['west', 1], ['east', -1]] as const) {
        pushJuandaLocal(seg0, `col-juanda-gapura-${side}-pier`, gate.station, sign * gate.outerPier, .81 * gate.scale, true);
        pushJuandaLocal(seg0, `col-juanda-gapura-${side}-ped-pier`, gate.station, sign * gate.pedestrianPier, .43 * gate.scale, true);
      }
      for (const [i, [s, offset]] of gate.cypress.entries()) {
        pushJuandaLocal(seg0, `col-juanda-cypress-${i}`, s, offset, .22);
      }
      for (const [i, [s, offset]] of gate.shadeTrees.entries()) {
        pushJuandaLocal(seg0, `col-juanda-gapura-tree-${i}`, s, offset, .27);
      }
      for (const [idx, sPos] of [18.5, 22.5, 26.5, 30.5].entries()) {
        pushJuandaLocal(seg0, `col-juanda-sw-angkot-${idx}`, sPos, 11.4, 1.35);
      }

      // The plan supplies the school, both fences, trees and flyover piers.
      const seg5 = makeJuandaBasis('JUANDA_BORROMEUS', 'JUANDA_HASANUDIN');
      pushJuandaLocal(seg5, 'col-juanda-borromeus-gantry-pole', 92, 10.16, .15);

      // Raised central medians along Jl. Ir. H. Juanda
      const juandaNodeChain: BandungNodeId[] = [
        'SIMPANG_DAGO',
        'JUANDA_KAMPUS',
        'JUANDA_RP',
        'JUANDA_MULTATULI',
        'JUANDA_TU',
        'JUANDA_BORROMEUS',
        'JUANDA_HASANUDIN',
        'JUANDA_SEL_MID',
        'SIMPANG_DU_SEL',
      ];
      for (let segIdx = 0; segIdx + 1 < juandaNodeChain.length; segIdx += 1) {
        const b = makeJuandaBasis(juandaNodeChain[segIdx], juandaNodeChain[segIdx + 1]);
        const startS = segIdx === 0 ? JUANDA_APPROACH_END : 14.0;
        const endS = b.len - 14.0;
        if (endS <= startS + 6.0) continue;
        // Solid raised central median strip between carriageways (keeps ±3.75m lanes & intersections 100% open!)
        const medStep = 1.6;
        const mCount = Math.max(1, Math.ceil((endS - startS) / medStep));
        for (let mi = 0; mi <= mCount; mi += 1) {
          const ms = startS + (mi / mCount) * (endS - startS);
          pushJuandaLocal(b, `col-juanda-median-${segIdx}-${mi}`, ms, 0, 0.42, true);
        }
      }
    }

    // 15. UNPAD <-> MONJU Divided Boulevard (`DU_UNPAD_NE -> DU_UNPAD_SE`)
    //     - Raised Central Landscaped Median Islands (`lat = 0`, `lz = 6..56` & `74..124`, crossover `56..74` open!)
    {
      const uA = BANDUNG_NODES.DU_UNPAD_NE;
      const uB = BANDUNG_NODES.DU_UNPAD_SE;
      const udx = uB.x - uA.x;
      const udz = uB.z - uA.z;
      const ulen = Math.hypot(udx, udz) || 1;
      const utx = udx / ulen;
      const utz = udz / ulen;
      // In UnpadMonjuBoulevardBuilder: +localX = (+tz, -tx) = East (MONJU / DAMRI side), -localX = West (UNPAD side)
      const unx = utz;
      const unz = -utx;
      const pushUnpadBoulevardBox = (id: string, lz: number, lx: number, half: number) => {
        const cx = uA.x + utx * lz + unx * lx;
        const cz = uA.z + utz * lz + unz * lx;
        cols.push({ id, minX: cx - half, maxX: cx + half, minZ: cz - half, maxZ: cz + half });
      };

      // Central Landscaped Median Islands (leaves UNPAD Gate crossover lz = 56..74 completely open!)
      // half = 0.68m keeps diagonal corners <= 0.96m, matching 1.05m median edge without encroaching on carriageways.
      for (const [mIdx, [mStart, mEnd]] of [
        [6.0, 56.0],
        [74.0, 124.0],
      ].entries()) {
        const steps = Math.ceil((mEnd - mStart) / 1.4);
        for (let i = 0; i <= steps; i += 1) {
          const lz = mStart + (i / steps) * (mEnd - mStart);
          pushUnpadBoulevardBox(`col-unpad-boulevard-median-${mIdx}-${i}`, lz, 0.0, 0.68);
        }
      }

      // UNPAD West Wrought-Iron Sidewalk Guardrail (leaves UNPAD Main Gate lz = 56..74 completely open!)
      for (const [gIdx, [gStart, gEnd]] of [
        [4.0, 55.5],
        [74.5, 126.0],
      ].entries()) {
        const steps = Math.ceil((gEnd - gStart) / 1.2);
        for (let i = 0; i <= steps; i += 1) {
          const lz = gStart + (i / steps) * (gEnd - gStart);
          pushUnpadBoulevardBox(`col-unpad-boulevard-guardrail-${gIdx}-${i}`, lz, DU_BOULEVARD.rail, 0.18);
        }
      }

      // Halte DAMRI shelter & bench on MONJU East sidewalk
      for (let i = 0; i < 4; i += 1) {
        pushUnpadBoulevardBox(`col-unpad-boulevard-halte-${i}`, 61.8 + i * 1.45, DU_BOULEVARD.shelter + .1, 0.72);
      }

      // 3 Staged DAMRI / Metro Jabar Trans Buses
      for (const [bIdx, busLz] of [22.0, 36.5, 86.0].entries()) {
        for (let i = 0; i < 5; i += 1) {
          const lz = busLz - 4.0 + i * 2.0;
          pushUnpadBoulevardBox(`col-unpad-boulevard-damri-${bIdx}-${i}`, lz, DU_BOULEVARD.bus, 1.15);
        }
      }
    }

    // Sidewalk props use the same footprints as their visible bases. A 0.4 m
    // half-width fits inside the 1.15 m square tree planter at any rotation.
    for (const [kind, placements, halfWidth] of [
      ['signpole', BANDUNG_STREET_FURNITURE_PLACEMENTS.signPositions, 0.08],
      ['lamp', BANDUNG_STREET_FURNITURE_PLACEMENTS.lampTransforms, 0.13],
      ['tree', BANDUNG_STREET_FURNITURE_PLACEMENTS.treeTransforms, 0.4],
    ] as const) {
      for (const [idx, { x, z }] of placements.entries()) {
        cols.push({
          id: `col-bandung-${kind}-${idx}`,
          minX: x - halfWidth,
          maxX: x + halfWidth,
          minZ: z - halfWidth,
          maxZ: z + halfWidth,
        });
      }
    }
  }

  return cols;
})();

const collidersByCell = new Map<string, BandungAabb2D[]>();
for (const c of BANDUNG_CITY_COLLIDERS) {
  const x0 = Math.floor(c.minX / SPATIAL_CELL);
  const x1 = Math.floor(c.maxX / SPATIAL_CELL);
  const z0 = Math.floor(c.minZ / SPATIAL_CELL);
  const z1 = Math.floor(c.maxZ / SPATIAL_CELL);
  for (let cx = x0; cx <= x1; cx += 1) {
    for (let cz = z0; cz <= z1; cz += 1) {
      const k = spatialKey(cx, cz);
      let arr = collidersByCell.get(k);
      if (!arr) {
        arr = [];
        collidersByCell.set(k, arr);
      }
      arr.push(c);
    }
  }
}

/**
 * O(1) spatial-hash collider query returning only Bandung dummy building & roadblock AABBs
 * near `(x, z)` within `pad` meters. Returns empty array inside the existing UNIKOM/Lab core.
 */
export function queryBandungCollidersNear(x: number, z: number, pad = 24): BandungAabb2D[] {
  const x0 = Math.floor((x - pad) / SPATIAL_CELL);
  const x1 = Math.floor((x + pad) / SPATIAL_CELL);
  const z0 = Math.floor((z - pad) / SPATIAL_CELL);
  const z1 = Math.floor((z + pad) / SPATIAL_CELL);
  const seen = new Set<string>();
  const result: BandungAabb2D[] = [];
  for (let cx = x0; cx <= x1; cx += 1) {
    for (let cz = z0; cz <= z1; cz += 1) {
      const list = collidersByCell.get(spatialKey(cx, cz));
      if (!list) continue;
      for (let i = 0; i < list.length; i += 1) {
        const c = list[i];
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        result.push(c);
      }
    }
  }
  return result;
}

/**
 * Returns the live Bandung street or district label for HUD telemetry outside the existing UNIKOM corridor.
 */
export function getBandungRoadZoneLabel(x: number, z: number): string | null {
  if (Number.isFinite(PASUPATI_TURN.surapatiDistance(x, z))) return 'JL. SURAPATI';
  // Identify the actual west-side entrance before applying the wider
  // junction and hospital proximity labels on the opposite side of the road.
  for (const site of [DAGO_PARK, school]) {
    const dx = x - site.front.x, dz = z - site.front.z;
    if (Math.abs(dx) > 68 || Math.abs(dz) > 68) continue;
    const c = Math.cos(site.rotY), s = Math.sin(site.rotY);
    const back = -dx * s - dz * c;
    if (back >= -4.2 && back <= site.parcel.depth && Math.abs(dx * c - dz * s) < site.parcel.width / 2) {
      return site.title.toUpperCase();
    }
  }
  // Check major landmark proximity first
  for (const lm of MAJOR_LANDMARKS) {
    const dist = Math.hypot(x - lm.x, z - lm.z);
    if (lm.id === 'simpang-dago' && dist <= 32) return 'SIMPANG DAGO';
    if (lm.id === 'yamaha-sentra-du' && dist <= 22) return 'YAMAHA SENTRA ANUGRAH · JL. DIPATI UKUR';
    if (lm.id === 'brother-chang-du' && dist <= 22) return 'BROTHER CHANG · JL. DIPATI UKUR';
    if (lm.id === 'ithb-dipati-ukur' && dist <= 44) return 'ITHB · JL. DIPATI UKUR';
    if (lm.id === 'makaroni-ngehe-du' && dist <= 24) return 'MAKARONI NGEHE · JL. DIPATI UKUR';
    if (lm.id === 'hotel-neo-du' && dist <= 28) return 'HOTEL NEO · JL. DIPATI UKUR';
    if (lm.id === 'sekeloa-dipati-ukur' && dist <= 26) return 'SIMPANG SEKELOA · JL. DIPATI UKUR';
    if (lm.id === 'optik-rizki-eye-du' && dist <= 26) return 'GRAHA 68 · OPTIK RIZKI EYE+';
    if (lm.id === 'simpang-du-selatan' && dist <= 32) return 'SIMPANG DIPATI UKUR SELATAN';
    if (lm.id === 'unpad-dipati-ukur' && dist <= 65) return 'UNIVERSITAS PADJADJARAN · DU';
    if (lm.id === 'monumen-perjuangan' && dist <= 72) return 'MONUMEN PERJUANGAN · JL. DIPATI UKUR';
    if (lm.id === 'rs-borromeus' && dist <= 52) return 'RS SANTO BORROMEUS · DAGO';
    if (lm.id === 'bebek-ali-borme' && dist <= 36) return 'BEBEK ALI BORME · TEUKU UMAR';
  }
  if (insideDagoShoeShop(x, z) ||
      (x - DAGO_SHOE_SHOP.entrance.x) ** 2 + (z - DAGO_SHOE_SHOP.entrance.z) ** 2 <= 7 ** 2) {
    return 'TOKO SEPATU · DAGO';
  }
  for (const lm of districtLandmarks) {
    if (Math.abs(lm.x - x) <= 10 && Math.abs(lm.z - z) <= 10) return lm.title.toUpperCase();
  }
  if (isPointInsideMonjuCompound(x, z)) return 'MONUMEN PERJUANGAN · JL. DIPATI UKUR';
  if (isPointInsideUnpadCompound(x, z)) return 'UNIVERSITAS PADJADJARAN · DU';
  if (isPointInsideBorromeusCompound(x, z)) return 'RS SANTO BORROMEUS · DAGO';
  const surf = queryBandungRoadSurface(x, z);
  if (surf.roadName) return surf.roadName;
  return null;
}

// ============================================================================
// DIJKSTRA SHORTEST-PATH ROAD ROUTER (TURN-BY-TURN GPS POLYLINE)
// ============================================================================
interface GraphEdge {
  to: BandungNodeId;
  dist: number;
}

const roadAdjacency = new Map<BandungNodeId, GraphEdge[]>();
for (const seg of BANDUNG_ROAD_SEGMENTS) {
  let aList = roadAdjacency.get(seg.fromNodeId);
  if (!aList) {
    aList = [];
    roadAdjacency.set(seg.fromNodeId, aList);
  }
  aList.push({ to: seg.toNodeId, dist: seg.length });

  if (seg.oneWay) continue;
  let bList = roadAdjacency.get(seg.toNodeId);
  if (!bList) {
    bList = [];
    roadAdjacency.set(seg.toNodeId, bList);
  }
  bList.push({ to: seg.fromNodeId, dist: seg.length });
}

export interface RoadSegmentSnap {
  seg: (typeof BANDUNG_ROAD_SEGMENTS)[number];
  projX: number;
  projZ: number;
  t: number;
  distToSegment: number;
  distToFrom: number;
  distToTo: number;
}

/**
 * Projects an arbitrary world point `(x, z)` onto the nearest road centerline segment
 * in `BANDUNG_ROAD_SEGMENTS`, preferring active non-STUB streets so GPS routes never
 * backtrack to distant intersections or cut diagonally across city blocks.
 */
export function snapPointToRoadSegment(x: number, z: number): RoadSegmentSnap | null {
  let best: RoadSegmentSnap | null = null;
  let bestScore = Infinity;

  for (const chord of surfaceChords) {
    const seg = chord.source;
    const hit = pointToSegmentDistSq(x, z, chord.ax, chord.az, chord.bx, chord.bz);
    const distToSegment = Math.sqrt(hit.distSq);
    const stubPenalty = seg.category === 'STUB' && seg.roadId !== 'siliwangi' && seg.roadId !== 'ir-h-juanda-north-cap' ? 14 : 0;
    const score = distToSegment + stubPenalty;

    if (score < bestScore) {
      bestScore = score;
      const station = chord.start + hit.t * (chord.end - chord.start);
      best = {
        seg,
        projX: hit.cx,
        projZ: hit.cz,
        t: station / seg.length,
        distToSegment,
        distToFrom: station,
        distToTo: seg.length - station,
      };
    }
  }

  return best;
}

// West to east, via the L1 passage below the bridge, not over the classrooms.
const pascaGate = DAGO_LOTS.find(lot => lot.id === 'pascasarjana')!;
const gateOffset = (depth: number) => ({
  x: pascaGate.entrance.x - Math.sin(pascaGate.rotY) * depth,
  z: pascaGate.entrance.z - Math.cos(pascaGate.rotY) * depth,
});
const parkingJunction = { x: 18.7, z: kamdagStairs.z };
export const KAMDAG_PASSAGE: readonly BandungPoint2D[] = [
  { x: -32.8, z: 47.6 }, { x: -12, z: 47.6 }, { x: 2, z: 48.05 },
  { x: 14, z: kamdagStairs.z }, parkingJunction, { x: parkingJunction.x, z: kamdagParking.z },
  kamdagParking, kamdagTurn, kamdagExit,
  kamdagLanePoint(5), kamdagBend, kamdagLanePoint(15), kamdagLanePoint(30), kamdagStreetEdge, pascaGate.entrance,
];
const juandaGate = gateOffset(-11.95);
const duGate = { x: -41.5, z: 47.6 };
const passage = [duGate, ...KAMDAG_PASSAGE, juandaGate];

function isInsideKampusDagoCourtyard(x: number, z: number): boolean {
  if (x <= 46) return x >= -27 && z >= -15 && z <= 68;
  return onKamdagLane(x, z);
}

// The lab and blue stairs meet the main passage at the same junction.
function campusApproach(p: BandungPoint2D): BandungPoint2D[] {
  if (p.z >= parkingJunction.z || p.x > 21.2 || p.x < -27) return [];
  if (p.z >= 39.8) return p.x < 17.6 ? [] : [{ x: parkingJunction.x, z: p.z }, parkingJunction];
  const points: BandungPoint2D[] = [];
  if (p.z < 7.7) points.push({ x: -3.75, z: 6.8 }, { x: -3.75, z: 8.7 });
  if (p.z < 10.6) points.push({ x: -5.5, z: 8.9 }, { x: -5.5, z: 11.5 });
  if (p.x < 0 && p.z < 15.3) points.push({ x: -2, z: 15.3 });
  if (p.x < 0 && p.z < 21.7) points.push({ x: -2, z: 21.7 });
  if (p.z < 27.3) points.push({ x: 18.1, z: Math.max(21.7, p.z) });
  if (p.z < 38.5) points.push({ x: parkingJunction.x, z: 38.5 });
  return [...points, parkingJunction];
}

// Order endpoints along the complete path, including the cross aisle where X is constant.
function passageStation(p: BandungPoint2D): number {
  let best = Infinity, station = 0;
  for (let i = 1; i < passage.length; i++) {
    const a = passage[i - 1], b = passage[i];
    const hit = pointToSegmentDistSq(p.x, p.z, a.x, a.z, b.x, b.z);
    if (hit.distSq < best) {
      station = i - 1 + hit.t;
      best = hit.distSq;
    }
  }
  return station;
}

function passageBends(from: BandungPoint2D, to: BandungPoint2D): BandungPoint2D[] {
  const start = campusApproach(from);
  const end = campusApproach(to);
  if (start.length && end.length) {
    const low = Math.min(from.z, to.z), high = Math.max(from.z, to.z);
    const viaRamp = (from.z <= to.z ? start : end).filter(p => p.z > low && p.z < high);
    if (high > 39.8) viaRamp.push({ x: parkingJunction.x, z: high });
    return from.z <= to.z ? viaRamp : viaRamp.reverse();
  }
  const a = passageStation(start.at(-1) ?? from);
  const b = passageStation(end.at(-1) ?? to);
  const bends = passage.filter((_, i) => i > Math.min(a, b) && i < Math.max(a, b));
  return [...start, ...(b < a ? bends.reverse() : bends), ...end.reverse()];
}

/**
 * Computes a road-aligned shortest-path GPS polyline between `(startX, startZ)` and `(goalX, goalZ)`
 * across the entire Bandung Dago–Dipati Ukur road graph using segment-projected Dijkstra routing
 * (zero backwards backtracking to distant intersections or diagonal cuts across buildings).
 */
export function findShortestRoadRoute(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number
): BandungPoint2D[] {
  const start = { x: startX, z: startZ };
  const goal = { x: goalX, z: goalZ };
  const { x: roadX, z: gateZ } = duGate;
  const startInKampus = isInsideKampusDagoCourtyard(startX, startZ);
  const goalInKampus = isInsideKampusDagoCourtyard(goalX, goalZ);

  if (startInKampus && goalInKampus && Math.max(startX, goalX) >= 17.6 &&
      (Math.max(startZ, goalZ) > 40 || Math.max(startX, goalX) >= 46)) {
    return [start, ...passageBends(start, goal), goal];
  }
  if ((startInKampus && goalInKampus) || Math.hypot(goalX - startX, goalZ - startZ) < 14)
    return [start, goal];

  const gate = (startInKampus ? goalX : startX) > 46 ? juandaGate : duGate;

  // Fast direct corridor path when both endpoints are on existing straight Jl. Dipati Ukur
  const startOnStraightDu =
    !startInKampus && startX >= -95 && startX <= -15 && startZ >= -268 && startZ <= 82;
  const goalOnStraightDu =
    !goalInKampus && goalX >= -95 && goalX <= -15 && goalZ >= -268 && goalZ <= 82;

  if (startInKampus && goalOnStraightDu) {
    return [
      { x: startX, z: startZ },
      ...passageBends(start, duGate),
      { x: roadX, z: gateZ },
      { x: roadX, z: goalZ },
      { x: goalX, z: goalZ },
    ];
  }
  if (startOnStraightDu && goalInKampus) {
    return [
      { x: startX, z: startZ },
      { x: roadX, z: startZ },
      { x: roadX, z: gateZ },
      ...passageBends(duGate, goal),
      { x: goalX, z: goalZ },
    ];
  }
  if (startOnStraightDu && goalOnStraightDu) {
    return [
      { x: startX, z: startZ },
      { x: roadX, z: startZ },
      { x: roadX, z: goalZ },
      { x: goalX, z: goalZ },
    ];
  }

  // Full segment-projected Dijkstra shortest-path across the Bandung road graph
  const entryX = startInKampus ? gate.x : startX;
  const entryZ = startInKampus ? gate.z : startZ;
  const exitX = goalInKampus ? gate.x : goalX;
  const exitZ = goalInKampus ? gate.z : goalZ;

  const startSnap = snapPointToRoadSegment(entryX, entryZ);
  const goalSnap = snapPointToRoadSegment(exitX, exitZ);
  if (!startSnap || !goalSnap) {
    return [
      { x: startX, z: startZ },
      { x: goalX, z: goalZ },
    ];
  }

  const pts: BandungPoint2D[] = [{ x: startX, z: startZ }];
  if (startInKampus) {
    pts.push(...passageBends(start, gate), gate);
  }

  // Same road segment -> route directly along centerline with zero backtracking
  if (startSnap.seg === goalSnap.seg && (!startSnap.seg.oneWay || startSnap.t <= goalSnap.t)) {
    pts.push(
      { x: startSnap.projX, z: startSnap.projZ },
      { x: goalSnap.projX, z: goalSnap.projZ }
    );
  } else {
    const dist = new Map<BandungNodeId, number>();
    const prev = new Map<BandungNodeId, BandungNodeId | null>();
    const unvisited = new Set<BandungNodeId>(Object.keys(BANDUNG_NODES) as BandungNodeId[]);

    for (const id of unvisited) {
      dist.set(id, Infinity);
      prev.set(id, null);
    }

    // Seed BOTH endpoints of the starting road segment with exact along-segment distances
    const sFrom = startSnap.seg.fromNodeId;
    const sTo = startSnap.seg.toNodeId;
    if (!startSnap.seg.oneWay || startSnap.distToFrom < 1e-6) dist.set(sFrom, startSnap.distToFrom);
    dist.set(sTo, Math.min(dist.get(sTo) ?? Infinity, startSnap.distToTo));

    while (unvisited.size > 0) {
      let curr: BandungNodeId | null = null;
      let bestD = Infinity;
      for (const id of unvisited) {
        const d = dist.get(id) ?? Infinity;
        if (d < bestD) {
          bestD = d;
          curr = id;
        }
      }
      if (!curr || !Number.isFinite(bestD)) break;
      unvisited.delete(curr);

      const edges = roadAdjacency.get(curr);
      if (!edges) continue;
      for (let i = 0; i < edges.length; i += 1) {
        const edge = edges[i];
        if (!unvisited.has(edge.to)) continue;
        const alt = bestD + edge.dist;
        if (alt < (dist.get(edge.to) ?? Infinity)) {
          dist.set(edge.to, alt);
          prev.set(edge.to, curr);
        }
      }
    }

    // Pick whichever endpoint of the destination segment minimizes total road distance
    const gFrom = goalSnap.seg.fromNodeId;
    const gTo = goalSnap.seg.toNodeId;
    const costViaFrom = (dist.get(gFrom) ?? Infinity) + goalSnap.distToFrom;
    const costViaTo = !goalSnap.seg.oneWay || goalSnap.distToTo < 1e-6
      ? (dist.get(gTo) ?? Infinity) + goalSnap.distToTo : Infinity;
    const bestGoalNode = costViaFrom <= costViaTo ? gFrom : gTo;

    const nodePath: BandungNodeId[] = [];
    let trace: BandungNodeId | null = bestGoalNode;
    while (trace) {
      nodePath.push(trace);
      trace = prev.get(trace) ?? null;
    }
    nodePath.reverse();

    pts.push({ x: startSnap.projX, z: startSnap.projZ });
    for (let i = 0; i < nodePath.length; i += 1) {
      const n = BANDUNG_NODES[nodePath[i]];
      pts.push({ x: n.x, z: n.z });
    }
    pts.push({ x: goalSnap.projX, z: goalSnap.projZ });
  }

  if (goalInKampus) {
    pts.push(gate, ...passageBends(gate, goal));
  }
  pts.push({ x: goalX, z: goalZ });

  // Deduplicate consecutive near-identical points while preserving exact start & goal
  const clean: BandungPoint2D[] = [pts[0]];
  for (let i = 1; i < pts.length; i += 1) {
    const prevPt = clean[clean.length - 1];
    const isLast = i === pts.length - 1;
    if (isLast) {
      if (Math.hypot(pts[i].x - prevPt.x, pts[i].z - prevPt.z) < 0.15 && clean.length > 1) {
        clean[clean.length - 1] = pts[i];
      } else {
        clean.push(pts[i]);
      }
    } else if (Math.hypot(pts[i].x - prevPt.x, pts[i].z - prevPt.z) > 0.5) {
      clean.push(pts[i]);
    }
  }
  return clean;
}

/**
 * Smooths interior intersection vertices of a GPS route polyline with quadratic Bezier
 * corner fillets so turns curve naturally inside road junctions like GTA V's purple GPS ribbon.
 */
export function roundGpsRouteCorners(
  pts: readonly BandungPoint2D[],
  cornerRadius = 6.5
): BandungPoint2D[] {
  if (pts.length <= 2) return pts.slice();

  const out: BandungPoint2D[] = [{ x: pts[0].x, z: pts[0].z }];
  const steps = 4;

  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const v1x = prev.x - curr.x;
    const v1z = prev.z - curr.z;
    const v2x = next.x - curr.x;
    const v2z = next.z - curr.z;
    const len1 = Math.hypot(v1x, v1z);
    const len2 = Math.hypot(v2x, v2z);

    if (len1 < 1.2 || len2 < 1.2) {
      out.push({ x: curr.x, z: curr.z });
      continue;
    }

    const u1x = v1x / len1;
    const u1z = v1z / len1;
    const u2x = v2x / len2;
    const u2z = v2z / len2;
    const cosAngle = -(u1x * u2x + u1z * u2z);

    // Nearly straight joint -> no rounding needed
    if (cosAngle > 0.96) {
      out.push({ x: curr.x, z: curr.z });
      continue;
    }

    const r = Math.min(cornerRadius, len1 * 0.38, len2 * 0.38);
    const pStartX = curr.x + u1x * r;
    const pStartZ = curr.z + u1z * r;
    const pEndX = curr.x + u2x * r;
    const pEndZ = curr.z + u2z * r;

    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const mt = 1 - t;
      out.push({
        x: mt * mt * pStartX + 2 * mt * t * curr.x + t * t * pEndX,
        z: mt * mt * pStartZ + 2 * mt * t * curr.z + t * t * pEndZ,
      });
    }
  }

  out.push({ x: pts[pts.length - 1].x, z: pts[pts.length - 1].z });
  return out;
}

/**
 * Computes the exact road-following length (in meters) along a GPS polyline.
 */
export function computeRouteLengthMeters(pts: readonly BandungPoint2D[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }
  return total;
}

export type GpsTurnDirection =
  | 'STRAIGHT'
  | 'SLIGHT_LEFT'
  | 'LEFT'
  | 'SLIGHT_RIGHT'
  | 'RIGHT'
  | 'UTURN';

/**
 * Computes the upcoming GTA V turn-by-turn arrow direction along a GPS polyline
 * given the player's current heading yaw (`forward = (-sin(yaw), -cos(yaw))`).
 */
export function computeGpsTurnDirection(
  pts: readonly BandungPoint2D[],
  playerYaw: number
): GpsTurnDirection {
  if (pts.length < 2) return 'STRAIGHT';

  const fwdX = -Math.sin(playerYaw);
  const fwdZ = -Math.cos(playerYaw);

  // Determine initial route tangent over the first >= 4m segment
  let startSegIdx = 0;
  let dir0x = 0;
  let dir0z = 0;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const dx = pts[i + 1].x - pts[i].x;
    const dz = pts[i + 1].z - pts[i].z;
    const len = Math.hypot(dx, dz);
    if (len >= 1.5) {
      dir0x = dx / len;
      dir0z = dz / len;
      startSegIdx = i;
      break;
    }
  }
  if (dir0x === 0 && dir0z === 0) return 'STRAIGHT';

  // If player is facing strongly opposite the GPS route direction -> U-turn
  const alignDot = fwdX * dir0x + fwdZ * dir0z;
  if (alignDot < -0.64) {
    return 'UTURN';
  }

  // Scan up to 55m ahead for the first significant road turn (> 24 deg)
  let scanned = 0;
  let prevDx = dir0x;
  let prevDz = dir0z;

  for (let i = startSegIdx; i < pts.length - 1 && scanned < 55; i += 1) {
    const dx = pts[i + 1].x - pts[i].x;
    const dz = pts[i + 1].z - pts[i].z;
    const len = Math.hypot(dx, dz);
    if (len < 1.2) continue;

    const nx = dx / len;
    const nz = dz / len;
    if (i > startSegIdx) {
      const dot = Math.max(-1, Math.min(1, prevDx * nx + prevDz * nz));
      const angleDeg = (Math.acos(dot) * 180) / Math.PI;
      if (angleDeg >= 24) {
        // In Three.js XZ (North = -Z, East = +X): forward (0,-1) -> left (-1,0) gives cross = -1
        const cross = prevDx * nz - prevDz * nx;
        if (cross < 0) {
          return angleDeg >= 52 ? 'LEFT' : 'SLIGHT_LEFT';
        }
        return angleDeg >= 52 ? 'RIGHT' : 'SLIGHT_RIGHT';
      }
    }
    prevDx = nx;
    prevDz = nz;
    scanned += len;
  }

  return 'STRAIGHT';
}
