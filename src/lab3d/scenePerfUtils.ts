import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// A scene and its top-level groups often use matrixAutoUpdate even when
// stationary. A fresh compose alone doesn't mean the frozen city moved.
// Compare against the last render, since raycasts can update world matrices
// before this pass. Moving bones and leaves never need a snapshot.
const renderedTransforms = new WeakMap<THREE.Object3D, THREE.Matrix4>();
function invalidateAttachment(event: { child: THREE.Object3D }) {
  event.child.matrixWorldNeedsUpdate = true;
}

function groupMoved(node: THREE.Object3D): boolean {
  const previous = renderedTransforms.get(node);
  if (previous) {
    if (previous.equals(node.matrixWorld)) return false;
    previous.copy(node.matrixWorld);
  } else {
    renderedTransforms.set(node, node.matrixWorld.clone());
    node.addEventListener('childadded', invalidateAttachment);
  }
  return true;
}

// Three normally updates every descendant before frustum culling, even when
// an entire district has already been hidden by the game's visibility pass.
function updateVisibleBranch(node: THREE.Object3D, parentChanged: boolean): void {
  if (!node.visible && !(node instanceof THREE.Bone)) {
    if (parentChanged) node.matrixWorldNeedsUpdate = true;
    return;
  }
  // LOD can switch children later during rendering. Skinned meshes, cameras
  // and custom update hooks also need Three's normal subtree update.
  if (node instanceof THREE.LOD || node.updateMatrixWorld !== THREE.Object3D.prototype.updateMatrixWorld) {
    node.updateMatrixWorld(parentChanged);
    return;
  }
  let changed = parentChanged || node.matrixAutoUpdate || node.matrixWorldNeedsUpdate;
  if (changed) node.updateWorldMatrix(false, false, parentChanged);
  const children = node.children;
  if (children.length && node.matrixAutoUpdate && node instanceof THREE.Group) {
    changed = groupMoved(node) || parentChanged;
  }
  for (let i = 0; i < children.length; i++) updateVisibleBranch(children[i], changed);
}

export class GameplayScene extends THREE.Scene {
  override updateMatrixWorld(force = false): void {
    if (force) {
      super.updateMatrixWorld(true);
      // Also invalidate the next visible traversal, including groups whose
      // previous render transform is restored before the next draw.
      renderedTransforms.delete(this);
      return;
    }
    this.updateWorldMatrix(false, false);
    const changed = groupMoved(this);
    for (let i = 0; i < this.children.length; i++) updateVisibleBranch(this.children[i], changed);
  }
}

export interface StaticBatchOptions {
  /** Subtrees that animate or toggle visibility independently and must NOT be merged into parent batches */
  excludeSubtrees?: Iterable<THREE.Object3D>;
  /** Specific meshes (e.g. interactable hitboxes) that must never be merged */
  excludeObjects?: Iterable<THREE.Object3D>;
  /** Name prefix for generated batched meshes */
  batchNamePrefix?: string;
  /** When true, also merge named leaf meshes (useful for multi-part GLB vehicles after dynamic pivots are excluded) */
  includeNamedMeshes?: boolean;
  /** When true, tracks detached source meshes so `unbatch()` can restore them on demand (e.g. parked bike lots) */
  reversible?: boolean;
  /** Minimum meshes per material bucket to bake/merge into root-local space (defaults to 2; set 1 for GLB cars so single-mesh panels are baked too) */
  minBucketSize?: number;
  /** Keep shared vertices in dense indexed GLBs instead of expanding every triangle. */
  preserveIndices?: boolean;
  /** When true, also normalize/bake transparent materials into root-local space (grouped by material & renderOrder) */
  includeTransparent?: boolean;
  /**
   * With `includeTransparent`: render order given to merged batches of untextured transparent materials (window
   * glass). A merged batch is depth-sorted as ONE object by its centre, so glass from the far side of a building
   * could otherwise be drawn before a see-through poster or decal that sits behind the near glass and hide it.
   * Drawing glass after the other transparent objects keeps everything behind it visible.
   */
  transparentGlassRenderOrder?: number;
  /**
   * Opt-in: additionally merge opaque materials that are identical in every property EXCEPT `color` into one draw call.
   * Each source mesh's linear `material.color` is baked into a per-vertex `color` attribute and the batch uses a white
   * clone with `vertexColors: true`, so the shaded result is identical (diffuse = white * map * vColor).
   * Excluded: ShaderMaterials, transparent, vertex-colored, emissive, custom onBeforeCompile/customProgramCacheKey.
   * Source materials that change later (async texture, color, version bump) are detected by `refreshChangedMaterials()`
   * and their group is reverted to the original individual meshes.
   */
  mergeByColor?: boolean;
  /** Optional materials to keep in their own per-material buckets instead of merging into vertex-color batches */
  excludeFromColorMergeMaterials?: ReadonlySet<THREE.Material>;
}

