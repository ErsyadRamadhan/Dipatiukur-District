import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  WhiteboardBrushSize,
  WhiteboardColor,
  WhiteboardTool,
} from '../lab3d/WhiteboardCanvas';
import type { PartitionChallengeQuestion } from '../engine/partitionChallenge';
import {
  createDefaultCiscoSwitchConfig,
  type CiscoPortState,
  type CiscoSwitchConfig,
} from '../engine/ciscoIosEngine';
import type { WorkstationId } from './workstationRegistry';
import {
  BETUAH_NUMBERED_TABLES,
  getBetuahTableByNumber,
  type WorldLocation,
} from '../lab3d/betuahLayout';
import {
  getRemoteBetuahSeatOccupant,
  getRemoteLecturerSeatOccupant,
  getRemoteWorkstationSeatOccupant,
} from '../lab3d/seatOccupancy';
import { WORLD_SPAWN_IN_LAB_ROOM } from '../lab3d/worldSpawn';
import type { KostBedPose } from '../lab3d/labLayout';
import {
  BETUAH_TV_CHANNELS,
  sanitizeDirectVideoUrl,
  type BetuahTvMode,
} from '../lab3d/betuahTvChannels';
import type {
  BikeVariantId,
  PlayerEmoteId,
  VoiceInputMode,
  VoiceSpatialMode,
} from '../multiplayer/types';

export type { WhiteboardBrushSize, WhiteboardColor, WhiteboardTool, KostBedPose };

export type CabinetItemId = 'SPARE_USB' | 'SCREWDRIVER' | 'MARKER' | 'LAN_CABLE';

export type BetuahFoodItemId =
  | 'INDOMIE_GORENG'
  | 'INDOMIE_REBUS'
  | 'NASI_GORENG'
  | 'ES_TEH'
  | 'TEH_PUCUK'
  | 'AIR_MINERAL'
  | 'FLORIDINA'
  | 'KOPI_BOTOL';

export interface BetuahMenuItemSpec {
  id: BetuahFoodItemId;
  name: string;
  shortLabel: string;
  priceRp: number;
  isDrink: boolean;
  source: 'CASHIER' | 'FRIDGE';
  bites: number;
  description: string;
}

export const BETUAH_MENU_ITEMS: readonly BetuahMenuItemSpec[] = [
  {
    id: 'INDOMIE_GORENG',
    name: 'Indomie Goreng Telur',
    shortLabel: 'Indomie Goreng',
    priceRp: 10000,
    isDrink: false,
    source: 'CASHIER',
    bites: 4,
    description: 'Mie goreng hangat dengan telur mata sapi, bawang goreng, dan irisan cabai.',
  },
  {
    id: 'INDOMIE_REBUS',
    name: 'Indomie Rebus Kuah Telur',
    shortLabel: 'Indomie Rebus',
    priceRp: 11000,
    isDrink: false,
    source: 'CASHIER',
    bites: 4,
    description: 'Mie kuah kari panas lengkap dengan telur, potongan sawi hijau, dan cabai.',
  },
  {
    id: 'NASI_GORENG',
    name: 'Nasi Goreng Betuah',
    shortLabel: 'Nasi Goreng',
    priceRp: 14000,
    isDrink: false,
    source: 'CASHIER',
    bites: 4,
    description: 'Nasi goreng spesial hangat dengan telur mata sapi, acar timun, tomat, dan kerupuk.',
  },
  {
    id: 'ES_TEH',
    name: 'Es Teh Manis Jumbo',
    shortLabel: 'Es Teh Manis',
    priceRp: 4000,
    isDrink: true,
    source: 'CASHIER',
    bites: 4,
    description: 'Es teh manis segar gelas tinggi dengan es batu dan sedotan.',
  },
  {
    id: 'TEH_PUCUK',
    name: 'Teh Pucuk Harum Dingin',
    shortLabel: 'Teh Pucuk',
    priceRp: 4000,
    isDrink: true,
    source: 'FRIDGE',
    bites: 4,
    description: 'Minuman teh melati botol 350ml dingin langsung dari kulkas kaca Betuah.',
  },
  {
    id: 'AIR_MINERAL',
    name: 'Air Mineral Dingin 600ml',
    shortLabel: 'Air Mineral',
    priceRp: 3500,
    isDrink: true,
    source: 'FRIDGE',
    bites: 4,
    description: 'Air mineral botol dingin menyegarkan, pas untuk teman makan mie pedas.',
  },
  {
    id: 'FLORIDINA',
    name: 'Floridina Jeruk Dingin',
    shortLabel: 'Floridina Jeruk',
    priceRp: 4000,
    isDrink: true,
    source: 'FRIDGE',
    bites: 4,
    description: 'Minuman sari buah jeruk segar dengan bulir jeruk asli dingin dari chiller.',
  },
  {
    id: 'KOPI_BOTOL',
    name: 'Kopi Susu Botol Dingin',
    shortLabel: 'Kopi Botol',
    priceRp: 6000,
    isDrink: true,
    source: 'FRIDGE',
    bites: 4,
    description: 'Kopi susu dingin siap minum buat tambah fokus praktikum BIOS di lab.',
  },
];

export const BETUAH_CASHIER_ITEMS: readonly BetuahMenuItemSpec[] = BETUAH_MENU_ITEMS.filter(
  (item) => item.source === 'CASHIER'
);

export const BETUAH_FRIDGE_ITEMS: readonly BetuahMenuItemSpec[] = BETUAH_MENU_ITEMS.filter(
  (item) => item.source === 'FRIDGE'
);

export function getBetuahMenuItem(id: BetuahFoodItemId | null | undefined): BetuahMenuItemSpec | null {
  if (!id) return null;
  return BETUAH_MENU_ITEMS.find((item) => item.id === id) ?? null;
}

export interface PlacedBetuahFoodItem {
  id: string;
  item: BetuahFoodItemId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  bitesLeft: number;
}

export interface BetuahOrderSlipDraft {
  customerName: string;
  tableNumber: number;
  items: Partial<Record<BetuahFoodItemId, number>>;
  note: string;
  filled: boolean;
}

export interface PendingBetuahTableOrder {
  id: string;
  customerName: string;
  tableNumber: number;
  floor: 1 | 2;
  items: Array<{ item: BetuahFoodItemId; qty: number }>;
  note: string;
  orderedAt: number;
  deliverAt: number;
}

export function computeBetuahOrderPrepMs(totalQty: number): number {
  const safeQty = Math.max(1, Math.floor(totalQty));
  return Math.min(24000, Math.max(12000, 10000 + safeQty * 3000));
}

export interface LabAnnouncement {
  id: string;
  text: string;
  sender: string;
  sentAt: number;
}

export interface SharedPartitionChallengeState {
  id: string;
  question: PartitionChallengeQuestion;
  issuedBy: string;
  issuedAt: number;
}

export interface SceneLoadProgress {
  ready: boolean;
  percent: number;
  stage: string;
  detail: string;
}

const IS_REAL_BROWSER =
  typeof window !== 'undefined' &&
  typeof navigator !== 'undefined' &&
  !/jsdom/i.test(navigator.userAgent || '');

export const DEFAULT_SCENE_LOAD_PROGRESS: SceneLoadProgress = {
  ready: true,
  percent: 100,
  stage: 'Siap',
  detail: 'Simulasi Laboratorium UNIKOM siap dijalankan',
};

const INITIAL_SCENE_LOAD_PROGRESS: SceneLoadProgress = IS_REAL_BROWSER
  ? {
      ready: false,
      percent: 5,
      stage: 'Memuat Dunia Bandung & UNIKOM',
      detail: 'Menyiapkan peta Jl. Dipati Ukur & Kampus Dago',
    }
  : { ...DEFAULT_SCENE_LOAD_PROGRESS };

export interface BetuahSeatPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  floor: 1 | 2;
}

export type BetuahFanId =
  | 'l1-ceiling'
  | 'l2-ceiling'
  | 'l2-west-mid'
  | 'l2-west-north'
  | 'l2-center-pillar'
  | 'l2-dishwash'
  | 'l1-west'
  | 'l1-east';

export const DEFAULT_BETUAH_FANS_ON: Record<BetuahFanId, boolean> = {
  'l1-ceiling': true,
  'l2-ceiling': true,
  'l2-west-mid': true,
  'l2-west-north': true,
  'l2-center-pillar': true,
  'l2-dishwash': true,
  'l1-west': true,
  'l1-east': true,
};

export type LabInteractionMode =
  | 'START'
  | 'ROAMING'
  | 'TRANSITIONING'
  | 'WORKSTATION'
  | 'WHITEBOARD'
  | 'LECTURER_SEAT'
  | 'BETUAH_SEAT'
  | 'KOST_SLEEP'
  | 'PAUSED';
export type InteractablePart =
  | 'MONITOR'
  | 'MONITOR_POWER_BUTTON'
  | 'TOWER'
  | 'POWER_BUTTON'
  | 'USB_PORT'
  | 'RESET_BUTTON'
  | 'DESK_USB'
  | 'DESK_USB_DROP'
  | 'WHITEBOARD'
  | 'PROJECTOR'
  | 'LIGHT_SWITCH'
  | 'AC_UNIT'
  | 'AC_REMOTE_HOLDER'
  | 'GLASS_DOOR'
  | 'GLASS_DOOR_LOCK'
  | 'SERVER_RACK_DOOR'
  | 'SERVER_ROUTER_SWITCH'
  | 'SERVER_CISCO_CONSOLE'
  | 'UTP_BENCH'
  | 'MCB_MAIN_BREAKER'
  | 'LECTURER_CHAIR'
  | 'LECTURER_LAPTOP'
  | 'ATTENDANCE_BOOK'
  | 'CABINET_DOOR'
  | 'CABINET_ITEM_USB'
  | 'CABINET_ITEM_SCREWDRIVER'
  | 'CABINET_ITEM_MARKER'
  | 'CABINET_ITEM_CABLE'
  | 'LAB_EXIT_PORTAL'
  | 'COURTYARD_WC_DOOR_0'
  | 'COURTYARD_WC_DOOR_1'
  | 'COURTYARD_WC_DOOR_2'
  | 'COURTYARD_WC_DOOR_3'
  | 'HITS_RADIO_CONSOLE'
  | 'COURTYARD_KELAS_SEAT'
  | 'COURTYARD_KIOS_PRINT'
  | 'COURTYARD_KIOS_COFFEE'
  | 'BETUAH_EXIT_PORTAL'
  | 'BETUAH_WC_DOOR'
  | 'BETUAH_CLUB_DOOR'
  | 'BETUAH_DJ_CONSOLE'
  | 'BETUAH_TV'
  | 'BETUAH_FAN'
  | 'BETUAH_CHAIR'
  | 'BETUAH_CASHIER'
  | 'BETUAH_ORDER_PAD'
  | 'BETUAH_FRIDGE'
  | 'BETUAH_TABLE'
  | 'BETUAH_PLACED_FOOD'
  | 'PARKED_MOTORCYCLE'
  | 'PARKED_CAR'
  | 'CAMPUS_NPC'
  | 'FORKLIK'
  | 'PASSENGER'
  | 'KOST_BED';

