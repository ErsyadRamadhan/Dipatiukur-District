import * as THREE from 'three';
import {
  createBotanicalFoliageMaterial,
  createBotanicalLeafClusterTexture,
  createCrossedBotanicalCardGeometry,
} from './CourtyardVisualAssets';
import { BETUAH_BOUNDS, BETUAH_L1_HEIGHT, BETUAH_ORIGIN } from './betuahLayout';
import { buildDipatiUkurUnikomExtension } from './dipatiUkurUnikomExtension';
import { createOpenSourceCarManager } from './OpenSourceCarLoader';
import { createSignTextureBinder } from './signTextureLoader';

export interface BetuahDipatiUkurHandle {
  group: THREE.Group;
  vehicleGroups: THREE.Object3D[];
  update: (timeSec: number) => void;
  dispose: () => void;
}

const ROAD_SURFACE_Y = -0.14;
const ROAD_BASE_Y = -2.55;
const SIDEWALK_SURFACE_Y = 0;

function safeMakeCanvas(
  width: number,
  height: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return null;
  return { canvas, ctx };
}

function makeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  clamp = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!clamp) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Photo-matched Warmindo Betuah storefront facade (Photo 1),
 * Jl. Dipati Ukur streetscape + roadside signage + Kios + vans (Photo 2),
 * and across-the-street Bandung white colonial fence, trees, No-Parking signs & green Angkot (Photo 3).
 */
