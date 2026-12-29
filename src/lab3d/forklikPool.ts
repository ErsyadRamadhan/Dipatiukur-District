export type TableId = 1 | 2;
export const length = 2.66, width = 1.41, radius = .0286;
export const pockets = [0, width].flatMap(y => [0, length/2, length].map(x => ({x,y})));
export const colors = ['#fff9e8','#ffbf15','#235fc7','#d73827','#773ea7','#ff7520',
  '#148251','#8a2338','#191b21','#ffbf15'];
const tick = 1 / 240;
const pocketRadius = .066;
export type Ball = {x:number; y:number; vx:number; vy:number; out:boolean};
const ball = (x:number,y:number):Ball => ({x,y,vx:0,vy:0,out:false});

function rack() {
  const balls = [ball(length/4,width/2)];
  const order = [1,2,3,4,9,5,6,7,8];
  let index = 0;
  for (let row = 0; row < 5; row++) {
    const count = 3 - Math.abs(2-row);
    for (let i = 0; i < count; i++) {
      balls[order[index++]] = ball(length*.75 + row*radius*1.736, width/2 + (2*i-count+1)*radius*1.002);
    }
  }
  return balls;
}

// Each shot carries its starting layout. Late arrivals can reproduce the shot
// without depending on the delivery of a previous shot or streaming positions.
export interface Shot {
  table: TableId;
  revision: number;
  shooter: string;
  next: string;
  name: string;
  count: number;
  layout: (number[] | null)[];
  angle: number;
  speed: number;
}

const inBounds = (x:number,y:number) => x >= radius && x <= length-radius && y >= radius && y <= width-radius;
const inPocket = (x:number,y:number) => pockets.some(p => (p.x-x)**2 + (p.y-y)**2 < pocketRadius**2);

export class PoolTable {
  balls = rack();
  last?: Shot;
  winner = '';
  turn = '';
  foul = '';
  moving = false;
  private first = 0;
  private required = 1;
  private rail = false;
  private sunk = 0;
  private remainder = 0;
  private steps = 0;
  sound?: (power:number, pocket:boolean) => void;

  constructor(readonly id: TableId) {}

  get target() { return this.balls.findIndex((b,i) => i > 0 && !b.out); }

  canPlace(x:number,y:number) {
    return inBounds(x,y) && !inPocket(x,y) && this.balls.every((b,i) =>
      !i || b.out || (b.x-x)**2 + (b.y-y)**2 >= (2*radius)**2);
  }

  makeShot(shooter:string, next:string, name:string, angle:number, speed:number):Shot {
    return {
      table:this.id, revision:(this.last?.revision ?? 0)+1, shooter, next, name,
      count:this.winner ? 0 : (this.last?.count ?? 0)+1,
      layout:this.balls.map(b => b.out ? null : [b.x,b.y]), angle, speed,
    };
  }

  apply(s:Shot, elapsed=0) {
    if (!s || s.table !== this.id || !Number.isSafeInteger(s.revision) || s.revision < 1 ||
        typeof s.shooter !== 'string' || !s.shooter || typeof s.next !== 'string' ||
        typeof s.name !== 'string' || s.name.length > 100 || !Number.isSafeInteger(s.count) ||
        s.count < 0 || !Number.isFinite(s.angle) || !Number.isFinite(s.speed) ||
        s.speed < .1 || s.speed > 5.5) return false;
    if (this.last && (s.revision < this.last.revision ||
        (s.revision === this.last.revision && s.shooter <= this.last.shooter))) return false;
    if (!s.count) {
      this.balls = rack();
    } else {
      if (!Array.isArray(s.layout) || s.layout.length !== 10 || !s.layout[0] || !s.layout[9] ||
          !s.layout.every(p => p === null || (Array.isArray(p) && p.length === 2 &&
            p.every(Number.isFinite) && inBounds(p[0],p[1])))) return false;
      this.balls = s.layout.map(p => p ? ball(p[0],p[1]) : {...ball(0,0),out:true});
    }
    this.last = s;
    this.winner = this.foul = this.turn = '';
    this.required = this.target;
    this.first = this.sunk = this.steps = this.remainder = 0;
    this.rail = false;
    this.moving = !!s.count;
    if (this.moving) {
      this.balls[0].vx = Math.cos(s.angle)*s.speed;
      this.balls[0].vy = Math.sin(s.angle)*s.speed;
      if (!elapsed) this.sound?.(s.speed,false);
      else this.advance(elapsed,true);
    }
    return true;
  }