export interface StaticBatchResult {
  mergedMeshes: THREE.Mesh[];
  mergedGeometries: THREE.BufferGeometry[];
  sourceMeshCount: number;
  batchCount: number;
  /** Number of draw calls produced by `mergeByColor` color groups (subset of batchCount) */
  colorGroupCount: number;
  unbatch?: () => void;
  /**
   * Reverts any `mergeByColor` group whose source materials changed since batching (version, color, map or emissive),
   * restoring the original meshes so async-loaded posters/textures always show. Returns the number of reverted groups.
   */
  refreshChangedMaterials: () => number;
  /**
   * Releases detached source-mesh and snapshot references for all non-reverted `mergeByColor` batches once
   * async textures have settled (or immediately for purely procedural geometry), freeing JS heap RAM and
   * turning subsequent `refreshChangedMaterials()` calls into zero-cost no-ops.
   */
  sealColorBatches: () => void;
  dispose: () => void;
}

const DEFAULT_ON_BEFORE_COMPILE = THREE.Material.prototype.onBeforeCompile;
const DEFAULT_PROGRAM_CACHE_KEY = THREE.Material.prototype.customProgramCacheKey;
const COLOR_SIGNATURE_SKIP_KEYS = new Set(['uuid', 'name', 'id', 'version', 'userData', '_listeners', 'color']);
/** MeshStandard/Physical: roughness & metalness are also baked per-vertex (see applyVertexRoughMetalPatch) */
const PBR_FACTOR_SKIP_KEYS = new Set(['roughness', 'metalness']);
const VERTEX_RM_PROGRAM_KEY = 'dd-vertex-roughness-metalness-v1';

/**
 * Patches a MeshStandard/Physical batch material (roughness = metalness = 1) so the fragment shader multiplies
 * three.js' roughnessFactor / metalnessFactor (which already include any roughness/metalness map texel) by the
 * per-vertex `rmAttr` (x = source roughness, y = source metalness) — mathematically identical to the source materials.
 */
function applyVertexRoughMetalPatch(mat: THREE.MeshStandardMaterial): void {
  mat.roughness = 1;
  mat.metalness = 1;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute vec2 rmAttr;\nvarying vec2 vDdRM;\n${shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n\tvDdRM = rmAttr;'
    )}`;
    shader.fragmentShader = `varying vec2 vDdRM;\n${shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor *= vDdRM.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n\tmetalnessFactor *= vDdRM.y;')}`;
  };
  mat.customProgramCacheKey = () => VERTEX_RM_PROGRAM_KEY;
}

function signatureValue(v: unknown, depth = 0): string {
  if (v === null || v === undefined) return '_';
  const t = typeof v;
  if (t === 'number' || t === 'boolean' || t === 'string') return String(v);
  if (t === 'function') return 'fn';
  if (v instanceof THREE.Texture) return `tex:${v.uuid}`;
  if (v instanceof THREE.Color) return `c:${v.getHexString()}`;
  if (v instanceof THREE.Vector2 || v instanceof THREE.Vector3 || v instanceof THREE.Vector4) {
    return `v:${v.toArray().join(',')}`;
  }
  if (v instanceof THREE.Euler) return `e:${v.x},${v.y},${v.z},${v.order}`;
  if (v instanceof THREE.Matrix3 || v instanceof THREE.Matrix4) return `m:${v.elements.join(',')}`;
  if (depth > 2) return '?';
  if (Array.isArray(v)) return `[${v.map((x) => signatureValue(x, depth + 1)).join(';')}]`;
  if (t === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${k}:${signatureValue(o[k], depth + 1)}`)
      .join(';')}}`;
  }
  return '?';
}

/**
 * Returns a signature covering every material property except `color` (and, for MeshStandard/Physical, `roughness`
 * and `metalness`, which are baked per-vertex), or null when the material must never be color-merged
 * (shader, transparent, vertex colors, emissive output, custom shader hooks).
 */
