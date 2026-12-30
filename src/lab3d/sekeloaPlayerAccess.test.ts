import { describe, expect, it } from 'vitest';
import { BANDUNG_CITY_COLLIDERS, BANDUNG_NODES } from './BandungRoadNetwork';
import {
  lowerStreetOffset, lowerStreetPoint, lowerStreetStation, MARTABAK_LIMIT_M,
  MARTABAK_WAYPOINT, SEKELOA_LANE_YAW,
} from './sekeloaLowerStreet';
import { brakeAtMartabak, limitSekeloaPlayer, playerWaypoint, sekeloaClearance } from './sekeloaPlayerAccess';

describe('Sekeloa • Martabak MM', () => {
  const yaw = SEKELOA_LANE_YAW;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);

  it('keeps the shop accessible and stops walkers on the road and both shoulders', () => {
    for (const offset of [-5, -3, 0, 3, 5]) {
      const shop = lowerStreetPoint(18, offset);
      expect(limitSekeloaPlayer(shop.x, shop.z, .28)).toBeUndefined();
      const beyond = lowerStreetPoint(MARTABAK_LIMIT_M + 2, offset);
      const pos = limitSekeloaPlayer(beyond.x, beyond.z, .28)!;
      expect(lowerStreetStation(pos.x, pos.z) + .28).toBeCloseTo(MARTABAK_LIMIT_M);
      expect(lowerStreetOffset(pos.x, pos.z)).toBeCloseTo(offset);
    }
  });

  it('uses the rotated damaged footprint and preserves motion along the edge after a push', () => {
    expect(sekeloaClearance(yaw, .9, 2.2, -.2 * fx, -.2 * fz)).toBeCloseTo(2);
    expect(sekeloaClearance(yaw + Math.PI / 2, .9, 2.2)).toBeCloseTo(.9);
    const p = lowerStreetPoint(25, 2);
    const driver = { yaw, speed: 11, lateralVel: -1 };
    const pos = limitSekeloaPlayer(p.x, p.z, 2, driver)!;
    expect(lowerStreetStation(pos.x, pos.z)).toBeCloseTo(MARTABAK_LIMIT_M - 2);
    expect(driver.speed).toBeCloseTo(0);
    expect(driver.lateralVel).toBe(-1);
  });

  it.each([30, 60, 120])('slows a driver at %i FPS and releases when backing out', fps => {
    const dt = 1 / fps;
    const nose = 2.25;
    const driver = { yaw, speed: 12 };
    let p = lowerStreetPoint(6, -1.5);
    let first = 0;
    for (let i = 0; i < 4 * fps; i++) {
      const speed = driver.speed;
      driver.speed += 3 * dt;
      const travel = dt * (speed + driver.speed) / 2;
      const step = { dx: fx * travel, dz: fz * travel, isBraking: false, speedKmh: 43, boosting: true };
      if (brakeAtMartabak(p.x, p.z, driver, nose, step, dt) && !first) {
        first = lowerStreetStation(p.x, p.z);
        expect(step.isBraking).toBe(true);
        expect(step.boosting).toBe(false);
      }
      expect(step.dx * fx + step.dz * fz).toBeGreaterThanOrEqual(-1e-8);
      p.x += step.dx;
      p.z += step.dz;
      p = limitSekeloaPlayer(p.x, p.z, nose, driver) ?? p;
      expect(lowerStreetStation(p.x, p.z) + nose).toBeLessThanOrEqual(MARTABAK_LIMIT_M + 1e-8);
    }
    expect(first).toBeGreaterThan(6);
    expect(first).toBeLessThan(14);
    expect(lowerStreetStation(p.x, p.z) + nose).toBeCloseTo(MARTABAK_LIMIT_M, 3);
    expect(driver.speed).toBeCloseTo(0, 3);
    driver.speed = -2;
    const step = { dx: -fx * 2 * dt, dz: -fz * 2 * dt, speedKmh: 7, isBraking: false, boosting: false };
    expect(brakeAtMartabak(p.x, p.z, driver, nose, step, dt)).toBe(false);
    expect(driver.speed).toBe(-2);
  });

  it('does not add any solid across the road and leaves other districts alone', () => {
    const shells = BANDUNG_CITY_COLLIDERS.filter(c => c.id.startsWith('col-sekeloa-mm-'));
    expect(shells.length).toBeGreaterThan(0);
    for (const c of shells) {
      for (const x of [c.minX, c.maxX]) for (const z of [c.minZ, c.maxZ]) {
        expect(Math.abs(lowerStreetOffset(x, z)), c.id).toBeGreaterThan(3.1);
      }
    }
    const du = BANDUNG_NODES.DU_SEKELOA;
    expect(limitSekeloaPlayer(du.x, du.z, 2.2)).toBeUndefined();
    const side = lowerStreetPoint(47, 17);
    expect(limitSekeloaPlayer(side.x, side.z, 2)).toBeUndefined();
  });

  it('keeps player GPS destinations on the playable side of the limit', () => {
    for (const node of [BANDUNG_NODES.SEKELOA_END, BANDUNG_NODES.SEKELOA_RSGM, BANDUNG_NODES.KUBANG_VII]) {
      expect(playerWaypoint({ ...node, label: 'pin' })).toBe(MARTABAK_WAYPOINT);
    }
    const target = { ...lowerStreetPoint(18, -1), label: 'pin' };
    expect(playerWaypoint(target)).toBe(target);
  });
});
