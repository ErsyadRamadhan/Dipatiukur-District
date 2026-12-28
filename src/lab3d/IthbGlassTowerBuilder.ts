import { createBranchSpray, treeFoliage } from './TreeAssets';
import * as THREE from 'three';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface IthbGlassTowerResult {
  group: THREE.Group;
  dispose: () => void;
  signAtlasOverflow: boolean;
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function makeTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  repeat = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draws the iconic ITHB shield emblem (blue frame, lighthouse tower, crimson wave)
 * or its monochrome white/silver pylon variant.
 */
function drawIthbShield(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  monochrome: boolean
): void {
  const half = size * 0.48;
  const topY = cy - size * 0.5;
  const midY = cy + size * 0.08;
  const botY = cy + size * 0.52;

  ctx.save();
  // Shield outer silhouette
  ctx.beginPath();
  ctx.moveTo(cx - half, topY);
  ctx.lineTo(cx + half, topY);
  ctx.lineTo(cx + half, midY);
  ctx.quadraticCurveTo(cx + half, botY - size * 0.14, cx, botY);
  ctx.quadraticCurveTo(cx - half, botY - size * 0.14, cx - half, midY);
  ctx.closePath();

  if (monochrome) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.lineWidth = Math.max(2, size * 0.09);
    ctx.strokeStyle = '#e2e8f0';
    ctx.stroke();
  } else {
    ctx.fillStyle = '#333940';
    ctx.fill();
    ctx.lineWidth = Math.max(3, size * 0.095);
    ctx.strokeStyle = '#1e40af';
    ctx.stroke();
  }

  // Crossbar T-frame inside shield
  const barY = topY + size * 0.28;
  ctx.strokeStyle = monochrome ? '#e2e8f0' : '#1e40af';
  ctx.lineWidth = Math.max(2, size * 0.075);
  ctx.beginPath();
  ctx.moveTo(cx - half * 0.92, barY);
  ctx.lineTo(cx + half * 0.92, barY);
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx, barY);
  ctx.stroke();

  // Lighthouse tower
  const towerW = size * 0.24;
  const towerTop = barY - size * 0.03;
  const towerBot = cy + size * 0.34;
  ctx.fillStyle = monochrome ? '#f1f5f9' : '#1d4ed8';
  ctx.beginPath();
  ctx.moveTo(cx - towerW * 0.42, towerTop);
  ctx.lineTo(cx + towerW * 0.42, towerTop);
  ctx.lineTo(cx + towerW * 0.62, towerBot);
  ctx.lineTo(cx - towerW * 0.62, towerBot);
  ctx.closePath();
  ctx.fill();

  // Lighthouse lantern dome & window slits
  ctx.fillStyle = monochrome ? '#1e3a8a' : '#60a5fa';
  ctx.fillRect(cx - towerW * 0.22, towerTop + size * 0.07, towerW * 0.44, size * 0.07);
  ctx.fillRect(cx - towerW * 0.18, towerTop + size * 0.2, towerW * 0.36, size * 0.07);

  // Flowing wave ribbon across bottom of shield
  ctx.fillStyle = monochrome ? '#cbd5e1' : '#dc2626';
  ctx.beginPath();
  ctx.moveTo(cx - half * 0.82, cy + size * 0.22);
  ctx.quadraticCurveTo(cx - half * 0.12, cy + size * 0.04, cx + half * 0.82, cy + size * 0.24);
  ctx.lineTo(cx + half * 0.68, cy + size * 0.36);
  ctx.quadraticCurveTo(cx - half * 0.08, cy + size * 0.2, cx - half * 0.68, cy + size * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 1:1 photorealistic builder for the Kampus Harapan Bangsa Modern Green-Glass Tower
 * (localZ = -68.0 .. -88.0, facing East +X toward Jl. Dipati Ukur, mounted in zone3),
 * all 4 iconic tilted navy-blue ITHB monolith pylons (INSTITUT, TEKNOLOGI, HARAPAN, BANGSA)
 * along the campus frontage, Indonesian Merah-Putih flagpole, courtyard planters,
 * and the canonical South-end "Veritas vos liberabit" monument signboard.
 */
export function buildIthbGreenGlassTower(renderer?: THREE.WebGLRenderer): IthbGlassTowerResult {
  const group = new THREE.Group();
  group.name = 'IthbGreenGlassTower';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const maxAniso = renderer?.capabilities?.getMaxAnisotropy?.() ?? 4;
  const anisotropy = Math.min(8, Math.max(1, maxAniso));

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

  // =========================================================================
  // 1. SHARED MATERIAL PALETTE (<= 15 unique materials including SignAtlas)
  // =========================================================================

  // 1A. High-res 512x512 procedural emerald-teal curtain-wall glass with crisp silver mullions & sky sheen
  const curtainGlassMat = (() => {
    const res = makeCanvas(512, 512);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      // Base emerald-teal vertical reflection gradient
      const bg = ctx.createLinearGradient(0, 0, 512, 512);
      bg.addColorStop(0.0, '#6aa6a8');
      bg.addColorStop(0.28, '#3f7f82');
      bg.addColorStop(0.55, '#2b6166');
      bg.addColorStop(0.82, '#3d797d');
      bg.addColorStop(1.0, '#204a50');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 512);

      // Soft diagonal sky/cloud reflection streaks
      ctx.save();
      ctx.globalAlpha = 0.22;
      const cloud = ctx.createLinearGradient(0, 60, 512, 340);
      cloud.addColorStop(0.0, 'rgba(235, 250, 255, 0.0)');
      cloud.addColorStop(0.35, 'rgba(225, 248, 250, 0.85)');
      cloud.addColorStop(0.52, 'rgba(180, 225, 230, 0.25)');
      cloud.addColorStop(0.75, 'rgba(240, 252, 255, 0.65)');
      cloud.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = cloud;
      ctx.fillRect(0, 0, 512, 512);
      ctx.restore();

      // 2 floor bands per 512px tile (spandrel + clear vision glass + subtle interior ceiling blinds)
      const rows = 2;
      const cols = 4;
      const rowH = 512 / rows;
      const colW = 512 / cols;

      for (let r = 0; r < rows; r += 1) {
        const y0 = r * rowH;
        // Opaque dark-teal floor slab spandrel band at top of each floor
        const spandrelGrad = ctx.createLinearGradient(0, y0, 0, y0 + rowH * 0.26);
        spandrelGrad.addColorStop(0, '#1f454a');
        spandrelGrad.addColorStop(1, '#2b585d');
        ctx.fillStyle = spandrelGrad;
        ctx.fillRect(0, y0, 512, rowH * 0.26);

        // Subtle dark interior depth tint on lower vision panes
        for (let c = 0; c < cols; c += 1) {
          const x0 = c * colW;
          const tint = (r * 3 + c) % 2 === 0 ? 'rgba(14, 38, 42, 0.16)' : 'rgba(180, 230, 232, 0.09)';
          ctx.fillStyle = tint;
          ctx.fillRect(x0 + 4, y0 + rowH * 0.28, colW - 8, rowH * 0.68);

          // Thin intermediate horizontal glass joint
          ctx.fillStyle = 'rgba(205, 220, 226, 0.45)';
          ctx.fillRect(x0 + 3, y0 + rowH * 0.62, colW - 6, 3);
        }

        // Crisp silver-aluminum primary horizontal transom cap
        ctx.fillStyle = '#c5d0d8';
        ctx.fillRect(0, y0, 512, 7);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(0, y0 + 7, 512, 3);

        // Secondary transom below spandrel
        ctx.fillStyle = '#b4c2cc';
        ctx.fillRect(0, y0 + rowH * 0.25, 512, 6);
        ctx.fillStyle = '#475569';
        ctx.fillRect(0, y0 + rowH * 0.25 + 6, 512, 2);
      }

      // Vertical brushed-silver curtain-wall mullions
      for (let c = 0; c < cols; c += 1) {
        const x0 = c * colW;
        ctx.fillStyle = '#bcc8d1';
        ctx.fillRect(x0, 0, 5, 512);
        ctx.fillStyle = '#334155';
        ctx.fillRect(x0 + 5, 0, 2, 512);
      }

      tex = trackTex(makeTex(canvas, anisotropy, 2.5, 2.5, true));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: 0.14,
        metalness: 0.68,
      })
    );
  })();

  // 1B. Horizontal ribbed silver-grey aluminum louver penthouse crown
  const louverCrownMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#9aa5b1';
      ctx.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 256; y += 16) {
        ctx.fillStyle = '#d4dce3';
        ctx.fillRect(0, y, 256, 6);
        ctx.fillStyle = '#4b5563';
        ctx.fillRect(0, y + 6, 256, 5);
        ctx.fillStyle = '#7b8794';
        ctx.fillRect(0, y + 11, 256, 5);
      }
      // Subtle vertical seam joints
      ctx.fillStyle = 'rgba(30, 41, 59, 0.35)';
      ctx.fillRect(126, 0, 3, 256);
      tex = trackTex(makeTex(canvas, anisotropy, 5, 1.5, true));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: 0.34,
        metalness: 0.62,
      })
    );
  })();

  // 1C. Silver-grey ACP paneling with subtle horizontal joints (portico canopy & 4 paneled columns)
  const acpSilverMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      const g = ctx.createLinearGradient(0, 0, 256, 256);
      g.addColorStop(0, '#cfd6dd');
      g.addColorStop(0.5, '#bdc6cf');
      g.addColorStop(1, '#adb7c2');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      // Crisp horizontal ACP panel seams
      for (let y = 0; y < 256; y += 64) {
        ctx.fillStyle = '#525b66';
        ctx.fillRect(0, y, 256, 4);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(0, y + 4, 256, 2);
      }
      // Vertical seam
      ctx.fillStyle = 'rgba(71, 85, 105, 0.45)';
      ctx.fillRect(127, 0, 2, 256);
      tex = trackTex(makeTex(canvas, anisotropy, 1, 2, true));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: 0.32,
        metalness: 0.54,
      })
    );
  })();

  // 1D. Multi-pane Georgian neoclassical window texture for flanking taupe side wings
  const neoclassWindowMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      const g = ctx.createLinearGradient(0, 0, 256, 256);
      g.addColorStop(0, '#334a54');
      g.addColorStop(0.5, '#1d2b34');
      g.addColorStop(1, '#263942');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      // White Georgian muntin grid (4x4 panes)
      ctx.fillStyle = '#f1f5f9';
      for (let i = 0; i <= 4; i += 1) {
        const p = i * 64;
        ctx.fillRect(Math.min(p, 248), 0, i === 0 || i === 4 ? 10 : 6, 256);
        ctx.fillRect(0, Math.min(p, 248), 256, i === 0 || i === 4 ? 10 : 6);
      }
      tex = trackTex(makeTex(canvas, anisotropy));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: 0.22,
        metalness: 0.32,
      })
    );
  })();

  // 1E. Warm vertical teak wood paneling for 2-story recessed lobby interior wall
  const warmWoodMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#8b5424';
      ctx.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 32) {
        const shade = (x / 32) % 2 === 0 ? '#9c602b' : '#7d491e';
        ctx.fillStyle = shade;
        ctx.fillRect(x + 2, 0, 28, 256);
        ctx.fillStyle = '#4a2910';
        ctx.fillRect(x, 0, 2, 256);
      }
      tex = trackTex(makeTex(canvas, anisotropy, 2, 1, true));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: 0.62,
      })
    );
  })();

  // 1F. Split-face dark stone masonry for Veritas monument plinth & courtyard tree planters
  const stoneWallMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#2d2d2b';
      ctx.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 8; r += 1) {
        const off = (r % 2) * 28;
        for (let c = -1; c < 5; c += 1) {
          const j = ((r * 19 + c * 31) % 22) - 11;
          const v = 76 + j;
          ctx.fillStyle = `rgb(${v}, ${v - 2}, ${v - 5})`;
          ctx.fillRect(c * 58 + off + 3, r * 32 + 3, 52, 26);
        }
      }
      tex = trackTex(makeTex(canvas, anisotropy, 3, 1.5, true));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: 0.9,
      })
    );
  })();

  // Remaining shared architectural materials (total non-atlas materials = 14)
  const taupeWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc2bfb7, roughness: 0.8 }));
  const whiteTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.48, metalness: 0.1 }));
  const darkCharcoalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x20242b, roughness: 0.44, metalness: 0.28 }));
  const silverTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.26, metalness: 0.72 }));
  const lobbyGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a383c,
      roughness: 0.1,
      metalness: 0.58,
      transparent: true,
      opacity: 0.42,
    })
  );
  const warmGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff6dc,
      emissive: 0xffdfaa,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    })
  );
  const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f6b2e, roughness: 0.78 }));
  const coneOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.48 }));

  // =========================================================================
  // 2. SINGLE PACKED SIGN ATLAS (2048x2048) — ALL PROCEDURAL SIGNAGE
  // =========================================================================
  const signAtlas = createSignAtlas(2048, 2048);

  // 2A. Portico fascia "KAMPUS HARAPAN BANGSA" (brushed silver ACP + 3D dark metallic lettering)
  const porticoFasciaTile = signAtlas.addTile(384, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#d5dce3');
    g.addColorStop(0.5, '#c2cbd4');
    g.addColorStop(1, '#aeb8c4');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Subtle vertical ACP panel seams
    ctx.fillStyle = 'rgba(71, 85, 105, 0.35)';
    for (let x = 48; x < w; x += 48) {
      ctx.fillRect(x, 0, 1.5, h);
    }
    // Top & bottom metallic lip shadow
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, w, 2);
    ctx.fillRect(0, h - 3, w, 3);
    // 3D-style embossed dark metallic serif lettering
    ctx.font = '900 22px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillText('KAMPUS HARAPAN BANGSA', w / 2 + 1.5, h / 2 + 2.5);
    ctx.fillStyle = '#1e293b';
    ctx.fillText('KAMPUS HARAPAN BANGSA', w / 2, h / 2 + 1);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.35)';
    ctx.fillText('KAMPUS HARAPAN BANGSA', w / 2 - 0.5, h / 2 + 0.2);
  });

  // 2B. 4 Upright Royal-Blue & Charcoal-Wedge Monolith Pylons (drawn horizontally at native 384x128 for 2x crispness!)
  // Matches Street View 1:1: 100% vertical monolith, diagonal-cut dark charcoal granite lower wedge w/ silver ITHB shield,
  // clean royal-blue upper monolith w/ crisp bold white vertical lettering (INSTITUT, TEKNOLOGI, HARAPAN, BANGSA).
  const pylonWords = ['INSTITUT', 'TEKNOLOGI', 'HARAPAN', 'BANGSA'] as const;
  const pylonTiles: SignAtlasTile[] = pylonWords.map((word) =>
    signAtlas.addTile(384, 128, (ctx, w, h) => {
      // Rich smooth royal-blue upper monolith gradient (matching Street View)
      const bg = ctx.createLinearGradient(0, 0, w, 0);
      bg.addColorStop(0, '#163274');
      bg.addColorStop(0.45, '#1e4296');
      bg.addColorStop(1, '#2249a3');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural vertical sheen along royal-blue panel
      const sheen = ctx.createLinearGradient(0, 0, 0, h);
      sheen.addColorStop(0, 'rgba(255,255,255,0.09)');
      sheen.addColorStop(0.5, 'rgba(255,255,255,0.0)');
      sheen.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h);

      // Sculptural diagonal-cut dark charcoal granite lower wedge (left side of horizontal canvas = bottom of upright pylon)
      const wedgeGrad = ctx.createLinearGradient(0, 0, 128, h);
      wedgeGrad.addColorStop(0, '#2c3138');
      wedgeGrad.addColorStop(0.55, '#3b414a');
      wedgeGrad.addColorStop(1, '#252a30');
      ctx.fillStyle = wedgeGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(132, 0);
      ctx.lineTo(90, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Thin metallic silver bevel along the diagonal seam
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(132, 0);
      ctx.lineTo(90, h);
      ctx.stroke();

      // Brushed silver ITHB lighthouse shield emblem centered on the dark charcoal lower wedge
      ctx.save();
      ctx.translate(48, h / 2);
      ctx.rotate(-Math.PI / 2);
      drawIthbShield(ctx, 0, 0, 52, true);
      ctx.restore();

      // Crisp bold white sans-serif lettering reading upward along upper royal-blue section
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 44px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(word, 250, h / 2 + 1);

      // Clean thin silver architectural side borders (top/bottom of horizontal canvas = left/right vertical edges)
      ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
      ctx.fillRect(0, 0, w, 4);
      ctx.fillRect(0, h - 4, w, 4);
    })
  );

  // 2C. Canonical South-End "Veritas vos liberabit" Monument Signboard (native 384x192)
  const veritasTile = signAtlas.addTile(384, 192, (ctx, w, h) => {
    // Matte charcoal-slate background with architectural panel seams
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#464d54');
    bg.addColorStop(0.55, '#3e444b');
    bg.addColorStop(1, '#343a40');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical & horizontal architectural panel seams
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (const sx of [112, 236]) {
      ctx.beginPath();
      ctx.moveTo(sx, 8);
      ctx.lineTo(sx, h - 8);
      ctx.stroke();
    }
    for (const sy of [64, 128]) {
      ctx.beginPath();
      ctx.moveTo(8, sy);
      ctx.lineTo(w - 8, sy);
      ctx.stroke();
    }

    // Dark charcoal outer bevel border
    ctx.strokeStyle = '#181c20';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    // Left: 3D-shadowed blue/red ITHB lighthouse shield
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 4;
    drawIthbShield(ctx, 74, 96, 108, false);
    ctx.restore();

    // Right: 3D-extruded brushed silver "INSTITUT TEKNOLOGI HARAPAN BANGSA"
    const lines = ['INSTITUT', 'TEKNOLOGI', 'HARAPAN', 'BANGSA'];
    ctx.font = '900 26px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    lines.forEach((line, idx) => {
      const ly = 39 + idx * 30;
      ctx.fillStyle = '#0f1318';
      ctx.fillText(line, 146, ly + 2.5);
      ctx.fillStyle = '#d1d5db';
      ctx.fillText(line, 144, ly);
    });

    // Red italic serif "Veritas vos liberabit"
    ctx.font = 'italic 700 20px Georgia, "Times New Roman", serif';
    ctx.fillStyle = '#111317';
    ctx.fillText('Veritas vos liberabit', 146, 162);
    ctx.fillStyle = '#b91c1c';
    ctx.fillText('Veritas vos liberabit', 144, 160);
  });

  // 2D. Indonesian Merah-Putih Flag (back-to-back front-side planes -> keeps SignAtlas to 1 shared material!)
  const flagTile = signAtlas.addTile(192, 128, (ctx, w, h) => {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, h / 2, w, h / 2);
    // Subtle fabric fold shading
    const fold = ctx.createLinearGradient(0, 0, w, 0);
    fold.addColorStop(0.0, 'rgba(0,0,0,0.14)');
    fold.addColorStop(0.28, 'rgba(255,255,255,0.12)');
    fold.addColorStop(0.62, 'rgba(0,0,0,0.12)');
    fold.addColorStop(1.0, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = fold;
    ctx.fillRect(0, 0, w, h);
  });

  signAtlas.finalize();

  // =========================================================================
  // 3. 6-STORY STEPPED EMERALD-TEAL CURTAIN-WALL GLASS TOWER (localZ -68..-88)
  // =========================================================================
  const towerZCenter = -78.0;

  // 3A. Main structural core & recessed inner glass flanks (y = 0 .. 18.0)
  // Rear solid structural core behind glass & lobby
  addBox(group, 11.4, 18.0, 19.6, -15.2, 9.0, towerZCenter, darkCharcoalMat, true);

  // Recessed North & South inner glass flank bays (localZ -71.0..-73.2 and -82.8..-85.0, localX = -8.4)
  addBox(group, 1.8, 13.6, 2.6, -9.0, 6.8, -72.0, curtainGlassMat, true);
  addBox(group, 1.8, 13.6, 2.6, -9.0, 6.8, -84.0, curtainGlassMat, true);

  // Mid-lower stepped central glass volume above portico (Floors 3-4, y = 5.5 .. 13.6, localZ -72.8..-83.2)
  addBox(group, 2.9, 8.1, 10.4, -8.35, 9.55, towerZCenter, curtainGlassMat, true);

  // Upper cantilevered 2-story glass crown (Floors 5-6, y = 13.6 .. 18.0, spans wider over recessed flanks!)
  addBox(group, 4.1, 4.4, 14.8, -8.15, 15.8, towerZCenter, curtainGlassMat, true);
  // Crisp dark cantilever soffit undersides where Floors 5-6 overhang the recessed inner flank bays
  addBox(group, 2.2, 0.16, 2.6, -7.2, 13.56, -71.9, darkCharcoalMat);
  addBox(group, 2.2, 0.16, 2.6, -7.2, 13.56, -84.1, darkCharcoalMat);

  // Architectural horizontal brushed-silver spandrel accent bands along stepped front edges
  addBox(group, 0.16, 0.24, 10.55, -6.86, 5.75, towerZCenter, silverTrimMat);
  addBox(group, 0.16, 0.24, 10.55, -6.86, 9.65, towerZCenter, silverTrimMat);
  addBox(group, 0.16, 0.26, 14.95, -6.06, 13.68, towerZCenter, silverTrimMat);
  addBox(group, 0.16, 0.24, 14.95, -6.06, 15.85, towerZCenter, silverTrimMat);
  addBox(group, 0.16, 0.24, 14.95, -6.06, 17.95, towerZCenter, silverTrimMat);

  // Horizontal ribbed silver-grey aluminum louver penthouse crown (y = 18.0 .. 19.65)
  addBox(group, 13.4, 1.55, 14.8, -12.8, 18.78, towerZCenter, louverCrownMat, true);
  // Crisp roof coping trim
  addBox(group, 13.55, 0.14, 15.0, -12.8, 19.62, towerZCenter, silverTrimMat);

  // =========================================================================
  // 4. FLANKING TAUPE-GREY NEOCLASSICAL SIDE WINGS (North -68..-71, South -85..-87.8)
  // =========================================================================
  const buildFlankingWing = (zCenter: number, zDepth: number) => {
    // Main taupe neoclassical mass
    addBox(group, 11.2, 16.0, zDepth, -14.1, 8.0, zCenter, taupeWallMat, true);
    // Classical overhanging white cornices (Floors 2, 4, Roof)
    addBox(group, 11.7, 0.36, zDepth + 0.18, -13.9, 5.15, zCenter, whiteTrimMat);
    addBox(group, 12.1, 0.48, zDepth + 0.24, -13.7, 14.2, zCenter, whiteTrimMat);
    addBox(group, 11.6, 0.38, zDepth + 0.18, -13.95, 16.1, zCenter, whiteTrimMat);
    // Stepped attic parapet + dormer window at roof
    addBox(group, 10.6, 1.45, zDepth - 0.15, -14.4, 16.9, zCenter, taupeWallMat);
    addBox(group, 10.9, 0.26, zDepth, -14.3, 17.7, zCenter, whiteTrimMat);
    addBox(group, 0.16, 0.72, 1.25, -9.06, 16.92, zCenter, neoclassWindowMat);

    // Tall Georgian multi-pane window bay (Floors 2-3) with triangular white pediment
    addBox(group, 0.2, 4.2, 1.95, -8.46, 8.7, zCenter, whiteTrimMat);
    addBox(group, 0.24, 3.85, 1.68, -8.42, 8.7, zCenter, neoclassWindowMat);
    // Horizontal lintel & triangular pediment cap
    addBox(group, 0.34, 0.22, 2.32, -8.38, 10.92, zCenter, whiteTrimMat);
    const pediment = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.18, 0.62, 3)), whiteTrimMat);
    pediment.rotation.y = Math.PI / 2;
    pediment.position.set(-8.36, 11.34, zCenter);
    group.add(pediment);

    // Upper square 4th-floor multi-pane window
    addBox(group, 0.2, 1.35, 1.55, -8.46, 12.75, zCenter, whiteTrimMat);
    addBox(group, 0.24, 1.12, 1.32, -8.42, 12.75, zCenter, neoclassWindowMat);

    // Ground-floor gallery glass recessed behind white lintel
    addBox(group, 0.22, 4.6, zDepth - 0.25, -8.52, 2.3, zCenter, lobbyGlassMat);
  };

  buildFlankingWing(-69.5, 3.0);
  buildFlankingWing(-86.4, 2.8);

  // =========================================================================
  // 5. 2-STORY RECESSED MODERN LOBBY (Warm Wood Wall, Stairs, Downlights, Glass)
  // =========================================================================
  // Dark polished granite lobby entry steps & plinth (stepping up from forecourt to lobby)
  addBox(group, 5.4, 0.18, 12.4, -5.8, 0.09, towerZCenter, darkCharcoalMat);
  addBox(group, 4.6, 0.32, 11.8, -6.2, 0.16, towerZCenter, darkCharcoalMat);

  // Recessed lobby interior floor, ceiling, and warm wood-paneled feature accent wall
  addBox(group, 5.2, 0.12, 10.2, -10.2, 0.34, towerZCenter, darkCharcoalMat);
  addBox(group, 5.2, 0.18, 10.2, -10.2, 5.15, towerZCenter, whiteTrimMat);
  addBox(group, 0.28, 4.75, 4.6, -11.4, 2.72, towerZCenter, warmWoodMat);
  // Warm interior ceiling downlights visible through lobby glass
  for (const lz of [-75.4, -78.0, -80.6]) {
    addBox(group, 0.42, 0.08, 0.42, -9.6, 5.04, lz, warmGlowMat);
  }

  // Visible interior modern staircase rising along the South side of the lobby
  for (let step = 0; step < 6; step += 1) {
    const sy = 0.55 + step * 0.52;
    const sz = -82.2 + step * 0.58;
    const sx = -9.6 - step * 0.24;
    addBox(group, 1.45, 0.18, 0.62, sx, sy, sz, whiteTrimMat);
  }
  // Angled staircase wood/silver handrail
  const stairRail = addBox(group, 0.1, 0.14, 3.85, -9.65, 2.45, -80.7, warmWoodMat);
  stairRail.rotation.x = -0.68;

  // 2-story semi-transparent reflective lobby glass curtain wall (localX = -7.65)
  addBox(group, 0.12, 4.82, 10.2, -7.65, 2.73, towerZCenter, lobbyGlassMat);
  // Minimal crisp silver transom & entry door frames + silver vertical door pull handles
  addBox(group, 0.16, 0.12, 10.25, -7.62, 2.82, towerZCenter, silverTrimMat);
  addBox(group, 0.16, 4.82, 0.1, -7.62, 2.73, -76.5, silverTrimMat);
  addBox(group, 0.16, 4.82, 0.1, -7.62, 2.73, -79.5, silverTrimMat);
  addBox(group, 0.08, 0.95, 0.06, -7.52, 1.38, -77.78, silverTrimMat);
  addBox(group, 0.08, 0.95, 0.06, -7.52, 1.38, -78.22, silverTrimMat);

  // =========================================================================
  // 6. SLEEK SILVER-GREY ACP PORTICO CANOPY & 4 PANELED RECTANGULAR COLUMNS
  // =========================================================================
  // Main silver ACP canopy slab (localZ -72.0 .. -84.0, localX -8.4 .. -3.1, y = 5.35)
  addBox(group, 5.3, 0.74, 12.0, -5.75, 5.38, towerZCenter, acpSilverMat, true);
  // Crisp top & bottom silver metallic fascia reveal moldings
  addBox(group, 5.42, 0.09, 12.16, -5.73, 5.76, towerZCenter, silverTrimMat);
  addBox(group, 5.4, 0.08, 12.12, -5.73, 4.98, towerZCenter, darkCharcoalMat);

  // Warm recessed portico soffit downlights
  for (const lz of [-74.5, -78.0, -81.5]) {
    addBox(group, 0.34, 0.05, 0.34, -5.4, 4.95, lz, warmGlowMat);
  }

  // Front fascia sign plane ("KAMPUS HARAPAN BANGSA") facing East (+X)
  const fasciaSign = signAtlas.createSignMesh(11.86, 0.66, porticoFasciaTile, trackGeo);
  fasciaSign.position.set(-3.08, 5.38, towerZCenter);
  fasciaSign.rotation.y = Math.PI / 2;
  group.add(fasciaSign);

  // 4 tall paneled rectangular silver-grey ACP columns with dark granite plinth bases
  const columnZs = [-72.8, -76.26, -79.74, -83.2];
  for (const cz of columnZs) {
    addBox(group, 0.82, 0.38, 0.82, -3.55, 0.19, cz, darkCharcoalMat, true);
    addBox(group, 0.68, 4.65, 0.68, -3.55, 2.7, cz, acpSilverMat, true);
  }

  // =========================================================================
  // 7. 4 ICONIC UPRIGHT ROYAL-BLUE MONOLITH PYLONS (INSTITUT / TEKNOLOGI / HARAPAN / BANGSA)
  //    100% vertical, perpendicular to Jl. Dipati Ukur, with sleek dark granite plinths
  // =========================================================================
  const pylonZs = [-52.5, -62.5, -73.0, -81.5];
  pylonZs.forEach((pz, idx) => {
    const pylonGroup = new THREE.Group();
    pylonGroup.name = `IthbPylon_${pylonWords[idx]}`;
    pylonGroup.position.set(-0.78, 0, pz);
    // Strictly perpendicular to Jl. Dipati Ukur (facing North +Z & South -Z traffic cleanly)
    pylonGroup.rotation.y = 0;

    // Sleek dark granite concrete base curb
    addBox(pylonGroup, 0.92, 0.16, 0.34, 0, 0.08, 0, darkCharcoalMat, true);

    // 100% upright brushed metallic silver monolith frame
    addBox(pylonGroup, 0.78, 3.46, 0.18, 0, 0.16 + 1.73, 0, silverTrimMat, true);

    // North-facing (+Z) sign panel (rotated +90deg Z so charcoal wedge & shield are at bottom & text reads upward)
    const frontFace = signAtlas.createSignMesh(3.4, 0.74, pylonTiles[idx], trackGeo);
    frontFace.position.set(0, 0.16 + 1.73, 0.095);
    frontFace.rotation.z = Math.PI / 2;
    pylonGroup.add(frontFace);

    // South-facing (-Z) sign panel
    const backFace = signAtlas.createSignMesh(3.4, 0.74, pylonTiles[idx], trackGeo);
    backFace.position.set(0, 0.16 + 1.73, -0.095);
    backFace.rotation.set(0, Math.PI, Math.PI / 2);
    pylonGroup.add(backFace);

    group.add(pylonGroup);
  });

  // =========================================================================
  // 8. INDONESIAN MERAH-PUTIH FLAGPOLE, COURTYARD PLANTER TREES, & TRAFFIC CONES
  // =========================================================================
  // 8A. Indonesian Merah-Putih flagpole on white/stone pedestal (localZ = -83.8, localX = -4.2)
  const flagX = -4.2;
  const flagZ = -83.8;
  addBox(group, 0.56, 0.36, 0.56, flagX, 0.18, flagZ, stoneWallMat);
  addBox(group, 0.44, 0.12, 0.44, flagX, 0.42, flagZ, whiteTrimMat);
  addCyl(group, 0.032, 0.065, 8.2, 8, flagX, 4.55, flagZ, silverTrimMat);
  const finial = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.08, 8, 6)), silverTrimMat);
  finial.position.set(flagX, 8.7, flagZ);
  group.add(finial);

  // Back-to-back Merah-Putih flag planes catching a gentle breeze
  const flagPivot = new THREE.Group();
  flagPivot.position.set(flagX, 8.12, flagZ);
  flagPivot.rotation.y = 0.52;
  const flagFront = signAtlas.createSignMesh(1.38, 0.88, flagTile, trackGeo);
  flagFront.position.set(0.71, 0, 0.008);
  const flagBack = signAtlas.createSignMesh(1.38, 0.88, flagTile, trackGeo);
  flagBack.position.set(0.71, 0, -0.008);
  flagBack.rotation.y = Math.PI;
  flagPivot.add(flagFront, flagBack);
  group.add(flagPivot);

  // 8B. Decorative courtyard trees in dark stone planter beds (localZ = -70.5 and -85.2)
  const addCourtyardPlanterTree = (px: number, pz: number, scale: number) => {
    addBox(group, 1.9, 0.5, 3.2, px, 0.25, pz, stoneWallMat);
    addBox(group, 1.68, 0.08, 2.98, px, 0.52, pz, darkCharcoalMat);
    // Ornamental smooth multi-stem trunk (warmWoodMat, cleanly anchored into main trunk with zero floating branch!)
    addCyl(group, 0.08 * scale, 0.13 * scale, 2.35 * scale, 10, px, 0.5 + 1.15 * scale, pz, warmWoodMat);
    const branch = addCyl(group, 0.045 * scale, 0.075 * scale, 1.15 * scale, 8, px + 0.14 * scale, 0.5 + 1.75 * scale, pz + 0.1 * scale, warmWoodMat);
    branch.rotation.z = -0.35;
    // Smooth organic multi-lobe tropical green canopy (no choppy low-poly facets)
    const canopyClusters: Array<[number, number, number, number, number, number, number]> = [
      [px + 0.12, 0.5 + 2.55 * scale, pz, 1.18 * scale, 1.25, 0.72, 1.32],
      [px + 0.48, 0.5 + 2.92 * scale, pz - 0.52, 0.9 * scale, 1.15, 0.72, 1.15],
      [px - 0.3, 0.5 + 2.82 * scale, pz + 0.58, 0.86 * scale, 1.12, 0.7, 1.18],
      [px + 0.08, 0.5 + 3.22 * scale, pz + 0.08, 0.78 * scale, 1.15, 0.65, 1.15],
    ];
    for (const [cx, cy, cz, rad, sx, sy, sz] of canopyClusters) {
      const crown = new THREE.Mesh(trackGeo(createBranchSpray(2 * rad)), treeFoliage(foliageMat));
      crown.position.set(cx, cy, cz);
      crown.scale.set(sx, sy, sz);
      group.add(crown);
    }
  };

  addCourtyardPlanterTree(-6.2, -70.5, 0.92);
  addCourtyardPlanterTree(-6.2, -85.2, 0.96);

  // 8C. Orange/white safety traffic cones near the forecourt edge
  const addTrafficCone = (cx: number, cz: number) => {
    addBox(group, 0.34, 0.04, 0.34, cx, 0.02, cz, darkCharcoalMat);
    addCyl(group, 0.05, 0.145, 0.56, 8, cx, 0.32, cz, coneOrangeMat);
    addCyl(group, 0.085, 0.105, 0.12, 8, cx, 0.36, cz, whiteTrimMat);
  };

  addTrafficCone(-1.15, -70.6);
  addTrafficCone(-1.25, -71.35);
  addTrafficCone(-1.15, -85.3);
  addTrafficCone(-1.25, -86.05);

  // =========================================================================
  // 9. CANONICAL SOUTH-END "Veritas vos liberabit" MONUMENT SIGNBOARD
  //    (localZ = -87.2, localX = -3.8)
  // =========================================================================
  const veritasGroup = new THREE.Group();
  veritasGroup.name = 'IthbVeritasMonument';
  veritasGroup.position.set(-3.8, 0, -87.2);
  // Slight Eastward cant toward Jl. Dipati Ukur matching reference photo angle
  veritasGroup.rotation.y = 0.22;

  // Split-face dark stone masonry base pedestal
  addBox(veritasGroup, 5.15, 1.24, 0.52, 0, 0.62, 0, stoneWallMat, true);
  // Dark charcoal beveled monument signboard cabinet
  addBox(veritasGroup, 4.92, 2.38, 0.34, 0, 2.43, 0, darkCharcoalMat, true);
  // Top & bottom thin charcoal cap ledges
  addBox(veritasGroup, 5.04, 0.1, 0.42, 0, 3.65, 0, darkCharcoalMat);
  addBox(veritasGroup, 5.04, 0.1, 0.42, 0, 1.24, 0, darkCharcoalMat);

  // Front (+Z, facing North/East) high-res Veritas vos liberabit signboard
  const veritasFront = signAtlas.createSignMesh(4.74, 2.24, veritasTile, trackGeo);
  veritasFront.position.set(0, 2.43, 0.176);
  veritasGroup.add(veritasFront);

  group.add(veritasGroup);

  // =========================================================================
  // 10. CLEAN DISPOSAL
  // =========================================================================
  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    signAtlas.dispose();
  };

  return {
    group,
    dispose,
    signAtlasOverflow: signAtlas.hasOverflowed(),
  };
}
