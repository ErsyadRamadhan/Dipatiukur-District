import * as THREE from 'three';
import { expandMultiMaterialMeshes } from './scenePerfUtils';

export interface CarWheelRigResult {
  spinPivots: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  rootPivots: THREE.Object3D[];
  createdGeometries: THREE.BufferGeometry[];
}

export interface MotorcycleWheelRigResult {
  seatPivot?: THREE.Group;
  wheelPivots: THREE.Object3D[];
  createdGeometries: THREE.BufferGeometry[];
}

const _tmpV = new THREE.Vector3();
const _tmpN = new THREE.Vector3();
const _tmpNormalMat = new THREE.Matrix3();

/**
 * Extracts a subset of triangles from `sourceGeo` into a fresh non-indexed `Float32Array`
 * BufferGeometry expressed in `holder` space, shifted by `-pivotCenter`, and optionally
 * circularized along local Z (`z *= zCircularScale`) so rotating 360° around X produces
 * zero vertical egg-wobble even after non-uniform vehicle scaling.
 *
 * Uses `BufferAttribute.getX/Y/Z` so `KHR_mesh_quantization` Int16 normalized attributes
 * dequantize cleanly, and flips triangle winding whenever `worldMatrix.determinant() < 0`.
 */
export function extractTriangleSubsetToLocalGeometry(
  sourceGeo: THREE.BufferGeometry,
  worldMatrix: THREE.Matrix4,
  triIndices: readonly number[],
  pivotCenter: THREE.Vector3,
  zCircularScale = 1
): THREE.BufferGeometry {
  const posAttr = sourceGeo.getAttribute('position');
  const normAttr = sourceGeo.getAttribute('normal');
  const uvAttr = sourceGeo.getAttribute('uv');
  const indexAttr = sourceGeo.index;

  const triCount = triIndices.length;
  const vertCount = triCount * 3;
  const outPos = new Float32Array(vertCount * 3);
  const outNorm = normAttr ? new Float32Array(vertCount * 3) : null;
  const outUv = uvAttr ? new Float32Array(vertCount * 2) : null;

  const flipWinding = worldMatrix.determinant() < 0;
  const applyCircularZ = Math.abs(zCircularScale - 1) > 0.005;
  const invZScale = applyCircularZ ? 1 / zCircularScale : 1;
  _tmpNormalMat.getNormalMatrix(worldMatrix);

  const px = pivotCenter.x;
  const py = pivotCenter.y;
  const pz = pivotCenter.z;

  for (let t = 0; t < triCount; t += 1) {
    const tri = triIndices[t];
    const base = tri * 3;
    const i0 = indexAttr ? indexAttr.getX(base) : base;
    const i1 = indexAttr ? indexAttr.getX(base + 1) : base + 1;
    const i2 = indexAttr ? indexAttr.getX(base + 2) : base + 2;
    const order0 = i0;
    const order1 = flipWinding ? i2 : i1;
    const order2 = flipWinding ? i1 : i2;
    const triVerts = [order0, order1, order2];

    for (let k = 0; k < 3; k += 1) {
      const vi = triVerts[k];
      const outIdx = t * 3 + k;

      _tmpV.set(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi)).applyMatrix4(worldMatrix);
      outPos[outIdx * 3] = _tmpV.x - px;
      outPos[outIdx * 3 + 1] = _tmpV.y - py;
      outPos[outIdx * 3 + 2] = (_tmpV.z - pz) * (applyCircularZ ? zCircularScale : 1);

      if (outNorm && normAttr) {
        _tmpN
          .set(normAttr.getX(vi), normAttr.getY(vi), normAttr.getZ(vi))
          .applyMatrix3(_tmpNormalMat);
        if (applyCircularZ) {
          _tmpN.z *= invZScale;
        }
        const lenSq = _tmpN.lengthSq();
        if (Number.isFinite(lenSq) && lenSq > 1e-8) {
          _tmpN.multiplyScalar(1 / Math.sqrt(lenSq));
        } else {
          _tmpN.set(0, 1, 0);
        }
        outNorm[outIdx * 3] = _tmpN.x;
        outNorm[outIdx * 3 + 1] = _tmpN.y;
        outNorm[outIdx * 3 + 2] = _tmpN.z;
      }

      if (outUv && uvAttr) {
        outUv[outIdx * 2] = uvAttr.getX(vi);
        outUv[outIdx * 2 + 1] = uvAttr.getY(vi);
      }
    }
  }

  const outGeo = new THREE.BufferGeometry();
  outGeo.setAttribute('position', new THREE.BufferAttribute(outPos, 3, false));
  if (outNorm) {
    outGeo.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3, false));
  } else {
    outGeo.computeVertexNormals();
  }
  if (outUv) {
    outGeo.setAttribute('uv', new THREE.BufferAttribute(outUv, 2, false));
  }
  outGeo.computeBoundingBox();
  outGeo.computeBoundingSphere();
  return outGeo;
}

