import * as THREE from 'three';
import type { BikeVariantId, CarVariantId } from '../multiplayer/types';
import { queryBandungCollidersNear } from './BandungRoadNetwork';
import { getCarMetrics } from './DrivableCarController';
import { evaluateBikeTransition } from './DrivableMotorcycleController';
import { FuelProps } from './FuelProps';
import type { FuelVehicle } from './FuelService';
import { PERTAMINA_PUMPS, type FuelPump } from './fuelStations';
import { getCourtyardGroundY } from './labLayout';
import type { AvatarBikeRideParams, RemoteAvatarManager } from './RemoteAvatarManager';
import type { FuelOrder } from './vehicleFuel';

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
const turn = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const facing = (a: THREE.Vector3, b: THREE.Vector3) => Math.atan2(a.x - b.x, a.z - b.z);

function pumpOutlet(pump: FuelPump, vehicle: FuelVehicle, out: THREE.Vector3) {
  const cos = Math.cos(pump.yaw), sin = Math.sin(pump.yaw);
  const pos = vehicle.visual.root.position;
  const front = (pos.x - pump.x) * sin + (pos.z - pump.z) * cos >= 0 ? 1 : -1;
  out.set(pump.x + sin * front * 0.34,
    getCourtyardGroundY(pump.x, pump.z) + (pump.station === 'Sekeloa' ? 1.38 : 1.12),
    pump.z + cos * front * 0.34);
}

export class FuelServiceScene {
  private props?: FuelProps;
  private shot: FuelOrder | null = null;
  private readonly origin = new THREE.Vector3();
  private readonly port = new THREE.Vector3();
  private readonly counter = new THREE.Vector3();
  private readonly staff = new THREE.Vector3();
  private readonly start = new THREE.Vector3();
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

  constructor(private readonly scene: THREE.Scene, private readonly actors: RemoteAvatarManager) {}

  // Vehicle space has +X on the rider's right and +Z towards the tail.
  private local(out: THREE.Vector3, x: number, y: number, z: number) {
    const cos = Math.cos(this.yaw), sin = Math.sin(this.yaw);
    return out.set(this.origin.x + cos * x + sin * z, this.origin.y + y,
      this.origin.z - sin * x + cos * z);
  }

  // Walk along the outside of the island, so crossing the pump's centre line
  // doesn't send the attendant straight through the dispenser.
  private positionStaff(x: number, z: number, pump: FuelPump) {
    const sin = Math.sin(pump.yaw), cos = Math.cos(pump.yaw);
    const across = (x - pump.x) * cos - (z - pump.z) * sin;
    const side = pump.station === 'Sekeloa' && pump.number <= 6
      ? (pump.number % 2 === 0 ? 1 : -1)
      : (across >= 0 ? 1 : -1);
    this.start.set(pump.x + cos * side * 1.12, 0, pump.z - sin * side * 1.12);
    if ((this.start.x - x) ** 2 + (this.start.z - z) ** 2 < 0.95 ** 2) {
      const along = (x - pump.x) * sin + (z - pump.z) * cos;
      const offset = along >= 0 ? -1.15 : 1.15;
      this.start.x += sin * offset;
      this.start.z += cos * offset;
    }
    this.start.y = getCourtyardGroundY(this.start.x, this.start.z);
  }

  private readonly idlePosition = new THREE.Vector3();
  private idleYaw = 0;
  private visible = false;

  private idleAt(x: number, z: number, dt: number) {
    if (this.props) this.props.group.visible = false;
    this.shot = null;
    const distance = this.idlePosition.distanceTo(this.start);
    const walking = this.visible && distance > 0.06;
    const yaw = walking ? facing(this.idlePosition, this.start)
      : Math.atan2(this.start.x - x, this.start.z - z);
    this.idleYaw = this.visible ? turn(this.idleYaw, yaw, 1 - Math.exp(-8 * dt)) : yaw;
    if (walking) this.idlePosition.lerp(this.start, Math.min(1, dt * 2.1 / distance));
    else this.idlePosition.copy(this.start);
    this.visible = true;
    this.actors.updateFuelAttendant(this.idlePosition, this.idleYaw, walking, dt);
  }

  standby(vehicle: FuelVehicle, pump: FuelPump, dt: number) {
    const pos = vehicle.visual.root.position;
    this.positionStaff(pos.x, pos.z, pump);
    this.idleAt(pos.x, pos.z, dt);
  }

  // The far edge of the Dago forecourt is well outside the 5.1 m service trigger.
  stayNear(x: number, z: number, dt: number) {
    let best = (this.visible ? 38 : 32) ** 2;
    let nearest: FuelPump | undefined;
    for (const pump of PERTAMINA_PUMPS) {
      const d = (pump.x - x) ** 2 + (pump.z - z) ** 2;
      if (d < best) { nearest = pump; best = d; }
    }
    if (!nearest) return this.hide();
    this.positionStaff(x, z, nearest);
    this.idleAt(x, z, dt);
  }

