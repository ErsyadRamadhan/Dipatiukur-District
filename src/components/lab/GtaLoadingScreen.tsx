import { useCallback, useEffect, useRef, useState } from 'react';
import { useLabStore, type SceneLoadProgress } from '../../store/useLabStore';

export const GTA_LOADING_THEME_URL = '/audio/sfx/gta_loading_theme.mp3';

interface GtaLoadingSlide {
  readonly id: string;
  readonly bgImage: string;
  readonly charImage: string;
  readonly charAlt: string;
  readonly charSide: 'left' | 'right';
  readonly charSizeClass: string;
  readonly bgMotionClass: 'gta-bg-drift-left' | 'gta-bg-drift-right';
  readonly charMotionClass: 'gta-char-drift-right' | 'gta-char-drift-left';
  readonly locationTag: string;
  readonly headline: string;
  readonly tip: string;
}

export const GTA_LOADING_SLIDES: readonly GtaLoadingSlide[] = [
  {
    id: 'unikom-dipatiukur',
    bgImage: '/images/loading/bg-unikom-dipatiukur.jpg',
    charImage: '/images/loading/char-unikom-student.png',
    charAlt: 'Mahasiswa UNIKOM di Jl. Dipati Ukur',
    charSide: 'right',
    charSizeClass: 'h-[74vh] sm:h-[83vh] max-h-[820px] right-[6%] sm:right-[13%]',
    bgMotionClass: 'gta-bg-drift-right',
    charMotionClass: 'gta-char-drift-left',
    locationTag: 'JL. DIPATI UKUR · KAMPUS UNIKOM',
    headline: 'KAMPUS UNIKOM & KORIDOR DIPATI UKUR',
    tip: 'Jelajahi kawasan asli Jl. Dipati Ukur dari Gedung Miracle, Smart Building, Kampus Dago, hingga jaringan jalan Bandung 1:1.',
  },
  {
    id: 'warmindo-betuah-scoopy',
    bgImage: '/images/loading/bg-warmindo-betuah.jpg',
    charImage: '/images/loading/char-scoopy-duo.png',
    charAlt: 'Mahasiswa UNIKOM boncengan Scoopy depan Warmindo Betuah',
    charSide: 'left',
    charSizeClass: 'h-[68vh] sm:h-[78vh] max-h-[780px] left-[3%] sm:left-[9%]',
    bgMotionClass: 'gta-bg-drift-left',
    charMotionClass: 'gta-char-drift-right',
    locationTag: 'WARMINDO BETUAH · AKHBAR PRINT',
    headline: 'NONGKRONG & MOTORAN DIPATI UKUR',
    tip: 'Kendarai motor atau mobil keliling Bandung, mampir makan Indomie dan Es Teh di Warmindo Betuah, lalu buka peta penuh dengan tombol M.',
  },
  {
    id: 'kelas-sore-kuliah',
    bgImage: '/images/loading/bg-kelas-sore.jpg',
    charImage: '/images/loading/char-kelas-nulis.png',
    charAlt: 'Mahasiswa mencatat materi di ruang kelas UNIKOM',
    charSide: 'left',
    charSizeClass: 'h-[68vh] sm:h-[77vh] max-h-[770px] left-[4%] sm:left-[10%]',
    bgMotionClass: 'gta-bg-drift-left',
    charMotionClass: 'gta-char-drift-right',
    locationTag: 'LAB HARDWARE KOMPUTER · PC-01 s/d PC-16',
    headline: 'PRAKTIKUM AMI BIOS & WINDOWS 10',
    tip: 'Colokkan USB SanDisk, atur Boot Priority di AMI BIOS Setup Utility, lalu bagi partisi SSD 256 GB sepenuhnya lewat keyboard.',
  },
  {
    id: 'parkiran-dago-duo',
    bgImage: '/images/loading/bg-parkiran-dago.jpg',
    charImage: '/images/loading/char-duo-cosplay.png',
    charAlt: 'Duo mahasiswa di parkiran Kampus Dago UNIKOM',
    charSide: 'right',
    charSizeClass: 'h-[72vh] sm:h-[81vh] max-h-[810px] right-[4%] sm:right-[10%]',
    bgMotionClass: 'gta-bg-drift-right',
    charMotionClass: 'gta-char-drift-left',
    locationTag: 'PARKIRAN KAMPUS DAGO · HITS RADIO 103.9 FM',
    headline: 'MULTIPLAYER KAMPUS & STUDIO RADIO',
    tip: 'Berinteraksi dengan teman satu lab secara real-time, pakai emote 1-4, atau dengarkan siaran langsung Studio Hits Radio 103.9 FM.',
  },
  {
    id: 'kelas-ngantuk',
    bgImage: '/images/loading/bg-kelas-ngantuk.jpg',
    charImage: '/images/loading/char-kelas-tidur.png',
    charAlt: 'Mahasiswa tertidur di kursi ruang kelas UNIKOM',
    charSide: 'left',
    charSizeClass: 'h-[66vh] sm:h-[75vh] max-h-[750px] left-[3%] sm:left-[9%]',
    bgMotionClass: 'gta-bg-drift-left',
    charMotionClass: 'gta-char-drift-right',
    locationTag: 'RUANG KELAS · KAMPUS DAGO UNIKOM',
    headline: 'SIMULASI KELAS & SERVER RACK CISCO',
    tip: 'Coba papan tulis interaktif, proyektor InFocus yang memantulkan layar PC, hingga konfigurasi VLAN di 42U Server Rack.',
  },
] as const;

