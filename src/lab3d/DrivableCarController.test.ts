import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  computeCarHandlingImpairment,
  createInitialCarDamageState,
  evaluateCarImpact,
} from './CarDamageSystem';
import {
  DRIVABLE_CAR_LABELS,
  computeCarGear,
  computeWorldYawFromCarRoot,
  createInitialCarPhysics,
  findSafeCarDismountPosition,
  getCarMetrics,
  resolveCarMovement3Circle,
  resolveCarObbVsObb,
  stepCarPhysics,
  stepVehicleVerticalPhysics,
} from './DrivableCarController';
import {
  createDrivableCarVisual,
  getParkedCars,
  getTakenCarColliderIds,
  resetAllParkedCarsTaken,
  setParkedCarTaken,
} from './OpenSourceCarLoader';
import {
  COURTYARD_PARKING_LEDGE_Z,
  COURTYARD_PARKING_Y,
  KAMDAG,
  getCourtyardGroundY,
  PARKED_BIKE_COLLIDER_IDS,
  findOverlappingParkedCarColliderIds,
  getActiveLabColliders,
} from './labLayout';
import { buildLabCourtyard } from './LabCourtyardBuilder';

describe('City driving on dry pavement', () => {
  const controls = {throttle:0, steer:1, boost:false, handbrake:false};

  it.each(['SEDAN','HATCHBACK','CALYA','MPV','SUV','VAN'] as const)(
    '%s turns in promptly and coasts straight when the wheel is released', variant => {
      const car = createInitialCarPhysics(0);
      car.speed = 10;
      for (let i = 1; i <= 60; i++) {
        const step = stepCarPhysics(car, controls, variant, 1/60);
        if (i === 12) expect(step.yaw).toBeGreaterThan(.07);
        if (i === 30) expect(step.yaw).toBeGreaterThan(.34);
        expect(step.isDrifting).toBe(false);
      }
      for (let i = 0; i < 15; i++) stepCarPhysics(car, {...controls, steer:0}, variant, 1/60);
      expect(Math.abs(car.lateralVel)).toBeLessThan(.08);
      expect(Math.abs(car.yawVel)).toBeLessThan(.04);
    }
  );

  it('keeps distance and heading across refresh rates and intermittent long frames', () => {
    function laneChange(fps: number) {
      const car = createInitialCarPhysics(0);
      car.speed = 13;
      let x=0, z=0;
      for (const steer of [.56, -.56, 0]) {
        for (let i=0; i<fps/2; i++) {
          const step = stepCarPhysics(car, {...controls, steer, throttle:.6}, 'SEDAN', 1/fps);
          x += step.dx;
          z += step.dz;
        }
      }
      return { x, z, yaw: car.yaw, speed: car.speed };
    }
    const ref = laneChange(120);
    for (const fps of [12, 30, 60, 90, 144]) {
      const result = laneChange(fps);
      expect(Math.hypot(result.x-ref.x, result.z-ref.z)).toBeLessThan(.1);
      expect(Math.abs(result.yaw-ref.yaw)).toBeLessThan(.01);
      expect(Math.abs(result.speed-ref.speed)).toBeLessThan(.1);
    }
  });
});

