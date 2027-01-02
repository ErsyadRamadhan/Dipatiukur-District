import { focusDialog } from '../ui/District';
import { JACKAL } from '../../lab3d/jackalLayout';
import { playerWaypoint } from '../../lab3d/sekeloaPlayerAccess';
import { PERTAMINA_PUMPS } from '../../lab3d/fuelStations';
import { getDipatiUkurStorefrontLots } from '../../lab3d/dipatiUkurStorefrontLayout';
import { roadHalfWidthAt, DU_FORK_HALF_WIDTH, isDuBoulevard, isDuSouthTaper, isJuandaApproach } from '../../lab3d/bandungRoadPaths';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Minus,
  Navigation,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Scan,
  Search,
  X,
} from 'lucide-react';
import { useMobileLayout } from '../../hooks/useMobileLayout';
import type { WorldLocation } from '../../lab3d/betuahLayout';
import {
  COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
  COURTYARD_UPPER_Y,
  DIPATI_UKUR_SHIFT_X,
  KAMPUS_DAGO_FRONT_SHIFT_Z,
  UNIKOM_BASEMENT_PLAN,
  UNIKOM_BASEMENT_STAIR_BOUNDS,
} from '../../lab3d/labLayout';
import { MONJU_SITE_DRIVES, MONJU_SITE_LAWNS, MONJU_SITE_PLAZA } from '../../lab3d/monjuSitePlan';
import kamdagPlan from '../../lab3d/kamdagPlan.json';
import {
  isOnKamdagDeck, kamdagCodeLabs, kamdagParking, kamdagStairs, onKamdagLane, onKamdagPaving,
} from '../../lab3d/kamdagLayout';
import { closestFloor, inForklik } from '../../lab3d/forklikFloors';
import {
  BANDUNG_BUILDING_FOOTPRINTS,
  DAGO_SHOE_SHOP,
  DAGO_PARK,
  DAGO_SIDE_STREETS,
  BANDUNG_LANDMARKS,
  KAMDAG_PASSAGE,
  BANDUNG_NODES,
  SIMPANG_DAGO_MCDONALDS, SIMPANG_DAGO_TOWER, SIMPANG_DAGO_RADIUS,
  BANDUNG_ROADS, BANDUNG_ROAD_SEGMENTS, BANDUNG_ROAD_PATHS,
  BORROMEUS_COMPOUND_ZONES,
  DISTRICT_DRIVEWAYS,
  DISTRICT_GARDENS,
  MONJU_CENTER_POS,
  MONJU_COMPOUND_ZONES, monjuSitePoint,
  MONJU_SOUTH_POOL_POS,
  UNPAD_COMPOUND_ZONES,
  UNPAD_FOUNTAIN_POS,
  computeGpsTurnDirection,
  computeRouteLengthMeters,
  findShortestRoadRoute,
  getBandungRoadZoneLabel,
  northUpMapToWorld,
  roundGpsRouteCorners,
  snapPointToRoadSegment,
  worldToNorthUpMap,
  type GpsTurnDirection,
} from '../../lab3d/BandungRoadNetwork';
import { useMultiplayerStore } from '../../multiplayer/useMultiplayerStore';
import { useLabStore } from '../../store';
import { useFuelStore } from '../../store/useFuelStore';
import {
  drawGtaBlipSprite,
  getGtaBlipUrl,
  preloadGtaBlipSprites,
  type GtaBlipSpriteId,
} from './gtaBlipSprites';
import { LocationRevealCard } from './LocationRevealCard';

const duLots = getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS);
const variableWidthSegments = BANDUNG_ROAD_SEGMENTS.filter(seg => isJuandaApproach(seg) || isDuBoulevard(seg) || isDuSouthTaper(seg) ||
  seg.fromNodeId === 'DU_BEBEK_ALI' || seg.toNodeId === 'DU_BEBEK_ALI');
const roadOutlines = BANDUNG_ROADS.map(road => ({
  road,
  points: BANDUNG_ROAD_SEGMENTS.filter(seg => seg.roadId === road.id).flatMap(seg => BANDUNG_ROAD_PATHS.paths.get(seg)!),
}));

export const RADAR_TILT_PERSPECTIVE_PX = 340;
export const RADAR_TILT_DEG = 22;
export const RADAR_TILT_SCALE = 1.22;

export interface SmoothMapCameraState {
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  zoom: number;
  targetZoom: number;
  velX: number;
  velZ: number;
}

/**
 * Advances the full-screen map camera at 60fps with exponential zoom/pan damping
 * and kinetic drag inertia. Returns true while the camera is still in motion.
 */
export function stepSmoothMapCamera(
  cam: SmoothMapCameraState,
  dtSec: number,
  isDragging: boolean
): boolean {
  const dt = Math.min(Math.max(dtSec, 0.001), 0.05);
  let moving = false;

  if (!isDragging && (Math.abs(cam.velX) > 0.05 || Math.abs(cam.velZ) > 0.05)) {
    cam.targetX += cam.velX * dt;
    cam.targetZ += cam.velZ * dt;
    const friction = Math.exp(-7.5 * dt);
    cam.velX *= friction;
    cam.velZ *= friction;
    if (Math.abs(cam.velX) <= 0.05) cam.velX = 0;
    if (Math.abs(cam.velZ) <= 0.05) cam.velZ = 0;
    moving = true;
  }

  const zoomAlpha = 1 - Math.exp(-13 * dt);
  const panAlpha = isDragging ? 1 - Math.exp(-36 * dt) : 1 - Math.exp(-13 * dt);

  const dzoom = cam.targetZoom - cam.zoom;
  if (Math.abs(dzoom) > 0.0008) {
    cam.zoom += dzoom * zoomAlpha;
    moving = true;
  } else if (cam.zoom !== cam.targetZoom) {
    cam.zoom = cam.targetZoom;
    moving = true;
  }

  const dx = cam.targetX - cam.x;
  const dz = cam.targetZ - cam.z;
  if (Math.hypot(dx, dz) > 0.03) {
    cam.x += dx * panAlpha;
    cam.z += dz * panAlpha;
    moving = true;
  } else if (cam.x !== cam.targetX || cam.z !== cam.targetZ) {
    cam.x = cam.targetX;
    cam.z = cam.targetZ;
    moving = true;
  }

  return moving;
}

export function projectTiltedRadarPoint(
  x: number,
  y: number,
  cx: number,
  cy: number,
  tilted: boolean
): { x: number; y: number; scale: number } {
  if (!tilted) {
    return { x, y, scale: 1 };
  }
  const dx = x - cx;
  const dy = y - cy;
  const rad = (RADAR_TILT_DEG * Math.PI) / 180;
  const z = dy * RADAR_TILT_SCALE * Math.sin(rad);
  const denom = Math.max(40, RADAR_TILT_PERSPECTIVE_PX - z);
  const persp = RADAR_TILT_PERSPECTIVE_PX / denom;
  return {
    x: cx + dx * RADAR_TILT_SCALE * persp,
    y: cy + dy * RADAR_TILT_SCALE * Math.cos(rad) * persp,
    scale: persp,
  };
}

export interface PlayerMapTelemetry {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface GtaMinimapHudProps {
  getPlayerTelemetry: () => PlayerMapTelemetry | null;
}

interface RadarBlip {
  x: number;
  z: number;
  label: string;
  color: string;
  shape: 'square' | 'diamond' | 'circle';
  sprite: GtaBlipSpriteId;
  tint?: string;
  clampToEdge?: boolean;
}

type LegendCategory = 'ALL' | 'KAMPUS' | 'KULINER' | 'LAYANAN';

interface MapLegendItem extends RadarBlip {
  id: string;
  title: string;
  subtitle: string;
  category: Exclude<LegendCategory, 'ALL'>;
}

interface ActiveWaypoint {
  x: number;
  z: number;
  label: string;
}

const LEGEND_CATEGORY_TABS: readonly { value: LegendCategory; label: string }[] = [
  { value: 'ALL', label: 'Semua' },
  { value: 'KAMPUS', label: 'Kampus' },
  { value: 'KULINER', label: 'Kuliner' },
  { value: 'LAYANAN', label: 'Layanan' },
];

const CATEGORY_VISUALS: Readonly<
  Record<Exclude<LegendCategory, 'ALL'>, { color: string; shape: RadarBlip['shape']; label: string }>
> = {
  KAMPUS: { color: '#1d4ed8', shape: 'square', label: 'Kampus' },
  KULINER: { color: '#b45309', shape: 'circle', label: 'Kuliner' },
  LAYANAN: { color: '#0f766e', shape: 'diamond', label: 'Layanan' },
};

// End each route in the drive aisle, clear of the dispenser and canopy posts.
const FUEL_STOPS: MapLegendItem[] = PERTAMINA_PUMPS.filter(p => p.number === 1).map(p => {
  const across = p.station === 'Sekeloa' ? -3.3 : 2.65;
  return {
    id: 'spbu-' + p.station.toLowerCase(),
    x: p.x + Math.cos(p.yaw) * across,
    z: p.z - Math.sin(p.yaw) * across,
    label: 'BBM',
    color: CATEGORY_VISUALS.LAYANAN.color,
    shape: 'diamond',
    sprite: 'radar_fuel',
    tint: '#fbbf24',
    title: 'SPBU Pertamina ' + p.station,
    subtitle: 'Isi bensin motor dan mobil',
    category: 'LAYANAN',
  };
});

const LAB_LEGEND_ITEMS: readonly MapLegendItem[] = [
  {
    id: 'lab-pc',
    x: 0,
    z: 0,
    label: 'PC',
    color: CATEGORY_VISUALS.KAMPUS.color,
    shape: CATEGORY_VISUALS.KAMPUS.shape,
    sprite: 'radar_laptop',
    tint: '#60a5fa',
    title: 'Lab Komputer UNIKOM',
    subtitle: 'Ruang praktikum BIOS & Windows 10',
    category: 'KAMPUS',
  },
  {
    id: 'smart-bldg',
    x: -68.0 + DIPATI_UKUR_SHIFT_X,
    z: -85.0,
    label: 'U',
    color: CATEGORY_VISUALS.KAMPUS.color,
    shape: CATEGORY_VISUALS.KAMPUS.shape,
    sprite: 'radar_office',
    tint: '#60a5fa',
    title: 'UNIKOM Smart Building',
    subtitle: 'Gedung Baru UNIKOM Jl. Dipati Ukur',
    category: 'KAMPUS',
  },
  {
    id: 'miracle-bni',
    x: -60.0 + DIPATI_UKUR_SHIFT_X,
    z: -40.0,
    label: 'M',
    color: CATEGORY_VISUALS.KAMPUS.color,
    shape: CATEGORY_VISUALS.KAMPUS.shape,
    sprite: 'radar_office',
    tint: '#60a5fa',
    title: 'Gedung Miracle & BNI',
    subtitle: 'Bank BNI UNIKOM, ATM 24 Jam & UTV',
    category: 'KAMPUS',
  },
  {
    id: 'tempat-hima',
    x: -16.7,
    z: 7.5,
    label: 'HM',
    color: CATEGORY_VISUALS.KAMPUS.color,
    shape: CATEGORY_VISUALS.KAMPUS.shape,
    sprite: 'radar_biker_clubhouse',
    tint: '#60a5fa',
    title: 'Tempat HIMA UNIKOM',
    subtitle: 'Sekretariat Himpunan Mahasiswa',
    category: 'KAMPUS',
  },
  {
    id: 'kampus-kelas',
    ...kamdagStairs,
    label: 'K',
    color: CATEGORY_VISUALS.KAMPUS.color,
    shape: CATEGORY_VISUALS.KAMPUS.shape,
    sprite: 'radar_office',
    tint: '#60a5fa',
    title: 'Kelas & WC Kampus Dago',
    subtitle: 'Tangga ruang kelas 201–204 dan WC',
    category: 'KAMPUS',
  },
  {
    id: 'kamdag',
    ...kamdagParking,
    label: 'K',
    color: CATEGORY_VISUALS.KAMPUS.color,
    shape: CATEGORY_VISUALS.KAMPUS.shape,
    sprite: 'radar_biker_clubhouse',
    tint: '#60a5fa',
    title: 'Kamdag UNIKOM',
    subtitle: 'Parkir motor dan pintu keluar Jl. Dago',
    category: 'KAMPUS',
  },
  {
    id: 'kamdag-codelabs',
    ...kamdagCodeLabs,
    label: 'C',
    color: CATEGORY_VISUALS.KAMPUS.color,
    shape: CATEGORY_VISUALS.KAMPUS.shape,
    sprite: 'radar_office',
    tint: '#60a5fa',
    title: 'UNIKOM CodeLabs',
    subtitle: 'Halaman dalam Kampus Dago',
    category: 'KAMPUS',
  },
  {
    id: 'warmindo-betuah',
    x: -54.0 + DIPATI_UKUR_SHIFT_X,
    z: -239.6,
    label: 'W',
    color: CATEGORY_VISUALS.KULINER.color,
    shape: CATEGORY_VISUALS.KULINER.shape,
    sprite: 'radar_pizza_this',
    tint: '#fbbf24',
    title: 'Warmindo Betuah',
    subtitle: 'Indomie, Kopi & Betuah Night Club',
    category: 'KULINER',
  },
  {
    id: 'warung-spg',
    x: -54.0 + DIPATI_UKUR_SHIFT_X,
    z: -21.0,
    label: 'S',
    color: CATEGORY_VISUALS.KULINER.color,
    shape: CATEGORY_VISUALS.KULINER.shape,
    sprite: 'radar_pizza_this',
    tint: '#fbbf24',
    title: 'Warung Nasi SPG',
    subtitle: 'Kuliner & Nasi Telor Lantai 2',
    category: 'KULINER',
  },
  {
    id: 'richeese-factory',
    x: -22.0 + DIPATI_UKUR_SHIFT_X,
    z: -135.2,
    label: 'RF',
    color: CATEGORY_VISUALS.KULINER.color,
    shape: CATEGORY_VISUALS.KULINER.shape,
    sprite: 'radar_pizza_this',
    tint: '#fbbf24',
    title: 'Richeese Factory',
    subtitle: 'Ayam Pedas & Drive-In Dipati Ukur',
    category: 'KULINER',
  },
  {
    id: 'tomoro-coffee',
    x: -23.0 + DIPATI_UKUR_SHIFT_X,
    z: -185.0,
    label: 'TC',
    color: CATEGORY_VISUALS.KULINER.color,
    shape: CATEGORY_VISUALS.KULINER.shape,
    sprite: 'radar_bar',
    tint: '#fbbf24',
    title: 'TOMORO COFFEE',
    subtitle: 'Kopi, Carport & Meenie Box',
    category: 'KULINER',
  },
  {
    id: 'fourcs-raraysae',
    x: -23.0 + DIPATI_UKUR_SHIFT_X,
    z: -204.0,
    label: '4C',
    color: CATEGORY_VISUALS.KULINER.color,
    shape: CATEGORY_VISUALS.KULINER.shape,
    sprite: 'radar_bar',
    tint: '#fbbf24',
    title: "Four C's Cafe & RaraySae",
    subtitle: 'Kafe Teras & Studio Kecantikan',
    category: 'KULINER',
  },
  {
    id: 'kabobs-laundry',
    x: -51.0 + DIPATI_UKUR_SHIFT_X,
    z: -195.0,
    label: 'KB',
    color: CATEGORY_VISUALS.KULINER.color,
    shape: CATEGORY_VISUALS.KULINER.shape,
    sprite: 'radar_barber',
    tint: '#fbbf24',
    title: 'KABOBS, REZ & LaundryDay',
    subtitle: 'Kebab, Barber, Laundry & Kue Pukis',
    category: 'KULINER',
  },
  {
    id: 'indomaret-85',
    x: -22.0 + DIPATI_UKUR_SHIFT_X,
    z: -153.2,
    label: 'ID',
    color: CATEGORY_VISUALS.LAYANAN.color,
    shape: CATEGORY_VISUALS.LAYANAN.shape,
    sprite: 'radar_crim_holdups',
    tint: '#4ade80',
    title: 'Indomaret Dipatiukur 85',
    subtitle: 'Point Coffee, ATM BCA & Yummy Choice',
    category: 'LAYANAN',
  },
  {
    id: 'calya-spg',
    x: -51 + DIPATI_UKUR_SHIFT_X,
    z: -11,
    label: 'C',
    color: '#ef4444',
    shape: CATEGORY_VISUALS.LAYANAN.shape,
    sprite: 'radar_level',
    tint: '#ef4444',
    title: 'Toyota Calya Merah',
    subtitle: 'Parkir awal · Gerbang Warung Nasi SPG',
    category: 'LAYANAN',
  },
  {
    id: 'unikommart',
    x: -23.9,
    z: -4.3,
    label: 'A',
    color: CATEGORY_VISUALS.LAYANAN.color,
    shape: CATEGORY_VISUALS.LAYANAN.shape,
    sprite: 'radar_crim_holdups',
    tint: '#4ade80',
    title: 'Unikommart (Alfamart)',
    subtitle: 'Minimarket & Gazebo Nongkrong',
    category: 'LAYANAN',
  },
  {
    id: 'halte-tmb',
    x: -30.5 + DIPATI_UKUR_SHIFT_X,
    z: -72.0,
    label: 'H',
    color: CATEGORY_VISUALS.LAYANAN.color,
    shape: CATEGORY_VISUALS.LAYANAN.shape,
    sprite: 'radar_bus',
    tint: '#38bdf8',
    title: 'Halte TMB UNIKOM',
    subtitle: 'Trans Metro Bandung Koridor DU',
    category: 'LAYANAN',
  },
  {
    id: 'ojol-zone',
    x: -31.2 + DIPATI_UKUR_SHIFT_X,
    z: -30.5,
    label: 'G',
    color: CATEGORY_VISUALS.LAYANAN.color,
    shape: CATEGORY_VISUALS.LAYANAN.shape,
    sprite: 'radar_gang_bike',
    tint: '#4ade80',
    title: 'Titik Jemput Ojol',
    subtitle: 'Pangkalan Gojek / Grab / Maxim',
    category: 'LAYANAN',
  },
  {
    id: 'hits-radio',
    x: -16.6,
    z: 18.2,
    label: 'R',
    color: CATEGORY_VISUALS.LAYANAN.color,
    shape: CATEGORY_VISUALS.LAYANAN.shape,
    sprite: 'radar_music_studio',
    tint: '#fde047',
    title: 'Gedung Hits Radio 103.9',
    subtitle: 'Studio Radio Bandung',
    category: 'LAYANAN',
  },
  {
    id: 'betuah-portal',
    x: -11.4,
    z: 32.8,
    label: 'B',
    color: CATEGORY_VISUALS.LAYANAN.color,
    shape: CATEGORY_VISUALS.LAYANAN.shape,
    sprite: 'radar_bat_club_property',
    tint: '#6ee5b5',
    title: 'Portal Warmindo Betuah',
    subtitle: 'Teleport ke Warmindo Betuah & Club',
    category: 'LAYANAN',
  },
  ...FUEL_STOPS,
  ...BANDUNG_LANDMARKS.map((lm) => {
    const hospital = ['rs-borromeus', 'borromeus-igd', 'rs-pasundan', 'rsgm-unpad'].includes(lm.id);
    const sprite: GtaBlipSpriteId = lm.id === DAGO_SHOE_SHOP.id ? 'radar_high_heel' : hospital
      ? 'radar_hospital'
      : lm.category === 'KULINER'
        ? 'radar_pizza_this'
        : lm.category === 'KAMPUS'
          ? 'radar_office'
          : 'radar_level';
    const tint = hospital
      ? '#f87171'
      : lm.category === 'KULINER'
        ? '#fbbf24'
        : lm.category === 'KAMPUS'
          ? '#60a5fa'
          : '#e2e8f0';
    return {
      id: lm.id,
      x: lm.x,
      z: lm.z,
      label: lm.label,
      color: CATEGORY_VISUALS[lm.category].color,
      shape: CATEGORY_VISUALS[lm.category].shape,
      sprite,
      tint,
      title: lm.title,
      subtitle: lm.subtitle,
      category: lm.category,
    };
  }),
];

const BETUAH_LEGEND_ITEMS: readonly MapLegendItem[] = [
  {
    id: 'lab-portal',
    x: 40.0,
    z: 6.0,
    label: 'L',
    color: CATEGORY_VISUALS.LAYANAN.color,
    shape: CATEGORY_VISUALS.LAYANAN.shape,
    sprite: 'radar_safehouse',
    tint: '#4ade80',
    title: 'Portal Kembali ke Lab',
    subtitle: 'Kembali ke Kampus Dago UNIKOM',
    category: 'LAYANAN',
  },
  {
    id: 'betuah-kasir',
    x: 36.2,
    z: 1.0,
    label: 'K',
    color: CATEGORY_VISUALS.KULINER.color,
    shape: CATEGORY_VISUALS.KULINER.shape,
    sprite: 'radar_pizza_this',
    tint: '#fbbf24',
    title: 'Kasir Warmindo Betuah',
    subtitle: 'Pesan Indomie, Es Teh & Kopi',
    category: 'KULINER',
  },
  {
    id: 'betuah-unikom',
    x: 127.0,
    z: -2.0,
    label: 'U',
    color: CATEGORY_VISUALS.KAMPUS.color,
    shape: CATEGORY_VISUALS.KAMPUS.shape,
    sprite: 'radar_office',
    tint: '#60a5fa',
    title: 'Plaza Gedung UNIKOM',
    subtitle: 'Area seberang Warmindo Betuah',
    category: 'KAMPUS',
  },
];

/**
 * Transforms world XZ coordinates into heading-up player-centric radar local axes
 * aligned with Three.js forward `(-sin(yaw), -cos(yaw))`.
 */
export function worldToRadarLocal(
  wx: number,
  wz: number,
  px: number,
  pz: number,
  yaw: number
): { right: number; forward: number } {
  const dx = wx - px;
  const dz = wz - pz;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    right: dx * cos - dz * sin,
    forward: -dx * sin - dz * cos,
  };
}

