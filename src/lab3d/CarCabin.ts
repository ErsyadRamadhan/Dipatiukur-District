import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CarSpecMetrics } from './DrivableCarController';
import type { CarDamageState, CarDamageZone } from './CarDamageSystem';

type CabinImpact = { zone: CarDamageZone; localOffsetX: number; dentStrength: number };

// One reusable right-hand-drive cabin. Coordinates are relative to eye height.
export function createCarCabin() {
  const root = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  const parts: THREE.BufferGeometry[] = [];
  const dark = 0x181c23, trim = 0x343b45, silver = 0x969fa8, leather = 0x59483f;
  const color = new THREE.Color();
  function part(shape: THREE.BufferGeometry, hex: number, x: number, y: number, z: number,
    roll = 0, pitch = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.rotateZ(roll).rotateX(pitch).translate(x,y,z);
    const n = g.attributes.normal;
    const rgb = new Float32Array(n.count*3);
    color.setHex(hex);
    for (let i=0; i<n.count; i++) {
      const light = .72 + .26*n.getY(i) + .1*n.getZ(i) - .08*n.getX(i);
      rgb.set([color.r*light,color.g*light,color.b*light],3*i);
    }
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    parts.push(g);
  }
  function box(hex:number,x:number,y:number,z:number,w:number,h:number,d:number,
    radius=0,roll=0,pitch=0) {
    part(radius ? new RoundedBoxGeometry(w,h,d,1,radius) : new THREE.BoxGeometry(w,h,d),
      hex,x,y,z,roll,pitch);
  }
  function batch() {
    const mesh = new THREE.Mesh(mergeGeometries(parts),material);
    parts.length = 0;
    root.add(mesh);
    return mesh;
  }
  // Window openings, pillars and headliner.
  box(dark,0,-.95,.32,1.8,.1,3.3);
  box(trim,0,.245,.57,1.8,.09,2.45);
  box(dark,0,-.62,1.72,1.8,.75,.15);
  box(trim,0,.14,1.69,1.8,.16,.16);
  for (const s of [-1,1]) {
    box(dark,s*.849,-.62,.32,.11,.81,2.94);
    box(leather,s*.783,-.37,.38,.045,.14,2.62);
    box(silver,s*.755,-.349,-.26,.02,.025,.18);
    box(trim,s*.838,-.056,-.815,.088,.87,.105,0,0,.79);
    box(trim,s*.839,0,.36,.106,.6,.145);
    box(trim,s*.804,0,1.56,.19,.62,.32);
    box(trim,s*.835,.18,.55,.13,.11,2.34);
    for (const z of [.24,1.21]) {
      const x = s*.365;
      box(dark,x,-.69,z-.22,.565,.19,.56,.07);
      box(trim,x,-.429,z,.56,.67,.145,.065,0,.12);
      box(leather,x,-.42,z-.074,.382,.54,.045,.02,0,.12);
      box(dark,x,-.016,z+.038,.32,.224,.165,.055);
      for (const offset of [-.091,.091]) box(silver,x+offset,-.109,z+.03,.016,.14,.016);
    }
  }
  box(dark,0,-.52,-1.01,1.8,.47,.62,.067);
  box(silver,0,-.404,-.696,1.61,.014,.018);
  box(trim,0,-.66,-.32,.29,.31,1.01,.04);
  box(dark,0,-.35,-.668,.343,.206,.06,.022);
  box(0x254055,0,-.35,-.635,.303,.165,.01);
  for (let i=0; i<5; i++) box(0x74dce6,-.109+i*.024,-.35,-.627,.012,.03+.05*Math.sin(i*.7),.005);
  for (const x of [-.686,-.25,.68]) {
    box(dark,x,-.349,-.699,.164,.072,.038);
    for (let i=-1;i<=1;i++) box(silver,x,-.35+i*.018,-.678,.14,.004,.006);
  }
  box(dark,-.02,.129,-.621,.23,.068,.033,.012);
  box(0x728492,-.02,.129,-.603,.207,.049,.005);
  box(trim,.365,-.296,-.821,.445,.196,.304,.055);
  for (const x of [.275,.455]) {
    part(new THREE.CircleGeometry(.084,24),0x080c13,x,-.292,-.664);
    for (let i=0;i<=12;i++) {
      const a = (i-6)*.39;
      box(i>10 ? 0xff6653 : 0xb7efff,x+.068*Math.sin(a),-.292+.068*Math.cos(a),-.661,
        .005,.014,.003,0,-a);
    }
  }
  box(0xff6847,.455,-.292,-.657,.004,.104,.004,0,.65);
  const interior = batch();
  const points = interior.geometry.attributes.position;
  const original = points.array.slice();
  const wheelMount = new THREE.Quaternion();
  const needleMount = new THREE.Quaternion();
  const localRotation = new THREE.Quaternion();
  const wheelAngles = new THREE.Euler();
  const axisZ = new THREE.Vector3(0,0,1);
  const basis = new THREE.Matrix4();
  const right = new THREE.Vector3(), up = new THREE.Vector3(), forward = new THREE.Vector3();
  const point = new THREE.Vector3();
  const wheelHome = new THREE.Vector3(.365,-.368,-.466);
  const needleHome = new THREE.Vector3(.275,-.292,-.657);
  let previousDamage: CarDamageState | undefined;
  function syncInterior(damage?: CarDamageState, getImpacts?: () => readonly CabinImpact[]) {
    if (damage === previousDamage) return;
    previousDamage = damage;
    const zones = damage?.zoneDamage;
    const front = THREE.MathUtils.smoothstep(zones?.FRONT ?? 0, .12, .85);
    const rear = zones?.REAR ?? 0;
    let weightedFrontOffset = 0, frontWeight = 0;
    for (const impact of getImpacts?.() ?? []) {
      if (impact.zone !== 'FRONT') continue;
      weightedFrontOffset += impact.localOffsetX * impact.dentStrength;
      frontWeight += impact.dentStrength;
    }
    const bias = frontWeight > 0 ? THREE.MathUtils.clamp(weightedFrontOffset / frontWeight, -1, 1) : 0;

    function deform(x: number, y: number, z: number, out: THREE.Vector3) {
      const side = (x < 0 ? zones?.LEFT : zones?.RIGHT) ?? 0;
      const sideInset = Math.max(0, Math.abs(x) - .38) * side * .52;
      const dashboard = THREE.MathUtils.smoothstep(-z, .14, .68);
      const across = THREE.MathUtils.clamp(x / .9, -1, 1);
      const crush = front * dashboard;
      const dashPush = crush * (.255 + .115 * bias * across);
      const dashLift = crush * (.095 + .12 * bias * across);
      const trunk = Math.max(0, z - 1.25) * rear;
      return out.set(
        x - Math.sign(x) * sideInset - crush * bias * .045,
        y + dashLift - sideInset * .22,
        z + dashPush - trunk * .47,
      );
    }

    for (let i=0;i<points.count;i++) {
      deform(original[i*3],original[i*3+1],original[i*3+2],point);
      points.setXYZ(i,point.x,point.y,point.z);
    }
    points.needsUpdate = true;
    interior.geometry.computeBoundingSphere();

    // The steering column and gauge follow the same deformation as the dash.
    function updateMount(mesh: THREE.Mesh, home: THREE.Vector3, rotation: THREE.Quaternion) {
      const {x,y,z} = home;
      deform(x,y,z,mesh.position);
      deform(x+.05,y,z,right).sub(mesh.position).normalize();
      deform(x,y+.05,z,up).sub(mesh.position).normalize();
      forward.crossVectors(right,up).normalize();
      up.crossVectors(forward,right);
      rotation.setFromRotationMatrix(basis.makeBasis(right,up,forward));
    }
    updateMount(wheel,wheelHome,wheelMount);
    updateMount(needle,needleHome,needleMount);
  }
  part(new THREE.TorusGeometry(.176,.018,7,36),dark,0,0,0);
  box(silver,0,-.02,0,.337,.036,.022,.01);
  box(trim,0,-.106,0,.045,.144,.025);
  box(dark,0,-.02,.017,.162,.126,.065,.029);
  box(silver,0,-.012,.052,.041,.015,.004);
  const wheel = batch();
  wheel.position.copy(wheelHome);
  box(0xff6847,0,.029,0,.005,.064,.004);
  const needle = batch();
  needle.position.copy(needleHome);
  return {
    root,
    update(camera: THREE.Camera, car: THREE.Object3D, spec: CarSpecMetrics,
      pitch:number, roll:number, steer:number, speed:number, damage?:CarDamageState,
      length?:number, getImpacts?: () => readonly CabinImpact[]) {
      syncInterior(damage,getImpacts);
      root.visible = true;
      root.rotation.set(pitch,car.rotation.y,roll,'YXZ');
      root.position.set(0,spec.hoodEyeHeight,0).applyQuaternion(root.quaternion).add(car.position);
      root.scale.set(spec.halfWidth/.9,1,(length ?? spec.halfLength*2)/4.36);
      localRotation.setFromEuler(wheelAngles.set(-.245,0,steer*5.2));
      wheel.quaternion.copy(wheelMount).multiply(localRotation);
      const needleAngle = 2.34 - 4.68*Math.min(1,Math.abs(speed)/spec.boostTopSpeed);
      needle.quaternion.copy(needleMount).multiply(localRotation.setFromAxisAngle(axisZ,needleAngle));
      root.localToWorld(camera.position.set(.365,0,0));
    },
    dispose() {
      root.removeFromParent();
      for (const child of root.children) (child as THREE.Mesh).geometry.dispose();
      material.dispose();
    },
  };
}
