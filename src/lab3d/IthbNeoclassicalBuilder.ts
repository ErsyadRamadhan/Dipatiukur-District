import { createBranchSpray, treeFoliage } from './TreeAssets';
import * as THREE from 'three';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface IthbSubBuildResult {
  group: THREE.Group;
  dispose: () => void;
  signAtlasOverflow: boolean;
}

const BRAND_URLS = {
  ithbBeasiswa: '/textures/unikom/brands/ithb_beasiswa_billboard.jpg',
  ithbProdi: '/textures/unikom/brands/ithb_prodi_banner.jpg',
} as const;

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function drawIthbShield(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, stroke = '#ffffff'): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = stroke;
  ctx.fillStyle = stroke;
  ctx.lineWidth = Math.max(2, s * 0.08);
  ctx.beginPath();
  ctx.moveTo(-s * 0.44, -s * 0.48);
  ctx.lineTo(s * 0.44, -s * 0.48);
  ctx.lineTo(s * 0.44, s * 0.08);
  ctx.quadraticCurveTo(s * 0.42, s * 0.42, 0, s * 0.56);
  ctx.quadraticCurveTo(-s * 0.42, s * 0.42, -s * 0.44, s * 0.08);
  ctx.closePath();
  ctx.stroke();

  // Cross bar
  ctx.fillRect(-s * 0.42, -s * 0.16, s * 0.84, s * 0.07);
  // Lighthouse silhouette
  ctx.beginPath();
  ctx.moveTo(-s * 0.12, s * 0.24);
  ctx.lineTo(-s * 0.08, -s * 0.26);
  ctx.lineTo(s * 0.08, -s * 0.26);
  ctx.lineTo(s * 0.12, s * 0.24);
  ctx.closePath();
  ctx.fill();
  // Lighthouse lantern dome
  ctx.beginPath();
  ctx.arc(0, -s * 0.3, s * 0.08, 0, Math.PI * 2);
  ctx.fill();
  // Wave below lighthouse
  ctx.beginPath();
  ctx.moveTo(-s * 0.3, s * 0.3);
  ctx.quadraticCurveTo(-s * 0.1, s * 0.18, s * 0.06, s * 0.28);
  ctx.quadraticCurveTo(s * 0.2, s * 0.36, s * 0.3, s * 0.26);
  ctx.lineWidth = Math.max(2, s * 0.07);
  ctx.stroke();
  ctx.restore();
}

/**
 * 1:1 Photorealistic Three.js builder for the ITHB Neoclassical Main Building
 * (`localZ = -36.0 .. -68.0`, facing East `+X` toward Jl. Dipati Ukur, mounted
 * inside `zone3` in `AkhbarToIthbRowBuilder.ts`) plus the diamond-grid stone
 * paving forecourt across the entire ITHB frontage (`localZ = -36.0 .. -88.0`).
 */
