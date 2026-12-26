import * as THREE from 'three';
import { sekeloaSurface } from './sekeloaJunctionLayout';

export interface ReferenceElevationSample {
  distanceKm: number;
  elevationM: number;
}

/**
 * Full 5.407 km Plot a Route reference profile ("Dipatiukur–Dago 5KM" loop).
 * Verified GIS alignment:
 *  - 0.99–2.61 km (753 m -> 785 m): Northbound climb along Jl. Dipatiukur to Simpang Dago (+32 m, max +5.6%)
 *  - 1.53–2.61 km (761 m -> 785 m): Gerbang UNPAD Dipatiukur -> Simpang Dago (1.08 km vs 1.071 km 1:1 game road)
 *  - 2.70–4.05 km (785 m -> 750 m): Southbound descent along Jl. Ir. H. Juanda (Simpang Dago -> Pasupati)
 *  - 4.14–4.68 km (751 m -> 764 m): Return climb back toward Dipatiukur
 */
export const DIPATIUKUR_REFERENCE_ELEVATION_SAMPLES: readonly ReferenceElevationSample[] = [
  { distanceKm: 0.0, elevationM: 768 },
  { distanceKm: 0.09, elevationM: 770 },
  { distanceKm: 0.18, elevationM: 767 },
  { distanceKm: 0.27, elevationM: 765 },
  { distanceKm: 0.36, elevationM: 763 },
  { distanceKm: 0.45, elevationM: 760 },
  { distanceKm: 0.54, elevationM: 758 },
  { distanceKm: 0.63, elevationM: 757 },
  { distanceKm: 0.72, elevationM: 759 },
  { distanceKm: 0.81, elevationM: 754 },
  { distanceKm: 0.9, elevationM: 753 },
  { distanceKm: 0.99, elevationM: 753 },
  { distanceKm: 1.08, elevationM: 754 },
  { distanceKm: 1.17, elevationM: 755 },
  { distanceKm: 1.26, elevationM: 757 },
  { distanceKm: 1.35, elevationM: 759 },
  { distanceKm: 1.44, elevationM: 760 },
  { distanceKm: 1.53, elevationM: 761 },
  { distanceKm: 1.62, elevationM: 762 },
  { distanceKm: 1.71, elevationM: 765 },
  { distanceKm: 1.8, elevationM: 767 },
  { distanceKm: 1.89, elevationM: 768 },
  { distanceKm: 1.98, elevationM: 770 },
  { distanceKm: 2.07, elevationM: 772 },
  { distanceKm: 2.16, elevationM: 775 },
  { distanceKm: 2.25, elevationM: 776 },
  { distanceKm: 2.34, elevationM: 777 },
  { distanceKm: 2.43, elevationM: 779 },
  { distanceKm: 2.52, elevationM: 781 },
  { distanceKm: 2.61, elevationM: 785 },
  { distanceKm: 2.7, elevationM: 785 },
  { distanceKm: 2.79, elevationM: 783 },
  { distanceKm: 2.88, elevationM: 780 },
  { distanceKm: 2.97, elevationM: 777 },
  { distanceKm: 3.06, elevationM: 775 },
  { distanceKm: 3.15, elevationM: 772 },
  { distanceKm: 3.24, elevationM: 770 },
  { distanceKm: 3.33, elevationM: 770 },
  { distanceKm: 3.42, elevationM: 767 },
  { distanceKm: 3.51, elevationM: 765 },
  { distanceKm: 3.6, elevationM: 764 },
  { distanceKm: 3.69, elevationM: 762 },
  { distanceKm: 3.78, elevationM: 759 },
  { distanceKm: 3.87, elevationM: 756 },
  { distanceKm: 3.96, elevationM: 753 },
  { distanceKm: 4.05, elevationM: 750 },
  { distanceKm: 4.14, elevationM: 751 },
  { distanceKm: 4.23, elevationM: 751 },
  { distanceKm: 4.32, elevationM: 753 },
  { distanceKm: 4.41, elevationM: 754 },
  { distanceKm: 4.5, elevationM: 756 },
  { distanceKm: 4.59, elevationM: 761 },
  { distanceKm: 4.68, elevationM: 764 },
  { distanceKm: 4.77, elevationM: 764 },
  { distanceKm: 4.86, elevationM: 764 },
  { distanceKm: 4.95, elevationM: 765 },
  { distanceKm: 5.04, elevationM: 768 },
  { distanceKm: 5.13, elevationM: 769 },
  { distanceKm: 5.22, elevationM: 769 },
  { distanceKm: 5.31, elevationM: 770 },
  { distanceKm: 5.4, elevationM: 769 },
];

