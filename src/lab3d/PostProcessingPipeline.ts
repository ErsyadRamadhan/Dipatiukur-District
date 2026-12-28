import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { GraphicsQuality } from '../store/useLabStore';

export type PostProcessSceneMode = 'LAB' | 'COURTYARD' | 'BETUAH' | 'CLUB';

const FUSED_VERTEX_SHADER = /* glsl */ `
  precision highp float;

  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;

  attribute vec3 position;
  attribute vec2 uv;

  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FUSED_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D tDiffuse;
  uniform vec2 uResolution;
  uniform sampler2D tGlow;
  uniform float uBloom;
  uniform float uVignetteStrength;
  uniform float uSaturation;
  uniform float uVibrance;
  uniform float uContrast;
  uniform float uSharpenAmount;
  uniform float uWarmth;

  #include <tonemapping_pars_fragment>
  #include <colorspace_pars_fragment>

  varying vec2 vUv;

  vec3 safeHdr(vec3 c) {
    return vec3(
      (c.r >= 0.0 && c.r <= 12.0) ? c.r : 0.0,
      (c.g >= 0.0 && c.g <= 12.0) ? c.g : 0.0,
      (c.b >= 0.0 && c.b <= 12.0) ? c.b : 0.0
    );
  }

  vec3 applyOutput(vec3 hdr) {
    vec3 c = hdr;

    #ifdef LINEAR_TONE_MAPPING
      c = LinearToneMapping(c);
    #elif defined(REINHARD_TONE_MAPPING)
      c = ReinhardToneMapping(c);
    #elif defined(CINEON_TONE_MAPPING)
      c = CineonToneMapping(c);
    #elif defined(ACES_FILMIC_TONE_MAPPING)
      c = ACESFilmicToneMapping(c);
    #elif defined(AGX_TONE_MAPPING)
      c = AgXToneMapping(c);
    #elif defined(NEUTRAL_TONE_MAPPING)
      c = NeutralToneMapping(c);
    #elif defined(CUSTOM_TONE_MAPPING)
      c = CustomToneMapping(c);
    #endif

    #ifdef SRGB_TRANSFER
      c = sRGBTransferOETF(vec4(c, 1.0)).rgb;
    #endif

    return clamp(c, 0.0, 1.0);
  }

  void main() {
    vec4 base = texture2D(tDiffuse, vUv);
    vec3 hdr = safeHdr(base.rgb);

    // Sharpen in linear light and evaluate the output transform only once.
    if (uSharpenAmount > 0.001) {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec3 n = safeHdr(texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb);
      vec3 s = safeHdr(texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb);
      vec3 e = safeHdr(texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb);
      vec3 w = safeHdr(texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb);
      vec3 detail = clamp(hdr - (n + s + e + w) * 0.25, -0.09, 0.09);
      hdr = max(hdr + detail * uSharpenAmount, vec3(0.0));
    }
    if (uBloom > 0.0) hdr += texture2D(tGlow, vUv).rgb * uBloom;
    vec3 col = applyOutput(hdr);

    // Filmic subtle contrast S-curve around mid-gray (eliminates milky washed-out haze)
    col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

    // Rich global saturation + selective vibrance (vivid reds, yellows, foliage greens & tropical sky)
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float maxC = max(col.r, max(col.g, col.b));
    float minC = min(col.r, min(col.g, col.b));
    float sat = maxC - minC;
    col = mix(vec3(luma), col, uSaturation + uVibrance * (1.0 - sat));

    // Gentle warm sunlit highlights / neutral-deep shadows split-tone (keeps dark green foliage & bark earthy)
    float hiWeight = smoothstep(0.45, 0.95, luma);
    float shWeight = 1.0 - smoothstep(0.05, 0.5, luma);
    col += vec3(uWarmth, uWarmth * 0.45, -uWarmth * 0.4) * hiWeight;
    col += vec3(0.0, 0.0, uWarmth * 0.14) * shWeight;

    // Soft optical lens vignette
    vec2 centered = vUv * 2.0 - 1.0;
    float distSq = dot(centered, centered);
    float vig = 1.0 - smoothstep(0.45, 1.85, distSq) * uVignetteStrength;
    col *= vig;

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), base.a);
  }
`;

