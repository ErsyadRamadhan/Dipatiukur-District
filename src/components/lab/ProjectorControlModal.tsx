import { focusDialog } from '../ui/District';
import { useEffect, useState, type FormEvent } from 'react';
import { Monitor, Power, Projector, Sun, Tv, Volume2, VolumeX, X } from 'lucide-react';
import {
  buildPcMirrorMediaKey,
  isKickMediaKey,
  parseProjectorMedia,
  parseProjectorMediaKey,
} from '../../lab3d/youtubeUtils';
import { multiplayerService } from '../../multiplayer/multiplayerService';
import type { SharedProjectorState } from '../../multiplayer/types';
import {
  WORKSTATION_IDS,
  getWorkstationStateLabel,
  getWorkstationStore,
  useLabStore,
  type WorkstationId,
} from '../../store';
import { Button, Kbd, SelectField, SliderField, StatusBadge } from '../ui';

function syncProjectorToWorld(
  overrides: Partial<SharedProjectorState> = {},
  debouncePersistMs = 0
): void {
  const s = useLabStore.getState();
  multiplayerService.broadcastProjector(
    {
      poweredOn: s.projectorPoweredOn,
      youtubeUrl: s.projectorYoutubeUrl,
      videoId: s.projectorVideoId,
      muted: s.projectorMuted,
      brightness: s.projectorBrightness,
      startedAt: s.projectorStartedAt,
      ...overrides,
    },
    { debouncePersistMs }
  );
}

