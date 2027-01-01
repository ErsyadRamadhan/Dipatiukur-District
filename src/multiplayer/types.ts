import type {
  BiosConfig,
  ErrorRecoveryState,
  InstallerState,
  OobeState,
  SimulationState,
  VirtualDisk,
} from '../engine/types';
import type { BiosScreenSnapshot } from '../store/biosScreenSync';
import type { DesktopScreenSnapshot } from '../store/desktopScreenSync';
import type { BetuahFanId, WhiteboardTool } from '../store/useLabStore';
import type { BetuahTvMode } from '../lab3d/betuahTvChannels';
import type { CourtyardWcSnapshot } from '../lab3d/kamdagLayout';
import type { WorkstationId } from '../store/workstationRegistry';
import type { CableState, DeskMode } from '../lab3d/utp/desk';

export type AnimationState = 'idle' | 'walk' | 'sprint' | 'seated' | 'whiteboard' | 'sleeping';

export type PunchComboStep = 0 | 1 | 2;

export type BikeVariantId = 'MATIC' | 'MAXI' | 'SCOOPY_RETRO' | 'SPORT' | 'STREET';

export type CarVariantId = 'SEDAN' | 'HATCHBACK' | 'SUV' | 'MPV' | 'CALYA' | 'VAN';

export type CarDamageZoneId = 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT';

export interface SharedCarImpactRecord {
  zone: CarDamageZoneId;
  localOffsetX: number;
  impactSpeed: number;
  dentStrength: number;
}

export interface RemoteCarRideState {
  /** Offset from the vehicle origin in world axes, and fitted half-extents in metres. */
  collision?: { x:number; z:number; halfWidth:number; halfLength:number };
  variant: CarVariantId;
  bodyHex: number;
  speed: number;
  steer: number;
  pitchX?: number;
  rollZ?: number;
  braking?: boolean;
  boosting?: boolean;
  targetLength?: number;
  heightFactor?: number;
  worldCarId?: string;
  impacts?: SharedCarImpactRecord[];
}

export type SharedWorldCarStatus = 'DRIVEN' | 'PARKED';

export interface SharedWorldCarRecord {
  id: string;
  slide?: { x: number; z: number; spin?: number };
  fuelMl?: number;
  sourceParkedId: string | null;
  variant: CarVariantId;
  bodyHex: number;
  targetLength?: number;
  heightFactor?: number;
  status: SharedWorldCarStatus;
  driverId: string | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  impacts: SharedCarImpactRecord[];
  updatedAt: number;
  updatedBy: string;
}

export type WorldCarEventAction = 'MOUNT' | 'PARK' | 'IMPACT' | 'REPAIR' | 'RESTORE';

export interface WorldCarEventPayload {
  action: WorldCarEventAction;
  car: SharedWorldCarRecord;
}

export interface RemoteBikeRideState {
  variant: BikeVariantId;
  bodyHex: number;
  leanZ: number;
  speed: number;
  pitchX?: number;
  braking?: boolean;
  boosting?: boolean;
  worldBikeId?: string;
}

export type SharedWorldBikeStatus = 'RIDDEN' | 'PARKED' | 'FALLEN';

export interface SharedWorldBikeRecord {
  id: string;
  fuelMl?: number;
  sourceParkedId: string | null;
  variant: BikeVariantId;
  bodyHex: number;
  status: SharedWorldBikeStatus;
  riderId: string | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  leanZ: number;
  slideVelX?: number;
  slideVelZ?: number;
  updatedAt: number;
  updatedBy: string;
}

export type WorldBikeEventAction = 'MOUNT' | 'PARK' | 'CRASH' | 'RESTORE';

export interface WorldBikeEventPayload {
  action: WorldBikeEventAction;
  bike: SharedWorldBikeRecord;
}

export interface BikeHornBroadcastPayload {
  eventId: string;
  player_id: string;
  x: number;
  y: number;
  z: number;
  sent_at: number;
}

export interface PlayerBikeHitBroadcastPayload {
  eventId: string;
  rider_id: string;
  rider_name: string;
  target_id: string;
  speed: number;
  damage: number;
  dir_x: number;
  dir_z: number;
  impact_pos: PlayerPosition;
  rider_bike_id: string | null;
  sent_at: number;
}

export type PlayerEmoteId = 'RAISE_HAND' | 'WAVE' | 'DANCE' | 'SIT_CHILL';

export interface PlayerEmoteSpec {
  id: PlayerEmoteId;
  key: '1' | '2' | '3' | '4';
  label: string;
  shortTag: string;
  description: string;
}

