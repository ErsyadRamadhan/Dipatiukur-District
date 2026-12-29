import { describe, expect, it } from 'vitest';
import type { PlayerStateBroadcastPayload, RideImpact } from '../multiplayer/types';
import { grantSeats, nearestRide, PeerContacts, rideBounds } from './peerRides';

const at = {x:0,y:1.7,z:0};
const now = 10000;
function peer(id: string, z = 0) {
  return { player_id:id, sent_at:now, position:{...at,z}, rotation:{yaw:0,pitch:0} } as PlayerStateBroadcastPayload;
}
function rider(id: string) {
  return {...peer(id), passenger:{driverId:'d',vehicleId:'v'}};
}
const bike = {variant:'MATIC' as const,worldBikeId:'v',leanZ:0,bodyHex:0,speed:0};
const car = {variant:'SEDAN' as const,worldCarId:'v',steer:0,bodyHex:0,speed:0};

describe('shared vehicles',()=>{
  it('keeps a seated passenger in the same car across a driver change',()=>{
    const passenger = {...rider('a'), passenger:{driverId:'old',vehicleId:'v',seatedCar:true}};
    const peers = {a:passenger};
    expect(grantSeats(peers,[],'new','v',at,0,3,'SEDAN',now)).toEqual(['a']);
    expect(grantSeats(peers,[],'new','other',at,0,0,'SEDAN',now)).toEqual([]);
    expect(grantSeats(peers,[],'new','v',at,0,0,undefined,now)).toEqual([]);
    expect(grantSeats({},['a'],'new','v',at,0,0,'SEDAN',now)).toEqual([]);
  });
  it('moves the front contact inward while preserving the rear after a frontal dent',()=>{
    const damaged = {...car,collision:{x:0,z:.15,halfWidth:.86,halfLength:2.05}};
    const peers = {d:{...peer('d'),car:damaged}};
    const stop = (side:number) => new PeerContacts().solve(peers,{speed:12,yaw:side>0 ? 0 : Math.PI},
      {...at,z:side*6},0,0,now);
    expect(stop(-1).z).toBeCloseTo(-1.9-rideBounds().halfLength-.004);
    expect(stop(1).z).toBeCloseTo(2.2+rideBounds().halfLength+.004);
    const local = new PeerContacts().solve({d:{...peer('d'),bike}},{speed:12,yaw:0},
      {...at,z:6},0,0,now,'SEDAN',undefined,undefined,{...damaged.collision,yaw:0});
    expect(local.z).toBeCloseTo(1.9+rideBounds().halfLength+.004);
  });
  it('reserves one pillion, retains it in motion and releases on disconnect',()=>{
    const peers = {a:rider('a'),b:rider('b')};
    const seats = grantSeats(peers,[],'d','v',at,0,0,undefined,now);
    expect(seats).toEqual(['a']);
    expect(grantSeats(peers,seats,'d','v',at,0,16,undefined,now)).toBe(seats);
    expect(grantSeats({b:peers.b},seats,'d','v',at,0,16,undefined,now)).toEqual([]);
    expect(nearestRide({d:{...peer('d'),bike,passengers:seats}},at,now)).toBeUndefined();
  });
  it('only boards nearby, stopped matching vehicles with space',()=>{
    const peers = {a:rider('a'),b:rider('b'),c:rider('c'),distant:{...rider('e'),position:{...at,z:60}},f:rider('f')};
    expect(grantSeats(peers,[],'d','v',at,0,0,'SEDAN',now)).toEqual(['a','b','c']);
    expect(grantSeats(peers,[],'d','v',at,0,0,'MPV',now)).toEqual(['a','b','c','f']);
    expect(grantSeats(peers,[],'d','other',at,0,0,'VAN',now)).toEqual([]);
    const driver = {...peer('d'),car};
    expect(nearestRide({driver},at,now)).toBe(driver);
    expect(nearestRide({driver:{...driver,car:{...car,speed:4}}},at,now)).toBeUndefined();
  });
  for (const local of [undefined,'SEDAN'] as const) for (const remote of [undefined,'SEDAN'] as const) {
    it('blocks a fast '+(local ?? 'bike')+' crossing a '+(remote ?? 'bike'),()=>{
      const other = {...peer('d'),...(remote ? {car} : {bike})};
      const state = {speed:32,yaw:0};
      const result = new PeerContacts().solve({other},state,{...at,z:7},0,-7,now,local);
      expect(result.z).toBeGreaterThanOrEqual(rideBounds(local).halfLength+rideBounds(remote).halfLength);
      expect(state.speed).toBeLessThan(32);
    });
  }
  it('sweeps remote packet gaps, ignores stale and different floors',()=>{
    const solver = new PeerContacts(), state = {speed:0,yaw:0};
    const other = {...peer('a',4),bike:{...bike,speed:22}};
    solver.solve({other},state,at,0,0,now);
    other.position.z = -4;
    expect(solver.solve({other},state,at,0,0,now+100).z).toBeLessThan(-4);
    other.position.z = 0;
    expect(solver.solve({other},state,at,0,0,now+8000).z).toBe(0);
    other.position.y += 4;
    expect(solver.solve({other},state,at,0,0,now).z).toBe(0);
  });
  it('transfers a single impulse when the striker stops short on the receiving client',()=>{
    let incoming: RideImpact | undefined;
    new PeerContacts().solve({d:{...peer('d'),car}}, {speed:12,yaw:0},{...at,z:6},0,2,now,'SEDAN',undefined,
      {id:'a',vehicle:'u',send:hit=>{incoming=hit;}});
    const state = {speed:0,yaw:0}, receiver = new PeerContacts();
    const peers = {a:{...peer('a',5.5),car:{...car,worldCarId:'u',speed:6}}};
    const sync = {id:'d',vehicle:'v',incoming,send:()=>{throw Error('echo');}};
    receiver.solve(peers,state,at,0,0,now,'SEDAN',undefined,sync);
    expect(state.speed).toBeCloseTo(6.72);
    receiver.solve(peers,state,at,0,0,now+60,'SEDAN',undefined,sync);
    expect(state.speed).toBeCloseTo(6.72);
  });
});
