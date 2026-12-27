import type { BikeVariantId, CarVariantId } from '../multiplayer/types';

export type FuelVariant = BikeVariantId | CarVariantId;

// Distances are tuned for the compressed city map. Volumes and invoices use integer mL.
export const FUEL_SPECS = {
  MATIC:        { capacityMl: 4200,  metersPerLiter: 1350, port: 'seat' },
  MAXI:         { capacityMl: 7100,  metersPerLiter: 1050, port: 'seat' },
  SCOOPY_RETRO: { capacityMl: 4500,  metersPerLiter: 1400, port: 'seat' },
  SPORT:        { capacityMl: 14000, metersPerLiter: 840,  port: 'tank' },
  STREET:       { capacityMl: 18900, metersPerLiter: 650,  port: 'tank' },
  SEDAN:        { capacityMl: 55000, metersPerLiter: 435,  port: 'rear' },
  HATCHBACK:    { capacityMl: 45000, metersPerLiter: 490,  port: 'rear' },
  SUV:          { capacityMl: 85000, metersPerLiter: 310,  port: 'rear' },
  MPV:          { capacityMl: 47000, metersPerLiter: 405,  port: 'rear' },
  CALYA:        { capacityMl: 36000, metersPerLiter: 510,  port: 'rear' },
  VAN:          { capacityMl: 65000, metersPerLiter: 350,  port: 'rear' },
} as const satisfies Record<FuelVariant, {
  capacityMl: number;
  metersPerLiter: number;
  port: 'seat' | 'tank' | 'rear';
}>;

export const RUPIAH_PER_LITER = 10000;
export const fuelCost = (ml: number) => Math.round(ml * RUPIAH_PER_LITER / 1000);
const rupiah = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
export const formatCash = (amount: number) => 'Rp' + rupiah.format(amount);
export const liters = (ml: number) => String(ml / 1000).replace('.', ',');

export function parseLiters(input: string, roomMl: number): number | null {
  const value = input.trim().replace(',', '.');
  if (!/^(?:\d+|\d*\.\d{1,3})$/.test(value)) return null;
  const ml = Math.round(Number(value) * 1000);
  return ml > 0 && ml <= roomMl ? ml : null;
}

export class FuelTank {
  readonly spec: typeof FUEL_SPECS[FuelVariant];
  ml: number;
  private carry = 0;

  constructor(readonly variant: FuelVariant, initialMl?: number) {
    this.spec = FUEL_SPECS[variant];
    this.ml = validFuelMl(variant, initialMl) ?? Math.round(this.spec.capacityMl * 0.6);
  }

  get roomMl() {
    return this.spec.capacityMl - this.ml;
  }

  travel(distance: number, boost: boolean) {
    if (!this.ml || !Number.isFinite(distance) || distance <= 0) return;
    const used = this.carry + distance * (boost ? 1500 : 1000) / this.spec.metersPerLiter;
    this.ml = Math.max(0, this.ml - Math.floor(used));
    this.carry = this.ml === 0 ? 0 : used % 1;
  }

  // Allow braking and a walking-speed push to reach a dispenser with an empty tank.
  throttle(input: number, speed: number) {
    if (this.ml > 0 || input * speed < 0) return input;
    if (Math.abs(speed) >= 1.1) return 0;
    return Math.max(-0.22, Math.min(0.22, input));
  }
}

export function validFuelMl(variant: FuelVariant, ml: unknown): number | undefined {
  if (typeof ml !== 'number' || !Number.isFinite(ml)) return undefined;
  return Math.min(FUEL_SPECS[variant].capacityMl, Math.max(0, Math.round(ml)));
}

export type ServicePhase = 'prepare' | 'fill' | 'pay' | 'done';

// The same clock drives the pump meter, saddle, hose, hands and cash exchange.
export class FuelOrder {
  elapsed = 0;
  readonly startMl: number;
  readonly fillDuration: number;
  readonly prepareDuration = 1.65;
  readonly payDuration = 2.65;
  readonly receiptDuration = 1.3;

  constructor(readonly tank: FuelTank, readonly amountMl: number) {
    if (!Number.isInteger(amountMl) || amountMl <= 0 || amountMl > tank.roomMl)
      throw new RangeError('Jumlah bensin melebihi ruang tangki.');
    this.startMl = tank.ml;
    this.fillDuration = Math.min(9, 1.9 + amountMl / (tank.spec.port === 'rear' ? 6800 : 1850));
  }

  get fillEnd() { return this.prepareDuration + this.fillDuration; }
  get payEnd() { return this.fillEnd + this.payDuration; }
  get finished() { return this.elapsed >= this.payEnd + this.receiptDuration; }
  get phase(): ServicePhase {
    if (this.elapsed < this.prepareDuration) return 'prepare';
    if (this.elapsed < this.fillEnd) return 'fill';
    if (this.elapsed < this.payEnd) return 'pay';
    return 'done';
  }

  get deliveredMl() { return this.tank.ml - this.startMl; }

  advance(dt: number) {
    if (!(dt > 0) || this.finished) return;
    this.elapsed += dt;
    const portion = Math.min(1, Math.max(0, (this.elapsed - this.prepareDuration) / this.fillDuration));
    this.tank.ml = this.startMl + (this.elapsed >= this.fillEnd ? this.amountMl : Math.floor(portion * this.amountMl));
  }
}
