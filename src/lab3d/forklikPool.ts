import { ball, length, maxBallSpeed, pockets, pocketRadius, radius, stepBalls, strike, tick, tipLimit, width,
  type Ball, type MotionEvents } from './forklikMotion';
export { length, pockets, pocketRadius, radius, width, type Ball } from './forklikMotion';

export type TableId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
export type PoolMode = 8 | 9;
type Group = 'solid' | 'stripe';
type Assignment = { player: string; group: Group };
export const colors = ['#fff9e8','#ffbf15','#235fc7','#d73827','#773ea7','#ff7520',
  '#148251','#8a2338','#191b21','#ffbf15','#235fc7','#d73827','#773ea7','#ff7520','#148251','#8a2338'];
function rack(mode: PoolMode) {
  const balls = [ball(length/4,width/2)];
  // Eight in the centre, a solid and a stripe at opposite back corners.
  const order = mode === 8 ? [1,11,3,5,8,14,10,7,12,4,6,13,2,15,9] : [1,2,3,4,9,5,6,7,8];
  let index = 0;
  for (let row = 0; row < 5; row++) {
    const count = mode === 8 ? row + 1 : 3 - Math.abs(2-row);
    for (let i = 0; i < count; i++) {
      const pitch = radius * 1.0001;
      balls[order[index++]] = ball(length*.75 + row*pitch*Math.sqrt(3), width/2 + (2*i-count+1)*pitch);
    }
  }
  return balls;
}

// Each shot carries its starting layout. Late arrivals can reproduce the shot
// without depending on the delivery of a previous shot or streaming positions.
export interface Shot {
  table: TableId;
  mode?: PoolMode;
  assignment?: Assignment;
  revision: number;
  shooter: string;
  next: string;
  name: string;
  count: number;
  layout: (number[] | null)[];
  angle: number;
  speed: number;
  side?: number;
  top?: number;
  orientations?: number[];
}

const inBounds = (x:number,y:number) => x >= radius && x <= length-radius && y >= radius && y <= width-radius;
const inPocket = (x:number,y:number) => pockets.some(p => (p.x-x)**2 + (p.y-y)**2 < pocketRadius**2);
const groupOf = (id:number):Group => id < 8 ? 'solid' : 'stripe';

export class PoolTable implements MotionEvents {
  balls: Ball[];
  last?: Shot;
  winner = '';
  loser = '';
  assignment?: Assignment;
  turn = '';
  passed = false;
  foul = '';
  moving = false;
  private first = 0;
  private required = 1;
  private firstPot = 0;
  private ownPot = false;
  private rail = false;
  private sunk = 0;
  private remainder = 0;
  private steps = 0;
  private silent = false;
  sound?: (power:number, pocket:boolean) => void;

  constructor(readonly id: TableId, public mode: PoolMode = 9) {
    this.balls = rack(mode);
  }

  get over() { return !!(this.winner || this.loser); }
  get target() {
    const mask = this.contacts(this.turn);
    return this.balls.findIndex((b,i) => !b.out && i > 0 && !!(mask & (1 << i)));
  }

  // Rebind the departed player's group on the next shot. The survivor keeps
  // their original balls, even if the missing player made the first pot.
  private assignmentFor(player: string, opponent?: string): Assignment | undefined {
    const a = this.assignment;
    if (!a || !opponent || a.player === player || a.player === opponent) return a;
    const survivor = [this.last?.shooter, this.last?.next].find(id => id === player || id === opponent);
    return {player: survivor ?? player, group: a.group === 'solid' ? 'stripe' : 'solid'};
  }

  groupFor(player: string, opponent?: string) {
    const a = this.assignmentFor(player, opponent);
    if (!a) return;
    if (a.player === player) return a.group;
    return a.group === 'solid' ? 'stripe' : 'solid';
  }

  // A mask of the legal first contacts, captured BEFORE the balls move.
  // Potting the last coloured ball and the eight together is not a legal win.
  private contacts(player: string, opponent?: string) {
    if (this.mode === 9) return 1 << this.balls.findIndex((b,i) => i > 0 && !b.out);
    const group = this.groupFor(player, opponent);
    let mask = 0;
    for (let i = 1; i < 16; i++) {
      if (i !== 8 && !this.balls[i].out && (!group || groupOf(i) === group)) mask |= 1 << i;
    }
    return mask || 1 << 8;
  }