export interface ActiveNpcDialog {
  npcId: string;
  name: string;
  roleLabel: string;
  text: string;
  tone: 'info' | 'warm' | 'warn' | 'panic' | 'cat';
  healHp?: number;
  seq: number;
}

export interface RidingMotorcycleHudState {
  variant: BikeVariantId | 'SEDAN' | 'SUV' | 'MPV' | 'CALYA' | 'HATCHBACK' | 'VAN';
  vehicleKind?: 'MOTORCYCLE' | 'CAR';
  label: string;
  speedKmh: number;
  boosting: boolean;
  gear?: string;
  integrity?: number;
}
export type GraphicsQuality = 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';
export type TouchControlsMode = 'AUTO' | 'ON' | 'OFF';
export type CameraMode = 'FPS' | 'TPP';

export const TPP_DISTANCE_MIN = 1.6;
export const TPP_DISTANCE_MAX = 5.5;
export const TPP_HEIGHT_MIN = 0.05;
export const TPP_HEIGHT_MAX = 1.1;
// Close over-the-shoulder chase camera (open-world action style): ~3 m behind, lens ~0.3 m above the eye line.
export const TPP_DISTANCE_DEFAULT = 3.0;
export const TPP_HEIGHT_DEFAULT = 0.4;
/** Factory defaults before settings v2 (wide 3.75 m follow cam); migrated only when the player never changed them. */
const LEGACY_TPP_DISTANCE_DEFAULT = 3.75;
const LEGACY_TPP_HEIGHT_DEFAULT = 0.56;
export const TPP_SMOOTHNESS_MIN = 0.2;
export const TPP_SMOOTHNESS_MAX = 2.0;
export const RENDER_DISTANCE_MIN = 50;
export const RENDER_DISTANCE_MAX = 200;
export const RENDER_DISTANCE_DEFAULT = 100;
export const PLAYER_MAX_HEALTH = 100;
export const WASTED_RESPAWN_DELAY_MS = 3800;

export interface HoveredTarget {
  pcId: WorkstationId | null;
  part: InteractablePart;
  actionHint: string;
}

export interface LabSettings {
  cameraMode: CameraMode;
  tppDistance: number;
  tppHeight: number;
  tppSmoothness: number;
  mouseSensitivity: number;
  moveSpeed: number;
  graphicsQuality: GraphicsQuality;
  renderDistance: number;
  audioVolume: number;
  audioMuted: boolean;
  touchControlsMode: TouchControlsMode;
  voiceInputMode: VoiceInputMode;
  voiceSpatialMode: VoiceSpatialMode;
  voiceVolume: number;
  voiceDeafened: boolean;
  voiceMicDeviceId: string;
}

export interface LabStoreState extends LabSettings {
  interactionMode: LabInteractionMode;
  focusedWorkstationId: WorkstationId | null;
  isSpectating: boolean;
  isFocusMode: boolean;
  pointerLocked: boolean;
  hoveredTarget: HoveredTarget | null;
  locatorOpen: boolean;
  hardwareModalOpen: boolean;
  teleportRequest: { pcId: WorkstationId; seq: number } | null;
  heldUsbPcId: WorkstationId | null;
  whiteboardFocused: boolean;
  whiteboardTool: WhiteboardTool;
  whiteboardColor: WhiteboardColor;
  whiteboardBrushSize: WhiteboardBrushSize;
  projectorModalOpen: boolean;
  projectorPoweredOn: boolean;
  projectorYoutubeUrl: string;
  projectorVideoId: string | null;
  projectorStartedAt: number | null;
  projectorMuted: boolean;
  projectorVolume: number;
  projectorBrightness: number;
  ceilingLightsOn: boolean;
  mainPowerOn: boolean;
  acPoweredOn: boolean;
  acTemperature: number;
  acSwingOn: boolean;
  acModalOpen: boolean;
  glassDoorOpen: boolean;
  glassDoorLocked: boolean;
  serverRackDoorOpen: boolean;
  labNetworkOnline: boolean;
  serverCiscoModalOpen: boolean;
  utpOpen: boolean;
  requestCableMode: boolean;
  setUtpOpen: (open: boolean) => void;
  ciscoSwitchConfig: CiscoSwitchConfig;
  cabinetDoorOpen: boolean;
  cabinetItemsTaken: Record<CabinetItemId, boolean>;
  heldCabinetItem: CabinetItemId | null;
  heldAcRemote: boolean;
  lecturerSeated: boolean;
  lecturerModal: null | 'LAPTOP' | 'ATTENDANCE';
  activeAnnouncement: LabAnnouncement | null;
  sharedPartitionChallenge: SharedPartitionChallengeState | null;
  partitionCompletedByPc: Partial<Record<WorkstationId, boolean>>;
  activeLocation: WorldLocation;
  playerInLabRoom: boolean;
  perfStatsOpen: boolean;
  locationChangeSeq: number;
  nearExitPortal: boolean;
  betuahFloor: 1 | 2;
  betuahWcDoorOpen: boolean;
  courtyardWcDoorsOpen: [boolean, boolean, boolean, boolean];
  betuahClubDoorLocked: boolean;
  betuahClubDoorOpen: boolean;
  betuahInClub: boolean;
  betuahDjModalOpen: boolean;
  betuahClubTrackId: string;
  betuahClubTrackSrc: string | null;
  betuahClubTrackTitle: string;
  betuahClubMusicPlaying: boolean;
  betuahClubTrackStartedAt: number;
  betuahTvPoweredOn: boolean;
  betuahTvChannelIndex: number;
  betuahTvMuted: boolean;
  betuahTvVolume: number;
  betuahTvModalOpen: boolean;
  betuahTvMode: BetuahTvMode;
  betuahTvMediaUrl: string;
  betuahTvMediaId: string | null;
  betuahTvVideoSrc: string | null;
  betuahTvMediaTitle: string;
  betuahTvStartedAt: number | null;
  betuahFansOn: Record<BetuahFanId, boolean>;
  betuahSeatPose: BetuahSeatPose | null;
  kostBedPose: KostBedPose | null;
  betuahCashierModalOpen: boolean;
  betuahFridgeModalOpen: boolean;
  betuahOrderSlipModalOpen: boolean;
  heldBetuahOrderSlip: BetuahOrderSlipDraft | null;
  pendingBetuahOrders: PendingBetuahTableOrder[];
  heldBetuahFood: BetuahFoodItemId | null;
  betuahFoodBitesLeft: number;
  placedBetuahFoods: PlacedBetuahFoodItem[];
  betuahFoodToast: { text: string; seq: number } | null;
  mobilePcKeyboardOpen: boolean;
  chatOpen: boolean;
  activeEmote: PlayerEmoteId | null;
  ridingMotorcycle: RidingMotorcycleHudState | null;
  dismountMotorcycleSeq: number;
  repairCarSeq: number;
  sceneLoadProgress: SceneLoadProgress;
  hitsRadioStation: number;
  playerHealth: number;
  playerMaxHealth: number;
  playerDamageFlashSeq: number;
  lastDamageAmount: number;
  playerWasted: boolean;
  playerWastedCause: string | null;
  playerRespawnSeq: number;
  meleeHitFeedback: { targetName: string; damage: number; combo: number; seq: number } | null;
  activeNpcDialog: ActiveNpcDialog | null;
}

