import { describe, expect, it } from 'vitest';
import { createInitialCarPhysics, evaluateCarWallCrash, stepCarPhysics } from './DrivableCarController';
import { collideVehicles, driverBody, moveDriverSlide, parkedBody, slideStep, vehicleMass } from './vehicleContact';

const box = (x: number, z: number) => ({ x, z, yaw: 0, halfLength: 2, halfWidth: .9 });

function rearEnd(offset: number, speed = 12) {
  const van = { speed, yaw: 0 };
  const car = { speed: 0, yaw: 0 };
  const a = () => driverBody(van, vehicleMass.VAN);
  const b = () => driverBody(car, vehicleMass.HATCHBACK);
  collideVehicles(a(), b(), 0, 1, box(offset, 4), box(0, 0));
  return { a: a(), b: b(), car };
}

describe('contact patch', () => {
  it('keeps parking grip against a tap, pushes a hatchback further than an SUV and settles at either frame rate', () => {
    function move(speed: number, mass: number, fps: number) {
      const slide = {x:0,z:0};
      collideVehicles(driverBody({ speed, yaw:0 }, vehicleMass.MPV), parkedBody(slide, mass),
        0, 1, box(0,4), box(0,0));
      let distance = 0;
      for (let i = 0; i < fps * 4; i++) distance -= slideStep(slide, 1/fps).dz;
      expect(slide.z).toBe(0);
      return distance;
    }
    expect(move(.45, vehicleMass.HATCHBACK, 60)).toBe(0);
    const light = move(12, vehicleMass.HATCHBACK, 30);
    expect(light).toBeGreaterThan(move(12, vehicleMass.SUV, 30));
    expect(light).toBeCloseTo(move(12, vehicleMass.HATCHBACK, 120), 5);
  });

  it('preserves linear momentum, trades translation for rotation at a corner and dissipates energy', () => {
    const centre = rearEnd(0);
    expect(centre.b.spin).toBe(0);
    for (const offset of [-1.3, 1.3]) {
      const { a, b } = rearEnd(offset);
      expect(a.vx*a.mass + b.vx*b.mass).toBeCloseTo(0);
      expect(a.vz*a.mass + b.vz*b.mass).toBeCloseTo(-12*a.mass);
      expect(Math.sign(b.spin!)).toBe(Math.sign(offset));
      expect(Math.abs(b.vz)).toBeLessThan(Math.abs(centre.b.vz));
      const energy = [a, b].reduce((e, body) => e + .5 * body.mass *
        (body.vx**2 + body.vz**2 + (4+.9**2)/3 * body.spin!**2), 0);
      expect(energy).toBeLessThan(.5*a.mass*12**2);
    }
  });
  it('keeps a glancing hit tangential and ignores separation', () => {
    const state = { speed: 18, yaw: 0, lateralVel: 1 };
    const other = { speed: 0, yaw: 0 };
    const hit = () => collideVehicles(driverBody(state, 1300), driverBody(other, 1300), -1, 0);
    expect(hit()).toBe(1);
    expect(state.speed).toBeGreaterThan(17.8);
    expect(hit()).toBe(0);
  });
  it('damps rotation over time independent of frame rate', () => {
    const result = [30, 60, 120].map(fps => {
      const { car } = rearEnd(1);
      for (let i = 0; i < fps * 3; ++i) moveDriverSlide(car, { dx: 0, dz: 0 }, 1/fps);
      expect(car.yaw).toBeGreaterThan(.15);
      expect(driverBody(car, vehicleMass.HATCHBACK).spin ?? 0).toBe(0);
      return car.yaw;
    });
    expect(Math.max(...result)-Math.min(...result)).toBeLessThan(.001);
  });
});

it('distinguishes a blocked bumper from a wall and measures lateral wall speed in a slide', () => {
  const input = {preSignedSpeed:12,driveFwdX:0,driveFwdZ:-1,intendedDx:0,intendedDz:-.2,
    actualDx:0,actualDz:0,wallBlocked:false,wallPushX:0,wallPushZ:0};
  expect(evaluateCarWallCrash(input).wallCrashTriggered).toBe(false);
  const scrape = evaluateCarWallCrash({...input,actualDz:-.2,lateralVel:4,wallBlocked:true,wallPushX:-.03});
  expect(scrape.wallNormalSpeed).toBe(4);
  expect(scrape.wallCrashTriggered).toBe(true);
});

it('moves a stationary car sideways after a corner impact and transfers pressure along a queue', () => {
  const car = createInitialCarPhysics(0);
  const hit = driverBody({speed:9,yaw:-Math.PI/2},vehicleMass.SUV);
  collideVehicles(hit,driverBody(car,vehicleMass.SEDAN),-1,0,
    {...box(-2.9,1),yaw:Math.PI/2}, box(0,0));
  expect(car.yawVel).toBeGreaterThan(0);
  const step = stepCarPhysics(car,{throttle:0,steer:0,boost:false,handbrake:false},'SEDAN',1/60);
  expect(step.dx).toBeGreaterThan(.01);
  const first = {x:0,z:0}, second = {x:0,z:0};
  collideVehicles(driverBody({speed:.55,yaw:0},vehicleMass.SUV),parkedBody(first,1120,true),0,1);
  expect(first.z).toBeLessThan(0);
  const van = driverBody({speed:13,yaw:0},vehicleMass.VAN);
  collideVehicles(van,parkedBody(first,1120),0,1);
  const before = first.z;
  collideVehicles(parkedBody(first,1120,true),parkedBody(second,1380),0,1);
  expect(second.z).toBeLessThan(-1);
  expect(first.z*1120 + second.z*1380).toBeCloseTo(before*1120);
});
