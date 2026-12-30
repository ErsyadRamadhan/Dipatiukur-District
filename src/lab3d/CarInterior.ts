import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';

interface Trim {
  lining: number;
  upholstery: number;
  insert: number;
  inlay: number;
  piping: number;
  mirrorWidth: number;
  mirrorHeight: number;
}

const xl7 = { lining: 0xaaa9a5, upholstery: 0x242322, insert: 0x393431, inlay: 0x705443,
  piping: 0xb5a495, mirrorWidth: .218, mirrorHeight: .122 };
const finishes: Record<OpenSourceCarVariant, Trim> = {
  SEDAN: { lining: 0x302f2f, upholstery: 0x202021, insert: 0x333234, inlay: 0x353437,
    piping: 0x8c8b8d, mirrorWidth: .191, mirrorHeight: .113 },
  HATCHBACK: { lining: 0x282b32, upholstery: 0x202329, insert: 0x353942, inlay: 0x3f4857,
    piping: 0x79c0f8, mirrorWidth: .218, mirrorHeight: .107 },
  SUV: { lining: 0x464548, upholstery: 0x292628, insert: 0x413b3a, inlay: 0x49362c,
    piping: 0xd1c7b9, mirrorWidth: .23, mirrorHeight: .133 },
  CALYA: { lining: 0xb8b6b2, upholstery: 0x373638, insert: 0x514e4e, inlay: 0x646367,
    piping: 0x9d9b97, mirrorWidth: .196, mirrorHeight: .119 },
  MPV: xl7,
  VAN: xl7,
};

// Soft, static street colors interpolated over the mirror, with no camera or render target.
function mirrorGlass(width: number, height: number, side: number) {
  const surface = new THREE.PlaneGeometry(width, height, 14, 8);
  const p = surface.attributes.position;
  const tint = new THREE.Color();
  const rgb = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  const falloff = (x: number, y: number) => Math.exp(-x*x - y*y);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / width * 2, v = p.getY(i) / height * 2;
    const x = side === 1 ? -u : u;
    const sky = THREE.MathUtils.smoothstep(v - Math.abs(x) * .52, -.18, .58);
    const trees = falloff((x + .54) * 2.6, (v - .42) * 1.9);
    const lane = falloff((x - .36 * v) * 7, (v + .85) * 2.9);
    const light = falloff((x - .42) * 7, (v + .22) * 6);
    tint.setRGB(.072 + .4*sky + .12*lane + .21*light,
      .091 + .43*sky + .13*lane + .07*light, .115 + .47*sky + .12*lane);
    const edge = Math.max(0, Math.abs(u) - .77);
    tint.multiplyScalar((1 - .76*trees) * (1 - .14*u*u - .1*v*v) * (side ? 1 : .66));
    rgb.setXYZ(i, tint.r, tint.g, tint.b);
    p.setY(i, p.getY(i) * (1 - edge*edge*3.6) + (side ? side*u*.004 : 0));
  }
  surface.setAttribute('color', rgb);
  return surface;
}

