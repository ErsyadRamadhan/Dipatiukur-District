import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { simplifyCar } from './distantCar';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { batchStaticMeshes, freezeStaticTransforms } from './scenePerfUtils';
import {
  circularizeWheelPivotGeometries,
  splitMergedFourCarWheels,
} from './VehicleWheelRig';
import {
  applyBrokenLampDetachment,
  applyCarWheelDamageVisuals,
  applyHoodOpenDeformation,
  classifyWorldImpactZone,
  computeDeformedCarObb,
  createCarCrashEffects,
  createInitialCarDamageState,
  deformCarBodyGeometry,
  evaluateCarImpact,
  getNewlyBrokenLampCorners,
  repairCarBodyGeometry,
  type CarCrashEffectsHandle,
  type CarDamageState,
  type CarDamageZone,
  type CarHoodBounds,
  type CarImpactEvaluation,
} from './CarDamageSystem';

function extractHoodBounds(geos: readonly THREE.BufferGeometry[]): CarHoodBounds | null {
  for (let i = 0; i < geos.length; i += 1) {
    const b = geos[i].userData.carHoodBounds as CarHoodBounds | undefined;
    if (b) return b;
  }
  return null;
}

// Module-level shared GLB template cache so all 4 car managers reuse the same GPU buffers & textures!
const globalCarTemplatePromises = new Map<CarAssetKey, Promise<THREE.Group | null>>();

function loadSharedCarTemplate(key: CarAssetKey): Promise<THREE.Group | null> {
  const existing = globalCarTemplatePromises.get(key);
  if (existing) return existing;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const promise = new Promise<THREE.Group | null>((resolve) => {
    try {
      loader.load(
        OPEN_SOURCE_CAR_URLS[key],
        (gltf) => resolve(gltf.scene),
        undefined,
        () => resolve(null)
      );
    } catch {
      resolve(null);
    }
  });
  globalCarTemplatePromises.set(key, promise);
  return promise;
}

export type OpenSourceCarVariant = 'SEDAN' | 'SUV' | 'MPV' | 'CALYA' | 'HATCHBACK' | 'VAN';

export const OPEN_SOURCE_CAR_URLS = {
  calya: '/models/vehicles/calya.glb',
  sedan: '/models/vehicles/car-sedan.glb',
  hatchback: '/models/vehicles/car-hatchback.glb',
  suv: '/models/vehicles/car-suv.glb',
  van: '/models/vehicles/car-van.glb',
} as const;

type CarAssetKey = keyof typeof OPEN_SOURCE_CAR_URLS;

export interface CarAssetProfile {
  key: CarAssetKey;
  /** Y rotation (radians) needed to align raw GLB forward direction to +Z */
  alignYaw: number;
  /** Default target length in meters along +Z */
  defaultLength: number;
  /** Default width multiplier relative to uniform length scale */
  widthFactor: number;
  /** Default height multiplier relative to uniform length scale */
  heightFactor: number;
  /** Material name(s) that hold primary painted bodywork */
  paintMaterialNames: readonly string[];
  /** Material name(s) representing cabin glass/windows */
  glassMaterialNames: readonly string[];
  /** Material name(s) representing front headlights */
  headlightMaterialNames: readonly string[];
  /** Material name(s) representing rear taillights */
  taillightMaterialNames: readonly string[];
  /** Material name(s) representing rims/metallic accents */
  rimMaterialNames: readonly string[];
  /** Material name(s) representing rubber tires & black trim */
  darkTrimMaterialNames: readonly string[];
}

export const CAR_VARIANT_PROFILES: Record<OpenSourceCarVariant, CarAssetProfile> = {
  // BMW M3 E30 (CC BY 4.0, Martin Trafas / ahnuchen/auto-atlas) — faces +Z, 1:1 meters
  SEDAN: {
    key: 'sedan',
    alignYaw: 0,
    defaultLength: 4.36,
    widthFactor: 1.0,
    heightFactor: 1.0,
    paintMaterialNames: ['BMW_E30_M3_PAINT'],
    glassMaterialNames: ['PaletteMaterial002'],
    headlightMaterialNames: [],
    taillightMaterialNames: ['BMW_E30_M3_TAILLIGHT_REFLECTOR'],
    rimMaterialNames: [],
    darkTrimMaterialNames: [],
  },
  // 2024 Hyundai Ioniq 5 N (MIT repo ashwin8332/CarHub) — faces +Z
  HATCHBACK: {
    key: 'hatchback',
    alignYaw: 0,
    defaultLength: 4.15,
    widthFactor: 0.98,
    heightFactor: 1.05,
    paintMaterialNames: ['hHyundai_Ioniq5NRewardRecycled_2023Paint_Material1'],
    glassMaterialNames: ['hHyundai_Ioniq5NRewardRecycled_2023Window_Material1'],
    headlightMaterialNames: [],
    taillightMaterialNames: ['red_glass'],
    rimMaterialNames: [],
    darkTrimMaterialNames: [],
  },
  // 2009 Audi Q7 V12 TDI (jeanpx/glb-cars) — faces +Z, real Audi grille & 4 rotating wheel nodes
  SUV: {
    key: 'suv',
    alignYaw: 0,
    defaultLength: 4.65,
    widthFactor: 0.96,
    heightFactor: 1.08,
    paintMaterialNames: ['material'],
    glassMaterialNames: ['vidrionegro', 'vidiro', 'vidrio2'],
    headlightMaterialNames: [],
    taillightMaterialNames: [],
    rimMaterialNames: [],
    darkTrimMaterialNames: [],
  },
  CALYA: {
    key: 'calya',
    alignYaw: 0,
    defaultLength: 4.07,
    widthFactor: 1,
    heightFactor: 1,
    paintMaterialNames: ['Ruby'],
    glassMaterialNames: ['Tint'],
    headlightMaterialNames: ['Headlight'],
    taillightMaterialNames: ['Taillight'],
    rimMaterialNames: [],
    darkTrimMaterialNames: [],
  },
  // Suzuki XL6 / XL7 (MIT repo ashwin8332/CarHub) — faces -Z (alignYaw = PI), Indonesia's real 3-row MPV
  MPV: {
    key: 'van',
    alignYaw: Math.PI,
    defaultLength: 4.45,
    widthFactor: 0.96,
    heightFactor: 1.02,
    paintMaterialNames: ['primary'],
    glassMaterialNames: ['glass', 'glass.001'],
    headlightMaterialNames: [],
    taillightMaterialNames: ['glass.002'],
    rimMaterialNames: [],
    darkTrimMaterialNames: [],
  },
  // Suzuki XL6 / XL7 tall MPV/minivan silhouette for Angkot / HiAce / minivan slots
  VAN: {
    key: 'van',
    alignYaw: Math.PI,
    defaultLength: 4.55,
    widthFactor: 0.96,
    heightFactor: 1.12,
    paintMaterialNames: ['primary'],
    glassMaterialNames: ['glass', 'glass.001'],
    headlightMaterialNames: [],
    taillightMaterialNames: ['glass.002'],
    rimMaterialNames: [],
    darkTrimMaterialNames: [],
  },
};

export interface ParkedCarEntry {
  id: string;
  carRoot: THREE.Group;
  variant: OpenSourceCarVariant;
  bodyHex: number;
  targetLength?: number;
  heightFactor?: number;
  colliderId?: string;
  taken: boolean;
}

const parkedCarRegistry = new Map<string, ParkedCarEntry>();
const takenCarColliderIds = new Set<string>();
const extraTakenCollidersByCarId = new Map<string, string[]>();
let globalParkedCarSeq = 0;

export function getParkedCars(): ParkedCarEntry[] {
  return Array.from(parkedCarRegistry.values());
}

export function getParkedCarById(id: string): ParkedCarEntry | undefined {
  return parkedCarRegistry.get(id);
}

export function getTakenCarColliderIds(): ReadonlySet<string> {
  return takenCarColliderIds;
}

export function setParkedCarTaken(
  id: string,
  taken: boolean,
  extraColliderIds?: readonly string[]
): void {
  const entry = parkedCarRegistry.get(id);
  if (!entry) return;
  entry.taken = taken;
  entry.carRoot.userData.isParkedCarTaken = taken;
  entry.carRoot.visible = !taken;
  if (entry.colliderId) {
    if (taken) takenCarColliderIds.add(entry.colliderId);
    else takenCarColliderIds.delete(entry.colliderId);
  }
  if (taken) {
    if (extraColliderIds && extraColliderIds.length > 0) {
      const unique = Array.from(new Set(extraColliderIds));
      extraTakenCollidersByCarId.set(id, unique);
      for (const cid of unique) {
        takenCarColliderIds.add(cid);
      }
    }
  } else {
    const prevExtra = extraTakenCollidersByCarId.get(id);
    if (prevExtra) {
      for (const cid of prevExtra) {
        takenCarColliderIds.delete(cid);
      }
      extraTakenCollidersByCarId.delete(id);
    }
  }
}

export interface WorldCarImpactRecord {
  zone: CarDamageZone;
  localOffsetX: number;
  impactSpeed: number;
  dentStrength: number;
}

export interface WorldCrashableCarEntry {
  id: string;
  carRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceCarVariant;
  halfLength: number;
  halfWidth: number;
  isTraffic: boolean;
  bodyGeos: THREE.BufferGeometry[];
  fallbackGeos: THREE.BufferGeometry[];
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  damageState: CarDamageState;
  recordedImpacts: WorldCarImpactRecord[];
  crashFx: CarCrashEffectsHandle | null;
  headMat: THREE.MeshStandardMaterial | null;
  tailMat: THREE.MeshStandardMaterial | null;
  lastImpactMs: number;
}

