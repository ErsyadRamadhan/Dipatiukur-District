import type { CarVariantId, PlayerStateBroadcastPayload as Peer, RemoteBikeRideState, RideImpact } from '../multiplayer/types';
import { DRIVABLE_CAR_LABELS, getCarMetrics, resolveCarObbVsObb } from './DrivableCarController';
import { MOTORCYCLE_OBB_HALF_LENGTH, MOTORCYCLE_OBB_HALF_WIDTH } from './DrivableMotorcycleController';
import { collideVehicles, driverBody, vehicleMass } from './vehicleContact';
import { validCarCollision, sanitizeCarImpactList } from '../multiplayer/carSync';
import { computeDeformedCarObb, createInitialCarDamageState, evaluateCarImpact, type DeformedCarObb } from './CarDamageSystem';

type Point = { x: number; y: number; z: number };
type Peers = Record<string, Peer>;
export const seatLimit = { SEDAN: 3, HATCHBACK: 3, SUV: 6, CALYA: 6, MPV: 6, VAN: 7, MOTOR: 1 };
export const BOARD_SPEED = 1.1;
export const vehicleId = (p: Peer) => p.car?.worldCarId ?? p.bike?.worldBikeId;

function live(p: Peer | undefined, now: number): p is Peer {
  return !!p && !p.wasted && !p.ragdoll && now - p.sent_at <= 6500 &&
    Number.isFinite(p.position?.x) && Number.isFinite(p.position?.z) && Number.isFinite(p.position?.y);
}

export function liveDriver(p: Peer | undefined, now: number): p is Peer {
  return live(p, now) && Number.isFinite(p.rotation?.yaw) &&
    Number.isFinite((p.car ?? p.bike)?.speed) && (p.car
      ? Object.hasOwn(DRIVABLE_CAR_LABELS, p.car.variant)
      : !!p.bike && ['MATIC','MAXI','SCOOPY_RETRO','SPORT','STREET'].includes(p.bike.variant));
}

function inReach(at: Point, p: Point, yaw: number, car?: CarVariantId) {
  const dx = at.x - p.x, dz = at.z - p.z;
  if (Math.abs(at.y - p.y) > 1.4 || Math.abs(dx) > 5 || Math.abs(dz) > 5) return false;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const metrics = car && getCarMetrics(car);
  return Math.abs(dx*cos-dz*sin) <= (metrics?.halfWidth ?? .3) + 1.65 &&
    Math.abs(dx*sin+dz*cos) <= (metrics?.halfLength ?? .8) + .85;
}

export function nearestRide(peers: Peers, at: Point, now: number) {
  let best: Peer | undefined, distance = Infinity;
  for (const id in peers) {
    const p = peers[id];
    if (!liveDriver(p, now) || !vehicleId(p) || Math.abs((p.car ?? p.bike)!.speed) > BOARD_SPEED ||
        (p.passengers?.length ?? 0) >= seatLimit[p.car?.variant ?? 'MOTOR'] ||
        !inReach(at, p.position, p.rotation.yaw, p.car?.variant)) continue;
    const d = Math.hypot(at.x-p.position.x, at.z-p.position.z);
    if (d < distance) { best = p; distance = d; }
  }
  return best;
}

// Only the driver allocates seats. Existing occupants keep priority while moving.
export function grantSeats(peers: Peers, seated: string[], driver: string, vehicle: string,
  at: Point, yaw: number, speed: number, car: CarVariantId | undefined, now: number) {
  const limit = seatLimit[car ?? 'MOTOR'];
  const requests = (p: Peer) => live(p, now) && !p.car && !p.bike && !p.seated_pc_id &&
    p.passenger?.vehicleId === vehicle && (p.passenger.driverId === driver || (!!car && p.passenger.seatedCar));
  let result = seated;
  if (seated.some(id => !requests(peers[id]))) result = seated.filter(id => requests(peers[id]));
  // A driver taking over a parked car inherits its seated occupants before new requests.
  if (car && !seated.length) {
    for (const id in peers) {
      const p = peers[id];
      if (result.length >= limit) break;
      if (p.passenger?.seatedCar && requests(p) && inReach(p.position, at, yaw, car)) {
        result = [...result, id];
      }
    }
  }
  if (Math.abs(speed) <= BOARD_SPEED) {
    for (const id in peers) {
      if (result.length >= limit) break;
      const p = peers[id];
      if (requests(p) && !result.includes(id) && inReach(p.position, at, yaw, car)) {
        result = [...result, id];
      }
    }
  }
  return result;
}

export function pillion(bike: RemoteBikeRideState) {
  return { ...bike, attachVisual: false, steer: 0, gripReach: 0, riderLiftY: .065,
    riderBackOffset: bike.variant === 'MAXI' ? .48 : .41 };
}

export function rideBounds(car?: CarVariantId, length?: number, yaw = 0, ride?: Peer['car']) {
  if (!car) return { x:0, z:0, yaw, halfWidth:MOTORCYCLE_OBB_HALF_WIDTH, halfLength:MOTORCYCLE_OBB_HALF_LENGTH };
  const box = ride?.collision;
  if (box && validCarCollision(box)) {
    return { x:box.x, z:box.z, yaw, halfWidth:box.halfWidth, halfLength:box.halfLength };
  }
  // Legacy clients only broadcast the model and the damage history.
  const metrics = getCarMetrics(car);
  let damage = createInitialCarDamageState();
  for (const hit of sanitizeCarImpactList(ride?.impacts)) {
    damage = evaluateCarImpact(damage, hit.impactSpeed, hit.zone, hit.localOffsetX).nextState;
  }
  const halfLength = length && length >= 3 && length <= 6 ? length/2 : metrics.halfLength;
  return computeDeformedCarObb(0,0,yaw,metrics.halfWidth,halfLength,damage,false);
}