// All trim, seats and mirrors are one unlit batch, built only for the local driver.
export function buildCarInterior(variant: OpenSourceCarVariant, bodyHex: number) {
  const trim = finishes[variant], dark = 0x191a1e, rubber = 0x101114, metal = 0xb9bec3;
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const color = new THREE.Color();
  // Only rotation changes in free look. Omit faces turned away from the seat,
  // reserving some clearance for the dash and doors moving in a crash.
  const eye = new THREE.Vector3(.365,0,0);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const normal = new THREE.Vector3();
  function part(shape: THREE.BufferGeometry, hex: number, x: number, y: number, z: number,
    roll = 0, pitch = 0, yaw = 0) {
    shape.rotateZ(roll).rotateX(pitch).rotateY(yaw).translate(x, y, z);
    const { position: p, normal: n, color: glass } = shape.attributes;
    const mapped = new Int32Array(p.count).fill(-1);
    color.setHex(hex);
    function emit(i: number) {
      if (mapped[i] !== -1) {
        indices.push(mapped[i]);
        return;
      }
      mapped[i] = positions.length / 3;
      indices.push(mapped[i]);
      positions.push(p.getX(i),p.getY(i),p.getZ(i));
      if (glass) colors.push(glass.getX(i),glass.getY(i),glass.getZ(i));
      else {
        const light = (.78 + .27*n.getY(i) - .1*n.getX(i) - .09*n.getZ(i))
          * THREE.MathUtils.clamp(1 + .43*p.getY(i), .5, 1);
        colors.push(color.r*light,color.g*light,color.b*light);
      }
    }
    const index = shape.index;
    for (let i = 0; i < (index?.count ?? p.count); i += 3) {
      const ia = index ? index.getX(i) : i;
      const ib = index ? index.getX(i+1) : i+1;
      const ic = index ? index.getX(i+2) : i+2;
      a.fromBufferAttribute(p, ia);
      b.fromBufferAttribute(p, ib);
      c.fromBufferAttribute(p, ic);
      THREE.Triangle.getNormal(a, b, c, normal);
      if (normal.dot(eye) - normal.dot(a) < -.075) continue;
      emit(ia);
      emit(ib);
      emit(ic);
    }
  }
  function box(hex: number, x: number, y: number, z: number, w: number, h: number, d: number,
    radius = 0, roll = 0, pitch = 0, yaw = 0) {
    part(radius ? new RoundedBoxGeometry(w,h,d,1,radius) : new THREE.BoxGeometry(w,h,d),
      hex, x, y, z, roll, pitch, yaw);
  }
  function mirror(side: -1 | 0 | 1) {
    const yaw = side === 1 ? -.48 : side === -1 ? .67 : .22;
    const x = side ? side * 1.005 : -.016, y = side ? -.119 : .129, z = side ? -.74 : -.625;
    const w = side ? trim.mirrorWidth : .233, h = side ? trim.mirrorHeight : .067;
    if (side) {
      box(rubber,side*.89,-.203,z-.037,.152,.029,.048,0,side*.37);
      box(bodyHex,x,-.124,z-.016,w+.009,h+.003,.066,.027,0,0,yaw);
    } else {
      box(rubber,x,.174,z-.019,.028,.067,.028,0,0,-.45);
      box(dark,x,.092,z,.047,.012,.018);
    }
    box(rubber,x,y,z,w,h,.039,.017,0,0,yaw);
    part(mirrorGlass(w-.018,h-.015,side),0,x+Math.sin(yaw)*.020,y,z+Math.cos(yaw)*.020,0,0,yaw);
  }

  box(dark,0,-.95,.32,1.8,.1,3.3);
  box(trim.lining,0,.245,.57,1.8,.09,2.45);
  box(dark,0,-.65,1.72,1.8,.68,.15);
  box(trim.lining,0,.176,1.69,1.8,.11,.16);
  box(dark,0,-.31,-.842,1.60,.155,.238);
  box(dark,0,-.80,-.76,1.8,.27,.074);
  box(dark,0,-.77,-.24,.29,.31,.86,.04);
  box(trim.upholstery,0,-.584,.046,.225,.104,.36,.038);
  box(trim.inlay,0,-.611,-.398,.205,.023,.43);
  mirror(0);
  for (const s of [-1,1] as const) {
    // Door caps, pull handles, armrests and window switches.
    box(dark,s*.849,-.62,.387,.11,.81,2.606);
    box(rubber,s*.831,-.211,.395,.069,.014,2.55);
    for (const z of [-.16,.91]) {
      box(trim.insert,s*.788,-.394,z,.028,.228,.98);
      box(trim.inlay,s*.778,-.299,z,.022,.053,1.00);
      box(trim.piping,s*.764,-.327,z,.006,.004,.995);
      box(rubber,s*.765,-.381,z-.11,.029,.072,.209,.013);
      box(metal,s*.745,-.368,z-.11,.019,.021,.161,0,0,.08);
      box(trim.upholstery,s*.735,-.502,z+.071,.125,.083,.675,.033);
      box(rubber,s*.739,-.457,z-.115,.073,.012,.161);
      for (const dz of [-.15,-.096]) box(trim.inlay,s*.737,-.449,z+dz,.043,.009,.034);
    }
    box(trim.lining,s*.838,-.056,-.815,.088,.87,.105,0,0,.79);
    box(rubber,s*.834,-.053,-.867,.096,.87,.017,0,0,.79);
    box(trim.lining,s*.839,0,.36,.106,.6,.145);
    box(trim.lining,s*.804,0,1.56,.19,.62,.32);
    box(trim.lining,s*.835,.18,.55,.13,.11,2.34);
    box(rubber,s*.779,-.207,.36,.018,.59,.05);
    box(metal,s*.768,.043,.36,.022,.058,.064);
    mirror(s);

    const x = s*.365;
    for (const z of [.24,1.23]) {
      const front = z < .5;
      box(trim.upholstery,x,-.697,z-.22,.56,.18,.56,.064);
      box(trim.insert,x,-.607,z-.224,.377,.03,.446);
      box(0x9e2724,x-s*.287,-.594,z-.096,.041,.044,.069);
      // Keep the driver's own headrest out of the free-look camera.
      if (front && s === 1) continue;
      const backY = front ? -.416 : -.54;
      box(trim.upholstery,x,backY,z,.55,.604,.136,.065,0,.13);
      box(trim.insert,x,backY,z-.069,.365,.531,.052,.024,0,.13);
      for (const sign of [-1,1]) {
        box(trim.piping,x+sign*.185,backY,z-.096,.005,.507,.005,0,0,.13);
        box(metal,x+sign*.084,backY+.319,z+.035,.014,.101,.014);
      }
      for (let i=0;i<4;i++) {
        const dy = i*.093-.15;
        box(trim.upholstery,x,backY+dy,z-.096+dy*.13,.332,.004,.005,0,0,.13);
      }
      box(trim.upholstery,x,backY+.42,z+.039,.287,front ? .184 : .145,.14,.048);
      if (variant === 'HATCHBACK') box(trim.piping,x,backY+.189,z-.072,.127,.013,.006);
      if (variant === 'SEDAN') {
        [0x50a1d4,0x224197,0xcd3530].forEach((tone,i) =>
          box(tone,x+.076+i*.014,backY+.179,z-.073,.013,.033,.006,0,-.37,.13));
      }
    }
  }
  box(trim.upholstery,0,-.69,1.02,.28,.17,.55);
  box(trim.upholstery,0,-.54,1.24,.26,.59,.15,0,0,.13);
  box(trim.insert,0,-.53,1.149,.199,.335,.045,0,0,.13);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}