export const PLAYER_EMOTES: readonly PlayerEmoteSpec[] = [
  {
    id: 'RAISE_HAND',
    key: '1',
    label: 'Angkat Tangan',
    shortTag: 'Angkat Tangan',
    description: 'Panggil dosen atau aslab saat butuh bantuan',
  },
  {
    id: 'WAVE',
    key: '2',
    label: 'Lambaikan Tangan',
    shortTag: 'Halo!',
    description: 'Sapa teman praktikum di lab atau Betuah',
  },
  {
    id: 'DANCE',
    key: '3',
    label: 'Joget',
    shortTag: 'Joget',
    description: 'Goyang santai, pas buat Betuah Night Club',
  },
  {
    id: 'SIT_CHILL',
    key: '4',
    label: 'Duduk Santai',
    shortTag: 'Santai',
    description: 'Duduk rileks sejenak di tempat',
  },
];

export function isValidPlayerEmote(value: unknown): value is PlayerEmoteId {
  return (
    value === 'RAISE_HAND' ||
    value === 'WAVE' ||
    value === 'DANCE' ||
    value === 'SIT_CHILL'
  );
}

export function getPlayerEmoteSpec(emote: PlayerEmoteId | null | undefined): PlayerEmoteSpec | null {
  if (!emote) return null;
  return PLAYER_EMOTES.find((e) => e.id === emote) ?? null;
}

export type ConnectionState =
  | 'offline'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface PlayerPosition {
  x: number;
  y: number;
  z: number;
}

export interface PlayerRotation {
  yaw: number;
  pitch: number;
}

export interface GlobalPlayerRecord {
  player_id: string;
  username: string;
  avatar_color: string;
  pos_x: number;
  pos_y: number;
  pos_z: number;
  rot_yaw: number;
  rot_pitch: number;
  animation_state: AnimationState;
  seated_pc_id: WorkstationId | null;
  connection_status: 'online' | 'reconnecting' | 'offline';
  joined_at: string;
  last_seen: string;
}

export interface SharedProjectorState {
  poweredOn: boolean;
  youtubeUrl: string;
  videoId: string | null;
  muted: boolean;
  brightness: number;
  startedAt?: number | null;
  updatedAt?: number;
  updatedBy?: string;
}

export interface SharedRoomLightsState {
  lightsOn: boolean;
  updatedAt?: number;
  updatedBy?: string;
}

export interface SharedRoomEnvironmentState {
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
  cabinetItemsTaken: {
    SPARE_USB: boolean;
    SCREWDRIVER: boolean;
    MARKER: boolean;
    LAN_CABLE: boolean;
  };
  betuahWcDoorOpen?: boolean;
  courtyardWcDoorsOpen?: CourtyardWcSnapshot;
  betuahClubDoorLocked?: boolean;
  betuahClubDoorOpen?: boolean;
  betuahClubTrackId?: string;
  betuahClubTrackSrc?: string | null;
  betuahClubTrackTitle?: string;
  betuahClubMusicPlaying?: boolean;
  betuahClubTrackStartedAt?: number;
  betuahTvPoweredOn?: boolean;
  betuahTvChannelIndex?: number;
  betuahTvMode?: BetuahTvMode;
  betuahTvMediaUrl?: string;
  betuahTvMediaId?: string | null;
  betuahTvVideoSrc?: string | null;
  betuahTvMediaTitle?: string;
  betuahTvStartedAt?: number | null;
  betuahFansOn?: Partial<Record<BetuahFanId, boolean>>;
  updatedAt?: number;
  updatedBy?: string;
}

export interface SharedClassAnnouncement {
  id: string;
  text: string;
  sender: string;
  sentAt: number;
}

export type ChatMessageKind = 'chat' | 'system';

export interface ChatReplyReference {
  id: string;
  username: string;
  text: string;
}

export interface SharedChatMessage {
  id: string;
  sender_id: string;
  username: string;
  avatar_color: string;
  text: string;
  reply_to?: ChatReplyReference | null;
  location?: 'LAB' | 'BETUAH';
  seated_pc_id?: WorkstationId | null;
  kind: ChatMessageKind;
  sent_at: number;
}

export interface SharedPartitionChallengeBroadcast {
  id: string;
  question: import('../engine/partitionChallenge').PartitionChallengeQuestion;
  issuedBy: string;
  issuedAt: number;
}

export interface WhiteboardStrokePayload {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  tool: WhiteboardTool;
  color: string;
  sizePx: number;
  points?: number[];
}

