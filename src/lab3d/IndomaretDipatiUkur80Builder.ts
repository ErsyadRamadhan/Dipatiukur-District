import * as THREE from 'three';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface IndomaretDipatiUkur80Result {
  group: THREE.Group;
  dispose: () => void;
  signAtlasOverflow: boolean;
}

function makeCanvas(
  w: number,
  h: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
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
 * Draws the canonical Indomaret oval wordmark with the red concentric target 'o'.
 */
function drawIndomaretEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): void {
  ctx.save();
  // Outer white-framed rounded diamond/oval pill
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.96, cy - ry * 0.38);
  ctx.quadraticCurveTo(cx, cy - ry * 1.05, cx + rx * 0.96, cy - ry * 0.38);
  ctx.lineTo(cx + rx * 0.96, cy + ry * 0.38);
  ctx.quadraticCurveTo(cx, cy + ry * 1.05, cx - rx * 0.96, cy + ry * 0.38);
  ctx.closePath();
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.lineWidth = Math.max(3, ry * 0.14);
  ctx.strokeStyle = '#cf2428';
  ctx.stroke();

  // Blue italic "Ind" + red concentric target "o" + "maret"
  const fontSize = Math.round(ry * 0.94);
  ctx.font = `italic 900 ${fontSize}px Georgia, "Times New Roman", serif`;
  ctx.fillStyle = '#144ca3';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.fillText('Ind', cx - rx * 0.2, cy + ry * 0.04);

  // Red concentric target 'o'
  const ox = cx - rx * 0.07;
  const oy = cy + ry * 0.06;
  const oRad = ry * 0.31;
  ctx.strokeStyle = '#cf2428';
  ctx.lineWidth = Math.max(2, ry * 0.065);
  for (const frac of [1.0, 0.66, 0.34]) {
    ctx.beginPath();
    ctx.arc(ox, oy, oRad * frac, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#144ca3';
  ctx.textAlign = 'left';
  ctx.fillText('maret', cx + rx * 0.06, cy + ry * 0.04);
  ctx.restore();
}

/**
 * Draws a stylized Minangkabau Rumah Gadang spiked roof illustration for RM Uni Kapau Jaya.
 */
function drawRumahGadang(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number
): void {
  ctx.save();
  const halfW = w * 0.5;
  const topY = cy - h * 0.5;
  const botY = cy + h * 0.5;

  // Spiked gonjong roof silhouette
  ctx.beginPath();
  ctx.moveTo(cx - halfW, botY - h * 0.25);
  ctx.lineTo(cx - halfW * 0.88, topY + h * 0.12);
  ctx.quadraticCurveTo(cx - halfW * 0.55, cy + h * 0.04, cx - halfW * 0.34, topY);
  ctx.quadraticCurveTo(cx - halfW * 0.14, cy - h * 0.06, cx, topY + h * 0.22);
  ctx.quadraticCurveTo(cx + halfW * 0.14, cy - h * 0.06, cx + halfW * 0.34, topY);
  ctx.quadraticCurveTo(cx + halfW * 0.55, cy + h * 0.04, cx + halfW * 0.88, topY + h * 0.12);
  ctx.lineTo(cx + halfW, botY - h * 0.25);
  ctx.lineTo(cx + halfW * 0.78, botY);
  ctx.lineTo(cx - halfW * 0.78, botY);
  ctx.closePath();

  ctx.fillStyle = '#b91c1c';
  ctx.fill();
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Traditional facade windows
  ctx.fillStyle = '#fef2f2';
  const winCount = 5;
  const spanW = w * 0.58;
  for (let i = 0; i < winCount; i++) {
    const wx = cx - spanW * 0.5 + (i / (winCount - 1)) * spanW - 5;
    ctx.fillRect(wx, botY - h * 0.28, 10, h * 0.16);
  }
  ctx.restore();
}

/**
 * 1:1 photorealistic builder for:
 *  - Warmindo Gede MiMilik (localZ = -2.5 .. -8.0)
 *  - Indomaret Dipatiukur 80A (L1) & RM Uni Kapau Jaya (L2) (localZ = -8.0 .. -22.5)
 *  - Roadside Double-Tier Indomaret Pole Sign & COFFEE GOLD Disc (localZ = -22.1, localX = -0.85)
 *  - Jl. Dipati Ukur Overhead Steel Gantry Billboard (localZ = -22.2, clearance >= 6.4m)
 *
 * Mounted directly inside `zone1` in `IthbToMakaroniNgeheBuilder.ts`, facing East (+X).
 */
export function buildIndomaretDipatiUkur80(
  renderer?: THREE.WebGLRenderer
): IndomaretDipatiUkur80Result {
  const group = new THREE.Group();
  group.name = 'IndomaretDipatiUkur80Complex';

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
  // 1. PROCEDURAL PBR MATERIALS (<= 17 tracked + 2 SignAtlas = <= 19 total)
  // =========================================================================

  // 1a. Interlocking grey conblock forecourt with baked red-brick parking bay stripes (512x512)
  let conblockTex: THREE.CanvasTexture | null = null;
  const cbC = makeCanvas(512, 512);
  if (cbC) {
    const { canvas, ctx } = cbC;
    ctx.fillStyle = '#8b8a86';
    ctx.fillRect(0, 0, 512, 512);
    const cols = 16;
    const rows = 32;
    const bw = 512 / cols;
    const bh = 512 / rows;
    // Red-brick parking bay stripes at specific rows along Z
    const redRows = new Set([6, 7, 15, 16, 24, 25]);
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw * 0.5);
      const isRedStripe = redRows.has(r);
      for (let c = -1; c <= cols; c++) {
        const seed = Math.sin((r * 37 + c * 17) * 12.9898) * 43758.5453;
        const frac = seed - Math.floor(seed);
        if (isRedStripe) {
          const rVal = Math.round(148 + frac * 24);
          const gVal = Math.round(62 + frac * 14);
          const bVal = Math.round(58 + frac * 14);
          ctx.fillStyle = `rgb(${rVal},${gVal},${bVal})`;
        } else {
          const v = Math.round(132 + frac * 28);
          ctx.fillStyle = `rgb(${v + 2},${v},${v - 3})`;
        }
        ctx.fillRect(c * bw + offset + 1.5, r * bh + 1.5, bw - 3, bh - 3);
      }
    }
    // Subtle weathering bands
    ctx.fillStyle = 'rgba(40,38,34,0.08)';
    for (let i = 0; i < 12; i++) {
      ctx.fillRect(0, i * 44, 512, 6);
    }
    conblockTex = trackTex(makeTex(canvas, anisotropy, 1, 1, false));
  }
  const conblockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: conblockTex ? 0xffffff : 0x8c8a85,
      ...(conblockTex ? { map: conblockTex } : {}),
      roughness: 0.88,
      metalness: 0.04,
    })
  );

  // 1b. Warm wood-grain fascia & soffit (512x512)
  let woodTex: THREE.CanvasTexture | null = null;
  const wdC = makeCanvas(512, 512);
  if (wdC) {
    const { canvas, ctx } = wdC;
    ctx.fillStyle = '#734b29';
    ctx.fillRect(0, 0, 512, 512);
    const planks = 12;
    const ph = 512 / planks;
    for (let i = 0; i < planks; i++) {
      const shade = (i % 3) * 8 - 8;
      ctx.fillStyle = `rgb(${114 + shade},${74 + Math.round(shade * 0.7)},${40 + Math.round(shade * 0.4)})`;
      ctx.fillRect(0, i * ph, 512, ph - 2);
      // Wood grain streaks
      ctx.strokeStyle = 'rgba(42,24,10,0.22)';
      ctx.lineWidth = 1.5;
      for (let g = 0; g < 6; g++) {
        ctx.beginPath();
        const gy = i * ph + 5 + g * (ph / 6);
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(170, gy + 2, 340, gy - 2, 512, gy);
        ctx.stroke();
      }
      // Plank seam
      ctx.fillStyle = '#3d2511';
      ctx.fillRect(0, (i + 1) * ph - 2, 512, 2);
    }
    woodTex = trackTex(makeTex(canvas, anisotropy, 3, 1, true));
  }
  const warmWoodFasciaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: woodTex ? 0xffffff : 0x734b29,
      ...(woodTex ? { map: woodTex } : {}),
      roughness: 0.68,
      metalness: 0.05,
    })
  );

  // 1c. White corrugated canopy (512x512)
  let corrTex: THREE.CanvasTexture | null = null;
  const crC = makeCanvas(512, 512);
  if (crC) {
    const { canvas, ctx } = crC;
    const waves = 32;
    const ww = 512 / waves;
    for (let i = 0; i < waves; i++) {
      const grad = ctx.createLinearGradient(i * ww, 0, (i + 1) * ww, 0);
      grad.addColorStop(0.0, '#b5b8bd');
      grad.addColorStop(0.32, '#f1f5f9');
      grad.addColorStop(0.65, '#e2e8f0');
      grad.addColorStop(1.0, '#9ca3af');
      ctx.fillStyle = grad;
      ctx.fillRect(i * ww, 0, ww + 0.5, 512);
    }
    // Slight grime near eaves
    const edgeGrad = ctx.createLinearGradient(0, 0, 0, 512);
    edgeGrad.addColorStop(0, 'rgba(90,78,64,0.18)');
    edgeGrad.addColorStop(0.2, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(0.85, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(1, 'rgba(75,65,55,0.22)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, 512, 512);
    corrTex = trackTex(makeTex(canvas, anisotropy, 4, 1, true));
  }
  const corrugatedCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: corrTex ? 0xffffff : 0xe5e7eb,
      ...(corrTex ? { map: corrTex } : {}),
      roughness: 0.52,
      metalness: 0.22,
    })
  );

  // 1d. Lit Indomaret interior storefront shelves + blue Aqua gallon stacks (512x512)
  let interiorTex: THREE.CanvasTexture | null = null;
  const inC = makeCanvas(512, 512);
  if (inC) {
    const { canvas, ctx } = inC;
    // Bright fluorescent interior backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#fffbeb');
    bg.addColorStop(0.22, '#e2e8f0');
    bg.addColorStop(1, '#94a3b8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);

    // Ceiling fluorescent light strips
    ctx.fillStyle = '#ffffff';
    for (let x = 24; x < 490; x += 96) {
      ctx.fillRect(x, 18, 68, 14);
    }
    // Indomaret interior header strip
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 54, 512, 22);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 76, 512, 8);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 84, 512, 8);

    // Stocked retail gondola shelves
    const itemColors = [
      '#ef4444',
      '#3b82f6',
      '#f59e0b',
      '#10b981',
      '#f8fafc',
      '#8b5cf6',
      '#ec4899',
      '#fde047',
    ];
    for (let row = 0; row < 5; row++) {
      const sy = 128 + row * 64;
      ctx.fillStyle = '#475569';
      ctx.fillRect(10, sy + 42, 492, 8);
      for (let col = 0; col < 26; col++) {
        const idx = (row * 13 + col * 5) % itemColors.length;
        ctx.fillStyle = itemColors[idx];
        const ph = 24 + ((row + col) % 3) * 6;
        ctx.fillRect(16 + col * 18.5, sy + 42 - ph, 14, ph);
      }
    }

    // Blue Aqua 19L gallon stacks near entrance bottom-left
    for (let gx = 0; gx < 4; gx++) {
      for (let gy = 0; gy < 2; gy++) {
        const bx = 26 + gx * 30;
        const by = 392 + gy * 52;
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(bx, by, 24, 42);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(bx + 4, by + 6, 16, 12);
        ctx.fillStyle = '#0369a1';
        ctx.fillRect(bx + 7, by - 6, 10, 7);
      }
    }

    // Warm checkout counter glow on right
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(360, 355, 140, 150);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(360, 355, 140, 16);

    interiorTex = trackTex(makeTex(canvas, anisotropy, 1, 1, false));
  }
  const indomaretInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(interiorTex ? { map: interiorTex, emissiveMap: interiorTex } : {}),
      emissive: new THREE.Color(0xfff5d6),
      emissiveIntensity: 0.42,
      roughness: 0.55,
      metalness: 0.05,
    })
  );

  // 1e. Glossy cream-white L1 veranda tiles (256x256)
  let verandaTex: THREE.CanvasTexture | null = null;
  const vtC = makeCanvas(256, 256);
  if (vtC) {
    const { canvas, ctx } = vtC;
    ctx.fillStyle = '#e7e4dc';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#c9c4b8';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      const p = i * 64;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 256);
      ctx.moveTo(0, p);
      ctx.lineTo(256, p);
      ctx.stroke();
    }
    verandaTex = trackTex(makeTex(canvas, anisotropy, 2, 10, true));
  }
  const verandaTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: verandaTex ? 0xffffff : 0xe7e4dc,
      ...(verandaTex ? { map: verandaTex } : {}),
      roughness: 0.24,
      metalness: 0.06,
    })
  );

  // 1f. Terracotta patterned Warmindo porch tiles (256x256)
  let terraTex: THREE.CanvasTexture | null = null;
  const ttC = makeCanvas(256, 256);
  if (ttC) {
    const { canvas, ctx } = ttC;
    ctx.fillStyle = '#b96b45';
    ctx.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#c77a52' : '#ad5e3b';
        ctx.fillRect(c * 64 + 2, r * 64 + 2, 60, 60);
        ctx.strokeStyle = '#e5b899';
        ctx.lineWidth = 2;
        ctx.strokeRect(c * 64 + 10, r * 64 + 10, 44, 44);
      }
    }
    terraTex = trackTex(makeTex(canvas, anisotropy, 2, 4, true));
  }
  const terracottaTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: terraTex ? 0xffffff : 0xb96b45,
      ...(terraTex ? { map: terraTex } : {}),
      roughness: 0.56,
      metalness: 0.04,
    })
  );

  // 1g. Shared solid architectural PBR materials (11 materials)
  const creamWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeae5da, roughness: 0.84, metalness: 0.02 })
  );
  const tuscanCreamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9d2c4, roughness: 0.56, metalness: 0.06 })
  );
  const ochreYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb89c42, roughness: 0.66, metalness: 0.04 })
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x22262d, roughness: 0.48, metalness: 0.72 })
  );
  const stainlessMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.82 })
  );
  const tintedGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.12,
      metalness: 0.32,
      transparent: true,
      opacity: 0.52,
    })
  );
  const redAccentMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc82626, roughness: 0.54, metalness: 0.06 })
  );
  const weatheredRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7b756d, roughness: 0.74, metalness: 0.28 })
  );
  const beigeGateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcec3ab, roughness: 0.64, metalness: 0.16 })
  );
  const curbYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.72, metalness: 0.04 })
  );
  const trashBlackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x13161b, roughness: 0.34, metalness: 0.08 })
  );

  // =========================================================================
  // 2. SINGLE SHARED SIGN ATLAS (2048x2048, all signage packed cleanly)
  // =========================================================================
  const signAtlas = createSignAtlas(2048, 2048);

  const placeSign = (
    parent: THREE.Object3D,
    planeW: number,
    planeH: number,
    x: number,
    y: number,
    z: number,
    tile: SignAtlasTile,
    rotY = Math.PI / 2,
    rotX = 0
  ): THREE.Mesh => {
    const mesh = signAtlas.createSignMesh(planeW, planeH, tile, trackGeo);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rotX, rotY, 0);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Tile 1: Warmindo Gede MiMilik fascia
  const warmindoFasciaTile = signAtlas.addTile(768, 192, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#c48335');
    bg.addColorStop(0.76, '#a56224');
    bg.addColorStop(1, '#7c4314');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Green & yellow bottom wave strip
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, h * 0.78, w, h * 0.07);
    ctx.fillStyle = '#166534';
    ctx.fillRect(0, h * 0.85, w, h * 0.15);

    // "Warmindo" bold blue w/ white outline
    ctx.font = '900 84px Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#f8fafc';
    ctx.strokeText('Warmindo', 22, h * 0.44);
    ctx.fillStyle = '#1d5fa7';
    ctx.fillText('Warmindo', 22, h * 0.44);

    // "Gede MiMilik" white italic script
    ctx.font = 'italic 900 58px Georgia, serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('Gede MiMilik', 432, h * 0.47);
  });

  // Tile 2: Indomie Seleraku red cloth skirt
  const indomieSkirtTile = signAtlas.addTile(512, 224, (ctx, w, h) => {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, w, h);
    // Subtle cloth folds
    for (let x = 0; x < w; x += 48) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, 0, 14, h);
    }
    // Top white text
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('INDOMIE SELERAKU', w / 2, 46);
    // Illustrated Indomie packs along lower band
    const packColors = ['#f8fafc', '#16a34a', '#f8fafc', '#ea580c', '#f8fafc'];
    for (let i = 0; i < 5; i++) {
      const px = 26 + i * 94;
      ctx.fillStyle = packColors[i];
      ctx.fillRect(px, 98, 76, 86);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(px + 6, 106, 64, 20);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(px + 38, 152, 20, 0, Math.PI * 2);
      ctx.fill();
    }
    // Bottom wavy ribbon
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, h - 18, w, 8);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, h - 10, w, 10);
  });

  // Tile 3: Hanging vertical RM UNI KAPAU JAYA banner (doubleSide)
  const kapauVertTile = signAtlas.addTile(
    256,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#c8d6a3';
      ctx.fillRect(0, 0, w, h);
      // Warm orange highlight bands
      ctx.fillStyle = '#d9a46c';
      ctx.fillRect(74, 102, w - 82, 92);
      // Top "RM UNI"
      ctx.fillStyle = '#14532d';
      ctx.font = '900 34px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('RM UNI', w / 2, 38);

      // Vertical red "KAPAU JAYA" along left column
      const letters = ['K', 'A', 'P', 'A', 'U', ' ', 'J', 'A', 'Y', 'A'];
      ctx.fillStyle = '#b91c1c';
      ctx.font = '900 36px Georgia, serif';
      letters.forEach((ch, idx) => {
        if (ch !== ' ') {
          ctx.fillText(ch, 34, 88 + idx * 41);
        }
      });

      // Right column text
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 18px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Menyediakan:', 84, 84);
      ctx.fillText('• Nasi Goreng', 84, 130);
      ctx.fillText('  Original', 84, 152);
      ctx.fillText('• Nasi Goreng', 84, 178);
      ctx.fillText('  Padang', 84, 200);

      ctx.font = '900 20px Arial, sans-serif';
      ctx.fillText('Jl. Dipatiukur', 84, 268);
      ctx.fillText('No. 80 A', 84, 294);
      ctx.fillStyle = '#14532d';
      ctx.fillText('di Lantai 2', 84, 336);

      // Bold red arrow pointing right (South toward Indomaret)
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(84, 366, 110, 12);
      ctx.beginPath();
      ctx.moveTo(192, 352);
      ctx.lineTo(232, 372);
      ctx.lineTo(192, 392);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1e3a8a';
      ctx.font = '700 15px Arial, sans-serif';
      ctx.fillText('Menerima Pesanan', 84, 434);
      ctx.fillText('Nasi Box', 84, 456);
    },
    { doubleSide: true }
  );

  // Tile 4: Warmindo yellow side menu board
  const warmindoMenuTile = signAtlas.addTile(192, 384, (ctx, w, h) => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, 58);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MENU', w / 2, 38);
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 16px Arial, sans-serif';
    ctx.textAlign = 'left';
    const items = [
      'Indomie Goreng',
      'Indomie Rebus',
      'Indomie Telor',
      'Nasi Telor',
      'Bubur Kacang',
      'Roti Bakar',
      'Es Teh Manis',
      'Kopi Susu',
      'Nutrisari',
      'Good Day',
    ];
    items.forEach((item, idx) => {
      ctx.fillText(`• ${item}`, 14, 92 + idx * 28);
    });
  });

  // Tile 5: Warmindo red patterned tablecloth
  const redClothTile = signAtlas.addTile(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#facc15' : '#1e3a8a';
        ctx.fillRect(c * 42 + 8, r * 42 + 8, 22, 22);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(c * 42 + 13, r * 42 + 13, 12, 12);
      }
    }
  });

  // Tile 6: Full-width Indomaret 3-stripe ribbon (DIPATIUKUR 80 A on left)
  const indoRibbonTile = signAtlas.addTile(768, 128, (ctx, w, h) => {
    ctx.fillStyle = '#cf2428';
    ctx.fillRect(0, 0, w, h * 0.34);
    ctx.fillStyle = '#144ca3';
    ctx.fillRect(0, h * 0.34, w, h * 0.34);
    ctx.fillStyle = '#f2c324';
    ctx.fillRect(0, h * 0.68, w, h * 0.32);

    // Subtle vertical aluminum panel joints
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 2;
    for (let x = 96; x < w; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    // Top-left white branch code
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 18px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('DIPATIUKUR 80 A', 14, 28);
  });

  // Tile 7: Protruding 3D oval Indomaret emblem face
  const indoEmblemTile = signAtlas.addTile(512, 208, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    drawIndomaretEmblem(ctx, w / 2, h / 2, w * 0.46, h * 0.42);
  });

  // Tile 8: L2 Left olive-yellow "RM UNI KAPAU JAYA / PINDAH KE LANTAI 2"
  const kapauPindahTile = signAtlas.addTile(640, 224, (ctx, w, h) => {
    ctx.fillStyle = '#bcc258';
    ctx.fillRect(0, 0, w, h);
    // Subtle vinyl shading
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(0,0,0,0.14)');
    grad.addColorStop(0.15, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.1)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#181f12';
    ctx.font = '900 50px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('RM UNI KAPAU JAYA', w / 2, 92);
    ctx.fillText('PINDAH KE LANTAI 2', w / 2, 162);
  });

  // Tile 9: L2 Center festive red-and-white scalloped Indonesian bunting with gold Garuda motifs
  const buntingTile = signAtlas.addTile(
    640,
    192,
    (ctx, w, h) => {
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(0, 0, w, h * 0.14);
      // 5 scalloped swags
      const swags = 5;
      const sw = w / swags;
      for (let i = 0; i < swags; i++) {
        const cx = (i + 0.5) * sw;
        // Outer red scallop
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(i * sw, h * 0.12);
        ctx.quadraticCurveTo(cx, h * 1.18, (i + 1) * sw, h * 0.12);
        ctx.closePath();
        ctx.fill();

        // Inner white scallop
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(i * sw + sw * 0.14, h * 0.14);
        ctx.quadraticCurveTo(cx, h * 0.94, (i + 1) * sw - sw * 0.14, h * 0.14);
        ctx.closePath();
        ctx.fill();

        // Gold Garuda emblem silhouette inside each white swag
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.ellipse(cx, h * 0.44, sw * 0.18, h * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(cx - sw * 0.22, h * 0.36);
        ctx.lineTo(cx, h * 0.26);
        ctx.lineTo(cx + sw * 0.22, h * 0.36);
        ctx.lineTo(cx, h * 0.58);
        ctx.closePath();
        ctx.fill();
      }
      // Top white ruffle trim
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.14);
      ctx.lineTo(w, h * 0.14);
      ctx.stroke();
    },
    { doubleSide: true }
  );

  // Tile 10: L2 Right arched RM UNI KAPAU JAYA + Rumah Gadang + Jln. Dipatiukur No 80A
  const kapauWindowTile = signAtlas.addTile(640, 320, (ctx, w, h) => {
    // Dark tinted window reflection backing
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#181c20');
    bg.addColorStop(0.5, '#262b30');
    bg.addColorStop(1, '#14171a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Top-left "RM"
    ctx.font = '900 48px Georgia, serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#f8fafc';
    ctx.fillStyle = '#b91c1c';
    ctx.textAlign = 'left';
    ctx.strokeText('RM', 18, 56);
    ctx.fillText('RM', 18, 56);

    // Arched "UNI KAPAU JAYA"
    ctx.save();
    ctx.font = '900 50px Georgia, serif';
    ctx.textAlign = 'center';
    const text = 'UNI KAPAU JAYA';
    const radius = 340;
    const centerX = w * 0.54;
    const centerY = 398;
    const startAngle = -0.44;
    const endAngle = 0.44;
    for (let i = 0; i < text.length; i++) {
      const t = i / (text.length - 1);
      const ang = startAngle + t * (endAngle - startAngle);
      ctx.save();
      ctx.translate(centerX + Math.sin(ang) * radius, centerY - Math.cos(ang) * radius);
      ctx.rotate(ang);
      ctx.strokeText(text[i], 0, 0);
      ctx.fillText(text[i], 0, 0);
      ctx.restore();
    }
    ctx.restore();

    // Minangkabau Rumah Gadang spiked roof illustration
    drawRumahGadang(ctx, w * 0.52, 168, 220, 108);

    // Address line "Jln. Dipatiukur No 80A"
    ctx.font = '900 42px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#f8fafc';
    ctx.fillStyle = '#b91c1c';
    ctx.strokeText('Jln. Dipatiukur No 80A', w / 2, 286);
    ctx.fillText('Jln. Dipatiukur No 80A', w / 2, 286);
  });

  // Tile 11: L2 Right olive-yellow bottom strip "RM UNI KAPAU JAYA Jl. Dipatiukur no. 80"
  const kapauStripTile = signAtlas.addTile(640, 128, (ctx, w, h) => {
    ctx.fillStyle = '#b9bf55';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#182012';
    ctx.font = '900 50px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('RM UNI KAPAU JAYA', w / 2, 66);
    ctx.font = '700 26px Arial, sans-serif';
    ctx.fillText('Jl. Dipatiukur no. 80', w / 2, 106);
  });

  // Tile 12: L1 Hanging PROMO INDOMARET PALING MURAH (17.900 / 13.900 / 14.900)
  const promoTile = signAtlas.addTile(
    640,
    208,
    (ctx, w, h) => {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(0, 0, w, h);
      // Red header bar
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 0, w, 44);
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 26px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PROMO INDOMARET PALING MURAH', w / 2, 31);

      // 3 product promo cards
      const promos = [
        { name: 'INDOMARET', price: '17.900', accent: '#1d4ed8' },
        { name: 'GENTLE GEN', price: '13.900', accent: '#0284c7' },
        { name: 'FRISIAN FLAG', price: '14.900', accent: '#dc2626' },
      ];
      promos.forEach((p, i) => {
        const px = 14 + i * 208;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px, 54, 196, 142);
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 3;
        ctx.strokeRect(px, 54, 196, 142);

        // Product thumbnail block
        ctx.fillStyle = p.accent;
        ctx.fillRect(px + 10, 66, 54, 78);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(px + 18, 76, 38, 22);

        // Label + bright yellow price tag
        ctx.fillStyle = '#dc2626';
        ctx.font = '900 16px Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(p.name, px + 72, 86);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(px + 70, 128, 118, 56);
        ctx.fillStyle = '#dc2626';
        ctx.font = '900 32px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.price, px + 129, 168);
      });
    },
    { doubleSide: true }
  );

  // Tile 13: L1 Hanging Blue PARKIR GRATIS KHUSUS KONSUMEN INDOMARET
  const parkirTile = signAtlas.addTile(
    512,
    208,
    (ctx, w, h) => {
      ctx.fillStyle = '#1854b4';
      ctx.fillRect(0, 0, w, h);
      // Red bottom notice strip
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(14, h - 42, w - 28, 28);

      // Bold white "PARKIR GRATIS"
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 52px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('PARKIR GRATIS', 18, 66);

      // Mini Indomaret badge top-right
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(390, 18, 106, 18);
      ctx.fillStyle = '#144ca3';
      ctx.fillRect(390, 36, 106, 18);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(390, 54, 106, 16);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'italic 900 16px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('Indomaret', 443, 50);

      // Subtext
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 18px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('KHUSUS KONSUMEN INDOMARET SAAT BERBELANJA', 18, 104);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(18, 118, 360, 32);
      ctx.fillStyle = '#1e3a8a';
      ctx.font = '700 16px Arial, sans-serif';
      ctx.fillText('Sesuai Peraturan Daerah Kota Bandung No. 1', 26, 140);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 14px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GUNAKANLAH KUNCI TAMBAHAN PADA KENDARAAN ANDA', w / 2, h - 22);
    },
    { doubleSide: true }
  );

  // Tile 14: L1 Far-right Blue BELANJA BERHADIAH MILIARAN poster
  const hadiahTile = signAtlas.addTile(
    256,
    256,
    (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#1e3a8a');
      bg.addColorStop(0.55, '#2563eb');
      bg.addColorStop(1, '#1d4ed8');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#facc15';
      ctx.font = '900 22px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BELANJA BERHADIAH', w / 2, 34);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 34px Arial, sans-serif';
      ctx.fillText('MILIARAN', w / 2, 72);

      // Stylized white SUV & scooter prize silhouettes
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(36, 110, 128, 62);
      ctx.fillStyle = '#334155';
      ctx.fillRect(54, 118, 62, 24);
      ctx.beginPath();
      ctx.arc(62, 174, 16, 0, Math.PI * 2);
      ctx.arc(138, 174, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(178, 122, 46, 52);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(16, 206, w - 32, 30);
      ctx.fillStyle = '#dc2626';
      ctx.font = '900 14px Arial, sans-serif';
      ctx.fillText('PELUANG MENANG LEBIH BESAR!', w / 2, 226);
    },
    { doubleSide: true }
  );

  // Tile 15: Roadside Pole Indomaret Lightbox
  const poleIndoTile = signAtlas.addTile(640, 256, (ctx, w, h) => {
    ctx.fillStyle = '#cf2428';
    ctx.fillRect(0, 0, w, h * 0.34);
    ctx.fillStyle = '#144ca3';
    ctx.fillRect(0, h * 0.34, w, h * 0.34);
    ctx.fillStyle = '#f2c324';
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
    drawIndomaretEmblem(ctx, w / 2, h / 2, w * 0.38, h * 0.38);
  });

  // Tile 16: Roadside Pole Blue Amenities Lightbox (Restroom / pulsa / DEBIT / PAKET)
  const poleAmenitiesTile = signAtlas.addTile(640, 160, (ctx, w, h) => {
    ctx.fillStyle = '#1551a8';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';

    // 1. Restroom female | male icon
    // Female
    ctx.beginPath();
    ctx.arc(54, 42, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(54, 56);
    ctx.lineTo(34, 108);
    ctx.lineTo(74, 108);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(45, 108, 7, 26);
    ctx.fillRect(56, 108, 7, 26);
    // Divider
    ctx.fillRect(88, 30, 5, 106);
    // Male
    ctx.beginPath();
    ctx.arc(124, 42, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(108, 58, 32, 42);
    ctx.fillRect(111, 100, 10, 34);
    ctx.fillRect(127, 100, 10, 34);

    // 2. Pulsa icon + text
    ctx.lineWidth = 6;
    ctx.strokeRect(216, 32, 46, 62);
    ctx.font = '900 42px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('i', 239, 78);
    ctx.font = '800 30px Arial, sans-serif';
    ctx.fillText('pulsa', 239, 134);

    // 3. DEBIT cards icon
    ctx.lineWidth = 5;
    ctx.strokeRect(344, 30, 86, 56);
    ctx.fillRect(344, 42, 86, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(326, 60, 88, 62);
    ctx.fillStyle = '#1551a8';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.fillText('DEBIT', 370, 102);

    // 4. PAKET + delivery truck icon
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 28px Arial, sans-serif';
    ctx.fillText('PAKET', 540, 46);
    ctx.fillRect(486, 62, 64, 52);
    ctx.fillRect(554, 74, 42, 40);
    ctx.fillStyle = '#1551a8';
    ctx.fillRect(564, 80, 22, 16);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(506, 122, 12, 0, Math.PI * 2);
    ctx.arc(576, 122, 12, 0, Math.PI * 2);
    ctx.fill();
  });

  // Tile 17: Round COFFEE GOLD Disc
  const coffeeGoldTile = signAtlas.addTile(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d9d2c4';
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.47, 0, Math.PI * 2);
    ctx.fillStyle = '#a88d4c';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#d4bc7c';
    ctx.stroke();

    ctx.fillStyle = '#291d0e';
    ctx.font = '900 38px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('COFFEE', w / 2, h * 0.46);
    ctx.font = '900 42px Georgia, serif';
    ctx.fillText('GOLD', w / 2, h * 0.67);
  });

  // Tile 18: Overhead Jl. Dipati Ukur Steel Gantry Billboard (Unpad Reuni Akbar ke-69)
  const gantryBillboardTile = signAtlas.addTile(768, 288, (ctx, w, h) => {
    // Warm red-to-gold gradient background
    const bg = ctx.createLinearGradient(0, 0, w, 0);
    bg.addColorStop(0, '#9e2a2b');
    bg.addColorStop(0.24, '#d9b56c');
    bg.addColorStop(0.76, '#d9b56c');
    bg.addColorStop(1, '#9e2a2b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Left & right portrait cards
    const drawPortrait = (cx: number, name: string, title: string, peci: boolean) => {
      // Dark navy suit shoulders
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.ellipse(cx, 206, 62, 54, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      // White shirt & red tie
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(cx - 16, 156);
      ctx.lineTo(cx + 16, 156);
      ctx.lineTo(cx, 202);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(cx - 4, 160, 8, 34);
      // Head
      ctx.fillStyle = '#e5b899';
      ctx.beginPath();
      ctx.ellipse(cx, 114, 24, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      // Hair or black peci
      ctx.fillStyle = '#111827';
      if (peci) {
        ctx.fillRect(cx - 24, 70, 48, 28);
      } else {
        ctx.beginPath();
        ctx.arc(cx, 102, 24, Math.PI, Math.PI * 2);
        ctx.fill();
      }
      // Nameplate ribbon
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(cx - 78, 206, 156, 26);
      ctx.fillStyle = '#1e3a8a';
      ctx.font = '900 13px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(name, cx, 223);
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(cx - 72, 234, 144, 22);
      ctx.fillStyle = '#334155';
      ctx.font = '700 11px Arial, sans-serif';
      ctx.fillText(title, cx, 249);
    };

    drawPortrait(96, 'Dr. FERRY JULIANTONO', 'Ketua Umum IKA Unpad', true);
    drawPortrait(w - 96, 'Ir. ISWARA', 'Wakil Ketua DPRD Jawa Barat', false);

    // Center headline & Unpad event copy
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.arc(w / 2, 46, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.font = '900 16px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('UNPAD', w / 2, 52);

    ctx.fillStyle = '#111827';
    ctx.font = '900 28px Arial, sans-serif';
    ctx.fillText('Kembali ke Jatinangor,', w / 2, 108);
    ctx.fillText('Kembali ke Jatidiri.', w / 2, 140);
    ctx.font = '800 21px Arial, sans-serif';
    ctx.fillStyle = '#1e3a8a';
    ctx.fillText('Reuni Akbar Unpad ke - 69', w / 2, 174);

    // Event schedule pill & gold footer
    ctx.fillStyle = '#111827';
    ctx.fillRect(w / 2 - 140, 188, 280, 26);
    ctx.fillStyle = '#facc15';
    ctx.font = '800 13px Arial, sans-serif';
    ctx.fillText('19 September 2026  •  UNPAD JATINANGOR', w / 2, 205);

    ctx.fillStyle = '#b45309';
    ctx.fillRect(190, 224, w - 380, 44);
    ctx.fillStyle = '#fef08a';
    ctx.font = '700 14px Arial, sans-serif';
    ctx.fillText('Pentas Seni  •  Bazaar & UMKM  •  Career Talk', w / 2, 251);
  });

  // =========================================================================
  // 3. SECTION A: WARMINDO GEDE MIMILIK (localZ = -2.5 .. -8.0)
  // =========================================================================
  const warmindo = new THREE.Group();
  warmindo.name = 'WarmindoGedeMiMilik';

  // Sidewalk apron + terracotta patterned porch
  addBox(warmindo, 2.2, 0.1, 5.5, -1.1, -0.05, -5.25, conblockMat);
  addBox(warmindo, 4.4, 0.12, 5.4, -3.8, 0.02, -5.25, terracottaTileMat);

  // Main white stucco kiosk enclosure (recessed open counter bay)
  addBox(warmindo, 4.4, 3.25, 5.4, -7.2, 1.62, -5.25, creamWallMat, true);
  // North side wall & South return wall with side doorway opening
  addBox(warmindo, 3.4, 3.25, 0.24, -3.5, 1.62, -2.65, creamWallMat, true);
  addBox(warmindo, 0.45, 3.25, 0.52, -2.25, 1.62, -6.55, creamWallMat, true);
  addBox(warmindo, 2.4, 0.72, 0.22, -3.8, 2.9, -7.85, creamWallMat);
  // Front upper lintel wall
  addBox(warmindo, 0.22, 0.75, 4.0, -2.25, 2.88, -4.65, creamWallMat);

  // Concrete roster breeze-blocks band at top of front & south walls
  addBox(warmindo, 0.16, 0.34, 3.3, -2.22, 2.66, -4.75, darkSteelMat);
  for (let i = 0; i < 11; i++) {
    addBox(warmindo, 0.2, 0.34, 0.05, -2.2, 2.66, -3.22 - i * 0.3, creamWallMat);
  }
  addBox(warmindo, 0.2, 0.05, 3.3, -2.2, 2.66, -4.75, creamWallMat);
  // South return wall breeze-blocks
  addBox(warmindo, 1.4, 0.28, 0.14, -2.85, 2.74, -7.82, darkSteelMat);
  for (let i = 0; i < 6; i++) {
    addBox(warmindo, 0.05, 0.28, 0.18, -2.25 - i * 0.24, 2.74, -7.82, creamWallMat);
  }

  // Sloped corrugated roof overhang & fascia backing
  const warmindoRoof = addBox(warmindo, 4.6, 0.12, 5.5, -3.6, 3.32, -5.25, corrugatedCanopyMat, true);
  warmindoRoof.rotation.z = -0.08;
  addBox(warmindo, 0.16, 0.82, 5.05, -1.62, 3.12, -5.1, weatheredRoofMat, true);
  placeSign(warmindo, 4.95, 0.78, -1.52, 3.12, -5.1, warmindoFasciaTile, Math.PI / 2);

  // Red "Cara Order" panel on north wall
  addBox(warmindo, 0.08, 1.75, 1.35, -2.35, 0.9, -3.15, redAccentMat);

  // Indomie glass showcase + red "INDOMIE SELERAKU" cloth skirt
  addBox(warmindo, 0.96, 0.84, 2.38, -2.42, 0.48, -4.8, redAccentMat, true);
  placeSign(warmindo, 2.34, 0.82, -1.92, 0.48, -4.8, indomieSkirtTile, Math.PI / 2);
  // Glass showcase box & aluminum mullions
  addBox(warmindo, 0.9, 0.96, 2.3, -2.42, 1.38, -4.8, tintedGlassMat);
  for (const dz of [-1.14, 0, 1.14]) {
    addBox(warmindo, 0.05, 0.98, 0.05, -1.98, 1.38, -4.8 + dz, stainlessMat);
  }
  for (const dy of [0.92, 1.38, 1.85]) {
    addBox(warmindo, 0.94, 0.04, 2.34, -2.42, dy, -4.8, stainlessMat);
  }
  // Slender front overhang support posts
  addCyl(warmindo, 0.03, 0.03, 2.85, 8, -1.78, 1.5, -3.45, stainlessMat);
  addCyl(warmindo, 0.03, 0.03, 2.85, 8, -1.78, 1.5, -5.85, stainlessMat);

  // 2 Hanging vertical "RM UNI KAPAU JAYA - di Lantai 2 ->" banners
  placeSign(warmindo, 0.68, 2.05, -1.62, 1.86, -4.75, kapauVertTile, Math.PI / 2 - 0.16);
  placeSign(warmindo, 0.64, 1.88, -1.88, 1.74, -5.42, kapauVertTile, Math.PI / 2 - 0.1);

  // Yellow side menu board + utility meter box on south corner pillar
  addBox(warmindo, 0.08, 1.32, 0.56, -2.02, 0.96, -6.55, curbYellowMat);
  placeSign(warmindo, 0.52, 1.28, -1.96, 0.96, -6.55, warmindoMenuTile, Math.PI / 2);
  addBox(warmindo, 0.22, 0.34, 0.24, -1.98, 2.05, -6.55, stainlessMat);

  // Red-cloth sidewalk table + wooden stool underneath
  addBox(warmindo, 0.78, 0.06, 0.98, -1.42, 0.74, -6.15, redAccentMat, true);
  placeSign(warmindo, 0.74, 0.94, -1.42, 0.775, -6.15, redClothTile, 0, -Math.PI / 2);
  for (const [lx, lz] of [
    [-0.34, -0.44],
    [0.34, -0.44],
    [-0.34, 0.44],
    [0.34, 0.44],
  ]) {
    addBox(warmindo, 0.06, 0.72, 0.06, -1.42 + lx, 0.36, -6.15 + lz, darkSteelMat);
  }
  // Wooden stool under table
  addBox(warmindo, 0.38, 0.05, 0.38, -1.42, 0.42, -6.15, warmWoodFasciaMat);
  addBox(warmindo, 0.32, 0.4, 0.32, -1.42, 0.2, -6.15, warmWoodFasciaMat);

  // Black office chair on sidewalk
  addCyl(warmindo, 0.24, 0.28, 0.06, 6, -1.12, 0.04, -5.18, darkSteelMat);
  addCyl(warmindo, 0.035, 0.035, 0.38, 8, -1.12, 0.24, -5.18, darkSteelMat);
  addBox(warmindo, 0.44, 0.08, 0.44, -1.12, 0.46, -5.18, darkSteelMat, true);
  addBox(warmindo, 0.07, 0.42, 0.38, -1.32, 0.74, -5.18, darkSteelMat);
  addBox(warmindo, 0.36, 0.04, 0.05, -1.14, 0.64, -4.96, darkSteelMat);
  addBox(warmindo, 0.36, 0.04, 0.05, -1.14, 0.64, -5.4, darkSteelMat);

  // Traffic cone beside table
  addBox(warmindo, 0.34, 0.04, 0.34, -1.25, 0.02, -5.75, darkSteelMat);
  addCyl(warmindo, 0.04, 0.14, 0.56, 8, -1.25, 0.31, -5.75, redAccentMat);

  // Black trash bag on north sidewalk edge
  addCyl(warmindo, 0.26, 0.32, 0.64, 8, -1.38, 0.32, -3.45, trashBlackMat);
  addCyl(warmindo, 0.14, 0.24, 0.24, 7, -1.36, 0.7, -3.45, creamWallMat);

  group.add(warmindo);

  // =========================================================================
  // 4. SECTION B: INDOMARET DIPATIUKUR 80A (L1) + RM UNI KAPAU JAYA (L2)
  //    (localZ = -8.0 .. -22.5)
  // =========================================================================
  const indomaret = new THREE.Group();
  indomaret.name = 'IndomaretDipatiUkur80A';

  // Conblock parking forecourt (with baked red-brick parking bay stripes)
  addBox(indomaret, 5.2, 0.1, 14.5, -2.6, -0.05, -15.25, conblockMat);

  // Glossy cream-white tiled veranda (y = 0.14 top)
  addBox(indomaret, 2.3, 0.14, 14.3, -6.1, 0.07, -15.25, verandaTileMat);
  // Black welcome mat at Indomaret sliding door
  addBox(indomaret, 0.76, 0.02, 1.38, -5.85, 0.15, -15.45, darkSteelMat);

  // Red/white concrete wheel-stoppers along porch edge
  for (const wz of [-10.6, -12.9, -15.5, -17.3, -19.5, -21.0]) {
    addBox(indomaret, 0.18, 0.12, 0.54, -4.86, 0.06, wz, redAccentMat);
    addBox(indomaret, 0.19, 0.125, 0.12, -4.86, 0.06, wz - 0.2, tuscanCreamMat);
    addBox(indomaret, 0.19, 0.125, 0.12, -4.86, 0.06, wz + 0.2, tuscanCreamMat);
  }

  // White South boundary wall + yellow/black curb + black trash bags
  addBox(indomaret, 7.2, 3.65, 0.26, -3.85, 1.82, -22.42, creamWallMat, true);
  addBox(indomaret, 7.3, 0.12, 0.34, -3.85, 3.7, -22.42, tuscanCreamMat);
  for (let i = 0; i < 6; i++) {
    addBox(
      indomaret,
      0.32,
      0.16,
      0.2,
      -0.16 - i * 0.32,
      0.08,
      -22.26,
      i % 2 === 0 ? curbYellowMat : darkSteelMat
    );
  }
  addCyl(indomaret, 0.18, 0.24, 0.44, 7, -1.65, 0.22, -22.02, trashBlackMat);
  addCyl(indomaret, 0.16, 0.22, 0.38, 7, -2.08, 0.19, -22.05, trashBlackMat);

  // Main 2-story commercial building shell
  addBox(indomaret, 8.8, 7.9, 14.4, -11.6, 3.95, -15.25, creamWallMat, true);
  // North & South framing wing walls
  addBox(indomaret, 2.2, 7.7, 0.24, -6.2, 3.85, -8.12, creamWallMat, true);
  addBox(indomaret, 2.2, 7.7, 0.24, -6.2, 3.85, -22.38, creamWallMat, true);
  // L2 floor slab separating L1 and L2
  addBox(indomaret, 2.3, 0.24, 14.3, -6.1, 3.48, -15.25, tuscanCreamMat, true);

  // ---- UPPER WOOD-GRAIN FASCIA, 3-STRIPE RIBBON & 3D OVAL EMBLEM ----
  addBox(indomaret, 0.38, 1.62, 14.5, -5.25, 6.96, -15.25, warmWoodFasciaMat, true);
  // Deep warm wood-grain soffit ceiling
  addBox(indomaret, 2.2, 0.14, 14.4, -6.15, 6.18, -15.25, warmWoodFasciaMat);
  // Full-width 3-stripe Red/Blue/Yellow Indomaret ribbon
  placeSign(indomaret, 14.35, 0.96, -5.04, 7.08, -15.25, indoRibbonTile, Math.PI / 2);

  // Protruding 3D white-framed oval Indomaret emblem on right (South end)
  addBox(indomaret, 0.2, 0.96, 2.38, -4.96, 7.08, -20.35, stainlessMat, true);
  placeSign(indomaret, 2.32, 0.9, -4.84, 7.08, -20.35, indoEmblemTile, Math.PI / 2);

  // Weathered translucent/grey corrugated roof canopy & rusted roof trim above fascia
  const topCanopy = addBox(indomaret, 2.8, 0.12, 14.55, -6.1, 8.38, -15.25, weatheredRoofMat, true);
  topCanopy.rotation.z = -0.22;
  addBox(indomaret, 0.24, 0.36, 14.55, -5.08, 8.88, -15.25, weatheredRoofMat, true);
  for (let rz = -8.4; rz >= -22.1; rz -= 2.28) {
    addBox(indomaret, 0.1, 1.1, 0.1, -5.28, 8.28, rz, darkSteelMat);
  }

  // ---- LANTAI 2: RM UNI KAPAU JAYA ----
  // Left bay (z = -8.2 .. -13.4): tinted glass + olive-yellow PINDAH KE LANTAI 2 banner + stainless railing
  addBox(indomaret, 0.16, 2.55, 5.1, -6.55, 4.86, -10.75, tintedGlassMat);
  placeSign(indomaret, 4.65, 1.44, -5.42, 5.2, -10.8, kapauPindahTile, Math.PI / 2);
  // Stainless tubular balcony railing with oval balusters
  addBox(indomaret, 0.05, 0.05, 5.05, -5.28, 4.44, -10.75, stainlessMat);
  addBox(indomaret, 0.05, 0.05, 5.05, -5.28, 3.68, -10.75, stainlessMat);
  for (let bz = -8.45; bz >= -13.05; bz -= 0.76) {
    addBox(indomaret, 0.04, 0.82, 0.04, -5.28, 4.05, bz, stainlessMat);
    // Oval baluster ring between posts
    if (bz > -13.0) {
      addBox(indomaret, 0.03, 0.44, 0.28, -5.28, 4.06, bz - 0.38, stainlessMat);
      addBox(indomaret, 0.04, 0.32, 0.18, -5.28, 4.06, bz - 0.38, tintedGlassMat);
    }
  }
  // Vertical white rainwater downpipe between left and center bay
  addCyl(indomaret, 0.055, 0.055, 2.75, 8, -5.22, 4.85, -13.38, tuscanCreamMat);

  // Center recessed terrace (z = -13.4 .. -17.6): 2 yellow round columns, octagonal dark ceiling trim, curved bunting balcony
  addBox(indomaret, 0.18, 2.6, 4.1, -7.2, 4.86, -15.5, tintedGlassMat);
  addBox(indomaret, 1.6, 2.6, 0.18, -6.5, 4.86, -13.5, ochreYellowMat);
  addBox(indomaret, 1.6, 2.6, 0.18, -6.5, 4.86, -17.5, ochreYellowMat);
  // 2 Ochre-yellow round columns
  addCyl(indomaret, 0.16, 0.17, 2.64, 10, -5.65, 4.86, -13.95, ochreYellowMat, true);
  addCyl(indomaret, 0.16, 0.17, 2.64, 10, -5.65, 4.86, -17.05, ochreYellowMat, true);
  // Octagonal dark ceiling trim + center rosette medallion
  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * Math.PI * 2;
    const seg = addBox(
      indomaret,
      0.14,
      0.08,
      0.95,
      -6.25 + Math.cos(ang) * 0.95,
      6.08,
      -15.5 + Math.sin(ang) * 0.95,
      darkSteelMat
    );
    seg.rotation.y = -ang;
  }
  addCyl(indomaret, 0.28, 0.28, 0.09, 8, -6.25, 6.08, -15.5, darkSteelMat);

  // Curved cream balcony ledge + 3-segment curved red/white Garuda bunting
  addBox(indomaret, 0.56, 0.24, 3.85, -5.18, 3.56, -15.5, tuscanCreamMat, true);
  addBox(indomaret, 0.32, 0.22, 2.2, -4.96, 3.56, -15.5, tuscanCreamMat);
  placeSign(indomaret, 1.45, 0.88, -5.06, 4.1, -14.12, buntingTile, Math.PI / 2 - 0.18);
  placeSign(indomaret, 1.5, 0.88, -4.94, 4.1, -15.5, buntingTile, Math.PI / 2);
  placeSign(indomaret, 1.45, 0.88, -5.06, 4.1, -16.88, buntingTile, Math.PI / 2 + 0.18);

  // Right tinted glass bay (z = -17.6 .. -22.3): RM UNI KAPAU JAYA arched Rumah Gadang + olive-yellow strip
  addBox(indomaret, 0.16, 2.62, 4.6, -5.65, 4.86, -19.95, tintedGlassMat);
  for (const mz of [-17.7, -19.95, -22.2]) {
    addBox(indomaret, 0.08, 2.64, 0.08, -5.58, 4.86, mz, stainlessMat);
  }
  placeSign(indomaret, 4.38, 1.78, -5.52, 5.18, -19.95, kapauWindowTile, Math.PI / 2);
  placeSign(indomaret, 4.38, 0.68, -5.52, 3.92, -19.95, kapauStripTile, Math.PI / 2);

  // ---- LANTAI 1: INDOMARET DIPATIUKUR 80A ----
  // Full-width white corrugated canopy (y = 3.35) with gutter pipe
  const l1Canopy = addBox(indomaret, 2.45, 0.14, 14.5, -5.15, 3.36, -15.25, corrugatedCanopyMat, true);
  l1Canopy.rotation.z = -0.07;
  addBox(indomaret, 0.1, 0.18, 14.5, -3.96, 3.24, -15.25, tuscanCreamMat);
  addCyl(indomaret, 0.05, 0.05, 3.25, 8, -4.98, 1.65, -8.32, tuscanCreamMat);

  // 2 Prominent round white-cream Tuscan columns flanking central entrance
  for (const cz of [-14.2, -16.95]) {
    addBox(indomaret, 0.62, 0.16, 0.62, -5.26, 0.22, cz, tuscanCreamMat, true);
    addCyl(indomaret, 0.25, 0.28, 0.14, 12, -5.26, 0.36, cz, tuscanCreamMat);
    addCyl(indomaret, 0.2, 0.24, 2.62, 12, -5.26, 1.72, cz, tuscanCreamMat, true);
    addCyl(indomaret, 0.26, 0.21, 0.14, 12, -5.26, 3.08, cz, tuscanCreamMat);
    addBox(indomaret, 0.6, 0.14, 0.6, -5.26, 3.22, cz, tuscanCreamMat);
  }

  // Open left concrete staircase going UP to Lantai 2 + metal handrail + beverage chiller under stairs
  const stairRun = 4.1;
  const stairRise = 3.25;
  const stairSteps = 12;
  for (let s = 0; s < stairSteps; s++) {
    const t = s / stairSteps;
    const sz = -9.65 - t * stairRun;
    const sy = 0.22 + t * stairRise;
    addBox(indomaret, 1.15, 0.14, 0.38, -6.22, sy, sz, beigeGateMat);
  }
  // Sloped concrete stair stringer beam
  const stringerLen = Math.hypot(stairRun, stairRise);
  const stringer = addBox(indomaret, 1.18, 0.24, stringerLen, -6.22, 1.7, -11.65, beigeGateMat, true);
  stringer.rotation.x = Math.atan2(stairRise, stairRun);
  // Stainless steel stair handrail
  const handrail = addBox(indomaret, 0.05, 0.05, stringerLen, -5.66, 2.52, -11.65, stainlessMat);
  handrail.rotation.x = Math.atan2(stairRise, stairRun);
  for (let p = 0; p < 5; p++) {
    const t = p / 4;
    addBox(
      indomaret,
      0.04,
      0.86,
      0.04,
      -5.66,
      0.66 + t * stairRise,
      -9.65 - t * stairRun,
      stainlessMat
    );
  }
  // Beverage chiller fridge under far-left stairs
  addBox(indomaret, 0.72, 1.88, 0.78, -6.58, 1.08, -8.82, darkSteelMat);
  addBox(indomaret, 0.06, 1.56, 0.68, -6.21, 1.14, -8.82, indomaretInteriorMat);
  addBox(indomaret, 0.04, 1.58, 0.7, -6.18, 1.14, -8.82, tintedGlassMat);

  // Recessed Indomaret aluminum-framed glass sliding doors + showcase windows + lit interior shelves
  addBox(indomaret, 0.12, 2.95, 7.4, -7.08, 1.62, -17.3, indomaretInteriorMat);
  addBox(indomaret, 0.08, 2.9, 7.3, -6.78, 1.62, -17.3, tintedGlassMat);
  // Aluminum door/window mullions
  for (const mz of [-13.8, -14.75, -15.45, -16.15, -17.2, -18.3, -19.4, -20.5]) {
    addBox(indomaret, 0.09, 2.94, 0.06, -6.74, 1.62, mz, stainlessMat);
  }
  addBox(indomaret, 0.09, 0.08, 7.3, -6.74, 3.04, -17.3, stainlessMat);
  addBox(indomaret, 0.09, 0.06, 7.3, -6.74, 2.38, -17.3, stainlessMat);
  // Door vertical pull handles
  addBox(indomaret, 0.06, 0.56, 0.04, -6.68, 1.28, -15.32, stainlessMat);
  addBox(indomaret, 0.06, 0.56, 0.04, -6.68, 1.28, -15.58, stainlessMat);

  // Folded beige accordion folding-gate (pintu harmonika) on right & center-right
  for (const gz of [-16.45, -20.68]) {
    for (let f = 0; f < 4; f++) {
      addBox(indomaret, 0.18, 2.92, 0.07, -6.64, 1.62, gz + (f - 1.5) * 0.09, beigeGateMat);
    }
  }

  // 2 small dark round cafe tables + chairs on right veranda
  for (const tz of [-18.25, -19.65]) {
    addCyl(indomaret, 0.34, 0.34, 0.04, 12, -5.92, 0.86, tz, darkSteelMat);
    addCyl(indomaret, 0.035, 0.035, 0.72, 8, -5.92, 0.5, tz, darkSteelMat);
    addCyl(indomaret, 0.22, 0.24, 0.04, 10, -5.92, 0.16, tz, darkSteelMat);
    // Pair of slim bistro chairs around each table
    for (const dz of [-0.48, 0.48]) {
      addBox(indomaret, 0.38, 0.04, 0.38, -5.92, 0.56, tz + dz, darkSteelMat);
      addBox(indomaret, 0.34, 0.38, 0.04, -5.92, 0.76, tz + dz * 1.38, darkSteelMat);
      addBox(indomaret, 0.04, 0.42, 0.04, -6.08, 0.35, tz + dz, darkSteelMat);
      addBox(indomaret, 0.04, 0.42, 0.04, -5.76, 0.35, tz + dz, darkSteelMat);
    }
  }

  // 3 Hanging porch banners under L1 canopy
  // 1) Yellow/red PROMO INDOMARET PALING MURAH (left-center)
  placeSign(indomaret, 3.45, 1.04, -4.65, 2.66, -11.4, promoTile, Math.PI / 2);
  // 2) Blue PARKIR GRATIS KHUSUS KONSUMEN INDOMARET (right-center)
  placeSign(indomaret, 2.45, 0.9, -4.65, 2.72, -17.35, parkirTile, Math.PI / 2);
  // 3) Blue BELANJA BERHADIAH MILIARAN poster (far right)
  placeSign(indomaret, 1.12, 0.92, -4.65, 2.72, -20.2, hadiahTile, Math.PI / 2);

  group.add(indomaret);

  // =========================================================================
  // 5. SECTION C: ROADSIDE DOUBLE-TIER INDOMARET POLE SIGN & COFFEE GOLD DISC
  //    (localZ = -22.1, localX = -0.68 — sleek white pole + rounded lightboxes, Photos 2, 8, 9, 11)
  // =========================================================================
  const poleSign = new THREE.Group();
  poleSign.name = 'IndomaretRoadsidePoleSign';

  const POLE_X = -0.68;
  const POLE_Z = -22.1;

  // Tall white/cream cylindrical steel pole + concrete base collar
  addCyl(poleSign, 0.14, 0.17, 0.34, 14, POLE_X, 0.17, POLE_Z, tuscanCreamMat);
  addCyl(poleSign, 0.085, 0.1, 4.95, 14, POLE_X, 2.48, POLE_Z, tuscanCreamMat, true);
  // Top horizontal white crossbar & side mounting brackets extending East (+X)
  const topArm = addCyl(poleSign, 0.048, 0.048, 2.48, 12, POLE_X + 1.2, 4.86, POLE_Z, tuscanCreamMat);
  topArm.rotation.z = Math.PI / 2;
  addBox(poleSign, 0.18, 0.06, 0.08, POLE_X + 0.14, 4.24, POLE_Z, stainlessMat);
  addBox(poleSign, 0.18, 0.06, 0.08, POLE_X + 0.14, 3.4, POLE_Z, stainlessMat);

  // Upper double-sided backlit Indomaret lightbox (prominent street-eye height)
  const BOX_X = POLE_X + 1.26;
  addBox(poleSign, 2.34, 0.96, 0.24, BOX_X, 4.24, POLE_Z, stainlessMat, true);
  placeSign(poleSign, 2.22, 0.86, BOX_X, 4.24, POLE_Z + 0.125, poleIndoTile, 0);
  placeSign(poleSign, 2.22, 0.86, BOX_X, 4.24, POLE_Z - 0.125, poleIndoTile, Math.PI);

  // Lower blue amenities lightbox (Restroom / pulsa / DEBIT / PAKET)
  addBox(poleSign, 2.34, 0.56, 0.2, BOX_X, 3.4, POLE_Z, stainlessMat, true);
  placeSign(poleSign, 2.22, 0.48, BOX_X, 3.4, POLE_Z + 0.105, poleAmenitiesTile, 0);
  placeSign(poleSign, 2.22, 0.48, BOX_X, 3.4, POLE_Z - 0.105, poleAmenitiesTile, Math.PI);

  // Round gold COFFEE GOLD disc below blue lightbox
  const DISC_X = POLE_X + 0.5;
  const discBody = addCyl(poleSign, 0.34, 0.34, 0.14, 18, DISC_X, 2.76, POLE_Z, tuscanCreamMat);
  discBody.rotation.x = Math.PI / 2;
  placeSign(poleSign, 0.48, 0.48, DISC_X, 2.76, POLE_Z + 0.075, coffeeGoldTile, 0);
  placeSign(poleSign, 0.48, 0.48, DISC_X, 2.76, POLE_Z - 0.075, coffeeGoldTile, Math.PI);

  // Orange traffic cone by curb
  addBox(poleSign, 0.32, 0.04, 0.32, -0.45, 0.02, -22.28, darkSteelMat);
  addCyl(poleSign, 0.04, 0.14, 0.54, 10, -0.45, 0.3, -22.28, redAccentMat);

  group.add(poleSign);

  // =========================================================================
  // 6. SECTION D: JL. DIPATI UKUR OVERHEAD STEEL GANTRY BILLBOARD
  //    (localZ = -22.48, cylindrical black steel columns, galvanized side wings & 3 top floodlights, Photos 1, 8, 9, 10)
  // =========================================================================
  const gantry = new THREE.Group();
  gantry.name = 'DipatiUkurOverheadGantryBillboard';

  const GANTRY_Z = -22.48; // cleanly behind Indomaret pole lightboxes at -22.1 (zero clipping)
  const WEST_COL_X = 0.35;
  const EAST_COL_X = 16.05;
  const SPAN_W = EAST_COL_X - WEST_COL_X; // 15.7m across Jl. Dipati Ukur
  const SPAN_CX = (WEST_COL_X + EAST_COL_X) * 0.5; // +8.2
  const CHORD_BOT_Y = 5.95; // realistic street clearance (~5.8m clear under billboard, Photo 8)
  const CHORD_TOP_Y = 7.75;

  // West & East heavy cylindrical black steel gantry columns w/ bolted flange baseplates (Photos 8 & 10)
  for (const cx of [WEST_COL_X, EAST_COL_X]) {
    addBox(gantry, 0.62, 0.14, 0.62, cx, 0.07, GANTRY_Z, darkSteelMat);
    addCyl(gantry, 0.21, 0.24, 7.85, 16, cx, 3.98, GANTRY_Z, darkSteelMat, true);
  }
  // Stone sphere bollards framing East gantry corner beside Jl. Multatuli entrance (Photo 8 & 10)
  const eastSphere = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 14, 10)), conblockMat);
  eastSphere.position.set(EAST_COL_X - 1.35, 0.28, GANTRY_Z + 0.1);
  eastSphere.castShadow = true;
  gantry.add(eastSphere);

  // Front & back horizontal truss chords (top & bottom)
  for (const dz of [-0.18, 0.18]) {
    addBox(gantry, SPAN_W, 0.12, 0.1, SPAN_CX, CHORD_BOT_Y, GANTRY_Z + dz, darkSteelMat, true);
    addBox(gantry, SPAN_W, 0.12, 0.1, SPAN_CX, CHORD_TOP_Y, GANTRY_Z + dz, darkSteelMat, true);
  }

  // Exposed steel lattice web struts on West (left) and East (right) bays outside billboard
  const strutXs = [1.05, 1.9, 2.75, 13.65, 14.5, 15.35];
  for (const sx of strutXs) {
    addBox(gantry, 0.08, CHORD_TOP_Y - CHORD_BOT_Y, 0.44, sx, (CHORD_BOT_Y + CHORD_TOP_Y) * 0.5, GANTRY_Z, darkSteelMat);
  }
  // Mid-height horizontal tie rail across exposed bays
  addBox(gantry, 2.6, 0.07, 0.42, 1.65, (CHORD_BOT_Y + CHORD_TOP_Y) * 0.5, GANTRY_Z, darkSteelMat);
  addBox(gantry, 2.6, 0.07, 0.42, 14.75, (CHORD_BOT_Y + CHORD_TOP_Y) * 0.5, GANTRY_Z, darkSteelMat);

  // Wide Overhead Unpad Reuni Akbar Billboard w/ galvanized silver side wing panels (Photos 1 & 8)
  const BB_W = 9.1;
  const BB_H = 3.45;
  const BB_Y = 7.55;
  // Galvanized silver side wing panels flanking the billboard (Photo 8)
  addBox(gantry, 0.92, BB_H + 0.12, 0.28, SPAN_CX - BB_W * 0.5 - 0.48, BB_Y, GANTRY_Z, stainlessMat, true);
  addBox(gantry, 0.92, BB_H + 0.12, 0.28, SPAN_CX + BB_W * 0.5 + 0.48, BB_Y, GANTRY_Z, stainlessMat, true);
  // South-facing (-Z) overhead gantry billboard: Yellow-green Partai Golkar "Selamat Hari Raya Idul Fitri 1447 H" (Photo 1)
  const gantryBackGolkarTile = signAtlas.addTile(384, 176, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, 0);
    bg.addColorStop(0, '#c8ca3c');
    bg.addColorStop(0.5, '#e2e25e');
    bg.addColorStop(1, '#c6c838');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Subtle golden mosque dome silhouette at bottom center
    ctx.fillStyle = 'rgba(180, 152, 24, 0.25)';
    ctx.beginPath();
    ctx.arc(w / 2, h - 18, 36, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(w / 2 - 58, h - 42, 116, 42);
    // Top center Partai Golkar banyan crest
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(w / 2, 20, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(w / 2, 18, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14532d';
    ctx.font = '800 7px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PARTAI GOLKAR', w / 2, 38);
    // Center green calligraphy-style greeting
    ctx.fillStyle = '#146c3a';
    ctx.font = '800 21px Georgia, serif';
    ctx.fillText('Selamat Hari Raya', w / 2, 60);
    ctx.font = '900 32px Georgia, serif';
    ctx.fillText('Idul Fitri', w / 2 - 12, 92);
    ctx.font = '800 11px Arial, sans-serif';
    ctx.fillText('1447 H', w / 2 + 64, 82);
    ctx.font = '700 10px Arial, sans-serif';
    ctx.fillText('Taqabbalallahu Minna wa Minkum', w / 2, 112);
    ctx.font = '800 13px Georgia, serif';
    ctx.fillText('Mohon Maaf Lahir dan Batin', w / 2, 128);
    // Left portrait silhouette (Radea Respati) & Right portrait silhouette (Bahlil Lahadalia w/ peci)
    for (const [px, hasPeci] of [
      [60, false],
      [w - 60, true],
    ] as const) {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(px, 116, 36, 42, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(px - 36, 114, 72, 24);
      ctx.fillStyle = '#d4a373';
      ctx.beginPath();
      ctx.ellipse(px, 60, 16, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hasPeci ? '#e5d3a1' : '#1e293b';
      ctx.fillRect(px - 15, 38, 30, 12);
    }
    // Bottom green name ribbons
    ctx.fillStyle = '#1b6e42';
    ctx.fillRect(10, h - 34, 132, 26);
    ctx.fillRect(w - 142, h - 34, 132, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 10px Arial, sans-serif';
    ctx.fillText('RADEA RESPATI', 76, h - 22);
    ctx.fillText('BAHLIL LAHADALIA', w - 76, h - 22);
    ctx.font = '600 7.5px Arial, sans-serif';
    ctx.fillText('Bendahara Partai Golkar Kota Bandung', 76, h - 12);
    ctx.fillText('Ketua Umum Partai Golkar', w - 76, h - 12);
  });

  // Main billboard backing & double-sided artwork (North +Z: Unpad Reuni Akbar, South -Z: Golkar Idul Fitri 1447 H)
  addBox(gantry, BB_W + 0.16, BB_H + 0.12, 0.32, SPAN_CX, BB_Y, GANTRY_Z, stainlessMat, true);
  placeSign(gantry, BB_W, BB_H, SPAN_CX, BB_Y, GANTRY_Z + 0.17, gantryBillboardTile, 0);
  placeSign(gantry, BB_W, BB_H, SPAN_CX, BB_Y, GANTRY_Z - 0.17, gantryBackGolkarTile, Math.PI);

  // 3 angled overhead floodlight arms rising above the billboard (Photo 8)
  for (const lx of [SPAN_CX - 2.6, SPAN_CX, SPAN_CX + 2.6]) {
    const armF = addCyl(gantry, 0.03, 0.03, 1.45, 8, lx, BB_Y + BB_H * 0.5 + 0.62, GANTRY_Z + 0.35, darkSteelMat);
    armF.rotation.x = 0.42;
    addBox(gantry, 0.28, 0.1, 0.2, lx, BB_Y + BB_H * 0.5 + 1.28, GANTRY_Z + 0.65, darkSteelMat);
    const armB = addCyl(gantry, 0.03, 0.03, 1.45, 8, lx, BB_Y + BB_H * 0.5 + 0.62, GANTRY_Z - 0.35, darkSteelMat);
    armB.rotation.x = -0.42;
    addBox(gantry, 0.28, 0.1, 0.2, lx, BB_Y + BB_H * 0.5 + 1.28, GANTRY_Z - 0.65, darkSteelMat);
  }

  group.add(gantry);

  // Finalize single shared sign atlas
  signAtlas.finalize();
  const signAtlasOverflow = signAtlas.hasOverflowed();

  const dispose = (): void => {
    signAtlas.dispose();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return { group, dispose, signAtlasOverflow };
}
