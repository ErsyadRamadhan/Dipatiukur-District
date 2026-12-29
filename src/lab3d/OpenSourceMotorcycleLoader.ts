import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  batchStaticMeshes,
  expandMultiMaterialMeshes,
  freezeStaticTransforms,
  type ExpandMultiMaterialResult,
  type StaticBatchResult,
} from './scenePerfUtils';
import { FUEL_SPECS } from './vehicleFuel';
import { extractMotorcycleWheels } from './VehicleWheelRig';

// Module-level shared GLB template cache so all motorcycle managers reuse the same GPU buffers & textures
const globalBikeTemplatePromises = new Map<BikeAssetKey, Promise<THREE.Group | null>>();
const globalBikeTemplateResolved = new Map<BikeAssetKey, THREE.Group>();

function loadSharedBikeTemplate(key: BikeAssetKey): Promise<THREE.Group | null> {
  const existing = globalBikeTemplatePromises.get(key);
  if (existing) return existing;
  const loader = new GLTFLoader();
  const promise = new Promise<THREE.Group | null>((resolve) => {
    try {
      loader.load(
        OPEN_SOURCE_MOTORCYCLE_URLS[key],
        (gltf) => {
          globalBikeTemplateResolved.set(key, gltf.scene);
          resolve(gltf.scene);
        },
        undefined,
        () => resolve(null)
      );
    } catch {
      resolve(null);
    }
  });
  globalBikeTemplatePromises.set(key, promise);
  return promise;
}

export type OpenSourceBikeVariant = 'MATIC' | 'MAXI' | 'SCOOPY_RETRO' | 'SPORT' | 'STREET';

export const DRIVABLE_BIKE_LABELS: Record<OpenSourceBikeVariant, string> = {
  MATIC: 'Skutik Matic',
  MAXI: 'Skutik Maxi',
  SCOOPY_RETRO: 'Skutik Retro',
  SPORT: 'Motor Sport',
  STREET: 'Motor Street',
};

export interface ParkedMotorcycleEntry {
  id: string;
  bikeRoot: THREE.Group;
  variant: OpenSourceBikeVariant;
  bodyHex: number;
  taken: boolean;
  onTakenChanged?: () => void;
}

let nextParkedBikeSeq = 0;
const parkedMotorcycleRegistry = new Map<string, ParkedMotorcycleEntry>();
const _parkedBikePos = new THREE.Vector3();
const _parkedBikeQuat = new THREE.Quaternion();
const _parkedBikeFwd = new THREE.Vector3();

function isObjectWorldVisible(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

export function getParkedMotorcycles(): ParkedMotorcycleEntry[] {
  return Array.from(parkedMotorcycleRegistry.values());
}

/**
 * Resolves a driving car or motorcycle's exact 2D OBB against all visible, non-taken
 * static parked NPC motorcycles (Kampus Dago, Betuah, Jl. Dipati Ukur, Raden Patah)
 * using a 5.5m broadphase distance cull and optional vertical groundY band.
 */
export function resolveCarObbAgainstWorldParkedMotorcycles<
  T extends { x: number; z: number; yaw: number; halfWidth: number; halfLength: number }
>(
  vehicle: T,
  obbResolver: (a: T, b: T) => { hit: boolean; pushX: number; pushZ: number },
  vehicleGroundY?: number,
  bikeHalfWidth = 0.28,
  bikeHalfLength = 0.76
): {
  x: number;
  z: number;
  blocked: boolean;
  hitBikeId: string | null;
  hitBikeX: number;
  hitBikeZ: number;
  hitBikeYaw: number;
} {
  let rx = vehicle.x;
  let rz = vehicle.z;
  let blocked = false;
  let hitBikeId: string | null = null;
  let hitBikeX = 0;
  let hitBikeZ = 0;
  let hitBikeYaw = 0;
  const broadphaseSq = 5.5 * 5.5;

  for (const entry of parkedMotorcycleRegistry.values()) {
    if (entry.taken || !isObjectWorldVisible(entry.bikeRoot)) continue;

    entry.bikeRoot.updateWorldMatrix(true, false);
    entry.bikeRoot.getWorldPosition(_parkedBikePos);
    if (vehicleGroundY !== undefined && Math.abs(vehicleGroundY - _parkedBikePos.y) > 1.8) {
      continue;
    }
    const dx = rx - _parkedBikePos.x;
    const dz = rz - _parkedBikePos.z;
    if (dx * dx + dz * dz > broadphaseSq) continue;

    // Parked bikeRoot faces local +Z -> convert to -Z-forward driving yaw
    entry.bikeRoot.getWorldQuaternion(_parkedBikeQuat);
    _parkedBikeFwd.set(0, 0, 1).applyQuaternion(_parkedBikeQuat);
    const bikeYaw = Math.atan2(-_parkedBikeFwd.x, -_parkedBikeFwd.z);

    const res = obbResolver(
      { ...vehicle, x: rx, z: rz },
      {
        ...vehicle,
        x: _parkedBikePos.x,
        z: _parkedBikePos.z,
        yaw: bikeYaw,
        halfWidth: bikeHalfWidth,
        halfLength: bikeHalfLength,
      }
    );
    if (res.hit) {
      rx += res.pushX;
      rz += res.pushZ;
      blocked = true;
      hitBikeId = entry.id;
      hitBikeX = _parkedBikePos.x;
      hitBikeZ = _parkedBikePos.z;
      hitBikeYaw = bikeYaw;
    }
  }

  return {
    x: rx,
    z: rz,
    blocked,
    hitBikeId,
    hitBikeX,
    hitBikeZ,
    hitBikeYaw,
  };
}

export function getParkedMotorcycleById(id: string): ParkedMotorcycleEntry | undefined {
  return parkedMotorcycleRegistry.get(id);
}

export function setParkedMotorcycleTaken(id: string, taken: boolean): void {
  const entry = parkedMotorcycleRegistry.get(id);
  if (!entry) return;
  if (entry.taken === taken && entry.bikeRoot.visible === !taken) return;
  entry.taken = taken;
  entry.bikeRoot.visible = !taken;
  entry.onTakenChanged?.();
}

export function resetAllParkedMotorcyclesTaken(): void {
  const rebuilds = new Set<() => void>();
  for (const entry of parkedMotorcycleRegistry.values()) {
    if (entry.taken || !entry.bikeRoot.visible) {
      entry.taken = false;
      entry.bikeRoot.visible = true;
      if (entry.onTakenChanged) {
        rebuilds.add(entry.onTakenChanged);
      }
    }
  }
  for (const rebuild of rebuilds) {
    rebuild();
  }
}

export interface ReversibleParkedBikeBatch {
  rebuild: () => void;
  dispose: () => void;
}

function isDescendantOf(node: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = node;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parent;
  }
  return false;
}

