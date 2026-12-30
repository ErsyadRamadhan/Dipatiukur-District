import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { atDoor, ForklikLift, inCab, type LiftPhase } from './ForklikLift';
import { floorY, north, shaft, west, type ForklikFloor } from './forklikFloors';
import { forklikAction, forklikBlocksStreet, moveUpstairs } from './ForklikRoom';
import { PLAYER_EYE_HEIGHT } from './labLayout';

const point = (floor: ForklikFloor, x:number, z=shaft.center) =>
  new Vector3(west+x, floorY(floor)+PLAYER_EYE_HEIGHT, north+z);

describe('Forklik passenger lift', () => {
  it('keeps the street through both windows and masks it only behind the solid walls or closed cab', () => {
    const camera = new PerspectiveCamera(60, 16/9, .03, 400);
    function turn(yaw: number) {
      camera.rotation.y = yaw;
      camera.updateMatrixWorld(true);
    }
    for (const level of [2,3,4] as const) {
      camera.position.copy(point(level, 11.12, 11.22));
      turn(0);
      expect(forklikBlocksStreet(camera, level, false)).toBe(true);
      for (const yaw of [Math.PI/2, Math.PI, .55]) {
        turn(yaw);
        expect(forklikBlocksStreet(camera, level, false)).toBe(false);
      }
      camera.position.copy(point(level, 3.4));
      expect(forklikBlocksStreet(camera, level, true)).toBe(true);
      camera.position.x += 2;
      expect(forklikBlocksStreet(camera, level, true)).toBe(false);
    }
    camera.position.copy(point(1, 11.12, 11.22));
    turn(0);
    expect(forklikBlocksStreet(camera, 1, false)).toBe(false);
  });

  it('opens in place, closes before accelerating and stops level before unlocking',()=>{
    const lift=new ForklikLift();
    lift.press({button:1,hall:true},100);
    lift.advance(625);
    expect(lift.door).toBeCloseTo(.5);
    expect(lift.move(point(1,4.42),-.25,0)).toBe(false);
    lift.advance(1200);
    const p=point(1,4.42);
    for (let i=0;i<12;i++) lift.move(p,-.1,0);
    expect(inCab(p)).toBe(true);
    lift.press({button:4},1200);
    lift.advance(2390);
    expect(lift.state.phase).toBe('closing');
    expect(lift.door).toBeGreaterThan(0);
    expect(lift.y).toBe(floorY(1));
    let last=lift.y;
    const phases=new Set<LiftPhase>();
    for (let time=2400;time<13500;time+=16) {
      lift.advance(time);
      phases.add(lift.state.phase);
      if (lift.travelling) {
        expect(lift.door).toBe(0);
        expect(lift.y).toBeGreaterThanOrEqual(last);
        expect(lift.y-last).toBeLessThan(.032);
        expect(lift.press({button:'open'},time)).toBe(false);
        for(let i=0;i<3;i++) lift.move(p,.08,0);
        expect(inCab(p)).toBe(true);
      }
      last=lift.y;
    }
    expect([...phases]).toEqual(['closing','departing','moving','levelling','opening','open']);
    expect(lift.y).toBe(floorY(4));
    expect(lift.open).toBe(true);
  });

  it('keeps the sensor active on the landing, reverses closing and resumes after clearance',()=>{
    const lift=new ForklikLift();
    lift.press({button:1,hall:true},0);
    lift.advance(1400);
    lift.press({button:3},1450);
    lift.advance(2440);
    expect(lift.state.phase).toBe('closing');
    const open=lift.door;
    const feet=point(1,4.13);
    expect(atDoor(feet,1)).toBe(true);
    expect(atDoor(feet,2)).toBe(false);
    lift.advance(2450,atDoor(feet,1));
    expect(lift.state.phase).toBe('opening');
    expect(lift.door).toBeCloseTo(open);
    lift.advance(10400,true);
    expect(lift.open).toBe(true);
    expect(lift.floor).toBe(1);
    lift.advance(21100,false);
    expect(lift.floor).toBe(3);
    expect(lift.open).toBe(true);
  });

  it('answers remote calls once and catches up after a suspended frame',()=>{
    const owner=new ForklikLift(), guest=new ForklikLift();
    owner.press({hall:true,button:3},0);
    owner.advance(1350);
    expect(owner.press({button:3,hall:true},1350)).toBe(false);
    expect(owner.press({button:4,hall:true},1350)).toBe(true);
    expect(owner.press({button:4,hall:true},1360)).toBe(false);
    expect(guest.restore(JSON.parse(JSON.stringify(owner.state)),1850)).toBe(true);
    for(const time of [1850,5100,6620,8950,14600,16500,28000]) {
      owner.advance(time);
      guest.advance(time);
      expect(guest.y).toBeCloseTo(owner.y);
      expect(guest.door).toBeCloseTo(owner.door);
      expect(guest.state).toEqual(owner.state);
    }
    expect(guest.state.phase).toBe('idle');
    expect(guest.floor).toBe(4);
    expect(guest.restore({...owner.state,queue:[7 as ForklikFloor]},30000)).toBe(false);
    expect(guest.restore({...owner.state,at:NaN},30000)).toBe(false);
  });

  it('makes the same trip at 30, 60 and 144 fps with close and re-open controls',()=>{
    const traces=[30,60,144].map(fps=>{
      const lift=new ForklikLift();
      lift.press({button:1,hall:true},0);
      lift.advance(1300);
      lift.press({button:'close'},1300);
      lift.advance(1860);
      expect(lift.state.phase).toBe('closing');
      lift.press({button:'open'},1860);
      lift.advance(3000);
      expect(lift.open).toBe(true);
      lift.press({button:4},3000);
      const trace:number[]=[];
      for(let i=1;i<=fps*15;i++) {
        lift.advance(3000+i*1000/fps);
        if(i%fps===0) trace.push(lift.y,lift.door);
      }
      return trace;
    });
    expect(traces[1]).toEqual(traces[0]);
    expect(traces[2]).toEqual(traces[0]);
  });

  it('opens the wash alcove and WC, and blocks the counter only on L2',()=>{
    for (const floor of [2,3,4] as const) {
      const p=point(floor,8.04,3.8);
      moveUpstairs(p,0,-2.53);
      expect(p.z-north).toBeCloseTo(1.27);
      moveUpstairs(p,3.02,0);
      expect(p.x-west).toBeCloseTo(11.06);
      moveUpstairs(p,0,-1.08);
      expect(p.z-north).toBeGreaterThan(1.15);
      const w=point(floor,5.63,1.02);
      moveUpstairs(w,-3.27,0);
      expect(w.x-west).toBeCloseTo(2.36);
      moveUpstairs(w,0,1.87);
      expect(w.z-north).toBeLessThan(1.7);
      const c=point(floor,9.24,4.22);
      moveUpstairs(c,2.11,0);
      if(floor===2) expect(c.x-west).toBeLessThan(10.2);
      else expect(c.x-west).toBeCloseTo(11.35);
      expect(forklikAction(point(floor,5.2))?.call).toBe(floor);
    }
  });
});
