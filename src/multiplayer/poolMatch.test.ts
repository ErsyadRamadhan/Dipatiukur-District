import { describe, expect, it } from 'vitest';
import { PoolTable } from '../lab3d/forklikPool';
import { acceptsPoolInput, poolMatch } from './poolMatch';

const guest = {username: 'Intan', poolSeat: 10 as const, poolJoinedAt: 102, sent_at: Date.now()};
const host = {...guest, username: 'Yudi', poolJoinedAt: 101};
const lobby = {
  playerId: 'z', username: host.username, connectionState: 'connected',
  onlinePlayerIds: ['a', 'z'], remoteStates: {a: guest},
};

describe('Forklik table seats', () => {
  it.each([8,9] as const)('keeps the first player on the break and passes a miss in %i-ball', mode => {
    const table = new PoolTable(10, mode);
    const other = {...lobby, playerId: 'a', username: guest.username, remoteStates: {z: host}};
    const prompt = poolMatch(table, other);
    expect(prompt.label).toBe('Gabung ' + mode + '-Ball vs Yudi · Meja 2');
    const first = poolMatch(table, lobby, 10, 101);
    const second = poolMatch(table, other, 10, 102);
    expect(first.seats).toEqual(second.seats);
    expect(first.seats.map(p => p.name)).toEqual(['Yudi','Intan']);
    expect(first.turn).toBe('z');
    expect(second.turn).toBe('z');
    expect(table.apply(table.makeShot('z', first.next, 'Yudi', 0, .2))).toBe(true);
    table.advance(15);
    expect(poolMatch(table, other, 10, 102).turn).toBe('a');
    expect(poolMatch(table, lobby, 10, 101).next).toBe('z');
    expect(poolMatch(table, {...lobby, remoteStates: {}}, 10, 101).turn).toBe('z');
  });

  it('rejects the third arrival, resolves ties by ID and ignores other floors', () => {
    const table = new PoolTable(10);
    const third = {...lobby, playerId:'b', remoteStates:{z: host, a: guest}};
    expect(poolMatch(table, third).label).toBe('Meja 2 penuh · Yudi vs Intan');
    expect(poolMatch(table, third, 10, 102).full).toBe(true);
    expect(poolMatch(table, third, 10, 102).seated).toBe(false);
    expect(poolMatch(new PoolTable(2), third).seats).toHaveLength(0);
    expect(poolMatch(table, {...third, connectionState:'offline'}, 10, 103).turn).toBe('b');
    expect(poolMatch(table, {...third, onlinePlayerIds:['z'], remoteStates:{z:host,a:{...guest,sent_at:0}}}).full).toBe(false);
  });

  it('blocks third-party shots, out-of-turn strokes, and mid-match rack resets', () => {
    const table = new PoolTable(10, 8);
    const match = poolMatch(table, lobby, 10, 101);
    const shot = table.makeShot('z','a','Yudi',0,.2);
    expect(acceptsPoolInput(table, match, 'z', shot)).toBe(true);
    expect(acceptsPoolInput(table, match, 'a', shot)).toBe(false);
    expect(acceptsPoolInput(table, match, 'b', {...shot, shooter:'b'})).toBe(false);
    expect(acceptsPoolInput(table, match, 'a', {...shot, shooter:'a'})).toBe(false);
    expect(acceptsPoolInput(table, match, 'a', table.newRack(9,'a','Intan'))).toBe(false);
    table.apply(shot);
    table.advance(15);
    const after = poolMatch(table, lobby, 10, 101);
    expect(acceptsPoolInput(table, after, 'z', table.newRack(9,'z','Yudi'))).toBe(false);
    expect(acceptsPoolInput(table, after, 'a', table.makeShot('a','z','Intan',0,1))).toBe(true);
  });

  it('hands the next turn to a guest joining during a missed solo shot', () => {
    const table = new PoolTable(10);
    table.apply(table.makeShot('z','z','Yudi',0,.2));
    expect(poolMatch(table, lobby, 10, 101).turn).toBe('z');
    table.advance(15);
    expect(poolMatch(table, lobby, 10, 101).turn).toBe('a');
  });

  it('preserves the survivor’s 8-ball group when the original owner leaves', () => {
    const table = new PoolTable(10, 8);
    table.assignment = {player:'z', group:'solid'};
    table.apply(table.makeShot('z','a','Yudi',0,.2));
    table.advance(15);
    expect(table.groupFor('a','b')).toBe('stripe');
    expect(table.groupFor('b','a')).toBe('solid');
    expect(table.canHit(1,'b','a')).toBe(true);
    expect(table.canHit(1,'a','b')).toBe(false);
    expect(table.makeShot('a','b','Intan',0,1).assignment).toEqual({player:'a',group:'stripe'});
  });
});
