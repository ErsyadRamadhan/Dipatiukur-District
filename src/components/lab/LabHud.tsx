import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  Camera,
  ClipboardList,
  Clock,
  Cpu,
  CupSoda,
  Eye,
  Grid2x2,
  Hand,
  KeyRound,
  Lock,
  MapPin,
  Megaphone,
  MessageSquare,
  Mic,
  Minus,
  Pause,
  PenTool,
  Play,
  Plus,
  Power,
  SkipBack,
  SkipForward,
  Snowflake,
  Soup,
  Tv,
  Usb,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  WifiOff,
  Wind,
  Wrench,
  X,
  ZapOff,
} from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { GtaLoadingScreen } from './GtaLoadingScreen';
import { VehicleSpeedometerHud } from './VehicleSpeedometerHud';
import { useMobileLayout } from '../../hooks/useMobileLayout';
import { getBetuahTableByNumber, isBetuahClubKeyHolder } from '../../lab3d/betuahLayout';
import { BETUAH_TV_CHANNELS } from '../../lab3d/betuahTvChannels';
import { multiplayerService } from '../../multiplayer/multiplayerService';
import { broadcastCurrentRoomEnvironment } from '../../multiplayer/roomEnvSync';
import { getPlayerEmoteSpec, PLAYER_EMOTES } from '../../multiplayer/types';
import { useMultiplayerStore } from '../../multiplayer/useMultiplayerStore';
import { useVoiceStore } from '../../multiplayer/useVoiceStore';
import { voiceChatService } from '../../multiplayer/voiceChatService';
import {
  VOICE_INPUT_MODE_OPTIONS,
  VOICE_SPATIAL_MODE_OPTIONS,
  VoiceControlWidget,
} from './VoiceControlWidget';
import {
  RENDER_DISTANCE_MAX,
  RENDER_DISTANCE_MIN,
  TPP_DISTANCE_MAX,
  TPP_DISTANCE_MIN,
  TPP_HEIGHT_MAX,
  TPP_HEIGHT_MIN,
  TPP_SMOOTHNESS_MAX,
  TPP_SMOOTHNESS_MIN,
  WORKSTATION_IDS,
  getBetuahMenuItem,
  getWorkstationStateLabel,
  getWorkstationStore,
  useLabStore,
  type CameraMode,
  type GraphicsQuality,
  type TouchControlsMode,
  type WorkstationId,
} from '../../store';
import { Button, Kbd, SegmentedControl, SliderField } from '../ui';
import { DistrictEntry, DistrictMark, DistrictPause, focusDialog } from '../ui/District';

const QUALITY_OPTIONS: readonly { value: GraphicsQuality; label: string }[] = [
  { value: 'LOW', label: 'Rendah' },
  { value: 'MEDIUM', label: 'Sedang' },
  { value: 'HIGH', label: 'Tinggi' },
  { value: 'ULTRA', label: 'Ultra' },
];

const TOUCH_MODE_OPTIONS: readonly { value: TouchControlsMode; label: string }[] = [
  { value: 'AUTO', label: 'Auto' },
  { value: 'ON', label: 'Aktif' },
  { value: 'OFF', label: 'Mati' },
];

const CAMERA_MODE_OPTIONS: readonly { value: CameraMode; label: string }[] = [
  { value: 'FPS', label: 'FPS' },
  { value: 'TPP', label: 'TPP' },
];