/**
 * Computes a road-aligned GPS polyline between the player and an active waypoint
 * along Jl. Dipati Ukur and the Kampus Dago gate driveway.
 */
export function computeGpsRoutePoints(
  px: number,
  pz: number,
  wx: number,
  wz: number
): Array<{ x: number; z: number }> {
  return findShortestRoadRoute(px, pz, wx, wz);
}

function getCardinalHeading(yaw: number): string {
  // yaw = 0 faces North (-Z), +PI/2 faces West (-X), -PI/2 faces East (+X)
  const deg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ['U', 'TL', 'T', 'TG', 'S', 'BD', 'B', 'BL'];
  return dirs[Math.round(deg / 45) % 8];
}

/**
 * Returns the live street/district/zone badge label for the player's
 * current world coordinates across Kampus Dago UNIKOM, Jl. Dipati Ukur, and Warmindo Betuah.
 */
export function getMinimapZoneLabel(
  location: WorldLocation,
  x: number,
  y: number,
  z: number,
  betuahFloor: number,
  betuahInClub: boolean
): string {
  if (location === 'BETUAH') {
    if (betuahInClub) return 'BETUAH NIGHT CLUB';
    if (x >= 110) return 'PLAZA GEDUNG UNIKOM';
    if (z >= 6.2) return 'JL. DIPATI UKUR';
    return betuahFloor === 2 ? 'WARMINDO BETUAH · L2' : 'WARMINDO BETUAH · L1';
  }
  const sx = DIPATI_UKUR_SHIFT_X;

  if (x <= -45.0 + sx && ((z >= -246.0 && z <= -233.5) || (z >= -267.0 && z <= -252.0))) {
    return 'WARMINDO BETUAH · L1';
  }
  if (x >= -29.8 + sx && x <= -12.0 + sx && z >= -161.5 && z <= -145.0) {
    return 'INDOMARET DIPATIUKUR 85';
  }
  if (x >= -29.8 + sx && x <= -12.0 + sx && z > -145.0 && z <= -125.0) {
    return 'RICHEESE FACTORY';
  }
  if (x >= -31.5 + sx && x <= -14.0 + sx && z >= -194.0 && z <= -177.7) {
    return 'TOMORO COFFEE';
  }
  if (x >= -31.5 + sx && x <= -14.0 + sx && z >= -216.0 && z < -194.0) {
    return "FOUR C'S & RARAYSAE";
  }
  if (x >= -32.0 + sx && x <= -11.0 + sx && z >= -124.5 && z <= -114.0) {
    return 'JL. RADEN PATAH';
  }
  if (inForklik(x,z)) {
    const level = closestFloor(y);
    return level === 1 ? 'FORKLIK · L1' : 'FORKLIK BILIAR · L' + level;
  }
  if (x >= -5.4 && x <= 5.4 && z >= -7.6 && z <= 7.6) {
    return 'LAB KOMPUTER UNIKOM';
  }
  if (x >= -29.8 + sx && x <= -13.2 && z >= -11.8 && z <= 3.4) {
    return 'UNIKOMMART (ALFAMART)';
  }
  if (x <= -60.0 + sx && z >= -64.0 && z <= -46.5 && y < COURTYARD_UPPER_Y + 0.5) {
    if (x >= -74.2 + sx && z >= -61.2 && z <= -56.0) {
      return 'LORONG BAWAH · MIRACLE';
    }
    return 'PELATARAN MIRACLE · UNIKOM';
  }
  if (x <= -56.0 + sx && z >= -122.0 && z <= -60.0 && y < COURTYARD_UPPER_Y + 0.5) {
    // B1 sub-zones follow the shared floor plan (street space: planX = worldX - DIPATI_UKUR_SHIFT_X)
    const planX = x - sx;
    const { canteen, liftLobby, ropeLine } = UNIKOM_BASEMENT_PLAN;
    const stair = UNIKOM_BASEMENT_STAIR_BOUNDS;
    if (planX >= canteen.minSx && planX <= canteen.maxSx && z >= canteen.minZ && z <= canteen.maxZ) {
      return 'UNIKOM CANTEEN · B1';
    }
    // Lift 4/5 core plus its apron, out to the rope line of the pedestrian zone
    if (planX >= liftLobby.minSx && planX <= ropeLine.sx && z >= liftLobby.minZ && z <= liftLobby.maxZ) {
      return 'LIFT 4 & 5 · B1';
    }
    if (
      planX >= stair.minSx &&
      planX <= stair.topLandingMaxSx &&
      z >= stair.upperMinZ &&
      z <= stair.lowerMaxZ
    ) {
      return 'TANGGA · B1';
    }
    return 'BASEMENT B1 · SMART BLDG';
  }
  if (x <= -47.0 + sx && z <= -25.0 && z >= -122.0) {
    return 'GEDUNG UNIKOM · SMART BLDG';
  }
  if (x <= -29.6 + sx && z >= -270.0 && z <= 86.0) {
    return 'JL. DIPATI UKUR';
  }
  if (x >= -20.5 && x <= -12.8 && z >= 11.8 && z <= 24.6) {
    return 'GEDUNG HITS RADIO 103.9';
  }
  if (y >= 4.2 && isOnKamdagDeck(x, z)) {
    if (x < kamdagPlan.wc[1] && z > kamdagPlan.wc[2] + 2.35) return 'WC LANTAI 2 · KAMPUS DAGO';
    return 'KELAS L2 · PASCA SARJANA';
  }
  if (x >= kamdagPlan.ramp.start && onKamdagLane(x, z, 3.8)) return 'KAMDAG · PINTU JL. DAGO';
  if (onKamdagPaving(x, z)) return 'KAMDAG · PARKIR MOTOR';
  if (x >= -26.0 && x <= 46.0 && z >= 33.4 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z && z <= 68.0) {
    return 'LAPANG PARKIR · KAMPUS DAGO';
  }
  if (x >= -11.8 && x <= -7.4 && z >= -1.8 && z <= 4.6) {
    return 'FOTOKOPI & KIOS KOPI';
  }
  const bandungZone = getBandungRoadZoneLabel(x, z);
  if (bandungZone) return bandungZone;
  return 'LUAR LAB · KAMPUS DAGO';
}

const LAB_MAP_BLIPS: readonly RadarBlip[] = [
  ...LAB_LEGEND_ITEMS.filter(item => item.id === DAGO_SHOE_SHOP.id || item.id === 'kamdag-codelabs'),
  ...FUEL_STOPS,
  { x: 0, z: 0, label: 'PC', color: CATEGORY_VISUALS.KAMPUS.color, shape: 'square', sprite: 'radar_laptop', tint: '#60a5fa', clampToEdge: true },
  { x: -11.4, z: 32.8, label: 'B', color: CATEGORY_VISUALS.LAYANAN.color, shape: 'diamond', sprite: 'radar_bat_club_property', tint: '#6ee5b5' },
  { x: -16.6, z: 18.2, label: 'R', color: CATEGORY_VISUALS.LAYANAN.color, shape: 'diamond', sprite: 'radar_music_studio', tint: '#fde047' },
  { x: -20.5, z: -4.3, label: 'A', color: CATEGORY_VISUALS.LAYANAN.color, shape: 'diamond', sprite: 'radar_crim_holdups', tint: '#4ade80' },
  { x: -68.0 + DIPATI_UKUR_SHIFT_X, z: -85.0, label: 'U', color: CATEGORY_VISUALS.KAMPUS.color, shape: 'square', sprite: 'radar_office', tint: '#60a5fa', clampToEdge: true },
  { x: -22.0 + DIPATI_UKUR_SHIFT_X, z: -153.2, label: 'ID', color: CATEGORY_VISUALS.LAYANAN.color, shape: 'diamond', sprite: 'radar_crim_holdups', tint: '#4ade80' },
  { x: -23.0 + DIPATI_UKUR_SHIFT_X, z: -185.0, label: 'TC', color: CATEGORY_VISUALS.KULINER.color, shape: 'circle', sprite: 'radar_bar', tint: '#fbbf24' },
  { x: -54.0 + DIPATI_UKUR_SHIFT_X, z: -239.6, label: 'W', color: CATEGORY_VISUALS.KULINER.color, shape: 'circle', sprite: 'radar_pizza_this', tint: '#fbbf24', clampToEdge: true },
];

const BETUAH_MAP_BLIPS: readonly RadarBlip[] = [
  { x: 40.0, z: 6.0, label: 'L', color: CATEGORY_VISUALS.LAYANAN.color, shape: 'diamond', sprite: 'radar_safehouse', tint: '#4ade80', clampToEdge: true },
  { x: 36.2, z: 1.0, label: 'K', color: CATEGORY_VISUALS.KULINER.color, shape: 'circle', sprite: 'radar_pizza_this', tint: '#fbbf24' },
  { x: 127.0, z: -2.0, label: 'U', color: CATEGORY_VISUALS.KAMPUS.color, shape: 'square', sprite: 'radar_office', tint: '#60a5fa', clampToEdge: true },
];

function clampScreenPointToBox(
  cx: number,
  cy: number,
  px: number,
  py: number,
  padX: number,
  padY: number,
  width: number,
  height: number
): { x: number; y: number; clamped: boolean } {
  const minX = padX;
  const maxX = width - padX;
  const minY = padY;
  const maxY = height - padY;

  if (px >= minX && px <= maxX && py >= minY && py <= maxY) {
    return { x: px, y: py, clamped: false };
  }

  const dx = px - cx;
  const dy = py - cy;
  const halfW = Math.max(1, cx - padX);
  const halfH = Math.max(1, cy - padY);
  const scaleT = Math.min(
    Math.abs(dx) > 1e-4 ? halfW / Math.abs(dx) : Infinity,
    Math.abs(dy) > 1e-4 ? halfH / Math.abs(dy) : Infinity
  );
  return {
    x: cx + dx * scaleT,
    y: cy + dy * scaleT,
    clamped: true,
  };
}

function drawWorldBuilding(
  ctx: CanvasRenderingContext2D,
  minX: number,
  minZ: number,
  maxX: number,
  maxZ: number,
  fill = '#233b3e',
  stroke = '#091819'
) {
  const w = maxX - minX;
  const h = maxZ - minZ;
  // Crisp GTA V architectural drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(minX + 0.9, minZ + 0.9, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(minX, minZ, w, h);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 0.7;
  ctx.strokeRect(minX, minZ, w, h);
}

