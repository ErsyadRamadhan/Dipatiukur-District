import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Wrench } from 'lucide-react';
import { WINDOWS_EDITIONS } from '../../engine/hardware';
import type { WindowsEdition } from '../../engine/types';
import { useLabStore, useSimulationStore, useWorkstationId } from '../../store';
import { getSetupUiSnapshot, setSetupUiSnapshot, subscribeScreenUi } from '../../store/screenUiSync';
import { WindowsLogo } from '../common/WindowsLogo';
import { SetupWindowFrame } from './SetupWindowFrame';

const LANGUAGES = [
  'English (United States)',
  'English (United Kingdom)',
  'Indonesian (Indonesia)',
  'Japanese (Japan)',
  'German (Germany)',
];

const TIME_CURRENCIES = [
  'English (United States)',
  'English (United Kingdom)',
  'Indonesian (Indonesia)',
  'Japanese (Japan)',
  'German (Germany)',
];

const KEYBOARDS = ['US', 'United Kingdom', 'US-International', 'Indonesian'];

function formatProductKey(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 25);
  const groups: string[] = [];
  for (let i = 0; i < cleaned.length; i += 5) {
    groups.push(cleaned.slice(i, i + 5));
  }
  return groups.join('-');
}

export function WindowsSetupScreens() {
  const pcId = useWorkstationId();
  const initialUi = useMemo(() => getSetupUiSnapshot(pcId), [pcId]);
  const spectator = useLabStore(s => s.isSpectating);
  const mirror = useSyncExternalStore(subscribeScreenUi, () => getSetupUiSnapshot(pcId));

  const simState = useSimulationStore((s) => s.state);
  const installer = useSimulationStore((s) => s.installer);
  const simulationSpeed = useSimulationStore((s) => s.simulationSpeed);

  const updateInstaller = useSimulationStore((s) => s.updateInstaller);
  const transitionTo = useSimulationStore((s) => s.transitionTo);
  const submitProductKey = useSimulationStore((s) => s.submitProductKey);
  const skipProductKey = useSimulationStore((s) => s.skipProductKey);
  const selectEditionAndContinue = useSimulationStore((s) => s.selectEditionAndContinue);
  const acceptLicenseAndContinue = useSimulationStore((s) => s.acceptLicenseAndContinue);
  const selectCustomInstall = useSimulationStore((s) => s.selectCustomInstall);
  const rebootToBiosPost = useSimulationStore((s) => s.rebootToBiosPost);

  const [keyInput, setKeyInput] = useState(() => initialUi?.productKey ?? installer.productKey);
  const [keyError, setKeyError] = useState('');
  const [edition, setSelectedEdition] = useState<WindowsEdition>(
    () => initialUi?.edition ?? installer.edition
  );
  const [accepted, setLicenseChecked] = useState(
    () => initialUi?.licenseAccepted ?? installer.licenseAccepted
  );
  const [upgradeOpen, setUpgradeDialogOpen] = useState(
    () => initialUi?.upgradeDialogOpen ?? false
  );
  const selectedEdition = spectator ? mirror?.edition ?? installer.edition : edition;
  const licenseChecked = spectator ? mirror?.licenseAccepted ?? installer.licenseAccepted : accepted;
  const upgradeDialogOpen = spectator ? mirror?.upgradeDialogOpen ?? false : upgradeOpen;

  useEffect(() => {
    if (spectator) return;
    setSetupUiSnapshot(pcId, {
      edition: selectedEdition,
      licenseAccepted: licenseChecked,
      productKey: keyInput,
      upgradeDialogOpen,
    });
  }, [keyInput, licenseChecked, pcId, selectedEdition, upgradeDialogOpen, spectator]);

  // Handle "Setup is starting..." automatic transition into ACTIVATION
  useEffect(() => {
    if (spectator || simState !== 'WINDOWS_SETUP' || installer.setupSubStep !== 'STARTING') return;
    const t = window.setTimeout(
      () => {
        transitionTo('ACTIVATION');
      },
      simulationSpeed === 2 ? 600 : 1300
    );
    return () => window.clearTimeout(t);
  }, [installer.setupSubStep, simState, simulationSpeed, transitionTo, spectator]);

  // Keyboard shortcuts for Windows Setup (edition ArrowUp/Down, Alt+<key> mnemonics, Escape dialog close)
  useEffect(() => {
    if (spectator) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (simState === 'EDITION_SELECTION' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        const currIdx = WINDOWS_EDITIONS.findIndex((ed) => ed.name === selectedEdition);
        const baseIdx = currIdx === -1 ? 0 : currIdx;
        const nextIdx =
          e.key === 'ArrowDown'
            ? (baseIdx + 1) % WINDOWS_EDITIONS.length
            : (baseIdx - 1 + WINDOWS_EDITIONS.length) % WINDOWS_EDITIONS.length;
        setSelectedEdition(WINDOWS_EDITIONS[nextIdx].name);
        return;
      }

      if (simState === 'INSTALLATION_TYPE' && upgradeDialogOpen && e.key === 'Escape') {
        e.preventDefault();
        setUpgradeDialogOpen(false);
        return;
      }

      if (!e.altKey) return;
      const k = e.key.toLowerCase();

      if (simState === 'WINDOWS_SETUP' && installer.setupSubStep === 'LANGUAGE' && k === 'n') {
        e.preventDefault();
        updateInstaller({ setupSubStep: 'INSTALL_NOW' });
      } else if (simState === 'WINDOWS_SETUP' && installer.setupSubStep === 'INSTALL_NOW') {
        if (k === 'i') {
          e.preventDefault();
          updateInstaller({ setupSubStep: 'STARTING' });
        } else if (k === 'r') {
          e.preventDefault();
          updateInstaller({ setupSubStep: 'REPAIR' });
        }
      } else if (simState === 'ACTIVATION') {
        if (k === 'i') {
          e.preventDefault();
          skipProductKey();
        } else if (k === 'n' && keyInput.trim().length > 0) {
          e.preventDefault();
          const res = submitProductKey(keyInput);
          if (!res.ok) setKeyError(res.error ?? 'Invalid product key.');
          else setKeyError('');
        }
      } else if (simState === 'EDITION_SELECTION' && k === 'n') {
        e.preventDefault();
        selectEditionAndContinue(selectedEdition);
      } else if (simState === 'LICENSE') {
        if (k === 'a') {
          e.preventDefault();
          setLicenseChecked((prev) => !prev);
        } else if (k === 'n' && licenseChecked) {
          e.preventDefault();
          acceptLicenseAndContinue();
        }
      } else if (simState === 'INSTALLATION_TYPE') {
        if (k === 'u' && !upgradeDialogOpen) {
          e.preventDefault();
          setUpgradeDialogOpen(true);
        } else if (k === 'c') {
          e.preventDefault();
          if (upgradeDialogOpen) {
            setUpgradeDialogOpen(false);
          } else {
            selectCustomInstall();
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    spectator,
    acceptLicenseAndContinue,
    installer.setupSubStep,
    keyInput,
    licenseChecked,
    selectCustomInstall,
    selectEditionAndContinue,
    selectedEdition,
    simState,
    skipProductKey,
    submitProductKey,
    updateInstaller,
    upgradeDialogOpen,
  ]);

  // 1. WINDOWS_SETUP (Language -> Install Now -> Starting / Repair)
  if (simState === 'WINDOWS_SETUP') {
    if (installer.setupSubStep === 'STARTING') {
      return (
        <SetupWindowFrame testId="setup-starting-screen" disableClose>
          <div className="flex-1 flex flex-col items-center justify-center gap-4">
            <div className="text-[18px] text-[#003399] font-normal">Setup is starting</div>
            <div className="w-64 h-2 bg-[#e6e6e6] border border-[#bcbcbc] overflow-hidden">
              <div className="h-full w-2/3 win-progress-bar" />
            </div>
          </div>
        </SetupWindowFrame>
      );
    }

    if (installer.setupSubStep === 'REPAIR') {
      return (
        <div
          className="w-full h-full win-ui bg-[#0078d7] text-white p-8 flex flex-col justify-between"
          data-testid="setup-repair-screen"
        >
          <div className="max-w-xl space-y-6">
            <h1 className="text-2xl font-light">Choose an option</h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => updateInstaller({ setupSubStep: 'INSTALL_NOW' })}
                className="p-4 border border-white/40 hover:bg-white/15 text-left space-y-1 cursor-pointer"
              >
                <div className="font-semibold text-sm">Return to Windows Setup</div>
                <div className="text-xs text-white/80">
                  Go back to the Windows 10 installation screen.
                </div>
              </button>
              <button
                type="button"
                onClick={() => transitionTo('BIOS_SETUP')}
                className="p-4 border border-white/40 hover:bg-white/15 text-left space-y-1 cursor-pointer"
              >
                <div className="font-semibold text-sm">UEFI / BIOS Firmware Settings</div>
                <div className="text-xs text-white/80">
                  Restart directly into Award BIOS Setup Utility.
                </div>
              </button>
              <button
                type="button"
                onClick={rebootToBiosPost}
                className="p-4 border border-white/40 hover:bg-white/15 text-left space-y-1 cursor-pointer"
              >
                <div className="font-semibold text-sm">Restart PC</div>
                <div className="text-xs text-white/80">
                  Perform a full hardware POST restart.
                </div>
              </button>
            </div>
          </div>
          <div className="text-xs text-white/75">Windows Recovery Environment (WinRE)</div>
        </div>
      );
    }

    if (installer.setupSubStep === 'INSTALL_NOW') {
      return (
        <SetupWindowFrame
          testId="setup-install-now-screen"
          onBack={() => updateInstaller({ setupSubStep: 'LANGUAGE' })}
          footer={
            <>
              <button
                type="button"
                onClick={() => updateInstaller({ setupSubStep: 'REPAIR' })}
                className="text-[12px] text-[#0066cc] hover:underline flex items-center gap-1.5 cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>
                  <span className="underline">R</span>epair your computer
                </span>
              </button>
              <span className="text-[11px] text-[#666666]">Windows 10 Setup (64-bit)</span>
            </>
          }
        >
          <div className="flex-1 flex flex-col items-center justify-center gap-7">
            <div className="flex items-center gap-3">
              <WindowsLogo size={42} color="#0078d7" />
              <span className="text-3xl font-light text-[#0078d7] tracking-tight">
                Windows 10
              </span>
            </div>

            <button
              type="button"
              onClick={() => updateInstaller({ setupSubStep: 'STARTING' })}
              data-testid="install-now-btn"
              data-kbd-autofocus="true"
              className="win-setup-aero-btn px-8 py-2 text-[14px] font-normal"
            >
              <span className="underline">I</span>nstall now
            </button>
          </div>
        </SetupWindowFrame>
      );
    }

    // LANGUAGE Sub-step
    return (
      <SetupWindowFrame
        testId="setup-language-screen"
        footer={
          <>
            <span className="text-[11px] text-[#555555]">
              Tab/Shift+Tab to select · Space/Arrows on dropdown · Enter / Alt+N Next
            </span>
            <button
              type="button"
              onClick={() => updateInstaller({ setupSubStep: 'INSTALL_NOW' })}
              data-testid="setup-language-next"
              data-kbd-autofocus="true"
              className="win-setup-aero-btn"
            >
              <span className="underline">N</span>ext
            </button>
          </>
        }
      >
        <div className="flex items-center gap-3 pb-6 border-b border-[#efefef]">
          <WindowsLogo size={36} color="#0078d7" />
          <div>
            <div className="text-2xl font-light text-[#0078d7] leading-tight">Windows 10</div>
            <div className="text-[11px] text-[#666666]">Windows 10 Installation Media (x64)</div>
          </div>
        </div>

        <div className="mt-6 space-y-4 max-w-lg mx-auto w-full text-[13px]">
          <label className="grid grid-cols-[185px_1fr] items-center gap-3">
            <span className="text-right text-[#222222]">Language to install:</span>
            <select
              value={installer.language}
              onChange={(e) => updateInstaller({ language: e.target.value })}
              className="border border-[#7a7a7a] bg-white px-2 py-1 text-[13px] focus:outline-none focus:border-[#0078d7]"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </label>

          <label className="grid grid-cols-[185px_1fr] items-center gap-3">
            <span className="text-right text-[#222222]">Time and currency format:</span>
            <select
              value={installer.timeCurrency}
              onChange={(e) => updateInstaller({ timeCurrency: e.target.value })}
              className="border border-[#7a7a7a] bg-white px-2 py-1 text-[13px] focus:outline-none focus:border-[#0078d7]"
            >
              {TIME_CURRENCIES.map((tc) => (
                <option key={tc} value={tc}>
                  {tc}
                </option>
              ))}
            </select>
          </label>

          <label className="grid grid-cols-[185px_1fr] items-center gap-3">
            <span className="text-right text-[#222222]">Keyboard or input method:</span>
            <select
              value={installer.keyboardMethod}
              onChange={(e) => updateInstaller({ keyboardMethod: e.target.value })}
              className="border border-[#7a7a7a] bg-white px-2 py-1 text-[13px] focus:outline-none focus:border-[#0078d7]"
            >
              {KEYBOARDS.map((kb) => (
                <option key={kb} value={kb}>
                  {kb}
                </option>
              ))}
            </select>
          </label>
        </div>
      </SetupWindowFrame>
    );
  }

  // 2. ACTIVATION
  if (simState === 'ACTIVATION') {
    const handleKeyNext = () => {
      const res = submitProductKey(keyInput);
      if (!res.ok) {
        setKeyError(res.error ?? 'Invalid product key.');
      } else {
        setKeyError('');
      }
    };

    return (
      <SetupWindowFrame
        testId="setup-activation-screen"
        onBack={() => {
          updateInstaller({ setupSubStep: 'INSTALL_NOW' });
          transitionTo('WINDOWS_SETUP');
        }}
        footer={
          <>
            <div className="text-[11px] text-[#666666]">Privacy statement</div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={skipProductKey}
                data-testid="skip-product-key-btn"
                className="text-[12px] text-[#0066cc] hover:underline cursor-pointer"
              >
                <span className="underline">I</span> don&apos;t have a product key
              </button>
              <button
                type="button"
                onClick={handleKeyNext}
                disabled={keyInput.trim().length === 0}
                data-testid="activation-next-btn"
                className="win-setup-aero-btn"
              >
                <span className="underline">N</span>ext
              </button>
            </div>
          </>
        }
      >
        <div className="space-y-4">
          <h1 className="text-[20px] font-normal text-[#003399]">Activate Windows</h1>
          <p className="text-[12.5px] text-[#222222] leading-relaxed">
            If this is the first time you&apos;re installing Windows on this PC, you need to enter
            a valid Windows product key. Your product key should be in the confirmation email you
            received after buying a digital copy of Windows, or on a label inside the box that
            Windows came in.
          </p>
          <p className="text-[12.5px] text-[#222222]">
            The product key looks like this: XXXXX-XXXXX-XXXXX-XXXXX-XXXXX
          </p>

          <div className="pt-2 space-y-1.5 max-w-md">
            <label htmlFor="product-key-input" className="block text-[12px] text-[#333333]">
              Product key
            </label>
            <input
              id="product-key-input"
              type="text"
              placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
              value={keyInput}
              data-kbd-autofocus="true"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && keyInput.trim().length > 0) {
                  e.preventDefault();
                  handleKeyNext();
                }
              }}
              onChange={(e) => {
                setKeyInput(formatProductKey(e.target.value));
                setKeyError('');
              }}
              className="w-full border border-[#7a7a7a] px-2.5 py-1.5 text-[13px] font-mono tracking-wider focus:outline-none focus:border-[#0078d7]"
            />
            {keyError && <p className="text-[12px] text-[#c50f1f]">{keyError}</p>}
          </div>

          <p className="text-[12px] text-[#555555] pt-2">
            If you&apos;re reinstalling Windows, select &quot;I don&apos;t have a product key&quot;.
            Your copy of Windows will be activated later once you select your edition.
          </p>
        </div>
      </SetupWindowFrame>
    );
  }

  // 3. EDITION_SELECTION
  if (simState === 'EDITION_SELECTION') {
    return (
      <SetupWindowFrame
        testId="setup-edition-screen"
        onBack={() => transitionTo('ACTIVATION')}
        footer={
          <>
            <span className="text-[11px] text-[#555555]">
              Selected: <strong>{selectedEdition}</strong> (x64)
            </span>
            <button
              type="button"
              onClick={() => selectEditionAndContinue(selectedEdition)}
              data-testid="edition-next-btn"
              data-kbd-autofocus="true"
              className="win-setup-aero-btn"
            >
              <span className="underline">N</span>ext
            </button>
          </>
        }
      >
        <div className="flex flex-col h-full space-y-3">
          <h1 className="text-[20px] font-normal text-[#003399]">
            Select the operating system you want to install
          </h1>

          <div className="flex-1 border border-[#828790] bg-white overflow-y-auto win-scroll">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-[#f0f0f0] border-b border-[#d0d0d0] text-[#333333] sticky top-0">
                <tr>
                  <th className="py-1.5 px-3 font-normal border-r border-[#d9d9d9]">
                    Operating system
                  </th>
                  <th className="py-1.5 px-3 font-normal border-r border-[#d9d9d9] w-28">
                    Architecture
                  </th>
                  <th className="py-1.5 px-3 font-normal w-32">Date modified</th>
                </tr>
              </thead>
              <tbody>
                {WINDOWS_EDITIONS.map((ed) => {
                  const active = selectedEdition === ed.name;
                  return (
                    <tr
                      key={ed.name}
                      onClick={() => setSelectedEdition(ed.name)}
                      data-testid={`edition-row-${ed.name.toLowerCase().replace(/\s+/g, '-')}`}
                      className={`cursor-pointer ${
                        active
                          ? 'bg-[#0078d7] text-white'
                          : 'hover:bg-[#e5f3ff] text-[#111111]'
                      }`}
                    >
                      <td className="py-1.5 px-3">{ed.name}</td>
                      <td className="py-1.5 px-3">{ed.architecture}</td>
                      <td className="py-1.5 px-3">{ed.dateModified}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="text-[12px] text-[#333333]">
            Description: {selectedEdition} (64-bit). Installed edition will appear in Windows
            System Information and Settings.
          </div>
        </div>
      </SetupWindowFrame>
    );
  }

  // 4. LICENSE
  if (simState === 'LICENSE') {
    return (
      <SetupWindowFrame
        testId="setup-license-screen"
        onBack={() => transitionTo('EDITION_SELECTION')}
        footer={
          <>
            <label className="inline-flex items-center gap-2 text-[12.5px] text-[#111111] cursor-pointer">
              <input
                type="checkbox"
                checked={licenseChecked}
                onChange={(e) => setLicenseChecked(e.target.checked)}
                data-testid="license-accept-checkbox"
                data-kbd-autofocus="true"
                className="accent-[#0078d7]"
              />
              <span>
                I <span className="underline">a</span>ccept the license terms
              </span>
            </label>
            <button
              type="button"
              disabled={!licenseChecked}
              onClick={acceptLicenseAndContinue}
              data-testid="license-next-btn"
              className="win-setup-aero-btn"
            >
              <span className="underline">N</span>ext
            </button>
          </>
        }
      >
        <div className="flex flex-col h-full space-y-3">
          <h1 className="text-[20px] font-normal text-[#003399]">
            Applicable notices and license terms
          </h1>

          <div className="flex-1 border border-[#828790] bg-white p-3 overflow-y-auto win-scroll text-[12px] text-[#222222] leading-relaxed space-y-3 select-text">
            <p className="font-semibold">MICROSOFT SOFTWARE LICENSE TERMS</p>
            <p className="font-semibold">WINDOWS OPERATING SYSTEM ({installer.edition})</p>
            <p>
              IF YOU LIVE IN (OR IF YOUR PRINCIPAL PLACE OF BUSINESS IS IN) THE UNITED STATES,
              PLEASE READ THE BINDING ARBITRATION CLAUSE AND CLASS ACTION WAIVER IN SECTION 11.
            </p>
            <p>
              Thank you for choosing Microsoft! Depending on how you obtained the Windows software,
              this is a license agreement between (i) you and the device manufacturer or software
              installer that distributes the software with your device; or (ii) you and Microsoft
              Corporation.
            </p>
            <p>
              1. Overview. This agreement applies to the Windows software that is preinstalled on
              your device, or acquired from a retailer and installed by you, the media on which you
              received the software (if any), any fonts, icons, images or sound files included with
              the software, and also any Microsoft updates, upgrades, supplements or services for
              the software.
            </p>
            <p>
              2. Installation and Use Rights. You are authorized to use this simulated installation
              environment for educational and PC deployment practice. No physical host disks or real
              boot sectors are modified.
            </p>
            <p>
              3. Privacy &amp; Diagnostics. You may configure Location, Find My Device, Diagnostic
              Data, Tailored Experiences, Advertising ID, and Speech Recognition during Out-Of-Box
              Experience (OOBE).
            </p>
          </div>
        </div>
      </SetupWindowFrame>
    );
  }

  // 5. INSTALLATION_TYPE
  return (
    <SetupWindowFrame
      testId="setup-install-type-screen"
      onBack={() => transitionTo('LICENSE')}
      footer={
        <>
          <span className="text-[11px] text-[#666666]">
            Choose Custom for clean installation and full disk partition management.
          </span>
          <span className="text-[11px] text-[#666666]">{installer.edition}</span>
        </>
      }
    >
      <div className="space-y-4 relative">
        <h1 className="text-[20px] font-normal text-[#003399]">
          Which type of installation do you want?
        </h1>

        <div className="space-y-3 pt-1">
          <button
            type="button"
            onClick={() => setUpgradeDialogOpen(true)}
            data-testid="install-type-upgrade"
            className="w-full text-left border border-[#b8b8b8] hover:border-[#0078d7] hover:bg-[#e5f3ff] p-4 space-y-1 cursor-pointer transition-colors"
          >
            <div className="text-[14px] font-semibold text-[#003399]">
              <span className="underline">U</span>pgrade: Install Windows and keep files, settings,
              and applications
            </div>
            <p className="text-[12px] text-[#333333] leading-relaxed">
              The files, settings, and applications are moved to Windows with this option. This
              option is only available when a supported version of Windows is already running on
              the computer.
            </p>
          </button>

          <button
            type="button"
            onClick={selectCustomInstall}
            data-testid="install-type-custom"
            data-kbd-autofocus="true"
            className="w-full text-left border-2 border-[#0078d7] bg-[#f4f9ff] hover:bg-[#e5f3ff] p-4 space-y-1 cursor-pointer transition-colors"
          >
            <div className="text-[14px] font-semibold text-[#003399]">
              <span className="underline">C</span>ustom: Install Windows only (advanced)
            </div>
            <p className="text-[12px] text-[#333333] leading-relaxed">
              The files, settings, and applications aren&apos;t moved to Windows with this option.
              If you want to make changes to partitions and drives, start the computer using the
              installation disc or USB. We recommend backing up your files before you continue.
            </p>
          </button>
        </div>

        {/* Authentic Compatibility Report Dialog for Upgrade booted from USB */}
        {upgradeDialogOpen && (
          <div
            className="fixed inset-0 bg-black/45 flex items-center justify-center p-4 z-40"
            data-kbd-modal="true"
          >
            <div className="bg-white text-[#1a1a1a] border border-[#0078d7] shadow-2xl w-full max-w-md">
              <div className="px-4 py-2 border-b border-[#e5e5e5] text-xs font-medium">
                Compatibility report
              </div>
              <div className="p-4 space-y-3 text-[12.5px] leading-relaxed">
                <p className="text-[#003399] font-semibold">
                  The upgrade option isn&apos;t available if you start your computer using Windows
                  installation media.
                </p>
                <p>
                  If a copy of Windows is already installed on this computer and you want to
                  upgrade, remove the installation media and restart your computer. After Windows
                  has started normally, insert the installation media and run Windows Setup.
                </p>
                <p className="text-[#555555]">
                  To perform a clean installation and configure disk partitions, close this message
                  and choose <strong>Custom: Install Windows only (advanced)</strong>.
                </p>
              </div>
              <div className="px-4 py-2.5 bg-[#f0f0f0] border-t border-[#dfdfdf] flex justify-end">
                <button
                  type="button"
                  onClick={() => setUpgradeDialogOpen(false)}
                  data-kbd-autofocus="true"
                  className="win-classic-btn win-classic-btn-primary"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </SetupWindowFrame>
  );
}
