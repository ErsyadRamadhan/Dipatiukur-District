import { TOKO_BUKU_CENTER_Z, TOMORO_INDOMARET_SEAM_Z, TOMORO_NORTH_EDGE_Z } from './tomoroFrontage';
import * as THREE from 'three';
import type { StreetSurfaceDetail } from './DagoSurfaceDetail';
import { BANDUNG_ASPHALT_REPEAT_M, createBandungRoadAsphaltTextures, createPbrMaterialParams } from './BandungCityTextures';
import type { GraphicsQuality } from '../store/useLabStore';
import { COURTYARD_UPPER_Y, DIPATI_UKUR_SHIFT_X, KAMPUS_DAGO_FRONT_SHIFT_Z, RADEN_PATAH_TREES } from './labLayout';
import { loadDuBuilding } from './loadDuBuilding';
import { applyBandungElevationToObject } from './bandungElevationProfile';
import {
  attachFoliageWindSway,
  createBotanicalLeafClusterTexture,
  createCrossedBotanicalCardGeometry,
  createReflectiveWindowTexture,
} from './CourtyardVisualAssets';
import {
  createOpenSourceCarManager,
  repairWorldCarById,
  type OpenSourceCarVariant,
} from './OpenSourceCarLoader';
import {
  createOpenSourceMotorcycleManager,
  createReversibleParkedBikeBatch,
  type ReversibleParkedBikeBatch,
} from './OpenSourceMotorcycleLoader';
import { stepStreetTraffic, type TrafficAgent } from './StreetTrafficSystem';
import { stepCityTraffic } from './cityTrafficRoutes';
import { buildUnikommartAlfamart } from './UnikommartBuilder';
import { buildUnikomCampusBuildings } from './UnikomBuildingsBuilder';
import {
  UNIKOM_BASEMENT_PARKED_CARS_GROUP_NAME,
  isNearUnikomBasementOpenings,
} from './UnikomSmartBasementBuilder';
import { buildWarungNasiSpg } from './WarungNasiSpgBuilder';
import { buildMasjidBaiturrahman } from './MasjidBaiturrahmanBuilder';
import { buildMasjidSouthKiosks } from './MasjidSouthKiosksBuilder';
import { buildHitsUnikomRadioBuilding } from './HitsUnikomRadioBuildingBuilder';
import { buildHitsUnikomRadioMainStation } from './HitsUnikomRadioMainBuilder';
import { buildDipatiUkurOppositeSmartBlock } from './DipatiUkurOppositeSmartBuilder';
import { buildSppgLebakGedeBuilding } from './SppgLebakGedeBuilder';
import { buildDipatiUkurHeritageHouses } from './DipatiUkurHeritageHousesBuilder';
import { buildRicheeseFactoryBuilding } from './RicheeseFactoryBuilder';
import { buildIndomaretDipatiUkurBuilding } from './IndomaretDipatiUkurBuilder';
import { buildDipatiUkurNorthToBetuahRow } from './DipatiUkurNorthToBetuahBuilder';
import { buildAkhbarToIthbRow } from './AkhbarToIthbRowBuilder';
import { buildYamahaSentraAnugrahRow } from './YamahaSentraAnugrahBuilder';
import { buildBrotherChangRow } from './BrotherChangDipatiUkurBuilder';
import { buildIthbToMakaroniNgeheRow } from './IthbToMakaroniNgeheBuilder';
import { buildNeoHotelDipatiUkur } from './NeoHotelDipatiUkurBuilder';
import { buildNeoToSekeloaRow } from './NeoToSekeloaRowBuilder';
import { buildSekeloaToRizkiEyeRow } from './SekeloaToRizkiEyeRowBuilder';
import { buildAlmazDayTransRow } from './AlmazDayTransRowBuilder';
import { buildCircleKLintasSimpangDagoRow } from './CircleKLintasSimpangDagoBuilder';
import { buildSimpangDagoWestNorthRow } from './SimpangDagoWestNorthBuilder';
import { buildSimpangDagoWestSouthRow } from './SimpangDagoWestSouthBuilder';
import { buildDipatiUkurStreetProps } from './StreetPropsLoader';
import { buildBetuahOppositeEstate } from './BetuahOppositeEstateBuilder';
import { buildRaraySaeFourCsBuilding } from './RaraySaeFourCsBuilder';
import { buildTomoroCoffeeBuilding } from './TomoroCoffeeBuilder';
import { createDamagedMiracleApronTexture } from './UnikomMiracleBuilder';
import {
  buildKampusDagoFrontParking,
  buildKampusDagoOppositeKiosks,
} from './KampusDagoFrontAndKiosksBuilder';
import { buildKampusDagoSouthSideVilla } from './KampusDagoSouthSideBuilder';
import {
  batchStaticMeshes,
  splitMultiMaterialMeshes,
  type StaticBatchResult,
} from './scenePerfUtils';

const INDRIVE_BILLBOARD_POSTER_URL = '/textures/unikom/poster_indrive_billboard.jpg';
const BANDO_BACK_POSTER_URL = '/textures/unikom/poster_bando_back.jpg';
const HARALD_BARBERSHOP_POSTER_URL = '/textures/unikom/poster_harald_barbershop.jpg';
const HARALD_QUOTE_POSTER_URL = '/textures/unikom/poster_harald_quote.jpg';

export interface DagoToUnikomStreetHandle {
  staticGroup: THREE.Group;
  dynamicGroup: THREE.Group;
  dynamicSubtrees: THREE.Object3D[];
  culledBuildingGroups: THREE.Object3D[];
  persistentLights: THREE.Light[];
  interactables: THREE.Object3D[];
  trafficAgents: TrafficAgent[];
  assetsReady: Promise<void>;
  /**
   * `forceAll = true` shows every zone for shader warmup. `false` returns to distance culling and immediately shows
   * the zones and vehicles around `focus` (the player's position); without `focus` it uses the Kampus Dago gate.
   */
  setForceAllVisibleForWarmup: (forceAll: boolean, focus?: { x: number; z: number }) => void;
  applyQuality: (quality: GraphicsQuality) => void;
  update: (
    dtSec: number,
    timeSec: number,
    active: boolean,
    stepOwnTraffic?: boolean,
    playerPos?: { x: number; z: number },
    renderDistance?: number
  ) => void;
  dispose: () => void;
}

export interface DagoToUnikomStreetOptions {
  loadExternalModels?: boolean;
  streetDetail?: StreetSurfaceDetail;
  windTimeUniform?: { value: number };
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function makeCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function configureTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Bandung concrete sidewalk paving tile diffuse + bump map.
 */
function createSidewalkPavingTextures(
  repeatX: number,
  repeatY: number
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null {
  const diff = makeCanvas(512, 512);
  const bump = makeCanvas(512, 512);
  if (!diff || !bump) return null;

  const { ctx } = diff;
  const { ctx: bctx } = bump;
  const rng = createRng(5521);

  ctx.fillStyle = '#aeb4bc';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#989898';
  bctx.fillRect(0, 0, 512, 512);

  const tiles = 8;
  const step = 512 / tiles;
  for (let r = 0; r < tiles; r += 1) {
    for (let c = 0; c < tiles; c += 1) {
      const shade = 158 + Math.floor(rng() * 26);
      const warm = Math.floor(rng() * 8) - 2;
      ctx.fillStyle = `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.7)}, ${shade - 4})`;
      ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);

      if (rng() > 0.74) {
        ctx.fillStyle = `rgba(74, 86, 62, ${0.08 + rng() * 0.1})`;
        ctx.fillRect(c * step + 3, r * step + 3, step - 6, step - 6);
      }

      const bVal = 155 + Math.floor(rng() * 28);
      bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bctx.fillRect(c * step + 3, r * step + 3, step - 6, step - 6);
    }
  }

  ctx.strokeStyle = 'rgba(62, 67, 74, 0.56)';
  ctx.lineWidth = 3;
  bctx.strokeStyle = '#363636';
  bctx.lineWidth = 4;
  for (let i = 0; i <= tiles; i += 1) {
    const pos = i * step;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, 512);
    ctx.moveTo(0, pos);
    ctx.lineTo(512, pos);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(pos, 0);
    bctx.lineTo(pos, 512);
    bctx.moveTo(0, pos);
    bctx.lineTo(512, pos);
    bctx.stroke();
  }

  for (let i = 0; i < 5200; i += 1) {
    const x = Math.floor(rng() * 512);
    const y = Math.floor(rng() * 512);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(28,32,36,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  return {
    map: configureTex(diff.canvas, repeatX, repeatY, true),
    bumpMap: configureTex(bump.canvas, repeatX, repeatY, false),
  };
}

/**
 * Authentic Bandung black-and-white painted curb (kanstin hitam-putih).
 */
function createBandungCurbTexture(repeatLength: number): THREE.CanvasTexture | null {
  const res = makeCanvas(512, 64);
  if (!res) return null;
  const { canvas, ctx } = res;
  const rng = createRng(6123);

  ctx.fillStyle = '#dde1e6';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1c2026';
  ctx.fillRect(256, 0, 256, 64);

  // Road splash & scuffing along lower curb edge
  const dirt = ctx.createLinearGradient(0, 32, 0, 64);
  dirt.addColorStop(0, 'rgba(66, 62, 54, 0)');
  dirt.addColorStop(1, 'rgba(54, 50, 42, 0.52)');
  ctx.fillStyle = dirt;
  ctx.fillRect(0, 32, 512, 32);

  for (let i = 0; i < 800; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(40,40,40,0.12)' : 'rgba(220,220,220,0.08)';
    ctx.fillRect(Math.floor(rng() * 512), Math.floor(rng() * 64), 3, 2);
  }

  return configureTex(canvas, repeatLength, 1, true);
}

/**
 * Weathered Bandung concrete/plaster facade texture with subtle tropical rain streaks.
 */
function createPlasterFacadeTexture(baseHex: string, seed: number): THREE.CanvasTexture | null {
  const res = makeCanvas(256, 256);
  if (!res) return null;
  const { canvas, ctx } = res;
  const rng = createRng(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal plaster joints & tropical rain drip stains
  for (let y = 0; y < 256; y += 64) {
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, 256, 2);
  }
  for (let s = 0; s < 18; s += 1) {
    const sx = rng() * 256;
    const sh = 40 + rng() * 140;
    const g = ctx.createLinearGradient(sx, 0, sx, sh);
    g.addColorStop(0, 'rgba(38, 42, 36, 0.14)');
    g.addColorStop(1, 'rgba(38, 42, 36, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, 0, 4 + rng() * 10, sh);
  }
  for (let i = 0; i < 1600; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(Math.floor(rng() * 256), Math.floor(rng() * 256), 2, 2);
  }

  return configureTex(canvas, 2, 2, true);
}

/**
 * Indonesian rolling-door / folding-gate shutter texture for Jl. Dipati Ukur ruko.
 */
function createRollingDoorTexture(baseHex: string): THREE.CanvasTexture | null {
  const res = makeCanvas(256, 256);
  if (!res) return null;
  const { canvas, ctx } = res;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 12) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y + 8, 256, 4);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(126, 0, 4, 256);
  ctx.fillStyle = 'rgba(24,28,34,0.38)';
  ctx.fillRect(0, 224, 256, 32);

  return configureTex(canvas, 1, 1, true);
}

/**
 * Indonesian clay roof tile (genteng Bandung) texture.
 */
function createTerracottaTileTexture(tintHex: string, seed: number): THREE.CanvasTexture | null {
  const res = makeCanvas(256, 256);
  if (!res) return null;
  const { canvas, ctx } = res;
  const rng = createRng(seed);

  ctx.fillStyle = tintHex;
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal overlapping courses
  for (let y = 0; y < 256; y += 20) {
    ctx.fillStyle = 'rgba(25, 12, 8, 0.28)';
    ctx.fillRect(0, y + 16, 256, 4);
    ctx.fillStyle = 'rgba(255, 220, 190, 0.08)';
    ctx.fillRect(0, y, 256, 3);
    for (let x = 0; x < 256; x += 18) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,210,175,0.06)';
      ctx.fillRect(x, y, 16, 16);
      ctx.fillStyle = 'rgba(18, 10, 6, 0.22)';
      ctx.fillRect(x + 16, y, 2, 20);
    }
  }
  // Tropical weathering/moss variation
  for (let i = 0; i < 650; i += 1) {
    ctx.fillStyle = rng() > 0.65 ? 'rgba(35, 38, 24, 0.16)' : 'rgba(20, 10, 6, 0.12)';
    ctx.fillRect(Math.floor(rng() * 256), Math.floor(rng() * 256), 5, 5);
  }
  return configureTex(canvas, 3, 3, true);
}

/**
 * Gritty weathered Bandung concrete parking lot slab texture (cracks, expansion seams,
 * curved tire tracks from the street gate, oil stains, sandy dust & edge moss).
 */
