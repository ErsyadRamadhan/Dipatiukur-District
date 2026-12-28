import { buildSegmentRibbonGeo, pathSlice, roadFrameAt, type RoadFrame } from './bandungRoadPaths';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GRAHA_CENTER_M, SEKELOA_SOUTH_MOUTH_M, SPBU_CENTER_M, SPBU_INLET_M } from './sekeloaJunctionLayout';
import { BANDUNG_NODES, simpangDagoFrontageScale, type BandungNodeId } from './BandungRoadNetwork';

export type SidewalkClassType =
  | 'TYPE_A_EXISTING'
  | 'TYPE_B_NARROW'
  | 'TYPE_C_INTERRUPTED'
  | 'TYPE_D_NO_SIDEWALK'
  | 'TYPE_E_SHARED_SPACE'
  | 'TYPE_F_DAMAGED';

export type SidewalkSide = 'WEST' | 'EAST';
export type SidewalkFinish = 'TILES' | 'SLABS' | 'PAVERS' | 'PATTERNED_TILES';

export interface SidewalkInterruption {
  /** Start distance (m) from segment fromNodeId */
  startM: number;
  /** End distance (m) from segment fromNodeId */
  endM: number;
  reason: string;
}

export interface DipatiUkurSidewalkRecord {
  id: string;
  segmentLabel: string;
  fromNodeId: BandungNodeId;
  toNodeId: BandungNodeId;
  side: SidewalkSide;
  /** True when physical raised sidewalk exists on at least part of this side */
  exists: boolean;
  classification: SidewalkClassType;
  /** Total sidewalk width in meters (provisional Street View estimate) */
  widthM: number;
  /** Minimum clear walking width in meters */
  clearPathM: number;
  /** Raised curb height above asphalt in meters (0.04m for flush shared aprons, 0.12-0.16m for institutional) */
  curbHeightM: number;
  surfaceFinish: SidewalkFinish;
  surfaceMaterial: string;
  hasTactilePaving: boolean;
  hasDrainageGrates: boolean;
  obstructions: string;
  accessibility: string;
  confidence: 'ESTIMATED (Street View)' | 'ESTIMATED (Satellite + Street View)';
  interruptions: readonly SidewalkInterruption[];
}

/**
 * Segment-by-segment, side-by-side real-world sidewalk survey along Jalan Dipatiukur
 * from Gerbang UNPAD Dipatiukur (`DU_UNPAD_SE`) North to Simpang Dago (`SIMPANG_DAGO`).
 * All dimensions are clearly documented Street View + satellite estimates (not official survey drawings).
 */