/**
 * Batches a parking lot of static GLB motorcycles into minimal draw calls while keeping the
 * batch reversible: whenever any bike in `container` is taken/mounted, the lot unbatches,
 * hides that individual `bikeRoot`, and cleanly re-batches only the remaining parked bikes
 * so no baked duplicate ever remains in the lot.
 */
export function createReversibleParkedBikeBatch(
  container: THREE.Object3D,
  prefix: string
): ReversibleParkedBikeBatch {
  const expandResult: ExpandMultiMaterialResult = expandMultiMaterialMeshes(container);
  let currentBatch: StaticBatchResult | null = null;
  let disposed = false;

  const linkedEntries: ParkedMotorcycleEntry[] = [];
  for (const entry of parkedMotorcycleRegistry.values()) {
    if (isDescendantOf(entry.bikeRoot, container)) {
      linkedEntries.push(entry);
    }
  }

  const runBatch = (): void => {
    for (let i = 0; i < linkedEntries.length; i += 1) {
      linkedEntries[i].bikeRoot.visible = !linkedEntries[i].taken;
    }
    container.updateMatrixWorld(true);
    const wasVisible = container.visible;
    container.visible = true;
    currentBatch = batchStaticMeshes(container, {
      includeNamedMeshes: true,
      batchNamePrefix: prefix,
      reversible: true,
      mergeByColor: true,
      includeTransparent: true,
    });
    container.visible = wasVisible;
    freezeStaticTransforms(container);
  };

  const rebuild = (): void => {
    if (disposed) return;
    currentBatch?.unbatch?.();
    currentBatch = null;
    runBatch();
  };

  for (let i = 0; i < linkedEntries.length; i += 1) {
    linkedEntries[i].onTakenChanged = rebuild;
  }
  runBatch();

  return {
    rebuild,
    dispose: () => {
      disposed = true;
      for (let i = 0; i < linkedEntries.length; i += 1) {
        if (linkedEntries[i].onTakenChanged === rebuild) {
          linkedEntries[i].onTakenChanged = undefined;
        }
      }
      currentBatch?.dispose();
      currentBatch = null;
      expandResult.dispose();
    },
  };
}

let sharedDrivableBikeShadowGeo: THREE.CircleGeometry | null = null;
let sharedDrivableBikeShadowMat: THREE.MeshBasicMaterial | null = null;