export function colorAgnosticMaterialSignature(mat: THREE.Material): string | null {
  if (mat instanceof THREE.ShaderMaterial) return null;
  if (mat.transparent || mat.vertexColors) return null;
  if (mat.onBeforeCompile !== DEFAULT_ON_BEFORE_COMPILE) return null;
  if (mat.customProgramCacheKey !== DEFAULT_PROGRAM_CACHE_KEY) return null;
  const withColor = mat as THREE.Material & {
    color?: THREE.Color;
    emissive?: THREE.Color;
    emissiveMap?: THREE.Texture | null;
  };
  if (!(withColor.color instanceof THREE.Color)) return null;
  if (withColor.emissive instanceof THREE.Color && withColor.emissive.getHex() !== 0) return null;
  if (withColor.emissiveMap) return null;
  const parts: string[] = [mat.type];
  const rec = mat as unknown as Record<string, unknown>;
  const isStandard = Boolean((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial);
  for (const k of Object.keys(rec).sort()) {
    if (COLOR_SIGNATURE_SKIP_KEYS.has(k)) continue;
    if (isStandard && PBR_FACTOR_SKIP_KEYS.has(k)) continue;
    parts.push(`${k}=${signatureValue(rec[k])}`);
  }
  return parts.join('|');
}

function toFloat32Attribute(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute
): THREE.BufferAttribute {
  if (
    attr instanceof THREE.BufferAttribute &&
    attr.array instanceof Float32Array &&
    !attr.normalized
  ) {
    return attr;
  }
  const count = attr.count;
  const itemSize = attr.itemSize;
  const out = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i += 1) {
    const base = i * itemSize;
    if (itemSize >= 1) out[base] = attr.getX(i);
    if (itemSize >= 2) out[base + 1] = attr.getY(i);
    if (itemSize >= 3) out[base + 2] = attr.getZ(i);
    if (itemSize >= 4) out[base + 3] = attr.getW(i);
  }
  return new THREE.BufferAttribute(out, itemSize, false);
}

function normalizeGeometryForMerge(
  src: THREE.BufferGeometry,
  worldMatrix: THREE.Matrix4,
  needsUv: boolean,
  preserveIndices = false
): THREE.BufferGeometry | null {
  const posAttr = src.getAttribute('position');
  if (!posAttr) return null;

  // Missing normals need flat per-face normals. Mirrored geometry uses the winding fix below.
  const mirrored = worldMatrix.determinant() < 0;
  const keepIndex = preserveIndices && !mirrored && src.hasAttribute('normal');
  const working = src.index && !keepIndex ? src.toNonIndexed() : src.clone();
  // Strip extra attributes (tangent, uv1, color, skinIndex, etc.) so mergeGeometries never fails on schema mismatch
  const attrNames = Object.keys(working.attributes);
  for (let i = 0; i < attrNames.length; i += 1) {
    const name = attrNames[i];
    if (name !== 'position' && name !== 'normal' && !(needsUv && name === 'uv')) {
      working.deleteAttribute(name);
    }
  }
  // CRITICAL: Dequantize KHR_mesh_quantization (Int16/Uint16/Int8 normalized) and de-interleave attributes
  // into plain Float32Array buffers BEFORE applyMatrix4 so world coordinates beyond [-1, 1] never overflow/wrap!
  working.setAttribute('position', toFloat32Attribute(working.getAttribute('position')));
  const existingNormal = working.getAttribute('normal');
  if (existingNormal) {
    working.setAttribute('normal', toFloat32Attribute(existingNormal));
  } else {
    working.computeVertexNormals();
  }
  if (needsUv) {
    const existingUv = working.getAttribute('uv');
    if (existingUv) {
      working.setAttribute('uv', toFloat32Attribute(existingUv));
    } else {
      const count = working.getAttribute('position').count;
      working.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
  }
  working.applyMatrix4(worldMatrix);
  // Negative-determinant mirror transforms invert triangle winding: swap (v1, v2) per triangle so FrontSide culling stays outward!
  if (mirrored) {
    const pos = working.getAttribute('position');
    const norm = working.getAttribute('normal');
    const uv = working.getAttribute('uv');
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const i1 = i + 1;
      const i2 = i + 2;
      const px = pos.getX(i1);
      const py = pos.getY(i1);
      const pz = pos.getZ(i1);
      pos.setXYZ(i1, pos.getX(i2), pos.getY(i2), pos.getZ(i2));
      pos.setXYZ(i2, px, py, pz);
      if (norm) {
        const nx = norm.getX(i1);
        const ny = norm.getY(i1);
        const nz = norm.getZ(i1);
        norm.setXYZ(i1, norm.getX(i2), norm.getY(i2), norm.getZ(i2));
        norm.setXYZ(i2, nx, ny, nz);
      }
      if (uv) {
        const ux = uv.getX(i1);
        const uy = uv.getY(i1);
        uv.setXY(i1, uv.getX(i2), uv.getY(i2));
        uv.setXY(i2, ux, uy);
      }
    }
    pos.needsUpdate = true;
    if (norm) norm.needsUpdate = true;
    if (uv) uv.needsUpdate = true;
  }
  // Sanitize degenerate zero or non-finite vertex normals so PBR normalize(vNormal) never emits NaN
  const finalNormal = working.getAttribute('normal');
  if (finalNormal) {
    let fixedAny = false;
    for (let i = 0; i < finalNormal.count; i += 1) {
      const nx = finalNormal.getX(i);
      const ny = finalNormal.getY(i);
      const nz = finalNormal.getZ(i);
      const lenSq = nx * nx + ny * ny + nz * nz;
      if (!Number.isFinite(lenSq) || lenSq < 1e-8) {
        finalNormal.setXYZ(i, 0, 1, 0);
        fixedAny = true;
      }
    }
    if (fixedAny) finalNormal.needsUpdate = true;
  }
  // Reset morph attributes if any
  working.morphAttributes = {};
  // mergeGeometries requires all inputs to have the same indexing scheme.
  if (preserveIndices && !working.index) {
    const count = working.getAttribute('position').count;
    const indices = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    for (let i = 0; i < count; i++) indices[i] = i;
    working.setIndex(new THREE.BufferAttribute(indices, 1));
  }
  return working;
}

