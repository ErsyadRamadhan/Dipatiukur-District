import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  RENDER_DISTANCE_DEFAULT,
  RENDER_DISTANCE_MAX,
  RENDER_DISTANCE_MIN,
  useLabStore,
} from '../store/useLabStore';
import { WORKSTATION_IDS } from '../store/workstationRegistry';
import { buildAcerMonitorInstance, createAcerMonitorResources } from './AcerMonitorModel';
import { createSharedLabTextures } from './proceduralTextures';
import {
  ProjectorBeamSampler,
  extractPaletteFromPixels,
  getStandbyPalette,
} from './projectorBeamSampler';
import { buildLabCourtyard } from './LabCourtyardBuilder';
import { buildBetuahDipatiUkurStreetscape } from './betuahDipatiUkur';
import { computeHitsRadioProximity, getHitsRadioStation } from '../audio/hitsRadioAudio';
import { radioPaving } from './hitsRadioDetails';
import { HITS } from './hitsRadioLayout';
import { buildLabRoom } from './RoomBuilder';
import {
  buildProjectorEmbedUrl,
  buildYouTubeEmbedUrl,
  parseProjectorMedia,
  parseYouTubeVideoId,
} from './youtubeUtils';
import {
  AISLE_X,
  shouldShowLabInterior,
  CEILING_LAMP_POSITIONS,
  COURTYARD_EAST_BUILDING_OFFSET,
  COURTYARD_EAST_WING_Z_OFFSET,
  COURTYARD_L2_FLOOR_Y,
  COURTYARD_BLUE_STAIR_BOUNDS,
  COURTYARD_EAST_RAMP_MIN_Z,
  COURTYARD_SOUTH_RAMP_MAX_Z,
  COURTYARD_PARKING_Y,
  KAMDAG,
  COURTYARD_PARKING_EXTRA_DEPTH,
  COURTYARD_PARKING_LEDGE_SHIFT_Z,
  COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
  COURTYARD_RESTROOM_TERRACE_Y,
  COURTYARD_SOUTH_OFFSET,
  COURTYARD_UPPER_Y,
  COURTYARD_WC_STALLS,
  DIPATI_UKUR_SHIFT_X,
  KAMPUS_DAGO_FRONT_SHIFT_Z,
  LAB_COLLIDERS,
  LAB_FLOOR_Y,
  LAB_VERANDA_STAIR_BOUNDS,
  PARKED_BIKE_COLLIDER_IDS,
  PLAYER_RADIUS,
  POS_SATPAM_PORTAL_POSE,
  ROOM_DEPTH,
  SPAWN_POSE,
  UNIKOM_BASEMENT_FLOOR_OFFSET,
  WORKSTATION_SLOTS,
  getCourtyardGroundY,
  getUnikomSouthInnerRampOffset,
  getWorkstationSlot,
  isInsideLabRoom,
  resolvePlayerMovement,
} from './labLayout';

