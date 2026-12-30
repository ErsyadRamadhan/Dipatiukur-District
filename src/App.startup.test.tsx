import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { multiplayerService } from './multiplayer/multiplayerService';
import { useMultiplayerStore } from './multiplayer/useMultiplayerStore';
import { voiceChatService } from './multiplayer/voiceChatService';
import { useLabStore } from './store/useLabStore';
import type { ScenePreloadProgress as PreloadStage } from './lab3d/LabSceneEngine';

let reportPreload: (progress: PreloadStage) => void;
const requestPointerLock = vi.fn();

vi.mock('./lab3d/LabSceneEngine', () => ({
  LabSceneEngine: class {
    screenMountEl = document.createElement('div');
    projectorMountEl = document.createElement('div');
    betuahTvMountEl = document.createElement('div');
    requestPointerLock = requestPointerLock;
    setFocusBottomReservePx() {}
    setPerfProfilerEnabled() {}
    getPlayerMapTelemetry() { return null; }
    getPerfSnapshot() { return null; }
    dispose() {}

    onPreloadProgress(listener: (progress: PreloadStage) => void) {
      reportPreload = listener;
      listener({ stage: 'Memuat model', detail: 'Aset belum siap', percent: 32, done: false });
      return () => { reportPreload = () => {}; };
    }
  },
}));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  useLabStore.getState().resetLabSession();
  useMultiplayerStore.getState().resetSessionState();
});

it('finishes one loading screen before accepting a username and keeps the game open during connection and late progress', async () => {
  vi.useFakeTimers();
  vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Chrome startup test');
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(voiceChatService, 'unlockAudioContext').mockImplementation(() => {});
  const connect = vi.spyOn(multiplayerService, 'connect').mockImplementation(() => {
    useMultiplayerStore.getState().setConnectionState('connecting');
    return new Promise(() => {});
  });

  const view = render(<App />);
  try {
    expect(screen.getByTestId('scene-loading-overlay')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
      await vi.dynamicImportSettled();
      await vi.advanceTimersByTimeAsync(16000);
    });

    expect(screen.getByTestId('scene-loading-overlay')).toBeInTheDocument();
    expect(screen.queryByTestId('player-username-input')).not.toBeInTheDocument();

    const percent = () => Number(screen.getByTestId('scene-loading-overlay').getAttribute('aria-valuenow'));
    const beforeTextures = percent();
    act(() => reportPreload({ stage: 'Tekstur', detail: '', percent: 70, done: false }));
    expect(percent()).toBeGreaterThan(beforeTextures);
    expect(percent()).toBeLessThan(100);
    expect(screen.getByText(percent() + '%')).toBeVisible();
    act(() => reportPreload({ stage: 'Siap', detail: '', percent: 100, done: true }));
    const username = screen.getByTestId('player-username-input');
    expect(fireEvent.keyDown(username, { code: 'Space', key: ' ' })).toBe(true);
    fireEvent.change(username, { target: { value: 'Anak Dipatiukur' } });
    fireEvent.click(screen.getByTestId('enter-lab-btn'));

    expect(connect).toHaveBeenCalledExactlyOnceWith('Anak Dipatiukur');
    expect(useLabStore.getState().interactionMode).toBe('ROAMING');
    expect(useMultiplayerStore.getState().connectionState).toBe('connecting');

    act(() => {
      vi.advanceTimersByTime(450);
      reportPreload({ stage: 'Memuat aset terlambat', detail: '', percent: 70, done: false });
    });
    expect(useLabStore.getState().sceneLoadProgress.ready).toBe(true);
    expect(screen.queryByTestId('scene-loading-overlay')).not.toBeInTheDocument();
    expect(screen.queryByTestId('player-username-input')).not.toBeInTheDocument();
  } finally {
    view.unmount();
  }
});
