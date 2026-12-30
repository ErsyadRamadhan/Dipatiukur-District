import * as THREE from 'three';
import type { BikeVariantId, CarVariantId } from '../multiplayer/types';
import { queryBandungCollidersNear } from './BandungRoadNetwork';
import { getCarMetrics } from './DrivableCarController';
import { evaluateBikeTransition } from './DrivableMotorcycleController';
import { FuelProps } from './FuelProps';
import { queuePump, serviceSeconds, type FuelCustomer } from './pertaminaFuelQueue';
import type { FuelVehicle } from './FuelService';
import { PERTAMINA_PUMPS, type FuelPump } from './fuelStations';
import { getCourtyardGroundY } from './labLayout';
import type { AvatarBikeRideParams, RemoteAvatarManager } from './RemoteAvatarManager';
import { FUEL_SPECS, FuelOrder, FuelTank } from './vehicleFuel';
import type { PlayerStateBroadcastPayload } from '../multiplayer/types';

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
const turn = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const facing = (a: THREE.Vector3, b: THREE.Vector3) => Math.atan2(a.x - b.x, a.z - b.z);

interface AttendantPost {
  pump: FuelPump;
  home: THREE.Vector3;
  position: THREE.Vector3;
  yaw: number;
  returnDelay: number;
  returnVia: THREE.Vector3 | null;
  canReturn: boolean;
}

function pumpPoint(pump: FuelPump, across: number, front: number) {
  const cos = Math.cos(pump.yaw), sin = Math.sin(pump.yaw);
  const x = pump.x + cos * across + sin * front;
  const z = pump.z - sin * across + cos * front;
  return new THREE.Vector3(x, getCourtyardGroundY(x, z), z);
}

function standbyPosition(pump: FuelPump) {
  // Sekeloa has separate islands. Dago's dispensers share a continuous slab.
  if (pump.station === 'Sekeloa') return pumpPoint(pump, 0, 1.52);
  return pumpPoint(pump, 1.85, 0);
}

function clearStaffPath(from: THREE.Vector3, to: THREE.Vector3) {
  const dx = to.x - from.x, dz = to.z - from.z;
  const samples = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.24));
  const colliders = queryBandungCollidersNear((from.x + to.x) / 2, (from.z + to.z) / 2,
    Math.max(Math.abs(dx), Math.abs(dz)) / 2 + 0.3);
  for (let step = 0; step <= samples; step++) {
    const x = from.x + dx * step / samples;
    const z = from.z + dz * step / samples;
    if (colliders.some(c => x > c.minX - 0.28 && x < c.maxX + 0.28 &&
      z > c.minZ - 0.28 && z < c.maxZ + 0.28)) return false;
  }
  return true;
}

function pumpOutlet(pump: FuelPump, pos: {x:number; z:number}, out: THREE.Vector3) {
  const cos = Math.cos(pump.yaw), sin = Math.sin(pump.yaw);
  const front = (pos.x - pump.x) * sin + (pos.z - pump.z) * cos >= 0 ? 1 : -1;
  out.set(pump.x + sin * front * 0.34,
    getCourtyardGroundY(pump.x, pump.z) + (pump.station === 'Sekeloa' ? 1.38 : 1.12),
    pump.z + cos * front * 0.34);
}

