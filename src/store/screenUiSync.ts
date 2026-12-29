import type { WindowsEdition } from '../engine/types';
import type { WorkstationId } from './workstationRegistry';

export interface BootMenuUiSnapshot {
  selectedIndex: number;
  rev: number;
}

export interface SetupUiSnapshot {
  edition?: WindowsEdition;
  licenseAccepted?: boolean;
  productKey?: string;
  upgradeDialogOpen?: boolean;
  rev: number;
}

const bootMenuMap = new Map<WorkstationId, BootMenuUiSnapshot>();
const setupUiMap = new Map<WorkstationId, SetupUiSnapshot>();
let revCounter = 1;
const listeners = new Set<() => void>();
export function subscribeScreenUi(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function setBootMenuUiSnapshot(pcId: WorkstationId, selectedIndex: number): void {
  if (bootMenuMap.get(pcId)?.selectedIndex === selectedIndex) return;
  revCounter += 1;
  bootMenuMap.set(pcId, { selectedIndex, rev: revCounter });
  listeners.forEach(fn => fn());
}

export function getBootMenuUiSnapshot(pcId: WorkstationId): BootMenuUiSnapshot | undefined {
  return bootMenuMap.get(pcId);
}

export function clearBootMenuUiSnapshot(pcId: WorkstationId): void {
  bootMenuMap.delete(pcId);
}

export function setSetupUiSnapshot(
  pcId: WorkstationId,
  data: Omit<SetupUiSnapshot, 'rev'>
): void {
  const prev = setupUiMap.get(pcId);
  if (prev && prev.edition === data.edition && prev.licenseAccepted === data.licenseAccepted &&
      prev.upgradeDialogOpen === data.upgradeDialogOpen && prev.productKey === data.productKey) return;
  revCounter += 1;
  setupUiMap.set(pcId, { ...data, rev: revCounter });
  listeners.forEach(fn => fn());
}

export function getSetupUiSnapshot(pcId: WorkstationId): SetupUiSnapshot | undefined {
  return setupUiMap.get(pcId);
}

export function clearSetupUiSnapshot(pcId: WorkstationId): void {
  setupUiMap.delete(pcId);
}

export function clearAllScreenUiSnapshots(): void {
  bootMenuMap.clear();
  setupUiMap.clear();
}
