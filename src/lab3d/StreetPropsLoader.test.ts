import { describe, expect, it } from 'vitest';
import {
  STREET_PROP_SPECS,
  buildDipatiUkurStreetPropPlacements,
  buildDipatiUkurStreetProps,
  type StreetPropKind,
} from './StreetPropsLoader';
import { DIPATI_UKUR_SHIFT_X } from './labLayout';

async function inspectGlbOnDisk(publicRelUrl: string): Promise<{ size: number; nodeNames: string[] }> {
  const fsMod = (await import(/* @vite-ignore */ 'node:' + 'fs')) as {
    existsSync: (p: string) => boolean;
    statSync: (p: string) => { size: number };
    readFileSync: (p: string) => Uint8Array;
  };
  const pathMod = (await import(/* @vite-ignore */ 'node:' + 'path')) as {
    resolve: (...p: string[]) => string;
  };
  const proc = (globalThis as unknown as { process: { cwd: () => string } }).process;
  const absPath = pathMod.resolve(proc.cwd(), 'public', publicRelUrl.replace(/^\//, ''));
  expect(fsMod.existsSync(absPath), `GLB must exist at ${absPath}`).toBe(true);
  const size = fsMod.statSync(absPath).size;
  const raw = fsMod.readFileSync(absPath);
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const magic = String.fromCharCode(raw[0], raw[1], raw[2], raw[3]);
  expect(magic).toBe('glTF');
  const jsonLen = view.getUint32(12, true);
  const jsonText = new TextDecoder().decode(raw.subarray(20, 20 + jsonLen));
  const json = JSON.parse(jsonText) as { nodes?: Array<{ name?: string }> };
  return {
    size,
    nodeNames: (json.nodes ?? []).map((n) => n.name ?? ''),
  };
}

describe('StreetPropsLoader (CC0 compressed GLB street props)', () => {
  it('stores all 5 WebP+Meshopt compressed GLB kits under public/models/street/ with expected prefixes and compact sizes', async () => {
    const seenUrls = new Set<string>();
    for (const [kind, spec] of Object.entries(STREET_PROP_SPECS) as Array<
      [StreetPropKind, (typeof STREET_PROP_SPECS)[StreetPropKind]]
    >) {
      const { size, nodeNames } = await inspectGlbOnDisk(spec.url);
      // Every compressed GLB must stay lightweight (< 800 KB) for fast browser loading
      expect(size, `${kind} GLB must stay under 800 KB`).toBeLessThan(800 * 1024);

      const matchingNodes = nodeNames.filter((n) => n.startsWith(spec.nodePrefix));
      expect(
        matchingNodes.length,
        `${kind} must match nodes starting with ${spec.nodePrefix}`
      ).toBeGreaterThan(0);

      seenUrls.add(spec.url);
    }
    expect(seenUrls.size).toBe(5);
  });

  it('places all street props strictly on sidewalks/facades (clear of Jl. Dipati Ukur asphalt lanes) and disposes cleanly', async () => {
    const placements = buildDipatiUkurStreetPropPlacements(1.26, DIPATI_UKUR_SHIFT_X);
    expect(placements.length).toBeGreaterThanOrEqual(45);

    // Jl. Dipati Ukur straight asphalt lane is localX = -44.90 .. -32.10
    const asphaltMinX = -44.9 + DIPATI_UKUR_SHIFT_X;
    const asphaltMaxX = -32.1 + DIPATI_UKUR_SHIFT_X;

    for (const p of placements) {
      const onAsphalt = p.x > asphaltMinX && p.x < asphaltMaxX;
      expect(
        onAsphalt,
        `${p.kind} at (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) must stay off asphalt`
      ).toBe(false);
    }

    const handle = buildDipatiUkurStreetProps({ groundY: 1.26, shiftX: DIPATI_UKUR_SHIFT_X });
    await handle.ready;
    expect(handle.group.name).toBe('DipatiUkurGlbStreetProps');
    expect(() => handle.dispose()).not.toThrow();
  });
});
