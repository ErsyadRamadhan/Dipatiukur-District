import { focusDialog } from '../ui/District';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Film,
  Link2,
  Play,
  Power,
  Radio,
  Tv,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import {
  BETUAH_TV_CHANNELS,
  BETUAH_TV_YOUTUBE_PRESETS,
  isLocalBlobVideoUrl,
  sanitizeDirectVideoUrl,
} from '../../lab3d/betuahTvChannels';
import { parseProjectorMedia } from '../../lab3d/youtubeUtils';
import { broadcastCurrentRoomEnvironment } from '../../multiplayer/roomEnvSync';
import { useLabStore } from '../../store/useLabStore';
import { Button, SliderField } from '../ui';

let activeLocalTvBlobUrl: string | null = null;

function replaceLocalTvBlobUrl(nextUrl: string | null): void {
  if (activeLocalTvBlobUrl && activeLocalTvBlobUrl !== nextUrl) {
    try {
      URL.revokeObjectURL(activeLocalTvBlobUrl);
    } catch {
      // ignore
    }
  }
  activeLocalTvBlobUrl = nextUrl;
}

export function BetuahTvControlModal() {
  const open = useLabStore((s) => s.betuahTvModalOpen);
  const poweredOn = useLabStore((s) => s.betuahTvPoweredOn);
  const mode = useLabStore((s) => s.betuahTvMode);
  const channelIndex = useLabStore((s) => s.betuahTvChannelIndex);
  const mediaUrl = useLabStore((s) => s.betuahTvMediaUrl);
  const videoSrc = useLabStore((s) => s.betuahTvVideoSrc);
  const mediaTitle = useLabStore((s) => s.betuahTvMediaTitle);
  const muted = useLabStore((s) => s.betuahTvMuted);
  const volume = useLabStore((s) => s.betuahTvVolume);

  const setBetuahTvModalOpen = useLabStore((s) => s.setBetuahTvModalOpen);
  const setBetuahTvPoweredOn = useLabStore((s) => s.setBetuahTvPoweredOn);
  const setBetuahTvYoutubeMedia = useLabStore((s) => s.setBetuahTvYoutubeMedia);
  const setBetuahTvVideoMedia = useLabStore((s) => s.setBetuahTvVideoMedia);
  const selectBetuahTvChannel = useLabStore((s) => s.selectBetuahTvChannel);
  const setBetuahTvMuted = useLabStore((s) => s.setBetuahTvMuted);
  const setBetuahTvVolume = useLabStore((s) => s.setBetuahTvVolume);

  const [youtubeInput, setYoutubeInput] = useState(mediaUrl);
  const [videoUrlInput, setVideoUrlInput] = useState(
    videoSrc && !isLocalBlobVideoUrl(videoSrc) ? videoSrc : ''
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setYoutubeInput(mediaUrl);
      setVideoUrlInput(videoSrc && !isLocalBlobVideoUrl(videoSrc) ? videoSrc : '');
      setErrorMsg(null);
    }
  }, [mediaUrl, open, videoSrc]);

  if (!open) return null;

  const handlePlayYoutube = (e?: FormEvent) => {
    e?.preventDefault();
    const res = parseProjectorMedia(youtubeInput);
    if (!res.ok || res.media.provider === 'pc') {
      setErrorMsg(
        res.ok === false && res.reason === 'KICK_VOD_UNSUPPORTED'
          ? 'Link Kick VOD belum didukung untuk embed. Gunakan link Channel Live atau Clip Kick.com.'
          : 'Link YouTube atau Kick.com tidak valid. Contoh: https://youtu.be/... atau kick.com/channel'
      );
      return;
    }
    setErrorMsg(null);
    soundEngine.playAcBeep();
    const label = res.media.provider === 'kick' ? `Kick · ${res.media.id}` : 'YouTube';
    setBetuahTvYoutubeMedia(youtubeInput.trim(), res.media.key, label);
    broadcastCurrentRoomEnvironment();
    setBetuahTvModalOpen(false);
  };

  const handlePlayPreset = (url: string, mediaKey: string, label: string) => {
    setErrorMsg(null);
    soundEngine.playAcBeep();
    setBetuahTvYoutubeMedia(url, mediaKey, label);
    broadcastCurrentRoomEnvironment();
    setBetuahTvModalOpen(false);
  };

  const handlePlayVideoUrl = (e?: FormEvent) => {
    e?.preventDefault();
    const cleanUrl = sanitizeDirectVideoUrl(videoUrlInput);
    if (!cleanUrl) {
      setErrorMsg('URL video tidak valid. Gunakan link https://... (.mp4/.webm) atau /videos/tv/channel1.mp4');
      return;
    }
    setErrorMsg(null);
    soundEngine.playAcBeep();
    const filename = cleanUrl.split('/').pop()?.split('?')[0] || 'Video URL';
    setBetuahTvVideoMedia(cleanUrl, filename.slice(0, 40));
    broadcastCurrentRoomEnvironment();
    setBetuahTvModalOpen(false);
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type && !file.type.startsWith('video/')) {
      setErrorMsg('Pilih file video (.mp4, .webm, .mov, .mkv).');
      return;
    }
    setErrorMsg(null);
    soundEngine.playAcBeep();
    const blobUrl = URL.createObjectURL(file);
    replaceLocalTvBlobUrl(blobUrl);
    setBetuahTvVideoMedia(blobUrl, file.name.slice(0, 40));
    // Local blob file cannot be opened by remote peers; still broadcast TV power state
    broadcastCurrentRoomEnvironment();
    setBetuahTvModalOpen(false);
    e.target.value = '';
  };

  const handleSelectChannel = (idx: number) => {
    setErrorMsg(null);
    soundEngine.playAcBeep();
    selectBetuahTvChannel(idx);
    broadcastCurrentRoomEnvironment();
  };

  const handleTogglePower = () => {
    soundEngine.playAcBeep();
    setBetuahTvPoweredOn(!poweredOn);
    broadcastCurrentRoomEnvironment();
  };

  const activeSourceLabel = !poweredOn
    ? 'TV Mati'
    : mode === 'YOUTUBE'
      ? `YouTube / Kick · ${mediaTitle || 'Aktif'}`
      : mode === 'VIDEO'
        ? `Video · ${mediaTitle || 'Aktif'}`
        : BETUAH_TV_CHANNELS[channelIndex]?.name ?? 'CH 01';

  return (
    <div
      ref={focusDialog}
      className="du-overlay app-ui"
      data-testid="betuah-tv-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="betuah-tv-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setBetuahTvModalOpen(false);
        }
      }}
    >
      <div className="du-sheet max-w-xl">
        <div className="du-sheet-title">
          <div className="flex items-center gap-2.5 min-w-0">
            <Tv className="w-5 h-5 text-[#FDE68A] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="betuah-tv-modal-title"
                className="app-display text-[15px] sm:text-[16px] font-bold leading-tight truncate"
              >
                Smart TV Warmindo Betuah (Lantai 2)
              </h2>
              <p className="text-[12px] text-[#FEE2E2] truncate">
                Putar YouTube, Kick.com, Video URL/Lokal, atau Channel TV sambil makan mie
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBetuahTvModalOpen(false)}
            data-testid="close-betuah-tv-modal-btn"
            aria-label="Tutup kontrol TV Betuah"
            className="p-1.5 rounded-[2px] hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto app-scroll flex-1 min-h-0">
          {/* Status + Power + Volume */}
          <div className="rounded-[3px] bg-newsprint border border-rule p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[12px] app-mono font-bold uppercase tracking-wider text-note">
                  Status Layar TV
                </div>
                <div
                  className="text-[13px] font-bold text-print truncate"
                  data-testid="betuah-tv-status-label"
                >
                  {activeSourceLabel}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant={poweredOn ? 'destructive' : 'primary'}
                  size="sm"
                  onClick={handleTogglePower}
                  data-testid="betuah-tv-modal-power-btn"
                >
                  <Power className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{poweredOn ? 'Matikan TV' : 'Nyalakan TV'}</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    soundEngine.playAcBeep();
                    setBetuahTvMuted(!muted);
                  }}
                  data-testid="betuah-tv-modal-mute-btn"
                  aria-label={muted ? 'Unmute TV' : 'Mute TV'}
                >
                  {muted ? (
                    <VolumeX className="w-3.5 h-3.5 text-[#DC2626]" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />
                  )}
                  <span>{muted ? 'Muted' : 'Audio'}</span>
                </Button>
              </div>
            </div>

            <SliderField
              label="Volume TV Betuah"
              value={muted ? 0 : volume}
              min={0}
              max={100}
              step={5}
              valueLabel={muted || volume === 0 ? '0% (Mute)' : `${volume}%`}
              onChange={(nextVal) => setBetuahTvVolume(nextVal)}
              data-testid="tv-volume-slider"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              data-testid="betuah-tv-error"
              className="rounded-[3px] bg-[#FEF2F2] border border-[#FCA5A5] px-3 py-2 text-[13px] font-medium text-[#B91C1C]"
            >
              {errorMsg}
            </div>
          )}

          {/* 1. YouTube / Kick.com Section */}
          <form
            onSubmit={handlePlayYoutube}
            className="rounded-[3px] border border-[#CBD5E1] bg-white p-3 space-y-2.5"
          >
            <div className="flex items-center gap-2 text-[12.5px] font-bold text-wayfinding">
              <Play className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
              <span>YouTube / Kick.com</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 min-w-0">
                <input
                  type="text"
                  aria-label="URL YouTube atau Kick.com untuk TV Betuah"
                  placeholder="Tempel link YouTube (youtu.be / watch?v=) atau Kick.com..."
                  value={youtubeInput}
                  onChange={(e) => setYoutubeInput(e.target.value)}
                  data-testid="tv-youtube-url-input"
                  className="w-full h-9 rounded-[2px] border border-rule bg-white px-2.5 text-[12.5px] text-print placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-wayfinding"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                data-testid="tv-play-youtube-btn"
                className="shrink-0"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Putar YouTube</span>
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] text-note">Cepat:</span>
              {BETUAH_TV_YOUTUBE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`tv-preset-${preset.id}`}
                  onClick={() => handlePlayPreset(preset.url, preset.mediaKey, preset.label)}
                  className="rounded-[2px] border border-[#C5D9F2] bg-newsprint hover:bg-mist hover:border-wayfinding px-2 py-1 text-[12px] font-semibold text-wayfinding cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </form>

          {/* 2. Direct Video URL & Local Video Upload Section */}
          <form
            onSubmit={handlePlayVideoUrl}
            className="rounded-[3px] border border-[#CBD5E1] bg-white p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[12.5px] font-bold text-print">
                <Film className="w-4 h-4 text-[#991B1B]" aria-hidden="true" />
                <span>Putar Video (URL .mp4/.webm atau File Lokal)</span>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 min-w-0">
                <input
                  type="text"
                  aria-label="URL file video langsung untuk TV Betuah"
                  placeholder="https://.../video.mp4 atau /videos/tv/channel1.mp4"
                  value={videoUrlInput}
                  onChange={(e) => setVideoUrlInput(e.target.value)}
                  data-testid="tv-video-url-input"
                  className="w-full h-9 rounded-[2px] border border-rule bg-white px-2.5 text-[12.5px] text-print placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-wayfinding"
                />
              </div>
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                data-testid="tv-play-video-url-btn"
                className="shrink-0"
              >
                <Link2 className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />
                <span>Putar Video URL</span>
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <span className="text-[12px] text-note">
                Atau pilih video langsung dari perangkat Anda (hanya tampil di layar Anda):
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={handleFileUpload}
                data-testid="tv-upload-video-input"
                className="sr-only"
              />
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => fileInputRef.current?.click()}
                data-testid="tv-upload-video-btn"
              >
                <Upload className="w-3.5 h-3.5 text-[#991B1B]" aria-hidden="true" />
                <span>Pilih File Video</span>
              </Button>
            </div>
          </form>

          {/* 3. Built-in Betuah TV Channels */}
          <div className="rounded-[3px] border border-[#CBD5E1] bg-white p-3 space-y-2">
            <div className="flex items-center gap-2 text-[12.5px] font-bold text-print">
              <Radio className="w-4 h-4 text-[#047857]" aria-hidden="true" />
              <span>Channel TV Bawaan</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {BETUAH_TV_CHANNELS.map((ch, idx) => {
                const isActive = poweredOn && mode === 'CHANNEL' && channelIndex === idx;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    data-testid={`tv-channel-btn-${ch.number}`}
                    onClick={() => handleSelectChannel(idx)}
                    className={`rounded-[2px] border px-2.5 py-2 text-[13px] app-mono font-bold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-wayfinding border-wayfinding text-white'
                        : 'bg-newsprint border-rule text-print hover:border-wayfinding'
                    }`}
                  >
                    CH 0{ch.number}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
          <span className="text-[12px] text-note app-mono">
            Tekan ESC untuk kembali · N/P ganti channel
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setBetuahTvModalOpen(false)}
          >
            Selesai
          </Button>
        </div>
      </div>
    </div>
  );
}