  canHit(id: number, player = this.turn, opponent?: string) {
    return !!(this.contacts(player, opponent) & (1 << id));
  }

  canPlace(x:number,y:number) {
    return inBounds(x,y) && !inPocket(x,y) && this.balls.every((b,i) =>
      !i || b.out || (b.x-x)**2 + (b.y-y)**2 >= (2*radius)**2);
  }

  makeShot(shooter:string, next:string, name:string, angle:number, speed:number, side=0, top=0):Shot {
    return {
      table:this.id, revision:(this.last?.revision ?? 0)+1, shooter, next, name,
      mode:this.mode, assignment:this.assignmentFor(shooter, next),
      count:this.over ? 0 : (this.last?.count ?? 0)+1,
      layout:this.balls.map(b => b.out ? null : [b.x,b.y]), angle, speed, side, top,
      orientations: this.balls.flatMap(b => b.orientation.toArray()),
    };
  }

  newRack(mode: PoolMode, player: string, name: string): Shot {
    return {...this.makeShot(player, player, name, 0, 1), mode, count: 0, layout: [], assignment: undefined, orientations: undefined};
  }

  apply(s:Shot, elapsed=0) {
    if (!s || s.table !== this.id || !Number.isSafeInteger(s.revision) || s.revision < 1 ||
        typeof s.shooter !== 'string' || !s.shooter || typeof s.next !== 'string' ||
        typeof s.name !== 'string' || s.name.length > 100 || !Number.isSafeInteger(s.count) ||
        s.count < 0 || !Number.isFinite(s.angle) || !Number.isFinite(s.speed) ||
        s.speed < .1 || s.speed > maxBallSpeed || !Number.isFinite(s.side ?? 0) ||
        !Number.isFinite(s.top ?? 0) || Math.hypot(s.side ?? 0,s.top ?? 0) > tipLimit + 1e-6) return false;
    if (this.last && (s.revision < this.last.revision ||
        (s.revision === this.last.revision && s.shooter <= this.last.shooter))) return false;
    const mode = s.mode ?? 9;
    if (mode !== 9 && mode !== 8) return false;
    if (s.assignment !== undefined && (mode !== 8 || !s.assignment ||
        typeof s.assignment.player !== 'string' || !s.assignment.player ||
        !['solid','stripe'].includes(s.assignment.group))) return false;
    if (!s.count) {
      this.balls = rack(mode);
    } else {
      if (!Array.isArray(s.layout) || s.layout.length !== (mode === 8 ? 16 : 10) || !s.layout[0] || !s.layout[mode] ||
          !s.layout.every(p => p === null || (Array.isArray(p) && p.length === 2 &&
            p.every(Number.isFinite) && inBounds(p[0],p[1])))) return false;
      const poses = s.orientations;
      if (poses && (!Array.isArray(poses) || poses.length !== 4 * s.layout.length ||
          !poses.every(v => Number.isFinite(v) && Math.abs(v) <= 1.00001))) return false;
      const next = s.layout.map(p => p ? ball(p[0],p[1]) : {...ball(0,0),out:true});
      for (let i = 0; i < next.length; i++) {
        if (poses && Math.abs(next[i].orientation.fromArray(poses, i * 4).lengthSq() - 1) > .0001) return false;
        if (next[i].out) continue;
        for (let j = 0; j < i; j++) {
          if (!next[j].out && Math.hypot(next[i].x-next[j].x,next[i].y-next[j].y) < 2*radius - .00001) return false;
        }
      }
      this.balls = next;
    }
    this.mode = mode;
    this.assignment = s.count ? s.assignment : undefined;
    this.last = s;
    this.winner = this.loser = this.foul = '';
    this.turn = s.shooter;
    this.passed = false;
    this.required = this.contacts(s.shooter);
    this.first = this.firstPot = this.sunk = this.steps = this.remainder = 0;
    this.ownPot = false;
    this.rail = false;
    this.moving = !!s.count;
    if (this.moving) {
      strike(this.balls[0], s.angle, s.speed, s.side ?? 0, s.top ?? 0);
      if (!elapsed) this.sound?.(s.speed,false);
      else this.advance(elapsed,true);
    }
    return true;
  }

