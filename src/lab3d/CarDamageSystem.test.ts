import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { describe, expect, it } from 'vitest';
import {
  CAR_BODY_LENGTH_FIT,
  CAR_BODY_WIDTH_FIT,
  MAX_FRONT_HITBOX_INSET,
  MAX_REAR_HITBOX_INSET,
  MAX_SIDE_HITBOX_INSET,
  applyBrokenLampDetachment,
  applyCarWheelDamageVisuals,
  applyHoodOpenDeformation,
  classifyWorldImpactZone,
  computeCarHandlingImpairment,
  computeClosestPointOnCarObb,
  computeDeformedCarObb,
  createInitialCarDamageState,
  deformCarBodyGeometry,
  evaluateCarImpact,
  getNewlyBrokenLampCorners,
  repairCarBodyGeometry,
} from './CarDamageSystem';
import {
  MOTORCYCLE_OBB_HALF_LENGTH,
  MOTORCYCLE_OBB_HALF_WIDTH,
} from './DrivableMotorcycleController';
import { batchStaticMeshes } from './scenePerfUtils';
import {
  CAR_VARIANT_PROFILES,
  createDrivableCarVisual,
  createOpenSourceCarManager,
  damageWorldCarAtPoint,
  findNearestWorldCrashableCar,
  getWorldCrashableCars,
  repairWorldCarById,
  resolveCarObbAgainstWorldParkedCars,
  updateWorldCrashedCars,
  type OpenSourceCarVariant,
} from './OpenSourceCarLoader';
import { buildDagoToUnikomStreetCorridor } from './DagoToUnikomStreetBuilder';
import { buildCourtyardLivingWorld } from './CourtyardLivingWorld';
import {
  evaluateCarWallCrash,
  resolveCarObbVsObb,
  shouldAllowCarCrashCooldown,
} from './DrivableCarController';