export interface LabStoreActions {
  startRoaming: () => void;
  pauseLab: () => void;
  focusWorkstation: (pcId: WorkstationId, requestCableMode?: boolean) => void;
  spectateWorkstation: (pcId: WorkstationId) => void;
  finishTransitionToWorkstation: () => void;
  enterFocusMode: () => void;
  exitFocusMode: () => void;
  leaveWorkstation: () => void;
  focusWhiteboard: () => void;
  finishTransitionToWhiteboard: () => void;
  leaveWhiteboard: () => void;
  setWhiteboardTool: (tool: WhiteboardTool) => void;
  setWhiteboardColor: (color: WhiteboardColor) => void;
  setWhiteboardBrushSize: (size: WhiteboardBrushSize) => void;
  setProjectorModalOpen: (open: boolean) => void;
  setProjectorPoweredOn: (on: boolean) => void;
  setProjectorVideo: (url: string, videoId: string | null) => void;
  applyRemoteProjectorState: (proj: {
    poweredOn: boolean;
    youtubeUrl: string;
    videoId: string | null;
    brightness: number;
    startedAt?: number | null;
  }) => void;
  setProjectorMuted: (muted: boolean) => void;
  setProjectorVolume: (volume: number) => void;
  setProjectorBrightness: (brightness: number) => void;
  setCeilingLightsOn: (on: boolean) => void;
  toggleCeilingLights: () => void;
  setMainPowerOn: (on: boolean) => void;
  setAcPoweredOn: (on: boolean) => void;
  setAcTemperature: (temp: number) => void;
  setAcSwingOn: (on: boolean) => void;
  setAcModalOpen: (open: boolean) => void;
  setGlassDoorOpen: (open: boolean) => void;
  setGlassDoorLocked: (locked: boolean) => void;
  setServerRackDoorOpen: (open: boolean) => void;
  setLabNetworkOnline: (online: boolean) => void;
  setServerCiscoModalOpen: (open: boolean) => void;
  setCiscoSwitchConfig: (config: CiscoSwitchConfig) => void;
  updateCiscoPort: (
    portId: string,
    partial: Partial<Pick<CiscoPortState, 'adminUp' | 'vlanId' | 'mode' | 'description'>>
  ) => void;
  addCiscoVlan: (id: number, name: string) => void;
  resetCiscoSwitchConfig: () => void;
  setCabinetDoorOpen: (open: boolean) => void;
  pickupCabinetItem: (item: CabinetItemId) => void;
  returnCabinetItem: () => void;
  consumeHeldCabinetItem: () => void;
  pickupAcRemote: () => void;
  returnAcRemote: () => void;
  focusLecturerSeat: () => void;
  finishTransitionToLecturerSeat: () => void;
  leaveLecturerSeat: () => void;
  setLecturerModal: (modal: null | 'LAPTOP' | 'ATTENDANCE') => void;
  setActiveAnnouncement: (ann: LabAnnouncement | null) => void;
  setSharedPartitionChallenge: (challenge: SharedPartitionChallengeState | null) => void;
  setPartitionCompleted: (pcId: WorkstationId, completed: boolean) => void;
  applyRemoteRoomEnvironment: (
    env: Partial<{
      mainPowerOn: boolean;
      ceilingLightsOn: boolean;
      acPoweredOn: boolean;
      acTemperature: number;
      acSwingOn: boolean;
      glassDoorOpen: boolean;
      glassDoorLocked: boolean;
      serverRackDoorOpen: boolean;
      labNetworkOnline: boolean;
      cabinetDoorOpen: boolean;
      cabinetItemsTaken: Record<CabinetItemId, boolean>;
      betuahWcDoorOpen: boolean;
      courtyardWcDoorsOpen: [boolean, boolean, boolean, boolean];
      betuahClubDoorLocked: boolean;
      betuahClubDoorOpen: boolean;
      betuahClubTrackId: string;
      betuahClubTrackSrc: string | null;
      betuahClubTrackTitle: string;
      betuahClubMusicPlaying: boolean;
      betuahClubTrackStartedAt: number;
      betuahTvPoweredOn: boolean;
      betuahTvChannelIndex: number;
      betuahTvMode: BetuahTvMode;
      betuahTvMediaUrl: string;
      betuahTvMediaId: string | null;
      betuahTvVideoSrc: string | null;
      betuahTvMediaTitle: string;
      betuahTvStartedAt: number | null;
      betuahFansOn: Partial<Record<BetuahFanId, boolean>>;
    }>
  ) => void;
  finishTransitionToRoaming: () => void;
  setPointerLocked: (locked: boolean) => void;
  setHoveredTarget: (target: HoveredTarget | null) => void;
  setLocatorOpen: (open: boolean) => void;
  setHardwareModalOpen: (open: boolean) => void;
  requestApproachWorkstation: (pcId: WorkstationId) => void;
  teleportToLocation: (target: WorldLocation) => void;
  setActiveLocationZone: (zone: WorldLocation) => void;
  setPerfStatsOpen: (open: boolean) => void;
  togglePerfStatsOpen: () => void;
  setPlayerInLabRoom: (inRoom: boolean) => void;
  setNearExitPortal: (near: boolean) => void;
  setBetuahFloor: (floor: 1 | 2) => void;
  setBetuahWcDoorOpen: (open: boolean) => void;
  toggleCourtyardWcDoor: (index: 0 | 1 | 2 | 3) => void;
  setCourtyardWcDoorOpen: (index: 0 | 1 | 2 | 3, open: boolean) => void;
  setBetuahClubDoorState: (locked: boolean, open: boolean) => void;
  setBetuahInClub: (inClub: boolean) => void;
  setBetuahDjModalOpen: (open: boolean) => void;
  setBetuahClubTrack: (track: {
    id: string;
    src: string | null;
    title: string;
    startedAt: number;
    playing?: boolean;
  }) => void;
  setBetuahClubMusicPlaying: (playing: boolean, startedAt?: number) => void;
  setBetuahTvPoweredOn: (on: boolean) => void;
  toggleBetuahTvPower: () => void;
  nextBetuahTvChannel: () => void;
  prevBetuahTvChannel: () => void;
  selectBetuahTvChannel: (index: number) => void;
  setBetuahTvMuted: (muted: boolean) => void;
  setBetuahTvVolume: (volume: number) => void;
  setBetuahTvModalOpen: (open: boolean) => void;
  setBetuahTvYoutubeMedia: (url: string, mediaId: string, title?: string) => void;
  setBetuahTvVideoMedia: (src: string, title?: string) => void;
  toggleBetuahFan: (fanId: BetuahFanId) => void;
  setBetuahFanOn: (fanId: BetuahFanId, on: boolean) => void;
  sitAtBetuahChair: (pose: BetuahSeatPose) => void;
  finishTransitionToBetuahSeat: () => void;
  leaveBetuahSeat: () => void;
  lieOnKostBed: (pose: KostBedPose) => void;
  finishTransitionToKostSleep: () => void;
  leaveKostBed: () => void;
  notifySeatBlocked: (message: string) => void;
  setBetuahCashierModalOpen: (open: boolean) => void;
  setBetuahFridgeModalOpen: (open: boolean) => void;
  setBetuahOrderSlipModalOpen: (open: boolean) => void;
  pickupBetuahOrderSlip: (
    defaultName?: string,
    defaultTableNumber?: number,
    openModal?: boolean
  ) => void;
  saveBetuahOrderSlipDraft: (draft: Omit<BetuahOrderSlipDraft, 'filled'>) => void;
  discardBetuahOrderSlip: () => void;
  submitBetuahOrderSlipToCashier: (
    draftOverride?: Omit<BetuahOrderSlipDraft, 'filled'>
  ) => PendingBetuahTableOrder | null;
  deliverDueBetuahOrders: (nowMs?: number) => PendingBetuahTableOrder[];
  orderBetuahFood: (item: BetuahFoodItemId) => void;
  takeFridgeDrink: (item: BetuahFoodItemId) => void;
  consumeBetuahFoodBite: () => void;
  eatPlacedBetuahFood: (placedId: string) => void;
  clearHeldBetuahFood: () => void;
  clearBetuahFoodToast: () => void;
  showStatusToast: (message: string) => void;
  setSceneLoadProgress: (progress: SceneLoadProgress) => void;
  setHitsRadioStation: (station: number) => void;
  cycleHitsRadioStation: () => number;
  placeHeldBetuahFood: (pose: { x: number; y: number; z: number; yaw: number }) => void;
  addPlacedBetuahFood: (entry: PlacedBetuahFoodItem) => void;
  pickupUsb: (pcId: WorkstationId) => void;
  clearHeldUsb: () => void;
  setMobilePcKeyboardOpen: (open: boolean) => void;
  setChatOpen: (open: boolean) => void;
  toggleChat: () => void;
  setActiveEmote: (emote: PlayerEmoteId | null) => void;
  toggleEmote: (emote: PlayerEmoteId) => void;
  setRidingMotorcycle: (state: RidingMotorcycleHudState | null) => void;
  requestDismountMotorcycle: () => void;
  requestRepairCar: () => void;
  applyPlayerDamage: (amount: number, cause?: string) => void;
  healPlayer: (amount: number) => void;
  respawnPlayerAtInitialSpawn: () => void;
  recordMeleeHitFeedback: (targetName: string, damage: number, combo: number) => void;
  showNpcDialog: (dialog: Omit<ActiveNpcDialog, 'seq'>) => void;
  clearNpcDialog: () => void;
  setCameraMode: (mode: CameraMode) => void;
  toggleCameraMode: () => void;
  adjustTppDistance: (delta: number) => void;
  updateSettings: (partial: Partial<LabSettings>) => void;
  resetLabSession: () => void;
}

export type LabStore = LabStoreState & LabStoreActions;

const DEFAULT_CABINET_ITEMS_TAKEN: Record<CabinetItemId, boolean> = {
  SPARE_USB: false,
  SCREWDRIVER: false,
  MARKER: false,
  LAN_CABLE: false,
};

export const LAB_SETTINGS_STORAGE_KEY = 'pc-lab-settings-v1';

