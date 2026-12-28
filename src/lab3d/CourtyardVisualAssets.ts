import * as THREE from 'three';

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(
  w: number,
  h: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return null;
  return { canvas, ctx };
}

/**
 * Converts a color canvas into a linear-space bump/height texture for tactile PBR surface relief.
 */
export function createLinearBumpTexture(
  sourceTex: THREE.CanvasTexture | null,
  repeatX = 1,
  repeatY = 1,
  clamp = false
): THREE.CanvasTexture | null {
  if (!sourceTex || typeof document === 'undefined') return null;
  const img = sourceTex.image as HTMLCanvasElement | undefined;
  if (!img || !img.width || !img.height) return null;

  const tex = new THREE.CanvasTexture(img);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!clamp) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-resolution alpha-cutout tropical Ficus / Banyan botanical leaf cluster sprite.
 * Replaces solid low-poly spheres/dodecahedrons with crisp layered foliage cards.
 */
export function createBotanicalLeafClusterTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(7741);

  ctx.clearRect(0, 0, 512, 512);

  // Subtle interior twigs radiating from center
  ctx.strokeStyle = '#3b2f21';
  ctx.lineCap = 'round';
  for (let b = 0; b < 7; b += 1) {
    const ang = (b / 7) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const len = 110 + rng() * 95;
    ctx.lineWidth = 4.5 + rng() * 3.5;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.quadraticCurveTo(
      256 + Math.cos(ang + 0.25) * len * 0.52,
      256 + Math.sin(ang + 0.25) * len * 0.52,
      256 + Math.cos(ang) * len,
      256 + Math.sin(ang) * len
    );
    ctx.stroke();
  }

  // Draw 84 overlapping glossy tropical pointed oval leaves in 3 depth layers
  const drawLeaf = (
    lx: number,
    ly: number,
    len: number,
    wid: number,
    angle: number,
    layer: number
  ) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle);

    // Rich tropical green palette: deep shaded core -> vibrant mid -> sunlit lime tips
    const hueJitter = (rng() - 0.5) * 14;
    const baseR = (layer === 0 ? 34 : layer === 1 ? 54 : 84) + Math.floor(hueJitter * 0.6);
    const baseG = (layer === 0 ? 74 : layer === 1 ? 112 : 148) + Math.floor(hueJitter);
    const baseB = (layer === 0 ? 28 : layer === 1 ? 38 : 48) + Math.floor(hueJitter * 0.4);

    const grad = ctx.createLinearGradient(-len * 0.5, 0, len * 0.5, 0);
    grad.addColorStop(0, `rgb(${Math.max(12, baseR - 16)}, ${Math.max(28, baseG - 22)}, ${Math.max(10, baseB - 10)})`);
    grad.addColorStop(0.55, `rgb(${baseR}, ${baseG}, ${baseB})`);
    grad.addColorStop(1, `rgb(${Math.min(220, baseR + 28)}, ${Math.min(235, baseG + 34)}, ${Math.min(130, baseB + 16)})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-len * 0.52, 0);
    ctx.bezierCurveTo(-len * 0.18, -wid, len * 0.24, -wid * 0.82, len * 0.54, 0);
    ctx.bezierCurveTo(len * 0.24, wid * 0.82, -len * 0.18, wid, -len * 0.52, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle dark edge AO + bright central leaf midrib vein
    ctx.strokeStyle = 'rgba(18, 40, 14, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.strokeStyle =
      layer === 2 ? 'rgba(196, 232, 126, 0.46)' : 'rgba(132, 178, 86, 0.34)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-len * 0.44, 0);
    ctx.lineTo(len * 0.42, 0);
    ctx.stroke();

    ctx.restore();
  };

  for (let layer = 0; layer < 3; layer += 1) {
    const count = layer === 0 ? 30 : layer === 1 ? 30 : 24;
    for (let i = 0; i < count; i += 1) {
      const a = rng() * Math.PI * 2;
      const maxDist = layer === 0 ? 155 : layer === 1 ? 182 : 196;
      const dist = Math.pow(rng(), 0.62) * maxDist;
      const lx = 256 + Math.cos(a) * dist;
      const ly = 256 + Math.sin(a) * dist;
      const len = (layer === 0 ? 54 : layer === 1 ? 48 : 42) + rng() * 24;
      const wid = len * (0.28 + rng() * 0.1);
      const orient = a + (rng() - 0.5) * 0.9;
      drawLeaf(lx, ly, len, wid, orient, layer);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Feathery alpha-cutout pinnate palm frond texture for tropical UNIKOM courtyard palms.
 */
export function createPalmFrondTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 512);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rng = createRng(8823);

  ctx.clearRect(0, 0, 256, 512);

  // Central arched palm rachis stem
  const stemGrad = ctx.createLinearGradient(0, 512, 0, 0);
  stemGrad.addColorStop(0, '#5a6e32');
  stemGrad.addColorStop(0.5, '#6d8a34');
  stemGrad.addColorStop(1, '#84a540');
  ctx.strokeStyle = stemGrad;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 506);
  ctx.lineTo(128, 16);
  ctx.stroke();

  // 26 pairs of slender pinnate leaflets fanning out symmetrically
  for (let i = 0; i < 26; i += 1) {
    const t = i / 25;
    const y = 478 - t * 448;
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const bladeLen = 28 + envelope * 98;
    const bladeW = 4.2 + envelope * 4.5;

    for (const side of [-1, 1]) {
      const jitter = (rng() - 0.5) * 14;
      const droop = 18 + (1 - t) * 20;
      const tipX = 128 + side * bladeLen;
      const tipY = y - 28 + droop + (rng() - 0.5) * 10;

      const r = Math.max(24, Math.min(180, 56 + Math.floor(t * 24 + jitter * 0.5)));
      const g = Math.max(52, Math.min(200, 108 + Math.floor(t * 32 + jitter)));
      const b = Math.max(18, Math.min(90, 34 + Math.floor(jitter * 0.4)));
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;

      ctx.beginPath();
      ctx.moveTo(128, y);
      ctx.quadraticCurveTo(128 + side * bladeLen * 0.55, y - 16 - bladeW, tipX, tipY);
      ctx.quadraticCurveTo(128 + side * bladeLen * 0.48, y - 4 + bladeW, 128, y + 6);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Architectural tinted glass texture with subtle interior classroom blinds & aluminum mullions,
 * replacing pitch-black window cutouts with convincing reflective campus glass.
 */
export function createReflectiveWindowTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const { canvas, ctx } = c;

  // Deep reflective blue-slate glass interior gradient (bright sky hint top, shaded room bottom)
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0.0, '#36506b');
  bg.addColorStop(0.35, '#223346');
  bg.addColorStop(0.75, '#172330');
  bg.addColorStop(1.0, '#101822');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal interior venetian blind slats
  ctx.fillStyle = 'rgba(180, 204, 224, 0.08)';
  for (let y = 10; y < 168; y += 12) {
    ctx.fillRect(6, y, 244, 4);
  }

  // Diagonal subtle sky/tree glass sheen streak
  const sheen = ctx.createLinearGradient(0, 0, 256, 210);
  sheen.addColorStop(0.0, 'rgba(215, 236, 255, 0.16)');
  sheen.addColorStop(0.45, 'rgba(195, 224, 248, 0.04)');
  sheen.addColorStop(0.65, 'rgba(255, 255, 255, 0.12)');
  sheen.addColorStop(1.0, 'rgba(180, 210, 235, 0.02)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp inner vertical aluminum mullion + horizontal transom bar
  ctx.fillStyle = 'rgba(28, 34, 42, 0.72)';
  ctx.fillRect(124, 0, 8, 256);
  ctx.fillRect(0, 178, 256, 7);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Injects gentle GPU vertex wind sway into any foliage material without creating extra uniforms per mesh.
 */
export function attachFoliageWindSway(
  material: THREE.Material,
  windUniform: { value: number },
  amplitude = 0.09
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.uniforms.uWindAmp = { value: amplitude };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindAmp;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wPosWind = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wPosWind = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        float phase = wPosWind.x * 0.42 + wPosWind.z * 0.37 + wPosWind.y * 0.55;
        float sway = sin(uWindTime * 1.45 + phase) * 0.65 + sin(uWindTime * 2.7 + phase * 1.7) * 0.35;
        float heightMask = smoothstep(2.2, 6.5, wPosWind.y);
        transformed.x += sway * uWindAmp * heightMask;
        transformed.z += cos(uWindTime * 1.15 + phase) * uWindAmp * 0.65 * heightMask;`
      );
  };
  material.customProgramCacheKey = () => `foliage-wind-${amplitude.toFixed(3)}`;
}

