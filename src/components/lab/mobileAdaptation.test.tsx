import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { isMobilePhoneDevice, resolveShowTouchControls } from '../../hooks/useMobileLayout';
import { computeResponsiveFov } from '../../lab3d/LabSceneEngine';
import { useMultiplayerStore } from '../../multiplayer/useMultiplayerStore';
import {
  getWorkstationStore,
  resetAllWorkstationsFactory,
  useLabStore,
  useSimulationStore,
} from '../../store';
import { MobileTouchControls } from './MobileTouchControls';

describe('Mobile adaptation & touch controls', () => {
  beforeEach(() => {
    resetAllWorkstationsFactory();
    useLabStore.getState().resetLabSession();
    useMultiplayerStore.getState().resetSessionState();
  });

  it('keeps desktop FOV unchanged at 16:9 and widens vertical FOV cleanly on portrait phones', () => {
    expect(computeResponsiveFov(58, 16 / 9, 64)).toBe(58);
    expect(computeResponsiveFov(48, 1280 / 720, 56)).toBe(48);

    // iPhone 14 portrait (390x844, aspect ~0.462)
    const portraitRoamingFov = computeResponsiveFov(58, 390 / 844, 64);
    expect(portraitRoamingFov).toBeGreaterThan(70);
    expect(portraitRoamingFov).toBeLessThanOrEqual(82);

    const portraitOperatorFov = computeResponsiveFov(48, 390 / 844, 56);
    expect(portraitOperatorFov).toBeGreaterThan(68);
    expect(portraitOperatorFov).toBeLessThanOrEqual(82);
  });

  it('resolves touch controls mode across AUTO, ON, and OFF cleanly', () => {
    const desktopSnap = {
      viewportWidth: 1280,
      viewportHeight: 720,
      isTouchDevice: false,
      isCompactViewport: false,
      isPortrait: false,
      isLandscapePhone: false,
    };
    const portraitPhoneSnap = {
      viewportWidth: 390,
      viewportHeight: 844,
      isTouchDevice: true,
      isCompactViewport: true,
      isPortrait: true,
      isLandscapePhone: false,
    };
    const landscapePhoneSnap = {
      viewportWidth: 844,
      viewportHeight: 390,
      isTouchDevice: true,
      isCompactViewport: true,
      isPortrait: false,
      isLandscapePhone: true,
    };

    expect(resolveShowTouchControls(desktopSnap, 'AUTO')).toBe(false);
    expect(resolveShowTouchControls(desktopSnap, 'ON')).toBe(true);
    expect(resolveShowTouchControls(portraitPhoneSnap, 'AUTO')).toBe(true);
    expect(resolveShowTouchControls(landscapePhoneSnap, 'AUTO')).toBe(true);
    expect(resolveShowTouchControls(portraitPhoneSnap, 'OFF')).toBe(false);
  });

  it('renders MobileTouchControls only when enabled and drives analog joystick, sprint, and interact', async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();
    const onInteract = vi.fn();

    useLabStore.getState().startRoaming();
    useLabStore.getState().setHoveredTarget({
      pcId: 'PC-01',
      part: 'MONITOR',
      actionHint: '[Klik / E] Gunakan PC-01 (BIOS & Windows)',
    });

    const { rerender } = render(
      <MobileTouchControls onMove={onMove} onInteract={onInteract} />
    );

    // Desktop jsdom (1024x768, no touch) with AUTO hides touch controls
    expect(screen.queryByTestId('mobile-touch-controls')).not.toBeInTheDocument();

    // Force ON via store setting
    act(() => {
      useLabStore.getState().updateSettings({ touchControlsMode: 'ON' });
    });
    rerender(<MobileTouchControls onMove={onMove} onInteract={onInteract} />);

    expect(screen.getByTestId('mobile-touch-controls')).toBeInTheDocument();
    const joystick = screen.getByTestId('mobile-joystick');
    vi.spyOn(joystick, 'getBoundingClientRect').mockReturnValue({
      x: 20,
      y: 600,
      left: 20,
      top: 600,
      width: 116,
      height: 116,
      right: 136,
      bottom: 716,
      toJSON: () => ({}),
    });

    // Drag joystick upward (forward > 0) using MouseEvent so jsdom preserves clientX/clientY
    const downEv = new MouseEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      clientX: 78,
      clientY: 618,
    });
    Object.defineProperty(downEv, 'pointerId', { value: 1 });
    fireEvent(joystick, downEv);
    expect(onMove).toHaveBeenCalled();
    const lastDownCall = onMove.mock.calls[onMove.mock.calls.length - 1];
    expect(lastDownCall[1]).toBeGreaterThan(0.8);

    // Release joystick -> resets to (0, 0, false)
    const upEv = new MouseEvent('pointerup', {
      bubbles: true,
      cancelable: true,
      clientX: 78,
      clientY: 618,
    });
    Object.defineProperty(upEv, 'pointerId', { value: 1 });
    fireEvent(joystick, upEv);
    const lastUpCall = onMove.mock.calls[onMove.mock.calls.length - 1];
    expect(lastUpCall).toEqual([0, 0, false]);

    // Sprint toggle button works
    const sprintBtn = screen.getByTestId('mobile-sprint-btn');
    await user.click(sprintBtn);
    expect(sprintBtn).toHaveAttribute('aria-pressed', 'true');

    // Context interact button shows stripped label & triggers onInteract
    const interactBtn = screen.getByTestId('mobile-interact-btn');
    expect(interactBtn).toHaveTextContent('Gunakan PC-01');
    await user.click(interactBtn);
    expect(onInteract).toHaveBeenCalledTimes(1);
  });

  it('operates BIOS Setup and Disk Partitioning purely via MobilePcKeyboard virtual keys', async () => {
    const user = userEvent.setup();
    useLabStore.getState().updateSettings({ touchControlsMode: 'ON' });
    useLabStore.getState().focusWorkstation('PC-03');
    useLabStore.getState().finishTransitionToWorkstation();

    render(<App />);

    // Power on PC-03 & transition to BIOS Setup
    await user.click(screen.getByTestId('power-on-btn'));
    act(() => {
      useSimulationStore.getState().transitionTo('BIOS_POST');
      useSimulationStore.getState().transitionTo('BIOS_SETUP');
    });

    expect(await screen.findByTestId('mobile-pc-keyboard')).toBeInTheDocument();
    expect(screen.getByTestId('bios-item-primary-sata')).toHaveTextContent('[Not Detected]');

    // Navigate BIOS purely using virtual touch buttons: Main -> IDE Configuration -> Options popup -> Enhanced -> F10 -> Enter
    await user.click(screen.getByTestId('vkey-up'));
    await user.click(screen.getByTestId('vkey-up'));
    await user.click(screen.getByTestId('vkey-enter'));
    expect(screen.getByTestId('bios-item-ide-cfg')).toHaveTextContent('[Disabled]');

    await user.click(screen.getByTestId('vkey-enter'));
    expect(screen.getByTestId('bios-option-popup')).toBeInTheDocument();
    await user.click(screen.getByTestId('vkey-down'));
    await user.click(screen.getByTestId('vkey-down'));
    await user.click(screen.getByTestId('vkey-enter'));
    expect(screen.getByTestId('bios-item-ide-cfg')).toHaveTextContent('[Enhanced]');

    await user.click(screen.getByTestId('vkey-f10'));
    await user.click(screen.getByTestId('vkey-enter'));
    expect(getWorkstationStore('PC-03').getState().bios.sataControllerEnabled).toBe(true);
    expect(getWorkstationStore('PC-03').getState().bios.ideConfiguration).toBe('Enhanced');

    // Transition to Disk Partitioning -> verify virtual numpad toggle & hide/show controls
    act(() => {
      getWorkstationStore('PC-03').setState({ state: 'PARTITION_MANAGEMENT' });
    });

    // Focus New partition button or open New partition size input via virtual keyboard
    const numpadToggle = await screen.findByTestId('vkey-numpad-toggle');
    await user.click(numpadToggle);
    expect(screen.getByTestId('vkey-numpad-row')).toBeInTheDocument();

    // Hide & re-show virtual keyboard from WorkstationOperatorBar toggle
    await user.click(screen.getByTestId('vkey-hide-btn'));
    expect(screen.queryByTestId('mobile-pc-keyboard')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('toggle-mobile-pc-keyboard-btn'));
    expect(screen.getByTestId('mobile-pc-keyboard')).toBeInTheDocument();
  });

  it('supports 1-tap Alt+letter shortcuts and sticky ALT + ABC letter pad in Windows Setup & Partitioning', async () => {
    const user = userEvent.setup();
    useLabStore.getState().updateSettings({ touchControlsMode: 'ON' });
    useLabStore.getState().focusWorkstation('PC-05');
    useLabStore.getState().finishTransitionToWorkstation();

    act(() => {
      getWorkstationStore('PC-05').setState({
        state: 'WINDOWS_SETUP',
        installer: {
          ...getWorkstationStore('PC-05').getState().installer,
          setupSubStep: 'LANGUAGE',
        },
      });
    });

    render(<App />);

    // Sticky ALT + ABC letter 'n' -> triggers Alt+N advancing LANGUAGE -> INSTALL_NOW, then auto-disarms ALT
    const altBtn = await screen.findByTestId('vkey-alt');
    await user.click(altBtn);
    expect(altBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByTestId('vkey-alpha-toggle'));
    expect(screen.getByTestId('vkey-alpha-pad')).toBeInTheDocument();
    await user.click(screen.getByTestId('vkey-letter-n'));

    expect(getWorkstationStore('PC-05').getState().installer.setupSubStep).toBe('INSTALL_NOW');
    expect(screen.getByTestId('vkey-alt')).toHaveAttribute('aria-pressed', 'false');

    // Switch to Disk Partitioning (with SATA enabled so MidasForce SSD is visible)
    act(() => {
      const ws = getWorkstationStore('PC-05');
      ws.setState({
        state: 'PARTITION_MANAGEMENT',
        bios: { ...ws.getState().bios, sataControllerEnabled: true },
      });
    });

    // 1-tap Alt+E opens New Partition inline form, 1-tap Alt+A applies and opens system partition confirmation
    const altEBtn = await screen.findByTestId('vkey-alt-e');
    await user.click(altEBtn);
    expect(await screen.findByTestId('partition-size-input')).toBeInTheDocument();

    await user.click(screen.getByTestId('vkey-alt-a'));
    expect(await screen.findByTestId('confirm-syspart-ok')).toBeInTheDocument();
    await user.click(screen.getByTestId('vkey-enter'));

    const ssd = getWorkstationStore('PC-05')
      .getState()
      .disks.find((d) => !d.isRemovable);
    expect(ssd?.partitions.length ?? 0).toBeGreaterThan(0);
  });

  it('allows switching touch controls mode inside the Pause Menu', async () => {
    const user = userEvent.setup();
    useLabStore.getState().pauseLab();

    render(<App />);

    const settingRow = screen.getByTestId('touch-controls-setting');
    const aktifRadio = settingRow.querySelector('button[role="radio"]:nth-child(2)') as HTMLButtonElement;
    expect(aktifRadio).toBeTruthy();
    await user.click(aktifRadio);
    expect(useLabStore.getState().touchControlsMode).toBe('ON');
  });

  it('detects mobile phone devices accurately without false-positives on desktop or touchscreen laptops', () => {
    const desktopSnap = {
      viewportWidth: 1280,
      viewportHeight: 720,
      isCompactViewport: false,
      isLandscapePhone: false,
    };
    const portraitPhoneSnap = {
      viewportWidth: 390,
      viewportHeight: 844,
      isCompactViewport: true,
      isLandscapePhone: false,
    };
    const landscapePhoneSnap = {
      viewportWidth: 844,
      viewportHeight: 390,
      isCompactViewport: true,
      isLandscapePhone: true,
    };

    expect(
      isMobilePhoneDevice(
        desktopSnap,
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36'
      )
    ).toBe(false);
    expect(isMobilePhoneDevice(portraitPhoneSnap, 'Mozilla/5.0 (Macintosh)')).toBe(true);
    expect(isMobilePhoneDevice(landscapePhoneSnap, 'Mozilla/5.0 (Macintosh)')).toBe(true);
    expect(
      isMobilePhoneDevice(
        desktopSnap,
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36'
      )
    ).toBe(true);
  });

  it('keeps the phone notice off the loading artwork until the menu is ready', () => {
    vi.stubGlobal('innerWidth', 390);
    vi.stubGlobal('innerHeight', 844);
    try {
      const { sceneLoadProgress, setSceneLoadProgress } = useLabStore.getState();
      setSceneLoadProgress({ ...sceneLoadProgress, ready: false, percent: 97 });
      render(<App />);
      expect(screen.getByTestId('scene-loading-overlay')).toBeInTheDocument();
      expect(screen.queryByTestId('mobile-pc-recommendation-modal')).not.toBeInTheDocument();
      act(() => setSceneLoadProgress({ ...sceneLoadProgress, ready: true, percent: 100 }));
      expect(screen.getByTestId('mobile-pc-recommendation-modal')).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shows the PC recommendation popup on initial mobile web load and hides it after closing', async () => {
    const user = userEvent.setup();
    const origWidth = window.innerWidth;
    const origHeight = window.innerHeight;

    try {
      // Desktop viewport does not show the mobile PC recommendation popup
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 720 });
      const desktopRender = render(<App />);
      expect(screen.queryByTestId('mobile-pc-recommendation-modal')).not.toBeInTheDocument();
      desktopRender.unmount();

      // Portrait phone viewport shows the popup on initial open & closes via Close button
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
      const mobileRender1 = render(<App />);

      const modal = screen.getByTestId('mobile-pc-recommendation-modal');
      expect(modal).toBeInTheDocument();
      expect(modal).toHaveTextContent('PAKE PC BIAR EXPERIENCE LEBIH ENAK');

      await user.click(screen.getByTestId('mobile-pc-notice-close-btn'));
      expect(screen.queryByTestId('mobile-pc-recommendation-modal')).not.toBeInTheDocument();
      expect(screen.getByTestId('lab-start-screen')).toBeInTheDocument();
      mobileRender1.unmount();

      // Also supports closing via header X button on landscape phone viewport
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 844 });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 390 });
      render(<App />);

      expect(screen.getByTestId('mobile-pc-recommendation-modal')).toBeInTheDocument();
      await user.click(screen.getByTestId('mobile-pc-notice-close-icon'));
      expect(screen.queryByTestId('mobile-pc-recommendation-modal')).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: origWidth });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: origHeight });
    }
  });
});
