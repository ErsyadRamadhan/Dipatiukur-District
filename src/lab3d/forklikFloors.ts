import layout from './forklikLayout.json';
import { COURTYARD_UPPER_Y, DIPATI_UKUR_SHIFT_X, PLAYER_EYE_HEIGHT } from './labLayout';

export type ForklikFloor = 1 | 2 | 3 | 4;
export const floors = [1, 2, 3, 4] as const;
export const west = -22.75 + DIPATI_UKUR_SHIFT_X, north = -85.1;
export const {shaft} = layout;
export const floorY = (level: ForklikFloor) => COURTYARD_UPPER_Y + layout.levels[level - 1];
export const poolBase = floorY(2);
export const inForklik = (x: number, z: number) =>
  x >= west && x <= west + 14 && z >= north && z <= north + 13.6;
export function landingAt(eyeY: number): ForklikFloor | undefined {
  for (const f of floors) {
    if (Math.abs(eyeY - PLAYER_EYE_HEIGHT - floorY(f)) < (f === 1 ? .36 : .32)) return f;
  }
}
export function closestFloor(eyeY: number): ForklikFloor {
  for (const f of [4, 3, 2] as const) {
    if (eyeY - PLAYER_EYE_HEIGHT >= (floorY(f) + floorY((f-1) as ForklikFloor)) / 2) return f;
  }
  return 1;
}
