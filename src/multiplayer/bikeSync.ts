import { validFuelMl } from '../lab3d/vehicleFuel';
import type {
  BikeVariantId,
  SharedWorldBikeRecord,
  SharedWorldBikeStatus,
} from './types';

export const MAX_SYNCED_WORLD_BIKES = 24;

const VALID_BIKE_VARIANTS = new Set<BikeVariantId>([
  'MATIC',
  'MAXI',
  'SCOOPY_RETRO',
  'SPORT',
  'STREET',
]);

const VALID_WORLD_BIKE_STATUSES = new Set<SharedWorldBikeStatus>([
  'RIDDEN',
  'PARKED',
  'FALLEN',
]);

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function sanitizeId(raw: unknown, maxLen = 64): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F-\u009F]/g, '').trim().slice(0, maxLen);
}

export function sanitizeWorldBikeRecord(raw: unknown): SharedWorldBikeRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<SharedWorldBikeRecord>;

  const id = sanitizeId(r.id);
  if (!id) return null;

  const variant = r.variant as BikeVariantId;
  if (!VALID_BIKE_VARIANTS.has(variant)) return null;

  const status = r.status as SharedWorldBikeStatus;
  if (!VALID_WORLD_BIKE_STATUSES.has(status)) return null;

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
    !Number.isFinite(r.yaw) ||
    typeof r.leanZ !== 'number' ||
    !Number.isFinite(r.leanZ)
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
  const riderId =
    status === 'RIDDEN' && typeof r.riderId === 'string'
      ? sanitizeId(r.riderId) || null
      : null;

  const slideVelX =
    typeof r.slideVelX === 'number' && Number.isFinite(r.slideVelX)
      ? Number(clamp(r.slideVelX, -12, 12).toFixed(3))
      : undefined;
  const slideVelZ =
    typeof r.slideVelZ === 'number' && Number.isFinite(r.slideVelZ)
      ? Number(clamp(r.slideVelZ, -12, 12).toFixed(3))
      : undefined;

  const fuelMl = validFuelMl(variant, r.fuelMl);
  return {
    id,
    sourceParkedId,
    variant,
    ...(fuelMl !== undefined ? { fuelMl } : {}),
    bodyHex: Math.floor(clamp(r.bodyHex, 0, 0xffffff)),
    status,
    riderId,
    x: Number(r.x.toFixed(3)),
    y: Number(r.y.toFixed(3)),
    z: Number(r.z.toFixed(3)),
    yaw: Number(r.yaw.toFixed(3)),
    leanZ: Number(clamp(r.leanZ, -1.5, 1.5).toFixed(3)),
    ...(slideVelX !== undefined ? { slideVelX } : {}),
    ...(slideVelZ !== undefined ? { slideVelZ } : {}),
    updatedAt,
    updatedBy,
  };
}

/**
 * Deterministic conflict resolution for shared world motorcycles:
 * newer `updatedAt` wins; on exact timestamp tie, lexicographically smaller `updatedBy` wins
 * so every peer converges to the exact same owner without a central server.
 */
export function shouldAcceptWorldBikeUpdate(
  existing: SharedWorldBikeRecord | undefined,
  incoming: SharedWorldBikeRecord
): boolean {
  if (!existing) return true;
  if (incoming.updatedAt > existing.updatedAt) return true;
  if (incoming.updatedAt < existing.updatedAt) return false;
  return incoming.updatedBy <= existing.updatedBy;
}

/**
 * Merges a shared motorcycle record into `map` while capping total tracked entries to
 * `MAX_SYNCED_WORLD_BIKES`, preferring to evict oldest non-RIDDEN entries first so active
 * riders never lose their bikes.
 */
export function mergeWorldBikeRecord(
  map: Map<string, SharedWorldBikeRecord>,
  incoming: SharedWorldBikeRecord
): { accepted: boolean; evicted: SharedWorldBikeRecord[] } {
  const existing = map.get(incoming.id);
  if (!shouldAcceptWorldBikeUpdate(existing, incoming)) {
    return { accepted: false, evicted: [] };
  }

  map.set(incoming.id, incoming);
  const evicted: SharedWorldBikeRecord[] = [];

  while (map.size > MAX_SYNCED_WORLD_BIKES) {
    let victim: SharedWorldBikeRecord | null = null;
    for (const candidate of map.values()) {
      if (candidate.id === incoming.id) continue;
      if (candidate.status === 'RIDDEN') continue;
      if (!victim || candidate.updatedAt < victim.updatedAt) {
        victim = candidate;
      }
    }
    if (!victim) {
      // Fallback: if all entries are RIDDEN, evict the oldest non-incoming entry
      for (const candidate of map.values()) {
        if (candidate.id === incoming.id) continue;
        if (!victim || candidate.updatedAt < victim.updatedAt) {
          victim = candidate;
        }
      }
    }
    if (!victim) break;
    map.delete(victim.id);
    evicted.push(victim);
  }

  return { accepted: true, evicted };
}

/**
 * Releases any motorcycle actively ridden by a disconnected peer.
 * If a valid outdoor `fallbackPose` is available, parks the bike cleanly at that spot so
 * remaining players can pick it up; otherwise removes it from `map` and returns it in
 * `restored` so its original static parking slot reappears.
 */
export function releaseBikesForDepartedPeer(
  map: Map<string, SharedWorldBikeRecord>,
  peerId: string,
  fallbackPose: { x: number; y: number; z: number; yaw: number } | null,
  nowMs: number
): { parked: SharedWorldBikeRecord[]; restored: SharedWorldBikeRecord[] } {
  const parked: SharedWorldBikeRecord[] = [];
  const restored: SharedWorldBikeRecord[] = [];
  if (!peerId) return { parked, restored };

  const hasValidPose =
    fallbackPose !== null &&
    Number.isFinite(fallbackPose.x) &&
    Number.isFinite(fallbackPose.y) &&
    Number.isFinite(fallbackPose.z) &&
    Number.isFinite(fallbackPose.yaw);

  for (const [id, rec] of Array.from(map.entries())) {
    if (rec.status !== 'RIDDEN' || rec.riderId !== peerId) continue;
    if (hasValidPose && fallbackPose) {
      const nextRec: SharedWorldBikeRecord = {
        ...rec,
        status: 'PARKED',
        riderId: null,
        x: Number(fallbackPose.x.toFixed(3)),
        y: Number(fallbackPose.y.toFixed(3)),
        z: Number(fallbackPose.z.toFixed(3)),
        yaw: Number(fallbackPose.yaw.toFixed(3)),
        leanZ: 0.085,
        slideVelX: 0,
        slideVelZ: 0,
        updatedAt: Math.max(nowMs, rec.updatedAt + 1),
        updatedBy: peerId,
      };
      map.set(id, nextRec);
      parked.push(nextRec);
    } else {
      map.delete(id);
      restored.push(rec);
    }
  }

  return { parked, restored };
}
