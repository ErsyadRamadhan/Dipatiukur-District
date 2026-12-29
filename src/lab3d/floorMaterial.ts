import * as THREE from 'three';

// The scene target is RGBA16F. Reserve alpha 4..5 for polished opaque surfaces,
// above ordinary opacity and additive highlights, without a second geometry pass.
export const FLOOR_ALPHA_BIAS = 4;

export function polishedFloor(params: THREE.MeshStandardMaterialParameters) {
  const material = new THREE.MeshStandardMaterial({ ...params, metalness: 0 });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', /* glsl */ `
      #include <dithering_fragment>
      // Use the sampled roughness, so grout and worn patches reflect less.
      gl_FragColor.a = ${FLOOR_ALPHA_BIAS}.0 + (1.0 - smoothstep(0.12, 0.60, roughnessFactor));
    `);
  };
  return material;
}
