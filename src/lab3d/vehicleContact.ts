import type { TrafficAgent } from './StreetTrafficSystem';

// Approximate loaded weights (kg), including the rider.
export const vehicleMass = {
  MOTOR: 205, HATCHBACK: 1120, CALYA: 1060, SEDAN: 1380, MPV: 1320,
  SUV: 1850, VAN: 1930, ANGKOT: 1780, CAR: 1380,
};

type Body = {
  mass: number; vx: number; vz: number;
  kick: (dx: number, dz: number) => void;
};

// Normal points from b to a. Tangential velocity survives a sideswipe.
export function collideVehicles(a: Body, b: Body, nx: number, nz: number) {
  const len = Math.hypot(nx,nz);
  if (len < 1e-8) return 0;
  nx /= len;
  nz /= len;
  const closing = (b.vx-a.vx)*nx + (b.vz-a.vz)*nz;
  if (closing <= 0) return 0;
  const restitution = closing < 1 ? 0 : .12;
  const impulse = (1+restitution)*closing / (1/a.mass + 1/b.mass);
  a.kick(nx*impulse/a.mass,nz*impulse/a.mass);
  b.kick(-nx*impulse/b.mass,-nz*impulse/b.mass);
  return closing;
}

export type Slide = { x: number; z: number };
export function slideStep(v: Slide, dt: number) {
  const speed = Math.hypot(v.x,v.z);
  const time = Math.min(dt,speed/6.5);
  const fraction = speed ? Math.max(0,1-6.5*time/speed) : 0;
  const scale = time*(1+fraction)/2;
  const dx = v.x*scale, dz = v.z*scale;
  v.x *= fraction;
  v.z *= fraction;
  return {dx,dz};
}

const slides = new WeakMap<TrafficAgent, Slide>();
type Driver = { speed: number; yaw: number; lateralVel?: number };
const driverSlides = new WeakMap<Driver, Slide>();
export function moveDriverSlide(state: Driver, step: {dx:number;dz:number}, dt:number) {
  const v = driverSlides.get(state);
  if (!v) return;
  const delta = slideStep(v,dt);
  step.dx += delta.dx;
  step.dz += delta.dz;
  if (!v.x && !v.z) driverSlides.delete(state);
}

export function driverBody(state: Driver, mass: number): Body {
  const x = -Math.sin(state.yaw), z = -Math.cos(state.yaw);
  const side = state.lateralVel ?? 0;
  const slide = driverSlides.get(state);
  return {
    mass,
    vx: x*state.speed-z*side+(slide?.x ?? 0),
    vz: z*state.speed+x*side+(slide?.z ?? 0),
    kick(dx,dz) {
      const along = dx*x+dz*z;
      state.speed += along;
      const v = driverSlides.get(state) ?? {x:0,z:0};
      v.x += dx-along*x;
      v.z += dz-along*z;
      driverSlides.set(state,v);
    },
  };
}
export function trafficSlide(agent: TrafficAgent) {
  return slides.get(agent);
}

export function trafficBody(agent: TrafficAgent): Body {
  const x = Math.sin(agent.root.rotation.y), z = Math.cos(agent.root.rotation.y);
  const slide = slides.get(agent);
  return {
    mass: vehicleMass[agent.carModel ?? agent.kind],
    vx: x*agent.currentSpeed + (slide?.x ?? 0),
    vz: z*agent.currentSpeed + (slide?.z ?? 0),
    kick(dx,dz) {
      if (dx*dx + dz*dz > 2.25) {
        agent.postHitStopSec = Math.min(2.5, .35 + agent.currentSpeed/6.5 + Math.hypot(dx,dz)/6.5);
      }
      const along = Math.max(-agent.currentSpeed,dx*x+dz*z);
      agent.currentSpeed += along;
      const v = slide ?? {x:0,z:0};
      v.x += dx-along*x;
      v.z += dz-along*z;
      slides.set(agent,v);
    },
  };
}
