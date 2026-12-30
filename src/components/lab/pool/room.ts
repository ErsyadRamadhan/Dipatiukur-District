import * as THREE from 'three';
import { pockets, poolTables, radius as R, width, type PoolTable } from '../../../lab3d/forklikPool';
import type { tableFrames } from '../../../lab3d/ForklikRoom';
import { multiplayerService } from '../../../multiplayer/multiplayerService';
import { floorY, poolBase, type ForklikFloor } from '../../../lab3d/forklikFloors';
import { inCab, type ForklikLift } from '../../../lab3d/ForklikLift';
import { loadDuBuilding } from '../../../lab3d/loadDuBuilding';
import { LiftView } from './LiftView';
import { tipLimit } from '../../../lab3d/forklikMotion';
import { useMultiplayerStore } from '../../../multiplayer/useMultiplayerStore';
import { disposeEquipment, makeRoomFinishes, makeTables } from './club';
import { followShot, makeBalls, makeCue, poseCue } from './equipment';
import { PoolStance } from './playerStance';

// Only the player taking the shot sends a cue pose. A late packet must never
// move a ball or revive the previous player's cue after contact.
function spectatorPose(t: PoolTable, now: number) {
  if (t.moving || t.over) return;
  const {remoteStates} = useMultiplayerStore.getState();
  for (const id in remoteStates) {
    const peer = remoteStates[id], q = peer.poolCue;
    if (!q || peer.poolSeat !== t.id || now - peer.sent_at > 6500 || q.revision !== (t.last?.revision ?? 0)) continue;
    if (multiplayerService.poolMatch(t.id).turn !== id) continue;
    if (![q.angle,q.pull,q.side,q.top,q.x,q.y].every(Number.isFinite) || q.pull < 0 || q.pull > .27 ||
        Math.hypot(q.side,q.top) > tipLimit + .000001) continue;
    if (t.foul && !t.canPlace(q.x,q.y)) continue;
    return peer;
  }
}

