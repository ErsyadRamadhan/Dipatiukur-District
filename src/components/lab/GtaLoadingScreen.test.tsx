import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GTA_LOADING_SLIDES,
  GtaLoadingScreen,
  INTRO_LOADING_DURATION_MS,
  getFixedLoadingStage,
  startFixedIntroLoadingTimer,
} from './GtaLoadingScreen';
import { useLabStore } from '../../store/useLabStore';

function LoadingScreenHarness() {
  const progress = useLabStore((s) => s.sceneLoadProgress);
  return <GtaLoadingScreen progress={progress} />;
}

describe('GtaLoadingScreen fixed 5-second intro loading', () => {
  afterEach(() => {
    vi.useRealTimers();
    useLabStore.getState().resetLabSession();
  });

  it('uses an exact 5000ms duration and progresses cleanly through stages', () => {
    expect(INTRO_LOADING_DURATION_MS).toBe(5000);

    const s0 = getFixedLoadingStage(0);
    expect(s0.ready).toBe(false);
    expect(s0.percent).toBe(5);

    const s1500 = getFixedLoadingStage(1500);
    expect(s1500.ready).toBe(false);
    expect(s1500.percent).toBe(30);

    const s3000 = getFixedLoadingStage(3000);
    expect(s3000.ready).toBe(false);
    expect(s3000.percent).toBe(60);

    const s4500 = getFixedLoadingStage(4500);
    expect(s4500.ready).toBe(false);
    expect(s4500.percent).toBe(90);

    const s5000 = getFixedLoadingStage(5000);
    expect(s5000.ready).toBe(true);
    expect(s5000.percent).toBe(100);
  });

  it('keeps the GTA loading overlay visible for the full 5 seconds and unmounts after fade-out', () => {
    vi.useFakeTimers();

    let stopTimer: () => void = () => {};
    act(() => {
      stopTimer = startFixedIntroLoadingTimer((progress) => {
        useLabStore.getState().setSceneLoadProgress(progress);
      });
    });

    render(<LoadingScreenHarness />);
    expect(screen.getByTestId('scene-loading-overlay')).toBeInTheDocument();
    expect(useLabStore.getState().sceneLoadProgress.ready).toBe(false);

    // Midpoint (2.5s): still loading
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.getByTestId('scene-loading-overlay')).toBeInTheDocument();
    expect(useLabStore.getState().sceneLoadProgress.ready).toBe(false);
    expect(useLabStore.getState().sceneLoadProgress.percent).toBe(50);

    // Just before 5s (4.9s): still loading
    act(() => {
      vi.advanceTimersByTime(2400);
    });
    expect(screen.getByTestId('scene-loading-overlay')).toBeInTheDocument();
    expect(useLabStore.getState().sceneLoadProgress.ready).toBe(false);

    // Exactly at 5s (5.0s): marked ready at 100%
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(useLabStore.getState().sceneLoadProgress.ready).toBe(true);
    expect(useLabStore.getState().sceneLoadProgress.percent).toBe(100);
    expect(screen.getByText('100%')).toBeInTheDocument();

    // After 420ms fade-out: overlay unmounts cleanly
    act(() => {
      vi.advanceTimersByTime(450);
    });
    expect(screen.queryByTestId('scene-loading-overlay')).not.toBeInTheDocument();

    stopTimer();
  });

  it('keeps the bottom bar, numeric label and accessible progress in sync without descriptions', () => {
    render(
      <GtaLoadingScreen
        progress={{
          ready: false,
          percent: 42,
          stage: 'Menyiapkan Aset 3D & Lalu Lintas',
          detail: 'Memuat kendaraan, NPC, dan gedung UNIKOM',
        }}
      />
    );

    expect(GTA_LOADING_SLIDES).toHaveLength(5);
    const bgSet = new Set(GTA_LOADING_SLIDES.map((s) => s.bgImage));
    const charSet = new Set(GTA_LOADING_SLIDES.map((s) => s.charImage));
    expect(bgSet.size).toBe(5);
    expect(charSet.size).toBe(5);
    for (const slide of GTA_LOADING_SLIDES) {
      expect(slide.bgImage).toMatch(/^\/images\/loading\/bg-.*\.jpg$/);
      expect(slide.charImage).toMatch(/^\/images\/loading\/char-.*\.png$/);
    }

    const overlay = screen.getByTestId('scene-loading-overlay');
    const logo = screen.getByTestId('gta-loading-brand-logo');
    expect(logo).toHaveAttribute('src', '/images/brand/dipatiukur-district-logo.png');
    expect(logo).toHaveAttribute('alt', 'Dipatiukur District');
    expect(overlay.textContent).toBe('42%');
    expect(overlay.querySelector('.du-load-fill')).toHaveStyle({ transform: 'scaleX(0.42)' });
    expect(overlay.querySelector('footer, button, kbd')).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'Memuat Dipatiukur District' }))
      .toHaveAttribute('aria-valuenow', '42');
    expect(screen.queryByTestId('gta-v-spinner')).toBeNull();

    // The initial illustration matches the HTML splash. The logo never changes with it.
    for (const slide of GTA_LOADING_SLIDES) {
      expect(screen.getByTestId('gta-loading-bg-active')).toHaveAttribute('src', slide.bgImage);
      expect(screen.getByTestId('gta-loading-char-active')).toHaveAttribute('src', slide.charImage);
      expect(screen.getByTestId('gta-loading-brand-logo')).toBe(logo);
      fireEvent.keyDown(window, { code: 'Space' });
    }
  });

  it('leaves the last pair visible until both images decode and ignores late image loads', async () => {
    const previous = Image.prototype.decode;
    const done: Array<() => void> = [];
    Image.prototype.decode = () => new Promise<void>(resolve => { done.push(resolve); });
    try {
      render(<GtaLoadingScreen progress={getFixedLoadingStage(0)} />);
      const bg = () => screen.getByTestId('gta-loading-bg-active').getAttribute('src');
      fireEvent.keyDown(window, { code: 'Space' });
      await act(async () => { done[0](); });
      expect(bg()).toBe(GTA_LOADING_SLIDES[0].bgImage);
      fireEvent.keyDown(window, { code: 'Space' });
      await act(async () => { done[2](); done[3](); });
      expect(bg()).toBe(GTA_LOADING_SLIDES[2].bgImage);
      await act(async () => { done[1](); });
      expect(bg()).toBe(GTA_LOADING_SLIDES[2].bgImage);
    } finally {
      if (previous) Image.prototype.decode = previous;
      else Reflect.deleteProperty(Image.prototype, 'decode');
    }
  });
});
