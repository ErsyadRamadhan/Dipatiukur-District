import * as THREE from 'three';

export interface CullAabb {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface ViewCullTarget {
  object: THREE.Object3D;
  aabb: CullAabb;
  /** Buildings and dense props can hide behind nearer facades. Ground/roads stay visible. */
  occlude: boolean;
  /** Skip occlusion when the camera is this close, so nearby geometry never pops. */
  minOccludeDist?: number;
}

export interface ViewCullStats {
  tested: number;
  frustumCulled: number;
  occlusionCulled: number;
  visible: number;
}

const OCCLUDER_CELL = 48;
const MAX_OCCLUDERS_PER_QUERY = 24;
const DEFAULT_MIN_OCCLUDE_DIST = 22;
const FRUSTUM_PAD = 8;
/** Chunks / street zones larger than this stay on frustum+distance only. */
const MAX_OCCLUDE_SPAN_M = 36;

const _projScreen = new THREE.Matrix4();
const _box = new THREE.Box3();
const _camPos = new THREE.Vector3();

function cellKey(ix: number, iz: number): number {
  return ((ix + 512) << 10) | (iz + 512);
}

export function aabbFromBox3(box: THREE.Box3): CullAabb {
  return {
    minX: box.min.x,
    minY: box.min.y,
    minZ: box.min.z,
    maxX: box.max.x,
    maxY: box.max.y,
    maxZ: box.max.z,
  };
}

export function aabbFromObject(object: THREE.Object3D): CullAabb {
  object.updateWorldMatrix(true, true);
  _box.setFromObject(object);
  if (!Number.isFinite(_box.min.x) || !Number.isFinite(_box.max.x) || _box.min.x > _box.max.x) {
    const p = object.getWorldPosition(new THREE.Vector3());
    return {
      minX: p.x - 8,
      minY: p.y - 2,
      minZ: p.z - 8,
      maxX: p.x + 8,
      maxY: p.y + 12,
      maxZ: p.z + 8,
    };
  }
  return aabbFromBox3(_box);
}

export function expandAabb(aabb: CullAabb, pad: number): CullAabb {
  return {
    minX: aabb.minX - pad,
    minY: aabb.minY - pad,
    minZ: aabb.minZ - pad,
    maxX: aabb.maxX + pad,
    maxY: aabb.maxY + pad,
    maxZ: aabb.maxZ + pad,
  };
}

export function pointInsideAabb(x: number, y: number, z: number, box: CullAabb, pad = 0): boolean {
  return (
    x >= box.minX - pad &&
    x <= box.maxX + pad &&
    y >= box.minY - pad &&
    y <= box.maxY + pad &&
    z >= box.minZ - pad &&
    z <= box.maxZ + pad
  );
}

export function aabbSpanXZ(aabb: CullAabb): number {
  return Math.max(aabb.maxX - aabb.minX, aabb.maxZ - aabb.minZ);
}

export function distanceToAabbXZ(x: number, z: number, aabb: CullAabb): number {
  const cx = Math.min(aabb.maxX, Math.max(aabb.minX, x));
  const cz = Math.min(aabb.maxZ, Math.max(aabb.minZ, z));
  return Math.hypot(x - cx, z - cz);
}

export function aabbIntersectsFrustum(aabb: CullAabb, frustum: THREE.Frustum, pad = FRUSTUM_PAD): boolean {
  _box.min.set(aabb.minX - pad, aabb.minY - pad, aabb.minZ - pad);
  _box.max.set(aabb.maxX + pad, aabb.maxY + pad, aabb.maxZ + pad);
  return frustum.intersectsBox(_box);
}

/** Slab ray vs AABB. Returns hit distance along the ray, or null if missed / behind. */
export function rayAabbDistance(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  box: CullAabb
): number | null {
  let tMin = 0;
  let tMax = 1;
  const axes: Array<[number, number, number, number]> = [
    [ox, dx, box.minX, box.maxX],
    [oy, dy, box.minY, box.maxY],
    [oz, dz, box.minZ, box.maxZ],
  ];
  for (let i = 0; i < 3; i += 1) {
    const origin = axes[i][0];
    const dir = axes[i][1];
    const min = axes[i][2];
    const max = axes[i][3];
    if (Math.abs(dir) < 1e-8) {
      if (origin < min || origin > max) return null;
      continue;
    }
    let t1 = (min - origin) / dir;
    let t2 = (max - origin) / dir;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }
  return tMin;
}

export class OccluderGrid {
  private readonly boxes: CullAabb[] = [];
  private readonly cells = new Map<number, number[]>();

