import { FuelServiceScene } from './FuelServiceScene';
import { brakeAtMartabak, limitSekeloaPlayer, sekeloaClearance } from './sekeloaPlayerAccess';
import { PERTAMINA_PUMPS } from './fuelStations';
import { FuelService } from './FuelService';
import { IdleVehicleReturn, occupiedVehicles } from './idleVehicleReturn';
import { useFuelStore } from '../store/useFuelStore';
import * as THREE from 'three';
import { forklikAction, ForklikBalls, moveUpstairs, upstairs, usePool } from './ForklikRoom';
import { atDoor, inCab, type LiftCommand, type LiftPhase } from './ForklikLift';
import { closestFloor, north as forkNorth, shaft, west as forkWest, type ForklikFloor } from './forklikFloors';
import { GameplayScene } from './scenePerfUtils';
import { CSS3DObject, CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { soundEngine } from '../audio/soundEngine';
import { createCarCabin } from './CarCabin';
import { collideVehicles, driverBody, fixedBarrier, moveDriverSlide, parkedBody, slideStep, trafficBody, vehicleMass, type Body, type Slide } from './vehicleContact';
import { BOARD_SPEED, PeerContacts, grantSeats, liveDriver, nearestRide, pillion, rideBounds, vehicleId } from './peerRides';
import type { PassengerRequest, PlayerStateBroadcastPayload } from '../multiplayer/types';
import {
  HitsRadioAudioEngine,
  computeHitsRadioProximity,
  getHitsRadioStation,
} from '../audio/hitsRadioAudio';
import { TrafficAudioEngine } from '../audio/trafficAudio';
import {
  computeVehicleHitDamage,
  knockDownTrafficMotorcyclist,
  type TrafficAgent,
  type TrafficHitEvent,
  type TrafficVehicleObstacle,
} from './StreetTrafficSystem';
import {
  classifyWorldImpactZone,
  computeCarHandlingImpairment,
  computeClosestPointOnCarObb,
} from './CarDamageSystem';
import {
  MELEE_SWING_COOLDOWN_MS,
  MELEE_SWING_DURATION_SEC,
  computeNextPunchCombo,
  findMeleePunchTarget,
  getPunchDamage,
  validateIncomingPunch,
} from './MeleeCombatSystem';
import {
  getBetuahMenuItem,
  useLabStore,
  type BetuahFanId,
  type BetuahFoodItemId,
  type BetuahSeatPose,
  type InteractablePart,
  type KostBedPose,
  type PlacedBetuahFoodItem,
} from '../store/useLabStore';
import {
  WORKSTATION_IDS,
  getWorkstationStateLabel,
  getWorkstationStore,
  type WorkstationId,
} from '../store/workstationRegistry';
import { getDesk } from './utp/desk';
import {
  DIPATI_UKUR_SHIFT_X,
  LAB_FLOOR_Y,
  LECTURER_SEAT_POSE,
  MONITOR_SCREEN_HEIGHT,
  PARKED_BIKE_COLLIDER_IDS,
  PARKED_CAR_COLLIDER_IDS,
  PLAYER_EYE_HEIGHT,
  PLAYER_RADIUS,
  ROOM_DEPTH,
  SPAWN_POSE,
  findNearestKostNspBed,
  findOverlappingParkedCarColliderIds,
  findSafeDismountPosition,
  getClimbableSurfaceY,
  getCourtyardGroundY,
  getWorkstationSlot,
  isInsideLabRoom,
  shouldShowLabInterior,
  resolvePlayerMovement,
} from './labLayout';
import {
  BETUAH_L2_FLOOR_Y,
  BETUAH_L2_TV_Z,
  BETUAH_ORIGIN,
  BETUAH_SPAWN_POSE,
  BETUAH_WORLD_ANCHOR,
  BETUAH_WORLD_ROT_Y,
  LAB_RETURN_POSE,
  type WorldLocation,
  betuahToWorld,
  findNearestBetuahTable,
  getBetuahClubAudioLevel,
  getBetuahTableByNumber,
  isBetuahClubKeyHolder,
  isInsideLabPortalThreshold,
  isInsideSeamlessBetuahZone,
  isNearBetuahEntrance,
  isNearLabExitDoor,
  resolveBetuahMovement,
  worldToBetuah,
} from './betuahLayout';
import { buildBetuahVenue, type BetuahHandle } from './BetuahBuilder';
import { buildLabCourtyard, type LabCourtyardHandle } from './LabCourtyardBuilder';
import {
  classifyPerfBottleneck,
  formatPerfTimestamp,
  scanHeaviestSceneGroups,
  type PerfHeavyGroupEntry,
  type PerfLogEntry,
  type PerfLogLevel,
  type PerfPhaseTimings,
  type PerfSnapshot,
  type PerfZoneStatus,
} from './perfProfiler';
import { installInvisibleDirectLightSkip } from './lightLoopPatch';
import { getLocalPlayerSpawnPose } from './worldSpawn';
import { BETUAH_TV_CHANNELS } from './betuahTvChannels';
import { createAcRemoteModel, type AcRemoteModelHandle } from './AcRemoteModel';
import {
  createBetuahFoodMesh,
  createHeldBetuahFood,
  createHeldBetuahOrderSlip,
  type HeldBetuahFoodHandle,
  type HeldBetuahOrderSlipHandle,
} from './BetuahFoodModels';
import { createHeldLabItems, type HeldLabItemsHandle } from './HeldLabItemModels';
import {
  createFirstPersonEmoteHands,
  type FirstPersonEmoteHandsHandle,
  type FirstPersonHandsContext,
  type FirstPersonHeldItemKind,
} from './FirstPersonEmoteHands';
import { GameFeelController } from './GameFeelController';
import {
  createSceneEnvironmentMaps,
  type SceneEnvironmentMaps,
} from './GraphicsEnvironment';
import { MonitorTextureManager } from './MonitorTextureManager';
import {
  createPostProcessingPipeline,
  type PostProcessingHandle,
} from './PostProcessingPipeline';
import { createSharedLabTextures } from './proceduralTextures';
import {
  JUMP_LANDING_SEC,
  JUMP_PREP_SEC,
  LEDGE_FALL_THRESHOLD,
  createInitialPlayerJumpState,
  reconcilePlayerGroundSurface,
  releasePlayerJump,
  requestPlayerJump,
  stepPlayerJumpPhysics,
} from './PlayerJumpPhysics';
import { isOnKostNspStairSx } from './kostNspLayout';
import { ProjectorBeamSampler } from './projectorBeamSampler';
import { isPcMirrorMediaKey } from './youtubeUtils';
import { buildLabRoom } from './RoomBuilder';
import {
  RemoteAvatarManager,
  computeAvatarFloorY,
  pickAvatarVariant,
  type LocalAvatarArmMask,
} from './RemoteAvatarManager';
import { ThirdPersonCameraController } from './ThirdPersonCameraController';
import {
  DRIVABLE_BIKE_LABELS,
  createDrivableMotorcycleVisual,
  getParkedMotorcycles,
  resolveCarObbAgainstWorldParkedMotorcycles,
  setParkedMotorcycleTaken,
  type DrivableMotorcycleVisualHandle,
  type OpenSourceBikeVariant,
  type ParkedMotorcycleEntry,
} from './OpenSourceMotorcycleLoader';
import {
  MOTORCYCLE_BOOST_TOP_SPEED,
  MOTORCYCLE_NORMAL_TOP_SPEED,
  MOTORCYCLE_OBB_HALF_LENGTH,
  MOTORCYCLE_OBB_HALF_WIDTH,
  computeWorldYawFromBikeRoot,
  createInitialMotorcyclePhysics,
  evaluateBikeTransition,
  evaluateMotorcycleCrash,
  evaluateMotorcycleTrafficCrash,
  evaluateMotorcyclePlayerHit,
  getMotorcycleWheelRadius,
  getRiderSeatOffsets,
  isMotorcyclePositionIndoors,
  stepMotorcyclePhysics,
  validateIncomingBikeHit,
  type BikeTransitionEvaluation,
  type BikeTransitionMode,
  type MotorcyclePhysicsState,
  type MotorcyclePlayerHitCandidate,
} from './DrivableMotorcycleController';
import {
  findBestInteractableNpc,
  findMeleeNpcTarget,
  type NpcVoicePitch,
} from './NpcInteractionSystem';
import {
  createDrivableCarVisual,
  damageWorldCarAtPoint,
  findNearestWorldCrashableCar,
  getParkedCarRecordedImpacts,
  getParkedCarById,
  getParkedCars,
  getTakenCarColliderIds,
  resolveCarObbAgainstWorldParkedCars,
  setParkedCarTaken,
  updateWorldCrashedCars,
  type DrivableCarVisualHandle,
  type OpenSourceCarVariant,
  type ParkedCarEntry,
} from './OpenSourceCarLoader';
import {
  DRIVABLE_CAR_LABELS,
  computeWorldYawFromCarRoot,
  createInitialCarPhysics,
  evaluateCarWallCrash,
  findSafeCarDismountPosition,
  getCarMetrics,
  resolveCarMovement3Circle,
  resolveCarObbVsObb,
  type CarObb2D,
  resolveMotorcycleMovementObb,
  shouldAllowCarCrashCooldown,
  stepCarPhysics,
  stepVehicleVerticalPhysics,
  type CarPhysicsState,
} from './DrivableCarController';
import { npcVoiceEngine } from '../audio/npcVoiceEngine';
import {
  getRemoteBetuahSeatOccupant,
  getRemoteLecturerSeatOccupant,
  getRemoteWorkstationSeatOccupant,
  shouldYieldSeatToOccupant,
} from './seatOccupancy';
import { WHITEBOARD_BRUSH_PX } from './WhiteboardCanvas';
import {
  buildAllWorkstations,
  createHeldSanDiskUsb,
  type InteractableUserData,
} from './WorkstationBuilder';
import { multiplayerService } from '../multiplayer/multiplayerService';
import { broadcastCurrentRoomEnvironment } from '../multiplayer/roomEnvSync';
import { useMultiplayerStore } from '../multiplayer/useMultiplayerStore';
import { useVoiceStore } from '../multiplayer/useVoiceStore';
import { voiceChatService } from '../multiplayer/voiceChatService';
import {
  PLAYER_EMOTES,
  type BikeHornBroadcastPayload,
  type PlayerBikeHitBroadcastPayload,
  type PlayerEmoteId,
  type PlayerPosition,
  type PlayerPunchBroadcastPayload,
  type PunchComboStep,
  type RemoteCarRideState,
  type SharedWhiteboardState,
  type SharedWorldBikeRecord,
  type SharedWorldCarRecord,
  type WhiteboardBroadcastPayload,
  type WorldBikeEventAction,
  type WorldBikeEventPayload,
  type WorldCarEventAction,
  type WorldCarEventPayload,
} from '../multiplayer/types';

// Patch three.js light loop before any material compiles: skip zero-contribution point/spot lights per fragment.
installInvisibleDirectLightSkip();

// Parked vehicles are tested separately as oriented boxes. Usually the IDs
// of taken vehicles are already covered, so the common case needs no new Set.
const parkedVehicleIds = new Set([...PARKED_BIKE_COLLIDER_IDS, ...PARKED_CAR_COLLIDER_IDS]);
function vehicleCollisionSkipIds(): ReadonlySet<string> {
  const taken = getTakenCarColliderIds();
  for (const id of taken) {
    if (!parkedVehicleIds.has(id)) return new Set([...parkedVehicleIds, ...taken]);
  }
  return parkedVehicleIds;
}

const CSS3D_SCREEN_SCALE = 0.0004; // 1280px * 0.0004 = 0.512m, 720px * 0.0004 = 0.288m
const PROJECTOR_CSS_WIDTH = 800;
const PROJECTOR_CSS_HEIGHT = 450;
const PROJECTOR_WORLD_HEIGHT = 1.28;
const PROJECTOR_WORLD_WIDTH =
  (PROJECTOR_CSS_WIDTH / PROJECTOR_CSS_HEIGHT) * PROJECTOR_WORLD_HEIGHT; // ~2.2756m
const PROJECTOR_CSS_PPM = PROJECTOR_CSS_HEIGHT / PROJECTOR_WORLD_HEIGHT; // 351.5625 px/m for scale(1,1,1) CSS3D
const PROJECTOR_POS_Y = LAB_FLOOR_Y + 1.78;
const PROJECTOR_POS_Z = -ROOM_DEPTH / 2 + 0.048;
const BETUAH_TV_WORLD_WIDTH = 1.38;
const BETUAH_TV_WORLD_HEIGHT = 0.78;
const BETUAH_TV_WORLD_POS = betuahToWorld(45.082, BETUAH_L2_FLOOR_Y + 2.12, BETUAH_L2_TV_Z);
const BETUAH_TV_POS_X = BETUAH_TV_WORLD_POS.x;
const BETUAH_TV_POS_Y = BETUAH_TV_WORLD_POS.y;
const BETUAH_TV_POS_Z = BETUAH_TV_WORLD_POS.z;
const ROAMING_FOV = 65;
const OPERATOR_FOV = 48;
const WHITEBOARD_FOV = 46;
const LECTURER_FOV = 56;
const FOCUS_ZOOM_FOV = 34;
const FOCUS_BAR_HEIGHT_PX = 36;

export function computeResponsiveFov(
  baseFov: number,
  aspect: number,
  minHorizontalFovDeg: number,
  maxVerticalFovDeg = 82
): number {
  if (!Number.isFinite(aspect) || aspect <= 0 || aspect >= 1.25) {
    return baseFov;
  }
  const safeAspect = Math.max(0.35, aspect);
  const neededVertRad =
    2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(minHorizontalFovDeg) / 2) / safeAspect);
  const neededVertDeg = THREE.MathUtils.radToDeg(neededVertRad);
  return THREE.MathUtils.clamp(Math.max(baseFov, neededVertDeg), baseFov, maxVerticalFovDeg);
}

function isCoarsePointerDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(pointer: coarse)').matches;
}

const PART_PRIORITY: Record<InteractablePart, number> = {
  DESK_USB: 0,
  DESK_USB_DROP: 1,
  CABINET_ITEM_USB: 1,
  CABINET_ITEM_SCREWDRIVER: 1,
  CABINET_ITEM_MARKER: 1,
  CABINET_ITEM_CABLE: 1,
  SERVER_ROUTER_SWITCH: 1,
  SERVER_CISCO_CONSOLE: 1,
  UTP_BENCH: 1,
  GLASS_DOOR_LOCK: 2,
  USB_PORT: 2,
  AC_REMOTE_HOLDER: 2,
  POWER_BUTTON: 3,
  MONITOR_POWER_BUTTON: 3,
  LIGHT_SWITCH: 3,
  MCB_MAIN_BREAKER: 3,
  AC_UNIT: 3,
  LECTURER_LAPTOP: 3,
  ATTENDANCE_BOOK: 3,
  RESET_BUTTON: 4,
  PROJECTOR: 4,
  GLASS_DOOR: 4,
  SERVER_RACK_DOOR: 4,
  CABINET_DOOR: 4,
  LECTURER_CHAIR: 4,
  LAB_EXIT_PORTAL: 3,
  COURTYARD_WC_DOOR_0: 3,
  COURTYARD_WC_DOOR_1: 3,
  COURTYARD_WC_DOOR_2: 3,
  COURTYARD_WC_DOOR_3: 3,
  HITS_RADIO_CONSOLE: 2,
  COURTYARD_KELAS_SEAT: 3,
  COURTYARD_KIOS_PRINT: 2,
  COURTYARD_KIOS_COFFEE: 2,
  BETUAH_EXIT_PORTAL: 3,
  BETUAH_WC_DOOR: 3,
  BETUAH_CLUB_DOOR: 3,
  BETUAH_DJ_CONSOLE: 2,
  BETUAH_TV: 3,
  BETUAH_FAN: 3,
  BETUAH_CASHIER: 2,
  BETUAH_ORDER_PAD: 1,
  BETUAH_FRIDGE: 2,
  BETUAH_PLACED_FOOD: 1,
  BETUAH_TABLE: 3,
  BETUAH_CHAIR: 4,
  PARKED_MOTORCYCLE: 2,
  PARKED_CAR: 2,
  CAMPUS_NPC: 2,
  KOST_BED: 4,
  FORKLIK: 2,
  PASSENGER: 2,
  MONITOR: 5,
  WHITEBOARD: 5,
  TOWER: 6,
};

function pickActiveHit(
  hits: THREE.Intersection[],
  filterFn?: (data: InteractableUserData) => boolean
): { hit: THREE.Intersection; data: InteractableUserData } | null {
  const candidates: Array<{ hit: THREE.Intersection; data: InteractableUserData }> = [];
  for (const hit of hits) {
    const data = hit.object.userData as InteractableUserData | undefined;
    if (!data?.pcId || !data?.part || data.active === false) continue;
    if (filterFn && !filterFn(data)) continue;
    candidates.push({ hit, data });
  }
  if (candidates.length === 0) return null;

  const nearestDist = candidates[0].hit.distance;
  candidates.sort((a, b) => {
    const aNear = a.hit.distance - nearestDist <= 0.18 ? 0 : 1;
    const bNear = b.hit.distance - nearestDist <= 0.18 ? 0 : 1;
    if (aNear !== bNear) return aNear - bNear;
    if (aNear === 0) {
      return PART_PRIORITY[a.data.part] - PART_PRIORITY[b.data.part];
    }
    return a.hit.distance - b.hit.distance;
  });
  return candidates[0];
}

function getRemoteWorkstationOccupant(pcId: WorkstationId): string | null {
  return getRemoteWorkstationSeatOccupant(pcId)?.username ?? null;
}

function isTypingInTextField(el: Element | null): boolean {
  if (!el) return false;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return type !== 'range' && type !== 'checkbox' && type !== 'radio' && type !== 'button' && type !== 'submit' && type !== 'reset';
  }
  return false;
}

function buildActionHint(
  pcId: WorkstationId,
  part: InteractablePart,
  heldUsbPcId: WorkstationId | null
): string {
  const lab = useLabStore.getState();
  const snap = getWorkstationStore(pcId).getState();
  const statusLabel = getWorkstationStateLabel(snap.state, snap.installer);

  if (part === 'DESK_USB') {
    return heldUsbPcId
      ? `[Klik / E] Ganti ke USB SanDisk ${pcId}`
      : `[Klik / E] Ambil USB SanDisk (${pcId})`;
  }
  if (part === 'DESK_USB_DROP') {
    return `[Klik / E] Taruh USB SanDisk di Meja (${pcId})`;
  }
  if (part === 'POWER_BUTTON') {
    if (!lab.mainPowerOn && snap.state === 'OFF') {
      return `[Listrik Padam] Naikkan MCB Utama untuk menyalakan ${pcId}`;
    }
    return `[Klik / E] ${snap.state === 'OFF' ? 'Nyalakan CPU' : 'Matikan CPU'} ${pcId} (${statusLabel})`;
  }
  if (part === 'MONITOR_POWER_BUTTON') {
    if (!lab.mainPowerOn && !snap.monitorPoweredOn) {
      return `[Listrik Padam] MCB Utama Mati (${pcId})`;
    }
    return `[Klik / E] ${snap.monitorPoweredOn ? 'Matikan Monitor' : 'Nyalakan Monitor'} (${pcId})`;
  }
  if (part === 'RESET_BUTTON') {
    if (!lab.mainPowerOn) {
      return `[Listrik Padam] MCB Utama Mati (${pcId})`;
    }
    return `[Klik / E] Restart CPU ${pcId}`;
  }
  if (part === 'USB_PORT') {
    const usb = snap.disks.find((d) => d.isRemovable);
    if (usb?.attached) {
      return `[Klik / E] Cabut USB SanDisk (${pcId})`;
    }
    if (heldUsbPcId !== null || lab.heldCabinetItem === 'SPARE_USB') {
      return `[Klik / E] Colok USB SanDisk (${pcId})`;
    }
    return `[Port USB Kosong] Ambil USB SanDisk dari meja dulu (${pcId})`;
  }
  return `[Klik / E] Gunakan ${pcId} (${getDesk(pcId).mode === 'rj45' ? 'Jaringan RJ45' : statusLabel})`;
}

function buildRoomInteractableHint(
  part: InteractablePart,
  hoveredFan?: { id: BetuahFanId; label: string } | null,
  hoveredPlacedFoodId?: string | null,
  hoveredBetuahSeatPose?: BetuahSeatPose | null
): string {
  const lab = useLabStore.getState();
  switch (part) {
    case 'AC_UNIT':
      if (!lab.mainPowerOn) {
        return '[Listrik Padam] AC Dinding (MCB Mati)';
      }
      if (!lab.heldAcRemote) {
        return '[Info] Ambil Remote AC di holder dinding depan dulu';
      }
      return `[Klik / E] ${lab.acPoweredOn ? 'Matikan' : 'Nyalakan'} AC (${lab.acPoweredOn ? `${lab.acTemperature}°C` : 'Mati'})`;
    case 'AC_REMOTE_HOLDER':
      return lab.heldAcRemote
        ? '[Klik / E] Simpan Remote AC ke Holder'
        : '[Klik / E] Ambil Remote AC';
    case 'GLASS_DOOR':
      if (lab.glassDoorLocked) {
        return '[Terkunci] Pintu Kaca Lab (Klik kunci silinder di samping)';
      }
      return lab.glassDoorOpen
        ? '[Klik / E] Tutup Pintu Kaca Lab'
        : '[Klik / E] Buka Pintu Kaca Lab';
    case 'GLASS_DOOR_LOCK':
      return lab.glassDoorLocked
        ? '[Klik / E] Buka Kunci Pintu Kaca'
        : '[Klik / E] Kunci Pintu Kaca';
    case 'MCB_MAIN_BREAKER':
      return lab.mainPowerOn
        ? '[Klik / E] Panel MCB Utama: Matikan Listrik Lab'
        : '[Klik / E] Panel MCB Utama: Nyalakan Listrik Lab';
    case 'SERVER_RACK_DOOR':
      return lab.serverRackDoorOpen
        ? '[Klik / E] Tutup Pintu Rack Server 42U'
        : '[Klik / E] Buka Pintu Rack Server 42U';
    case 'SERVER_ROUTER_SWITCH':
      if (!lab.mainPowerOn) {
        return '[Listrik Padam] Core Router Lab (MCB Mati)';
      }
      return lab.labNetworkOnline
        ? '[Klik / E] Core Router Lab (Aktif): Matikan Jaringan'
        : '[Klik / E] Core Router Lab (Mati): Nyalakan Jaringan';
    case 'UTP_BENCH':
      return '[Klik / E] Praktikum RJ45 di meja kosong';
    case 'SERVER_CISCO_CONSOLE':
      if (!lab.mainPowerOn) {
        return '[Listrik Padam] Cisco Core Switch & Rack Server (MCB Mati)';
      }
      return '[Klik / E] Buka Cisco IOS Console & Konfigurasi 24-Port Switch';
    case 'CABINET_DOOR':
      return lab.cabinetDoorOpen
        ? '[Klik / E] Tutup Lemari Penyimpanan'
        : '[Klik / E] Buka Lemari Penyimpanan';
    case 'CABINET_ITEM_USB':
      return '[Klik / E] Ambil Cadangan USB SanDisk';
    case 'CABINET_ITEM_MARKER':
      return '[Klik / E] Ambil Spidol Papan Tulis';
    case 'CABINET_ITEM_SCREWDRIVER':
      return '[Klik / E] Ambil Obeng Presisi';
    case 'CABINET_ITEM_CABLE':
      return '[Klik / E] Ambil Kabel LAN Cat6';
    case 'LECTURER_CHAIR': {
      const occ = getRemoteLecturerSeatOccupant();
      return occ
        ? `Kursi Dosen sudah diduduki ${occ.username} (tidak bisa duduk di situ)`
        : '[Klik / E] Duduk di Kursi Dosen';
    }
    case 'LAB_EXIT_PORTAL':
      return '[Klik / E / B] Pergi ke Betuah';
    case 'COURTYARD_WC_DOOR_0':
      return lab.courtyardWcDoorsOpen[0]
        ? '[Klik / E] Tutup Pintu WC Pria 1'
        : '[Klik / E] Buka Pintu WC Pria 1';
    case 'COURTYARD_WC_DOOR_1':
      return lab.courtyardWcDoorsOpen[1]
        ? '[Klik / E] Tutup Pintu WC Pria 2'
        : '[Klik / E] Buka Pintu WC Pria 2';
    case 'COURTYARD_WC_DOOR_2':
      return lab.courtyardWcDoorsOpen[2]
        ? '[Klik / E] Tutup Pintu WC Wanita 1'
        : '[Klik / E] Buka Pintu WC Wanita 1';
    case 'COURTYARD_WC_DOOR_3':
      return lab.courtyardWcDoorsOpen[3]
        ? '[Klik / E] Tutup Pintu WC Wanita 2'
        : '[Klik / E] Buka Pintu WC Wanita 2';
    case 'HITS_RADIO_CONSOLE': {
      const st = getHitsRadioStation(lab.hitsRadioStation);
      return `[Klik / E] Mixer Hits Radio 103.9 FM (${st.name} → Ganti Siaran)`;
    }
    case 'COURTYARD_KELAS_SEAT': {
      const occ = hoveredBetuahSeatPose
        ? getRemoteBetuahSeatOccupant(hoveredBetuahSeatPose)
        : null;
      return occ
        ? `Kursi sudah diduduki ${occ.username} (pilih kursi lain)`
        : '[Klik / E] Duduk di Kursi Kelas L2 UNIKOM';
    }
    case 'COURTYARD_KIOS_PRINT':
      return '[Klik / E] Fotokopi & Print Modul Praktikum BIOS';
    case 'COURTYARD_KIOS_COFFEE':
      return '[Klik / E] Pesan Kopi / Es Teh di Kios Lorong';
    case 'BETUAH_EXIT_PORTAL':
      return '[Klik / E / B] Kembali ke Lab UNIKOM';
    case 'BETUAH_WC_DOOR':
      return lab.betuahWcDoorOpen ? '[Klik / E] Tutup Pintu WC' : '[Klik / E] Buka Pintu WC';
    case 'BETUAH_CLUB_DOOR': {
      const isKeyHolder = isBetuahClubKeyHolder(useMultiplayerStore.getState().username);
      if (lab.betuahClubDoorLocked) {
        return isKeyHolder
          ? '[Klik / E] Buka Kunci & Pintu (Kunci Ersyad)'
          : 'Pintu Terkunci (Khusus Pemegang Kunci: Ersyad)';
      }
      if (lab.betuahClubDoorOpen) {
        return isKeyHolder
          ? '[Klik / E] Tutup & Kunci Pintu (Kunci Ersyad)'
          : '[Klik / E] Tutup Pintu';
      }
      return '[Klik / E] Buka Pintu';
    }
    case 'BETUAH_DJ_CONSOLE':
      return '[Klik / E] Buka DJ Playlist & Musik Club';
    case 'BETUAH_TV': {
      const sourceLabel = !lab.betuahTvPoweredOn
        ? 'Mati'
        : lab.betuahTvMode === 'YOUTUBE'
          ? lab.betuahTvMediaTitle || 'YouTube / Kick'
          : lab.betuahTvMode === 'VIDEO'
            ? lab.betuahTvMediaTitle || 'Video'
            : BETUAH_TV_CHANNELS[lab.betuahTvChannelIndex]?.name ?? 'CH 01';
      return `[Klik / E] Kontrol Smart TV (${sourceLabel})`;
    }
    case 'BETUAH_FAN': {
      const label = hoveredFan?.label ?? 'Kipas Angin';
      const isOn = hoveredFan ? (lab.betuahFansOn[hoveredFan.id] ?? true) : true;
      return isOn ? `[Klik / E] Matikan ${label}` : `[Klik / E] Nyalakan ${label}`;
    }
    case 'BETUAH_CHAIR': {
      const occ = hoveredBetuahSeatPose
        ? getRemoteBetuahSeatOccupant(hoveredBetuahSeatPose)
        : null;
      return occ
        ? `Kursi sudah diduduki ${occ.username} (tidak bisa duduk di situ)`
        : '[Klik / E] Duduk di Kursi';
    }
    case 'KOST_BED':
      return '[Klik / E] Tidur di Kasur';
    case 'PASSENGER':
      return '[Klik / E] Nebeng';
    case 'FORKLIK':
      return '[Klik / E] Biliar Forklik';
    case 'BETUAH_ORDER_PAD':
      return lab.heldBetuahOrderSlip
        ? '[Klik / E] Buka & Edit Kertas Pesanan Bergaris'
        : '[Klik / E] Ambil Kertas Pesanan Bergaris + Pulpen';
    case 'BETUAH_CASHIER': {
      const slip = lab.heldBetuahOrderSlip;
      if (slip?.filled) {
        const tbl = getBetuahTableByNumber(slip.tableNumber);
        return `[Klik / E] Serahkan Kertas Pesanan (${tbl?.label ?? `Meja ${slip.tableNumber}`}) ke Kasir`;
      }
      if (slip) {
        return '[Klik / E] Isi Kertas Pesanan Dulu sebelum Diserahkan ke Kasir';
      }
      return '[Klik / E] Pesan Cepat di Kasir (atau Ambil Kertas Nota di Meja Kasir)';
    }
    case 'BETUAH_FRIDGE':
      return '[Klik / E] Ambil Minuman Dingin dari Kulkas';
    case 'BETUAH_PLACED_FOOD': {
      const placed = hoveredPlacedFoodId
        ? lab.placedBetuahFoods.find((p) => p.id === hoveredPlacedFoodId)
        : undefined;
      const spec = getBetuahMenuItem(placed?.item);
      if (placed && spec) {
        const verb = spec.isDrink ? 'Minum' : 'Makan';
        return `[Klik / E] ${verb} ${spec.shortLabel} di Meja (${placed.bitesLeft}/${spec.bites})`;
      }
      return '[Klik / E] Makan / Minum Pesanan di Meja';
    }
    case 'BETUAH_TABLE': {
      const heldSpec = getBetuahMenuItem(lab.heldBetuahFood);
      return heldSpec
        ? `[Klik / E] Taruh ${heldSpec.shortLabel} di Meja`
        : '[Klik / E] Meja Makan Betuah';
    }
    case 'LECTURER_LAPTOP':
      return '[Klik / E] Buka Laptop Dosen (Kontrol Kelas)';
    case 'ATTENDANCE_BOOK':
      return '[Klik / E] Buka Buku Absen & Status PC';
    default:
      return '[Klik / E] Interaksi';
  }
}

function powerOffAllWorkstationsForBlackout(): void {
  for (const id of WORKSTATION_IDS) {
    const ws = getWorkstationStore(id).getState();
    if (ws.state !== 'OFF') {
      ws.forcePowerOff();
    }
    if (ws.monitorPoweredOn) {
      ws.setMonitorPower(false);
    }
  }
}

export interface ScenePreloadProgress {
  stage: string;
  detail: string;
  percent: number;
  done: boolean;
}

export class LabSceneEngine {
  private container: HTMLElement;
  public readonly screenMountEl: HTMLDivElement;
  public readonly projectorMountEl: HTMLDivElement;
  public readonly betuahTvMountEl: HTMLDivElement;

  private scene: THREE.Scene;
  private poolBalls: ForklikBalls;
  private liftPhase: LiftPhase = 'idle';
  private monitorCssScene = new THREE.Scene();
  private projectorCssScene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private projectorCssCamera: THREE.PerspectiveCamera;
  private webglRenderer: THREE.WebGLRenderer | null = null;
  private sceneEnvs: SceneEnvironmentMaps | null = null;
  private postProcess: PostProcessingHandle | null = null;
  private cssRenderer: CSS3DRenderer | null = null;
  private projectorCssRenderer: CSS3DRenderer | null = null;
  private cssObject: CSS3DObject | null = null;
  private projectorCssObject: CSS3DObject | null = null;
  private projectorCutoutMesh: THREE.Mesh | null = null;
  private projectorCutoutMat: THREE.ShaderMaterial | null = null;
  private betuahTvCssObject: CSS3DObject | null = null;
  private betuahTvCutoutMesh: THREE.Mesh | null = null;
  private betuahTvCutoutMat: THREE.ShaderMaterial | null = null;

  private textures: ReturnType<typeof createSharedLabTextures> | null = null;
  private monitorTextures: MonitorTextureManager | null = null;
  private roomHandle: ReturnType<typeof buildLabRoom> | null = null;
  private courtyardHandle: LabCourtyardHandle | null = null;
  private betuahHandle: BetuahHandle | null = null;
  private clubAmbienceActive = false;
  private lastClubProximity = 0;
  private labInteriorVisible = true;
  private preloadListeners = new Set<(state: ScenePreloadProgress) => void>();
  private preloadState: ScenePreloadProgress = {
    percent: 12,
    stage: 'Memuat Dunia Bandung & UNIKOM',
    detail: 'Menyiapkan peta Jl. Dipati Ukur, Kampus Dago & Warmindo Betuah',
    done: false,
  };
  private lastCiscoPortsRef: readonly { id: string; adminUp: boolean }[] | null = null;
  private cachedCiscoPortUpMap: Record<string, boolean> = {};

  private getCiscoPortUpMap(
    ports: readonly { id: string; adminUp: boolean }[]
  ): Record<string, boolean> {
    if (this.lastCiscoPortsRef !== ports) {
      this.lastCiscoPortsRef = ports;
      const nextMap: Record<string, boolean> = {};
      for (let i = 0; i < ports.length; i += 1) {
        nextMap[ports[i].id] = ports[i].adminUp;
      }
      this.cachedCiscoPortUpMap = nextMap;
    }
    return this.cachedCiscoPortUpMap;
  }

  private portalTeleportCooldownUntilMs = 0;
  private portalWarpKickUntilMs = 0;
  private hoveredBetuahFan: { id: BetuahFanId; label: string } | null = null;
  private workstations: ReturnType<typeof buildAllWorkstations> | null = null;
  private lastLocationChangeSeq = useLabStore.getState().locationChangeSeq;
  private remoteAvatars: RemoteAvatarManager | null = null;
  private heldUsbHandle: ReturnType<typeof createHeldSanDiskUsb> | null = null;
  private heldCabinetHandle: HeldLabItemsHandle | null = null;
  private heldAcRemoteHandle: AcRemoteModelHandle | null = null;
  private heldBetuahFoodHandle: HeldBetuahFoodHandle | null = null;
  private heldBetuahOrderSlipHandle: HeldBetuahOrderSlipHandle | null = null;
  private firstPersonEmoteHands: FirstPersonEmoteHandsHandle | null = null;
  private readonly localSpawnPose = getLocalPlayerSpawnPose();
  private prevFpCamYaw: number = this.localSpawnPose.yaw;
  private prevFpCamPitch: number = this.localSpawnPose.pitch;
  private fpLookSwayX = 0;
  private fpLookSwayY = 0;
  private lastHeldItemBobY = 0;
  private lastHeldItemSwayX = 0;
  private lastHeldItemLungeZ = 0;
  private readonly tppCamera = new ThirdPersonCameraController();
  private readonly tppAnchorScratch = new THREE.Vector3();
  private emoteCamOffsetY = 0;
  private readonly jumpState = createInitialPlayerJumpState();
  private get verticalVelocity(): number {
    return this.jumpState.verticalVelocity;
  }
  private set verticalVelocity(v: number) {
    this.jumpState.verticalVelocity = v;
  }
  private get jumpOffsetY(): number {
    return this.jumpState.jumpOffsetY;
  }
  private set jumpOffsetY(v: number) {
    this.jumpState.jumpOffsetY = v;
  }
  private get isAirborne(): boolean {
    return this.jumpState.isAirborne;
  }
  private set isAirborne(v: boolean) {
    this.jumpState.isAirborne = v;
  }
  private airVelX = 0;
  private airVelZ = 0;
  private lastGroundVelX = 0;
  private lastGroundVelZ = 0;
  private get jumpPrepRemainingSec(): number {
    return this.jumpState.jumpPrepRemainingSec;
  }
  private set jumpPrepRemainingSec(v: number) {
    this.jumpState.jumpPrepRemainingSec = v;
  }
  private get jumpBufferRemainingSec(): number {
    return this.jumpState.jumpBufferRemainingSec;
  }
  private set jumpBufferRemainingSec(v: number) {
    this.jumpState.jumpBufferRemainingSec = v;
  }
  private get jumpLandingTimer(): number {
    return this.jumpState.jumpLandingTimer;
  }
  private set jumpLandingTimer(v: number) {
    this.jumpState.jumpLandingTimer = v;
  }
  private get jumpLandingStrength(): number {
    return this.jumpState.jumpLandingStrength;
  }
  private set jumpLandingStrength(v: number) {
    this.jumpState.jumpLandingStrength = v;
  }
  private get jumpAirSpeedNorm(): number {
    return this.jumpState.jumpAirSpeedNorm;
  }
  private set jumpAirSpeedNorm(v: number) {
    this.jumpState.jumpAirSpeedNorm = v;
  }
  private static readonly RAGDOLL_STANDUP_DURATION_SEC = 1.25;
  private ragdollTimerSec = 0;
  private ragdollTotalSec = 3.05;
  private ragdollRecoveryGraceSec = 0;
  private ragdollVelX = 0;
  private ragdollVelZ = 0;
  private ragdollSpinAngle = 0;
  private ragdollSpinRate = 0;
  private ragdollTumblePitch = -0.35;
  private ragdollPitchRate = -4.8;
  private ragdollTumbleRoll = 0;
  private ragdollRollRate = 0;
  private ragdollBounceCount = 0;
  private ragdollImpactJolt = 0;
  private ragdollFaceDown = false;
  private ragdollSeed = 1.7;
  private ragdollFovKick = 0;
  private lastPlayerRespawnSeq = 0;
  private lastSekeloaNoticeMs = -Infinity;

  private notifySekeloaLimit() {
    const now = performance.now();
    if (now - this.lastSekeloaNoticeMs > 6000) {
      useLabStore.getState().showStatusToast('Batas Sekeloa di Martabak MM. Silakan putar balik.');
    }
    this.lastSekeloaNoticeMs = now;
  }
  private bikeDamageCooldownSec = 0;
  private localPunchTimerSec = 0;
  private localPunchCombo: PunchComboStep = 0;
  private lastLocalPunchMs = 0;
  private localHitRecoilSec = 0;
  private meleeKnockVelX = 0;
  private meleeKnockVelZ = 0;
  private readonly lastPunchReceivedByAttacker = new Map<string, number>();
  private localAvatarYaw: number = this.localSpawnPose.yaw;
  private lastTppShowLocalAvatar = false;
  private lastTppHideFpViewmodel = false;
  private lastTppEffectiveDist = 0;
  private initSceneMs = 0;
  private perfHudEl: HTMLDivElement | null = null;
  private perfProfilerEnabled = false;
  private readonly perfFrameRing = new Float32Array(120);
  private readonly perfCpuRing = new Float32Array(120);
  private perfRingIdx = 0;
  private perfRingCount = 0;
  private lastPerfHudUpdateMs = 0;
  private perfLogs: PerfLogEntry[] = [];
  private perfLogSeq = 0;
  private perfHeavyGroups: PerfHeavyGroupEntry[] = [];
  private lastPerfHeavyScanMs = 0;
  private lastPerfSpikeLogMs = 0;
  private lastPerfAdvisoryMs = 0;
  private perfShadowCountWindow = 0;
  private perfShadowUpdatesPerSec = 0;
  private lastPerfShadowRateMs = 0;
  private perfLastPhases: PerfPhaseTimings = {
    moveMs: 0,
    labMs: 0,
    courtyardMs: 0,
    betuahMs: 0,
    renderMs: 0,
    css3dMs: 0,
    totalCpuMs: 0,
  };
  private perfLastFrameMs = 16.67;
  private perfLastBypassPost = false;
  private perfBetuahBuildMs: number | null = null;
  private cachedLabRoomTargets: THREE.Object3D[] = [];
  private lastHoverCheckKey = '';
  private lastHoverCheckMs = 0;
  private lastBgWorkstationSyncMs = 0;
  private readonly cachedVoiceRemotePositions: Record<string, PlayerPosition> = {};
  private shadowDirty = true;
  private lastShadowUpdateMs = 0;
  private shadowBurstUntilMs = 0;
  private lastShadowStateMask = -1;
  private lastDoorShadowMask = -1;
  private lastShadowPlayerX = 0;
  private lastShadowPlayerY = 0;
  private lastShadowPlayerZ = 0;
  private startupShadowRefreshCount = 0;
  private readonly startupAtMs = performance.now();
  private foodEatAnimUntilMs = 0;
  private hoveredBetuahTablePoint: { x: number; y: number; z: number } | null = null;
  private hoveredPlacedFoodId: string | null = null;
  private betuahPlacedFoodGroup: THREE.Group | null = null;
  private placedFoodMeshes = new Map<string, THREE.Group>();
  private placedFoodHitboxes = new Map<string, THREE.Mesh>();
  private thrownFoods: Array<{
    id: string;
    item: BetuahFoodItemId;
    mesh: THREE.Group;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    floorY: number;
    rotVel: number;
  }> = [];
  private plugAnimUntilMs = 0;
  private acRemoteEquipStartMs = 0;
  private acRemotePressUntilMs = 0;
  private isDraggingUsb = false;
  private isDrawingWhiteboard = false;
  private whiteboardPointerId: number | null = null;
  private whiteboardDrawTool: 'MARKER' | 'ERASER' = 'MARKER';
  private whiteboardDrawColor = '#111827';
  private whiteboardDrawSizePx = 7;
  private lastWhiteboardUv: { u: number; v: number } | null = null;
  private whiteboardRectCache: DOMRect | null = null;
  private activeStrokePoints: number[] = [];
  private realtimeStrokePoints: number[] = [];
  private lastRealtimeStrokeFlushMs = 0;
  private lastSyncedWbKey = '';

  private rafId: number | null = null;
  private disposed = false;

  // Player state in roaming mode (each player wakes up in their own assigned Kost Premium NSP room)
  private playerPos = new THREE.Vector3(
    this.localSpawnPose.x,
    this.localSpawnPose.y,
    this.localSpawnPose.z
  );
  private yaw: number = this.localSpawnPose.yaw;
  private pitch: number = this.localSpawnPose.pitch;
  private savedRoomPose: { pos: THREE.Vector3; yaw: number; pitch: number } = {
    pos: new THREE.Vector3(SPAWN_POSE.x, SPAWN_POSE.y, SPAWN_POSE.z),
    yaw: SPAWN_POSE.yaw,
    pitch: SPAWN_POSE.pitch,
  };

  private keys = new Set<string>();
  private virtualStrafe = 0;
  private virtualForward = 0;
  private virtualSprint = false;
  private focusBottomReservePx = FOCUS_BAR_HEIGHT_PX;
  private raycaster = new THREE.Raycaster();
  private screenCenter = new THREE.Vector2(0, 0);
  private pointerNdc = new THREE.Vector2();
  private lastTeleportSeq = 0;
  private dragLookActive = false;
  private dragLookPointerId: number | null = null;
  private dragLookPointerType = '';
  private dragLookMovedDist = 0;
  private dragLookLastX = 0;
  private dragLookLastY = 0;
  private hoveredBetuahSeatPose: BetuahSeatPose | null = null;
  private readonly fuel = new FuelService();
  private readonly idleVehicles = new IdleVehicleReturn();
  private checkParkedAt = 0;
  private fuelScene?: FuelServiceScene;
  private unsubFuelStore: (() => void) | null = null;
  private drivableBikesGroup = new THREE.Group();
  private activeBike: {
    id: string;
    sourceParkedId: string | null;
    variant: OpenSourceBikeVariant;
    bodyHex: number;
    visual: DrivableMotorcycleVisualHandle;
    physics: MotorcyclePhysicsState;
    groundY: number;
    verticalVelocity: number;
    slopePitchX: number;
    lastBraking: boolean;
    lastBoosting: boolean;
    preMountPos: { x: number; z: number };
    transition: {
      mode: BikeTransitionMode;
      elapsedSec: number;
      durationSec: number;
      fromTipRad: number;
      side: 1 | -1;
      startPlayerX: number;
      startPlayerZ: number;
      targetDismountPos?: { x: number; z: number };
      lastEval: BikeTransitionEvaluation;
    } | null;
  } | null = null;
  private reParkedBikes: Array<{
    id: string;
    sourceParkedId: string | null;
    variant: OpenSourceBikeVariant;
    bodyHex: number;
    visual: DrivableMotorcycleVisualHandle;
    x: number;
    y: number;
    z: number;
    yaw: number;
    tipCurrentRad?: number;
    tipTargetRad?: number;
    slideVelX?: number;
    slideVelZ?: number;
    needsRestSync?: boolean;
  }> = [];
  private hoveredBikeCandidate:
    | { kind: 'REGISTRY'; entry: ParkedMotorcycleEntry }
    | {
        kind: 'REPARKED';
        entry: {
          id: string;
          sourceParkedId: string | null;
          variant: OpenSourceBikeVariant;
          bodyHex: number;
          visual: DrivableMotorcycleVisualHandle;
          x: number;
          y: number;
          z: number;
          yaw: number;
          tipCurrentRad?: number;
          tipTargetRad?: number;
          slideVelX?: number;
          slideVelZ?: number;
          needsRestSync?: boolean;
        };
      }
    | null = null;
  private readonly _bikeWorldPos = new THREE.Vector3();
  private readonly _bikeLookDir = new THREE.Vector3();
  private lastBikeHudPushMs = 0;
  private lastBikeHudSig = '';
  private lastMouseMoveMs = 0;
  private lastDismountBikeSeq = 0;
  private lastBikeToggleMs = 0;
  private nextReParkedBikeSeq = 0;
  private lastBikeHornBroadcastMs = 0;
  private carDriftScreechCooldownSec = 0;
  private readonly drivableCarsGroup = new THREE.Group();
  private carCabin?: ReturnType<typeof createCarCabin>;
  private readonly peerContacts = new PeerContacts();
  private seatRequest?: PassengerRequest;
  private requestUntil = 0;
  private rideDriver?: PlayerStateBroadcastPayload;
  private seatVehicle?: string;
  private passengers: string[] = [];
  private activeCar: {
    id: string;
    sourceParkedId: string | null;
    variant: OpenSourceCarVariant;
    bodyHex: number;
    targetLength?: number;
    heightFactor?: number;
    visual: DrivableCarVisualHandle;
    physics: CarPhysicsState;
    groundY: number;
    verticalVelocity: number;
    slopePitchX: number;
    preMountPos: { x: number; z: number };
  } | null = null;
  private readonly parkedSlides = new Map<string, { velocity: Slide; local: boolean; sent?: number }>();
  private reParkedCars: Array<{
    id: string;
    sourceParkedId: string | null;
    variant: OpenSourceCarVariant;
    bodyHex: number;
    targetLength?: number;
    heightFactor?: number;
    visual: DrivableCarVisualHandle;
    x: number;
    y: number;
    z: number;
    yaw: number;
    lastImpactMs?: number;
  }> = [];
  private hoveredCarCandidate:
    | { kind: 'REGISTRY'; entry: ParkedCarEntry }
    | {
        kind: 'REPARKED';
        entry: {
          id: string;
          sourceParkedId: string | null;
          variant: OpenSourceCarVariant;
          bodyHex: number;
          targetLength?: number;
          heightFactor?: number;
          visual: DrivableCarVisualHandle;
          x: number;
          y: number;
          z: number;
          yaw: number;
        };
      }
    | null = null;
  private nextReParkedCarSeq = 0;
  private lastCarToggleMs = 0;
  private lastCarCrashMs = 0;
  private lastCarCrashSpeed = 0;
  private readonly trafficObstaclesScratch: TrafficVehicleObstacle[] = [];
  private readonly gameFeel = new GameFeelController();
  private webglContextLost = false;
  private onWebglContextLost: ((e: Event) => void) | null = null;
  private onWebglContextRestored: (() => void) | null = null;
  private lastRepairCarSeq = 0;
  private wastedSlowMoScale = 1.0;
  private wastedElapsedSec = 0;
  private wasRagdollActive = false;
  private readonly lastBikeHitSentByTarget = new Map<string, number>();
  private readonly lastBikeHitReceivedByRider = new Map<string, number>();
  private hoveredNpcId: string | null = null;
  private lastNotifiedEmote: PlayerEmoteId | null = null;
  private hoveredKostBedPose: KostBedPose | null = null;
  private lastKostBedPose: KostBedPose | null = null;
  private kostSleepHealAccumSec = 0;

  // Camera transition state
  private transition: {
    kind:
      | 'TO_WORKSTATION'
      | 'TO_ROAMING'
      | 'TO_WHITEBOARD'
      | 'FROM_WHITEBOARD'
      | 'TO_LECTURER'
      | 'FROM_LECTURER'
      | 'TO_BETUAH_SEAT'
      | 'FROM_BETUAH_SEAT'
      | 'TO_KOST_SLEEP'
      | 'FROM_KOST_SLEEP';
    pcId: WorkstationId | null;
    startTime: number;
    durationMs: number;
    fromPos: THREE.Vector3;
    fromQuat: THREE.Quaternion;
    fromFov: number;
    toPos: THREE.Vector3;
    toQuat: THREE.Quaternion;
    toFov: number;
  } | null = null;

  // Smooth Focus Mode zoom-in / zoom-out camera transition
  private focusTransition: {
    direction: 'ENTER' | 'EXIT';
    pcId: WorkstationId;
    startTime: number;
    durationMs: number;
    fromPos: THREE.Vector3;
    fromQuat: THREE.Quaternion;
    fromFov: number;
    toPos: THREE.Vector3;
    toQuat: THREE.Quaternion;
    toFov: number;
  } | null = null;
  private isFlatFocusActive = false;

  private unsubLabStore: (() => void) | null = null;
  private unsubMultiplayerStore: (() => void) | null = null;
  private unsubVoiceStore: (() => void) | null = null;
  private lastSpatialAudioUpdateAt = 0;
  private hitsRadioAudio = new HitsRadioAudioEngine();
  private trafficAudio = new TrafficAudioEngine();
  private projectorBeamSampler = new ProjectorBeamSampler();
  private readonly tmpWbCenter = new THREE.Vector3(0, PROJECTOR_POS_Y, PROJECTOR_POS_Z);
  private readonly tmpBetuahTvCenter = new THREE.Vector3(
    BETUAH_TV_POS_X,
    BETUAH_TV_POS_Y,
    BETUAH_TV_POS_Z
  );
  private readonly tmpCamForward = new THREE.Vector3();
  private readonly tmpToWb = new THREE.Vector3();
  private lastBeamUpdateMs = -1000;
  private lastBeamKey = '';
  private lastProjCamKey = '';
  private lastProjectorVisible = false;
  private lastBetuahTvVisible = false;
  private prevFocusedId: WorkstationId | null = useLabStore.getState().focusedWorkstationId;
  private prevMode = useLabStore.getState().interactionMode;
  private prevFocusMode = useLabStore.getState().isFocusMode;
  private prevCeilingLightsOn = useLabStore.getState().ceilingLightsOn;
  private prevHeldAcRemote = useLabStore.getState().heldAcRemote;
  private prevActiveEmote = useLabStore.getState().activeEmote;
  private prevGraphicsQuality = useLabStore.getState().graphicsQuality;
  private prevRenderDistance = useLabStore.getState().renderDistance;
  private lastSunSnapX = Number.NaN;
  private lastSunSnapZ = Number.NaN;

  constructor(container: HTMLElement) {
    this.container = container;
    this.container.style.overflow = 'clip';
    this.container.style.isolation = 'isolate';
    this.container.style.touchAction = 'none';

    this.screenMountEl = document.createElement('div');
    this.screenMountEl.style.width = '1280px';
    this.screenMountEl.style.height = '720px';
    this.screenMountEl.style.overflow = 'clip';
    this.screenMountEl.style.background = '#030406';
    this.screenMountEl.style.pointerEvents = 'auto';

    this.projectorMountEl = document.createElement('div');
    this.projectorMountEl.style.width = `${PROJECTOR_CSS_WIDTH}px`;
    this.projectorMountEl.style.height = `${PROJECTOR_CSS_HEIGHT}px`;
    this.projectorMountEl.style.overflow = 'hidden';
    this.projectorMountEl.style.background = '#000';
    this.projectorMountEl.style.pointerEvents = 'none';

    this.betuahTvMountEl = document.createElement('div');
    this.betuahTvMountEl.style.width = `${PROJECTOR_CSS_WIDTH}px`;
    this.betuahTvMountEl.style.height = `${PROJECTOR_CSS_HEIGHT}px`;
    this.betuahTvMountEl.style.overflow = 'hidden';
    this.betuahTvMountEl.style.background = '#050810';
    this.betuahTvMountEl.style.pointerEvents = 'none';

    this.scene = new GameplayScene();
    this.poolBalls = new ForklikBalls(this.scene);
    this.scene.background = new THREE.Color(0xc8ddef);
    this.scene.fog = new THREE.Fog(0xb8cadc, 115, 360);

    const w = container.clientWidth || 1280;
    const h = container.clientHeight || 720;
    const initFov = computeResponsiveFov(ROAMING_FOV, w / h, 64);
    this.camera = new THREE.PerspectiveCamera(initFov, w / h, 0.04, 720);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

    this.projectorCssCamera = new THREE.PerspectiveCamera(
      initFov,
      w / h,
      0.04 * PROJECTOR_CSS_PPM,
      40 * PROJECTOR_CSS_PPM
    );
    this.projectorCssCamera.rotation.order = 'YXZ';

    const initStartMs = performance.now();
    this.initRenderersAndScene(w, h);
    this.initSceneMs = performance.now() - initStartMs;
    if (typeof window !== 'undefined' && window.location.search.includes('perf=1')) {
      const el = document.createElement('div');
      el.id = 'lab-perf-overlay';
      el.setAttribute('data-testid', 'lab-perf-overlay');
      el.style.cssText =
        'position:fixed;left:10px;bottom:52px;z-index:9999;pointer-events:none;background:rgba(8,15,30,0.88);color:#e2f1ff;font:600 11px/1.45 "IBM Plex Mono",Consolas,monospace;padding:6px 9px;border-radius:3px;border:1px solid #38bdf8;white-space:pre;';
      el.textContent = `INIT: ${this.initSceneMs.toFixed(0)}ms`;
      document.body.appendChild(el);
      this.perfHudEl = el;
      if (this.webglRenderer) {
        this.webglRenderer.info.autoReset = false;
      }
    }
    this.bindEvents();
    this.syncWorkstations(performance.now(), true);
    this.startLoop();
  }

  private initRenderersAndScene(width: number, height: number): void {
    try {
      const isJsdom =
        typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
      const testCanvas = isJsdom ? null : document.createElement('canvas');
      const gl = testCanvas ? testCanvas.getContext('webgl2') || testCanvas.getContext('webgl') : null;
      if (!gl) {
        // Headless/jsdom environment without WebGL: attach screenMountEl & projectorMountEl invisibly in container so portals still work in tests
        this.screenMountEl.style.width = '100%';
        this.screenMountEl.style.height = '100%';
        this.container.appendChild(this.screenMountEl);
        this.container.appendChild(this.projectorMountEl);
        this.container.appendChild(this.betuahTvMountEl);
        this.finishPreload();
        return;
      }

      // Layer 1 (zIndex 1, behind WebGL): Dedicated CSS3D renderer for classroom YouTube projector
      const projCssRenderer = new CSS3DRenderer();
      projCssRenderer.setSize(width, height);
      projCssRenderer.domElement.style.position = 'absolute';
      projCssRenderer.domElement.style.inset = '0';
      projCssRenderer.domElement.style.zIndex = '1';
      projCssRenderer.domElement.style.isolation = 'isolate';
      projCssRenderer.domElement.style.contain = 'layout style paint';
      projCssRenderer.domElement.style.overflow = 'clip';
      projCssRenderer.domElement.style.pointerEvents = 'none';
      projCssRenderer.domElement.style.visibility = 'hidden';
      this.container.appendChild(projCssRenderer.domElement);
      this.projectorCssRenderer = projCssRenderer;

      // Layer 2 (zIndex 2): Alpha-capable WebGL renderer so hardware depth-tested cutout reveals projector behind avatars/desks
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        premultipliedAlpha: true,
        powerPreference: 'high-performance',
      });
      const initQuality = useLabStore.getState().graphicsQuality;
      const dpr = window.devicePixelRatio || 1;
      const maxMobilePr = isCoarsePointerDevice()
        ? initQuality === 'ULTRA'
          ? 1.75
          : 1.5
        : 2;
      renderer.setClearColor(0x8cc8f8, 1);
      renderer.setPixelRatio(
        initQuality === 'LOW'
          ? 1
          : initQuality === 'MEDIUM'
            ? Math.min(dpr, 1.5)
            : Math.min(dpr, maxMobilePr)
      );
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = initQuality !== 'LOW';
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = initQuality !== 'LOW';
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      renderer.domElement.style.position = 'absolute';
      renderer.domElement.style.inset = '0';
      renderer.domElement.style.zIndex = '2';
      renderer.domElement.style.transform = 'translateZ(0)';
      renderer.domElement.style.touchAction = 'none';
      this.onWebglContextLost = (e: Event) => {
        e.preventDefault();
        this.webglContextLost = true;
      };
      this.onWebglContextRestored = () => {
        this.webglContextLost = false;
        this.shadowDirty = true;
        if (this.webglRenderer && useLabStore.getState().graphicsQuality !== 'LOW') {
          this.webglRenderer.shadowMap.needsUpdate = true;
        }
      };
      renderer.domElement.addEventListener('webglcontextlost', this.onWebglContextLost, false);
      renderer.domElement.addEventListener('webglcontextrestored', this.onWebglContextRestored, false);
      this.container.appendChild(renderer.domElement);
      this.webglRenderer = renderer;

      // Procedural HDR PMREM environment reflections (indoor lab + outdoor tropical sky)
      try {
        this.sceneEnvs = createSceneEnvironmentMaps(renderer);
        this.scene.environment = this.sceneEnvs.indoorEnvMap;
        this.scene.environmentIntensity = 0.62;
      } catch {
        this.sceneEnvs = null;
      }

      // Alpha-safe WebGL2 MSAA EffectComposer (selective bloom + ACES + subtle filmic polish)
      this.postProcess = createPostProcessingPipeline(
        renderer,
        this.scene,
        this.camera,
        width,
        height,
        initQuality
      );

      // Layer 3 (zIndex 5, above WebGL): Dedicated CSS3D renderer for interactive PC monitor UI
      const cssRenderer = new CSS3DRenderer();
      cssRenderer.setSize(width, height);
      cssRenderer.domElement.style.position = 'absolute';
      cssRenderer.domElement.style.inset = '0';
      cssRenderer.domElement.style.zIndex = '5';
      cssRenderer.domElement.style.overflow = 'clip';
      cssRenderer.domElement.style.pointerEvents = 'none';
      cssRenderer.domElement.style.display = 'none';
      this.container.appendChild(cssRenderer.domElement);
      this.cssRenderer = cssRenderer;

      const cssObj = new CSS3DObject(this.screenMountEl);
      cssObj.scale.setScalar(CSS3D_SCREEN_SCALE);
      cssObj.visible = false;
      this.monitorCssScene.add(cssObj);
      this.cssObject = cssObj;

      const projCssObj = new CSS3DObject(this.projectorMountEl);
      // CSS3DObject resets pointerEvents to 'auto'; restore 'none' and keep exact scale=1 in pixel space
      this.projectorMountEl.style.pointerEvents = 'none';
      projCssObj.scale.set(1, 1, 1);
      projCssObj.position.set(
        0,
        PROJECTOR_POS_Y * PROJECTOR_CSS_PPM,
        PROJECTOR_POS_Z * PROJECTOR_CSS_PPM
      );
      projCssObj.visible = false;
      this.projectorCssScene.add(projCssObj);
      this.projectorCssObject = projCssObj;

      // Depth-tested alpha cutout quad on whiteboard plane that lets WebGL objects in front cleanly occlude projector
      const cutoutGeo = new THREE.PlaneGeometry(
        PROJECTOR_WORLD_WIDTH - 0.004,
        PROJECTOR_WORLD_HEIGHT - 0.004
      );
      const cutoutMat = new THREE.ShaderMaterial({
        uniforms: {
          uDimAlpha: { value: 0.05 },
        },
        vertexShader: /* glsl */ `
          void main() {
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uDimAlpha;
          void main() {
            gl_FragColor = vec4(0.0, 0.0, 0.0, uDimAlpha);
          }
        `,
        blending: THREE.NoBlending,
        depthTest: true,
        depthWrite: true,
        transparent: false,
        side: THREE.FrontSide,
      });
      const cutoutMesh = new THREE.Mesh(cutoutGeo, cutoutMat);
      cutoutMesh.name = 'ProjectorAlphaCutout';
      cutoutMesh.position.set(0, PROJECTOR_POS_Y, PROJECTOR_POS_Z);
      cutoutMesh.visible = false;
      cutoutMesh.raycast = () => {};
      this.scene.add(cutoutMesh);
      this.projectorCutoutMat = cutoutMat;
      this.projectorCutoutMesh = cutoutMesh;

      // Betuah L2 Wall TV live CSS3D overlay + depth-tested alpha cutout (for YouTube, Kick.com & Video)
      const betuahTvCssObj = new CSS3DObject(this.betuahTvMountEl);
      this.betuahTvMountEl.style.pointerEvents = 'none';
      betuahTvCssObj.scale.set(
        (BETUAH_TV_WORLD_WIDTH * PROJECTOR_CSS_PPM) / PROJECTOR_CSS_WIDTH,
        (BETUAH_TV_WORLD_HEIGHT * PROJECTOR_CSS_PPM) / PROJECTOR_CSS_HEIGHT,
        1
      );
      betuahTvCssObj.position.set(
        BETUAH_TV_POS_X * PROJECTOR_CSS_PPM,
        BETUAH_TV_POS_Y * PROJECTOR_CSS_PPM,
        BETUAH_TV_POS_Z * PROJECTOR_CSS_PPM
      );
      betuahTvCssObj.rotation.y = 0;
      betuahTvCssObj.visible = false;
      this.projectorCssScene.add(betuahTvCssObj);
      this.betuahTvCssObject = betuahTvCssObj;

      const tvCutoutGeo = new THREE.PlaneGeometry(
        BETUAH_TV_WORLD_WIDTH - 0.004,
        BETUAH_TV_WORLD_HEIGHT - 0.004
      );
      const tvCutoutMat = new THREE.ShaderMaterial({
        uniforms: {
          uDimAlpha: { value: 0.02 },
        },
        vertexShader: /* glsl */ `
          void main() {
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uDimAlpha;
          void main() {
            gl_FragColor = vec4(0.0, 0.0, 0.0, uDimAlpha);
          }
        `,
        blending: THREE.NoBlending,
        depthTest: true,
        depthWrite: true,
        transparent: false,
        side: THREE.FrontSide,
      });
      const tvCutoutMesh = new THREE.Mesh(tvCutoutGeo, tvCutoutMat);
      tvCutoutMesh.name = 'BetuahTvAlphaCutout';
      tvCutoutMesh.position.set(BETUAH_TV_POS_X, BETUAH_TV_POS_Y, BETUAH_TV_POS_Z + 0.002);
      tvCutoutMesh.rotation.y = 0;
      tvCutoutMesh.visible = false;
      tvCutoutMesh.raycast = () => {};
      this.scene.add(tvCutoutMesh);
      this.betuahTvCutoutMat = tvCutoutMat;
      this.betuahTvCutoutMesh = tvCutoutMesh;

      this.textures = createSharedLabTextures(WORKSTATION_IDS);
      this.monitorTextures = new MonitorTextureManager();
      this.roomHandle = buildLabRoom(this.scene, this.textures);
      this.courtyardHandle = buildLabCourtyard(this.scene, {
        setOutdoorSky: this.sceneEnvs?.setOutdoorSky,
        loadExternalModels: true,
        onNpcSpeak: (evt) => this.playSpatialNpcVoice(evt, 'ambient'),
      });
      this.cachedLabRoomTargets = [
        ...this.roomHandle.roomInteractables,
        ...this.courtyardHandle.interactables,
      ];
      this.roomHandle.applyQuality(initQuality);
      this.courtyardHandle.applyQuality(initQuality);
      // Lazy-build Warmindo Betuah on demand when entering BETUAH to keep Lab startup & VRAM lean
      this.betuahPlacedFoodGroup = new THREE.Group();
      this.betuahPlacedFoodGroup.name = 'BetuahPlacedFoodGroup';
      this.workstations = buildAllWorkstations(this.scene, this.textures, this.monitorTextures);
      this.applyLocationVisibility(useLabStore.getState().activeLocation);
      this.drivableBikesGroup.name = 'DrivableMotorcyclesGroup';
      this.scene.add(this.drivableBikesGroup);
      this.drivableCarsGroup.name = 'DrivableCarsGroup';
      this.scene.add(this.drivableCarsGroup);
      this.reconcileSyncedWorldBikes();
      this.reconcileSyncedWorldCars();
      this.remoteAvatars = new RemoteAvatarManager(this.scene);

      const syncAvatarsNow = () => {
        const mp = useMultiplayerStore.getState();
        const voicePeers = useVoiceStore.getState().peerStates;
        this.remoteAvatars?.syncState(mp.playerId, mp.players, mp.remoteStates, voicePeers);
      };
      const buildSpeakingAvatarSig = (
        peers: ReturnType<typeof useVoiceStore.getState>['peerStates']
      ): string =>
        Object.entries(peers)
          .filter(([, p]) => p.speaking && !p.localMuted)
          .map(([id]) => id)
          .sort()
          .join(',');
      let lastVoiceAvatarSig = buildSpeakingAvatarSig(useVoiceStore.getState().peerStates);
      syncAvatarsNow();
      this.unsubMultiplayerStore = useMultiplayerStore.subscribe(syncAvatarsNow);
      this.unsubVoiceStore = useVoiceStore.subscribe((state) => {
        const nextSig = buildSpeakingAvatarSig(state.peerStates);
        if (nextSig !== lastVoiceAvatarSig) {
          lastVoiceAvatarSig = nextSig;
          syncAvatarsNow();
        }
      });

      this.scene.add(this.camera);
      this.heldUsbHandle = createHeldSanDiskUsb();
      this.heldUsbHandle.group.position.set(0.18, -0.15, -0.34);
      this.heldUsbHandle.group.rotation.set(-0.22, -0.45, 0.12);
      this.heldUsbHandle.group.scale.setScalar(1.35);
      this.heldUsbHandle.group.visible = false;
      this.camera.add(this.heldUsbHandle.group);

      this.heldCabinetHandle = createHeldLabItems();
      this.heldCabinetHandle.group.position.set(0.18, -0.15, -0.34);
      this.heldCabinetHandle.group.rotation.set(-0.18, -0.35, 0.1);
      this.heldCabinetHandle.group.scale.setScalar(1.28);
      this.heldCabinetHandle.group.visible = false;
      this.camera.add(this.heldCabinetHandle.group);

      this.heldAcRemoteHandle = createAcRemoteModel(true);
      this.heldAcRemoteHandle.group.position.set(0.17, -0.14, -0.31);
      this.heldAcRemoteHandle.group.rotation.set(-0.34, -0.24, 0.14);
      this.heldAcRemoteHandle.group.scale.setScalar(1.35);
      this.heldAcRemoteHandle.group.visible = false;
      this.camera.add(this.heldAcRemoteHandle.group);

      this.heldBetuahFoodHandle = createHeldBetuahFood();
      this.heldBetuahFoodHandle.group.position.set(0.21, -0.2, -0.38);
      this.heldBetuahFoodHandle.group.rotation.set(0.12, -0.28, 0.04);
      this.heldBetuahFoodHandle.group.scale.setScalar(1.0);
      this.heldBetuahFoodHandle.group.visible = false;
      this.camera.add(this.heldBetuahFoodHandle.group);

      this.heldBetuahOrderSlipHandle = createHeldBetuahOrderSlip();
      this.heldBetuahOrderSlipHandle.group.position.set(0.17, -0.18, -0.34);
      this.heldBetuahOrderSlipHandle.group.rotation.set(0.78, -0.22, 0.08);
      this.heldBetuahOrderSlipHandle.group.visible = false;
      this.camera.add(this.heldBetuahOrderSlipHandle.group);

      const initialFpVariant = pickAvatarVariant(
        useMultiplayerStore.getState().playerId || 'local-player'
      );
      this.firstPersonEmoteHands = createFirstPersonEmoteHands({ variant: initialFpVariant });
      this.camera.add(this.firstPersonEmoteHands.group);

      this.roomHandle.applyQuality(useLabStore.getState().graphicsQuality);
      this.courtyardHandle.applyQuality(useLabStore.getState().graphicsQuality);
      this.applyCeilingLights(useLabStore.getState().ceilingLightsOn);

      const isJsdomRuntime =
        typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
      if (!isJsdomRuntime) {
        void this.runPreloadAndShaderWarmup()
          .catch((error: unknown) => console.warn('[DIPATIUKUR-DISTRICT] Scene warmup failed:', error))
          .finally(() => this.finishPreload());
      } else {
        this.finishPreload();
      }
    } catch {
      // Fallback cleanly in constrained environments
      if (!this.screenMountEl.parentElement) {
        this.container.appendChild(this.screenMountEl);
      }
      this.finishPreload();
    }
  }

  public onPreloadProgress(
    cb: (state: ScenePreloadProgress) => void
  ): () => void {
    this.preloadListeners.add(cb);
    cb(this.preloadState);
    return () => {
      this.preloadListeners.delete(cb);
    };
  }

  private emitPreloadProgress(stage: string, detail: string, percent: number): void {
    this.preloadState = { stage, detail, percent, done: percent === 100 };
    for (const cb of this.preloadListeners) {
      cb(this.preloadState);
    }
  }

  private advancePreload(percent: number): void {
    const {stage, detail} = this.preloadState;
    if (percent > this.preloadState.percent) this.emitPreloadProgress(stage, detail, percent);
  }

  private finishPreload(): void {
    if (this.disposed || this.preloadState.done) return;
    this.emitPreloadProgress('Siap Masuk Simulasi', 'Dunia 3D siap dimainkan', 100);
  }

  private async runPreloadAndShaderWarmup(): Promise<void> {
    const deadline = performance.now() + 16000;
    const canWarmUp = () => !this.disposed && performance.now() < deadline;
    const nextFrame = () =>
      new Promise<void>((resolve) => {
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(() => resolve());
        } else {
          setTimeout(resolve, 16);
        }
      });

    await nextFrame();
    if (this.disposed) return;

    // 1. Build embedded 3D Warmindo Betuah upfront during loading screen (prevents 8.9s mid-game hitch at z = -125!)
    this.emitPreloadProgress(
      'Menyiapkan Warmindo Betuah & Jl. Dipati Ukur',
      'Membangun geometri 3D seluruh zona Bandung sebelum mulai',
      19
    );
    this.ensureBetuahBuilt();
    if (this.betuahHandle) {
      this.betuahHandle.setGeometryVisible(false);
    }

    await nextFrame();
    if (this.disposed) return;

    // The street models bring their own materials. Wait for them before
    // compiling, but don't let a slow optional download prevent compilation.
    this.emitPreloadProgress(
      'Memuat Model 3D & Aset Kendaraan',
      'Mengunduh mobil, motor, NPC, dan interior Warmindo Betuah...',
      32
    );
    const courtyardAssets = this.courtyardHandle?.assetsReady ?? Promise.resolve();
    const betuahAssets = this.betuahHandle?.assetsReady ?? Promise.resolve();
    let assetTimeout: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        Promise.allSettled([courtyardAssets, betuahAssets, this.remoteAvatars?.assetsReady]),
        new Promise<void>((resolve) => {
          assetTimeout = setTimeout(resolve, Math.max(0, deadline - performance.now()));
        }),
      ]);
    } finally {
      clearTimeout(assetTimeout);
    }
    if (this.disposed) return;

    // Warm the GPU using representative views of the district.
    if (this.webglRenderer) {
      this.emitPreloadProgress(
        'Mengompilasi Shader & Render GPU Semua Zona',
        'Menghilangkan lag saat jalan ke UNIKOM & Warmindo Betuah...',
        52
      );
      const prevCourtyardVis = this.courtyardHandle?.group.visible ?? true;
      const prevEnvMap = this.scene.environment;
      const savedCamPos = this.camera.position.clone();
      const savedCamQuat = this.camera.quaternion.clone();

      try {
        this.remoteAvatars?.showFuelAttendantForWarmup();
        // Compile with the gameplay lights before exposing the interior zones.
        const shaders = this.postProcess
          ? this.postProcess.compileScene()
          : this.webglRenderer.compileAsync(this.scene, this.camera);
        let linked = false;
        void shaders.then(() => { linked = true; });
        if (!canWarmUp()) return;
        if (this.roomHandle) this.roomHandle.setGeometryVisible(true);
        if (this.workstations) this.workstations.group.visible = true;
        if (this.courtyardHandle) {
          this.courtyardHandle.group.visible = true;
          this.courtyardHandle.setForceAllVisibleForWarmup(true);
        }
        if (this.betuahHandle) this.betuahHandle.setGeometryVisible(true);

        this.webglRenderer.shadowMap.needsUpdate = true;

        // Leave enough time for the first street draw (driver linking) and
        // the next view's vehicle and shadow variants on the Sekeloa approach.
        const firstDrawAt = deadline - 4000;
        if (typeof this.webglRenderer.initTexture === 'function') {
          const texSet = new Set<THREE.Texture>();
          const texSlots = [
            'map',
            'bumpMap',
            'normalMap',
            'roughnessMap',
            'metalnessMap',
            'emissiveMap',
            'alphaMap',
          ] as const;
          this.scene.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh || !mesh.material) return;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const mat of mats) {
              const rec = mat as unknown as Record<string, unknown>;
              for (const key of texSlots) {
                const candidate = rec[key];
                if (candidate instanceof THREE.Texture) {
                  texSet.add(candidate);
                }
              }
            }
          });
          const allTextures = Array.from(texSet);
          for (let ti = 0; ti < allTextures.length; ti += 16) {
            if (this.disposed || performance.now() >= firstDrawAt) break;
            const end = Math.min(allTextures.length, ti + 16);
            for (let j = ti; j < end; j += 1) {
              try {
                this.webglRenderer.initTexture(allTextures[j]);
              } catch {
                // Skip unloaded or jsdom textures
              }
            }
            this.advancePreload(52 + Math.floor(24 * end / allTextures.length));
            await nextFrame();
          }
        }

        // Leave time for first draws even on drivers that only finish linking
        // some programs when a draw is submitted.
        while (!linked && !this.disposed && performance.now() < firstDrawAt) await nextFrame();

        // Warm representative views with the same render target as gameplay.
        const warmupViews: ReadonlyArray<{
          pos: [number, number, number];
          look: [number, number, number];
          indoor?: boolean;
        }> = [
          { pos: [-38.5 + DIPATI_UKUR_SHIFT_X, 4.6, -195.0], look: [-38.5 + DIPATI_UKUR_SHIFT_X, 3.8, -228.0] }, // REZ, Heritage 90, Kios DU, Halte TMB & RaraySae
          { pos: [-41, 4, -395], look: [-73, -3, -533] }, // Sekeloa and Pertamina
          { pos: [-39.5 + DIPATI_UKUR_SHIFT_X, 3.2, BETUAH_WORLD_ANCHOR.z], look: [-52.0 + DIPATI_UKUR_SHIFT_X, 2.4, BETUAH_WORLD_ANCHOR.z] }, // Warmindo Betuah
          { pos: [38, 5, 166], look: [-10, 4, 166] }, // Simpang Dago
          { pos: [0, 1.75, 2.2], look: [0, 1.5, -5.0], indoor: true }, // Lab Komputer UNIKOM
          { pos: [-38.5 + DIPATI_UKUR_SHIFT_X, 4.2, 10.0], look: [-32.0 + DIPATI_UKUR_SHIFT_X, 3.0, -35.0] }, // Unikommart, Heritage & Warung SPG
          { pos: [-2.0, 3.4, 22.0], look: [-2.0, 2.2, 42.0] }, // Kampus Dago & Lapang Parkir
          { pos: [-38.5 + DIPATI_UKUR_SHIFT_X, 4.6, -40.0], look: [-44.0 + DIPATI_UKUR_SHIFT_X, 4.2, -92.0] }, // UNIKOM Miracle & Forklik
          { pos: [-38.5 + DIPATI_UKUR_SHIFT_X, 4.6, -110.0], look: [-36.0 + DIPATI_UKUR_SHIFT_X, 3.8, -148.0] }, // UNIKOM Smart, Harald & Richeese
          { pos: [-38.5 + DIPATI_UKUR_SHIFT_X, 4.6, -142.0], look: [-42.0 + DIPATI_UKUR_SHIFT_X, 4.0, -200.0] }, // Indomaret, Mixue, Aragon & Kabobs
        ];
        this.advancePreload(78);
        for (const [index, view] of warmupViews.entries()) {
          if (!canWarmUp()) break;
          if (this.sceneEnvs) {
            this.scene.environment =
              view.indoor ? this.sceneEnvs.indoorEnvMap : this.sceneEnvs.outdoorEnvMap;
          }
          this.postProcess?.setMode(view.indoor ? 'LAB' : 'COURTYARD');
          this.camera.position.set(view.pos[0], view.pos[1], view.pos[2]);
          this.camera.lookAt(view.look[0], view.look[1], view.look[2]);
          this.camera.updateMatrixWorld(true);
          if (this.postProcess) {
            this.postProcess.render(false);
          } else {
            this.webglRenderer.render(this.scene, this.camera);
          }
          this.advancePreload(78 + Math.floor(20 * (index + 1) / warmupViews.length));
          await nextFrame();
        }
        if (canWarmUp()) {
          this.pushPerfLog('INFO', 'WARMUP', 'Pre-render & kompilasi shader seluruh zona selesai saat loading screen');
        }
      } finally {
        if (!this.disposed) {
          this.remoteAvatars?.hideFuelAttendants();
          this.camera.position.copy(savedCamPos);
          this.camera.quaternion.copy(savedCamQuat);
          this.camera.updateMatrixWorld(true);
          if (this.sceneEnvs) {
            this.scene.environment = prevEnvMap ?? this.sceneEnvs.indoorEnvMap;
          }
          this.postProcess?.setMode(useLabStore.getState().activeLocation === 'BETUAH' ? 'BETUAH' : 'LAB');
          if (this.courtyardHandle) {
            this.courtyardHandle.setForceAllVisibleForWarmup(false, this.playerPos);
            this.courtyardHandle.group.visible = prevCourtyardVis;
          }
          this.applyLocationVisibility(useLabStore.getState().activeLocation);
          this.shadowDirty = true;
        }
      }
    }
  }

  public setVirtualMove(strafe: number, forward: number, sprint = false): void {
    this.virtualStrafe = Number.isFinite(strafe) ? THREE.MathUtils.clamp(strafe, -1, 1) : 0;
    this.virtualForward = Number.isFinite(forward) ? THREE.MathUtils.clamp(forward, -1, 1) : 0;
    this.virtualSprint = Boolean(sprint);
  }

  private clearVirtualMove(): void {
    this.virtualStrafe = 0;
    this.virtualForward = 0;
    this.virtualSprint = false;
  }

  public triggerCenterInteract(): boolean {
    const lab = useLabStore.getState();
    if (
      lab.interactionMode !== 'ROAMING' ||
      lab.playerWasted ||
      lab.locatorOpen ||
      lab.hardwareModalOpen ||
      lab.projectorModalOpen ||
      lab.acModalOpen ||
      lab.serverCiscoModalOpen ||
      lab.utpOpen ||
      lab.betuahDjModalOpen ||
      lab.betuahCashierModalOpen ||
      lab.betuahFridgeModalOpen ||
      lab.betuahOrderSlipModalOpen ||
      lab.betuahTvModalOpen ||
      lab.lecturerModal !== null ||
      !lab.hoveredTarget
    ) {
      return false;
    }
    this.triggerHardwarePartAction(lab.hoveredTarget.pcId, lab.hoveredTarget.part);
    return true;
  }

  public eatHeldBetuahFood(): boolean {
    const lab = useLabStore.getState();
    if (!lab.heldBetuahFood) return false;
    const spec = getBetuahMenuItem(lab.heldBetuahFood);
    soundEngine.playEatSip(Boolean(spec?.isDrink));
    this.foodEatAnimUntilMs = performance.now() + 420;
    lab.consumeBetuahFoodBite();
    return true;
  }

  public tossHeldBetuahFood(): boolean {
    const lab = useLabStore.getState();
    if (!lab.heldBetuahFood) return false;
    const item = lab.heldBetuahFood;
    soundEngine.playFoodToss();
    lab.clearHeldBetuahFood();

    const nearBetuah =
      Boolean(this.betuahHandle?.group.visible) &&
      (lab.activeLocation === 'BETUAH' || this.playerPos.z < BETUAH_WORLD_ANCHOR.z + 29);
    if (!nearBetuah || !this.betuahPlacedFoodGroup) {
      return true;
    }

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const worldStart = this.camera.position.clone().addScaledVector(forward, 0.45);
    worldStart.y -= 0.14;
    const localStart = worldToBetuah(worldStart.x, worldStart.y, worldStart.z);
    const startPos = new THREE.Vector3(localStart.x, localStart.y, localStart.z);
    const worldVel = forward.clone().multiplyScalar(4.8);
    worldVel.y = Math.max(1.3, worldVel.y + 2.0);
    const vel = new THREE.Vector3(-worldVel.z, worldVel.y, worldVel.x);
    const floorY = lab.betuahFloor === 2 ? 3.55 : 0.0;
    const mesh = createBetuahFoodMesh(item);
    mesh.position.copy(startPos);
    mesh.rotation.y = this.yaw - BETUAH_WORLD_ROT_Y;
    this.betuahPlacedFoodGroup.add(mesh);

    this.thrownFoods.push({
      id: `toss-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      item,
      mesh,
      pos: startPos,
      vel,
      floorY,
      rotVel: 5.5,
    });
    return true;
  }

  public placeOrDropHeldBetuahFood(): boolean {
    const lab = useLabStore.getState();
    if (!lab.heldBetuahFood) return false;
    soundEngine.playCabinetDoor(false);

    const nearBetuah =
      lab.activeLocation === 'BETUAH' ||
      (Boolean(this.betuahHandle?.group.visible) && this.playerPos.z < BETUAH_WORLD_ANCHOR.z + 29);
    if (nearBetuah) {
      if (this.hoveredBetuahTablePoint) {
        lab.placeHeldBetuahFood({
          x: this.hoveredBetuahTablePoint.x,
          y: this.hoveredBetuahTablePoint.y,
          z: this.hoveredBetuahTablePoint.z,
          yaw: this.yaw - BETUAH_WORLD_ROT_Y,
        });
        return true;
      }
      // Place gently on surface/floor directly in front of player (or nearby table height if seated)
      const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const floorY = lab.betuahFloor === 2 ? 3.55 : 0.0;
      const dropY = lab.interactionMode === 'BETUAH_SEAT' ? floorY + 0.768 : floorY;
      const dist = lab.interactionMode === 'BETUAH_SEAT' ? 0.52 : 0.65;
      const localDrop = worldToBetuah(
        this.camera.position.x + forward.x * dist,
        BETUAH_WORLD_ANCHOR.y + dropY,
        this.camera.position.z + forward.z * dist
      );
      lab.placeHeldBetuahFood({
        x: localDrop.x,
        y: dropY,
        z: localDrop.z,
        yaw: this.yaw - BETUAH_WORLD_ROT_Y,
      });
      return true;
    }

    lab.clearHeldBetuahFood();
    return true;
  }

  public setFocusBottomReservePx(px: number): void {
    const next = Math.max(FOCUS_BAR_HEIGHT_PX, Math.round(Number.isFinite(px) ? px : FOCUS_BAR_HEIGHT_PX));
    if (next === this.focusBottomReservePx) return;
    this.focusBottomReservePx = next;
    if (this.isFlatFocusActive) {
      this.layoutFlatFocusDom();
    }
  }

  private getResponsiveRoamingFov(): number {
    return computeResponsiveFov(ROAMING_FOV, this.camera.aspect, 64);
  }

  private onWindowBlur = () => {
    this.keys.clear();
    this.clearVirtualMove();
    this.dragLookActive = false;
    this.dragLookPointerId = null;
    this.whiteboardPointerId = null;
    this.finishWhiteboardStroke();
  };

  public requestPointerLock(): void {
    if (isCoarsePointerDevice()) return;
    const el = this.webglRenderer?.domElement ?? this.container;
    if (document.pointerLockElement === el) return;
    try {
      const maybePromise = el.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {});
      }
    } catch {
      // ignore pointer lock restrictions
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
  }

  public clearMovementKeys(): void {
    this.keys.clear();
    this.clearVirtualMove();
  }

  public showAvatarChatBubble(playerId: string, text: string): void {
    this.remoteAvatars?.showChatBubble(playerId, text);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('lab-ac-remote-pulse', this.onAcRemotePulse);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.container.addEventListener('pointerdown', this.onContainerPointerDown);
    this.container.addEventListener('pointermove', this.onContainerPointerMove);
    this.container.addEventListener('contextmenu', this.onContainerContextMenu);
    window.addEventListener('pointerup', this.onContainerPointerUp);
    window.addEventListener('pointercancel', this.onContainerPointerUp);
    this.container.addEventListener('scroll', this.resetScrollLock, true);

    let resumePointerLock = false;
    this.unsubFuelStore = useFuelStore.subscribe(({ service }, prev) => {
      if (service?.phase !== prev.service?.phase) {
        if (service?.phase === 'fill' || service?.phase === 'pay') soundEngine.playLightSwitchClick(service.phase === 'fill');
        if (service?.phase === 'done') soundEngine.playCashierOrder();
      }
      if (!!service === !!prev.service) return;
      this.clearMovementKeys();
      this.dragLookActive = false;
      this.dragLookPointerId = null;
      if (service) {
        resumePointerLock = Boolean(document.pointerLockElement);
        this.exitPointerLock();
        soundEngine.updateBikeEngine(false, 0, false);
        soundEngine.updateCarEngine(false, 0, false);
      } else {
        // Keep the attendant in place as the fueling shot returns to standby.
        const lab = useLabStore.getState();
        if (resumePointerLock && lab.interactionMode === 'ROAMING' && !lab.playerWasted) this.requestPointerLock();
        resumePointerLock = false;
      }
    });

    this.unsubLabStore = useLabStore.subscribe((labState) => {
      const prevMode = this.prevMode;
      const prevFocusedId = this.prevFocusedId;
      const prevFocusMode = this.prevFocusMode;
      const prevCeilingLightsOn = this.prevCeilingLightsOn;
      const prevHeldAcRemote = this.prevHeldAcRemote;
      const prevActiveEmote = this.prevActiveEmote;
      this.prevMode = labState.interactionMode;
      this.prevFocusedId = labState.focusedWorkstationId;
      this.prevFocusMode = labState.isFocusMode;
      this.prevCeilingLightsOn = labState.ceilingLightsOn;
      this.prevHeldAcRemote = labState.heldAcRemote;
      this.prevActiveEmote = labState.activeEmote;

      if (labState.activeEmote !== prevActiveEmote) {
        const isBetuahSeated = labState.interactionMode === 'BETUAH_SEAT';
        multiplayerService.forceBroadcastPlayerState({
          position:
            isBetuahSeated && labState.betuahSeatPose
              ? {
                  x: labState.betuahSeatPose.x,
                  y: labState.betuahSeatPose.y,
                  z: labState.betuahSeatPose.z,
                }
              : { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
          rotation: {
            yaw: isBetuahSeated ? (labState.betuahSeatPose?.yaw ?? this.yaw) : this.yaw,
            pitch: this.pitch,
          },
          animation_state:
            isBetuahSeated ||
            labState.interactionMode === 'WORKSTATION' ||
            labState.interactionMode === 'LECTURER_SEAT'
              ? 'seated'
              : 'idle',
          seated_pc_id:
            labState.interactionMode === 'WORKSTATION' ? labState.focusedWorkstationId : null,
          emote: labState.activeEmote,
        });
      }

      if (labState.heldAcRemote && !prevHeldAcRemote) {
        this.acRemoteEquipStartMs = performance.now();
      }

      const prevGraphicsQuality = this.prevGraphicsQuality;
      this.prevGraphicsQuality = labState.graphicsQuality;
      const prevRenderDistance = this.prevRenderDistance;
      this.prevRenderDistance = labState.renderDistance;

      if (labState.renderDistance !== prevRenderDistance) {
        this.applyRenderDistance(labState.renderDistance, labState.betuahInClub);
      }

      if (labState.graphicsQuality !== prevGraphicsQuality) {
        this.roomHandle?.applyQuality(labState.graphicsQuality);
        this.courtyardHandle?.applyQuality(labState.graphicsQuality);
        this.postProcess?.applyQuality(labState.graphicsQuality);
        this.applyRenderDistance(labState.renderDistance, labState.betuahInClub);
        if (this.webglRenderer) {
          const wantShadowMap = labState.graphicsQuality !== 'LOW';
          if (this.webglRenderer.shadowMap.enabled !== wantShadowMap) {
            this.webglRenderer.shadowMap.enabled = wantShadowMap;
            this.webglRenderer.shadowMap.needsUpdate = wantShadowMap;
          }
          const dpr = window.devicePixelRatio || 1;
          const maxMobilePr = isCoarsePointerDevice()
            ? labState.graphicsQuality === 'ULTRA'
              ? 1.75
              : 1.5
            : 2;
          const targetPr =
            labState.graphicsQuality === 'LOW'
              ? 1
              : labState.graphicsQuality === 'MEDIUM'
                ? Math.min(dpr, 1.5)
                : Math.min(dpr, maxMobilePr);
          if (Math.abs(this.webglRenderer.getPixelRatio() - targetPr) > 0.01) {
            this.webglRenderer.setPixelRatio(targetPr);
            const cw = this.container.clientWidth || 1280;
            const ch = this.container.clientHeight || 720;
            this.postProcess?.setSize(cw, ch, targetPr);
          }
        }
      }
      if (labState.interactionMode === 'PAUSED' && prevMode !== 'PAUSED') {
        this.keys.clear();
        this.clearVirtualMove();
        this.dragLookActive = false;
        this.dragLookPointerId = null;
      }
      if (labState.interactionMode === 'START' && prevMode !== 'START') {
        this.playerPos.set(
          this.localSpawnPose.x,
          this.localSpawnPose.y,
          this.localSpawnPose.z
        );
        this.yaw = this.localSpawnPose.yaw;
        this.pitch = this.localSpawnPose.pitch;
        this.localAvatarYaw = this.localSpawnPose.yaw;
        this.verticalVelocity = 0;
        this.jumpOffsetY = 0;
        this.isAirborne = false;
        this.airVelX = 0;
        this.airVelZ = 0;
        this.jumpPrepRemainingSec = 0;
        this.jumpBufferRemainingSec = 0;
        this.jumpLandingTimer = 0;
        this.jumpLandingStrength = 0;
        this.resetRagdollState();
        this.tppCamera.snap(
          this.playerPos,
          this.yaw,
          this.pitch,
          labState.cameraMode,
          labState.tppDistance
        );
      } else if (labState.interactionMode === 'ROAMING' && prevMode === 'START') {
        this.tppCamera.snap(
          this.playerPos,
          this.yaw,
          this.pitch,
          labState.cameraMode,
          labState.tppDistance
        );
      } else if (labState.interactionMode === 'ROAMING' && prevMode === 'TRANSITIONING') {
        // Ease smoothly out from focused eye pose back into TPP (or stay locked in FPS)
        this.tppCamera.snap(this.playerPos, this.yaw, this.pitch, 'FPS', 0);
      }
      if (labState.ceilingLightsOn !== prevCeilingLightsOn) {
        this.applyCeilingLights(labState.ceilingLightsOn);
      }

      if (labState.teleportRequest && labState.teleportRequest.seq !== this.lastTeleportSeq) {
        this.lastTeleportSeq = labState.teleportRequest.seq;
        this.teleportNearWorkstation(labState.teleportRequest.pcId);
      }

      if (labState.locationChangeSeq !== this.lastLocationChangeSeq) {
        this.lastLocationChangeSeq = labState.locationChangeSeq;
        this.syncPlayerToLocation(labState.activeLocation);
      }

      if (labState.dismountMotorcycleSeq !== this.lastDismountBikeSeq) {
        this.lastDismountBikeSeq = labState.dismountMotorcycleSeq;
        if (!useFuelStore.getState().service) {
          if (this.activeBike) this.dismountMotorcycle();
          else if (this.activeCar) this.dismountCar();
        }
      }

      if (labState.repairCarSeq !== this.lastRepairCarSeq) {
        this.lastRepairCarSeq = labState.repairCarSeq;
        if (this.activeCar && !useFuelStore.getState().service) {
          this.repairActiveCar();
        }
      }

      if (labState.playerRespawnSeq !== this.lastPlayerRespawnSeq) {
        this.lastPlayerRespawnSeq = labState.playerRespawnSeq;
        this.respawnPlayerToInitialSpawn();
      }

      if ((labState.interactionMode !== 'ROAMING' || labState.playerWasted) && useFuelStore.getState().service) {
        this.fuel.update(0, false);
      }
      if (labState.interactionMode === 'START' && (this.activeBike || this.activeCar)) {
        if (this.activeBike) this.dismountMotorcycle({ immediate: true });
        if (this.activeCar) this.dismountCar();
      } else if (labState.interactionMode !== 'ROAMING' && (this.activeBike || this.activeCar)) {
        soundEngine.updateBikeEngine(false, 0, false);
        soundEngine.updateCarEngine(false, 0, false);
      }

      if (labState.interactionMode === 'TRANSITIONING' && prevMode !== 'TRANSITIONING') {
        if (
          labState.focusedWorkstationId &&
          (prevMode !== 'WORKSTATION' || labState.focusedWorkstationId !== prevFocusedId)
        ) {
          this.beginTransitionToWorkstation(labState.focusedWorkstationId);
        } else if (labState.focusedWorkstationId && prevMode === 'WORKSTATION') {
          this.beginTransitionToRoaming(labState.focusedWorkstationId);
        } else if (labState.whiteboardFocused && prevMode !== 'WHITEBOARD') {
          this.beginTransitionToWhiteboard();
        } else if (!labState.whiteboardFocused && prevMode === 'WHITEBOARD') {
          this.beginTransitionFromWhiteboard();
        } else if (labState.lecturerSeated && prevMode !== 'LECTURER_SEAT') {
          this.beginTransitionToLecturerSeat();
        } else if (!labState.lecturerSeated && prevMode === 'LECTURER_SEAT') {
          this.beginTransitionFromLecturerSeat();
        } else if (labState.betuahSeatPose && prevMode !== 'BETUAH_SEAT') {
          this.beginTransitionToBetuahSeat(labState.betuahSeatPose);
        } else if (!labState.betuahSeatPose && prevMode === 'BETUAH_SEAT') {
          this.beginTransitionFromBetuahSeat();
        } else if (labState.kostBedPose && prevMode !== 'KOST_SLEEP') {
          this.beginTransitionToKostSleep(labState.kostBedPose);
        } else if (!labState.kostBedPose && prevMode === 'KOST_SLEEP') {
          this.beginTransitionFromKostSleep();
        }
      }

      if (labState.interactionMode === 'WORKSTATION' && labState.focusedWorkstationId) {
        if (labState.isFocusMode && !prevFocusMode) {
          this.enterFocusDomMode(labState.focusedWorkstationId);
        } else if (!labState.isFocusMode && prevFocusMode) {
          this.exitFocusDomMode(labState.focusedWorkstationId);
        }
      }
    });
  }

  private resetScrollLock = () => {
    this.container.scrollTop = 0;
    this.container.scrollLeft = 0;
    if (this.cssRenderer) {
      this.cssRenderer.domElement.scrollTop = 0;
      this.cssRenderer.domElement.scrollLeft = 0;
    }
    this.screenMountEl.scrollTop = 0;
    this.screenMountEl.scrollLeft = 0;
  };

  private applyCeilingLights(on: boolean): void {
    const effectiveOn = useLabStore.getState().mainPowerOn && on;
    this.roomHandle?.setCeilingLightsOn(effectiveOn);
    if (useLabStore.getState().activeLocation === 'BETUAH') {
      return;
    }
    const bgHex = 0x8cc8f8;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(bgHex);
    }
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setHex(0x9ad0fa);
    }
    this.webglRenderer?.setClearColor(bgHex, 1);
  }

  private prefersReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  private computeFocusMonitorRect(): {
    vpW: number;
    vpH: number;
    scale: number;
    fitW: number;
    fitH: number;
    left: number;
    top: number;
  } {
    const vpW = this.container.clientWidth || window.innerWidth || 1280;
    const vpH = this.container.clientHeight || window.innerHeight || 720;
    const availH = Math.max(120, vpH - this.focusBottomReservePx);
    // Preserve 16:9 (1280x720) monitor proportions with uniform scale without stretching
    const scale = Math.min(vpW / 1280, availH / 720);
    const fitW = 1280 * scale;
    const fitH = 720 * scale;
    const left = (vpW - fitW) / 2;
    const top = Math.max(0, (availH - fitH) / 2);
    return { vpW, vpH, scale, fitW, fitH, left, top };
  }

  private computeOperatorPose(pcId: WorkstationId): {
    pos: THREE.Vector3;
    quat: THREE.Quaternion;
    fov: number;
  } {
    const slot = getWorkstationSlot(pcId);
    const pos = new THREE.Vector3(slot.operatorCamPos.x, slot.operatorCamPos.y, slot.operatorCamPos.z);
    const lookMatrix = new THREE.Matrix4().lookAt(
      pos,
      new THREE.Vector3(slot.operatorLookAt.x, slot.operatorLookAt.y, slot.operatorLookAt.z),
      new THREE.Vector3(0, 1, 0)
    );
    const quat = new THREE.Quaternion().setFromRotationMatrix(lookMatrix);
    return { pos, quat, fov: computeResponsiveFov(OPERATOR_FOV, this.camera.aspect, 56) };
  }

  private computeFocusZoomPose(pcId: WorkstationId): {
    pos: THREE.Vector3;
    quat: THREE.Quaternion;
    fov: number;
  } {
    const rig = this.workstations?.rigs.get(pcId);
    if (!rig) {
      return this.computeOperatorPose(pcId);
    }

    rig.screenFocusAnchor.updateWorldMatrix(true, false);
    const screenPos = new THREE.Vector3();
    const screenQuat = new THREE.Quaternion();
    rig.screenFocusAnchor.getWorldPosition(screenPos);
    rig.screenFocusAnchor.getWorldQuaternion(screenQuat);

    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(screenQuat);
    const screenUp = new THREE.Vector3(0, 1, 0).applyQuaternion(screenQuat);

    const { vpH, fitH } = this.computeFocusMonitorRect();
    const halfTan = Math.tan(THREE.MathUtils.degToRad(FOCUS_ZOOM_FOV / 2));

    // Exact camera distance where the 0.512m x 0.288m (16:9) 3D monitor projects to (left, top, fitW, fitH) with 0px delta
    const dZoom = (vpH * MONITOR_SCREEN_HEIGHT) / (2 * halfTan * Math.max(1, fitH));

    // Shift camera slightly down along -screenUp so the 3D monitor lands centered above the bottom Focus dock
    const visibleHeightAtZoom = 2 * dZoom * halfTan;
    const verticalOffsetMeters =
      ((this.focusBottomReservePx * 0.5) / Math.max(1, vpH)) * visibleHeightAtZoom;

    const pos = screenPos
      .clone()
      .addScaledVector(normal, dZoom)
      .addScaledVector(screenUp, -verticalOffsetMeters);

    return { pos, quat: screenQuat.clone(), fov: FOCUS_ZOOM_FOV };
  }

  private layoutFlatFocusDom(): void {
    const { vpW, vpH, scale, left, top } = this.computeFocusMonitorRect();
    if (this.cssRenderer) {
      this.cssRenderer.setSize(vpW, vpH);
      const viewEl = this.cssRenderer.domElement.firstElementChild as HTMLElement | null;
      const camEl = viewEl?.firstElementChild as HTMLElement | null;
      if (viewEl) {
        viewEl.style.transform = 'none';
        viewEl.style.width = '100%';
        viewEl.style.height = '100%';
      }
      if (camEl) {
        camEl.style.transform = 'none';
        camEl.style.width = '100%';
        camEl.style.height = '100%';
      }
    }
    this.screenMountEl.style.position = 'fixed';
    this.screenMountEl.style.top = '0px';
    this.screenMountEl.style.left = '0px';
    this.screenMountEl.style.width = '1280px';
    this.screenMountEl.style.height = '720px';
    this.screenMountEl.style.transformOrigin = '0 0';
    this.screenMountEl.style.transform = `translate3d(${left.toFixed(2)}px, ${top.toFixed(2)}px, 0) scale(${scale.toFixed(5)})`;
    this.screenMountEl.style.zIndex = '20';
  }

  private applyFlatFocusDom(): void {
    this.isFlatFocusActive = true;

    if (this.cssRenderer) {
      this.cssRenderer.domElement.style.display = 'block';
      const viewEl = this.cssRenderer.domElement.firstElementChild as HTMLElement | null;
      const camEl = viewEl?.firstElementChild as HTMLElement | null;
      if (viewEl) {
        viewEl.style.transform = 'none';
        viewEl.style.width = '100%';
        viewEl.style.height = '100%';
      }
      if (camEl) {
        camEl.style.transform = 'none';
        camEl.style.width = '100%';
        camEl.style.height = '100%';
      }
    }

    this.layoutFlatFocusDom();

    if (this.webglRenderer) {
      this.webglRenderer.domElement.style.opacity = '0';
      this.webglRenderer.domElement.style.visibility = 'hidden';
      this.webglRenderer.domElement.style.pointerEvents = 'none';
    }

    this.resetScrollLock();
  }

  private restoreCss3dDom(pcId: WorkstationId, initialWebglOpacity = 1): void {
    this.isFlatFocusActive = false;

    if (this.webglRenderer) {
      this.webglRenderer.domElement.style.visibility = 'visible';
      this.webglRenderer.domElement.style.opacity = String(initialWebglOpacity);
    }
    this.screenMountEl.style.position = 'absolute';
    this.screenMountEl.style.top = '';
    this.screenMountEl.style.left = '';
    this.screenMountEl.style.width = '1280px';
    this.screenMountEl.style.height = '720px';
    this.screenMountEl.style.transformOrigin = '';
    this.screenMountEl.style.zIndex = '';

    this.onResize();
    if (this.cssRenderer) {
      const viewEl = this.cssRenderer.domElement.firstElementChild as HTMLElement | null;
      const camEl = viewEl?.firstElementChild as HTMLElement | null;
      if (viewEl) viewEl.style.transformStyle = 'preserve-3d';
      if (camEl) camEl.style.transformStyle = 'preserve-3d';
    }
    if (this.cssRenderer && this.cssObject) {
      this.camera.position.x += 0.0002;
      this.cssObject.position.x += 0.0002;
      this.cssRenderer.render(this.monitorCssScene, this.camera);
      this.camera.position.x -= 0.0002;
      this.cssObject.position.x -= 0.0002;
      this.showCss3dScreen(pcId);
      this.cssRenderer.render(this.monitorCssScene, this.camera);
    }
    this.resetScrollLock();
  }

  private enterFocusDomMode(pcId: WorkstationId): void {
    const targetPose = this.computeFocusZoomPose(pcId);

    if (!this.webglRenderer || this.prefersReducedMotion()) {
      this.focusTransition = null;
      this.camera.position.copy(targetPose.pos);
      this.camera.quaternion.copy(targetPose.quat);
      this.camera.fov = targetPose.fov;
      this.camera.updateProjectionMatrix();
      this.applyFlatFocusDom();
      return;
    }

    if (this.isFlatFocusActive) {
      this.restoreCss3dDom(pcId, 1);
    } else {
      this.webglRenderer.domElement.style.visibility = 'visible';
    }

    this.showCss3dScreen(pcId);
    const totalDist = Math.max(
      0.001,
      this.computeOperatorPose(pcId).pos.distanceTo(targetPose.pos)
    );
    const remainingRatio = THREE.MathUtils.clamp(
      this.camera.position.distanceTo(targetPose.pos) / totalDist,
      0.35,
      1
    );

    this.focusTransition = {
      direction: 'ENTER',
      pcId,
      startTime: performance.now(),
      durationMs: Math.round(360 * remainingRatio),
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      fromFov: this.camera.fov,
      toPos: targetPose.pos,
      toQuat: targetPose.quat,
      toFov: targetPose.fov,
    };
  }

  private exitFocusDomMode(pcId: WorkstationId): void {
    // Flush latest 3D monitor texture (e.g. open Windows apps / Setup selection) before pull-back begins
    this.syncWorkstations(performance.now());
    const operatorPose = this.computeOperatorPose(pcId);

    if (!this.webglRenderer || this.prefersReducedMotion()) {
      this.focusTransition = null;
      this.camera.position.copy(operatorPose.pos);
      this.camera.quaternion.copy(operatorPose.quat);
      this.camera.fov = operatorPose.fov;
      this.camera.updateProjectionMatrix();
      this.restoreCss3dDom(pcId, 1);
      return;
    }

    const focusPose = this.computeFocusZoomPose(pcId);
    if (this.isFlatFocusActive) {
      // Snap camera to the exact 16:9 focus zoom pose before revealing 3D scene so pull-back starts with 0px shift
      this.camera.position.copy(focusPose.pos);
      this.camera.quaternion.copy(focusPose.quat);
      this.camera.fov = focusPose.fov;
      this.camera.updateProjectionMatrix();
      this.restoreCss3dDom(pcId, 0);
      this.remoteAvatars?.update(0, this.camera.position, pcId);
      this.webglRenderer.render(this.scene, this.camera);
    }

    const totalDist = Math.max(0.001, operatorPose.pos.distanceTo(focusPose.pos));
    const remainingRatio = THREE.MathUtils.clamp(
      this.camera.position.distanceTo(operatorPose.pos) / totalDist,
      0.35,
      1
    );

    this.focusTransition = {
      direction: 'EXIT',
      pcId,
      startTime: performance.now(),
      durationMs: Math.round(380 * remainingRatio),
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      fromFov: this.camera.fov,
      toPos: operatorPose.pos,
      toQuat: operatorPose.quat,
      toFov: operatorPose.fov,
    };
  }

  private updateFocusTransition(nowMs: number): void {
    if (!this.focusTransition) return;

    const rawT = Math.min(
      1,
      (nowMs - this.focusTransition.startTime) / Math.max(1, this.focusTransition.durationMs)
    );
    // Responsive cubic ease-out for silky dolly-in and pull-back
    const eased = 1 - Math.pow(1 - rawT, 3);

    this.camera.position.lerpVectors(
      this.focusTransition.fromPos,
      this.focusTransition.toPos,
      eased
    );
    this.camera.quaternion.slerpQuaternions(
      this.focusTransition.fromQuat,
      this.focusTransition.toQuat,
      eased
    );
    const nextFov =
      this.focusTransition.fromFov +
      (this.focusTransition.toFov - this.focusTransition.fromFov) * eased;
    if (Math.abs(this.camera.fov - nextFov) > 0.01) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    // Smoothly fade surrounding 3D room/bezel into matte focus backdrop (and back on exit)
    if (this.webglRenderer) {
      if (this.focusTransition.direction === 'ENTER') {
        const fadeT = Math.max(0, (rawT - 0.35) / 0.65);
        this.webglRenderer.domElement.style.opacity = String(1 - fadeT * fadeT);
      } else {
        const fadeT = Math.min(1, rawT / 0.6);
        this.webglRenderer.domElement.style.opacity = String(fadeT);
      }
    }

    this.showCss3dScreen(this.focusTransition.pcId);

    if (rawT >= 1) {
      const done = this.focusTransition;
      this.focusTransition = null;
      this.camera.position.copy(done.toPos);
      this.camera.quaternion.copy(done.toQuat);
      this.camera.fov = done.toFov;
      this.camera.updateProjectionMatrix();

      if (done.direction === 'ENTER') {
        this.applyFlatFocusDom();
      } else if (this.webglRenderer) {
        this.webglRenderer.domElement.style.opacity = '1';
      }
    }
  }

  private teleportNearWorkstation(pcId: WorkstationId): void {
    if (this.activeBike) {
      this.dismountMotorcycle({ immediate: true });
    }
    if (this.activeCar) {
      this.dismountCar();
    }
    const slot = getWorkstationSlot(pcId);
    this.playerPos.set(slot.approachPos.x, slot.approachPos.y, slot.approachPos.z);
    this.yaw = 0;
    this.pitch = -0.22;
    this.localAvatarYaw = this.yaw;
    this.verticalVelocity = 0;
    this.jumpOffsetY = 0;
    this.isAirborne = false;
    this.resetRagdollState();
    const lab = useLabStore.getState();
    this.tppCamera.snap(this.playerPos, this.yaw, this.pitch, lab.cameraMode, lab.tppDistance);
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.savedRoomPose.pos.copy(this.playerPos);
    this.savedRoomPose.yaw = this.yaw;
    this.savedRoomPose.pitch = this.pitch;
  }

  private roundWhiteboardUv(v: number): number {
    return Math.round(Math.max(0, Math.min(1, v)) * 10000) / 10000;
  }

  private flushRealtimeWhiteboardBatch(force = false): void {
    const len = this.realtimeStrokePoints.length;
    if (len < 2) return;
    if (len === 2 && !force) return;
    const now = performance.now();
    if (!force && now - this.lastRealtimeStrokeFlushMs < 33) return;

    const points =
      len === 2
        ? [
            this.realtimeStrokePoints[0],
            this.realtimeStrokePoints[1],
            this.realtimeStrokePoints[0],
            this.realtimeStrokePoints[1],
          ]
        : this.realtimeStrokePoints.slice();

    multiplayerService.broadcastWhiteboard(
      {
        action: 'stroke',
        stroke: {
          u0: points[0],
          v0: points[1],
          u1: points[points.length - 2],
          v1: points[points.length - 1],
          tool: this.whiteboardDrawTool,
          color: this.whiteboardDrawColor,
          sizePx: this.whiteboardDrawSizePx,
          points,
        },
      },
      false,
      true
    );

    this.lastRealtimeStrokeFlushMs = now;
    this.realtimeStrokePoints = force
      ? []
      : [points[points.length - 2], points[points.length - 1]];
  }

  private flushPersistedWhiteboardStroke(keepTailAnchor = false): void {
    const len = this.activeStrokePoints.length;
    if (len < 2) return;

    const points =
      len === 2
        ? [
            this.activeStrokePoints[0],
            this.activeStrokePoints[1],
            this.activeStrokePoints[0],
            this.activeStrokePoints[1],
          ]
        : this.activeStrokePoints.slice();

    multiplayerService.broadcastWhiteboard(
      {
        action: 'stroke',
        stroke: {
          u0: points[0],
          v0: points[1],
          u1: points[points.length - 2],
          v1: points[points.length - 1],
          tool: this.whiteboardDrawTool,
          color: this.whiteboardDrawColor,
          sizePx: this.whiteboardDrawSizePx,
          points,
        },
      },
      true,
      false
    );

    this.activeStrokePoints = keepTailAnchor
      ? [points[points.length - 2], points[points.length - 1]]
      : [];
  }

  private finishWhiteboardStroke(): void {
    if (!this.isDrawingWhiteboard) return;
    this.isDrawingWhiteboard = false;
    this.lastWhiteboardUv = null;
    this.flushRealtimeWhiteboardBatch(true);
    this.realtimeStrokePoints = [];
    this.flushPersistedWhiteboardStroke(false);
    this.roomHandle?.whiteboard.flushTexture();
  }

  public clearWhiteboard(broadcast = true): void {
    this.isDrawingWhiteboard = false;
    this.lastWhiteboardUv = null;
    this.activeStrokePoints = [];
    this.realtimeStrokePoints = [];
    this.roomHandle?.whiteboard.clearAll();
    if (broadcast) {
      multiplayerService.broadcastWhiteboard({ action: 'clear' });
    }
  }

  public resetWhiteboardNotes(broadcast = true): void {
    this.isDrawingWhiteboard = false;
    this.lastWhiteboardUv = null;
    this.activeStrokePoints = [];
    this.realtimeStrokePoints = [];
    this.roomHandle?.whiteboard.resetDefaultNotes();
    if (broadcast) {
      multiplayerService.broadcastWhiteboard({ action: 'reset' });
    }
  }

  public applyRemoteWhiteboardAction(payload: WhiteboardBroadcastPayload): void {
    const wb = this.roomHandle?.whiteboard;
    if (!wb) return;
    if (payload.action === 'clear') {
      wb.clearAll();
    } else if (payload.action === 'reset') {
      wb.resetDefaultNotes();
    } else if (payload.action === 'stroke' && payload.stroke) {
      const s = payload.stroke;
      if (s.points && s.points.length >= 4) {
        wb.drawPolyline(s.points, s.tool, s.color, s.sizePx, false);
      } else {
        wb.drawStroke(s.u0, s.v0, s.u1, s.v1, s.tool, s.color, s.sizePx, false);
      }
    }
  }

  public syncRemoteWhiteboard(state: SharedWhiteboardState): void {
    const wb = this.roomHandle?.whiteboard;
    if (!wb) return;
    const strokes = Array.isArray(state.strokes) ? state.strokes : [];
    const last = strokes[strokes.length - 1];
    const key = `${state.hasDefaultNotes ? 1 : 0}:${strokes.length}:${last ? `${last.u1}:${last.v1}:${last.points?.length ?? 0}` : ''}`;
    if (key === this.lastSyncedWbKey) return;
    this.lastSyncedWbKey = key;

    if (state.hasDefaultNotes) {
      wb.resetDefaultNotes(false);
    } else {
      wb.clearAll(false);
    }
    for (const s of strokes) {
      if (s.points && s.points.length >= 4) {
        wb.drawPolyline(s.points, s.tool, s.color, s.sizePx, false);
      } else {
        wb.drawStroke(s.u0, s.v0, s.u1, s.v1, s.tool, s.color, s.sizePx, false);
      }
    }
    wb.flushTexture();
  }

  private beginTransitionToWhiteboard(): void {
    this.keys.clear();
    this.clearVirtualMove();
    this.focusTransition = null;
    this.isFlatFocusActive = false;
    this.isDrawingWhiteboard = false;
    this.whiteboardPointerId = null;
    this.lastWhiteboardUv = null;
    this.whiteboardRectCache = null;
    this.activeStrokePoints = [];
    this.realtimeStrokePoints = [];
    if (this.webglRenderer) {
      this.webglRenderer.domElement.style.visibility = 'visible';
      this.webglRenderer.domElement.style.opacity = '1';
      this.webglRenderer.domElement.style.pointerEvents = 'auto';
    }
    this.hideCss3dScreen();
    this.exitPointerLock();

    this.savedRoomPose.pos.copy(this.playerPos);
    this.savedRoomPose.yaw = this.yaw;
    this.savedRoomPose.pitch = this.pitch;

    const wbFov = computeResponsiveFov(WHITEBOARD_FOV, this.camera.aspect, 64);
    const toPos = new THREE.Vector3(0, PROJECTOR_POS_Y, -ROOM_DEPTH / 2 + 2.65);
    const lookMatrix = new THREE.Matrix4().lookAt(
      toPos,
      new THREE.Vector3(0, PROJECTOR_POS_Y, -ROOM_DEPTH / 2 + 0.042),
      new THREE.Vector3(0, 1, 0)
    );
    const toQuat = new THREE.Quaternion().setFromRotationMatrix(lookMatrix);

    if (!this.webglRenderer) {
      this.camera.position.copy(toPos);
      this.camera.quaternion.copy(toQuat);
      this.camera.fov = wbFov;
      this.camera.updateProjectionMatrix();
      useLabStore.getState().finishTransitionToWhiteboard();
      return;
    }

    this.transition = {
      kind: 'TO_WHITEBOARD',
      pcId: null,
      startTime: performance.now(),
      durationMs: 380,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      fromFov: this.camera.fov,
      toPos,
      toQuat,
      toFov: wbFov,
    };
  }

  private beginTransitionFromWhiteboard(): void {
    this.keys.clear();
    this.clearVirtualMove();
    this.finishWhiteboardStroke();
    this.whiteboardPointerId = null;
    this.whiteboardRectCache = null;
    this.container.style.cursor = '';

    const toEuler = new THREE.Euler(this.savedRoomPose.pitch, this.savedRoomPose.yaw, 0, 'YXZ');
    const toQuat = new THREE.Quaternion().setFromEuler(toEuler);
    this.playerPos.copy(this.savedRoomPose.pos);
    multiplayerService.forceBroadcastPlayerState({
      position: {
        x: this.savedRoomPose.pos.x,
        y: this.savedRoomPose.pos.y,
        z: this.savedRoomPose.pos.z,
      },
      rotation: { yaw: this.savedRoomPose.yaw, pitch: this.savedRoomPose.pitch },
      animation_state: 'idle',
      seated_pc_id: null,
    });

    const roamingFov = this.getResponsiveRoamingFov();
    if (!this.webglRenderer) {
      this.camera.position.copy(this.savedRoomPose.pos);
      this.camera.quaternion.copy(toQuat);
      this.camera.fov = roamingFov;
      this.camera.updateProjectionMatrix();
      useLabStore.getState().finishTransitionToRoaming();
      return;
    }

    this.transition = {
      kind: 'FROM_WHITEBOARD',
      pcId: null,
      startTime: performance.now(),
      durationMs: 360,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      fromFov: this.camera.fov,
      toPos: this.savedRoomPose.pos.clone(),
      toQuat,
      toFov: roamingFov,
    };
  }

  private beginTransitionToLecturerSeat(): void {
    this.keys.clear();
    this.clearVirtualMove();
    this.focusTransition = null;
    this.isFlatFocusActive = false;
    this.dragLookActive = false;
    this.dragLookPointerId = null;
    if (this.webglRenderer) {
      this.webglRenderer.domElement.style.visibility = 'visible';
      this.webglRenderer.domElement.style.opacity = '1';
      this.webglRenderer.domElement.style.pointerEvents = 'auto';
    }
    this.hideCss3dScreen();
    this.exitPointerLock();

    this.savedRoomPose.pos.copy(this.playerPos);
    this.savedRoomPose.yaw = this.yaw;
    this.savedRoomPose.pitch = this.pitch;

    const toPos = new THREE.Vector3(
      LECTURER_SEAT_POSE.pos.x,
      LECTURER_SEAT_POSE.pos.y,
      LECTURER_SEAT_POSE.pos.z
    );
    const lookMatrix = new THREE.Matrix4().lookAt(
      toPos,
      new THREE.Vector3(
        LECTURER_SEAT_POSE.lookAt.x,
        LECTURER_SEAT_POSE.lookAt.y,
        LECTURER_SEAT_POSE.lookAt.z
      ),
      new THREE.Vector3(0, 1, 0)
    );
    const toQuat = new THREE.Quaternion().setFromRotationMatrix(lookMatrix);
    this.playerPos.copy(toPos);
    multiplayerService.forceBroadcastPlayerState({
      position: { x: 3.73, y: LECTURER_SEAT_POSE.pos.y, z: -6.82 },
      rotation: { yaw: Math.PI, pitch: -0.04 },
      animation_state: 'seated',
      seated_pc_id: null,
    });

    const lecturerFov = computeResponsiveFov(LECTURER_FOV, this.camera.aspect, 60);
    if (!this.webglRenderer) {
      this.camera.position.copy(toPos);
      this.camera.quaternion.copy(toQuat);
      this.camera.fov = lecturerFov;
      this.camera.updateProjectionMatrix();
      useLabStore.getState().finishTransitionToLecturerSeat();
      return;
    }

    this.transition = {
      kind: 'TO_LECTURER',
      pcId: null,
      startTime: performance.now(),
      durationMs: 400,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      fromFov: this.camera.fov,
      toPos,
      toQuat,
      toFov: lecturerFov,
    };
  }

  private beginTransitionFromLecturerSeat(): void {
    this.keys.clear();
    this.clearVirtualMove();
    this.container.style.cursor = '';

    const toEuler = new THREE.Euler(this.savedRoomPose.pitch, this.savedRoomPose.yaw, 0, 'YXZ');
    const toQuat = new THREE.Quaternion().setFromEuler(toEuler);
    this.playerPos.copy(this.savedRoomPose.pos);
    multiplayerService.forceBroadcastPlayerState({
      position: {
        x: this.savedRoomPose.pos.x,
        y: this.savedRoomPose.pos.y,
        z: this.savedRoomPose.pos.z,
      },
      rotation: { yaw: this.savedRoomPose.yaw, pitch: this.savedRoomPose.pitch },
      animation_state: 'idle',
      seated_pc_id: null,
    });

    const roamingFov = this.getResponsiveRoamingFov();
    if (!this.webglRenderer) {
      this.camera.position.copy(this.savedRoomPose.pos);
      this.camera.quaternion.copy(toQuat);
      this.camera.fov = roamingFov;
      this.camera.updateProjectionMatrix();
      useLabStore.getState().finishTransitionToRoaming();
      return;
    }

    this.transition = {
      kind: 'FROM_LECTURER',
      pcId: null,
      startTime: performance.now(),
      durationMs: 360,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      fromFov: this.camera.fov,
      toPos: this.savedRoomPose.pos.clone(),
      toQuat,
      toFov: roamingFov,
    };
  }

  private beginTransitionToBetuahSeat(pose: BetuahSeatPose): void {
    this.keys.clear();
    this.clearVirtualMove();
    this.focusTransition = null;
    this.isFlatFocusActive = false;
    this.dragLookActive = false;
    this.dragLookPointerId = null;
    this.hoveredBetuahSeatPose = null;

    // Preserve valid standing floor pose so standing back up never clips into table colliders
    this.savedRoomPose.pos.copy(this.playerPos);
    this.savedRoomPose.yaw = this.yaw;
    this.savedRoomPose.pitch = this.pitch;

    const toPos = new THREE.Vector3(pose.x, pose.y, pose.z);
    const targetYaw = pose.yaw;
    const targetPitch = -0.08;
    const toQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(targetPitch, targetYaw, 0, 'YXZ')
    );

    this.yaw = targetYaw;
    this.pitch = targetPitch;
    this.playerPos.copy(toPos);
    multiplayerService.forceBroadcastPlayerState({
      position: { x: pose.x, y: pose.y, z: pose.z },
      rotation: { yaw: pose.yaw, pitch: targetPitch },
      animation_state: 'seated',
      seated_pc_id: null,
    });

    const roamingFov = this.getResponsiveRoamingFov();
    if (!this.webglRenderer) {
      this.camera.position.copy(toPos);
      this.camera.quaternion.copy(toQuat);
      this.camera.fov = roamingFov;
      this.camera.updateProjectionMatrix();
      useLabStore.getState().finishTransitionToBetuahSeat();
      return;
    }

    this.transition = {
      kind: 'TO_BETUAH_SEAT',
      pcId: null,
      startTime: performance.now(),
      durationMs: 320,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      fromFov: this.camera.fov,
      toPos,
      toQuat,
      toFov: roamingFov,
    };
  }

  private beginTransitionFromBetuahSeat(): void {
    this.keys.clear();
    this.clearVirtualMove();
    this.dragLookActive = false;
    this.dragLookPointerId = null;
    this.container.style.cursor = '';

    const toPos = this.savedRoomPose.pos.clone();
    const toQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ')
    );
    this.playerPos.copy(toPos);
    multiplayerService.forceBroadcastPlayerState({
      position: { x: toPos.x, y: toPos.y, z: toPos.z },
      rotation: { yaw: this.yaw, pitch: this.pitch },
      animation_state: 'idle',
      seated_pc_id: null,
    });

    const roamingFov = this.getResponsiveRoamingFov();
    if (!this.webglRenderer) {
      this.camera.position.copy(toPos);
      this.camera.quaternion.copy(toQuat);
      this.camera.fov = roamingFov;
      this.camera.updateProjectionMatrix();
      useLabStore.getState().finishTransitionToRoaming();
      return;
    }

    this.transition = {
      kind: 'FROM_BETUAH_SEAT',
      pcId: null,
      startTime: performance.now(),
      durationMs: 280,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      fromFov: this.camera.fov,
      toPos,
      toQuat,
      toFov: roamingFov,
    };
  }

  private beginTransitionToKostSleep(pose: KostBedPose): void {
    this.keys.clear();
    this.clearVirtualMove();
    this.dragLookActive = false;
    this.dragLookPointerId = null;
    this.container.style.cursor = '';
    this.kostSleepHealAccumSec = 0;

    this.savedRoomPose = {
      pos: this.playerPos.clone(),
      yaw: this.yaw,
      pitch: this.pitch,
    };
    this.lastKostBedPose = pose;

    const targetPitch = 0.48;
    const toPos = new THREE.Vector3(pose.pillowX, pose.pillowY, pose.pillowZ);
    const toQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(targetPitch, pose.yaw, 0, 'YXZ')
    );

    this.yaw = pose.yaw;
    this.pitch = targetPitch;
    this.playerPos.copy(toPos);

    multiplayerService.forceBroadcastPlayerState({
      position: { x: pose.x, y: pose.y, z: pose.z },
      rotation: { yaw: pose.yaw, pitch: targetPitch },
      animation_state: 'sleeping',
      seated_pc_id: null,
    });

    const roamingFov = this.getResponsiveRoamingFov();
    if (!this.webglRenderer) {
      this.camera.position.copy(toPos);
      this.camera.quaternion.copy(toQuat);
      this.camera.fov = roamingFov;
      this.camera.updateProjectionMatrix();
      useLabStore.getState().finishTransitionToKostSleep();
      return;
    }

    this.transition = {
      kind: 'TO_KOST_SLEEP',
      pcId: null,
      startTime: performance.now(),
      durationMs: 360,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      fromFov: this.camera.fov,
      toPos,
      toQuat,
      toFov: roamingFov,
    };
  }

  private beginTransitionFromKostSleep(): void {
    this.keys.clear();
    this.clearVirtualMove();
    this.dragLookActive = false;
    this.dragLookPointerId = null;
    this.container.style.cursor = '';
    this.kostSleepHealAccumSec = 0;

    const bed = this.lastKostBedPose;
    const savedValid =
      bed !== null &&
      Number.isFinite(this.savedRoomPose.pos.x) &&
      Math.hypot(this.savedRoomPose.pos.x - bed.x, this.savedRoomPose.pos.z - bed.z) <= 3.5;
    const toPos = savedValid
      ? this.savedRoomPose.pos.clone()
      : bed
        ? new THREE.Vector3(bed.wakeX, bed.wakeY, bed.wakeZ)
        : this.savedRoomPose.pos.clone();
    const wakeYaw = savedValid ? this.savedRoomPose.yaw : (bed?.wakeYaw ?? this.yaw);
    const wakePitch = -0.04;
    const toQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(wakePitch, wakeYaw, 0, 'YXZ')
    );

    this.yaw = wakeYaw;
    this.pitch = wakePitch;
    this.playerPos.copy(toPos);

    multiplayerService.forceBroadcastPlayerState({
      position: { x: toPos.x, y: toPos.y, z: toPos.z },
      rotation: { yaw: wakeYaw, pitch: wakePitch },
      animation_state: 'idle',
      seated_pc_id: null,
    });

    const roamingFov = this.getResponsiveRoamingFov();
    if (!this.webglRenderer) {
      this.camera.position.copy(toPos);
      this.camera.quaternion.copy(toQuat);
      this.camera.fov = roamingFov;
      this.camera.updateProjectionMatrix();
      useLabStore.getState().finishTransitionToRoaming();
      return;
    }

    this.transition = {
      kind: 'FROM_KOST_SLEEP',
      pcId: null,
      startTime: performance.now(),
      durationMs: 280,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      fromFov: this.camera.fov,
      toPos,
      toQuat,
      toFov: roamingFov,
    };
  }

  private beginTransitionToWorkstation(pcId: WorkstationId): void {
    this.keys.clear();
    this.clearVirtualMove();
    this.focusTransition = null;
    this.isFlatFocusActive = false;
    this.dragLookActive = false;
    this.dragLookPointerId = null;
    if (this.webglRenderer) {
      this.webglRenderer.domElement.style.visibility = 'visible';
      this.webglRenderer.domElement.style.opacity = '1';
    }
    this.exitPointerLock();

    // A desk picked from the main menu while the player is still in the kost (or anywhere outside the Lab):
    // arrive beside the desk first, so the camera never flies across the district and leaving the PC stands the
    // player up in the Lab instead of sending them back to where they were.
    if (!isInsideLabRoom(this.playerPos.x, this.playerPos.z)) {
      this.teleportNearWorkstation(pcId);
      this.applyLocationVisibility(useLabStore.getState().activeLocation);
    }

    this.savedRoomPose.pos.copy(this.playerPos);
    this.savedRoomPose.yaw = this.yaw;
    this.savedRoomPose.pitch = this.pitch;

    const { pos: toPos, quat: toQuat, fov: toFov } = this.computeOperatorPose(pcId);

    this.workstations?.setChairSeatedOffset(pcId);
    this.remoteAvatars?.update(0, this.camera.position, pcId);

    if (!this.webglRenderer) {
      // Immediate completion in headless tests
      this.camera.position.copy(toPos);
      this.camera.quaternion.copy(toQuat);
      this.camera.fov = toFov;
      this.camera.updateProjectionMatrix();
      useLabStore.getState().finishTransitionToWorkstation();
      return;
    }

    this.transition = {
      kind: 'TO_WORKSTATION',
      pcId,
      startTime: performance.now(),
      durationMs: 420,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      fromFov: this.camera.fov,
      toPos,
      toQuat,
      toFov,
    };
  }

  private beginTransitionToRoaming(pcId: WorkstationId): void {
    this.keys.clear();
    this.clearVirtualMove();
    this.focusTransition = null;
    this.isFlatFocusActive = false;
    if (this.webglRenderer) {
      this.webglRenderer.domElement.style.visibility = 'visible';
      this.webglRenderer.domElement.style.opacity = '1';
    }
    this.screenMountEl.style.position = 'absolute';
    this.screenMountEl.style.top = '';
    this.screenMountEl.style.left = '';
    this.screenMountEl.style.width = '1280px';
    this.screenMountEl.style.height = '720px';
    this.screenMountEl.style.transformOrigin = '';
    this.screenMountEl.style.zIndex = '';
    // Flush latest 3D monitor texture (e.g. exact BIOS tab/rows or Windows screen) before hiding live DOM
    this.syncWorkstations(performance.now());
    this.hideCss3dScreen();
    this.workstations?.setChairSeatedOffset(null);

    const toEuler = new THREE.Euler(this.savedRoomPose.pitch, this.savedRoomPose.yaw, 0, 'YXZ');
    const toQuat = new THREE.Quaternion().setFromEuler(toEuler);
    this.playerPos.copy(this.savedRoomPose.pos);
    multiplayerService.forceBroadcastPlayerState({
      position: {
        x: this.savedRoomPose.pos.x,
        y: this.savedRoomPose.pos.y,
        z: this.savedRoomPose.pos.z,
      },
      rotation: { yaw: this.savedRoomPose.yaw, pitch: this.savedRoomPose.pitch },
      animation_state: 'idle',
      seated_pc_id: null,
    });

    const roamingFov = this.getResponsiveRoamingFov();
    if (!this.webglRenderer) {
      this.camera.position.copy(this.savedRoomPose.pos);
      this.camera.quaternion.copy(toQuat);
      this.camera.fov = roamingFov;
      this.camera.updateProjectionMatrix();
      useLabStore.getState().finishTransitionToRoaming();
      return;
    }

    this.transition = {
      kind: 'TO_ROAMING',
      pcId,
      startTime: performance.now(),
      durationMs: 380,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      fromFov: this.camera.fov,
      toPos: this.savedRoomPose.pos.clone(),
      toQuat,
      toFov: roamingFov,
    };
  }

  private syncProjectorOverlay(nowMs: number): void {
    const lab = useLabStore.getState();
    const effectivePoweredOn = lab.mainPowerOn && lab.projectorPoweredOn;
    const hasVideo = Boolean(lab.projectorVideoId);
    const isPcMirror = isPcMirrorMediaKey(lab.projectorVideoId);
    const hasPlayableMedia = hasVideo && (isPcMirror || lab.labNetworkOnline);
    const beamKey = `${effectivePoweredOn ? 1 : 0}|${lab.projectorVideoId ?? ''}|${lab.projectorBrightness.toFixed(2)}|${lab.labNetworkOnline ? 1 : 0}`;
    if (beamKey !== this.lastBeamKey || nowMs - this.lastBeamUpdateMs >= 66) {
      this.lastBeamKey = beamKey;
      this.lastBeamUpdateMs = nowMs;
      this.projectorBeamSampler.setVideoId(
        effectivePoweredOn && hasPlayableMedia ? lab.projectorVideoId : null
      );
      const beamSample = this.projectorBeamSampler.sampleAt(
        nowMs,
        hasPlayableMedia
      );
      this.roomHandle?.updateProjectorBeam({
        poweredOn: effectivePoweredOn,
        hasVideo: hasPlayableMedia,
        brightness: lab.projectorBrightness,
        leftColor: beamSample.leftColor,
        centerColor: beamSample.centerColor,
        rightColor: beamSample.rightColor,
        dominantColor: beamSample.dominantColor,
        pulseIntensity: beamSample.pulseIntensity,
        timeSec: nowMs * 0.001,
      });
    }

    if (!this.projectorCssObject || !this.projectorCssRenderer) return;

    this.tmpCamForward.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.tmpToWb.copy(this.tmpWbCenter).sub(this.camera.position).normalize();
    const inFrontAndFacing =
      this.camera.position.z > -ROOM_DEPTH / 2 + 0.15 &&
      this.tmpCamForward.dot(this.tmpToWb) > 0.12;

    const showProjector =
      lab.activeLocation === 'LAB' &&
      effectivePoweredOn &&
      !(lab.interactionMode === 'WHITEBOARD' && !hasVideo) &&
      !this.isFlatFocusActive &&
      this.focusTransition === null &&
      !this.cssObject?.visible &&
      inFrontAndFacing;

    if (this.projectorCutoutMesh && this.projectorCutoutMat) {
      this.projectorCutoutMesh.visible = showProjector;
      this.projectorCutoutMat.uniforms.uDimAlpha.value = THREE.MathUtils.clamp(
        1 - lab.projectorBrightness,
        0,
        0.45
      );
    }

    if (this.betuahTvCssObject) this.betuahTvCssObject.visible = false;
    if (this.betuahTvCutoutMesh) this.betuahTvCutoutMesh.visible = false;
    this.projectorCssObject.visible = showProjector;
    // Toggle visibility instead of display:none while active so Chromium keeps the video decoder warm
    this.projectorCssRenderer.domElement.style.visibility = showProjector ? 'visible' : 'hidden';

    if (showProjector !== this.lastProjectorVisible) {
      this.lastProjectorVisible = showProjector;
      this.lastProjCamKey = '';
    }
  }

  private syncBetuahTvOverlay(): void {
    if (!this.betuahTvCssObject || !this.projectorCssRenderer) return;
    const lab = useLabStore.getState();

    this.tmpCamForward.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.tmpToWb.copy(this.tmpBetuahTvCenter).sub(this.camera.position).normalize();
    const inFrontAndFacing =
      this.camera.position.x < BETUAH_TV_POS_X - 0.12 &&
      this.tmpCamForward.dot(this.tmpToWb) > 0.1;

    const showBetuahTv =
      lab.activeLocation === 'BETUAH' &&
      !lab.betuahInClub &&
      lab.betuahTvPoweredOn &&
      (lab.betuahTvMode === 'YOUTUBE' || lab.betuahTvMode === 'VIDEO') &&
      !this.isFlatFocusActive &&
      inFrontAndFacing;

    if (this.projectorCssObject) this.projectorCssObject.visible = false;
    if (this.projectorCutoutMesh) this.projectorCutoutMesh.visible = false;

    if (this.betuahTvCutoutMesh) {
      this.betuahTvCutoutMesh.visible = showBetuahTv;
    }
    this.betuahTvCssObject.visible = showBetuahTv;
    this.projectorCssRenderer.domElement.style.visibility = showBetuahTv ? 'visible' : 'hidden';

    if (showBetuahTv !== this.lastBetuahTvVisible) {
      this.lastBetuahTvVisible = showBetuahTv;
      this.lastProjCamKey = '';
    }
  }

  private showCss3dScreen(pcId: WorkstationId): void {
    if (!this.cssObject || !this.cssRenderer || !this.workstations) return;
    const rig = this.workstations.rigs.get(pcId);
    if (!rig) return;

    rig.screenFocusAnchor.updateWorldMatrix(true, false);
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    rig.screenFocusAnchor.getWorldPosition(worldPos);
    rig.screenFocusAnchor.getWorldQuaternion(worldQuat);

    this.cssObject.position.copy(worldPos);
    this.cssObject.quaternion.copy(worldQuat);
    this.cssObject.visible = true;
    this.cssRenderer.domElement.style.display = 'block';
    this.cssRenderer.domElement.scrollTop = 0;
    this.cssRenderer.domElement.scrollLeft = 0;
    if (this.webglRenderer) {
      // Prevent WebGL canvas from ever occluding pointer events on the projected 3D monitor screen
      this.webglRenderer.domElement.style.pointerEvents = 'none';
    }
  }

  private hideCss3dScreen(): void {
    if (this.cssObject) {
      this.cssObject.visible = false;
    }
    if (this.cssRenderer) {
      this.cssRenderer.domElement.style.display = 'none';
    }
    if (this.webglRenderer) {
      this.webglRenderer.domElement.style.pointerEvents = 'auto';
    }
  }

  private onResize = () => {
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 720;
    const aspect = w / h;
    this.whiteboardRectCache = null;
    this.camera.aspect = aspect;
    const lab = useLabStore.getState();
    if (!this.transition && !this.focusTransition && !this.isFlatFocusActive) {
      if (
        lab.interactionMode === 'ROAMING' ||
        lab.interactionMode === 'BETUAH_SEAT' ||
        lab.interactionMode === 'KOST_SLEEP' ||
        lab.interactionMode === 'START' ||
        lab.interactionMode === 'PAUSED'
      ) {
        this.camera.fov = computeResponsiveFov(ROAMING_FOV, aspect, 64);
      } else if (lab.interactionMode === 'WORKSTATION') {
        this.camera.fov = computeResponsiveFov(OPERATOR_FOV, aspect, 56);
      } else if (lab.interactionMode === 'WHITEBOARD') {
        this.camera.fov = computeResponsiveFov(WHITEBOARD_FOV, aspect, 64);
      } else if (lab.interactionMode === 'LECTURER_SEAT') {
        this.camera.fov = computeResponsiveFov(LECTURER_FOV, aspect, 60);
      }
    }
    this.camera.updateProjectionMatrix();
    this.projectorCssCamera.aspect = aspect;
    this.projectorCssCamera.fov = this.camera.fov;
    this.projectorCssCamera.updateProjectionMatrix();
    this.webglRenderer?.setSize(w, h);
    if (this.webglRenderer) {
      this.postProcess?.setSize(w, h, this.webglRenderer.getPixelRatio());
    }
    this.projectorCssRenderer?.setSize(w, h);
    this.lastProjCamKey = '';
    if (this.isFlatFocusActive) {
      this.layoutFlatFocusDom();
    } else {
      this.cssRenderer?.setSize(w, h);
    }
  };

  private onPointerLockChange = () => {
    const locked = Boolean(document.pointerLockElement);
    if (locked) {
      this.dragLookActive = false;
      this.dragLookPointerId = null;
    }
    useLabStore.getState().setPointerLocked(locked);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (useFuelStore.getState().service) return;
    const {
      interactionMode,
      pointerLocked,
      mouseSensitivity,
      hardwareModalOpen,
      locatorOpen,
      projectorModalOpen,
      acModalOpen,
      serverCiscoModalOpen,
      utpOpen,
      betuahDjModalOpen,
      betuahCashierModalOpen,
      betuahFridgeModalOpen,
      betuahOrderSlipModalOpen,
      betuahTvModalOpen,
      lecturerModal,
    } = useLabStore.getState();
    if (
      (interactionMode !== 'ROAMING' &&
        interactionMode !== 'BETUAH_SEAT' &&
        interactionMode !== 'KOST_SLEEP') ||
      !pointerLocked ||
      hardwareModalOpen ||
      locatorOpen ||
      projectorModalOpen ||
      acModalOpen ||
      serverCiscoModalOpen ||
      utpOpen ||
      betuahDjModalOpen ||
      betuahCashierModalOpen ||
      betuahFridgeModalOpen ||
      betuahOrderSlipModalOpen ||
      betuahTvModalOpen ||
      lecturerModal !== null
    ) {
      return;
    }
    this.lastMouseMoveMs = performance.now();

    const sens = 0.0021 * mouseSensitivity;
    this.yaw -= e.movementX * sens;
    this.pitch = Math.max(-1.25, Math.min(1.15, this.pitch - e.movementY * sens));
  };

  private onContainerContextMenu = (e: MouseEvent) => {
    const mode = useLabStore.getState().interactionMode;
    if (
      mode === 'WHITEBOARD' ||
      mode === 'ROAMING' ||
      mode === 'BETUAH_SEAT' ||
      mode === 'KOST_SLEEP'
    ) {
      e.preventDefault();
    }
  };

  private onContainerPointerDown = (e: PointerEvent) => {
    if (useFuelStore.getState().service) return;
    const lab = useLabStore.getState();

    // Whiteboard Mode: click/drag on 3D whiteboard with marker (left/touch) or quick eraser (right)
    if (
      lab.interactionMode === 'WHITEBOARD' &&
      this.roomHandle &&
      this.webglRenderer &&
      e.target === this.webglRenderer.domElement &&
      (e.pointerType === 'touch' || e.button === 0 || e.button === 2)
    ) {
      if (this.whiteboardPointerId !== null && this.whiteboardPointerId !== e.pointerId) {
        return;
      }
      const rect = this.container.getBoundingClientRect();
      this.whiteboardRectCache = rect;
      this.pointerNdc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      this.raycaster.far = 6.0;
      const hits = this.raycaster.intersectObject(this.roomHandle.whiteboardMesh, false);
      if (hits.length > 0 && hits[0].uv) {
        const uv = hits[0].uv;
        const ru = this.roundWhiteboardUv(uv.x);
        const rv = this.roundWhiteboardUv(uv.y);
        const tool = e.button === 2 ? 'ERASER' : lab.whiteboardTool;
        const sizePx = WHITEBOARD_BRUSH_PX[lab.whiteboardBrushSize];
        this.isDrawingWhiteboard = true;
        this.whiteboardPointerId = e.pointerId;
        this.whiteboardDrawTool = tool;
        this.whiteboardDrawColor = lab.whiteboardColor;
        this.whiteboardDrawSizePx = sizePx;
        this.lastWhiteboardUv = { u: uv.x, v: uv.y };
        this.activeStrokePoints = [ru, rv];
        this.realtimeStrokePoints = [ru, rv];
        this.lastRealtimeStrokeFlushMs = performance.now();
        this.roomHandle.whiteboard.drawStroke(
          uv.x,
          uv.y,
          uv.x,
          uv.y,
          tool,
          this.whiteboardDrawColor,
          sizePx,
          true
        );
      }
      return;
    }

    // Roaming or Betuah Seat mode: lock pointer on mouse, or multi-touch drag-look + tap-to-interact on touch
    if (
      (lab.interactionMode === 'ROAMING' ||
        lab.interactionMode === 'BETUAH_SEAT' ||
        lab.interactionMode === 'KOST_SLEEP') &&
      !lab.locatorOpen &&
      !lab.hardwareModalOpen &&
      !lab.projectorModalOpen &&
      !lab.acModalOpen &&
      !lab.serverCiscoModalOpen &&
      !lab.utpOpen &&
      !lab.betuahDjModalOpen &&
      !lab.betuahCashierModalOpen &&
      !lab.betuahFridgeModalOpen &&
      !lab.betuahOrderSlipModalOpen &&
      !lab.betuahTvModalOpen &&
      !lab.chatOpen &&
      lab.lecturerModal === null
    ) {
      if (!lab.pointerLocked && e.target === this.webglRenderer?.domElement) {
        // A free mouse or touch can hit a physical button on the very first
        // click. With pointer lock the same panel is aimed at by the reticle.
        if (e.button===0 && lab.interactionMode==='ROAMING' && !lab.playerWasted &&
            !this.activeBike && !this.activeCar && !this.isAirborne && !this.seatRequest &&
            forklikAction(this.playerPos)) {
          const rect = this.container.getBoundingClientRect();
          const hit = this.poolBalls.panel?.pick(this.camera,this.playerPos,closestFloor(this.playerPos.y),
            (e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height);
          if (hit) {
            e.preventDefault();
            this.pressLiftButton(hit);
            return;
          }
        }
        if (
          this.dragLookPointerId === null &&
          (e.pointerType === 'touch' || e.pointerType === 'pen' || e.button === 0 || e.button === 2)
        ) {
          this.dragLookActive = true;
          this.dragLookPointerId = e.pointerId;
          this.dragLookPointerType = e.pointerType || 'mouse';
          this.dragLookMovedDist = 0;
          this.dragLookLastX = e.clientX;
          this.dragLookLastY = e.clientY;
        }
        if (e.pointerType === 'mouse' && e.button === 0) {
          this.requestPointerLock();
        }
        return;
      }
      if (lab.interactionMode === 'ROAMING' && lab.pointerLocked && e.button === 0 && lab.hoveredTarget) {
        this.triggerHardwarePartAction(lab.hoveredTarget.pcId, lab.hoveredTarget.part);
        return;
      }
      if (lab.interactionMode === 'ROAMING' && lab.pointerLocked && e.button === 0 && !lab.hoveredTarget) {
        this.triggerMeleePunch();
        return;
      }
    }

    // Lecturer seat mode: click Laptop or Attendance Book right on desk
    if (
      lab.interactionMode === 'LECTURER_SEAT' &&
      lab.lecturerModal === null &&
      this.roomHandle &&
      this.webglRenderer &&
      e.button === 0
    ) {
      const rect = this.container.getBoundingClientRect();
      this.pointerNdc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      this.raycaster.far = 3.5;
      const roomHits = this.raycaster.intersectObjects(this.roomHandle.roomInteractables, false);
      const hit = roomHits.find((h) => {
        const p = h.object.userData?.part as InteractablePart | undefined;
        return h.object.userData?.active !== false && (p === 'LECTURER_LAPTOP' || p === 'ATTENDANCE_BOOK');
      });
      if (hit) {
        this.triggerHardwarePartAction(null, hit.object.userData.part as InteractablePart);
      }
      return;
    }

    // Normal Monitor View: click desk USB (also starts drag-and-drop), tower USB port, or tower buttons
    if (
      lab.interactionMode === 'WORKSTATION' &&
      lab.focusedWorkstationId &&
      !lab.isSpectating &&
      !lab.isFocusMode &&
      !lab.hardwareModalOpen &&
      !this.screenMountEl.contains(e.target as Node) &&
      this.webglRenderer &&
      this.workstations
    ) {
      const rect = this.container.getBoundingClientRect();
      this.pointerNdc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      this.raycaster.far = 4.0;
      const hits = this.raycaster.intersectObjects(this.workstations.interactableMeshes, false);
      const picked = pickActiveHit(
        hits,
        (data) =>
          data.pcId === lab.focusedWorkstationId &&
          data.part !== 'MONITOR' &&
          data.part !== 'TOWER'
      );
      if (picked) {
        this.triggerHardwarePartAction(picked.data.pcId, picked.data.part);
        if (picked.data.part === 'DESK_USB') {
          this.isDraggingUsb = true;
          this.container.style.cursor = 'grabbing';
        }
      }
    }
  };

  private onContainerPointerMove = (e: PointerEvent) => {
    const lab = useLabStore.getState();

    if (lab.interactionMode === 'WHITEBOARD' && this.roomHandle && this.webglRenderer) {
      if (
        this.isDrawingWhiteboard &&
        this.whiteboardPointerId !== null &&
        e.pointerId !== this.whiteboardPointerId
      ) {
        return;
      }
      const rect = this.whiteboardRectCache ?? this.container.getBoundingClientRect();
      this.whiteboardRectCache = rect;
      this.pointerNdc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      this.raycaster.far = 6.0;
      const hits = this.raycaster.intersectObject(this.roomHandle.whiteboardMesh, false);
      if (hits.length > 0 && hits[0].uv) {
        const uv = hits[0].uv;
        this.container.style.cursor =
          (this.isDrawingWhiteboard ? this.whiteboardDrawTool : lab.whiteboardTool) === 'ERASER'
            ? 'cell'
            : 'crosshair';
        if (this.isDrawingWhiteboard) {
          const prev = this.lastWhiteboardUv ?? { u: uv.x, v: uv.y };
          if (this.lastWhiteboardUv && Math.hypot(uv.x - prev.u, uv.y - prev.v) < 0.0018) {
            return;
          }
          this.roomHandle.whiteboard.drawStroke(
            prev.u,
            prev.v,
            uv.x,
            uv.y,
            this.whiteboardDrawTool,
            this.whiteboardDrawColor,
            this.whiteboardDrawSizePx,
            false
          );
          const ru = this.roundWhiteboardUv(uv.x);
          const rv = this.roundWhiteboardUv(uv.y);
          this.activeStrokePoints.push(ru, rv);
          this.realtimeStrokePoints.push(ru, rv);
          this.lastWhiteboardUv = { u: uv.x, v: uv.y };

          this.flushRealtimeWhiteboardBatch(false);
          if (this.activeStrokePoints.length >= 96) {
            this.flushPersistedWhiteboardStroke(true);
          }
        }
      } else {
        this.lastWhiteboardUv = null;
        this.container.style.cursor = '';
      }
      return;
    }

    if (
      this.dragLookActive &&
      (this.dragLookPointerId === null || e.pointerId === this.dragLookPointerId) &&
      (lab.interactionMode === 'ROAMING' ||
        lab.interactionMode === 'BETUAH_SEAT' ||
        lab.interactionMode === 'KOST_SLEEP') &&
      !lab.pointerLocked &&
      !lab.locatorOpen &&
      !lab.hardwareModalOpen &&
      !lab.projectorModalOpen &&
      !lab.acModalOpen &&
      !lab.serverCiscoModalOpen &&
      !lab.utpOpen &&
      !lab.betuahDjModalOpen &&
      !lab.betuahCashierModalOpen &&
      !lab.betuahFridgeModalOpen &&
      !lab.betuahOrderSlipModalOpen &&
      !lab.betuahTvModalOpen &&
      lab.lecturerModal === null
    ) {
      const dx = e.clientX - this.dragLookLastX;
      const dy = e.clientY - this.dragLookLastY;
      this.dragLookLastX = e.clientX;
      this.dragLookLastY = e.clientY;
      this.dragLookMovedDist += Math.hypot(dx, dy);
      const baseSens = this.dragLookPointerType === 'touch' ? 0.0046 : 0.0032;
      const sens = baseSens * lab.mouseSensitivity;
      this.yaw -= dx * sens;
      this.pitch = Math.max(-1.25, Math.min(1.15, this.pitch - dy * sens));
      return;
    }

    if (
      lab.interactionMode === 'LECTURER_SEAT' &&
      lab.lecturerModal === null &&
      this.roomHandle &&
      this.webglRenderer
    ) {
      const rect = this.container.getBoundingClientRect();
      this.pointerNdc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      this.raycaster.far = 3.5;
      const roomHits = this.raycaster.intersectObjects(this.roomHandle.roomInteractables, false);
      const hit = roomHits.find((h) => {
        const p = h.object.userData?.part as InteractablePart | undefined;
        return h.object.userData?.active !== false && (p === 'LECTURER_LAPTOP' || p === 'ATTENDANCE_BOOK');
      });
      if (hit) {
        const part = hit.object.userData.part as InteractablePart;
        lab.setHoveredTarget({ pcId: null, part, actionHint: buildRoomInteractableHint(part) });
        this.container.style.cursor = 'pointer';
      } else {
        lab.setHoveredTarget(null);
        this.container.style.cursor = '';
      }
      return;
    }

    if (
      lab.interactionMode !== 'WORKSTATION' ||
      !lab.focusedWorkstationId ||
      lab.isSpectating ||
      lab.isFocusMode ||
      lab.hardwareModalOpen ||
      !this.webglRenderer ||
      !this.workstations
    ) {
      if (!this.isDraggingUsb && this.container.style.cursor) {
        this.container.style.cursor = '';
      }
      return;
    }

    if (this.screenMountEl.contains(e.target as Node)) {
      lab.setHoveredTarget(null);
      this.container.style.cursor = this.isDraggingUsb ? 'grabbing' : '';
      return;
    }

    const rect = this.container.getBoundingClientRect();
    this.pointerNdc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    this.raycaster.far = 4.0;
    const hits = this.raycaster.intersectObjects(this.workstations.interactableMeshes, false);
    const picked = pickActiveHit(
      hits,
      (data) =>
        data.pcId === lab.focusedWorkstationId &&
        data.part !== 'MONITOR' &&
        data.part !== 'TOWER'
    );

    if (picked) {
      lab.setHoveredTarget({
        pcId: picked.data.pcId,
        part: picked.data.part,
        actionHint: buildActionHint(picked.data.pcId, picked.data.part, lab.heldUsbPcId),
      });
      this.container.style.cursor = this.isDraggingUsb
        ? 'grabbing'
        : picked.data.part === 'DESK_USB'
          ? 'grab'
          : 'pointer';
    } else {
      lab.setHoveredTarget(null);
      this.container.style.cursor = this.isDraggingUsb ? 'grabbing' : '';
    }
  };

  private tryTouchTapInteract(clientX: number, clientY: number): boolean {
    const lab = useLabStore.getState();
    if (
      lab.interactionMode !== 'ROAMING' ||
      lab.playerWasted ||
      lab.locatorOpen ||
      lab.hardwareModalOpen ||
      lab.projectorModalOpen ||
      lab.acModalOpen ||
      lab.serverCiscoModalOpen ||
      lab.utpOpen ||
      lab.betuahDjModalOpen ||
      lab.betuahCashierModalOpen ||
      lab.betuahFridgeModalOpen ||
      lab.betuahOrderSlipModalOpen ||
      lab.betuahTvModalOpen ||
      lab.lecturerModal !== null ||
      !this.webglRenderer
    ) {
      return false;
    }

    const rect = this.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.betuahHandle?.group.visible && (lab.activeLocation === 'BETUAH' || this.playerPos.z < BETUAH_WORLD_ANCHOR.z + 29)) {
      if (this.betuahHandle) {
        this.raycaster.far = 5.5;
        const targets =
          this.placedFoodHitboxes.size > 0
            ? [...this.betuahHandle.interactables, ...this.placedFoodHitboxes.values()]
            : this.betuahHandle.interactables;
        const betuahHits = this.raycaster.intersectObjects(targets, false);
        const validHits = betuahHits.filter((h) => {
          const p = h.object.userData?.part as InteractablePart | undefined;
          if (!p || h.object.userData?.active === false) return false;
          if (p === 'BETUAH_CHAIR' && h.distance > 3.2) return false;
          if (p === 'BETUAH_TABLE' && (!lab.heldBetuahFood || h.distance > 3.2)) return false;
          if (p === 'BETUAH_CASHIER' && h.distance > 3.8) return false;
          if (p === 'BETUAH_ORDER_PAD' && h.distance > 3.8) return false;
          if (p === 'BETUAH_FRIDGE' && h.distance > 3.5) return false;
          if (p === 'BETUAH_PLACED_FOOD' && h.distance > 2.8) return false;
          return true;
        });
        if (validHits.length > 0) {
          const nearestDist = validHits[0].distance;
          validHits.sort((a, b) => {
            const aNear = a.distance - nearestDist <= 0.45 ? 0 : 1;
            const bNear = b.distance - nearestDist <= 0.45 ? 0 : 1;
            if (aNear !== bNear) return aNear - bNear;
            if (aNear === 0) {
              const pA = a.object.userData.part as InteractablePart;
              const pB = b.object.userData.part as InteractablePart;
              return (PART_PRIORITY[pA] ?? 99) - (PART_PRIORITY[pB] ?? 99);
            }
            return a.distance - b.distance;
          });
          const firstHit = validHits[0];
          const part = firstHit.object.userData.part as InteractablePart;
          this.hoveredPlacedFoodId =
            part === 'BETUAH_PLACED_FOOD' && typeof firstHit.object.userData.placedFoodId === 'string'
              ? firstHit.object.userData.placedFoodId
              : null;
          if (part === 'BETUAH_CHAIR') {
            const rawPose = firstHit.object.userData.seatPose as BetuahSeatPose | undefined;
            if (rawPose) {
              const wp = betuahToWorld(rawPose.x, rawPose.y, rawPose.z);
              this.hoveredBetuahSeatPose = {
                ...rawPose,
                x: wp.x,
                y: wp.y,
                z: wp.z,
                yaw: rawPose.yaw + BETUAH_WORLD_ROT_Y,
              };
            } else {
              this.hoveredBetuahSeatPose = null;
            }
          } else {
            this.hoveredBetuahSeatPose = null;
          }
          if (part === 'BETUAH_TABLE') {
            const localPt = worldToBetuah(firstHit.point.x, firstHit.point.y, firstHit.point.z);
            this.hoveredBetuahTablePoint = {
              x: localPt.x,
              y:
                typeof firstHit.object.userData.tableTopY === 'number'
                  ? firstHit.object.userData.tableTopY
                  : localPt.y,
              z: localPt.z,
            };
          } else {
            this.hoveredBetuahTablePoint = null;
          }
          this.hoveredBetuahFan =
            part === 'BETUAH_FAN' && typeof firstHit.object.userData.fanId === 'string'
              ? {
                  id: firstHit.object.userData.fanId as BetuahFanId,
                  label:
                    typeof firstHit.object.userData.fanLabel === 'string'
                      ? firstHit.object.userData.fanLabel
                      : 'Kipas Angin',
                }
              : null;
          this.triggerHardwarePartAction(null, part);
          return true;
        }
      }
      if (lab.hoveredTarget) {
        this.triggerHardwarePartAction(lab.hoveredTarget.pcId, lab.hoveredTarget.part);
        return true;
      }
      return false;
    }

    const clickReachBonus = this.lastTppEffectiveDist;
    if (this.workstations) {
      this.raycaster.far = 3.2 + clickReachBonus;
      const wsHits = this.raycaster
        .intersectObjects(this.workstations.interactableMeshes, false)
        .filter((h) =>
          clickReachBonus > 0.05 ? h.point.distanceTo(this.playerPos) <= 3.4 : true
        );
      const picked = pickActiveHit(wsHits);
      if (picked) {
        this.triggerHardwarePartAction(picked.data.pcId, picked.data.part);
        return true;
      }
    }

    if (this.roomHandle) {
      this.raycaster.far = 5.5 + clickReachBonus;
      const projHits = this.raycaster.intersectObjects(this.roomHandle.projectorInteractables, false);
      this.raycaster.far = 4.6 + clickReachBonus;
      const lightHits = this.raycaster.intersectObjects(this.roomHandle.lightSwitchInteractables, false);
      const labRoomTargets =
        this.cachedLabRoomTargets.length > 0
          ? this.cachedLabRoomTargets
          : this.roomHandle.roomInteractables;
      const roomHits = this.raycaster
        .intersectObjects(labRoomTargets, false)
        .filter((h) => h.object.userData?.part && h.object.userData?.active !== false);
      const candidates: Array<{ dist: number; part: InteractablePart }> = [];
      if (lightHits[0]) candidates.push({ dist: lightHits[0].distance, part: 'LIGHT_SWITCH' });
      if (projHits[0]) candidates.push({ dist: projHits[0].distance, part: 'PROJECTOR' });
      if (roomHits[0]) {
        const roomPart = roomHits[0].object.userData.part as InteractablePart;
        if (roomPart === 'COURTYARD_KELAS_SEAT') {
          this.hoveredBetuahSeatPose =
            (roomHits[0].object.userData.seatPose as BetuahSeatPose | undefined) ?? null;
        }
        candidates.push({
          dist: roomHits[0].distance,
          part: roomPart,
        });
      }
      candidates.sort((a, b) => a.dist - b.dist);
      if (candidates[0]) {
        this.triggerHardwarePartAction(null, candidates[0].part);
        return true;
      }
      const wbHits = this.raycaster.intersectObject(this.roomHandle.whiteboardMesh, false);
      if (wbHits.length > 0) {
        this.triggerHardwarePartAction(null, 'WHITEBOARD');
        return true;
      }
    }

    if (lab.hoveredTarget) {
      this.triggerHardwarePartAction(lab.hoveredTarget.pcId, lab.hoveredTarget.part);
      return true;
    }
    return false;
  }

  private onContainerPointerUp = (e: PointerEvent) => {
    if (this.dragLookActive && (this.dragLookPointerId === null || e.pointerId === this.dragLookPointerId)) {
      const wasTouchTap =
        e.type === 'pointerup' &&
        this.dragLookPointerType === 'touch' &&
        this.dragLookMovedDist < 12;
      this.dragLookActive = false;
      this.dragLookPointerId = null;
      this.dragLookPointerType = '';
      this.dragLookMovedDist = 0;
      if (wasTouchTap) {
        this.tryTouchTapInteract(e.clientX, e.clientY);
      }
    }

    if (this.isDrawingWhiteboard && (this.whiteboardPointerId === null || e.pointerId === this.whiteboardPointerId)) {
      this.whiteboardPointerId = null;
      this.finishWhiteboardStroke();
    }

    if (!this.isDraggingUsb) return;
    this.isDraggingUsb = false;
    this.container.style.cursor = '';

    const lab = useLabStore.getState();
    if (
      lab.interactionMode === 'WORKSTATION' &&
      lab.focusedWorkstationId &&
      lab.heldUsbPcId !== null &&
      !lab.isFocusMode &&
      !lab.hardwareModalOpen &&
      this.webglRenderer &&
      this.workstations
    ) {
      const rect = this.container.getBoundingClientRect();
      this.pointerNdc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      this.raycaster.far = 4.0;
      const hits = this.raycaster.intersectObjects(this.workstations.interactableMeshes, false);
      const picked = pickActiveHit(
        hits,
        (data) => data.pcId === lab.focusedWorkstationId && data.part === 'USB_PORT'
      );
      if (picked) {
        const usb = getWorkstationStore(lab.focusedWorkstationId)
          .getState()
          .disks.find((d) => d.isRemovable);
        if (usb && !usb.attached) {
          this.triggerHardwarePartAction(lab.focusedWorkstationId, 'USB_PORT');
        }
      }
    }
  };

  private pressLiftButton(command:LiftCommand) {
    this.poolBalls.panel?.press(command);
    if (multiplayerService.pressLift(command)) soundEngine.playAcBeep();
    else soundEngine.playKeyPress();
  }

  private triggerHardwarePartAction(pcId: WorkstationId | null, part: InteractablePart): void {
    const lab = useLabStore.getState();
    if (part === 'PASSENGER' || this.seatRequest) {
      if (part === 'PASSENGER') this.togglePassenger();
      return;
    }
    if (part === 'FORKLIK') {
      const action = forklikAction(this.playerPos);
      if (!action || lab.playerWasted || this.activeBike || this.activeCar || this.isAirborne) return;
      if (action.call) {
        this.pressLiftButton({button:action.call, hall:true});
      } else if (action.panel) {
        const hit = this.poolBalls.panel?.pick(this.camera,this.playerPos,closestFloor(this.playerPos.y));
        if (hit) this.pressLiftButton(hit);
        else {
          // Look at the control panel without moving the passenger.
          const dx=this.playerPos.x-forkWest-shaft.back-.256;
          const dz=this.playerPos.z-forkNorth-shaft.center;
          this.yaw=Math.atan2(dx,dz);
          this.pitch=Math.atan2(1.32-PLAYER_EYE_HEIGHT,Math.hypot(dx,dz));
        }
      } else if (action.table) {
        if (multiplayerService.poolMatch(action.table).full) return;
        this.clearMovementKeys();
        lab.setHoveredTarget(null);
        lab.setActiveEmote(null);
        this.exitPointerLock();
        usePool.setState({table:action.table});
      }
      return;
    }
    if (part === 'PARKED_MOTORCYCLE') {
      this.mountHoveredMotorcycle();
      return;
    }
    if (part === 'PARKED_CAR') {
      this.mountHoveredCar();
      return;
    }
    if (part === 'CAMPUS_NPC') {
      this.interactWithHoveredNpc();
      return;
    }
    if (part === 'PROJECTOR') {
      this.exitPointerLock();
      lab.setProjectorModalOpen(true);
      return;
    }
    if (part === 'LIGHT_SWITCH') {
      const nextOn = !lab.ceilingLightsOn;
      soundEngine.playLightSwitchClick(nextOn);
      lab.setCeilingLightsOn(nextOn);
      multiplayerService.broadcastRoomLights(nextOn);
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'AC_REMOTE_HOLDER') {
      if (lab.heldAcRemote) {
        soundEngine.playCabinetDoor(false);
        lab.returnAcRemote();
      } else {
        soundEngine.playCabinetDoor(true);
        lab.pickupAcRemote();
      }
      return;
    }
    if (part === 'AC_UNIT') {
      if (!lab.mainPowerOn || !lab.heldAcRemote) {
        soundEngine.playDoorLocked();
        return;
      }
      const nextAcOn = !lab.acPoweredOn;
      soundEngine.playAcBeep();
      lab.setAcPoweredOn(nextAcOn);
      this.triggerHeldAcRemotePulse();
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'GLASS_DOOR') {
      if (lab.glassDoorLocked) {
        soundEngine.playDoorLocked();
        return;
      }
      const nextOpen = !lab.glassDoorOpen;
      soundEngine.playDoorAction(nextOpen);
      lab.setGlassDoorOpen(nextOpen);
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'GLASS_DOOR_LOCK') {
      const nextLocked = !lab.glassDoorLocked;
      soundEngine.playDoorLocked();
      lab.setGlassDoorLocked(nextLocked);
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'MCB_MAIN_BREAKER') {
      const nextMainPower = !lab.mainPowerOn;
      soundEngine.playMcbBreaker(nextMainPower);
      lab.setMainPowerOn(nextMainPower);
      if (!nextMainPower) {
        powerOffAllWorkstationsForBlackout();
      }
      this.applyCeilingLights(useLabStore.getState().ceilingLightsOn);
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'SERVER_RACK_DOOR') {
      const nextOpen = !lab.serverRackDoorOpen;
      soundEngine.playDoorAction(nextOpen);
      lab.setServerRackDoorOpen(nextOpen);
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'SERVER_ROUTER_SWITCH') {
      if (!lab.mainPowerOn) {
        soundEngine.playDoorLocked();
        return;
      }
      const nextOnline = !lab.labNetworkOnline;
      soundEngine.playRouterSwitch(nextOnline);
      lab.setLabNetworkOnline(nextOnline);
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'UTP_BENCH') {
      this.exitPointerLock();
      this.clearMovementKeys();
      // The demonstration bench routes to a real, lockable workstation.
      const free = WORKSTATION_IDS.find(id => !getRemoteWorkstationOccupant(id));
      if (free) lab.focusWorkstation(free, true);
      else lab.spectateWorkstation(WORKSTATION_IDS.find(id => getDesk(id).mode === 'rj45') ?? WORKSTATION_IDS[0]);
      return;
    }
    if (part === 'SERVER_CISCO_CONSOLE') {
      if (!lab.mainPowerOn) {
        soundEngine.playDoorLocked();
        return;
      }
      soundEngine.playKeyPress();
      this.exitPointerLock();
      this.clearMovementKeys();
      lab.setServerCiscoModalOpen(true);
      return;
    }
    if (part === 'CABINET_DOOR') {
      const nextOpen = !lab.cabinetDoorOpen;
      soundEngine.playCabinetDoor(nextOpen);
      lab.setCabinetDoorOpen(nextOpen);
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'CABINET_ITEM_USB') {
      soundEngine.playUsbAction(true);
      lab.pickupCabinetItem('SPARE_USB');
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'CABINET_ITEM_SCREWDRIVER') {
      soundEngine.playKeyPress();
      lab.pickupCabinetItem('SCREWDRIVER');
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'CABINET_ITEM_MARKER') {
      soundEngine.playKeyPress();
      lab.pickupCabinetItem('MARKER');
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'CABINET_ITEM_CABLE') {
      soundEngine.playUsbAction(true);
      lab.pickupCabinetItem('LAN_CABLE');
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'LECTURER_CHAIR') {
      const occ = getRemoteLecturerSeatOccupant();
      if (occ) {
        soundEngine.playDoorLocked();
        lab.notifySeatBlocked(`Kursi Dosen sudah diduduki ${occ.username}, tidak bisa duduk di situ.`);
        return;
      }
      soundEngine.playKeyPress();
      lab.focusLecturerSeat();
      return;
    }
    if (part === 'LAB_EXIT_PORTAL') {
      soundEngine.playPortalWarp();
      lab.teleportToLocation('BETUAH');
      return;
    }
    if (
      part === 'COURTYARD_WC_DOOR_0' ||
      part === 'COURTYARD_WC_DOOR_1' ||
      part === 'COURTYARD_WC_DOOR_2' ||
      part === 'COURTYARD_WC_DOOR_3'
    ) {
      const idx = Number(part.slice(-1)) as 0 | 1 | 2 | 3;
      const nextOpen = !lab.courtyardWcDoorsOpen[idx];
      soundEngine.playDoorAction(nextOpen);
      lab.setCourtyardWcDoorOpen(idx, nextOpen);
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'HITS_RADIO_CONSOLE') {
      soundEngine.playAcBeep();
      const nextStation = lab.cycleHitsRadioStation();
      const spec = getHitsRadioStation(nextStation);
      lab.showStatusToast(
        nextStation === 0
          ? 'Hits Radio 103.9 FM dimatikan (Standby Studio).'
          : `ON AIR · ${spec.freqLabel}: ${spec.name} — ${spec.tagline}`
      );
      return;
    }
    if (part === 'COURTYARD_KELAS_SEAT') {
      if (!this.hoveredBetuahSeatPose) return;
      const occ = getRemoteBetuahSeatOccupant(this.hoveredBetuahSeatPose);
      if (occ) {
        soundEngine.playDoorLocked();
        lab.notifySeatBlocked(`Kursi sudah diduduki ${occ.username}, silakan pilih kursi lain.`);
        return;
      }
      soundEngine.playKeyPress();
      lab.sitAtBetuahChair(this.hoveredBetuahSeatPose);
      return;
    }
    if (part === 'COURTYARD_KIOS_PRINT') {
      soundEngine.playAcBeep();
      lab.showStatusToast('Fotokopi & Print Modul Praktikum BIOS UNIKOM selesai dicetak! (Rp 2.000)');
      return;
    }
    if (part === 'COURTYARD_KIOS_COFFEE') {
      soundEngine.playCashierOrder();
      const drinkId: BetuahFoodItemId = Math.random() < 0.5 ? 'KOPI_BOTOL' : 'ES_TEH';
      lab.orderBetuahFood(drinkId);
      lab.showStatusToast(
        drinkId === 'KOPI_BOTOL'
          ? 'Kopi Susu Kios Lorong siap di tangan! Tekan [F] untuk minum.'
          : 'Es Teh Manis Kios Lorong siap di tangan! Tekan [F] untuk minum.'
      );
      return;
    }
    if (part === 'BETUAH_EXIT_PORTAL') {
      soundEngine.playPortalWarp();
      lab.teleportToLocation('LAB');
      return;
    }
    if (part === 'BETUAH_WC_DOOR') {
      const nextWcOpen = !lab.betuahWcDoorOpen;
      soundEngine.playDoorAction(nextWcOpen);
      lab.setBetuahWcDoorOpen(nextWcOpen);
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'BETUAH_CLUB_DOOR') {
      const isKeyHolder = isBetuahClubKeyHolder(useMultiplayerStore.getState().username);
      if (lab.betuahClubDoorLocked) {
        if (!isKeyHolder) {
          soundEngine.playDoorLocked();
          return;
        }
        soundEngine.playDoorAction(true);
        lab.setBetuahClubDoorState(false, true);
        broadcastCurrentRoomEnvironment();
        return;
      }
      if (lab.betuahClubDoorOpen) {
        soundEngine.playDoorAction(false);
        lab.setBetuahClubDoorState(isKeyHolder, false);
        broadcastCurrentRoomEnvironment();
        return;
      }
      soundEngine.playDoorAction(true);
      lab.setBetuahClubDoorState(false, true);
      broadcastCurrentRoomEnvironment();
      return;
    }
    if (part === 'BETUAH_DJ_CONSOLE') {
      soundEngine.playAcBeep();
      this.exitPointerLock();
      lab.setBetuahDjModalOpen(true);
      return;
    }
    if (part === 'BETUAH_TV') {
      soundEngine.playAcBeep();
      this.exitPointerLock();
      this.clearMovementKeys();
      lab.setBetuahTvModalOpen(true);
      return;
    }
    if (part === 'BETUAH_FAN') {
      const fan = this.hoveredBetuahFan;
      if (!fan) return;
      const nextOn = !(lab.betuahFansOn[fan.id] ?? true);
      soundEngine.playLightSwitchClick(nextOn);
      lab.toggleBetuahFan(fan.id);
      broadcastCurrentRoomEnvironment();
      lab.setHoveredTarget({
        pcId: null,
        part: 'BETUAH_FAN',
        actionHint: buildRoomInteractableHint('BETUAH_FAN', fan),
      });
      return;
    }
    if (part === 'BETUAH_CHAIR') {
      if (!this.hoveredBetuahSeatPose) return;
      const occ = getRemoteBetuahSeatOccupant(this.hoveredBetuahSeatPose);
      if (occ) {
        soundEngine.playDoorLocked();
        lab.notifySeatBlocked(`Kursi sudah diduduki ${occ.username}, silakan pilih kursi lain.`);
        return;
      }
      soundEngine.playKeyPress();
      lab.sitAtBetuahChair(this.hoveredBetuahSeatPose);
      return;
    }
    if (part === 'KOST_BED') {
      if (!this.hoveredKostBedPose) return;
      soundEngine.playKeyPress();
      lab.lieOnKostBed(this.hoveredKostBedPose);
      return;
    }
    if (part === 'BETUAH_ORDER_PAD') {
      soundEngine.playKeyPress();
      this.exitPointerLock();
      this.clearMovementKeys();
      const username = useMultiplayerStore.getState().username || '';
      const localCam = worldToBetuah(
        this.camera.position.x,
        this.camera.position.y,
        this.camera.position.z
      );
      const nearestTable = findNearestBetuahTable(localCam.x, localCam.z, lab.betuahFloor);
      lab.pickupBetuahOrderSlip(username, nearestTable.number, true);
      return;
    }
    if (part === 'BETUAH_CASHIER') {
      if (lab.heldBetuahOrderSlip) {
        if (lab.heldBetuahOrderSlip.filled) {
          soundEngine.playCashierOrder();
          lab.submitBetuahOrderSlipToCashier();
          return;
        }
        soundEngine.playKeyPress();
        this.exitPointerLock();
        this.clearMovementKeys();
        lab.setBetuahOrderSlipModalOpen(true);
        return;
      }
      soundEngine.playKeyPress();
      this.exitPointerLock();
      this.clearMovementKeys();
      lab.setBetuahCashierModalOpen(true);
      return;
    }
    if (part === 'BETUAH_FRIDGE') {
      soundEngine.playFridgeOpen();
      this.exitPointerLock();
      this.clearMovementKeys();
      lab.setBetuahFridgeModalOpen(true);
      return;
    }
    if (part === 'BETUAH_PLACED_FOOD') {
      const targetId = this.hoveredPlacedFoodId;
      if (!targetId) return;
      const placed = lab.placedBetuahFoods.find((p) => p.id === targetId);
      const spec = getBetuahMenuItem(placed?.item);
      soundEngine.playEatSip(Boolean(spec?.isDrink));
      lab.eatPlacedBetuahFood(targetId);
      return;
    }
    if (part === 'BETUAH_TABLE') {
      if (!lab.heldBetuahFood) return;
      this.placeOrDropHeldBetuahFood();
      return;
    }
    if (part === 'LECTURER_LAPTOP') {
      soundEngine.playKeyPress();
      this.exitPointerLock();
      lab.setLecturerModal('LAPTOP');
      return;
    }
    if (part === 'ATTENDANCE_BOOK') {
      soundEngine.playKeyPress();
      this.exitPointerLock();
      lab.setLecturerModal('ATTENDANCE');
      return;
    }
    if (part === 'WHITEBOARD') {
      lab.focusWhiteboard();
      return;
    }
    if (!pcId) return;
    const occupant = getRemoteWorkstationOccupant(pcId);
    if (occupant) {
      soundEngine.playKeyPress();
      lab.spectateWorkstation(pcId);
      return;
    }
    const store = getWorkstationStore(pcId).getState();

    if (part === 'DESK_USB') {
      const usb = store.disks.find((d) => d.isRemovable);
      if (usb && !usb.attached) {
        soundEngine.playUsbAction(true);
        lab.pickupUsb(pcId);
      }
      return;
    }

    if (part === 'DESK_USB_DROP') {
      if (lab.heldUsbPcId !== null) {
        soundEngine.playUsbAction(false);
        lab.clearHeldUsb();
      }
      return;
    }

    if (part === 'MONITOR_POWER_BUTTON') {
      if (!lab.mainPowerOn && !store.monitorPoweredOn) {
        soundEngine.playDoorLocked();
        return;
      }
      soundEngine.playPowerClick(!store.monitorPoweredOn);
      store.toggleMonitorPower();
      return;
    }
    if (part === 'POWER_BUTTON') {
      if (store.state === 'OFF') {
        if (!lab.mainPowerOn) {
          soundEngine.playDoorLocked();
          return;
        }
        soundEngine.playPowerClick(true);
        store.powerOn();
      } else {
        soundEngine.playPowerClick(false);
        store.forcePowerOff();
      }
      return;
    }
    if (part === 'RESET_BUTTON') {
      if (!lab.mainPowerOn) {
        soundEngine.playDoorLocked();
        return;
      }
      soundEngine.playRestartRelay();
      store.rebootToBiosPost();
      return;
    }
    if (part === 'USB_PORT') {
      const usb = store.disks.find((d) => d.isRemovable);
      if (!usb) return;
      if (usb.attached) {
        soundEngine.playUsbAction(false);
        store.setDiskAttached(usb.key, false);
        if (lab.heldUsbPcId === null && lab.heldCabinetItem === null) {
          lab.pickupUsb(pcId);
        }
      } else if (lab.heldUsbPcId !== null || lab.heldCabinetItem === 'SPARE_USB') {
        soundEngine.playUsbAction(true);
        store.setDiskAttached(usb.key, true);
        if (lab.heldUsbPcId !== null) {
          lab.clearHeldUsb();
        } else {
          lab.consumeHeldCabinetItem();
          broadcastCurrentRoomEnvironment();
        }
        this.plugAnimUntilMs = performance.now() + 180;
      } else {
        soundEngine.playKeyPress();
      }
      return;
    }
    lab.focusWorkstation(pcId);
  }

  private triggerHeldAcRemotePulse(): void {
    const now = performance.now();
    this.acRemotePressUntilMs = now + 260;
    this.heldAcRemoteHandle?.triggerIrPulse(now);
  }

  private onAcRemotePulse = () => {
    this.triggerHeldAcRemotePulse();
  };

  private onWheel = (e: WheelEvent) => {
    if (usePool.getState().table) return;
    if (useFuelStore.getState().service) return;
    const lab = useLabStore.getState();
    const inTextInput = isTypingInTextField(document.activeElement);
    if (
      inTextInput ||
      lab.locatorOpen ||
      lab.hardwareModalOpen ||
      lab.projectorModalOpen ||
      lab.acModalOpen ||
      lab.serverCiscoModalOpen ||
      lab.utpOpen ||
      lab.betuahDjModalOpen ||
      lab.betuahCashierModalOpen ||
      lab.betuahFridgeModalOpen ||
      lab.betuahOrderSlipModalOpen ||
      lab.betuahTvModalOpen ||
      lab.chatOpen ||
      lab.lecturerModal !== null
    ) {
      return;
    }
    if (Math.abs(e.deltaY) < 1) return;

    // 1. Existing handheld AC remote temperature scroll takes priority when holding AC remote
    if (lab.interactionMode === 'ROAMING' && lab.heldAcRemote) {
      e.preventDefault();
      if (!lab.mainPowerOn) {
        soundEngine.playDoorLocked();
        return;
      }
      const delta = e.deltaY < 0 ? 1 : -1;
      const nextTemp = Math.min(28, Math.max(16, lab.acTemperature + delta));
      if (!lab.acPoweredOn) {
        lab.setAcPoweredOn(true);
      }
      if (nextTemp !== lab.acTemperature) {
        lab.setAcTemperature(nextTemp);
      }
      soundEngine.playAcBeep();
      this.triggerHeldAcRemotePulse();
      broadcastCurrentRoomEnvironment();
      return;
    }

    // 2. Third-Person Camera zoom in/out with mouse wheel
    if (
      lab.cameraMode === 'TPP' &&
      (lab.interactionMode === 'ROAMING' ||
        lab.interactionMode === 'BETUAH_SEAT' ||
        lab.interactionMode === 'KOST_SLEEP')
    ) {
      e.preventDefault();
      const zoomDelta = e.deltaY > 0 ? 0.25 : -0.25;
      lab.adjustTppDistance(zoomDelta);
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (usePool.getState().table) return;
    if (useFuelStore.getState().service) return;
    const lab = useLabStore.getState();
    if (
      lab.locatorOpen ||
      lab.hardwareModalOpen ||
      lab.projectorModalOpen ||
      lab.acModalOpen ||
      lab.serverCiscoModalOpen ||
      lab.utpOpen ||
      lab.betuahDjModalOpen ||
      lab.betuahCashierModalOpen ||
      lab.betuahFridgeModalOpen ||
      lab.betuahOrderSlipModalOpen ||
      lab.betuahTvModalOpen ||
      lab.chatOpen ||
      lab.lecturerModal !== null
    ) {
      return;
    }

    const inTextInput = isTypingInTextField(document.activeElement);

    const code = e.code;
    if (!inTextInput && !e.ctrlKey && !e.metaKey && !e.altKey && !lab.playerWasted &&
        lab.interactionMode==='ROAMING' && !this.activeBike && !this.activeCar &&
        !this.seatRequest && inCab(this.playerPos)) {
      if (/^(Digit|Numpad)[1-4]$/.test(code)) {
        e.preventDefault();
        if (!e.repeat) this.pressLiftButton({button:Number(code.slice(-1)) as ForklikFloor});
        return;
      }
      if (code==='Space') { e.preventDefault(); return; }
    }
    if (this.seatRequest && !inTextInput) {
      if (code === 'KeyE' && !e.repeat) {
        e.preventDefault();
        this.togglePassenger();
      }
      return;
    }
    if (code === 'KeyF' && !inTextInput && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey &&
        lab.interactionMode === 'ROAMING' && !lab.playerWasted && (this.activeBike || this.activeCar) &&
        useFuelStore.getState().open()) {
      e.preventDefault();
      soundEngine.playKeyPress();
      return;
    }
    if (
      code === 'KeyC' &&
      !inTextInput &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      (lab.interactionMode === 'ROAMING' ||
        lab.interactionMode === 'BETUAH_SEAT' ||
        lab.interactionMode === 'KOST_SLEEP')
    ) {
      e.preventDefault();
      soundEngine.playKeyPress();
      lab.toggleCameraMode();
      return;
    }
    if (
      code === 'KeyG' &&
      !inTextInput &&
      (lab.interactionMode === 'ROAMING' ||
        lab.interactionMode === 'BETUAH_SEAT' ||
        (lab.interactionMode === 'WORKSTATION' && !lab.isFocusMode && !lab.isSpectating))
    ) {
      if (lab.heldBetuahOrderSlip !== null && (lab.interactionMode === 'ROAMING' || lab.interactionMode === 'BETUAH_SEAT')) {
        e.preventDefault();
        soundEngine.playKeyPress();
        lab.discardBetuahOrderSlip();
      } else if (lab.heldBetuahFood !== null && (lab.interactionMode === 'ROAMING' || lab.interactionMode === 'BETUAH_SEAT')) {
        e.preventDefault();
        this.placeOrDropHeldBetuahFood();
      } else if (lab.heldUsbPcId !== null) {
        e.preventDefault();
        soundEngine.playUsbAction(false);
        lab.clearHeldUsb();
      } else if (lab.heldCabinetItem !== null && lab.interactionMode === 'ROAMING') {
        e.preventDefault();
        soundEngine.playCabinetDoor(false);
        lab.returnCabinetItem();
        broadcastCurrentRoomEnvironment();
      } else if (lab.heldAcRemote && lab.interactionMode === 'ROAMING') {
        e.preventDefault();
        soundEngine.playCabinetDoor(false);
        lab.returnAcRemote();
      }
      return;
    }

    if (
      !inTextInput &&
      lab.heldBetuahOrderSlip !== null &&
      code === 'KeyF' &&
      (lab.interactionMode === 'ROAMING' || lab.interactionMode === 'BETUAH_SEAT')
    ) {
      e.preventDefault();
      soundEngine.playKeyPress();
      this.exitPointerLock();
      this.clearMovementKeys();
      lab.setBetuahOrderSlipModalOpen(true);
      return;
    }

    if (
      !inTextInput &&
      lab.heldBetuahFood !== null &&
      (lab.interactionMode === 'ROAMING' || lab.interactionMode === 'BETUAH_SEAT')
    ) {
      if (code === 'KeyF' && !lab.heldAcRemote) {
        e.preventDefault();
        this.eatHeldBetuahFood();
        return;
      }
      if (code === 'KeyQ') {
        e.preventDefault();
        this.tossHeldBetuahFood();
        return;
      }
    }

    if (lab.interactionMode === 'WHITEBOARD') {
      if (code === 'Digit1') {
        lab.setWhiteboardColor('#111827');
      } else if (code === 'Digit2') {
        lab.setWhiteboardColor('#1d4ed8');
      } else if (code === 'Digit3') {
        lab.setWhiteboardColor('#dc2626');
      } else if (code === 'Digit4') {
        lab.setWhiteboardColor('#15803d');
      } else if (code === 'Digit5' || code === 'KeyE') {
        lab.setWhiteboardTool('ERASER');
      }
      return;
    }

    if (lab.interactionMode === 'BETUAH_SEAT') {
      if (inTextInput) return;
      if (code === 'KeyF' && lab.heldBetuahFood === null && lab.placedBetuahFoods.length > 0) {
        const localCam = worldToBetuah(
          this.camera.position.x,
          this.camera.position.y,
          this.camera.position.z
        );
        let nearest: PlacedBetuahFoodItem | null = null;
        let bestDist = 2.2;
        for (const p of lab.placedBetuahFoods) {
          const d = Math.hypot(p.x - localCam.x, p.z - localCam.z);
          if (d < bestDist) {
            bestDist = d;
            nearest = p;
          }
        }
        if (nearest) {
          e.preventDefault();
          const spec = getBetuahMenuItem(nearest.item);
          soundEngine.playEatSip(Boolean(spec?.isDrink));
          lab.eatPlacedBetuahFood(nearest.id);
          return;
        }
      }
      const emoteByDigit: Record<string, PlayerEmoteId> = {
        Digit1: 'RAISE_HAND',
        Digit2: 'WAVE',
        Digit3: 'DANCE',
        Digit4: 'SIT_CHILL',
      };
      const digitEmote = !e.ctrlKey && !e.metaKey && !e.altKey ? emoteByDigit[code] : undefined;
      if (digitEmote) {
        e.preventDefault();
        soundEngine.playKeyPress();
        lab.toggleEmote(digitEmote);
        const nextEmote = useLabStore.getState().activeEmote;
        multiplayerService.forceBroadcastPlayerState({
          position: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
          rotation: { yaw: lab.betuahSeatPose?.yaw ?? this.yaw, pitch: this.pitch },
          animation_state: 'seated',
          seated_pc_id: null,
          emote: nextEmote,
        });
        return;
      }
      if (lab.activeLocation === 'BETUAH' && lab.betuahFloor === 2) {
        if (code === 'KeyN') {
          e.preventDefault();
          soundEngine.playAcBeep();
          lab.nextBetuahTvChannel();
          broadcastCurrentRoomEnvironment();
          return;
        }
        if (code === 'KeyP') {
          e.preventDefault();
          soundEngine.playAcBeep();
          lab.prevBetuahTvChannel();
          broadcastCurrentRoomEnvironment();
          return;
        }
        if (code === 'KeyM' && lab.betuahTvPoweredOn) {
          e.preventDefault();
          soundEngine.playAcBeep();
          lab.setBetuahTvMuted(!lab.betuahTvMuted);
          return;
        }
      }
      if (
        code === 'KeyE' ||
        code === 'Space' ||
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
        soundEngine.playKeyPress();
        lab.leaveBetuahSeat();
      }
      return;
    }

    if (lab.interactionMode === 'KOST_SLEEP') {
      if (inTextInput) return;
      if (
        code === 'KeyE' ||
        code === 'Space' ||
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
        soundEngine.playKeyPress();
        lab.leaveKostBed();
      }
      return;
    }

    if (lab.interactionMode !== 'ROAMING' || inTextInput || lab.playerWasted) {
      return;
    }

    if (this.activeCar) {
      if (code === 'KeyE' && !e.repeat) {
        e.preventDefault();
        this.dismountCar();
        return;
      }
      if (code === 'KeyR' && !e.repeat) {
        e.preventDefault();
        this.repairActiveCar();
        return;
      }
      if (code === 'KeyH' && !e.repeat) {
        e.preventDefault();
        soundEngine.playCarHorn();
        const nowMs = performance.now();
        const hornReaction = this.courtyardHandle?.notifyNpcHorn?.(this.playerPos, nowMs);
        if (hornReaction) {
          this.playSpatialNpcVoice(hornReaction, 'direct');
        }
        return;
      }
      if (code === 'Space') {
        e.preventDefault();
        this.keys.add(code);
        return;
      }
    }

    if (this.activeBike) {
      if (code === 'KeyE' && !e.repeat) {
        e.preventDefault();
        this.dismountMotorcycle();
        return;
      }
      if (code === 'KeyH' && !e.repeat) {
        e.preventDefault();
        soundEngine.playBikeHorn();
        const nowMs = performance.now();
        if (nowMs - this.lastBikeHornBroadcastMs >= 250) {
          this.lastBikeHornBroadcastMs = nowMs;
          multiplayerService.broadcastBikeHorn({
            x: this.playerPos.x,
            y: this.playerPos.y,
            z: this.playerPos.z,
          });
        }
        const hornReaction = this.courtyardHandle?.notifyNpcHorn?.(this.playerPos, nowMs);
        if (hornReaction) {
          this.playSpatialNpcVoice(hornReaction, 'direct');
        }
        return;
      }
      if (code === 'Space') {
        e.preventDefault();
        this.keys.add(code);
        return;
      }
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (code === 'Digit1' || code === 'Digit2' || code === 'Digit3' || code === 'Digit4')
      ) {
        return;
      }
      this.keys.add(code);
      return;
    }

    if (code === 'Space' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (this.ragdollTimerSec > 0) return;
      if (lab.activeEmote === 'SIT_CHILL') {
        lab.setActiveEmote(null);
      }
      const groundSpd = Math.hypot(this.lastGroundVelX, this.lastGroundVelZ);
      requestPlayerJump(this.jumpState, false, groundSpd);
      return;
    }

    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const matchedEmote = PLAYER_EMOTES.find((item) => `Digit${item.key}` === code);
      if (matchedEmote) {
        e.preventDefault();
        soundEngine.playKeyPress();
        lab.toggleEmote(matchedEmote.id);
        const nextEmote = useLabStore.getState().activeEmote;
        multiplayerService.forceBroadcastPlayerState({
          position: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
          rotation: { yaw: this.yaw, pitch: this.pitch },
          animation_state: 'idle',
          seated_pc_id: null,
          emote: nextEmote,
        });
        return;
      }
    }

    if (code === 'KeyE') {
      e.preventDefault();
      const target = lab.hoveredTarget;
      if (e.repeat && (target?.part === 'FORKLIK' || target?.part === 'PASSENGER')) return;
      if (target) {
        this.triggerHardwarePartAction(target.pcId, target.part);
      }
      return;
    }

    if (code === 'KeyB' && lab.nearExitPortal && !inTextInput) {
      e.preventDefault();
      soundEngine.playPortalWarp();
      lab.teleportToLocation(lab.activeLocation === 'LAB' ? 'BETUAH' : 'LAB');
      return;
    }

    if (
      lab.activeLocation === 'BETUAH' &&
      !inTextInput &&
      (lab.betuahFloor === 2 || lab.hoveredTarget?.part === 'BETUAH_TV')
    ) {
      if (code === 'KeyN') {
        e.preventDefault();
        soundEngine.playAcBeep();
        lab.nextBetuahTvChannel();
        broadcastCurrentRoomEnvironment();
        return;
      }
      if (code === 'KeyP') {
        e.preventDefault();
        soundEngine.playAcBeep();
        lab.prevBetuahTvChannel();
        broadcastCurrentRoomEnvironment();
        return;
      }
      if (code === 'KeyM' && lab.betuahTvPoweredOn) {
        e.preventDefault();
        soundEngine.playAcBeep();
        lab.setBetuahTvMuted(!lab.betuahTvMuted);
        return;
      }
    }

    if (code === 'KeyR' && lab.heldAcRemote && !inTextInput) {
      e.preventDefault();
      if (!lab.mainPowerOn) {
        soundEngine.playDoorLocked();
        return;
      }
      const nextAcOn = !lab.acPoweredOn;
      soundEngine.playAcBeep();
      lab.setAcPoweredOn(nextAcOn);
      this.triggerHeldAcRemotePulse();
      broadcastCurrentRoomEnvironment();
      return;
    }

    if (code === 'KeyF' && lab.heldAcRemote && !inTextInput) {
      e.preventDefault();
      if (!lab.mainPowerOn) {
        soundEngine.playDoorLocked();
        return;
      }
      const nextSwing = !lab.acSwingOn;
      soundEngine.playAcBeep();
      lab.setAcSwingOn(nextSwing);
      this.triggerHeldAcRemotePulse();
      broadcastCurrentRoomEnvironment();
      return;
    }

    if (
      code === 'KeyF' &&
      !e.repeat &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !inTextInput &&
      !lab.heldAcRemote &&
      lab.heldBetuahFood === null &&
      lab.heldBetuahOrderSlip === null &&
      !this.activeBike
    ) {
      e.preventDefault();
      this.triggerMeleePunch();
      return;
    }

    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'Space') {
      releasePlayerJump(this.jumpState);
    }
  };

  public triggerVirtualJump(): void {
    if (this.seatRequest) return;
    const lab = useLabStore.getState();
    if (
      lab.interactionMode !== 'ROAMING' ||
      lab.playerWasted ||
      this.activeCar ||
      this.activeBike ||
      this.ragdollTimerSec > 0
    ) {
      return;
    }
    if (lab.activeEmote === 'SIT_CHILL') {
      lab.setActiveEmote(null);
    }
    const groundSpd = Math.hypot(this.lastGroundVelX, this.lastGroundVelZ);
    requestPlayerJump(this.jumpState, false, groundSpd);
  }

  private pushPerfLog(level: PerfLogLevel, tag: string, message: string): void {
    if (!this.perfProfilerEnabled && !this.perfHudEl) return;
    this.perfLogSeq += 1;
    this.perfLogs.push({
      id: this.perfLogSeq,
      timeStr: formatPerfTimestamp(),
      level,
      tag,
      message,
    });
    if (this.perfLogs.length > 80) {
      this.perfLogs.splice(0, this.perfLogs.length - 80);
    }
  }

  public setPerfProfilerEnabled(enabled: boolean): void {
    if (this.perfProfilerEnabled === enabled) return;
    this.perfProfilerEnabled = enabled;
    if (this.webglRenderer) {
      this.webglRenderer.info.autoReset = !(enabled || Boolean(this.perfHudEl));
    }
    if (enabled) {
      this.pushPerfLog('INFO', 'PROFILER', `Perf stats aktif (init scene: ${this.initSceneMs.toFixed(0)}ms)`);
      this.forcePerfSceneScan();
    }
  }

  public clearPerfLogs(): void {
    this.perfLogs = [];
  }

  public forcePerfSceneScan(): PerfHeavyGroupEntry[] {
    const groups = scanHeaviestSceneGroups(
      [
        { label: 'LabRoom', object: this.roomHandle?.group },
        { label: 'Workstations', object: this.workstations?.group },
        { label: 'Courtyard', object: this.courtyardHandle?.group },
        { label: 'WarmindoBetuah', object: this.betuahHandle?.group },
      ],
      6,
      this.camera
    );
    this.perfHeavyGroups = groups;
    this.lastPerfHeavyScanMs = performance.now();
    return groups;
  }

  public getPerfSnapshot(): PerfSnapshot {
    const n = this.perfRingCount;
    let avgFrameMs = this.perfLastFrameMs;
    let p95FrameMs = this.perfLastFrameMs;
    let low1PctFps = 1000 / Math.max(0.1, this.perfLastFrameMs);
    let avgCpuMs = this.perfLastPhases.totalCpuMs;
    const frameHistory: number[] = [];

    if (n > 0) {
      const sorted: number[] = [];
      let sumFt = 0;
      let sumCpu = 0;
      for (let i = 0; i < n; i += 1) {
        const ft = this.perfFrameRing[i];
        sorted.push(ft);
        sumFt += ft;
        sumCpu += this.perfCpuRing[i];
      }
      sorted.sort((a, b) => a - b);
      avgFrameMs = sumFt / n;
      avgCpuMs = sumCpu / n;
      p95FrameMs = sorted[Math.min(n - 1, Math.floor(n * 0.95))];
      const p99FrameMs = sorted[Math.min(n - 1, Math.floor(n * 0.99))];
      low1PctFps = 1000 / Math.max(0.1, p99FrameMs);

      const historyLen = Math.min(n, 60);
      for (let i = 0; i < historyLen; i += 1) {
        const ringPos =
          (this.perfRingIdx - historyLen + i + this.perfFrameRing.length) %
          this.perfFrameRing.length;
        frameHistory.push(this.perfFrameRing[ringPos]);
      }
    }

    const fps = 1000 / Math.max(0.1, avgFrameMs);
    const info = this.webglRenderer?.info;
    const calls = info?.render.calls ?? 0;
    const triangles = info?.render.triangles ?? 0;
    const diag = classifyPerfBottleneck({
      avgFrameMs,
      totalCpuMs: avgCpuMs,
      calls,
      triangles,
    });
    const memInfo = (
      performance as unknown as {
        memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
      }
    ).memory;
    const lab = useLabStore.getState();
    const dagoZone = this.courtyardHandle?.group.getObjectByName('DagoStreetCullZone');
    const kampusInnerZone = this.courtyardHandle?.group.getObjectByName('KampusDagoInnerCullZone');
    const kampusExterior = this.courtyardHandle?.group.getObjectByName('KampusDagoExterior');
    const zones: PerfZoneStatus[] = [
      {
        name: 'Lab + 36 PC',
        visible: Boolean(this.roomHandle?.group.visible && this.roomHandle.isGeometryVisible()),
      },
      {
        name: 'Kampus Dago',
        visible: Boolean(this.courtyardHandle?.group.visible && (kampusInnerZone?.visible || kampusExterior?.visible)),
        detail: kampusExterior?.visible ? 'Eksterior LOD' : undefined,
      },
      {
        name: 'Jl. Dipati Ukur',
        visible: Boolean(dagoZone ? dagoZone.visible : this.courtyardHandle?.group.visible),
      },
      {
        name: 'Warmindo Betuah',
        // Distance culling hides Betuah's children via setGeometryVisible; the root group itself stays visible.
        visible: Boolean(this.betuahHandle?.group.visible && this.betuahHandle.isGeometryVisible()),
        detail: this.betuahHandle
          ? this.perfBetuahBuildMs !== null
            ? `${this.perfBetuahBuildMs.toFixed(0)}ms`
            : undefined
          : 'belum dimuat',
      },
    ];

    return {
      enabled: this.perfProfilerEnabled,
      initSceneMs: this.initSceneMs,
      fps,
      low1PctFps,
      avgFrameMs,
      p95FrameMs,
      lastFrameMs: this.perfLastFrameMs,
      frameHistory,
      bottleneck: diag.kind,
      bottleneckReason: diag.reason,
      phases: { ...this.perfLastPhases },
      render: {
        calls,
        triangles,
        geometries: info?.memory.geometries ?? 0,
        textures: info?.memory.textures ?? 0,
        programs: info?.programs?.length ?? 0,
        shadowUpdatesPerSec: this.perfShadowUpdatesPerSec,
      },
      memory: {
        heapUsedMb: memInfo ? memInfo.usedJSHeapSize / 1048576 : null,
        heapLimitMb: memInfo ? memInfo.jsHeapSizeLimit / 1048576 : null,
      },
      viewport: {
        width: this.webglRenderer?.domElement.width ?? this.container.clientWidth,
        height: this.webglRenderer?.domElement.height ?? this.container.clientHeight,
        pixelRatio: this.webglRenderer?.getPixelRatio() ?? 1,
        quality: lab.graphicsQuality,
        postProcessBypassed: this.perfLastBypassPost,
      },
      player: {
        x: this.playerPos.x,
        y: this.playerPos.y,
        z: this.playerPos.z,
        location: lab.activeLocation,
      },
      zones,
      heavyGroups: this.perfHeavyGroups,
      logs: this.perfLogs.slice(),
    };
  }

  private ensureBetuahBuilt(): void {
    if (this.betuahHandle || this.disposed) return;
    const t0 = performance.now();
    this.betuahHandle = buildBetuahVenue(this.scene, { embeddedInMainWorld: true });
    this.perfBetuahBuildMs = performance.now() - t0;
    this.pushPerfLog(
      'INFO',
      'ZONE',
      `Warmindo Betuah 3D dibangun dalam ${this.perfBetuahBuildMs.toFixed(0)}ms`
    );
    this.betuahHandle.group.position.set(
      BETUAH_WORLD_ANCHOR.x,
      BETUAH_WORLD_ANCHOR.y,
      BETUAH_WORLD_ANCHOR.z + BETUAH_ORIGIN.x
    );
    this.betuahHandle.group.rotation.y = BETUAH_WORLD_ROT_Y;
    if (!this.betuahPlacedFoodGroup) {
      this.betuahPlacedFoodGroup = new THREE.Group();
      this.betuahPlacedFoodGroup.name = 'BetuahPlacedFoodGroup';
    }
    this.betuahHandle.group.add(this.betuahPlacedFoodGroup);
    this.reconcileSyncedWorldBikes();
    this.reconcileSyncedWorldCars();
  }

  private applyRenderDistance(distance: number, inClub = false): void {
    const clamped = Math.max(50, Math.min(200, Math.round(distance)));
    if (!(this.scene.fog instanceof THREE.Fog)) {
      this.scene.fog = new THREE.Fog(0xb8cadc, clamped * 0.55, clamped * 1.48);
    }
    if (inClub) {
      this.scene.fog.color.setHex(0x07080d);
      this.scene.fog.near = 4;
      this.scene.fog.far = 42;
    } else {
      this.scene.fog.near = clamped * 0.55;
      this.scene.fog.far = clamped * 1.48;
    }
    const quality = useLabStore.getState().graphicsQuality;
    const qualityFarCap = quality === 'LOW' ? 220 : quality === 'MEDIUM' ? 320 : 560;
    const desiredFar = inClub ? 85 : Math.max(190, Math.min(qualityFarCap, clamped * 2.1 + 40));
    if (Math.abs(this.camera.far - desiredFar) > 1) {
      this.camera.far = desiredFar;
      this.camera.updateProjectionMatrix();
    }
  }

  private syncLabInteriorVisibility(location: WorldLocation, force = false): void {
    const visible = location === 'LAB' &&
      shouldShowLabInterior(this.playerPos.x, this.playerPos.z, this.labInteriorVisible);
    if (!force && visible === this.labInteriorVisible) return;
    const changed = visible !== this.labInteriorVisible;
    this.labInteriorVisible = visible;
    this.roomHandle?.setGeometryVisible(visible);
    if (this.workstations) this.workstations.group.visible = visible;
    if (!visible) {
      if (this.projectorCssObject) this.projectorCssObject.visible = false;
      if (this.projectorCutoutMesh) this.projectorCutoutMesh.visible = false;
      if (this.projectorCssRenderer && !this.betuahTvCssObject?.visible) {
        this.projectorCssRenderer.domElement.style.visibility = 'hidden';
      }
      this.lastProjectorVisible = false;
      this.lastProjCamKey = '';
    }
    if (changed) {
      this.shadowDirty = true;
      this.pushPerfLog('INFO', 'CULL', visible ? 'Lab Interior + 36 PC aktif kembali'
        : 'Lab Interior + 36 PC dilepas (jauh dari pintu Lab)');
    }
  }

  private applyLocationVisibility(location: WorldLocation): void {
    const inBetuah = location === 'BETUAH';
    if (inBetuah || this.playerPos.z < -125) {
      this.ensureBetuahBuilt();
    }
    this.syncLabInteriorVisibility(location, true);
    // Seamless unified world: NEVER hide the campus/Dipati Ukur courtyard!
    if (this.courtyardHandle) {
      this.courtyardHandle.group.visible = true;
    }
    const curRenderDistance = useLabStore.getState().renderDistance;
    if (this.betuahHandle) {
      const betuahDist = Math.hypot(
        this.playerPos.x - BETUAH_WORLD_ANCHOR.x,
        this.playerPos.z - BETUAH_WORLD_ANCHOR.z
      );
      const betuahShowDist = Math.max(85, curRenderDistance + 14);
      this.betuahHandle.setGeometryVisible(inBetuah || betuahDist < betuahShowDist);
    }
    if (!inBetuah) {
      if (this.betuahTvCssObject) {
        this.betuahTvCssObject.visible = false;
      }
      if (this.betuahTvCutoutMesh) {
        this.betuahTvCutoutMesh.visible = false;
      }
    } else {
      if (this.projectorCssObject) {
        this.projectorCssObject.visible = false;
      }
      if (this.projectorCutoutMesh) {
        this.projectorCutoutMesh.visible = false;
      }
    }
    this.clubAmbienceActive = false;
    this.lastClubProximity = 0;
    this.camera.far = 720;
    this.camera.updateProjectionMatrix();
    this.scene.background = new THREE.Color(0x8cc8f8);
    this.applyRenderDistance(curRenderDistance, false);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setHex(0xb8cadc);
    }
    this.webglRenderer?.setClearColor(0x8cc8f8, 1);
    if (this.sceneEnvs) {
      this.scene.environment = inBetuah
        ? this.sceneEnvs.outdoorEnvMap
        : this.sceneEnvs.indoorEnvMap;
      this.scene.environmentIntensity = inBetuah ? 0.38 : 0.54;
    }
    this.postProcess?.setMode(inBetuah ? 'BETUAH' : 'LAB');
    if (this.webglRenderer) {
      this.webglRenderer.shadowMap.autoUpdate = false;
      this.webglRenderer.shadowMap.needsUpdate = true;
      this.shadowDirty = true;
      this.webglRenderer.toneMappingExposure = 1.04;
    }
  }

  private syncPlayerToLocation(location: WorldLocation): void {
    if (this.activeBike) {
      this.dismountMotorcycle({ immediate: true });
    }
    if (this.activeCar) {
      this.dismountCar();
    }
    const betuahWorldSpawn = betuahToWorld(
      BETUAH_SPAWN_POSE.x,
      BETUAH_SPAWN_POSE.y,
      BETUAH_SPAWN_POSE.z
    );
    const targetPose =
      location === 'BETUAH'
        ? {
            x: betuahWorldSpawn.x,
            y: betuahWorldSpawn.y,
            z: betuahWorldSpawn.z,
            yaw: BETUAH_SPAWN_POSE.yaw + BETUAH_WORLD_ROT_Y,
            pitch: BETUAH_SPAWN_POSE.pitch,
          }
        : LAB_RETURN_POSE;
    const now = performance.now();
    this.portalTeleportCooldownUntilMs = now + 1400;
    this.portalWarpKickUntilMs = now + 480;
    this.keys.clear();
    this.clearVirtualMove();
    this.focusTransition = null;
    this.isFlatFocusActive = false;
    this.playerPos.set(targetPose.x, targetPose.y, targetPose.z);
    useLabStore
      .getState()
      .setPlayerInLabRoom(
        location === 'LAB' && isInsideLabRoom(targetPose.x, targetPose.z)
      );
    this.yaw = targetPose.yaw;
    this.pitch = targetPose.pitch;
    this.localAvatarYaw = targetPose.yaw;
    this.verticalVelocity = 0;
    this.jumpOffsetY = 0;
    this.isAirborne = false;
    this.resetRagdollState();
    const labSnap = useLabStore.getState();
    this.tppCamera.snap(this.playerPos, this.yaw, this.pitch, labSnap.cameraMode, labSnap.tppDistance);
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.applyLocationVisibility(location);
    multiplayerService.forceBroadcastPlayerState({
      position: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
      rotation: { yaw: this.yaw, pitch: this.pitch },
      animation_state: 'idle',
      seated_pc_id: null,
    });
  }

  private contactSync(vehicle: string) {
    return {id:useMultiplayerStore.getState().playerId, vehicle,
      incoming:multiplayerService.takeRideImpact(), send:multiplayerService.sendRideImpact};
  }

  private togglePassenger(): void {
    const lab = useLabStore.getState();
    if (this.seatRequest) {
      const driver = this.rideDriver;
      if (!driver || this.reParkedCars.some(c => c.id === this.seatRequest?.vehicleId) ||
          Math.abs((driver.car ?? driver.bike)!.speed) <= BOARD_SPEED) this.leaveRide();
      return;
    }
    if (lab.playerWasted || this.isAirborne || this.activeCar || this.activeBike ||
        lab.interactionMode !== 'ROAMING' || this.ragdollTimerSec > 0) return;
    const mp = useMultiplayerStore.getState();
    const driver = nearestRide(mp.remoteStates, this.playerPos, Date.now());
    if (!driver || mp.connectionState !== 'connected') return;
    this.clearMovementKeys();
    lab.setActiveEmote(null);
    this.seatRequest = { driverId:driver.player_id, vehicleId:vehicleId(driver)! };
    this.requestUntil = Date.now()+3000;
  }

  private leaveRide(): void {
    const lab = useLabStore.getState();
    if (this.rideDriver && lab.activeLocation === 'LAB' && lab.interactionMode === 'ROAMING') {
      const {x,y,z} = this.playerPos;
      const yaw = this.localAvatarYaw + Math.PI;
      const ground = y - PLAYER_EYE_HEIGHT;
      const fallbackX = x + Math.cos(yaw)*1.85, fallbackZ = z - Math.sin(yaw)*1.85;
      const spot = this.rideDriver.car
        ? findSafeCarDismountPosition(x,z,yaw,fallbackX,fallbackZ,lab.glassDoorOpen,lab.courtyardWcDoorsOpen,
            ground,new Set(getTakenCarColliderIds()))
        : findSafeDismountPosition(x,z,yaw,fallbackX,fallbackZ,lab.glassDoorOpen,lab.courtyardWcDoorsOpen,ground);
      this.playerPos.set(spot.x,getCourtyardGroundY(spot.x,spot.z,ground)+PLAYER_EYE_HEIGHT,spot.z);
    }
    this.rideDriver = undefined;
    this.seatRequest = undefined;
    this.clearMovementKeys();
    lab.setHoveredTarget(null);
  }

  private updatePassenger(dtSec: number): boolean {
    const request = this.seatRequest;
    if (!request) return false;
    const lab = useLabStore.getState(), mp = useMultiplayerStore.getState();
    const now = Date.now();
    if (lab.playerWasted || this.ragdollTimerSec > 0 || this.activeCar || this.activeBike ||
        lab.interactionMode !== 'ROAMING' || lab.activeLocation !== 'LAB' || mp.connectionState !== 'connected') {
      this.leaveRide();
      return false;
    }
    let driver = mp.remoteStates[request.driverId];
    if (request.seatedCar && (driver?.car?.worldCarId !== request.vehicleId ||
        !driver.passengers?.includes(mp.playerId) || !liveDriver(driver, now))) {
      const parked = this.reParkedCars.find(c => c.id === request.vehicleId);
      if (parked) {
        this.requestUntil = now + 2500;
        this.playerPos.set(parked.x, parked.y + PLAYER_EYE_HEIGHT, parked.z);
        this.localAvatarYaw = parked.yaw;
        return this.updateRideCamera(dtSec, true, true);
      }
      // PARK, MOUNT and player poses travel in separate realtime messages.
      for (const id in mp.remoteStates) {
        const peer = mp.remoteStates[id];
        if (peer.car?.worldCarId === request.vehicleId && liveDriver(peer, now) &&
            peer.passengers?.includes(mp.playerId)) {
          this.seatRequest = { ...request, driverId:id };
          driver = peer;
          break;
        }
      }
    }
    if (!liveDriver(driver, now) || vehicleId(driver) !== request.vehicleId ||
        (request.seatedCar && !driver.passengers?.includes(mp.playerId))) {
      if (request.seatedCar && now < this.requestUntil) return this.updateRideCamera(dtSec, true, false);
      this.leaveRide();
      return false;
    }
    if (!driver.passengers?.includes(mp.playerId)) {
      if (this.rideDriver || now > this.requestUntil) {
        this.leaveRide();
        return false;
      }
      lab.setHoveredTarget({pcId:null,part:'PASSENGER',actionHint:'[Klik / E] Batalkan nebeng'});
      return true;
    }
    if (driver.car && !request.seatedCar) this.seatRequest = { ...request, seatedCar:true };
    this.requestUntil = now + 2500;
    const pose = this.remoteAvatars?.ridePose(driver.player_id, dtSec);
    const yaw = pose?.yaw ?? driver.rotation.yaw;
    if (!this.rideDriver) { this.yaw = yaw; this.pitch = -.17; }
    else this.yaw += yaw - this.localAvatarYaw;
    this.rideDriver = driver;
    this.localAvatarYaw = yaw;
    this.playerPos.copy(driver.position);
    if (pose) this.playerPos.set(pose.x,pose.y + PLAYER_EYE_HEIGHT,pose.z);
    return this.updateRideCamera(dtSec, !!driver.car, Math.abs((driver.car ?? driver.bike)!.speed) <= BOARD_SPEED);
  }

  private updateRideCamera(dtSec: number, car: boolean, stopped: boolean): boolean {
    const lab = useLabStore.getState();
    const cam = this.tppCamera.update({
      anchorPos:this.playerPos, yaw:this.yaw, pitch:this.pitch, roll:0, cameraMode:'TPP',
      tppDistance:Math.max(lab.tppDistance,car ? 5.5 : 3.5), tppHeight:lab.tppHeight,
      tppSmoothness:lab.tppSmoothness, dtSec,
      collision:{ location:lab.activeLocation, playerInLabRoom:false, glassDoorOpen:lab.glassDoorOpen,
        courtyardWcDoorsOpen:lab.courtyardWcDoorsOpen, betuahFloor:lab.betuahFloor, betuahInClub:lab.betuahInClub,
        betuahWcDoorOpen:lab.betuahWcDoorOpen, betuahClubDoorOpen:lab.betuahClubDoorOpen },
    });
    this.camera.position.copy(cam.position);
    this.camera.rotation.set(cam.pitch, cam.yaw, cam.roll, 'YXZ');
    this.lastTppShowLocalAvatar = cam.shouldShowLocalAvatar;
    this.lastTppHideFpViewmodel = true;
    this.lastTppEffectiveDist = cam.effectiveDistance;
    lab.setHoveredTarget(stopped ? {pcId:null,part:'PASSENGER',actionHint:'[Klik / E] Turun'} : null);
    return true;
  }

  private updateRoamingMovement(dtSec: number): void {
    if (usePool.getState().table) return;
    const {
      interactionMode,
      moveSpeed,
      playerWasted,
      locatorOpen,
      hardwareModalOpen,
      projectorModalOpen,
      acModalOpen,
      serverCiscoModalOpen,
      utpOpen,
      betuahDjModalOpen,
      betuahCashierModalOpen,
      betuahFridgeModalOpen,
      betuahOrderSlipModalOpen,
      betuahTvModalOpen,
      lecturerModal,
      glassDoorOpen,
      courtyardWcDoorsOpen,
      activeLocation,
      betuahWcDoorOpen,
      betuahClubDoorOpen,
    } = useLabStore.getState();
    if (
      interactionMode !== 'ROAMING' ||
      locatorOpen ||
      hardwareModalOpen ||
      projectorModalOpen ||
      acModalOpen ||
      serverCiscoModalOpen ||
      utpOpen ||
      betuahDjModalOpen ||
      betuahCashierModalOpen ||
      betuahFridgeModalOpen ||
      betuahOrderSlipModalOpen ||
      betuahTvModalOpen ||
      lecturerModal !== null
    )
      return;

    const vehicle = this.activeBike ?? this.activeCar;
    if (vehicle && this.fuel.update(dtSec, !this.activeBike?.transition &&
        !useLabStore.getState().playerWasted && Math.abs(vehicle.verticalVelocity) < 0.1)) {
      if (this.activeBike) {
        this.activeBike.visual.setLean(0);
        this.activeBike.visual.setPitch(this.activeBike.slopePitchX);
      }
      if (this.activeCar) this.activeCar.visual.updateEffects(dtSec, 0);
      return;
    }
    if (this.activeBike) {
      this.updateMotorcycleDriving(dtSec);
      return;
    }
    if (this.activeCar) {
      this.updateCarDriving(dtSec);
      return;
    }

    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

    if (this.bikeDamageCooldownSec > 0) {
      this.bikeDamageCooldownSec = Math.max(0, this.bikeDamageCooldownSec - dtSec);
    }
    if (this.localPunchTimerSec > 0) {
      this.localPunchTimerSec = Math.max(0, this.localPunchTimerSec - dtSec);
    }
    if (this.localHitRecoilSec > 0) {
      this.localHitRecoilSec = Math.max(0, this.localHitRecoilSec - dtSec);
    }
    if (Math.abs(this.meleeKnockVelX) > 0.01 || Math.abs(this.meleeKnockVelZ) > 0.01) {
      const knockDamp = Math.exp(-9.5 * dtSec);
      this.meleeKnockVelX *= knockDamp;
      this.meleeKnockVelZ *= knockDamp;
    } else {
      this.meleeKnockVelX = 0;
      this.meleeKnockVelZ = 0;
    }

    if (this.ragdollRecoveryGraceSec > 0) {
      this.ragdollRecoveryGraceSec = Math.max(0, this.ragdollRecoveryGraceSec - dtSec);
    }

    const ragdollSimDt = playerWasted ? dtSec * this.wastedSlowMoScale : dtSec;
    if (playerWasted && this.ragdollTimerSec <= 0) {
      this.ragdollTimerSec = 0.25;
    }
    const isRagdollActive = this.ragdollTimerSec > 0 || playerWasted;
    if (isRagdollActive) {
      this.ragdollTimerSec = playerWasted
        ? Math.max(0.25, this.ragdollTimerSec - ragdollSimDt)
        : Math.max(0, this.ragdollTimerSec - ragdollSimDt);
      if (!playerWasted && this.ragdollTimerSec === 0) {
        this.ragdollRecoveryGraceSec = 1.35;
      }
      this.ragdollImpactJolt = Math.max(0, this.ragdollImpactJolt - ragdollSimDt * 3.6);
      const groundSpeed = Math.hypot(this.ragdollVelX, this.ragdollVelZ);
      const groundDragRate = groundSpeed > 3.5 ? 5.4 : 7.6;
      const damp =
        this.jumpOffsetY <= 0.02
          ? Math.exp(-groundDragRate * ragdollSimDt)
          : Math.exp(-1.15 * ragdollSimDt);
      this.ragdollVelX *= damp;
      this.ragdollVelZ *= damp;
      if (this.isAirborne) {
        this.ragdollSpinAngle += this.ragdollSpinRate * ragdollSimDt;
        this.ragdollTumblePitch = THREE.MathUtils.clamp(
          this.ragdollTumblePitch + this.ragdollPitchRate * ragdollSimDt,
          -Math.PI * 0.56,
          Math.PI * 0.56
        );
        this.ragdollTumbleRoll += this.ragdollRollRate * ragdollSimDt;
      } else {
        this.ragdollSpinRate *= Math.exp(-6.5 * ragdollSimDt);
        this.ragdollSpinAngle += this.ragdollSpinRate * ragdollSimDt * 0.35;
        this.ragdollPitchRate *= Math.exp(-6.5 * ragdollSimDt);
        const liePitchTarget = this.ragdollFaceDown ? Math.PI * 0.47 : -Math.PI * 0.47;
        this.ragdollTumblePitch = THREE.MathUtils.lerp(
          this.ragdollTumblePitch,
          liePitchTarget,
          Math.min(1, ragdollSimDt * 8)
        );
        this.ragdollTumbleRoll *= Math.exp(-3.5 * ragdollSimDt);
      }
    }
    if (playerWasted) {
      this.yaw += dtSec * 0.14;
    }

    let forward = this.virtualForward;
    let strafe = this.virtualStrafe;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

    const inputLen = isRagdollActive ? 0 : Math.hypot(forward, strafe);
    let wishVelX = 0;
    let wishVelZ = 0;
    if (inputLen > 0.04) {
      if (useLabStore.getState().activeEmote === 'SIT_CHILL') {
        useLabStore.getState().setActiveEmote(null);
      }
      const clampedScale = inputLen > 1 ? 1 / inputLen : 1;
      const nf = forward * clampedScale;
      const ns = strafe * clampedScale;
      const sprint =
        this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint ? 1.65 : 1.0;
      const speed = 3.1 * moveSpeed * sprint;

      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      // Forward vector in Three.js YXZ is (-sinY, 0, -cosY); Right vector is (cosY, 0, -sinY)
      wishVelX = (-sinY * nf + cosY * ns) * speed;
      wishVelZ = (-cosY * nf - sinY * ns) * speed;
    }

    if (isRagdollActive) {
      this.airVelX = this.ragdollVelX;
      this.airVelZ = this.ragdollVelZ;
    } else if (!this.isAirborne) {
      this.lastGroundVelX = wishVelX;
      this.lastGroundVelZ = wishVelZ;
    } else {
      // Preserve real takeoff momentum in mid-air while allowing natural subtle air steering & drag
      const steerRate = inputLen > 0.04 ? 2.8 : 0.85;
      const blendAir = Math.min(1, dtSec * steerRate);
      this.airVelX = THREE.MathUtils.lerp(this.airVelX, wishVelX, blendAir);
      this.airVelZ = THREE.MathUtils.lerp(this.airVelZ, wishVelZ, blendAir);
    }

    const moveVelX = isRagdollActive
      ? this.ragdollVelX
      : (this.isAirborne ? this.airVelX : wishVelX) + this.meleeKnockVelX;
    const moveVelZ = isRagdollActive
      ? this.ragdollVelZ
      : (this.isAirborne ? this.airVelZ : wishVelZ) + this.meleeKnockVelZ;
    const dx = moveVelX * dtSec;
    const dz = moveVelZ * dtSec;

    if (Math.hypot(dx, dz) > 1e-5) {
      if (!isRagdollActive) {
        // Face camera direction while throwing a punch in TPP so fists strike forward cleanly
        const moveYaw = this.localPunchTimerSec > 0 ? this.yaw : Math.atan2(-dx, -dz);
        let diff = ((moveYaw - this.localAvatarYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        const turnRate = this.isAirborne ? 5.5 : 13;
        this.localAvatarYaw += diff * (1 - Math.exp(-turnRate * dtSec));
      }

      const inBetuahZone = isInsideSeamlessBetuahZone(this.playerPos.x, this.playerPos.z);
      if (!this.isAirborne && multiplayerService.lift.move(this.playerPos,dx,dz)) {
        // The moving floor supplies both position and collision in the cab.
      } else if (upstairs(this.playerPos)) {
        moveUpstairs(this.playerPos, dx, dz);
      } else if (inBetuahZone) {
        const localCur = worldToBetuah(this.playerPos.x, this.playerPos.y, this.playerPos.z);
        const resolvedLocal = resolveBetuahMovement(
          localCur.x,
          localCur.y,
          localCur.z,
          -dz,
          dx,
          betuahWcDoorOpen,
          undefined,
          betuahClubDoorOpen
        );
        const resolvedWorld = betuahToWorld(resolvedLocal.x, resolvedLocal.y, resolvedLocal.z);
        this.playerPos.set(resolvedWorld.x, resolvedWorld.y, resolvedWorld.z);
        const labActions = useLabStore.getState();
        labActions.setBetuahFloor(resolvedLocal.floor);
        labActions.setBetuahInClub(Boolean(resolvedLocal.inClub));
        if (activeLocation !== 'BETUAH') {
          labActions.setActiveLocationZone('BETUAH');
        }
      } else {
        const currentGroundY = this.playerPos.y - PLAYER_EYE_HEIGHT;
        const currentFeetY = currentGroundY + this.jumpOffsetY;
        const prevX = this.playerPos.x;
        const prevZ = this.playerPos.z;
        const takenCarsSkip = getTakenCarColliderIds();
        const resolvedStatic = resolvePlayerMovement(
          prevX,
          prevZ,
          prevX + dx,
          prevZ + dz,
          undefined,
          undefined,
          glassDoorOpen,
          courtyardWcDoorsOpen,
          currentGroundY,
          takenCarsSkip.size > 0 ? takenCarsSkip : undefined,
          isRagdollActive ? undefined : currentFeetY
        );
        const trafficHitRes = this.courtyardHandle?.resolveTrafficCollision(
          resolvedStatic.x,
          resolvedStatic.z,
          PLAYER_RADIUS,
          currentFeetY
        );
        let resolved =
          trafficHitRes &&
          (trafficHitRes.blocked ||
            Math.hypot(trafficHitRes.x - resolvedStatic.x, trafficHitRes.z - resolvedStatic.z) > 1e-4)
            ? resolvePlayerMovement(
                resolvedStatic.x,
                resolvedStatic.z,
                trafficHitRes.x,
                trafficHitRes.z,
                undefined,
                undefined,
                glassDoorOpen,
                courtyardWcDoorsOpen,
                currentGroundY,
                takenCarsSkip.size > 0 ? takenCarsSkip : undefined,
                isRagdollActive ? undefined : currentFeetY
              )
            : resolvedStatic;
        let reParkedBikeRoofY: number | null = null;
        if (!this.activeBike && this.reParkedBikes.length > 0) {
          const bikeRes = this.resolveReParkedBikeCollision(
            resolved.x,
            resolved.z,
            currentFeetY,
            PLAYER_RADIUS
          );
          reParkedBikeRoofY = bikeRes.roofY;
          if (bikeRes.blocked) {
            resolved = resolvePlayerMovement(
              resolved.x,
              resolved.z,
              bikeRes.x,
              bikeRes.z,
              undefined,
              undefined,
              glassDoorOpen,
              courtyardWcDoorsOpen,
              currentGroundY,
              takenCarsSkip.size > 0 ? takenCarsSkip : undefined,
              isRagdollActive ? undefined : currentFeetY
            );
          }
        }
        let reParkedCarRoofY: number | null = null;
        if (!this.activeBike && !this.activeCar && this.reParkedCars.length > 0) {
          const carRes = this.resolveReParkedCarCollision(
            resolved.x,
            resolved.z,
            currentFeetY,
            PLAYER_RADIUS
          );
          reParkedCarRoofY = carRes.roofY;
          if (carRes.blocked) {
            resolved = resolvePlayerMovement(
              resolved.x,
              resolved.z,
              carRes.x,
              carRes.z,
              undefined,
              undefined,
              glassDoorOpen,
              courtyardWcDoorsOpen,
              currentGroundY,
              takenCarsSkip.size > 0 ? takenCarsSkip : undefined,
              isRagdollActive ? undefined : currentFeetY
            );
          }
        }
        const approxPlayerSpeed = dtSec > 0.001 ? Math.hypot(dx, dz) / dtSec : 0;
        const npcSolidRes = this.courtyardHandle?.resolveNpcCollision?.(
          resolved.x,
          resolved.z,
          PLAYER_RADIUS,
          currentFeetY,
          approxPlayerSpeed,
          performance.now(),
          'FOOT'
        );
        if (npcSolidRes?.blocked) {
          resolved = resolvePlayerMovement(
            resolved.x,
            resolved.z,
            npcSolidRes.x,
            npcSolidRes.z,
            undefined,
            undefined,
            glassDoorOpen,
            courtyardWcDoorsOpen,
            currentGroundY,
            takenCarsSkip.size > 0 ? takenCarsSkip : undefined,
            isRagdollActive ? undefined : currentFeetY
          );
          if (npcSolidRes.bumpReaction) {
            this.playSpatialNpcVoice(npcSolidRes.bumpReaction, 'direct');
          }
        }
        if (this.isAirborne) {
          if (Math.abs(dx) > 1e-4 && Math.abs(resolved.x - prevX) < 1e-4) this.airVelX = 0;
          if (Math.abs(dz) > 1e-4 && Math.abs(resolved.z - prevZ) < 1e-4) this.airVelZ = 0;
        }
        if (isRagdollActive && trafficHitRes?.blocked) {
          this.ragdollVelX *= -0.25;
          this.ragdollVelZ *= -0.25;
        }
        const limit = limitSekeloaPlayer(resolved.x, resolved.z, PLAYER_RADIUS);
        if (limit) {
          resolved.x = limit.x;
          resolved.z = limit.z;
          this.notifySekeloaLimit();
        }
        let groundFloorY = getCourtyardGroundY(resolved.x, resolved.z, currentGroundY);
        if (!isRagdollActive) {
          if (trafficHitRes?.roofY !== null && trafficHitRes?.roofY !== undefined) {
            groundFloorY = Math.max(groundFloorY, trafficHitRes.roofY);
          }
          if (reParkedCarRoofY !== null) {
            groundFloorY = Math.max(groundFloorY, reParkedCarRoofY);
          }
          if (reParkedBikeRoofY !== null) {
            groundFloorY = Math.max(groundFloorY, reParkedBikeRoofY);
          }
          const climbableY = getClimbableSurfaceY(
            resolved.x,
            resolved.z,
            PLAYER_RADIUS,
            currentFeetY,
            glassDoorOpen,
            courtyardWcDoorsOpen,
            currentGroundY,
            takenCarsSkip.size > 0 ? takenCarsSkip : undefined
          );
          if (climbableY !== null) {
            groundFloorY = Math.max(groundFloorY, climbableY);
          }
        }
        const onKostStair =
          isOnKostNspStairSx(resolved.x - DIPATI_UKUR_SHIFT_X, resolved.z) ||
          isOnKostNspStairSx(prevX - DIPATI_UKUR_SHIFT_X, prevZ);
        const surfaceRec = reconcilePlayerGroundSurface(
          this.jumpState,
          currentGroundY,
          groundFloorY,
          this.lastGroundVelX,
          this.lastGroundVelZ,
          isRagdollActive,
          onKostStair ? 0.95 : LEDGE_FALL_THRESHOLD
        );
        if (surfaceRec.enteredLedgeFall) {
          this.airVelX = surfaceRec.airVelX ?? 0;
          this.airVelZ = surfaceRec.airVelZ ?? 0;
        }
        const targetEyeY = surfaceRec.snappedSurfaceY + PLAYER_EYE_HEIGHT;
        const nextEyeY = this.isAirborne
          ? targetEyeY
          : THREE.MathUtils.lerp(
              this.playerPos.y,
              targetEyeY,
              Math.min(1, dtSec * (isRagdollActive ? 30 : onKostStair ? 28 : 18))
            );
        this.playerPos.set(resolved.x, nextEyeY, resolved.z);
        const labActions = useLabStore.getState();
        labActions.setPlayerInLabRoom(isInsideLabRoom(resolved.x, resolved.z));

        // Seamless zone handoff when walking across Warmindo Betuah's open front threshold on Jl. Dipati Ukur
        if (isInsideSeamlessBetuahZone(resolved.x, resolved.z)) {
          if (activeLocation !== 'BETUAH') {
            labActions.setActiveLocationZone('BETUAH');
          }
        } else if (
          activeLocation === 'BETUAH' &&
          (resolved.x > -44.6 + DIPATI_UKUR_SHIFT_X || resolved.z > BETUAH_WORLD_ANCHOR.z + 14.0)
        ) {
          labActions.setActiveLocationZone('LAB');
        }

        // Auto walk-through shortcut portal beside Pos Satpam -> quick-travel to Warmindo Betuah in the same seamless world
        if (
          performance.now() >= this.portalTeleportCooldownUntilMs &&
          isInsideLabPortalThreshold(this.playerPos.x, this.playerPos.z, glassDoorOpen)
        ) {
          this.portalTeleportCooldownUntilMs = performance.now() + 1400;
          soundEngine.playPortalWarp();
          labActions.teleportToLocation('BETUAH');
          return;
        }
      }
    } else if (!inCab(this.playerPos) && !upstairs(this.playerPos) && !isInsideSeamlessBetuahZone(this.playerPos.x, this.playerPos.z)) {
      // Keep smoothly settling vertical ground height & solid traffic push-out even when standing still
      const currentGroundY = this.playerPos.y - PLAYER_EYE_HEIGHT;
      const currentFeetY = currentGroundY + this.jumpOffsetY;
      const idleTakenSkip = getTakenCarColliderIds();
      const trafficHitRes = this.courtyardHandle?.resolveTrafficCollision(
        this.playerPos.x,
        this.playerPos.z,
        PLAYER_RADIUS,
        currentFeetY,
        true
      );
      if (trafficHitRes?.blocked) {
        // Standing still: traffic stops and backs off. The player stays put.
      }
      const idleNpcRes = this.courtyardHandle?.resolveNpcCollision?.(
        this.playerPos.x,
        this.playerPos.z,
        PLAYER_RADIUS,
        currentFeetY,
        0,
        performance.now(),
        'FOOT'
      );
      if (idleNpcRes?.blocked) {
        const clampedIdle = resolvePlayerMovement(
          this.playerPos.x,
          this.playerPos.z,
          idleNpcRes.x,
          idleNpcRes.z,
          undefined,
          undefined,
          glassDoorOpen,
          courtyardWcDoorsOpen,
          currentGroundY,
          idleTakenSkip.size > 0 ? idleTakenSkip : undefined,
          isRagdollActive ? undefined : currentFeetY
        );
        this.playerPos.x = clampedIdle.x;
        this.playerPos.z = clampedIdle.z;
      }
      let groundFloorY = getCourtyardGroundY(this.playerPos.x, this.playerPos.z, currentGroundY);
      if (!isRagdollActive) {
        if (trafficHitRes?.roofY !== null && trafficHitRes?.roofY !== undefined) {
          groundFloorY = Math.max(groundFloorY, trafficHitRes.roofY);
        }
        if (!this.activeBike && !this.activeCar && this.reParkedCars.length > 0) {
          const idleCarRes = this.resolveReParkedCarCollision(
            this.playerPos.x,
            this.playerPos.z,
            currentFeetY,
            PLAYER_RADIUS
          );
          if (idleCarRes.roofY !== null) {
            groundFloorY = Math.max(groundFloorY, idleCarRes.roofY);
          }
        }
        if (!this.activeBike && this.reParkedBikes.length > 0) {
          const idleBikeRes = this.resolveReParkedBikeCollision(
            this.playerPos.x,
            this.playerPos.z,
            currentFeetY,
            PLAYER_RADIUS
          );
          if (idleBikeRes.roofY !== null) {
            groundFloorY = Math.max(groundFloorY, idleBikeRes.roofY);
          }
        }
        const idleClimbableY = getClimbableSurfaceY(
          this.playerPos.x,
          this.playerPos.z,
          PLAYER_RADIUS,
          currentFeetY,
          glassDoorOpen,
          courtyardWcDoorsOpen,
          currentGroundY,
          idleTakenSkip.size > 0 ? idleTakenSkip : undefined
        );
        if (idleClimbableY !== null) {
          groundFloorY = Math.max(groundFloorY, idleClimbableY);
        }
      }
      const onKostStairIdle = isOnKostNspStairSx(
        this.playerPos.x - DIPATI_UKUR_SHIFT_X,
        this.playerPos.z
      );
      const idleRec = reconcilePlayerGroundSurface(
        this.jumpState,
        currentGroundY,
        groundFloorY,
        0,
        0,
        isRagdollActive,
        onKostStairIdle ? 0.95 : LEDGE_FALL_THRESHOLD
      );
      if (idleRec.enteredLedgeFall) {
        this.airVelX = 0;
        this.airVelZ = 0;
      }
      const targetEyeY = idleRec.snappedSurfaceY + PLAYER_EYE_HEIGHT;
      if (this.isAirborne) {
        this.playerPos.y = targetEyeY;
      } else if (Math.abs(this.playerPos.y - targetEyeY) > 0.001) {
        this.playerPos.y = THREE.MathUtils.lerp(
          this.playerPos.y,
          targetEyeY,
          Math.min(1, dtSec * (isRagdollActive ? 30 : 18))
        );
      }
    }

    // Realistic human jump physics: snappy crouch anticipation -> athletic variable-height launch -> asymmetric gravity -> damped landing
    const jumpStep = stepPlayerJumpPhysics(
      this.jumpState,
      dtSec,
      Math.hypot(this.lastGroundVelX, this.lastGroundVelZ),
      isRagdollActive,
      this.ragdollBounceCount
    );
    if (jumpStep.justTookOff) {
      this.airVelX = this.lastGroundVelX * 1.08;
      this.airVelZ = this.lastGroundVelZ * 1.08;
    } else if (jumpStep.ragdollBounced) {
      const bounceRetention = THREE.MathUtils.clamp(
        0.52 + (jumpStep.fallSpeed - 2.1) * 0.045,
        0.52,
        0.72
      );
      this.ragdollBounceCount = 1;
      this.ragdollImpactJolt = THREE.MathUtils.clamp(
        0.55 + (jumpStep.fallSpeed - 2.1) * 0.08,
        0.55,
        0.92
      );
      this.ragdollVelX *= bounceRetention;
      this.ragdollVelZ *= bounceRetention;
      this.ragdollPitchRate *= -0.45;
      this.ragdollRollRate *= -0.6;
    } else if (jumpStep.justLanded) {
      this.airVelX = 0;
      this.airVelZ = 0;
      if (isRagdollActive) {
        this.ragdollBounceCount = Math.max(this.ragdollBounceCount, 2);
        this.ragdollImpactJolt = Math.max(this.ragdollImpactJolt, 0.35);
        this.ragdollVelX *= 0.65;
        this.ragdollVelZ *= 0.65;
        this.ragdollPitchRate *= 0.25;
      } else {
        if (jumpStep.impactNorm >= 0.42) {
          this.gameFeel.trigger(
            jumpStep.fallDamage > 0 ? 'medium' : 'small',
            jumpStep.impactNorm
          );
        }
        if (jumpStep.fallDamage > 0 && !playerWasted) {
          const labDrop = useLabStore.getState();
          labDrop.applyPlayerDamage(jumpStep.fallDamage, 'Terjatuh dari Ketinggian');
          if (useLabStore.getState().playerWasted) {
            soundEngine.playWastedSound();
          }
        }
      }
    }

    const storeNow = useLabStore.getState();
    const activeEmoteNow = storeNow.activeEmote;
    if (storeNow.cameraMode === 'FPS') {
      this.localAvatarYaw = this.yaw;
    }
    const nowMs = performance.now();
    const nowSec = nowMs * 0.001;
    // Smooth dimensional portal emergence FOV kick easing back to responsive roaming FOV
    const baseRoamingFov = computeResponsiveFov(ROAMING_FOV, this.camera.aspect || 16 / 9, 64);
    if (this.portalWarpKickUntilMs > 0) {
      const remainMs = this.portalWarpKickUntilMs - nowMs;
      if (remainMs > 0) {
        const t = remainMs / 480;
        const kickFov = baseRoamingFov + 10.5 * (t * t);
        if (Math.abs(this.camera.fov - kickFov) > 0.02) {
          this.camera.fov = kickFov;
          this.camera.updateProjectionMatrix();
        }
      } else {
        this.portalWarpKickUntilMs = 0;
        if (Math.abs(this.camera.fov - baseRoamingFov) > 0.02) {
          this.camera.fov = baseRoamingFov;
          this.camera.updateProjectionMatrix();
        }
      }
    } else if (this.ragdollFovKick > 0.01) {
      this.ragdollFovKick = Math.max(0, this.ragdollFovKick - dtSec * 12);
      const kickFov = baseRoamingFov + this.ragdollFovKick;
      if (Math.abs(this.camera.fov - kickFov) > 0.02) {
        this.camera.fov = kickFov;
        this.camera.updateProjectionMatrix();
      }
    }
    const targetEmoteCamY = activeEmoteNow === 'SIT_CHILL' ? -0.72 : 0;
    this.emoteCamOffsetY = THREE.MathUtils.lerp(
      this.emoteCamOffsetY,
      targetEmoteCamY,
      Math.min(1, dtSec * 4.5)
    );
    let emoteCamY = this.emoteCamOffsetY;
    let emoteCamRoll = 0;
    if (activeEmoteNow === 'DANCE') {
      emoteCamY += Math.abs(Math.sin(nowSec * 7.2)) * 0.045;
      emoteCamRoll = Math.sin(nowSec * 3.6) * 0.026;
    }

    const jumpPrepFactor =
      this.jumpPrepRemainingSec > 0
        ? Math.sin(((JUMP_PREP_SEC - this.jumpPrepRemainingSec) / JUMP_PREP_SEC) * Math.PI)
        : 0;
    const jumpLandingFactor =
      this.jumpLandingTimer > 0
        ? Math.sin((this.jumpLandingTimer / JUMP_LANDING_SEC) * Math.PI) * this.jumpLandingStrength
        : 0;
    const isMovingOnGround = Math.hypot(this.lastGroundVelX, this.lastGroundVelZ) > 0.5;
    const jumpBodyDipY = -(
      jumpPrepFactor * (isMovingOnGround ? 0.032 : 0.055) +
      jumpLandingFactor * (isMovingOnGround ? 0.075 : 0.115)
    );

    const ragdollElapsed = this.ragdollTotalSec - this.ragdollTimerSec;
    const ragdollStandUp = isRagdollActive ? this.getRagdollStandUpBlend() : 1;
    const useRagdollCrashCam = playerWasted || (isRagdollActive && ragdollStandUp < 0.88);
    const ragdollCamY = isRagdollActive
      ? (useRagdollCrashCam ? -0.46 : -0.25) * (1 - ragdollStandUp)
      : 0;
    const ragdollCamRoll = isRagdollActive
      ? (Math.sin(ragdollElapsed * 5.2) * 0.09 +
          Math.sin(ragdollElapsed * 26) * this.ragdollImpactJolt * 0.08) *
        (1 - ragdollStandUp)
      : 0;

    this.tppAnchorScratch.set(
      this.playerPos.x,
      this.playerPos.y + this.jumpOffsetY + emoteCamY + jumpBodyDipY + ragdollCamY,
      this.playerPos.z
    );
    const camResult = this.tppCamera.update({
      anchorPos: this.tppAnchorScratch,
      yaw: this.yaw,
      pitch: this.pitch,
      roll:
        emoteCamRoll +
        ragdollCamRoll +
        (playerWasted ? THREE.MathUtils.clamp(this.wastedElapsedSec * 0.045, 0, 0.085) : 0) +
        (this.localHitRecoilSec > 0 ? Math.sin(this.localHitRecoilSec * 24) * 0.08 : 0),
      cameraMode: upstairs(this.playerPos) || inCab(this.playerPos) ? 'FPS' : useRagdollCrashCam ? 'TPP' : storeNow.cameraMode,
      tppDistance: playerWasted
        ? Math.max(storeNow.tppDistance, 4.4) + Math.min(1.6, this.wastedElapsedSec * 0.45)
        : useRagdollCrashCam
          ? Math.max(storeNow.tppDistance, 3.25)
          : storeNow.tppDistance,
      tppHeight: playerWasted ? 1.15 : useRagdollCrashCam ? 0.55 : storeNow.tppHeight,
      tppSmoothness: storeNow.tppSmoothness,
      dtSec,
      collision: {
        location: storeNow.activeLocation,
        playerInLabRoom: storeNow.playerInLabRoom,
        glassDoorOpen: storeNow.glassDoorOpen,
        courtyardWcDoorsOpen: storeNow.courtyardWcDoorsOpen,
        betuahFloor: storeNow.betuahFloor,
        betuahInClub: storeNow.betuahInClub,
        betuahWcDoorOpen: storeNow.betuahWcDoorOpen,
        betuahClubDoorOpen: storeNow.betuahClubDoorOpen,
      },
    });
    this.camera.position.copy(camResult.position);
    this.camera.rotation.set(camResult.pitch, camResult.yaw, camResult.roll, 'YXZ');
    this.lastTppShowLocalAvatar = camResult.shouldShowLocalAvatar;
    this.lastTppHideFpViewmodel = camResult.shouldHideFirstPersonViewmodel;
    this.lastTppEffectiveDist = camResult.effectiveDistance;

    if (playerWasted) {
      return;
    }

    if (!isRagdollActive && storeNow.activeLocation === 'LAB') {
      const ride = !this.isAirborne && nearestRide(useMultiplayerStore.getState().remoteStates, this.playerPos, Date.now());
      if (ride) {
        const label = ride.car ? DRIVABLE_CAR_LABELS[ride.car.variant] : DRIVABLE_BIKE_LABELS[ride.bike!.variant];
        storeNow.setHoveredTarget({pcId:null, part:'PASSENGER', actionHint:'[Klik / E] Nebeng '+label+' · '+ride.username});
        return;
      }
      const action = forklikAction(this.playerPos);
      if (action || upstairs(this.playerPos)) {
        const match = action?.table ? multiplayerService.poolMatch(action.table) : undefined;
        let label = match?.label ?? action?.label;
        const lift=multiplayerService.lift;
        if (action?.call && action.call===lift.floor && lift.open) label='Tahan pintu · Masuk lift';
        if (action?.panel) {
          const button=this.poolBalls.panel?.pick(this.camera,this.playerPos,closestFloor(this.playerPos.y))?.button;
          label=button==='open' ? 'Buka pintu' : button==='close' ? 'Tutup pintu' :
            button ? 'Pilih L'+button+' · '+(button===1?'Parkir':'Biliar') :
            lift.travelling ? 'Menuju L'+lift.state.destination : 'Lihat panel · Lantai 1–4';
        }
        const threshold = lift.open && atDoor(this.playerPos,lift.floor);
        const hint = threshold ? (action?.panel ? 'Masuk lebih dalam agar pintu bisa menutup' : 'Masuk atau jauhi pintu lift') :
          action?.panel && lift.travelling ? 'Menuju L'+lift.state.destination :
          match?.full ? match.label : label && '[Klik / E] '+label;
        storeNow.setHoveredTarget(hint ? {pcId:null,part:'FORKLIK',actionHint:hint} : null);
        return;
      }
    }
    const tppReachBonus = this.lastTppEffectiveDist;
    const hoverNowMs = performance.now();
    const hoverKey = `${this.camera.position.x.toFixed(3)}|${this.camera.position.y.toFixed(3)}|${this.camera.position.z.toFixed(3)}|${this.camera.rotation.x.toFixed(3)}|${this.camera.rotation.y.toFixed(3)}|${storeNow.activeLocation}|${storeNow.heldUsbPcId ?? ''}|${storeNow.heldBetuahFood ?? ''}|${this.placedFoodHitboxes.size}`;
    if (hoverKey === this.lastHoverCheckKey && hoverNowMs - this.lastHoverCheckMs < 120) {
      return;
    }
    this.lastHoverCheckKey = hoverKey;
    this.lastHoverCheckMs = hoverNowMs;

    if (this.betuahHandle?.group.visible && (storeNow.activeLocation === 'BETUAH' || this.playerPos.z < BETUAH_WORLD_ANCHOR.z + 29)) {
      const localPos = worldToBetuah(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      storeNow.setNearExitPortal(
        isNearBetuahEntrance(localPos.x, localPos.z, storeNow.betuahFloor)
      );
      if (this.betuahHandle) {
        this.raycaster.setFromCamera(this.screenCenter, this.camera);
        this.raycaster.far = 5.5 + tppReachBonus;
        const targets =
          this.placedFoodHitboxes.size > 0
            ? [...this.betuahHandle.interactables, ...this.placedFoodHitboxes.values()]
            : this.betuahHandle.interactables;
        const betuahHits = this.raycaster.intersectObjects(targets, false);
        const validHits = betuahHits.filter((h) => {
          const p = h.object.userData?.part as InteractablePart | undefined;
          if (!p || h.object.userData?.active === false) return false;
          const reachDist =
            tppReachBonus > 0.05 ? h.point.distanceTo(this.playerPos) : h.distance;
          if (p === 'BETUAH_CHAIR' && reachDist > 3.2) return false;
          if (p === 'BETUAH_TABLE' && (!storeNow.heldBetuahFood || reachDist > 3.2)) return false;
          if (p === 'BETUAH_CASHIER' && reachDist > 3.8) return false;
          if (p === 'BETUAH_ORDER_PAD' && reachDist > 3.8) return false;
          if (p === 'BETUAH_FRIDGE' && reachDist > 3.5) return false;
          if (p === 'BETUAH_PLACED_FOOD' && reachDist > 2.8) return false;
          return true;
        });
        if (validHits.length > 0) {
          const nearestDist = validHits[0].distance;
          validHits.sort((a, b) => {
            const aNear = a.distance - nearestDist <= 0.45 ? 0 : 1;
            const bNear = b.distance - nearestDist <= 0.45 ? 0 : 1;
            if (aNear !== bNear) return aNear - bNear;
            if (aNear === 0) {
              const pA = a.object.userData.part as InteractablePart;
              const pB = b.object.userData.part as InteractablePart;
              return PART_PRIORITY[pA] - PART_PRIORITY[pB];
            }
            return a.distance - b.distance;
          });
          const firstHit = validHits[0];
          const part = firstHit.object.userData.part as InteractablePart;
          this.hoveredPlacedFoodId =
            part === 'BETUAH_PLACED_FOOD' && typeof firstHit.object.userData.placedFoodId === 'string'
              ? firstHit.object.userData.placedFoodId
              : null;
          if (part === 'BETUAH_CHAIR') {
            const rawPose = firstHit.object.userData.seatPose as BetuahSeatPose | undefined;
            if (rawPose) {
              const wp = betuahToWorld(rawPose.x, rawPose.y, rawPose.z);
              this.hoveredBetuahSeatPose = {
                ...rawPose,
                x: wp.x,
                y: wp.y,
                z: wp.z,
                yaw: rawPose.yaw + BETUAH_WORLD_ROT_Y,
              };
            } else {
              this.hoveredBetuahSeatPose = null;
            }
          } else {
            this.hoveredBetuahSeatPose = null;
          }
          if (part === 'BETUAH_TABLE') {
            const localPt = worldToBetuah(firstHit.point.x, firstHit.point.y, firstHit.point.z);
            this.hoveredBetuahTablePoint = {
              x: localPt.x,
              y:
                typeof firstHit.object.userData.tableTopY === 'number'
                  ? firstHit.object.userData.tableTopY
                  : localPt.y,
              z: localPt.z,
            };
          } else {
            this.hoveredBetuahTablePoint = null;
          }
          this.hoveredBetuahFan =
            part === 'BETUAH_FAN' && typeof firstHit.object.userData.fanId === 'string'
              ? {
                  id: firstHit.object.userData.fanId as BetuahFanId,
                  label:
                    typeof firstHit.object.userData.fanLabel === 'string'
                      ? firstHit.object.userData.fanLabel
                      : 'Kipas Angin',
                }
              : null;
          storeNow.setHoveredTarget({
            pcId: null,
            part,
            actionHint: buildRoomInteractableHint(
              part,
              this.hoveredBetuahFan,
              this.hoveredPlacedFoodId,
              this.hoveredBetuahSeatPose
            ),
          });
          return;
        }
      }
      this.hoveredBetuahSeatPose = null;
      this.hoveredBetuahFan = null;
      if (this.tryHoverNearbyMotorcycle(storeNow) || this.tryHoverNearbyCar(storeNow)) {
        return;
      }
      storeNow.setHoveredTarget(null);
      return;
    }

    // Skip all Lab & Kampus Dago interactable raycasts when strictly out on Jl. Dipati Ukur
    if (!this.labInteriorVisible && this.playerPos.x < -28.0) {
      storeNow.setNearExitPortal(false);
      if (
        this.tryHoverNearbyKostBed(storeNow) ||
        this.tryHoverNearbyMotorcycle(storeNow) ||
        this.tryHoverNearbyCar(storeNow)
      ) {
        return;
      }
      storeNow.setHoveredTarget(null);
      return;
    }

    storeNow.setNearExitPortal(isNearLabExitDoor(this.playerPos.x, this.playerPos.z));

    // Raycast from crosshair for interactables (reach-aware in TPP)
    if (this.workstations) {
      this.raycaster.setFromCamera(this.screenCenter, this.camera);
      if (this.labInteriorVisible) {
        this.raycaster.far = 2.7 + tppReachBonus;
        const hits = this.raycaster
          .intersectObjects(this.workstations.interactableMeshes, false)
          .filter((h) =>
            tppReachBonus > 0.05 ? h.point.distanceTo(this.playerPos) <= 2.9 : true
          );
        const picked = pickActiveHit(hits);
        if (picked) {
          const occupant = getRemoteWorkstationOccupant(picked.data.pcId);
          useLabStore.getState().setHoveredTarget({
            pcId: picked.data.pcId,
            part: picked.data.part,
            actionHint: occupant
              ? `[Klik / E] Lihat ${getDesk(picked.data.pcId).mode === 'rj45' ? 'RJ45' : 'layar'} ${occupant} di ${picked.data.pcId} (Hanya Lihat)`
              : buildActionHint(
                  picked.data.pcId,
                  picked.data.part,
                  useLabStore.getState().heldUsbPcId
                ),
          });
          return;
        }
      }

      if (this.roomHandle) {
        this.raycaster.far = 5.5 + tppReachBonus;
        const projHits = this.raycaster.intersectObjects(
          this.roomHandle.projectorInteractables,
          false
        );
        this.raycaster.far = 4.2 + tppReachBonus;
        const lightHits = this.raycaster.intersectObjects(
          this.roomHandle.lightSwitchInteractables,
          false
        );
        this.raycaster.far = 4.6 + tppReachBonus;
        const labRoomTargets =
          this.cachedLabRoomTargets.length > 0
            ? this.cachedLabRoomTargets
            : this.roomHandle.roomInteractables;
        const roomHits = this.raycaster.intersectObjects(
          labRoomTargets,
          false
        );

        const activeRoomHits = roomHits.filter(
          (h) => h.object.userData?.part && h.object.userData?.active !== false
        );
        const nearestRoomDist = activeRoomHits[0]?.distance ?? Infinity;
        activeRoomHits.sort((a, b) => {
          const aNear = a.distance - nearestRoomDist <= 0.2 ? 0 : 1;
          const bNear = b.distance - nearestRoomDist <= 0.2 ? 0 : 1;
          if (aNear !== bNear) return aNear - bNear;
          if (aNear === 0) {
            const pA = a.object.userData.part as InteractablePart;
            const pB = b.object.userData.part as InteractablePart;
            return PART_PRIORITY[pA] - PART_PRIORITY[pB];
          }
          return a.distance - b.distance;
        });

        const bestProj = projHits[0];
        const bestLight = lightHits[0];
        const bestRoom = activeRoomHits[0];

        const candidates: Array<{ dist: number; kind: 'LIGHT' | 'PROJ' | 'ROOM'; part?: InteractablePart }> =
          [];
        if (bestLight) candidates.push({ dist: bestLight.distance, kind: 'LIGHT' });
        if (bestProj) candidates.push({ dist: bestProj.distance, kind: 'PROJ' });
        if (bestRoom) {
          candidates.push({
            dist: bestRoom.distance,
            kind: 'ROOM',
            part: bestRoom.object.userData.part as InteractablePart,
          });
        }
        candidates.sort((a, b) => a.dist - b.dist);
        const winner = candidates[0];

        if (winner?.kind === 'LIGHT') {
          const lightsOn = useLabStore.getState().ceilingLightsOn;
          useLabStore.getState().setHoveredTarget({
            pcId: null,
            part: 'LIGHT_SWITCH',
            actionHint: lightsOn
              ? '[Klik / E] Saklar Lampu: Matikan Lampu Ruangan'
              : '[Klik / E] Saklar Lampu: Nyalakan Lampu Ruangan',
          });
          return;
        }

        if (winner?.kind === 'PROJ') {
          useLabStore.getState().setHoveredTarget({
            pcId: null,
            part: 'PROJECTOR',
            actionHint: '[Klik / E] Kontrol Proyektor (YouTube & Daya)',
          });
          return;
        }

        if (winner?.kind === 'ROOM' && winner.part) {
          if (winner.part === 'COURTYARD_KELAS_SEAT' && bestRoom) {
            this.hoveredBetuahSeatPose =
              (bestRoom.object.userData.seatPose as BetuahSeatPose | undefined) ?? null;
          } else {
            this.hoveredBetuahSeatPose = null;
          }
          useLabStore.getState().setHoveredTarget({
            pcId: null,
            part: winner.part,
            actionHint: buildRoomInteractableHint(
              winner.part,
              null,
              null,
              this.hoveredBetuahSeatPose
            ),
          });
          return;
        }

        this.raycaster.far = 4.4;
        const wbHits = this.raycaster.intersectObject(this.roomHandle.whiteboardMesh, false);
        if (wbHits.length > 0) {
          useLabStore.getState().setHoveredTarget({
            pcId: null,
            part: 'WHITEBOARD',
            actionHint: '[Klik / E] Gunakan Papan Tulis (Spidol & Penghapus)',
          });
          return;
        }
      }

      if (this.tryHoverNearbyNpc(storeNow)) {
        return;
      }
      if (this.tryHoverNearbyMotorcycle(storeNow) || this.tryHoverNearbyCar(storeNow)) {
        return;
      }
      this.hoveredNpcId = null;
      useLabStore.getState().setHoveredTarget(null);
    }
  }

  private tryHoverNearbyKostBed(storeNow: ReturnType<typeof useLabStore.getState>): boolean {
    if (
      this.activeCar ||
      this.activeBike ||
      storeNow.playerWasted ||
      this.ragdollTimerSec > 0 ||
      storeNow.activeLocation !== 'LAB'
    ) {
      this.hoveredKostBedPose = null;
      return false;
    }
    const bed = findNearestKostNspBed(
      this.playerPos.x,
      this.playerPos.y - PLAYER_EYE_HEIGHT,
      this.playerPos.z,
      1.65
    );
    if (!bed) {
      this.hoveredKostBedPose = null;
      return false;
    }
    this.hoveredKostBedPose = bed;
    const roomLabel = String(bed.roomNumber).padStart(2, '0');
    storeNow.setHoveredTarget({
      pcId: null,
      part: 'KOST_BED',
      actionHint: `[Klik / E] Tidur di Kasur (Kamar ${roomLabel})`,
    });
    return true;
  }

  private tryHoverNearbyNpc(storeNow: ReturnType<typeof useLabStore.getState>): boolean {
    if (this.activeBike || !this.courtyardHandle || typeof this.courtyardHandle.getInteractiveNpcs !== 'function') {
      this.hoveredNpcId = null;
      return false;
    }
    const npcs = this.courtyardHandle.getInteractiveNpcs();
    if (npcs.length === 0) {
      this.hoveredNpcId = null;
      return false;
    }
    this.camera.getWorldDirection(this._bikeLookDir);
    const best = findBestInteractableNpc(
      {
        x: this.playerPos.x,
        y: this.playerPos.y - PLAYER_EYE_HEIGHT,
        z: this.playerPos.z,
      },
      { x: this._bikeLookDir.x, z: this._bikeLookDir.z },
      npcs,
      2.85
    );
    if (!best) {
      this.hoveredNpcId = null;
      return false;
    }
    this.hoveredNpcId = best.id;
    storeNow.setHoveredTarget({
      pcId: null,
      part: 'CAMPUS_NPC',
      actionHint: `[Klik / E] ${best.actionVerb} ${best.displayName} (${best.roleLabel})`,
    });
    return true;
  }

  private triggerTrafficMotorKnockdown(
    agent: TrafficAgent | undefined,
    impactX: number,
    impactZ: number,
    impactSpeed: number,
    impactVelX = 0,
    impactVelZ = 0,
    playCrunch = true
  ): boolean {
    if (!agent || agent.kind !== 'MOTOR') return false;
    const knocked = knockDownTrafficMotorcyclist(
      agent,
      impactX,
      impactZ,
      impactSpeed,
      impactVelX,
      impactVelZ
    );
    if (!knocked) return false;
    multiplayerService.traffic.report(agent.id,impactVelX,impactVelZ,impactSpeed);
    if (playCrunch) {
      soundEngine.playCarCrashCrunch(THREE.MathUtils.clamp(impactSpeed / 12, 0.32, 0.78));
    }
    this.playSpatialNpcVoice(
      {
        npcId: agent.id,
        voiceClipId: 'bike_hit_m',
        voicePitch: 'male',
        text: 'WOY LIAT JALAN!! Aduh sakit banget!!',
        x: agent.root.position.x,
        y: agent.root.position.y + 1.1,
        z: agent.root.position.z,
      },
      'direct'
    );
    return true;
  }

  private playSpatialNpcVoice(
    evt: {
      npcId: string;
      voiceClipId: string;
      voicePitch: NpcVoicePitch;
      text?: string;
      x?: number;
      y?: number;
      z?: number;
    },
    priority: 'direct' | 'ambient'
  ): void {
    const lab = useLabStore.getState();
    const muted =
      lab.audioMuted ||
      lab.interactionMode === 'START' ||
      lab.interactionMode === 'PAUSED' ||
      lab.interactionMode === 'WORKSTATION';
    npcVoiceEngine.playNpcVoice({
      npcId: evt.npcId,
      clipId: evt.voiceClipId,
      voicePitch: evt.voicePitch,
      fallbackText: evt.text,
      npcPos: {
        x: evt.x ?? this.playerPos.x,
        y: evt.y ?? this.playerPos.y,
        z: evt.z ?? this.playerPos.z,
      },
      playerPos: this.playerPos,
      playerYaw: this.yaw,
      volume: lab.audioVolume,
      muted,
      priority,
    });
  }

  private interactWithHoveredNpc(): void {
    const npcId = this.hoveredNpcId;
    if (!npcId || !this.courtyardHandle) return;
    const lab = useLabStore.getState();
    const outcome = this.courtyardHandle.interactWithNpc?.(npcId, {
      playerHealth: lab.playerHealth,
      playerRidingBike: Boolean(this.activeBike),
      playerDrivingCar: Boolean(this.activeCar),
      holdingFood: lab.heldBetuahFood !== null,
      holdingUsb: lab.heldUsbPcId !== null,
      nowMs: performance.now(),
    });
    if (!outcome) return;
    this.playSpatialNpcVoice(outcome, 'direct');
    if (outcome.healHp > 0) {
      lab.healPlayer(outcome.healHp);
    }
  }

  private isObjectChainVisible(obj: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  private tryHoverNearbyMotorcycle(storeNow: ReturnType<typeof useLabStore.getState>): boolean {
    if (this.activeBike || this.activeCar) {
      this.hoveredBikeCandidate = null;
      return false;
    }
    const px = this.playerPos.x;
    const py = this.playerPos.y - PLAYER_EYE_HEIGHT;
    const pz = this.playerPos.z;
    this.camera.getWorldDirection(this._bikeLookDir);
    const lookX = this._bikeLookDir.x;
    const lookZ = this._bikeLookDir.z;
    const lookLen = Math.hypot(lookX, lookZ) || 1;
    const nLookX = lookX / lookLen;
    const nLookZ = lookZ / lookLen;

    let bestScore = Infinity;
    let bestCandidate: LabSceneEngine['hoveredBikeCandidate'] = null;
    let bestVariant: OpenSourceBikeVariant | null = null;
    const maxDist = 2.45;
    const maxDistSq = maxDist * maxDist;

    const parkedList = getParkedMotorcycles();
    for (let i = 0; i < parkedList.length; i += 1) {
      const entry = parkedList[i];
      if (entry.taken || !entry.bikeRoot.visible) continue;
      if (!this.isObjectChainVisible(entry.bikeRoot)) continue;
      entry.bikeRoot.getWorldPosition(this._bikeWorldPos);
      const dx = this._bikeWorldPos.x - px;
      const dz = this._bikeWorldPos.z - pz;
      const distSq = dx * dx + dz * dz;
      if (distSq > maxDistSq) continue;
      if (Math.abs(this._bikeWorldPos.y - py) > 2.2) continue;
      const dist = Math.sqrt(distSq);
      const invD = dist > 0.01 ? 1 / dist : 0;
      const lookDot = (dx * invD) * nLookX + (dz * invD) * nLookZ;
      const score = dist - lookDot * 0.65;
      if (score < bestScore) {
        bestScore = score;
        bestCandidate = { kind: 'REGISTRY', entry };
        bestVariant = entry.variant;
      }
    }

    for (let i = 0; i < this.reParkedBikes.length; i += 1) {
      const entry = this.reParkedBikes[i];
      const dx = entry.x - px;
      const dz = entry.z - pz;
      const distSq = dx * dx + dz * dz;
      if (distSq > maxDistSq) continue;
      if (Math.abs(entry.y - py) > 2.2) continue;
      const dist = Math.sqrt(distSq);
      const invD = dist > 0.01 ? 1 / dist : 0;
      const lookDot = (dx * invD) * nLookX + (dz * invD) * nLookZ;
      const score = dist - lookDot * 0.65;
      if (score < bestScore) {
        bestScore = score;
        bestCandidate = { kind: 'REPARKED', entry };
        bestVariant = entry.variant;
      }
    }

    this.hoveredBikeCandidate = bestCandidate;
    if (bestCandidate && bestVariant) {
      storeNow.setHoveredTarget({
        pcId: null,
        part: 'PARKED_MOTORCYCLE',
        actionHint: `[Klik / E] Naik Motor (${DRIVABLE_BIKE_LABELS[bestVariant]})`,
      });
      return true;
    }
    return false;
  }

  private tryHoverNearbyCar(storeNow: ReturnType<typeof useLabStore.getState>): boolean {
    if (this.activeBike || this.activeCar) {
      this.hoveredCarCandidate = null;
      return false;
    }
    const px = this.playerPos.x;
    const py = this.playerPos.y - PLAYER_EYE_HEIGHT;
    const pz = this.playerPos.z;
    this.camera.getWorldDirection(this._bikeLookDir);
    const lookX = this._bikeLookDir.x;
    const lookZ = this._bikeLookDir.z;
    const lookLen = Math.hypot(lookX, lookZ) || 1;
    const nLookX = lookX / lookLen;
    const nLookZ = lookZ / lookLen;

    let bestScore = Infinity;
    let bestCandidate: LabSceneEngine['hoveredCarCandidate'] = null;
    let bestVariant: OpenSourceCarVariant | null = null;
    const maxDist = 3.7;
    const maxDistSq = maxDist * maxDist;

    const parkedCars = getParkedCars();
    for (let i = 0; i < parkedCars.length; i += 1) {
      const entry = parkedCars[i];
      if (entry.taken || !this.isObjectChainVisible(entry.carRoot)) continue;
      entry.carRoot.getWorldPosition(this._bikeWorldPos);
      const dx = this._bikeWorldPos.x - px;
      const dz = this._bikeWorldPos.z - pz;
      const distSq = dx * dx + dz * dz;
      if (distSq > maxDistSq || Math.abs(this._bikeWorldPos.y - py) > 2.2) continue;
      const dist = Math.sqrt(distSq);
      const invD = dist > 0.01 ? 1 / dist : 0;
      const dot = (dx * invD) * nLookX + (dz * invD) * nLookZ;
      if (dist > 2.0 && dot < 0.28) continue;
      const score = dist - dot * 0.85;
      if (score < bestScore) {
        bestScore = score;
        bestCandidate = { kind: 'REGISTRY', entry };
        bestVariant = entry.variant;
      }
    }

    for (let i = 0; i < this.reParkedCars.length; i += 1) {
      const entry = this.reParkedCars[i];
      const dx = entry.x - px;
      const dz = entry.z - pz;
      const distSq = dx * dx + dz * dz;
      if (distSq > maxDistSq || Math.abs(entry.y - py) > 2.2) continue;
      const dist = Math.sqrt(distSq);
      const invD = dist > 0.01 ? 1 / dist : 0;
      const dot = (dx * invD) * nLookX + (dz * invD) * nLookZ;
      if (dist > 2.0 && dot < 0.28) continue;
      const score = dist - dot * 0.85;
      if (score < bestScore) {
        bestScore = score;
        bestCandidate = { kind: 'REPARKED', entry };
        bestVariant = entry.variant;
      }
    }

    this.hoveredCarCandidate = bestCandidate;
    if (bestCandidate && bestVariant) {
      storeNow.setHoveredTarget({
        pcId: null,
        part: 'PARKED_CAR',
        actionHint: `[Klik / E] Kemudikan ${DRIVABLE_CAR_LABELS[bestVariant]}`,
      });
      return true;
    }
    return false;
  }

  private resolveReParkedCarCollision(
    x: number,
    z: number,
    groundY: number,
    radius: number
  ): { x: number; z: number; blocked: boolean; roofY: number | null } {
    let rx = x;
    let rz = z;
    let blocked = false;
    let roofY: number | null = null;
    for (let i = 0; i < this.reParkedCars.length; i += 1) {
      const entry = this.reParkedCars[i];
      if (Math.abs(entry.y - groundY) > 2.2) continue;
      const vehicleTopY = entry.y + 1.48;
      if (Math.abs(rx-entry.x) > 5 || Math.abs(rz-entry.z) > 5) continue;
      const box = entry.visual.getCollisionBox(entry.x, entry.z, entry.yaw);
      const closest = computeClosestPointOnCarObb(box.x, box.z, box.yaw, box.halfLength, box.halfWidth, rx, rz);
      const dx = rx - closest.x, dz = rz - closest.z;
      const distance = Math.hypot(dx,dz);
      if (distance >= radius) continue;
      if (groundY >= vehicleTopY - .34) {
        roofY = Math.max(roofY ?? vehicleTopY, vehicleTopY);
        continue;
      }
      blocked = true;
      if (distance > 1e-6) {
        rx = closest.x + dx * radius / distance;
        rz = closest.z + dz * radius / distance;
      } else {
        // A parked vehicle may have been pushed over the player between updates.
        const hit = resolveCarObbVsObb({x:rx,z:rz,yaw:box.yaw,halfWidth:radius,halfLength:radius},box);
        rx += hit.pushX;
        rz += hit.pushZ;
      }
    }
    return { x: rx, z: rz, blocked, roofY };
  }

  private mountHoveredCar(): void {
    const candidate = this.hoveredCarCandidate;
    if (!candidate || this.activeCar || this.activeBike) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCarToggleMs < 240) return;
    this.lastCarToggleMs = nowMs;

    const lab = useLabStore.getState();
    if (lab.activeEmote) {
      lab.setActiveEmote(null);
    }
    this.isAirborne = false;
    this.verticalVelocity = 0;
    this.jumpOffsetY = 0;
    this.resetRagdollState();

    let carX = 0;
    let carY = 0;
    let carZ = 0;
    let carYaw = this.yaw;
    let variant: OpenSourceCarVariant = 'SEDAN';
    let bodyHex = 0x101318;
    let targetLength: number | undefined;
    let heightFactor: number | undefined;
    let sourceParkedId: string | null = null;
    let visual: DrivableCarVisualHandle;
    let id = '';

    if (candidate.kind === 'REGISTRY') {
      const entry = candidate.entry;
      if (entry.taken) return;
      entry.carRoot.getWorldPosition(this._bikeWorldPos);
      carX = this._bikeWorldPos.x;
      carY = this._bikeWorldPos.y;
      carZ = this._bikeWorldPos.z;
      carYaw = computeWorldYawFromCarRoot(entry.carRoot);
      variant = entry.variant;
      bodyHex = entry.bodyHex;
      targetLength = entry.targetLength;
      heightFactor = entry.heightFactor;
      sourceParkedId = entry.id;
      id = entry.id;
      const mountGroundY = getCourtyardGroundY(carX, carZ, carY);
      const extraColliderIds = findOverlappingParkedCarColliderIds(carX, carZ, mountGroundY, 0.35);
      const preExistingImpacts = getParkedCarRecordedImpacts(entry.id);
      setParkedCarTaken(entry.id, true, extraColliderIds);
      visual = createDrivableCarVisual(variant, bodyHex, {
        active: true,
        targetLength,
        heightFactor,
        initialImpacts: preExistingImpacts,
      });
      this.drivableCarsGroup.add(visual.root);
    } else {
      const entry = candidate.entry;
      const idx = this.reParkedCars.indexOf(entry);
      if (idx >= 0) {
        this.reParkedCars.splice(idx, 1);
      }
      carX = entry.x;
      carY = entry.y;
      carZ = entry.z;
      carYaw = entry.yaw;
      variant = entry.variant;
      bodyHex = entry.bodyHex;
      targetLength = entry.targetLength;
      heightFactor = entry.heightFactor;
      sourceParkedId = entry.sourceParkedId;
      id = entry.id;
      visual = entry.visual;
      visual.setActiveState(true);
      visual.setSuspension(0, 0);
    }

    const preMountPos = { x: this.playerPos.x, z: this.playerPos.z };
    const groundY = getCourtyardGroundY(carX, carZ, carY);

    // Gently depenetrate if the parked car was visually placed grazing a curb or planter
    const mountSkipIds = vehicleCollisionSkipIds();
    const settled = resolveCarMovement3Circle(
      carX,
      carZ,
      carX,
      carZ,
      carYaw,
      variant,
      groundY,
      lab.glassDoorOpen,
      lab.courtyardWcDoorsOpen,
      mountSkipIds,
      targetLength, visual.getDamageState(), visual.getCollisionBox(0,0,carYaw)
    );
    if (!settled.hitIndoorWall && Math.hypot(settled.x - carX, settled.z - carZ) <= 0.45) {
      carX = settled.x;
      carZ = settled.z;
    }

    visual.root.position.set(carX, groundY, carZ);
    visual.root.rotation.y = carYaw;

    this.activeCar = {
      id,
      sourceParkedId,
      variant,
      bodyHex,
      targetLength,
      heightFactor,
      visual,
      physics: createInitialCarPhysics(carYaw),
      groundY,
      verticalVelocity: 0,
      slopePitchX: 0,
      preMountPos,
    };
    const tank = this.fuel.mount(this.activeCar);
    this.hoveredCarCandidate = null;
    this.playerPos.set(carX, groundY + PLAYER_EYE_HEIGHT, carZ);
    this.yaw = carYaw;
    this.localAvatarYaw = carYaw;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -0.25, 0.22);

    const initialIntegrity = visual.getDamageState().integrity;
    lab.setHoveredTarget(null);
    lab.setRidingMotorcycle({
      variant,
      vehicleKind: 'CAR',
      label: DRIVABLE_CAR_LABELS[variant],
      speedKmh: 0,
      boosting: false,
      gear: 'N',
      integrity: initialIntegrity,
    });
    this.lastBikeHudSig = `CAR|${variant}|0|0|N|${initialIntegrity}`;
    this.lastBikeHudPushMs = nowMs;
    soundEngine.playCarDoor(true);
    soundEngine.updateCarEngine(tank.ml > 0, 0, false);
    this.broadcastActiveCarWorldEvent('MOUNT');
    multiplayerService.forceBroadcastPlayerState({
      position: { x: carX, y: groundY + PLAYER_EYE_HEIGHT, z: carZ },
      rotation: { yaw: carYaw, pitch: this.pitch },
      animation_state: 'idle',
      seated_pc_id: null,
      emote: null,
      bike: null,
      car: this.buildActiveCarRidePayload(),
      hp: lab.playerHealth,
      wasted: lab.playerWasted,
      ragdoll: false,
    });
  }

  private repairActiveCar(): void {
    const car = this.activeCar;
    if (!car) return;
    car.visual.repair();
    soundEngine.playCarRepair();
    const lab = useLabStore.getState();
    const cur = lab.ridingMotorcycle;
    this.lastBikeHudSig = '';
    lab.setRidingMotorcycle({
      variant: car.variant,
      vehicleKind: 'CAR',
      label: DRIVABLE_CAR_LABELS[car.variant],
      speedKmh: cur?.speedKmh ?? 0,
      boosting: cur?.boosting ?? false,
      gear: cur?.gear ?? 'N',
      integrity: 100,
    });
    this.broadcastActiveCarWorldEvent('REPAIR');
    multiplayerService.forceBroadcastPlayerState({
      position: {
        x: car.visual.root.position.x,
        y: car.groundY + PLAYER_EYE_HEIGHT,
        z: car.visual.root.position.z,
      },
      rotation: { yaw: car.physics.yaw, pitch: this.pitch },
      animation_state: 'idle',
      seated_pc_id: null,
      emote: null,
      bike: null,
      car: this.buildActiveCarRidePayload(),
      hp: lab.playerHealth,
      wasted: lab.playerWasted,
      ragdoll: false,
    });
  }

  private dismountCar(options?: { skipSpawnReparked?: boolean }): void {
    const car = this.activeCar;
    if (!car) return;
    const nowMs = performance.now();
    if (!options?.skipSpawnReparked && nowMs - this.lastCarToggleMs < 240) return;
    this.lastCarToggleMs = nowMs;

    this.fuel.reset();
    car.visual.setCabinView();
    if (this.carCabin) this.carCabin.root.visible = false;
    const carX = car.visual.root.position.x;
    const carZ = car.visual.root.position.z;
    const carY = car.groundY;
    const carYaw = car.physics.yaw;
    const worldCarId = car.id || `reparked-car-${++this.nextReParkedCarSeq}`;

    if (options?.skipSpawnReparked) {
      car.visual.dispose();
    } else {
      car.visual.setActiveState(false);
      car.visual.setBraking(false);
      car.visual.setSuspension(0, 0);
      car.visual.root.position.set(carX, carY, carZ);
      car.visual.root.rotation.y = carYaw;

      this.reParkedCars.push({
        id: worldCarId,
        sourceParkedId: car.sourceParkedId,
        variant: car.variant,
        bodyHex: car.bodyHex,
        targetLength: car.targetLength,
        heightFactor: car.heightFactor,
        visual: car.visual,
        x: carX,
        y: carY,
        z: carZ,
        yaw: carYaw,
      });
      // The shared registry owns eviction. A local ten-car cap returned cars before the idle deadline.
      multiplayerService.broadcastWorldCarEvent('PARK', {
        id: worldCarId,
        sourceParkedId: car.sourceParkedId,
        variant: car.variant,
        fuelMl: this.fuel.tank(car.id, car.variant).ml,
        bodyHex: car.bodyHex,
        targetLength: car.targetLength,
        heightFactor: car.heightFactor,
        status: 'PARKED',
        driverId: null,
        x: carX,
        y: carY,
        z: carZ,
        yaw: carYaw,
        impacts: car.visual.getRecordedImpacts(),
      });
    }

    // A remote driver taking ownership already published the new pose. Never restore it here.

    this.activeCar = null;
    soundEngine.updateCarEngine(false, 0, false);
    soundEngine.playCarDoor(false);

    const lab = useLabStore.getState();
    const skipIds = new Set<string>(PARKED_BIKE_COLLIDER_IDS);
    for (const cid of getTakenCarColliderIds()) skipIds.add(cid);
    const safeSpot = findSafeCarDismountPosition(
      carX,
      carZ,
      carYaw,
      car.preMountPos.x,
      car.preMountPos.z,
      lab.glassDoorOpen,
      lab.courtyardWcDoorsOpen,
      carY,
      skipIds
    );
    const groundY = getCourtyardGroundY(safeSpot.x, safeSpot.z, carY);
    this.playerPos.set(safeSpot.x, groundY + PLAYER_EYE_HEIGHT, safeSpot.z);
    this.localAvatarYaw = carYaw;
    lab.setRidingMotorcycle(null);
    multiplayerService.forceBroadcastPlayerState({
      position: { x: safeSpot.x, y: groundY + PLAYER_EYE_HEIGHT, z: safeSpot.z },
      rotation: { yaw: carYaw, pitch: this.pitch },
      animation_state: 'idle',
      seated_pc_id: null,
      emote: lab.activeEmote,
      bike: null,
      car: null,
      hp: lab.playerHealth,
      wasted: lab.playerWasted,
      ragdoll: false,
    });
  }

  private pushTraffic(ta: TrafficAgent, driver: Body, source: CarObb2D, nx: number, nz: number) {
    const before = trafficBody(ta);
    const closing = collideVehicles(driver, before, nx, nz, source, {
      x: ta.root.position.x, z: ta.root.position.z, yaw: ta.root.rotation.y,
      halfWidth: ta.halfWidth, halfLength: ta.halfLength,
    });
    if (closing > .4) {
      const after = trafficBody(ta);
      multiplayerService.traffic.report(ta.id, after.vx-before.vx, after.vz-before.vz, 0,
        (after.spin ?? 0) - (before.spin ?? 0));
    }
    return closing;
  }

  private pushParkedCar(id: string, box: CarObb2D, driver: Body, source: CarObb2D, nx: number, nz: number,
                        pushForce = 0) {
    const original = getParkedCarById(id);
    let parked = this.reParkedCars.find(c => c.id === id);
    const variant = parked?.variant ?? original?.variant;
    if (!variant || (!parked && original?.taken)) return 0;
    const sliding = this.parkedSlides.get(id);
    const velocity = sliding?.velocity ?? { x: 0, z: 0 };
    const speed = collideVehicles(driver, parkedBody(velocity, vehicleMass[variant], pushForce > 3.15 * vehicleMass[variant]), nx, nz, source, box);
    if (!speed) return 0;
    const now = performance.now();
    // Dents use this bumper's closing speed, independently of the player's
    // damage cooldown and of any other cars involved in the same collision.
    if (speed >= 2.4 && (!parked?.lastImpactMs || now - parked.lastImpactMs >= 220)) {
      const point = computeClosestPointOnCarObb(source.x, source.z, source.yaw,
        source.halfLength, source.halfWidth, box.x, box.z);
      if (parked) {
        const hit = classifyWorldImpactZone(box.x, box.z, box.yaw, point.x, point.z, box.halfLength, box.halfWidth);
        const dent = parked.visual.applyCrashImpact(hit.zone, hit.localOffsetX, speed);
        if (dent.applied) parked.lastImpactMs = now;
      } else damageWorldCarAtPoint(id, point.x, point.z, speed, now);
    }
    if (!(velocity.x || velocity.z || velocity.spin)) return speed;
    // Only promote a static registry instance once it physically moves. It
    // keeps its identity, dents and tank and can return to the original slot.
    if (!parked && original) {
      const p = original.carRoot.getWorldPosition(this._bikeWorldPos);
      this.applyWorldCarRecord({
        id, sourceParkedId: id, variant, bodyHex: original.bodyHex,
        targetLength: original.targetLength, heightFactor: original.heightFactor,
        status: 'PARKED', driverId: null, x: p.x, y: p.y, z: p.z,
        yaw: computeWorldYawFromCarRoot(original.carRoot),
        fuelMl: this.fuel.tank(id, variant).ml, impacts: getParkedCarRecordedImpacts(id),
        updatedAt: multiplayerService.getSyncedNowMs(), updatedBy: useMultiplayerStore.getState().playerId,
      }, 'IMPACT', false);
      parked = this.reParkedCars.find(c => c.id === id);
    }
    if (!parked) return speed;
    // Coalesce sustained contact but send a new crash and the final pose immediately.
    const send = !sliding?.local || speed >= 2.4 || now - (sliding.sent ?? 0) >= 100;
    this.parkedSlides.set(id, { velocity, local: true, sent: send ? now : sliding?.sent });
    if (send) this.broadcastReParkedCarImpact(parked);
    return speed;
  }

  private moveHitCars(dt: number) {
    const lab = useLabStore.getState();
    const skip = vehicleCollisionSkipIds();
    // A chain impact can wake another parked car. Integrate it next frame.
    for (const [id, motion] of Array.from(this.parkedSlides)) {
      const car = this.reParkedCars.find(c => c.id === id);
      if (!car) { this.parkedSlides.delete(id); continue; }
      const v = motion.velocity;
      const steps = Math.max(1, Math.ceil(Math.hypot(v.x, v.z) * dt / .45));
      for (let i = 0; i < steps; i++) {
        const delta = slideStep(v, dt / steps, car.yaw);
        const yaw = car.yaw + delta.yaw, x = car.x + delta.dx, z = car.z + delta.dz;
        const local = car.visual.getCollisionBox(0, 0, yaw);
        const obb = { ...local, x: local.x+x, z: local.z+z };
        const wall = resolveCarMovement3Circle(car.x, car.z, x, z, yaw, car.variant, car.y,
          lab.glassDoorOpen, lab.courtyardWcDoorsOpen, skip, car.targetLength, car.visual.getDamageState(), local);
        if (wall.blocked || wall.hitIndoorWall) {
          const nx = wall.x - x, nz = wall.z - z;
          if (wall.hitIndoorWall || Math.hypot(nx,nz) < 1e-6) v.x = v.z = v.spin = 0;
          else collideVehicles(parkedBody(v, vehicleMass[car.variant], true), fixedBarrier, nx, nz);
          break;
        }
        let contact = false;
        for (const other of this.reParkedCars) {
          if (other === car || Math.abs(other.y-car.y) >= 1.8) continue;
          const target = other.visual.getCollisionBox(other.x,other.z,other.yaw);
          const hit = resolveCarObbVsObb(obb,target);
          if (!hit.hit) continue;
          if (motion.local) this.pushParkedCar(other.id, target, parkedBody(v, vehicleMass[car.variant], true),
            obb, hit.pushX, hit.pushZ);
          contact = true;
          break;
        }
        if (contact) break;
        const world = resolveCarObbAgainstWorldParkedCars(obb, resolveCarObbVsObb, car.y);
        if (world.blocked) {
          const other = world.hitCars[0];
          if (motion.local && other) this.pushParkedCar(other.id, other, parkedBody(v,vehicleMass[car.variant],true),
            obb, world.x-obb.x, world.z-obb.z);
          break;
        }
        const traffic = this.courtyardHandle?.resolveCarTrafficCollision?.(obb,car.y);
        if (traffic?.blocked) {
          const agent = traffic.hitAgent ?? traffic.hitAgents?.[0];
          if (motion.local && agent) this.pushTraffic(agent, parkedBody(v,vehicleMass[car.variant],true),
            obb, traffic.x-obb.x, traffic.z-obb.z);
          break;
        }
        if (this.reParkedBikes.some(b => Math.abs(b.y - car.y) < 1.8 && resolveCarObbVsObb(obb,
            { x:b.x, z:b.z, yaw:b.yaw, halfWidth:MOTORCYCLE_OBB_HALF_WIDTH, halfLength:MOTORCYCLE_OBB_HALF_LENGTH }).hit) ||
            resolveCarObbAgainstWorldParkedMotorcycles(obb, resolveCarObbVsObb, car.y).blocked) {
          v.x = v.z = v.spin = 0;
          break;
        }
        car.x = x; car.z = z; car.yaw = yaw;
        car.y = getCourtyardGroundY(x, z, car.y);
      }
      car.visual.root.position.set(car.x, car.y, car.z);
      car.visual.root.rotation.y = car.yaw;
      if (!v.x && !v.z && !v.spin) {
        this.parkedSlides.delete(id);
        if (motion.local) this.broadcastReParkedCarImpact(car);
      }
    }
  }

  private updateCarDriving(dtSec: number): void {
    const car = this.activeCar;
    if (!car) return;
    const storeNow = useLabStore.getState();
    const isWasted = storeNow.playerWasted;

    // When WASTED inside a car, keep the driver inside the cabin (do NOT eject onto the road)
    // and smoothly brake the wrecked vehicle to a halt until the player respawns.
    let throttle = 0;
    let steer = 0;
    let boost = false;
    let handbrake = isWasted;
    if (!isWasted) {
      throttle = this.virtualForward;
      steer = -this.virtualStrafe;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
      boost =
        this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint;
      handbrake = this.keys.has('Space');
    }

    const tank = this.fuel.tank(car.id, car.variant);
    throttle = tank.throttle(throttle, car.physics.speed);
    boost = tank.ml > 0 && boost;
    const damageNow = car.visual.getDamageState();
    const handlingImpairment = computeCarHandlingImpairment(damageNow);
    if (damageNow.integrity < 30) {
      handlingImpairment.topSpeedScale = Math.min(handlingImpairment.topSpeedScale, .78);
    }
    const previousHeading = car.physics.yaw;
    const step = stepCarPhysics(
      car.physics,
      { throttle, steer, boost, handbrake },
      car.variant,
      dtSec,
      handlingImpairment
    );
    moveDriverSlide(car.physics, step, dtSec);
    const metrics = getCarMetrics(car.variant);

    const nowMs = performance.now();
    const prevX = car.visual.root.position.x;
    const prevZ = car.visual.root.position.z;
    const carObbLocal = car.visual.getCollisionBox(0, 0, car.physics.yaw);
    const nose = sekeloaClearance(car.physics.yaw, carObbLocal.halfWidth, carObbLocal.halfLength,
      carObbLocal.x, carObbLocal.z);
    if (brakeAtMartabak(prevX, prevZ, car.physics, nose, step, dtSec)) this.notifySekeloaLimit();
    const intendedDist = Math.hypot(step.dx, step.dz);
    let nextX = prevX;
    let nextZ = prevZ;

    if (intendedDist > 1e-5) {
      // Exact 2D OBB SAT handles all parked world cars via resolveCarObbAgainstWorldParkedCars,
      // so skip coarse static AABB car/bike boxes here to eliminate oversized invisible box corners.
      const skipIds = vehicleCollisionSkipIds();

      const carOffX = carObbLocal.x;
      const carOffZ = carObbLocal.z;
      const carHalfWidth = carObbLocal.halfWidth;
      const carHalfLength = carObbLocal.halfLength;
      nextX = prevX + step.dx;
      nextZ = prevZ + step.dz;

      let hitIndoorWall = false;
      let wallBlocked = false;
      let wallPushX = 0;
      let wallPushZ = 0;
      let vehPushX = 0;
      let vehPushZ = 0;
      const trafficNormals = new Map<TrafficAgent, [number, number]>();
      const parkedHits = new Map<string, { box: CarObb2D; nx: number; nz: number }>();
      let bikePushX = 0, bikePushZ = 0;

      // 2-pass combined exact 2D OBB SAT solver across walls, traffic, static parked cars/bikes, and re-parked cars/bikes
      for (let solverPass = 0; solverPass < 2; solverPass += 1) {
        const beforeWallX = nextX;
        const beforeWallZ = nextZ;
        const moveRes = resolveCarMovement3Circle(
          prevX,
          prevZ,
          nextX,
          nextZ,
          car.physics.yaw,
          car.variant,
          car.groundY,
          storeNow.glassDoorOpen,
          storeNow.courtyardWcDoorsOpen,
          skipIds,
          car.targetLength,
          damageNow, carObbLocal
        );
        nextX = moveRes.x;
        nextZ = moveRes.z;
        if (moveRes.blocked || moveRes.hitIndoorWall) {
          wallBlocked = true;
          wallPushX += moveRes.x - beforeWallX;
          wallPushZ += moveRes.z - beforeWallZ;
        }
        if (moveRes.hitIndoorWall) {
          hitIndoorWall = true;
          break;
        }

        const beforeTrafficX = nextX;
        const beforeTrafficZ = nextZ;
        const tHit = this.courtyardHandle?.resolveCarTrafficCollision?.(
          {
            x: nextX + carOffX,
            z: nextZ + carOffZ,
            yaw: car.physics.yaw,
            halfWidth: carHalfWidth,
            halfLength: carHalfLength,
          },
          car.groundY
        );
        if (tHit?.blocked) {
          nextX = tHit.x - carOffX;
          nextZ = tHit.z - carOffZ;
          vehPushX += nextX - beforeTrafficX;
          vehPushZ += nextZ - beforeTrafficZ;
          for (const ag of tHit.hitAgents ?? (tHit.hitAgent ? [tHit.hitAgent] : [])) {
            if (!trafficNormals.has(ag)) trafficNormals.set(ag, [nextX-beforeTrafficX,nextZ-beforeTrafficZ]);
          }
        }

        const beforeWorldCarX = nextX;
        const beforeWorldCarZ = nextZ;
        const worldCarHit = resolveCarObbAgainstWorldParkedCars(
          {
            x: nextX + carOffX,
            z: nextZ + carOffZ,
            yaw: car.physics.yaw,
            halfWidth: carHalfWidth,
            halfLength: carHalfLength,
          },
          resolveCarObbVsObb,
          car.groundY
        );
        if (worldCarHit.blocked) {
          nextX = worldCarHit.x - carOffX;
          nextZ = worldCarHit.z - carOffZ;
          vehPushX += nextX - beforeWorldCarX;
          vehPushZ += nextZ - beforeWorldCarZ;
          const contacts = worldCarHit.hitCars;
          if (!contacts.length && worldCarHit.hitCarId) contacts.push({
            id: worldCarHit.hitCarId, x: worldCarHit.hitCarX, z: worldCarHit.hitCarZ, yaw: worldCarHit.hitCarYaw,
            halfLength: worldCarHit.hitCarHalfLength, halfWidth: worldCarHit.hitCarHalfWidth,
          });
          for (const box of contacts) if (!parkedHits.has(box.id)) {
            const hit = resolveCarObbVsObb({ x: beforeWorldCarX+carOffX, z: beforeWorldCarZ+carOffZ,
              yaw: car.physics.yaw, halfWidth: carHalfWidth, halfLength: carHalfLength }, box);
            parkedHits.set(box.id, { box, nx: hit.hit ? hit.pushX : nextX-beforeWorldCarX,
              nz: hit.hit ? hit.pushZ : nextZ-beforeWorldCarZ });
          }
        }

        for (let i = 0; i < this.reParkedCars.length; i += 1) {
          const pc = this.reParkedCars[i];
          if (Math.abs(pc.y - car.groundY) > 1.8) continue;
          const pcObb = pc.visual.getCollisionBox(pc.x,pc.z,pc.yaw);
          const obbRes = resolveCarObbVsObb(
            {
              x: nextX + carOffX,
              z: nextZ + carOffZ,
              yaw: car.physics.yaw,
              halfWidth: carHalfWidth,
              halfLength: carHalfLength,
            },
            pcObb
          );
          if (obbRes.hit) {
            nextX += obbRes.pushX;
            nextZ += obbRes.pushZ;
            vehPushX += obbRes.pushX;
            vehPushZ += obbRes.pushZ;
            if (!parkedHits.has(pc.id)) parkedHits.set(pc.id, {box:pcObb, nx:obbRes.pushX, nz:obbRes.pushZ});
          }
        }

        const beforeWorldBikeX = nextX;
        const beforeWorldBikeZ = nextZ;
        const worldBikeHit = resolveCarObbAgainstWorldParkedMotorcycles(
          {
            x: nextX + carOffX,
            z: nextZ + carOffZ,
            yaw: car.physics.yaw,
            halfWidth: carHalfWidth,
            halfLength: carHalfLength,
          },
          resolveCarObbVsObb,
          car.groundY
        );
        if (worldBikeHit.blocked) {
          nextX = worldBikeHit.x - carOffX;
          nextZ = worldBikeHit.z - carOffZ;
          vehPushX += nextX - beforeWorldBikeX;
          vehPushZ += nextZ - beforeWorldBikeZ;
          bikePushX += nextX - beforeWorldBikeX;
          bikePushZ += nextZ - beforeWorldBikeZ;
        }

        for (let i = 0; i < this.reParkedBikes.length; i += 1) {
          const rb = this.reParkedBikes[i];
          if (Math.abs(rb.tipTargetRad ?? 0) > 0.35 || Math.abs(rb.y - car.groundY) > 1.8) {
            continue;
          }
          const bikeObbRes = resolveCarObbVsObb(
            {
              x: nextX + carOffX,
              z: nextZ + carOffZ,
              yaw: car.physics.yaw,
              halfWidth: carHalfWidth,
              halfLength: carHalfLength,
            },
            {
              x: rb.x,
              z: rb.z,
              yaw: rb.yaw,
              halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
              halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
            }
          );
          if (bikeObbRes.hit) {
            nextX += bikeObbRes.pushX;
            nextZ += bikeObbRes.pushZ;
            vehPushX += bikeObbRes.pushX;
            vehPushZ += bikeObbRes.pushZ;
            bikePushX += bikeObbRes.pushX;
            bikePushZ += bikeObbRes.pushZ;
          }
        }
        // An unchanged pose cannot discover a new contact on a second SAT pass.
        if (nextX === beforeWallX && nextZ === beforeWallZ) break;
      }

      // Final static-wall clamp so post-wall vehicle/traffic pushes cannot shove the car inside buildings.
      if (!hitIndoorWall && (Math.abs(vehPushX) > 1e-5 || Math.abs(vehPushZ) > 1e-5)) {
        const beforeClampX = nextX;
        const beforeClampZ = nextZ;
        const clampRes = resolveCarMovement3Circle(
          prevX,
          prevZ,
          nextX,
          nextZ,
          car.physics.yaw,
          car.variant,
          car.groundY,
          storeNow.glassDoorOpen,
          storeNow.courtyardWcDoorsOpen,
          skipIds,
          car.targetLength,
          damageNow, carObbLocal
        );
        nextX = clampRes.x;
        nextZ = clampRes.z;
        if (clampRes.blocked || clampRes.hitIndoorWall) {
          wallBlocked = true;
          wallPushX += clampRes.x - beforeClampX;
          wallPushZ += clampRes.z - beforeClampZ;
        }
        if (clampRes.hitIndoorWall) {
          hitIndoorWall = true;
        }
      }

      const preSignedSpeed = car.physics.speed;
      const preSpeed = Math.abs(preSignedSpeed);
      if (hitIndoorWall) {
        nextX = prevX;
        nextZ = prevZ;
      }

      const driveFwdX = -Math.sin(car.physics.yaw);
      const driveFwdZ = -Math.cos(car.physics.yaw);
      const wallEval = evaluateCarWallCrash({
        preSignedSpeed, lateralVel: car.physics.lateralVel,
        driveFwdX,
        driveFwdZ,
        intendedDx: step.dx,
        intendedDz: step.dz,
        actualDx: nextX - prevX,
        actualDz: nextZ - prevZ,
        wallBlocked,
        wallPushX,
        wallPushZ,
      });
      const driver = () => driverBody(car.physics, vehicleMass[car.variant]);
      const source = {x: nextX+carOffX, z: nextZ+carOffZ, yaw:car.physics.yaw,
        halfWidth:carHalfWidth, halfLength:carHalfLength};
      let effectiveImpactSpeed = 0, targetObb: CarObb2D | undefined;
      const closingSpeeds = new Map<TrafficAgent, number>();
      for (const [ta, [nx,nz]] of trafficNormals) {
        const relSpd = this.pushTraffic(ta, driver(), source, nx, nz);
        closingSpeeds.set(ta,relSpd);
        if (relSpd > effectiveImpactSpeed) {
          effectiveImpactSpeed = relSpd;
          targetObb = {x:ta.root.position.x, z:ta.root.position.z, yaw:ta.root.rotation.y,
            halfWidth:ta.halfWidth, halfLength:ta.halfLength};
        }
        if (ta.kind === 'MOTOR' && relSpd >= 2.2) {
          this.triggerTrafficMotorKnockdown(
            ta,
            nextX,
            nextZ,
            Math.max(relSpd, 4.2),
            driveFwdX * preSignedSpeed,
            driveFwdZ * preSignedSpeed,
            preSpeed < 3.2
          );
        }
      }

      // Transfer momentum even below the damage threshold. Holding the throttle
      // against a bumper can overcome parking resistance without a crash sound.
      for (const [id, {box,nx,nz}] of parkedHits) {
        const body = driver();
        const force = handbrake ? 0 : -throttle * (driveFwdX*nx + driveFwdZ*nz) *
          body.mass * (throttle > 0 ? metrics.accelRate : 5.6) / Math.max(1e-6, Math.hypot(nx,nz));
        const closing = this.pushParkedCar(id,box,body,source,nx,nz,force);
        if (closing > effectiveImpactSpeed) {
          effectiveImpactSpeed = closing;
          targetObb = box;
        }
      }
      if (bikePushX || bikePushZ) {
        const closing = collideVehicles(driver(), fixedBarrier, bikePushX, bikePushZ);
        if (closing > effectiveImpactSpeed) {
          effectiveImpactSpeed = closing;
          targetObb = undefined;
        }
      }
      if (wallBlocked) {
        const nx = wallPushX || wallPushZ ? wallPushX : -wallEval.wallContactDirX;
        const nz = wallPushX || wallPushZ ? wallPushZ : -wallEval.wallContactDirZ;
        const closing = collideVehicles(driver(), fixedBarrier, nx, nz);
        if (closing > effectiveImpactSpeed) {
          effectiveImpactSpeed = closing;
          targetObb = undefined;
        }
      }

      if (effectiveImpactSpeed >= 2.4) {
        const contactOnTarget = targetObb
          ? computeClosestPointOnCarObb(
              targetObb.x,
              targetObb.z,
              targetObb.yaw,
              targetObb.halfLength,
              targetObb.halfWidth,
              nextX,
              nextZ
            )
          : null;

        let playerCrashPlayed = false;
        if (
          shouldAllowCarCrashCooldown(
            nowMs,
            this.lastCarCrashMs,
            this.lastCarCrashSpeed,
            effectiveImpactSpeed
          )
        ) {
          const hitInfo = contactOnTarget
            ? classifyWorldImpactZone(
                nextX,
                nextZ,
                car.physics.yaw,
                contactOnTarget.x,
                contactOnTarget.z,
                carHalfLength,
                carHalfWidth
              )
            : wallBlocked
              ? classifyWorldImpactZone(
                  nextX,
                  nextZ,
                  car.physics.yaw,
                  nextX + wallEval.wallContactDirX * 3.0,
                  nextZ + wallEval.wallContactDirZ * 3.0,
                  carHalfLength,
                  carHalfWidth
                )
              : {
                  zone: (preSignedSpeed >= 0 ? 'FRONT' : 'REAR') as 'FRONT' | 'REAR',
                  localOffsetX: THREE.MathUtils.clamp(-car.physics.steerSmoothed * 0.55, -0.7, 0.7),
                };
          const crashEval = car.visual.applyCrashImpact(
            hitInfo.zone,
            hitInfo.localOffsetX,
            effectiveImpactSpeed
          );
          if (crashEval.applied) {
            playerCrashPlayed = true;
            this.lastCarCrashMs = nowMs;
            this.lastCarCrashSpeed = effectiveImpactSpeed;
            soundEngine.playCarCrashCrunch(crashEval.dentStrength);
            this.gameFeel.trigger(
              crashEval.dentStrength >= 0.55 ? 'large' : 'medium',
              0.7 + crashEval.dentStrength * 0.5
            );
            if (crashEval.cabinDamage > 0 && !storeNow.playerWasted) {
              storeNow.applyPlayerDamage(crashEval.cabinDamage, 'Benturan Keras di Dalam Mobil');
              if (useLabStore.getState().playerWasted) {
                soundEngine.playWastedSound();
              }
            }
            this.broadcastActiveCarWorldEvent('IMPACT');
          }
        }

        for (const [ta, taRelSpd] of closingSpeeds) {
          if (!ta.crashCarId) continue;
          const taContact = computeClosestPointOnCarObb(
            nextX,
            nextZ,
            car.physics.yaw,
            carHalfLength,
            carHalfWidth,
            ta.root.position.x,
            ta.root.position.z
          );
          if (taRelSpd < 2.4) continue;
          const dent = damageWorldCarAtPoint(
            ta.crashCarId,
            taContact.x,
            taContact.z,
            taRelSpd,
            nowMs
          );
          if (dent?.applied && !playerCrashPlayed) {
            soundEngine.playCarCrashCrunch(dent.dentStrength);
            playerCrashPlayed = true;
          }
          ta.postHitStopSec = Math.max(ta.postHitStopSec ?? 0, .35 + Math.min(2.8, taRelSpd / 6.5));
        }
      }

      // Solid NPC interaction at low speed vs exact OBB 4-zone knockdown at >= 2.2 m/s
      const npcBox = car.visual.getCollisionBox(nextX,nextZ,car.physics.yaw);
      if (Math.abs(car.physics.speed) < 2.2 && this.courtyardHandle) {
        const npcSolid = this.courtyardHandle.resolveNpcCollision?.(
          nextX,
          nextZ,
          1.05,
          car.groundY,
          Math.abs(car.physics.speed),
          nowMs,
          'CAR'
        );
        if (npcSolid?.blocked && !isMotorcyclePositionIndoors(npcSolid.x, npcSolid.z)) {
          nextX = npcSolid.x;
          nextZ = npcSolid.z;
          car.physics.speed *= 0.85;
          if (npcSolid.bumpReaction) {
            this.playSpatialNpcVoice(npcSolid.bumpReaction, 'direct');
          }
        }
      } else if (Math.abs(car.physics.speed) >= 2.2 && this.courtyardHandle) {
        const npcCarHit = this.courtyardHandle.checkMotorcycleNpcHit?.(
          npcBox.x,
          car.groundY,
          npcBox.z,
          car.physics.yaw,
          car.physics.speed,
          nowMs,
          npcBox.halfWidth,
          npcBox.halfLength,
          true
        );
        if (npcCarHit) {
          this.trafficAudio.playImpactCrash(storeNow.audioVolume, storeNow.audioMuted);
          storeNow.recordMeleeHitFeedback(npcCarHit.displayName, npcCarHit.damageApplied, 2);
          this.playSpatialNpcVoice(npcCarHit, 'direct');
          car.physics.speed *= 0.86;
        }
      }
    } else {
      // Stationary/parked car safety depenetration against moving street traffic
      const idleObb = car.visual.getCollisionBox(prevX,prevZ,car.physics.yaw);
      const idleTrafficHit = this.courtyardHandle?.resolveCarTrafficCollision?.(
        idleObb,
        car.groundY
      );
      if (idleTrafficHit?.blocked) {
        const idleAgents =
          idleTrafficHit.hitAgents ?? (idleTrafficHit.hitAgent ? [idleTrafficHit.hitAgent] : []);
        for (const ta of idleAgents) {
          const velocity = trafficBody(ta);
          const impactSpd = this.pushTraffic(ta, driverBody(car.physics, vehicleMass[car.variant]), idleObb,
            idleTrafficHit.x-idleObb.x, idleTrafficHit.z-idleObb.z);
          if (ta.kind === 'MOTOR' && impactSpd >= 2.2) {
            this.triggerTrafficMotorKnockdown(ta, prevX, prevZ, Math.max(impactSpd,4), velocity.vx, velocity.vz, false);
          }
          if (ta.crashCarId && impactSpd >= 2.4) {
            const contactOnPlayer = computeClosestPointOnCarObb(
              idleObb.x,
              idleObb.z,
              car.physics.yaw,
              idleObb.halfLength,
              idleObb.halfWidth,
              ta.root.position.x,
              ta.root.position.z
            );
            const dent = damageWorldCarAtPoint(
              ta.crashCarId,
              contactOnPlayer.x,
              contactOnPlayer.z,
              impactSpd,
              nowMs
            );
            let playerDented = false;
            let bestStrength = dent?.applied ? dent.dentStrength : 0;
            if (
              shouldAllowCarCrashCooldown(nowMs, this.lastCarCrashMs, this.lastCarCrashSpeed, impactSpd)
            ) {
              const hitInfo = classifyWorldImpactZone(
                idleObb.x,
                idleObb.z,
                car.physics.yaw,
                ta.root.position.x,
                ta.root.position.z,
                idleObb.halfLength,
                idleObb.halfWidth
              );
              const playerEval = car.visual.applyCrashImpact(
                hitInfo.zone,
                hitInfo.localOffsetX,
                impactSpd
              );
              if (playerEval.applied) {
                this.lastCarCrashMs = nowMs;
                this.lastCarCrashSpeed = impactSpd;
                playerDented = true;
                bestStrength = Math.max(bestStrength, playerEval.dentStrength);
                this.broadcastActiveCarWorldEvent('IMPACT');
              }
            }
            if (dent?.applied || playerDented) {
              soundEngine.playCarCrashCrunch(bestStrength || 0.45);
              this.gameFeel.trigger(
                bestStrength >= 0.5 ? 'large' : 'medium',
                0.7 + bestStrength * 0.45
              );
            }
            ta.postHitStopSec = Math.max(ta.postHitStopSec ?? 0, .35 + Math.min(2.8,impactSpd/6.5));
          }
        }
        const skipIds = vehicleCollisionSkipIds();
        const clamped = resolveCarMovement3Circle(
          prevX,
          prevZ,
          idleTrafficHit.x - (idleObb.x-prevX),
          idleTrafficHit.z - (idleObb.z-prevZ),
          car.physics.yaw,
          car.variant,
          car.groundY,
          storeNow.glassDoorOpen,
          storeNow.courtyardWcDoorsOpen,
          skipIds,
          car.targetLength, damageNow, car.visual.getCollisionBox(0,0,car.physics.yaw)
        );
        if (!clamped.hitIndoorWall) {
          nextX = clamped.x;
          nextZ = clamped.z;
        }
      }
    }

    const peer = this.peerContacts.solve(useMultiplayerStore.getState().remoteStates, car.physics,
      this.playerPos, nextX, nextZ, Date.now(), car.variant, car.targetLength, this.contactSync(car.id),
      car.visual.getCollisionBox(0,0,car.physics.yaw));
    nextX = peer.x;
    nextZ = peer.z;
    if (peer.impact > 2 && shouldAllowCarCrashCooldown(nowMs, this.lastCarCrashMs, this.lastCarCrashSpeed, peer.impact)) {
      const bounds = car.visual.getCollisionBox(nextX,nextZ,car.physics.yaw);
      const hit = classifyWorldImpactZone(bounds.x, bounds.z, bounds.yaw, bounds.x-peer.nx*bounds.halfLength,
        bounds.z-peer.nz*bounds.halfLength, bounds.halfLength, bounds.halfWidth);
      const dent = car.visual.applyCrashImpact(hit.zone, hit.localOffsetX, peer.impact);
      if (dent.applied) {
        this.lastCarCrashMs = nowMs;
        this.lastCarCrashSpeed = peer.impact;
        soundEngine.playCarCrashCrunch(dent.dentStrength);
        this.broadcastActiveCarWorldEvent('IMPACT');
      }
    }
    const limit = limitSekeloaPlayer(nextX, nextZ, nose, car.physics);
    if (limit) {
      nextX = limit.x;
      nextZ = limit.z;
      step.speedKmh = Math.round(Math.abs(car.physics.speed) * 3.6);
      step.isBraking = true;
      this.notifySekeloaLimit();
    }
    const nextGroundY = getCourtyardGroundY(nextX, nextZ, car.groundY);
    const carVert = stepVehicleVerticalPhysics(
      car.groundY,
      nextGroundY,
      car.verticalVelocity,
      dtSec,
      14
    );
    car.groundY = carVert.groundY;
    car.verticalVelocity = carVert.verticalVelocity;

    const fwdX = -Math.sin(car.physics.yaw);
    const fwdZ = -Math.cos(car.physics.yaw);
    const frontGroundY = getCourtyardGroundY(nextX + fwdX * 1.4, nextZ + fwdZ * 1.4, nextGroundY);
    const rearGroundY = getCourtyardGroundY(nextX - fwdX * 1.4, nextZ - fwdZ * 1.4, nextGroundY);
    const targetSlopePitch = carVert.isAirborne
      ? THREE.MathUtils.clamp(car.verticalVelocity * 0.026, -0.22, 0.14)
      : THREE.MathUtils.clamp(Math.atan2(frontGroundY - rearGroundY, 2.8), -0.24, 0.24);
    const carSlopeAlpha = 1 - Math.exp(-10 * dtSec);
    car.slopePitchX = THREE.MathUtils.lerp(car.slopePitchX, targetSlopePitch, carSlopeAlpha);
    if (carVert.landed && carVert.landingImpactSpeed >= 3.0) {
      car.slopePitchX = Math.max(-0.22, car.slopePitchX - Math.min(0.14, carVert.landingImpactSpeed * 0.016));
      this.gameFeel.trigger('small', Math.min(0.75, carVert.landingImpactSpeed * 0.08));
    }

    car.visual.root.position.set(nextX, car.groundY, nextZ);
    car.visual.root.rotation.y = car.physics.yaw;
    car.visual.setSuspension(car.slopePitchX + car.physics.accelPitchX, car.physics.bodyRollZ);
    car.visual.setBraking(step.isBraking);
    const actualCarFwdDist = (nextX - prevX) * fwdX + (nextZ - prevZ) * fwdZ;
    tank.travel(Math.hypot(nextX - prevX, nextZ - prevZ), step.boosting);
    car.visual.spinWheels(actualCarFwdDist / getCarMetrics(car.variant).wheelRadius);
    car.visual.setSteerAngle(step.visualSteerAngle);
    car.visual.updateEffects(dtSec, car.physics.speed);

    if (this.carDriftScreechCooldownSec > 0) {
      this.carDriftScreechCooldownSec = Math.max(0, this.carDriftScreechCooldownSec - dtSec);
    }
    if (step.isDrifting && this.carDriftScreechCooldownSec <= 0) {
      this.trafficAudio.playBrakeScreech(
        2.2,
        THREE.MathUtils.clamp(Math.abs(step.slipAngleRad) * 2.2, 0.35, 0.9),
        false,
        storeNow.audioVolume,
        storeNow.audioMuted
      );
      this.carDriftScreechCooldownSec = 0.55;
    }

    this.playerPos.set(nextX, car.groundY + PLAYER_EYE_HEIGHT, nextZ);
    this.localAvatarYaw = car.physics.yaw;

    // Seamless Betuah <-> Lab zone tracking
    if (isInsideSeamlessBetuahZone(nextX, nextZ)) {
      if (storeNow.activeLocation !== 'BETUAH') {
        storeNow.setActiveLocationZone('BETUAH');
      }
    } else if (
      storeNow.activeLocation === 'BETUAH' &&
      (nextX > -44.6 + DIPATI_UKUR_SHIFT_X || nextZ > BETUAH_WORLD_ANCHOR.z + 14.0)
    ) {
      storeNow.setActiveLocationZone('LAB');
    }

    const baseRoamingFov = computeResponsiveFov(ROAMING_FOV, this.camera.aspect || 16 / 9, 64);
    const speedRatio = Math.min(1, Math.abs(car.physics.speed) / metrics.boostTopSpeed);

    // Keep a driver's view relative to the cabin even while reversing or
    // looking sideways. The chase camera leads with a fraction of the turn.
    const inCabin = storeNow.cameraMode === 'FPS';
    const headingChange = car.physics.yaw - previousHeading;
    if (inCabin) this.yaw += headingChange;
    const shouldAlignCam =
      car.physics.speed > 0.55 &&
      ((Math.abs(steer) > 0.05 && nowMs - this.lastMouseMoveMs > 550) ||
        nowMs - this.lastMouseMoveMs > 850);
    if (shouldAlignCam) {
      if (!inCabin) this.yaw += .42 * headingChange;
      // Low-speed steering moves the axle sideways without a skid.
      const drift = inCabin ? 0 : THREE.MathUtils.smoothstep(car.physics.speed, 8, 15) *
        THREE.MathUtils.clamp(step.slipAngleRad * .30, -.10, .10);
      const targetCamYaw = car.physics.yaw - drift;
      let yawDiff = ((targetCamYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      const camFollowRate = 6.8 + speedRatio * 2.2;
      this.yaw += yawDiff * (1 - Math.exp(-camFollowRate * dtSec));
    }

    const targetFov = baseRoamingFov + speedRatio * (step.boosting ? 9.5 : 5.0);
    if (Math.abs(this.camera.fov - targetFov) > 0.03) {
      this.camera.fov = THREE.MathUtils.lerp(
        this.camera.fov,
        targetFov,
        1 - Math.exp(-7 * dtSec)
      );
      this.camera.updateProjectionMatrix();
    }

    car.visual.setCabinView(inCabin ? metrics.hoodEyeHeight : undefined);
    if (this.carCabin) this.carCabin.root.visible = inCabin;
    if (inCabin) {
      if (!this.carCabin) {
        this.carCabin = createCarCabin();
        this.drivableCarsGroup.add(this.carCabin.root);
      }
      this.carCabin.update(this.camera, car.visual.root, metrics,
        car.slopePitchX + car.physics.accelPitchX, car.physics.bodyRollZ,
        step.visualSteerAngle, car.physics.speed, car.visual.getDamageState(), car.targetLength,
        car.visual.getRecordedImpacts);
      this.camera.rotation.set(this.pitch + car.slopePitchX, this.yaw, car.physics.bodyRollZ * 0.3, 'YXZ');
      this.lastTppShowLocalAvatar = false;
      this.lastTppHideFpViewmodel = true;
      this.lastTppEffectiveDist = 0;
    } else {
      this.tppAnchorScratch.set(nextX, car.groundY + metrics.chaseHeight - 0.55, nextZ);
      const camResult = this.tppCamera.update({
        anchorPos: this.tppAnchorScratch,
        yaw: this.yaw,
        pitch: this.pitch,
        roll: car.physics.bodyRollZ * 0.2,
        cameraMode: 'TPP',
        tppDistance: Math.max(storeNow.tppDistance, metrics.chaseDist),
        tppHeight: Math.max(storeNow.tppHeight, 0.72),
        tppSmoothness: storeNow.tppSmoothness,
        dtSec,
        collision: {
          location: storeNow.activeLocation,
          playerInLabRoom: false,
          glassDoorOpen: storeNow.glassDoorOpen,
          courtyardWcDoorsOpen: storeNow.courtyardWcDoorsOpen,
          betuahFloor: storeNow.betuahFloor,
          betuahInClub: false,
          betuahWcDoorOpen: storeNow.betuahWcDoorOpen,
          betuahClubDoorOpen: storeNow.betuahClubDoorOpen,
        },
      });
      this.camera.position.copy(camResult.position);
      this.camera.rotation.set(camResult.pitch, camResult.yaw, camResult.roll, 'YXZ');
      // Driver sits inside tinted car cabin (never floating on top of car roof!)
      this.lastTppShowLocalAvatar = false;
      this.lastTppHideFpViewmodel = true;
      this.lastTppEffectiveDist = camResult.effectiveDistance;
    }

    soundEngine.updateCarEngine(!isWasted && tank.ml > 0, isWasted ? 0 : speedRatio, !isWasted && step.boosting);

    const carIntegrity = car.visual.getDamageState().integrity;
    const hudSig = `CAR|${car.variant}|${step.speedKmh}|${step.boosting ? 1 : 0}|${step.gear}|${carIntegrity}`;
    if (hudSig !== this.lastBikeHudSig && nowMs - this.lastBikeHudPushMs >= 95) {
      this.lastBikeHudSig = hudSig;
      this.lastBikeHudPushMs = nowMs;
      storeNow.setRidingMotorcycle({
        variant: car.variant,
        vehicleKind: 'CAR',
        label: DRIVABLE_CAR_LABELS[car.variant],
        speedKmh: step.speedKmh,
        boosting: step.boosting,
        gear: step.gear,
        integrity: carIntegrity,
      });
    }
  }

  private mountHoveredMotorcycle(): void {
    const candidate = this.hoveredBikeCandidate;
    if (!candidate || this.activeBike) return;
    if (this.ragdollTimerSec > 0.55) return;
    const nowMs = performance.now();
    if (nowMs - this.lastBikeToggleMs < 220) return;
    this.lastBikeToggleMs = nowMs;

    const lab = useLabStore.getState();
    if (lab.activeEmote) {
      lab.setActiveEmote(null);
    }
    this.isAirborne = false;
    this.verticalVelocity = 0;
    this.jumpOffsetY = 0;
    this.jumpPrepRemainingSec = 0;
    this.jumpBufferRemainingSec = 0;
    this.resetRagdollState();

    let bikeX = 0;
    let bikeY = 0;
    let bikeZ = 0;
    let bikeYaw = this.yaw;
    let variant: OpenSourceBikeVariant = 'MATIC';
    let bodyHex = 0x1e3a8a;
    let sourceParkedId: string | null = null;
    let visual: DrivableMotorcycleVisualHandle;
    let id = '';
    let initialTipRad = 0.085;

    if (candidate.kind === 'REGISTRY') {
      const entry = candidate.entry;
      if (entry.taken) return;
      entry.bikeRoot.getWorldPosition(this._bikeWorldPos);
      bikeX = this._bikeWorldPos.x;
      bikeY = this._bikeWorldPos.y;
      bikeZ = this._bikeWorldPos.z;
      bikeYaw = computeWorldYawFromBikeRoot(entry.bikeRoot);
      variant = entry.variant;
      bodyHex = entry.bodyHex;
      sourceParkedId = entry.id;
      id = entry.id;
      entry.bikeRoot.visible = false;
      setParkedMotorcycleTaken(entry.id, true);
      visual = createDrivableMotorcycleVisual(variant, bodyHex, { active: true });
      this.drivableBikesGroup.add(visual.root);
      initialTipRad = 0.085;
    } else {
      const entry = candidate.entry;
      const idx = this.reParkedBikes.indexOf(entry);
      if (idx >= 0) {
        this.reParkedBikes.splice(idx, 1);
      }
      bikeX = entry.x;
      bikeY = entry.y;
      bikeZ = entry.z;
      bikeYaw = entry.yaw;
      variant = entry.variant;
      bodyHex = entry.bodyHex;
      sourceParkedId = entry.sourceParkedId;
      id = entry.id;
      visual = entry.visual;
      visual.setActiveState(true);
      visual.setPitch(0);
      initialTipRad = entry.tipCurrentRad ?? entry.tipTargetRad ?? 0.085;
    }

    const preMountPos = { x: this.playerPos.x, z: this.playerPos.z };
    const groundY = getCourtyardGroundY(bikeX, bikeZ, bikeY);
    const relX = this.playerPos.x - bikeX;
    const relZ = this.playerPos.z - bikeZ;
    const sideDot = relX * Math.cos(bikeYaw) - relZ * Math.sin(bikeYaw);
    const side: 1 | -1 = Math.abs(sideDot) > 0.08 ? (sideDot >= 0 ? 1 : -1) : -1;
    const isFallen = Math.abs(initialTipRad) > 0.25;
    const mode: BikeTransitionMode = isFallen ? 'LIFT_AND_MOUNT' : 'MOUNT';
    const durationSec = isFallen ? 1.12 : 0.62;
    const initEval = evaluateBikeTransition({
      mode,
      elapsedSec: 0,
      durationSec,
      fromTipRad: initialTipRad,
      side,
    });

    visual.root.position.set(bikeX, groundY + initEval.bikeLiftY, bikeZ);
    visual.root.rotation.y = bikeYaw;
    visual.setLean(initEval.bikeLeanRad);

    const physics = createInitialMotorcyclePhysics(bikeYaw);
    physics.leanZ = initEval.bikeLeanRad;

    this.activeBike = {
      id,
      sourceParkedId,
      variant,
      bodyHex,
      visual,
      physics,
      groundY,
      verticalVelocity: 0,
      slopePitchX: 0,
      lastBraking: false,
      lastBoosting: false,
      preMountPos,
      transition: {
        mode,
        elapsedSec: 0,
        durationSec,
        fromTipRad: initialTipRad,
        side,
        startPlayerX: this.playerPos.x,
        startPlayerZ: this.playerPos.z,
        lastEval: initEval,
      },
    };
    const tank = this.fuel.mount(this.activeBike);
    this.hoveredBikeCandidate = null;
    this.localAvatarYaw = bikeYaw;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -0.35, 0.25);

    lab.setHoveredTarget(null);
    lab.setRidingMotorcycle({
      variant,
      label: DRIVABLE_BIKE_LABELS[variant],
      speedKmh: 0,
      boosting: false,
    });
    this.lastBikeHudSig = `${variant}|0|0`;
    this.lastBikeHudPushMs = performance.now();
    soundEngine.playBikeMount(true);
    soundEngine.updateBikeEngine(tank.ml > 0, 0, false);

    const myId = useMultiplayerStore.getState().playerId;
    multiplayerService.broadcastWorldBikeEvent('MOUNT', {
      id,
      sourceParkedId,
      variant,
      fuelMl: this.fuel.tank(id, variant).ml,
      bodyHex,
      status: 'RIDDEN',
      riderId: myId,
      x: bikeX,
      y: groundY,
      z: bikeZ,
      yaw: bikeYaw,
      leanZ: 0,
    });

    multiplayerService.forceBroadcastPlayerState({
      position: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
      rotation: { yaw: bikeYaw, pitch: this.pitch },
      animation_state: 'seated',
      seated_pc_id: null,
      emote: null,
      bike: {
        variant,
        bodyHex,
        leanZ: 0,
        speed: 0,
        pitchX: 0,
        braking: false,
        boosting: false,
        worldBikeId: id,
      },
      ragdoll: false,
    });
  }

  private removeReParkedBikeById(bikeId: string): void {
    for (let i = this.reParkedBikes.length - 1; i >= 0; i -= 1) {
      if (this.reParkedBikes[i].id === bikeId) {
        this.reParkedBikes[i].visual.dispose();
        this.reParkedBikes.splice(i, 1);
      }
    }
  }

  private resolveReParkedBikeCollision(
    x: number,
    z: number,
    groundY: number,
    radius: number
  ): { x: number; z: number; blocked: boolean; roofY: number | null } {
    let rx = x;
    let rz = z;
    let blocked = false;
    let roofY: number | null = null;
    const minDist = radius + 0.38;
    const minDistSq = minDist * minDist;
    for (let i = 0; i < this.reParkedBikes.length; i += 1) {
      const entry = this.reParkedBikes[i];
      if (Math.abs(entry.y - groundY) > 1.65) continue;
      const vehicleTopY = entry.y + 1.05;
      const fwdX = -Math.sin(entry.yaw);
      const fwdZ = -Math.cos(entry.yaw);
      for (const off of [-0.44, 0.44]) {
        const cx = entry.x + fwdX * off;
        const cz = entry.z + fwdZ * off;
        const dx = rx - cx;
        const dz = rz - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDistSq) {
          if (groundY >= vehicleTopY - 0.34) {
            roofY = roofY === null ? vehicleTopY : Math.max(roofY, vehicleTopY);
            break;
          }
          blocked = true;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = minDist - dist;
            rx += (dx / dist) * push;
            rz += (dz / dist) * push;
          } else {
            rx += minDist;
          }
        }
      }
    }
    return { x: rx, z: rz, blocked, roofY };
  }

  private dismountMotorcycle(options?: {
    skipSpawnReparked?: boolean;
    skipBroadcast?: boolean;
    immediate?: boolean;
  }): void {
    const bike = this.activeBike;
    if (!bike) return;
    const nowMs = performance.now();
    if (!options?.immediate && !options?.skipSpawnReparked && nowMs - this.lastBikeToggleMs < 220) {
      return;
    }
    this.lastBikeToggleMs = nowMs;

    const shouldAnimate =
      !options?.immediate &&
      !options?.skipSpawnReparked &&
      !options?.skipBroadcast &&
      Math.abs(bike.physics.speed) <= 4.5;

    if (shouldAnimate) {
      if (bike.transition?.mode === 'DISMOUNT') return;
      const bikeX = bike.visual.root.position.x;
      const bikeZ = bike.visual.root.position.z;
      const bikeY = getCourtyardGroundY(bikeX, bikeZ, bike.groundY);
      bike.groundY = bikeY;
      const bikeYaw = bike.physics.yaw;
      const lab = useLabStore.getState();
      const safeSpot = findSafeDismountPosition(
        bikeX,
        bikeZ,
        bikeYaw,
        bike.preMountPos.x,
        bike.preMountPos.z,
        lab.glassDoorOpen,
        lab.courtyardWcDoorsOpen,
        bikeY
      );
      const relX = safeSpot.x - bikeX;
      const relZ = safeSpot.z - bikeZ;
      const sideDot = relX * Math.cos(bikeYaw) - relZ * Math.sin(bikeYaw);
      const side: 1 | -1 = Math.abs(sideDot) > 0.08 ? (sideDot >= 0 ? 1 : -1) : -1;
      const durationSec = 0.42;
      const initEval = evaluateBikeTransition({
        mode: 'DISMOUNT',
        elapsedSec: 0,
        durationSec,
        fromTipRad: bike.physics.leanZ,
        side,
      });
      bike.transition = {
        mode: 'DISMOUNT',
        elapsedSec: 0,
        durationSec,
        fromTipRad: bike.physics.leanZ,
        side,
        startPlayerX: bikeX,
        startPlayerZ: bikeZ,
        targetDismountPos: safeSpot,
        lastEval: initEval,
      };
      soundEngine.updateBikeEngine(false, 0, false);
      soundEngine.playBikeMount(false);
      return;
    }

    this.finalizeDismountMotorcycle(options);
  }

  private finalizeDismountMotorcycle(options?: {
    skipSpawnReparked?: boolean;
    skipBroadcast?: boolean;
    targetDismountPos?: { x: number; z: number };
  }): void {
    const bike = this.activeBike;
    if (!bike) return;

    const bikeX = bike.visual.root.position.x;
    const bikeZ = bike.visual.root.position.z;
    const bikeY = getCourtyardGroundY(bikeX, bikeZ, bike.groundY);
    bike.groundY = bikeY;
    const bikeYaw = bike.physics.yaw;
    this.fuel.reset();
    const worldBikeId = bike.id || `reparked-${++this.nextReParkedBikeSeq}`;

    if (options?.skipSpawnReparked) {
      bike.visual.dispose();
    } else {
      // Leave bike parked cleanly with kickstand lean at current spot
      bike.visual.setActiveState(false);
      bike.visual.setBraking(false);
      bike.visual.setPitch(0);
      bike.visual.setLean(0.085);
      bike.visual.root.position.set(bikeX, bikeY, bikeZ);
      bike.visual.root.rotation.y = bikeYaw;

      this.removeReParkedBikeById(worldBikeId);
      this.reParkedBikes.push({
        id: worldBikeId,
        sourceParkedId: bike.sourceParkedId,
        variant: bike.variant,
        bodyHex: bike.bodyHex,
        visual: bike.visual,
        x: bikeX,
        y: bikeY,
        z: bikeZ,
        yaw: bikeYaw,
      });
      if (this.reParkedBikes.length > 24) {
        const oldest = this.reParkedBikes.shift();
        if (oldest) {
          oldest.visual.dispose();
          if (oldest.sourceParkedId) {
            setParkedMotorcycleTaken(oldest.sourceParkedId, false);
          }
          multiplayerService.broadcastWorldBikeEvent('RESTORE', {
            id: oldest.id,
            sourceParkedId: oldest.sourceParkedId,
            variant: oldest.variant,
            fuelMl: this.fuel.tank(oldest.id, oldest.variant).ml,
            bodyHex: oldest.bodyHex,
            status: 'PARKED',
            riderId: null,
            x: oldest.x,
            y: oldest.y,
            z: oldest.z,
            yaw: oldest.yaw,
            leanZ: 0.085,
          });
        }
      }
    }

    const wasAnimatedDismount = bike.transition?.mode === 'DISMOUNT';
    this.activeBike = null;
    soundEngine.updateBikeEngine(false, 0, false);
    if (!wasAnimatedDismount) {
      soundEngine.playBikeMount(false);
    }

    // Place player cleanly on a guaranteed non-colliding walkable spot beside the bike (fallback to pre-mount spot)
    const lab = useLabStore.getState();
    const safeSpot =
      options?.targetDismountPos ??
      findSafeDismountPosition(
        bikeX,
        bikeZ,
        bikeYaw,
        bike.preMountPos.x,
        bike.preMountPos.z,
        lab.glassDoorOpen,
        lab.courtyardWcDoorsOpen,
        bikeY
      );
    const groundY = getCourtyardGroundY(safeSpot.x, safeSpot.z, bikeY);
    this.playerPos.set(safeSpot.x, groundY + PLAYER_EYE_HEIGHT, safeSpot.z);
    this.localAvatarYaw = bikeYaw;
    this.isAirborne = false;
    this.verticalVelocity = 0;
    this.jumpOffsetY = 0;
    this.jumpPrepRemainingSec = 0;
    this.jumpBufferRemainingSec = 0;
    this.airVelX = 0;
    this.airVelZ = 0;

    const baseRoamingFov = computeResponsiveFov(ROAMING_FOV, this.camera.aspect || 16 / 9, 64);
    if (Math.abs(this.camera.fov - baseRoamingFov) > 0.05) {
      this.camera.fov = baseRoamingFov;
      this.camera.updateProjectionMatrix();
    }

    lab.setRidingMotorcycle(null);
    this.lastBikeHudSig = '';
    if (!options?.skipBroadcast && !options?.skipSpawnReparked) {
      multiplayerService.broadcastWorldBikeEvent('PARK', {
        id: worldBikeId,
        sourceParkedId: bike.sourceParkedId,
        variant: bike.variant,
        fuelMl: this.fuel.tank(bike.id, bike.variant).ml,
        bodyHex: bike.bodyHex,
        status: 'PARKED',
        riderId: null,
        x: bikeX,
        y: bikeY,
        z: bikeZ,
        yaw: bikeYaw,
        leanZ: 0.085,
      });
    }
    multiplayerService.forceBroadcastPlayerState({
      position: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
      rotation: { yaw: bikeYaw, pitch: this.pitch },
      animation_state: 'idle',
      seated_pc_id: null,
      emote: null,
      bike: null,
      hp: lab.playerHealth,
      wasted: lab.playerWasted,
      ragdoll: this.ragdollTimerSec > 0,
    });
  }

  // Either the rider or the traffic step can reach contact first. Use the
  // closing speed before the solver transfers momentum, even on a tiny overlap.
  private handleBikeTrafficImpact = (
    agent: TrafficAgent, speed: number, pushX: number, pushZ: number, ridingSpeed = 0
  ): void => {
    const bike = this.activeBike;
    if (!bike || speed < 2.8 || useLabStore.getState().playerWasted) return;
    const { x, z } = bike.visual.root.position;
    const { yaw } = bike.physics;
    const target = agent.root.position;
    const len = Math.hypot(pushX, pushZ) || 1;
    const nx = pushX / len, nz = pushZ / len;
    if (agent.kind === 'MOTOR') {
      this.triggerTrafficMotorKnockdown(agent, x, z, speed, -nx * speed, -nz * speed);
    } else if (agent.crashCarId && speed >= 3.2) {
      const contact = computeClosestPointOnCarObb(
        x, z, yaw, MOTORCYCLE_OBB_HALF_LENGTH, MOTORCYCLE_OBB_HALF_WIDTH, target.x, target.z
      );
      const dent = damageWorldCarAtPoint(
        agent.crashCarId, contact.x, contact.z, Math.max(speed * 0.85, 4.5), performance.now()
      );
      if (dent?.applied) soundEngine.playCarCrashCrunch(dent.dentStrength * 0.85);
      agent.postHitStopSec = Math.max(agent.postHitStopSec ?? 0, 2.2);
    }
    const crash = evaluateMotorcycleTrafficCrash(speed);
    if (!crash) return;
    // Carry the rider forward on a frontal crash, away from traffic on a side/rear hit.
    const fx = -Math.sin(yaw) * Math.sign(ridingSpeed);
    const fz = -Math.cos(yaw) * Math.sign(ridingSpeed);
    const frontal = Math.abs(ridingSpeed) > 2 && fx * nx + fz * nz < -0.65;
    const side = bike.physics.leanZ >= 0 ? 1.4 : -1.4;
    this.crashOffMotorcycle({
      throwVelX: frontal ? fx * crash.throwSpeed * 0.75 + Math.cos(yaw) * side : nx * crash.throwSpeed,
      throwVelZ: frontal ? fz * crash.throwSpeed * 0.75 - Math.sin(yaw) * side : nz * crash.throwSpeed,
      impactSpeed: speed,
      damage: crash.damage,
      cause: crash.cause,
      isCarImpact: agent.kind !== 'MOTOR',
      vehicleX: target.x,
      vehicleZ: target.z,
    });
  };

  private crashOffMotorcycle(options: {
    throwVelX: number;
    throwVelZ: number;
    impactSpeed: number;
    damage: number;
    cause: string;
    isCarImpact: boolean;
    vehicleX?: number;
    vehicleZ?: number;
  }): void {
    const bike = this.activeBike;
    if (!bike) return;

    const lab = useLabStore.getState();
    const bikeX = bike.visual.root.position.x;
    const bikeZ = bike.visual.root.position.z;
    const bikeY = getCourtyardGroundY(bikeX, bikeZ, bike.groundY);
    bike.groundY = bikeY;
    const bikeYaw = bike.physics.yaw;
    const fallSide: 1 | -1 = bike.physics.leanZ >= 0 ? 1 : -1;
    this.fuel.reset();
    const worldBikeId = bike.id || `reparked-${++this.nextReParkedBikeSeq}`;
    const slideVelX = options.throwVelX * 0.32;
    const slideVelZ = options.throwVelZ * 0.32;

    // Drop bike onto its side with a short realistic skid so player can pick it back up with E
    bike.visual.setActiveState(false);
    bike.visual.setBraking(false);
    bike.visual.setPitch(0);
    bike.visual.root.position.set(bikeX, bikeY, bikeZ);
    bike.visual.root.rotation.y = bikeYaw;

    this.removeReParkedBikeById(worldBikeId);
    this.reParkedBikes.push({
      id: worldBikeId,
      sourceParkedId: bike.sourceParkedId,
      variant: bike.variant,
      bodyHex: bike.bodyHex,
      visual: bike.visual,
      x: bikeX,
      y: bikeY,
      z: bikeZ,
      yaw: bikeYaw,
      tipCurrentRad: bike.physics.leanZ,
      tipTargetRad: fallSide * 1.24,
      slideVelX,
      slideVelZ,
      needsRestSync: true,
    });
    if (this.reParkedBikes.length > 24) {
      const oldest = this.reParkedBikes.shift();
      if (oldest) {
        oldest.visual.dispose();
        if (oldest.sourceParkedId) {
          setParkedMotorcycleTaken(oldest.sourceParkedId, false);
        }
        multiplayerService.broadcastWorldBikeEvent('RESTORE', {
          id: oldest.id,
          sourceParkedId: oldest.sourceParkedId,
          variant: oldest.variant,
          fuelMl: this.fuel.tank(oldest.id, oldest.variant).ml,
          bodyHex: oldest.bodyHex,
          status: 'PARKED',
          riderId: null,
          x: oldest.x,
          y: oldest.y,
          z: oldest.z,
          yaw: oldest.yaw,
          leanZ: 0.085,
        });
      }
    }

    this.activeBike = null;
    this.lastBikeToggleMs = performance.now();
    soundEngine.updateBikeEngine(false, 0, false);
    this.trafficAudio.playImpactCrash(lab.audioVolume, lab.audioMuted);

    const safeSpot = findSafeDismountPosition(
      bikeX,
      bikeZ,
      bikeYaw,
      bike.preMountPos.x,
      bike.preMountPos.z,
      lab.glassDoorOpen,
      lab.courtyardWcDoorsOpen,
      bikeY
    );
    const throwLen = Math.hypot(options.throwVelX, options.throwVelZ);
    const throwNormX = throwLen > 0.01 ? options.throwVelX / throwLen : -Math.sin(bikeYaw);
    const throwNormZ = throwLen > 0.01 ? options.throwVelZ / throwLen : -Math.cos(bikeYaw);
    const launchSkip = getTakenCarColliderIds();
    const saddleLaunch = resolvePlayerMovement(
      bikeX,
      bikeZ,
      bikeX + throwNormX * 0.22,
      bikeZ + throwNormZ * 0.22,
      undefined,
      undefined,
      lab.glassDoorOpen,
      lab.courtyardWcDoorsOpen,
      bikeY,
      launchSkip.size > 0 ? launchSkip : undefined
    );
    const launchX = isMotorcyclePositionIndoors(saddleLaunch.x, saddleLaunch.z)
      ? safeSpot.x
      : saddleLaunch.x;
    const launchZ = isMotorcyclePositionIndoors(saddleLaunch.x, saddleLaunch.z)
      ? safeSpot.z
      : saddleLaunch.z;
    const groundY = getCourtyardGroundY(launchX, launchZ, bikeY);
    this.playerPos.set(launchX, groundY + PLAYER_EYE_HEIGHT, launchZ);
    this.jumpOffsetY = 0.36;
    this.localAvatarYaw = bikeYaw;

    const baseRoamingFov = computeResponsiveFov(ROAMING_FOV, this.camera.aspect || 16 / 9, 64);
    if (Math.abs(this.camera.fov - baseRoamingFov) > 0.05) {
      this.camera.fov = baseRoamingFov;
      this.camera.updateProjectionMatrix();
    }

    lab.setRidingMotorcycle(null);
    this.lastBikeHudSig = '';
    this.bikeDamageCooldownSec = 1.2;

    if (options.damage > 0) {
      lab.applyPlayerDamage(options.damage, options.cause);
    }
    const postLab = useLabStore.getState();
    if (postLab.playerWasted) {
      soundEngine.playWastedSound();
    }

    this.triggerVehicleRagdoll({
      impactVelX: options.throwVelX,
      impactVelZ: options.throwVelZ,
      speed: options.impactSpeed,
      isCar: options.isCarImpact,
      vehicleX: options.vehicleX ?? bikeX,
      vehicleZ: options.vehicleZ ?? bikeZ,
      pushOutX: launchX,
      pushOutZ: launchZ,
    });
    this.verticalVelocity = Math.min(
      3.15,
      Math.max(this.verticalVelocity, 2.35 + Math.min(1.45, options.impactSpeed * 0.14))
    );
    this.ragdollTumblePitch = -0.45;

    multiplayerService.broadcastWorldBikeEvent('CRASH', {
      id: worldBikeId,
      sourceParkedId: bike.sourceParkedId,
      variant: bike.variant,
      fuelMl: this.fuel.tank(bike.id, bike.variant).ml,
      bodyHex: bike.bodyHex,
      status: 'FALLEN',
      riderId: null,
      x: bikeX,
      y: bikeY,
      z: bikeZ,
      yaw: bikeYaw,
      leanZ: fallSide * 1.24,
      slideVelX,
      slideVelZ,
    });

    multiplayerService.forceBroadcastPlayerState({
      position: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
      rotation: { yaw: bikeYaw, pitch: this.pitch },
      animation_state: 'idle',
      seated_pc_id: null,
      emote: null,
      bike: null,
      hp: postLab.playerHealth,
      wasted: postLab.playerWasted,
      ragdoll: true,
    });
  }

  private updateFallenReParkedBikes(dtSec: number): void {
    if (this.reParkedBikes.length === 0) return;
    const lab = useLabStore.getState();
    const tipAlpha = 1 - Math.exp(-8.5 * dtSec);
    const slideDamp = Math.exp(-6.5 * dtSec);

    for (let i = 0; i < this.reParkedBikes.length; i += 1) {
      const parked = this.reParkedBikes[i];
      const hasTip = parked.tipTargetRad !== undefined;
      const vx = parked.slideVelX ?? 0;
      const vz = parked.slideVelZ ?? 0;
      const hasSlide = Math.abs(vx) > 0.02 || Math.abs(vz) > 0.02;
      if (!hasTip && !hasSlide) {
        if (parked.needsRestSync) {
          parked.needsRestSync = false;
          multiplayerService.broadcastWorldBikeEvent('PARK', {
            id: parked.id,
            sourceParkedId: parked.sourceParkedId,
            variant: parked.variant,
            fuelMl: this.fuel.tank(parked.id, parked.variant).ml,
            bodyHex: parked.bodyHex,
            status: 'FALLEN',
            riderId: null,
            x: parked.x,
            y: parked.y,
            z: parked.z,
            yaw: parked.yaw,
            leanZ: parked.tipCurrentRad ?? 1.24,
            slideVelX: 0,
            slideVelZ: 0,
          });
        }
        continue;
      }

      if (hasSlide) {
        const slideSkip = new Set<string>(PARKED_BIKE_COLLIDER_IDS);
        for (const cid of getTakenCarColliderIds()) slideSkip.add(cid);
        const nextSlide = resolvePlayerMovement(
          parked.x,
          parked.z,
          parked.x + vx * dtSec,
          parked.z + vz * dtSec,
          0.44,
          undefined,
          lab.glassDoorOpen,
          lab.courtyardWcDoorsOpen,
          parked.y,
          slideSkip
        );
        if (!isMotorcyclePositionIndoors(nextSlide.x, nextSlide.z)) {
          parked.x = nextSlide.x;
          parked.z = nextSlide.z;
          parked.y = getCourtyardGroundY(parked.x, parked.z, parked.y);
        }
        parked.slideVelX = vx * slideDamp;
        parked.slideVelZ = vz * slideDamp;
        if (Math.hypot(parked.slideVelX, parked.slideVelZ) <= 0.03) {
          parked.slideVelX = 0;
          parked.slideVelZ = 0;
        }
      }

      if (hasTip && parked.tipTargetRad !== undefined) {
        const cur = parked.tipCurrentRad ?? 0;
        const nextTip = THREE.MathUtils.lerp(cur, parked.tipTargetRad, tipAlpha);
        parked.tipCurrentRad = nextTip;
        parked.visual.setLean(nextTip);
        const liftY = Math.min(0.14, Math.abs(nextTip) * 0.11);
        parked.visual.root.position.set(parked.x, parked.y + liftY, parked.z);
        if (Math.abs(parked.tipTargetRad - nextTip) < 0.01) {
          parked.visual.setLean(parked.tipTargetRad);
          parked.visual.root.position.set(
            parked.x,
            parked.y + Math.min(0.14, Math.abs(parked.tipTargetRad) * 0.11),
            parked.z
          );
          parked.tipTargetRad = undefined;
        }
      } else {
        const cur = parked.tipCurrentRad ?? 0;
        parked.visual.root.position.set(
          parked.x,
          parked.y + Math.min(0.14, Math.abs(cur) * 0.11),
          parked.z
        );
      }
    }
  }

  private updateMotorcycleDriving(dtSec: number): void {
    const bike = this.activeBike;
    if (!bike) return;

    const storeNow = useLabStore.getState();
    if (this.bikeDamageCooldownSec > 0) {
      this.bikeDamageCooldownSec = Math.max(0, this.bikeDamageCooldownSec - dtSec);
    }
    if (this.localPunchTimerSec > 0) {
      this.localPunchTimerSec = Math.max(0, this.localPunchTimerSec - dtSec);
    }
    if (this.localHitRecoilSec > 0) {
      this.localHitRecoilSec = Math.max(0, this.localHitRecoilSec - dtSec);
    }
    if (Math.abs(this.meleeKnockVelX) > 0.01 || Math.abs(this.meleeKnockVelZ) > 0.01) {
      const knockDamp = Math.exp(-9.5 * dtSec);
      this.meleeKnockVelX *= knockDamp;
      this.meleeKnockVelZ *= knockDamp;
    } else {
      this.meleeKnockVelX = 0;
      this.meleeKnockVelZ = 0;
    }
    if (storeNow.playerWasted) {
      this.dismountMotorcycle({ immediate: true });
      return;
    }

    if (bike.transition) {
      const tr = bike.transition;
      tr.elapsedSec += dtSec;
      const ev = evaluateBikeTransition({
        mode: tr.mode,
        elapsedSec: tr.elapsedSec,
        durationSec: tr.durationSec,
        fromTipRad: tr.fromTipRad,
        side: tr.side,
      });
      tr.lastEval = ev;

      const bikeX = bike.visual.root.position.x;
      const bikeZ = bike.visual.root.position.z;
      const bikeYaw = bike.physics.yaw;
      bike.physics.speed *= Math.exp(-9 * dtSec);
      if (Math.abs(bike.physics.speed) < 0.02) bike.physics.speed = 0;
      bike.physics.leanZ = ev.bikeLeanRad;
      bike.physics.accelPitchX = 0;
      bike.physics.steerSmoothed *= Math.exp(-10 * dtSec);
      bike.lastBraking = false;
      bike.lastBoosting = false;

      bike.visual.root.position.set(bikeX, bike.groundY + ev.bikeLiftY, bikeZ);
      bike.visual.root.rotation.y = bikeYaw;
      bike.visual.setLean(ev.bikeLeanRad);
      bike.visual.setPitch(bike.slopePitchX);
      bike.visual.setBraking(false);

      const rightX = Math.cos(bikeYaw);
      const rightZ = -Math.sin(bikeYaw);
      let camTargetX = bikeX;
      let camTargetZ = bikeZ;
      if (tr.mode === 'DISMOUNT' && tr.targetDismountPos) {
        const t = ev.overallProgress * ev.overallProgress * (3 - 2 * ev.overallProgress);
        camTargetX = THREE.MathUtils.lerp(bikeX, tr.targetDismountPos.x, t);
        camTargetZ = THREE.MathUtils.lerp(bikeZ, tr.targetDismountPos.z, t);
      } else {
        const approachT = Math.min(1, ev.overallProgress / 0.35);
        const approachEase = approachT * approachT * (3 - 2 * approachT);
        const sideWorldX = bikeX + rightX * ev.riderSideOffset;
        const sideWorldZ = bikeZ + rightZ * ev.riderSideOffset;
        camTargetX = THREE.MathUtils.lerp(tr.startPlayerX, sideWorldX, approachEase);
        camTargetZ = THREE.MathUtils.lerp(tr.startPlayerZ, sideWorldZ, approachEase);
      }

      this.playerPos.set(camTargetX, bike.groundY + PLAYER_EYE_HEIGHT, camTargetZ);
      this.localAvatarYaw = bikeYaw;

      if (tr.mode !== 'DISMOUNT') {
        let yawDiff = ((bikeYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        this.yaw += yawDiff * (1 - Math.exp(-4.5 * dtSec));
      }

      const seatOffsets = getRiderSeatOffsets(bike.variant);
      const seatBlend =
        ev.phase === 'LIFTING'
          ? 0
          : ev.phase === 'MOUNTING'
            ? ev.phaseProgress
            : 1 - ev.phaseProgress;
      const eyeY =
        bike.groundY +
        THREE.MathUtils.lerp(PLAYER_EYE_HEIGHT - 0.08 * ev.torsoBend, seatOffsets.eyeHeight, seatBlend) +
        ev.riderLiftY * 0.55;
      if (storeNow.cameraMode === 'FPS') {
        this.camera.position.set(camTargetX, eyeY, camTargetZ);
        this.camera.rotation.set(this.pitch, this.yaw, ev.bikeLeanRad * 0.14 * seatBlend, 'YXZ');
        this.lastTppShowLocalAvatar = false;
        this.lastTppHideFpViewmodel = true;
        this.lastTppEffectiveDist = 0;
      } else {
        this.tppAnchorScratch.set(camTargetX, eyeY + 0.12, camTargetZ);
        const camResult = this.tppCamera.update({
          anchorPos: this.tppAnchorScratch,
          yaw: this.yaw,
          pitch: this.pitch,
          roll: ev.bikeLeanRad * 0.08 * seatBlend,
          cameraMode: 'TPP',
          tppDistance: Math.max(storeNow.tppDistance, 3.85),
          tppHeight: Math.max(storeNow.tppHeight, 0.44),
          tppSmoothness: storeNow.tppSmoothness,
          dtSec,
          collision: {
            location: storeNow.activeLocation,
            playerInLabRoom: false,
            glassDoorOpen: storeNow.glassDoorOpen,
            courtyardWcDoorsOpen: storeNow.courtyardWcDoorsOpen,
            betuahFloor: storeNow.betuahFloor,
            betuahInClub: false,
            betuahWcDoorOpen: storeNow.betuahWcDoorOpen,
            betuahClubDoorOpen: storeNow.betuahClubDoorOpen,
          },
        });
        this.camera.position.copy(camResult.position);
        this.camera.rotation.set(camResult.pitch, camResult.yaw, camResult.roll, 'YXZ');
        this.lastTppShowLocalAvatar = camResult.shouldShowLocalAvatar;
        this.lastTppHideFpViewmodel = true;
        this.lastTppEffectiveDist = camResult.effectiveDistance;
      }

      if (tr.mode === 'DISMOUNT') {
        soundEngine.updateBikeEngine(false, 0, false);
      } else {
        const idleRamp = ev.phase === 'MOUNTING' ? ev.phaseProgress * 0.06 : 0;
        soundEngine.updateBikeEngine(this.fuel.tank(bike.id, bike.variant).ml > 0, idleRamp, false);
      }

      if (ev.done) {
        if (tr.mode === 'DISMOUNT') {
          this.finalizeDismountMotorcycle({ targetDismountPos: tr.targetDismountPos });
          return;
        }
        bike.transition = null;
        bike.physics.leanZ = 0;
        bike.visual.setLean(0);
        bike.visual.root.position.set(bikeX, bike.groundY, bikeZ);
        this.playerPos.set(bikeX, bike.groundY + PLAYER_EYE_HEIGHT, bikeZ);
      }
      return;
    }
    let throttle = this.virtualForward;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;

    let steer = -this.virtualStrafe;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;

    const tank = this.fuel.tank(bike.id, bike.variant);
    throttle = tank.throttle(throttle, bike.physics.speed);
    const boost = tank.ml > 0 &&
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint);
    const handbrake = this.keys.has('Space');

    const step = stepMotorcyclePhysics(
      bike.physics,
      { throttle, steer, boost, handbrake },
      dtSec
    );

    moveDriverSlide(bike.physics, step, dtSec);
    const prevX = bike.visual.root.position.x;
    const prevZ = bike.visual.root.position.z;
    const nose = sekeloaClearance(bike.physics.yaw, MOTORCYCLE_OBB_HALF_WIDTH, MOTORCYCLE_OBB_HALF_LENGTH);
    if (brakeAtMartabak(prevX, prevZ, bike.physics, nose, step, dtSec)) this.notifySekeloaLimit();
    const intendedDist = Math.hypot(step.dx, step.dz);

    let nextX = prevX + step.dx;
    let nextZ = prevZ + step.dz;
    const bikeSkipIds = vehicleCollisionSkipIds();

    let trafficHit:
      | ReturnType<NonNullable<LabCourtyardHandle['resolveCarTrafficCollision']>>
      | undefined;
    let hitWorldParkedCar: {
      id: string;
      x: number;
      z: number;
      yaw: number;
      halfLength: number;
      halfWidth: number;
    } | null = null;
    let hitOtherCar: (typeof this.reParkedCars)[number] | null = null;
    let hitParkedBike = false;
    const ridingSpeed = bike.physics.speed;
    let closingSpeed = 0, pushX = 0, pushZ = 0;

    // 2-pass exact 2D OBB SAT collision solver across walls, moving traffic, parked world cars/bikes, and re-parked cars/bikes
    for (let solverPass = 0; solverPass < 2; solverPass += 1) {
      if (intendedDist > 1e-5 || solverPass > 0) {
        const resolvedStatic = resolveMotorcycleMovementObb(
          prevX,
          prevZ,
          nextX,
          nextZ,
          bike.physics.yaw,
          bike.groundY,
          storeNow.glassDoorOpen,
          storeNow.courtyardWcDoorsOpen,
          bikeSkipIds
        );
        nextX = resolvedStatic.x;
        nextZ = resolvedStatic.z;
      }

      const beforeBikeTrafficX = nextX;
      const beforeBikeTrafficZ = nextZ;
      const tHit = this.courtyardHandle?.resolveCarTrafficCollision?.(
        {
          x: nextX,
          z: nextZ,
          yaw: bike.physics.yaw,
          halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
          halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
        },
        bike.groundY
      );
      if (tHit?.blocked) {
        nextX = tHit.x;
        nextZ = tHit.z;
        const dx = nextX - beforeBikeTrafficX, dz = nextZ - beforeBikeTrafficZ;
        const before = tHit.hitAgent && trafficBody(tHit.hitAgent);
        const other = tHit.hitAgent;
        const speed = before && other
          ? collideVehicles(driverBody(bike.physics, vehicleMass.MOTOR), before, dx, dz, {
              x: nextX, z: nextZ, yaw: bike.physics.yaw,
              halfWidth: MOTORCYCLE_OBB_HALF_WIDTH, halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
            }, {
              x: other.root.position.x, z: other.root.position.z, yaw: other.root.rotation.y,
              halfWidth: other.halfWidth, halfLength: other.halfLength,
            })
          : 0;
        if (before && tHit.hitAgent && speed>0.4) {
          const after = trafficBody(tHit.hitAgent);
          multiplayerService.traffic.report(tHit.hitAgent.id,after.vx-before.vx,after.vz-before.vz,0,(after.spin ?? 0)-(before.spin ?? 0));
        }
        if (!trafficHit || speed > closingSpeed) {
          trafficHit = tHit;
          closingSpeed = speed;
          pushX = dx;
          pushZ = dz;
        }
      }

      const worldCarHit = resolveCarObbAgainstWorldParkedCars(
        {
          x: nextX,
          z: nextZ,
          yaw: bike.physics.yaw,
          halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
          halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
        },
        resolveCarObbVsObb,
        bike.groundY
      );
      if (worldCarHit.blocked) {
        nextX = worldCarHit.x;
        nextZ = worldCarHit.z;
        if (worldCarHit.hitCarId) {
          hitWorldParkedCar = {
            id: worldCarHit.hitCarId,
            x: worldCarHit.hitCarX,
            z: worldCarHit.hitCarZ,
            yaw: worldCarHit.hitCarYaw,
            halfLength: worldCarHit.hitCarHalfLength,
            halfWidth: worldCarHit.hitCarHalfWidth,
          };
        }
      }

      for (let i = 0; i < this.reParkedCars.length; i += 1) {
        const pc = this.reParkedCars[i];
        if (Math.abs(pc.y - bike.groundY) > 1.8) continue;
        const pcObb = pc.visual.getCollisionBox(pc.x,pc.z,pc.yaw);
        const obbRes = resolveCarObbVsObb(
          {
            x: nextX,
            z: nextZ,
            yaw: bike.physics.yaw,
            halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
            halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
          },
          pcObb
        );
        if (obbRes.hit) {
          nextX += obbRes.pushX;
          nextZ += obbRes.pushZ;
          hitOtherCar = pc;
        }
      }

      const worldBikeHit = resolveCarObbAgainstWorldParkedMotorcycles(
        {
          x: nextX,
          z: nextZ,
          yaw: bike.physics.yaw,
          halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
          halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
        },
        resolveCarObbVsObb,
        bike.groundY
      );
      if (worldBikeHit.blocked) {
        nextX = worldBikeHit.x;
        nextZ = worldBikeHit.z;
        hitParkedBike = true;
      }

      for (let i = 0; i < this.reParkedBikes.length; i += 1) {
        const rb = this.reParkedBikes[i];
        if (Math.abs(rb.tipTargetRad ?? 0) > 0.35 || Math.abs(rb.y - bike.groundY) > 1.8) {
          continue;
        }
        const bikeObbRes = resolveCarObbVsObb(
          {
            x: nextX,
            z: nextZ,
            yaw: bike.physics.yaw,
            halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
            halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
          },
          {
            x: rb.x,
            z: rb.z,
            yaw: rb.yaw,
            halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
            halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
          }
        );
        if (bikeObbRes.hit) {
          nextX += bikeObbRes.pushX;
          nextZ += bikeObbRes.pushZ;
          hitParkedBike = true;
        }
      }
    }

    if (trafficHit?.hitAgent) {
      this.handleBikeTrafficImpact(trafficHit.hitAgent, closingSpeed, pushX, pushZ, ridingSpeed);
      if (!this.activeBike) return;
    }
    const blockedByCar = Boolean(hitWorldParkedCar || hitOtherCar || hitParkedBike);

    if (intendedDist > 1e-5) {
      if (Math.abs(bike.physics.speed) < 2.2) {
        const bikeNpcSolid = this.courtyardHandle?.resolveNpcCollision?.(
          nextX,
          nextZ,
          0.48,
          bike.groundY,
          Math.abs(bike.physics.speed),
          performance.now(),
          'BIKE'
        );
        if (bikeNpcSolid?.blocked && !isMotorcyclePositionIndoors(bikeNpcSolid.x, bikeNpcSolid.z)) {
          nextX = bikeNpcSolid.x;
          nextZ = bikeNpcSolid.z;
          bike.physics.speed *= 0.82;
          if (bikeNpcSolid.bumpReaction) {
            this.playSpatialNpcVoice(bikeNpcSolid.bumpReaction, 'direct');
          }
        }
      }

      // Final static-wall clamp so post-wall traffic/car/NPC pushes cannot shove motorcycles inside buildings.
      if (blockedByCar || Math.hypot(nextX - prevX, nextZ - prevZ) > 1e-5) {
        const finalBikeWall = resolveMotorcycleMovementObb(
          prevX,
          prevZ,
          nextX,
          nextZ,
          bike.physics.yaw,
          bike.groundY,
          storeNow.glassDoorOpen,
          storeNow.courtyardWcDoorsOpen,
          bikeSkipIds
        );
        nextX = finalBikeWall.x;
        nextZ = finalBikeWall.z;
      }

      const preCrashSpeed = Math.abs(bike.physics.speed);
      const hitIndoorWall = isMotorcyclePositionIndoors(nextX, nextZ);
      let actualDist = 0;
      if (hitIndoorWall) {
        nextX = prevX;
        nextZ = prevZ;
        bike.physics.speed *= 0.15;
      } else {
        actualDist = Math.hypot(nextX - prevX, nextZ - prevZ);
        if (!trafficHit?.hitAgent && !(preCrashSpeed >= 4.5 && (hitOtherCar || hitWorldParkedCar)) &&
            (blockedByCar || (intendedDist > 0.01 && actualDist < intendedDist * 0.35))) {
          bike.physics.speed *= 0.25;
        }
      }

      const bikeNowMs = performance.now();
      if (preCrashSpeed >= 4.5 && (hitOtherCar || hitWorldParkedCar)) {
        const targetPos = hitOtherCar ?? hitWorldParkedCar;
        const contactOnBike = targetPos
          ? computeClosestPointOnCarObb(
              nextX,
              nextZ,
              bike.physics.yaw,
              MOTORCYCLE_OBB_HALF_LENGTH,
              MOTORCYCLE_OBB_HALF_WIDTH,
              targetPos.x,
              targetPos.z
            )
          : null;

        if (hitWorldParkedCar && contactOnBike) {
          const dent = damageWorldCarAtPoint(
            hitWorldParkedCar.id,
            contactOnBike.x,
            contactOnBike.z,
            preCrashSpeed * 0.75,
            bikeNowMs
          );
          if (dent?.applied) {
            soundEngine.playCarCrashCrunch(dent.dentStrength * 0.85);
          }
        } else if (hitOtherCar && contactOnBike) {
          const pcBox = hitOtherCar.visual.getCollisionBox(hitOtherCar.x,hitOtherCar.z,hitOtherCar.yaw);
          const otherHit = classifyWorldImpactZone(
            pcBox.x,
            pcBox.z,
            hitOtherCar.yaw,
            contactOnBike.x,
            contactOnBike.z,
            pcBox.halfLength,
            pcBox.halfWidth
          );
          const dent = hitOtherCar.visual.applyCrashImpact(
            otherHit.zone,
            otherHit.localOffsetX,
            preCrashSpeed * 0.75
          );
          if (dent.applied) {
            soundEngine.playCarCrashCrunch(dent.dentStrength * 0.85);
          }
        }
      }

      if (preCrashSpeed >= 4.5 && (hitOtherCar || hitWorldParkedCar)) {
        const parked = hitOtherCar ?? hitWorldParkedCar!;
        const pushed = this.pushParkedCar(parked.id,
          hitOtherCar?.visual.getCollisionBox(parked.x, parked.z, parked.yaw) ?? hitWorldParkedCar!,
          driverBody(bike.physics, vehicleMass.MOTOR), {
            x: nextX, z: nextZ, yaw: bike.physics.yaw,
            halfWidth: MOTORCYCLE_OBB_HALF_WIDTH, halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
          }, nextX - prevX - step.dx, nextZ - prevZ - step.dz);
        if (!pushed && !trafficHit) bike.physics.speed *= .25;
      }
      const crash = evaluateMotorcycleCrash({
        preCrashSpeed,
        intendedDist,
        actualDist: trafficHit?.blocked && !blockedByCar ? intendedDist : actualDist,
        hitTraffic: false,
        hitIndoorWall,
      });
      if (crash.shouldFallOff && !storeNow.playerWasted) {
        const bikeYaw = bike.physics.yaw;
        const fwdX = -Math.sin(bikeYaw);
        const fwdZ = -Math.cos(bikeYaw);
        const sideSign = bike.physics.leanZ >= 0 ? 1 : -1;
        const sideX = Math.cos(bikeYaw) * sideSign;
        const sideZ = -Math.sin(bikeYaw) * sideSign;
        const throwVelX = -fwdX * crash.throwSpeed * 0.42 + sideX * crash.throwSpeed * 0.72;
        const throwVelZ = -fwdZ * crash.throwSpeed * 0.42 + sideZ * crash.throwSpeed * 0.72;
        this.crashOffMotorcycle({
          throwVelX,
          throwVelZ,
          impactSpeed: preCrashSpeed,
          damage: crash.damage,
          cause: crash.cause,
          isCarImpact: false,
          vehicleX: nextX,
          vehicleZ: nextZ,
        });
        return;
      }
    }

    // Follow outdoor terrain elevation & apply real gravity when riding off higher ledges onto lower roads
    const peer = this.peerContacts.solve(useMultiplayerStore.getState().remoteStates, bike.physics,
      this.playerPos, nextX, nextZ, Date.now(), undefined, undefined, this.contactSync(bike.id));
    nextX = peer.x;
    nextZ = peer.z;
    const fall = evaluateMotorcycleTrafficCrash(peer.impact);
    if (fall && !storeNow.playerWasted) {
      this.crashOffMotorcycle({
        throwVelX: peer.nx*fall.throwSpeed, throwVelZ: peer.nz*fall.throwSpeed,
        impactSpeed: peer.impact, damage: fall.damage, cause: fall.cause,
        isCarImpact: true, vehicleX: nextX, vehicleZ: nextZ,
      });
      return;
    }
    const limit = limitSekeloaPlayer(nextX, nextZ, nose, bike.physics);
    if (limit) {
      nextX = limit.x;
      nextZ = limit.z;
      step.speedKmh = Math.round(Math.abs(bike.physics.speed) * 3.6);
      step.isBraking = true;
      this.notifySekeloaLimit();
    }
    const targetGroundY = getCourtyardGroundY(nextX, nextZ, bike.groundY);
    const bikeVert = stepVehicleVerticalPhysics(
      bike.groundY,
      targetGroundY,
      bike.verticalVelocity,
      dtSec,
      18
    );
    bike.groundY = bikeVert.groundY;
    bike.verticalVelocity = bikeVert.verticalVelocity;

    const fwdX = -Math.sin(bike.physics.yaw);
    const fwdZ = -Math.cos(bike.physics.yaw);
    const frontY = getCourtyardGroundY(nextX + fwdX * 0.85, nextZ + fwdZ * 0.85, bike.groundY);
    const backY = getCourtyardGroundY(nextX - fwdX * 0.85, nextZ - fwdZ * 0.85, bike.groundY);
    const targetSlopePitch = bikeVert.isAirborne
      ? THREE.MathUtils.clamp(bike.verticalVelocity * 0.03, -0.24, 0.16)
      : THREE.MathUtils.clamp(Math.atan2(frontY - backY, 1.7), -0.26, 0.26);
    bike.slopePitchX = THREE.MathUtils.lerp(
      bike.slopePitchX,
      targetSlopePitch,
      Math.min(1, dtSec * 10)
    );
    if (bikeVert.landed && bikeVert.landingImpactSpeed >= 3.0) {
      bike.slopePitchX = Math.max(-0.24, bike.slopePitchX - Math.min(0.15, bikeVert.landingImpactSpeed * 0.018));
      this.gameFeel.trigger('small', Math.min(0.7, bikeVert.landingImpactSpeed * 0.075));
    }

    bike.visual.root.position.set(nextX, bike.groundY, nextZ);
    bike.visual.root.rotation.y = bike.physics.yaw;
    bike.visual.setLean(bike.physics.leanZ);
    bike.visual.setPitch(bike.slopePitchX + bike.physics.accelPitchX);
    bike.visual.setBraking(step.isBraking);
    const actualBikeFwdDist = (nextX - prevX) * fwdX + (nextZ - prevZ) * fwdZ;
    tank.travel(Math.hypot(nextX - prevX, nextZ - prevZ), step.boosting);
    bike.visual.spinWheels(actualBikeFwdDist / getMotorcycleWheelRadius(bike.variant));
    bike.lastBraking = step.isBraking;
    bike.lastBoosting = step.boosting;

    this.playerPos.set(nextX, bike.groundY + PLAYER_EYE_HEIGHT, nextZ);
    this.localAvatarYaw = bike.physics.yaw;

    // Check synced motorcycle-vs-player collision against live remote players
    if (Math.abs(bike.physics.speed) >= 3.2 && !storeNow.playerWasted) {
      const mpNow = useMultiplayerStore.getState();
      const remoteEntries = Object.values(mpNow.remoteStates);
      if (remoteEntries.length > 0) {
        const candidates: MotorcyclePlayerHitCandidate[] = [];
        for (let i = 0; i < remoteEntries.length; i += 1) {
          const r = remoteEntries[i];
          if (!r || r.player_id === mpNow.playerId || r.car || r.bike || r.passenger) continue;
          candidates.push({
            playerId: r.player_id,
            x: r.position.x,
            y: r.position.y - PLAYER_EYE_HEIGHT,
            z: r.position.z,
            wasted: Boolean(r.wasted),
            seatedPcId: r.seated_pc_id ?? null,
            ridingBike: Boolean(r.bike),
          });
        }
        const hitNowMs = performance.now();
        const playerHit = evaluateMotorcyclePlayerHit({
          bikeX: nextX,
          bikeY: bike.groundY,
          bikeZ: nextZ,
          bikeYaw: bike.physics.yaw,
          bikeSpeed: bike.physics.speed,
          candidates,
          lastHitByTarget: this.lastBikeHitSentByTarget,
          nowMs: hitNowMs,
        });
        if (playerHit) {
          this.lastBikeHitSentByTarget.set(playerHit.targetId, hitNowMs);
          multiplayerService.broadcastPlayerBikeHit({
            target_id: playerHit.targetId,
            speed: Math.abs(bike.physics.speed),
            damage: playerHit.damage,
            dir_x: playerHit.dirX,
            dir_z: playerHit.dirZ,
            impact_pos: { x: nextX, y: bike.groundY + 0.9, z: nextZ },
            rider_bike_id: bike.id,
          });
          this.remoteAvatars?.triggerRemoteHitRecoil(playerHit.targetId, playerHit.damage >= 35);
          this.trafficAudio.playImpactCrash(storeNow.audioVolume, storeNow.audioMuted);
          const victimName =
            mpNow.remoteStates[playerHit.targetId]?.username || 'Praktikan';
          storeNow.recordMeleeHitFeedback(
            victimName,
            playerHit.damage,
            playerHit.damage >= 35 ? 2 : 1
          );
          const preHitSpeed = Math.abs(bike.physics.speed);
          bike.physics.speed *= 0.65;
          if (playerHit.riderShouldCrash) {
            this.crashOffMotorcycle({
              throwVelX: -playerHit.dirX * Math.min(5.0, preHitSpeed * 0.42),
              throwVelZ: -playerHit.dirZ * Math.min(5.0, preHitSpeed * 0.42),
              impactSpeed: preHitSpeed,
              damage: Math.round(playerHit.damage * 0.65),
              cause: 'Tabrakan Adu Banteng Antar Motor',
              isCarImpact: false,
              vehicleX: nextX,
              vehicleZ: nextZ,
            });
            return;
          }
        }
      }
    }

    // Check motorcycle collision against campus/street NPCs using exact OBB bounds
    if (Math.abs(bike.physics.speed) >= 2.2 && !storeNow.playerWasted && this.courtyardHandle) {
      const npcBikeHit = this.courtyardHandle.checkMotorcycleNpcHit?.(
        nextX,
        bike.groundY,
        nextZ,
        bike.physics.yaw,
        bike.physics.speed,
        performance.now(),
        MOTORCYCLE_OBB_HALF_WIDTH,
        MOTORCYCLE_OBB_HALF_LENGTH,
        false
      );
      if (npcBikeHit) {
        this.trafficAudio.playImpactCrash(storeNow.audioVolume, storeNow.audioMuted);
        storeNow.recordMeleeHitFeedback(npcBikeHit.displayName, npcBikeHit.damageApplied, 2);
        this.playSpatialNpcVoice(npcBikeHit, 'direct');
        bike.physics.speed *= 0.72;
      }
    }

    // Seamless zone tracking while cruising between Lab/Dipati Ukur and Betuah plaza
    if (isInsideSeamlessBetuahZone(nextX, nextZ)) {
      if (storeNow.activeLocation !== 'BETUAH') {
        storeNow.setActiveLocationZone('BETUAH');
      }
    } else if (
      storeNow.activeLocation === 'BETUAH' &&
      (nextX > -44.6 + DIPATI_UKUR_SHIFT_X || nextZ > BETUAH_WORLD_ANCHOR.z + 14.0)
    ) {
      storeNow.setActiveLocationZone('LAB');
    }

    // Gentle chase-cam auto-align behind bike when moving and player is not actively panning mouse
    const nowMs = performance.now();
    if (bike.physics.speed > 1.2 && nowMs - this.lastMouseMoveMs > 1100) {
      let yawDiff = ((bike.physics.yaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.yaw += yawDiff * (1 - Math.exp(-3.4 * dtSec));
    }

    // Subtle speed-reactive FOV boost (+6 deg in FPP so rider's real TPP hands on handlebars & road stay cleanly framed)
    const baseRoamingFov = computeResponsiveFov(ROAMING_FOV, this.camera.aspect || 16 / 9, 64);
    const speedRatio = Math.min(1, Math.abs(bike.physics.speed) / MOTORCYCLE_BOOST_TOP_SPEED);
    const fppBikeFovBonus = storeNow.cameraMode === 'FPS' ? 6.0 : 0;
    const targetFov = baseRoamingFov + fppBikeFovBonus + speedRatio * (step.boosting ? 8.0 : 4.2);
    if (Math.abs(this.camera.fov - targetFov) > 0.03) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dtSec * 7));
      this.camera.updateProjectionMatrix();
    }

    const seatOffsets = getRiderSeatOffsets(bike.variant);
    if (storeNow.cameraMode === 'FPS') {
      const eyeBackOff = Math.max(0.02, seatOffsets.saddleBackZ - 0.14);
      this.camera.position.set(
        nextX - fwdX * eyeBackOff,
        bike.groundY + seatOffsets.eyeHeight - 0.04,
        nextZ - fwdZ * eyeBackOff
      );
      this.camera.rotation.set(this.pitch, this.yaw, bike.physics.leanZ * 0.22, 'YXZ');
      this.lastTppShowLocalAvatar = false;
      this.lastTppHideFpViewmodel = true;
      this.lastTppEffectiveDist = 0;
    } else {
      this.tppAnchorScratch.set(nextX, bike.groundY + seatOffsets.eyeHeight + 0.14, nextZ);
      const camResult = this.tppCamera.update({
        anchorPos: this.tppAnchorScratch,
        yaw: this.yaw,
        pitch: this.pitch,
        roll: bike.physics.leanZ * 0.14,
        cameraMode: 'TPP',
        tppDistance: Math.max(storeNow.tppDistance, 3.85),
        tppHeight: Math.max(storeNow.tppHeight, 0.44),
        tppSmoothness: storeNow.tppSmoothness,
        dtSec,
        collision: {
          location: storeNow.activeLocation,
          playerInLabRoom: false,
          glassDoorOpen: storeNow.glassDoorOpen,
          courtyardWcDoorsOpen: storeNow.courtyardWcDoorsOpen,
          betuahFloor: storeNow.betuahFloor,
          betuahInClub: false,
          betuahWcDoorOpen: storeNow.betuahWcDoorOpen,
          betuahClubDoorOpen: storeNow.betuahClubDoorOpen,
        },
      });
      this.camera.position.copy(camResult.position);
      this.camera.rotation.set(camResult.pitch, camResult.yaw, camResult.roll, 'YXZ');
      this.lastTppShowLocalAvatar = camResult.shouldShowLocalAvatar;
      this.lastTppHideFpViewmodel = true;
      this.lastTppEffectiveDist = camResult.effectiveDistance;
    }

    soundEngine.updateBikeEngine(tank.ml > 0, speedRatio, step.boosting);

    // Throttled HUD speedometer update (avoid 60fps Zustand churn)
    const hudSig = `${bike.variant}|${step.speedKmh}|${step.boosting ? 1 : 0}`;
    if (hudSig !== this.lastBikeHudSig && nowMs - this.lastBikeHudPushMs >= 95) {
      this.lastBikeHudSig = hudSig;
      this.lastBikeHudPushMs = nowMs;
      storeNow.setRidingMotorcycle({
        variant: bike.variant,
        label: DRIVABLE_BIKE_LABELS[bike.variant],
        speedKmh: step.speedKmh,
        boosting: step.boosting,
      });
    }
    void MOTORCYCLE_NORMAL_TOP_SPEED;
  }

  private updateTransition(nowMs: number): void {
    if (!this.transition) return;

    const rawT = Math.min(1, (nowMs - this.transition.startTime) / this.transition.durationMs);
    // Smooth cubic ease-in-out
    const eased = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

    this.camera.position.lerpVectors(this.transition.fromPos, this.transition.toPos, eased);
    this.camera.quaternion.slerpQuaternions(
      this.transition.fromQuat,
      this.transition.toQuat,
      eased
    );
    const nextFov =
      this.transition.fromFov + (this.transition.toFov - this.transition.fromFov) * eased;
    if (Math.abs(this.camera.fov - nextFov) > 0.01) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    if (rawT >= 1) {
      const done = this.transition;
      this.transition = null;
      this.camera.fov = done.toFov;
      this.camera.updateProjectionMatrix();
      if (done.kind === 'TO_WORKSTATION' && done.pcId) {
        this.showCss3dScreen(done.pcId);
        useLabStore.getState().finishTransitionToWorkstation();
      } else if (done.kind === 'TO_WHITEBOARD') {
        useLabStore.getState().finishTransitionToWhiteboard();
      } else if (done.kind === 'TO_LECTURER') {
        useLabStore.getState().finishTransitionToLecturerSeat();
      } else if (done.kind === 'TO_BETUAH_SEAT') {
        useLabStore.getState().finishTransitionToBetuahSeat();
      } else if (done.kind === 'TO_KOST_SLEEP') {
        useLabStore.getState().finishTransitionToKostSleep();
      } else {
        useLabStore.getState().finishTransitionToRoaming();
      }
    }
  }

  private syncWorkstations(nowMs: number, forceAll = false): void {
    if (!this.workstations) return;
    const lab = useLabStore.getState();
    const heldUsbPcId = lab.heldUsbPcId;
    const syncAll =
      forceAll || heldUsbPcId !== null || nowMs - this.lastBgWorkstationSyncMs >= 120;
    if (syncAll) {
      this.lastBgWorkstationSyncMs = nowMs;
      for (const pcId of WORKSTATION_IDS) {
        const snap = getWorkstationStore(pcId).getState();
        this.workstations.syncFromStore(pcId, snap, nowMs, heldUsbPcId);
      }
      return;
    }
    const focused = lab.focusedWorkstationId;
    if (focused) {
      const snap = getWorkstationStore(focused).getState();
      this.workstations.syncFromStore(focused, snap, nowMs, null);
    }
  }

  private updateHeldUsbPose(
    nowMs: number,
    heldUsbPcId: WorkstationId | null,
    heldCabinetItem: import('../store/useLabStore').CabinetItemId | null = null,
    heldAcRemote = false
  ): void {
    const lab = useLabStore.getState();
    const activeUiBlocked =
      this.isFlatFocusActive ||
      this.lastTppHideFpViewmodel ||
      lab.interactionMode === 'START' ||
      lab.interactionMode === 'PAUSED';

    this.lastHeldItemBobY = 0;
    this.lastHeldItemSwayX = 0;
    this.lastHeldItemLungeZ = 0;

    if (this.heldUsbHandle) {
      const shouldShowUsb = (heldUsbPcId !== null || nowMs < this.plugAnimUntilMs) && !activeUiBlocked;
      this.heldUsbHandle.group.visible = shouldShowUsb;
      if (shouldShowUsb) {
        const bob = Math.sin(nowMs * 0.0042) * 0.0045;
        const lungeT = nowMs < this.plugAnimUntilMs ? (this.plugAnimUntilMs - nowMs) / 180 : 0;
        const lungeZ = -lungeT * 0.055;
        this.lastHeldItemBobY = bob;
        this.lastHeldItemSwayX = 0;
        this.lastHeldItemLungeZ = lungeZ;
        this.heldUsbHandle.group.position.set(
          0.18 + this.fpLookSwayX,
          -0.15 + bob + this.fpLookSwayY,
          -0.34 + lungeZ
        );
      }
    }

    if (this.heldCabinetHandle) {
      const shouldShowItem =
        heldCabinetItem !== null && !activeUiBlocked && heldUsbPcId === null && !heldAcRemote;
      this.heldCabinetHandle.setItem(shouldShowItem ? heldCabinetItem : null);
      if (shouldShowItem) {
        const bob = Math.sin(nowMs * 0.0042) * 0.0045;
        this.lastHeldItemBobY = bob;
        this.lastHeldItemSwayX = 0;
        this.heldCabinetHandle.group.position.set(
          0.18 + this.fpLookSwayX,
          -0.15 + bob + this.fpLookSwayY,
          -0.34
        );
      }
    }

    if (this.heldAcRemoteHandle) {
      const shouldShowRemote =
        heldAcRemote && !activeUiBlocked && heldUsbPcId === null && heldCabinetItem === null;
      this.heldAcRemoteHandle.group.visible = shouldShowRemote;
      if (shouldShowRemote) {
        const equipElapsed = Math.min(1, Math.max(0, (nowMs - this.acRemoteEquipStartMs) / 240));
        const equipDrop = (1 - equipElapsed) * (1 - equipElapsed) * 0.14;
        const pressT =
          nowMs < this.acRemotePressUntilMs
            ? Math.sin(((this.acRemotePressUntilMs - nowMs) / 260) * Math.PI)
            : 0;
        const isWalking =
          lab.interactionMode === 'ROAMING' &&
          (this.keys.has('KeyW') ||
            this.keys.has('KeyA') ||
            this.keys.has('KeyS') ||
            this.keys.has('KeyD') ||
            Math.hypot(this.virtualForward, this.virtualStrafe) > 0.08);
        const bob = Math.sin(nowMs * (isWalking ? 0.0085 : 0.0038)) * (isWalking ? 0.0075 : 0.0035);
        const swayX = isWalking ? Math.cos(nowMs * 0.00425) * 0.005 : 0;
        const bobY = bob - equipDrop + pressT * 0.022;
        const lungeZ = -pressT * 0.048;
        this.lastHeldItemBobY = bobY;
        this.lastHeldItemSwayX = swayX;
        this.lastHeldItemLungeZ = lungeZ;
        this.heldAcRemoteHandle.group.position.set(
          0.17 + swayX + this.fpLookSwayX,
          -0.14 + bobY + this.fpLookSwayY,
          -0.31 + lungeZ
        );
        this.heldAcRemoteHandle.group.rotation.set(
          -0.34 - pressT * 0.24 - equipDrop * 1.4,
          -0.24 + swayX * 1.2,
          0.14
        );
        this.heldAcRemoteHandle.updateScreen(
          lab.acPoweredOn,
          lab.acTemperature,
          lab.acSwingOn,
          lab.mainPowerOn
        );
        this.heldAcRemoteHandle.updateIrPulse(nowMs);
      }
    }

    if (this.heldBetuahFoodHandle) {
      const shouldShowFood =
        lab.heldBetuahFood !== null &&
        !activeUiBlocked &&
        heldUsbPcId === null &&
        heldCabinetItem === null &&
        !heldAcRemote &&
        (lab.interactionMode === 'ROAMING' ||
          lab.interactionMode === 'BETUAH_SEAT' ||
          lab.interactionMode === 'TRANSITIONING');
      this.heldBetuahFoodHandle.setItem(shouldShowFood ? lab.heldBetuahFood : null);
      if (shouldShowFood) {
        const isWalking =
          lab.interactionMode === 'ROAMING' &&
          (this.keys.has('KeyW') ||
            this.keys.has('KeyA') ||
            this.keys.has('KeyS') ||
            this.keys.has('KeyD') ||
            Math.hypot(this.virtualForward, this.virtualStrafe) > 0.08);
        const bob = Math.sin(nowMs * (isWalking ? 0.0085 : 0.0036)) * (isWalking ? 0.008 : 0.0035);
        const swayX = isWalking ? Math.cos(nowMs * 0.00425) * 0.006 : 0;
        const eatT =
          nowMs < this.foodEatAnimUntilMs
            ? Math.sin(((this.foodEatAnimUntilMs - nowMs) / 420) * Math.PI)
            : 0;
        const isDrink = Boolean(getBetuahMenuItem(lab.heldBetuahFood)?.isDrink);
        const bobY = bob + eatT * 0.11;
        const swayTotalX = swayX - eatT * 0.14;
        const lungeZ = eatT * 0.12;
        this.lastHeldItemBobY = bobY;
        this.lastHeldItemSwayX = swayTotalX;
        this.lastHeldItemLungeZ = lungeZ;
        this.heldBetuahFoodHandle.group.position.set(
          0.21 + swayTotalX + this.fpLookSwayX,
          (isDrink ? -0.22 : -0.19) + bobY + this.fpLookSwayY,
          -0.38 + lungeZ
        );
        this.heldBetuahFoodHandle.group.rotation.set(
          0.12 + eatT * (isDrink ? 0.42 : 0.25),
          -0.28 + swayX * 1.4,
          0.04 + eatT * 0.18
        );
      }
    }

    if (this.heldBetuahOrderSlipHandle) {
      const shouldShowSlip =
        lab.heldBetuahOrderSlip !== null &&
        !activeUiBlocked &&
        heldUsbPcId === null &&
        heldCabinetItem === null &&
        !heldAcRemote &&
        lab.heldBetuahFood === null &&
        (lab.interactionMode === 'ROAMING' ||
          lab.interactionMode === 'BETUAH_SEAT' ||
          lab.interactionMode === 'TRANSITIONING');
      this.heldBetuahOrderSlipHandle.setState(
        shouldShowSlip,
        Boolean(lab.heldBetuahOrderSlip?.filled)
      );
      if (shouldShowSlip) {
        const isWalking =
          lab.interactionMode === 'ROAMING' &&
          (this.keys.has('KeyW') ||
            this.keys.has('KeyA') ||
            this.keys.has('KeyS') ||
            this.keys.has('KeyD') ||
            Math.hypot(this.virtualForward, this.virtualStrafe) > 0.08);
        const bob = Math.sin(nowMs * (isWalking ? 0.0085 : 0.0036)) * (isWalking ? 0.007 : 0.003);
        const swayX = isWalking ? Math.cos(nowMs * 0.00425) * 0.005 : 0;
        this.lastHeldItemBobY = bob;
        this.lastHeldItemSwayX = swayX;
        this.heldBetuahOrderSlipHandle.group.position.set(
          0.17 + swayX + this.fpLookSwayX,
          -0.18 + bob + this.fpLookSwayY,
          -0.34
        );
        this.heldBetuahOrderSlipHandle.group.rotation.set(
          0.78 + bob * 1.4,
          -0.22 + swayX * 1.2,
          0.08
        );
      }
    }
  }

  private updateBetuahFoods(dtSec: number): void {
    const lab = useLabStore.getState();
    const placedGroup = this.betuahPlacedFoodGroup;
    if (!placedGroup) return;

    // 1. Sync persistent placed foods from store into 3D Betuah group (with clickable eat hitboxes)
    const activeIds = new Set<string>();
    for (const entry of lab.placedBetuahFoods) {
      activeIds.add(entry.id);
      if (!this.placedFoodMeshes.has(entry.id)) {
        const mesh = createBetuahFoodMesh(entry.item);
        mesh.position.set(entry.x, entry.y, entry.z);
        mesh.rotation.y = entry.yaw;
        const hitbox = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.22, 0.24),
          new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
        );
        hitbox.name = `PlacedBetuahFoodHitbox_${entry.id}`;
        hitbox.position.set(0, 0.11, 0);
        hitbox.userData = {
          pcId: null,
          part: 'BETUAH_PLACED_FOOD' satisfies InteractablePart,
          placedFoodId: entry.id,
          active: true,
        };
        mesh.add(hitbox);
        placedGroup.add(mesh);
        this.placedFoodMeshes.set(entry.id, mesh);
        this.placedFoodHitboxes.set(entry.id, hitbox);
      }
    }
    for (const [id, mesh] of this.placedFoodMeshes.entries()) {
      if (!activeIds.has(id)) {
        placedGroup.remove(mesh);
        this.placedFoodMeshes.delete(id);
        const hb = this.placedFoodHitboxes.get(id);
        if (hb) {
          hb.geometry.dispose();
          (hb.material as THREE.Material).dispose();
          this.placedFoodHitboxes.delete(id);
        }
      }
    }

    // 2. Step parabolic physics for active tossed food projectiles
    if (this.thrownFoods.length === 0) return;
    const gravity = -9.8;
    const remaining: typeof this.thrownFoods = [];
    for (const proj of this.thrownFoods) {
      proj.vel.y += gravity * dtSec;
      proj.pos.addScaledVector(proj.vel, dtSec);
      proj.mesh.position.copy(proj.pos);
      proj.mesh.rotation.y += proj.rotVel * dtSec;
      proj.mesh.rotation.x += proj.rotVel * 0.35 * dtSec;

      if (proj.pos.y <= proj.floorY) {
        proj.pos.y = proj.floorY;
        placedGroup.remove(proj.mesh);
        const landed: PlacedBetuahFoodItem = {
          id: proj.id,
          item: proj.item,
          x: proj.pos.x,
          y: proj.floorY,
          z: proj.pos.z,
          yaw: proj.mesh.rotation.y,
          bitesLeft: getBetuahMenuItem(proj.item)?.bites ?? 4,
        };
        soundEngine.playCabinetDoor(false);
        lab.addPlacedBetuahFood(landed);
      } else {
        remaining.push(proj);
      }
    }
    this.thrownFoods = remaining;
  }

  private getHiddenSeatedPcId(): WorkstationId | null {
    const lab = useLabStore.getState();
    return lab.focusedWorkstationId !== null &&
      (lab.interactionMode === 'WORKSTATION' || lab.interactionMode === 'TRANSITIONING')
      ? lab.focusedWorkstationId
      : null;
  }

  private updateVoiceSpatial(nowMs: number): void {
    if (nowMs - this.lastSpatialAudioUpdateAt < 65) return;
    this.lastSpatialAudioUpdateAt = nowMs;

    if (!useVoiceStore.getState().joined) return;
    const mp = useMultiplayerStore.getState();
    const lab = useLabStore.getState();

    const remotePositions = this.cachedVoiceRemotePositions;
    for (const key in remotePositions) {
      delete remotePositions[key];
    }
    for (const p of mp.players) {
      if (p.player_id !== mp.playerId && p.connection_status === 'online') {
        remotePositions[p.player_id] = { x: p.pos_x, y: p.pos_y, z: p.pos_z };
      }
    }
    for (const [uid, remote] of Object.entries(mp.remoteStates)) {
      if (uid !== mp.playerId) {
        remotePositions[uid] = remote.position;
      }
    }

    this.camera.updateMatrixWorld(false);
    this.camera.getWorldDirection(this.tmpCamForward);
    const camPitch = Math.asin(THREE.MathUtils.clamp(this.tmpCamForward.y, -1, 1));
    const camYaw = Math.atan2(-this.tmpCamForward.x, -this.tmpCamForward.z);

    voiceChatService.updateSpatialAudio(
      {
        x: this.camera.position.x,
        y: this.camera.position.y,
        z: this.camera.position.z,
        yaw: camYaw,
        pitch: camPitch,
      },
      remotePositions,
      {
        spatialMode: lab.voiceSpatialMode,
        betuahWcDoorOpen: lab.betuahWcDoorOpen,
        betuahClubDoorOpen: lab.betuahClubDoorOpen,
        glassDoorOpen: lab.glassDoorOpen,
      }
    );
  }

  private returnIdleVehicles(): void {
    const mp = useMultiplayerStore.getState();
    const occupied = occupiedVehicles(mp.remoteStates, Date.now());
    if (this.activeBike) occupied.add(this.activeBike.id);
    if (this.activeCar) occupied.add(this.activeCar.id);
    if (this.seatRequest?.seatedCar) occupied.add(this.seatRequest.vehicleId);
    const now = multiplayerService.getSyncedNowMs();
    const cars = this.idleVehicles.due(multiplayerService.getSyncedWorldCars(), occupied, now);
    const bikes = this.idleVehicles.due(multiplayerService.getSyncedWorldBikes(), occupied, now);
    // Only one peer publishes each return. All peers observe seat changes so
    // a host handoff does not reset the ten-minute clock.
    if (mp.connectionState === 'connected' && mp.onlinePlayerIds.some(id => id < mp.playerId)) return;
    for (const record of cars) {
      this.applyWorldCarRecord(record, 'RESTORE', false);
      multiplayerService.broadcastWorldCarEvent('RESTORE', record);
    }
    for (const record of bikes) {
      this.applyWorldBikeRecord(record, 'RESTORE', false);
      multiplayerService.broadcastWorldBikeEvent('RESTORE', record);
    }
  }

  private startLoop(): void {
    if (!this.webglRenderer) return;
    let lastTime = performance.now();

    const frame = (nowMs: number) => {
      if (this.disposed) return;
      try {
      // The loading screen covers the canvas. Leave the camera and renderer
      // to the warmup pass until it restores the real player view.
      if (!this.preloadState.done) {
        lastTime = nowMs;
        return;
      }
      const profActive = this.perfProfilerEnabled || Boolean(this.perfHudEl);
      const frameStartCpuMs = profActive ? performance.now() : 0;
      const rawDeltaMs = Math.max(0.1, nowMs - lastTime);
      // Car motion is substepped at 120 Hz. Keep short frame spikes from
      // dropping travel time while retaining a limit for background tabs.
      const dtSec = Math.min(this.activeCar ? .1 : .05, Math.max(.001, rawDeltaMs / 1000));
      lastTime = nowMs;
      let phaseMoveMs = 0;
      let phaseLabMs = 0;
      let phaseCourtyardMs = 0;
      let phaseBetuahMs = 0;
      let phaseRenderMs = 0;
      let phaseCss3dMs = 0;

      const lab = useLabStore.getState();
      if (nowMs >= this.checkParkedAt) {
        this.checkParkedAt = nowMs + 1000;
        this.returnIdleVehicles();
      }
      // Use elapsed time (not the movement clamp) so all tables stay live even
      // on a slower device, in another activity or after returning to this tab.
      const lift = multiplayerService.lift;
      multiplayerService.tickLift(this.playerPos);
      const ridingLift=lab.interactionMode==='ROAMING' && !this.activeCar && !this.activeBike &&
        !this.seatRequest && inCab(this.playerPos);
      if (ridingLift) this.playerPos.y=lift.y+PLAYER_EYE_HEIGHT;
      if (this.liftPhase!==lift.state.phase) {
        this.liftPhase=lift.state.phase;
        if (ridingLift || (forklikAction(this.playerPos)?.call===lift.floor && !lab.playerWasted)) {
          if (this.liftPhase==='levelling') soundEngine.playLiftChime();
          if (this.liftPhase==='opening' || this.liftPhase==='closing') soundEngine.playLiftDoors();
        }
      }
      this.poolBalls.update(rawDeltaMs / 1000, this.playerPos, lift, (shot, elapsed) => {
        if (shot.shooter === useMultiplayerStore.getState().playerId) {
          multiplayerService.sendPoolShot(shot, elapsed);
        }
      });
      // The full-screen workbench has its own on-demand renderer.
      if (lab.utpOpen) {
        this.updateVoiceSpatial(nowMs);
        return;
      }
      if (lab.interactionMode === 'WORKSTATION' && lab.isFocusMode && this.isFlatFocusActive) {
        this.updateHeldUsbPose(nowMs, null);
        this.firstPersonEmoteHands?.update(nowMs, dtSec, null, false);
        this.updateVoiceSpatial(nowMs);
        this.resetScrollLock();
        return;
      }

      const tMoveStart = profActive ? performance.now() : 0;
      if (usePool.getState().table && (lab.interactionMode !== 'ROAMING' || lab.playerWasted || !upstairs(this.playerPos))) {
        usePool.setState({table:undefined});
      }
      if (this.seatRequest && lab.interactionMode !== 'ROAMING') this.leaveRide();
      if (lab.interactionMode === 'TRANSITIONING') {
        this.updateTransition(nowMs);
      } else if (lab.interactionMode === 'ROAMING') {
        if (!this.updatePassenger(dtSec)) this.updateRoamingMovement(dtSec);
      } else if (lab.interactionMode === 'BETUAH_SEAT') {
        const nowSec = nowMs * 0.001;
        const danceRoll = lab.activeEmote === 'DANCE' ? Math.sin(nowSec * 3.6) * 0.024 : 0;
        const danceBob = lab.activeEmote === 'DANCE' ? Math.abs(Math.sin(nowSec * 7.2)) * 0.032 : 0;
        const seatAnchorX = lab.betuahSeatPose?.x ?? this.playerPos.x;
        const seatAnchorY = (lab.betuahSeatPose?.y ?? this.playerPos.y) + danceBob;
        const seatAnchorZ = lab.betuahSeatPose?.z ?? this.playerPos.z;
        this.tppAnchorScratch.set(seatAnchorX, seatAnchorY, seatAnchorZ);
        const camResult = this.tppCamera.update({
          anchorPos: this.tppAnchorScratch,
          yaw: this.yaw,
          pitch: this.pitch,
          roll: danceRoll,
          cameraMode: lab.cameraMode,
          tppDistance: lab.tppDistance,
          tppHeight: lab.tppHeight,
          tppSmoothness: lab.tppSmoothness,
          dtSec,
          collision: {
            location: lab.activeLocation,
            playerInLabRoom: lab.playerInLabRoom,
            glassDoorOpen: lab.glassDoorOpen,
            courtyardWcDoorsOpen: lab.courtyardWcDoorsOpen,
            betuahFloor: lab.betuahFloor,
            betuahInClub: lab.betuahInClub,
            betuahWcDoorOpen: lab.betuahWcDoorOpen,
            betuahClubDoorOpen: lab.betuahClubDoorOpen,
          },
        });
        this.camera.position.copy(camResult.position);
        this.camera.rotation.set(camResult.pitch, camResult.yaw, camResult.roll, 'YXZ');
        this.lastTppShowLocalAvatar = camResult.shouldShowLocalAvatar;
        this.lastTppHideFpViewmodel = camResult.shouldHideFirstPersonViewmodel;
        this.lastTppEffectiveDist = camResult.effectiveDistance;
      } else if (lab.interactionMode === 'KOST_SLEEP' && lab.kostBedPose) {
        const pose = lab.kostBedPose;
        const nowSec = nowMs * 0.001;
        const breath = Math.sin(nowSec * 1.45) * 0.012;
        const breathRoll = Math.sin(nowSec * 1.45) * 0.008;
        if (lab.cameraMode === 'FPS') {
          this.pitch = THREE.MathUtils.clamp(this.pitch, -0.12, 1.18);
          this.camera.position.set(pose.pillowX, pose.pillowY + breath, pose.pillowZ);
          this.camera.rotation.set(this.pitch, this.yaw, breathRoll, 'YXZ');
          this.lastTppShowLocalAvatar = false;
          this.lastTppHideFpViewmodel = true;
          this.lastTppEffectiveDist = 0;
        } else {
          this.tppAnchorScratch.set(pose.x, pose.y + 0.55, pose.z);
          const camResult = this.tppCamera.update({
            anchorPos: this.tppAnchorScratch,
            yaw: this.yaw,
            pitch: this.pitch,
            roll: 0,
            cameraMode: lab.cameraMode,
            tppDistance: lab.tppDistance,
            tppHeight: lab.tppHeight,
            tppSmoothness: lab.tppSmoothness,
            dtSec,
            collision: {
              location: lab.activeLocation,
              playerInLabRoom: lab.playerInLabRoom,
              glassDoorOpen: lab.glassDoorOpen,
              courtyardWcDoorsOpen: lab.courtyardWcDoorsOpen,
              betuahFloor: lab.betuahFloor,
              betuahInClub: lab.betuahInClub,
              betuahWcDoorOpen: lab.betuahWcDoorOpen,
              betuahClubDoorOpen: lab.betuahClubDoorOpen,
            },
          });
          this.camera.position.copy(camResult.position);
          this.camera.rotation.set(camResult.pitch, camResult.yaw, camResult.roll, 'YXZ');
          this.lastTppShowLocalAvatar = camResult.shouldShowLocalAvatar;
          this.lastTppHideFpViewmodel = true;
          this.lastTppEffectiveDist = camResult.effectiveDistance;
        }
        // Passive health recovery while resting on Kost bed (+12 HP/sec)
        if (lab.playerHealth < lab.playerMaxHealth && !lab.playerWasted) {
          this.kostSleepHealAccumSec += dtSec;
          while (this.kostSleepHealAccumSec >= 0.5) {
            this.kostSleepHealAccumSec -= 0.5;
            lab.healPlayer(6);
          }
        } else {
          this.kostSleepHealAccumSec = 0;
        }
      } else if (lab.interactionMode === 'WORKSTATION' && this.focusTransition) {
        this.lastTppShowLocalAvatar = false;
        this.lastTppHideFpViewmodel = false;
        this.lastTppEffectiveDist = 0;
        this.updateFocusTransition(nowMs);
      } else if (lab.interactionMode === 'WORKSTATION' && lab.focusedWorkstationId && this.cssObject) {
        this.lastTppShowLocalAvatar = false;
        this.lastTppHideFpViewmodel = false;
        this.lastTppEffectiveDist = 0;
        // Keep CSS3D aligned cleanly inside Acer monitor bezel
        this.showCss3dScreen(lab.focusedWorkstationId);
      } else if (
        lab.interactionMode === 'WHITEBOARD' ||
        lab.interactionMode === 'LECTURER_SEAT' ||
        lab.interactionMode === 'START'
      ) {
        this.lastTppShowLocalAvatar = false;
        this.lastTppHideFpViewmodel = false;
        this.lastTppEffectiveDist = 0;
      }

      // Smooth mouse look-sway inertia so FPP character hands & held items lag organically like AAA FPS
      let rawYawDelta = this.yaw - this.prevFpCamYaw;
      if (rawYawDelta > Math.PI) rawYawDelta -= Math.PI * 2;
      else if (rawYawDelta < -Math.PI) rawYawDelta += Math.PI * 2;
      const rawPitchDelta = this.pitch - this.prevFpCamPitch;
      this.prevFpCamYaw = this.yaw;
      this.prevFpCamPitch = this.pitch;
      const swayDamp = 1 - Math.exp(-12 * dtSec);
      const targetSwayX = THREE.MathUtils.clamp(-rawYawDelta * 0.32, -0.024, 0.024);
      const targetSwayY = THREE.MathUtils.clamp(-rawPitchDelta * 0.28, -0.022, 0.022);
      this.fpLookSwayX = THREE.MathUtils.lerp(this.fpLookSwayX, targetSwayX, swayDamp);
      this.fpLookSwayY = THREE.MathUtils.lerp(this.fpLookSwayY, targetSwayY, swayDamp);

      this.updateHeldUsbPose(nowMs, lab.heldUsbPcId, lab.heldCabinetItem, lab.heldAcRemote);
      const mpLocalFp = useMultiplayerStore.getState();
      const desiredFpVariant = pickAvatarVariant(mpLocalFp.playerId || 'local-player');
      if (
        this.firstPersonEmoteHands &&
        this.firstPersonEmoteHands.getVariant() !== desiredFpVariant
      ) {
        this.firstPersonEmoteHands.setVariant(desiredFpVariant);
      }

      const fuelView = useFuelStore.getState();
      const fuelVehicle = this.activeBike ?? this.activeCar;
      const fuelOrder = this.fuel.order;
      const fuelPump = this.fuel.pump;
      if (this.remoteAvatars) {
        this.fuelScene ??= new FuelServiceScene(this.scene, this.remoteAvatars);
        if (!fuelOrder || !fuelPump || !fuelVehicle) {
          const position = fuelVehicle?.visual.root.position ?? this.playerPos;
          this.fuelScene.stayNear(position.x, position.z, dtSec);
        }
      }
      const pool = usePool.getState();
      const hasUiModalOpen =
        !!pool.table || !!fuelView.service ||
        lab.locatorOpen ||
        lab.hardwareModalOpen ||
        lab.projectorModalOpen ||
        lab.acModalOpen ||
        lab.serverCiscoModalOpen ||
        lab.utpOpen ||
        lab.betuahDjModalOpen ||
        lab.betuahCashierModalOpen ||
        lab.betuahFridgeModalOpen ||
        lab.betuahOrderSlipModalOpen ||
        lab.betuahTvModalOpen ||
        lab.lecturerModal !== null;
      const localRiggedReady = Boolean(this.remoteAvatars?.isLocalAvatarRigged());
      const isFppBike = Boolean(
        this.activeBike &&
          lab.cameraMode === 'FPS' &&
          !this.isFlatFocusActive &&
          lab.interactionMode === 'ROAMING' &&
          !hasUiModalOpen &&
          !lab.playerWasted
      );
      const useTrueFppBikeBody = isFppBike && localRiggedReady;
      const holdingRightItem =
        !this.activeBike &&
        !this.activeCar &&
        (lab.heldUsbPcId !== null ||
          lab.heldCabinetItem !== null ||
          lab.heldAcRemote ||
          lab.heldBetuahFood !== null ||
          lab.heldBetuahOrderSlip !== null);
      const heldItemKind: FirstPersonHeldItemKind | null =
        lab.heldUsbPcId !== null
          ? 'USB'
          : lab.heldAcRemote
            ? 'AC_REMOTE'
            : lab.heldCabinetItem !== null
              ? 'TOOL'
              : lab.heldBetuahFood !== null
                ? 'FOOD'
                : lab.heldBetuahOrderSlip !== null
                  ? 'ORDER_SLIP'
                  : null;
      const showFpHands =
        (isFppBike && !useTrueFppBikeBody) ||
        (!isFppBike &&
          !this.isFlatFocusActive &&
          !this.lastTppHideFpViewmodel &&
          !hasUiModalOpen &&
          !lab.playerWasted &&
          !this.activeCar &&
          (lab.interactionMode === 'ROAMING' || lab.interactionMode === 'BETUAH_SEAT'));

      const moveInputMag = Math.min(
        1,
        Math.hypot(
          (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0) + this.virtualStrafe,
          (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0) + this.virtualForward
        )
      );
      const isSprintingNow =
        (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && moveInputMag > 0.1;

      const fpHandsContext: FirstPersonHandsContext =
        isFppBike && !useTrueFppBikeBody && this.activeBike
          ? {
              ridingBike: true,
              bikeSteer: this.activeBike.physics.steerSmoothed,
              moveSpeedNorm: Math.min(1, Math.abs(this.activeBike.physics.speed) / 14),
            }
          : {
              moveSpeedNorm: isSprintingNow ? moveInputMag : moveInputMag * 0.58,
              isSprinting: isSprintingNow,
              isAirborne: this.isAirborne,
              holdingRightItem,
              heldItemKind,
              heldItemBobY: this.lastHeldItemBobY,
              heldItemSwayX: this.lastHeldItemSwayX,
              heldItemLungeZ: this.lastHeldItemLungeZ,
              lookSwayX: this.fpLookSwayX,
              lookSwayY: this.fpLookSwayY,
              // Once True-FPP headless TPP body is loaded, real TPP arms render on the body (no floating stubs)
              showRoamingHands:
                !localRiggedReady &&
                lab.interactionMode === 'ROAMING' &&
                !this.activeBike &&
                !this.activeCar &&
                !holdingRightItem &&
                lab.activeEmote !== 'SIT_CHILL',
            };

      const activeLocalPunch =
        this.localPunchTimerSec > 0 && !lab.playerWasted && !this.activeBike && !this.activeCar
          ? {
              active: true,
              progress: 1 - this.localPunchTimerSec / MELEE_SWING_DURATION_SEC,
              combo: this.localPunchCombo,
            }
          : null;
      this.firstPersonEmoteHands?.update(
        nowMs,
        dtSec,
        isFppBike ? null : lab.activeEmote,
        showFpHands,
        activeLocalPunch,
        fpHandsContext
      );
      const feelOut = this.gameFeel.update(dtSec);
      if (lab.playerWasted) {
        this.wastedSlowMoScale = THREE.MathUtils.lerp(
          this.wastedSlowMoScale,
          0.2,
          1 - Math.exp(-6.5 * dtSec)
        );
        this.wastedElapsedSec += dtSec;
      } else {
        this.wastedSlowMoScale = 1.0;
        this.wastedElapsedSec = 0;
      }
      const worldSimDt = dtSec * this.wastedSlowMoScale * feelOut.timeScale;
      if (lab.interactionMode === 'ROAMING' && feelOut.trauma > 0) {
        this.camera.position.x += feelOut.offsetX;
        this.camera.position.y += feelOut.offsetY;
        this.camera.position.z += feelOut.offsetZ;
        this.camera.rotation.z += feelOut.rollRad;
      }
      this.updateBetuahFoods(worldSimDt);
      this.updateFallenReParkedBikes(worldSimDt);
      if (this.parkedSlides.size) this.moveHitCars(worldSimDt);
      for (let i = 0; i < this.reParkedCars.length; i += 1) {
        this.reParkedCars[i].visual.updateEffects(worldSimDt, 0);
      }
      updateWorldCrashedCars(worldSimDt);
      if (
        lab.interactionMode === 'ROAMING' ||
        lab.interactionMode === 'WORKSTATION' ||
        lab.interactionMode === 'WHITEBOARD' ||
        lab.interactionMode === 'LECTURER_SEAT' ||
        lab.interactionMode === 'BETUAH_SEAT' ||
        lab.interactionMode === 'KOST_SLEEP'
      ) {
        const isMoving =
          lab.interactionMode === 'ROAMING' &&
          (this.keys.has('KeyW') ||
            this.keys.has('KeyA') ||
            this.keys.has('KeyS') ||
            this.keys.has('KeyD') ||
            this.keys.has('ArrowUp') ||
            this.keys.has('ArrowDown') ||
            this.keys.has('ArrowLeft') ||
            this.keys.has('ArrowRight') ||
            Math.hypot(this.virtualForward, this.virtualStrafe) > 0.08);
        const isSprinting =
          isMoving &&
          (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint);
        const ridingBikeNow = lab.interactionMode === 'ROAMING' ? this.activeBike : null;
        const animation_state =
          ridingBikeNow
            ? 'seated'
            : lab.interactionMode === 'KOST_SLEEP'
            ? 'sleeping'
            : lab.interactionMode === 'WORKSTATION'
            ? lab.isSpectating
              ? 'idle'
              : 'seated'
            : lab.interactionMode === 'BETUAH_SEAT' || lab.interactionMode === 'LECTURER_SEAT'
            ? 'seated'
            : lab.interactionMode === 'WHITEBOARD'
            ? 'whiteboard'
            : isSprinting
            ? 'sprint'
            : isMoving
            ? 'walk'
            : 'idle';

        const seatedOnBetuah = lab.interactionMode === 'BETUAH_SEAT' && lab.betuahSeatPose !== null;
        const sleepingOnKostBed = lab.interactionMode === 'KOST_SLEEP' && lab.kostBedPose !== null;
        const seatedAtLecturer = lab.interactionMode === 'LECTURER_SEAT';
        const drivingCarNow = this.activeCar;
        const broadcastPos =
          drivingCarNow
            ? {
                x: drivingCarNow.visual.root.position.x,
                y: drivingCarNow.groundY + PLAYER_EYE_HEIGHT,
                z: drivingCarNow.visual.root.position.z,
              }
            : sleepingOnKostBed && lab.kostBedPose
            ? {
                x: lab.kostBedPose.x,
                y: lab.kostBedPose.y,
                z: lab.kostBedPose.z,
              }
            : seatedOnBetuah && lab.betuahSeatPose
            ? {
                x: lab.betuahSeatPose.x,
                y: lab.betuahSeatPose.y,
                z: lab.betuahSeatPose.z,
              }
            : seatedAtLecturer
            ? {
                x: 3.73,
                y: LECTURER_SEAT_POSE.pos.y,
                z: -6.82,
              }
            : {
                x: this.playerPos.x,
                y: this.playerPos.y + (ridingBikeNow ? 0 : this.jumpOffsetY),
                z: this.playerPos.z,
              };
        const broadcastYaw =
          this.rideDriver ? this.localAvatarYaw : drivingCarNow
            ? drivingCarNow.physics.yaw
            : ridingBikeNow
            ? ridingBikeNow.physics.yaw
            : sleepingOnKostBed && lab.kostBedPose
            ? lab.kostBedPose.yaw
            : seatedOnBetuah && lab.betuahSeatPose
            ? lab.betuahSeatPose.yaw
            : seatedAtLecturer
            ? Math.PI
            : lab.cameraMode === 'TPP'
            ? this.localAvatarYaw
            : this.yaw;

        const isRagdollNow = this.ragdollTimerSec > 0;
        const broadcastCarPayload = this.buildActiveCarRidePayload();
        const driving = drivingCarNow ?? ridingBikeNow;
        const network = useMultiplayerStore.getState();
        const seatId = driving && !lab.playerWasted && !ridingBikeNow?.transition &&
          network.connectionState === 'connected' ? driving.id : undefined;
        if (this.seatVehicle !== seatId) {
          this.seatVehicle = seatId;
          this.passengers = [];
        }
        if (driving && seatId) {
          this.passengers = grantSeats(network.remoteStates, this.passengers, network.playerId, seatId,
            this.playerPos, driving.physics.yaw, driving.physics.speed, drivingCarNow?.variant, Date.now());
        }
        multiplayerService.setRideSeats(this.seatRequest, seatId, this.passengers);
        multiplayerService.setRideFuel(fuelVehicle ? {
          id: fuelVehicle.id,
          ml: this.fuel.tank(fuelVehicle.id, fuelVehicle.variant).ml,
          service: fuelOrder && fuelPump ? {
            pump: PERTAMINA_PUMPS.indexOf(fuelPump), startMl: fuelOrder.startMl,
            amountMl: fuelOrder.amountMl, elapsed: Math.round(fuelOrder.elapsed * 100) / 100,
          } : undefined,
        } : undefined);
        const broadcastBikePayload =
          !drivingCarNow && ridingBikeNow
            ? {
                variant: ridingBikeNow.variant,
                bodyHex: ridingBikeNow.bodyHex,
                leanZ: Number(ridingBikeNow.physics.leanZ.toFixed(3)),
                speed: Number(ridingBikeNow.physics.speed.toFixed(2)),
                pitchX: Number(
                  (ridingBikeNow.slopePitchX + ridingBikeNow.physics.accelPitchX).toFixed(3)
                ),
                braking: ridingBikeNow.lastBraking,
                boosting: ridingBikeNow.lastBoosting,
                worldBikeId: ridingBikeNow.id,
              }
            : null;

        if (this.wasRagdollActive && !isRagdollNow) {
          multiplayerService.forceBroadcastPlayerState({
            position: broadcastPos,
            rotation: { yaw: broadcastYaw, pitch: this.pitch },
            animation_state,
            seated_pc_id:
              lab.interactionMode === 'WORKSTATION' && !lab.isSpectating
                ? lab.focusedWorkstationId
                : null,
            emote: ridingBikeNow || drivingCarNow ? null : lab.activeEmote,
            bike: broadcastBikePayload,
            car: broadcastCarPayload,
            hp: lab.playerHealth,
            wasted: lab.playerWasted,
            ragdoll: false,
          });
        } else {
          multiplayerService.broadcastPlayerState({
            position: broadcastPos,
            rotation: { yaw: broadcastYaw, pitch: this.pitch },
            animation_state,
            seated_pc_id:
              lab.interactionMode === 'WORKSTATION' && !lab.isSpectating
                ? lab.focusedWorkstationId
                : null,
            emote: ridingBikeNow || drivingCarNow ? null : lab.activeEmote,
            bike: broadcastBikePayload,
            car: broadcastCarPayload,
            hp: lab.playerHealth,
            wasted: lab.playerWasted,
            ragdoll: isRagdollNow,
          });
        }
        this.wasRagdollActive = isRagdollNow;

        // Notify nearby campus NPCs whenever player triggers a new emote (wave, dance, raise hand, sit)
        const currentEmote = ridingBikeNow ? null : lab.activeEmote;
        if (currentEmote !== this.lastNotifiedEmote) {
          this.lastNotifiedEmote = currentEmote;
          if (currentEmote && this.courtyardHandle) {
            const emoteReply = this.courtyardHandle.notifyNpcEmote?.(
              this.playerPos,
              currentEmote,
              performance.now()
            );
            if (emoteReply) {
              this.playSpatialNpcVoice(emoteReply, 'direct');
            }
          }
        }

        // Spatial remote motorcycle engine audio for nearest riding peer within 28m
        const mpAudio = useMultiplayerStore.getState();
        if (lab.audioMuted || lab.audioVolume <= 0) {
          soundEngine.updateRemoteBikeEngine(false, 0, false, 999);
        } else {
          let nearestDist = 28;
          let nearestSpeedRatio = 0;
          let nearestBoosting = false;
          for (const remote of Object.values(mpAudio.remoteStates)) {
            if (!remote.bike || remote.player_id === mpAudio.playerId) continue;
            const d = Math.hypot(
              remote.position.x - this.playerPos.x,
              remote.position.z - this.playerPos.z
            );
            if (d < nearestDist) {
              nearestDist = d;
              nearestSpeedRatio = Math.min(
                1,
                Math.abs(remote.bike.speed) / MOTORCYCLE_BOOST_TOP_SPEED
              );
              nearestBoosting = Boolean(remote.bike.boosting);
            }
          }
          if (nearestDist < 28) {
            soundEngine.updateRemoteBikeEngine(
              true,
              nearestSpeedRatio,
              nearestBoosting,
              nearestDist
            );
          } else {
            soundEngine.updateRemoteBikeEngine(false, 0, false, 999);
          }
        }

        // Update local player 3D character for TPP AND True First-Person headless mode (FPP)
        const mpLocal = useMultiplayerStore.getState();
        const showLocalFppHeadless =
          !this.rideDriver &&
          (lab.interactionMode === 'ROAMING' || lab.interactionMode === 'BETUAH_SEAT') &&
          lab.cameraMode === 'FPS' &&
          !this.lastTppShowLocalAvatar &&
          !this.activeCar &&
          !this.isFlatFocusActive &&
          !hasUiModalOpen &&
          !lab.playerWasted &&
          !(this.ragdollTimerSec > 0 && !ridingBikeNow);
        const showLocalChar =
          ((lab.interactionMode === 'ROAMING' ||
            lab.interactionMode === 'BETUAH_SEAT' ||
            lab.interactionMode === 'KOST_SLEEP') &&
            this.lastTppShowLocalAvatar) ||
          showLocalFppHeadless;
        const localFppArmMask: LocalAvatarArmMask = !showLocalFppHeadless
          ? 'full'
          : ridingBikeNow
            ? 'full'
            : activeLocalPunch?.active || lab.activeEmote === 'DANCE'
              ? 'noBoth'
              : holdingRightItem ||
                  lab.activeEmote === 'WAVE' ||
                  lab.activeEmote === 'RAISE_HAND'
                ? 'noRight'
                : 'full';
        const localCharFloorY = ridingBikeNow
          ? ridingBikeNow.groundY
          : sleepingOnKostBed && lab.kostBedPose
          ? lab.kostBedPose.y
          : seatedOnBetuah && lab.betuahSeatPose
          ? computeAvatarFloorY(lab.betuahSeatPose.y, 'seated', null)
          : this.playerPos.y - PLAYER_EYE_HEIGHT + this.jumpOffsetY;
        const jumpPrepNow =
          this.jumpPrepRemainingSec > 0
            ? Math.sin(((JUMP_PREP_SEC - this.jumpPrepRemainingSec) / JUMP_PREP_SEC) * Math.PI)
            : 0;
        const jumpLandingNow =
          this.jumpLandingTimer > 0
            ? Math.sin((this.jumpLandingTimer / JUMP_LANDING_SEC) * Math.PI) * this.jumpLandingStrength
            : 0;
        const ragdollActiveNow = !ridingBikeNow && this.ragdollTimerSec > 0;
        const ragdollElapsedNow = this.ragdollTotalSec - this.ragdollTimerSec;
        const ragdollStandUpNow = ragdollActiveNow ? this.getRagdollStandUpBlend() : 1;
        const ragdollGroundY = isInsideSeamlessBetuahZone(broadcastPos.x, broadcastPos.z)
          ? this.playerPos.y - PLAYER_EYE_HEIGHT
          : Math.min(
              this.playerPos.y - PLAYER_EYE_HEIGHT,
              getCourtyardGroundY(broadcastPos.x, broadcastPos.z, this.playerPos.y - PLAYER_EYE_HEIGHT)
            );
        const resolvedLocalCharFloorY =
          ragdollActiveNow && !this.isAirborne ? ragdollGroundY : localCharFloorY;
        const localBikeTr = ridingBikeNow?.transition ?? null;
        let localAvatarPosX = broadcastPos.x;
        let localAvatarPosZ = broadcastPos.z;
        let localAvatarBikeSideOff = localBikeTr ? localBikeTr.lastEval.riderSideOffset : 0;
        let localAvatarBikeBackOff = localBikeTr ? localBikeTr.lastEval.riderBackOffset : 0;
        if (ridingBikeNow && localBikeTr) {
          const bX = ridingBikeNow.visual.root.position.x;
          const bZ = ridingBikeNow.visual.root.position.z;
          const bYaw = ridingBikeNow.physics.yaw;
          localAvatarPosX = bX;
          localAvatarPosZ = bZ;
          if (localBikeTr.mode !== 'DISMOUNT') {
            const blendIn = Math.min(1, localBikeTr.lastEval.overallProgress / 0.25);
            const easeIn = blendIn * blendIn * (3 - 2 * blendIn);
            const startRelX = localBikeTr.startPlayerX - bX;
            const startRelZ = localBikeTr.startPlayerZ - bZ;
            const startLocalX = startRelX * Math.cos(bYaw) - startRelZ * Math.sin(bYaw);
            const startLocalZ = startRelX * Math.sin(bYaw) + startRelZ * Math.cos(bYaw);
            localAvatarBikeSideOff = THREE.MathUtils.lerp(
              THREE.MathUtils.clamp(startLocalX, -1.6, 1.6),
              localBikeTr.lastEval.riderSideOffset,
              easeIn
            );
            localAvatarBikeBackOff = THREE.MathUtils.lerp(
              THREE.MathUtils.clamp(startLocalZ, -1.6, 1.6),
              localBikeTr.lastEval.riderBackOffset,
              easeIn
            );
          }
        }
        if (showLocalFppHeadless && !ridingBikeNow) {
          // Shift headless FPP torso 11cm behind camera eye along facing yaw so looking straight down never clips collar
          localAvatarPosX += Math.sin(broadcastYaw) * 0.11;
          localAvatarPosZ += Math.cos(broadcastYaw) * 0.11;
        }
        if (this.fuelScene && fuelOrder && fuelPump && fuelVehicle) {
          this.fuelScene.update(fuelVehicle, fuelPump, fuelOrder, this.camera,
            mpLocal.playerId || 'local-player', mpLocal.avatarColor || '#0B66E4', dtSec);
        } else if (!pool.table) this.remoteAvatars?.updateLocalAvatar({
          playerId: mpLocal.playerId || 'local-player',
          avatarColor: mpLocal.avatarColor || '#0B66E4',
          visible: showLocalChar && !this.rideDriver?.car,
          hideHead: showLocalFppHeadless,
          armMask: localFppArmMask,
          position: {
            x: this.rideDriver ? this.playerPos.x : localAvatarPosX,
            y: resolvedLocalCharFloorY,
            z: this.rideDriver ? this.playerPos.z : localAvatarPosZ,
          },
          yaw: ridingBikeNow ? ridingBikeNow.physics.yaw : broadcastYaw,
          animationState: animation_state,
          isAirborne: !ridingBikeNow && this.isAirborne && !seatedOnBetuah,
          verticalVelocity: ridingBikeNow ? 0 : this.verticalVelocity,
          jumpPrep: ridingBikeNow || seatedOnBetuah ? 0 : jumpPrepNow,
          jumpLanding: ridingBikeNow || seatedOnBetuah ? 0 : jumpLandingNow,
          airSpeed: ridingBikeNow ? 0 : this.jumpAirSpeedNorm,
          ragdoll: ragdollActiveNow
            ? {
                active: true,
                progress: ragdollElapsedNow / this.ragdollTotalSec,
                airborne: this.isAirborne,
                spinAngle: this.ragdollSpinAngle,
                tumblePitch: this.ragdollTumblePitch,
                tumbleRoll: this.ragdollTumbleRoll,
                standUpBlend: ragdollStandUpNow,
                velX: this.ragdollVelX,
                velY: this.verticalVelocity,
                velZ: this.ragdollVelZ,
                impactJolt: this.ragdollImpactJolt,
                faceDown: this.ragdollFaceDown,
                seed: this.ragdollSeed,
                groundY: ragdollGroundY,
              }
            : null,
          bikeRide: this.rideDriver?.bike ? pillion(this.rideDriver.bike) : ridingBikeNow
            ? {
                variant: ridingBikeNow.variant,
                bodyHex: ridingBikeNow.bodyHex,
                leanZ: ridingBikeNow.physics.leanZ,
                steer: ridingBikeNow.physics.steerSmoothed,
                speed: ridingBikeNow.physics.speed,
                pitchX: ridingBikeNow.slopePitchX + ridingBikeNow.physics.accelPitchX,
                braking: ridingBikeNow.lastBraking,
                boosting: ridingBikeNow.lastBoosting,
                attachVisual: false,
                mountPhase: localBikeTr ? localBikeTr.lastEval.phase : 'RIDING',
                mountProgress: localBikeTr ? localBikeTr.lastEval.phaseProgress : 1,
                mountSide: localBikeTr ? localBikeTr.side : -1,
                legSwingArc: localBikeTr ? localBikeTr.lastEval.legSwingArc : 0,
                torsoBend: localBikeTr ? localBikeTr.lastEval.torsoBend : 0,
                gripReach: localBikeTr ? localBikeTr.lastEval.gripReach : 1,
                riderSideOffset: localAvatarBikeSideOff,
                riderBackOffset: localAvatarBikeBackOff,
                riderYawOffset: localBikeTr ? localBikeTr.lastEval.riderYawOffset : 0,
                riderLiftY: localBikeTr ? localBikeTr.lastEval.riderLiftY : 0,
              }
            : null,
          emote: ridingBikeNow ? null : lab.activeEmote,
          punch: activeLocalPunch,
          hitRecoil: this.localHitRecoilSec > 0 ? Math.min(1, this.localHitRecoilSec / 0.36) : 0,
          dtSec,
        });
      } else if (!pool.table) {
        this.remoteAvatars?.updateLocalAvatar({
          playerId: useMultiplayerStore.getState().playerId || 'local-player',
          avatarColor: useMultiplayerStore.getState().avatarColor || '#0B66E4',
          visible: false,
          position: { x: this.playerPos.x, y: this.playerPos.y - PLAYER_EYE_HEIGHT, z: this.playerPos.z },
          yaw: this.localAvatarYaw,
          animationState: 'idle',
          isAirborne: false,
          verticalVelocity: 0,
          emote: null,
          dtSec,
        });
      }
      if (pool.table) {
        const pose = pool.updateView?.(this.scene, this.camera, nowMs, this.poolBalls.playerPoses);
        const mp = useMultiplayerStore.getState();
        this.remoteAvatars?.updateLocalAvatar({
          playerId: mp.playerId || 'local-player', avatarColor: mp.avatarColor || '#0B66E4',
          visible: !!pose, hideHead: pose?.firstPerson, armMask: pose?.firstPerson ? 'bridgeOnly' : 'full',
          position: pose?.feet ?? this.playerPos, yaw: pose?.yaw ?? this.localAvatarYaw,
          animationState: 'idle', isAirborne: false, verticalVelocity: 0, emote: null, dtSec, poolPose: pose,
        });
      }
      this.remoteAvatars?.update(dtSec, this.camera.position, this.getHiddenSeatedPcId(), this.passengers.length ? {
        seats:this.passengers, position:this.playerPos, yaw:this.localAvatarYaw, bike:this.activeBike && {
          variant:this.activeBike.variant, bodyHex:this.activeBike.bodyHex, speed:this.activeBike.physics.speed,
          leanZ:this.activeBike.physics.leanZ, pitchX:this.activeBike.slopePitchX,
        },
      } : undefined, this.poolBalls.playerPoses, pool.table);
      this.fuelScene?.updatePeers(useMultiplayerStore.getState().remoteStates, this.camera, dtSec);
      this.fuelScene?.updateTraffic(this.courtyardHandle?.fuelCustomer, dtSec);
      this.updateVoiceSpatial(nowMs);

      // Simultaneous seat-race tie-breaker: never allow two players to stay overlapping on the same chair
      if (lab.interactionMode === 'BETUAH_SEAT' && lab.betuahSeatPose) {
        const occ = getRemoteBetuahSeatOccupant(lab.betuahSeatPose);
        if (shouldYieldSeatToOccupant(occ) && occ) {
          soundEngine.playDoorLocked();
          lab.notifySeatBlocked(`Kursi sudah diduduki ${occ.username}, silakan pilih kursi lain.`);
          lab.leaveBetuahSeat();
        }
      } else if (lab.interactionMode === 'LECTURER_SEAT') {
        const occ = getRemoteLecturerSeatOccupant();
        if (shouldYieldSeatToOccupant(occ) && occ) {
          soundEngine.playDoorLocked();
          lab.notifySeatBlocked(`Kursi Dosen sudah diduduki ${occ.username}, tidak bisa duduk di situ.`);
          lab.leaveLecturerSeat();
        }
      }
      if (profActive) {
        phaseMoveMs = performance.now() - tMoveStart;
      }
      // Unified seamless world: Lab/Courtyard culling + Dipati Ukur traffic always stay live
      {
        this.syncLabInteriorVisibility(lab.activeLocation);
        // Accurate 4-sided indoor/outdoor blend around Lab room (x in [-5.1..+5.1], z in [-7.4..+6.8], ramp 1.4m)
        const distOutsideX = Math.max(0, Math.abs(this.playerPos.x) - 5.1);
        const distOutsideZ = Math.max(0, this.playerPos.z - 6.8, -7.4 - this.playerPos.z);
        const outdoorBlend = THREE.MathUtils.clamp(Math.max(distOutsideX, distOutsideZ) / 1.4, 0, 1);

        const showLabInterior = this.labInteriorVisible;
        const tLabStart = profActive ? performance.now() : 0;
        if (showLabInterior) {
          this.roomHandle?.updateRealtimeClock();
          this.roomHandle?.updateRoomState(
            {
              mainPowerOn: lab.mainPowerOn,
              ceilingLightsOn: lab.ceilingLightsOn,
              acPoweredOn: lab.acPoweredOn,
              acTemperature: lab.acTemperature,
              acSwingOn: lab.acSwingOn,
              glassDoorOpen: lab.glassDoorOpen,
              glassDoorLocked: lab.glassDoorLocked,
              serverRackDoorOpen: lab.serverRackDoorOpen,
              labNetworkOnline: lab.labNetworkOnline,
              ciscoPortUpMap: this.getCiscoPortUpMap(lab.ciscoSwitchConfig.ports),
              cabinetDoorOpen: lab.cabinetDoorOpen,
              cabinetItemsTaken: lab.cabinetItemsTaken,
              heldAcRemote: lab.heldAcRemote,
              outdoorBlend,
            },
            dtSec,
            nowMs
          );
        } else {
          this.roomHandle?.updateEntrance(lab.glassDoorOpen, lab.glassDoorLocked, dtSec);
        }
        if (profActive) {
          phaseLabMs = performance.now() - tLabStart;
        }
        const effectiveOutdoorLightBlend = lab.betuahInClub ? 0 : outdoorBlend;
        const tCourtStart = profActive ? performance.now() : 0;
        const trafficObstacles = this.trafficObstaclesScratch;
        trafficObstacles.length = 0;
        if (this.activeCar) {
          const ac = this.activeCar;
          const acObb = ac.visual.getCollisionBox(ac.visual.root.position.x,ac.visual.root.position.z,ac.physics.yaw);
          trafficObstacles.push({
            id: ac.id,
            x: acObb.x,
            z: acObb.z,
            y: ac.groundY,
            yaw: acObb.yaw,
            halfWidth: acObb.halfWidth,
            halfLength: acObb.halfLength,
            isCar: true,
            isPlayerOccupied: true,
            speed: ac.physics.speed,
          });
        } else if (this.activeBike) {
          const ab = this.activeBike;
          trafficObstacles.push({
            id: ab.id,
            x: ab.visual.root.position.x,
            z: ab.visual.root.position.z,
            y: ab.groundY,
            yaw: ab.physics.yaw,
            halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
            halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
            isCar: false,
            isPlayerOccupied: true,
            speed: Math.abs(ab.physics.speed),
          });
        }
        for (let i = 0; i < this.reParkedCars.length; i += 1) {
          const pc = this.reParkedCars[i];
          const pcObb = pc.visual.getCollisionBox(pc.x,pc.z,pc.yaw);
          trafficObstacles.push({
            id: pc.id,
            x: pcObb.x,
            z: pcObb.z,
            y: pc.y,
            yaw: pcObb.yaw,
            halfWidth: pcObb.halfWidth,
            halfLength: pcObb.halfLength,
            isCar: true,
            isPlayerOccupied: false,
            speed: 0,
          });
        }
        for (let i = 0; i < this.reParkedBikes.length; i += 1) {
          const rb = this.reParkedBikes[i];
          if (Math.abs(rb.tipTargetRad ?? 0) > 0.35) continue;
          trafficObstacles.push({
            id: rb.id,
            x: rb.x,
            z: rb.z,
            y: rb.y,
            yaw: rb.yaw,
            halfWidth: MOTORCYCLE_OBB_HALF_WIDTH,
            halfLength: MOTORCYCLE_OBB_HALF_LENGTH,
            isCar: false,
            isPlayerOccupied: false,
            speed: 0,
          });
        }

        // The traffic host also needs the other drivers' footprints, including at the pumps.
        const remoteDrivers = useMultiplayerStore.getState().remoteStates;
        for (const id in remoteDrivers) {
          const remote = remoteDrivers[id];
          const ride = remote.car ?? remote.bike;
          if (!ride || !liveDriver(remote,Date.now())) continue;
          const bounds = rideBounds(remote.car?.variant,remote.car?.targetLength,remote.rotation.yaw,remote.car);
          trafficObstacles.push({
            ...bounds, id:'peer-'+remote.player_id,
            x:remote.position.x+bounds.x, z:remote.position.z+bounds.z,
            y:remote.position.y-PLAYER_EYE_HEIGHT,
            isCar:!!remote.car, speed:ride.speed,
          });
        }
        this.camera.updateMatrixWorld(true);
        const occupied = trafficObstacles[0]?.isPlayerOccupied ? trafficObstacles[0] : undefined;
        const driver = this.activeCar ?? this.activeBike;
        const body = driver && driverBody(driver.physics,this.activeCar ? vehicleMass[this.activeCar.variant] : vehicleMass.MOTOR);
        const trafficRes = this.courtyardHandle?.update(
          worldSimDt,
          nowMs,
          effectiveOutdoorLightBlend,
          lab.glassDoorOpen,
          lab.courtyardWcDoorsOpen,
          lab.hitsRadioStation,
          {
            x: occupied?.x ?? this.playerPos.x,
            groundY: occupied?.y ?? this.playerPos.y - PLAYER_EYE_HEIGHT,
            z: occupied?.z ?? this.playerPos.z,
            isRagdoll: this.ragdollTimerSec > 0 || lab.playerWasted,
            inVehicle: Boolean(this.activeCar || this.activeBike || this.rideDriver),
            vehicleYaw: occupied?.yaw,
            vehicleSpeed: driver?.physics.speed,
            vehicleMassKg: body?.mass,
            vehicleBody: driver && body ? () => driverBody(driver.physics, body.mass) : undefined,
            crashSpeed: nowMs - this.lastCarCrashMs < 1200 ? this.lastCarCrashSpeed : 0,
            onVehicleImpulse: body?.kick,
            onBikeImpact: this.activeBike ? this.handleBikeTrafficImpact : undefined,
            vehicleHalfWidth: occupied?.halfWidth,
            vehicleHalfLength: occupied?.halfLength,
          },
          lab.renderDistance,
          trafficObstacles,
          this.camera
        );
        if (trafficRes?.obstacleImpacts && trafficRes.obstacleImpacts.length > 0) {
          for (let impIdx = 0; impIdx < trafficRes.obstacleImpacts.length; impIdx += 1) {
            const imp = trafficRes.obstacleImpacts[impIdx];
            if (imp.isPlayerOccupied) {
              // Ensure additional traffic cars piling into an occupied player car also take crash damage
              if (
                imp.agent.crashCarId &&
                imp.impactSpeed >= 2.2
              ) {
                const dent = damageWorldCarAtPoint(
                  imp.agent.crashCarId,
                  imp.contactX,
                  imp.contactZ,
                  Math.max(imp.impactSpeed, 4.5),
                  nowMs
                );
                if (dent?.applied && !lab.audioMuted) {
                  soundEngine.playCarCrashCrunch(dent.dentStrength * 0.8);
                }
              }
              continue;
            }
            if (imp.agent.kind === 'MOTOR' && imp.impactSpeed >= 3.0) {
              this.triggerTrafficMotorKnockdown(
                imp.agent,
                imp.contactX,
                imp.contactZ,
                imp.impactSpeed,
                0,
                -imp.agent.dirZ * imp.impactSpeed,
                false
              );
            }
            if (imp.isCarObstacle && imp.impactSpeed >= 2.6) {
              const parkedCar = this.reParkedCars.find((pc) => pc.id === imp.obstacleId);
              const appliedSpeed = Math.max(imp.impactSpeed, 4.2);
              let dentStrength = 0;
              if (parkedCar) {
                const pm = getCarMetrics(parkedCar.variant);
                const pHalfLen = parkedCar.targetLength ? parkedCar.targetLength * 0.49 : pm.halfLength;
                const hitInfo = classifyWorldImpactZone(
                  parkedCar.x,
                  parkedCar.z,
                  parkedCar.yaw,
                  imp.contactX,
                  imp.contactZ,
                  pHalfLen,
                  pm.halfWidth
                );
                const evalRes = parkedCar.visual.applyCrashImpact(
                  hitInfo.zone,
                  hitInfo.localOffsetX,
                  appliedSpeed * 0.85
                );
                if (evalRes.applied) {
                  dentStrength = Math.max(dentStrength, evalRes.dentStrength);
                }
              }
              if (imp.agent.crashCarId) {
                const trafficDent = damageWorldCarAtPoint(
                  imp.agent.crashCarId,
                  imp.contactX,
                  imp.contactZ,
                  appliedSpeed,
                  nowMs
                );
                if (trafficDent?.applied) {
                  dentStrength = Math.max(dentStrength, trafficDent.dentStrength);
                }
              }
              if (dentStrength > 0) {
                const distToPlayer = Math.hypot(
                  this.playerPos.x - imp.contactX,
                  this.playerPos.z - imp.contactZ
                );
                if (distToPlayer < 45 && !lab.audioMuted) {
                  soundEngine.playCarCrashCrunch(dentStrength * 0.8);
                }
              }
            }
          }
        }
        const trafficAudioMuted =
          lab.audioMuted ||
          lab.interactionMode === 'START' ||
          lab.interactionMode === 'PAUSED' ||
          (outdoorBlend < 0.05 && !lab.glassDoorOpen);
        npcVoiceEngine.updateListener(
          this.playerPos,
          this.yaw,
          lab.audioVolume,
          trafficAudioMuted
        );
        const streetProximity = THREE.MathUtils.clamp(
          1 - Math.abs(this.playerPos.x - (-38.5 + DIPATI_UKUR_SHIFT_X)) / 48,
          0.22,
          1.0
        );
        const effectiveOutdoorAudio = lab.glassDoorOpen
          ? Math.max(outdoorBlend, 0.24)
          : outdoorBlend;
        this.trafficAudio.update({
          nearestCar: trafficRes?.nearestCar ?? null,
          nearestMotor: trafficRes?.nearestMotor ?? null,
          nearestEmergency: trafficRes?.nearestEmergency ?? null,
          volume: lab.audioVolume,
          muted: trafficAudioMuted,
          outdoorBlend: effectiveOutdoorAudio,
          streetProximity,
          trafficDensity: trafficRes?.trafficDensity?.level,
          dtSec,
        });
        if (trafficRes?.passBy) {
          this.trafficAudio.playPassByWhoosh(
            trafficRes.passBy.dist,
            trafficRes.passBy.speedNorm,
            trafficRes.passBy.isMotorcycle,
            lab.audioVolume,
            trafficAudioMuted,
            Boolean(trafficRes.passBy.hasKnalpotBrong),
            Boolean(trafficRes.passBy.isReckless)
          );
        }
        if (trafficRes?.brakeScreeches && trafficRes.brakeScreeches.length > 0) {
          for (const screech of trafficRes.brakeScreeches) {
            const d = Math.hypot(this.playerPos.x - screech.x, this.playerPos.z - screech.z);
            this.trafficAudio.playBrakeScreech(
              d,
              screech.intensity,
              screech.isMotorcycle,
              lab.audioVolume,
              trafficAudioMuted
            );
          }
        }
        if (trafficRes && trafficRes.horns.length > 0) {
          for (const horn of trafficRes.horns) {
            const d = Math.hypot(this.playerPos.x - horn.x, this.playerPos.z - horn.z);
            this.trafficAudio.playHorn(
              d,
              horn.isMotorcycle,
              horn.urgent,
              lab.audioVolume,
              trafficAudioMuted
            );
          }
        }
        if (
          trafficRes?.hit && !this.rideDriver &&
          !lab.playerWasted &&
          this.ragdollTimerSec <= 0 &&
          this.ragdollRecoveryGraceSec <= 0
        ) {
          const hitDamage = computeVehicleHitDamage(trafficRes.hit);
          const cause =
            trafficRes.hit.emergencyRole === 'AMBULANCE'
              ? 'Tertabrak Mobil Ambulans di Jl. Dipati Ukur'
              : trafficRes.hit.emergencyRole === 'POLICE'
                ? 'Tertabrak Mobil Polisi di Jl. Dipati Ukur'
                : trafficRes.hit.isCar
                  ? 'Tertabrak Mobil di Jl. Dipati Ukur'
                  : 'Tertabrak Motor di Jl. Dipati Ukur';
          if (this.activeBike) {
            const bikeXNow = this.activeBike.visual.root.position.x;
            const bikeZNow = this.activeBike.visual.root.position.z;
            if (!trafficRes.hit.isCar && trafficRes.hit.hitAgent) {
              this.triggerTrafficMotorKnockdown(
                trafficRes.hit.hitAgent,
                bikeXNow,
                bikeZNow,
                Math.max(trafficRes.hit.speed, Math.abs(this.activeBike.physics.speed) + 3.0),
                -trafficRes.hit.impactVelX,
                -trafficRes.hit.impactVelZ,
                false
              );
            } else if (trafficRes.hit.isCar && trafficRes.hit.crashCarId) {
              const bikeCarDent = damageWorldCarAtPoint(
                trafficRes.hit.crashCarId,
                bikeXNow,
                bikeZNow,
                Math.max(trafficRes.hit.speed, Math.abs(this.activeBike.physics.speed) * 0.75 + 4.2),
                nowMs
              );
              if (bikeCarDent?.applied && !lab.audioMuted) {
                soundEngine.playCarCrashCrunch(bikeCarDent.dentStrength * 0.85);
              }
            }
            this.crashOffMotorcycle({
              throwVelX: trafficRes.hit.impactVelX,
              throwVelZ: trafficRes.hit.impactVelZ,
              impactSpeed: trafficRes.hit.speed,
              damage: Math.round(hitDamage * 0.85),
              cause,
              isCarImpact: trafficRes.hit.isCar,
              vehicleX: trafficRes.hit.vehicleX,
              vehicleZ: trafficRes.hit.vehicleZ,
            });
          } else if (this.activeCar) {
            if (!trafficRes.hit.isCar && trafficRes.hit.hitAgent) {
              const carXNow = this.activeCar.visual.root.position.x;
              const carZNow = this.activeCar.visual.root.position.z;
              this.triggerTrafficMotorKnockdown(
                trafficRes.hit.hitAgent,
                carXNow,
                carZNow,
                Math.max(trafficRes.hit.speed, Math.abs(this.activeCar.physics.speed) + 3.5),
                -trafficRes.hit.impactVelX,
                -trafficRes.hit.impactVelZ,
                false
              );
            }
            const car = this.activeCar;
            const carX = car.visual.root.position.x;
            const carZ = car.visual.root.position.z;
            const contactBox = car.visual.getCollisionBox(carX,carZ,car.physics.yaw);
            const impactSpd = Math.max(
              trafficRes.hit.speed,
              Math.abs(car.physics.speed) * 0.75 + 4.2
            );
            // Always dent the colliding traffic car (per-car 240ms cooldown handles dedup cleanly)
            let trafficCarDented = false;
            if (trafficRes.hit.crashCarId) {
              const contactOnPlayer = computeClosestPointOnCarObb(
                contactBox.x,
                contactBox.z,
                car.physics.yaw,
                contactBox.halfLength,
                contactBox.halfWidth,
                trafficRes.hit.vehicleX,
                trafficRes.hit.vehicleZ
              );
              const tDent = damageWorldCarAtPoint(
                trafficRes.hit.crashCarId,
                contactOnPlayer.x,
                contactOnPlayer.z,
                impactSpd,
                nowMs
              );
              trafficCarDented = Boolean(tDent?.applied);
            }
            if (
              shouldAllowCarCrashCooldown(nowMs, this.lastCarCrashMs, this.lastCarCrashSpeed, impactSpd)
            ) {
              const hitInfo = classifyWorldImpactZone(
                contactBox.x,
                contactBox.z,
                car.physics.yaw,
                trafficRes.hit.vehicleX,
                trafficRes.hit.vehicleZ,
                contactBox.halfLength,
                contactBox.halfWidth
              );
              const crashEval = car.visual.applyCrashImpact(
                hitInfo.zone,
                hitInfo.localOffsetX,
                impactSpd
              );
              if (crashEval.applied) {
                this.lastCarCrashMs = nowMs;
                this.lastCarCrashSpeed = impactSpd;
                this.broadcastActiveCarWorldEvent('IMPACT');
                soundEngine.playCarCrashCrunch(crashEval.dentStrength);
                this.gameFeel.trigger(
                  crashEval.dentStrength >= 0.5 ? 'large' : 'medium',
                  0.75 + crashEval.dentStrength * 0.5
                );

                // Subtle lateral shove without throwing player out through car roof
                const shoveMag = Math.hypot(trafficRes.hit.impactVelX, trafficRes.hit.impactVelZ);
                if (shoveMag > 0.1) {
                  const shoveX = (trafficRes.hit.impactVelX / shoveMag) * 0.35;
                  const shoveZ = (trafficRes.hit.impactVelZ / shoveMag) * 0.35;
                  const skipIds = vehicleCollisionSkipIds();
                  const shoved = resolveCarMovement3Circle(
                    carX,
                    carZ,
                    carX + shoveX,
                    carZ + shoveZ,
                    car.physics.yaw,
                    car.variant,
                    car.groundY,
                    lab.glassDoorOpen,
                    lab.courtyardWcDoorsOpen,
                    skipIds, car.targetLength, car.visual.getDamageState(),
                    car.visual.getCollisionBox(0,0,car.physics.yaw)
                  );
                  if (!shoved.hitIndoorWall) {
                    car.visual.root.position.x = shoved.x;
                    car.visual.root.position.z = shoved.z;
                  }
                }
                car.physics.speed *= 0.45;
                if (trafficRes.hit.speed >= 12.0) {
                  const cabinJolt = Math.round(THREE.MathUtils.clamp(hitDamage * 0.05, 1, 3));
                  lab.applyPlayerDamage(cabinJolt, cause);
                  if (useLabStore.getState().playerWasted) {
                    soundEngine.playWastedSound();
                  }
                }
              }
            } else if (trafficCarDented && !lab.audioMuted) {
              soundEngine.playCarCrashCrunch(0.55);
            }
          } else {
            if (!trafficRes.hit.isCar && trafficRes.hit.hitAgent && trafficRes.hit.speed >= 6.8) {
              this.triggerTrafficMotorKnockdown(
                trafficRes.hit.hitAgent,
                this.playerPos.x,
                this.playerPos.z,
                trafficRes.hit.speed,
                trafficRes.hit.impactVelX * 0.5,
                trafficRes.hit.impactVelZ * 0.5,
                false
              );
            }
            this.trafficAudio.playImpactCrash(lab.audioVolume, trafficAudioMuted);
            lab.applyPlayerDamage(hitDamage, cause);
            if (useLabStore.getState().playerWasted) {
              soundEngine.playWastedSound();
            }
            this.triggerVehicleRagdoll(trafficRes.hit);
          }
        }
        this.hitsRadioAudio.update({
          stationIndex: lab.hitsRadioStation,
          proximity: computeHitsRadioProximity(
            this.playerPos.x,
            this.playerPos.z,
            true,
            lab.playerInLabRoom
          ),
          volume: lab.audioVolume,
          muted:
            lab.audioMuted ||
            lab.interactionMode === 'START' ||
            lab.interactionMode === 'PAUSED',
        });
        if (!lab.betuahInClub) {
          if (this.sceneEnvs) {
            // Crossfade between studio lab reflections and unified Bandung outdoor daylight HDR reflections
            const targetEnvMap =
              outdoorBlend >= 0.35 ? this.sceneEnvs.outdoorEnvMap : this.sceneEnvs.indoorEnvMap;
            if (this.scene.environment !== targetEnvMap) {
              this.scene.environment = targetEnvMap;
            }
            const indoorEnvInt = lab.mainPowerOn && lab.ceilingLightsOn ? 0.54 : 0.22;
            this.scene.environmentIntensity = THREE.MathUtils.lerp(indoorEnvInt, 0.36, outdoorBlend);
            this.postProcess?.setMode(
              outdoorBlend >= 0.35
                ? lab.activeLocation === 'BETUAH'
                  ? 'BETUAH'
                  : 'COURTYARD'
                : 'LAB'
            );
            if (this.webglRenderer) {
              this.webglRenderer.toneMappingExposure = THREE.MathUtils.lerp(1.02, 0.93, outdoorBlend);
            }
          }
          if (this.scene.fog instanceof THREE.Fog) {
            this.scene.fog.color.setRGB(
              THREE.MathUtils.lerp(0xb8 / 255, 0.29, outdoorBlend),
              THREE.MathUtils.lerp(0xca / 255, 0.205, outdoorBlend),
              THREE.MathUtils.lerp(0xdc / 255, 0.164, outdoorBlend)
            );
          }
        }
        if (profActive) {
          phaseCourtyardMs = performance.now() - tCourtStart;
        }
        if (showLabInterior) {
          const tLab2 = profActive ? performance.now() : 0;
          this.syncWorkstations(nowMs);
          this.syncProjectorOverlay(nowMs);
          this.roomHandle?.whiteboard.flushTexture();
          if (profActive) phaseLabMs += performance.now() - tLab2;
        }

        // Smart shadow-map scheduling: only trigger a short burst on actual hinged door swings,
        // while outdoor/light/camera state flips trigger a single shadowDirty update (zero 6-frame shadow storm!).
        if (this.webglRenderer && lab.graphicsQuality !== 'LOW') {
          const wc = lab.courtyardWcDoorsOpen;
          const doorShadowMask =
            (lab.glassDoorOpen ? 1 : 0) |
            (lab.cabinetDoorOpen ? 2 : 0) |
            (lab.serverRackDoorOpen ? 4 : 0) |
            (wc[0] ? 8 : 0) |
            (wc[1] ? 16 : 0) |
            (wc[2] ? 32 : 0) |
            (wc[3] ? 64 : 0);
          if (doorShadowMask !== this.lastDoorShadowMask) {
            this.lastDoorShadowMask = doorShadowMask;
            this.shadowDirty = true;
            this.shadowBurstUntilMs = nowMs + 650;
          }
          const qualBits =
            lab.graphicsQuality === 'ULTRA' ? 3 : lab.graphicsQuality === 'HIGH' ? 2 : 1;
          const shadowStateMask =
            (lab.mainPowerOn ? 1 : 0) |
            (lab.ceilingLightsOn ? 2 : 0) |
            (qualBits << 2) |
            (lab.cameraMode === 'TPP' ? 16 : 0) |
            (outdoorBlend >= 0.05 ? 32 : 0);
          if (shadowStateMask !== this.lastShadowStateMask) {
            this.lastShadowStateMask = shadowStateMask;
            this.shadowDirty = true;
          }
          // Catch async GLB trees/motorcycles finishing load in courtyard
          const elapsedStartup = nowMs - this.startupAtMs;
          if (
            (this.startupShadowRefreshCount === 0 && elapsedStartup > 1600) ||
            (this.startupShadowRefreshCount === 1 && elapsedStartup > 3600)
          ) {
            this.startupShadowRefreshCount += 1;
            this.shadowDirty = true;
          }
          const playerMoved =
            Math.abs(this.playerPos.x - this.lastShadowPlayerX) > 0.015 ||
            Math.abs(this.playerPos.y - this.lastShadowPlayerY) > 0.015 ||
            Math.abs(this.playerPos.z - this.lastShadowPlayerZ) > 0.015;
          const hasRemoteAvatars = useMultiplayerStore.getState().players.length > 1;
          const sunSnapX = Math.round(this.playerPos.x / 16) * 16;
          const sunSnapZ = Math.round(this.playerPos.z / 16) * 16;
          const sunSnapCrossed =
            outdoorBlend >= 0.05 && (sunSnapX !== this.lastSunSnapX || sunSnapZ !== this.lastSunSnapZ);
          if (sunSnapCrossed) {
            this.lastSunSnapX = sunSnapX;
            this.lastSunSnapZ = sunSnapZ;
            this.shadowDirty = true;
          }

          // Anti-stutter shadow scheduling:
          // - Outdoors: avatar has a 60fps contact shadow disc, so ONLY rebuild the 2048px sun shadow map
          //   on 16m sun-grid snap, state/door/cull transitions, or throttled door-swing bursts (160ms) — ZERO 15Hz walking stutter!
          // - Indoors (small Lab room): throttle dynamic avatar shadow rebuilds to ~7Hz (140ms).
          const isOutdoor = outdoorBlend >= 0.05;
          const doorBurstActive = nowMs < this.shadowBurstUntilMs;
          const indoorDynamicShadow =
            !isOutdoor &&
            ((this.lastTppShowLocalAvatar && (playerMoved || this.isAirborne || lab.activeEmote !== null)) ||
              hasRemoteAvatars);
          const shouldRebuildShadow =
            this.shadowDirty ||
            (doorBurstActive && nowMs - this.lastShadowUpdateMs >= 250) ||
            (indoorDynamicShadow && nowMs - this.lastShadowUpdateMs >= 160);

          if (shouldRebuildShadow) {
            this.webglRenderer.shadowMap.needsUpdate = true;
            if (profActive) this.perfShadowCountWindow += 1;
            this.shadowDirty = false;
            this.lastShadowUpdateMs = nowMs;
            this.lastShadowPlayerX = this.playerPos.x;
            this.lastShadowPlayerY = this.playerPos.y;
            this.lastShadowPlayerZ = this.playerPos.z;
          }
        }
      }
      // Embedded 3D Warmindo Betuah at z = -239.6 (pre-built on loading screen; 2D radial distance-culled via renderDistance with +16m hysteresis)
      const betuahDist = Math.hypot(
        this.playerPos.x - BETUAH_WORLD_ANCHOR.x,
        this.playerPos.z - BETUAH_WORLD_ANCHOR.z
      );
      const betuahShowDist =
        lab.graphicsQuality === 'LOW'
          ? Math.min(Math.max(48, lab.renderDistance * 0.58), 64)
          : lab.graphicsQuality === 'MEDIUM'
            ? Math.min(Math.max(68, lab.renderDistance * 0.82), 90)
            : Math.max(85, lab.renderDistance + 14);
      const betuahHideDist = betuahShowDist + (lab.graphicsQuality === 'LOW' ? 12 : 16);
      if ((lab.activeLocation === 'BETUAH' || betuahDist < betuahShowDist) && !this.betuahHandle) {
        this.ensureBetuahBuilt();
      }
      if (this.betuahHandle) {
        const betuahVis = this.betuahHandle.isGeometryVisible();
        if (!betuahVis && (lab.activeLocation === 'BETUAH' || betuahDist < betuahShowDist)) {
          this.betuahHandle.setGeometryVisible(true);
          this.pushPerfLog('INFO', 'CULL', 'Warmindo Betuah 3D VISIBLE (mendekati Warmindo Betuah)');
        } else if (betuahVis && lab.activeLocation !== 'BETUAH' && betuahDist > betuahHideDist) {
          this.betuahHandle.setGeometryVisible(false);
          this.pushPerfLog('INFO', 'CULL', 'Warmindo Betuah 3D CULLED (jauh dari Betuah)');
        }
      }
      const tBetuahStart = profActive ? performance.now() : 0;
      if (
        this.betuahHandle &&
        (this.betuahHandle.isGeometryVisible() || lab.betuahTvPoweredOn || this.lastClubProximity > 0)
      ) {
        const localPlayer = worldToBetuah(this.playerPos.x, this.playerPos.y, this.playerPos.z);
        const nearBetuahZone = lab.activeLocation === 'BETUAH' || betuahDist < 42;
        const clubAudioState = nearBetuahZone
          ? getBetuahClubAudioLevel(localPlayer.x, localPlayer.y, localPlayer.z)
          : { active: false, proximity: 0 };
        this.lastClubProximity = clubAudioState.proximity;

        if (nearBetuahZone && lab.betuahInClub !== this.clubAmbienceActive) {
          this.clubAmbienceActive = lab.betuahInClub;
          if (lab.betuahInClub) {
            this.scene.background = new THREE.Color(0x07080d);
            this.applyRenderDistance(lab.renderDistance, true);
            this.webglRenderer?.setClearColor(0x07080d, 1);
            if (this.sceneEnvs) {
              this.scene.environment = this.sceneEnvs.indoorEnvMap;
              this.scene.environmentIntensity = 0.22;
            }
            this.postProcess?.setMode('CLUB');
          } else {
            this.scene.background = new THREE.Color(0x8cc8f8);
            this.applyRenderDistance(lab.renderDistance, false);
            if (this.scene.fog instanceof THREE.Fog) {
              this.scene.fog.color.setHex(0xb8cadc);
            }
            this.webglRenderer?.setClearColor(0x8cc8f8, 1);
            if (this.sceneEnvs) {
              this.scene.environment = this.sceneEnvs.outdoorEnvMap;
              this.scene.environmentIntensity = 0.38;
            }
            if (this.webglRenderer) {
              this.webglRenderer.toneMappingExposure = 0.98;
            }
            this.postProcess?.setMode('BETUAH');
          }
        }

        this.betuahHandle?.update(
          {
            wcDoorOpen: lab.betuahWcDoorOpen,
            clubDoorOpen: lab.betuahClubDoorOpen,
            clubProximity: clubAudioState.proximity,
            inClub: lab.betuahInClub,
            syncedNowMs: multiplayerService.getSyncedNowMs(),
            clubTrackSrc: lab.betuahClubTrackSrc,
            clubTrackTitle: lab.betuahClubTrackTitle,
            clubMusicPlaying: lab.betuahClubMusicPlaying,
            clubTrackStartedAt: lab.betuahClubTrackStartedAt,
            fansOn: lab.betuahFansOn,
            tvPoweredOn: lab.betuahTvPoweredOn,
            tvChannelIndex: lab.betuahTvChannelIndex,
            tvMuted: lab.betuahTvMuted,
            tvVolume: lab.betuahTvVolume,
            tvExternalOverlayActive: lab.betuahTvMode !== 'CHANNEL',
            audioVolume: lab.audioVolume,
            audioMuted: lab.audioMuted,
            inBetuah: nearBetuahZone,
            distanceToVenue: betuahDist,
            floor: lab.betuahFloor,
          },
          dtSec
        );
        if (nearBetuahZone) {
          this.syncBetuahTvOverlay();
        }
      }
      if (profActive) {
        phaseBetuahMs = performance.now() - tBetuahStart;
      }
      const bypassPostForCutout = Boolean(
        this.projectorCutoutMesh?.visible ||
          this.betuahTvCutoutMesh?.visible ||
          this.isFlatFocusActive
      );
      this.perfLastBypassPost = bypassPostForCutout || !(this.postProcess?.isActive() ?? false);
      if (profActive && this.webglRenderer) {
        this.webglRenderer.info.reset();
      }
      const tRenderStart = profActive ? performance.now() : 0;
      if (!this.webglContextLost) {
        try {
          if (this.courtyardHandle && !this.webglRenderer?.shadowMap.needsUpdate) {
            this.poolBalls.hideStreet(this.camera, this.playerPos, lift, this.courtyardHandle.outsideForklik);
          }
          if (this.postProcess) {
            this.postProcess.render(bypassPostForCutout);
          } else {
            this.webglRenderer?.render(this.scene, this.camera);
          }
        } finally {
          this.poolBalls.restoreStreet();
        }
      }
      if (profActive) {
        phaseRenderMs = performance.now() - tRenderStart;
      }
      const tCssStart = profActive ? performance.now() : 0;
      if (
        this.projectorCssRenderer &&
        (this.projectorCssObject?.visible || this.betuahTvCssObject?.visible) &&
        !this.isFlatFocusActive
      ) {
        const p = this.camera.position;
        const q = this.camera.quaternion;
        const desiredFar = this.camera.far * PROJECTOR_CSS_PPM;
        const camKey = `${p.x.toFixed(4)}|${p.y.toFixed(4)}|${p.z.toFixed(4)}|${q.x.toFixed(4)}|${q.y.toFixed(4)}|${q.z.toFixed(4)}|${q.w.toFixed(4)}|${this.camera.fov.toFixed(2)}|${this.camera.aspect.toFixed(3)}|${desiredFar.toFixed(0)}`;
        if (camKey !== this.lastProjCamKey) {
          this.lastProjCamKey = camKey;
          this.projectorCssCamera.position.copy(p).multiplyScalar(PROJECTOR_CSS_PPM);
          this.projectorCssCamera.quaternion.copy(q);
          if (
            this.projectorCssCamera.fov !== this.camera.fov ||
            this.projectorCssCamera.aspect !== this.camera.aspect ||
            this.projectorCssCamera.far !== desiredFar
          ) {
            this.projectorCssCamera.fov = this.camera.fov;
            this.projectorCssCamera.aspect = this.camera.aspect;
            this.projectorCssCamera.far = desiredFar;
            this.projectorCssCamera.updateProjectionMatrix();
          }
          this.projectorCssCamera.updateMatrixWorld();
          this.projectorCssRenderer.render(this.projectorCssScene, this.projectorCssCamera);
        }
      }
      if (this.cssRenderer && this.cssObject?.visible && !this.isFlatFocusActive) {
        this.cssRenderer.render(this.monitorCssScene, this.camera);
      }

      if (profActive) {
        phaseCss3dMs = performance.now() - tCssStart;
        const cpuMs = performance.now() - frameStartCpuMs;
        this.perfLastFrameMs = rawDeltaMs;
        this.perfLastPhases = {
          moveMs: phaseMoveMs,
          labMs: phaseLabMs,
          courtyardMs: phaseCourtyardMs,
          betuahMs: phaseBetuahMs,
          renderMs: phaseRenderMs,
          css3dMs: phaseCss3dMs,
          totalCpuMs: cpuMs,
        };
        this.perfFrameRing[this.perfRingIdx] = rawDeltaMs;
        this.perfCpuRing[this.perfRingIdx] = cpuMs;
        this.perfRingIdx = (this.perfRingIdx + 1) % this.perfFrameRing.length;
        if (this.perfRingCount < this.perfFrameRing.length) this.perfRingCount += 1;

        if (nowMs - this.lastPerfShadowRateMs >= 1000) {
          this.perfShadowUpdatesPerSec = this.perfShadowCountWindow;
          this.perfShadowCountWindow = 0;
          this.lastPerfShadowRateMs = nowMs;
        }

        const info = this.webglRenderer?.info;
        const calls = info?.render.calls ?? 0;
        const tris = info?.render.triangles ?? 0;

        if (rawDeltaMs >= 50 && nowMs - this.lastPerfSpikeLogMs >= 800) {
          this.lastPerfSpikeLogMs = nowMs;
          const phasePairs: Array<[string, number]> = [
            ['move', phaseMoveMs],
            ['lab', phaseLabMs],
            ['courtyard', phaseCourtyardMs],
            ['betuah', phaseBetuahMs],
            ['render', phaseRenderMs],
            ['css3d', phaseCss3dMs],
          ];
          phasePairs.sort((a, b) => b[1] - a[1]);
          const topPhase = phasePairs[0];
          this.pushPerfLog(
            'SPIKE',
            'FRAME',
            `Hitch ${rawDeltaMs.toFixed(0)}ms @ (${this.playerPos.x.toFixed(0)}, ${this.playerPos.z.toFixed(0)}) | CPU ${cpuMs.toFixed(1)}ms (top: ${topPhase[0]} ${topPhase[1].toFixed(1)}ms) | calls=${calls} tris=${(tris / 1000).toFixed(0)}K`
          );
        }

        if (this.perfProfilerEnabled && nowMs - this.lastPerfHeavyScanMs >= 1500) {
          this.forcePerfSceneScan();
        }

        if (
          this.perfProfilerEnabled &&
          nowMs - this.lastPerfAdvisoryMs >= 5000 &&
          this.perfRingCount >= 15
        ) {
          let sumFt = 0;
          for (let i = 0; i < this.perfRingCount; i += 1) sumFt += this.perfFrameRing[i];
          const avgFt = sumFt / this.perfRingCount;
          if (avgFt > 40 || calls >= 350 || tris >= 450_000) {
            this.lastPerfAdvisoryMs = nowMs;
            const topHeavy = this.perfHeavyGroups[0];
            const heavyHint = topHeavy
              ? ` | Terberat: ${topHeavy.name} (${(topHeavy.triangles / 1000).toFixed(1)}K tris, ${topHeavy.meshes} mesh)`
              : '';
            this.pushPerfLog(
              'WARN',
              'BOTTLENECK',
              `FPS ${(1000 / Math.max(0.1, avgFt)).toFixed(1)} | calls=${calls} tris=${(tris / 1000).toFixed(0)}K${heavyHint}`
            );
          }
        }

        if (this.perfHudEl && nowMs - this.lastPerfHudUpdateMs >= 250 && this.perfRingCount > 5) {
          this.lastPerfHudUpdateMs = nowMs;
          const n = this.perfRingCount;
          const sorted: number[] = [];
          let sumFt = 0;
          let sumCpu = 0;
          for (let i = 0; i < n; i += 1) {
            const ft = this.perfFrameRing[i];
            sorted.push(ft);
            sumFt += ft;
            sumCpu += this.perfCpuRing[i];
          }
          sorted.sort((a, b) => a - b);
          const avgFt = sumFt / n;
          const avgCpu = sumCpu / n;
          const p95Ft = sorted[Math.min(n - 1, Math.floor(n * 0.95))];
          const p99Ft = sorted[Math.min(n - 1, Math.floor(n * 0.99))];
          const avgFps = 1000 / Math.max(0.1, avgFt);
          const low1PctFps = 1000 / Math.max(0.1, p99Ft);
          const memInfo = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
          const heapMb = memInfo ? `${(memInfo.usedJSHeapSize / 1048576).toFixed(1)}MB` : 'N/A';
          this.perfHudEl.textContent =
            `INIT: ${this.initSceneMs.toFixed(0)}ms | HEAP: ${heapMb}\n` +
            `FPS: ${avgFps.toFixed(1)} (1% low: ${low1PctFps.toFixed(1)})\n` +
            `FT: ${avgFt.toFixed(2)}ms (p95: ${p95Ft.toFixed(2)}ms) | CPU: ${avgCpu.toFixed(2)}ms\n` +
            `CALLS: ${calls} | TRIS: ${tris}\n` +
            `GEO: ${info?.memory.geometries ?? 0} | TEX: ${info?.memory.textures ?? 0}`;
        }
      }
      } catch (err) {
        console.error('[LabSceneEngine] Frame error:', err);
      } finally {
        if (!this.disposed) {
          this.rafId = window.requestAnimationFrame(frame);
        }
      }
    };

    this.rafId = window.requestAnimationFrame(frame);
  }

  getPlayerMapTelemetry(): { x: number; y: number; z: number; yaw: number } {
    return {
      x: this.playerPos.x,
      y: this.playerPos.y,
      z: this.playerPos.z,
      yaw: this.yaw,
    };
  }

  private getRagdollStandUpBlend(): number {
    if (useLabStore.getState().playerWasted) return 0;
    if (this.ragdollTimerSec <= 0) return 1;
    const elapsed = this.ragdollTotalSec - this.ragdollTimerSec;
    const standUpStart = Math.max(
      0.6,
      this.ragdollTotalSec - LabSceneEngine.RAGDOLL_STANDUP_DURATION_SEC
    );
    return THREE.MathUtils.clamp(
      (elapsed - standUpStart) / LabSceneEngine.RAGDOLL_STANDUP_DURATION_SEC,
      0,
      1
    );
  }

  public triggerMeleePunch(): boolean {
    if (this.seatRequest) return false;
    const lab = useLabStore.getState();
    if (
      lab.interactionMode !== 'ROAMING' ||
      lab.playerWasted ||
      this.activeBike !== null ||
      this.ragdollTimerSec > 0 ||
      lab.locatorOpen ||
      lab.hardwareModalOpen ||
      lab.projectorModalOpen ||
      lab.acModalOpen ||
      lab.serverCiscoModalOpen ||
      lab.utpOpen ||
      lab.betuahDjModalOpen ||
      lab.betuahCashierModalOpen ||
      lab.betuahFridgeModalOpen ||
      lab.betuahOrderSlipModalOpen ||
      lab.betuahTvModalOpen ||
      lab.chatOpen ||
      lab.lecturerModal !== null ||
      lab.heldUsbPcId !== null ||
      lab.heldCabinetItem !== null ||
      lab.heldAcRemote ||
      lab.heldBetuahFood !== null ||
      lab.heldBetuahOrderSlip !== null
    ) {
      return false;
    }

    const nowMs = performance.now();
    if (nowMs - this.lastLocalPunchMs < MELEE_SWING_COOLDOWN_MS) {
      return false;
    }

    this.localPunchCombo = computeNextPunchCombo(
      this.lastLocalPunchMs,
      this.localPunchCombo,
      nowMs
    );
    this.lastLocalPunchMs = nowMs;
    this.localPunchTimerSec = MELEE_SWING_DURATION_SEC;
    if (lab.activeEmote !== null) {
      lab.setActiveEmote(null);
    }
    this.localAvatarYaw = this.yaw;

    soundEngine.playPunchWhoosh(this.localPunchCombo, 0);

    const candidates = this.remoteAvatars?.getRemoteCombatTargets() ?? [];
    const hit = findMeleePunchTarget(this.playerPos, this.yaw, candidates);
    const attackerPos = {
      x: this.playerPos.x,
      y: this.playerPos.y + this.jumpOffsetY,
      z: this.playerPos.z,
    };

    if (hit) {
      const dmg = getPunchDamage(this.localPunchCombo);
      soundEngine.playPunchImpact(this.localPunchCombo === 2, 0);
      this.gameFeel.trigger('small', this.localPunchCombo === 2 ? 1.2 : 0.8);
      this.remoteAvatars?.triggerRemoteHitRecoil(
        hit.target.playerId,
        this.localPunchCombo === 2
      );
      lab.recordMeleeHitFeedback(hit.target.username, dmg, this.localPunchCombo);
      multiplayerService.broadcastPlayerPunch({
        combo: this.localPunchCombo,
        attacker_pos: attackerPos,
        attacker_yaw: this.yaw,
        target_id: hit.target.playerId,
        damage: dmg,
        dir_x: hit.dirX,
        dir_z: hit.dirZ,
      });
    } else {
      const npcHit =
        this.courtyardHandle && typeof this.courtyardHandle.getInteractiveNpcs === 'function'
          ? findMeleeNpcTarget(
              this.playerPos,
              this.yaw,
              this.courtyardHandle.getInteractiveNpcs()
            )
          : null;
      if (npcHit && this.courtyardHandle) {
        const dmg = getPunchDamage(this.localPunchCombo);
        const effect = this.courtyardHandle.punchNpc?.(
          npcHit.npc.id,
          dmg,
          npcHit.dirX,
          npcHit.dirZ,
          this.localPunchCombo === 2
        );
        if (effect) {
          soundEngine.playPunchImpact(this.localPunchCombo === 2, 0);
          this.gameFeel.trigger('small', this.localPunchCombo === 2 ? 1.2 : 0.8);
          lab.recordMeleeHitFeedback(effect.displayName, dmg, this.localPunchCombo);
          this.playSpatialNpcVoice(effect, 'direct');
          if (effect.counterDamage > 0 && !lab.playerWasted) {
            this.localHitRecoilSec = 0.28;
            this.meleeKnockVelX = -npcHit.dirX * 3.8;
            this.meleeKnockVelZ = -npcHit.dirZ * 3.8;
            lab.applyPlayerDamage(effect.counterDamage, effect.counterCause);
            if (useLabStore.getState().playerWasted) {
              soundEngine.playWastedSound();
            }
          }
        }
      } else {
        // Allow punching ANY parked, re-parked, or nearby traffic car to dent it & pop its hood!
        const lookX = -Math.sin(this.yaw);
        const lookZ = -Math.cos(this.yaw);
        let punchedCar = false;
        const knockedMotor = this.courtyardHandle?.knockDownTrafficMotorNearPoint?.(
          this.playerPos.x,
          this.playerPos.z,
          lookX,
          lookZ,
          5.0,
          2.65
        );
        if (knockedMotor) {
          soundEngine.playPunchImpact(this.localPunchCombo === 2, 0);
          soundEngine.playCarCrashCrunch(0.36);
          this.playSpatialNpcVoice(
            {
              npcId: knockedMotor.agentId,
              voiceClipId: 'bike_hit_m',
              voicePitch: 'male',
              text: 'WOY LIAT JALAN!! Aduh sakit banget!!',
              x: knockedMotor.x,
              y: knockedMotor.y,
              z: knockedMotor.z,
            },
            'direct'
          );
          punchedCar = true;
        }
        if (!punchedCar && this.reParkedCars.length > 0) {
          let bestCar: (typeof this.reParkedCars)[number] | null = null;
          let bestDist = 2.65;
          for (let i = 0; i < this.reParkedCars.length; i += 1) {
            const pc = this.reParkedCars[i];
            const dx = pc.x - this.playerPos.x;
            const dz = pc.z - this.playerPos.z;
            const dist = Math.hypot(dx, dz);
            if (dist < bestDist && dist > 0.2) {
              const dot = (dx * lookX + dz * lookZ) / dist;
              if (dot > 0.25) {
                bestDist = dist;
                bestCar = pc;
              }
            }
          }
          if (bestCar) {
            const hitInfo = classifyWorldImpactZone(
              bestCar.x,
              bestCar.z,
              bestCar.yaw,
              this.playerPos.x,
              this.playerPos.z
            );
            const dent = bestCar.visual.applyCrashImpact(hitInfo.zone, hitInfo.localOffsetX, 5.2);
            if (dent.applied) {
              soundEngine.playCarCrashCrunch(0.42);
              punchedCar = true;
            }
          }
        }
        if (!punchedCar) {
          const probeX = this.playerPos.x + lookX * 1.45;
          const probeZ = this.playerPos.z + lookZ * 1.45;
          const worldCar = findNearestWorldCrashableCar(probeX, probeZ, 2.65, true);
          if (worldCar) {
            const dent = damageWorldCarAtPoint(
              worldCar.id,
              this.playerPos.x,
              this.playerPos.z,
              5.2
            );
            if (dent?.applied) {
              soundEngine.playCarCrashCrunch(0.42);
            }
          }
        }
      }
      multiplayerService.broadcastPlayerPunch({
        combo: this.localPunchCombo,
        attacker_pos: attackerPos,
        attacker_yaw: this.yaw,
        target_id: null,
        damage: 0,
        dir_x: -Math.sin(this.yaw),
        dir_z: -Math.cos(this.yaw),
      });
    }

    return true;
  }

  public handleRemotePunch(payload: PlayerPunchBroadcastPayload): void {
    this.remoteAvatars?.triggerRemotePunch(payload.attacker_id, payload.combo);

    const attackerDist = Math.hypot(
      payload.attacker_pos.x - this.playerPos.x,
      payload.attacker_pos.z - this.playerPos.z
    );
    if (attackerDist < 18) {
      soundEngine.playPunchWhoosh(payload.combo, attackerDist);
    }

    const myId = useMultiplayerStore.getState().playerId;
    if (payload.target_id !== myId) {
      if (payload.target_id) {
        this.remoteAvatars?.triggerRemoteHitRecoil(
          payload.target_id,
          payload.combo === 2
        );
        if (attackerDist < 20) {
          soundEngine.playPunchImpact(payload.combo === 2, attackerDist);
        }
      }
      return;
    }

    const lab = useLabStore.getState();
    const nowMs = performance.now();
    const lastFromAttacker = this.lastPunchReceivedByAttacker.get(payload.attacker_id) ?? 0;
    const validation = validateIncomingPunch(
      payload,
      this.playerPos,
      myId,
      lab.playerWasted,
      lastFromAttacker,
      nowMs
    );
    if (!validation.accepted) return;

    this.lastPunchReceivedByAttacker.set(payload.attacker_id, nowMs);
    soundEngine.playPunchImpact(validation.isHeavy, 0);
    this.localHitRecoilSec = validation.isHeavy ? 0.36 : 0.22;

    lab.applyPlayerDamage(validation.damage, `Dipukul ${validation.attackerName}`);
    const postLab = useLabStore.getState();

    if (postLab.playerWasted) {
      if (lab.interactionMode === 'BETUAH_SEAT') {
        lab.leaveBetuahSeat();
      } else if (lab.interactionMode === 'KOST_SLEEP') {
        lab.leaveKostBed();
      }
      if (this.activeBike) {
        this.dismountMotorcycle({ immediate: true });
      }
      soundEngine.playWastedSound();
      if (!this.activeCar) {
        this.triggerVehicleRagdoll({
          impactVelX: validation.dirX * 3.1,
          impactVelZ: validation.dirZ * 3.1,
          speed: 4.5,
          isCar: false,
          vehicleX: payload.attacker_pos.x,
          vehicleZ: payload.attacker_pos.z,
          pushOutX: this.playerPos.x,
          pushOutZ: this.playerPos.z,
        });
      }
    } else if (!this.activeBike && lab.interactionMode === 'ROAMING') {
      const knockStrength = validation.isHeavy ? 5.2 : 2.8;
      this.meleeKnockVelX = validation.dirX * knockStrength;
      this.meleeKnockVelZ = validation.dirZ * knockStrength;
    }

    multiplayerService.forceBroadcastPlayerState({
      position: {
        x: this.playerPos.x,
        y: this.playerPos.y + this.jumpOffsetY,
        z: this.playerPos.z,
      },
      rotation: { yaw: this.yaw, pitch: this.pitch },
      animation_state: 'idle',
      seated_pc_id: null,
      emote: null,
      bike: null,
      hp: postLab.playerHealth,
      wasted: postLab.playerWasted,
      ragdoll: this.ragdollTimerSec > 0,
    });
  }

  private applyWorldBikeRecord(
    record: SharedWorldBikeRecord,
    action: WorldBikeEventAction,
    playSpatialSfx: boolean
  ): void {
    this.fuel.sync(record.id, record.variant, record.fuelMl);
    const dist = Math.hypot(record.x - this.playerPos.x, record.z - this.playerPos.z);

    if (action === 'RESTORE') {
      if (this.activeBike?.id === record.id) return;
      this.removeReParkedBikeById(record.id);
      if (record.sourceParkedId) {
        setParkedMotorcycleTaken(record.sourceParkedId, false);
      }
      return;
    }

    if (record.sourceParkedId) {
      setParkedMotorcycleTaken(record.sourceParkedId, true);
    }

    const myId = useMultiplayerStore.getState().playerId;
    if (record.status === 'RIDDEN') {
      this.removeReParkedBikeById(record.id);
      // Simultaneous mount tie-break: if another peer won this bike, release local mount cleanly
      if (this.activeBike && this.activeBike.id === record.id && record.riderId !== myId) {
        this.dismountMotorcycle({ skipSpawnReparked: true, skipBroadcast: true, immediate: true });
      }
      if (playSpatialSfx && action === 'MOUNT' && dist < 18) {
        soundEngine.playBikeMount(true, dist);
      }
      return;
    }

    // PARKED or FALLEN on the street/courtyard
    if (this.activeBike && this.activeBike.id === record.id) {
      return;
    }

    const groundY = getCourtyardGroundY(record.x, record.z, record.y);
    const existingIdx = this.reParkedBikes.findIndex((b) => b.id === record.id);
    let existing = existingIdx >= 0 ? this.reParkedBikes[existingIdx] : null;
    if (
      existing &&
      (existing.variant !== record.variant || existing.bodyHex !== record.bodyHex)
    ) {
      existing.visual.dispose();
      this.reParkedBikes.splice(existingIdx, 1);
      existing = null;
    }

    const visual =
      existing?.visual ??
      createDrivableMotorcycleVisual(record.variant, record.bodyHex, { active: false });
    if (!existing) {
      this.drivableBikesGroup.add(visual.root);
    }

    visual.setActiveState(false);
    visual.setBraking(false);
    visual.setPitch(0);
    visual.root.rotation.y = record.yaw;

    if (action === 'CRASH' && record.status === 'FALLEN') {
      visual.setLean(0);
      visual.root.position.set(record.x, groundY, record.z);
      const nextEntry = {
        id: record.id,
        sourceParkedId: record.sourceParkedId,
        variant: record.variant,
        bodyHex: record.bodyHex,
        visual,
        x: record.x,
        y: groundY,
        z: record.z,
        yaw: record.yaw,
        tipCurrentRad: 0,
        tipTargetRad: record.leanZ || 1.24,
        slideVelX: record.slideVelX ?? 0,
        slideVelZ: record.slideVelZ ?? 0,
        needsRestSync: false,
      };
      if (existing) {
        Object.assign(existing, nextEntry);
      } else {
        this.reParkedBikes.push(nextEntry);
      }
      if (playSpatialSfx && dist < 36) {
        soundEngine.playBikeCrash(dist);
      }
    } else {
      const targetLean = record.status === 'FALLEN' ? record.leanZ || 1.24 : record.leanZ || 0.085;
      const liftY =
        record.status === 'FALLEN' ? Math.min(0.14, Math.abs(targetLean) * 0.11) : 0;
      visual.setLean(targetLean);
      visual.root.position.set(record.x, groundY + liftY, record.z);
      const nextEntry = {
        id: record.id,
        sourceParkedId: record.sourceParkedId,
        variant: record.variant,
        bodyHex: record.bodyHex,
        visual,
        x: record.x,
        y: groundY,
        z: record.z,
        yaw: record.yaw,
        tipCurrentRad: targetLean,
        tipTargetRad: undefined,
        slideVelX: 0,
        slideVelZ: 0,
        needsRestSync: false,
      };
      if (existing) {
        Object.assign(existing, nextEntry);
      } else {
        this.reParkedBikes.push(nextEntry);
      }
      if (playSpatialSfx && action === 'PARK' && record.status === 'PARKED' && dist < 18) {
        soundEngine.playBikeMount(false, dist);
      }
    }

    if (this.reParkedBikes.length > 24) {
      const oldest = this.reParkedBikes.shift();
      if (oldest) {
        oldest.visual.dispose();
        if (oldest.sourceParkedId) {
          setParkedMotorcycleTaken(oldest.sourceParkedId, false);
        }
      }
    }
  }

  public handleRemoteWorldBikeEvent(payload: WorldBikeEventPayload): void {
    this.applyWorldBikeRecord(payload.bike, payload.action, true);
  }

  public handleRemoteWorldBikeSnapshot(bikes: SharedWorldBikeRecord[]): void {
    for (let i = 0; i < bikes.length; i += 1) {
      const b = bikes[i];
      this.applyWorldBikeRecord(b, b.status === 'RIDDEN' ? 'MOUNT' : 'PARK', false);
    }
  }

  private reconcileSyncedWorldBikes(): void {
    const synced = multiplayerService.getSyncedWorldBikes();
    if (synced.length > 0) {
      this.handleRemoteWorldBikeSnapshot(synced);
    }
  }

  private buildActiveCarRidePayload(): RemoteCarRideState | null {
    const car = this.activeCar;
    if (!car) return null;
    const {x,z,halfWidth,halfLength} = car.visual.getCollisionBox(0,0,car.physics.yaw);
    return {
      collision: {x,z,halfWidth,halfLength},
      variant: car.variant,
      bodyHex: car.bodyHex,
      speed: Number(car.physics.speed.toFixed(2)),
      steer: Number(car.physics.steerSmoothed.toFixed(3)),
      pitchX: Number((car.slopePitchX + car.physics.accelPitchX).toFixed(3)),
      rollZ: Number(car.physics.bodyRollZ.toFixed(3)),
      braking: car.physics.speed < -0.1 || this.keys.has('Space'),
      boosting: this.fuel.tank(car.id, car.variant).ml > 0 &&
        (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint),
      targetLength: car.targetLength,
      heightFactor: car.heightFactor,
      worldCarId: car.id,
      impacts: car.visual.getRecordedImpacts(),
    };
  }

  private broadcastActiveCarWorldEvent(action: WorldCarEventAction): void {
    const car = this.activeCar;
    if (!car) return;
    const myId = useMultiplayerStore.getState().playerId;
    multiplayerService.broadcastWorldCarEvent(action, {
      id: car.id,
      sourceParkedId: car.sourceParkedId,
      variant: car.variant,
      fuelMl: this.fuel.tank(car.id, car.variant).ml,
      bodyHex: car.bodyHex,
      targetLength: car.targetLength,
      heightFactor: car.heightFactor,
      status: 'DRIVEN',
      driverId: myId,
      x: car.visual.root.position.x,
      y: car.groundY,
      z: car.visual.root.position.z,
      yaw: car.physics.yaw,
      impacts: car.visual.getRecordedImpacts(),
    });
  }

  private broadcastReParkedCarImpact(entry: {
    id: string;
    sourceParkedId: string | null;
    variant: OpenSourceCarVariant;
    bodyHex: number;
    targetLength?: number;
    heightFactor?: number;
    visual: DrivableCarVisualHandle;
    x: number;
    y: number;
    z: number;
    yaw: number;
  }): void {
    const slide = this.parkedSlides.get(entry.id)?.velocity;
    multiplayerService.broadcastWorldCarEvent('IMPACT', {
      id: entry.id,
      sourceParkedId: entry.sourceParkedId,
      variant: entry.variant,
      fuelMl: this.fuel.tank(entry.id, entry.variant).ml,
      bodyHex: entry.bodyHex,
      targetLength: entry.targetLength,
      heightFactor: entry.heightFactor,
      status: 'PARKED',
      driverId: null,
      x: entry.x,
      y: entry.y,
      z: entry.z,
      yaw: entry.yaw,
      impacts: entry.visual.getRecordedImpacts(),
      slide: slide && { ...slide },
    });
  }

  private removeReParkedCarById(id: string): void {
    const idx = this.reParkedCars.findIndex((c) => c.id === id);
    if (idx < 0) return;
    const [removed] = this.reParkedCars.splice(idx, 1);
    removed.visual.dispose();
  }

  private applyWorldCarRecord(
    record: SharedWorldCarRecord,
    action: WorldCarEventAction,
    playSpatialSfx: boolean
  ): void {
    this.fuel.sync(record.id, record.variant, record.fuelMl);
    this.parkedSlides.delete(record.id);
    if (record.status === 'PARKED' && record.slide && action !== 'RESTORE' &&
        multiplayerService.getSyncedNowMs() - record.updatedAt < 4000) {
      this.parkedSlides.set(record.id, { velocity: { ...record.slide }, local: false });
    }
    const myId = useMultiplayerStore.getState().playerId;
    const dist = Math.hypot(record.x - this.playerPos.x, record.z - this.playerPos.z);

    if (action === 'RESTORE') {
      if (this.activeCar && this.activeCar.id === record.id) return;
      this.removeReParkedCarById(record.id);
      if (record.sourceParkedId) {
        setParkedCarTaken(record.sourceParkedId, false);
      }
      return;
    }

    if (record.status === 'DRIVEN') {
      if (record.driverId === myId) return;
      if (this.activeCar && this.activeCar.id === record.id) {
        this.dismountCar({ skipSpawnReparked: true });
      }
      this.removeReParkedCarById(record.id);
      if (record.sourceParkedId) {
        const extraColliderIds = findOverlappingParkedCarColliderIds(record.x, record.z, record.y, 0.35);
        setParkedCarTaken(record.sourceParkedId, true, extraColliderIds);
      }
      if (playSpatialSfx && action === 'IMPACT' && dist < 38) {
        soundEngine.playCarCrashCrunch(0.55);
      } else if (playSpatialSfx && action === 'MOUNT' && dist < 20) {
        soundEngine.playCarDoor(true);
      }
      return;
    }

    // PARKED world car (including damaged/re-parked cars left by peers)
    if (this.activeCar && this.activeCar.id === record.id) return;
    if (record.sourceParkedId) {
      const extraColliderIds = findOverlappingParkedCarColliderIds(record.x, record.z, record.y, 0.35);
      setParkedCarTaken(record.sourceParkedId, true, extraColliderIds);
    }

    const groundY = getCourtyardGroundY(record.x, record.z, record.y);
    const existing = this.reParkedCars.find((c) => c.id === record.id);
    if (existing) {
      existing.x = record.x;
      existing.y = groundY;
      existing.z = record.z;
      existing.yaw = record.yaw;
      existing.visual.setActiveState(false);
      existing.visual.setBraking(false);
      existing.visual.setSuspension(0, 0);
      existing.visual.root.position.set(record.x, groundY, record.z);
      existing.visual.root.rotation.y = record.yaw;
      const curLen = existing.visual.getRecordedImpacts().length;
      if (record.impacts.length < curLen || action === 'REPAIR') {
        existing.visual.repair();
        for (const imp of record.impacts) {
          existing.visual.applyCrashImpact(imp.zone, imp.localOffsetX, imp.impactSpeed);
        }
      } else if (record.impacts.length > curLen) {
        for (let i = curLen; i < record.impacts.length; i += 1) {
          const imp = record.impacts[i];
          existing.visual.applyCrashImpact(imp.zone, imp.localOffsetX, imp.impactSpeed);
        }
      }
      if (playSpatialSfx && action === 'IMPACT' && record.impacts.length > curLen && dist < 36) {
        soundEngine.playCarCrashCrunch(0.5);
      }
      return;
    }

    const visual = createDrivableCarVisual(record.variant, record.bodyHex, {
      active: false,
      targetLength: record.targetLength,
      heightFactor: record.heightFactor,
      initialImpacts: record.impacts,
    });
    visual.root.position.set(record.x, groundY, record.z);
    visual.root.rotation.y = record.yaw;
    this.drivableCarsGroup.add(visual.root);
    this.reParkedCars.push({
      id: record.id,
      sourceParkedId: record.sourceParkedId,
      variant: record.variant,
      bodyHex: record.bodyHex,
      targetLength: record.targetLength,
      heightFactor: record.heightFactor,
      visual,
      x: record.x,
      y: groundY,
      z: record.z,
      yaw: record.yaw,
    });
    if (playSpatialSfx && action === 'PARK' && dist < 20) {
      soundEngine.playCarDoor(false);
    } else if (playSpatialSfx && action === 'IMPACT' && record.impacts.length && dist < 36) {
      soundEngine.playCarCrashCrunch(0.5);
    }
    if (this.reParkedCars.length > 18) {
      const oldest = this.reParkedCars.shift();
      if (oldest) {
        oldest.visual.dispose();
        if (oldest.sourceParkedId) {
          setParkedCarTaken(oldest.sourceParkedId, false);
        }
      }
    }
  }

  public handleRemoteWorldCarEvent(payload: WorldCarEventPayload): void {
    this.applyWorldCarRecord(payload.car, payload.action, true);
  }

  public handleRemoteWorldCarSnapshot(cars: SharedWorldCarRecord[]): void {
    for (let i = 0; i < cars.length; i += 1) {
      const c = cars[i];
      this.applyWorldCarRecord(c, c.status === 'DRIVEN' ? 'MOUNT' : 'PARK', false);
    }
  }

  private reconcileSyncedWorldCars(): void {
    const synced = multiplayerService.getSyncedWorldCars();
    if (synced.length > 0) {
      this.handleRemoteWorldCarSnapshot(synced);
    }
  }

  public handleRemoteBikeHorn(payload: BikeHornBroadcastPayload): void {
    const dist = Math.hypot(payload.x - this.playerPos.x, payload.z - this.playerPos.z);
    if (dist < 38) {
      soundEngine.playBikeHorn(dist);
    }
  }

  public handleRemoteBikeHit(payload: PlayerBikeHitBroadcastPayload): void {
    const dist = Math.hypot(
      payload.impact_pos.x - this.playerPos.x,
      payload.impact_pos.z - this.playerPos.z
    );
    const myId = useMultiplayerStore.getState().playerId;
    if (payload.target_id !== myId) {
      this.remoteAvatars?.triggerRemoteHitRecoil(payload.target_id, payload.damage >= 30);
      if (dist < 32) {
        soundEngine.playBikeCrash(dist);
      }
      return;
    }

    const lab = useLabStore.getState();
    const nowMs = performance.now();
    const lastFromRider = this.lastBikeHitReceivedByRider.get(payload.rider_id) ?? -Infinity;
    const validation = validateIncomingBikeHit(
      payload,
      this.playerPos,
      myId,
      lab.playerWasted,
      lastFromRider,
      nowMs
    );
    if (!validation.accepted) return;

    this.lastBikeHitReceivedByRider.set(payload.rider_id, nowMs);
    const cause = `Tertabrak motor ${validation.riderName}`;
    const throwSpeed = THREE.MathUtils.clamp(validation.speed * 0.52, 2.8, 6.2);

    if (this.activeBike) {
      this.crashOffMotorcycle({
        throwVelX: validation.dirX * throwSpeed,
        throwVelZ: validation.dirZ * throwSpeed,
        impactSpeed: validation.speed,
        damage: validation.damage,
        cause,
        isCarImpact: false,
        vehicleX: payload.impact_pos.x,
        vehicleZ: payload.impact_pos.z,
      });
      return;
    }

    if (lab.interactionMode === 'BETUAH_SEAT') {
      lab.leaveBetuahSeat();
    }
    this.trafficAudio.playImpactCrash(lab.audioVolume, lab.audioMuted);
    lab.applyPlayerDamage(validation.damage, cause);
    const postLab = useLabStore.getState();
    if (postLab.playerWasted) {
      soundEngine.playWastedSound();
    }
    this.triggerVehicleRagdoll({
      impactVelX: validation.dirX * throwSpeed,
      impactVelZ: validation.dirZ * throwSpeed,
      speed: validation.speed,
      isCar: false,
      vehicleX: payload.impact_pos.x,
      vehicleZ: payload.impact_pos.z,
      pushOutX: this.playerPos.x,
      pushOutZ: this.playerPos.z,
    });
    multiplayerService.forceBroadcastPlayerState({
      position: {
        x: this.playerPos.x,
        y: this.playerPos.y + this.jumpOffsetY,
        z: this.playerPos.z,
      },
      rotation: { yaw: this.yaw, pitch: this.pitch },
      animation_state: 'idle',
      seated_pc_id: null,
      emote: null,
      bike: null,
      hp: postLab.playerHealth,
      wasted: postLab.playerWasted,
      ragdoll: true,
    });
  }

  private respawnPlayerToInitialSpawn(): void {
    if (this.activeBike) {
      this.dismountMotorcycle({ immediate: true });
    }
    if (this.activeCar) {
      this.dismountCar();
    }
    this.keys.clear();
    this.clearVirtualMove();
    this.dragLookActive = false;
    this.dragLookPointerId = null;
    this.focusTransition = null;
    this.isFlatFocusActive = false;
    this.playerPos.set(
      this.localSpawnPose.x,
      this.localSpawnPose.y,
      this.localSpawnPose.z
    );
    this.yaw = this.localSpawnPose.yaw;
    this.pitch = this.localSpawnPose.pitch;
    this.localAvatarYaw = this.localSpawnPose.yaw;
    this.verticalVelocity = 0;
    this.jumpOffsetY = 0;
    this.isAirborne = false;
    this.airVelX = 0;
    this.airVelZ = 0;
    this.jumpPrepRemainingSec = 0;
    this.jumpBufferRemainingSec = 0;
    this.jumpLandingTimer = 0;
    this.jumpLandingStrength = 0;
    this.bikeDamageCooldownSec = 0;
    this.localPunchTimerSec = 0;
    this.localHitRecoilSec = 0;
    this.meleeKnockVelX = 0;
    this.meleeKnockVelZ = 0;
    this.resetRagdollState();
    this.ragdollRecoveryGraceSec = 1.5;
    this.applyLocationVisibility('LAB');
    // Respawn can be hundreds of metres away: show the zones around the spawn now instead of one per frame
    this.courtyardHandle?.setForceAllVisibleForWarmup(false, this.playerPos);
    const baseRoamingFov = computeResponsiveFov(ROAMING_FOV, this.camera.aspect || 16 / 9, 64);
    if (Math.abs(this.camera.fov - baseRoamingFov) > 0.05) {
      this.camera.fov = baseRoamingFov;
      this.camera.updateProjectionMatrix();
    }
    const labSnap = useLabStore.getState();
    this.tppCamera.snap(this.playerPos, this.yaw, this.pitch, labSnap.cameraMode, labSnap.tppDistance);
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    multiplayerService.forceBroadcastPlayerState({
      position: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
      rotation: { yaw: this.yaw, pitch: this.pitch },
      animation_state: 'idle',
      seated_pc_id: null,
      emote: null,
      bike: null,
      hp: labSnap.playerHealth,
      wasted: false,
    });
  }

  private resetRagdollState(): void {
    this.ragdollTimerSec = 0;
    this.ragdollRecoveryGraceSec = 0;
    this.ragdollVelX = 0;
    this.ragdollVelZ = 0;
    this.ragdollSpinAngle = 0;
    this.ragdollSpinRate = 0;
    this.ragdollTumblePitch = -0.35;
    this.ragdollPitchRate = -4.8;
    this.ragdollTumbleRoll = 0;
    this.ragdollRollRate = 0;
    this.ragdollBounceCount = 0;
    this.ragdollImpactJolt = 0;
    this.ragdollFaceDown = false;
    this.ragdollFovKick = 0;
    this.gameFeel.reset();
  }

  private triggerVehicleRagdoll(hit: TrafficHitEvent): void {
    if (this.activeBike) {
      this.activeBike.physics.speed *= 0.3;
      return;
    }
    const lab = useLabStore.getState();
    if (lab.activeEmote !== null) {
      lab.setActiveEmote(null);
    }
    // Eject cleanly outside vehicle bumper/fender before launching so character never clips inside car
    const ragdollTakenSkip = getTakenCarColliderIds();
    const safeEject = resolvePlayerMovement(
      this.playerPos.x,
      this.playerPos.z,
      hit.pushOutX,
      hit.pushOutZ,
      undefined,
      undefined,
      lab.glassDoorOpen,
      lab.courtyardWcDoorsOpen,
      this.playerPos.y - PLAYER_EYE_HEIGHT,
      ragdollTakenSkip.size > 0 ? ragdollTakenSkip : undefined
    );
    this.playerPos.x = safeEject.x;
    this.playerPos.z = safeEject.z;

    const intensity = hit.impactIntensity ?? THREE.MathUtils.clamp(hit.speed / 12, 0.25, 1);
    const isSideSwipe = hit.hitZone === 'SIDE_SWIPE';

    this.ragdollTotalSec = hit.ragdollDurationSec ?? (hit.isCar ? 3.05 : 2.65);
    this.ragdollTimerSec = this.ragdollTotalSec;
    this.ragdollVelX = hit.impactVelX;
    this.ragdollVelZ = hit.impactVelZ;
    this.ragdollSpinAngle = 0;
    this.ragdollSpinRate =
      (hit.impactVelX >= 0 ? 1 : -1) * (1.8 + intensity * (isSideSwipe ? 2.2 : 3.4));
    this.ragdollTumblePitch = isSideSwipe ? -0.18 : -0.3;
    this.ragdollPitchRate = -(isSideSwipe ? 1.8 + intensity * 2.0 : 2.4 + intensity * 3.6);
    this.ragdollTumbleRoll = 0;
    this.ragdollRollRate =
      (hit.impactVelX >= 0 ? -1 : 1) * (isSideSwipe ? 3.2 + intensity * 3.2 : 1.6 + intensity * 2.2);
    this.ragdollBounceCount = 0;
    this.ragdollImpactJolt = THREE.MathUtils.clamp(0.45 + intensity * 0.6, 0.4, 1.05);
    this.ragdollSeed = ((Math.abs(hit.vehicleZ * 13.7 + hit.speed * 7.3)) % 100) + 1;
    this.ragdollFaceDown = Math.floor(this.ragdollSeed) % 2 === 0;
    this.ragdollFovKick = (hit.isCar ? 3.2 : 2.2) + intensity * (hit.isCar ? 5.6 : 3.6);
    this.gameFeel.trigger(
      intensity >= 0.55 ? 'large' : 'medium',
      (hit.isCar ? 0.65 : 0.5) + intensity * 0.7
    );
    this.jumpPrepRemainingSec = 0;
    this.jumpBufferRemainingSec = 0;
    this.jumpLandingTimer = 0;
    this.isAirborne = true;
    this.jumpOffsetY = Math.max(this.jumpOffsetY, 0.08);
    // Speed- and zone-scaled knockdown arc (low close stumble on slow/side hits, high far hood-launch on reckless front hits)
    this.verticalVelocity =
      hit.launchUpVel ??
      (hit.isCar
        ? 2.45 + Math.min(1.15, hit.speed * 0.14)
        : 1.85 + Math.min(0.85, hit.speed * 0.1));
    if (Math.hypot(hit.impactVelX, hit.impactVelZ) > 0.01) {
      this.localAvatarYaw = Math.atan2(-hit.impactVelX, -hit.impactVelZ);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.fuelScene?.dispose();
    this.unsubFuelStore?.();
    this.fuel.reset();
    this.hitsRadioAudio.dispose();
    this.trafficAudio.dispose();
    soundEngine.updateBikeEngine(false, 0, false);
    soundEngine.updateRemoteBikeEngine(false, 0, false, 999);
    if (this.activeBike) {
      this.activeBike.visual.dispose();
      this.activeBike = null;
    }
    if (this.activeCar) {
      this.activeCar.visual.dispose();
      this.activeCar = null;
    }
    for (const parked of this.reParkedCars) {
      parked.visual.dispose();
    }
    this.reParkedCars = [];
    this.carCabin?.dispose();
    this.poolBalls.dispose();
    usePool.setState({table:undefined});
    this.drivableCarsGroup.parent?.remove(this.drivableCarsGroup);
    for (const parked of this.reParkedBikes) {
      parked.visual.dispose();
    }
    this.reParkedBikes = [];
    this.drivableBikesGroup.parent?.remove(this.drivableBikesGroup);
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
    }
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('lab-ac-remote-pulse', this.onAcRemotePulse);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.container.removeEventListener('pointerdown', this.onContainerPointerDown);
    this.container.removeEventListener('pointermove', this.onContainerPointerMove);
    this.container.removeEventListener('contextmenu', this.onContainerContextMenu);
    window.removeEventListener('pointerup', this.onContainerPointerUp);
    window.removeEventListener('pointercancel', this.onContainerPointerUp);
    this.container.removeEventListener('scroll', this.resetScrollLock, true);
    this.unsubLabStore?.();
    this.unsubMultiplayerStore?.();
    this.unsubVoiceStore?.();
    if (this.perfHudEl) {
      this.perfHudEl.remove();
      this.perfHudEl = null;
    }

    this.remoteAvatars?.dispose();
    this.projectorBeamSampler.dispose();
    this.projectorCutoutMesh?.geometry.dispose();
    this.projectorCutoutMat?.dispose();
    this.betuahTvCutoutMesh?.geometry.dispose();
    this.betuahTvCutoutMat?.dispose();
    this.heldUsbHandle?.dispose();
    this.heldCabinetHandle?.dispose();
    this.heldAcRemoteHandle?.dispose();
    this.heldBetuahFoodHandle?.dispose();
    this.heldBetuahOrderSlipHandle?.dispose();
    this.firstPersonEmoteHands?.dispose();
    this.placedFoodMeshes.clear();
    for (const hb of this.placedFoodHitboxes.values()) {
      hb.geometry.dispose();
      (hb.material as THREE.Material).dispose();
    }
    this.placedFoodHitboxes.clear();
    this.thrownFoods = [];
    npcVoiceEngine.stopAll();
    this.workstations?.dispose();
    this.betuahHandle?.dispose();
    this.courtyardHandle?.dispose();
    this.roomHandle?.dispose();
    this.monitorTextures?.dispose();
    this.textures?.dispose();
    this.postProcess?.dispose();
    this.sceneEnvs?.dispose();
    this.scene.environment = null;
    if (this.webglRenderer) {
      if (this.onWebglContextLost) {
        this.webglRenderer.domElement.removeEventListener('webglcontextlost', this.onWebglContextLost, false);
      }
      if (this.onWebglContextRestored) {
        this.webglRenderer.domElement.removeEventListener('webglcontextrestored', this.onWebglContextRestored, false);
      }
    }
    this.webglRenderer?.dispose();

    if (this.webglRenderer?.domElement.parentElement) {
      this.webglRenderer.domElement.parentElement.removeChild(this.webglRenderer.domElement);
    }
    if (this.projectorCssRenderer?.domElement.parentElement) {
      this.projectorCssRenderer.domElement.parentElement.removeChild(
        this.projectorCssRenderer.domElement
      );
    }
    if (this.cssRenderer?.domElement.parentElement) {
      this.cssRenderer.domElement.parentElement.removeChild(this.cssRenderer.domElement);
    }
    if (this.screenMountEl.parentElement) {
      this.screenMountEl.parentElement.removeChild(this.screenMountEl);
    }
    if (this.projectorMountEl.parentElement) {
      this.projectorMountEl.parentElement.removeChild(this.projectorMountEl);
    }
    if (this.betuahTvMountEl.parentElement) {
      this.betuahTvMountEl.parentElement.removeChild(this.betuahTvMountEl);
    }
  }
}
