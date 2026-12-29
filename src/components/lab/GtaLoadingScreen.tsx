import { useCallback, useEffect, useRef, useState } from 'react';
import { useLabStore, type SceneLoadProgress } from '../../store/useLabStore';

export const GTA_LOADING_THEME_URL = '/audio/sfx/gta_loading_theme.mp3';

interface GtaLoadingSlide {
  readonly id: string;
  readonly bgImage: string;
  readonly charImage: string;
  readonly charAlt: string;
  readonly charSide: 'left' | 'right';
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
    locationTag: 'JL. DIPATI UKUR · KAMPUS UNIKOM',
    headline: 'Dari kampus ke kota',
    tip: 'Jelajahi kawasan asli Jl. Dipati Ukur dari Gedung Miracle, Smart Building, Kampus Dago, hingga jaringan jalan Bandung 1:1.',
  },
  {
    id: 'warmindo-betuah-scoopy',
    bgImage: '/images/loading/bg-warmindo-betuah.jpg',
    charImage: '/images/loading/char-scoopy-duo.png',
    charAlt: 'Mahasiswa UNIKOM boncengan Scoopy depan Warmindo Betuah',
    charSide: 'left',
    locationTag: 'WARMINDO BETUAH · AKHBAR PRINT',
    headline: 'Mampir ke Betuah',
    tip: 'Kendarai motor atau mobil keliling Bandung, mampir makan Indomie dan Es Teh di Warmindo Betuah, lalu buka peta penuh dengan tombol M.',
  },
  {
    id: 'kelas-sore-kuliah',
    bgImage: '/images/loading/bg-kelas-sore.jpg',
    charImage: '/images/loading/char-kelas-nulis.png',
    charAlt: 'Mahasiswa mencatat materi di ruang kelas UNIKOM',
    charSide: 'left',
    locationTag: 'LAB HARDWARE KOMPUTER · PC-01 s/d PC-16',
    headline: 'Praktikum komputer',
    tip: 'Colokkan USB SanDisk, atur Boot Priority di AMI BIOS Setup Utility, lalu bagi partisi SSD 256 GB sepenuhnya lewat keyboard.',
  },
  {
    id: 'parkiran-dago-duo',
    bgImage: '/images/loading/bg-parkiran-dago.jpg',
    charImage: '/images/loading/char-duo-cosplay.png',
    charAlt: 'Duo mahasiswa di parkiran Kampus Dago UNIKOM',
    charSide: 'right',
    locationTag: 'PARKIRAN KAMPUS DAGO · HITS RADIO 103.9 FM',
    headline: 'Teman satu kampus',
    tip: 'Berinteraksi dengan teman satu lab secara real-time, pakai emote 1-4, atau dengarkan siaran langsung Studio Hits Radio 103.9 FM.',
  },
  {
    id: 'kelas-ngantuk',
    bgImage: '/images/loading/bg-kelas-ngantuk.jpg',
    charImage: '/images/loading/char-kelas-tidur.png',
    charAlt: 'Mahasiswa tertidur di kursi ruang kelas UNIKOM',
    charSide: 'left',
    locationTag: 'RUANG KELAS · KAMPUS DAGO UNIKOM',
    headline: 'Di balik layar kelas',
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
    const id = window.setInterval(cycleNextSlide, 4200);
    return () => window.clearInterval(id);
  }, [mounted, cycleNextSlide]);

  // Keyboard shortcuts while loading: M = toggle loading theme music, Space = next art slide
  useEffect(() => {
    if (!mounted || progress.ready) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyM') {
        setMusicMuted((prev) => !prev);
      } else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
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
    <div className="du-load app-ui" data-testid="scene-loading-overlay" inert={fadingOut}>
      <div key={activeSlide.id} className="du-art" data-side={activeSlide.charSide}>
        <img className="du-street" src={activeSlide.bgImage} alt="" width={1920} height={1080}
          data-testid="gta-loading-bg-active" draggable={false} />
        <img className="du-character" src={activeSlide.charImage} alt={activeSlide.charAlt}
          width={900} height={1200} data-testid="gta-loading-char-active" draggable={false} />
        <div className="du-tip" data-testid="gta-loading-infobox">
          <img src="/images/brand/dipatiukur-district-logo.png" alt="Dipatiukur District"
            width={436} height={218} data-testid="gta-loading-brand-logo" />
          <span className="du-kicker">{activeSlide.locationTag}</span>
          <h2>{activeSlide.headline}</h2>
          <p>{activeSlide.tip}</p>
        </div>
      </div>
      <footer>
        <div className="du-load-track" role="progressbar" aria-label="Memuat distrik"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={clampedPercent}>
          <div style={{ transform: `scaleX(${clampedPercent / 100})` }} />
        </div>
        <button type="button" onClick={() => setMusicMuted(prev => !prev)}
          aria-pressed={!musicMuted && !globalMuted} disabled={globalMuted} data-testid="gta-loading-mute-btn">
          <kbd>M</kbd>{musicMuted || globalMuted ? 'Music Off' : 'Music On'}
        </button>
        <button type="button" onClick={cycleNextSlide} data-testid="gta-loading-next-btn">
          <kbd>Spasi</kbd>Berikutnya
        </button>
        <div className="du-stage">
          <span role="status">Loading {progress.stage}</span>
          <strong>({clampedPercent}%)</strong>
          <span data-testid="gta-v-spinner" className="du-loader" aria-hidden="true" />
        </div>
      </footer>
    </div>
  );
}
