import { Quaternion, Vector3 } from 'three';

export const length = 2.66, width = 1.41, radius = .0286;
export const pockets = [0, width].flatMap(y => [0, length / 2, length].map(x => ({x, y})));
export const pocketRadius = .066, jaw = .064, tick = 1 / 240;
export const tipLimit = .46, maxBallSpeed = 8;
const slideDrag = .205 * 9.81, rollDrag = .023 * 9.81;
const diameter = radius * 2;
const axis = new Vector3(), rotation = new Quaternion();

// Metres, seconds. rollX/Y are angular velocities multiplied by R, expressed
// as the velocity of the centre at pure roll. spin is the speed at the equator.
export function ball(x: number, y: number) {
  return {x, y, vx: 0, vy: 0, rollX: 0, rollY: 0, spin: 0, out: false,
    orientation: new Quaternion(), droppedAt: -1, hole: -1};
}
export type Ball = ReturnType<typeof ball>;

export function strike(b: Ball, angle: number, speed: number, side: number, top: number) {
  b.vx = Math.cos(angle) * speed;
  b.vy = Math.sin(angle) * speed;
  // I = 2/5 mR². An off-centre impulse changes both translation and spin.
  b.rollX = 2.5 * top * b.vx;
  b.rollY = 2.5 * top * b.vy;
  b.spin = 2.5 * side * speed;
}

function cloth(b: Ball) {
  const sx = b.vx - b.rollX, sy = b.vy - b.rollY;
  const slip = Math.sqrt(sx * sx + sy * sy);
  const slideTime = Math.min(tick, slip / (3.5 * slideDrag));
  if (slip > 0) {
    const f = slideDrag * slideTime / slip;
    b.vx -= sx * f;
    b.vy -= sy * f;
    b.rollX += 2.5 * sx * f;
    b.rollY += 2.5 * sy * f;
  }
  // Use the remainder of this very tick for rolling, never overshooting zero.
  if (slideTime < tick) {
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    const k = v > 0 ? Math.max(0, 1 - rollDrag * (tick - slideTime) / v) : 0;
    b.vx = b.rollX = k ? b.vx * k : 0;
    b.vy = b.rollY = k ? b.vy * k : 0;
  }
  b.spin = Math.sign(b.spin) * Math.max(0, Math.abs(b.spin) - .35 * tick);
  const omega = axis.set(b.rollY, b.spin, -b.rollX).length();
  if (omega) b.orientation.premultiply(rotation.setFromAxisAngle(axis.multiplyScalar(1 / omega), omega * tick / radius));
  return !!(b.vx || b.vy || b.rollX || b.rollY);
}

// Swept circle intersection. Relative velocity may be a unit aiming ray or m/s.
export function impactTime(x: number, y: number, vx: number, vy: number, r: number) {
  const approach = x * vx + y * vy;
  if (approach >= -1e-10) return Infinity;
  const vv = vx * vx + vy * vy;
  const det = approach * approach - vv * (x * x + y * y - r * r);
  if (det <= 0) return Infinity;
  return Math.max(0, (-approach - Math.sqrt(det)) / vv);
}

export function newContact() {
  return {time: Infinity, nx: 0, ny: 0, hole: -1};
}
type Contact = ReturnType<typeof newContact>;

// Flat rail faces stop at the mouths. Sweep against their rounded ends so
// a thin cut can rattle out instead of dropping through the cushion.
export function traceRails(x: number, y: number, vx: number, vy: number, max: number, c: Contact) {
  c.time = Infinity;
  c.hole = -1;
  const tx = vx ? ((vx > 0 ? length - radius : radius) - x) / vx : Infinity;
  const ty = vy ? ((vy > 0 ? width - radius : radius) - y) / vy : Infinity;
  const ax = x + ty * vx, ay = y + tx * vy;
  if (tx <= max && ay >= jaw && ay <= width - jaw) {
    c.time = Math.max(0, tx); c.nx = -Math.sign(vx); c.ny = 0;
  }
  if (ty <= max && ty < c.time && ax >= jaw && ax <= length - jaw && Math.abs(ax - length / 2) >= jaw) {
    c.time = Math.max(0, ty); c.nx = 0; c.ny = -Math.sign(vy);
  }
  for (let i = 0; i < pockets.length; i++) {
    const p = pockets[i], dx = x - p.x, dy = y - p.y;
    if (Math.abs(dx) > .1 + Math.abs(vx) * max || Math.abs(dy) > .1 + Math.abs(vy) * max) continue;
    const side = p.x === length / 2;
    const r = side ? .043 : .05;
    const drop = dx * dx + dy * dy < r * r ? 0 : impactTime(dx, dy, vx, vy, r);
    if (drop <= max && drop < c.time) {
      c.time = drop; c.hole = i; c.nx = c.ny = 0;
    }
    for (let k = 0; k < 2; k++) {
      const ox = dx - (k === 0 ? (p.x === length ? -jaw : jaw) : side ? -jaw : 0);
      const oy = dy - (k === 1 && !side ? (p.y ? -jaw : jaw) : 0);
      const t = impactTime(ox, oy, vx, vy, radius);
      if (t <= max && t < c.time) {
        c.time = t; c.hole = -1;
        c.nx = (ox + t * vx) / radius; c.ny = (oy + t * vy) / radius;
      }
    }
  }
}

