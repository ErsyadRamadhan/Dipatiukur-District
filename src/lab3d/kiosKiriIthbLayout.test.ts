import { describe, expect, it } from 'vitest';
import { queryBandungCollidersNear } from './BandungRoadNetwork';
import { ITHB_KIOSKS, ITHB_NORTH_ROW } from './kiosKiriIthbLayout';

function blockersAt(across: number, along: number) {
  const cos = Math.cos(ITHB_NORTH_ROW.yaw);
  const sin = Math.sin(ITHB_NORTH_ROW.yaw);
  const zLocal = ITHB_KIOSKS.z - along * ITHB_KIOSKS.widthScale;
  const x = ITHB_NORTH_ROW.x + across * cos + zLocal * sin;
  const z = ITHB_NORTH_ROW.z - across * sin + zLocal * cos;
  return queryBandungCollidersNear(x, z).filter(
    (box) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ,
  );
}

describe('kiosks beside ITHB', () => {
  it('keeps space to pass along the sidewalk even at existing trees', () => {
    for (let along = -10.5; along <= 10.5; along += 0.5) {
      expect(blockersAt(0.6, along).filter((box) => box.id.startsWith('col-ithb-kiosks-'))).toHaveLength(0);
      expect([-0.35, 0.15, 0.6, 1.05].some((across) => blockersAt(across, along).length === 0), String(along)).toBe(true);
    }
  });

  it('blocks the Warteg display and closed shutters while allowing access to Warkop', () => {
    expect(blockersAt(-1.5, -2.68).some((box) => box.id.includes('warteg-display'))).toBe(true);
    expect(blockersAt(-4, 1.27).some((box) => box.id.includes('mertua-shutter'))).toBe(true);
    expect(blockersAt(-2.3, 4.2)).toHaveLength(0);
  });
});
