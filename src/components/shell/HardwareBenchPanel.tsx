import { focusDialog } from '../ui/District';
import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Cpu,
  Disc,
  HardDrive,
  MemoryStick,
  Power,
  RotateCcw,
  Settings2,
  ShieldAlert,
  Usb,
  X,
} from 'lucide-react';
import { formatSizeMB } from '../../engine/diskEngine';
import {
  CPU_CATALOG,
  RAM_CAPACITY_OPTIONS,
  getBootCategoryLabel,
  getCpuSpec,
} from '../../engine/hardware';
import { useLabStore, useSimulationStore, useWorkstationId } from '../../store';
import {
  Button,
  SegmentedControl,
  SelectField,
  StatusBadge,
  ToggleSwitch,
} from '../ui';

interface HardwareBenchPanelProps {
  open: boolean;
  onClose: () => void;
}

const BOOT_MODE_OPTIONS = [
  { value: 'UEFI' as const, label: 'UEFI (GPT)' },
  { value: 'LEGACY' as const, label: 'Legacy BIOS (MBR)' },
];

const SPEED_OPTIONS = [
  { value: 1 as const, label: '1x Realistic' },
  { value: 2 as const, label: '2x Fast' },
];

const CABLE_ITEMS = [
  ['ssdSataDataConnected', 'SSD SATA Data Cable'],
  ['ssdSataPowerConnected', 'SSD SATA Power Cable'],
  ['monitorConnected', 'Monitor Display Cable'],
  ['keyboardConnected', 'USB Keyboard'],
  ['mouseConnected', 'USB Mouse'],
] as const;