/**
 * Splits a single merged 4-wheel car mesh (such as Hyundai Ioniq 5 N's `Wheel1A` mesh)
 * into 4 independent axle-centered spinning pivots (with front steering parent pivots).
 * Assumes `holder` is at identity (`holder.updateMatrixWorld(true)`).
 */
export function splitMergedFourCarWheels(
  mesh: THREE.Mesh,
  holder: THREE.Group
): CarWheelRigResult {
  const spinPivots: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const rootPivots: THREE.Object3D[] = [];
  const createdGeometries: THREE.BufferGeometry[] = [];

  const geo = mesh.geometry;
  const posAttr = geo.getAttribute('position');
  if (!posAttr) {
    return { spinPivots, frontSteerPivots, rootPivots, createdGeometries };
  }
  const indexAttr = geo.index;
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
  if (triCount <= 0) {
    return { spinPivots, frontSteerPivots, rootPivots, createdGeometries };
  }

  holder.updateMatrixWorld(true);
  const worldMat = mesh.matrixWorld;

  type QuadKey = 'FL' | 'FR' | 'RL' | 'RR';
  const quadTris: Record<QuadKey, number[]> = { FL: [], FR: [], RL: [], RR: [] };
  const quadBoxes: Record<QuadKey, THREE.Box3> = {
    FL: new THREE.Box3(),
    FR: new THREE.Box3(),
    RL: new THREE.Box3(),
    RR: new THREE.Box3(),
  };

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();

  for (let t = 0; t < triCount; t += 1) {
    const base = t * 3;
    const i0 = indexAttr ? indexAttr.getX(base) : base;
    const i1 = indexAttr ? indexAttr.getX(base + 1) : base + 1;
    const i2 = indexAttr ? indexAttr.getX(base + 2) : base + 2;

    v0.set(posAttr.getX(i0), posAttr.getY(i0), posAttr.getZ(i0)).applyMatrix4(worldMat);
    v1.set(posAttr.getX(i1), posAttr.getY(i1), posAttr.getZ(i1)).applyMatrix4(worldMat);
    v2.set(posAttr.getX(i2), posAttr.getY(i2), posAttr.getZ(i2)).applyMatrix4(worldMat);

    const cx = (v0.x + v1.x + v2.x) / 3;
    const cz = (v0.z + v1.z + v2.z) / 3;
    const key: QuadKey = `${cz >= 0 ? 'F' : 'R'}${cx >= 0 ? 'L' : 'R'}` as QuadKey;
    quadTris[key].push(t);
    quadBoxes[key].expandByPoint(v0).expandByPoint(v1).expandByPoint(v2);
  }

  const keys: QuadKey[] = ['FL', 'FR', 'RL', 'RR'];
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();

  for (let i = 0; i < keys.length; i += 1) {
    const q = keys[i];
    const tris = quadTris[q];
    if (tris.length === 0) continue;

    quadBoxes[q].getCenter(center);
    quadBoxes[q].getSize(size);
    const zCircularScale = size.y > 0.2 && size.z > 0.2 ? size.y / size.z : 1;

    const quadGeo = extractTriangleSubsetToLocalGeometry(
      geo,
      worldMat,
      tris,
      center,
      zCircularScale
    );
    createdGeometries.push(quadGeo);

    const quadMesh = new THREE.Mesh(quadGeo, mesh.material);
    quadMesh.name = `CarWheelMesh_${q}`;
    quadMesh.castShadow = false;
    quadMesh.receiveShadow = true;

    const spinPivot = new THREE.Group();
    spinPivot.name = `CarWheelSpin_${q}`;
    spinPivot.add(quadMesh);

    if (center.z > 0.1) {
      const steerPivot = new THREE.Group();
      steerPivot.name = `CarWheelSteer_${q}`;
      steerPivot.position.copy(center);
      steerPivot.add(spinPivot);
      holder.add(steerPivot);
      frontSteerPivots.push(steerPivot);
      rootPivots.push(steerPivot);
    } else {
      spinPivot.position.copy(center);
      holder.add(spinPivot);
      rootPivots.push(spinPivot);
    }
    spinPivots.push(spinPivot);
  }

  if (spinPivots.length > 0) {
    mesh.parent?.remove(mesh);
  }

  return { spinPivots, frontSteerPivots, rootPivots, createdGeometries };
}