  public setOccluders(boxes: readonly CullAabb[]): void {
    this.boxes.length = 0;
    this.cells.clear();
    for (let i = 0; i < boxes.length; i += 1) {
      const box = boxes[i];
      this.boxes.push(box);
      const x0 = Math.floor(box.minX / OCCLUDER_CELL);
      const x1 = Math.floor(box.maxX / OCCLUDER_CELL);
      const z0 = Math.floor(box.minZ / OCCLUDER_CELL);
      const z1 = Math.floor(box.maxZ / OCCLUDER_CELL);
      for (let ix = x0; ix <= x1; ix += 1) {
        for (let iz = z0; iz <= z1; iz += 1) {
          const key = cellKey(ix, iz);
          const list = this.cells.get(key);
          if (list) list.push(i);
          else this.cells.set(key, [i]);
        }
      }
    }
  }

  public querySegment(ax: number, az: number, bx: number, bz: number, out: number[]): void {
    out.length = 0;
    const x0 = Math.floor(Math.min(ax, bx) / OCCLUDER_CELL);
    const x1 = Math.floor(Math.max(ax, bx) / OCCLUDER_CELL);
    const z0 = Math.floor(Math.min(az, bz) / OCCLUDER_CELL);
    const z1 = Math.floor(Math.max(az, bz) / OCCLUDER_CELL);
    const seen = new Set<number>();
    for (let ix = x0; ix <= x1; ix += 1) {
      for (let iz = z0; iz <= z1; iz += 1) {
        const list = this.cells.get(cellKey(ix, iz));
        if (!list) continue;
        for (let i = 0; i < list.length; i += 1) {
          const id = list[i];
          if (seen.has(id)) continue;
          seen.add(id);
          out.push(id);
        }
      }
    }
  }

  public getBox(index: number): CullAabb {
    return this.boxes[index];
  }
}

function sameAabb(a: CullAabb, b: CullAabb): boolean {
  return (
    a.minX === b.minX &&
    a.maxX === b.maxX &&
    a.minZ === b.minZ &&
    a.maxZ === b.maxZ
  );
}

function collectBlockingOccluders(
  camX: number,
  camY: number,
  camZ: number,
  tx: number,
  ty: number,
  tz: number,
  grid: OccluderGrid,
  scratch: number[],
  target: CullAabb,
  out: number[]
): void {
  out.length = 0;
  const dx = tx - camX;
  const dy = ty - camY;
  const dz = tz - camZ;
  grid.querySegment(camX, camZ, tx, tz, scratch);
  const limit = Math.min(scratch.length, MAX_OCCLUDERS_PER_QUERY);
  for (let i = 0; i < limit; i += 1) {
    const id = scratch[i];
    const box = grid.getBox(id);
    if (pointInsideAabb(camX, camY, camZ, box, 0.6)) continue;
    if (sameAabb(box, target)) continue;
    const hit = rayAabbDistance(camX, camY, camZ, dx, dy, dz, box);
    if (hit === null || hit <= 0.02 || hit >= 0.98) continue;
    out.push(id);
  }
}

function intersectIds(common: number[] | null, hits: readonly number[]): number[] {
  if (common === null) return hits.slice();
  const keep: number[] = [];
  for (let i = 0; i < common.length; i += 1) {
    if (hits.indexOf(common[i]) !== -1) keep.push(common[i]);
  }
  return keep;
}

export function isAabbOccluded(
  cameraPosition: THREE.Vector3,
  target: CullAabb,
  grid: OccluderGrid,
  scratch: number[],
  minDist = DEFAULT_MIN_OCCLUDE_DIST
): boolean {
  if (aabbSpanXZ(target) > MAX_OCCLUDE_SPAN_M) return false;
  if (distanceToAabbXZ(cameraPosition.x, cameraPosition.z, target) < minDist) return false;
  if (pointInsideAabb(cameraPosition.x, cameraPosition.y, cameraPosition.z, target, 1.6)) {
    return false;
  }

  const cx = (target.minX + target.maxX) * 0.5;
  const cy = (target.minY + target.maxY) * 0.5;
  const cz = (target.minZ + target.maxZ) * 0.5;
  const closestX = Math.min(target.maxX, Math.max(target.minX, cameraPosition.x));
  const closestZ = Math.min(target.maxZ, Math.max(target.minZ, cameraPosition.z));
  const samples: Array<[number, number, number]> = [
    [closestX, cy, closestZ],
    [cx, cy, cz],
    [cx, target.maxY, cz],
    [target.minX, target.maxY, target.minZ],
    [target.maxX, target.maxY, target.minZ],
    [target.minX, target.maxY, target.maxZ],
    [target.maxX, target.maxY, target.maxZ],
  ];

  const hits: number[] = [];
  let common: number[] | null = null;
  for (let i = 0; i < samples.length; i += 1) {
    const [sx, sy, sz] = samples[i];
    collectBlockingOccluders(
      cameraPosition.x,
      cameraPosition.y,
      cameraPosition.z,
      sx,
      sy,
      sz,
      grid,
      scratch,
      target,
      hits
    );
    if (hits.length === 0) return false;
    common = intersectIds(common, hits);
    if (common.length === 0) return false;
  }
  return common !== null && common.length > 0;
}

export class ViewCuller {
  private readonly frustum = new THREE.Frustum();
  private readonly bounds = new THREE.Sphere();
  private readonly viewDepth = new THREE.Plane();

