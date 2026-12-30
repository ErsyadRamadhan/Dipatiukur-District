import { describe, expect, it, beforeEach } from 'vitest';
import {
  MAX_SHARED_CAR_IMPACTS,
  mergeWorldCarRecord,
  releaseCarsForDepartedPeer,
  sanitizeCarImpactList,
  sanitizeRemoteCarRideState,
  sanitizeWorldCarRecord,
} from './carSync';
import { multiplayerService } from './multiplayerService';
import { useMultiplayerStore } from './useMultiplayerStore';
import type { SharedWorldCarRecord, WorldCarEventPayload } from './types';

function makeCar(overrides: Partial<SharedWorldCarRecord> = {}): SharedWorldCarRecord {
  return {
    id: 'car-slot-1',
    sourceParkedId: 'car-slot-1',
    variant: 'SEDAN',
    bodyHex: 0xdc2626,
    targetLength: 4.5,
    heightFactor: 1.0,
    status: 'PARKED',
    driverId: null,
    x: -41.5,
    y: 1.18,
    z: -120.2,
    yaw: 0.25,
    impacts: [],
    updatedAt: 1000,
    updatedBy: 'peer-a',
    ...overrides,
  };
}

describe('carSync', () => {
  beforeEach(() => {
    multiplayerService.clearSyncedWorldCars();
    useMultiplayerStore.setState({ playerId: 'local-player' });
  });

  it('keeps a bounded slide on a parked car and discards invalid or obsolete motion', () => {
    const slide = { x: 3, z: -5, spin: .45 };
    const record = makeCar({ status: 'PARKED', driverId: null, slide });
    expect(sanitizeWorldCarRecord(record)?.slide).toEqual(slide);
    expect(sanitizeWorldCarRecord({ ...record, status: 'DRIVEN', driverId: 'peer-b' })?.slide).toBeUndefined();
    for (const bad of [{ x: 40, z: 10 }, { x: 0, z: NaN }, { x: 1, z: 2, spin: 15 }]) {
      expect(sanitizeWorldCarRecord({ ...record, slide: bad })?.slide).toBeUndefined();
    }
  });

  it('stops a remote parked car at its final pose even if a slide packet arrives late', () => {
    const moving = makeCar({ slide: { x: 4, z: 0, spin: .3 } });
    const stopped = makeCar({ x: -40, yaw: .39, updatedAt: 1800 });
    const receive = (eventId: string, car: SharedWorldCarRecord) =>
      multiplayerService.applyRemoteWorldCarEvent({
        eventId, sender_id: car.updatedBy, sent_at: car.updatedAt,
        payload: { action: 'IMPACT', car },
      });
    expect(receive('slide-start', moving)).toBe(true);
    expect(multiplayerService.getSyncedWorldCars()[0]?.slide).toEqual(moving.slide);
    expect(receive('slide-end', stopped)).toBe(true);
    expect(receive('slide-late', moving)).toBe(false);
    const [final] = multiplayerService.getSyncedWorldCars();
    expect(final).toMatchObject({ x: stopped.x, yaw: stopped.yaw, status: 'PARKED' });
    expect(final.slide).toBeUndefined();
  });

  it('preserves Calya identity and dents when parking a shared car', () => {
    const car = makeCar({ variant: 'CALYA', targetLength: 4.07,
      impacts: [{ zone: 'FRONT', localOffsetX: 0.3, impactSpeed: 16, dentStrength: 0.93 }] });
    expect(sanitizeWorldCarRecord(car)).toMatchObject({ variant: 'CALYA', impacts: car.impacts });
  });

  it('sanitizes impact lists, clamps values, and caps at MAX_SHARED_CAR_IMPACTS', () => {
    const raw = Array.from({ length: MAX_SHARED_CAR_IMPACTS + 5 }, (_, idx) => ({
      zone: idx % 2 === 0 ? 'FRONT' : 'LEFT',
      localOffsetX: idx === 0 ? 99 : 0.35,
      impactSpeed: 80,
      dentStrength: 9.9,
    }));
    const clean = sanitizeCarImpactList(raw);
    expect(clean).toHaveLength(MAX_SHARED_CAR_IMPACTS);
    expect(clean[0].impactSpeed).toBe(45);
    expect(clean[0].dentStrength).toBe(1.5);
    expect(sanitizeCarImpactList([{ zone: 'INVALID', localOffsetX: 0, impactSpeed: 10 }])).toEqual([]);
  });

  it('sanitizes remote car ride state and rejects malformed payloads', () => {
    const valid = sanitizeRemoteCarRideState({
      variant: 'SUV',
      bodyHex: 0x2563eb,
      speed: 14.555,
      steer: 0.42,
      pitchX: 0.05,
      rollZ: -0.04,
      braking: true,
      worldCarId: 'car-9',
      impacts: [{ zone: 'FRONT', localOffsetX: -0.2, impactSpeed: 12.4, dentStrength: 0.65 }],
    });
    expect(valid).not.toBeNull();
    expect(valid?.variant).toBe('SUV');
    expect(valid?.impacts).toHaveLength(1);
    expect(sanitizeRemoteCarRideState({ variant: 'TANK', bodyHex: 0, speed: 0, steer: 0 })).toBeNull();
  });

  it('sanitizes world car records and resolves conflicts deterministically', () => {
    const map = new Map<string, SharedWorldCarRecord>();
    const first = sanitizeWorldCarRecord(makeCar({ updatedAt: 2000, updatedBy: 'peer-b' }))!;
    const stale = sanitizeWorldCarRecord(makeCar({ updatedAt: 1500, updatedBy: 'peer-a' }))!;
    const tieWinner = sanitizeWorldCarRecord(makeCar({ updatedAt: 2000, updatedBy: 'peer-a', x: -39.0 }))!;

    expect(mergeWorldCarRecord(map, first).applied).toBe(true);
    expect(mergeWorldCarRecord(map, stale).applied).toBe(false);
    expect(mergeWorldCarRecord(map, tieWinner).applied).toBe(true);
    expect(map.get('car-slot-1')?.x).toBe(-39);
  });

  it('evicts oldest PARKED car when exceeding cap while preserving DRIVEN cars', () => {
    const map = new Map<string, SharedWorldCarRecord>();
    mergeWorldCarRecord(map, makeCar({ id: 'driven-1', status: 'DRIVEN', driverId: 'p1', updatedAt: 100 }), 2);
    mergeWorldCarRecord(map, makeCar({ id: 'parked-old', status: 'PARKED', updatedAt: 200 }), 2);
    const res = mergeWorldCarRecord(map, makeCar({ id: 'parked-new', status: 'PARKED', updatedAt: 300 }), 2);
    expect(res.applied).toBe(true);
    expect(res.evicted.map((c) => c.id)).toEqual(['parked-old']);
    expect(map.has('driven-1')).toBe(true);
    expect(map.has('parked-new')).toBe(true);
  });

  it('converts departed peer DRIVEN car into PARKED while preserving crash impacts', () => {
    const map = new Map<string, SharedWorldCarRecord>();
    const dent = { zone: 'FRONT' as const, localOffsetX: 0.15, impactSpeed: 15, dentStrength: 0.8 };
    map.set(
      'car-7',
      makeCar({
        id: 'car-7',
        status: 'DRIVEN',
        driverId: 'peer-z',
        impacts: [dent],
        updatedAt: 5000,
      })
    );
    const { parked } = releaseCarsForDepartedPeer(
      map,
      'peer-z',
      { x: -40.2, y: 1.18, z: -88.5, yaw: 1.2 },
      6000
    );
    expect(parked).toHaveLength(1);
    expect(parked[0].status).toBe('PARKED');
    expect(parked[0].driverId).toBeNull();
    expect(parked[0].x).toBe(-40.2);
    expect(parked[0].impacts).toEqual([dent]);
  });

  it('applies remote world_car_event (MOUNT -> IMPACT -> REPAIR -> PARK -> RESTORE) and snapshot in multiplayerService', () => {
    const events: WorldCarEventPayload[] = [];
    const snapshots: SharedWorldCarRecord[][] = [];
    multiplayerService.setHandlers({
      onRemoteWorldCarEvent: (e) => events.push(e),
      onRemoteWorldCarSnapshot: (s) => snapshots.push(s),
    });

    const car = makeCar({
      id: 'car-du-1',
      status: 'DRIVEN',
      driverId: 'peer-2',
      updatedAt: 10_000,
      updatedBy: 'peer-2',
    });

    expect(
      multiplayerService.applyRemoteWorldCarEvent({
        eventId: 'evt-car-1',
        sender_id: 'peer-2',
        sent_at: 10_000,
        payload: { action: 'MOUNT', car },
      })
    ).toBe(true);

    const crashed = {
      ...car,
      impacts: [{ zone: 'FRONT' as const, localOffsetX: -0.1, impactSpeed: 14, dentStrength: 0.72 }],
      updatedAt: 11_000,
    };
    expect(
      multiplayerService.applyRemoteWorldCarEvent({
        eventId: 'evt-car-2',
        sender_id: 'peer-2',
        sent_at: 11_000,
        payload: { action: 'IMPACT', car: crashed },
      })
    ).toBe(true);

    expect(multiplayerService.getSyncedWorldCars()[0]?.impacts).toHaveLength(1);

    const snap = multiplayerService.applyRemoteWorldCarSnapshot({
      eventId: 'evt-car-snap-1',
      sender_id: 'peer-3',
      sent_at: 12_000,
      payload: [
        makeCar({
          id: 'car-du-2',
          status: 'PARKED',
          impacts: [{ zone: 'REAR', localOffsetX: 0.2, impactSpeed: 11, dentStrength: 0.5 }],
          updatedAt: 12_000,
          updatedBy: 'peer-3',
        }),
      ],
    });
    expect(snap).toHaveLength(1);
    expect(snapshots).toHaveLength(1);
    expect(events.map((e) => e.action)).toEqual(['MOUNT', 'IMPACT']);
  });
});
