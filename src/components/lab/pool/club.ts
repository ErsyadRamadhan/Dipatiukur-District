import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { length as L, width as W, pockets, pocketRadius } from '../../../lab3d/forklikPool';
import { carpet, contactShade, felt, mural, plate, steelFinish } from './finishes';

const halfPi = Math.PI / 2;
const floorY = -.847;
const matte = (color: number) => new THREE.MeshPhongMaterial({color, specular: 0x060606});
const unlit = (map: THREE.Texture) => new THREE.MeshBasicMaterial({map});

// Batch static pieces once per finish. The tables share geometry and maps.
export function batch(root: THREE.Group) {
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  root.updateMatrixWorld();
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry;
    geo.applyMatrix4(obj.matrixWorld);
    if (!groups.has(obj.material)) groups.set(obj.material, []);
    groups.get(obj.material)!.push(geo);
    obj.geometry.dispose();
  });
  root.clear();
  for (const [material, parts] of groups) {
    root.add(new THREE.Mesh(mergeGeometries(parts), material));
    for (const part of parts) part.dispose();
  }
}

function box(group: THREE.Group, mat: THREE.Material, w: number, h: number, d: number,
             x: number, y: number, z: number, bevel = 0) {
  const geo = bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  group.add(m);
  return m;
}

function panel(group: THREE.Group, mat: THREE.Material, w: number, h: number,
               x: number, y: number, z: number, flat = false) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  if (flat) m.rotation.x = -halfPi;
  m.position.set(x, y, z);
  group.add(m);
  return m;
}

function local(parent: THREE.Group, x: number, z: number, angle: number) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = angle;
  parent.add(g);
  return g;
}

function buildTable(root: THREE.Group, graphite: THREE.Material, chrome: THREE.Material) {
  const top = new THREE.Shape();
  const margin = .082;
  top.moveTo(-margin, margin);
  top.lineTo(L + margin, margin);
  top.lineTo(L + margin, -W - margin);
  top.lineTo(-margin, -W - margin);
  top.closePath();
  const dark = matte(0x080b10);
  const rubber = new THREE.MeshBasicMaterial({color: 0x1761aa, name:'Cushions'});
  const cloth = unlit(felt(false));
  cloth.name = 'Cloth';
  const ivory = matte(0xffebba);
  const r = pocketRadius;
  for (const {x, y: z} of pockets) {
    const hole = new THREE.Path();
    hole.absarc(x, -z, r, 0, 2 * Math.PI);
    top.holes.push(hole);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(r, .052, .2, 32, 1, true), dark);
    well.position.set(x, -.1, z);
    dark.side = THREE.DoubleSide;
    root.add(well);
    const corner = x !== L / 2;
    const angle = z === 0 ? (x === L ? -halfPi : 0) : (x === 0 ? halfPi : Math.PI);
    const arc = corner ? 3 * halfPi : Math.PI;
    // Keep the inside lip aligned to the simulated pocket, with a rubber
    // sleeve between the polished metal and the ball. Leave the jaw open.
    const lip = r + .011;
    const liner = new THREE.Shape();
    liner.absarc(0, 0, r, arc, 0, true);
    liner.absarc(0, 0, lip + .004, 0, arc, false);
    liner.closePath();
    const sleeve = new THREE.Mesh(new THREE.ExtrudeGeometry(liner,
      {depth: .056, bevelEnabled: false, curveSegments: 16}), dark);
    sleeve.rotation.x = -halfPi;
    sleeve.position.y = -.009;
    const cap = new THREE.Shape();
    cap.moveTo(lip, 0);
    cap.lineTo(.092, 0);
    cap.lineTo(.092, .151);
    if (corner) {
      cap.lineTo(-.07, .151);
      cap.quadraticCurveTo(-.151, .151, -.151, .07);
      cap.lineTo(-.151, -.092);
      cap.lineTo(0, -.092);
      cap.lineTo(0, -lip);
    } else {
      cap.lineTo(-.092, .151);
      cap.lineTo(-.092, 0);
      cap.lineTo(-lip, 0);
    }
    cap.absarc(0, 0, lip, arc, 0, true);
    const trim = new THREE.Mesh(new THREE.ExtrudeGeometry(cap,
      {depth: .145, bevelThickness: .004, bevelSize: .004, bevelSegments: 2}), chrome);
    trim.rotation.x = -halfPi;
    trim.position.y = -.103;
    local(root, x, z, angle).add(trim, sleeve);
  }
  const bed = new THREE.ShapeGeometry(top, 20);
  const pos = bed.getAttribute('position'), uv = bed.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + margin) / (L + 2 * margin), 1 + (pos.getY(i) - margin) / (W + 2 * margin));
  }
  bed.rotateX(-halfPi);
  root.add(new THREE.Mesh(bed, cloth));
  box(root, dark, L + .235, .172, W + .235, L / 2, -.189, W / 2, .024);

  function rail(side: THREE.Group, span: number) {
    const len = span - .182;
    box(side, graphite, len, .148, .109, span / 2, -.032, -.095, .007);
    box(side, chrome, len, .027, .024, span / 2, .031, -.143, .009);
    box(side, dark, len, .009, .004, span / 2, -.062, -.15);
    const nose = new THREE.Shape();
    nose.moveTo(.088, .051);
    nose.lineTo(.064, .004);
    nose.lineTo(span - .064, .004);
    nose.lineTo(span - .088, .051);
    nose.closePath();
    const bumper = new THREE.ExtrudeGeometry(nose,
      {depth: .039, bevelThickness: .003, bevelSize: .003, bevelSegments: 2});
    bumper.rotateX(-halfPi);
    bumper.translate(0, -.004, 0);
    side.add(new THREE.Mesh(bumper, rubber));
    for (let i = 1; i < 4; i++) {
      const marker = box(side, ivory, .012, .0015, .012, span * i / 4, .0425, -.091);
      marker.rotation.y = Math.PI / 4;
    }
  }
  for (let i = 0; i < 2; i++) {
    rail(local(root, i * L / 2, 0, 0), L / 2);
    rail(local(root, L - i * L / 2, W, Math.PI), L / 2);
  }
  rail(local(root, L, 0, -halfPi), W);
  rail(local(root, 0, W, halfPi), W);
  for (const z of [-.115, W + .115]) {
    box(root, graphite, L + .22, .165, .05, L / 2, -.197, z, .01);
    box(root, chrome, L + .2, .006, .054, L / 2, -.253, z);
  }
  for (const x of [-.115, L + .115]) {
    box(root, graphite, .054, .165, W + .23, x, -.197, W / 2, .01);
  }
  const label = new THREE.MeshBasicMaterial({
    map: plate('XINGJUE','World Champion   /   Pool Tables'), transparent:true, depthWrite:false,
  });
  const logo = new THREE.MeshBasicMaterial({
    map: plate('Forklik','B I L I A R'), transparent:true, depthWrite:false,
  });
  for (const end of [false,true]) {
    const side = local(root,L/2,end ? W : 0,end ? 0 : Math.PI);
    panel(side, label, .52, .13, 0, -.192, .144);
    // The side profile curves up toward the centre underneath the ball return.
    const skirt = new THREE.Shape();
    skirt.moveTo(-1.08,-.27); skirt.lineTo(1.08,-.27);
    skirt.lineTo(1.16,-.74); skirt.quadraticCurveTo(0,-.195,-1.16,-.74); skirt.closePath();
    const apron = new THREE.Mesh(new THREE.ExtrudeGeometry(skirt, {depth:.074,bevelEnabled:false}),graphite);
    apron.position.z = -.174;
    side.add(apron);
    const front = local(root, end ? L : 0, W/2, end ? halfPi : -halfPi);
    panel(front, logo, .185, .044, 0, .017, -.002).rotation.y = Math.PI;
    box(front, chrome, 1.08, .102, .017, 0, -.174, .147, .007);
    box(front, dark, 1.02, .074, .018, 0, -.174, .156, .006);
    box(front, graphite, .99, .202, .23, 0, -.371, -.11, .018);
    box(front, dark, .91, .137, .015, 0, -.368, .011);
    box(front, chrome, .93, .012, .08, 0, -.443, .016);
  }
  for (const sx of [-1,1]) for (const sz of [-1,1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.141,.122,.59,16),graphite);
    leg.position.set(L/2+sx*1.04, -.549,W/2+sz*.564);
    leg.rotation.set(-sz*.13,0,sx*.21);
    root.add(leg);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(.129,.137,.046,20),chrome);
    foot.position.set(L/2+sx*1.10, floorY+.029,W/2+sz*.603);
    root.add(foot);
  }
}

