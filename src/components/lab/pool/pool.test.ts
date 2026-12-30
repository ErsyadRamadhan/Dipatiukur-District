import { describe, expect, it } from 'vitest';
import { Group } from 'three';
import { PoolTable, length, radius, width } from '../../../lab3d/forklikPool';
import { predictContact } from './aim';
import { delivery, Pull } from './stroke';
import { followShot, poseCue } from './equipment';
import { PoolStance } from './playerStance';

describe('Forklik 3D', () => {
  it('predicts first contact, rail reflection and scratches from the actual layout', () => {
    const t = new PoolTable(1);
    const hit = predictContact(t.balls, 0);
    expect(hit.ball).toBe(1);
    expect(hit.cx).toBeCloseTo(t.balls[1].x - 2*radius);
    expect(hit.vx).toBeCloseTo(0);
    expect(predictContact(t.balls, Math.PI/2).vy).toBeLessThan(0);
    expect(predictContact(t.balls, Math.atan2(-width/2, -length/4)).pocket).toBe(true);
  });

  it('cancels a fast return to the top on the power rail and only shoots on a downward release', () => {
    const pull = new Pull(0, 'rail');
    expect(pull.move(.93, 150)).toBe(0);
    expect(pull.move(.08, 184)).toBe(0);
    expect(pull.move(0, 202)).toBe(0);
    expect(pull.cancelled).toBe(true);
    pull.move(.06, 219);
    expect(pull.release()).toBe(0);
    const next = new Pull(250, 'rail');
    expect(next.release()).toBe(0);
    expect(next.move(.025, 300)).toBe(0);
    expect(next.release()).toBe(0);
    next.move(.85, 400);
    expect(next.move(.38, 440)).toBe(0);
    expect(next.release()).toBeCloseTo(.38);
  });

  it.each([8, 9] as const)('keeps the bridge planted through draw and contact in %i-ball', mode => {
    const table = new PoolTable(1, mode);
    const cue = {pivot: new Group(), shaft: new Group()};
    cue.pivot.rotation.order = 'YXZ';
    cue.pivot.add(cue.shaft);
    const floor = new Group();
    floor.position.set(-12, 14.67 + .847, -75);
    floor.rotation.y = Math.PI / 2;
    floor.add(cue.pivot);
    const stance = new PoolStance();
    const {x, y} = table.balls[0];
    const pose = {x, y, angle: 0, pull: .012, side: 0, top: 0};
    poseCue(cue, table, pose);
    stance.sample(cue.pivot, cue.shaft, 1, true);
    const anchor = stance.bridge.clone(), initial = stance.grip.clone();
    expect(stance.feet.y).toBeCloseTo(14.67);
    expect(floor.worldToLocal(stance.feet.clone()).x).toBeLessThan(-.2);
    poseCue(cue, table, {...pose, pull: .252});
    stance.sample(cue.pivot, cue.shaft, 1, false);
    expect(stance.bridge.distanceTo(anchor)).toBeLessThan(.00001);
    expect(stance.grip.distanceTo(initial)).toBeCloseTo(.24);
    table.apply(table.makeShot('a', 'b', 'Azka', 0, 3));
    table.advance(.12);
    const weight = followShot(cue, table);
    expect(weight).toBeGreaterThan(0);
    stance.sample(cue.pivot, cue.shaft, weight, false);
    expect(table.balls[0].x).toBeGreaterThan(x + .1);
    expect(stance.bridge.distanceTo(anchor)).toBeLessThan(.00001);
    expect(stance.grip.clone().sub(initial).dot(stance.forward)).toBeGreaterThan(.04);
    table.advance(.55, true);
    expect(followShot(cue, table)).toBe(0);
  });

  it('taps do not shoot, full pulls hit harder, slow returns cancel, and forward strokes can hit', () => {
    const input = new Pull(0);
    input.hold(75);
    expect(input.release()).toBe(0);
    input.move(.5, 200);
    expect(input.release()).toBe(.5);
    input.move(.1, 950);
    expect(input.move(0, 1000)).toBe(0);
    expect(input.release()).toBe(0);
    input.move(1, 1200);
    expect(input.move(.01, 1300)).toBeGreaterThan(.9);
    const hit = delivery(1,1,0,0,0);
    expect(hit.speed).toBeGreaterThan(7);
    expect(hit.speed).toBeGreaterThan(delivery(1,1,.4,0,0).speed);
    expect(hit.speed).toBeGreaterThan(delivery(.8,.8,0,0,0).speed);
  });
});

describe('Forklik 8-ball', () => {
  const fresh = () => new PoolTable(1, 8);
  function pocket(id: number, own = false, cleared = false) {
    const t = fresh();
    const shot = t.makeShot('a', 'b', 'Anisa', -Math.PI/2, 2);
    shot.layout.fill(null);
    shot.layout[0] = [1.33, .7];
    if (!cleared) shot.layout[5] = [.6, .3];
    shot.layout[8] = [2, .6];
    shot.layout[id] = [1.33, .36];
    shot.count = 3;
    if (own) shot.assignment = {player: 'a', group: 'solid'};
    t.apply(shot);
    t.advance(16);
    return t;
  }
  it('switches modes on the same table and replays a complete 15-ball break for a late joiner', () => {
    const t = new PoolTable(1), peer = new PoolTable(1);
    expect(t.apply(t.newRack(8, 'a', 'Anisa'))).toBe(true);
    expect(t.balls.length).toBe(16);
    expect(t.balls[8].y).toBeCloseTo(width/2);
    const shot = t.makeShot('a', 'b', 'Anisa', 0, 5);
    t.apply(shot);
    t.advance(16);
    expect(peer.apply(shot, t.elapsed + 1/240)).toBe(true);
    expect(peer.balls).toEqual(t.balls);
    expect(peer.mode).toBe(8);
    expect(peer.assignment).toBeUndefined();
    expect(peer.apply(t.newRack(9, 'a', 'Anisa'))).toBe(true);
    expect(peer.balls.length).toBe(10);
  });
  it('assigns groups, keeps a legal pot, passes on wrong contact and restores groups from one shot', () => {
    const t = pocket(13);
    expect(t.groupFor('a')).toBe('stripe');
    expect(t.groupFor('b')).toBe('solid');
    expect(t.turn).toBe('a');
    expect(t.canHit(8,'a')).toBe(true);
    const foul = pocket(15, true);
    expect(foul.foul).toBe('Salah bola pertama');
    expect(foul.turn).toBe('b');
    const late = new PoolTable(1);
    late.apply(foul.last!, 16);
    expect(late.assignment).toEqual(foul.assignment);
    expect(late.balls).toEqual(foul.balls);
  });
  it('loses on an early eight and wins after clearing the group', () => {
    expect(pocket(8, true).loser).toBe('Anisa');
    expect(pocket(8, true, true).winner).toBe('Anisa');
  });
});