function createDirtyParkingConcreteTexture(): THREE.CanvasTexture | null {
  const res = makeCanvas(512, 512);
  if (!res) return null;
  const { canvas, ctx } = res;
  const rng = createRng(7721);

  // Base dusty weathered concrete
  ctx.fillStyle = '#9e9a92';
  ctx.fillRect(0, 0, 512, 512);

  // Mottled warm/cool concrete weathering patches
  const patchColors = [
    'rgba(138, 133, 124, 0.24)',
    'rgba(173, 168, 159, 0.22)',
    'rgba(118, 114, 106, 0.20)',
    'rgba(156, 146, 130, 0.16)',
  ];
  for (let i = 0; i < 160; i += 1) {
    ctx.fillStyle = patchColors[i % patchColors.length];
    const rx = rng() * 512;
    const ry = rng() * 512;
    const rw = 24 + rng() * 78;
    const rh = 18 + rng() * 64;
    ctx.fillRect(rx - rw * 0.5, ry - rh * 0.5, rw, rh);
  }

  // Concrete slab expansion-joint grid seams (4x4 slabs) + branching hairline cracks
  ctx.strokeStyle = 'rgba(42, 39, 35, 0.52)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i += 1) {
    const pos = i * 128 + (rng() - 0.5) * 6;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos + (rng() - 0.5) * 4, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(512, pos + (rng() - 0.5) * 4);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(34, 31, 28, 0.42)';
  ctx.lineWidth = 1.2;
  for (let c = 0; c < 26; c += 1) {
    let cx = rng() * 512;
    let cy = rng() * 512;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const steps = 4 + Math.floor(rng() * 5);
    for (let s = 0; s < steps; s += 1) {
      cx += (rng() - 0.5) * 34;
      cy += (rng() - 0.5) * 34;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Curved dark rubber tire-track arcs sweeping in from the East gate (right side, mid-V)
  ctx.lineCap = 'round';
  for (const offset of [-18, 18, -8, 28]) {
    ctx.strokeStyle = 'rgba(46, 44, 41, 0.22)';
    ctx.lineWidth = 14 + rng() * 6;
    ctx.beginPath();
    ctx.moveTo(512, 235 + offset);
    ctx.quadraticCurveTo(340, 225 + offset * 0.8, 145, 165 + offset * 1.4);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(54, 50, 45, 0.16)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(512, 245 + offset);
    ctx.quadraticCurveTo(360, 290 + offset, 130, 345 + offset);
    ctx.stroke();
  }

  // Dark oil-stain puddles near black MPV zone (North-East) & trash mound corner (North-West)
  const stains: Array<[number, number, number, number, number]> = [
    [418, 68, 34, 22, 0.34],
    [438, 86, 22, 16, 0.28],
    [136, 44, 48, 26, 0.38],
    [182, 56, 36, 20, 0.32],
    [290, 242, 28, 18, 0.2],
    [92, 330, 32, 22, 0.24],
  ];
  for (const [sx, sy, rx, ry, alpha] of stains) {
    const grad = ctx.createRadialGradient(sx, sy, 3, sx, sy, Math.max(rx, ry));
    grad.addColorStop(0, `rgba(26, 24, 22, ${alpha})`);
    grad.addColorStop(1, 'rgba(26, 24, 22, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Damp mildew / moss staining along all 4 perimeter edges
  const northGrad = ctx.createLinearGradient(0, 0, 0, 56);
  northGrad.addColorStop(0, 'rgba(34, 42, 26, 0.48)');
  northGrad.addColorStop(1, 'rgba(34, 42, 26, 0)');
  ctx.fillStyle = northGrad;
  ctx.fillRect(0, 0, 512, 56);

  const southGrad = ctx.createLinearGradient(0, 512, 0, 458);
  southGrad.addColorStop(0, 'rgba(42, 52, 30, 0.44)');
  southGrad.addColorStop(1, 'rgba(42, 52, 30, 0)');
  ctx.fillStyle = southGrad;
  ctx.fillRect(0, 458, 512, 54);

  const westGrad = ctx.createLinearGradient(0, 0, 54, 0);
  westGrad.addColorStop(0, 'rgba(38, 44, 30, 0.42)');
  westGrad.addColorStop(1, 'rgba(38, 44, 30, 0)');
  ctx.fillStyle = westGrad;
  ctx.fillRect(0, 0, 54, 512);

  const eastGrad = ctx.createLinearGradient(512, 0, 466, 0);
  eastGrad.addColorStop(0, 'rgba(48, 56, 32, 0.36)');
  eastGrad.addColorStop(1, 'rgba(48, 56, 32, 0)');
  ctx.fillStyle = eastGrad;
  ctx.fillRect(466, 0, 46, 512);

  // Fine gritty aggregate & dust noise
  for (let i = 0; i < 3600; i += 1) {
    const dark = rng() > 0.45;
    ctx.fillStyle = dark ? 'rgba(38, 35, 30, 0.16)' : 'rgba(218, 212, 200, 0.14)';
    ctx.fillRect(Math.floor(rng() * 512), Math.floor(rng() * 512), 2, 2);
  }

  return configureTex(canvas, 1, 1, true);
}

/**
 * Weathered Bandung concrete/plaster wall texture with vertical tropical rain streaks,
 * damp splashback grime at the base, and subtle surface blotches.
 */
function createWeatheredConcreteWallTexture(baseHex: string, seed: number): THREE.CanvasTexture | null {
  const res = makeCanvas(256, 256);
  if (!res) return null;
  const { canvas, ctx } = res;
  const rng = createRng(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Blotchy damp concrete patches
  for (let i = 0; i < 95; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(24, 22, 20, 0.12)' : 'rgba(225, 222, 214, 0.1)';
    ctx.fillRect(rng() * 256, rng() * 256, 14 + rng() * 44, 10 + rng() * 34);
  }

  // Vertical tropical rain streaks
  for (let x = 0; x < 256; x += 5) {
    if (rng() > 0.45) {
      const streakH = 70 + rng() * 180;
      const g = ctx.createLinearGradient(x, 0, x, streakH);
      g.addColorStop(0, 'rgba(22, 24, 22, 0.28)');
      g.addColorStop(1, 'rgba(22, 24, 22, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 2 + rng() * 3, streakH);
    }
  }

  // Lower damp splashback grime
  const baseGrime = ctx.createLinearGradient(0, 256, 0, 196);
  baseGrime.addColorStop(0, 'rgba(26, 28, 20, 0.48)');
  baseGrime.addColorStop(1, 'rgba(26, 28, 20, 0)');
  ctx.fillStyle = baseGrime;
  ctx.fillRect(0, 196, 256, 60);

  // Hairline cracks + speckle
  ctx.strokeStyle = 'rgba(25, 23, 20, 0.34)';
  ctx.lineWidth = 1;
  for (let c = 0; c < 8; c += 1) {
    let cx = rng() * 256;
    let cy = rng() * 256;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 4; s += 1) {
      cx += (rng() - 0.5) * 24;
      cy += rng() * 26;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(20, 20, 18, 0.14)' : 'rgba(235, 230, 220, 0.1)';
    ctx.fillRect(Math.floor(rng() * 256), Math.floor(rng() * 256), 2, 2);
  }

  return configureTex(canvas, 2, 1, true);
}

/**
 * Corrugated weathered grey/brown asbestos roof sheet texture with soot & moss.
 */
function createCorrugatedAsbestosTexture(): THREE.CanvasTexture | null {
  const res = makeCanvas(256, 256);
  if (!res) return null;
  const { canvas, ctx } = res;
  const rng = createRng(8824);

  ctx.fillStyle = '#7e7a72';
  ctx.fillRect(0, 0, 256, 256);

  // Closely spaced corrugated vertical ribs
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = 'rgba(255, 250, 240, 0.18)';
    ctx.fillRect(x, 0, 3, 256);
    ctx.fillStyle = 'rgba(22, 20, 18, 0.34)';
    ctx.fillRect(x + 4, 0, 4, 256);
  }
  // Tropical soot, rust & moss patches
  for (let i = 0; i < 70; i += 1) {
    ctx.fillStyle = rng() > 0.55 ? 'rgba(42, 46, 30, 0.22)' : 'rgba(68, 44, 28, 0.2)';
    ctx.fillRect(rng() * 256, rng() * 256, 12 + rng() * 34, 14 + rng() * 44);
  }
  return configureTex(canvas, 2, 2, true);
}

/**
 * Furrowed tropical Angsana / Mahoni tree bark texture for Bandung roadside trees.
 */
function createTreeBarkTexture(): THREE.CanvasTexture | null {
  const res = makeCanvas(256, 256);
  if (!res) return null;
  const { canvas, ctx } = res;
  const rng = createRng(8841);

  ctx.fillStyle = '#5c4b3c';
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 6) {
    const dark = rng() > 0.45;
    ctx.fillStyle = dark ? 'rgba(38, 28, 20, 0.45)' : 'rgba(128, 114, 94, 0.25)';
    ctx.fillRect(x, 0, 3 + rng() * 3, 256);
  }
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = rng() > 0.72 ? 'rgba(72, 92, 54, 0.18)' : 'rgba(28, 20, 14, 0.24)';
    ctx.fillRect(Math.floor(rng() * 256), Math.floor(rng() * 256), 2, 8 + Math.floor(rng() * 14));
  }
  return configureTex(canvas, 2, 3, true);
}

/**
 * Authentic Bandung green + orange stripe angkot side livery.
 */
function createBandungAngkotSideTexture(routeText: string): THREE.CanvasTexture | null {
  const res = makeCanvas(512, 192);
  if (!res) return null;
  const { canvas, ctx } = res;

  ctx.fillStyle = '#0d8a55';
  ctx.fillRect(0, 0, 512, 192);

  // Upper glass windows
  ctx.fillStyle = '#1b2938';
  ctx.fillRect(24, 18, 464, 62);
  ctx.fillStyle = 'rgba(148, 197, 245, 0.22)';
  ctx.fillRect(28, 22, 456, 20);
  ctx.fillStyle = '#0a7044';
  for (const px of [150, 290, 415]) {
    ctx.fillRect(px, 16, 14, 68);
  }

  // Bandung orange stripe with yellow accent
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 98, 512, 34);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 94, 512, 5);
  ctx.fillRect(0, 132, 512, 4);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(routeText, 256, 115);

  ctx.fillStyle = '#075835';
  ctx.fillRect(0, 152, 512, 40);

  return configureTex(canvas, 1, 1, true);
}

function createSignTexture(
  bg: string,
  border: string,
  line1: string,
  line2: string,
  textColor1 = '#ffffff',
  textColor2 = '#fde047',
  width = 512,
  height = 160
): THREE.CanvasTexture | null {
  const res = makeCanvas(width, height);
  if (!res) return null;
  const { canvas, ctx } = res;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(5, 5, width - 10, height - 10);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textColor1;
  ctx.font = `bold ${line2 ? Math.round(height * 0.29) : Math.round(height * 0.38)}px system-ui, sans-serif`;
  ctx.fillText(line1, width / 2, line2 ? height * 0.37 : height * 0.52);

  if (line2) {
    ctx.fillStyle = textColor2;
    ctx.font = `700 ${Math.round(height * 0.175)}px system-ui, sans-serif`;
    ctx.fillText(line2, width / 2, height * 0.72);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the REAL-LIFE straight Jl. Dipati Ukur corridor matching the Bandung Google Earth
 * satellite layout between Kampus Dago UNIKOM and Gedung UNIKOM (Miracle + Smart Building):
 *
 * - Straight Jl. Dipati Ukur corridor (x = -38.5, z = 4 .. 212) right outside Kampus Dago gate (z = 45.6).
 * - Realistic 1:1 distance: UNIKOM Gedung complex starts ~70m straight down Jl. Dipati Ukur (z = 116 .. 196)
 *   directly on the OPPOSITE side of the street (West side x < -47), immediately visible from Kampus Dago gate!
 * - Kampus Dago side (East side x > -30): dense continuous corridor of tall Bandung shade trees (Angsana/Mahoni)
 *   shading the sidewalk, behind which sit classic Bandung terracotta-roofed houses, student cafes/shops,
 *   gerobak jajanan, and the distinctive white hipped-roof hall right across from UNIKOM Smart Building.
 * - UNIKOM side (West side x < -47): dense Bandung ruko/warung/kosan across from Kampus Dago (z = 8..96),
 *   the real-life open lot + white-roofed hall gap (z = 96..114), then the colossal UNIKOM Miracle Building
 *   (z = 116..154) seamlessly joined to UNIKOM Gedung Baru / Smart Building 16 Lantai (z = 154..196) with
 *   its signature curved glass-ribbed front atrium facing Jl. Dipati Ukur!
 */
export function buildDagoToUnikomStreetCorridor(
  options: DagoToUnikomStreetOptions = {}
): DagoToUnikomStreetHandle {
  const { loadExternalModels = false, windTimeUniform = { value: 0 } } = options;
  const staticGroup = new THREE.Group();
  staticGroup.name = 'DagoToUnikomStreetCorridor';
  const dynamicGroup = new THREE.Group();
  dynamicGroup.name = 'DagoToUnikomStreetDynamic';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture | null>(t: T): T => {
    if (t) textures.push(t);
    return t;
  };

  const Y = COURTYARD_UPPER_Y; // 1.18m road datum
  const SW_Y = Y + 0.08; // 1.26m raised sidewalk datum

  // =========================================================================
  // 1. REALISTIC PROCEDURAL TEXTURES & PBR MATERIALS
  // =========================================================================
  const dipatiUkurRoadLength = 368;
  const asphaltNS = createBandungRoadAsphaltTextures(dipatiUkurRoadLength / BANDUNG_ASPHALT_REPEAT_M);
  const pavingSidewalk = createSidewalkPavingTextures(0.85, 76);
  const pavingPlaza = createSidewalkPavingTextures(4.2, 24);
  const curbTex = trackTex(createBandungCurbTexture(96));
  const barkTex = trackTex(createTreeBarkTexture());
  const leafClusterTex = trackTex(createBotanicalLeafClusterTexture());
  const reflWindowTex = trackTex(createReflectiveWindowTexture());

  const plasterCreamTex = trackTex(createPlasterFacadeTexture('#ede5d6', 701));
  const plasterWarmTex = trackTex(createPlasterFacadeTexture('#e2ccb0', 702));
  const plasterSageTex = trackTex(createPlasterFacadeTexture('#d7e1d4', 703));
  const plasterWhiteTex = trackTex(createPlasterFacadeTexture('#eef1f5', 705));

  const roofTileRedTex = trackTex(createTerracottaTileTexture('#9b4528', 811));
  const roofTileDarkTex = trackTex(createTerracottaTileTexture('#733320', 812));
  const roofTileBrownTex = trackTex(createTerracottaTileTexture('#834a2e', 813));

  const rollBlueTex = trackTex(createRollingDoorTexture('#3c6288'));
  const rollGrayTex = trackTex(createRollingDoorTexture('#6b7480'));
  const rollGreenTex = trackTex(createRollingDoorTexture('#2e6c53'));
  const rollCreamTex = trackTex(createRollingDoorTexture('#948a78'));
  const angkotSideTex = trackTex(createBandungAngkotSideTexture('DIPATI UKUR - DAGO'));

  if (asphaltNS) {
    textures.push(asphaltNS.map, asphaltNS.bumpMap);
  }
  if (pavingSidewalk) {
    textures.push(pavingSidewalk.map, pavingSidewalk.bumpMap);
  }
  if (pavingPlaza) {
    textures.push(pavingPlaza.map, pavingPlaza.bumpMap);
  }

  const asphaltMat = trackMat(
    new THREE.MeshStandardMaterial(createPbrMaterialParams(
      { color: asphaltNS ? 0xffffff : 0x53545a, roughness: 0.68, metalness: 0 },
      asphaltNS,
      0.042
    ))
  );
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pavingSidewalk?.map ?? undefined,
      bumpMap: pavingSidewalk?.bumpMap ?? undefined,
      bumpScale: 0.026,
      roughness: 0.94,
      metalness: 0,
    })
  );
  const plazaTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      map: pavingPlaza?.map ?? undefined,
      bumpMap: pavingPlaza?.bumpMap ?? undefined,
      bumpScale: 0.02,
      roughness: 0.72,
      metalness: 0.06,
    })
  );
  const curbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: curbTex ?? undefined,
      roughness: 0.96,
      metalness: 0,
    })
  );
  const plainConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb6bec8, roughness: 0.97, metalness: 0 })
  );
  const redZoneMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9f2929, roughness: 0.84, metalness: 0.04 })
  );
  const whiteLineMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72, metalness: 0.03 })
  );
  const yellowLineMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.65, metalness: 0.05 })
  );
  const tactileYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.78, metalness: 0.04 })
  );
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b6e2f, roughness: 0.94, metalness: 0.01 })
  );
  const soilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b3c2d, roughness: 0.98, metalness: 0 })
  );
  const whiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      map: plasterWhiteTex ?? undefined,
      roughness: 0.86,
      metalness: 0,
    })
  );
  const creamFacadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: plasterCreamTex ?? undefined,
      roughness: 0.86,
      metalness: 0,
    })
  );
  const warmFacadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: plasterWarmTex ?? undefined,
      roughness: 0.86,
      metalness: 0,
    })
  );
  const sageFacadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: plasterSageTex ?? undefined,
      roughness: 0.86,
      metalness: 0,
    })
  );
  const darkSlateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x242c38, roughness: 0.62, metalness: 0.24 })
  );
  const grateIronMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x313842, roughness: 0.56, metalness: 0.62 })
  );
  const goldAccentMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6b422, roughness: 0.34, metalness: 0.72 })
  );
  const roofRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: roofTileRedTex ?? undefined,
      roughness: 0.86,
      metalness: 0.04,
    })
  );
  const roofDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: roofTileDarkTex ?? undefined,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const roofBrownMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: roofTileBrownTex ?? undefined,
      roughness: 0.86,
      metalness: 0.04,
    })
  );
  const unikomBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0b4da2, roughness: 0.38, metalness: 0.22 })
  );
  const glassShopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5a7f9e,
      map: reflWindowTex ?? undefined,
      roughness: 0.16,
      metalness: 0.45,
    })
  );
  const rollingDoorMats = [rollBlueTex, rollGrayTex, rollGreenTex, rollCreamTex].map((t) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: t ?? undefined,
        roughness: 0.54,
        metalness: 0.46,
      })
    )
  );
  const orangeAccentMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.54, metalness: 0.1 })
  );
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c4f2b, roughness: 0.84, metalness: 0.04 })
  );
  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8bdb0,
      map: barkTex ?? undefined,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const silverPoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.36, metalness: 0.68 })
  );
  const cableBlackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.72, metalness: 0.25 })
  );
  const acUnitMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9dee5, roughness: 0.58, metalness: 0.24 })
  );
  const lampGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 0.85,
    })
  );
  const botanicalLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: leafClusterTex ?? undefined,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.02,
    })
  );
  attachFoliageWindSway(botanicalLeafMat, windTimeUniform, 0.075);

  const makeSignMat = (
    bg: string,
    border: string,
    line1: string,
    line2: string,
    c1 = '#ffffff',
    c2 = '#fde047',
    w = 512,
    h = 160,
    emissiveBoost = 0
  ): THREE.MeshStandardMaterial => {
    const tex = trackTex(createSignTexture(bg, border, line1, line2, c1, c2, w, h));
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? null,
        roughness: 0.44,
        metalness: 0.08,
        emissive: emissiveBoost > 0 ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
        emissiveMap: emissiveBoost > 0 ? (tex ?? null) : null,
        emissiveIntensity: emissiveBoost,
      })
    );
  };

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    name?: string,
    castShadow = false
  ): THREE.Mesh => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    if (name) m.name = name;
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // =========================================================================
  // 2. KAMPUS DAGO FRONT PARKING ENTRANCE (Photo 1: mossy staghorn-fern trees,
  //    bundled overhead cables, low rope barrier, open paving-block vista)
  // =========================================================================
  const kampusDagoFront = buildKampusDagoFrontParking({
    y: Y,
    swY: SW_Y,
    pavingMat: plazaTileMat,
  });
  staticGroup.add(kampusDagoFront.group);

  // =========================================================================
  // 3. STRAIGHT JL. DIPATI UKUR ROADWAY, SIDEWALKS, KANSTIN & ZEBRA CROSSINGS
  //    (x = -38.5 center, z = -120 .. +86 — turning RIGHT (-Z) from Kampus Dago gate goes ~72m straight to UNIKOM!)
  // =========================================================================
  const roadGroup = new THREE.Group();
  roadGroup.name = 'JlDipatiUkurStraightCorridor';
  roadGroup.position.x = DIPATI_UKUR_SHIFT_X;

  // Main straight Jl. Dipati Ukur asphalt (1:1 human-calibrated 12.80m wide: x = -44.90..-32.10, z = -282..+86 — 140m North past UNIKOM to Rumah Makan Betuah!)
  addBox(roadGroup, 12.8, 0.16, dipatiUkurRoadLength, -38.5, Y - 0.08, -98.0, asphaltMat, 'JlDipatiUkurAsphaltDeck');

  // Split earth/urban ground skirts strictly OUTSIDE Lab (-8..+7.5), Lower Courtyard (z: 7.5..62.5, x > -25.5),
  // South UNIKOM basement IN pit (x <= -47.2, z = -76.8..-56.0), AND North UNIKOM basement OUT pit + left-curve pocket (z = -112.0..-124.6)!
  addBox(roadGroup, 17.4, 0.14, 374.0, -38.5, Y - 0.16, -97.0, plainConcreteMat);
  // Split around sunken open-air Miracle Inner Courtyard (sx = -86.2..-73.0, z = -56.0..-46.5) so ZERO waist-high slab clips across courtyard!
  addBox(roadGroup, 57.8, 0.14, 136.5, -76.1, Y - 0.16, 21.75, plainConcreteMat);
  addBox(roadGroup, 25.8, 0.14, 9.5, -60.1, Y - 0.16, -51.25, plainConcreteMat);
  addBox(roadGroup, 18.8, 0.14, 9.5, -95.6, Y - 0.16, -51.25, plainConcreteMat);
  // z = -112.0..-76.8: split around the underground B1 hall (sx = -86.3..-58.3) and the canteen room beyond its West
  // wall (sx = -94.5..-86.3, z <= -83.1). As one 57.8m slab it cut straight through B1 at 3.6m above the parking
  // floor (2.3m before the floor was lowered), hiding the real ceiling, beams and lights.
  addBox(roadGroup, 10.5, 0.14, 35.2, -99.75, Y - 0.16, -94.4, plainConcreteMat);
  addBox(roadGroup, 8.2, 0.14, 6.3, -90.4, Y - 0.16, -79.95, plainConcreteMat);
  addBox(roadGroup, 11.1, 0.14, 35.2, -52.75, Y - 0.16, -94.4, plainConcreteMat);
  addBox(roadGroup, 10.8, 0.14, 3.5, -52.6, Y - 0.16, -113.75, plainConcreteMat);
  addBox(roadGroup, 10.5, 0.14, 3.5, -99.75, Y - 0.16, -113.75, plainConcreteMat);
  addBox(roadGroup, 57.8, 0.14, 160.4, -76.1, Y - 0.16, -204.8, plainConcreteMat);
  // z = -124.6..-115.5: full width only North of the B1 North wall (z < -119.0); West strip beside the canteen
  addBox(roadGroup, 36.0, 0.14, 5.6, -87.0, Y - 0.16, -121.8, plainConcreteMat);
  addBox(roadGroup, 10.5, 0.14, 3.5, -99.75, Y - 0.16, -117.25, plainConcreteMat);
  addBox(roadGroup, 47.8, 0.14, 274.5, -5.9, Y - 0.16, -147.75, plainConcreteMat);
  addBox(roadGroup, 47.8, 0.14, 25.0, -5.9, Y - 0.16, 75.5, plainConcreteMat);

  // West sidewalk (UNIKOM Gedung & Betuah side: 2.30m wide x = -47.20..-44.90, split cleanly across real 3D Warmindo Betuah apron z = -246.2..-233.0!)
  addBox(roadGroup, 2.3, 0.16, 317.0, -46.05, SW_Y - 0.08, -74.5, sidewalkMat);
  addBox(roadGroup, 2.3, 0.16, 35.8, -46.05, SW_Y - 0.08, -264.1, sidewalkMat);
  // Iconic UNIKOM Smart Building Medallion Sidewalk overlay (Photos 2 & 5: grey bays + double white bands + circular medallions)
  const unikomMedallionTex = (() => {
    const res = makeCanvas(256, 256);
    if (!res) return null;
    const { canvas, ctx } = res;
    ctx.fillStyle = '#9aa0a6';
    ctx.fillRect(0, 0, 256, 256);
    // Subtle tile seam grid
    ctx.strokeStyle = 'rgba(64, 68, 72, 0.32)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    // Crisp double white transverse granite divider stripes
    ctx.fillStyle = '#e8eaed';
    ctx.fillRect(0, 0, 256, 12);
    ctx.fillRect(0, 20, 256, 10);
    // Centered ornamental circular carved stone medallion
    ctx.fillStyle = '#d5cfc2';
    ctx.beginPath();
    ctx.arc(128, 142, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7e7970';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = '#9c968a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(128, 142, 22, 0, Math.PI * 2);
    ctx.stroke();
    return trackTex(configureTex(canvas, 1, 16, true));
  })();
  const unikomMedallionMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: unikomMedallionTex ?? undefined,
      roughness: 0.84,
      metalness: 0.03,
    })
  );
  addBox(roadGroup, 2.18, 0.008, 47.2, -46.08, SW_Y + 0.018, -91.6, unikomMedallionMat);
  // Seamless herringbone grooved concrete ramp apron across Image 4 North EXIT driveway (z = -115.2..-122.6)
  const exitRampTex = (() => {
    const res = makeCanvas(256, 256);
    if (!res) return null;
    const { canvas, ctx } = res;
    ctx.fillStyle = '#b9b6ae';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(60, 62, 58, 0.42)';
    ctx.lineWidth = 3.2;
    for (let i = -256; i < 512; i += 20) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 128, 128);
      ctx.lineTo(i, 256);
      ctx.stroke();
    }
    return trackTex(configureTex(canvas, 1.4, 3.6, true));
  })();
  const exitRampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: exitRampTex ?? undefined,
      roughness: 0.9,
      metalness: 0.02,
    })
  );
  addBox(roadGroup, 2.26, 0.01, 7.4, -46.06, SW_Y + 0.018, -118.9, exitRampMat);

  // Seamless dark-andesite + white-grid cobble driveway apron right across UNIKOM Miracle frontage (Image 1!)
  const miracleSidewalkTex = (() => {
    const res = makeCanvas(256, 256);
    if (!res) return null;
    const { canvas, ctx } = res;
    const rng = createRng(9129);
    ctx.fillStyle = '#3b3e42';
    ctx.fillRect(0, 0, 256, 256);
    const band = 18;
    const cell = 128;
    for (let cy = 0; cy < 2; cy += 1) {
      for (let cx = 0; cx < 2; cx += 1) {
        const x0 = cx * cell + band * 0.5;
        const y0 = cy * cell + band * 0.5;
        const inner = cell - band;
        for (let r = 0; r < 6; r += 1) {
          for (let c = 0; c < 6; c += 1) {
            const v = 78 + Math.floor(rng() * 34);
            ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
            ctx.fillRect(
              x0 + (c * inner) / 6 + 1,
              y0 + (r * inner) / 6 + 1,
              inner / 6 - 2,
              inner / 6 - 2
            );
          }
        }
      }
    }
    ctx.fillStyle = '#e5e7ea';
    for (const pos of [0, 128]) {
      ctx.fillRect(0, pos - band * 0.5, 256, band);
      ctx.fillRect(pos - band * 0.5, 0, band, 256);
    }
    ctx.fillRect(0, 256 - band * 0.5, 256, band * 0.5);
    ctx.fillRect(256 - band * 0.5, 0, band * 0.5, 256);
    return trackTex(configureTex(canvas, 0.92, 13.0, true));
  })();
  const miracleSidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: miracleSidewalkTex ?? undefined,
      roughness: 0.88,
      metalness: 0.03,
    })
  );
  addBox(roadGroup, 2.24, 0.008, 32.6, -46.06, SW_Y + 0.018, -40.5, miracleSidewalkMat);

  // Roadside damaged/cracked concrete repair strip flush along Jl. Dipati Ukur West curb beside Gedung Miracle
  const miracleRoadsideDamaged = new THREE.Group();
  miracleRoadsideDamaged.name = 'MiracleRoadsideDamagedApron';
  const miracleDamagedTex = createDamagedMiracleApronTexture();
  if (miracleDamagedTex) {
    trackTex(miracleDamagedTex.map);
    trackTex(miracleDamagedTex.bumpMap);
  }
  const miracleDamagedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: miracleDamagedTex?.map ?? undefined,
      bumpMap: miracleDamagedTex?.bumpMap ?? undefined,
      bumpScale: 0.045,
      transparent: true,
      roughness: 0.94,
      metalness: 0.02,
      depthWrite: false,
    })
  );
  const miracleDamagedOverlay = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.25, 32.5)),
    miracleDamagedMat
  );
  miracleDamagedOverlay.rotation.x = -Math.PI / 2;
  miracleDamagedOverlay.position.set(-45.55, SW_Y + 0.025, -40.5);
  miracleDamagedOverlay.receiveShadow = true;
  miracleRoadsideDamaged.add(miracleDamagedOverlay);

  const miracleSpallDirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c5042, roughness: 0.96, metalness: 0.0 })
  );
  const miracleRepairCementMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa6a39a, roughness: 0.97, metalness: 0 })
  );
  const miracleSpallSpecs: Array<[number, number, number, number, number, boolean]> = [
    [-45.28, -26.8, 0.62, 1.35, 0.18, true],
    [-45.68, -29.6, 0.72, 1.65, -0.14, false],
    [-45.4, -33.2, 0.58, 1.25, 0.24, false],
    [-45.88, -36.5, 0.68, 1.45, -0.1, true],
    [-45.32, -39.8, 0.7, 1.75, 0.12, true],
    [-45.75, -43.2, 0.62, 1.3, -0.22, false],
    [-45.38, -46.8, 0.68, 1.55, 0.08, true],
    [-45.72, -50.2, 0.72, 1.95, -0.08, true],
    [-45.28, -52.8, 0.64, 1.65, 0.16, false],
    [-45.58, -55.4, 0.64, 1.45, -0.12, false],
  ];
  const miracleRubbleGeo = trackGeo(new THREE.DodecahedronGeometry(0.05, 0));
  miracleSpallSpecs.forEach(([sx, sz, sw, sd, rotY, isCementPatch], idx) => {
    const patch = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(sw, 0.02, sd)),
      isCementPatch ? miracleRepairCementMat : miracleSpallDirtMat
    );
    patch.position.set(sx, SW_Y + (isCementPatch ? 0.03 : 0.027), sz);
    patch.rotation.y = rotY;
    patch.receiveShadow = true;
    miracleRoadsideDamaged.add(patch);

    for (let r = 0; r < 2; r += 1) {
      const crumb = new THREE.Mesh(
        miracleRubbleGeo,
        r === 0 ? miracleSpallDirtMat : miracleRepairCementMat
      );
      crumb.position.set(
        sx + (idx % 2 === 0 ? 0.12 : -0.12) + r * 0.08,
        SW_Y + 0.038,
        sz + (r === 0 ? -0.24 : 0.26)
      );
      crumb.scale.set(1.2, 0.42, 0.9);
      crumb.rotation.y = idx * 0.7 + r;
      miracleRoadsideDamaged.add(crumb);
    }
  });
  for (const [cx, cz] of [
    [-45.55, -26.6],
    [-45.55, -47.3],
  ] as const) {
    const cg = new THREE.Group();
    cg.position.set(cx, SW_Y + 0.02, cz);
    addBox(cg, 0.34, 0.04, 0.34, 0, 0.02, 0, darkSlateMat, undefined, true);
    const cone = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.135, 0.64, 14)),
      orangeAccentMat
    );
    cone.position.y = 0.34;
    cone.castShadow = true;
    const collar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.058, 0.088, 0.13, 14)),
      whiteMat
    );
    collar.position.y = 0.42;
    cg.add(cone, collar);
    miracleRoadsideDamaged.add(cg);
  }
  roadGroup.add(miracleRoadsideDamaged);

  // East sidewalk (Kampus Dago side: 2.30m wide x = -32.10..-29.80, split around Jl. Raden Patah z = -123.7..-114.7 [dead-center opposite UNIKOM OUT ramp!] and shifted gate)
  const KZ = KAMPUS_DAGO_FRONT_SHIFT_Z;
  addBox(roadGroup, 2.3, 0.16, 158.3, -30.95, SW_Y - 0.08, -202.85, sidewalkMat);
  addBox(roadGroup, 2.3, 0.16, 156.7 + KZ, -30.95, SW_Y - 0.08, -36.35 + KZ * 0.5, sidewalkMat);
  addBox(roadGroup, 2.3, 0.16, 34.8, -30.95, SW_Y - 0.08, 66.6 + KZ, sidewalkMat);

  // Jl. Raden Patah straight East-branching T-junction roadway DEAD-CENTER SEJAJAR with UNIKOM Smart Building North OUT ramp (z = -123.7..-114.7, center = -119.2!)
  const radenPatahRoad = new THREE.Group();
  radenPatahRoad.name = 'DipatiUkurJlRadenPatahRoad';
  const rpAsphalt = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.0, 0.16, 54.2)),
    asphaltMat
  );
  rpAsphalt.rotation.y = Math.PI / 2;
  rpAsphalt.position.set(-5.1, Y - 0.08, -119.2);
  rpAsphalt.receiveShadow = true;
  radenPatahRoad.add(rpAsphalt);
  // Subtle white dashed centerline along Jl. Raden Patah (x = -26 .. +18)
  for (let rpx = -26.0; rpx <= 18.0; rpx += 6.2) {
    addBox(radenPatahRoad, 2.6, 0.008, 0.11, rpx, Y + 0.006, -119.2, whiteLineMat);
  }
  // Flanking North (z = -125.4..-123.7) & South (z = -114.7..-113.0) sidewalks & Bandung curbs along Jl. Raden Patah (x = -29.8..+22.0)
  addBox(radenPatahRoad, 51.8, 0.16, 1.7, -3.9, SW_Y - 0.08, -124.55, sidewalkMat);
  addBox(radenPatahRoad, 51.8, 0.16, 1.7, -3.9, SW_Y - 0.08, -113.85, sidewalkMat);
  addBox(radenPatahRoad, 51.8, 0.18, 0.24, -3.9, SW_Y - 0.07, -123.7, curbMat);
  addBox(radenPatahRoad, 51.8, 0.18, 0.24, -3.9, SW_Y - 0.07, -114.7, curbMat);
  // Corner apron strips connecting East sidewalk corners smoothly into shifted Richeese (-125.7) & shifted Jackal (-113.0)
  addBox(radenPatahRoad, 22.0, 0.12, 0.6, -18.8, SW_Y - 0.06, -125.6, sidewalkMat);
  addBox(radenPatahRoad, 22.0, 0.12, 0.6, -18.8, SW_Y - 0.06, -112.85, sidewalkMat);
  roadGroup.add(radenPatahRoad);

  // Continuous Bandung striped grey/terracotta sidewalk overlay along East corridor (z = +14.20 .. +84.50 + KZ)
  const eastTerrazzoTex = (() => {
    const res = makeCanvas(256, 256);
    if (!res) return null;
    const { canvas, ctx } = res;
    const bands = ['#9fa5ab', '#b6bcc2', '#9a7e7b', '#b5babf', '#858c94', '#c2c6ca', '#9c827e', '#aab0b7'];
    const bh = 256 / bands.length;
    for (let b = 0; b < bands.length; b += 1) {
      ctx.fillStyle = bands[b];
      ctx.fillRect(0, b * bh, 256, bh);
      ctx.strokeStyle = 'rgba(42, 46, 52, 0.32)';
      ctx.lineWidth = 2;
      for (let sx = 0; sx < 256; sx += 64) {
        ctx.strokeRect(sx + 1, b * bh + 1, 62, bh - 2);
      }
    }
    return trackTex(configureTex(canvas, 1, 5.2, true));
  })();
  const eastTerrazzoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: eastTerrazzoTex ?? undefined,
      roughness: 0.82,
      metalness: 0.03,
    })
  );
  addBox(roadGroup, 2.26, 0.006, 27.8 + KZ, -30.95, SW_Y + 0.017, 28.1 + KZ * 0.5, eastTerrazzoMat);
  addBox(roadGroup, 2.26, 0.006, 35.3, -30.95, SW_Y + 0.017, 66.85 + KZ, eastTerrazzoMat);

  // Authentic Bandung black-and-white painted curbs (kanstin hitam-putih), split cleanly across UNIKOM vehicle entrance & real 3D Warmindo Betuah curb (-246.2..-233.0)
  addBox(roadGroup, 0.24, 0.18, 140.8, -44.9, SW_Y - 0.07, 13.6, curbMat);
  addBox(roadGroup, 0.24, 0.18, 165.0, -44.9, SW_Y - 0.07, -150.5, curbMat);
  addBox(roadGroup, 0.24, 0.18, 35.8, -44.9, SW_Y - 0.07, -264.1, curbMat);
  // Smooth sloped concrete driveway drop-curb transition ramp from asphalt (Y) onto UNIKOM entrance apron (SW_Y, z = -68.0..-56.8)
  const dropCurbRamp = addBox(roadGroup, 0.56, 0.06, 11.2, -44.84, Y + 0.035, -62.4, exitRampMat);
  dropCurbRamp.rotation.z = -0.14;
  addBox(roadGroup, 0.24, 0.18, 158.3, -32.1, SW_Y - 0.07, -202.85, curbMat);
  addBox(roadGroup, 0.24, 0.18, 156.7 + KZ, -32.1, SW_Y - 0.07, -36.35 + KZ * 0.5, curbMat);
  addBox(roadGroup, 0.24, 0.18, 34.8, -32.1, SW_Y - 0.07, 66.6 + KZ, curbMat);

  // Yellow tactile guiding blocks along sidewalks (paused cleanly across Miracle cobble driveway, UNIKOM entrance apron, Jl. Raden Patah, Warmindo Betuah lot & Smart Building medallion sidewalk!)
  addBox(roadGroup, 0.3, 0.014, 28.4, -46.05, SW_Y + 0.008, -261.8, tactileYellowMat);
  addBox(roadGroup, 0.3, 0.014, 95.1, -46.05, SW_Y + 0.008, -184.55, tactileYellowMat);
  addBox(roadGroup, 0.3, 0.014, 8.4, -46.05, SW_Y + 0.008, -126.8, tactileYellowMat);
  // Seamless weathered grooved concrete entrance apron bridging Jl. Dipati Ukur into widened Miracle Ramp #1, curved Ramp #2 & Smart Building lobby driveway (z = -68.0..-56.8)
  addBox(roadGroup, 2.26, 0.012, 11.2, -46.06, SW_Y + 0.018, -62.4, exitRampMat);
  addBox(roadGroup, 0.3, 0.014, 106.2, -46.05, SW_Y + 0.008, 28.9, tactileYellowMat);
  addBox(roadGroup, 0.3, 0.014, 37.4, -30.95, SW_Y + 0.008, -257.3, tactileYellowMat);
  addBox(roadGroup, 0.3, 0.014, 89.8, -30.95, SW_Y + 0.008, -186.9, tactileYellowMat);
  addBox(roadGroup, 0.3, 0.014, 17.9, -30.95, SW_Y + 0.008, -133.05, tactileYellowMat);
  addBox(roadGroup, 0.3, 0.014, 154.3 + KZ, -30.95, SW_Y + 0.008, -37.15 + KZ * 0.5, tactileYellowMat);
  addBox(roadGroup, 0.3, 0.014, 32.0, -30.95, SW_Y + 0.008, 66.6 + KZ, tactileYellowMat);

  // Roadside steel drainage grates (selokan Bandung) every 14m — skip UNIKOM entrance drop-curb, Warmindo Betuah lot & Jl. Raden Patah junction mouth!
  for (let gz = -270; gz <= 78; gz += 14) {
    if (gz >= 40 + KZ && gz <= 51 + KZ) continue;
    if (!(gz >= -124.5 && gz <= -114.0)) {
      addBox(roadGroup, 0.44, 0.02, 0.88, -32.38, Y + 0.012, gz, grateIronMat);
    }
    if (!(gz >= -70 && gz <= -54) && !(gz >= -248.6 && gz <= -231.1)) {
      addBox(roadGroup, 0.44, 0.02, 0.88, -44.62, Y + 0.012, gz, grateIronMat);
    }
  }

  // Sleek cast-iron Bandung sidewalk bollards with gold ball tops
  const bollardPostGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.046, 0.68, 8));
  const bollardCapGeo = trackGeo(new THREE.SphereGeometry(0.05, 8, 6));
  const addBollard = (bx: number, bz: number) => {
    const post = new THREE.Mesh(bollardPostGeo, darkSlateMat);
    post.position.set(bx, SW_Y + 0.34, bz);
    const cap = new THREE.Mesh(bollardCapGeo, goldAccentMat);
    cap.position.set(bx, SW_Y + 0.7, bz);
    roadGroup.add(post, cap);
  };
  for (let bz = -266; bz <= 76; bz += 8.5) {
    if (bz >= 40 + KZ && bz <= 51 + KZ) continue;
    // Leave Unikommart + Kampus Dago lot + South colonial villa sidewalk, gerobak zone (-25.8..-18.5), Forklik wide IN driveway (-72.0..-65.0), side alley (-63.8..-59.0) & Jl. Raden Patah mouth (-124.5..-114.0) open
    if (
      !(bz >= -17.2 && bz <= 84.5 + KZ) &&
      !(bz >= -25.8 && bz <= -18.5) &&
      !(bz >= -72.0 && bz <= -59.0) &&
      !(bz >= -102.55 && bz <= -95.85) &&
      !(bz >= -124.5 && bz <= -114.0) &&
      !(bz >= -239.0 && bz <= -231.5)
    ) {
      addBollard(-31.92, bz);
    }
    if ((bz > -20 || bz < -123) && !(bz >= -248.6 && bz <= -231.1)) {
      addBollard(-45.08, bz);
    }
  }

  // Authentic 1:1 Jl. Dipati Ukur Bandung "Jalur Sepeda" (intermittent weathered sage-green rectangular patches
  // with off-white Kota Bandung stencil bicycle pictogram + dashed white outer lane divider along x = -34.10!)
  const bikeLanePatchTex = (() => {
    const res = makeCanvas(256, 512);
    if (!res) return null;
    const { canvas, ctx } = res;
    ctx.clearRect(0, 0, 256, 512);

    // Muted weathered sage-green painted rectangular patch over asphalt
    const bgGrad = ctx.createLinearGradient(0, 0, 256, 512);
    bgGrad.addColorStop(0, 'rgba(92, 132, 94, 0.84)');
    bgGrad.addColorStop(0.5, 'rgba(84, 126, 88, 0.88)');
    bgGrad.addColorStop(1, 'rgba(98, 136, 98, 0.82)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 256, 512);

    // Subtle longitudinal tire-wear scuff bands + gritty Bandung asphalt grain showing through faded green paint
    const rng = createRng(5521);
    for (let s = 0; s < 5; s += 1) {
      const sx = 24 + s * 48 + (rng() - 0.5) * 14;
      ctx.fillStyle = 'rgba(64, 70, 62, 0.14)';
      ctx.fillRect(sx, 0, 14 + rng() * 14, 512);
    }
    for (let i = 0; i < 1600; i += 1) {
      ctx.fillStyle = rng() > 0.48 ? 'rgba(62, 66, 60, 0.28)' : 'rgba(210, 224, 210, 0.12)';
      ctx.fillRect(rng() * 256, rng() * 512, 2 + rng() * 2.5, 2 + rng() * 3.5);
    }

    // 1:1 Kota Bandung Dishub stencil bicycle pictogram (oriented for Southbound East lane:
    // rear wheel West/left-upper, front wheel East/right-upper, diamond frame + saddle + drop handlebar extending South/downward!)
    const paintColor = 'rgba(218, 220, 212, 0.88)';
    ctx.strokeStyle = paintColor;
    ctx.fillStyle = paintColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const rearWx = 70;
    const rearWy = 216;
    const frontWx = 186;
    const frontWy = 216;
    const wheelR = 35;

    // Thick circular rear & front wheels + center axle hubs
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.arc(rearWx, rearWy, wheelR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(frontWx, frontWy, wheelR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rearWx, rearWy, 8, 0, Math.PI * 2);
    ctx.arc(frontWx, frontWy, 8, 0, Math.PI * 2);
    ctx.fill();

    // Diamond bicycle frame: bottom-bracket crank hub, seat tube, top tube, down tube, rear triangle, front fork
    const crankX = 128;
    const crankY = 232;
    const seatTopX = 102;
    const seatTopY = 294;
    const headTopX = 166;
    const headTopY = 290;

    ctx.lineWidth = 11;
    ctx.beginPath();
    // Rear chainstay + seatstay
    ctx.moveTo(rearWx, rearWy);
    ctx.lineTo(crankX, crankY);
    ctx.moveTo(rearWx, rearWy);
    ctx.lineTo(seatTopX + 4, seatTopY - 12);
    // Seat tube (crank -> saddle post)
    ctx.moveTo(crankX, crankY);
    ctx.lineTo(seatTopX - 6, seatTopY + 12);
    // Top tube & down tube
    ctx.moveTo(seatTopX + 2, seatTopY - 6);
    ctx.lineTo(headTopX, headTopY - 4);
    ctx.moveTo(crankX, crankY);
    ctx.lineTo(headTopX, headTopY - 4);
    // Front fork (front hub -> head tube -> stem)
    ctx.moveTo(frontWx, frontWy);
    ctx.lineTo(headTopX, headTopY + 8);
    ctx.stroke();

    // Crank sprocket disc + pedal crank arms
    ctx.beginPath();
    ctx.arc(crankX, crankY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(crankX - 18, crankY - 10);
    ctx.lineTo(crankX + 14, crankY + 10);
    ctx.stroke();

    // Anatomical curved bicycle saddle
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(seatTopX - 24, seatTopY + 12);
    ctx.quadraticCurveTo(seatTopX - 6, seatTopY + 20, seatTopX + 14, seatTopY + 12);
    ctx.stroke();

    // Curved drop handlebar at front stem
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(headTopX, headTopY + 8);
    ctx.lineTo(headTopX + 20, headTopY + 14);
    ctx.quadraticCurveTo(headTopX + 34, headTopY + 16, headTopX + 30, headTopY + 2);
    ctx.stroke();

    // Authentic subtle stencil bridge gaps across wheel rims & tubes (exact Photo 1!)
    ctx.strokeStyle = 'rgba(84, 122, 86, 0.85)';
    ctx.lineWidth = 3.5;
    for (const [wx, wy] of [
      [rearWx, rearWy],
      [frontWx, frontWy],
    ] as const) {
      for (const ang of [0.35, 1.95, 3.55, 5.1]) {
        ctx.beginPath();
        ctx.moveTo(wx + Math.cos(ang) * (wheelR - 8), wy + Math.sin(ang) * (wheelR - 8));
        ctx.lineTo(wx + Math.cos(ang) * (wheelR + 8), wy + Math.sin(ang) * (wheelR + 8));
        ctx.stroke();
      }
    }

    // Subtle asphalt distress speckles over the white bicycle paint
    for (let i = 0; i < 360; i += 1) {
      ctx.fillStyle = 'rgba(84, 118, 86, 0.22)';
      ctx.fillRect(32 + rng() * 192, 165 + rng() * 165, 2 + rng() * 2, 2 + rng() * 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return trackTex(tex);
  })();
  const bikeLanePatchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bikeLanePatchTex ?? undefined,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      roughness: 0.9,
      metalness: 0.02,
    })
  );
  const bikePatchGeo = trackGeo(new THREE.PlaneGeometry(1.68, 3.45));
  const isBikeLaneBlockedZ = (z: number): boolean =>
    (z >= -125.0 && z <= -113.5) ||
    (z >= 35.0 + KZ && z <= 51.0 + KZ) ||
    (z >= -76.0 && z <= -69.5) ||
    (z >= 35.0 && z <= 41.0);

  // Intermittent painted green bicycle-lane patches along East curbside (every 24m, skipping junctions/gates/zebras)
  for (let pz = -262; pz <= 70 + KZ; pz += 24) {
    if (isBikeLaneBlockedZ(pz)) continue;
    const patch = new THREE.Mesh(bikePatchGeo, bikeLanePatchMat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(-33.24, Y + 0.008, pz);
    patch.receiveShadow = true;
    roadGroup.add(patch);
  }
  // Dashed white outer bike-lane divider line along x = -34.10 (exact Photo 2!)
  for (let dz = -274; dz <= 78 + KZ; dz += 4.0) {
    if (isBikeLaneBlockedZ(dz)) continue;
    addBox(roadGroup, 0.11, 0.008, 1.85, -34.1, Y + 0.006, dz, whiteLineMat);
  }

  // Crisp 10cm edge lines & authentic asymmetric Bandung dashed white centerline at x = -39.20 (East edge line paused cleanly at Jl. Raden Patah mouth)
  addBox(roadGroup, 0.1, 0.008, 364.0, -44.52, Y + 0.006, -99.0, whiteLineMat);
  addBox(roadGroup, 0.1, 0.008, 157.3, -32.36, Y + 0.006, -202.35, whiteLineMat);
  addBox(roadGroup, 0.1, 0.008, 197.7, -32.36, Y + 0.006, -15.85, whiteLineMat);
  for (let dz = -274; dz <= 78; dz += 6.6) {
    if ((dz >= -75.8 && dz <= -69.8) || (dz >= 35.8 && dz <= 40.2)) continue;
    addBox(roadGroup, 0.11, 0.008, 2.8, -39.2, Y + 0.006, dz, whiteLineMat);
  }
  void yellowLineMat;
  void redZoneMat;

  // Zebra crossing #1 on Right side of Kampus Dago gate (13 realistic stripes curb-to-curb, z = 38.0)
  for (let i = 0; i < 13; i += 1) {
    addBox(roadGroup, 0.44, 0.01, 3.6, -44.3 + i * 0.96, Y + 0.007, 38.0, whiteLineMat);
  }

  // Zebra crossing #2: Aligned cleanly onto UNIKOM Smart Building medallion pedestrian sidewalk (z = -72.8, clear of basement vehicle ramp!)
  for (let i = 0; i < 14; i += 1) {
    addBox(roadGroup, 0.44, 0.01, 4.4, -44.28 + i * 0.89, Y + 0.008, -72.8, whiteLineMat);
  }

  staticGroup.add(roadGroup);

  // =========================================================================
  // 4. HELPER BUILDERS: REALISTIC BANDUNG RUKO / WARUNG & HERITAGE HOUSES
  // =========================================================================
  interface BandungShophouseSpec {
    x: number;
    z: number;
    w: number; // footprint along X
    h: number;
    d: number; // frontage along Z
    facing: 'east' | 'west';
    facadeMat: THREE.Material;
    roofMat: THREE.Material;
    awningMat: THREE.Material;
    shutterIdx: number;
    signBg: string;
    signBorder: string;
    line1: string;
    line2: string;
    name?: string;
  }

  const buildBandungShophouse = (parent: THREE.Object3D, s: BandungShophouseSpec) => {
    const g = new THREE.Group();
    if (s.name) g.name = s.name;
    g.position.set(s.x, SW_Y, s.z);
    const dirX = s.facing === 'east' ? 1 : -1;
    const faceX = dirX * (s.w * 0.5);

    // Main masonry body + concrete plinth + floor slab ledges (1:1 4.15m ground floor height!)
    addBox(g, s.w, 0.35, s.d, 0, 0.175, 0, darkSlateMat);
    addBox(g, s.w, s.h, s.d, 0, s.h * 0.5, 0, s.facadeMat, undefined, true);
    addBox(g, s.w + 0.18, 0.24, s.d + 0.18, 0, 4.15, 0, plainConcreteMat);
    if (s.h > 7.4) {
      addBox(g, s.w + 0.18, 0.22, s.d + 0.18, 0, 7.55, 0, plainConcreteMat);
    }

    // Corner vertical pilasters along frontage
    for (const pz of [-s.d * 0.47, s.d * 0.47]) {
      addBox(g, 0.28, s.h, 0.32, faceX + dirX * 0.06, s.h * 0.5, pz, whiteMat);
    }

    // Pitched Bandung terracotta/zinc roof (matching satellite overhead roofs!)
    const roofPeak = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(Math.max(s.w, s.d) * 0.68, 2.4, 4)),
      s.roofMat
    );
    roofPeak.rotation.y = Math.PI / 4;
    roofPeak.scale.set(
      (s.w * 1.06) / Math.max(s.w, s.d),
      1,
      (s.d * 1.04) / Math.max(s.w, s.d)
    );
    roofPeak.position.set(0, s.h + 1.15, 0);
    roofPeak.castShadow = true;
    g.add(roofPeak);

    // Ground-floor rolling door (2.95m) & glass vitrine (2.65m)
    const shutterMat = rollingDoorMats[s.shutterIdx % rollingDoorMats.length];
    addBox(g, 0.1, 2.95, s.d * 0.46, faceX + dirX * 0.05, 1.6, -s.d * 0.18, shutterMat);
    addBox(g, 0.1, 2.65, s.d * 0.32, faceX + dirX * 0.05, 1.52, s.d * 0.25, glassShopMat);
    addBox(g, 0.16, 2.76, 0.08, faceX + dirX * 0.08, 1.52, s.d * 0.09, darkSlateMat);

    // Sloped Bandung corrugated shop awning + steel support struts
    const awning = addBox(g, 1.5, 0.11, s.d * 0.94, faceX + dirX * 0.72, 3.58, 0, s.awningMat);
    awning.rotation.z = dirX * -0.18;
    for (const az of [-s.d * 0.4, s.d * 0.4]) {
      const strut = addBox(g, 1.35, 0.045, 0.045, faceX + dirX * 0.65, 3.22, az, darkSlateMat);
      strut.rotation.z = dirX * 0.36;
    }

    // Upper floor architectural windows + wall-mounted AC condenser units
    const floors = s.h >= 8.4 ? [5.7, 8.6] : [5.7];
    const winCount = Math.max(2, Math.floor(s.d / 2.8));
    for (const fy of floors) {
      for (let i = 0; i < winCount; i += 1) {
        const wz = -s.d * 0.32 + (winCount === 1 ? 0 : (i / (winCount - 1)) * s.d * 0.64);
        addBox(g, 0.14, 1.56, 1.36, faceX + dirX * 0.04, fy, wz, darkSlateMat);
        addBox(g, 0.17, 1.38, 1.18, faceX + dirX * 0.05, fy, wz, glassShopMat);
        addBox(g, 0.26, 0.09, 1.48, faceX + dirX * 0.11, fy - 0.82, wz, plainConcreteMat);
      }
      // Outdoor AC condenser unit
      const acZ = s.d * 0.38;
      addBox(g, 0.34, 0.52, 0.68, faceX + dirX * 0.2, fy - 0.5, acZ, acUnitMat);
      addBox(g, 0.05, 0.36, 0.36, faceX + dirX * 0.37, fy - 0.5, acZ - 0.1, darkSlateMat);
    }

    // Shopfront signboard mounted solidly in a dark-steel cabinet bolted to wall & awning (zero floating!)
    const signLen = Math.min(s.d * 0.84, 6.2);
    const signMat = makeSignMat(s.signBg, s.signBorder, s.line1, s.line2);
    addBox(g, 0.14, 1.0, signLen + 0.08, faceX + dirX * 1.36, 4.16, 0, darkSlateMat, undefined, true);
    const signBoard = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(signLen, 0.94)),
      signMat
    );
    signBoard.position.set(faceX + dirX * 1.44, 4.16, 0);
    signBoard.rotation.y = dirX === 1 ? Math.PI / 2 : -Math.PI / 2;
    g.add(signBoard);
    // Steel mounting struts connecting signboard cabinet back into masonry facade
    for (const bz of [-signLen * 0.36, signLen * 0.36]) {
      addBox(g, 1.32, 0.06, 0.06, faceX + dirX * 0.68, 4.44, bz, darkSlateMat);
      addBox(g, 1.32, 0.06, 0.06, faceX + dirX * 0.68, 3.88, bz, darkSlateMat);
    }

    parent.add(g);
  };

  /**
   * Builds a classic Bandung tiled-roof colonial/residential house behind a low garden fence
   * (matches the terracotta-roofed houses along the Kampus Dago side of Jl. Dipati Ukur!).
   */
  const buildBandungHouse = (
    parent: THREE.Object3D,
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    facadeMat: THREE.Material,
    roofMat: THREE.Material,
    facing: 'west' | 'east' = 'west'
  ) => {
    const g = new THREE.Group();
    g.position.set(x, SW_Y, z);
    const dirX = facing === 'west' ? -1 : 1;
    const frontX = dirX * (w * 0.5);

    // Front garden lawn & low Bandung stone wall fence facing the sidewalk
    addBox(g, w + 4.0, 0.08, d + 1.6, dirX * 1.5, 0.04, 0, grassMat);
    addBox(g, 0.26, 1.35, d * 0.58, frontX + dirX * 3.1, 0.68, -d * 0.2, plainConcreteMat);
    addBox(g, 0.26, 1.35, d * 0.16, frontX + dirX * 3.1, 0.68, d * 0.42, plainConcreteMat);
    // Iron gate bars
    addBox(g, 0.12, 1.3, d * 0.24, frontX + dirX * 3.1, 0.66, d * 0.22, darkSlateMat);

    // Main house masonry & veranda porch
    addBox(g, w, h, d, 0, h * 0.5, 0, facadeMat, undefined, true);
    addBox(g, 2.2, 0.22, d * 0.72, frontX + dirX * 1.0, 0.12, 0, plazaTileMat);
    for (const pz of [-d * 0.3, 0, d * 0.3]) {
      addBox(g, 0.24, 3.1, 0.24, frontX + dirX * 1.85, 1.55, pz, whiteMat);
    }
    const porchRoof = addBox(g, 2.6, 0.14, d * 0.78, frontX + dirX * 1.15, 3.25, 0, roofMat);
    porchRoof.rotation.z = dirX * 0.16;

    // Pitched Bandung hipped terracotta roof
    const hipRoof = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(Math.max(w, d) * 0.74, 3.3, 4)),
      roofMat
    );
    hipRoof.rotation.y = Math.PI / 4;
    hipRoof.scale.set((w * 1.12) / Math.max(w, d), 1, (d * 1.08) / Math.max(w, d));
    hipRoof.position.set(0, h + 1.58, 0);
    hipRoof.castShadow = true;
    g.add(hipRoof);

    // Wooden door & mullioned windows
    addBox(g, 0.12, 2.2, 1.1, frontX + dirX * 0.05, 1.2, 0, woodMat);
    for (const wz of [-d * 0.26, d * 0.26]) {
      addBox(g, 0.14, 1.45, 1.2, frontX + dirX * 0.05, 1.85, wz, whiteMat);
      addBox(g, 0.17, 1.24, 1.0, frontX + dirX * 0.06, 1.85, wz, glassShopMat);
    }

    parent.add(g);
  };

  // =========================================================================
  // 5. WEST SIDE ACROSS FROM KAMPUS DAGO (z = +78 .. -26, x < -47.2)
  //    Tight row of Bandung ruko, warung, kosan, kampung rooftops behind them,
  //    followed by open parking lot & white-roofed hall right before UNIKOM!
  // =========================================================================
  const westBuildings = new THREE.Group();
  westBuildings.name = 'DipatiUkurWestRukoRow';
  westBuildings.position.x = DIPATI_UKUR_SHIFT_X;

  const westRukos: BandungShophouseSpec[] = [
    {
      x: -53.2,
      z: 76.4,
      w: 11.2,
      h: 7.4,
      d: 9.2,
      facing: 'east',
      facadeMat: creamFacadeMat,
      roofMat: roofDarkMat,
      awningMat: darkSlateMat,
      shutterIdx: 0,
      signBg: '#1e293b',
      signBorder: '#facc15',
      line1: 'CHAMPIONSHIP MOTOR',
      line2: 'BAN MIZZLE • PARTS & SERVIS',
    },
  ];
  westRukos.forEach((spec) => buildBandungShophouse(westBuildings, spec));

  // 1:1 Photo-matched continuous row of 7 real Jl. Dipati Ukur storefronts immediately South of Masjid Baiturrahman (z = 8.80..32.35)
  // Aligns haus! (z = 27.95..32.35, center z = 30.15) dead-center across from HITS UNIKOM RADIO 103.9 FM!
  const masjidSouthKiosks = buildMasjidSouthKiosks({ swY: SW_Y });
  westBuildings.add(masjidSouthKiosks.group);

  // 1:1 Photo-matched row of 5 iconic kiosks directly across Jl. Dipati Ukur from Kampus Dago, shifted South by +13.55m (z = 32.35..71.35) so Canon imageRUNNER connects flush to haus!
  const oppositeKiosks = buildKampusDagoOppositeKiosks({ swY: SW_Y });
  oppositeKiosks.group.position.z = 13.55;
  westBuildings.add(oppositeKiosks.group);

  // Dense background Bandung residential terracotta-roofed houses behind the West ruko row
  // Start at bz = 8 (South of UnikomNorthParkingGapLot) so the open parking lot retains its authentic Bandung valley drop-off vista
  const bgRng = createRng(9412);
  for (let bz = 8; bz <= 74; bz += 11.5) {
    for (const bx of [-68, -81]) {
      const h = 5.2 + bgRng() * 3.4;
      const w = 9.0 + bgRng() * 2.2;
      const d = 8.4 + bgRng() * 2.0;
      const rm = bgRng() > 0.5 ? roofRedMat : bgRng() > 0.5 ? roofDarkMat : roofBrownMat;
      const fm = bgRng() > 0.5 ? creamFacadeMat : warmFacadeMat;
      addBox(westBuildings, w, h, d, bx, SW_Y + h * 0.5, bz + (bgRng() - 0.5) * 2.5, fm);
      const rPeak = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(w * 0.72, 2.5, 4)), rm);
      rPeak.rotation.y = Math.PI / 4;
      rPeak.position.set(bx, SW_Y + h + 1.2, bz + (bgRng() - 0.5) * 2.5);
      westBuildings.add(rPeak);
    }
  }

  // Real-life open concrete parking lot immediately South of Warung Nasi SPG (z = -18.0 .. +2.0) + Masjid Dago flank
  const openLotGroup = new THREE.Group();
  openLotGroup.name = 'UnikomNorthParkingGapLot';

  // Gritty 1:1 Bandung weathered materials for the open parking lot & valley drop-off skyline
  const dirtyLotTex = trackTex(createDirtyParkingConcreteTexture());
  const weatheredCurbTex = trackTex(createWeatheredConcreteWallTexture('#a7a49c', 4102));
  const dirtyWhiteBoothTex = trackTex(createWeatheredConcreteWallTexture('#d4d2cc', 4108));
  const darkGarageWallTex = trackTex(createWeatheredConcreteWallTexture('#48443f', 4114));
  const valleyDarkGreyTex = trackTex(createWeatheredConcreteWallTexture('#646b74', 4120));
  const asbestosRoofTex = trackTex(createCorrugatedAsbestosTexture());

  const dirtyLotFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: dirtyLotTex ?? undefined,
      roughness: 0.97,
      metalness: 0,
    })
  );
  const weatheredCurbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: weatheredCurbTex ?? undefined,
      roughness: 0.92,
      metalness: 0,
    })
  );
  const dirtyWhiteBoothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: dirtyWhiteBoothTex ?? undefined,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const darkGarageWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: darkGarageWallTex ?? undefined,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const asbestosRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: asbestosRoofTex ?? undefined,
      roughness: 0.9,
      metalness: 0.05,
    })
  );
  const rustySteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b382d, roughness: 0.78, metalness: 0.45 })
  );
  const galvWireMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x625a52, roughness: 0.68, metalness: 0.52 })
  );
  const tarpWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdce0e5,
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );
  const boothDarkInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.95, metalness: 0.02 })
  );
  const boothWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c432b, roughness: 0.84, metalness: 0.04 })
  );
  const weedGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x44662a, roughness: 0.95, metalness: 0.01 })
  );
  const dryWeedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6a6e38, roughness: 0.95, metalness: 0.01 })
  );
  const valleyDarkGreyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: valleyDarkGreyTex ?? undefined,
      roughness: 0.9,
      metalness: 0.03,
    })
  );
  const valleyBlueRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5282c8, roughness: 0.65, metalness: 0.2 })
  );
  const valleyCyanWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8fb2cc, roughness: 0.84, metalness: 0.03 })
  );
  const valleyOrangeWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc86a44, roughness: 0.86, metalness: 0.03 })
  );
  const torenOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd96b27, roughness: 0.52, metalness: 0.08 })
  );

  // Cracked, stained open concrete slab + weathered mossy rear parapet curb
  addBox(openLotGroup, 20.0, 0.14, 20.0, -57.3, SW_Y - 0.06, -8.0, dirtyLotFloorMat, undefined, true);
  addBox(openLotGroup, 0.35, 0.78, 20.2, -67.2, SW_Y + 0.39, -8.0, weatheredCurbMat, undefined, true);
  addBox(openLotGroup, 0.38, 0.05, 20.2, -67.2, SW_Y + 0.8, -8.0, darkGarageWallMat);

  // Subtle mossy weed tufts hugging Masjid Baiturrahman North base (z = +1.75..+1.9) & front curb
  const weedConeGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.28, 5));
  const addWeedCluster = (wx: number, wz: number, count: number, seed: number) => {
    const wRng = createRng(seed);
    for (let i = 0; i < count; i += 1) {
      const tuft = new THREE.Mesh(weedConeGeo, i % 3 === 0 ? dryWeedMat : weedGreenMat);
      const sc = 0.7 + wRng() * 0.95;
      tuft.scale.set(sc * 0.9, sc, sc * 0.9);
      tuft.position.set(
        wx + (wRng() - 0.5) * 0.32,
        SW_Y + 0.1 * sc,
        wz + (wRng() - 0.5) * 0.36
      );
      tuft.rotation.set((wRng() - 0.5) * 0.4, wRng() * Math.PI * 2, (wRng() - 0.5) * 0.4);
      openLotGroup.add(tuft);
    }
  };
  for (const [wx, wz, seed] of [
    [-64.8, 1.82, 501],
    [-61.5, 1.84, 502],
    [-57.2, 1.8, 503],
    [-52.6, 1.85, 504],
    [-49.1, 1.82, 505],
    [-47.55, 1.4, 506],
    [-47.52, -0.8, 507],
    [-47.55, -3.1, 508],
    [-47.52, -5.5, 509],
    [-47.55, -7.6, 510],
    [-47.52, -14.8, 511],
    [-47.55, -17.1, 512],
  ]) {
    addWeedCluster(wx, wz, 3, seed);
  }

  // Weathered rusty galvanized BRC wire-grid street fence along Jl. Dipati Ukur leaving a wide central entrance (z = -13.8 .. -8.2)
  const buildIronFenceSegment = (zStart: number, zEnd: number) => {
    const len = Math.abs(zEnd - zStart);
    const zMid = (zStart + zEnd) * 0.5;
    // Mossy weathered concrete base curb
    addBox(openLotGroup, 0.2, 0.24, len, -47.35, SW_Y + 0.12, zMid, weatheredCurbMat);
    // Rolled BRC top/bottom edge rails + 5 horizontal cross-wires
    addBox(openLotGroup, 0.04, 0.025, len, -47.35, SW_Y + 1.62, zMid, rustySteelMat);
    addBox(openLotGroup, 0.04, 0.025, len, -47.35, SW_Y + 0.28, zMid, rustySteelMat);
    for (const wy of [0.34, 0.64, 0.96, 1.28, 1.56]) {
      addBox(openLotGroup, 0.014, 0.014, len, -47.35, SW_Y + wy, zMid, galvWireMat);
    }
    // Fine galvanized/rust-tinted BRC vertical wires (every ~0.18m)
    const wireCount = Math.max(6, Math.floor(len / 0.18));
    for (let i = 0; i <= wireCount; i += 1) {
      const bz = zStart + (i / wireCount) * (zEnd - zStart);
      addBox(openLotGroup, 0.016, 1.38, 0.016, -47.35, SW_Y + 0.95, bz, galvWireMat);
    }
    // Rusty dark-brown vertical main fence posts at ends & every ~2.4m
    const postSegments = Math.max(1, Math.round(len / 2.4));
    for (let p = 0; p <= postSegments; p += 1) {
      const pz = zStart + (p / postSegments) * (zEnd - zStart);
      addBox(openLotGroup, 0.07, 1.54, 0.07, -47.35, SW_Y + 0.95, pz, rustySteelMat);
    }
  };
  buildIronFenceSegment(-18.0, -13.8);
  buildIronFenceSegment(-8.2, 2.0);

  // Open hinged right-hand rusty BRC wire-grid entrance gate leaf swung inward into the lot
  const gateLeafGroup = new THREE.Group();
  gateLeafGroup.position.set(-47.35, SW_Y, -13.85);
  gateLeafGroup.rotation.y = 0.14;
  // Perimeter frame in rusty steel
  addBox(gateLeafGroup, 2.35, 0.045, 0.045, -1.175, 1.6, 0, rustySteelMat);
  addBox(gateLeafGroup, 2.35, 0.045, 0.045, -1.175, 0.28, 0, rustySteelMat);
  addBox(gateLeafGroup, 0.05, 1.38, 0.05, -0.025, 0.94, 0, rustySteelMat);
  addBox(gateLeafGroup, 0.05, 1.38, 0.05, -2.325, 0.94, 0, rustySteelMat);
  // 9 vertical & 4 horizontal thin galvanized wire bars inside gate frame
  for (let vi = 1; vi <= 9; vi += 1) {
    const gx = -(vi / 10) * 2.3;
    addBox(gateLeafGroup, 0.016, 1.32, 0.016, gx, 0.94, 0, galvWireMat);
  }
  for (const gy of [0.54, 0.82, 1.1, 1.36]) {
    addBox(gateLeafGroup, 2.28, 0.014, 0.014, -1.175, gy, 0, galvWireMat);
  }
  openLotGroup.add(gateLeafGroup);

  // Weathered dark vertical steel utility pole right beside the South gate post (Photo 2)
  const gateUtilPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.05, 0.058, 6.2, 8)),
    rustySteelMat
  );
  gateUtilPole.position.set(-47.42, SW_Y + 3.1, -8.05);
  openLotGroup.add(gateUtilPole);

  // 4 small weathered square concrete planters lining outer sidewalk curb of South fence with weeds (Photo 1 & 2)
  for (const [idx, pz] of [-6.8, -4.4, -2.0, 0.4].entries()) {
    addBox(openLotGroup, 0.52, 0.34, 0.52, -46.88, SW_Y + 0.17, pz, weatheredCurbMat);
    addBox(openLotGroup, 0.38, 0.08, 0.38, -46.88, SW_Y + 0.35, pz, soilMat);
    const planterWeed = new THREE.Mesh(weedConeGeo, idx % 2 === 0 ? weedGreenMat : dryWeedMat);
    planterWeed.position.set(-46.88, SW_Y + 0.48, pz);
    planterWeed.scale.set(1.1, 1.25, 1.1);
    openLotGroup.add(planterWeed);
  }

  // Iconic blue rectangular "STOP" bus-stop pole sign on sidewalk beside Warung Nasi SPG
  const stopSignMat = makeSignMat('#1d4ed8', '#ffffff', 'STOP', 'BUS / ANGKOT', '#ffffff', '#e0f2fe', 256, 256);
  const stopPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 2.55, 8)), silverPoleMat);
  stopPole.position.set(-47.22, SW_Y + 1.275, -17.35);
  openLotGroup.add(stopPole);
  addBox(openLotGroup, 0.05, 0.52, 0.46, -47.22, SW_Y + 2.32, -17.35, darkSlateMat);
  const stopFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.42, 0.48)), stopSignMat);
  stopFace.position.set(-47.185, SW_Y + 2.32, -17.35);
  stopFace.rotation.y = Math.PI / 2;
  openLotGroup.add(stopFace);

  // Rear-left motorcycle parking bay (z = -6.8 .. +1.6): galvanized steel pipe wheel-stop rail + concrete ramp cheek-curb
  const pipeRailHGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 8.1, 8));
  const pipeRailH = new THREE.Mesh(pipeRailHGeo, galvWireMat);
  pipeRailH.rotation.x = Math.PI / 2;
  pipeRailH.position.set(-63.4, SW_Y + 0.44, -2.65);
  openLotGroup.add(pipeRailH);
  const pipeLegGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.028, 0.46, 8));
  for (const lz of [-6.5, -4.5, -2.5, -0.5, 1.2]) {
    const leg = new THREE.Mesh(pipeLegGeo, galvWireMat);
    leg.position.set(-63.4, SW_Y + 0.23, lz);
    openLotGroup.add(leg);
  }
  // Sloped low concrete ramp cheek-curb separating motorcycle bay from central driveway & guard booth
  addBox(openLotGroup, 4.6, 0.48, 0.28, -64.9, SW_Y + 0.24, -7.15, weatheredCurbMat);

  // Authentic weathered white Pos Parkir / Guard Booth with open counter, corrugated asbestos roof & tattered white tarp (Photo 1 & 2)
  const posGroup = new THREE.Group();
  posGroup.position.set(-64.5, SW_Y, -9.5);
  // Lower dirty-white concrete booth + dark damp skirting plinth
  addBox(posGroup, 2.2, 0.14, 2.66, 0, 0.07, 0, darkGarageWallMat);
  addBox(posGroup, 2.15, 1.05, 2.6, 0, 0.56, 0, dirtyWhiteBoothMat, undefined, true);
  // Recessed dark interior cavity + dark wood counter ledge & shadowy desk inside
  addBox(posGroup, 1.75, 0.98, 2.24, -0.08, 1.54, 0, boothDarkInteriorMat);
  addBox(posGroup, 0.28, 0.06, 2.28, 1.02, 1.07, 0, boothWoodMat);
  addBox(posGroup, 0.52, 0.45, 1.6, 0.25, 1.24, 0, boothWoodMat);
  // 4 slim weathered white corner pillars + slim wooden window mullions
  for (const cx of [-0.98, 0.98]) {
    for (const cz of [-1.2, 1.2]) {
      addBox(posGroup, 0.12, 1.08, 0.12, cx, 1.58, cz, dirtyWhiteBoothMat);
    }
  }
  addBox(posGroup, 2.08, 0.1, 2.52, 0, 2.08, 0, boothWoodMat);
  for (const mz of [-0.42, 0.42]) {
    addBox(posGroup, 0.04, 0.96, 0.04, 0.98, 1.56, mz, boothWoodMat);
  }
  addBox(posGroup, 0.04, 0.04, 2.28, 0.98, 1.58, 0, boothWoodMat);
  // Overhanging weathered corrugated asbestos roof slab
  const posRoof = addBox(posGroup, 2.75, 0.1, 3.25, 0.12, 2.22, 0, asbestosRoofMat, undefined, true);
  posRoof.rotation.z = -0.1;
  // Signature tattered, sagged white plastic tarp ("terpal") awning draped along front eave
  const tarpStrips: ReadonlyArray<readonly [number, number, number, number, number, number, number]> = [
    [1.36, 1.98, -1.16, 0.36, 0.72, 0.14, 0.22],
    [1.42, 1.92, -0.52, 0.44, 0.68, -0.08, 0.3],
    [1.38, 1.97, 0.06, 0.32, 0.58, 0.18, 0.26],
    [1.44, 1.9, 0.64, 0.42, 0.66, -0.12, 0.34],
    [1.37, 1.99, 1.2, 0.28, 0.62, 0.08, 0.2],
  ];
  for (const [tx, ty, tz, th, tw, rx, rz] of tarpStrips) {
    const tarpMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(tw, th)), tarpWhiteMat);
    tarpMesh.position.set(tx, ty, tz);
    tarpMesh.rotation.set(rx, Math.PI / 2, rz);
    posGroup.add(tarpMesh);
  }
  openLotGroup.add(posGroup);

  // Flanking low concrete curb wings beside the guard booth
  addBox(openLotGroup, 2.8, 0.36, 0.26, -65.2, SW_Y + 0.18, -7.8, weatheredCurbMat);
  addBox(openLotGroup, 2.8, 0.36, 0.26, -65.2, SW_Y + 0.18, -11.35, weatheredCurbMat);

  // Narrow drop-off alleyway & double horizontal rusty pipe guardrail between booth & dark garage (z = -11.1 .. -13.1)
  for (const gy of [0.58, 1.04]) {
    addBox(openLotGroup, 0.045, 0.045, 2.25, -67.1, SW_Y + gy, -12.15, rustySteelMat);
  }
  for (const gz of [-11.15, -12.15, -13.15]) {
    addBox(openLotGroup, 0.05, 1.12, 0.05, -67.1, SW_Y + 0.56, gz, rustySteelMat);
  }
  addBox(openLotGroup, 2.8, 0.36, 0.26, -65.2, SW_Y + 0.18, -13.15, weatheredCurbMat);

  // Dark weathered raw concrete/brick open-front garage shed right of the booth & behind the 22-sack trash mound
  // Front edge sits at x = -63.5 (depth 3.7m, back at x = -67.2) so the trash mound (-63.4..-59.5) sits cleanly in front
  const darkGarageGroup = new THREE.Group();
  darkGarageGroup.position.set(-65.35, SW_Y, -15.3);
  addBox(darkGarageGroup, 0.28, 3.55, 4.1, -1.76, 1.775, 0, darkGarageWallMat, undefined, true);
  addBox(darkGarageGroup, 3.7, 3.55, 0.28, 0, 1.775, 1.95, darkGarageWallMat, undefined, true);
  addBox(darkGarageGroup, 3.7, 3.55, 0.28, 0, 1.775, -1.95, darkGarageWallMat, undefined, true);
  // Dark recessed open doorway interior cavity + header lintel + rusty steel frame + folded gate leaf
  addBox(darkGarageGroup, 3.25, 3.18, 3.55, -0.15, 1.59, 0, boothDarkInteriorMat);
  addBox(darkGarageGroup, 0.3, 0.55, 4.1, 1.72, 3.275, 0, darkGarageWallMat);
  addBox(darkGarageGroup, 0.08, 3.05, 0.08, 1.78, 1.525, 1.78, rustySteelMat);
  addBox(darkGarageGroup, 0.08, 3.05, 0.08, 1.78, 1.525, -1.78, rustySteelMat);
  const foldedGate = addBox(darkGarageGroup, 0.95, 2.88, 0.06, 1.38, 1.44, 1.52, grateIronMat);
  foldedGate.rotation.y = 0.22;
  // Overhanging corrugated weathered asbestos roof
  const garageRoof = addBox(darkGarageGroup, 4.15, 0.12, 4.35, 0.06, 3.6, 0, asbestosRoofMat, undefined, true);
  garageRoof.rotation.z = -0.04;
  openLotGroup.add(darkGarageGroup);

  // Dense realistic Bandung mound of 22 glossy black/charcoal plastic trash sacks piled beside Warung Nasi SPG South graffiti wall
  const trashSackGeo = trackGeo(new THREE.IcosahedronGeometry(0.32, 1));
  const glossyTrashBlackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.44, metalness: 0.12 })
  );
  const glossyTrashCharcoalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.48, metalness: 0.1 })
  );
  const trashAccentRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.52, metalness: 0.08 })
  );
  const trashAccentWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.58 })
  );
  const trashMoundSpecs: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    // Bottom front & rear row (x = -63.4 .. -59.5, z = -17.55 .. -16.15)
    [-63.3, 0.25, -17.35, 1.15, 0.4, 0],
    [-62.7, 0.28, -17.45, 1.22, 1.1, 1],
    [-62.1, 0.27, -17.4, 1.25, 2.2, 0],
    [-61.4, 0.29, -17.48, 1.28, 0.7, 1],
    [-60.7, 0.26, -17.4, 1.18, 1.8, 0],
    [-60.0, 0.24, -17.35, 1.08, 2.5, 1],
    [-59.5, 0.2, -17.28, 0.88, 0.9, 0],
    [-63.1, 0.24, -16.75, 1.12, 1.4, 1],
    [-62.4, 0.27, -16.65, 1.2, 0.3, 0],
    [-61.7, 0.26, -16.72, 1.22, 2.1, 1],
    [-61.0, 0.25, -16.68, 1.15, 0.8, 0],
    [-60.3, 0.22, -16.78, 1.02, 1.6, 1],
    [-62.0, 0.21, -16.22, 0.95, 0.5, 0],
    [-61.3, 0.22, -16.25, 0.98, 2.4, 1],
    // Middle stacked layer (y = 0.55 .. 0.72)
    [-62.9, 0.58, -17.22, 1.1, 1.2, 0],
    [-62.2, 0.62, -17.18, 1.18, 0.4, 2],
    [-61.5, 0.64, -17.2, 1.16, 2.0, 0],
    [-60.8, 0.58, -17.15, 1.05, 1.5, 1],
    [-62.4, 0.56, -16.82, 1.02, 0.9, 1],
    [-61.6, 0.58, -16.85, 1.06, 2.6, 3],
    // Upper peak sacks (y = 0.92 .. 1.06)
    [-62.1, 0.94, -17.15, 0.96, 1.7, 0],
    [-61.4, 0.92, -17.18, 0.92, 0.6, 1],
  ];
  for (const [tx, ty, tz, sc, ry, matIdx] of trashMoundSpecs) {
    const sackMat =
      matIdx === 2
        ? trashAccentRedMat
        : matIdx === 3
          ? trashAccentWhiteMat
          : matIdx === 1
            ? glossyTrashCharcoalMat
            : glossyTrashBlackMat;
    const sack = new THREE.Mesh(trashSackGeo, sackMat);
    sack.position.set(tx, SW_Y + ty, tz);
    sack.rotation.set(ry * 0.25, ry, ry * 0.15);
    sack.scale.set(sc * 1.18, sc * 0.82, sc * 1.04);
    openLotGroup.add(sack);
  }

  // Authentic Bandung lower-valley kampung skyline behind the parking lot drop-off (Photo 1 & 2)
  const valleySkylineGroup = new THREE.Group();
  const valleyY = SW_Y - 3.4;

  // 1. Tall weathered dark-grey 4-story rear apartment/kost wall (left-center in Photo 2)
  addBox(valleySkylineGroup, 8.4, 13.4, 10.6, -81.0, valleyY + 6.7, -1.2, valleyDarkGreyMat, undefined, true);
  for (const wy of [valleyY + 3.4, valleyY + 6.6, valleyY + 9.8]) {
    for (const wz of [-4.2, -1.2, 1.8]) {
      addBox(valleySkylineGroup, 0.14, 1.15, 0.92, -76.78, wy, wz, boothDarkInteriorMat);
      addBox(valleySkylineGroup, 0.22, 0.12, 1.08, -76.74, wy + 0.64, wz, weatheredCurbMat);
    }
  }

  // 2. 2-story cyan/light-blue Bandung kampung house with bright sky-blue metal roof (behind motorcycles & booth)
  addBox(valleySkylineGroup, 6.2, 6.2, 6.4, -74.6, valleyY + 3.5, -6.8, valleyCyanWallMat, undefined, true);
  addBox(valleySkylineGroup, 0.18, 2.2, 1.4, -71.48, valleyY + 1.5, -6.8, boothDarkInteriorMat);
  addBox(valleySkylineGroup, 0.24, 1.8, 5.4, -71.46, valleyY + 4.9, -6.8, boothDarkInteriorMat);
  // White balcony railing on upper veranda
  addBox(valleySkylineGroup, 0.16, 0.85, 5.8, -71.32, valleyY + 4.0, -6.8, dirtyWhiteBoothMat);
  const blueMetalRoof = addBox(valleySkylineGroup, 6.8, 0.14, 6.9, -74.5, valleyY + 6.85, -6.8, valleyBlueRoofMat);
  blueMetalRoof.rotation.z = -0.14;

  // 3. Adjacent burnt-orange 2-story kampung house with terracotta pitched roof
  addBox(valleySkylineGroup, 5.4, 5.6, 3.8, -74.2, valleyY + 3.2, -1.6, valleyOrangeWallMat, undefined, true);
  addBox(valleySkylineGroup, 0.18, 2.1, 1.2, -71.48, valleyY + 1.45, -1.6, boothDarkInteriorMat);
  const orangeHouseRoof = addBox(valleySkylineGroup, 5.9, 0.16, 4.2, -74.15, valleyY + 6.25, -1.6, roofRedMat);
  orangeHouseRoof.rotation.z = -0.18;

  // 4. Lush tropical green valley tree canopies rising behind the guard booth & dark garage (Photo 1 & 2)
  const valleyCanopyGeo = trackGeo(createCrossedBotanicalCardGeometry(2.9));
  const valleyCanopies: ReadonlyArray<readonly [number, number, number, number, boolean]> = [
    [-70.8, SW_Y + 1.8, -11.4, 1.15, true],
    [-71.6, SW_Y + 2.9, -12.6, 1.35, false],
    [-72.4, SW_Y + 3.8, -14.2, 1.45, true],
    [-71.2, SW_Y + 2.2, -15.4, 1.25, false],
    [-73.8, SW_Y + 4.4, -12.0, 1.35, true],
    [-74.6, SW_Y + 3.4, -16.2, 1.4, false],
  ];
  for (const [cx, cy, cz, sc, useGrass] of valleyCanopies) {
    const canopy = new THREE.Mesh(valleyCanopyGeo, botanicalLeafMat);
    canopy.rotation.y = useGrass ? 0.75 : 0;
    canopy.position.set(cx, cy, cz);
    canopy.scale.set(sc * 1.15, sc * 0.88, sc * 1.1);
    valleySkylineGroup.add(canopy);
  }

  // 5. Distant stepped cream/white hillside houses & orange rooftop water tanks ("toren") for skyline depth
  addBox(valleySkylineGroup, 6.2, 4.8, 6.8, -82.5, SW_Y + 3.2, -10.2, creamFacadeMat);
  addBox(valleySkylineGroup, 6.8, 0.2, 7.2, -82.4, SW_Y + 5.7, -10.2, roofBrownMat);
  addBox(valleySkylineGroup, 5.8, 5.4, 6.0, -83.2, SW_Y + 3.5, -15.4, warmFacadeMat);
  const torenGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.48, 1.05, 8));
  for (const [tx, ty, tz] of [
    [-76.2, valleyY + 7.45, -8.5],
    [-80.4, SW_Y + 6.25, -11.8],
  ]) {
    const toren = new THREE.Mesh(torenGeo, torenOrangeMat);
    toren.position.set(tx, ty, tz);
    valleySkylineGroup.add(toren);
  }

  openLotGroup.add(valleySkylineGroup);
  westBuildings.add(openLotGroup);

  // Photo-matched 3D "MASJID BAITURRAHMAN" (Jl. Dipatiukur No.120) flanking South edge of the open parking lot
  const masjidBaiturrahman = buildMasjidBaiturrahman({ groundY: SW_Y });
  westBuildings.add(masjidBaiturrahman.group);

  // 100% Photo-matched 3-story enterable "WARUNG NASI SPG" (Jl. Dipatiukur No.116) right beside BNI ATM / UNIKOM Miracle!
  const warungSpg = buildWarungNasiSpg({ groundY: SW_Y });
  westBuildings.add(warungSpg.group);

  staticGroup.add(westBuildings);

  // =========================================================================
  // 6. MASSIVE UNIKOM GEDUNG COMPLEX ON RIGHT/WEST SIDE OF JL. DIPATI UKUR
  //    (z = -26 .. -106, x = -47.2 .. -94 — 1:1 photo-matched Miracle + Smart Building)
  // =========================================================================
  const unikomBuildings = buildUnikomCampusBuildings({
    groundY: SW_Y,
    plazaTileMat,
    grassMat,
  });
  unikomBuildings.group.position.x = DIPATI_UKUR_SHIFT_X;
  const basementLightBaseIntensities = unikomBuildings.basementLights.map((light) => {
    light.position.x += DIPATI_UKUR_SHIFT_X;
    const base = light.intensity;
    light.intensity = 0;
    return base;
  });
  staticGroup.add(unikomBuildings.group);
  // Underground B1 parked cars (10 GLB cars ≈ 150 draw calls / ≈ 490K tris) are only toggled on near a B1 opening
  const basementParkedCarsGroup = unikomBuildings.group.getObjectByName(UNIKOM_BASEMENT_PARKED_CARS_GROUP_NAME) ?? null;

  // =========================================================================
  // 7. EAST SIDE ALONG KAMPUS DAGO CORRIDOR (z = +73 South & z = -12..-104 North, x > -29.8)
  //    Low Bandung terracotta house south of car-lot grey wall + cafes, bank,
  //    gerobaks & white hipped-roof hall opposite UNIKOM Smart Building!
  // =========================================================================
  const eastBuildings = new THREE.Group();
  eastBuildings.name = 'DipatiUkurEastKampusSide';

  // Photo-matched colonial heritage villa compound immediately South of Kampus Dago parking wall (z = 58.6 + KZ .. 84.5 + KZ)
  const kampusDagoSouthVilla = buildKampusDagoSouthSideVilla({ groundY: Y, swY: SW_Y });
  eastBuildings.add(kampusDagoSouthVilla.group);

  // Unikommart (Alfamart) real-life 1:1 deep-lot convenience store + 6.8m Tempat HIMA vine pergola (aligned flush at x = -23.2!)
  const unikommart = buildUnikommartAlfamart({ y: SW_Y, anchorX: -23.2, anchorZ: -4.7 });
  eastBuildings.add(unikommart.group);

  // Photo-matched Hits Unikom Radio 103.9 FM streetfront annex, blue veranda, exposed brick parapet, and concrete parking apron (z = +14.0 .. +22.8)
  const hitsRadioAnnex = buildHitsUnikomRadioBuilding({ groundY: SW_Y });
  eastBuildings.add(hitsRadioAnnex.group);

  // Photo-matched colonial HITS UNIKOM RADIO 103.9 FM main station & paving courtyard connecting into Kampus Dago (z = +22.8 .. +33.8)
  const hitsRadioMain = buildHitsUnikomRadioMainStation({ groundY: SW_Y });
  eastBuildings.add(hitsRadioMain.group);

  // 1:1 Hyper-detailed Bandung colonial heritage houses, spear-top silver iron fences,
  // "DIJUAL" sliding gate, parked Kijang SUV, Viar cargo trike, graffiti wall & dual gerobaks
  // stretching continuously from SPPG Lebak Gede (z = -46.8) straight to Unikommart (z = -14.3)!
  const heritageHouses = buildDipatiUkurHeritageHouses({ groundY: SW_Y });
  eastBuildings.add(heritageHouses.group);

  // 1:1 Photo-matched "BADAN GIZI NASIONAL — SPPG LEBAK GEDE" (Jl. Dipatiukur No. 93A) directly across from UNIKOM Miracle "NO SMOKING" bay!
  const sppgLebakGede = buildSppgLebakGedeBuilding({ groundY: SW_Y });
  eastBuildings.add(sppgLebakGede.group);

  // 1:1 Photo-matched Opposite Smart Building Commercial Block (Jl. Dipati Ukur No. 89-93, z = -104.2 .. -67.2):
  // Jackal Holidays terminal + Circle K & K-Korner Pylon + CAFE & BILLIARD / Fórklik 3-Story Glass Pavilion + Gerobaks!
  // Keeps exact root name 'DipatiUkurOppositeWhiteHall' for labLayout.test.ts!
  const oppositeSmartBlock = buildDipatiUkurOppositeSmartBlock({ groundY: SW_Y, loadExternalModels, streetDetail: options.streetDetail });
  oppositeSmartBlock.group.position.x = DIPATI_UKUR_SHIFT_X;
  eastBuildings.add(oppositeSmartBlock.group);

  // Rear Bandung terracotta-roofed houses strictly North of Lab (z = -66 .. -18)
  for (let hz = -66; hz <= -18; hz += 16) {
    buildBandungHouse(eastBuildings, -2.5, hz, 12.0, 5.2, 12.0, creamFacadeMat, roofRedMat, 'west');
  }

  // =========================================================================
  // REALISTIC 1:1 BANDUNG STREET-FOOD GEROBAK HELPERS & PROCEDURAL TEXTURES
  // =========================================================================
  const gerobakClearGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.14,
      side: THREE.DoubleSide,
    })
  );
  const gerobakStainlessMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.78 })
  );
  const gerobakTireMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.88, metalness: 0.06 })
  );
  const gerobakIronRodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.72, metalness: 0.55 })
  );
  const gerobakBrickMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8b4632, roughness: 0.94, metalness: 0.02 })
  );
  const gerobakCharcoalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x19181a, roughness: 0.96, metalness: 0.04 })
  );
  const gerobakEmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c2d12,
      emissive: 0xd9480f,
      emissiveIntensity: 0.72,
      roughness: 0.85,
    })
  );
  const gerobakAmberBottleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.22, metalness: 0.12 })
  );
  const gerobakRedCapMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.48, metalness: 0.08 })
  );
  const gerobakKresekMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.76,
      roughness: 0.62,
      side: THREE.DoubleSide,
    })
  );
  const gerobakFanGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e4d34, roughness: 0.55, metalness: 0.24 })
  );

  // Brushed/dented galvanized zinc ("seng") panel texture for Hokiee lower cabinet
  const createWeatheredZincPanelTexture = (): THREE.CanvasTexture | null => {
    const res = makeCanvas(256, 256);
    if (!res) return null;
    const { canvas, ctx } = res;
    const rng = createRng(6311);
    const base = ctx.createLinearGradient(0, 0, 256, 256);
    base.addColorStop(0, '#9fa6ad');
    base.addColorStop(0.35, '#bcc3ca');
    base.addColorStop(0.55, '#8c939b');
    base.addColorStop(0.8, '#b5bcc4');
    base.addColorStop(1, '#81878e');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle wavy dent reflections & diagonal metallic sheen streaks
    for (let i = 0; i < 6; i += 1) {
      const gx = 20 + rng() * 210;
      const g = ctx.createLinearGradient(gx - 35, 0, gx + 35, 256);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(25,28,32,0.16)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
    // Fine horizontal brushed grain
    for (let y = 0; y < 256; y += 3) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(20,24,28,0.06)';
      ctx.fillRect(0, y, 256, 1);
    }
    // Lower road splashback grime & rust specks
    const dirt = ctx.createLinearGradient(0, 256, 0, 198);
    dirt.addColorStop(0, 'rgba(48, 38, 30, 0.44)');
    dirt.addColorStop(1, 'rgba(48, 38, 30, 0)');
    ctx.fillStyle = dirt;
    ctx.fillRect(0, 198, 256, 58);
    return trackTex(configureTex(canvas, 1, 1, false));
  };

  // Weathered royal-blue woven polyethylene tarp texture (with dust smudges, fold creases & frayed front eyelet tear)
  const createWeatheredBlueTarpTexture = (): THREE.CanvasTexture | null => {
    const res = makeCanvas(512, 512);
    if (!res) return null;
    const { canvas, ctx } = res;
    const rng = createRng(6319);
    ctx.fillStyle = '#1d4fb8';
    ctx.fillRect(0, 0, 512, 512);

    // Fine woven polyethylene crosshatch grain
    for (let i = 0; i < 512; i += 6) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(i, 0, 2, 512);
      ctx.fillStyle = 'rgba(10,20,48,0.08)';
      ctx.fillRect(0, i, 512, 2);
    }
    // Dusty light-grey worn patches & crease highlights
    for (let p = 0; p < 55; p += 1) {
      const px = rng() * 512;
      const py = rng() * 512;
      const rx = 24 + rng() * 88;
      const ry = 18 + rng() * 68;
      const g = ctx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
      g.addColorStop(0, p % 3 === 0 ? 'rgba(205,212,220,0.28)' : 'rgba(180,192,208,0.18)');
      g.addColorStop(1, 'rgba(205,212,220,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Diagonal fold creases
    ctx.strokeStyle = 'rgba(226, 234, 246, 0.2)';
    ctx.lineWidth = 3;
    for (let c = 0; c < 10; c += 1) {
      ctx.beginPath();
      ctx.moveTo(rng() * 512, 0);
      ctx.lineTo(rng() * 512, 512);
      ctx.stroke();
    }
    // Small frayed/torn dark eyelet patch near front center edge (Photo 2!)
    ctx.fillStyle = '#1b1d22';
    ctx.beginPath();
    ctx.ellipse(26, 256, 14, 22, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d4d8df';
    ctx.lineWidth = 3;
    ctx.stroke();
    return trackTex(configureTex(canvas, 1, 1, false));
  };

  // Reverse silver-white crinkled woven tarp texture (Photo 2 & 3 rear canopy)
  const createWeatheredSilverTarpTexture = (): THREE.CanvasTexture | null => {
    const res = makeCanvas(512, 512);
    if (!res) return null;
    const { canvas, ctx } = res;
    const rng = createRng(6327);
    const bg = ctx.createLinearGradient(0, 0, 512, 512);
    bg.addColorStop(0, '#c8cfd6');
    bg.addColorStop(0.5, '#dbe0e5');
    bg.addColorStop(1, '#aeb6bf');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);

    // Crinkled tarp fold shadows & specular ripples
    for (let i = 0; i < 42; i += 1) {
      const cx = rng() * 512;
      const cy = rng() * 512;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(60,68,78,0.16)' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 4 + rng() * 8;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(cx + (rng() - 0.5) * 140, cy + (rng() - 0.5) * 120, cx + (rng() - 0.5) * 200, cy + (rng() - 0.5) * 180);
      ctx.stroke();
    }
    // Subtle blue hem trim along edges
    ctx.fillStyle = '#1d4fb8';
    ctx.fillRect(0, 0, 512, 10);
    ctx.fillRect(0, 502, 512, 10);
    return trackTex(configureTex(canvas, 1, 1, false));
  };

  const addSpokedCartWheel = (parent: THREE.Group, wx: number, wy: number, wz: number, radius: number) => {
    const wheelGrp = new THREE.Group();
    wheelGrp.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(radius, 0.024, 8, 24)), gerobakTireMat);
    tire.rotation.y = Math.PI / 2;
    const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(radius - 0.026, 0.012, 6, 24)), silverPoleMat);
    rim.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.068, 10)), silverPoleMat);
    hub.rotation.z = Math.PI / 2;
    const bolt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.082, 6)), darkSlateMat);
    bolt.rotation.z = Math.PI / 2;
    wheelGrp.add(tire, rim, hub, bolt);
    // 10 diameter spokes = 20 radial wire spokes for realistic bicycle cart wheel silhouette
    const spokeGeo = trackGeo(new THREE.CylinderGeometry(0.0038, 0.0038, (radius - 0.03) * 2, 4));
    for (let s = 0; s < 10; s += 1) {
      const spk = new THREE.Mesh(spokeGeo, silverPoleMat);
      spk.rotation.x = (s * Math.PI) / 10;
      wheelGrp.add(spk);
    }
    // Steel axle fork strut connecting hub upward to wooden cart chassis
    addBox(wheelGrp, 0.025, radius * 0.85, 0.035, 0, radius * 0.42, 0, gerobakIronRodMat);
    parent.add(wheelGrp);
  };

  const addCasterWheel = (parent: THREE.Group, cx: number, cy: number, cz: number) => {
    const wheel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.045, 12)), gerobakTireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(cx, cy, cz);
    const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.052, 8)), silverPoleMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(cx, cy, cz);
    parent.add(wheel, hub);
    // Metal swivel fork bracket mounting up to cart underside
    addBox(parent, 0.06, 0.16, 0.05, cx, cy + 0.11, cz, gerobakIronRodMat);
    addBox(parent, 0.09, 0.025, 0.09, cx, cy + 0.19, cz, gerobakIronRodMat);
  };

  const addPlasticStool = (parent: THREE.Group, sx: number, sy: number, sz: number, mat: THREE.Material) => {
    const stool = new THREE.Group();
    stool.position.set(sx, sy, sz);
    // Molded plastic top seat with rounded lip
    addBox(stool, 0.3, 0.045, 0.3, 0, 0.44, 0, mat);
    // 4 slightly splayed tapered legs + mid-height cross-braces
    for (const [lx, lz, rx, rz] of [
      [-0.125, -0.125, -0.07, 0.07],
      [0.125, -0.125, -0.07, -0.07],
      [-0.125, 0.125, 0.07, 0.07],
      [0.125, 0.125, 0.07, -0.07],
    ] as const) {
      const leg = addBox(stool, 0.036, 0.44, 0.036, lx, 0.22, lz, mat);
      leg.rotation.set(rx, 0, rz);
    }
    addBox(stool, 0.26, 0.028, 0.028, 0, 0.19, 0.12, mat);
    addBox(stool, 0.26, 0.028, 0.028, 0, 0.19, -0.12, mat);
    addBox(stool, 0.028, 0.028, 0.26, 0.12, 0.19, 0, mat);
    addBox(stool, 0.028, 0.028, 0.26, -0.12, 0.19, 0, mat);
    parent.add(stool);
  };

  // 2 Authentic Bandung Street-Food Gerobaks parked neatly along Jl. Dipati Ukur East sidewalk edge
  const addBandungGerobak = (gx: number, gz: number, title: string, accent: THREE.Material) => {
    const g = new THREE.Group();
    g.position.set(gx, SW_Y, gz);
    // Wooden lower cabinet + recessed accent side panel
    addBox(g, 0.82, 0.64, 1.82, 0.04, 0.64, 0, woodMat, undefined, true);
    addBox(g, 0.85, 0.46, 1.68, 0.04, 0.64, 0, accent);
    // Open-frame 4-post upper glass showcase (y = 0.96..1.66)
    for (const px of [-0.35, 0.43]) {
      for (const pz of [-0.88, 0.0, 0.88]) {
        if (pz === 0 && px > 0) continue;
        addBox(g, 0.045, 0.88, 0.045, px, 1.4, pz, woodMat);
      }
    }
    addBox(g, 0.82, 0.045, 1.82, 0.04, 1.66, 0, woodMat);
    const frontGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.74, 0.66)), gerobakClearGlassMat);
    frontGlass.position.set(-0.36, 1.31, 0);
    frontGlass.rotation.y = -Math.PI / 2;
    g.add(frontGlass);
    // 3D stainless pot + bowls & jars inside showcase
    const pot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.14, 0.28, 12)), gerobakStainlessMat);
    pot.position.set(0.06, 1.12, 0.48);
    const jar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 10)), gerobakRedCapMat);
    jar.position.set(-0.08, 1.09, -0.35);
    const bowlStack = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.08, 0.16, 10)), whiteMat);
    bowlStack.position.set(0.04, 1.06, -0.05);
    g.add(pot, jar, bowlStack);
    // Sloped pitched tarp roof on corner posts (pitched down toward street -X)
    const roofPitch = new THREE.Group();
    roofPitch.position.set(0.06, 1.92, 0);
    roofPitch.rotation.z = 0.22;
    addBox(roofPitch, 1.38, 0.04, 2.16, 0, 0, 0, accent);
    g.add(roofPitch);
    // Spoked bicycle wheels (right-rear) + small caster wheel (front-left)
    addSpokedCartWheel(g, -0.39, 0.35, 0.32, 0.35);
    addSpokedCartWheel(g, 0.46, 0.35, 0.32, 0.35);
    addCasterWheel(g, -0.32, 0.082, -0.66);
    // Vibrant front vinyl spanduk banner + 1 plastic stool beside cart
    const gSign = makeSignMat('#fef08a', '#b91c1c', title, 'KHAS BANDUNG', '#991b1b', '#1e293b', 384, 112);
    const sp = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.76, 0.48)), gSign);
    sp.position.set(-0.4, 0.72, 0);
    sp.rotation.y = -Math.PI / 2;
    g.add(sp);
    addPlasticStool(g, 0.92, 0, -0.45, accent);
    eastBuildings.add(g);
  };
  addBandungGerobak(-30.5 + DIPATI_UKUR_SHIFT_X, -108.7, 'SOTO AYAM & ES KELAPA', unikomBlueMat);

  // =========================================================================
  // 2 PHOTO-EXACT 1:1 BANDUNG GEROBAKS DIRECTLY ACROSS FROM WARUNG NASI SPG (East sidewalk z = -25..-19):
  //   1) "SATE SOTO AYAM S SURAMADU — CAK MAMMAT" (z = -20.1, weathered blue/silver tarp + wraparound spanduk + grill + fan + stools)
  //   2) "HOKIEE BASO TAHU IKAN BATAGOR" (z = -24.1, wood + 3 brushed zinc panels + open glass etalase + batagor/siomay + dandang + recycled banner roof)
  // =========================================================================

  // --- GEROBAK 1: SATE SOTO AYAM S SURAMADU — CAK MAMMAT (x = -31.15, z = -20.1) ---
  const cakMammatGroup = new THREE.Group();
  cakMammatGroup.name = 'DipatiUkurGerobakCakMammat';
  cakMammatGroup.position.set(-31.15 + DIPATI_UKUR_SHIFT_X, SW_Y, -20.1);

  const cakWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8f4926, roughness: 0.78 }));
  const cakBlueTarpTex = createWeatheredBlueTarpTexture();
  const cakSilverTarpTex = createWeatheredSilverTarpTexture();
  const cakBlueTarpMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cakBlueTarpTex ?? undefined,
      roughness: 0.64,
      side: THREE.DoubleSide,
    })
  );
  const cakSilverTarpMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cakSilverTarpTex ?? undefined,
      roughness: 0.56,
      metalness: 0.16,
      side: THREE.DoubleSide,
    })
  );
  const cakGreenStoolMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b8c58, roughness: 0.65 }));
  const cakTealStoolMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x168f84, roughness: 0.52 }));
  const cakBucketBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.52 }));

  // Photo-exact FRONT spanduk (1024x512): left (-Z) yellow-lime gradient -> right (+Z) cream-white
  const cakFrontBannerTex = (() => {
    const res = makeCanvas(1024, 512);
    if (!res) return null;
    const { canvas, ctx } = res;
    const bg = ctx.createLinearGradient(0, 0, 1024, 0);
    bg.addColorStop(0, '#d8dc42');
    bg.addColorStop(0.24, '#e6eb84');
    bg.addColorStop(0.4, '#f5f6f0');
    bg.addColorStop(1, '#eef2ec');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 512);

    // Sweeping warm red-orange bottom ribbon + green top/bottom trim border (Photo 2)
    ctx.fillStyle = '#2f854a';
    ctx.fillRect(0, 0, 1024, 14);
    ctx.fillStyle = '#e86f4c';
    ctx.beginPath();
    ctx.moveTo(0, 428);
    ctx.quadraticCurveTo(360, 466, 1024, 412);
    ctx.lineTo(1024, 512);
    ctx.lineTo(0, 512);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2f854a';
    ctx.fillRect(0, 496, 1024, 16);

    // Subtle vertical vinyl fold shading
    for (let x = 90; x < 1000; x += 145) {
      const vg = ctx.createLinearGradient(x - 18, 0, x + 18, 0);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(0.5, 'rgba(0,0,0,0.06)');
      vg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = vg;
      ctx.fillRect(x - 18, 0, 36, 512);
    }

    // Huge bold red-with-white-and-dark-outline header "SATE SOTO AYAM S SURAMADU"
    ctx.textAlign = 'center';
    ctx.font = '900 58px system-ui, sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#1f1612';
    ctx.strokeText('SATE SOTO AYAM S SURAMADU', 512, 98);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText('SATE SOTO AYAM S SURAMADU', 512, 98);
    ctx.fillStyle = '#c81e1e';
    ctx.fillText('SATE SOTO AYAM S SURAMADU', 512, 98);

    // Green-outlined hand-lettered subtitle "CAK MAMMAT"
    ctx.font = '900 48px Georgia, serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText('CAK MAMMAT', 445, 168);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1b4332';
    ctx.strokeText('CAK MAMMAT', 445, 168);
    ctx.fillStyle = '#65a30d';
    ctx.fillText('CAK MAMMAT', 445, 168);

    // Left menu items (on yellow-lime side)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#18181b';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText('• SATE AYAM + ASIN PEDAS', 22, 232);
    ctx.fillText('• SATE SAPI', 22, 274);

    // Right menu items
    ctx.fillText('• SATE KAMBING', 692, 232);
    ctx.fillText('• SOTO AYAM', 692, 278);

    // Center tilted soft coral-red "TERIMA PESANAN" oval badge
    ctx.save();
    ctx.translate(545, 272);
    ctx.rotate(-0.2);
    ctx.fillStyle = '#ea5858';
    ctx.beginPath();
    ctx.ellipse(0, 0, 82, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.fillText('TERIMA', 0, -3);
    ctx.fillText('PESANAN', 0, 19);
    ctx.restore();

    // WhatsApp badge + phone number "0818 638 500"
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(306, 336, 28, 28);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.fillText('W', 320, 357);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1f2937';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText('0818 638 500', 344, 360);

    // Detailed circular food plates (left satay plate, right sate kambing plate, far-right soto ayam bowl)
    const drawDish = (dx: number, dy: number, fillA: string, fillB: string, isSoto: boolean) => {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(dx, dy, 62, 42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = fillA;
      ctx.beginPath();
      ctx.ellipse(dx, dy, 48, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      if (isSoto) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(dx - 12, dy - 4, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.arc(dx + 14, dy + 5, 8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Grilled satay skewer lines + peanut sauce
        ctx.strokeStyle = fillB;
        ctx.lineWidth = 5;
        for (let k = -2; k <= 2; k += 1) {
          ctx.beginPath();
          ctx.moveTo(dx - 32, dy + k * 8);
          ctx.lineTo(dx + 32, dy + k * 8 - 4);
          ctx.stroke();
        }
      }
    };
    drawDish(138, 376, '#92400e', '#451a03', false);
    drawDish(768, 368, '#78350f', '#3b1506', false);
    drawDish(924, 356, '#eab308', '#ca8a04', true);

    // Delivery app badges strip (gofood / GrabFood / ShopeeFood)
    ctx.textAlign = 'center';
    for (const [bx, label, col] of [
      [320, 'gofood', '#dc2626'],
      [446, 'ShopeeFood', '#ea580c'],
      [576, 'GrabFood', '#16a34a'],
    ] as const) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx - 54, 404, 108, 48);
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.strokeRect(bx - 54, 404, 108, 48);
      ctx.fillStyle = col;
      ctx.font = '900 17px system-ui, sans-serif';
      ctx.fillText(label, bx, 434);
    }

    // Subtle road dust/splash grime along bottom hem
    const hemDirt = ctx.createLinearGradient(0, 512, 0, 448);
    hemDirt.addColorStop(0, 'rgba(54, 42, 32, 0.34)');
    hemDirt.addColorStop(1, 'rgba(54, 42, 32, 0)');
    ctx.fillStyle = hemDirt;
    ctx.fillRect(0, 448, 1024, 64);

    return trackTex(configureTex(canvas, 1, 1, false));
  })();
  const cakFrontBannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cakFrontBannerTex ?? undefined,
      roughness: 0.64,
      side: THREE.DoubleSide,
    })
  );

  // Dedicated LEFT (-Z) cheek wrap-around banner texture (Photo 2 left yellow-green curve!)
  const cakSideBannerTex = (() => {
    const res = makeCanvas(512, 512);
    if (!res) return null;
    const { canvas, ctx } = res;
    const bg = ctx.createLinearGradient(0, 0, 512, 0);
    bg.addColorStop(0, '#c8d438');
    bg.addColorStop(1, '#dce052');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#2f854a';
    ctx.fillRect(0, 0, 512, 14);
    ctx.fillStyle = '#e86f4c';
    ctx.fillRect(0, 432, 512, 66);
    ctx.fillStyle = '#2f854a';
    ctx.fillRect(0, 496, 512, 16);

    ctx.textAlign = 'center';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText('SATE SOTO', 256, 98);
    ctx.fillStyle = '#c81e1e';
    ctx.fillText('SATE SOTO', 256, 98);

    ctx.fillStyle = '#18181b';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillText('SATE AYAM +', 256, 178);
    ctx.fillText('ASIN PEDAS', 256, 222);
    ctx.fillText('SATE SAPI', 256, 272);

    // Two angled satay plate photos on left cheek
    for (const [px, py] of [
      [146, 368],
      [362, 386],
    ] as const) {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(px, py, 74, 46, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.ellipse(px, py, 56, 32, 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    return trackTex(configureTex(canvas, 1, 1, false));
  })();
  const cakSideBannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cakSideBannerTex ?? undefined,
      roughness: 0.64,
      side: THREE.DoubleSide,
    })
  );

  // Wooden lower cabinet + recessed crisp white plywood panels (Photo 3 right end!)
  addBox(cakMammatGroup, 0.82, 0.6, 1.78, 0.04, 0.64, 0, cakWoodMat, undefined, true);
  addBox(cakMammatGroup, 0.85, 0.44, 1.62, 0.04, 0.64, 0, whiteMat);
  addBox(cakMammatGroup, 0.66, 0.44, 1.81, 0.04, 0.64, 0, whiteMat);

  // Open-frame wooden upper glass showcase (y = 0.94..1.62) visible from right (+Z) grill side & sidewalk (+X)
  for (const [px, pz, ph] of [
    [-0.36, -0.88, 1.72],
    [-0.36, 0.88, 1.72],
    [0.44, -0.88, 2.04],
    [0.44, 0.88, 2.04],
  ] as const) {
    addBox(cakMammatGroup, 0.05, ph, 0.05, px, ph * 0.5 + 0.34, pz, cakWoodMat);
  }
  addBox(cakMammatGroup, 0.045, 0.68, 0.045, -0.36, 1.28, 0, cakWoodMat);
  addBox(cakMammatGroup, 0.82, 0.05, 1.78, 0.04, 1.62, 0, cakWoodMat);
  // Clear glass panels on +Z (grill side), +X (serving side), and -X (behind banner)
  const cakRightGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.76, 0.64)), gerobakClearGlassMat);
  cakRightGlass.position.set(0.04, 1.28, 0.885);
  const cakBackGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.72, 0.64)), gerobakClearGlassMat);
  cakBackGlass.position.set(0.435, 1.28, 0);
  cakBackGlass.rotation.y = Math.PI / 2;
  cakMammatGroup.add(cakRightGlass, cakBackGlass);

  // 3D interior showcase props visible through the clear glass (soto pot, bowls, bottles, raw satay tray)
  const sotoPot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.16, 0.3, 12)), gerobakStainlessMat);
  sotoPot.position.set(0.04, 1.11, -0.45);
  const sotoPotLid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 12)), gerobakStainlessMat);
  sotoPotLid.position.set(0.04, 1.27, -0.45);
  const cakBowlStack = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.08, 0.18, 10)), whiteMat);
  cakBowlStack.position.set(0.02, 1.05, 0.05);
  const cakKecap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 0.22, 8)), gerobakAmberBottleMat);
  cakKecap.position.set(0.06, 1.07, 0.36);
  const cakSambal = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8)), gerobakRedCapMat);
  cakSambal.position.set(-0.08, 1.03, 0.56);
  cakMammatGroup.add(sotoPot, sotoPotLid, cakBowlStack, cakKecap, cakSambal);
  addBox(cakMammatGroup, 0.36, 0.05, 0.32, 0.04, 0.98, 0.64, gerobakStainlessMat);

  // Wrap-around FRONT (-X) & LEFT/North cheek (-Z) "SATE SOTO AYAM S SURAMADU CAK MAMMAT" vinyl spanduk
  const cakFrontBanner = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.92, 1.04)), cakFrontBannerMat);
  cakFrontBanner.position.set(-0.4, 1.18, 0);
  cakFrontBanner.rotation.y = -Math.PI / 2;
  cakMammatGroup.add(cakFrontBanner);
  const cakSideBanner = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.86, 1.04)), cakSideBannerMat);
  cakSideBanner.position.set(0.04, 1.18, -0.92);
  cakSideBanner.rotation.y = Math.PI;
  cakMammatGroup.add(cakSideBanner);

  // Wooden ridge battens + Two-tone weathered Blue (front) & Extended Silver (rear sidewalk) tarp canopy (Photos 2 & 3!)
  const cakFrontTarpGrp = new THREE.Group();
  cakFrontTarpGrp.position.set(-0.18, 1.88, 0.06);
  cakFrontTarpGrp.rotation.z = 0.24;
  addBox(cakFrontTarpGrp, 1.16, 0.03, 0.04, 0, -0.025, -0.88, cakWoodMat);
  addBox(cakFrontTarpGrp, 1.16, 0.03, 0.04, 0, -0.025, 0.88, cakWoodMat);
  const cakFrontTarp = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.2, 2.38)), cakBlueTarpMat);
  cakFrontTarp.rotation.x = -Math.PI / 2;
  cakFrontTarpGrp.add(cakFrontTarp);
  cakMammatGroup.add(cakFrontTarpGrp);

  const cakBackTarpGrp = new THREE.Group();
  cakBackTarpGrp.position.set(1.16, 2.24, 0.06);
  cakBackTarpGrp.rotation.z = 0.26;
  const cakBackTarp = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.78, 2.38)), cakSilverTarpMat);
  cakBackTarp.rotation.x = -Math.PI / 2;
  cakBackTarpGrp.add(cakBackTarp);
  cakMammatGroup.add(cakBackTarpGrp);

  // 2 thin twine guy-ropes tying rear silver tarp corners back toward fence (Photo 3!)
  const ropeGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 1.25, 4));
  for (const rz of [-1.05, 1.15]) {
    const rope = new THREE.Mesh(ropeGeo, silverPoleMat);
    rope.position.set(2.38, 2.34, rz);
    rope.rotation.z = Math.PI / 2 - 0.22;
    cakMammatGroup.add(rope);
  }

  // Spoked bicycle wheels on RIGHT (+Z = +0.42) + 2 terracotta brick wheel-chocks ("ganjal bata") + caster + 2 blue buckets
  addSpokedCartWheel(cakMammatGroup, -0.4, 0.35, 0.42, 0.35);
  addSpokedCartWheel(cakMammatGroup, 0.48, 0.35, 0.42, 0.35);
  addBox(cakMammatGroup, 0.14, 0.075, 0.095, -0.4, 0.038, 0.16, gerobakBrickMat);
  addBox(cakMammatGroup, 0.14, 0.075, 0.095, -0.4, 0.038, 0.68, gerobakBrickMat);
  addCasterWheel(cakMammatGroup, -0.34, 0.082, -0.68);
  // 2 blue plastic buckets tucked underneath lower frame (Photo 2!)
  const bucketGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.11, 0.26, 10));
  for (const bz of [-0.15, 0.16]) {
    const bkt = new THREE.Mesh(bucketGeo, cakBucketBlueMat);
    bkt.position.set(-0.05, 0.13, bz);
    cakMammatGroup.add(bkt);
  }
  // Green wooden stool tucked under LEFT (-Z) end (Photo 2)
  addPlasticStool(cakMammatGroup, -0.18, 0, -1.04, cakGreenStoolMat);

  // Ultra-detailed charcoal satay grill stand ("panggangan sate") + dark-green electric desk fan + hanging kresek on RIGHT (+Z = +1.08, Photo 3!)
  const grillGrp = new THREE.Group();
  grillGrp.position.set(0.02, 0, 1.18);
  // Slender dark-iron wire-frame stand (4 thin vertical legs + 2 lower wire rack shelves)
  for (const [gx, gz] of [
    [-0.17, -0.3],
    [0.17, -0.3],
    [-0.17, 0.3],
    [0.17, 0.3],
  ] as const) {
    addBox(grillGrp, 0.015, 0.78, 0.015, gx, 0.39, gz, gerobakIronRodMat);
  }
  for (const sy of [0.22, 0.44]) {
    addBox(grillGrp, 0.34, 0.012, 0.012, 0, sy, -0.3, gerobakIronRodMat);
    addBox(grillGrp, 0.34, 0.012, 0.012, 0, sy, 0.3, gerobakIronRodMat);
    addBox(grillGrp, 0.012, 0.012, 0.6, -0.17, sy, 0, gerobakIronRodMat);
    addBox(grillGrp, 0.012, 0.012, 0.6, 0.17, sy, 0, gerobakIronRodMat);
  }
  // Narrow galvanized steel charcoal trough + dark charcoal bed + glowing ember chunks + 8 satay skewers
  addBox(grillGrp, 0.22, 0.1, 0.72, 0, 0.8, 0, gerobakStainlessMat);
  addBox(grillGrp, 0.18, 0.04, 0.66, 0, 0.85, 0, gerobakCharcoalMat);
  for (const ez of [-0.22, -0.06, 0.08, 0.24]) {
    addBox(grillGrp, 0.07, 0.03, 0.07, (ez * 0.2) % 0.04, 0.87, ez, gerobakEmberMat);
  }
  for (let sk = 0; sk < 8; sk += 1) {
    const sz = -0.26 + sk * 0.074;
    addBox(grillGrp, 0.24, 0.012, 0.014, 0, 0.895, sz, cakWoodMat);
  }
  // Iconic dark-green round electric desk fan ("kipas angin") clamped on front-left corner of grill (Photo 3!)
  const fanGrp = new THREE.Group();
  fanGrp.position.set(-0.15, 0.96, -0.24);
  fanGrp.rotation.y = 0.42;
  const fanCage = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.105, 0.012, 6, 16)), gerobakFanGreenMat);
  const fanHub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.052, 0.09, 10)), gerobakFanGreenMat);
  fanHub.rotation.x = Math.PI / 2;
  fanHub.position.z = -0.045;
  addBox(fanGrp, 0.022, 0.14, 0.022, 0, -0.12, -0.02, gerobakIronRodMat);
  fanGrp.add(fanCage, fanHub);
  grillGrp.add(fanGrp);
  // Translucent white plastic grocery bag ("kresek") hanging under grill shelf (Photo 3!)
  const kresek = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.11, 0.24, 6)), gerobakKresekMat);
  kresek.rotation.x = Math.PI;
  kresek.position.set(0.06, 0.34, -0.06);
  grillGrp.add(kresek);
  cakMammatGroup.add(grillGrp);

  // 2 iconic teal molded plastic customer stools ("bangku bakso hijau tosca") under the rear silver tarp (Photo 3!)
  addPlasticStool(cakMammatGroup, 1.15, 0, 0.72, cakTealStoolMat);
  addPlasticStool(cakMammatGroup, 1.58, 0, 1.28, cakTealStoolMat);

  eastBuildings.add(cakMammatGroup);

  // --- GEROBAK 2: HOKIEE BASO TAHU IKAN BATAGOR (x = -31.15, z = -24.1) ---
  // Left/Right orientation verified for viewer facing East (+X) from street: -Z = LEFT, +Z = RIGHT!
  const hokieeGroup = new THREE.Group();
  hokieeGroup.name = 'DipatiUkurGerobakHokieeBatagor';
  hokieeGroup.position.set(-31.15 + DIPATI_UKUR_SHIFT_X, SW_Y, -24.1);

  const hokieeWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7d4e34, roughness: 0.78 }));
  const hokieeZincTex = createWeatheredZincPanelTexture();
  const hokieeZincMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hokieeZincTex ?? undefined,
      roughness: 0.34,
      metalness: 0.56,
    })
  );
  const hokieeBatagorLightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeedcb8, roughness: 0.86 }));
  const hokieeBatagorGoldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdfc492, roughness: 0.84 }));
  const hokieeStrawMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.94 }));

  // Alpha-transparent hand-painted glass lettering "HOKIEE / BASO TAHU / IKAN / BATAGOR" so 3D dandang & bottles show through!
  const hokieeFrontGlassTex = (() => {
    const res = makeCanvas(512, 384);
    if (!res) return null;
    const { canvas, ctx } = res;
    ctx.clearRect(0, 0, 512, 384);
    // Subtle translucent glass tint + reflection streak
    ctx.fillStyle = 'rgba(215, 228, 238, 0.16)';
    ctx.fillRect(0, 0, 512, 384);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(95, 0);
    ctx.lineTo(35, 384);
    ctx.lineTo(0, 384);
    ctx.closePath();
    ctx.fill();

    // Small white shield sticker in top-right corner (Photo 1)
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(450, 24, 34, 42);
    ctx.fillStyle = '#334155';
    ctx.fillRect(456, 32, 22, 16);

    // Bold slightly-irregular hand-painted red-with-white-outline glass lettering
    ctx.textAlign = 'center';
    const drawHandPainted = (txt: string, x: number, y: number, sz: number, tilt: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);
      ctx.font = `900 ${sz}px system-ui, sans-serif`;
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#f8fafc';
      ctx.strokeText(txt, 0, 0);
      ctx.fillStyle = '#dc2626';
      ctx.fillText(txt, 0, 0);
      ctx.restore();
    };
    drawHandPainted('HOKIEE', 238, 92, 86, 0.03);
    drawHandPainted('BASO TAHU', 254, 178, 76, 0.02);
    drawHandPainted('IKAN', 256, 254, 70, -0.02);
    drawHandPainted('BATAGOR', 252, 342, 78, 0.02);
    return trackTex(configureTex(canvas, 1, 1, false));
  })();
  const hokieeFrontGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hokieeFrontGlassTex ?? undefined,
      transparent: true,
      roughness: 0.12,
      metalness: 0.14,
      side: THREE.DoubleSide,
    })
  );

  // Alpha-transparent RIGHT (+Z) end glass with orange-red "BASO TAHU IKAN BATAGOR"
  const hokieeEndGlassTex = (() => {
    const res = makeCanvas(384, 384);
    if (!res) return null;
    const { canvas, ctx } = res;
    ctx.clearRect(0, 0, 384, 384);
    ctx.fillStyle = 'rgba(215, 228, 238, 0.16)';
    ctx.fillRect(0, 0, 384, 384);
    ctx.textAlign = 'center';
    for (const [txt, y, sz] of [
      ['BASO TAHU', 112, 54],
      ['IKAN', 202, 56],
      ['BATAGOR', 298, 60],
    ] as const) {
      ctx.font = `900 ${sz}px system-ui, sans-serif`;
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#fef3c7';
      ctx.strokeText(txt, 192, y);
      ctx.fillStyle = '#ea580c';
      ctx.fillText(txt, 192, y);
    }
    return trackTex(configureTex(canvas, 1, 1, false));
  })();
  const hokieeEndGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hokieeEndGlassTex ?? undefined,
      transparent: true,
      roughness: 0.12,
      metalness: 0.14,
      side: THREE.DoubleSide,
    })
  );

  // Photo-exact white recycled event banner ("spanduk bekas KajianSFB / Masjid Agung Al Ukhuwwah") roof tarp (Photo 1!)
  const hokieeRecycledTarpTex = (() => {
    const res = makeCanvas(512, 512);
    if (!res) return null;
    const { canvas, ctx } = res;
    const rng = createRng(6341);
    ctx.fillStyle = '#e7eaee';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle fold creases & grime flecks
    for (let i = 0; i < 18; i += 1) {
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(90,98,108,0.14)' : 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, rng() * 512);
      ctx.lineTo(512, rng() * 512);
      ctx.stroke();
    }
    // Colorful small sponsor logos along the left strip (Photo 1)
    const logoCols = ['#1d4ed8', '#15803d', '#0f766e', '#7e22ce', '#dc2626', '#0284c7'];
    for (let l = 0; l < 6; l += 1) {
      ctx.fillStyle = logoCols[l % logoCols.length];
      ctx.beginPath();
      ctx.arc(82 + (l % 2) * 58, 66 + l * 72, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(72 + (l % 2) * 58, 60 + l * 72, 20, 10);
    }
    // Upside-down / sideways dark teal-green Indonesian event text on right half (Photo 1!)
    ctx.save();
    ctx.translate(330, 260);
    ctx.rotate(Math.PI * 0.48);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1b5e3a';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText('Pendaftaran: bit.ly/KajianSFB', 0, -68);
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText('Masjid Agung Al Ukhuwwah Bandung', 0, -18);
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText('Jl. Wastukencana No. 27, Babakan Ciamis', 0, 20);
    ctx.fillText('Sabtu • 09.00 - 11.30 WIB', 0, 58);
    ctx.restore();
    return trackTex(configureTex(canvas, 1, 1, false));
  })();
  const hokieeTarpMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hokieeRecycledTarpTex ?? undefined,
      roughness: 0.62,
      side: THREE.DoubleSide,
    })
  );

  // Lower wooden cabinet frame + 3 brushed galvanized zinc ("seng") panels on front (-X) & ends
  addBox(hokieeGroup, 0.8, 0.68, 1.78, 0.04, 0.68, 0, hokieeWoodMat, undefined, true);
  for (const pz of [-0.56, 0.0, 0.56]) {
    addBox(hokieeGroup, 0.035, 0.56, 0.48, -0.355, 0.68, pz, hokieeZincMat);
  }
  addBox(hokieeGroup, 0.62, 0.56, 0.035, 0.04, 0.68, 0.885, hokieeZincMat);
  addBox(hokieeGroup, 0.62, 0.56, 0.035, 0.04, 0.68, -0.885, hokieeZincMat);
  // Wooden push-handle bars projecting from LEFT (-Z = -0.94) end (Photo 1!)
  for (const hx of [-0.26, 0.34]) {
    addBox(hokieeGroup, 0.04, 0.04, 0.28, hx, 0.92, -1.0, hokieeWoodMat);
  }
  addBox(hokieeGroup, 0.64, 0.04, 0.04, 0.04, 0.92, -1.12, hokieeWoodMat);

  // True open-frame 2-bay upper glass showcase ("etalase", y = 1.02..1.72)
  addBox(hokieeGroup, 0.78, 0.05, 1.76, 0.04, 1.03, 0, hokieeWoodMat);
  addBox(hokieeGroup, 0.78, 0.055, 1.76, 0.04, 1.71, 0, hokieeWoodMat);
  // 4 corner posts + center vertical mullion dividing LEFT (-Z) & RIGHT (+Z) bays
  for (const px of [-0.34, 0.42]) {
    for (const pz of [-0.86, 0.86]) {
      addBox(hokieeGroup, 0.048, 0.7, 0.048, px, 1.37, pz, hokieeWoodMat);
    }
  }
  addBox(hokieeGroup, 0.048, 0.7, 0.048, -0.34, 1.37, 0.0, hokieeWoodMat);
  // Back solid lower-half wood rail on sidewalk (+X) side
  addBox(hokieeGroup, 0.04, 0.24, 1.72, 0.42, 1.15, 0, hokieeWoodMat);

  // LEFT Bay (-Z, z = -0.82..-0.02): 2 white styrofoam boxes brimming with crispy flower-shaped batagor/siomay + clear glass + 2 stickers (Photo 1!)
  for (const boxZ of [-0.62, -0.24]) {
    addBox(hokieeGroup, 0.38, 0.26, 0.35, -0.02, 1.18, boxZ, whiteMat);
  }
  const batagorGeo = trackGeo(new THREE.IcosahedronGeometry(0.052, 0));
  const batRng = createRng(6355);
  for (let bi = 0; bi < 24; bi += 1) {
    const boxCenterZ = bi < 12 ? -0.62 : -0.24;
    const bx = -0.16 + batRng() * 0.28;
    const by = 1.33 + batRng() * 0.18;
    const bz = boxCenterZ + (batRng() - 0.5) * 0.3;
    const piece = new THREE.Mesh(batagorGeo, bi % 2 === 0 ? hokieeBatagorLightMat : hokieeBatagorGoldMat);
    piece.position.set(bx, by, bz);
    piece.rotation.set(batRng() * 3, batRng() * 3, batRng() * 3);
    piece.scale.set(0.85 + batRng() * 0.45, 0.75 + batRng() * 0.45, 0.85 + batRng() * 0.45);
    hokieeGroup.add(piece);
  }
  const hokieeLeftGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.8, 0.64)), gerobakClearGlassMat);
  hokieeLeftGlass.position.set(-0.365, 1.37, -0.43);
  hokieeLeftGlass.rotation.y = -Math.PI / 2;
  hokieeGroup.add(hokieeLeftGlass);
  // 2 small white halal/brand sticker decals along top of LEFT glass bay (Photo 1)
  for (const sz of [-0.68, -0.26]) {
    addBox(hokieeGroup, 0.008, 0.055, 0.16, -0.37, 1.62, sz, whiteMat);
  }

  // RIGHT Bay (+Z, z = +0.02..+0.82): 3D stainless dandang steamer + kecap bottle + sambal jar + alpha hand-painted glass (Photo 1!)
  const dandangBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.17, 0.16, 0.34, 14)), gerobakStainlessMat);
  dandangBody.position.set(0.04, 1.22, 0.58);
  const dandangLid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.035, 14)), gerobakStainlessMat);
  dandangLid.position.set(0.04, 1.4, 0.58);
  const kecapBottle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.038, 0.26, 8)), gerobakAmberBottleMat);
  kecapBottle.position.set(-0.08, 1.18, 0.26);
  const sambalJar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.058, 0.055, 0.15, 10)), whiteMat);
  sambalJar.position.set(-0.12, 1.13, 0.14);
  const sambalCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.035, 10)), gerobakRedCapMat);
  sambalCap.position.set(-0.12, 1.22, 0.14);
  const hokieePlates = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.095, 0.08, 0.1, 10)), whiteMat);
  hokieePlates.position.set(0.14, 1.1, 0.24);
  hokieeGroup.add(dandangBody, dandangLid, kecapBottle, sambalJar, sambalCap, hokieePlates);

  const hokieeSignFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.8, 0.64)), hokieeFrontGlassMat);
  hokieeSignFace.position.set(-0.365, 1.37, 0.43);
  hokieeSignFace.rotation.y = -Math.PI / 2;
  hokieeGroup.add(hokieeSignFace);

  // RIGHT (+Z) end glass facing South with orange-red lettering + small white QRIS sticker on frame post (Photo 1!)
  const hokieeEndFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.72, 0.64)), hokieeEndGlassMat);
  hokieeEndFace.position.set(0.04, 1.37, 0.885);
  hokieeGroup.add(hokieeEndFace);
  addBox(hokieeGroup, 0.08, 0.12, 0.012, 0.36, 1.46, 0.892, whiteMat);

  // Sloped white recycled event-banner roof pitched DOWN toward Jl. Dipati Ukur (-X) on slim wood rafters (Photo 1!)
  const hokieeRoofGrp = new THREE.Group();
  hokieeRoofGrp.position.set(0.08, 1.94, 0);
  hokieeRoofGrp.rotation.z = 0.26;
  for (const rz of [-0.84, 0.0, 0.84]) {
    addBox(hokieeRoofGrp, 1.56, 0.035, 0.04, 0, -0.025, rz, hokieeWoodMat);
  }
  const hokieeRoof = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.72, 2.22)), hokieeTarpMat);
  hokieeRoof.rotation.x = -Math.PI / 2;
  hokieeRoofGrp.add(hokieeRoof);
  // Slight drooping front overhang lip
  const hokieeLip = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.14, 2.22)), hokieeTarpMat);
  hokieeLip.position.set(-0.88, -0.05, 0);
  hokieeLip.rotation.y = -Math.PI / 2;
  hokieeLip.rotation.z = 0.2;
  hokieeRoofGrp.add(hokieeLip);
  hokieeGroup.add(hokieeRoofGrp);

  // Wheels matching Photo 1: large 10-spoke bicycle wheels on RIGHT-center (+Z = +0.26), 2 small rubber casters on LEFT-front (-Z = -0.64)
  addSpokedCartWheel(hokieeGroup, -0.39, 0.35, 0.26, 0.35);
  addSpokedCartWheel(hokieeGroup, 0.46, 0.35, 0.26, 0.35);
  addCasterWheel(hokieeGroup, -0.32, 0.082, -0.64);
  addCasterWheel(hokieeGroup, 0.28, 0.082, -0.64);

  // Traditional broom ("sapu ijuk / sapu lidi") with splayed straw bristles leaning against LEFT-rear corner (Photo 1!)
  const broomGrp = new THREE.Group();
  broomGrp.position.set(0.28, 0.0, -0.96);
  broomGrp.rotation.set(0.22, 0.15, -0.14);
  const broomStick = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.96, 6)), hokieeWoodMat);
  broomStick.position.y = 0.72;
  const broomCollar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.032, 0.08, 8)), darkSlateMat);
  broomCollar.position.y = 0.28;
  const broomFan = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.14, 0.28, 8)), hokieeStrawMat);
  broomFan.scale.set(1.0, 1.0, 0.38);
  broomFan.position.y = 0.14;
  broomGrp.add(broomStick, broomCollar, broomFan);
  hokieeGroup.add(broomGrp);

  // White-rimmed blue water bucket tucked on sidewalk side
  const bucketBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.15, 0.12, 0.28, 12)), cakBucketBlueMat);
  bucketBody.position.set(0.58, 0.14, 0.96);
  const bucketRim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.155, 0.05, 12)), whiteMat);
  bucketRim.position.set(0.58, 0.27, 0.96);
  hokieeGroup.add(bucketBody, bucketRim);

  eastBuildings.add(hokieeGroup);

  // =========================================================================
  // 1:1 PHOTO-EXACT ELECTRIC COFFEE TRIKE ("LET'S VIBE WITH THE BREW. Rp 8.000")
  // Parked at the East curb directly in front of Forklik's yellow sign & South tree planter (x = -32.55, z = -74.0)
  // =========================================================================
  const forklikCoffeeTrike = new THREE.Group();
  forklikCoffeeTrike.name = 'DipatiUkurForklikCoffeeTrike';
  forklikCoffeeTrike.position.set(-32.55 + DIPATI_UKUR_SHIFT_X, Y, -74.0);

  const trikeMatteBlackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.72, metalness: 0.35 })
  );
  const trikeLeatherBrownMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8c4c27, roughness: 0.58, metalness: 0.06 })
  );
  const trikeWhitePvcMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.38, metalness: 0.05 })
  );
  const trikeCoolerBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x53b6e3, roughness: 0.34, metalness: 0.08 })
  );
  const trikeHoseGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.55 })
  );
  const trikeTailRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.4,
      roughness: 0.35,
    })
  );
  const trikeBucketPurpleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6d28d9, roughness: 0.55 })
  );

  // Photo-exact "LET'S VIBE WITH THE BREW. Rp 8.000" sky-blue insulated cooler side graphics (512x384)
  const letsVibeBrewTex = (() => {
    const res = makeCanvas(512, 384);
    if (!res) return null;
    const { canvas, ctx } = res;

    // Sky-blue cyan gradient with subtle warm glow behind the splashing coffee cup
    const bg = ctx.createLinearGradient(0, 0, 512, 384);
    bg.addColorStop(0, '#4cb3e0');
    bg.addColorStop(0.55, '#68c5eb');
    bg.addColorStop(1, '#4caee0');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 384);

    const glow = ctx.createRadialGradient(195, 200, 12, 195, 200, 145);
    glow.addColorStop(0, 'rgba(255, 240, 185, 0.55)');
    glow.addColorStop(1, 'rgba(255, 240, 185, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(40, 55, 310, 290);

    // Sweeping warm orange-terracotta liquid wave along bottom + clean white lower skirt band
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(0, 318);
    ctx.quadraticCurveTo(180, 282, 330, 318);
    ctx.quadraticCurveTo(435, 342, 512, 295);
    ctx.lineTo(512, 384);
    ctx.lineTo(0, 384);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(0, 348);
    ctx.quadraticCurveTo(240, 362, 512, 330);
    ctx.lineTo(512, 384);
    ctx.lineTo(0, 384);
    ctx.closePath();
    ctx.fill();

    // Top-left small white brand swirl emblem & "kopi keliling"
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('kopi keliling', 28, 86);
    ctx.beginPath();
    ctx.arc(46, 56, 13, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Center-left splashing iced milk coffee cup illustration
    ctx.fillStyle = '#7c2d12';
    ctx.beginPath();
    ctx.moveTo(154, 178);
    ctx.lineTo(234, 178);
    ctx.lineTo(222, 306);
    ctx.lineTo(166, 306);
    ctx.closePath();
    ctx.fill();
    // Caramel milk swirl inside cup
    const cupGrad = ctx.createLinearGradient(0, 180, 0, 304);
    cupGrad.addColorStop(0, '#c2783a');
    cupGrad.addColorStop(0.45, '#e7c49a');
    cupGrad.addColorStop(1, '#5c260f');
    ctx.fillStyle = cupGrad;
    ctx.beginPath();
    ctx.moveTo(158, 184);
    ctx.lineTo(230, 184);
    ctx.lineTo(220, 300);
    ctx.lineTo(168, 300);
    ctx.closePath();
    ctx.fill();
    // Dynamic coffee splash arcs erupting from cup top
    ctx.strokeStyle = '#8a3c12';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(164, 182);
    ctx.quadraticCurveTo(144, 136, 118, 126);
    ctx.moveTo(224, 182);
    ctx.quadraticCurveTo(246, 128, 266, 108);
    ctx.moveTo(194, 176);
    ctx.quadraticCurveTo(204, 122, 232, 134);
    ctx.stroke();
    // Cup rim highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(194, 180, 41, 7, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Center-right organic bright orange splash blob containing "LET'S / VIBE WITH / THE BREW."
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.ellipse(374, 178, 86, 62, -0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(308, 140, 26, 0, Math.PI * 2);
    ctx.arc(434, 152, 22, 0, Math.PI * 2);
    ctx.arc(420, 212, 24, 0, Math.PI * 2);
    ctx.fill();
    // Small orange droplet specks
    for (const [dx, dy, dr] of [
      [284, 116, 6],
      [452, 118, 7],
      [458, 186, 5],
      [338, 106, 5],
    ] as const) {
      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 38px system-ui, sans-serif';
    ctx.fillText("LET'S", 374, 154);
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText('VIBE WITH', 374, 184);
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillText('THE BREW.', 374, 212);

    // Crisp bold white price "Rp 8.000" right below the orange blob
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(20, 45, 70, 0.35)';
    ctx.strokeText('Rp 8.000', 376, 276);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Rp 8.000', 376, 276);

    return trackTex(configureTex(canvas, 1, 1, false));
  })();
  const trikeCoolerSideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: letsVibeBrewTex ?? undefined,
      roughness: 0.36,
      metalness: 0.06,
    })
  );

  // LEFT / REAR (-Z): Black electric scooter rear half (rear wheel, fender, twin shocks, battery deck, 2 brown leather seats, handlebars, white PVC mast)
  const rearWheel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.11, 16)), gerobakTireMat);
  rearWheel.rotation.z = Math.PI / 2;
  rearWheel.position.set(0, 0.21, -0.88);
  const rearHub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.12, 12)), trikeMatteBlackMat);
  rearHub.rotation.z = Math.PI / 2;
  rearHub.position.set(0, 0.21, -0.88);
  forklikCoffeeTrike.add(rearWheel, rearHub);
  const rearFender = addBox(forklikCoffeeTrike, 0.14, 0.04, 0.34, 0, 0.43, -0.92, trikeMatteBlackMat);
  rearFender.rotation.x = 0.28;
  // Twin rear coil shocks
  const shockGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 8));
  for (const sx of [-0.11, 0.11]) {
    const sh = new THREE.Mesh(shockGeo, silverPoleMat);
    sh.position.set(sx, 0.36, -0.84);
    sh.rotation.x = 0.18;
    forklikCoffeeTrike.add(sh);
  }
  // Curved black battery floorboard deck + side footrest pegs
  addBox(forklikCoffeeTrike, 0.38, 0.14, 0.56, 0, 0.27, -0.58, trikeMatteBlackMat, undefined, true);
  addBox(forklikCoffeeTrike, 0.12, 0.05, 0.14, -0.24, 0.22, -0.78, trikeMatteBlackMat);
  addBox(forklikCoffeeTrike, 0.12, 0.05, 0.14, 0.24, 0.22, -0.78, trikeMatteBlackMat);
  // Two stitched cognac-brown leather seats (tall rider saddle + lower pillion rear seat + red tail-light)
  const seatPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.024, 0.42, 8)), trikeMatteBlackMat);
  seatPost.position.set(0, 0.54, -0.68);
  forklikCoffeeTrike.add(seatPost);
  addBox(forklikCoffeeTrike, 0.28, 0.095, 0.26, 0, 0.76, -0.68, trikeLeatherBrownMat, undefined, true);
  addBox(forklikCoffeeTrike, 0.26, 0.06, 0.3, 0, 0.46, -0.94, trikeMatteBlackMat);
  addBox(forklikCoffeeTrike, 0.25, 0.075, 0.28, 0, 0.52, -0.94, trikeLeatherBrownMat, undefined, true);
  addBox(forklikCoffeeTrike, 0.22, 0.03, 0.03, 0, 0.45, -1.09, trikeTailRedMat);

  // Steering column, T-handlebars & tall vertical white PVC umbrella pipe mast (z = -0.44)
  const steerStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.024, 0.72, 8)), trikeMatteBlackMat);
  steerStem.position.set(0, 0.68, -0.44);
  steerStem.rotation.x = -0.14;
  forklikCoffeeTrike.add(steerStem);
  addBox(forklikCoffeeTrike, 0.58, 0.032, 0.032, 0, 1.02, -0.44, trikeMatteBlackMat);
  const pvcMast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 1.48, 10)), trikeWhitePvcMat);
  pvcMast.position.set(0.14, 0.94, -0.46);
  const pvcCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.04, 10)), hokieeBatagorLightMat);
  pvcCap.position.set(0.14, 1.69, -0.46);
  forklikCoffeeTrike.add(pvcMast, pvcCap);

  // RIGHT / FRONT (+Z): Heavy-duty matte-black tubular cargo chassis + 2 front cargo wheels + insulated sky-blue coffee chest cooler
  addBox(forklikCoffeeTrike, 0.84, 0.08, 1.32, 0, 0.34, 0.3, trikeMatteBlackMat, undefined, true);
  // Vertical black protective front cage hoop behind handlebars
  for (const hx of [-0.39, 0.39]) {
    addBox(forklikCoffeeTrike, 0.035, 0.74, 0.035, hx, 0.7, -0.34, trikeMatteBlackMat);
  }
  addBox(forklikCoffeeTrike, 0.82, 0.035, 0.035, 0, 1.05, -0.34, trikeMatteBlackMat);
  // Lower street-side black storage skirt box + front nose utility cup rack
  addBox(forklikCoffeeTrike, 0.22, 0.24, 0.42, -0.34, 0.32, 0.02, trikeMatteBlackMat);
  addBox(forklikCoffeeTrike, 0.68, 0.14, 0.26, 0, 0.46, 0.96, trikeMatteBlackMat);
  // 2 wide black front cargo wheels + matte-black curved fenders
  const frontWheelGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 0.11, 16));
  const frontHubGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 12));
  for (const fx of [-0.4, 0.4]) {
    const fw = new THREE.Mesh(frontWheelGeo, gerobakTireMat);
    fw.rotation.z = Math.PI / 2;
    fw.position.set(fx, 0.2, 0.46);
    const fh = new THREE.Mesh(frontHubGeo, trikeMatteBlackMat);
    fh.rotation.z = Math.PI / 2;
    fh.position.set(fx, 0.2, 0.46);
    forklikCoffeeTrike.add(fw, fh);
    addBox(forklikCoffeeTrike, 0.14, 0.04, 0.44, fx, 0.43, 0.46, trikeMatteBlackMat);
  }

  // Sky-blue insulated coffee chest cooler + printed "LET'S VIBE WITH THE BREW. Rp 8.000" graphics on both sides
  addBox(forklikCoffeeTrike, 0.76, 0.74, 1.16, 0, 0.78, 0.3, trikeCoolerBlueMat, undefined, true);
  const coolerStreetFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.14, 0.72)), trikeCoolerSideMat);
  coolerStreetFace.position.set(-0.386, 0.78, 0.3);
  coolerStreetFace.rotation.y = -Math.PI / 2;
  const coolerSidewalkFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.14, 0.72)), trikeCoolerSideMat);
  coolerSidewalkFace.position.set(0.386, 0.78, 0.3);
  coolerSidewalkFace.rotation.y = Math.PI / 2;
  forklikCoffeeTrike.add(coolerStreetFace, coolerSidewalkFace);

  // Crisp white dual-panel hinged top lid + 4 heavy-duty white latches + black nylon cinch strap + coiled white/green hose
  addBox(forklikCoffeeTrike, 0.8, 0.1, 1.2, 0, 1.19, 0.3, trikeWhitePvcMat, undefined, true);
  addBox(forklikCoffeeTrike, 0.81, 0.015, 0.015, 0, 1.245, 0.3, darkSlateMat);
  for (const lz of [-0.1, 0.18, 0.46, 0.74]) {
    addBox(forklikCoffeeTrike, 0.032, 0.14, 0.055, -0.4, 1.1, lz, trikeWhitePvcMat);
  }
  addBox(forklikCoffeeTrike, 0.82, 0.88, 0.025, 0, 0.8, -0.05, trikeMatteBlackMat);
  const hoseOuter = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.1, 0.022, 8, 16)), trikeWhitePvcMat);
  hoseOuter.rotation.y = Math.PI / 2;
  hoseOuter.position.set(-0.42, 0.56, -0.18);
  const hoseInner = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.072, 0.015, 6, 14)), trikeHoseGreenMat);
  hoseInner.rotation.y = Math.PI / 2;
  hoseInner.position.set(-0.425, 0.56, -0.18);
  forklikCoffeeTrike.add(hoseOuter, hoseInner);

  // Concrete-filled white/purple paint bucket weight ("ember cor pemberat") sitting right beside front nose (Photo 2!)
  const weightBucket = new THREE.Group();
  weightBucket.position.set(0.1, 0, 1.95);
  const wbBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.155, 0.135, 0.34, 12)), trikeWhitePvcMat);
  wbBody.position.y = 0.17;
  const wbStripe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.158, 0.155, 0.07, 12)), trikeBucketPurpleMat);
  wbStripe.position.y = 0.25;
  const wbConcrete = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.145, 1)), plainConcreteMat);
  wbConcrete.scale.set(1.0, 0.48, 1.0);
  wbConcrete.position.y = 0.35;
  weightBucket.add(wbBody, wbStripe, wbConcrete);
  forklikCoffeeTrike.add(weightBucket);

  eastBuildings.add(forklikCoffeeTrike);

  // Compact realistic side alley ("gang kecil") right beside Forklik / Notaris corner (narrowed to 4.8m: z = -63.8 .. -59.0):
  // torn-poster concrete gate pillar, graffiti wall, "Iga & Gepuk" sign, blue-tarp KUPAT TAHU cart, red parasol, white hatchback.
  const alleyGroup = new THREE.Group();
  alleyGroup.name = 'DipatiUkurForklikSideAlley';
  alleyGroup.position.x = DIPATI_UKUR_SHIFT_X;
  const alleyFloorTex = (() => {
    const res = makeCanvas(256, 256);
    if (!res) return null;
    const { canvas, ctx } = res;
    ctx.fillStyle = '#5b5d5c';
    ctx.fillRect(0, 0, 256, 256);
    const arng = createRng(7731);
    for (let i = 0; i < 900; i += 1) {
      ctx.fillStyle = arng() > 0.5 ? 'rgba(30,32,32,0.30)' : 'rgba(150,152,150,0.18)';
      ctx.fillRect(arng() * 256, arng() * 256, 2 + arng() * 5, 2 + arng() * 4);
    }
    ctx.strokeStyle = 'rgba(20,22,22,0.45)';
    ctx.lineWidth = 2;
    for (let c = 0; c < 6; c += 1) {
      ctx.beginPath();
      ctx.moveTo(arng() * 256, arng() * 256);
      ctx.lineTo(arng() * 256, arng() * 256);
      ctx.stroke();
    }
    return trackTex(configureTex(canvas, 3, 2, true));
  })();
  const alleyFloorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: alleyFloorTex ?? undefined, roughness: 0.94 })
  );
  const graffitiTex = (() => {
    const res = makeCanvas(512, 256);
    if (!res) return null;
    const { canvas, ctx } = res;
    ctx.fillStyle = '#b9b7ad';
    ctx.fillRect(0, 0, 512, 256);
    const grng = createRng(4419);
    for (let i = 0; i < 500; i += 1) {
      ctx.fillStyle = `rgba(90,86,76,${0.05 + grng() * 0.12})`;
      ctx.fillRect(grng() * 512, grng() * 256, 6 + grng() * 22, 3 + grng() * 10);
    }
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i += 1) {
      ctx.strokeStyle = i % 3 === 0 ? '#1f2937' : i % 3 === 1 ? '#e5e7eb' : '#4b5563';
      ctx.beginPath();
      let gx = 260 + grng() * 240;
      let gy = 20 + grng() * 200;
      ctx.moveTo(gx, gy);
      for (let s = 0; s < 6; s += 1) {
        gx += (grng() - 0.5) * 60;
        gy += (grng() - 0.5) * 46;
        ctx.lineTo(gx, gy);
      }
      ctx.stroke();
    }
    return trackTex(configureTex(canvas, 1, 1, true));
  })();
  const graffitiWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: graffitiTex ?? undefined, roughness: 0.9 })
  );
  const posterPillarTex = (() => {
    const res = makeCanvas(128, 256);
    if (!res) return null;
    const { canvas, ctx } = res;
    ctx.fillStyle = '#8f9290';
    ctx.fillRect(0, 0, 128, 256);
    const prng = createRng(3307);
    for (let i = 0; i < 16; i += 1) {
      const shade = 40 + Math.floor(prng() * 190);
      ctx.fillStyle = `rgb(${shade},${shade},${shade - 8})`;
      ctx.fillRect(prng() * 80, 20 + prng() * 190, 24 + prng() * 40, 18 + prng() * 40);
    }
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(34, 60, 54, 62);
    ctx.fillStyle = '#111827';
    ctx.fillRect(40, 70, 40, 5);
    ctx.fillRect(40, 82, 32, 4);
    return trackTex(configureTex(canvas, 1, 1, true));
  })();
  const posterPillarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: posterPillarTex ?? undefined, roughness: 0.92 })
  );
  const alleyPlainConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9a9d9b, roughness: 0.92 }));
  const alleyTarpBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d5fc4, roughness: 0.78, side: THREE.DoubleSide })
  );
  const alleyParasolRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9381e, roughness: 0.7, side: THREE.DoubleSide })
  );
  const alleyStoolGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.6 }));
  const alleyOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe8741c, roughness: 0.6 }));

  // Narrow cozy alley floor (4.8m wide: z = -63.8 .. -59.0) + striped Bandung sidewalk apron flush at the mouth
  addBox(alleyGroup, 15.8, 0.1, 4.8, -21.9, SW_Y - 0.05, -61.4, alleyFloorMat);
  addBox(alleyGroup, 2.3, 0.012, 4.8, -29.05, SW_Y + 0.006, -61.4, eastTerrazzoMat);

  // Left (North) torn-poster concrete gate pillar + low wall flush against Forklik South edge (z = -63.8)
  addBox(alleyGroup, 1.05, 2.75, 0.72, -28.9, SW_Y + 1.375, -63.48, posterPillarMat, undefined, true);
  addBox(alleyGroup, 1.18, 0.1, 0.84, -28.9, SW_Y + 2.8, -63.48, alleyPlainConcreteMat);
  addBox(alleyGroup, 13.8, 2.4, 0.24, -21.5, SW_Y + 1.2, -63.76, alleyPlainConcreteMat, undefined, true);
  // Small white-potted plant at pillar foot
  addBox(alleyGroup, 0.3, 0.28, 0.3, -28.3, SW_Y + 0.14, -62.95, whiteMat);
  const alleyPlantLeaves = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.58, 0.5)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x3f7d2a, roughness: 0.8, side: THREE.DoubleSide }))
  );
  alleyPlantLeaves.position.set(-28.3, SW_Y + 0.54, -62.95);
  alleyPlantLeaves.rotation.y = 0.6;
  alleyGroup.add(alleyPlantLeaves);

  // Right (South) graffiti wall flush against SPPG North edge (z = -59.05) + fat pillar + yellow "Iga & Gepuk" board
  addBox(alleyGroup, 0.88, 2.85, 0.72, -28.9, SW_Y + 1.425, -59.38, alleyPlainConcreteMat, undefined, true);
  addBox(alleyGroup, 14.0, 2.55, 0.24, -21.4, SW_Y + 1.275, -59.1, graffitiWallMat, undefined, true);
  const igaMat = makeSignMat('#facc15', '#7c2d12', 'Iga & Gepuk', 'BAKAR • GORENG', '#b91c1c', '#1f2937', 384, 192);
  addBox(alleyGroup, 0.08, 1.12, 1.12, -29.38, SW_Y + 2.95, -59.62, darkSlateMat);
  const igaFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.06, 1.06)), igaMat);
  igaFace.position.set(-29.43, SW_Y + 2.95, -59.62);
  igaFace.rotation.y = -Math.PI / 2;
  alleyGroup.add(igaFace);

  // Blue-tarp KUPAT TAHU wooden cart tucked snugly along South alley wall + orange-red stall behind it (1:1 photo layout!)
  const kupatCart = new THREE.Group();
  kupatCart.position.set(-25.2, SW_Y, -60.05);
  addBox(kupatCart, 1.55, 0.86, 0.86, 0, 0.54, 0, woodMat, undefined, true);
  addBox(kupatCart, 1.32, 0.66, 0.76, 0, 1.3, 0, glassShopMat);
  const kupatMat = makeSignMat('#e8741c', '#7c2d12', 'KUPAT TAHU', 'KHAS BANDUNG', '#ffffff', '#fde68a', 256, 128);
  const kupatFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.74, 0.48)), kupatMat);
  kupatFace.position.set(-0.79, 1.1, 0);
  kupatFace.rotation.y = -Math.PI / 2;
  kupatCart.add(kupatFace);
  for (const wx of [-0.48, 0.48]) {
    const wh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 12)), darkSlateMat);
    wh.rotation.x = Math.PI / 2;
    wh.position.set(wx, 0.24, -0.45);
    kupatCart.add(wh);
  }
  alleyGroup.add(kupatCart);
  // Slanted bright-blue corrugated tarp awning sheltering the Kupat Tahu cart along South half of alley
  const tarp = addBox(alleyGroup, 4.4, 0.05, 2.05, -24.8, SW_Y + 2.48, -60.22, alleyTarpBlueMat, undefined, true);
  tarp.rotation.x = -0.24;
  for (const [px, pz, ph] of [
    [-26.8, -59.35, 2.65],
    [-26.8, -61.15, 2.25],
    [-22.8, -59.35, 2.65],
    [-22.8, -61.15, 2.25],
  ] as const) {
    addBox(alleyGroup, 0.05, ph, 0.05, px, SW_Y + ph * 0.5, pz, darkSlateMat);
  }
  addBox(alleyGroup, 1.6, 1.85, 0.85, -21.2, SW_Y + 0.925, -59.82, alleyOrangeMat, undefined, true);
  addBox(alleyGroup, 1.15, 1.22, 0.06, -21.2, SW_Y + 0.98, -60.26, glassShopMat);
  addBox(alleyGroup, 0.36, 0.4, 0.36, -26.5, SW_Y + 0.2, -60.65, alleyStoolGreenMat);

  // Red parasol peeking above left/North side of the alley mouth (strictly within z = -63.8 .. -59.0!)
  addBox(alleyGroup, 0.06, 2.35, 0.06, -26.6, SW_Y + 1.175, -62.75, darkSlateMat);
  const parasol = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.05, 0.38, 12)), alleyParasolRedMat);
  parasol.position.set(-26.6, SW_Y + 2.48, -62.75);
  alleyGroup.add(parasol);

  // Closing rear wall so the compact alley reads as a short dead-end lane
  addBox(alleyGroup, 0.3, 3.0, 5.0, -14.2, SW_Y + 1.5, -61.4, alleyPlainConcreteMat, undefined, true);

  eastBuildings.add(alleyGroup);

  staticGroup.add(eastBuildings);

  // =========================================================================
  // 8. DENSE BANDUNG SHADE TREE CORRIDOR (BOTANICAL ALPHA-CUTOUT INSTANCEDMESH!)
  //    Matches the signature thick lush green line of Angsana/Mahoni trees running
  //    along the Kampus Dago side of Jl. Dipati Ukur + accent trees on UNIKOM side!
  // =========================================================================
  const streetFurnGroup = new THREE.Group();
  streetFurnGroup.name = 'DipatiUkurBandungStreetFurniture';
  streetFurnGroup.position.x = DIPATI_UKUR_SHIFT_X;

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.34, 1, 9));
  const branchGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.16, 1, 7));

  const mergedCardGeo = trackGeo(createCrossedBotanicalCardGeometry());

  const leafInstances: Array<{ matrix: THREE.Matrix4; colorHex: number }> = [];
  const dummyObj = new THREE.Object3D();

  const addRealisticBandungTree = (
    tx: number,
    tz: number,
    idx: number,
    large = false,
    clampEast = true
  ) => {
    const t = new THREE.Group();
    t.position.set(tx, SW_Y, tz);
    addBox(t, 1.14, 0.22, 1.14, 0, 0.11, 0, curbMat);
    addBox(t, 0.92, 0.2, 0.92, 0, 0.13, 0, soilMat);
    // Towering mature Bandung Angsana/Mahoni proportions (Photos 1-8: 6.0-7.2m trunk, 13-16m total height!)
    const th = (large ? 6.0 : 4.8) + (idx % 3) * 0.55;
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.scale.set(large ? 1.38 : 1.08, th, large ? 1.38 : 1.08);
    trunk.position.y = th * 0.5;
    trunk.castShadow = true;
    t.add(trunk);

    const branchCount = large ? 4 : 3;
    const branchRadial = large ? 0.62 : 0.48;
    const branchYOff = large ? 0.68 : 0.48;
    for (let b = 0; b < branchCount; b += 1) {
      const ang = (b / branchCount) * Math.PI * 2 + idx * 0.9;
      const br = new THREE.Mesh(branchGeo, trunkMat);
      br.scale.set(large ? 1.25 : 1.0, large ? 3.75 : 2.7, large ? 1.25 : 1.0);
      br.position.set(Math.cos(ang) * branchRadial, th + branchYOff, Math.sin(ang) * branchRadial);
      br.rotation.z = -Math.cos(ang) * 0.58;
      br.rotation.x = Math.sin(ang) * 0.58;
      t.add(br);
    }
    streetFurnGroup.add(t);

    const rng = createRng(9200 + idx * 71);
    const cardCount = large ? 29 : 17;
    const crownRadius = large ? 4.35 : 3.05;
    const crownY = SW_Y + th + (large ? 3.4 : 2.35);
    for (let c = 0; c < cardCount; c += 1) {
      const theta = rng() * Math.PI * 2;
      const r = Math.pow(rng(), 0.5) * crownRadius;
      const dy = (rng() - 0.5) * (large ? 4.8 : 2.6);
      // Arch lush canopies gracefully over Jl. Dipati Ukur (-X) while staying strictly West of Upper Car Lot (max.x <= -24.5!)
      const archBiasX = clampEast && large && tx > -32 ? -1.45 : 0;
      const rawLeafX = tx + archBiasX + Math.cos(theta) * r;
      const leafX = clampEast ? Math.min(rawLeafX, -26.85) : rawLeafX;
      dummyObj.position.set(
        leafX,
        crownY + dy,
        tz + Math.sin(theta) * r
      );
      dummyObj.rotation.set(
        (rng() - 0.5) * 0.55,
        rng() * Math.PI * 2,
        (rng() - 0.5) * 0.55
      );
      const sc = (large ? 2.0 : 1.75) + rng() * 1.0;
      dummyObj.scale.set(sc, sc * (0.88 + rng() * 0.25), sc);
      dummyObj.updateMatrix();

      const heightRatio = THREE.MathUtils.clamp((dy / 2.2 + 1) * 0.5, 0, 1);
      const colorHex =
        heightRatio > 0.66
          ? rng() > 0.45
            ? 0x98cc58
            : 0x7eb848
          : heightRatio > 0.34
            ? rng() > 0.5
              ? 0x629e3a
              : 0x4f842e
            : 0x356123;
      leafInstances.push({ matrix: dummyObj.matrix.clone(), colorHex });
    }
  };

  // Continuous lush green towering Angsana tree corridor tucked cleanly at East sidewalk edge
  // (South villa z = 58+KZ..85+KZ uses its own 2 photo-matched Staghorn-fern trees in KampusDagoSouthSideBuilder;
  //  1:1 aligned to Unikommart planters, Forklik planters -84.8 & -73.8, Circle K -90.56, Jackal -103.15, Jl. Raden Patah corners & 140m North Betuah corridor!)
  const eastCorridorTrees: number[] = [
    32.6, 15.8, 2.8, -11.5, -17.0, -22.4, -29.2, -46.4, -59.2, -73.8, -84.8, -90.56, -103.15,
    -113.4, -125.0, -143.6, -158, -175.8, -218, -268,
  ];
  eastCorridorTrees.forEach((tz, i) => addRealisticBandungTree(-30.25, tz, i, true));

  // Shaded Bandung Angsana tree tunnel lining both sidewalks of Jl. Raden Patah (aligned to center z = -119.2: North -125.2, South -113.2!)
  RADEN_PATAH_TREES.forEach(({ north, south }, i) => {
    addRealisticBandungTree(north, -125.2, 70 + i * 2, true, false);
    addRealisticBandungTree(south, -113.2, 71 + i * 2, true, false);
  });
  addRealisticBandungTree(22.5, -123.7, 86, false, false);
  addRealisticBandungTree(22.5, -114.7, 87, false, false);
  // Potted curbside botanical foliage clusters along South inner curb of Jl. Raden Patah (Photo 2 right!)
  const rpBushRng = createRng(8821);
  for (let bx = -20.0; bx <= -10.0; bx += 1.45) {
    for (let c = 0; c < 4; c += 1) {
      dummyObj.position.set(
        bx + (rpBushRng() - 0.5) * 0.55,
        SW_Y + 0.52 + rpBushRng() * 0.45,
        -113.45 + (rpBushRng() - 0.5) * 0.4
      );
      dummyObj.rotation.set((rpBushRng() - 0.5) * 0.4, rpBushRng() * Math.PI * 2, (rpBushRng() - 0.5) * 0.4);
      const sc = 0.62 + rpBushRng() * 0.34;
      dummyObj.scale.set(sc, sc * 0.85, sc);
      dummyObj.updateMatrix();
      leafInstances.push({
        matrix: dummyObj.matrix.clone(),
        colorHex: c % 2 === 0 ? 0x4f842e : 0x629e3a,
      });
    }
  }

  // Lighter shade trees tucked cleanly at West sidewalk edge (leaves opposite kiosks, Smart Building, Harald Barbershop, inDrive gantry & real 3D Warmindo Betuah [-231..-249] completely clear!)
  // (No generic trees at z = -253.5 / -268.0: the photo-matched Dokter Gigi -> Gadai row has its one real tree)
  const westSideTrees: number[] = [70, -172, -213.5, -221.5, -226.5];
  westSideTrees.forEach((tz, i) => addRealisticBandungTree(-46.65, tz, 40 + i, false));

  const canopyInst = new THREE.InstancedMesh(mergedCardGeo, botanicalLeafMat, leafInstances.length);
  canopyInst.name = 'BandungStreetBotanicalCanopies';
  canopyInst.position.x = DIPATI_UKUR_SHIFT_X;
  const tmpColor = new THREE.Color();
  const white = new THREE.Color();
  for (let i = 0; i < leafInstances.length; i += 1) {
    canopyInst.setMatrixAt(i, leafInstances[i].matrix);
    tmpColor.setHex(leafInstances[i].colorHex).lerp(white, 0.62);
    canopyInst.setColorAt(i, tmpColor);
  }
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  canopyInst.receiveShadow = true;
  dynamicGroup.add(canopyInst);

  // =========================================================================
  // 9. BANDUNG 8.8m GOOSENECK PJU STREETLAMPS, 9.0m UTILITY POLES & SIGNS
  // =========================================================================
  const poleCylGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.115, 8.6, 10));
  const addStreetLamp = (lx: number, lz: number, armDx: number) => {
    const pole = new THREE.Mesh(poleCylGeo, silverPoleMat);
    pole.position.set(lx, SW_Y + 4.3, lz);
    streetFurnGroup.add(pole);
    // Graceful curved gooseneck arm matching Bandung PJU lamps (Photos 2, 4, 8!)
    const armCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(lx, SW_Y + 8.55, lz),
      new THREE.Vector3(lx + armDx * 0.45, SW_Y + 9.05, lz),
      new THREE.Vector3(lx + armDx, SW_Y + 8.75, lz)
    );
    const armMesh = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(armCurve, 8, 0.048, 6, false)),
      silverPoleMat
    );
    streetFurnGroup.add(armMesh);
    addBox(streetFurnGroup, 0.64, 0.12, 0.3, lx + armDx, SW_Y + 8.72, lz, darkSlateMat);
    addBox(streetFurnGroup, 0.48, 0.05, 0.22, lx + armDx, SW_Y + 8.65, lz, lampGlowMat);
  };
  // Roadside PJU streetlamps line ONLY the opposite East sidewalk (x = -31.82); UNIKOM West sidewalk has no PJU streetlamps
  for (let lz = -130; lz <= 78; lz += 22) {
    if (lz >= 38 + KZ && lz <= 51 + KZ) continue;
    if (lz !== -2 && !(lz >= -124.5 && lz <= -114.0)) {
      const eastLampZ = lz === -130 ? -127.0 : lz === -20 ? -16.5 : lz;
      addStreetLamp(-31.82, eastLampZ, -2.35);
    }
  }
  addStreetLamp(-31.82, -113.5, -2.35);
  // North 140m Dipati Ukur extension streetlights (East sidewalk only; Rumah Makan Betuah doorway at -259.0 unobstructed)
  for (const nlz of [-152, -174, -192.5, -218, -244.6, -264]) {
    addStreetLamp(-31.82, nlz, -2.35);
  }

  // Overhead Bandung 9.0m concrete utility poles & multi-strand catenary wires + fiber-optic coils & ODP boxes
  const utilPoleGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.16, 9.0, 8));
  const fiberCoilGeo = trackGeo(new THREE.TorusGeometry(0.25, 0.025, 6, 14));
  const addCatenaryRun = (pts: Array<[number, number]>) => {
    for (let i = 0; i < pts.length; i += 1) {
      const [px, pz] = pts[i];
      // Replace generic concrete pole at Forklik South edge (z = -63.85), Harald-NSP gap (z = -137.15) & Four C's Cafe cluster (z = -201.8) with photo-exact clusters
      const isForklikCluster = Math.abs(px - -30.55) < 0.05 && Math.abs(pz - -63.85) < 0.05;
      const isHaraldNspCluster = Math.abs(px - -46.35) < 0.05 && Math.abs(pz - -137.15) < 0.05;
      const isFourCsCluster = Math.abs(px - -30.55) < 0.05 && Math.abs(pz - -201.8) < 0.05;
      if (!isForklikCluster && !isHaraldNspCluster && !isFourCsCluster) {
        const up = new THREE.Mesh(utilPoleGeo, plainConcreteMat);
        up.position.set(px, SW_Y + 4.5, pz);
        streetFurnGroup.add(up);
        addBox(streetFurnGroup, 1.05, 0.1, 0.1, px, SW_Y + 8.55, pz, darkSlateMat);
        addBox(streetFurnGroup, 0.8, 0.08, 0.08, px, SW_Y + 7.75, pz, darkSlateMat);
        // Iconic Bandung rolled fiber-optic cable coil & white Telkom/ISP ODP splitter box strapped to utility pole
        const coil = new THREE.Mesh(fiberCoilGeo, cableBlackMat);
        coil.position.set(px - 0.14, SW_Y + 5.75, pz + 0.08);
        coil.rotation.y = Math.PI / 2;
        streetFurnGroup.add(coil);
        addBox(streetFurnGroup, 0.2, 0.32, 0.16, px - 0.16, SW_Y + 4.15, pz, whiteMat);
      }

      if (i < pts.length - 1) {
        const [nx, nz] = pts[i + 1];
        for (const [yH, sag, offX] of [
          [8.52, 0.68, -0.34],
          [8.52, 0.62, 0.34],
          [7.72, 0.82, 0.0],
          [6.15, 0.95, -0.14],
          [5.55, 1.05, 0.1],
        ] as const) {
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(px + offX, SW_Y + yH, pz),
            new THREE.Vector3((px + nx) * 0.5 + offX, SW_Y + yH - sag, (pz + nz) * 0.5),
            new THREE.Vector3(nx + offX, SW_Y + yH, nz)
          );
          const wireMesh = new THREE.Mesh(
            trackGeo(new THREE.TubeGeometry(curve, 9, 0.018, 4, false)),
            cableBlackMat
          );
          streetFurnGroup.add(wireMesh);
        }
      }
    }
  };
  // Continuous East-side utility pole & overhead power/fiber line spanning the entire 352m Jl. Dipati Ukur corridor (z = -270 .. +82)
  addCatenaryRun([
    [-30.55, -270.0],
    [-30.55, -246.0],
    [-30.55, -222.0],
    [-30.55, -201.8],
    [-30.55, -174.0],
    [-30.55, -162.5],
    [-30.55, -124.4],
    [-30.55, -113.4],
    [-30.55, -89.5],
    [-30.55, -63.85],
    [-30.55, -60.0],
    [-30.55, -32.0],
    [-30.55, -18.0],
    [-30.55, -8.5],
    [-30.55, 22.0],
    [-30.55, 54.0],
    [-30.55, 82.0],
  ]);

  // 1:1 Photo-exact Forklik South clustered leaning dark-steel utility poles + slender front silver pole + ODP boxes + coiled cable loops (Photo 2 & 3!)
  const forklikPoleCluster = new THREE.Group();
  forklikPoleCluster.name = 'ForklikSouthUtilityPoleCluster';
  const clusterPoleRustMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x302620, roughness: 0.84, metalness: 0.36 })
  );
  const clusterPoleDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x22201e, roughness: 0.86, metalness: 0.32 })
  );
  const clusterOdpGreyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb4b8be, roughness: 0.62, metalness: 0.14 })
  );
  const clusterPosterMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd0d6, roughness: 0.9 })
  );

  // Small curbed sidewalk dirt planting bed around the pole cluster base (x = -30.55, z = -63.85)
  addBox(forklikPoleCluster, 0.95, 0.14, 1.18, -30.55, SW_Y + 0.07, -63.82, plainConcreteMat);
  addBox(forklikPoleCluster, 0.78, 0.12, 1.0, -30.55, SW_Y + 0.09, -63.82, soilMat);

  // Front slender silver-grey galvanized steel pole right beside the dark-grey gate (Photos 2 & 3)
  const frontSilverPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.045, 0.052, 7.5, 8)),
    silverPoleMat
  );
  frontSilverPole.position.set(-30.15, SW_Y + 3.75, -64.55);
  const frontSilverBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.054, 0.056, 1.65, 8)),
    darkSlateMat
  );
  frontSilverBase.position.set(-30.15, SW_Y + 0.825, -64.55);
  const frontSilverBand = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.056, 0.056, 0.18, 8)),
    unikomBlueMat
  );
  frontSilverBand.position.set(-30.15, SW_Y + 1.68, -64.55);
  const frontSmallCoil = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.16, 0.02, 6, 12)),
    cableBlackMat
  );
  frontSmallCoil.position.set(-30.15, SW_Y + 3.25, -64.55);
  frontSmallCoil.rotation.y = Math.PI / 2;
  forklikPoleCluster.add(frontSilverPole, frontSilverBase, frontSilverBand, frontSmallCoil);

  // Pole 1 (North vertical dark-rusted steel pole) + peeling poster wrap + ODP box at y = 4.6m
  const pole1 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.072, 0.092, 9.0, 8)),
    clusterPoleRustMat
  );
  pole1.position.set(-30.55, SW_Y + 4.5, -64.02);
  const pole1Poster = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.094, 0.096, 0.72, 8)),
    clusterPosterMat
  );
  pole1Poster.position.set(-30.55, SW_Y + 1.15, -64.02);
  addBox(forklikPoleCluster, 0.22, 0.3, 0.18, -30.72, SW_Y + 4.6, -64.02, clusterOdpGreyMat);
  forklikPoleCluster.add(pole1, pole1Poster);

  // Pole 2 (Center heavy dark-rusted pole, slightly leaning) + white band + double thick coiled black fiber-optic cable loops at y = 6.2 & 6.8m
  const pole2 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.085, 0.11, 9.1, 8)),
    clusterPoleDarkMat
  );
  pole2.position.set(-30.52, SW_Y + 4.55, -63.84);
  pole2.rotation.set(0.04, 0, -0.025);
  const pole2Band = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.106, 0.108, 0.34, 8)),
    whiteMat
  );
  pole2Band.position.set(-30.52, SW_Y + 1.45, -63.84);
  const bigCoilGeo = trackGeo(new THREE.TorusGeometry(0.32, 0.048, 8, 16));
  for (const cy of [6.15, 6.8]) {
    const bc = new THREE.Mesh(bigCoilGeo, cableBlackMat);
    bc.position.set(-30.72, SW_Y + cy, -63.92);
    bc.rotation.set(0.18, Math.PI / 2, 0.22);
    forklikPoleCluster.add(bc);
  }
  addBox(forklikPoleCluster, 1.05, 0.09, 0.09, -30.55, SW_Y + 8.55, -63.85, darkSlateMat);
  addBox(forklikPoleCluster, 0.82, 0.08, 0.08, -30.55, SW_Y + 7.75, -63.85, darkSlateMat);
  forklikPoleCluster.add(pole2, pole2Band);

  // Pole 3 (South leaning dark-rusted brace pole converging toward Pole 2) + tilted light-grey ODP junction box at y = 5.6m
  const pole3 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.075, 0.098, 8.9, 8)),
    clusterPoleRustMat
  );
  pole3.position.set(-30.58, SW_Y + 4.45, -63.52);
  pole3.rotation.set(-0.085, 0, -0.02);
  const odpTop = addBox(forklikPoleCluster, 0.28, 0.34, 0.24, -30.42, SW_Y + 5.6, -63.68, clusterOdpGreyMat);
  odpTop.rotation.z = -0.14;
  forklikPoleCluster.add(pole3);

  // Spiky tropical ornamental shrub hugging the South side of the pole cluster (Photo 3 right)
  const poleShrubGeo = trackGeo(new THREE.ConeGeometry(0.26, 0.72, 6));
  for (const [sx, sy, sz, sc] of [
    [-30.15, 0.45, -63.55, 1.15],
    [-30.1, 0.95, -63.5, 0.95],
    [-30.05, 1.45, -63.48, 0.78],
    [-29.95, 0.42, -63.3, 1.05],
  ] as const) {
    const sh = new THREE.Mesh(poleShrubGeo, grassMat);
    sh.position.set(sx, SW_Y + sy, sz);
    sh.scale.set(sc, sc, sc);
    forklikPoleCluster.add(sh);
  }
  streetFurnGroup.add(forklikPoleCluster);
  // West-side utility poles & overhead power/fiber line: stops cleanly at Harald (-137.15) with ZERO poles/cables
  // along Gedung UNIKOM's sidewalk (-137 .. -25), then resumes again from Warung Nasi SPG (-24.5) going South.
  // South of Akhbar the two poles stand where the photos of the Dokter Gigi -> Gadai row show them: at the corner
  // where the Baso Aci fascia steps out (z = -265.35) and at the Gadai Elektronik sign cluster (z = -275.65).
  addCatenaryRun([
    [-46.95, -275.65],
    [-46.92, -265.35],
    [-46.35, -248.0],
    [-46.35, -222.0],
    [-46.35, -196.0],
    [-46.35, -170.0],
    [-46.35, -146.0],
    [-46.35, -137.15],
  ]);
  addCatenaryRun([
    [-46.35, -24.5],
    [-46.35, 4.0],
    [-46.35, 32.0],
    [-46.35, 58.0],
    [-46.35, 82.0],
  ]);

  // 1:1 Photo-exact Messy Bandung Utility Pole Cluster + Rusted Junction Box + Tangled Overhead Cable Web
  // squeezed right between Harald Barbershop's blue gantry pillar (-136.0) & KOST PREMIUM NSP staircase (-137.65)!
  const haraldNspPoleCluster = new THREE.Group();
  haraldNspPoleCluster.name = 'HaraldNspMessyUtilityPole';
  const rustyJunctionBoxMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4a382c, roughness: 0.86, metalness: 0.34 })
  );
  const rustyPipeBracketMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3f2d22, roughness: 0.84, metalness: 0.42 })
  );
  const floodlightBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.55, metalness: 0.45 })
  );

  // Weathered dull dark-grey galvanized steel pole texture (vertical grime, rust blotches & upper cable soot matching Image 2!)
  const weatheredNspPoleTex = (() => {
    const res = makeCanvas(128, 512);
    if (!res) return null;
    const { canvas, ctx } = res;
    const rng = createRng(7841);
    const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
    baseGrad.addColorStop(0, '#3e4244');
    baseGrad.addColorStop(0.35, '#525658');
    baseGrad.addColorStop(0.8, '#5c6060');
    baseGrad.addColorStop(1, '#464848');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 128, 512);
    // Vertical galvanized flute/rainwater grime streaks
    for (let x = 0; x < 128; x += 6) {
      ctx.fillStyle = rng() > 0.45 ? 'rgba(24, 26, 28, 0.22)' : 'rgba(138, 142, 140, 0.12)';
      ctx.fillRect(x, 0, 2 + rng() * 4, 512);
    }
    // Subtle weathered rust & urban soot patches
    for (let i = 0; i < 420; i += 1) {
      const gx = rng() * 128;
      const gy = rng() * 512;
      ctx.fillStyle =
        i % 5 === 0
          ? `rgba(82, 58, 42, ${0.14 + rng() * 0.16})`
          : `rgba(26, 28, 30, ${0.12 + rng() * 0.18})`;
      ctx.fillRect(gx, gy, 3 + rng() * 8, 4 + rng() * 18);
    }
    return trackTex(configureTex(canvas, 1, 1, true));
  })();
  const weatheredNspPoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: weatheredNspPoleTex ?? undefined,
      roughness: 0.78,
      metalness: 0.34,
    })
  );

  // Main weathered dark-grey galvanized steel utility pole (-46.35, -137.15) — ZERO bright white paint or zebra bands!
  const mainNspPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.095, 0.125, 9.2, 10)),
    weatheredNspPoleMat
  );
  mainNspPole.position.set(-46.35, SW_Y + 4.6, -137.15);
  haraldNspPoleCluster.add(mainNspPole);
  // 2 leaning dark-rusted Telkom/ISP auxiliary steel poles bundled tightly alongside the main pole (Photos 1, 2, 3!)
  const auxPole1 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.052, 0.068, 8.6, 8)),
    clusterPoleRustMat
  );
  auxPole1.position.set(-46.52, SW_Y + 4.3, -136.94);
  auxPole1.rotation.set(0.045, 0, -0.035);
  const auxPole2 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.046, 0.058, 8.2, 8)),
    clusterPoleDarkMat
  );
  auxPole2.position.set(-46.22, SW_Y + 4.1, -137.02);
  auxPole2.rotation.set(-0.035, 0, 0.03);
  haraldNspPoleCluster.add(auxPole1, auxPole2);

  // Large rusted dark-brown rectangular metal electrical junction box ("panel box listrik karatan", Photos 1, 2, 3!)
  addBox(haraldNspPoleCluster, 0.42, 0.58, 0.36, -46.52, SW_Y + 3.25, -137.18, rustyJunctionBoxMat, undefined, true);
  addBox(haraldNspPoleCluster, 0.44, 0.04, 0.38, -46.52, SW_Y + 3.55, -137.18, darkSlateMat);
  // 2 angled dark-grey LED billboard floodlights on long thin black steel arms aimed at Harald & Realme/NSP (Photos 2 & 3!)
  for (const [fx, fy, fz, rotY] of [
    [-46.2, 4.28, -136.85, 0.45],
    [-46.72, 4.12, -137.38, -0.55],
  ] as const) {
    addBox(haraldNspPoleCluster, 0.03, 0.03, 0.72, fx, SW_Y + fy, fz, darkSlateMat);
    const flHead = addBox(haraldNspPoleCluster, 0.24, 0.16, 0.12, fx, SW_Y + fy + 0.04, fz + (rotY > 0 ? 0.36 : -0.36), floodlightBodyMat);
    flHead.rotation.set(0.28, rotY, 0);
  }
  // Upper crossarms + 3 thick messy coiled black fiber-optic cable loops bunched at pole top (y = 6.1..7.3m, Photos 1, 2, 3!)
  addBox(haraldNspPoleCluster, 1.05, 0.09, 0.09, -46.35, SW_Y + 8.55, -137.15, darkSlateMat);
  addBox(haraldNspPoleCluster, 0.82, 0.08, 0.08, -46.35, SW_Y + 7.75, -137.15, darkSlateMat);
  const messyCoilGeo = trackGeo(new THREE.TorusGeometry(0.32, 0.042, 7, 14));
  for (const [cx, cy, cz, rx, ry, rz] of [
    [-46.46, 6.25, -137.12, 0.25, Math.PI / 2, 0.32],
    [-46.28, 6.72, -137.2, -0.18, Math.PI / 2 + 0.25, -0.22],
    [-46.42, 7.18, -137.05, 0.35, Math.PI / 2 - 0.18, 0.4],
  ] as const) {
    const mc = new THREE.Mesh(messyCoilGeo, cableBlackMat);
    mc.position.set(cx, SW_Y + cy, cz);
    mc.rotation.set(rx, ry, rz);
    haraldNspPoleCluster.add(mc);
  }
  // 14 crisscrossing tangled black drop wires & overhead bundles sweeping across Realme poster, into NSP steel cage & Harald pillar (Photos 1, 2, 3!)
  const tangledWebSpecs: ReadonlyArray<readonly [number, number, number, number, number, number, number]> = [
    [-46.35, 7.45, -137.15, -48.3, 7.15, -138.2, 0.28],
    [-46.35, 7.15, -137.15, -48.35, 6.65, -138.8, 0.36],
    [-46.35, 6.85, -137.15, -48.25, 6.35, -139.6, 0.42],
    [-46.35, 6.55, -137.15, -48.4, 5.95, -138.4, 0.34],
    [-46.35, 6.25, -137.15, -48.25, 5.65, -139.2, 0.45],
    [-46.35, 5.95, -137.15, -48.3, 5.35, -137.9, 0.25],
    [-46.35, 5.65, -137.15, -49.5, 5.45, -137.0, 0.22],
    [-46.35, 7.25, -137.15, -46.85, 6.95, -136.05, 0.18],
    [-46.35, 6.65, -137.15, -46.85, 5.85, -136.15, 0.26],
    [-46.35, 6.05, -137.15, -46.85, 4.95, -136.2, 0.32],
    [-46.35, 7.65, -137.15, -48.35, 7.85, -139.8, 0.3],
    [-46.45, 6.45, -137.0, -48.25, 6.1, -140.2, 0.38],
    [-46.45, 5.8, -137.0, -48.25, 4.85, -138.6, 0.4],
    [-46.35, 5.4, -137.15, -46.52, 3.55, -137.18, 0.12],
  ];
  for (const [x0, y0, z0, x1, y1, z1, sag] of tangledWebSpecs) {
    const c = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(x0, SW_Y + y0, z0),
      new THREE.Vector3((x0 + x1) * 0.5, SW_Y + (y0 + y1) * 0.5 - sag, (z0 + z1) * 0.5),
      new THREE.Vector3(x1, SW_Y + y1, z1)
    );
    const tube = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(c, 8, 0.015, 4, false)), cableBlackMat);
    haraldNspPoleCluster.add(tube);
  }
  // 2 horizontal rusted steel pipe brackets + weathered paper flyers on Harald's lower West gantry pillar (Photos 1 & 3!)
  for (const by of [1.95, 2.85]) {
    addBox(haraldNspPoleCluster, 0.07, 0.07, 0.92, -46.42, SW_Y + by, -136.45, rustyPipeBracketMat);
  }
  addBox(haraldNspPoleCluster, 0.32, 0.42, 0.02, -46.85, SW_Y + 2.35, -136.7, whiteMat);
  addBox(haraldNspPoleCluster, 0.46, 0.62, 0.02, -46.85, SW_Y + 1.48, -136.7, clusterPosterMat);
  addBox(haraldNspPoleCluster, 0.85, 0.82, 0.02, -46.85, SW_Y + 0.55, -136.7, darkSlateMat);

  streetFurnGroup.add(haraldNspPoleCluster);
  // Cross-street overhead tie-wires at both ends (z = -270 & +82) so no cable run dead-ends abruptly at the horizon
  for (const tz of [-270.0, 82.0]) {
    for (const [yH, sag] of [
      [8.52, 0.45],
      [7.72, 0.55],
    ] as const) {
      const crossCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-30.55, SW_Y + yH, tz),
        new THREE.Vector3(-38.45, SW_Y + yH - sag, tz),
        // At the South end the wire lands on the Baso Aci corner pole (the old z = -270 West pole stood in its planter)
        tz === -270.0 ? new THREE.Vector3(-46.92, SW_Y + yH, -265.35) : new THREE.Vector3(-46.35, SW_Y + yH, tz)
      );
      streetFurnGroup.add(
        new THREE.Mesh(trackGeo(new THREE.TubeGeometry(crossCurve, 10, 0.018, 4, false)), cableBlackMat)
      );
    }
  }

  // Slim Permenhub Indonesian Red-Circle No-Parking signs along Jl. Dipati Ukur
  const noParkMat = makeSignMat('#ffffff', '#dc2626', 'P', 'DILARANG PARKIR', '#dc2626', '#1e293b', 256, 256);
  const noParkDiscGeo = trackGeo(new THREE.CircleGeometry(0.21, 20));
  const noParkRimGeo = trackGeo(new THREE.CylinderGeometry(0.216, 0.216, 0.03, 20));
  const addNoParkSign = (sx: number, sz: number) => {
    const p = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.028, 2.42, 8)), silverPoleMat);
    p.position.set(sx, SW_Y + 1.21, sz);
    const rim = new THREE.Mesh(noParkRimGeo, darkSlateMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(sx, SW_Y + 2.42, sz);
    const faceFront = new THREE.Mesh(noParkDiscGeo, noParkMat);
    faceFront.position.set(sx, SW_Y + 2.42, sz + 0.018);
    const faceBack = new THREE.Mesh(noParkDiscGeo, noParkMat);
    faceBack.rotation.y = Math.PI;
    faceBack.position.set(sx, SW_Y + 2.42, sz - 0.018);
    streetFurnGroup.add(p, rim, faceFront, faceBack);
  };
  addNoParkSign(-31.92, 14.0);
  addNoParkSign(-31.92, -92.6);

  // Tall cantilevered galvanized-steel ladder-truss "DILARANG PARKIR" (P-slash) overhead sign in front of UNIKOM Miracle (z = -46.0)
  const miracleNoParkTex = (() => {
    const res = makeCanvas(512, 512);
    if (!res) return null;
    const { canvas, ctx } = res;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 512);
    // Bold black sans-serif "P" centered inside red circle
    ctx.fillStyle = '#111827';
    ctx.font = '900 260px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', 260, 268);
    // Bold red Permenhub outer ring
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 54;
    ctx.beginPath();
    ctx.arc(256, 256, 218, 0, Math.PI * 2);
    ctx.stroke();
    // Bold red diagonal slash from top-left to bottom-right across the P
    ctx.lineWidth = 42;
    ctx.beginPath();
    ctx.moveTo(104, 104);
    ctx.lineTo(408, 408);
    ctx.stroke();
    return trackTex(configureTex(canvas, 1, 1, false));
  })();
  const miracleNoParkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: miracleNoParkTex ?? undefined,
      roughness: 0.32,
      metalness: 0.08,
    })
  );

  const miracleNoParkGantry = new THREE.Group();
  miracleNoParkGantry.name = 'DipatiUkurMiracleNoParkGantry';
  miracleNoParkGantry.position.set(-45.25, SW_Y, -46.0);
  addBox(miracleNoParkGantry, 0.36, 0.24, 0.36, 0, 0.12, 0, plainConcreteMat);
  const miracleMast = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.068, 0.082, 5.75, 12)),
    silverPoleMat
  );
  miracleMast.position.set(0, 2.875, 0);
  miracleNoParkGantry.add(miracleMast);

  // Cantilevered horizontal ladder-truss arm extending +2.35m East over Jl. Dipati Ukur
  const ladderTubeGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 2.38, 10));
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.09, 10));
  for (const ty of [5.42, 4.9]) {
    const tube = new THREE.Mesh(ladderTubeGeo, silverPoleMat);
    tube.rotation.z = Math.PI / 2;
    tube.position.set(1.18, ty, 0);
    const collar = new THREE.Mesh(collarGeo, darkSlateMat);
    collar.position.set(0, ty, 0);
    miracleNoParkGantry.add(tube, collar);
  }
  const rungGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.52, 8));
  for (const rx of [0.55, 1.05, 1.55, 2.05]) {
    const rung = new THREE.Mesh(rungGeo, silverPoleMat);
    rung.position.set(rx, 5.16, 0);
    miracleNoParkGantry.add(rung);
  }

  // Large double-sided circular P-slash sign mounted at the tip of the cantilevered ladder arm
  const bigRim = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.43, 0.43, 0.036, 28)),
    silverPoleMat
  );
  bigRim.rotation.x = Math.PI / 2;
  bigRim.position.set(2.46, 5.16, 0);
  const bigDiscGeo = trackGeo(new THREE.CircleGeometry(0.42, 28));
  const bigFront = new THREE.Mesh(bigDiscGeo, miracleNoParkMat);
  bigFront.position.set(2.46, 5.16, 0.021);
  const bigBack = new THREE.Mesh(bigDiscGeo, miracleNoParkMat);
  bigBack.rotation.y = Math.PI;
  bigBack.position.set(2.46, 5.16, -0.021);
  miracleNoParkGantry.add(bigRim, bigFront, bigBack);
  streetFurnGroup.add(miracleNoParkGantry);

  // 9B. AUTHENTIC INDONESIAN JL. DIPATI UKUR / BANDUNG STREET LANDMARKS:
  //     Green Street-Name Signs, RPPJ Directional Gantry,
  //     Titik Jemput Ojol, Pemkot Bandung Organic/Anorganic Bins, Benches & Zebra Bollards!
  const ojolGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.42, metalness: 0.14 })
  );
  const binYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.1 })
  );

  // 1) Plang Nama Jalan Hijau Khas Indonesia ("JL. DIPATI UKUR / KEC. COBLONG • BANDUNG")
  const streetNameGroup = new THREE.Group();
  streetNameGroup.name = 'DipatiUkurStreetNameSigns';
  const streetNameMat = makeSignMat(
    '#15803d',
    '#ffffff',
    'JL. DIPATI UKUR',
    'KEC. COBLONG • BANDUNG',
    '#ffffff',
    '#dcfce7',
    512,
    176
  );
  for (const [sx, sz] of [
    [-31.85, 36.5],
    [-45.2, -62.5],
  ] as const) {
    const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.038, 2.65, 8)), silverPoleMat);
    post.position.set(sx, SW_Y + 1.325, sz);
    streetNameGroup.add(post);
    addBox(streetNameGroup, 0.05, 0.36, 1.08, sx, SW_Y + 2.52, sz, darkSlateMat);
    const f1 = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.04, 0.32)), streetNameMat);
    f1.position.set(sx + 0.03, SW_Y + 2.52, sz);
    f1.rotation.y = Math.PI / 2;
    const f2 = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.04, 0.32)), streetNameMat);
    f2.position.set(sx - 0.03, SW_Y + 2.52, sz);
    f2.rotation.y = -Math.PI / 2;
    streetNameGroup.add(f1, f2);
  }
  streetFurnGroup.add(streetNameGroup);

  // 3) Tong Sampah Pemkot Bandung (Organik/Anorganik), Bangku Trotoar & Bollards
  const indoVibesGroup = new THREE.Group();
  indoVibesGroup.name = 'DipatiUkurIndonesianStreetVibes';

  // Twin Pemkot Bandung organic (green) + anorganic (yellow) street trash bins (clear of Forklik wide IN driveway!)
  for (const [bx, bz] of [
    [-31.65, -27.2],
    [-45.25, -39.0],
    [-31.65, -83.5],
  ] as const) {
    addBox(indoVibesGroup, 0.32, 0.52, 0.34, bx, SW_Y + 0.36, bz - 0.22, ojolGreenMat);
    addBox(indoVibesGroup, 0.32, 0.52, 0.34, bx, SW_Y + 0.36, bz + 0.22, binYellowMat);
    addBox(indoVibesGroup, 0.34, 0.08, 0.36, bx, SW_Y + 0.64, bz - 0.22, darkSlateMat);
    addBox(indoVibesGroup, 0.34, 0.08, 0.36, bx, SW_Y + 0.64, bz + 0.22, darkSlateMat);
    addBox(indoVibesGroup, 0.05, 0.72, 0.05, bx, SW_Y + 0.36, bz, darkSlateMat);
  }

  // Black-and-yellow Indonesian sidewalk safety bollards flanking zebra crossings
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.06, 0.72, 8));
  const bollardRingGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.14, 8));
  for (const [bx, bz] of [
    [-31.95, 29.5],
    [-31.95, 32.5],
    [-45.15, -60.5],
    [-45.15, -63.5],
  ] as const) {
    const bol = new THREE.Mesh(bollardGeo, darkSlateMat);
    bol.position.set(bx, SW_Y + 0.36, bz);
    const ring = new THREE.Mesh(bollardRingGeo, binYellowMat);
    ring.position.set(bx, SW_Y + 0.56, bz);
    indoVibesGroup.add(bol, ring);
  }
  streetFurnGroup.add(indoVibesGroup);

  // Distant North Jl. Dipati Ukur Horizon Vista (eliminates empty void past z = -120; overhead billboard + muted building silhouettes)
  const northHorizon = new THREE.Group();
  northHorizon.name = 'DipatiUkurNorthHorizonVista';
  // 1:1 Overhead Bando / Gantry Billboard spanning Jl. Dipati Ukur right North of Harald Barbershop (z = -136.0 — shifted -1.4m North with Harald!)
  const inDriveGantry = new THREE.Group();
  inDriveGantry.name = 'DipatiUkurInDriveOverheadBillboard';
  const gantryZ = -136.0;
  const gantryAcpMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc4cbd4, roughness: 0.36, metalness: 0.38 })
  );
  const gantryPostBaseMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb8bec6, roughness: 0.88, metalness: 0.08 })
  );
  const blueUmbrellaMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.68, side: THREE.DoubleSide })
  );

  // Twin Silver-Grey ACP Gantry Columns (West sidewalk x = -46.85, East sidewalk x = -30.15)
  // Scale reference (user's annotated Street View, pedestrians 1.68m & Avanza 1.69m at the pillar feet):
  // board ≈ 11.8m x 5.4m (2.07:1, matches), pillar span ≈ 1.25x the board width (matches), but the clear height
  // under the board is ≈ 1.16–1.23x the board height (≈ 6.2m), not 5.5m -> the whole board sits 0.7m higher,
  // and the board hugs the East pillar (≈ 2.6m gap on the West / Harald side).
  const bandoLift = 0.7;
  const bandoCenterY = SW_Y + 8.35 + bandoLift;
  const bandoCenterX = -37.5;
  for (const px of [-46.85, -30.15]) {
    addBox(inDriveGantry, 1.56, 3.2, 1.36, px, SW_Y + 1.6, gantryZ, gantryPostBaseMat, undefined, true);
    addBox(inDriveGantry, 1.62, 8.15 + bandoLift, 1.42, px, SW_Y + 7.25 + bandoLift * 0.5, gantryZ, gantryAcpMat, undefined, true);
    for (const sy of [3.3, 5.1, 6.9, 8.7, 10.5]) {
      addBox(inDriveGantry, 1.66, 0.04, 1.46, px, SW_Y + sy, gantryZ, darkSlateMat);
    }
  }
  // Upper silver-grey ACP bridge spanning across Jl. Dipati Ukur (matched to 2:1 real inDrive poster!)
  addBox(inDriveGantry, 18.4, 5.65, 1.12, -38.5, bandoCenterY, gantryZ, gantryAcpMat, undefined, true);
  // Subtle dark steel side bracing truss on East edge
  addBox(inDriveGantry, 0.16, 5.4, 1.24, -31.15, bandoCenterY, gantryZ, darkSlateMat);
  addBox(inDriveGantry, 1.35, 0.14, 1.24, -30.45, bandoCenterY + 1.4, gantryZ, darkSlateMat);
  addBox(inDriveGantry, 1.35, 0.14, 1.24, -30.45, bandoCenterY - 1.4, gantryZ, darkSlateMat);

  // Main giant overhead billboard artwork: "SETUJU HARGANYA / inDrive ADIL RASANYA" (1024x512 procedural canvas)
  const inDriveTex = (() => {
    const res = makeCanvas(1024, 512);
    if (!res) return null;
    const { canvas, ctx } = res;

    // Sky-blue background gradient
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#5ea2d8');
    sky.addColorStop(0.6, '#7cb7e5');
    sky.addColorStop(1, '#3b6ea5');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1024, 512);

    // Tropical palm silhouettes on right & left lower corners
    ctx.fillStyle = '#2d4f1e';
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(910 + Math.cos(ang) * 60, 210 + Math.sin(ang) * 45, 72, 16, ang, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#1e3a16';
    ctx.fillRect(0, 390, 220, 122);

    // Top lime-green horizontal header strips ("SETUJU" left, "HARGANYA" right)
    ctx.fillStyle = '#b4dc19';
    ctx.fillRect(28, 30, 968, 66);
    ctx.fillStyle = '#1f2937';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SETUJU', 48, 82);
    ctx.textAlign = 'right';
    ctx.fillText('HARGANYA', 976, 82);

    // Stylized smiling passenger & driver silhouettes in lime-green inDrive helmets
    // Rear passenger
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.roundRect(275, 295, 195, 195, 36);
    ctx.fill();
    ctx.fillStyle = '#b4dc19';
    ctx.beginPath();
    ctx.arc(365, 250, 54, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.fillStyle = '#f1c27d';
    ctx.beginPath();
    ctx.arc(368, 266, 36, 0, Math.PI * 2);
    ctx.fill();
    // Front smiling driver holding phone
    ctx.fillStyle = '#655c3e';
    ctx.beginPath();
    ctx.roundRect(445, 200, 190, 290, 42);
    ctx.fill();
    ctx.fillStyle = '#b4dc19';
    ctx.beginPath();
    ctx.arc(510, 148, 64, Math.PI * 0.85, Math.PI * 2.15);
    ctx.fill();
    ctx.fillStyle = '#f1c27d';
    ctx.beginPath();
    ctx.arc(514, 166, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(514, 182, 16, 0, Math.PI);
    ctx.fill();

    // Phone card mockup ("Rp 8100 / Ajuin & Setuju")
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.roundRect(620, 108, 166, 260, 18);
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#b4dc19';
    ctx.beginPath();
    ctx.roundRect(606, 178, 194, 52, 12);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Rp 8100', 703, 214);
    ctx.fillStyle = '#bef264';
    ctx.beginPath();
    ctx.roundRect(606, 240, 194, 46, 12);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText('Ajuin & Setuju', 703, 270);

    // Bottom-right lime arrow backing
    ctx.fillStyle = '#b4dc19';
    ctx.beginPath();
    ctx.moveTo(560, 512);
    ctx.lineTo(745, 315);
    ctx.lineTo(1024, 315);
    ctx.lineTo(1024, 512);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#111827';
    ctx.font = '900 68px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('inDrive', 845, 422);
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText('ADIL RASANYA', 845, 468);

    return trackTex(configureTex(canvas, 1, 1, false));
  })();
  const inDriveFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: inDriveTex ?? undefined,
      roughness: 0.42,
    })
  );
  // Main billboard frame + South-facing display plane (2:1 real poster_indrive_billboard.jpg!)
  addBox(inDriveGantry, 12.1, 5.65, 0.22, bandoCenterX, bandoCenterY, gantryZ + 0.56, darkSlateMat, undefined, true);
  const inDriveFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(11.8, 5.4)), inDriveFaceMat);
  inDriveFace.position.set(bandoCenterX, bandoCenterY, gantryZ + 0.69);
  inDriveGantry.add(inDriveFace);

  // The real poster is die-cut: the lime inDrive arrow sticks out ~1.0m below the board and ~1.6m past its East
  // edge (covering the East pillar). Built as flat lime cut-outs in front of the frame, traced from the photo.
  const inDriveArrowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb4dc19, roughness: 0.42, side: THREE.DoubleSide })
  );
  const addArrowCutout = (pts: ReadonlyArray<readonly [number, number]>) => {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) shape.lineTo(pts[i][0], pts[i][1]);
    shape.closePath();
    const cut = new THREE.Mesh(trackGeo(new THREE.ShapeGeometry(shape)), inDriveArrowMat);
    cut.position.set(bandoCenterX, bandoCenterY, gantryZ + 0.76);
    inDriveGantry.add(cut);
  };
  // Lower-left arrow tip, lower-right notch fin, and the right-pointing arrowhead past the East edge
  addArrowCutout([[-0.44, -2.66], [1.78, -2.66], [0.47, -3.8]]);
  addArrowCutout([[2.94, -2.66], [6.4, -2.66], [4.63, -3.74]]);
  addArrowCutout([[5.86, -0.8], [7.55, -1.7], [6.4, -2.7], [5.86, -2.7]]);

  // Opposite North-facing (-Z) back side of overhead bando billboard (2:1 real poster_bando_back.jpg!)
  const bandoBackFallbackMat = makeSignMat(
    '#162d66',
    '#3b82f6',
    '25TH DEMOKRAT',
    'BERSAMA RAKYAT',
    '#ffffff',
    '#93c5fd',
    512,
    256
  );
  addBox(inDriveGantry, 12.1, 5.65, 0.22, bandoCenterX, bandoCenterY, gantryZ - 0.56, darkSlateMat, undefined, true);
  const bandoBackFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(11.8, 5.4)), bandoBackFallbackMat);
  bandoBackFace.position.set(bandoCenterX, bandoCenterY, gantryZ - 0.69);
  bandoBackFace.rotation.y = Math.PI;
  inDriveGantry.add(bandoBackFace);

  // 3 angled black billboard floodlight arms across top of gantry
  for (const fx of [bandoCenterX - 4.1, bandoCenterX, bandoCenterX + 4.1]) {
    const arm = addBox(inDriveGantry, 0.08, 0.08, 1.35, fx, bandoCenterY + 3.1, gantryZ + 1.05, darkSlateMat);
    arm.rotation.x = 0.25;
    addBox(inDriveGantry, 0.42, 0.14, 0.26, fx, bandoCenterY + 2.93, gantryZ + 1.68, darkSlateMat);
  }

  // West Gantry Pillar Mounted Signs (facing South toward UNIKOM — Photos 1, 4, 5!)
  // 1) Upper blue quote board: "Pacarmu mungkin gak setia, tapi tukang cukur selalu ada untuk kamu!"
  const haraldQuoteTex = (() => {
    const res = makeCanvas(512, 256);
    if (!res) return null;
    const { canvas, ctx } = res;
    ctx.fillStyle = '#244b82';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 240);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 700 28px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('"Pacarmu mungkin gak setia, tapi', 256, 102);
    ctx.fillText('tukang cukur selalu ada untuk kamu!"', 256, 146);
    ctx.fillStyle = '#bfdbfe';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText('@haraldbarbershop', 256, 212);
    return trackTex(configureTex(canvas, 1, 1, false));
  })();
  const haraldQuoteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: haraldQuoteTex ?? undefined, roughness: 0.44 })
  );
  addBox(inDriveGantry, 2.55, 1.25, 0.16, -46.85, SW_Y + 6.55, gantryZ + 0.82, darkSlateMat, undefined, true);
  const quoteFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.45, 1.16)), haraldQuoteMat);
  quoteFace.position.set(-46.85, SW_Y + 6.55, gantryZ + 0.92);
  inDriveGantry.add(quoteFace);

  // 2) Lower royal-blue framed "H / HARALD BARBERSHOP • Jl. Dipatiukur No. 100, Bandung"
  const haraldPillarTex = (() => {
    const res = makeCanvas(512, 384);
    if (!res) return null;
    const { canvas, ctx } = res;
    ctx.fillStyle = '#29558e';
    ctx.fillRect(0, 0, 512, 384);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, 476, 348);
    ctx.lineWidth = 3;
    ctx.strokeRect(30, 30, 452, 324);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 94px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('H', 256, 134);
    ctx.font = '900 72px Georgia, serif';
    ctx.fillText('HARALD', 256, 224);
    ctx.fillStyle = '#dbeafe';
    ctx.font = '700 28px Georgia, serif';
    ctx.fillText('BARBERSHOP', 256, 272);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText('Jl. Dipatiukur No. 100, Bandung', 256, 326);
    return trackTex(configureTex(canvas, 1, 1, false));
  })();
  const haraldPillarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: haraldPillarTex ?? undefined, roughness: 0.44 })
  );
  addBox(inDriveGantry, 2.55, 1.92, 0.18, -46.85, SW_Y + 4.82, gantryZ + 0.82, darkSlateMat, undefined, true);
  const haraldPillarFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.44, 1.82)), haraldPillarMat);
  haraldPillarFace.position.set(-46.85, SW_Y + 4.82, gantryZ + 0.93);
  inDriveGantry.add(haraldPillarFace);

  // Back (North-facing -Z) side of West-pillar quote board & Harald Barbershop sign (Image 2 right!)
  const haraldBackQuoteTex = (() => {
    const res = makeCanvas(512, 256);
    if (!res) return null;
    const { canvas, ctx } = res;
    ctx.fillStyle = '#244b82';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 240);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 700 26px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('"Pacarmu belum ada? Mungkin rambutmu', 256, 102);
    ctx.fillText('yang salah, sini kita benerin dulu!"', 256, 146);
    ctx.fillStyle = '#bfdbfe';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText('www.haraldbarbershop.com', 256, 212);
    return trackTex(configureTex(canvas, 1, 1, false));
  })();
  const haraldBackQuoteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: haraldBackQuoteTex ?? undefined, roughness: 0.44 })
  );
  addBox(inDriveGantry, 2.22, 1.25, 0.16, -46.85, SW_Y + 6.55, gantryZ - 0.82, darkSlateMat, undefined, true);
  const backQuoteFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.12, 1.16)), haraldBackQuoteMat);
  backQuoteFace.position.set(-46.85, SW_Y + 6.55, gantryZ - 0.92);
  backQuoteFace.rotation.y = Math.PI;
  inDriveGantry.add(backQuoteFace);

  addBox(inDriveGantry, 2.22, 1.92, 0.18, -46.85, SW_Y + 4.82, gantryZ - 0.82, darkSlateMat, undefined, true);
  const haraldPillarBackFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.12, 1.82)), haraldPillarMat);
  haraldPillarBackFace.position.set(-46.85, SW_Y + 4.82, gantryZ - 0.93);
  haraldPillarBackFace.rotation.y = Math.PI;
  inDriveGantry.add(haraldPillarBackFace);

  // Load real high-res poster textures for inDrive front, back bando billboard & Harald Barbershop pillar sign
  let streetDisposed = false;
  const canLoadStreetPosters =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    !/jsdom/i.test(navigator.userAgent || '');
  if (canLoadStreetPosters) {
    const streetPosterLoader = new THREE.TextureLoader();
    const bindStreetPoster = (url: string, targetMat: THREE.MeshStandardMaterial) => {
      streetPosterLoader.load(
        url,
        (loadedTex) => {
          if (streetDisposed) {
            loadedTex.dispose();
            return;
          }
          loadedTex.colorSpace = THREE.SRGBColorSpace;
          loadedTex.anisotropy = 4;
          loadedTex.needsUpdate = true;
          trackTex(loadedTex);
          targetMat.map = loadedTex;
          targetMat.needsUpdate = true;
        },
        undefined,
        () => {
          // Keep procedural fallback texture on network error
        }
      );
    };
    bindStreetPoster(INDRIVE_BILLBOARD_POSTER_URL, inDriveFaceMat);
    bindStreetPoster(BANDO_BACK_POSTER_URL, bandoBackFallbackMat);
    bindStreetPoster(HARALD_BARBERSHOP_POSTER_URL, haraldPillarMat);
    bindStreetPoster(HARALD_QUOTE_POSTER_URL, haraldQuoteMat);
    bindStreetPoster(HARALD_QUOTE_POSTER_URL, haraldBackQuoteMat);
  }

  // 3) Classic red-white-blue striped cylindrical barber pole on East edge of Harald sign
  const barberPoleTex = (() => {
    const res = makeCanvas(128, 256);
    if (!res) return null;
    const { canvas, ctx } = res;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 128, 256);
    for (let i = -4; i < 10; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(0, i * 48);
      ctx.lineTo(128, i * 48 + 56);
      ctx.lineTo(128, i * 48 + 74);
      ctx.lineTo(0, i * 48 + 18);
      ctx.closePath();
      ctx.fill();
    }
    return trackTex(configureTex(canvas, 1, 1, false));
  })();
  const barberPoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: barberPoleTex ?? undefined, roughness: 0.25 })
  );
  const barberPoleCyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 1.25, 12)), barberPoleMat);
  barberPoleCyl.position.set(-45.45, SW_Y + 5.1, gantryZ + 0.86);
  inDriveGantry.add(barberPoleCyl);
  for (const cy of [4.44, 5.76]) {
    const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.09, 12)), gantryAcpMat);
    cap.position.set(-45.45, SW_Y + cy, gantryZ + 0.86);
    inDriveGantry.add(cap);
  }

  northHorizon.add(inDriveGantry);

  // Distant North Jl. Dipati Ukur Horizon Vista past Halte TMB (z = -182 — keeps Richeese & Indomaret forecourts 100% unobstructed!)
  // Richeese Factory fronts DU opposite Harald. The corner returns onto Raden Patah.
  const richeeseFactory = buildRicheeseFactoryBuilding({ groundY: SW_Y, loadExternalModels, streetDetail: options.streetDetail });
  richeeseFactory.group.position.z = -4.2;
  northHorizon.add(richeeseFactory.group);
  // 1:1 Realistic 2-Story Indomaret Point Dipati Ukur 95 immediately North of Richeese Factory (world z = -161.2 .. -145.2)!
  const indomaretDipatiUkur = buildIndomaretDipatiUkurBuilding({ groundY: SW_Y });
  northHorizon.add(indomaretDipatiUkur.group);

  // =========================================================================
  // 9C-EXT. 140m STRAIGHT NORTH JL. DIPATI UKUR CORRIDOR (z = -144 .. -282)
  //         UNIKOM Smart Building North Exit (-119.0) -> 140m -> Rumah Makan Betuah (-259.0)
  //         Authentic Bandung landmarks: Halte TMB, The RaraySae Beauty Care,
  //         Warmindo Dipati Ukur 24 Jam, shophouses/kosts, & Rumah Makan Betuah storefront!
  // =========================================================================
  const betuahEmeraldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.48, metalness: 0.1 })
  );
  const betuahCreamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf7efe1, roughness: 0.72, metalness: 0.04 })
  );
  const betuahEtalaseGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.78,
      roughness: 0.22,
      metalness: 0.12,
    })
  );

  // Helper for richly detailed, deeply recessed Bandung 2-3 story shophouses/kosts along the East side (ZERO solid plain boxes!)
  const addBandungShophouse = (
    side: 'WEST' | 'EAST',
    zCenter: number,
    depthZ: number,
    height: number,
    facadeMat: THREE.Material,
    roofMat: THREE.Material,
    awningMat: THREE.Material,
    rollMat: THREE.Material,
    signCfg?: { bg: string; border: string; title: string; sub: string; fg: string; subFg: string }
  ) => {
    const totalWidthX = 12.6;
    const recessL1 = 1.45;
    const recessL2 = 0.95;
    const faceX = side === 'WEST' ? -47.2 : -29.8;
    const outDir = side === 'WEST' ? 1 : -1;
    const inDir = -outDir;

    // Deep rear structural mass behind recessed L1 shopfront & L2 balcony
    const rearW = totalWidthX - recessL1;
    const rearCenterX = faceX + inDir * (recessL1 + rearW * 0.5);
    addBox(northHorizon, rearW, height, depthZ, rearCenterX, SW_Y + height * 0.5, zCenter, facadeMat);
    // Floor slab + recessed L1 tiled apron + cornice parapet + pitched roof cap
    addBox(northHorizon, recessL1 + 0.3, 0.14, depthZ, faceX + inDir * (recessL1 * 0.5), SW_Y - 0.05, zCenter, plainConcreteMat);
    addBox(northHorizon, totalWidthX + 0.55, 0.72, depthZ + 0.5, faceX + inDir * (totalWidthX * 0.5), SW_Y + height + 0.36, zCenter, roofMat);
    addBox(northHorizon, recessL1 + 0.2, 0.36, depthZ, faceX + inDir * (recessL1 * 0.5), SW_Y + 3.45, zCenter, facadeMat);

    // Side structural pilasters framing recessed ground-floor shopfront & upper balconies
    for (const sideSign of [-1, 1] as const) {
      addBox(
        northHorizon,
        recessL1 + 0.12,
        height,
        0.48,
        faceX + inDir * (recessL1 * 0.5),
        SW_Y + height * 0.5,
        zCenter + sideSign * (depthZ * 0.5 - 0.24),
        facadeMat
      );
    }
    if (depthZ >= 11.0) {
      addBox(northHorizon, 0.42, 3.35, 0.42, faceX + inDir * 0.25, SW_Y + 1.68, zCenter, facadeMat);
    }

    // Recessed L1 warm-lit shopfront interior + dark aluminum storefront glass mullions / rolling shutter
    const shopFrontX = faceX + inDir * recessL1;
    addBox(northHorizon, 0.14, 2.95, depthZ * 0.84, shopFrontX + outDir * 0.06, SW_Y + 1.5, zCenter, rollMat);
    addBox(northHorizon, 0.16, 2.35, depthZ * 0.42, shopFrontX + outDir * 0.1, SW_Y + 1.25, zCenter - depthZ * 0.14, glassShopMat);
    addBox(northHorizon, 0.14, 0.55, depthZ * 0.36, shopFrontX + outDir * 0.08, SW_Y + 2.65, zCenter + depthZ * 0.14, betuahEtalaseGlowMat);

    // Sloped corrugated overhang canopy on slim dark steel brackets
    const canopyMesh = addBox(
      northHorizon,
      1.35,
      0.1,
      depthZ * 0.92,
      faceX + outDir * 0.55,
      SW_Y + 3.12,
      zCenter,
      awningMat
    );
    canopyMesh.rotation.z = side === 'WEST' ? -0.16 : 0.16;
    for (const bz of [-depthZ * 0.38, 0, depthZ * 0.38]) {
      addBox(northHorizon, 1.1, 0.06, 0.06, faceX + outDir * 0.45, SW_Y + 2.95, zCenter + bz, darkSlateMat);
    }

    // Recessed L2 (and L3 if tall) open balcony alcoves with iron railings, sliding glass doors & AC outdoor units!
    const balconyLevels = height >= 9.0 ? [3.65, 6.45] : [3.65];
    const winCount = Math.max(2, Math.floor(depthZ / 4.0));
    for (const by of balconyLevels) {
      addBox(northHorizon, recessL2 + 0.18, 0.24, depthZ - 0.6, faceX + inDir * (recessL2 * 0.5), SW_Y + by, zCenter, plainConcreteMat);
      // Dark iron balcony top handrail + vertical balusters
      addBox(northHorizon, 0.06, 0.06, depthZ - 0.9, faceX + inDir * 0.14, SW_Y + by + 1.02, zCenter, darkSlateMat);
      const balCount = Math.max(6, Math.floor((depthZ - 1.2) / 0.72));
      for (let bi = 0; bi <= balCount; bi += 1) {
        const bz = zCenter - (depthZ - 1.2) * 0.5 + (bi / balCount) * (depthZ - 1.2);
        addBox(northHorizon, 0.04, 0.92, 0.04, faceX + inDir * 0.14, SW_Y + by + 0.54, bz, darkSlateMat);
      }
      // Recessed upper glass windows/doors behind balcony
      for (let wi = 0; wi < winCount; wi += 1) {
        const wz = zCenter - depthZ * 0.32 + (winCount === 1 ? 0 : (wi / (winCount - 1)) * depthZ * 0.64);
        addBox(northHorizon, 0.14, 1.85, 2.2, faceX + inDir * (recessL1 - 0.04), SW_Y + by + 1.15, wz, glassShopMat);
        addBox(northHorizon, 0.16, 0.08, 2.28, faceX + inDir * (recessL1 - 0.08), SW_Y + by + 2.08, wz, darkSlateMat);
      }
      // White AC outdoor condenser unit tucked on balcony corner
      addBox(northHorizon, 0.34, 0.54, 0.74, faceX + inDir * (recessL2 * 0.6), SW_Y + by + 1.48, zCenter + depthZ * 0.38, whiteMat);
    }

    if (signCfg) {
      const sMat = makeSignMat(signCfg.bg, signCfg.border, signCfg.title, signCfg.sub, signCfg.fg, signCfg.subFg, 512, 128);
      const signW = Math.min(depthZ * 0.82, 8.2);
      addBox(northHorizon, 0.16, 1.16, signW + 0.18, faceX + outDir * 0.12, SW_Y + 3.85, zCenter, darkSlateMat);
      const sPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(signW, 1.02)), sMat);
      sPlane.position.set(faceX + outDir * 0.22, SW_Y + 3.85, zCenter);
      sPlane.rotation.y = side === 'WEST' ? Math.PI / 2 : -Math.PI / 2;
      northHorizon.add(sPlane);
    }
  };

  // --- EAST SIDE (x = -29.8 .. -17.0, facing West toward Jl. Dipati Ukur) ---
  // Relocate both infill shops to the former Tomoro lot.
  addBandungShophouse('EAST', -190.3, 5.0, 7.8, warmFacadeMat, roofRedMat, orangeAccentMat, rollingDoorMats[3], {
    bg: '#7c2d12',
    border: '#fbbf24',
    title: 'KOPI DIPATI • WARKOP BANDUNG',
    sub: 'ES KOPI SUSU • ROTI BAKAR',
    fg: '#fef3c7',
    subFg: '#fde68a',
  });

  addBandungShophouse('EAST', TOKO_BUKU_CENTER_Z, 10.75, 8.2, sageFacadeMat, roofDarkMat, unikomBlueMat, rollingDoorMats[2], {
    bg: '#0f172a',
    border: '#38bdf8',
    title: 'TOKO BUKU & ATK UNPAD • DU',
    sub: 'BUKU KULIAH • ALAT TULIS • FOTOKOPI',
    fg: '#ffffff',
    subFg: '#bae6fd',
  });

  // From the street, Tomoro sits immediately to the left of Indomaret DU 95.
  const tomoroCoffee = buildTomoroCoffeeBuilding({ groundY: SW_Y });
  northHorizon.add(tomoroCoffee.group);

  // 4) 1:1 Photo-detailed THE RARAY Sae & Four C's Cafe & Eatery directly across from LaundryDay (z = -194.0 .. -216.0)
  const raraySaeFourCs = buildRaraySaeFourCsBuilding({ groundY: SW_Y });
  northHorizon.add(raraySaeFourCs.group);

  // 4B) North colonial white-fenced garden residence bridging RaraySae (-216.0) seamlessly into BetuahOppositeEstate (-228.0)
  addBox(northHorizon, 0.24, 0.68, 12.0, -29.8, SW_Y + 0.34, -222.0, whiteMat);
  addBox(northHorizon, 0.08, 0.08, 12.0, -29.8, SW_Y + 1.56, -222.0, whiteMat);
  addBox(northHorizon, 0.08, 0.08, 12.0, -29.8, SW_Y + 0.92, -222.0, whiteMat);
  for (let cfz = -227.7; cfz <= -216.2; cfz += 0.32) {
    addBox(northHorizon, 0.04, 1.05, 0.04, -29.8, SW_Y + 1.18, cfz, whiteMat);
  }
  addBox(northHorizon, 7.6, 5.2, 11.2, -21.2, SW_Y + 2.6, -222.0, creamFacadeMat);
  addBox(northHorizon, 8.2, 0.55, 11.6, -21.2, SW_Y + 5.45, -222.0, roofRedMat);
  for (const cwz of [-225.0, -222.0, -219.0]) {
    addBox(northHorizon, 0.14, 1.65, 1.8, -25.04, SW_Y + 2.6, cwz, glassShopMat);
  }
  // 5) 1:1 Photo-detailed East-side Colonial White Villa & Lush Tropical Garden Estate directly across from Warmindo Betuah (z = -228 .. -268)
  const betuahOppositeEstate = buildBetuahOppositeEstate({ groundY: SW_Y });
  northHorizon.add(betuahOppositeEstate.group);

  // East North shophouse bridging BetuahOppositeEstate (-268.0) seamlessly into WhiteVilla (-276.8)
  addBandungShophouse('EAST', -272.2, 8.4, 9.8, sageFacadeMat, roofDarkMat, orangeAccentMat, rollingDoorMats[1], {
    bg: '#14532d',
    border: '#86efac',
    title: 'WARUNG NASI & ES KELAPA DU',
    sub: 'NASI TIMBEL • AYAM BAKAR • ES KELAPA MUDA',
    fg: '#ffffff',
    subFg: '#fef08a',
  });

  // --- WEST SIDE (x = -47.2 .. -59.5, facing East — 1:1 PHOTO-EXACT ROW FROM WARKOP SUKA RASA TO WARMINDO BETUAH & AKHBAR PRINTING!) ---
  const northToBetuahRow = buildDipatiUkurNorthToBetuahRow({ groundY: SW_Y });
  northHorizon.add(northToBetuahRow.group);

  // --- WORLD-SPACE CONTINUATION FROM AKHBAR PRINT TO ITHB & KAMPUS HARAPAN BANGSA (world z = -252.8 .. -370.5) ---
  const akhbarToIthbRow = buildAkhbarToIthbRow({ groundY: SW_Y });
  staticGroup.add(akhbarToIthbRow.group);

  // --- WORLD-SPACE EAST-SIDE YAMAHA SENTRA ANUGRAH MOTOR & CLASSIC WHITE VILLA DIRECTLY ACROSS FROM MARTABAK MERTUA ---
  const yamahaSentraRow = buildYamahaSentraAnugrahRow({ groundY: SW_Y });
  staticGroup.add(yamahaSentraRow.group);

  // --- WORLD-SPACE EAST-SIDE BROTHER CHANG (NO. 73) & FORE COFFEE DIRECTLY ACROSS FROM ITHB ---
  const brotherChangRow = buildBrotherChangRow({
    groundY: SW_Y, loadExternalModels, streetDetail: options.streetDetail,
  });
  staticGroup.add(brotherChangRow.group);

  // --- WORLD-SPACE CONTINUATION FROM ITHB SOUTH END TO INDOMARET 80A, VILOUR 76A & MAKARONI NGEHE (world z = -370 .. -432) ---
  const ithbToMakaroniRow = buildIthbToMakaroniNgeheRow({
    groundY: SW_Y, loadExternalModels, streetDetail: options.streetDetail,
  });
  staticGroup.add(ithbToMakaroniRow.group);

  // --- WORLD-SPACE HOTEL NEO DIPATIUKUR (by ASTON) IMMEDIATELY SOUTH OF MAKARONI NGEHE (world z = -424 .. -479) ---
  const neoHotel = buildNeoHotelDipatiUkur({ groundY: SW_Y });
  staticGroup.add(neoHotel.group);

  // --- WORLD-SPACE ZERO SCALE, PASTEUR TRANS GLASS ARCADE & JL. SEKELOA CORNER JUNCTION (world z = -470 .. -545) ---
  const neoToSekeloaRow = buildNeoToSekeloaRow({ groundY: SW_Y, loadExternalModels, streetDetail: options.streetDetail });
  staticGroup.add(neoToSekeloaRow.group);

  // --- WORLD-SPACE JL. SEKELOA TO GRAHA 68, VAPEBOSS & OPTIK RIZKI EYE+ (world z = -528 .. -600) ---
  const sekeloaToRizkiEyeRow = buildSekeloaToRizkiEyeRow({
    groundY: SW_Y, loadExternalModels, streetDetail: options.streetDetail,
  });
  staticGroup.add(sekeloaToRizkiEyeRow.group);

  // --- WORLD-SPACE SIMPANG DAGO EAST CURVE: HERITAGE HOUSE, ALMAZ FRIED CHICKEN, DAYTRANS & WARUNG KOPI ABAH ---
  const almazDayTransRow = buildAlmazDayTransRow({ groundY: SW_Y });
  staticGroup.add(almazDayTransRow.group);

  // --- WORLD-SPACE SIMPANG DAGO EAST CURVE: MIE AYAM GODAGO, CIRCLE K, LINTAS SHUTTLE & SIMPANG DAGO CORNER ---
  const circleKLintasRow = buildCircleKLintasSimpangDagoRow({ groundY: SW_Y });
  staticGroup.add(circleKLintasRow.group);

  // --- WORLD-SPACE SIMPANG DAGO WEST OUTER CURVE: WARTEG, BHISA, PASTEUR TRANS, KING, PUSAT GADAI & RINDU 99 ---
  const simpangWestNorthRow = buildSimpangDagoWestNorthRow({ groundY: SW_Y });
  staticGroup.add(simpangWestNorthRow.group);

  // --- WORLD-SPACE SIMPANG DAGO WEST OUTER CURVE: VILLA PARFUM, TIGA PUTRA, SAJI RASA, DU MOTOR & BENGKEL MIZZLE ---
  const simpangWestSouthRow = buildSimpangDagoWestSouthRow({ groundY: SW_Y });
  staticGroup.add(simpangWestSouthRow.group);

  // --- GPU-INSTANCED CC0 PBR STREET PROPS (convex mirrors, fire hydrants, benches, potted plants, bollards, AC outdoor units) ---
  const glbStreetProps = buildDipatiUkurStreetProps({ groundY: SW_Y, shiftX: DIPATI_UKUR_SHIFT_X });
  dynamicGroup.add(glbStreetProps.group);

  // 2) REAL 3D WARMINDO BETUAH LOT (z = -264.2 .. -253.8, center z = -259.0 — EXACT 140m North of UNIKOM Smart Building exit -119.0!)
  //    Left completely open here because the real full 3D Warmindo Betuah venue (BetuahBuilder.ts) mounts directly onto this exact lot in the same seamless world!
  //    (Old z = -285 end-of-road horizon wall removed so Jl. Dipati Ukur extends seamlessly south into the full Bandung road network!)
  void betuahEmeraldMat;
  void betuahCreamMat;
  streetFurnGroup.add(northHorizon);

  // =========================================================================
  // 9D. JL. RADEN PATAH EAST-BRANCHING SIDE STREET (SEJAJAR 1:1 OPPOSITE UNIKOM OUT RAMP, center z = -119.2!)
  //     Green street-name sign, raised yellow-black portal barrier gate,
  //     DIMSUM RAOS & NASI KUNING carts, flanking Bandung architecture & horizon!
  // =========================================================================
  const radenPatahGroup = new THREE.Group();
  radenPatahGroup.name = 'DipatiUkurJlRadenPatahBranch';

  // 1) Green Indonesian Street-Name Sign ("JL. RADEN PATAH / KEC. COBLONG • BANDUNG") on North-West corner (z = -124.6)
  const rpSignPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.038, 2.7, 8)),
    silverPoleMat
  );
  rpSignPole.position.set(-30.4, SW_Y + 1.35, -124.6);
  radenPatahGroup.add(rpSignPole);
  const rpSignMat = makeSignMat(
    '#15803d',
    '#ffffff',
    'JL. RADEN PATAH',
    'KEC. COBLONG • BANDUNG',
    '#ffffff',
    '#dcfce7',
    512,
    176
  );
  addBox(radenPatahGroup, 1.12, 0.36, 0.05, -30.4, SW_Y + 2.55, -124.6, darkSlateMat);
  const rpSignFront = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.08, 0.32)), rpSignMat);
  rpSignFront.position.set(-30.4, SW_Y + 2.55, -124.57);
  const rpSignBack = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.08, 0.32)), rpSignMat);
  rpSignBack.position.set(-30.4, SW_Y + 2.55, -124.63);
  rpSignBack.rotation.y = Math.PI;
  radenPatahGroup.add(rpSignFront, rpSignBack);

  // 2) Iconic Raised Yellow-and-Black Striped Portal Barrier Gate ("Portal Jalan", Photo 2!)
  const rpPortalGroup = new THREE.Group();
  rpPortalGroup.name = 'JlRadenPatahPortalBarrier';
  const portalBlackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.52, metalness: 0.45 })
  );
  // North curb steel hinge stanchion & counterbalance housing (z = -123.9)
  addBox(rpPortalGroup, 0.36, 1.28, 0.36, -23.5, SW_Y + 0.64, -123.9, darkSlateMat, undefined, true);
  addBox(rpPortalGroup, 0.46, 0.22, 0.46, -23.5, SW_Y + 0.11, -123.9, plainConcreteMat);
  // South curb steel receiver fork post (z = -114.5)
  addBox(rpPortalGroup, 0.2, 1.18, 0.2, -23.5, SW_Y + 0.59, -114.5, darkSlateMat, undefined, true);
  addBox(rpPortalGroup, 0.26, 0.22, 0.32, -23.5, SW_Y + 1.18, -114.5, binYellowMat);
  // 8.8m alternating yellow-and-black striped tubular boom arm raised upward at ~39 deg across the road
  const portalPivot = new THREE.Group();
  portalPivot.position.set(-23.5, SW_Y + 1.02, -123.9);
  portalPivot.rotation.x = -0.68;
  const boomSegGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.46, 10));
  boomSegGeo.rotateX(Math.PI / 2);
  for (let s = 0; s < 19; s += 1) {
    const seg = new THREE.Mesh(boomSegGeo, s % 2 === 0 ? binYellowMat : portalBlackMat);
    seg.position.set(0, 0, 0.23 + s * 0.46);
    portalPivot.add(seg);
  }
  const counterStub = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.95, 10)).rotateX(Math.PI / 2),
    portalBlackMat
  );
  counterStub.position.set(0, 0, -0.45);
  portalPivot.add(counterStub);
  rpPortalGroup.add(portalPivot);
  radenPatahGroup.add(rpPortalGroup);

  // 3) Roadside Food Carts (Photos 1 & 2, ZERO people)
  const dimsumGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.62, metalness: 0.08 })
  );
  const nasiBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.52, metalness: 0.14 })
  );
  const cartWheelGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 12));

  // 3A. North corner: Dark-green & gold "DIMSUM RAOS" cart + folding prep table (Photo 2 left, z = -124.65)
  const dimsumCart = new THREE.Group();
  dimsumCart.position.set(-27.2, SW_Y, -124.65);
  addBox(dimsumCart, 1.85, 0.96, 0.86, 0, 0.68, 0, dimsumGreenMat, undefined, true);
  addBox(dimsumCart, 1.38, 0.68, 0.78, -0.1, 1.5, 0, glassShopMat);
  addBox(dimsumCart, 2.15, 0.14, 1.18, 0, 2.02, 0, dimsumGreenMat, undefined, true);
  for (const wx of [-0.62, 0.62]) {
    const wh = new THREE.Mesh(cartWheelGeo, darkSlateMat);
    wh.rotation.x = Math.PI / 2;
    wh.position.set(wx, 0.24, 0.44);
    dimsumCart.add(wh);
  }
  const dimsumFasciaMat = makeSignMat(
    '#14532d',
    '#f59e0b',
    'DIMSUM RAOS',
    'DIMSUM MENTAI • KHAS BANDUNG',
    '#fbbf24',
    '#fef3c7',
    384,
    128
  );
  const dimsumFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.72, 0.54)), dimsumFasciaMat);
  dimsumFace.position.set(0, 0.72, 0.44);
  dimsumCart.add(dimsumFace);
  const dimsumSide = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.76, 0.52)), dimsumFasciaMat);
  dimsumSide.position.set(-0.935, 0.72, 0);
  dimsumSide.rotation.y = -Math.PI / 2;
  dimsumCart.add(dimsumSide);
  addBox(dimsumCart, 1.15, 0.05, 0.62, -1.68, 0.76, -0.04, whiteMat);
  for (const [lx, lz] of [
    [-2.2, -0.28],
    [-1.16, -0.28],
    [-2.2, 0.2],
    [-1.16, 0.2],
  ] as const) {
    addBox(dimsumCart, 0.04, 0.76, 0.04, lx, 0.38, lz, silverPoleMat);
  }
  radenPatahGroup.add(dimsumCart);

  // 3B. South corner: Bright-blue "NASI KUNING AYAM GORENG" cart (Photo 2 right, z = -113.7)
  const nasiCart = new THREE.Group();
  nasiCart.position.set(-25.8, SW_Y, -113.7);
  addBox(nasiCart, 1.78, 0.94, 0.88, 0, 0.68, 0, nasiBlueMat, undefined, true);
  addBox(nasiCart, 1.32, 0.66, 0.8, 0, 1.48, 0, glassShopMat);
  addBox(nasiCart, 2.08, 0.14, 1.24, 0, 1.98, 0, blueUmbrellaMat, undefined, true);
  for (const wx of [-0.58, 0.58]) {
    const wh = new THREE.Mesh(cartWheelGeo, darkSlateMat);
    wh.rotation.x = Math.PI / 2;
    wh.position.set(wx, 0.24, -0.45);
    nasiCart.add(wh);
  }
  const nasiSignMat = makeSignMat(
    '#1d4ed8',
    '#93c5fd',
    'NASI KUNING',
    'AYAM GORENG • LONTONG SAYUR',
    '#ffffff',
    '#fde047',
    384,
    128
  );
  const nasiFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.66, 0.56)), nasiSignMat);
  nasiFace.position.set(0, 0.74, -0.45);
  nasiFace.rotation.y = Math.PI;
  nasiCart.add(nasiFace);
  radenPatahGroup.add(nasiCart);

  // 3C. South-West mouth corner: Warm wood & cream "TELOR GULUNG" cart (Photo 1 left, z = -113.85)
  const telorCart = new THREE.Group();
  telorCart.position.set(-29.1, SW_Y, -113.85);
  addBox(telorCart, 1.45, 0.92, 0.82, 0, 0.66, 0, woodMat, undefined, true);
  addBox(telorCart, 1.15, 0.62, 0.72, 0, 1.44, 0, glassShopMat);
  addBox(telorCart, 1.72, 0.12, 1.08, 0, 1.9, 0, blueUmbrellaMat, undefined, true);
  const telorSignMat = makeSignMat(
    '#fef3c7',
    '#b45309',
    'TELOR GULUNG',
    'SOSIS • SEMPOL • BANDUNG',
    '#9a3412',
    '#1f2937',
    384,
    112
  );
  const telorFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.36, 0.44)), telorSignMat);
  telorFace.position.set(0, 0.74, -0.42);
  telorFace.rotation.y = Math.PI;
  telorCart.add(telorFace);
  radenPatahGroup.add(telorCart);

  // 4) Potted curb planter boxes along South inner curb (Photo 2 right, matching botanical leaf clusters at z = -113.45!)
  for (let px = -20.0; px <= -10.0; px += 1.45) {
    addBox(radenPatahGroup, 0.42, 0.36, 0.42, px, SW_Y + 0.18, -113.45, binYellowMat);
    addBox(radenPatahGroup, 0.44, 0.08, 0.44, px, SW_Y + 0.36, -113.45, darkSlateMat);
  }

  // Leave the first stretch of the north frontage to Richeese and its
  // tile-roofed neighbour. The following shops still end at x = 18.5.
  const rpConcreteNorthMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c636b, roughness: 0.97, metalness: 0 })
  );
  addBox(radenPatahGroup, 18.5, 11.4, 12, 9.25, SW_Y + 5.7, -132.4, rpConcreteNorthMat, undefined, true);
  addBox(radenPatahGroup, 18.8, 0.55, 12.3, 9.25, SW_Y + 11.65, -132.4, roofDarkMat);
  for (let wx = 2.3; wx < 18.5; wx += 4.6) {
    addBox(radenPatahGroup, 0.46, 11.2, 0.36, wx - 2.2, SW_Y + 5.6, -126.32, plainConcreteMat);
    addBox(radenPatahGroup, 3.4, 2.35, 0.14, wx, SW_Y + 2.4, -126.36, glassShopMat);
    addBox(radenPatahGroup, 3.4, 2.2, 0.14, wx, SW_Y + 6.1, -126.36, glassShopMat);
    addBox(radenPatahGroup, 3.4, 2.0, 0.14, wx, SW_Y + 9.4, -126.36, glassShopMat);
  }

  // 5B. (Old low white-stucco guard/kiosk wall at x = -26.2..-20.6, z = -112.9 removed — replaced 1:1 by JackalHolidaysBuilder!)

  // 5C. South side tall white/cream multi-story commercial building behind the end of the Jackal terminal (x = 9.65..18.5)
  addBox(radenPatahGroup, 8.85, 13.2, 12.0, 14.075, SW_Y + 6.6, -106.0, whiteMat, undefined, true);
  addBox(radenPatahGroup, 9.25, 0.65, 12.4, 14.075, SW_Y + 13.5, -106.0, roofDarkMat);
  for (let sy = 3.2; sy <= 10.6; sy += 3.5) {
    addBox(radenPatahGroup, 9.05, 0.24, 0.34, 14.075, SW_Y + sy - 1.4, -111.98, plainConcreteMat);
    for (let sx = 11.9; sx <= 16.4; sx += 4.5) {
      addBox(radenPatahGroup, 2.5, 1.65, 0.12, sx, SW_Y + sy, -112.02, glassShopMat);
    }
  }

  // (Old East horizon backdrop house at x = +25.5 removed so Jl. Raden Patah continues seamlessly into the full Bandung road network!)
  streetFurnGroup.add(radenPatahGroup);

  staticGroup.add(streetFurnGroup);

  // =========================================================================
  // 10. CURBSIDE PARKED REALISTIC 3D GLB CARS ALONG JL. DIPATI UKUR
  // =========================================================================
  const parkedCarsGroup = new THREE.Group();
  parkedCarsGroup.name = 'DipatiUkurParkedCars';
  parkedCarsGroup.position.x = DIPATI_UKUR_SHIFT_X;
  const curbsideCarManager = createOpenSourceCarManager();
  const parkedSpecs: Array<{
    x: number;
    z: number;
    rotY: number;
    variant: OpenSourceCarVariant;
    bodyHex: number;
    targetLength: number;
  }> = [
    // Real-life single black MPV parked by North fence corner beside Warung Nasi SPG (keeping rest of open lot empty!)
    { x: -50.2, z: -15.8, rotY: Math.PI / 2 - 0.08, variant: 'MPV', bodyHex: 0x181c22, targetLength: 4.35 },
    // Face the road through the SPG gate opening (z -13.8 to -8.2).
    { x: -51, z: -11, rotY: Math.PI / 2, variant: 'CALYA', bodyHex: 0xa10c17, targetLength: 4.07 },
    // Street-View reference: Black sedan parked neatly at East curb beside UNIKOM zebra crossing (clear of active Southbound lanes!)
    { x: -33.05, z: -60.2, rotY: 0, variant: 'SEDAN', bodyHex: 0x16191f, targetLength: 4.35 },
    // Photo 1 right: Dark-charcoal SUV parked neatly along North-West mouth edge of shifted Jl. Raden Patah (center z = -119.2)
    { x: -27.8, z: -122.4, rotY: -Math.PI / 2 - 0.14, variant: 'SUV', bodyHex: 0x262a31, targetLength: 4.45 },
    // Narrowed Forklik side alley (z = -63.8..-59.0): white hatchback parked snugly in the left/North lane
    { x: -20.4, z: -62.55, rotY: Math.PI / 2 - 0.04, variant: 'MPV', bodyHex: 0xf1f5f9, targetLength: 3.9 },
  ];
  for (const ps of parkedSpecs) {
    const carRoot = new THREE.Group();
    carRoot.name = 'DipatiUkurParked-' + ps.variant;
    carRoot.position.set(ps.x, ps.variant === 'CALYA' ? SW_Y + 0.01 : Y + 0.02, ps.z);
    carRoot.rotation.y = ps.rotY;

    const fallbackGroup = new THREE.Group();
    const fbPaint = trackMat(
      new THREE.MeshStandardMaterial({ color: ps.bodyHex, roughness: 0.35, metalness: 0.3 })
    );
    addBox(fallbackGroup, 1.72, 0.62, ps.targetLength * 0.92, 0, 0.56, 0, fbPaint);
    addBox(fallbackGroup, 1.5, 0.54, ps.targetLength * 0.5, 0, 1.12, -0.15, fbPaint);
    addBox(fallbackGroup, 1.54, 0.42, ps.targetLength * 0.44, 0, 1.12, -0.15, glassShopMat);
    carRoot.add(fallbackGroup);
    parkedCarsGroup.add(carRoot);

    curbsideCarManager.registerSlot({
      carRoot,
      fallbackGroup,
      variant: ps.variant,
      bodyHex: ps.bodyHex,
      targetLength: ps.targetLength,
      castShadow: false,
      drivable: true,
    });
  }
  const dynamicSubtrees: THREE.Object3D[] = [
    unikommart.suvSlot.carRoot,
    unikommart.interiorAssetsGroup,
  ];
  curbsideCarManager.registerSlot({
    carRoot: unikommart.suvSlot.carRoot,
    fallbackGroup: unikommart.suvSlot.fallbackGroup,
    variant: 'SEDAN',
    bodyHex: 0xd4d8de,
    targetLength: 4.35,
    castShadow: false,
    drivable: true,
  });
  const zoneParkedCarRoots: THREE.Object3D[] = [];
  for (const extraCar of unikommart.extraCarSlots) {
    dynamicSubtrees.push(extraCar.carRoot);
    zoneParkedCarRoots.push(extraCar.carRoot);
    curbsideCarManager.registerSlot({
      carRoot: extraCar.carRoot,
      fallbackGroup: extraCar.fallbackGroup,
      variant: extraCar.variant,
      bodyHex: extraCar.bodyHex,
      targetLength: extraCar.targetLength,
      castShadow: false,
      drivable: true,
    });
  }
  for (const mCar of unikomBuildings.miracleCarSlots) {
    dynamicSubtrees.push(mCar.carRoot);
    zoneParkedCarRoots.push(mCar.carRoot);
    curbsideCarManager.registerSlot({
      carRoot: mCar.carRoot,
      drivable: true,
      fallbackGroup: mCar.fallbackGroup,
      variant: mCar.variant,
      bodyHex: mCar.bodyHex,
      targetLength: mCar.targetLength,
      castShadow: false,
    });
  }
  for (const bCar of unikomBuildings.smartBasementCarSlots) {
    dynamicSubtrees.push(bCar.carRoot);
    curbsideCarManager.registerSlot({
      carRoot: bCar.carRoot,
      fallbackGroup: bCar.fallbackGroup,
      variant: bCar.variant,
      bodyHex: bCar.bodyHex,
      targetLength: bCar.targetLength,
      castShadow: false,
      drivable: true,
    });
  }
  for (const rCar of [
    ...oppositeSmartBlock.carSlots,
    ...richeeseFactory.carSlots,
    ...hitsRadioAnnex.carSlots,
    ...hitsRadioMain.carSlots,
    ...northToBetuahRow.carSlots,
    ...akhbarToIthbRow.carSlots,
    ...yamahaSentraRow.carSlots,
    ...brotherChangRow.carSlots,
    ...ithbToMakaroniRow.carSlots,
    ...neoHotel.carSlots,
    ...neoToSekeloaRow.carSlots,
    ...sekeloaToRizkiEyeRow.carSlots,
    ...almazDayTransRow.carSlots,
    ...circleKLintasRow.carSlots,
    ...simpangWestNorthRow.carSlots,
    ...simpangWestSouthRow.carSlots,
  ]) {
    dynamicSubtrees.push(rCar.carRoot);
    zoneParkedCarRoots.push(rCar.carRoot);
    curbsideCarManager.registerSlot({
      carRoot: rCar.carRoot,
      fallbackGroup: rCar.fallbackGroup,
      variant: rCar.variant,
      bodyHex: rCar.bodyHex,
      targetLength: rCar.targetLength,
      castShadow: false,
      drivable: true,
    });
  }
  const curbsideBikeManager = createOpenSourceMotorcycleManager('street');
  // Parked Bandung scooters lining Jl. Raden Patah South & North curbs + real 3D GLB green Ojol scooter at Titik Jemput Ojol
  const radenPatahBikeSpecs: Array<{
    x: number;
    y: number;
    z: number;
    rotY: number;
    variant: 'MATIC' | 'MAXI' | 'SCOOPY_RETRO';
    bodyHex: number;
    helmetHex?: number;
  }> = [
    { x: -28.2, y: Y + 0.02, z: -115.0, rotY: -Math.PI * 0.32, variant: 'MATIC', bodyHex: 0x1f2937 },
    { x: -26.5, y: Y + 0.02, z: -115.1, rotY: -Math.PI * 0.28, variant: 'SCOOPY_RETRO', bodyHex: 0x991b1b },
    { x: -24.8, y: Y + 0.02, z: -115.0, rotY: -Math.PI * 0.35, variant: 'MAXI', bodyHex: 0x334155 },
    { x: -28.6, y: Y + 0.02, z: -123.3, rotY: Math.PI * 0.68, variant: 'MATIC', bodyHex: 0x111827 },
    // 6 parked Bandung scooters lined up behind the rear-left pipe rail of UnikomNorthParkingGapLot (Photo 1 & 2)
    { x: -65.2, y: SW_Y + 0.02, z: -5.8, rotY: Math.PI * 0.5 + 0.12, variant: 'MATIC', bodyHex: 0x1f2937 },
    { x: -65.1, y: SW_Y + 0.02, z: -4.7, rotY: Math.PI * 0.5 - 0.08, variant: 'SCOOPY_RETRO', bodyHex: 0xb91c1c },
    { x: -65.25, y: SW_Y + 0.02, z: -3.5, rotY: Math.PI * 0.5 + 0.06, variant: 'MAXI', bodyHex: 0x111827 },
    { x: -65.15, y: SW_Y + 0.02, z: -2.4, rotY: Math.PI * 0.5 - 0.1, variant: 'MATIC', bodyHex: 0x334155 },
    { x: -65.2, y: SW_Y + 0.02, z: -1.1, rotY: Math.PI * 0.5 + 0.14, variant: 'SCOOPY_RETRO', bodyHex: 0xe2e8f0 },
    { x: -65.15, y: SW_Y + 0.02, z: 0.1, rotY: Math.PI * 0.5 - 0.05, variant: 'MATIC', bodyHex: 0x1e293b },
    // 2 dark matte scooters parked snugly along the left corrugated wall of Gang Kecil North of UNIKOM OUT totem (Photos 1 & 2)
    { x: -50.25, y: SW_Y + 0.02, z: -125.08, rotY: -Math.PI * 0.5 + 0.22, variant: 'MATIC', bodyHex: 0x111827 },
    { x: -51.95, y: SW_Y + 0.02, z: -125.05, rotY: -Math.PI * 0.5 + 0.18, variant: 'MAXI', bodyHex: 0x18181b },
    // 6 textured 3D GLB motorcycles parked in front of Eatery Bay & Harald Barbershop (replaces blocky box bikes!)
    { x: -48.55, y: SW_Y + 0.02, z: -129.8, rotY: Math.PI * 0.5 - 0.18, variant: 'MATIC', bodyHex: 0x1f2937 },
    { x: -48.45, y: SW_Y + 0.02, z: -131.5, rotY: Math.PI * 0.5 - 0.22, variant: 'SCOOPY_RETRO', bodyHex: 0x991b1b },
    { x: -48.5, y: SW_Y + 0.02, z: -132.45, rotY: Math.PI * 0.5 - 0.16, variant: 'MATIC', bodyHex: 0x334155 },
    { x: -48.45, y: SW_Y + 0.02, z: -133.35, rotY: Math.PI * 0.5 - 0.25, variant: 'SCOOPY_RETRO', bodyHex: 0xe5e7eb },
    { x: -48.55, y: SW_Y + 0.02, z: -134.25, rotY: Math.PI * 0.5 - 0.2, variant: 'MAXI', bodyHex: 0x1e293b },
    { x: -47.95, y: SW_Y + 0.02, z: -133.85, rotY: Math.PI * 0.5 - 0.42, variant: 'MAXI', bodyHex: 0x65a30d },
    // 2 scooters parked under the messy utility pole / NSP staircase base (Photo 1 bottom)
    { x: -47.45, y: SW_Y + 0.02, z: -137.35, rotY: -Math.PI * 0.5 + 0.25, variant: 'MATIC', bodyHex: 0x991b1b },
    { x: -47.45, y: SW_Y + 0.02, z: -138.35, rotY: -Math.PI * 0.5 - 0.12, variant: 'SCOOPY_RETRO', bodyHex: 0x18181b },
    // 5 parked Bandung scooters lined up nose-in along the front curb of Warkop Suka Rasa with helmets & open walk-in entrance gap (Photos 3 & 4)
    { x: -47.48, y: SW_Y + 0.02, z: -142.35, rotY: -Math.PI * 0.5 + 0.14, variant: 'MATIC', bodyHex: 0x18181b, helmetHex: 0xf8fafc },
    { x: -47.48, y: SW_Y + 0.02, z: -143.1, rotY: -Math.PI * 0.5 - 0.08, variant: 'MAXI', bodyHex: 0x1e293b, helmetHex: 0x18181b },
    { x: -47.48, y: SW_Y + 0.02, z: -143.8, rotY: -Math.PI * 0.5 + 0.1, variant: 'MATIC', bodyHex: 0x1d4ed8, helmetHex: 0x451a03 },
    { x: -47.48, y: SW_Y + 0.02, z: -145.45, rotY: -Math.PI * 0.5 - 0.12, variant: 'SCOOPY_RETRO', bodyHex: 0x334155, helmetHex: 0xe2e8f0 },
    { x: -47.48, y: SW_Y + 0.02, z: -146.2, rotY: -Math.PI * 0.5 + 0.06, variant: 'MATIC', bodyHex: 0x111827, helmetHex: 0x111827 },
  ];
  const radenPatahBikesGroup = new THREE.Group();
  radenPatahBikesGroup.name = 'DipatiUkurCurbsideBikesBatchGroup';
  parkedCarsGroup.add(radenPatahBikesGroup);
  const helmetShellGeo = trackGeo(new THREE.SphereGeometry(0.135, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.64));
  const helmetVisorGeo = trackGeo(new THREE.CylinderGeometry(0.138, 0.142, 0.068, 10, 1, true, -Math.PI * 0.42, Math.PI * 0.84));
  const helmetVisorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.16, metalness: 0.55, side: THREE.DoubleSide })
  );
  // The curbside bike lot hangs at z = 0 with its bikes at world positions, so it needs its own z range for culling
  let curbsideBikesMinZ = Infinity;
  let curbsideBikesMaxZ = -Infinity;
  for (const bs of radenPatahBikeSpecs) {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(bs.x, bs.y, bs.z);
    bikeRoot.rotation.y = bs.rotY;
    const fallbackGroup = new THREE.Group();
    const bPaint = trackMat(
      new THREE.MeshStandardMaterial({ color: bs.bodyHex, roughness: 0.4, metalness: 0.24 })
    );
    addBox(fallbackGroup, 0.42, 0.52, 1.55, 0, 0.56, 0, bPaint);
    addBox(fallbackGroup, 0.54, 0.08, 0.12, 0, 1.02, 0.46, darkSlateMat);
    bikeRoot.add(fallbackGroup);
    if (bs.helmetHex !== undefined) {
      const helmetMat = trackMat(
        new THREE.MeshStandardMaterial({ color: bs.helmetHex, roughness: 0.26, metalness: 0.18 })
      );
      const helmetGrp = new THREE.Group();
      helmetGrp.position.set(0.18, 1.09, 0.42);
      helmetGrp.rotation.set(0.16, 0.45, -0.22);
      const shell = new THREE.Mesh(helmetShellGeo, helmetMat);
      const visor = new THREE.Mesh(helmetVisorGeo, helmetVisorMat);
      visor.position.y = -0.015;
      helmetGrp.add(shell, visor);
      bikeRoot.add(helmetGrp);
    }
    radenPatahBikesGroup.add(bikeRoot);
    curbsideBikesMinZ = Math.min(curbsideBikesMinZ, bs.z);
    curbsideBikesMaxZ = Math.max(curbsideBikesMaxZ, bs.z);
    curbsideBikeManager.registerSlot({
      bikeRoot,
      fallbackGroup,
      variant: bs.variant,
      bodyHex: bs.bodyHex,
      leanZ: 0.08,
      castShadow: false,
    });
  }
  for (const bSlot of [
    ...unikommart.bikeSlots,
    ...unikomBuildings.miracleBikeSlots,
    ...unikomBuildings.miracleExtraBikeSlots,
    ...warungSpg.bikeSlots,
    ...oppositeSmartBlock.bikeSlots,
    ...richeeseFactory.bikeSlots,
    ...indomaretDipatiUkur.bikeSlots,
    ...northToBetuahRow.bikeSlots,
    ...akhbarToIthbRow.bikeSlots,
    ...yamahaSentraRow.bikeSlots,
    ...brotherChangRow.bikeSlots,
    ...ithbToMakaroniRow.bikeSlots,
    ...neoHotel.bikeSlots,
    ...neoToSekeloaRow.bikeSlots,
    ...sekeloaToRizkiEyeRow.bikeSlots,
    ...almazDayTransRow.bikeSlots,
    ...circleKLintasRow.bikeSlots,
    ...simpangWestNorthRow.bikeSlots,
    ...simpangWestSouthRow.bikeSlots,
    ...raraySaeFourCs.bikeSlots,
    ...tomoroCoffee.bikeSlots,
    ...(kampusDagoFront.bikeSlots ?? []),
    ...(masjidSouthKiosks.bikeSlots ?? []),
    ...(oppositeKiosks.bikeSlots ?? []),
  ]) {
    dynamicSubtrees.push(bSlot.bikeRoot);
    curbsideBikeManager.registerSlot({
      bikeRoot: bSlot.bikeRoot,
      fallbackGroup: bSlot.fallbackGroup,
      variant: bSlot.variant,
      bodyHex: bSlot.bodyHex,
      leanZ: bSlot.leanZ,
      castShadow: false,
    });
  }
  const assetsReadyPromiseNeeded = true;
  void assetsReadyPromiseNeeded;
  dynamicGroup.add(parkedCarsGroup);

  // =========================================================================
  // 11. ANIMATED JL. DIPATI UKUR TRAFFIC (REALISTIC GLB ANGKOT & CARS)
  //     Flows continuously straight along Jl. Dipati Ukur past Kampus Dago & UNIKOM!
  // =========================================================================
  const duTrafficGroup = new THREE.Group();
  duTrafficGroup.name = 'DipatiUkurAnimatedTraffic';
  const trafficAgents: TrafficAgent[] = [];
  const duTireGeo = trackGeo(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12));
  const duRimGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 10));
  const duTireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.9 }));
  const duRimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.72 }));
  const duAngkotBodyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0d8a55, roughness: 0.44, metalness: 0.18 }));
  const duAngkotSideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: angkotSideTex ?? undefined,
      roughness: 0.42,
      metalness: 0.16,
    })
  );
  const duPlateYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }));
  const duHeadlightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xffedc9, emissiveIntensity: 1.65 })
  );
  const duTaillightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xef4444, emissiveIntensity: 0.85 })
  );
  const duBrakeGlowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1111, emissiveIntensity: 3.1, roughness: 0.18 })
  );

  const addDipatiVehicle = (
    id: string,
    x: number,
    z: number,
    dirZ: 1 | -1,
    speed: number,
    isAngkot: boolean,
    colorHex: number,
    variant: OpenSourceCarVariant,
    targetLength?: number
  ) => {
    const v = new THREE.Group();
    v.name = id;
    v.position.set(x, Y + 0.02, z);
    v.rotation.y = dirZ === 1 ? 0 : Math.PI;
    const pitchGroup = new THREE.Group();
    v.add(pitchGroup);

    const fallbackGroup = new THREE.Group();
    const wheels: THREE.Mesh[] = [];

    if (isAngkot) {
      const boxMats = [
        duAngkotSideMat,
        duAngkotSideMat,
        duAngkotBodyMat,
        darkSlateMat,
        duAngkotBodyMat,
        duAngkotBodyMat,
      ];
      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.66, 1.44, 3.65)), boxMats);
      body.position.set(0, 1.06, -0.08);
      fallbackGroup.add(body);
      addBox(fallbackGroup, 1.62, 0.72, 0.54, 0, 0.68, 1.92, duAngkotBodyMat);
      addBox(fallbackGroup, 1.66, 0.16, 0.14, 0, 0.44, 2.2, darkSlateMat);
      addBox(fallbackGroup, 0.44, 0.14, 0.05, 0, 0.44, 2.28, duPlateYellowMat);
      addBox(fallbackGroup, 1.48, 0.58, 0.08, 0, 1.38, 1.74, glassShopMat).rotation.x = -0.22;
      for (const lx of [-0.56, 0.56]) {
        addBox(fallbackGroup, 0.24, 0.14, 0.06, lx, 0.66, 2.2, duHeadlightMat);
        addBox(fallbackGroup, 0.22, 0.16, 0.06, lx, 0.72, -1.92, duTaillightMat);
      }
    } else {
      const bodyMat = trackMat(
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.34, metalness: 0.32 })
      );
      addBox(fallbackGroup, 1.78, 0.64, 4.18, 0, 0.6, 0, bodyMat);
      addBox(fallbackGroup, 1.56, 0.56, 2.15, 0, 1.18, -0.18, bodyMat);
      addBox(fallbackGroup, 1.6, 0.44, 1.9, 0, 1.18, -0.18, glassShopMat);
      addBox(fallbackGroup, 1.76, 0.16, 0.14, 0, 0.38, 2.1, darkSlateMat);
      for (const lx of [-0.62, 0.62]) {
        addBox(fallbackGroup, 0.28, 0.13, 0.06, lx, 0.64, 2.11, duHeadlightMat);
        addBox(fallbackGroup, 0.28, 0.14, 0.06, lx, 0.68, -2.11, duTaillightMat);
      }
    }

    for (const wz of [1.26, -1.2]) {
      for (const wx of [-0.84, 0.84]) {
        const w = new THREE.Mesh(duTireGeo, duTireMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.3, wz);
        const rim = new THREE.Mesh(duRimGeo, duRimMat);
        w.add(rim);
        fallbackGroup.add(w);
        wheels.push(w);
      }
    }
    pitchGroup.add(fallbackGroup);

    const brakeLights: THREE.Object3D[] = [];
    for (const lx of [-0.6, 0.6]) {
      const bl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.14, 0.06)), duBrakeGlowMat);
      bl.position.set(lx, 0.68, isAngkot ? -1.94 : -2.12);
      bl.visible = false;
      fallbackGroup.add(bl);
      brakeLights.push(bl);
    }

    const agent: TrafficAgent = {
      id,
      kind: isAngkot ? 'ANGKOT' : 'CAR',
      root: v,
      pitchGroup,
      brakeLights,
      wheels,
      laneX: x,
      dirZ,
      minZ: -266,
      maxZ: 82,
      roadMinX: -44.45 + DIPATI_UKUR_SHIFT_X,
      roadMaxX: -34.05 + DIPATI_UKUR_SHIFT_X,
      cruiseSpeed: speed,
      currentSpeed: speed,
      halfWidth: 0.82,
      halfLength: 2.04,
      hornCooldownSec: 0,
      blockedTimeSec: 0,
      pitchRad: 0,
      vibPhase: Math.abs(z) * 0.19,
      carModel: variant,
      roamCity: true,
    };

    const crashCarId = `du-traffic-${id}`;
    agent.crashCarId = crashCarId;
    agent.onWrapRepair = () => repairWorldCarById(crashCarId);
    curbsideCarManager.registerSlot({
      carRoot: pitchGroup,
      fallbackGroup,
      variant,
      bodyHex: colorHex,
      targetLength: targetLength ?? (isAngkot ? 4.15 : 4.3),
      castShadow: false,
      isTraffic: true,
      crashId: crashCarId,
      onWheelsReady: (pivots) => {
        if (pivots.length > 0) {
          agent.wheels = pivots;
        }
      },
      onFrontSteerPivotsReady: (pivots) => {
        if (pivots.length > 0) {
          agent.frontSteerPivots = pivots;
        }
      },
      onTaillightMaterialReady: (mat) => {
        agent.brakeMaterial = mat;
        agent.brakeLights = [];
      },
    });

    duTrafficGroup.add(v);
    trafficAgents.push(agent);
  };

  addDipatiVehicle('DuTrafficAngkotSouth', -36.8 + DIPATI_UKUR_SHIFT_X, -24, 1, 5.8, true, 0x0d8a55, 'VAN');
  addDipatiVehicle('DuTrafficHiAceRedSouth', -36.8 + DIPATI_UKUR_SHIFT_X, -82, 1, 5.6, false, 0xb91c1c, 'VAN', 4.65);
  addDipatiVehicle('DuTrafficMpvSouthNorth', -36.8 + DIPATI_UKUR_SHIFT_X, -185, 1, 5.7, false, 0x334155, 'MPV');
  addDipatiVehicle('DuTrafficSedanSouth', -36.8 + DIPATI_UKUR_SHIFT_X, 66, 1, 5.8, false, 0xe2e8f0, 'SEDAN');
  addDipatiVehicle('DuTrafficAngkotNorth', -41.8 + DIPATI_UKUR_SHIFT_X, -96, -1, 5.6, true, 0x0d8a55, 'VAN');
  addDipatiVehicle('DuTrafficSedanNorthFar', -41.8 + DIPATI_UKUR_SHIFT_X, -210, -1, 5.8, false, 0xdc2626, 'SEDAN');
  addDipatiVehicle('DuTrafficSuvNorth', -41.8 + DIPATI_UKUR_SHIFT_X, -20, -1, 5.6, false, 0x1e293b, 'SUV');
  dynamicGroup.add(duTrafficGroup);

  // Warmindo Betuah is mounted directly in the same seamless 3D world at z = -259.0 (no separate portal hitbox needed).
  const interactables: THREE.Object3D[] = [];

  // Per-building static batching + Z-distance culling (±105m) so far Dipati Ukur blocks emit 0 draw calls!
  const culledBuildingZones: Array<{
    group: THREE.Object3D;
    minZ: number;
    maxZ: number;
    name: string;
    distanceVisible?: boolean;
  }> = [
    { group: kampusDagoFront.group, minZ: 28, maxZ: 74, name: 'KampusDagoFront' },
    { group: kampusDagoSouthVilla.group, minZ: 58, maxZ: 88, name: 'KampusDagoSouthVilla' },
    { group: masjidSouthKiosks.group, minZ: 7, maxZ: 35, name: 'MasjidSouthKiosks' },
    { group: oppositeKiosks.group, minZ: 30, maxZ: 75, name: 'OppositeKiosks' },
    { group: hitsRadioAnnex.group, minZ: 13, maxZ: 24, name: 'HitsRadioAnnex' },
    // HITS Radio main station (z = 22.8 .. 33.8) used to stay drawn from anywhere on the street: ~73 draw calls even 500m away
    { group: hitsRadioMain.group, minZ: 22, maxZ: 34.5, name: 'HitsRadioMain' },
    { group: masjidBaiturrahman.group, minZ: 2, maxZ: 19, name: 'MasjidBaiturrahman' },
    { group: unikommart.group, minZ: -16, maxZ: 7, name: 'Unikommart' },
    { group: warungSpg.group, minZ: -25, maxZ: -11, name: 'WarungSpg' },
    { group: heritageHouses.group, minZ: -48, maxZ: -13, name: 'HeritageHouses' },
    { group: sppgLebakGede.group, minZ: -61, maxZ: -45, name: 'SppgLebakGede' },
    { group: oppositeSmartBlock.group, minZ: -115, maxZ: -59, name: 'OppositeSmartBlock' },
    { group: radenPatahGroup, minZ: -128, maxZ: -110, name: 'JlRadenPatah' },
    { group: richeeseFactory.group, minZ: -146, maxZ: -124, name: 'RicheeseFactory' },
    { group: indomaretDipatiUkur.group, minZ: -163, maxZ: -144, name: 'IndomaretDipatiUkur' },
    { group: tomoroCoffee.group, minZ: TOMORO_NORTH_EDGE_Z, maxZ: TOMORO_INDOMARET_SEAM_Z, name: 'TomoroCoffee' },
    { group: raraySaeFourCs.group, minZ: -216.5, maxZ: -193.5, name: 'RaraySaeFourCs' },
    { group: betuahOppositeEstate.group, minZ: -268.5, maxZ: -227.5, name: 'BetuahOppositeEstate' },
    { group: unikomBuildings.group, minZ: -141, maxZ: -22, name: 'UnikomBuildings' },
    ...northToBetuahRow.cullZones,
    ...akhbarToIthbRow.cullZones,
    ...yamahaSentraRow.cullZones,
    ...brotherChangRow.cullZones,
    ...ithbToMakaroniRow.cullZones,
    ...neoHotel.cullZones,
    ...neoToSekeloaRow.cullZones,
    ...sekeloaToRizkiEyeRow.cullZones,
    ...almazDayTransRow.cullZones,
    ...circleKLintasRow.cullZones,
    ...simpangWestNorthRow.cullZones,
    ...simpangWestSouthRow.cullZones,
  ];
  for (let i = 0; i < culledBuildingZones.length; i += 1) {
    culledBuildingZones[i].distanceVisible = culledBuildingZones[i].group.visible;
  }
  const culledBuildingGroups: THREE.Object3D[] = culledBuildingZones.map((z) => z.group);
  const perBuildingBatches: StaticBatchResult[] = [];
  // Extruded 3D channel letters carry [face, side] material arrays, which the batcher skips: split them first
  splitMultiMaterialMeshes(hitsRadioMain.group, dynamicSubtrees);
  splitMultiMaterialMeshes(unikomBuildings.group, [...dynamicSubtrees, unikomBuildings.basementGroup]);
  const pendingStorefronts = [...dynamicSubtrees, unikommart.interiorGroup, warungSpg.interiorGroup];
  if (loadExternalModels) pendingStorefronts.push(...brotherChangRow.storefronts, neoToSekeloaRow.steak,
    ithbToMakaroniRow.ndower, sekeloaToRizkiEyeRow.shops);
  for (const room of [unikommart.interiorGroup, warungSpg.interiorGroup]) {
    perBuildingBatches.push(batchStaticMeshes(room, {
      excludeSubtrees: dynamicSubtrees, excludeObjects: interactables, batchNamePrefix: room.name,
      mergeByColor: true, includeTransparent: true, transparentGlassRenderOrder: 2,
    }));
  }
  for (const zone of culledBuildingZones) {
    const excludeList =
      zone.group === unikomBuildings.group
        ? [...dynamicSubtrees, unikomBuildings.basementGroup]
        : pendingStorefronts;
    perBuildingBatches.push(
      batchStaticMeshes(zone.group, {
        excludeSubtrees: excludeList,
        excludeObjects: interactables,
        batchNamePrefix: `${zone.name}Batch`,
        // Merge color/roughness/metalness-only material variants into shared draw calls (identical shading)
        mergeByColor: true,
        // Window glass, see-through signs and decals of one building share a draw call per material as well
        includeTransparent: true,
        transparentGlassRenderOrder: 2,
      })
    );
  }
  // Batch underground B1 Smart Basement separately so occlusion culling hides 100% of underground draw calls outside ramps/B1
  perBuildingBatches.push(
    batchStaticMeshes(unikomBuildings.basementGroup, {
      excludeSubtrees: dynamicSubtrees,
      excludeObjects: interactables,
      batchNamePrefix: 'UnikomSmartBasementBatch',
      mergeByColor: true,
    })
  );

  // Group multi-material parked GLB motorcycles per building reversibly so taking any bike removes it cleanly
  const bikeLotBatches: ReversibleParkedBikeBatch[] = [];
  const bikeLots: { group: THREE.Group; bounds: THREE.Sphere }[] = [];
  const batchBikeSlotsUnder = (
    parentGroup: THREE.Object3D,
    bikeRoots: THREE.Object3D[],
    prefix: string
  ) => {
    if (bikeRoots.length < 2) return;
    const container = new THREE.Group();
    container.name = `${prefix}Container`;
    parentGroup.add(container);
    parentGroup.updateMatrixWorld(true);
    for (const br of bikeRoots) {
      if (br.parent) {
        container.attach(br);
      }
    }
    bikeLotBatches.push(createReversibleParkedBikeBatch(container, prefix));
    const bounds = new THREE.Box3().setFromObject(container).getBoundingSphere(new THREE.Sphere());
    if (bounds.radius > 0) bikeLots.push({ group: container, bounds });
  };

  const bikesReadyPromise = curbsideBikeManager.startLoading().then(() => {
    if (streetDisposed) return;
    batchBikeSlotsUnder(
      unikomBuildings.group,
      [
        ...unikomBuildings.miracleBikeSlots.map((s) => s.bikeRoot),
        ...unikomBuildings.miracleExtraBikeSlots.map((s) => s.bikeRoot),
      ],
      'MiracleBikesBatch'
    );
    batchBikeSlotsUnder(
      masjidSouthKiosks.group,
      (masjidSouthKiosks.bikeSlots ?? []).map((s) => s.bikeRoot),
      'MasjidSouthBikesBatch'
    );
    batchBikeSlotsUnder(
      oppositeKiosks.group,
      (oppositeKiosks.bikeSlots ?? []).map((s) => s.bikeRoot),
      'KiosksBikesBatch'
    );
    batchBikeSlotsUnder(
      kampusDagoFront.group,
      (kampusDagoFront.bikeSlots ?? []).map((s) => s.bikeRoot),
      'KampusFrontBikesBatch'
    );
    batchBikeSlotsUnder(
      unikommart.group,
      unikommart.bikeSlots.map((s) => s.bikeRoot),
      'UnikommartBikesBatch'
    );
    batchBikeSlotsUnder(
      oppositeSmartBlock.group,
      oppositeSmartBlock.bikeSlots.map((s) => s.bikeRoot),
      'OppositeSmartBikesBatch'
    );
    batchBikeSlotsUnder(
      richeeseFactory.group,
      richeeseFactory.bikeSlots.map((s) => s.bikeRoot),
      'RicheeseBikesBatch'
    );
    batchBikeSlotsUnder(
      indomaretDipatiUkur.group,
      indomaretDipatiUkur.bikeSlots.map((s) => s.bikeRoot),
      'IndomaretBikesBatch'
    );
    for (const cz of northToBetuahRow.cullZones) {
      batchBikeSlotsUnder(
        cz.group,
        northToBetuahRow.bikeSlots.filter((s) => s.bikeRoot.parent === cz.group).map((s) => s.bikeRoot),
        `${cz.name}BikesBatch`
      );
    }
    for (const cz of akhbarToIthbRow.cullZones) {
      batchBikeSlotsUnder(
        cz.group,
        akhbarToIthbRow.bikeSlots.filter((s) => s.bikeRoot.parent === cz.group).map((s) => s.bikeRoot),
        `${cz.name}BikesBatch`
      );
    }
    for (const cz of yamahaSentraRow.cullZones) {
      batchBikeSlotsUnder(
        cz.group,
        yamahaSentraRow.bikeSlots.filter((s) => s.bikeRoot.parent === cz.group).map((s) => s.bikeRoot),
        `${cz.name}BikesBatch`
      );
    }
    for (const cz of ithbToMakaroniRow.cullZones) {
      batchBikeSlotsUnder(
        cz.group,
        ithbToMakaroniRow.bikeSlots.filter((s) => s.bikeRoot.parent === cz.group).map((s) => s.bikeRoot),
        `${cz.name}BikesBatch`
      );
    }
    for (const cz of neoHotel.cullZones) {
      batchBikeSlotsUnder(
        cz.group,
        neoHotel.bikeSlots.filter((s) => s.bikeRoot.parent === cz.group).map((s) => s.bikeRoot),
        `${cz.name}BikesBatch`
      );
    }
    for (const cz of neoToSekeloaRow.cullZones) {
      batchBikeSlotsUnder(
        cz.group,
        neoToSekeloaRow.bikeSlots.filter((s) => s.bikeRoot.parent === cz.group).map((s) => s.bikeRoot),
        `${cz.name}BikesBatch`
      );
    }
    for (const cz of sekeloaToRizkiEyeRow.cullZones) {
      batchBikeSlotsUnder(
        cz.group,
        sekeloaToRizkiEyeRow.bikeSlots.filter((s) => s.bikeRoot.parent === cz.group).map((s) => s.bikeRoot),
        `${cz.name}BikesBatch`
      );
    }
    for (const cz of almazDayTransRow.cullZones) {
      batchBikeSlotsUnder(
        cz.group,
        almazDayTransRow.bikeSlots.filter((s) => s.bikeRoot.parent === cz.group).map((s) => s.bikeRoot),
        `${cz.name}BikesBatch`
      );
    }
    for (const cz of circleKLintasRow.cullZones) {
      batchBikeSlotsUnder(
        cz.group,
        circleKLintasRow.bikeSlots.filter((s) => s.bikeRoot.parent === cz.group).map((s) => s.bikeRoot),
        `${cz.name}BikesBatch`
      );
    }
    for (const cz of simpangWestNorthRow.cullZones) {
      batchBikeSlotsUnder(
        cz.group,
        simpangWestNorthRow.bikeSlots.filter((s) => s.bikeRoot.parent === cz.group).map((s) => s.bikeRoot),
        `${cz.name}BikesBatch`
      );
    }
    for (const cz of simpangWestSouthRow.cullZones) {
      batchBikeSlotsUnder(
        cz.group,
        simpangWestSouthRow.bikeSlots.filter((s) => s.bikeRoot.parent === cz.group).map((s) => s.bikeRoot),
        `${cz.name}BikesBatch`
      );
    }
    batchBikeSlotsUnder(
      raraySaeFourCs.group,
      raraySaeFourCs.bikeSlots.map((s) => s.bikeRoot),
      'RaraySaeFourCsBikesBatch'
    );
    batchBikeSlotsUnder(
      tomoroCoffee.group,
      tomoroCoffee.bikeSlots.map((s) => s.bikeRoot),
      'TomoroCoffeeBikesBatch'
    );
    bikeLotBatches.push(createReversibleParkedBikeBatch(radenPatahBikesGroup, 'CurbsideBikesBatch'));
  });

  // Swap only the static storefront. Parking can finish loading before or after the shop.
  const loadShop = async (
    { group, bikeSlots }: { group: THREE.Group; bikeSlots: { bikeRoot: THREE.Group }[] },
    filename: string,
    x: number,
    z: number
  ) => {
    const bikes = new Set<THREE.Object3D>(bikeSlots.map((slot) => slot.bikeRoot));
    for (const bike of bikes) {
      if (bike.parent !== group) group.attach(bike);
    }
    const fallback = group.children.filter((child) => !bikes.has(child));
    const model = new THREE.Group();
    model.name = filename;
    model.position.set(x, SW_Y, z);
    model.rotation.y = -Math.PI / 2;
    try {
      await loadDuBuilding(model, filename, {
        disposed: () => streetDisposed,
        trackGeo, trackMat, trackTex,
        streetDetail: options.streetDetail,
      });
      if (streetDisposed) return;
      group.add(model);
      model.updateWorldMatrix(true, true);
      for (const geometry of applyBandungElevationToObject(model)) trackGeo(geometry);
      group.remove(...fallback);
    } catch (error) {
      model.removeFromParent();
      if (!streetDisposed) console.warn('Keeping procedural storefront', filename, error);
    }
  };

  const assetsReady = loadExternalModels
    ? Promise.all([
        curbsideCarManager.startLoading(),
        bikesReadyPromise,
        richeeseFactory.assetsReady,
        brotherChangRow.assetsReady,
        ithbToMakaroniRow.assetsReady,
        neoToSekeloaRow.assetsReady,
        sekeloaToRizkiEyeRow.assetsReady,
        loadShop(indomaretDipatiUkur, 'Indomaret-DU95.glb', -19.4, -153.2),
        loadShop(tomoroCoffee, 'Tomoro-DU95.glb', -29.74, -184.7),
        oppositeSmartBlock.assetsReady,
        glbStreetProps.ready,
      ]).then(() => undefined)
    : Promise.resolve();

  // =========================================================================
  // 12. PER-FRAME UPDATE & CLEAN DISPOSAL
  // =========================================================================
  // One baked plane behind the original glazing. Keep the room if the image fails to load.
  function shopWindow(parent: THREE.Group, name: string, x: number, y: number, z: number,
    width: number, height: number, facing: number) {
    if (!loadExternalModels) return;
    const map = trackTex(new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'models/street/du/' + name + '-Window.webp'));
    map.colorSpace = THREE.SRGBColorSpace;
    const pane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(width, height)),
      trackMat(new THREE.MeshBasicMaterial({ map, toneMapped: false })));
    pane.name = name + 'Window';
    pane.position.set(x, y, z);
    pane.rotation.y = facing * Math.PI / 2;
    pane.visible = false;
    parent.add(pane);
    return pane;
  }
  const martWindow = shopWindow(unikommart.group, 'Unikommart', 0.012, 2.07, -0.2, 16.2, 2.7, -1);
  const spgWindow = shopWindow(warungSpg.group, 'Warung-SPG', -51.64, SW_Y + 1.12, -22.12, 2.92, 2.24, 1);

  // Seat each vehicle at the slot's elevation. Its fallback mesh and any GLB
  // loaded later share the same rigid transform.
  const parkedVehicles = new Set(dynamicSubtrees.filter((object) => object !== unikommart.interiorAssetsGroup));
  for (const geometry of applyBandungElevationToObject(staticGroup, parkedVehicles)) trackGeo(geometry);
  const tmpCarWorldPos = new THREE.Vector3();
  const zoneParkedCarRefs = zoneParkedCarRoots.map(
    (root) => {
      root.getWorldPosition(tmpCarWorldPos);
      return { root, worldX: tmpCarWorldPos.x, worldZ: tmpCarWorldPos.z };
    }
  );
  let martRequested = false;
  function updateShopWindows(px: number, pz: number, warmup = false) {
    const mx = px - unikommart.group.position.x, mz = pz - unikommart.group.position.z + 0.15;
    const martDist = mx * mx + mz * mz;
    unikommart.interiorAssetsGroup.visible = warmup || martDist <= 14 ** 2;
    if (!martWindow || !spgWindow) return;
    const sx = px - (DIPATI_UKUR_SHIFT_X - 51.6), sz = pz - warungSpg.group.position.z + 22.12;
    if (!martRequested && martDist <= 14 ** 2) {
      martRequested = true;
      void unikommart.startLoadingInteriorAssets();
    }
    const inMart = mx >= 0 && mx <= 7.5 && Math.abs(mz) <= 8.5;
    const inSpg = sx <= 0 && sx >= -12.4 && Math.abs(sz) <= 3.5;
    martWindow.visible = !warmup && !inMart && !!martWindow.material.map?.image &&
      martDist > (martWindow.visible ? 8 : 11) ** 2;
    spgWindow.visible = !warmup && !inSpg && !!spgWindow.material.map?.image &&
      sx * sx + sz * sz > (spgWindow.visible ? 8 : 11) ** 2;
    unikommart.interiorGroup.visible = !martWindow.visible;
    warungSpg.interiorGroup.visible = !spgWindow.visible;
  }

  // Only small, static details. Never override interactions, dynamic lights,
  // parked vehicle visibility, or any mesh hidden by the building author.
  const excludedDetails = new Set<THREE.Object3D>([...pendingStorefronts, ...interactables,
    unikomBuildings.basementGroup, unikommart.interiorAssetsGroup]);
  const details = [] as { mesh: THREE.Mesh; x: number; z: number; distance: number }[];
  const sphere = new THREE.Sphere();
  function collectDetails(node: THREE.Object3D) {
    if (!node.visible || excludedDetails.has(node)) return;
    if (node instanceof THREE.Mesh && !node.children.length && !node.userData.noBatch &&
        !(node instanceof THREE.InstancedMesh) && !(node instanceof THREE.SkinnedMesh) && !node.userData.part) {
      const geo = node.geometry;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      sphere.copy(geo.boundingSphere!).applyMatrix4(node.matrixWorld);
      if (sphere.radius > 0 && sphere.radius < 1.25) {
        details.push({mesh:node, x:sphere.center.x, z:sphere.center.z,
          distance:Math.max(24, sphere.radius*66)});
      }
    }
    for (const child of node.children) collectDetails(child);
  }
  for (const zone of culledBuildingZones) {
    zone.group.updateWorldMatrix(true,true);
    for (const child of zone.group.children) collectDetails(child);
  }
  let detailX = Infinity, detailZ = Infinity;

  let currentQuality: GraphicsQuality = 'HIGH';
  const applyQuality = (quality: GraphicsQuality) => {
    currentQuality = quality;
    glbStreetProps.setQuality(quality);
  };

  let forceAllVisibleForWarmup = false;
  const setForceAllVisibleForWarmup = (forceAll: boolean, focus?: { x: number; z: number }) => {
    forceAllVisibleForWarmup = forceAll;
    detailX = Infinity;
    if (forceAll) {
      for (const detail of details) detail.mesh.visible = true;
      for (const lot of bikeLots) lot.group.visible = true;
      for (const zone of culledBuildingZones) {
        zone.group.visible = true;
        zone.distanceVisible = true;
      }
      updateShopWindows(Infinity, Infinity, true);
      for (let i = 0; i < zoneParkedCarRefs.length; i += 1) {
        const ref = zoneParkedCarRefs[i];
        if (!ref.root.userData.isParkedCarTaken) ref.root.visible = true;
      }
      for (let i = 0; i < parkedCarsGroup.children.length; i += 1) {
        parkedCarsGroup.children[i].visible = true;
      }
      for (let i = 0; i < duTrafficGroup.children.length; i += 1) {
        duTrafficGroup.children[i].visible = true;
      }
      // Shader warmup must still see the underground B1 garage & cars
      unikomBuildings.basementGroup.visible = true;
      if (basementParkedCarsGroup) basementParkedCarsGroup.visible = true;
    } else {
      // Immediately re-cull far building zones & vehicles after warmup so opening the Lab door never wakes up all 15+ blocks in 1 frame
      // Centred on the player's spawn (focus) so the room they wake up in is already there on the first frame
      const focusZ = focus ? focus.z : 40;
      const vehicleZ = focus ? focus.z : 6;
      for (const zone of culledBuildingZones) {
        zone.group.visible = zone.maxZ >= focusZ - 40 && zone.minZ <= focusZ + 40;
        zone.distanceVisible = zone.group.visible;
      }
      updateShopWindows(focus?.x ?? Infinity, focusZ);
      const carInitLimit = currentQuality === 'LOW' ? 44 : currentQuality === 'MEDIUM' ? 68 : 75;
      for (let i = 0; i < zoneParkedCarRefs.length; i += 1) {
        const ref = zoneParkedCarRefs[i];
        ref.root.visible =
          !ref.root.userData.isParkedCarTaken && Math.abs(ref.worldZ - vehicleZ) <= carInitLimit;
      }
      unikomBuildings.basementGroup.visible = false;
      if (basementParkedCarsGroup) basementParkedCarsGroup.visible = false;
      for (let i = 0; i < parkedCarsGroup.children.length; i += 1) {
        const child = parkedCarsGroup.children[i];
        if (child === radenPatahBikesGroup) continue;
        child.visible = Math.abs(child.position.z - vehicleZ) <= carInitLimit;
      }
      for (let i = 0; i < duTrafficGroup.children.length; i += 1) {
        const child = duTrafficGroup.children[i];
        child.visible = Math.abs(child.position.z - vehicleZ) <= carInitLimit;
      }
    }
  };

  let lastFlagUpdateSec = -1;
  let lastColorBatchCheckSec = -1;
  const update = (
    dtSec: number,
    timeSec: number,
    active: boolean,
    stepOwnTraffic = true,
    playerPos?: { x: number; z: number },
    renderDistance = 100
  ) => {
    if (!active) {
      for (let i = 0; i < unikomBuildings.basementLights.length; i += 1) {
        unikomBuildings.basementLights[i].intensity = 0;
      }
      return;
    }
    const clampedDt = Math.min(dtSec, 0.05);
    const safeTimeSec = typeof timeSec === 'number' && Number.isFinite(timeSec) ? timeSec : 0;
    // Check for async poster/texture loads during initial ~25s (every 2s), then seal batches to free detached mesh RAM
    if (safeTimeSec <= 25) {
      if (lastColorBatchCheckSec < 0 || Math.abs(safeTimeSec - lastColorBatchCheckSec) >= 2.0) {
        lastColorBatchCheckSec = safeTimeSec;
        for (let i = 0; i < perBuildingBatches.length; i += 1) {
          perBuildingBatches[i].refreshChangedMaterials();
        }
      }
    } else if (lastColorBatchCheckSec !== -999) {
      lastColorBatchCheckSec = -999;
      for (let i = 0; i < perBuildingBatches.length; i += 1) {
        perBuildingBatches[i].sealColorBatches();
      }
    }
    // Only animate UNIKOM cloth flag vertices/normals when UNIKOM is visible, throttled to ~30Hz
    if (unikomBuildings.group.visible && (lastFlagUpdateSec < 0 || Math.abs(safeTimeSec - lastFlagUpdateSec) >= 0.033)) {
      lastFlagUpdateSec = safeTimeSec;
      unikomBuildings.update(safeTimeSec);
    }
    if (stepOwnTraffic) {
      stepStreetTraffic(trafficAgents, clampedDt);
      stepCityTraffic(trafficAgents, clampedDt);
    }
    // Distance-cull far building blocks (driven by user renderDistance + quality tier + 6m hysteresis, plus X-aware occlusion inside Kampus Dago) & parked/moving vehicles
    // Stagger zone wake-up (max 1 newly-visible building zone per frame) to eliminate multi-zone pop-in spikes!
    if (!forceAllVisibleForWarmup && playerPos) {
      const px = playerPos.x;
      const pz = playerPos.z;
      const deepInsideKampus = px > -24.5 && px < 50.0 && pz > -16.0 && pz < 72.0;
      const rawBldgRadiusZ = Math.max(45, Math.min(220, renderDistance));
      const bldgRadiusZ =
        currentQuality === 'LOW'
          ? Math.min(rawBldgRadiusZ, 48)
          : currentQuality === 'MEDIUM'
            ? Math.min(rawBldgRadiusZ, 76)
            : rawBldgRadiusZ;
      const farEastWestFromDu = Math.abs(px - -41.5) > bldgRadiusZ + 48;
      if (Math.abs(px-detailX) + Math.abs(pz-detailZ) >= 1) {
        detailX = px;
        detailZ = pz;
        for (const d of details) {
          const range = d.distance + (d.mesh.visible ? 4 : 0);
          d.mesh.visible = (px-d.x)**2 + (pz-d.z)**2 <= range*range;
        }
      }
      for (const {group,bounds} of bikeLots) {
        const range = bounds.radius + (group.visible ? 61 : 55);
        group.visible = (px-bounds.center.x)**2 + (pz-bounds.center.z)**2 <= range*range;
      }
      for (let i = 0; i < culledBuildingZones.length; i += 1) {
        const zone = culledBuildingZones[i];
        let near: boolean;
        if (farEastWestFromDu || (deepInsideKampus && zone.maxZ < 0)) {
          near = false;
        } else {
          const rad = zone.distanceVisible ? bldgRadiusZ + 6 : bldgRadiusZ;
          near = pz >= zone.minZ - rad && pz <= zone.maxZ + rad;
        }
        zone.distanceVisible = near;
        zone.group.visible = near;
      }
      updateShopWindows(px, pz);

      const maxDistZ =
        currentQuality === 'LOW'
          ? Math.min(Math.round(bldgRadiusZ * 0.72), 34)
          : currentQuality === 'MEDIUM'
            ? Math.min(Math.round(bldgRadiusZ * 0.78), 58)
            : Math.round(bldgRadiusZ * 0.85);
      for (let i = 0; i < zoneParkedCarRefs.length; i += 1) {
        const ref = zoneParkedCarRefs[i];
        if (ref.root.userData.isParkedCarTaken) continue;
        const limit = ref.root.visible ? maxDistZ + 5 : maxDistZ;
        const near = !farEastWestFromDu && (ref.worldX-px)**2 + (ref.worldZ-pz)**2 <= limit*limit;
        if (ref.root.visible !== near) ref.root.visible = near;
      }
      for (let i = 0; i < parkedCarsGroup.children.length; i += 1) {
        const child = parkedCarsGroup.children[i];
        if (child === radenPatahBikesGroup) continue;
        if (child.userData.isParkedCarTaken) continue;
        const limit = child.visible ? maxDistZ + 5 : maxDistZ;
        const near = !farEastWestFromDu && Math.abs(child.position.z - pz) <= limit;
        if (child.visible !== near) child.visible = near;
      }
      {
        const limit = radenPatahBikesGroup.visible ? maxDistZ + 5 : maxDistZ;
        const near = !farEastWestFromDu && pz >= curbsideBikesMinZ - limit && pz <= curbsideBikesMaxZ + limit;
        if (radenPatahBikesGroup.visible !== near) radenPatahBikesGroup.visible = near;
      }
      // Keep moving street traffic visible far ahead on every quality tier so oncoming cars never pop in suddenly
      const trafficMaxDistZ = Math.max(72, rawBldgRadiusZ);
      for (let i = 0; i < duTrafficGroup.children.length; i += 1) {
        const child = duTrafficGroup.children[i];
        const limit = child.visible ? trafficMaxDistZ + 6 : trafficMaxDistZ;
        const near = Math.hypot(child.position.x - px, child.position.z - pz) <= limit;
        if (child.visible !== near) child.visible = near;
      }
      // Occlusion cull: underground B1 garage + parked cars + 3 PointLights are only visible through the South IN ramp,
      // North OUT ramp, Miracle courtyard mossy steps, or from inside B1 — hide them from Jl. Dipati Ukur roadway & East side.
      const nearB1 = isNearUnikomBasementOpenings(
        px,
        pz,
        DIPATI_UKUR_SHIFT_X,
        unikomBuildings.basementGroup.visible ? 5.5 : 3.5
      );
      if (unikomBuildings.basementGroup.visible !== nearB1) {
        unikomBuildings.basementGroup.visible = nearB1;
      }
      if (basementParkedCarsGroup && basementParkedCarsGroup.visible !== nearB1) {
        basementParkedCarsGroup.visible = nearB1;
      }
    }
    const basementLightsActive =
      unikomBuildings.group.visible &&
      (forceAllVisibleForWarmup || !playerPos || unikomBuildings.basementGroup.visible);
    for (let i = 0; i < unikomBuildings.basementLights.length; i += 1) {
      unikomBuildings.basementLights[i].intensity = basementLightsActive
        ? basementLightBaseIntensities[i]
        : 0;
    }
  };

  const dispose = () => {
    streetDisposed = true;
    for (const b of perBuildingBatches) b.dispose();
    for (const b of bikeLotBatches) b.dispose();
    kampusDagoFront.dispose();
    kampusDagoSouthVilla.dispose();
    masjidSouthKiosks.dispose();
    oppositeKiosks.dispose();
    unikomBuildings.dispose();
    masjidBaiturrahman.dispose();
    hitsRadioAnnex.dispose();
    hitsRadioMain.dispose();
    oppositeSmartBlock.dispose();
    sppgLebakGede.dispose();
    heritageHouses.dispose();
    richeeseFactory.dispose();
    indomaretDipatiUkur.dispose();
    northToBetuahRow.dispose();
    akhbarToIthbRow.dispose();
    yamahaSentraRow.dispose();
    brotherChangRow.dispose();
    ithbToMakaroniRow.dispose();
    neoHotel.dispose();
    neoToSekeloaRow.dispose();
    sekeloaToRizkiEyeRow.dispose();
    almazDayTransRow.dispose();
    circleKLintasRow.dispose();
    simpangWestNorthRow.dispose();
    simpangWestSouthRow.dispose();
    glbStreetProps.dispose();
    tomoroCoffee.dispose();
    raraySaeFourCs.dispose();
    betuahOppositeEstate.dispose();
    warungSpg.dispose();
    unikommart.dispose();
    curbsideCarManager.dispose();
    curbsideBikeManager.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    staticGroup,
    dynamicGroup,
    dynamicSubtrees,
    culledBuildingGroups,
    persistentLights: [...unikomBuildings.basementLights],
    interactables,
    trafficAgents,
    assetsReady,
    setForceAllVisibleForWarmup,
    applyQuality,
    update,
    dispose,
  };
}
