import { describe, expect, it, vi } from 'vitest';
import { Practice, pinX, point, wireHome } from './practice';
import { T568, grade, type Standard } from './cable';

vi.mock('../../audio/soundEngine', () => ({soundEngine: {playCableTool: vi.fn()}}));

function drag(m: Practice, x: number, y: number, toX: number, toY: number) {
  expect(m.start(point(x,y))).toBe(true);
  m.release(point(toX,toY));
}

function terminate(m: Practice, standard: Standard, depth=218, squeeze=148) {
  if (m.stage==='pick') drag(m,77,-77,315,-80);
  drag(m,-240,133,0,0);
  drag(m,-147,106,-147,26);
  drag(m,-97,-37,149,-37);
  expect(m.stage).toBe('sort');
  T568[standard].forEach((id,i)=>{
    const p=wireHome(id);
    drag(m,p.x,p.y,pinX(i),121);
  });
  drag(m,-407,190,394,190);
  drag(m,0,-190,0,-190+depth);
  drag(m,325,57,0,90);
  drag(m,321,-64,321,-64+squeeze);
  expect(m.stage).toBe('done');
}

describe('direct cable manipulation',()=>{
  it('rejects a miss, remembers excessive blade pressure, and clears the fault only on retermination',()=>{
    const m=new Practice();
    drag(m,77,-77,0,0);
    expect(m.stage).toBe('pick');
    drag(m,77,-77,310,-80);
    drag(m,-250,123,0,0);
    m.start(point(-147,106));
    m.move(point(-147,-6));
    m.release(point(-147,25));
    expect(m.end.cut).toBe(0);
    m.reset(0);
    expect(m.end.cut).toBeNull();
    expect(m.stage).toBe('strip');
  });
  it('latches only a complete scan, keeps its orientation on unplug and switches the PHY',()=>{
    const m=new Practice();
    m.guided=false;
    terminate(m,'B');
    m.show(1); terminate(m,'A');
    m.show('test');
    drag(m,-158,-119,111,0);
    drag(m,158,-119,-111,0);
    drag(m,-131,188,-95,188);
    expect(m.ready).toBe(false);
    for(let i=0;i<7;i++) m.scan();
    expect(m.ready).toBe(true);
    expect(m.map).toEqual([3,6,1,4,5,2,7,8]);
    drag(m,111,0,372,0);
    drag(m,-111,0,-372,0);
    expect(m.linked).toBe(true);
    drag(m,388,161,355,161);
    expect(m.linked).toBe(false);
    m.reset(1);
    expect(m.ready).toBe(false);
    expect(m.ends[0].stage).toBe('done');
    expect(m.plugs).toEqual([null,null]);
  });
  it('transfers partial seating and partial pressure into the tester without a preset result',()=>{
    const m=new Practice();
    terminate(m,'A',160);
    m.show(1);terminate(m,'A',218,112);
    expect(m.map).toEqual(Array(8).fill(null));
    m.reset(0);
    terminate(m,'A');
    expect(m.map).toEqual([1,2,3,4,5,null,null,null]);
    expect(grade(m.ends,'straight')).toBe(false);
    m.reset(1);
    terminate(m,'A');
    expect(grade(m.ends,'straight')).toBe(true);
  });
});