export class FuelServiceScene {
  private trafficProps?: FuelProps;
  private trafficPost?: AttendantPost;
  private readonly trafficPort = new THREE.Vector3();
  private readonly trafficOutlet = new THREE.Vector3();
  private props?: FuelProps;
  private shot: FuelOrder | null = null;
  private readonly origin = new THREE.Vector3();
  private readonly port = new THREE.Vector3();
  private readonly counter = new THREE.Vector3();
  private readonly staff = new THREE.Vector3();
  private readonly attendants: Map<FuelPump, AttendantPost>;
  private readonly busy = new Set<FuelPump>();
  private static createPosts() {
    return new Map(PERTAMINA_PUMPS.map(pump => {
      const home = standbyPosition(pump);
      const post: AttendantPost = { pump, home, position: home.clone(), yaw: pump.yaw + Math.PI,
        returnDelay: 0, returnVia: null, canReturn: false };
      return [pump, post];
    }));
  }
  private station: FuelPump['station'] | null = null;
  private serving: FuelPump | null = null;
  private readonly customer = new THREE.Vector3();
  private readonly grip = new THREE.Vector3();
  private readonly playerHand = new THREE.Vector3();
  private readonly nozzleHand = new THREE.Vector3();
  private readonly staffHand = new THREE.Vector3();
  private readonly till = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly cameraDir = new THREE.Vector3();
  private side: 1 | -1 = 1;
  private isCar = false;
  private yaw = 0;

  private readonly peers = new Map<string, FuelServiceScene>();
  constructor(private readonly scene: THREE.Scene, private readonly actors: RemoteAvatarManager,
    private readonly remote?: FuelServiceScene) {
    this.attendants = remote?.attendants ?? FuelServiceScene.createPosts();
  }

  updatePeers(states: Record<string, PlayerStateBroadcastPayload>, camera: THREE.PerspectiveCamera, dt: number) {
    if (!this.station && !this.peers.size) return;
    const now = Date.now();
    const busy = this.busy;
    busy.clear();
    if (this.serving) busy.add(this.serving);
    for (const id in states) {
      const state = states[id], fuel = state.fuel, service = fuel?.service;
      const ride = state.car ?? state.bike;
      if (!service || !ride || !state.position || !Number.isFinite(state.rotation?.yaw) ||
          !Object.hasOwn(FUEL_SPECS,ride.variant) || now-state.sent_at > 3500 ||
          fuel.id !== (state.car?.worldCarId ?? state.bike?.worldBikeId)) continue;
      const pump = PERTAMINA_PUMPS[service.pump];
      const {startMl, amountMl, elapsed} = service;
      if (!Number.isInteger(service.pump) || !pump || pump.station !== this.station || busy.has(pump) ||
          Math.hypot(state.position.x-pump.x,state.position.z-pump.z)>10 ||
          !Number.isInteger(startMl) || startMl < 0 || !Number.isInteger(amountMl) || amountMl <= 0 ||
          startMl + amountMl > FUEL_SPECS[ride.variant].capacityMl ||
          !Number.isFinite(elapsed) || elapsed < 0 || elapsed > 16) continue;
      let peer = this.peers.get(id);
      if (!peer) {
        peer = new FuelServiceScene(this.scene,this.actors,this);
        this.peers.set(id,peer);
      }
      const last = peer.shot;
      const order = last && peer.serving === pump && last.startMl === startMl &&
        last.amountMl === amountMl && last.tank.variant === ride.variant ? last :
        new FuelOrder(new FuelTank(ride.variant,startMl),amountMl);
      order.elapsed = elapsed + Math.min(.35,Math.max(0,now-state.sent_at)/1000);
      if (order.finished) continue;
      busy.add(pump);
      peer.update({
        id:fuel.id, variant:ride.variant, bodyHex:ride.bodyHex, targetLength:state.car?.targetLength,
        visual:{root:{position:state.position}}, physics:{speed:0,yaw:state.rotation.yaw},
        groundY:getCourtyardGroundY(state.position.x,state.position.z),
      },pump,order,camera,id,state.avatar_color,dt);
      peer.updated = true;
    }
    for (const [id,peer] of this.peers) {
      if (peer.updated) {
        peer.updated = false;
        continue;
      }
      this.actors.poseFuelCustomer(id);
      if (peer.serving && !busy.has(peer.serving)) peer.finishService();
      peer.dispose();
      this.peers.delete(id);
    }
  }
  private updated = false;