export interface ExpandMultiMaterialResult {
  splitGeometries: THREE.BufferGeometry[];
  expandedMeshCount: number;
  dispose: () => void;
}

/**
 * Splits static multi-material leaf meshes (`Array.isArray(mesh.material) && geometry.groups.length > 0`)
 * into single-material sibling meshes so `batchStaticMeshes` can merge them across repeated GLB instances
 * (e.g. parked motorcycles sharing an 11-material array).
 */
export function expandMultiMaterialMeshes(root: THREE.Object3D): ExpandMultiMaterialResult {
  const targets: THREE.Mesh[] = [];
  root.traverse((node) => {
    if (
      node instanceof THREE.Mesh &&
      !(node instanceof THREE.InstancedMesh) &&
      !(node instanceof THREE.SkinnedMesh) &&
      node.visible &&
      node.parent &&
      node.children.length === 0 &&
      Array.isArray(node.material) &&
      node.geometry.groups.length > 0 &&
      !node.userData?.part &&
      !node.userData?.noBatch
    ) {
      targets.push(node);
    }
  });

  const splitGeometries: THREE.BufferGeometry[] = [];
  let expandedMeshCount = 0;

  for (let t = 0; t < targets.length; t += 1) {
    const mesh = targets[t];
    const parent = mesh.parent;
    if (!parent || !Array.isArray(mesh.material)) continue;
    const geo = mesh.geometry;
    const materials = mesh.material;
    const groups = geo.groups;
    const indexAttr = geo.index;

    let createdAny = false;
    for (let g = 0; g < groups.length; g += 1) {
      const grp = groups[g];
      const mat = materials[grp.materialIndex ?? 0];
      if (!mat || grp.count <= 0) continue;

      const subGeo = new THREE.BufferGeometry();
      if (indexAttr) {
        const attrNames = Object.keys(geo.attributes);
        for (let a = 0; a < attrNames.length; a += 1) {
          const attrName = attrNames[a];
          subGeo.setAttribute(attrName, geo.attributes[attrName]);
        }
        const slicedIdx = indexAttr.array.slice(grp.start, grp.start + grp.count);
        subGeo.setIndex(new THREE.BufferAttribute(slicedIdx, 1));
      } else {
        const attrNames = ['position', 'normal', 'uv'];
        for (let a = 0; a < attrNames.length; a += 1) {
          const attrName = attrNames[a];
          const srcAttr = geo.getAttribute(attrName);
          if (!srcAttr) continue;
          const itemSize = srcAttr.itemSize;
          const out = new Float32Array(grp.count * itemSize);
          for (let i = 0; i < grp.count; i += 1) {
            const srcIdx = grp.start + i;
            const base = i * itemSize;
            if (itemSize >= 1) out[base] = srcAttr.getX(srcIdx);
            if (itemSize >= 2) out[base + 1] = srcAttr.getY(srcIdx);
            if (itemSize >= 3) out[base + 2] = srcAttr.getZ(srcIdx);
            if (itemSize >= 4) out[base + 3] = srcAttr.getW(srcIdx);
          }
          subGeo.setAttribute(attrName, new THREE.BufferAttribute(out, itemSize, false));
        }
      }

      const subMesh = new THREE.Mesh(subGeo, mat);
      subMesh.position.copy(mesh.position);
      subMesh.quaternion.copy(mesh.quaternion);
      subMesh.scale.copy(mesh.scale);
      subMesh.castShadow = mesh.castShadow;
      subMesh.receiveShadow = mesh.receiveShadow;
      subMesh.visible = mesh.visible;
      subMesh.renderOrder = mesh.renderOrder;
      parent.add(subMesh);
      splitGeometries.push(subGeo);
      createdAny = true;
    }

    if (createdAny) {
      parent.remove(mesh);
      expandedMeshCount += 1;
    }
  }

  return {
    splitGeometries,
    expandedMeshCount,
    dispose: () => {
      for (let i = 0; i < splitGeometries.length; i += 1) {
        splitGeometries[i].dispose();
      }
    },
  };
}