const worldCrashableCars = new Map<string, WorldCrashableCarEntry>();
const activeDamagedWorldCars = new Set<WorldCrashableCarEntry>();
let globalCrashCarSeq = 0;
const _worldCarPos = new THREE.Vector3();
const _worldCarQuat = new THREE.Quaternion();
const _worldCarFwd = new THREE.Vector3();

function collectFallbackGeos(group: THREE.Group): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BufferGeometry) {
      out.push(obj.geometry);
    }
  });
  return out;
}

export function getWorldCrashableCars(): WorldCrashableCarEntry[] {
  return Array.from(worldCrashableCars.values());
}

function isObjectWorldVisible(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

/**
 * Resolves a driving car's exact 2D OBB against all visible, non-taken static parked world cars
 * (campus, street, Unikommart, Betuah, Miracle, Angkot) using a 7.5m broadphase distance cull
 * and optional vertical groundY band so underground/culled cars never act as invisible surface blockers.
 */
export function resolveCarObbAgainstWorldParkedCars<
  T extends { x: number; z: number; yaw: number; halfWidth: number; halfLength: number }
>(
  car: T,
  obbResolver: (a: T, b: T) => { hit: boolean; pushX: number; pushZ: number },
  carGroundY?: number
): {
  x: number;
  z: number;
  blocked: boolean;
  hitCarId: string | null;
  hitCarX: number;
  hitCarZ: number;
  hitCarYaw: number;
  hitCarHalfLength: number;
  hitCarHalfWidth: number;
  hitCars: Array<{
    id: string;
    x: number;
    z: number;
    yaw: number;
    halfLength: number;
    halfWidth: number;
  }>;
} {
  let rx = car.x;
  let rz = car.z;
  let blocked = false;
  let hitCarId: string | null = null;
  let hitCarX = 0;
  let hitCarZ = 0;
  let hitCarYaw = 0;
  let hitCarHalfLength = 2.15;
  let hitCarHalfWidth = 0.92;
  const hitCars: Array<{
    id: string;
    x: number;
    z: number;
    yaw: number;
    halfLength: number;
    halfWidth: number;
  }> = [];
  const seenHitIds = new Set<string>();
  const broadphaseSq = 7.5 * 7.5;

  for (const entry of worldCrashableCars.values()) {
    if (entry.isTraffic || !isObjectWorldVisible(entry.carRoot)) continue;
    const parked = parkedCarRegistry.get(entry.id);
    if (parked?.taken) continue;

    entry.carRoot.updateWorldMatrix(true, false);
    entry.carRoot.getWorldPosition(_worldCarPos);
    if (carGroundY !== undefined && Math.abs(carGroundY - _worldCarPos.y) > 1.8) continue;
    const dx = rx - _worldCarPos.x;
    const dz = rz - _worldCarPos.z;
    if (dx * dx + dz * dz > broadphaseSq) continue;

    entry.carRoot.getWorldQuaternion(_worldCarQuat);
    _worldCarFwd.set(0, 0, 1).applyQuaternion(_worldCarQuat);
    const otherYaw = Math.atan2(-_worldCarFwd.x, -_worldCarFwd.z);
    const otherObb = computeDeformedCarObb(
      _worldCarPos.x,
      _worldCarPos.z,
      otherYaw,
      entry.halfWidth,
      entry.halfLength,
      entry.damageState
    );

    const res = obbResolver(
      { ...car, x: rx, z: rz },
      {
        ...car,
        x: otherObb.x,
        z: otherObb.z,
        yaw: otherObb.yaw,
        halfWidth: otherObb.halfWidth,
        halfLength: otherObb.halfLength,
      }
    );
    if (res.hit) {
      rx += res.pushX;
      rz += res.pushZ;
      blocked = true;
      hitCarId = entry.id;
      hitCarX = otherObb.x;
      hitCarZ = otherObb.z;
      hitCarYaw = otherObb.yaw;
      hitCarHalfLength = otherObb.halfLength;
      hitCarHalfWidth = otherObb.halfWidth;
      if (!seenHitIds.has(entry.id)) {
        seenHitIds.add(entry.id);
        hitCars.push({
          id: entry.id,
          x: otherObb.x,
          z: otherObb.z,
          yaw: otherObb.yaw,
          halfLength: otherObb.halfLength,
          halfWidth: otherObb.halfWidth,
        });
      }
    }
  }

  return {
    x: rx,
    z: rz,
    blocked,
    hitCarId,
    hitCarX,
    hitCarZ,
    hitCarYaw,
    hitCarHalfLength,
    hitCarHalfWidth,
    hitCars,
  };
}

export function getParkedCarRecordedImpacts(id: string): WorldCarImpactRecord[] {
  const entry = worldCrashableCars.get(id);
  return entry ? [...entry.recordedImpacts] : [];
}

export function getWorldCarDamageState(id: string): CarDamageState | null {
  return worldCrashableCars.get(id)?.damageState ?? null;
}

/**
 * Finds the nearest visible world car (parked or traffic) within `maxDist` meters of `(worldX, worldZ)`.
 */
export function findNearestWorldCrashableCar(
  worldX: number,
  worldZ: number,
  maxDist = 3.0,
  excludeTaken = true
): WorldCrashableCarEntry | null {
  let best: WorldCrashableCarEntry | null = null;
  let bestDistSq = maxDist * maxDist;
  for (const entry of worldCrashableCars.values()) {
    if (excludeTaken && !isObjectWorldVisible(entry.carRoot)) continue;
    const parked = parkedCarRegistry.get(entry.id);
    if (excludeTaken && parked?.taken) continue;
    entry.carRoot.updateWorldMatrix(true, false);
    entry.carRoot.getWorldPosition(_worldCarPos);
    const dx = _worldCarPos.x - worldX;
    const dz = _worldCarPos.z - worldZ;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = entry;
    }
  }
  return best;
}

/**
 * Applies a real-time 3D crash impact (vertex crumple, popped hood + engine bay, sparks,
 * billowing smoke, dimmed lamps) to ANY registered parked or traffic car in the world.
 * Crash FX objects are allocated lazily on first impact so undamaged cars have 0 overhead.
 */
export function damageWorldCarAtPoint(
  id: string,
  otherWorldX: number,
  otherWorldZ: number,
  impactSpeed: number,
  nowMs?: number
): CarImpactEvaluation | null {
  const entry = worldCrashableCars.get(id);
  if (!entry) return null;
  if (nowMs !== undefined && entry.lastImpactMs > 0 && nowMs - entry.lastImpactMs < 240) {
    return null;
  }

  entry.carRoot.updateWorldMatrix(true, false);
  entry.carRoot.getWorldPosition(_worldCarPos);
  entry.carRoot.getWorldQuaternion(_worldCarQuat);
  // World carRoot faces local +Z; convert to -Z-forward yaw expected by classifyWorldImpactZone
  _worldCarFwd.set(0, 0, 1).applyQuaternion(_worldCarQuat);
  const carYaw = Math.atan2(-_worldCarFwd.x, -_worldCarFwd.z);

  const hit = classifyWorldImpactZone(
    _worldCarPos.x,
    _worldCarPos.z,
    carYaw,
    otherWorldX,
    otherWorldZ,
    entry.halfLength,
    entry.halfWidth
  );
  const prevState = entry.damageState;
  const evalRes = evaluateCarImpact(prevState, impactSpeed, hit.zone, hit.localOffsetX);
  if (!evalRes.applied) return evalRes;
  if (nowMs !== undefined) {
    entry.lastImpactMs = nowMs;
  }

  const newlyBrokenLamps = getNewlyBrokenLampCorners(prevState, evalRes.nextState);
  entry.damageState = evalRes.nextState;
  entry.recordedImpacts.push({
    zone: hit.zone,
    localOffsetX: hit.localOffsetX,
    impactSpeed,
    dentStrength: evalRes.dentStrength,
  });

  if (entry.fallbackGeos.length === 0 && entry.bodyGeos.length === 0) {
    entry.fallbackGeos = collectFallbackGeos(entry.fallbackGroup);
  }
  const activeGeos = entry.bodyGeos.length > 0 ? entry.bodyGeos : entry.fallbackGeos;
  deformCarBodyGeometry(
    activeGeos,
    hit.zone,
    hit.localOffsetX,
    evalRes.dentStrength,
    entry.halfLength,
    entry.halfWidth
  );
  applyBrokenLampDetachment(activeGeos, entry.damageState, entry.halfLength, entry.halfWidth);
  if (entry.wheels.length > 0) {
    applyCarWheelDamageVisuals(entry.wheels, entry.frontSteerPivots, entry.damageState, 0);
  }

  if (!entry.crashFx) {
    // World carRoot faces +Z forward -> forwardSign = +1
    entry.crashFx = createCarCrashEffects(entry.carRoot, entry.halfLength, 1);
  }
  entry.crashFx.triggerImpactBurst(hit.zone, hit.localOffsetX, evalRes.dentStrength);
  if (newlyBrokenLamps.length > 0) {
    entry.crashFx.triggerLampDetachBurst(newlyBrokenLamps);
  }
  entry.crashFx.syncDamageVisuals(entry.damageState);
  if (entry.damageState.hoodOpenRatio > 0) {
    applyHoodOpenDeformation(
      activeGeos,
      Math.max(entry.crashFx.getHoodAngleRad(), entry.damageState.hoodOpenRatio * 0.25),
      entry.halfLength,
      entry.halfWidth
    );
    const bounds = extractHoodBounds(activeGeos);
    if (bounds) entry.crashFx.syncHoodBounds(bounds);
  }

  if (entry.headMat) {
    const bothFront = entry.damageState.frontLeftLampBroken && entry.damageState.frontRightLampBroken;
    if (bothFront) entry.headMat.emissiveIntensity = 0.02;
    else if (entry.damageState.frontLeftLampBroken || entry.damageState.frontRightLampBroken) {
      entry.headMat.emissiveIntensity = 0.65;
    }
  }
  if (entry.tailMat && entry.damageState.rearLeftLampBroken && entry.damageState.rearRightLampBroken) {
    entry.tailMat.emissiveIntensity = 0.05;
  }

  activeDamagedWorldCars.add(entry);
  return evalRes;
}

