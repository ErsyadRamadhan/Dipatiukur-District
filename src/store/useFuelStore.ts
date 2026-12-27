import { create } from 'zustand';
import type { FuelPump } from '../lab3d/fuelStations';
import type { ServicePhase } from '../lab3d/vehicleFuel';

interface ServiceView {
  phase: 'select' | ServicePhase;
  requestedMl: number;
  deliveredMl: number;
}

interface FuelState {
  ml: number;
  capacityMl: number;
  pump: FuelPump | null;
  stopped: boolean;
  service: ServiceView | null;
  open: () => boolean;
  cancel: () => void;
  confirm: (amountMl: number) => void;
}

// Transient HUD data stays out of the persisted settings store.
export const emptyFuelView = { ml: 0, capacityMl: 0, pump: null, stopped: false, service: null };

export const useFuelStore = create<FuelState>((set, get) => ({
  ...emptyFuelView,
  open: () => {
    const { pump, stopped, ml, capacityMl, service } = get();
    if (!pump || !stopped || ml >= capacityMl || service) return false;
    set({ service: { phase: 'select', requestedMl: 0, deliveredMl: 0 } });
    return true;
  },
  cancel: () => {
    if (get().service?.phase === 'select') set({ service: null });
  },
  confirm: (requestedMl) => {
    const { pump, stopped, ml, capacityMl, service } = get();
    if (!pump || !stopped || service?.phase !== 'select' || !Number.isInteger(requestedMl) ||
        requestedMl <= 0 || requestedMl > capacityMl - ml) return;
    set({ service: { phase: 'prepare', requestedMl, deliveredMl: 0 } });
  },
}));
