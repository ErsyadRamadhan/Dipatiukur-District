import * as THREE from 'three';

export interface SceneEnvironmentMaps {
  outdoorEnvMap: THREE.Texture;
  indoorEnvMap: THREE.Texture;
  setOutdoorSky: (sky: THREE.Texture) => void;
  dispose: () => void;
}

/**
 * Generates procedural HDR-range PMREM environment maps for crisp, realistic PBR reflections
 * on automotive clearcoat paint, tinted architectural glass, chrome, server racks, and lab tiles.
 */
export function createSceneEnvironmentMaps(
  renderer: THREE.WebGLRenderer
): SceneEnvironmentMaps {
  const pmrem = new THREE.PMREMGenerator(renderer);

  const buildEnvTarget = (mode: 'OUTDOOR' | 'INDOOR') => {
    const envScene = new THREE.Scene();
    const disposables: Array<{ dispose: () => void }> = [];

    const addPanel = (
      geo: THREE.BufferGeometry,
      color: number,
      intensity: number,
      pos: [number, number, number],
      rot: [number, number, number] = [0, 0, 0],
      side: THREE.Side = THREE.FrontSide
    ) => {
      const col = new THREE.Color(color).multiplyScalar(intensity);
      const mat = new THREE.MeshBasicMaterial({ color: col, side, toneMapped: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.rotation.set(rot[0], rot[1], rot[2]);
      envScene.add(mesh);
      disposables.push(geo, mat);
    };

    if (mode === 'OUTDOOR') {
      // Sky-to-ground gradient sphere for rich Bandung outdoor reflections
      const skyGeo = new THREE.SphereGeometry(28, 24, 16);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        toneMapped: false,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            float y = vDir.y;
            vec3 zenith = vec3(0.10, 0.34, 0.72) * 0.72;
            vec3 horizon = vec3(0.68, 0.73, 0.78) * 0.68;
            vec3 foliage = vec3(0.11, 0.24, 0.10) * 0.55;
            vec3 ground = vec3(0.24, 0.21, 0.17) * 0.48;
            vec3 col;
            if (y >= 0.0) {
              col = mix(horizon, zenith, pow(clamp(y, 0.0, 1.0), 0.55));
            } else {
              col = mix(foliage, ground, clamp(-y * 2.4, 0.0, 1.0));
            }
            // Crisp sun highlight hotspot matching courtyardSun direction (-20, 32, 36) without washing out matte shadows
            vec3 sunDir = normalize(vec3(-20.0, 32.0, 36.0));
            float sunDot = max(dot(vDir, sunDir), 0.0);
            col += vec3(1.0, 0.94, 0.80) * pow(sunDot, 56.0) * 5.2;
            col += vec3(1.0, 0.92, 0.78) * pow(sunDot, 8.0) * 0.28;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      const skyMesh = new THREE.Mesh(skyGeo, skyMat);
      envScene.add(skyMesh);
      disposables.push(skyGeo, skyMat);

      // Grounded cloud bounce cards + natural campus facade bounce for glossy car/glass reflections
      addPanel(new THREE.PlaneGeometry(16, 7), 0xfffaf0, 0.85, [-11, 14, 15], [0.65, -0.5, 0]);
      addPanel(new THREE.PlaneGeometry(18, 6), 0xdce6f2, 0.55, [13, 12, -10], [0.55, 2.3, 0]);
      addPanel(new THREE.PlaneGeometry(20, 5), 0xcfdbe8, 0.45, [0, 9, -18], [0.35, 0, 0]);
      addPanel(new THREE.PlaneGeometry(14, 4), 0x2d5422, 0.32, [15, 2.5, 4], [0, -Math.PI / 2, 0]);
      addPanel(new THREE.PlaneGeometry(14, 4), 0xd4d0c5, 0.42, [-15, 2.5, 4], [0, Math.PI / 2, 0]);
    } else {
      // Indoor UNIKOM Lab studio reflection box (fluorescent ceiling tubes, cool walls, dark floor)
      const roomGeo = new THREE.BoxGeometry(16, 8, 18);
      const roomMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0x8896a8).multiplyScalar(0.55),
        side: THREE.BackSide,
        toneMapped: false,
      });
      envScene.add(new THREE.Mesh(roomGeo, roomMat));
      disposables.push(roomGeo, roomMat);

      // 4 bright LED ceiling troffer light strips
      const stripGeo = new THREE.PlaneGeometry(2.6, 1.1);
      for (const sx of [-3.4, 3.4]) {
        for (const sz of [-4.2, 4.2]) {
          addPanel(stripGeo, 0xf8fbff, 4.2, [sx, 3.85, sz], [Math.PI / 2, 0, 0]);
        }
      }
      // Subtle cyan-blue monitor bank glow + bright daylight glass door strip at rear-left
      addPanel(new THREE.PlaneGeometry(5.5, 2.6), 0xbfdcf7, 1.85, [-3.6, 0.2, 8.85], [0, Math.PI, 0]);
      addPanel(new THREE.PlaneGeometry(9.0, 2.2), 0xdbeafe, 0.95, [0, 0.6, -8.85], [0, 0, 0]);
      addPanel(new THREE.PlaneGeometry(15, 17), 0x5c6470, 0.45, [0, -3.9, 0], [-Math.PI / 2, 0, 0]);
    }

    const rt = pmrem.fromScene(envScene, 0.035);
    disposables.forEach((d) => d.dispose());
    return rt;
  };

  const outdoorRt = buildEnvTarget('OUTDOOR');
  const indoorRt = buildEnvTarget('INDOOR');
  pmrem.dispose();

  return {
    outdoorEnvMap: outdoorRt.texture,
    indoorEnvMap: indoorRt.texture,
    setOutdoorSky: sky => {
      // 1K panorama and the original scene capture both have 256px cube faces.
      // Reuse the target so PBR materials don't need to switch environments.
      const filter = new THREE.PMREMGenerator(renderer);
      try {
        filter.fromEquirectangular(sky, outdoorRt);
      } finally {
        filter.dispose();
      }
    },
    dispose: () => {
      outdoorRt.dispose();
      indoorRt.dispose();
    },
  };
}

