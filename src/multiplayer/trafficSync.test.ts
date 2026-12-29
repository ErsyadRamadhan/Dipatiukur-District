import {describe, expect, it, vi} from 'vitest';
import { Group } from 'three';
import type {TrafficAgent} from '../lab3d/StreetTrafficSystem';
import {TrafficSync, packTraffic, type TrafficPacket} from './trafficSync';

function vehicle(id:string,x:number) {
  const root=new Group();
  root.position.set(x,-3.25,-518.64);
  root.rotation.y=-1.57;
  return {id,kind:'CAR',root,currentSpeed:12.3,dirZ:-1,roamCity:true} as TrafficAgent;
}
describe('city traffic stream',()=>{
  it('matches by id, rejects stale packets, replays signed coordinates and releases stalled hosts',()=>{
    const host=vehicle('a',-142.75), peer=vehicle('a',5);
    const t=new TrafficSync(), send=vi.fn();
    const frame:TrafficPacket={from:'leader',epoch:1,seq:1};
    const begin=(ms:number)=>t.begin([peer],'viewer',ms,send);
    expect(begin(0)).toBe(false);
    t.receive(frame,10);
    begin(20);
    t.receive({...frame,seq:3,cars:packTraffic([vehicle('b',14),host])},50);
    t.receive({...frame,seq:2,cars:packTraffic([vehicle('a',23)])},51);
    expect(begin(60)).toBe(true);
    t.follow(.02,vi.fn());
    expect(peer.root.position.x).toBeCloseTo(-142.873,2);
    expect(peer.root.position.z).toBeCloseTo(-518.64,2);
    expect(peer.root.position.y).toBe(-3.25);
    expect(peer.currentSpeed).toBe(12.3);
    expect(peer.root.rotation.y).toBeCloseTo(-1.57);
    expect(begin(990)).toBe(false);
    t.resume(vi.fn());
    expect(begin(2010)).toBe(false);
    expect(send.mock.calls.at(-1)?.[0].cars).toBeUndefined();
  });
  it('keeps the pump queue across a channel reset and only restores it once',()=>{
    const host=new TrafficSync(), viewer=new TrafficSync(), source=vehicle('van',5), copy=vehicle('van',0);
    const send=vi.fn(), restore=vi.fn();
    source.fuelStop={station:'Dago',phase:'WAIT',waitSec:3.2,distance:0,
      path:{points:[{x:2,z:5},{x:4,z:6}]}} as TrafficAgent['fuelStop'];
    host.begin([source],'a',0,send);
    viewer.begin([copy],'b',0,p=>host.receive(p,1));
    viewer.receive(send.mock.calls[0][0],2);
    viewer.begin([copy],'b',3,vi.fn());
    host.begin([source],'a',200,send);
    viewer.receive(send.mock.calls[1][0],205);
    expect(viewer.begin([copy],'b',210,vi.fn())).toBe(true);
    viewer.follow(.02,vi.fn());
    viewer.reset();
    viewer.resume(restore,[copy]);
    viewer.resume(restore,[copy]);
    expect(restore).toHaveBeenCalledTimes(1);
    expect(restore).toHaveBeenCalledWith(copy,[1,1,3.2,0,2,5,4,6]);
  });
  it('does not echo followers or accept remote impacts far from the sender',()=>{
    const host=new TrafficSync(),a=vehicle('car',2),send=vi.fn(),apply=vi.fn();
    host.begin([a],'a',0,send);
    const hit={id:a.id,dx:4,dz:0,fall:0};
    const packet={from:'z',epoch:Date.now()+5,seq:1,hit};
    host.receive(packet,1,{position:{x:60,z:0}} as never);
    host.drain(apply);
    expect(apply).not.toHaveBeenCalled();
    host.receive({...packet,seq:2},2,{position:a.root.position} as never);
    host.drain(apply);
    expect(apply).toHaveBeenCalledTimes(1);
    host.begin([a],'a',500,send);
    expect(send.mock.calls.at(-1)?.[0].cars).toBe(packTraffic([a]));
  });
});