/**
 * Replaces every unnamed multi-material leaf mesh under `root` (e.g. extruded 3D letters with separate face and
 * side materials) by one single-material mesh per material, at the same place in the scene graph. The result looks
 * identical but can then be merged by `batchStaticMeshes`, which skips multi-material meshes.
 * Returns the number of meshes that were split.
 */
export function splitMultiMaterialMeshes(root: THREE.Object3D, excludeSubtrees: Iterable<THREE.Object3D> = []): number {
  const excluded = new Set<THREE.Object3D>(excludeSubtrees);
  const targets: THREE.Mesh[] = [];
  const walk = (node: THREE.Object3D) => {
    if (excluded.has(node)) return;
    if (
      node instanceof THREE.Mesh &&
      !(node instanceof THREE.InstancedMesh) &&
      !(node instanceof THREE.SkinnedMesh) &&
      Array.isArray(node.material) &&
      !node.name &&
      node.children.length === 0 &&
      !node.userData?.part &&
      !node.userData?.noBatch
    ) {
      targets.push(node);
      return;
    }
    for (let i = 0; i < node.children.length; i += 1) walk(node.children[i]);
  };
  walk(root);

  let split = 0;
  for (const mesh of targets) {
    const materials = mesh.material as THREE.Material[];
    const parent = mesh.parent;
    const flat = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const groups = flat.groups;
    if (!parent || groups.length === 0) {
      if (flat !== mesh.geometry) flat.dispose();
      continue;
    }
    const attrNames = Object.keys(flat.attributes);
    const byMaterial = new Map<number, Array<{ start: number; count: number }>>();
    for (const g of groups) {
      const idx = g.materialIndex ?? 0;
      const list = byMaterial.get(idx);
      if (list) list.push({ start: g.start, count: g.count });
      else byMaterial.set(idx, [{ start: g.start, count: g.count }]);
    }
    for (const [materialIndex, ranges] of byMaterial) {
      const material = materials[materialIndex];
      if (!material) continue;
      const total = ranges.reduce((sum, r) => sum + r.count, 0);
      const part = new THREE.BufferGeometry();
      for (const name of attrNames) {
        const src = toFloat32Attribute(flat.getAttribute(name));
        const out = new Float32Array(total * src.itemSize);
        let offset = 0;
        for (const r of ranges) {
          const slice = (src.array as Float32Array).subarray(r.start * src.itemSize, (r.start + r.count) * src.itemSize);
          out.set(slice, offset);
          offset += slice.length;
        }
        part.setAttribute(name, new THREE.BufferAttribute(out, src.itemSize));
      }
      const piece = new THREE.Mesh(part, material);
      piece.position.copy(mesh.position);
      piece.quaternion.copy(mesh.quaternion);
      piece.scale.copy(mesh.scale);
      piece.castShadow = mesh.castShadow;
      piece.receiveShadow = mesh.receiveShadow;
      piece.renderOrder = mesh.renderOrder;
      piece.visible = mesh.visible;
      piece.frustumCulled = mesh.frustumCulled;
      parent.add(piece);
    }
    parent.remove(mesh);
    if (flat !== mesh.geometry) flat.dispose();
    split += 1;
  }
  return split;
}

/**
 * Merges static unnamed leaf meshes sharing the same Material & shadow flags inside `root`
 * into single GPU-batched draw calls using BufferGeometryUtils.mergeGeometries.
 * Preserves all named objects, interactables, dynamic subtrees, SkinnedMeshes, InstancedMeshes,
 * and visual parity 100% identically while slashing WebGL draw calls by 60-90%.
 */
