import * as THREE from 'three';
import { length as L, width as W, radius as R, type PoolTable } from '../../../lab3d/forklikPool';
import { tableFrames } from '../../../lab3d/ForklikRoom';
import { disposeEquipment } from './club';
import { makeCue, poseCue, Sight } from './equipment';

const { clamp, lerp } = THREE.MathUtils;
const tau = 2 * Math.PI;
const shortest = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// Fit the four outer rails, including perspective shortening and space for the HUD.
export function overviewDistance(aspect: number, angle: number, pitch: number, fov: number) {
  const slope = Math.tan(fov * Math.PI / 360);
  let distance = 0;
  for (const x of [-L/2 - .16, L/2 + .16]) for (const z of [-W/2 - .16, W/2 + .16]) {
    const forward = x * Math.cos(angle) + z * Math.sin(angle);
    const right = z * Math.cos(angle) - x * Math.sin(angle);
    const extent = Math.max(Math.abs(right) / (aspect * (aspect < .8 ? .68 : .82)), Math.abs(forward * Math.sin(pitch)) / .76);
    distance = Math.max(distance, extent / slope - forward * Math.cos(pitch));
  }
  return distance;
}

export class PoolView {
  private rig = new THREE.Group();
  private world?: THREE.PerspectiveCamera;
  private before?: THREE.PerspectiveCamera;
  private camera = new THREE.PerspectiveCamera(47, 1, .012, 30);
  private sight = new Sight();
  private cue = makeCue();
  private ray = new THREE.Raycaster();
  private bed = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R);
  private focus = new THREE.Vector3();
  private bearing = 0;
  private pitch = 0;
  private distance = 0;
  private lastFrame = 0;
  private moving = false;
  private follow = 0;
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  angle = 0;
  player = '';
  opponent?: string;
  elevation = .23;
  overview = false;
  side = 0;
  top = 0;
  tilt = 0;
  private rest = R;
  private followDistance = .04;
  private fov = 0;

  constructor(private table: PoolTable) {
    this.rig.name = 'ForklikCueAndSight';
    const frame = tableFrames[table.id-1];
    this.rig.position.copy(frame.origin);
    this.rig.quaternion.copy(frame.rotation);
    this.rig.add(this.cue.pivot, this.sight.group);
    const cue = table.balls[0];
    if (cue.x > L * .7) this.angle = Math.PI;
  }

  // x/y are fractions of the actual viewport. Intersect the centres of the
  // balls, not the cloth, so even shallow-angle clicks hit the right target.
  pick(x: number, y: number) {
    this.ray.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), this.camera);
    const p = this.ray.ray.intersectPlane(this.bed, new THREE.Vector3());
    if (!p || p.x < -.12 || p.x > L + .12 || p.z < -.12 || p.z > W + .12) return null;
    return {x: p.x, y: p.z};
  }

  // Screen-space distance along the visible cue. The stroke axis follows the
  // projected shaft even when it points sideways in the high camera.
  strokeAxis(x: number, y: number, width: number, height: number) {
    const {pivot, shaft} = this.cue;
    if (!pivot.visible || !this.world) return null;
    this.rig.updateMatrixWorld();
    const tip = shaft.localToWorld(new THREE.Vector3()).project(this.world);
    const butt = shaft.localToWorld(new THREE.Vector3(0, 0, .4)).project(this.world);
    const dx = (butt.x - tip.x) * width / 2, dy = (tip.y - butt.y) * height / 2;
    const size = Math.hypot(dx, dy);
    if (size < 1) return null;
    const sx = x - (tip.x + 1) * width / 2, sy = y - (1 - tip.y) * height / 2;
    const along = (sx * dx + sy * dy) / size;
    const side = Math.abs(sx * dy - sy * dx) / size;
    if (side > 32 || along < -24 || (this.overview && along > 3.5 * size + 20)) return null;
    return {x: dx / size, y: dy / size};
  }

  private positionCamera(dt: number, watch: boolean) {
    const cam = this.camera, cue = this.table.balls[0];
    const wide = cam.aspect > 1.13;
    // Face the open aisle on each side of the room, away from the entrance glazing.
    const azimuth = !watch ? this.angle : !wide ? 0 : this.table.id === 1 ? 1.34 : -1.34;
    const pitch = watch ? (wide ? .69 : .68) : Math.max(this.elevation, -this.cue.pivot.rotation.x + .045);
    // Fit the rails without orbiting through Forklik's ceiling or pendant lamps.
    // In portrait widen the lens instead of backing through the walls.
    let fov = clamp(58 - 4.5 * cam.aspect, 48, 59);
    const maxDistance = Math.min(1.9 / Math.sin(pitch), 2.78 / Math.cos(pitch));
    if (watch && overviewDistance(cam.aspect, azimuth, pitch, fov) > maxDistance) {
      let lo = fov, hi = 104;
      for (let i = 0; i < 9; i++) {
        const mid = (lo + hi) * .5;
        if (overviewDistance(cam.aspect, azimuth, pitch, mid) > maxDistance) lo = mid;
        else hi = mid;
      }
      fov = hi;
    }
    const distance = watch ? Math.min(maxDistance, overviewDistance(cam.aspect, azimuth, pitch, fov))
      : .84 + .15 / Math.tan(pitch);
    const step = this.reduced || !this.distance ? 1 : 1 - Math.exp(-dt * (watch ? 6.8 : 10));
    this.fov = this.fov ? lerp(this.fov, fov, step) : fov;
    cam.fov = this.fov;
    cam.updateProjectionMatrix();
    const lead = watch ? 0 : .15 / Math.sin(pitch);
    const orbit = !watch && !this.moving && Math.abs(this.distance - distance) < .001;
    const delta = shortest(this.bearing, azimuth);
    this.bearing += delta * (orbit && !this.reduced ? 1 - Math.exp(-dt * 32) : step);
    const x = watch ? L / 2 : cue.x + Math.cos(this.bearing) * lead;
    const z = watch ? W / 2 : cue.y + Math.sin(this.bearing) * lead;
    this.pitch = lerp(this.pitch, pitch, step);
    this.distance = lerp(this.distance, distance, step);
    this.focus.set(lerp(this.focus.x, x, orbit ? 1 : step), R, lerp(this.focus.z, z, orbit ? 1 : step));
    const horizontal = Math.cos(this.pitch) * this.distance;
    cam.position.set(this.focus.x - horizontal * Math.cos(this.bearing), R + this.distance * Math.sin(this.pitch),
      this.focus.z - horizontal * Math.sin(this.bearing));
    cam.position.y = Math.min(cam.position.y, 1.94);
    cam.lookAt(this.focus);
    cam.updateMatrixWorld();
  }

  update(scene: THREE.Scene, world: THREE.PerspectiveCamera, now: number, canAim: boolean, pull: number, striking: boolean) {
    if (!this.world) {
      this.world = world;
      this.before = new THREE.PerspectiveCamera().copy(world, false);
      scene.add(this.rig);
    }
    this.camera.aspect = world.aspect;
    const dt = clamp((now - this.lastFrame) / 1000, 0, .06);
    const watch = this.overview || this.table.moving || this.table.over || (!canAim && !striking);
    if (this.table.moving && !this.moving && this.table.last) {
      this.angle = this.table.last.angle % tau;
      if (this.table.last.shooter === this.player && !this.reduced) {
        this.follow = 1;
        this.followDistance = Math.min(.09, this.table.last.speed * .021);
      }
    }
    if (canAim || striking) {
      const {x,y} = this.table.balls[0];
      this.tilt = poseCue(this.cue, this.table, {x, y, angle:this.angle, pull, top:this.top, side:this.side});
      this.rest = this.cue.shaft.position.z - pull;
      this.follow = 0;
    } else if (this.follow) {
      // Continue along the striking axis instead of snapping to the moving ball.
      this.follow = Math.max(0, this.follow - dt * 5);
      this.cue.shaft.position.z = this.rest - this.followDistance * Math.sin((1 - this.follow) * Math.PI)
        + .17 * (1 - this.follow) ** 3;
    }
    this.positionCamera(dt, watch);
    this.cue.pivot.visible = canAim || striking || this.follow > 0;
    this.sight.group.visible = canAim;
    if (canAim) this.sight.update(this.table, this.angle, this.camera, this.player, this.side, this.opponent);
    this.moving = this.table.moving;
    this.lastFrame = now;

    // All picking is in table metres. Only the actual world camera is rendered.
    world.position.copy(this.camera.position).applyQuaternion(this.rig.quaternion).add(this.rig.position);
    world.quaternion.copy(this.rig.quaternion).multiply(this.camera.quaternion);
    if (world.fov !== this.camera.fov || world.near !== this.camera.near) {
      world.fov = this.camera.fov;
      world.near = this.camera.near;
      world.updateProjectionMatrix();
    }
    world.updateMatrixWorld();
  }

  dispose() {
    if (this.world && this.before) {
      const cam = this.world;
      cam.position.copy(this.before.position);
      cam.quaternion.copy(this.before.quaternion);
      cam.near = this.before.near;
      cam.fov = this.before.fov;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
    }
    disposeEquipment(this.rig);
  }
}