export interface SharedWhiteboardState {
  hasDefaultNotes: boolean;
  strokes: WhiteboardStrokePayload[];
}

export interface RemoteWorkstationStatePayload {
  pcId: WorkstationId;
  mode?: DeskMode;
  cable?: CableState;
  hardware?: import('../engine/types').HardwareConfig;
  postInstallPhase?: boolean;
  simulationSpeed?: 1 | 2;
  bootSelection?: number;
  setupScreen?: Omit<import('../store/screenUiSync').SetupUiSnapshot, 'rev' | 'productKey'>;
  state: SimulationState;
  monitorPoweredOn: boolean;
  bios: BiosConfig;
  disks: VirtualDisk[];
  installer: InstallerState;
  oobe: OobeState;
  errorRecovery: ErrorRecoveryState | null;
  biosScreen: Omit<BiosScreenSnapshot, 'rev'> | null;
  desktopScreen: Omit<DesktopScreenSnapshot, 'rev'> | null;
  updatedBy: string;
  updatedAt: number;
}

export interface GlobalWorldStateRecord {
  world_key: string;
  projector: SharedProjectorState;
  whiteboard: SharedWhiteboardState;
  workstations: Partial<Record<WorkstationId, RemoteWorkstationStatePayload>>;
  updated_at: string;
}

export interface GlobalWorldSnapshotRpcResult {
  ok: boolean;
  error?: string;
  holder_id?: string;
  players?: GlobalPlayerRecord[];
  world?: GlobalWorldStateRecord;
  session_token?: string;
}

export interface VehicleFuelState {
  id: string;
  ml: number;
  service?: { pump: number; startMl: number; amountMl: number; elapsed: number };
}

export interface RideImpact {
  from: string;
  to: string;
  source: string;
  target: string;
  nx: number;
  nz: number;
  speed: number;
}

export interface PassengerRequest {
  driverId: string;
  vehicleId: string;
  seatedCar?: boolean;
}

export interface PlayerStateBroadcastPayload {
  passenger?: PassengerRequest;
  passengers?: string[];
  poolSeat?: import('../lab3d/forklikPool').TableId;
  poolJoinedAt?: number;
  poolCue?: { revision: number; angle: number; pull: number; side: number; top: number; x: number; y: number };
  fuel?: VehicleFuelState;
  eventId: string;
  player_id: string;
  username: string;
  avatar_color: string;
  position: PlayerPosition;
  rotation: PlayerRotation;
  animation_state: AnimationState;
  seated_pc_id: WorkstationId | null;
  emote?: PlayerEmoteId | null;
  bike?: RemoteBikeRideState | null;
  car?: RemoteCarRideState | null;
  hp?: number;
  wasted?: boolean;
  ragdoll?: boolean;
  sent_at: number;
}

export interface PlayerPunchBroadcastPayload {
  eventId: string;
  attacker_id: string;
  attacker_name: string;
  combo: PunchComboStep;
  attacker_pos: PlayerPosition;
  attacker_yaw: number;
  target_id: string | null;
  damage: number;
  dir_x: number;
  dir_z: number;
  sent_at: number;
}

export interface PlayerJoinedBroadcastPayload {
  eventId: string;
  player_id: string;
  username: string;
  avatar_color: string;
  position: PlayerPosition;
  rotation: PlayerRotation;
  animation_state: AnimationState;
  sent_at: number;
}

export interface PlayerLeftBroadcastPayload {
  eventId: string;
  player_id: string;
  sent_at: number;
}

export interface BroadcastEnvelope<T = unknown> {
  eventId: string;
  sender_id: string;
  sent_at: number;
  payload: T;
}

export interface WhiteboardBroadcastPayload {
  action: 'stroke' | 'clear' | 'reset';
  stroke?: WhiteboardStrokePayload;
}

export interface PresenceMeta {
  player_id: string;
  username: string;
  avatar_color: string;
  connected_at: string;
}

export type VoiceInputMode = 'OPEN_MIC' | 'PUSH_TO_TALK';

export type VoiceSpatialMode = 'PROXIMITY' | 'GLOBAL';

export interface VoiceStateBroadcastPayload {
  player_id: string;
  joined: boolean;
  mic_enabled: boolean;
  muted: boolean;
  speaking: boolean;
}

export interface VoiceOfferPayload {
  target_id: string;
  sdp: RTCSessionDescriptionInit;
}

export interface VoiceAnswerPayload {
  target_id: string;
  sdp: RTCSessionDescriptionInit;
}

export interface VoiceIcePayload {
  target_id: string;
  candidate: RTCIceCandidateInit;
}
