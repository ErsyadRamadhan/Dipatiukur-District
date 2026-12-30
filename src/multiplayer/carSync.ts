import { validFuelMl } from '../lab3d/vehicleFuel';
import type {
  CarDamageZoneId,
  CarVariantId,
  RemoteCarRideState,
  SharedCarImpactRecord,
  SharedWorldCarRecord,
  SharedWorldCarStatus,
} from './types';

export const MAX_SYNCED_WORLD_CARS = 18;
export const MAX_SHARED_CAR_IMPACTS = 12;

const VALID_CAR_VARIANTS = new Set<CarVariantId>([
  'SEDAN',
  'HATCHBACK',
  'SUV',
  'MPV',
  'CALYA',
  'VAN',
]);

const VALID_DAMAGE_ZONES = new Set<CarDamageZoneId>(['FRONT', 'REAR', 'LEFT', 'RIGHT']);

const VALID_WORLD_CAR_STATUSES = new Set<SharedWorldCarStatus>(['DRIVEN', 'PARKED']);

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function sanitizeId(raw: unknown, maxLen = 64): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F-\u009F]/g, '').trim().slice(0, maxLen);
}

export function sanitizeCarImpactList(raw: unknown): SharedCarImpactRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: SharedCarImpactRecord[] = [];
  const start = Math.max(0, raw.length - MAX_SHARED_CAR_IMPACTS);
  for (let i = start; i < raw.length; i += 1) {
    const item = raw[i] as Partial<SharedCarImpactRecord> | null | undefined;
    if (!item || typeof item !== 'object') continue;
    const zone = item.zone as CarDamageZoneId;
    if (!VALID_DAMAGE_ZONES.has(zone)) continue;
    if (
      typeof item.localOffsetX !== 'number' ||
      !Number.isFinite(item.localOffsetX) ||
      typeof item.impactSpeed !== 'number' ||
      !Number.isFinite(item.impactSpeed)
    ) {
      continue;
    }
    const dentStrength =
      typeof item.dentStrength === 'number' && Number.isFinite(item.dentStrength)
        ? clamp(item.dentStrength, 0, 1.5)
        : clamp(item.impactSpeed / 18, 0.1, 1.2);
    out.push({
      zone,
      localOffsetX: Number(clamp(item.localOffsetX, -2.5, 2.5).toFixed(3)),
      impactSpeed: Number(clamp(item.impactSpeed, 0.5, 45).toFixed(2)),
      dentStrength: Number(dentStrength.toFixed(3)),
    });
  }
  return out;
}

export function validCarCollision(box: RemoteCarRideState['collision']) {
  return box && Number.isFinite(box.x) && Number.isFinite(box.z) &&
    Math.hypot(box.x,box.z) <= .5 && Number.isFinite(box.halfWidth) &&
    box.halfWidth >= .5 && box.halfWidth <= 1.5 && Number.isFinite(box.halfLength) &&
    box.halfLength >= 1 && box.halfLength <= 3.2;
}

export function sanitizeRemoteCarRideState(raw: unknown): RemoteCarRideState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<RemoteCarRideState>;
  const variant = r.variant as CarVariantId;
  if (!VALID_CAR_VARIANTS.has(variant)) return null;
  if (
    typeof r.bodyHex !== 'number' ||
    !Number.isFinite(r.bodyHex) ||
    typeof r.speed !== 'number' ||
    !Number.isFinite(r.speed) ||
    typeof r.steer !== 'number' ||
    !Number.isFinite(r.steer)
  ) {
    return null;
  }
  const pitchX =
    typeof r.pitchX === 'number' && Number.isFinite(r.pitchX)
      ? Number(clamp(r.pitchX, -0.35, 0.35).toFixed(3))
      : undefined;
  const rollZ =
    typeof r.rollZ === 'number' && Number.isFinite(r.rollZ)
      ? Number(clamp(r.rollZ, -0.35, 0.35).toFixed(3))
      : undefined;
  const targetLength =
    typeof r.targetLength === 'number' && Number.isFinite(r.targetLength)
      ? Number(clamp(r.targetLength, 3.0, 6.0).toFixed(2))
      : undefined;
  const heightFactor =
    typeof r.heightFactor === 'number' && Number.isFinite(r.heightFactor)
      ? Number(clamp(r.heightFactor, 0.7, 1.5).toFixed(2))
      : undefined;
  const worldCarId = sanitizeId(r.worldCarId) || undefined;
  const impacts = sanitizeCarImpactList(r.impacts);

  return {
    ...(validCarCollision(r.collision) ? {collision:r.collision} : {}),
    variant,
    bodyHex: Math.floor(clamp(r.bodyHex, 0, 0xffffff)),
    speed: Number(clamp(r.speed, -20, 45).toFixed(2)),
    steer: Number(clamp(r.steer, -1, 1).toFixed(3)),
    ...(pitchX !== undefined ? { pitchX } : {}),
    ...(rollZ !== undefined ? { rollZ } : {}),
    ...(typeof r.braking === 'boolean' ? { braking: r.braking } : {}),
    ...(typeof r.boosting === 'boolean' ? { boosting: r.boosting } : {}),
    ...(targetLength !== undefined ? { targetLength } : {}),
    ...(heightFactor !== undefined ? { heightFactor } : {}),
    ...(worldCarId ? { worldCarId } : {}),
    impacts,
  };
}

