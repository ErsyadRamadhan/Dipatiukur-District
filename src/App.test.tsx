import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { buildDiskTableRows } from './engine/diskEngine';
import { useMultiplayerStore } from './multiplayer/useMultiplayerStore';
import { setBiosScreenSnapshot } from './store/biosScreenSync';
import {
  getWorkstationStore,
  resetAllWorkstationsFactory,
  useLabStore,
  useSimulationStore,
} from './store';

describe('3D PC Laboratory & Diegetic Simulator Integration', () => {
  beforeEach(() => {
    resetAllWorkstationsFactory();
    useLabStore.getState().resetLabSession();
    useMultiplayerStore.getState().resetSessionState();
  });

  it('keeps PC controls out of the start menu and hides them on leaving the lab', () => {
    render(<App />);
    expect(screen.queryByTestId('toggle-locator-btn')).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(useLabStore.getState().locatorOpen).toBe(false);
    act(() => useLabStore.getState().startRoaming());
    expect(screen.queryByTestId('active-pc-badge')).not.toBeInTheDocument();
    act(() => useLabStore.getState().setPlayerInLabRoom(true));
    expect(screen.getByTestId('active-pc-badge')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('toggle-locator-btn'));
    expect(screen.getByTestId('workstation-locator-modal')).toBeInTheDocument();
    act(() => useLabStore.getState().setPlayerInLabRoom(false));
    expect(screen.queryByTestId('workstation-locator-modal')).not.toBeInTheDocument();
    expect(screen.queryByTestId('active-pc-badge')).not.toBeInTheDocument();
    expect(screen.queryByTestId('toggle-locator-btn')).not.toBeInTheDocument();
  });

  it('operates BIOS SETUP UTILITY strictly via keyboard while mouse interaction inside PC screen is disabled', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByTestId('lab-start-screen')).toBeInTheDocument();
    expect(screen.queryByTestId('exam-briefing-screen')).not.toBeInTheDocument();

    act(() => {
      useLabStore.getState().startRoaming();
      useLabStore.getState().setPlayerInLabRoom(true);
    });
    await user.click(screen.getByTestId('toggle-locator-btn'));
    expect(screen.getByTestId('workstation-locator-modal')).toBeInTheDocument();
    await user.click(screen.getByTestId('quick-operate-PC-01'));

    expect(useLabStore.getState().interactionMode).toBe('WORKSTATION');
    expect(useLabStore.getState().focusedWorkstationId).toBe('PC-01');
    expect(useLabStore.getState().isFocusMode).toBe(false);
    expect(screen.getByTestId('focus-mode-btn')).toHaveTextContent('Focus');
    expect(screen.queryByTestId('exit-focus-btn')).not.toBeInTheDocument();

    // Monitor surface shows pure dark glass when OFF; power button turns PC-01 on
    expect(screen.getByTestId('monitor-off-surface')).toBeInTheDocument();
    expect(screen.getByTestId('pc-keyboard-only-content')).toHaveClass('pointer-events-none');
    await user.click(screen.getByTestId('power-on-btn'));
    expect(getWorkstationStore('PC-01').getState().state).toBe('POWERING_ON');

    act(() => {
      useSimulationStore.getState().transitionTo('BIOS_POST');
      useSimulationStore.getState().transitionTo('BIOS_SETUP');
    });

    expect(await screen.findByTestId('bios-setup-screen')).toBeInTheDocument();
    expect(screen.getByText('BIOS SETUP UTILITY')).toBeInTheDocument();
    expect(screen.getByTestId('bios-tab-tools')).toHaveTextContent('Tools');
    expect(screen.getByTestId('bios-tab-exit')).toHaveTextContent('Exit');
    expect(screen.getByTestId('bios-copyright-footer')).toHaveTextContent(
      'v02.58 (C)Copyright 1985-2007, American Megatrends, Inc.'
    );
    expect(screen.getByText('F10 Save and Exit')).toBeInTheDocument();
    // By default Legacy Diskette A is [1.44M, 3.5 in.] and SATA/IDE Controller is Disabled -> MidasForce SSD is NOT detected yet
    expect(screen.getByTestId('bios-item-legacy-diskette')).toHaveTextContent('[1.44M, 3.5 in.]');
    expect(screen.getByTestId('bios-item-primary-sata')).toHaveTextContent('[Not Detected]');

    // Pure keyboard navigation inside BIOS: Main -> IDE Configuration (index 9 via ArrowUp x2 wrap, Gambar 42)
    await user.keyboard('{ArrowUp}{ArrowUp}{Enter}');
    expect(screen.getByTestId('bios-item-ide-cfg')).toHaveTextContent('[Disabled]');
    expect(screen.getByTestId('bios-options-panel')).toHaveTextContent('Enhanced');

    // Change ATA/IDE Configuration via authentic Options popup: Enter -> Down x2 -> Enter ([Enhanced])
    await user.keyboard('{Enter}');
    const idePopup = screen.getByTestId('bios-option-popup');
    expect(idePopup).toHaveTextContent('Disabled');
    expect(idePopup).toHaveTextContent('Compatible');
    expect(idePopup).toHaveTextContent('Enhanced');
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(screen.queryByTestId('bios-option-popup')).not.toBeInTheDocument();
    expect(screen.getByTestId('bios-item-ide-cfg')).toHaveTextContent('[Enhanced]');
    expect(screen.getByTestId('bios-item-ide-enhanced-mode')).toHaveTextContent('[S-ATA]');
    expect(screen.getByTestId('bios-item-ide-timeout')).toHaveTextContent('[35]');

    // Exit submenu via ESC -> Advanced tab (Gambar 43: verify exact 6 submenus)
    await user.keyboard('{Escape}{ArrowRight}');
    expect(screen.getByTestId('bios-item-adv-jumperfree')).toHaveTextContent('JumperFree Configuration');
    expect(screen.getByTestId('bios-item-adv-usb')).toHaveTextContent('USB Configuration');
    expect(screen.getByTestId('bios-item-adv-cpu')).toHaveTextContent('CPU Configuration');
    expect(screen.getByTestId('bios-item-adv-chipset')).toHaveTextContent('Chipset');
    expect(screen.getByTestId('bios-item-adv-onboard')).toHaveTextContent('Onboard Devices Configuration');
    expect(screen.getByTestId('bios-item-adv-pci')).toHaveTextContent('PCIPnP');

    // Navigate to Boot tab -> Boot Settings Configuration -> change Boot Mode Select from Legacy BIOS to UEFI via Options popup
    await user.keyboard('{ArrowRight}{ArrowRight}');
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(screen.getByTestId('bios-item-boot-mode')).toHaveTextContent('[Legacy BIOS]');
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('bios-option-popup')).toHaveTextContent('UEFI');
    await user.keyboard('{ArrowUp}{Enter}');
    expect(screen.getByTestId('bios-item-boot-mode')).toHaveTextContent('[UEFI]');

    // Toggle Focus / Exit Focus via outer HUD while preserving BIOS draft & keyboard-only focus lock
    await user.click(screen.getByTestId('focus-mode-btn'));
    expect(useLabStore.getState().isFocusMode).toBe(true);
    expect(screen.getByTestId('exit-focus-btn')).toHaveTextContent('Exit Focus');
    expect(screen.getByTestId('bios-item-boot-mode')).toHaveTextContent('[UEFI]');

    await user.click(screen.getByTestId('exit-focus-btn'));
    expect(useLabStore.getState().isFocusMode).toBe(false);
    expect(screen.getByTestId('focus-mode-btn')).toHaveTextContent('Focus');
    expect(screen.getByTestId('bios-item-boot-mode')).toHaveTextContent('[UEFI]');

    // F10 + Enter saves & restarts
    await user.keyboard('{F10}{Enter}');
    expect(getWorkstationStore('PC-01').getState().bios.sataControllerEnabled).toBe(true);
    expect(getWorkstationStore('PC-01').getState().bios.ideConfiguration).toBe('Enhanced');
    expect(getWorkstationStore('PC-01').getState().bios.bootMode).toBe('UEFI');

    // Simulate restart POST -> re-entering BIOS Setup now detects MidasForce SSD on SATA 1!
    act(() => {
      useSimulationStore.getState().transitionTo('BIOS_POST');
      useSimulationStore.getState().transitionTo('BIOS_SETUP');
    });
    expect(screen.getByTestId('bios-item-primary-sata')).toHaveTextContent('[MidasForce SSD 256]');

    // Return to 3D lab and inspect PC-02 -> remains powered off & Legacy BIOS
    await user.click(screen.getByTestId('leave-workstation-btn'));
    expect(useLabStore.getState().interactionMode).toBe('ROAMING');

    await user.click(screen.getByTestId('toggle-locator-btn'));
    await user.click(screen.getByTestId('quick-operate-PC-02'));
    expect(screen.getByTestId('monitor-off-surface')).toBeInTheDocument();
    expect(getWorkstationStore('PC-02').getState().state).toBe('OFF');
    expect(getWorkstationStore('PC-02').getState().bios.bootMode).toBe('LEGACY');
  });

  it('matches the UNIKOM Lab Hardware Komputer AMIBIOS v02.58 flow (Gambar 40-47)', async () => {
    const user = userEvent.setup();
    useLabStore.getState().focusWorkstation('PC-06');
    useLabStore.getState().finishTransitionToWorkstation();

    const pc6 = getWorkstationStore('PC-06').getState;
    pc6().setDiskAttached('usb-0', true);
    pc6().powerOn();
    pc6().transitionTo('BIOS_POST');
    pc6().transitionTo('BIOS_SETUP');

    render(<App />);
    expect(await screen.findByTestId('bios-setup-screen')).toBeInTheDocument();

    // Gambar 40: Main tab shows System Time/Date, Legacy Diskette A, Primary IDE Master/Slave, SATA 1-4, IDE Configuration, System Information
    expect(screen.getByTestId('bios-item-sys-time')).toBeInTheDocument();
    expect(screen.getByTestId('bios-item-sys-date')).toBeInTheDocument();
    expect(screen.getByTestId('bios-item-legacy-diskette')).toHaveTextContent('[1.44M, 3.5 in.]');
    expect(screen.getByTestId('bios-item-ide-master')).toHaveTextContent('[Not Detected]');
    expect(screen.getByTestId('bios-item-ide-slave')).toHaveTextContent('[Not Detected]');
    expect(screen.getByTestId('bios-item-primary-sata')).toHaveTextContent('[Not Detected]');
    expect(screen.getByTestId('bios-item-sata-2')).toHaveTextContent('[Not Detected]');
    expect(screen.getByTestId('bios-item-sata-3')).toHaveTextContent('[Not Detected]');
    expect(screen.getByTestId('bios-item-sata-4')).toHaveTextContent('[Not Detected]');
    expect(screen.getByTestId('bios-item-main-ide')).toHaveTextContent('IDE Configuration');
    expect(screen.getByTestId('bios-item-main-sysinfo')).toHaveTextContent('System Information');

    // Gambar 41: Open Legacy Diskette A Options popup -> move up 4x from 1.44M to Disabled -> Enter
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    const popup = screen.getByTestId('bios-option-popup');
    expect(popup).toHaveTextContent('Disabled');
    expect(popup).toHaveTextContent('1.44M, 3.5 in.');
    await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{Enter}');
    expect(screen.queryByTestId('bios-option-popup')).not.toBeInTheDocument();
    expect(screen.getByTestId('bios-item-legacy-diskette')).toHaveTextContent('[Disabled]');

    // Gambar 42: Main -> IDE Configuration (7 steps down from index 2 to index 9) -> ATA/IDE Configuration [Enhanced]
    await user.keyboard(
      '{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{Enter}'
    );
    expect(screen.getByTestId('bios-item-ide-cfg')).toHaveTextContent('[Disabled]');
    await user.keyboard('++');
    expect(screen.getByTestId('bios-item-ide-cfg')).toHaveTextContent('[Enhanced]');
    expect(screen.getByTestId('bios-item-ide-enhanced-mode')).toHaveTextContent('[S-ATA]');
    expect(screen.getByTestId('bios-item-ide-timeout')).toHaveTextContent('[35]');

    // Gambar 43 & 44: ESC -> Advanced -> USB Configuration
    await user.keyboard('{Escape}{ArrowRight}{ArrowDown}{Enter}');
    expect(screen.getByTestId('bios-info-lines')).toHaveTextContent('Module Version - 2.24.2-13.4');
    expect(screen.getByTestId('bios-info-lines')).toHaveTextContent('USB Devices Enabled :');
    expect(screen.getByTestId('bios-item-usb-ctrl')).toHaveTextContent('[Enabled]');
    expect(screen.getByTestId('bios-item-usb-20-ctrl')).toHaveTextContent('[Enabled]');
    expect(screen.getByTestId('bios-item-usb-legacy')).toHaveTextContent('[Auto]');
    expect(screen.getByTestId('bios-item-usb-20-mode')).toHaveTextContent('[HiSpeed]');
    expect(screen.getByTestId('bios-item-usb-mass-sub')).toHaveTextContent(
      'USB Mass Storage Device Configuration'
    );

    // Before F10 Save & Reboot, MidasForce SSD is NOT detected in Boot either (authentic POST-time detection)
    await user.keyboard('{Escape}{ArrowRight}{ArrowRight}');
    expect(screen.getByTestId('bios-item-boot-prio-sub')).toHaveTextContent('Boot Device Priority');
    expect(screen.getByTestId('bios-item-boot-hdd-sub')).toHaveTextContent('Hard Disk Drives');
    expect(screen.getByTestId('bios-item-boot-cfg-sub')).toHaveTextContent('Boot Settings Configuration');
    expect(screen.getByTestId('bios-item-boot-sec-sub')).toHaveTextContent('Security');

    await user.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByTestId('bios-item-hdd-1st')).toHaveTextContent('[USB:SanDisk]');
    expect(screen.queryByTestId('bios-item-hdd-2nd')).not.toBeInTheDocument();

    await user.keyboard('{Escape}{Enter}');
    expect(screen.getByTestId('bios-item-sub-boot-1')).toHaveTextContent('[Not Detected]');
    expect(screen.getByTestId('bios-item-sub-boot-2')).toHaveTextContent('[USB:SanDisk]');

    // F10 Save & Exit -> reboot through POST -> re-enter BIOS Setup so SATA 1 & Boot now detect MidasForce SSD
    await user.keyboard('{F10}{Enter}');
    act(() => {
      pc6().transitionTo('BIOS_POST');
      pc6().transitionTo('BIOS_SETUP');
    });

    // Main now shows [MidasForce SSD 256] on SATA 1
    expect(await screen.findByTestId('bios-item-primary-sata')).toHaveTextContent('[MidasForce SSD 256]');

    // Gambar 45 & 46: Boot -> Hard Disk Drives now shows both [HDD:4M-MidasForce ] and [USB:SanDisk]
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByTestId('bios-item-hdd-1st')).toHaveTextContent('[HDD:4M-MidasForce ]');
    expect(screen.getByTestId('bios-item-hdd-2nd')).toHaveTextContent('[USB:SanDisk]');
    await user.keyboard('{Enter}');
    const hddPopup = screen.getByTestId('bios-option-popup');
    expect(hddPopup).toHaveTextContent('HDD:4M-MidasForce');
    expect(hddPopup).toHaveTextContent('USB:SanDisk');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByTestId('bios-item-hdd-1st')).toHaveTextContent('[USB:SanDisk]');
    expect(screen.getByTestId('bios-item-hdd-2nd')).toHaveTextContent('[HDD:4M-MidasForce ]');

    // Gambar 47: ESC -> Boot Device Priority shows both [USB:SanDisk] (1st) and [HDD:4M-MidasForce ] (2nd) + [ATAPI CD-ROM] (3rd)
    await user.keyboard('{Escape}{Enter}');
    expect(screen.getByTestId('bios-item-sub-boot-1')).toHaveTextContent('[USB:SanDisk]');
    expect(screen.getByTestId('bios-item-sub-boot-2')).toHaveTextContent('[HDD:4M-MidasForce ]');
    expect(screen.getByTestId('bios-item-sub-boot-3')).toHaveTextContent('[ATAPI CD-ROM]');

    // Enter opens Options popup listing all boot devices; Escape cancels cleanly
    await user.keyboard('{Enter}');
    const bootPopup = screen.getByTestId('bios-option-popup');
    expect(bootPopup).toHaveTextContent('HDD:4M-MidasForce');
    expect(bootPopup).toHaveTextContent('USB:SanDisk');
    expect(bootPopup).toHaveTextContent('Removable Dev.');
    expect(bootPopup).toHaveTextContent('ATAPI CD-ROM');
    expect(bootPopup).toHaveTextContent('Disabled');
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('bios-option-popup')).not.toBeInTheDocument();

    // Direct swap inside Boot Device Priority via -/+ still works seamlessly
    await user.keyboard('-');
    expect(screen.getByTestId('bios-item-sub-boot-1')).toHaveTextContent('[HDD:4M-MidasForce ]');
    expect(screen.getByTestId('bios-item-sub-boot-2')).toHaveTextContent('[USB:SanDisk]');
    await user.keyboard('+');
    expect(screen.getByTestId('bios-item-sub-boot-1')).toHaveTextContent('[USB:SanDisk]');
    expect(screen.getByTestId('bios-item-sub-boot-2')).toHaveTextContent('[HDD:4M-MidasForce ]');

    // F10 Save and Exit -> persists Legacy Diskette A Disabled + Enhanced IDE + USB first boot order
    await user.keyboard('{F10}{Enter}');
    expect(pc6().bios.legacyDisketteA).toBe('Disabled');
    expect(pc6().bios.sataControllerEnabled).toBe(true);
    expect(pc6().bios.ideConfiguration).toBe('Enhanced');
    expect(pc6().bios.bootPriorityGroups).toEqual(['USB', 'SSD', 'CDROM']);
    expect(pc6().bios.bootOrder[0]).toBe('USB');
  });

  it('creates partitions in Windows Setup completely via keyboard without mouse', async () => {
    const user = userEvent.setup();
    useLabStore.getState().focusWorkstation('PC-04');
    useLabStore.getState().finishTransitionToWorkstation();

    const s = getWorkstationStore('PC-04').getState;
    s().updateBiosConfig({ sataControllerEnabled: true });
    s().powerOn();
    s().transitionTo('BIOS_POST');
    s().transitionTo('USB_BOOT');
    s().transitionTo('WINDOWS_SETUP');
    s().transitionTo('ACTIVATION');
    s().skipProductKey();
    s().selectEditionAndContinue('Windows 10 Pro');
    s().acceptLicenseAndContinue();
    s().selectCustomInstall();

    render(<App />);
    expect(screen.getByTestId('disk-partition-screen')).toBeInTheDocument();
    expect(screen.getByTestId('disk-row-0-unallocated')).toHaveTextContent('Drive 0 Unallocated Space');
    expect(screen.getByTestId('disk-row-0-unallocated')).toHaveTextContent('238.4 GB');
    expect(screen.getByTestId('part-btn-new')).toHaveTextContent('New');
    expect(screen.getByTestId('part-btn-extend')).toHaveTextContent('Extend');
    expect(screen.getByTestId('partition-next-btn')).toHaveTextContent('Next');

    // Alt+E opens New (N_e_w) partition size box, type size, Alt+A applies, Enter confirms system partitions modal
    await user.keyboard('{Alt>}e{/Alt}');
    const sizeInput = screen.getByTestId('partition-size-input');
    expect(sizeInput).toHaveFocus();
    await user.clear(sizeInput);
    await user.type(sizeInput, '100000');
    await user.keyboard('{Alt>}a{/Alt}');

    expect(screen.getByTestId('confirm-syspart-ok')).toHaveFocus();
    await user.keyboard('{Enter}');

    expect(s().disks.find((d) => d.id === 0)?.partitions.length).toBe(2);
    expect(screen.getByTestId('disk-row-0-partition-1')).toHaveTextContent(
      'Drive 0 Partition 1: System Reserved'
    );
    expect(screen.getByTestId('disk-row-0-partition-2')).toHaveTextContent('Drive 0 Partition 2');

    // Alt+N launches Windows Installation on selected Primary partition
    await user.keyboard('{Alt>}n{/Alt}');
    expect(s().state).toBe('INSTALLATION');
  });

  it('re-enables mouse/cursor interaction from OOBE & setup profile through Windows 10 Desktop', async () => {
    const user = userEvent.setup();
    useLabStore.getState().focusWorkstation('PC-01');
    useLabStore.getState().finishTransitionToWorkstation();

    const s = getWorkstationStore('PC-01').getState;
    s().updateBiosConfig({ sataControllerEnabled: true });
    s().powerOn();
    s().transitionTo('BIOS_POST');
    s().transitionTo('USB_BOOT');
    s().transitionTo('WINDOWS_SETUP');
    s().transitionTo('ACTIVATION');
    s().skipProductKey();
    s().selectEditionAndContinue('Windows 10 Pro');
    s().acceptLicenseAndContinue();
    s().selectCustomInstall();
    const ssdRow = buildDiskTableRows(s().disks, s().hardware, s().bios)[0];
    s().startWindowsInstallation(ssdRow);
    s().completeWindowsFileInstallation();
    s().restartAfterInstallation();
    s().disconnectUsbAndBootSsd();
    s().transitionTo('OOBE_REGION');

    render(<App />);
    // Setup profile / OOBE allows mouse clicking
    expect(screen.getByTestId('pc-keyboard-only-content')).not.toHaveClass('pointer-events-none');
    await user.click(screen.getByTestId('oobe-region-next'));
    expect(s().state).toBe('OOBE_KEYBOARD');

    act(() => {
      s().transitionTo('OOBE_NETWORK');
      s().transitionTo('OOBE_ACCOUNT');
      s().updateOobe({ username: 'LabTech', password: '' });
      s().transitionTo('OOBE_PRIVACY');
      s().transitionTo('OOBE_FINALIZATION');
      s().completeOobeSetup();
      s().attemptLogin('');
    });

    expect(screen.getByTestId('windows-desktop-screen')).toBeInTheDocument();
    expect(screen.getByTestId('pc-keyboard-only-content')).not.toHaveClass('pointer-events-none');
    expect(screen.getByTestId('desktop-icon-recycle')).toHaveTextContent('Recycle Bin');
    expect(screen.getByTestId('desktop-icon-edge')).toHaveTextContent('Microsoft Edge');
    expect(screen.queryByTestId('desktop-icon-explorer')).not.toBeInTheDocument();

    // Opening Microsoft Edge renders live Instagram embed inside the simulated PC (never spawns a host tab)
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    await user.click(screen.getByTestId('desktop-icon-edge'));
    expect(openSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('edge-app')).toHaveTextContent('ersyadramadhan • Instagram');
    expect(screen.getByTestId('edge-live-iframe')).toHaveAttribute(
      'src',
      'https://www.instagram.com/ersyadramadhan/embed/'
    );
    openSpy.mockRestore();

    // Mouse clicks work normally on taskbar File Explorer, Start Menu, System Info & Disk Management
    await user.click(screen.getByTestId('taskbar-app-explorer'));
    expect(screen.getByTestId('explorer-drive-C')).toBeInTheDocument();

    await user.click(screen.getByTestId('taskbar-start-btn'));
    await user.click(screen.getByTestId('start-app-msinfo'));
    expect(screen.getByTestId('system-info-app')).toHaveTextContent('DESKTOP-PC01');
    expect(screen.getByTestId('system-info-app')).toHaveTextContent('Microsoft Windows 10 Pro');
    expect(screen.getByTestId('system-info-app')).toHaveTextContent('H61M-DS2');
    expect(screen.getByTestId('system-info-app')).toHaveTextContent('MidasForce SSD 256 GB');

    await user.click(screen.getByTestId('taskbar-start-btn'));
    await user.click(screen.getByTestId('start-app-diskmgmt'));
    expect(screen.getByTestId('disk-management-app')).toHaveTextContent('238.4 GB');
    expect(screen.getByTestId('disk-management-app')).toHaveTextContent('System Reserved');
    expect(screen.getByTestId('disk-management-app')).toHaveTextContent(
      'Healthy (System, Active, Primary Partition)'
    );

    // Keyboard Escape still works to close active Desktop window cleanly without exiting PC
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('disk-management-app')).not.toBeInTheDocument();
    expect(useLabStore.getState().interactionMode).toBe('WORKSTATION');
  });

  it('keeps CPU power strictly on CPU tower button while monitor power only toggles the monitor display', async () => {
    const user = userEvent.setup();
    useLabStore.getState().focusWorkstation('PC-03');
    useLabStore.getState().finishTransitionToWorkstation();

    render(<App />);
    const pc3 = getWorkstationStore('PC-03').getState;
    expect(pc3().state).toBe('OFF');
    expect(pc3().monitorPoweredOn).toBe(true);

    // Toggling Monitor Power Off/On when CPU is OFF does NOT boot the PC
    await user.click(screen.getByTestId('bezel-monitor-power-btn'));
    expect(pc3().monitorPoweredOn).toBe(false);
    expect(pc3().state).toBe('OFF');
    expect(screen.getByTestId('monitor-power-off-surface')).toBeInTheDocument();

    await user.click(screen.getByTestId('bezel-monitor-power-btn'));
    expect(pc3().monitorPoweredOn).toBe(true);
    expect(pc3().state).toBe('OFF');

    // Turning on the PC happens via CPU Power button
    await user.click(screen.getByTestId('power-on-btn'));
    expect(pc3().state).toBe('POWERING_ON');

    act(() => {
      pc3().transitionTo('BIOS_POST');
      pc3().transitionTo('BIOS_SETUP');
    });
    expect(await screen.findByTestId('bios-setup-screen')).toBeInTheDocument();

    // Turning off Monitor Power blacks out display ONLY while CPU keeps running in BIOS_SETUP
    await user.click(screen.getByTestId('bezel-monitor-power-btn'));
    expect(pc3().state).toBe('BIOS_SETUP');
    expect(screen.getByTestId('monitor-power-off-surface')).toBeInTheDocument();

    // Turning Monitor Power back on restores live BIOS view immediately
    await user.click(screen.getByTestId('bezel-monitor-power-btn'));
    expect(screen.queryByTestId('monitor-power-off-surface')).not.toBeInTheDocument();
    expect(screen.getByTestId('bios-setup-screen')).toBeInTheDocument();
  });

  it('renders authentic American Megatrends POST screen and opens BIOS Setup on F1', async () => {
    const user = userEvent.setup();
    useLabStore.getState().focusWorkstation('PC-02');
    useLabStore.getState().finishTransitionToWorkstation();

    const pc2 = getWorkstationStore('PC-02').getState;
    pc2().setSimulationSpeed(2);
    pc2().powerOn();
    pc2().transitionTo('BIOS_POST');
    pc2().transitionTo('DEVICE_DETECTION');

    render(<App />);
    const postScreen = screen.getByTestId('bios-post-screen');
    expect(postScreen).toHaveTextContent('American');
    expect(postScreen).toHaveTextContent('Megatrends');
    expect(postScreen).toHaveTextContent('AMIBIOS(C)2021 American Megatrends, Inc.');
    expect(postScreen).toHaveTextContent('Total Memory:');
    expect(postScreen).toHaveTextContent('Press DEL or F1 to Run SETUP');

    await user.keyboard('{F1}');
    expect(postScreen).toHaveTextContent('Entering SETUP...');
    expect(await screen.findByTestId('bios-setup-screen', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(pc2().state).toBe('BIOS_SETUP');
  });

  it('displays realistic AMIBIOS no-boot console (no fake cards/buttons) and boots on keypress once SanDisk USB is inserted', async () => {
    const user = userEvent.setup();
    useLabStore.getState().focusWorkstation('PC-05');
    useLabStore.getState().finishTransitionToWorkstation();

    const pc5 = getWorkstationStore('PC-05').getState;
    pc5().powerOn();
    pc5().transitionTo('BIOS_POST');
    pc5().transitionTo('DEVICE_DETECTION');
    pc5().bootUsingPriorityOrder();

    expect(pc5().state).toBe('ERROR_RECOVERY');

    render(<App />);
    const errScreen = screen.getByTestId('error-recovery-screen');
    expect(errScreen).toHaveTextContent('Reboot and Select proper Boot device');
    expect(errScreen).toHaveTextContent('or Insert Boot Media in selected Boot device and press a key');
    expect(errScreen).not.toHaveTextContent('BOOT FAILURE');
    expect(errScreen).not.toHaveTextContent('System Info:');
    expect(screen.getAllByTestId('amibios-no-boot-line')).toHaveLength(1);

    // Pressing a key while still having no bootable media repeats the prompt line-by-line
    await user.keyboard('{Enter}');
    expect(pc5().state).toBe('ERROR_RECOVERY');
    expect(screen.getAllByTestId('amibios-no-boot-line')).toHaveLength(2);

    // Insert SanDisk USB while Boot Option #1 is still SSD -> stays in ERROR_RECOVERY (no auto-skip)
    act(() => {
      pc5().setDiskAttached('usb-0', true);
    });
    await user.keyboard('{Enter}');
    expect(pc5().state).toBe('ERROR_RECOVERY');
    expect(screen.getAllByTestId('amibios-no-boot-line')).toHaveLength(3);

    // Set Boot Option #1 to USB -> press a key -> boots directly into USB_BOOT
    act(() => {
      pc5().updateBiosConfig({ bootOrder: ['USB', 'SSD', 'DVD', 'NETWORK'] });
    });
    await user.keyboard('{Enter}');
    expect(pc5().state).toBe('USB_BOOT');
  });

  it('supports interactive whiteboard marker/eraser toolbar, clear/reset, and ESC exit', async () => {
    const user = userEvent.setup();
    render(<App />);

    act(() => {
      useLabStore.getState().startRoaming();
      // The player spawns in the kost now; the whiteboard is only offered once they are inside the Lab
      useLabStore.getState().setPlayerInLabRoom(true);
    });

    await user.click(screen.getByTestId('open-whiteboard-btn'));
    expect(useLabStore.getState().interactionMode).toBe('WHITEBOARD');
    expect(screen.getByTestId('whiteboard-toolbar')).toBeInTheDocument();

    await user.click(screen.getByTestId('wb-color-red'));
    expect(useLabStore.getState().whiteboardColor).toBe('#dc2626');
    expect(useLabStore.getState().whiteboardTool).toBe('MARKER');

    await user.click(screen.getByTestId('wb-tool-eraser'));
    expect(useLabStore.getState().whiteboardTool).toBe('ERASER');

    await user.click(screen.getByTestId('wb-clear-btn'));
    await user.click(screen.getByTestId('wb-reset-notes-btn'));

    await user.keyboard('{Escape}');
    expect(useLabStore.getState().interactionMode).toBe('ROAMING');
    expect(screen.queryByTestId('whiteboard-toolbar')).not.toBeInTheDocument();
  });

  it('opens projector control via E interaction, projects a YouTube link onto the whiteboard, and toggles power', async () => {
    const user = userEvent.setup();
    render(<App />);

    act(() => {
      useLabStore.getState().startRoaming();
      useLabStore.getState().setHoveredTarget({
        pcId: null,
        part: 'PROJECTOR',
        actionHint: '[Click / E] Projector Control (YouTube / Power)',
      });
    });

    // When projector is powered ON and idle (no video), shows authentic InFocus blue No Signal screen
    expect(screen.getByTestId('projector-idle-screen')).toBeInTheDocument();
    expect(screen.getByTestId('projector-idle-screen')).toHaveTextContent('No Signal');

    await user.keyboard('e');
    expect(screen.getByTestId('projector-control-modal')).toBeInTheDocument();

    const ytInput = screen.getByTestId('projector-youtube-input');
    await user.type(ytInput, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await user.click(screen.getByTestId('projector-apply-btn'));

    expect(screen.queryByTestId('projector-idle-screen')).not.toBeInTheDocument();

    expect(useLabStore.getState().projectorVideoId).toBe('dQw4w9WgXcQ');
    expect(useLabStore.getState().projectorPoweredOn).toBe(true);
    expect(useLabStore.getState().projectorStartedAt).toEqual(expect.any(Number));
    const iframe = screen.getByTestId('projector-youtube-iframe');
    expect(iframe.getAttribute('src')).toContain('https://www.youtube.com/embed/dQw4w9WgXcQ');
    expect(iframe.getAttribute('src')).toContain('autoplay=1');
    expect(iframe.getAttribute('src')).toContain('enablejsapi=1');

    // Toggling mute and adjusting Volume Bar use postMessage and must NOT remount/reload the iframe DOM node
    act(() => {
      useLabStore.getState().setProjectorModalOpen(true);
    });
    const volumeSlider = screen.getByTestId('projector-volume-slider') as HTMLInputElement;
    expect(volumeSlider.value).toBe('80');
    fireEvent.change(volumeSlider, { target: { value: '35' } });
    expect(useLabStore.getState().projectorVolume).toBe(35);
    expect(useLabStore.getState().projectorMuted).toBe(false);
    expect(screen.getByTestId('projector-volume-osd')).toHaveTextContent('35%');
    expect(screen.getByTestId('projector-youtube-iframe')).toBe(iframe);

    await user.click(screen.getByTestId('projector-mute-btn'));
    expect(useLabStore.getState().projectorMuted).toBe(true);
    expect(screen.getByTestId('projector-volume-osd')).toHaveTextContent('MUTE');
    expect(screen.getByTestId('projector-youtube-iframe')).toBe(iframe);

    // Remote projector hydration updates video & startedAt without overwriting local mute preference
    act(() => {
      useLabStore.getState().applyRemoteProjectorState({
        poweredOn: true,
        youtubeUrl: 'https://youtu.be/jNQXAC9IVRw',
        videoId: 'jNQXAC9IVRw',
        brightness: 0.9,
        startedAt: Date.now() - 30000,
      });
    });
    expect(useLabStore.getState().projectorVideoId).toBe('jNQXAC9IVRw');
    expect(useLabStore.getState().projectorMuted).toBe(true);
    expect(screen.getByTestId('projector-youtube-iframe').getAttribute('src')).toContain('start=');

    // Projecting a Kick.com live channel works cleanly and Kick VOD shows helpful error
    const mediaInput = screen.getByTestId('projector-youtube-input');
    await user.clear(mediaInput);
    await user.type(mediaInput, 'https://kick.com/xqc/videos/12345-vod');
    await user.click(screen.getByTestId('projector-apply-btn'));
    expect(screen.getByTestId('projector-url-error')).toHaveTextContent(/Live Channel/i);

    await user.clear(mediaInput);
    await user.type(mediaInput, 'https://kick.com/xqc');
    await user.click(screen.getByTestId('projector-apply-btn'));
    expect(useLabStore.getState().projectorVideoId).toBe('kick:channel:xqc');
    const kickIframe = screen.getByTestId('projector-kick-iframe');
    expect(kickIframe.getAttribute('src')).toBe(
      'https://player.kick.com/xqc?autoplay=true&muted=true'
    );

    act(() => {
      useLabStore.getState().setProjectorModalOpen(true);
    });
    await user.click(screen.getByTestId('projector-power-btn'));
    expect(useLabStore.getState().projectorPoweredOn).toBe(false);
    expect(screen.queryByTestId('projector-youtube-iframe')).not.toBeInTheDocument();
    expect(screen.queryByTestId('projector-kick-iframe')).not.toBeInTheDocument();
    expect(screen.queryByTestId('projector-idle-screen')).not.toBeInTheDocument();
  });

  it('supports read-only Spectate mode (Watch) on occupied workstations with live BIOS mirror and ESC exit', async () => {
    const user = userEvent.setup();
    const peerId = '88888888-8888-4888-8888-888888888888';

    useMultiplayerStore.getState().setPlayers([
      {
        player_id: peerId,
        username: 'StudentA',
        avatar_color: '#38bdf8',
        pos_x: 0,
        pos_y: 1.66,
        pos_z: 4,
        rot_yaw: 0,
        rot_pitch: 0,
        animation_state: 'seated',
        seated_pc_id: 'PC-01',
        connection_status: 'online',
        joined_at: new Date().toISOString(),
        last_seen: new Date().toISOString(),
      },
    ]);

    const pc1 = getWorkstationStore('PC-01').getState;
    pc1().powerOn();
    pc1().transitionTo('BIOS_POST');
    pc1().transitionTo('BIOS_SETUP');

    useLabStore.getState().startRoaming();
    useLabStore.getState().setPlayerInLabRoom(true);
    render(<App />);
    await user.click(screen.getByTestId('toggle-locator-btn'));
    expect(screen.getByTestId('locator-cell-PC-01')).toHaveTextContent('In use by StudentA');
    expect(screen.queryByTestId('quick-operate-PC-01')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('quick-watch-PC-01'));
    expect(useLabStore.getState().interactionMode).toBe('WORKSTATION');
    expect(useLabStore.getState().isSpectating).toBe(true);
    expect(screen.getByTestId('spectate-mode-badge')).toHaveTextContent('WATCHING StudentA');
    expect(screen.getByTestId('spectate-readonly-bar')).toBeInTheDocument();
    expect(screen.getByTestId('pc-keyboard-only-content')).toHaveClass('pointer-events-none');
    expect(screen.queryByTestId('power-on-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('bezel-power-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('workspace-reset-pc-btn')).not.toBeInTheDocument();

    act(() => {
      setBiosScreenSnapshot('PC-01', {
        activeTab: 'Advanced',
        submenu: 'SATA Configuration',
        sectionTitle: 'SATA Configuration',
        selectedIndex: 0,
        rows: [{ label: 'OnChip SATA Controller', value: '[Enabled]' }],
        helpTitle: 'SATA Controller',
        helpText: 'Enable or disable SATA controller.',
        shortcutActionLine: 'Enter: Select',
        statusMsg: '',
      });
    });

    const mirror = await screen.findByTestId('spectate-bios-mirror');
    expect(mirror).toHaveTextContent('SATA Configuration');
    expect(mirror).toHaveTextContent('[Enabled]');

    // Keyboard input while spectating does not save/mutate PC-01
    await user.keyboard('{F10}{Enter}');
    expect(pc1().bios.sataControllerEnabled).toBe(false);
    expect(pc1().state).toBe('BIOS_SETUP');

    // Bare Escape immediately exits Spectate Mode back to ROAMING
    await user.keyboard('{Escape}');
    expect(useLabStore.getState().interactionMode).toBe('ROAMING');
    expect(useLabStore.getState().isSpectating).toBe(false);
  });

  it('scopes factory reset to the active workstation only and removes global Reset All from Pause Menu', async () => {
    const user = userEvent.setup();
    const pc1 = getWorkstationStore('PC-01').getState;
    const pc2 = getWorkstationStore('PC-02').getState;

    pc1().updateBiosConfig({ sataControllerEnabled: true });
    pc1().powerOn();
    pc2().powerOn();

    useLabStore.getState().focusWorkstation('PC-01');
    useLabStore.getState().finishTransitionToWorkstation();

    render(<App />);
    await user.click(screen.getByTestId('workspace-reset-pc-btn'));
    expect(screen.getByTestId('confirm-reset-pc-panel')).toBeInTheDocument();
    await user.click(screen.getByTestId('confirm-reset-pc-btn'));

    expect(pc1().state).toBe('OFF');
    expect(pc1().bios.sataControllerEnabled).toBe(false);
    expect(pc2().state).toBe('POWERING_ON');

    await user.click(screen.getByTestId('leave-workstation-btn'));
    await user.click(screen.getByTestId('pause-lab-btn'));
    expect(screen.getByTestId('lab-pause-menu')).toBeInTheDocument();
    expect(screen.queryByText('Reset All 16 Workstations')).not.toBeInTheDocument();
    expect(screen.getByTestId('pause-reset-pc-safety')).toBeInTheDocument();
  });

  it('shows right-side Start Random Question popup during disk partitioning and marks COMPLETED when 3 partitions match within 5 GB tolerance', async () => {
    const user = userEvent.setup();
    useLabStore.getState().focusWorkstation('PC-05');
    useLabStore.getState().finishTransitionToWorkstation();

    const s = getWorkstationStore('PC-05').getState;
    s().updateBiosConfig({ sataControllerEnabled: true });
    s().powerOn();
    s().transitionTo('BIOS_POST');
    s().transitionTo('USB_BOOT');
    s().transitionTo('WINDOWS_SETUP');
    s().transitionTo('ACTIVATION');
    s().skipProductKey();
    s().selectEditionAndContinue('Windows 10 Pro');
    s().acceptLicenseAndContinue();
    s().selectCustomInstall();

    render(<App />);
    expect(screen.getByTestId('disk-partition-screen')).toBeInTheDocument();
    expect(screen.getByTestId('partition-question-popup')).toBeInTheDocument();

    await user.click(screen.getByTestId('start-partition-question-btn'));
    const row1 = screen.getByTestId('partition-target-row-1');
    const row2 = screen.getByTestId('partition-target-row-2');
    const row3 = screen.getByTestId('partition-target-row-3');
    expect(screen.queryByTestId('partition-question-completed')).not.toBeInTheDocument();
    expect(screen.getByTestId('partition-question-status')).toHaveTextContent('0/3');
    expect(screen.getByTestId('partition-remainder-position')).toHaveTextContent(
      /Sisa:\s*(AWAL|TENGAH|AKHIR)/
    );

    const rows = [row1, row2, row3];
    const remainderRows = rows.filter((r) => r.getAttribute('data-is-remainder') === 'true');
    expect(remainderRows).toHaveLength(1);
    expect(remainderRows[0]).toHaveTextContent('SISA');

    const parseFixedGB = (el: HTMLElement): number | null => {
      if (el.getAttribute('data-is-remainder') === 'true') return null;
      const m =
        el.textContent?.match(/(\d+)\s*GB\s*(?:Belum|Saat|Sesuai)/i) ??
        el.textContent?.match(/MB\)\s*(\d+)\s*GB/i);
      if (!m) throw new Error(`Could not parse target GB from: ${el.textContent}`);
      return Number(m[1]);
    };

    const parsed = rows.map(parseFixedGB);
    const fixedSum = parsed.reduce<number>((acc, val) => acc + (val ?? 0), 0);
    const computedTargets = parsed.map((val) => (val === null ? 238 - fixedSum : val));
    const [g1, g2, g3] = computedTargets;
    expect(g3).toBeGreaterThanOrEqual(35);

    // Create Partition 1 via keyboard using decimal MB (targetGB * 1000) to test tolerance
    await user.keyboard('{Alt>}e{/Alt}');
    const sizeInput1 = screen.getByTestId('partition-size-input');
    await user.clear(sizeInput1);
    await user.type(sizeInput1, String(g1 * 1000));
    await user.keyboard('{Alt>}a{/Alt}');
    await user.keyboard('{Enter}'); // Confirm system partitions dialog
    expect(screen.getByTestId('partition-question-status')).toHaveTextContent('1/3');

    // Select trailing unallocated space row and create Partition 2 (g2 * 1000 MB)
    const rowsAfter1 = buildDiskTableRows(s().disks, s().hardware, s().bios);
    const unallocAfter1 = rowsAfter1.find((r) => r.kind === 'UNALLOCATED')!;
    act(() => {
      s().selectDiskRow(unallocAfter1.rowId);
    });
    await user.keyboard('{Alt>}e{/Alt}');
    const sizeInput2 = screen.getByTestId('partition-size-input');
    await user.clear(sizeInput2);
    await user.type(sizeInput2, String(g2 * 1000));
    await user.keyboard('{Alt>}a{/Alt}');
    expect(screen.getByTestId('partition-question-status')).toHaveTextContent('2/3');

    // Select remaining unallocated space and create Partition 3 (full remainder)
    const rowsAfter2 = buildDiskTableRows(s().disks, s().hardware, s().bios);
    const unallocAfter2 = rowsAfter2.find((r) => r.kind === 'UNALLOCATED')!;
    act(() => {
      s().selectDiskRow(unallocAfter2.rowId);
    });
    await user.keyboard('{Alt>}e{/Alt}');
    await user.keyboard('{Alt>}a{/Alt}');

    expect(screen.getByTestId('partition-question-status')).toHaveTextContent('COMPLETED');
    expect(screen.getByTestId('partition-question-completed')).toBeInTheDocument();
    expect(screen.getByTestId('partition-count-check')).toHaveTextContent('3 / 3');
  });

  it('keeps POST hardware details steady in Spectate Mode without local POST timers mutating state', () => {
    vi.useFakeTimers();
    try {
      const pc2 = getWorkstationStore('PC-02').getState;
      pc2().powerOn();
      pc2().transitionTo('BIOS_POST');

      useLabStore.getState().spectateWorkstation('PC-02');
      useLabStore.getState().finishTransitionToWorkstation();

      render(<App />);
      expect(screen.getByTestId('spectate-mode-badge')).toBeInTheDocument();
      const postScreen = screen.getByTestId('bios-post-screen');
      expect(postScreen).toHaveTextContent('Detected Devices...');
      expect(postScreen).toHaveTextContent('Total Memory: 16384MB');

      act(() => {
        vi.advanceTimersByTime(5000);
      });

      expect(pc2().state).toBe('BIOS_POST');
    } finally {
      vi.useRealTimers();
    }
  });

  it('controls AC remote modal, Lecturer Laptop announcements/challenges, Router offline projector, and MCB blackout PC lock', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Enter lab roaming
    await user.type(screen.getByTestId('player-username-input'), 'DosenLab');
    await user.click(screen.getByTestId('enter-lab-btn'));

    // 1. AC Remote Control Modal
    act(() => {
      useLabStore.getState().setAcModalOpen(true);
    });
    expect(await screen.findByTestId('ac-control-modal')).toBeInTheDocument();
    expect(screen.getByTestId('ac-temp-readout')).toHaveTextContent('22°C');
    await user.click(screen.getByTestId('ac-temp-down-btn'));
    expect(useLabStore.getState().acTemperature).toBe(21);
    await user.click(screen.getByTestId('ac-swing-btn'));
    expect(useLabStore.getState().acSwingOn).toBe(false);
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('ac-control-modal')).not.toBeInTheDocument();

    // 2. Lecturer Seat -> Attendance Book & Lecturer Laptop Announcement + Class Challenge
    act(() => {
      useLabStore.getState().focusLecturerSeat();
      useLabStore.getState().finishTransitionToLecturerSeat();
    });
    expect(await screen.findByTestId('lecturer-seat-bar')).toBeInTheDocument();

    await user.click(screen.getByTestId('open-attendance-book-btn'));
    expect(await screen.findByTestId('attendance-book-modal')).toBeInTheDocument();
    expect(screen.getByText('PC-01')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(screen.getByTestId('open-lecturer-laptop-btn'));
    expect(await screen.findByTestId('lecturer-laptop-modal')).toBeInTheDocument();
    await user.type(screen.getByTestId('lecturer-announcement-input'), 'Ujian partisi dimulai');
    await user.click(screen.getByTestId('lecturer-send-announcement-btn'));
    expect(await screen.findByTestId('class-announcement-banner')).toHaveTextContent(
      'Ujian partisi dimulai'
    );
    await user.click(screen.getByTestId('lecturer-broadcast-challenge-btn'));
    expect(useLabStore.getState().sharedPartitionChallenge).not.toBeNull();
    await user.keyboard('{Escape}');
    await user.click(screen.getByTestId('leave-lecturer-seat-btn'));

    // 3. Router Offline sets HUD NET OFF badge and disables YouTube Projector stream
    act(() => {
      useLabStore.getState().setProjectorVideo('https://youtu.be/dQw4w9WgXcQ', 'dQw4w9WgXcQ');
      useLabStore.getState().setLabNetworkOnline(false);
    });
    expect(screen.getByTestId('hud-net-offline-badge')).toHaveTextContent('NET OFF');
    expect(screen.getByTestId('projector-no-network-screen')).toBeInTheDocument();

    // 4. MCB Blackout shows BLACKOUT badge and disables PC power-on until MCB restored
    act(() => {
      useLabStore.getState().setMainPowerOn(false);
      useLabStore.getState().focusWorkstation('PC-01');
      useLabStore.getState().finishTransitionToWorkstation();
    });
    expect(screen.getByTestId('power-on-btn')).toBeDisabled();
    expect(screen.getByTestId('power-on-btn')).toHaveTextContent('No Power (MCB OFF)');

    act(() => {
      useLabStore.getState().setMainPowerOn(true);
    });
    expect(screen.getByTestId('power-on-btn')).not.toBeDisabled();
  });

  it('supports picking up handheld AC remote and tuning temperature with the scrollbar HUD', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByTestId('player-username-input'), 'AcTester');
    await user.click(screen.getByTestId('enter-lab-btn'));

    expect(screen.queryByTestId('held-ac-remote-hud')).not.toBeInTheDocument();

    act(() => {
      useLabStore.getState().pickupAcRemote();
    });

    const hud = await screen.findByTestId('held-ac-remote-hud');
    expect(hud).toBeInTheDocument();
    expect(screen.getByTestId('remote-hud-temp-val')).toHaveTextContent('22°C');

    await user.click(screen.getByTestId('remote-hud-swing-btn'));
    expect(useLabStore.getState().acSwingOn).toBe(false);

    await user.click(screen.getByTestId('remote-hud-power-btn'));
    expect(useLabStore.getState().acPoweredOn).toBe(false);

    const slider = screen.getByTestId('ac-temp-scrollbar') as HTMLInputElement;
    act(() => {
      // Simulate range input change for AC scrollbar control
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      )?.set;
      nativeInputValueSetter?.call(slider, '17');
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    });
    // Fallback explicit click on return button verifies returning remote hides HUD
    await user.click(screen.getByTestId('return-ac-remote-btn'));
    expect(useLabStore.getState().heldAcRemote).toBe(false);
    expect(screen.queryByTestId('held-ac-remote-hud')).not.toBeInTheDocument();
  });

  it('shows Betuah popup near Lab exit door, teleports to Betuah L1/L2, and returns to Lab', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByTestId('player-username-input'), 'KulinerTester');
    await user.click(screen.getByTestId('enter-lab-btn'));

    expect(screen.getByTestId('hud-location-title')).toHaveTextContent('DIPATIUKUR DISTRICT');
    expect(screen.queryByTestId('exit-location-popup')).not.toBeInTheDocument();

    // Walking near the Lab rear glass exit door shows the Betuah teleport popup
    act(() => {
      useLabStore.getState().setNearExitPortal(true);
    });

    const popup = await screen.findByTestId('exit-location-popup');
    expect(popup).toBeInTheDocument();
    expect(screen.getByTestId('teleport-betuah-btn')).toHaveTextContent('Betuah');

    // Clicking Betuah teleports player to Rumah Makan Betuah L1
    await user.click(screen.getByTestId('teleport-betuah-btn'));
    expect(useLabStore.getState().activeLocation).toBe('BETUAH');
    expect(screen.getByTestId('hud-location-title')).toHaveTextContent('BETUAH');
    expect(screen.getByTestId('betuah-floor-badge')).toHaveTextContent('Lantai 1');

    // Climbing stairs updates HUD floor badge to Lantai 2
    act(() => {
      useLabStore.getState().setBetuahFloor(2);
    });
    expect(screen.getByTestId('betuah-floor-badge')).toHaveTextContent('Lantai 2');

    // Top-right button or L1 exit popup returns cleanly to Dipatiukur District
    await user.click(screen.getByTestId('hud-back-to-lab-btn'));
    expect(useLabStore.getState().activeLocation).toBe('LAB');
    expect(screen.getByTestId('hud-location-title')).toHaveTextContent('DIPATIUKUR DISTRICT');
  });
});