export function ProjectorControlModal() {
  const mainPowerOn = useLabStore((s) => s.mainPowerOn);
  const labNetworkOnline = useLabStore((s) => s.labNetworkOnline);
  const projectorModalOpen = useLabStore((s) => s.projectorModalOpen);
  const projectorPoweredOn = useLabStore((s) => s.projectorPoweredOn);
  const projectorYoutubeUrl = useLabStore((s) => s.projectorYoutubeUrl);
  const projectorVideoId = useLabStore((s) => s.projectorVideoId);
  const projectorMuted = useLabStore((s) => s.projectorMuted);
  const projectorVolume = useLabStore((s) => s.projectorVolume);
  const projectorBrightness = useLabStore((s) => s.projectorBrightness);

  const setProjectorModalOpen = useLabStore((s) => s.setProjectorModalOpen);
  const setProjectorPoweredOn = useLabStore((s) => s.setProjectorPoweredOn);
  const setProjectorVideo = useLabStore((s) => s.setProjectorVideo);
  const setProjectorMuted = useLabStore((s) => s.setProjectorMuted);
  const setProjectorVolume = useLabStore((s) => s.setProjectorVolume);
  const setProjectorBrightness = useLabStore((s) => s.setProjectorBrightness);

  const [urlInput, setUrlInput] = useState(projectorYoutubeUrl);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedMirrorPc, setSelectedMirrorPc] = useState<WorkstationId>('PC-01');

  const activeMedia = parseProjectorMediaKey(projectorVideoId);

  useEffect(() => {
    if (projectorModalOpen) {
      setUrlInput(activeMedia?.provider === 'pc' ? '' : projectorYoutubeUrl);
      if (activeMedia?.provider === 'pc') {
        setSelectedMirrorPc(activeMedia.id);
      }
      setErrorMsg('');
    }
  }, [activeMedia?.id, activeMedia?.provider, projectorModalOpen, projectorYoutubeUrl]);

  if (!projectorModalOpen) return null;

  const handleMirrorPc = () => {
    const key = buildPcMirrorMediaKey(selectedMirrorPc);
    const labelUrl = `mirror://${selectedMirrorPc}`;
    const now = Date.now();
    setErrorMsg('');
    setProjectorVideo(labelUrl, key);
    syncProjectorToWorld({
      youtubeUrl: labelUrl,
      videoId: key,
      poweredOn: true,
      startedAt: now,
    });
    setProjectorModalOpen(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    const parsed = parseProjectorMedia(trimmed);
    if (!parsed.ok) {
      if (parsed.reason === 'EMPTY') {
        setErrorMsg('Masukkan link YouTube atau Kick.com terlebih dahulu.');
      } else if (parsed.reason === 'KICK_VOD_UNSUPPORTED') {
        setErrorMsg(
          'Kick.com hanya mendukung embed Live Channel (kick.com/nama_channel) atau Clip (kick.com/channel/clips/...). Link VOD Kick tidak bisa di-embed.'
        );
      } else {
        setErrorMsg(
          'Link tidak valid. Gunakan link YouTube (youtube.com / youtu.be) atau Kick.com (kick.com/channel atau clip).'
        );
      }
      return;
    }
    setErrorMsg('');
    const now = Date.now();
    setProjectorVideo(trimmed, parsed.media.key);
    syncProjectorToWorld({
      youtubeUrl: trimmed,
      videoId: parsed.media.key,
      poweredOn: true,
      startedAt: now,
    });
    setProjectorModalOpen(false);
  };

  return (
    <div
      ref={focusDialog}
      className="du-overlay app-ui"
      data-testid="projector-control-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="projector-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) setProjectorModalOpen(false);
      }}
    >
      <div className="du-sheet max-w-[460px]">
        <div className="du-sheet-title">
          <div className="flex items-center gap-2.5 min-w-0">
            <Projector className="w-4 h-4 text-mist shrink-0" aria-hidden="true" />
            <h2 id="projector-modal-title" className="app-display text-[15px] font-bold text-white truncate">
              Kontrol Proyektor Kelas (HDMI 1)
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <StatusBadge tone={projectorPoweredOn ? 'success' : 'neutral'}>
              {projectorPoweredOn ? 'Aktif' : 'Siaga'}
            </StatusBadge>
            <Button
              variant="icon"
              size="sm"
              onClick={() => setProjectorModalOpen(false)}
              aria-label="Tutup kontrol proyektor"
              className="text-white hover:bg-white/15 hover:text-white border-transparent hover:border-white/30 size-9 sm:size-7"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto app-scroll flex-1 min-h-0">
          {!mainPowerOn && (
            <div
              data-testid="projector-blackout-warning"
              className="rounded-[2px] border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-[13px] font-medium text-[#B91C1C]"
            >
              Listrik lab mati (MCB mati). Naikkan saklar Panel MCB di dinding belakang untuk menyalakan proyektor.
            </div>
          )}
          {mainPowerOn && !labNetworkOnline && (
            <div
              data-testid="projector-offline-warning"
              className="rounded-[2px] border border-[#FCD34D] bg-[#FFFBEB] px-3 py-2 text-[13px] font-medium text-[#B45309]"
            >
              Router pada Rack Server 42U sedang mati. Nyalakan router di pojok belakang kanan agar YouTube dapat terhubung.
            </div>
          )}
          <div className="flex items-center justify-between rounded-[2px] bg-newsprint border border-[#C5D9F2] px-3.5 py-2.5">
            <div className="space-y-0.5">
              <div className="text-[12.5px] font-semibold text-print">Daya Proyektor</div>
              <div className="text-[12px] text-note">
                {projectorPoweredOn
                  ? 'Lampu proyektor aktif menyorot papan tulis'
                  : 'Proyektor dalam mode siaga'}
              </div>
            </div>
            <Button
              variant={projectorPoweredOn ? 'destructive' : 'success'}
              size="sm"
              onClick={() => {
                const nextOn = !projectorPoweredOn;
                setProjectorPoweredOn(nextOn);
                syncProjectorToWorld({ poweredOn: nextOn });
              }}
              data-testid="projector-power-btn"
            >
              <Power className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{projectorPoweredOn ? 'Matikan' : 'Nyalakan'}</span>
            </Button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-2.5">
            <label
              htmlFor="projector-yt-input"
              className="flex items-center gap-1.5 text-[12.5px] font-semibold text-print"
            >
              <Tv className="w-4 h-4 text-wayfinding" aria-hidden="true" />
              <span>Link YouTube atau Kick.com untuk Diproyeksikan</span>
            </label>
            <input
              id="projector-yt-input"
              type="text"
              autoFocus
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                setErrorMsg('');
              }}
              placeholder="youtube.com/watch?v=... atau kick.com/nama_channel"
              data-testid="projector-youtube-input"
              className="w-full rounded-[2px] bg-newsprint border border-[#9BBCE8] px-3 py-2 text-[16px] sm:text-[12.5px] text-print placeholder:text-note focus:outline-none focus:bg-white focus:border-wayfinding focus:ring-2 focus:ring-wayfinding/30"
            />
            <p className="text-[12px] text-note">
              Mendukung video YouTube, Kick Live Channel (<span className="app-mono">kick.com/channel</span>), dan Kick Clip.
            </p>
            {errorMsg && (
              <div
                role="alert"
                data-testid="projector-url-error"
                className="text-[13px] font-medium text-[#B91C1C]"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <Button
                type="submit"
                variant="primary"
                size="md"
                data-testid="projector-apply-btn"
                className="flex-1"
              >
                Proyeksikan ke Papan Tulis
              </Button>
              {projectorVideoId && (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => {
                    setProjectorVideo('', null);
                    setUrlInput('');
                    syncProjectorToWorld({
                      youtubeUrl: '',
                      videoId: null,
                      startedAt: null,
                    });
                  }}
                  data-testid="projector-stop-btn"
                >
                  Hentikan Tayangan
                </Button>
              )}
            </div>
          </form>

          {/* HDMI 2: Live Screen Mirror from any student workstation PC-01..PC-16 */}
          <div className="rounded-[3px] border border-rule bg-newsprint p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-wayfinding">
                <Monitor className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Mirror Layar PC Mahasiswa (HDMI 2)</span>
              </div>
              {activeMedia?.provider === 'pc' && (
                <StatusBadge tone="info">Aktif: {activeMedia.id}</StatusBadge>
              )}
            </div>
            <p className="text-[12px] text-copy leading-snug">
              Tayangkan langsung layar BIOS, partisi, atau Windows dari PC mana pun ke papan tulis
              untuk demo kelas bersama.
            </p>
            <div className="flex items-center gap-2">
              <SelectField
                size="sm"
                value={selectedMirrorPc}
                onChange={(e) => setSelectedMirrorPc(e.target.value as WorkstationId)}
                aria-label="Pilih PC untuk di-mirror ke InFocus"
                data-testid="projector-mirror-pc-select"
                className="flex-1"
              >
                {WORKSTATION_IDS.map((pcId) => {
                  const st = getWorkstationStore(pcId).getState();
                  const statusText =
                    st.state === 'OFF' ? 'Mati' : getWorkstationStateLabel(st.state, st.installer);
                  return (
                    <option key={pcId} value={pcId}>
                      {pcId} ({statusText})
                    </option>
                  );
                })}
              </SelectField>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleMirrorPc}
                data-testid="projector-mirror-pc-btn"
                className="border-wayfinding text-wayfinding"
              >
                <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mirror {selectedMirrorPc}</span>
              </Button>
            </div>
          </div>

          <div className="border-t border-rule pt-3.5 space-y-3">
            <SliderField
              label="Kecerahan Lensa"
              valueLabel={`${Math.round(projectorBrightness * 100)}%`}
              min={0.7}
              max={1}
              step={0.05}
              value={projectorBrightness}
              onChange={(val) => {
                setProjectorBrightness(val);
                syncProjectorToWorld({ brightness: val }, 250);
              }}
              rightSlot={<Sun className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />}
            />

            <div className="space-y-1">
              <SliderField
                label="Volume InFocus"
                valueLabel={projectorMuted || projectorVolume === 0 ? 'Bisu' : `${projectorVolume}%`}
                min={0}
                max={100}
                step={5}
                value={projectorMuted ? 0 : projectorVolume}
                dataTestId="projector-volume-slider"
                onChange={(val) => setProjectorVolume(val)}
                rightSlot={
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => setProjectorMuted(!projectorMuted)}
                    data-testid="projector-mute-btn"
                  >
                    {projectorMuted || projectorVolume === 0 ? (
                      <>
                        <VolumeX className="w-3.5 h-3.5 text-[#DC2626]" aria-hidden="true" />
                        <span>Suara Mati</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5 text-[#0E9F6E]" aria-hidden="true" />
                        <span>Suara Aktif</span>
                      </>
                    )}
                  </Button>
                }
              />
              <div className="flex justify-between app-mono text-[9.5px] text-note">
                <span>0%</span>
                <span>50%</span>
                <span>100%</span>
              </div>
              {isKickMediaKey(projectorVideoId) && (
                <p className="text-[12px] text-note">
                  Pada Kick.com, 0% mematikan suara dan &gt;0% menyalakan suara; slider volume bertahap aktif untuk YouTube.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-2.5 sm:py-3 bg-newsprint border-t border-rule flex items-center justify-between gap-2 text-[12px] text-note shrink-0">
          <span>Arahkan ke proyektor atau saklar dinding kiri untuk membuka kontrol</span>
          <span className="hidden sm:inline-flex items-center gap-1 shrink-0">
            <Kbd>ESC</Kbd> Tutup
          </span>
        </div>
      </div>
    </div>
  );
}