export function sanitizeWorldCarRecord(raw: unknown): SharedWorldCarRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<SharedWorldCarRecord>;

  const id = sanitizeId(r.id);
  if (!id) return null;

  const variant = r.variant as CarVariantId;
  if (!VALID_CAR_VARIANTS.has(variant)) return null;

  const status = r.status as SharedWorldCarStatus;
  if (!VALID_WORLD_CAR_STATUSES.has(status)) return null;

  if (
    typeof r.bodyHex !== 'number' ||
    !Number.isFinite(r.bodyHex) ||
    typeof r.x !== 'number' ||
    !Number.isFinite(r.x) ||
    typeof r.y !== 'number' ||
    !Number.isFinite(r.y) ||
    typeof r.z !== 'number' ||
    !Number.isFinite(r.z) ||
    typeof r.yaw !== 'number' ||
    !Number.isFinite(r.yaw)
  ) {
    return null;
  }

  const updatedAt =
    typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) && r.updatedAt > 0
      ? r.updatedAt
      : Date.now();
  const updatedBy = sanitizeId(r.updatedBy) || 'unknown';
  const sourceParkedId =
    r.sourceParkedId === null || r.sourceParkedId === undefined
      ? null
      : sanitizeId(r.sourceParkedId) || null;
  const driverId =
    status === 'DRIVEN' && typeof r.driverId === 'string'
      ? sanitizeId(r.driverId) || null
      : null;
  const targetLength =
    typeof r.targetLength === 'number' && Number.isFinite(r.targetLength)
      ? Number(clamp(r.targetLength, 3.0, 6.0).toFixed(2))
      : undefined;
  const heightFactor =
    typeof r.heightFactor === 'number' && Number.isFinite(r.heightFactor)
      ? Number(clamp(r.heightFactor, 0.7, 1.5).toFixed(2))
      : undefined;

  const fuelMl = validFuelMl(variant, r.fuelMl);
  return {
    id,
    sourceParkedId,
    variant,
    ...(fuelMl !== undefined ? { fuelMl } : {}),
    bodyHex: Math.floor(clamp(r.bodyHex, 0, 0xffffff)),
    ...(targetLength !== undefined ? { targetLength } : {}),
    ...(heightFactor !== undefined ? { heightFactor } : {}),
    status,
    driverId,
    x: Number(r.x.toFixed(3)),
    y: Number(r.y.toFixed(3)),
    z: Number(r.z.toFixed(3)),
    yaw: Number(r.yaw.toFixed(3)),
    impacts: sanitizeCarImpactList(r.impacts),
    slide: status === 'PARKED' && r.slide && [r.slide.x, r.slide.z, r.slide.spin ?? 0].every(Number.isFinite) &&
      Math.hypot(r.slide.x, r.slide.z) <= 32 && Math.abs(r.slide.spin ?? 0) <= 2.5
      ? { x: r.slide.x, z: r.slide.z, spin: r.slide.spin ?? 0 } : undefined,
    updatedAt,
    updatedBy,
  };
}

export function shouldAcceptWorldCarUpdate(
  existing: SharedWorldCarRecord | undefined,
  incoming: SharedWorldCarRecord
): boolean {
  if (!existing) return true;
  if (incoming.updatedAt > existing.updatedAt) return true;
  if (incoming.updatedAt < existing.updatedAt) return false;
  return incoming.updatedBy <= existing.updatedBy;
}

export function mergeWorldCarRecord(
  map: Map<string, SharedWorldCarRecord>,
  incoming: SharedWorldCarRecord,
  maxCars = MAX_SYNCED_WORLD_CARS
): { applied: boolean; evicted: SharedWorldCarRecord[] } {
  const existing = map.get(incoming.id);
  if (!shouldAcceptWorldCarUpdate(existing, incoming)) {
    return { applied: false, evicted: [] };
  }
  map.set(incoming.id, incoming);

  const evicted: SharedWorldCarRecord[] = [];
  if (map.size > maxCars) {
    const candidates = Array.from(map.values())
      .filter((c) => c.id !== incoming.id && c.status !== 'DRIVEN')
      .sort((a, b) => a.updatedAt - b.updatedAt);
    while (map.size > maxCars && candidates.length > 0) {
      const victim = candidates.shift()!;
      map.delete(victim.id);
      evicted.push(victim);
    }
  }
  return { applied: true, evicted };
}

/**
 * When a driver disconnects mid-drive, convert their DRIVEN car into a PARKED car at their last
 * known pose while preserving all crash dents/impacts so peers still see the exact damaged car.
 */
export function releaseCarsForDepartedPeer(
  map: Map<string, SharedWorldCarRecord>,
  departedPlayerId: string,
  fallbackPose: { x: number; y: number; z: number; yaw: number } | null,
  nowMs: number
): { parked: SharedWorldCarRecord[]; restored: SharedWorldCarRecord[] } {
  const parked: SharedWorldCarRecord[] = [];
  const restored: SharedWorldCarRecord[] = [];

  for (const [id, car] of map.entries()) {
    if (car.status !== 'DRIVEN' || car.driverId !== departedPlayerId) continue;
    const nextX = fallbackPose ? fallbackPose.x : car.x;
    const nextY = fallbackPose ? fallbackPose.y : car.y;
    const nextZ = fallbackPose ? fallbackPose.z : car.z;
    const nextYaw = fallbackPose ? fallbackPose.yaw : car.yaw;
    const updated: SharedWorldCarRecord = {
      ...car,
      status: 'PARKED',
      driverId: null,
      x: Number(nextX.toFixed(3)),
      y: Number(nextY.toFixed(3)),
      z: Number(nextZ.toFixed(3)),
      yaw: Number(nextYaw.toFixed(3)),
      updatedAt: Math.max(nowMs, car.updatedAt + 1),
      updatedBy: 'peer-disconnect',
    };
    map.set(id, updated);
    parked.push(updated);
  }
  return { parked, restored };
}