/**
 * Single-pass fused OutputPass + CinematicFinishShader:
 * Performs Three.js tone mapping (AgX/ACES/etc.), sRGB transfer, micro-sharpen, filmic color grade,
 * and vignette in ONE fullscreen pass, eliminating an entire HalfFloat render-target ping-pong every frame.
 */
export class FusedOutputFinishPass extends Pass {
  readonly isOutputPass = true;
  readonly uniforms: {
    tDiffuse: { value: THREE.Texture | null };
    tGlow: { value: THREE.Texture | null };
    uBloom: { value: number };
    toneMappingExposure: { value: number };
    uResolution: { value: THREE.Vector2 };
    uVignetteStrength: { value: number };
    uSaturation: { value: number };
    uVibrance: { value: number };
    uContrast: { value: number };
    uSharpenAmount: { value: number };
    uWarmth: { value: number };
  };
  readonly material: THREE.RawShaderMaterial;
  private readonly _fsQuad: FullScreenQuad;
  private _outputColorSpace: string | null = null;
  private _toneMapping: THREE.ToneMapping | null = null;

  constructor() {
    super();
    this.uniforms = {
      tDiffuse: { value: null },
      tGlow: { value: null },
      uBloom: { value: 0 },
      toneMappingExposure: { value: 1 },
      uResolution: { value: new THREE.Vector2(1280, 720) },
      uVignetteStrength: { value: 0.12 },
      uSaturation: { value: 1.2 },
      uVibrance: { value: 0.28 },
      uContrast: { value: 1.08 },
      uSharpenAmount: { value: 0.14 },
      uWarmth: { value: 0.022 },
    };
    this.material = new THREE.RawShaderMaterial({
      name: 'FusedOutputFinishShader',
      uniforms: this.uniforms,
      vertexShader: FUSED_VERTEX_SHADER,
      fragmentShader: FUSED_FRAGMENT_SHADER,
    });
    this._fsQuad = new FullScreenQuad(this.material);
  }

  override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget
  ): void {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;

    if (
      this._outputColorSpace !== renderer.outputColorSpace ||
      this._toneMapping !== renderer.toneMapping
    ) {
      this._outputColorSpace = renderer.outputColorSpace;
      this._toneMapping = renderer.toneMapping;

      const defines: Record<string, string> = {};
      if (THREE.ColorManagement.getTransfer(renderer.outputColorSpace as THREE.ColorSpace) === THREE.SRGBTransfer) {
        defines.SRGB_TRANSFER = '';
      }
      if (this._toneMapping === THREE.LinearToneMapping) defines.LINEAR_TONE_MAPPING = '';
      else if (this._toneMapping === THREE.ReinhardToneMapping) defines.REINHARD_TONE_MAPPING = '';
      else if (this._toneMapping === THREE.CineonToneMapping) defines.CINEON_TONE_MAPPING = '';
      else if (this._toneMapping === THREE.ACESFilmicToneMapping) defines.ACES_FILMIC_TONE_MAPPING = '';
      else if (this._toneMapping === THREE.AgXToneMapping) defines.AGX_TONE_MAPPING = '';
      else if (this._toneMapping === THREE.NeutralToneMapping) defines.NEUTRAL_TONE_MAPPING = '';
      else if (this._toneMapping === THREE.CustomToneMapping) defines.CUSTOM_TONE_MAPPING = '';

      this.material.defines = defines;
      this.material.needsUpdate = true;
    }

    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      this._fsQuad.render(renderer);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) {
        renderer.clear(renderer.autoClearColor, renderer.autoClearDepth, renderer.autoClearStencil);
      }
      this._fsQuad.render(renderer);
    }
  }

  override dispose(): void {
    this.material.dispose();
    this._fsQuad.dispose();
  }
}

