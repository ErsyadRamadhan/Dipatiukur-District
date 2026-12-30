import { floorY, floors, north, shaft, west, type ForklikFloor } from './forklikFloors';
import { PLAYER_EYE_HEIGHT, PLAYER_RADIUS } from './labLayout';
import type { Vector3 } from 'three';

export type LiftButton = ForklikFloor | 'open' | 'close';
export type LiftCommand = {button: LiftButton; hall?: boolean};
export type LiftPhase = 'idle' | 'opening' | 'open' | 'closing' | 'departing' | 'moving' | 'levelling';
export interface LiftState {
  phase: LiftPhase;
  at: number;
  floor: ForklikFloor;
  destination: ForklikFloor;
  queue: ForklikFloor[];
  startDoor: number;
  dwell: number;
}
type Point = {x:number; y:number; z:number};
const doorTime = 1050, dwellTime = 5100, settleTime = 420;
const clamp = (v:number) => Math.min(1,Math.max(0,v));
const ease = (t:number) => t*t*(3-2*t);
const inService = (n: unknown): n is ForklikFloor => floors.includes(n as ForklikFloor);
export function validLiftButton(b: unknown): b is LiftButton {
  return inService(b) || b === 'open' || b === 'close';
}
export function inCab(p:Point) {
  const x = p.x - west;
  return x > shaft.back && x < shaft.front - .08 && Math.abs(p.z-north-shaft.center) < shaft.halfWidth;
}
export function atDoor(p:Point, level:ForklikFloor) {
  const x = p.x - west - shaft.front;
  return x > -.48 && x < .29 && Math.abs(p.z-north-shaft.center) < shaft.halfDoor + .06 &&
    Math.abs(p.y-PLAYER_EYE_HEIGHT-floorY(level)) < .45;
}

// Accelerate for 1.25 s, cruise on longer trips and brake into the landing.
const ramp = 1250, speed = .00195;
export class ForklikLift {
  state: LiftState = {phase:'idle', at:0, floor:1, destination:1, queue:[], startDoor:0, dwell:0};
  door = 0;
  y = floorY(1);
  get floor() { return this.state.floor; }
  get travelling() { return this.state.phase === 'moving' || this.state.phase === 'levelling'; }
  get open() { return this.state.phase === 'open'; }

  private phase(phase: LiftPhase, at:number) {
    this.state.at = at;
    this.state.phase = phase;
    this.state.startDoor = this.door;
  }

  private depart(at:number) {
    const s = this.state;
    const stop = s.queue.shift();
    if (stop === undefined) { this.phase('idle', at); return; }
    s.destination = stop;
    this.phase(stop === s.floor ? 'opening' : 'moving', at);
  }

  press(command: LiftCommand, now:number) {
    const {button, hall} = command;
    if (!validLiftButton(button) || (hall && !inService(button))) return false;
    const s = this.state;
    if (button === 'close') {
      if (!this.open && s.phase !== 'opening') return false;
      s.dwell = this.open ? Math.min(s.dwell, Math.max(420, now-s.at+160)) : 460;
      return true;
    }
    if (button === 'open' || (button === s.floor && !this.travelling)) {
      if (this.travelling) return false;
      if (this.open) s.dwell = now - s.at + dwellTime;
      else if (s.phase !== 'opening') this.phase('opening', now);
      s.dwell = Math.max(s.dwell, dwellTime);
      return true;
    }
    if (button === s.destination || s.queue.includes(button)) return false;
    s.queue.push(button);
    if (s.phase === 'idle') this.depart(now);
    else if (!hall && (this.open || s.phase === 'opening')) {
      s.dwell = this.open ? Math.min(s.dwell, Math.max(680, now-s.at+620)) : 850;
    }
    return true;
  }

