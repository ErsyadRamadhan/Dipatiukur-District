// Pin 1 is on the left, gold contacts up, latch down and cable towards you.
// Wire IDs are stable across both ends. Each consecutive pair shares a twist.
export const COLORS = ['oranye', 'hijau', 'biru', 'cokelat'];
export const INKS = ['#fa681b', '#16ac59', '#2086ea', '#984522'];
export const CODES = ['PO', 'O', 'PH', 'H', 'PB', 'B', 'PC', 'C'];
export const wireName = (id: number) => (id % 2 ? '' : 'putih-') + COLORS[id >> 1];
export const T568 = {
  A: [2, 3, 0, 5, 4, 1, 6, 7],
  B: [0, 1, 2, 5, 4, 3, 6, 7],
};
export type Standard = keyof typeof T568;
export type Task = 'straight' | 'cross';
export type Stage = 'pick' | 'strip' | 'score' | 'peel' | 'sort' | 'trim' | 'insert' | 'crimp' | 'done';
export type Side = 0 | 1;
export interface End {
  stage: Stage;
  pins: number[]; // pin -> conductor, -1 means empty
  cut: number | null; // nicked conductor at the stripper blade
  depth: number;
  pressure: number;
}
export function newEnd(stage: 'pick' | 'strip' = 'strip'): End {
  return { stage, pins: Array(8).fill(-1), cut: null, depth: 0, pressure: 0 };
}
export type Cable = [End, End];
export const newCable = (): Cable => [newEnd('pick'), newEnd()];
export const SEATED = .94;
export const PRESSED = .91;
export const SCORE = .52;
export const NICK = .84;
export function scoreJacket(end: End, amount: number) {
  if (amount < SCORE) return;
  // The exposed pair under the lower jaw takes the first hit.
  if (amount >= NICK) end.cut = amount > .95 ? 1 : 0;
  end.stage = 'peel';
}
export function putWire(end: End, wire: number, pin: number) {
  if (end.stage !== 'sort' || wire < 0 || wire > 7 || pin < -1 || pin > 7) return;
  const from = end.pins.indexOf(wire);
  if (from !== -1) end.pins[from] = pin === -1 ? -1 : end.pins[pin];
  if (pin !== -1) end.pins[pin] = wire;
}
export function standard(end: End): Standard | undefined {
  return (['A', 'B'] as const).find(s => T568[s].every((wire, i) => end.pins[i] === wire));
}
export function target(task: Task, ends: Cable, side: Side, first: Standard): Standard {
  if (!side) return first;
  const a = standard(ends[0]) ?? first;
  return task === 'straight' ? a : a === 'A' ? 'B' : 'A';
}
// A partially inserted plug can miss the entire row of blades. A tilted
// crimp die progressively engages contacts from pin 1 towards pin 8.
export function contact(end: End, pin: number): boolean {
  return end.stage === 'done' && pin >= 0 && pin < 8 && end.pins[pin] !== -1 &&
    end.pins[pin] !== end.cut && end.depth >= SEATED &&
    end.pressure >= PRESSED - (7 - pin) * .055;
}
export function wireMap(ends: Cable, master: Side = 0): (number | null)[] {
  const start = ends[master], remote = ends[master ? 0 : 1];
  return start.pins.map((wire, p) => {
    const index = remote.pins.indexOf(wire);
    return contact(start, p) && contact(remote, index) ? index + 1 : null;
  });
}
export function grade(ends: Cable, task: Task) {
  const [a, b] = ends.map(standard);
  return !!a && !!b && (task === 'straight' ? a === b : a !== b) && !wireMap(ends).includes(null);
}
// Model a 100BASE-TX PHY. An open on spare pins 4/5/7/8 can still link.
// Reject split pairs even if a continuity-only tester reports 1:1.
export function hasLink(ends: Cable, autoMdix: boolean): boolean {
  const pins = wireMap(ends);
  const pairs = [0, 1, 2, 5];
  if (!ends.every(({ pins: wires }) => (wires[0] ^ wires[1]) === 1 && (wires[2] ^ wires[5]) === 1)) return false;
  return pairs.every(i => pins[i] === i + 1) ||
    (autoMdix && pairs.every((i, k) => pins[i] === [3, 6, 1, 2][k]));
}
export function faults(end: End): string[] {
  const errors: string[] = [];
  if (end.cut !== null) errors.push(wireName(end.cut) + ' putus');
  if (!standard(end)) errors.push('susunan di luar T568A/B');
  if (end.depth < SEATED) errors.push('inti kurang masuk');
  if (end.pressure < PRESSED) errors.push('tekanan crimp kurang');
  return errors;
}
