import {
  OSM_DU_ANCHOR_NODE_IDS,
  OSM_DU_BUILDING_ROWS,
  OSM_DU_INTERVAL_REAL_M,
  OSM_DU_KIND_CODES,
} from './bandungOsmDipatiUkurData';
import { AKHBAR_GADAI_COLLIDERS } from './akhbarToGadaiLayout';
import { MONJU_COLLIDER_SQUARES, MONJU_PLAN, monjuLocalGroundOffset } from './monjuLayout';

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
  | 'UNPAD_INNER_E';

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

  // North Simpang Dago curve (clears Kampus Dago back wall x=45.2, z=66 by >6.9m beyond sidewalk!)
  DU_CURVE_N1: makeNode('DU_CURVE_N1', { x: -25.0, z: 104.0 }),
  DU_CURVE_N2: makeNode('DU_CURVE_N2', { x: 2.0, z: 119.0 }),
  SIMPANG_DAGO: makeNode('SIMPANG_DAGO', { x: 42.0, z: 126.0 }, 'Simpang Dago'),
  TUBAGUS_ISMAIL_END: makeNode('TUBAGUS_ISMAIL_END', { x: -118.0, z: 172.0 }),
  JUANDA_NORTH_END: makeNode('JUANDA_NORTH_END', { x: 31.0, z: 166.0 }),

  // West Artery: Jl. Ir. H. Juanda (Dago)
  JUANDA_KAMPUS: makeNode('JUANDA_KAMPUS', { x: 84.0, z: -4.0 }),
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
  SEKELOA_END: makeNode('SEKELOA_END', { x: -155.25, z: -488.34 }),
  DU_MID_CURVE: makeNode('DU_MID_CURVE', pxToGame(298, 404)),
  DU_BEBEK_ALI: makeNode('DU_BEBEK_ALI', pxToGame(324, 464), 'Bebek Ali Borme'),
  DU_UNPAD_NE: makeNode('DU_UNPAD_NE', pxToGame(356, 515)),
  DU_UNPAD_SE: makeNode('DU_UNPAD_SE', pxToGame(358, 594)),
  DU_HASANUDIN: makeNode('DU_HASANUDIN', pxToGame(314, 650)),
  DU_SINGA: makeNode('DU_SINGA', pxToGame(274, 710)),
  SINGA_END: makeNode('SINGA_END', pxToGame(318, 740)),
  DU_WASID_N: makeNode('DU_WASID_N', pxToGame(252, 740)),
  H_WASID_END: makeNode('H_WASID_END', pxToGame(276, 796)),
  DU_KYAI_LUHUR: makeNode('DU_KYAI_LUHUR', pxToGame(216, 774)),
  DU_H_WASID: makeNode('DU_H_WASID', pxToGame(196, 792)),
  PENATA_YUDHA_END: makeNode('PENATA_YUDHA_END', pxToGame(230, 860)),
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
  UNPAD_INNER_N: makeNode('UNPAD_INNER_N', pxToGame(178, 520)),
  UNPAD_INNER_E: makeNode('UNPAD_INNER_E', pxToGame(230, 520)),
};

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
    width: 14.0,
    sidewalkWidth: 2.3,
    dividerStyle: 'DOUBLE_YELLOW',
    nodeIds: ['SIMPANG_DAGO', 'JUANDA_NORTH_END'],
    closedEndNodeId: 'JUANDA_NORTH_END',
  },
  {
    id: 'tubagus-ismail-east',
    name: 'JL. TUBAGUS ISMAIL',
    shortName: 'Jl. Tubagus Ismail',
    category: 'STUB',
    width: 10.6,
    sidewalkWidth: 1.9,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['SIMPANG_DAGO', 'TUBAGUS_ISMAIL_END'],
    closedEndNodeId: 'TUBAGUS_ISMAIL_END',
  },
  {
    id: 'ir-h-juanda',
    name: 'JL. IR. H. JUANDA (DAGO)',
    shortName: 'Jl. Ir. H. Juanda',
    category: 'ARTERIAL',
    width: 14.0,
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
    width: 14.0,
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
    name: 'JL. DAYANG SUMBI',
    shortName: 'Jl. Dayang Sumbi',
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
    nodeIds: ['JUANDA_TU', 'RP_TEUKU_UMAR', 'TU_MID_W', 'TU_ANGKASA', 'DU_BEBEK_ALI'],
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
    id: 'unpad-west-link',
    name: 'JL. UNPAD BARAT',
    shortName: 'Akses UNPAD',
    category: 'LOCAL',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['MULTATULI_ANGKASA', 'TU_MID_W', 'UNPAD_INNER_N', 'HASAN_MID'],
  },
  {
    id: 'unpad-inner-link',
    name: 'JL. KAMPUS UNPAD',
    shortName: 'Kampus UNPAD',
    category: 'LOCAL',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['TU_ANGKASA', 'UNPAD_INNER_E', 'HASAN_UNPAD'],
  },
  {
    id: 'unpad-cross',
    name: 'JL. KAMPUS UNPAD',
    shortName: 'Kampus UNPAD',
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
  {
    id: 'dipati-selatan-cross',
    name: 'JL. DIPATI UKUR DALAM',
    shortName: 'Jl. Dipati Ukur Dalam',
    category: 'LOCAL',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['JUANDA_SEL_MID', 'KYAI_GEDE_MID', 'PAGER_GUNUNG_MID', 'KYAI_LUHUR_MID'],
  },
  // Closed outer-edge stubs (bounded with Bandung roadblock barriers)
  {
    id: 'sekeloa-stub',
    name: 'JL. SEKELOA',
    shortName: 'Jl. Sekeloa',
    category: 'STUB',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['DU_SEKELOA', 'SEKELOA_END'],
    closedEndNodeId: 'SEKELOA_END',
  },
  {
    id: 'singa-perbangsa-stub',
    name: 'JL. SINGA PERBANGSA',
    shortName: 'Jl. Singa Perbangsa',
    category: 'STUB',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['DU_SINGA', 'SINGA_END'],
    closedEndNodeId: 'SINGA_END',
  },
  {
    id: 'h-wasid-stub',
    name: 'JL. H. WASID',
    shortName: 'Jl. H. Wasid',
    category: 'STUB',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['DU_WASID_N', 'H_WASID_END'],
    closedEndNodeId: 'H_WASID_END',
  },
  {
    id: 'penata-yudha-stub',
    name: 'JL. PENATA YUDHA',
    shortName: 'Jl. Penata Yudha',
    category: 'STUB',
    width: 8.4,
    sidewalkWidth: 1.6,
    dividerStyle: 'DASHED_WHITE',
    nodeIds: ['DU_H_WASID', 'PENATA_YUDHA_END'],
    closedEndNodeId: 'PENATA_YUDHA_END',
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

export const BANDUNG_LANDMARKS: readonly BandungLandmarkSpec[] = [
  {
    id: 'simpang-dago',
    x: BANDUNG_NODES.SIMPANG_DAGO.x,
    z: BANDUNG_NODES.SIMPANG_DAGO.z,
    label: 'SD',
    title: 'Simpang Dago',
    subtitle: 'Persimpangan Jl. Ir. H. Juanda & Jl. Dipati Ukur Utara',
    category: 'LAYANAN',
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
    x: -75.5,
    z: -498.5,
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
    ...pxToGame(74, 602),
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
    title: 'Simpang Dipati Ukur Selatan',
    subtitle: 'Pertemuan Jl. Dipati Ukur & Jl. Ir. H. Juanda Selatan',
    category: 'LAYANAN',
  },
];

// ============================================================================
// FLATTENED ROAD SEGMENTS + SPATIAL HASH GRID (O(1) QUERIES)
// ============================================================================
export interface BandungRoadSegment {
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
      segs.push({
        roadId: road.id,
        roadName: road.name,
        category: road.category,
        width: road.width,
        halfWidth: road.width * 0.5,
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

const roadSegmentsByCell = new Map<string, BandungRoadSegment[]>();
for (const seg of BANDUNG_ROAD_SEGMENTS) {
  const pad = seg.halfWidth + seg.sidewalkWidth + 4.0;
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
  const cx = Math.floor(x / SPATIAL_CELL);
  const cz = Math.floor(z / SPATIAL_CELL);
  const list = roadSegmentsByCell.get(spatialKey(cx, cz));
  if (!list || list.length === 0) {
    return { onRoad: false, onSidewalk: false, roadId: null, roadName: null, distToCenter: Infinity };
  }

  let onRoad = false;
  let onSidewalk = false;
  let bestDist = Infinity;
  let bestRoadId: string | null = null;
  let bestRoadName: string | null = null;

  for (let i = 0; i < list.length; i += 1) {
    const seg = list[i];
    const hit = pointToSegmentDistSq(x, z, seg.ax, seg.az, seg.bx, seg.bz);
    const dist = Math.sqrt(hit.distSq);
    if (dist <= seg.halfWidth + 0.15) {
      onRoad = true;
    } else if (dist <= seg.halfWidth + seg.sidewalkWidth + 0.15) {
      onSidewalk = true;
    }
    if (dist < bestDist) {
      bestDist = dist;
      bestRoadId = seg.roadId;
      bestRoadName = seg.roadName;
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
  /** 'OSM' = real footprint (position, size, orientation) from OpenStreetMap; undefined = procedural filler */
  source?: 'OSM';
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

export function isPointInsideUnpadCompound(x: number, z: number): boolean {
  const { mx, mz } = worldToNorthUpMap(x, z);
  const px = ANCHOR_UNIKOM_PX + mx / BANDUNG_MAP_SCALE_M_PER_PX;
  const py = ANCHOR_UNIKOM_PY + mz / BANDUNG_MAP_SCALE_M_PER_PX;
  if (py < UNPAD_COMPOUND_BOUNDS_PX.minPy || py > UNPAD_COMPOUND_BOUNDS_PX.maxPy) {
    return false;
  }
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
    mk('unpad-north-parking', 'PARKING', 302, 496, 50, 38),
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
 * along DU_BETUAH_S -> DU_MULTATULI (Classic White Villa -> Black Gable -> Yamaha -> NO PORK LARD -> Brother Chang 73).
 */
export function isPointInsideYamahaOppositeStrip(x: number, z: number): boolean {
  if (z > -276.0 || z < -354.0) return false;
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
  return along >= -5.0 && along <= 70.5 && lat >= -38.0 && lat <= -8.0;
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
  if (x < -44.0 || x > 42.0 || z < 60.0 || z > 128.0) return false;
  const segs: ReadonlyArray<{
    a: BandungRoadNode;
    b: BandungRoadNode;
    minAlong: number;
    maxAlong: number;
  }> = [
    { a: BANDUNG_NODES.DU_KAMPUS_N, b: BANDUNG_NODES.DU_CURVE_N1, minAlong: 0.0, maxAlong: 25.5 },
    { a: BANDUNG_NODES.DU_CURVE_N1, b: BANDUNG_NODES.DU_CURVE_N2, minAlong: -1.0, maxAlong: 32.0 },
    { a: BANDUNG_NODES.DU_CURVE_N2, b: BANDUNG_NODES.SIMPANG_DAGO, minAlong: -1.0, maxAlong: 31.5 },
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
  if (x < -72.0 || x > 40.0 || z < 84.0 || z > 162.0) return false;
  const segs: ReadonlyArray<{
    a: BandungRoadNode;
    b: BandungRoadNode;
    minAlong: number;
    maxAlong: number;
  }> = [
    { a: BANDUNG_NODES.SIMPANG_DAGO, b: BANDUNG_NODES.DU_CURVE_N2, minAlong: 8.5, maxAlong: 41.5 },
    { a: BANDUNG_NODES.DU_CURVE_N2, b: BANDUNG_NODES.DU_CURVE_N1, minAlong: -1.0, maxAlong: 32.0 },
    { a: BANDUNG_NODES.DU_CURVE_N1, b: BANDUNG_NODES.DU_KAMPUS_N, minAlong: -1.0, maxAlong: 24.5 },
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

/**
 * True when `(x, z)` lies inside any of the 4 iconic 1:1 Simpang Dago intersection
 * landmark quadrants built by `SimpangDagoIntersectionBuilder`:
 * 1. East/NE Quadrant: 16-story Dago Suites tower, McDonald's Simpang Dago + Golden Arches pylon,
 *    NE corner LED Videotron, and RASA GARPIT vertical billboard (`x: 44..90, z: 119..160`).
 * 2. SE Quadrant: 2-story glass TOMORO COFFEE corner pavilion & shade trees (`x: 56..78, z: 87..118`).
 * 3. SW Corner: LED Videotron + `Belok Kiri Langsung` sign (`x: 32.5..38.5, z: 111.5..117.5`).
 * 4. NW Corner: BAIC billboard + 2-story Jl. Dago North ruko (`x: 13.5..29.5, z: 137.5..163.0`).
 */
export function isPointInsideSimpangDagoHub(x: number, z: number): boolean {
  // 1. East/NE Quadrant (Dago Suites + McDonald's + Pylon + NE Videotron + RASA GARPIT)
  if (x >= 44.0 && x <= 90.0 && z >= 119.0 && z <= 160.0) return true;
  // 2. SE Quadrant (TOMORO COFFEE glass pavilion + shade trees)
  if (x >= 56.0 && x <= 78.0 && z >= 87.0 && z <= 118.0) return true;
  // 3. SW Corner (LED Videotron beside Lintas Shuttle)
  if (x >= 32.5 && x <= 38.5 && z >= 111.5 && z <= 117.5) return true;
  // 4. NW Corner (BAIC billboard + Jl. Dago North 2-story ruko)
  if (x >= 13.5 && x <= 29.5 && z >= 137.5 && z <= 163.0) return true;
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

// Existing detailed UNIKOM / Kampus Dago / Dipati Ukur exclusion box (ZERO dummy buildings here!)
const EXISTING_ZONE_MIN_X = -104;
const EXISTING_ZONE_MAX_X = 52;
const EXISTING_ZONE_MIN_Z = -284;
const EXISTING_ZONE_MAX_Z = 88;

function isPointInsideExistingDetailedZone(x: number, z: number): boolean {
  return (
    x >= EXISTING_ZONE_MIN_X &&
    x <= EXISTING_ZONE_MAX_X &&
    z >= EXISTING_ZONE_MIN_Z &&
    z <= EXISTING_ZONE_MAX_Z
  );
}

/** True when `(x, z)` lies inside any 1:1 detailed strip or satellite compound where dummy blocks must not intrude. */
/**
 * True when `(x, z)` lies inside any 1:1 reconstructed Jl. Ir. H. Juanda (Jl. Dago) landmark footprint
 * (Indomaret Fresh before Gapura, SPBU Pertamina Dago, Wijaya Toyota Dago Showroom, Flyover Pasupati piers)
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
  // Indomaret Fresh before Gapura (Seg 0 West)
  if (checkSegBox('SIMPANG_DAGO', 'JUANDA_KAMPUS', 38.0, 56.0, 8.0, 26.0)) return true;
  // SPBU Pertamina Dago (Seg 2 West)
  {
    const a = BANDUNG_NODES.JUANDA_RP;
    const b = BANDUNG_NODES.JUANDA_MULTATULI;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const spbuS = len * 0.55;
    if (checkSegBox('JUANDA_RP', 'JUANDA_MULTATULI', spbuS - 13.0, spbuS + 13.0, 7.5, 27.0)) return true;
  }
  // Wijaya Toyota Dago Showroom (Seg 3 West)
  {
    const a = BANDUNG_NODES.JUANDA_MULTATULI;
    const b = BANDUNG_NODES.JUANDA_TU;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const toyS = len * 0.48;
    if (checkSegBox('JUANDA_MULTATULI', 'JUANDA_TU', toyS - 14.0, toyS + 14.0, 7.5, 29.0)) return true;
  }
  // Flyover Pasupati bridge deck & pier clearance zone over SIMPANG_DU_SEL
  const sdSel = BANDUNG_NODES.SIMPANG_DU_SEL;
  if (Math.abs(z - sdSel.z) <= 13.0 && Math.abs(x - sdSel.x) <= 68.0) return true;
  return false;
}

function isPointInsideExcludedDetailZone(x: number, z: number): boolean {
  return (
    isPointInsideExistingDetailedZone(x, z) ||
    isPointInsideBorromeusCompound(x, z) ||
    isPointInsideUnpadCompound(x, z) ||
    isPointInsideMonjuCompound(x, z) ||
    isPointInsideMonjuOuterPerimeterStrip(x, z) ||
    isPointInsideAkhbarToIthbStrip(x, z) ||
    isPointInsideYamahaOppositeStrip(x, z) ||
    isPointInsideIthbToMakaroniStrip(x, z) ||
    isPointInsideNeoHotelStrip(x, z) ||
    isPointInsideNeoToSekeloaStrip(x, z) ||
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
        const minClear = seg.halfWidth + seg.sidewalkWidth + extraMargin;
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

  // RS Santo Borromeus — 1:1 Google Maps Satellite Floorplan Blockout (10 wings/pavilions)
  const bormeRotY = -BANDUNG_DIPATI_ANGLE_RAD;
  const mkBorme = (
    id: string,
    px: number,
    py: number,
    width: number,
    depth: number,
    height: number,
    roofStyle: 'HIPPED' | 'FLAT',
    colorHex: number,
    roofHex: number,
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
      rotY: bormeRotY,
      colorHex,
      roofHex,
      kind: 'HOSPITAL',
      roofStyle,
      ...(label ? { label } : {}),
    };
  };
  const bormeBuildings: readonly BandungDummyBuilding[] = [
    // 1. NE Glazed Skylight Atrium & North Entry Pavilion
    mkBorme('borromeus-north-atrium', 78, 555, 24, 10, 9.5, 'FLAT', 0xeef2f6, 0x94a3b8),
    // 2. Gedung Yosef / Maria Modern North Tower (flat concrete deck + twin recessed terracotta roofs)
    mkBorme('borromeus-yosef-tower', 74, 569, 72, 22, 22.0, 'FLAT', 0xf1f5f9, 0x64748b),
    // 3. SW Terracotta Annex Pavilion tucked under North Tower
    mkBorme('borromeus-nw-pavilion', 56, 581, 14, 11, 8.5, 'HIPPED', 0xebe6dc, 0x7c3a2d),
    // 4. Borromeus Children Medical Center (wide mid-west maroon-brown hipped wing)
    mkBorme(
      'borromeus-children-center',
      59,
      593,
      48,
      19,
      14.5,
      'HIPPED',
      0xf1f5f9,
      0x5c342e,
      'BORROMEUS CHILDREN MEDICAL CENTER'
    ),
    // 5. Central Elevator / Skybridge Connector Core
    mkBorme('borromeus-central-connector', 77, 592, 8, 15, 16.0, 'FLAT', 0xe2e8f0, 0x64748b),
    // 6. Mid-East Heritage Wing (Gedung Carolus)
    mkBorme('borromeus-mid-east-wing', 89, 594, 24, 18, 12.5, 'HIPPED', 0xece8e0, 0x5c342e),
    // 7. Saint Borromeus Hospital Central Core (Gedung Lukas)
    mkBorme('borromeus-central-hospital', 67, 609, 38, 18, 16.5, 'HIPPED', 0xf1f5f9, 0x5c342e),
    // 8. East Chapel & Nursing Wing
    mkBorme('borromeus-chapel-east', 91, 609, 21, 13, 10.5, 'HIPPED', 0xeee9df, 0x6b3a30),
    // 9. Iconic Heritage Main South Building facing Jl. Hasanudin (maroon hipped roof + 3 rooftop lightwells)
    mkBorme(
      'borromeus-main-heritage-south',
      71,
      628,
      76,
      23,
      14.0,
      'HIPPED',
      0xf4f1ea,
      0x5c342e,
      'RS SANTO BORROMEUS'
    ),
    // 10. SW Corner Pos Satpam / Gatehouse near Jl. Juanda x Jl. Hasanudin
    mkBorme('borromeus-sw-gatehouse', 39, 640, 11, 7, 4.6, 'FLAT', 0xe5e7eb, 0x64748b),
  ];
  for (const b of bormeBuildings) {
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
      const pts = getFootprintSamplePoints(cx, cz, perp, along, rotY);
      let ok = true;
      for (let p = 0; p < pts.length && ok; p += 1) {
        if (isPointInsideExcludedDetailZone(pts[p][0], pts[p][1])) ok = false;
        else if (!isPointClearOfAllRoads(pts[p][0], pts[p][1], 0.7)) ok = false;
      }
      if (!ok) continue;
      // Reject overlaps with landmarks / already placed real buildings (neighbours may touch, never interpenetrate)
      const myMin = Math.min(perp, along);
      for (let o = 0; o < out.length && ok; o += 1) {
        const other = out[o];
        const lim = (myMin + Math.min(other.width, other.depth)) * 0.45;
        const dx = cx - other.cx;
        const dz = cz - other.cz;
        if (dx * dx + dz * dz < lim * lim) ok = false;
      }
      if (!ok) continue;
      const kind = OSM_DU_KIND_CODES[kindCode] ?? 'RUKO';
      out.push({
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
      });
    }
  }

  // 3. Procedural filler blocks along every non-existing road (both sides), only where no real footprint exists
  for (const seg of BANDUNG_ROAD_SEGMENTS) {
    if (seg.isExistingDetailed) continue;
    const step = seg.category === 'ARTERIAL' ? 24 : 21;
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
        if (!isFootprintValid(cx, cz, w, d, rotY, out, 1.8)) continue;

        const colorHex = DUMMY_WALL_PALETTE[Math.floor(rng() * DUMMY_WALL_PALETTE.length)];
        const roofHex = DUMMY_ROOF_PALETTE[Math.floor(rng() * DUMMY_ROOF_PALETTE.length)];
        out.push({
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
        });
      }
    }
  }

  return out;
})();

// ============================================================================
// COLLIDERS (ROADBLOCKS + CONSERVATIVE BUILDING AABBs) + SPATIAL HASH
// ============================================================================
export const BANDUNG_CITY_COLLIDERS: readonly BandungAabb2D[] = (() => {
  const cols: BandungAabb2D[] = [];

  // 1. All 6 closed outer map roadblock barriers
  for (const rb of BANDUNG_ROADBLOCKS) {
    for (const c of rb.colliders) {
      cols.push(c);
    }
  }

  // 2. Conservative inscribed AABBs for every dummy building (tiled along long axis for elongated wings, verified strictly clear of all roads!)
  for (const b of BANDUNG_DUMMY_BUILDINGS) {
    const shortDim = Math.min(b.width, b.depth);
    const longDim = Math.max(b.width, b.depth);
    const halfInscribed = Math.max(2.0, shortDim * 0.44);
    const aspect = shortDim > 0.1 ? longDim / shortDim : 1;
    const tileCount = aspect >= 1.6 ? Math.min(5, Math.max(2, Math.round(aspect))) : 1;
    const cos = Math.cos(b.rotY);
    const sin = Math.sin(b.rotY);
    const alongWidth = b.width >= b.depth;
    const span = Math.max(0, longDim - shortDim);

    for (let ti = 0; ti < tileCount; ti += 1) {
      const frac = tileCount === 1 ? 0 : ti / (tileCount - 1) - 0.5;
      const offsetLocal = frac * span;
      const lx = alongWidth ? offsetLocal : 0;
      const lz = alongWidth ? 0 : offsetLocal;
      const tcx = b.cx + lx * cos + lz * sin;
      const tcz = b.cz - lx * sin + lz * cos;

      const minX = tcx - halfInscribed;
      const maxX = tcx + halfInscribed;
      const minZ = tcz - halfInscribed;
      const maxZ = tcz + halfInscribed;
      const corners: Array<[number, number]> = [
        [minX, minZ],
        [maxX, minZ],
        [maxX, maxZ],
        [minX, maxZ],
        [tcx, tcz],
      ];
      let safe = true;
      for (const [px, pz] of corners) {
        if (isPointInsideExistingDetailedZone(px, pz) || !isPointClearOfAllRoads(px, pz, 0.6)) {
          safe = false;
          break;
        }
      }
      if (safe) {
        cols.push({
          id: tileCount === 1 ? `col-${b.id}` : `col-${b.id}-${ti}`,
          minX,
          maxX,
          minZ,
          maxZ,
        });
      }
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

    // Ruko row (Toko Plastik/OXVA -> Toko Setia -> Warteg DU -> Martabak Mertua -> Warung Disny -> Pecenongan 78)
    for (let i = 0; i < 4; i += 1) {
      const along = 4.5 + i * 9.0;
      const lat = 15.6;
      const cx = a.x + dirX * along + leftX * lat;
      const cz = a.z + dirZ * along + leftZ * lat;
      pushSafeAabb(`col-akhbar-ithb-ruko-${i}`, cx - 4.0, cx + 4.0, cz - 4.2, cz + 4.2);
    }

    // ITHB Neoclassical Main Building & Kampus Harapan Bangsa Green-Glass Tower (behind diamond forecourt!)
    for (let i = 0; i < 6; i += 1) {
      const along = 40.5 + i * 8.6;
      const lat = 20.6;
      const cx = a.x + dirX * along + leftX * lat;
      const cz = a.z + dirZ * along + leftZ * lat;
      pushSafeAabb(`col-akhbar-ithb-campus-${i}`, cx - 4.4, cx + 4.4, cz - 4.2, cz + 4.2);
    }
    // ITHB Pos Security guard booth (strictly North of basement semicircular arch at along = 66.95)
    {
      const cx = a.x + dirX * 62.45 + leftX * 10.6;
      const cz = a.z + dirZ * 62.45 + leftZ * 10.6;
      pushSafeAabb('col-ithb-pos-security', cx - 1.15, cx + 1.15, cz - 1.15, cz + 1.15);
    }

    // 4B. East-side Yamaha Sentra Anugrah Motor, Classic White Villa & Pos Satpam directly across from Martabak Mertua
    //     (-left = East; leaves conblock forecourt apron lat in [-8.6, -14.2] & Red Car driveway walkable/drivable!)
    for (const [i, along] of [-0.8, 5.2].entries()) {
      const eastDist = 18.8;
      const cx = a.x + dirX * along - leftX * eastDist;
      const cz = a.z + dirZ * along - leftZ * eastDist;
      pushSafeAabb(`col-yamaha-du-villa-${i}`, cx - 4.6, cx + 4.6, cz - 3.6, cz + 3.6);
    }
    for (const [i, along] of [16.5, 23.7, 30.8].entries()) {
      const eastDist = 19.6;
      const cx = a.x + dirX * along - leftX * eastDist;
      const cz = a.z + dirZ * along - leftZ * eastDist;
      pushSafeAabb(`col-yamaha-du-showroom-${i}`, cx - 4.8, cx + 4.8, cz - 3.6, cz + 3.6);
    }
    for (const [idx, pickupAlong] of [24.2, 26.7].entries()) {
      const eastDist = 11.4;
      const cx = a.x + dirX * pickupAlong - leftX * eastDist;
      const cz = a.z + dirZ * pickupAlong - leftZ * eastDist;
      pushSafeAabb(`col-yamaha-du-pickup-${idx}`, cx - 1.4, cx + 1.4, cz - 0.72, cz + 0.72);
    }
    {
      const cx = a.x + dirX * 38.1 - leftX * 10.65;
      const cz = a.z + dirZ * 38.1 - leftZ * 10.65;
      pushSafeAabb('col-yamaha-du-pos-satpam', cx - 1.25, cx + 1.25, cz - 1.65, cz + 1.65);
    }

    // 4C. East-side Brother Chang (Jl. Dipati Ukur 73) & South garden house directly across from ITHB
    for (const [i, along] of [46.7, 53.9].entries()) {
      const eastDist = 20.5;
      const cx = a.x + dirX * along - leftX * eastDist;
      const cz = a.z + dirZ * along - leftZ * eastDist;
      pushSafeAabb(`col-brother-chang-main-${i}`, cx - 4.8, cx + 4.8, cz - 3.6, cz + 3.6);
    }
    for (const [i, along] of [48.2, 55.0].entries()) {
      const eastDist = 9.85;
      const cx = a.x + dirX * along - leftX * eastDist;
      const cz = a.z + dirZ * along - leftZ * eastDist;
      pushSafeAabb(`col-brother-chang-hedge-${i}`, cx - 0.35, cx + 0.35, cz - 3.2, cz + 3.2);
    }
    {
      const cx = a.x + dirX * 64.2 - leftX * 20.2;
      const cz = a.z + dirZ * 64.2 - leftZ * 20.2;
      pushSafeAabb('col-brother-chang-south-house', cx - 4.8, cx + 4.8, cz - 4.2, cz + 4.2);
    }
    // Fore Coffee Dipati Ukur street monolith sign & Brother Chang exit divider stone pillar/hedge
    {
      const cx = a.x + dirX * 66.15 - leftX * 9.8;
      const cz = a.z + dirZ * 66.15 - leftZ * 9.8;
      pushSafeAabb('col-fore-coffee-monolith', cx - 0.38, cx + 0.38, cz - 1.5, cz + 1.5);
    }
    for (const [idx, eastDist] of [10.4, 12.6, 14.8].entries()) {
      const cx = a.x + dirX * 60.55 - leftX * eastDist;
      const cz = a.z + dirZ * 60.55 - leftZ * eastDist;
      pushSafeAabb(`col-fore-coffee-divider-${idx}`, cx - 0.9, cx + 0.9, cz - 0.45, cz + 0.45);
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
    for (let i = 0; i < 6; i += 1) {
      const along = 1.5 + i * 10.2;
      const lat = 17.5;
      const cx = m.x + mDirX * along + mLeftX * lat;
      const cz = m.z + mDirZ * along + mLeftZ * lat;
      pushSafeAabb(`col-ithb-makaroni-${i}`, cx - 4.4, cx + 4.4, cz - 4.4, cz + 4.4);
    }

    // 5B. Indomaret 80A Roadside Pole Sign & Overhead Gantry Columns + Jl. Multatuli East Corners
    //     (North hedge, Elif billboard, 1:1 Sambal Ndower, 1:1 coffee bawa, Susu Murni pickup, Tambal Ban cart)
    {
      const pushMultatuliLocal = (id: string, localX: number, localZ: number, halfSize: number) => {
        const along = -localZ;
        const lat = 8.6 - localX; // +lat = West, -lat = East
        const cx = m.x + mDirX * along + mLeftX * lat;
        const cz = m.z + mDirZ * along + mLeftZ * lat;
        pushSafeAabb(id, cx - halfSize, cx + halfSize, cz - halfSize, cz + halfSize);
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

      // Jl. Multatuli North-East corner stone wall & manicured tall green hedge
      for (const [idx, lx] of [17.8, 20.4, 23.0].entries()) {
        pushMultatuliLocal(`col-multatuli-north-hedge-${idx}`, lx, -25.1, 1.15);
      }

      // Jl. Multatuli South-East corner: Elif AIR MINUM billboard posts
      pushMultatuliLocal('col-multatuli-elif-billboard', 17.15, -37.0, 0.75);

      // 1:1 Sambal Ndower Crimson-Red Restaurant (strictly South of Jl. Multatuli junction, localZ = -36.2..-46.3)
      for (const [idx, lz] of [-39.0, -42.0, -44.8].entries()) {
        pushMultatuliLocal(`col-sambal-ndower-${idx}`, 22.8, lz, 2.5);
      }

      // 1:1 coffee bawa Minimalist White Cafe immediately South of Sambal Ndower (localX = 19.9..26.8, localZ = -46.4..-54.8)
      for (const [idx, lz] of [-48.6, -52.6].entries()) {
        pushMultatuliLocal(`col-coffee-bawa-${idx}`, 23.4, lz, 3.2);
      }

      // Roadside SUSU MURNI parked box-pickup & SERPIS RADIATOR / TAMBAL BAN cart
      pushMultatuliLocal('col-multatuli-susu-murni', 16.25, -42.1, 1.05);
      pushMultatuliLocal('col-multatuli-tambal-ban', 16.45, -46.8, 0.65);
    }

    // 6. Hotel NEO Dipatiukur (by ASTON) solid building colliders behind parking forecourt (along = 60..101m)
    for (let i = 0; i < 5; i += 1) {
      const along = 60.5 + i * 10.0;
      const lat = 19.0;
      const cx = m.x + mDirX * along + mLeftX * lat;
      const cz = m.z + mDirZ * along + mLeftZ * lat;
      pushSafeAabb(`col-neo-hotel-${i}`, cx - 4.6, cx + 4.6, cz - 4.6, cz + 4.6);
    }

    // 7. Zero Scale + Pasteur Trans Glass Arcade solid building colliders (along = 107.5..133.3m, safely clear of Jl. Sekeloa)
    for (let i = 0; i < 4; i += 1) {
      const along = 107.5 + i * 8.6;
      const lat = 17.5;
      const cx = m.x + mDirX * along + mLeftX * lat;
      const cz = m.z + mDirZ * along + mLeftZ * lat;
      pushSafeAabb(`col-neo-sekeloa-${i}`, cx - 4.1, cx + 4.1, cz - 4.1, cz + 4.1);
    }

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
    for (let i = 0; i < 7; i += 1) {
      const along = 20.0 + i * 8.5;
      const lat = 17.0;
      const cx = sk.x + sDirX * along + sLeftX * lat;
      const cz = sk.z + sDirZ * along + sLeftZ * lat;
      pushSafeAabb(`col-sekeloa-rizki-${i}`, cx - 4.1, cx + 4.1, cz - 4.1, cz + 4.1);
    }

    // 9. Simpang Dago East inner-curve strip (`DU_KAMPUS_N -> DU_CURVE_N1 -> DU_CURVE_N2 -> SIMPANG_DAGO`)
    //    Solid building colliders behind the front walls of Heritage House, Almaz Fried Chicken, DayTrans,
    //    Circle K & Lintas Shuttle — keeping ALL parking forecourts, sidewalks, roads & Simpang Dago 100% open!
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
      const lat = 8.6 + lx;
      const cx = segA.x + tx * lz + nx * lat;
      const cz = segA.z + tz * lz + nz * lat;
      pushSafeAabb(id, cx - halfSize, cx + halfSize, cz - halfSize, cz + halfSize);
    };

    // 9A. Classic Bandung Heritage House (Segment 1: lx = 2.4..5.8, lz = 10.0..13.75)
    pushInnerCurveAabb(
      'col-simpang-dago-heritage-house',
      BANDUNG_NODES.DU_KAMPUS_N,
      BANDUNG_NODES.DU_CURVE_N1,
      11.9,
      4.1,
      1.75
    );

    // 9B. Almaz Fried Chicken Dipatiukur building behind yellow-striped conblock forecourt (Segment 1: lx = 7.8..13.8, lz = 13.8..21.8)
    for (const [i, lz] of [15.4, 17.8, 20.2].entries()) {
      pushInnerCurveAabb(
        `col-simpang-dago-almaz-${i}`,
        BANDUNG_NODES.DU_KAMPUS_N,
        BANDUNG_NODES.DU_CURVE_N1,
        lz,
        10.8,
        1.95
      );
    }

    // 9C. DayTrans Shuttle Pool red corrugated building behind shuttle forecourt (Segment 2: lx = 10.8..17.2, lz = 4.8..13.4)
    for (const [i, lz] of [6.5, 9.1, 11.7].entries()) {
      pushInnerCurveAabb(
        `col-simpang-dago-daytrans-${i}`,
        BANDUNG_NODES.DU_CURVE_N1,
        BANDUNG_NODES.DU_CURVE_N2,
        lz,
        14.0,
        2.1
      );
    }

    // 9D. Circle K Simpang Dago 2-story building behind forecourt & parked MPV (Segment 2: lx = 6.2..13.4, lz = 22.8..29.8)
    for (const [i, lz] of [24.2, 26.4, 28.6].entries()) {
      pushInnerCurveAabb(
        `col-simpang-dago-circlek-${i}`,
        BANDUNG_NODES.DU_CURVE_N1,
        BANDUNG_NODES.DU_CURVE_N2,
        lz,
        9.8,
        2.1
      );
    }

    // 9E. Transition Annex & Lintas Shuttle Simpang Dago office behind shuttle apron (Segment 3: lx = 9.0..16.4, lz = 6.25..17.6)
    for (const [i, lz] of [7.8, 10.6, 13.4, 16.0].entries()) {
      pushInnerCurveAabb(
        `col-simpang-dago-lintas-${i}`,
        BANDUNG_NODES.DU_CURVE_N2,
        BANDUNG_NODES.SIMPANG_DAGO,
        lz,
        12.6,
        2.3
      );
    }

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
        const cx = mA.x + mtx * lz + mnx * lat;
        const cz = mA.z + mtz * lz + mnz * lat;
        pushSafeAabb(id, cx - halfSize, cx + halfSize, cz - halfSize, cz + halfSize);
      };

      const pushMonjuFenceSpan = (prefix: string, startLz: number, endLz: number, step = 1.4) => {
        const span = endLz - startLz;
        const count = Math.max(1, Math.ceil(span / step));
        for (let i = 0; i <= count; i += 1) {
          const lz = startLz + (i / count) * span;
          // lat = 9.82m with half = 0.45m -> road-facing corner >= 9.25m (> 8.6m sidewalk back edge + 0.6m margin)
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
      pushMonjuOuterAabb('col-monju-le-minerale-warung', 138.0, 11.3, 1.25);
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

      // 11A. Gedung 1 Central 3-Story Pavilion (e = -46.8 .. -28.2m, s = -10.4 .. +10.4m)
      let g1Idx = 0;
      for (const pe of [-32.5, -38.0, -43.5]) {
        for (const ps of [-6.4, 0.0, 6.4]) {
          pushUnpadEsAabb(`col-unpad-gedung1-pavilion-${g1Idx++}`, pe, ps, 3.4);
        }
      }
      // 11B. Gedung 1 North & South 2-Story Wings (e = -47.5 .. -33.5m, s = ±10.4 .. ±48.5m)
      const wingSStops = [13.6, 18.9, 24.1, 29.4, 34.7, 39.9, 45.2];
      for (const side of [-1, 1] as const) {
        const wingTag = side < 0 ? 'north' : 'south';
        let wIdx = 0;
        for (const ws of wingSStops) {
          for (const we of [-37.2, -43.6]) {
            pushUnpadEsAabb(`col-unpad-gedung1-${wingTag}-${wIdx++}`, we, side * ws, 3.4);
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
      const fenceLineE0 = roadAEs.e + westE * 9.9;
      const fenceLineS0 = roadAEs.s + westS * 9.9;
      const fenceLineE1 = roadBEs.e + westE * 9.9;
      const fenceLineS1 = roadBEs.s + westS * 9.9;
      const fenceSlope = (fenceLineE1 - fenceLineE0) / ((fenceLineS1 - fenceLineS0) || 1);
      const fenceColliderEAtS = (s: number) => fenceLineE0 + (s - fenceLineS0) * fenceSlope;

      const pushUnpadFenceSpan = (prefix: string, startS: number, endS: number, step = 1.2) => {
        const span = endS - startS;
        const count = Math.max(1, Math.ceil(span / step));
        for (let i = 0; i <= count; i += 1) {
          const sPos = startS + (i / count) * span;
          pushUnpadEsAabb(`${prefix}-${i}`, fenceColliderEAtS(sPos), sPos, 0.48);
        }
      };

      // North fence (s = -59.5 .. -7.35m) & South fence (s = +7.35 .. +59.5m) -> Main gate s = -6.5 .. +6.5m stays 100% OPEN!
      pushUnpadFenceSpan('col-unpad-fence-north', -59.5, -7.35, 1.2);
      pushUnpadFenceSpan('col-unpad-fence-south', 7.35, 59.5, 1.2);

      // Twin Pos Satpam security booths (s = ±11.3m, inner edge ±8.5m strictly clear of ±6.5m gate)
      for (const side of [-1, 1] as const) {
        const tag = side < 0 ? 'north' : 'south';
        const boothCenterE = fenceColliderEAtS(side * 11.3) - 3.9;
        pushUnpadEsAabb(`col-unpad-pos-satpam-${tag}-0`, boothCenterE, side * 10.2, 1.85);
        pushUnpadEsAabb(`col-unpad-pos-satpam-${tag}-1`, boothCenterE, side * 12.4, 1.85);
      }
    }

    // 12. Simpang Dago West outer-curve strip (`SIMPANG_DAGO -> DU_CURVE_N2 -> DU_CURVE_N1 -> DU_KAMPUS_N`)
    //     Solid building colliders behind the storefronts of Warteg / Bhisa / Pasteur Trans / King / Rindu 99,
    //     Villa Parfum / Sultan Global / Tiga Putra / Vape Bandung / Heritage House / Saji Rasa / Caffé,
    //     and Gadai Express / Dipati Ukur Motor (Shell HELIX) / Bengkel Mizzle.
    //     Uses pushSafeAabb so all sidewalks, road lanes, forecourts & SIMPANG_DAGO / TUBAGUS_ISMAIL junctions stay 100% clear!
    const pushOuterCurveAabb = (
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
      const lat = 8.6 + lx;
      const cx = segA.x + tx * lz + nx * lat;
      const cz = segA.z + tz * lz + nz * lat;
      pushSafeAabb(id, cx - halfSize, cx + halfSize, cz - halfSize, cz + halfSize);
    };

    // 12A. Seg 3 (`SIMPANG_DAGO -> DU_CURVE_N2`): Warteg -> Bhisa -> Pasteur Trans -> Sumber Rezeki -> King -> Pusat Gadai -> Rindu 99
    for (const [id, lz, lx, halfSize] of [
      ['col-simpang-west-warteg', 12.2, 4.2, 1.5],
      ['col-simpang-west-bhisa', 17.5, 5.4, 1.5],
      ['col-simpang-west-pasteur', 25.2, 5.4, 1.5],
      ['col-simpang-west-sumber-rezeki', 30.0, 3.8, 1.35],
      ['col-simpang-west-king', 33.5, 3.6, 1.35],
      ['col-simpang-west-pusat-gadai', 36.6, 3.4, 1.2],
      ['col-simpang-west-rindu99', 39.1, 2.2, 1.1],
    ] as const) {
      pushOuterCurveAabb(id, BANDUNG_NODES.SIMPANG_DAGO, BANDUNG_NODES.DU_CURVE_N2, lz, lx, halfSize);
    }

    // 12B. Seg 2 (`DU_CURVE_N2 -> DU_CURVE_N1`): Villa Parfum -> Sultan Global -> Tiga Putra -> Vape Bandung -> Heritage Yellow House -> Saji Rasa / Caffé
    for (const [id, lz, lx, halfSize] of [
      ['col-simpang-west-villa-parfum', 2.7, 3.8, 1.65],
      ['col-simpang-west-sultan-global', 6.8, 3.8, 1.65],
      ['col-simpang-west-tiga-putra', 11.2, 3.8, 1.65],
      ['col-simpang-west-vape-bandung', 15.6, 3.8, 1.65],
      ['col-simpang-west-heritage-house', 20.2, 4.6, 1.9],
      ['col-simpang-west-saji-rasa', 25.2, 5.2, 1.9],
      ['col-simpang-west-caffe', 28.4, 5.2, 1.9],
    ] as const) {
      pushOuterCurveAabb(id, BANDUNG_NODES.DU_CURVE_N2, BANDUNG_NODES.DU_CURVE_N1, lz, lx, halfSize);
    }

    // 12C. Seg 1 (`DU_CURVE_N1 -> DU_KAMPUS_N`): Gadai Express -> Dipati Ukur Motor (Shell HELIX) -> Bengkel Mizzle / Championship Parts
    for (const [id, lz, lx, halfSize] of [
      ['col-simpang-west-gadai-express', 3.2, 4.6, 1.9],
      ['col-simpang-west-du-motor-0', 7.2, 4.6, 1.9],
      ['col-simpang-west-du-motor-1', 11.2, 4.6, 1.9],
      ['col-simpang-west-mizzle-0', 15.8, 4.4, 1.9],
      ['col-simpang-west-mizzle-1', 19.2, 4.4, 1.9],
    ] as const) {
      pushOuterCurveAabb(id, BANDUNG_NODES.DU_CURVE_N1, BANDUNG_NODES.DU_KAMPUS_N, lz, lx, halfSize);
    }

    // 13. Simpang Dago 4-corner iconic landmark hub (`SimpangDagoIntersectionBuilder.ts`)
    //     Solid building & pedestal colliders for Dago Suites tower, McDonald's pavilion + pylon,
    //     NE & SW LED Videotrons, RASA GARPIT pole, SE Tomoro Coffee, and NW BAIC billboard + Jl. Dago North ruko.
    //     Uses pushSafeAabb so all 4 road arms (`dipati-ukur-north`, `ir-h-juanda`,
    //     `ir-h-juanda-north-cap`, `tubagus-ismail-east`) and all sidewalks stay 100% clear!
    pushSafeAabb('col-simpang-dago-hub-dago-suites', 70.0, 86.0, 124.0, 152.0);
    pushSafeAabb('col-simpang-dago-hub-mcdonalds', 57.0, 68.0, 122.0, 136.0);
    pushSafeAabb('col-simpang-dago-hub-mcd-pylon', 56.0, 57.0, 138.5, 139.5);
    pushSafeAabb('col-simpang-dago-hub-ne-videotron', 52.8, 54.2, 136.8, 138.2);
    pushSafeAabb('col-simpang-dago-hub-rasa-garpit', 46.0, 47.0, 153.5, 154.5);
    pushSafeAabb('col-simpang-dago-hub-sw-videotron', 34.25, 35.15, 113.75, 114.65);
    pushSafeAabb('col-simpang-dago-hub-baic-billboard', 24.4, 25.6, 139.8, 141.0);

    // SE Quadrant: TOMORO COFFEE 2-story glass pavilion aligned along `ir-h-juanda` South
    {
      const ja = BANDUNG_NODES.SIMPANG_DAGO;
      const jb = BANDUNG_NODES.JUANDA_KAMPUS;
      const jdx = jb.x - ja.x;
      const jdz = jb.z - ja.z;
      const jlen = Math.hypot(jdx, jdz) || 1;
      const jtx = jdx / jlen;
      const jtz = jdz / jlen;
      // East normal (+X side of Southward `ir-h-juanda`)
      const jnx = -jtz;
      const jnz = jtx;
      for (const [idx, s, offEast, halfSize] of [
        [0, 24.5, 15.5, 3.2],
        [1, 31.5, 15.5, 3.2],
      ] as const) {
        const cx = ja.x + jtx * s + jnx * offEast;
        const cz = ja.z + jtz * s + jnz * offEast;
        pushSafeAabb(
          `col-simpang-dago-hub-tomoro-${idx}`,
          cx - halfSize,
          cx + halfSize,
          cz - halfSize,
          cz + halfSize
        );
      }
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
      // West normal (-X side of Northward `ir-h-juanda-north-cap`)
      const nnx = -ntz;
      const nnz = ntx;
      for (const [idx, s, offWest, halfSize] of [
        [0, 24.0, 13.8, 2.6],
        [1, 29.2, 13.8, 2.6],
        [2, 34.4, 13.8, 2.6],
      ] as const) {
        const cx = na.x + ntx * s + nnx * offWest;
        const cz = na.z + ntz * s + nnz * offWest;
        pushSafeAabb(
          `col-simpang-dago-hub-nw-ruko-${idx}`,
          cx - halfSize,
          cx + halfSize,
          cz - halfSize,
          cz + halfSize
        );
      }
    }

    // 14. Jl. Ir. H. Juanda (Jl. Dago) Boulevard & Iconic Landmarks
    //     (`SimpangDagoIntersectionBuilder.ts` Gapura/Indomaret Fresh/SW Angkot Pool +
    //      `JuandaDagoBoulevardBuilder.ts` SPBU Pertamina, Wijaya Toyota, RS Borromeus Wall,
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
        // Right-hand normal (+tz, -tx) points West when heading South along Jl. Ir. H. Juanda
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
      // Gapura Jl. Dago 4 outer piers at s = 56.0m (keeps road centerline & both vehicle lanes 100% unobstructed!)
      pushJuandaLocal(seg0, 'col-juanda-gapura-west-pier', 56.0, 7.65, 0.62, true);
      pushJuandaLocal(seg0, 'col-juanda-gapura-east-pier', 56.0, -7.65, 0.62, true);
      pushJuandaLocal(seg0, 'col-juanda-gapura-west-ped-pier', 56.0, 10.15, 0.45);
      pushJuandaLocal(seg0, 'col-juanda-gapura-east-ped-pier', 56.0, -10.15, 0.45);
      // Indomaret Fresh before Gapura (s = 47.5, west = 13.6)
      pushJuandaLocal(seg0, 'col-juanda-indomaret-fresh-0', 45.4, 15.0, 2.4);
      pushJuandaLocal(seg0, 'col-juanda-indomaret-fresh-1', 49.6, 15.0, 2.4);
      pushJuandaLocal(seg0, 'col-juanda-indomaret-fresh-pylon', 49.3, 11.0, 0.42);
      // SW Angkot Pool retaining wall, food stall & parked Angkots (s = 17..32, west = 10.6)
      for (const [idx, sPos] of [18.5, 22.5, 26.5, 30.5].entries()) {
        pushJuandaLocal(seg0, `col-juanda-sw-angkot-${idx}`, sPos, 10.4, 1.35);
      }

      // 14B. Seg 2 (`JUANDA_RP -> JUANDA_MULTATULI`): SPBU Pertamina Dago columns, pumps & totem
      const seg2 = makeJuandaBasis('JUANDA_RP', 'JUANDA_MULTATULI');
      const spbuS = seg2.len * 0.55;
      for (const [idx, [ds, dw]] of [
        [-3.8, -1.8],
        [3.8, -1.8],
        [-3.8, 2.2],
        [3.8, 2.2],
      ].entries()) {
        pushJuandaLocal(seg2, `col-juanda-spbu-col-${idx}`, spbuS + ds, 14.5 + dw, 0.45);
      }
      pushJuandaLocal(seg2, 'col-juanda-spbu-pump-0', spbuS - 2.4, 14.5 - 1.8, 0.55);
      pushJuandaLocal(seg2, 'col-juanda-spbu-pump-1', spbuS + 2.4, 14.5 - 1.8, 0.55);
      pushJuandaLocal(seg2, 'col-juanda-spbu-totem', spbuS - 6.4, 14.5 - 5.2, 0.65);

      // 14C. Seg 3 (`JUANDA_MULTATULI -> JUANDA_TU`): Wijaya Toyota Dago Showroom & tall pylon
      const seg3 = makeJuandaBasis('JUANDA_MULTATULI', 'JUANDA_TU');
      const toyS = seg3.len * 0.48;
      for (const [idx, ds] of [-5.8, 0.0, 5.8].entries()) {
        pushJuandaLocal(seg3, `col-juanda-toyota-main-${idx}`, toyS + ds, 16.4, 3.6);
      }
      pushJuandaLocal(seg3, 'col-juanda-toyota-pylon', toyS - 5.8, 10.0, 0.95);
      pushJuandaLocal(seg3, 'col-juanda-toyota-dago-wall', toyS + 3.2, 9.8, 0.85);

      // 14D. Seg 4 (`JUANDA_TU -> JUANDA_BORROMEUS`): RS Santo Borromeus Front Granite Monument Wall
      const seg4 = makeJuandaBasis('JUANDA_TU', 'JUANDA_BORROMEUS');
      const bormeS = seg4.len - 26.0;
      for (const [idx, ds] of [-3.8, 0.0, 3.8].entries()) {
        pushJuandaLocal(seg4, `col-juanda-borromeus-wall-${idx}`, bormeS + ds, -11.0, 0.55);
      }
      pushJuandaLocal(seg4, 'col-juanda-borromeus-gantry-pole', bormeS + 6.2, -12.2, 0.35);

      // 14E. Seg 5 (`JUANDA_BORROMEUS -> JUANDA_HASANUDIN`): SMA Negeri 1 Bandung fence & zinc fence
      const seg5 = makeJuandaBasis('JUANDA_BORROMEUS', 'JUANDA_HASANUDIN');
      const smanS = seg5.len * 0.55;
      pushJuandaLocal(seg5, 'col-juanda-sman1-sign', smanS - 2.5, 8.8, 0.32);
      for (let idx = 0; idx < 6; idx += 1) {
        pushJuandaLocal(seg5, `col-juanda-sman1-fence-${idx}`, smanS - 17.5 + idx * 3.8, 10.8, 0.65);
      }
      for (let idx = 0; idx < 9; idx += 1) {
        pushJuandaLocal(seg5, `col-juanda-sman1-zinc-${idx}`, smanS + 6.0 + idx * 4.0, 10.8, 0.65);
      }

      // 14F. Flyover Pasupati Viaduct (`SIMPANG_DU_SEL`): 12 massive concrete bridge piers outside road lanes
      const segLast = makeJuandaBasis('JUANDA_SEL_MID', 'SIMPANG_DU_SEL');
      const sdSel = BANDUNG_NODES.SIMPANG_DU_SEL;
      const pasupatiBasis = { ...segLast, ax: sdSel.x, az: sdSel.z };
      let pierIdx = 0;
      for (const px of [-60.0, -38.0, -14.8, 14.8, 38.0, 60.0]) {
        for (const pz of [-4.2, 4.2]) {
          pushJuandaLocal(pasupatiBasis, `col-juanda-pasupati-pier-${pierIdx++}`, pz, px, 1.2);
        }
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
  // Check major landmark proximity first
  for (const lm of BANDUNG_LANDMARKS) {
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

  for (let i = 0; i < BANDUNG_ROAD_SEGMENTS.length; i += 1) {
    const seg = BANDUNG_ROAD_SEGMENTS[i];
    const abx = seg.bx - seg.ax;
    const abz = seg.bz - seg.az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-6) continue;

    const rawT = ((x - seg.ax) * abx + (z - seg.az) * abz) / lenSq;
    const t = Math.max(0, Math.min(1, rawT));
    const projX = seg.ax + abx * t;
    const projZ = seg.az + abz * t;
    const distToSegment = Math.hypot(x - projX, z - projZ);
    const stubPenalty = seg.category === 'STUB' ? 14 : 0;
    const score = distToSegment + stubPenalty;

    if (score < bestScore) {
      bestScore = score;
      const len = Math.sqrt(lenSq);
      best = {
        seg,
        projX,
        projZ,
        t,
        distToSegment,
        distToFrom: t * len,
        distToTo: (1 - t) * len,
      };
    }
  }

  return best;
}

function isInsideKampusDagoCourtyard(x: number, z: number): boolean {
  return x >= -27 && x <= 46 && z >= -15 && z <= 68;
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
  const directDist = Math.hypot(goalX - startX, goalZ - startZ);
  if (directDist < 14) {
    return [
      { x: startX, z: startZ },
      { x: goalX, z: goalZ },
    ];
  }

  const roadX = -41.5;
  const gateZ = 47.6;
  const startInKampus = isInsideKampusDagoCourtyard(startX, startZ);
  const goalInKampus = isInsideKampusDagoCourtyard(goalX, goalZ);

  if (startInKampus && goalInKampus) {
    return [
      { x: startX, z: startZ },
      { x: goalX, z: goalZ },
    ];
  }

  // Fast direct corridor path when both endpoints are on existing straight Jl. Dipati Ukur
  const startOnStraightDu =
    !startInKampus && startX >= -95 && startX <= -15 && startZ >= -268 && startZ <= 82;
  const goalOnStraightDu =
    !goalInKampus && goalX >= -95 && goalX <= -15 && goalZ >= -268 && goalZ <= 82;

  if (startInKampus && goalOnStraightDu) {
    return [
      { x: startX, z: startZ },
      { x: Math.min(startX, -18), z: gateZ },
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
      { x: Math.min(goalX, -18), z: gateZ },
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
  const entryX = startInKampus ? roadX : startX;
  const entryZ = startInKampus ? gateZ : startZ;
  const exitX = goalInKampus ? roadX : goalX;
  const exitZ = goalInKampus ? gateZ : goalZ;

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
    pts.push({ x: Math.min(startX, -18), z: gateZ }, { x: roadX, z: gateZ });
  }

  // Same road segment -> route directly along centerline with zero backtracking
  if (startSnap.seg === goalSnap.seg) {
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
    dist.set(sFrom, Math.min(dist.get(sFrom) ?? Infinity, startSnap.distToFrom));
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
    const costViaTo = (dist.get(gTo) ?? Infinity) + goalSnap.distToTo;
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
    pts.push({ x: roadX, z: gateZ }, { x: Math.min(goalX, -18), z: gateZ });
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
