import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  computeBikeCrashDamage,
  computeVehicleHitDamage,
  evaluateCorridorOpenness,
  evaluatePlayerVehicleImpact,
  knockDownTrafficMotorcyclist,
  resolveCarObbAgainstTraffic,
  resolveNpcAgainstTraffic,
  resolvePlayerAgainstTraffic,
  seatTrafficAgentOnGround,
  stepStreetTraffic,
  type TrafficAgent,
  type TrafficRiderState,
  type TrafficVehicleObstacle,
} from './StreetTrafficSystem';
import { resolveCarObbVsObb } from './DrivableCarController';
import { TrafficAudioEngine } from '../audio/trafficAudio';
import { RemoteAvatarManager } from './RemoteAvatarManager';
import { buildCourtyardLivingWorld } from './CourtyardLivingWorld';
import { buildUnikommartAlfamart } from './UnikommartBuilder';
import { buildUnikomMiracleBuilding } from './UnikomMiracleBuilder';
import { DIPATI_UKUR_SHIFT_X, MIRACLE_COURTYARD_BOUNDS } from './labLayout';

function makeTrafficAgent(overrides: Partial<TrafficAgent> = {}): TrafficAgent {
  const root = new THREE.Group();
  const pitchGroup = new THREE.Group();
  root.add(pitchGroup);

  const brakeLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.1, 0.05),
    new THREE.MeshBasicMaterial({ color: 0xff0000 })
  );
  brakeLight.visible = false;
  pitchGroup.add(brakeLight);

  const wheel = new THREE.Group();
  pitchGroup.add(wheel);

  const agent: TrafficAgent = {
    id: 'car-1',
    kind: 'CAR',
    root,
    pitchGroup,
    brakeLights: [brakeLight],
    wheels: [wheel],
    laneX: -36.5,
    dirZ: 1,
    minZ: -120,
    maxZ: 120,
    cruiseSpeed: 10,
    currentSpeed: 10,
    halfWidth: 1.0,
    halfLength: 2.2,
    hornCooldownSec: 0,
    blockedTimeSec: 0,
    pitchRad: 0,
    vibPhase: 0,
    ...overrides,
  };
  return agent;
}

