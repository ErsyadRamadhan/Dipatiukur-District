import type { PlayerStateBroadcastPayload, SharedWorldBikeRecord, SharedWorldCarRecord } from '../multiplayer/types';

export const IDLE_RETURN_MS = 10 * 60 * 1000;
type Parkable = Pick<SharedWorldBikeRecord | SharedWorldCarRecord, 'id' | 'status' | 'updatedAt' | 'sourceParkedId'>;

// PARK can precede the last passenger getting out by several minutes. Count
// empty time only, even when a peer has taken over the driver's seat.
export class IdleVehicleReturn {
  private occupiedAt = new Map<string, number>();

  due<T extends Parkable>(records: T[], occupied: Set<string>, now: number) {
    const due: T[] = [];
    for (const r of records) {
      if (!r.sourceParkedId || (r.status !== 'PARKED' && r.status !== 'FALLEN')) {
        this.occupiedAt.delete(r.id);
      } else if (occupied.has(r.id)) {
        this.occupiedAt.set(r.id, now);
      } else if (now - Math.max(r.updatedAt, this.occupiedAt.get(r.id) ?? 0) >= IDLE_RETURN_MS) {
        due.push(r);
        this.occupiedAt.delete(r.id);
      }
    }
    for (const [id, time] of this.occupiedAt) if (now - time >= IDLE_RETURN_MS) this.occupiedAt.delete(id);
    return due;
  }
}

export function occupiedVehicles(peers: Record<string, PlayerStateBroadcastPayload>, now: number) {
  const ids = new Set<string>();
  for (const id in peers) {
    const p = peers[id];
    if (now - p.sent_at > 12000) continue;
    if (p.car?.worldCarId) ids.add(p.car.worldCarId);
    if (p.bike?.worldBikeId) ids.add(p.bike.worldBikeId);
    if (p.passenger?.seatedCar) ids.add(p.passenger.vehicleId);
  }
  return ids;
}
