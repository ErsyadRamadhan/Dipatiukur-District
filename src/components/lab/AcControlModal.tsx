import { focusDialog } from '../ui/District';
import { Minus, Plus, Power, Snowflake, Wind, X } from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { broadcastCurrentRoomEnvironment } from '../../multiplayer/roomEnvSync';
import { useLabStore } from '../../store';
import { Button, Kbd, StatusBadge } from '../ui';

const broadcastEnvSnapshot = broadcastCurrentRoomEnvironment;

const TEMP_PRESETS = [16, 18, 22, 24, 26] as const;

export function AcControlModal() {
  const acModalOpen = useLabStore((s) => s.acModalOpen);
  const mainPowerOn = useLabStore((s) => s.mainPowerOn);
  const acPoweredOn = useLabStore((s) => s.acPoweredOn);
  const acTemperature = useLabStore((s) => s.acTemperature);
  const acSwingOn = useLabStore((s) => s.acSwingOn);

  const setAcModalOpen = useLabStore((s) => s.setAcModalOpen);
  const setAcPoweredOn = useLabStore((s) => s.setAcPoweredOn);
  const setAcTemperature = useLabStore((s) => s.setAcTemperature);
  const setAcSwingOn = useLabStore((s) => s.setAcSwingOn);

  if (!acModalOpen) return null;

  const effectiveOn = mainPowerOn && acPoweredOn;

  const updateTemp = (next: number) => {
    soundEngine.playAcBeep();
    setAcTemperature(next);
    broadcastEnvSnapshot();
  };

  return (
    <div
      ref={focusDialog}
      className="du-overlay app-ui"
      data-testid="ac-control-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ac-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) setAcModalOpen(false);
      }}
    >
      <div className="du-sheet max-w-[400px]">
        <div className="du-sheet-title">
          <div className="flex items-center gap-2.5 min-w-0">
            <Snowflake className="w-4 h-4 text-[#BAE6FD] shrink-0" aria-hidden="true" />
            <h2 id="ac-modal-title" className="app-display text-[15px] font-bold text-white truncate">
              Kontrol Unit AC Ruang Lab
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <StatusBadge tone={effectiveOn ? 'success' : 'neutral'}>
              {effectiveOn ? `${acTemperature}°C ON` : !mainPowerOn ? 'MCB Mati' : 'Mati'}
            </StatusBadge>
            <Button
              variant="icon"
              size="sm"
              onClick={() => setAcModalOpen(false)}
              aria-label="Tutup kontrol AC"
              className="text-white hover:bg-white/15 hover:text-white border-transparent hover:border-white/30 size-9 sm:size-7"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto app-scroll flex-1 min-h-0">
          {!mainPowerOn && (
            <div
              data-testid="ac-blackout-warning"
              className="rounded-[2px] border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-[13px] font-medium text-[#B91C1C]"
            >
              Listrik lab padam (MCB mati). Naikkan saklar Panel MCB terlebih dahulu agar AC bisa menyala.
            </div>
          )}

          <div className="rounded-[3px] bg-[#0A1628] border border-[#1E3A6E] p-4 flex items-center justify-between text-white">
            <div>
              <div className="app-mono text-[12px] font-medium text-[#93C5FD]">
                2 Unit AC Dinding Kanan · {effectiveOn ? 'Pendinginan Aktif' : 'Siaga'}
              </div>
              <div
                className="app-mono text-[36px] font-bold leading-none mt-1 text-[#38BDF8]"
                data-testid="ac-temp-readout"
              >
                {effectiveOn ? `${acTemperature}°C` : '--°C'}
              </div>
              <div className="app-mono text-[12px] text-[#CBD5E1] mt-1.5">
                Sirip Udara: {effectiveOn && acSwingOn ? 'Ayun Otomatis' : 'Diam'}
              </div>
            </div>

            <Button
              variant={acPoweredOn ? 'destructive' : 'success'}
              size="md"
              onClick={() => {
                soundEngine.playAcBeep();
                setAcPoweredOn(!acPoweredOn);
                broadcastEnvSnapshot();
              }}
              data-testid="ac-power-btn"
            >
              <Power className="w-4 h-4" aria-hidden="true" />
              <span>{acPoweredOn ? 'Matikan' : 'Nyalakan'}</span>
            </Button>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-print">
                Suhu Ruangan (16°C s/d 28°C)
              </span>
              <div className="inline-flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={acTemperature <= 16}
                  onClick={() => updateTemp(acTemperature - 1)}
                  data-testid="ac-temp-down-btn"
                  aria-label="Turunkan suhu AC"
                >
                  <Minus className="w-3.5 h-3.5" />
                </Button>
                <span
                  className="w-12 text-center app-mono text-[13px] font-bold text-wayfinding"
                  data-testid="ac-temp-value"
                >
                  {acTemperature}°C
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={acTemperature >= 28}
                  onClick={() => updateTemp(acTemperature + 1)}
                  data-testid="ac-temp-up-btn"
                  aria-label="Naikkan suhu AC"
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {TEMP_PRESETS.map((preset) => (
                <Button
                  key={preset}
                  variant={acTemperature === preset ? 'primary' : 'secondary'}
                  size="xs"
                  onClick={() => updateTemp(preset)}
                >
                  {preset}°C
                </Button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-[2px] bg-newsprint border border-[#C5D9F2] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <Wind className="w-4 h-4 text-wayfinding" aria-hidden="true" />
              <div>
                <div className="text-[12.5px] font-semibold text-print">Swing Sirip AC</div>
                <div className="text-[12px] text-note">
                  Gerakkan kisi udara naik turun agar dingin merata
                </div>
              </div>
            </div>
            <Button
              variant={acSwingOn ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => {
                soundEngine.playAcBeep();
                setAcSwingOn(!acSwingOn);
                broadcastEnvSnapshot();
              }}
              data-testid="ac-swing-btn"
            >
              {acSwingOn ? 'Swing ON' : 'Swing OFF'}
            </Button>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-2.5 sm:py-3 bg-newsprint border-t border-rule flex items-center justify-between gap-2 text-[12px] text-note shrink-0">
          <span>Atur langsung dari Remote AC di holder dinding depan</span>
          <span className="hidden sm:inline-flex items-center gap-1 shrink-0">
            <Kbd>ESC</Kbd> Tutup
          </span>
        </div>
      </div>
    </div>
  );
}
