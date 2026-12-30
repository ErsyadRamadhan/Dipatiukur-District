import { expect, it } from 'vitest';
import { createInitialCarPhysics, stepCarPhysics } from './DrivableCarController';

it('ramps pressure, stops consistently across frame rates and pauses before reversing', () => {
  const results = [30,60,120].map(fps => {
    const state = createInitialCarPhysics(0);
    state.speed = 16;
    const step = () => stepCarPhysics(state, { throttle:-1, steer:0, handbrake:false, boost:false }, 'SEDAN', 1/fps);
    let distance = -step().dz;
    expect(16 - state.speed).toBeLessThan(1/fps);
    for (let i=1; state.speed > 0 && i<4*fps; i++) distance -= step().dz;
    expect(state.speed).toBe(0);
    expect(distance).toBeGreaterThan(16);
    expect(distance).toBeLessThan(22);
    for (let i=0; i<Math.floor(.24*fps); i++) expect(step().speed).toBe(0);
    for (let i=0; i<Math.floor(.4*fps); i++) step();
    expect(state.speed).toBeLessThan(0);
    return distance;
  });
  expect(Math.max(...results)-Math.min(...results)).toBeLessThan(.025);
});

it('steps the rear out, lets counter-steering catch it, and regains grip across frame rates', () => {
  function slide(fps: number, direction: number, counter: number) {
    const car = createInitialCarPhysics(0);
    car.speed = 16.5;
    const drive = (steer: number, handbrake = false) => stepCarPhysics(car,
      { throttle:handbrake ? .4 : 1, steer, handbrake, boost:false }, 'SEDAN', 1/fps);
    for (let i=0; i<fps/2; i++) drive(direction,true);
    expect(car.lateralVel*direction).toBeGreaterThan(1);
    expect(Math.hypot(car.lateralVel,car.speed)).toBeLessThan(16.5);
    for (let i=0; i<fps/3; i++) drive(counter);
    const yaw = car.yaw * direction;
    for (let i=0; i<fps*2; i++) drive(0);
    expect(Math.abs(car.lateralVel)).toBeLessThan(.05);
    return yaw;
  }
  const left = slide(60,1,-1);
  expect(left).toBeLessThan(slide(60,1,1));
  expect(slide(60,-1,1)).toBeCloseTo(left,6);
  expect(slide(30,1,-1)).toBeCloseTo(left,5);
  expect(slide(144,1,-1)).toBeCloseTo(left,2);
});
