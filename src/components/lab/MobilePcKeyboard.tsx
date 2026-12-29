import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  CornerDownLeft,
  Delete,
  Hash,
  Type,
} from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import type { SimulationState } from '../../engine/types';
import { useMobileLayout } from '../../hooks/useMobileLayout';
import { useLabStore, useSimulationStore } from '../../store';
import { MOUSE_ENABLED_PC_STAGES } from './MonitorDisplaySurface';

const FIRMWARE_STAGES = new Set<SimulationState>([
  'BIOS_POST',
  'DEVICE_DETECTION',
  'BIOS_SETUP',
  'BOOT_MENU',
  'POST_INSTALL_BOOT',
  'ERROR_RECOVERY',
]);

const BIOS_CUSTOM_EVENT_KEYS = new Set(['Delete', 'F1', 'F2', 'F8', 'F9', 'F10']);

const QWERTY_ROWS: readonly (readonly string[])[] = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

interface QuickAltShortcut {
  key: string;
  label: string;
  hint: string;
  testId: string;
}

const PARTITION_ALT_SHORTCUTS: readonly QuickAltShortcut[] = [
  { key: 'e', label: 'Alt+E', hint: 'New', testId: 'vkey-alt-e' },
  { key: 'a', label: 'Alt+A', hint: 'Apply', testId: 'vkey-alt-a' },
  { key: 'c', label: 'Alt+C', hint: 'Cancel', testId: 'vkey-alt-c' },
  { key: 'd', label: 'Alt+D', hint: 'Delete', testId: 'vkey-alt-d' },
  { key: 'f', label: 'Alt+F', hint: 'Format', testId: 'vkey-alt-f' },
  { key: 'x', label: 'Alt+X', hint: 'Extend', testId: 'vkey-alt-x' },
  { key: 'n', label: 'Alt+N', hint: 'Next', testId: 'vkey-alt-n' },
  { key: 'r', label: 'Alt+R', hint: 'Refresh', testId: 'vkey-alt-r' },
  { key: 'l', label: 'Alt+L', hint: 'Driver', testId: 'vkey-alt-l' },
];

const SETUP_ALT_SHORTCUTS: readonly QuickAltShortcut[] = [
  { key: 'n', label: 'Alt+N', hint: 'Next', testId: 'vkey-alt-n' },
  { key: 'i', label: 'Alt+I', hint: 'Install', testId: 'vkey-alt-i' },
  { key: 'a', label: 'Alt+A', hint: 'Accept', testId: 'vkey-alt-a' },
  { key: 'c', label: 'Alt+C', hint: 'Custom', testId: 'vkey-alt-c' },
  { key: 'u', label: 'Alt+U', hint: 'Upgrade', testId: 'vkey-alt-u' },
  { key: 'r', label: 'Alt+R', hint: 'Repair', testId: 'vkey-alt-r' },
  { key: 'y', label: 'Alt+Y', hint: 'Yes', testId: 'vkey-alt-y' },
];

const DESKTOP_ALT_SHORTCUTS: readonly QuickAltShortcut[] = [
  { key: 's', label: 'Alt+S', hint: 'Start', testId: 'vkey-alt-s' },
  { key: 'Tab', label: 'Alt+Tab', hint: 'Switch', testId: 'vkey-alt-tab' },
  { key: 'F4', label: 'Alt+F4', hint: 'Close', testId: 'vkey-alt-f4' },
];

function mapKeyToCode(key: string): string {
  if (key === ' ') return 'Space';
  if (key === '+') return 'Equal';
  if (key === '-') return 'Minus';
  if (key.length === 1 && key >= '0' && key <= '9') return `Digit${key}`;
  if (key.length === 1 && ((key >= 'a' && key <= 'z') || (key >= 'A' && key <= 'Z'))) {
    return `Key${key.toUpperCase()}`;
  }
  return key;
}

