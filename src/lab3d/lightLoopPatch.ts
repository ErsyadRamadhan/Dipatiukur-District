import * as THREE from 'three';

/**
 * Exact call emitted once per light type inside three.js `lights_fragment_begin` (r187).
 * Kept as a constant so the patch is a no-op (and reports `false`) if a future three.js changes the chunk.
 */
const RE_DIRECT_CALL =
  'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
const GUARDED_RE_DIRECT_CALL = `if ( directLight.visible ) { ${RE_DIRECT_CALL} }`;
const PATCH_MARKER = '/* dd-skip-invisible-direct-lights */';

// Three expands the full BRDF once per light. The district keeps 15 point
// lights registered even outdoors. Only shadow samplers need constant indices.
function compactPointLights(chunk: string): string {
  const loop = chunk.indexOf('for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ )');
  const start = chunk.lastIndexOf('#pragma unroll_loop_start', loop);
  const endMarker = '#pragma unroll_loop_end';
  const end = chunk.indexOf(endMarker, loop);
  if (loop < 0 || start < 0 || end < 0) return chunk;
  const original = chunk.slice(start, end + endMarker.length);
  if (!original.includes('getPointLightInfo(') || !original.includes(RE_DIRECT_CALL)) return chunk;
  return chunk.replace(original, `#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
    ${original}
  #else
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      pointLight = pointLights[ i ];
      if ( pointLight.color == vec3( 0.0 ) ) continue;
      vec3 offsetToLight = pointLight.position - geometryPosition;
      if ( pointLight.distance > 0.0 && dot( offsetToLight, offsetToLight ) >= pointLight.distance * pointLight.distance ) continue;
      getPointLightInfo( pointLight, geometryPosition, directLight );
      ${RE_DIRECT_CALL}
    }
  #endif`);
}

/**
 * Skips the per-light BRDF (`RE_Direct`) for lights whose contribution at this fragment is exactly zero.
 *
 * three.js already sets `directLight.visible = false` when a point/spot light's color is zero at the fragment
 * (intensity 0, outside the light's `distance` cutoff, or outside a spot cone), yet still evaluates `RE_Direct`,
 * which then adds `0 * BRDF`. Guarding the call is mathematically identical, keeps NUM_*_LIGHTS unchanged
 * (no program recompiles), and saves the full BRDF cost for lights parked at intensity 0 (Lab, Betuah, basement)
 * on every shaded pixel. Directional/sun lights always report `visible = true`, so they are unaffected.
 *
 * Must run before the first material compiles. Idempotent. Returns true when the chunk is patched.
 */
export function installInvisibleDirectLightSkip(): boolean {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (chunk.includes(PATCH_MARKER)) return true;
  if (!chunk.includes(RE_DIRECT_CALL)) return false;
  THREE.ShaderChunk.lights_fragment_begin = `${PATCH_MARKER}\n${compactPointLights(chunk)
    .split(RE_DIRECT_CALL)
    .join(GUARDED_RE_DIRECT_CALL)}`;
  return true;
}