  get elapsed() { return this.steps*tick; }

  advance(seconds:number, silent=false) {
    if (!this.moving) return;
    this.remainder += seconds;
    while (this.remainder >= tick && this.moving) {
      this.remainder -= tick;
      this.steps++;
      let moving = false;
      for (const b of this.balls) {
        if (b.out) continue;
        b.x += b.vx*tick;
        b.y += b.vy*tick;
        if (inPocket(b.x,b.y)) {
          b.out = true;
          if (b !== this.balls[0]) this.sunk++;
          if (!silent) this.sound?.(1,true);
          continue;
        }
        if (!inBounds(b.x,b.y)) {
          if (this.first) this.rail = true;
          if (b.x < radius || b.x > length-radius) b.vx *= -.82;
          if (b.y < radius || b.y > width-radius) b.vy *= -.82;
          b.x = Math.max(radius,Math.min(length-radius,b.x));
          b.y = Math.max(radius,Math.min(width-radius,b.y));
        }
        const speed = Math.hypot(b.vx,b.vy);
        if (speed) {
          const friction = Math.max(0,1-tick*(.39 + .16*speed)/speed);
          b.vx *= friction;
          b.vy *= friction;
          if (friction > 0) moving = true;
        }
      }
      for (let i=0; i<9; i++) {
        const a = this.balls[i];
        if (a.out) continue;
        for (let j=i+1; j<10; j++) {
          const b = this.balls[j];
          if (b.out) continue;
          const dx=b.x-a.x, dy=b.y-a.y, distance2=dx*dx+dy*dy;
          if (distance2 >= 4*radius*radius || !distance2) continue;
          const distance=Math.sqrt(distance2), nx=dx/distance, ny=dy/distance;
          const shift=(2*radius-distance)/2;
          a.x-=nx*shift;
          a.y-=ny*shift;
          b.x+=nx*shift;
          b.y+=ny*shift;
          const impulse=((a.vx-b.vx)*nx+(a.vy-b.vy)*ny)*.984;
          if (impulse <= 0) continue;
          if (!i && !this.first) this.first=j;
          a.vx-=nx*impulse;
          a.vy-=ny*impulse;
          b.vx+=nx*impulse;
          b.vy+=ny*impulse;
          if (!silent && impulse > .18) this.sound?.(impulse,false);
        }
      }
      if (!moving || this.steps >= 3600) this.settle();
    }
  }

  private settle() {
    this.moving=false;
    const shot=this.last!;
    for (const b of this.balls) {
      b.vx=b.vy=0;
      b.x=Math.max(radius,Math.min(length-radius,b.x));
      b.y=Math.max(radius,Math.min(width-radius,b.y));
    }
    this.foul = this.balls[0].out ? 'Bola putih masuk' :
      this.first !== this.required ? 'Harus kena bola '+this.required+' dulu' :
      !this.rail && !this.sunk ? 'Belum kena ban setelah kontak' : '';
    if (!this.foul && this.balls[9].out) this.winner=shot.name || 'Pemain';
    this.turn = this.sunk && !this.foul ? shot.shooter : shot.next;
    if (this.foul) {
      // Respot the nine on a foul. Ball in hand is available to the next shooter.
      this.balls[0].out=true;
      for (const id of [9,0]) {
        if (!this.balls[id].out) continue;
        for (let i=0; i<24; i++) {
          const x=length*(id ? .75 : .25) + (id ? -1 : 1)*i*.061;
          if (this.canPlace(x,width/2)) {
            this.balls[id]=ball(x,width/2);
            break;
          }
        }
      }
    }
  }
}

export const poolTables = [new PoolTable(1), new PoolTable(2)];
