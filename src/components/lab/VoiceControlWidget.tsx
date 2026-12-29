import { useEffect, useRef, useState } from 'react';
import {
  HeadphoneOff,
  Headphones,
  Mic,
  MicOff,
  Radio,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import type { VoiceInputMode, VoiceSpatialMode } from '../../multiplayer/types';
import { useVoiceStore } from '../../multiplayer/useVoiceStore';
import { voiceChatService } from '../../multiplayer/voiceChatService';
import { useLabStore } from '../../store';
import { Button, Kbd, SegmentedControl, SliderField } from '../ui';

export const VOICE_INPUT_MODE_OPTIONS: readonly { value: VoiceInputMode; label: string }[] = [
  { value: 'OPEN_MIC', label: 'Open Mic' },
  { value: 'PUSH_TO_TALK', label: 'Push-to-Talk (V)' },
];

export const VOICE_SPATIAL_MODE_OPTIONS: readonly { value: VoiceSpatialMode; label: string }[] = [
  { value: 'PROXIMITY', label: 'Proximity 3D' },
  { value: 'GLOBAL', label: 'Global' },
];

export interface VoiceControlWidgetProps {
  onBeforeOpen?: () => void;
  hudTheme?: 'light' | 'game';
}

export function VoiceControlWidget({
  onBeforeOpen,
  hudTheme = 'light',
}: VoiceControlWidgetProps = {}) {
  const isGameHud = hudTheme === 'game';
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pttHintVisible, setPttHintVisible] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const joined = useVoiceStore((s) => s.joined);
  const role = useVoiceStore((s) => s.role);
  const micEnabled = useVoiceStore((s) => s.micEnabled);
  const micMuted = useVoiceStore((s) => s.micMuted);
  const pttActive = useVoiceStore((s) => s.pttActive);
  const localSpeaking = useVoiceStore((s) => s.localSpeaking);
  const localLevel = useVoiceStore((s) => s.localLevel);
  const errorMessage = useVoiceStore((s) => s.errorMessage);
  const inputDevices = useVoiceStore((s) => s.inputDevices);
  const peerStates = useVoiceStore((s) => s.peerStates);

  const voiceInputMode = useLabStore((s) => s.voiceInputMode);
  const voiceSpatialMode = useLabStore((s) => s.voiceSpatialMode);
  const voiceVolume = useLabStore((s) => s.voiceVolume);
  const voiceDeafened = useLabStore((s) => s.voiceDeafened);
  const voiceMicDeviceId = useLabStore((s) => s.voiceMicDeviceId);
  const updateSettings = useLabStore((s) => s.updateSettings);

  useEffect(() => {
    if (!settingsOpen) return;
    void voiceChatService.refreshInputDevices();
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      setSettingsOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onEscape, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onEscape, true);
    };
  }, [settingsOpen]);

  useEffect(() => {
    if (!pttHintVisible) return;
    const id = window.setTimeout(() => setPttHintVisible(false), 2400);
    return () => window.clearTimeout(id);
  }, [pttHintVisible]);

  const activeVoicePeerCount = Object.values(peerStates).filter((p) => p.joined).length;
  const speakingPeerCount = Object.values(peerStates).filter(
    (p) => p.joined && p.speaking && !p.localMuted
  ).length;

  const isTransmitting =
    joined &&
    micEnabled &&
    !voiceDeafened &&
    (voiceInputMode === 'PUSH_TO_TALK' ? pttActive : !micMuted);

  const handlePrimaryClick = () => {
    soundEngine.playKeyPress();
    voiceChatService.unlockAudioContext();

    if (voiceDeafened) {
      updateSettings({ voiceDeafened: false });
      return;
    }

    if (!joined) {
      voiceChatService.joinAsListener();
      return;
    }

    if (role === 'LISTENER' || !micEnabled) {
      void voiceChatService.toggleMic();
      return;
    }

    if (voiceInputMode === 'PUSH_TO_TALK') {
      setPttHintVisible(true);
      return;
    }

    void voiceChatService.toggleMic();
  };

  let primaryLabel = 'Voice OFF';
  let primaryVariant: 'primary' | 'secondary' | 'destructiveSolid' = 'secondary';
  let iconNode = (
    <Headphones
      className={`w-3.5 h-3.5 ${isGameHud ? 'text-[#cbd5e1]' : 'text-wayfinding'}`}
      aria-hidden="true"
    />
  );

  if (voiceDeafened) {
    primaryLabel = 'Deafen';
    primaryVariant = 'destructiveSolid';
    iconNode = <HeadphoneOff className="w-3.5 h-3.5 text-white" aria-hidden="true" />;
  } else if (!joined) {
    primaryLabel = 'Voice OFF';
    primaryVariant = 'secondary';
    iconNode = (
      <Headphones
        className={`w-3.5 h-3.5 ${isGameHud ? 'text-[#8b95a5]' : 'text-note'}`}
        aria-hidden="true"
      />
    );
  } else if (role === 'LISTENER' || !micEnabled) {
    primaryLabel = 'Dengar';
    primaryVariant = 'secondary';
    iconNode = (
      <Headphones
        className={`w-3.5 h-3.5 ${
          speakingPeerCount > 0
            ? 'text-[#10b981]'
            : isGameHud
              ? 'text-[#e2e6ee]'
              : 'text-wayfinding'
        }`}
        aria-hidden="true"
      />
    );
  } else if (voiceInputMode === 'PUSH_TO_TALK') {
    if (pttActive) {
      primaryLabel = 'Bicara';
      primaryVariant = 'primary';
      iconNode = <Mic className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />;
    } else {
      primaryLabel = 'PTT';
      primaryVariant = 'secondary';
      iconNode = (
        <MicOff
          className={`w-3.5 h-3.5 ${isGameHud ? 'text-[#8b95a5]' : 'text-note'}`}
          aria-hidden="true"
        />
      );
    }
  } else if (!micMuted) {
    primaryLabel = 'Mic ON';
    primaryVariant = 'primary';
    iconNode = (
      <Mic
        className={`w-3.5 h-3.5 ${localSpeaking ? 'text-[#34D399]' : 'text-white'}`}
        aria-hidden="true"
      />
    );
  } else {
    primaryLabel = 'Mic OFF';
    primaryVariant = 'secondary';
    iconNode = <MicOff className="w-3.5 h-3.5 text-[#ef4444]" aria-hidden="true" />;
  }

  const statusPillText = voiceDeafened
    ? 'Deafen'
    : !joined
      ? 'Nonaktif'
      : role === 'LISTENER' || !micEnabled
        ? 'Mode Dengar'
        : voiceInputMode === 'PUSH_TO_TALK'
          ? pttActive
            ? 'PTT Aktif'
            : 'PTT [V]'
          : micMuted
            ? 'Mic Bisu'
            : 'Mic Aktif';

  const levelPct = Math.round(Math.min(1, Math.max(0, localLevel)) * 100);

  return (
    <div ref={rootRef} className="relative inline-flex items-center gap-0.5">
      <Button
        variant={primaryVariant}
        size="sm"
        onPointerDown={() => {
          voiceChatService.unlockAudioContext();
          if (voiceInputMode === 'PUSH_TO_TALK' && joined && micEnabled && !voiceDeafened) {
            void voiceChatService.setPushToTalkActive(true);
          }
        }}
        onPointerUp={() => {
          if (voiceInputMode === 'PUSH_TO_TALK' && pttActive) {
            void voiceChatService.setPushToTalkActive(false);
          }
        }}
        onPointerLeave={() => {
          if (voiceInputMode === 'PUSH_TO_TALK' && pttActive) {
            void voiceChatService.setPushToTalkActive(false);
          }
        }}
        onPointerCancel={() => {
          if (voiceInputMode === 'PUSH_TO_TALK' && pttActive) {
            void voiceChatService.setPushToTalkActive(false);
          }
        }}
        onClick={handlePrimaryClick}
        data-testid="voice-mic-btn"
        aria-pressed={isTransmitting}
        aria-label={
          voiceDeafened
            ? 'Matikan mode deafen voice chat'
            : !joined
              ? 'Gabung voice chat (Mode Dengar)'
              : role === 'LISTENER'
                ? 'Aktifkan mikrofon voice chat (Mode Dengar aktif)'
                : isTransmitting
                  ? 'Bisukan mikrofon voice chat'
                  : 'Nyalakan mikrofon voice chat'
        }
        className={`relative ${isGameHud ? 'du-action' : 'min-h-[34px] sm:min-h-0'} ${
          isTransmitting && (localSpeaking || pttActive) ? 'ring-2 ring-[#10B981]/70' : ''
        }`}
      >
        {iconNode}
        <span className="hidden min-[440px]:inline">{primaryLabel}</span>
        {joined && !voiceDeafened && (
          <Kbd
            className={`hidden sm:inline-flex ${
              isGameHud ? '!bg-white/10 !border-white/15 !text-white/80' : ''
            }`}
          >
            V
          </Kbd>
        )}
        {isTransmitting && (
          <span
            aria-hidden="true"
            className="hidden sm:inline-block w-1.5 h-3 rounded-[1px] bg-white/25 overflow-hidden align-middle"
          >
            <span
              className="block w-full bg-[#34D399] transition-all duration-75"
              style={{ height: `${Math.max(20, levelPct)}%`, marginTop: `${Math.max(0, 100 - Math.max(20, levelPct))}%` }}
            />
          </span>
        )}
      </Button>

      <Button
        variant={settingsOpen ? 'primary' : 'secondary'}
        size="sm"
        onClick={() => {
          soundEngine.playKeyPress();
          voiceChatService.unlockAudioContext();
          const nextOpen = !settingsOpen;
          if (nextOpen) onBeforeOpen?.();
          setSettingsOpen(nextOpen);
        }}
        data-testid="voice-settings-toggle-btn"
        aria-expanded={settingsOpen}
        aria-label="Pengaturan Voice Chat"
        className={isGameHud ? 'du-action' : 'min-h-[34px] sm:min-h-0 px-1.5'}
      >
        <SlidersHorizontal
          className={`w-3.5 h-3.5 ${
            settingsOpen
              ? isGameHud
                ? 'text-traffic'
                : 'text-white'
              : isGameHud
                ? 'text-[#94a3b8]'
                : 'text-wayfinding'
          }`}
          aria-hidden="true"
        />
      </Button>

      {pttHintVisible && !settingsOpen && (
        <div
          data-testid="voice-ptt-hint"
          className="absolute right-0 top-full mt-1.5 w-56 rounded-[3px] bg-print/95 border border-[#38BDF8] px-2.5 py-1.5 text-[11px] text-white shadow-[var(--shadow-lg)] z-30"
        >
          Mode Push-to-Talk aktif. Tahan tombol <span className="app-mono font-bold">V</span> untuk berbicara.
        </div>
      )}

      {settingsOpen && (
        <div
          data-testid="voice-settings-popover"
          className="du-flyout du-voice app-scroll"
        >
          <div className="bg-wayfinding px-3 py-2 text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Radio className="w-3.5 h-3.5 text-[#93C5FD] shrink-0" aria-hidden="true" />
              <span className="app-display text-[12px] font-bold truncate">Voice Chat 3D</span>
              <span
                data-testid="voice-status-pill"
                className="rounded-[2px] bg-white/15 border border-white/25 px-1.5 py-0.5 app-mono text-[9.5px] font-semibold shrink-0"
              >
                {statusPillText}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              aria-label="Tutup pengaturan voice"
              className="p-1 rounded hover:bg-white/15 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="p-3 space-y-3 text-print">
            <div className="flex items-center justify-between gap-2 rounded-[2px] bg-newsprint border border-rule px-2.5 py-1.5 text-[11px]">
              <span className="text-copy">
                {role === 'LISTENER' && joined
                  ? 'Mode Dengar aktif (tanpa mikrofon)'
                  : joined
                    ? 'Terhubung ke saluran suara'
                    : 'Voice chat nonaktif'}
              </span>
              <span className="app-mono font-semibold text-wayfinding shrink-0">
                {activeVoicePeerCount} peer
              </span>
            </div>

            <div className="space-y-1.5" data-testid="voice-input-mode-control">
              <div className="text-[11.5px] font-semibold text-print">Mode Input</div>
              <SegmentedControl
                value={voiceInputMode}
                options={VOICE_INPUT_MODE_OPTIONS}
                onChange={(mode) => updateSettings({ voiceInputMode: mode })}
                ariaLabel="Mode Input Voice"
              />
              <div className="text-[10.5px] text-note">
                {voiceInputMode === 'PUSH_TO_TALK'
                  ? 'Tahan tombol V untuk bicara, lepas untuk diam.'
                  : 'Tekan V atau klik tombol Mic untuk nyalakan/bisukan mikrofon.'}
              </div>
            </div>

            <div className="space-y-1.5" data-testid="voice-spatial-mode-control">
              <div className="text-[11.5px] font-semibold text-print">Jangkauan Suara</div>
              <SegmentedControl
                value={voiceSpatialMode}
                options={VOICE_SPATIAL_MODE_OPTIONS}
                onChange={(mode) => updateSettings({ voiceSpatialMode: mode })}
                ariaLabel="Jangkauan Voice Chat"
              />
              <div className="text-[10.5px] text-note">
                {voiceSpatialMode === 'PROXIMITY'
                  ? 'Suara 3D mengikuti jarak, lantai, dan ruangan (Lab / Betuah / WC / Club).'
                  : 'Semua praktikan terdengar jelas tanpa batasan jarak.'}
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="voice-mic-device-select"
                className="block text-[11.5px] font-semibold text-print"
              >
                Perangkat Mikrofon
              </label>
              <select
                id="voice-mic-device-select"
                data-testid="voice-mic-device-select"
                value={voiceMicDeviceId}
                onChange={(e) => voiceChatService.selectMicDevice(e.target.value)}
                className="w-full rounded-[2px] border border-[#9BBCE8] bg-newsprint px-2 py-1.5 text-[11.5px] text-print focus:bg-white focus:border-wayfinding focus:outline-none"
              >
                <option value="">Default Mikrofon</option>
                {inputDevices.map((dev) => (
                  <option key={dev.deviceId} value={dev.deviceId}>
                    {dev.label}
                  </option>
                ))}
              </select>
            </div>

            <SliderField
              label="Volume Voice"
              valueLabel={voiceDeafened ? 'Deafen' : `${Math.round(voiceVolume * 100)}%`}
              min={0}
              max={1}
              step={0.05}
              value={voiceVolume}
              onChange={(v) => updateSettings({ voiceVolume: v, voiceDeafened: false })}
              rightSlot={
                <Button
                  variant={voiceDeafened ? 'destructiveSolid' : 'secondary'}
                  size="xs"
                  data-testid="voice-deafen-btn"
                  onClick={() => updateSettings({ voiceDeafened: !voiceDeafened })}
                  aria-pressed={voiceDeafened}
                >
                  {voiceDeafened ? (
                    <VolumeX className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3 h-3 text-[#0E9F6E]" aria-hidden="true" />
                  )}
                  <span>{voiceDeafened ? 'Deafen' : 'Dengar'}</span>
                </Button>
              }
            />

            {errorMessage && (
              <div
                data-testid="voice-error-banner"
                className="rounded-[2px] border border-[#FCA5A5] bg-[#FEF2F2] px-2.5 py-1.5 text-[11px] text-[#991B1B]"
              >
                {errorMessage}
              </div>
            )}

            <div className="pt-1 border-t border-rule flex items-center justify-between gap-2">
              {joined ? (
                <>
                  {role === 'LISTENER' && (
                    <Button
                      variant="primary"
                      size="xs"
                      data-testid="voice-enable-mic-btn"
                      onClick={() => void voiceChatService.enableMic()}
                      className="flex-1"
                    >
                      <Mic className="w-3 h-3" aria-hidden="true" />
                      <span>Aktifkan Mic</span>
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="xs"
                    data-testid="voice-leave-btn"
                    onClick={() => voiceChatService.leaveVoice()}
                    className={role === 'LISTENER' ? '' : 'w-full'}
                  >
                    Keluar Voice
                  </Button>
                </>
              ) : (
                <Button
                  variant="primary"
                  size="xs"
                  data-testid="voice-join-listener-btn"
                  onClick={() => {
                    voiceChatService.unlockAudioContext();
                    voiceChatService.joinAsListener();
                  }}
                  className="w-full"
                >
                  <Headphones className="w-3 h-3" aria-hidden="true" />
                  <span>Gabung (Mode Dengar)</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export interface CompactVoiceMicButtonProps {
  variant?: 'workstation-focus' | 'workstation-normal' | 'mobile';
  className?: string;
}

export function CompactVoiceMicButton({
  variant = 'workstation-normal',
  className = '',
}: CompactVoiceMicButtonProps) {
  const joined = useVoiceStore((s) => s.joined);
  const role = useVoiceStore((s) => s.role);
  const micEnabled = useVoiceStore((s) => s.micEnabled);
  const micMuted = useVoiceStore((s) => s.micMuted);
  const pttActive = useVoiceStore((s) => s.pttActive);
  const localSpeaking = useVoiceStore((s) => s.localSpeaking);

  const voiceInputMode = useLabStore((s) => s.voiceInputMode);
  const voiceDeafened = useLabStore((s) => s.voiceDeafened);
  const updateSettings = useLabStore((s) => s.updateSettings);

  const isPttMode = voiceInputMode === 'PUSH_TO_TALK';
  const isTransmitting =
    joined && micEnabled && !voiceDeafened && (isPttMode ? pttActive : !micMuted);

  const handleTap = () => {
    soundEngine.playKeyPress();
    voiceChatService.unlockAudioContext();
    if (voiceDeafened) {
      updateSettings({ voiceDeafened: false });
      return;
    }
    if (!isPttMode || !micEnabled) {
      void voiceChatService.toggleMic();
    }
  };

  if (variant === 'mobile') {
    const label = voiceDeafened
      ? 'Deafen'
      : !joined || role === 'LISTENER'
        ? 'Dengar'
        : isPttMode
          ? pttActive
            ? 'Bicara'
            : 'Tahan'
          : !micMuted
            ? 'Mic ON'
            : 'Mic';

    return (
      <button
        type="button"
        data-testid="mobile-voice-btn"
        aria-pressed={isTransmitting}
        aria-label={isPttMode ? 'Tahan untuk berbicara (Push-to-Talk)' : 'Toggle mikrofon voice chat'}
        onPointerDown={(e) => {
          e.stopPropagation();
          voiceChatService.unlockAudioContext();
          if (isPttMode && !voiceDeafened) {
            void voiceChatService.setPushToTalkActive(true);
          }
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          if (isPttMode) {
            void voiceChatService.setPushToTalkActive(false);
          }
        }}
        onPointerCancel={(e) => {
          e.stopPropagation();
          if (isPttMode) {
            void voiceChatService.setPushToTalkActive(false);
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (!isPttMode || voiceDeafened) {
            handleTap();
          }
        }}
        className={`pointer-events-auto min-h-[44px] min-w-[44px] px-2.5 rounded-[3px] border-2 flex flex-col items-center justify-center gap-0.5 text-[10px] app-mono font-bold transition-colors touch-none shadow-[var(--shadow-md)] ${
          voiceDeafened
            ? 'bg-[#DC2626] border-white text-white'
            : isTransmitting
              ? 'bg-[#047857] border-[#A7F3D0] text-white'
              : 'bg-white/92 border-rule text-print active:bg-mist'
        } ${className}`}
      >
        {voiceDeafened ? (
          <HeadphoneOff className="w-4 h-4" aria-hidden="true" />
        ) : !joined || role === 'LISTENER' ? (
          <Headphones className="w-4 h-4 text-wayfinding" aria-hidden="true" />
        ) : isTransmitting ? (
          <Mic className="w-4 h-4" aria-hidden="true" />
        ) : (
          <MicOff className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
        )}
        <span>{label}</span>
      </button>
    );
  }

  const isFocus = variant === 'workstation-focus';
  const label = voiceDeafened
    ? 'Deafen'
    : !joined || role === 'LISTENER'
      ? 'Dengar'
      : isPttMode
        ? pttActive
          ? 'Bicara'
          : 'PTT'
        : !micMuted
          ? 'Mic ON'
          : 'Mic OFF';

  return (
    <Button
      variant={voiceDeafened ? 'destructiveSolid' : isTransmitting ? 'primary' : 'secondary'}
      size={isFocus ? 'xs' : 'md'}
      data-testid="workstation-voice-btn"
      aria-pressed={isTransmitting}
      aria-label={isPttMode ? 'Tahan untuk berbicara (Push-to-Talk)' : 'Toggle mikrofon voice chat'}
      onMouseDown={(e) => {
        e.preventDefault();
      }}
      onPointerDown={() => {
        voiceChatService.unlockAudioContext();
        if (isPttMode && !voiceDeafened) {
          void voiceChatService.setPushToTalkActive(true);
        }
      }}
      onPointerUp={() => {
        if (isPttMode) {
          void voiceChatService.setPushToTalkActive(false);
        }
      }}
      onPointerLeave={() => {
        if (isPttMode && pttActive) {
          void voiceChatService.setPushToTalkActive(false);
        }
      }}
      onClick={() => {
        if (!isPttMode || voiceDeafened) {
          handleTap();
        }
      }}
      className={`${isFocus ? 'min-h-[34px] sm:min-h-0' : 'shadow-[var(--shadow-md)] min-h-[38px] sm:min-h-0'} ${
        isTransmitting && (localSpeaking || pttActive)
          ? 'bg-[#047857] hover:bg-[#065F46] border-[#059669]'
          : ''
      } ${className}`}
    >
      {voiceDeafened ? (
        <HeadphoneOff className={isFocus ? 'w-3 h-3' : 'w-3.5 h-3.5'} aria-hidden="true" />
      ) : !joined || role === 'LISTENER' ? (
        <Headphones
          className={`${isFocus ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-wayfinding`}
          aria-hidden="true"
        />
      ) : isTransmitting ? (
        <Mic
          className={`${isFocus ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-[#34D399]`}
          aria-hidden="true"
        />
      ) : (
        <MicOff
          className={`${isFocus ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-[#DC2626]`}
          aria-hidden="true"
        />
      )}
      <span className={isFocus ? 'hidden sm:inline' : 'hidden min-[440px]:inline'}>{label}</span>
    </Button>
  );
}
