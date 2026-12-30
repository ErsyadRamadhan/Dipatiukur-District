import type { PoolTable, Shot, TableId } from '../lab3d/forklikPool';
import type { PlayerStateBroadcastPayload } from './types';

type Peer = Pick<PlayerStateBroadcastPayload, 'username' | 'poolSeat' | 'poolJoinedAt' | 'sent_at'>;
interface Seat { id: string; name: string; joined: number }
interface Lobby {
  playerId: string;
  username: string;
  connectionState: string;
  onlinePlayerIds: string[];
  remoteStates: Record<string, Peer>;
}

// Every observer resolves the same two seats, including simultaneous arrivals.
// Movement packets refresh presence, never the original order of arrival.
export function poolMatch(table: PoolTable, lobby: Lobby, localTable?: TableId, joined = 0) {
  const me = lobby.playerId || 'local';
  const seats: Seat[] = [];
  const online = lobby.connectionState === 'connected';
  if (localTable === table.id) seats.push({id: me, name: lobby.username || 'Pemain', joined});
  if (online) {
    const now = Date.now();
    for (const id in lobby.remoteStates) {
      const peer = lobby.remoteStates[id];
      if (id === me || peer.poolSeat !== table.id ||
          (now - peer.sent_at > 6500 && !lobby.onlinePlayerIds.includes(id))) continue;
      const joined = peer.poolJoinedAt ?? 0;
      seats.push({id, name: peer.username || 'Pemain', joined: Number.isFinite(joined) ? joined : 0});
    }
  }
  seats.sort((a, b) => a.joined - b.joined || (a.id < b.id ? -1 : 1));
  if (seats.length > 2) seats.length = 2;
  const host = seats[0]?.id;
  // If a guest joined while a solo shot was rolling, a miss passes to them.
  const soloPass = table.passed && table.last?.next === host && table.last?.shooter === host;
  const turn = soloPass && seats[1] ? seats[1].id :
    table.last?.count && seats.some(p => p.id === table.turn) ? table.turn : host;
  const next = seats.find(p => p.id !== turn)?.id ?? turn;
  const seated = seats.some(p => p.id === me);
  const full = seats.length === 2 && !seated;
  const number = 1 + (table.id - 1) % 4;
  const label = full ? 'Meja ' + number + ' penuh · ' + seats[0].name + ' vs ' + seats[1].name :
    (host ? 'Gabung ' + table.mode + '-Ball vs ' + seats[0].name : 'Main ' + table.mode + '-Ball') + ' · Meja ' + number;
  return {me, online, seats, host, turn, next, full, seated, label};
}

// Check ordinary inputs when both seats are known. A viewer may be replaying
// the previous shot or missing a revision, so retain layout-based catch-up.
export function acceptsPoolInput(table: PoolTable, match: ReturnType<typeof poolMatch>, sender: string, shot: Shot) {
  if (shot.shooter !== sender) return false;
  if (match.seats.length < 2) return true;
  if (!match.seats.some(p => p.id === sender)) return false;
  if (shot.revision !== (table.last?.revision ?? 0) + 1 || table.moving) return true;
  if (!shot.count) return sender === match.host && (!table.last?.count || table.over);
  return !table.over && sender === match.turn && shot.mode === table.mode;
}
