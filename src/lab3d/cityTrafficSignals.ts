import * as THREE from 'three';
import { BANDUNG_ROAD_SEGMENTS, PASUPATI_TURN, type BandungNodeId } from './BandungRoadNetwork';
import { getCourtyardGroundY } from './labLayout';

const offsets: Partial<Record<BandungNodeId, number>> = {
  SIMPANG_DAGO: 0,
  SIMPANG_DU_SEL: 12,
  JUANDA_TU: 2,
};

export type TrafficLight = 'red' | 'redAmber' | 'amber' | 'green';

// Both approaches stay stopped for two seconds. Amber joins red in the last second.
export function signalAt(node: BandungNodeId, road: string, seconds: number): TrafficLight | undefined {
  const offset = offsets[node];
  if (offset === undefined) return undefined;
  const main = road.startsWith('ir-h-juanda');
  const t = (seconds + offset + (main ? 0 : 23)) % 46;
  return t < 18 ? 'green' : t < 21 ? 'amber' : t < 45 ? 'red' : 'redAmber';
}

export function signalSetback(length: number, node: BandungNodeId, road?: string) {
  // The BCA stop bar precedes a long sweeping turn into Dipati Ukur.
  if (node === 'SIMPANG_DU_SEL' && road === 'ir-h-juanda') return PASUPATI_TURN.stopDistance;
  if (node === 'SIMPANG_DU_SEL' && road === 'dipati-ukur-south') return PASUPATI_TURN.duStopDistance;
  if (node === 'SIMPANG_DU_SEL' && road === 'ir-h-juanda-south-cap') return PASUPATI_TURN.southStart + 3.7;
  return Math.min(node === 'SIMPANG_DAGO' ? 14.65 : 10, length * 0.4);
}