function drawLabWorldLayer(
  ctx: CanvasRenderingContext2D,
  cull?: { x: number; z: number; radius: number }
) {
  const sx = DIPATI_UKUR_SHIFT_X;

  // 0. Expanded Real-Life Bandung Dago-Dipati Ukur Monochrome GTA V City Blocks & Road Network
  // Subtle RS Santo Borromeus, UNPAD & Monumen Perjuangan satellite site plans (parking aprons & lawns)
  const tamanZones = MONJU_COMPOUND_ZONES.filter(zone => zone.id.startsWith('monju-taman1-'));
  for (const zones of [BORROMEUS_COMPOUND_ZONES, UNPAD_COMPOUND_ZONES, tamanZones, DISTRICT_GARDENS, DISTRICT_DRIVEWAYS]) {
    for (let i = 0; i < zones.length; i += 1) {
      const z = zones[i];
      if (
        cull &&
        (Math.abs(z.cx - cull.x) > cull.radius + z.width ||
          Math.abs(z.cz - cull.z) > cull.radius + z.depth)
      ) {
        continue;
      }
      ctx.save();
      ctx.translate(z.cx, z.cz);
      ctx.rotate(-z.rotY);
      ctx.fillStyle = z.kind === 'PARKING' ? '#1e2022' : '#173e37';
      ctx.fillRect(-z.width * 0.5, -z.depth * 0.5, z.width, z.depth);
      ctx.restore();
    }
  }
  if (!cull || Math.hypot(cull.x - MONJU_CENTER_POS.x, cull.z - MONJU_CENTER_POS.z) < cull.radius + 200) {
    const trace = (points: readonly (readonly [number, number])[]) => {
      ctx.beginPath();
      for (const [index, [east, south]] of points.entries()) {
        const { x, z } = monjuSitePoint(east, south);
        if (index === 0) ctx.moveTo(x, z); else ctx.lineTo(x, z);
      }
    };
    ctx.save();
    ctx.fillStyle = '#173e37';
    for (const outline of MONJU_SITE_LAWNS) {
      trace(outline);
      ctx.fill();
    }
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#31383a';
    for (const { points, width } of MONJU_SITE_DRIVES) {
      trace(points);
      ctx.lineWidth = width;
      ctx.stroke();
    }
    trace(MONJU_SITE_PLAZA);
    ctx.fillStyle = '#535553';
    ctx.fill();
    ctx.restore();
  }

  // Iconic UNPAD circular front fountain roundabout on 2D map
  if (
    !cull ||
    (Math.abs(UNPAD_FOUNTAIN_POS.x - cull.x) <= cull.radius + 14 &&
      Math.abs(UNPAD_FOUNTAIN_POS.z - cull.z) <= cull.radius + 14)
  ) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(UNPAD_FOUNTAIN_POS.x, UNPAD_FOUNTAIN_POS.z, 8.8, 0, Math.PI * 2);
    ctx.fillStyle = '#1a4038';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(UNPAD_FOUNTAIN_POS.x, UNPAD_FOUNTAIN_POS.z, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = '#2a4552';
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }
  // West Juanda side streets and the compass plaza opposite BCA Dago.
  for (const lane of DAGO_SIDE_STREETS) {
    if (cull && Math.hypot(lane.front.x - cull.x, lane.front.z - cull.z) > cull.radius + lane.parcel.depth + 8) continue;
    ctx.save();
    ctx.translate(lane.front.x, lane.front.z);
    ctx.rotate(-lane.rotY);
    ctx.fillStyle = '#424649';
    ctx.fillRect(-lane.width / 2, -lane.parcel.depth, lane.width, lane.parcel.depth + 6.7);
    ctx.restore();
  }
  const park = DAGO_PARK;
  if (!cull || Math.hypot(park.front.x - cull.x, park.front.z - cull.z) <= cull.radius + 44) {
    const plaza = park.plaza!;
    ctx.save();
    ctx.translate(park.front.x, park.front.z);
    ctx.rotate(-park.rotY);
    ctx.fillStyle = '#1a4038';
    ctx.fillRect(-park.parcel.width / 2, -park.parcel.depth, park.parcel.width, park.parcel.depth);
    ctx.beginPath();
    ctx.arc(0, -plaza.y, plaza.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#42474a';
    ctx.fill();
    ctx.strokeStyle = '#81938d';
    ctx.lineWidth = .75;
    ctx.stroke();
    ctx.restore();
  }
  // Iconic Monumen Perjuangan circular amphitheater + 5-blade monument silhouette on 2D map
  if (
    !cull ||
    (Math.abs(MONJU_CENTER_POS.x - cull.x) <= cull.radius + 48 &&
      Math.abs(MONJU_CENTER_POS.z - cull.z) <= cull.radius + 48)
  ) {
    ctx.save();
    // Outer amphitheater apron
    ctx.beginPath();
    ctx.arc(MONJU_CENTER_POS.x, MONJU_CENTER_POS.z, 43.5, 0, Math.PI * 2);
    ctx.fillStyle = '#26282b';
    ctx.fill();
    // Stepped circular concrete amphitheater rings
    ctx.beginPath();
    ctx.arc(MONJU_CENTER_POS.x, MONJU_CENTER_POS.z, 29.8, 0, Math.PI * 2);
    ctx.fillStyle = '#3c3f44';
    ctx.fill();
    ctx.strokeStyle = '#52565c';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // Dark basalt inner ceremonial court
    ctx.beginPath();
    ctx.arc(MONJU_CENTER_POS.x, MONJU_CENTER_POS.z, 18.4, 0, Math.PI * 2);
    ctx.fillStyle = '#181a1d';
    ctx.fill();
    // 5 curved white bamboo-shoot blade arcs
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (const [startDeg, endDeg] of [
      [58, 122],
      [152, 200],
      [-20, 28],
      [212, 252],
      [-72, -32],
    ] as const) {
      ctx.beginPath();
      ctx.arc(
        MONJU_CENTER_POS.x,
        MONJU_CENTER_POS.z,
        10.2,
        (startDeg * Math.PI) / 180,
        (endDeg * Math.PI) / 180
      );
      ctx.stroke();
    }
    ctx.restore();
  }
  // Taman 1 Monumen Perjuangan circular green reflecting fountain pool on 2D map
  if (
    !cull ||
    (Math.abs(MONJU_SOUTH_POOL_POS.x - cull.x) <= cull.radius + 20 &&
      Math.abs(MONJU_SOUTH_POOL_POS.z - cull.z) <= cull.radius + 20)
  ) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(MONJU_SOUTH_POOL_POS.x, MONJU_SOUTH_POOL_POS.z, 16.8, 0, Math.PI * 2);
    ctx.fillStyle = '#282a2d';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(MONJU_SOUTH_POOL_POS.x, MONJU_SOUTH_POOL_POS.z, 8.6, 0, Math.PI * 2);
    ctx.fillStyle = '#1f4433';
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  }

  // The walk-in store replaces an OSM footprint. Keep its parking apron open.
  const shop = DAGO_SHOE_SHOP;
  ctx.save();
  ctx.translate(shop.front.x, shop.front.z);
  ctx.rotate(-shop.rotY);
  ctx.fillStyle = '#305451';
  ctx.strokeStyle = '#091819';
  ctx.lineWidth = .7;
  ctx.fillRect(-shop.parcel.width / 2, -shop.parcel.depth, shop.parcel.width, shop.parcel.depth - 7);
  ctx.strokeRect(-shop.parcel.width / 2, -shop.parcel.depth, shop.parcel.width, shop.parcel.depth - 7);
  ctx.restore();
  for (const b of BANDUNG_BUILDING_FOOTPRINTS) {
    if (
      cull &&
      (Math.abs(b.cx - cull.x) > cull.radius + b.width ||
        Math.abs(b.cz - cull.z) > cull.radius + b.depth)
    ) {
      continue;
    }
    ctx.save();
    ctx.translate(b.cx, b.cz);
    ctx.rotate(-b.rotY);
    ctx.fillStyle =
      b.kind === 'CAMPUS'
        ? '#35373a'
        : b.kind === 'HOSPITAL'
          ? '#3a3c3f'
          : '#263f42';
    ctx.fillRect(-b.width * 0.5, -b.depth * 0.5, b.width, b.depth);
    ctx.strokeStyle = '#091819';
    ctx.lineWidth = 0.75;
    ctx.strokeRect(-b.width * 0.5, -b.depth * 0.5, b.width, b.depth);
    ctx.restore();
  }

  const tower = SIMPANG_DAGO_TOWER;
  const mcd = SIMPANG_DAGO_MCDONALDS;
  drawWorldBuilding(ctx, tower.x - 8, tower.z - 14, tower.x + 8, tower.z + 14, '#393c41');
  drawWorldBuilding(ctx, mcd.x - 5.6, mcd.z - 7.2, mcd.x + 5.6, mcd.z + 7.2, '#393c41');

  // 1:1 Detailed Akhbar-to-ITHB Jl. Dipati Ukur strip footprints (Dokter Gigi -> Gadai -> OXVA -> Pecenongan 78 -> ITHB Campus)
  if (!cull || (Math.abs(-54 - cull.x) <= cull.radius + 32 && Math.abs(-312 - cull.z) <= cull.radius + 70)) {
    // Segment 1 straight row (Dokter Gigi, Baso Aci Tulang Muda, Es Teler 88, Gadai Elektronik)
    drawWorldBuilding(ctx, -58.8, -281.8, -51.2, -252.8, '#2c2e31');
    // Segment 2 angled row along DU_BETUAH_S -> DU_MULTATULI (OXVA -> Pecenongan 78 + ITHB Neoclassical & Green Glass Tower)
    ctx.save();
    ctx.translate(-50.1, -282.0);
    ctx.rotate(0.07815);
    // Ruko strip (OXVA -> Martabak Pecenongan 78)
    ctx.fillStyle = '#2c2e31';
    ctx.fillRect(-12.2, -36.0, 9.8, 36.0);
    ctx.strokeStyle = '#091819';
    ctx.lineWidth = 0.75;
    ctx.strokeRect(-12.2, -36.0, 9.8, 36.0);
    // ITHB diamond-paved forecourt
    ctx.fillStyle = '#232528';
    ctx.fillRect(-8.4, -88.0, 8.2, 52.0);
    // ITHB Neoclassical Main Building & Kampus Harapan Bangsa Green-Glass Tower
    ctx.fillStyle = '#383b3f';
    ctx.fillRect(-21.2, -68.0, 13.0, 31.8);
    ctx.strokeRect(-21.2, -68.0, 13.0, 31.8);
    ctx.fillStyle = '#313d3c';
    ctx.fillRect(-21.2, -88.0, 13.2, 20.0);
    ctx.strokeRect(-21.2, -88.0, 13.2, 20.0);
    ctx.restore();
  }
  // 1:1 Continuation footprints: ITHB South End -> Indomaret 80A -> Vilour 76A -> Makaroni Ngehe 76
  if (!cull || (Math.abs(-54 - cull.x) <= cull.radius + 36 && Math.abs(-400 - cull.z) <= cull.radius + 46)) {
    ctx.save();
    ctx.translate(-42.5, -373.62);
    ctx.rotate(-0.24704);
    // Forecourt aprons
    ctx.fillStyle = '#232528';
    ctx.fillRect(-6.5, -56.5, 6.2, 60.0);
    // ITHB South Wing + Warmindo + Indomaret 80A
    ctx.fillStyle = '#34373b';
    ctx.fillRect(-16.2, -22.5, 10.2, 26.0);
    ctx.strokeStyle = '#091819';
    ctx.lineWidth = 0.75;
    ctx.strokeRect(-16.2, -22.5, 10.2, 26.0);
    // Vilour Red-Brick Building (76A) + Apotek Nusa Indah / Gokil Zone / Makaroni Ngehe (76)
    ctx.fillStyle = '#2c2e31';
    ctx.fillRect(-15.8, -56.5, 9.8, 34.0);
    ctx.strokeRect(-15.8, -56.5, 9.8, 34.0);
    ctx.restore();
  }
  // 1:1 Hotel NEO Dipatiukur (by ASTON) footprint & parking forecourt immediately South of Makaroni Ngehe
  if (!cull || (Math.abs(-68 - cull.x) <= cull.radius + 36 && Math.abs(-452 - cull.z) <= cull.radius + 42)) {
    ctx.save();
    ctx.translate(-42.5, -373.62);
    ctx.rotate(-0.24704);
    ctx.fillStyle = '#232528';
    ctx.fillRect(-6.8, -104.5, 6.6, 48.0);
    ctx.fillStyle = '#383c42';
    ctx.fillRect(-20.8, -104.0, 14.4, 47.5);
    ctx.strokeStyle = '#091819';
    ctx.lineWidth = 0.75;
    ctx.strokeRect(-20.8, -104.0, 14.4, 47.5);
    ctx.restore();
  }
  // 1:1 Zero Scale + Pasteur Trans Glass Arcade + Jl. Sekeloa Corner Warung footprints
  if (!cull || (Math.abs(-78 - cull.x) <= cull.radius + 36 && Math.abs(-508 - cull.z) <= cull.radius + 45)) {
    ctx.save();
    ctx.translate(-42.5, -373.62);
    ctx.rotate(-0.24704);
    ctx.fillStyle = '#232528';
    ctx.fillRect(-6.8, -145.6, 6.6, 41.1);
    // Zero Scale + Pasteur Trans 2-story dark-blue glass arcade
    ctx.fillStyle = '#303842';
    ctx.fillRect(-18.6, -136.0, 12.6, 31.5);
    ctx.strokeStyle = '#091819';
    ctx.lineWidth = 0.75;
    ctx.strokeRect(-18.6, -136.0, 12.6, 31.5);
    // South corner Warung Sekeloa
    ctx.fillStyle = '#2c2e31';
    ctx.fillRect(-9.2, -165.8, 5.8, 6.2);
    ctx.strokeRect(-9.2, -165.8, 5.8, 6.2);
    ctx.restore();
  }
  // 1:1 Jl. Sekeloa -> Service HP -> d'BestO -> Print/Copy -> Graha 68 (Orins) -> Vapeboss & Optik Rizki Eye+
  if (!cull || (Math.abs(-96 - cull.x) <= cull.radius + 42 && Math.abs(-566 - cull.z) <= cull.radius + 48)) {
    ctx.save();
    ctx.translate(-79.96, -522.2);
    ctx.rotate(-0.29933);
    ctx.fillStyle = '#232528';
    ctx.fillRect(-6.6, -74.5, 6.4, 57.5);
    ctx.strokeStyle = '#091819';
    ctx.lineWidth = 0.75;
    for (const [rx, rz, rw, rd, fill] of [
      [-15.5, -27.5, 9.5, 10.0, '#2e3136'],
      [-16.5, -38.5, 10.5, 11.0, '#34373c'],
      [-16.8, -49.5, 10.8, 11.0, '#2f3439'],
      [-18.8, -62.5, 12.6, 13.0, '#383d46'],
      [-18.2, -73.8, 12.0, 11.3, '#333840'],
    ] as const) {
      ctx.fillStyle = fill;
      ctx.fillRect(rx, rz, rw, rd);
      ctx.strokeRect(rx, rz, rw, rd);
    }
    ctx.restore();
  }

  for (const lot of duLots) {
    if (cull && Math.hypot(lot.x - cull.x, lot.z - cull.z) > cull.radius + lot.depth + lot.width) continue;
    ctx.save();
    ctx.translate(lot.x, lot.z);
    ctx.rotate(-lot.yaw);
    ctx.fillStyle = '#333840';
    ctx.strokeStyle = '#091819';
    ctx.lineWidth = .55;
    ctx.fillRect(-lot.width / 2, -lot.depth, lot.width, lot.depth);
    ctx.strokeRect(-lot.width / 2, -lot.depth, lot.width, lot.depth);
    ctx.restore();
  }

  function drawVariableWidths(color: string, sidewalk: boolean, border = 0) {
    ctx.fillStyle = color;
    for (const seg of variableWidthSegments) {
      const path = BANDUNG_ROAD_PATHS.paths.get(seg)!;
      const extra = border + (sidewalk ? seg.sidewalkWidth : 0);
      ctx.beginPath();
      for (const side of [1, -1]) {
        for (let i = 0; i < path.length; i++) {
          const p = path[side > 0 ? i : path.length - 1 - i];
          const offset = side * (roadHalfWidthAt(seg, p.m) + extra);
          ctx.lineTo(p.x + p.nx * offset, p.z + p.nz * offset);
        }
      }
      ctx.fill();
      if (seg.toNodeId === 'DU_BEBEK_ALI') {
        ctx.beginPath();
        ctx.arc(seg.bx, seg.bz, DU_FORK_HALF_WIDTH + extra, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Pass 1: Heavy black GTA V road outer casing
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const { road, points } of roadOutlines) {
    if (road.isExistingDetailed || road.nodeIds.length < 2) continue;
    ctx.beginPath();
    for (const p of points) ctx.lineTo(p.x, p.z);
    ctx.strokeStyle = '#091819';
    ctx.lineWidth = road.width + road.sidewalkWidth * 2 + 2.4;
    ctx.stroke();
  }

  drawVariableWidths('#091819', true, 1.2);

  // Pass 2: Dark neutral sidewalk/shoulder band
  for (const { road, points } of roadOutlines) {
    if (road.isExistingDetailed || road.nodeIds.length < 2) continue;
    ctx.beginPath();
    for (const p of points) ctx.lineTo(p.x, p.z);
    ctx.strokeStyle = '#465859';
    ctx.lineWidth = road.width + road.sidewalkWidth * 2;
    ctx.stroke();
  }

  drawVariableWidths('#465859', true);

  // Pass 3: Signature GTA V high-contrast light-gray asphalt
  for (const { road, points } of roadOutlines) {
    if (road.isExistingDetailed || road.nodeIds.length < 2) continue;
    ctx.beginPath();
    for (const p of points) ctx.lineTo(p.x, p.z);
    ctx.strokeStyle =
      road.category === 'ARTERIAL'
        ? '#becdc3'
        : road.category === 'COLLECTOR'
          ? '#93aca8'
          : '#839994';
    ctx.lineWidth = road.width;
    ctx.stroke();
  }

  drawVariableWidths('#becdc3', false);
  ctx.beginPath();
  ctx.arc(BANDUNG_NODES.SIMPANG_DAGO.x, BANDUNG_NODES.SIMPANG_DAGO.z, SIMPANG_DAGO_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = '#becdc3';
  ctx.fill();

  // Pass 4: Subtle GTA V dual-carriageway center median split on major arterials
  for (const { road, points } of roadOutlines) {
    if (road.isExistingDetailed || road.nodeIds.length < 2 || road.dividerStyle === 'NONE') continue;
    ctx.beginPath();
    for (const p of points) ctx.lineTo(p.x, p.z);
    ctx.setLineDash([]);
    if (road.category === 'ARTERIAL') {
      ctx.strokeStyle = '#74918c';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = '#343537';
      ctx.lineWidth = 0.35;
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(52, 53, 55, 0.55)';
      ctx.lineWidth = 0.32;
      ctx.stroke();
    }
  }

  // Restrained GTA V urban greenery patches
  ctx.fillStyle = '#232821';
  ctx.fillRect(-31.8 + sx, -118, 3.2, 158);
  ctx.fillRect(-31.8 + sx, 50 + KAMPUS_DAGO_FRONT_SHIFT_Z, 3.2, 34);
  ctx.fillRect(-25.2, 23, 5.2, 10);
  ctx.fillRect(19.5, 40, 4.5, 16);
  ctx.fillRect(-30.0 + sx, -268.0, 16.0, 40.0);

  // Secondary matte concrete plazas & forecourts (darker than roadways)
  ctx.fillStyle = '#313336';
  ctx.fillRect(
    -25.0,
    33.6 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
    49.0,
    26.9 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z
  );
  ctx.fillRect(23.45, 39.8, 24.55, 17.5);
  ctx.fillRect(-13.0, 7.5, 33.6, 26.1 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z);
  ctx.fillRect(15.8, 27.6 + COURTYARD_RAMP_AND_CLASS_SHIFT_Z, 4.6, 6.0);
  ctx.fillRect(-29.8 + sx, -14.2, 6.6 - sx, 18.0);
  ctx.fillRect(-29.8 + sx, 3.6, 6.6 - sx, 7.0);
  ctx.fillRect(-29.8 + sx, 19.2, 13.0 - sx, 6.0);
  ctx.fillRect(-58.0 + sx, -120.0, 10.8, 94.0);
  ctx.fillRect(-51.6 + sx, -25.6, 4.4, 5.4);
  ctx.fillRect(-29.8 + sx, -145.2, 10.2, 20.0);
  ctx.fillRect(-29.8 + sx, -161.2, 10.4, 16.0);

  // Heavy black road curb casings for razor-sharp GTA V silhouette
  ctx.fillStyle = '#091819';
  ctx.fillRect(-46.4 + sx, -282, 15.6, 368);
  ctx.fillRect(-32.4 + sx, -124.8, 23.4, 11.2);
  ctx.fillRect(-32.4 + sx, 41.2 + KAMPUS_DAGO_FRONT_SHIFT_Z, 8.8 - sx, 8.8);

  // Sidewalks (dark neutral GTA V curb strip)
  ctx.fillStyle = '#465859';
  ctx.fillRect(-47.2 + sx, -282, 2.3, 366);
  ctx.fillRect(-32.1 + sx, -282, 2.3, 158.3);
  ctx.fillRect(-32.1 + sx, -114.7, 2.3, 156.7 + KAMPUS_DAGO_FRONT_SHIFT_Z);
  ctx.fillRect(-32.1 + sx, 49.2 + KAMPUS_DAGO_FRONT_SHIFT_Z, 2.3, 34.8);

  // Signature GTA V light-gray roadways: Jl. Dipati Ukur + Jl. Raden Patah + Kampus Dago driveway
  ctx.fillStyle = '#becdc3';
  ctx.fillRect(-44.9 + sx, -282, 12.8, 368);
  ctx.fillStyle = '#93aca8';
  ctx.fillRect(-32.1 + sx, -123.7, 22.1, 9.0);
  ctx.fillStyle = '#839994';
  ctx.fillRect(-32.1 + sx, 42.0 + KAMPUS_DAGO_FRONT_SHIFT_Z, 7.8 - sx, 7.2);

  // Muted subtle bike lane strip
  ctx.fillStyle = 'rgba(78, 96, 84, 0.35)';
  ctx.fillRect(-34.1 + sx, -280, 1.65, 321.5 + KAMPUS_DAGO_FRONT_SHIFT_Z);
  ctx.fillRect(-34.1 + sx, 50.0 + KAMPUS_DAGO_FRONT_SHIFT_Z, 1.65, 32.0);

  // Subtle zebra crossing stripes in front of UNIKOM Smart Building (z = -65.5)
  ctx.fillStyle = 'rgba(235, 235, 235, 0.42)';
  for (let i = 0; i < 12; i += 1) {
    ctx.fillRect(-44.3 + sx + i * 1.0, -67.7, 0.48, 4.4);
  }

  // Subtle GTA V dual-carriageway center median on Jl. Dipati Ukur & Jl. Raden Patah
  ctx.strokeStyle = '#74918c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-39.2 + sx, -278);
  ctx.lineTo(-39.2 + sx, -68.5);
  ctx.moveTo(-39.2 + sx, -62.5);
  ctx.lineTo(-39.2 + sx, 84);
  ctx.stroke();

  ctx.strokeStyle = '#343537';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(-39.2 + sx, -278);
  ctx.lineTo(-39.2 + sx, -68.5);
  ctx.moveTo(-39.2 + sx, -62.5);
  ctx.lineTo(-39.2 + sx, 84);
  ctx.moveTo(-31.5 + sx, -119.2);
  ctx.lineTo(-10.5 + sx, -119.2);
  ctx.stroke();

  // Kampus Dago & UNIKOM core buildings (disciplined GTA V monochrome charcoal footprints)
  drawWorldBuilding(ctx, -7.6, -7.6, 10.2, 7.55, '#3a3c3f'); // Lab Komputer UNIKOM
  drawWorldBuilding(ctx, -11.6, -1.6, -7.6, 4.5, '#233b3e'); // Fotokopi & Kios Kopi
  drawWorldBuilding(ctx, -23.2, 3.8, -10.2, 11.2, '#35373a'); // Tempat HIMA
  drawWorldBuilding(ctx, -23.3, 10.4, -20.2, 19.1, '#35373a');
  drawWorldBuilding(ctx, -22.4, 11.2, -9.0, 13.6, '#303235');
  drawWorldBuilding(ctx, -20.2, 13.6, -13.0, 19.1, '#3a3c3f'); // Hits Radio
  drawWorldBuilding(ctx, -16.8, 19.1, -13.0, 25.2, '#3a3c3f');
  drawWorldBuilding(ctx, -22.8, 25.2, -16.8, 36.8, '#35373a');
  drawWorldBuilding(ctx, -16.8, 25.2, -13.0, 31.8, '#233b3e'); // Pos Satpam
  drawWorldBuilding(ctx, -23.2, -13.4, -15.8, 3.6, '#3a3c3f'); // Unikommart
  drawWorldBuilding(ctx, -25.0, 3.6, -23.3, 10.4, '#2a2d28'); // HIMA Pergola
  // Solid roof silhouette with two recesses at the bridge and a stepped
  // CodeLabs facade. The lighter passage runs at ground level below it.
  ctx.save();
  ctx.fillStyle = '#35373a';
  for (const [u1, u2, v1, v2] of kamdagPlan.roofs) {
    ctx.fillRect(u1, v1, u2 - u1, v2 - v1);
  }
  for (const outline of kamdagPlan.streetRoofs) {
    ctx.beginPath();
    outline.forEach(([x, z], i) => i ? ctx.lineTo(x, z) : ctx.moveTo(x, z));
    ctx.closePath();
    ctx.fill();
  }
  const [u1, u2, v1, v2] = kamdagPlan.stairs;
  ctx.fillStyle = '#608aba';
  ctx.fillRect(u1, v1, u2 - u1, v2 - v1);
  ctx.restore();
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  KAMDAG_PASSAGE.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.z) : ctx.lineTo(p.x, p.z));
  ctx.strokeStyle = '#839994';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = '#43b9ea';
  ctx.lineWidth = .65;
  ctx.stroke();
  ctx.restore();

  // South Jl. Dipati Ukur West Ruko Row
  for (let rz = -7; rz <= 74; rz += 11) {
    drawWorldBuilding(ctx, -58.8 + sx, rz - 4.8, -47.5 + sx, rz + 4.8, '#233b3e');
  }
  drawWorldBuilding(ctx, -75.0 + sx, -25.0, -64.0 + sx, -10.0, '#303235');

  // South Jl. Dipati Ukur East heritage houses & blocks
  drawWorldBuilding(ctx, -26.0 + sx, 65.0 + KAMPUS_DAGO_FRONT_SHIFT_Z, -13.0 + sx, 81.0 + KAMPUS_DAGO_FRONT_SHIFT_Z, '#233b3e');
  drawWorldBuilding(ctx, -26.0 + sx, -26.5, -13.0 + sx, -15.0, '#233b3e');
  drawWorldBuilding(ctx, -29.3 + sx, -66.0, -17.9 + sx, -28.5, '#233b3e');
  drawWorldBuilding(ctx, -25.5 + sx, -89.4, -5.5 + sx, -70.0, '#323437');
  drawWorldBuilding(ctx, -28.54 + sx, JACKAL.entry.right, -20.8 + sx, -89.8, '#393c41'); // Circle K
  ctx.beginPath();
  ctx.moveTo(JACKAL.front + sx, JACKAL.north + JACKAL.cut);
  ctx.lineTo(JACKAL.front + sx + JACKAL.cut, JACKAL.north);
  ctx.lineTo(JACKAL.rear + sx, JACKAL.north);
  ctx.lineTo(JACKAL.rear + sx, JACKAL.south);
  ctx.lineTo(JACKAL.front + sx, JACKAL.south);
  ctx.closePath();
  ctx.fillStyle = '#323437';
  ctx.fill();
  ctx.stroke();

  // UNIKOM Complex (Warung SPG + Miracle + Smart Building)
  drawWorldBuilding(ctx, -61.6 + sx, -25.6, -51.6 + sx, -20.2, '#35373a');
  drawWorldBuilding(ctx, -88.0 + sx, -63.0, -55.0 + sx, -26.0, '#3a3c3f');
  drawWorldBuilding(ctx, -92.0 + sx, -119.0, -55.0 + sx, -64.0, '#3e4044');
  drawWorldBuilding(ctx, -31.5 + sx, -74.6, -29.6 + sx, -69.4, '#3a3c3f'); // Halte TMB UNIKOM

  // West Side North of Smart Building (1:1 accurate row)
  drawWorldBuilding(ctx, -56.0 + sx, -146.2, -47.6 + sx, -142.8, '#233b3e');
  drawWorldBuilding(ctx, -58.0 + sx, -174.6, -48.0 + sx, -147.2, '#2e3033');
  drawWorldBuilding(ctx, -58.0 + sx, -194.6, -47.8 + sx, -174.6, '#35373a');
  drawWorldBuilding(ctx, -56.0 + sx, -211.6, -48.0 + sx, -194.6, '#2e3033');
  drawWorldBuilding(ctx, -58.0 + sx, -234.4, -48.2 + sx, -211.6, '#233b3e');
  drawWorldBuilding(ctx, -66.0 + sx, -244.8, -48.0 + sx, -234.4, '#3e4044'); // Warmindo Betuah
  drawWorldBuilding(ctx, -58.0 + sx, -268.0, -48.2 + sx, -244.8, '#233b3e');

  // East Side North of Jl. Raden Patah (1:1 accurate row)
  drawWorldBuilding(ctx, -19.8 + sx, -145.2, -11.5 + sx, -127.6, '#3a3c3f'); // Richeese Factory
  drawWorldBuilding(ctx, -19.4 + sx, -161.2, -12.2 + sx, -145.2, '#3a3c3f'); // Indomaret Dipatiukur 85
  drawWorldBuilding(ctx, -31.1 + sx, -174.7, -29.6 + sx, -169.3, '#35373a'); // Halte TMB DU
  drawWorldBuilding(ctx, -29.8 + sx, -177.7, -17.2 + sx, -161.2, '#233b3e');
  drawWorldBuilding(ctx, -29.7 + sx, -194.0, -15.0 + sx, -177.7, '#3a3c3f'); // TOMORO COFFEE
  drawWorldBuilding(ctx, -29.7 + sx, -216.0, -15.0 + sx, -194.0, '#35373a'); // Four C's Cafe & THE RARAY Sae
  drawWorldBuilding(ctx, -25.0 + sx, -228.0, -17.0 + sx, -216.0, '#233b3e');
  drawWorldBuilding(ctx, -24.5 + sx, -264.0, -15.5 + sx, -232.0, '#323437');
}

function drawBetuahWorldLayer(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#232821';
  ctx.fillRect(14, -24, 140, 26);

  // Heavy black outer road casing
  ctx.fillStyle = '#091819';
  ctx.fillRect(15.2, 8.2, 132.1, 10.75);

  ctx.fillStyle = '#465859';
  ctx.fillRect(16.0, 6.25, 130.5, 2.9);
  ctx.fillRect(16.0, 18.0, 130.5, 2.2);

  // GTA V light-gray road & concrete plaza
  ctx.fillStyle = '#becdc3';
  ctx.fillRect(16.0, 9.15, 130.5, 8.85);
  ctx.fillStyle = '#313336';
  ctx.fillRect(113.0, -12.0, 28.5, 18.0);

  ctx.strokeStyle = '#74918c';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(16.0, 13.55);
  ctx.lineTo(146.5, 13.55);
  ctx.stroke();

  drawWorldBuilding(ctx, 34.8, -6.0, 45.2, 6.0, '#3e4044');
  drawWorldBuilding(ctx, 34.8, -18.0, 45.2, -6.0, '#35373a');
  drawWorldBuilding(ctx, 24.0, -6.0, 34.0, 6.0, '#233b3e');
  drawWorldBuilding(ctx, 46.0, -6.0, 58.0, 6.0, '#233b3e');
  drawWorldBuilding(ctx, 118.0, -12.0, 138.0, -4.0, '#3a3c3f');
}

const GPS_TURN_ARROWS: Readonly<Record<GpsTurnDirection, string>> = {
  STRAIGHT: '↑',
  SLIGHT_LEFT: '↖',
  LEFT: '↰',
  SLIGHT_RIGHT: '↗',
  RIGHT: '↱',
  UTURN: '↶',
};

/**
 * Renders the signature GTA V luminous solid purple GPS route ribbon (4-pass:
 * soft violet underglow -> crisp dark ink casing -> vivid #ffbd29 GTA V purple ->
 * glossy #fff5a8 lavender inner sheen).
 */
function drawGtaPurpleGpsRibbon(
  ctx: CanvasRenderingContext2D,
  pts: ReadonlyArray<{ x: number; y: number }>,
  coreWidth: number,
  drawGlow = true
) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);

  const tracePath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
  };

  if (drawGlow) {
    tracePath();
    ctx.strokeStyle = 'rgba(255, 188, 55, 0.25)';
    ctx.lineWidth = coreWidth * 2.1;
    ctx.stroke();
  }

  tracePath();
  ctx.strokeStyle = 'rgba(9, 24, 25, 0.94)';
  ctx.lineWidth = coreWidth * 1.44;
  ctx.stroke();

  tracePath();
  ctx.strokeStyle = '#ffbd29';
  ctx.lineWidth = coreWidth;
  ctx.stroke();

  tracePath();
  ctx.strokeStyle = '#fff5a8';
  ctx.lineWidth = Math.max(1.0, coreWidth * 0.38);
  ctx.stroke();

  ctx.restore();
}

