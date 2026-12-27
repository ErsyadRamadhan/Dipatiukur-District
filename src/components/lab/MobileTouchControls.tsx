import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Footprints, Hand, Swords } from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { useMobileLayout } from '../../hooks/useMobileLayout';
import { useLabStore } from '../../store';
import { useFuelStore } from '../../store/useFuelStore';
import { CompactVoiceMicButton } from './VoiceControlWidget';

export interface MobileTouchControlsProps {
  onMove: (strafe: number, forward: number, sprint: boolean) => void;
  onInteract: () => void;
  onPunch?: () => void;
}

const JOYSTICK_MAX_RADIUS = 42;

function formatCompactActionLabel(actionHint: string): string {
  const cleaned = actionHint.replace(/^\[[^\]]+\]\s*/i, '').trim();
  if (!cleaned) return 'Interaksi';
  const beforeParen = cleaned.split('(')[0]?.trim() || cleaned;
  return beforeParen.length > 26 ? `${beforeParen.slice(0, 25)}...` : beforeParen;
}

export function MobileTouchControls({ onMove, onInteract, onPunch }: MobileTouchControlsProps) {
  const { showTouchControls, isLandscapePhone } = useMobileLayout();

  const interactionMode = useLabStore((s) => s.interactionMode);
  const hoveredTarget = useLabStore((s) => s.hoveredTarget);
  const playerWasted = useLabStore((s) => s.playerWasted);
  const ridingMotorcycle = useLabStore((s) => s.ridingMotorcycle);
  const locatorOpen = useLabStore((s) => s.locatorOpen);
  const hardwareModalOpen = useLabStore((s) => s.hardwareModalOpen);
  const projectorModalOpen = useLabStore((s) => s.projectorModalOpen);
  const acModalOpen = useLabStore((s) => s.acModalOpen);
  const serverCiscoModalOpen = useLabStore((s) => s.serverCiscoModalOpen);
  const betuahDjModalOpen = useLabStore((s) => s.betuahDjModalOpen);
  const betuahCashierModalOpen = useLabStore((s) => s.betuahCashierModalOpen);
  const betuahFridgeModalOpen = useLabStore((s) => s.betuahFridgeModalOpen);
  const betuahOrderSlipModalOpen = useLabStore((s) => s.betuahOrderSlipModalOpen);
  const betuahTvModalOpen = useLabStore((s) => s.betuahTvModalOpen);
  const lecturerModal = useLabStore((s) => s.lecturerModal);
  const chatOpen = useLabStore((s) => s.chatOpen);

  const servicing = useFuelStore(s => !!s.service);
  const visible =
    !servicing &&
    showTouchControls &&
    interactionMode === 'ROAMING' &&
    !playerWasted &&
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
    !chatOpen &&
    lecturerModal === null;

  const stickRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const vectorRef = useRef<{ strafe: number; forward: number; autoSprint: boolean }>({
    strafe: 0,
    forward: 0,
    autoSprint: false,
  });

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickEngaged, setStickEngaged] = useState(false);
  const [sprintLocked, setSprintLocked] = useState(false);
  const sprintLockedRef = useRef(false);

  useEffect(() => {
    sprintLockedRef.current = sprintLocked;
    if (visible) {
      const v = vectorRef.current;
      onMove(v.strafe, v.forward, sprintLocked || v.autoSprint);
    }
  }, [onMove, sprintLocked, visible]);

  const resetStick = useCallback(() => {
    activePointerIdRef.current = null;
    vectorRef.current = { strafe: 0, forward: 0, autoSprint: false };
    setKnobOffset({ x: 0, y: 0 });
    setStickEngaged(false);
    onMove(0, 0, false);
  }, [onMove]);

  useEffect(() => {
    if (!visible) {
      resetStick();
      return;
    }
    const onBlur = () => resetStick();
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      resetStick();
    };
  }, [resetStick, visible]);

  const updateStickFromClient = (clientX: number, clientY: number) => {
    const rawDx = clientX - centerRef.current.x;
    const rawDy = clientY - centerRef.current.y;
    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(JOYSTICK_MAX_RADIUS, dist);
    const angle = Math.atan2(rawDy, rawDx);
    const kx = dist > 0.001 ? Math.cos(angle) * clampedDist : 0;
    const ky = dist > 0.001 ? Math.sin(angle) * clampedDist : 0;

    const normMag = clampedDist / JOYSTICK_MAX_RADIUS;
    const deadzone = 0.14;
    let strafe = 0;
    let forward = 0;
    if (normMag > deadzone) {
      const scaled = (normMag - deadzone) / (1 - deadzone);
      strafe = (kx / JOYSTICK_MAX_RADIUS) * (scaled / normMag);
      forward = (-ky / JOYSTICK_MAX_RADIUS) * (scaled / normMag);
    }
    const autoSprint = forward > 0.78 && dist > JOYSTICK_MAX_RADIUS * 0.9;
    vectorRef.current = { strafe, forward, autoSprint };
    setKnobOffset({ x: kx, y: ky });
    onMove(strafe, forward, sprintLockedRef.current || autoSprint);
  };

  const handleStickPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (activePointerIdRef.current !== null) return;
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    centerRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    activePointerIdRef.current = e.pointerId;
    setStickEngaged(true);
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events without active pointer capture
    }
    updateStickFromClient(e.clientX, e.clientY);
  };

  const handleStickPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStickFromClient(e.clientX, e.clientY);
  };

  const handleStickPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      stickRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    resetStick();
  };

  if (!visible) return null;

  const stickSizeClass = isLandscapePhone ? 'size-[104px]' : 'size-[116px]';

  return (
    <div
      data-testid="mobile-touch-controls"
      className="pointer-events-none fixed inset-0 z-15 app-ui select-none"
    >
      {/* Bottom-Left Analog Joystick + Sprint Toggle */}
      <div
        className="pointer-events-none fixed flex items-end gap-2.5"
        style={{
          left: 'max(0.85rem, env(safe-area-inset-left))',
          bottom: 'max(0.95rem, env(safe-area-inset-bottom))',
        }}
      >
        <div
          ref={stickRef}
          data-testid="mobile-joystick"
          role="application"
          aria-label="Joystick gerak"
          onPointerDown={handleStickPointerDown}
          onPointerMove={handleStickPointerMove}
          onPointerUp={handleStickPointerUp}
          onPointerCancel={handleStickPointerUp}
          className={`pointer-events-auto relative ${stickSizeClass} rounded-full border-2 transition-colors duration-120 touch-none flex items-center justify-center ${
            stickEngaged
              ? 'bg-[#0A1D3D]/55 border-[#60A5FA] shadow-[0_0_0_2px_rgba(11,102,228,0.3)]'
              : 'bg-[#0A1D3D]/42 border-white/45 shadow-[var(--shadow-md)]'
          }`}
        >
          {/* Directional compass ticks */}
          <span
            className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 w-1 h-2 rounded-[1px] bg-white/60"
            aria-hidden="true"
          />
          <span
            className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 w-1 h-2 rounded-[1px] bg-white/60"
            aria-hidden="true"
          />
          <span
            className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 h-1 w-2 rounded-[1px] bg-white/60"
            aria-hidden="true"
          />
          <span
            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-1 w-2 rounded-[1px] bg-white/60"
            aria-hidden="true"
          />

          {/* Thumb puck */}
          <div
            className={`pointer-events-none size-[46px] rounded-full border-2 flex items-center justify-center shadow-[var(--shadow-md)] transition-colors duration-100 ${
              stickEngaged
                ? 'bg-[#0046A8] border-white'
                : 'bg-white/92 border-[#0046A8]'
            }`}
            style={{
              transform: `translate3d(${knobOffset.x.toFixed(1)}px, ${knobOffset.y.toFixed(1)}px, 0)`,
            }}
          >
            <span
              className={`size-2.5 rounded-full ${stickEngaged ? 'bg-[#93C5FD]' : 'bg-[#0046A8]'}`}
              aria-hidden="true"
            />
          </div>
        </div>

        <button
          type="button"
          data-testid="mobile-sprint-btn"
          aria-pressed={sprintLocked}
          aria-label={sprintLocked ? 'Matikan mode lari' : 'Aktifkan mode lari'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            soundEngine.playKeyPress();
            setSprintLocked((prev) => !prev);
          }}
          className={`pointer-events-auto min-h-[44px] min-w-[44px] px-2.5 rounded-[3px] border-2 flex flex-col items-center justify-center gap-0.5 text-[10px] app-mono font-bold transition-colors touch-none shadow-[var(--shadow-md)] ${
            sprintLocked
              ? 'bg-[#0046A8] border-white text-white'
              : 'bg-white/92 border-[#8EB6E8] text-[#0B1D3A] active:bg-[#EAF2FF]'
          }`}
        >
          <Footprints className="w-4 h-4" aria-hidden="true" />
          <span>Lari</span>
        </button>
      </div>

      {/* Bottom-Right Voice & Context Interact Buttons */}
      <div
        className="pointer-events-none fixed flex flex-col items-end gap-2"
        style={{
          right: 'max(0.85rem, env(safe-area-inset-right))',
          bottom: 'max(0.95rem, env(safe-area-inset-bottom))',
        }}
      >
        <CompactVoiceMicButton variant="mobile" />
        {onPunch && !ridingMotorcycle && (
          <button
            type="button"
            data-testid="mobile-punch-btn"
            aria-label="Tonjok"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              onPunch();
            }}
            className="pointer-events-auto min-h-[48px] min-w-[68px] px-3.5 py-2 rounded-[3px] bg-[#be123c]/95 active:bg-[#881337] border-2 border-white/85 text-white shadow-[var(--shadow-lg)] inline-flex items-center justify-center gap-1.5 text-[11px] app-mono font-bold touch-none"
          >
            <Swords className="w-4 h-4 shrink-0 text-[#fecdd3]" aria-hidden="true" />
            <span>Tonjok</span>
          </button>
        )}
        {hoveredTarget && (
          <button
            type="button"
            data-testid="mobile-interact-btn"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              onInteract();
            }}
            className="pointer-events-auto min-h-[48px] max-w-[210px] px-4 py-2 rounded-[3px] bg-[#0046A8] active:bg-[#002B6B] border-2 border-white text-white shadow-[var(--shadow-lg)] inline-flex items-center gap-2 text-[12px] font-semibold touch-none modal-panel-enter"
          >
            <Hand className="w-4 h-4 shrink-0 text-[#BAE6FD]" aria-hidden="true" />
            <span className="truncate">{formatCompactActionLabel(hoveredTarget.actionHint)}</span>
          </button>
        )}
      </div>
    </div>
  );
}