type Driver = { yaw: number; speed: number; lateralVel?: number };
type Last = { vehicle?: string; x: number; z: number; at: number; hit: number };
type ContactSync = { id:string; vehicle:string; incoming?:RideImpact; send:(hit:RideImpact)=>void };

// Sweep relative motion so even a whole network tick cannot skip a narrow bike.
export class PeerContacts {
  private last = new Map<string, Last>();
  private driver?: Driver;

  solve(peers: Peers, state: Driver, from: Point, x: number, z: number, now: number,
    car?: CarVariantId, length?: number, sync?: ContactSync, localBox?: DeformedCarObb) {
    if (state !== this.driver) { this.last.clear(); this.driver = state; }
    let impact = 0, nx = 0, nz = 0;
    for (const id of this.last.keys()) {
      if (!liveDriver(peers[id], now)) this.last.delete(id);
    }
    for (const id in peers) {
      const p = peers[id];
      if (!liveDriver(p, now) || Math.abs(from.y-p.position.y) > 1.65 ||
          Math.abs(from.x-p.position.x) > 24 || Math.abs(from.z-p.position.z) > 24) {
        this.last.delete(id);
        continue;
      }
      const pos = p.position, vehicle = vehicleId(p);
      const prev = this.last.get(id);
      const continuous = prev && prev.vehicle === vehicle && now-prev.at < 350 &&
        Math.hypot(pos.x-prev.x,pos.z-prev.z) < 14;
      const px = continuous ? prev.x : pos.x, pz = continuous ? prev.z : pos.z;
      const sample = {vehicle, x:pos.x, z:pos.z, at:now, hit:continuous ? prev.hit : -Infinity};
      this.last.set(id, sample);
      const dx = x-from.x-(pos.x-px), dz = z-from.z-(pos.z-pz);
      const body = localBox ?? rideBounds(car,length,state.yaw);
      const a = { ...body };
      const b = rideBounds(p.car?.variant,p.car?.targetLength,p.rotation.yaw,p.car);
      b.x += pos.x;
      b.z += pos.z;
      const localMass = vehicleMass[car ?? 'MOTOR'], otherMass = vehicleMass[p.car?.variant ?? 'MOTOR'];
      const incoming = sync?.incoming;
      // The other client can see contact first and brake before its next pose reaches us.
      if (incoming && incoming.from === id && incoming.to === sync.id && incoming.target === sync.vehicle &&
          incoming.source === vehicle && now-sample.hit > 320 && Number.isFinite(incoming.speed) &&
          incoming.speed > 1 && Math.abs(Math.hypot(incoming.nx,incoming.nz)-1) < .01 &&
          Math.hypot(x-pos.x,z-pos.z) < a.halfLength+b.halfLength+3 &&
          (x-pos.x)*incoming.nx+(z-pos.z)*incoming.nz > -.5) {
        const speed = Math.min(55,incoming.speed,Math.abs(state.speed)+Math.abs((p.car ?? p.bike)!.speed)+8);
        const local = driverBody(state, localMass);
        // Reconstruct the reported normal approach without trusting a peer
        // to choose our impulse, angular velocity or mass.
        collideVehicles(local, {
          mass: otherMass, vx: local.vx + incoming.nx*speed, vz: local.vz + incoming.nz*speed,
          kick() {},
        }, incoming.nx, incoming.nz, { ...body, x:x+body.x, z:z+body.z }, b);
        sample.hit = now;
        if (speed > impact) { impact = speed; nx = incoming.nx; nz = incoming.nz; }
      }
      const steps = Math.min(96, Math.max(1, Math.ceil(Math.hypot(dx,dz)/.24)));
      for (let i=0; i<=steps; i++) {
        const left = 1-i/steps;
        a.x = x+body.x-dx*left;
        a.z = z+body.z-dz*left;
        const hit = resolveCarObbVsObb(a,b);
        if (!hit.hit) continue;
        const len = Math.hypot(hit.pushX,hit.pushZ);
        const ux = hit.pushX/len, uz = hit.pushZ/len;
        const correction = Math.max(0, len-(dx*ux+dz*uz)*left);
        x += ux*correction;
        z += uz*correction;
        const other = { yaw:b.yaw, speed:(p.car ?? p.bike)!.speed };
        if (now-sample.hit <= 320) break;
        const closing = collideVehicles(driverBody(state,localMass),driverBody(other,otherMass),ux,uz,a,b);
        if (closing > 1) {
          sample.hit = now;
          if (sync && vehicle) sync.send({from:sync.id,to:id,source:sync.vehicle,target:vehicle,
            nx:-ux,nz:-uz,speed:closing});
        }
        if (closing > impact) { impact = closing; nx = ux; nz = uz; }
        break;
      }
    }
    return {x,z,impact,nx,nz};
  }
}