export const INTRO_LOADING_DURATION_MS = 5000;

export function getFixedLoadingStage(
  elapsedMs: number,
  durationMs: number = INTRO_LOADING_DURATION_MS
): SceneLoadProgress {
  const safeDuration = Math.max(1, durationMs);
  if (elapsedMs >= safeDuration) {
    return {
      ready: true,
      percent: 100,
      stage: 'Siap Masuk Distrik',
      detail: 'Selamat datang di Dipatiukur District',
    };
  }
  const ratio = Math.max(0, Math.min(1, elapsedMs / safeDuration));
  const percent = Math.max(5, Math.min(99, Math.floor(ratio * 100)));
  if (percent < 25) {
    return {
      ready: false,
      percent,
      stage: 'Memuat Dipatiukur District',
      detail: 'Menyiapkan peta Jl. Dipati Ukur & Bandung 1:1',
    };
  }
  if (percent < 55) {
    return {
      ready: false,
      percent,
      stage: 'Menyiapkan Aset 3D & Lalu Lintas',
      detail: 'Memuat kendaraan, NPC, dan koridor Dipati Ukur',
    };
  }
  if (percent < 83) {
    return {
      ready: false,
      percent,
      stage: 'Mengkalibrasi Kampus & Lab BIOS',
      detail: 'Sinkronisasi workstation PC-01 s/d PC-16',
    };
  }
  return {
    ready: false,
    percent,
    stage: 'Memasuki Dipatiukur District',
    detail: 'Menyiapkan audio kota & pencahayaan 3D',
  };
}

export function startFixedIntroLoadingTimer(
  onProgress: (progress: SceneLoadProgress) => void,
  durationMs: number = INTRO_LOADING_DURATION_MS
): () => void {
  const startedAt = Date.now();
  onProgress(getFixedLoadingStage(0, durationMs));

  const intervalId = window.setInterval(() => {
    const elapsed = Date.now() - startedAt;
    const next = getFixedLoadingStage(elapsed, durationMs);
    onProgress(next);
    if (next.ready) {
      window.clearInterval(intervalId);
    }
  }, 50);

  return () => {
    window.clearInterval(intervalId);
  };
}

export interface GtaLoadingScreenProps {
  progress: SceneLoadProgress;
}

/**
 * Iconic GTA V 12-tick segmented radial spinner (pure white with tapered opacity trail).
 */
function GtaVSpinner() {
  const ticks = Array.from({ length: 12 }, (_, idx) => {
    const angle = idx * 30;
    const opacity = 0.16 + ((idx + 1) / 12) * 0.84;
    return (
      <rect
        key={angle}
        x="10.7"
        y="1.6"
        width="2.6"
        height="6.2"
        rx="1.2"
        fill="#FFFFFF"
        fillOpacity={opacity.toFixed(2)}
        transform={`rotate(${angle} 12 12)`}
      />
    );
  });

  return (
    <svg
      className="size-[22px] sm:size-[24px] shrink-0 gta-v-spinner-spin"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      data-testid="gta-v-spinner"
    >
      {ticks}
    </svg>
  );
}

/**
 * Authentic GTA V-styled bottom-left Dipatiukur District crest logo.
 */
function DipatiukurDistrictCrest() {
  return (
    <div className="pointer-events-none select-none flex flex-col items-start gap-1.5 drop-shadow-[0_6px_18px_rgba(0,0,0,0.92)]">
      <img
        src="/images/brand/dipatiukur-district-logo.png"
        alt="Dipatiukur District"
        width={436}
        height={218}
        data-testid="gta-loading-brand-logo"
        draggable={false}
        className="w-[178px] sm:w-[228px] h-auto select-none pointer-events-none"
      />
      <span className="pl-1 text-[10px] sm:text-[11px] font-bold tracking-[0.24em] uppercase text-white/90 [text-shadow:0_2px_8px_rgba(0,0,0,0.95)]">
        BANDUNG · OPEN WORLD
      </span>
    </div>
  );
}

