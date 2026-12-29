import * as THREE from 'three';
import { create } from 'zustand';
import { COURTYARD_UPPER_Y, DIPATI_UKUR_SHIFT_X, PLAYER_EYE_HEIGHT, PLAYER_RADIUS } from './labLayout';
import { colors, length, poolTables, radius, width, type TableId, type Shot } from './forklikPool';

export const usePool = create<{ table?: TableId }>(() => ({}));
const west = -22.75 + DIPATI_UKUR_SHIFT_X;
const north = -85.1;
const floor = COURTYARD_UPPER_Y + .08 + 4.52;
const tableX = [4.8,10.65];
const tableZ = 9.12;

// Local axes follow world X/Z, measured from the front left of the Blender floor.
const solid = [
  [0,4.16,1.88,5.99], [0,1.92,0,1.86], [4.63,4.76,0,1.96],
  [6.39,13.98,0,2.03], [10.31,11.12,1.97,4.94],
  [0,5.8,5.84,5.99], [7.15,14,5.84,5.99], [13.44,14,10.2,11.56],
  ...tableX.flatMap(x => [
    [x-1.42,x+1.42,tableZ-.8,tableZ+.8],
    [x-1.27,x+1.07,12.49,13.08],
  ]),
];
for (const x of [1.95,7.15,11.95]) {
  for (const z of [2.9,6.8,10.7]) {
    if (x===7.15 && z===6.8) continue;
    solid.push([x-.19,x+.19,z-.19,z+.19]);
  }
}

export function upstairs(p: THREE.Vector3) {
  return p.x >= west && p.x <= west+14 && p.z >= north && p.z <= north+13.6 &&
    Math.abs(p.y-floor-PLAYER_EYE_HEIGHT) < .32;
}

export function moveUpstairs(p: THREE.Vector3, dx:number, dz:number) {
  const r=PLAYER_RADIUS;
  let x=p.x-west, z=p.z-north;
  const free = (u:number,v:number) => !solid.some(([x0,x1,z0,z1]) =>
    u>x0-r && u<x1+r && v>z0-r && v<z1+r);
  const nextX=THREE.MathUtils.clamp(x+dx,.78,13.71);
  const nextZ=THREE.MathUtils.clamp(z+dz,.48,13.29);
  if (free(nextX,z)) x=nextX;
  if (free(x,nextZ)) z=nextZ;
  p.set(west+x,floor+PLAYER_EYE_HEIGHT,north+z);
}

export function forklikAction(p:THREE.Vector3) {
  if (!upstairs(p)) {
    if (p.y < floor && p.x > west-9.6 && p.x < west-5 && Math.abs(p.z+76.9)<4.65)
      return {label:'Naik ke Forklik · Biliar Lt. 2', destination:new THREE.Vector3(west+6.47,floor+PLAYER_EYE_HEIGHT,north+4.72)};
    return;
  }
  const x=p.x-west, z=p.z-north;
  if (x<6.05 && x>4.12 && z<5.8 && z>1.9)
    return {label:'Turun ke Jl. Dipati Ukur', destination:new THREE.Vector3(west-8.1,COURTYARD_UPPER_Y+.08+PLAYER_EYE_HEIGHT,-79.4)};
  if (z<6.05) return;
  for (const table of poolTables) {
    const dx=Math.max(0,Math.abs(x-tableX[table.id-1])-1.42);
    const dz=Math.max(0,Math.abs(z-tableZ)-.8);
    if (dx*dx+dz*dz < 1.32**2) return {label:'Main biliar · Meja '+table.id, table:table.id};
  }
}

// One draw call for both racks. The engine advances the same fixed-step simulation
// the overhead view reads, including while a player watches from beside a table.
export class ForklikBalls {
  private mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(radius,16,10),
    new THREE.MeshStandardMaterial({roughness:.29}),20);
  private matrix = new THREE.Matrix4();
  private last = poolTables.map(t=>t.last);
  private dirty = true;
  constructor(scene:THREE.Scene) {
    this.mesh.name='ForklikPoolBalls';
    this.mesh.position.set(west,floor+.847+radius,north);
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
    for (let i=0; i<20; i++) this.mesh.setColorAt(i,new THREE.Color(colors[i%10]));
    scene.add(this.mesh);
  }
  update(dt:number,p:THREE.Vector3, settled:(shot:Shot,elapsed:number)=>void) {
    this.mesh.visible=Math.abs(p.x-west)<36 && Math.abs(p.z-north)<36;
    for (const t of poolTables) {
      if (t.moving || t.last !== this.last[t.id-1]) this.dirty=true;
      this.last[t.id-1]=t.last;
      if (t.moving) {
        t.advance(dt);
        // Repeat the final layout for peers that missed the initial broadcast.
        if (!t.moving && t.last) settled(t.last, t.elapsed+1/240);
      }
    }
    if (!this.dirty || !this.mesh.visible) return;
    for (const t of poolTables) {
      t.balls.forEach((b,i)=>{
        if (b.out) this.matrix.makeScale(0,0,0);
        else this.matrix.makeTranslation(tableX[t.id-1]+b.x-length/2,0,tableZ+b.y-width/2);
        this.mesh.setMatrixAt(10*(t.id-1)+i,this.matrix);
      });
    }
    this.mesh.instanceMatrix.needsUpdate=true;
    this.dirty=false;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
