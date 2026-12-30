import type { TrafficAgent } from './StreetTrafficSystem';
import type { CarObb2D } from './DrivableCarController';

// Approximate loaded weights (kg), including the rider.
export const vehicleMass = {
  MOTOR: 205, HATCHBACK: 1120, CALYA: 1060, SEDAN: 1380, MPV: 1320,
  SUV: 1850, VAN: 1930, ANGKOT: 1780, CAR: 1380,
};

export type Body = {
  mass: number; vx: number; vz: number;
  spin?: number;
  kick: (dx: number, dz: number, spin?: number) => void;
};

export const fixedBarrier: Body = { mass: Infinity, vx: 0, vz: 0, kick() {} };

function extent(box: CarObb2D, x: number, z: number) {
  const c = Math.cos(box.yaw), s = Math.sin(box.yaw);
  return box.halfWidth * Math.abs(c*x-s*z) + box.halfLength * Math.abs(s*x+c*z);
}

// Tangential coordinate of the leading corner on a rotated bumper. Parallel
// faces have a contact interval instead, so they share the overlapping patch.
function corner(box: CarObb2D, nx: number, nz: number) {
  const c = Math.cos(box.yaw), s = Math.sin(box.yaw);
  const side = c*nx-s*nz, forward = s*nx+c*nz;
  if (Math.min(Math.abs(side),Math.abs(forward)) < .035) return;
  return Math.sign(forward)*side*box.halfLength - Math.sign(side)*forward*box.halfWidth;
}

// Normal points from b to a. Take the middle of the overlapping contact
// patch, so a centred rear-end impact and a clipped corner behave differently.
export function collideVehicles(a: Body, b: Body, nx: number, nz: number, boxA?: CarObb2D, boxB?: CarObb2D) {
  const len = Math.hypot(nx,nz);
  if (len < 1e-8) return 0;
  nx /= len;
  nz /= len;
  const invMass = 1/a.mass + 1/b.mass;
  let armA = 0, armB = 0, radiusA = 0, radiusB = 0, invIA = 0, invIB = 0;
  if (boxA && boxB) {
    const offset = (boxB.z-boxA.z)*nx - (boxB.x-boxA.x)*nz;
    const spanA = extent(boxA,-nz,nx), spanB = extent(boxB,-nz,nx);
    const low = Math.max(-spanA,offset-spanB), high = Math.min(spanA,offset+spanB);
    const ca = corner(boxA,nx,nz), cb = corner(boxB,nx,nz);
    const patch = ca !== undefined && cb === undefined ? -ca :
      cb !== undefined && ca === undefined ? offset+cb : (low+high)*.5;
    armA = Math.max(low, Math.min(high, patch));
    armB = armA - offset;
    radiusA = extent(boxA,nx,nz);
    radiusB = -extent(boxB,nx,nz);
    invIA = 3 / (a.mass * (boxA.halfLength**2 + boxA.halfWidth**2));
    invIB = 3 / (b.mass * (boxB.halfLength**2 + boxB.halfWidth**2));
  }
  const dx = b.vx-a.vx, dz = b.vz-a.vz;
  const closing = dx*nx + dz*nz + (b.spin ?? 0)*armB - (a.spin ?? 0)*armA;
  if (closing <= 0) return 0;
  // Crumple zones absorb more energy as closing speed rises. Cap rubbing
  // friction by the normal impulse so a sideswipe preserves forward travel.
  // Preserve the 0.12 baseline at a 12 m/s frontal collision.
  const restitution = Math.min(closing * .095, .192 / (1 + closing * .05));
  const impulse = (1+restitution)*closing / (invMass + armA**2*invIA + armB**2*invIB);
  const slip = dz*nx - dx*nz + (b.spin ?? 0)*radiusB - (a.spin ?? 0)*radiusA
    - impulse * (armA*radiusA*invIA + armB*radiusB*invIB);
  const friction = Math.max(-.22*impulse, Math.min(.22*impulse,
    slip / (invMass + radiusA**2*invIA + radiusB**2*invIB)));
  const px = nx*impulse - nz*friction, pz = nz*impulse + nx*friction;
  a.kick(px/a.mass, pz/a.mass, (armA*impulse + radiusA*friction)*invIA);
  b.kick(-px/b.mass, -pz/b.mass, -(armB*impulse + radiusB*friction)*invIB);
  return closing;
}

export type Slide = { x: number; z: number; spin?: number };