export interface AtmosphericSkyHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setQuality: (quality: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA') => void;
  update: (timeSec: number) => void;
  dispose: () => void;
}

/**
 * Real-time GLSL Rayleigh + Mie atmospheric scattering sky dome with sun disc,
 * warm horizon haze, and gently drifting layered tropical Bandung cumulus clouds.
 */
export function createAtmosphericSkyDome(
  sunDirection: THREE.Vector3,
  radius = 148,
  setOutdoorSky?: SceneEnvironmentMaps['setOutdoorSky']
): AtmosphericSkyHandle {
  const sunNorm = sunDirection.clone().normalize();
  const geometry = new THREE.SphereGeometry(radius, 36, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
    fog: false,
    uniforms: {
      uSunDir: { value: sunNorm },
      uTime: { value: 0 },
      uCloudDetail: { value: 1.0 },
      uSky: { value: null },
      uUseSky: { value: false },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        vec3 viewDir = (viewMatrix * vec4(position, 0.0)).xyz;
        vec4 clip = projectionMatrix * vec4(viewDir, 1.0);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <common>
      uniform sampler2D uSky;
      uniform bool uUseSky;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uCloudDetail;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += amp * noise2D(p);
          p = rot * p * 2.04 + vec2(17.1, 31.7);
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        if (uUseSky) {
          vec3 radiance = texture2D(uSky, equirectUv(dir)).rgb;
          // Sunset tint is baked into the HDRI so sky and PBR reflections agree.
          float haze = 1.0 - smoothstep(0.0, 0.19, dir.y);
          vec3 color = mix(radiance, vec3(0.29, 0.205, 0.164), haze);
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        float h = clamp(dir.y, -0.25, 1.0);
        float hPos = max(h, 0.0);

        // Match the warm, hazy horizon when running without the HDRI.
        vec3 zenithCol = vec3(0.091, 0.105, 0.14);
        vec3 midSkyCol = vec3(0.147, 0.122, 0.129);
        vec3 horizonCol = vec3(0.29, 0.205, 0.164);
        vec3 warmMistCol = vec3(0.46, 0.27, 0.16);
        vec3 lowerGroundCol = vec3(0.085, 0.076, 0.07);

        vec3 sky = mix(horizonCol, midSkyCol, smoothstep(0.0, 0.30, hPos));
        sky = mix(sky, zenithCol, smoothstep(0.22, 0.88, hPos));

        // Subtle warm Mie scattering around the sun + horizon band
        float sunCos = max(dot(dir, uSunDir), 0.0);
        float mieWide = pow(sunCos, 5.0) * 0.24;
        float mieTight = pow(sunCos, 42.0) * 0.45;
        float sunDisc = smoothstep(0.9986, 0.9995, sunCos);
        sky = mix(sky, warmMistCol, pow(1.0 - hPos, 5.5) * 0.24 + mieWide * 0.38);
        sky += vec3(1.0, 0.93, 0.78) * (mieWide * 0.34 + mieTight);
        sky += vec3(1.0, 0.98, 0.88) * sunDisc * 2.4;

        // Soft drifting tropical cumulus clouds above the horizon (single-pass on LOW for fast fillrate)
        if (hPos > 0.02) {
          vec2 cloudUv = dir.xz / (hPos + 0.22) * 1.15;
          vec2 drift = vec2(uTime * 0.0085, uTime * 0.0042);
          float c1 = fbm(cloudUv + drift);
          float c2 = uCloudDetail > 0.5
            ? fbm(cloudUv * 2.1 - drift * 1.4 + vec2(4.2, 8.7))
            : c1 * 0.85;
          float cloudDensity = smoothstep(0.46, 0.78, c1 * 0.72 + c2 * 0.28);
          float horizonFade = smoothstep(0.02, 0.20, hPos) * (1.0 - smoothstep(0.72, 0.98, hPos) * 0.35);
          cloudDensity *= horizonFade * 0.78;

          // Silver lining toward the sun, richer cool-blue shaded undersides
          vec3 cloudBright = mix(vec3(0.28, 0.24, 0.23), vec3(0.52, 0.34, 0.23), pow(sunCos, 3.0) * 0.65);
          vec3 cloudShade = vec3(0.112, 0.103, 0.12);
          vec3 cloudCol = mix(cloudShade, cloudBright, smoothstep(0.35, 0.82, c2 + pow(sunCos, 4.0) * 0.35));
          sky = mix(sky, cloudCol, cloudDensity);
        }

        // Below horizon ground bounce
        if (h < 0.0) {
          sky = mix(horizonCol, lowerGroundCol, smoothstep(0.0, 0.22, -h));
        }

        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'CampusDaylightSkyDome';
  mesh.frustumCulled = false;
  // After opaque geometry, before transparency. Occluded sky pixels fail depth early.
  mesh.renderOrder = 999;
  let requested = false;
  let disposed = false;
  let sky: THREE.DataTexture | undefined;
  async function loadSky() {
    try {
      const { HDRLoader } = await import('three/examples/jsm/loaders/HDRLoader.js');
      if (disposed) return;
      const texture = await new HDRLoader().loadAsync(import.meta.env.BASE_URL + 'textures/kloofendal-sky-1k.hdr');
      if (disposed) { texture.dispose(); return; }
      texture.wrapS = THREE.RepeatWrapping;
      sky = texture;
      material.uniforms.uSky.value = texture;
      material.uniforms.uUseSky.value = material.uniforms.uCloudDetail.value > 0;
      setOutdoorSky?.(texture);
    } catch (error) {
      if (!disposed) console.warn('Daylight HDR sky unavailable', error);
    }
  }

  return {
    mesh,
    material,
    setQuality: (quality) => {
      material.uniforms.uCloudDetail.value = quality === 'LOW' ? 0.0 : 1.0;
      material.uniforms.uUseSky.value = quality !== 'LOW' && !!sky;
      if (!requested && quality !== 'LOW' && typeof window !== 'undefined' && import.meta.env.MODE !== 'test') {
        requested = true;
        void loadSky();
      }
    },
    update: (timeSec: number) => {
      material.uniforms.uTime.value = timeSec;
    },
    dispose: () => {
      disposed = true;
      sky?.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

/**
 * Generates a soft radial ground ambient-occlusion / contact shadow decal texture.
 * Placing subtle AO quads under parked cars, motorcycles, benches, and furniture anchors them to the floor.
 */
export function createContactShadowTexture(size = 256): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return null;

  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, size * 0.08, half, half, half);
  grad.addColorStop(0.0, 'rgba(8, 12, 16, 0.72)');
  grad.addColorStop(0.42, 'rgba(10, 14, 18, 0.48)');
  grad.addColorStop(0.75, 'rgba(12, 16, 20, 0.16)');
  grad.addColorStop(1.0, 'rgba(12, 16, 20, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}
