import type { WorkstationId } from '../../store/workstationRegistry';
import { Practice, ports, stepName } from './practice';

export type DeskMode = 'pc' | 'rj45';
export type CableState = Pick<Practice,
  'guided' | 'task' | 'first' | 'ends' | 'side' | 'testing' | 'plugs' | 'powered' |
  'autoMdix' | 'tick' | 'scanned' | 'scanMaster' | 'notice' | 'drag'>;

const bit = (n: number) => n === 0 || n === 1;
const index = (n: number, max = 7) => Number.isInteger(n) && n >= 0 && n <= max;
const unit = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1;
const actions = new Set([...Object.keys(stepName), 'plug','power','mdix','tool']);
function valid(s: CableState) {
  const d = s?.drag;
  return s && bit(s.side) && bit(s.scanMaster) && index(s.tick) && index(s.scanned,255)
    && [s.guided,s.testing,s.powered,s.autoMdix].every(v => typeof v === 'boolean')
    && (s.task === 'straight' || s.task === 'cross') && (s.first === 'A' || s.first === 'B')
    && typeof s.notice === 'string' && s.notice.length <= 512
    && Array.isArray(s.plugs) && s.plugs.length === 2 && s.plugs.every(p => p === null || ports.includes(p))
    && Array.isArray(s.ends) && s.ends.length === 2 && s.ends.every(e =>
      e && typeof e.stage === 'string' && String(e.stage) !== 'test' && Object.hasOwn(stepName,e.stage) && unit(e.depth) && unit(e.pressure)
      && (e.cut === null || index(e.cut)) && Array.isArray(e.pins) && e.pins.length === 8
      && e.pins.every(i => i === -1 || index(i)))
    && (!s.testing || s.ends.every(e => e.stage === 'done'))
    && (d === null || (d && actions.has(d.action) && index(d.id,d.action === 'plug' ? 1 : 7)
      && unit(d.base) && [d.p?.x,d.p?.y,d.start?.x,d.start?.y].every(Number.isFinite)));
}

// Copy only simulation fields. Never accept methods or mutable references from a peer.
function copy(s: CableState, live: boolean): CableState {
  const {guided,task,first,ends,side,testing,plugs,powered,autoMdix,tick,scanned,scanMaster,notice,drag} = s;
  return {guided,task,first,side,testing,powered,autoMdix,tick,scanned,scanMaster,notice,
    ends: [{...ends[0],pins:[...ends[0].pins]}, {...ends[1],pins:[...ends[1].pins]}],
    plugs: [...plugs], drag: live && drag ? {...drag,p:{...drag.p},start:{...drag.start}} : null};
}

type Update = 'local' | 'preview' | 'remote';
export class Desk {
  readonly practice = new Practice();
  mode: DeskMode = 'pc';
  private listeners = new Set<(kind: Update) => void>();
  private lastPreview = -Infinity;
  private stamp = 0;
  subscribe(fn: (kind: Update) => void) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
  snapshot(live = false) { return copy(this.practice,live); }
  setMode(mode: DeskMode) {
    if (mode === this.mode) return;
    this.practice.cancel();
    this.mode = mode;
    this.publish();
  }
  publish(kind: Update = 'local') {
    if (kind === 'preview') {
      const now = performance.now();
      if (now - this.lastPreview < 95) return;
      this.lastPreview = now;
    }
    this.listeners.forEach(fn => fn(kind));
  }
  nextStamp(now: number) {
    this.stamp = Math.max(this.stamp + 1,Math.round(now));
    return this.stamp;
  }
  receive(stamp: number, mode: DeskMode, cable?: CableState) {
    if (!Number.isFinite(stamp) || stamp <= this.stamp || (mode !== 'pc' && mode !== 'rj45')
        || (cable !== undefined && !valid(cable)) || (mode === 'rj45' && !cable)) return false;
    this.stamp = stamp;
    this.mode = mode;
    if (cable) Object.assign(this.practice,copy(cable,mode === 'rj45'));
    this.publish('remote');
    return true;
  }
}

const desks = new Map<WorkstationId,Desk>();
export function getDesk(id: WorkstationId) {
  let desk = desks.get(id);
  if (!desk) { desk = new Desk(); desks.set(id,desk); }
  return desk;
}