// A parked vehicle starts sliding only once the contact overcomes tire grip.
export function parkedBody(velocity: Slide, mass: number, pushing = false): Body {
  return {
    mass, vx: velocity.x, vz: velocity.z, spin: velocity.spin,
    kick(dx, dz, spin = 0) {
      if (!pushing && !velocity.x && !velocity.z && Math.hypot(dx, dz) < .65) return;
      velocity.x += dx;
      velocity.z += dz;
      const scale = 32 / Math.max(32, Math.hypot(velocity.x, velocity.z));
      velocity.x *= scale;
      velocity.z *= scale;
      addSpin(velocity, spin);
    },
  };
}

function addSpin(v: Slide, spin: number) {
  v.spin = Math.max(-2.5, Math.min(2.5, (v.spin ?? 0) + spin));
}
export function slideStep(v: Slide, dt: number, yaw?: number) {
  const speed = Math.hypot(v.x,v.z);
  // A parking brake holds one axle. Rolling along the wheels meets less
  // resistance than scrubbing sideways across both axles.
  const side = yaw === undefined || !speed ? 1 : (Math.cos(yaw)*v.x - Math.sin(yaw)*v.z) / speed;
  const drag = 3.15 + 3.35 * side*side;
  const time = Math.min(dt,speed/drag);
  const fraction = speed ? Math.max(0,1-drag*time/speed) : 0;
  const scale = time*(1+fraction)/2;
  const dx = v.x*scale, dz = v.z*scale;
  if (fraction > 1e-8) {
    v.x *= fraction;
    v.z *= fraction;
  } else {
    v.x = v.z = 0;
  }
  const spin = v.spin ?? 0;
  const fade = Math.exp(-3.1 * dt);
  v.spin = Math.abs(spin * fade) < .001 ? 0 : spin * fade;
  return {dx,dz, yaw: spin * (1-fade) / 3.1};
}

const slides = new WeakMap<TrafficAgent, Slide>();
type Driver = { speed: number; yaw: number; lateralVel?: number; yawVel?: number };
const driverSlides = new WeakMap<Driver, Slide>();
export function moveDriverSlide(state: Driver, step: {dx:number;dz:number}, dt:number) {
  const v = driverSlides.get(state);
  if (!v) return;
  const delta = slideStep(v,dt);
  step.dx += delta.dx;
  step.dz += delta.dz;
  if (delta.yaw) {
    // The chassis rotates under its momentum. Do not instantly steer the
    // whole velocity vector into the new heading during a sideways impact.
    const old = driverBody(state, 1);
    state.yaw += delta.yaw;
    const x = -Math.sin(state.yaw), z = -Math.cos(state.yaw);
    state.speed = old.vx*x + old.vz*z;
    v.x = old.vx - state.speed*x + z*(state.lateralVel ?? 0);
    v.z = old.vz - state.speed*z - x*(state.lateralVel ?? 0);
  }
  if (!v.x && !v.z && !v.spin) driverSlides.delete(state);
}

export function driverBody(state: Driver, mass: number): Body {
  const x = -Math.sin(state.yaw), z = -Math.cos(state.yaw);
  const side = state.lateralVel ?? 0;
  const slide = driverSlides.get(state);
  return {
    mass,
    vx: x*state.speed-z*side+(slide?.x ?? 0),
    vz: z*state.speed+x*side+(slide?.z ?? 0),
    spin: state.yawVel ?? slide?.spin,
    kick(dx,dz,spin = 0) {
      const along = dx*x+dz*z;
      state.speed += along;
      // Cars integrate tire slip and yaw themselves, including after contact.
      if (state.lateralVel !== undefined && state.yawVel !== undefined) {
        state.lateralVel += -z*dx + x*dz;
        state.yawVel = Math.max(-3.5,Math.min(3.5,state.yawVel+spin));
        return;
      }
      const v = driverSlides.get(state) ?? {x:0,z:0};
      addSpin(v,spin);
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
    spin: slide?.spin,
    kick(dx,dz,spin = 0) {
      if (dx*dx + dz*dz > 2.25) {
        agent.postHitStopSec = Math.min(2.5, .35 + agent.currentSpeed/6.5 + Math.hypot(dx,dz)/6.5);
      }
      const along = Math.max(-agent.currentSpeed,dx*x+dz*z);
      agent.currentSpeed += along;
      const v = slides.get(agent) ?? {x:0,z:0};
      addSpin(v,spin);
      v.x += dx-along*x;
      v.z += dz-along*z;
      slides.set(agent,v);
    },
  };
}
