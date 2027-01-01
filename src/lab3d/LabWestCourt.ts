import * as THREE from 'three';
import { GLASS_DOOR_BOUNDS, LAB_FLOOR_Y, LAB_VERANDA_BOUNDS } from './labLayout';
import { BLUE_RETURN, HIMA, RADIO_TREE } from './labWestPlan';
import { courtyardGlass, indigoPlaster, mosaic, studentNotices, westTexture } from './labWestPaint';

interface CourtKit {
  trackGeo: <T extends THREE.BufferGeometry>(geo: T) => T;
  trackMat: <T extends THREE.Material>(mat: T) => T;
  trackTex: <T extends THREE.Texture | null>(tex: T) => T;
  addBox: (parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number,
    mat: THREE.Material, castShadow?: boolean, receiveShadow?: boolean) => THREE.Mesh;
  random: () => number;
  hex: THREE.Material;
  frame: THREE.Material;
  chrome: THREE.Material;
  concrete: THREE.Material;
  roof: THREE.Material;
  timber: THREE.Material;
  white: THREE.Material;
}

type Point = [number, number, number];

export function buildLabWestCourt(kit: CourtKit) {
  const { trackMat, trackGeo, trackTex, addBox: box, frame, chrome, concrete, random } = kit;
  const group = new THREE.Group();
  group.name = 'Lab609WestCourt';
  const veranda = new THREE.Group();
  veranda.name = 'HardwareCorner';
  veranda.position.y = LAB_FLOOR_Y;
  group.add(veranda);

  const color = (base: number, glow = 0) => trackMat(new THREE.MeshStandardMaterial({
    color: base, roughness: .82, emissive: base, emissiveIntensity: glow,
  }));
  function surface(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, ...pos: Point) {
    const part = new THREE.Mesh(trackGeo(geo), mat);
    part.position.set(...pos);
    part.receiveShadow = true;
    parent.add(part);
    return part;
  }
  function pipe(parent: THREE.Object3D, start: Point, end: Point, radius: number, mat: THREE.Material) {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
    const d = b.clone().sub(a);
    const mid = a.lerp(b, .5);
    const part = surface(parent, new THREE.CylinderGeometry(radius, radius, d.length(), 8), mat, mid.x, mid.y, mid.z);
    part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  }
  function cable(parent: THREE.Object3D, points: Point[], rad: number, mat: THREE.Material) {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    surface(parent, new THREE.TubeGeometry(path, points.length * 3, rad, 6, false), mat, 0, 0, 0);
  }
  const frostBand = color(0x95afaf);
  const blue = color(0x224e98, .23);
  const ivory = color(0xf4ead7, .22);
  const charcoal = color(0x232428);
  const conduit = color(0xc6ac82, .07);
  const scuffed = trackTex(westTexture(768, 512, c => indigoPlaster(c, random)));
  const bluePaint = trackMat(new THREE.MeshStandardMaterial({
    map: scuffed, color: scuffed ? 0xffffff : 0x144797, roughness: .88,
    emissiveMap: scuffed, emissive: scuffed ? 0xffffff : 0x144797, emissiveIntensity: .29,
  }));

  // The return is angled in plan. The soffit falls towards the blue column
  // while the adjacent sliding window and operable door stay square to the lab.
  const { postX, postZ, jambX, jambZ } = BLUE_RETURN;
  const wall = new THREE.Group();
  const length = Math.hypot(jambX - postX, postZ - jambZ);
  wall.position.set(postX, 0, postZ);
  wall.rotation.y = Math.atan2(postZ - jambZ, jambX - postX);
  veranda.add(wall);
  box(wall, length, 3.01, .12, length / 2, 1.505, -.06, blue, true, true);
  surface(wall, new THREE.PlaneGeometry(length, 2.94), bluePaint, length / 2, 1.54, .003);
  box(wall, length, .07, .045, length / 2, .106, .017, charcoal);
  box(veranda, .17, 3.01, 1.85, postX, 1.505, postZ - .925, blue);
  box(veranda, .25, 2.95, .13, jambX + .095, 1.475, jambZ - .033, ivory);
  box(veranda, .19, 2.78, .95, postX, 1.39, postZ + .45, blue);
  box(veranda, .31, 2.76, .305, -6.8, 1.387, 10.25, blue, true);
  const postWear = new THREE.PlaneGeometry(.306, 2.33);
  postWear.getAttribute('uv').array.set([.019, .96, .102, .96, .019, .03, .102, .03]);
  surface(veranda, postWear, bluePaint, -6.643, 1.484, 10.25).rotation.y = Math.PI / 2;
  box(veranda, .675, .52, 2.81, -7.21, .26, 9.113, concrete, true, true);

  const soffit = box(veranda, 3.37, .59, 3.09, -6.1, 3.02, 9.113, ivory, true, true);
  soffit.rotation.z = .155;
  box(veranda, 3.21, .08, .25, -6.09, 2.704, 10.598, kit.white).rotation.z = .155;
  pipe(veranda, [-7.79, 2.612, 10.79], [10.34, 2.612, 10.79], .072, charcoal);
  for (let x = -7.51; x < 10.3; x += 1.32) {
    pipe(veranda, [x, 2.612, 10.738], [x, 2.612, 10.847], .079, kit.timber);
  }
  const run: Point[] = [[0, 2.38, .046], [.42, 2.304, .057], [1.68, 2.45, .048], [length, 2.83, .054]];
  cable(wall, run, .024, conduit);
  cable(wall, run.map(([x, y, z]) => [x, y - .043, z]), .009, charcoal);
  for (const [x, y, z] of run.slice(0, 3)) box(wall, .025, .09, .09, x, y, z, chrome);
  cable(veranda, [[postX, 2.375, postZ], [-7.43, 2.364, 9.76], [-7.33, 2.411, 10.23], [-6.82, 2.46, 10.295]], .018, conduit);

  const tiles = trackTex(westTexture(512, 512, c => mosaic(c, random)));
  if (tiles) tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
  const tileMat = trackMat(new THREE.MeshStandardMaterial({
    map: tiles, color: 0xeae9e4, roughness: .49, emissive: 0x171717,
  }));
  function tiledFloor(parent: THREE.Object3D, x: number, y: number, z: number, width: number, depth: number) {
    const geo = new THREE.PlaneGeometry(width, depth);
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width / 2.4, uv.getY(i) * depth / 2.4);
    surface(parent, geo, tileMat, x, y, z).rotation.x = -Math.PI / 2;
  }
  tiledFloor(veranda, 1.3, .073, 9.1, LAB_VERANDA_BOUNDS.maxX - LAB_VERANDA_BOUNDS.minX, 2.99);
  tiledFloor(veranda, -7.21, .524, 9.113, .686, 2.825);

  const frost = trackMat(new THREE.MeshStandardMaterial({
    color: 0xc1dcdb, roughness: .28, metalness: .08, emissive: 0x132322,
  }));
  const wx = GLASS_DOOR_BOUNDS.x + GLASS_DOOR_BOUNDS.halfWidth;
  const windowWidth = 2.89;
  const windowX = wx + windowWidth / 2;
  box(veranda, windowWidth, 1.88, .115, windowX, 1.664, 7.674, frame, false, true);
  box(veranda, windowWidth - .066, 1.793, .048, windowX, 1.664, 7.718, frost);
  box(veranda, windowWidth, .054, .064, windowX, 2.18, 7.732, frame);
  for (let i = 0; i <= 3; i++) {
    box(veranda, .052, 1.872, .05, wx + i * windowWidth / 3, 1.664, 7.742, frame);
  }
  for (const h of [1.411, 1.537]) box(veranda, windowWidth, .016, .006, windowX, h, 7.747, frostBand);
  box(veranda, .06, 2.585, .345, wx, 1.29, 7.57, frame);
  box(veranda, .06, 2.585, .345, wx - GLASS_DOOR_BOUNDS.halfWidth * 2, 1.29, 7.57, frame);
  box(veranda, 1.262, .059, .345, GLASS_DOOR_BOUNDS.x, 2.563, 7.57, frame);

  // The red and cream rooms flank the existing walk-through passage.
  // Local X increases to the right when viewed from the lab steps.
  const facade = new THREE.Group();
  facade.name = 'HimaGlassFront';
  facade.position.set(HIMA.front, 0, HIMA.passage);
  facade.rotation.y = Math.PI / 2;
  group.add(facade);
  const depth = HIMA.front - HIMA.back;
  const frontage = HIMA.maxZ - HIMA.minZ;
  const bay = frontage / 3;
  const vermilion = color(0xe43637, .18);
  const tint = trackTex(westTexture(256, 512, c => courtyardGlass(c, random)));
  const glass = trackMat(new THREE.MeshStandardMaterial({
    map: tint, color: tint ? 0x9c9999 : 0x414b54, metalness: .13, roughness: .21,
    emissiveMap: tint, emissive: tint ? 0x999999 : 0x252931,
  }));
  const umber = color(0x433833);
  const cream = color(0xf2e8d5, .14);
  const stepDepth = HIMA.step - HIMA.back;
  box(facade, frontage + .12, HIMA.floor, stepDepth, 0, HIMA.floor / 2, HIMA.step - HIMA.front - stepDepth / 2, charcoal, false, true);
  tiledFloor(facade, 0, HIMA.floor + .004, HIMA.step - HIMA.front - stepDepth / 2, frontage + .12, stepDepth);
  box(facade, frontage, .33, depth, 0, 2.976, -depth / 2, cream, true, true);
  for (const side of [-1, 1]) {
    const width = frontage / 2 - HIMA.halfDoor;
    box(facade, width, 2.8, depth, side * (HIMA.halfDoor + width / 2), 1.45, -depth / 2, cream, true, true);
    box(facade, width, .093, .057, side * (HIMA.halfDoor + width / 2), .209, .005, charcoal);
  }
  const split = -bay / 2;
  box(facade, bay, 2.84, .056, -bay, 1.63, .017, cream, false, true);
  // Leave the centre clear for the moving leaf and its 1.24 m passage.
  for (const [start, end] of [[split, -HIMA.halfDoor], [HIMA.halfDoor, frontage / 2]]) {
    box(facade, end - start, 2.87, .056, (start + end) / 2, 1.624, .017, vermilion, false, true);
  }
  box(facade, HIMA.halfDoor * 2, .68, .14, 0, 2.733, -.024, vermilion, false, true);
  const leaf = new THREE.Group();
  leaf.name = 'LorongHimaGlassSlider';
  facade.add(leaf);
  const notices = trackTex(westTexture(256, 384, c => studentNotices(c, random)));
  const flyer = trackMat(new THREE.MeshStandardMaterial({ map: notices, color: notices ? 0xffffff : 0xfde18d, roughness: .93 }));
  const latch = color(0xb8b198, .16);
  for (const side of [-1, 0, 1]) {
    const x = side * bay;
    const centre = side === 0;
    const dx = centre ? 0 : x - .235;
    const width = centre ? 2 * HIMA.halfDoor : .905;
    const panel = centre ? leaf : facade;
    const z = centre ? .139 : .082;
    box(facade, width + .12, .287, .072, dx, 2.548, .075, frame);
    box(facade, width - .022, .171, .02, dx, 2.553, .116, glass);
    for (const sign of [-1, 1]) {
      box(facade, .062, 2.335, .084, dx + sign * (width / 2 + .03), 1.333, .078, frame);
      box(panel, .047, 2.226, .068, dx + sign * (width / 2 - .026), 1.286, z, charcoal);
    }
    box(panel, width, .066, .067, dx, .201, z, charcoal);
    box(panel, width, .066, .067, dx, 2.368, z, charcoal);
    box(panel, width - .076, 2.104, .026, dx, 1.283, z, glass);
    box(panel, .043, .179, .032, dx + width / 2 - .072, 1.11, z + .032, latch);
    box(panel, .147, .019, .04, dx + width / 2 - .122, 1.12, z + .068, chrome);
    if (!centre) {
      box(facade, .51, 1.532, .102, x + .51, 1.928, .066, frame);
      for (const h of [1.575, 2.28]) box(facade, .424, .654, .028, x + .514, h, .115, glass);
      box(facade, .082, 1.4, .054, x + .46, .89, .051, side < 0 ? cream : vermilion);
    }
  }
  surface(facade, new THREE.PlaneGeometry(.387, .588), flyer, -bay + .51, 1.565, .131);
  for (const [x, y, angle, scale] of [[1.043, 1.54, -.09, .31], [.96, 1.806, .16, .182], [1.221, 1.789, -.17, .162]]) {
    surface(facade, new THREE.PlaneGeometry(scale, scale * 1.3), flyer, x, y, .057 + .008 * scale).rotation.z = angle;
  }

  // Broad tiled eaves end at the corner with the lab, well clear of the steps.
  const roofW = frontage + 1.56;
  const pitch = .36;
  const roofPanel = box(facade, roofW, .132, 4.02, 0, 3.84, -.986, kit.roof, true, true);
  roofPanel.rotation.x = pitch;
  box(facade, roofW, .065, 3.97, 0, 3.748, -.986, ivory, false, true).rotation.x = pitch;
  box(facade, frontage, .84, .13, 0, 3.15, -.023, cream, true, true);
  box(facade, roofW, .147, .127, 0, 3.095, .925, charcoal, true, true);
  box(facade, roofW, .088, .099, 0, 3.19, .916, umber);
  for (let i = -5; i <= 5; i++) {
    const x = i * .692;
    box(facade, .072, .091, 1.084, x, 3.186, .4, umber).rotation.x = pitch;
    box(facade, .03, .139, .147, x, 3.082, .941, frame);
  }
  for (const x of [-roofW / 2, roofW / 2]) {
    box(facade, .128, .218, 4.082, x, 3.802, -.986, umber, true, true).rotation.x = pitch;
  }
  for (let i = 0; i < 11; i++) {
    const d = .22 + .34 * i;
    box(facade, roofW, .035, .062, 0, 3.201 + d * Math.sin(pitch), .918 - d * Math.cos(pitch), kit.timber).rotation.x = pitch;
  }
  cable(facade, [[2.89, 3.107, .88], [2.807, 2.857, .903], [2.93, 2.715, .859], [3.06, 3.126, .883]], .011, charcoal);

  // Wash bucket, handle, broom and loose paving blocks beside the end post.
  const enamel = color(0x30949d, .11);
  const bx = -8.16, bz = 10.08;
  surface(group, new THREE.CylinderGeometry(.158, .114, .272, 16), enamel, bx, .146, bz);
  surface(group, new THREE.CylinderGeometry(.146, .142, .01, 16), charcoal, bx, .282, bz);
  surface(group, new THREE.TorusGeometry(.155, .011, 6, 20), enamel, bx, .278, bz).rotation.x = Math.PI / 2;
  cable(group, [[bx, .256, bz - .15], [bx + .148, .193, bz], [bx, .256, bz + .15]], .007, chrome);
  pipe(group, [bx, .203, bz], [bx - .516, 1.316, bz - .36], .016, conduit);
  for (let i = 0; i < 11; i++) {
    const stone = surface(group, new THREE.CylinderGeometry(.124, .127, .071, 6),
      i % 3 === 1 ? concrete : kit.timber, -7.88 - random() * .95, .043, 10.57 + random() * .443);
    stone.rotation.set(.06 * i, random(), .077);
  }

  // Tree seat and the shaded apron in front of the broadcast studio.
  const { x: tx, z: tz } = RADIO_TREE;
  for (const side of [-1, 1]) {
    box(group, 1.75, .086, .315, tx, .456, tz + side * .37, kit.timber, true, true);
    for (const dx of [-.65, .65]) box(group, .134, .427, .251, tx + dx, .211, tz + side * .37, concrete, true, true);
  }
  const area = surface(group, new THREE.PlaneGeometry(11.78, 12.86), kit.hex, -7.097, .009, 17.023);
  area.rotation.x = -Math.PI / 2;
  // Offset a few mat joints at the exposed corner near the bucket.
  const stones = surface(group, new THREE.PlaneGeometry(1.674, 2.934), kit.hex, -8.578, .061, 9.141);
  stones.rotation.x = -Math.PI / 2;
  const uv = stones.geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .142, uv.getY(i) * .228);
  box(group, 2.3, .138, 8.84, -11.854, 3.054, 19.86, kit.white, true, true);
  box(group, .064, .097, 8.89, -10.726, 3.076, 19.86, frame);
  for (const z of [15.58, 19.27, 24.14]) {
    box(group, .11, 2.994, .11, -10.821, 1.49, z, kit.white, true, true);
    pipe(group, [-10.821, 2.434, z], [-11.521, 2.968, z], .033, frame);
  }
  box(group, .42, .543, .848, -12.718, 2.569, 20.32, ivory, true, true);
  for (let i = 0; i < 8; i++) box(group, .029, .017, .71, -12.499, 2.385 + .052 * i, 20.32, frame);

  // Do not block the path to the print kiosk or the covered HIMA passage.
  function updateDoor(dt: number, x: number, z: number) {
    const near = Math.abs(x - HIMA.front) < 2.42 && Math.abs(z - HIMA.passage) < 1.19;
    const target = near ? 1.264 : 0;
    if (leaf.position.x === target) return;
    leaf.position.x += THREE.MathUtils.clamp(target - leaf.position.x, -dt * 2.4, dt * 6.3);
    leaf.updateMatrixWorld();
  }
  return { group, leaf, updateDoor };
}