export function buildBetuahDipatiUkurStreetscape(
  parent: THREE.Object3D,
  interactables?: THREE.Object3D[],
  options: { loadExternalModels?: boolean; embeddedInMainWorld?: boolean } = {}
): BetuahDipatiUkurHandle {
  const embedded = Boolean(options.embeddedInMainWorld);
  const carManager = createOpenSourceCarManager();
  const root = new THREE.Group();
  root.name = 'BetuahDipatiUkurStreetscape';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    materials.push(mat);
    return mat;
  };
  const trackTex = <T extends THREE.Texture | null>(tex: T): T => {
    if (tex) textures.push(tex);
    return tex;
  };

  const addBox = (
    target: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    name?: string
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    if (name) mesh.name = name;
    target.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 1. PROCEDURAL TEXTURES MATCHED TO THE 3 GOOGLE STREET VIEW PHOTOS
  // =========================================================================

  // 1A. Corrugated Spandek Red-Yellow-Green Storefront Fascia (Photo 1)
  let spandekTex: THREE.CanvasTexture | null = null;
  const spC = safeMakeCanvas(1024, 512);
  if (spC) {
    const { canvas, ctx } = spC;
    // Top Red 42%, Middle Yellow 14%, Bottom Green 44%
    ctx.fillStyle = '#c43734';
    ctx.fillRect(0, 0, 1024, 215);
    ctx.fillStyle = '#e09a1d';
    ctx.fillRect(0, 215, 1024, 72);
    ctx.fillStyle = '#3b9b35';
    ctx.fillRect(0, 287, 1024, 225);

    // Vertical corrugated spandek sinusoidal rib shading
    const ribW = 14;
    for (let x = 0; x < 1024; x += ribW) {
      const grad = ctx.createLinearGradient(x, 0, x + ribW, 0);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0.24)');
      grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.14)');
      grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.04)');
      grad.addColorStop(0.82, 'rgba(0, 0, 0, 0.22)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.08)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, ribW, 512);
    }

    // Subtle horizontal top gutter shadow & lower fascia dirt weathering
    const topShade = ctx.createLinearGradient(0, 0, 0, 38);
    topShade.addColorStop(0, 'rgba(20, 12, 10, 0.34)');
    topShade.addColorStop(1, 'rgba(20, 12, 10, 0)');
    ctx.fillStyle = topShade;
    ctx.fillRect(0, 0, 1024, 38);

    const botShade = ctx.createLinearGradient(0, 456, 0, 512);
    botShade.addColorStop(0, 'rgba(12, 22, 10, 0)');
    botShade.addColorStop(1, 'rgba(12, 22, 10, 0.28)');
    ctx.fillStyle = botShade;
    ctx.fillRect(0, 456, 1024, 56);

    spandekTex = trackTex(makeTexture(canvas, 1, 1, true));
  }

  // 1B. Iconic Circular "WARMINDO BETUAH" Logo Disc (Photo 1 & 2: warm cream/beige disc with sage-green lower crescent)
  let roundLogoTex: THREE.CanvasTexture | null = null;
  const lgC = safeMakeCanvas(512, 512);
  if (lgC) {
    const { canvas, ctx } = lgC;
    const cx = 256;
    const cy = 256;
    const r = 254;

    ctx.fillStyle = '#c4b98d';
    ctx.fillRect(0, 0, 512, 512);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Warm cream/beige disc gradient fading softly into muted sage green
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 512);
    bgGrad.addColorStop(0, '#e2d8aa');
    bgGrad.addColorStop(0.62, '#d5cea2');
    bgGrad.addColorStop(1, '#c0c89a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 512);

    // Soft muted sage-green lower crescent
    ctx.fillStyle = '#8cb37f';
    ctx.beginPath();
    ctx.moveTo(0, 392);
    ctx.bezierCurveTo(155, 368, 355, 412, 512, 382);
    ctx.lineTo(512, 512);
    ctx.lineTo(0, 512);
    ctx.closePath();
    ctx.fill();

    // Top "WARMINDO" bold teal-green letters
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.font = '900 44px "Arial Black", "Segoe UI", sans-serif';
    ctx.fillStyle = '#156f54';
    ctx.fillText('WARMINDO', cx, 116);

    // Traditional pendopo / Rumah Betuah stilt house silhouette in center
    ctx.fillStyle = '#b9932c';
    ctx.beginPath();
    ctx.moveTo(cx - 56, 178);
    ctx.lineTo(cx + 56, 178);
    ctx.lineTo(cx + 84, 202);
    ctx.lineTo(cx - 84, 202);
    ctx.closePath();
    ctx.fill();

    // Wide lower dark-green pendopo roof
    ctx.fillStyle = '#14663c';
    ctx.beginPath();
    ctx.moveTo(cx - 88, 202);
    ctx.lineTo(cx + 88, 202);
    ctx.lineTo(cx + 134, 246);
    ctx.lineTo(cx - 134, 246);
    ctx.closePath();
    ctx.fill();

    // Dark outline trim & stilt-house pillars/railing
    ctx.fillStyle = '#1b4332';
    ctx.fillRect(cx - 108, 246, 216, 10);
    for (const px of [-92, -48, 0, 48, 92]) {
      ctx.fillRect(cx + px - 5, 256, 10, 56);
    }
    ctx.fillStyle = '#2d4c3b';
    ctx.fillRect(cx - 102, 286, 204, 8);
    ctx.fillRect(cx - 114, 308, 228, 10);

    // Bold teal-green "BETUAH" lettering across lower band
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.font = '900 66px "Arial Black", "Segoe UI", sans-serif';
    ctx.fillStyle = '#0f634c';
    ctx.fillText('BETUAH', cx, 364);

    // Subtitle "Est. 2022"
    ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#1c3b28';
    ctx.fillText('Est. 2022', cx, 420);

    ctx.restore();

    // Crisp outer warm cream/tan rim
    ctx.strokeStyle = '#c4b98d';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
    ctx.stroke();

    roundLogoTex = trackTex(makeTexture(canvas, 1, 1, true));
  }

  // 1C. Tall Vertical "WARMINDO BETUAH Est. 2022" Food Photo Collage Poster (Photo 1 South wall behind black sport bike)
  let frontYellowBannerTex: THREE.CanvasTexture | null = null;
  const ybC = safeMakeCanvas(256, 768);
  if (ybC) {
    const { canvas, ctx } = ybC;
    // Dark warm collage backing
    ctx.fillStyle = '#3b2b20';
    ctx.fillRect(0, 0, 256, 768);

    // 2x4 grid of warm food-dish circular plate frames
    const dishPalettes = [
      ['#d97706', '#fef08a'],
      ['#b45309', '#fde68a'],
      ['#991b1b', '#fed7aa'],
      ['#15803d', '#fef9c3'],
      ['#c2410c', '#fde047'],
      ['#7c2d12', '#fef3c7'],
      ['#a16207', '#fef08a'],
      ['#b91c1c', '#fde68a'],
    ] as const;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 2; col++) {
        const idx = row * 2 + col;
        const px = col * 128 + 6;
        const py = row * 192 + 6;
        ctx.fillStyle = idx % 2 === 0 ? '#574031' : '#4a372a';
        ctx.fillRect(px, py, 116, 180);
        const cx = px + 58;
        const cy = py + 90;
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(cx, cy, 46, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = dishPalettes[idx][0];
        ctx.beginPath();
        ctx.arc(cx, cy, 37, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = dishPalettes[idx][1];
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Centered red-yellow-green circular "WARMINDO BETUAH Est. 2022" medallion overlay (Photo 1)
    const mCx = 128;
    const mCy = 384;
    const mR = 96;
    ctx.save();
    ctx.beginPath();
    ctx.arc(mCx, mCy, mR, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#c83733';
    ctx.fillRect(mCx - mR, mCy - mR, mR * 2, mR * 0.72);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(mCx - mR, mCy - mR * 0.28, mR * 2, mR * 0.56);
    ctx.fillStyle = '#2e8b57';
    ctx.fillRect(mCx - mR, mCy + mR * 0.28, mR * 2, mR * 0.72);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef9c3';
    ctx.font = '900 22px "Arial Black", sans-serif';
    ctx.fillText('WARMINDO', mCx, mCy - 46);
    // Mini green house silhouette
    ctx.fillStyle = '#14532d';
    ctx.beginPath();
    ctx.moveTo(mCx - 34, mCy - 6);
    ctx.lineTo(mCx + 34, mCy - 6);
    ctx.lineTo(mCx + 24, mCy - 24);
    ctx.lineTo(mCx - 24, mCy - 24);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(mCx - 24, mCy - 6, 48, 22);
    ctx.fillStyle = '#0c2918';
    ctx.font = '900 28px "Arial Black", sans-serif';
    ctx.fillText('BETUAH', mCx, mCy + 36);
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('Est. 2022', mCx, mCy + 64);
    ctx.restore();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(mCx, mCy, mR - 2, 0, Math.PI * 2);
    ctx.stroke();

    frontYellowBannerTex = trackTex(makeTexture(canvas, 1, 1, true));
  }

  // 1D. Tall Roadside "WARMINDO BETUAH" Signboard (Photo 2 right foreground)
  let roadsideSignTex: THREE.CanvasTexture | null = null;
  const rsC = safeMakeCanvas(384, 768);
  if (rsC) {
    const { canvas, ctx } = rsC;
    // White central panel
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 384, 768);

    // Top Red-Yellow-Green header curves
    ctx.fillStyle = '#cf3733';
    ctx.fillRect(0, 0, 384, 112);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 112, 384, 26);
    ctx.fillStyle = '#43a047';
    ctx.fillRect(0, 138, 384, 34);

    ctx.textAlign = 'center';
    ctx.font = '900 44px "Arial Black", sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText('WARMINDO', 192, 54);
    ctx.fillStyle = '#22c55e';
    ctx.fillText('WARMINDO', 192, 54);

    ctx.font = '900 46px "Arial Black", sans-serif';
    ctx.strokeText('BETUAH', 192, 102);
    ctx.fillStyle = '#16a34a';
    ctx.fillText('BETUAH', 192, 102);

    // Menu text list matching Photo 2 verbatim
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'left';
    ctx.font = 'bold 28px Georgia, serif';
    ctx.fillText('Menyediakan :', 36, 224);

    const menuList = [
      '- Indomie Goreng',
      '- Indomie Rebus',
      '- Mie Tek-tek',
      '- Nasi Telur',
      '- Nasi Sarden',
      '- Nasi Ayam',
      '- Nasi Goreng',
      '- Nasi Maut',
      '- Es Teh',
      '- Es Jeruk',
      '- Kopi, Dll',
    ];
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    menuList.forEach((item, i) => {
      ctx.fillText(item, 44, 268 + i * 32);
    });

    // Bottom bright green gradient + Indomie bowl graphics
    const g = ctx.createLinearGradient(0, 610, 0, 768);
    g.addColorStop(0, '#86efac');
    g.addColorStop(0.4, '#22c55e');
    g.addColorStop(1, '#15803d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 615, 384, 153);

    // Bowl illustrations
    for (const [bx, by, col] of [
      [110, 690, '#f59e0b'],
      [212, 704, '#dc2626'],
      [308, 690, '#16a34a'],
    ] as const) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, by, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(bx, by, 35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(bx, by, 21, 0, Math.PI * 2);
      ctx.fill();
    }

    // Metallic border frame
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 374, 758);

    roadsideSignTex = trackTex(makeTexture(canvas, 1, 1, true));
  }

  // 1E. Interlocking Conblock / Paving Block Forecourt Texture (Photo 1)
  let conblockTex: THREE.CanvasTexture | null = null;
  const cbC = safeMakeCanvas(256, 256);
  if (cbC) {
    const { canvas, ctx } = cbC;
    ctx.fillStyle = '#5c6066';
    ctx.fillRect(0, 0, 256, 256);
    const bw = 32;
    const bh = 20;
    for (let row = 0; row < 14; row++) {
      const y = row * bh;
      const offset = (row % 2) * (bw / 2);
      for (let x = -bw; x < 256 + bw; x += bw) {
        const v = 106 + (((row * 17 + x * 7) % 24) - 12);
        ctx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 3})`;
        ctx.fillRect(x + offset + 2, y + 2, bw - 3, bh - 3);
      }
    }
    conblockTex = trackTex(makeTexture(canvas, 7, 2.2, false));
  }

  // 1F. Realistic 2-Lane Jl. Dipati Ukur Asphalt Road Texture (Photo 2 & 3)
  let dipatiUkurRoadTex: THREE.CanvasTexture | null = null;
  const rdC = embedded ? null : safeMakeCanvas(512, 512);
  if (rdC) {
    const { canvas, ctx } = rdC;
    // Slightly weathered Bandung dark grey asphalt
    ctx.fillStyle = '#474c52';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle damp tire tracks along both lanes
    const laneTrackYs = [110, 178, 332, 400];
    for (const ty of laneTrackYs) {
      const tg = ctx.createLinearGradient(0, ty - 28, 0, ty + 28);
      tg.addColorStop(0, 'rgba(30, 34, 38, 0)');
      tg.addColorStop(0.5, 'rgba(30, 34, 38, 0.28)');
      tg.addColorStop(1, 'rgba(30, 34, 38, 0)');
      ctx.fillStyle = tg;
      ctx.fillRect(0, ty - 28, 512, 56);
    }

    // Fine asphalt aggregate speckles
    for (let i = 0; i < 2400; i++) {
      const px = (i * 97) % 512;
      const py = (i * 53 + (i % 7) * 19) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(15,18,22,0.08)';
      ctx.fillRect(px, py, 2, 2);
    }

    // Gutter darkening along North & South edges
    ctx.fillStyle = 'rgba(22, 26, 28, 0.35)';
    ctx.fillRect(0, 0, 512, 20);
    ctx.fillRect(0, 492, 512, 20);

    // White solid edge lines
    ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.fillRect(0, 26, 512, 8);
    ctx.fillRect(0, 478, 512, 8);

    // White dashed center divider (Jl. Dipati Ukur)
    ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
    for (let x = 24; x < 512; x += 128) {
      ctx.fillRect(x, 250, 68, 12);
    }

    dipatiUkurRoadTex = trackTex(makeTexture(canvas, 22, 1, false));
  }

  // 1G. Red-Circle "No Parking (P)" Sign Texture (Photo 3)
  let noParkingTex: THREE.CanvasTexture | null = null;
  const npC = safeMakeCanvas(256, 256);
  if (npC) {
    const { canvas, ctx } = npC;
    // Solid white reflective sign base (opaque CircleGeometry, zero alpha rim fringe)
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 256);

    // Bold black P centered cleanly
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 144px Arial, sans-serif';
    ctx.fillText('P', 132, 134);

    // Thick red outer ring + diagonal slash
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.arc(128, 128, 114, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(46, 46);
    ctx.lineTo(210, 210);
    ctx.stroke();

    noParkingTex = trackTex(makeTexture(canvas, 1, 1, true));
  }

  // 1H. Green Bandung Angkot Side Livery with Bright Orange Arrow Stripe (Photo 3)
  let angkotSideTex: THREE.CanvasTexture | null = null;
  const akC = safeMakeCanvas(512, 256);
  if (akC) {
    const { canvas, ctx } = akC;
    // Bandung Emerald Green body
    ctx.fillStyle = '#158a55';
    ctx.fillRect(0, 0, 512, 256);

    // Upper window band (3 dark-tinted rectangular angkot windows)
    ctx.fillStyle = '#141a21';
    ctx.fillRect(36, 26, 126, 86);
    ctx.fillRect(178, 26, 138, 86);
    ctx.fillRect(334, 28, 118, 84);
    // Subtle window gloss
    ctx.fillStyle = 'rgba(200, 224, 240, 0.16)';
    ctx.fillRect(42, 32, 114, 24);
    ctx.fillRect(184, 32, 126, 24);
    ctx.fillRect(340, 34, 106, 24);

    // Bright orange Bandung Angkot lightning/wedge stripe along lower side (Photo 3!)
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(22, 152);
    ctx.lineTo(310, 126);
    ctx.lineTo(302, 150);
    ctx.lineTo(440, 132);
    ctx.lineTo(418, 162);
    ctx.lineTo(256, 178);
    ctx.lineTo(266, 156);
    ctx.lineTo(22, 178);
    ctx.closePath();
    ctx.fill();

    // Door seam lines & lower grey skirt
    ctx.strokeStyle = 'rgba(8, 36, 22, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(168, 20, 152, 210);
    ctx.strokeRect(326, 20, 138, 210);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, 228, 512, 28);

    angkotSideTex = trackTex(makeTexture(canvas, 1, 1, true));
  }

  // 1I. Kios Juara Roadside Banner Texture (Photo 2 right)
  let kiosBannerTex: THREE.CanvasTexture | null = null;
  const kbC = safeMakeCanvas(512, 160);
  if (kbC) {
    const { canvas, ctx } = kbC;
    const bg = ctx.createLinearGradient(0, 0, 512, 0);
    bg.addColorStop(0, '#f5e6c8');
    bg.addColorStop(0.5, '#d97706');
    bg.addColorStop(1, '#1c1917');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 160);
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(172, 18, 196, 124);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 5;
    ctx.strokeRect(176, 22, 188, 116);
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.font = '900 44px Georgia, serif';
    ctx.fillText('JUARA', 270, 88);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.fillText('KIOS ROKOK & KOPI', 270, 122);
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillText('SEDUH PANAS', 86, 86);
    kiosBannerTex = trackTex(makeTexture(canvas, 1, 1, true));
  }

  // 1J. Subtle Street Graffiti Pillar Tag (Photo 3 left-center white pillar)
  let graffitiTex: THREE.CanvasTexture | null = null;
  const grC = safeMakeCanvas(128, 128);
  if (grC) {
    const { canvas, ctx } = grC;
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(22, 92);
    ctx.bezierCurveTo(18, 36, 62, 26, 54, 74);
    ctx.bezierCurveTo(66, 32, 108, 36, 98, 86);
    ctx.moveTo(26, 68);
    ctx.lineTo(104, 62);
    ctx.stroke();
    ctx.fillStyle = 'rgba(71, 85, 105, 0.25)';
    ctx.fillRect(0, 96, 128, 32);
    graffitiTex = trackTex(makeTexture(canvas, 1, 1, true));
  }

  // =========================================================================
  // 2. SHARED MATERIALS
  // =========================================================================
  const spandekMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: spandekTex ?? undefined,
      roughness: 0.56,
      metalness: 0.24,
    })
  );
  const darkIronMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.58, metalness: 0.55 })
  );
  const greyPoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x717882, roughness: 0.52, metalness: 0.45 })
  );
  const whiteWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6e8ec, roughness: 0.86, metalness: 0.02 })
  );
  const whiteSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.48, metalness: 0.22 })
  );
  const concreteCurbMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb6bbc2, roughness: 0.88 })
  );
  const conblockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: conblockTex ? 0xffffff : 0x6b7280,
      map: conblockTex ?? undefined,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const darkRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.82 })
  );
  const rukoGreyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7b838d, roughness: 0.84 })
  );
  const rukoCreamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.86 })
  );
  const darkGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.2, metalness: 0.35 })
  );
  const yellowWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9a726, roughness: 0.72 })
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.24, metalness: 0.84 })
  );
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88 })
  );
  const trunkMat = trackMat(
    new THREE.MeshLambertMaterial({ color: 0x423226 })
  );
  const betuahDuLeafTex = createBotanicalLeafClusterTexture();
  if (betuahDuLeafTex) trackTex(betuahDuLeafTex);
  const leafDarkMat = trackMat(createBotanicalFoliageMaterial(betuahDuLeafTex, 0x5c8c48, 0.86));
  const leafMidMat = trackMat(createBotanicalFoliageMaterial(betuahDuLeafTex, 0x7cb256, 0.82));
  const leafLightMat = trackMat(createBotanicalFoliageMaterial(betuahDuLeafTex, 0x9ed268, 0.8));

  // =========================================================================
  // 3. PHOTO 1: WARMINDO BETUAH CORRUGATED STOREFRONT FASCIA & CIRCULAR LOGO
  // =========================================================================
  const facadeGroup = new THREE.Group();
  facadeGroup.name = 'BetuahStorefrontFacade';

  const fasciaW = 10.76;
  const fasciaH = 2.38;
  const fasciaBottomY = BETUAH_L1_HEIGHT - 0.04; // 3.16 (flush over L1 front header, no canopy overhang)
  const fasciaCenterY = fasciaBottomY + fasciaH / 2; // 4.35 (spans y = 3.16..5.54)
  const fasciaZ = BETUAH_BOUNDS.maxZ + 0.14; // 6.14 (mounted directly on Betuah building front)

  // Main front corrugated Red-Yellow-Green spandek signboard mounted directly on building
  addBox(
    facadeGroup,
    fasciaW,
    fasciaH,
    0.12,
    BETUAH_ORIGIN.x,
    fasciaCenterY,
    fasciaZ,
    spandekMat,
    'BetuahStorefrontFascia'
  );
  // Top & bottom galvanized flashing trims
  addBox(
    facadeGroup,
    fasciaW + 0.08,
    0.07,
    0.18,
    BETUAH_ORIGIN.x,
    fasciaBottomY + fasciaH + 0.02,
    fasciaZ,
    darkIronMat
  );
  addBox(
    facadeGroup,
    fasciaW + 0.08,
    0.06,
    0.16,
    BETUAH_ORIGIN.x,
    fasciaBottomY - 0.02,
    fasciaZ,
    darkIronMat
  );

  // Shallow corrugated side end-caps seating fascia cleanly flush against building side walls
  for (const sx of [BETUAH_BOUNDS.minX - 0.14, BETUAH_BOUNDS.maxX + 0.14]) {
    addBox(facadeGroup, 0.1, fasciaH, 0.24, sx, fasciaCenterY, BETUAH_BOUNDS.maxZ + 0.06, spandekMat);
  }

  // Iconic Circular "WARMINDO BETUAH" Logo Disc mounted dead-center on front fascia
  const logoDiscGroup = new THREE.Group();
  logoDiscGroup.name = 'BetuahRoundLogoSign';
  logoDiscGroup.position.set(BETUAH_ORIGIN.x, fasciaCenterY + 0.1, fasciaZ + 0.1);

  const logoRimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc4b98d, roughness: 0.45, metalness: 0.14 })
  );
  const logoFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: roundLogoTex ?? undefined,
      emissive: 0xfff5d6,
      emissiveMap: roundLogoTex ?? null,
      emissiveIntensity: 0.2,
      roughness: 0.36,
      metalness: 0.08,
    })
  );
  // Solid metallic backing cylinder + upright CircleGeometry face (avoids CylinderGeometry 90deg cap UV rotation)
  const discCylinder = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.04, 1.04, 0.08, 40)),
    logoRimMat
  );
  discCylinder.rotation.x = Math.PI / 2;
  logoDiscGroup.add(discCylinder);

  const discFrontFace = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(1.03, 40)),
    logoFaceMat
  );
  discFrontFace.position.z = 0.042;
  logoDiscGroup.add(discFrontFace);

  // Small black LED floodlight mounted directly under the circular logo (Photo 1)
  addBox(logoDiscGroup, 0.04, 0.04, 0.24, 0, -1.16, 0.08, darkIronMat);
  const lampHead = addBox(logoDiscGroup, 0.22, 0.14, 0.08, 0, -1.18, 0.2, darkIronMat);
  lampHead.rotation.x = -0.58;
  const lampLens = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.18, 0.1)),
    trackMat(
      new THREE.MeshBasicMaterial({ color: 0xfffbeb })
    )
  );
  lampLens.position.set(0, -1.14, 0.16);
  lampLens.rotation.x = -Math.PI / 2 - 0.58;
  logoDiscGroup.add(lampLens);
  facadeGroup.add(logoDiscGroup);

  // Tall Vertical Food Collage Poster mounted flat on South-edge wall behind black sport bike (Photo 1 left)
  const yellowBannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: frontYellowBannerTex ?? undefined,
      roughness: 0.65,
    })
  );
  const yellowBannerBackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2b20,
      roughness: 0.78,
    })
  );
  const yellowBanner = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.12, 2.85)),
    yellowBannerMat
  );
  yellowBanner.name = 'BetuahFrontYellowBanner';
  yellowBanner.position.set(BETUAH_BOUNDS.minX - 0.14, 2.15, BETUAH_BOUNDS.maxZ + 0.16);
  yellowBanner.rotation.y = 0;
  const yellowBannerBack = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.12, 2.85)),
    yellowBannerBackMat
  );
  yellowBannerBack.rotation.y = Math.PI;
  yellowBannerBack.position.z = -0.008;
  yellowBanner.add(yellowBannerBack);
  facadeGroup.add(yellowBanner);

  // Small tied black trash bags tucked on conblock right under South collage poster (Photos 1 & 2)
  const trashBagsGroup = new THREE.Group();
  trashBagsGroup.name = 'BetuahSouthTrashBags';
  const trashBagMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.52, metalness: 0.08 })
  );
  for (const [bx, bz, r] of [
    [34.26, 6.68, 0.22],
    [34.62, 6.54, 0.19],
  ] as const) {
    const bag = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(r, 1)), trashBagMat);
    bag.scale.set(1.05, 0.85, 0.95);
    bag.position.set(bx, r * 0.82, bz);
    trashBagsGroup.add(bag);
  }
  facadeGroup.add(trashBagsGroup);

  // White Metal Wastafel (Hand-Washing Sink) tucked flush near front-left wall (clear of parked bikes)
  const sinkGroup = new THREE.Group();
  sinkGroup.name = 'BetuahFrontWastafel';
  sinkGroup.position.set(35.35, 0, 6.32);
  for (const [lx, lz] of [
    [-0.28, -0.22],
    [0.28, -0.22],
    [-0.28, 0.22],
    [0.28, 0.22],
  ] as const) {
    addBox(sinkGroup, 0.032, 0.78, 0.032, lx, 0.39, lz, whiteSteelMat);
  }
  addBox(sinkGroup, 0.62, 0.22, 0.48, 0, 0.72, 0, whiteSteelMat);
  addBox(sinkGroup, 0.52, 0.03, 0.38, 0, 0.835, 0, chromeMat);
  addBox(sinkGroup, 0.58, 0.025, 0.44, 0, 0.18, 0, whiteSteelMat);
  // Chrome gooseneck faucet
  addBox(sinkGroup, 0.024, 0.24, 0.024, 0, 0.94, -0.18, chromeMat);
  addBox(sinkGroup, 0.024, 0.024, 0.14, 0, 1.05, -0.11, chromeMat);
  // Grey plastic drainage bucket underneath sink
  const bucket = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.11, 0.28, 12)),
    greyPoleMat
  );
  bucket.position.set(0.05, 0.34, 0);
  sinkGroup.add(bucket);
  facadeGroup.add(sinkGroup);

  // Yellow Wooden A-Frame Parking Stand tucked near North front edge (behind North scooters, clear of curb)
  const aFrame = new THREE.Group();
  aFrame.name = 'BetuahYellowAFrame';
  aFrame.position.set(44.85, 0, 6.48);
  aFrame.rotation.y = -0.18;
  for (const side of [-1, 1] as const) {
    const legA = addBox(aFrame, 0.05, 1.48, 0.04, side * 0.24, 0.72, -0.22, yellowWoodMat);
    legA.rotation.x = 0.28;
    const legB = addBox(aFrame, 0.05, 1.48, 0.04, side * 0.24, 0.72, 0.22, yellowWoodMat);
    legB.rotation.x = -0.28;
  }
  addBox(aFrame, 0.54, 0.05, 0.05, 0, 1.42, 0, yellowWoodMat);
  addBox(aFrame, 0.52, 0.04, 0.04, 0, 0.52, -0.28, yellowWoodMat);
  addBox(aFrame, 0.52, 0.04, 0.04, 0, 0.52, 0.28, yellowWoodMat);
  facadeGroup.add(aFrame);

  // Conblock interlocking paving block overlay on front entrance porch (z = 6.02..9.0)
  const conblockPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(13.2, 3.0)),
    conblockMat
  );
  conblockPlane.rotation.x = -Math.PI / 2;
  conblockPlane.position.set(BETUAH_ORIGIN.x, 0.004, 7.52);
  facadeGroup.add(conblockPlane);

  // Tall Roadside "WARMINDO BETUAH" Standing Signboard (Photo 1 top-left & Photo 2 foreground-left)
  const roadsideSignGroup = new THREE.Group();
  roadsideSignGroup.name = 'BetuahRoadsideSignboard';
  roadsideSignGroup.position.set(embedded ? 34.45 : 32.95, 0, embedded ? 7.45 : 8.65);
  const roadsideSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: roadsideSignTex ?? undefined,
      roughness: 0.42,
    })
  );
  if (embedded) {
    // Sleek single dark steel post on inner edge + elevated white-framed signboard (clears pedestrians & Kios DU eave)
    addBox(roadsideSignGroup, 0.065, 4.6, 0.065, 0, 2.3, -0.44, darkIronMat);
    addBox(roadsideSignGroup, 0.12, 2.15, 0.96, 0, 3.52, 0, whiteSteelMat);
    for (const [ox, ry] of [
      [0.066, Math.PI / 2],
      [-0.066, -Math.PI / 2],
    ] as const) {
      const face = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.9, 2.08)), roadsideSignMat);
      face.position.set(ox, 3.52, 0);
      face.rotation.y = ry;
      roadsideSignGroup.add(face);
    }
    facadeGroup.add(roadsideSignGroup);
  } else {
    // Standalone double-post framing
    for (const lz of [-0.52, 0.52]) {
      addBox(roadsideSignGroup, 0.08, 4.18, 0.08, 0, 2.09, lz, darkIronMat);
    }
    addBox(roadsideSignGroup, 0.14, 2.46, 1.38, 0, 2.98, 0, darkIronMat);
    for (const [ox, ry] of [
      [0.078, Math.PI / 2],
      [-0.078, -Math.PI / 2],
    ] as const) {
      const face = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.32, 2.38)), roadsideSignMat);
      face.position.set(ox, 2.98, 0);
      face.rotation.y = ry;
      roadsideSignGroup.add(face);
    }
  }

  root.add(facadeGroup);

  // =========================================================================
  // 4. PHOTO 2: JL. DIPATI UKUR 2-LANE ROAD, ROADSIDE SIGNBOARD, KIOS & RUKO
  //    (Skipped when embedded directly inside the main Jl. Dipati Ukur world!)
  // =========================================================================
  const streetGroup = new THREE.Group();
  streetGroup.name = 'BetuahDipatiUkurRoad';

  if (!embedded) {
    const sidewalkTileMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x8e9399, roughness: 0.9, metalness: 0.02 })
    );
    const roadMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: dipatiUkurRoadTex ? 0xffffff : 0x474c52,
        map: dipatiUkurRoadTex ?? undefined,
        roughness: 0.68,
        metalness: 0.08,
      })
    );
    // Wide continuous 2-lane Jl. Dipati Ukur asphalt street stretching past Warmindo Betuah all the way to Kampus UNIKOM (x in [-10, 166])
    const roadW = 176;
    const roadCenterX = 78;
    const roadD = 9.08;
    const roadCenterZ = 13.66;
    const roadH = ROAD_SURFACE_Y - ROAD_BASE_Y;
    addBox(
      streetGroup,
      roadW,
      roadH,
      roadD,
      roadCenterX,
      ROAD_BASE_Y + roadH / 2,
      roadCenterZ,
      roadMat
    );

    // Continuous North sidewalk extending West & East beyond Betuah porch all the way to Kampus UNIKOM
    const swH = SIDEWALK_SURFACE_Y - ROAD_BASE_Y;
    addBox(streetGroup, 43.5, swH, 3.2, 11.75, ROAD_BASE_Y + swH / 2, 7.52, sidewalkTileMat);
    addBox(streetGroup, 119.5, swH, 3.2, 106.25, ROAD_BASE_Y + swH / 2, 7.52, sidewalkTileMat);

    // Continuous South (opposite) sidewalk (z in [18.2, 20.8], y = 0) + concrete curb
    addBox(streetGroup, roadW, swH, 2.6, roadCenterX, ROAD_BASE_Y + swH / 2, 19.5, sidewalkTileMat);
    addBox(streetGroup, roadW, 0.18, 0.22, roadCenterX, -0.05, 18.22, concreteCurbMat);

    streetGroup.add(roadsideSignGroup);
  }

  // Neighboring Roadside Warung Rokok / Kios "KIOS JUARA" (Photo 2 right foreground)
  const kiosGroup = new THREE.Group();
  kiosGroup.name = 'BetuahNeighborKiosJuara';
  kiosGroup.position.set(29.85, 0, 7.25);
  // Grounded base plinth down to ROAD_BASE_Y
  addBox(kiosGroup, 3.2, 2.4, 2.2, 0, -1.2, 0, concreteCurbMat);
  // Yellow-painted kiosk wooden stall body + display counter
  addBox(kiosGroup, 2.9, 1.05, 1.65, 0, 0.525, -0.1, yellowWoodMat);
  addBox(kiosGroup, 2.9, 1.25, 0.12, 0, 1.65, -0.88, yellowWoodMat);
  addBox(kiosGroup, 0.12, 2.3, 1.65, -1.4, 1.15, -0.1, yellowWoodMat);
  addBox(kiosGroup, 0.12, 2.3, 1.65, 1.4, 1.15, -0.1, yellowWoodMat);
  // Sloped corrugated roof canopy overhanging sidewalk
  const kiosRoof = addBox(kiosGroup, 3.35, 0.08, 2.45, 0, 2.42, 0.25, darkRoofMat);
  kiosRoof.rotation.x = 0.22;
  // Printed "KIOS JUARA" fascia banner
  const kiosBannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kiosBannerTex ?? undefined,
      roughness: 0.55,
      side: THREE.DoubleSide,
    })
  );
  const kiosBanner = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.25, 0.72)), kiosBannerMat);
  kiosBanner.position.set(0, 2.04, 1.32);
  kiosGroup.add(kiosBanner);
  // Snack cabinet & wooden bench
  addBox(kiosGroup, 1.4, 0.64, 0.42, -0.45, 1.36, 0.45, darkGlassMat);
  addBox(kiosGroup, 1.2, 0.42, 0.36, 0.75, 0.21, 1.12, darkIronMat);
  streetGroup.add(kiosGroup);

  // Dipati Ukur Commercial Multi-Story Ruko Buildings along North side (Photo 2)
  const rukoSpecs: Array<{ x: number; w: number; h: number; d: number; mat: THREE.Material }> = [
    { x: 22.8, w: 7.4, h: 9.2, d: 6.4, mat: rukoGreyMat },
    { x: 15.2, w: 6.8, h: 10.6, d: 6.6, mat: rukoCreamMat },
    { x: 50.8, w: 6.4, h: 7.8, d: 6.2, mat: rukoCreamMat },
    { x: 58.2, w: 7.4, h: 9.4, d: 6.4, mat: rukoGreyMat },
  ];
  for (const ruko of rukoSpecs) {
    const totalH = ruko.h - ROAD_BASE_Y;
    addBox(streetGroup, ruko.w, totalH, ruko.d, ruko.x, ROAD_BASE_Y + totalH / 2, 2.5, ruko.mat);
    // Upper floor recessed windows
    for (let floorY = 4.2; floorY < ruko.h - 1.2; floorY += 2.8) {
      addBox(streetGroup, ruko.w * 0.62, 1.05, 0.14, ruko.x, floorY, 5.72, darkGlassMat);
    }
    // Ground-floor shopfront canopy
    addBox(streetGroup, ruko.w + 0.15, 0.22, 1.4, ruko.x, 3.15, 6.2, darkIronMat);
  }

  // Blue "LAUNDRY" hanging commercial sign on West ruko (Photo 2 center-right)
  const laundrySignMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4, emissive: 0x1e3a8a, emissiveIntensity: 0.22 })
  );
  addBox(streetGroup, 0.16, 1.15, 1.15, 25.4, 4.1, 7.15, laundrySignMat);

  // Overhead Cross-Street Jl. Dipati Ukur Billboard Gantry (Photo 2 far center)
  const gantryX = 11.5;
  addBox(streetGroup, 0.34, 8.8, 0.34, gantryX, 2.0, 8.8, greyPoleMat);
  addBox(streetGroup, 0.34, 8.8, 0.34, gantryX, 2.0, 18.6, greyPoleMat);
  addBox(streetGroup, 0.28, 1.75, 10.4, gantryX, 6.1, 13.7, darkIronMat);
  const billboardFaceMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 })
  );
  addBox(streetGroup, 0.34, 1.55, 8.6, gantryX, 6.1, 13.7, billboardFaceMat);

  // Parked White Bandung Travel Van (HiAce style) on North street curb (Photo 2)
  const vanGroup = new THREE.Group();
  vanGroup.name = 'BetuahDipatiUkurWhiteVan';
  vanGroup.position.set(24.6, ROAD_SURFACE_Y, 10.55);
  vanGroup.rotation.y = Math.PI / 2; // Facing East along Jl. Dipati Ukur
  const vanFallback = new THREE.Group();
  vanFallback.name = 'BetuahWhiteVanFallback';
  vanGroup.add(vanFallback);
  const vanWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.22 })
  );
  addBox(vanFallback, 1.88, 1.68, 4.55, 0, 1.12, 0, vanWhiteMat);
  addBox(vanFallback, 1.86, 0.72, 0.45, 0, 0.72, 2.38, vanWhiteMat);
  addBox(vanFallback, 1.72, 0.62, 0.08, 0, 1.48, 2.3, darkGlassMat);
  addBox(vanFallback, 1.92, 0.56, 3.1, 0, 1.46, -0.35, darkGlassMat);
  addBox(vanFallback, 1.92, 0.22, 0.24, 0, 0.38, 2.52, darkIronMat);
  addBox(vanFallback, 1.92, 0.22, 0.24, 0, 0.38, -2.28, darkIronMat);
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16));
  const rimGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.24, 12));
  for (const [wx, wz] of [
    [-0.92, 1.48],
    [0.92, 1.48],
    [-0.92, -1.36],
    [0.92, -1.36],
  ] as const) {
    const wMesh = new THREE.Mesh(wheelGeo, tireMat);
    wMesh.rotation.z = Math.PI / 2;
    wMesh.position.set(wx, 0.32, wz);
    vanFallback.add(wMesh);
    const rMesh = new THREE.Mesh(rimGeo, chromeMat);
    rMesh.rotation.z = Math.PI / 2;
    rMesh.position.set(wx, 0.32, wz);
    vanFallback.add(rMesh);
  }
  carManager.registerSlot({
    carRoot: vanGroup,
    fallbackGroup: vanFallback,
    variant: 'VAN',
    bodyHex: 0xf1f5f9,
    targetLength: 4.75,
    widthFactor: 0.88,
    heightFactor: 1.08,
    rimStyle: 'SILVER_ALLOY',
    castShadow: false,
    drivable: true,
    drivableId: 'betuah-parked-van',
  });
  streetGroup.add(vanGroup);

  // Parked Grey SUV across the street (Photo 2 left side)
  const suvGroup = new THREE.Group();
  suvGroup.name = 'BetuahDipatiUkurParkedSuv';
  suvGroup.position.set(27.2, ROAD_SURFACE_Y, 16.85);
  suvGroup.rotation.y = -Math.PI / 2;
  const suvFallback = new THREE.Group();
  suvFallback.name = 'BetuahParkedSuvFallback';
  suvGroup.add(suvFallback);
  const suvGreyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x525860, roughness: 0.3, metalness: 0.42 })
  );
  addBox(suvFallback, 1.78, 0.78, 4.15, 0, 0.72, 0, suvGreyMat);
  addBox(suvFallback, 1.62, 0.58, 2.25, 0, 1.38, -0.22, suvGreyMat);
  addBox(suvFallback, 1.66, 0.46, 2.0, 0, 1.38, -0.22, darkGlassMat);
  for (const [wx, wz] of [
    [-0.86, 1.32],
    [0.86, 1.32],
    [-0.86, -1.28],
    [0.86, -1.28],
  ] as const) {
    const wMesh = new THREE.Mesh(wheelGeo, tireMat);
    wMesh.rotation.z = Math.PI / 2;
    wMesh.position.set(wx, 0.32, wz);
    suvFallback.add(wMesh);
  }
  carManager.registerSlot({
    carRoot: suvGroup,
    fallbackGroup: suvFallback,
    variant: 'SUV',
    bodyHex: 0x525860,
    targetLength: 4.25,
    rimStyle: 'SILVER_ALLOY',
    castShadow: false,
    drivable: true,
    drivableId: 'betuah-parked-suv',
  });
  streetGroup.add(suvGroup);

  // Overhead Black Utility Wires crossing front of Betuah & Jl. Dipati Ukur (Photo 1 & 2)
  const streetPoleXs = [19.5, 33.4, 46.8, 60.0];
  for (const px of streetPoleXs) {
    const poleH = 6.9 - ROAD_BASE_Y;
    const pole = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.08, 0.12, poleH, 10)),
      greyPoleMat
    );
    pole.position.set(px, ROAD_BASE_Y + poleH / 2, 9.05);
    streetGroup.add(pole);
    addBox(streetGroup, 0.08, 0.08, 0.65, px, 6.45, 9.05, darkIronMat);
  }
  for (let i = 0; i < streetPoleXs.length - 1; i++) {
    const xA = streetPoleXs[i];
    const xB = streetPoleXs[i + 1];
    for (const [wy, wz, sag] of [
      [4.55, 9.08, 0.22],
      [4.78, 9.14, 0.18],
      [5.06, 9.18, 0.26],
      [6.25, 9.06, 0.34],
    ] as const) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xA, wy, wz),
        new THREE.Vector3((xA + xB) / 2, wy - sag, wz),
        new THREE.Vector3(xB, wy, wz),
      ]);
      const wire = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(curve, 14, 0.015, 4, false)),
        darkIronMat
      );
      streetGroup.add(wire);
    }
  }

  if (!embedded) {
    root.add(streetGroup);
  }

  // =========================================================================
  // 5. PHOTO 3: DEPAN BETUAH - WHITE FENCE, TREES, NO-PARKING SIGNS & ANGKOT
  // =========================================================================
  const oppositeGroup = new THREE.Group();
  oppositeGroup.name = 'BetuahDipatiUkurOppositeSide';

  const fenceZ = 20.68;

  // Tall White Colonial Concrete Wall + Vertical Steel Picket Fence (x in [14, 66])
  const fenceGroup = new THREE.Group();
  fenceGroup.name = 'BetuahOppositeWhiteFence';

  // Continuous white lower masonry wall (leaves sliding gate gap at x in [45.6, 50.2])
  const wallLeftLen = 45.6 - 14.0;
  addBox(fenceGroup, wallLeftLen, 1.08, 0.24, 14.0 + wallLeftLen / 2, 0.54, fenceZ, whiteWallMat);
  const wallRightLen = 66.0 - 50.2;
  addBox(fenceGroup, wallRightLen, 1.08, 0.24, 50.2 + wallRightLen / 2, 0.54, fenceZ, whiteWallMat);

  // Upper horizontal steel rails + vertical white steel pickets
  const addPicketSpan = (minX: number, maxX: number): void => {
    const span = maxX - minX;
    const midX = (minX + maxX) / 2;
    addBox(fenceGroup, span, 0.05, 0.05, midX, 2.34, fenceZ, whiteSteelMat);
    addBox(fenceGroup, span, 0.05, 0.05, midX, 1.14, fenceZ, whiteSteelMat);
    for (let px = minX + 0.22; px < maxX - 0.12; px += 0.22) {
      addBox(fenceGroup, 0.026, 1.22, 0.026, px, 1.74, fenceZ, whiteSteelMat);
    }
  };
  addPicketSpan(14.2, 45.4);
  addPicketSpan(50.4, 65.8);

  // Square white concrete pillars with beveled caps every 4.5m
  const pillarXs = [14.2, 18.7, 23.2, 27.7, 32.2, 36.7, 41.2, 45.5, 50.3, 54.8, 59.3, 63.8];
  for (const px of pillarXs) {
    addBox(fenceGroup, 0.36, 2.48, 0.36, px, 1.24, fenceZ, whiteWallMat);
    addBox(fenceGroup, 0.44, 0.1, 0.44, px, 2.52, fenceZ, whiteWallMat);
  }

  // Subtle street graffiti tag on concrete gate pillar (Photo 3)
  if (graffitiTex) {
    const grafFace = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.42, 0.62)),
      trackMat(new THREE.MeshStandardMaterial({ map: graffitiTex, roughness: 0.9 }))
    );
    grafFace.position.set(45.5, 0.72, fenceZ - 0.186);
    grafFace.rotation.y = Math.PI;
    fenceGroup.add(grafFace);
  }

  // White Steel Sliding Gate (Pagar Geser Putih) at x in [45.7, 50.1] (Photo 3 left)
  addBox(fenceGroup, 4.4, 0.08, 0.08, 47.9, 1.98, fenceZ, whiteSteelMat);
  addBox(fenceGroup, 4.4, 0.08, 0.08, 47.9, 0.24, fenceZ, whiteSteelMat);
  addBox(fenceGroup, 4.4, 0.06, 0.06, 47.9, 1.12, fenceZ, whiteSteelMat);
  for (let gx = 45.8; gx <= 50.0; gx += 0.26) {
    addBox(fenceGroup, 0.03, 1.72, 0.03, gx, 1.11, fenceZ, whiteSteelMat);
  }
  oppositeGroup.add(fenceGroup);

  // Classic White Bandung Colonial / Institutional Buildings behind the White Fence (Photo 3)
  const colonialSpecs: Array<{ x: number; w: number; d: number; h: number }> = [
    { x: 26.5, w: 12.0, d: 7.5, h: 4.8 },
    { x: 40.5, w: 13.6, d: 7.8, h: 5.2 },
    { x: 54.8, w: 11.4, d: 7.4, h: 4.9 },
  ];
  for (const col of colonialSpecs) {
    const bodyH = col.h - ROAD_BASE_Y;
    addBox(oppositeGroup, col.w, bodyH, col.d, col.x, ROAD_BASE_Y + bodyH / 2, 26.8, whiteWallMat);
    // Shaded verandah columns & windows facing Jl. Dipati Ukur (-Z)
    for (let cx = col.x - col.w / 2 + 1.4; cx <= col.x + col.w / 2 - 1.2; cx += 2.6) {
      addBox(oppositeGroup, 0.24, 3.6, 0.24, cx, 1.8, 22.7, whiteWallMat);
      addBox(oppositeGroup, 1.1, 1.4, 0.1, cx, 2.2, 23.02, darkGlassMat);
    }
    // Dark hipped Bandung clay-tile roof overhang
    const roofSlope = addBox(oppositeGroup, col.w + 1.2, 0.28, col.d + 2.2, col.x, col.h + 0.65, 26.4, darkRoofMat);
    roofSlope.rotation.x = -0.18;
    addBox(oppositeGroup, col.w * 0.72, 1.35, col.d * 0.62, col.x, col.h + 1.15, 26.8, darkRoofMat);
  }

  // Towering Shady Jl. Dipati Ukur Street Trees in Concrete Planter Boxes (Photo 2 & 3)
  const streetTreeXs = [19.4, 25.2, 31.2, 36.2, 41.6, 47.4, 53.6, 60.5];
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.34, 1, 8));
  const branchGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.16, 1, 6));
  const crownGeo = trackGeo(createCrossedBotanicalCardGeometry(2.15));
  const leafPalette = [leafDarkMat, leafMidMat, leafLightMat];
  const soilMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x3b2f24 }));

  streetTreeXs.forEach((tx, idx) => {
    const tz = 19.35 + (idx % 2) * 0.35;
    const treeGroup = new THREE.Group();
    treeGroup.name = 'BetuahDipatiUkurStreetTree';
    treeGroup.position.set(tx, 0, tz);

    // Square raised concrete tree planter box on opposite sidewalk
    addBox(treeGroup, 1.55, 0.24, 1.45, 0, 0.12, 0, concreteCurbMat);
    addBox(treeGroup, 1.35, 0.22, 1.25, 0, 0.14, 0, soilMat);

    // Tall gnarled Angsana/Mahogany trunk + spreading upper branches
    const trunkH = 3.8 + (idx % 3) * 0.45;
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.scale.set(1, trunkH, 1);
    trunk.position.y = trunkH / 2;
    treeGroup.add(trunk);

    for (let b = 0; b < 3; b++) {
      const ang = (b / 3) * Math.PI * 2 + idx * 0.9;
      const br = new THREE.Mesh(branchGeo, trunkMat);
      br.scale.set(1, 2.2, 1);
      br.position.set(Math.cos(ang) * 0.72, trunkH + 0.55, Math.sin(ang) * 0.72);
      br.rotation.z = -Math.cos(ang) * 0.62;
      br.rotation.x = Math.sin(ang) * 0.62;
      treeGroup.add(br);
    }

    // Lush layered drooping green canopy overhanging the sidewalk & street edge
    const canopyClusters: Array<[number, number, number, number, number]> = [
      [0, trunkH + 1.85, 0, 2.65, 1.65],
      [-1.55, trunkH + 1.25, -0.85, 1.95, 1.35],
      [1.55, trunkH + 1.35, -0.75, 1.9, 1.35],
      [0.2, trunkH + 1.1, -1.65, 1.85, 1.25],
      [-1.1, trunkH + 1.4, 1.15, 1.8, 1.3],
      [1.2, trunkH + 1.5, 1.1, 1.85, 1.35],
    ];
    canopyClusters.forEach(([cx, cy, cz, rx, ry], ci) => {
      const puff = new THREE.Mesh(crownGeo, leafPalette[(idx + ci) % leafPalette.length]);
      puff.scale.set(rx, ry, rx * 0.92);
      puff.position.set(cx, cy, cz);
      puff.rotation.set(ci * 0.4, idx * 0.7, ci * 0.3);
      treeGroup.add(puff);
    });

    oppositeGroup.add(treeGroup);
  });

  // Dual Iconic Red-Circle "No Parking (P)" Signs + Tall Grey Streetlight Pole (Photo 3 center)
  const signsGroup = new THREE.Group();
  signsGroup.name = 'BetuahNoParkingSigns';
  const npMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: noParkingTex ?? undefined,
      roughness: 0.36,
      metalness: 0.06,
    })
  );
  const signBackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.55, metalness: 0.35 })
  );

  // Tall grey streetlight pole at x = 39.25, z = 18.68
  const lampPoleH = 6.9;
  const lampPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.055, 0.085, lampPoleH, 10)),
    greyPoleMat
  );
  lampPole.position.set(39.25, lampPoleH / 2, 18.68);
  signsGroup.add(lampPole);
  addBox(signsGroup, 0.08, 0.08, 1.15, 39.25, lampPoleH - 0.1, 18.18, greyPoleMat);
  addBox(signsGroup, 0.28, 0.08, 0.48, 39.25, lampPoleH - 0.15, 17.65, darkIronMat);

  // Slim lower signpost right next to streetlight (Photo 3)
  const lowerPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.03, 2.55, 8)),
    greyPoleMat
  );
  lowerPole.position.set(40.15, 1.275, 18.92);
  signsGroup.add(lowerPole);

  const addNoParkingDisc = (x: number, y: number, z: number, radius: number, yawY: number): void => {
    const signDiscGroup = new THREE.Group();
    signDiscGroup.position.set(x, y, z);
    signDiscGroup.rotation.y = yawY;

    const rimDisc = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius, radius, 0.022, 32)),
      signBackMat
    );
    rimDisc.rotation.x = Math.PI / 2;
    signDiscGroup.add(rimDisc);

    // Upright front (+Z) and back (-Z, facing Betuah across Jl. Dipati Ukur) CircleGeometry faces
    const faceGeo = trackGeo(new THREE.CircleGeometry(radius - 0.004, 32));
    const frontFace = new THREE.Mesh(faceGeo, npMat);
    frontFace.position.z = 0.012;
    signDiscGroup.add(frontFace);

    const backFace = new THREE.Mesh(faceGeo, npMat);
    backFace.position.z = -0.012;
    backFace.rotation.y = Math.PI;
    signDiscGroup.add(backFace);

    signsGroup.add(signDiscGroup);
  };
  // Upper sign mounted on tall streetlight pole + lower sign mounted on slim pole
  addNoParkingDisc(39.25, 4.35, 18.6, 0.31, -0.35);
  addNoParkingDisc(40.15, 2.48, 18.88, 0.25, 0);
  oppositeGroup.add(signsGroup);

  // Authentic Curbside Plastic Trash Bags near Tree Planter (Photo 3 left)
  const bagGeo = trackGeo(new THREE.DodecahedronGeometry(0.24, 1));
  const bagSpecs: Array<[number, number, number, number]> = [
    [43.65, 0.2, 19.35, 0x2563eb],
    [44.08, 0.18, 19.42, 0x1d4ed8],
    [43.35, 0.19, 19.48, 0x18181b],
    [45.15, 0.17, 19.52, 0xdc2626],
  ];
  for (const [bx, by, bz, color] of bagSpecs) {
    const bag = new THREE.Mesh(
      bagGeo,
      trackMat(new THREE.MeshStandardMaterial({ color, roughness: 0.52 }))
    );
    bag.scale.set(1.1, 0.85, 1.0);
    bag.position.set(bx, by, bz);
    oppositeGroup.add(bag);
  }

  // Iconic Green Bandung Angkot (Suzuki APV / Carry with Bright Orange Side Stripe - Photo 3!)
  const angkotGroup = new THREE.Group();
  angkotGroup.name = 'BetuahBandungAngkot';
  angkotGroup.position.set(37.65, ROAD_SURFACE_Y, 15.65);
  // Facing West (-X) along far lane of Jl. Dipati Ukur, matching Photo 3 orientation
  angkotGroup.rotation.y = -Math.PI / 2;
  const angkotFallback = new THREE.Group();
  angkotFallback.name = 'BetuahBandungAngkotFallback';
  angkotGroup.add(angkotFallback);

  const angkotGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x158a55, roughness: 0.34, metalness: 0.24 })
  );
  const angkotSideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: angkotSideTex ?? undefined,
      roughness: 0.36,
      metalness: 0.2,
    })
  );
  const tailLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.35 })
  );
  const headLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 0.35 })
  );
  const plateYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42 })
  );

  // Main van cabin box (left/right sides carry the orange Bandung lightning stripe texture)
  const cabinMats: THREE.Material[] = [
    angkotSideMat, // +X side
    angkotSideMat, // -X side
    angkotGreenMat, // top roof
    darkIronMat, // underbody
    angkotGreenMat, // front face
    angkotGreenMat, // rear tailgate
  ];
  const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.62, 1.48, 3.65)), cabinMats);
  cabin.position.set(0, 1.08, -0.15);
  angkotFallback.add(cabin);

  // Sloped front nose hood & windshield
  const hood = addBox(angkotFallback, 1.6, 0.72, 0.62, 0, 0.68, 1.92, angkotGreenMat);
  hood.rotation.x = 0.12;
  const windshield = addBox(angkotFallback, 1.46, 0.64, 0.08, 0, 1.38, 1.78, darkGlassMat);
  windshield.rotation.x = -0.32;
  // Rear tailgate window
  addBox(angkotFallback, 1.38, 0.62, 0.06, 0, 1.36, -1.99, darkGlassMat);
  // Roof rain gutter trim & front/rear bumpers
  addBox(angkotFallback, 1.66, 0.05, 3.68, 0, 1.83, -0.15, darkIronMat);
  addBox(angkotFallback, 1.66, 0.22, 0.2, 0, 0.36, 2.18, darkIronMat);
  addBox(angkotFallback, 1.66, 0.22, 0.2, 0, 0.36, -2.02, darkIronMat);
  // Headlights, taillights & yellow Bandung public-transport plates
  for (const sx of [-0.58, 0.58]) {
    addBox(angkotFallback, 0.28, 0.16, 0.06, sx, 0.72, 2.22, headLightMat);
    addBox(angkotFallback, 0.18, 0.34, 0.06, sx, 0.82, -1.99, tailLightMat);
    // Side mirrors
    addBox(angkotFallback, 0.12, 0.16, 0.06, sx * 1.48, 1.18, 1.62, darkIronMat);
  }
  addBox(angkotFallback, 0.38, 0.14, 0.04, 0, 0.5, 2.24, plateYellowMat);
  addBox(angkotFallback, 0.38, 0.14, 0.04, 0, 0.56, -2.01, plateYellowMat);

  // 4 Angkot wheels resting cleanly on asphalt (y = 0 in local space = ROAD_SURFACE_Y)
  const akWheelGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 16));
  const akRimGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 12));
  for (const [wx, wz] of [
    [-0.78, 1.28],
    [0.78, 1.28],
    [-0.78, -1.24],
    [0.78, -1.24],
  ] as const) {
    const wheel = new THREE.Mesh(akWheelGeo, tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.28, wz);
    angkotFallback.add(wheel);
    const rim = new THREE.Mesh(akRimGeo, chromeMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(wx, 0.28, wz);
    angkotFallback.add(rim);
  }
  carManager.registerSlot({
    carRoot: angkotGroup,
    drivable: !embedded,
    fallbackGroup: angkotFallback,
    variant: 'VAN',
    bodyHex: 0x158a55,
    targetLength: 4.15,
    widthFactor: 0.84,
    heightFactor: 1.04,
    rimStyle: 'SILVER_ALLOY',
    castShadow: false,
  });
  oppositeGroup.add(angkotGroup);

  if (!embedded) {
    root.add(oppositeGroup);
  }

  // =========================================================================
  // 6. EXPANDED JL. DIPATI UKUR SIDEWALK NEAR WARMINDO BETUAH
  //    (Zebra Cross, Minimarket Mini, Gerobak Batagor/Cilok, Gerobak Bubur Ayam,
  //     Angkot Ngetem & Sleeping Betuah Campus Cat)
  // =========================================================================
  const expandedSidewalkGroup = new THREE.Group();
  expandedSidewalkGroup.name = 'BetuahDipatiUkurExpandedSidewalk';

  // 6A. Crisp Zebra Cross spanning Jl. Dipati Ukur directly East of Betuah (x = 46.2 .. 49.0)
  const zebraGroup = new THREE.Group();
  zebraGroup.name = 'BetuahDipatiUkurZebraCross';
  const zebraPaintMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72, metalness: 0.04 })
  );
  for (let zi = 0; zi < 7; zi += 1) {
    const zz = 9.9 + zi * 1.18;
    addBox(zebraGroup, 2.75, 0.014, 0.56, 47.6, ROAD_SURFACE_Y + 0.008, zz, zebraPaintMat);
  }
  // Stop lines approaching the zebra crossing
  addBox(zebraGroup, 0.24, 0.014, 4.1, 45.45, ROAD_SURFACE_Y + 0.008, 11.4, zebraPaintMat);
  addBox(zebraGroup, 0.24, 0.014, 4.1, 49.85, ROAD_SURFACE_Y + 0.008, 15.85, zebraPaintMat);
  if (!embedded) {
    expandedSidewalkGroup.add(zebraGroup);
  }

  // 6B. Minimarket Mini ("DU-MART 24 JAM") on ground floor of East Ruko 1 (x = 50.8, z = 5.65)
  const minimarketGroup = new THREE.Group();
  minimarketGroup.name = 'BetuahMinimarketMini';
  let minimarketSignTex: THREE.CanvasTexture | null = null;
  const mmC = safeMakeCanvas(512, 128);
  if (mmC) {
    const { canvas, ctx } = mmC;
    // Classic Indonesian minimarket red-blue-yellow tri-stripe fascia
    ctx.fillStyle = '#0f2f76';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 512, 22);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 22, 512, 14);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 110, 512, 18);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 42px Arial, sans-serif';
    ctx.fillText('DU-MART', 210, 82);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('MINIMARKET 24 JAM', 385, 76);
    minimarketSignTex = trackTex(makeTexture(canvas, 1, 1, true));
  }
  const minimarketFasciaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: minimarketSignTex ?? undefined,
      emissive: 0xffffff,
      emissiveMap: minimarketSignTex ?? null,
      emissiveIntensity: 0.28,
      roughness: 0.36,
    })
  );
  const minimarketInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfefce8,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.45,
      roughness: 0.6,
    })
  );
  const brightGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.34,
    })
  );
  // Illuminated fascia signboard mounted flush under ruko canopy
  addBox(minimarketGroup, 6.2, 0.92, 0.18, 50.8, 2.92, 6.26, minimarketFasciaMat);
  // Recessed brightly lit storefront interior backing + colorful stocked snack shelves
  addBox(minimarketGroup, 5.8, 2.45, 0.1, 50.8, 1.24, 5.66, minimarketInteriorMat);
  const shelfColors = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b];
  for (let si = 0; si < 4; si += 1) {
    const sx = 48.55 + si * 1.45;
    addBox(minimarketGroup, 1.05, 1.75, 0.14, sx, 1.05, 5.74, whiteSteelMat);
    for (let row = 0; row < 3; row += 1) {
      addBox(
        minimarketGroup,
        0.92,
        0.22,
        0.1,
        sx,
        0.58 + row * 0.48,
        5.82,
        trackMat(new THREE.MeshStandardMaterial({ color: shelfColors[(si + row) % shelfColors.length], roughness: 0.5 }))
      );
    }
  }
  // Glass storefront panes + central sliding entrance door frame
  addBox(minimarketGroup, 5.9, 2.45, 0.06, 50.8, 1.24, 5.94, brightGlassMat);
  for (const fx of [47.85, 49.95, 51.65, 53.75]) {
    addBox(minimarketGroup, 0.08, 2.48, 0.12, fx, 1.24, 5.95, darkIronMat);
  }
  // Red sidewalk trash bin & blue ATM/Promo standee outside DU-Mart
  addBox(minimarketGroup, 0.42, 0.68, 0.42, 48.1, 0.34, 6.42, trackMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 })));
  addBox(minimarketGroup, 0.56, 1.15, 0.12, 53.45, 0.58, 6.45, trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 })));
  if (!embedded) {
    expandedSidewalkGroup.add(minimarketGroup);
  }

  // 6C. Helper for Authentic Bandung Street Food Gerobak (Batagor/Cilok & Bubur Ayam)
  const gerobakWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 }));
  const gerobakBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.58 }));
  const gerobakYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55 }));
  const warmBulbMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 1.5 })
  );
  const stoolRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }));
  const foodGoldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.68 }));
  const foodWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 }));

  const buildBandungGerobak = (opts: {
    name: string;
    x: number;
    z: number;
    accentMat: THREE.Material;
    title: string;
    subtitle: string;
    bannerBg: string;
    bannerAccent: string;
  }) => {
    const g = new THREE.Group();
    g.name = opts.name;
    g.position.set(opts.x, 0, opts.z);

    // Lower cart wooden box + painted front panel
    addBox(g, 1.68, 0.86, 0.82, 0, 0.72, 0, gerobakWoodMat);
    addBox(g, 1.7, 0.46, 0.84, 0, 0.62, 0, opts.accentMat);
    // Upper corner posts + glass display vitrine on left half + stainless steamer pot (dandang) on right half
    for (const [px, pz] of [
      [-0.8, -0.38],
      [0.8, -0.38],
      [-0.8, 0.38],
      [0.8, 0.38],
    ] as const) {
      addBox(g, 0.06, 1.15, 0.06, px, 1.66, pz, gerobakWoodMat);
    }
    addBox(g, 0.88, 0.66, 0.72, -0.34, 1.48, 0, brightGlassMat);
    // Inside vitrine: batagor/cilok or shredded chicken/cakwe trays
    addBox(g, 0.34, 0.14, 0.44, -0.5, 1.24, 0, foodGoldMat);
    addBox(g, 0.32, 0.16, 0.42, -0.14, 1.25, 0, foodWhiteMat);
    // Stainless steel dandang (steamer/cauldron pot) + lid
    const dandang = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.22, 0.2, 0.36, 14)),
      chromeMat
    );
    dandang.position.set(0.46, 1.32, 0);
    g.add(dandang);
    // Sloped tarp canopy roof + hanging warm lamp bulb
    const canopy = addBox(g, 2.05, 0.07, 1.32, 0, 2.26, 0.06, opts.accentMat);
    canopy.rotation.x = 0.14;
    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.065, 8, 8)), warmBulbMat);
    bulb.position.set(0, 2.04, 0.25);
    g.add(bulb);
    // Two spoked cart wheels + front support leg
    const cartWheelGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.07, 14));
    for (const wx of [-0.62, 0.62]) {
      const w = new THREE.Mesh(cartWheelGeo, tireMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.32, 0);
      g.add(w);
    }
    addBox(g, 0.08, 0.36, 0.08, 0.76, 0.18, 0.3, gerobakWoodMat);
    // Printed front gerobak banner
    const bc = safeMakeCanvas(512, 128);
    if (bc) {
      const { canvas, ctx } = bc;
      ctx.fillStyle = opts.bannerBg;
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = opts.bannerAccent;
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, 500, 116);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '900 36px Arial, sans-serif';
      ctx.fillText(opts.title, 256, 60);
      ctx.fillStyle = opts.bannerAccent;
      ctx.font = 'bold 21px Arial, sans-serif';
      ctx.fillText(opts.subtitle, 256, 100);
      const bTex = trackTex(makeTexture(canvas, 1, 1, true));
      const bPlane = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(1.78, 0.44)),
        trackMat(new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.55, side: THREE.DoubleSide }))
      );
      bPlane.position.set(0, 2.02, 0.46);
      g.add(bPlane);
    }
    // 2 plastic stools for customers waiting on the sidewalk
    addBox(g, 0.32, 0.42, 0.32, -0.42, 0.21, 0.78, stoolRedMat);
    addBox(g, 0.32, 0.42, 0.32, 0.42, 0.21, 0.78, stoolRedMat);
    expandedSidewalkGroup.add(g);
  };

  buildBandungGerobak({
    name: 'BetuahGerobakBatagor',
    x: 46.35,
    z: 7.35,
    accentMat: gerobakBlueMat,
    title: 'BATAGOR & CILOK',
    subtitle: 'BUMBU KACANG KHAS BANDUNG',
    bannerBg: '#0c4a6e',
    bannerAccent: '#fde047',
  });

  if (!embedded) {
    buildBandungGerobak({
      name: 'BetuahGerobakBubur',
      x: 55.65,
      z: 7.35,
      accentMat: gerobakYellowMat,
      title: 'BUBUR AYAM DU',
      subtitle: 'CAKWE · SATE ATI · KERUPUK',
      bannerBg: '#7c2d12',
      bannerAccent: '#fef08a',
    });
  }

  // 6D. Angkot Ngetem parked curbside on North lane near DU-Mart & Betuah (x = 52.6, z = 10.48)
  const angkotNgetemGroup = new THREE.Group();
  angkotNgetemGroup.name = 'BetuahAngkotNgetem';
  angkotNgetemGroup.position.set(52.6, ROAD_SURFACE_Y, 10.48);
  angkotNgetemGroup.rotation.y = Math.PI / 2; // Facing East (+X) curbside waiting for passengers
  const ngetemBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.62, 1.48, 3.65)), cabinMats);
  ngetemBody.position.set(0, 1.08, -0.15);
  angkotNgetemGroup.add(ngetemBody);
  const ngetemHood = addBox(angkotNgetemGroup, 1.6, 0.72, 0.62, 0, 0.68, 1.92, angkotGreenMat);
  ngetemHood.rotation.x = 0.12;
  const ngetemWindshield = addBox(angkotNgetemGroup, 1.46, 0.64, 0.08, 0, 1.38, 1.78, darkGlassMat);
  ngetemWindshield.rotation.x = -0.32;
  addBox(angkotNgetemGroup, 1.38, 0.62, 0.06, 0, 1.36, -1.99, darkGlassMat);
  addBox(angkotNgetemGroup, 1.66, 0.22, 0.2, 0, 0.36, 2.18, darkIronMat);
  addBox(angkotNgetemGroup, 1.66, 0.22, 0.2, 0, 0.36, -2.02, darkIronMat);
  // Route placard on windshield ("ST. HALL - DIPATI UKUR")
  addBox(angkotNgetemGroup, 0.68, 0.16, 0.04, 0.32, 1.18, 1.85, plateYellowMat);
  const hazardMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.9 })
  );
  for (const sx of [-0.62, 0.62]) {
    addBox(angkotNgetemGroup, 0.22, 0.14, 0.06, sx, 0.72, 2.22, hazardMat);
    addBox(angkotNgetemGroup, 0.18, 0.24, 0.06, sx, 0.82, -1.99, hazardMat);
  }
  for (const [wx, wz] of [
    [-0.78, 1.28],
    [0.78, 1.28],
    [-0.78, -1.24],
    [0.78, -1.24],
  ] as const) {
    const wheel = new THREE.Mesh(akWheelGeo, tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.28, wz);
    angkotNgetemGroup.add(wheel);
    const rim = new THREE.Mesh(akRimGeo, chromeMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(wx, 0.28, wz);
    angkotNgetemGroup.add(rim);
  }
  if (!embedded) {
    expandedSidewalkGroup.add(angkotNgetemGroup);
  }

  // 6E. Cute Relaxed Campus Cat sleeping beside Warmindo Betuah porch (x = 35.65, z = 7.65)
  const betuahCatGroup = new THREE.Group();
  betuahCatGroup.name = 'NpcKucingBetuah';
  betuahCatGroup.position.set(35.65, 0.01, 7.65);
  betuahCatGroup.rotation.y = 0.45;
  const betuahCatFurMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.88 }));
  const betuahCatWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.88 }));
  const betuahCatTorso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.15, 10, 8)), betuahCatFurMat);
  betuahCatTorso.scale.set(1.32, 0.72, 1.0);
  betuahCatTorso.position.set(0, 0.1, 0);
  const betuahCatBelly = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.1, 8, 8)), betuahCatWhiteMat);
  betuahCatBelly.position.set(0.11, 0.09, 0.03);
  const betuahCatHead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.09, 10, 8)), betuahCatFurMat);
  betuahCatHead.position.set(0.18, 0.13, 0.04);
  const catEarGeo = trackGeo(new THREE.ConeGeometry(0.03, 0.06, 4));
  for (const ez of [-0.048, 0.048]) {
    const ear = new THREE.Mesh(catEarGeo, betuahCatFurMat);
    ear.position.set(0.18, 0.21, 0.04 + ez);
    betuahCatGroup.add(ear);
  }
  const betuahCatTail = new THREE.Group();
  betuahCatTail.position.set(-0.18, 0.08, 0);
  const tailSeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.025, 0.22, 8)), betuahCatWhiteMat);
  tailSeg.rotation.z = Math.PI / 2;
  tailSeg.position.set(-0.09, 0, 0.04);
  betuahCatTail.add(tailSeg);
  betuahCatGroup.add(betuahCatTorso, betuahCatBelly, betuahCatHead, betuahCatTail);
  expandedSidewalkGroup.add(betuahCatGroup);

  root.add(expandedSidewalkGroup);

  const unikomExtension = embedded
    ? null
    : buildDipatiUkurUnikomExtension(root, interactables, carManager);
  if (!embedded && options.loadExternalModels !== false) {
    carManager.startLoading();
  }
  parent.add(root);

  const signBinder = createSignTextureBinder(trackTex);
  signBinder.bind('/textures/unikom/brands/betuah_logo_round.jpg', logoFaceMat, { alsoEmissiveMap: true });
  signBinder.bind('/textures/unikom/brands/betuah_collage_poster.jpg', yellowBannerMat);

  return {
    group: root,
    vehicleGroups: embedded
      ? [betuahCatGroup]
      : [
          vanGroup,
          suvGroup,
          angkotGroup,
          angkotNgetemGroup,
          betuahCatGroup,
          ...(unikomExtension?.vehicleGroups ?? []),
        ],
    update: (timeSec: number) => {
      // Subtle amber hazard blink on parked Angkot Ngetem + gentle cat nap breathing
      const blinkOn = Math.sin(timeSec * 5.2) > 0;
      hazardMat.emissiveIntensity = blinkOn ? 1.55 : 0.12;
      betuahCatTorso.scale.y = 0.72 * (1 + Math.sin(timeSec * 2.0) * 0.045);
      betuahCatTail.rotation.y = Math.sin(timeSec * 1.35) * 0.22;
      unikomExtension?.update(timeSec);
    },
    dispose: () => {
      signBinder.markDisposed();
      carManager.dispose();
      unikomExtension?.dispose();
      parent.remove(root);
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
    },
  };
}
