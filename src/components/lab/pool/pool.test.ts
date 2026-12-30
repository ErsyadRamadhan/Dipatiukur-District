import { describe, expect, it } from 'vitest';
import { PoolTable, length, radius, width } from '../../../lab3d/forklikPool';
import { predictContact } from './aim';
import { delivery, Pull } from './stroke';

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