// Two depthless quarter-size buffers. Threshold and downsample together,
// blur in two directions, and composite in the existing output pass.
class QuarterBloomPass extends Pass {
  threshold = 1.5;
  radius = 0.4;
  strength = 0.1;
  private readonly glow = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly scratch = this.glow.clone();
  private readonly material = new THREE.RawShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      source: { value: null },
      stepUV: { value: new THREE.Vector2() },
      threshold: { value: 0 },
    },
    vertexShader: FUSED_VERTEX_SHADER,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D source;
      uniform vec2 stepUV;
      uniform float threshold;
      varying vec2 vUv;

      vec3 bright(vec2 offset) {
        vec3 rgb = texture2D(source, vUv + offset).rgb;
        // Reject non-finite highlights before filtering them across nearby pixels.
        // Saturated brake lights have low luminance even at HDR intensities.
        float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
        float energy = max(luma, max(rgb.r, rgb.b) * 0.55);
        if (!(energy > threshold && energy < 65504.0)) return vec3(0.0);
        return clamp(rgb, 0.0, 6.0) * smoothstep(threshold, threshold + 0.25, energy);
      }

      void main() {
        vec3 c;
        if (threshold > 0.0) {
          vec2 diag = vec2(stepUV.x, -stepUV.y);
          c = (bright(stepUV) + bright(-stepUV) + bright(diag) + bright(-diag)) * 0.25;
        } else {
          // Bilinear sampling combines adjacent Gaussian weights.
          vec2 a = stepUV * 1.3846, b = stepUV * 3.2308;
          c = texture2D(source, vUv).rgb * 0.2270;
          c += (texture2D(source, vUv + a).rgb + texture2D(source, vUv - a).rgb) * 0.3162;
          c += (texture2D(source, vUv + b).rgb + texture2D(source, vUv - b).rgb) * 0.0703;
        }
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
  private readonly quad = new FullScreenQuad(this.material);

  constructor(private readonly output: FusedOutputFinishPass) {
    super();
    this.needsSwap = false;
  }

  override setSize(width: number, height: number) {
    const w = Math.max(1, Math.ceil(width / 4));
    const h = Math.max(1, Math.ceil(height / 4));
    this.glow.setSize(w, h);
    this.scratch.setSize(w, h);
  }

  override render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const { source, threshold, stepUV } = this.material.uniforms;
    source.value = read.texture;
    threshold.value = this.threshold;
    stepUV.value.set(1 / read.width, 1 / read.height);
    renderer.setRenderTarget(this.glow);
    this.quad.render(renderer);

    const spread = 0.7 + this.radius;
    source.value = this.glow.texture;
    threshold.value = 0;
    stepUV.value.set(spread / this.glow.width, 0);
    renderer.setRenderTarget(this.scratch);
    this.quad.render(renderer);

    source.value = this.scratch.texture;
    stepUV.value.set(0, spread / this.glow.height);
    renderer.setRenderTarget(this.glow);
    this.quad.render(renderer);
    this.output.uniforms.tGlow.value = this.glow.texture;
    this.output.uniforms.uBloom.value = this.strength;
  }

  override dispose() {
    this.glow.dispose();
    this.scratch.dispose();
    this.material.dispose();
    this.quad.dispose();
  }
}

export interface PostProcessingHandle {
  isActive: () => boolean;
  setSize: (width: number, height: number, pixelRatio: number) => void;
  applyQuality: (quality: GraphicsQuality) => void;
  setMode: (mode: PostProcessSceneMode) => void;
  render: (bypassForCutout: boolean) => void;
  dispose: () => void;
}

/**
 * Cinematic WebGL2 MSAA EffectComposer (Selective Bloom + Fused Tone Mapping/Micro-Sharpen/Grade).
 * Automatically bypasses cleanly on LOW quality or whenever hardware CSS3D alpha cutouts (YouTube/TV) are active.
 */
