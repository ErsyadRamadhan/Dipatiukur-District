import { expect, it } from 'vitest';
import * as THREE from 'three';
import { BANDUNG_FRONTAGE_LINKS, queryBandungRoadSurface } from './BandungRoadNetwork';
import { fitFrontage, frontageJoints } from './frontageJoints';

it('joins both ends of the shared wall without closing a driveway', () => {
  const yaw = .25;
  const row = [{x:0,z:0,width:10,yaw:0},
    {x:5+5*Math.cos(yaw),z:-5*Math.sin(yaw),width:10,yaw},
    {x:-14,z:0,width:10,yaw:0}];
  const joints = frontageJoints(row);
  expect(joints.size).toBe(2);
  const walls = row.slice(0,2).map((front,index) => {
    const root = new THREE.Group();
    root.rotation.y = front.yaw;
    root.position.set(front.x,0,front.z);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(10,4,10));
    mesh.position.z = -5;
    root.add(mesh);
    const points = mesh.geometry.attributes.position;
    const ids = Array.from({length:points.count},(_,i)=>i)
      .filter(i => points.getX(i) === (index ? -5 : 5));
    fitFrontage(root,front,joints);
    return ids.map(i => mesh.localToWorld(new THREE.Vector3().fromBufferAttribute(points,i)));
  });
  for (const p of walls[0]) expect(walls[1].some(q => p.distanceTo(q)<1e-5)).toBe(true);
});

it('keeps curved street infill off the pavement and road', () => {
  expect(BANDUNG_FRONTAGE_LINKS.length).toBeGreaterThan(0);
  for (const b of BANDUNG_FRONTAGE_LINKS) {
    for (const x of [-b.width/2,0,b.width/2]) for (const z of [-b.depth/2,b.depth/2]) {
      const c = Math.cos(b.rotY), s = Math.sin(b.rotY);
      const hit = queryBandungRoadSurface(b.cx+x*c+z*s,b.cz-x*s+z*c);
      expect(hit.onRoad || hit.onSidewalk, b.id).toBe(false);
    }
  }
});
