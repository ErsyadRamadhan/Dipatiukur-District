import { describe, expect, it } from 'vitest';
import { PoolTable, width } from './forklikPool';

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