function getSharedDrivableBikeShadow(): {
  geo: THREE.CircleGeometry;
  mat: THREE.MeshBasicMaterial;
} {
  if (!sharedDrivableBikeShadowGeo) {
    sharedDrivableBikeShadowGeo = new THREE.CircleGeometry(0.95, 18);
  }
  if (!sharedDrivableBikeShadowMat) {
    let tex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
        grad.addColorStop(0, 'rgba(6, 10, 18, 0.56)');
        grad.addColorStop(0.58, 'rgba(6, 10, 18, 0.28)');
        grad.addColorStop(1, 'rgba(6, 10, 18, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 64, 64);
        tex = new THREE.CanvasTexture(canvas);
        tex.needsUpdate = true;
      }
    }
    sharedDrivableBikeShadowMat = new THREE.MeshBasicMaterial({
      color: 0x05080f,
      map: tex,
      transparent: true,
      opacity: tex ? 1 : 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  }
  return { geo: sharedDrivableBikeShadowGeo, mat: sharedDrivableBikeShadowMat };
}

export interface DrivableMotorcycleVisualHandle {
  root: THREE.Group;
  pitchPivot: THREE.Group;
  leanPivot: THREE.Group;
  setActiveState: (active: boolean) => void;
  setSeatOpen: (progress: number) => void;
  setBraking: (braking: boolean) => void;
  setLean: (leanZ: number) => void;
  setPitch: (pitchX: number) => void;
  spinWheels: (deltaRad: number) => void;
  dispose: () => void;
}

export const OPEN_SOURCE_MOTORCYCLE_URLS = {
  scooterMatic: '/models/vehicles/scooter-matic.glb',
  scooterVespa: '/models/vehicles/scooter-vespa.glb',
  motorcycleSport: '/models/vehicles/motorcycle-sport.glb',
  motorcycleStreet: '/models/vehicles/motorcycle-street.glb',
} as const;

type BikeAssetKey = keyof typeof OPEN_SOURCE_MOTORCYCLE_URLS;

interface BikeAssetProfile {
  key: BikeAssetKey;
  /** Y rotation needed to align raw GLB forward direction to +Z */
  alignYaw: number;
  /** Target real-world bike length (meters) along +Z after alignment */
  targetLength: number;
  /** Optional lateral X scale multiplier (keeps wide retro bars clean in tight parking rows) */
  widthFactor: number;
  /** Optional vertical Y scale multiplier */
  heightFactor: number;
  /** Hard cap on final handlebar/body width (meters) so stylized GLBs never look oversized */
  maxWidth: number;
  /** Hard cap on final mirror/windshield height (meters) so bikes match 1.60m-1.70m avatars 1:1 */
  maxHeight: number;
  /** Material name(s) that hold the primary painted bodywork for per-bike clearcoat tinting */
  paintMaterialNames: readonly string[];
  /** Whether the model uses a baked color texture (subtle clearcoat polish without overriding texture) */
  texturedPbr: boolean;
}

const VARIANT_PROFILES: Record<OpenSourceBikeVariant, BikeAssetProfile> = {
  MATIC: {
    key: 'scooterMatic',
    alignYaw: Math.PI / 2,
    targetLength: 1.62,
    widthFactor: 0.76,
    heightFactor: 0.94,
    maxWidth: 0.68,
    maxHeight: 1.06,
    paintMaterialNames: ['mat17'],
    texturedPbr: false,
  },
  MAXI: {
    key: 'scooterMatic',
    alignYaw: Math.PI / 2,
    targetLength: 1.72,
    widthFactor: 0.8,
    heightFactor: 0.96,
    maxWidth: 0.74,
    maxHeight: 1.12,
    paintMaterialNames: ['mat17'],
    texturedPbr: false,
  },
  SCOOPY_RETRO: {
    key: 'scooterVespa',
    alignYaw: 0,
    targetLength: 1.62,
    widthFactor: 0.92,
    heightFactor: 0.86,
    maxWidth: 0.68,
    maxHeight: 1.06,
    paintMaterialNames: ['Material.001'],
    texturedPbr: false,
  },
  SPORT: {
    key: 'motorcycleSport',
    alignYaw: Math.PI,
    targetLength: 1.76,
    widthFactor: 0.98,
    heightFactor: 1.06,
    maxWidth: 0.72,
    maxHeight: 1.08,
    paintMaterialNames: [],
    texturedPbr: true,
  },
  STREET: {
    key: 'motorcycleStreet',
    alignYaw: -Math.PI / 2,
    targetLength: 1.74,
    widthFactor: 0.84,
    heightFactor: 0.9,
    maxWidth: 0.74,
    maxHeight: 1.1,
    paintMaterialNames: [],
    texturedPbr: true,
  },
};

export function getMotorcycleAssetProfile(
  variant: OpenSourceBikeVariant
): Readonly<BikeAssetProfile> {
  return { ...VARIANT_PROFILES[variant] };
}

/**
 * Computes normalized (sx, sy, sz) scale factors for a motorcycle GLB so its length, handlebar width,
 * and mirror height match true 1:1 Indonesian motorcycle proportions against 1.60m-1.70m avatars.
 */
export function computeNormalizedBikeScale(
  rawSize: { x: number; y: number; z: number },
  variant: OpenSourceBikeVariant
): { sx: number; sy: number; sz: number } {
  const profile = VARIANT_PROFILES[variant];
  const rawW = Math.max(0.001, rawSize.x);
  const rawH = Math.max(0.001, rawSize.y);
  const rawLen = Math.max(0.001, rawSize.z);
  const uniformScale = profile.targetLength / rawLen;
  const sx = Math.min(uniformScale * profile.widthFactor, profile.maxWidth / rawW);
  const sy = Math.min(uniformScale * profile.heightFactor, profile.maxHeight / rawH);
  const sz = uniformScale;
  return { sx, sy, sz };
}

export interface MotorcycleGlbSlot {
  /** Root bike container already positioned & rotated in world space */
  bikeRoot: THREE.Group;
  /** Procedural fallback group that hides cleanly once the realistic GLB mounts */
  fallbackGroup: THREE.Group;
  variant: OpenSourceBikeVariant;
  bodyHex: number;
  /** Subtle parked kickstand tilt (radians) */
  leanZ?: number;
  /** Whether the GLB bike should cast directional shadows */
  castShadow?: boolean;
  /** Moving street traffic motorcycles ride upright with bright glowing headlights/taillights */
  isTraffic?: boolean;
  /** Optional callback invoked once the GLB mounts with local bounds and any dedicated taillight material */
  onMounted?: (info: { bikeBounds: THREE.Box3; tailMat: THREE.MeshStandardMaterial | null }) => void;
  /** Optional callback receiving axle-centered front & rear wheel pivots extracted from the motorcycle GLB */
  onWheelsReady?: (wheels: THREE.Object3D[]) => void;
}

export interface OpenSourceMotorcycleManager {
  registerSlot: (slot: MotorcycleGlbSlot) => void;
  startLoading: () => Promise<void>;
  dispose: () => void;
}

/**
 * Loads open-source CC-BY motorcycle & scooter GLBs once per asset, normalizes scale/alignment/grounding,
 * upgrades paint materials to automotive clearcoat PBR, and progressively replaces procedural fallbacks.
 */
export function createOpenSourceMotorcycleManager(scopePrefix?: string): OpenSourceMotorcycleManager {
  const slots: MotorcycleGlbSlot[] = [];
  const registeredParkedIds: string[] = [];
  let localSeq = 0;
  const disposableMaterials: THREE.Material[] = [];
  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableBatches: StaticBatchResult[] = [];
  const paintMatCache = new Map<number, THREE.MeshStandardMaterial>();
  const texturedAuxCache = new Map<string, THREE.Material>();
  let started = false;
  let disposed = false;

  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.push(m);
    return m;
  };

  const getClearcoatPaintMat = (hex: number): THREE.MeshStandardMaterial => {
    const cached = paintMatCache.get(hex);
    if (cached) return cached;
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.24,
        metalness: 0.34,
        envMapIntensity: 1.15,
      })
    );
    paintMatCache.set(hex, mat);
    return mat;
  };

  const upgradeAuxMaterial = (
    src: THREE.Material,
    texturedPbr: boolean,
    bodyHex: number,
    isTraffic = false
  ): THREE.Material => {
    const std = src as THREE.MeshStandardMaterial;
    const col = std.color ? std.color.clone() : new THREE.Color(0xcccccc);
    if (texturedPbr) {
      const isDarkTint = new THREE.Color(bodyHex).getHSL({ h: 0, s: 0, l: 0 }).l < 0.25;
      const key = `${src.uuid}|${isDarkTint ? 1 : 0}`;
      const cached = texturedAuxCache.get(key);
      if (cached) return cached;
      const mat = trackMat(
        new THREE.MeshStandardMaterial({
          map: std.map ?? null,
          normalMap: std.normalMap ?? null,
          color: isDarkTint ? new THREE.Color(0xd8dde4) : new THREE.Color(0xffffff),
          roughness: 0.34,
          metalness: 0.24,
          envMapIntensity: 1.05,
        })
      );
      texturedAuxCache.set(key, mat);
      return mat;
    }

    const transparent = Boolean(std.transparent || (typeof std.opacity === 'number' && std.opacity < 0.95));
    if (transparent) {
      return trackMat(
        new THREE.MeshStandardMaterial({
          color: col,
          roughness: 0.1,
          metalness: 0.15,
          transparent: true,
          opacity: Math.max(0.45, std.opacity ?? 0.6),
          envMapIntensity: 1.5,
        })
      );
    }

    const hsl = { h: 0, s: 0, l: 0 };
    col.getHSL(hsl);
    if (hsl.s < 0.12 && hsl.l > 0.52) {
      return trackMat(
        new THREE.MeshStandardMaterial({
          color: col,
          roughness: 0.26,
          metalness: 0.74,
          envMapIntensity: 1.1,
        })
      );
    }
    if (hsl.l < 0.14) {
      return trackMat(
        new THREE.MeshStandardMaterial({
          color: col.lerp(new THREE.Color(0x16181c), 0.5),
          roughness: 0.88,
          metalness: 0.06,
        })
      );
    }
    const isLamp = hsl.s > 0.45 && (hsl.h < 0.17 || hsl.h > 0.92);
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: isLamp ? col : new THREE.Color(0x000000),
        emissiveIntensity: isLamp ? (isTraffic ? 1.55 : 0.18) : 0,
        roughness: isLamp ? 0.14 : 0.34,
        metalness: isLamp ? 0.12 : 0.24,
        envMapIntensity: 1.2,
      })
    );
  };

  const startLoading = (): Promise<void> => {
    if (started || disposed || typeof window === 'undefined') return Promise.resolve();
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '')) {
      return Promise.resolve();
    }
    started = true;

    const slotsByAsset = new Map<BikeAssetKey, MotorcycleGlbSlot[]>();
    for (const s of slots) {
      const profile = VARIANT_PROFILES[s.variant];
      const list = slotsByAsset.get(profile.key) ?? [];
      list.push(s);
      slotsByAsset.set(profile.key, list);
    }

    const promises: Promise<void>[] = [];
    for (const [assetKey, assetSlots] of slotsByAsset.entries()) {
      promises.push(
        loadSharedBikeTemplate(assetKey).then((templateScene) => {
          if (disposed || !templateScene) return;

          // Cache upgraded non-paint materials per template material so draw/material overhead stays minimal
          const sharedAuxCache = new Map<THREE.Material, THREE.Material>();
          const sharedTrafficAuxCache = new Map<THREE.Material, THREE.Material>();

          for (const slot of assetSlots) {
            const profile = VARIANT_PROFILES[slot.variant];
            const holder = new THREE.Group();
            holder.name = `OpenSourceBikeModel-${slot.variant}`;

            const aligned = new THREE.Group();
            aligned.rotation.y = profile.alignYaw;
            const clone = templateScene.clone(true);

            const paintMat = !profile.texturedPbr ? getClearcoatPaintMat(slot.bodyHex) : null;
            let dedicatedTailMat: THREE.MeshStandardMaterial | null = null;
            const mapMat = (src: THREE.Material): THREE.Material => {
              if (!profile.texturedPbr && paintMat && profile.paintMaterialNames.includes(src.name)) {
                return paintMat;
              }
              if (slot.isTraffic && slot.onMounted && !profile.texturedPbr) {
                const std = src as THREE.MeshStandardMaterial;
                if (std.color) {
                  const hsl = { h: 0, s: 0, l: 0 };
                  std.color.getHSL(hsl);
                  if (hsl.s > 0.45 && (hsl.h < 0.06 || hsl.h > 0.92)) {
                    if (!dedicatedTailMat) {
                      dedicatedTailMat = trackMat(
                        new THREE.MeshStandardMaterial({
                          color: std.color.clone(),
                          emissive: new THREE.Color(0xff1111),
                          emissiveIntensity: 0.45,
                          roughness: 0.14,
                          metalness: 0.12,
                        })
                      );
                    }
                    return dedicatedTailMat;
                  }
                }
              }
              if (profile.texturedPbr) {
                return upgradeAuxMaterial(src, true, slot.bodyHex, Boolean(slot.isTraffic));
              }
              const cache = slot.isTraffic ? sharedTrafficAuxCache : sharedAuxCache;
              let cached = cache.get(src);
              if (!cached) {
                cached = upgradeAuxMaterial(src, false, slot.bodyHex, Boolean(slot.isTraffic));
                cache.set(src, cached);
              }
              return cached;
            };

            clone.traverse((obj) => {
              if (!(obj instanceof THREE.Mesh)) return;
              if (Array.isArray(obj.material)) {
                obj.material = obj.material.map(mapMat);
              } else if (obj.material) {
                obj.material = mapMat(obj.material);
              }
              // Disable expensive per-bike directional shadow casting (eliminates ~300 shadow draw calls)
              obj.castShadow = false;
              obj.receiveShadow = true;
            });

            aligned.add(clone);
            aligned.updateMatrixWorld(true);

            // Measure aligned bounding box so tires rest flush at y = 0 and length matches real-world meters
            const box = new THREE.Box3().setFromObject(aligned);
            const size = new THREE.Vector3();
            const center = new THREE.Vector3();
            box.getSize(size);
            box.getCenter(center);

            const { sx, sy, sz } = computeNormalizedBikeScale(size, slot.variant);

            // Apply non-uniform scale AFTER alignYaw via wrapper so ±PI/2 bikes never swap X/Z dimensions
            const scaleGroup = new THREE.Group();
            scaleGroup.add(aligned);
            scaleGroup.scale.set(sx, sy, sz);
            scaleGroup.position.set(-center.x * sx, -box.min.y * sy, -center.z * sz);

            holder.add(scaleGroup);
            holder.updateMatrixWorld(true);

            // Extract front & rear spinning wheels ONLY for moving traffic bikes (static parked bikes stay 100% static batched)
            let wheelPivots: THREE.Object3D[] = [];
            const dynamicWheelNodes = new Set<THREE.Object3D>();
            if (slot.onWheelsReady) {
              const wheelRes = extractMotorcycleWheels(holder);
              wheelPivots = wheelRes.wheelPivots;
              for (const g of wheelRes.createdGeometries) {
                disposableGeometries.push(g);
              }
              for (const wp of wheelPivots) {
                dynamicWheelNodes.add(wp);
                wp.traverse((child) => dynamicWheelNodes.add(child));
              }
            }

            holder.rotation.z = slot.leanZ ?? (slot.isTraffic ? 0 : 0.085);
            holder.updateMatrixWorld(true);
            const localBounds = slot.onMounted ? new THREE.Box3().setFromObject(holder) : null;
            const bikeBatch = batchStaticMeshes(holder, {
              includeNamedMeshes: true,
              excludeSubtrees: wheelPivots,
              batchNamePrefix: 'BikeBatch',
              mergeByColor: true,
              includeTransparent: true,
              excludeFromColorMergeMaterials: dedicatedTailMat
                ? new Set<THREE.Material>([dedicatedTailMat])
                : undefined,
            });
            disposableBatches.push(bikeBatch);
            for (const wp of wheelPivots) {
              const wBatch = batchStaticMeshes(wp, {
                includeNamedMeshes: true,
                batchNamePrefix: 'BikeWheelBatch',
                mergeByColor: true,
              });
              disposableBatches.push(wBatch);
              for (const m of wBatch.mergedMeshes) {
                dynamicWheelNodes.add(m);
              }
            }
            slot.bikeRoot.add(holder);
            // Detach procedural fallback subtree once the GLB mounts so Three.js skips traversing it
            slot.fallbackGroup.visible = false;
            slot.fallbackGroup.parent?.remove(slot.fallbackGroup);
            // Freeze static body transforms while leaving spinning wheel pivots dynamic
            holder.updateMatrixWorld(true);
            holder.traverse((n) => {
              if (wheelPivots.length > 0 && (n === holder || dynamicWheelNodes.has(n))) {
                return;
              }
              n.updateMatrix();
              n.matrixAutoUpdate = false;
            });
            if (wheelPivots.length > 0 && slot.onWheelsReady) {
              slot.onWheelsReady(wheelPivots);
            }
            if (localBounds && slot.onMounted) {
              slot.onMounted({ bikeBounds: localBounds, tailMat: dedicatedTailMat });
            }
          }
        })
      );
    }
    return Promise.all(promises).then(() => undefined);
  };

  return {
    registerSlot: (slot) => {
      slots.push(slot);
      if (!slot.isTraffic) {
        const id = scopePrefix
          ? `${scopePrefix}-${++localSeq}`
          : `parked-bike-${++nextParkedBikeSeq}`;
        parkedMotorcycleRegistry.set(id, {
          id,
          bikeRoot: slot.bikeRoot,
          variant: slot.variant,
          bodyHex: slot.bodyHex,
          taken: false,
        });
        registeredParkedIds.push(id);
      }
    },
    startLoading,
    dispose: () => {
      disposed = true;
      for (const id of registeredParkedIds) {
        parkedMotorcycleRegistry.delete(id);
      }
      registeredParkedIds.length = 0;
      disposableBatches.forEach((b) => b.dispose());
      disposableBatches.length = 0;
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      paintMatCache.clear();
      texturedAuxCache.clear();
    },
  };
}