export const DIPATIUKUR_SIDEWALK_INVENTORY: readonly DipatiUkurSidewalkRecord[] = [
  // =========================================================================
  // SEGMENT A — GERBANG UNPAD TO MONJU (DU_UNPAD_NE -> DU_UNPAD_SE, 130.5 m)
  // Note: BandungRoadNetwork defines dipati-ukur-south heading South (NE -> SE).
  // =========================================================================
  {
    id: 'sw-unpad-monju-west',
    segmentLabel: 'Seg A: Gerbang UNPAD Frontage (UNPAD Side)',
    fromNodeId: 'DU_UNPAD_NE',
    toNodeId: 'DU_UNPAD_SE',
    side: 'WEST',
    exists: true,
    classification: 'TYPE_C_INTERRUPTED',
    widthM: 2.35,
    clearPathM: 1.65,
    curbHeightM: 0.14,
    surfaceFinish: 'TILES',
    surfaceMaterial: 'Concrete pedestrian tiles + yellow tactile strip + wrought-iron curb rail',
    hasTactilePaving: true,
    hasDrainageGrates: true,
    obstructions: 'Mature tree pits, utility poles, wrought-iron barrier',
    accessibility: 'Good; interrupted by 18 m UNPAD Main Gate driveway w/ zebra crossing',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [{ startM: 56.0, endM: 74.0, reason: 'UNPAD Main Entrance Vehicle Driveway' }],
  },
  {
    id: 'sw-unpad-monju-east',
    segmentLabel: 'Seg A: MONJU Perimeter & DAMRI Stop (MONJU Side)',
    fromNodeId: 'DU_UNPAD_NE',
    toNodeId: 'DU_UNPAD_SE',
    side: 'EAST',
    exists: true,
    classification: 'TYPE_C_INTERRUPTED',
    widthM: 2.2,
    clearPathM: 1.5,
    curbHeightM: 0.14,
    surfaceFinish: 'PAVERS',
    surfaceMaterial: 'Interlocking concrete pavers + granite curb + Halte DAMRI apron',
    hasTactilePaving: true,
    hasDrainageGrates: true,
    obstructions: 'Halte DAMRI shelter, mature banyan/umbrella tree roots, roadside warung corner',
    accessibility: 'Good; interrupted at MONJU Main Vehicle Gate & South Ped/Moto Gate',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [
      { startM: 104.5, endM: 111.5, reason: 'MONJU Main Vehicle Entrance Gate' },
      { startM: 131.0, endM: 135.0, reason: 'MONJU South Pedestrian/Motorcycle Gate' },
    ],
  },

  // =========================================================================
  // SEGMENT B1 — DU_MID_CURVE -> DU_BEBEK_ALI -> DU_UNPAD_NE (Transition Zone)
  // =========================================================================
  {
    id: 'sw-bebek-unpad-west',
    segmentLabel: 'Seg B1: Bebek Ali -> UNPAD North Corner (West)',
    fromNodeId: 'DU_BEBEK_ALI',
    toNodeId: 'DU_UNPAD_NE',
    side: 'WEST',
    exists: true,
    classification: 'TYPE_B_NARROW',
    widthM: 1.6,
    clearPathM: 1.15,
    curbHeightM: 0.12,
    surfaceFinish: 'SLABS',
    surfaceMaterial: 'Weathered concrete slabs & patching',
    hasTactilePaving: false,
    hasDrainageGrates: true,
    obstructions: 'Utility poles, parked scooters, street vendor carts',
    accessibility: 'Moderate; narrow clear path near commercial entrances',
    confidence: 'ESTIMATED (Satellite + Street View)',
    interruptions: [],
  },
  {
    id: 'sw-bebek-unpad-east',
    segmentLabel: 'Seg B1: Bebek Ali -> MONJU North Corner (East)',
    fromNodeId: 'DU_BEBEK_ALI',
    toNodeId: 'DU_UNPAD_NE',
    side: 'EAST',
    exists: true,
    classification: 'TYPE_E_SHARED_SPACE',
    widthM: 1.35,
    clearPathM: 0.95,
    curbHeightM: 0.08,
    surfaceFinish: 'SLABS',
    surfaceMaterial: 'Low concrete shoulder / blue-tarp warung & street food apron',
    hasTactilePaving: false,
    hasDrainageGrates: false,
    obstructions: 'Blue-tarp roadside warungs, parked motorcycles, billboards',
    accessibility: 'Limited; pedestrians share roadside shoulder with parked scooters',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [],
  },
  {
    // Both rows meet the Blender shop aprons at the 2.2 m setback.
    id: 'sw-mid-bebek-west',
    segmentLabel: 'Seg B2: Optik Rizki Eye+ -> Bebek Ali (West)',
    fromNodeId: 'DU_MID_CURVE',
    toNodeId: 'DU_BEBEK_ALI',
    side: 'WEST',
    exists: true,
    classification: 'TYPE_B_NARROW',
    widthM: 2.2,
    clearPathM: 1.2,
    curbHeightM: 0.08,
    surfaceFinish: 'SLABS',
    surfaceMaterial: 'Concrete slabs & commercial tile aprons',
    hasTactilePaving: false,
    hasDrainageGrates: true,
    obstructions: 'Shopfront signage, parked motorcycles',
    accessibility: 'Moderate',
    confidence: 'ESTIMATED (Satellite + Street View)',
    interruptions: [],
  },
  {
    id: 'sw-mid-bebek-east',
    segmentLabel: 'Seg B2: Mid Curve -> Bebek Ali (East)',
    fromNodeId: 'DU_MID_CURVE',
    toNodeId: 'DU_BEBEK_ALI',
    side: 'EAST',
    exists: true,
    classification: 'TYPE_B_NARROW',
    widthM: 2.2,
    clearPathM: 1.05,
    curbHeightM: 0.08,
    surfaceFinish: 'PAVERS',
    surfaceMaterial: 'Weathered concrete curb & paver blocks',
    hasTactilePaving: false,
    hasDrainageGrates: true,
    obstructions: 'Tree trunks, parked vehicles',
    accessibility: 'Moderate',
    confidence: 'ESTIMATED (Satellite + Street View)',
    interruptions: [],
  },

  // =========================================================================
  // SEGMENT B3 — SEKELOA -> GRAHA 68 / OPTIK RIZKI EYE+ (DU_SEKELOA -> DU_MID_CURVE)
  // =========================================================================
  {
    id: 'sw-sekeloa-mid-west',
    segmentLabel: 'Seg B3: Simpang Sekeloa -> Graha 68 / Optik Rizki (West)',
    fromNodeId: 'SEKELOA_UPPER_S',
    toNodeId: 'DU_MID_CURVE',
    side: 'WEST',
    exists: true,
    classification: 'TYPE_C_INTERRUPTED',
    widthM: 1.75,
    clearPathM: 1.2,
    curbHeightM: 0.12,
    surfaceFinish: 'PAVERS',
    surfaceMaterial: 'Concrete paving blocks w/ shopfront ramps',
    hasTactilePaving: false,
    hasDrainageGrates: true,
    obstructions: 'dBestO / Graha 68 driveway cuts, parked scooters',
    accessibility: 'Moderate; interrupted at Graha 68 entrance',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [{ startM: GRAHA_CENTER_M - 6 - SEKELOA_SOUTH_MOUTH_M, endM: GRAHA_CENTER_M + 6 - SEKELOA_SOUTH_MOUTH_M, reason: 'Graha 68 / Optik Rizki Parking Driveway' }],
  },
  {
    id: 'sw-sekeloa-mid-east',
    segmentLabel: 'Seg B3: Simpang Sekeloa -> Mid Curve (East)',
    fromNodeId: 'SEKELOA_UPPER_S',
    toNodeId: 'DU_MID_CURVE',
    side: 'EAST',
    exists: true,
    classification: 'TYPE_C_INTERRUPTED',
    widthM: 1.45,
    clearPathM: 1.0,
    curbHeightM: 0.1,
    surfaceFinish: 'SLABS',
    surfaceMaterial: 'Weathered concrete & residential driveways',
    hasTactilePaving: false,
    hasDrainageGrates: true,
    obstructions: 'Trees, utility poles',
    accessibility: 'Moderate',
    confidence: 'ESTIMATED (Street View)',
    // Positive road normal on this southbound segment is the SPBU side.
    interruptions: [
      { startM: SPBU_CENTER_M - 24 - SEKELOA_SOUTH_MOUTH_M, endM: SPBU_CENTER_M - 14 - SEKELOA_SOUTH_MOUTH_M, reason: 'Alfamart' },
      { startM: SPBU_CENTER_M - 10.5 - SEKELOA_SOUTH_MOUTH_M, endM: SPBU_CENTER_M - 4 - SEKELOA_SOUTH_MOUTH_M, reason: 'Pertamina KELUAR' },
      { startM: SPBU_INLET_M - 4.125 - SEKELOA_SOUTH_MOUTH_M, endM: SPBU_INLET_M + 4.125 - SEKELOA_SOUTH_MOUTH_M, reason: 'Pertamina MASUK' },
      { startM: SPBU_CENTER_M + 14 - SEKELOA_SOUTH_MOUTH_M, endM: SPBU_CENTER_M + 23 - SEKELOA_SOUTH_MOUTH_M, reason: 'Cititrans' },
    ],
  },

  // =========================================================================
  // SEGMENT B4 — MULTATULI -> HOTEL NEO -> PASTEUR TRANS -> SEKELOA
  // =========================================================================
  {
    id: 'sw-multatuli-sekeloa-west',
    segmentLabel: 'Seg B4: Indomaret 80A -> Vilour 76A -> Hotel NEO -> Sekeloa (West)',
    fromNodeId: 'DU_MULTATULI',
    toNodeId: 'DU_SEKELOA',
    side: 'WEST',
    exists: true,
    classification: 'TYPE_C_INTERRUPTED',
    widthM: 1.8,
    clearPathM: 1.25,
    curbHeightM: 0.1,
    surfaceFinish: 'SLABS',
    surfaceMaterial: 'Concrete slabs & Hotel NEO / Vilour / Indomaret conblock forecourts',
    hasTactilePaving: false,
    hasDrainageGrates: true,
    obstructions: 'Indomaret pole sign, overhead gantry pillar, parked scooters, street carts',
    accessibility: 'Interrupted at Indomaret 80A, Vilour 76A, and Hotel NEO parking driveways',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [
      { startM: 10.0, endM: 21.0, reason: 'Indomaret Dipati Ukur 80A Forecourt Driveway' },
      { startM: 64.0, endM: 86.0, reason: 'Hotel NEO Dipatiukur Main Entrance & Drop-off' },
    ],
  },
  {
    id: 'sw-multatuli-sekeloa-east',
    segmentLabel: 'Seg B4: Jl. Multatuli -> Sambal Ndower -> coffee bawa (East)',
    fromNodeId: 'DU_MULTATULI',
    toNodeId: 'DU_SEKELOA',
    side: 'EAST',
    exists: true,
    classification: 'TYPE_C_INTERRUPTED',
    widthM: 1.9,
    clearPathM: 1.3,
    curbHeightM: 0.12,
    surfaceFinish: 'PATTERNED_TILES',
    surfaceMaterial: 'Red-and-grey patterned Bandung sidewalk tiles + stone sphere bollards',
    hasTactilePaving: false,
    hasDrainageGrates: true,
    obstructions: 'Elif billboard posts, Susu Murni pickup, Tambal Ban cart, shade trees',
    accessibility: 'Interrupted across Jl. Multatuli T-junction mouth (23-36 m)',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [
      { startM: 23.0, endM: 36.0, reason: 'Jl. Multatuli Intersection Opening' },
      { startM: 99.3, endM: 103.8, reason: 'Waroeng Steak OUT' },
      { startM: 121.5, endM: 124.7, reason: 'Waroeng Steak IN' },
    ],
  },

  // =========================================================================
  // SEGMENT B5 — BETUAH -> MARTABAK MERTUA / ITHB <-> YAMAHA / BROTHER CHANG / FORE
  // =========================================================================
  {
    id: 'sw-betuah-multatuli-west',
    segmentLabel: 'Seg B5: Betuah -> Martabak Mertua -> ITHB Campus (West)',
    fromNodeId: 'DU_BETUAH_S',
    toNodeId: 'DU_MULTATULI',
    side: 'WEST',
    exists: true,
    classification: 'TYPE_C_INTERRUPTED',
    widthM: 1.75,
    clearPathM: 1.25,
    curbHeightM: 0.1,
    surfaceFinish: 'PAVERS',
    surfaceMaterial: 'Concrete curb + ITHB diamond-paved forecourt apron',
    hasTactilePaving: false,
    hasDrainageGrates: true,
    obstructions: 'Commercial shopfront ramps, ITHB security booth, shade trees',
    accessibility: 'Interrupted across ITHB main diamond-paved campus driveway',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [{ startM: 46.0, endM: 76.0, reason: 'ITHB Main Campus Parking Forecourt Entrance' }],
  },
  {
    id: 'sw-betuah-multatuli-east',
    segmentLabel: 'Seg B5: Yamaha Sentra -> Brother Chang -> Fore Coffee (East)',
    fromNodeId: 'DU_BETUAH_S',
    toNodeId: 'DU_MULTATULI',
    side: 'EAST',
    exists: true,
    classification: 'TYPE_E_SHARED_SPACE',
    widthM: 1.45,
    clearPathM: 1.0,
    curbHeightM: 0.08,
    surfaceFinish: 'PAVERS',
    surfaceMaterial: 'Low conblock apron & commercial driveway transitions',
    hasTactilePaving: false,
    hasDrainageGrates: true,
    obstructions: 'Yamaha delivery pickup, Brother Chang hedge, Fore Coffee monolith, trees',
    accessibility: 'Interrupted by Yamaha, Brother Chang IN/OUT, and Fore Coffee driveways',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [
      { startM: 14.0, endM: 34.0, reason: 'Yamaha Sentra Anugrah Conblock Forecourt' },
      { startM: 58.0, endM: 70.0, reason: 'Brother Chang Exit & Fore Coffee Driveway' },
    ],
  },

  // =========================================================================
  // SEGMENT C — KAMPUS DAGO -> ALMAZ / DAYTRANS / CIRCLE K / LINTAS -> SIMPANG DAGO
  // =========================================================================
  {
    id: 'sw-curve-n1-west',
    segmentLabel: 'Seg C1: Bengkel Mizzle -> DU Motor -> Gadai Express (West/Outer)',
    fromNodeId: 'DU_KAMPUS_N',
    toNodeId: 'DU_CURVE_N1',
    side: 'WEST',
    exists: true,
    classification: 'TYPE_B_NARROW',
    widthM: 1.35,
    clearPathM: 0.95,
    curbHeightM: 0.1,
    surfaceFinish: 'SLABS',
    surfaceMaterial: 'Narrow worn concrete sidewalk & workshop aprons',
    hasTactilePaving: false,
    hasDrainageGrates: true,
    obstructions: 'Workshop tires, parked motorcycles, utility poles',
    accessibility: 'Narrow; frequent scooter encroachments',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [],
  },
  {
    id: 'sw-curve-n1-east',
    segmentLabel: 'Seg C1: Kampus Dago North -> Almaz Fried Chicken (East/Inner)',
    fromNodeId: 'DU_KAMPUS_N',
    toNodeId: 'DU_CURVE_N1',
    side: 'EAST',
    exists: true,
    classification: 'TYPE_E_SHARED_SPACE',
    widthM: 1.25,
    clearPathM: 0.9,
    curbHeightM: 0.07,
    surfaceFinish: 'PAVERS',
    surfaceMaterial: 'Low conblock curb merging into Almaz yellow-striped forecourt',
    hasTactilePaving: false,
    hasDrainageGrates: false,
    obstructions: 'Parked delivery scooters & cars entering Almaz forecourt',
    accessibility: 'Shared vehicle/pedestrian forecourt',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [{ startM: 13.0, endM: 22.0, reason: 'Almaz Fried Chicken Forecourt Entrance' }],
  },
  {
    id: 'sw-curve-n2-west',
    segmentLabel: 'Seg C2: Saji Rasa -> Heritage House -> Villa Parfum (West/Outer)',
    fromNodeId: 'DU_CURVE_N1',
    toNodeId: 'DU_CURVE_N2',
    side: 'WEST',
    exists: true,
    classification: 'TYPE_B_NARROW',
    widthM: 1.4,
    clearPathM: 1.0,
    curbHeightM: 0.1,
    surfaceFinish: 'TILES',
    surfaceMaterial: 'Concrete curb & shopfront tile extensions',
    hasTactilePaving: false,
    hasDrainageGrates: true,
    obstructions: 'Shop signage, potted plants, parked scooters',
    accessibility: 'Narrow commercial pedestrian path',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [],
  },
  {
    id: 'sw-curve-n2-east',
    segmentLabel: 'Seg C2: DayTrans Shuttle -> Circle K Simpang Dago (East/Inner)',
    fromNodeId: 'DU_CURVE_N1',
    toNodeId: 'DU_CURVE_N2',
    side: 'EAST',
    exists: true,
    classification: 'TYPE_C_INTERRUPTED',
    widthM: 1.2,
    clearPathM: 0.85,
    curbHeightM: 0.07,
    surfaceFinish: 'SLABS',
    surfaceMaterial: 'Low concrete curb interrupted by DayTrans & Circle K parking aprons',
    hasTactilePaving: false,
    hasDrainageGrates: false,
    obstructions: 'Shuttle minivans reversing, Circle K parked cars',
    accessibility: 'Heavily interrupted by shuttle & convenience-store forecourts',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [
      { startM: 5.0, endM: 14.0, reason: 'DayTrans Shuttle Pool Apron' },
      { startM: 22.0, endM: 30.0, reason: 'Circle K Forecourt Parking' },
    ],
  },
  {
    id: 'sw-simpang-west',
    segmentLabel: 'Seg C3: Rindu 99 -> King -> Pasteur Trans -> Bhisa -> Warteg (West/Outer)',
    fromNodeId: 'DU_CURVE_N2',
    toNodeId: 'SIMPANG_DAGO',
    side: 'WEST',
    exists: true,
    classification: 'TYPE_B_NARROW',
    widthM: 1.45,
    clearPathM: 1.0,
    curbHeightM: 0.12,
    surfaceFinish: 'SLABS',
    surfaceMaterial: 'Weathered concrete slabs & shuttle terminal curb cuts',
    hasTactilePaving: false,
    hasDrainageGrates: true,
    obstructions: 'Shuttle waiting passengers, utility poles, roadside carts',
    accessibility: 'Narrow; busy pedestrian flow near Simpang Dago crosswalk',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [{ startM: 16.0, endM: 26.0, reason: 'Bhisa & Pasteur Trans Shuttle Apron' }],
  },
  {
    id: 'sw-simpang-east',
    segmentLabel: 'Seg C3: Lintas Shuttle -> Simpang Dago SW Videotron (East/Inner)',
    fromNodeId: 'DU_CURVE_N2',
    toNodeId: 'SIMPANG_DAGO',
    side: 'EAST',
    exists: true,
    classification: 'TYPE_C_INTERRUPTED',
    widthM: 1.5,
    clearPathM: 1.05,
    curbHeightM: 0.12,
    surfaceFinish: 'PAVERS',
    surfaceMaterial: 'Concrete curb & corner paving apron around SW Videotron',
    hasTactilePaving: false,
    hasDrainageGrates: true,
    obstructions: 'SW Videotron pedestal, traffic signal pole, shade tree',
    accessibility: 'Interrupted at Lintas Shuttle driveway; widens at Simpang Dago crosswalk',
    confidence: 'ESTIMATED (Street View)',
    interruptions: [{ startM: 7.0, endM: 17.5, reason: 'Lintas Shuttle Terminal Driveway' }],
  },
];

