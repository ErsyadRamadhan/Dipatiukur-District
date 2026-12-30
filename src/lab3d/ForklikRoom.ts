import * as THREE from 'three';
import layout from './forklikLayout.json';
import type { PoolStance } from '../components/lab/pool/playerStance';
import { create } from 'zustand';
import { PLAYER_EYE_HEIGHT, PLAYER_RADIUS } from './labLayout';
import { closestFloor, floorY, inForklik, landingAt, north, poolBase, shaft, west, type ForklikFloor } from './forklikFloors';
import { inCab, type ForklikLift } from './ForklikLift';
import { length, poolTables, width, type TableId, type Shot } from './forklikPool';

export const usePool = create<{
  table?: TableId;
  updateView?: (scene: THREE.Scene, camera: THREE.PerspectiveCamera, now: number,
    players?: ReadonlyMap<string, PoolStance>) => PoolStance | undefined;
}>(() => ({}));
const beds = layout.tables;
export const tableFrames = poolTables.map(({id}) => {
  const level = (2 + Math.floor((id-1)/beds.length)) as ForklikFloor;
  const {x,z,yaw,red} = beds[(id-1)%beds.length];
  const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0), yaw * Math.PI / 180);
  const center = new THREE.Vector3(west+x, floorY(level)+.847, north+z);
  const origin = new THREE.Vector3(-length / 2,0,-width / 2).applyQuaternion(rotation).add(center);
  const hx = yaw === 90 ? .855 : 1.48, hz = yaw === 90 ? 1.48 : .855;
  return {x,z,hx,hz,center,origin,rotation,red,level};
});

// Local axes follow world X/Z. Openings match the Blender partitions, including
// the separate WC door, the sink alcove and the hinged glass leaf.
const baseFrames = tableFrames.slice(0,beds.length);
const solid = [
  [0,shaft.front,1.96,4.04], [0,6.41,1.9,2.05], [8.63,14,1.9,2.05],
  [4.61,4.77,0,.47], [4.61,4.77,1.52,1.96], [3.60,4.66,1.44,1.51],
  [.21,1.18,.27,1.13], [4.78,13.97,0,.25], [9.28,12.42,.24,.92],
  [0,5.8,5.84,5.99], [5.765,5.835,5.93,7.16], [7.15,14,5.84,5.99], [13.44,14,10.2,11.56],
  ...baseFrames.map(({x,z,hx,hz}) => [x-hx,x+hx,z-hz,z+hz]),
  ...layout.seats.map(([x,z]) => [x-.86,x+1.44,z-.34,z+.34]),
  ...layout.pillars.map(([x,z]) => [x-.19,x+.19,z-.19,z+.19]),
];
const withDesk = [...solid,[10.35,11.11,1.96,4.94]];
const withBench = [...solid,[12.95,13.9,2.25,4.85],[13.1,13.46,5.06,5.44]];

export function upstairs(p: THREE.Vector3) {
  return inForklik(p.x,p.z) && (landingAt(p.y) ?? 1) > 1;
}

export function moveUpstairs(p: THREE.Vector3, dx:number, dz:number) {
  const level = landingAt(p.y);
  if (!level || level===1) return;
  const walls = level===2 ? withDesk : withBench;
  const r=PLAYER_RADIUS;
  let x=p.x-west, z=p.z-north;
  const free = (u:number,v:number) => !walls.some(([x0,x1,z0,z1]) =>
    u>x0-r && u<x1+r && v>z0-r && v<z1+r);
  const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.17));
  for (let i=0;i<steps;i++) {
    const nextX=THREE.MathUtils.clamp(x+dx/steps,.43,13.41);
    const nextZ=THREE.MathUtils.clamp(z+dz/steps,.48,13.23);
    if (free(nextX,z)) x=nextX;
    if (free(x,nextZ)) z=nextZ;
  }
  p.set(west+x,floorY(level)+PLAYER_EYE_HEIGHT,north+z);
}

