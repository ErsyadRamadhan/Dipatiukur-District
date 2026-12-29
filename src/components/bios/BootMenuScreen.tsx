import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { buildBootMenuEntries } from '../../engine/hardware';
import { useLabStore, useSimulationStore, useWorkstationId } from '../../store';
import { getBootMenuUiSnapshot, setBootMenuUiSnapshot, subscribeScreenUi } from '../../store/screenUiSync';

export function BootMenuScreen() {
  const pcId = useWorkstationId();
  const disks = useSimulationStore((s) => s.disks);
  const hardware = useSimulationStore((s) => s.hardware);
  const bios = useSimulationStore((s) => s.bios);

  const bootFromSelectedDevice = useSimulationStore((s) => s.bootFromSelectedDevice);
  const transitionTo = useSimulationStore((s) => s.transitionTo);

  const entries = useMemo(
    () => buildBootMenuEntries(disks, hardware, bios),
    [bios, disks, hardware]
  );

  const totalItems = entries.length + 1;
  const spectator = useLabStore(s => s.isSpectating);
  const mirror = useSyncExternalStore(subscribeScreenUi, () => getBootMenuUiSnapshot(pcId));
  const [localIndex, setSelectedIndex] = useState(() =>
    Math.min(Math.max(0, getBootMenuUiSnapshot(pcId)?.selectedIndex ?? 0), totalItems - 1)
  );

  const selectedIndex = spectator ? mirror?.selectedIndex ?? 0 : localIndex;
  useEffect(() => {
    if (!spectator) setBootMenuUiSnapshot(pcId, selectedIndex);
  }, [pcId, selectedIndex, spectator]);

  const activateIndex = (idx: number) => {
    if (spectator) return;
    if (idx === entries.length) {
      transitionTo('BIOS_SETUP');
      return;
    }
    const chosen = entries[idx];
    if (!chosen) return;
    bootFromSelectedDevice(chosen.category, chosen.diskKey);
  };

  useEffect(() => {
    if (spectator) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!hardware.connections.keyboardConnected) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => (i + 1) % totalItems);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => (i - 1 + totalItems) % totalItems);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        activateIndex(selectedIndex);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        transitionTo('BIOS_SETUP');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      className="w-full h-full post-screen flex items-center justify-center p-6"
      data-testid="boot-menu-screen"
    >
      <div className="bg-[#0000aa] border-2 border-[#c0c0c0] w-full max-w-xl text-[17.5px]">
        <div className="bg-[#c0c0c0] text-[#000080] font-bold text-center py-2 text-[18px] border-b border-black">
          Please select boot device:
        </div>

        <div className="p-3.5 space-y-1 bg-[#0000aa]">
          {entries.length === 0 && (
            <div className="text-[#ffff55] px-3 py-2 text-[16px]">
              No bootable hardware devices detected.
            </div>
          )}
          {entries.map((entry, idx) => {
            const selected = idx === selectedIndex;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => activateIndex(idx)}
                data-testid={`boot-option-${entry.category.toLowerCase()}`}
                className={`w-full text-left px-4 py-1.5 flex items-center justify-between ${
                  selected
                    ? 'bg-[#c0c0c0] text-[#000080] font-bold'
                    : 'text-white'
                }`}
              >
                <span>{entry.label}</span>
              </button>
            );
          })}

          <div className="border-t border-[#c0c0c0]/40 my-2" />

          <button
            type="button"
            onClick={() => activateIndex(entries.length)}
            data-testid="boot-option-enter-setup"
            className={`w-full text-left px-4 py-1.5 ${
              selectedIndex === entries.length
                ? 'bg-[#c0c0c0] text-[#000080] font-bold'
                : 'text-[#ffff55]'
            }`}
          >
            Enter Setup
          </button>
        </div>

        <div className="bg-[#000080] border-t border-[#c0c0c0] px-4 py-2 text-[14.5px] text-[#c0c0c0] text-center space-y-0.5">
          <div>↑ and ↓ to move selection • ENTER to select boot device</div>
          <div>ESC to enter Setup • Boot Mode: {bios.bootMode}</div>
        </div>
      </div>
    </div>
  );
}
