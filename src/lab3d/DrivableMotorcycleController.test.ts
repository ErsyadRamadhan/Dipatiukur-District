import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  MOTORCYCLE_BIKE_TO_BIKE_EJECT_SPEED,
  MOTORCYCLE_BOOST_TOP_SPEED,
  MOTORCYCLE_NORMAL_TOP_SPEED,
  MOTORCYCLE_OBB_HALF_LENGTH,
  MOTORCYCLE_OBB_HALF_WIDTH,
  MOTORCYCLE_PLAYER_HIT_MIN_SPEED,
  MOTORCYCLE_REVERSE_MAX_SPEED,
  MOTORCYCLE_TRAFFIC_CRASH_MIN_SPEED,
  MOTORCYCLE_WALL_CRASH_MIN_SPEED,
  computeDismountOffset,
  computeStandingFootPlant,
  computeTwoBoneIkElbow,
  computeWorldYawFromBikeRoot,
  createInitialMotorcyclePhysics,
  evaluateBikeTransition,
  evaluateMotorcycleCrash,
  evaluateMotorcyclePlayerHit,
  getRiderSeatOffsets,
  stepMotorcyclePhysics,
  validateIncomingBikeHit,
} from './DrivableMotorcycleController';
import { resolveCarObbVsObb } from './DrivableCarController';
import {
  createOpenSourceCarManager,
  resolveCarObbAgainstWorldParkedCars,
} from './OpenSourceCarLoader';
import { resolveCarObbAgainstTraffic, type TrafficAgent } from './StreetTrafficSystem';
import {
  OPEN_SOURCE_MOTORCYCLE_URLS,
  computeNormalizedBikeScale,
  createDrivableMotorcycleVisual,
  createOpenSourceMotorcycleManager,
  createReversibleParkedBikeBatch,
  getMotorcycleAssetProfile,
  getParkedMotorcycleById,
  getParkedMotorcycles,
  resolveCarObbAgainstWorldParkedMotorcycles,
  setParkedMotorcycleTaken,
  type OpenSourceBikeVariant,
} from './OpenSourceMotorcycleLoader';
import {
  LAB_COLLIDERS,
  PARKED_BIKE_COLLIDER_IDS,
  PLAYER_RADIUS,
  findSafeDismountPosition,
  getCourtyardGroundY,
  resolvePlayerMovement,
} from './labLayout';