export interface DriftingLeavesHandle {
  mesh: THREE.InstancedMesh;
  update: (dtSec: number, timeSec: number) => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

/**
 * Lightweight instanced drifting tropical leaves falling softly through the UNIKOM courtyard canopy.
 */
export function createDriftingLeavesSystem(count = 72): DriftingLeavesHandle {
  const rng = createRng(9904);
  const leafGeo = new THREE.PlaneGeometry(0.11, 0.055);
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.68,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.InstancedMesh(leafGeo, leafMat, count);
  mesh.name = 'CourtyardDriftingLeaves';
  mesh.frustumCulled = false;

  // Seed the instances once. Only a time uniform changes per frame, even when
  // hundreds of leaves are visible. The vertex shader rotates the normals too.
  const time = { value: 0 };
  const motion = new Float32Array(count * 4);
  const palette = [0x6b9e38, 0x89ab44, 0xb8a446, 0x4d7d2c, 0xc7a94e];
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const scale = 0.72 + rng() * 0.65;
    matrix.makeScale(scale, scale, scale);
    matrix.setPosition(-16 + rng() * 34, 0.3 + rng() * 6.8, 10 + rng() * 27);
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color.setHex(palette[i % palette.length]));
    motion.set([0.22 + rng() * 0.24, rng() * 6.283, 0.9 + rng() * 1.4, 0.5 + rng()], i * 4);
  }
  leafGeo.setAttribute('leafMotion', new THREE.InstancedBufferAttribute(motion, 4));
  leafMat.customProgramCacheKey = () => 'courtyard-gpu-leaves';
  leafMat.onBeforeCompile = shader => {
    shader.uniforms.leafTime = time;
    shader.vertexShader = 'uniform float leafTime;\nattribute vec4 leafMotion;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        #include <beginnormal_vertex>
        float phase = leafTime * leafMotion.z + leafMotion.y;
        float c = cos(phase), s = sin(phase);
        float tilt = sin(phase * 0.63);
        float ct = cos(tilt), st = sin(tilt);
        mat3 spin = mat3(c, 0., -s, s*st, ct, c*st, s*ct, -st, c*ct);
        objectNormal = spin * objectNormal;
      `)
      .replace('#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        float startY = instanceMatrix[3].y;
        float fallY = 0.08 + mod(startY - 0.08 - leafTime * leafMotion.x, 7.1);
        vec3 drift = vec3(leafMotion.w * sin(phase * 0.37), fallY - startY, 0.58 * cos(phase * 0.41));
        transformed = spin * transformed + drift / instanceMatrix[0].x;
      `);
  };

  return {
    mesh,
    update: (_dtSec: number, timeSec: number) => {
      time.value = timeSec;
    },
    setVisible: (visible: boolean) => {
      mesh.visible = visible;
    },
    dispose: () => {
      mesh.dispose();
      leafGeo.dispose();
      leafMat.dispose();
    },
  };
}