/** Base real-world elevation (meters ASL) corresponding to deltaY = 0.0m (UNIKOM–Kampus Dago flat core). */
export const BANDUNG_BASE_ELEVATION_ASL_M = 775.0;

/**
 * Calibrated world-Z elevation knots (sorted ascending in game Z: South -> North) derived directly
 * from the Plot a Route Dipatiukur–Simpang Dago profile:
 *  - South of DU_BETUAH_S (z = -282): smooth real-world climb from Flyover Pasupati (753 m)
 *    through Gerbang UNPAD (761 m), DU_MID_CURVE (767 m), Sekeloa (768.5 m), ITHB/Multatuli (772.5 m)
 *    up to Warmindo Betuah / UNIKOM (775 m, deltaY = 0).
 *  - Hand-crafted interior core (z = -282 .. +86): flat 775.0 m (deltaY = 0) so Lab Room,
 *    UNIKOM Smart Basement ramps, Kost NSP L1-L3, and Betuah stay 100% intact.
 *  - North of DU_KAMPUS_N (z = +86): authentic final +4.5%..+5.2% uphill climb through
 *    Almaz / DayTrans / Circle K / Lintas Shuttle up to Simpang Dago (779.6 m, deltaY = +4.6 m).
 */
interface ElevationKnot {
  z: number;
  deltaY: number;
  slope: number; // d(deltaY)/dz
}

const RAW_KNOTS: ReadonlyArray<{ z: number; deltaY: number }> = [
  { z: -1320.0, deltaY: -22.8 }, // South boundary past Simpang DU Selatan
  { z: -1240.8, deltaY: -22.0 }, // SIMPANG_DU_SEL / Flyover Pasupati (753.0 m ASL)
  { z: -936.4, deltaY: -15.8 },  // DU_UNPAD_SE (759.2 m ASL)
  { z: -874.6, deltaY: -14.0 },  // Gerbang UNPAD Dipatiukur (761.0 m ASL, ref 1.53 km)
  { z: -812.7, deltaY: -12.5 },  // DU_UNPAD_NE (762.5 m ASL, ref 1.62 km)
  { z: -607.8, deltaY: -8.0 },   // DU_MID_CURVE (767.0 m ASL, ref 1.80 km)
  { z: -524.7, deltaY: -6.5 },   // DU_SEKELOA (768.5 m ASL, ref 1.89 km)
  { z: -404.3, deltaY: -3.4 },   // DU_MULTATULI_JUNCTION (771.6 m ASL, ref 2.02 km)
  { z: -375.7, deltaY: -2.5 },   // DU_MULTATULI / ITHB (772.5 m ASL, ref 2.07 km)
  { z: -282.0, deltaY: 0.0 },    // DU_BETUAH_S portal (775.0 m ASL, tangent 0)
  { z: 88.0, deltaY: 0.0 },      // DU_KAMPUS_N + KAMPUS_DAGO_FRONT_SHIFT_Z portal (775.0 m ASL, tangent 0)
  { z: 104.0, deltaY: 0.62 },    // DU_CURVE_N1 (775.62 m ASL, peak Hermite <= 5.1%)
  { z: 119.0, deltaY: 1.32 },    // DU_CURVE_N2 (776.32 m ASL, +4.7% dY/dz)
  { z: 126.0, deltaY: 1.65 },    // SIMPANG_DAGO (776.65 m ASL, strictly <= 5.6%)
  { z: 166.0, deltaY: 3.45 },    // JUANDA_NORTH_END (778.45 m ASL, +4.3% dY/dz)
  { z: 220.0, deltaY: 5.4 },     // North map outer margin (780.40 m ASL)
];

