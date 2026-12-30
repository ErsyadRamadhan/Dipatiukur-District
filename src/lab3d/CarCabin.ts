import * as THREE from 'three';
import { getCarMetrics } from './DrivableCarController';
import type { DrivableCarVisualHandle, OpenSourceCarVariant } from './OpenSourceCarLoader';
import { buildCarInterior } from './CarInterior';
import { createCarDashboard } from './CarDashboard';
import type { CarDamageState } from './CarDamageSystem';

interface CabinCar {
  variant: OpenSourceCarVariant;
  bodyHex: number;
  targetLength?: number;
  visual: Pick<DrivableCarVisualHandle, 'root' | 'getDamageState' | 'getRecordedImpacts'>;
}

// One reusable right-hand-drive cabin. Coordinates are relative to eye height.
export function createCarCabin() {
  const root = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false });
  const interior = new THREE.Mesh(new THREE.BufferGeometry(), material);
  interior.name = 'CarInterior';
  const dashboard = createCarDashboard();
  root.add(interior, dashboard.mesh);
  const point = new THREE.Vector3();
  let original: ArrayLike<number>;
  let previousVariant: OpenSourceCarVariant | undefined;
  let previousPaint: number | undefined;
  let previousDamage: CarDamageState | undefined;
  let lastCarId: number | undefined;

  function syncInterior({ variant, bodyHex, visual }: CabinCar) {
    const damage = visual.getDamageState();
    if (variant !== previousVariant || previousPaint !== bodyHex) {
      interior.geometry.dispose();
      interior.geometry = buildCarInterior(variant, bodyHex);
      original = interior.geometry.attributes.position.array.slice();
      previousVariant = variant;
      previousPaint = bodyHex;
    } else if (damage === previousDamage) return;
    previousDamage = damage;
    const zones = damage.zoneDamage;
    const front = THREE.MathUtils.smoothstep(zones.FRONT, .12, .85);
    const rear = zones.REAR;
    let weightedFrontOffset = 0, frontWeight = 0;
    for (const impact of visual.getRecordedImpacts()) {
      if (impact.zone !== 'FRONT') continue;
      weightedFrontOffset += impact.localOffsetX * impact.dentStrength;
      frontWeight += impact.dentStrength;
    }
    const bias = frontWeight > 0 ? THREE.MathUtils.clamp(weightedFrontOffset / frontWeight, -1, 1) : 0;

    function deform(x: number, y: number, z: number, out: THREE.Vector3) {
      const side = x < 0 ? zones.LEFT : zones.RIGHT;
      const sideInset = Math.max(0, Math.abs(x) - .38) * side * .52;
      const frontWeightAtPoint = THREE.MathUtils.smoothstep(-z, .14, .68);
      const across = THREE.MathUtils.clamp(x / .9, -1, 1);
      const crush = front * frontWeightAtPoint;
      const dashPush = crush * (.255 + .115 * bias * across);
      const dashLift = crush * (.095 + .12 * bias * across);
      const trunk = Math.max(0, z - 1.25) * rear;
      return out.set(
        x - Math.sign(x) * sideInset - crush * bias * .045,
        y + dashLift - sideInset * .22,
        z + dashPush - trunk * .47,
      );
    }

    const points = interior.geometry.attributes.position;
    for (let i = 0; i < points.count; i++) {
      deform(original[i*3], original[i*3+1], original[i*3+2], point);
      points.setXYZ(i, point.x, point.y, point.z);
    }
    points.needsUpdate = true;
    interior.geometry.computeBoundingSphere();
    dashboard.fit(variant, deform);
  }

  return {
    root,
    update(camera: THREE.Camera, car: CabinCar, pitch: number, roll: number, steer: number, dt: number) {
      const spec = getCarMetrics(car.variant);
      const body = car.visual.root;
      syncInterior(car);
      dashboard.steer(steer, dt, lastCarId !== body.id || !root.visible);
      lastCarId = body.id;
      root.visible = true;
      root.rotation.set(pitch, body.rotation.y, roll, 'YXZ');
      root.position.set(0, spec.hoodEyeHeight, 0).applyQuaternion(root.quaternion).add(body.position);
      root.scale.set(spec.halfWidth / .9, 1, (car.targetLength ?? spec.halfLength*2) / 4.36);
      root.localToWorld(camera.position.set(.365, 0, 0));
    },
    dispose() {
      root.removeFromParent();
      dashboard.dispose();
      interior.geometry.dispose();
      material.dispose();
    },
  };
}
