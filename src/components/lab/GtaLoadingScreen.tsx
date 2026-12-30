import { useCallback, useEffect, useRef, useState } from 'react';
import { useLabStore, type SceneLoadProgress } from '../../store/useLabStore';

export const GTA_LOADING_THEME_URL = '/audio/sfx/gta_loading_theme.mp3';

interface GtaLoadingSlide {
  readonly id: string;
  readonly bgImage: string;
  readonly charImage: string;
  readonly charSize: readonly [width: number, height: number];
}

export const GTA_LOADING_SLIDES: readonly GtaLoadingSlide[] = [
  {
    id: 'unikom-dipatiukur',
    bgImage: '/images/loading/bg-unikom-dipatiukur.jpg',
    charImage: '/images/loading/char-unikom-student.png',
    charSize: [336, 896],
  },
  {
    id: 'warmindo-betuah-scoopy',
    bgImage: '/images/loading/bg-warmindo-betuah.jpg',
    charImage: '/images/loading/char-scoopy-duo.png',
    charSize: [563, 738],
  },
  {
    id: 'kelas-sore-kuliah',
    bgImage: '/images/loading/bg-kelas-sore.jpg',
    charImage: '/images/loading/char-kelas-nulis.png',
    charSize: [521, 906],
  },
  {
    id: 'parkiran-dago-duo',
    bgImage: '/images/loading/bg-parkiran-dago.jpg',
    charImage: '/images/loading/char-duo-cosplay.png',
    charSize: [493, 822],
  },
  {
    id: 'kelas-ngantuk',
    bgImage: '/images/loading/bg-kelas-ngantuk.jpg',
    charImage: '/images/loading/char-kelas-tidur.png',
    charSize: [510, 708],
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
  // The initial slide matches the static splash already painted by index.html.
  const [slideIndex, setSlideIndex] = useState(0);
  const [visibleIndex, setVisibleIndex] = useState(0);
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
    if (!mounted || progress.ready) return;
    const id = window.setTimeout(cycleNextSlide, 4200);
    return () => window.clearTimeout(id);
  }, [mounted, progress.ready, slideIndex, cycleNextSlide]);

  // Keep the current artwork intact until both layers of the next one are ready.
  // A late image must never block entry or replace a newer selection.
  useEffect(() => {
    if (!mounted || progress.ready || slideIndex === visibleIndex) return;
    if (typeof Image.prototype.decode !== 'function') {
      setVisibleIndex(slideIndex);
      return;
    }
    let current = true;
    const slide = GTA_LOADING_SLIDES[slideIndex];
    const layers = [slide.bgImage, slide.charImage].map(src => {
      const image = new Image();
      image.src = src;
      return image.decode();
    });
    Promise.all(layers).then(() => {
      if (current) setVisibleIndex(slideIndex);
    }).catch(() => { /* Leave the last complete pair on screen. */ });
    return () => { current = false; };
  }, [mounted, progress.ready, slideIndex, visibleIndex]);

  // Keyboard shortcuts while loading: M = toggle loading theme music, Space = next art slide
  useEffect(() => {
    if (!mounted || progress.ready) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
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

  const activeSlide = GTA_LOADING_SLIDES[visibleIndex];
  const clampedPercent = Math.max(5, Math.min(100, Math.round(progress.percent)));

  return (
    <div className="du-load" data-testid="scene-loading-overlay" inert={fadingOut}
      role="progressbar" aria-label="Memuat Dipatiukur District"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={clampedPercent}>
      <div key={activeSlide.id} className="du-art" data-scene={activeSlide.id} aria-hidden="true">
        <div className="du-frame">
          <img src={activeSlide.bgImage} width={1024} height={576} alt=""
            data-testid="gta-loading-bg-active" draggable={false} />
        </div>
        <img className="du-character" src={activeSlide.charImage} alt=""
          width={activeSlide.charSize[0]} height={activeSlide.charSize[1]}
          data-testid="gta-loading-char-active" draggable={false} />
      </div>
      <img className="du-load-logo" src="/images/brand/dipatiukur-district-logo.png"
        alt="Dipatiukur District" width={436} height={218} data-testid="gta-loading-brand-logo"
        draggable={false} />
      <div className="du-load-progress" aria-hidden="true">
        <div className="du-load-track">
          <div className="du-load-fill" style={{ transform: `scaleX(${clampedPercent / 100})` }} />
        </div>
        <span>{clampedPercent}%</span>
      </div>
    </div>
  );
}