export function buildCityTrafficSignals() {
  const group = new THREE.Group();
  group.name = 'CityTrafficSignals';
  const heads = BANDUNG_ROAD_SEGMENTS.flatMap(seg =>
    (seg.oneWay ? [1] : [1, -1]).map(sign => ({
      seg, sign, node: sign === 1 ? seg.toNodeId : seg.fromNodeId,
    })).filter(({ node }) => offsets[node] !== undefined)
  );
  const bca = heads.findIndex(({ seg, sign }) => seg === PASUPATI_TURN.segment && sign === 1);
  const du = heads.findIndex(({ seg, sign }) => seg === PASUPATI_TURN.du && sign === 1);
  const bcaSide = heads.length * 3, surapati = bcaSide + 3;
  const frame = new THREE.InstancedMesh(new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial({ color: 0x262931, roughness: 0.65 }), bcaSide + 3);
  const lenses = new THREE.InstancedMesh(new THREE.CircleGeometry(0.145, 12),
    new THREE.MeshBasicMaterial({ toneMapped: false }), surapati + 3);
  const lines = new THREE.InstancedMesh(new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial({ color: 0xe1ded4 }), heads.length);
  const dummy = new THREE.Object3D();
  heads.forEach(({ seg, sign, node }, i) => {
    const dx = sign * seg.dirX, dz = sign * seg.dirZ;
    const setback = signalSetback(seg.length, node, seg.roadId);
    const x = (sign === 1 ? seg.bx : seg.ax) - dx * setback;
    const z = (sign === 1 ? seg.bz : seg.az) - dz * setback;
    const mast = i === du ? 0 : seg.halfWidth + 0.32;
    const lamp = i === du ? 0 : seg.halfWidth * 0.53;
    const y = getCourtyardGroundY(x + dz * lamp, z - dx * lamp);
    dummy.rotation.y = Math.atan2(-dx, -dz);
    function put(mesh: THREE.InstancedMesh, index: number, lateral: number, height: number,
      front: number, w: number, h: number, d: number) {
      dummy.position.set(x + dz * lateral - dx * front, y + height, z - dx * lateral - dz * front);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    }
    const pole = i === bca ? -4.3 : -2;
    if (i === du) {
      // Slim upright head at the planted divider, just past the stop line.
      put(frame, i * 3, mast, 2.01, pole, .135, 4.16, .135);
      put(frame, i * 3 + 1, mast, .19, pole, .338, .38, .338);
      put(frame, i * 3 + 2, mast, 3.30, pole+.19, .474, 1.22, .34);
      for (let j = 0; j < 3; j++) put(lenses, i * 3 + j, mast, 3.68 - j * .38, pole+.368, 1, 1, 1);
    } else {
      put(frame, i * 3, mast, 2.85, pole, .16, 5.9, .16);
      put(frame, i * 3 + 1, (mast + lamp) / 2, 5.74, pole, mast - lamp + .1, .12, .14);
      if (i === bca) {
        // Both heads stand just beyond the far stripe, beside the LED garden.
        put(frame, i * 3 + 2, lamp, 5.76, pole, 1.29, .49, .34);
        put(frame, bcaSide, mast, 3.04, pole+.21, .47, 1.22, .34);
        for (let j = 0; j < 3; ++j) {
          put(lenses, i * 3 + j, lamp + (j - 1) * .38, 5.76, pole+.18, 1, 1, 1);
          put(lenses, bcaSide + j, mast, 3.42 - j * .38, pole+.39, 1, 1, 1);
        }
      } else {
        put(frame, i * 3 + 2, lamp, 5.12, pole, .48, 1.22, .34);
        for (let j = 0; j < 3; j++) put(lenses, i * 3 + j, lamp, 5.5 - j * .38, pole+.18, 1, 1, 1);
      }
    }
    // The divided DU crossing has two stop bars modelled with the refuge.
    put(lines, i, seg.halfWidth / 2, 0.018, 0, i === du ? 0 : seg.halfWidth - 0.5, 0.008, 0.28);
  });
  // The other upright head faces traffic running alongside the viaduct.
  // Keep it at pier level on the rounded refuge and share the DU phase.
  const { segment, signal } = PASUPATI_TURN;
  const ground = getCourtyardGroundY(signal.x, signal.z);
  dummy.rotation.y = Math.atan2(-segment.dirZ, segment.dirX);
  function refuge(mesh: THREE.InstancedMesh, id: number, height: number, front: number,
    w: number, h: number, d: number) {
    dummy.position.set(signal.x - segment.dirZ * front, ground + height, signal.z + segment.dirX * front);
    dummy.scale.set(w,h,d);
    dummy.updateMatrix();
    mesh.setMatrixAt(id,dummy.matrix);
  }
  refuge(frame,bcaSide+1,1.99,0,.153,4.04,.153);
  refuge(frame,bcaSide+2,3.31,.172,.48,1.25,.34);
  for (let j = 0; j < 3; j++) refuge(lenses,surapati+j,3.69-j*.38,.351,1,1,1);
  group.add(frame, lenses, lines);
  const lit = [0xff3023, 0xffb51b, 0x28ff89].map(color => new THREE.Color(color));
  const off = new THREE.Color(0x111419);
  const previous: (TrafficLight | undefined)[] = [];
  let lastSecond = -1;
  function update(seconds: number) {
    if (Math.floor(seconds) === lastSecond) return;
    lastSecond = Math.floor(seconds);
    heads.forEach(({ seg, node }, i) => {
      const phase = signalAt(node, seg.roadId, seconds);
      if (phase === previous[i]) return;
      previous[i] = phase;
      const active = phase === 'green' ? 2 : phase === 'amber' ? 1 : 0;
      for (let j = 0; j < 3; j++) {
        const on = j === active || (phase === 'redAmber' && j === 1);
        lenses.setColorAt(i * 3 + j, on ? lit[j] : off);
        if (i === bca) lenses.setColorAt(bcaSide + j, on ? lit[j] : off);
        if (i === du) lenses.setColorAt(surapati + j, on ? lit[j] : off);
      }
      lenses.instanceColor!.needsUpdate = true;
    });
  }
  update(0);
  return { group, update, dispose() {
    for (const mesh of [frame, lenses, lines]) {
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  } };
}