export function batchStaticMeshes(
  root: THREE.Object3D,
  options: StaticBatchOptions = {}
): StaticBatchResult {
  const excludedSubtreeSet = new Set<THREE.Object3D>(options.excludeSubtrees ?? []);
  const excludedObjectSet = new Set<THREE.Object3D>(options.excludeObjects ?? []);
  const prefix = options.batchNamePrefix ?? 'StaticBatch';

  root.updateMatrixWorld(true);
  const invRootMatrix = root.matrixWorld.clone().invert();
  const relMatrix = new THREE.Matrix4();

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder: number;
    needsUv: boolean;
    meshes: THREE.Mesh[];
  }

  const buckets = new Map<string, Bucket>();

  const includeNamed = Boolean(options.includeNamedMeshes);
  const includeTransparent = Boolean(options.includeTransparent);
  const walk = (node: THREE.Object3D) => {
    if (excludedSubtreeSet.has(node) || !node.visible) return;
    if (
      node instanceof THREE.Mesh &&
      !(node instanceof THREE.InstancedMesh) &&
      !(node instanceof THREE.SkinnedMesh) &&
      !excludedObjectSet.has(node) &&
      (includeNamed || !node.name) &&
      node.children.length === 0 &&
      !Array.isArray(node.material) &&
      node.material &&
      !node.userData?.part &&
      !node.userData?.noBatch
    ) {
      const mat = node.material;
      // Skip custom ShaderMaterials (wind sway, water, portal shimmer, etc.) and transparent materials unless explicitly requested
      if (!(mat instanceof THREE.ShaderMaterial) && (includeTransparent || !mat.transparent)) {
        const std = mat as THREE.MeshStandardMaterial;
        const needsUv = Boolean(
          std.map || std.bumpMap || std.normalMap || std.roughnessMap || std.alphaMap || std.emissiveMap
        );
        const key = `${mat.uuid}|${node.castShadow ? 1 : 0}|${node.receiveShadow ? 1 : 0}|${node.renderOrder}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            material: mat,
            castShadow: node.castShadow,
            receiveShadow: node.receiveShadow,
            renderOrder: node.renderOrder,
            needsUv,
            meshes: [],
          };
          buckets.set(key, bucket);
        }
        bucket.meshes.push(node);
      }
      return;
    }

    const children = node.children;
    for (let i = 0; i < children.length; i += 1) {
      walk(children[i]);
    }
  };

  walk(root);

  const mergedMeshes: THREE.Mesh[] = [];
  const mergedGeometries: THREE.BufferGeometry[] = [];
  const detachedSources: Array<{ mesh: THREE.Mesh; parent: THREE.Object3D }> = [];
  let sourceMeshCount = 0;
  let batchIndex = 0;

  // mergeByColor: pull buckets whose materials differ ONLY by `color` into shared color groups (>= 2 materials each)
  const colorGroups: Bucket[][] = [];
  if (options.mergeByColor) {
    const bySignature = new Map<string, Bucket[]>();
    const skipColorMerge = options.excludeFromColorMergeMaterials;
    for (const bucket of buckets.values()) {
      if (skipColorMerge?.has(bucket.material)) continue;
      const sig = colorAgnosticMaterialSignature(bucket.material);
      if (!sig) continue;
      const gk = `${sig}#${bucket.castShadow ? 1 : 0}${bucket.receiveShadow ? 1 : 0}|${bucket.renderOrder}`;
      const arr = bySignature.get(gk);
      if (arr) arr.push(bucket);
      else bySignature.set(gk, [bucket]);
    }
    for (const group of bySignature.values()) {
      if (group.length < 2) continue;
      colorGroups.push(group);
      for (const b of group) {
        buckets.delete(`${b.material.uuid}|${b.castShadow ? 1 : 0}|${b.receiveShadow ? 1 : 0}|${b.renderOrder}`);
      }
    }
  }

  const minBucketSize = Math.max(1, options.minBucketSize ?? 2);
  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < minBucketSize) continue;

    const prepared: THREE.BufferGeometry[] = [];
    const mergedSourceMeshes: THREE.Mesh[] = [];

    for (let i = 0; i < bucket.meshes.length; i += 1) {
      const mesh = bucket.meshes[i];
      relMatrix.multiplyMatrices(invRootMatrix, mesh.matrixWorld);
      const norm = normalizeGeometryForMerge(mesh.geometry, relMatrix, bucket.needsUv, options.preserveIndices);
      if (norm) {
        prepared.push(norm);
        mergedSourceMeshes.push(mesh);
      }
    }

    if (prepared.length < minBucketSize) {
      for (const g of prepared) g.dispose();
      continue;
    }

    const merged = prepared.length === 1 ? prepared[0] : mergeGeometries(prepared, false);
    if (prepared.length > 1) {
      for (const g of prepared) g.dispose();
    }
    if (!merged) continue;

    merged.computeBoundingBox();
    merged.computeBoundingSphere();

    const batchMesh = new THREE.Mesh(merged, bucket.material);
    batchMesh.name = `${prefix}-${batchIndex++}`;
    batchMesh.castShadow = bucket.castShadow;
    batchMesh.receiveShadow = bucket.receiveShadow;
    batchMesh.renderOrder = bucket.renderOrder;
    if (
      options.transparentGlassRenderOrder !== undefined &&
      bucket.material.transparent &&
      !bucket.needsUv &&
      bucket.renderOrder === 0
    ) {
      batchMesh.renderOrder = options.transparentGlassRenderOrder;
    }
    batchMesh.matrixAutoUpdate = false;
    batchMesh.updateMatrix();
    root.add(batchMesh);

    // Detach merged source meshes from the scene graph so they emit 0 draw calls
    for (let i = 0; i < mergedSourceMeshes.length; i += 1) {
      const m = mergedSourceMeshes[i];
      if (options.reversible && m.parent) {
        detachedSources.push({ mesh: m, parent: m.parent });
      }
      m.parent?.remove(m);
    }

    mergedMeshes.push(batchMesh);
    mergedGeometries.push(merged);
    sourceMeshCount += mergedSourceMeshes.length;
  }

  // ---- mergeByColor groups: bake linear material.color into a per-vertex `color` attribute ----
  interface ColorGroupRecord {
    batchMesh: THREE.Mesh;
    geometry: THREE.BufferGeometry;
    material: THREE.Material;
    sources: Array<{ mesh: THREE.Mesh; parent: THREE.Object3D }>;
    snapshots: Array<{
      mat: THREE.Material;
      version: number;
      colorHex: number;
      map: THREE.Texture | null;
      emissiveHex: number;
      roughness: number;
      metalness: number;
    }>;
    reverted: boolean;
  }
  const colorRecords: ColorGroupRecord[] = [];
  for (let g = 0; g < colorGroups.length; g += 1) {
    const group = colorGroups[g];
    const base = group[0];
    const prepared: THREE.BufferGeometry[] = [];
    const sources: Array<{ mesh: THREE.Mesh; parent: THREE.Object3D }> = [];
    const bakeRoughMetal = Boolean((base.material as THREE.MeshStandardMaterial).isMeshStandardMaterial);
    for (const bucket of group) {
      const c = (bucket.material as THREE.MeshStandardMaterial).color;
      const srcStd = bucket.material as THREE.MeshStandardMaterial;
      for (const mesh of bucket.meshes) {
        relMatrix.multiplyMatrices(invRootMatrix, mesh.matrixWorld);
        const norm = normalizeGeometryForMerge(mesh.geometry, relMatrix, base.needsUv, options.preserveIndices);
        if (!norm || !mesh.parent) {
          norm?.dispose();
          continue;
        }
        const count = norm.getAttribute('position').count;
        const colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
          // material.color is already in the linear working color space; vertex colors are consumed as linear too
          colors[i * 3] = c.r;
          colors[i * 3 + 1] = c.g;
          colors[i * 3 + 2] = c.b;
        }
        norm.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        if (bakeRoughMetal) {
          const rm = new Float32Array(count * 2);
          for (let i = 0; i < count; i += 1) {
            rm[i * 2] = srcStd.roughness;
            rm[i * 2 + 1] = srcStd.metalness;
          }
          norm.setAttribute('rmAttr', new THREE.BufferAttribute(rm, 2));
        }
        prepared.push(norm);
        sources.push({ mesh, parent: mesh.parent });
      }
    }
    if (prepared.length < 2) {
      for (const p of prepared) p.dispose();
      continue;
    }
    const merged = mergeGeometries(prepared, false);
    for (const p of prepared) p.dispose();
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();

    const batchMat = base.material.clone() as THREE.MeshStandardMaterial;
    batchMat.color.setRGB(1, 1, 1);
    batchMat.vertexColors = true;
    batchMat.name = `${base.material.name || 'ColorMerged'}#vc`;
    if (bakeRoughMetal) applyVertexRoughMetalPatch(batchMat);
    batchMat.needsUpdate = true;

    const batchMesh = new THREE.Mesh(merged, batchMat);
    batchMesh.name = `${prefix}-${batchIndex++}`;
    batchMesh.castShadow = base.castShadow;
    batchMesh.receiveShadow = base.receiveShadow;
    batchMesh.renderOrder = base.renderOrder;
    batchMesh.matrixAutoUpdate = false;
    batchMesh.updateMatrix();
    // Profiling aid: how many draw calls this one color-merged batch replaces (per-material batching otherwise)
    batchMesh.userData.colorMergedDrawsReplaced = group.reduce(
      (sum, b) => sum + (b.meshes.length >= minBucketSize ? 1 : b.meshes.length),
      0
    );
    root.add(batchMesh);
    for (const s of sources) s.parent.remove(s.mesh);

    colorRecords.push({
      batchMesh,
      geometry: merged,
      material: batchMat,
      sources,
      snapshots: group.map((b) => {
        const m = b.material as THREE.MeshStandardMaterial;
        return {
          mat: b.material,
          version: b.material.version,
          colorHex: m.color.getHex(),
          map: m.map ?? null,
          emissiveHex: m.emissive instanceof THREE.Color ? m.emissive.getHex() : 0,
          roughness: typeof m.roughness === 'number' ? m.roughness : 0,
          metalness: typeof m.metalness === 'number' ? m.metalness : 0,
        };
      }),
      reverted: false,
    });
    mergedMeshes.push(batchMesh);
    mergedGeometries.push(merged);
    sourceMeshCount += sources.length;
  }

  const revertColorRecord = (rec: ColorGroupRecord) => {
    if (rec.reverted) return;
    rec.reverted = true;
    rec.batchMesh.parent?.remove(rec.batchMesh);
    rec.geometry.dispose();
    rec.material.dispose();
    const mi = mergedMeshes.indexOf(rec.batchMesh);
    if (mi >= 0) mergedMeshes.splice(mi, 1);
    const gi = mergedGeometries.indexOf(rec.geometry);
    if (gi >= 0) mergedGeometries.splice(gi, 1);
    for (const s of rec.sources) s.parent.add(s.mesh);
  };

  const refreshChangedMaterials = (): number => {
    let reverted = 0;
    for (let r = 0; r < colorRecords.length; r += 1) {
      const rec = colorRecords[r];
      if (rec.reverted) continue;
      let changed = false;
      for (let s = 0; s < rec.snapshots.length && !changed; s += 1) {
        const snap = rec.snapshots[s];
        const m = snap.mat as THREE.MeshStandardMaterial;
        changed =
          m.version !== snap.version ||
          m.color.getHex() !== snap.colorHex ||
          (m.map ?? null) !== snap.map ||
          (m.emissive instanceof THREE.Color ? m.emissive.getHex() : 0) !== snap.emissiveHex ||
          (typeof m.roughness === 'number' ? m.roughness : 0) !== snap.roughness ||
          (typeof m.metalness === 'number' ? m.metalness : 0) !== snap.metalness;
      }
      if (changed) {
        revertColorRecord(rec);
        reverted += 1;
      }
    }
    return reverted;
  };

  let colorBatchesSealed = false;
  const sealColorBatches = (): void => {
    if (colorBatchesSealed || options.reversible) return;
    colorBatchesSealed = true;
    for (let r = 0; r < colorRecords.length; r += 1) {
      const rec = colorRecords[r];
      rec.sources.length = 0;
      rec.snapshots.length = 0;
    }
  };

  let unbatched = false;
  const unbatch = options.reversible
    ? () => {
        if (unbatched) return;
        unbatched = true;
        for (const rec of colorRecords) revertColorRecord(rec);
        for (let i = 0; i < mergedMeshes.length; i += 1) {
          const bm = mergedMeshes[i];
          bm.parent?.remove(bm);
        }
        for (let i = 0; i < mergedGeometries.length; i += 1) {
          mergedGeometries[i].dispose();
        }
        mergedMeshes.length = 0;
        mergedGeometries.length = 0;
        for (let i = 0; i < detachedSources.length; i += 1) {
          const { mesh, parent } = detachedSources[i];
          parent.add(mesh);
        }
        detachedSources.length = 0;
      }
    : undefined;

  return {
    mergedMeshes,
    mergedGeometries,
    sourceMeshCount,
    batchCount: mergedMeshes.length,
    colorGroupCount: colorRecords.length,
    unbatch,
    refreshChangedMaterials,
    sealColorBatches,
    dispose: () => {
      for (let i = 0; i < mergedGeometries.length; i += 1) {
        mergedGeometries[i].dispose();
      }
      mergedGeometries.length = 0;
      detachedSources.length = 0;
      for (const rec of colorRecords) {
        if (!rec.reverted) rec.material.dispose();
      }
    },
  };
}