export function buildIthbNeoclassicalMain(renderer?: THREE.WebGLRenderer): IthbSubBuildResult {
  const group = new THREE.Group();
  group.name = 'IthbNeoclassicalMain';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  let disposed = false;

  const maxAniso = Math.min(4, renderer?.capabilities?.getMaxAnisotropy?.() ?? 4);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture | null>(t: T): T => {
    if (t) textures.push(t);
    return t;
  };

  const makeTex = (canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, repeat = false): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    if (repeat) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    tex.needsUpdate = true;
    return trackTex(tex);
  };

  const makePatternMat = (
    w: number,
    h: number,
    drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    opts?: {
      repeatX?: number;
      repeatY?: number;
      roughness?: number;
      metalness?: number;
    }
  ): THREE.MeshStandardMaterial => {
    const res = makeCanvas(w, h);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      drawFn(res.ctx, w, h);
      const rep = (opts?.repeatX ?? 1) !== 1 || (opts?.repeatY ?? 1) !== 1;
      tex = makeTex(res.canvas, opts?.repeatX ?? 1, opts?.repeatY ?? 1, rep);
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...(tex ? { map: tex } : {}),
        roughness: opts?.roughness ?? 0.72,
        metalness: opts?.metalness ?? 0.06,
      })
    );
  };

  const texLoader = typeof window !== 'undefined' && typeof Image !== 'undefined' ? new THREE.TextureLoader() : null;
  const makeImgBannerMat = (
    url: string,
    w: number,
    h: number,
    drawFallback: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  ): THREE.MeshStandardMaterial => {
    const res = makeCanvas(w, h);
    let fallbackTex: THREE.CanvasTexture | null = null;
    if (res) {
      drawFallback(res.ctx, w, h);
      fallbackTex = makeTex(res.canvas);
    }
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...(fallbackTex ? { map: fallbackTex } : {}),
        roughness: 0.48,
        metalness: 0.06,
      })
    );
    if (texLoader && typeof navigator !== 'undefined' && !/jsdom/i.test(navigator.userAgent)) {
      texLoader.load(
        url,
        (loaded) => {
          if (disposed) {
            loaded.dispose();
            return;
          }
          loaded.colorSpace = THREE.SRGBColorSpace;
          loaded.anisotropy = maxAniso;
          loaded.needsUpdate = true;
          trackTex(loaded);
          mat.map = loaded;
          mat.needsUpdate = true;
        },
        undefined,
        () => {
          // Keep crisp procedural canvas fallback
        }
      );
    }
    return mat;
  };

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = false
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addCyl = (
    parent: THREE.Object3D,
    rTop: number,
    rBot: number,
    h: number,
    seg: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = false
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rTop, rBot, h, seg)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const signAtlas = createSignAtlas(2048, 2048);

  const addSignPlane = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    matOrTile: THREE.Material | SignAtlasTile,
    rotY = Math.PI / 2
  ): THREE.Mesh => {
    const mesh =
      'u0' in matOrTile
        ? signAtlas.createSignMesh(w, h, matOrTile, trackGeo)
        : new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, h)), matOrTile);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  // =========================================================================
  // SHARED ARCHITECTURAL & PROCEDURAL MATERIALS (<= 20 TOTAL)
  // =========================================================================

  // 1. 512x512 Clean Bandung architectural diamond-grid paving: soft medium-grey natural flagstone + crisp off-white bands
  const diamondPavingMat = makePatternMat(
    512,
    512,
    (ctx, w, h) => {
      // Soft light-grey mortar base
      ctx.fillStyle = '#aeb0b2';
      ctx.fillRect(0, 0, w, h);

      // Subtle medium-grey natural river-stone flagstone pavers (low-contrast realistic stone, zero polka-dot noise)
      const stoneShades = ['#828588', '#8b8e91', '#797c7f', '#929597', '#86898c', '#7e8184', '#8f9294'];
      const cols = 12;
      const rows = 12;
      const cw = w / cols;
      const ch = h / rows;
      for (let r = -1; r <= rows; r++) {
        for (let c = -1; c <= cols; c++) {
          const seed = ((r + 7) * 37 + (c + 7) * 73) & 255;
          const ox = ((seed % 7) - 3) * 1.4;
          const oy = (((seed * 3) % 7) - 3) * 1.4;
          const cx = (c + 0.5) * cw + ox;
          const cy = (r + 0.5) * ch + oy;
          const radX = cw * (0.46 + (seed % 5) * 0.014);
          const radY = ch * (0.46 + ((seed * 5) % 5) * 0.014);

          ctx.fillStyle = stoneShades[seed % stoneShades.length];
          ctx.beginPath();
          const sides = 5 + (seed % 3);
          for (let i = 0; i < sides; i++) {
            const ang = (i / sides) * Math.PI * 2 + (seed % 5) * 0.12;
            const jitter = 0.86 + (((seed + i * 19) % 7) * 0.022);
            const px = cx + Math.cos(ang) * radX * jitter;
            const py = cy + Math.sin(ang) * radY * jitter;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(202, 204, 202, 0.55)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }

      // Crisp off-white concrete diagonal diamond grid bands (wrapping seamlessly across 512x512)
      ctx.strokeStyle = '#e0e1dd';
      ctx.lineWidth = 30;
      const drawDiag = (x0: number, y0: number, x1: number, y1: number) => {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      };
      // +45 deg & -45 deg bands (2 diamonds per tile)
      for (let k = -2; k <= 2; k++) {
        const off = k * 256;
        drawDiag(off, 0, off + 512, 512);
        drawDiag(off + 512, 0, off, 512);
      }
      // Subtle concrete groove shadow along the diagonal bands
      ctx.strokeStyle = 'rgba(72,76,82,0.18)';
      ctx.lineWidth = 1.5;
      for (let k = -2; k <= 2; k++) {
        const off = k * 256;
        drawDiag(off + 15, 0, off + 527, 512);
        drawDiag(off - 15, 0, off + 497, 512);
        drawDiag(off + 527, 0, off + 15, 512);
        drawDiag(off + 497, 0, off - 15, 512);
      }
    },
    { repeatX: 3.5, repeatY: 21, roughness: 0.88, metalness: 0.03 }
  );

  // 2. 512x512 Warm taupe-grey neoclassical plaster with subtle horizontal reveal lines
  const taupePlasterMat = makePatternMat(
    512,
    512,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      // Sunlit warm gray with cream highlights; keep the slate base distinct.
      grad.addColorStop(0, '#e1ded4');
      grad.addColorStop(0.5, '#d5d1c6');
      grad.addColorStop(1, '#c8c4b9');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural stucco variation
      for (let i = 0; i < 420; i++) {
        const sx = (i * 97) % w;
        const sy = (i * 53) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(40,42,45,0.035)';
        ctx.fillRect(sx, sy, 14 + (i % 18), 6 + (i % 10));
      }

      // Crisp subtle horizontal reveal grooves
      for (let y = 32; y < h; y += 64) {
        ctx.fillStyle = 'rgba(72,74,78,0.22)';
        ctx.fillRect(0, y, w, 2);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(0, y + 2, w, 1);
      }
    },
    { repeatX: 3, repeatY: 2, roughness: 0.78, metalness: 0.04 }
  );

  // 3. 512x512 Dark-grey rusticated ground-floor plinth with horizontal channel courses
  const plinthRusticatedMat = makePatternMat(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#54585d';
      ctx.fillRect(0, 0, w, h);
      const courses = 8;
      const ch = h / courses;
      for (let r = 0; r < courses; r++) {
        const y = Math.round(r * ch);
        ctx.fillStyle = r % 2 === 0 ? '#575b60' : '#505459';
        ctx.fillRect(0, y + 4, w, ch - 4);
        ctx.fillStyle = '#33363b';
        ctx.fillRect(0, y, w, 4);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(0, y + 4, w, 2);
      }
    },
    { repeatX: 4, repeatY: 1, roughness: 0.82, metalness: 0.06 }
  );

  // 4. 512x512 Tight-fitted dark Bandung split-face andesite masonry (boundary wall, Pos Security base, ramp planters)
  const stoneMasonryMat = makePatternMat(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#5c5e60';
      ctx.fillRect(0, 0, w, h);
      const shades = ['#484a4c', '#535558', '#3f4144', '#5d5f62', '#4c4e51', '#444649'];
      const cols = 9;
      const rows = 9;
      const cw = w / cols;
      const ch = h / rows;
      for (let r = -1; r <= rows; r++) {
        for (let c = -1; c <= cols; c++) {
          const seed = ((r + 5) * 41 + (c + 5) * 83) & 255;
          const cx = (c + 0.5) * cw + ((seed % 7) - 3) * 1.6;
          const cy = (r + 0.5) * ch + (((seed * 3) % 7) - 3) * 1.6;
          ctx.fillStyle = shades[seed % shades.length];
          ctx.beginPath();
          const sides = 5 + (seed % 3);
          for (let i = 0; i < sides; i++) {
            const ang = (i / sides) * Math.PI * 2 + (seed % 4) * 0.16;
            const rad = 0.54 * Math.min(cw, ch) * (0.88 + ((seed + i * 17) % 5) * 0.025);
            const px = cx + Math.cos(ang) * rad * 1.12;
            const py = cy + Math.sin(ang) * rad * 1.05;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(138, 140, 142, 0.55)';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
      }
    },
    { repeatX: 2.5, repeatY: 1.4, roughness: 0.9, metalness: 0.04 }
  );

  // 5. 512x512 Multi-pane white-mullion Georgian sash window texture (reused across all bays!)
  const georgianWindowMat = makePatternMat(
    512,
    512,
    (ctx, w, h) => {
      // Outer white casing
      ctx.fillStyle = '#ecece8';
      ctx.fillRect(0, 0, w, h);

      // Deep reflective dark interior glass with subtle sky sheen
      const pad = 26;
      const gw = w - pad * 2;
      const gh = h - pad * 2;
      const glassGrad = ctx.createLinearGradient(0, pad, w, h - pad);
      glassGrad.addColorStop(0, '#22313f');
      glassGrad.addColorStop(0.45, '#17222c');
      glassGrad.addColorStop(1, '#101820');
      ctx.fillStyle = glassGrad;
      ctx.fillRect(pad, pad, gw, gh);

      // Subtle diagonal sky reflection streak
      ctx.fillStyle = 'rgba(186, 214, 238, 0.14)';
      ctx.beginPath();
      ctx.moveTo(pad, pad + gh * 0.22);
      ctx.lineTo(pad + gw * 0.65, pad);
      ctx.lineTo(pad + gw * 0.88, pad);
      ctx.lineTo(pad, pad + gh * 0.45);
      ctx.closePath();
      ctx.fill();

      // Crisp 4x4 Georgian white muntin grid
      ctx.fillStyle = '#f1f1ed';
      const cols = 4;
      const rows = 4;
      for (let c = 1; c < cols; c++) {
        const mx = Math.round(pad + (gw * c) / cols) - 5;
        ctx.fillRect(mx, pad, 10, gh);
      }
      for (let r = 1; r < rows; r++) {
        const my = Math.round(pad + (gh * r) / rows) - (r === 2 ? 8 : 5);
        ctx.fillRect(pad, my, gw, r === 2 ? 16 : 10);
      }

      // Inner shadow rim around casing
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 5;
      ctx.strokeRect(pad, pad, gw, gh);
    },
    { roughness: 0.24, metalness: 0.34 }
  );

  // Shared solid architectural PBR materials
  const whiteTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.48, metalness: 0.08 }));
  const columnTaupeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xded8c7, roughness: 0.63, metalness: 0.06 }));
  const blackGraniteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.22, metalness: 0.26 }));
  const timberDoorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6f3e1c, roughness: 0.58, metalness: 0.06 }));
  const atmDoorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb16a3e, roughness: 0.60, metalness: 0.04 }));
  const darkMetalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.46, metalness: 0.52 }));
  const concretePoleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa7aba8, roughness: 0.82, metalness: 0.08 }));
  const plnGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f7d52, roughness: 0.52, metalness: 0.2 }));
  const shopGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c2e3d,
      roughness: 0.16,
      metalness: 0.34,
      transparent: true,
      opacity: 0.64,
    })
  );
  const warmGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe4b3,
      emissive: 0xffb84d,
      emissiveIntensity: 0.65,
      roughness: 0.3,
    })
  );
  const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2e6129, roughness: 0.82, metalness: 0.02 }));
  const orangeBinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.06 }));
  const blueBinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.08 }));

  // The freestanding scholarship board and the annex banner are distinct from ATM BCA.
  const beasiswaMat = makeImgBannerMat(BRAND_URLS.ithbBeasiswa, 512, 288, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#162454');
    grad.addColorStop(1, '#243c88');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    drawIthbShield(ctx, 64, 72, 76, '#ffffff');
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('INSTITUT', 112, 48);
    ctx.fillText('TEKNOLOGI', 112, 72);
    ctx.fillText('HARAPAN', 112, 96);
    ctx.fillText('BANGSA', 112, 120);
    ctx.font = '700 15px Arial, sans-serif';
    ctx.fillStyle = '#dbeafe';
    ctx.fillText('KULIAH SERU', 368, 56);
    ctx.fillText('KARIER LANCAR', 362, 76);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 19px Arial, sans-serif';
    ctx.fillText('Daftar sekarang dan raih', 28, 168);
    ctx.font = '900 27px Arial, sans-serif';
    ctx.fillText('Beasiswa', 28, 204);
    ctx.fillStyle = '#fde047';
    ctx.fillText('Rp. 20 juta', 160, 204);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 23px Arial, sans-serif';
    ctx.fillText('+ Free', 28, 240);
    ctx.fillStyle = '#fde047';
    ctx.fillText('Study Tour Singapore', 108, 240);
  });

  const prodiMat = makeImgBannerMat(BRAND_URLS.ithbProdi, 512, 224, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1e40af');
    grad.addColorStop(0.65, '#172554');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    drawIthbShield(ctx, 42, 46, 46, '#ffffff');
    ctx.fillStyle = '#fde047';
    ctx.textAlign = 'center';
    ctx.font = '900 20px Arial, sans-serif';
    ctx.fillText('RAIH KARIER GLOBAL DENGAN', 300, 36);
    ctx.fillText('PILIHAN PRODI SARJANA TERBAIK', 300, 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText('DKV  •  Online Business  •  Sistem Informasi', 296, 88);
    ctx.fillText('Teknik Industri  •  Manajemen  •  Akuntansi  •  Informatika', 296, 108);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(116, 124, 372, 58);
    ctx.fillStyle = '#f472b6';
    ctx.font = '900 28px Arial, sans-serif';
    ctx.fillText('3+1', 162, 160);
    ctx.fillText('67%', 286, 160);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 11px Arial, sans-serif';
    ctx.fillText('BEKERJA SEBELUM LULUS', 286, 174);
    ctx.fillText('SERTIFIKASI PROFESI', 420, 152);
    ctx.fillText('INTERNASIONAL', 420, 168);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText('ithb.ac.id   •   0812 1405 1772', 300, 206);
  });

  // =========================================================================
  // SIGN ATLAS TILES (ALL PROCEDURAL SIGNS & BANNERS IN ONE 2048x2048 ATLAS)
  // =========================================================================
  const entablatureTile = signAtlas.addTile(768, 96, (ctx, w, h) => {
    ctx.fillStyle = '#e4dfd1';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, 0, w, 5);
    ctx.fillRect(0, h - 5, w, 5);
    ctx.font = 'bold 37px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Subtle 3D relief drop shadow (maxWidth guarantees full text never clips first 'I' or last 'A')
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillText('INSTITUT TEKNOLOGI HARAPAN BANGSA', w / 2 + 1.5, h / 2 + 2.5, w - 36);
    ctx.fillStyle = '#1b1e23';
    ctx.fillText('INSTITUT TEKNOLOGI HARAPAN BANGSA', w / 2, h / 2, w - 36);
  });

  const atmBcaTile = signAtlas.addTile(256, 192, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0f2c75');
    grad.addColorStop(1, '#1e40af');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, h - 24, w, 24);
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRIMA  •  VISA  •  MASTERCARD', w / 2, h - 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 50px Arial, sans-serif';
    ctx.fillText('ATM', w / 2, 70);
    ctx.font = 'italic 900 60px Arial, sans-serif';
    ctx.fillText('BCA', w / 2, 134);
  });

  const atmInteriorTile = signAtlas.addTile(192, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, h - 22, w, 22);
    ctx.font = '900 32px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ATM', w / 2, 46);
    ctx.font = 'italic 900 38px Arial, sans-serif';
    ctx.fillText('BCA', w / 2, 86);
  });

  const mmBannerTile = signAtlas.addTile(384, 192, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#7e22ce');
    grad.addColorStop(0.55, '#6b21a8');
    grad.addColorStop(1, '#3b2478');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Gold top ribbon
    ctx.fillStyle = '#facc15';
    ctx.fillRect(108, 28, 250, 18);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '800 14px Arial, sans-serif';
    ctx.fillText('Tingkatkan Kariermu Sekarang!', 236, 20);
    ctx.fillStyle = '#3b0764';
    ctx.font = '900 11px Arial, sans-serif';
    ctx.fillText('MAGISTER MANAJEMEN HARAPAN BANGSA', 233, 41);
    // Left silhouette card
    ctx.fillStyle = '#f3e8ff';
    ctx.fillRect(12, 48, 86, 132);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(55, 86, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(30, 108, 50, 72);
    // Main white copy
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = '800 20px Arial, sans-serif';
    ctx.fillText('Kuliah sambil', 114, 82);
    ctx.fillText('tetap bekerja!', 114, 104);
    ctx.fillStyle = '#fde047';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('Rp. 30 juta', 114, 142);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px Arial, sans-serif';
    ctx.fillText('12-18 bulan', 256, 120);
    ctx.font = '600 11px Arial, sans-serif';
    ctx.fillStyle = '#e9d5ff';
    ctx.fillText('0812 1405 1772', 258, 168);
  });

  const akreditasiTile = signAtlas.addTile(384, 112, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#1e3a8a');
    grad.addColorStop(0.5, '#1d4ed8');
    grad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    drawIthbShield(ctx, 32, 56, 44, '#ffffff');
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = '800 9px Arial, sans-serif';
    ctx.fillText('INSTITUT', 58, 38);
    ctx.fillText('TEKNOLOGI', 58, 50);
    ctx.fillText('HARAPAN', 58, 62);
    ctx.fillText('BANGSA', 58, 74);
    ctx.textAlign = 'center';
    ctx.font = 'italic 700 20px Georgia, serif';
    ctx.fillText('Selamat & Bangga', 194, 34);
    ctx.font = '700 11px Arial, sans-serif';
    ctx.fillStyle = '#dbeafe';
    ctx.fillText('atas diraihnya Akreditasi Unggul', 194, 54);
    ctx.font = '600 9px Arial, sans-serif';
    ctx.fillText('Pendidikan berkualitas tinggi & berstandar global', 194, 74);
    // Twin gold UNGGUL seals
    for (const sx of [302, 354]) {
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(sx, 58, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 9px Arial, sans-serif';
      ctx.fillText('UNGGUL', sx, 61);
    }
  });

  const plnWarningTile = signAtlas.addTile(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2f7d52';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(w * 0.56, 16);
    ctx.lineTo(w * 0.28, 68);
    ctx.lineTo(w * 0.5, 68);
    ctx.lineTo(w * 0.4, 112);
    ctx.lineTo(w * 0.74, 56);
    ctx.lineTo(w * 0.52, 56);
    ctx.closePath();
    ctx.fill();
  });

  const posSecurityTile = signAtlas.addTile(192, 64, (ctx, w, h) => {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POS SECURITY', w / 2, h / 2);
  });

  // =========================================================================
  // 1. DIAMOND-GRID STONE PAVING FORECOURT (ENTIRE ITHB FRONTAGE -36 .. -88)
  // =========================================================================
  // Cut the opening out of the apron itself. Otherwise the horizontal paving
  // hides the descending driveway, even though a ramp mesh exists underneath.
  const basement = {
    z: -66.72, halfWidth: 1.31, streetX: -2.8, backX: -12.5,
    streetY: 0.02, bottomY: -1.06,
  } as const;
  const rampNorth = basement.z + basement.halfWidth;
  const rampSouth = basement.z - basement.halfWidth;
  const addApron = (x0: number, x1: number, z0: number, z1: number) => {
    const x = (x0 + x1) / 2;
    const z = (z0 + z1) / 2;
    const paving = addBox(group, x1 - x0, 0.12, z1 - z0, x, -0.04, z, diamondPavingMat);
    // Keep the diagonal pattern in the same phase across the three slabs.
    const points = paving.geometry.getAttribute('position');
    const normals = paving.geometry.getAttribute('normal');
    const uv = paving.geometry.getAttribute('uv');
    for (let i = 0; i < points.count; i += 1) {
      if (normals.getY(i) > 0.99) {
        uv.setXY(i, (x + points.getX(i) + 8.6) / 8.6, (-36 - z - points.getZ(i)) / 52);
      }
    }
  };
  addApron(-8.6, 0, rampNorth, -36);
  addApron(-8.6, 0, -88, rampSouth);
  addApron(basement.streetX, 0, rampSouth, rampNorth);

  // =========================================================================
  // 2. LEFT STONE BOUNDARY WALL + BLACK GATE + SHADE TREE + SCHOLARSHIP BOARD
  // =========================================================================
  // North boundary stone wall + white concrete coping cap
  addBox(group, 5.6, 2.7, 0.38, -4.6, 1.35, -36.2, stoneMasonryMat, true);
  addBox(group, 5.75, 0.14, 0.48, -4.6, 2.75, -36.2, whiteTrimMat);
  // West stone wall behind left parking bays + recessed dark metal vent gate
  addBox(group, 0.42, 2.7, 6.2, -7.2, 1.35, -39.1, stoneMasonryMat, true);
  addBox(group, 0.52, 0.14, 6.3, -7.2, 2.75, -39.1, whiteTrimMat);
  // Recessed black gate set against the stone return under the road-side sign.
  // Keep its footprint; the frame and narrow pickets are façade detailing.
  addBox(group, 0.12, 1.50, 1.45, -6.95, 1.15, -37.70, darkMetalMat);
  for (const z of [-38.36, -37.04]) {
    addBox(group, 0.05, 1.55, 0.075, -6.873, 1.15, z, darkMetalMat);
  }
  for (const y of [0.44, 1.06, 1.86]) {
    addBox(group, 0.05, 0.06, 1.37, -6.862, y, -37.70, darkMetalMat);
  }
  for (let i = 0; i < 9; i += 1) {
    addBox(group, 0.035, 1.39, 0.035, -6.87, 1.15, -38.30 + i * 0.15, darkMetalMat);
  }

  // Large roadside shade tree at North-East corner (localZ = -36.6)
  addCyl(group, 0.22, 0.34, 4.8, 10, -1.7, 2.4, -36.6, timberDoorMat, true);
  const b1 = addCyl(group, 0.12, 0.18, 2.6, 8, -2.35, 5.2, -37.2, timberDoorMat);
  b1.rotation.z = 0.48;
  b1.rotation.x = -0.25;
  const b2 = addCyl(group, 0.12, 0.16, 2.4, 8, -1.1, 5.1, -36.1, timberDoorMat);
  b2.rotation.z = -0.42;
  const canopyOffsets: Array<[number, number, number, number, boolean]> = [
    [-2.0, 6.8, -37.0, 2.5, true],
    [-3.6, 7.6, -38.4, 2.2, true],
    [-0.7, 6.4, -36.4, 1.9, false],
    [-2.8, 8.6, -37.3, 2.1, false],
    [-4.8, 7.2, -39.6, 1.8, false],
  ];
  for (const [cx, cy, cz, rad, cast] of canopyOffsets) {
    const crown = new THREE.Mesh(trackGeo(createBranchSpray(2 * rad)), treeFoliage(foliageMat));
    crown.position.set(cx, cy, cz);
    crown.scale.set(1.15, 0.78, 1.15);
    crown.castShadow = cast;
    crown.receiveShadow = true;
    group.add(crown);
  }

  // Freestanding scholarship board beneath the roadside tree, between
  // Martabak and the attached ATM pavilion as seen from across the street.
  addCyl(group, 0.09, 0.11, 5.5, 8, -2.55, 2.75, -36.25, darkMetalMat);
  addCyl(group, 0.09, 0.11, 5.5, 8, -6.25, 2.75, -36.25, darkMetalMat);
  // A broad, freestanding navy panel under the roadside canopy dominates
  // the oblique approach; keep its feet in the existing boundary strip.
  addBox(group, 6.72, 3.72, 0.22, -4.4, 4.46, -36.2, darkMetalMat, true);
  addSignPlane(group, 6.56, 3.56, -4.4, 4.46, -36.07, beasiswaMat, 0);
  addSignPlane(group, 6.56, 3.56, -4.4, 4.46, -36.33, beasiswaMat, Math.PI);

  // =========================================================================
  // 3. BCA ANNEX: the low, attached canopy directly left of the portico
  // =========================================================================
  // Run the slate base and flat cream fascia directly into the classical
  // building, rather than a small kiosk separated by blank paving.
  const bcaFrontage = new THREE.Group();
  bcaFrontage.name = 'IthbAttachedBcaAnnex';
  group.add(bcaFrontage);
  const bcaZ = -44.4;
  addBox(bcaFrontage, 3.49, 3.15, 8.96, -6.75, 1.575, bcaZ, plinthRusticatedMat, true);
  addBox(bcaFrontage, 4.22, 0.54, 9.43, -6.35, 3.42, bcaZ, taupePlasterMat, true);
  addBox(bcaFrontage, 4.32, 0.12, 9.52, -6.32, 3.74, bcaZ, whiteTrimMat);
  addBox(bcaFrontage, 4.29, 0.10, 9.49, -6.33, 3.12, bcaZ, whiteTrimMat);
  // The short slate return connects the left edge to the existing stone
  // boundary, behind the road-side parking rather than across its entrance.
  addBox(bcaFrontage, 0.42, 2.7, 1.0, -7.20, 1.35, -39.6, stoneMasonryMat, true);
  addBox(bcaFrontage, 0.52, 0.14, 1.0, -7.20, 2.75, -39.6, whiteTrimMat);

  addBox(bcaFrontage, 0.25, 2.55, 7.25, -4.96, 1.28, bcaZ, darkMetalMat);
  addBox(bcaFrontage, 0.10, 2.48, 7.08, -4.81, 1.28, bcaZ, shopGlassMat);
  // Orange-toned timber leaf and darker upright frame within the ATM glass front.
  addBox(bcaFrontage, 0.13, 2.44, 1.06, -4.746, 1.24, -44.95, darkMetalMat);
  addBox(bcaFrontage, 0.08, 2.26, 0.84, -4.655, 1.19, -44.95, atmDoorMat);
  addBox(bcaFrontage, 0.035, 0.40, 0.035, -4.596, 1.15, -44.62, concretePoleMat);
  // Horizontal transom separates the tall storefront panes from the clerestory.
  addBox(bcaFrontage, 0.10, 0.10, 7.19, -4.737, 2.54, bcaZ, darkMetalMat);
  for (const mz of [-41.05, -42.70, -44.40, -46.12, -47.83]) {
    addBox(bcaFrontage, 0.10, 0.37, 0.055, -4.724, 2.86, mz, darkMetalMat);
  }
  for (const mz of [-41.05, -42.70, -44.40, -46.12, -47.83]) {
    addBox(bcaFrontage, 0.14, 2.52, 0.08, -4.75, 1.28, mz, concretePoleMat);
  }
  for (const tz of [-42.0, -44.4, -46.8]) {
    addBox(bcaFrontage, 0.10, 0.34, 1.25, -4.76, 2.86, tz, shopGlassMat);
    addCyl(bcaFrontage, 0.09, 0.09, 0.05, 8, -4.64, 3.06, tz, warmGlowMat);
  }
  addSignPlane(bcaFrontage, 0.95, 0.64, -4.89, 1.48, -46.5, atmInteriorTile);

  // The blue ATM BCA lightbox stays attached to its fascia and distinct
  // from the freestanding scholarship board to the left.
  addBox(bcaFrontage, 0.18, 0.93, 1.23, -4.42, 4.21, -43.45, blueBinMat, true);
  addBox(bcaFrontage, 0.21, 0.05, 1.26, -4.42, 3.755, -43.45, whiteTrimMat);
  addSignPlane(bcaFrontage, 1.19, 0.89, -4.319, 4.21, -43.45, atmBcaTile);

  // Rooftop white parabolic satellite dish on tripod (localZ = -46.2)
  const dishPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.05),
    new THREE.Vector2(0.56, 0.17),
    new THREE.Vector2(0.78, 0.36),
  ];
  const dishGeo = trackGeo(new THREE.LatheGeometry(dishPoints, 14));
  const dishMesh = new THREE.Mesh(dishGeo, concretePoleMat);
  dishMesh.position.set(-5.35, 4.38, -46.25);
  dishMesh.rotation.z = -1.05;
  dishMesh.rotation.y = 0.32;
  dishMesh.receiveShadow = true;
  group.add(dishMesh);
  // Tripod legs & LNB feed horn arm
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + 0.4;
    const leg = addCyl(group, 0.025, 0.03, 0.9, 6, -5.4 + Math.cos(ang) * 0.22, 4.1, -46.25 + Math.sin(ang) * 0.22, darkMetalMat);
    leg.rotation.z = Math.cos(ang) * 0.36;
    leg.rotation.x = -Math.sin(ang) * 0.36;
  }
  const lnbArm = addCyl(group, 0.02, 0.02, 0.78, 6, -4.98, 4.65, -46.15, darkMetalMat);
  lnbArm.rotation.z = -0.95;

  // Blue "RAIH KARIER GLOBAL / PRODI SARJANA TERBAIK" banner above ATM roof
  addBox(group, 0.14, 2.2, 6.18, -7.86, 5.1, -48.1, darkMetalMat);
  addSignPlane(group, 6.08, 2.1, -7.77, 5.1, -48.1, prodiMat);

  // =========================================================================
  // 4. GRAND 4-STORY NEOCLASSICAL MAIN BUILDING (localZ = -42.2 .. -68.0)
  // =========================================================================
  // End the lower facade at the parking portal rather than bury the mouth
  // inside an opaque building box. Upper floors bridge over the opening.
  const mainNorth = -42.2;
  const mainSouth = -68;
  const fullLowerSpan = mainNorth - rampNorth;
  addBox(group, 12.2, 11.9, fullLowerSpan, -14.3, 5.95, (mainNorth + rampNorth) / 2, taupePlasterMat, true);
  addBox(group, 12.2, 8.3, rampNorth - mainSouth, -14.3, 7.75, (rampNorth + mainSouth) / 2, taupePlasterMat, true);
  addBox(group, 0.32, 3.6, fullLowerSpan, -8.14, 1.8, (mainNorth + rampNorth) / 2, plinthRusticatedMat);
  addBox(group, 0.46, 0.16, 26.0, -8.08, 3.64, -55.1, whiteTrimMat);

  // Helper: crisp ExtrudeGeometry triangular window pediment (no ConeGeometry!)
  const winPedShape = new THREE.Shape();
  winPedShape.moveTo(-1.26, 0);
  winPedShape.lineTo(1.26, 0);
  winPedShape.lineTo(0, 0.64);
  winPedShape.closePath();
  const sharedWinPedGeo = trackGeo(
    new THREE.ExtrudeGeometry(winPedShape, { depth: 0.32, bevelEnabled: false })
  );
  sharedWinPedGeo.rotateY(Math.PI / 2);

  // Helper: semicircular arch doorway / fanlight frame
  const addArchedOpening = (x: number, yBase: number, z: number, halfW: number, rectH: number, isDoor: boolean) => {
    // Dark recessed interior or Georgian glass
    addBox(group, 0.22, rectH, halfW * 2, x - 0.04, yBase + rectH / 2, z, isDoor ? timberDoorMat : georgianWindowMat);
    // White side casing & sill
    addBox(group, 0.18, rectH, 0.14, x + 0.04, yBase + rectH / 2, z - halfW - 0.05, whiteTrimMat);
    addBox(group, 0.18, rectH, 0.14, x + 0.04, yBase + rectH / 2, z + halfW + 0.05, whiteTrimMat);
    addBox(group, 0.24, 0.14, halfW * 2 + 0.34, x + 0.05, yBase + rectH + 0.04, z, whiteTrimMat);
    // Semicircular fanlight glass & white molded arch ring
    const fanGeo = trackGeo(new THREE.CircleGeometry(halfW * 0.94, 14, 0, Math.PI));
    fanGeo.rotateY(Math.PI / 2);
    const fanMesh = new THREE.Mesh(fanGeo, isDoor ? darkMetalMat : georgianWindowMat);
    fanMesh.position.set(x + 0.01, yBase + rectH + 0.1, z);
    group.add(fanMesh);
    // Timber fanlight muntins silhouette against the recessed, dark opening.
    const hubY = yBase + rectH + 0.1;
    for (const a of [Math.PI / 6, Math.PI / 3, Math.PI / 2, 2 * Math.PI / 3, 5 * Math.PI / 6]) {
      const len = halfW * 0.91;
      const spoke = addBox(group, 0.04, len, 0.043, x + 0.045,
        hubY + Math.sin(a) * len * 0.5, z + Math.cos(a) * len * 0.5, timberDoorMat);
      spoke.rotation.x = Math.PI / 2 - a;
    }

    const archOuter = new THREE.Shape();
    archOuter.absarc(0, 0, halfW + 0.14, 0, Math.PI, false);
    archOuter.absarc(0, 0, halfW - 0.02, Math.PI, 0, true);
    archOuter.closePath();
    const archGeo = trackGeo(new THREE.ExtrudeGeometry(archOuter, { depth: 0.18, bevelEnabled: false, curveSegments: 14 }));
    archGeo.rotateY(Math.PI / 2);
    const archMesh = new THREE.Mesh(archGeo, whiteTrimMat);
    archMesh.position.set(x - 0.04, yBase + rectH + 0.1, z);
    group.add(archMesh);
  };

  // Arched wood doorway to the right of ATM BCA pavilion (localZ = -49.8)
  addArchedOpening(-8.08, 0.1, -49.8, 0.92, 1.95, true);

  // Tall 2-story smooth engaged neoclassical columns with base rings & Corinthian capitals
  for (const pz of [-42.75, -46.35, -49.75, -59.85, -63.35, -66.85]) {
    addBox(group, 0.62, 0.24, 0.62, -7.98, 3.82, pz, whiteTrimMat);
    addCyl(group, 0.31, 0.34, 0.16, 12, -7.98, 4.02, pz, whiteTrimMat);
    addCyl(group, 0.24, 0.28, 6.85, 14, -7.98, 7.52, pz, columnTaupeMat, true);
    // 2-tier Corinthian capital
    addCyl(group, 0.36, 0.26, 0.36, 12, -7.98, 11.1, pz, whiteTrimMat);
    addBox(group, 0.74, 0.18, 0.74, -7.98, 11.36, pz, whiteTrimMat);
  }

  // 2nd-Floor pedimented Georgian windows + 3rd-Floor Georgian windows
  for (const wz of [-44.55, -48.05, -61.6, -65.1]) {
    // 2nd-floor Georgian window
    addBox(group, 0.16, 2.7, 2.08, -8.12, 6.95, wz, georgianWindowMat);
    addBox(group, 0.28, 0.16, 2.34, -8.06, 5.54, wz, whiteTrimMat);
    addBox(group, 0.26, 0.2, 2.42, -8.06, 8.38, wz, whiteTrimMat);
    const wPed = new THREE.Mesh(sharedWinPedGeo, whiteTrimMat);
    wPed.position.set(-8.22, 8.48, wz);
    wPed.receiveShadow = true;
    group.add(wPed);

    // 3rd-floor Georgian window
    addBox(group, 0.16, 1.48, 2.04, -8.12, 10.18, wz, georgianWindowMat);
    addBox(group, 0.24, 0.14, 2.24, -8.08, 9.4, wz, whiteTrimMat);
    addBox(group, 0.24, 0.14, 2.24, -8.08, 10.98, wz, whiteTrimMat);
  }

  // 4 central 3rd-floor Georgian windows peeking above the grand portico
  for (const cz of [-51.5, -53.7, -55.9, -58.1]) {
    addBox(group, 0.16, 1.45, 1.68, -8.12, 10.18, cz, georgianWindowMat);
    addBox(group, 0.22, 0.14, 1.84, -8.08, 10.96, cz, whiteTrimMat);
  }

  // Main classical stepped projecting cornice (y = 11.5 .. 12.15)
  addBox(group, 12.8, 0.36, 26.3, -14.1, 11.68, -55.1, whiteTrimMat, true);
  addBox(group, 13.2, 0.26, 26.6, -13.95, 11.98, -55.1, whiteTrimMat);

  // 4th-Floor stepped attic floor & dormer window row (y = 12.1 .. 15.8)
  addBox(group, 11.5, 2.2, 25.0, -14.55, 13.2, -55.1, taupePlasterMat);
  addBox(group, 12.0, 0.38, 25.6, -14.3, 14.48, -55.1, whiteTrimMat);
  // Flanking small dormer windows on left & right attic wings
  for (const dz of [-43.6, -45.4, -47.3, -49.1, -60.5, -62.3, -64.2, -66.0]) {
    addBox(group, 0.18, 0.96, 1.04, -8.78, 13.15, dz, georgianWindowMat);
    addBox(group, 0.24, 0.12, 1.24, -8.74, 13.68, dz, whiteTrimMat);
  }

  // Central raised attic pavilion (4 tall Georgian windows + classical crown)
  addBox(group, 11.8, 3.35, 9.6, -14.2, 13.8, -54.8, taupePlasterMat, true);
  addBox(group, 12.3, 0.34, 10.1, -14.0, 12.25, -54.8, whiteTrimMat);
  addBox(group, 12.4, 0.42, 10.2, -13.95, 15.65, -54.8, whiteTrimMat);
  for (const az of [-51.5, -53.7, -55.9, -58.1]) {
    addBox(group, 0.18, 1.95, 1.65, -8.28, 13.88, az, georgianWindowMat);
    addBox(group, 0.24, 0.14, 1.84, -8.24, 14.92, az, whiteTrimMat);
  }

  // South projecting neoclassical end bay bridging cleanly to Green-Glass Tower at localZ = -68.0
  // Starts above the open basement vehicle ramp arch (y = 3.45 .. 14.2) so the tunnel stays recessed!
  addBox(group, 11.4, 10.75, 2.35, -12.5, 8.825, -66.82, taupePlasterMat, true);
  addBox(group, 11.9, 0.42, 2.55, -12.25, 11.85, -66.82, whiteTrimMat);
  addBox(group, 11.6, 0.38, 2.48, -12.4, 14.42, -66.82, whiteTrimMat);
  // End-bay 2nd & 3rd floor Georgian windows
  addBox(group, 0.16, 2.6, 1.78, -6.78, 7.0, -66.82, georgianWindowMat);
  const endPed = new THREE.Mesh(sharedWinPedGeo, whiteTrimMat);
  endPed.position.set(-6.9, 8.42, -66.82);
  endPed.scale.set(1, 0.85, 0.82);
  group.add(endPed);
  addBox(group, 0.16, 1.38, 1.72, -6.78, 10.15, -66.82, georgianWindowMat);

  // =========================================================================
  // 5. ICONIC GRAND CENTRAL PORTICO (centered at localZ = -54.8)
  // =========================================================================
  // Polished black granite steps & landing
  addBox(group, 4.45, 0.14, 10.2, -5.98, 0.07, -54.8, blackGraniteMat);
  addBox(group, 4.15, 0.14, 9.7, -6.12, 0.21, -54.8, blackGraniteMat);

  // Road-facing portico: stout round shafts with a distinctly flared, scalloped
  // capital. Reuse one relief geometry; only the silhouette needs fine detail.
  const leafProfile = [
    new THREE.Vector2(0.34, 0), new THREE.Vector2(0.37, 0.09),
    new THREE.Vector2(0.47, 0.19), new THREE.Vector2(0.52, 0.34),
    new THREE.Vector2(0.47, 0.40),
  ];
  const capitalGeo = trackGeo(new THREE.LatheGeometry(leafProfile, 48));
  const points = capitalGeo.getAttribute('position');
  for (let n = 0; n < points.count; n++) {
    const x = points.getX(n), y = points.getY(n), z = points.getZ(n);
    const relief = 1 + 0.085 * Math.sin(Math.PI * y / 0.4) *
      Math.cos(12 * Math.atan2(z, x));
    points.setXYZ(n, x * relief, y, z * relief);
  }
  capitalGeo.computeVertexNormals();

  for (const cz of [-50.30, -53.30, -56.30, -59.30]) {
    addBox(group, 1.04, 0.32, 1.04, -4.35, 0.16, cz, blackGraniteMat);
    addBox(group, 1.02, 0.14, 1.02, -4.35, 0.39, cz, whiteTrimMat);
    addCyl(group, 0.49, 0.52, 0.17, 20, -4.35, 0.545, cz, whiteTrimMat);
    addCyl(group, 0.36, 0.46, 5.12, 22, -4.35, 3.19, cz, columnTaupeMat, true);
    addCyl(group, 0.41, 0.38, 0.14, 20, -4.35, 5.82, cz, whiteTrimMat);
    const capital = new THREE.Mesh(capitalGeo, columnTaupeMat);
    capital.position.set(-4.35, 5.89, cz);
    capital.castShadow = capital.receiveShadow = true;
    group.add(capital);
    addBox(group, 1.09, 0.18, 1.09, -4.35, 6.38, cz, whiteTrimMat);
  }

  // A continuous light fascia reads from the far curb. Keep the letters on
  // the +X street face ahead of the frieze, between its two cornice bands.
  addBox(group, 4.45, 0.92, 10.95, -6.0, 6.91, -54.8, taupePlasterMat, true);
  addBox(group, 4.68, 0.14, 11.10, -5.92, 6.46, -54.8, whiteTrimMat);
  addBox(group, 4.72, 0.20, 11.20, -5.90, 7.40, -54.8, whiteTrimMat);
  for (const lz of [-51.8, -54.8, -57.8]) {
    addCyl(group, 0.12, 0.12, 0.04, 8, -5.85, 6.38, lz, warmGlowMat);
  }
  addSignPlane(group, 10.64, 0.75, -3.75, 6.94, -54.8, entablatureTile);

  // Broad low pediment: pale moulded frame around a nearly full-width
  // recessed tympanum, rather than a steep little triangular gable.
  const porticoPedShape = new THREE.Shape();
  porticoPedShape.moveTo(-5.60, 0);
  porticoPedShape.lineTo(5.60, 0);
  porticoPedShape.lineTo(0, 1.75);
  porticoPedShape.closePath();
  const porticoPedGeo = trackGeo(
    new THREE.ExtrudeGeometry(porticoPedShape, { depth: 4.53, bevelEnabled: false })
  );
  porticoPedGeo.rotateY(Math.PI / 2);
  const porticoPedMesh = new THREE.Mesh(porticoPedGeo, whiteTrimMat);
  porticoPedMesh.position.set(-8.15, 7.50, -54.8);
  porticoPedMesh.castShadow = porticoPedMesh.receiveShadow = true;
  group.add(porticoPedMesh);

  const tympShape = new THREE.Shape();
  tympShape.moveTo(-4.68, 0);
  tympShape.lineTo(4.68, 0);
  tympShape.lineTo(0, 1.36);
  tympShape.closePath();
  const tympGeo = trackGeo(new THREE.ExtrudeGeometry(tympShape, { depth: 0.06, bevelEnabled: false }));
  tympGeo.rotateY(Math.PI / 2);
  const tympMesh = new THREE.Mesh(tympGeo, taupePlasterMat);
  tympMesh.position.set(-3.63, 7.65, -54.8);
  tympMesh.receiveShadow = true;
  group.add(tympMesh);

  // Main arched fanlight entrance + 2 flanking arched windows + wall lanterns
  addArchedOpening(-8.08, 0.28, -54.8, 1.15, 2.75, true);
  // Warm interior lobby ceiling glow inside entrance
  addBox(group, 0.14, 0.16, 1.9, -8.1, 2.86, -54.8, warmGlowMat);
  addArchedOpening(-8.08, 0.45, -52.1, 0.78, 2.25, false);
  addArchedOpening(-8.08, 0.45, -57.5, 0.78, 2.25, false);
  // Flanking black carriage wall sconces with warm glowing glass
  for (const sz of [-53.35, -56.25]) {
    addBox(group, 0.18, 0.34, 0.18, -7.96, 2.15, sz, darkMetalMat);
    addBox(group, 0.14, 0.2, 0.14, -7.93, 2.15, sz, warmGlowMat);
  }

  // =========================================================================
  // 6. RIGHT WING & JUNCTION (localZ = -59.8 .. -68.0)
  // =========================================================================
  // Ground-floor right veranda canopy & square piers
  addBox(group, 2.35, 0.44, 5.4, -7.02, 3.45, -62.5, taupePlasterMat, true);
  addBox(group, 2.45, 0.12, 5.5, -6.98, 3.7, -62.5, whiteTrimMat);
  for (const cpz of [-60.3, -62.5, -64.7]) {
    addBox(group, 0.36, 3.25, 0.36, -6.05, 1.62, cpz, taupePlasterMat);
  }
  // Arched wood doors under right veranda
  addArchedOpening(-8.08, 0.1, -61.4, 0.85, 1.95, true);
  addArchedOpening(-8.08, 0.1, -63.6, 0.85, 1.95, true);

  // Purple "MAGISTER MANAJEMEN HARAPAN BANGSA" banner + outdoor AC condenser unit
  addBox(group, 0.14, 2.18, 4.7, -7.86, 5.15, -62.5, darkMetalMat);
  addSignPlane(group, 4.6, 2.08, -7.77, 5.15, -62.5, mmBannerTile);
  // Outdoor AC unit beside banner
  addBox(group, 0.42, 0.62, 0.86, -7.85, 4.42, -65.25, concretePoleMat);
  const acFan = addCyl(group, 0.21, 0.21, 0.06, 10, -7.62, 4.42, -65.15, darkMetalMat);
  acFan.rotation.z = Math.PI / 2;

  // Twin green PLN transformer cabinets on natural stone masonry plinth
  addBox(group, 2.25, 0.65, 2.35, -5.45, 0.325, -65.1, stoneMasonryMat, true);
  // Tall rear green PLN cabinet + sloped roof cap
  addBox(group, 1.15, 1.92, 1.38, -5.88, 1.61, -64.85, plnGreenMat, true);
  addBox(group, 1.32, 0.14, 1.52, -5.88, 2.62, -64.85, plnGreenMat);
  addSignPlane(group, 0.5, 0.5, -5.29, 1.72, -64.85, plnWarningTile);
  // Shorter front green PLN cabinet
  addBox(group, 0.92, 1.52, 1.12, -4.92, 1.41, -65.55, plnGreenMat, true);
  addSignPlane(group, 0.42, 0.42, -4.44, 1.52, -65.55, plnWarningTile);

  // Twin concrete utility poles with crossarms & pole-mounted transformer
  addCyl(group, 0.11, 0.16, 10.6, 10, -4.65, 5.3, -65.1, concretePoleMat, true);
  addCyl(group, 0.11, 0.16, 10.6, 10, -4.05, 5.3, -65.65, concretePoleMat, true);
  for (const cy of [6.2, 7.6, 8.85]) {
    addBox(group, 0.14, 0.12, 1.95, -4.35, cy, -65.38, darkMetalMat);
  }
  // Corrugated pole-mounted transformer box & insulator bushings
  addBox(group, 0.96, 1.12, 1.18, -4.35, 6.88, -65.38, concretePoleMat, true);
  addBox(group, 1.04, 0.92, 0.16, -4.35, 6.88, -64.78, darkMetalMat);
  addBox(group, 1.04, 0.92, 0.16, -4.35, 6.88, -65.98, darkMetalMat);
  for (const iz of [-65.05, -65.38, -65.7]) {
    addCyl(group, 0.06, 0.08, 0.34, 8, -4.35, 7.62, iz, darkMetalMat);
  }

  // Stone-base Pos Security glass booth positioned NORTH of the basement ramp (localZ = -62.4, NEVER blocking the arch!)
  const POS_Z = -62.45;
  addBox(group, 1.98, 1.04, 1.98, -3.15, 0.52, POS_Z, stoneMasonryMat, true);
  addBox(group, 2.12, 0.1, 2.12, -3.15, 1.08, POS_Z, concretePoleMat);
  // Glass upper booth enclosure + 4 corner mullions + interior desk
  addBox(group, 1.84, 1.14, 1.84, -3.15, 1.7, POS_Z, shopGlassMat);
  addBox(group, 0.85, 0.72, 1.2, -3.4, 1.48, POS_Z, darkMetalMat);
  for (const [mx, mz] of [
    [-2.23, POS_Z + 0.92],
    [-2.23, POS_Z - 0.92],
    [-4.07, POS_Z + 0.92],
    [-4.07, POS_Z - 0.92],
  ]) {
    addBox(group, 0.12, 1.18, 0.12, mx, 1.7, mz, concretePoleMat);
  }
  // Overhanging concrete roof slab + POS SECURITY decal
  addBox(group, 2.52, 0.34, 2.52, -3.15, 2.44, POS_Z, concretePoleMat, true);
  addSignPlane(group, 0.72, 0.24, -2.21, 1.38, POS_Z, posSecurityTile);

  // Orange & Blue plastic trash bins neatly beside Pos Security North edge
  addBox(group, 0.44, 0.68, 0.44, -1.75, 0.34, POS_Z + 0.7, orangeBinMat);
  addBox(group, 0.48, 0.2, 0.48, -1.75, 0.76, POS_Z + 0.7, orangeBinMat);
  addBox(group, 0.44, 0.68, 0.44, -1.75, 0.34, POS_Z + 0.15, blueBinMat);
  addBox(group, 0.48, 0.2, 0.48, -1.75, 0.76, POS_Z + 0.15, blueBinMat);

  // Basement parking is to the right of the pediment at the join to the
  // glass wing. Build its sloping floor and short visible throat, not a
  // black plug or a navigable underground interior.
  const ARCH_Z = basement.z;
  const rampLength = basement.streetX - basement.backX;
  const rampRise = basement.streetY - basement.bottomY;
  const rampAngle = Math.atan2(rampRise, rampLength);
  const rampThickness = 0.14;
  const rampFloor = addBox(group, Math.hypot(rampLength, rampRise), rampThickness, basement.halfWidth * 2,
    (basement.streetX + basement.backX) / 2 + Math.sin(rampAngle) * rampThickness / 2,
    (basement.streetY + basement.bottomY) / 2 - Math.cos(rampAngle) * rampThickness / 2, ARCH_Z, concretePoleMat);
  rampFloor.name = 'IthbBasementDescendingRamp';
  rampFloor.rotation.z = rampAngle;
  // Vertical retaining walls continue below the top of the apron.
  for (const faceZ of [rampSouth - 0.10, rampNorth + 0.10]) {
    addBox(group, rampLength, 1.20, 0.20, (basement.streetX + basement.backX) / 2, -0.58, faceZ, stoneMasonryMat);
    addBox(group, 5.02, 2.55, 0.20, -9.74, 1.22, faceZ, darkMetalMat);
  }
  addBox(group, 5.02, 0.21, basement.halfWidth * 2 + 0.31, -9.74, 2.54, ARCH_Z, darkMetalMat);
  addBox(group, 0.22, 3.61, basement.halfWidth * 2 + 0.25, basement.backX, 0.75, ARCH_Z, darkMetalMat);
  // Upper horizontal 3-pane interior window nestled inside the top semicircle of the arch (Photo 4)
  addBox(group, 0.14, 1.12, 2.05, -7.85, 2.75, ARCH_Z, whiteTrimMat);
  addBox(group, 0.18, 0.96, 1.9, -7.82, 2.75, ARCH_Z, shopGlassMat);
  for (const mz of [ARCH_Z - 0.32, ARCH_Z + 0.32]) {
    addBox(group, 0.2, 0.98, 0.06, -7.8, 2.75, mz, whiteTrimMat);
  }

  // Crisp white semicircular arch portal framing the open basement driveway (Photos 1 & 4)
  const rampArchShape = new THREE.Shape();
  rampArchShape.absarc(0, 0, 1.44, 0, Math.PI, false);
  rampArchShape.absarc(0, 0, 1.24, Math.PI, 0, true);
  rampArchShape.closePath();
  const rampArchGeo = trackGeo(
    new THREE.ExtrudeGeometry(rampArchShape, { depth: 0.36, bevelEnabled: false, curveSegments: 20 })
  );
  rampArchGeo.rotateY(Math.PI / 2);
  const rampArchMesh = new THREE.Mesh(rampArchGeo, whiteTrimMat);
  rampArchMesh.position.set(-7.12, 2.15, ARCH_Z);
  group.add(rampArchMesh);
  addBox(group, 0.36, 2.18, 0.2, -6.94, 1.09, ARCH_Z + 1.34, whiteTrimMat);
  addBox(group, 0.36, 2.18, 0.2, -6.94, 1.09, ARCH_Z - 1.34, whiteTrimMat);

  // Flanking dark-stone retaining planter walls w/ crisp white coping & smooth green pandan shrubs (Photos 1 & 4)
  for (const pz of [ARCH_Z + 1.48, ARCH_Z - 1.48]) {
    addBox(group, 3.6, 0.72, 0.42, -5.25, 0.36, pz, stoneMasonryMat, true);
    addBox(group, 3.68, 0.09, 0.48, -5.25, 0.76, pz, whiteTrimMat);
    for (let s = 0; s < 4; s++) {
      const bush = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 12, 9)), foliageMat);
      bush.position.set(-3.95 - s * 0.85, 0.98, pz);
      bush.scale.set(1.15, 0.78, 0.85);
      group.add(bush);
    }
  }

  // Left-side exterior steel staircase + flat translucent polycarbonate canopy + sloped glass stair canopy (Photo 3)
  const STAIR_Z = -64.55;
  // Flat white steel frame + translucent canopy over lower stair landing
  addBox(group, 2.45, 0.08, 1.55, -5.75, 2.32, STAIR_Z, whiteTrimMat);
  addBox(group, 2.3, 0.04, 1.4, -5.75, 2.37, STAIR_Z, shopGlassMat);
  for (const [px, pz] of [
    [-4.6, STAIR_Z - 0.7],
    [-4.6, STAIR_Z + 0.7],
    [-6.9, STAIR_Z - 0.7],
  ]) {
    addBox(group, 0.07, 2.32, 0.07, px, 1.16, pz, whiteTrimMat);
  }
  // Sloped white-framed glass canopy rising toward the arched 2nd-floor doorway (Photo 3)
  const slopedCanopy = addBox(group, 1.65, 0.07, 1.12, -6.95, 3.15, STAIR_Z - 0.2, whiteTrimMat);
  slopedCanopy.rotation.z = -0.62;
  const slopedGlass = addBox(group, 1.55, 0.04, 1.0, -6.95, 3.2, STAIR_Z - 0.2, shopGlassMat);
  slopedGlass.rotation.z = -0.62;
  // Dark steel descending stair treads + handrail beside the North planter wall
  for (let st = 0; st < 7; st += 1) {
    addBox(group, 0.28, 0.06, 0.85, -5.3 - st * 0.26, 0.25 + st * 0.28, STAIR_Z - 0.22, darkMetalMat);
  }
  addBox(group, 2.2, 0.05, 0.05, -5.65, 1.05, STAIR_Z + 0.65, darkMetalMat);

  // Royal-blue "Selamat & Bangga atas diraihnya Akreditasi Unggul" banner CENTERED cleanly above the basement arch (Photos 1 & 5)
  addBox(group, 0.36, 1.0, 4.2, -6.82, 4.18, ARCH_Z, taupePlasterMat, true);
  addSignPlane(group, 4.1, 0.92, -6.62, 4.18, ARCH_Z, akreditasiTile);

  signAtlas.finalize();

  return {
    group,
    signAtlasOverflow: signAtlas.hasOverflowed(),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      signAtlas.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      geometries.length = 0;
      materials.length = 0;
      textures.length = 0;
    },
  };
}