export function HardwareBenchPanel({ open, onClose }: HardwareBenchPanelProps) {
  const pcId = useWorkstationId();
  const hardware = useSimulationStore((s) => s.hardware);
  const bios = useSimulationStore((s) => s.bios);
  const disks = useSimulationStore((s) => s.disks);
  const simState = useSimulationStore((s) => s.state);
  const simulationSpeed = useSimulationStore((s) => s.simulationSpeed);

  const setCpu = useSimulationStore((s) => s.setCpu);
  const setRamGb = useSimulationStore((s) => s.setRamGb);
  const toggleDiskAttached = useSimulationStore((s) => s.toggleDiskAttached);
  const toggleDiskWriteProtected = useSimulationStore((s) => s.toggleDiskWriteProtected);
  const toggleOpticalAttached = useSimulationStore((s) => s.toggleOpticalAttached);
  const toggleConnection = useSimulationStore((s) => s.toggleConnection);
  const applyDiskScenario = useSimulationStore((s) => s.applyDiskScenario);
  const updateBiosConfig = useSimulationStore((s) => s.updateBiosConfig);
  const setBootOrder = useSimulationStore((s) => s.setBootOrder);
  const setSimulationSpeed = useSimulationStore((s) => s.setSimulationSpeed);
  const resetPcFactory = useSimulationStore((s) => s.resetPcFactory);

  const [confirmReset, setConfirmReset] = useState(false);

  if (!open) return null;

  const currentCpu = getCpuSpec(hardware.cpuId);

  const moveBootItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= bios.bootOrder.length) return;
    const next = [...bios.bootOrder];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    setBootOrder(next);
  };

  return (
    <div
      ref={focusDialog}
      className="du-overlay app-ui du-front du-drawer"
      role="dialog"
      aria-modal="true"
      aria-label="PC Hardware Configuration"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="du-sheet max-w-[540px]">

        <div className="du-sheet-title">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-8 rounded-[2px] bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Settings2 className="w-4 h-4 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="app-display text-[15px] font-bold text-white truncate">
                {pcId} · Konfigurasi Hardware &amp; Kabel
              </h2>
              <p className="text-[12px] text-mist app-mono truncate">
                {hardware.motherboard} · {hardware.biosVendor} {hardware.biosVersion}
              </p>
            </div>
          </div>
          <Button
            variant="icon"
            size="sm"
            onClick={onClose}
            aria-label="Tutup konfigurasi hardware"
            className="text-white hover:bg-white/15 hover:text-white border-transparent hover:border-white/30"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </Button>
        </div>

        {/* Scrollable Content */}
        <div
          className="flex-1 overflow-y-auto app-scroll p-4 sm:p-5 space-y-6 text-[13px]"
          style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
        >
          {/* Processor & Memory */}
          <section className="space-y-3">
            <h3 className="text-[13px] font-semibold text-wayfinding flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />
              <span>Processor &amp; Memory</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block space-y-1.5">
                <span className="text-[13px] text-copy font-medium">CPU Model</span>
                <SelectField
                  value={hardware.cpuId}
                  onChange={(e) => setCpu(e.target.value)}
                >
                  {CPU_CATALOG.map((cpu) => (
                    <option key={cpu.id} value={cpu.id}>
                      {cpu.name} ({cpu.cores}C/{cpu.threads}T)
                    </option>
                  ))}
                </SelectField>
                <p className="text-[12px] text-note app-mono">
                  {currentCpu.clockGhz.toFixed(2)} GHz · {currentCpu.cores}C/
                  {bios.hyperThreading ? currentCpu.threads : currentCpu.cores}T ·{' '}
                  {currentCpu.cacheMb} MB L3
                </p>
              </label>

              <label className="block space-y-1.5">
                <span className="text-[13px] text-copy font-medium flex items-center gap-1.5">
                  <MemoryStick className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />
                  <span>Installed RAM (DDR3)</span>
                </span>
                <SelectField
                  value={hardware.ramGb}
                  onChange={(e) => setRamGb(Number(e.target.value))}
                >
                  {RAM_CAPACITY_OPTIONS.map((gb) => (
                    <option key={gb} value={gb}>
                      {gb} GB DDR3-1600
                    </option>
                  ))}
                </SelectField>
                <p className="text-[12px] text-note app-mono">
                  POST Memory: {hardware.ramGb * 1024} MB
                </p>
              </label>
            </div>
          </section>

          <div className="border-t border-rule" />

          {/* Single Internal SSD + Removable USB + Optical */}
          <section className="space-y-3">
            <h3 className="text-[13px] font-semibold text-wayfinding flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-wayfinding" aria-hidden="true" />
              <span>Storage Drive &amp; Media</span>
            </h3>

            <div className="rounded-[2px] border border-rule bg-newsprint divide-y divide-rule">
              {disks.map((disk) => (
                <div key={disk.key} className="p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-0.5 size-7 rounded-[2px] bg-white border border-rule text-wayfinding flex items-center justify-center shrink-0">
                        {disk.isRemovable ? (
                          <Usb className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="font-semibold text-[12.5px] text-print flex items-center gap-1.5 flex-wrap">
                          <span>{disk.model}</span>
                          <StatusBadge tone="info">
                            {disk.isRemovable ? 'Removable USB' : 'SATA III'}
                          </StatusBadge>
                          <StatusBadge tone="neutral">{disk.partitionStyle}</StatusBadge>
                        </div>
                        <p className="text-[12px] text-note app-mono">
                          Usable: {formatSizeMB(disk.capacityMB)} · Partitions:{' '}
                          {disk.partitions.length}
                          {disk.hasWindowsBootManager ? ' · Windows Installed' : ''}
                        </p>
                      </div>
                    </div>

                    <Button
                      variant={disk.attached ? 'success' : 'destructive'}
                      size="sm"
                      onClick={() => {
                        const willAttach = !disk.attached;
                        toggleDiskAttached(disk.key);
                        if (
                          disk.isRemovable &&
                          willAttach &&
                          useLabStore.getState().heldUsbPcId !== null
                        ) {
                          useLabStore.getState().clearHeldUsb();
                        }
                      }}
                      data-testid={`hw-toggle-${disk.key}`}
                    >
                      <span
                        className={`size-1.5 rounded-full ${
                          disk.attached ? 'bg-[#0E9F6E]' : 'bg-[#DC2626]'
                        }`}
                      />
                      {disk.attached ? 'Connected' : 'Disconnected'}
                    </Button>
                  </div>

                  {!disk.isRemovable && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-rule">
                      <div className="inline-flex items-center gap-2 text-[13px] text-copy">
                        <ToggleSwitch
                          checked={disk.writeProtected}
                          onChange={() => toggleDiskWriteProtected(disk.key)}
                          ariaLabel="Write Protected"
                          tone="danger"
                          size="sm"
                        />
                        <ShieldAlert className="w-3.5 h-3.5 text-note" aria-hidden="true" />
                        <span>Write Protected</span>
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[200px]">
                        <span className="text-[12px] text-note shrink-0">Disk Layout</span>
                        <SelectField
                          size="sm"
                          aria-label="MidasForce SSD layout preset"
                          defaultValue=""
                          onChange={(e) => {
                            const val = e.target.value as
                              | 'CLEAN_UNALLOCATED'
                              | 'MBR_PREPARTITIONED'
                              | 'GPT_RAW_UNFORMATTED'
                              | 'GPT_TOO_SMALL'
                              | '';
                            if (val) {
                              applyDiskScenario(disk.id, val);
                              e.target.value = '';
                            }
                          }}
                        >
                          <option value="" disabled>
                            Reset / Preset...
                          </option>
                          <option value="CLEAN_UNALLOCATED">Clean Unallocated (238.4 GB)</option>
                          <option value="MBR_PREPARTITIONED">MBR Pre-Partitioned</option>
                          <option value="GPT_RAW_UNFORMATTED">GPT RAW (Unformatted)</option>
                          <option value="GPT_TOO_SMALL">GPT Too Small (10 GB)</option>
                        </SelectField>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {/* Optical Drive */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="size-7 rounded-[2px] bg-white border border-rule text-wayfinding flex items-center justify-center shrink-0">
                    <Disc className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-[12.5px] text-print truncate">
                      {hardware.opticalDrive}
                    </div>
                    <div className="text-[12px] text-note app-mono">SATA Port 2</div>
                  </div>
                </div>
                <Button
                  variant={hardware.opticalAttached ? 'success' : 'destructive'}
                  size="sm"
                  onClick={toggleOpticalAttached}
                >
                  <span
                    className={`size-1.5 rounded-full ${
                      hardware.opticalAttached ? 'bg-[#0E9F6E]' : 'bg-[#DC2626]'
                    }`}
                  />
                  {hardware.opticalAttached ? 'Connected' : 'Disconnected'}
                </Button>
              </div>
            </div>
          </section>

          <div className="border-t border-rule" />

          {/* Physical Cable & Peripheral Switches */}
          <section className="space-y-3">
            <h3 className="text-[13px] font-semibold text-wayfinding">
              Physical Cables &amp; Peripherals
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CABLE_ITEMS.map(([key, label]) => {
                const ok = hardware.connections[key];
                return (
                  <div
                    key={key}
                    className={`rounded-[2px] px-3 py-2 border flex items-center justify-between gap-2 transition-colors duration-120 ${
                      ok
                        ? 'bg-newsprint border-rule'
                        : 'bg-[#FEF2F2] border-[#FCA5A5]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`size-1.5 rounded-full shrink-0 ${
                          ok ? 'bg-[#0E9F6E]' : 'bg-[#DC2626]'
                        }`}
                      />
                      <span
                        className={`text-[13px] truncate ${
                          ok ? 'text-print font-medium' : 'text-[#B91C1C] font-semibold'
                        }`}
                      >
                        {label}
                      </span>
                    </div>
                    <ToggleSwitch
                      checked={ok}
                      onChange={() => toggleConnection(key)}
                      ariaLabel={label}
                      size="sm"
                    />
                  </div>
                );
              })}
            </div>
          </section>

          <div className="border-t border-rule" />

          {/* Firmware Mode & Boot Order */}
          <section className="space-y-3">
            <h3 className="text-[13px] font-semibold text-wayfinding">
              Firmware Boot Mode &amp; Priority
            </h3>
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12.5px] text-copy font-medium">Firmware Mode</span>
                <SegmentedControl
                  value={bios.bootMode}
                  options={BOOT_MODE_OPTIONS}
                  onChange={(mode) => updateBiosConfig({ bootMode: mode })}
                  ariaLabel="Firmware Mode"
                />
              </div>

              <div className="rounded-[2px] border border-rule bg-newsprint divide-y divide-rule">
                {bios.bootOrder.map((cat, idx) => (
                  <div
                    key={cat}
                    className="flex items-center justify-between gap-2 px-3 py-2"
                  >
                    <span className="text-[13px] text-print truncate">
                      <span className="app-mono font-bold text-wayfinding mr-2.5">#{idx + 1}</span>
                      {getBootCategoryLabel(cat, disks, hardware, bios)}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="icon"
                        size="xs"
                        disabled={idx === 0}
                        onClick={() => moveBootItem(idx, -1)}
                        aria-label={`Move ${cat} up`}
                      >
                        <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="icon"
                        size="xs"
                        disabled={idx === bios.bootOrder.length - 1}
                        onClick={() => moveBootItem(idx, 1)}
                        aria-label={`Move ${cat} down`}
                      >
                        <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <div className="border-t border-rule" />

          {/* System Components */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold text-wayfinding">
                System Components
              </h3>
              <StatusBadge tone="info">{simState}</StatusBadge>
            </div>
            <div className="divide-y divide-rule text-[13px]">
              <div className="py-2 flex items-center justify-between gap-4">
                <span className="text-note">Motherboard</span>
                <span className="text-print font-medium text-right">{hardware.motherboard}</span>
              </div>
              <div className="py-2 flex items-center justify-between gap-4">
                <span className="text-note">BIOS Firmware</span>
                <span className="text-print app-mono text-right">
                  {hardware.biosVendor} {hardware.biosVersion}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between gap-4">
                <span className="text-note">Graphics Card</span>
                <span className="text-print text-right">{hardware.gpu}</span>
              </div>
              <div className="py-2 flex items-center justify-between gap-4">
                <span className="text-note">Network Controller</span>
                <span className="text-print text-right">
                  {hardware.networkAdapter} ({bios.onboardLan ? 'Enabled' : 'Disabled'})
                </span>
              </div>
            </div>
          </section>

          <div className="border-t border-rule" />

          {/* Simulation Speed & Reset PC */}
          <section className="space-y-3.5">
            <h3 className="text-[13px] font-semibold text-wayfinding">
              Simulation Controls
            </h3>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] text-copy font-medium">Timing Speed</span>
              <SegmentedControl
                value={simulationSpeed}
                options={SPEED_OPTIONS}
                onChange={(speed) => setSimulationSpeed(speed)}
                ariaLabel="Timing Speed"
              />
            </div>

            <div className="pt-1">
              {!confirmReset ? (
                <Button
                  variant="destructive"
                  size="md"
                  onClick={() => setConfirmReset(true)}
                  className="w-full"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset PC (Hapus Disk &amp; Reset CMOS)
                </Button>
              ) : (
                <div className="rounded-[2px] space-y-2.5 bg-[#FEF2F2] border border-[#FCA5A5] p-3.5">
                  <p className="text-[13px] text-[#B91C1C] leading-relaxed font-medium">
                    Semua partisi pada MidasForce SSD 256 GB, sistem Windows, akun pengguna, dan
                    pengaturan CMOS pada {pcId} akan dihapus. Lanjutkan?
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="destructiveSolid"
                      size="sm"
                      onClick={() => {
                        resetPcFactory();
                        setConfirmReset(false);
                        onClose();
                      }}
                      className="flex-1"
                    >
                      <Power className="w-3.5 h-3.5" aria-hidden="true" /> Konfirmasi Reset
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setConfirmReset(false)}
                    >
                      Batal
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