// Fritsch-Carlson monotone cubic Hermite tangents (C¹ smooth, zero overshoot, zero artificial bumps)
const ELEVATION_KNOTS: readonly ElevationKnot[] = (() => {
  const n = RAW_KNOTS.length;
  const secants: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    secants.push((RAW_KNOTS[i + 1].deltaY - RAW_KNOTS[i].deltaY) / (RAW_KNOTS[i + 1].z - RAW_KNOTS[i].z));
  }
  const m = new Array<number>(n).fill(0);
  m[0] = secants[0];
  m[n - 1] = secants[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    if (secants[i - 1] * secants[i] <= 0) {
      m[i] = 0;
    } else {
      m[i] = (secants[i - 1] + secants[i]) * 0.5;
    }
  }
  for (let i = 0; i < n - 1; i += 1) {
    if (Math.abs(secants[i]) < 1e-9) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / secants[i];
      const b = m[i + 1] / secants[i];
      const r = Math.hypot(a, b);
      if (r > 3.0) {
        const t = 3.0 / r;
        m[i] = t * a * secants[i];
        m[i + 1] = t * b * secants[i];
      }
    }
  }
  return RAW_KNOTS.map((k, idx) => ({ z: k.z, deltaY: k.deltaY, slope: m[idx] }));
})();

/**
 * Returns the continuous, C¹-smooth real-world elevation offset (meters) relative to
 * `COURTYARD_UPPER_Y` (1.18 m) at any game world `(x, z)` coordinate.
 * Strictly `0.0` across the entire hand-crafted Lab / UNIKOM / Betuah core (`z ∈ [-282, +86]`).
 */
export function getBandungElevationDeltaY(x: number, z: number): number {
  return sekeloaSurface(longitudinalGrade, x, z, longitudinalGrade(z));
}

function longitudinalGrade(z: number): number {
  if (z >= -282.0 && z <= 88.0) return 0.0;
  const first = ELEVATION_KNOTS[0];
  const last = ELEVATION_KNOTS[ELEVATION_KNOTS.length - 1];
  if (z <= first.z) return first.deltaY;
  if (z >= last.z) return last.deltaY;

  // Binary search enclosing interval
  let lo = 0;
  let hi = ELEVATION_KNOTS.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ELEVATION_KNOTS[mid].z <= z) lo = mid;
    else hi = mid;
  }
  const k0 = ELEVATION_KNOTS[lo];
  const k1 = ELEVATION_KNOTS[hi];
  const h = k1.z - k0.z;
  const t = (z - k0.z) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return h00 * k0.deltaY + h10 * h * k0.slope + h01 * k1.deltaY + h11 * h * k1.slope;
}

/** Returns real-world elevation in meters above sea level (m ASL) at game world `(x, z)`. */
export function getBandungElevationAsl(x: number, z: number): number {
  return BANDUNG_BASE_ELEVATION_ASL_M + getBandungElevationDeltaY(x, z);
}

/** Computes road gradient (%) = (ΔY / ΔD) * 100 along a unit horizontal direction `(dirX, dirZ)`. */
export function getBandungRoadGradientPct(
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  stepM = 2.0
): number {
  const len = Math.hypot(dirX, dirZ) || 1;
  const ux = dirX / len;
  const uz = dirZ / len;
  const y0 = getBandungElevationDeltaY(x - ux * stepM * 0.5, z - uz * stepM * 0.5);
  const y1 = getBandungElevationDeltaY(x + ux * stepM * 0.5, z + uz * stepM * 0.5);
  return ((y1 - y0) / stepM) * 100;
}