/**
 * Recenters residual (Y, Z) pivot offset and circularizes local Z (`z *= dy / dz`) on
 * post-batched node wheel meshes so non-uniformly scaled cars (e.g. Audi Q7, Suzuki XL7)
 * roll with zero vertical wobble across 360° rotation.
 */
export function circularizeWheelPivotGeometries(
  spinPivot: THREE.Object3D,
  positionHost: THREE.Object3D
): void {
  const meshes: THREE.Mesh[] = [];
  spinPivot.traverse((n) => {
    if (n instanceof THREE.Mesh && n.geometry instanceof THREE.BufferGeometry) {
      meshes.push(n);
    }
  });
  if (meshes.length === 0) return;

  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let m = 0; m < meshes.length; m += 1) {
    const pos = meshes[m].geometry.getAttribute('position');
    if (!pos) continue;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }

  if (!Number.isFinite(minY) || !Number.isFinite(minZ)) return;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const dy = maxY - minY;
  const dz = maxZ - minZ;

  const needsRecenter = Math.abs(cy) > 0.002 || Math.abs(cz) > 0.002;
  const needsCircularZ = dy > 0.2 && dz > 0.2 && Math.abs(dy / dz - 1) > 0.012;
  if (!needsRecenter && !needsCircularZ) return;

  const zScale = needsCircularZ ? dy / dz : 1;
  const invZScale = 1 / zScale;

  if (needsRecenter) {
    positionHost.position.y += cy;
    positionHost.position.z += cz;
  }

  for (let m = 0; m < meshes.length; m += 1) {
    const geo = meshes[m].geometry;
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    if (!pos) continue;

    // Ensure non-normalized Float32Array before mutating in place
    if (!(pos.array instanceof Float32Array) || pos.normalized) {
      const arr = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i += 1) {
        arr[i * 3] = pos.getX(i);
        arr[i * 3 + 1] = pos.getY(i);
        arr[i * 3 + 2] = pos.getZ(i);
      }
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3, false));
    }

    const pAttr = geo.getAttribute('position');
    for (let i = 0; i < pAttr.count; i += 1) {
      const y = pAttr.getY(i) - (needsRecenter ? cy : 0);
      const z = (pAttr.getZ(i) - (needsRecenter ? cz : 0)) * zScale;
      pAttr.setY(i, y);
      pAttr.setZ(i, z);
    }
    pAttr.needsUpdate = true;

    if (needsCircularZ && norm) {
      if (!(norm.array instanceof Float32Array) || norm.normalized) {
        const nArr = new Float32Array(norm.count * 3);
        for (let i = 0; i < norm.count; i += 1) {
          nArr[i * 3] = norm.getX(i);
          nArr[i * 3 + 1] = norm.getY(i);
          nArr[i * 3 + 2] = norm.getZ(i);
        }
        geo.setAttribute('normal', new THREE.BufferAttribute(nArr, 3, false));
      }
      const nAttr = geo.getAttribute('normal');
      for (let i = 0; i < nAttr.count; i += 1) {
        const nx = nAttr.getX(i);
        const ny = nAttr.getY(i);
        const nz = nAttr.getZ(i) * invZScale;
        const len = Math.hypot(nx, ny, nz);
        if (len > 1e-6) {
          nAttr.setXYZ(i, nx / len, ny / len, nz / len);
        }
      }
      nAttr.needsUpdate = true;
    }

    geo.computeBoundingBox();
    geo.computeBoundingSphere();
  }
}