  // Use the same absolute clock as the multiplayer messages. Keeping the exact
  // transition time also lets background tabs catch up without teleport timers.
  advance(now:number, obstructed = false) {
    const s = this.state;
    for (let steps=0; steps<32; steps++) {
      const dt = Math.max(0,now-s.at);
      switch (s.phase) {
        case 'idle': this.door = 0; this.y = floorY(s.floor); return;
        case 'opening': {
          this.y = floorY(s.floor);
          const duration = doorTime * (1-s.startDoor);
          if (dt < duration) {
            this.door = s.startDoor + (1-s.startDoor) * ease(dt/duration);
            return;
          }
          this.door = 1;
          this.phase('open', s.at+duration);
          if (!s.dwell) s.dwell = dwellTime;
          break;
        }
        case 'open':
          this.y = floorY(s.floor);
          this.door = 1;
          if (obstructed) s.dwell = Math.max(s.dwell,dt+1150);
          if (dt < s.dwell) return;
          this.phase('closing', s.at+s.dwell);
          s.dwell = 0;
          break;
        case 'closing':
          this.y = floorY(s.floor);
          if (obstructed) { this.phase('opening',now); break; }
          this.door = 1 - ease(clamp(dt/doorTime));
          if (dt < doorTime) return;
          if (!s.queue.length) { this.phase('idle',s.at+doorTime); return; }
          this.phase('departing', s.at+doorTime);
          break;
        case 'departing':
          this.y = floorY(s.floor);
          this.door = 0;
          if (dt < 300) return;
          this.depart(s.at+300);
          break;
        case 'moving': {
          this.door = 0;
          const a = floorY(s.floor), b = floorY(s.destination);
          const distance = Math.abs(b-a), total = ramp+distance/speed;
          if (dt >= total) {
            this.y = b;
            s.floor = s.destination;
            this.phase('levelling',s.at+total);
            break;
          }
          const left = total-dt;
          const travel = dt < ramp ? speed*dt*dt/(2*ramp) :
            left < ramp ? distance-speed*left*left/(2*ramp) : speed*(dt-ramp/2);
          this.y = a + Math.sign(b-a)*travel;
          return;
        }
        case 'levelling':
          this.y = floorY(s.floor);
          this.door = 0;
          if (dt < settleTime) return;
          s.dwell = dwellTime;
          this.phase('opening',s.at+settleTime);
          break;
      }
    }
  }

  restore(s:LiftState, now:number, blocked=false) {
    if (!s || !inService(s.floor) || !inService(s.destination) ||
        !['idle','opening','open','closing','departing','moving','levelling'].includes(s.phase) ||
        !Array.isArray(s.queue) || s.queue.length>4 || !s.queue.every(inService) ||
        ![s.at,s.startDoor,s.dwell].every(Number.isFinite) || s.at>now+3000 ||
        s.startDoor<0 || s.startDoor>1 || s.dwell<0 || s.dwell>86400000) return false;
    this.state = {...s,queue:[...s.queue]};
    this.door = s.startDoor;
    this.advance(now,blocked);
    return true;
  }

  // The ground-floor static footprint stays solid for vehicles. Only a player
  // traversing the open doorway bypasses that footprint, never the shaft walls.
  move(p:Vector3, dx:number, dz:number) {
    const x=p.x-west, z=p.z-north-shaft.center, r=PLAYER_RADIUS;
    const door = shaft.front;
    const pass = (this.open || this.state.phase === 'opening') && this.door > .91 &&
      Math.abs(this.y+PLAYER_EYE_HEIGHT-p.y)<.32;
    const rider = inCab(p);
    if (!rider && (!pass || x < door-.08 || x>door+r+.25 || Math.abs(z)>shaft.halfDoor-r ||
      (x>=door+r && dx>=0))) return false;
    const throat = shaft.halfDoor-r-.025;
    // Leave room for the controls in the player's field of view at the rail.
    let nx = Math.max(shaft.back+.69+r,x+dx);
    const rearLimit = door-.17-r;
    if (!pass || Math.abs(z)>throat) {
      nx = rider ? Math.min(nx,rearLimit) : Math.max(nx,door+r);
    }
    const side = nx > rearLimit ? throat : shaft.halfWidth-.10-r;
    p.x = west+Math.min(nx,door+r+.24);
    p.z = north+shaft.center+Math.max(-side,Math.min(side,z+dz));
    p.y = this.y+PLAYER_EYE_HEIGHT;
    return true;
  }
}
