import { describe, expect, it, vi } from 'vitest';
import { Desk, getDesk } from './desk';
import { T568 } from './cable';
import { point } from './practice';

vi.mock('../../audio/soundEngine', () => ({soundEngine: {playCableTool: vi.fn()}}));

describe('workstation RJ45 replication', () => {
  it('isolates desks and never persists a held tool', () => {
    const source = getDesk('PC-01');
    const spectator = new Desk();
    const seen = vi.fn();
    spectator.subscribe(seen);
    source.setMode('rj45');
    expect(source.practice.start(point(77,-77))).toBe(true);
    source.practice.move(point(315,-80));
    expect(spectator.receive(1,source.mode,source.snapshot(true))).toBe(true);
    expect(spectator.practice.drag?.p.x).toBe(315);
    expect(source.snapshot().drag).toBeNull();
    source.practice.release(point(315,-80));
    expect(spectator.receive(2,source.mode,source.snapshot())).toBe(true);
    expect(spectator.practice.stage).toBe('strip');
    expect(spectator.practice.drag).toBeNull();
    expect(getDesk('PC-02').mode).toBe('pc');
    expect(getDesk('PC-02').practice.stage).toBe('pick');
    expect(seen.mock.calls).toEqual([['remote'],['remote']]);
  });

  it('preserves crossover faults, tester orientation and results through a PC round trip', () => {
    const owner = new Desk(), viewer = new Desk();
    const m=owner.practice;
    m.task='cross';m.guided=false;
    m.ends.forEach((e,i)=>Object.assign(e,{stage:'done',pins:[...(i?T568.A:T568.B)],depth:1,pressure:1}));
    m.ends[1].cut=2;
    m.show('test');
    m.plugs=['remote','master'];m.scanMaster=1;m.powered=true;m.scanned=255;m.tick=6;
    const data=JSON.parse(JSON.stringify(owner.snapshot()));
    expect(viewer.receive(10,'pc',data)).toBe(true);
    expect(viewer.receive(11,'rj45',data)).toBe(true);
    expect(viewer.practice.map).toEqual(m.map);
    expect(viewer.practice.map[0]).toBeNull();
    expect(viewer.practice.result).toEqual(m.result);
    expect(viewer.snapshot()).toEqual(data);
    m.reset();
    expect(viewer.practice.stage).toBe('test');
    expect(viewer.receive(10,'pc')).toBe(false);
    expect(viewer.mode).toBe('rj45');
  });

  it('discards malformed pins and slots without poisoning the revision', () => {
    const viewer=new Desk(), bad=viewer.snapshot();
    bad.ends[0].pins[1]=8;
    expect(viewer.receive(100,'rj45',bad)).toBe(false);
    expect(viewer.receive(99,'rj45',{...viewer.snapshot(),side:3 as 0})).toBe(false);
    expect(viewer.receive(5,'rj45',viewer.snapshot())).toBe(true);
    expect(viewer.nextStamp(4)).toBe(6);
  });
});
