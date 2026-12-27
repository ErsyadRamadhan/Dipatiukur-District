import { emptyFuelView, useFuelStore } from '../store/useFuelStore';
import { nearestFuelPump, type FuelPump } from './fuelStations';
import { FuelOrder, FuelTank, type FuelVariant } from './vehicleFuel';

export interface FuelVehicle {
  id: string;
  variant: FuelVariant;
  bodyHex: number;
  groundY: number;
  physics: { speed: number; yaw: number };
  visual: {
    root: { position: { x: number; z: number } };
    setSeatOpen?: (progress: number) => void;
  };
  targetLength?: number;
}

export class FuelService {
  private readonly tanks = new Map<string, FuelTank>();
  private vehicle: FuelVehicle | null = null;
  private meterTimer = 0;
  order: FuelOrder | null = null;
  pump: FuelPump | null = null;

  tank(id: string, variant: FuelVariant): FuelTank {
    let tank = this.tanks.get(id);
    if (!tank || tank.variant !== variant) {
      tank = new FuelTank(variant);
      this.tanks.set(id, tank);
    }
    return tank;
  }

  sync(id: string, variant: FuelVariant, ml?: number) {
    if (this.vehicle?.id !== id && ml !== undefined) this.tanks.set(id, new FuelTank(variant, ml));
  }

  mount(vehicle: FuelVehicle) {
    this.vehicle = vehicle;
    const tank = this.tank(vehicle.id, vehicle.variant);
    useFuelStore.setState({ ...emptyFuelView, ml: tank.ml, capacityMl: tank.spec.capacityMl });
    return tank;
  }

  reset() {
    this.cancelService();
    this.vehicle = null;
    useFuelStore.setState(emptyFuelView);
  }

  private cancelService() {
    if (this.order && this.order.phase !== 'done') this.order.tank.ml = this.order.startMl;
    this.vehicle?.visual.setSeatOpen?.(0);
    this.order = null;
    this.pump = null;
    this.meterTimer = 0;
  }

  // True means the vehicle is held at the pump and normal driving must not run.
  update(dt: number, available: boolean): boolean {
    const vehicle = this.vehicle;
    if (!vehicle) return false;
    const tank = this.tank(vehicle.id, vehicle.variant);
    const { x, z } = vehicle.visual.root.position;
    const pump = available ? nearestFuelPump(x, z) : null;
    const stopped = !!pump && Math.abs(vehicle.physics.speed) < 0.15;
    const { service, pump: lastPump, stopped: wasStopped, ml } = useFuelStore.getState();
    if (service && (!stopped || pump !== lastPump)) {
      this.cancelService();
      useFuelStore.setState({ service: null, pump, stopped, ml: tank.ml });
      return false;
    }
    if (!service) {
      // Quantize only the moving readout. At rest Max must use the exact headroom.
      if (pump !== lastPump || stopped !== wasStopped || Math.abs(tank.ml - ml) >= 10 ||
          (tank.ml !== ml && (stopped || !tank.ml))) {
        useFuelStore.setState({ pump, stopped, ml: tank.ml });
      }
      return false;
    }
    vehicle.physics.speed = 0;
    this.pump = pump;
    if (service.phase === 'select') return true;
    if (!this.order) {
      if (service.requestedMl > tank.roomMl || service.requestedMl <= 0) {
        useFuelStore.setState({ service: null, ml: tank.ml });
        return false;
      }
      this.order = new FuelOrder(tank, service.requestedMl);
    }
    const order = this.order;
    order.advance(dt);
    if (order.finished) {
      this.cancelService();
      useFuelStore.setState({ service: null, ml: tank.ml });
      return false;
    }
    this.meterTimer += dt;
    if (order.phase !== service.phase || (this.meterTimer >= 0.065 && order.deliveredMl !== service.deliveredMl)) {
      this.meterTimer = 0;
      useFuelStore.setState({
        ml: tank.ml,
        service: { phase: order.phase, requestedMl: order.amountMl, deliveredMl: order.deliveredMl },
      });
    }
    return true;
  }
}
