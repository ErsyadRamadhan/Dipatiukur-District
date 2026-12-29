import { describe, expect, it } from 'vitest';
import { PoolTable, width } from './forklikPool';
import { Vector3 } from 'three';
import { forklikAction, moveUpstairs, upstairs } from './ForklikRoom';
import { DIPATI_UKUR_SHIFT_X, PLAYER_EYE_HEIGHT, getCourtyardGroundY, resolvePlayerMovement } from './labLayout';

it('reaches the lift from the parking entrance, connects both landings and opens onto the pool room',()=>{
  const shift = DIPATI_UKUR_SHIFT_X;
  const p = new Vector3(-31 + shift, 1.26 + PLAYER_EYE_HEIGHT, -68.6);
  expect(forklikAction(p)).toBeUndefined();
  for (const [x,z] of [[-24,-68.6],[-24,-77.5],[-21,-77.5],[-21,-80],[-17.7,-80],[-17.7,-82.11]]) {
    const ground = getCourtyardGroundY(p.x,p.z);
    for (let i=0;i<150;i++) {
      const next = resolvePlayerMovement(p.x,p.z,p.x+Math.max(-.1,Math.min(.1,x+shift-p.x)),
        p.z+Math.max(-.1,Math.min(.1,z-p.z)),undefined,undefined,false,undefined,ground);
      p.set(next.x,ground+PLAYER_EYE_HEIGHT,next.z);
    }
    expect(p.x).toBeCloseTo(x+shift);
    expect(p.z).toBeCloseTo(z);
  }
  const upper = forklikAction(p)!.destination!;
  expect(upstairs(upper)).toBe(true);
  expect(forklikAction(upper)!.destination!.distanceTo(p)).toBeLessThan(.01);
  for (let i=0;i<14;i++) moveUpstairs(upper,.1,0);
  for (let i=0;i<46;i++) moveUpstairs(upper,0,.1);
  expect(forklikAction(upper)?.table).toBe(1);
});

describe('Forklik 9-ball', () => {
  it('replays a break at a different frame rate and ignores duplicate or cross-table shots', () => {
    const a = new PoolTable(1), b = new PoolTable(1);
    const shot = a.makeShot('a','b','A',0,4);
    expect(new PoolTable(2).apply(shot)).toBe(false);
    expect(a.apply(shot)).toBe(true);
    for (let i=0; i<600; i++) a.advance(1/30);
    expect(b.apply(shot, a.elapsed)).toBe(true);
    b.advance(1/60);
    expect(a.moving).toBe(false);
    expect(b.balls).toEqual(a.balls);
    expect(b.apply(shot)).toBe(false);
    expect(a.foul).toBe('');
    expect(a.balls[1].x).not.toBe(2.66*.75);
  });
  it('passes a scratch to the other player and provides a clear spot for the cue ball', () => {
    const t = new PoolTable(1);
    t.apply(t.makeShot('a','b','A',Math.atan2(-width/2,-2.66/4),3));
    t.advance(15);
    expect(t.foul).toBe('Bola putih masuk');
    expect(t.turn).toBe('b');
    expect(t.canPlace(t.balls[0].x,t.balls[0].y)).toBe(true);
  });
  it('awards the nine on a legal shot and allows a fresh rack', () => {
    const t = new PoolTable(1);
    const shot=t.makeShot('a','b','A',-Math.PI/2,2);
    shot.layout=shot.layout.map(()=>null);
    shot.layout[0]=[1.33,.7];
    shot.layout[9]=[1.33,.36];
    t.apply(shot);
    t.advance(15);
    expect(t.winner).toBe('A');
    t.apply(t.makeShot('a','b','A',0,1));
    expect(t.target).toBe(1);
    expect(t.winner).toBe('');
    expect(t.moving).toBe(false);
  });
});
