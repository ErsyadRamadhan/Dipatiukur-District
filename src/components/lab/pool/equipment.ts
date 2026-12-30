import * as THREE from 'three';
import { radius as R, type PoolTable } from '../../../lab3d/forklikPool';
import { contactShade, ballAtlas } from './finishes';
import { batch } from './club';
import { predictContact, railDistance } from './aim';

// Approximate the overhead softboxes in the clear coat instead of rendering a
// reflection cubemap for every ball. The printed layer rotates underneath.
export function makeBalls(count: number) {
  const sphere = new THREE.SphereGeometry(R, 32, 20);
  const shade = new THREE.PlaneGeometry(R * 4.1, R * 3.9).rotateX(-Math.PI / 2);
  const ao = new THREE.MeshBasicMaterial({map: contactShade(), transparent: true, depthWrite: false});
  const material = new THREE.ShaderMaterial({
      uniforms: { decal: { value: ballAtlas() } },
      vertexShader: `
        varying vec2 st;
        varying vec3 n, eye;
        void main() {
          int id = gl_InstanceID % 16;
          vec2 tile = vec2(float(id % 4), float(3 - id / 4));
          st = (tile + clamp(uv, .008, .992)) * .25;
          mat4 pose = modelMatrix * instanceMatrix;
          vec4 world = pose * vec4(position, 1.);
          n = mat3(pose) * normal;
          eye = cameraPosition - world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `
        uniform sampler2D decal;
        varying vec2 st;
        varying vec3 n, eye;
        void main() {
          vec3 N = normalize(n), V = normalize(eye);
          vec3 reflection = reflect(-V, N);
          float fresnel = pow(1. - max(dot(N, V), 0.), 4.);
          float key = max(0., dot(N, normalize(vec3(-.32, 1., .27))));
          vec3 albedo = texture2D(decal, st).rgb;
          vec3 color = albedo * (.34 + .72 * key + .19 * N.y);
          color += vec3(.008, .049, .034) * max(-N.y, 0.);
          color *= smoothstep(-1.05, -.54, N.y);
          vec2 lamp = abs(reflection.xz) - vec2(.34, .19);
          float panel = (1. - smoothstep(.0, .056, max(lamp.x, lamp.y))) * step(.0, reflection.y);
          float beam = smoothstep(.04, .075, abs(reflection.x));
          color += vec3(1., .96, .85) * (panel * (.42 + .53 * beam) + .24 * pow(max(0., reflection.y), 12.));
          float rim = smoothstep(.965, .999, abs(reflection.z)) * smoothstep(-.06, .08, reflection.y);
          color += vec3(.64, .79, 1.) * rim * .44 + fresnel * (.07 + .12 * N.y);
          gl_FragColor = vec4(color, 1.);
          #include <colorspace_fragment>
        }`
    });

  // All tables share a single number atlas, a sphere batch and a shadow batch.
  const balls = new THREE.InstancedMesh(sphere, material, count);
  const shadows = new THREE.InstancedMesh(shade, ao, count);
  balls.name = 'ForklikPoolBalls';
  shadows.name = 'ForklikPoolShadows';
  balls.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return {balls, shadows};
}

export function makeCue() {
  const shaft = new THREE.Group();
  function part(start: number, end: number, from: number, to: number, color: number) {
    const geo = new THREE.CylinderGeometry(to, from, end - start, 20);
    geo.rotateX(Math.PI/2);
    geo.translate(0, 0, (end + start) / 2);
    shaft.add(new THREE.Mesh(geo, new THREE.MeshPhongMaterial({color, shininess: 26})));
  }
  part(0, .005, .0056, .006, 0x3b6871);
  part(.005, .026, .006, .00615, 0xfff7dd);
  part(.026, .754, .00615, .0106, 0xe6bd7d);
  part(.754, .79, .0106, .0108, 0xc29855);
  part(.79, 1.11, .0108, .0143, 0x612a19);
  part(1.11, 1.42, .0143, .015, 0x142523);
  part(1.42, 1.47, .015, .015, 0x2a1610);
  batch(shaft);
  const pivot = new THREE.Group();
  pivot.rotation.order = 'YXZ';
  pivot.add(shaft);
  return {pivot, shaft};
}

export type CuePose = {x: number; y: number; angle: number; pull: number; side: number; top: number};

export function poseCue(cue: ReturnType<typeof makeCue>, table: PoolTable, pose: CuePose) {
  const {pivot, shaft} = cue;
  const {x, y, angle, side, top, pull} = pose;
  const dx = -Math.cos(angle), dy = -Math.sin(angle);
  const clearance = Math.max(R, railDistance(x, y, dx, dy) + R);
  let slope = Math.max(.055, (.026 - top * R) / clearance);
  const layout = table.moving ? table.last?.layout : undefined;
  for (let i = 1; i < table.balls.length; i++) {
    const b = table.balls[i], start = layout?.[i];
    if (layout ? !start : b.out) continue;
    const bx = (start?.[0] ?? b.x) - x, by = (start?.[1] ?? b.y) - y;
    const along = bx * dx + by * dy;
    if (along > 0 && along < 1.5 && Math.abs(bx * dy - by * dx) < .043) {
      slope = Math.max(slope, (.045 - top * R) / along);
    }
  }
  const tilt = Math.atan(Math.min(.85, slope));
  pivot.position.set(x + dy * side * R, R * (1 + top), y - dx * side * R);
  pivot.rotation.set(-tilt, Math.atan2(dx, dy), 0);
  const height = top * Math.sin(tilt);
  shaft.position.z = R * (Math.sqrt(1 - side * side - top * top + height * height) - height) + pull;
  return tilt;
}

// Reconstruct the end of the stroke from the shared shot clock and its original
// contact point. The cue must not chase the white ball once it has left the tip.
export function followShot(cue: ReturnType<typeof makeCue>, table: PoolTable) {
  const shot = table.last, start = shot?.layout[0], t = table.elapsed;
  if (!table.moving || !shot || !start || t >= .46) return 0;
  const extension = Math.min(.095, .022 * shot.speed);
  const reach = THREE.MathUtils.smoothstep(t, 0, .105);
  const recover = THREE.MathUtils.smoothstep(t, .16, .46);
  poseCue(cue, table, {x:start[0], y:start[1], angle:shot.angle, side:shot.side ?? 0,
    top:shot.top ?? 0, pull:THREE.MathUtils.lerp(-extension * reach, .075, recover)});
  return 1 - .43 * recover;
}

function guide(color: number, thickness: number) {
  const tube = new THREE.CylinderGeometry(thickness, thickness, 1, 6);
  tube.rotateX(Math.PI/2);
  return new THREE.Mesh(tube, new THREE.MeshBasicMaterial({color, transparent: true, opacity: .85, depthWrite: false}));
}

function segment(mesh: ReturnType<typeof guide>, x: number, y: number, dx: number, dy: number,
                 distance: number, offset = R) {
  mesh.visible = distance > offset + .002;
  if (!mesh.visible) return;
  const d = (distance + offset) / 2;
  mesh.position.set(x + dx * d, R, y + dy * d);
  mesh.rotation.y = Math.atan2(dx, dy);
  mesh.scale.z = distance - offset;
}

export class Sight {
  group = new THREE.Group();
  private line = guide(0xfffee7, .0014);
  private normal = guide(0x8ffff2, .0017);
  private tangent = guide(0xfff0be, .00125);
  private ghost = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 16),
    new THREE.MeshBasicMaterial({transparent: true, opacity: .27, depthWrite: false}));
  private ring = new THREE.Mesh(new THREE.TorusGeometry(R, .0011, 5, 48),
    new THREE.MeshBasicMaterial({transparent: true, opacity: .92, depthWrite: false}));

  constructor() {
    this.group.add(this.line, this.normal, this.tangent, this.ghost, this.ring);
  }

  update(table: PoolTable, angle: number, camera: THREE.Camera, player: string, side: number, opponent?: string) {
    const cue = table.balls[0];
    const {cx, cy, ball, pocket, nx, ny, impulse, vx, vy} = predictContact(table.balls, angle, side);
    const d = Math.hypot(cx - cue.x, cy - cue.y);
    segment(this.line, cue.x, cue.y, Math.cos(angle), Math.sin(angle), d - R);
    const wrong = pocket || (ball && !table.canHit(ball, player, opponent));
    this.ghost.material.color.setHex(wrong ? 0xff592b : 0xe7fff5);
    this.ring.material.color.setHex(wrong ? 0xff9266 : 0xc2fff1);
    this.ghost.visible = this.ring.visible = d > R;
    this.ghost.position.set(cx, R, cy);
    this.ring.position.copy(this.ghost.position);
    this.ring.quaternion.copy(camera.quaternion);
    this.normal.visible = false;
    if (ball) {
      const b = table.balls[ball];
      segment(this.normal, b.x, b.y, nx, ny, Math.min(.1 + impulse * .29, railDistance(b.x,b.y,nx,ny)));
    }
    const speed = Math.hypot(vx, vy);
    this.tangent.visible = false;
    if (!pocket && speed > .04) {
      const ux = vx / speed, uy = vy / speed;
      segment(this.tangent, cx, cy, ux, uy, Math.min(.28 * speed, railDistance(cx,cy,ux,uy)));
    }
  }
}
