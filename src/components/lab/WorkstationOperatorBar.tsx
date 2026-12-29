import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Cable,
  Eye,
  HardDrive,
  Keyboard,
  Maximize2,
  MessageSquare,
  Minimize2,
  Monitor,
  Power,
  RotateCcw,
  RotateCw,
  Settings2,
  Usb,
} from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { useMobileLayout } from '../../hooks/useMobileLayout';
import { getDesk } from '../../lab3d/utp/desk';
import { multiplayerService } from '../../multiplayer/multiplayerService';
import { useMultiplayerStore } from '../../multiplayer/useMultiplayerStore';
import {
  getWorkstationStateLabel,
  getWorkstationStore,
  useLabStore,
  useSimulationStore,
  useWorkstationId,
} from '../../store';
import { Button, Kbd, type ButtonSize } from '../ui';
import { MOUSE_ENABLED_PC_STAGES } from './MonitorDisplaySurface';
import { CompactVoiceMicButton } from './VoiceControlWidget';

export interface WorkstationOperatorBarProps {
  onBottomBarHeightChange?: (heightPx: number) => void;
}

export function WorkstationOperatorBar({ onBottomBarHeightChange }: WorkstationOperatorBarProps = {}) {
  const { showTouchControls } = useMobileLayout();
  const pcId = useWorkstationId();
  const simState = useSimulationStore((s) => s.state);
  const monitorPoweredOn = useSimulationStore((s) => s.monitorPoweredOn);
  const bios = useSimulationStore((s) => s.bios);
  const disks = useSimulationStore((s) => s.disks);
  const installer = useSimulationStore((s) => s.installer);
  const hddActivityTick = useSimulationStore((s) => s.hddActivityTick);

  const powerOn = useSimulationStore((s) => s.powerOn);
  const forcePowerOff = useSimulationStore((s) => s.forcePowerOff);
  const toggleMonitorPower = useSimulationStore((s) => s.toggleMonitorPower);
  const rebootToBiosPost = useSimulationStore((s) => s.rebootToBiosPost);
  const toggleDiskAttached = useSimulationStore((s) => s.toggleDiskAttached);
  const resetPcFactory = useSimulationStore((s) => s.resetPcFactory);

  const isFocusMode = useLabStore((s) => s.isFocusMode);
  const isSpectating = useLabStore((s) => s.isSpectating);
  const mainPowerOn = useLabStore((s) => s.mainPowerOn);
  const heldUsbPcId = useLabStore((s) => s.heldUsbPcId);
  const heldCabinetItem = useLabStore((s) => s.heldCabinetItem);
  const hoveredTarget = useLabStore((s) => s.hoveredTarget);
  const enterFocusMode = useLabStore((s) => s.enterFocusMode);
  const exitFocusMode = useLabStore((s) => s.exitFocusMode);
  const clearHeldUsb = useLabStore((s) => s.clearHeldUsb);
  const consumeHeldCabinetItem = useLabStore((s) => s.consumeHeldCabinetItem);
  const focusWorkstation = useLabStore((s) => s.focusWorkstation);
  const leaveWorkstation = useLabStore((s) => s.leaveWorkstation);
  const setHardwareModalOpen = useLabStore((s) => s.setHardwareModalOpen);
  const mobilePcKeyboardOpen = useLabStore((s) => s.mobilePcKeyboardOpen);
  const setMobilePcKeyboardOpen = useLabStore((s) => s.setMobilePcKeyboardOpen);
  const chatOpen = useLabStore((s) => s.chatOpen);
  const toggleChat = useLabStore((s) => s.toggleChat);

  const bottomBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!onBottomBarHeightChange) return;
    const el = bottomBarRef.current;
    if (!el) {
      onBottomBarHeightChange(36);
      return;
    }
    const report = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      onBottomBarHeightChange(h > 0 ? h : isFocusMode ? 44 : 48);
    };
    report();
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => report());
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [isFocusMode, onBottomBarHeightChange, showTouchControls]);

  const myPlayerId = useMultiplayerStore((s) => s.playerId);
  const unreadChatCount = useMultiplayerStore((s) => s.unreadChatCount);
  const occupant = useMultiplayerStore((s) =>
    s.players.find(
      (p) =>
        p.seated_pc_id === pcId &&
        p.player_id !== myPlayerId &&
        p.connection_status === 'online'
    )
  );

  const [hddLedOn, setHddLedOn] = useState(false);
  const [confirmResetPc, setConfirmResetPc] = useState(false);

  useEffect(() => {
    setConfirmResetPc(false);
  }, [pcId]);

  useEffect(() => {
    if (hddActivityTick === 0) return;
    setHddLedOn(true);
    const id = window.setTimeout(() => setHddLedOn(false), 260);
    return () => window.clearTimeout(id);
  }, [hddActivityTick]);

  const usbDisk = disks.find((d) => d.isRemovable);
  const usbAttached = Boolean(usbDisk?.attached);
  const holdingAnyUsb = heldUsbPcId !== null || heldCabinetItem === 'SPARE_USB';
  const isPoweredOn = simState !== 'OFF';
  const showBiosShortcuts =
    !(showTouchControls && mobilePcKeyboardOpen) &&
    (simState === 'BIOS_POST' ||
      simState === 'DEVICE_DETECTION' ||
      simState === 'POST_INSTALL_BOOT' ||
      simState === 'BIOS_SETUP');

  const isPcEscCaptured = simState !== 'OFF' && simState !== 'POWERING_ON';
  const isMouseStage = MOUSE_ENABLED_PC_STAGES.has(simState);

  const inputModeLabel = isMouseStage ? 'Mouse & Keyboard' : 'Keyboard Only';
  const inputShortcutHint =
    simState === 'OFF' || simState === 'POWERING_ON'
      ? 'Power On PC first'
      : simState === 'BIOS_SETUP' ||
          simState === 'BIOS_POST' ||
          simState === 'DEVICE_DETECTION' ||
          simState === 'BOOT_MENU'
        ? 'Arrows · Enter / +/- · F10 Save'
        : simState === 'ERROR_RECOVERY'
          ? 'Insert USB & Set Boot #1 = USB · Reset CPU / Ctrl+Alt+Del'
          : simState === 'WINDOWS_DESKTOP'
            ? 'Click / Drag · Alt+S Start · Alt+F4 Close'
            : isMouseStage
              ? 'Click or Tab / Enter'
              : 'Tab / Arrows · Enter / Space · ESC Back';

  const sendBiosKey = (key: string) => {
    soundEngine.playKeyPress();
    window.dispatchEvent(new CustomEvent('sim-bios-key', { detail: key }));
  };

  const handleConfirmResetPc = () => {
    soundEngine.playPowerClick(false);
    resetPcFactory();
    setConfirmResetPc(false);
    const fresh = getWorkstationStore(pcId).getState();
    multiplayerService.broadcastWorkstationState(
      {
        pcId,
        state: fresh.state,
        hardware: fresh.hardware,
        postInstallPhase: fresh.postInstallPhase,
        simulationSpeed: fresh.simulationSpeed,
        monitorPoweredOn: fresh.monitorPoweredOn,
        bios: fresh.bios,
        disks: fresh.disks,
        installer: fresh.installer,
        oobe: fresh.oobe,
        errorRecovery: fresh.errorRecovery,
        biosScreen: null,
        desktopScreen: null,
      },
      true
    );
  };

  const stateLabel = getWorkstationStateLabel(simState, installer);

  const renderSpectateControls = (btnSize: ButtonSize, darkShell: boolean) => (
    <div
      className={`flex items-center gap-2 ${darkShell ? 'text-newsprint' : 'text-print'}`}
      data-testid="spectate-readonly-bar"
    >
      <span
        data-testid="spectate-mode-badge"
        className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 app-mono text-[10.5px] font-semibold uppercase ${
          darkShell
            ? 'border-[#60A5FA] bg-wayfinding text-white'
            : 'border-wayfinding bg-mist text-wayfinding'
        }`}
      >
        <Eye className="w-3 h-3" aria-hidden="true" />
        <span>WATCHING {occupant ? occupant.username : 'READ-ONLY'}</span>
      </span>
      <span className={`app-mono text-[11px] ${darkShell ? 'text-mist' : 'text-copy'}`}>
        {occupant
          ? `Read-Only Spectate · Watching ${occupant.username} on ${pcId}`
          : `Read-Only Spectate · ${pcId} is currently available`}
      </span>
      {!occupant && (
        <Button
          variant="primary"
          size={btnSize}
          onClick={() => focusWorkstation(pcId)}
          data-testid="spectate-take-control-btn"
        >
          Ambil Kendali
        </Button>
      )}
    </div>
  );

  const renderPeripheralControls = (btnSize: ButtonSize, darkShell: boolean) => (
    <>
      <div
        className={`hidden sm:flex items-center gap-2 pr-2 border-r ${
          darkShell ? 'border-[#1E3A6E]' : 'border-rule'
        }`}
      >
        <div
          className="flex items-center gap-1.5"
          title={isPoweredOn ? 'CPU Power LED: ON' : 'CPU Power LED: OFF'}
        >
          <span
            className={`size-2 rounded-full transition-colors duration-120 ${
              isPoweredOn
                ? 'bg-[#0E9F6E]'
                : darkShell
                  ? 'bg-[#4B648E]'
                  : 'bg-[#9BBCE8]'
            }`}
          />
          <span
            className={`text-[11px] font-semibold app-mono ${
              darkShell ? 'text-mist' : 'text-copy'
            }`}
          >
            CPU
          </span>
        </div>
        <span title="SSD Activity LED" className="inline-flex">
          <HardDrive
            className={`w-3.5 h-3.5 transition-colors duration-120 ${
              hddLedOn
                ? darkShell
                  ? 'text-[#38BDF8]'
                  : 'text-wayfinding'
                : darkShell
                  ? 'text-[#BFDBFE]'
                  : 'text-note'
            }`}
            aria-hidden="true"
          />
        </span>
      </div>

      <Button
        variant={isPoweredOn ? 'destructive' : mainPowerOn ? 'success' : 'secondary'}
        size={btnSize}
        disabled={!isPoweredOn && !mainPowerOn}
        onClick={() => {
          if (isPoweredOn) {
            soundEngine.playPowerClick(false);
            forcePowerOff();
          } else if (mainPowerOn) {
            soundEngine.playPowerClick(true);
            powerOn();
          } else {
            soundEngine.playDoorLocked();
          }
        }}
        title={!mainPowerOn && !isPoweredOn ? 'Listrik Lab Mati (MCB OFF)' : undefined}
        data-testid={isPoweredOn ? 'bezel-power-btn' : 'power-on-btn'}
      >
        <Power className="w-3.5 h-3.5" aria-hidden="true" />
        <span>
          {isPoweredOn ? 'Power Off' : mainPowerOn ? 'Power On' : 'No Power (MCB OFF)'}
          {mainPowerOn && <span className={darkShell ? 'hidden xl:inline' : ''}> CPU</span>}
        </span>
      </Button>

      <Button
        variant="secondary"
        size={btnSize}
        disabled={!monitorPoweredOn && !mainPowerOn}
        onClick={() => {
          if (!monitorPoweredOn && !mainPowerOn) {
            soundEngine.playDoorLocked();
            return;
          }
          soundEngine.playPowerClick(!monitorPoweredOn);
          toggleMonitorPower();
        }}
        title={
          monitorPoweredOn
            ? 'Turn Off Monitor Screen (PC keeps running)'
            : 'Turn On Monitor Screen'
        }
        data-testid="bezel-monitor-power-btn"
        className={!monitorPoweredOn ? 'text-note' : ''}
      >
        <Monitor
          className={`w-3.5 h-3.5 ${monitorPoweredOn ? 'text-[#0E9F6E]' : 'text-note'}`}
          aria-hidden="true"
        />
        <span>{monitorPoweredOn ? 'Monitor On' : 'Monitor Off'}</span>
      </Button>

      {isPoweredOn && (
        <Button
          variant="secondary"
          size={btnSize}
          onClick={() => {
            soundEngine.playRestartRelay();
            rebootToBiosPost();
          }}
          title="Restart CPU"
        >
          <RotateCw className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />
          <span className="hidden sm:inline">Reset</span>
        </Button>
      )}

      {usbDisk && (
        <Button
          variant={
            usbAttached ? 'warning' : holdingAnyUsb ? 'primary' : 'secondary'
          }
          size={btnSize}
          onClick={() => {
            soundEngine.playUsbAction(!usbAttached);
            toggleDiskAttached(usbDisk.key);
            if (!usbAttached) {
              if (heldUsbPcId !== null) {
                clearHeldUsb();
              } else if (heldCabinetItem === 'SPARE_USB') {
                consumeHeldCabinetItem();
              }
            }
          }}
          data-testid="bezel-usb-toggle"
        >
          <Usb className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {usbAttached ? (
              <>
                <span className={darkShell ? 'hidden xl:inline' : ''}>SanDisk </span>USB Connected
              </>
            ) : holdingAnyUsb ? (
              <>
                Plug In<span className={darkShell ? 'hidden xl:inline' : ''}> SanDisk</span> USB
              </>
            ) : (
              <>
                Insert<span className={darkShell ? 'hidden xl:inline' : ''}> SanDisk</span> USB
              </>
            )}
          </span>
        </Button>
      )}

      {showBiosShortcuts && (
        <div
          className={`flex items-center gap-1.5 pl-2 border-l ${
            darkShell ? 'border-[#1E3A6E]' : 'border-rule'
          }`}
        >
          {simState !== 'BIOS_SETUP' ? (
            <>
              <Button
                variant="secondary"
                size={btnSize}
                onClick={() => sendBiosKey('Delete')}
                data-testid="bezel-key-del"
                className="app-mono"
              >
                DEL: Setup
              </Button>
              <Button
                variant="secondary"
                size={btnSize}
                onClick={() => sendBiosKey('F8')}
                data-testid="bezel-key-f8"
                className="app-mono"
              >
                F8: Boot Menu
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                size={btnSize}
                onClick={() => sendBiosKey('F1')}
                className="app-mono"
              >
                F1: Help
              </Button>
              <Button
                variant="destructive"
                size={btnSize}
                onClick={() => sendBiosKey('F10')}
                className="app-mono"
              >
                F10: Save &amp; Exit
              </Button>
            </>
          )}
        </div>
      )}

      <Button
        variant="secondary"
        size={btnSize}
        onClick={() => setHardwareModalOpen(true)}
        data-testid="open-hardware-bench-btn"
      >
        <Settings2 className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />
        <span>
          Hardware<span className={darkShell ? 'hidden xl:inline' : ''}> &amp; Kabel</span>
        </span>
      </Button>

      {!confirmResetPc ? (
        <Button
          variant="destructive"
          size={btnSize}
          onClick={() => setConfirmResetPc(true)}
          data-testid="workspace-reset-pc-btn"
          title={`Reset Pabrik ${pcId}`}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset PC</span>
        </Button>
      ) : (
        <div
            role="group"
            aria-label={`Reset pabrik ${pcId}`}
            className="du-confirm"
          data-testid="confirm-reset-pc-panel"
        >
            <strong>Reset {pcId}?</strong>
            <Button
              variant="secondary"
              size="xs"
              onClick={() => setConfirmResetPc(false)}
              data-testid="cancel-reset-pc-btn"
            >
              Batal
            </Button>
            <Button
              variant="destructiveSolid"
              size="xs"
              onClick={handleConfirmResetPc}
              data-testid="confirm-reset-pc-btn"
            >
              Konfirmasi Reset {pcId}
            </Button>
          </div>
      )}
    </>
  );

  // FOCUS MODE: Flush Deep UNIKOM Navy console strip beneath fullscreen screen
  if (isFocusMode) {
    return (
      <div
        ref={bottomBarRef}
        onMouseDown={(e) => e.preventDefault()}
        className="du-focus-strip app-ui focus-bar-enter"
        style={{ paddingBottom: 'max(0.25rem, env(safe-area-inset-bottom))' }}
        data-testid="focus-mode-bar"
      >
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="primary"
            size="xs"
            onClick={exitFocusMode}
            data-testid="exit-focus-btn"
            className="border-[#60A5FA]/60 min-h-[34px] sm:min-h-0"
          >
            <Minimize2 className="w-3 h-3" aria-hidden="true" />
            <span>Exit Focus</span>
          </Button>

          <Button
            variant="secondary"
            size="xs"
            onClick={leaveWorkstation}
            data-testid="leave-workstation-btn"
            className="min-h-[34px] sm:min-h-0"
          >
            <ArrowLeft className="w-3 h-3 text-wayfinding" aria-hidden="true" />
            <span className="hidden min-[420px]:inline">Kembali ke Lab</span>
            <span className="min-[420px]:hidden">Lab</span>
          </Button>

          <Button
            variant={chatOpen ? 'primary' : 'secondary'}
            size="xs"
            onClick={toggleChat}
            data-testid="workstation-chat-btn"
            aria-expanded={chatOpen}
            aria-label={
              unreadChatCount > 0
                ? `Buka obrolan (${unreadChatCount} belum dibaca)`
                : 'Buka obrolan lab'
            }
            className="min-h-[34px] sm:min-h-0"
          >
            <MessageSquare
              className={`w-3 h-3 ${chatOpen ? 'text-white' : 'text-wayfinding'}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Chat</span>
            {unreadChatCount > 0 && !chatOpen && (
              <span
                data-testid="chat-unread-badge"
                className="inline-flex items-center justify-center min-w-[15px] h-3.5 px-1 rounded-[2px] bg-[#DC2626] text-white app-mono text-[9.5px] font-bold leading-none tabular-nums"
              >
                {unreadChatCount > 99 ? '99+' : unreadChatCount}
              </span>
            )}
          </Button>

          <CompactVoiceMicButton variant="workstation-focus" />

          {showTouchControls && !isSpectating && isPoweredOn && (
            <Button
              variant={mobilePcKeyboardOpen ? 'primary' : 'secondary'}
              size="xs"
              onClick={() => setMobilePcKeyboardOpen(!mobilePcKeyboardOpen)}
              data-testid="toggle-mobile-pc-keyboard-btn"
              className="min-h-[34px] sm:min-h-0"
              aria-pressed={mobilePcKeyboardOpen}
              aria-label="Toggle keyboard virtual PC"
            >
              <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Keyboard</span>
            </Button>
          )}

          <div className="hidden md:flex items-center gap-1.5 pl-1.5 border-l border-[#1E3A6E] shrink-0">
            <span className="app-display text-[11.5px] font-bold px-1.5 py-0.5 rounded-[2px] bg-wayfinding text-white shrink-0">
              {pcId}
            </span>
            <span
              className="app-mono text-[11px] text-[#E2EEFF] whitespace-nowrap"
              data-testid="sim-state-badge"
            >
              {stateLabel} · {bios.bootMode}
            </span>
            {!isSpectating && (
              <span className="hidden 2xl:inline-flex items-center gap-1.5 pl-2 border-l border-[#1E3A6E] text-[10.5px] shrink-0">
                <span className="px-1.5 py-0.5 rounded-[2px] bg-[#132E5B] border border-[#2D5597] text-[#93C5FD] font-semibold">
                  {inputModeLabel}
                </span>
                <span className="app-mono text-rule">{inputShortcutHint}</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 min-w-0 flex-1 justify-start lg:justify-end overflow-x-auto no-scrollbar">
          {isSpectating
            ? renderSpectateControls('xs', true)
            : renderPeripheralControls('xs', true)}
        </div>
      </div>
    );
  }

  // NORMAL MONITOR VIEW: Crisp UNIKOM Blue & White corner bar & bottom deck
  return (
    <div
      className="du-station pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-2.5 sm:px-3.5 py-2 sm:py-2.5 app-ui normal-hud-enter"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
      }}
      data-testid="normal-monitor-view-hud"
    >
      {/* Top Corners: Back to Lab + Workstation Telemetry (left) & Focus button (right) */}
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="pointer-events-auto inline-flex items-center gap-1.5 sm:gap-2.5 rounded-[3px] bg-white/95 border border-rule px-1.5 sm:px-2 py-1 sm:py-1.5 text-[12px] text-print shadow-[var(--shadow-md)] min-w-0"
        >
          <Button
            variant="secondary"
            size="sm"
            onClick={leaveWorkstation}
            data-testid="leave-workstation-btn"
            className="min-h-[36px] sm:min-h-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />
            <span className="hidden min-[440px]:inline">Kembali ke Lab</span>
            <span className="min-[440px]:hidden">Lab</span>
            <Kbd className="hidden sm:inline-flex">
              {!isSpectating && isPcEscCaptured ? 'Shift+ESC' : 'ESC'}
            </Kbd>
          </Button>

          {!isSpectating && (
            <Button variant="secondary" size="sm" onClick={() => getDesk(pcId).setMode('rj45')}
              data-testid="desk-rj45" title="Beralih ke praktikum jaringan">
              <Cable className="w-4 h-4" /> RJ45
            </Button>
          )}
          <div className="flex items-center gap-1.5 sm:gap-2 pr-1 min-w-0">
            <span className="app-display text-[11.5px] sm:text-[12px] font-bold px-1.5 sm:px-2 py-0.5 rounded-[2px] bg-wayfinding text-white shrink-0">
              {pcId}
            </span>
            <span
              className="app-mono text-[10.5px] sm:text-[11px] font-medium text-copy truncate"
              data-testid="sim-state-badge"
            >
              {stateLabel} · {bios.bootMode}
            </span>
            {isSpectating ? (
              <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-wayfinding bg-mist px-2 py-0.5 app-mono text-[10.5px] font-semibold uppercase text-wayfinding shrink-0">
                <Eye className="w-3 h-3" aria-hidden="true" />
                <span>READ-ONLY</span>
              </span>
            ) : (
              <span className="hidden lg:inline-flex items-center gap-1.5 pl-2 border-l border-rule text-[10.5px] shrink-0">
                <span className="px-1.5 py-0.5 rounded-[2px] bg-mist border border-rule text-wayfinding font-semibold">
                  Mode Input: {inputModeLabel}
                </span>
                <span className="app-mono text-note">({inputShortcutHint})</span>
              </span>
            )}
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          <CompactVoiceMicButton variant="workstation-normal" />
          <Button
            variant={chatOpen ? 'primary' : 'secondary'}
            size="md"
            onClick={toggleChat}
            onMouseDown={(e) => e.preventDefault()}
            data-testid="workstation-chat-btn"
            aria-expanded={chatOpen}
            aria-label={
              unreadChatCount > 0
                ? `Buka obrolan (${unreadChatCount} belum dibaca)`
                : 'Buka obrolan lab'
            }
            className="shadow-[var(--shadow-md)] min-h-[38px] sm:min-h-0"
          >
            <MessageSquare
              className={`w-3.5 h-3.5 ${chatOpen ? 'text-white' : 'text-wayfinding'}`}
              aria-hidden="true"
            />
            <span className="hidden min-[440px]:inline">Chat</span>
            {unreadChatCount > 0 && !chatOpen && (
              <span
                data-testid="chat-unread-badge"
                className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-[2px] bg-[#DC2626] text-white app-mono text-[10px] font-bold leading-none tabular-nums"
              >
                {unreadChatCount > 99 ? '99+' : unreadChatCount}
              </span>
            )}
          </Button>

          {showTouchControls && !isSpectating && isPoweredOn && (
            <Button
              variant={mobilePcKeyboardOpen ? 'primary' : 'secondary'}
              size="md"
              onClick={() => setMobilePcKeyboardOpen(!mobilePcKeyboardOpen)}
              onMouseDown={(e) => e.preventDefault()}
              data-testid="toggle-mobile-pc-keyboard-btn"
              className="shadow-[var(--shadow-md)] min-h-[38px] sm:min-h-0"
              aria-pressed={mobilePcKeyboardOpen}
              aria-label="Toggle keyboard virtual PC"
            >
              <Keyboard className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Keyboard</span>
            </Button>
          )}
          <Button
            variant="primary"
            size="md"
            onClick={enterFocusMode}
            onMouseDown={(e) => e.preventDefault()}
            data-testid="focus-mode-btn"
            className="shadow-[var(--shadow-md)] min-h-[38px] sm:min-h-0"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Focus</span>
          </Button>
        </div>
      </div>

      <div className="flex flex-col items-center gap-1.5 max-w-full">
        {!isSpectating && hoveredTarget && (
          <div className="px-3 py-1 rounded-[2px] bg-white/95 border border-wayfinding text-[11px] font-semibold text-print app-mono shadow-[var(--shadow-sm)] max-w-full truncate">
            {hoveredTarget.actionHint}
          </div>
        )}
        <div
          ref={bottomBarRef}
          onMouseDown={(e) => e.preventDefault()}
          className="du-operate pointer-events-auto rounded-[3px] bg-white/96 border border-rule px-2 sm:px-2.5 py-1.5 flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap sm:overflow-visible items-center justify-start sm:justify-center gap-1.5 text-[11.5px] text-copy shadow-[var(--shadow-md)] max-w-full"
        >
          {isSpectating
            ? renderSpectateControls('sm', false)
            : renderPeripheralControls('sm', false)}
        </div>
      </div>
    </div>
  );
}