  // Vehicle space has +X on the rider's right and +Z towards the tail.
  private local(out: THREE.Vector3, x: number, y: number, z: number) {
    const cos = Math.cos(this.yaw), sin = Math.sin(this.yaw);
    return out.set(this.origin.x + cos * x + sin * z, this.origin.y + y,
      this.origin.z - sin * x + cos * z);
  }

  private showStation(station: FuelPump['station']) {
    if (this.station === station) return;
    if (this.station) this.actors.hideFuelAttendants();
    this.station = station;
    for (const post of this.attendants.values()) {
      if (post.pump.station !== station) continue;
      post.position.copy(post.home);
      post.yaw = post.pump.yaw + Math.PI;
      post.returnDelay = 0;
      post.returnVia = null;
      post.canReturn = false;
    }
  }

  private finishService() {
    const post = this.serving && this.attendants.get(this.serving);
    this.shot = null;
    this.serving = null;
    if (!post) return;
    this.returnToPost(post);
  }

  private returnToPost(post: AttendantPost) {
    post.returnDelay = 0.9;
    post.returnVia = null;
    post.canReturn = clearStaffPath(post.position, post.home);
    if (!post.canReturn) {
      // Round the dispenser if the straight line back crosses its collider.
      const front = (post.home.x - post.pump.x) * Math.sin(post.pump.yaw) +
        (post.home.z - post.pump.z) * Math.cos(post.pump.yaw);
      for (const across of [-2.85, 2.85]) {
        const via = pumpPoint(post.pump, across, front);
        if (clearStaffPath(post.position, via) && clearStaffPath(via, post.home)) {
          post.returnVia = via;
          post.canReturn = true;
          break;
        }
      }
    }
  }

  private approach(post: AttendantPost, goal: THREE.Vector3, yaw: number, dt: number) {
    const pos = post.position;
    const distance = Math.hypot(goal.x - pos.x, goal.z - pos.z);
    const walking = distance > .06;
    const face = distance > .32 ? facing(pos, goal) : yaw;
    if (walking) {
      pos.lerp(goal, Math.min(1, 1.68 * dt / distance));
      pos.y = getCourtyardGroundY(pos.x, pos.z);
    }
    post.yaw = turn(post.yaw, face, 1 - Math.exp(-10 * dt));
    this.actors.updateFuelAttendant(post.pump, pos, post.yaw, walking, dt);
    return 1 - smooth(distance, .06, .48);
  }