const limit = (v: number, cap: number) => Math.max(-cap, Math.min(cap, v));
export function cushion(b: Ball, nx: number, ny: number) {
  const approach = -(b.vx * nx + b.vy * ny);
  if (approach <= 0) return 0;
  const normal = (1.84 - Math.min(.12, approach * .023)) * approach;
  const rub = limit((b.vx * ny - b.vy * nx - b.spin) / 3.5, normal * .15);
  b.vx += normal * nx - rub * ny;
  b.vy += normal * ny + rub * nx;
  b.spin += 2.5 * rub;
  return approach;
}

export function collide(a: Ball, b: Ball, nx: number, ny: number) {
  const vx = a.vx - b.vx, vy = a.vy - b.vy;
  const normal = (vx * nx + vy * ny) * .978;
  if (normal <= 0) return 0;
  const rub = limit((vx * ny - vy * nx + a.spin + b.spin) / 7, .035 * normal);
  const ix = nx * normal + rub * ny, iy = ny * normal - rub * nx;
  a.vx -= ix; a.vy -= iy;
  b.vx += ix; b.vy += iy;
  a.spin -= 2.5 * rub;
  b.spin -= 2.5 * rub;
  return normal;
}

function splitRack(balls: Ball[]) {
  // Only during the opening impact: resolve the compression wave across
  // touching balls before returning to free flight and pairwise contacts.
  const n = balls.length;
  const dx = new Float64Array(n), dy = new Float64Array(n);
  const ax = new Float64Array(n), ay = new Float64Array(n);
  // A 12 µs microstep on a contact spring (k/m and c/m in SI units).
  // Only virtual deflections are integrated, so no extra game time elapses.
  const h = .000012;
  for (let k = 0; k < 72; k++) {
    ax.fill(0);
    ay.fill(0);
    for (let i=0; i<n; i++) {
      const a = balls[i];
      if (a.out) continue;
      for (let j=i+1; j<n; j++) {
        const b = balls[j];
        if (b.out) continue;
        const x = b.x - a.x + dx[j] - dx[i], y = b.y - a.y + dy[j] - dy[i];
        const d2 = x*x + y*y;
        if (d2 >= diameter*diameter || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const closing = ((a.vx-b.vx)*x + (a.vy-b.vy)*y)/d;
        const force = Math.max(0, 8e7 * (diameter-d) + 175 * closing) / d;
        ax[i] -= x*force; ay[i] -= y*force;
        ax[j] += x*force; ay[j] += y*force;
      }
    }
    for (let i=0; i<n; i++) {
      const a = balls[i];
      a.vx += h * ax[i]; a.vy += h * ay[i];
      dx[i] += h * a.vx; dy[i] += h * a.vy;
    }
  }
}

export interface MotionEvents {
  readonly breaking?: boolean;
  contact(a: number, b: number, impact: number): void;
  pocket(id: number, hole: number): void;
}

const rail = newContact();
export function stepBalls(balls: Ball[], events: MotionEvents) {
  let left = tick;
  // Resolve contacts in time order, including secondary impacts in a tight rack.
  // Bound the work even for degenerate layouts sent by a peer.
  for (let event = 0; left > 1e-10 && event < 48; event++) {
    let time = left, first = -1, other = -1, hole = -1, nx = 0, ny = 0;
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.out || !(a.vx || a.vy)) continue;
      traceRails(a.x, a.y, a.vx, a.vy, time, rail);
      if (rail.time <= time) {
        time = rail.time; first = i; other = -1; hole = rail.hole; nx = rail.nx; ny = rail.ny;
      }
      for (let j = 0; j < balls.length; j++) {
        const b = balls[j];
        if (b.out || j === i || (j < i && (b.vx || b.vy))) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const vx = b.vx - a.vx, vy = b.vy - a.vy;
        if (Math.abs(dx) > diameter + Math.abs(vx) * time || Math.abs(dy) > diameter + Math.abs(vy) * time) continue;
        const t = impactTime(dx, dy, vx, vy, diameter);
        if (t < time) {
          time = t; first = i; other = j; hole = -1;
          const d = Math.hypot(dx + vx * t, dy + vy * t) || diameter;
          nx = (dx + vx * t) / d; ny = (dy + vy * t) / d;
        }
      }
    }
    for (const b of balls) if (!b.out) {
      b.x += b.vx * time;
      b.y += b.vy * time;
    }
    left -= time;
    if (first === -1) break;
    const a = balls[first];
    if (hole !== -1) {
      a.out = true;
      events.pocket(first, hole);
    } else if (first === 0 && other > 0 && events.breaking) {
      const impact = a.vx * nx + a.vy * ny;
      splitRack(balls);
      events.contact(first, other, impact);
    } else {
      const force = other < 0 ? cushion(a, nx, ny) : collide(a, balls[other], nx, ny);
      if (force > 0) events.contact(first, other, force);
    }
  }
  let moving = false;
  for (const b of balls) {
    if (!b.out && (b.vx || b.vy || b.rollX || b.rollY || b.spin) && cloth(b)) moving = true;
  }
  return moving;
}