function setReactInputValue(input: HTMLInputElement, nextValue: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  if (descriptor && typeof descriptor.set === 'function') {
    descriptor.set.call(input, nextValue);
  } else {
    input.value = nextValue;
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

export interface VirtualPcKeyOptions {
  shiftKey?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  isFirmwareStage?: boolean;
}

/**
 * Dispatches a realistic keyboard event into the active PC monitor surface
 * so touch users can operate keyboard-only BIOS, Boot Menu, Windows Setup,
 * and Disk Partition screens without a physical keyboard.
 */
export function dispatchVirtualPcKey(key: string, opts: VirtualPcKeyOptions = {}): void {
  const { shiftKey = false, altKey = false, ctrlKey = false, isFirmwareStage = false } = opts;
  soundEngine.playKeyPress();

  if (isFirmwareStage && !altKey && !ctrlKey && BIOS_CUSTOM_EVENT_KEYS.has(key)) {
    window.dispatchEvent(new CustomEvent('sim-bios-key', { detail: key }));
    return;
  }

  const screenRoot = document.querySelector<HTMLElement>('[data-testid="diegetic-monitor-screen"]');
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const activeInScreen = Boolean(screenRoot && active && screenRoot.contains(active))
    ? active
    : null;

  const target: EventTarget = activeInScreen ?? window;
  const ev = new KeyboardEvent('keydown', {
    key,
    code: mapKeyToCode(key),
    shiftKey,
    altKey,
    ctrlKey,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(ev);

  if (ev.defaultPrevented || !activeInScreen || altKey || ctrlKey) {
    return;
  }

  if (key === 'Enter') {
    if (
      activeInScreen.tagName === 'BUTTON' ||
      (activeInScreen.tagName === 'INPUT' &&
        ['button', 'submit', 'reset'].includes((activeInScreen as HTMLInputElement).type))
    ) {
      activeInScreen.click();
    } else if (activeInScreen.tagName === 'INPUT') {
      const form = (activeInScreen as HTMLInputElement).form;
      if (form) {
        form.requestSubmit?.();
      }
    }
    return;
  }

  if (key === ' ') {
    if (
      activeInScreen.tagName === 'BUTTON' ||
      (activeInScreen.tagName === 'INPUT' &&
        ['checkbox', 'radio'].includes((activeInScreen as HTMLInputElement).type))
    ) {
      activeInScreen.click();
    }
    return;
  }

  if (activeInScreen.tagName === 'SELECT' && (key === 'ArrowDown' || key === 'ArrowUp')) {
    const select = activeInScreen as HTMLSelectElement;
    if (select.options.length > 0) {
      const delta = key === 'ArrowDown' ? 1 : -1;
      const nextIdx = Math.max(0, Math.min(select.options.length - 1, select.selectedIndex + delta));
      if (nextIdx !== select.selectedIndex) {
        select.selectedIndex = nextIdx;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    return;
  }

  if (activeInScreen.tagName === 'INPUT') {
    const input = activeInScreen as HTMLInputElement;
    if (['checkbox', 'radio', 'button', 'submit', 'reset'].includes(input.type)) {
      return;
    }
    if (key === 'Backspace') {
      const curr = input.value;
      if (curr.length > 0) {
        setReactInputValue(input, curr.slice(0, -1));
      }
      return;
    }
    if (key.length === 1) {
      if (input.type === 'number' && !/^[0-9]$/.test(key)) {
        return;
      }
      setReactInputValue(input, `${input.value}${key}`);
    }
  }
}

export interface MobilePcKeyboardProps {
  bottomOffsetPx?: number;
  onHeightChange?: (heightPx: number) => void;
}

type KeypadDrawerMode = 'NONE' | 'NUM' | 'ALPHA';

export function MobilePcKeyboard({
  bottomOffsetPx = 44,
  onHeightChange,
}: MobilePcKeyboardProps) {
  const { showTouchControls, isLandscapePhone } = useMobileLayout();
  const simState = useSimulationStore((s) => s.state);
  const interactionMode = useLabStore((s) => s.interactionMode);
  const isSpectating = useLabStore((s) => s.isSpectating);
  const hardwareModalOpen = useLabStore((s) => s.hardwareModalOpen);
  const locatorOpen = useLabStore((s) => s.locatorOpen);
  const chatOpen = useLabStore((s) => s.chatOpen);
  const mobilePcKeyboardOpen = useLabStore((s) => s.mobilePcKeyboardOpen);
  const setMobilePcKeyboardOpen = useLabStore((s) => s.setMobilePcKeyboardOpen);

  const [drawerMode, setDrawerMode] = useState<KeypadDrawerMode>('NONE');
  const [altArmed, setAltArmed] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const prevStageKindRef = useRef<'NONE' | 'KEYBOARD' | 'MOUSE'>('NONE');

  const isMouseStage = MOUSE_ENABLED_PC_STAGES.has(simState);
  const isFirmwareStage = FIRMWARE_STAGES.has(simState);
  const isPartitionStage = simState === 'DISK_SELECTION' || simState === 'PARTITION_MANAGEMENT';
  const isDesktopStage = simState === 'WINDOWS_DESKTOP';
  const isErrorRecoveryStage = simState === 'ERROR_RECOVERY';

  // Auto-open virtual keyboard on keyboard-only stages, auto-collapse on touch-friendly mouse stages
  useEffect(() => {
    if (!showTouchControls || interactionMode !== 'WORKSTATION' || isSpectating) {
      prevStageKindRef.current = 'NONE';
      return;
    }
    if (simState === 'OFF' || simState === 'POWERING_ON') {
      prevStageKindRef.current = 'NONE';
      return;
    }
    const nextKind = isMouseStage ? 'MOUSE' : 'KEYBOARD';
    if (prevStageKindRef.current !== nextKind) {
      prevStageKindRef.current = nextKind;
      setMobilePcKeyboardOpen(nextKind === 'KEYBOARD');
    }
  }, [interactionMode, isMouseStage, isSpectating, setMobilePcKeyboardOpen, showTouchControls, simState]);

  // Reset sticky ALT when switching simulation stage
  useEffect(() => {
    setAltArmed(false);
  }, [simState]);

  // Close numeric row automatically when leaving Disk Partitioning
  useEffect(() => {
    if (!isPartitionStage) {
      setDrawerMode((prev) => (prev === 'NUM' ? 'NONE' : prev));
    }
  }, [isPartitionStage]);

  const visible =
    showTouchControls &&
    mobilePcKeyboardOpen &&
    interactionMode === 'WORKSTATION' &&
    !isSpectating &&
    !chatOpen &&
    !hardwareModalOpen &&
    !locatorOpen &&
    simState !== 'OFF' &&
    simState !== 'POWERING_ON';

  useEffect(() => {
    if (!onHeightChange) return;
    if (!visible) {
      onHeightChange(0);
      return;
    }
    const el = rootRef.current;
    if (!el) return;
    const report = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      onHeightChange(h > 0 ? h : isLandscapePhone ? 104 : 132);
    };
    report();
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => report());
      ro.observe(el);
      return () => {
        ro.disconnect();
        onHeightChange(0);
      };
    }
    return () => onHeightChange(0);
  }, [drawerMode, isLandscapePhone, onHeightChange, visible]);

  if (!visible) return null;

  const fire = (
    key: string,
    opts?: { shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean }
  ) => {
    const useAlt = Boolean(opts?.altKey || altArmed);
    if (altArmed) {
      setAltArmed(false);
    }
    dispatchVirtualPcKey(key, {
      shiftKey: opts?.shiftKey,
      altKey: useAlt,
      ctrlKey: opts?.ctrlKey,
      isFirmwareStage,
    });
  };

  const toggleDrawer = (target: 'NUM' | 'ALPHA') => {
    setDrawerMode((prev) => (prev === target ? 'NONE' : target));
  };

  const preventFocusLoss = (e: { preventDefault: () => void }) => {
    e.preventDefault();
  };

  const keyBtnBase =
    'inline-flex items-center justify-center rounded-[2px] border border-[#2D5597] bg-tarmac active:bg-wayfinding text-newsprint app-mono font-semibold select-none touch-none transition-colors';

  const altQuickBtnBase =
    'inline-flex items-center gap-1 rounded-[2px] border border-traffic/60 bg-[#3B2A0C] active:bg-[#B45309] text-[#FEF3C7] app-mono font-semibold min-h-[34px] px-2 text-[10.5px] shrink-0 touch-none transition-colors';

  const padBtnH = isLandscapePhone ? 'min-h-[36px]' : 'min-h-[42px]';

  const quickAltShortcuts: readonly QuickAltShortcut[] = isPartitionStage
    ? PARTITION_ALT_SHORTCUTS
    : isDesktopStage
      ? DESKTOP_ALT_SHORTCUTS
      : !isFirmwareStage
        ? SETUP_ALT_SHORTCUTS
        : [];

  return (
    <div
      ref={rootRef}
      data-testid="mobile-pc-keyboard"
      onMouseDown={preventFocusLoss}
      onPointerDown={preventFocusLoss}
      className="du-keyboard fixed left-0 right-0 z-30 bg-district/96 border-t border-white/20 px-2 py-1.5 text-newsprint app-ui shadow-[0_-6px_20px_rgba(6,20,44,0.45)]"
      style={{ bottom: `${bottomOffsetPx}px` }}
    >
      <div className="max-w-xl mx-auto space-y-1.5">
        {/* Row 1: Scrollable Function Keys, Sticky ALT & 1-Tap Alt+Huruf + Pinned Hide Button */}
        <div className="flex items-center gap-1 min-w-0">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 flex-1 py-0.5">
            <button
              type="button"
              data-testid="vkey-esc"
              onMouseDown={preventFocusLoss}
              onPointerDown={preventFocusLoss}
              onClick={() => fire('Escape')}
              className={`${keyBtnBase} min-h-[34px] px-2.5 text-[11px] shrink-0`}
            >
              ESC
            </button>

            {/* Sticky ALT Modifier (works with ABC letters, Tab, ArrowLeft, F4) */}
            <button
              type="button"
              data-testid="vkey-alt"
              aria-pressed={altArmed}
              onMouseDown={preventFocusLoss}
              onPointerDown={preventFocusLoss}
              onClick={() => {
                soundEngine.playKeyPress();
                setAltArmed((prev) => !prev);
              }}
              className={`inline-flex items-center justify-center rounded-[2px] border min-h-[34px] px-2.5 text-[11px] app-mono font-bold shrink-0 touch-none transition-colors ${
                altArmed
                  ? 'bg-[#D97706] border-[#FDE68A] text-white shadow-sm'
                  : 'bg-[#1A2F5A] border-[#3B69B5] text-[#FDE68A]'
              }`}
            >
              ALT{altArmed ? ' ●' : ''}
            </button>

            {isFirmwareStage ? (
              <>
                {isErrorRecoveryStage && (
                  <button
                    type="button"
                    data-testid="vkey-ctrl-alt-del"
                    onMouseDown={preventFocusLoss}
                    onPointerDown={preventFocusLoss}
                    onClick={() => fire('Delete', { ctrlKey: true, altKey: true })}
                    className={altQuickBtnBase}
                  >
                    Ctrl+Alt+Del
                  </button>
                )}
                <button
                  type="button"
                  data-testid="vkey-del"
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => fire('Delete')}
                  className={`${keyBtnBase} min-h-[34px] px-2.5 text-[11px] shrink-0`}
                >
                  DEL
                </button>
                <button
                  type="button"
                  data-testid="vkey-f1"
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => fire('F1')}
                  className={`${keyBtnBase} min-h-[34px] px-2.5 text-[11px] shrink-0`}
                >
                  F1
                </button>
                <button
                  type="button"
                  data-testid="vkey-f8"
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => fire('F8')}
                  className={`${keyBtnBase} min-h-[34px] px-2.5 text-[11px] shrink-0`}
                >
                  F8
                </button>
                <button
                  type="button"
                  data-testid="vkey-f9"
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => fire('F9')}
                  className={`${keyBtnBase} min-h-[34px] px-2.5 text-[11px] shrink-0`}
                >
                  F9
                </button>
                <button
                  type="button"
                  data-testid="vkey-f10"
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => fire('F10')}
                  className="inline-flex items-center justify-center rounded-[2px] border border-[#F87171] bg-[#7F1D1D] active:bg-[#991B1B] text-white app-mono font-bold min-h-[34px] px-2.5 text-[11px] shrink-0 touch-none"
                >
                  F10
                </button>
                <button
                  type="button"
                  data-testid="vkey-minus"
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => fire('-')}
                  className={`${keyBtnBase} min-h-[34px] min-w-[34px] text-[13px] shrink-0`}
                >
                  -
                </button>
                <button
                  type="button"
                  data-testid="vkey-plus"
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => fire('+')}
                  className={`${keyBtnBase} min-h-[34px] min-w-[34px] text-[13px] shrink-0`}
                >
                  +
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="vkey-alpha-toggle"
                  aria-pressed={drawerMode === 'ALPHA'}
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => toggleDrawer('ALPHA')}
                  className={`inline-flex items-center gap-1 rounded-[2px] border min-h-[34px] px-2 text-[11px] app-mono font-semibold shrink-0 touch-none ${
                    drawerMode === 'ALPHA'
                      ? 'bg-wayfinding border-[#93C5FD] text-white'
                      : 'bg-tarmac border-[#2D5597] text-mist'
                  }`}
                >
                  <Type className="w-3 h-3" aria-hidden="true" />
                  <span>ABC</span>
                </button>
                <button
                  type="button"
                  data-testid="vkey-numpad-toggle"
                  aria-pressed={drawerMode === 'NUM'}
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => toggleDrawer('NUM')}
                  className={`inline-flex items-center gap-1 rounded-[2px] border min-h-[34px] px-2 text-[11px] app-mono font-semibold shrink-0 touch-none ${
                    drawerMode === 'NUM'
                      ? 'bg-wayfinding border-[#93C5FD] text-white'
                      : 'bg-tarmac border-[#2D5597] text-mist'
                  }`}
                >
                  <Hash className="w-3 h-3" aria-hidden="true" />
                  <span>123</span>
                </button>
                <button
                  type="button"
                  data-testid="vkey-tab"
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => fire('Tab')}
                  className={`${keyBtnBase} min-h-[34px] px-2.5 text-[11px] shrink-0`}
                >
                  Tab
                </button>
                <button
                  type="button"
                  data-testid="vkey-shift-tab"
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => fire('Tab', { shiftKey: true })}
                  className={`${keyBtnBase} min-h-[34px] px-2 text-[10.5px] shrink-0`}
                >
                  Prev
                </button>
                <button
                  type="button"
                  data-testid="vkey-space"
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => fire(' ')}
                  className={`${keyBtnBase} min-h-[34px] px-2.5 text-[11px] shrink-0`}
                >
                  Space
                </button>
                <button
                  type="button"
                  data-testid="vkey-backspace"
                  aria-label="Backspace"
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => fire('Backspace')}
                  className={`${keyBtnBase} min-h-[34px] px-2 text-[11px] shrink-0 gap-1`}
                >
                  <Delete className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Bksp</span>
                </button>
                <button
                  type="button"
                  data-testid="vkey-pgdn"
                  onMouseDown={preventFocusLoss}
                  onPointerDown={preventFocusLoss}
                  onClick={() => fire('PageDown')}
                  className={`${keyBtnBase} min-h-[34px] px-2 text-[10.5px] shrink-0`}
                >
                  PgDn
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            data-testid="vkey-hide-btn"
            aria-label="Sembunyikan keyboard virtual"
            onMouseDown={preventFocusLoss}
            onPointerDown={preventFocusLoss}
            onClick={() => setMobilePcKeyboardOpen(false)}
            className="inline-flex items-center justify-center gap-1 rounded-[2px] border border-[#2D5597] bg-[#0F244B] active:bg-[#1A3970] text-[#BFDBFE] min-h-[34px] px-2 text-[10.5px] app-mono shrink-0 touch-none"
          >
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tutup</span>
          </button>
        </div>

        {/* Context-Aware 1-Tap Alt+Huruf Mnemonic Strip (Windows Setup / Disk Partition / Desktop) */}
        {quickAltShortcuts.length > 0 && (
          <div
            data-testid="vkey-alt-shortcuts-row"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar"
          >
            {quickAltShortcuts.map((item) => (
              <button
                key={item.testId}
                type="button"
                data-testid={item.testId}
                onMouseDown={preventFocusLoss}
                onPointerDown={preventFocusLoss}
                onClick={() => fire(item.key, { altKey: true })}
                className={altQuickBtnBase}
              >
                <span>{item.label}</span>
                <span className="text-[9.5px] text-[#FCD34D]/85 font-normal">{item.hint}</span>
              </button>
            ))}
          </div>
        )}

        {/* Inline Numeric Row (for Disk Partition MB input) */}
        {drawerMode === 'NUM' && !isFirmwareStage && (
          <div className="grid grid-cols-10 gap-1" data-testid="vkey-numpad-row">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((digit) => (
              <button
                key={digit}
                type="button"
                data-testid={`vkey-digit-${digit}`}
                onMouseDown={preventFocusLoss}
                onPointerDown={preventFocusLoss}
                onClick={() => fire(digit)}
                className={`${keyBtnBase} min-h-[36px] text-[13px]`}
              >
                {digit}
              </button>
            ))}
          </div>
        )}

        {/* Compact 3-Row QWERTY Pad (supports typing & sticky ALT + A..Z combinations) */}
        {drawerMode === 'ALPHA' && !isFirmwareStage && (
          <div className="space-y-1" data-testid="vkey-alpha-pad">
            {QWERTY_ROWS.map((row, rowIdx) => (
              <div
                key={rowIdx}
                className="flex items-center justify-center gap-1"
              >
                {row.map((letter) => {
                  const lower = letter.toLowerCase();
                  return (
                    <button
                      key={letter}
                      type="button"
                      data-testid={`vkey-letter-${lower}`}
                      aria-label={altArmed ? `Alt+${letter}` : letter}
                      onMouseDown={preventFocusLoss}
                      onPointerDown={preventFocusLoss}
                      onClick={() => fire(lower)}
                      className={`flex-1 max-w-[44px] min-h-[34px] rounded-[2px] border app-mono font-semibold text-[12px] select-none touch-none transition-colors ${
                        altArmed
                          ? 'bg-[#3B2A0C] active:bg-[#D97706] border-traffic text-[#FEF3C7]'
                          : 'bg-tarmac active:bg-wayfinding border-[#2D5597] text-newsprint'
                      }`}
                    >
                      {letter}
                    </button>
                  );
                })}
                {rowIdx === 2 && (
                  <button
                    type="button"
                    aria-label="Hapus karakter"
                    onMouseDown={preventFocusLoss}
                    onPointerDown={preventFocusLoss}
                    onClick={() => fire('Backspace')}
                    className={`${keyBtnBase} min-h-[34px] px-2.5 text-[11px] shrink-0`}
                  >
                    <Delete className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Bottom Row: Tactile Arrow Keys + Large ENTER */}
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-4 gap-1.5 flex-1 max-w-[240px]">
            <button
              type="button"
              data-testid="vkey-left"
              aria-label={altArmed ? 'Alt+Panah Kiri (Kembali)' : 'Panah Kiri'}
              onMouseDown={preventFocusLoss}
              onPointerDown={preventFocusLoss}
              onClick={() => fire('ArrowLeft')}
              className={`${keyBtnBase} ${padBtnH} ${
                altArmed ? 'border-traffic text-[#FEF3C7]' : ''
              }`}
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="vkey-up"
              aria-label="Panah Atas"
              onMouseDown={preventFocusLoss}
              onPointerDown={preventFocusLoss}
              onClick={() => fire('ArrowUp')}
              className={`${keyBtnBase} ${padBtnH}`}
            >
              <ArrowUp className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="vkey-down"
              aria-label="Panah Bawah"
              onMouseDown={preventFocusLoss}
              onPointerDown={preventFocusLoss}
              onClick={() => fire('ArrowDown')}
              className={`${keyBtnBase} ${padBtnH}`}
            >
              <ArrowDown className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="vkey-right"
              aria-label="Panah Kanan"
              onMouseDown={preventFocusLoss}
              onPointerDown={preventFocusLoss}
              onClick={() => fire('ArrowRight')}
              className={`${keyBtnBase} ${padBtnH}`}
            >
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            data-testid="vkey-enter"
            onMouseDown={preventFocusLoss}
            onPointerDown={preventFocusLoss}
            onClick={() => fire('Enter')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-[#60A5FA] bg-wayfinding active:bg-wayfinding text-white app-mono font-bold text-[12px] px-5 min-w-[104px] ${padBtnH} shadow-sm touch-none`}
          >
            <CornerDownLeft className="w-4 h-4" aria-hidden="true" />
            <span>ENTER</span>
          </button>
        </div>
      </div>
    </div>
  );
}