interface MeshComponentInfo {
  meshIndex: number;
  rootTri: number;
  tris: number[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * Extracts disjoint front & rear tire + concentric rim/spoke/brake-rotor components from
 * single-node motorcycle & scooter GLBs into 2 circularized axle-centered spinning pivots.
 * Assumes `holder` is already aligned (`alignYaw`), normalized (`computeNormalizedBikeScale`),
 * grounded (`minY = 0`), centered X/Z, facing `+Z`, and at world identity.
 */
export function extractMotorcycleWheels(holder: THREE.Group, splitSeat = false): MotorcycleWheelRigResult {
  const wheelPivots: THREE.Object3D[] = [];
  const createdGeometries: THREE.BufferGeometry[] = [];

  // Safely split any multi-material meshes first so each leaf mesh has a single material
  const expandRes = expandMultiMaterialMeshes(holder);
  for (let i = 0; i < expandRes.splitGeometries.length; i += 1) {
    createdGeometries.push(expandRes.splitGeometries[i]);
  }

  holder.updateMatrixWorld(true);

  const sourceMeshes: THREE.Mesh[] = [];
  holder.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.visible && obj.geometry instanceof THREE.BufferGeometry) {
      sourceMeshes.push(obj);
    }
  });
  if (sourceMeshes.length === 0) {
    return { wheelPivots, createdGeometries };
  }

  const allComponents: MeshComponentInfo[] = [];
  const meshTriCounts: number[] = [];

  for (let mIdx = 0; mIdx < sourceMeshes.length; mIdx += 1) {
    const mesh = sourceMeshes[mIdx];
    const geo = mesh.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) {
      meshTriCounts.push(0);
      continue;
    }
    const idx = geo.index;
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    meshTriCounts.push(triCount);
    if (triCount <= 0) continue;

    const verts = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      _tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
      verts[i * 3] = _tmpV.x;
      verts[i * 3 + 1] = _tmpV.y;
      verts[i * 3 + 2] = _tmpV.z;
    }

    // Union-Find connected components by 4mm quantized world vertex positions
    const parent = new Int32Array(triCount);
    for (let t = 0; t < triCount; t += 1) parent[t] = t;
    const find = (a: number): number => {
      let cur = a;
      while (parent[cur] !== cur) {
        parent[cur] = parent[parent[cur]];
        cur = parent[cur];
      }
      return cur;
    };
    const union = (a: number, b: number): void => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    };

    const vToTri = new Map<string, number>();
    for (let t = 0; t < triCount; t += 1) {
      const base = t * 3;
      for (let k = 0; k < 3; k += 1) {
        const vi = idx ? idx.getX(base + k) : base + k;
        const key = `${Math.round(verts[vi * 3] * 250)},${Math.round(verts[vi * 3 + 1] * 250)},${Math.round(verts[vi * 3 + 2] * 250)}`;
        const prev = vToTri.get(key);
        if (prev !== undefined) union(t, prev);
        else vToTri.set(key, t);
      }
    }

    const compMap = new Map<number, MeshComponentInfo>();
    for (let t = 0; t < triCount; t += 1) {
      const r = find(t);
      let comp = compMap.get(r);
      if (!comp) {
        comp = {
          meshIndex: mIdx,
          rootTri: r,
          tris: [],
          minX: Infinity,
          maxX: -Infinity,
          minY: Infinity,
          maxY: -Infinity,
          minZ: Infinity,
          maxZ: -Infinity,
        };
        compMap.set(r, comp);
      }
      comp.tris.push(t);
      const base = t * 3;
      for (let k = 0; k < 3; k += 1) {
        const vi = idx ? idx.getX(base + k) : base + k;
        const x = verts[vi * 3];
        const y = verts[vi * 3 + 1];
        const z = verts[vi * 3 + 2];
        if (x < comp.minX) comp.minX = x;
        if (x > comp.maxX) comp.maxX = x;
        if (y < comp.minY) comp.minY = y;
        if (y > comp.maxY) comp.maxY = y;
        if (z < comp.minZ) comp.minZ = z;
        if (z > comp.maxZ) comp.maxZ = z;
      }
    }

    for (const comp of compMap.values()) {
      allComponents.push(comp);
    }
  }

  let frontTire: MeshComponentInfo | null = null;
  let rearTire: MeshComponentInfo | null = null;

  for (let i = 0; i < allComponents.length; i += 1) {
    const c = allComponents[i];
    const dx = c.maxX - c.minX;
    const dy = c.maxY - c.minY;
    const dz = c.maxZ - c.minZ;
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    const aspect = dz > 1e-4 ? dy / dz : 0;

    if (
      c.minY < 0.06 &&
      dy >= 0.28 &&
      dy <= 0.62 &&
      dz >= 0.28 &&
      dz <= 0.65 &&
      dx < 0.24 &&
      Math.abs(cx) < 0.08 &&
      aspect >= 0.72 &&
      aspect <= 1.32
    ) {
      if (cz > 0.15) {
        if (!frontTire || c.tris.length > frontTire.tris.length) {
          frontTire = c;
        }
      } else if (cz < -0.15) {
        if (!rearTire || c.tris.length > rearTire.tris.length) {
          rearTire = c;
        }
      }
    }
  }

  if (!frontTire && !rearTire) {
    return { wheelPivots, createdGeometries };
  }

  interface AxleSpec {
    name: string;
    tire: MeshComponentInfo;
    hub: THREE.Vector3;
    tireDy: number;
    tireDz: number;
    zCircularScale: number;
    pivot: THREE.Group;
    trisByMesh: Map<number, number[]>;
  }

  const axles: AxleSpec[] = [];
  const makeAxle = (name: string, tire: MeshComponentInfo): AxleSpec => {
    const ty = (tire.minY + tire.maxY) * 0.5;
    const tz = (tire.minZ + tire.maxZ) * 0.5;
    const tireDy = tire.maxY - tire.minY;
    const tireDz = tire.maxZ - tire.minZ;
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(0, ty, tz);
    return {
      name,
      tire,
      hub: new THREE.Vector3(0, ty, tz),
      tireDy,
      tireDz,
      zCircularScale: tireDz > 1e-4 ? tireDy / tireDz : 1,
      pivot,
      trisByMesh: new Map<number, number[]>(),
    };
  };

  if (frontTire) axles.push(makeAxle('BikeWheelFrontPivot', frontTire));
  if (rearTire) axles.push(makeAxle('BikeWheelRearPivot', rearTire));

  const assignedComp = new Set<MeshComponentInfo>();
  const addCompToAxle = (axle: AxleSpec, comp: MeshComponentInfo) => {
    assignedComp.add(comp);
    let list = axle.trisByMesh.get(comp.meshIndex);
    if (!list) {
      list = [];
      axle.trisByMesh.set(comp.meshIndex, list);
    }
    for (let k = 0; k < comp.tris.length; k += 1) {
      list.push(comp.tris[k]);
    }
  };

  for (let a = 0; a < axles.length; a += 1) {
    addCompToAxle(axles[a], axles[a].tire);
  }

  // Gather all concentric rims, spokes, hub caps & brake discs (excluding fork/swingarm brackets)
  for (let i = 0; i < allComponents.length; i += 1) {
    const c = allComponents[i];
    if (assignedComp.has(c)) continue;
    const dx = c.maxX - c.minX;
    const dy = c.maxY - c.minY;
    const dz = c.maxZ - c.minZ;
    if (dy <= 0.03 || dz <= 0.03 || dx >= 0.18) continue;
    const aspect = dy / dz;
    if (aspect < 0.75 || aspect > 1.3) continue;

    const cx = (c.minX + c.maxX) * 0.5;
    if (Math.abs(cx) >= 0.065) continue;
    const cy = (c.minY + c.maxY) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;

    for (let a = 0; a < axles.length; a += 1) {
      const axle = axles[a];
      if (
        Math.hypot(cy - axle.hub.y, cz - axle.hub.z) < 0.025 &&
        dy <= axle.tireDy * 0.96 &&
        dz <= axle.tireDz * 0.96
      ) {
        addCompToAxle(axle, c);
        break;
      }
    }
  }

  // Scooter GLBs share a material between the cushion and fixed trim. Reuse the
  // connected-component pass in normalized metres and hinge only the cushion.
  const cushion = splitSeat && allComponents.find(c =>
    !assignedComp.has(c) && c.minY > 0.49 && c.maxY < 0.8 &&
    c.minZ < -0.50 && c.maxZ > -0.04 && c.maxZ < 0.09 &&
    c.maxX - c.minX > 0.21 && c.maxX - c.minX < 0.36
  );
  let seatPivot: THREE.Group | undefined;
  if (cushion) {
    const seat = makeAxle('BikeSeatHinge', cushion);
    seat.hub.set(0, cushion.minY, cushion.maxZ);
    seat.pivot.position.copy(seat.hub);
    seat.zCircularScale = 1;
    addCompToAxle(seat, cushion);
    axles.push(seat);
    seatPivot = seat.pivot;
  }

  // Split dynamic pieces and leave the rest of each source mesh in the static batch.
  const zeroCenter = new THREE.Vector3(0, 0, 0);
  const affectedMeshes = new Set<number>();
  for (let a = 0; a < axles.length; a += 1) {
    for (const mIdx of axles[a].trisByMesh.keys()) {
      affectedMeshes.add(mIdx);
    }
  }

  for (const mIdx of affectedMeshes) {
    const mesh = sourceMeshes[mIdx];
    const totalTris = meshTriCounts[mIdx];
    const isWheelTri = new Uint8Array(totalTris);

    for (let a = 0; a < axles.length; a += 1) {
      const axle = axles[a];
      const wheelTris = axle.trisByMesh.get(mIdx);
      if (!wheelTris || wheelTris.length === 0) continue;
      for (let k = 0; k < wheelTris.length; k += 1) {
        isWheelTri[wheelTris[k]] = 1;
      }
      const wGeo = extractTriangleSubsetToLocalGeometry(
        mesh.geometry,
        mesh.matrixWorld,
        wheelTris,
        axle.hub,
        axle.zCircularScale
      );
      createdGeometries.push(wGeo);
      const wMesh = new THREE.Mesh(wGeo, mesh.material);
      wMesh.name = `${axle.name}_Mesh_${mIdx}`;
      wMesh.castShadow = false;
      wMesh.receiveShadow = true;
      axle.pivot.add(wMesh);
    }

    const bodyTris: number[] = [];
    for (let t = 0; t < totalTris; t += 1) {
      if (isWheelTri[t] === 0) bodyTris.push(t);
    }
    if (bodyTris.length > 0) {
      const bodyGeo = extractTriangleSubsetToLocalGeometry(
        mesh.geometry,
        mesh.matrixWorld,
        bodyTris,
        zeroCenter,
        1
      );
      createdGeometries.push(bodyGeo);
      const bodyMesh = new THREE.Mesh(bodyGeo, mesh.material);
      bodyMesh.name = `${mesh.name || 'BikeBody'}_Split`;
      bodyMesh.castShadow = mesh.castShadow;
      bodyMesh.receiveShadow = mesh.receiveShadow;
      holder.add(bodyMesh);
    }

    mesh.parent?.remove(mesh);
  }

  for (let a = 0; a < axles.length; a += 1) {
    if (axles[a].pivot.children.length > 0) {
      holder.add(axles[a].pivot);
      if (axles[a].pivot !== seatPivot) wheelPivots.push(axles[a].pivot);
    }
  }

  return { wheelPivots, createdGeometries, seatPivot };
}