/**
 * Restores a damaged world/traffic car back to factory pristine condition and removes it from
 * the active VFX update set (called e.g. when a traffic car wraps around off-screen).
 */
export function repairWorldCarById(id: string): void {
  const entry = worldCrashableCars.get(id);
  if (!entry) return;
  if (entry.recordedImpacts.length === 0 && !entry.crashFx) return;
  entry.damageState = createInitialCarDamageState();
  entry.recordedImpacts.length = 0;
  entry.lastImpactMs = 0;
  if (entry.bodyGeos.length > 0) repairCarBodyGeometry(entry.bodyGeos);
  if (entry.fallbackGeos.length > 0) repairCarBodyGeometry(entry.fallbackGeos);
  if (entry.wheels.length > 0) {
    applyCarWheelDamageVisuals(entry.wheels, entry.frontSteerPivots, entry.damageState, 0);
  }
  entry.crashFx?.syncDamageVisuals(entry.damageState);
  if (entry.headMat) entry.headMat.emissiveIntensity = entry.isTraffic ? 1.5 : 0.25;
  activeDamagedWorldCars.delete(entry);
}

/**
 * Steps sparks, billowing hood smoke, and spring-open hood flutter ONLY for world cars that
 * have actually been crashed into (0 CPU cost when no world cars are damaged).
 */
export function updateWorldCrashedCars(dtSec: number): void {
  if (activeDamagedWorldCars.size === 0) return;
  for (const entry of activeDamagedWorldCars) {
    if (!entry.crashFx) continue;
    const hoodAngle = entry.crashFx.update(dtSec, entry.isTraffic ? 4.5 : 0);
    if (entry.damageState.hoodOpenRatio > 0 || hoodAngle > 0.006) {
      const activeGeos = entry.bodyGeos.length > 0 ? entry.bodyGeos : entry.fallbackGeos;
      applyHoodOpenDeformation(activeGeos, hoodAngle, entry.halfLength, entry.halfWidth);
    }
    if (entry.wheels.length > 0) {
      applyCarWheelDamageVisuals(entry.wheels, entry.frontSteerPivots, entry.damageState, 0);
    }
  }
}

export function resetAllParkedCarsTaken(): void {
  takenCarColliderIds.clear();
  extraTakenCollidersByCarId.clear();
  for (const entry of parkedCarRegistry.values()) {
    entry.taken = false;
    entry.carRoot.visible = true;
  }
}

export interface CarGlbSlot {
  /** Root car container positioned & rotated in world space (facing +Z locally) */
  carRoot: THREE.Group;
  /** Procedural fallback group that detaches cleanly once the realistic GLB mounts */
  fallbackGroup: THREE.Group;
  variant: OpenSourceCarVariant;
  bodyHex: number;
  /** Optional custom length override in meters */
  targetLength?: number;
  /** Optional width/height ratio tweaks (e.g. boxy city car or compact Angkot) */
  widthFactor?: number;
  heightFactor?: number;
  rimStyle?: 'WHITE_ALLOY' | 'SILVER_ALLOY' | 'BLACK_STEEL';
  castShadow?: boolean;
  /** Moving street traffic vehicles receive bright LED headlights/taillights */
  isTraffic?: boolean;
  /** Mark this parked car as mountable & drivable by the player */
  drivable?: boolean;
  /** Optional deterministic ID for parked car registry */
  drivableId?: string;
  /** Optional deterministic ID for universal world crash registry (e.g. traffic agents) */
  crashId?: string;
  /** Internal flag: skip universal world crash registry for player-controlled DrivableCarVisualHandle */
  skipWorldCrashRegistry?: boolean;
  /** Optional static collider ID in labLayout.ts to disable while this car is driven away */
  colliderId?: string;
  /** Optional callback receiving axle-centered wheel pivots extracted from the GLB */
  onWheelsReady?: (wheels: THREE.Object3D[]) => void;
  /** Optional callback receiving front wheel steering parent pivots (for turning wheels left/right) */
  onFrontSteerPivotsReady?: (steerPivots: THREE.Object3D[]) => void;
  /** Optional callback receiving dedicated per-car GLB headlight material for dynamic/crash lighting */
  onHeadlightMaterialReady?: (mat: THREE.MeshStandardMaterial) => void;
  /** Optional callback receiving dedicated per-car GLB taillight material for dynamic braking glow */
  onTaillightMaterialReady?: (mat: THREE.MeshStandardMaterial) => void;
  /** Optional callback receiving mutable per-car batched bodywork geometries for real-time denting */
  onBodyGeometriesReady?: (geometries: THREE.BufferGeometry[]) => void;
  /** Optional callback receiving actual normalized GLB roof/door surface measurements for flush attachments */
  onBodyProfileReady?: (profile: CarBodySurfaceProfile) => void;
}

export interface CarBodySurfaceProfile {
  size: THREE.Vector3;
  roofY: number;
  roofZ: number;
  doorOuterX: number;
}

export interface OpenSourceCarManager {
  registerSlot: (slot: CarGlbSlot) => void;
  startLoading: () => Promise<void>;
  dispose: () => void;
}

/**
 * Loads open-source CC0 / CC-BY realistic car & van GLBs once per asset, normalizes
 * real-world scale/forward alignment/grounding (minY = 0), upgrades body/glass/lamp/rim
 * materials to automotive clearcoat PBR, detaches procedural fallbacks, and freezes
 * static transforms for zero per-frame CPU cost.
 */
