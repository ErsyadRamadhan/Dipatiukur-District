import type { TrafficAgent } from '../lab3d/StreetTrafficSystem';
import type { PlayerStateBroadcastPayload } from './types';

export interface TrafficPacket {
  from: string;
  epoch: number;
  seq: number;
  cars?: string;
  stops?: [number,number[]][];
  hit?: {id: string; dx: number; dz: number; fall: number; spin?: number};
}

const stride = 16;
const hashes = new WeakMap<TrafficAgent,number>();
function key(a: TrafficAgent) {
  let hash = hashes.get(a);
  if (hash !== undefined) return hash;
  hash = 2166136261;
  for (const ch of a.kind + ':' + a.id) hash = Math.imul(hash ^ ch.charCodeAt(0),16777619) >>> 0;
  hashes.set(a,hash);
  return hash;
}

// 16 bytes per car. Coordinates in cm, speed in decimetres/s, heading in radians.
export function packTraffic(agents: readonly TrafficAgent[]) {
  const bytes = new Uint8Array(agents.length * stride);
  const v = new DataView(bytes.buffer);
  let i=0;
  for (const a of agents) {
    const p = a.root.position, yaw = a.root.rotation.y;
    v.setUint32(i,key(a));
    v.setInt32(i+4,Math.round(p.x*100)<<8);
    v.setInt32(i+7,Math.round(p.z*100)<<8);
    v.setInt16(i+10,Math.round(p.y*100));
    v.setInt16(i+12,Math.round(Math.atan2(Math.sin(yaw),Math.cos(yaw))*10000));
    v.setUint8(i+14,Math.min(255,Math.round(Math.max(0,a.currentSpeed)*10)));
    v.setUint8(i+15,(a.poolActive===false || a.emergencyActive===false ? 1:0) |
      (a.riderState && a.riderState!=='RIDING'?2:0) | (a.emergencySirenActive?4:0) |
      (a.brakeLights?.[0]?.visible || (a.brakeMaterial?.emissiveIntensity ?? 0)>1 ? 8:0) |
      (a.dirZ<0?16:0));
    i+=stride;
  }
  let binary='';
  for(let j=0;j<bytes.length;j+=8192) binary+=String.fromCharCode(...bytes.subarray(j,j+8192));
  return btoa(binary);
}

interface Pose {
  x:number; y:number; z:number; yaw:number; speed:number; flags:number;
}
function unpack(data:string, poses: Map<number,Pose>) {
  if (!data.length || data.length>90000) return false;
  let bin:string;
  try { bin=atob(data); } catch { return false; }
  if (bin.length%stride!==0) return false;
  const bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
  const v=new DataView(bytes.buffer);
  poses.clear();
  for(let i=0;i<bytes.length;i+=stride) {
    poses.set(v.getUint32(i),{
      x:(v.getInt32(i+4)>>8)/100,z:(v.getInt32(i+7)>>8)/100,y:v.getInt16(i+10)/100,
      yaw:v.getInt16(i+12)/10000,speed:v.getUint8(i+14)/10,flags:v.getUint8(i+15),
    });
  }
  return true;
}

type Send = (packet:TrafficPacket)=>void;
type Impact = NonNullable<TrafficPacket['hit']>;
export class TrafficSync {
  private peers = new Map<string,{epoch:number;seq:number;seen:number}>();
  private poses = new Map<number,Pose>();
  private leader = '';
  private local = '';
  private epoch = 0;
  private seq = 0;
  private lastSent = -Infinity;
  private lastHit = -Infinity;
  private received = -Infinity;
  private send?: Send;
  private agents: readonly TrafficAgent[] = [];
  private hits: Impact[] = [];
  private lastFrame = -Infinity;
  private replaying = false;
  private queue = new Map<number,number[]>();

  fuelWait(agent: TrafficAgent, station: 'Sekeloa' | 'Dago') {
    if (!this.replaying) {
      const stop = agent.fuelStop;
      return stop?.station === station && stop.phase === 'WAIT' ? stop.waitSec : 0;
    }
    if (!this.queue.size) return 0;
    const stop = this.queue.get(key(agent));
    if (!stop || stop[0] !== (station === 'Dago' ? 1 : 0) || stop[1] !== 1 ||
        !Number.isFinite(stop[2]) || stop[2] > 11) return 0;
    return Math.max(0, stop[2] - Math.max(0, this.lastFrame - this.received) * .001);
  }

  resume(restore:(a:TrafficAgent,s:number[])=>void, agents=this.agents) {
    if (!this.replaying) return;
    for (const a of agents) {
      const state=this.queue.get(key(a));
      if (state) restore(a,state);
    }
    this.queue.clear();
    this.replaying=false;
  }

  reset() {
    this.peers.clear();
    this.leader = this.local = '';
    this.poses.clear();
    this.agents = [];
    this.hits.length=0;
    this.lastSent = this.lastFrame = this.received = this.lastHit = -Infinity;
    this.send=undefined;
  }