export function createPostProcessingPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  initialQuality: GraphicsQuality
): PostProcessingHandle | null {
  try {
    const isWebGL2 = renderer.capabilities.isWebGL2;
    const renderTarget = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
      type: isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples: isWebGL2 ? 2 : 0,
      depthBuffer: true,
    });

    const composer = new EffectComposer(renderer, renderTarget);
    const renderPass = new RenderPass(scene, camera);
    const finishPass = new FusedOutputFinishPass();
    const bloomPass = new QuarterBloomPass(finishPass);

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(finishPass);

    let enabled = initialQuality !== 'LOW';
    let currentQuality: GraphicsQuality = initialQuality;
    let currentMode: PostProcessSceneMode = 'LAB';

    const syncTuning = () => {
      const isUltra = currentQuality === 'ULTRA';
      const isHigh = currentQuality === 'HIGH';
      const isMed = currentQuality === 'MEDIUM';

      enabled = currentQuality !== 'LOW';
      bloomPass.enabled = isHigh || isUltra;
      if (!bloomPass.enabled) {
        finishPass.uniforms.uBloom.value = 0;
        finishPass.uniforms.tGlow.value = null;
      }

      if (currentMode === 'CLUB') {
        bloomPass.threshold = 0.8;
        bloomPass.strength = isUltra ? 0.48 : 0.38;
        bloomPass.radius = 0.62;
        finishPass.uniforms.uVignetteStrength.value = 0.24;
        finishPass.uniforms.uSaturation.value = 1.28;
        finishPass.uniforms.uVibrance.value = 0.28;
        finishPass.uniforms.uContrast.value = 1.09;
        finishPass.uniforms.uWarmth.value = -0.01;
      } else if (currentMode === 'COURTYARD') {
        // Keep street colours restrained so headlights, brakes and signs stand out.
        bloomPass.threshold = 1.08;
        bloomPass.strength = isUltra ? 0.40 : 0.32;
        bloomPass.radius = 0.32;
        finishPass.uniforms.uVignetteStrength.value = 0.095;
        finishPass.uniforms.uSaturation.value = 0.91;
        finishPass.uniforms.uVibrance.value = 0.065;
        finishPass.uniforms.uContrast.value = 1.025;
        finishPass.uniforms.uWarmth.value = 0.022;
      } else if (currentMode === 'BETUAH') {
        bloomPass.threshold = 1.80;
        bloomPass.strength = isUltra ? 0.14 : 0.10;
        bloomPass.radius = 0.40;
        finishPass.uniforms.uVignetteStrength.value = 0.11;
        finishPass.uniforms.uSaturation.value = 1.14;
        finishPass.uniforms.uVibrance.value = 0.22;
        finishPass.uniforms.uContrast.value = 1.11;
        finishPass.uniforms.uWarmth.value = 0.014;
      } else {
        // LAB interior: crisp readable monitors, rich color depth without pale haze
        bloomPass.threshold = 1.45;
        bloomPass.strength = isUltra ? 0.18 : 0.13;
        bloomPass.radius = 0.38;
        finishPass.uniforms.uVignetteStrength.value = 0.08;
        finishPass.uniforms.uSaturation.value = 1.15;
        finishPass.uniforms.uVibrance.value = 0.24;
        finishPass.uniforms.uContrast.value = 1.07;
        finishPass.uniforms.uWarmth.value = 0.015;
      }

      finishPass.uniforms.uSharpenAmount.value = isUltra ? 0.18 : isHigh ? 0.13 : isMed ? 0.08 : 0;
    };

    const setSize = (w: number, h: number, pixelRatio: number) => {
      const safeW = Math.max(1, w);
      const safeH = Math.max(1, h);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(safeW, safeH);
      finishPass.uniforms.uResolution.value.set(safeW * pixelRatio, safeH * pixelRatio);
    };

    syncTuning();
    setSize(width, height, renderer.getPixelRatio());

    let cssFallbackApplied = false;
    const setCssFallback = (active: boolean) => {
      const boost = active && currentMode !== 'COURTYARD';
      if (cssFallbackApplied === boost) return;
      cssFallbackApplied = boost;
      renderer.domElement.style.filter = boost ? 'saturate(1.22) contrast(1.06)' : '';
    };

    return {
      isActive: () => enabled,
      setSize,
      applyQuality: (quality: GraphicsQuality) => {
        currentQuality = quality;
        syncTuning();
      },
      setMode: (mode: PostProcessSceneMode) => {
        if (mode === currentMode) return;
        currentMode = mode;
        syncTuning();
      },
      render: (bypassForCutout: boolean) => {
        if (!enabled || bypassForCutout) {
          setCssFallback(true);
          renderer.render(scene, camera);
          return;
        }
        setCssFallback(false);
        composer.render();
      },
      dispose: () => {
        setCssFallback(false);
        bloomPass.dispose();
        finishPass.dispose();
        composer.dispose();
      },
    };
  } catch {
    return null;
  }
}