export function forklikAction(p:THREE.Vector3) {
  if (!inForklik(p.x,p.z)) return;
  const x=p.x-west, z=p.z-north;
  if (inCab(p)) return {label:'Panel lift · 1–4',panel:true};
  const level = landingAt(p.y);
  if (!level) return;
  if (x >= shaft.front-.08 && x < 6.06 && Math.abs(z-shaft.center) < 1.16) {
    return {label:'Panggil lift · L'+level, call:level};
  }
  if (level===1 || z<6.05) return;
  let id: TableId | undefined, nearest = 1.32 ** 2;
  for (let i = (level-2)*beds.length; i < (level-1)*beds.length; i++) {
    const t = tableFrames[i];
    const dx = Math.max(0,Math.abs(x-t.x)-t.hx);
    const dz = Math.max(0,Math.abs(z-t.z)-t.hz);
    if (dx*dx+dz*dz < nearest) {
      nearest = dx*dx+dz*dz;
      id = poolTables[i].id;
    }
  }
  if (id) return {label:'Main biliar · Meja '+(1+(id-1)%beds.length), table:id};
}

// The room, tables and players all use the normal game scene.
// Stream just the billiard equipment when approaching Forklik.
const view = new THREE.Frustum();
const projection = new THREE.Matrix4();
const glass = new THREE.Box3();

// The club has two glazed sides. Keep the outdoor scene for even a sliver
// of either window (including wide-aspect and third-person camera views).
export function forklikBlocksStreet(camera: THREE.Camera, level: ForklikFloor, closedCab: boolean) {
  const eye = camera.position;
  if (closedCab) {
    return eye.x > west + shaft.back + .18 && eye.x < west + shaft.front - .22 &&
      Math.abs(eye.z - north - shaft.center) < .84;
  }
  if (level === 1 || !inForklik(eye.x, eye.z)) return false;
  const base = floorY(level);
  if (eye.y < base + .12 || eye.y > base + 3.85) return false;
  view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  // West side, from the solid lift shaft and WC to the south corner.
  glass.min.set(west - .1, base - .1, north + 3.92);
  glass.max.set(west + .25, base + 4.4, north + 13.7);
  if (view.intersectsBox(glass)) return false;
  glass.min.z = north + 13.32;
  glass.max.x = west + 14.2;
  return !view.intersectsBox(glass);
}

type Tables = ReturnType<typeof import('../components/lab/pool/room').liveTables>;
export class ForklikBalls {
  private tables?: Tables;
  private loading = false;
  private disposed = false;
  constructor(private scene: THREE.Scene) {}

  update(dt: number, p: THREE.Vector3, lift: ForklikLift, settled: (shot: Shot, elapsed: number) => void) {
    for (const t of poolTables) {
      if (!t.moving) continue;
      t.advance(dt, dt > .5);
      if (!t.moving && t.last) settled(t.last, t.elapsed);
    }
    const distance = Math.max(Math.abs(p.x - west - 7), Math.abs(p.z - north - 9.67));
    if (!this.tables && !this.loading && distance < 50 && typeof document !== 'undefined') {
      this.loading = true;
      void import('../components/lab/pool/room').then(({liveTables}) => {
        if (!this.disposed) {
          this.tables = liveTables(this.scene, baseFrames, new THREE.Vector3(west, poolBase, north));
          this.tables.update(false, 0, 2, lift, p);
        }
      }).catch(error => console.warn('Forklik', error));
    }
    // Street-level players can see the club through the glass, but not the
    // playing surfaces. The simulation above keeps ticking on every client.
    const level = closestFloor(p.y);
    this.tables?.update(distance < 48, dt, level, lift, p);
  }

  private readonly hidden: THREE.Object3D[] = [];

  // Only mask the render pass. Simulation, multiplayer, shadows and the
  // distance-culling state must not inherit an indoor camera's visibility.
  hideStreet(camera: THREE.Camera, p: THREE.Vector3, lift: ForklikLift, outside: readonly THREE.Object3D[]) {
    if (!this.tables || !inForklik(p.x, p.z)) return;
    const closedCab = inCab(p) && lift.door === 0;
    if (!closedCab && !this.tables.interiorReady) return;
    if (!forklikBlocksStreet(camera, closestFloor(p.y), closedCab)) return;
    for (const obj of outside) {
      if (!obj.visible) continue;
      this.hidden.push(obj);
      obj.visible = false;
    }
  }

  restoreStreet() {
    for (const obj of this.hidden) obj.visible = true;
    this.hidden.length = 0;
  }

  get playerPoses() {
    return this.tables?.playerPoses;
  }

  get panel() {
    return this.tables?.panel;
  }

  dispose() {
    this.disposed = true;
    this.tables?.dispose();
  }
}
