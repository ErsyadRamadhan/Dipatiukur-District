import { expect, it } from 'vitest';
import { IDLE_RETURN_MS, IdleVehicleReturn, occupiedVehicles } from './idleVehicleReturn';
import type { PlayerStateBroadcastPayload } from '../multiplayer/types';

it('returns both parked vehicles and fallen bikes only after ten empty minutes', () => {
  const clock = new IdleVehicleReturn();
  const records = (['PARKED', 'FALLEN', 'DRIVEN', 'RIDDEN'] as const).map(status =>
    ({id:status, sourceParkedId:status, status, updatedAt:1000}));
  const empty = new Set<string>();
  expect(clock.due(records, empty, IDLE_RETURN_MS+999)).toEqual([]);
  expect(clock.due(records, empty, IDLE_RETURN_MS+1000)).toEqual(records.slice(0,2));
});

it('a passenger stays inside while parked, and starting again cancels the old deadline', () => {
  const clock = new IdleVehicleReturn(), now = IDLE_RETURN_MS+1000;
  const records = [{id:'car', sourceParkedId:'car', status:'PARKED' as const, updatedAt:10}];
  const occupant = {sent_at:now,passenger:{vehicleId:'car',seatedCar:true}} as PlayerStateBroadcastPayload;
  const occupied = occupiedVehicles({peer:occupant}, now);
  expect(clock.due(records, occupied, now)).toEqual([]);
  expect(clock.due(records, new Set(), now+IDLE_RETURN_MS-1)).toEqual([]);
  records[0].updatedAt = now+4000;
  expect(clock.due(records, new Set(), now+IDLE_RETURN_MS)).toEqual([]);
  expect(clock.due(records, new Set(), now+IDLE_RETURN_MS+4000)).toEqual(records);
});