export function createOpenSourceCarManager(scopePrefix?: string): OpenSourceCarManager {
  const slots: CarGlbSlot[] = [];
  const registeredParkedIds: string[] = [];
  const registeredCrashIds: string[] = [];
  const slotToCrashId = new Map<CarGlbSlot, string>();
  const disposableMaterials = new Set<THREE.Material>();
  const disposableTextures = new Set<THREE.Texture>();
  const disposableGeometries = new Set<THREE.BufferGeometry>();
  const paintMatCache = new Map<number, THREE.MeshStandardMaterial>();
  let started = false;
  let disposed = false;

  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.add(m);
    return m;
  };

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeometries.add(g);
    return g;
  };

  const contactShadowGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  contactShadowGeo.rotateX(-Math.PI / 2);
  const contactShadowTex = (() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
    grad.addColorStop(0, 'rgba(8, 12, 18, 0.56)');
    grad.addColorStop(0.58, 'rgba(8, 12, 18, 0.32)');
    grad.addColorStop(0.84, 'rgba(8, 12, 18, 0.08)');
    grad.addColorStop(1, 'rgba(8, 12, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    disposableTextures.add(tex);
    return tex;
  })();
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: contactShadowTex ?? undefined,
      transparent: true,
      opacity: contactShadowTex ? 1.0 : 0,
      depthWrite: false,
    })
  );

  const trackOriginalMaterialAndTextures = (mat: THREE.Material) => {
    disposableMaterials.add(mat);
    const std = mat as THREE.MeshStandardMaterial;
    const texKeys = [
      'map',
      'normalMap',
      'roughnessMap',
      'metalnessMap',
      'emissiveMap',
      'aoMap',
      'alphaMap',
      'bumpMap',
    ] as const;
    for (const k of texKeys) {
      const tex = std[k];
      if (tex instanceof THREE.Texture) {
        disposableTextures.add(tex);
      }
    }
  };

  const getClearcoatPaintMat = (hex: number): THREE.MeshStandardMaterial => {
    const cached = paintMatCache.get(hex);
    if (cached) return cached;
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.28,
        metalness: 0.34,
        envMapIntensity: 1.05,
        side: THREE.DoubleSide,
      })
    );
    paintMatCache.set(hex, mat);
    return mat;
  };

  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x162430,
      roughness: 0.08,
      metalness: 0.25,
      envMapIntensity: 1.65,
    })
  );

  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xfff8e1,
      emissiveIntensity: 0.35,
      roughness: 0.1,
      metalness: 0.12,
    })
  );

  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.25,
      roughness: 0.16,
      metalness: 0.15,
    })
  );

  const trafficHeadlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff6d6,
      emissiveIntensity: 2.35,
      roughness: 0.1,
      metalness: 0.12,
    })
  );

  const trafficTaillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 0.95,
      roughness: 0.14,
      metalness: 0.15,
    })
  );

  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x181b20,
      roughness: 0.86,
      metalness: 0.1,
    })
  );

  const silverRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      roughness: 0.24,
      metalness: 0.84,
      envMapIntensity: 1.4,
    })
  );

  const whiteRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f6f9,
      roughness: 0.22,
      metalness: 0.26,
      envMapIntensity: 1.15,
    })
  );

  const blackRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22262e,
      roughness: 0.48,
      metalness: 0.48,
    })
  );

  const resolveRimMat = (style?: 'WHITE_ALLOY' | 'SILVER_ALLOY' | 'BLACK_STEEL') => {
    if (style === 'WHITE_ALLOY') return whiteRimMat;
    if (style === 'BLACK_STEEL') return blackRimMat;
    return silverRimMat;
  };

  const disposeSceneMeshes = (root: THREE.Object3D) => {
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if ('map' in m && m.map instanceof THREE.Texture) {
          m.map.dispose();
        }
        m.dispose();
      }
    });
  };

  const sanitizedOrigMatCache = new Map<THREE.Material, THREE.Material>();
  const sanitizeOriginalCarMat = (orig: THREE.Material): THREE.Material => {
    const cached = sanitizedOrigMatCache.get(orig);
    if (cached) return cached;
    // CRITICAL: Strip KHR_materials_transmission / MeshPhysicalMaterial so Three.js NEVER runs a 2x full-scene renderTransmissionPass!
    const phys = orig as THREE.MeshPhysicalMaterial;
    const isPhys = orig instanceof THREE.MeshPhysicalMaterial || (typeof phys.transmission === 'number' && phys.transmission > 0);
    if (!isPhys) {
      sanitizedOrigMatCache.set(orig, orig);
      return orig;
    }
    const clean = trackMat(
      new THREE.MeshStandardMaterial({
        name: orig.name,
        color: phys.color ? phys.color.clone() : new THREE.Color(0xffffff),
        map: phys.map ?? null,
        normalMap: phys.normalMap ?? null,
        roughnessMap: phys.roughnessMap ?? null,
        metalnessMap: phys.metalnessMap ?? null,
        emissive: phys.emissive ? phys.emissive.clone() : new THREE.Color(0x000000),
        emissiveMap: phys.emissiveMap ?? null,
        emissiveIntensity: phys.emissiveIntensity ?? 1,
        roughness: typeof phys.roughness === 'number' ? phys.roughness : 0.45,
        metalness: typeof phys.metalness === 'number' ? phys.metalness : 0.25,
        transparent: Boolean(phys.transparent || (typeof phys.transmission === 'number' && phys.transmission > 0.1)),
        opacity:
          typeof phys.transmission === 'number' && phys.transmission > 0.1
            ? Math.min(phys.opacity ?? 1, 0.55)
            : phys.opacity ?? 1,
        alphaTest: phys.alphaTest ?? 0,
        side: phys.side ?? THREE.FrontSide,
        envMapIntensity: phys.envMapIntensity ?? 1.0,
      })
    );
    sanitizedOrigMatCache.set(orig, clean);
    return clean;
  };

  const vanNormals = new WeakMap<THREE.Group, THREE.BufferAttribute>();
  const distantShapes = new Map<string, ReturnType<typeof simplifyCar>>();
  const distantPaints = new Map<string, THREE.BufferGeometry>();
  let distantMaterial: THREE.MeshLambertMaterial | undefined;
  const mountCarInstance = (template: THREE.Group, slot: CarGlbSlot): void => {
    const profile = CAR_VARIANT_PROFILES[slot.variant];
    const instance = template.clone(true);
    const paintMat = getClearcoatPaintMat(slot.bodyHex);
    const rimMat = resolveRimMat(slot.rimStyle);
    const paintNames = new Set(profile.paintMaterialNames);
    const glassNames = new Set(profile.glassMaterialNames);
    const headNames = new Set(profile.headlightMaterialNames);
    const tailNames = new Set(profile.taillightMaterialNames);
    const rimNames = new Set(profile.rimMaterialNames);
    const darkNames = new Set(profile.darkTrimMaterialNames);

    const perCarHeadMat = slot.onHeadlightMaterialReady
      ? trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xf8fafc,
            emissive: 0xfff8dc,
            emissiveIntensity: slot.isTraffic ? 1.5 : 0.25,
            roughness: 0.14,
            metalness: 0.12,
          })
        )
      : null;
    const activeHeadlightMat = perCarHeadMat ?? (slot.isTraffic ? trafficHeadlightMat : headlightMat);
    const perCarTailMat =
      slot.isTraffic && slot.onTaillightMaterialReady
        ? trackMat(
            new THREE.MeshStandardMaterial({
              color: 0xdc2626,
              emissive: 0xff1111,
              emissiveIntensity: 0.45,
              roughness: 0.14,
              metalness: 0.15,
            })
          )
        : null;
    const activeTaillightMat = perCarTailMat ?? (slot.isTraffic ? trafficTaillightMat : taillightMat);
    let lampGlassMat: THREE.MeshStandardMaterial | null = null;
    const getLampGlassMat = (): THREE.MeshStandardMaterial => {
      if (!lampGlassMat) {
        lampGlassMat = trackMat(glassMat.clone());
        lampGlassMat.name = 'CarLampGlassMat';
      }
      return lampGlassMat;
    };
    const lampMeshNamePattern =
      /(headlight|taillight|breaklight|foglight|revlight|reversinglight|indicator)/i;
    const lampMatNamePattern =
      /(light|luz|lens|lamp|indic|fog|break|rev|head|tail|glass\.002|red_glass)/i;
    const wheelOnlyMatPattern =
      /(BMW_E30_M3_(RIM|TIRE)|Brake_Disc|Brembo_Calipers|^Q7rin$|^llanta$|3DWheel1A|Calliper)/i;
    const lampMaterials = new Set<THREE.Material>();
    const wheelOnlyMaterials = new Set<THREE.Material>();

    const remapMaterial = (orig: THREE.Material): THREE.Material => {
      const name = orig.name || '';
      if (paintNames.has(name)) return paintMat;
      if (glassNames.has(name)) return glassMat;
      if (headNames.has(name)) return activeHeadlightMat;
      if (tailNames.has(name)) return activeTaillightMat;
      if (rimNames.has(name)) return rimMat;
      if (darkNames.has(name)) return darkTrimMat;
      return sanitizeOriginalCarMat(orig);
    };

    const remapForMesh = (orig: THREE.Material, isLampNamedMesh: boolean): THREE.Material => {
      const origName = orig.name || '';
      let mapped = remapMaterial(orig);
      if (isLampNamedMesh && mapped === glassMat) {
        mapped = getLampGlassMat();
      }
      if (
        mapped === activeHeadlightMat ||
        mapped === activeTaillightMat ||
        mapped === lampGlassMat ||
        lampMatNamePattern.test(origName)
      ) {
        lampMaterials.add(mapped);
      }
      if (wheelOnlyMatPattern.test(origName)) {
        wheelOnlyMaterials.add(mapped);
      }
      return mapped;
    };

    // Disable expensive per-triangle shadow-map rasterization on detailed GLB cars (use 2-tri ground contact shadow instead!)
    // Also hide unseen interior/engine submeshes behind opaque tinted glass (~500K+ tris saved across courtyard & street!)
    const hiddenInteriorPattern = /(InteriorA_Material1|EngineA_Material1|^Q7interior$|^xl6_int_)/i;
    // The XL6 export puts dashboard meshes under door nodes, and the Audi
    // gives them generic mesh names. Match their original material as well.
    const trafficInteriorPattern = /(?:dashboard|steering[_ .-]?wheel|interiortilling|windowinside|xl6_int_|Q7interior)/i;
    const hideTrafficInterior = slot.isTraffic && !slot.skipWorldCrashRegistry;
    instance.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      const trafficInterior = hideTrafficInterior && (trafficInteriorPattern.test(obj.name) ||
        (materials.length > 0 && materials.every(mat => trafficInteriorPattern.test(mat.name))));
      if (hiddenInteriorPattern.test(obj.name) || trafficInterior) {
        obj.visible = false;
        return;
      }
      const isLampNamedMesh = lampMeshNamePattern.test(obj.name || '');
      obj.castShadow = false;
      obj.receiveShadow = true;
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => remapForMesh(m, isLampNamedMesh));
      } else if (obj.material) {
        obj.material = remapForMesh(obj.material, isLampNamedMesh);
      }
    });

    // Straighten BMW M3 E30 front wheels, brake discs, calipers & logos from -28.7° showroom pose to 0° dead-straight
    if (slot.variant === 'SEDAN') {
      const bmwFrontWheelPattern = /^(BMW_E30_M3_(RIM|TIRE)|Brake_disc|Brembo_Calipers|Logo_Plane)/i;
      instance.traverse((obj) => {
        if (bmwFrontWheelPattern.test(obj.name || '') && Math.abs(obj.rotation.y) > 0.01) {
          obj.rotation.y = 0;
        }
      });
    }

    // Align raw GLB forward axis to +Z, then compute bounding box for exact real-world scaling & ground snap
    const holder = new THREE.Group();
    holder.name = `OpenSourceCarGLB-${slot.variant}`;
    instance.rotation.y = profile.alignYaw;
    holder.add(instance);
    holder.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(instance);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

    const scaledSize = new THREE.Vector3(1.85, 1.5, slot.targetLength ?? profile.defaultLength);
    if (rawSize.z > 1e-4 && rawSize.y > 1e-4 && rawSize.x > 1e-4) {
      const targetLen = slot.targetLength ?? profile.defaultLength;
      const baseScale = targetLen / rawSize.z;
      const wf = slot.widthFactor ?? profile.widthFactor;
      const hf = slot.heightFactor ?? profile.heightFactor;
      instance.scale.set(baseScale * wf, baseScale * hf, baseScale);
      holder.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3().setFromObject(instance);
      scaledBox.getSize(scaledSize);
      const center = new THREE.Vector3();
      scaledBox.getCenter(center);
      // Center X/Z at origin and ground tire bottoms cleanly at local y = 0
      instance.position.set(-center.x, -scaledBox.min.y, -center.z);
      holder.updateMatrixWorld(true);
    }

    // Add 1 ultra-cheap 2-triangle soft radial-feathered ground contact shadow under the chassis
    const shadowQuad = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    shadowQuad.name = 'CarContactShadow';
    shadowQuad.scale.set(scaledSize.x * 1.12, 1, scaledSize.z * 1.08);
    shadowQuad.position.set(0, 0.015, 0);
    shadowQuad.castShadow = false;
    shadowQuad.receiveShadow = false;
    holder.add(shadowQuad);

    // Extract axle-centered wheel pivots (and front steering parent pivots) before freezing static bodywork
    const wheelSpinPivots: THREE.Object3D[] = [];
    const frontSteerPivots: THREE.Object3D[] = [];
    const frontSteerSet = new Set<THREE.Object3D>();
    const wheelRootPivots: THREE.Object3D[] = [];
    const splitSpinPivotSet = new Set<THREE.Object3D>();
    const dynamicWheelNodes = new Set<THREE.Object3D>();
    if (slot.variant === 'CALYA' || slot.onWheelsReady || slot.onFrontSteerPivotsReady) {
      holder.updateMatrixWorld(true);
      const wheelTargets: THREE.Object3D[] = [];
      const wheelGroupPattern =
        /^(Q7wheel\d+|wheel_rf(\.?\d+)?|BMW_E30_M3_(RIM|TIRE).*|Brake_disc.*)$/i;
      const bodyTrimExcludePattern =
        /(xl6_ext|xl6_int|console|dash|seat|door|boot|bumper|body|chassis|mirror|caliper|dummy)/i;
      const collectWheelTargets = (node: THREE.Object3D) => {
        const name = node.name || '';
        if (name && !bodyTrimExcludePattern.test(name)) {
          if (wheelGroupPattern.test(name)) {
            wheelTargets.push(node);
            return; // Keep entire wheel assembly (tire + rim + spokes) as one rigid rotating unit
          }
          if (node instanceof THREE.Mesh && /wheel/i.test(name)) {
            wheelTargets.push(node);
            return;
          }
        }
        for (const child of node.children) {
          collectWheelTargets(child);
        }
      };
      collectWheelTargets(instance);

      for (const wt of wheelTargets) {
        const wBox = new THREE.Box3().setFromObject(wt);
        const wSize = new THREE.Vector3();
        wBox.getSize(wSize);
        const maxDim = Math.max(wSize.x, wSize.y, wSize.z);
        const wCenter = new THREE.Vector3();
        wBox.getCenter(wCenter);

        // Merged 4-wheel car mesh (e.g. Hyundai Ioniq 5 N `Wheel1A`): split by quadrant into 4 independent axle pivots
        if (
          wt instanceof THREE.Mesh &&
          /wheel/i.test(wt.name || '') &&
          wSize.x > 1.0 &&
          wSize.z > 1.2
        ) {
          const splitRes = splitMergedFourCarWheels(wt, holder);
          for (const g of splitRes.createdGeometries) disposableGeometries.add(g);
          for (const sp of splitRes.spinPivots) {
            wheelSpinPivots.push(sp);
            splitSpinPivotSet.add(sp);
            dynamicWheelNodes.add(sp);
            sp.traverse((child) => dynamicWheelNodes.add(child));
          }
          for (const st of splitRes.frontSteerPivots) {
            frontSteerPivots.push(st);
            frontSteerSet.add(st);
            dynamicWheelNodes.add(st);
          }
          for (const rp of splitRes.rootPivots) {
            wheelRootPivots.push(rp);
            dynamicWheelNodes.add(rp);
          }
          continue;
        }

        // Only accept true wheel-sized assemblies positioned on left/right axles at axle height
        if (
          !Number.isFinite(wCenter.x) ||
          !Number.isFinite(wCenter.y) ||
          !Number.isFinite(wCenter.z) ||
          maxDim < 0.25 ||
          maxDim > 0.98 ||
          wCenter.y > 0.62 ||
          Math.abs(wCenter.x) < 0.35
        ) {
          continue;
        }
        // Merge concentric wheel parts (e.g. separate RIM + TIRE + Brake_disc sibling nodes) onto the same axle pivot
        let spinPivot = wheelSpinPivots.find((p) => {
          const host = p.parent && frontSteerSet.has(p.parent) ? p.parent : p;
          return host.position.distanceTo(wCenter) < 0.16;
        });
        if (!spinPivot) {
          spinPivot = new THREE.Group();
          spinPivot.name = `${wt.name}_SpinPivot`;
          if (wCenter.z > 0.1) {
            const steerPivot = new THREE.Group();
            steerPivot.name = `${wt.name}_SteerPivot`;
            steerPivot.position.copy(wCenter);
            steerPivot.add(spinPivot);
            holder.add(steerPivot);
            frontSteerPivots.push(steerPivot);
            frontSteerSet.add(steerPivot);
            wheelRootPivots.push(steerPivot);
            dynamicWheelNodes.add(steerPivot);
          } else {
            spinPivot.position.copy(wCenter);
            holder.add(spinPivot);
            wheelRootPivots.push(spinPivot);
          }
          holder.updateMatrixWorld(true);
          wheelSpinPivots.push(spinPivot);
          dynamicWheelNodes.add(spinPivot);
        }
        spinPivot.attach(wt);
        wt.traverse((child) => dynamicWheelNodes.add(child));
      }
    }

    // Detach procedural fallback from scene graph so it emits 0 draw calls
    // Winding-safe static mesh batching merges mirrored negative-determinant car panels cleanly by material!
    slot.fallbackGroup.visible = false;
    slot.fallbackGroup.parent?.remove(slot.fallbackGroup);
    slot.carRoot.add(holder);
    const preservedCarMats = new Set<THREE.Material>([
      paintMat,
      ...wheelOnlyMaterials,
      ...lampMaterials,
    ]);
    const bodyBatch = batchStaticMeshes(holder, {
      includeNamedMeshes: true,
      includeTransparent: true,
      excludeSubtrees: wheelRootPivots,
      excludeObjects: [shadowQuad],
      batchNamePrefix: 'CarBodyBatch',
      minBucketSize: 1,
      mergeByColor: true,
      excludeFromColorMergeMaterials: preservedCarMats,
    });
    for (const g of bodyBatch.mergedGeometries) {
      // Recompute clean outward normals immediately after winding-safe batching so pre-crash shading
      // matches post-crash `computeVertexNormals()` identically (no dark mirrored-normal blotches or shading pop on impact!)
      g.computeVertexNormals();
      disposableGeometries.add(g);
    }
    for (const bm of bodyBatch.mergedMeshes) {
      const m = bm.material as THREE.Material;
      // Batching expands indexed panels to triangle soup. Smooth only the
      // painted shell, preserving sharp folds and independent damage buffers.
      if (profile.key === 'van' && m === paintMat) {
        const g = bm.geometry;
        let normals = vanNormals.get(template);
        if (!normals || normals.count !== g.attributes.position.count) {
          normals = toCreasedNormals(g, Math.PI / 4).attributes.normal as THREE.BufferAttribute;
          vanNormals.set(template, normals.clone());
        } else {
          g.setAttribute('normal', normals.clone());
        }
      }
      if (m.name?.endsWith('#vc')) disposableMaterials.add(m);
    }
    if (wheelSpinPivots.length > 0) {
      for (const spinPivot of wheelSpinPivots) {
        // Calya uses one shared, axle-centred mesh per wheel. Rebatching it
        // would strip the baked tire, rim and spoke colours.
        if (slot.variant === 'CALYA') continue;
        const wBatch = batchStaticMeshes(spinPivot, {
          includeNamedMeshes: true,
          batchNamePrefix: 'CarWheelBatch',
          minBucketSize: 1,
          mergeByColor: true,
        });
        for (const g of wBatch.mergedGeometries) {
          disposableGeometries.add(g);
        }
        for (const m of wBatch.mergedMeshes) {
          const mat = m.material as THREE.Material;
          if (mat.name?.endsWith('#vc')) disposableMaterials.add(mat);
          dynamicWheelNodes.add(m);
        }
        if (!splitSpinPivotSet.has(spinPivot)) {
          const host =
            spinPivot.parent && frontSteerSet.has(spinPivot.parent) ? spinPivot.parent : spinPivot;
          circularizeWheelPivotGeometries(spinPivot, host);
        }
      }
      holder.updateMatrixWorld(true);
      holder.traverse((n) => {
        if (n === holder || dynamicWheelNodes.has(n)) return;
        n.updateMatrix();
        n.matrixAutoUpdate = false;
      });
      slot.onWheelsReady?.(wheelSpinPivots);
      if (frontSteerPivots.length > 0) {
        slot.onFrontSteerPivotsReady?.(frontSteerPivots);
      }
    } else {
      freezeStaticTransforms(holder);
    }
    if (perCarHeadMat) {
      slot.onHeadlightMaterialReady?.(perCarHeadMat);
    }
    if (perCarTailMat) {
      slot.onTaillightMaterialReady?.(perCarTailMat);
    }
    if (slot.onBodyProfileReady) {
      holder.updateMatrixWorld(true);
      const invHolderWorld = holder.matrixWorld.clone().invert();
      const meshToHolder = new THREE.Matrix4();
      const tmpV = new THREE.Vector3();
      let maxRoofY = -Infinity;
      let maxDoorX = -Infinity;
      const roofPointsZ: Array<{ y: number; z: number }> = [];
      const doorYMin = scaledSize.y * 0.34;
      const doorYMax = scaledSize.y * 0.62;
      const doorZMax = scaledSize.z * 0.25;

      holder.traverse((n) => {
        if (!(n instanceof THREE.Mesh) || n === shadowQuad || dynamicWheelNodes.has(n)) return;
        const pos = n.geometry.getAttribute('position');
        if (!pos) return;
        meshToHolder.multiplyMatrices(invHolderWorld, n.matrixWorld);
        for (let vi = 0; vi < pos.count; vi += 1) {
          tmpV.fromBufferAttribute(pos, vi).applyMatrix4(meshToHolder);
          const ax = Math.abs(tmpV.x);
          const az = Math.abs(tmpV.z);
          if (ax < 0.38 && az < 0.65) {
            if (tmpV.y > maxRoofY) maxRoofY = tmpV.y;
            roofPointsZ.push({ y: tmpV.y, z: tmpV.z });
          }
          if (tmpV.y >= doorYMin && tmpV.y <= doorYMax && az < doorZMax) {
            if (ax > maxDoorX) maxDoorX = ax;
          }
        }
      });

      const resolvedRoofY = maxRoofY > 0.5 ? maxRoofY : scaledSize.y;
      let sumRoofZ = 0;
      let roofZCount = 0;
      for (let ri = 0; ri < roofPointsZ.length; ri += 1) {
        if (roofPointsZ[ri].y >= resolvedRoofY - 0.05) {
          sumRoofZ += roofPointsZ[ri].z;
          roofZCount += 1;
        }
      }
      const resolvedRoofZ =
        roofZCount > 0 ? THREE.MathUtils.clamp(sumRoofZ / roofZCount, -0.55, 0.35) : -0.12;
      const resolvedDoorX =
        maxDoorX > 0.4
          ? THREE.MathUtils.clamp(maxDoorX, scaledSize.x * 0.43, scaledSize.x * 0.505)
          : scaledSize.x * 0.48;

      slot.onBodyProfileReady({
        size: scaledSize.clone(),
        roofY: resolvedRoofY,
        roofZ: resolvedRoofZ,
        doorOuterX: resolvedDoorX,
      });
    }
    // Keep the actual driver and all nearby cars at full detail. Distant
    // instances share one simplified shell per model and paint colour.
    if (!slot.skipWorldCrashRegistry && scaledSize.x > 0 && scaledSize.y > 0 && scaledSize.z > 0) {
      // A parked car may load first. Don't reuse its untextured proxy for moving traffic.
      const model = slot.isTraffic ? 'traffic:' + slot.variant : slot.variant;
      let shape = distantShapes.get(model);
      if (!shape) {
        shape = simplifyCar(holder, scaledSize, paintMat, slot.isTraffic);
        distantShapes.set(model, shape);
        if (shape.surface) {
          trackMat(shape.surface.mat);
          if (shape.surface.layers) disposableTextures.add(shape.surface.layers);
        }
      }
      const key = model + ':' + paintMat.color.getHexString();
      let geometry = distantPaints.get(key);
      if (!geometry) {
        geometry = trackGeo(shape.geometryFor(paintMat.color));
        distantPaints.set(key, geometry);
      }
      if (geometry.attributes.position.count) {
        const material = shape.surface?.mat ??
          (distantMaterial ??= trackMat(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
        const far = new THREE.Mesh(geometry, material);
        far.scale.copy(scaledSize);
        far.visible = false;
        const lod = new THREE.LOD();
        lod.addLevel(holder,0);
        lod.addLevel(far,slot.isTraffic ? 43 : 34,.14);
        slot.carRoot.add(lod);
      }
    }
    const crashId = slotToCrashId.get(slot);
    const rawCrashEntry = crashId ? worldCrashableCars.get(crashId) : undefined;
    const crashEntry =
      rawCrashEntry && rawCrashEntry.carRoot === slot.carRoot ? rawCrashEntry : undefined;
    if (slot.onBodyGeometriesReady || crashEntry) {
      const mutableBodyGeos: THREE.BufferGeometry[] = [];
      const batchedMeshSet = new Set<THREE.Object3D>(bodyBatch.mergedMeshes);
      for (let i = 0; i < bodyBatch.mergedMeshes.length; i += 1) {
        const bm = bodyBatch.mergedMeshes[i];
        const mat = bm.material as THREE.Material;
        if (wheelOnlyMaterials.has(mat)) continue;
        // Only primary painted bodywork may hinge open as the hood; grilles, bumpers, lights, trim & underbody stay grounded
        bm.geometry.userData.carHoodEligible = mat === paintMat;
        bm.geometry.userData.carLampCluster = lampMaterials.has(mat);
        mutableBodyGeos.push(bm.geometry);
      }
      // Also include any unbatched non-wheel/non-shadow meshes (e.g. multi-material panels) so no car part is skipped by dents
      holder.traverse((n) => {
        if (
          n instanceof THREE.Mesh &&
          n !== shadowQuad &&
          !batchedMeshSet.has(n) &&
          !dynamicWheelNodes.has(n)
        ) {
          const mat = !Array.isArray(n.material) ? n.material : null;
          if (mat && wheelOnlyMaterials.has(mat)) return;
          const clonedGeo = n.geometry.clone();
          clonedGeo.userData.carHoodEligible = mat === paintMat;
          clonedGeo.userData.carLampCluster = Boolean(mat && lampMaterials.has(mat));
          n.geometry = clonedGeo;
          disposableGeometries.add(clonedGeo);
          mutableBodyGeos.push(clonedGeo);
        }
      });
      if (slot.onBodyGeometriesReady) {
        slot.onBodyGeometriesReady(mutableBodyGeos);
      }
      if (crashEntry) {
        crashEntry.bodyGeos = mutableBodyGeos;
        crashEntry.wheels = wheelSpinPivots;
        crashEntry.frontSteerPivots = frontSteerPivots;
        crashEntry.halfLength = Math.max(1.2, scaledSize.z * 0.485);
        crashEntry.halfWidth = Math.max(0.65, Math.min(0.92, scaledSize.x * 0.46));
        if (perCarHeadMat) crashEntry.headMat = perCarHeadMat;
        if (perCarTailMat) crashEntry.tailMat = perCarTailMat;
        if (crashEntry.recordedImpacts.length > 0) {
          for (const imp of crashEntry.recordedImpacts) {
            deformCarBodyGeometry(
              mutableBodyGeos,
              imp.zone,
              imp.localOffsetX,
              imp.dentStrength,
              crashEntry.halfLength,
              crashEntry.halfWidth
            );
          }
          applyBrokenLampDetachment(
            mutableBodyGeos,
            crashEntry.damageState,
            crashEntry.halfLength,
            crashEntry.halfWidth
          );
          if (wheelSpinPivots.length > 0) {
            applyCarWheelDamageVisuals(
              wheelSpinPivots,
              frontSteerPivots,
              crashEntry.damageState,
              0
            );
          }
          if (crashEntry.damageState.hoodOpenRatio > 0) {
            applyHoodOpenDeformation(
              mutableBodyGeos,
              crashEntry.damageState.hoodOpenRatio * 0.48,
              crashEntry.halfLength,
              crashEntry.halfWidth
            );
            const bounds = extractHoodBounds(mutableBodyGeos);
            if (bounds) crashEntry.crashFx?.syncHoodBounds(bounds);
          }
        }
      }
    }
  };

  return {
    registerSlot: (slot: CarGlbSlot) => {
      slots.push(slot);
      const prefix = scopePrefix ?? 'car';
      let parkedId: string | undefined;
      if (slot.drivable && !slot.isTraffic) {
        parkedId = slot.drivableId ?? `${prefix}-${++globalParkedCarSeq}`;
        parkedCarRegistry.set(parkedId, {
          id: parkedId,
          carRoot: slot.carRoot,
          variant: slot.variant,
          bodyHex: slot.bodyHex,
          targetLength: slot.targetLength,
          heightFactor: slot.heightFactor,
          colliderId: slot.colliderId,
          taken: false,
        });
        registeredParkedIds.push(parkedId);
      }
      if (!slot.skipWorldCrashRegistry) {
        const crashId =
          parkedId ?? slot.crashId ?? slot.drivableId ?? `${prefix}-crash-${++globalCrashCarSeq}`;
        const profile = CAR_VARIANT_PROFILES[slot.variant];
        const len = slot.targetLength ?? profile.defaultLength;
        worldCrashableCars.set(crashId, {
          id: crashId,
          carRoot: slot.carRoot,
          fallbackGroup: slot.fallbackGroup,
          variant: slot.variant,
          halfLength: len * 0.49,
          halfWidth: slot.variant === 'CALYA' ? 0.825 : 0.92,
          isTraffic: Boolean(slot.isTraffic),
          bodyGeos: [],
          fallbackGeos: [],
          wheels: [],
          frontSteerPivots: [],
          damageState: createInitialCarDamageState(),
          recordedImpacts: [],
          crashFx: null,
          headMat: null,
          tailMat: null,
          lastImpactMs: 0,
        });
        registeredCrashIds.push(crashId);
        slotToCrashId.set(slot, crashId);
      }
    },
    startLoading: () => {
      if (started || disposed || slots.length === 0) return Promise.resolve();
      const isJsdomEnv =
        typeof window !== 'undefined' && /jsdom/i.test(window.navigator?.userAgent ?? '');
      if (isJsdomEnv) return Promise.resolve();
      started = true;

      const byKey = new Map<CarAssetKey, CarGlbSlot[]>();
      for (const slot of slots) {
        const key = CAR_VARIANT_PROFILES[slot.variant].key;
        const arr = byKey.get(key) ?? [];
        arr.push(slot);
        byKey.set(key, arr);
      }

      const promises: Promise<void>[] = [];
      for (const [key, keySlots] of byKey.entries()) {
        promises.push(
          loadSharedCarTemplate(key).then((templateScene) => {
            if (disposed || !templateScene) return;
            for (const slot of keySlots) {
              mountCarInstance(templateScene, slot);
            }
          })
        );
      }
      return Promise.all(promises).then(() => undefined);
    },
    dispose: () => {
      disposed = true;
      for (const id of registeredParkedIds) {
        const entry = parkedCarRegistry.get(id);
        if (entry?.colliderId) {
          takenCarColliderIds.delete(entry.colliderId);
        }
        const extraIds = extraTakenCollidersByCarId.get(id);
        if (extraIds) {
          for (const cid of extraIds) takenCarColliderIds.delete(cid);
          extraTakenCollidersByCarId.delete(id);
        }
        parkedCarRegistry.delete(id);
      }
      registeredParkedIds.length = 0;
      for (const cid of registeredCrashIds) {
        const cEntry = worldCrashableCars.get(cid);
        if (cEntry) {
          cEntry.crashFx?.dispose();
          activeDamagedWorldCars.delete(cEntry);
          worldCrashableCars.delete(cid);
        }
      }
      registeredCrashIds.length = 0;
      slotToCrashId.clear();
      void disposeSceneMeshes;
      void trackOriginalMaterialAndTextures;
      for (const g of disposableGeometries) g.dispose();
      for (const t of disposableTextures) t.dispose();
      for (const m of disposableMaterials) m.dispose();
      disposableGeometries.clear();
      distantShapes.clear();
      distantPaints.clear();
      disposableTextures.clear();
      disposableMaterials.clear();
      paintMatCache.clear();
      sanitizedOrigMatCache.clear();
    },
  };
}

