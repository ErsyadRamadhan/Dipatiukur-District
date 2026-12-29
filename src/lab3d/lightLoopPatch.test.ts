import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { installInvisibleDirectLightSkip } from './lightLoopPatch';

describe('installInvisibleDirectLightSkip', () => {
  it('guards every RE_Direct call in lights_fragment_begin and is idempotent', () => {
    const original = THREE.ShaderChunk.lights_fragment_begin;
    try {
      const unguardedCalls = original.match(/\bRE_Direct\(/g)?.length ?? 0;
      expect(unguardedCalls).toBeGreaterThanOrEqual(4); // point, spot, sun/directional loops

      expect(installInvisibleDirectLightSkip()).toBe(true);
      const patched = THREE.ShaderChunk.lights_fragment_begin;
      const guarded = patched.match(/if \( directLight\.visible \) \{ RE_Direct\(/g)?.length ?? 0;
      // One extra guarded call in the compact alternative for unshadowed points.
      expect(guarded).toBe(unguardedCalls + 1);
      expect(patched.match(/\bRE_Direct\(/g)?.length).toBe(guarded);
      expect(patched).toMatch(/NUM_POINT_LIGHT_SHADOWS > 0\s+#pragma unroll_loop_start/);
      expect(patched).toMatch(/#else\s+for \( int i = 0; i < NUM_POINT_LIGHTS;/);
      expect(patched).toContain('pointLight.distance > 0.0');

      expect(installInvisibleDirectLightSkip()).toBe(true);
      expect(THREE.ShaderChunk.lights_fragment_begin).toBe(patched);
    } finally {
      THREE.ShaderChunk.lights_fragment_begin = original;
    }
  });

  it('leaves the chunk untouched when the expected call is missing', () => {
    const original = THREE.ShaderChunk.lights_fragment_begin;
    try {
      THREE.ShaderChunk.lights_fragment_begin = 'void main() {}';
      expect(installInvisibleDirectLightSkip()).toBe(false);
      expect(THREE.ShaderChunk.lights_fragment_begin).toBe('void main() {}');
    } finally {
      THREE.ShaderChunk.lights_fragment_begin = original;
    }
  });
});
