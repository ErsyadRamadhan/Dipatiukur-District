import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { LabChatPanel } from './components/lab/LabChatPanel';
import { createPortal } from 'react-dom';
import { soundEngine } from './audio/soundEngine';
import { usePool } from './lab3d/ForklikRoom';
import { startFixedIntroLoadingTimer } from './components/lab/GtaLoadingScreen';
import { LabHud } from './components/lab/LabHud';
import { MobileTouchControls } from './components/lab/MobileTouchControls';
import { MonitorDisplaySurface } from './components/lab/MonitorDisplaySurface';
import { PlayerHealthOverlay } from './components/lab/PlayerHealthOverlay';
import { ProjectorControlModal } from './components/lab/ProjectorControlModal';
import { ProjectorScreenSurface } from './components/lab/ProjectorScreenSurface';
import { WhiteboardToolbar } from './components/lab/WhiteboardToolbar';
import { PartitionQuestionPopup } from './components/lab/PartitionQuestionPopup';
import { WorkstationOperatorBar } from './components/lab/WorkstationOperatorBar';
import type { LabSceneEngine } from './lab3d/LabSceneEngine';
import { multiplayerService } from './multiplayer/multiplayerService';

const AcControlModal = lazy(() =>
  import('./components/lab/AcControlModal').then((m) => ({ default: m.AcControlModal }))
);
const BetuahCashierModal = lazy(() =>
  import('./components/lab/BetuahCashierModal').then((m) => ({ default: m.BetuahCashierModal }))
);
const BetuahFridgeModal = lazy(() =>
  import('./components/lab/BetuahFridgeModal').then((m) => ({ default: m.BetuahFridgeModal }))
);
const BetuahOrderSlipModal = lazy(() =>
  import('./components/lab/BetuahOrderSlipModal').then((m) => ({
    default: m.BetuahOrderSlipModal,
  }))
);
const BetuahTvControlModal = lazy(() =>
  import('./components/lab/BetuahTvControlModal').then((m) => ({
    default: m.BetuahTvControlModal,
  }))
);
const BetuahTvScreenSurface = lazy(() =>
  import('./components/lab/BetuahTvScreenSurface').then((m) => ({
    default: m.BetuahTvScreenSurface,
  }))
);
const ClubDjModal = lazy(() =>
  import('./components/lab/ClubDjModal').then((m) => ({ default: m.ClubDjModal }))
);
const GtaMinimapHud = lazy(() =>
  import('./components/lab/GtaMinimapHud').then((m) => ({ default: m.GtaMinimapHud }))
);
const PerfStatsOverlay = lazy(() =>
  import('./components/lab/PerfStatsOverlay').then((m) => ({ default: m.PerfStatsOverlay }))
);

const AttendanceBookModal = lazy(() =>
  import('./components/lab/LecturerDeskModals').then((m) => ({ default: m.AttendanceBookModal }))
);
const LecturerLaptopModal = lazy(() =>
  import('./components/lab/LecturerDeskModals').then((m) => ({ default: m.LecturerLaptopModal }))
);
const LecturerSeatBar = lazy(() =>
  import('./components/lab/LecturerDeskModals').then((m) => ({ default: m.LecturerSeatBar }))
);
const MobilePcKeyboard = lazy(() =>
  import('./components/lab/MobilePcKeyboard').then((m) => ({ default: m.MobilePcKeyboard }))
);
const MobilePcRecommendationModal = lazy(() =>
  import('./components/lab/MobilePcRecommendationModal').then((m) => ({
    default: m.MobilePcRecommendationModal,
  }))
);
const CableBench = lazy(() => import('./components/lab/CableBench'));
const ForklikPool = lazy(() => import('./components/lab/ForklikPool'));
const ServerCiscoModal = lazy(() =>
  import('./components/lab/ServerCiscoModal').then((m) => ({ default: m.ServerCiscoModal }))
);
const HardwareBenchPanel = lazy(() =>
  import('./components/shell/HardwareBenchPanel').then((m) => ({ default: m.HardwareBenchPanel }))
);
import { useMultiplayerStore } from './multiplayer/useMultiplayerStore';
import { getDesk } from './lab3d/utp/desk';
import { useVoiceStore } from './multiplayer/useVoiceStore';
import { voiceChatService } from './multiplayer/voiceChatService';
import {
  WorkstationProvider,
  WORKSTATION_IDS,
  getWorkstationStore,
  tickBackgroundWorkstations,
  useLabStore,
  type WorkstationId,
} from './store';
import { getBiosScreenSnapshot, setBiosScreenSnapshot } from './store/biosScreenSync';
import { getBootMenuUiSnapshot, getSetupUiSnapshot, setBootMenuUiSnapshot, setSetupUiSnapshot } from './store/screenUiSync';
import { getDesktopScreenSnapshot, setDesktopScreenSnapshot } from './store/desktopScreenSync';