export interface SidewalkSpan {
  startM: number;
  endM: number;
  widthM: number;
  curbHeightM: number;
}

export interface DipatiUkurSidewalkSection {
  path: readonly RoadFrame[];
  record: DipatiUkurSidewalkRecord;
  spans: readonly SidewalkSpan[];
  halfWidth: number;
  lateralSign: 1 | -1;
}

/**
 * Returns the exact continuous raised sidewalk sub-spans along a road segment side,
 * subtracting every real-world driveway/gate interruption so sidewalks are NEVER
 * stamped uniformly across entrances or missing sections!
 */
export function getDipatiUkurSidewalkSpans(
  fromNodeId: BandungNodeId,
  toNodeId: BandungNodeId,
  side: SidewalkSide,
  trimA: number,
  trimB: number,
  segLen: number,
  fallbackWidthM: number,
  fallbackCurbHeightM = 0.08
): { record: DipatiUkurSidewalkRecord | null; spans: SidewalkSpan[] } {
  let rec =
    DIPATIUKUR_SIDEWALK_INVENTORY.find(
      (r) => r.fromNodeId === fromNodeId && r.toNodeId === toNodeId && r.side === side
    ) ?? null;

  // The inventory covers this block as one row. The road graph splits it at
  // the Multatuli side street, so rebase the driveway offsets on the second leg.
  if (!rec && ((fromNodeId === 'DU_MULTATULI' && toNodeId === 'DU_MULTATULI_JUNCTION') ||
    (fromNodeId === 'DU_MULTATULI_JUNCTION' && toNodeId === 'DU_SEKELOA'))) {
    const block = DIPATIUKUR_SIDEWALK_INVENTORY.find(
      (r) => r.fromNodeId === 'DU_MULTATULI' && r.toNodeId === 'DU_SEKELOA' && r.side === side
    );
    if (block) {
      const start = BANDUNG_NODES[block.fromNodeId];
      const legStart = BANDUNG_NODES[fromNodeId];
      const offset = Math.hypot(legStart.x - start.x, legStart.z - start.z);
      rec = {
        ...block,
        fromNodeId,
        toNodeId,
        interruptions: block.interruptions.map((cut) => ({
          ...cut,
          startM: cut.startM - offset,
          endM: cut.endM - offset,
        })),
      };
    }
  }

  const scale = simpangDagoFrontageScale(fromNodeId, toNodeId);
  if (rec && scale !== 1) {
    rec = { ...rec, interruptions: rec.interruptions.map(cut => ({
      ...cut, startM: cut.startM * scale, endM: cut.endM * scale,
    })) };
  }

  const usableStart = trimA;
  const usableEnd = segLen - trimB;
  if (usableEnd <= usableStart + 1.5) {
    return { record: rec, spans: [] };
  }

  if (!rec) {
    return {
      record: null,
      spans: [{ startM: usableStart, endM: usableEnd, widthM: fallbackWidthM, curbHeightM: fallbackCurbHeightM }],
    };
  }

  if (!rec.exists || rec.classification === 'TYPE_D_NO_SIDEWALK') {
    return { record: rec, spans: [] };
  }

  const cuts = [...rec.interruptions].sort((a, b) => a.startM - b.startM);
  const spans: SidewalkSpan[] = [];
  let cursor = usableStart;

  for (const cut of cuts) {
    const cStart = Math.max(usableStart, cut.startM);
    const cEnd = Math.min(usableEnd, cut.endM);
    if (cStart >= usableEnd) break;
    if (cEnd <= cursor || cEnd <= cStart) continue;
    if (cStart > cursor + 1.2) {
      spans.push({
        startM: cursor,
        endM: cStart,
        widthM: rec.widthM,
        curbHeightM: rec.curbHeightM,
      });
    }
    cursor = cEnd;
  }

  if (usableEnd > cursor + 1.2) {
    spans.push({
      startM: cursor,
      endM: usableEnd,
      widthM: rec.widthM,
      curbHeightM: rec.curbHeightM,
    });
  }

  return { record: rec, spans };
}