  /** Use camera-space depth like Three's fog, including the edges of a wide view. */
  sphereInView(center: THREE.Vector3, radius: number, fogFar: number): boolean {
    return this.viewDepth.distanceToPoint(center) <= fogFar + radius &&
      this.frustum.intersectsSphere(this.bounds.set(center, radius));
  }

  private readonly grid = new OccluderGrid();
  private readonly scratch: number[] = [];
  public readonly stats: ViewCullStats = {
    tested: 0,
    frustumCulled: 0,
    occlusionCulled: 0,
    visible: 0,
  };

  public setOccluders(boxes: readonly CullAabb[]): void {
    this.grid.setOccluders(boxes);
  }

  public update(
    camera: THREE.Camera,
    targets: readonly ViewCullTarget[],
    forceAllVisible = false
  ): ViewCullStats {
    this.stats.tested = targets.length;
    this.stats.frustumCulled = 0;
    this.stats.occlusionCulled = 0;
    this.stats.visible = 0;

    if (forceAllVisible) {
      for (let i = 0; i < targets.length; i += 1) {
        targets[i].object.visible = true;
      }
      this.stats.visible = targets.length;
      return this.stats;
    }

    camera.updateMatrixWorld(true);
    _projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(_projScreen);
    const view = camera.matrixWorldInverse.elements;
    this.viewDepth.setComponents(-view[2], -view[6], -view[10], -view[14]);
    camera.getWorldPosition(_camPos);

    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i];
      // Distance culling already hid far objects. Never revive those here.
      if (!target.object.visible) continue;
      if (pointInsideAabb(_camPos.x, _camPos.y, _camPos.z, target.aabb, FRUSTUM_PAD)) {
        this.stats.visible += 1;
        continue;
      }
      if (!aabbIntersectsFrustum(target.aabb, this.frustum)) {
        target.object.visible = false;
        this.stats.frustumCulled += 1;
        continue;
      }
      if (
        target.occlude &&
        isAabbOccluded(
          _camPos,
          target.aabb,
          this.grid,
          this.scratch,
          target.minOccludeDist ?? DEFAULT_MIN_OCCLUDE_DIST
        )
      ) {
        target.object.visible = false;
        this.stats.occlusionCulled += 1;
        continue;
      }
      this.stats.visible += 1;
    }
    return this.stats;
  }
}

export function makeBuildingOccluder(
  cx: number,
  cz: number,
  width: number,
  depth: number,
  rotY: number,
  height: number,
  groundY: number
): CullAabb {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const extX = Math.abs(cos) * hw + Math.abs(sin) * hd;
  const extZ = Math.abs(sin) * hw + Math.abs(cos) * hd;
  return {
    minX: cx - extX,
    maxX: cx + extX,
    minY: groundY,
    maxY: groundY + Math.max(3.2, height),
    minZ: cz - extZ,
    maxZ: cz + extZ,
  };
}
