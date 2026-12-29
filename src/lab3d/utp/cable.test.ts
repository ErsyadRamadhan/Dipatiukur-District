import {describe,expect,it} from 'vitest';
import {T568, grade, wireMap, hasLink, scoreJacket, putWire, newCable, type Cable, type Standard} from './cable';

function assembled(left: Standard, right: Standard): Cable {
  const ends=newCable();
  for (const i of [0,1] as const) {
    Object.assign(ends[i], {stage:'sort',depth:1,pressure:1});
    T568[i?right:left].forEach((wire,pin)=>putWire(ends[i],wire,pin));
    ends[i].stage='done';
  }
  return ends;
}

describe('UTP continuity and 100BASE-TX',()=>{
  it.each(['A','B'] as const)('accepts straight T568%s on both ends',s=>{
    const ends=assembled(s,s);
    expect(wireMap(ends)).toEqual([1,2,3,4,5,6,7,8]);
    expect(grade(ends,'straight')).toBe(true);
    expect(hasLink(ends,false)).toBe(true);
  });
  it('crosses TX/RX in both directions and needs auto MDI-X for PC to switch',()=>{
    const ends=assembled('A','B');
    for(const i of [0,1] as const)expect(wireMap(ends,i)).toEqual([3,6,1,4,5,2,7,8]);
    expect(grade(ends,'straight')).toBe(false);
    expect(grade(ends,'cross')).toBe(true);
    expect(hasLink(ends,false)).toBe(false);
    expect(hasLink(ends,true)).toBe(true);
  });
  it('preserves a non-standard permutation and reverses it at the other port',()=>{
    const ends=assembled('A','A');
    ends[0].stage='sort';
    putWire(ends[0],2,1);
    putWire(ends[0],0,0);
    expect(new Set(ends[0].pins).size).toBe(8);
    ends[0].stage='done';
    expect(wireMap(ends).slice(0,3)).toEqual([3,1,2]);
    expect(wireMap(ends,1).slice(0,3)).toEqual([2,3,1]);
    expect(grade(ends,'straight')).toBe(false);
    expect(hasLink(ends,true)).toBe(false);
  });
  it('distinguishes a split pair from an open',()=>{
    const ends=assembled('B','B');
    for (const e of ends) [e.pins[0],e.pins[2]]=[e.pins[2],e.pins[0]];
    expect(wireMap(ends)).toEqual([1,2,3,4,5,6,7,8]);
    expect(hasLink(ends,true)).toBe(false);
    expect(grade(ends,'straight')).toBe(false);
  });
  it('retains the cut conductor through assembly, independent of pin position',()=>{
    const ends=assembled('A','B');
    scoreJacket(ends[1],.88);
    ends[1].stage='done';
    expect(wireMap(ends)).toEqual([3,6,null,4,5,2,7,8]);
    expect(wireMap(ends,1)[0]).toBeNull();
    expect(hasLink(ends,true)).toBe(false);
  });
  it('detects a shallow plug and partial pressure, including unused pairs',()=>{
    const ends=assembled('B','B');
    ends[0].depth=.80;
    expect(wireMap(ends)).toEqual(Array(8).fill(null));
    ends[0].depth=1;
    ends[1].pressure=.87;
    expect(wireMap(ends)).toEqual([1,2,3,4,5,6,7,null]);
    expect(grade(ends,'straight')).toBe(false);
    expect(hasLink(ends,false)).toBe(true);
    ends[1].pressure=.5;
    expect(hasLink(ends,true)).toBe(false);
  });
});