function ActivePcBadge() {
  const [count, setCount] = useState(() =>
    WORKSTATION_IDS.filter((id) => getWorkstationStore(id).getState().state !== 'OFF').length
  );

  useEffect(() => {
    const compute = () =>
      WORKSTATION_IDS.filter((id) => getWorkstationStore(id).getState().state !== 'OFF').length;
    setCount(compute());
    const unsubs = WORKSTATION_IDS.map((id) =>
      getWorkstationStore(id).subscribe(
        (s) => s.state,
        () => setCount(compute())
      )
    );
    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, []);

  return (
    <span data-testid="active-pc-badge" className="inline-flex items-center gap-1 sm:gap-1.5 app-mono font-semibold tabular-nums text-[#cbd5e1]">
      <Cpu className="w-3 h-3 text-[#60a5fa] shrink-0" aria-hidden="true" />
      <span>{count}/{WORKSTATION_IDS.length} PC<span className="hidden sm:inline"> Aktif</span></span>
    </span>
  );
}

function WorkstationLocatorCell({ pcId }: { pcId: WorkstationId }) {
  const store = getWorkstationStore(pcId);
  const simState = store((s) => s.state);
  const installer = store((s) => s.installer);
  const usbAttached = store((s) => Boolean(s.disks.find((d) => d.isRemovable)?.attached));

  const focusWorkstation = useLabStore((s) => s.focusWorkstation);
  const spectateWorkstation = useLabStore((s) => s.spectateWorkstation);
  const requestApproachWorkstation = useLabStore((s) => s.requestApproachWorkstation);
  const myPlayerId = useMultiplayerStore((s) => s.playerId);
  const occupant = useMultiplayerStore((s) =>
    s.players.find(
      (p) =>
        p.seated_pc_id === pcId &&
        p.player_id !== myPlayerId &&
        p.connection_status === 'online'
    )
  );

  const label = getWorkstationStateLabel(simState, installer);
  const isOff = simState === 'OFF';

  return (
    <div
      className="du-desk" data-on={!isOff}
      data-testid={`locator-cell-${pcId}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="app-display text-[13px] font-bold text-wayfinding">{pcId}</span>
        {!isOff ? (
          <span
            className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-[2px] bg-[#ECFDF5] border border-[#6EE7B7] text-[10px] app-mono font-semibold text-[#047857]"
            title="Menyala"
          >
            <span className="size-1.5 rounded-full bg-[#0E9F6E]" aria-hidden="true" />
            ON
          </span>
        ) : (
          <span
            className="px-1.5 py-0.5 rounded-[2px] bg-newsprint border border-rule text-[10px] app-mono font-medium text-note"
            title="Mati"
          >
            OFF
          </span>
        )}
      </div>

      <div className="space-y-0.5 min-w-0">
        <div className="text-[11.5px] font-semibold text-print truncate">{label}</div>
        <div className="text-[10.5px] text-note app-mono truncate">
          SSD 256 GB · {usbAttached ? 'USB Terpasang' : 'Tanpa USB'}
        </div>
        {occupant && (
          <div className="inline-flex items-center gap-1 max-w-full rounded-[2px] bg-wayfinding/10 border border-wayfinding/25 px-1.5 py-0.5 text-[10px] app-mono font-semibold text-wayfinding truncate">
            In use by {occupant.username}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 pt-0.5">
        <Button
          variant="secondary"
          size="xs"
          onClick={() => requestApproachWorkstation(pcId)}
          className="flex-1"
        >
          <MapPin className="w-3 h-3 text-wayfinding" aria-hidden="true" />
          Hampiri
        </Button>
        {occupant ? (
          <Button
            variant="secondary"
            size="xs"
            onClick={() => spectateWorkstation(pcId)}
            data-testid={`quick-watch-${pcId}`}
            className="flex-1 border-wayfinding text-wayfinding"
            title={`Pantau layar ${occupant.username} (Hanya Lihat)`}
          >
            <Eye className="w-3 h-3 text-wayfinding" aria-hidden="true" />
            Pantau
          </Button>
        ) : (
          <Button
            variant="primary"
            size="xs"
            onClick={() => focusWorkstation(pcId)}
            data-testid={`quick-operate-${pcId}`}
            className="flex-1"
          >
            Gunakan
          </Button>
        )}
      </div>
    </div>
  );
}

export interface LabHudProps {
  onRequestPointerLock: () => void;
  onEatBetuahFood?: () => void;
  onTossBetuahFood?: () => void;
  onPlaceBetuahFood?: () => void;
}

export function LabHud({
  onRequestPointerLock,
  onEatBetuahFood,
  onTossBetuahFood,
  onPlaceBetuahFood,
}: LabHudProps) {
  const { showTouchControls, isTouchDevice } = useMobileLayout();
  const interactionMode = useLabStore((s) => s.interactionMode);
  const isFocusMode = useLabStore((s) => s.isFocusMode);
  const pointerLocked = useLabStore((s) => s.pointerLocked);
  const hoveredTarget = useLabStore((s) => s.hoveredTarget);
  const heldUsbPcId = useLabStore((s) => s.heldUsbPcId);
  const heldCabinetItem = useLabStore((s) => s.heldCabinetItem);
  const heldAcRemote = useLabStore((s) => s.heldAcRemote);
  const mainPowerOn = useLabStore((s) => s.mainPowerOn);
  const acPoweredOn = useLabStore((s) => s.acPoweredOn);
  const acTemperature = useLabStore((s) => s.acTemperature);
  const acSwingOn = useLabStore((s) => s.acSwingOn);
  const labNetworkOnline = useLabStore((s) => s.labNetworkOnline);
  const acModalOpen = useLabStore((s) => s.acModalOpen);
  const serverCiscoModalOpen = useLabStore((s) => s.serverCiscoModalOpen);
  const lecturerModal = useLabStore((s) => s.lecturerModal);
  const activeAnnouncement = useLabStore((s) => s.activeAnnouncement);
  const locatorOpen = useLabStore((s) => s.locatorOpen);
  const chatOpen = useLabStore((s) => s.chatOpen);
  const activeEmote = useLabStore((s) => s.activeEmote);
  const projectorModalOpen = useLabStore((s) => s.projectorModalOpen);
  const activeLocation = useLabStore((s) => s.activeLocation);
  const playerInLabRoom = useLabStore((s) => s.playerInLabRoom);
  const perfStatsOpen = useLabStore((s) => s.perfStatsOpen);
  const togglePerfStatsOpen = useLabStore((s) => s.togglePerfStatsOpen);
  const insideLabRoom = activeLocation === 'LAB' && playerInLabRoom;
  const locationChangeSeq = useLabStore((s) => s.locationChangeSeq);
  const nearExitPortal = useLabStore((s) => s.nearExitPortal);
  const betuahFloor = useLabStore((s) => s.betuahFloor);
  const betuahInClub = useLabStore((s) => s.betuahInClub);
  const betuahTvPoweredOn = useLabStore((s) => s.betuahTvPoweredOn);
  const betuahTvChannelIndex = useLabStore((s) => s.betuahTvChannelIndex);
  const betuahTvMuted = useLabStore((s) => s.betuahTvMuted);
  const betuahTvMode = useLabStore((s) => s.betuahTvMode);
  const betuahTvMediaTitle = useLabStore((s) => s.betuahTvMediaTitle);
  const betuahTvModalOpen = useLabStore((s) => s.betuahTvModalOpen);
  const betuahCashierModalOpen = useLabStore((s) => s.betuahCashierModalOpen);
  const betuahFridgeModalOpen = useLabStore((s) => s.betuahFridgeModalOpen);
  const betuahOrderSlipModalOpen = useLabStore((s) => s.betuahOrderSlipModalOpen);
  const heldBetuahOrderSlip = useLabStore((s) => s.heldBetuahOrderSlip);
  const pendingBetuahOrders = useLabStore((s) => s.pendingBetuahOrders);
  const heldBetuahFood = useLabStore((s) => s.heldBetuahFood);
  const betuahFoodBitesLeft = useLabStore((s) => s.betuahFoodBitesLeft);
  const placedBetuahFoods = useLabStore((s) => s.placedBetuahFoods);
  const betuahSeatPose = useLabStore((s) => s.betuahSeatPose);
  const betuahFoodToast = useLabStore((s) => s.betuahFoodToast);
  const sceneLoadProgress = useLabStore((s) => s.sceneLoadProgress);

  const mouseSensitivity = useLabStore((s) => s.mouseSensitivity);
  const moveSpeed = useLabStore((s) => s.moveSpeed);
  const graphicsQuality = useLabStore((s) => s.graphicsQuality);
  const renderDistance = useLabStore((s) => s.renderDistance);
  const audioVolume = useLabStore((s) => s.audioVolume);
  const touchControlsMode = useLabStore((s) => s.touchControlsMode);
  const voiceInputMode = useLabStore((s) => s.voiceInputMode);
  const voiceSpatialMode = useLabStore((s) => s.voiceSpatialMode);
  const voiceVolume = useLabStore((s) => s.voiceVolume);
  const voiceDeafened = useLabStore((s) => s.voiceDeafened);
  const mpPlayerId = useMultiplayerStore((s) => s.playerId);
  const mpUsername = useMultiplayerStore((s) => s.username);
  const mpPlayers = useMultiplayerStore((s) => s.players);
  const mpRemoteStates = useMultiplayerStore((s) => s.remoteStates);
  const mpConn = useMultiplayerStore((s) => s.connectionState);
  const unreadChatCount = useMultiplayerStore((s) => s.unreadChatCount);
  const voicePeers = useVoiceStore((s) => s.peerStates);
  const audioMuted = useLabStore((s) => s.audioMuted);
  const cameraMode = useLabStore((s) => s.cameraMode);
  const tppDistance = useLabStore((s) => s.tppDistance);
  const tppHeight = useLabStore((s) => s.tppHeight);
  const tppSmoothness = useLabStore((s) => s.tppSmoothness);
  const toggleCameraMode = useLabStore((s) => s.toggleCameraMode);
  const ridingMotorcycle = useLabStore((s) => s.ridingMotorcycle);
  const requestDismountMotorcycle = useLabStore((s) => s.requestDismountMotorcycle);
  const requestRepairCar = useLabStore((s) => s.requestRepairCar);

  const startRoaming = useLabStore((s) => s.startRoaming);
  const pauseLab = useLabStore((s) => s.pauseLab);
  const focusWhiteboard = useLabStore((s) => s.focusWhiteboard);
  const clearHeldUsb = useLabStore((s) => s.clearHeldUsb);
  const returnCabinetItem = useLabStore((s) => s.returnCabinetItem);
  const returnAcRemote = useLabStore((s) => s.returnAcRemote);
  const setAcPoweredOn = useLabStore((s) => s.setAcPoweredOn);
  const setAcTemperature = useLabStore((s) => s.setAcTemperature);
  const setAcSwingOn = useLabStore((s) => s.setAcSwingOn);
  const setActiveAnnouncement = useLabStore((s) => s.setActiveAnnouncement);
  const setLocatorOpen = useLabStore((s) => s.setLocatorOpen);
  const toggleChat = useLabStore((s) => s.toggleChat);
  const toggleEmote = useLabStore((s) => s.toggleEmote);
  const setActiveEmote = useLabStore((s) => s.setActiveEmote);
  const teleportToLocation = useLabStore((s) => s.teleportToLocation);
  const toggleBetuahTvPower = useLabStore((s) => s.toggleBetuahTvPower);
  const nextBetuahTvChannel = useLabStore((s) => s.nextBetuahTvChannel);
  const prevBetuahTvChannel = useLabStore((s) => s.prevBetuahTvChannel);
  const setBetuahTvMuted = useLabStore((s) => s.setBetuahTvMuted);
  const setBetuahTvModalOpen = useLabStore((s) => s.setBetuahTvModalOpen);
  const setBetuahOrderSlipModalOpen = useLabStore((s) => s.setBetuahOrderSlipModalOpen);
  const discardBetuahOrderSlip = useLabStore((s) => s.discardBetuahOrderSlip);
  const leaveBetuahSeat = useLabStore((s) => s.leaveBetuahSeat);
  const kostBedPose = useLabStore((s) => s.kostBedPose);
  const leaveKostBed = useLabStore((s) => s.leaveKostBed);
  const playerHealth = useLabStore((s) => s.playerHealth);
  const playerMaxHealth = useLabStore((s) => s.playerMaxHealth);
  const consumeBetuahFoodBite = useLabStore((s) => s.consumeBetuahFoodBite);
  const eatPlacedBetuahFood = useLabStore((s) => s.eatPlacedBetuahFood);
  const clearHeldBetuahFood = useLabStore((s) => s.clearHeldBetuahFood);
  const clearBetuahFoodToast = useLabStore((s) => s.clearBetuahFoodToast);
  const updateSettings = useLabStore((s) => s.updateSettings);

  const [nameDraft, setNameDraft] = useState(mpUsername);
  const [nameError, setNameError] = useState<string | null>(null);
  const [onlineListOpen, setOnlineListOpen] = useState(false);
  const [emoteMenuOpen, setEmoteMenuOpen] = useState(false);

  useEffect(() => {
    if (!onlineListOpen && !emoteMenuOpen) return;
    const dismiss = () => {
      setOnlineListOpen(false);
      setEmoteMenuOpen(false);
    };
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Element && event.target.closest('.du-flyout, [aria-expanded]'))) dismiss();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      dismiss();
    };
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape, true);
    };
  }, [onlineListOpen, emoteMenuOpen]);
  const [orderNowMs, setOrderNowMs] = useState(() => Date.now());
  const [portalWarpSeq, setPortalWarpSeq] = useState<number>(0);
  const activeEmoteSpec = getPlayerEmoteSpec(activeEmote);

  useEffect(() => {
    if (locationChangeSeq <= 0) return;
    setPortalWarpSeq(locationChangeSeq);
    const id = window.setTimeout(() => {
      setPortalWarpSeq(0);
    }, 560);
    return () => window.clearTimeout(id);
  }, [locationChangeSeq]);

  useEffect(() => {
    if (pendingBetuahOrders.length === 0) return;
    setOrderNowMs(Date.now());
    const id = window.setInterval(() => {
      setOrderNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [pendingBetuahOrders.length]);


  useEffect(() => {
    if (mpUsername) setNameDraft(mpUsername);
  }, [mpUsername]);

  useEffect(() => {
    if (!betuahFoodToast) return;
    const id = window.setTimeout(() => {
      clearBetuahFoodToast();
    }, 2800);
    return () => window.clearTimeout(id);
  }, [betuahFoodToast, clearBetuahFoodToast]);

  const seatedNearbyPlacedFood =
    interactionMode === 'BETUAH_SEAT' && betuahSeatPose && !heldBetuahFood
      ? placedBetuahFoods.find(
          (p) => Math.hypot(p.x - betuahSeatPose.x, p.z - betuahSeatPose.z) <= 2.2
        ) ?? null
      : null;

  const handleEnterFromStart = (e?: FormEvent) => {
    e?.preventDefault();
    const clean = nameDraft.trim();
    if (!clean) {
      setNameError('Isi nama pemain dulu untuk masuk.');
      return;
    }
    setNameError(null);
    voiceChatService.unlockAudioContext();
    void multiplayerService.connect(clean);
    startRoaming();
    onRequestPointerLock();
  };

  const handleResume = () => {
    startRoaming();
    onRequestPointerLock();
  };

  const dbOnlinePlayers = mpPlayers.filter((p) => p.connection_status === 'online');
  const seenOnlineIds = new Set(dbOnlinePlayers.map((p) => p.player_id));
  const mergedOnlinePlayers = [...dbOnlinePlayers];
  for (const remote of Object.values(mpRemoteStates)) {
    if (!remote.player_id || seenOnlineIds.has(remote.player_id)) continue;
    seenOnlineIds.add(remote.player_id);
    mergedOnlinePlayers.push({
      player_id: remote.player_id,
      username: remote.username,
      avatar_color: remote.avatar_color,
      pos_x: remote.position.x,
      pos_y: remote.position.y,
      pos_z: remote.position.z,
      rot_yaw: remote.rotation.yaw,
      rot_pitch: remote.rotation.pitch,
      animation_state: remote.animation_state,
      seated_pc_id: remote.seated_pc_id,
      connection_status: 'online',
      joined_at: '',
      last_seen: '',
    });
  }
  const activeOnlinePlayers = mergedOnlinePlayers;
  const onlineCount =
    activeOnlinePlayers.length > 0 ? activeOnlinePlayers.length : mpConn === 'connected' ? 1 : 0;
  const connLedClass =
    mpConn === 'connected'
      ? 'bg-[#0E9F6E]'
      : mpConn === 'connecting' || mpConn === 'reconnecting'
        ? 'bg-[#D97706]'
        : 'bg-note';

  const heldCabinetLabel =
    heldCabinetItem === 'SPARE_USB'
      ? 'Cadangan SanDisk USB'
      : heldCabinetItem === 'SCREWDRIVER'
        ? 'Obeng Presisi'
        : heldCabinetItem === 'MARKER'
          ? 'Spidol Papan Tulis'
          : heldCabinetItem === 'LAN_CABLE'
            ? 'Kabel LAN Cat6'
            : null;

  const prompt = hoveredTarget?.actionHint.match(/^\[([^\]]+)\]\s*(.+)$/);

  return (
    <>
      {/* Live Class Announcement Banner from Lecturer Laptop */}
      {activeAnnouncement && interactionMode !== 'START' && interactionMode !== 'PAUSED' && (
        <div
          data-testid="class-announcement-banner"
          role="status"
          className="du-notice app-ui"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Megaphone className="w-4 h-4 text-[#60a5fa] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="app-mono text-[10px] font-medium text-[#94a3b8]">
                Pengumuman · {activeAnnouncement.sender}
              </div>
              <div className="text-[12.5px] font-semibold leading-snug break-words">
                {activeAnnouncement.text}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveAnnouncement(null)}
            aria-label="Tutup pengumuman"
            className="p-1.5 rounded-[2px] hover:bg-white/10 text-[#94a3b8] hover:text-white shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Cinematic Dimensional Portal Warp Transition Overlay */}
      {portalWarpSeq > 0 && (
        <div
          key={`portal-warp-${portalWarpSeq}`}
          data-testid="portal-warp-overlay"
          aria-hidden="true"
          className="fixed inset-0 z-50 pointer-events-none portal-warp-flash flex items-center justify-center bg-district/85"
        >
          <div className="du-portal">
            <DistrictMark />
            <div>
              {activeLocation === 'BETUAH'
                ? 'Warmindo Betuah · Jl. Dipati Ukur'
                : 'Lab Hardware Komputer · UNIKOM'}
            </div>
          </div>
        </div>
      )}

      {/* Brief Warmindo Betuah Eat / Fridge Toast */}
      {betuahFoodToast && interactionMode !== 'START' && interactionMode !== 'PAUSED' && (
        <div
          data-testid="betuah-food-toast"
          role="status"
          className="du-notice du-toast app-ui"
        >
          {betuahFoodToast.text}
        </div>
      )}

      {/* Pending Warmindo Betuah Kitchen-to-Table Delivery Countdown HUD */}
      {pendingBetuahOrders.length > 0 &&
        (interactionMode === 'ROAMING' || interactionMode === 'BETUAH_SEAT') &&
        !betuahOrderSlipModalOpen &&
        !betuahCashierModalOpen &&
        !betuahFridgeModalOpen && (
          <div
            data-testid="betuah-pending-order-hud"
          className="du-orders app-ui"
          >
            {pendingBetuahOrders.map((order) => {
              const remainSec = Math.max(0, Math.ceil((order.deliverAt - orderNowMs) / 1000));
              const tableSpec = getBetuahTableByNumber(order.tableNumber);
              const totalCount = order.items.reduce((acc, it) => acc + it.qty, 0);
              return (
                <div
                  key={order.id}
                  data-testid={`pending-order-item-${order.id}`}
                  className="rounded-[2px] bg-district/88 border border-white/12 border-l-[3px] border-l-traffic text-[#f4f5f7] px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.55)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-traffic">
                      <Clock className="w-3.5 h-3.5 text-traffic shrink-0" aria-hidden="true" />
                      <span>
                        Dimasak · {tableSpec?.label ?? `Meja ${order.tableNumber}`} (L{order.floor})
                      </span>
                    </span>
                    <span className="app-mono text-[10.5px] font-bold tabular-nums px-1.5 py-0.5 rounded-[2px] bg-traffic/15 border border-traffic/40 text-[#fcd34d] shrink-0">
                      {remainSec} dtk
                    </span>
                  </div>
                  <div className="text-[11px] text-[#cbd5e1] mt-0.5 truncate">
                    Atas nama <strong className="text-white">{order.customerName}</strong> · {totalCount} menu diantar ke meja
                  </div>
                </div>
              );
            })}
          </div>
        )}

      {/* Subtle peaceful rest edge vignette while sleeping on Kost Premium NSP bed */}
      {interactionMode === 'KOST_SLEEP' && kostBedPose && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[9] transition-opacity duration-500"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(6,10,18,0) 48%, rgba(6,10,18,0.44) 100%)',
          }}
        />
      )}

      {/* 1. First-Person Roaming, Betuah Seat & Kost Sleep Telemetry HUD */}
      {(interactionMode === 'ROAMING' ||
        interactionMode === 'BETUAH_SEAT' ||
        interactionMode === 'KOST_SLEEP') &&
        !locatorOpen &&
        !projectorModalOpen &&
        !acModalOpen &&
        !serverCiscoModalOpen &&
        !betuahCashierModalOpen &&
        !betuahFridgeModalOpen &&
        !betuahOrderSlipModalOpen &&
        !betuahTvModalOpen &&
        lecturerModal === null && (
        <div
          className="du-hud app-ui"
        >
          <div className="du-topbar">
            <div className="du-presence">
              <div className="du-strip">
                <div className="du-local">
                  <DistrictMark className="du-mark" />
                  <span
                    data-testid="hud-location-title"
                  >
                    {activeLocation === 'BETUAH' ? 'BETUAH' : 'DIPATIUKUR DISTRICT'}
                  </span>
                </div>

                <div className="du-stats">
                  {activeLocation === 'BETUAH' ? (
                    <span
                      data-testid="betuah-floor-badge"
                      className={`inline-flex items-center gap-1 sm:gap-1.5 app-mono font-semibold ${
                        betuahInClub ? 'text-traffic' : 'text-[#fca5a5]'
                      }`}
                    >
                      <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{betuahInClub ? 'Betuah Night Club' : `Lantai ${betuahFloor}`}</span>
                    </span>
                  ) : insideLabRoom && interactionMode === 'ROAMING' ? <ActivePcBadge /> : null}
                  {activeLocation === 'BETUAH' && isBetuahClubKeyHolder(mpUsername) && (
                    <span
                      data-testid="ersyad-key-badge"
                      className="inline-flex items-center gap-1 app-mono text-[10px] font-bold text-traffic bg-traffic/15 border border-traffic/40 px-1.5 py-0.5 rounded-[2px]"
                    >
                      <KeyRound className="w-3 h-3" aria-hidden="true" />
                      <span className="hidden min-[420px]:inline">Kunci Club</span>
                      <span className="min-[420px]:hidden">Kunci</span>
                    </span>
                  )}
                  {(activeLocation === 'BETUAH' || insideLabRoom) && (
                    <span className="h-3 w-px bg-white/15" aria-hidden="true" />
                  )}
                  <button
                    type="button"
                    data-testid="online-players-badge"
                    aria-expanded={onlineListOpen}
                    aria-label={`Pemain online, ${onlineCount}`}
                    onClick={() => {
                      const nextOpen = !onlineListOpen;
                      if (nextOpen) setEmoteMenuOpen(false);
                      setOnlineListOpen(nextOpen);
                    }}
                    className="inline-flex items-center gap-1 sm:gap-1.5 app-mono font-semibold tabular-nums text-[#e2e6ee] hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-traffic rounded-[2px] px-1 py-0.5 min-h-[26px] transition-colors"
                  >
                    <span className={`size-1.5 rounded-full ${connLedClass}`} aria-hidden="true" />
                    <Users className="w-3 h-3 text-[#94a3b8]" aria-hidden="true" />
                    <span>
                      {onlineCount}
                      <span className="hidden min-[400px]:inline"> Online</span>
                    </span>
                  </button>
                  {mpConn === 'reconnecting' && (
                    <span className="app-mono text-[10px] font-semibold text-traffic bg-traffic/15 border border-traffic/40 px-1.5 py-0.5 rounded-[2px]">
                      Menyambung...
                    </span>
                  )}
                  {!mainPowerOn && (
                    <span
                      data-testid="hud-blackout-badge"
                      className="inline-flex items-center gap-1 app-mono text-[10px] font-bold text-[#fca5a5] bg-[#dc2626]/20 border border-[#ef4444]/45 px-1.5 py-0.5 rounded-[2px]"
                    >
                      <ZapOff className="w-3 h-3" aria-hidden="true" />
                      LISTRIK PADAM
                    </span>
                  )}
                  {mainPowerOn && !labNetworkOnline && (
                    <span
                      data-testid="hud-net-offline-badge"
                      className="inline-flex items-center gap-1 app-mono text-[10px] font-bold text-traffic bg-traffic/15 border border-traffic/40 px-1.5 py-0.5 rounded-[2px]"
                    >
                      <WifiOff className="w-3 h-3" aria-hidden="true" />
                      NET OFF
                    </span>
                  )}
                </div>
              </div>

              {onlineListOpen && (
                <div
                  data-testid="online-players-list"
                  className="du-flyout du-players"
                >
                  <div className="bg-tarmac border-b border-white/10 px-3 py-1.5 text-[11px] font-semibold text-[#f4f5f7] flex items-center justify-between">
                    <span>Pemain Online</span>
                    <span className="app-mono tabular-nums text-[#94a3b8]">{onlineCount}</span>
                  </div>
                  <div className="p-2 space-y-1.5">
                    {activeOnlinePlayers.length === 0 ? (
                      <div className="app-mono text-[11px] text-[#94a3b8] px-1">
                        {mpUsername ? `${mpUsername} (Anda)` : 'Mode Lokal'}
                      </div>
                    ) : (
                      <div className="max-h-40 overflow-y-auto app-scroll space-y-1">
                        {activeOnlinePlayers.map((p) => {
                          const isSelf = p.player_id === mpPlayerId;
                          const voicePeer = voicePeers[p.player_id];
                          const isSpeaking = Boolean(voicePeer?.speaking && !voicePeer.localMuted);
                          const isLocallyMuted = Boolean(voicePeer?.localMuted);
                          return (
                            <div
                              key={p.player_id}
                              data-testid={`online-player-${p.player_id}`}
                              className="flex items-center justify-between gap-1.5 rounded-[2px] bg-white/5 border border-white/8 px-2 py-1 app-mono text-[11px] text-[#f4f5f7]"
                            >
                              <span className="inline-flex items-center gap-1.5 truncate min-w-0">
                                <span
                                  className="size-2 rounded-[1px] shrink-0"
                                  style={{ backgroundColor: p.avatar_color }}
                                />
                                <span className="truncate font-medium">
                                  {p.username}
                                  {isSelf ? ' (Anda)' : ''}
                                </span>
                                {isSpeaking && (
                                  <span
                                    title="Sedang berbicara"
                                    className="inline-flex items-center text-[#10b981] shrink-0"
                                  >
                                    <Mic className="w-3 h-3" aria-hidden="true" />
                                  </span>
                                )}
                              </span>
                              <span className="inline-flex items-center gap-1.5 shrink-0">
                                <span className="text-[10px] font-semibold text-[#60a5fa]">
                                  {p.seated_pc_id ?? p.animation_state}
                                </span>
                                {!isSelf && (
                                  <button
                                    type="button"
                                    data-testid={`online-player-mute-${p.player_id}`}
                                    aria-label={
                                      isLocallyMuted
                                        ? `Nyalakan suara ${p.username}`
                                        : `Bisukan suara ${p.username}`
                                    }
                                    aria-pressed={isLocallyMuted}
                                    onClick={() =>
                                      voiceChatService.setPeerLocalMute(
                                        p.player_id,
                                        !isLocallyMuted
                                      )
                                    }
                                    className={`p-0.5 rounded-[2px] border cursor-pointer transition-colors ${
                                      isLocallyMuted
                                        ? 'border-[#ef4444]/50 bg-[#dc2626]/20 text-[#fca5a5]'
                                        : 'border-white/12 bg-white/5 text-[#cbd5e1] hover:text-white'
                                    }`}
                                  >
                                    {isLocallyMuted ? (
                                      <VolumeX className="w-3 h-3" aria-hidden="true" />
                                    ) : (
                                      <Volume2 className="w-3 h-3" aria-hidden="true" />
                                    )}
                                  </button>
                                )}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="du-actions">
              {!pointerLocked && !isTouchDevice && !showTouchControls && (
                <button
                  type="button"
                  onClick={onRequestPointerLock}
                  data-testid="lock-cursor-btn"
                  title="Klik untuk mengunci kursor mouse (WASD + Mouse)"
                  className="du-lock"
                >
                  <Lock className="w-3 h-3 text-traffic" aria-hidden="true" />
                  <span>Kunci Kursor</span>
                </button>
              )}

              <div
                data-testid="top-right-hud-rail"
                className="du-controls"
              >
                {activeLocation === 'BETUAH' && !nearExitPortal ? (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => teleportToLocation('LAB')}
                      data-testid="hud-back-to-lab-btn"
                      title="Kembali ke Lab UNIKOM"
                      className="du-action"
                    >
                      <MapPin className="w-3.5 h-3.5 text-traffic" aria-hidden="true" />
                      <span>Ke Lab</span>
                    </Button>
                    <span className="hidden sm:block w-px h-4 bg-white/10 mx-0.5" aria-hidden="true" />
                  </>
                ) : insideLabRoom ? (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={focusWhiteboard}
                      data-testid="open-whiteboard-btn"
                      title="Buka Papan Tulis"
                      className="du-action"
                    >
                      <PenTool className="w-3.5 h-3.5 text-[#94a3b8]" aria-hidden="true" />
                      <span className="hidden min-[440px]:inline">Papan</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setLocatorOpen(true)}
                      data-testid="toggle-locator-btn"
                      title="Denah PC (Tab)"
                      className="du-action"
                    >
                      <Grid2x2 className="w-3.5 h-3.5 text-[#94a3b8]" aria-hidden="true" />
                      <span>Denah</span>
                    </Button>
                    <span className="hidden sm:block w-px h-4 bg-white/10 mx-0.5" aria-hidden="true" />
                  </>
                ) : null}

                {/* Group 1: View & Avatar */}
                <Button
                  variant={cameraMode === 'TPP' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => {
                    soundEngine.playKeyPress();
                    toggleCameraMode();
                  }}
                  data-testid="toggle-camera-mode-btn"
                  title={`Mode Kamera: ${cameraMode} (C)`}
                  aria-pressed={cameraMode === 'TPP'}
                  aria-label={`Ubah mode kamera (saat ini ${cameraMode})`}
                  className="du-action"
                >
                  <Camera
                    className={`w-3.5 h-3.5 ${
                      cameraMode === 'TPP' ? 'text-traffic' : 'text-[#94a3b8]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{cameraMode}</span>
                </Button>

                <div className="relative">
                  <Button
                    variant={emoteMenuOpen || activeEmote !== null ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => {
                      soundEngine.playKeyPress();
                      const nextOpen = !emoteMenuOpen;
                      if (nextOpen) setOnlineListOpen(false);
                      setEmoteMenuOpen(nextOpen);
                    }}
                    data-testid="toggle-emote-btn"
                    title="Emote Avatar (1-4)"
                    aria-expanded={emoteMenuOpen}
                    aria-label="Pilih emote avatar 3D"
                    className="du-action"
                  >
                    <Hand
                      className={`w-3.5 h-3.5 ${
                        emoteMenuOpen || activeEmote !== null ? 'text-traffic' : 'text-[#94a3b8]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{activeEmoteSpec ? activeEmoteSpec.shortTag : 'Emote'}</span>
                  </Button>

                  {emoteMenuOpen && (
                    <div
                      data-testid="emote-picker-bar"
                      className="du-flyout du-emotes"
                    >
                      <div className="bg-tarmac border-b border-white/10 px-3 py-1.5 text-[11px] font-semibold text-[#f4f5f7] flex items-center justify-between">
                        <span>Emote &amp; Aksi Avatar</span>
                        <span className="app-mono text-[10px] text-[#94a3b8]">Tombol 1-4</span>
                      </div>
                      <div className="p-2 space-y-1">
                        {PLAYER_EMOTES.map((item) => {
                          const isSelected = activeEmote === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              data-testid={`emote-btn-${item.id}`}
                              aria-pressed={isSelected}
                              onClick={() => {
                                soundEngine.playKeyPress();
                                toggleEmote(item.id);
                              }}
                              className={`w-full flex items-center justify-between gap-2 rounded-[2px] border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-traffic/20 border-traffic/60 text-[#fde68a]'
                                  : 'bg-white/[0.04] border-white/8 text-[#f4f5f7] hover:border-white/20 hover:bg-white/[0.08]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-[12px] font-semibold leading-tight">
                                  {item.label}
                                </div>
                                <div
                                  className={`text-[10.5px] leading-tight mt-0.5 ${
                                    isSelected ? 'text-[#fef3c7]/80' : 'text-[#8b95a5]'
                                  }`}
                                >
                                  {item.description}
                                </div>
                              </div>
                              <Kbd className="!bg-white/10 !border-white/20 !text-white shrink-0">
                                {item.key}
                              </Kbd>
                            </button>
                          );
                        })}
                        {activeEmote && (
                          <button
                            type="button"
                            data-testid="emote-stop-btn"
                            onClick={() => {
                              soundEngine.playKeyPress();
                              setActiveEmote(null);
                            }}
                            className="w-full rounded-[2px] border border-[#ef4444]/40 bg-[#dc2626]/20 hover:bg-[#dc2626]/30 px-2.5 py-1.5 text-[11px] font-semibold text-[#fca5a5] cursor-pointer transition-colors"
                          >
                            Hentikan Emote
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <span className="hidden sm:block w-px h-4 bg-white/10 mx-0.5" aria-hidden="true" />

                {/* Group 2: Comms (Voice & Chat) */}
                <VoiceControlWidget
                  hudTheme="game"
                  onBeforeOpen={() => {
                    setEmoteMenuOpen(false);
                    setOnlineListOpen(false);
                  }}
                />
                <Button
                  variant={chatOpen ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={toggleChat}
                  data-testid="toggle-chat-btn"
                  title="Obrolan Distrik (T)"
                  aria-expanded={chatOpen}
                  aria-label={
                    unreadChatCount > 0
                      ? `Buka obrolan (${unreadChatCount} pesan belum dibaca)`
                      : 'Buka obrolan distrik'
                  }
                  className="du-action relative"
                >
                  <MessageSquare
                    className={`w-3.5 h-3.5 ${chatOpen ? 'text-traffic' : 'text-[#94a3b8]'}`}
                    aria-hidden="true"
                  />
                  <span>Chat</span>
                  {unreadChatCount > 0 && !chatOpen && (
                    <span
                      data-testid="chat-unread-badge"
                      className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-[2px] bg-[#dc2626] text-white app-mono text-[10px] font-bold leading-none tabular-nums"
                    >
                      {unreadChatCount > 99 ? '99+' : unreadChatCount}
                    </span>
                  )}
                </Button>

                <span className="hidden sm:block w-px h-4 bg-white/10 mx-0.5" aria-hidden="true" />

                {/* Group 3: System Pause / Settings */}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={pauseLab}
                  data-testid="pause-lab-btn"
                  title="Jeda & Pengaturan (ESC)"
                  className="du-action"
                >
                  <Pause className="w-3.5 h-3.5 text-traffic" aria-hidden="true" />
                  <span>Menu</span>
                  {!showTouchControls && (
                    <span className="hidden md:inline-block app-mono text-[9px] text-[#94a3b8] border border-white/15 bg-white/[0.04] px-1 rounded-[1px] leading-tight">
                      ESC
                    </span>
                  )}
                </Button>
              </div>
            </div>
          </div>

          <div className="du-aim">
            {interactionMode === 'ROAMING' && !ridingMotorcycle && (
              <>
                {hoveredTarget ? (
                  <div className="relative size-6 flex items-center justify-center">
                    <span className="absolute top-0 left-0 size-2 border-t-2 border-l-2 border-traffic" />
                    <span className="absolute top-0 right-0 size-2 border-t-2 border-r-2 border-traffic" />
                    <span className="absolute bottom-0 left-0 size-2 border-b-2 border-l-2 border-traffic" />
                    <span className="absolute bottom-0 right-0 size-2 border-b-2 border-r-2 border-traffic" />
                    <span className="size-1 rounded-full bg-white shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
                  </div>
                ) : (
                  <div className="size-1.5 rounded-full bg-white/90 ring-1 ring-black/75 shadow-sm" />
                )}

                {hoveredTarget && !showTouchControls && (
                  <div
                    className={hoveredTarget.part==='FORKLIK' ? 'du-prompt du-forklik-prompt' : 'du-prompt'}
                    data-testid="interaction-prompt"
                  >
                    {prompt ? <><kbd>{prompt[1]}</kbd><span>{prompt[2]}</span></> : hoveredTarget.actionHint}
                  </div>
                )}
              </>
            )}
          </div>

          <div className={`du-context flex flex-col items-center gap-2 ${showTouchControls && interactionMode === 'ROAMING' ? 'pb-[124px] sm:pb-0' : ''}`}>
            {activeLocation === 'BETUAH' &&
              betuahFloor === 2 &&
              (betuahTvPoweredOn ||
                hoveredTarget?.part === 'BETUAH_TV' ||
                interactionMode === 'BETUAH_SEAT') && (
                <div
                  data-testid="betuah-tv-controls"
                  className="pointer-events-auto inline-flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-[calc(100vw-1.5rem)] rounded-[2px] bg-district/88 border border-white/15 px-2.5 sm:px-3 py-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.6)] modal-panel-enter text-[#f4f5f7]"
                >
                  <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-[11.5px] font-semibold text-[#f4f5f7]">
                    <Tv className="w-3.5 h-3.5 text-[#60a5fa]" aria-hidden="true" />
                    <span className="app-mono max-w-[160px] truncate">
                      {!betuahTvPoweredOn
                        ? 'TV Dinding L2 (Mati)'
                        : betuahTvMode === 'YOUTUBE'
                          ? `YouTube · ${betuahTvMediaTitle || 'Live'}`
                          : betuahTvMode === 'VIDEO'
                            ? `Video · ${betuahTvMediaTitle || 'Aktif'}`
                            : BETUAH_TV_CHANNELS[betuahTvChannelIndex]?.name ?? 'CH 01'}
                    </span>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      soundEngine.playAcBeep();
                      setBetuahTvModalOpen(true);
                    }}
                    data-testid="tv-open-modal-btn"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    <span>YouTube / Video</span>
                  </Button>
                  <Button
                    variant={betuahTvPoweredOn ? 'secondary' : 'secondary'}
                    size="sm"
                    onClick={() => {
                      soundEngine.playAcBeep();
                      toggleBetuahTvPower();
                      broadcastCurrentRoomEnvironment();
                    }}
                    data-testid="tv-power-btn"
                  >
                    <Power className="w-3 h-3" aria-hidden="true" />
                    <span>{betuahTvPoweredOn ? 'Matikan' : 'Nyalakan'}</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      soundEngine.playAcBeep();
                      prevBetuahTvChannel();
                      broadcastCurrentRoomEnvironment();
                    }}
                    data-testid="tv-prev-btn"
                  >
                    <SkipBack className="w-3 h-3" aria-hidden="true" />
                    <Kbd className="hidden sm:inline-flex">P</Kbd>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      soundEngine.playAcBeep();
                      nextBetuahTvChannel();
                      broadcastCurrentRoomEnvironment();
                    }}
                    data-testid="tv-next-btn"
                  >
                    <SkipForward className="w-3 h-3" aria-hidden="true" />
                    <span>Next</span>
                    <Kbd className="hidden sm:inline-flex">N</Kbd>
                  </Button>
                  {betuahTvPoweredOn && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        soundEngine.playAcBeep();
                        setBetuahTvMuted(!betuahTvMuted);
                      }}
                      data-testid="tv-mute-btn"
                      aria-label={betuahTvMuted ? 'Unmute TV' : 'Mute TV'}
                    >
                      {betuahTvMuted ? (
                        <VolumeX className="w-3.5 h-3.5 text-[#DC2626]" aria-hidden="true" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />
                      )}
                    </Button>
                  )}
                </div>
              )}

            {nearExitPortal && (
              <div
                data-testid="exit-location-popup"
                className="pointer-events-auto inline-flex items-center gap-2.5 sm:gap-3 max-w-[calc(100vw-1.5rem)] rounded-[2px] bg-district/90 border border-white/15 border-l-[3px] border-l-[#2563eb] px-3 sm:px-3.5 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.65)] modal-panel-enter"
              >
                <div className="flex flex-col leading-tight min-w-0">
                  <span className="app-mono text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
                    {activeLocation === 'LAB' ? 'Gerbang Pos Satpam' : 'Pintu Masuk Betuah'}
                  </span>
                  <span className="text-[11.5px] sm:text-[12px] font-semibold text-[#f4f5f7] truncate">
                    {activeLocation === 'LAB'
                      ? 'Pergi ke Warmindo Betuah'
                      : 'Kembali ke ruang praktikum'}
                  </span>
                </div>
                {activeLocation === 'LAB' ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      soundEngine.playPortalWarp();
                      teleportToLocation('BETUAH');
                    }}
                    data-testid="teleport-betuah-btn"
                    className="min-h-[38px] sm:min-h-0"
                  >
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Betuah</span>
                    <Kbd className="hidden sm:inline-flex">B</Kbd>
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      soundEngine.playPortalWarp();
                      teleportToLocation('LAB');
                    }}
                    data-testid="teleport-lab-btn"
                    className="min-h-[38px] sm:min-h-0"
                  >
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Lab UNIKOM</span>
                    <Kbd className="hidden sm:inline-flex">B</Kbd>
                  </Button>
                )}
              </div>
            )}

            {interactionMode === 'KOST_SLEEP' && kostBedPose ? (
              <div
                data-testid="kost-sleep-hud"
                className="pointer-events-auto inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 max-w-[calc(100vw-1.5rem)] rounded-[2px] bg-district/88 border border-white/15 border-l-[3px] border-l-[#60a5fa] px-3 sm:px-3.5 py-1.5 text-[11.5px] font-medium text-[#f4f5f7] shadow-[0_10px_28px_rgba(0,0,0,0.6)] modal-panel-enter"
              >
                <span className="app-mono font-bold text-[#93c5fd]">
                  Tidur · Kamar {String(kostBedPose.roomNumber).padStart(2, '0')} (Lantai{' '}
                  {kostBedPose.storey === 0 ? 2 : 3})
                </span>
                <span className="app-mono text-[11px] text-[#cbd5e1] tabular-nums">
                  {playerHealth < playerMaxHealth
                    ? `Memulihkan HP (${playerHealth}/${playerMaxHealth})`
                    : `Energi Penuh · HP ${playerHealth}`}
                </span>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    soundEngine.playKeyPress();
                    leaveKostBed();
                  }}
                  data-testid="kost-wake-btn"
                  title="Bangun dari kasur (E / Space / ESC)"
                  className="min-h-[40px] sm:min-h-0 !rounded-[2px]"
                >
                  Bangun
                </Button>
              </div>
            ) : interactionMode === 'BETUAH_SEAT' ? (
              <div
                data-testid="betuah-seat-hud"
                className={`pointer-events-auto inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 max-w-[calc(100vw-1.5rem)] rounded-[2px] bg-district/88 border border-white/15 border-l-[3px] px-3 sm:px-3.5 py-1.5 text-[11.5px] font-medium text-[#f4f5f7] shadow-[0_10px_28px_rgba(0,0,0,0.6)] modal-panel-enter ${
                  activeLocation === 'LAB' ? 'border-l-[#2563eb]' : 'border-l-[#dc2626]'
                }`}
              >
                <span
                  className={`app-mono font-bold ${
                    activeLocation === 'LAB' ? 'text-[#60a5fa]' : 'text-[#fca5a5]'
                  }`}
                >
                  {activeLocation === 'LAB'
                    ? 'Duduk · Ruang Kelas L2'
                    : `Duduk · Lantai ${betuahFloor}`}
                </span>
                {seatedNearbyPlacedFood && (() => {
                  const spec = getBetuahMenuItem(seatedNearbyPlacedFood.item);
                  if (!spec) return null;
                  return (
                    <Button
                      variant="secondary"
                      size="sm"
                      data-testid="eat-placed-food-seat-btn"
                      onClick={() => {
                        soundEngine.playEatSip(spec.isDrink);
                        eatPlacedBetuahFood(seatedNearbyPlacedFood.id);
                      }}
                      className="min-h-[38px] sm:min-h-0 !bg-[#dc2626]/20 hover:!bg-[#dc2626]/35 !border-[#ef4444]/50 !text-[#fecaca]"
                    >
                      <span>
                        {spec.isDrink ? 'Minum' : 'Makan'} {spec.shortLabel} ({seatedNearbyPlacedFood.bitesLeft}/{spec.bites})
                      </span>
                      <Kbd className="hidden sm:inline-flex !bg-white/10 !border-white/20 !text-white">F</Kbd>
                    </Button>
                  );
                })()}
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    soundEngine.playKeyPress();
                    leaveBetuahSeat();
                  }}
                  data-testid="betuah-stand-btn"
                  title="Berdiri (E / ESC)"
                  className="min-h-[40px] sm:min-h-0 !rounded-[2px]"
                >
                  Berdiri
                </Button>
              </div>
            ) : null}
          </div>

          {ridingMotorcycle && interactionMode === 'ROAMING' && (
            <VehicleSpeedometerHud
              vehicle={ridingMotorcycle}
              showTouchControls={showTouchControls}
              onRepairCar={() => requestRepairCar()}
              onDismount={() => requestDismountMotorcycle()}
            />
          )}
        </div>
      )}

      <GtaLoadingScreen progress={sceneLoadProgress} />

      {interactionMode === 'START' && sceneLoadProgress.ready && (
        <DistrictEntry
          touch={showTouchControls}
          name={nameDraft}
          error={nameError}
          edit={value => {
            setNameDraft(value);
            if (nameError) setNameError(null);
          }}
          enter={handleEnterFromStart}
        />
      )}

      {interactionMode === 'PAUSED' && !locatorOpen && (
        <DistrictPause
          resume={handleResume}
          locate={insideLabRoom ? () => setLocatorOpen(true) : undefined}
          panels={[
            <>
              <div
                className="flex flex-wrap items-center justify-between gap-2"
                data-testid="settings-camera-mode"
              >
                <span className="text-[12px] text-[#e2e8f0] font-medium">Mode Kamera</span>
                <SegmentedControl
                  tone="dark"
                  value={cameraMode}
                  options={CAMERA_MODE_OPTIONS}
                  onChange={(mode) => updateSettings({ cameraMode: mode })}
                  ariaLabel="Mode Kamera"
                />
              </div>

              <SliderField
                tone="dark"
                label="Sensitivitas Kamera"
                valueLabel={`${mouseSensitivity.toFixed(1)}x`}
                min={0.2}
                max={2.5}
                step={0.1}
                value={mouseSensitivity}
                onChange={(v) => updateSettings({ mouseSensitivity: v })}
              />

              {cameraMode === 'TPP' && (
                <>
                  <SliderField
                    tone="dark"
                    label="Jarak Kamera TPP"
                    valueLabel={`${tppDistance.toFixed(1)}m`}
                    min={TPP_DISTANCE_MIN}
                    max={TPP_DISTANCE_MAX}
                    step={0.1}
                    value={tppDistance}
                    onChange={(v) => updateSettings({ tppDistance: v })}
                  />

                  <SliderField
                    tone="dark"
                    label="Tinggi Kamera TPP"
                    valueLabel={`${tppHeight.toFixed(2)}m`}
                    min={TPP_HEIGHT_MIN}
                    max={TPP_HEIGHT_MAX}
                    step={0.05}
                    value={tppHeight}
                    onChange={(v) => updateSettings({ tppHeight: v })}
                  />

                  <SliderField
                    tone="dark"
                    label="Kehalusan Kamera TPP"
                    valueLabel={`${tppSmoothness.toFixed(1)}x`}
                    min={TPP_SMOOTHNESS_MIN}
                    max={TPP_SMOOTHNESS_MAX}
                    step={0.1}
                    value={tppSmoothness}
                    onChange={(v) => updateSettings({ tppSmoothness: v })}
                  />
                </>
              )}

              <SliderField
                tone="dark"
                label="Kecepatan Jalan"
                valueLabel={`${moveSpeed.toFixed(1)}x`}
                min={0.5}
                max={2.0}
                step={0.1}
                value={moveSpeed}
                onChange={(v) => updateSettings({ moveSpeed: v })}
              />

              <div
                className="flex flex-wrap items-center justify-between gap-2 pt-0.5"
                data-testid="touch-controls-setting"
              >
                <span className="text-[12px] text-[#e2e8f0] font-medium">
                  Kontrol Sentuh (Mobile)
                </span>
                <SegmentedControl
                  tone="dark"
                  value={touchControlsMode}
                  options={TOUCH_MODE_OPTIONS}
                  onChange={(mode) => updateSettings({ touchControlsMode: mode })}
                  ariaLabel="Kontrol Sentuh Mobile"
                />
              </div>
            </>,
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] text-[#e2e8f0] font-medium">Kualitas Grafis</span>
                <SegmentedControl
                  tone="dark"
                  value={graphicsQuality}
                  options={QUALITY_OPTIONS}
                  onChange={(q) => updateSettings({ graphicsQuality: q })}
                  ariaLabel="Kualitas Grafis"
                />
              </div>

              <SliderField
                tone="dark"
                label="Jarak Render"
                valueLabel={`${renderDistance} m`}
                min={RENDER_DISTANCE_MIN}
                max={RENDER_DISTANCE_MAX}
                step={10}
                value={renderDistance}
                onChange={(v) => updateSettings({ renderDistance: v })}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <span className="text-[12px] text-[#e2e8f0] font-medium">
                  Overlay Performa (F3)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playKeyPress();
                    togglePerfStatsOpen();
                  }}
                  data-testid="toggle-perf-stats-btn"
                  aria-pressed={perfStatsOpen}
                  aria-label="Toggle Performance Stats & Logs (F3)"
                  className={`h-7 px-2.5 rounded-[2px] border app-mono text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    perfStatsOpen
                      ? 'bg-traffic border-traffic text-district'
                      : 'bg-[#05070b] border-white/15 text-[#cbd5e1] hover:border-white/30 hover:text-white'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{perfStatsOpen ? 'Aktif' : 'Nonaktif'}</span>
                </button>
              </div>
            </>,
            <>
              <SliderField
                tone="dark"
                label="Volume Suara"
                valueLabel={audioMuted ? 'Bisu' : `${Math.round(audioVolume * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={audioVolume}
                onChange={(v) => updateSettings({ audioVolume: v, audioMuted: false })}
                rightSlot={
                  <button
                    type="button"
                    onClick={() => updateSettings({ audioMuted: !audioMuted })}
                    aria-label={audioMuted ? 'Nyalakan suara' : 'Bisukan suara'}
                    className={`h-6 px-2 rounded-[2px] border app-mono text-[10px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                      audioMuted
                        ? 'bg-[#dc2626]/20 border-[#ef4444]/50 text-[#fca5a5]'
                        : 'bg-[#05070b] border-white/14 text-[#cbd5e1] hover:text-white'
                    }`}
                  >
                    {audioMuted ? (
                      <VolumeX className="w-3 h-3 text-[#f87171]" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-3 h-3 text-[#22c55e]" aria-hidden="true" />
                    )}
                    <span>{audioMuted ? 'Bisu' : 'Bisukan'}</span>
                  </button>
                }
              />

              <div
                className="flex flex-wrap items-center justify-between gap-2"
                data-testid="pause-voice-input-mode"
              >
                <span className="text-[12px] text-[#e2e8f0] font-medium">Mode Input Voice</span>
                <SegmentedControl
                  tone="dark"
                  value={voiceInputMode}
                  options={VOICE_INPUT_MODE_OPTIONS}
                  onChange={(mode) => updateSettings({ voiceInputMode: mode })}
                  ariaLabel="Mode Input Voice"
                />
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-2"
                data-testid="pause-voice-spatial-mode"
              >
                <span className="text-[12px] text-[#e2e8f0] font-medium">Jangkauan Voice</span>
                <SegmentedControl
                  tone="dark"
                  value={voiceSpatialMode}
                  options={VOICE_SPATIAL_MODE_OPTIONS}
                  onChange={(mode) => updateSettings({ voiceSpatialMode: mode })}
                  ariaLabel="Jangkauan Voice"
                />
              </div>

              <SliderField
                tone="dark"
                label="Volume Voice Chat"
                valueLabel={voiceDeafened ? 'Deafen' : `${Math.round(voiceVolume * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={voiceVolume}
                onChange={(v) => updateSettings({ voiceVolume: v, voiceDeafened: false })}
                rightSlot={
                  <button
                    type="button"
                    data-testid="pause-voice-deafen-btn"
                    onClick={() => updateSettings({ voiceDeafened: !voiceDeafened })}
                    aria-label={voiceDeafened ? 'Matikan deafen voice' : 'Aktifkan deafen voice'}
                    className={`h-6 px-2 rounded-[2px] border app-mono text-[10px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                      voiceDeafened
                        ? 'bg-[#dc2626] border-[#ef4444] text-white'
                        : 'bg-[#05070b] border-white/14 text-[#cbd5e1] hover:text-white'
                    }`}
                  >
                    {voiceDeafened ? (
                      <VolumeX className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-3 h-3 text-[#22c55e]" aria-hidden="true" />
                    )}
                    <span>{voiceDeafened ? 'Deafen' : 'Dengar'}</span>
                  </button>
                }
              />
            </>,
          ]}
        />
      )}

      {insideLabRoom && locatorOpen && interactionMode !== 'START' && (
        <div
          ref={focusDialog}
          className="du-overlay du-locator app-ui"
          data-testid="workstation-locator-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="locator-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLocatorOpen(false);
          }}
        >
          <div className="du-sheet">
            <div className="du-sheet-title">
              <div className="space-y-0.5 min-w-0 pr-2">
                <h2 id="locator-modal-title" className="app-display text-[15px] sm:text-[16px] font-bold text-white truncate">
                  Denah meja praktikum
                </h2>
                <p className="text-[11px] sm:text-[11.5px] text-mist">
                  Pilih meja untuk menghampiri, langsung duduk, atau memantau layar.
                </p>
              </div>
              <Button
                variant="icon"
                size="sm"
                onClick={() => setLocatorOpen(false)}
                aria-label="Tutup denah meja"
                className="text-white hover:bg-white/15 hover:text-white border-transparent hover:border-white/30 size-9 sm:size-7 shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="du-floor app-scroll">
              <div className="du-board">
                Papan tulis dan proyektor
              </div>
              <div className="du-desks">
                {WORKSTATION_IDS.map((pcId) => (
                  <WorkstationLocatorCell key={pcId} pcId={pcId} />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {heldUsbPcId !== null &&
        !locatorOpen &&
        (interactionMode === 'ROAMING' || (interactionMode === 'WORKSTATION' && !isFocusMode)) && (
          <div
            className={`fixed z-20 max-w-[calc(100vw-1.5rem)] app-ui modal-panel-enter rounded-[3px] bg-white border border-rule shadow-[var(--shadow-md)] overflow-hidden ${
              showTouchControls ? 'du-item du-item-touch' : 'du-item'
            }`}
            data-testid="held-usb-indicator"
          >
            <div className="bg-wayfinding px-3 py-0.5 text-[10.5px] font-semibold text-white">
              Perangkat di Tangan
            </div>
            <div className="px-3 py-2 inline-flex items-center gap-2.5 text-[12px] text-print">
              <div className="size-7 rounded-[2px] bg-mist border border-rule flex items-center justify-center shrink-0">
                <Usb className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />
              </div>
              <div className="leading-tight pr-1 min-w-0">
                <div className="font-semibold text-[12px] text-print">
                  USB Flashdisk SanDisk
                </div>
                <div className="text-[11px] text-note">
                  {showTouchControls
                    ? 'Arahkan ke port USB depan CPU lalu ketuk'
                    : 'Klik port USB depan CPU untuk mencolok'}
                </div>
              </div>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => {
                  soundEngine.playUsbAction(false);
                  clearHeldUsb();
                }}
                data-testid="place-usb-desk-btn"
                className="min-h-[34px] sm:min-h-0"
              >
                <span>Taruh</span>
                <Kbd className="hidden sm:inline-flex">G</Kbd>
              </Button>
            </div>
          </div>
        )}

      {heldUsbPcId === null &&
        heldCabinetItem !== null &&
        heldCabinetLabel !== null &&
        !locatorOpen &&
        interactionMode === 'ROAMING' && (
          <div
            className={`fixed z-20 max-w-[calc(100vw-1.5rem)] app-ui modal-panel-enter rounded-[3px] bg-white border border-rule shadow-[var(--shadow-md)] overflow-hidden ${
              showTouchControls ? 'du-item du-item-touch' : 'du-item'
            }`}
            data-testid="held-cabinet-item-indicator"
          >
            <div className="bg-wayfinding px-3 py-0.5 text-[10.5px] font-semibold text-white">
              Alat Lab di Tangan
            </div>
            <div className="px-3 py-2 inline-flex items-center gap-2.5 text-[12px] text-print">
              <div className="size-7 rounded-[2px] bg-mist border border-rule flex items-center justify-center shrink-0">
                <Wrench className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />
              </div>
              <div className="leading-tight pr-1 min-w-0">
                <div className="font-semibold text-[12px] text-print">{heldCabinetLabel}</div>
                <div className="text-[11px] text-note">
                  {heldCabinetItem === 'SPARE_USB'
                    ? 'Colok ke port USB PC atau simpan kembali'
                    : 'Dari Lemari Penyimpanan Lab'}
                </div>
              </div>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => {
                  soundEngine.playCabinetDoor(false);
                  returnCabinetItem();
                  broadcastCurrentRoomEnvironment();
                }}
                data-testid="return-cabinet-item-btn"
                className="min-h-[34px] sm:min-h-0"
              >
                <span>Simpan</span>
                <Kbd className="hidden sm:inline-flex">G</Kbd>
              </Button>
            </div>
          </div>
        )}

      {heldUsbPcId === null &&
        heldCabinetItem === null &&
        heldAcRemote &&
        !locatorOpen &&
        interactionMode === 'ROAMING' && (
          <div
            className={`fixed z-20 w-[316px] max-w-[calc(100vw-1.5rem)] app-ui modal-panel-enter rounded-[3px] bg-white border border-rule shadow-[var(--shadow-md)] overflow-hidden ${
              showTouchControls ? 'du-item du-item-touch' : 'du-item'
            }`}
            data-testid="held-ac-remote-hud"
          >
            <div className="bg-wayfinding px-3 py-1 flex items-center justify-between text-white">
              <span className="text-[11px] font-semibold">Remote AC</span>
              <span className="app-mono text-[11px] font-bold text-[#BAE6FD]">
                {!mainPowerOn ? 'MCB Mati' : acPoweredOn ? `${acTemperature}°C` : 'Mati'}
              </span>
            </div>

            <div className="p-3 space-y-2.5 text-[12px] text-print">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-copy">
                  <span className="inline-flex items-center gap-1">
                    <Snowflake className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />
                    {showTouchControls ? 'Suhu AC' : 'Suhu AC (Scroll / Geser)'}
                  </span>
                  <div className="inline-flex items-center gap-1">
                    <Button
                      variant="secondary"
                      size="xs"
                      disabled={acTemperature <= 16}
                      aria-label="Turunkan suhu AC"
                      onClick={() => {
                        soundEngine.playAcBeep();
                        setAcTemperature(acTemperature - 1);
                        window.dispatchEvent(new CustomEvent('lab-ac-remote-pulse'));
                        broadcastCurrentRoomEnvironment();
                      }}
                    >
                      <Minus className="w-3 h-3" aria-hidden="true" />
                    </Button>
                    <span
                      className="app-mono font-bold text-wayfinding min-w-[34px] text-center"
                      data-testid="remote-hud-temp-val"
                    >
                      {acTemperature}°C
                    </span>
                    <Button
                      variant="secondary"
                      size="xs"
                      disabled={acTemperature >= 28}
                      aria-label="Naikkan suhu AC"
                      onClick={() => {
                        soundEngine.playAcBeep();
                        setAcTemperature(acTemperature + 1);
                        window.dispatchEvent(new CustomEvent('lab-ac-remote-pulse'));
                        broadcastCurrentRoomEnvironment();
                      }}
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
                <input
                  type="range"
                  min={16}
                  max={28}
                  step={1}
                  value={acTemperature}
                  aria-label="Suhu AC"
                  data-testid="ac-temp-scrollbar"
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    soundEngine.playAcBeep();
                    setAcTemperature(next);
                    window.dispatchEvent(new CustomEvent('lab-ac-remote-pulse'));
                    broadcastCurrentRoomEnvironment();
                  }}
                  className="app-slider"
                />
                <div className="flex justify-between app-mono text-[9.5px] text-note">
                  <span>16°C</span>
                  <span>22°C</span>
                  <span>28°C</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant={acPoweredOn ? 'destructive' : 'success'}
                  size="xs"
                  data-testid="remote-hud-power-btn"
                  className="min-h-[34px] sm:min-h-0"
                  onClick={() => {
                    const nextOn = !acPoweredOn;
                    soundEngine.playAcBeep();
                    setAcPoweredOn(nextOn);
                    window.dispatchEvent(new CustomEvent('lab-ac-remote-pulse'));
                    broadcastCurrentRoomEnvironment();
                  }}
                >
                  <Power className="w-3 h-3" aria-hidden="true" />
                  <span>{acPoweredOn ? 'Matikan' : 'Nyalakan'}</span>
                  <Kbd className="hidden sm:inline-flex">R</Kbd>
                </Button>

                <Button
                  variant={acSwingOn ? 'primary' : 'secondary'}
                  size="xs"
                  data-testid="remote-hud-swing-btn"
                  className="min-h-[34px] sm:min-h-0"
                  onClick={() => {
                    const nextSwing = !acSwingOn;
                    soundEngine.playAcBeep();
                    setAcSwingOn(nextSwing);
                    window.dispatchEvent(new CustomEvent('lab-ac-remote-pulse'));
                    broadcastCurrentRoomEnvironment();
                  }}
                >
                  <Wind className="w-3 h-3" aria-hidden="true" />
                  <span>Swing</span>
                  <Kbd className="hidden sm:inline-flex">F</Kbd>
                </Button>

                <Button
                  variant="secondary"
                  size="xs"
                  data-testid="return-ac-remote-btn"
                  className="ml-auto min-h-[34px] sm:min-h-0"
                  onClick={() => {
                    soundEngine.playCabinetDoor(false);
                    returnAcRemote();
                  }}
                >
                  <span>Simpan</span>
                  <Kbd className="hidden sm:inline-flex">G</Kbd>
                </Button>
              </div>
            </div>
          </div>
        )}

      {/* 8. Held Warmindo Betuah Food / Drink HUD (visible while Roaming OR Seated at L1/L2) */}
      {heldBetuahFood &&
        !heldUsbPcId &&
        !heldCabinetItem &&
        !heldAcRemote &&
        (interactionMode === 'ROAMING' || interactionMode === 'BETUAH_SEAT') &&
        !locatorOpen &&
        !projectorModalOpen &&
        !acModalOpen &&
        !serverCiscoModalOpen &&
        !betuahCashierModalOpen &&
        !betuahFridgeModalOpen &&
        !betuahOrderSlipModalOpen &&
        !betuahTvModalOpen &&
        lecturerModal === null && (() => {
          const foodSpec = getBetuahMenuItem(heldBetuahFood);
          if (!foodSpec) return null;
          const FoodIcon = foodSpec.isDrink
            ? CupSoda
            : heldBetuahFood === 'INDOMIE_REBUS'
              ? Soup
              : Utensils;
          return (
            <div
              className="du-item du-betuah fixed z-20 right-2.5 sm:right-4 w-[min(300px,calc(100vw-1.25rem))] rounded-[3px] bg-white/95 border-2 border-[#991B1B] shadow-[var(--shadow-lg)] overflow-hidden app-ui modal-panel-enter"
              style={{
                bottom: showTouchControls
                  ? 'max(9.5rem, calc(env(safe-area-inset-bottom) + 9rem))'
                  : 'max(4.75rem, calc(env(safe-area-inset-bottom) + 4.5rem))',
              }}
              data-testid="held-betuah-food-hud"
            >
              <div className="bg-[#991B1B] px-3 py-1.5 text-white flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 min-w-0">
                  <FoodIcon className="w-3.5 h-3.5 text-[#FDE68A] shrink-0" aria-hidden="true" />
                  <span className="app-mono text-[11.5px] font-bold truncate">
                    {foodSpec.name}
                  </span>
                </div>
                <span
                  className="app-mono text-[10px] font-bold px-1.5 py-0.5 rounded-[2px] bg-white/15 text-[#FDE68A] shrink-0"
                  data-testid="betuah-food-bites-badge"
                >
                  {betuahFoodBitesLeft}/{foodSpec.bites}
                </span>
              </div>
              <div className="p-2.5 flex flex-wrap items-center gap-1.5">
                <Button
                  variant="primary"
                  size="xs"
                  data-testid="betuah-food-eat-btn"
                  className="flex-1 min-h-[34px] sm:min-h-0 bg-[#991B1B] hover:bg-[#7F1D1D] border-[#991B1B]"
                  onClick={() => {
                    if (onEatBetuahFood) {
                      onEatBetuahFood();
                    } else {
                      soundEngine.playEatSip(foodSpec.isDrink);
                      consumeBetuahFoodBite();
                    }
                  }}
                >
                  <span>{foodSpec.isDrink ? 'Minum' : 'Makan'}</span>
                  <Kbd className="hidden sm:inline-flex bg-white/15 border-white/40 text-white">F</Kbd>
                </Button>
                <Button
                  variant="secondary"
                  size="xs"
                  data-testid="betuah-food-place-btn"
                  className="min-h-[34px] sm:min-h-0"
                  onClick={() => {
                    if (onPlaceBetuahFood) {
                      onPlaceBetuahFood();
                    } else {
                      soundEngine.playCabinetDoor(false);
                      clearHeldBetuahFood();
                    }
                  }}
                >
                  <span>Taruh</span>
                  <Kbd className="hidden sm:inline-flex">G</Kbd>
                </Button>
                <Button
                  variant="secondary"
                  size="xs"
                  data-testid="betuah-food-toss-btn"
                  className="min-h-[34px] sm:min-h-0"
                  onClick={() => {
                    if (onTossBetuahFood) {
                      onTossBetuahFood();
                    } else {
                      soundEngine.playFoodToss();
                      clearHeldBetuahFood();
                    }
                  }}
                >
                  <span>Lempar</span>
                  <Kbd className="hidden sm:inline-flex">Q</Kbd>
                </Button>
              </div>
            </div>
          );
        })()}

      {/* 9. Held Warmindo Betuah Lined-Table Order Slip HUD */}
      {heldBetuahOrderSlip &&
        !heldBetuahFood &&
        !heldUsbPcId &&
        !heldCabinetItem &&
        !heldAcRemote &&
        (interactionMode === 'ROAMING' || interactionMode === 'BETUAH_SEAT') &&
        !locatorOpen &&
        !projectorModalOpen &&
        !acModalOpen &&
        !serverCiscoModalOpen &&
        !betuahCashierModalOpen &&
        !betuahFridgeModalOpen &&
        !betuahOrderSlipModalOpen &&
        !betuahTvModalOpen &&
        lecturerModal === null && (() => {
          const tableSpec = getBetuahTableByNumber(heldBetuahOrderSlip.tableNumber);
          const itemQty = Object.values(heldBetuahOrderSlip.items).reduce(
            (sum, q) => sum + (q ?? 0),
            0
          );
          return (
            <div
              className="du-item du-betuah fixed z-20 right-2.5 sm:right-4 w-[min(315px,calc(100vw-1.25rem))] rounded-[3px] bg-[#FFFDF5]/95 border-2 border-[#B45309] shadow-[var(--shadow-lg)] overflow-hidden app-ui modal-panel-enter"
              style={{
                bottom: showTouchControls
                  ? 'max(9.5rem, calc(env(safe-area-inset-bottom) + 9rem))'
                  : 'max(4.75rem, calc(env(safe-area-inset-bottom) + 4.5rem))',
              }}
              data-testid="held-order-slip-hud"
            >
              <div className="bg-[#B45309] px-3 py-1.5 text-white flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 min-w-0">
                  <ClipboardList className="w-3.5 h-3.5 text-[#FEF08A] shrink-0" aria-hidden="true" />
                  <span className="app-mono text-[11.5px] font-bold truncate">
                    {heldBetuahOrderSlip.filled
                      ? `Nota ${tableSpec?.label ?? `Meja ${heldBetuahOrderSlip.tableNumber}`} (${itemQty} item)`
                      : 'Kertas Pesanan Kosong'}
                  </span>
                </div>
                <span className="app-mono text-[10px] font-bold px-1.5 py-0.5 rounded-[2px] bg-white/15 text-[#FEF08A] shrink-0">
                  {heldBetuahOrderSlip.filled ? 'SIAP KASIR' : 'BELUM DIISI'}
                </span>
              </div>
              <div className="px-2.5 pt-2 text-[11px] text-[#78350F] leading-snug">
                {heldBetuahOrderSlip.filled ? (
                  <>
                    Atas nama <strong>{heldBetuahOrderSlip.customerName || 'Pelanggan'}</strong>. Klik / tekan{' '}
                    <Kbd>E</Kbd> di Meja Kasir untuk menyerahkan nota.
                  </>
                ) : (
                  'Tekan F untuk menulis nama, no. meja & menu di kertas pesanan.'
                )}
              </div>
              <div className="p-2.5 flex items-center gap-1.5">
                <Button
                  variant="primary"
                  size="xs"
                  data-testid="held-order-slip-edit-btn"
                  className="flex-1 min-h-[34px] sm:min-h-0 bg-[#991B1B] hover:bg-[#7F1D1D] border-[#991B1B]"
                  onClick={() => {
                    soundEngine.playKeyPress();
                    setBetuahOrderSlipModalOpen(true);
                  }}
                >
                  <span>{heldBetuahOrderSlip.filled ? 'Edit Nota' : 'Tulis Menu'}</span>
                  <Kbd className="hidden sm:inline-flex bg-white/15 border-white/40 text-white">F</Kbd>
                </Button>
                <Button
                  variant="secondary"
                  size="xs"
                  data-testid="held-order-slip-discard-btn"
                  className="min-h-[34px] sm:min-h-0"
                  onClick={() => {
                    soundEngine.playKeyPress();
                    discardBetuahOrderSlip();
                  }}
                >
                  <span>Taruh</span>
                  <Kbd className="hidden sm:inline-flex">G</Kbd>
                </Button>
              </div>
            </div>
          );
        })()}
    </>
  );
}