describe('DrivableMotorcycleController', () => {
  it('accelerates smoothly up to normal and Shift boost top speeds, then brakes and reverses', () => {
    const state = createInitialMotorcyclePhysics(0);

    // Accelerate with normal throttle for 2.5s
    let last = stepMotorcyclePhysics(
      state,
      { throttle: 1, steer: 0, boost: false, handbrake: false },
      0.05
    );
    for (let i = 0; i < 49; i += 1) {
      last = stepMotorcyclePhysics(
        state,
        { throttle: 1, steer: 0, boost: false, handbrake: false },
        0.05
      );
    }
    expect(last.speed).toBeCloseTo(MOTORCYCLE_NORMAL_TOP_SPEED, 1);
    expect(last.dz).toBeLessThan(0); // yaw=0 drives toward -Z
    expect(last.boosting).toBe(false);

    // Hold Shift boost for 1.5s -> reaches boost top speed
    for (let i = 0; i < 30; i += 1) {
      last = stepMotorcyclePhysics(
        state,
        { throttle: 1, steer: 0, boost: true, handbrake: false },
        0.05
      );
    }
    expect(last.speed).toBeCloseTo(MOTORCYCLE_BOOST_TOP_SPEED, 1);
    expect(last.boosting).toBe(true);
    expect(last.speedKmh).toBeGreaterThanOrEqual(68);

    // A hard stop still takes several seconds from boost speed.
    for (let i = 0; i < 70; i += 1) {
      if (i === 20) expect(state.speed).toBeGreaterThan(8);
      last = stepMotorcyclePhysics(
        state,
        { throttle: 0, steer: 0, boost: false, handbrake: true },
        0.05
      );
    }
    expect(last.speed).toBe(0);

    // Reverse throttle backs up cleanly up to reverse max speed
    for (let i = 0; i < 20; i += 1) {
      last = stepMotorcyclePhysics(
        state,
        { throttle: -1, steer: 0, boost: false, handbrake: false },
        0.05
      );
    }
    expect(last.speed).toBeCloseTo(MOTORCYCLE_REVERSE_MAX_SPEED, 1);
    expect(last.dz).toBeGreaterThan(0); // reverse moves toward +Z when yaw=0
    expect(last.isBraking).toBe(true);
  });

  it('prevents spinning at dead stop, leans into turns when moving, and inverts steer in reverse', () => {
    const stopped = createInitialMotorcyclePhysics(0);
    const deadStopStep = stepMotorcyclePhysics(
      stopped,
      { throttle: 0, steer: 1, boost: false, handbrake: false },
      0.05
    );
    expect(deadStopStep.yaw).toBe(0);

    // Moving forward & steering left (+1) increases yaw and leans positive (+Z = left)
    const moving = createInitialMotorcyclePhysics(0);
    moving.speed = 8.0;
    let leftStep = stepMotorcyclePhysics(
      moving,
      { throttle: 1, steer: 1, boost: false, handbrake: false },
      0.05
    );
    for (let i = 0; i < 8; i += 1) {
      leftStep = stepMotorcyclePhysics(
        moving,
        { throttle: 1, steer: 1, boost: false, handbrake: false },
        0.05
      );
    }
    expect(leftStep.yaw).toBeGreaterThan(0.2);
    expect(leftStep.leanZ).toBeGreaterThan(0.12);

    // Moving in reverse & steering left (+1) decreases yaw (realistic reverse turning)
    const reversing = createInitialMotorcyclePhysics(0);
    reversing.speed = -2.4;
    let revStep = stepMotorcyclePhysics(
      reversing,
      { throttle: -1, steer: 1, boost: false, handbrake: false },
      0.05
    );
    for (let i = 0; i < 6; i += 1) {
      revStep = stepMotorcyclePhysics(
        reversing,
        { throttle: -1, steer: 1, boost: false, handbrake: false },
        0.05
      );
    }
    expect(revStep.yaw).toBeLessThan(-0.1);
  });

  it('converts parked bikeRoot world orientation (+Z nose) into -Z-forward yaw even under rotated parents', () => {
    const parent = new THREE.Group();
    parent.rotation.y = Math.PI / 2; // rotates local +Z to world +X
    const bikeRoot = new THREE.Group();
    parent.add(bikeRoot);

    const yaw = computeWorldYawFromBikeRoot(bikeRoot);
    // Forward vector (-sin(yaw), 0, -cos(yaw)) should match world (+1, 0, 0)
    expect(-Math.sin(yaw)).toBeCloseTo(1, 4);
    expect(-Math.cos(yaw)).toBeCloseTo(0, 4);
  });

  it('computes symmetric left and right dismount positions perpendicular to bike heading', () => {
    const offsets = computeDismountOffset(10, -20, 0, 1.0);
    // Facing -Z (yaw=0): left is -X, right is +X
    expect(offsets.left.x).toBeCloseTo(9, 4);
    expect(offsets.left.z).toBeCloseTo(-20, 4);
    expect(offsets.right.x).toBeCloseTo(11, 4);
    expect(offsets.right.z).toBeCloseTo(-20, 4);

    const sportOffsets = getRiderSeatOffsets('SPORT');
    const maticOffsets = getRiderSeatOffsets('MATIC');
    const maxiOffsets = getRiderSeatOffsets('MAXI');
    const streetOffsets = getRiderSeatOffsets('STREET');
    expect(sportOffsets.torsoForwardPitch).toBeGreaterThan(maticOffsets.torsoForwardPitch);
    expect(maxiOffsets.handlebarGrip.y).toBeGreaterThan(maticOffsets.handlebarGrip.y);
    expect(sportOffsets.handlebarGrip.y).toBeLessThan(streetOffsets.handlebarGrip.y);

    // Exact 2-bone IK preserves bone lengths & bends elbow downward toward poleDir
    const shoulder = new THREE.Vector3(0.16, 1.0, 0);
    const target = new THREE.Vector3(0.29, 0.86, 0.36);
    const pole = new THREE.Vector3(0.45, -0.88, -0.18);
    const elbow = computeTwoBoneIkElbow(shoulder, target, 0.26, 0.24, pole, new THREE.Vector3());
    expect(elbow.distanceTo(shoulder)).toBeCloseTo(0.26, 4);
    expect(elbow.distanceTo(target)).toBeCloseTo(0.24, 4);
    expect(elbow.y).toBeLessThan(shoulder.y);
  });

  it('registers non-traffic parked motorcycles in global registry, skips traffic bikes, and cleans up on dispose', () => {
    const beforeCount = getParkedMotorcycles().length;
    const manager = createOpenSourceMotorcycleManager();
    const parkedRoot = new THREE.Group();
    const trafficRoot = new THREE.Group();

    manager.registerSlot({
      bikeRoot: parkedRoot,
      fallbackGroup: new THREE.Group(),
      variant: 'SCOOPY_RETRO',
      bodyHex: 0xdc2626,
      isTraffic: false,
    });
    manager.registerSlot({
      bikeRoot: trafficRoot,
      fallbackGroup: new THREE.Group(),
      variant: 'SPORT',
      bodyHex: 0x1d4ed8,
      isTraffic: true,
    });

    const registered = getParkedMotorcycles();
    expect(registered.length).toBe(beforeCount + 1);
    const added = registered.find((e) => e.bikeRoot === parkedRoot);
    expect(added).toBeDefined();
    expect(added?.taken).toBe(false);
    expect(registered.some((e) => e.bikeRoot === trafficRoot)).toBe(false);

    if (added) {
      setParkedMotorcycleTaken(added.id, true);
      expect(getParkedMotorcycles().find((e) => e.id === added.id)?.taken).toBe(true);
    }

    manager.dispose();
    expect(getParkedMotorcycles().length).toBe(beforeCount);

    // Standalone drivable visual rig mounts cleanly, has NO detached floating headlight/taillight boxes on leanPivot, and disposes cleanly
    const visual = createDrivableMotorcycleVisual('MATIC', 0x0b66e4, { active: true });
    const directMeshesOnLeanPivot = visual.leanPivot.children.filter((c) => c instanceof THREE.Mesh);
    expect(directMeshesOnLeanPivot.length).toBe(0);
    visual.setLean(0.18);
    visual.setPitch(-0.04);
    visual.setBraking(true);
    expect(visual.leanPivot.rotation.z).toBeCloseTo(0.18, 4);
    expect(visual.pitchPivot.rotation.x).toBeCloseTo(-0.04, 4);
    visual.dispose();
  });

  it('re-batches parked bike lot cleanly when a bike is taken so zero baked duplicate remains', () => {
    const lotContainer = new THREE.Group();
    const manager = createOpenSourceMotorcycleManager();
    const sharedMat = new THREE.MeshStandardMaterial({ color: 0x0b66e4 });
    const boxGeo = new THREE.BoxGeometry(0.5, 0.5, 1.5);

    const bikeRoots: THREE.Group[] = [];
    for (let i = 0; i < 3; i += 1) {
      const bikeRoot = new THREE.Group();
      bikeRoot.position.set(i * 1.5, 0, 0);
      const mesh = new THREE.Mesh(boxGeo, sharedMat);
      bikeRoot.add(mesh);
      lotContainer.add(bikeRoot);
      bikeRoots.push(bikeRoot);
      manager.registerSlot({
        bikeRoot,
        fallbackGroup: new THREE.Group(),
        variant: 'MATIC',
        bodyHex: 0x0b66e4,
        isTraffic: false,
      });
    }

    const countVisibleVertices = (root: THREE.Object3D): number => {
      let verts = 0;
      const walk = (n: THREE.Object3D) => {
        if (!n.visible) return;
        if (n instanceof THREE.Mesh && n.geometry.attributes.position) {
          verts += n.geometry.attributes.position.count;
        }
        for (const c of n.children) walk(c);
      };
      walk(root);
      return verts;
    };

    const lotBatch = createReversibleParkedBikeBatch(lotContainer, 'TestLotBikesBatch');
    const batchedThreeVerts = countVisibleVertices(lotContainer);
    expect(batchedThreeVerts).toBeGreaterThanOrEqual(boxGeo.attributes.position.count * 3);

    // Take bike #0 -> lot unbatches, hides bike #0, and re-batches remaining 2 bikes cleanly
    const entry0 = getParkedMotorcycles().find((e) => e.bikeRoot === bikeRoots[0]);
    expect(entry0).toBeDefined();
    if (entry0) {
      setParkedMotorcycleTaken(entry0.id, true);
    }
    expect(bikeRoots[0].visible).toBe(false);
    expect(countVisibleVertices(lotContainer)).toBe((batchedThreeVerts * 2) / 3);

    lotBatch.dispose();
    manager.dispose();
    boxGeo.dispose();
    sharedMat.dispose();
  });

  it('allows driving freely out of parked-bike collider zones and guarantees non-trapped dismount + overlap escape', () => {
    // Spot strictly inside photo2-foreground-bikes (x: 4.0..8.1, z: 30.8..32.9)
    const bikeX = 6.0;
    const bikeZ = 31.8;

    // Driving with PARKED_BIKE_COLLIDER_IDS moves freely both forward (-Z) and backward (+Z)
    const movedForward = resolvePlayerMovement(
      bikeX,
      bikeZ,
      bikeX,
      bikeZ - 0.6,
      0.44,
      LAB_COLLIDERS,
      true,
      [false, false, false, false],
      0,
      PARKED_BIKE_COLLIDER_IDS
    );
    expect(movedForward.z).toBeCloseTo(bikeZ - 0.6, 4);

    const movedBack = resolvePlayerMovement(
      bikeX,
      bikeZ,
      bikeX,
      bikeZ + 0.6,
      0.44,
      LAB_COLLIDERS,
      true,
      [false, false, false, false],
      0,
      PARKED_BIKE_COLLIDER_IDS
    );
    expect(movedBack.z).toBeCloseTo(bikeZ + 0.6, 4);

    // Dismounting while parked inside photo2-foreground-bikes lands strictly on clear walkable ground
    const dismountSpot = findSafeDismountPosition(
      bikeX,
      bikeZ,
      0,
      6.0,
      29.6,
      true,
      [false, false, false, false],
      0
    );
    const walkedNorth = resolvePlayerMovement(
      dismountSpot.x,
      dismountSpot.z,
      dismountSpot.x,
      dismountSpot.z - 0.5,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true
    );
    const walkedEast = resolvePlayerMovement(
      dismountSpot.x,
      dismountSpot.z,
      dismountSpot.x + 0.5,
      dismountSpot.z,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true
    );
    const maxStepDist = Math.max(
      Math.hypot(walkedNorth.x - dismountSpot.x, walkedNorth.z - dismountSpot.z),
      Math.hypot(walkedEast.x - dismountSpot.x, walkedEast.z - dismountSpot.z)
    );
    expect(maxStepDist).toBeGreaterThan(0.4);

    // A crowded street must not fling the rider back up to a Kost L2 pre-mount pose.
    const streetDismount = findSafeDismountPosition(
      -42,
      -134,
      0,
      -65.4,
      -134.05,
      true,
      [false, false, false, false],
      1.26
    );
    expect(Math.abs(getCourtyardGroundY(streetDismount.x, streetDismount.z, 1.26) - 1.26)).toBeLessThan(0.7);
    expect(streetDismount.z).toBeGreaterThan(-145);

    // Overlap-escape: even if a player starts inside an AABB, stepping toward the nearest edge escapes
    const testBox = [{ id: 'box', minX: 0, maxX: 4, minZ: 0, maxZ: 4 }];
    const escaped = resolvePlayerMovement(0.5, 2.0, 0.1, 2.0, 0.34, testBox);
    expect(escaped.x).toBeCloseTo(0.1, 4);
  });

  it('clamps all 5 motorcycle variants to realistic 1:1 human-scale width and mirror height', () => {
    const oversizedStylizedBox = { x: 3.8, y: 3.4, z: 4.2 };
    const variants: OpenSourceBikeVariant[] = ['MATIC', 'MAXI', 'SCOOPY_RETRO', 'SPORT', 'STREET'];
    for (const v of variants) {
      const { sx, sy, sz } = computeNormalizedBikeScale(oversizedStylizedBox, v);
      const finalW = oversizedStylizedBox.x * sx;
      const finalH = oversizedStylizedBox.y * sy;
      const finalL = oversizedStylizedBox.z * sz;
      expect(finalW).toBeLessThanOrEqual(0.7401);
      expect(finalH).toBeLessThanOrEqual(1.1401);
      expect(finalL).toBeGreaterThanOrEqual(1.55);
      expect(finalL).toBeLessThanOrEqual(1.77);
    }
  });

  it('ejects the rider on blunt high-speed wall or traffic collisions while ignoring gentle low-speed bumps', () => {
    // Low-speed parking bump does not throw the rider off
    expect(
      evaluateMotorcycleCrash({
        preCrashSpeed: 3.5,
        intendedDist: 0.18,
        actualDist: 0,
        hitTraffic: false,
        hitIndoorWall: false,
      }).shouldFallOff
    ).toBe(false);

    // Glancing slide along a wall at speed (actualDist keeps >50% of intended) does not eject
    expect(
      evaluateMotorcycleCrash({
        preCrashSpeed: 10,
        intendedDist: 0.5,
        actualDist: 0.35,
        hitTraffic: false,
        hitIndoorWall: false,
      }).shouldFallOff
    ).toBe(false);

    // Blunt high-speed wall crash ejects rider with clamped HP damage
    const wallCrash = evaluateMotorcycleCrash({
      preCrashSpeed: MOTORCYCLE_WALL_CRASH_MIN_SPEED + 4.0,
      intendedDist: 0.5,
      actualDist: 0.04,
      hitTraffic: false,
      hitIndoorWall: false,
    });
    expect(wallCrash.shouldFallOff).toBe(true);
    expect(wallCrash.isTrafficCrash).toBe(false);
    expect(wallCrash.damage).toBeGreaterThanOrEqual(14);
    expect(wallCrash.damage).toBeLessThanOrEqual(58);
    expect(wallCrash.throwSpeed).toBeGreaterThanOrEqual(2.8);

    // Street traffic impact ejects rider at lower speed threshold
    const trafficCrash = evaluateMotorcycleCrash({
      preCrashSpeed: MOTORCYCLE_TRAFFIC_CRASH_MIN_SPEED + 3.0,
      intendedDist: 0.4,
      actualDist: 0.25,
      hitTraffic: true,
      hitIndoorWall: false,
    });
    expect(trafficCrash.shouldFallOff).toBe(true);
    expect(trafficCrash.isTrafficCrash).toBe(true);
    expect(trafficCrash.damage).toBeGreaterThanOrEqual(14);
    expect(trafficCrash.damage).toBeLessThanOrEqual(62);
  });

  it('assigns deterministic scopePrefix parked bike IDs across separate manager lifecycles and keeps setParkedMotorcycleTaken idempotent', () => {
    const makePair = () => {
      const mgr = createOpenSourceMotorcycleManager('testlot');
      const r1 = new THREE.Group();
      const r2 = new THREE.Group();
      mgr.registerSlot({
        bikeRoot: r1,
        fallbackGroup: new THREE.Group(),
        variant: 'MATIC',
        bodyHex: 0x1e3a8a,
      });
      mgr.registerSlot({
        bikeRoot: r2,
        fallbackGroup: new THREE.Group(),
        variant: 'SPORT',
        bodyHex: 0xdc2626,
      });
      return { mgr, r1, r2 };
    };

    const first = makePair();
    expect(getParkedMotorcycleById('testlot-1')?.bikeRoot).toBe(first.r1);
    expect(getParkedMotorcycleById('testlot-2')?.bikeRoot).toBe(first.r2);

    let rebuildCalls = 0;
    const entry1 = getParkedMotorcycleById('testlot-1');
    if (entry1) {
      entry1.onTakenChanged = () => {
        rebuildCalls += 1;
      };
    }
    setParkedMotorcycleTaken('testlot-1', true);
    setParkedMotorcycleTaken('testlot-1', true); // idempotent second call must not rebuild
    expect(rebuildCalls).toBe(1);
    expect(first.r1.visible).toBe(false);

    first.mgr.dispose();

    // Second lifecycle (simulating reload or peer client) produces identical IDs
    const second = makePair();
    expect(getParkedMotorcycleById('testlot-1')?.bikeRoot).toBe(second.r1);
    expect(getParkedMotorcycleById('testlot-2')?.bikeRoot).toBe(second.r2);
    second.mgr.dispose();
  });

  it('evaluates motorcycle-vs-player hits and validates incoming remote bike hits safely', () => {
    const cooldowns = new Map<string, number>();

    // Below minimum speed: no hit
    expect(
      evaluateMotorcyclePlayerHit({
        bikeX: 0,
        bikeY: 0,
        bikeZ: 0,
        bikeYaw: 0,
        bikeSpeed: MOTORCYCLE_PLAYER_HIT_MIN_SPEED - 0.5,
        candidates: [
          { playerId: 'p1', x: 0, y: 0, z: -0.5, wasted: false, seatedPcId: null, ridingBike: false },
        ],
        lastHitByTarget: cooldowns,
        nowMs: 5000,
      })
    ).toBeNull();

    // Skips wasted and seated players, hits live pedestrian within radius
    const footHit = evaluateMotorcyclePlayerHit({
      bikeX: 0,
      bikeY: 0,
      bikeZ: 0,
      bikeYaw: 0,
      bikeSpeed: 10.5,
      candidates: [
        { playerId: 'p-wasted', x: 0, y: 0, z: -0.2, wasted: true, seatedPcId: null, ridingBike: false },
        { playerId: 'p-seated', x: 0, y: 0, z: -0.2, wasted: false, seatedPcId: 'PC-01', ridingBike: false },
        { playerId: 'p-live', x: 0.2, y: 0, z: -0.7, wasted: false, seatedPcId: null, ridingBike: false },
      ],
      lastHitByTarget: cooldowns,
      nowMs: 5000,
    });
    expect(footHit).not.toBeNull();
    expect(footHit?.targetId).toBe('p-live');
    expect(footHit?.damage).toBeGreaterThanOrEqual(12);
    expect(footHit?.riderShouldCrash).toBe(false);

    // Cooldown prevents immediate double-hit
    cooldowns.set('p-live', 5000);
    expect(
      evaluateMotorcyclePlayerHit({
        bikeX: 0,
        bikeY: 0,
        bikeZ: 0,
        bikeYaw: 0,
        bikeSpeed: 10.5,
        candidates: [
          { playerId: 'p-live', x: 0.2, y: 0, z: -0.7, wasted: false, seatedPcId: null, ridingBike: false },
        ],
        lastHitByTarget: cooldowns,
        nowMs: 5400,
      })
    ).toBeNull();

    // High-speed bike-vs-bike collision triggers mutual riderShouldCrash
    const bikeVsBike = evaluateMotorcyclePlayerHit({
      bikeX: 0,
      bikeY: 0,
      bikeZ: 0,
      bikeYaw: 0,
      bikeSpeed: MOTORCYCLE_BIKE_TO_BIKE_EJECT_SPEED + 2.0,
      candidates: [
        { playerId: 'p-biker', x: 0, y: 0, z: -1.1, wasted: false, seatedPcId: null, ridingBike: true },
      ],
      lastHitByTarget: new Map(),
      nowMs: 8000,
    });
    expect(bikeVsBike?.targetRidingBike).toBe(true);
    expect(bikeVsBike?.riderShouldCrash).toBe(true);

    // Incoming hit validation: rejects wrong target, far distance, or cooldown; clamps damage
    const validHit = validateIncomingBikeHit(
      {
        eventId: 'h1',
        rider_id: 'rider-1',
        rider_name: 'Ersyad',
        target_id: 'me',
        speed: 12,
        damage: 999,
        dir_x: 0,
        dir_z: -2,
        impact_pos: { x: 1, y: 1, z: 1 },
        rider_bike_id: 'courtyard-1',
        sent_at: Date.now(),
      },
      { x: 2, y: 1.66, z: 1.5 },
      'me',
      false,
      0,
      5000
    );
    expect(validHit.accepted).toBe(true);
    expect(validHit.damage).toBe(70);
    expect(validHit.dirZ).toBeCloseTo(-1, 4);

    // Rejects spoofed far-away hit
    const farHit = validateIncomingBikeHit(
      {
        eventId: 'h2',
        rider_id: 'rider-1',
        rider_name: 'Ersyad',
        target_id: 'me',
        speed: 12,
        damage: 30,
        dir_x: 0,
        dir_z: -1,
        impact_pos: { x: 80, y: 1, z: 80 },
        rider_bike_id: 'courtyard-1',
        sent_at: Date.now(),
      },
      { x: 0, y: 1.66, z: 0 },
      'me',
      false,
      0,
      5000
    );
    expect(farHit.accepted).toBe(false);
  });

  it('keeps motorcycles 100% solid against parked world cars, re-parked cars, and traffic cars via exact 2D OBB SAT', () => {
    // 1. Motorcycle riding straight into the side of a parked sedan (yaw = 0, halfLen = 2.18, halfWidth = 0.92)
    // Bike facing -X (yaw = Math.PI / 2) at x = 1.4 -> front wheel reaches x = 1.4 - 0.88 = 0.52 (inside car's right door at x = 0.92!)
    const sideRes = resolveCarObbVsObb(
      {
        x: 1.4,
        z: 0,
        yaw: Math.PI / 2,
        halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
        halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
      },
      { x: 0, z: 0, yaw: 0, halfWidth: 0.92, halfLength: 2.18 }
    );
    expect(sideRes.hit).toBe(true);
    // Pushed out so front wheel clears car's x = 0.92 door flush (>= 0.92 + 0.88 = 1.80)
    expect(1.4 + sideRes.pushX).toBeGreaterThanOrEqual(0.92 + MOTORCYCLE_OBB_HALF_LENGTH - 0.01);

    // 2. Static world parked car registered in OpenSourceCarManager
    const carMgr = createOpenSourceCarManager('test-bike-vs-car');
    const carRoot = new THREE.Group();
    carRoot.position.set(25, 0, -15);
    carRoot.rotation.y = Math.PI / 4; // 45-deg parked car
    const fb = new THREE.Group();
    carRoot.add(fb);
    carMgr.registerSlot({
      carRoot,
      fallbackGroup: fb,
      variant: 'SUV',
      bodyHex: 0x334155,
      targetLength: 4.6,
      crashId: 'test-parked-suv-bike-obb',
    });

    const parkedHit = resolveCarObbAgainstWorldParkedCars(
      {
        x: 25.4,
        z: -15.4,
        yaw: 0,
        halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
        halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
      },
      resolveCarObbVsObb
    );
    expect(parkedHit.blocked).toBe(true);
    expect(parkedHit.hitCarId).toBe('test-parked-suv-bike-obb');
    // Post-resolution re-check must have zero overlap
    const recheck = resolveCarObbAgainstWorldParkedCars(
      {
        x: parkedHit.x,
        z: parkedHit.z,
        yaw: 0,
        halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
        halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
      },
      resolveCarObbVsObb
    );
    expect(recheck.blocked).toBe(false);
    carMgr.dispose();

    // 3. Moving traffic car via resolveCarObbAgainstTraffic (bike nose into traffic rear bumper)
    const trafficRoot = new THREE.Group();
    trafficRoot.position.set(-40, 0, -30);
    trafficRoot.rotation.y = 0; // faces +Z
    const fakeAgent = {
      id: 't-car-1',
      kind: 'CAR',
      root: trafficRoot,
      pitchGroup: trafficRoot,
      brakeLights: [],
      wheels: [],
      laneX: -40,
      dirZ: 1,
      minZ: -100,
      maxZ: 100,
      cruiseSpeed: 6,
      currentSpeed: 6,
      halfWidth: 0.92,
      halfLength: 2.15,
      hornCooldownSec: 0,
      blockedTimeSec: 0,
      pitchRad: 0,
      vibPhase: 0,
    } as TrafficAgent;

    // Bike approaching from rear (-Z side of traffic car at z = -32.6 -> front wheel at z = -32.6 + 0.88 = -31.72 inside car's -32.15 bumper)
    const trafficRes = resolveCarObbAgainstTraffic(
      {
        x: -40,
        z: -32.6,
        yaw: Math.PI, // faces +Z
        halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
        halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
      },
      0,
      [fakeAgent]
    );
    expect(trafficRes.blocked).toBe(true);
    expect(trafficRes.z).toBeLessThanOrEqual(-30 - 2.15 - MOTORCYCLE_OBB_HALF_LENGTH + 0.01);
  });

  it('blocks both player cars and player motorcycles from clipping into static parked NPC motorcycles', () => {
    const bikeMgr = createOpenSourceMotorcycleManager('test-static-parked-bike-obb');
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(18, 0, -22);
    bikeRoot.rotation.y = Math.PI / 6;
    const fb = new THREE.Group();
    bikeRoot.add(fb);
    bikeMgr.registerSlot({
      bikeRoot,
      fallbackGroup: fb,
      variant: 'MATIC',
      bodyHex: 0x1e3a8a,
    });

    // 1. Player car OBB overlapping static parked NPC motorcycle -> cleanly pushed out
    const carHit = resolveCarObbAgainstWorldParkedMotorcycles(
      { x: 18.5, z: -22.2, yaw: 0, halfWidth: 0.92, halfLength: 2.18 },
      resolveCarObbVsObb,
      0
    );
    expect(carHit.blocked).toBe(true);
    expect(carHit.hitBikeId).toBeTruthy();
    const carRecheck = resolveCarObbAgainstWorldParkedMotorcycles(
      { x: carHit.x, z: carHit.z, yaw: 0, halfWidth: 0.92, halfLength: 2.18 },
      resolveCarObbVsObb,
      0
    );
    expect(carRecheck.blocked).toBe(false);

    // 2. Player motorcycle OBB overlapping static parked NPC motorcycle -> cleanly pushed out
    const bikeHit = resolveCarObbAgainstWorldParkedMotorcycles(
      {
        x: 18.2,
        z: -22.1,
        yaw: 0,
        halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
        halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
      },
      resolveCarObbVsObb,
      0
    );
    expect(bikeHit.blocked).toBe(true);
    const bikeRecheck = resolveCarObbAgainstWorldParkedMotorcycles(
      {
        x: bikeHit.x,
        z: bikeHit.z,
        yaw: 0,
        halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
        halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
      },
      resolveCarObbVsObb,
      0
    );
    expect(bikeRecheck.blocked).toBe(false);

    // 3. Taken or hidden parked motorcycle is skipped (no invisible wall)
    setParkedMotorcycleTaken(carHit.hitBikeId!, true);
    const takenCheck = resolveCarObbAgainstWorldParkedMotorcycles(
      { x: 18.0, z: -22.0, yaw: 0, halfWidth: 0.92, halfLength: 2.18 },
      resolveCarObbVsObb,
      0
    );
    expect(takenCheck.blocked).toBe(false);

    bikeMgr.dispose();
  });

  it('animates fallen motorcycle lift-and-remount smoothly without snapping or NaNs', () => {
    const start = evaluateBikeTransition({
      mode: 'LIFT_AND_MOUNT',
      elapsedSec: 0,
      durationSec: 1.12,
      fromTipRad: 1.24,
      side: -1,
    });
    expect(start.phase).toBe('LIFTING');
    expect(start.done).toBe(false);
    expect(start.bikeLeanRad).toBeCloseTo(1.24, 3);
    expect(start.bikeLiftY).toBeGreaterThan(0.1);
    expect(start.legSwingArc).toBe(0);

    const midLift = evaluateBikeTransition({
      mode: 'LIFT_AND_MOUNT',
      elapsedSec: 0.3,
      durationSec: 1.12,
      fromTipRad: 1.24,
      side: -1,
    });
    expect(midLift.phase).toBe('LIFTING');
    expect(midLift.torsoBend).toBeGreaterThan(0.3);
    expect(midLift.bikeLeanRad).toBeLessThan(1.2);
    expect(midLift.bikeLeanRad).toBeGreaterThan(0.1);

    const midSwing = evaluateBikeTransition({
      mode: 'LIFT_AND_MOUNT',
      elapsedSec: 0.85,
      durationSec: 1.12,
      fromTipRad: 1.24,
      side: -1,
    });
    expect(midSwing.phase).toBe('MOUNTING');
    expect(Math.abs(midSwing.bikeLeanRad)).toBeLessThan(0.15);
    expect(midSwing.legSwingArc).toBeGreaterThan(0.5);

    const end = evaluateBikeTransition({
      mode: 'LIFT_AND_MOUNT',
      elapsedSec: 1.12,
      durationSec: 1.12,
      fromTipRad: 1.24,
      side: -1,
    });
    expect(end.done).toBe(true);
    expect(end.bikeLeanRad).toBeCloseTo(0, 4);
    expect(end.riderSideOffset).toBeCloseTo(0, 4);
    expect(end.gripReach).toBeCloseTo(1, 4);
    expect(Number.isFinite(end.bikeLiftY)).toBe(true);
    expect(Number.isFinite(end.riderLiftY)).toBe(true);
  });

  it('animates upright parked mount, kickstand dismount, and dynamic standing foot plant', () => {
    const mountMid = evaluateBikeTransition({
      mode: 'MOUNT',
      elapsedSec: 0.31,
      durationSec: 0.62,
      fromTipRad: 0.085,
      side: -1,
    });
    expect(mountMid.phase).toBe('MOUNTING');
    expect(mountMid.legSwingArc).toBeGreaterThan(0.95);
    expect(mountMid.riderSideOffset).toBeLessThan(0);

    const mountEnd = evaluateBikeTransition({
      mode: 'MOUNT',
      elapsedSec: 0.62,
      durationSec: 0.62,
      fromTipRad: 0.085,
      side: -1,
    });
    expect(mountEnd.done).toBe(true);
    expect(mountEnd.bikeLeanRad).toBeCloseTo(0, 4);
    expect(mountEnd.riderSideOffset).toBeCloseTo(0, 4);

    const dismountMid = evaluateBikeTransition({
      mode: 'DISMOUNT',
      elapsedSec: 0.21,
      durationSec: 0.42,
      fromTipRad: 0,
      side: -1,
    });
    expect(dismountMid.phase).toBe('DISMOUNTING');
    expect(dismountMid.legSwingArc).toBeGreaterThan(0.95);
    expect(dismountMid.gripReach).toBeLessThan(0.1);

    const dismountEnd = evaluateBikeTransition({
      mode: 'DISMOUNT',
      elapsedSec: 0.42,
      durationSec: 0.42,
      fromTipRad: 0,
      side: -1,
    });
    expect(dismountEnd.done).toBe(true);
    expect(dismountEnd.bikeLeanRad).toBeCloseTo(0.085, 4);
    expect(Math.abs(dismountEnd.riderSideOffset)).toBeGreaterThan(0.6);
    expect(dismountEnd.gripReach).toBeCloseTo(0, 4);

    // Left foot plants on asphalt at 0 m/s, transitions smoothly around 1.5 m/s, and tucks at cruising speed
    expect(computeStandingFootPlant(0)).toBe(1);
    const midFoot = computeStandingFootPlant(1.5);
    expect(midFoot).toBeGreaterThan(0.1);
    expect(midFoot).toBeLessThan(0.9);
    expect(computeStandingFootPlant(3.2)).toBe(0);
  });

  it('aligns rider handlebar grips within 3.5cm of real GLB handlebars and within natural arm reach on all 5 variants', async () => {
    const fsMod = (await import(/* @vite-ignore */ 'node:' + 'fs')) as {
      readFileSync: (p: string) => Uint8Array;
    };
    const pathMod = (await import(/* @vite-ignore */ 'node:' + 'path')) as {
      resolve: (...parts: string[]) => string;
    };
    const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();

    const g = globalThis as unknown as {
      createImageBitmap?: () => Promise<{ width: number; height: number; close: () => void }>;
    };
    const prevCreateImageBitmap = g.createImageBitmap;
    g.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });

    const loader = new GLTFLoader();
    const parseGlb = (relPath: string): Promise<{ scene: THREE.Group }> => {
      const absPath = pathMod.resolve(cwd, relPath);
      const buf = fsMod.readFileSync(absPath);
      const copy = new Uint8Array(buf.byteLength);
      copy.set(buf);
      return new Promise((resolve, reject) => loader.parse(copy.buffer, '', resolve, reject));
    };

    try {
      const variantSpecs: Array<{
        variant: OpenSourceBikeVariant;
        gripYMin: number;
        gripYMax: number;
      }> = [
        { variant: 'MATIC', gripYMin: 0.82, gripYMax: 0.91 },
        { variant: 'MAXI', gripYMin: 0.87, gripYMax: 0.96 },
        { variant: 'SCOOPY_RETRO', gripYMin: 0.88, gripYMax: 1.01 },
        { variant: 'SPORT', gripYMin: 0.66, gripYMax: 0.76 },
        { variant: 'STREET', gripYMin: 0.82, gripYMax: 0.91 },
      ];

      const glbCache = new Map<string, THREE.Group>();
      for (const spec of variantSpecs) {
        const profile = getMotorcycleAssetProfile(spec.variant);
        const relFile = `public${OPEN_SOURCE_MOTORCYCLE_URLS[profile.key]}`;
        let template = glbCache.get(relFile);
        if (!template) {
          template = (await parseGlb(relFile)).scene;
          glbCache.set(relFile, template);
        }

        const root = new THREE.Group();
        const visualGroup = new THREE.Group();
        visualGroup.rotation.y = Math.PI;
        root.add(visualGroup);

        const aligned = new THREE.Group();
        aligned.rotation.y = profile.alignYaw;
        aligned.add(template.clone(true));
        aligned.updateMatrixWorld(true);

        const rawBox = new THREE.Box3().setFromObject(aligned);
        const rawSize = new THREE.Vector3();
        const rawCenter = new THREE.Vector3();
        rawBox.getSize(rawSize);
        rawBox.getCenter(rawCenter);
        const { sx, sy, sz } = computeNormalizedBikeScale(rawSize, spec.variant);

        const scaleGroup = new THREE.Group();
        scaleGroup.add(aligned);
        scaleGroup.scale.set(sx, sy, sz);
        scaleGroup.position.set(-rawCenter.x * sx, -rawBox.min.y * sy, -rawCenter.z * sz);
        visualGroup.add(scaleGroup);
        root.updateMatrixWorld(true);

        const finalBox = new THREE.Box3().setFromObject(root);
        const finalW = finalBox.max.x - finalBox.min.x;
        const finalL = finalBox.max.z - finalBox.min.z;

        // Guard against swapped X/Z scale bug on ±PI/2 motorcycles
        expect(Math.abs(finalL - profile.targetLength)).toBeLessThan(0.02);
        expect(finalW).toBeLessThanOrEqual(profile.maxWidth + 0.01);
        expect(finalW).toBeLessThan(finalL);

        const v = new THREE.Vector3();
        const rightGripPts: Array<{ x: number; y: number; z: number }> = [];
        root.traverse((o) => {
          if (!(o instanceof THREE.Mesh) || !o.geometry?.attributes?.position) return;
          const pos = o.geometry.attributes.position;
          for (let i = 0; i < pos.count; i += 1) {
            v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
            if (
              v.x > 0.16 &&
              v.y >= spec.gripYMin &&
              v.y <= spec.gripYMax &&
              v.z < 0.05 &&
              v.z > -0.55
            ) {
              rightGripPts.push({ x: v.x, y: v.y, z: v.z });
            }
          }
        });
        expect(rightGripPts.length).toBeGreaterThan(10);
        const maxX = Math.max(...rightGripPts.map((pt) => pt.x));
        const sleeve = rightGripPts.filter((pt) => pt.x >= maxX - 0.1);
        const gx = sleeve.reduce((s, pt) => s + pt.x, 0) / sleeve.length;
        const gy = sleeve.reduce((s, pt) => s + pt.y, 0) / sleeve.length;
        const gz = sleeve.reduce((s, pt) => s + pt.z, 0) / sleeve.length;

        const configured = getRiderSeatOffsets(spec.variant).handlebarGrip;
        const err3d = Math.hypot(configured.x - gx, configured.y - gy, configured.z - gz);
        expect(err3d).toBeLessThan(0.035);
      }

      // Verify both male (1.66m) and female (1.60m) RPM avatars reach every bike grip with natural elbow bend
      for (const [avRel, targetH] of [
        ['public/models/avatars/technician-male.glb', 1.66],
        ['public/models/avatars/technician-female.glb', 1.6],
      ] as const) {
        const avGltf = await parseGlb(avRel);
        for (const { variant } of variantSpecs) {
          const seat = getRiderSeatOffsets(variant);
          const entryRoot = new THREE.Group();
          const bodyGroup = new THREE.Group();
          entryRoot.add(bodyGroup);
          const model = avGltf.scene.clone(true);
          model.updateMatrixWorld(true);
          const mbox = new THREE.Box3().setFromObject(model);
          const scale = targetH / (mbox.max.y - mbox.min.y);
          const holder = new THREE.Group();
          holder.rotation.y = Math.PI;
          holder.scale.setScalar(scale);
          holder.position.y = -mbox.min.y * scale;
          holder.add(model);
          bodyGroup.add(holder);

          const hips = model.getObjectByName('Hips')!;
          const spine = model.getObjectByName('Spine')!;
          const spine1 = model.getObjectByName('Spine1')!;
          const rArm = model.getObjectByName('RightArm')!;
          const rFore = model.getObjectByName('RightForeArm')!;
          const rHand = model.getObjectByName('RightHand')!;
          const rMid1 = model.getObjectByName('RightHandMiddle1')!;

          bodyGroup.position.set(0, seat.saddleOffsetY, seat.saddleBackZ);
          hips.position.y = hips.position.y - 0.34;
          hips.rotation.set(0.08, 0, 0);
          spine.rotation.set(seat.torsoForwardPitch * 0.65, 0, 0);
          spine1.rotation.set(seat.torsoForwardPitch * 0.45, 0, 0);
          entryRoot.updateMatrixWorld(true);

          const pSh = new THREE.Vector3();
          const pEl = new THREE.Vector3();
          const pWr = new THREE.Vector3();
          const pMd = new THREE.Vector3();
          rArm.getWorldPosition(pSh);
          rFore.getWorldPosition(pEl);
          rHand.getWorldPosition(pWr);
          rMid1.getWorldPosition(pMd);

          const maxArmReach = pSh.distanceTo(pEl) + pEl.distanceTo(pWr);
          const palmLen = pWr.distanceTo(pMd);
          const gripWorld = new THREE.Vector3(
            seat.handlebarGrip.x,
            seat.handlebarGrip.y,
            seat.handlebarGrip.z
          );
          const shToWristTarget = Math.max(0.05, gripWorld.distanceTo(pSh) - palmLen * 0.82);
          expect(shToWristTarget / maxArmReach).toBeLessThanOrEqual(0.94);
        }
      }
    } finally {
      g.createImageBitmap = prevCreateImageBitmap;
    }
  });
});