export function makeTables(frames: {origin: THREE.Vector3; rotation: THREE.Quaternion; red: boolean}[]) {
  const table = new THREE.Group();
  const graphite = new THREE.MeshPhongMaterial({
    color: 0x282d35, specular: 0x626777, shininess: 36, emissive: 0x171c24,
  });
  const chrome = new THREE.MeshMatcapMaterial({matcap:steelFinish()});
  const shadow = new THREE.MeshBasicMaterial({map: contactShade(), transparent: true, depthWrite: false});
  panel(table, shadow, 5.1, 3.65, L/2, floorY + .011, W/2, true);
  buildTable(table, graphite, chrome);
  batch(table);
  const result = new THREE.Group();
  const unit = new THREE.Vector3(1,1,1);
  function copies(mesh: THREE.Mesh, material: THREE.Material, red?: boolean) {
    const list = frames.filter(t => red === undefined || red === t.red);
    const instances = new THREE.InstancedMesh(mesh.geometry, material, list.length);
    list.forEach((t,i) => instances.setMatrixAt(i,new THREE.Matrix4().compose(t.origin,t.rotation,unit)));
    result.add(instances);
  }
  for (const mesh of table.children) {
    if (!(mesh instanceof THREE.Mesh)) continue;
    if (mesh.material.name === 'Cloth' || mesh.material.name === 'Cushions') {
      copies(mesh, mesh.material, false);
      copies(mesh, mesh.material.name === 'Cloth' ? unlit(felt(true))
        : new THREE.MeshBasicMaterial({color:0x891b37}), true);
    } else copies(mesh,mesh.material);
  }
  return result;
}

export function disposeEquipment(root: THREE.Group) {
  root.removeFromParent();
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
    geometries.add(obj.geometry);
    materials.add(obj.material);
  });
  for (const geo of geometries) geo.dispose();
  for (const material of materials) {
    if ('map' in material && material.map instanceof THREE.Texture) material.map.dispose();
    if (material instanceof THREE.MeshMatcapMaterial) material.matcap?.dispose();
    if (material instanceof THREE.ShaderMaterial) material.uniforms.decal?.value.dispose();
    material.dispose();
  }
  root.clear();
}


// Existing L2 architecture and windows are part of the world GLB. These are
// the close-up textiles and printed artwork on top of those same surfaces.
export function makeRoomFinishes() {
  const g = new THREE.Group();
  panel(g, unlit(carpet()), 13.97, 7.55, 7.046, .008, 9.76, true);
  panel(g, unlit(mural()), 2.27, 2.36, 8.30, 1.38, 5.982);
  return g;
}