describe('StreetTrafficSystem', () => {
  it('brakes for a blocking player, lights brake lights & native GLB brakeMaterial, emits horn, and stops trailing convoy vehicle cleanly', () => {
    const brakeMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      emissive: 0xff1111,
      emissiveIntensity: 0.45,
    });
    const lead = makeTrafficAgent({ id: 'lead-car', currentSpeed: 9, cruiseSpeed: 9, brakeMaterial });
    lead.root.position.set(-36.5, 0, -8);

    const trailing = makeTrafficAgent({
      id: 'trail-motor',
      kind: 'MOTOR',
      currentSpeed: 9,
      cruiseSpeed: 9,
      halfLength: 1.1,
    });
    trailing.root.position.set(-36.5, 0, -18);

    const agents = [lead, trailing];

    let sawHorn = false;
    for (let i = 0; i < 45; i++) {
      const res = stepStreetTraffic(agents, 1 / 30, {
        x: -36.5,
        groundY: 0,
        z: 1,
        isRagdoll: false,
      });
      if (res.horns.length > 0) {
        sawHorn = true;
      }
    }

    expect(lead.currentSpeed).toBeLessThan(1.5);
    expect(lead.brakeLights?.[0].visible).toBe(true);
    expect(brakeMaterial.emissiveIntensity).toBeGreaterThan(3.0);
    expect(sawHorn).toBe(true);
    expect(trailing.currentSpeed).toBeLessThan(3.0);
    expect(trailing.root.position.z).toBeLessThan(
      lead.root.position.z - (lead.halfLength + trailing.halfLength)
    );
    expect(lead.wheels![0].rotation.x).toBeGreaterThan(0);

    // Clear road ahead restores cruising taillight intensity
    stepStreetTraffic([lead], 1 / 30);
    expect(brakeMaterial.emissiveIntensity).toBeCloseTo(0.45, 2);
  });

  it('prevents wrap-around teleport overlap when another vehicle occupies the lane wrap destination', () => {
    const blocker = makeTrafficAgent({ id: 'blocker', currentSpeed: 0, cruiseSpeed: 0 });
    blocker.root.position.set(-36.5, 0, -120);

    const wrapping = makeTrafficAgent({ id: 'wrapping', currentSpeed: 10, cruiseSpeed: 10 });
    wrapping.root.position.set(-36.5, 0, 119.9);

    stepStreetTraffic([blocker, wrapping], 0.05);
    // Wrapping car must hold at boundary instead of teleporting inside blocker at z=-120
    expect(wrapping.root.position.z).toBeGreaterThan(100);
    expect(wrapping.currentSpeed).toBe(0);
  });

  it('emits a TrafficHitEvent with exterior pushOut coordinates and urgent horn at >= 2.2 m/s', () => {
    const car = makeTrafficAgent({ id: 'speed-car', currentSpeed: 9, cruiseSpeed: 9 });
    car.root.position.set(-36.5, 0, 0);

    const res = stepStreetTraffic([car], 1 / 60, {
      x: -36.5,
      groundY: 0,
      z: 1.4,
      isRagdoll: false,
    });

    expect(res.hit).not.toBeNull();
    expect(res.hit!.hitZone).toBe('FRONT_CENTER');
    expect(res.hit!.impactVelZ).toBeGreaterThan(5.0);
    expect(res.hit!.impactVelZ).toBeLessThan(8.5);
    expect(Math.abs(res.hit!.impactVelX)).toBeLessThanOrEqual(2.1);
    expect(res.hit!.speed).toBeGreaterThanOrEqual(2.2);
    expect(res.hit!.pushOutZ).toBeGreaterThan(car.halfLength);
    expect(res.horns.some((h) => h.urgent)).toBe(true);

    // Motorcycle hit produces an even gentler realistic knockdown
    const motor = makeTrafficAgent({
      id: 'speed-motor',
      kind: 'MOTOR',
      currentSpeed: 9,
      cruiseSpeed: 9,
      halfWidth: 0.44,
      halfLength: 0.98,
    });
    motor.root.position.set(-36.5, 0, 0);
    const mRes = stepStreetTraffic([motor], 1 / 60, {
      x: -36.5,
      groundY: 0,
      z: 0.8,
      isRagdoll: false,
    });
    expect(mRes.hit).not.toBeNull();
    expect(mRes.hit!.isCar).toBe(false);
    expect(mRes.hit!.hitZone).toBe('FRONT_CENTER');
    expect(mRes.hit!.impactVelZ).toBeGreaterThan(3.5);
    expect(mRes.hit!.impactVelZ).toBeLessThan(res.hit!.impactVelZ);
  });

  it('swerves left or right around a persistently blocking player within road curbs and merges back to lane', () => {
    const car = makeTrafficAgent({
      id: 'patient-car',
      kind: 'CAR',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 5.8,
      currentSpeed: 5.8,
      halfWidth: 0.92,
      halfLength: 2.15,
    });
    car.root.position.set(-36.5, 0, -10);

    let enteredAvoid = false;
    let maxLateralDeviation = 0;
    const player = { x: -36.5, groundY: 0, z: 0, isRagdoll: false };

    for (let step = 0; step < 320; step += 1) {
      stepStreetTraffic([car], 1 / 30, player);
      if (car.maneuver === 'AVOID_PLAYER') {
        enteredAvoid = true;
      }
      maxLateralDeviation = Math.max(maxLateralDeviation, Math.abs(car.root.position.x - car.laneX));
      // Must never drive onto West or East sidewalk curbs
      expect(car.root.position.x - car.halfWidth).toBeGreaterThanOrEqual(-43.05);
      expect(car.root.position.x + car.halfWidth).toBeLessThanOrEqual(-33.95);
    }

    expect(enteredAvoid).toBe(true);
    expect(maxLateralDeviation).toBeGreaterThan(1.2);
    // Vehicle cleanly passed the blocking player and returned close to its home lane
    expect(car.root.position.z).toBeGreaterThan(player.z + car.halfLength + 2.0);
    expect(Math.abs(car.root.position.x - car.laneX)).toBeLessThan(0.4);
  });

  it('allows fast motorcycles to overtake slower vehicles ahead with banking lean and merge back cleanly', () => {
    const slowAngkot = makeTrafficAgent({
      id: 'slow-angkot',
      kind: 'ANGKOT',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 4.8,
      currentSpeed: 4.8,
      halfWidth: 0.9,
      halfLength: 2.15,
    });
    slowAngkot.root.position.set(-36.5, 0, 12);

    const fastMotor = makeTrafficAgent({
      id: 'fast-motor',
      kind: 'MOTOR',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 8.8,
      currentSpeed: 8.8,
      halfWidth: 0.44,
      halfLength: 0.98,
    });
    fastMotor.root.position.set(-36.5, 0, 1);

    let sawOvertake = false;
    let maxLean = 0;
    let maxLateralShift = 0;

    for (let step = 0; step < 240; step += 1) {
      stepStreetTraffic([slowAngkot, fastMotor], 1 / 30);
      if (fastMotor.maneuver === 'OVERTAKE') {
        sawOvertake = true;
      }
      maxLean = Math.max(maxLean, Math.abs(fastMotor.rollRad ?? 0));
      maxLateralShift = Math.max(
        maxLateralShift,
        Math.abs(fastMotor.root.position.x - fastMotor.laneX)
      );
    }

    expect(sawOvertake).toBe(true);
    expect(maxLateralShift).toBeGreaterThan(1.2);
    expect(maxLean).toBeGreaterThan(0.05);
    // Motorcycle cleanly overtook and pulled ahead of the slower angkot
    expect(fastMotor.root.position.z).toBeGreaterThan(slowAngkot.root.position.z + 2.5);
    expect(Math.abs(fastMotor.root.position.x - fastMotor.laneX)).toBeLessThan(0.4);
  });

  it('resolves solid player collision against stopped and moving vehicles and supports roof standing', () => {
    const car = makeTrafficAgent({ id: 'solid-car', currentSpeed: 0 });
    car.root.position.set(-36.5, 0, 10);

    // Side intrusion push-out
    const sideRes = resolvePlayerAgainstTraffic(-35.6, 10, 0.34, 0, [car]);
    expect(sideRes.blocked).toBe(true);
    expect(sideRes.x).toBeGreaterThanOrEqual(-36.5 + car.halfWidth + 0.34);

    // Front bumper intrusion push-out
    const frontRes = resolvePlayerAgainstTraffic(-36.5, 12.1, 0.34, 0, [car]);
    expect(frontRes.blocked).toBe(true);
    expect(frontRes.z).toBeGreaterThanOrEqual(10 + car.halfLength + 0.34);

    // Jumping on top of car roof -> returns roofY and does not block horizontally
    const roofRes = resolvePlayerAgainstTraffic(-36.5, 10, 0.34, 1.5, [car]);
    expect(roofRes.blocked).toBe(false);
    expect(roofRes.roofY).toBeCloseTo(1.54, 2);
  });

  it('does not treat a grounded rider as standing on a traffic roof from another elevation', () => {
    const car = makeTrafficAgent({ id: 'slope-car', currentSpeed: 0 });
    car.root.position.set(-36.5, 1.2, -524);
    seatTrafficAgentOnGround(car);
    expect(car.root.position.y).toBeLessThan(0);

    const streetY = car.root.position.y - 0.02;
    const grounded = resolvePlayerAgainstTraffic(-36.5, -524, 0.34, streetY, [car]);
    expect(grounded.roofY).toBeNull();
    expect(grounded.blocked).toBe(true);

    const staleHighCar = makeTrafficAgent({ id: 'stale-car', currentSpeed: 0 });
    staleHighCar.root.position.set(-36.5, 1.2, -524);
    const stale = resolvePlayerAgainstTraffic(-36.5, -524, 0.34, streetY, [staleHighCar]);
    expect(stale.roofY).toBeNull();
  });

  it('seats moving traffic on the local road surface after a slope step', () => {
    const car = makeTrafficAgent({
      id: 'grade-car',
      currentSpeed: 6,
      cruiseSpeed: 6,
      minZ: -900,
      maxZ: 80,
    });
    car.root.position.set(-36.5, 1.2, -500);
    stepStreetTraffic([car], 0.05);
    expect(car.root.position.y).toBeLessThan(0.2);
  });

  it('dynamically speeds up on empty open roads and revs knalpot brong motorcycles while slowing down in traffic', () => {
    const brongMotor = makeTrafficAgent({
      id: 'brong-sport-1',
      kind: 'MOTOR',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 8.5,
      currentSpeed: 8.5,
      halfWidth: 0.44,
      halfLength: 0.98,
      hasKnalpotBrong: true,
    });
    brongMotor.root.position.set(-36.5, 0, -40);

    const openCar = makeTrafficAgent({
      id: 'open-sedan-1',
      kind: 'CAR',
      laneX: -41.5,
      dirZ: -1,
      cruiseSpeed: 5.8,
      currentSpeed: 5.8,
      halfWidth: 0.92,
      halfLength: 2.15,
    });
    openCar.root.position.set(-41.5, 0, 40);

    let lastRes = stepStreetTraffic([brongMotor, openCar], 0.05);
    for (let step = 0; step < 50; step += 1) {
      lastRes = stepStreetTraffic([brongMotor, openCar], 0.05, {
        x: -33.0,
        groundY: 0,
        z: brongMotor.root.position.z + 10,
        isRagdoll: false,
      });
    }

    // Both vehicles accelerate dynamically above cruiseSpeed on an empty stretch
    expect(brongMotor.isSpeeding).toBe(true);
    expect(brongMotor.currentSpeed).toBeGreaterThan(brongMotor.cruiseSpeed * 1.25);
    expect(openCar.isSpeeding).toBe(true);
    expect(openCar.currentSpeed).toBeGreaterThan(openCar.cruiseSpeed * 1.12);
    expect(lastRes.nearestMotor?.hasKnalpotBrong).toBe(true);
    expect(lastRes.nearestMotor?.isSpeeding).toBe(true);

    // Placing a slower car directly ahead (with overtake on cooldown) disables open-road speeding and slows the bike down
    const slowLead = makeTrafficAgent({
      id: 'slow-lead-1',
      kind: 'CAR',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 4.5,
      currentSpeed: 4.5,
    });
    slowLead.root.position.set(-36.5, 0, brongMotor.root.position.z + 8.5);
    brongMotor.overtakeCooldownSec = 5;
    const speedBeforeTraffic = brongMotor.currentSpeed;
    for (let step = 0; step < 25; step += 1) {
      stepStreetTraffic([brongMotor, slowLead], 0.05);
    }
    expect(brongMotor.isSpeeding).toBe(false);
    expect(brongMotor.currentSpeed).toBeLessThan(speedBeforeTraffic - 1.5);
  });

  it('emergency-stops on hit and holds stopped during ragdoll without dragging or repeat-knockdown, and stops trailing traffic', () => {
    const car = makeTrafficAgent({ id: 'stop-car', currentSpeed: 8.5, cruiseSpeed: 8.5 });
    car.root.position.set(-36.5, 0, 0);

    const trailing = makeTrafficAgent({
      id: 'stop-trail-car',
      currentSpeed: 8.5,
      cruiseSpeed: 8.5,
    });
    trailing.root.position.set(-36.5, 0, -14);

    // 1. Impact triggers hit and immediately halts the hitting car
    const impactRes = stepStreetTraffic([car, trailing], 1 / 60, {
      x: -36.5,
      groundY: 0,
      z: 1.5,
      isRagdoll: false,
    });
    expect(impactRes.hit).not.toBeNull();
    expect(car.currentSpeed).toBe(0);
    expect(car.brakeLights?.[0].visible).toBe(true);
    const stoppedZ = car.root.position.z;

    // 2. While player lies ragdolled in front, hitting car stays stopped and trailing car brakes cleanly
    for (let step = 0; step < 60; step += 1) {
      const followRes = stepStreetTraffic([car, trailing], 1 / 30, {
        x: -36.5,
        groundY: 0,
        z: 3.1,
        isRagdoll: true,
      });
      expect(followRes.hit).toBeNull();
      expect(car.currentSpeed).toBe(0);
      expect(car.root.position.z).toBeCloseTo(stoppedZ, 4);
    }
    expect(trailing.currentSpeed).toBeLessThan(1.5);
    expect(trailing.root.position.z).toBeLessThan(car.root.position.z - car.halfLength - trailing.halfLength);
  });

  it('hard-stops on close contact instead of shoving or dragging a standing player', () => {
    const car = makeTrafficAgent({ id: 'contact-stop-car', currentSpeed: 1.8, cruiseSpeed: 8.0 });
    car.root.position.set(-36.5, 0, 0);
    const startZ = car.root.position.z;

    for (let step = 0; step < 30; step += 1) {
      const res = stepStreetTraffic([car], 1 / 30, {
        x: -36.5,
        groundY: 0,
        z: 3.0, // inside halfLength (2.2) + 1.35 contact zone
        isRagdoll: false,
      });
      expect(res.hit).toBeNull();
      expect(car.currentSpeed).toBe(0);
    }
    expect(car.root.position.z).toBeCloseTo(startZ, 4);
    expect(car.brakeLights?.[0].visible).toBe(true);
  });

  it('triggers ragdoll collisions when fast cars or motorcycles reach a standing player across frames', () => {
    const car = makeTrafficAgent({ id: 'fast-hit-car', currentSpeed: 9.0, cruiseSpeed: 9.0 });
    car.root.position.set(-36.5, 0, -4.0);

    let carHit: ReturnType<typeof stepStreetTraffic>['hit'] = null;
    for (let step = 0; step < 60 && !carHit; step += 1) {
      const res = stepStreetTraffic([car], 1 / 60, {
        x: -36.5,
        groundY: 0,
        z: 0,
        isRagdoll: false,
      });
      if (res.hit) {
        carHit = res.hit;
      }
    }
    expect(carHit).not.toBeNull();
    expect(carHit!.isCar).toBe(true);
    expect(carHit!.speed).toBeGreaterThanOrEqual(2.2);
    expect(car.currentSpeed).toBe(0);

    const motor = makeTrafficAgent({
      id: 'fast-hit-motor',
      kind: 'MOTOR',
      halfWidth: 0.42,
      halfLength: 1.0,
      currentSpeed: 9.5,
      cruiseSpeed: 9.5,
    });
    motor.root.position.set(-36.5, 0, -3.0);

    let motorHit: ReturnType<typeof stepStreetTraffic>['hit'] = null;
    for (let step = 0; step < 60 && !motorHit; step += 1) {
      const res = stepStreetTraffic([motor], 1 / 60, {
        x: -36.5,
        groundY: 0,
        z: 0,
        isRagdoll: false,
      });
      if (res.hit) {
        motorHit = res.hit;
      }
    }
    expect(motorHit).not.toBeNull();
    expect(motorHit!.isCar).toBe(false);
    expect(motorHit!.speed).toBeGreaterThanOrEqual(2.2);
    expect(motor.currentSpeed).toBe(0);
  });
});