describe('DrivableCarController & OpenSourceCarLoader audit', () => {
  it('simulates realistic car acceleration, turbo boost, handbrake, reverse steer inversion, outward roll, and zero spin-in-place', () => {
    const state = createInitialCarPhysics(0);

    // Zero spin-in-place at rest
    const idleSteer = stepCarPhysics(
      state,
      { throttle: 0, steer: 1, boost: false, handbrake: false },
      'SEDAN',
      0.05
    );
    expect(idleSteer.yaw).toBe(0);
    expect(idleSteer.gear).toBe('N');

    // Forward acceleration + left turn -> positive yaw, negative outward body roll
    let lastRes = idleSteer;
    for (let i = 0; i < 40; i += 1) {
      lastRes = stepCarPhysics(
        state,
        { throttle: 1, steer: 1, boost: false, handbrake: false },
        'SEDAN',
        0.05
      );
    }
    expect(lastRes.speed).toBeGreaterThan(10);
    expect(lastRes.yaw).toBeGreaterThan(0.5);
    expect(lastRes.bodyRollZ).toBeLessThan(0); // Outward lean opposite to motorcycle
    expect(['2', '3', '4', '5']).toContain(lastRes.gear);

    // Shift turbo boost exceeds normal top speed
    const metrics = getCarMetrics('SEDAN');
    for (let i = 0; i < 50; i += 1) {
      lastRes = stepCarPhysics(
        state,
        { throttle: 1, steer: 0, boost: true, handbrake: false },
        'SEDAN',
        0.05
      );
    }
    expect(lastRes.speed).toBeGreaterThan(metrics.topSpeed);
    expect(lastRes.boosting).toBe(true);

    // A boosted sedan cannot lose 25 m/s in two seconds on road tyres.
    for (let i = 0; i < 72; i += 1) {
      if (i === 40) expect(state.speed).toBeGreaterThan(4);
      lastRes = stepCarPhysics(
        state,
        { throttle: 0, steer: 0, boost: false, handbrake: true },
        'SEDAN',
        0.05
      );
    }
    expect(lastRes.speed).toBe(0);
    expect(lastRes.gear).toBe('N');

    // Reverse acceleration + left steer -> negative yaw (natural reverse steering)
    const revYawBefore = state.yaw;
    for (let i = 0; i < 25; i += 1) {
      lastRes = stepCarPhysics(
        state,
        { throttle: -1, steer: 1, boost: false, handbrake: false },
        'SEDAN',
        0.05
      );
    }
    expect(lastRes.speed).toBeLessThan(-1.5);
    expect(lastRes.gear).toBe('R');
    expect(lastRes.yaw).toBeLessThan(revYawBefore);
    expect(computeCarGear(-2)).toBe('R');
    expect(computeCarGear(0)).toBe('N');
  });

  it('preserves exact world heading when converting parked +Z carRoot to -Z driving yaw', () => {
    const cases: Array<[number, number, number]> = [
      // [parkedRotY, expectedFwdX, expectedFwdZ]
      [0, 0, 1],
      [Math.PI / 2, 1, 0],
      [Math.PI, 0, -1],
      [-Math.PI / 2, -1, 0],
    ];
    for (const [rotY, expX, expZ] of cases) {
      const root = new THREE.Group();
      root.rotation.y = rotY;
      const yaw = computeWorldYawFromCarRoot(root);
      const driveFwdX = -Math.sin(yaw);
      const driveFwdZ = -Math.cos(yaw);
      expect(driveFwdX).toBeCloseTo(expX, 4);
      expect(driveFwdZ).toBeCloseTo(expZ, 4);
    }
  });

  it('blocks driving nose/cabin into indoor lab room via 3-circle spine collision and finds safe dismount spot', () => {
    // 1. Driving toward the Lab glass wall from outside courtyard is blocked cleanly before entering
    const blockedWall = resolveCarMovement3Circle(
      0,
      9.2,
      0,
      4.5,
      0,
      'SUV',
      0,
      true,
      [false, false, false, false]
    );
    expect(blockedWall.blocked).toBe(true);
    expect(blockedWall.z).toBeGreaterThan(6.0);

    // 2. Attempting to drive directly into indoor Lab coordinates triggers indoor guard & holds prev position
    const blockedIndoor = resolveCarMovement3Circle(
      0,
      7.2,
      0,
      2.5,
      0,
      'SUV',
      0,
      true,
      [false, false, false, false]
    );
    expect(blockedIndoor.blocked).toBe(true);
    expect(blockedIndoor.z).toBeGreaterThan(5.0);

    // Safe dismount beside a car parked on Jl. Dipati Ukur returns a valid non-indoor spot
    const spot = findSafeCarDismountPosition(
      -38.5,
      -40.0,
      0,
      -36.0,
      -40.0,
      true,
      [false, false, false, false],
      0.38
    );
    expect(Math.hypot(spot.x - -38.5, spot.z - -40.0)).toBeGreaterThan(1.2);
  });

  it('registers drivable campus cars cleanly, toggles taken collider IDs, and disposes visual handles without leaks', () => {
    resetAllParkedCarsTaken();
    const scene = new THREE.Scene();
    const courtyard = buildLabCourtyard(scene, { loadExternalModels: false });

    const parked = getParkedCars();
    expect(parked.length).toBeGreaterThanOrEqual(8);

    const campusCar = parked.find((c) => c.id === 'courtyard-car-black-accord');
    expect(campusCar).toBeDefined();
    expect(campusCar?.colliderId).toBe('car-black-accord');
    expect(DRIVABLE_CAR_LABELS[campusCar!.variant]).toBe('BMW M3 E30 Sedan');

    setParkedCarTaken(campusCar!.id, true);
    expect(campusCar!.carRoot.visible).toBe(false);
    expect(getTakenCarColliderIds().has('car-black-accord')).toBe(true);

    setParkedCarTaken(campusCar!.id, false);
    expect(campusCar!.carRoot.visible).toBe(true);
    expect(getTakenCarColliderIds().has('car-black-accord')).toBe(false);

    // Spatially matched street/Unikommart parked-car colliders are automatically skipped when mounted (tight 0.35m pad)
    const unikommartHits = findOverlappingParkedCarColliderIds(-27.4, 1.0, 0.38, 0.35);
    expect(unikommartHits).toEqual(['unikommart-parked-suv']);
    setParkedCarTaken(campusCar!.id, true, unikommartHits);
    expect(getTakenCarColliderIds().has('unikommart-parked-suv')).toBe(true);
    setParkedCarTaken(campusCar!.id, false);
    expect(getTakenCarColliderIds().has('unikommart-parked-suv')).toBe(false);

    // Visual factory creates & disposes cleanly in JSDOM
    const vis = createDrivableCarVisual('SUV', 0x525860, { active: true });
    vis.setBraking(true);
    vis.setSuspension(0.02, -0.03);
    vis.spinWheels(0.4);
    vis.setActiveState(false);
    vis.dispose();

    courtyard.dispose();
  });

  it('never deadlocks forward or reverse when grazing a parallel side wall/curb', () => {
    // East Tembok wall is at minX=20.45..21.0, z=7.4..36.8.
    // Place a sedan facing -Z (yaw=0) grazing the west face of East Tembok (x=19.85, z=25.0).
    const startX = 19.85;
    const startZ = 25.0;

    const fwd = resolveCarMovement3Circle(
      startX,
      startZ,
      startX,
      startZ - 0.5,
      0,
      'SEDAN',
      0,
      false,
      [false, false, false, false],
      PARKED_BIKE_COLLIDER_IDS
    );
    expect(fwd.hitIndoorWall).toBe(false);
    expect(fwd.z).toBeLessThan(startZ - 0.35);

    const rev = resolveCarMovement3Circle(
      startX,
      startZ,
      startX,
      startZ + 0.5,
      0,
      'SEDAN',
      0,
      false,
      [false, false, false, false],
      PARKED_BIKE_COLLIDER_IDS
    );
    expect(rev.hitIndoorWall).toBe(false);
    expect(rev.z).toBeGreaterThan(startZ + 0.35);
  });

  it('resolves exact 2D OBB car-vs-car collisions solidly with zero bumper-into-door clipping', () => {
    const bmw = getCarMetrics('SEDAN'); // halfLength=2.18, halfWidth=0.90
    const xl6 = getCarMetrics('MPV'); // halfLength=2.22, halfWidth=0.91

    // Nose-to-side T-bone: BMW facing -Z (yaw=0) ramming into side of XL6 facing +X (yaw=-PI/2)
    // True flush contact center distance = bmw.halfLength (2.18) + xl6.halfWidth (0.91) = 3.09m
    const tBone = resolveCarObbVsObb(
      { x: 0, z: 2.15, yaw: 0, halfWidth: bmw.halfWidth, halfLength: bmw.halfLength },
      { x: 0, z: 0, yaw: -Math.PI / 2, halfWidth: xl6.halfWidth, halfLength: xl6.halfLength }
    );
    expect(tBone.hit).toBe(true);
    const resolvedZ = 2.15 + tBone.pushZ;
    expect(resolvedZ).toBeGreaterThanOrEqual(bmw.halfLength + xl6.halfWidth - 0.01);

    // Head-on bumper-to-bumper: true flush contact distance = 2.18 + 2.22 = 4.40m
    const headOn = resolveCarObbVsObb(
      { x: 0, z: 3.4, yaw: 0, halfWidth: bmw.halfWidth, halfLength: bmw.halfLength },
      { x: 0, z: 0, yaw: Math.PI, halfWidth: xl6.halfWidth, halfLength: xl6.halfLength }
    );
    expect(headOn.hit).toBe(true);
    expect(3.4 + headOn.pushZ).toBeGreaterThanOrEqual(bmw.halfLength + xl6.halfLength - 0.01);
  });

  it('responds to city-speed turn-in within 200 ms, consistently across frame rates', () => {
    const turn = (speed: number, fps: number) => {
      const state = createInitialCarPhysics(0);
      state.speed = speed;
      for (let i = 0; i < fps / 5; i++) {
        stepCarPhysics(state, {steer: 1, throttle: 0, boost: false, handbrake: false}, 'SEDAN', 1 / fps);
      }
      return state;
    };
    const slow = turn(7, 30);
    expect(slow.steerSmoothed).toBeGreaterThan(.88);
    expect(slow.yaw).toBeGreaterThan(.045);
    expect(slow.yaw).toBeCloseTo(turn(7, 120).yaw, 6);
    expect(turn(24, 60).yaw).toBeLessThan(.015);
    expect(turn(-3, 60).yaw).toBeLessThan(-.035);
  });

  it('delivers fluid progressive steering, yaw inertia, lateral tire slip drift, and speed-tapered visible front wheel lock', () => {
    // 1. At standstill: front wheels turn visibly while yaw remains strictly 0 (zero spin-in-place)
    const parked = createInitialCarPhysics(0);
    let parkedRes = stepCarPhysics(
      parked,
      { throttle: 0, steer: 1, boost: false, handbrake: false },
      'SEDAN',
      0.05
    );
    for (let i = 0; i < 8; i += 1) {
      parkedRes = stepCarPhysics(
        parked,
        { throttle: 0, steer: 1, boost: false, handbrake: false },
        'SEDAN',
        0.05
      );
    }
    expect(parkedRes.yaw).toBe(0);
    expect(parkedRes.visualSteerAngle).toBeGreaterThan(0.35);

    // 2. Progressive turn-in + natural caster self-centering when releasing steer
    const car = createInitialCarPhysics(0);
    for (let i = 0; i < 35; i += 1) {
      stepCarPhysics(car, { throttle: 1, steer: 0, boost: false, handbrake: false }, 'SEDAN', 0.05);
    }
    const tapStep = stepCarPhysics(
      car,
      { throttle: 1, steer: 1, boost: false, handbrake: false },
      'SEDAN',
      0.03
    );
    const sustainedCar = createInitialCarPhysics(0);
    sustainedCar.speed = car.speed;
    let sustainedStep = tapStep;
    for (let i = 0; i < 12; i += 1) {
      sustainedStep = stepCarPhysics(
        sustainedCar,
        { throttle: 1, steer: 1, boost: false, handbrake: false },
        'SEDAN',
        0.03
      );
    }
    // Initial tap turns gently rather than snapping instantly to full lock
    expect(Math.abs(tapStep.yaw)).toBeLessThan(Math.abs(sustainedStep.yaw) * 0.25);
    // High-speed front wheel visual lock tapers below standstill lock
    expect(Math.abs(sustainedStep.visualSteerAngle)).toBeLessThan(parkedRes.visualSteerAngle);

    // Releasing steer self-centers steering smoothly back toward 0
    for (let i = 0; i < 20; i += 1) {
      stepCarPhysics(
        sustainedCar,
        { throttle: 1, steer: 0, boost: false, handbrake: false },
        'SEDAN',
        0.05
      );
    }
    expect(Math.abs(sustainedCar.steerSmoothed)).toBeLessThan(0.05);

    // 3. Handbrake cornering produces controlled lateral tire slip & drift, then settles cleanly
    const drifter = createInitialCarPhysics(0);
    for (let i = 0; i < 40; i += 1) {
      stepCarPhysics(
        drifter,
        { throttle: 1, steer: 0, boost: false, handbrake: false },
        'SEDAN',
        0.05
      );
    }
    let sawDrift = false;
    let maxAbsSlip = 0;
    let maxAbsLat = 0;
    for (let i = 0; i < 14; i += 1) {
      const r = stepCarPhysics(
        drifter,
        { throttle: 0.4, steer: 1, boost: false, handbrake: true },
        'SEDAN',
        0.04
      );
      if (r.isDrifting) sawDrift = true;
      maxAbsSlip = Math.max(maxAbsSlip, Math.abs(r.slipAngleRad));
      maxAbsLat = Math.max(maxAbsLat, Math.abs(r.lateralVel));
    }
    expect(sawDrift).toBe(true);
    expect(maxAbsSlip).toBeGreaterThan(0.08);
    expect(maxAbsLat).toBeGreaterThan(0.8);

    // Straightening out without handbrake settles lateral slip smoothly back to near 0
    for (let i = 0; i < 30; i += 1) {
      stepCarPhysics(
        drifter,
        { throttle: 1, steer: 0, boost: false, handbrake: false },
        'SEDAN',
        0.05
      );
    }
    expect(Math.abs(drifter.lateralVel)).toBeLessThan(0.15);
  });

  it('pulls steering off-center and reduces top speed when wheels are damaged, while undamaged cars drive straight', () => {
    const cleanCar = createInitialCarPhysics(0);
    const cleanImp = computeCarHandlingImpairment(createInitialCarDamageState());
    for (let i = 0; i < 40; i += 1) {
      stepCarPhysics(
        cleanCar,
        { throttle: 1, steer: 0, boost: false, handbrake: false },
        'SEDAN',
        0.05,
        cleanImp
      );
    }
    expect(cleanCar.yaw).toBe(0);

    let dmgState = createInitialCarDamageState();
    dmgState = evaluateCarImpact(dmgState, 13.0, 'FRONT', -0.75).nextState;
    dmgState = evaluateCarImpact(dmgState, 12.5, 'LEFT', 0.7).nextState;
    const wreckedImp = computeCarHandlingImpairment(dmgState);

    const wreckedCar = createInitialCarPhysics(0);
    for (let i = 0; i < 40; i += 1) {
      stepCarPhysics(
        wreckedCar,
        { throttle: 1, steer: 0, boost: false, handbrake: false },
        'SEDAN',
        0.05,
        wreckedImp
      );
    }
    // Hands-off straight throttle on left-damaged car drifts left (+yaw) and reaches lower speed
    expect(wreckedCar.yaw).toBeGreaterThan(0.08);
    expect(wreckedCar.speed).toBeLessThan(cleanCar.speed - 0.5);
  });

  it('keeps wheels on both Kamdag lanes when entering and leaving DU at parking speed', () => {
    const doors = [false, false, false, false];
    for (const direction of [1, -1]) {
      // Two SUVs can cross the gate in opposite directions without hitting a planter.
      // Keep left and clear the first parked SUV's bumper on the north edge.
      const z = KAMDAG.gateSouth - 2.7 - direction * 1.35;
      const yaw = -direction * Math.PI / 2;
      for (const hz of [30, 60, 120]) {
        let x = direction > 0 ? -37 : -22;
        let y = getCourtyardGroundY(x, z);
        for (let i = 0; i < 3 * hz; i++) {
          const next = x + direction * 5 / hz;
          const move = resolveCarMovement3Circle(x, z, next, z, yaw, 'SUV', y, false, doors);
          expect(move.blocked, `x=${x}, z=${z}`).toBe(false);
          const ground = getCourtyardGroundY(move.x, move.z, y);
          const step = stepVehicleVerticalPhysics(y, ground, 0, 1 / hz, 14);
          expect(step.isAirborne || step.landed).toBe(false);
          expect(Math.abs(step.groundY - ground)).toBeLessThan(.045);
          x = move.x;
          y = step.groundY;
        }
        expect(x).toBeCloseTo(direction > 0 ? -22 : -37, 4);
      }
    }
  });

  it('allows players & vehicles on higher retaining ledges to drop down cleanly with real gravity while keeping walls solid from below', () => {
    // From lower courtyard (y = 0), retaining drop wall MUST be solid
    const lowColliders = getActiveLabColliders(false, [false, false, false, false], 0, undefined, 0, COURTYARD_PARKING_LEDGE_Z);
    expect(lowColliders.some((c) => c.id === 'courtyard-retaining-south-drop')).toBe(true);

    // From upper parking lot (y = COURTYARD_PARKING_Y), retaining wall MUST NOT act as an invisible fence
    const highColliders = getActiveLabColliders(
      false,
      [false, false, false, false],
      COURTYARD_PARKING_Y,
      undefined,
      0,
      COURTYARD_PARKING_LEDGE_Z
    );
    expect(highColliders.some((c) => c.id === 'courtyard-retaining-south-drop')).toBe(false);

    // Real gravity fall physics when a car/bike drives off the parking ledge onto 0.0m lower ground
    let y = COURTYARD_PARKING_Y;
    let vy = 0;
    let wentAirborne = false;
    let landed = false;
    let impactSpeed = 0;
    for (let step = 0; step < 30; step += 1) {
      const res = stepVehicleVerticalPhysics(y, 0, vy, 0.02);
      y = res.groundY;
      vy = res.verticalVelocity;
      if (res.isAirborne) wentAirborne = true;
      if (res.landed) {
        landed = true;
        impactSpeed = res.landingImpactSpeed;
        break;
      }
    }
    expect(wentAirborne).toBe(true);
    expect(landed).toBe(true);
    expect(y).toBeCloseTo(0, 5);
    expect(vy).toBe(0);
    expect(impactSpeed).toBeGreaterThan(4.0);
  });
});