/** Conform static geometry to the terrain and seat parked vehicle roots as rigid objects. */
export function applyBandungElevationToObject(
  root: THREE.Object3D,
  parkedVehicles?: ReadonlySet<THREE.Object3D>
): THREE.BufferGeometry[] {
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const invMat = new THREE.Matrix4();
  const instMat = new THREE.Matrix4();
  const instPos = new THREE.Vector3();
  const instQuat = new THREE.Quaternion();
  const instScale = new THREE.Vector3();
  const sharedGeometries = new Set<THREE.BufferGeometry>();
  const seenGeometries = new Set<THREE.BufferGeometry>();
  const clonedGeometries: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const surfaceNormal = new THREE.Vector3();
  const gradeRotation = new THREE.Quaternion();
  const worldRotation = new THREE.Quaternion();
  const parentRotation = new THREE.Quaternion();

  const visit = (obj: THREE.Object3D, apply: (node: THREE.Object3D) => void) => {
    apply(obj);
    if (parkedVehicles?.has(obj)) return;
    for (const child of obj.children) visit(child, apply);
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (seenGeometries.has(mesh.geometry)) sharedGeometries.add(mesh.geometry);
    seenGeometries.add(mesh.geometry);
  });

  visit(root, (obj) => {
    if (parkedVehicles?.has(obj)) {
      obj.getWorldPosition(v);
      const { x, z } = v;
      const slopeX = getBandungRoadGradientPct(x, z, 1, 0) / 100;
      const slopeZ = getBandungRoadGradientPct(x, z, 0, 1) / 100;
      v.y += getBandungElevationDeltaY(x, z);
      obj.getWorldQuaternion(worldRotation);
      surfaceNormal.set(-slopeX, 1, -slopeZ).normalize();
      gradeRotation.setFromUnitVectors(up, surfaceNormal).multiply(worldRotation);
      if (obj.parent) {
        obj.parent.worldToLocal(v);
        obj.parent.getWorldQuaternion(parentRotation).invert();
        gradeRotation.premultiply(parentRotation);
      }
      obj.position.copy(v);
      obj.quaternion.copy(gradeRotation);
      obj.updateMatrix();
      return;
    }

    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      const inst = obj as THREE.InstancedMesh;
      const worldMat = inst.matrixWorld;
      invMat.copy(worldMat).invert();
      for (let i = 0; i < inst.count; i += 1) {
        inst.getMatrixAt(i, instMat);
        instMat.decompose(instPos, instQuat, instScale);
        v.copy(instPos).applyMatrix4(worldMat);
        const dy = getBandungElevationDeltaY(v.x, v.z);
        if (Math.abs(dy) > 1e-5) {
          v.y += dy;
          v.applyMatrix4(invMat);
          instMat.compose(v, instQuat, instScale);
          inst.setMatrixAt(i, instMat);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      return;
    }

    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const geo = mesh.geometry;
    if (!geo) return;
    const pos = geo.getAttribute('position');
    if (!pos) return;

    // Clone from the untouched source when a geometry is reused at other elevations.
    let targetGeo = geo;
    let targetPos = pos;
    const worldMat = mesh.matrixWorld;
    invMat.copy(worldMat).invert();
    let changed = false;

    for (let i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i).applyMatrix4(worldMat);
      const dy = getBandungElevationDeltaY(v.x, v.z);
      if (Math.abs(dy) > 1e-5) {
        if (!changed && sharedGeometries.has(geo)) {
          targetGeo = geo.clone();
          targetPos = targetGeo.getAttribute('position');
          mesh.geometry = targetGeo;
          clonedGeometries.push(targetGeo);
        }
        v.y += dy;
        v.applyMatrix4(invMat);
        targetPos.setXYZ(i, v.x, v.y, v.z);
        changed = true;
      }
    }

    if (changed) {
      targetPos.needsUpdate = true;
      targetGeo.computeBoundingBox();
      targetGeo.computeBoundingSphere();
    }
  });
  return clonedGeometries;
}
