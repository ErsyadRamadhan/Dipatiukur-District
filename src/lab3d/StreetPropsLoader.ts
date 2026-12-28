import { TOKO_BUKU_CENTER_Z } from './tomoroFrontage';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GraphicsQuality } from '../store/useLabStore';

export type StreetPropKind =
  | 'fire_hydrant'
  | 'sidewalk_bench'
  | 'ac_outdoor'
  | 'potted_plants'
  | 'planter_box'
  | 'bollard_yellow';

export interface StreetPropSpec {
  url: string;
  nodePrefix: string;
  targetHeight?: number;
  castShadow?: boolean;
}

export const STREET_PROP_SPECS: Record<StreetPropKind, StreetPropSpec> = {
  fire_hydrant: {
    url: '/models/street/town-fire-safety-street-kit.glb',
    nodePrefix: 'HYD_',
    targetHeight: 0.88,
    castShadow: true,
  },
  sidewalk_bench: {
    url: '/models/street/town-sidewalk-standalone-bench.glb',
    nodePrefix: 'BWA_',
    targetHeight: 0.82,
    castShadow: true,
  },
  ac_outdoor: {
    url: '/models/street/building-hvac-service-kit.glb',
    nodePrefix: 'ACW_',
    targetHeight: 1.45,
    castShadow: false,
  },
  potted_plants: {
    url: '/models/street/town-alley-potted-plant-cluster.glb',
    nodePrefix: 'CLA_',
    targetHeight: 0.96,
    castShadow: false,
  },
  planter_box: {
    url: '/models/street/town-alley-potted-plant-cluster.glb',
    nodePrefix: 'PRP_',
    targetHeight: 0.72,
    castShadow: false,
  },
  bollard_yellow: {
    url: '/models/street/town-bollard-car-stop-kit.glb',
    nodePrefix: 'BFY_',
    targetHeight: 0.84,
    castShadow: false,
  },
};

export interface StreetPropPlacement {
  kind: StreetPropKind;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale?: number;
}

export interface StreetPropsHandle {
  group: THREE.Group;
  placements: StreetPropPlacement[];
  ready: Promise<void>;
  setQuality: (quality: GraphicsQuality) => void;
  dispose: () => void;
}

const LOW_QUALITY_HIDDEN_PROP_KINDS = new Set<StreetPropKind>([
  'potted_plants',
  'planter_box',
  'ac_outdoor',
]);

interface ExtractedPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

let sharedLoader: GLTFLoader | null = null;
const gltfCache = new Map<string, Promise<GLTF>>();

async function getStreetPropLoader(): Promise<GLTFLoader> {
  await MeshoptDecoder.ready;
  if (!sharedLoader) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    sharedLoader = loader;
  }
  return sharedLoader;
}

function loadCachedGltf(url: string): Promise<GLTF> {
  const existing = gltfCache.get(url);
  if (existing) return existing;
  const promise = getStreetPropLoader().then(
    (loader) =>
      new Promise<GLTF>((resolve, reject) => {
        loader.load(url, resolve, undefined, reject);
      })
  );
  gltfCache.set(url, promise);
  return promise;
}

/**
 * Extracts all meshes matching `nodePrefix`, normalizes pivot to bottom-center (0, 0, 0),
 * and scales uniformly to `targetHeight` when specified.
 */
function extractNormalizedParts(root: THREE.Object3D, spec: StreetPropSpec): ExtractedPart[] {
  root.updateMatrixWorld(true);
  const rawParts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }> = [];
  const bounds = new THREE.Box3();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if (spec.nodePrefix && !mesh.name.startsWith(spec.nodePrefix)) return;

    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    geo.computeBoundingBox();
    if (geo.boundingBox && !geo.boundingBox.isEmpty()) {
      bounds.union(geo.boundingBox);
    }

    const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!srcMat) {
      geo.dispose();
      return;
    }
    rawParts.push({ geometry: geo, material: srcMat });
  });

  if (rawParts.length === 0 || bounds.isEmpty()) {
    rawParts.forEach((p) => p.geometry.dispose());
    return [];
  }

  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const scaleFactor =
    spec.targetHeight && size.y > 0.01 ? spec.targetHeight / size.y : 1.0;

  const normalizeMatrix = new THREE.Matrix4()
    .makeScale(scaleFactor, scaleFactor, scaleFactor)
    .multiply(new THREE.Matrix4().makeTranslation(-center.x, -bounds.min.y, -center.z));

  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const part of rawParts) {
    part.geometry.applyMatrix4(normalizeMatrix);
    const list = byMaterial.get(part.material);
    if (list) list.push(part.geometry);
    else byMaterial.set(part.material, [part.geometry]);
  }

  const mergedParts: ExtractedPart[] = [];
  for (const [material, geos] of byMaterial.entries()) {
    if (geos.length === 1) {
      geos[0].computeBoundingSphere();
      mergedParts.push({ geometry: geos[0], material });
      continue;
    }
    // Normalize index & attribute sets so mergeGeometries succeeds across multi-part GLB sub-meshes
    const hasNormal = geos.every((g) => Boolean(g.getAttribute('normal')));
    const hasUv = geos.every((g) => Boolean(g.getAttribute('uv')));
    const normalized: THREE.BufferGeometry[] = [];
    for (const src of geos) {
      const g = src.index ? src.toNonIndexed() : src.clone();
      for (const attrName of Object.keys(g.attributes)) {
        if (
          attrName !== 'position' &&
          !(attrName === 'normal' && hasNormal) &&
          !(attrName === 'uv' && hasUv)
        ) {
          g.deleteAttribute(attrName);
        }
      }
      g.clearGroups();
      normalized.push(g);
      src.dispose();
    }
    const merged = mergeGeometries(normalized, false);
    for (const g of normalized) g.dispose();
    if (merged) {
      merged.computeBoundingSphere();
      mergedParts.push({ geometry: merged, material });
    }
  }

  return mergedParts;
}

