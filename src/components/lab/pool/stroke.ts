import { maxBallSpeed } from '../../../lab3d/forklikMotion';

const clamp = (v: number) => Math.max(0, Math.min(1, v));

// Pointer displacement is measured along the projected cue, in fractions of
// one full backswing. A slow return lets the player put the cue down safely.
export class Pull {
  amount = 0;
  private peak = 0;
  private peakTime = 0;
  cancelled = false;

  constructor(private readonly started: number, private readonly control: 'cue' | 'rail' = 'cue') {}

  move(distance: number, now: number) {
    if (this.cancelled) return 0;
    this.amount = clamp(distance);
    // The power rail is a release-to-shoot control. Returning to its stop
    // cancels even a fast drag, including any bounce before pointer-up.
    if (this.control === 'rail') {
      if (distance < -.045 || (this.peak >= .045 && distance <= .012)) {
        this.amount = 0;
        this.cancelled = true;
      }
      this.peak = Math.max(this.peak, this.amount);
      return 0;
    }
    if (this.amount >= this.peak) {
      this.peak = this.amount;
      this.peakTime = now;
    }
    const forward = this.peak - this.amount;
    const rate = forward / Math.max(.045, (now - this.peakTime) / 1000);
    if (forward > .11 && this.amount < .12 && rate > 1.45) {
      // Active forward strokes combine backswing length and delivery speed.
      return clamp(this.peak * .83 + Math.min(.22, rate * .032));
    }
    return 0;
  }

  hold(now: number) {
    this.amount = clamp((now - this.started - 95) / 1250);
  }

  release() {
    return this.amount >= .045 ? this.amount : 0;
  }
}

// Constant-acceleration forward swing. A 540 g effective cue transfers a
// strike to a 170 g ball. A displaced tip uses some of the impulse for spin.
export function delivery(input: number, draw: number, side: number, top: number, tilt: number) {
  const reach = .012 + .245 * clamp(draw);
  const power = clamp(input);
  // Reserve the end of the stroke for a break without losing soft-shot control.
  const tipSpeed = .12 + 4.08 * power ** 1.15 + 2 * power ** 5;
  const duration = 2000 * reach / tipSpeed;
  const speed = Math.cos(tilt) * 1.72 * tipSpeed / (1 + .17/.54 + 2.5 * (side*side + top*top));
  return {reach, duration, speed: Math.max(.1, Math.min(maxBallSpeed, speed))};
}