/**
 * Authentic GTA V Story Mode / Online loading screen modeled on open-source FiveM
 * vanilla GTA V loading screen architecture (`bt0r/fivem-gta-loading` dual-layer
 * opposing character/background parallax + `0ct0b3r92/fivem-loadingscreen` infobox
 * and pure-black bottom status bar with white segmented spinner).
 */
export function GtaLoadingScreen({ progress }: GtaLoadingScreenProps) {
  const [slideIndex, setSlideIndex] = useState(() =>
    Math.floor(Math.random() * GTA_LOADING_SLIDES.length)
  );
  const [fadingOut, setFadingOut] = useState(false);
  const [mounted, setMounted] = useState(!progress.ready);
  const globalMuted = useLabStore((s) => s.audioMuted);
  const globalVolume = useLabStore((s) => s.audioVolume);
  const [musicMuted, setMusicMuted] = useState(globalMuted);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const cycleNextSlide = useCallback(() => {
    setSlideIndex((prev) => (prev + 1) % GTA_LOADING_SLIDES.length);
  }, []);

  useEffect(() => {
    if (!progress.ready) {
      setMounted(true);
      setFadingOut(false);
      return;
    }
    if (!mounted) return;
    setFadingOut(true);
    const id = window.setTimeout(() => {
      setMounted(false);
      setFadingOut(false);
    }, 420);
    return () => window.clearTimeout(id);
  }, [progress.ready, mounted]);

  useEffect(() => {
    if (!mounted) return;
    const id = window.setInterval(cycleNextSlide, 2400);
    return () => window.clearInterval(id);
  }, [mounted, cycleNextSlide]);

  // Keyboard shortcuts while loading: M = toggle loading theme music, Space = next art slide
  useEffect(() => {
    if (!mounted || progress.ready) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyM') {
        setMusicMuted((prev) => !prev);
      } else if (e.code === 'Space') {
        e.preventDefault();
        cycleNextSlide();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mounted, progress.ready, cycleNextSlide]);

  // Open-source CC0 chill hip-hop loading theme playback (jsdom & autoplay safe)
  useEffect(() => {
    if (!mounted) return;
    const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
    if (isJsdom || typeof Audio !== 'function') return;

    const audio = new Audio(GTA_LOADING_THEME_URL);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = musicMuted || globalMuted ? 0 : Math.min(0.45, Math.max(0.08, globalVolume * 0.42));
    audioRef.current = audio;

    const tryPlay = () => {
      if (!audioRef.current) return;
      const p = audioRef.current.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Browser autoplay policy may wait for first gesture; unlock silently on interaction
        });
      }
    };
    tryPlay();

    const onUnlock = () => tryPlay();
    window.addEventListener('pointerdown', onUnlock, { once: true });
    window.addEventListener('keydown', onUnlock, { once: true });

    return () => {
      window.removeEventListener('pointerdown', onUnlock);
      window.removeEventListener('keydown', onUnlock);
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore teardown errors
      }
      audioRef.current = null;
    };
  }, [mounted]);

  // Keep loading music volume in sync with mute toggle and smooth fade-out
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const targetVol =
      fadingOut || musicMuted || globalMuted
        ? 0
        : Math.min(0.45, Math.max(0.08, globalVolume * 0.42));
    audio.volume = targetVol;
  }, [musicMuted, globalMuted, globalVolume, fadingOut]);

  if (!mounted) return null;

  const activeSlide = GTA_LOADING_SLIDES[slideIndex];
  const clampedPercent = Math.max(5, Math.min(100, Math.round(progress.percent)));

  return (
    <div
      className={`fixed inset-0 z-50 bg-black overflow-hidden select-none transition-opacity duration-400 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{ fontFamily: "'Helvetica Neue', Helvetica, 'IBM Plex Sans', Arial, sans-serif" }}
      data-testid="scene-loading-overlay"
      role="status"
      aria-live="polite"
    >
      {/* LAYER 1: Full-bleed GTA V background artworks drifting in one direction */}
      {GTA_LOADING_SLIDES.map((slide, idx) => {
        const isActive = idx === slideIndex;
        return (
          <div
            key={slide.id}
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
              isActive ? 'opacity-100 z-10' : 'opacity-0 z-0'
            }`}
            aria-hidden={!isActive}
          >
            {/* Background cityscape layer */}
            <img
              src={slide.bgImage}
              alt={slide.headline}
              width={1920}
              height={1080}
              fetchPriority={idx === 0 ? 'high' : 'auto'}
              data-testid={isActive ? 'gta-loading-bg-active' : undefined}
              className={`absolute inset-0 w-full h-full object-cover object-center ${
                isActive ? slide.bgMotionClass : ''
              }`}
              draggable={false}
            />

            {/* Subtle GTA V contrast vignette between background and character cutout */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0.04) 36%, rgba(0,0,0,0.62) 100%)',
              }}
            />

            {/* LAYER 2: Foreground transparent-PNG GTA V character drifting in the OPPOSITE direction */}
            <img
              src={slide.charImage}
              alt={slide.charAlt}
              width={900}
              height={1200}
              data-testid={isActive ? 'gta-loading-char-active' : undefined}
              className={`absolute bottom-[46px] sm:bottom-[52px] w-auto object-contain object-bottom pointer-events-none drop-shadow-[0_14px_30px_rgba(0,0,0,0.78)] ${
                slide.charSizeClass
              } ${isActive ? slide.charMotionClass : ''}`}
              draggable={false}
            />
          </div>
        );
      })}

      {/* Classic GTA V cinematic top edge shadow & subtle bottom fade into black footer bar */}
      <div
        className="absolute inset-x-0 top-0 h-20 z-20 pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0) 100%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-[48px] sm:bottom-[54px] h-40 z-20 pointer-events-none"
        style={{
          background: 'linear-gradient(0deg, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0) 100%)',
        }}
      />

      {/* TOP-RIGHT: Sharp 0px GTA V Online Infobox Card (modeled on 0ct0b3r92/fivem-loadingscreen) */}
      <div
        className="absolute top-6 right-5 sm:top-10 sm:right-10 z-30 w-[min(370px,calc(100vw-2.5rem))] bg-black/78 border-t-2 border-white/90 px-4 py-3.5 shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        data-testid="gta-loading-infobox"
      >
        <div className="text-[10px] font-bold tracking-[0.2em] uppercase text-white/65">
          {activeSlide.locationTag}
        </div>
        <div className="mt-1 text-[16px] sm:text-[18px] font-bold tracking-[0.04em] uppercase text-white leading-snug">
          {activeSlide.headline}
        </div>
        <p className="mt-1.5 text-[12.5px] sm:text-[13px] leading-relaxed text-white/85">
          {activeSlide.tip}
        </p>
      </div>

      {/* BOTTOM-LEFT (above footer bar): Dipatiukur District Crest Emblem */}
      <div className="absolute left-4 sm:left-8 bottom-[60px] sm:bottom-[68px] z-30">
        <DipatiukurDistrictCrest />
      </div>

      {/* BOTTOM SOLID BLACK GTA V FOOTER BAR */}
      <div
        className="absolute inset-x-0 bottom-0 z-40 h-[48px] sm:h-[54px] bg-black/95 border-t border-white/15 px-4 sm:px-8 flex items-center justify-between gap-4"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {/* Ultra-subtle hairline white GTA V loading progress strip along top of footer bar */}
        <div
          className="absolute inset-x-0 top-0 h-[2px] bg-white/10"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={clampedPercent}
          aria-label="Progres pemuatan aset 3D dan kompilasi shader"
        >
          <div
            className="h-full bg-white/90 transition-[width] duration-200 ease-out"
            style={{ width: `${clampedPercent}%` }}
          />
        </div>

        {/* Bottom-Left: GTA V PC-style compact keycap controls + stage detail */}
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => setMusicMuted((prev) => !prev)}
            data-testid="gta-loading-mute-btn"
            className="flex items-center gap-1.5 text-[11.5px] sm:text-[12.5px] font-medium text-white/85 hover:text-white transition-colors shrink-0"
          >
            <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold bg-white text-black leading-none">
              M
            </span>
            <span>{musicMuted || globalMuted ? 'Music Off' : 'Music On'}</span>
          </button>

          <button
            type="button"
            onClick={cycleNextSlide}
            data-testid="gta-loading-next-btn"
            className="hidden sm:flex items-center gap-1.5 text-[12.5px] font-medium text-white/75 hover:text-white transition-colors shrink-0"
          >
            <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold bg-white text-black leading-none">
              SPACE
            </span>
            <span>Next Art</span>
          </button>

          <span className="hidden lg:inline-block text-[12px] text-white/50 truncate border-l border-white/15 pl-3">
            {progress.detail}
          </span>
        </div>

        {/* Bottom-Right: Iconic GTA V "Loading ... (XX%)" + pure-white 12-tick spinning wheel */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="text-[13px] sm:text-[15px] font-semibold tracking-[0.015em] text-white tabular-nums">
            <span>Loading {progress.stage}</span>{' '}
            <span className="text-white/75">({clampedPercent}%)</span>
          </div>
          <GtaVSpinner />
        </div>
      </div>
    </div>
  );
}