  // Queue vehicles have a different forward convention from player vehicles.
  // Share the existing attendant for that pump and yield it to a real order.
  updateTraffic(find: ((station: FuelPump['station']) => FuelCustomer | undefined) | undefined, dt: number) {
    const pump = this.station && queuePump(this.station);
    const job = pump && !this.busy.has(pump) && find?.(pump.station);
    const post = pump && this.attendants.get(pump);
    if (this.trafficPost && (post !== this.trafficPost || !job)) {
      if (!this.busy.has(this.trafficPost.pump)) this.returnToPost(this.trafficPost);
      this.trafficPost = undefined;
      if (this.trafficProps) this.trafficProps.group.visible = false;
    }
    if (!job || !post || !pump) return;
    const {agent, remaining} = job;
    const pos = agent.root.position;
    const car = agent.kind !== 'MOTOR';
    const yaw = agent.root.rotation.y + Math.PI;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const side = (pump.x - pos.x) * c - (pump.z - pos.z) * s >= 0 ? 1 : -1;
    const across = (car ? agent.halfWidth - .04 : .14) * side;
    const rear = car ? agent.halfLength * .63 : .31;
    const port = this.trafficPort.set(pos.x + c*across + s*rear,
      getCourtyardGroundY(pos.x, pos.z) + (car ? .84 : .62), pos.z - s*across + c*rear);
    const goal = this.aim.set(port.x + c * side * .58 + s * .18, port.y, port.z - s * side * .58 + c * .18);
    goal.y = getCourtyardGroundY(goal.x, goal.z);
    this.busy.add(pump);
    this.trafficPost = post;
    if (!this.trafficProps) {
      this.trafficProps = new FuelProps();
      this.scene.add(this.trafficProps.group);
    }
    const props = this.trafficProps;
    const t = serviceSeconds(agent) - remaining;
    const reached = this.approach(post, goal, facing(goal, port), dt);
    const insert = reached * smooth(t, .6, 1.8) * smooth(remaining, .55, 1.3);
    const carried = smooth(t, 0, .45) * smooth(remaining, .08, .52);
    this.grip.copy(post.position);
    this.grip.y += .99;
    this.grip.x += .25 * Math.cos(post.yaw) - .18 * Math.sin(post.yaw);
    this.grip.z -= .25 * Math.sin(post.yaw) + .18 * Math.cos(post.yaw);
    this.aim.set(port.x + c * side * .18, port.y + .15, port.z - s * side * .18);
    this.grip.lerp(this.aim, insert);
    this.actors.reachForFuelProp(pump, this.grip, carried, this.nozzleHand, insert * (car ? .52 : .78));
    props.group.visible = carried > 0;
    props.cash.visible = false;
    props.cap.visible = insert > .1;
    props.cap.position.copy(port);
    props.cap.rotation.set(0, yaw, car ? -side * Math.PI / 2 : 0, 'YXZ');
    pumpOutlet(pump, pos, this.trafficOutlet);
    this.nozzleHand.lerp(this.trafficOutlet, 1 - carried);
    props.updateNozzle(this.trafficOutlet, this.nozzleHand, port, yaw + (side === 1 ? Math.PI : 0), insert, true);
  }

  private idleAt(post: AttendantPost, x: number, z: number, dt: number) {
    post.returnDelay = Math.max(0, post.returnDelay - dt);
    let walking = false;
    let yaw = post.yaw;
    const destination = post.returnVia ?? post.home;
    const dx = destination.x - post.position.x, dz = destination.z - post.position.z;
    const distance = Math.hypot(dx, dz);
    if (post.canReturn && !post.returnDelay && distance > 0.015) {
      const step = Math.min(1, 1.25 * dt / distance);
      const nextX = post.position.x + dx * step, nextZ = post.position.z + dz * step;
      if (Math.hypot(nextX - x, nextZ - z) > 1.5) {
        post.position.set(nextX, getCourtyardGroundY(nextX, nextZ), nextZ);
        yaw = Math.atan2(-dx, -dz);
        walking = true;
      }
    } else if (distance <= 0.015) {
      post.returnVia = null;
      const toPlayer = Math.hypot(post.position.x - x, post.position.z - z);
      yaw = toPlayer < 18 ? Math.atan2(post.position.x - x, post.position.z - z) : post.pump.yaw + Math.PI;
    }
    post.yaw = turn(post.yaw, yaw, 1 - Math.exp(-5 * dt));
    this.actors.updateFuelAttendant(post.pump, post.position, post.yaw, walking, dt);
  }

  private updateStandby(x: number, z: number, dt: number) {
    for (const post of this.attendants.values()) {
      if (post.pump.station === this.station && post.pump !== this.serving &&
          !this.busy.has(post.pump)) this.idleAt(post, x, z, dt);
    }
  }

  // The whole shift is visible around the lot, independently of the fuel prompt.
  stayNear(x: number, z: number, dt: number) {
    let best = (this.station ? 76 : 65) ** 2;
    let nearest: FuelPump['station'] | undefined;
    for (const pump of PERTAMINA_PUMPS) {
      const d = (pump.x - x) ** 2 + (pump.z - z) ** 2;
      if (d < best) { nearest = pump.station; best = d; }
    }
    if (!nearest) return this.hide();
    if (this.shot) this.finishService();
    this.showStation(nearest);
    if (this.props) this.props.group.visible = false;
    this.updateStandby(x, z, dt);
  }