export interface DrivableCarVisualHandle {
  root: THREE.Group;
  setCabinView: (eyeHeight?: number) => void;
  setActiveState: (active: boolean) => void;
  setBraking: (braking: boolean) => void;
  setSuspension: (pitchX: number, rollZ: number) => void;
  spinWheels: (deltaRad: number) => void;
  setSteerAngle: (steerRad: number) => void;
  applyCrashImpact: (
    zone: CarDamageZone,
    localOffsetX: number,
    impactSpeed: number
  ) => CarImpactEvaluation;
  updateEffects: (dtSec: number, carSpeed: number) => void;
  getDamageState: () => CarDamageState;
  getCollisionBox: (x:number, z:number, yaw:number) => ReturnType<typeof computeDeformedCarObb>;
  getRecordedImpacts: () => WorldCarImpactRecord[];
  repair: () => void;
  dispose: () => void;
}

/**
 * Builds a drivable 3D car visual facing local -Z (matching Three.js player & motorcycle
 * forward vector `(-sin(yaw), 0, -cos(yaw))`), mounting the shared realistic GLB model
 * asynchronously with spinning wheels, LED headlights, dynamic brake taillights, suspension
 * pitch/roll, and real-time 3D vertex deformation ("penyok") + crash sparks/smoke.
 */