  receive(p:TrafficPacket, now:number, player?:PlayerStateBroadcastPayload) {
    if (!this.local || !p || !p.from || p.from===this.local || !Number.isSafeInteger(p.epoch) ||
        !Number.isSafeInteger(p.seq)) return;
    const prev=this.peers.get(p.from);
    if(prev && (p.epoch<prev.epoch || (p.epoch===prev.epoch && p.seq<=prev.seq))) return;
    this.peers.set(p.from,{epoch:p.epoch,seq:p.seq,seen:now});
    if (p.hit && this.leader===this.local && player && this.hits.length<12) {
      const {dx,dz,id,fall}=p.hit;
      if (p.hit.spin !== undefined && (!Number.isFinite(p.hit.spin) || Math.abs(p.hit.spin) > 5)) return;
      if (![dx,dz,fall].every(Number.isFinite) || Math.hypot(dx,dz)>45 || fall<0 || fall>65) return;
      const a=this.agents.find(a=>a.id===id);
      if (a && Math.hypot(a.root.position.x-player.position.x,a.root.position.z-player.position.z)<14)
        this.hits.push(p.hit);
    }
    if (p.from===this.leader && typeof p.cars==='string' && unpack(p.cars,this.poses)) {
      this.received=now;
      this.queue.clear();
      if (Array.isArray(p.stops)) for (const item of p.stops.slice(0,8))
        if (Array.isArray(item) && Array.isArray(item[1])) this.queue.set(item[0],item[1]);
    }
  }

  // Only clients actively rendering the street participate. A hidden tab or an
  // indoor player loses the lease without blocking the other drivers.
  begin(agents:readonly TrafficAgent[], id:string, now:number, send:Send) {
    if (!id) {
      if (this.local) this.reset();
      return false;
    }
    if (id!==this.local || now-this.lastFrame>1800) {
      this.reset();
      this.local=id;
      this.epoch=Date.now();
      this.seq=0;
    }
    this.lastFrame=now;
    this.agents=agents;
    this.send=send;
    let winner=id, since=this.epoch;
    for(const [peer,s] of this.peers) {
      if(now-s.seen>1800) {this.peers.delete(peer);continue;}
      if(s.epoch<since || (s.epoch===since && peer<winner)) {winner=peer;since=s.epoch;}
    }
    if (winner!==this.leader) {
      this.leader=winner;
      this.received=-Infinity;
      this.poses.clear();
      this.hits.length=0;
    }
    if(now-this.lastSent >= (winner===id && this.peers.size ? 165 : 600)) {
      this.lastSent=now;
      const packet:TrafficPacket={from:id,epoch:this.epoch,seq:++this.seq};
      if (winner===id && this.peers.size && !this.replaying) {
        packet.cars=packTraffic(agents);
        for(const a of agents) {
          const stop=a.fuelStop;
          if(!stop)continue;
          const points=stop.path.points, start=points[0],end=points[points.length-1];
          (packet.stops ??= []).push([key(a),[stop.station==='Dago'?1:0,stop.phase==='GO'?0:stop.phase==='WAIT'?1:2,
            Math.max(0,stop.waitSec),stop.distance,start.x,start.z,end.x,end.z]]);
        }
      }
      send(packet);
    }
    return this.poses.size>0 && now-this.received<850;
  }

  report(id:string,dx:number,dz:number,fall=0,spin?:number) {
    if(!this.send || this.leader===this.local || (!fall && this.lastFrame-this.lastHit<120)) return;
    this.lastHit=this.lastFrame;
    this.send({from:this.local,epoch:this.epoch,seq:++this.seq,hit:{id,dx,dz,fall,spin}});
  }
  drain(fn:(a:TrafficAgent,h:Impact)=>void) {
    for(const h of this.hits) {
      const a=this.agents.find(a=>a.id===h.id);
      if(a)fn(a,h);
    }
    this.hits.length=0;
  }

  follow(dt:number,fall:(a:TrafficAgent,down:boolean)=>void) {
    this.replaying=true;
    const t=Math.max(0,Math.min(.24,(this.lastFrame-this.received)*.001));
    const alpha=1-Math.exp(-18*dt);
    for(const a of this.agents) {
      const p=this.poses.get(key(a));
      if(!p)continue;
      a.cityRoute=undefined;
      a.fuelStop=undefined;
      a.skidX=a.skidZ=0;
      const active=!(p.flags&1);
      if(a.isRushHourPool) a.poolActive=active;
      if(a.emergencyRole) {
        a.emergencyActive=active;
        a.emergencySirenActive=!!(p.flags&4);
      }
      if(!active) {a.root.visible=false;continue;}
      const pos=a.root.position, rot=a.root.rotation;
      const dx=p.x+Math.sin(p.yaw)*p.speed*t-pos.x;
      const dz=p.z+Math.cos(p.yaw)*p.speed*t-pos.z;
      const k=dx*dx+dz*dz>64?1:alpha;
      pos.x+=dx*k; pos.z+=dz*k; pos.y+=(p.y-pos.y)*k;
      rot.y+=Math.atan2(Math.sin(p.yaw-rot.y),Math.cos(p.yaw-rot.y))*k;
      a.currentSpeed=p.speed;
      a.dirZ=(p.flags&16)?-1:1;
      if(a.kind==='MOTOR' && Boolean(a.riderState && a.riderState!=='RIDING')!==!!(p.flags&2))
        fall(a,!!(p.flags&2));
      const brake=!!(p.flags&8);
      if(a.brakeLights)for(const lamp of a.brakeLights) lamp.visible=brake;
      if(a.brakeMaterial)a.brakeMaterial.emissiveIntensity=brake?3.8:.45;
    }
  }
}