  private setup(vehicle: FuelVehicle, pump: FuelPump, order: FuelOrder) {
    this.shot = order;
    this.yaw = vehicle.physics.yaw;
    const { x, z } = vehicle.visual.root.position;
    this.origin.set(x, vehicle.groundY, z);
    pumpOutlet(pump, vehicle.visual.root.position, this.counter);
    const across = (pump.x - x) * Math.cos(this.yaw) - (pump.z - z) * Math.sin(this.yaw);
    const side = this.side = across >= 0 ? 1 : -1;
    const port = order.tank.spec.port;
    this.isCar = port === 'rear';
    if (this.isCar) {
      const spec = getCarMetrics(vehicle.variant as CarVariantId);
      const width = spec.halfWidth;
      const rear = (vehicle.targetLength ? vehicle.targetLength / 2 : spec.halfLength) * 0.63;
      this.local(this.port, side * (width - 0.04), vehicle.variant === 'SUV' || vehicle.variant === 'VAN' ? 0.96 : 0.81, rear);
    } else if (port === 'seat') {
      this.local(this.port, 0, vehicle.variant === 'MAXI' ? 0.59 : 0.555, 0.35);
    } else {
      this.local(this.port, 0, vehicle.variant === 'SPORT' ? 0.79 : 0.74, -0.15);
    }
    this.staff.copy(this.port);
    this.staff.x += Math.cos(this.yaw) * 0.58 * side + Math.sin(this.yaw) * 0.21;
    this.staff.z += -Math.sin(this.yaw) * 0.58 * side + Math.cos(this.yaw) * 0.21;
    this.staff.y = getCourtyardGroundY(this.staff.x, this.staff.z);
    this.customer.copy(this.staff);
    this.customer.x += -Math.sin(this.yaw) * 1.04 + Math.cos(this.yaw) * 0.09 * side;
    this.customer.z += -Math.cos(this.yaw) * 1.04 - Math.sin(this.yaw) * 0.09 * side;
    this.customer.y = getCourtyardGroundY(this.customer.x, this.customer.z);

    const obstacles = queryBandungCollidersNear(x, z, 6);
    const blocked = (sx: number, sz: number) => obstacles.some(c =>
      sx > c.minX - 0.28 && sx < c.maxX + 0.28 && sz > c.minZ - 0.28 && sz < c.maxZ + 0.28);
    if (blocked(this.staff.x, this.staff.z)) {
      const sx = this.staff.x + Math.sin(this.yaw) * 1.15;
      const sz = this.staff.z + Math.cos(this.yaw) * 1.15;
      if (blocked(sx, sz)) {
        this.staff.copy(this.attendants.get(pump)!.home);
      } else {
        this.staff.set(sx, getCourtyardGroundY(sx, sz), sz);
      }
    }
    this.till.lerpVectors(this.customer, this.staff, 0.5);
    this.till.x -= Math.cos(this.yaw) * 0.13;
    this.till.z += Math.sin(this.yaw) * 0.13;
    this.till.y += 1.13;

    // Find a clear side shot once. For bikes look across the seat, for cars stay outside the body.
    this.aim.copy(this.till);
    const angles = this.isCar
      ? [0.69, 0.9, 0.48, -0.78, -0.95, -0.52, 0.22, -0.26, 1.24, -1.24]
      : [0.29, -0.28, 0.57, -0.66, 0.96, -0.98, 1.24, -1.24];
    for (const angle of angles) {
      const a = this.yaw + angle * side;
      this.cameraDir.set(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(this.isCar ? side : -side);
      let clear = true;
      for (let d = 0.4; d < 3.2; d += 0.2) {
        const cx = this.aim.x + this.cameraDir.x * d, cz = this.aim.z + this.cameraDir.z * d;
        if (obstacles.some(c => cx > c.minX - 0.13 && cx < c.maxX + 0.13 && cz > c.minZ - 0.13 && cz < c.maxZ + 0.13)) {
          clear = false;
          break;
        }
      }
      if (clear) break;
    }
    if (!this.props) {
      this.props = new FuelProps();
      this.scene.add(this.props.group);
    }
    this.props.group.visible = true;
    this.props.cap.position.copy(this.port);
    this.props.cap.rotation.set(0, this.yaw, this.isCar ? -side * Math.PI / 2 : 0, 'YXZ');
  }

  private riderPose(order: FuelOrder, vehicle: FuelVehicle): AvatarBikeRideParams | null {
    const durationSec = 0.65;
    const mounting = order.elapsed >= order.payEnd + order.receiptDuration - durationSec;
    if (this.isCar || (!mounting && order.elapsed >= durationSec)) return null;
    const elapsedSec = mounting ? order.elapsed - order.payEnd - order.receiptDuration + durationSec : order.elapsed;
    const ev = evaluateBikeTransition({ mode: mounting ? 'MOUNT' : 'DISMOUNT',
      elapsedSec, durationSec, fromTipRad: 0, side: this.side });
    const blend = smooth(mounting ? durationSec - elapsedSec : elapsedSec, 0, durationSec);
    const dx = this.customer.x - this.origin.x, dz = this.customer.z - this.origin.z;
    return { ...ev, variant: vehicle.variant as BikeVariantId, bodyHex: vehicle.bodyHex, leanZ: 0,
      speed: 0, steer: 0, attachVisual: false, mountSide: this.side, mountPhase: ev.phase,
      mountProgress: ev.phaseProgress, riderSideOffset: blend * (dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)),
      riderBackOffset: blend * (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)),
      riderYawOffset: -this.side * 1.52 * blend };
  }

  update(vehicle: FuelVehicle, pump: FuelPump, order: FuelOrder, camera: THREE.PerspectiveCamera,
    playerId: string, avatarColor: string, dt: number) {
    if (order !== this.shot) {
      if (this.shot) this.finishService();
      if (!this.remote) this.showStation(pump.station);
      this.setup(vehicle, pump, order);
      this.serving = pump;
    }
    if (!this.remote) this.updateStandby(this.origin.x, this.origin.z, dt);
    const props = this.props!;
    const t = order.elapsed, pay = t - order.fillEnd, done = t - order.payEnd;
    const seat = order.tank.spec.port === 'seat';
    const open = smooth(t, 0.65, 1.26) * (1 - smooth(pay, 0.4, 0.94));
    const staffYaw = turn(facing(this.staff, this.port), facing(this.staff, this.customer), smooth(pay, .45, 1.18));
    const post = this.attendants.get(pump)!;
    const reached = this.approach(post, this.staff, staffYaw, dt);
    const insert = reached * smooth(t, 1.2, order.prepareDuration) * (1 - smooth(pay, 0, 0.41));
    const exchange = smooth(pay, 0.95, 1.65) * (1 - smooth(pay, 1.91, 2.56));
    const stand = smooth(t, 0.65, 1.16) * (1 - smooth(done, 0.15, 0.65));
    const rider = this.riderPose(order, vehicle);
    vehicle.visual.setSeatOpen?.(seat ? open : 0);
    props.cap.visible = seat ? open > 0.1 : insert > 0.05;
    const playerFacing = turn(this.yaw - this.side * 1.52, facing(this.customer, this.staff) + this.side * 0.12, stand);
    if (this.remote) this.actors.poseFuelCustomer(playerId,rider ? undefined : this.customer,playerFacing,seat ? open : 0,dt);
    else this.actors.updateLocalAvatar({
      playerId, avatarColor, visible: true, position: rider ? this.origin : this.customer,
      yaw: rider ? this.yaw : playerFacing, animationState: rider ? 'seated' : 'idle',
      bikeRide: rider, emote: null, isAirborne: false, verticalVelocity: 0, dtSec: dt,
    });

    // Keep the handle in the right hand and guide the metal tip into the filler neck.
    this.grip.copy(post.position);
    this.grip.x += 0.25 * Math.cos(post.yaw) - 0.2 * Math.sin(post.yaw);
    this.grip.z -= 0.25 * Math.sin(post.yaw) + 0.2 * Math.cos(post.yaw);
    this.grip.y += 0.91;
    this.aim.copy(this.port);
    this.aim.x += Math.cos(this.yaw) * this.side * 0.18;
    this.aim.z -= Math.sin(this.yaw) * this.side * 0.18;
    this.aim.y += this.isCar ? 0.13 : 0.23;
    this.grip.lerp(this.aim, insert);
    this.actors.reachForFuelProp(pump, this.grip, 1, this.nozzleHand, insert * (this.isCar ? 0.5 : 0.82));
    props.updateNozzle(this.counter, this.nozzleHand, this.port,
      this.yaw + (this.side === 1 ? Math.PI : 0), insert, done < 1.2);

    if (seat && open > 0 && open < 1) {
      const angle = 1.22 * open;
      this.local(this.grip, this.side * 0.105, 0.59 + 0.5 * Math.sin(angle), 0.5 * Math.cos(angle));
      this.actors.reachForFuelProp(pump, this.grip, Math.sin(Math.PI * open), this.staffHand, 0, true);
    }
    props.cash.visible = pay >= 0.98 && pay < 2.55;
    if (props.cash.visible) {
      // Each person grips one end of the note. Move its centre from the payer to the recipient.
      const right = Math.sin(this.yaw) * 0.059, back = Math.cos(this.yaw) * 0.059;
      this.grip.copy(this.till);
      this.grip.x -= right;
      this.grip.z -= back;
      this.actors.reachForFuelProp(this.remote ? playerId : 'player', this.grip, exchange, this.playerHand);
      this.grip.x += 2 * right;
      this.grip.z += 2 * back;
      this.actors.reachForFuelProp(pump, this.grip, exchange, this.staffHand, 0, true);
      const transfer = smooth(pay, 1.69, 1.88);
      props.cash.position.lerpVectors(this.playerHand, this.staffHand, transfer);
      props.cash.position.x += (1 - 2 * transfer) * right;
      props.cash.position.z += (1 - 2 * transfer) * back;
      props.cash.position.y += 0.016;
    }

    if (this.remote) {
      props.cash.quaternion.copy(camera.quaternion);
      return;
    }
    const closeUp = smooth(pay, 0.58, 1.43) * (1 - smooth(pay, 2.26, 2.95));
    this.aim.lerpVectors(this.port, this.till, mix(0.52, 1, closeUp));
    this.aim.y = this.origin.y + mix(0.9, 1.22, closeUp);
    const distance = mix(1.6, 0.88, closeUp) / Math.tan(camera.fov * Math.PI / 360) *
      Math.max(1, 0.96 / camera.aspect);
    camera.position.copy(this.aim).addScaledVector(this.cameraDir, distance);
    camera.position.y += mix(this.isCar ? 1.15 : 1.04, 0.27, closeUp);
    camera.lookAt(this.aim);
    props.cash.quaternion.copy(camera.quaternion);
    props.cash.rotateX(-0.38);
    props.cash.rotateZ(0.18 - 0.4 * smooth(pay, 1.41, 2.17));
  }

  hide() {
    if (this.trafficProps) this.trafficProps.group.visible = false;
    this.trafficPost = undefined;
    this.shot = null;
    this.serving = null;
    if (this.station) this.actors.hideFuelAttendants();
    this.station = null;
    if (this.props) this.props.group.visible = false;
  }

  dispose() {
    for (const peer of this.peers.values()) peer.dispose();
    this.peers.clear();
    this.hide();
    this.props?.dispose();
    this.trafficProps?.dispose();
  }
}
