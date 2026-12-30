import { length, width, radius, traceRails, newContact, impactTime, ball as cueBall, cushion, type Ball } from '../../../lab3d/forklikMotion';

// All distances are metres in the simulation's X/Y plane (X/Z in the renderer).
export function railDistance(x: number, y: number, dx: number, dy: number) {
  const tx = dx ? ((dx > 0 ? length - radius : radius) - x) / dx : Infinity;
  const ty = dy ? ((dy > 0 ? width - radius : radius) - y) / dy : Infinity;
  return Math.min(tx, ty);
}

export function predictContact(balls: Ball[], angle: number, side = 0) {
  const { x, y } = balls[0];
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const rail = newContact();
  traceRails(x,y,dx,dy,length + width, rail);
  let distance = rail.time, ball = 0;
  for (let i = 1; i < balls.length; i++) {
    const b = balls[i];
    if (b.out) continue;
    const t = impactTime(x - b.x, y - b.y, dx, dy, 2 * radius);
    if (t < distance) {
      distance = t;
      ball = i;
    }
  }
  const pocket = !ball && rail.hole !== -1;
  const cx = x + dx * distance, cy = y + dy * distance;
  // Equal masses: transfer the normal component and keep the tangent.
  const nx = ball ? (balls[ball].x - cx) / (2 * radius) : 0;
  const ny = ball ? (balls[ball].y - cy) / (2 * radius) : 0;
  const impulse = dx * nx + dy * ny;
  const rebound = cueBall(cx, cy);
  rebound.vx = dx; rebound.vy = dy; rebound.spin = 2.5 * side;
  if (!ball && !pocket) cushion(rebound, rail.nx, rail.ny);
  const vx = ball ? dx - impulse * nx : rebound.vx;
  const vy = ball ? dy - impulse * ny : rebound.vy;
  return { cx, cy, ball, pocket, nx, ny, impulse, vx, vy };
}