describe('TrafficAudioEngine', () => {
  it('updates engine hum, Bandung street environment ambience, Doppler, pass-by whoosh, horns/crashes, and disposes safely in jsdom', () => {
    const engine = new TrafficAudioEngine();
    expect(() => {
      engine.update({
        nearestCar: { dist: 8, speedNorm: 0.8, approachNorm: 0.6 },
        nearestMotor: {
          dist: 6,
          speedNorm: 1.4,
          approachNorm: 0.8,
          isSpeeding: true,
          hasKnalpotBrong: true,
        },
        volume: 0.8,
        muted: false,
        outdoorBlend: 1,
        streetProximity: 1,
        dtSec: 0.016,
      });
      engine.playPassByWhoosh(4, 1.3, true, 0.8, false, true);
      engine.update({
        nearestCar: { dist: 8, speedNorm: 0.8, approachNorm: 0.6 },
        nearestMotor: { dist: 10, speedNorm: 1.1, approachNorm: -0.4, isOvertaking: true },
        volume: 0.7,
        muted: false,
        outdoorBlend: 1.0,
        streetProximity: 0.9,
        dtSec: 0.016,
      });
      engine.playPassByWhoosh(4.5, 0.95, true, 0.7, false);
      engine.playPassByWhoosh(5.2, 0.8, false, 0.7, false);
      engine.playHorn(6, false, false, 0.7, false);
      engine.playHorn(4, true, true, 0.7, false);
      engine.playBrakeScreech(6, 0.85, false, 0.7, false);
      engine.playPassByWhoosh(5.0, 1.75, false, 0.7, false, false, true);
      engine.playImpactCrash(0.7, false);
      engine.dispose();
    }).not.toThrow();
  });
});