export function createDrivableCarVisual(
  variant: OpenSourceCarVariant,
  bodyHex: number,
  opts?: {
    active?: boolean;
    targetLength?: number;
    heightFactor?: number;
    initialImpacts?: ReadonlyArray<{ zone: CarDamageZone; localOffsetX: number; impactSpeed: number }>;
  }
): DrivableCarVisualHandle {
  const root = new THREE.Group();
  root.name = `DrivableCar_${variant}`;

  const suspensionGroup = new THREE.Group();
  suspensionGroup.name = 'CarSuspensionPivot';
  root.add(suspensionGroup);

  // Inner carRoot faces local +Z as expected by OpenSourceCarManager; rotating PI aligns it to local -Z!
  const carRoot = new THREE.Group();
  carRoot.rotation.y = Math.PI;
  suspensionGroup.add(carRoot);

  const localGeos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  // Subdivided procedural fallback so vertex denting works immediately even before GLB mounts
  const fallbackGroup = new THREE.Group();
  const profile = CAR_VARIANT_PROFILES[variant];
  const len = opts?.targetLength ?? profile.defaultLength;
  let halfWidth = .89;
  let halfLen = len * .47;
  const bodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.24, metalness: 0.45 })
  );
  const cabinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x162430, roughness: 0.14, metalness: 0.25 })
  );
  const wheelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.9 }));

  const chassisGeo = trackGeo(new THREE.BoxGeometry(1.78, 0.56, len * 0.94, 6, 3, 10));
  chassisGeo.translate(0, 0.54, 0);
  const chassis = new THREE.Mesh(chassisGeo, bodyMat);
  const cabinGeo = trackGeo(new THREE.BoxGeometry(1.52, 0.48, len * 0.52, 4, 2, 6));
  cabinGeo.translate(0, 1.02, -0.15);
  const cabin = new THREE.Mesh(cabinGeo, cabinMat);
  fallbackGroup.add(chassis, cabin);
  const fallbackBodyGeos: THREE.BufferGeometry[] = [chassisGeo, cabinGeo];

  const fallbackWheels: THREE.Object3D[] = [];
  const fallbackFrontSteerPivots: THREE.Object3D[] = [];
  const wGeo = trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14));
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-0.84, len * 0.3],
    [0.84, len * 0.3],
    [-0.84, -len * 0.3],
    [0.84, -len * 0.3],
  ]) {
    const wMesh = new THREE.Mesh(wGeo, wheelMat);
    if (wz > 0) {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wx, 0.34, wz);
      steerPivot.add(wMesh);
      fallbackGroup.add(steerPivot);
      fallbackFrontSteerPivots.push(steerPivot);
    } else {
      wMesh.position.set(wx, 0.34, wz);
      fallbackGroup.add(wMesh);
    }
    fallbackWheels.push(wMesh);
  }
  // Fallback-only headlight/taillight strips (mounted inside fallbackGroup so they detach cleanly once GLB loads — zero floating lamps!)
  const fbHeadMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff8dc }));
  const fbTailMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2222 }));
  const lampGeo = trackGeo(new THREE.BoxGeometry(0.3, 0.08, 0.03));
  const fbHlLeft = new THREE.Mesh(lampGeo, fbHeadMat);
  fbHlLeft.position.set(0.58, 0.62, len * 0.47);
  const fbHlRight = new THREE.Mesh(lampGeo, fbHeadMat);
  fbHlRight.position.set(-0.58, 0.62, len * 0.47);
  const fbTlLeft = new THREE.Mesh(lampGeo, fbTailMat);
  fbTlLeft.position.set(0.58, 0.68, -len * 0.47);
  const fbTlRight = new THREE.Mesh(lampGeo, fbTailMat);
  fbTlRight.position.set(-0.58, 0.68, -len * 0.47);
  fallbackGroup.add(fbHlLeft, fbHlRight, fbTlLeft, fbTlRight);
  carRoot.add(fallbackGroup);

  const crashFx = createCarCrashEffects(suspensionGroup, halfLen);
  // Draw only the nose of the actual vehicle inside the cabin. Share the
  // live position buffer so dents, hood motion and repairs match third person.
  const nose = new THREE.Group();
  nose.rotation.y = Math.PI;
  nose.visible = false;
  suspensionGroup.add(nose);
  let noseSource: THREE.BufferGeometry | undefined;
  function syncNose() {
    const source = glbBodyGeos.length ? glbBodyGeos.find(g => g.userData.carHoodEligible) : chassisGeo;
    if (!source || source === noseSource) return;
    noseSource = source;
    nose.clear();
    const pos = source.attributes.position;
    const original = source.userData.carOrigPositions as Float32Array | undefined;
    const indices: number[] = [];
    const index = source.index;
    for (let i=0; i<(index?.count ?? pos.count); i+=3) {
      const a = index ? index.getX(i) : i;
      const b = index ? index.getX(i+1) : i+1;
      const c = index ? index.getX(i+2) : i+2;
      const z = original ? original[a*3+2]+original[b*3+2]+original[c*3+2]
        : pos.getZ(a)+pos.getZ(b)+pos.getZ(c);
      // The driver's cabin supplies its own side mirrors. Exclude the painted
      // backs of the GLB mirrors and door frames from this hood-only pass.
      const edge = Math.max(Math.abs(pos.getX(a)),Math.abs(pos.getX(b)),Math.abs(pos.getX(c)));
      if (edge > halfWidth * .83 && z < 3*halfLen*.61) continue;
      if (z > 3*halfLen*.34 && Math.max(pos.getY(a),pos.getY(b),pos.getY(c)) < 1.28) {
        indices.push(a,b,c);
      }
    }
    const geo = trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position',pos);
    geo.setAttribute('normal',source.attributes.normal);
    geo.setIndex(indices);
    const panel = new THREE.Mesh(geo,bodyMat);
    panel.frustumCulled = false;
    nose.add(panel);
  }

  let glbWheels: THREE.Object3D[] = [];
  let glbFrontSteerPivots: THREE.Object3D[] = [];
  let glbBodyGeos: THREE.BufferGeometry[] = [];
  let glbHeadMat: THREE.MeshStandardMaterial | null = null;
  let glbTailMat: THREE.MeshStandardMaterial | null = null;
  let isActive = Boolean(opts?.active);
  let isBraking = false;
  let lastSteerAngle = 0;
  let damageState: CarDamageState = createInitialCarDamageState();
  const recordedImpacts: WorldCarImpactRecord[] = [];

  const syncWheelDamageVisuals = () => {
    const activeWheels = glbWheels.length > 0 ? glbWheels : fallbackWheels;
    const activeFront = glbFrontSteerPivots.length > 0 ? glbFrontSteerPivots : fallbackFrontSteerPivots;
    applyCarWheelDamageVisuals(activeWheels, activeFront, damageState, lastSteerAngle);
  };

  const updateLampVisuals = () => {
    fbHlLeft.visible = isActive && !damageState.frontLeftLampBroken;
    fbHlRight.visible = isActive && !damageState.frontRightLampBroken;
    fbTlLeft.visible = isActive && !damageState.rearLeftLampBroken;
    fbTlRight.visible = isActive && !damageState.rearRightLampBroken;
    if (glbHeadMat) {
      const bothFrontBroken = damageState.frontLeftLampBroken && damageState.frontRightLampBroken;
      const oneFrontBroken = damageState.frontLeftLampBroken || damageState.frontRightLampBroken;
      glbHeadMat.emissiveIntensity =
        !isActive || bothFrontBroken ? 0.02 : oneFrontBroken ? 0.75 : 1.85;
    }
    if (glbTailMat) {
      const bothRearBroken = damageState.rearLeftLampBroken && damageState.rearRightLampBroken;
      const oneRearBroken = damageState.rearLeftLampBroken || damageState.rearRightLampBroken;
      const baseTail = isBraking ? 3.8 : 0.65;
      glbTailMat.emissiveIntensity =
        !isActive || bothRearBroken ? 0.05 : oneRearBroken ? baseTail * 0.5 : baseTail;
    }
  };
  updateLampVisuals();

  const singleCarManager = createOpenSourceCarManager();
  singleCarManager.registerSlot({
    carRoot,
    fallbackGroup,
    variant,
    bodyHex,
    targetLength: opts?.targetLength,
    heightFactor: opts?.heightFactor,
    isTraffic: true,
    castShadow: true,
    skipWorldCrashRegistry: true,
    onBodyProfileReady: ({ size, doorOuterX }) => {
      halfWidth = doorOuterX;
      halfLen = size.z * .5;
    },
    onWheelsReady: (wheels) => {
      glbWheels = wheels;
      syncWheelDamageVisuals();
    },
    onFrontSteerPivotsReady: (steerPivots) => {
      glbFrontSteerPivots = steerPivots;
      syncWheelDamageVisuals();
    },
    onHeadlightMaterialReady: (mat) => {
      glbHeadMat = mat;
      updateLampVisuals();
    },
    onTaillightMaterialReady: (mat) => {
      glbTailMat = mat;
      updateLampVisuals();
    },
    onBodyGeometriesReady: (geos) => {
      glbBodyGeos = geos;
      if (nose.visible) syncNose();
      // Replay any crash dents, broken lamp detachments & popped hood that occurred before the GLB finished streaming in
      for (const imp of recordedImpacts) {
        deformCarBodyGeometry(glbBodyGeos, imp.zone, imp.localOffsetX, imp.dentStrength, halfLen, halfWidth);
      }
      if (recordedImpacts.length > 0) {
        applyBrokenLampDetachment(glbBodyGeos, damageState, halfLen, halfWidth);
      }
      if (damageState.hoodOpenRatio > 0) {
        applyHoodOpenDeformation(
          glbBodyGeos,
          Math.max(crashFx.getHoodAngleRad(), damageState.hoodOpenRatio * 0.48),
          halfLen,
          halfWidth
        );
        const bounds = extractHoodBounds(glbBodyGeos);
        if (bounds) crashFx.syncHoodBounds(bounds);
      }
    },
  });
  void singleCarManager.startLoading();

  const applyCrashImpactInternal = (
    zone: CarDamageZone,
    localOffsetX: number,
    impactSpeed: number,
    emitBurst: boolean
  ): CarImpactEvaluation => {
    const prevState = damageState;
    const evalRes = evaluateCarImpact(prevState, impactSpeed, zone, localOffsetX);
    if (!evalRes.applied) return evalRes;
    const newlyBrokenLamps = getNewlyBrokenLampCorners(prevState, evalRes.nextState);
    damageState = evalRes.nextState;
    recordedImpacts.push({ zone, localOffsetX, impactSpeed, dentStrength: evalRes.dentStrength });
    const activeGeos = glbBodyGeos.length > 0 ? glbBodyGeos : fallbackBodyGeos;
    deformCarBodyGeometry(activeGeos, zone, localOffsetX, evalRes.dentStrength, halfLen, halfWidth);
    applyBrokenLampDetachment(activeGeos, damageState, halfLen, halfWidth);
    syncWheelDamageVisuals();
    if (emitBurst) {
      crashFx.triggerImpactBurst(zone, localOffsetX, evalRes.dentStrength);
      if (newlyBrokenLamps.length > 0) {
        crashFx.triggerLampDetachBurst(newlyBrokenLamps);
      }
    }
    crashFx.syncDamageVisuals(damageState);
    if (damageState.hoodOpenRatio > 0) {
      applyHoodOpenDeformation(
        activeGeos,
        Math.max(crashFx.getHoodAngleRad(), damageState.hoodOpenRatio * 0.25),
        halfLen,
        halfWidth
      );
      const bounds = extractHoodBounds(activeGeos);
      if (bounds) crashFx.syncHoodBounds(bounds);
    }
    updateLampVisuals();
    return evalRes;
  };

  // Preserve pre-existing dents, popped hood & smoke if mounting an already-crashed parked car
  if (opts?.initialImpacts && opts.initialImpacts.length > 0) {
    for (const imp of opts.initialImpacts) {
      applyCrashImpactInternal(imp.zone, imp.localOffsetX, imp.impactSpeed, false);
    }
  }

  return {
    root,
    setCabinView: (eyeHeight) => {
      const inside = eyeHeight !== undefined;
      if (inside === nose.visible) return;
      carRoot.visible = !inside;
      nose.visible = inside;
      if (inside) syncNose();
      crashFx.setCabinView(eyeHeight);
    },
    setActiveState: (active: boolean) => {
      isActive = active;
      updateLampVisuals();
    },
    setBraking: (braking: boolean) => {
      if (isBraking === braking) return;
      isBraking = braking;
      updateLampVisuals();
    },
    setSuspension: (pitchX: number, rollZ: number) => {
      suspensionGroup.rotation.x = pitchX;
      suspensionGroup.rotation.z = rollZ;
    },
    spinWheels: (deltaRad: number) => {
      if (!Number.isFinite(deltaRad) || Math.abs(deltaRad) < 1e-6) return;
      const list = glbWheels.length > 0 ? glbWheels : fallbackWheels;
      for (let i = 0; i < list.length; i += 1) {
        list[i].rotation.x += deltaRad;
      }
      syncWheelDamageVisuals();
    },
    setSteerAngle: (steerRad: number) => {
      lastSteerAngle = Number.isFinite(steerRad) ? THREE.MathUtils.clamp(steerRad, -0.55, 0.55) : 0;
      syncWheelDamageVisuals();
    },
    applyCrashImpact: (zone, localOffsetX, impactSpeed) =>
      applyCrashImpactInternal(zone, localOffsetX, impactSpeed, true),
    updateEffects: (dtSec, carSpeed) => {
      const hoodAngle = crashFx.update(dtSec, carSpeed);
      if (damageState.hoodOpenRatio > 0 || hoodAngle > 0.006) {
        const activeGeos = glbBodyGeos.length > 0 ? glbBodyGeos : fallbackBodyGeos;
        applyHoodOpenDeformation(activeGeos, hoodAngle, halfLen, halfWidth);
      }
    },
    getDamageState: () => damageState,
    getCollisionBox: (x,z,yaw) => computeDeformedCarObb(x,z,yaw,halfWidth,halfLen,damageState,false),
    getRecordedImpacts: () =>
      recordedImpacts.map((imp) => ({
        zone: imp.zone,
        localOffsetX: imp.localOffsetX,
        impactSpeed: imp.impactSpeed,
        dentStrength: imp.dentStrength,
      })),
    repair: () => {
      damageState = createInitialCarDamageState();
      recordedImpacts.length = 0;
      repairCarBodyGeometry(fallbackBodyGeos);
      if (glbBodyGeos.length > 0) {
        repairCarBodyGeometry(glbBodyGeos);
      }
      applyCarWheelDamageVisuals(fallbackWheels, fallbackFrontSteerPivots, damageState, lastSteerAngle);
      if (glbWheels.length > 0) {
        applyCarWheelDamageVisuals(glbWheels, glbFrontSteerPivots, damageState, lastSteerAngle);
      }
      crashFx.syncDamageVisuals(damageState);
      updateLampVisuals();
    },
    dispose: () => {
      root.parent?.remove(root);
      crashFx.dispose();
      singleCarManager.dispose();
      for (const g of localGeos) g.dispose();
      for (const m of localMats) m.dispose();
    },
  };
}