  private setup(vehicle: FuelVehicle, pump: FuelPump, order: FuelOrder) {
    this.shot = order;
    this.yaw = vehicle.physics.yaw;
    const { x, z } = vehicle.visual.root.position;
    this.origin.set(x, vehicle.groundY, z);
    pumpOutlet(pump, vehicle, this.counter);
    this.positionStaff(x, z, pump);
    if (this.visible && this.start.distanceToSquared(this.idlePosition) < 6.25) {
      this.start.copy(this.idlePosition);
    }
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
    this.till.lerpVectors(this.customer, this.staff, 0.5);
    this.till.x -= Math.cos(this.yaw) * 0.13;
    this.till.z += Math.sin(this.yaw) * 0.13;
    this.till.y += 1.13;

    // Find a clear side shot once. For bikes look across the seat, for cars stay outside the body.
    const obstacles = queryBandungCollidersNear(x, z, 6);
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
    if (order !== this.shot) this.setup(vehicle, pump, order);
    const props = this.props!;
    const t = order.elapsed, pay = t - order.fillEnd, done = t - order.payEnd;
    const seat = order.tank.spec.port === 'seat';
    const open = smooth(t, 0.65, 1.26) * (1 - smooth(pay, 0.4, 0.94));
    const insert = smooth(t, 1.2, order.prepareDuration) * (1 - smooth(pay, 0, 0.41));
    const exchange = smooth(pay, 0.95, 1.65) * (1 - smooth(pay, 1.91, 2.56));
    const approach = smooth(t, 0, 1.06) * (1 - smooth(done, 0, 1.24));
    const stand = smooth(t, 0.65, 1.16) * (1 - smooth(done, 0.15, 0.65));
    const turnToPay = smooth(pay, 0.45, 1.18);
    const rider = this.riderPose(order, vehicle);
    vehicle.visual.setSeatOpen?.(seat ? open : 0);
    props.cap.visible = seat ? open > 0.1 : insert > 0.05;
    const playerFacing = turn(this.yaw - this.side * 1.52, facing(this.customer, this.staff) + this.side * 0.12, stand);
    this.actors.updateLocalAvatar({
      playerId, avatarColor, visible: true, position: rider ? this.origin : this.customer,
      yaw: rider ? this.yaw : playerFacing, animationState: rider ? 'seated' : 'idle',
      bikeRide: rider, emote: null, isAirborne: false, verticalVelocity: 0, dtSec: dt,
    });

    const staffPos = this.aim.lerpVectors(this.start, this.staff, approach);
    const walkYaw = done >= 0 ? facing(this.staff, this.start) : facing(this.start, this.staff);
    const staffYaw = turn(facing(this.staff, this.port), facing(this.staff, this.customer), turnToPay);
    this.idleYaw = turn(walkYaw, staffYaw, smooth(approach, 0.55, 1));
    this.actors.updateFuelAttendant(staffPos, this.idleYaw,
      approach < 0.95 && this.start.distanceToSquared(this.staff) > 0.2, dt);
    this.visible = true;
    this.idlePosition.copy(staffPos);

    // Keep the handle in the right hand and guide the metal tip into the filler neck.
    this.grip.copy(staffPos);
    this.grip.x += 0.25 * Math.cos(staffYaw) - 0.2 * Math.sin(staffYaw);
    this.grip.z -= 0.25 * Math.sin(staffYaw) + 0.2 * Math.cos(staffYaw);
    this.grip.y += 0.91;
    this.aim.copy(this.port);
    this.aim.x += Math.cos(this.yaw) * this.side * 0.18;
    this.aim.z -= Math.sin(this.yaw) * this.side * 0.18;
    this.aim.y += this.isCar ? 0.13 : 0.23;
    this.grip.lerp(this.aim, insert);
    this.actors.reachForFuelProp('attendant', this.grip, 1, this.nozzleHand, insert * (this.isCar ? 0.5 : 0.82));
    props.updateNozzle(this.counter, this.nozzleHand, this.port,
      this.yaw + (this.side === 1 ? Math.PI : 0), insert, done < 1.2);

    if (seat && open > 0 && open < 1) {
      const angle = 1.22 * open;
      this.local(this.grip, this.side * 0.105, 0.59 + 0.5 * Math.sin(angle), 0.5 * Math.cos(angle));
      this.actors.reachForFuelProp('attendant', this.grip, Math.sin(Math.PI * open), this.staffHand, 0, true);
    }
    props.cash.visible = pay >= 0.98 && pay < 2.55;
    if (props.cash.visible) {
      // Each person grips one end of the note. Move its centre from the payer to the recipient.
      const right = Math.sin(this.yaw) * 0.059, back = Math.cos(this.yaw) * 0.059;
      this.grip.copy(this.till);
      this.grip.x -= right;
      this.grip.z -= back;
      this.actors.reachForFuelProp('player', this.grip, exchange, this.playerHand);
      this.grip.x += 2 * right;
      this.grip.z += 2 * back;
      this.actors.reachForFuelProp('attendant', this.grip, exchange, this.staffHand, 0, true);
      const transfer = smooth(pay, 1.69, 1.88);
      props.cash.position.lerpVectors(this.playerHand, this.staffHand, transfer);
      props.cash.position.x += (1 - 2 * transfer) * right;
      props.cash.position.z += (1 - 2 * transfer) * back;
      props.cash.position.y += 0.016;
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
    this.shot = null;
    this.actors.hideFuelAttendant();
    this.visible = false;
    if (this.props) this.props.group.visible = false;
  }

  dispose() {
    this.hide();
    this.props?.dispose();
  }
}