describe('RemoteAvatarManager fluid multi-bone spring ragdoll', () => {
  it('reacts dynamically to airborne flail + impactJolt and recovers upright as standUpBlend reaches 1', () => {
    const scene = new THREE.Scene();
    const manager = new RemoteAvatarManager(scene, { autoLoadAssets: false });

    // 1. Airborne tumble with impact jolt
    manager.updateLocalAvatar({
      playerId: 'local-player',
      avatarColor: '#38bdf8',
      visible: true,
      position: { x: 0, y: 2.3, z: 0 },
      yaw: 0,
      animationState: 'idle',
      isAirborne: true,
      verticalVelocity: 4.5,
      emote: null,
      dtSec: 0.016,
      ragdoll: {
        active: true,
        progress: 0.1,
        airborne: true,
        spinAngle: 0.9,
        tumblePitch: -1.1,
        tumbleRoll: 0.45,
        standUpBlend: 0,
        velX: 2.5,
        velY: 4.5,
        velZ: 9.0,
        impactJolt: 1.0,
        faceDown: false,
        seed: 2.3,
      },
    });

    const avatarGroup = scene
      .getObjectByName('remote-player-avatars')
      ?.getObjectByName('local-player-avatar');
    expect(avatarGroup).toBeDefined();
    const bodyGroup = avatarGroup?.children[0];
    expect(bodyGroup).toBeDefined();
    expect(bodyGroup!.rotation.x).toBeCloseTo(-1.1, 2);

    // 2. Ground sprawl supine
    manager.updateLocalAvatar({
      playerId: 'local-player',
      avatarColor: '#38bdf8',
      visible: true,
      position: { x: 0, y: 1.65, z: 4 },
      yaw: 0,
      animationState: 'idle',
      isAirborne: false,
      verticalVelocity: 0,
      emote: null,
      dtSec: 0.016,
      ragdoll: {
        active: true,
        progress: 0.45,
        airborne: false,
        spinAngle: 0.4,
        tumblePitch: 0.2,
        standUpBlend: 0,
        faceDown: false,
      },
    });
    expect(bodyGroup!.rotation.x).toBeCloseTo(-Math.PI * 0.47, 2);

    // 3. Recovery upright at standUpBlend = 1
    manager.updateLocalAvatar({
      playerId: 'local-player',
      avatarColor: '#38bdf8',
      visible: true,
      position: { x: 0, y: 1.65, z: 4 },
      yaw: 0,
      animationState: 'idle',
      isAirborne: false,
      verticalVelocity: 0,
      emote: null,
      dtSec: 0.016,
      ragdoll: {
        active: true,
        progress: 0.99,
        airborne: false,
        spinAngle: 0.4,
        tumblePitch: 0,
        standUpBlend: 1,
      },
    });
    expect(bodyGroup!.rotation.x).toBeCloseTo(0, 2);
    manager.dispose();
  });

  it('clamps airborne/sprawl/standup ragdoll strictly above groundY and progresses smoothly through crouch push-up', () => {
    const scene = new THREE.Scene();
    const manager = new RemoteAvatarManager(scene, { autoLoadAssets: false });
    const groundY = 1.18;

    const getBodyBoxMinY = () => {
      const avatarGroup = scene
        .getObjectByName('remote-player-avatars')
        ?.getObjectByName('local-player-avatar');
      const bodyGroup = avatarGroup?.children[0];
      expect(bodyGroup).toBeDefined();
      avatarGroup!.updateMatrixWorld(true);
      return {
        bodyGroup: bodyGroup!,
        minY: new THREE.Box3().setFromObject(bodyGroup!).min.y,
      };
    };

    // 1. Steep airborne tumble stays above asphalt groundY
    manager.updateLocalAvatar({
      playerId: 'local-player',
      avatarColor: '#38bdf8',
      visible: true,
      position: { x: 0, y: groundY + 0.35, z: 2 },
      yaw: 0,
      animationState: 'idle',
      isAirborne: true,
      verticalVelocity: -2.0,
      emote: null,
      dtSec: 0.016,
      ragdoll: {
        active: true,
        progress: 0.2,
        airborne: true,
        spinAngle: 0.6,
        tumblePitch: -1.4,
        tumbleRoll: 0.3,
        standUpBlend: 0,
        groundY,
      },
    });
    expect(getBodyBoxMinY().minY).toBeGreaterThanOrEqual(groundY);

    // 2. Both face-up and face-down ground sprawls stay >= groundY
    for (const faceDown of [false, true]) {
      manager.updateLocalAvatar({
        playerId: 'local-player',
        avatarColor: '#38bdf8',
        visible: true,
        position: { x: 0, y: groundY, z: 4 },
        yaw: 0,
        animationState: 'idle',
        isAirborne: false,
        verticalVelocity: 0,
        emote: null,
        dtSec: 0.016,
        ragdoll: {
          active: true,
          progress: 0.45,
          airborne: false,
          spinAngle: 0.4,
          tumblePitch: 0,
          standUpBlend: 0,
          faceDown,
          groundY,
        },
      });
      const sprawlRes = getBodyBoxMinY();
      expect(sprawlRes.minY).toBeGreaterThanOrEqual(groundY);
      expect(sprawlRes.minY).toBeLessThanOrEqual(groundY + 0.03);
    }

    // 3. Multi-stage stand-up progression (non-static) + ground clearance at 0.25, 0.5, 0.75
    const midPitches: number[] = [];
    for (const standUpBlend of [0.25, 0.45, 0.5, 0.75]) {
      manager.updateLocalAvatar({
        playerId: 'local-player',
        avatarColor: '#38bdf8',
        visible: true,
        position: { x: 0, y: groundY, z: 4 },
        yaw: 0,
        animationState: 'idle',
        isAirborne: false,
        verticalVelocity: 0,
        emote: null,
        dtSec: 0.016,
        ragdoll: {
          active: true,
          progress: 0.6 + standUpBlend * 0.35,
          airborne: false,
          spinAngle: 0.4,
          tumblePitch: 0,
          standUpBlend,
          faceDown: false,
          groundY,
        },
      });
      const res = getBodyBoxMinY();
      expect(res.minY).toBeGreaterThanOrEqual(groundY);
      expect(res.minY).toBeLessThanOrEqual(groundY + 0.03);
      midPitches.push(res.bodyGroup.rotation.x);
    }
    // Mid stand-up at 0.45 should be actively transitioning (neither flat sprawl nor upright 0)
    expect(midPitches[1]).toBeGreaterThan(-Math.PI * 0.44);
    expect(Math.abs(midPitches[1])).toBeGreaterThan(0.05);

    // 4. Finishes smoothly upright at standUpBlend = 1
    manager.updateLocalAvatar({
      playerId: 'local-player',
      avatarColor: '#38bdf8',
      visible: true,
      position: { x: 0, y: groundY, z: 4 },
      yaw: 0,
      animationState: 'idle',
      isAirborne: false,
      verticalVelocity: 0,
      emote: null,
      dtSec: 0.016,
      ragdoll: {
        active: true,
        progress: 1,
        airborne: false,
        spinAngle: 0,
        tumblePitch: 0,
        standUpBlend: 1,
        faceDown: false,
        groundY,
      },
    });
    expect(getBodyBoxMinY().bodyGroup.rotation.x).toBeCloseTo(0, 2);
    manager.dispose();
  });
});

