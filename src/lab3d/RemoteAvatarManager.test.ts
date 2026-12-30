import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getWorkstationSlot, PLAYER_EYE_HEIGHT } from './labLayout';
import {
  computeCharacterArmAlignTransform,
  createFirstPersonEmoteHands,
  filterSkinnedMeshToArmSide,
} from './FirstPersonEmoteHands';
import {
  BETUAH_SEATED_EYE_HEIGHT,
  buildAvatarArmMaskIndices,
  RemoteAvatarManager,
  computeAvatarFloorY,
  createSeatedTypingClip,
  pickAvatarVariant,
  sanitizeRpmClip,
} from './RemoteAvatarManager';
import type { GlobalPlayerRecord, PlayerStateBroadcastPayload } from '../multiplayer/types';
import { PoolStance } from '../components/lab/pool/playerStance';

function makePlayer(
  playerId: string,
  username: string,
  overrides: Partial<GlobalPlayerRecord> = {}
): GlobalPlayerRecord {
  return {
    player_id: playerId,
    username,
    avatar_color: '#38bdf8',
    pos_x: 0,
    pos_y: 1.66,
    pos_z: 4.5,
    rot_yaw: 0.25,
    rot_pitch: 0,
    animation_state: 'idle',
    seated_pc_id: null,
    connection_status: 'online',
    joined_at: new Date().toISOString(),
    last_seen: new Date().toISOString(),
    ...overrides,
  };
}