export function liveTables(scene: THREE.Scene, frames: typeof tableFrames, floor: THREE.Vector3) {
  const group = new THREE.Group();
  group.name = 'ForklikLiveTables';
  const {balls, shadows} = makeBalls(16 * frames.length);
  // The rack bounds change after every shot. Keep a fixed bound around all beds
  // and their return trays instead of testing individual instances every frame.
  const bounds = new THREE.Sphere();
  for (const frame of frames) bounds.union(new THREE.Sphere(frame.center, 1.85));
  balls.boundingSphere = bounds;
  shadows.boundingSphere = bounds.clone();
  group.add(makeTables(frames));
  const cues = frames.map(frame => {
    const local = new THREE.Group();
    local.position.copy(frame.origin);
    local.quaternion.copy(frame.rotation);
    const cue = makeCue();
    cue.pivot.visible = false;
    local.add(cue.pivot);
    group.add(local);
    return cue;
  });
  const stances = frames.map(() => new PoolStance());
  const playerPoses = new Map<string, PoolStance>();
  const finishes = makeRoomFinishes();
  finishes.position.copy(floor);
  group.add(balls, shadows, finishes);
  scene.add(group);
  const panel = new LiftView(scene);
  // Only one storey is visible through the slabs. Reuse the detailed room and
  // its GPU buffers at the current landing, with separate games per floor.
  let disposed = false, active: ForklikFloor = 2;
  const hall = new THREE.Group();
  hall.name = 'Forklik-L2';
  hall.position.copy(floor);
  hall.rotation.y = -Math.PI/2;
  scene.add(hall);
  const showFloor = () => {
    group.position.y = floorY(active) - poolBase;
    hall.position.y = floorY(active);
    hall.name = 'Forklik-L'+active;
    hall.traverse(node => {
      if (node.name.startsWith('Cashier_')) node.visible = active===2;
      if (node.name.startsWith('Upper_')) node.visible = active!==2;
    });
  };
  // disposeEquipment owns the attached geometries and materials.
  const track = () => {};
  void loadDuBuilding(hall,'Forklik-L2.glb',{
    disposed:()=>disposed, trackGeo:track, trackMat:track, trackTex:track,
  }).then(showFloor).catch(error=>console.warn('Forklik interior',error));
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const p = new THREE.Vector3();
  const matrix = new THREE.Matrix4(), q = new THREE.Quaternion();
  const printed = Array.from({length: 16}, (_, i) => new THREE.Quaternion().setFromEuler(
    new THREE.Euler(.12 * Math.sin(i), -Math.PI/2 + .49 * Math.sin(i * 13), .18 * Math.cos(i))));
  const poses = poolTables.map(() => ({x: NaN, y: NaN, angle: 0, pull: 0, top: 0, side: 0}));
  const last = poolTables.map(t => t.last);
  let dirty = true;
  return {
    panel, playerPoses,
    get interiorReady() { return hall.visible && hall.children.length > 0; },
    update(visible:boolean, dt:number, level:ForklikFloor, lift:ForklikLift, player:THREE.Vector3) {
      playerPoses.clear();
      const next = level===1 ? 2 : level;
      if (active!==next) {
        active=next;
        showFloor();
        dirty=true;
        for (const cue of cues) cue.pivot.visible=false;
      }
      panel.update(visible,level,lift,player);
      const sealed = inCab(player) && lift.door === 0;
      hall.visible = group.visible = visible && !sealed;
      const detail = level>1 && !sealed;
      balls.visible = shadows.visible = detail;
      if (!visible || !detail) {
        for (const cue of cues) cue.pivot.visible = false;
        dirty = true;
        return;
      }
      const now = Date.now();
      const k = 1 - Math.exp(-32 * dt);
      let changed = dirty;
      const first = (active-2)*frames.length;
      let moving = false;
      for (let i=0; i<frames.length; i++) {
        const table=poolTables[first+i];
        moving ||= table.moving;
        const cue = cues[i], pos = poses[i], frame = frames[i];
        const peer = spectatorPose(table, now);
        const pose = peer?.poolCue;
        const cueBall = table.balls[0];
        const x = table.foul && pose ? pose.x : cueBall.x;
        const y = table.foul && pose ? pose.y : cueBall.y;
        const refresh = dirty || table.moving || last[i] !== table.last || pos.x !== x || pos.y !== y;
        last[i] = table.last;
        pos.x = x; pos.y = y;
        if (pose) {
          const gain = cue.pivot.visible ? k : 1;
          pos.angle += Math.atan2(Math.sin(pose.angle-pos.angle), Math.cos(pose.angle-pos.angle)) * gain;
          pos.pull += (pose.pull-pos.pull) * gain;
          pos.top = pose.top;
          pos.side = pose.side;
          poseCue(cue, table, pos);
        }
        const shooter = table.moving && table.last ? useMultiplayerStore.getState().remoteStates[table.last.shooter] : undefined;
        const follow = shooter?.poolSeat === table.id && now - shooter.sent_at < 6500 ? followShot(cue, table) : 0;
        cue.pivot.visible = !!pose || follow > 0;
        const player = peer?.player_id ?? (follow ? shooter?.player_id : undefined);
        if (player) playerPoses.set(player, stances[i].sample(cue.pivot, cue.shaft, follow || 1, false));
        if (!refresh) continue;
        changed = true;
        for (let j = 0; j < 16; j++) {
          const b = table.balls[j], slot = i * 16 + j;
          const fall = b?.out ? (table.elapsed - b.droppedAt) / .18 : 0;
          if (!b || (!j && fall >= 1)) {
            balls.setMatrixAt(slot, zero);
            shadows.setMatrixAt(slot, zero);
            continue;
          }
          p.set(j ? b.x : x, R - .15 * fall * fall, j ? b.y : y);
          if (fall >= 1) {
            // Reuse the same sphere in the recessed ball return below the head rail.
            p.set(-.048,-.437+R,width/2 + (j-8)*.058);
          } else if (b.out && b.hole >= 0) {
            const mouth = pockets[b.hole], toward = 1 - (1 - fall) ** 3;
            p.x += (mouth.x - p.x) * toward;
            p.z += (mouth.y - p.z) * toward;
          }
          p.applyQuaternion(frame.rotation).add(frame.origin);
          matrix.makeRotationFromQuaternion(q.copy(frame.rotation).multiply(b.orientation).multiply(printed[j]));
          balls.setMatrixAt(slot, matrix.setPosition(p));
          shadows.setMatrixAt(slot, b.out ? zero : matrix.makeTranslation(p.x+.003, frame.origin.y+.0006, p.z-.002));
        }
      }
      if (changed) balls.instanceMatrix.needsUpdate = shadows.instanceMatrix.needsUpdate = true;
      dirty = moving;
    },
    dispose() {
      disposed = true;
      panel.dispose();
      disposeEquipment(hall);
      disposeEquipment(group);
    }
  };
}