/**
 * Curated, sidewalk-safe placements along Jl. Dipati Ukur corridor (matching 1:1 curb & storefront lines).
 * Every prop sits strictly on sidewalks or building facades, clear of asphalt lanes and doorways.
 */
export function buildDipatiUkurStreetPropPlacements(groundY: number, shiftX: number): StreetPropPlacement[] {
  const swY = groundY;
  // Local road X -> world X via + shiftX
  const westCurbX = -45.25 + shiftX; // UNIKOM / Betuah side outer curb
  const westWallX = -47.05 + shiftX; // UNIKOM / Betuah side building edge
  const eastCurbX = -31.75 + shiftX; // Opposite side outer curb (Masjid, Hits Radio, Richeese, Indomaret)
  const eastWallX = -30.05 + shiftX; // Opposite side building edge

  const list: StreetPropPlacement[] = [];

  // 1. Red street fire hydrants spaced along both sidewalks of Jl. Dipati Ukur
  const hydrants: Array<[number, number, number]> = [
    [westCurbX, -22.0, Math.PI / 2],
    [westCurbX, -98.0, Math.PI / 2],
    [westCurbX, -158.0, Math.PI / 2],
    [westCurbX, -214.0, Math.PI / 2],
    [eastCurbX, -44.0, -Math.PI / 2],
    [eastCurbX, -142.0, -Math.PI / 2],
    [eastCurbX, -206.0, -Math.PI / 2],
  ];
  for (const [x, z, rotY] of hydrants) {
    list.push({ kind: 'fire_hydrant', x, y: swY, z, rotY });
  }

  // 3. Wooden slatted Bandung sidewalk benches facing the street (clear of entrances)
  const benches: Array<[number, number, number]> = [
    [westWallX + 0.42, -32.0, Math.PI / 2],
    [westWallX + 0.42, -88.0, Math.PI / 2],
    [westWallX + 0.42, -148.0, Math.PI / 2],
    [westWallX + 0.42, -196.0, Math.PI / 2],
    [eastWallX - 0.42, -26.0, -Math.PI / 2],
    [eastWallX - 0.42, -74.0, -Math.PI / 2],
    [eastWallX - 0.42, -168.0, -Math.PI / 2],
    [eastWallX - 0.42, -224.0, -Math.PI / 2],
  ];
  for (const [x, z, rotY] of benches) {
    list.push({ kind: 'sidewalk_bench', x, y: swY, z, rotY });
  }

  // 4. Bandung-style potted plant clusters & planter boxes along shopfronts and campus frontage
  const pottedSpots: Array<[number, number, number]> = [
    [westWallX + 0.35, -134.0, Math.PI / 2],
    [westWallX + 0.35, -172.0, Math.PI / 2],
    [westWallX + 0.35, -222.0, Math.PI / 2],
    [eastWallX - 0.35, -58.0, -Math.PI / 2],
    [eastWallX - 0.35, -91.98, -Math.PI / 2],
    [eastWallX - 0.35, -156.0, -Math.PI / 2],
    [eastWallX - 0.35, -188.0, -Math.PI / 2],
  ];
  for (const [x, z, rotY] of pottedSpots) {
    list.push({ kind: 'potted_plants', x, y: swY, z, rotY, scale: 0.92 });
  }

  const planterSpots: Array<[number, number, number]> = [
    [westCurbX - 0.2, -64.0, Math.PI / 2],
    [westCurbX - 0.2, -104.0, Math.PI / 2],
    [westCurbX - 0.2, -184.0, Math.PI / 2],
    [eastCurbX + 0.2, -36.0, -Math.PI / 2],
    [eastCurbX + 0.2, -84.0, -Math.PI / 2],
    [eastCurbX + 0.2, -178.0, -Math.PI / 2],
  ];
  for (const [x, z, rotY] of planterSpots) {
    list.push({ kind: 'planter_box', x, y: swY, z, rotY });
  }

  // 5. Reflective yellow-black steel bollards & U-guards along pedestrian crossing / ramp edges
  const yellowBollards: Array<[number, number]> = [
    [westCurbX, -53.5],
    [westCurbX, -55.0],
    [westCurbX, -77.5],
    [westCurbX, -79.0],
    [westCurbX, -110.5],
    [westCurbX, -112.0],
    [eastCurbX, -113.0],
    [eastCurbX, -111.5],
    [eastCurbX, -126.0],
    [eastCurbX, -127.5],
  ];
  for (const [x, z] of yellowBollards) {
    list.push({ kind: 'bollard_yellow', x, y: swY, z, rotY: 0 });
  }

  // 6. Wall-mounted AC outdoor units strictly FLUSH against verified solid West & East ruko walls (zero midair floating!)
  const acUnits: Array<[number, number, number, number]> = [
    [-47.5 + 0.12 + shiftX, swY + 3.6, -148.4, Math.PI / 2],
    [-47.2 + 0.12 + shiftX, swY + 3.6, -216.0, Math.PI / 2],
    [-47.2 + 0.12 + shiftX, swY + 3.6, -228.0, Math.PI / 2],
    [-47.2 + 0.12 + shiftX, swY + 3.6, 14.0, Math.PI / 2],
    [-29.8 - 0.12 + shiftX, swY + 3.7, -48.0, -Math.PI / 2],
    [-29.8 - 0.12 + shiftX, swY + 3.7, -84.0, -Math.PI / 2],
    [-29.8 - 0.12 + shiftX, swY + 3.7, TOKO_BUKU_CENTER_Z, -Math.PI / 2],
    [-29.8 - 0.12 + shiftX, swY + 3.7, -196.0, -Math.PI / 2],
    [-29.8 - 0.12 + shiftX, swY + 3.7, -216.0, -Math.PI / 2],
  ];
  for (const [x, y, z, rotY] of acUnits) {
    list.push({ kind: 'ac_outdoor', x, y, z, rotY, scale: 0.9 });
  }

  return list;
}