export function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<LabSceneEngine | null>(null);
  const [screenMountEl, setScreenMountEl] = useState<HTMLDivElement | null>(null);
  const [projectorMountEl, setProjectorMountEl] = useState<HTMLDivElement | null>(null);
  const [betuahTvMountEl, setBetuahTvMountEl] = useState<HTMLDivElement | null>(null);
  const [operatorBarHeightPx, setOperatorBarHeightPx] = useState(36);
  const [mobileKeyboardHeightPx, setMobileKeyboardHeightPx] = useState(0);
  const [engineInitError, setEngineInitError] = useState<string | null>(null);
  const voiceAutoJoinedRef = useRef(false);
  const prevMpConnRef = useRef(useMultiplayerStore.getState().connectionState);

  const mpConnectionState = useMultiplayerStore((s) => s.connectionState);
  const session = useMultiplayerStore(s => s.sessionToken);
  const [seat, setSeat] = useState<WorkstationId | null>(null);
  const voiceInputMode = useLabStore((s) => s.voiceInputMode);
  const voiceSpatialMode = useLabStore((s) => s.voiceSpatialMode);
  const voiceVolume = useLabStore((s) => s.voiceVolume);
  const voiceDeafened = useLabStore((s) => s.voiceDeafened);
  const voiceMicDeviceId = useLabStore((s) => s.voiceMicDeviceId);

  const handleMobileMove = useCallback((strafe: number, forward: number, sprint: boolean) => {
    engineRef.current?.setVirtualMove(strafe, forward, sprint);
  }, []);

  const handleMobileInteract = useCallback(() => {
    engineRef.current?.triggerCenterInteract();
  }, []);

  const handleMobilePunch = useCallback(() => {
    engineRef.current?.triggerMeleePunch();
  }, []);

  const handleBeforeChatOpen = useCallback(() => {
    engineRef.current?.exitPointerLock();
    engineRef.current?.clearMovementKeys();
  }, []);

  const interactionMode = useLabStore((s) => s.interactionMode);
  const focusedWorkstationId = useLabStore((s) => s.focusedWorkstationId);
  const isSpectating = useLabStore((s) => s.isSpectating);
  const hardwareModalOpen = useLabStore((s) => s.hardwareModalOpen);
  const projectorModalOpen = useLabStore((s) => s.projectorModalOpen);
  const acModalOpen = useLabStore((s) => s.acModalOpen);
  const serverCiscoModalOpen = useLabStore((s) => s.serverCiscoModalOpen);
  const utpOpen = useLabStore((s) => s.utpOpen);
  const poolTable = usePool(s => s.table);
  const betuahDjModalOpen = useLabStore((s) => s.betuahDjModalOpen);
  const betuahCashierModalOpen = useLabStore((s) => s.betuahCashierModalOpen);
  const betuahFridgeModalOpen = useLabStore((s) => s.betuahFridgeModalOpen);
  const betuahOrderSlipModalOpen = useLabStore((s) => s.betuahOrderSlipModalOpen);
  const betuahTvModalOpen = useLabStore((s) => s.betuahTvModalOpen);
  const pendingBetuahOrdersCount = useLabStore((s) => s.pendingBetuahOrders.length);
  const lecturerModal = useLabStore((s) => s.lecturerModal);
  const mainPowerOn = useLabStore((s) => s.mainPowerOn);
  const acPoweredOn = useLabStore((s) => s.acPoweredOn);
  const activeLocation = useLabStore((s) => s.activeLocation);
  const activeAnnouncement = useLabStore((s) => s.activeAnnouncement);
  const audioMuted = useLabStore((s) => s.audioMuted);
  const locatorOpen = useLabStore((s) => s.locatorOpen);
  const chatOpen = useLabStore((s) => s.chatOpen);

  const startRoaming = useLabStore((s) => s.startRoaming);
  const pauseLab = useLabStore((s) => s.pauseLab);
  const exitFocusMode = useLabStore((s) => s.exitFocusMode);
  const leaveWorkstation = useLabStore((s) => s.leaveWorkstation);
  const leaveWhiteboard = useLabStore((s) => s.leaveWhiteboard);
  const leaveLecturerSeat = useLabStore((s) => s.leaveLecturerSeat);
  const leaveBetuahSeat = useLabStore((s) => s.leaveBetuahSeat);
  const setLocatorOpen = useLabStore((s) => s.setLocatorOpen);
  const setChatOpen = useLabStore((s) => s.setChatOpen);
  const setHardwareModalOpen = useLabStore((s) => s.setHardwareModalOpen);
  const setProjectorModalOpen = useLabStore((s) => s.setProjectorModalOpen);
  const setAcModalOpen = useLabStore((s) => s.setAcModalOpen);
  const setServerCiscoModalOpen = useLabStore((s) => s.setServerCiscoModalOpen);
  const setBetuahDjModalOpen = useLabStore((s) => s.setBetuahDjModalOpen);
  const setBetuahCashierModalOpen = useLabStore((s) => s.setBetuahCashierModalOpen);
  const setBetuahFridgeModalOpen = useLabStore((s) => s.setBetuahFridgeModalOpen);
  const setBetuahOrderSlipModalOpen = useLabStore((s) => s.setBetuahOrderSlipModalOpen);
  const setBetuahTvModalOpen = useLabStore((s) => s.setBetuahTvModalOpen);
  const setLecturerModal = useLabStore((s) => s.setLecturerModal);
  const setActiveAnnouncement = useLabStore((s) => s.setActiveAnnouncement);

  // Initialize 3D Computer Laboratory WebGL + CSS3D Scene & coordinate GTA loading screen until ALL shaders/zones are pre-rendered
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const isJsdomRuntime =
      typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');

    let cancelled = false;
    let engine: LabSceneEngine | null = null;
    let raf1 = 0;
    let raf2 = 0;
    let stopTimer: (() => void) | null = null;
    let unsubPreload: (() => void) | null = null;

    let timerDone = false;
    let introFinished = false;
    let preloadState = {
      stage: 'Mengompilasi Shader & Render GPU Semua Zona',
      detail: 'Menyiapkan seluruh peta Lab, Jl. Dipati Ukur & Warmindo Betuah...',
      done: false,
    };

    const syncLoading = (
      timerProgress?: ReturnType<typeof useLabStore.getState>['sceneLoadProgress']
    ) => {
      if (cancelled || introFinished) return;
      if (timerDone && preloadState.done) {
        introFinished = true;
        useLabStore.getState().setSceneLoadProgress({
          ready: true,
          percent: 100,
          stage: 'Siap Masuk Distrik',
          detail: 'Selamat datang di Dipatiukur District',
        });
        return;
      }
      if (timerDone) {
        useLabStore.getState().setSceneLoadProgress({
          ready: false,
          percent: 97,
          stage: preloadState.stage,
          detail: preloadState.detail,
        });
        return;
      }
      if (timerProgress) {
        useLabStore.getState().setSceneLoadProgress({
          ...timerProgress,
          percent: Math.min(timerProgress.percent, 97),
        });
      }
    };

    const mountEngine = async () => {
      if (cancelled) return;
      try {
        const { LabSceneEngine: EngineClass } = await import('./lab3d/LabSceneEngine');
        if (cancelled) return;
        engine = new EngineClass(el);
        engineRef.current = engine;
        setScreenMountEl(engine.screenMountEl);
        setProjectorMountEl(engine.projectorMountEl);
        setBetuahTvMountEl(engine.betuahTvMountEl);
        setEngineInitError(null);
        unsubPreload = engine.onPreloadProgress((next) => {
          preloadState = next;
          syncLoading();
        });
      } catch (err) {
        stopTimer?.();
        console.error('[DIPATIUKUR-DISTRICT] LabSceneEngine init failed:', err);
        setEngineInitError(
          err instanceof Error ? err.message : 'Gagal menginisialisasi WebGL 3D.'
        );
      }
    };

    let jsdomScreenEl: HTMLDivElement | null = null;
    let jsdomProjectorEl: HTMLDivElement | null = null;
    let jsdomBetuahTvEl: HTMLDivElement | null = null;
    if (isJsdomRuntime) {
      // jsdom has no WebGL; mirror headless LabSceneEngine mount elements & instant transitions synchronously for tests
      jsdomScreenEl = document.createElement('div');
      jsdomScreenEl.style.width = '100%';
      jsdomScreenEl.style.height = '100%';
      jsdomProjectorEl = document.createElement('div');
      jsdomProjectorEl.style.width = '800px';
      jsdomProjectorEl.style.height = '450px';
      jsdomBetuahTvEl = document.createElement('div');
      jsdomBetuahTvEl.style.width = '800px';
      jsdomBetuahTvEl.style.height = '450px';
      el.appendChild(jsdomScreenEl);
      el.appendChild(jsdomProjectorEl);
      el.appendChild(jsdomBetuahTvEl);
      setScreenMountEl(jsdomScreenEl);
      setProjectorMountEl(jsdomProjectorEl);
      setBetuahTvMountEl(jsdomBetuahTvEl);
      setEngineInitError(null);

      let prevMode = useLabStore.getState().interactionMode;
      const unsubJsdom = useLabStore.subscribe((s) => {
        const wasMode = prevMode;
        prevMode = s.interactionMode;
        if (s.interactionMode !== 'TRANSITIONING') return;
        if (
          wasMode === 'WORKSTATION' ||
          wasMode === 'WHITEBOARD' ||
          wasMode === 'LECTURER_SEAT' ||
          wasMode === 'BETUAH_SEAT' ||
          wasMode === 'KOST_SLEEP'
        ) {
          s.finishTransitionToRoaming();
        } else if (s.focusedWorkstationId) {
          s.finishTransitionToWorkstation();
        } else if (s.whiteboardFocused) {
          s.finishTransitionToWhiteboard();
        } else if (s.lecturerSeated) {
          s.finishTransitionToLecturerSeat();
        } else if (s.betuahSeatPose) {
          s.finishTransitionToBetuahSeat();
        } else if (s.kostBedPose) {
          s.finishTransitionToKostSleep();
        }
      });

      const onJsdomKeyDown = (e: KeyboardEvent) => {
        if (e.key.toLowerCase() !== 'e' || e.ctrlKey || e.metaKey || e.altKey) return;
        const activeEl = document.activeElement;
        if (
          activeEl instanceof HTMLElement &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.tagName === 'SELECT' ||
            activeEl.isContentEditable)
        ) {
          return;
        }
        const st = useLabStore.getState();
        if (!st.projectorModalOpen && st.hoveredTarget?.part === 'PROJECTOR') {
          e.preventDefault();
          st.setProjectorModalOpen(true);
        }
      };
      window.addEventListener('keydown', onJsdomKeyDown);

      return () => {
        cancelled = true;
        unsubJsdom();
        window.removeEventListener('keydown', onJsdomKeyDown);
        jsdomScreenEl?.remove();
        jsdomProjectorEl?.remove();
        jsdomBetuahTvEl?.remove();
        setScreenMountEl(null);
        setProjectorMountEl(null);
        setBetuahTvMountEl(null);
        soundEngine.dispose();
      };
    }

    // Paint GTA loading screen immediately BEFORE dynamic 3D world build runs (eliminates blank #0a1628 freeze)
    stopTimer = startFixedIntroLoadingTimer((progress) => {
      if (progress.ready) {
        timerDone = true;
        syncLoading();
      } else {
        syncLoading(progress);
      }
    });
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        void mountEngine();
      });
    });

    return () => {
      cancelled = true;
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      stopTimer?.();
      unsubPreload?.();
      engine?.dispose();
      engineRef.current = null;
      setScreenMountEl(null);
      setProjectorMountEl(null);
      setBetuahTvMountEl(null);
      soundEngine.dispose();
    };
  }, []);

  // Central autonomous tick for non-focused workstations (skipping PCs currently operated remotely)
  useEffect(() => {
    const id = window.setInterval(() => {
      const mp = useMultiplayerStore.getState();
      const remoteOccupied = new Set<WorkstationId>();
      for (const p of mp.players) {
        if (
          p.player_id !== mp.playerId &&
          p.connection_status === 'online' &&
          p.seated_pc_id
        ) {
          remoteOccupied.add(p.seated_pc_id);
        }
      }
      tickBackgroundWorkstations(useLabStore.getState().focusedWorkstationId, remoteOccupied);
    }, 400);
    return () => window.clearInterval(id);
  }, []);

  // Subtle ambient fan hum while operating an active powered-on workstation
  useEffect(() => {
    if (interactionMode !== 'WORKSTATION' || !focusedWorkstationId || audioMuted) {
      soundEngine.updateAmbientFan(false);
      return;
    }

    const store = getWorkstationStore(focusedWorkstationId);
    soundEngine.updateAmbientFan(store.getState().state !== 'OFF');

    const unsub = store.subscribe(
      (s) => s.state,
      (nextState) => {
        soundEngine.updateAmbientFan(nextState !== 'OFF');
      }
    );

    return () => {
      unsub();
      soundEngine.updateAmbientFan(false);
    };
  }, [audioMuted, focusedWorkstationId, interactionMode]);

  // Subtle ambient split-AC airflow hum while inside powered lab
  useEffect(() => {
    const active =
      activeLocation === 'LAB' &&
      mainPowerOn &&
      acPoweredOn &&
      !audioMuted &&
      interactionMode !== 'START' &&
      interactionMode !== 'PAUSED';
    soundEngine.updateAmbientAc(active);
    return () => {
      soundEngine.updateAmbientAc(false);
    };
  }, [acPoweredOn, activeLocation, audioMuted, interactionMode, mainPowerOn]);

  // Auto-dismiss class announcement banner after 10 seconds
  useEffect(() => {
    if (!activeAnnouncement) return;
    const id = window.setTimeout(() => {
      setActiveAnnouncement(null);
    }, 10000);
    return () => window.clearTimeout(id);
  }, [activeAnnouncement, setActiveAnnouncement]);

  // Deliver Warmindo Betuah kitchen orders to their numbered tables when countdown finishes (< 30s)
  useEffect(() => {
    if (pendingBetuahOrdersCount <= 0) return;
    const tick = () => {
      const delivered = useLabStore.getState().deliverDueBetuahOrders(Date.now());
      if (delivered.length > 0) {
        soundEngine.playCashierOrder();
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [pendingBetuahOrdersCount]);

  // Global real-time multiplayer handlers and tab close cleanup
  useEffect(() => {
    multiplayerService.setHandlers({
      onRemoteProjector: (proj) => {
        useLabStore.getState().applyRemoteProjectorState(proj);
      },
      onRemoteRoomLights: (state) => {
        useLabStore.getState().setCeilingLightsOn(state.lightsOn);
      },
      onRemoteRoomEnvironment: (env) => {
        useLabStore.getState().applyRemoteRoomEnvironment(env);
        if (!env.mainPowerOn) {
          const wsIds = Array.from({ length: 16 }, (_, i) =>
            `PC-${String(i + 1).padStart(2, '0')}` as WorkstationId
          );
          for (const pcId of wsIds) {
            const ws = getWorkstationStore(pcId).getState();
            if (ws.state !== 'OFF') ws.forcePowerOff();
            if (ws.monitorPoweredOn) ws.setMonitorPower(false);
          }
        }
      },
      onRemoteAnnouncement: (ann) => {
        soundEngine.playAnnouncementChime();
        useLabStore.getState().setActiveAnnouncement(ann);
      },
      onRemotePunch: (payload) => {
        engineRef.current?.handleRemotePunch(payload);
      },
      onRemoteWorldBikeEvent: (payload) => {
        engineRef.current?.handleRemoteWorldBikeEvent(payload);
      },
      onRemoteWorldBikeSnapshot: (bikes) => {
        engineRef.current?.handleRemoteWorldBikeSnapshot(bikes);
      },
      onRemoteWorldCarEvent: (payload) => {
        engineRef.current?.handleRemoteWorldCarEvent(payload);
      },
      onRemoteWorldCarSnapshot: (cars) => {
        engineRef.current?.handleRemoteWorldCarSnapshot(cars);
      },
      onRemoteBikeHorn: (payload) => {
        engineRef.current?.handleRemoteBikeHorn(payload);
      },
      onRemoteBikeHit: (payload) => {
        engineRef.current?.handleRemoteBikeHit(payload);
      },
      onRemotePartitionChallenge: (challenge) => {
        soundEngine.playAnnouncementChime();
        useLabStore.getState().setSharedPartitionChallenge(challenge);
      },
      onRemoteWhiteboardBroadcast: (payload) => {
        engineRef.current?.applyRemoteWhiteboardAction(payload);
      },
      onRemoteWhiteboardSync: (wbState) => {
        engineRef.current?.syncRemoteWhiteboard(wbState);
      },
      onCablePreview: (id, stamp, cable) => {
        const lab = useLabStore.getState();
        if (!WORKSTATION_IDS.includes(id) || (lab.focusedWorkstationId === id && !lab.isSpectating)) return;
        const desk = getDesk(id);
        if (desk.mode === 'rj45') desk.receive(stamp,'rj45',cable);
      },
      onRemoteWorkstation: (payload, claiming) => {
        if (!WORKSTATION_IDS.includes(payload.pcId)) return;
        const lab = useLabStore.getState();
        if (
          !claiming && lab.interactionMode === 'WORKSTATION' &&
          lab.focusedWorkstationId === payload.pcId &&
          !lab.isSpectating
        ) {
          return;
        }
        if (!getDesk(payload.pcId).receive(payload.updatedAt,payload.mode ?? 'pc',payload.cable)) return;
        if (payload.bootSelection !== undefined)
          setBootMenuUiSnapshot(payload.pcId,payload.bootSelection);
        if (payload.setupScreen)
          setSetupUiSnapshot(payload.pcId,payload.setupScreen);
        const wsStore = getWorkstationStore(payload.pcId);
        wsStore.setState({
          state: payload.state,
          ...(payload.hardware && {hardware: payload.hardware}),
          ...(payload.simulationSpeed && {simulationSpeed: payload.simulationSpeed}),
          ...(payload.postInstallPhase !== undefined && {postInstallPhase: payload.postInstallPhase}),
          monitorPoweredOn: payload.monitorPoweredOn,
          bios: payload.bios,
          disks: payload.disks,
          installer: payload.installer,
          oobe: payload.oobe,
          errorRecovery: payload.errorRecovery,
        });
        if (payload.biosScreen) {
          setBiosScreenSnapshot(payload.pcId, payload.biosScreen);
        }
        if (payload.desktopScreen) {
          setDesktopScreenSnapshot(payload.pcId, payload.desktopScreen);
        }
      },
      onRemoteChatMessage: (msg) => {
        const isOpen = useLabStore.getState().chatOpen;
        useMultiplayerStore.getState().addChatMessage(msg, { incrementUnread: !isOpen });
        if (msg.kind === 'chat') {
          soundEngine.playChatReceive();
          engineRef.current?.showAvatarChatBubble(msg.sender_id, msg.text);
        }
      },
      onRemoteVoiceState: (payload) => {
        voiceChatService.handleRemoteVoiceState(payload);
      },
      onRemoteVoiceOffer: (senderId, payload) => {
        void voiceChatService.handleRemoteOffer(senderId, payload);
      },
      onRemoteVoiceAnswer: (senderId, payload) => {
        void voiceChatService.handleRemoteAnswer(senderId, payload);
      },
      onRemoteVoiceIce: (senderId, payload) => {
        void voiceChatService.handleRemoteIce(senderId, payload);
      },
      onPeerJoined: () => {
        voiceChatService.rebroadcastVoiceState();
      },
      onPeerLeft: (peerId) => {
        voiceChatService.handlePeerLeft(peerId);
      },
    });

    const handleLeave = () => {
      voiceChatService.leaveVoice();
      multiplayerService.disconnectOnUnload();
    };
    window.addEventListener('beforeunload', handleLeave);
    window.addEventListener('pagehide', handleLeave);
    return () => {
      window.removeEventListener('beforeunload', handleLeave);
      window.removeEventListener('pagehide', handleLeave);
      voiceChatService.leaveVoice();
      void multiplayerService.disconnect(true);
    };
  }, []);

  // Auto-join voice chat in default Listener-Only mode once multiplayer connects (never prompts mic)
  // and recover peer connections automatically after a transient network reconnect
  useEffect(() => {
    const prevConn = prevMpConnRef.current;
    prevMpConnRef.current = mpConnectionState;

    if (interactionMode === 'START' || mpConnectionState !== 'connected') {
      if (mpConnectionState === 'offline') {
        voiceAutoJoinedRef.current = false;
      }
      return;
    }
    if (!voiceAutoJoinedRef.current) {
      voiceAutoJoinedRef.current = true;
      voiceChatService.joinAsListener();
    } else if (prevConn === 'reconnecting' && useVoiceStore.getState().joined) {
      voiceChatService.handleNetworkReconnected();
    }
  }, [interactionMode, mpConnectionState]);

  // Unlock Web Audio & retry paused remote audio elements on first lab interaction
  useEffect(() => {
    if (interactionMode === 'START') return;
    const onGestureUnlock = () => {
      if (useVoiceStore.getState().joined) {
        voiceChatService.unlockAudioContext();
      }
    };
    window.addEventListener('pointerdown', onGestureUnlock, { passive: true });
    window.addEventListener('keydown', onGestureUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onGestureUnlock);
      window.removeEventListener('keydown', onGestureUnlock);
    };
  }, [interactionMode]);

  // Sync persisted LabStore voice preferences into voiceChatService
  useEffect(() => {
    voiceChatService.applySettingsFromLabStore();
  }, [voiceInputMode, voiceSpatialMode, voiceVolume, voiceDeafened, voiceMicDeviceId]);

  // Reconnect automatically if already past Start Screen with saved session username
  useEffect(() => {
    if (interactionMode === 'START') return;
    const mp = useMultiplayerStore.getState();
    if (!mp.configured || !mp.username || mp.connectionState === 'connected' || mp.connectionState === 'connecting') {
      return;
    }
    void multiplayerService.connect(mp.username);
  }, [interactionMode]);

  // Authoritative workstation seat claim / release (never claim when spectating)
  const targetPcId = interactionMode === 'WORKSTATION' && !isSpectating ? focusedWorkstationId : null;
  useEffect(() => {
    setSeat(null);
    if (!session || mpConnectionState !== 'connected') return;
    let cancelled = false;
    void multiplayerService.claimWorkstation(targetPcId).then((res) => {
      if (cancelled || !targetPcId) return;
      if (!res.ok) {
        useLabStore.getState().leaveWorkstation();
        return;
      }
      setSeat(targetPcId);
    });
    return () => {
      cancelled = true;
    };
  }, [targetPcId, session, mpConnectionState]);

  const deskReady = interactionMode === 'WORKSTATION' && focusedWorkstationId !== null &&
    (isSpectating || !session || seat === focusedWorkstationId);
  useEffect(() => {
    if (!focusedWorkstationId || !deskReady) return;
    const desk = getDesk(focusedWorkstationId);
    const lab = useLabStore.getState();
    if (!isSpectating && lab.requestCableMode) {
      useLabStore.setState({ requestCableMode: false });
      desk.setMode('rj45');
    }
    if (!isSpectating) desk.practice.cancel();
    const reflect = () => {
      const current = useLabStore.getState();
      if (current.interactionMode === 'WORKSTATION' && current.utpOpen !== (desk.mode === 'rj45'))
        current.setUtpOpen(desk.mode === 'rj45');
    };
    reflect();
    return desk.subscribe(reflect);
  }, [deskReady,focusedWorkstationId,isSpectating]);

  // Synchronize active workstation state with other connected players (skip in Spectate)
  useEffect(() => {
    if (!deskReady || !focusedWorkstationId || isSpectating || !session) return;
    const pcId = focusedWorkstationId;
    const desk = getDesk(pcId);
    let prevBootState = '';

    const pushState = (forcePersist = false) => {
      const mp = useMultiplayerStore.getState();
      if (!mp.sessionToken) return;

      const s = getWorkstationStore(pcId).getState();
      const stateChanged = s.state !== prevBootState;
      prevBootState = s.state;

      const biosSnap = getBiosScreenSnapshot(pcId);
      const desktopSnap = getDesktopScreenSnapshot(pcId);
      const setup = getSetupUiSnapshot(pcId);

      multiplayerService.broadcastWorkstationState(
        {
          pcId,
          state: s.state,
          hardware: s.hardware,
          postInstallPhase: s.postInstallPhase,
          simulationSpeed: s.simulationSpeed,
          bootSelection: s.state === 'BOOT_MENU' ? getBootMenuUiSnapshot(pcId)?.selectedIndex : undefined,
          setupScreen: setup ? {
            edition: setup.edition, licenseAccepted: setup.licenseAccepted,
            upgradeDialogOpen: setup.upgradeDialogOpen,
          } : undefined,
          monitorPoweredOn: s.monitorPoweredOn,
          bios: s.bios,
          disks: s.disks,
          installer: s.installer,
          oobe: s.oobe,
          errorRecovery: s.errorRecovery,
          biosScreen: biosSnap
            ? {
                activeTab: biosSnap.activeTab,
                submenu: biosSnap.submenu,
                sectionTitle: biosSnap.sectionTitle,
                selectedIndex: biosSnap.selectedIndex,
                rows: biosSnap.rows,
                helpTitle: biosSnap.helpTitle,
                helpText: biosSnap.helpText,
                shortcutActionLine: biosSnap.shortcutActionLine,
                statusMsg: biosSnap.statusMsg,
                options: biosSnap.options,
                activeOption: biosSnap.activeOption,
              }
            : null,
          desktopScreen: desktopSnap
            ? {
                windows: desktopSnap.windows,
                activeWindowId: desktopSnap.activeWindowId,
                startMenuOpen: desktopSnap.startMenuOpen,
                nightLight: desktopSnap.nightLight,
                clockDisplay: desktopSnap.clockDisplay,
              }
            : null,
        },
        forcePersist || stateChanged
      );
    };

    pushState(true);
    const off = desk.subscribe(kind => {
      if (kind === 'local') pushState(true);
      if (kind === 'preview') multiplayerService.broadcastCablePreview(pcId);
    });
    let tick = 0;
    const id = window.setInterval(() => {
      if (desk.mode === 'pc' || ++tick % 4 === 0) pushState(false);
    }, 250);
    return () => {
      off();
      window.clearInterval(id);
      if (useLabStore.getState().interactionMode !== 'WORKSTATION') pushState(true);
    };
  }, [focusedWorkstationId, deskReady, isSpectating, session]);

  // Global ESC / Shift+ESC / Tab / T (Chat) navigation between 3D room, Pause Menu, Locator, Chat, and Workstation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (useLabStore.getState().utpOpen) {
        if (e.key === 'Escape' && !document.querySelector('dialog.utp[open]'))
          useLabStore.getState().leaveWorkstation();
        return;
      }
      const activeEl = document.activeElement;
      const typingInField =
        activeEl instanceof HTMLElement &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.isContentEditable);

      if (
        (e.key === 't' || e.key === 'T') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !typingInField &&
        !chatOpen &&
        !locatorOpen &&
        !hardwareModalOpen &&
        !projectorModalOpen &&
        !acModalOpen &&
        !serverCiscoModalOpen &&
        !betuahDjModalOpen &&
        !betuahCashierModalOpen &&
        !betuahFridgeModalOpen &&
        !betuahOrderSlipModalOpen &&
        !betuahTvModalOpen &&
        lecturerModal === null &&
        (interactionMode === 'ROAMING' ||
          interactionMode === 'BETUAH_SEAT' ||
          interactionMode === 'KOST_SLEEP' ||
          interactionMode === 'LECTURER_SEAT')
      ) {
        e.preventDefault();
        engineRef.current?.exitPointerLock();
        engineRef.current?.clearMovementKeys();
        setChatOpen(true);
        return;
      }

      if (e.key === 'Tab') {
        if (chatOpen) return;
        // Let keyboard users move through focused UI controls. Tab in the world still opens the lab plan.
        if (activeEl?.closest('button, input, select, textarea, [role="dialog"], [role="alertdialog"]')) return;
        if (interactionMode === 'ROAMING' || interactionMode === 'PAUSED') {
          const st = useLabStore.getState();
          if (st.activeLocation !== 'LAB' || !st.playerInLabRoom) return;
          e.preventDefault();
          const nextOpen = !st.locatorOpen;
          setLocatorOpen(nextOpen);
          if (nextOpen) {
            engineRef.current?.exitPointerLock();
          }
        }
        return;
      }

      if (e.key !== 'Escape') return;

      if (chatOpen) {
        e.preventDefault();
        setChatOpen(false);
        return;
      }

      if (locatorOpen) {
        e.preventDefault();
        setLocatorOpen(false);
        return;
      }

      if (projectorModalOpen) {
        e.preventDefault();
        setProjectorModalOpen(false);
        return;
      }

      if (acModalOpen) {
        e.preventDefault();
        setAcModalOpen(false);
        return;
      }

      if (serverCiscoModalOpen) {
        e.preventDefault();
        setServerCiscoModalOpen(false);
        return;
      }

      if (betuahDjModalOpen) {
        e.preventDefault();
        setBetuahDjModalOpen(false);
        return;
      }

      if (betuahCashierModalOpen) {
        e.preventDefault();
        setBetuahCashierModalOpen(false);
        return;
      }

      if (betuahFridgeModalOpen) {
        e.preventDefault();
        setBetuahFridgeModalOpen(false);
        return;
      }

      if (betuahOrderSlipModalOpen) {
        e.preventDefault();
        setBetuahOrderSlipModalOpen(false);
        return;
      }

      if (betuahTvModalOpen) {
        e.preventDefault();
        setBetuahTvModalOpen(false);
        return;
      }

      if (lecturerModal !== null) {
        e.preventDefault();
        setLecturerModal(null);
        return;
      }

      if (interactionMode === 'LECTURER_SEAT') {
        e.preventDefault();
        leaveLecturerSeat();
        return;
      }

      if (interactionMode === 'BETUAH_SEAT') {
        e.preventDefault();
        leaveBetuahSeat();
        return;
      }

      if (interactionMode === 'KOST_SLEEP') {
        e.preventDefault();
        useLabStore.getState().leaveKostBed();
        return;
      }

      if (interactionMode === 'WORKSTATION' && focusedWorkstationId) {
        if (isSpectating) {
          e.preventDefault();
          leaveWorkstation();
          return;
        }

        if (hardwareModalOpen) {
          e.preventDefault();
          setHardwareModalOpen(false);
          return;
        }

        const simState = getWorkstationStore(focusedWorkstationId).getState().state;
        const allowBareEscapeLeave = simState === 'OFF' || simState === 'POWERING_ON';

        if (allowBareEscapeLeave || e.shiftKey) {
          e.preventDefault();
          leaveWorkstation();
          return;
        }

        if (useLabStore.getState().isFocusMode) {
          return;
        }

        return;
      }

      if (interactionMode === 'WHITEBOARD') {
        e.preventDefault();
        leaveWhiteboard();
        return;
      }

      if (interactionMode === 'ROAMING') {
        e.preventDefault();
        engineRef.current?.exitPointerLock();
        pauseLab();
      } else if (interactionMode === 'PAUSED') {
        e.preventDefault();
        startRoaming();
        engineRef.current?.requestPointerLock();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    exitFocusMode,
    focusedWorkstationId,
    hardwareModalOpen,
    interactionMode,
    isSpectating,
    leaveWhiteboard,
    leaveLecturerSeat,
    leaveBetuahSeat,
    leaveWorkstation,
    locatorOpen,
    chatOpen,
    pauseLab,
    projectorModalOpen,
    acModalOpen,
    serverCiscoModalOpen,
    betuahDjModalOpen,
    betuahCashierModalOpen,
    betuahFridgeModalOpen,
    betuahOrderSlipModalOpen,
    betuahTvModalOpen,
    lecturerModal,
    setAcModalOpen,
    setServerCiscoModalOpen,
    setBetuahDjModalOpen,
    setBetuahCashierModalOpen,
    setBetuahFridgeModalOpen,
    setBetuahOrderSlipModalOpen,
    setBetuahTvModalOpen,
    setChatOpen,
    setHardwareModalOpen,
    setLecturerModal,
    setLocatorOpen,
    setProjectorModalOpen,
    startRoaming,
  ]);

  // Global KeyV shortcut for Voice Chat (Open Mic toggle / Push-to-Talk hold)
  useEffect(() => {
    const isVoiceKey = (e: KeyboardEvent) =>
      e.code === 'KeyV' || (e.code === '' && e.key.toLowerCase() === 'v');

    const canUseVoiceHotkey = (e: KeyboardEvent): boolean => {
      if (!isVoiceKey(e) || e.ctrlKey || e.metaKey || e.altKey) return false;
      const activeEl = document.activeElement;
      const typingInField =
        activeEl instanceof HTMLElement &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable);
      if (typingInField) return false;
      if (interactionMode === 'START') return false;
      if (
        chatOpen ||
        projectorModalOpen ||
        betuahTvModalOpen ||
        betuahOrderSlipModalOpen ||
        betuahDjModalOpen ||
        serverCiscoModalOpen ||
        utpOpen ||
        lecturerModal !== null
      ) {
        return false;
      }
      if (interactionMode === 'WORKSTATION' && focusedWorkstationId && !isSpectating) {
        const simState = getWorkstationStore(focusedWorkstationId).getState().state;
        if (simState !== 'OFF' && simState !== 'POWERING_ON') {
          return false;
        }
      }
      return true;
    };

    const onVoiceKeyDown = (e: KeyboardEvent) => {
      if (!canUseVoiceHotkey(e)) return;
      if (e.repeat) return;
      e.preventDefault();
      if (!useVoiceStore.getState().micEnabled) {
        engineRef.current?.exitPointerLock();
        engineRef.current?.clearMovementKeys();
      }
      const mode = useLabStore.getState().voiceInputMode;
      if (mode === 'PUSH_TO_TALK') {
        void voiceChatService.setPushToTalkActive(true);
      } else {
        void voiceChatService.toggleMic();
      }
    };

    const onVoiceKeyUp = (e: KeyboardEvent) => {
      if (!isVoiceKey(e)) return;
      if (useLabStore.getState().voiceInputMode === 'PUSH_TO_TALK') {
        void voiceChatService.setPushToTalkActive(false);
      }
    };

    const onVoiceBlur = () => {
      if (useVoiceStore.getState().pttActive) {
        void voiceChatService.setPushToTalkActive(false);
      }
    };

    window.addEventListener('keydown', onVoiceKeyDown);
    window.addEventListener('keyup', onVoiceKeyUp);
    window.addEventListener('blur', onVoiceBlur);
    return () => {
      window.removeEventListener('keydown', onVoiceKeyDown);
      window.removeEventListener('keyup', onVoiceKeyUp);
      window.removeEventListener('blur', onVoiceBlur);
    };
  }, [
    interactionMode,
    focusedWorkstationId,
    isSpectating,
    chatOpen,
    projectorModalOpen,
    betuahTvModalOpen,
    betuahOrderSlipModalOpen,
    betuahDjModalOpen,
    serverCiscoModalOpen,
    utpOpen,
    lecturerModal,
  ]);

  // Keep Focus Mode monitor projection clear of both the bottom Focus bar and any open Mobile PC Keyboard
  useEffect(() => {
    const reserve =
      interactionMode === 'WORKSTATION'
        ? Math.max(36, operatorBarHeightPx) + mobileKeyboardHeightPx
        : 36;
    engineRef.current?.setFocusBottomReservePx(reserve);
  }, [interactionMode, mobileKeyboardHeightPx, operatorBarHeightPx]);

  const activePcId = focusedWorkstationId ?? 'PC-01';
  const getPlayerMapTelemetry = useCallback(
    () => engineRef.current?.getPlayerMapTelemetry() ?? null,
    []
  );
  const getPerfSnapshot = useCallback(
    () => engineRef.current?.getPerfSnapshot() ?? null,
    []
  );
  const handleSetPerfProfilerEnabled = useCallback((enabled: boolean) => {
    engineRef.current?.setPerfProfilerEnabled(enabled);
  }, []);
  const handleForcePerfScan = useCallback(
    () => engineRef.current?.forcePerfSceneScan() ?? [],
    []
  );
  const handleClearPerfLogs = useCallback(() => {
    engineRef.current?.clearPerfLogs();
  }, []);

  return (
    <main className="w-screen h-dvh relative overflow-clip bg-[var(--surface-canvas)]" data-testid="lab-root" data-pool={poolTable}>
      <div ref={containerRef} className="w-full h-full relative du-viewport" />
      {engineInitError && (
        <div className="du-overlay du-front app-ui">
          <div className="du-sheet du-dark max-w-md p-6 space-y-3 overflow-y-auto">
            <div className="text-xs font-mono uppercase tracking-widest text-amber-400">
              DIPATIUKUR DISTRICT · WebGL 3D
            </div>
            <h1 className="text-base font-bold text-white">Gagal Memuat Render 3D</h1>
            <p className="text-xs font-mono text-slate-300 bg-black/35 p-3 rounded border border-white/10 break-words">
              {engineInitError}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white cursor-pointer"
            >
              Muat Ulang Simulasi
            </button>
          </div>
        </div>
      )}

      {interactionMode === 'WORKSTATION' && !deskReady &&
        <div className="fixed inset-0 z-[9999] grid place-items-center bg-neutral-900/80 text-white">
          <button onClick={() => useLabStore.getState().leaveWorkstation()}>Menghubungkan {focusedWorkstationId}… · Batal</button>
        </div>}
      {screenMountEl && !utpOpen && deskReady &&
        focusedWorkstationId &&
        createPortal(
          <WorkstationProvider pcId={focusedWorkstationId}>
            <MonitorDisplaySurface onOpenHardware={() => setHardwareModalOpen(true)} />
          </WorkstationProvider>,
          screenMountEl
        )}

      {deskReady && !utpOpen && focusedWorkstationId && (
        <WorkstationProvider pcId={focusedWorkstationId}>
          <WorkstationOperatorBar onBottomBarHeightChange={setOperatorBarHeightPx} />
          <Suspense fallback={null}>
            <MobilePcKeyboard
              bottomOffsetPx={Math.max(36, operatorBarHeightPx)}
              onHeightChange={setMobileKeyboardHeightPx}
            />
          </Suspense>
          <PartitionQuestionPopup bottomReserve={Math.max(36, operatorBarHeightPx) + mobileKeyboardHeightPx} />
        </WorkstationProvider>
      )}

      {projectorMountEl && createPortal(<ProjectorScreenSurface />, projectorMountEl)}
      {betuahTvMountEl &&
        createPortal(
          <Suspense fallback={null}>
            <BetuahTvScreenSurface />
          </Suspense>,
          betuahTvMountEl
        )}

      {interactionMode === 'WHITEBOARD' && (
        <WhiteboardToolbar
          onClear={() => engineRef.current?.clearWhiteboard()}
          onResetNotes={() => engineRef.current?.resetWhiteboardNotes()}
        />
      )}

      <ProjectorControlModal />
      {poolTable && <Suspense fallback={null}><ForklikPool id={poolTable}/></Suspense>}
      {utpOpen && focusedWorkstationId && deskReady && (
        <Suspense fallback={<div className="fixed inset-0 z-[9999] grid place-items-center bg-neutral-900 text-white">Menyiapkan meja UTP…</div>}>
          <CableBench key={focusedWorkstationId} pcId={focusedWorkstationId} readOnly={isSpectating} />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <AcControlModal />
        <ServerCiscoModal />
        <ClubDjModal />
        <BetuahCashierModal />
        <BetuahFridgeModal />
        <BetuahOrderSlipModal />
        <BetuahTvControlModal />
        <LecturerSeatBar />
        <AttendanceBookModal />
        <LecturerLaptopModal />
      </Suspense>

      <MobileTouchControls
        onMove={handleMobileMove}
        onInteract={handleMobileInteract}
        onPunch={handleMobilePunch}
      />
      <Suspense fallback={null}>
        <GtaMinimapHud getPlayerTelemetry={getPlayerMapTelemetry} />
      </Suspense>
      <PlayerHealthOverlay />
      <Suspense fallback={null}>
        <PerfStatsOverlay
          getPerfSnapshot={getPerfSnapshot}
          onSetProfilerEnabled={handleSetPerfProfilerEnabled}
          onForceScan={handleForcePerfScan}
          onClearLogs={handleClearPerfLogs}
        />
      </Suspense>
      {!engineInitError && (
        <LabHud
          onRequestPointerLock={() => engineRef.current?.requestPointerLock()}
          onEatBetuahFood={() => engineRef.current?.eatHeldBetuahFood()}
          onTossBetuahFood={() => engineRef.current?.tossHeldBetuahFood()}
          onPlaceBetuahFood={() => engineRef.current?.placeOrDropHeldBetuahFood()}
        />
      )}
      <LabChatPanel onBeforeOpen={handleBeforeChatOpen} />
      <Suspense fallback={null}>
        <MobilePcRecommendationModal />
      </Suspense>

      <WorkstationProvider pcId={activePcId}>
        <Suspense fallback={null}>
          <HardwareBenchPanel
            open={hardwareModalOpen}
            onClose={() => setHardwareModalOpen(false)}
          />
        </Suspense>
      </WorkstationProvider>
    </main>
  );
}
export default App;