/**
 * Builds subtle real-world sidewalk infrastructure details along Jalan Dipatiukur
 * (yellow 0.30m tactile guiding strips on UNPAD/MONJU institutional sidewalks,
 * cast-iron roadside drainage grates, and concrete driveway transition ramps).
 * Shares the spans used by the curb and sidewalk meshes so details stop at driveways.
 */
export function buildDipatiUkurSidewalkDetails(
  roadY: number,
  sections: readonly DipatiUkurSidewalkSection[]
): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'DipatiUkurSidewalkInfrastructureDetails';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Match shared PBR tiers from BandungDividedBoulevards (0 extra draw calls!)
  const grateIronMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2a2e34, roughness: 0.42, metalness: 0.65 })
  );
  const rampConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa8aba5, roughness: 0.86, metalness: 0.04 })
  );
  const tactileYellowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.86,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  const grateBars: THREE.BufferGeometry[] = [];
  const addGrateBar = (width: number, depth: number, x: number, z: number) => {
    grateBars.push(new THREE.BoxGeometry(width, 0.016, depth).translate(x, 0, z));
  };
  for (const side of [-1, 1]) {
    addGrateBar(0.038, 0.72, side * 0.171, 0);
    addGrateBar(0.304, 0.038, 0, side * 0.341);
  }
  for (let i = -4; i <= 4; i += 1) {
    addGrateBar(0.304, 0.026, 0, i * 0.068);
  }
  const grateGeometry = trackGeo(mergeGeometries(grateBars));
  grateBars.forEach((bar) => bar.dispose());

  for (const { record: rec, spans, path, halfWidth, lateralSign } of sections) {
    function place(mesh: THREE.Mesh, m: number, lateral: number, height: number) {
      const f = roadFrameAt(path, m);
      mesh.position.set(f.x + lateral * f.nx, roadY + height, f.z + lateral * f.nz);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y = Math.atan2(f.nz, -f.nx);
      group.add(mesh);
    }

    // 1. Follow the same cross sections as the paving, including at each bend.
    if (rec.hasTactilePaving) {
      const lat = lateralSign * (halfWidth + Math.min(1.05, rec.widthM * 0.45));
      for (const sp of spans) {
        const strip = buildSegmentRibbonGeo(pathSlice(path, sp.startM, sp.endM),
          lat - .15, lat + .15, roadY + rec.curbHeightM + .014);
        group.add(new THREE.Mesh(trackGeo(strip), tactileYellowMat));
      }
    }

    // 2. Cast-iron roadside drainage grates flush at curb gutter every ~22 m
    if (rec.hasDrainageGrates) {
      const grateX = lateralSign * (halfWidth - 0.28);
      for (const sp of spans) {
        for (let d = sp.startM + 6.0; d < sp.endM - 4.0; d += 22.0) {
          const grate = new THREE.Mesh(grateGeometry, grateIronMat);
          place(grate, d, grateX, 0.009);
        }
      }
    }

    // 3. Sloped concrete pedestrian/driveway transition ramps at each TYPE C interruption edge
    for (const cut of rec.interruptions) {
      const rampX = lateralSign * (halfWidth + rec.widthM * 0.5);
      const rampLength = Math.min(0.95, (cut.endM - cut.startM) * 0.5);
      for (const [edge, pitchSign, joinsSidewalk] of [
        [cut.startM, 1, spans.some((span) => span.endM === cut.startM)],
        [cut.endM, -1, spans.some((span) => span.startM === cut.endM)],
      ] as const) {
        if (!joinsSidewalk) continue;
        const slopeLength = Math.hypot(rampLength, rec.curbHeightM);
        const ramp = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(rec.widthM, slopeLength)), rampConcreteMat);
        place(ramp, edge + pitchSign * rampLength * 0.5, rampX, rec.curbHeightM * 0.5 + 0.002);
        ramp.rotation.x = -Math.PI / 2 + pitchSign * Math.atan2(rec.curbHeightM, rampLength);
        ramp.receiveShadow = true;
      }
    }
  }

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { group, dispose };
}
