import * as THREE from 'three';
import type { GraphicsQuality } from '../store/useLabStore';

export type StreetSurfaceDetail = ReturnType<typeof createDagoSurfaceDetail>;

// Project in metres for both UV-less Blender batches and scaled shop walls.
export function createDagoSurfaceDetail() {
  const materials = new Set<THREE.MeshStandardMaterial>();
  const packed = { value: null as THREE.Texture | null };
  const plaster = { value: null as THREE.Texture | null };
  const textures = new Set<THREE.Texture>();
  const range = { value: 0 };
  let enabled = false;

  function load(name: string, slot: typeof packed) {
    const texture = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'textures/' + name, map => {
      if (!textures.has(map)) return;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      slot.value = map;
    });
    textures.add(texture);
  }

  function setQuality(quality: GraphicsQuality) {
    const next = quality !== 'LOW';
    range.value = quality === 'MEDIUM' ? 38 : 68;
    if (next === enabled) return;
    enabled = next;
    if (next && !textures.size && typeof window !== 'undefined' && import.meta.env.MODE !== 'test') {
      load('dago-surface.png', packed);
      load('dago-plaster.png', plaster);
    }
    // Switching to LOW restores the unmodified shader, including its sampler count.
    for (const material of materials) material.needsUpdate = true;
  }

  function apply(material: THREE.MeshStandardMaterial, glass: boolean) {
    if (materials.has(material) || material.map || material.normalMap || material.bumpMap ||
        material.roughnessMap || material.metalnessMap || material.aoMap || material.emissiveMap ||
        material.emissive.getHex() !== 0 || (material.transparent && !glass)) return;
    materials.add(material);
    // Preserve per-vertex roughness and metalness from the storefront batcher.
    const before = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + (enabled ? (glass ? ':satin' : ':masonry') : ':base');
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      // Three retains one uniform table when it reuses a cached program after
      // a preset change. Keep the sampler binding even on a LOW compile. The
      // LOW shader never declares it, so it costs no texture unit or fetch.
      shader.uniforms.dagoRange = range;
      if (!glass) {
        shader.uniforms.dagoMap = packed;
        shader.uniforms.dagoPlaster = plaster;
      }
      if (!enabled) return;
      shader.fragmentShader = 'uniform float dagoRange;\n' + shader.fragmentShader;
      if (!glass) {
        shader.vertexShader = 'varying vec3 vDagoPlane;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', /* glsl */ `
          #include <begin_vertex>
          vec3 n = abs(transformDirectionByInverseViewMatrix(transformedNormal, viewMatrix));
          vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
          vDagoPlane = n.y > max(n.x, n.z) ? vec3(p.xz, 1.0)
            : (n.x > n.z ? vec3(p.zy, 2.0) : vec3(p.xy, 0.0));
        `);
        shader.fragmentShader = /* glsl */ `
          uniform sampler2D dagoPlaster;
          uniform sampler2D dagoMap;
          varying vec3 vDagoPlane;
        ` + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <normal_fragment_maps>', /* glsl */ `
            #include <normal_fragment_maps>
            float foliage = smoothstep(0.02, 0.09, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
            float fade = 1.0 - smoothstep(0.38 * dagoRange, dagoRange, vViewPosition.z);
            float masonry = smoothstep(0.55, 0.74, roughnessFactor) * (1.0 - foliage)
                          * (1.0 - smoothstep(0.06, 0.3, metalnessFactor));
            float cavity = 1.0;
            vec2 uv = vDagoPlane.xy * 0.52;
            vec2 dx = dFdx(uv), dy = dFdy(uv);
            if (fade * masonry > 0.0) {
              vec4 texel = textureGrad(dagoMap, uv, dx, dy);
              vec4 paint = textureGrad(dagoPlaster, uv, dx, dy);
              // Linear photo channels are relative to the original paint.
              // A missing sampler reads black, leaving the base finish intact.
              float weight = fade * masonry * step(0.001, texel.b);
              float painted = weight * step(0.001, paint.g);
              diffuseColor.rgb *= 1.0 + (texel.b - 0.5) * 0.76 * weight
                                     + (paint.rgb * 2.0 - 1.0) * painted;
              // Plaster variation must not turn rough concrete into glass.
              float finish = clamp(roughnessFactor + (paint.a - 0.773) * 0.45,
                                   max(0.78, roughnessFactor - 0.05), 1.0);
              roughnessFactor = mix(roughnessFactor, finish, painted);
              cavity = mix(1.0, texel.a, weight);
              vec2 slope = (texel.rg - 0.5) * (1.32 * weight);
              vec3 offset = vDagoPlane.z > 1.5 ? vec3(0.0, slope.yx)
                : (vDagoPlane.z > 0.5 ? vec3(slope.x, 0.0, slope.y) : vec3(slope, 0.0));
              normal = normalize(normal + mat3(viewMatrix) * offset);
            }
          `)
          .replace('#include <aomap_fragment>', /* glsl */ `
            #include <aomap_fragment>
            reflectedLight.indirectDiffuse *= cavity;
            reflectedLight.indirectSpecular *= cavity;
          `);
      }
      // Reuse the PBR view direction. Thin foliage transmits sunlight without a refraction pass.
      const lighting = glass ? /* glsl */ `
        float rim = 1.0 - saturate(dot(geometryViewDir, normal));
        rim *= rim;
        outgoingLight += vec3(0.065, 0.105, 0.16) * rim * rim
          * (1.0 - smoothstep(0.5 * dagoRange, dagoRange, vViewPosition.z));
      ` : /* glsl */ `
        vec3 sunView = transformDirection(vec3(-18.0, 36.0, 14.0), viewMatrix);
        float transmit = max(dot(-normal, sunView), 0.0);
        outgoingLight += diffuseColor.rgb * foliage * fade * transmit * 0.27;
      `;
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
        lighting + '\n#include <opaque_fragment>');
    };
  }

  return { apply, setQuality, dispose() {
    textures.forEach(texture => texture.dispose());
    textures.clear();
    plaster.value = null;
    packed.value = null;
    materials.clear();
  } };
}

export function createDagoAirParticles(anchors: readonly THREE.Vector3[]) {
  const positions: number[] = [];
  for (const point of anchors) {
    for (let i = 0; i < 4; i++) positions.push(point.x - 3 + i * 2, point.y + 2 + i * 0.8, point.z + i * 1.5);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const time = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { time },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float time;
      varying float opacity;
      void main() {
        vec3 p = position;
        float seed = position.x * 0.47 + position.z * 0.31;
        p += vec3(sin(time * 0.44 + seed), sin(time * 0.61 + seed) * 0.5, cos(time * 0.33 + seed)) * 2.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        opacity = smoothstep(3.0, 8.0, d) * (1.0 - smoothstep(24.0, 52.0, d));
        gl_PointSize = clamp(36.0 / max(d, 1.0), 1.0, 4.0);
        gl_Position = opacity > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float opacity;
      void main() {
        float alpha = 1.0 - smoothstep(0.12, 0.49, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(0.78, 0.68, 0.46, alpha * opacity * 0.27);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'DagoAirParticles';
  points.visible = false;
  points.onBeforeRender = () => { time.value = performance.now() * 0.001; };
  return { points, dispose: () => { geometry.dispose(); material.dispose(); } };
}
