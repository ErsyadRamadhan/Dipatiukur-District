import { expect, it } from 'vitest';
import { ithbPoint } from './ithbFrontage';
import { getCourtyardGroundY, resolvePlayerMovement } from './labLayout';

it.each([
  ['Indomaret',15.5,6.3], ['Salon',29.1,5.65], ['Vilour',36,4.83],
  ['Gokil',46,6.1], ['Apotek',50,6.1], ['Makaroni',53,5.85], ['Neo',96,6],
] as const)('walks from the street to %s and stops at the facade', (_,a,depth) => {
  let p = ithbPoint(0,a);
  for (let i=1; i<=80; i++) {
    const t=ithbPoint(i/10,a);
    p=resolvePlayerMovement(p.x,p.z,t.x,t.z,undefined,undefined,false,undefined,getCourtyardGroundY(p.x,p.z));
    if (i/10<=depth) expect(Math.hypot(t.x-p.x,t.z-p.z),String(i)).toBeLessThan(.01);
  }
  const behind=ithbPoint(8,a);
  expect(Math.hypot(behind.x-p.x,behind.z-p.z)).toBeGreaterThan(1);
});