describe('Articulated Motorcycle Riders & Unikommart Staff Anatomy', () => {
  it('equips motorcycle riders and Unikommart staff with articulated hands and arms', () => {
    const living = buildCourtyardLivingWorld(false);
    const riderRig = living.group.getObjectByName('MotorcycleRiderRig');
    expect(riderRig).toBeDefined();
    expect(riderRig?.getObjectByName('RiderLeftHand')).toBeDefined();
    expect(riderRig?.getObjectByName('RiderRightHand')).toBeDefined();
    living.dispose();

    const mart = buildUnikommartAlfamart({ y: -0.14, anchorX: -23, anchorZ: -4.3 });
    const staff = mart.group.getObjectByName('UnikommartStaffProp');
    expect(staff).toBeDefined();
    expect(staff?.getObjectByName('StaffLeftHand')).toBeDefined();
    expect(staff?.getObjectByName('StaffRightHand')).toBeDefined();
    expect(mart.group.getObjectByName('UnikommartHippedRoof')).toBeDefined();
    expect(mart.group.getObjectByName('UnikommartPylonSign')).toBeDefined();
    expect(mart.group.getObjectByName('UnikommartBambooGazebos')).toBeDefined();
    expect(mart.group.getObjectByName('UnikommartSidewalkPlanters')).toBeDefined();
    expect(mart.group.getObjectByName('UnikommartStaghornFerns')).toBeDefined();
    expect(mart.group.getObjectByName('UnikommartSeatedAttendant')).toBeDefined();
    expect(mart.bikeSlots).toHaveLength(3);
    for (const slot of mart.bikeSlots) {
      expect(slot.bikeRoot).toBeDefined();
      expect(slot.fallbackGroup).toBeDefined();
    }
    mart.group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(mart.group);
    expect(bounds.max.x).toBeLessThanOrEqual(-12.0);
    expect(bounds.min.x).toBeGreaterThanOrEqual(-33.3 + DIPATI_UKUR_SHIFT_X);
    mart.dispose();
  });

  it('builds photorealistic 1:1 Gedung Miracle UNIKOM with 3D UTV/UNIKOM letters, BNI, PIQIE, IN totem, and GLB vehicle slots within street bounds', () => {
    const miracle = buildUnikomMiracleBuilding({ groundY: 1.26 });
    expect(miracle.group.name).toBe('UnikomMiracleWing');
    expect(miracle.group.getObjectByName('UnikomMiracleCobblePlaza')).toBeDefined();
    expect(miracle.group.getObjectByName('UnikomMiracleBniBranch')).toBeDefined();
    expect(miracle.group.getObjectByName('MiracleBniAtmPylon')).toBeDefined();
    expect(miracle.group.getObjectByName('UnikomMiracleUtvSignage')).toBeDefined();
    expect(miracle.group.getObjectByName('UnikomMiracleCenterTower')).toBeDefined();
    expect(miracle.group.getObjectByName('UnikomMiraclePortico3DSign')).toBeDefined();
    expect(miracle.group.getObjectByName('UnikomMiracleFarRightVerticalWing')).toBeDefined();
    expect(miracle.group.getObjectByName('UnikomMiracleInTotem')).toBeDefined();
    expect(miracle.group.getObjectByName('UnikomMiraclePiqieBanner')).toBeDefined();
    expect(miracle.group.getObjectByName('MiraclePkdGuard')).toBeDefined();
    expect(miracle.carSlots).toHaveLength(5);
    expect(miracle.bikeSlots).toHaveLength(5);

    miracle.group.updateMatrixWorld(true);
    // The inner court extends behind the street wing, with a 40 cm west wall.
    const rear = miracle.group.getObjectByName('UnikomMiracleWhiteCorridorBehindGate')!;
    const parent = rear.parent!;
    const whole = new THREE.Box3().setFromObject(miracle.group);
    expect(whole.min.x).toBeCloseTo(MIRACLE_COURTYARD_BOUNDS.minSx - 0.2, 4);
    expect(whole.max.x).toBeLessThanOrEqual(-47.1);
    rear.removeFromParent();
    const bounds = new THREE.Box3().setFromObject(miracle.group);
    parent.add(rear);
    expect(Number.isFinite(bounds.min.x)).toBe(true);
    expect(Number.isFinite(bounds.max.x)).toBe(true);
    expect(bounds.max.x).toBeLessThanOrEqual(-47.1);
    expect(bounds.min.x).toBeGreaterThanOrEqual(-76.0);
    expect(bounds.min.z).toBeGreaterThanOrEqual(-65.0);
    expect(bounds.max.z).toBeLessThanOrEqual(-22.8);
    miracle.dispose();
  });

  it('computes speed-scaled vehicle hit damage and motorcycle crash damage within clamped ranges', () => {
    const slowCarDmg = computeVehicleHitDamage({ isCar: true, speed: 3 });
    const fastCarDmg = computeVehicleHitDamage({ isCar: true, speed: 12 });
    const extremeCarDmg = computeVehicleHitDamage({ isCar: true, speed: 40 });
    expect(slowCarDmg).toBeGreaterThanOrEqual(30);
    expect(fastCarDmg).toBeGreaterThan(slowCarDmg);
    expect(extremeCarDmg).toBe(85);

    const slowMotorDmg = computeVehicleHitDamage({ isCar: false, speed: 3 });
    const fastMotorDmg = computeVehicleHitDamage({ isCar: false, speed: 12 });
    const extremeMotorDmg = computeVehicleHitDamage({ isCar: false, speed: 40 });
    expect(slowMotorDmg).toBeGreaterThanOrEqual(18);
    expect(slowMotorDmg).toBeLessThan(slowCarDmg);
    expect(fastMotorDmg).toBeGreaterThan(slowMotorDmg);
    expect(extremeMotorDmg).toBe(55);

    expect(computeBikeCrashDamage(4.0)).toBe(0);
    expect(computeBikeCrashDamage(8.0)).toBeGreaterThanOrEqual(12);
    expect(computeBikeCrashDamage(30.0)).toBe(60);
  });

  it('brakes smoothly and yields for crossing pedestrians while preventing trailing motorcycles from blindly overtaking', () => {
    const car = makeTrafficAgent({ id: 'yield-car', currentSpeed: 7.5, cruiseSpeed: 7.5 });
    car.root.position.set(-36.5, 0, -10.0);

    const motor = makeTrafficAgent({
      id: 'trailing-motor',
      kind: 'MOTOR',
      halfWidth: 0.42,
      halfLength: 1.0,
      currentSpeed: 8.5,
      cruiseSpeed: 8.5,
    });
    motor.root.position.set(-36.5, 0, -18.5);

    const crossingPeds = [{ x: -36.5, z: 0.0, radius: 0.34 }];

    for (let step = 0; step < 90; step += 1) {
      stepStreetTraffic([car, motor], 1 / 30, undefined, crossingPeds);
    }

    // Car must have come to a clean stop BEFORE the crossing pedestrian without clipping through z=0
    expect(car.currentSpeed).toBeLessThan(0.5);
    expect(car.root.position.z).toBeLessThan(-car.halfLength - 0.5);
    expect(car.brakeLights?.[0].visible).toBe(true);

    // Trailing motorcycle must not overtake blindly into the crossing pedestrian
    expect(motor.maneuver).toBe('CRUISE');
    expect(motor.root.position.z).toBeLessThan(car.root.position.z - car.halfLength);
  });

  it('knocks an NPC traffic motorcyclist off their bike on impact, tips bike over, gets up, walks back, lifts bike, and remounts smoothly', () => {
    const seatedRiderGroup = new THREE.Group();
    const riderGroup = new THREE.Group();
    riderGroup.visible = false;
    const bodyPivot = new THREE.Group();
    const leftArm = new THREE.Group();
    const rightArm = new THREE.Group();
    const leftLeg = new THREE.Group();
    const rightLeg = new THREE.Group();
    bodyPivot.add(leftArm, rightArm, leftLeg, rightLeg);
    riderGroup.add(bodyPivot);

    const motor = makeTrafficAgent({
      id: 'knockdown-motor',
      kind: 'MOTOR',
      halfWidth: 0.44,
      halfLength: 0.98,
      currentSpeed: 8.2,
      cruiseSpeed: 8.2,
      seatedRiderGroup,
      riderGroup,
      riderLimbs: { bodyPivot, leftArm, rightArm, leftLeg, rightLeg },
      riderState: 'RIDING',
    });
    motor.pitchGroup!.add(seatedRiderGroup);
    motor.root.add(riderGroup);
    motor.root.position.set(-36.5, 0, -20.0);

    // Non-MOTOR vehicles and weak taps below 2.0 m/s must not trigger knockdown
    const car = makeTrafficAgent({ id: 'non-motor-car', kind: 'CAR' });
    expect(knockDownTrafficMotorcyclist(car, -36.5, -22, 9.0)).toBe(false);
    expect(knockDownTrafficMotorcyclist(motor, -36.5, -22, 1.2)).toBe(false);

    // Impact from behind/side knocks rider off
    const knocked = knockDownTrafficMotorcyclist(motor, -37.2, -21.5, 7.5, 2.4, 6.8);
    expect(knocked).toBe(true);
    expect(motor.riderState).toBe('FALLING');
    expect(seatedRiderGroup.visible).toBe(false);
    expect(riderGroup.visible).toBe(true);
    expect(motor.currentSpeed).toBe(0);

    // Duplicate hit while already knocked down is ignored
    expect(knockDownTrafficMotorcyclist(motor, -37.2, -21.5, 9.0)).toBe(false);

    const visitedStates = new Set<TrafficRiderState>([motor.riderState!]);
    let maxTipRad = 0;
    let maxRiderOffset = 0;
    let sawWalkSwing = false;

    for (let step = 0; step < 360; step += 1) {
      stepStreetTraffic([motor], 1 / 30);
      if (motor.riderState) {
        visitedStates.add(motor.riderState);
      }
      maxTipRad = Math.max(maxTipRad, Math.abs(motor.pitchGroup!.rotation.z));
      maxRiderOffset = Math.max(
        maxRiderOffset,
        Math.hypot(riderGroup.position.x, riderGroup.position.z)
      );
      if (motor.riderState === 'WALKING_TO_BIKE' && Math.abs(leftLeg.rotation.x) > 0.1) {
        sawWalkSwing = true;
      }
      if (visitedStates.has('REMOUNTING') && motor.riderState === 'RIDING') {
        break;
      }
    }

    // Rider must traverse every phase of fall -> down -> get up -> walk back -> remount -> riding
    expect(visitedStates.has('FALLING')).toBe(true);
    expect(visitedStates.has('DOWN')).toBe(true);
    expect(visitedStates.has('GETTING_UP')).toBe(true);
    expect(visitedStates.has('WALKING_TO_BIKE')).toBe(true);
    expect(visitedStates.has('REMOUNTING')).toBe(true);
    expect(motor.riderState).toBe('RIDING');

    // Bike visibly tipped onto side and rider flew/walked back during incident
    expect(maxTipRad).toBeGreaterThan(1.1);
    expect(maxRiderOffset).toBeGreaterThan(0.8);
    expect(sawWalkSwing).toBe(true);

    // After remounting, bike is upright, seated rider is back, and cooldown protects pull-away
    expect(Math.abs(motor.pitchGroup!.rotation.z)).toBeLessThan(0.05);
    expect(seatedRiderGroup.visible).toBe(true);
    expect(riderGroup.visible).toBe(false);
    expect(knockDownTrafficMotorcyclist(motor, -36.5, -21.0, 8.0)).toBe(false);

    // Motorcycle resumes cruising forward cleanly after remount
    const remountedZ = motor.root.position.z;
    for (let step = 0; step < 45; step += 1) {
      stepStreetTraffic([motor], 1 / 30);
    }
    expect(motor.currentSpeed).toBeGreaterThan(3.0);
    expect(motor.root.position.z).toBeGreaterThan(remountedZ + 2.0);
  });

  it('wires both seated and articulated dismounted rider rigs onto every CourtyardLivingWorld traffic motorcycle', () => {
    const living = buildCourtyardLivingWorld(false);
    const motors = living.trafficAgents.filter((a) => a.kind === 'MOTOR');
    expect(motors.length).toBeGreaterThanOrEqual(6);
    for (const m of motors) {
      expect(m.seatedRiderGroup).toBeDefined();
      expect(m.seatedRiderGroup?.visible).toBe(true);
      expect(m.riderGroup).toBeDefined();
      expect(m.riderGroup?.visible).toBe(false);
      expect(m.riderLimbs?.bodyPivot).toBeDefined();
      expect(m.riderLimbs?.leftLeg).toBeDefined();
      expect(m.riderLimbs?.rightArm).toBeDefined();
      expect(m.riderState).toBe('RIDING');
    }
    living.dispose();
  });

  it('prevents moving NPC cars and motorcycles from clipping through parked player cars and motorcycles', () => {
    // 1. Unoccupied player car parked directly in an NPC lane -> NPC car & motor brake cleanly and maintain ZERO OBB overlap
    const npcCar = makeTrafficAgent({
      id: 'npc-car-vs-parked-car',
      kind: 'CAR',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 8.5,
      currentSpeed: 8.5,
      halfWidth: 0.92,
      halfLength: 2.15,
    });
    npcCar.root.position.set(-36.5, 1.18, -28);

    const npcMotor = makeTrafficAgent({
      id: 'npc-motor-vs-parked-bike',
      kind: 'MOTOR',
      laneX: -40.5,
      dirZ: -1,
      cruiseSpeed: 9.0,
      currentSpeed: 9.0,
      halfWidth: 0.36,
      halfLength: 0.92,
    });
    npcMotor.root.position.set(-40.5, 1.18, 22);

    const obstacles: TrafficVehicleObstacle[] = [
      {
        id: 'player-parked-car-1',
        x: -36.5,
        z: -12,
        y: 1.18,
        yaw: 0.25,
        halfWidth: 0.92,
        halfLength: 2.18,
        isCar: true,
        isPlayerOccupied: false,
      },
      {
        id: 'player-parked-bike-1',
        x: -40.5,
        z: 6,
        y: 1.18,
        yaw: 0.4,
        halfWidth: 0.38,
        halfLength: 0.88,
        isCar: false,
        isPlayerOccupied: false,
      },
    ];

    let carEverSwerved = false;
    for (let step = 0; step < 140; step += 1) {
      stepStreetTraffic([npcCar, npcMotor], 1 / 30, undefined, undefined, obstacles);
      for (const agent of [npcCar, npcMotor]) {
        const agentYaw = agent.root.rotation.y + Math.PI;
        for (const obs of obstacles) {
          const sat = resolveCarObbVsObb(
            {
              x: agent.root.position.x,
              z: agent.root.position.z,
              yaw: agentYaw,
              halfWidth: agent.halfWidth,
              halfLength: agent.halfLength,
            },
            {
              x: obs.x,
              z: obs.z,
              yaw: obs.yaw,
              halfWidth: obs.halfWidth,
              halfLength: obs.halfLength,
            }
          );
          expect(sat.hit, `${agent.id} clipped into ${obs.id} on step ${step}`).toBe(false);
        }
      }
      if (npcCar.maneuver === 'AVOID_PLAYER') {
        carEverSwerved = true;
      }
    }
    expect(carEverSwerved).toBe(true);
  });

  it('stops moving NPC traffic cleanly outside a stopped/angled player-occupied car OBB with zero penetration', () => {
    // Fast NPC car right behind a perpendicular (90-deg) player-occupied car -> hits without penetrating inside hull
    const npcCar = makeTrafficAgent({
      id: 'npc-car-vs-occupied-car',
      kind: 'CAR',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 9.5,
      currentSpeed: 9.5,
      halfWidth: 0.92,
      halfLength: 2.15,
    });
    npcCar.root.position.set(-36.5, 1.18, -13.4);

    const occupiedCar: TrafficVehicleObstacle = {
      id: 'active-player-car',
      x: -36.5,
      z: -10.0,
      y: 1.18,
      yaw: Math.PI / 2, // perpendicular across lane
      halfWidth: 0.92,
      halfLength: 2.18,
      isCar: true,
      isPlayerOccupied: true,
      speed: 0,
    };

    let sawHit = false;
    for (let step = 0; step < 30; step += 1) {
      const res = stepStreetTraffic(
        [npcCar],
        1 / 30,
        { x: occupiedCar.x, groundY: 1.18, z: occupiedCar.z, isRagdoll: false, inVehicle: true },
        undefined,
        [occupiedCar]
      );
      if (res.hit) sawHit = true;

      const sat = resolveCarObbVsObb(
        {
          x: npcCar.root.position.x,
          z: npcCar.root.position.z,
          yaw: npcCar.root.rotation.y + Math.PI,
          halfWidth: npcCar.halfWidth,
          halfLength: npcCar.halfLength,
        },
        {
          x: occupiedCar.x,
          z: occupiedCar.z,
          yaw: occupiedCar.yaw,
          halfWidth: occupiedCar.halfWidth,
          halfLength: occupiedCar.halfLength,
        }
      );
      expect(sat.hit, `NPC car penetrated occupied player car on step ${step}`).toBe(false);
    }

    expect(sawHit).toBe(true);
    expect(npcCar.currentSpeed).toBe(0);
  });

  it('reports all collided traffic agents in multi-car pile-ups and uses relative closing speed for slow-traffic bumps', () => {
    const carA = makeTrafficAgent({
      id: 'pileup-a',
      kind: 'CAR',
      laneX: -37.2,
      dirZ: 1,
      halfWidth: 0.92,
      halfLength: 2.15,
    });
    carA.root.position.set(-37.2, 1.18, -20.0);

    const carB = makeTrafficAgent({
      id: 'pileup-b',
      kind: 'CAR',
      laneX: -39.4,
      dirZ: -1,
      halfWidth: 0.92,
      halfLength: 2.15,
    });
    carB.root.position.set(-39.4, 1.18, -20.0);

    // Player car wedges between carA and carB simultaneously
    const res = resolveCarObbAgainstTraffic(
      { x: -38.3, z: -20.0, yaw: 0, halfWidth: 0.95, halfLength: 2.2 },
      1.18,
      [carA, carB]
    );
    expect(res.blocked).toBe(true);
    expect(res.hitAgents?.map((a) => a.id).sort()).toEqual(['pileup-a', 'pileup-b']);

    // Slow traffic car (1.6 m/s south) hitting oncoming player car (6.5 m/s north) -> relative closing speed ~8.1 m/s
    const slowTraffic = makeTrafficAgent({
      id: 'slow-traffic-headon',
      kind: 'CAR',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 1.6,
      currentSpeed: 1.6,
      halfWidth: 0.92,
      halfLength: 2.15,
      crashCarId: 'crash-slow-traffic-headon',
    });
    slowTraffic.root.position.set(-36.5, 1.18, -14.2);

    const oncomingPlayer: TrafficVehicleObstacle = {
      id: 'active-player-oncoming',
      x: -36.5,
      z: -10.0,
      y: 1.18,
      yaw: 0, // facing -Z (North, straight into south-bound traffic!)
      halfWidth: 0.92,
      halfLength: 2.18,
      isCar: true,
      isPlayerOccupied: true,
      speed: 6.5,
    };

    const stepRes = stepStreetTraffic(
      [slowTraffic],
      1 / 15,
      { x: oncomingPlayer.x, groundY: 1.18, z: oncomingPlayer.z, isRagdoll: false, inVehicle: true },
      undefined,
      [oncomingPlayer]
    );
    expect(stepRes.hit).not.toBeNull();
    expect(stepRes.hit?.crashCarId).toBe('crash-slow-traffic-headon');
    expect(stepRes.hit?.speed).toBeGreaterThanOrEqual(6.5);
  });

  it('brakes progressively with human reaction delay, hydraulic ramp, nose-dive, and tire screech instead of snapping to zero on frame 1', () => {
    const car = makeTrafficAgent({
      id: 'progressive-brake-car',
      kind: 'CAR',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 8.5,
      currentSpeed: 8.5,
      halfWidth: 0.92,
      halfLength: 2.15,
    });
    car.root.position.set(-36.5, 0, -11.5);

    const ped = [{ x: -36.5, z: 0.0, radius: 0.36 }];

    // Frame 1: human reaction lag -> car must NOT instantly snap to 0 or 0.25 m/s!
    stepStreetTraffic([car], 1 / 30, undefined, ped);
    expect(car.currentSpeed).toBeGreaterThan(7.0);
    expect(car.brakeHoldActive).toBe(true);

    // Step through braking window and verify progressive pressure ramp, nose-dive, and clean stop before ped
    let maxBrakePressure = 0;
    let maxPitchDive = 0;
    for (let step = 0; step < 75; step += 1) {
      stepStreetTraffic([car], 1 / 30, undefined, ped);
      maxBrakePressure = Math.max(maxBrakePressure, car.brakePressure ?? 0);
      maxPitchDive = Math.max(maxPitchDive, car.pitchRad);
    }

    expect(maxBrakePressure).toBeGreaterThan(0.35);
    expect(maxPitchDive).toBeGreaterThan(0.015);
    expect(car.currentSpeed).toBeLessThan(0.5);
    expect(car.root.position.z).toBeLessThan(-car.halfLength - 0.35);
    expect(car.brakeLights?.[0].visible).toBe(true);

    // Close emergency hazard at high speed emits a tire brake screech event
    const emergencyCar = makeTrafficAgent({
      id: 'emergency-screech-car',
      kind: 'CAR',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 9.8,
      currentSpeed: 9.8,
      halfWidth: 0.92,
      halfLength: 2.15,
    });
    emergencyCar.root.position.set(-36.5, 0, -7.2);
    let sawScreech = false;
    for (let step = 0; step < 30; step += 1) {
      const res = stepStreetTraffic([emergencyCar], 1 / 30, undefined, ped);
      if ((res.brakeScreeches?.length ?? 0) > 0) {
        sawScreech = true;
      }
    }
    expect(sawScreech).toBe(true);
  });

  it('prevents NPCs from clipping through stopped, angled, or moving traffic cars and knocks them down on high-speed impact', () => {
    const stoppedCar = makeTrafficAgent({
      id: 'solid-npc-car',
      kind: 'CAR',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 0,
      currentSpeed: 0,
      halfWidth: 0.95,
      halfLength: 2.2,
    });
    stoppedCar.root.position.set(-36.5, 1.18, -20.0);
    stoppedCar.root.rotation.y = 0.25; // angled during swerve

    // NPC placed inside car OBB must be pushed cleanly outside with zero remaining overlap
    const resolved = resolveNpcAgainstTraffic(-36.2, -19.8, 0.34, 1.18, [stoppedCar]);
    expect(resolved.blocked).toBe(true);
    const recheck = resolveNpcAgainstTraffic(resolved.x, resolved.z, 0.34, 1.18, [stoppedCar]);
    expect(recheck.blocked).toBe(false);

    // Integration with CourtyardLivingWorld: moving car hitting crossing NPC pushes & knocks them down without clipping
    const world = buildCourtyardLivingWorld(false);
    const zebraNpc = world.getInteractiveNpcs().find((n) => n.id === 'NpcZebraCrossStudent')!;
    const fastCar = makeTrafficAgent({
      id: 'npc-impact-car',
      kind: 'CAR',
      laneX: zebraNpc.x,
      dirZ: 1,
      cruiseSpeed: 10.5,
      currentSpeed: 10.5,
      halfWidth: 0.95,
      halfLength: 2.2,
    });
    fastCar.root.position.set(zebraNpc.x, zebraNpc.y, zebraNpc.z - 0.5);

    world.resolveNpcsAgainstTraffic([fastCar], 50000);
    const afterNpc = world.getInteractiveNpcs().find((n) => n.id === 'NpcZebraCrossStudent')!;
    const postCheck = resolveNpcAgainstTraffic(afterNpc.x, afterNpc.z, 0.34, afterNpc.y, [fastCar]);
    expect(postCheck.blocked).toBe(false);
    expect(afterNpc.mood).toBe('KNOCKED_DOWN');
    world.dispose();
  });

  it('supports occasional road-condition-driven reckless speeding ("ugal-ugalan") cars that weave past slow cars on open roads and calm down in congestion', () => {
    const recklessCar = makeTrafficAgent({
      id: 'ugal-sedan-1',
      kind: 'CAR',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 6.0,
      currentSpeed: 6.0,
      halfWidth: 0.92,
      halfLength: 2.15,
      driverStyle: 'RECKLESS',
      recklessTimerSec: 22,
    });
    recklessCar.root.position.set(-36.5, 0, -45.0);

    const slowLead = makeTrafficAgent({
      id: 'slow-angkot-lead',
      kind: 'ANGKOT',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 4.5,
      currentSpeed: 4.5,
      halfWidth: 0.9,
      halfLength: 2.15,
    });
    slowLead.root.position.set(-36.5, 0, -24.0);

    // Open road with 1 slower vehicle -> reckless car surges well above cruise speed and overtakes via adjacent lane
    let sawCarOvertake = false;
    let peakSpeed = 0;
    let sawRecklessAudio = false;
    for (let step = 0; step < 240; step += 1) {
      const res = stepStreetTraffic([recklessCar, slowLead], 1 / 30, {
        x: -32.5,
        groundY: 0,
        z: recklessCar.root.position.z + 8,
        isRagdoll: false,
      });
      if (recklessCar.maneuver === 'OVERTAKE') {
        sawCarOvertake = true;
      }
      if (res.nearestCar?.isReckless) {
        sawRecklessAudio = true;
      }
      peakSpeed = Math.max(peakSpeed, recklessCar.currentSpeed);
    }

    expect(sawCarOvertake).toBe(true);
    expect(peakSpeed).toBeGreaterThan(recklessCar.cruiseSpeed * 1.65);
    expect(sawRecklessAudio).toBe(true);
    expect(recklessCar.root.position.z).toBeGreaterThan(slowLead.root.position.z + 2.0);

    // Now simulate congested road ahead -> roadOpenness drops low and reckless driver calms down to NORMAL
    const congestedCar = makeTrafficAgent({
      id: 'ugal-congested-1',
      kind: 'CAR',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 6.0,
      currentSpeed: 6.0,
      driverStyle: 'RECKLESS',
      recklessTimerSec: 6.0,
    });
    congestedCar.root.position.set(-36.5, 0, -30.0);

    const jamA = makeTrafficAgent({
      id: 'jam-a',
      laneX: -36.5,
      dirZ: 1,
      cruiseSpeed: 1.0,
      currentSpeed: 1.0,
    });
    jamA.root.position.set(-36.5, 0, -18.0);
    const jamB = makeTrafficAgent({
      id: 'jam-b',
      laneX: -41.0,
      dirZ: -1,
      cruiseSpeed: 2.0,
      currentSpeed: 2.0,
    });
    jamB.root.position.set(-41.0, 0, -10.0);
    const jamPeds = [
      { x: -37.0, z: -12.0, radius: 0.36 },
      { x: -39.5, z: -8.0, radius: 0.36 },
    ];

    const openness = evaluateCorridorOpenness([congestedCar, jamA, jamB], 0, jamPeds);
    expect(openness).toBeLessThan(0.35);

    for (let step = 0; step < 90; step += 1) {
      stepStreetTraffic([congestedCar, jamA, jamB], 1 / 30, undefined, jamPeds);
    }
    expect(congestedCar.driverStyle).toBe('NORMAL');
    expect(congestedCar.currentSpeed).toBeLessThan(congestedCar.cruiseSpeed);
  });

  it('launches sideways without teleporting to front bumper on left/right SIDE_SWIPE and ignores REAR_CLIP', () => {
    const car = makeTrafficAgent({
      id: 'side-car',
      dirZ: 1,
      currentSpeed: 8.5,
      cruiseSpeed: 8.5,
      halfWidth: 1.0,
      halfLength: 2.2,
    });
    car.root.position.set(-36.5, 0, 10.0);

    // Left-side (-X) collision: must eject to -X keeping player Z, and launch strictly LEFT (never forward)
    const leftRes = stepStreetTraffic([car], 1 / 60, {
      x: -36.5 - 1.32,
      groundY: 0,
      z: 10.2,
      isRagdoll: false,
    });
    expect(leftRes.hit).not.toBeNull();
    expect(leftRes.hit!.hitZone).toBe('SIDE_SWIPE');
    expect(leftRes.hit!.pushOutX).toBeLessThan(-36.5 - car.halfWidth - 0.34);
    expect(leftRes.hit!.pushOutZ).toBeCloseTo(10.2, 4);
    expect(leftRes.hit!.impactVelX).toBeLessThan(-2.5);
    expect(Math.abs(leftRes.hit!.impactVelX)).toBeGreaterThan(
      Math.abs(leftRes.hit!.impactVelZ) * 3.0
    );

    // Right-side (+X) collision: must eject to +X keeping player Z, and launch strictly RIGHT
    const rightCar = makeTrafficAgent({
      id: 'side-car-right',
      dirZ: -1,
      currentSpeed: 8.5,
      cruiseSpeed: 8.5,
      halfWidth: 1.0,
      halfLength: 2.2,
    });
    rightCar.root.position.set(-41.0, 0, 10.0);
    const rightRes = stepStreetTraffic([rightCar], 1 / 60, {
      x: -41.0 + 1.32,
      groundY: 0,
      z: 9.9,
      isRagdoll: false,
    });
    expect(rightRes.hit).not.toBeNull();
    expect(rightRes.hit!.hitZone).toBe('SIDE_SWIPE');
    expect(rightRes.hit!.pushOutX).toBeGreaterThan(-41.0 + rightCar.halfWidth + 0.34);
    expect(rightRes.hit!.pushOutZ).toBeCloseTo(9.9, 4);
    expect(rightRes.hit!.impactVelX).toBeGreaterThan(2.5);
    expect(Math.abs(rightRes.hit!.impactVelX)).toBeGreaterThan(
      Math.abs(rightRes.hit!.impactVelZ) * 3.0
    );

    // Slow crawling side brush (< 3.2 m/s) should NOT trigger dramatic ragdoll flying
    const slowSideCar = makeTrafficAgent({
      id: 'slow-side-car',
      dirZ: 1,
      currentSpeed: 2.6,
      cruiseSpeed: 2.6,
      halfWidth: 1.0,
      halfLength: 2.2,
    });
    slowSideCar.root.position.set(-36.5, 0, 10.0);
    const slowSideRes = stepStreetTraffic([slowSideCar], 1 / 60, {
      x: -36.5 - 1.3,
      groundY: 0,
      z: 10.0,
      isRagdoll: false,
    });
    expect(slowSideRes.hit).toBeNull();

    // Rear bumper contact while vehicle moves away must NOT teleport or trigger forward ragdoll
    const rearCar = makeTrafficAgent({
      id: 'rear-car',
      dirZ: 1,
      currentSpeed: 8.0,
      cruiseSpeed: 8.0,
      halfWidth: 1.0,
      halfLength: 2.2,
    });
    rearCar.root.position.set(-36.5, 0, 10.0);
    const rearRes = stepStreetTraffic([rearCar], 1 / 60, {
      x: -36.5,
      groundY: 0,
      z: 10.0 - 2.1,
      isRagdoll: false,
    });
    expect(rearRes.hit).toBeNull();
  });

  it('scales front knockback distance cleanly from near (slow) to medium to far (reckless) and angles FRONT_CORNER diagonally', () => {
    const simulateTravelDist = (vx: number, vz: number, vyInit: number): number => {
      let x = 0;
      let z = 0;
      let y = 0.08;
      let vy = vyInit;
      let rvx = vx;
      let rvz = vz;
      let airborne = true;
      let bounced = false;
      const dt = 1 / 60;
      for (let i = 0; i < 240; i += 1) {
        const gSpd = Math.hypot(rvx, rvz);
        const dragRate = gSpd > 3.5 ? 5.4 : 7.6;
        const damp = y <= 0.02 ? Math.exp(-dragRate * dt) : Math.exp(-1.15 * dt);
        rvx *= damp;
        rvz *= damp;
        x += rvx * dt;
        z += rvz * dt;
        if (airborne) {
          const grav = Math.abs(vy) <= 0.85 ? 12.6 : vy > 0 ? 16.2 : 22.8;
          vy -= grav * dt;
          y += vy * dt;
          if (y <= 0) {
            if (!bounced && vy < -2.1) {
              const fallSpeed = Math.abs(vy);
              const retention = THREE.MathUtils.clamp(0.52 + (fallSpeed - 2.1) * 0.045, 0.52, 0.72);
              y = 0.01;
              vy = THREE.MathUtils.clamp(fallSpeed * 0.28, 0.82, 1.75);
              rvx *= retention;
              rvz *= retention;
              bounced = true;
            } else {
              y = 0;
              vy = 0;
              airborne = false;
            }
          }
        }
      }
      return Math.hypot(x, z);
    };

    const slowFront = evaluatePlayerVehicleImpact({
      playerX: -36.5,
      playerZ: 2.0,
      vehicleX: -36.5,
      vehicleZ: 0,
      dirZ: 1,
      halfWidth: 1.0,
      halfLength: 2.2,
      speed: 2.8,
      isCar: true,
    });
    const medFront = evaluatePlayerVehicleImpact({
      playerX: -36.5,
      playerZ: 2.0,
      vehicleX: -36.5,
      vehicleZ: 0,
      dirZ: 1,
      halfWidth: 1.0,
      halfLength: 2.2,
      speed: 7.5,
      isCar: true,
    });
    const fastFront = evaluatePlayerVehicleImpact({
      playerX: -36.5,
      playerZ: 2.0,
      vehicleX: -36.5,
      vehicleZ: 0,
      dirZ: 1,
      halfWidth: 1.0,
      halfLength: 2.2,
      speed: 15.0,
      isCar: true,
    });

    expect(slowFront.hitZone).toBe('FRONT_CENTER');
    expect(medFront.hitZone).toBe('FRONT_CENTER');
    expect(fastFront.hitZone).toBe('FRONT_CENTER');
    expect(medFront.impactVelZ).toBeGreaterThan(slowFront.impactVelZ);
    expect(fastFront.impactVelZ).toBeGreaterThan(medFront.impactVelZ);
    expect(medFront.launchUpVel).toBeGreaterThan(slowFront.launchUpVel);
    expect(fastFront.launchUpVel).toBeGreaterThan(medFront.launchUpVel);
    expect(fastFront.ragdollDurationSec).toBeGreaterThan(slowFront.ragdollDurationSec);

    const slowDist = simulateTravelDist(
      slowFront.impactVelX,
      slowFront.impactVelZ,
      slowFront.launchUpVel
    );
    const medDist = simulateTravelDist(
      medFront.impactVelX,
      medFront.impactVelZ,
      medFront.launchUpVel
    );
    const fastDist = simulateTravelDist(
      fastFront.impactVelX,
      fastFront.impactVelZ,
      fastFront.launchUpVel
    );
    expect(slowDist).toBeLessThan(1.8);
    expect(medDist).toBeGreaterThan(2.0);
    expect(medDist).toBeLessThan(5.0);
    expect(fastDist).toBeGreaterThan(5.5);

    // Front-left corner clip ejects diagonally outside corner and launches forward + left
    const cornerLeft = evaluatePlayerVehicleImpact({
      playerX: -36.5 - 0.95,
      playerZ: 1.95,
      vehicleX: -36.5,
      vehicleZ: 0,
      dirZ: 1,
      halfWidth: 1.0,
      halfLength: 2.2,
      speed: 9.0,
      isCar: true,
    });
    expect(cornerLeft.hitZone).toBe('FRONT_CORNER');
    expect(cornerLeft.pushOutX).toBeLessThan(-36.5 - 1.0);
    expect(cornerLeft.pushOutZ).toBeGreaterThan(2.2);
    expect(cornerLeft.impactVelX).toBeLessThan(-2.0);
    expect(cornerLeft.impactVelZ).toBeGreaterThan(2.5);

    // Side swipe deals strictly less HP damage than a direct front-center strike at the same speed
    const frontDmg = computeVehicleHitDamage({ isCar: true, speed: 9.0, hitZone: 'FRONT_CENTER' });
    const sideDmg = computeVehicleHitDamage({ isCar: true, speed: 9.0, hitZone: 'SIDE_SWIPE' });
    expect(sideDmg).toBeLessThan(frontDmg);
  });
});