describe('3D Computer Laboratory Layout, Collision & Acer Monitor Model', () => {
  it('builds a physical Acer monitor with separate screen, bezel, stand, base, rear housing, and ACER logo mesh', () => {
    const res = createAcerMonitorResources();
    const dummyTex = new THREE.Texture();
    const mon = buildAcerMonitorInstance(res, dummyTex);

    expect(mon.monitorGroup.getObjectByName('AcerMonitorScreen')).toBe(mon.screenMesh);
    expect(mon.monitorGroup.getObjectByName('AcerMonitorBezel')).toBeDefined();
    expect(mon.monitorGroup.getObjectByName('AcerMonitorStandNeck')).toBeDefined();
    expect(mon.monitorGroup.getObjectByName('AcerMonitorBase')).toBeDefined();
    expect(mon.monitorGroup.getObjectByName('AcerMonitorRearHousing')).toBeDefined();
    expect(mon.bezelLogoMesh.name).toBe('AcerBezelLogo');
    expect(mon.bezelLogoMesh.userData.brand).toBe('ACER');

    mon.dispose();
    dummyTex.dispose();
    res.dispose();
  });
  it('places 16 distinct workstations in a 4x4 grid with valid spawn clearance', () => {
    expect(WORKSTATION_SLOTS).toHaveLength(16);

    const coords = new Set(WORKSTATION_SLOTS.map((s) => `${s.row},${s.col}`));
    expect(coords.size).toBe(16);

    // Spawn point does not intersect any collider
    const resolved = resolvePlayerMovement(
      SPAWN_POSE.x,
      SPAWN_POSE.z,
      SPAWN_POSE.x,
      SPAWN_POSE.z,
      PLAYER_RADIUS,
      LAB_COLLIDERS
    );
    expect(resolved).toEqual({ x: SPAWN_POSE.x, z: SPAWN_POSE.z });
  });

  it('blocks outer left/right wall corners and rear-right server/cabinet while allowing all 3 wider inner aisles', () => {
    // Try walking straight through south wall
    const southPush = resolvePlayerMovement(0, 6.6, 0, 7.7);
    expect(southPush.z).toBeLessThanOrEqual(7.0);

    // Try walking into PC-01 desk center directly
    const pc1 = getWorkstationSlot('PC-01');
    const outsideDesk = { x: pc1.x, z: pc1.z - 0.9 };
    const deskPush = resolvePlayerMovement(outsideDesk.x, outsideDesk.z, pc1.x, pc1.z);
    expect(deskPush.z).toBe(outsideDesk.z);

    // Outer left (-4.8) and outer right (+4.8) walls have NO side walking space beside desks
    const leftEdgeBlocked = resolvePlayerMovement(-4.8, pc1.z - 0.9, -4.8, pc1.z);
    expect(leftEdgeBlocked.z).toBe(pc1.z - 0.9);
    const rightEdgeBlocked = resolvePlayerMovement(4.8, pc1.z - 0.9, 4.8, pc1.z);
    expect(rightEdgeBlocked.z).toBe(pc1.z - 0.9);

    // Rear-right server rack and wooden cabinet block walking into them
    const serverPush = resolvePlayerMovement(4.65, 6.0, 4.65, 6.8);
    expect(serverPush.z).toBe(6.0);
    const cabinetPush = resolvePlayerMovement(3.4, 6.0, 3.4, 6.9);
    expect(cabinetPush.z).toBe(6.0);

    // Front-right lecturer desk (meja dosen) blocks walking into it
    const lecturerPush = resolvePlayerMovement(3.65, -5.2, 3.65, -6.0);
    expect(lecturerPush.z).toBe(-5.2);

    // All 3 wider inner walkways (between Col0-Col1, Col1-Col2, Col2-Col3) are walkable end-to-end
    expect(AISLE_X).toHaveLength(3);
    for (const ax of AISLE_X) {
      const walk = resolvePlayerMovement(ax, 5.6, ax, -5.2);
      expect(walk).toEqual({ x: ax, z: -5.2 });
    }
  });

  it('animates the 3D analog wall clock hands clockwise in real time', () => {
    const scene = new THREE.Scene();
    const textures = createSharedLabTextures(WORKSTATION_IDS);
    const room = buildLabRoom(scene, textures);

    const clockGroup = room.group.getObjectByName('RealtimeWallClock');
    expect(clockGroup).toBeDefined();

    const hourPivot = clockGroup?.getObjectByName('ClockHourPivot');
    const minutePivot = clockGroup?.getObjectByName('ClockMinutePivot');
    const secondPivot = clockGroup?.getObjectByName('ClockSecondPivot');
    expect(hourPivot).toBeDefined();
    expect(minutePivot).toBeDefined();
    expect(secondPivot).toBeDefined();

    // Test exact 03:00:15.500 -> second hand at 3 o'clock (-PI/2), minute hand at 15.5s, hour hand at 3h15.5s
    room.updateRealtimeClock(new Date(2026, 10, 26, 3, 0, 15, 500));

    expect(secondPivot!.rotation.z).toBeCloseTo(-Math.PI / 2, 4);
    expect(minutePivot!.rotation.z).toBeCloseTo(-(15.5 / 3600) * Math.PI * 2, 4);
    expect(hourPivot!.rotation.z).toBeCloseTo(-((3 + 15.5 / 3600) / 12) * Math.PI * 2, 4);

    room.dispose();
    textures.dispose();
  });

  it('supports drawing marker strokes, erasing, clearing, and restoring notes on the 3D classroom whiteboard', () => {
    const scene = new THREE.Scene();
    const textures = createSharedLabTextures(WORKSTATION_IDS);
    const room = buildLabRoom(scene, textures);

    expect(room.group.getObjectByName('ClassroomWhiteboard')).toBe(room.whiteboardMesh);
    const projector = room.group.getObjectByName('CeilingProjector');
    const beam = room.group.getObjectByName('ProjectorLightBeam');
    expect(projector).toBeDefined();
    expect(beam).toBeDefined();
    expect(room.projectorInteractables.length).toBeGreaterThanOrEqual(2);

    room.setProjectorPowered(false);
    expect(beam!.visible).toBe(false);
    room.setProjectorPowered(true);
    expect(beam!.visible).toBe(true);

    expect(parseYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeVideoId('not-a-youtube-url')).toBeNull();

    // Kick.com live channel, clip, VOD rejection, and reserved path allowlist checks
    const kickChan = parseProjectorMedia('https://kick.com/xqc');
    expect(kickChan).toEqual({
      ok: true,
      media: { provider: 'kick', kind: 'channel', id: 'xqc', key: 'kick:channel:xqc' },
    });
    expect(buildProjectorEmbedUrl('kick:channel:xqc', true)).toBe(
      'https://player.kick.com/xqc?autoplay=true&muted=true'
    );

    const kickClipQuery = parseProjectorMedia('https://kick.com/xqc?clip=clip_01HXYZ1234');
    expect(kickClipQuery).toEqual({
      ok: true,
      media: {
        provider: 'kick',
        kind: 'clip',
        id: 'clip_01HXYZ1234',
        key: 'kick:clip:clip_01HXYZ1234',
      },
    });
    expect(buildProjectorEmbedUrl('kick:clip:clip_01HXYZ1234', false)).toBe(
      'https://player.kick.com/clips/clip_01HXYZ1234?autoplay=true&muted=false'
    );

    expect(parseProjectorMedia('https://kick.com/xqc/clips/clip_01ABC999')).toEqual({
      ok: true,
      media: {
        provider: 'kick',
        kind: 'clip',
        id: 'clip_01ABC999',
        key: 'kick:clip:clip_01ABC999',
      },
    });
    expect(parseProjectorMedia('https://kick.com/xqc/videos/550e8400-e29b')).toEqual({
      ok: false,
      reason: 'KICK_VOD_UNSUPPORTED',
    });
    expect(parseProjectorMedia('https://kick.com/browse')).toEqual({
      ok: false,
      reason: 'INVALID_URL',
    });

    const embedDefault = buildYouTubeEmbedUrl('dQw4w9WgXcQ', true, 1);
    expect(embedDefault).toContain('autoplay=1');
    expect(embedDefault).toContain('mute=1');
    expect(embedDefault).toContain('enablejsapi=1');
    expect(embedDefault).toContain('playsinline=1');
    expect(embedDefault).toContain('iv_load_policy=3');
    expect(embedDefault).not.toContain('start=');

    const embedSeek = buildYouTubeEmbedUrl('dQw4w9WgXcQ', false, 45);
    expect(embedSeek).toContain('mute=0');
    expect(embedSeek).toContain('start=45');

    expect(room.whiteboard.texture.generateMipmaps).toBe(false);
    expect(room.whiteboard.texture.minFilter).toBe(THREE.LinearFilter);
    expect(room.whiteboard.hasDefaultNotes).toBe(true);
    expect(room.whiteboard.strokeCount).toBe(0);

    room.whiteboard.drawStroke(0.2, 0.4, 0.5, 0.6, 'MARKER', '#1d4ed8', 7);
    expect(room.whiteboard.strokeCount).toBe(1);

    room.whiteboard.drawPolyline([0.1, 0.2, 0.3, 0.4, 0.5, 0.6], 'MARKER', '#1d4ed8', 7, false);
    expect(room.whiteboard.strokeCount).toBe(2);
    room.whiteboard.flushTexture();

    room.whiteboard.drawStroke(0.2, 0.4, 0.5, 0.6, 'ERASER', '#1d4ed8', 7);
    expect(room.whiteboard.strokeCount).toBe(3);

    room.whiteboard.clearAll();
    expect(room.whiteboard.hasDefaultNotes).toBe(false);
    expect(room.whiteboard.strokeCount).toBe(0);

    room.whiteboard.resetDefaultNotes();
    expect(room.whiteboard.hasDefaultNotes).toBe(true);

    room.dispose();
    textures.dispose();
  });

  it('extracts video-synced RGB zones for the projector beam and drives volumetric shader uniforms', () => {
    // Construct a 6x5 RGBA buffer: top/bottom rows are black letterbox bars, middle has Red | Green | Blue
    const w = 6;
    const h = 5;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const idx = (y * w + x) * 4;
        rgba[idx + 3] = 255;
        if (y === 0 || y === h - 1) continue; // black letterbox bar should be skipped
        if (x < 2) {
          rgba[idx] = 240;
          rgba[idx + 1] = 20;
          rgba[idx + 2] = 20;
        } else if (x < 4) {
          rgba[idx] = 20;
          rgba[idx + 1] = 240;
          rgba[idx + 2] = 20;
        } else {
          rgba[idx] = 20;
          rgba[idx + 1] = 30;
          rgba[idx + 2] = 245;
        }
      }
    }

    const palette = extractPaletteFromPixels(rgba, w, h);
    expect(palette.left[0]).toBeGreaterThan(palette.left[1]);
    expect(palette.center[1]).toBeGreaterThan(palette.center[0]);
    expect(palette.right[2]).toBeGreaterThan(palette.right[1]);

    const sampler = new ProjectorBeamSampler();
    const standby = getStandbyPalette();
    // Powered-on idle InFocus projector must project vivid blue, not white
    expect(standby.center[2]).toBeGreaterThan(0.9);
    expect(standby.center[0]).toBeLessThan(0.2);
    expect(standby.center[2]).toBeGreaterThan(standby.center[1] * 2);
    sampler.setVideoId(null);
    const idleSample = sampler.sampleAt(1000, false);
    expect(idleSample.centerColor.b).toBeCloseTo(standby.center[2], 1);
    expect(idleSample.centerColor.r).toBeLessThan(0.2);

    sampler.setVideoId('dQw4w9WgXcQ');
    let activeSample = sampler.sampleAt(2000, true);
    for (let i = 0; i < 20; i += 1) {
      activeSample = sampler.sampleAt(2000 + i * 50, true);
    }
    const spread =
      Math.abs(activeSample.leftColor.r - activeSample.rightColor.r) +
      Math.abs(activeSample.leftColor.g - activeSample.rightColor.g) +
      Math.abs(activeSample.leftColor.b - activeSample.rightColor.b);
    expect(spread).toBeGreaterThan(0.05);

    const scene = new THREE.Scene();
    const textures = createSharedLabTextures(WORKSTATION_IDS);
    const room = buildLabRoom(scene, textures);
    const beam = room.group.getObjectByName('ProjectorLightBeam') as THREE.Mesh;
    const mat = beam.material as THREE.ShaderMaterial;

    room.updateProjectorBeam({
      poweredOn: true,
      hasVideo: true,
      brightness: 0.95,
      leftColor: new THREE.Color(1, 0.2, 0.2),
      centerColor: new THREE.Color(0.2, 1, 0.2),
      rightColor: new THREE.Color(0.2, 0.3, 1),
      dominantColor: new THREE.Color(0.8, 0.6, 0.9),
      pulseIntensity: 1.0,
      timeSec: 3.5,
    });

    expect(beam.visible).toBe(true);
    expect(mat.uniforms.uHasVideo.value).toBe(1.0);
    expect(mat.uniforms.uColorLeft.value.r).toBeCloseTo(1, 3);
    expect(mat.uniforms.uColorRight.value.b).toBeCloseTo(1, 3);
    expect(mat.uniforms.uOpacity.value).toBeGreaterThan(0.12);

    room.updateProjectorBeam({
      poweredOn: false,
      hasVideo: true,
      brightness: 0.95,
      leftColor: activeSample.leftColor,
      centerColor: activeSample.centerColor,
      rightColor: activeSample.rightColor,
      dominantColor: activeSample.dominantColor,
      pulseIntensity: 1.0,
      timeSec: 4.0,
    });
    expect(beam.visible).toBe(false);
    expect(mat.uniforms.uOpacity.value).toBe(0);

    sampler.dispose();
    room.dispose();
    textures.dispose();
  });

  it('places 4 ceiling lamps at the 4 room corners and toggles lighting via the 3D wall light switches', () => {
    expect(CEILING_LAMP_POSITIONS).toHaveLength(4);
    expect(CEILING_LAMP_POSITIONS.filter(([x, z]) => x < 0 && z < 0)).toHaveLength(1);
    expect(CEILING_LAMP_POSITIONS.filter(([x, z]) => x > 0 && z < 0)).toHaveLength(1);
    expect(CEILING_LAMP_POSITIONS.filter(([x, z]) => x < 0 && z > 0)).toHaveLength(1);
    expect(CEILING_LAMP_POSITIONS.filter(([x, z]) => x > 0 && z > 0)).toHaveLength(1);

    const scene = new THREE.Scene();
    const textures = createSharedLabTextures(WORKSTATION_IDS);
    const room = buildLabRoom(scene, textures);

    const housings = room.group.getObjectByName('CeilingLampHousings') as THREE.InstancedMesh;
    const diffusers = room.group.getObjectByName('CeilingLampDiffusers') as THREE.InstancedMesh;
    const halos = room.group.getObjectByName('CeilingLampHalos') as THREE.InstancedMesh;
    expect(housings.count).toBe(4);
    expect(diffusers.count).toBe(4);
    expect(halos.count).toBe(4);

    const frontSwitch = room.group.getObjectByName('FrontWallLightSwitch');
    const rearSwitch = room.group.getObjectByName('RearDoorLightSwitch');
    expect(frontSwitch).toBeDefined();
    expect(rearSwitch).toBeDefined();
    expect(room.lightSwitchInteractables.length).toBeGreaterThanOrEqual(2);

    const cornerLights = CEILING_LAMP_POSITIONS.map(
      (_, i) => room.group.getObjectByName(`CeilingLampLight-${i}`) as THREE.PointLight
    );
    const frontRocker = frontSwitch!.getObjectByName('LightSwitchRockerPivot')!;
    const rearRocker = rearSwitch!.getObjectByName('LightSwitchRockerPivot')!;
    const diffuserMat = diffusers.material as THREE.MeshStandardMaterial;

    expect(cornerLights.every((l) => l.intensity > 0)).toBe(true);
    expect(halos.visible).toBe(true);
    expect(diffuserMat.emissiveIntensity).toBeGreaterThan(0);

    room.setCeilingLightsOn(false);
    expect(cornerLights.every((l) => l.intensity === 0)).toBe(true);
    expect(halos.visible).toBe(false);
    expect(diffuserMat.emissiveIntensity).toBe(0);
    expect(frontRocker.rotation.x).toBeCloseTo(0.22, 4);
    expect(rearRocker.rotation.x).toBeCloseTo(0.22, 4);

    room.setCeilingLightsOn(true);
    expect(cornerLights.every((l) => l.intensity > 0)).toBe(true);
    expect(halos.visible).toBe(true);
    expect(diffuserMat.emissiveIntensity).toBeGreaterThan(0);
    expect(frontRocker.rotation.x).toBeCloseTo(-0.22, 4);
    expect(rearRocker.rotation.x).toBeCloseTo(-0.22, 4);

    room.dispose();
    textures.dispose();
  });

  it('supports opening glass door into corridor and animating all 6 interactive lab fixtures cleanly', () => {
    // Glass door closed blocks stepping through doorway z = 7.4; door open allows stepping into corridor
    const blockedDoor = resolvePlayerMovement(-3.75, 6.8, -3.75, 7.6, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedDoor.z).toBe(6.8);

    const openDoorWalk = resolvePlayerMovement(-3.75, 6.8, -3.75, 7.6, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(openDoorWalk.z).toBe(7.6);

    const scene = new THREE.Scene();
    const textures = createSharedLabTextures(WORKSTATION_IDS);
    const room = buildLabRoom(scene, textures);

    expect(room.group.getObjectByName('ExteriorCorridor')).toBeDefined();
    expect(room.group.getObjectByName('GlassDoorLeafPivot')).toBeDefined();
    expect(room.group.getObjectByName('WallMcbPanel')).toBeDefined();
    expect(room.group.getObjectByName('McbMainLeverPivot')).toBeDefined();
    expect(room.group.getObjectByName('ServerRackDoorPivot')).toBeDefined();
    expect(room.group.getObjectByName('ServerRouterLeverPivot')).toBeDefined();
    expect(room.group.getObjectByName('CabinetLeftDoorPivot')).toBeDefined();
    expect(room.group.getObjectByName('CabinetRightDoorPivot')).toBeDefined();
    expect(room.group.getObjectByName('AcWallControlPanel')).toBeDefined();

    const routerHitbox = room.roomInteractables.find(
      (obj) => obj.userData?.part === 'SERVER_ROUTER_SWITCH'
    );
    const usbItemHitbox = room.roomInteractables.find(
      (obj) => obj.userData?.part === 'CABINET_ITEM_USB'
    );
    expect(routerHitbox).toBeDefined();
    expect(usbItemHitbox).toBeDefined();
    expect(routerHitbox!.userData.active).toBe(false);
    expect(usbItemHitbox!.userData.active).toBe(false);

    // Open server rack & cabinet doors, take SPARE_USB, and cut main power via MCB
    room.updateRoomState(
      {
        mainPowerOn: false,
        ceilingLightsOn: true,
        acPoweredOn: true,
        acTemperature: 18,
        acSwingOn: true,
        glassDoorOpen: true,
        glassDoorLocked: false,
        serverRackDoorOpen: true,
        labNetworkOnline: false,
        cabinetDoorOpen: true,
        cabinetItemsTaken: {
          SPARE_USB: true,
          SCREWDRIVER: false,
          MARKER: false,
          LAN_CABLE: false,
        },
      },
      0.5,
      1000
    );

    const doorPivot = room.group.getObjectByName('GlassDoorLeafPivot')!;
    const rackDoorPivot = room.group.getObjectByName('ServerRackDoorPivot')!;
    const cabLeft = room.group.getObjectByName('CabinetLeftDoorPivot')!;
    const usbItemGroup = room.group.getObjectByName('CabinetItem-SPARE_USB')!;
    const cableItemGroup = room.group.getObjectByName('CabinetItem-LAN_CABLE')!;
    const cableHitbox = room.roomInteractables.find(
      (obj) => obj.userData?.part === 'CABINET_ITEM_CABLE'
    );
    const acHolderHitbox = room.roomInteractables.find(
      (obj) => obj.userData?.part === 'AC_REMOTE_HOLDER'
    );
    const wallAcRemote = room.group.getObjectByName('AcRemoteModel')!;
    const rackLedField = room.group.getObjectByName('ServerRackLedField')!;
    const rackPatchCables = room.group.getObjectByName('ServerRackPatchCables')!;
    const rackInteriorLight = room.group.getObjectByName('RackInteriorLight')!;

    expect(doorPivot.rotation.y).toBeLessThan(-0.5);
    expect(rackDoorPivot.rotation.y).toBeLessThan(-0.5);
    expect(cabLeft.rotation.y).toBeGreaterThan(0.5);
    expect(routerHitbox!.userData.active).toBe(true);
    expect(usbItemGroup.visible).toBe(false);
    expect(usbItemHitbox!.userData.active).toBe(false);
    expect(cableItemGroup.visible).toBe(true);
    expect(cableHitbox!.userData.active).toBe(true);
    expect(acHolderHitbox).toBeDefined();
    expect(wallAcRemote.visible).toBe(true);
    expect(rackLedField).toBeDefined();
    expect(rackPatchCables).toBeDefined();
    expect(rackInteriorLight).toBeDefined();

    room.updateRoomState(
      {
        mainPowerOn: true,
        ceilingLightsOn: true,
        acPoweredOn: true,
        acTemperature: 19,
        acSwingOn: true,
        glassDoorOpen: true,
        glassDoorLocked: false,
        serverRackDoorOpen: true,
        labNetworkOnline: true,
        cabinetDoorOpen: true,
        cabinetItemsTaken: {
          SPARE_USB: true,
          MARKER: false,
          SCREWDRIVER: false,
          LAN_CABLE: false,
        },
        heldAcRemote: true,
      },
      0.5,
      2000
    );
    expect(wallAcRemote.visible).toBe(false);

    room.dispose();
    textures.dispose();
  });

  it('keeps the DU approach and the full HITS bench passage level up to the last door', () => {
    const sidewalk = COURTYARD_UPPER_Y + .08;
    for (const z of [38.16, 38.55, 38.90]) {
      let x = -34.8, feet = getCourtyardGroundY(x, z);
      for (let i = 1; i <= 252; i++) {
        const next = -34.8 + i * .1;
        const step = resolvePlayerMovement(x, z, next, z, PLAYER_RADIUS, LAB_COLLIDERS, true, undefined, feet);
        expect(step.x, `x=${next}, z=${z}`).toBeCloseTo(next);
        const ground = getCourtyardGroundY(step.x, z);
        if (next <= HITS.east + 1e-6) expect(ground).toBeCloseTo(sidewalk, 5);
        // Only the rear connection to the security yard descends.
        expect(ground).toBeLessThanOrEqual(feet + 1e-6);
        expect(feet - ground).toBeLessThan(.023);
        x = step.x;
        feet = ground;
      }
      expect(feet).toBeCloseTo(0, 5);
    }
    const atPost = resolvePlayerMovement(-26.5,37.81,-25.1,37.81,PLAYER_RADIUS,LAB_COLLIDERS,true);
    expect(atPost.x).toBeLessThanOrEqual(-25.87-PLAYER_RADIUS);
    expect(getCourtyardGroundY(-21, 37.75)).toBeCloseTo(sidewalk);
    expect(getCourtyardGroundY(-21, 38.55)).toBeCloseTo(sidewalk);
  });

  it('climbs once from the DU road through the curb cut and levels out before the parked cars', () => {
    const z = (KAMDAG.gateNorth + KAMDAG.gateSouth) / 2;
    let x = -36, feet = getCourtyardGroundY(x, z);
    expect(feet).toBeCloseTo(COURTYARD_UPPER_Y);
    for (let i = 1; i <= 150; ++i) {
      const next = -36 + i * .1;
      const step = resolvePlayerMovement(x, z, next, z, PLAYER_RADIUS, LAB_COLLIDERS, true, undefined, feet);
      expect(step.x).toBeCloseTo(next);
      const ground = getCourtyardGroundY(step.x, z);
      expect(ground).toBeGreaterThanOrEqual(feet - 1e-6);
      expect(ground - feet).toBeLessThan(.012);
      if (next >= KAMDAG.crest) expect(ground).toBeCloseTo(COURTYARD_PARKING_Y, 5);
      x = step.x;
      feet = ground;
    }
    expect(feet - getCourtyardGroundY(KAMDAG.foot, z)).toBeCloseTo(.64, 5);
    expect(getCourtyardGroundY(-27, KAMDAG.shelter + 1)).toBeCloseTo(COURTYARD_UPPER_Y + .08);
  });

  it('matches HITS paving triangles to the level path and the descent behind the station', () => {
    const streetY = COURTYARD_UPPER_Y + .08;
    const surf = new THREE.Mesh(
      radioPaving(-29.8 + DIPATI_UKUR_SHIFT_X, streetY), new THREE.MeshBasicMaterial()
    );
    surf.position.y = streetY;
    surf.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    ray.ray.direction.set(0, -1, 0);
    for (const [x,z] of [
      [-27, 39.5], [-26.3, 38.4], [-24.8, 35.9], [-23.6, 35.3], [-23.31, 36.39],
      [-15, 34.9], [-12, 34.6], [-10, 38.2],
      [HITS.corner, 38.5], [-20.35, 39.1], [-18.75, 38.55], [-16.84, 38.22], [-14, 38.22],
    ]) {
      ray.ray.origin.set(x, 3, z);
      const [hit] = ray.intersectObject(surf);
      expect(hit.point.y).toBeCloseTo(getCourtyardGroundY(x,z) + .024, 4);
    }
    surf.geometry.dispose();
    surf.material.dispose();
  });

  it('keeps the HITS UNIKOM porch open between the columns, with a solid facade', () => {
    const step = (x:number, z:number) =>
      resolvePlayerMovement(-24,z,x,z,PLAYER_RADIUS,LAB_COLLIDERS,true);
    expect(step(-21.82,28).x).toBeCloseTo(-21.82);
    expect(getCourtyardGroundY(-22.98,28)).toBeCloseTo(1.35);
    expect(getCourtyardGroundY(-21.82,28)).toBeCloseTo(1.44);
    expect(step(-20,28).x).toBeLessThanOrEqual(-21.23-PLAYER_RADIUS);
    expect(step(-20,30.15).x).toBeLessThanOrEqual(-22.84-PLAYER_RADIUS);
    expect(step(-20,36.12).x).toBeLessThanOrEqual(-22.85-PLAYER_RADIUS);
  });

  it('allows exploring the expansive UNIKOM campus courtyard outside the Lab and enforces outdoor colliders even when the door is closed', () => {
    // Stepping out through the open glass door into veranda -> courtyard -> Pos Satpam -> East hex walkway
    const outVeranda = resolvePlayerMovement(-3.75, 6.8, -3.75, 8.6, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(outVeranda.z).toBe(8.6);

    const centerCourtyard = resolvePlayerMovement(-3.75, 8.6, -2.5, 13.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(centerCourtyard).toEqual({ x: -2.5, z: 13.0 });

    const S = COURTYARD_SOUTH_OFFSET;
    const P = COURTYARD_PARKING_EXTRA_DEPTH;
    const L = COURTYARD_PARKING_LEDGE_SHIFT_Z;
    const R = COURTYARD_RAMP_AND_CLASS_SHIFT_Z;
    const EWZ = COURTYARD_EAST_WING_Z_OFFSET;
    const KZ = KAMPUS_DAGO_FRONT_SHIFT_Z;

    // Walkable LORONG alley between LAB (-7.6) and Tempat HIMA (-10.2), turning West through Lorong HIMA (z = 11.2..13.5)
    const lorongWalk = resolvePlayerMovement(-8.9, 11.0, -8.9, 6.5, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(lorongWalk).toEqual({ x: -8.9, z: 6.5 });

    const lorongHimaWalk = resolvePlayerMovement(-8.9, 12.4, -21.0, 12.4, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(lorongHimaWalk).toEqual({ x: -21.0, z: 12.4 });
    const blockedHimaNorth = resolvePlayerMovement(-16.0, 12.4, -16.0, 10.6, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedHimaNorth.z).toBeGreaterThanOrEqual(11.4);
    const blockedHitsNorth = resolvePlayerMovement(-16.0, 12.4, -16.0, 14.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedHitsNorth.z).toBeLessThanOrEqual(13.3);

    // Gedung Hits Radio encloses West edge of LUAR LAB
    const blockedHitsRadio = resolvePlayerMovement(-12.2, 16.0, -13.6, 16.0, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedHitsRadio.x).toBe(-12.2);

    // East TEMBOK encloses East edge of LUAR LAB (shifted to x = 20.6 beside relocated Tanjakan)
    const blockedTembok = resolvePlayerMovement(19.6, 16.0, 20.9, 16.0, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedTembok.x).toBe(19.6);

    const nearSatpamPortal = resolvePlayerMovement(
      POS_SATPAM_PORTAL_POSE.x,
      21.5 + S,
      POS_SATPAM_PORTAL_POSE.x,
      POS_SATPAM_PORTAL_POSE.z,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true
    );
    expect(nearSatpamPortal).toEqual({ x: POS_SATPAM_PORTAL_POSE.x, z: POS_SATPAM_PORTAL_POSE.z });

    // Walk straight South (+Z) up the relocated East Tanjakan ramp (x = 15.8..20.4) onto the flat top landing
    const climbTanjakan = resolvePlayerMovement(18.0, 20.0 + S + R, 18.0, 27.5 + S + R, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(climbTanjakan).toEqual({ x: 18.0, z: 27.5 + S + R });

    // Open flat top landing lets player turn West onto LAPANG PARKIR (past shifted ledge) AND go straight South into KELAS aisle
    const turnOntoLapangParkir = resolvePlayerMovement(18.0, 28.4 + S + L + R, 12.0, 28.4 + S + L + R, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(turnOntoLapangParkir).toEqual({ x: 12.0, z: 28.4 + S + L + R });
    const intoKelasAisle = resolvePlayerMovement(19.0, 28.4 + S + R, 19.0, 18.0 + S + EWZ, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(intoKelasAisle).toEqual({ x: 19.0, z: 18.0 + S + EWZ });

    // West curb of Tanjakan blocks sideways drop-off onto lower parkir motor strip
    // (walked in real per-frame steps: the curb is 0.37m thick, so a single 1.2m teleport step is not a valid probe)
    let curbX = 16.4;
    for (let i = 0; i < 12; i += 1) {
      curbX = resolvePlayerMovement(curbX, 23.5 + S + R, curbX - 0.1, 23.5 + S + R, PLAYER_RADIUS, LAB_COLLIDERS, true).x;
    }
    expect(curbX).toBeGreaterThanOrEqual(15.82 + PLAYER_RADIUS - 0.1);
    expect(curbX).toBeLessThanOrEqual(16.4);

    // Old ramp zone (x = 12.5) is closed by the shifted 90-degree vertical South retaining wall
    const blockedOldRampZone = resolvePlayerMovement(12.5, 25.8 + S + L + R, 12.5, 26.8 + S + L + R, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedOldRampZone.z).toBe(25.8 + S + L + R);

    // Widened Pos Satpam / Image 3 lower corridor (outside thickened HITS UNIKOM rear wing) AND ~3.1m walkable gap behind HITS UNIKOM (z = 36.9..40.05) before South retaining wall
    const wideSatpamCorridor = resolvePlayerMovement(-13.0, 27.6 + S, -16.0, 27.6 + S, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(wideSatpamCorridor).toEqual({ x: -16.0, z: 27.6 + S });
    const blockedThickHitsBox = resolvePlayerMovement(-16.0, 27.6 + S, -17.5, 27.6 + S, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedThickHitsBox.x).toBeGreaterThan(-16.8);


    // Walk smoothly into the expanded LAPANG PARKIR and South-West car parking lot
    const southEastPlaza = resolvePlayerMovement(4.0, 27.4 + S + L + R, 4.0, 31.0 + S + L + R, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(southEastPlaza).toEqual({ x: 4.0, z: 31.0 + S + L + R });

    // Vertical South retaining wall blocks walking straight through from lower motorcycle yard onto upper plaza
    const blockedSouthStep = resolvePlayerMovement(0, 25.8 + S + L + R, 0, 26.8 + S + L + R, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedSouthStep.z).toBe(25.8 + S + L + R);

    const southWestCarLot = resolvePlayerMovement(-9.0, 32.0 + S + L + R, -14.0, 32.0 + S + L + R, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(southWestCarLot).toEqual({ x: -14.0, z: 32.0 + S + L + R });

    const farWestCarLot = resolvePlayerMovement(-14.0, 32.0 + S + L + R, -22.0, 32.0 + S + L + R, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(farWestCarLot).toEqual({ x: -22.0, z: 32.0 + S + L + R });

    // Outdoor obstacles stay solid even if glassDoorOpen === false (player closed door behind them)
    const blockedSatpam = resolvePlayerMovement(-11.8, 21.0 + S, -13.15, 21.0 + S, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedSatpam.x).toBe(-11.8);

    // 3 LUAR LAB tree-ring benches in 2+1 triangle formation
    const blockedEastNorthTree = resolvePlayerMovement(4.6, 12.8, 4.6, 14.8, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedEastNorthTree.z).toBe(12.8);
    const blockedEastSouthTree = resolvePlayerMovement(4.6, 24.2, 4.6, 26.2, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedEastSouthTree.z).toBe(24.2);
    const blockedWestTree = resolvePlayerMovement(-5.2, 17.0, -5.2, 19.0, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedWestTree.z).toBe(17.0);

    const blockedEastDivider = resolvePlayerMovement(14.5, 18.0 + S + EWZ, 16.2, 18.0 + S + EWZ, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedEastDivider.x).toBe(14.5);

    const blockedBlackAccord = resolvePlayerMovement(-16.8, 32.0 + S + L + R, -16.8, 28.4 + S + L + R, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedBlackAccord.z).toBe(32.0 + S + L + R);

    // Expanded open LAPANG PARKIR allows walking freely across the central lot
    const expandedParkingAisle = resolvePlayerMovement(0, 32.0 + S + L + R, 0, 44.0 + S + R, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(expandedParkingAisle).toEqual({ x: 0, z: 44.0 + S + R });

    const blockedGrayMpv = resolvePlayerMovement(-5.95, 26.8 + S + P, -5.95, 29.75 + S + P, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedGrayMpv.z).toBe(26.8 + S + P);

    const blockedYellowHatch = resolvePlayerMovement(-2.25, 27.0 + S + P, -2.25, 29.9 + S + P, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedYellowHatch.z).toBe(27.0 + S + P);

    const blockedTealAtoz = resolvePlayerMovement(1.45, 27.6 + S + P, 1.45, 30.25 + S + P, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedTealAtoz.z).toBe(27.6 + S + P);

    const blockedSouthDivider = resolvePlayerMovement(5.0, 31.8 + S + P, 5.0, 33.6 + S + P, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedSouthDivider.z).toBe(31.8 + S + P);

    // Open SPACE MOTOR bay behind South PARKIR MOTOR row is walkable right up to the South concrete wall
    const spaceMotorWalk = resolvePlayerMovement(0, 37.2 + S + P, 8.0, 37.2 + S + P, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(spaceMotorWalk).toEqual({ x: 8.0, z: 37.2 + S + P });

    const blockedMossyHero = resolvePlayerMovement(-22.5, 41.5 + S + KZ, -22.5, 44.0 + S + KZ, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedMossyHero.z).toBe(41.5 + S + KZ);

    const blockedSeBench = resolvePlayerMovement(11.4, 43.2 + S + R, 11.4, 45.4 + S + R, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedSeBench.z).toBe(43.2 + S + R);

    const blockedSouthWall = resolvePlayerMovement(0, 37.8 + S + P, 0, 39.2 + S + P, PLAYER_RADIUS, LAB_COLLIDERS, false);
    expect(blockedSouthWall.z).toBe(37.8 + S + P);

    // Build and verify all realistic courtyard landmarks, cars, restroom wing, relocated portal, quality scaling, and clean disposal
    const scene = new THREE.Scene();
    const courtyard = buildLabCourtyard(scene, { loadExternalModels: false });

    expect(courtyard.group.getObjectByName('LabExteriorShell')).toBeDefined();
    const mainPaver = courtyard.group.getObjectByName('MainCourtyardPaverFloor');
    expect(mainPaver).toBeDefined();
    courtyard.group.updateMatrixWorld(true);
    const mainPaverBox = new THREE.Box3().setFromObject(mainPaver!);
    expect(mainPaverBox.min.z).toBeGreaterThanOrEqual(ROOM_DEPTH / 2);
    expect(courtyard.group.getObjectByName('GedungHitsRadio')).toBeDefined();
    expect(courtyard.group.getObjectByName('PosSatpamBuilding')).toBeDefined();
    expect(courtyard.group.getObjectByName('UnikomBebasNarkobaSign')).toBeDefined();
    expect(courtyard.group.getObjectByName('OldTerracottaBuilding')).toBeDefined();
    expect(courtyard.group.getObjectByName('TempatHimaUnikom')).toBeDefined();
    expect(courtyard.group.getObjectByName('LorongHimaCoveredCorridor')).toBeDefined();
    expect(courtyard.group.getObjectByName('UnikomSkylineTower')).toBeDefined();
    expect(courtyard.group.getObjectByName('UnikomTwoStoryBuilding')).toBeDefined();
    expect(courtyard.group.getObjectByName('UnikomTwoStoryBuilding')!.position.x).toBeCloseTo(
      COURTYARD_EAST_BUILDING_OFFSET,
      3
    );
    expect(courtyard.group.getObjectByName('UnikomTwoStoryBuilding')!.position.y).toBeCloseTo(
      COURTYARD_PARKING_Y,
      3
    );
    expect(courtyard.group.getObjectByName('UnikomTwoStoryBuilding')!.position.z).toBeCloseTo(
      COURTYARD_EAST_WING_Z_OFFSET,
      3
    );
    expect(courtyard.group.getObjectByName('CourtyardTanjakanRamp')).toBeDefined();
    expect(courtyard.group.getObjectByName('UnikomRestroomWing')).toBeDefined();
    expect(courtyard.group.getObjectByName('PascaSarjanaCourtyardWing')).toBeDefined();
    expect(courtyard.group.getObjectByName('SouthNeighborTerracottaRoofs')).toBeDefined();
    expect(courtyard.group.getObjectByName('WestStreetBackdrop')).toBeDefined();

    // Lab veranda, lower yard, east ramp, then the raised parking deck.
    expect(getCourtyardGroundY(0, 0)).toBe(LAB_FLOOR_Y);
    expect(getCourtyardGroundY(-3.75, 8.6)).toBe(LAB_FLOOR_Y);
    const verandaStairMidX = (LAB_VERANDA_STAIR_BOUNDS.minX + LAB_VERANDA_STAIR_BOUNDS.maxX) * 0.5;
    expect(getCourtyardGroundY(verandaStairMidX, LAB_VERANDA_STAIR_BOUNDS.minZ)).toBeCloseTo(LAB_FLOOR_Y, 3);
    expect(
      getCourtyardGroundY(
        verandaStairMidX,
        (LAB_VERANDA_STAIR_BOUNDS.minZ + LAB_VERANDA_STAIR_BOUNDS.maxZ) * 0.5
      )
    ).toBeCloseTo(LAB_FLOOR_Y * 0.5, 3);
    expect(getCourtyardGroundY(verandaStairMidX, LAB_VERANDA_STAIR_BOUNDS.maxZ)).toBeCloseTo(0, 3);
    expect(getCourtyardGroundY(0, 10.2)).toBe(LAB_FLOOR_Y);
    expect(getCourtyardGroundY(0, 11.2)).toBe(0);
    expect(getCourtyardGroundY(0, 18.0)).toBe(0); // Spacious flat setback in front of Lab
    expect(getCourtyardGroundY(POS_SATPAM_PORTAL_POSE.x, POS_SATPAM_PORTAL_POSE.z)).toBe(0);
    expect(getCourtyardGroundY(0, 29.0 + S + R)).toBe(0); // Widened lower corridor in front of shifted South wall
    expect(getCourtyardGroundY(-16.0, HITS.guardStart)).toBe(0); // Level path behind the security post
    expect(getCourtyardGroundY(0, 26.8 + S + L + R)).toBeCloseTo(COURTYARD_PARKING_Y, 3); // Immediate 90-degree step up to Upper Plaza
    expect(getCourtyardGroundY(12.5, 29.0 + S + R)).toBe(0); // Flat lower yard in front of shifted retaining wall
    expect(getCourtyardGroundY(18.0, COURTYARD_EAST_RAMP_MIN_Z)).toBe(0); // Base of relocated East Tanjakan
    expect(getCourtyardGroundY(18.0, (COURTYARD_EAST_RAMP_MIN_Z + COURTYARD_SOUTH_RAMP_MAX_Z) / 2)).toBeCloseTo(COURTYARD_PARKING_Y * 0.5, 2); // Midpoint of relocated East Tanjakan ramp
    expect(getCourtyardGroundY(18.0, 27.5 + S + R)).toBeCloseTo(COURTYARD_PARKING_Y, 3); // Flat landing at top of Tanjakan
    expect(getCourtyardGroundY(19.0, 18.0 + S + EWZ)).toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y, 3); // Raised terrace inside KELAS aisle
    expect(getCourtyardGroundY(-14.0, 32.0 + S + L + R)).toBeCloseTo(COURTYARD_PARKING_Y, 3);
    expect(getCourtyardGroundY(4.0, 31.0 + S + L + R)).toBeCloseTo(COURTYARD_PARKING_Y, 3);
    expect(courtyard.group.getObjectByName('SouthTallConcreteWall')).toBeDefined();
    expect(courtyard.group.getObjectByName('CoveredParkingShelter')).toBeDefined();
    expect(courtyard.group.getObjectByName('CarParkingLot')).toBeDefined();
    expect(courtyard.group.getObjectByName('CourtyardBanyanTree')).toBeDefined();
    expect(courtyard.group.getObjectByName('CourtyardPalmTrunks')).toBeDefined();
    expect(courtyard.group.getObjectByName('CourtyardBenches')).toBeDefined();
    expect(courtyard.group.getObjectByName('CourtyardMotorcycles')).toBeDefined();
    expect(courtyard.group.getObjectByName('LabBetuahDoorPortal')).toBeDefined();

    const portalHitbox = courtyard.interactables.find(
      (obj) => obj.userData?.part === 'LAB_EXIT_PORTAL'
    );
    expect(portalHitbox).toBeDefined();
    expect(portalHitbox!.name).toBe('LabExitPortalHitbox');

    courtyard.applyQuality('LOW');
    courtyard.applyQuality('MEDIUM');
    courtyard.applyQuality('HIGH');
    courtyard.update(0.016, 1500, 1, true);
    courtyard.update(0.016, 2000, 0, false);
    courtyard.dispose();
  });

  it('disables Papan Tulis and Denah PC whenever the player leaves the Lab room or enters Betuah', () => {
    expect(isInsideLabRoom(SPAWN_POSE.x, SPAWN_POSE.z)).toBe(true);
    expect(isInsideLabRoom(-3.75, 8.6)).toBe(false);
    expect(isInsideLabRoom(POS_SATPAM_PORTAL_POSE.x, POS_SATPAM_PORTAL_POSE.z)).toBe(false);

    useLabStore.getState().resetLabSession();
    useLabStore.getState().startRoaming();
    // The player wakes up in the kost, so lab tools start disabled until they walk into the Lab
    expect(useLabStore.getState().playerInLabRoom).toBe(false);
    useLabStore.getState().setLocatorOpen(true);
    expect(useLabStore.getState().locatorOpen).toBe(false);
    useLabStore.getState().setPlayerInLabRoom(true);

    // Allowed inside Lab room
    useLabStore.getState().setLocatorOpen(true);
    expect(useLabStore.getState().locatorOpen).toBe(true);

    // Stepping outside Lab room into UNIKOM courtyard auto-closes Denah PC & blocks Whiteboard/Denah PC
    useLabStore.getState().setPlayerInLabRoom(false);
    expect(useLabStore.getState().locatorOpen).toBe(false);
    useLabStore.getState().setLocatorOpen(true);
    expect(useLabStore.getState().locatorOpen).toBe(false);
    useLabStore.getState().focusWhiteboard();
    expect(useLabStore.getState().whiteboardFocused).toBe(false);

    // Also blocked in Betuah
    useLabStore.getState().teleportToLocation('BETUAH');
    expect(useLabStore.getState().playerInLabRoom).toBe(false);
    useLabStore.getState().setLocatorOpen(true);
    expect(useLabStore.getState().locatorOpen).toBe(false);
    useLabStore.getState().focusWhiteboard();
    expect(useLabStore.getState().whiteboardFocused).toBe(false);

    useLabStore.getState().resetLabSession();
  });

  it('builds 4 interactive UNIKOM Courtyard WC stalls with hinged open/close doors and dynamic stall collision', () => {
    const S = COURTYARD_SOUTH_OFFSET;
    const E = COURTYARD_EAST_BUILDING_OFFSET;
    const EWZ = COURTYARD_EAST_WING_Z_OFFSET;
    // Player can walk through breezeway (z=27.2+S+EWZ) onto the Restroom Wing walkway (x=18.8)
    const breezeway = resolvePlayerMovement(14.5, 27.2 + S + EWZ, 18.8, 27.2 + S + EWZ, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(breezeway).toEqual({ x: 18.8, z: 27.2 + S + EWZ });

    // Player can walk freely down the widened empty central motorcycle aisle between left scooters & shifted UNIKOM classroom wing
    const centralBikeAisle = resolvePlayerMovement(19.0, 24.0 + S + EWZ, 19.0, 15.5 + S + EWZ, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(centralBikeAisle).toEqual({ x: 19.0, z: 15.5 + S + EWZ });
    expect(getCourtyardGroundY(19.0, 18.0 + S + EWZ)).toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y, 3);

    const wc0Z = COURTYARD_WC_STALLS[0].doorZ;
    const frontOfWc0 = resolvePlayerMovement(18.8, 27.2 + S + EWZ, 18.8, wc0Z, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(frontOfWc0).toEqual({ x: 18.8, z: wc0Z });
    expect(getCourtyardGroundY(18.8, wc0Z)).toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y, 3);

    // Closed WC door blocks walking through the shifted doorway threshold (x = 20.18 + E)
    const blockedClosed = resolvePlayerMovement(
      19.5 + E,
      wc0Z,
      20.2 + E,
      wc0Z,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [false, false, false, false]
    );
    expect(blockedClosed.x).toBe(19.5 + E);

    // Opening WC Pria 1 lets player walk straight through the doorway & inside the WC stall, while back wall remains solid
    const throughDoorWc0 = resolvePlayerMovement(
      19.5 + E,
      wc0Z,
      20.2 + E,
      wc0Z,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [true, false, false, false]
    );
    expect(throughDoorWc0.x).toBe(20.2 + E);
    const insideWc0 = resolvePlayerMovement(
      20.2 + E,
      wc0Z,
      21.4 + E,
      wc0Z,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [true, false, false, false]
    );
    expect(insideWc0.x).toBe(21.4 + E);
    expect(getCourtyardGroundY(21.4 + E, wc0Z)).toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y, 3);

    const blockedBackWall = resolvePlayerMovement(
      21.4 + E,
      wc0Z,
      23.2 + E,
      wc0Z,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [true, false, false, false]
    );
    expect(blockedBackWall.x).toBe(21.4 + E);

    // Verify all 4 door pivots, hitboxes, interiors, and smooth hinge swing animation
    const scene = new THREE.Scene();
    const courtyard = buildLabCourtyard(scene, { loadExternalModels: false });
    expect(COURTYARD_WC_STALLS).toHaveLength(4);
    for (let i = 0; i < 4; i += 1) {
      expect(courtyard.group.getObjectByName(`CourtyardWcDoorPivot-${i}`)).toBeDefined();
      expect(courtyard.group.getObjectByName(`CourtyardWcInterior-${i}`)).toBeDefined();
      expect(
        courtyard.interactables.find((o) => o.userData?.part === `COURTYARD_WC_DOOR_${i}`)
      ).toBeDefined();
    }

    const pivot0 = courtyard.group.getObjectByName('CourtyardWcDoorPivot-0')!;
    const pivot1 = courtyard.group.getObjectByName('CourtyardWcDoorPivot-1')!;
    for (let step = 0; step < 30; step += 1) {
      courtyard.update(0.05, step * 50, 1, true, [true, false, false, true]);
    }
    expect(pivot0.rotation.y).toBeGreaterThan(1.4);
    expect(pivot1.rotation.y).toBeCloseTo(0, 2);

    // Store toggle + remote sync
    useLabStore.getState().resetLabSession();
    useLabStore.getState().toggleCourtyardWcDoor(2);
    expect(useLabStore.getState().courtyardWcDoorsOpen).toEqual([false, false, true, false]);
    useLabStore.getState().applyRemoteRoomEnvironment({
      courtyardWcDoorsOpen: [true, true, false, false],
    });
    expect(useLabStore.getState().courtyardWcDoorsOpen).toEqual([true, true, false, false]);
    useLabStore.getState().resetLabSession();

    courtyard.dispose();
  });

  it('supports climbable blue stairs into Pasca Sarjana L2 classroom, enterable Hits Radio 103.9 FM studio, open Lorong Fotokopi/Kios Kopi, living NPCs/traffic, and expanded Dipati Ukur sidewalk', () => {
    const R = COURTYARD_RAMP_AND_CLASS_SHIFT_Z;
    // 1. Climbable blue stairs -> L2 skybridge -> L2 Classroom / Sekretariat Legislatif UNIKOM
    const stairMidZ = (COURTYARD_BLUE_STAIR_BOUNDS.minZ + COURTYARD_BLUE_STAIR_BOUNDS.maxZ) * 0.5;
    const stairBottomY = getCourtyardGroundY(COURTYARD_BLUE_STAIR_BOUNDS.minX, stairMidZ, 1.34);
    const stairMidY = getCourtyardGroundY(
      (COURTYARD_BLUE_STAIR_BOUNDS.minX + COURTYARD_BLUE_STAIR_BOUNDS.maxX) * 0.5,
      stairMidZ,
      1.34
    );
    const stairTopY = getCourtyardGroundY(COURTYARD_BLUE_STAIR_BOUNDS.maxX, stairMidZ, 3.2);
    expect(stairBottomY).toBeCloseTo(COURTYARD_RESTROOM_TERRACE_Y, 2);
    expect(stairMidY).toBeGreaterThan(2.5);
    expect(stairTopY).toBeCloseTo(COURTYARD_L2_FLOOR_Y, 2);

    // Walking onto L2 skybridge & through South doorway into Left TERAS + KELAS 201 / KELAS 202
    const skybridgeY = getCourtyardGroundY(26.0, 47.5 + R, COURTYARD_L2_FLOOR_Y);
    expect(skybridgeY).toBeCloseTo(COURTYARD_L2_FLOOR_Y, 2);
    const enterLeftTeras = resolvePlayerMovement(
      25.9,
      45.2 + R,
      25.9,
      43.2 + R,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [false, false, false, false],
      COURTYARD_L2_FLOOR_Y
    );
    expect(enterLeftTeras).toEqual({ x: 25.9, z: 43.2 + R });
    const enterKelas201 = resolvePlayerMovement(
      27.2,
      43.0 + R,
      27.2,
      38.0 + R,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [false, false, false, false],
      COURTYARD_L2_FLOOR_Y
    );
    expect(enterKelas201).toEqual({ x: 27.2, z: 38.0 + R });
    expect(getCourtyardGroundY(27.2, 38.0 + R, COURTYARD_L2_FLOOR_Y)).toBeCloseTo(COURTYARD_L2_FLOOR_Y, 2);

    const walkLeftTerasTo202 = resolvePlayerMovement(
      27.2,
      43.0 + R,
      33.0,
      43.0 + R,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [false, false, false, false],
      COURTYARD_L2_FLOOR_Y
    );
    expect(walkLeftTerasTo202).toEqual({ x: 33.0, z: 43.0 + R });
    const enterKelas202 = resolvePlayerMovement(
      33.0,
      43.0 + R,
      33.0,
      38.0 + R,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [false, false, false, false],
      COURTYARD_L2_FLOOR_Y
    );
    expect(enterKelas202).toEqual({ x: 33.0, z: 38.0 + R });
    expect(getCourtyardGroundY(33.0, 38.0 + R, COURTYARD_L2_FLOOR_Y)).toBeCloseTo(COURTYARD_L2_FLOOR_Y, 2);

    // Walking South across Skybridge -> Right TERAS -> WC L2, KELAS 203, & KELAS 204
    const enterRightTeras = resolvePlayerMovement(
      25.9,
      48.0 + R,
      27.0,
      52.8 + R,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [false, false, false, false],
      COURTYARD_L2_FLOOR_Y
    );
    expect(enterRightTeras).toEqual({ x: 27.0, z: 52.8 + R });
    const enterL2Wc = resolvePlayerMovement(
      27.0,
      52.8 + R,
      27.0,
      58.0 + R,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [false, false, false, false],
      COURTYARD_L2_FLOOR_Y
    );
    expect(enterL2Wc).toEqual({ x: 27.0, z: 58.0 + R });
    expect(getCourtyardGroundY(27.0, 58.0 + R, COURTYARD_L2_FLOOR_Y)).toBeCloseTo(COURTYARD_L2_FLOOR_Y, 2);

    const enterKelas203 = resolvePlayerMovement(
      33.65,
      52.8 + R,
      33.65,
      58.0 + R,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [false, false, false, false],
      COURTYARD_L2_FLOOR_Y
    );
    expect(enterKelas203).toEqual({ x: 33.65, z: 58.0 + R });
    expect(getCourtyardGroundY(33.65, 58.0 + R, COURTYARD_L2_FLOOR_Y)).toBeCloseTo(COURTYARD_L2_FLOOR_Y, 2);

    const enterKelas204 = resolvePlayerMovement(
      41.35,
      52.8 + R,
      41.35,
      58.0 + R,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [false, false, false, false],
      COURTYARD_L2_FLOOR_Y
    );
    expect(enterKelas204).toEqual({ x: 41.35, z: 58.0 + R });
    expect(getCourtyardGroundY(41.35, 58.0 + R, COURTYARD_L2_FLOOR_Y)).toBeCloseTo(COURTYARD_L2_FLOOR_Y, 2);

    // L2 skybridge East parapet prevents falling off into inner atrium
    const blockedL2Rail = resolvePlayerMovement(
      26.8,
      48.0 + R,
      27.9,
      48.0 + R,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [false, false, false, false],
      COURTYARD_L2_FLOOR_Y
    );
    expect(blockedL2Rail.x).toBe(26.8);

    // 2. Enterable Gedung Hits Radio 103.9 FM Studio through East doorway (z = 18.2), seamlessly connected South into Pos Satpam room
    const enterRadioStudio = resolvePlayerMovement(-12.2, 18.2, -14.5, 18.2, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(enterRadioStudio).toEqual({ x: -14.5, z: 18.2 });
    const intoUnifiedSatpam = resolvePlayerMovement(-16.0, 22.0, -16.0, 27.5, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(intoUnifiedSatpam).toEqual({ x: -16.0, z: 27.5 });
    const blockedSatpamSouthWall = resolvePlayerMovement(-16.0, 30.8, -16.0, 32.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedSatpamSouthWall.z).toBe(30.8);
    expect(computeHitsRadioProximity(-16.0, 18.2, true, false)).toBe(1.0);
    expect(computeHitsRadioProximity(0, 0, true, true)).toBe(0);
    expect(getHitsRadioStation(1).freqLabel).toContain('103.9 FM');

    // 3. Open LORONG -> Fotokopi & Kios Kopi Kampus (z = 4.2 is now open; counter at z = -0.35 blocks)
    const walkToKios = resolvePlayerMovement(-8.9, 6.0, -8.9, 2.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(walkToKios).toEqual({ x: -8.9, z: 2.0 });
    const blockedKiosCounter = resolvePlayerMovement(-8.9, 1.2, -8.9, -0.4, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedKiosCounter.z).toBe(1.2);

    // 4. Verify 3D scene nodes & interactables for living world + all 3 courtyard expansions
    const scene = new THREE.Scene();
    const courtyard = buildLabCourtyard(scene, { loadExternalModels: false });
    expect(courtyard.group.getObjectByName('WestStreetAnimatedTraffic')).toBeDefined();
    expect(courtyard.group.getObjectByName('NpcPakSatpam')).toBeDefined();
    expect(courtyard.group.getObjectByName('NpcKucingKampusBench')).toBeDefined();
    expect(courtyard.group.getObjectByName('NpcMahasiswa1')).toBeDefined();
    expect(courtyard.group.getObjectByName('KelasL2SekretariatLegislatif')).toBeDefined();
    expect(courtyard.group.getObjectByName('KelasL2LeftTeras')).toBeDefined();
    expect(courtyard.group.getObjectByName('KelasL2RightTeras')).toBeDefined();
    expect(courtyard.group.getObjectByName('KelasL2Room201')).toBeDefined();
    expect(courtyard.group.getObjectByName('KelasL2Room202')).toBeDefined();
    expect(courtyard.group.getObjectByName('KelasL2Wc')).toBeDefined();
    expect(courtyard.group.getObjectByName('KelasL2Room203')).toBeDefined();
    expect(courtyard.group.getObjectByName('KelasL2Room204')).toBeDefined();
    expect(courtyard.group.getObjectByName('HitsRadioStudioInterior')).toBeDefined();
    expect(courtyard.group.getObjectByName('PosSatpamUnifiedInterior')).toBeDefined();
    expect(courtyard.group.getObjectByName('LorongFotokopiKiosKopi')).toBeDefined();
    expect(courtyard.interactables.some((o) => o.userData?.part === 'HITS_RADIO_CONSOLE')).toBe(true);
    expect(courtyard.interactables.some((o) => o.userData?.part === 'COURTYARD_KELAS_SEAT')).toBe(true);
    expect(courtyard.interactables.some((o) => o.userData?.part === 'COURTYARD_KIOS_PRINT')).toBe(true);
    expect(courtyard.interactables.some((o) => o.userData?.part === 'COURTYARD_KIOS_COFFEE')).toBe(true);

    // Advance animated traffic & NPCs smoothly without throwing
    courtyard.update(0.05, 1000, 1, true, [false, false, false, false], 2);
    courtyard.dispose();

    // 5. Verify expanded Jl. Dipati Ukur sidewalk near Warmindo Betuah
    const betuahParent = new THREE.Group();
    const betuahInteractables: THREE.Object3D[] = [];
    const street = buildBetuahDipatiUkurStreetscape(betuahParent, betuahInteractables, {
      loadExternalModels: false,
    });
    expect(street.group.getObjectByName('BetuahDipatiUkurZebraCross')).toBeDefined();
    expect(street.group.getObjectByName('BetuahMinimarketMini')).toBeDefined();
    expect(street.group.getObjectByName('BetuahGerobakBatagor')).toBeDefined();
    expect(street.group.getObjectByName('BetuahGerobakBubur')).toBeDefined();
    expect(street.group.getObjectByName('BetuahAngkotNgetem')).toBeDefined();
    expect(street.group.getObjectByName('NpcKucingBetuah')).toBeDefined();
    street.update(2.5);
    street.dispose();

    // 6. Store Hits Radio cycling & loading progress state
    useLabStore.getState().resetLabSession();
    const nextStation = useLabStore.getState().cycleHitsRadioStation();
    expect(nextStation).toBe(2);
    useLabStore.getState().setSceneLoadProgress({
      ready: false,
      percent: 78,
      stage: 'Pre-Compile Shader WebGL',
      detail: 'Test',
    });
    expect(useLabStore.getState().sceneLoadProgress.ready).toBe(false);
    useLabStore.getState().resetLabSession();
    expect(useLabStore.getState().sceneLoadProgress.ready).toBe(true);
  });

  it('connects Kampus Dago UNIKOM straight RIGHT (-Z) down real-life Jl. Dipati Ukur (~72m) to UNIKOM Gedung (Miracle & Smart Building) across the street', () => {
    const sx = DIPATI_UKUR_SHIFT_X;
    const kz = KAMPUS_DAGO_FRONT_SHIFT_Z;
    // 1. Walk straight out of Lapang Parkir through the open Kampus Dago UNIKOM Main Gate onto Jl. Dipati Ukur
    const exitKampusDagoGate = resolvePlayerMovement(-24.0, 45.6 + kz, -34.5 + sx, 45.6 + kz, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(exitKampusDagoGate).toEqual({ x: -34.5 + sx, z: 45.6 + kz });
    expect(getCourtyardGroundY(-38.5 + sx, 45.6 + kz)).toBeCloseTo(COURTYARD_UPPER_Y, 3);
    expect(getCourtyardGroundY(-31.6 + sx, 20.0)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);

    // 2. Turn RIGHT (-Z) and walk straight down Jl. Dipati Ukur (~72m to UNIKOM Miracle, ~130m to Smart Building entrance)
    const toUnikomMiracle = resolvePlayerMovement(-38.5 + sx, 45.6 + kz, -38.5 + sx, -44.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(toUnikomMiracle).toEqual({ x: -38.5 + sx, z: -44.0 });

    const toSmartBuildingRoad = resolvePlayerMovement(-38.5 + sx, -44.0, -38.5 + sx, -85.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(toSmartBuildingRoad).toEqual({ x: -38.5 + sx, z: -85.0 });

    // 3. Cross Jl. Dipati Ukur onto UNIKOM Gedung Baru Granite Forecourt Plaza (opposite side of street!) & stop cleanly at building facade
    const ontoUnikomPlaza = resolvePlayerMovement(-38.5 + sx, -85.0, -51.5 + sx, -85.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(ontoUnikomPlaza).toEqual({ x: -51.5 + sx, z: -85.0 });
    expect(getCourtyardGroundY(-51.5 + sx, -85.0)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);

    const blockedSmartLobby = resolvePlayerMovement(-56.5 + sx, -85.0, -58.4 + sx, -85.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedSmartLobby.x).toBe(-56.5 + sx);

    // 3B. Verify roadside gerobak & UNIKOM plaza planter colliders block walking through props
    const blockedGerobak = resolvePlayerMovement(-32.2 + sx, -20.1, -31.0 + sx, -20.1, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedGerobak.x).toBeLessThan(-31.65 + sx);
    // Gedung Miracle open cobble paving (z = -42..-24) must have zero invisible wall between sidewalk & parked scooters/car
    const openMiraclePaving = resolvePlayerMovement(-46.8 + sx, -33.0, -49.5 + sx, -33.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(openMiraclePaving).toEqual({ x: -49.5 + sx, z: -33.0 });
    // Smart Building North planter (unikom-planter-far at z = -113.2..-103.0) still blocks walking through
    const blockedPlanter = resolvePlayerMovement(-46.8 + sx, -108.0, -48.2 + sx, -108.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedPlanter.x).toBe(-46.8 + sx);
    // Smart Building sidewalk lion-base urns (unikom-smart-sidewalk-urn-1..5) block walking through from medallion sidewalk
    const blockedSidewalkUrn = resolvePlayerMovement(-45.6 + sx, -91.4, -47.5 + sx, -91.4, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedSidewalkUrn.x).toBeGreaterThanOrEqual(-46.27 + sx);
    // Walk into Gang Kecil North of UNIKOM Smart Building (z = -125.6 after -1.4m North shift) & stop cleanly at Harald Barbershop front wall (z = -131.0)
    const intoNorthAlley = resolvePlayerMovement(-46.5 + sx, -125.6, -53.0 + sx, -125.6, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(intoNorthAlley).toEqual({ x: -53.0 + sx, z: -125.6 });
    expect(getCourtyardGroundY(-53.0 + sx, -125.6)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);
    const blockedHaraldBuilding = resolvePlayerMovement(-48.5 + sx, -131.0, -52.0 + sx, -131.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedHaraldBuilding.x).toBeGreaterThanOrEqual(-49.7 + sx);

    // 3C. Walk onto Unikommart (Alfamart) parking apron aligned flush beside Tempat HIMA & verify building/SUV colliders
    const ontoUnikommartApron = resolvePlayerMovement(-31.5 + sx, -4.85, -28.0, -4.85, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(ontoUnikommartApron).toEqual({ x: -28.0, z: -4.85 });
    expect(getCourtyardGroundY(-32.0, -4.85)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);
    expect(getCourtyardGroundY(-28.0, -4.85)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);

    const blockedUnikommartWall = resolvePlayerMovement(-24.6, -2.5, -22.9, -2.5, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedUnikommartWall.x).toBeLessThan(-23.9);

    // Climb Unikommart front steps onto elevated tiled porch & walk inside through open double glass doors
    const ontoUnikommartPorch = resolvePlayerMovement(-26.0, -4.85, -24.2, -4.85, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(ontoUnikommartPorch).toEqual({ x: -24.2, z: -4.85 });
    expect(getCourtyardGroundY(-24.2, -4.85)).toBeCloseTo(COURTYARD_UPPER_Y + 0.8, 3);

    const insideUnikommart = resolvePlayerMovement(-24.2, -4.85, -21.9, -4.85, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(insideUnikommart).toEqual({ x: -21.9, z: -4.85 });
    expect(getCourtyardGroundY(-21.9, -4.85)).toBeCloseTo(COURTYARD_UPPER_Y + 0.8, 3);

    const blockedUnikommartRack3 = resolvePlayerMovement(-21.9, -4.85, -18.9, -4.85, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedUnikommartRack3.x).toBeLessThan(-19.6);

    const deepUnikommartAisle = resolvePlayerMovement(-21.9, -6.5, -16.7, -6.5, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(deepUnikommartAisle).toEqual({ x: -16.7, z: -6.5 });
    expect(getCourtyardGroundY(-16.7, -6.5)).toBeCloseTo(COURTYARD_UPPER_Y + 0.8, 3);

    const rearCrossAisle = resolvePlayerMovement(-16.7, -6.5, -16.7, -3.5, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(rearCrossAisle).toEqual({ x: -16.7, z: -3.5 });
    expect(getCourtyardGroundY(-16.7, -3.5)).toBeCloseTo(COURTYARD_UPPER_Y + 0.8, 3);

    const blockedUnikommartSuv = resolvePlayerMovement(-26.2, -0.5, -26.2, 1.45, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedUnikommartSuv.z).toBeLessThan(0.45);

    // 3D. Walk smoothly from Jl. Dipati Ukur West sidewalk into flush Warung Nasi SPG forecourt & through open sliding doorway into tiled interior
    const ontoWarungSpgForecourt = resolvePlayerMovement(-46.2 + sx, -19.85, -49.5 + sx, -19.85, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(ontoWarungSpgForecourt).toEqual({ x: -49.5 + sx, z: -19.85 });
    expect(getCourtyardGroundY(-49.5 + sx, -19.85)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);

    const insideWarungSpg = resolvePlayerMovement(-49.5 + sx, -19.85, -54.5 + sx, -19.85, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(insideWarungSpg).toEqual({ x: -54.5 + sx, z: -19.85 });
    expect(getCourtyardGroundY(-54.5 + sx, -19.85)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);

    // Verify cyan-circle north dividing wall & interior food display vitrine block cleanly
    const blockedWarungNorthWall = resolvePlayerMovement(-49.5 + sx, -22.25, -49.5 + sx, -23.35, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedWarungNorthWall.z).toBe(-22.25);
    const blockedWarungEtalase = resolvePlayerMovement(-53.5 + sx, -19.85, -53.5 + sx, -21.25, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedWarungEtalase.z).toBe(-19.85);

    // 3E. Walk smoothly off Jl. Dipati Ukur sidewalk down BOTH widened descending basement ramps on Miracle's right side!
    // Ramp #1 (z = -56.8..-59.75 wide mouth -> z = -58.35 gate): widened Miracle descending concrete basement ramp
    const ramp1WideMouth = resolvePlayerMovement(-49.2 + sx, -57.2, -49.2 + sx, -59.1, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(ramp1WideMouth).toEqual({ x: -49.2 + sx, z: -59.1 });
    expect(getCourtyardGroundY(-49.2 + sx, -57.4)).toBeLessThan(COURTYARD_UPPER_Y + 0.05);
    const ramp1MidSpan = resolvePlayerMovement(-51.5 + sx, -57.2, -51.5 + sx, -60.2, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(ramp1MidSpan).toEqual({ x: -51.5 + sx, z: -60.2 });

    const miracleRampMid = resolvePlayerMovement(-46.2 + sx, -58.35, -53.0 + sx, -58.35, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(miracleRampMid).toEqual({ x: -53.0 + sx, z: -58.35 });
    expect(getCourtyardGroundY(-53.0 + sx, -58.35)).toBeLessThan(COURTYARD_UPPER_Y - 0.65);

    const miracleRampGateFront = resolvePlayerMovement(-53.0 + sx, -58.35, -57.8 + sx, -58.35, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(miracleRampGateFront).toEqual({ x: -57.8 + sx, z: -58.35 });
    expect(getCourtyardGroundY(-57.8 + sx, -58.35)).toBeLessThan(COURTYARD_UPPER_Y - 1.35);

    const blockedIronGate = resolvePlayerMovement(-59.2 + sx, -58.35, -60.6 + sx, -58.35, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedIronGate.x).toBeGreaterThan(-59.95 + sx);

    // Ramp #2 (wide street mouth z = -59.80..-65.92 funneling into -62.08..-65.55 portal):
    const wideRampMouthSpan = resolvePlayerMovement(-49.2 + sx, -60.3, -49.2 + sx, -65.1, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(wideRampMouthSpan).toEqual({ x: -49.2 + sx, z: -65.1 });
    expect(getCourtyardGroundY(-49.2 + sx, -60.3)).toBeLessThan(COURTYARD_UPPER_Y);
    expect(getCourtyardGroundY(-49.2 + sx, -65.1)).toBeLessThan(COURTYARD_UPPER_Y);

    const downBasementMid = resolvePlayerMovement(-46.2 + sx, -63.15, -53.7 + sx, -63.15, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(downBasementMid).toEqual({ x: -53.7 + sx, z: -63.15 });
    expect(getCourtyardGroundY(-53.7 + sx, -63.15)).toBeLessThan(COURTYARD_UPPER_Y - 1.0);

    const intoBasementPortal = resolvePlayerMovement(-53.7 + sx, -63.15, -60.5 + sx, -63.15, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(intoBasementPortal).toEqual({ x: -60.5 + sx, z: -63.15 });
    const basementFloorY = getCourtyardGroundY(-60.5 + sx, -63.15);
    expect(basementFloorY).toBeLessThan(COURTYARD_UPPER_Y - 2.2);

    // Explore deep inside the underground basement garage under Smart Building using basement floor elevation
    const insideBasementGarage = resolvePlayerMovement(
      -60.5 + sx,
      -63.15,
      -63.0 + sx,
      -70.0,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [false, false, false, false],
      basementFloorY
    );
    expect(insideBasementGarage).toEqual({ x: -63.0 + sx, z: -70.0 });
    // The ramp landing (-2.65m) continues as an interior grooved ramp down to the real-life-depth B1 floor (-3.94m)
    const innerRampY = getCourtyardGroundY(-63.0 + sx, -70.0, basementFloorY);
    expect(innerRampY).toBeCloseTo(COURTYARD_UPPER_Y + 0.08 + getUnikomSouthInnerRampOffset(-70.0), 3);
    expect(innerRampY).toBeLessThan(basementFloorY);
    expect(getCourtyardGroundY(-63.0 + sx, -78.0, innerRampY)).toBeCloseTo(
      COURTYARD_UPPER_Y + 0.08 + UNIKOM_BASEMENT_FLOOR_OFFSET,
      3
    );

    // Underground West concrete wall stops player cleanly (expanded 27.4m B1 basement hall ends at sx = -85.8)
    const blockedBasementWest = resolvePlayerMovement(
      -85.0 + sx,
      -69.0,
      -86.2 + sx,
      -69.0,
      PLAYER_RADIUS,
      LAB_COLLIDERS,
      true,
      [false, false, false, false],
      basementFloorY
    );
    expect(blockedBasementWest.x).toBeGreaterThan(-85.8 + sx);

    // 3F. Walk smoothly along the 1-car-wide S-curved UNIKOM Smart Building lobby driveway (South entry -> Porte-Cochere -> North exit)
    const lobbySouthEntry = resolvePlayerMovement(-46.5 + sx, -66.9, -51.6 + sx, -67.35, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(lobbySouthEntry).toEqual({ x: -51.6 + sx, z: -67.35 });
    const lobbyPorteDropoff = resolvePlayerMovement(-54.5 + sx, -75.0, -54.5 + sx, -91.6, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(lobbyPorteDropoff).toEqual({ x: -54.5 + sx, z: -91.6 });
    const lobbyNorthExit = resolvePlayerMovement(-51.6 + sx, -116.5, -46.5 + sx, -117.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(lobbyNorthExit).toEqual({ x: -46.5 + sx, z: -117.0 });

    // 4. Verify all real-life satellite-matched Bandung street & UNIKOM Gedung 3D landmarks exist in the scene
    const scene = new THREE.Scene();
    const courtyard = buildLabCourtyard(scene, { loadExternalModels: false });
    expect(courtyard.group.getObjectByName('KampusDagoMainGate')).toBeDefined();
    expect(courtyard.group.getObjectByName('JlDipatiUkurStraightCorridor')).toBeDefined();
    expect(courtyard.group.getObjectByName('DipatiUkurWestRukoRow')).toBeDefined();
    expect(courtyard.group.getObjectByName('UnikomNorthParkingGapLot')).toBeDefined();
    expect(courtyard.group.getObjectByName('BankBriMandiriDipatiUkur')).toBeUndefined();
    expect(courtyard.group.getObjectByName('DipatiUkurHeritageHousesRow')).toBeDefined();
    expect(courtyard.group.getObjectByName('SppgLebakGedeBuilding')).toBeDefined();
    expect(courtyard.group.getObjectByName('UnikommartAlfamart')).toBeDefined();
    expect(courtyard.group.getObjectByName('DipatiUkurOppositeWhiteHall')).toBeDefined();
    expect(courtyard.group.getObjectByName('GedungBaruUnikomSmartBuilding')).toBeDefined();
    expect(courtyard.group.getObjectByName('UnikomSmartBuildingTowerCore')).toBeDefined();
    expect(courtyard.group.getObjectByName('UnikomMiracleWing')).toBeDefined();
    expect(courtyard.group.getObjectByName('BandungStreetBotanicalCanopies')).toBeDefined();
    expect(courtyard.group.getObjectByName('DipatiUkurAnimatedTraffic')).toBeDefined();

    // 5. Regression guard: NO mesh in DagoToUnikomStreetCorridor may intrude into Lab Room, Lorong Kios, Lower Courtyard, or Upper Car Lot!
    courtyard.group.updateMatrixWorld(true);
    const streetCorridor = courtyard.group.getObjectByName('DagoToUnikomStreetCorridor');
    expect(streetCorridor).toBeDefined();
    const intrudingMeshes: string[] = [];
    const box = new THREE.Box3();
    streetCorridor?.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      box.setFromObject(mesh);
      const hitsLab = box.max.x > -8.0 && box.max.z > -8.0 && box.min.z < 8.0;
      const hitsKios = box.max.x > -11.8 && box.max.z > -2.0 && box.min.z < 5.0;
      // 2cm tolerance: the HITS Radio main station roof eave ends at x = -12.99 (now visible to this guard because the
      // station is batched as its own cull zone inside the corridor instead of in the root batch)
      const hitsLowerCourtyard = box.max.x > -12.98 && box.max.z > 7.5 && box.min.z < 32.0;
      const hitsUpperCarLot = box.max.x > -24.5 && box.max.z > 37.1 && box.min.z < 40.0;
      if (hitsLab || hitsKios || hitsLowerCourtyard || hitsUpperCarLot) {
        intrudingMeshes.push(mesh.name || 'unnamed');
      }
    });
    expect(intrudingMeshes).toEqual([]);

    // Advance animated Dipati Ukur traffic smoothly
    courtyard.update(0.05, 5000, 1, true);
    courtyard.dispose();
  });

  it('keeps the Jackal entry clear and follows the slope to the Circle K landing', () => {
    const street = DIPATI_UKUR_SHIFT_X;
    const sw = COURTYARD_UPPER_Y + .08;
    for (const z of [-101, -99, -98]) {
      const start = street - 31.25;
      const end = street - 21.1;
      const p = resolvePlayerMovement(start, z, end, z, PLAYER_RADIUS, LAB_COLLIDERS, true);
      expect(p.x).toBeCloseTo(end, 3);
      expect(getCourtyardGroundY(street - 28.6, z)).toBeCloseTo(sw + .02, 3);
      expect(getCourtyardGroundY(street - 24.475, z)).toBeCloseTo(sw + .585, 3);
      expect(getCourtyardGroundY(street - 20.35, z)).toBeCloseTo(sw + 1.15, 3);
    }
    expect(getCourtyardGroundY(street + 4.6, -110.4)).toBeCloseTo(sw + .585, 3);
  });

  it('audits all corridor buildings & obstacles for zero invisible walls and solid anti-walkthrough colliders', () => {
    const sx = DIPATI_UKUR_SHIFT_X;
    // 1. Open Hits Unikom Radio parking aprons are completely walkable at street elevation including the +3m setback (no stale invisible wall!)
    const walkToAnnexApron = resolvePlayerMovement(-30.5 + sx, 15.0, -26.5, 15.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(walkToAnnexApron).toEqual({ x: -26.5, z: 15.0 });
    expect(getCourtyardGroundY(-31.5, 15.0)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 4);
    expect(getCourtyardGroundY(-26.5, 15.0)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 4);

    // The parked annex car spans x -27.45..-23.22. Walk around its nose.
    const walkToMainApron = resolvePlayerMovement(-28.5, 15.0, -28.5, 28.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(walkToMainApron.x).toBeCloseTo(-28.5);
    expect(walkToMainApron.z).toBeCloseTo(28);
    expect(getCourtyardGroundY(-31.5, 28.0)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 4);
    expect(getCourtyardGroundY(-27.0, 28.0)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 4);

    // 2. Solid walls stop players cleanly without walking through visible buildings or barriers
    const blockedHitsAnnex = resolvePlayerMovement(-26.5, 15.0, -23.0, 15.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedHitsAnnex.x).toBeLessThanOrEqual(-23.38 - PLAYER_RADIUS);
    expect(blockedHitsAnnex.x).toBeGreaterThan(-23.38 - PLAYER_RADIUS - .12);

    const blockedHitsMain = resolvePlayerMovement(-27.0, 28.0, -20.0, 28.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedHitsMain.x).toBeLessThanOrEqual(-21.23 - PLAYER_RADIUS);

    // 2B. Deeply recessed HITS UNIKOM RADIO alcove ("menjorok ke dalam": z = 19.2..25.2) is walkable to x = -17.6 & stops at recessed Left Wing wall (-17.05)
    const intoRecessedAlcove = resolvePlayerMovement(-26.5, 23.5, -17.6, 23.5, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(intoRecessedAlcove.x).toBeCloseTo(-17.6);
    expect(intoRecessedAlcove.z).toBeCloseTo(23.5);
    expect(getCourtyardGroundY(-17.6, 23.5)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 4);

    const blockedRecessedLeftWing = resolvePlayerMovement(-17.6, 23.5, -16.5, 23.5, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedRecessedLeftWing.x).toBeLessThanOrEqual(-17.05);

    const blockedMasjid = resolvePlayerMovement(-46.0 + sx, 5.5, -48.5 + sx, 5.5, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedMasjid.x).toBeGreaterThanOrEqual(-47.2 + sx);

    const blockedOppositeSmart = resolvePlayerMovement(-31.0 + sx, -83.5, -28.5 + sx, -83.5, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedOppositeSmart.x).toBeLessThanOrEqual(-29.8 + sx);

    const blockedMiraclePlanter = resolvePlayerMovement(-48.5 + sx, -47.5, -50.5 + sx, -47.5, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedMiraclePlanter.x).toBeGreaterThanOrEqual(-49.45 + sx);

    const blockedMiracleChain = resolvePlayerMovement(-48.0 + sx, -54.0, -48.95 + sx, -54.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedMiracleChain.x).toBeGreaterThanOrEqual(-48.65 + sx);

    // 3. Audited collider fixes: stale Kampus Dago pillars removed, new courtyard/street props solid, studio East doorway wall non-bloated
    const openKampusGateSouthSide = resolvePlayerMovement(-24.8, 51.0, -27.2, 51.0, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(openKampusGateSouthSide.x).toBeCloseTo(-27.2, 8);
    expect(openKampusGateSouthSide.z).toBeCloseTo(51, 8);

    const blockedKampusGateScooters = resolvePlayerMovement(-27.2, 54.0, -27.2, 56.2, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedKampusGateScooters.z).toBeLessThan(55.3);

    const blockedUnikommartGazebos = resolvePlayerMovement(-28.5, -11.0, -28.5, -12.4, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedUnikommartGazebos.z).toBe(-11.0);

    const blockedHitsAlcoveScooters = resolvePlayerMovement(-18.0, 23.2, -18.0, 24.2, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedHitsAlcoveScooters.z).toBeLessThan(23.85);

    const blockedNarkobaSign = resolvePlayerMovement(-15.2, 33.43, -16.2, 33.43, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(blockedNarkobaSign.x).toBe(-15.2);
  });

  it('keeps front-of-Lab inside room bounds and releases Kampus Dago inner courtyard render cleanly upon exiting onto Jl. Dipati Ukur', () => {
    // Front half of Lab near whiteboard & lecturer desk (z = -6.0) is strictly inside Lab room and must never be culled
    expect(isInsideLabRoom(0, -6.0)).toBe(true);
    expect(isInsideLabRoom(0, -11.0)).toBe(false);

    const scene = new THREE.Scene();
    const courtyard = buildLabCourtyard(scene, { loadExternalModels: false });
    const kampusInner = courtyard.group.getObjectByName('KampusDagoInnerCullZone');
    const bikesGroup = courtyard.group.getObjectByName('CourtyardMotorcycles');
    expect(kampusInner).toBeDefined();
    expect(bikesGroup).toBeDefined();

    // 1. Inside Kampus Dago courtyard: both inner courtyard and bikes stay visible
    courtyard.update(0.016, 1000, 1.0, true, [false, false, false, false], 0, {
      x: -2.0,
      groundY: 0,
      z: 25.0,
      isRagdoll: false,
    });
    expect(kampusInner!.visible).toBe(true);
    expect(bikesGroup!.visible).toBe(true);

    // 2. Just outside Kampus Dago gate on Jl. Dipati Ukur: Stage 1 sheds deep occluded bikes/expansions while keeping gate view intact
    courtyard.update(0.016, 2000, 1.0, true, [false, false, false, false], 0, {
      x: -33.0,
      groundY: COURTYARD_UPPER_Y,
      z: 45.0,
      isRagdoll: false,
    });
    expect(kampusInner!.visible).toBe(true);
    expect(bikesGroup!.visible).toBe(false);

    // 3. Walking North along Jl. Dipati Ukur past HITS Radio: Stage 2 releases 100% of KampusDagoInnerCullZone
    courtyard.update(0.016, 3000, 1.0, true, [false, false, false, false], 0, {
      x: -38.0,
      groundY: COURTYARD_UPPER_Y,
      z: 5.0,
      isRagdoll: false,
    });
    expect(kampusInner!.visible).toBe(false);

    // 4. Walking back inside Kampus Dago gate restores both zones cleanly
    courtyard.update(0.016, 4000, 1.0, true, [false, false, false, false], 0, {
      x: -20.0,
      groundY: COURTYARD_UPPER_Y,
      z: 45.0,
      isRagdoll: false,
    });
    expect(kampusInner!.visible).toBe(true);
    expect(bikesGroup!.visible).toBe(true);

    courtyard.dispose();
  });

  it('keeps LabRoom lights invariant during geometry culling (zero shader recompile) and clamps renderDistance setting', () => {
    const scene = new THREE.Scene();
    const textures = createSharedLabTextures(WORKSTATION_IDS);
    const room = buildLabRoom(scene, textures);

    const lights: THREE.Light[] = [];
    room.group.traverse((obj) => {
      if ((obj as THREE.Light).isLight) {
        lights.push(obj as THREE.Light);
      }
    });
    expect(lights.length).toBeGreaterThanOrEqual(7);

    room.setGeometryVisible(false);
    expect(room.group.visible).toBe(true);
    expect(room.group.getObjectByName('LabInterior')?.visible).toBe(false);
    expect(room.group.getObjectByName('LabExteriorEntrance')?.visible).toBe(true);
    room.updateEntrance(true, false, .05);
    expect(room.group.getObjectByName('GlassDoorLeafPivot')?.rotation.y).toBeLessThan(0);
    for (const light of lights) {
      expect(light.visible).toBe(true);
      expect(light.intensity).toBe(0);
    }

    room.setGeometryVisible(true);
    expect(room.group.visible).toBe(true);
    expect(room.group.getObjectByName('LabInterior')?.visible).toBe(true);
    room.dispose();
    textures.dispose();

    const prevDist = useLabStore.getState().renderDistance;
    useLabStore.getState().updateSettings({ renderDistance: 10 });
    expect(useLabStore.getState().renderDistance).toBe(RENDER_DISTANCE_MIN);
    useLabStore.getState().updateSettings({ renderDistance: 999 });
    expect(useLabStore.getState().renderDistance).toBe(RENDER_DISTANCE_MAX);
    useLabStore.getState().updateSettings({ renderDistance: 130 });
    expect(useLabStore.getState().renderDistance).toBe(130);
    useLabStore.getState().updateSettings({ renderDistance: prevDist ?? RENDER_DISTANCE_DEFAULT });
  });

  it('shows the lab interior inside the room or near its entrance', () => {
    const doorX = -3.75, doorZ = 7.4;
    expect(shouldShowLabInterior(0, 0, false)).toBe(true);
    expect(shouldShowLabInterior(7, 0, true)).toBe(false);
    expect(shouldShowLabInterior(doorX, doorZ + 4.9, false)).toBe(true);
    expect(shouldShowLabInterior(doorX, doorZ + 6, false)).toBe(false);
    expect(shouldShowLabInterior(doorX, doorZ + 6, true)).toBe(true);
    expect(shouldShowLabInterior(doorX, doorZ + 7.1, true)).toBe(false);
  });

  it('keeps all Lab interior walls, desks, furniture, and veranda pillars solid at sunken LAB_FLOOR_Y (-0.50m)', () => {
    const wcClosed = [false, false, false, false] as const;

    // North, South, West, East interior Lab walls block movement at LAB_FLOOR_Y (-0.50m)
    expect(
      resolvePlayerMovement(0, -6.6, 0, -7.7, PLAYER_RADIUS, LAB_COLLIDERS, false, wcClosed, LAB_FLOOR_Y).z
    ).toBe(-6.6);
    expect(
      resolvePlayerMovement(0, 6.6, 0, 7.7, PLAYER_RADIUS, LAB_COLLIDERS, false, wcClosed, LAB_FLOOR_Y).z
    ).toBe(6.6);
    expect(
      resolvePlayerMovement(-4.4, 5.9, -5.5, 5.9, PLAYER_RADIUS, LAB_COLLIDERS, false, wcClosed, LAB_FLOOR_Y).x
    ).toBe(-4.4);
    expect(
      resolvePlayerMovement(4.4, 0, 5.5, 0, PLAYER_RADIUS, LAB_COLLIDERS, false, wcClosed, LAB_FLOOR_Y).x
    ).toBe(4.4);

    // Closed glass door blocks exit at LAB_FLOOR_Y; open glass door allows stepping onto veranda
    expect(
      resolvePlayerMovement(-3.75, 6.8, -3.75, 7.8, PLAYER_RADIUS, LAB_COLLIDERS, false, wcClosed, LAB_FLOOR_Y).z
    ).toBe(6.8);
    expect(
      resolvePlayerMovement(-3.75, 6.8, -3.75, 8.6, PLAYER_RADIUS, LAB_COLLIDERS, true, wcClosed, LAB_FLOOR_Y).z
    ).toBe(8.6);

    // PC-01 desk, server rack, wooden cabinet, lecturer desk, and veranda pillar all remain solid at LAB_FLOOR_Y
    const pc1 = getWorkstationSlot('PC-01');
    expect(
      resolvePlayerMovement(pc1.x, pc1.z - 0.9, pc1.x, pc1.z, PLAYER_RADIUS, LAB_COLLIDERS, false, wcClosed, LAB_FLOOR_Y).z
    ).toBe(pc1.z - 0.9);
    expect(
      resolvePlayerMovement(4.65, 6.0, 4.65, 6.8, PLAYER_RADIUS, LAB_COLLIDERS, false, wcClosed, LAB_FLOOR_Y).z
    ).toBe(6.0);
    expect(
      resolvePlayerMovement(3.4, 6.0, 3.4, 6.9, PLAYER_RADIUS, LAB_COLLIDERS, false, wcClosed, LAB_FLOOR_Y).z
    ).toBe(6.0);
    expect(
      resolvePlayerMovement(3.65, -5.2, 3.65, -6.0, PLAYER_RADIUS, LAB_COLLIDERS, false, wcClosed, LAB_FLOOR_Y).z
    ).toBe(-5.2);
    expect(
      resolvePlayerMovement(-1.6, 9.4, -1.6, 10.3, PLAYER_RADIUS, LAB_COLLIDERS, true, wcClosed, LAB_FLOOR_Y).z
    ).toBe(9.4);

    // UNIKOM Smart Building B1 basement perimeter wall colliders work cleanly at underground depth
    const sx = DIPATI_UKUR_SHIFT_X;
    const basementY = getCourtyardGroundY(-60.5 + sx, -63.15);
    expect(
      resolvePlayerMovement(-85.0 + sx, -69.0, -86.2 + sx, -69.0, PLAYER_RADIUS, LAB_COLLIDERS, true, wcClosed, basementY).x
    ).toBeGreaterThan(-85.8 + sx);
  });

  it('keeps courtyard props, L2 classroom furniture, Warung SPG interior, SPG lot, Indomaret/Richeese forecourts, Halte TMB, and Angsana trees solid while keeping walkways clear', () => {
    const wcClosed = [false, false, false, false] as const;
    const S = COURTYARD_SOUTH_OFFSET;
    const L = COURTYARD_PARKING_LEDGE_SHIFT_Z;
    const R = COURTYARD_RAMP_AND_CLASS_SHIFT_Z;
    const sx = DIPATI_UKUR_SHIFT_X;

    // 1. Courtyard: white MPV, HIMA front bench, Pos Satpam waiting chairs
    const whiteMpvZ = 29.67 + S + L + R;
    // Substeps take the player up to the bumper, without entering it.
    const byMpv = resolvePlayerMovement(-12.0, whiteMpvZ, -13.9, whiteMpvZ, PLAYER_RADIUS, LAB_COLLIDERS, true);
    expect(byMpv.x).toBeGreaterThanOrEqual(-12.85 + PLAYER_RADIUS);
    expect(byMpv.x).toBeLessThan(-12.85 + PLAYER_RADIUS + .12);
    expect(
      resolvePlayerMovement(-16.1, 12.2, -16.1, 11.4, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(12.2);
    expect(
      resolvePlayerMovement(-15.7, 23.6 + S, -15.7, 24.45 + S, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(23.6 + S);

    // 2. L2 Pasca Sarjana Classrooms 201-204 podiums & desks solid; center aisle clear; L2 WC vanity & divider solid
    const l2Y = COURTYARD_L2_FLOOR_Y;
    // Room 201 podium at (26.05, 35.07 + R) and left student desk at (26.15, 36.77 + R)
    expect(
      resolvePlayerMovement(27.3, 35.07 + R, 26.05, 35.07 + R, PLAYER_RADIUS, LAB_COLLIDERS, true, wcClosed, l2Y).x
    ).toBe(27.3);
    expect(
      resolvePlayerMovement(27.3, 36.77 + R, 26.15, 36.77 + R, PLAYER_RADIUS, LAB_COLLIDERS, true, wcClosed, l2Y).x
    ).toBe(27.3);
    // Room 201 center aisle (x = 27.3) remains walkable from corridor entry through desks
    expect(
      resolvePlayerMovement(27.3, 40.8 + R, 27.3, 36.5 + R, PLAYER_RADIUS, LAB_COLLIDERS, true, wcClosed, l2Y)
    ).toEqual({ x: 27.3, z: 36.5 + R });
    // Room 203 student desk at (32.5, 59.33 + R) blocked; center aisle (33.65) clear
    expect(
      resolvePlayerMovement(33.65, 59.33 + R, 32.5, 59.33 + R, PLAYER_RADIUS, LAB_COLLIDERS, true, wcClosed, l2Y).x
    ).toBe(33.65);
    expect(
      resolvePlayerMovement(33.65, 55.2 + R, 33.65, 59.8 + R, PLAYER_RADIUS, LAB_COLLIDERS, true, wcClosed, l2Y)
    ).toEqual({ x: 33.65, z: 59.8 + R });
    // L2 WC washbasin vanity & cubicle divider
    expect(
      resolvePlayerMovement(26.0, 57.5 + R, 24.9, 57.5 + R, PLAYER_RADIUS, LAB_COLLIDERS, true, wcClosed, l2Y).x
    ).toBe(26.0);
    expect(
      resolvePlayerMovement(26.4, 61.0 + R, 27.05, 61.0 + R, PLAYER_RADIUS, LAB_COLLIDERS, true, wcClosed, l2Y).x
    ).toBe(26.4);

    // 3. UNIKOM SPG Parking Lot: black MPV, guard booth, dark garage
    expect(
      resolvePlayerMovement(-50.2 + sx, -13.8, -50.2 + sx, -15.8, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-13.8);
    expect(
      resolvePlayerMovement(-62.5 + sx, -9.5, -64.5 + sx, -9.5, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-62.5 + sx);
    expect(
      resolvePlayerMovement(-62.5 + sx, -15.3, -65.3 + sx, -15.3, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-62.5 + sx);

    // 4. Warung Nasi SPG interior: tables, wastafel, kasir solid while central aisle z = -19.85 stays clear
    expect(
      resolvePlayerMovement(-52.95 + sx, -19.85, -52.95 + sx, -20.85, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-19.85);
    expect(
      resolvePlayerMovement(-54.05 + sx, -19.85, -54.05 + sx, -18.85, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-19.85);
    expect(
      resolvePlayerMovement(-52.35 + sx, -19.2, -52.35 + sx, -18.4, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-19.2);
    expect(
      resolvePlayerMovement(-60.2 + sx, -22.5, -61.2 + sx, -22.5, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-60.2 + sx);
    expect(
      resolvePlayerMovement(-51.0 + sx, -19.85, -59.0 + sx, -19.85, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -59.0 + sx, z: -19.85 });

    // 5. Indomaret Point & Richeese Factory forecourts + parked scooter clusters
    expect(
      resolvePlayerMovement(-21.6 + sx, -146.0, -19.8 + sx, -146.0, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-21.6 + sx);
    expect(
      resolvePlayerMovement(-21.0 + sx, -150.7, -19.95 + sx, -150.7, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-21.0 + sx);
    expect(
      resolvePlayerMovement(-27.0 + sx, -156.5, -24.5 + sx, -156.5, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-27.0 + sx);
    expect(
      resolvePlayerMovement(-20.2 + sx, -129.8, -19.25 + sx, -129.8, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-20.2 + sx);
    expect(
      resolvePlayerMovement(-29.6 + sx, -141.65, -28.65 + sx, -141.65, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-29.6 + sx);
    expect(
      resolvePlayerMovement(-23.5 + sx, -134.0, -21.8 + sx, -134.0, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-23.5 + sx);
    for (const id of [
      'richeese-factory-scooters-pier',
      'richeese-factory-scooters-driveway',
      'indomaret-du-scooters-north',
      'indomaret-du-scooters-south',
      'indomaret-du-scooters-pole',
    ]) {
      expect(PARKED_BIKE_COLLIDER_IDS.has(id)).toBe(true);
    }

    // 6. Former Halte TMB footprint on East sidewalk is completely clear (no invisible leftover collider)
    expect(LAB_COLLIDERS.some((c) => c.id === 'dipati-halte-tmb-bench')).toBe(false);
    expect(
      resolvePlayerMovement(-31.2 + sx, -172.0, -30.3 + sx, -172.0, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -30.3 + sx, z: -172.0 });
    expect(
      resolvePlayerMovement(-31.2 + sx, -175.0, -31.2 + sx, -169.0, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -31.2 + sx, z: -169.0 });

    // 7. Roadside Angsana tree trunks solid while adjacent sidewalk remains walkable
    expect(
      resolvePlayerMovement(-31.2 + sx, -46.4, -30.25 + sx, -46.4, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-31.2 + sx);
    expect(
      resolvePlayerMovement(-31.4 + sx, -48.0, -31.4 + sx, -45.0, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -31.4 + sx, z: -45.0 });
    expect(
      resolvePlayerMovement(-45.7 + sx, -172.0, -46.65 + sx, -172.0, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-45.7 + sx);

    // 8. Walk-in Warkop Suka Rasa: sidewalk -> open dining aisle (-144.63) at SW_Y, while stair gate, rear counter & yellow tables block cleanly
    expect(getCourtyardGroundY(-50.5 + sx, -144.63)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);
    expect(
      resolvePlayerMovement(-46.2 + sx, -144.63, -52.8 + sx, -144.63, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -52.8 + sx, z: -144.63 });
    expect(
      resolvePlayerMovement(-46.2 + sx, -142.3, -48.5 + sx, -142.3, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(
      resolvePlayerMovement(-52.8 + sx, -144.63, -54.2 + sx, -144.63, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-52.8 + sx);
    expect(
      resolvePlayerMovement(-50.55 + sx, -144.63, -50.55 + sx, -143.6, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-144.63);
    expect(
      resolvePlayerMovement(-50.55 + sx, -144.63, -50.55 + sx, -145.65, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-144.63);
    expect(PARKED_BIKE_COLLIDER_IDS.has('warkop-suka-rasa-scooters-s')).toBe(true);
    expect(PARKED_BIKE_COLLIDER_IDS.has('warkop-suka-rasa-scooters-n')).toBe(true);

    // 9. Walk-in Kebab Monster: sidewalk -> open orange monster-mouth doorway (-151.3) at SW_Y, while flanking walls, counter & sign pole block cleanly
    expect(getCourtyardGroundY(-50.0 + sx, -151.3)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);
    expect(
      resolvePlayerMovement(-46.2 + sx, -151.3, -51.5 + sx, -151.3, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -51.5 + sx, z: -151.3 });
    expect(
      resolvePlayerMovement(-51.5 + sx, -151.3, -53.6 + sx, -151.3, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-51.5 + sx);
    expect(
      resolvePlayerMovement(-51.5 + sx, -151.3, -51.5 + sx, -152.5, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-151.3);
    expect(
      resolvePlayerMovement(-46.2 + sx, -153.65, -47.55 + sx, -153.65, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(PARKED_BIKE_COLLIDER_IDS.has('kebab-monster-scooters-n')).toBe(true);

    // 10. Walk-in Mixue + Pahlawan Gadget (compact 6.0m bay): sidewalk -> open porch & center glass doorway (-157.6) at SW_Y, while bar tables, flanking glass, counter, cones & red pole block cleanly
    expect(getCourtyardGroundY(-52.8 + sx, -157.6)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);
    expect(
      resolvePlayerMovement(-46.2 + sx, -157.6, -52.8 + sx, -157.6, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -52.8 + sx, z: -157.6 });
    expect(
      resolvePlayerMovement(-52.8 + sx, -157.6, -54.0 + sx, -157.6, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-52.8 + sx);
    expect(
      resolvePlayerMovement(-50.0 + sx, -157.6, -50.0 + sx, -155.2, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-157.6);
    expect(
      resolvePlayerMovement(-50.0 + sx, -157.6, -50.0 + sx, -160.0, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-157.6);
    expect(
      resolvePlayerMovement(-50.5 + sx, -155.9, -51.7 + sx, -155.9, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-50.5 + sx);
    expect(
      resolvePlayerMovement(-46.2 + sx, -159.35, -47.6 + sx, -159.35, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(
      resolvePlayerMovement(-46.2 + sx, -160.48, -47.32 + sx, -160.48, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(PARKED_BIKE_COLLIDER_IDS.has('mixue-scooters-s')).toBe(true);

    // 11. Walk-in Hannara (L2) + Soto Padang Uda Ujang (L1) (compact 6.0m bay): sidewalk -> open dining aisle (-163.6) at SW_Y, while outdoor tables, interior tables, rear kitchen, front scooter & green cone block cleanly
    expect(getCourtyardGroundY(-53.5 + sx, -163.6)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);
    expect(
      resolvePlayerMovement(-46.2 + sx, -163.6, -53.8 + sx, -163.6, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -53.8 + sx, z: -163.6 });
    expect(
      resolvePlayerMovement(-53.8 + sx, -163.6, -54.8 + sx, -163.6, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-53.8 + sx);
    expect(
      resolvePlayerMovement(-49.15 + sx, -163.6, -49.15 + sx, -161.85, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-163.6);
    expect(
      resolvePlayerMovement(-49.15 + sx, -163.6, -49.15 + sx, -165.35, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-163.6);
    expect(
      resolvePlayerMovement(-52.0 + sx, -163.6, -52.0 + sx, -162.0, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-163.6);
    expect(
      resolvePlayerMovement(-46.2 + sx, -165.45, -47.55 + sx, -165.45, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(
      resolvePlayerMovement(-46.2 + sx, -161.35, -46.9 + sx, -161.35, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(PARKED_BIKE_COLLIDER_IDS.has('uda-ujang-front-scooter')).toBe(true);

    // 12. Aragon Transport (L1) + Nusa Kamera (L2) + Stacked Sign Tower, Blue-Umbrella Cart & Walkable Open-Sky Gang Kecil
    expect(getCourtyardGroundY(-48.0 + sx, -171.6)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);
    expect(getCourtyardGroundY(-57.6 + sx, -173.88)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);
    expect(
      resolvePlayerMovement(-46.2 + sx, -171.6, -49.5 + sx, -171.6, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -49.5 + sx, z: -171.6 });
    expect(
      resolvePlayerMovement(-46.2 + sx, -169.85, -47.5 + sx, -169.85, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(
      resolvePlayerMovement(-46.2 + sx, -167.25, -47.65 + sx, -167.25, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(
      resolvePlayerMovement(-52.2 + sx, -171.6, -53.8 + sx, -171.6, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-52.2 + sx);
    // Blue-umbrella cart & sign tower (South mouth) + concrete utility pole plinth (North mouth) block cleanly
    expect(
      resolvePlayerMovement(-46.2 + sx, -173.02, -47.8 + sx, -173.02, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(
      resolvePlayerMovement(-46.2 + sx, -174.52, -47.46 + sx, -174.52, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    // Walk right through the open gang mouth past the blue-umbrella cart deep into the gang (-57.6), blocked cleanly at far-West gate & side walls
    expect(
      resolvePlayerMovement(-46.2 + sx, -173.88, -57.6 + sx, -173.88, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -57.6 + sx, z: -173.88 });
    expect(
      resolvePlayerMovement(-57.6 + sx, -173.88, -58.6 + sx, -173.88, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-57.6 + sx);
    expect(
      resolvePlayerMovement(-52.0 + sx, -173.88, -52.0 + sx, -172.6, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-173.88);
    expect(
      resolvePlayerMovement(-52.0 + sx, -173.88, -52.0 + sx, -174.6, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-173.88);

    // 13. Walk-in KABOBS Premium Kebab + RedDoorz Plus + KOST PREMIUM NSP Blue ACP Tower (-174.6 .. -194.6)
    expect(getCourtyardGroundY(-52.5 + sx, -182.7)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);
    expect(
      resolvePlayerMovement(-46.2 + sx, -182.7, -52.5 + sx, -182.7, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -52.5 + sx, z: -182.7 });
    expect(
      resolvePlayerMovement(-52.5 + sx, -182.7, -53.6 + sx, -182.7, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-52.5 + sx);
    expect(
      resolvePlayerMovement(-46.2 + sx, -176.2, -48.5 + sx, -176.2, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(
      resolvePlayerMovement(-49.8 + sx, -179.5, -51.0 + sx, -179.5, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-49.8 + sx);
    expect(
      resolvePlayerMovement(-49.8 + sx, -185.8, -51.0 + sx, -185.8, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-49.8 + sx);
    expect(
      resolvePlayerMovement(-46.2 + sx, -191.5, -48.5 + sx, -191.5, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(PARKED_BIKE_COLLIDER_IDS.has('kabobs-scooters-south')).toBe(true);
    expect(PARKED_BIKE_COLLIDER_IDS.has('kabobs-scooters-north')).toBe(true);

    // 14. Walk-in REZ Haircut & Shaves barbershop (-194.6 .. -200.4)
    expect(getCourtyardGroundY(-52.0 + sx, -198.7)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);
    expect(
      resolvePlayerMovement(-46.2 + sx, -198.7, -52.0 + sx, -198.7, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -52.0 + sx, z: -198.7 });
    expect(
      resolvePlayerMovement(-52.0 + sx, -198.7, -53.2 + sx, -198.7, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-52.0 + sx);
    expect(
      resolvePlayerMovement(-49.0 + sx, -198.7, -49.0 + sx, -196.2, PLAYER_RADIUS, LAB_COLLIDERS, true).z
    ).toBe(-198.7);
    expect(
      resolvePlayerMovement(-46.2 + sx, -195.1, -47.6 + sx, -195.1, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(
      resolvePlayerMovement(-49.8 + sx, -196.8, -50.7 + sx, -196.8, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-49.8 + sx);
    expect(PARKED_BIKE_COLLIDER_IDS.has('rez-scooters')).toBe(true);

    // 15. Walk-in LaundryDay PICK UP DELIVERY SERVICE immediately North of REZ (-200.4 .. -206.0)
    expect(getCourtyardGroundY(-50.8 + sx, -203.6)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);
    expect(
      resolvePlayerMovement(-46.2 + sx, -203.6, -50.8 + sx, -203.6, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -50.8 + sx, z: -203.6 });
    expect(
      resolvePlayerMovement(-50.8 + sx, -203.6, -52.0 + sx, -203.6, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-50.8 + sx);
    expect(
      resolvePlayerMovement(-46.2 + sx, -201.35, -48.4 + sx, -201.35, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(
      resolvePlayerMovement(-46.2 + sx, -205.2, -50.0 + sx, -205.2, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(PARKED_BIKE_COLLIDER_IDS.has('laundryday-scooter-south')).toBe(true);

    // 16. Walk-in KUE PUKIS KOTA BARU immediately North of LaundryDay (-206.0 .. -211.6)
    expect(getCourtyardGroundY(-51.6 + sx, -206.75)).toBeCloseTo(COURTYARD_UPPER_Y + 0.08, 3);
    expect(
      resolvePlayerMovement(-46.2 + sx, -206.75, -51.6 + sx, -206.75, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -51.6 + sx, z: -206.75 });
    expect(
      resolvePlayerMovement(-51.6 + sx, -206.75, -51.6 + sx, -208.8, PLAYER_RADIUS, LAB_COLLIDERS, true)
    ).toEqual({ x: -51.6 + sx, z: -208.8 });
    expect(
      resolvePlayerMovement(-51.6 + sx, -208.8, -52.9 + sx, -208.8, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-51.6 + sx);
    expect(
      resolvePlayerMovement(-46.2 + sx, -208.65, -48.0 + sx, -208.65, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
    expect(
      resolvePlayerMovement(-46.2 + sx, -210.8, -48.5 + sx, -210.8, PLAYER_RADIUS, LAB_COLLIDERS, true).x
    ).toBe(-46.2 + sx);
  });
});