describe('RemoteAvatarManager realistic human avatars', () => {
  it('deterministically picks an avatar variant from playerId', () => {
    const idA = '11111111-1111-4111-8111-111111111111';
    const first = pickAvatarVariant(idA);
    expect(['male', 'female']).toContain(first);
    expect(pickAvatarVariant(idA)).toBe(first);

    const variants = new Set(
      [
        'player-01',
        'player-02',
        'player-03',
        'player-04',
        'player-05',
        'player-06',
        'player-07',
        'player-08',
      ].map((id) => pickAvatarVariant(id))
    );
    expect(variants.size).toBe(2);
  });

  it('sanitizes RPM animation clips by removing forward Z root motion and non-Hips position/scale tracks', () => {
    const rawClip = new THREE.AnimationClip('M_Walk_001', 1.0, [
      new THREE.VectorKeyframeTrack('RootNode.Hips.position', [0, 0.5, 1.0], [
        0.04, 0.98, 0.0,
        -0.04, 1.04, 1.6,
        0.0, 1.01, 3.21,
      ]),
      new THREE.VectorKeyframeTrack('Armature/Spine2.position', [0, 1.0], [
        0, 0.12, 0,
        0, 0.2, 0,
      ]),
      new THREE.VectorKeyframeTrack('Hips.scale', [0, 1.0], [1, 1, 1, 1, 1, 1]),
      new THREE.QuaternionKeyframeTrack('RootNode.LeftArm.quaternion', [0, 1.0], [
        0, 0, 0, 1,
        0.1, 0, 0, 0.995,
      ]),
    ]);

    const clean = sanitizeRpmClip(rawClip, 1.03);
    const trackNames = clean.tracks.map((t) => t.name);

    expect(trackNames).toContain('Hips.position');
    expect(trackNames).toContain('LeftArm.quaternion');
    expect(trackNames).not.toContain('Spine2.position');
    expect(trackNames).not.toContain('Hips.scale');

    const hipsTrack = clean.tracks.find((t) => t.name === 'Hips.position')!;
    const frameCount = hipsTrack.values.length / 3;
    let sumY = 0;
    for (let i = 0; i < frameCount; i += 1) {
      expect(hipsTrack.values[i * 3 + 2]).toBe(0);
      sumY += hipsTrack.values[i * 3 + 1];
    }
    expect(sumY / frameCount).toBeCloseTo(1.03, 4);
  });

  it('builds looping seated typing clips calibrated for male and female rigs including hand and finger tracks', () => {
    const maleClip = createSeatedTypingClip(1.02);
    const femaleClip = createSeatedTypingClip(1.037, 'female');

    for (const clip of [maleClip, femaleClip]) {
      expect(clip.duration).toBe(2.0);
      const trackNames = clip.tracks.map((t) => t.name);
      expect(trackNames).toContain('Hips.position');
      expect(trackNames).toContain('LeftUpLeg.quaternion');
      expect(trackNames).toContain('RightUpLeg.quaternion');
      expect(trackNames).toContain('LeftLeg.quaternion');
      expect(trackNames).toContain('RightLeg.quaternion');
      expect(trackNames).toContain('LeftArm.quaternion');
      expect(trackNames).toContain('RightForeArm.quaternion');
      expect(trackNames).toContain('LeftHand.quaternion');
      expect(trackNames).toContain('RightHand.quaternion');
      expect(trackNames).toContain('LeftHandIndex1.quaternion');
      expect(trackNames).toContain('RightHandMiddle2.quaternion');
      expect(trackNames).toContain('LeftHandThumb1.quaternion');
      expect(trackNames).toContain('RightHandThumb1.quaternion');
    }

    const maleHips = maleClip.tracks.find((t) => t.name === 'Hips.position')!;
    const femaleHips = femaleClip.tracks.find((t) => t.name === 'Hips.position')!;
    expect(maleHips.values[1]).not.toBeCloseTo(femaleHips.values[1], 2);

    const maleArm = maleClip.tracks.find((t) => t.name === 'LeftArm.quaternion')!;
    const femaleArm = femaleClip.tracks.find((t) => t.name === 'LeftArm.quaternion')!;
    expect(maleArm.values[0]).not.toBeCloseTo(femaleArm.values[0], 2);
  });

  it('spawns, seats on workstation stool, ignores self, and cleans up remote avatars', () => {
    const scene = new THREE.Scene();
    const manager = new RemoteAvatarManager(scene, { autoLoadAssets: false });
    const selfId = 'self-player-0';
    const walkerId = 'peer-walk-1';
    const seatedId = 'peer-seat-2';
    const slot = getWorkstationSlot('PC-03');

    manager.syncState(
      selfId,
      [
        makePlayer(selfId, 'LocalUser'),
        makePlayer(walkerId, 'Budi', { pos_x: -2.96, pos_z: 1.5, animation_state: 'walk' }),
        makePlayer(seatedId, 'Sari', { seated_pc_id: 'PC-03', animation_state: 'seated' }),
      ],
      {}
    );

    const group = scene.getObjectByName('remote-player-avatars') as THREE.Group;
    expect(group).toBeDefined();
    expect(group.getObjectByName(`remote-avatar-${selfId}`)).toBeUndefined();

    const walkerObj = group.getObjectByName(`remote-avatar-${walkerId}`) as THREE.Group;
    const seatedObj = group.getObjectByName(`remote-avatar-${seatedId}`) as THREE.Group;
    expect(walkerObj).toBeDefined();
    expect(seatedObj).toBeDefined();

    for (let i = 0; i < 60; i += 1) {
      manager.update(0.05);
    }

    expect(seatedObj.position.x).toBeCloseTo(slot.x - 0.12, 2);
    expect(seatedObj.position.z).toBeCloseTo(slot.z + 0.56, 2);

    manager.syncState(selfId, [makePlayer(walkerId, 'Budi')], {});
    expect(group.getObjectByName(`remote-avatar-${seatedId}`)).toBeUndefined();

    manager.dispose();
    expect(scene.getObjectByName('remote-player-avatars')).toBeUndefined();
  });

  it('hides seated occupant and near-camera peers when spectating a workstation and restores them on exit', () => {
    const scene = new THREE.Scene();
    const manager = new RemoteAvatarManager(scene, { autoLoadAssets: false });
    const selfId = 'spectator-0';
    const seatedId = 'operator-pc03';
    const nearId = 'passerby-near';
    const farId = 'peer-far';
    const slot = getWorkstationSlot('PC-03');
    const camPos = new THREE.Vector3(
      slot.operatorCamPos.x,
      slot.operatorCamPos.y,
      slot.operatorCamPos.z
    );

    manager.syncState(
      selfId,
      [
        makePlayer(seatedId, 'Operator', { seated_pc_id: 'PC-03', animation_state: 'seated' }),
        makePlayer(nearId, 'NearbyPeer', {
          pos_x: slot.operatorCamPos.x + 0.15,
          pos_z: slot.operatorCamPos.z + 0.15,
          animation_state: 'walk',
        }),
        makePlayer(farId, 'FarPeer', { pos_x: 2.96, pos_z: 4.5, animation_state: 'idle' }),
      ],
      {}
    );

    const group = scene.getObjectByName('remote-player-avatars') as THREE.Group;
    const seatedObj = group.getObjectByName(`remote-avatar-${seatedId}`) as THREE.Group;
    const nearObj = group.getObjectByName(`remote-avatar-${nearId}`) as THREE.Group;
    const farObj = group.getObjectByName(`remote-avatar-${farId}`) as THREE.Group;

    // While spectating PC-03, seated operator and passerby inside 0.75m radius are hidden
    for (let i = 0; i < 10; i += 1) {
      manager.update(0.05, camPos, 'PC-03');
    }
    expect(seatedObj.visible).toBe(false);
    expect(nearObj.visible).toBe(false);
    expect(farObj.visible).toBe(true);

    // Exiting Spectate Mode restores visibility for everyone
    manager.update(0.05, camPos, null);
    expect(seatedObj.visible).toBe(true);
    expect(nearObj.visible).toBe(true);
    expect(farObj.visible).toBe(true);

    manager.dispose();
  });

  it('places Betuah L2 seated avatars at exact L2 floor height (y = 3.34) and renders live broadcast peers even before DB snapshot catches up', () => {
    // 1. Exact floor height derivation across Lab, Betuah L1, Betuah L2 seated, and Dipati Ukur street
    expect(computeAvatarFloorY(3.34 + BETUAH_SEATED_EYE_HEIGHT, 'seated', null)).toBeCloseTo(3.34, 3);
    expect(computeAvatarFloorY(BETUAH_SEATED_EYE_HEIGHT, 'seated', null)).toBeCloseTo(0, 3);
    expect(computeAvatarFloorY(1.24, 'seated', null)).toBeCloseTo(0, 3);
    expect(computeAvatarFloorY(3.34 + PLAYER_EYE_HEIGHT, 'idle', null)).toBeCloseTo(3.34, 3);
    expect(computeAvatarFloorY(PLAYER_EYE_HEIGHT - 0.14, 'walk', null)).toBeCloseTo(-0.14, 3);

    // 2. Live Realtime peer seated on Betuah L2 spawns at y = 3.34 even if DB player list only has someone else
    const scene = new THREE.Scene();
    const manager = new RemoteAvatarManager(scene, { autoLoadAssets: false });
    const selfId = 'self-sync-0';
    const otherDbId = 'db-other-1';
    const livePeerId = 'live-betuah-l2-peer';

    manager.syncState(
      selfId,
      [makePlayer(otherDbId, 'DbOnlyPeer', { pos_x: 1, pos_y: 1.66, pos_z: 3 })],
      {
        [livePeerId]: {
          eventId: 'ev-l2-seat',
          player_id: livePeerId,
          username: 'TemanL2',
          avatar_color: '#22c55e',
          position: { x: 37.5, y: 3.34 + BETUAH_SEATED_EYE_HEIGHT, z: -10.5 },
          rotation: { yaw: Math.PI / 2, pitch: -0.08 },
          animation_state: 'seated',
          seated_pc_id: null,
          sent_at: Date.now(),
        },
      }
    );

    const group = scene.getObjectByName('remote-player-avatars') as THREE.Group;
    const liveObj = group.getObjectByName(`remote-avatar-${livePeerId}`) as THREE.Group;
    expect(liveObj).toBeDefined();
    expect(liveObj.position.y).toBeCloseTo(3.34, 2);

    manager.dispose();
  });

  it('keeps the shooter at the cushion after a shot and releases the pose on leaving the table', () => {
    const scene = new THREE.Scene();
    const manager = new RemoteAvatarManager(scene, { autoLoadAssets: false });
    const peer: PlayerStateBroadcastPayload = {
      eventId: 'pool', player_id: 'opponent', username: 'Raka', avatar_color: '#38bdf8',
      position: {x: 0, y: PLAYER_EYE_HEIGHT, z: 3}, rotation: {yaw: 0, pitch: 0},
      animation_state: 'idle', seated_pc_id: null, poolSeat: 10, sent_at: Date.now(),
    };
    manager.syncState('self', [], {opponent: peer});
    const root = scene.getObjectByName('remote-avatar-opponent')!;
    const stance = new PoolStance();
    stance.feet.set(1.2, 0, -1);
    stance.yaw = 1.2;
    const poses = new Map([['opponent', stance]]);
    manager.update(.05, undefined, null, undefined, poses, 10);
    expect(root.position.equals(stance.feet)).toBe(true);
    poses.clear();
    manager.update(.05, undefined, null, undefined, poses, 10);
    expect(root.position.equals(stance.feet)).toBe(true);
    expect(root.rotation.y).toBeCloseTo(stance.yaw);
    manager.syncState('self', [], {opponent: {...peer, poolSeat: undefined}});
    manager.update(.05);
    expect(root.position.z).toBeCloseTo(3);
    expect(root.rotation.y).toBeCloseTo(0);
    manager.dispose();
  });

  it('animates all 4 emotes cleanly on remote avatars and first-person emote hands', () => {
    const scene = new THREE.Scene();
    const manager = new RemoteAvatarManager(scene, { autoLoadAssets: false });
    const peerId = 'emote-peer-1';

    for (const emote of ['RAISE_HAND', 'WAVE', 'DANCE', 'SIT_CHILL'] as const) {
      manager.syncState('self-emote-0', [], {
        [peerId]: {
          eventId: `ev-${emote}`,
          player_id: peerId,
          username: 'Raka',
          avatar_color: '#38bdf8',
          position: { x: 0, y: 1.66, z: 3 },
          rotation: { yaw: 0, pitch: 0 },
          animation_state: 'idle',
          seated_pc_id: null,
          emote,
          sent_at: Date.now(),
        },
      });
      manager.update(0.05);
      const group = scene.getObjectByName('remote-player-avatars') as THREE.Group;
      const avatar = group.getObjectByName(`remote-avatar-${peerId}`) as THREE.Group;
      expect(avatar.userData.activeEmote).toBe(emote);
    }
    manager.dispose();

    // First-person emote hands show right hand on RAISE_HAND/WAVE, both on DANCE, hidden on SIT_CHILL
    const fpHands = createFirstPersonEmoteHands();
    const rightArm = fpHands.group.getObjectByName('FPEmoteArm-right')!;
    const leftArm = fpHands.group.getObjectByName('FPEmoteArm-left')!;

    fpHands.update(100, 0.05, 'RAISE_HAND', true);
    expect(fpHands.group.visible).toBe(true);
    expect(rightArm.visible).toBe(true);
    expect(leftArm.visible).toBe(false);

    fpHands.update(200, 0.05, 'WAVE', true);
    expect(fpHands.group.visible).toBe(true);
    expect(rightArm.visible).toBe(true);
    expect(leftArm.visible).toBe(false);

    fpHands.update(300, 0.05, 'DANCE', true);
    expect(fpHands.group.visible).toBe(true);
    expect(rightArm.visible).toBe(true);
    expect(leftArm.visible).toBe(true);

    // Fade out cleanly on SIT_CHILL or when hidden
    for (let i = 0; i < 20; i += 1) {
      fpHands.update(400 + i * 30, 0.05, 'SIT_CHILL', true);
    }
    expect(fpHands.group.visible).toBe(false);

    fpHands.dispose();

    // Verify progressive multi-frame sit-down & stand-up process (never snaps statically in 1 frame)
    const progScene = new THREE.Scene();
    const progMgr = new RemoteAvatarManager(progScene, { autoLoadAssets: false });
    const progPeer = 'emote-prog-peer';
    const syncEmote = (emote: 'SIT_CHILL' | null) =>
      progMgr.syncState('self-prog-0', [], {
        [progPeer]: {
          eventId: `ev-prog-${emote ?? 'none'}`,
          player_id: progPeer,
          username: 'Nadia',
          avatar_color: '#38bdf8',
          position: { x: 0, y: 1.66, z: 3 },
          rotation: { yaw: 0, pitch: 0 },
          animation_state: 'idle',
          seated_pc_id: null,
          emote,
          sent_at: Date.now(),
        },
      });

    syncEmote('SIT_CHILL');
    progMgr.update(0.05);
    const progGroup = progScene.getObjectByName('remote-player-avatars') as THREE.Group;
    const progAvatar = progGroup.getObjectByName(`remote-avatar-${progPeer}`) as THREE.Group;
    const labelSprite = progAvatar.children.find((c) => c instanceof THREE.Sprite) as THREE.Sprite;
    // After 1 short tick, nametag & body should be mid-transition (not snapped straight to 1.24)
    expect(labelSprite.position.y).toBeLessThan(1.76);
    expect(labelSprite.position.y).toBeGreaterThan(1.35);

    // After ~0.7s, avatar finishes sitting down
    for (let i = 0; i < 14; i += 1) progMgr.update(0.05);
    expect(labelSprite.position.y).toBeCloseTo(1.24, 2);

    // On exit (emote: null), avatar stands up smoothly over multiple frames
    syncEmote(null);
    progMgr.update(0.05);
    expect(labelSprite.position.y).toBeGreaterThan(1.24);
    expect(labelSprite.position.y).toBeLessThan(1.7);
    for (let i = 0; i < 14; i += 1) progMgr.update(0.05);
    expect(labelSprite.position.y).toBeCloseTo(1.76, 2);
    progMgr.dispose();
  });

  it('extracts per-side character arm triangles, aligns A-pose & T-pose skeletons, punches forward (-Z), and supports FPP roaming/held/bike hands', () => {
    // 1. Verify filterSkinnedMeshToArmSide isolates only requested arm side without mutating source geometry
    const spineBone = new THREE.Bone();
    spineBone.name = 'Spine2';
    const rightHandBone = new THREE.Bone();
    rightHandBone.name = 'RightHand';
    const leftHandBone = new THREE.Bone();
    leftHandBone.name = 'LeftHand';
    spineBone.add(rightHandBone, leftHandBone);

    const srcGeo = new THREE.BufferGeometry();
    // 9 vertices -> 3 triangles: tri 0 = Spine2 (torso), tri 1 = RightHand, tri 2 = LeftHand
    srcGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(9 * 3), 3)
    );
    srcGeo.setAttribute(
      'skinIndex',
      new THREE.Uint16BufferAttribute(
        [
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0,
          2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0,
        ],
        4
      )
    );
    srcGeo.setAttribute(
      'skinWeight',
      new THREE.Float32BufferAttribute(
        [
          1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0,
          1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0,
          1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0,
        ],
        4
      )
    );
    srcGeo.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8]);

    const mat = new THREE.MeshStandardMaterial();
    const rightMesh = new THREE.SkinnedMesh(srcGeo, mat);
    rightMesh.bind(new THREE.Skeleton([spineBone, rightHandBone, leftHandBone]));
    const keptRight = filterSkinnedMeshToArmSide(rightMesh, 'right', false, 0.35);
    expect(keptRight).toBe(1);
    expect(rightMesh.geometry).not.toBe(srcGeo);
    expect(srcGeo.getIndex()!.count).toBe(9); // original template geometry untouched

    const leftMesh = new THREE.SkinnedMesh(srcGeo, mat);
    leftMesh.bind(new THREE.Skeleton([spineBone, rightHandBone, leftHandBone]));
    const keptLeft = filterSkinnedMeshToArmSide(leftMesh, 'left', false, 0.35);
    expect(keptLeft).toBe(1);
    expect(rightMesh.frustumCulled).toBe(false);
    srcGeo.dispose();
    rightMesh.geometry.dispose();
    leftMesh.geometry.dispose();
    mat.dispose();

    // 2. Verify computeCharacterArmAlignTransform maps both A-pose and T-pose arms identically to canonical +Y frame
    const makeMockSkeleton = (aPose: boolean) => {
      const root = new THREE.Group();
      const addBone = (name: string, x: number, y: number, z: number) => {
        const b = new THREE.Bone();
        b.name = name;
        b.position.set(x, y, z);
        root.add(b);
      };
      if (aPose) {
        addBone('RightForeArm', -0.31, 1.258, -0.06);
        addBone('RightHand', -0.45, 1.069, 0.031);
        addBone('RightHandIndex1', -0.494, 1.001, 0.096);
        addBone('RightHandPinky1', -0.495, 0.982, 0.022);
        addBone('RightHandMiddle3', -0.524, 0.921, 0.103);
      } else {
        addBone('RightForeArm', -0.395, 1.454, -0.022);
        addBone('RightHand', -0.652, 1.446, -0.022);
        addBone('RightHandIndex1', -0.74, 1.442, -0.005);
        addBone('RightHandPinky1', -0.729, 1.441, -0.059);
        addBone('RightHandMiddle3', -0.807, 1.44, -0.022);
      }
      return root;
    };

    for (const aPose of [true, false]) {
      const skel = makeMockSkeleton(aPose);
      const align = computeCharacterArmAlignTransform(skel, 'right', 0.098);
      expect(align).not.toBeNull();
      const holder = new THREE.Group();
      holder.position.copy(align!.position);
      holder.quaternion.copy(align!.quaternion);
      holder.add(skel);
      holder.updateMatrixWorld(true);

      const wristWorld = new THREE.Vector3().setFromMatrixPosition(
        skel.getObjectByName('RightHand')!.matrixWorld
      );
      const foreWorld = new THREE.Vector3().setFromMatrixPosition(
        skel.getObjectByName('RightForeArm')!.matrixWorld
      );
      const mid3World = new THREE.Vector3().setFromMatrixPosition(
        skel.getObjectByName('RightHandMiddle3')!.matrixWorld
      );
      expect(wristWorld.x).toBeCloseTo(0, 3);
      expect(wristWorld.y).toBeCloseTo(0.098, 3);
      expect(wristWorld.z).toBeCloseTo(0, 3);
      const armDir = mid3World.sub(foreWorld).normalize();
      expect(armDir.y).toBeGreaterThan(0.99);
    }

    // 3. Verify setVariant, forward punch orientation (-X pitch -> fist points forward -Z), roaming, held-item & bike hands
    const fpHands = createFirstPersonEmoteHands({ variant: 'male', autoLoadGlb: false });
    expect(fpHands.getVariant()).toBe('male');
    fpHands.setVariant('female');
    expect(fpHands.getVariant()).toBe('female');

    const rightArm = fpHands.group.getObjectByName('FPEmoteArm-right')!;
    const leftArm = fpHands.group.getObjectByName('FPEmoteArm-left')!;

    for (const combo of [0, 1, 2] as const) {
      fpHands.update(1000, 0.03, null, true, { active: true, progress: 0.34, combo });
      expect(fpHands.group.visible).toBe(true);
      expect(rightArm.rotation.x).toBeLessThan(-0.7);
      expect(leftArm.rotation.x).toBeLessThan(-0.7);
    }

    // Roaming on foot shows subtle lower-corner hands
    fpHands.update(1200, 0.05, null, true, null, {
      showRoamingHands: true,
      moveSpeedNorm: 0.6,
      isSprinting: false,
      isAirborne: false,
    });
    expect(fpHands.group.visible).toBe(true);
    expect(rightArm.visible).toBe(true);
    expect(leftArm.visible).toBe(true);

    // Holding right-hand item shows right hand only
    fpHands.update(1300, 0.05, null, true, null, {
      holdingRightItem: true,
      moveSpeedNorm: 0.3,
    });
    expect(fpHands.group.visible).toBe(true);
    expect(rightArm.visible).toBe(true);
    expect(leftArm.visible).toBe(false);

    // Riding motorcycle in FPP shows both hands gripping handlebars
    fpHands.update(1400, 0.05, null, true, null, {
      ridingBike: true,
      bikeSteer: 0.4,
      moveSpeedNorm: 0.7,
    });
    expect(fpHands.group.visible).toBe(true);
    expect(rightArm.visible).toBe(true);
    expect(leftArm.visible).toBe(true);

    // Hidden cleanly when visible === false
    for (let i = 0; i < 20; i += 1) {
      fpHands.update(1500 + i * 30, 0.05, null, false, null, null);
    }
    expect(fpHands.group.visible).toBe(false);
    fpHands.dispose();
  });

  it('supports True-FPP headless arm-masking on real male & female GLBs and 1:1 TPP item grips with look-sway', async () => {
    const g = globalThis as unknown as Record<string, unknown>;
    if (typeof g.self === 'undefined') g.self = globalThis;
    if (!g.createImageBitmap) {
      g.createImageBitmap = async () => ({ width: 1, height: 1, close: () => undefined });
    }
    const urlObj = (g.URL ?? URL) as unknown as Record<string, unknown>;
    if (typeof urlObj.createObjectURL !== 'function') urlObj.createObjectURL = () => 'blob:mock';
    if (typeof urlObj.revokeObjectURL !== 'function') urlObj.revokeObjectURL = () => undefined;

    const fsMod = (await import(/* @vite-ignore */ 'node:' + 'fs')) as {
      readFileSync: (p: string) => Uint8Array;
    };
    const pathMod = (await import(/* @vite-ignore */ 'node:' + 'path')) as {
      resolve: (...p: string[]) => string;
    };
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();
    const loader = new GLTFLoader();

    for (const file of ['public/models/avatars/technician-male.glb', 'public/models/avatars/technician-female.glb']) {
      const buf = fsMod.readFileSync(pathMod.resolve(cwd, file));
      const copy = new Uint8Array(buf.byteLength);
      copy.set(buf);
      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) =>
        loader.parse(copy.buffer, '', resolve, reject)
      );
      let checkedTop = false;
      gltf.scene.traverse((obj) => {
        const sk = obj as THREE.SkinnedMesh;
        if (!sk.isSkinnedMesh || !/^Wolf3D_(Body|Outfit_Top)$/i.test(sk.name)) return;
        const masks = buildAvatarArmMaskIndices(sk, 0.35);
        expect(masks).not.toBeNull();
        expect(masks!.noRightIndex.count).toBeLessThan(masks!.fullIndex.count);
        expect(masks!.noBothIndex.count).toBeLessThan(masks!.noRightIndex.count);
        expect(masks!.bridgeOnlyIndex.count + masks!.noBothIndex.count).toBe(masks!.noRightIndex.count);
        if (/Outfit_Top/i.test(sk.name)) {
          checkedTop = true;
          expect(masks!.noBothIndex.count / 3).toBeGreaterThan(900);
        }
      });
      expect(checkedTop).toBe(true);
    }

    // Headless FPP never flashes boxy fallback rig before GLB loads
    const scene = new THREE.Scene();
    const mgr = new RemoteAvatarManager(scene, { autoLoadAssets: false });
    mgr.updateLocalAvatar({
      playerId: 'local-fpp-test',
      avatarColor: '#0B66E4',
      visible: true,
      hideHead: true,
      armMask: 'noRight',
      position: { x: 0, y: 0, z: 0 },
      yaw: 0,
      animationState: 'idle',
      isAirborne: false,
      verticalVelocity: 0,
      emote: null,
      dtSec: 0.016,
    });
    expect(mgr.isLocalAvatarRigged()).toBe(false);
    const localNode = scene.getObjectByName('local-player-avatar')!;
    expect(localNode.visible).toBe(false);
    mgr.dispose();

    // 1:1 TPP scale + tailored item grips + synchronized bob & look-sway
    const fpHands = createFirstPersonEmoteHands({ variant: 'male', autoLoadGlb: false });
    const rightArm = fpHands.group.getObjectByName('FPEmoteArm-right')!;
    expect(rightArm.scale.x).toBeCloseTo(1.0, 4);

    for (const kind of ['USB', 'TOOL', 'AC_REMOTE', 'FOOD', 'ORDER_SLIP'] as const) {
      fpHands.update(2000, 0.016, null, true, null, {
        holdingRightItem: true,
        heldItemKind: kind,
        heldItemBobY: 0.005,
        heldItemSwayX: -0.004,
        heldItemLungeZ: -0.02,
        lookSwayX: 0.015,
        lookSwayY: -0.01,
      });
      expect(fpHands.group.visible).toBe(true);
      expect(rightArm.visible).toBe(true);
    }
    fpHands.dispose();
  });
});