export const useLabStore = create<LabStore>()(
  persist(
    (set, get) => ({
      interactionMode: 'START',
      focusedWorkstationId: null,
      isSpectating: false,
      isFocusMode: false,
      pointerLocked: false,
      hoveredTarget: null,
      locatorOpen: false,
      hardwareModalOpen: false,
      teleportRequest: null,
      heldUsbPcId: null,
      whiteboardFocused: false,
      whiteboardTool: 'MARKER',
      whiteboardColor: '#111827',
      whiteboardBrushSize: 'MD',
      projectorModalOpen: false,
      projectorPoweredOn: true,
      projectorYoutubeUrl: '',
      projectorVideoId: null,
      projectorStartedAt: null,
      projectorMuted: false,
      projectorVolume: 80,
      projectorBrightness: 0.95,
      ceilingLightsOn: true,
      mainPowerOn: true,
      acPoweredOn: true,
      acTemperature: 22,
      acSwingOn: true,
      acModalOpen: false,
      glassDoorOpen: false,
      glassDoorLocked: false,
      serverRackDoorOpen: false,
      labNetworkOnline: true,
      serverCiscoModalOpen: false,
      utpOpen: false,
      requestCableMode: false,
      setUtpOpen: (utpOpen) => set({ utpOpen, hoveredTarget: null }),
      ciscoSwitchConfig: createDefaultCiscoSwitchConfig(),
      cabinetDoorOpen: false,
      cabinetItemsTaken: { ...DEFAULT_CABINET_ITEMS_TAKEN },
      heldCabinetItem: null,
      heldAcRemote: false,
      lecturerSeated: false,
      lecturerModal: null,
      activeAnnouncement: null,
      sharedPartitionChallenge: null,
      partitionCompletedByPc: {},
      activeLocation: 'LAB',
      playerInLabRoom: WORLD_SPAWN_IN_LAB_ROOM,
      perfStatsOpen: false,
      locationChangeSeq: 0,
      nearExitPortal: false,
      betuahFloor: 1,
      betuahWcDoorOpen: false,
      courtyardWcDoorsOpen: [false, false, false, false],
      betuahClubDoorLocked: true,
      betuahClubDoorOpen: false,
      betuahInClub: false,
      betuahDjModalOpen: false,
      betuahClubTrackId: 'builtin-deephouse',
      betuahClubTrackSrc: null,
      betuahClubTrackTitle: 'Deep House 126 BPM (Built-in)',
      betuahClubMusicPlaying: true,
      betuahClubTrackStartedAt: 0,
      betuahTvPoweredOn: false,
      betuahTvChannelIndex: 0,
      betuahTvMuted: false,
      betuahTvVolume: 80,
      betuahTvModalOpen: false,
      betuahTvMode: 'CHANNEL',
      betuahTvMediaUrl: '',
      betuahTvMediaId: null,
      betuahTvVideoSrc: null,
      betuahTvMediaTitle: '',
      betuahTvStartedAt: null,
      betuahFansOn: { ...DEFAULT_BETUAH_FANS_ON },
      betuahSeatPose: null,
      kostBedPose: null,
      betuahCashierModalOpen: false,
      betuahFridgeModalOpen: false,
      betuahOrderSlipModalOpen: false,
      heldBetuahOrderSlip: null,
      pendingBetuahOrders: [],
      heldBetuahFood: null,
      betuahFoodBitesLeft: 0,
      placedBetuahFoods: [],
      betuahFoodToast: null,
      mobilePcKeyboardOpen: true,
      chatOpen: false,
      activeEmote: null,
      ridingMotorcycle: null,
      dismountMotorcycleSeq: 0,
      repairCarSeq: 0,
      sceneLoadProgress: { ...INITIAL_SCENE_LOAD_PROGRESS },
      hitsRadioStation: 1,
      playerHealth: PLAYER_MAX_HEALTH,
      playerMaxHealth: PLAYER_MAX_HEALTH,
      playerDamageFlashSeq: 0,
      lastDamageAmount: 0,
      playerWasted: false,
      playerWastedCause: null,
      playerRespawnSeq: 0,
      meleeHitFeedback: null,
      activeNpcDialog: null,

      cameraMode: 'FPS',
      tppDistance: TPP_DISTANCE_DEFAULT,
      tppHeight: TPP_HEIGHT_DEFAULT,
      tppSmoothness: 1.0,
      mouseSensitivity: 1.0,
      moveSpeed: 1.0,
      graphicsQuality: 'HIGH',
      renderDistance: RENDER_DISTANCE_DEFAULT,
      audioVolume: 0.45,
      audioMuted: false,
      touchControlsMode: 'AUTO',
      voiceInputMode: 'OPEN_MIC',
      voiceSpatialMode: 'PROXIMITY',
      voiceVolume: 0.9,
      voiceDeafened: false,
      voiceMicDeviceId: '',

      startRoaming: () =>
        set({
          interactionMode: 'ROAMING',
          focusedWorkstationId: null,
          isSpectating: false,
          whiteboardFocused: false,
          lecturerSeated: false,
          betuahSeatPose: null,
          kostBedPose: null,
          isFocusMode: false,
          locatorOpen: false,
          hardwareModalOpen: false,
          acModalOpen: false,
          serverCiscoModalOpen: false,
          utpOpen: false,
          betuahDjModalOpen: false,
          betuahCashierModalOpen: false,
          betuahFridgeModalOpen: false,
          betuahOrderSlipModalOpen: false,
          betuahTvModalOpen: false,
          lecturerModal: null,
        }),

      pauseLab: () =>
        set({
          interactionMode: 'PAUSED',
          isFocusMode: false,
          pointerLocked: false,
          hoveredTarget: null,
          projectorModalOpen: false,
          acModalOpen: false,
          serverCiscoModalOpen: false,
          utpOpen: false,
          betuahDjModalOpen: false,
          betuahCashierModalOpen: false,
          betuahFridgeModalOpen: false,
          betuahOrderSlipModalOpen: false,
          betuahTvModalOpen: false,
          lecturerModal: null,
          chatOpen: false,
          activeEmote: null,
        }),

      focusWorkstation: (pcId, requestCableMode = false) =>
        set((s) => {
          const occupant = getRemoteWorkstationSeatOccupant(pcId);
          if (occupant) {
            return {
              betuahFoodToast: {
                text: `Kursi ${pcId} sudah diduduki ${occupant.username}, tidak bisa menimpa.`,
                seq: (s.betuahFoodToast?.seq ?? 0) + 1,
              },
            };
          }
          return {
            interactionMode: 'TRANSITIONING',
            // Operating a desk puts the player in the Lab (the engine moves them there when they were outside)
            playerInLabRoom: true,
            focusedWorkstationId: pcId,
            requestCableMode,
            isSpectating: false,
            whiteboardFocused: false,
            lecturerSeated: false,
            isFocusMode: false,
            hoveredTarget: null,
            locatorOpen: false,
            hardwareModalOpen: false,
            projectorModalOpen: false,
            acModalOpen: false,
            lecturerModal: null,
            activeEmote: null,
          };
        }),

      spectateWorkstation: (pcId) =>
        set({
          interactionMode: 'TRANSITIONING',
          playerInLabRoom: true,
          focusedWorkstationId: pcId,
          isSpectating: true,
          whiteboardFocused: false,
          lecturerSeated: false,
          isFocusMode: false,
          hoveredTarget: null,
          locatorOpen: false,
          hardwareModalOpen: false,
          projectorModalOpen: false,
          acModalOpen: false,
          lecturerModal: null,
        }),

      finishTransitionToWorkstation: () => {
        if (get().focusedWorkstationId) {
          set({ interactionMode: 'WORKSTATION' });
        }
      },

      enterFocusMode: () => {
        if (get().interactionMode === 'WORKSTATION' && get().focusedWorkstationId) {
          set({ isFocusMode: true });
        }
      },

      exitFocusMode: () => set({ isFocusMode: false }),

      leaveWorkstation: () =>
        set({
          utpOpen: false,
          requestCableMode: false,
          interactionMode: 'TRANSITIONING',
          isFocusMode: false,
          hardwareModalOpen: false,
          hoveredTarget: null,
        }),

      focusWhiteboard: () =>
        set((s) => {
          if (s.activeLocation !== 'LAB' || !s.playerInLabRoom) {
            return s;
          }
          return {
            interactionMode: 'TRANSITIONING',
            focusedWorkstationId: null,
            isSpectating: false,
            whiteboardFocused: true,
            lecturerSeated: false,
            isFocusMode: false,
            hoveredTarget: null,
            activeEmote: null,
            locatorOpen: false,
            hardwareModalOpen: false,
            projectorModalOpen: false,
            acModalOpen: false,
            lecturerModal: null,
          };
        }),

      finishTransitionToWhiteboard: () => {
        if (get().whiteboardFocused) {
          set({ interactionMode: 'WHITEBOARD' });
        }
      },

      leaveWhiteboard: () =>
        set({
          interactionMode: 'TRANSITIONING',
          whiteboardFocused: false,
          hoveredTarget: null,
        }),

      setWhiteboardTool: (tool) => set({ whiteboardTool: tool }),

      setWhiteboardColor: (color) => set({ whiteboardColor: color, whiteboardTool: 'MARKER' }),

      setWhiteboardBrushSize: (size) => set({ whiteboardBrushSize: size }),

      setProjectorModalOpen: (open) => set({ projectorModalOpen: open }),

      setProjectorPoweredOn: (on) => set({ projectorPoweredOn: on }),

      setProjectorVideo: (url, videoId) =>
        set((s) => ({
          projectorYoutubeUrl: url,
          projectorVideoId: videoId,
          projectorPoweredOn: videoId !== null ? true : s.projectorPoweredOn,
          projectorStartedAt: videoId !== null ? Date.now() : null,
        })),

      applyRemoteProjectorState: (proj) =>
        set({
          projectorPoweredOn: proj.poweredOn,
          projectorYoutubeUrl: proj.youtubeUrl ?? '',
          projectorVideoId: proj.videoId ?? null,
          projectorBrightness:
            typeof proj.brightness === 'number' && Number.isFinite(proj.brightness)
              ? proj.brightness
              : 0.95,
          projectorStartedAt: proj.videoId ? (proj.startedAt ?? Date.now()) : null,
        }),

      setProjectorMuted: (muted) =>
        set((s) => ({
          projectorMuted: muted,
          projectorVolume: !muted && s.projectorVolume === 0 ? 50 : s.projectorVolume,
        })),

      setProjectorVolume: (volume) => {
        const clamped = Math.min(100, Math.max(0, Math.round(volume)));
        set({
          projectorVolume: clamped,
          projectorMuted: clamped === 0,
        });
      },

      setProjectorBrightness: (brightness) => set({ projectorBrightness: brightness }),

      setCeilingLightsOn: (on) => set({ ceilingLightsOn: on }),

      toggleCeilingLights: () => set((s) => ({ ceilingLightsOn: !s.ceilingLightsOn })),

      setMainPowerOn: (on) => set({ mainPowerOn: on }),

      setAcPoweredOn: (on) => set({ acPoweredOn: on }),

      setAcTemperature: (temp) =>
        set({ acTemperature: Math.min(28, Math.max(16, Math.round(temp))) }),

      setAcSwingOn: (on) => set({ acSwingOn: on }),

      setAcModalOpen: (open) => set({ acModalOpen: open }),

      setGlassDoorOpen: (open) =>
        set((s) => (s.glassDoorLocked && open ? s : { glassDoorOpen: open })),

      setGlassDoorLocked: (locked) =>
        set((s) => ({
          glassDoorLocked: locked,
          glassDoorOpen: locked ? false : s.glassDoorOpen,
        })),

      setServerRackDoorOpen: (open) => set({ serverRackDoorOpen: open }),

      setLabNetworkOnline: (online) =>
        set((s) => ({
          labNetworkOnline: online,
          ciscoSwitchConfig: {
            ...s.ciscoSwitchConfig,
            ports: s.ciscoSwitchConfig.ports.map((p) =>
              p.id === 'Gi0/1' ? { ...p, adminUp: online } : p
            ),
          },
        })),

      setServerCiscoModalOpen: (open) => set({ serverCiscoModalOpen: open }),

      setCiscoSwitchConfig: (config) => set({ ciscoSwitchConfig: config }),

      updateCiscoPort: (portId, partial) =>
        set((s) => {
          const nextPorts = s.ciscoSwitchConfig.ports.map((p) =>
            p.id === portId ? { ...p, ...partial } : p
          );
          const nextVlans =
            partial.vlanId !== undefined &&
            !s.ciscoSwitchConfig.vlans.some((v) => v.id === partial.vlanId)
              ? [
                  ...s.ciscoSwitchConfig.vlans,
                  {
                    id: partial.vlanId,
                    name: `VLAN${String(partial.vlanId).padStart(4, '0')}`,
                    status: 'active' as const,
                  },
                ].sort((a, b) => a.id - b.id)
              : s.ciscoSwitchConfig.vlans;
          const nextOnline =
            portId === 'Gi0/1' && typeof partial.adminUp === 'boolean'
              ? partial.adminUp
              : s.labNetworkOnline;
          return {
            labNetworkOnline: nextOnline,
            ciscoSwitchConfig: {
              ...s.ciscoSwitchConfig,
              vlans: nextVlans,
              ports: nextPorts,
            },
          };
        }),

      addCiscoVlan: (id, name) =>
        set((s) => {
          const safeId = Math.max(2, Math.min(4094, Math.floor(id)));
          const safeName = name.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || `VLAN${safeId}`;
          const exists = s.ciscoSwitchConfig.vlans.some((v) => v.id === safeId);
          const nextVlans = exists
            ? s.ciscoSwitchConfig.vlans.map((v) =>
                v.id === safeId ? { ...v, name: safeName } : v
              )
            : [...s.ciscoSwitchConfig.vlans, { id: safeId, name: safeName, status: 'active' as const }].sort(
                (a, b) => a.id - b.id
              );
          return {
            ciscoSwitchConfig: {
              ...s.ciscoSwitchConfig,
              vlans: nextVlans,
            },
          };
        }),

      resetCiscoSwitchConfig: () =>
        set({
          labNetworkOnline: true,
          ciscoSwitchConfig: createDefaultCiscoSwitchConfig(),
        }),

      setCabinetDoorOpen: (open) => set({ cabinetDoorOpen: open }),

      pickupCabinetItem: (item) =>
        set((s) => {
          const nextTaken = { ...s.cabinetItemsTaken };
          if (s.heldCabinetItem) {
            nextTaken[s.heldCabinetItem] = false;
          }
          nextTaken[item] = true;
          return {
            heldUsbPcId: null,
            heldAcRemote: false,
            heldBetuahFood: null,
            betuahFoodBitesLeft: 0,
            heldBetuahOrderSlip: null,
            heldCabinetItem: item,
            cabinetItemsTaken: nextTaken,
          };
        }),

      returnCabinetItem: () =>
        set((s) => {
          if (!s.heldCabinetItem) return s;
          return {
            heldCabinetItem: null,
            cabinetItemsTaken: {
              ...s.cabinetItemsTaken,
              [s.heldCabinetItem]: false,
            },
          };
        }),

      consumeHeldCabinetItem: () => set({ heldCabinetItem: null }),

      pickupAcRemote: () =>
        set((s) => {
          const nextTaken = s.heldCabinetItem
            ? { ...s.cabinetItemsTaken, [s.heldCabinetItem]: false }
            : s.cabinetItemsTaken;
          return {
            heldUsbPcId: null,
            heldCabinetItem: null,
            cabinetItemsTaken: nextTaken,
            heldAcRemote: true,
            heldBetuahFood: null,
            betuahFoodBitesLeft: 0,
            heldBetuahOrderSlip: null,
          };
        }),

      returnAcRemote: () => set({ heldAcRemote: false }),

      focusLecturerSeat: () =>
        set((s) => {
          const occupant = getRemoteLecturerSeatOccupant();
          if (occupant) {
            return {
              betuahFoodToast: {
                text: `Kursi Dosen sudah diduduki ${occupant.username}, tidak bisa duduk di situ.`,
                seq: (s.betuahFoodToast?.seq ?? 0) + 1,
              },
            };
          }
          return {
            interactionMode: 'TRANSITIONING',
            focusedWorkstationId: null,
            isSpectating: false,
            whiteboardFocused: false,
            lecturerSeated: true,
            isFocusMode: false,
            hoveredTarget: null,
            locatorOpen: false,
            hardwareModalOpen: false,
            projectorModalOpen: false,
            acModalOpen: false,
            lecturerModal: null,
          };
        }),

      finishTransitionToLecturerSeat: () => {
        if (get().lecturerSeated) {
          set({ interactionMode: 'LECTURER_SEAT' });
        }
      },

      leaveLecturerSeat: () =>
        set({
          interactionMode: 'TRANSITIONING',
          lecturerSeated: false,
          lecturerModal: null,
          hoveredTarget: null,
        }),

      setLecturerModal: (modal) => set({ lecturerModal: modal }),

      setActiveAnnouncement: (ann) => set({ activeAnnouncement: ann }),

      setSharedPartitionChallenge: (challenge) => set({ sharedPartitionChallenge: challenge }),

      setPartitionCompleted: (pcId, completed) =>
        set((s) => ({
          partitionCompletedByPc: {
            ...s.partitionCompletedByPc,
            [pcId]: completed,
          },
        })),

      applyRemoteRoomEnvironment: (env) =>
        set((s) => {
          const nextClubLocked =
            typeof env.betuahClubDoorLocked === 'boolean'
              ? env.betuahClubDoorLocked
              : s.betuahClubDoorLocked;
          const nextClubOpen = nextClubLocked
            ? false
            : typeof env.betuahClubDoorOpen === 'boolean'
              ? env.betuahClubDoorOpen
              : s.betuahClubDoorOpen;
          const chCount = BETUAH_TV_CHANNELS.length;
          const nextTvChannel =
            typeof env.betuahTvChannelIndex === 'number' && Number.isFinite(env.betuahTvChannelIndex)
              ? ((Math.round(env.betuahTvChannelIndex) % chCount) + chCount) % chCount
              : s.betuahTvChannelIndex;

          return {
            ...(typeof env.mainPowerOn === 'boolean' ? { mainPowerOn: env.mainPowerOn } : {}),
            ...(typeof env.ceilingLightsOn === 'boolean'
              ? { ceilingLightsOn: env.ceilingLightsOn }
              : {}),
            ...(typeof env.acPoweredOn === 'boolean' ? { acPoweredOn: env.acPoweredOn } : {}),
            ...(typeof env.acTemperature === 'number'
              ? { acTemperature: Math.min(28, Math.max(16, Math.round(env.acTemperature))) }
              : {}),
            ...(typeof env.acSwingOn === 'boolean' ? { acSwingOn: env.acSwingOn } : {}),
            ...(typeof env.glassDoorOpen === 'boolean' ? { glassDoorOpen: env.glassDoorOpen } : {}),
            ...(typeof env.glassDoorLocked === 'boolean'
              ? { glassDoorLocked: env.glassDoorLocked }
              : {}),
            ...(typeof env.serverRackDoorOpen === 'boolean'
              ? { serverRackDoorOpen: env.serverRackDoorOpen }
              : {}),
            ...(typeof env.labNetworkOnline === 'boolean'
              ? { labNetworkOnline: env.labNetworkOnline }
              : {}),
            ...(typeof env.cabinetDoorOpen === 'boolean'
              ? { cabinetDoorOpen: env.cabinetDoorOpen }
              : {}),
            ...(env.cabinetItemsTaken
              ? { cabinetItemsTaken: { ...s.cabinetItemsTaken, ...env.cabinetItemsTaken } }
              : {}),
            ...(typeof env.betuahWcDoorOpen === 'boolean'
              ? { betuahWcDoorOpen: env.betuahWcDoorOpen }
              : {}),
            ...(Array.isArray(env.courtyardWcDoorsOpen) && env.courtyardWcDoorsOpen.length === 4
              ? {
                  courtyardWcDoorsOpen: [
                    Boolean(env.courtyardWcDoorsOpen[0]),
                    Boolean(env.courtyardWcDoorsOpen[1]),
                    Boolean(env.courtyardWcDoorsOpen[2]),
                    Boolean(env.courtyardWcDoorsOpen[3]),
                  ] as [boolean, boolean, boolean, boolean],
                }
              : {}),
            ...(typeof env.betuahClubDoorLocked === 'boolean' ||
            typeof env.betuahClubDoorOpen === 'boolean'
              ? {
                  betuahClubDoorLocked: nextClubLocked,
                  betuahClubDoorOpen: nextClubOpen,
                }
              : {}),
            ...(typeof env.betuahClubTrackId === 'string'
              ? { betuahClubTrackId: env.betuahClubTrackId }
              : {}),
            ...(env.betuahClubTrackSrc === null || typeof env.betuahClubTrackSrc === 'string'
              ? { betuahClubTrackSrc: env.betuahClubTrackSrc }
              : {}),
            ...(typeof env.betuahClubTrackTitle === 'string'
              ? { betuahClubTrackTitle: env.betuahClubTrackTitle }
              : {}),
            ...(typeof env.betuahClubMusicPlaying === 'boolean'
              ? { betuahClubMusicPlaying: env.betuahClubMusicPlaying }
              : {}),
            ...(typeof env.betuahClubTrackStartedAt === 'number' &&
            Number.isFinite(env.betuahClubTrackStartedAt)
              ? { betuahClubTrackStartedAt: env.betuahClubTrackStartedAt }
              : {}),
            ...(typeof env.betuahTvPoweredOn === 'boolean'
              ? { betuahTvPoweredOn: env.betuahTvPoweredOn }
              : {}),
            ...(typeof env.betuahTvChannelIndex === 'number'
              ? { betuahTvChannelIndex: nextTvChannel }
              : {}),
            ...(env.betuahTvMode === 'CHANNEL' ||
            env.betuahTvMode === 'YOUTUBE' ||
            env.betuahTvMode === 'VIDEO'
              ? {
                  betuahTvMode:
                    env.betuahTvMode === 'VIDEO' && !sanitizeDirectVideoUrl(env.betuahTvVideoSrc ?? '')
                      ? s.betuahTvMode
                      : env.betuahTvMode,
                }
              : {}),
            ...(typeof env.betuahTvMediaUrl === 'string'
              ? { betuahTvMediaUrl: env.betuahTvMediaUrl.slice(0, 2048) }
              : {}),
            ...(env.betuahTvMediaId !== undefined
              ? { betuahTvMediaId: env.betuahTvMediaId }
              : {}),
            ...(env.betuahTvVideoSrc !== undefined
              ? {
                  betuahTvVideoSrc:
                    env.betuahTvVideoSrc === null
                      ? null
                      : sanitizeDirectVideoUrl(env.betuahTvVideoSrc) ?? s.betuahTvVideoSrc,
                }
              : {}),
            ...(typeof env.betuahTvMediaTitle === 'string'
              ? { betuahTvMediaTitle: env.betuahTvMediaTitle.slice(0, 80) }
              : {}),
            ...(env.betuahTvStartedAt !== undefined
              ? { betuahTvStartedAt: env.betuahTvStartedAt }
              : {}),
            ...(env.betuahFansOn
              ? { betuahFansOn: { ...s.betuahFansOn, ...env.betuahFansOn } }
              : {}),
          };
        }),

      finishTransitionToRoaming: () =>
        set({
          interactionMode: 'ROAMING',
          focusedWorkstationId: null,
          isSpectating: false,
          whiteboardFocused: false,
          lecturerSeated: false,
          betuahSeatPose: null,
          kostBedPose: null,
          lecturerModal: null,
          isFocusMode: false,
          hardwareModalOpen: false,
          acModalOpen: false,
        }),

      setPointerLocked: (locked) => set({ pointerLocked: locked }),

      setHoveredTarget: (target) => {
        const prev = get().hoveredTarget;
        if (
          prev?.pcId === target?.pcId &&
          prev?.part === target?.part &&
          prev?.actionHint === target?.actionHint
        ) {
          return;
        }
        set({ hoveredTarget: target });
      },

      setLocatorOpen: (open) =>
        set((s) => {
          if (open && (s.interactionMode === 'START' || s.activeLocation !== 'LAB' || !s.playerInLabRoom)) {
            return s.locatorOpen ? { locatorOpen: false } : s;
          }
          return { locatorOpen: open };
        }),

      setHardwareModalOpen: (open) => set({ hardwareModalOpen: open }),

      requestApproachWorkstation: (pcId) =>
        set((s) => ({
          interactionMode: 'ROAMING',
          playerInLabRoom: true,
          focusedWorkstationId: null,
          isSpectating: false,
          isFocusMode: false,
          locatorOpen: false,
          hardwareModalOpen: false,
          teleportRequest: { pcId, seq: (s.teleportRequest?.seq ?? 0) + 1 },
        })),

      teleportToLocation: (target) =>
        set((s) => ({
          activeLocation: target,
          playerInLabRoom: false,
          locationChangeSeq: s.locationChangeSeq + 1,
          nearExitPortal: false,
          betuahFloor: 1,
          betuahInClub: false,
          betuahDjModalOpen: false,
          betuahSeatPose: null,
          kostBedPose: null,
          interactionMode: 'ROAMING',
          focusedWorkstationId: null,
          isSpectating: false,
          isFocusMode: false,
          locatorOpen: false,
          hardwareModalOpen: false,
          lecturerModal: null,
          projectorModalOpen: false,
          hoveredTarget: null,
        })),

      setActiveLocationZone: (zone) =>
        set((s) => {
          if (s.activeLocation === zone) return s;
          return {
            activeLocation: zone,
            ...(zone === 'LAB'
              ? { betuahFloor: 1 as const, betuahInClub: false, betuahDjModalOpen: false }
              : { playerInLabRoom: false, locatorOpen: false }),
          };
        }),

      setPlayerInLabRoom: (inRoom) =>
        set((s) => {
          if (s.playerInLabRoom === inRoom && (inRoom || !s.locatorOpen)) {
            return s;
          }
          return {
            playerInLabRoom: inRoom,
            ...(inRoom ? {} : { locatorOpen: false }),
          };
        }),

      setPerfStatsOpen: (open) =>
        set((s) => (s.perfStatsOpen === open ? s : { perfStatsOpen: open })),

      togglePerfStatsOpen: () =>
        set((s) => ({ perfStatsOpen: !s.perfStatsOpen })),

      setNearExitPortal: (near) =>
        set((s) => (s.nearExitPortal === near ? s : { nearExitPortal: near })),

      setBetuahFloor: (floor) =>
        set((s) => (s.betuahFloor === floor ? s : { betuahFloor: floor })),

      setBetuahWcDoorOpen: (open) => set({ betuahWcDoorOpen: open }),

      toggleCourtyardWcDoor: (index) =>
        set((s) => {
          const next: [boolean, boolean, boolean, boolean] = [...s.courtyardWcDoorsOpen];
          next[index] = !next[index];
          return { courtyardWcDoorsOpen: next };
        }),

      setCourtyardWcDoorOpen: (index, open) =>
        set((s) => {
          if (s.courtyardWcDoorsOpen[index] === open) return s;
          const next: [boolean, boolean, boolean, boolean] = [...s.courtyardWcDoorsOpen];
          next[index] = open;
          return { courtyardWcDoorsOpen: next };
        }),

      setBetuahClubDoorState: (locked, open) =>
        set({ betuahClubDoorLocked: locked, betuahClubDoorOpen: locked ? false : open }),

      setBetuahInClub: (inClub) =>
        set((s) => (s.betuahInClub === inClub ? s : { betuahInClub: inClub })),

      setBetuahDjModalOpen: (open) => set({ betuahDjModalOpen: open }),

      setBetuahClubTrack: (track) =>
        set({
          betuahClubTrackId: track.id,
          betuahClubTrackSrc: track.src,
          betuahClubTrackTitle: track.title,
          betuahClubTrackStartedAt: track.startedAt,
          betuahClubMusicPlaying: track.playing ?? true,
        }),

      setBetuahClubMusicPlaying: (playing, startedAt) =>
        set({
          betuahClubMusicPlaying: playing,
          ...(typeof startedAt === 'number' ? { betuahClubTrackStartedAt: startedAt } : {}),
        }),

      setBetuahTvPoweredOn: (on) => set({ betuahTvPoweredOn: on }),

      toggleBetuahTvPower: () => set((s) => ({ betuahTvPoweredOn: !s.betuahTvPoweredOn })),

      nextBetuahTvChannel: () =>
        set((s) => ({
          betuahTvPoweredOn: true,
          betuahTvMode: 'CHANNEL',
          betuahTvChannelIndex: (s.betuahTvChannelIndex + 1) % BETUAH_TV_CHANNELS.length,
        })),

      prevBetuahTvChannel: () =>
        set((s) => ({
          betuahTvPoweredOn: true,
          betuahTvMode: 'CHANNEL',
          betuahTvChannelIndex:
            (s.betuahTvChannelIndex - 1 + BETUAH_TV_CHANNELS.length) % BETUAH_TV_CHANNELS.length,
        })),

      selectBetuahTvChannel: (index) =>
        set({
          betuahTvPoweredOn: true,
          betuahTvMode: 'CHANNEL',
          betuahTvChannelIndex:
            ((Math.round(index) % BETUAH_TV_CHANNELS.length) + BETUAH_TV_CHANNELS.length) %
            BETUAH_TV_CHANNELS.length,
        }),

      setBetuahTvMuted: (muted) => set({ betuahTvMuted: muted }),

      setBetuahTvVolume: (volume) =>
        set((s) => {
          const clamped = Math.max(0, Math.min(100, Math.round(volume)));
          return {
            betuahTvVolume: clamped,
            betuahTvMuted: clamped === 0 ? true : s.betuahTvMuted && clamped > 0 ? false : s.betuahTvMuted,
          };
        }),

      setBetuahTvModalOpen: (open) => set({ betuahTvModalOpen: open }),

      setBetuahTvYoutubeMedia: (url, mediaId, title = '') =>
        set({
          betuahTvPoweredOn: true,
          betuahTvMode: 'YOUTUBE',
          betuahTvMediaUrl: url.trim(),
          betuahTvMediaId: mediaId,
          betuahTvMediaTitle: title.trim() || 'YouTube / Kick',
          betuahTvStartedAt: Date.now(),
        }),

      setBetuahTvVideoMedia: (src, title = '') =>
        set({
          betuahTvPoweredOn: true,
          betuahTvMode: 'VIDEO',
          betuahTvVideoSrc: src,
          betuahTvMediaTitle: title.trim() || 'Video TV',
          betuahTvStartedAt: Date.now(),
        }),

      toggleBetuahFan: (fanId) =>
        set((s) => ({
          betuahFansOn: {
            ...s.betuahFansOn,
            [fanId]: !(s.betuahFansOn[fanId] ?? true),
          },
        })),

      setBetuahFanOn: (fanId, on) =>
        set((s) =>
          s.betuahFansOn[fanId] === on
            ? s
            : { betuahFansOn: { ...s.betuahFansOn, [fanId]: on } }
        ),

      sitAtBetuahChair: (pose) =>
        set((s) => {
          const occupant = getRemoteBetuahSeatOccupant(pose);
          if (occupant) {
            return {
              betuahFoodToast: {
                text: `Kursi sudah diduduki ${occupant.username}, silakan pilih kursi lain.`,
                seq: (s.betuahFoodToast?.seq ?? 0) + 1,
              },
            };
          }
          return {
            interactionMode: 'TRANSITIONING',
            focusedWorkstationId: null,
            isSpectating: false,
            whiteboardFocused: false,
            lecturerSeated: false,
            betuahSeatPose: pose,
            kostBedPose: null,
            betuahFloor: pose.floor,
            isFocusMode: false,
            hoveredTarget: null,
            locatorOpen: false,
            hardwareModalOpen: false,
            projectorModalOpen: false,
            acModalOpen: false,
            lecturerModal: null,
          };
        }),

      finishTransitionToBetuahSeat: () => {
        if (get().betuahSeatPose !== null) {
          set({ interactionMode: 'BETUAH_SEAT' });
        }
      },

      leaveBetuahSeat: () =>
        set({
          interactionMode: 'TRANSITIONING',
          betuahSeatPose: null,
          hoveredTarget: null,
        }),

      lieOnKostBed: (pose) =>
        set({
          interactionMode: 'TRANSITIONING',
          focusedWorkstationId: null,
          isSpectating: false,
          whiteboardFocused: false,
          lecturerSeated: false,
          betuahSeatPose: null,
          kostBedPose: pose,
          isFocusMode: false,
          hoveredTarget: null,
          activeEmote: null,
          locatorOpen: false,
          hardwareModalOpen: false,
          projectorModalOpen: false,
          acModalOpen: false,
          serverCiscoModalOpen: false,
          utpOpen: false,
          betuahDjModalOpen: false,
          betuahCashierModalOpen: false,
          betuahFridgeModalOpen: false,
          betuahOrderSlipModalOpen: false,
          betuahTvModalOpen: false,
          lecturerModal: null,
        }),

      finishTransitionToKostSleep: () => {
        if (get().kostBedPose !== null) {
          set({ interactionMode: 'KOST_SLEEP' });
        }
      },

      leaveKostBed: () =>
        set({
          interactionMode: 'TRANSITIONING',
          kostBedPose: null,
          hoveredTarget: null,
        }),

      notifySeatBlocked: (message) =>
        set((s) => ({
          betuahFoodToast: {
            text: message,
            seq: (s.betuahFoodToast?.seq ?? 0) + 1,
          },
        })),

      setBetuahCashierModalOpen: (open) => set({ betuahCashierModalOpen: open }),

      setBetuahFridgeModalOpen: (open) => set({ betuahFridgeModalOpen: open }),

      setBetuahOrderSlipModalOpen: (open) => set({ betuahOrderSlipModalOpen: open }),

      pickupBetuahOrderSlip: (defaultName = '', defaultTableNumber = 1, openModal = true) =>
        set((s) => {
          const nextTaken = s.heldCabinetItem
            ? { ...s.cabinetItemsTaken, [s.heldCabinetItem]: false }
            : s.cabinetItemsTaken;
          const validTable = getBetuahTableByNumber(defaultTableNumber)
            ? defaultTableNumber
            : BETUAH_NUMBERED_TABLES[0].number;
          const nextSlip: BetuahOrderSlipDraft = s.heldBetuahOrderSlip
            ? {
                ...s.heldBetuahOrderSlip,
                customerName: s.heldBetuahOrderSlip.customerName || defaultName.trim(),
              }
            : {
                customerName: defaultName.trim(),
                tableNumber: validTable,
                items: {},
                note: '',
                filled: false,
              };
          const seq = (s.betuahFoodToast?.seq ?? 0) + 1;
          return {
            betuahCashierModalOpen: false,
            betuahFridgeModalOpen: false,
            betuahOrderSlipModalOpen: openModal,
            heldBetuahOrderSlip: nextSlip,
            heldBetuahFood: null,
            betuahFoodBitesLeft: 0,
            heldUsbPcId: null,
            heldCabinetItem: null,
            heldAcRemote: false,
            cabinetItemsTaken: nextTaken,
            betuahFoodToast: {
              text: 'Kertas nota pesanan diambil! Isi nama, no. meja & menu lalu serahkan ke Kasir.',
              seq,
            },
          };
        }),

      saveBetuahOrderSlipDraft: (draft) =>
        set((s) => {
          const sanitizedItems: Partial<Record<BetuahFoodItemId, number>> = {};
          let totalQty = 0;
          for (const [key, rawQty] of Object.entries(draft.items)) {
            const qty = Math.max(0, Math.min(6, Math.floor(Number(rawQty) || 0)));
            if (qty > 0 && getBetuahMenuItem(key as BetuahFoodItemId)) {
              sanitizedItems[key as BetuahFoodItemId] = qty;
              totalQty += qty;
            }
          }
          const table =
            getBetuahTableByNumber(draft.tableNumber) ?? BETUAH_NUMBERED_TABLES[0];
          const customerName = draft.customerName.trim().slice(0, 32);
          const note = draft.note.trim().slice(0, 60);
          const filled = totalQty > 0;
          const seq = (s.betuahFoodToast?.seq ?? 0) + 1;
          return {
            betuahOrderSlipModalOpen: false,
            heldBetuahOrderSlip: {
              customerName,
              tableNumber: table.number,
              items: sanitizedItems,
              note,
              filled,
            },
            betuahFoodToast: {
              text: filled
                ? `Catatan pesanan (${totalQty} item) untuk ${table.label} ditulis! Serahkan kertas ke Kasir.`
                : 'Kertas pesanan disimpan di tangan. Tekan F untuk menulis menu.',
              seq,
            },
          };
        }),

      discardBetuahOrderSlip: () =>
        set((s) => ({
          heldBetuahOrderSlip: null,
          betuahOrderSlipModalOpen: false,
          betuahFoodToast: s.heldBetuahOrderSlip
            ? {
                text: 'Kertas nota pesanan dikembalikan ke meja kasir.',
                seq: (s.betuahFoodToast?.seq ?? 0) + 1,
              }
            : s.betuahFoodToast,
        })),

      submitBetuahOrderSlipToCashier: (draftOverride) => {
        const s = get();
        const source = draftOverride ?? s.heldBetuahOrderSlip;
        if (!source) return null;

        const normalizedItems: Array<{ item: BetuahFoodItemId; qty: number }> = [];
        let totalQty = 0;
        for (const [key, rawQty] of Object.entries(source.items)) {
          const qty = Math.max(0, Math.min(6, Math.floor(Number(rawQty) || 0)));
          if (qty > 0 && getBetuahMenuItem(key as BetuahFoodItemId)) {
            normalizedItems.push({ item: key as BetuahFoodItemId, qty });
            totalQty += qty;
          }
        }
        if (totalQty <= 0) {
          set({
            betuahOrderSlipModalOpen: true,
            betuahFoodToast: {
              text: 'Isi minimal 1 menu di kertas pesanan sebelum menyerahkan ke kasir.',
              seq: (s.betuahFoodToast?.seq ?? 0) + 1,
            },
          });
          return null;
        }

        const table =
          getBetuahTableByNumber(source.tableNumber) ?? BETUAH_NUMBERED_TABLES[0];
        const customerName = source.customerName.trim().slice(0, 32) || 'Pelanggan';
        const note = source.note.trim().slice(0, 60);
        const now = Date.now();
        const prepMs = computeBetuahOrderPrepMs(totalQty);
        const order: PendingBetuahTableOrder = {
          id: `order-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          customerName,
          tableNumber: table.number,
          floor: table.floor,
          items: normalizedItems,
          note,
          orderedAt: now,
          deliverAt: now + prepMs,
        };
        const prepSec = Math.round(prepMs / 1000);
        set((curr) => ({
          heldBetuahOrderSlip: null,
          betuahOrderSlipModalOpen: false,
          betuahCashierModalOpen: false,
          pendingBetuahOrders: [...curr.pendingBetuahOrders, order].slice(-8),
          betuahFoodToast: {
            text: `Nota diterima kasir! Pesanan atas nama ${customerName} (${table.label} L${table.floor}) dimasak, tiba ~${prepSec} detik.`,
            seq: (curr.betuahFoodToast?.seq ?? 0) + 1,
          },
        }));
        return order;
      },

      deliverDueBetuahOrders: (nowMs = Date.now()) => {
        const s = get();
        if (s.pendingBetuahOrders.length === 0) return [];
        const due = s.pendingBetuahOrders.filter((o) => nowMs >= o.deliverAt);
        if (due.length === 0) return [];
        const remaining = s.pendingBetuahOrders.filter((o) => nowMs < o.deliverAt);
        const spawned: PlacedBetuahFoodItem[] = [];

        for (const order of due) {
          const table =
            getBetuahTableByNumber(order.tableNumber) ?? BETUAH_NUMBERED_TABLES[0];
          const flatItems: BetuahFoodItemId[] = [];
          for (const line of order.items) {
            for (let i = 0; i < line.qty; i++) {
              if (flatItems.length < 12) flatItems.push(line.item);
            }
          }
          const count = flatItems.length;
          const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(count))));
          const rows = Math.max(1, Math.ceil(count / cols));
          const maxOffsetX = Math.max(0.14, table.width * 0.3);
          const maxOffsetZ = Math.max(0.14, table.depth * 0.3);
          const stepX = cols > 1 ? Math.min(0.24, (maxOffsetX * 2) / (cols - 1)) : 0;
          const stepZ = rows > 1 ? Math.min(0.24, (maxOffsetZ * 2) / (rows - 1)) : 0;

          flatItems.forEach((itemId, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const ox = cols > 1 ? (col - (cols - 1) / 2) * stepX : 0;
            const oz = rows > 1 ? (row - (rows - 1) / 2) * stepZ : 0;
            const spec = getBetuahMenuItem(itemId);
            spawned.push({
              id: `dlv-${order.id}-${idx}`,
              item: itemId,
              x: Number((table.x + ox).toFixed(3)),
              y: Number(table.y.toFixed(3)),
              z: Number((table.z + oz).toFixed(3)),
              yaw: Number(((idx * 0.45) % (Math.PI * 2)).toFixed(3)),
              bitesLeft: spec?.bites ?? 4,
            });
          });
        }

        const latest = due[due.length - 1];
        const latestTable =
          getBetuahTableByNumber(latest.tableNumber) ?? BETUAH_NUMBERED_TABLES[0];
        set((curr) => ({
          pendingBetuahOrders: remaining,
          placedBetuahFoods: [...curr.placedBetuahFoods, ...spawned].slice(-24),
          betuahFoodToast: {
            text: `Pesanan atas nama ${latest.customerName} sudah tiba di ${latestTable.label} (L${latestTable.floor})! Selamat makan.`,
            seq: (curr.betuahFoodToast?.seq ?? 0) + 1,
          },
        }));
        return due;
      },

      orderBetuahFood: (item) =>
        set((s) => {
          const spec = getBetuahMenuItem(item);
          const nextTaken = s.heldCabinetItem
            ? { ...s.cabinetItemsTaken, [s.heldCabinetItem]: false }
            : s.cabinetItemsTaken;
          const seq = (s.betuahFoodToast?.seq ?? 0) + 1;
          return {
            betuahCashierModalOpen: false,
            betuahFridgeModalOpen: false,
            betuahOrderSlipModalOpen: false,
            heldBetuahOrderSlip: null,
            heldBetuahFood: item,
            betuahFoodBitesLeft: spec?.bites ?? 4,
            betuahFoodToast: {
              text: `${spec?.name ?? 'Pesanan'} siap! Tekan F untuk ${spec?.isDrink ? 'minum' : 'makan'} atau taruh di meja.`,
              seq,
            },
            heldUsbPcId: null,
            heldCabinetItem: null,
            heldAcRemote: false,
            cabinetItemsTaken: nextTaken,
          };
        }),

      takeFridgeDrink: (item) =>
        set((s) => {
          const spec = getBetuahMenuItem(item);
          const nextTaken = s.heldCabinetItem
            ? { ...s.cabinetItemsTaken, [s.heldCabinetItem]: false }
            : s.cabinetItemsTaken;
          const seq = (s.betuahFoodToast?.seq ?? 0) + 1;
          return {
            betuahFridgeModalOpen: false,
            betuahCashierModalOpen: false,
            betuahOrderSlipModalOpen: false,
            heldBetuahOrderSlip: null,
            heldBetuahFood: item,
            betuahFoodBitesLeft: spec?.bites ?? 4,
            betuahFoodToast: {
              text: `Mengambil ${spec?.name ?? 'minuman dingin'} dari kulkas Betuah.`,
              seq,
            },
            heldUsbPcId: null,
            heldCabinetItem: null,
            heldAcRemote: false,
            cabinetItemsTaken: nextTaken,
          };
        }),

      consumeBetuahFoodBite: () =>
        set((s) => {
          if (!s.heldBetuahFood) return s;
          const spec = getBetuahMenuItem(s.heldBetuahFood);
          const nextBites = Math.max(0, s.betuahFoodBitesLeft - 1);
          const seq = (s.betuahFoodToast?.seq ?? 0) + 1;
          const healedHealth = s.playerWasted
            ? s.playerHealth
            : Math.min(s.playerMaxHealth, s.playerHealth + 10);
          if (nextBites <= 0) {
            return {
              heldBetuahFood: null,
              betuahFoodBitesLeft: 0,
              playerHealth: healedHealth,
              betuahFoodToast: {
                text: spec?.isDrink
                  ? `${spec.shortLabel} habis! Segar kembali.`
                  : `${spec?.shortLabel ?? 'Makanan'} habis! Kenyang & siap lanjut praktikum.`,
                seq,
              },
            };
          }
          return {
            betuahFoodBitesLeft: nextBites,
            playerHealth: healedHealth,
            betuahFoodToast: {
              text: spec?.isDrink
                ? `Meneguk ${spec.shortLabel} dingin (${nextBites}/${spec.bites})`
                : `Menyantap ${spec?.shortLabel ?? 'makanan'} (${nextBites}/${spec?.bites ?? 4})`,
              seq,
            },
          };
        }),

      eatPlacedBetuahFood: (placedId) =>
        set((s) => {
          const target = s.placedBetuahFoods.find((p) => p.id === placedId);
          if (!target) return s;
          const spec = getBetuahMenuItem(target.item);
          const nextBites = Math.max(0, (target.bitesLeft ?? spec?.bites ?? 4) - 1);
          const seq = (s.betuahFoodToast?.seq ?? 0) + 1;
          const healedHealth = s.playerWasted
            ? s.playerHealth
            : Math.min(s.playerMaxHealth, s.playerHealth + 10);
          if (nextBites <= 0) {
            return {
              placedBetuahFoods: s.placedBetuahFoods.filter((p) => p.id !== placedId),
              playerHealth: healedHealth,
              betuahFoodToast: {
                text: spec?.isDrink
                  ? `${spec.shortLabel} di meja habis! Segar kembali.`
                  : `${spec?.shortLabel ?? 'Makanan'} di meja habis! Kenyang & siap lanjut praktikum.`,
                seq,
              },
            };
          }
          return {
            placedBetuahFoods: s.placedBetuahFoods.map((p) =>
              p.id === placedId ? { ...p, bitesLeft: nextBites } : p
            ),
            playerHealth: healedHealth,
            betuahFoodToast: {
              text: spec?.isDrink
                ? `Minum ${spec.shortLabel} di meja (${nextBites}/${spec.bites})`
                : `Makan ${spec?.shortLabel ?? 'makanan'} di meja (${nextBites}/${spec?.bites ?? 4})`,
              seq,
            },
          };
        }),

      clearHeldBetuahFood: () => set({ heldBetuahFood: null, betuahFoodBitesLeft: 0 }),

      clearBetuahFoodToast: () => set({ betuahFoodToast: null }),
      showStatusToast: (message) =>
        set((s) => ({
          betuahFoodToast: {
            text: message,
            seq: (s.betuahFoodToast?.seq ?? 0) + 1,
          },
        })),
      setSceneLoadProgress: (progress) => set({ sceneLoadProgress: progress }),
      setHitsRadioStation: (station) =>
        set({ hitsRadioStation: ((Math.floor(station) % 4) + 4) % 4 }),
      cycleHitsRadioStation: () => {
        const next = (get().hitsRadioStation + 1) % 4;
        set({ hitsRadioStation: next });
        return next;
      },

      placeHeldBetuahFood: (pose) =>
        set((s) => {
          if (!s.heldBetuahFood) return s;
          const spec = getBetuahMenuItem(s.heldBetuahFood);
          const entry: PlacedBetuahFoodItem = {
            id: `food-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            item: s.heldBetuahFood,
            x: pose.x,
            y: pose.y,
            z: pose.z,
            yaw: pose.yaw,
            bitesLeft: Math.max(1, s.betuahFoodBitesLeft || spec?.bites || 4),
          };
          const seq = (s.betuahFoodToast?.seq ?? 0) + 1;
          return {
            heldBetuahFood: null,
            betuahFoodBitesLeft: 0,
            placedBetuahFoods: [...s.placedBetuahFoods, entry].slice(-24),
            betuahFoodToast: {
              text: `${spec?.shortLabel ?? 'Pesanan'} ditaruh di meja. Klik lagi untuk makan/minum di tempat!`,
              seq,
            },
          };
        }),

      addPlacedBetuahFood: (entry) =>
        set((s) => ({
          placedBetuahFoods: [...s.placedBetuahFoods, entry].slice(-24),
        })),

      pickupUsb: (pcId) =>
        set((s) => {
          const nextTaken = s.heldCabinetItem
            ? { ...s.cabinetItemsTaken, [s.heldCabinetItem]: false }
            : s.cabinetItemsTaken;
          return {
            heldUsbPcId: pcId,
            heldCabinetItem: null,
            heldAcRemote: false,
            heldBetuahFood: null,
            betuahFoodBitesLeft: 0,
            heldBetuahOrderSlip: null,
            cabinetItemsTaken: nextTaken,
          };
        }),

      clearHeldUsb: () => set({ heldUsbPcId: null }),

      setMobilePcKeyboardOpen: (open) => set({ mobilePcKeyboardOpen: open }),

      setChatOpen: (open) => set({ chatOpen: open }),

      toggleChat: () => set((s) => ({ chatOpen: !s.chatOpen })),

      setActiveEmote: (emote) => set({ activeEmote: emote }),

      toggleEmote: (emote) =>
        set((s) => ({ activeEmote: s.activeEmote === emote ? null : emote })),

      setRidingMotorcycle: (ridingMotorcycle) => set({ ridingMotorcycle }),

      requestDismountMotorcycle: () =>
        set((s) => ({ dismountMotorcycleSeq: s.dismountMotorcycleSeq + 1 })),

      requestRepairCar: () =>
        set((s) => ({ repairCarSeq: s.repairCarSeq + 1 })),

      applyPlayerDamage: (amount, cause) =>
        set((s) => {
          if (s.playerWasted || s.interactionMode === 'START' || !Number.isFinite(amount) || amount <= 0) {
            return s;
          }
          const dmg = Math.max(1, Math.round(amount));
          const nextHp = Math.max(0, s.playerHealth - dmg);
          const nextFlashSeq = s.playerDamageFlashSeq + 1;
          if (nextHp <= 0) {
            return {
              playerHealth: 0,
              playerDamageFlashSeq: nextFlashSeq,
              lastDamageAmount: dmg,
              playerWasted: true,
              playerWastedCause: cause ?? 'Tertabrak kendaraan',
              activeEmote: null,
              hoveredTarget: null,
              locatorOpen: false,
              chatOpen: false,
              acModalOpen: false,
              serverCiscoModalOpen: false,
              utpOpen: false,
              projectorModalOpen: false,
              betuahCashierModalOpen: false,
              betuahFridgeModalOpen: false,
              betuahOrderSlipModalOpen: false,
              betuahTvModalOpen: false,
              betuahDjModalOpen: false,
              lecturerModal: null,
              kostBedPose: null,
              interactionMode: 'ROAMING',
            };
          }
          return {
            playerHealth: nextHp,
            playerDamageFlashSeq: nextFlashSeq,
            lastDamageAmount: dmg,
          };
        }),

      healPlayer: (amount) =>
        set((s) => {
          if (s.playerWasted || !Number.isFinite(amount) || amount <= 0) return s;
          const nextHp = Math.min(s.playerMaxHealth, Math.round(s.playerHealth + amount));
          return nextHp === s.playerHealth ? s : { playerHealth: nextHp };
        }),

      respawnPlayerAtInitialSpawn: () =>
        set((s) => ({
          playerHealth: PLAYER_MAX_HEALTH,
          playerMaxHealth: PLAYER_MAX_HEALTH,
          playerWasted: false,
          playerWastedCause: null,
          lastDamageAmount: 0,
          activeLocation: 'LAB',
          playerInLabRoom: WORLD_SPAWN_IN_LAB_ROOM,
          betuahInClub: false,
          betuahFloor: 1,
          betuahSeatPose: null,
          kostBedPose: null,
          nearExitPortal: false,
          ridingMotorcycle: null,
          activeEmote: null,
          hoveredTarget: null,
          interactionMode: 'ROAMING',
          playerRespawnSeq: s.playerRespawnSeq + 1,
        })),

      recordMeleeHitFeedback: (targetName, damage, combo) =>
        set((s) => ({
          meleeHitFeedback: {
            targetName,
            damage: Math.max(1, Math.round(damage)),
            combo,
            seq: (s.meleeHitFeedback?.seq ?? 0) + 1,
          },
        })),

      showNpcDialog: (dialog) =>
        set((s) => ({
          activeNpcDialog: {
            ...dialog,
            seq: (s.activeNpcDialog?.seq ?? 0) + 1,
          },
        })),

      clearNpcDialog: () =>
        set((s) => (s.activeNpcDialog === null ? s : { activeNpcDialog: null })),

      setCameraMode: (mode) => set((s) => (s.cameraMode === mode ? s : { cameraMode: mode })),

      toggleCameraMode: () =>
        set((s) => ({ cameraMode: s.cameraMode === 'FPS' ? 'TPP' : 'FPS' })),

      adjustTppDistance: (delta) =>
        set((s) => {
          const raw = s.tppDistance + delta;
          const clamped = Math.round(Math.max(TPP_DISTANCE_MIN, Math.min(TPP_DISTANCE_MAX, raw)) * 100) / 100;
          return clamped === s.tppDistance ? s : { tppDistance: clamped };
        }),

      updateSettings: (partial) =>
        set((s) => {
          const nextPartial: Partial<LabSettings> = { ...partial };
          if (typeof nextPartial.voiceVolume === 'number' && Number.isFinite(nextPartial.voiceVolume)) {
            nextPartial.voiceVolume = Math.max(0, Math.min(1, nextPartial.voiceVolume));
          }
          if (typeof nextPartial.tppDistance === 'number' && Number.isFinite(nextPartial.tppDistance)) {
            nextPartial.tppDistance = Math.max(
              TPP_DISTANCE_MIN,
              Math.min(TPP_DISTANCE_MAX, nextPartial.tppDistance)
            );
          }
          if (typeof nextPartial.tppHeight === 'number' && Number.isFinite(nextPartial.tppHeight)) {
            nextPartial.tppHeight = Math.max(
              TPP_HEIGHT_MIN,
              Math.min(TPP_HEIGHT_MAX, nextPartial.tppHeight)
            );
          }
          if (
            typeof nextPartial.tppSmoothness === 'number' &&
            Number.isFinite(nextPartial.tppSmoothness)
          ) {
            nextPartial.tppSmoothness = Math.max(
              TPP_SMOOTHNESS_MIN,
              Math.min(TPP_SMOOTHNESS_MAX, nextPartial.tppSmoothness)
            );
          }
          if (
            typeof nextPartial.renderDistance === 'number' &&
            Number.isFinite(nextPartial.renderDistance)
          ) {
            nextPartial.renderDistance = Math.round(
              Math.max(
                RENDER_DISTANCE_MIN,
                Math.min(RENDER_DISTANCE_MAX, nextPartial.renderDistance)
              )
            );
          }
          return { ...s, ...nextPartial };
        }),

      resetLabSession: () =>
        set({
          interactionMode: 'START',
          focusedWorkstationId: null,
          isSpectating: false,
          whiteboardFocused: false,
          lecturerSeated: false,
          lecturerModal: null,
          isFocusMode: false,
          pointerLocked: false,
          hoveredTarget: null,
          locatorOpen: false,
          hardwareModalOpen: false,
          teleportRequest: null,
          heldUsbPcId: null,
          whiteboardTool: 'MARKER',
          whiteboardColor: '#111827',
          whiteboardBrushSize: 'MD',
          projectorModalOpen: false,
          projectorPoweredOn: true,
          projectorYoutubeUrl: '',
          projectorVideoId: null,
          projectorStartedAt: null,
          projectorMuted: false,
          projectorVolume: 80,
          projectorBrightness: 0.95,
          ceilingLightsOn: true,
          mainPowerOn: true,
          acPoweredOn: true,
          acTemperature: 22,
          acSwingOn: true,
          acModalOpen: false,
          glassDoorOpen: false,
          glassDoorLocked: false,
          serverRackDoorOpen: false,
          playerInLabRoom: WORLD_SPAWN_IN_LAB_ROOM,
          labNetworkOnline: true,
          serverCiscoModalOpen: false,
          utpOpen: false,
          ciscoSwitchConfig: createDefaultCiscoSwitchConfig(),
          cabinetDoorOpen: false,
          cabinetItemsTaken: { ...DEFAULT_CABINET_ITEMS_TAKEN },
          heldCabinetItem: null,
          heldAcRemote: false,
          activeAnnouncement: null,
          sharedPartitionChallenge: null,
          partitionCompletedByPc: {},
          activeLocation: 'LAB',
          locationChangeSeq: 0,
          nearExitPortal: false,
          betuahFloor: 1,
          betuahWcDoorOpen: false,
          courtyardWcDoorsOpen: [false, false, false, false],
          betuahClubDoorLocked: true,
          betuahClubDoorOpen: false,
          betuahInClub: false,
          betuahDjModalOpen: false,
          betuahClubTrackId: 'builtin-deephouse',
          betuahClubTrackSrc: null,
          betuahClubTrackTitle: 'Deep House 126 BPM (Built-in)',
          betuahClubMusicPlaying: true,
          betuahClubTrackStartedAt: 0,
          betuahTvPoweredOn: false,
          betuahTvChannelIndex: 0,
          betuahTvMuted: false,
          betuahTvVolume: 80,
          betuahTvModalOpen: false,
          betuahTvMode: 'CHANNEL',
          betuahTvMediaUrl: '',
          betuahTvMediaId: null,
          betuahTvVideoSrc: null,
          betuahTvMediaTitle: '',
          betuahTvStartedAt: null,
          betuahFansOn: { ...DEFAULT_BETUAH_FANS_ON },
          betuahSeatPose: null,
          kostBedPose: null,
          betuahCashierModalOpen: false,
          betuahFridgeModalOpen: false,
          betuahOrderSlipModalOpen: false,
          heldBetuahOrderSlip: null,
          pendingBetuahOrders: [],
          heldBetuahFood: null,
          betuahFoodBitesLeft: 0,
          placedBetuahFoods: [],
          betuahFoodToast: null,
          mobilePcKeyboardOpen: true,
          chatOpen: false,
          activeEmote: null,
          ridingMotorcycle: null,
          dismountMotorcycleSeq: 0,
          repairCarSeq: 0,
          sceneLoadProgress: { ...DEFAULT_SCENE_LOAD_PROGRESS },
          hitsRadioStation: 1,
          playerHealth: PLAYER_MAX_HEALTH,
          playerMaxHealth: PLAYER_MAX_HEALTH,
          playerDamageFlashSeq: 0,
          lastDamageAmount: 0,
          playerWasted: false,
          playerWastedCause: null,
          playerRespawnSeq: 0,
          meleeHitFeedback: null,
          activeNpcDialog: null,
          touchControlsMode: 'AUTO',
        }),
    }),
    {
      name: LAB_SETTINGS_STORAGE_KEY,
      version: 2,
      migrate: (persisted, fromVersion) => {
        const saved = (persisted ?? {}) as Partial<LabStore>;
        // v1 -> v2: move untouched legacy camera defaults to the new close chase-cam defaults; keep custom values.
        if (
          fromVersion < 2 &&
          saved.tppDistance === LEGACY_TPP_DISTANCE_DEFAULT &&
          saved.tppHeight === LEGACY_TPP_HEIGHT_DEFAULT
        ) {
          saved.tppDistance = TPP_DISTANCE_DEFAULT;
          saved.tppHeight = TPP_HEIGHT_DEFAULT;
        }
        // Missing keys fall back to the in-memory defaults through persist's shallow merge
        return saved as LabStore;
      },
      partialize: (s) => ({
        cameraMode: s.cameraMode,
        tppDistance: s.tppDistance,
        tppHeight: s.tppHeight,
        tppSmoothness: s.tppSmoothness,
        mouseSensitivity: s.mouseSensitivity,
        moveSpeed: s.moveSpeed,
        graphicsQuality: s.graphicsQuality,
        renderDistance: s.renderDistance,
        audioVolume: s.audioVolume,
        audioMuted: s.audioMuted,
        touchControlsMode: s.touchControlsMode,
        voiceInputMode: s.voiceInputMode,
        voiceSpatialMode: s.voiceSpatialMode,
        voiceVolume: s.voiceVolume,
        voiceDeafened: s.voiceDeafened,
        voiceMicDeviceId: s.voiceMicDeviceId,
      }),
    }
  )
);