  get elapsed() { return this.steps*tick; }
  get breaking() { return this.last?.count === 1 && !this.first; }

  contact(a: number, b: number, impulse: number) {
    if (b < 0) {
      if (this.first) this.rail = true;
    } else if (!this.first && (a === 0 || b === 0)) {
      this.first = a || b;
    }
    if (!this.silent && impulse > .18) this.sound?.(b < 0 ? impulse * .38 : impulse, false);
  }

  pocket(id: number, hole: number) {
    const b = this.balls[id];
    b.droppedAt = this.elapsed;
    b.hole = hole;
    if (id) {
      this.sunk++;
      if (id !== 8 && !this.firstPot) this.firstPot = id;
      if (this.required & (1 << id)) this.ownPot = true;
    }
    if (!this.silent) this.sound?.(1, true);
  }

  advance(seconds:number, silent=false) {
    if (!this.moving || !(seconds > 0) || !Number.isFinite(seconds)) return;
    this.silent = silent;
    this.remainder += seconds;
    while (this.remainder + 1e-10 >= tick && this.moving) {
      this.remainder -= tick;
      this.steps++;
      const moving = stepBalls(this.balls, this);
      if ((!moving && this.balls.every(b => !b.out || this.elapsed - b.droppedAt > .18)) ||
          this.steps >= 15 / tick) this.settle();
    }
    this.silent = false;
  }

  private settle() {
    this.moving=false;
    const shot=this.last!;
    for (const b of this.balls) {
      b.vx=b.vy=b.rollX=b.rollY=b.spin=0;
      if (b.out) continue;
      b.x=Math.max(radius,Math.min(length-radius,b.x));
      b.y=Math.max(radius,Math.min(width-radius,b.y));
    }
    const legal = this.required & (1 << this.first);
    this.foul = this.balls[0].out ? 'Bola putih masuk' :
      !this.first ? 'Tidak mengenai bola' :
      !legal ? (this.mode === 9 ? 'Harus kena bola '+Math.log2(this.required)+' dulu' : 'Salah bola pertama') :
      !this.rail && !this.sunk ? 'Belum kena ban setelah kontak' : '';
    let retain = !!this.sunk;
    const name = shot.name || 'Pemain';
    if (this.mode === 8) {
      const breaking = shot.count === 1;
      if (this.balls[8].out) {
        if (breaking) this.respot(8);
        else if (!this.foul && this.required === (1 << 8)) this.winner = name;
        else {
          this.loser = name;
          this.foul ||= 'Bola 8 masuk terlalu awal';
        }
      }
      if (!breaking && this.firstPot && !this.foul && !this.assignment) {
        this.assignment = {player: shot.shooter, group: groupOf(this.firstPot)};
      }
      retain = breaking ? !!this.sunk : this.ownPot;
    } else if (this.balls[9].out) {
      if (this.foul) this.respot(9);
      else this.winner = name;
    }
    this.passed = !retain || !!this.foul;
    this.turn = this.passed ? shot.next : shot.shooter;
    if (this.foul && !this.over) this.respot(0);
  }

  private respot(id:number) {
    this.balls[id].out = true;
    for (let row=0; row<5; row++) {
      const y = width/2 + [0,1,-1,2,-2][row]*.061;
      for (let i=0; i<24; i++) {
        const x=length*(id ? .75 : .25) + (id ? -1 : 1)*i*.061;
        if (this.canPlace(x,y)) {
          this.balls[id]=ball(x,y);
          return;
        }
      }
    }
  }
}

// Keep table ids 1–4 on L2 compatible with earlier Realtime clients.
export const poolTables = Array.from({length: 12}, (_, i) =>
  new PoolTable((i + 1) as TableId, i % 4 === 1 || i % 4 === 2 ? 8 : 9));