describe('CarDamageSystem', () => {
  it('ignores gentle low-speed bumps below 3.0 m/s', () => {
    const state = createInitialCarDamageState();
    const res = evaluateCarImpact(state, 2.2, 'FRONT', 0);
    expect(res.applied).toBe(false);
    expect(res.dentStrength).toBe(0);
    expect(res.integrityDelta).toBe(0);
    expect(state.integrity).toBe(100);
    expect(state.windshieldCracked).toBe(false);
  });

  it('scales integrity loss, breaks lamps, cracks windshield, and activates hood smoke on heavy frontal crashes', () => {
    let state = createInitialCarDamageState();

    // First heavy frontal hit on left side (-X in outer car space)
    const midHit = evaluateCarImpact(createInitialCarDamageState(), 8.5, 'FRONT', 0);
    expect(midHit.applied).toBe(true);
    expect(midHit.cabinDamage).toBe(0);

    const hit1 = evaluateCarImpact(state, 12.5, 'FRONT', -0.45);
    state = hit1.nextState;
    expect(hit1.applied).toBe(true);
    expect(hit1.dentStrength).toBeGreaterThan(0.5);
    expect(hit1.integrityDelta).toBeGreaterThan(0);
    expect(hit1.cabinDamage).toBeGreaterThanOrEqual(1);
    expect(hit1.cabinDamage).toBeLessThanOrEqual(4);
    expect(state.frontLeftLampBroken).toBe(true);
    expect(state.integrity).toBeLessThan(100);

    const moderateHit = evaluateCarImpact(createInitialCarDamageState(), 10.8, 'FRONT', 0);
    expect(moderateHit.applied).toBe(true);
    expect(moderateHit.cabinDamage).toBe(0);

    const extremeHit = evaluateCarImpact(createInitialCarDamageState(), 25.0, 'FRONT', 0);
    expect(extremeHit.cabinDamage).toBeLessThanOrEqual(4);

    // Repeated heavy frontal hits on right/center should break right lamp, crack windshield, and trigger hood smoke
    state = evaluateCarImpact(state, 12.5, 'FRONT', 0.45).nextState;
    state = evaluateCarImpact(state, 12.0, 'FRONT', 0).nextState;
    expect(state.frontRightLampBroken).toBe(true);
    expect(state.windshieldCracked).toBe(true);
    expect(state.hoodSmokeIntensity).toBeGreaterThan(0);
    expect(state.integrity).toBeGreaterThanOrEqual(0);
  });

  it('classifies world impact zones relative to car facing direction (-Z forward)', () => {
    // Car at origin facing -Z (yaw = 0)
    expect(classifyWorldImpactZone(0, 0, 0, 0, -4).zone).toBe('FRONT');
    expect(classifyWorldImpactZone(0, 0, 0, 0, 4).zone).toBe('REAR');
    // For yaw = 0, forward is (0, -1), right is (+1, 0), left is (-1, 0)
    expect(classifyWorldImpactZone(0, 0, 0, 3, 0).zone).toBe('RIGHT');
    expect(classifyWorldImpactZone(0, 0, 0, -3, 0).zone).toBe('LEFT');
  });

  it('deforms outer lower bumper & body vertices cohesively, keeps central cabin floorpan intact, avoids NaN, and repairs cleanly', () => {
    const geo = new THREE.BoxGeometry(1.8, 1.3, 4.2, 6, 4, 10);
    geo.translate(0, 0.75, 0); // y spans [0.10, 1.40]
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const snapshotBefore = new Float32Array(pos.array as Float32Array);

    // Apply multiple strong frontal impacts to verify clamping & stability
    for (let i = 0; i < 6; i += 1) {
      deformCarBodyGeometry([geo], 'FRONT', 0.1, 1.0, 2.1, 0.9);
    }

    expect(geo.userData.carOrigPositions).toBeInstanceOf(Float32Array);

    let movedCount = 0;
    let lowerFrontMoved = 0;
    let maxLowerFrontDisp = 0;
    let maxDisp = 0;
    for (let i = 0; i < pos.count; i += 1) {
      const ox = snapshotBefore[i * 3];
      const oy = snapshotBefore[i * 3 + 1];
      const oz = snapshotBefore[i * 3 + 2];
      const nx = pos.getX(i);
      const ny = pos.getY(i);
      const nz = pos.getZ(i);

      expect(Number.isFinite(nx)).toBe(true);
      expect(Number.isFinite(ny)).toBe(true);
      expect(Number.isFinite(nz)).toBe(true);
      expect(ny).toBeGreaterThanOrEqual(Math.min(oy, 0.07) - 1e-4);

      const disp = Math.hypot(nx - ox, ny - oy, nz - oz);
      if (disp > 1e-4) movedCount += 1;
      if (disp > maxDisp) maxDisp = disp;

      // Outer lower front bumper/chin apron (y < 0.24, front overhang) MUST crumple inward cohesively
      if (oy < 0.24 && oz > 2.1 * 0.55) {
        if (disp > 0.05) lowerFrontMoved += 1;
        if (disp > maxLowerFrontDisp) maxLowerFrontDisp = disp;
      }

      // Central passenger safety-cell floorpan under seats must remain untouched
      if (oy < 0.24 && Math.abs(oz) < 2.1 * 0.35 && Math.abs(ox) < 0.9 * 0.5) {
        expect(disp).toBeLessThan(1e-6);
      }
    }

    expect(movedCount).toBeGreaterThan(0);
    expect(lowerFrontMoved).toBeGreaterThan(0);
    expect(maxLowerFrontDisp).toBeGreaterThan(0.15);
    expect(maxDisp).toBeLessThanOrEqual(0.42 + 1e-4);

    // Repair must restore every single vertex to exact original coordinates
    repairCarBodyGeometry([geo]);
    for (let i = 0; i < pos.count; i += 1) {
      expect(pos.getX(i)).toBeCloseTo(snapshotBefore[i * 3], 6);
      expect(pos.getY(i)).toBeCloseTo(snapshotBefore[i * 3 + 1], 6);
      expect(pos.getZ(i)).toBeCloseTo(snapshotBefore[i * 3 + 2], 6);
    }

    geo.dispose();
  });

  it('compresses and shifts engine bay & radiator backward on heavy frontal crashes and resets cleanly on repair', () => {
    const car = createDrivableCarVisual('SEDAN', 0xdc2626);
    const fxGroup = car.root.getObjectByName('CarCrashEffectsGroup')!;
    const engineBay = fxGroup.getObjectByName('CarEngineBayGroup')!;
    const bayFloor = engineBay.getObjectByName('CarEngineBayFloor') as THREE.Mesh;
    const engineBlock = engineBay.getObjectByName('CarEngineBlock') as THREE.Mesh;
    const intakeRail = engineBay.getObjectByName('CarEngineIntakeRail') as THREE.Mesh;
    const radiator = engineBay.getObjectByName('CarEngineRadiator') as THREE.Mesh;

    expect(bayFloor).toBeDefined();
    expect(engineBlock).toBeDefined();
    expect(intakeRail).toBeDefined();
    expect(radiator).toBeDefined();

    // Heavy frontal impacts: drivable car faces -Z (forwardSign = -1), so pushing backward moves toward +Z
    car.applyCrashImpact('FRONT', 0.25, 13.5);
    car.applyCrashImpact('FRONT', 0.25, 13.5);
    expect(engineBay.visible).toBe(true);
    const crashedRadZ = radiator.position.z;
    const crashedBlockZ = engineBlock.position.z;
    const crashedBlockY = engineBlock.position.y;
    const crashedBayScaleZ = bayFloor.scale.z;
    expect(Math.abs(engineBlock.rotation.x)).toBeGreaterThan(0.08);
    expect(Math.abs(radiator.rotation.x)).toBeGreaterThan(0.18);

    // Repair must restore engine bay cleanly to calibrated pristine factory pose
    car.repair();
    expect(engineBay.visible).toBe(false);
    expect(crashedRadZ).toBeGreaterThan(radiator.position.z + 0.28);
    expect(crashedBlockZ).toBeGreaterThan(engineBlock.position.z + 0.14);
    expect(crashedBlockY).toBeLessThan(engineBlock.position.y - 0.04);
    expect(crashedBayScaleZ).toBeLessThan(bayFloor.scale.z * 0.72);
    expect(engineBlock.rotation.x).toBeCloseTo(0, 5);
    expect(radiator.rotation.x).toBeCloseTo(0, 5);

    car.dispose();
  });

  it('bends, shifts, tilts, and wobbles damaged wheels with directional steering pull and restores alignment on repair', () => {
    // 1. Directional wheel damage & handling impairment math
    let leftWreck = createInitialCarDamageState();
    leftWreck = evaluateCarImpact(leftWreck, 12.5, 'FRONT', -0.7).nextState;
    leftWreck = evaluateCarImpact(leftWreck, 12.5, 'LEFT', 0.6).nextState;
    expect(leftWreck.wheelDamage.FL).toBeGreaterThan(0.5);
    expect(leftWreck.wheelDamage.FL).toBeGreaterThan(leftWreck.wheelDamage.FR);

    const leftImp = computeCarHandlingImpairment(leftWreck);
    expect(leftImp.steerPull).toBeGreaterThan(0.08); // pulls left (+yaw)
    expect(leftImp.wheelWobble).toBeGreaterThan(0.4);
    expect(leftImp.topSpeedScale).toBeLessThan(0.95);
    expect(leftImp.staticRollZ).toBeGreaterThan(0.01); // leans left side down

    let rightWreck = createInitialCarDamageState();
    rightWreck = evaluateCarImpact(rightWreck, 12.5, 'RIGHT', 0.6).nextState;
    const rightImp = computeCarHandlingImpairment(rightWreck);
    expect(rightImp.steerPull).toBeLessThan(-0.05); // pulls right (-yaw)
    expect(rightImp.staticRollZ).toBeLessThan(-0.005);

    // Gentle low-speed tap (< 4.2 m/s) must NOT bend wheel alignment
    const gentleTap = evaluateCarImpact(createInitialCarDamageState(), 3.2, 'FRONT', -0.5).nextState;
    expect(gentleTap.wheelDamage.FL).toBe(0);
    expect(gentleTap.wheelDamage.FR).toBe(0);

    // 2. Visual 3D wheel shift, camber tilt, toe skew, rolling wobble, and repair reset on drivable car
    const car = createDrivableCarVisual('SEDAN', 0xdc2626);
    const suspension = car.root.children[0];
    const carRoot = suspension.children[0];
    const fallbackGroup = carRoot.children[0];
    const frontLeftSteerPivot = fallbackGroup.children.find(
      (c) => c instanceof THREE.Group && c.position.z > 0 && c.position.x > 0
    ) as THREE.Group;
    expect(frontLeftSteerPivot).toBeDefined();
    const origPos = frontLeftSteerPivot.position.clone();

    car.applyCrashImpact('FRONT', -0.75, 13.0);
    car.applyCrashImpact('LEFT', 0.7, 12.0);
    car.setSteerAngle(0);

    // Axle shifted inward (-X) & backward (-Z in +Z-front holder), with visible camber & toe
    expect(frontLeftSteerPivot.position.x).toBeLessThan(origPos.x - 0.03);
    expect(frontLeftSteerPivot.position.z).toBeLessThan(origPos.z - 0.04);
    expect(Math.abs(frontLeftSteerPivot.rotation.z)).toBeGreaterThan(0.1);
    expect(Math.abs(frontLeftSteerPivot.rotation.y)).toBeGreaterThan(0.08);

    // Spinning the damaged wheel produces bent-rim wobble variation
    const zBeforeSpin = frontLeftSteerPivot.rotation.z;
    car.spinWheels(Math.PI * 0.5);
    const zAfterQuarterTurn = frontLeftSteerPivot.rotation.z;
    expect(Math.abs(zAfterQuarterTurn - zBeforeSpin)).toBeGreaterThan(0.02);

    // Repair restores exact factory wheel position & zero camber/toe
    car.repair();
    car.setSteerAngle(0);
    expect(frontLeftSteerPivot.position.x).toBeCloseTo(origPos.x, 5);
    expect(frontLeftSteerPivot.position.y).toBeCloseTo(origPos.y, 5);
    expect(frontLeftSteerPivot.position.z).toBeCloseTo(origPos.z, 5);
    expect(frontLeftSteerPivot.rotation.z).toBeCloseTo(0, 5);
    expect(frontLeftSteerPivot.rotation.y).toBeCloseTo(0, 5);

    // Direct helper safety check on empty pivot array
    expect(() => applyCarWheelDamageVisuals([], [], createInitialCarDamageState(), 0)).not.toThrow();

    car.dispose();
  });

  it('supports applyCrashImpact, updateEffects, getDamageState, and repair on createDrivableCarVisual', () => {
    const car = createDrivableCarVisual('SEDAN', 0x2563eb);

    expect(car.getDamageState().integrity).toBe(100);
    const eval1 = car.applyCrashImpact('FRONT', 0.3, 10.5);
    expect(eval1.applied).toBe(true);
    expect(car.getDamageState().integrity).toBeLessThan(100);

    // Step effects safely without throwing in JSDOM/headless environment
    expect(() => {
      for (let i = 0; i < 10; i += 1) {
        car.updateEffects(0.033, 6.0);
      }
    }).not.toThrow();

    car.repair();
    expect(car.getDamageState().integrity).toBe(100);
    expect(car.getDamageState().windshieldCracked).toBe(false);
    expect(car.getDamageState().hoodSmokeIntensity).toBe(0);

    // Verify zero detached floating lamp meshes directly on suspensionGroup (only carRoot + CarCrashEffectsGroup)
    const suspensionGroup = car.root.children[0];
    expect(suspensionGroup).toBeDefined();
    const directMeshes = suspensionGroup.children.filter((c) => c instanceof THREE.Mesh);
    expect(directMeshes.length).toBe(0);

    // Verify hood smoke uses lightweight soft THREE.Sprite puffs (zero blocky dodecahedrons)
    const fxGroup = suspensionGroup.getObjectByName('CarCrashEffectsGroup');
    expect(fxGroup).toBeDefined();
    const smokeSprites = fxGroup!.children.filter((c) => c instanceof THREE.Sprite);
    expect(smokeSprites.length).toBe(12);

    // Engine bay starts hidden when repaired, reveals on heavy frontal crash with popped hood
    const engineBay = fxGroup!.getObjectByName('CarEngineBayGroup');
    expect(engineBay).toBeDefined();
    expect(engineBay!.visible).toBe(false);

    car.applyCrashImpact('FRONT', 0, 11.5);
    expect(car.getDamageState().hoodOpenRatio).toBeGreaterThan(0.5);
    expect(engineBay!.visible).toBe(true);
    for (let i = 0; i < 8; i += 1) {
      car.updateEffects(0.033, 8.0);
    }

    car.repair();
    expect(car.getDamageState().hoodOpenRatio).toBe(0);
    expect(engineBay!.visible).toBe(false);

    car.dispose();
  });

  it('pops hood upward around windshield hinge without lifting lower body, front bumper, or sides', () => {
    const geo = new THREE.BoxGeometry(1.8, 1.0, 4.2, 6, 4, 10);
    geo.translate(0, 0.55, 0); // y spans [0.05, 1.05], top hood face at y=1.05
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
    const before = new Float32Array(pos.array as Float32Array);
    const beforeNormY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i += 1) beforeNormY[i] = norm.getY(i);

    const moved = applyHoodOpenDeformation([geo], 0.45, 2.1, 0.9);
    expect(moved).toBeGreaterThan(0);

    let maxLiftY = 0;
    for (let i = 0; i < pos.count; i += 1) {
      expect(Number.isFinite(pos.getX(i))).toBe(true);
      expect(Number.isFinite(pos.getY(i))).toBe(true);
      expect(Number.isFinite(pos.getZ(i))).toBe(true);
      const lift = pos.getY(i) - before[i * 3 + 1];
      if (lift > maxLiftY) maxLiftY = lift;
      // Lower body, bottom floor, vertical front nose, and side fenders MUST stay 100% stationary
      if (before[i * 3 + 1] < 0.95 || beforeNormY[i] < 0.5) {
        expect(Math.abs(lift)).toBe(0);
      }
    }
    expect(maxLiftY).toBeGreaterThan(0.15);

    repairCarBodyGeometry([geo]);
    for (let i = 0; i < pos.count; i += 1) {
      expect(pos.getY(i)).toBeCloseTo(before[i * 3 + 1], 5);
    }
    geo.dispose();
  });

  it('on non-indexed GLB-style paint + grille meshes, lifts ONLY top hood triangles while lower body & grille stay grounded', () => {
    // Non-indexed paint mesh with:
    // 1) Top hood quad at y = 1.08 (z = 0.8..1.7, x = -0.4..0.4, upward normal +Y)
    // 2) Lower bumper shelf right underneath at y = 0.72 (upward normal +Y, MUST NOT LIFT)
    // 3) Underbody chassis floor at y = 0.30 (upward normal +Y, MUST NOT LIFT)
    // 4) Vertical front nose/grille face at z = 2.0 (forward normal +Z, MUST NOT LIFT)
    const paintVerts = new Float32Array([
      // Tri 0 & 1: top hood skin (CCW looking from +Y -> normal = (0, +1, 0))
      -0.4, 1.08, 0.8,   -0.4, 1.08, 1.7,   0.4, 1.08, 1.7,
      -0.4, 1.08, 0.8,    0.4, 1.08, 1.7,   0.4, 1.08, 0.8,
      // Tri 2 & 3: lower panel underneath hood at y = 0.72
      -0.4, 0.72, 0.8,   -0.4, 0.72, 1.7,   0.4, 0.72, 1.7,
      -0.4, 0.72, 0.8,    0.4, 0.72, 1.7,   0.4, 0.72, 0.8,
      // Tri 4 & 5: underbody floor at y = 0.30
      -0.5, 0.30, 0.7,   -0.5, 0.30, 1.8,   0.5, 0.30, 1.8,
      -0.5, 0.30, 0.7,    0.5, 0.30, 1.8,   0.5, 0.30, 0.7,
      // Tri 6 & 7: vertical front fascia at z = 2.0 (normal = (0, 0, +1))
      -0.5, 0.45, 2.0,    0.5, 0.45, 2.0,   0.5, 1.02, 2.0,
      -0.5, 0.45, 2.0,    0.5, 1.02, 2.0,  -0.5, 1.02, 2.0,
    ]);
    const paintGeo = new THREE.BufferGeometry();
    paintGeo.setAttribute('position', new THREE.BufferAttribute(paintVerts, 3));
    paintGeo.userData.carHoodEligible = true;
    const paintBefore = new Float32Array(paintVerts);

    // Separate non-paint grille geometry (carHoodEligible = false) sitting right at hood height
    const grilleVerts = new Float32Array([
      -0.4, 1.05, 0.9,   -0.4, 1.05, 1.6,   0.4, 1.05, 1.6,
    ]);
    const grilleGeo = new THREE.BufferGeometry();
    grilleGeo.setAttribute('position', new THREE.BufferAttribute(grilleVerts, 3));
    grilleGeo.userData.carHoodEligible = false;
    const grilleBefore = new Float32Array(grilleVerts);

    const moved = applyHoodOpenDeformation([paintGeo, grilleGeo], 0.45, 2.1, 0.9);
    // The 3 front hood vertices at z = 1.7 lift upward while the 3 rear hinge vertices at z = 0.8 stay pinned (0mm gap)
    expect(moved).toBe(3);

    const pPos = paintGeo.getAttribute('position') as THREE.BufferAttribute;
    let hoodLift = 0;
    for (let i = 0; i < 6; i += 1) {
      if (paintBefore[i * 3 + 2] <= 0.82) {
        // Rear hinge seam must stay 100% attached to the body cowl
        expect(pPos.getY(i)).toBeCloseTo(paintBefore[i * 3 + 1], 4);
        expect(pPos.getZ(i)).toBeCloseTo(paintBefore[i * 3 + 2], 4);
      } else {
        hoodLift = Math.max(hoodLift, pPos.getY(i) - paintBefore[i * 3 + 1]);
      }
    }
    expect(hoodLift).toBeGreaterThan(0.25);

    // Lower body (6..11), underbody (12..17), and vertical front nose (18..23) MUST NOT move at all
    for (let i = 6; i < 24; i += 1) {
      expect(pPos.getX(i)).toBe(paintBefore[i * 3]);
      expect(pPos.getY(i)).toBe(paintBefore[i * 3 + 1]);
      expect(pPos.getZ(i)).toBe(paintBefore[i * 3 + 2]);
    }

    // Non-paint grille geometry MUST NOT move at all
    const gPos = grilleGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < 3; i += 1) {
      expect(gPos.getY(i)).toBe(grilleBefore[i * 3 + 1]);
    }

    repairCarBodyGeometry([paintGeo, grilleGeo]);
    for (let i = 0; i < 24; i += 1) {
      expect(pPos.getY(i)).toBeCloseTo(paintBefore[i * 3 + 1], 5);
    }

    paintGeo.dispose();
    grilleGeo.dispose();
  });

  it('makes ALL world cars (including non-drivable parked & traffic slots) crashable and repairable', () => {
    const mgr = createOpenSourceCarManager('test-world');
    const carRoot = new THREE.Group();
    carRoot.position.set(12, 0, -20);
    const fbGroup = new THREE.Group();
    const bodyGeo = new THREE.BoxGeometry(1.8, 0.9, 4.2, 6, 3, 10);
    bodyGeo.translate(0, 0.55, 0);
    const bodyMesh = new THREE.Mesh(bodyGeo, new THREE.MeshBasicMaterial());
    fbGroup.add(bodyMesh);
    carRoot.add(fbGroup);

    mgr.registerSlot({
      carRoot,
      fallbackGroup: fbGroup,
      variant: 'SUV',
      bodyHex: 0x334155,
      isTraffic: true,
      crashId: 'test-traffic-suv-1',
    });

    const found = findNearestWorldCrashableCar(12.2, -19.5, 3.0, true);
    expect(found?.id).toBe('test-traffic-suv-1');

    // Frontal hit (+Z is forward for world carRoot) with per-car cooldown (nowMs)
    const impact = damageWorldCarAtPoint('test-traffic-suv-1', 12, -16.5, 11.0, 1000);
    expect(impact?.applied).toBe(true);
    expect(impact?.nextState.hoodOpenRatio).toBeGreaterThan(0.5);
    expect(found!.crashFx).not.toBeNull();

    // Same car throttled within 240ms cooldown, but a second traffic car 50ms later dents immediately
    expect(damageWorldCarAtPoint('test-traffic-suv-1', 12, -16.5, 11.0, 1120)).toBeNull();

    const carRoot2 = new THREE.Group();
    carRoot2.position.set(16, 0, -20);
    const fbGroup2 = new THREE.Group();
    const bodyGeo2 = new THREE.BoxGeometry(1.8, 0.9, 4.2, 6, 3, 10);
    bodyGeo2.translate(0, 0.55, 0);
    const bodyMesh2 = new THREE.Mesh(bodyGeo2, new THREE.MeshBasicMaterial());
    fbGroup2.add(bodyMesh2);
    carRoot2.add(fbGroup2);
    mgr.registerSlot({
      carRoot: carRoot2,
      fallbackGroup: fbGroup2,
      variant: 'SEDAN',
      bodyHex: 0xf1f5f9,
      isTraffic: true,
      crashId: 'test-traffic-sedan-2',
    });
    const impact2 = damageWorldCarAtPoint('test-traffic-sedan-2', 16, -16.5, 9.5, 1050);
    expect(impact2?.applied).toBe(true);
    expect(impact2?.nextState.integrity).toBeLessThan(100);

    expect(() => updateWorldCrashedCars(0.033)).not.toThrow();

    repairWorldCarById('test-traffic-suv-1');
    expect(found!.damageState.integrity).toBe(100);
    expect(found!.damageState.hoodOpenRatio).toBe(0);
    // Cooldown resets on repair so immediate re-impact succeeds
    expect(damageWorldCarAtPoint('test-traffic-suv-1', 12, -16.5, 9.5, 1130)?.applied).toBe(true);

    mgr.dispose();
    bodyGeo.dispose();
    (bodyMesh.material as THREE.Material).dispose();
    bodyGeo2.dispose();
    (bodyMesh2.material as THREE.Material).dispose();
  });

  it('keeps front undamaged (no hood pop, no hood smoke, no windshield crack, 0 front vertex dent) on repeated heavy REAR crashes', () => {
    let state = createInitialCarDamageState();
    for (let i = 0; i < 4; i += 1) {
      state = evaluateCarImpact(state, 13.0, 'REAR', 0).nextState;
    }
    expect(state.zoneDamage.REAR).toBeGreaterThan(0.8);
    expect(state.zoneDamage.FRONT).toBe(0);
    expect(state.rearLeftLampBroken).toBe(true);
    expect(state.rearRightLampBroken).toBe(true);
    expect(state.frontLeftLampBroken).toBe(false);
    expect(state.frontRightLampBroken).toBe(false);
    expect(state.windshieldCracked).toBe(false);
    expect(state.hoodSmokeIntensity).toBe(0);
    expect(state.hoodOpenRatio).toBe(0);

    const geo = new THREE.BoxGeometry(1.8, 1.2, 4.2, 6, 4, 10);
    geo.translate(0, 0.7, 0);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const before = new Float32Array(pos.array as Float32Array);

    const deformed = deformCarBodyGeometry([geo], 'REAR', 0, 0.9, 2.1, 0.9);
    expect(deformed).toBeGreaterThan(0);

    let rearMoved = 0;
    let frontMoved = 0;
    for (let i = 0; i < pos.count; i += 1) {
      const origZ = before[i * 3 + 2];
      const moved =
        Math.hypot(
          pos.getX(i) - before[i * 3],
          pos.getY(i) - before[i * 3 + 1],
          pos.getZ(i) - origZ
        ) > 1e-4;
      if (origZ < -1.0 && moved) rearMoved += 1;
      if (origZ > 0.5 && moved) frontMoved += 1;
    }
    expect(rearMoved).toBeGreaterThan(0);
    expect(frontMoved).toBe(0);
    geo.dispose();
  });

  it('localizes angled rear-end and rear-right T-bone impacts accurately using OBB contact points', () => {
    // Target car parked at (0, 0) facing -Z (yaw = 0, halfLen = 2.15, halfWidth = 0.92)
    // Player car at (0.6, 4.3) facing -Z (yaw = 0), rear-ending target car's rear bumper
    const contactOnPlayer = computeClosestPointOnCarObb(0.6, 4.3, 0, 2.15, 0.92, 0, 0);
    const contactOnTarget = computeClosestPointOnCarObb(0, 0, 0, 2.15, 0.92, 0.6, 4.3);

    const targetHit = classifyWorldImpactZone(0, 0, 0, contactOnPlayer.x, contactOnPlayer.z, 2.15, 0.92);
    const playerHit = classifyWorldImpactZone(0.6, 4.3, 0, contactOnTarget.x, contactOnTarget.z, 2.15, 0.92);
    expect(targetHit.zone).toBe('REAR');
    expect(playerHit.zone).toBe('FRONT');

    // Player T-boning target car's REAR-RIGHT quarter panel (x = +3.1, z = +1.9 -> behind center on right side)
    const tboneContact = computeClosestPointOnCarObb(3.1, 1.9, Math.PI / 2, 2.15, 0.92, 0, 0);
    const tboneHit = classifyWorldImpactZone(0, 0, 0, tboneContact.x, tboneContact.z, 2.15, 0.92);
    expect(tboneHit.zone).toBe('RIGHT');
    expect(tboneHit.localOffsetX).toBeLessThan(-0.4); // Rear portion of the right side!

    const geo = new THREE.BoxGeometry(1.8, 1.2, 4.2, 6, 4, 10);
    geo.translate(0, 0.7, 0);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const before = new Float32Array(pos.array as Float32Array);
    deformCarBodyGeometry([geo], tboneHit.zone, tboneHit.localOffsetX, 0.85, 2.1, 0.9);

    let rearRightMoved = 0;
    let frontRightMoved = 0;
    for (let i = 0; i < pos.count; i += 1) {
      const ox = before[i * 3];
      const oz = before[i * 3 + 2];
      const moved =
        Math.hypot(pos.getX(i) - ox, pos.getY(i) - before[i * 3 + 1], pos.getZ(i) - oz) > 1e-4;
      if (ox < -0.5 && oz < -0.6 && moved) rearRightMoved += 1;
      if (ox < -0.5 && oz > 0.8 && moved) frontRightMoved += 1;
    }
    expect(rearRightMoved).toBeGreaterThan(0);
    expect(frontRightMoved).toBe(0);
    geo.dispose();
  });

  it('bakes single-mesh quantized opaque and transparent meshes into Float32 root space for denting', () => {
    const holder = new THREE.Group();
    const childGroup = new THREE.Group();
    childGroup.scale.setScalar(2.0);
    holder.add(childGroup);

    // Normalized Int16Array quantized front bumper quad at local z = 1.0 (holder z = 2.0)
    const quantize = (v: number) => Math.round(v * 32767);
    const opaqueGeo = new THREE.BufferGeometry();
    opaqueGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Int16Array([
          quantize(-0.3), quantize(0.35), quantize(1.0),
          quantize(0.3), quantize(0.35), quantize(1.0),
          quantize(0.0), quantize(0.55), quantize(1.0),
        ]),
        3,
        true
      )
    );
    const transGeo = new THREE.BufferGeometry();
    transGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Int16Array([
          quantize(0.25), quantize(0.35), quantize(1.0),
          quantize(0.38), quantize(0.35), quantize(1.0),
          quantize(0.31), quantize(0.45), quantize(1.0),
        ]),
        3,
        true
      )
    );

    const opaqueMat = new THREE.MeshStandardMaterial({ color: 0x112233 });
    const transMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.4,
    });
    const opaqueMesh = new THREE.Mesh(opaqueGeo, opaqueMat);
    opaqueMesh.name = 'SingleOpaquePaint';
    const transMesh = new THREE.Mesh(transGeo, transMat);
    transMesh.name = 'SingleTransparentLens';
    transMesh.renderOrder = 3;
    childGroup.add(opaqueMesh, transMesh);

    const batch = batchStaticMeshes(holder, {
      includeNamedMeshes: true,
      includeTransparent: true,
      minBucketSize: 1,
      batchNamePrefix: 'TestCarBatch',
    });

    expect(batch.mergedGeometries.length).toBe(2);
    expect(batch.mergedMeshes.find((m) => m.material === transMat)?.renderOrder).toBe(3);
    for (const g of batch.mergedGeometries) {
      const pos = g.getAttribute('position') as THREE.BufferAttribute;
      expect(pos.array).toBeInstanceOf(Float32Array);
      expect(pos.normalized).toBe(false);
    }

    const deformed = deformCarBodyGeometry(batch.mergedGeometries, 'FRONT', 0, 0.85, 2.1, 0.9);
    expect(deformed).toBe(6);

    batch.dispose();
    opaqueGeo.dispose();
    transGeo.dispose();
    opaqueMat.dispose();
    transMat.dispose();
  });

  it('detaches only broken corner lamps while preserving intact lamps, mirror blinkers, and roof brake lights', () => {
    const lampVerts = new Float32Array([
      // Tri 0: Front-Left headlight (+X, +Z) -> SHOULD DETACH
      0.55, 0.72, 2.02,   0.72, 0.72, 2.02,   0.64, 0.86, 2.02,
      // Tri 1: Front-Right headlight (-X, +Z) -> stays intact
      -0.72, 0.72, 2.02,  -0.55, 0.72, 2.02,  -0.64, 0.86, 2.02,
      // Tri 2: Rear-Left taillight (+X, -Z) -> stays intact
      0.55, 0.82, -2.02,  0.72, 0.82, -2.02,  0.64, 0.96, -2.02,
      // Tri 3: Side-mirror indicator (|z| < 0.62*halfLen) -> stays intact
      0.88, 1.12, 0.82,   0.94, 1.12, 0.82,   0.91, 1.16, 0.86,
      // Tri 4: Roof 3rd brake light (y > 1.46) -> stays intact
      -0.12, 1.54, -1.95, 0.12, 1.54, -1.95,  0.0, 1.58, -1.95,
    ]);
    const lampGeo = new THREE.BufferGeometry();
    lampGeo.setAttribute('position', new THREE.BufferAttribute(lampVerts, 3));
    lampGeo.userData.carLampCluster = true;
    const before = new Float32Array(lampVerts);

    const prev = createInitialCarDamageState();
    const next = { ...prev, frontLeftLampBroken: true };
    expect(getNewlyBrokenLampCorners(prev, next)).toEqual(['FL']);

    const detached = applyBrokenLampDetachment([lampGeo], next, 2.15, 0.92);
    expect(detached).toBe(1);

    const pos = lampGeo.getAttribute('position') as THREE.BufferAttribute;
    // Tri 0 collapsed to a single recessed point (zero area -> no floating lamp)
    expect(pos.getX(0)).toBeCloseTo(pos.getX(1), 6);
    expect(pos.getY(0)).toBeCloseTo(pos.getY(1), 6);
    expect(pos.getZ(0)).toBeCloseTo(pos.getZ(2), 6);
    expect(pos.getZ(0)).toBeLessThan(before[2]);

    // Tris 1..4 completely untouched
    for (let i = 3; i < 15; i += 1) {
      expect(pos.getX(i)).toBeCloseTo(before[i * 3], 6);
      expect(pos.getY(i)).toBeCloseTo(before[i * 3 + 1], 6);
      expect(pos.getZ(i)).toBeCloseTo(before[i * 3 + 2], 6);
    }

    // Repair restores all vertices back to factory coordinates
    repairCarBodyGeometry([lampGeo]);
    for (let i = 0; i < 15; i += 1) {
      expect(pos.getX(i)).toBeCloseTo(before[i * 3], 6);
      expect(pos.getY(i)).toBeCloseTo(before[i * 3 + 1], 6);
      expect(pos.getZ(i)).toBeCloseTo(before[i * 3 + 2], 6);
    }
    lampGeo.dispose();
  });

  it('dents body, hinges hood flush (gap < 2mm), and detaches broken lamps on vehicle GLBs including Calya', async () => {
    await MeshoptDecoder.ready;
    const g = globalThis as unknown as {
      self?: unknown;
      createImageBitmap?: unknown;
    };
    const prevSelf = g.self;
    const prevCreateImageBitmap = g.createImageBitmap;
    if (typeof g.self === 'undefined') g.self = globalThis;
    g.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });

    const fsMod = (await import(/* @vite-ignore */ 'node:' + 'fs')) as {
      readFileSync: (p: string) => Uint8Array;
    };
    const pathMod = (await import(/* @vite-ignore */ 'node:' + 'path')) as {
      resolve: (...parts: string[]) => string;
    };
    const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const parseGlb = (relPath: string): Promise<{ scene: THREE.Group }> => {
      const absPath = pathMod.resolve(cwd, relPath);
      const buf = fsMod.readFileSync(absPath);
      const copy = new Uint8Array(buf.byteLength);
      copy.set(buf);
      return new Promise((resolve, reject) => loader.parse(copy.buffer, '', resolve, reject));
    };

    const variants: Array<{ variant: OpenSourceCarVariant; file: string }> = [
      { variant: 'SEDAN', file: 'public/models/vehicles/car-sedan.glb' },
      { variant: 'HATCHBACK', file: 'public/models/vehicles/car-hatchback.glb' },
      { variant: 'SUV', file: 'public/models/vehicles/car-suv.glb' },
      { variant: 'MPV', file: 'public/models/vehicles/car-van.glb' },
      { variant: 'CALYA', file: 'public/models/vehicles/calya.glb' },
    ];

    const hiddenInteriorPattern = /(InteriorA_Material1|EngineA_Material1|^Q7interior$|^xl6_int_)/i;
    const lampMeshNamePattern =
      /(headlight|taillight|breaklight|foglight|revlight|reversinglight|indicator)/i;
    const lampMatNamePattern =
      /(light|luz|lens|lamp|indic|fog|break|rev|head|tail|glass\.002|red_glass)/i;

    try {
      for (const { variant, file } of variants) {
        const profile = CAR_VARIANT_PROFILES[variant];
        const gltf = await parseGlb(file);
        const instance = gltf.scene;
        const paintNames = new Set(profile.paintMaterialNames);
        const glassNames = new Set(profile.glassMaterialNames);
        const paintMat = new THREE.MeshStandardMaterial({ color: 0x2563eb });
        const glassMat = new THREE.MeshStandardMaterial({ color: 0x162430 });
        const lampGlassMat = new THREE.MeshStandardMaterial({ color: 0x162430 });
        const lampMaterials = new Set<THREE.Material>([lampGlassMat]);

        instance.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          if (hiddenInteriorPattern.test(obj.name || '')) {
            obj.visible = false;
            return;
          }
          const isLampNamed = lampMeshNamePattern.test(obj.name || '');
          const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          const origName = origMat?.name || '';
          if (paintNames.has(origName)) {
            obj.material = paintMat;
          } else if (glassNames.has(origName)) {
            obj.material = isLampNamed ? lampGlassMat : glassMat;
          } else if (origMat && lampMatNamePattern.test(origName)) {
            lampMaterials.add(origMat);
          }
        });

        const holder = new THREE.Group();
        instance.rotation.y = profile.alignYaw;
        holder.add(instance);
        holder.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(instance);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);
        const baseScale = profile.defaultLength / rawSize.z;
        instance.scale.set(
          baseScale * profile.widthFactor,
          baseScale * profile.heightFactor,
          baseScale
        );
        holder.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(instance);
        const scaledSize = new THREE.Vector3();
        const center = new THREE.Vector3();
        scaledBox.getSize(scaledSize);
        scaledBox.getCenter(center);
        instance.position.set(-center.x, -scaledBox.min.y, -center.z);
        holder.updateMatrixWorld(true);

        const bodyBatch = batchStaticMeshes(holder, {
          includeNamedMeshes: true,
          includeTransparent: true,
          batchNamePrefix: `TestGLB_${variant}`,
          minBucketSize: 1,
        });

        const bodyGeos: THREE.BufferGeometry[] = [];
        let paintGeo: THREE.BufferGeometry | null = null;
        for (const bm of bodyBatch.mergedMeshes) {
          const isPaint = bm.material === paintMat;
          bm.geometry.userData.carHoodEligible = isPaint;
          bm.geometry.userData.carLampCluster = lampMaterials.has(bm.material as THREE.Material);
          if (isPaint) paintGeo = bm.geometry;
          bodyGeos.push(bm.geometry);
        }

        expect(paintGeo, `${variant} must produce a baked paint geometry`).not.toBeNull();
        expect(
          bodyGeos.some((geo) => geo.userData.carLampCluster === true),
          `${variant} must tag lamp cluster geometries`
        ).toBe(true);

        const halfLen = profile.defaultLength * 0.49;
        const halfW = scaledSize.x * 0.5;
        const paintPos = paintGeo!.getAttribute('position') as THREE.BufferAttribute;
        const paintOrigSnapshot = new Float32Array(paintPos.array as Float32Array);

        // 1. Verify visible frontal denting on all cars (including lower front bumper/apron on BMW, Ioniq, SUV, MPV!)
        const deformed = deformCarBodyGeometry(bodyGeos, 'FRONT', 0.15, 0.9, halfLen, halfW);
        expect(deformed, `${variant} must visibly dent`).toBeGreaterThan(20);
        let maxDisp = 0;
        let hasLowFrontVert = false;
        let maxLowFrontDisp = 0;
        for (let i = 0; i < paintPos.count; i += 1) {
          const ox = paintOrigSnapshot[i * 3];
          const oy = paintOrigSnapshot[i * 3 + 1];
          const oz = paintOrigSnapshot[i * 3 + 2];
          const dx = paintPos.getX(i) - ox;
          const dy = paintPos.getY(i) - oy;
          const dz = paintPos.getZ(i) - oz;
          expect(Number.isFinite(dx) && Number.isFinite(dy) && Number.isFinite(dz)).toBe(true);
          const d = Math.hypot(dx, dy, dz);
          maxDisp = Math.max(maxDisp, d);
          if (oy < 0.26 && oz > halfLen * 0.65) {
            hasLowFrontVert = true;
            maxLowFrontDisp = Math.max(maxLowFrontDisp, d);
          }
        }
        expect(maxDisp, `${variant} paint dent must be visible`).toBeGreaterThan(0.08);
        expect(maxDisp).toBeLessThanOrEqual(0.42 + 1e-4);
        if (hasLowFrontVert) {
          expect(maxLowFrontDisp, `${variant} lower front apron must crumple cohesively`).toBeGreaterThan(0.04);
        }

        // 2. Verify hood opens cleanly around true cowl hinge with < 2mm rear gap (especially BMW & Suzuki!)
        repairCarBodyGeometry(bodyGeos);
        const hoodMoved = applyHoodOpenDeformation(bodyGeos, 0.45, halfLen, halfW);
        expect(hoodMoved, `${variant} hood must select and lift triangles`).toBeGreaterThan(10);
        const hingeZ = paintGeo!.userData.carHoodZHinge as number;
        const hoodIndices = paintGeo!.userData.carHoodIndices as Uint32Array;
        let maxRearGap = 0;
        let maxFrontLift = 0;
        for (let k = 0; k < hoodIndices.length; k += 1) {
          const idx = hoodIndices[k];
          const oz = paintOrigSnapshot[idx * 3 + 2];
          const oy = paintOrigSnapshot[idx * 3 + 1];
          const disp = Math.hypot(paintPos.getY(idx) - oy, paintPos.getZ(idx) - oz);
          if (oz <= hingeZ + 0.015) {
            maxRearGap = Math.max(maxRearGap, disp);
          }
          maxFrontLift = Math.max(maxFrontLift, paintPos.getY(idx) - oy);
        }
        expect(maxRearGap, `${variant} hood rear hinge must not float`).toBeLessThan(0.002);
        expect(maxFrontLift, `${variant} hood front lip must lift visibly`).toBeGreaterThan(0.2);

        // 3. Verify broken front lamps cleanly detach (copot) and repair restores 100% of vertices
        const detached = applyBrokenLampDetachment(
          bodyGeos,
          {
            frontLeftLampBroken: true,
            frontRightLampBroken: true,
            rearLeftLampBroken: false,
            rearRightLampBroken: false,
          },
          halfLen,
          halfW
        );
        expect(detached, `${variant} broken front lamps must detach`).toBeGreaterThan(0);

        repairCarBodyGeometry(bodyGeos);
        for (let i = 0; i < paintPos.count; i += 1) {
          expect(paintPos.getX(i)).toBeCloseTo(paintOrigSnapshot[i * 3], 5);
          expect(paintPos.getY(i)).toBeCloseTo(paintOrigSnapshot[i * 3 + 1], 5);
          expect(paintPos.getZ(i)).toBeCloseTo(paintOrigSnapshot[i * 3 + 2], 5);
        }

        bodyBatch.dispose();
        paintMat.dispose();
        glassMat.dispose();
        lampGlassMat.dispose();
      }
    } finally {
      g.self = prevSelf;
      g.createImageBitmap = prevCreateImageBitmap;
    }
  }, 20000);

  it('reliably triggers wall crashes at 240Hz micro-dt and 45-deg angled wall slams without false-crashing shallow scrapes', () => {
    // 1. 240Hz micro-dt head-on hit (speed = 2.6 m/s, dt = 0.0025s -> signedIntended = 0.0065m < old 0.008 bug!)
    const microDtHit = evaluateCarWallCrash({
      preSignedSpeed: 2.6,
      driveFwdX: 0,
      driveFwdZ: -1,
      intendedDx: 0,
      intendedDz: -0.0065,
      actualDx: 0,
      actualDz: 0,
      wallBlocked: true,
      wallPushX: 0,
      wallPushZ: 0.0065,
    });
    expect(microDtHit.blockedAlongTravel).toBe(true);
    expect(microDtHit.wallCrashTriggered).toBe(true);

    // 2. 45-degree angled wall slam at 10 m/s sliding along an East wall (push normal -X)
    const invSqrt2 = Math.SQRT1_2;
    const angledSlam = evaluateCarWallCrash({
      preSignedSpeed: 10.0,
      driveFwdX: invSqrt2,
      driveFwdZ: -invSqrt2,
      intendedDx: 0.12 * invSqrt2,
      intendedDz: -0.12 * invSqrt2,
      actualDx: 0,
      actualDz: -0.12 * invSqrt2, // slides along Z -> moveDotFwd = 0.5 > 0.45 so old code missed this!
      wallBlocked: true,
      wallPushX: -0.12 * invSqrt2,
      wallPushZ: 0,
    });
    expect(angledSlam.wallNormalSpeed).toBeCloseTo(10.0 * invSqrt2, 2);
    expect(angledSlam.wallCrashTriggered).toBe(true);
    expect(angledSlam.wallContactDirX).toBeCloseTo(1, 3);
    expect(angledSlam.wallContactDirZ).toBeCloseTo(0, 3);

    // 3. Shallow 5-degree parallel scrape at 10 m/s -> normal closing speed ~0.87 m/s < 2.4 -> no false crash
    const rad5 = (5 * Math.PI) / 180;
    const shallowScrape = evaluateCarWallCrash({
      preSignedSpeed: 10.0,
      driveFwdX: Math.sin(rad5),
      driveFwdZ: -Math.cos(rad5),
      intendedDx: 0.16 * Math.sin(rad5),
      intendedDz: -0.16 * Math.cos(rad5),
      actualDx: 0,
      actualDz: -0.16 * Math.cos(rad5),
      wallBlocked: true,
      wallPushX: -0.16 * Math.sin(rad5),
      wallPushZ: 0,
    });
    expect(shallowScrape.wallNormalSpeed).toBeLessThan(1.5);
    expect(shallowScrape.wallCrashTriggered).toBe(false);
  });

  it('prevents light grazes from swallowing major crashes via smart cooldown and applies gentle dents at 2.5 m/s', () => {
    expect(shouldAllowCarCrashCooldown(1100, 1000, 10, 10)).toBe(false);
    expect(shouldAllowCarCrashCooldown(1205, 1000, 10, 10)).toBe(true);
    // Major 14 m/s crash 110ms after a 3 m/s curb graze MUST trigger!
    expect(shouldAllowCarCrashCooldown(1110, 1000, 3.0, 14.0)).toBe(true);

    const firmBump = evaluateCarImpact(createInitialCarDamageState(), 2.5, 'FRONT', 0);
    expect(firmBump.applied).toBe(true);
    expect(firmBump.dentStrength).toBeGreaterThanOrEqual(0.18);
    expect(firmBump.cabinDamage).toBe(0);
  });

  it('returns ALL collided parked cars in hitCars when a driving car hits two adjacent parked cars', () => {
    const mgr = createOpenSourceCarManager('multi-hit-test');
    const rootA = new THREE.Group();
    rootA.position.set(500, 0, 500);
    const fbA = new THREE.Group();
    const rootB = new THREE.Group();
    rootB.position.set(502.2, 0, 500);
    const fbB = new THREE.Group();

    mgr.registerSlot({
      carRoot: rootA,
      fallbackGroup: fbA,
      variant: 'SEDAN',
      bodyHex: 0xffffff,
      crashId: 'multi-hit-a',
    });
    mgr.registerSlot({
      carRoot: rootB,
      fallbackGroup: fbB,
      variant: 'SUV',
      bodyHex: 0x334155,
      crashId: 'multi-hit-b',
    });

    const res = resolveCarObbAgainstWorldParkedCars(
      { x: 501.1, z: 500, yaw: 0, halfWidth: 0.95, halfLength: 2.15 },
      resolveCarObbVsObb,
      0
    );
    expect(res.blocked).toBe(true);
    const ids = res.hitCars.map((c) => c.id);
    expect(ids).toContain('multi-hit-a');
    expect(ids).toContain('multi-hit-b');

    mgr.dispose();
  });

  it('assigns unique, non-colliding crashCarId entries and dents EVERY Dipati Ukur & LivingWorld traffic car (including red BMW DuTrafficSedanNorthFar)', () => {
    const street = buildDagoToUnikomStreetCorridor({ loadExternalModels: false });
    const living = buildCourtyardLivingWorld(false);
    try {
      const calya = street.dynamicGroup.getObjectByName('DipatiUkurParked-CALYA')!;
      const parking = calya.getWorldPosition(new THREE.Vector3());
      expect([parking.x, parking.z]).toEqual([-54, -11]);
      expect(calya.getWorldDirection(new THREE.Vector3()).x).toBeCloseTo(1);
      const streetCars = street.trafficAgents.filter((a) => a.kind !== 'MOTOR');
      const livingCars = living.trafficAgents.filter((a) => a.kind !== 'MOTOR');
      expect(streetCars.length).toBeGreaterThanOrEqual(7);
      expect(livingCars.length).toBeGreaterThan(0);

      const redBmw = streetCars.find((a) => a.id === 'DuTrafficSedanNorthFar');
      expect(redBmw).toBeDefined();
      expect(redBmw!.crashCarId).toBe('du-traffic-DuTrafficSedanNorthFar');

      const allTrafficCars = [...streetCars, ...livingCars];
      const seenIds = new Set<string>();
      const crashMap = new Map(getWorldCrashableCars().map((e) => [e.id, e]));

      for (const agent of allTrafficCars) {
        expect(agent.crashCarId, `Missing crashCarId for ${agent.id}`).toBeTruthy();
        expect(agent.crashCarId!).toContain(agent.id);
        expect(seenIds.has(agent.crashCarId!), `Duplicate crashCarId ${agent.crashCarId}`).toBe(false);
        seenIds.add(agent.crashCarId!);

        const entry = crashMap.get(agent.crashCarId!);
        expect(entry, `Missing worldCrashableCars entry for ${agent.crashCarId}`).toBeDefined();
        expect(agent.pitchGroup, `Missing pitchGroup for ${agent.id}`).toBeDefined();
        expect(entry!.carRoot).toBe(agent.pitchGroup);
      }

      // Snapshot fallback vertex positions of every Dipati Ukur traffic car before denting
      const snapshotCarVerts = (root: THREE.Object3D): Float32Array[] => {
        const out: Float32Array[] = [];
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const pos = obj.geometry.getAttribute('position');
            if (pos) out.push(new Float32Array(pos.array as ArrayLike<number>));
          }
        });
        return out;
      };
      const countChangedVerts = (before: Float32Array[], root: THREE.Object3D): number => {
        const after = snapshotCarVerts(root);
        let changed = 0;
        for (let i = 0; i < Math.min(before.length, after.length); i += 1) {
          for (let j = 0; j < Math.min(before[i].length, after[i].length); j += 3) {
            if (
              Math.abs(before[i][j] - after[i][j]) > 1e-4 ||
              Math.abs(before[i][j + 1] - after[i][j + 1]) > 1e-4 ||
              Math.abs(before[i][j + 2] - after[i][j + 2]) > 1e-4
            ) {
              changed += 1;
            }
          }
        }
        return changed;
      };

      const beforeByAgent = new Map(streetCars.map((a) => [a.id, snapshotCarVerts(a.pitchGroup!)]));
      const wp = new THREE.Vector3();

      // Hit red BMW DuTrafficSedanNorthFar first and assert ONLY it deforms (no sibling overwrite)
      redBmw!.pitchGroup!.updateWorldMatrix(true, false);
      redBmw!.pitchGroup!.getWorldPosition(wp);
      const redRes = damageWorldCarAtPoint(
        redBmw!.crashCarId!,
        wp.x,
        wp.z + redBmw!.dirZ * 2.4,
        11.5,
        2000
      );
      expect(redRes?.applied).toBe(true);
      expect(redRes?.nextState.integrity).toBeLessThan(100);
      expect(countChangedVerts(beforeByAgent.get(redBmw!.id)!, redBmw!.pitchGroup!)).toBeGreaterThan(0);

      for (const sibling of streetCars) {
        if (sibling.id === redBmw!.id) continue;
        expect(
          countChangedVerts(beforeByAgent.get(sibling.id)!, sibling.pitchGroup!),
          `Sibling ${sibling.id} mutated when only red BMW was hit`
        ).toBe(0);
      }

      // Now verify every remaining Dipati Ukur traffic car dents independently
      for (const agent of streetCars) {
        if (agent.id === redBmw!.id) continue;
        agent.pitchGroup!.updateWorldMatrix(true, false);
        agent.pitchGroup!.getWorldPosition(wp);
        const res = damageWorldCarAtPoint(
          agent.crashCarId!,
          wp.x,
          wp.z + agent.dirZ * 2.4,
          11.0,
          2500
        );
        expect(res?.applied, `Failed to dent ${agent.id}`).toBe(true);
        expect(res?.nextState.integrity).toBeLessThan(100);
        expect(
          countChangedVerts(beforeByAgent.get(agent.id)!, agent.pitchGroup!),
          `0 vertices deformed on ${agent.id}`
        ).toBeGreaterThan(0);
      }
    } finally {
      living.dispose();
      street.dispose();
    }
  });

  it('trims mirror/air padding and dynamically shrinks & shifts car OBB on crumpled sides', () => {
    const baseW = 0.9;
    const baseL = 2.18;
    const intact = createInitialCarDamageState();

    // Undamaged car: trimmed to real metal body (no mirror/corner air gap), centered on car origin
    const obbIntact = computeDeformedCarObb(10, -20, 0, baseW, baseL, intact);
    expect(obbIntact.x).toBeCloseTo(10, 5);
    expect(obbIntact.z).toBeCloseTo(-20, 5);
    expect(obbIntact.halfWidth).toBeCloseTo(baseW * CAR_BODY_WIDTH_FIT, 5);
    expect(obbIntact.halfLength).toBeCloseTo(baseL * CAR_BODY_LENGTH_FIT, 5);

    // Front crumpled 100% (yaw = 0 -> forward is -Z): ONLY front edge moves inward (+Z), rear edge stays pinned!
    const frontCrumpled = {
      ...intact,
      zoneDamage: { FRONT: 1, REAR: 0, LEFT: 0, RIGHT: 0 },
    };
    const obbFront = computeDeformedCarObb(10, -20, 0, baseW, baseL, frontCrumpled);
    const intactFrontZ = obbIntact.z - obbIntact.halfLength;
    const intactRearZ = obbIntact.z + obbIntact.halfLength;
    const frontCrumpledFrontZ = obbFront.z - obbFront.halfLength;
    const frontCrumpledRearZ = obbFront.z + obbFront.halfLength;
    expect(frontCrumpledFrontZ - intactFrontZ).toBeCloseTo(MAX_FRONT_HITBOX_INSET, 5);
    expect(frontCrumpledRearZ).toBeCloseTo(intactRearZ, 5);

    // Rear crumpled 100%: ONLY rear edge moves inward (-Z), front edge stays pinned!
    const rearCrumpled = {
      ...intact,
      zoneDamage: { FRONT: 0, REAR: 1, LEFT: 0, RIGHT: 0 },
    };
    const obbRear = computeDeformedCarObb(10, -20, 0, baseW, baseL, rearCrumpled);
    expect(obbRear.z - obbRear.halfLength).toBeCloseTo(intactFrontZ, 5);
    expect(intactRearZ - (obbRear.z + obbRear.halfLength)).toBeCloseTo(MAX_REAR_HITBOX_INSET, 5);

    // Left crumpled 100% (yaw = 0 -> left is -X, right is +X): ONLY left edge moves inward (+X), right edge stays pinned!
    const leftCrumpled = {
      ...intact,
      zoneDamage: { FRONT: 0, REAR: 0, LEFT: 1, RIGHT: 0 },
    };
    const obbLeft = computeDeformedCarObb(10, -20, 0, baseW, baseL, leftCrumpled);
    const intactLeftX = obbIntact.x - obbIntact.halfWidth;
    const intactRightX = obbIntact.x + obbIntact.halfWidth;
    expect(obbLeft.x - obbLeft.halfWidth - intactLeftX).toBeCloseTo(MAX_SIDE_HITBOX_INSET, 5);
    expect(obbLeft.x + obbLeft.halfWidth).toBeCloseTo(intactRightX, 5);

    // A second vehicle sitting in the newly crumpled front void must NOT falsely collide with the crumpled car
    const probeZ = intactFrontZ - 0.5 + 0.15; // 15cm inside old intact bumper, still outside crumpled bumper
    const intactHit = resolveCarObbVsObb(obbIntact, {
      x: 10,
      z: probeZ,
      yaw: 0,
      halfWidth: 0.5,
      halfLength: 0.5,
    });
    const crumpledHit = resolveCarObbVsObb(obbFront, {
      x: 10,
      z: probeZ,
      yaw: 0,
      halfWidth: 0.5,
      halfLength: 0.5,
    });
    expect(intactHit.hit).toBe(true);
    expect(crumpledHit.hit).toBe(false);

    // Tight motorcycle OBB matches true chassis width/length (no phantom wide air box)
    expect(MOTORCYCLE_OBB_HALF_WIDTH).toBeLessThanOrEqual(0.3);
    expect(MOTORCYCLE_OBB_HALF_LENGTH).toBeLessThanOrEqual(0.8);
  });
});