/**
 * Loads compressed CC0 GLB street prop kits once and renders all placements via GPU InstancedMesh.
 */
export function buildDipatiUkurStreetProps(options: {
  groundY: number;
  shiftX: number;
}): StreetPropsHandle {
  const group = new THREE.Group();
  group.name = 'DipatiUkurGlbStreetProps';

  const placements = buildDipatiUkurStreetPropPlacements(options.groundY, options.shiftX);
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedInstanced: THREE.InstancedMesh[] = [];
  const optionalLowQualityMeshes: THREE.InstancedMesh[] = [];
  let currentQuality: GraphicsQuality = 'HIGH';
  let disposed = false;

  const syncQualityVisibility = () => {
    const showOptional = currentQuality !== 'LOW';
    for (let i = 0; i < optionalLowQualityMeshes.length; i += 1) {
      optionalLowQualityMeshes[i].visible = showOptional;
    }
  };

  const isJsdom =
    typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');

  const byKind = new Map<StreetPropKind, StreetPropPlacement[]>();
  for (const p of placements) {
    const arr = byKind.get(p.kind) ?? [];
    arr.push(p);
    byKind.set(p.kind, arr);
  }

  const ready = isJsdom
    ? Promise.resolve()
    : Promise.all(
        Array.from(byKind.entries()).map(async ([kind, items]) => {
          const spec = STREET_PROP_SPECS[kind];
          try {
            const gltf = await loadCachedGltf(spec.url);
            if (disposed) return;

            const parts = extractNormalizedParts(gltf.scene, spec);
            if (parts.length === 0) return;

            const dummy = new THREE.Object3D();
            for (const part of parts) {
              ownedGeos.push(part.geometry);
              const inst = new THREE.InstancedMesh(part.geometry, part.material, items.length);
              inst.name = `StreetProp_${kind}`;
              inst.castShadow = Boolean(spec.castShadow);
              inst.receiveShadow = true;

              for (let i = 0; i < items.length; i += 1) {
                const p = items[i];
                const s = p.scale ?? 1;
                dummy.position.set(p.x, p.y, p.z);
                dummy.rotation.set(0, p.rotY, 0);
                dummy.scale.set(s, s, s);
                dummy.updateMatrix();
                inst.setMatrixAt(i, dummy.matrix);
              }
              inst.instanceMatrix.needsUpdate = true;
              inst.computeBoundingSphere();
              inst.frustumCulled = true;
              if (LOW_QUALITY_HIDDEN_PROP_KINDS.has(kind)) {
                optionalLowQualityMeshes.push(inst);
                inst.visible = currentQuality !== 'LOW';
              }
              group.add(inst);
              ownedInstanced.push(inst);
            }
          } catch (err) {
            if (typeof console !== 'undefined') {
              console.warn(`[StreetPropsLoader] Failed loading ${kind} (${spec.url}):`, err);
            }
          }
        })
      ).then(() => undefined);

  const setQuality = (quality: GraphicsQuality) => {
    currentQuality = quality;
    syncQualityVisibility();
  };

  const dispose = () => {
    disposed = true;
    for (const inst of ownedInstanced) {
      inst.dispose();
    }
    for (const geo of ownedGeos) {
      geo.dispose();
    }
    ownedInstanced.length = 0;
    optionalLowQualityMeshes.length = 0;
    ownedGeos.length = 0;
  };

  return { group, placements, ready, setQuality, dispose };
}