/**
 * Reusable 3-plane crossed botanical leaf-cluster card geometry (replaces all low-poly
 * Dodecahedron/Icosahedron/Sphere foliage blobs with realistic alpha-cutout botanical leaves).
 */
export function createCrossedBotanicalCardGeometry(size = 1.0): THREE.BufferGeometry {
  const p1 = new THREE.PlaneGeometry(size, size);
  const p2 = new THREE.PlaneGeometry(size, size);
  p2.rotateY(Math.PI * 0.5);
  const p3 = new THREE.PlaneGeometry(size, size);
  p3.rotateX(Math.PI * 0.42);
  p3.rotateY(Math.PI * 0.25);

  const merged = new THREE.BufferGeometry();
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  for (const part of [p1, p2, p3]) {
    const pos = part.attributes.position;
    const norm = part.attributes.normal;
    const uv = part.attributes.uv;
    for (let i = 0; i < pos.count; i += 1) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      uvs.push(uv.getX(i), uv.getY(i));
    }
    if (part.index) {
      for (let i = 0; i < part.index.count; i += 1) {
        indices.push(part.index.getX(i) + vOff);
      }
    }
    vOff += pos.count;
    part.dispose();
  }

  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

/**
 * Creates a tinted alpha-cutout botanical foliage material backed by createBotanicalLeafClusterTexture.
 */
export function createBotanicalFoliageMaterial(
  leafTex: THREE.Texture | null,
  color = 0xffffff,
  roughness = 0.84
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: leafTex ?? undefined,
    alphaTest: leafTex ? 0.42 : 0,
    side: THREE.DoubleSide,
    roughness,
    metalness: 0.02,
  });
}