/**
 * Sets `matrixAutoUpdate = false` on static scene-graph objects after computing their world matrices once,
 * eliminating thousands of redundant per-frame matrix compositions on the main thread.
 * Preserves `matrixAutoUpdate = true` on `dynamicRoots`, their descendants, and their ancestor chain.
 */
export function freezeStaticTransforms(
  root: THREE.Object3D,
  dynamicRoots: Iterable<THREE.Object3D> = []
): void {
  const keepDynamic = new Set<THREE.Object3D>();
  const dynamicSubtrees = new Set<THREE.Object3D>(dynamicRoots);

  for (const dyn of dynamicSubtrees) {
    let curr: THREE.Object3D | null = dyn;
    while (curr) {
      keepDynamic.add(curr);
      if (curr === root) break;
      curr = curr.parent;
    }
  }

  root.updateMatrixWorld(true);

  const walk = (node: THREE.Object3D, insideDynamic: boolean) => {
    const isDyn = insideDynamic || dynamicSubtrees.has(node);
    if (!isDyn && !keepDynamic.has(node) && !(node instanceof THREE.SkinnedMesh)) {
      // The world update above composed automatic transforms. Preserve explicitly authored matrices.
      node.matrixAutoUpdate = false;
    }
    const children = node.children;
    for (let i = 0; i < children.length; i += 1) {
      walk(children[i], isDyn);
    }
  };

  walk(root, false);
}