function drawRadarBlip(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  blip: RadarBlip,
  clamped: boolean
) {
  drawGtaBlipSprite(ctx, blip.sprite, bx, by, clamped ? 15 : 18, {
    tintColor: blip.tint,
    fallback: { label: blip.label, color: blip.color, shape: blip.shape },
  });
}

export function GtaMinimapHud({ getPlayerTelemetry }: GtaMinimapHudProps) {
  const { showTouchControls, isLandscapePhone } = useMobileLayout();
  const interactionMode = useLabStore((s) => s.interactionMode);
  const locatorOpen = useLabStore((s) => s.locatorOpen);
  const chatOpen = useLabStore((s) => s.chatOpen);
  const hardwareModalOpen = useLabStore((s) => s.hardwareModalOpen);
  const projectorModalOpen = useLabStore((s) => s.projectorModalOpen);
  const acModalOpen = useLabStore((s) => s.acModalOpen);
  const serverCiscoModalOpen = useLabStore((s) => s.serverCiscoModalOpen);
  const betuahCashierModalOpen = useLabStore((s) => s.betuahCashierModalOpen);
  const betuahFridgeModalOpen = useLabStore((s) => s.betuahFridgeModalOpen);
  const betuahOrderSlipModalOpen = useLabStore((s) => s.betuahOrderSlipModalOpen);
  const betuahTvModalOpen = useLabStore((s) => s.betuahTvModalOpen);
  const lecturerModal = useLabStore((s) => s.lecturerModal);
  const ridingVehicle = useLabStore((s) => s.ridingMotorcycle !== null);

  const activeLocation = useLabStore((s) => s.activeLocation);
  const betuahFloor = useLabStore((s) => s.betuahFloor);
  const betuahInClub = useLabStore((s) => s.betuahInClub);
  const betuahTvPoweredOn = useLabStore((s) => s.betuahTvPoweredOn);
  const playerHealth = useLabStore((s) => s.playerHealth);
  const playerMaxHealth = useLabStore((s) => s.playerMaxHealth);
  const playerWasted = useLabStore((s) => s.playerWasted);

  const [expanded, setExpanded] = useState(false);
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [mapZoom, setMapZoom] = useState(1.15);
  const [selectedLegendId, setSelectedLegendId] = useState<string | null>(null);
  const [hoveredLegendId, setHoveredLegendId] = useState<string | null>(null);
  const [legendCategory, setLegendCategory] = useState<LegendCategory>('ALL');
  const [legendSearch, setLegendSearch] = useState('');
  const [legendDrawerOpen, setLegendDrawerOpen] = useState(true);
  const [waypoint, storeWaypoint] = useState<ActiveWaypoint | null>(null);
  const setWaypoint = useCallback((target: ActiveWaypoint | null) => {
    storeWaypoint(target && playerWaypoint(target));
  }, []);
  const [headingCardinal, setHeadingCardinal] = useState<string>('U');
  const [waypointDistM, setWaypointDistM] = useState<number | null>(null);
  const [waypointTurn, setWaypointTurn] = useState<GpsTurnDirection>('STRAIGHT');
  const [mapViewportSize, setMapViewportSize] = useState<{ w: number; h: number }>({ w: 960, h: 640 });

  const fullMapContainerRef = useRef<HTMLDivElement | null>(null);
  const fullMapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapCamRef = useRef<SmoothMapCameraState>({
    x: -35,
    z: -20,
    targetX: -35,
    targetZ: -20,
    zoom: 1.15,
    targetZoom: 1.15,
    velX: 0,
    velZ: 0,
  });
  const lastUiZoomPctRef = useRef<number>(115);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastMoveMs: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastMoveMs: 0,
  });

  const snapMapCamera = useCallback((x: number, z: number, zoom?: number) => {
    const cam = mapCamRef.current;
    cam.x = x;
    cam.z = z;
    cam.targetX = x;
    cam.targetZ = z;
    cam.velX = 0;
    cam.velZ = 0;
    if (zoom !== undefined) {
      const clamped = Math.max(0.22, Math.min(3.0, zoom));
      cam.zoom = clamped;
      cam.targetZoom = clamped;
      const pct = Math.round(clamped * 100);
      lastUiZoomPctRef.current = pct;
      setMapZoom(clamped);
    }
  }, []);

  const flyMapCameraTo = useCallback((x: number, z: number, zoom?: number) => {
    const cam = mapCamRef.current;
    cam.targetX = x;
    cam.targetZ = z;
    cam.velX = 0;
    cam.velZ = 0;
    if (zoom !== undefined) {
      cam.targetZoom = Math.max(0.22, Math.min(3.0, zoom));
    }
  }, []);

  const nudgeMapZoom = useCallback((multiplier: number) => {
    const cam = mapCamRef.current;
    cam.velX = 0;
    cam.velZ = 0;
    cam.targetZoom = Math.max(0.22, Math.min(3.0, cam.targetZoom * multiplier));
  }, []);

  const servicing = useFuelStore(s => !!s.service);
  const visible =
    !servicing &&
    (interactionMode === 'ROAMING' ||
      interactionMode === 'BETUAH_SEAT' ||
      interactionMode === 'KOST_SLEEP') &&
    !playerWasted &&
    !locatorOpen &&
    !chatOpen &&
    !hardwareModalOpen &&
    !projectorModalOpen &&
    !acModalOpen &&
    !serverCiscoModalOpen &&
    !betuahCashierModalOpen &&
    !betuahFridgeModalOpen &&
    !betuahOrderSlipModalOpen &&
    !betuahTvModalOpen &&
    lecturerModal === null;

  const initialZoneLabel = useMemo(() => {
    const t = getPlayerTelemetry();
    return getMinimapZoneLabel(
      activeLocation,
      t?.x ?? 0,
      t?.y ?? 1.66,
      t?.z ?? 0,
      betuahFloor,
      betuahInClub
    );
  }, [activeLocation, betuahFloor, betuahInClub, getPlayerTelemetry]);

  const [zoneLabel, setZoneLabel] = useState<string>(initialZoneLabel);
  const lastZoneLabelRef = useRef<string>(initialZoneLabel);
  const revealedZoneRef = useRef<string | null>(null);
  const lastHeadingRef = useRef<string>('U');
  const lastWpDistRef = useRef<number | null>(null);
  const lastWpTurnRef = useRef<GpsTurnDirection>('STRAIGHT');
  const fullMapOpenRef = useRef<boolean>(false);
  fullMapOpenRef.current = fullMapOpen;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvas2dSupportedRef = useRef<boolean>(true);

  useEffect(() => {
    preloadGtaBlipSprites();
  }, []);

  useEffect(() => {
    if (initialZoneLabel !== lastZoneLabelRef.current) {
      lastZoneLabelRef.current = initialZoneLabel;
      setZoneLabel(initialZoneLabel);
    }
  }, [initialZoneLabel]);

  const toggleExpanded = useCallback(() => {
    setExpanded((prev) => !prev);
  }, []);

  const openFullMap = useCallback(() => {
    const t = getPlayerTelemetry();
    if (t) {
      snapMapCamera(t.x, t.z);
    }
    setSelectedLegendId(null);
    setFullMapOpen(true);
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }, [getPlayerTelemetry, snapMapCamera]);

  const toggleFullMap = useCallback(() => {
    setFullMapOpen((prev) => {
      if (!prev) {
        const t = getPlayerTelemetry();
        if (t) snapMapCamera(t.x, t.z);
        setSelectedLegendId(null);
        if (typeof document !== 'undefined' && document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        return true;
      }
      return false;
    });
  }, [getPlayerTelemetry, snapMapCamera]);

  useEffect(() => {
    if (!visible && fullMapOpen) {
      setFullMapOpen(false);
    }
  }, [fullMapOpen, visible]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape' && fullMapOpen) {
        e.preventDefault();
        e.stopPropagation();
        setFullMapOpen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'KeyM') {
        if (interactionMode === 'BETUAH_SEAT' && betuahTvPoweredOn && !fullMapOpen) return;
        e.preventDefault();
        e.stopPropagation();
        toggleFullMap();
        return;
      }
      if (fullMapOpen) {
        if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
          e.preventDefault();
          nudgeMapZoom(1.25);
          return;
        }
        if (e.key === '-' || e.code === 'NumpadSubtract') {
          e.preventDefault();
          nudgeMapZoom(0.8);
          return;
        }
        if (e.code === 'Home' || e.key === '0') {
          e.preventDefault();
          const t = getPlayerTelemetry();
          if (t) flyMapCameraTo(t.x, t.z, 1.15);
          else nudgeMapZoom(1.15 / Math.max(0.22, mapCamRef.current.targetZoom));
          return;
        }
      }
      if (e.code === 'KeyZ' && !fullMapOpen) {
        e.preventDefault();
        toggleExpanded();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [betuahTvPoweredOn, fullMapOpen, getPlayerTelemetry, interactionMode, toggleExpanded, toggleFullMap, visible]);

  // Measure full-bleed map viewport dynamically so HiDPI canvas rendering and pointer hit-testing stay 1:1 exact
  useEffect(() => {
    if (!visible || !fullMapOpen) return;
    const container = fullMapContainerRef.current;
    if (!container) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width >= 100 && rect.height >= 100) {
        setMapViewportSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    updateSize();

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(container);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [fullMapOpen, visible]);

  useEffect(() => {
    if (!visible || !fullMapOpen) return;
    const container = fullMapContainerRef.current;
    if (!container) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cam = mapCamRef.current;
      cam.velX = 0;
      cam.velZ = 0;
      const deltaPx = e.deltaMode === 1 ? e.deltaY * 28 : e.deltaMode === 2 ? e.deltaY * 240 : e.deltaY;
      const clampedDelta = Math.max(-180, Math.min(180, deltaPx));
      const factor = Math.exp(-clampedDelta * 0.0022);
      const prevTargetZoom = cam.targetZoom;
      const nextTargetZoom = Math.max(0.22, Math.min(3.0, prevTargetZoom * factor));
      if (Math.abs(nextTargetZoom - prevTargetZoom) < 1e-5) return;

      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const offsetX = e.clientX - rect.left - rect.width * 0.5;
        const offsetY = e.clientY - rect.top - rect.height * 0.5;
        const basePpm = activeLocation === 'BETUAH' ? 5.2 : 2.2;
        const prevPpm = basePpm * prevTargetZoom;
        const nextPpm = basePpm * nextTargetZoom;
        const shiftMx = offsetX * (1 / prevPpm - 1 / nextPpm);
        const shiftMz = offsetY * (1 / prevPpm - 1 / nextPpm);
        if (activeLocation !== 'BETUAH') {
          const curM = worldToNorthUpMap(cam.targetX, cam.targetZ);
          const shifted = northUpMapToWorld(curM.mx + shiftMx, curM.mz + shiftMz);
          cam.targetX = shifted.x;
          cam.targetZ = shifted.z;
        } else {
          cam.targetX += shiftMx;
          cam.targetZ += shiftMz;
        }
      }
      cam.targetZoom = nextTargetZoom;
    };

    container.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleNativeWheel);
    };
  }, [activeLocation, fullMapOpen, visible]);

  // Render full-bleed HiDPI North-Up Cartographic Atlas when fullMapOpen is active
  useEffect(() => {
    if (!visible || !fullMapOpen) return;
    let rafId = 0;
    const legendItems = activeLocation === 'BETUAH' ? BETUAH_LEGEND_ITEMS : LAB_LEGEND_ITEMS;
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const majorLandmarkIds = new Set([
      'lab-pc',
      'smart-bldg',
      'warmindo-betuah',
      'indomaret-85',
      'unikommart',
      'tomoro-coffee',
      'simpang-dago',
      'unpad-dipati-ukur',
      'rs-borromeus',
      'bebek-ali-borme',
      'simpang-du-selatan',
    ]);

    let cachedFullCtx: CanvasRenderingContext2D | null = null;
    let lastFullDrawMs = -Infinity;
    let lastStepMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let hasFullRenderedOnce = false;

    const renderFullMap = () => {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastStepMs) / 1000));
      lastStepMs = nowMs;

      const cam = mapCamRef.current;
      const camMoving = reducedMotion
        ? (() => {
            cam.x = cam.targetX;
            cam.z = cam.targetZ;
            cam.zoom = cam.targetZoom;
            cam.velX = 0;
            cam.velZ = 0;
            return false;
          })()
        : stepSmoothMapCamera(cam, dtSec, dragRef.current.active);

      const roundedPct = Math.round(cam.zoom * 100);
      if (roundedPct !== lastUiZoomPctRef.current) {
        lastUiZoomPctRef.current = roundedPct;
        setMapZoom(cam.zoom);
      }

      // True 60fps while camera is smoothly panning/zooming/gliding; throttle to ~30fps when idle
      const minIntervalMs = camMoving || dragRef.current.active ? 0 : reducedMotion ? 250 : 32;
      if (hasFullRenderedOnce && nowMs - lastFullDrawMs < minIntervalMs) {
        rafId = window.requestAnimationFrame(renderFullMap);
        return;
      }
      lastFullDrawMs = nowMs;
      hasFullRenderedOnce = true;

      const canvas = fullMapCanvasRef.current;
      if (canvas && canvas2dSupportedRef.current) {
        let ctx: CanvasRenderingContext2D | null = cachedFullCtx;
        if (!ctx) {
          try {
            ctx = canvas.getContext('2d');
            cachedFullCtx = ctx;
          } catch {
            canvas2dSupportedRef.current = false;
          }
        }
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const w = Math.max(320, mapViewportSize.w);
          const h = Math.max(240, mapViewportSize.h);
          const targetW = Math.round(w * dpr);
          const targetH = Math.round(h * dpr);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const cx = w * 0.5;
          const cy = h * 0.5;
          const basePpm = activeLocation === 'BETUAH' ? 5.2 : 2.2;
          const activeZoom = cam.zoom;
          const ppm = basePpm * activeZoom;
          const telemetry = getPlayerTelemetry() ?? { x: 0, y: 1.66, z: 0, yaw: 0 };
          const isNorthUpBandung = activeLocation !== 'BETUAH';
          const centerNorthUp = isNorthUpBandung
            ? worldToNorthUpMap(cam.x, cam.z)
            : { mx: cam.x, mz: cam.z };

          // Authentic GTA V matte dark charcoal atlas ground
          ctx.fillStyle = '#102326';
          ctx.fillRect(0, 0, w, h);

          // Ultra-faint survey ticks so roads & center reticle own the contrast
          const stepWorld = ppm < 0.7 ? 200 : 50;
          const stepPx = stepWorld * ppm;
          if (stepPx >= 48) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
            ctx.lineWidth = 1;
            const startX = Math.floor((centerNorthUp.mx - cx / ppm) / stepWorld) * stepWorld;
            const endX = centerNorthUp.mx + cx / ppm;
            const startZ = Math.floor((centerNorthUp.mz - cy / ppm) / stepWorld) * stepWorld;
            const endZ = centerNorthUp.mz + cy / ppm;
            ctx.beginPath();
            for (let gx = startX; gx <= endX; gx += stepWorld) {
              const sx = cx + (gx - centerNorthUp.mx) * ppm;
              for (let gz = startZ; gz <= endZ; gz += stepWorld) {
                const sy = cy + (gz - centerNorthUp.mz) * ppm;
                ctx.moveTo(sx - 2.5, sy);
                ctx.lineTo(sx + 2.5, sy);
                ctx.moveTo(sx, sy - 2.5);
                ctx.lineTo(sx, sy + 2.5);
              }
            }
            ctx.stroke();
          }

          // Unified architectural vector geometry (True Real-Life North-Up for Bandung City!)
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(ppm, ppm);
          ctx.translate(-centerNorthUp.mx, -centerNorthUp.mz);
          if (isNorthUpBandung) {
            const o = worldToNorthUpMap(0, 0);
            const ux = worldToNorthUpMap(1, 0);
            const uz = worldToNorthUpMap(0, 1);
            ctx.transform(ux.mx - o.mx, ux.mz - o.mz, uz.mx - o.mx, uz.mz - o.mz, o.mx, o.mz);
            drawLabWorldLayer(ctx, { x: cam.x, z: cam.z, radius: Math.hypot(cx, cy) / ppm });
          } else {
            drawBetuahWorldLayer(ctx);
          }
          ctx.restore();

          const toScreen = (wx: number, wz: number) => {
            if (isNorthUpBandung) {
              const mp = worldToNorthUpMap(wx, wz);
              return {
                sx: cx + (mp.mx - centerNorthUp.mx) * ppm,
                sy: cy + (mp.mz - centerNorthUp.mz) * ppm,
              };
            }
            return {
              sx: cx + (wx - cam.x) * ppm,
              sy: cy + (wz - cam.z) * ppm,
            };
          };

          // Live road-snapped GTA V luminous purple GPS waypoint route (smooth Bezier turns)
          if (waypoint) {
            const rawPts = computeGpsRoutePoints(telemetry.x, telemetry.z, waypoint.x, waypoint.z);
            const smoothPts = roundGpsRouteCorners(rawPts, 6.5);
            if (smoothPts.length >= 2) {
              const screenPts = smoothPts.map((pt) => {
                const s = toScreen(pt.x, pt.z);
                return { x: s.sx, y: s.sy };
              });
              const ribbonWidth = Math.max(4.4, Math.min(11.0, ppm * 4.2));
              drawGtaPurpleGpsRibbon(ctx, screenPts, ribbonWidth, true);
            }
          }

          // Crisp street & district cartography typography with dark halo casing
          const drawHaloLabel = (
            text: string,
            sx: number,
            sy: number,
            font: string,
            fill: string,
            rotateRad = 0,
            align: CanvasTextAlign = 'center'
          ) => {
            ctx.save();
            ctx.translate(sx, sy);
            if (rotateRad !== 0) ctx.rotate(rotateRad);
            ctx.font = font;
            ctx.textAlign = align;
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.lineWidth = 3.2;
            ctx.strokeStyle = 'rgba(11, 14, 20, 0.92)';
            ctx.strokeText(text, 0, 0);
            ctx.fillStyle = fill;
            ctx.fillText(text, 0, 0);
            ctx.restore();
          };

          if (activeLocation !== 'BETUAH') {
            const drawRoadLabelBetween = (
              text: string,
              a: { x: number; z: number },
              b: { x: number; z: number },
              font = '700 11px "Figtree Variable", Arial, sans-serif',
              fill = 'rgba(226, 232, 240, 0.88)'
            ) => {
              const sa = toScreen(a.x, a.z);
              const sb = toScreen(b.x, b.z);
              const midX = (sa.sx + sb.sx) * 0.5;
              const midY = (sa.sy + sb.sy) * 0.5;
              let ang = Math.atan2(sb.sy - sa.sy, sb.sx - sa.sx);
              if (ang > Math.PI * 0.5) ang -= Math.PI;
              if (ang < -Math.PI * 0.5) ang += Math.PI;
              drawHaloLabel(text, midX, midY, font, fill, ang);
            };

            const majorFont = '700 10.5px "Figtree Variable", Arial, sans-serif';
            const minorFont = '700 9px "Figtree Variable", Arial, sans-serif';
            drawRoadLabelBetween('JL. IR. H. JUANDA (DAGO)', BANDUNG_NODES.JUANDA_RP, BANDUNG_NODES.JUANDA_TU, majorFont);
            drawRoadLabelBetween('JL. IR. H. JUANDA', BANDUNG_NODES.JUANDA_HASANUDIN, BANDUNG_NODES.SIMPANG_DU_SEL, majorFont);
            drawRoadLabelBetween('JL. DIPATI UKUR', BANDUNG_NODES.DU_UNIKOM, BANDUNG_NODES.DU_BETUAH, majorFont);
            drawRoadLabelBetween('JL. DIPATI UKUR', BANDUNG_NODES.DU_KYAI_LUHUR, BANDUNG_NODES.DU_KYAI_GEDE, majorFont);
            drawRoadLabelBetween('JL. TEUKU UMAR', BANDUNG_NODES.JUANDA_TU, BANDUNG_NODES.RP_TEUKU_UMAR, minorFont);
            drawRoadLabelBetween('JL. HASANUDIN', BANDUNG_NODES.SURYA_HASANUDIN, BANDUNG_NODES.HASAN_UNPAD, minorFont);
            drawRoadLabelBetween('JL. RADEN PATAH', BANDUNG_NODES.RP_NORTH, BANDUNG_NODES.RP_TEUKU_UMAR, minorFont);
            drawRoadLabelBetween('JL. SURYA KENCANA', BANDUNG_NODES.RP_TEUKU_UMAR, BANDUNG_NODES.SURYA_HASANUDIN, minorFont);
            drawRoadLabelBetween('JL. MULTATULI', BANDUNG_NODES.RP_MULTATULI, BANDUNG_NODES.DU_MULTATULI, minorFont);
            drawRoadLabelBetween('JL. TENGKU ANGKASA', BANDUNG_NODES.MULTATULI_ANGKASA, BANDUNG_NODES.TU_ANGKASA, minorFont);
            drawRoadLabelBetween('JL. KYAI GEDE UTAMA', BANDUNG_NODES.KYAI_GEDE_N, BANDUNG_NODES.DU_KYAI_GEDE, minorFont);
            drawRoadLabelBetween('JL. PAGER GUNUNG', BANDUNG_NODES.HASAN_PAGER, BANDUNG_NODES.DU_PAGER_GUNUNG, minorFont);
            drawRoadLabelBetween('JL. KYAI LUHUR', BANDUNG_NODES.HASAN_KYAI_LUHUR, BANDUNG_NODES.DU_KYAI_LUHUR, minorFont);
            drawRoadLabelBetween('JL. SILIWANGI', BANDUNG_NODES.SILIWANGI_END, BANDUNG_NODES.SIMPANG_DAGO, minorFont);
            drawRoadLabelBetween('JL. SEKELOA', BANDUNG_NODES.DU_SEKELOA, BANDUNG_NODES.KUBANG_VII, minorFont, 'rgba(203, 213, 225, 0.78)');
            drawRoadLabelBetween('JL. SINGAPERBANGSA', BANDUNG_NODES.SINGA_END, BANDUNG_NODES.WIRAYUDA_SINGA, minorFont);
            drawRoadLabelBetween('JL. IMAM BONJOL', BANDUNG_NODES.TU_MID_W, BANDUNG_NODES.HASAN_MID, minorFont);
            drawRoadLabelBetween('JL. H. HASAN', BANDUNG_NODES.PENATA_HASAN, BANDUNG_NODES.JAPATI_HASAN, minorFont);
            drawRoadLabelBetween('JL. JAPATI', BANDUNG_NODES.JAPATI_SINGA, BANDUNG_NODES.JAPATI_HASAN, minorFont);
            drawRoadLabelBetween('JL. KI BAGUS RANGIN', BANDUNG_NODES.BAGUS_BEND, BANDUNG_NODES.BAGUS_HASAN, minorFont);
            drawRoadLabelBetween('JL. SEKELOA SELATAN', BANDUNG_NODES.SEKELOA_SELATAN, BANDUNG_NODES.SEKELOA_RSGM, minorFont);
            drawRoadLabelBetween('JL. TUBAGUS ISMAIL DALAM', BANDUNG_NODES.TUBAGUS_BEND, BANDUNG_NODES.TUBAGUS_DALAM, minorFont);
            drawRoadLabelBetween('JL. H. WASID', BANDUNG_NODES.DU_WASID_N, BANDUNG_NODES.H_WASID_END, minorFont, 'rgba(203, 213, 225, 0.78)');
            drawRoadLabelBetween('JL. PENATA YUDHA', BANDUNG_NODES.DU_H_WASID, BANDUNG_NODES.PENATA_YUDHA_END, minorFont, 'rgba(203, 213, 225, 0.78)');
          }

          // Remote multiplayer player blips (authentic GTA V radar_level sprite)
          const mp = useMultiplayerStore.getState();
          for (const remote of Object.values(mp.remoteStates)) {
            if (remote.player_id === mp.playerId) continue;
            const rp = toScreen(remote.position.x, remote.position.z);
            drawGtaBlipSprite(ctx, 'radar_level', rp.sx, rp.sy, 14, {
              tintColor: remote.avatar_color || '#38bdf8',
              fallback: { label: '', color: remote.avatar_color || '#38bdf8', shape: 'circle' },
            });
          }

          // Draw below the destination marker and its name.
          ctx.save();
          ctx.lineCap = 'butt';
          const gap = 14;
          const arm = 46;
          const drawReticlePath = () => {
            ctx.beginPath();
            ctx.moveTo(cx, cy - gap);
            ctx.lineTo(cx, cy - arm);
            ctx.moveTo(cx, cy + gap);
            ctx.lineTo(cx, cy + arm);
            ctx.moveTo(cx - gap, cy);
            ctx.lineTo(cx - arm, cy);
            ctx.moveTo(cx + gap, cy);
            ctx.lineTo(cx + arm, cy);
          };
          drawReticlePath();
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
          ctx.lineWidth = 3.4;
          ctx.stroke();
          drawReticlePath();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();

          const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(performance.now() * 0.005);
          const visibleIds = new Set(
            legendItems
              .filter((it) => legendCategory === 'ALL' || it.category === legendCategory)
              .map((it) => it.id)
          );

          for (const item of legendItems) {
            const p = toScreen(item.x, item.z);
            const isSelected = selectedLegendId === item.id;
            const isHovered = hoveredLegendId === item.id;
            const dimmed = !visibleIds.has(item.id) && !isSelected && !isHovered;

            if (isSelected || isHovered) {
              ctx.beginPath();
              ctx.arc(p.sx, p.sy, isSelected ? 14 + pulse * 3.5 : 13.5, 0, Math.PI * 2);
              ctx.strokeStyle = isSelected
                ? `rgba(255, 205, 64, ${0.55 + pulse * 0.4})`
                : 'rgba(232, 236, 242, 0.65)';
              ctx.lineWidth = isSelected ? 2.2 : 1.5;
              ctx.stroke();
            }

            drawGtaBlipSprite(ctx, item.sprite, p.sx, p.sy, isSelected || isHovered ? 24 : 20, {
              tintColor: isSelected ? '#ffcd40' : item.tint,
              alpha: dimmed ? 0.28 : 1,
              fallback: { label: item.label, color: isSelected ? '#ffcd40' : item.color, shape: item.shape },
            });

            // Zoom-adaptive cartographic text labels beside pins
            const showLabel =
              isSelected ||
              isHovered ||
              (!dimmed && (activeZoom >= 1.1 || (activeZoom >= 0.35 && majorLandmarkIds.has(item.id))));
            if (showLabel) {
              drawHaloLabel(
                item.title,
                p.sx + 13,
                p.sy,
                `${isSelected || isHovered ? '700 10.5px' : '600 9.5px'} "Figtree Variable", Arial, sans-serif`,
                isSelected ? '#fbbf24' : '#e8ecf2',
                0,
                'left'
              );
            }
          }

          // Keep the selected destination icon visible inside the route ring.
          if (waypoint) {
            const wp = toScreen(waypoint.x, waypoint.z);
            ctx.save();
            ctx.beginPath();
            ctx.arc(wp.sx, wp.sy, 14 + pulse * 4.5, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(255, 205, 64, ${0.42 + pulse * 0.45})`;
            ctx.lineWidth = 2.0;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(wp.sx, wp.sy, 8.5 + pulse * 1.5, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 205, 64, ${0.16 + pulse * 0.14})`;
            ctx.fill();
            ctx.restore();
            if (!selectedLegendId) {
              drawGtaBlipSprite(ctx, 'radar_waypoint', wp.sx, wp.sy, 24, {
                tintColor: '#ffcd40',
                fallback: { label: '', color: '#ffbd29', shape: 'diamond' },
              });
            }
          }

          // Player live directional cursor (authentic GTA V radar_centre rotated to heading)
          const pp = toScreen(telemetry.x, telemetry.z);
          const pf = toScreen(
            telemetry.x - Math.sin(telemetry.yaw) * 4,
            telemetry.z - Math.cos(telemetry.yaw) * 4
          );
          const chevronRot = Math.atan2(pf.sx - pp.sx, -(pf.sy - pp.sy));
          drawGtaBlipSprite(ctx, 'radar_centre', pp.sx, pp.sy, 22, {
            rotationRad: chevronRot,
            fallback: { label: '', color: '#ffffff', shape: 'square' },
          });

        }
      }
      rafId = window.requestAnimationFrame(renderFullMap);
    };

    renderFullMap();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [
    activeLocation,
    fullMapOpen,
    getPlayerTelemetry,
    hoveredLegendId,
    legendCategory,
    mapViewportSize.h,
    mapViewportSize.w,
    selectedLegendId,
    visible,
    waypoint,
  ]);

  const mapWidth = showTouchControls
    ? expanded
      ? 216
      : isLandscapePhone
        ? 126
        : 144
    : expanded
      ? 328
      : 236;
  const mapHeight = showTouchControls
    ? expanded
      ? 136
      : isLandscapePhone
        ? 76
        : 86
    : expanded
      ? 198
      : 136;

  useEffect(() => {
    if (!visible) return;
    let rafId = 0;
    let cachedCtx: CanvasRenderingContext2D | null = null;
    let cachedOctx: CanvasRenderingContext2D | null = null;
    let hasRenderedOnce = false;
    let lastDrawMs = -Infinity;
    let lastDrawX = NaN;
    let lastDrawZ = NaN;
    let lastDrawYaw = NaN;
    let lastDrawLoc = '';
    let lastRouteX = NaN;
    let lastRouteZ = NaN;
    let lastRouteWpKey = '';
    let cachedRoutePts: { x: number; z: number }[] | null = null;
    let cachedSmoothWorldPts: { x: number; y: number }[] | null = null;

    const renderRadarFrame = () => {
      // Skip compact radar work completely while the full-screen map covers it
      if (fullMapOpenRef.current && hasRenderedOnce) {
        rafId = window.requestAnimationFrame(renderRadarFrame);
        return;
      }

      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      // Cap radar redraws to ~30Hz while moving (imperceptibly smooth on a compact HUD radar)
      if (hasRenderedOnce && nowMs - lastDrawMs < 32) {
        rafId = window.requestAnimationFrame(renderRadarFrame);
        return;
      }

      const canvas = canvasRef.current;
      const telemetry = getPlayerTelemetry() ?? { x: 0, y: 1.66, z: 0, yaw: 0 };
      const lab = useLabStore.getState();

      const nextZone = getMinimapZoneLabel(
        lab.activeLocation,
        telemetry.x,
        telemetry.y,
        telemetry.z,
        lab.betuahFloor,
        lab.betuahInClub
      );
      if (nextZone !== lastZoneLabelRef.current) {
        lastZoneLabelRef.current = nextZone;
        setZoneLabel(nextZone);
      }

      const nextHeading = getCardinalHeading(telemetry.yaw);
      if (nextHeading !== lastHeadingRef.current) {
        lastHeadingRef.current = nextHeading;
        setHeadingCardinal(nextHeading);
      }

      const wpKey = waypoint ? `${waypoint.x.toFixed(2)},${waypoint.z.toFixed(2)}` : '';
      if (!waypoint) {
        cachedRoutePts = null;
        cachedSmoothWorldPts = null;
        lastRouteWpKey = '';
      } else if (
        wpKey !== lastRouteWpKey ||
        !Number.isFinite(lastRouteX) ||
        Math.hypot(telemetry.x - lastRouteX, telemetry.z - lastRouteZ) >= 1.5
      ) {
        lastRouteWpKey = wpKey;
        lastRouteX = telemetry.x;
        lastRouteZ = telemetry.z;
        cachedRoutePts = computeGpsRoutePoints(telemetry.x, telemetry.z, waypoint.x, waypoint.z);
        cachedSmoothWorldPts =
          cachedRoutePts && cachedRoutePts.length >= 2
            ? roundGpsRouteCorners(cachedRoutePts, 6.5).map((pt) => ({ x: pt.x, y: pt.z }))
            : null;
      }
      const activeRoutePts = cachedRoutePts;

      // Auto-clear GTA V waypoint when player arrives within 10m while roaming
      if (waypoint && !fullMapOpenRef.current) {
        const directDist = Math.hypot(waypoint.x - telemetry.x, waypoint.z - telemetry.z);
        if (directDist <= 10) {
          setWaypoint(null);
          setSelectedLegendId(null);
        }
      }

      const nextWpDist = activeRoutePts
        ? Math.round(computeRouteLengthMeters(activeRoutePts))
        : null;
      if (nextWpDist !== lastWpDistRef.current) {
        lastWpDistRef.current = nextWpDist;
        setWaypointDistM(nextWpDist);
      }

      const nextWpTurn: GpsTurnDirection = activeRoutePts
        ? computeGpsTurnDirection(activeRoutePts, telemetry.yaw)
        : 'STRAIGHT';
      if (nextWpTurn !== lastWpTurnRef.current) {
        lastWpTurnRef.current = nextWpTurn;
        setWaypointTurn(nextWpTurn);
      }

      const movedEnough =
        !hasRenderedOnce ||
        Math.abs(telemetry.x - lastDrawX) >= 0.08 ||
        Math.abs(telemetry.z - lastDrawZ) >= 0.08 ||
        Math.abs(telemetry.yaw - lastDrawYaw) >= 0.006 ||
        lab.activeLocation !== lastDrawLoc;
      const mpHasPeers = useMultiplayerStore.getState().players.length > 1;
      const mpHeartbeatDue = mpHasPeers && nowMs - lastDrawMs >= 250;

      if (!movedEnough && !mpHeartbeatDue) {
        rafId = window.requestAnimationFrame(renderRadarFrame);
        return;
      }

      lastDrawMs = nowMs;
      lastDrawX = telemetry.x;
      lastDrawZ = telemetry.z;
      lastDrawYaw = telemetry.yaw;
      lastDrawLoc = lab.activeLocation;
      hasRenderedOnce = true;

      if (canvas && canvas2dSupportedRef.current) {
        let ctx: CanvasRenderingContext2D | null = cachedCtx;
        if (!ctx) {
          try {
            ctx = canvas.getContext('2d');
            cachedCtx = ctx;
          } catch {
            ctx = null;
          }
        }
        if (!ctx) {
          canvas2dSupportedRef.current = false;
        }
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const targetW = Math.round(mapWidth * dpr);
          const targetH = Math.round(mapHeight * dpr);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = '#102326';
          ctx.fillRect(0, 0, mapWidth, mapHeight);

          const cx = mapWidth * 0.5;
          const cy = mapHeight * 0.70;
          const tilted = !expanded;
          const baseScale = showTouchControls ? (expanded ? 1.55 : 1.72) : expanded ? 1.38 : 2.45;
          const radarCullRadius = (Math.hypot(mapWidth, mapHeight) / baseScale) * 0.9;

          // Layer 1: Heading-up rotated world geometry + GTA V purple GPS route (tilted via CSS when compact)
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(telemetry.yaw);
          ctx.scale(baseScale, baseScale);
          ctx.translate(-telemetry.x, -telemetry.z);

          drawLabWorldLayer(ctx, { x: telemetry.x, z: telemetry.z, radius: radarCullRadius });

          // Active GTA V bold luminous purple GPS ribbon in world space (fills ~45% of road width)
          if (waypoint && cachedSmoothWorldPts && cachedSmoothWorldPts.length >= 2) {
            const worldRibbonWidth = expanded ? 3.8 : 4.6;
            drawGtaPurpleGpsRibbon(ctx, cachedSmoothWorldPts, worldRibbonWidth, true);
          }
          ctx.restore();

          // Layer 2: Crisp un-skewed GTA V blip sprites, player arrow & N badge on overlay canvas
          const overlayCanvas = overlayCanvasRef.current;
          let octx: CanvasRenderingContext2D | null = cachedOctx;
          if (!octx && overlayCanvas) {
            try {
              octx = overlayCanvas.getContext('2d');
              cachedOctx = octx;
            } catch {
              octx = null;
            }
          }
          const spriteCtx = octx ?? ctx;
          if (octx && overlayCanvas) {
            if (overlayCanvas.width !== targetW || overlayCanvas.height !== targetH) {
              overlayCanvas.width = targetW;
              overlayCanvas.height = targetH;
            }
            octx.setTransform(dpr, 0, 0, dpr, 0, 0);
            octx.clearRect(0, 0, mapWidth, mapHeight);
          }

          // Top horizon depth vignette (enhances 3D tilted perspective like GTA V radar)
          if (tilted) {
            const topGrad = spriteCtx.createLinearGradient(0, 0, 0, mapHeight * 0.34);
            topGrad.addColorStop(0, 'rgba(0, 0, 0, 0.44)');
            topGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            spriteCtx.fillStyle = topGrad;
            spriteCtx.fillRect(0, 0, mapWidth, mapHeight * 0.34);
          }

          // Subtle radial edge vignette matching GTA V radar depth
          const vig = spriteCtx.createRadialGradient(
            cx,
            cy,
            Math.min(mapWidth, mapHeight) * 0.3,
            cx,
            cy,
            Math.max(mapWidth, mapHeight) * 0.78
          );
          vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
          vig.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
          spriteCtx.fillStyle = vig;
          spriteCtx.fillRect(0, 0, mapWidth, mapHeight);

          // Upright GTA V landmark blip sprites projected onto tilted roads
          void BETUAH_MAP_BLIPS;
          const blips = LAB_MAP_BLIPS;
          for (const blip of blips) {
            const loc = worldToRadarLocal(blip.x, blip.z, telemetry.x, telemetry.z, telemetry.yaw);
            const proj = projectTiltedRadarPoint(
              cx + loc.right * baseScale,
              cy - loc.forward * baseScale,
              cx,
              cy,
              tilted
            );
            const inBounds =
              proj.x >= 9 && proj.x <= mapWidth - 9 && proj.y >= 9 && proj.y <= mapHeight - 9;
            if (inBounds) {
              drawRadarBlip(spriteCtx, proj.x, proj.y, blip, false);
            } else if (blip.clampToEdge) {
              const clampedPos = clampScreenPointToBox(cx, cy, proj.x, proj.y, 10, 10, mapWidth, mapHeight);
              drawRadarBlip(spriteCtx, clampedPos.x, clampedPos.y, blip, true);
            }
          }

          // Preserve a shop's silhouette under its GPS marker.
          if (waypoint) {
            const wLoc = worldToRadarLocal(waypoint.x, waypoint.z, telemetry.x, telemetry.z, telemetry.yaw);
            const proj = projectTiltedRadarPoint(
              cx + wLoc.right * baseScale,
              cy - wLoc.forward * baseScale,
              cx,
              cy,
              tilted
            );
            const pos = clampScreenPointToBox(cx, cy, proj.x, proj.y, 10, 10, mapWidth, mapHeight);
            const isShoeShop = waypoint.x === DAGO_SHOE_SHOP.entrance.x && waypoint.z === DAGO_SHOE_SHOP.entrance.z;
            drawGtaBlipSprite(spriteCtx, isShoeShop ? 'radar_high_heel' : 'radar_waypoint', pos.x, pos.y, 17, {
              tintColor: '#ffcd40',
              fallback: { label: 'G', color: '#ffcd40', shape: 'diamond' },
            });
          }

          // Remote multiplayer player sprites
          const mp = useMultiplayerStore.getState();
          for (const p of mp.players) {
            if (p.player_id === mp.playerId || p.connection_status !== 'online') continue;
            const pos = mp.remoteStates[p.player_id]?.position ?? {
              x: p.pos_x,
              z: p.pos_z,
            };
            const peerInBetuah = pos.x >= 15.5 && pos.z <= 22.0;
            const sameWorld = lab.activeLocation === 'BETUAH' ? peerInBetuah : !peerInBetuah;
            if (!sameWorld) continue;
            const local = worldToRadarLocal(pos.x, pos.z, telemetry.x, telemetry.z, telemetry.yaw);
            const proj = projectTiltedRadarPoint(
              cx + local.right * baseScale,
              cy - local.forward * baseScale,
              cx,
              cy,
              tilted
            );
            if (proj.x >= 4 && proj.x <= mapWidth - 4 && proj.y >= 4 && proj.y <= mapHeight - 4) {
              drawGtaBlipSprite(spriteCtx, 'radar_level', proj.x, proj.y, 12, {
                tintColor: p.avatar_color || '#38bdf8',
                fallback: { label: '', color: p.avatar_color || '#38bdf8', shape: 'circle' },
              });
            }
          }

          // Subtle Player Vision Cone
          const coneGrad = spriteCtx.createLinearGradient(cx, cy, cx, cy - 34);
          coneGrad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
          coneGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          spriteCtx.fillStyle = coneGrad;
          spriteCtx.beginPath();
          spriteCtx.moveTo(cx, cy);
          spriteCtx.lineTo(cx - 18, cy - 34);
          spriteCtx.lineTo(cx + 18, cy - 34);
          spriteCtx.closePath();
          spriteCtx.fill();

          // Authentic GTA V White Player Arrow (radar_centre.png)
          drawGtaBlipSprite(spriteCtx, 'radar_centre', cx, cy, 18, {
            fallback: { label: '', color: '#ffffff', shape: 'square' },
          });

          // Orbiting Authentic GTA V Black North ('N') Badge (radar_north.png)
          const northDirX = Math.sin(telemetry.yaw);
          const northDirY = -Math.cos(telemetry.yaw);
          const northPos = clampScreenPointToBox(
            cx,
            cy,
            cx + northDirX * 500,
            cy + northDirY * 500,
            9,
            9,
            mapWidth,
            mapHeight
          );
          drawGtaBlipSprite(spriteCtx, 'radar_north', northPos.x, northPos.y, 16);
        }
      }

      rafId = window.requestAnimationFrame(renderRadarFrame);
    };

    renderRadarFrame();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [expanded, getPlayerTelemetry, isLandscapePhone, mapHeight, mapWidth, showTouchControls, visible, waypoint]);

  if (!visible) return null;

  const allLegendItems = activeLocation === 'BETUAH' ? BETUAH_LEGEND_ITEMS : LAB_LEGEND_ITEMS;
  const normalizedSearch = legendSearch.trim().toLowerCase();
  const filteredLegendItems = allLegendItems.filter((it) => {
    if (legendCategory !== 'ALL' && it.category !== legendCategory) return false;
    if (!normalizedSearch) return true;
    return (
      it.title.toLowerCase().includes(normalizedSearch) ||
      it.subtitle.toLowerCase().includes(normalizedSearch) ||
      it.label.toLowerCase().includes(normalizedSearch)
    );
  });
  const liveTelemetry = fullMapOpen ? (getPlayerTelemetry() ?? { x: 0, y: 1.66, z: 0, yaw: 0 }) : null;
  const fullMapPpm = (activeLocation === 'BETUAH' ? 5.2 : 2.2) * mapZoom;
  const scaleMeters = fullMapPpm >= 5.0 ? 10 : fullMapPpm >= 2.2 ? 25 : fullMapPpm >= 1.0 ? 50 : 200;
  const scaleBarPx = Math.round(scaleMeters * fullMapPpm);
  const activeHoverItem = hoveredLegendId
    ? allLegendItems.find((it) => it.id === hoveredLegendId) ?? null
    : null;
  const activeWaypointDist =
    waypoint && liveTelemetry
      ? Math.round(
          computeRouteLengthMeters(
            computeGpsRoutePoints(liveTelemetry.x, liveTelemetry.z, waypoint.x, waypoint.z)
          )
        )
      : waypointDistM;

  const clientPointToWorld = (clientX: number, clientY: number): { wx: number; wz: number } | null => {
    const container = fullMapContainerRef.current;
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = mapCamRef.current;
    const livePpm = (activeLocation === 'BETUAH' ? 5.2 : 2.2) * cam.zoom;
    if (activeLocation !== 'BETUAH') {
      const curM = worldToNorthUpMap(cam.x, cam.z);
      const wp = northUpMapToWorld(
        curM.mx + (sx - rect.width * 0.5) / livePpm,
        curM.mz + (sy - rect.height * 0.5) / livePpm
      );
      return { wx: wp.x, wz: wp.z };
    }
    return {
      wx: cam.x + (sx - rect.width * 0.5) / livePpm,
      wz: cam.z + (sy - rect.height * 0.5) / livePpm,
    };
  };

  const isClientNearActiveWaypoint = (clientX: number, clientY: number): boolean => {
    if (!waypoint || !fullMapContainerRef.current) return false;
    const rect = fullMapContainerRef.current.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cx = rect.width * 0.5;
    const cy = rect.height * 0.5;
    const cam = mapCamRef.current;
    const livePpm = (activeLocation === 'BETUAH' ? 5.2 : 2.2) * cam.zoom;
    const isNorthUp = activeLocation !== 'BETUAH';
    const centerM = isNorthUp
      ? worldToNorthUpMap(cam.x, cam.z)
      : { mx: cam.x, mz: cam.z };
    const wm = isNorthUp ? worldToNorthUpMap(waypoint.x, waypoint.z) : { mx: waypoint.x, mz: waypoint.z };
    const wScreenX = cx + (wm.mx - centerM.mx) * livePpm;
    const wScreenY = cy + (wm.mz - centerM.mz) * livePpm;
    return Math.hypot(sx - wScreenX, sy - wScreenY) <= 18;
  };

  const placeOrToggleCustomWaypointAtClient = (clientX: number, clientY: number) => {
    if (isClientNearActiveWaypoint(clientX, clientY)) {
      setWaypoint(null);
      setSelectedLegendId(null);
      return;
    }
    const hit = findLandmarkAtClientPoint(clientX, clientY);
    if (hit) {
      setSelectedLegendId(hit.id);
      flyMapCameraTo(hit.x, hit.z, Math.max(mapCamRef.current.targetZoom, 1.35));
      setWaypoint({ x: hit.x, z: hit.z, label: hit.title });
      return;
    }
    const worldPt = clientPointToWorld(clientX, clientY);
    if (!worldPt) return;

    let finalX = worldPt.wx;
    let finalZ = worldPt.wz;
    let label = getMinimapZoneLabel(
      activeLocation,
      finalX,
      1.66,
      finalZ,
      betuahFloor,
      betuahInClub
    );

    if (activeLocation !== 'BETUAH') {
      const roadSnap = snapPointToRoadSegment(finalX, finalZ);
      if (roadSnap && roadSnap.distToSegment <= 14) {
        finalX = roadSnap.projX;
        finalZ = roadSnap.projZ;
        if (roadSnap.seg.roadName) {
          label = roadSnap.seg.roadName;
        }
      }
    }

    setSelectedLegendId(null);
    setWaypoint({ x: finalX, z: finalZ, label: label || 'Titik GPS Kustom' });
  };

  const findLandmarkAtClientPoint = (clientX: number, clientY: number): MapLegendItem | null => {
    const container = fullMapContainerRef.current;
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cx = rect.width * 0.5;
    const cy = rect.height * 0.5;
    const cam = mapCamRef.current;
    const livePpm = (activeLocation === 'BETUAH' ? 5.2 : 2.2) * cam.zoom;
    const isNorthUp = activeLocation !== 'BETUAH';
    const centerM = isNorthUp
      ? worldToNorthUpMap(cam.x, cam.z)
      : { mx: cam.x, mz: cam.z };
    let best: MapLegendItem | null = null;
    let bestDist = 16;
    for (const item of allLegendItems) {
      const im = isNorthUp ? worldToNorthUpMap(item.x, item.z) : { mx: item.x, mz: item.z };
      const ix = cx + (im.mx - centerM.mx) * livePpm;
      const iy = cy + (im.mz - centerM.mz) * livePpm;
      const d = Math.hypot(sx - ix, sy - iy);
      if (d <= bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  };

  return (
    <>
      <aside
        data-testid="gta-minimap-hud"
        data-expanded={expanded ? 'true' : 'false'}
        data-riding={ridingVehicle}
        aria-label="Radar Minimap"
        hidden={fullMapOpen}
        className={`du-radar app-ui ${showTouchControls ? 'du-radar-touch' : ''}`}
        inert={fullMapOpen}
      >
        <div
          data-testid="gta-minimap-zone"
          className="du-radar-zone"
          style={{ maxWidth: mapWidth }}
        >
          {zoneLabel}
        </div>

        <div className="du-radar-frame">
          <button
            type="button"
            onClick={openFullMap}
            data-testid="gta-minimap-open-map-btn"
            title="Buka Peta & Legend (M)"
            aria-label="Buka Peta & Legend"
            className="du-radar-open"
          >
            <MapIcon aria-hidden="true" />
            <span>M</span>
          </button>

          <button
            type="button"
            onClick={toggleExpanded}
            title={expanded ? 'Perkecil Minimap (Z)' : 'Perluas Minimap (Z)'}
            aria-label={expanded ? 'Perkecil Minimap' : 'Perluas Minimap'}
            className="group block text-left overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-traffic"
          >
            <div className="relative overflow-hidden bg-[#102326]" style={{ width: mapWidth, height: mapHeight }}>
              <canvas
                ref={canvasRef}
                width={mapWidth}
                height={mapHeight}
                className="block w-full h-full"
                style={
                  expanded
                    ? undefined
                    : {
                        transform: `perspective(${RADAR_TILT_PERSPECTIVE_PX}px) rotateX(${RADAR_TILT_DEG}deg) scale(${RADAR_TILT_SCALE})`,
                        transformOrigin: '50% 70%',
                      }
                }
              />
              <canvas
                ref={overlayCanvasRef}
                width={mapWidth}
                height={mapHeight}
                className="pointer-events-none absolute inset-0 block w-full h-full"
              />

              {/* Top-right Zoom Trigger */}
              <div className="pointer-events-none absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded-[2px] bg-black/65 border border-white/15 px-1.5 py-0.5 text-[9px] app-mono font-semibold text-[#cbd5e1] group-hover:text-white">
                {expanded ? (
                  <Minimize2 className="w-2.5 h-2.5 text-white/80" aria-hidden="true" />
                ) : (
                  <Maximize2 className="w-2.5 h-2.5 text-white/80" aria-hidden="true" />
                )}
                <span>{showTouchControls ? (expanded ? '1x' : '2x') : 'Z'}</span>
              </div>

              {/* GTA V Bottom-Left Turn-by-Turn Arrow & GPS Road Distance Readout inside radar */}
              {waypoint && waypointDistM !== null && (
                <div
                  data-testid="minimap-waypoint-chip"
                  className="pointer-events-none absolute bottom-1.5 left-2 inline-flex items-center gap-1 text-[13px] font-extrabold tracking-tight text-white tabular-nums [text-shadow:0_1.5px_3px_rgba(0,0,0,0.98),0_0_2px_rgba(0,0,0,0.98)]"
                >
                  <span
                    aria-hidden="true"
                    data-testid="minimap-waypoint-turn"
                    className="text-[#ffefae]"
                  >
                    {GPS_TURN_ARROWS[waypointTurn]}
                  </span>
                  <span>
                    {waypointDistM >= 1000
                      ? `${(waypointDistM / 1000).toFixed(2)}km`
                      : `${waypointDistM}m`}
                  </span>
                </div>
              )}
            </div>

            {/* GTA V Bottom Indicator: ONLY Health Bar */}
            {(() => {
              const hpPercent = Math.max(
                0,
                Math.min(100, Math.round((playerHealth / Math.max(1, playerMaxHealth)) * 100))
              );
              const isLowHp = hpPercent <= 25;
              const isMidHp = hpPercent > 25 && hpPercent <= 50;
              const hpFillClass = isLowHp
                ? 'bg-[#dc2626] motion-safe:animate-pulse'
                : isMidHp
                  ? 'bg-[#d99b26]'
                  : 'bg-[#56a95b]';
              const hpTrackClass = isLowHp
                ? 'bg-[#3f1414]'
                : isMidHp
                  ? 'bg-[#3a2a10]'
                  : 'bg-[#1b381e]';
              return (
                <div className="bg-black pt-[2px]" style={{ width: mapWidth }}>
                  <div
                    data-testid="player-health-bar"
                    role="progressbar"
                    aria-label="Kesehatan Pemain"
                    aria-valuemin={0}
                    aria-valuemax={playerMaxHealth}
                    aria-valuenow={playerHealth}
                    title={`HP ${playerHealth}/${playerMaxHealth}`}
                    className={`relative h-[9px] w-full overflow-hidden ${hpTrackClass}`}
                  >
                    <span
                      className={`block h-full transition-[width,background-color] duration-150 ${hpFillClass}`}
                      style={{ width: `${hpPercent}%` }}
                    />
                    <span data-testid="player-health-value" className="sr-only">
                      {playerHealth}
                    </span>
                  </div>
                </div>
              );
            })()}
          </button>
        </div>
      </aside>

      {/* Desktop area-name announcement; touch layouts already show the zone caption above the radar */}
      <LocationRevealCard
        zoneLabel={zoneLabel}
        suppressed={fullMapOpen || showTouchControls}
        lastRevealedRef={revealedZoneRef}
        elevatedForVehicle={ridingVehicle}
      />

      {fullMapOpen && (
        <div
          data-testid="gta-full-map-modal"
          ref={focusDialog}
          role="dialog"
          aria-modal="true"
          aria-label="Peta Dipatiukur District"
          className="du-map app-ui"
        >
          {/* Full-Bleed HiDPI Interactive Cartographic Canvas */}
          <div
            ref={fullMapContainerRef}
            className={`absolute inset-0 touch-none ${
              activeHoverItem ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
            }`}
            onPointerDown={(e) => {
              if (e.button !== 0 && e.pointerType === 'mouse') return;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
              mapCamRef.current.velX = 0;
              mapCamRef.current.velZ = 0;
              dragRef.current = {
                active: true,
                moved: false,
                startX: e.clientX,
                startY: e.clientY,
                lastX: e.clientX,
                lastY: e.clientY,
                lastMoveMs: nowMs,
              };
            }}
            onPointerMove={(e) => {
              if (dragRef.current.active) {
                const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
                const dtDrag = Math.max(0.004, Math.min(0.05, (nowMs - dragRef.current.lastMoveMs) / 1000));
                const dx = e.clientX - dragRef.current.lastX;
                const dy = e.clientY - dragRef.current.lastY;
                if (
                  Math.hypot(e.clientX - dragRef.current.startX, e.clientY - dragRef.current.startY) > 5
                ) {
                  dragRef.current.moved = true;
                }
                dragRef.current.lastX = e.clientX;
                dragRef.current.lastY = e.clientY;
                dragRef.current.lastMoveMs = nowMs;

                const cam = mapCamRef.current;
                const livePpm = (activeLocation === 'BETUAH' ? 5.2 : 2.2) * cam.zoom;
                let worldDx = -dx / livePpm;
                let worldDz = -dy / livePpm;
                if (activeLocation !== 'BETUAH') {
                  const curM = worldToNorthUpMap(cam.targetX, cam.targetZ);
                  const nextW = northUpMapToWorld(curM.mx - dx / livePpm, curM.mz - dy / livePpm);
                  worldDx = nextW.x - cam.targetX;
                  worldDz = nextW.z - cam.targetZ;
                }
                cam.targetX += worldDx;
                cam.targetZ += worldDz;
                // Exponentially smooth flick velocity for silky kinetic glide on release
                const instVx = worldDx / dtDrag;
                const instVz = worldDz / dtDrag;
                cam.velX = cam.velX * 0.45 + instVx * 0.55;
                cam.velZ = cam.velZ * 0.45 + instVz * 0.55;
                return;
              }
              const hit = findLandmarkAtClientPoint(e.clientX, e.clientY);
              setHoveredLegendId(hit ? hit.id : null);
            }}
            onPointerUp={(e) => {
              const wasClick = dragRef.current.active && !dragRef.current.moved;
              const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
              if (nowMs - dragRef.current.lastMoveMs > 80) {
                mapCamRef.current.velX = 0;
                mapCamRef.current.velZ = 0;
              }
              dragRef.current.active = false;
              if (wasClick && fullMapContainerRef.current) {
                placeOrToggleCustomWaypointAtClient(e.clientX, e.clientY);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              placeOrToggleCustomWaypointAtClient(e.clientX, e.clientY);
            }}
            onPointerCancel={() => {
              dragRef.current.active = false;
            }}
            onPointerLeave={() => {
              dragRef.current.active = false;
              setHoveredLegendId(null);
            }}
          >
            <canvas
              ref={fullMapCanvasRef}
              width={mapViewportSize.w}
              height={mapViewportSize.h}
              className="block w-full h-full"
            />
          </div>

          <header className="du-map-header">
            <div className="du-map-title">
              <MapIcon aria-hidden="true" />
              <div className="min-w-0">
                <h2>
                  {activeLocation === 'BETUAH' ? 'Peta Warmindo Betuah' : 'Peta Dipatiukur District'}
                </h2>
                <div className="flex items-center gap-2 mt-0.5 text-[11px] app-mono text-[#a3b1c6] tabular-nums">
                  <span className="truncate max-w-[180px] sm:max-w-[260px] text-[#e8ecf2] font-medium">
                    {zoneLabel}
                  </span>
                  {liveTelemetry && (
                    <>
                      <span aria-hidden="true" className="text-white/25">/</span>
                      <span>
                        X {Math.round(liveTelemetry.x)} Z {Math.round(liveTelemetry.z)}
                      </span>
                      <span aria-hidden="true" className="text-white/25">/</span>
                      <span>Arah {headingCardinal}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              {waypoint && (
                <div className="flex items-center gap-2 pl-3 pr-1.5 py-1 rounded-[2px] bg-[#132527] border border-[#ffcd40]/65 shadow-[0_8px_24px_rgba(4,6,10,0.65)]">
                  <Navigation className="w-3.5 h-3.5 text-[#ffcd40] shrink-0" strokeWidth={2} aria-hidden="true" />
                  <div className="text-[11px] leading-tight">
                    <div className="font-semibold text-[#fff6cf] max-w-[168px] truncate">
                      {waypoint.label}
                    </div>
                    {activeWaypointDist !== null && (
                      <div className="app-mono text-[10px] text-[#ffdf84] tabular-nums">
                        {activeWaypointDist >= 1000
                          ? `${(activeWaypointDist / 1000).toFixed(2)} km`
                          : `${activeWaypointDist} m`}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    data-testid="gta-map-clear-waypoint-btn"
                    onClick={() => {
                      setWaypoint(null);
                      setSelectedLegendId(null);
                    }}
                    className="cursor-pointer ml-1 inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-[2px] bg-tarmac hover:bg-pressed border border-[#ffcd40]/35 text-[11px] font-semibold text-[#fff6cf] transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffcd40]"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Hapus GPS</span>
                  </button>
                </div>
              )}

              {!legendDrawerOpen && (
                <button
                  type="button"
                  onClick={() => setLegendDrawerOpen(true)}
                  aria-label="Buka Daftar Lokasi"
                  className="cursor-pointer inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-[2px] bg-[#102426] hover:bg-[#18202c] border border-white/15 text-xs font-semibold text-[#e8ecf2] shadow-[0_8px_24px_rgba(4,6,10,0.55)] transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-traffic"
                >
                  <PanelLeftOpen className="w-4 h-4 text-[#a3b1c6]" strokeWidth={1.75} aria-hidden="true" />
                  <span>Daftar Lokasi</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setFullMapOpen(false)}
                aria-label="Tutup Peta"
                className="cursor-pointer inline-flex items-center gap-2 min-h-[40px] px-3.5 py-1.5 rounded-[2px] bg-[#102426] hover:bg-[#1a2230] border border-white/20 text-xs font-semibold text-[#e8ecf2] shadow-[0_8px_24px_rgba(4,6,10,0.55)] transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-traffic"
              >
                <span>Tutup</span>
                <kbd className="app-mono text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[#1a2230] border border-white/15 text-[#a3b1c6]">
                  M / ESC
                </kbd>
              </button>
            </div>
          </header>

          {/* Left Collapsible Pro Cartographic Legend Drawer (Desktop Side Panel / Mobile Bottom Sheet) */}
          {legendDrawerOpen && (
            <aside
              data-testid="gta-map-legend"
              aria-label="Daftar Lokasi Peta"
              className="du-directory"
            >
              <div className="du-directory-heading">
                <h3>Lokasi <span>{filteredLegendItems.length}</span></h3>
                <button
                  type="button"
                  onClick={() => setLegendDrawerOpen(false)}
                  aria-label="Sembunyikan Daftar Lokasi"
                  title="Sembunyikan daftar lokasi"
                  className="cursor-pointer size-8 inline-flex items-center justify-center rounded-[2px] bg-white/[0.04] hover:bg-white/[0.12] border border-white/10 text-[#94a3b8] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-traffic"
                >
                  <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>

              {/* Search Input + Category Segmented Filter */}
              <div className="du-search">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#94a3b8]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={legendSearch}
                    onChange={(e) => setLegendSearch(e.target.value)}
                    placeholder="Cari gedung, kafe, halte..."
                    aria-label="Cari lokasi di peta"
                    className="w-full min-h-[34px] pl-8 pr-7 py-1.5 rounded-[2px] bg-[#091819] border border-white/12 text-[12px] text-[#f4f5f7] placeholder:text-[#64748b] focus-visible:outline-none focus-visible:border-traffic focus-visible:ring-1 focus-visible:ring-traffic"
                  />
                  {legendSearch && (
                    <button
                      type="button"
                      onClick={() => setLegendSearch('')}
                      aria-label="Hapus pencarian"
                      className="cursor-pointer absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-[2px] text-[#94a3b8] hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  )}
                </div>

                {activeLocation !== 'BETUAH' && (
                  <div
                    role="group"
                    aria-label="Filter kategori lokasi"
                  className="du-categories"
                  >
                    {LEGEND_CATEGORY_TABS.map((tab) => {
                      const active = legendCategory === tab.value;
                      return (
                        <button
                          key={tab.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setLegendCategory(tab.value)}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Scrollable Directory List with Dark Scrollbar & Genuine Empty State */}
              <div className="du-results app-scroll-dark">
                {filteredLegendItems.length === 0 ? (
                  <div className="px-4 py-8 text-center space-y-2.5">
                    <p className="text-xs font-medium text-[#e8ecf2]">
                      Tidak ada lokasi cocok untuk "{legendSearch.trim()}".
                    </p>
                    <p className="text-[11px] text-[#94a3b8]">
                      Coba kata kunci lain atau tampilkan semua kategori.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setLegendSearch('');
                        setLegendCategory('ALL');
                      }}
                      className="cursor-pointer inline-flex items-center justify-center min-h-[34px] px-3 py-1.5 rounded-[2px] bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-semibold text-[#f4f5f7] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-traffic"
                    >
                      Tampilkan Semua Lokasi
                    </button>
                  </div>
                ) : (
                  filteredLegendItems.map((item) => {
                    const isSelected = selectedLegendId === item.id;
                    const isActiveGps =
                      waypoint !== null &&
                      Math.abs(waypoint.x - item.x) < 1 &&
                      Math.abs(waypoint.z - item.z) < 1;
                    const distM = liveTelemetry
                      ? Math.round(Math.hypot(item.x - liveTelemetry.x, item.z - liveTelemetry.z))
                      : null;
                    const distLabel =
                      distM === null
                        ? null
                        : distM >= 1000
                          ? `${(distM / 1000).toFixed(1)}km`
                          : `${distM}m`;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={isSelected}
                        onMouseEnter={() => setHoveredLegendId(item.id)}
                        onMouseLeave={() =>
                          setHoveredLegendId((prev) => (prev === item.id ? null : prev))
                        }
                        onClick={() => {
                          setSelectedLegendId(item.id);
                          flyMapCameraTo(item.x, item.z, Math.max(mapCamRef.current.targetZoom, 1.35));
                          setWaypoint({ x: item.x, z: item.z, label: item.title });
                        }}
                      className="du-place"
                      data-route={isActiveGps}
                      >
                        <span className="size-7 shrink-0 rounded-[2px] bg-[#091819] border border-white/10 inline-flex items-center justify-center">
                          <img
                            src={getGtaBlipUrl(item.sprite)}
                            alt=""
                            width={18}
                            height={18}
                            draggable={false}
                            className="w-[18px] h-[18px] object-contain select-none"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`text-[14px] font-semibold truncate leading-tight ${
                                isSelected ? 'text-traffic' : 'text-[#f4f5f7]'
                              }`}
                            >
                              {item.title === 'HokBen & TOMORO Coffee Dago' ? 'HokBen & Tomoro Dago' : item.title}
                            </span>
                            {isActiveGps && (
                              <span className="shrink-0 app-mono text-[10px] font-bold uppercase tracking-[0.08em] px-1 py-0.5 rounded-[1px] bg-[#ffcd40]/25 border border-[#ffcd40]/60 text-[#ffefae] leading-none">
                                GPS
                              </span>
                            )}
                          </div>
                        <div className="du-description">
                            {item.subtitle}
                          </div>
                        </div>
                        {distLabel !== null && (
                          <span
                            className={`app-mono text-[12px] font-bold tabular-nums shrink-0 ${
                              isSelected ? 'text-traffic' : 'text-[#94a3b8]'
                            }`}
                          >
                            {distLabel}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              {/* Compact GTA V Symbol Key Footer */}
              <div className="du-map-symbols">
                <span className="inline-flex items-center gap-1.5">
                  <img
                    src={getGtaBlipUrl('radar_centre')}
                    alt=""
                    width={13}
                    height={13}
                    draggable={false}
                    className="w-[13px] h-[13px] object-contain select-none"
                  />
                  Kamu
                </span>
                <span className="w-px h-3 bg-white/10" aria-hidden="true" />
                <span className="inline-flex items-center gap-1.5">
                  <img
                    src={getGtaBlipUrl('radar_waypoint')}
                    alt=""
                    width={13}
                    height={13}
                    draggable={false}
                    className="w-[13px] h-[13px] object-contain select-none"
                  />
                  GPS
                </span>
                <span className="w-px h-3 bg-white/10" aria-hidden="true" />
                <span className="inline-flex items-center gap-1.5">
                  <img
                    src={getGtaBlipUrl('radar_level')}
                    alt=""
                    width={13}
                    height={13}
                    draggable={false}
                    className="w-[13px] h-[13px] object-contain select-none"
                  />
                  Pemain
                </span>
              </div>
            </aside>
          )}

          {/* Mobile-only Compact Map Zoom & Recenter Controls (avoids bottom directory drawer) */}
          <div className="du-map-touch">
            <button
              type="button"
              onClick={() => nudgeMapZoom(1.25)}
              aria-label="Perbesar Peta Mobile"
              className="cursor-pointer min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#e8ecf2] active:bg-white/10"
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => nudgeMapZoom(0.8)}
              aria-label="Perkecil Peta Mobile"
              className="cursor-pointer min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#e8ecf2] active:bg-white/10"
            >
              <Minus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                const t = getPlayerTelemetry();
                if (t) flyMapCameraTo(t.x, t.z, 1.15);
                else nudgeMapZoom(1.15 / Math.max(0.22, mapCamRef.current.targetZoom));
                setSelectedLegendId(null);
              }}
              aria-label="Pusatkan Peta ke Posisi Saya"
              className="cursor-pointer min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-traffic active:bg-white/10"
            >
              <Crosshair className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          {/* Compact Bottom Keybind Hint Strip (Desktop, cleanly clear of both Legend Drawer & Right Scale Bar) */}
          <div
            className="du-map-keys"
            data-open={legendDrawerOpen}
          >
            <span className="inline-flex items-center gap-1.5">
              <span>Zoom</span>
              <kbd className="app-mono text-[9.5px] font-bold px-1.5 py-0.5 rounded-[1px] bg-white/12 border border-white/20 text-white leading-none">
                SCROLL
              </kbd>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span>Geser</span>
              <kbd className="app-mono text-[9.5px] font-bold px-1.5 py-0.5 rounded-[1px] bg-white/12 border border-white/20 text-white leading-none">
                DRAG
              </kbd>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span>GPS</span>
              <kbd className="app-mono text-[9.5px] font-bold px-1.5 py-0.5 rounded-[1px] bg-white/12 border border-white/20 text-white leading-none">
                KLIK
              </kbd>
            </span>
          </div>

          {/* Bottom-Right Map Instrument Bar: Scale, Compass, Zoom & Camera Actions */}
          <div className="du-map-tools">
            {/* Hover Pin Readout (only shown when hovering a landmark pin) */}
            {activeHoverItem && liveTelemetry && (
              <div className="px-3 py-2 rounded-[2px] bg-[#102426] border border-white/15 shadow-[0_8px_24px_rgba(4,6,10,0.55)] text-right">
                <div className="text-xs font-semibold text-[#e8ecf2]">{activeHoverItem.title}</div>
                <div className="text-[11px] text-[#a3b1c6] mt-0.5">
                  {CATEGORY_VISUALS[activeHoverItem.category].label} ·{' '}
                  <span className="app-mono tabular-nums text-traffic">
                    {Math.round(
                      Math.hypot(activeHoverItem.x - liveTelemetry.x, activeHoverItem.z - liveTelemetry.z)
                    )}
                    m
                  </span>
                </div>
              </div>
            )}

            <div className="pointer-events-auto flex items-center gap-2">
              {/* Dynamic Cartographic Scale & North Indicator */}
              <div className="flex items-center gap-3 px-3 min-h-[38px] rounded-[2px] bg-[#102426] border border-white/14 shadow-[0_8px_24px_rgba(4,6,10,0.55)]">
                <span className="app-mono text-[11px] font-bold text-[#e8ecf2]" title="Utara di atas">
                  U ↑
                </span>
                <span aria-hidden="true" className="h-3.5 w-[1px] bg-white/15" />
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block h-1.5 border-x border-b border-[#e8ecf2]/80"
                    style={{ width: Math.max(36, Math.min(130, scaleBarPx)) }}
                  />
                  <span className="app-mono text-[11px] tabular-nums text-[#a3b1c6]">
                    {scaleMeters}m
                  </span>
                </div>
              </div>

              {/* Zoom & View Toolbar */}
              <div className="flex items-center rounded-[2px] bg-district/94 border border-white/14 shadow-[0_8px_24px_rgba(4,6,10,0.55)] divide-x divide-white/10">
                <button
                  type="button"
                  onClick={() => nudgeMapZoom(0.8)}
                  aria-label="Perkecil Peta"
                  title="Perkecil peta (-)"
                  className="cursor-pointer min-w-[38px] min-h-[38px] inline-flex items-center justify-center text-[#a3b1c6] hover:text-[#e8ecf2] hover:bg-white/8 transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-traffic"
                >
                  <Minus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <span className="app-mono text-[11px] tabular-nums text-[#e8ecf2] px-2.5 min-w-[48px] text-center">
                  {Math.round(mapZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => nudgeMapZoom(1.25)}
                  aria-label="Perbesar Peta"
                  title="Perbesar peta (+)"
                  className="cursor-pointer min-w-[38px] min-h-[38px] inline-flex items-center justify-center text-[#a3b1c6] hover:text-[#e8ecf2] hover:bg-white/8 transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-traffic"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const t = getPlayerTelemetry();
                    if (t) flyMapCameraTo(t.x, t.z, 1.15);
                    else nudgeMapZoom(1.15 / Math.max(0.22, mapCamRef.current.targetZoom));
                    setSelectedLegendId(null);
                  }}
                  title="Pusatkan ke posisi pemain (Home)"
                  className="cursor-pointer min-h-[38px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#e8ecf2] hover:bg-white/8 transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-traffic"
                >
                  <Crosshair className="w-3.5 h-3.5 text-traffic" strokeWidth={1.75} aria-hidden="true" />
                  <span>Posisi Saya</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeLocation === 'BETUAH') {
                      flyMapCameraTo(75, 4, 0.95);
                    } else {
                      // Smoothly fly out to the entire Dago–Dipati Ukur Bandung road loop
                      flyMapCameraTo(185, -580, 0.22);
                    }
                    setSelectedLegendId(null);
                  }}
                  title="Tampilkan seluruh koridor peta"
                  className="cursor-pointer min-h-[38px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#a3b1c6] hover:text-[#e8ecf2] hover:bg-white/8 transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-traffic"
                >
                  <Scan className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Seluruh Peta</span>
                </button>
              </div>
            </div>
          </div>
          {activeLocation !== 'BETUAH' && (
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer"
              className="pointer-events-auto absolute bottom-0 right-0 z-20 bg-black/80 px-2 text-[10px] leading-4 text-white hover:underline">
              © OpenStreetMap contributors
            </a>
          )}
        </div>
      )}
    </>
  );
}
