import { describe, expect, it } from 'vitest';
import { ball, cushion, stepBalls, strike } from './forklikMotion';
import { PoolTable, width } from './forklikPool';
import { Vector3 } from 'three';
import { forklikAction, moveUpstairs, tableFrames, upstairs } from './ForklikRoom';
import { ForklikLift, inCab } from './ForklikLift';
import { DIPATI_UKUR_SHIFT_X, PLAYER_EYE_HEIGHT, getCourtyardGroundY, resolvePlayerMovement } from './labLayout';

it('reaches the lift from parking and walks through its doors to the L2 pool room',()=>{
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
  const lift = new ForklikLift();
  expect(forklikAction(p)?.call).toBe(1);
  expect(lift.press({hall:true,button:1},0)).toBe(true);
  expect(lift.move(p,-.1,0)).toBe(false);
  lift.advance(1150);
  for(let i=0;i<17;i++) if(!lift.move(p,-.1,0)) p.x-=.1;
  expect(inCab(p)).toBe(true);
  expect(forklikAction(p)?.panel).toBe(true);
  lift.press({button:2},1250);
  lift.advance(8430);
  expect(lift.open).toBe(true);
  p.y=lift.y+PLAYER_EYE_HEIGHT;
  expect(upstairs(p)).toBe(true);
  for(let i=0;i<31;i++) if(!lift.move(p,.1,0)) moveUpstairs(p,.1,0);
  expect(inCab(p)).toBe(false);
  for(let i=0;i<46;i++) moveUpstairs(p,0,.1);
  expect(forklikAction(p)?.table).toBe(1);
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

describe('Forklik live room', () => {
  it('aligns each playable bed and its collision with the same local frame', () => {
    expect(tableFrames).toHaveLength(12);
    expect(tableFrames.filter(f => f.red)).toHaveLength(3);
    for (const [i,t] of tableFrames.entries()) {
      const p = t.center.clone();
      p.y += PLAYER_EYE_HEIGHT - .847;
      p.z += i%4 === 3 ? -1.55 : 1.55;
      if (t.red) { p.x += 1.64; p.z = t.center.z; }
      expect(forklikAction(p)?.table).toBe(i+1);
      for (let j=0;j<16;j++) moveUpstairs(p, t.red ? -.08 : 0, t.red ? 0 : i%4===3 ? .08 : -.08);
      expect(Math.abs(p.x-t.center.x)>t.hx || Math.abs(p.z-t.center.z)>t.hz).toBe(true);
    }
  });

  it('splits a rack on both sides and replays the same poses at 30, 60 and 144 Hz', () => {
    const t = new PoolTable(3,8);
    const shot = t.makeShot('a','b','Meja 3',0,6,.08,-.12);
    const frames = [30,60,144].map(fps => {
      const p = new PoolTable(3);
      expect(p.apply(shot)).toBe(true);
      for (let i=0; i<fps; i++) p.advance(1/fps);
      return p;
    });
    expect(frames[0].balls).toEqual(frames[1].balls);
    expect(frames[2].balls).toEqual(frames[1].balls);
    const spread = frames[0].balls.slice(1).filter(b=>b.out || Math.abs(b.y-width/2)>.15);
    expect(spread.length).toBeGreaterThanOrEqual(6);
    const peer = new PoolTable(3);
    expect(peer.apply(JSON.parse(JSON.stringify(shot)),1)).toBe(true);
    expect(peer.balls).toEqual(frames[0].balls);
  });

  it('translates top and bottom tip offsets into follow and draw, with side spin off the rail', () => {
    const roll = (top: number) => {
      const cue=ball(.6,.7), target=ball(.85,.7);
      strike(cue,0,3,0,top);
      for(let i=0;i<65;i++) stepBalls([cue,target],{contact(){},pocket(){}});
      return cue.vx;
    };
    expect(roll(.34)).toBeGreaterThan(.15);
    expect(roll(-.34)).toBeLessThan(-.15);
    for (const direction of [-1,1]) {
      const cue=ball(.5,.7);
      strike(cue,0,2,direction*.33,0);
      cushion(cue,-1,0);
      expect(cue.vx).toBeLessThan(0);
      expect(cue.vy*direction).toBeGreaterThan(0);
    }
  });

  it('delivers valid follow-up shots after breaks and angled shots across all four tables', () => {
    for (const id of [1,2,3,4] as const) {
      const table = new PoolTable(id,id%2 ? 9 : 8);
      for(let i=0;i<25;i++) {
        if(table.over) table.apply(table.newRack(table.mode,'a','Test'));
        const cue = table.balls[0], target = table.balls.find((b,j)=>!b.out && j && table.canHit(j,'a'))!;
        const angle = Math.atan2(target.y-cue.y, target.x-cue.x);
        const shot = table.makeShot('a','b','Test',angle+i*.00011,8-i%6,.21,.19);
        expect(table.apply(shot), 'table '+id+' shot '+i).toBe(true);
        table.advance(16);
        expect(table.moving).toBe(false);
      }
    }
  });
});