/**
 * Creates a standalone drivable / re-parkable motorcycle rig oriented along -Z forward
 * (matching camera & RemoteAvatarManager conventions) with banking lean, pitch pivot,
 * headlight/brake-light lenses, and a lightweight 60fps radial contact shadow disc.
 */
export function createDrivableMotorcycleVisual(
  variant: OpenSourceBikeVariant,
  bodyHex: number,
  options?: { active?: boolean }
): DrivableMotorcycleVisualHandle {
  const root = new THREE.Group();
  root.name = `DrivableMotorcycle-${variant}`;

  const pitchPivot = new THREE.Group();
  pitchPivot.name = 'DrivableMotorcyclePitch';
  root.add(pitchPivot);

  const leanPivot = new THREE.Group();
  leanPivot.name = 'DrivableMotorcycleLean';
  pitchPivot.add(leanPivot);

  // Inner visual faces -Z in root space by rotating the +Z-forward GLB by Math.PI
  const visualGroup = new THREE.Group();
  visualGroup.name = 'DrivableMotorcycleVisual';
  visualGroup.rotation.y = Math.PI;
  leanPivot.add(visualGroup);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // Grounded 60fps radial contact shadow disc (zero directional shadow-map overhead)
  const { geo: shadowGeo, mat: shadowMat } = getSharedDrivableBikeShadow();
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.name = 'DrivableMotorcycleContactShadow';
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.scale.set(0.48, 0.98, 1);
  shadowMesh.position.set(0, 0.015, 0);
  shadowMesh.castShadow = false;
  shadowMesh.receiveShadow = false;
  root.add(shadowMesh);

  // Modulate the GLB model's own built-in headlight & taillight materials (zero floating box geometry)
  const isActiveInit = options?.active ?? true;
  const profile = VARIANT_PROFILES[variant];
  const glbHeadMats: THREE.MeshStandardMaterial[] = [];
  const glbTailMats: THREE.MeshStandardMaterial[] = [];
  const disposableBatches: StaticBatchResult[] = [];

  let disposed = false;
  let activeState = isActiveInit;
  let brakingState = false;
  let fallbackGroup: THREE.Group | null = null;
  let glbWheels: THREE.Object3D[] = [];
  const hingedSeat = FUEL_SPECS[variant].port === 'seat';
  let seatPivot: THREE.Group | undefined;
  let seatAngle = 0;
  const fallbackWheels: THREE.Object3D[] = [];

  const refreshLights = (): void => {
    for (let i = 0; i < glbHeadMats.length; i += 1) {
      glbHeadMats[i].emissiveIntensity = activeState ? 1.65 : 0.12;
    }
    for (let i = 0; i < glbTailMats.length; i += 1) {
      glbTailMats[i].emissiveIntensity = brakingState ? 2.5 : activeState ? 0.55 : 0.08;
    }
  };

  const paintMat = !profile.texturedPbr
    ? trackMat(
        new THREE.MeshStandardMaterial({
          color: bodyHex,
          roughness: 0.24,
          metalness: 0.34,
          envMapIntensity: 1.15,
        })
      )
    : null;

  const mountTemplate = (templateScene: THREE.Group): void => {
    if (disposed) return;
    const holder = new THREE.Group();
    holder.name = `DrivableBikeModel-${variant}`;
    const aligned = new THREE.Group();
    aligned.rotation.y = profile.alignYaw;
    const clone = templateScene.clone(true);

    const auxCache = new Map<THREE.Material, THREE.Material>();
    const mapMat = (src: THREE.Material): THREE.Material => {
      if (!profile.texturedPbr && paintMat && profile.paintMaterialNames.includes(src.name)) {
        return paintMat;
      }
      const cached = auxCache.get(src);
      if (cached) return cached;
      const std = src as THREE.MeshStandardMaterial;
      const col = std.color ? std.color.clone() : new THREE.Color(0xcccccc);
      let nextMat: THREE.Material;
      if (profile.texturedPbr) {
        const isDarkTint = new THREE.Color(bodyHex).getHSL({ h: 0, s: 0, l: 0 }).l < 0.25;
        nextMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: std.map ?? null,
            normalMap: std.normalMap ?? null,
            color: isDarkTint ? new THREE.Color(0xd8dde4) : new THREE.Color(0xffffff),
            roughness: 0.34,
            metalness: 0.24,
            envMapIntensity: 1.05,
          })
        );
      } else if (std.transparent || (typeof std.opacity === 'number' && std.opacity < 0.95)) {
        nextMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: col,
            roughness: 0.1,
            metalness: 0.15,
            transparent: true,
            opacity: Math.max(0.45, std.opacity ?? 0.6),
            envMapIntensity: 1.5,
          })
        );
      } else {
        const hsl = { h: 0, s: 0, l: 0 };
        col.getHSL(hsl);
        const isTailLamp = hsl.s > 0.45 && (hsl.h < 0.06 || hsl.h > 0.92);
        const isHeadLamp =
          (hsl.s > 0.45 && hsl.h >= 0.06 && hsl.h < 0.17) ||
          /head|lamp|light/i.test(src.name || '');
        if (isTailLamp) {
          const tailMat = trackMat(
            new THREE.MeshStandardMaterial({
              color: col,
              emissive: new THREE.Color(0xff1e1e),
              emissiveIntensity: activeState ? 0.55 : 0.08,
              roughness: 0.14,
              metalness: 0.12,
              envMapIntensity: 1.2,
            })
          );
          glbTailMats.push(tailMat);
          nextMat = tailMat;
        } else if (isHeadLamp) {
          const headMat = trackMat(
            new THREE.MeshStandardMaterial({
              color: col,
              emissive: col.clone().lerp(new THREE.Color(0xfff4d6), 0.5),
              emissiveIntensity: activeState ? 1.65 : 0.12,
              roughness: 0.14,
              metalness: 0.12,
              envMapIntensity: 1.2,
            })
          );
          glbHeadMats.push(headMat);
          nextMat = headMat;
        } else if (hsl.s < 0.12 && hsl.l > 0.52) {
          nextMat = trackMat(
            new THREE.MeshStandardMaterial({
              color: col,
              roughness: 0.26,
              metalness: 0.74,
              envMapIntensity: 1.1,
            })
          );
        } else if (hsl.l < 0.14) {
          nextMat = trackMat(
            new THREE.MeshStandardMaterial({
              color: col.lerp(new THREE.Color(0x16181c), 0.5),
              roughness: 0.88,
              metalness: 0.06,
            })
          );
        } else {
          nextMat = trackMat(
            new THREE.MeshStandardMaterial({
              color: col,
              roughness: 0.34,
              metalness: 0.24,
              envMapIntensity: 1.2,
            })
          );
        }
      }
      auxCache.set(src, nextMat);
      return nextMat;
    };

    clone.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map(mapMat);
      } else if (obj.material) {
        obj.material = mapMat(obj.material);
      }
      obj.castShadow = false;
      obj.receiveShadow = true;
    });

    aligned.add(clone);
    aligned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(aligned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const { sx, sy, sz } = computeNormalizedBikeScale(size, variant);
    // Apply non-uniform scale AFTER alignYaw via wrapper so ±PI/2 bikes never swap X/Z dimensions
    const scaleGroup = new THREE.Group();
    scaleGroup.add(aligned);
    scaleGroup.scale.set(sx, sy, sz);
    scaleGroup.position.set(-center.x * sx, -box.min.y * sy, -center.z * sz);

    holder.add(scaleGroup);
    holder.updateMatrixWorld(true);
    const wheelRes = extractMotorcycleWheels(holder, hingedSeat);
    seatPivot = wheelRes.seatPivot;
    if (seatPivot) seatPivot.rotation.x = seatAngle;
    for (const g of wheelRes.createdGeometries) {
      disposableGeos.push(g);
    }
    const wheelPivots = wheelRes.wheelPivots;
    const bikeBatch = batchStaticMeshes(holder, {
      includeNamedMeshes: true,
      excludeSubtrees: seatPivot ? [...wheelPivots, seatPivot] : wheelPivots,
      batchNamePrefix: 'DrivableBikeBatch',
      mergeByColor: true,
      includeTransparent: true,
      excludeFromColorMergeMaterials: new Set<THREE.Material>([...glbTailMats, ...glbHeadMats]),
    });
    disposableBatches.push(bikeBatch);
    for (const wp of wheelPivots) {
      const wBatch = batchStaticMeshes(wp, {
        includeNamedMeshes: true,
        batchNamePrefix: 'DrivableBikeWheelBatch',
        mergeByColor: true,
      });
      disposableBatches.push(wBatch);
    }
    glbWheels = wheelPivots;

    visualGroup.add(holder);
    if (fallbackGroup) {
      fallbackGroup.visible = false;
      fallbackGroup.parent?.remove(fallbackGroup);
      fallbackGroup = null;
    }
    refreshLights();
  };

  const cachedTemplate = globalBikeTemplateResolved.get(profile.key);
  if (cachedTemplate) {
    // Mount synchronously on frame 0 so there is zero fallback box flash when mounting a parked bike
    mountTemplate(cachedTemplate);
  } else {
    // Lightweight procedural fallback visible only if shared GLB is still loading
    fallbackGroup = new THREE.Group();
    fallbackGroup.name = 'DrivableMotorcycleFallback';
    const fbBodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: bodyHex,
        roughness: 0.28,
        metalness: 0.3,
      })
    );
    const fbTireMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1a1d22,
        roughness: 0.88,
        metalness: 0.05,
      })
    );
    const fbBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, hingedSeat ? 0.28 : 0.48, 1.35)), fbBodyMat);
    fbBody.position.set(0, hingedSeat ? 0.395 : 0.58, 0);
    if (hingedSeat) {
      seatPivot = new THREE.Group();
      seatPivot.name = 'BikeSeatHinge';
      seatPivot.position.set(0, 0.535, 0.02);
      const cushion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.29, 0.11, 0.61)), fbTireMat);
      cushion.position.set(0, 0.055, -0.305);
      seatPivot.add(cushion);
      fallbackGroup.add(seatPivot);
    }
    fallbackGroup.add(fbBody);
    const fbWheelGeo = trackGeo(new THREE.CylinderGeometry(0.27, 0.27, 0.13, 12));
    fbWheelGeo.rotateZ(Math.PI / 2);
    const fbFrontWheel = new THREE.Mesh(fbWheelGeo, fbTireMat);
    fbFrontWheel.position.set(0, 0.27, 0.58);
    fallbackGroup.add(fbFrontWheel);
    const fbRearWheel = new THREE.Mesh(fbWheelGeo, fbTireMat);
    fbRearWheel.position.set(0, 0.27, -0.56);
    fallbackGroup.add(fbRearWheel);
    fallbackWheels.push(fbFrontWheel, fbRearWheel);
    visualGroup.add(fallbackGroup);

    const isRealBrowser =
      typeof window !== 'undefined' &&
      !(typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || ''));
    if (isRealBrowser) {
      void loadSharedBikeTemplate(profile.key).then((templateScene) => {
        if (templateScene) mountTemplate(templateScene);
      });
    }
  }

  return {
    root,
    pitchPivot,
    leanPivot,
    setSeatOpen: (progress) => {
      seatAngle = THREE.MathUtils.clamp(progress, 0, 1) * 1.22;
      if (seatPivot) seatPivot.rotation.x = seatAngle;
    },
    setActiveState: (active) => {
      activeState = active;
      refreshLights();
    },
    setBraking: (braking) => {
      if (brakingState === braking) return;
      brakingState = braking;
      refreshLights();
    },
    setLean: (leanZ) => {
      leanPivot.rotation.z = leanZ;
    },
    setPitch: (pitchX) => {
      pitchPivot.rotation.x = pitchX;
    },
    spinWheels: (deltaRad) => {
      if (!Number.isFinite(deltaRad) || Math.abs(deltaRad) < 1e-6) return;
      const list = glbWheels.length > 0 ? glbWheels : fallbackWheels;
      for (let i = 0; i < list.length; i += 1) {
        list[i].rotation.x += deltaRad;
      }
    },
    dispose: () => {
      disposed = true;
      root.parent?.remove(root);
      disposableBatches.forEach((b) => b.dispose());
      disposableBatches.length = 0;
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
