import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLabStore } from '../../store/useLabStore';
import { LabHud } from './LabHud';

describe('LabHud top-right tactical rail & dark themed Pause Menu', () => {
  beforeEach(() => {
    useLabStore.setState({
      interactionMode: 'ROAMING',
      locatorOpen: false,
      chatOpen: false,
      playerWasted: false,
      ridingMotorcycle: null,
      cameraMode: 'FPS',
      graphicsQuality: 'MEDIUM',
      perfStatsOpen: false,
    });
  });

  it('moves focus and shows only the selected settings pane when navigating by keyboard', () => {
    render(<LabHud onRequestPointerLock={vi.fn()} />);
    fireEvent.click(screen.getByTestId('pause-lab-btn'));
    const [camera, graphics, audio] = screen.getAllByRole('tab');
    for (const [from, to] of [[camera, graphics], [graphics, audio], [audio, camera]]) {
      fireEvent.keyDown(from, { key: 'ArrowDown' });
      expect(document.activeElement).toBe(to);
      expect(to.getAttribute('aria-selected')).toBe('true');
      expect(screen.getByRole('tabpanel').id).toBe(to.getAttribute('aria-controls'));
    }
  });

  it('renders separated Lock Cursor prompt and compact top-right tactical rail, then opens dark Dipatiukur District Pause Menu', () => {
    const onRequestPointerLock = vi.fn();

    render(<LabHud onRequestPointerLock={onRequestPointerLock} />);

    const lockBtn = screen.getByTestId('lock-cursor-btn');
    expect(lockBtn.textContent).toContain('Kunci Kursor');
    fireEvent.click(lockBtn);
    expect(onRequestPointerLock).toHaveBeenCalledTimes(1);

    const rail = screen.getByTestId('top-right-hud-rail');
    expect(rail).toBeTruthy();
    expect(screen.getByTestId('toggle-camera-mode-btn')).toBeTruthy();
    expect(screen.getByTestId('toggle-emote-btn')).toBeTruthy();
    expect(screen.getByTestId('toggle-chat-btn')).toBeTruthy();

    // Open Pause Menu
    fireEvent.click(screen.getByTestId('pause-lab-btn'));
    expect(useLabStore.getState().interactionMode).toBe('PAUSED');

    const pauseDialog = screen.getByTestId('lab-pause-menu');
    expect(pauseDialog.textContent).toContain('Dipatiukur District');
    expect(pauseDialog.textContent).toContain('Jeda & Pengaturan');
    expect(pauseDialog.textContent).toContain('Kamera & Kontrol');
    expect(pauseDialog.textContent).toContain('Grafis & Performa');
    expect(pauseDialog.textContent).toContain('Audio & Voice Chat 3D');

    // Verify Pause panel uses dark obsidian surface (never legacy bg-white)
    const panel = pauseDialog.firstElementChild as HTMLElement;
    expect(panel.className).toContain('bg-[#0a0d12]');
    expect(panel.className).not.toContain('bg-white');

    // Toggle perf stats & resume simulation
    fireEvent.click(screen.getByTestId('toggle-perf-stats-btn'));
    expect(useLabStore.getState().perfStatsOpen).toBe(true);

    act(() => {
      fireEvent.click(screen.getByTestId('pause-resume-btn'));
    });
    expect(useLabStore.getState().interactionMode).toBe('ROAMING');
    expect(onRequestPointerLock).toHaveBeenCalledTimes(2);
  });
});
