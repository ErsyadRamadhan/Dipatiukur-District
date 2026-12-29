import { focusDialog } from '../ui/District';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Disc3,
  FolderOpen,
  Pause,
  Play,
  RefreshCw,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import {
  BUILTIN_CLUB_TRACK,
  CLUB_AUDIO_FOLDER_HINT,
  fetchClubPlaylistResult,
  type ClubMusicTrack,
} from '../../lab3d/betuahClubPlaylist';
import { multiplayerService } from '../../multiplayer/multiplayerService';
import { broadcastCurrentRoomEnvironment } from '../../multiplayer/roomEnvSync';
import { useLabStore } from '../../store';

function formatTrackNumber(index: number): string {
  return String(index + 1).padStart(2, '0');
}

export function ClubDjModal() {
  const open = useLabStore((s) => s.betuahDjModalOpen);
  const trackId = useLabStore((s) => s.betuahClubTrackId);
  const trackTitle = useLabStore((s) => s.betuahClubTrackTitle);
  const musicPlaying = useLabStore((s) => s.betuahClubMusicPlaying);
  const setOpen = useLabStore((s) => s.setBetuahDjModalOpen);
  const setTrack = useLabStore((s) => s.setBetuahClubTrack);
  const setMusicPlaying = useLabStore((s) => s.setBetuahClubMusicPlaying);

  const [tracks, setTracks] = useState<ClubMusicTrack[]>([BUILTIN_CLUB_TRACK]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadFolder = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await fetchClubPlaylistResult();
      setTracks(result.tracks);
      setLoadError(result.error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadFolder();
  }, [open, loadFolder]);

  if (!open) return null;

  const foundIdx = tracks.findIndex((t) => t.id === trackId);
  const activeIdx = foundIdx >= 0 ? foundIdx : 0;
  const activeTrack = tracks[activeIdx] ?? BUILTIN_CLUB_TRACK;
  const customCount = tracks.filter((t) => !t.isBuiltIn).length;

  const selectTrack = (track: ClubMusicTrack) => {
    soundEngine.playAcBeep();
    setTrack({
      id: track.id,
      src: track.src,
      title: track.title,
      startedAt: multiplayerService.getSyncedNowMs(),
      playing: true,
    });
    broadcastCurrentRoomEnvironment();
  };

  const togglePlay = () => {
    soundEngine.playAcBeep();
    const nextPlaying = !musicPlaying;
    setMusicPlaying(nextPlaying, nextPlaying ? multiplayerService.getSyncedNowMs() : undefined);
    broadcastCurrentRoomEnvironment();
  };

  const stepTrack = (delta: -1 | 1) => {
    if (tracks.length === 0) return;
    const nextIdx = (activeIdx + delta + tracks.length) % tracks.length;
    selectTrack(tracks[nextIdx]);
  };

  return (
    <div
      ref={focusDialog}
      className="du-overlay app-ui"
      data-testid="club-dj-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dj-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="du-sheet du-dark max-w-[520px]">
        {/* Flat Anodized Hardware Header */}
        <header className="du-sheet-title">
          <div className="flex items-center gap-2.5 min-w-0">
            <Disc3 className="w-4 h-4 text-traffic shrink-0" aria-hidden="true" />
            <div className="flex items-baseline gap-2 min-w-0">
              <h2
                id="dj-modal-title"
                className="app-display text-[15px] font-bold tracking-[0.06em] text-[#F9FAFB] truncate"
              >
                BETUAH NIGHT CLUB
              </h2>
              <span className="text-[13px] text-[#9CA3AF] shrink-0">DJ Deck</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Tutup DJ Deck"
            data-testid="close-dj-modal-btn"
            className="inline-flex items-center justify-center size-9 sm:size-8 rounded-[2px] text-[#9CA3AF] hover:text-[#F9FAFB] hover:bg-[#232730] active:bg-[#1B1E24] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-traffic"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Main Deck Body */}
        <div className="p-4 space-y-4 overflow-y-auto flex-1 min-h-0">
          {/* Active Deck Panel */}
          <section
            aria-label="Kontrol pemutar aktif"
            className="rounded-[4px] bg-[#17191D] border border-[#282C34] p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <div className="inline-flex items-center gap-2 text-[#D1D5DB] font-medium">
                <span
                  className={`size-2 rounded-full shrink-0 ${
                    musicPlaying ? 'bg-[#22C55E]' : 'bg-[#6B7280]'
                  }`}
                  aria-hidden="true"
                />
                <span>{musicPlaying ? 'Sedang diputar' : 'Dijeda'}</span>
                <span className="text-[#9CA3AF]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#9CA3AF]">Tersinkron ke semua player</span>
              </div>
              <span className="app-mono text-[12px] tabular-nums text-[#9CA3AF] shrink-0">
                {formatTrackNumber(activeIdx)} / {formatTrackNumber(Math.max(0, tracks.length - 1))}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div
                  className="text-[15px] font-semibold text-[#F9FAFB] leading-snug truncate"
                  data-testid="dj-now-playing-title"
                >
                  {trackTitle}
                </div>
                <div className="mt-0.5 text-[13px] app-mono text-[#9CA3AF] truncate">
                  {activeTrack.subtitle}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => stepTrack(-1)}
                  aria-label="Lagu sebelumnya"
                  data-testid="dj-prev-btn"
                  className="inline-flex items-center justify-center size-10 sm:size-9 rounded-[2px] bg-[#22252C] hover:bg-[#2C303A] active:bg-[#1B1E24] border border-[#343944] text-[#E5E7EB] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-traffic focus-visible:ring-offset-2 focus-visible:ring-offset-[#17191D]"
                >
                  <SkipBack className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={togglePlay}
                  aria-pressed={musicPlaying}
                  data-testid="dj-play-pause-btn"
                  className={`inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 min-w-[96px] px-3.5 rounded-[2px] text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-traffic focus-visible:ring-offset-2 focus-visible:ring-offset-[#17191D] ${
                    musicPlaying
                      ? 'bg-[#242830] hover:bg-[#2E333E] active:bg-[#1C1F26] border border-traffic text-traffic'
                      : 'bg-traffic hover:bg-traffic active:bg-[#D97706] border border-traffic text-[#111214]'
                  }`}
                >
                  {musicPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Play</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => stepTrack(1)}
                  aria-label="Lagu berikutnya"
                  data-testid="dj-next-btn"
                  className="inline-flex items-center justify-center size-10 sm:size-9 rounded-[2px] bg-[#22252C] hover:bg-[#2C303A] active:bg-[#1B1E24] border border-[#343944] text-[#E5E7EB] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-traffic focus-visible:ring-offset-2 focus-visible:ring-offset-[#17191D]"
                >
                  <SkipForward className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>

          {/* Playlist Header */}
          <section aria-label="Daftar lagu" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2 min-w-0">
                <h3 className="text-[13px] font-semibold text-[#E5E7EB]">Daftar Lagu</h3>
                <span className="text-[13px] text-[#9CA3AF]">
                  {tracks.length} lagu · {customCount} custom
                </span>
              </div>

              <button
                type="button"
                onClick={() => void loadFolder()}
                disabled={loading}
                data-testid="dj-refresh-folder-btn"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[2px] bg-[#1C1F25] hover:bg-[#262A33] active:bg-[#17191E] border border-[#323742] text-[13px] font-medium text-[#E5E7EB] disabled:opacity-55 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-traffic"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#9CA3AF] ${loading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{loading ? 'Memindai...' : 'Refresh Folder'}</span>
              </button>
            </div>

            {loadError && (
              <div
                role="alert"
                className="rounded-[4px] bg-[#261416] border border-[#7F1D1D] px-3 py-2.5 flex items-start justify-between gap-3 text-[13px] text-[#FCA5A5]"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F87171]" aria-hidden="true" />
                  <span>{loadError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadFolder()}
                  className="shrink-0 px-2 py-1 rounded-[2px] bg-[#3B1D20] hover:bg-[#4D2428] text-[#FECACA] text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F87171]"
                >
                  Coba Lagi
                </button>
              </div>
            )}

            {/* Track List */}
            <div
              className="max-h-[228px] overflow-y-auto rounded-[4px] border border-[#282C34] bg-[#14161A] divide-y divide-[#22252C]"
              data-testid="dj-track-list"
            >
              {tracks.map((track, idx) => {
                const isSelected = track.id === trackId;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => selectTrack(track)}
                    data-testid={`dj-track-item-${idx}`}
                    aria-current={isSelected ? 'true' : undefined}
                    className={`w-full min-h-[48px] text-left px-3.5 py-2.5 flex items-center gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-traffic ${
                      isSelected
                        ? 'bg-[#1E2128] border-l-2 border-l-traffic text-[#F9FAFB]'
                        : 'border-l-2 border-l-transparent text-[#D1D5DB] hover:bg-[#1B1E24]'
                    }`}
                  >
                    <span
                      className={`app-mono text-[12px] tabular-nums shrink-0 w-5 ${
                        isSelected ? 'text-traffic font-semibold' : 'text-[#8B93A1]'
                      }`}
                    >
                      {formatTrackNumber(idx)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium leading-snug truncate">
                        {track.title}
                      </div>
                      <div className="text-[12px] app-mono text-[#9CA3AF] truncate">
                        {track.subtitle}
                      </div>
                    </div>

                    <span
                      className={`shrink-0 app-mono text-[12px] ${
                        isSelected
                          ? 'text-traffic font-semibold'
                          : 'text-[#8B93A1]'
                      }`}
                    >
                      {isSelected ? (musicPlaying ? 'Diputar' : 'Dijeda') : track.isBuiltIn ? 'Bawaan' : 'Custom'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Custom Folder Guide (Full Callout when empty, compact path line when custom tracks exist) */}
          {customCount === 0 && !loadError ? (
            <div className="rounded-[4px] bg-[#16181C] border border-[#262A31] px-3.5 py-3 flex items-start gap-2.5">
              <FolderOpen className="w-4 h-4 text-traffic shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 text-[13px] leading-relaxed text-[#9CA3AF]">
                <div className="font-medium text-[#E5E7EB]">
                  Belum ada lagu custom di folder
                </div>
                <p>
                  Salin file MP3, WAV, OGG, M4A, FLAC, atau WEBM ke{' '}
                  <code className="app-mono text-[13px] text-[#F3F4F6] bg-[#22252C] border border-[#323742] px-1.5 py-0.5 rounded-[2px]">
                    {CLUB_AUDIO_FOLDER_HINT}
                  </code>{' '}
                  lalu klik <span className="text-[#E5E7EB] font-medium">Refresh Folder</span>.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 text-[13px] text-[#9CA3AF] px-0.5">
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                <FolderOpen className="w-3.5 h-3.5 text-traffic shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Folder lagu:{' '}
                  <code className="app-mono text-[#D1D5DB]">{CLUB_AUDIO_FOLDER_HINT}</code>
                </span>
              </span>
            </div>
          )}
        </div>

        {/* Quiet Hardware Footer */}
        <footer className="bg-[#14161A] px-4 py-2 border-t border-[#262A31] flex items-center justify-between gap-2 text-[13px] text-[#9CA3AF] shrink-0">
          <span>Pilih lagu untuk langsung memutar ke seluruh ruangan</span>
          <span className="hidden sm:inline-flex items-center gap-1.5 shrink-0">
            <kbd className="app-mono text-[12px] font-semibold px-1.5 py-0.5 rounded-[2px] bg-[#22252C] border border-[#343944] text-[#E5E7EB]">
              ESC
            </kbd>
            <span>Tutup</span>
          </span>
        </footer>
      </div>
    </div>
  );
}
