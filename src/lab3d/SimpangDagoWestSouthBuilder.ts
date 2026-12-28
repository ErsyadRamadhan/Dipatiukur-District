import { createBranchSpray, treeFoliage } from './TreeAssets';
import * as THREE from 'three';
import { fitSimpangDagoFrontage } from './simpangDagoFrontage';
import { BANDUNG_NODES } from './BandungRoadNetwork';
import type {
  NorthToBetuahBikeSlot,
  NorthToBetuahCarSlot,
  NorthToBetuahCullZone,
} from './DipatiUkurNorthToBetuahBuilder';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface SimpangDagoWestSouthOptions {
  groundY: number;
  renderer?: THREE.WebGLRenderer;
}

export interface SimpangDagoWestSouthResult {
  group: THREE.Group;
  carSlots: NorthToBetuahCarSlot[];
  bikeSlots: NorthToBetuahBikeSlot[];
  cullZones: NorthToBetuahCullZone[];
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

function makeAlphaFenceTexture(
  kind: 'wrought' | 'whiteBars',
  maxAnisotropy: number
): THREE.CanvasTexture | null {
  const res = makeCanvas(256, 256);
  if (!res) return null;
  const { canvas, ctx } = res;
  ctx.clearRect(0, 0, 256, 256);

  if (kind === 'wrought') {
    ctx.fillStyle = '#181a1f';
    ctx.strokeStyle = '#181a1f';
    // Top & bottom horizontal rails
    ctx.fillRect(0, 22, 256, 10);
    ctx.fillRect(0, 226, 256, 12);
    // Vertical wrought-iron bars with spear finials
    const bars = 8;
    const step = 256 / bars;
    for (let i = 0; i < bars; i += 1) {
      const x = Math.round(i * step + step * 0.5);
      ctx.fillRect(x - 3, 18, 6, 220);
      // Spear finial above top rail
      ctx.beginPath();
      ctx.moveTo(x, 2);
      ctx.lineTo(x + 7, 18);
      ctx.lineTo(x - 7, 18);
      ctx.closePath();
      ctx.fill();
      // Decorative scroll ring under top rail
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x + step * 0.5, 44, 11, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    // Tall white vertical steel-bar security fence (Dipati Ukur Motor)
    ctx.fillStyle = '#dcd9cf';
    // Horizontal cross-rails
    ctx.fillRect(0, 24, 256, 10);
    ctx.fillRect(0, 126, 256, 8);
    ctx.fillRect(0, 232, 256, 12);
    const bars = 12;
    const step = 256 / bars;
    for (let i = 0; i < bars; i += 1) {
      const x = Math.round(i * step + step * 0.5);
      ctx.fillStyle = i % 3 === 0 ? '#cfc9bd' : '#e4e1d8';
      ctx.fillRect(x - 3, 6, 6, 242);
      // Subtle weathered rust tip at base
      ctx.fillStyle = '#8b6f56';
      ctx.fillRect(x - 3, 226, 6, 16);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1:1 photorealistic builder for the second half of the OUTER (West/North) side
 * of `dipati-ukur-north` from `DU_CURVE_N2` -> `DU_CURVE_N1` -> `DU_KAMPUS_N`
 * (Villa Parfum, Sultan Global, Tiga Putra + MLD SPOT billboard, Vape Bandung + FOOM,
 * Heritage Yellow House + Potted Garden, Saji Rasa + Plat Nomor Kiosk + Wood-Slat Caffé,
 * Gadai Express + BTS Mast + Dipati Ukur Motor Shell HELIX, and Mizzle / Championship Parts).
 */
export function buildSimpangDagoWestSouthRow(
  options: SimpangDagoWestSouthOptions
): SimpangDagoWestSouthResult {
  const SW_Y = options.groundY;
  const maxAnisotropy = Math.max(1, options.renderer?.capabilities.getMaxAnisotropy() ?? 4);

  const group = new THREE.Group();
  group.name = 'SimpangDagoWestSouthRow';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  let disposed = false;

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

  // =========================================================================
  // SHARED ARCHITECTURAL MATERIALS (19 shared + 2 signAtlas = 21 total <= 22)
  // =========================================================================
  const matteBlackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.74, metalness: 0.14 }));
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c323a, roughness: 0.48, metalness: 0.55 }));
  const galvSilverMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xbec5cc, roughness: 0.38, metalness: 0.68 }));
  const redShutterMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb92724, roughness: 0.56, metalness: 0.22 }));
  const orangeAccentMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd95620, roughness: 0.54, metalness: 0.15 }));
  const warmCreamWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xebdcb8, roughness: 0.86, metalness: 0.02 }));
  const weatheredWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2dfd7, roughness: 0.86, metalness: 0.02 }));
  const concreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa9a79f, roughness: 0.9, metalness: 0.02 }));
  const warmWoodSlatMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb98552, roughness: 0.72, metalness: 0.04 }));
  const darkRoofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x443b35, roughness: 0.84, metalness: 0.08 }));
  const greyAwningMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x767c82, roughness: 0.72, metalness: 0.12 }));
  const blueTranslucentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2270a6,
      roughness: 0.28,
      metalness: 0.1,
      transparent: true,
      opacity: 0.74,
      side: THREE.DoubleSide,
    })
  );
  const warmInteriorGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2e2a25,
      roughness: 0.18,
      metalness: 0.28,
      emissive: 0x6a4e2a,
      emissiveIntensity: 0.38,
    })
  );
  const darkWindowGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1b242c, roughness: 0.16, metalness: 0.45 })
  );
  const wroughtFenceTex = trackTex(makeAlphaFenceTexture('wrought', maxAnisotropy));
  const wroughtFenceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: wroughtFenceTex ? 0xffffff : 0x181a1f,
      ...(wroughtFenceTex ? { map: wroughtFenceTex } : {}),
      alphaTest: 0.45,
      roughness: 0.62,
      metalness: 0.35,
      side: THREE.DoubleSide,
    })
  );
  const whiteBarFenceTex = trackTex(makeAlphaFenceTexture('whiteBars', maxAnisotropy));
  const whiteBarFenceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: whiteBarFenceTex ? 0xffffff : 0xdcd9cf,
      ...(whiteBarFenceTex ? { map: whiteBarFenceTex } : {}),
      alphaTest: 0.45,
      roughness: 0.68,
      metalness: 0.28,
      side: THREE.DoubleSide,
    })
  );
  const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x375c28, roughness: 0.86, metalness: 0.02 }));
  const trunkBarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3b2e, roughness: 0.92, metalness: 0.02 }));
  const rubberTireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x222427, roughness: 0.88, metalness: 0.04 }));

  // =========================================================================
  // SINGLE SHARED 2048x2048 SIGN ATLAS (ALL PROCEDURAL SIGNAGE)
  // =========================================================================
  const atlas = createSignAtlas(2048, 2048);

  const villaParfumUpperTile = atlas.addTile(384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#181a1e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d4d4d8';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    // Subtle top-right tagline
    ctx.fillStyle = '#e5e7eb';
    ctx.font = 'italic 600 16px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText('The Best Perfume Refill', w - 20, 34);
    // Perfume bottle emblem on left
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(30, 38, 16, 10);
    ctx.beginPath();
    ctx.arc(38, 66, 18, 0, Math.PI * 2);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Main ornate script title
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 4;
    ctx.font = 'italic 700 50px Georgia, serif';
    ctx.strokeText('Villa Parfum', w * 0.54, 96);
    ctx.fillText('Villa Parfum', w * 0.54, 96);
    // Subtext
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 17px Arial, sans-serif';
    ctx.fillText('BANDUNG PERFUMERY', w * 0.54, 122);
    // Bottom white perfume mist silhouette
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.arc(w * 0.5, 162, 22, 0, Math.PI * 2);
    ctx.arc(w * 0.44, 168, 15, 0, Math.PI * 2);
    ctx.arc(w * 0.56, 168, 15, 0, Math.PI * 2);
    ctx.fill();
  });

  const villaParfumFasciaTile = atlas.addTile(384, 96, (ctx, w, h) => {
    ctx.fillStyle = '#141518';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d1d5db';
    ctx.font = 'italic 15px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('Welcome to', 24, 34);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 3;
    ctx.font = 'italic 700 36px Georgia, serif';
    ctx.strokeText('Villa Parfum', w * 0.52, 62);
    ctx.fillText('Villa Parfum', w * 0.52, 62);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 13px Arial, sans-serif';
    ctx.fillText('The Best Perfume Refill', w * 0.52, 82);
  });

  const villaParfumShelvesTile = atlas.addTile(384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#241c16';
    ctx.fillRect(0, 0, w, h);
    // Warm LED ceiling strip
    ctx.fillStyle = '#fff3d1';
    ctx.fillRect(10, 6, w - 20, 8);
    // 4 tiers of dark illuminated perfume shelves
    for (let row = 0; row < 4; row += 1) {
      const sy = 28 + row * 38;
      ctx.fillStyle = '#3b2d22';
      ctx.fillRect(10, sy + 28, w - 20, 6);
      // Warm backlight strip per shelf
      ctx.fillStyle = 'rgba(255, 224, 155, 0.35)';
      ctx.fillRect(12, sy, w - 24, 26);
      // Rows of perfume bottles
      for (let bx = 18; bx < w - 24; bx += 16) {
        const bh = 16 + ((bx + row * 7) % 8);
        ctx.fillStyle = (bx + row) % 3 === 0 ? '#d9a441' : (bx + row) % 2 === 0 ? '#e8dcc0' : '#b86b35';
        ctx.fillRect(bx, sy + 28 - bh, 9, bh);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(bx + 2, sy + 24 - bh, 5, 4);
      }
    }
  });

  const sultanGlobalUpperTile = atlas.addTile(384, 192, (ctx, w, h) => {
    // Top white header band for SULTAN GLOBAL
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, 46);
    ctx.fillStyle = '#475569';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SULTAN GLOBAL', w * 0.5, 35);
    // Bold red main printing billboard
    ctx.fillStyle = '#c8232c';
    ctx.fillRect(0, 46, w, h - 46);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = '800 18px Arial, sans-serif';
    ctx.fillText('3D PRINTING', 16, 74);
    ctx.font = '700 14px Arial, sans-serif';
    ctx.fillText('PRINT LASER A3+', 16, 94);
    ctx.fillText('LASER CUTTING', 16, 114);
    ctx.fillText('UV FLATBED', 16, 134);
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('INDOOR', 16, 160);
    ctx.font = '800 18px Arial, sans-serif';
    ctx.fillText('OUTDOOR', 16, 180);
    // Right-side machine thumbnails grid
    const boxColors = ['#1e293b', '#334155', '#0f172a', '#475569'];
    for (let i = 0; i < 4; i += 1) {
      const gx = 196 + (i % 2) * 86;
      const gy = 58 + Math.floor(i / 2) * 60;
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(gx, gy, 76, 50);
      ctx.fillStyle = boxColors[i];
      ctx.fillRect(gx + 6, gy + 12, 64, 24);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(gx + 10, gy + 16, 16, 6);
    }
  });

  const sultanGlobalShutterTile = atlas.addTile(384, 192, (ctx, w, h) => {
    // Bright-red corrugated rolling shutter
    ctx.fillStyle = '#c42126';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 12) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(x, 0, 3, h);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x + 3, 0, 2, h);
    }
    // Vibrant green-and-white bubble graffiti ("MRB")
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 108px Impact, Arial Black, sans-serif';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 18;
    ctx.strokeText('MRB', w * 0.5, h * 0.52);
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 8;
    ctx.strokeText('MRB', w * 0.5, h * 0.52);
    ctx.fillStyle = '#22c55e';
    ctx.fillText('MRB', w * 0.5, h * 0.52);
    // White bubble highlights
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(w * 0.25, h * 0.28, 18, 8);
    ctx.fillRect(w * 0.48, h * 0.26, 20, 8);
    ctx.fillRect(w * 0.68, h * 0.28, 16, 8);
    // Bottom spray tag
    ctx.font = 'italic 700 22px Arial, sans-serif';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeText('SEAM MRB', w * 0.52, h * 0.84);
    ctx.fillStyle = '#ef4444';
    ctx.fillText('SEAM MRB', w * 0.52, h * 0.84);
    ctx.restore();
  });

  const sultanGlobalFasciaTile = atlas.addTile(384, 80, (ctx, w, h) => {
    ctx.fillStyle = '#1e1b18';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f59e0b';
    ctx.font = '800 24px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MUG · PAYUNG · PIN · STIKER', w * 0.5, 34);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(16, 46, w - 32, 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px Arial, sans-serif';
    ctx.fillText('LASER A3+ · KARTU NAMA · BANNER · X-BANNER', w * 0.5, 63);
  });

  const tigaPutraFasciaTile = atlas.addTile(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#151413';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c88a36';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    // Left TP diamond badge
    ctx.strokeStyle = '#d99b42';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 22, 34, 34);
    ctx.fillStyle = '#d99b42';
    ctx.font = '700 18px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('TP', 33, 45);
    // Main title
    ctx.fillStyle = '#e5a94c';
    ctx.font = '900 34px Georgia, serif';
    ctx.fillText('TIGA PUTRA', w * 0.5, 44);
    // Service subtitle
    ctx.fillStyle = '#d4c3a3';
    ctx.font = '600 12px Arial, sans-serif';
    ctx.fillText('PENJILIDAN · HARD COVER · LAMINATING · SCAN · PRINT WARNA', w * 0.5, 70);
    // Bottom gold bar
    ctx.fillStyle = '#c88a36';
    ctx.fillRect(10, 84, w - 20, 32);
    ctx.fillStyle = '#151413';
    ctx.font = '800 17px Arial, sans-serif';
    ctx.fillText('PHOTO COPY DIGITAL & PRINT', w * 0.48, 106);
    // 24 JAM red badge
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.arc(w - 32, 42, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 13px Arial, sans-serif';
    ctx.fillText('24', w - 32, 40);
    ctx.font = '700 10px Arial, sans-serif';
    ctx.fillText('JAM', w - 32, 52);
  });

  const tigaPutraDoorTile = atlas.addTile(192, 192, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(34, 32, 30, 0.86)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#e5a94c';
    ctx.font = '900 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('TIGA PUTRA', w * 0.5, 58);
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '700 12px Arial, sans-serif';
    ctx.fillText('PHOTO COPY DIGITAL & PRINT', w * 0.5, 80);
    ctx.fillStyle = '#d99b42';
    ctx.font = '600 11px Arial, sans-serif';
    ctx.fillText('Jilid Spiral · Soft Cover', w * 0.5, 114);
    ctx.fillText('Hard Cover · Print A3+', w * 0.5, 134);
    ctx.fillText('BUKA 24 JAM', w * 0.5, 162);
  });

  const mldSpotTile = atlas.addTile(128, 192, (ctx, w, h) => {
    // Towering vertical white MLD SPOT billboard
    ctx.fillStyle = '#f4f4f6';
    ctx.fillRect(0, 0, w, h);
    // Top MLD SPOT logo
    ctx.fillStyle = '#991b1b';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MLD', w * 0.5, 26);
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText('S P O T', w * 0.5, 42);
    // Left burgundy jazz artist strip
    ctx.fillStyle = '#6d1d26';
    ctx.fillRect(8, 52, 46, 114);
    ctx.fillStyle = '#a8323e';
    ctx.fillRect(12, 58, 38, 32);
    ctx.fillRect(12, 96, 38, 32);
    ctx.fillRect(12, 134, 38, 28);
    // Right event details & date
    ctx.fillStyle = '#475569';
    ctx.font = '700 9px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('JAZZ FEST', 60, 68);
    ctx.fillText('SOUND OF', 60, 82);
    ctx.fillText('THE SOUL', 60, 94);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '900 14px Arial, sans-serif';
    ctx.fillText('3-4 OKT', 60, 126);
    ctx.font = '900 18px Arial, sans-serif';
    ctx.fillText('2026', 60, 146);
    ctx.fillStyle = '#334155';
    ctx.font = '700 7px Arial, sans-serif';
    ctx.fillText('PAPANDAYAN', 60, 160);
    // Bottom red footer bar
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(8, 172, w - 16, 12);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 8px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('@MLDSPOT', w * 0.5, 181);
  });

  const vapeOrangeAwningTile = atlas.addTile(384, 96, (ctx, w, h) => {
    ctx.fillStyle = '#d96326';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#fff7ed';
    ctx.font = '700 18px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Konter Pulsa · Paket Data · Token PLN', w * 0.5, 38);
    ctx.font = '600 16px Arial, sans-serif';
    ctx.fillText('Pembayaran PDAM · BPJS · Top Up E-Wallet', w * 0.5, 68);
  });

  const vapeBandungTile = atlas.addTile(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#181b20';
    ctx.fillRect(0, 0, w, h);
    // Left VB bold monogram
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 72px Impact, Arial Black, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('VB', 18, 92);
    // Divider line
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(116, 22, 3, 84);
    // Right store name
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 28px Arial, sans-serif';
    ctx.fillText('VAPE BANDUNG', 252, 54);
    ctx.font = '800 24px Arial, sans-serif';
    ctx.fillText('STORE', 252, 84);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 15px Arial, sans-serif';
    ctx.fillText('DIPATIUKUR', 252, 108);
  });

  const foomLollipopTile = atlas.addTile(
    160,
    160,
    (ctx, w, h) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, w * 0.46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.font = '900 34px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FOOM', w * 0.5, h * 0.5);
    },
    { doubleSide: true }
  );

  const sajiRasaFasciaTile = atlas.addTile(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#15171b';
    ctx.fillRect(0, 0, w, h);
    // Subtle vertical metal slat lines
    for (let x = 0; x < w; x += 10) {
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      ctx.fillRect(x, 0, 2, h);
    }
    // Glowing red flame over wok logo on left
    ctx.save();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(68, 22);
    ctx.quadraticCurveTo(96, 52, 74, 86);
    ctx.quadraticCurveTo(54, 72, 60, 48);
    ctx.quadraticCurveTo(44, 66, 56, 88);
    ctx.quadraticCurveTo(36, 62, 68, 22);
    ctx.fill();
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(68, 86, 26, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.restore();
    // Script Saji Rasa
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic 700 50px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Saji Rasa', 238, 72);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText('SPESIALIS SAMBAL BAKAR', 238, 100);
  });

  const sajiRasaBladeTile = atlas.addTile(
    256,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#181a1f';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(44, 64, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'italic 700 32px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('Saji Rasa', 156, 72);
    },
    { doubleSide: true }
  );

  const platNomorTile = atlas.addTile(
    256,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#18181b';
      ctx.font = '900 22px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PLAT NOMOR', w * 0.5, 42);
      ctx.fillStyle = '#dc2626';
      ctx.font = '900 44px Arial, sans-serif';
      ctx.fillText('35.000', w * 0.5, 96);
    },
    { doubleSide: true }
  );

  const caffeFasciaTile = atlas.addTile(384, 112, (ctx, w, h) => {
    ctx.fillStyle = '#be8d5a';
    ctx.fillRect(0, 0, w, h);
    // Warm vertical wood slat texture
    for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? 'rgba(92,55,24,0.22)' : 'rgba(255,235,205,0.12)';
      ctx.fillRect(x, 0, 3, h);
    }
    ctx.fillStyle = '#3b2818';
    ctx.font = '700 36px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('C  A  F  F  É', w * 0.5, 68);
  });

  const indoFlagTile = atlas.addTile(
    160,
    112,
    (ctx, w, h) => {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 0, w, h * 0.5);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, h * 0.5, w, h * 0.5);
    },
    { doubleSide: true }
  );

  const gadaiExpressTile = atlas.addTile(
    256,
    192,
    (ctx, w, h) => {
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(8, 8, w - 16, h * 0.44);
      ctx.fillStyle = '#b91c1c';
      ctx.font = '900 46px Impact, Arial Black, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GADAI', w * 0.5, 68);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 38px Arial, sans-serif';
      ctx.fillText('EXPRESS', w * 0.5, 146);
      ctx.font = '700 13px Arial, sans-serif';
      ctx.fillText('CEPAT · MUDAH · AMAN', w * 0.5, 174);
    },
    { doubleSide: true }
  );

  const dipatiUkurMotorBannerTile = atlas.addTile(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#ece9e1';
    ctx.fillRect(0, 0, w, h);
    // Subtle weathering & rust border
    ctx.fillStyle = 'rgba(139, 90, 43, 0.22)';
    ctx.fillRect(0, 0, w, 12);
    ctx.fillRect(0, h - 14, w, 14);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '900 36px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('DIPATI UKUR MOTOR', w * 0.5, 76);
  });

  const shellHelixWallTile = atlas.addTile(384, 128, (ctx, w, h) => {
    // Iconic Shell HELIX yellow & red interior workshop wall
    ctx.fillStyle = '#e7d8a8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c81e1e';
    ctx.fillRect(0, 48, w, 14);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 62, w, 66);
    // Shell emblem + HELIX text
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(110, 30, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(110, 30, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b91c1c';
    ctx.font = 'italic 900 28px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Shell HELIX', 132, 38);
  });

  const shellHelixProjectingTile = atlas.addTile(
    384,
    160,
    (ctx, w, h) => {
      // Left gold/tan half: Shell HELIX Motor oils
      ctx.fillStyle = '#a89a68';
      ctx.fillRect(0, 0, w * 0.52, h);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(46, 56, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(46, 56, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#991b1b';
      ctx.font = 'italic 900 32px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('HELIX', 18, 114);
      ctx.fillStyle = '#1e3a5f';
      ctx.font = '700 15px Arial, sans-serif';
      ctx.fillText('Motor oils', 112, 114);

      // Right blue half: Service Station DIPATI UKUR MOTOR OIL
      ctx.fillStyle = '#4f7ea8';
      ctx.fillRect(w * 0.52, 0, w * 0.48, h);
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.font = '700 14px Arial, sans-serif';
      ctx.fillText('Service Station', w * 0.76, 36);
      ctx.font = '900 24px Arial, sans-serif';
      ctx.fillText('DIPATI UKUR', w * 0.76, 72);
      ctx.font = '800 18px Arial, sans-serif';
      ctx.fillText('MOTOR OIL', w * 0.76, 98);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 11px Arial, sans-serif';
      ctx.fillText('Jl. Dipati Ukur No. 139 Bandung', w * 0.76, 134);
    },
    { doubleSide: true }
  );

  const mizzleUpperTile = atlas.addTile(384, 128, (ctx, w, h) => {
    // Left half: Mizzle Motorcycle Tire & Tube
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(0, 0, w * 0.5, h);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MOTORCYCLE TIRE & TUBE', w * 0.25, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 38px Arial, sans-serif';
    ctx.fillText('Mizzle', w * 0.25, 76);
    ctx.fillStyle = '#bfdbfe';
    ctx.font = '700 12px Arial, sans-serif';
    ctx.fillText('THE ULTIMATE GRIP', w * 0.25, 104);

    // Right half: CHAMPIONSHIP PARTS
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(w * 0.5, 0, w * 0.5, h);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 18px Arial, sans-serif';
    ctx.fillText('CHAMPIONSHIP', w * 0.75, 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('PARTS', w * 0.75, 78);
    ctx.fillStyle = '#9ca3af';
    ctx.font = '700 11px Arial, sans-serif';
    ctx.fillText('SPARE PART & SERVIS', w * 0.75, 106);
  });

  const championshipFasciaTile = atlas.addTile(384, 96, (ctx, w, h) => {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(10, 48, 178, 30);
    ctx.fillStyle = '#18181b';
    ctx.font = '900 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CHAMPIONSHIP PARTS', 99, 68);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 16px Arial, sans-serif';
    ctx.fillText('BENGKEL MOTOR & SUKU CADANG', w * 0.5, 32);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText('PELUMAS · BAN · TUNE UP', 288, 68);
  });

  atlas.finalize();
  const signAtlasOverflow = atlas.hasOverflowed();

  // =========================================================================
  // GEOMETRY HELPERS
  // =========================================================================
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
    radialSegs: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = false
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rTop, rBot, h, radialSegs)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addSign = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    tile: SignAtlasTile,
    rotY = -Math.PI / 2
  ): THREE.Mesh => {
    const mesh = atlas.createSignMesh(w, h, tile, trackGeo);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  const addRoundSign = (
    parent: THREE.Object3D,
    radius: number,
    x: number,
    y: number,
    z: number,
    tile: SignAtlasTile,
    rotY = 0
  ): THREE.Mesh => {
    const geo = trackGeo(new THREE.CircleGeometry(radius, 20));
    const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
    if (uvAttr) {
      const du = tile.u1 - tile.u0;
      const dv = tile.v1 - tile.v0;
      for (let i = 0; i < uvAttr.count; i += 1) {
        uvAttr.setXY(i, tile.u0 + uvAttr.getX(i) * du, tile.v0 + uvAttr.getY(i) * dv);
      }
      uvAttr.needsUpdate = true;
    }
    const probe = atlas.createSignMesh(0.01, 0.01, tile);
    probe.geometry.dispose();
    const mesh = new THREE.Mesh(geo, probe.material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  const addFencePanel = (
    parent: THREE.Object3D,
    width: number,
    height: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.MeshStandardMaterial,
    repeatX: number,
    rotY = -Math.PI / 2
  ): THREE.Mesh => {
    const geo = trackGeo(new THREE.PlaneGeometry(width, height));
    const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
    if (uvAttr && repeatX !== 1) {
      for (let i = 0; i < uvAttr.count; i += 1) {
        uvAttr.setX(i, uvAttr.getX(i) * repeatX);
      }
      uvAttr.needsUpdate = true;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addShadeTree = (
    parent: THREE.Object3D,
    x: number,
    z: number,
    height: number,
    canopyRadius: number
  ): void => {
    // Organic trunk
    addCyl(parent, 0.16, 0.28, height * 0.58, 7, x, SW_Y + height * 0.29, z, trunkBarkMat, true);
    // Two diverging limbs
    const limb1 = addCyl(parent, 0.09, 0.14, height * 0.34, 6, x - 0.5, SW_Y + height * 0.62, z - 0.4, trunkBarkMat, false);
    limb1.rotation.set(-0.35, 0, 0.42);
    const limb2 = addCyl(parent, 0.09, 0.14, height * 0.32, 6, x + 0.4, SW_Y + height * 0.64, z + 0.45, trunkBarkMat, false);
    limb2.rotation.set(0.32, 0, -0.36);

    // Layered foliage puffs
    const puffs: [number, number, number, number][] = [
      [0, height * 0.82, 0, canopyRadius],
      [-canopyRadius * 0.55, height * 0.74, -canopyRadius * 0.3, canopyRadius * 0.76],
      [canopyRadius * 0.48, height * 0.76, canopyRadius * 0.42, canopyRadius * 0.72],
      [-canopyRadius * 0.25, height * 0.92, canopyRadius * 0.25, canopyRadius * 0.65],
    ];
    for (let i = 0; i < puffs.length; i += 1) {
      const [ox, oy, oz, rad] = puffs[i];
      const puff = new THREE.Mesh(trackGeo(createBranchSpray(2 * rad)), treeFoliage(foliageMat));
      puff.position.set(x + ox, SW_Y + oy, z + oz);
      puff.scale.set(1.15, 0.68, 1.1);
      puff.castShadow = i === 0;
      puff.receiveShadow = true;
      parent.add(puff);
    }
  };

  const carSlots: NorthToBetuahCarSlot[] = [];
  const bikeSlots: NorthToBetuahBikeSlot[] = [];

  const addBikeSlot = (
    cullZoneGroup: THREE.Group,
    lx: number,
    lz: number,
    rotY: number,
    variant: OpenSourceBikeVariant,
    bodyHex: number,
    leanZ: number,
    fallbackMat: THREE.Material
  ): void => {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(lx, SW_Y + 0.02, lz);
    bikeRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    addBox(fallbackGroup, 0.42, 0.52, 1.42, 0, 0.52, 0, fallbackMat, false);
    bikeRoot.add(fallbackGroup);
    // CRITICAL: bikeRoot MUST be a direct child of its cullZone.group!
    cullZoneGroup.add(bikeRoot);
    bikeSlots.push({ bikeRoot, fallbackGroup, variant, bodyHex, leanZ });
  };

  // =========================================================================
  // EXACT CURVE TRANSFORMS FROM BandungRoadNetwork.ts
  // =========================================================================
  const n2 = BANDUNG_NODES.DU_CURVE_N2; // (2, 119)
  const n1 = BANDUNG_NODES.DU_CURVE_N1; // (-25, 104)
  const kn = BANDUNG_NODES.DU_KAMPUS_N; // (-41.5, 86)

  // Segment 2 reversed: DU_CURVE_N2 -> DU_CURVE_N1
  const seg2Dx = n1.x - n2.x;
  const seg2Dz = n1.z - n2.z;
  const seg2Len = Math.hypot(seg2Dx, seg2Dz);
  const seg2Tx = seg2Dx / seg2Len;
  const seg2Tz = seg2Dz / seg2Len;
  const seg2NOuterX = seg2Tz;
  const seg2NOuterZ = -seg2Tx;

  const zone1 = new THREE.Group();
  zone1.name = 'VillaParfumToSajiRasaSeg2';
  zone1.position.set(n2.x + seg2NOuterX * 8.6, 0, n2.z + seg2NOuterZ * 8.6);
  zone1.rotation.y = Math.atan2(seg2Tx, seg2Tz);
  group.add(zone1);

  // Segment 1 reversed: DU_CURVE_N1 -> DU_KAMPUS_N
  const seg1Dx = kn.x - n1.x;
  const seg1Dz = kn.z - n1.z;
  const seg1Len = Math.hypot(seg1Dx, seg1Dz);
  const seg1Tx = seg1Dx / seg1Len;
  const seg1Tz = seg1Dz / seg1Len;
  const seg1NOuterX = seg1Tz;
  const seg1NOuterZ = -seg1Tx;

  const zone2 = new THREE.Group();
  zone2.name = 'DipatiUkurMotorToKamdagSeg1';
  zone2.position.set(n1.x + seg1NOuterX * 8.6, 0, n1.z + seg1NOuterZ * 8.6);
  zone2.rotation.y = Math.atan2(seg1Tx, seg1Tz);
  group.add(zone2);

  // =========================================================================
  // ZONE 1: VillaParfumToSajiRasaSeg2 (lz = 0.6 .. 30.2)
  // =========================================================================

  // -------------------------------------------------------------------------
  // 1. VILLA PARFUM (lz = 0.6 .. 4.8)
  // -------------------------------------------------------------------------
  {
    const zMid = 2.7;
    const width = 4.2;
    // Main shop building shell behind recessed display bay
    addBox(zone1, 3.6, 6.2, width, 4.2, SW_Y + 3.1, zMid, matteBlackMat, true);
    // Side walls framing recessed open perfume shopfront
    addBox(zone1, 2.4, 3.1, 0.24, 1.3, SW_Y + 1.55, 0.72, matteBlackMat, false);
    addBox(zone1, 2.4, 3.1, 0.24, 1.3, SW_Y + 1.55, 4.68, matteBlackMat, false);
    // Concrete floor pad
    addBox(zone1, 2.5, 0.08, width, 1.3, SW_Y + 0.04, zMid, concreteMat, false);
    // Illuminated dark-glass perfume display shelves inside back wall
    addSign(zone1, 3.6, 2.3, 2.38, SW_Y + 1.45, zMid, villaParfumShelvesTile, -Math.PI / 2);
    // Warm glass display counter inside
    addBox(zone1, 0.68, 0.96, 2.6, 1.05, SW_Y + 0.52, zMid + 0.2, warmInteriorGlassMat, false);
    addBox(zone1, 0.72, 0.06, 2.66, 1.05, SW_Y + 1.02, zMid + 0.2, darkSteelMat, false);
    // Ceiling soffit & lower shopfront fascia
    addBox(zone1, 2.8, 0.48, width, 1.1, SW_Y + 2.88, zMid, matteBlackMat, false);
    addSign(zone1, 3.9, 0.62, 0.08, SW_Y + 2.82, zMid, villaParfumFasciaTile, -Math.PI / 2);
    // Projecting dark metal eave
    const eave = addBox(zone1, 0.9, 0.08, width + 0.1, -0.22, SW_Y + 3.12, zMid, darkSteelMat, false);
    eave.rotation.z = 0.14;
    // Matte-black upper billboard parapet + Villa Parfum signage
    addBox(zone1, 2.4, 3.1, width, 1.35, SW_Y + 4.65, zMid, matteBlackMat, true);
    addSign(zone1, 4.05, 2.15, 0.13, SW_Y + 5.0, zMid, villaParfumUpperTile, -Math.PI / 2);
    // Small projecting neon/box bracket under upper billboard
    addBox(zone1, 0.55, 0.34, 0.08, -0.18, SW_Y + 3.58, 3.85, darkSteelMat, false);

    // 2 parked motorcycles directly on zone1
    addBikeSlot(zone1, -0.78, 1.65, -Math.PI / 2 + 0.34, 'MATIC', 0x8c1d24, 0.08, redShutterMat);
    addBikeSlot(zone1, -0.72, 3.95, -Math.PI / 2 - 0.26, 'SCOOPY_RETRO', 0x7c78a8, -0.07, darkSteelMat);
  }

  // -------------------------------------------------------------------------
  // 2. SULTAN GLOBAL DIGITAL PRINTING (lz = 4.8 .. 8.8)
  // -------------------------------------------------------------------------
  {
    const zMid = 6.8;
    const width = 4.0;
    // Main building body
    addBox(zone1, 5.4, 6.4, width, 2.95, SW_Y + 3.2, zMid, weatheredWhiteMat, true);
    // Bright-red corrugated shutter door with vibrant MRB bubble graffiti
    addBox(zone1, 0.18, 2.65, width - 0.16, 0.26, SW_Y + 1.33, zMid, redShutterMat, false);
    addSign(zone1, width - 0.2, 2.48, 0.15, SW_Y + 1.32, zMid, sultanGlobalShutterTile, -Math.PI / 2);
    // Lintel service fascia above shutter
    addSign(zone1, width - 0.12, 0.56, 0.14, SW_Y + 2.86, zMid, sultanGlobalFasciaTile, -Math.PI / 2);
    // Continuous dark metal eave
    const eave = addBox(zone1, 0.85, 0.08, width, -0.2, SW_Y + 3.16, zMid, darkSteelMat, false);
    eave.rotation.z = 0.14;
    // Mezzanine dark-glass window band
    addBox(zone1, 0.14, 0.62, width - 0.24, 0.24, SW_Y + 3.62, zMid, darkWindowGlassMat, false);
    // Bold red-and-white SULTAN GLOBAL upper billboard
    addBox(zone1, 0.24, 2.45, width - 0.08, 0.2, SW_Y + 5.25, zMid, redShutterMat, false);
    addSign(zone1, width - 0.1, 2.38, 0.06, SW_Y + 5.26, zMid, sultanGlobalUpperTile, -Math.PI / 2);
    // Iconic blue plastic drum on sidewalk edge
    addCyl(zone1, 0.26, 0.25, 0.86, 12, -0.32, SW_Y + 0.43, 8.48, blueTranslucentMat, false);
  }

  // -------------------------------------------------------------------------
  // 3. TIGA PUTRA PHOTO COPY DIGITAL & PRINT + TOWERING MLD SPOT BILLBOARD
  //    (lz = 8.8 .. 13.6)
  // -------------------------------------------------------------------------
  {
    const zMid = 11.2;
    const width = 4.8;
    // Main 2-story ruko shell
    addBox(zone1, 3.8, 5.2, width, 4.1, SW_Y + 2.6, zMid, weatheredWhiteMat, true);
    // Recessed open photocopy interior
    addBox(zone1, 2.2, 0.08, width, 1.2, SW_Y + 0.04, zMid, concreteMat, false);
    addBox(zone1, 2.2, 2.9, 0.22, 1.2, SW_Y + 1.45, 8.92, weatheredWhiteMat, false);
    addBox(zone1, 2.2, 2.9, 0.22, 1.2, SW_Y + 1.45, 13.48, weatheredWhiteMat, false);
    // Left glass entrance door with Tiga Putra decal
    addBox(zone1, 0.12, 2.4, 1.45, 0.55, SW_Y + 1.2, 9.85, darkWindowGlassMat, false);
    addSign(zone1, 1.32, 2.18, 0.47, SW_Y + 1.22, 9.85, tigaPutraDoorTile, -Math.PI / 2);
    // Orange folding gates folded open on left & right of main opening
    addBox(zone1, 0.34, 2.68, 0.46, 0.34, SW_Y + 1.36, 10.78, orangeAccentMat, false);
    addBox(zone1, 0.34, 2.68, 0.36, 0.34, SW_Y + 1.36, 13.18, orangeAccentMat, false);
    // Illuminated stationery glass display counter inside right bay
    addBox(zone1, 0.72, 1.04, 2.05, 1.25, SW_Y + 0.56, 11.98, warmInteriorGlassMat, false);
    addBox(zone1, 0.76, 0.06, 2.1, 1.25, SW_Y + 1.1, 11.98, galvSilverMat, false);
    // Wide black-and-gold TIGA PUTRA fascia
    addBox(zone1, 2.4, 1.1, width, 1.2, SW_Y + 3.32, zMid, matteBlackMat, false);
    addSign(zone1, width - 0.1, 1.04, -0.02, SW_Y + 3.32, zMid, tigaPutraFasciaTile, -Math.PI / 2);
    // Projecting dark corrugated awning
    const awning = addBox(zone1, 1.05, 0.08, width + 0.15, -0.35, SW_Y + 3.92, zMid, darkRoofMat, false);
    awning.rotation.z = 0.18;
    // Upper 2F dark weathered wall & sloped roof
    addBox(zone1, 2.2, 1.25, width, 1.35, SW_Y + 4.5, zMid, darkRoofMat, false);
    const roof = addBox(zone1, 5.8, 0.14, width + 0.2, 3.1, SW_Y + 5.35, zMid, darkRoofMat, true);
    roof.rotation.z = 0.12;

    // TOWERING VERTICAL WHITE MLD SPOT MONOPOLE BILLBOARD (h = 11.5m) at lz = 13.4
    const poleX = -0.25;
    const poleZ = 13.4;
    addCyl(zone1, 0.34, 0.38, 0.55, 8, poleX, SW_Y + 0.275, poleZ, concreteMat, false);
    addCyl(zone1, 0.2, 0.24, 11.5, 10, poleX, SW_Y + 5.75, poleZ, matteBlackMat, true);
    // Billboard box + vertical white MLD SPOT face (3.1m x 4.7m, y = 6.4..11.1m)
    const bbGroup = new THREE.Group();
    bbGroup.position.set(poleX - 0.18, SW_Y + 8.75, poleZ);
    bbGroup.rotation.y = -0.14;
    addBox(bbGroup, 0.26, 4.76, 3.16, 0.14, 0, 0, darkSteelMat, true);
    addSign(bbGroup, 3.08, 4.68, -0.01, 0, 0, mldSpotTile, -Math.PI / 2);
    // Twin overhead spotlight arms rising above top edge
    for (const sz of [-0.85, 0.85]) {
      const arm = addBox(bbGroup, 1.15, 0.06, 0.06, -0.45, 2.52, sz, darkSteelMat, false);
      arm.rotation.z = 0.22;
      addBox(bbGroup, 0.16, 0.22, 0.28, -0.98, 2.4, sz, matteBlackMat, false);
    }
    zone1.add(bbGroup);
  }

  // -------------------------------------------------------------------------
  // 4. VAPE BANDUNG STORE (VB + round FOOM sign) & GG. KARYA II (lz = 13.6..17.6)
  // -------------------------------------------------------------------------
  {
    // Orange-awning counter kiosk (lz = 13.7 .. 15.6)
    addBox(zone1, 3.8, 3.3, 1.9, 2.1, SW_Y + 1.65, 14.65, weatheredWhiteMat, true);
    addBox(zone1, 0.16, 2.35, 1.65, 0.22, SW_Y + 1.2, 14.65, darkWindowGlassMat, false);
    addBox(zone1, 0.72, 0.08, 1.92, -0.12, SW_Y + 2.68, 14.65, darkRoofMat, false);
    addSign(zone1, 1.88, 0.56, -0.42, SW_Y + 2.42, 14.65, vapeOrangeAwningTile, -Math.PI / 2);
    // Small red sidewalk A-frame stand + potted shrub
    addBox(zone1, 0.12, 0.88, 0.54, -0.58, SW_Y + 0.44, 15.35, redShutterMat, false);
    addCyl(zone1, 0.22, 0.16, 0.34, 8, -0.62, SW_Y + 0.17, 14.85, darkSteelMat, false);
    const bush = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.36, 0)), foliageMat);
    bush.position.set(-0.62, SW_Y + 0.55, 14.85);
    zone1.add(bush);

    // Dark-charcoal VB · VAPE BANDUNG STORE DIPATIUKUR (lz = 15.6 .. 17.2)
    addBox(zone1, 4.2, 3.6, 1.6, 2.3, SW_Y + 1.8, 16.4, matteBlackMat, true);
    addBox(zone1, 0.14, 2.45, 1.4, 0.22, SW_Y + 1.24, 16.4, warmInteriorGlassMat, false);
    addSign(zone1, 1.58, 0.68, 0.12, SW_Y + 3.02, 16.4, vapeBandungTile, -Math.PI / 2);

    // Round white FOOM projecting lollipop sign
    addBox(zone1, 0.75, 0.06, 0.06, -0.22, SW_Y + 3.65, 17.02, darkSteelMat, false);
    const rim = addCyl(zone1, 0.44, 0.44, 0.08, 20, -0.62, SW_Y + 3.65, 17.02, darkSteelMat, false);
    rim.rotation.x = Math.PI / 2;
    addRoundSign(zone1, 0.41, -0.62, SW_Y + 3.65, 17.07, foomLollipopTile, 0);
    addRoundSign(zone1, 0.41, -0.62, SW_Y + 3.65, 16.97, foomLollipopTile, Math.PI);

    // Alley mouth (Gg. Karya II, lz = 17.2 .. 17.7) — recessed concrete paving
    addBox(zone1, 6.0, 0.06, 0.8, 3.0, SW_Y + 0.03, 17.45, concreteMat, false);
  }

  // -------------------------------------------------------------------------
  // 5. HERITAGE YELLOW-CREAM HOUSE w/ COLORFUL POTTED SIDEWALK GARDEN
  //    (lz = 17.6 .. 22.8)
  // -------------------------------------------------------------------------
  {
    // Ornate black iron alley gate (lz = 17.7 .. 19.0) + white plaster side wall
    addBox(zone1, 7.2, 1.95, 0.22, 3.8, SW_Y + 0.98, 17.72, weatheredWhiteMat, false);
    addBox(zone1, 0.34, 1.9, 0.34, 0.16, SW_Y + 0.95, 17.78, weatheredWhiteMat, false);
    addBox(zone1, 0.34, 1.9, 0.34, 0.16, SW_Y + 0.95, 19.04, weatheredWhiteMat, false);
    addFencePanel(zone1, 1.15, 1.6, 0.14, SW_Y + 0.85, 18.41, wroughtFenceMat, 1.2, -Math.PI / 2);

    // White concrete boundary wall + black wrought-iron fence (lz = 19.0 .. 22.7)
    addBox(zone1, 0.24, 0.86, 3.66, 0.16, SW_Y + 0.43, 20.88, weatheredWhiteMat, false);
    addBox(zone1, 0.34, 1.92, 0.34, 0.16, SW_Y + 0.96, 20.92, weatheredWhiteMat, false);
    addBox(zone1, 0.34, 1.92, 0.34, 0.16, SW_Y + 0.96, 22.66, weatheredWhiteMat, false);
    addFencePanel(zone1, 1.65, 1.08, 0.14, SW_Y + 1.4, 19.98, wroughtFenceMat, 1.8, -Math.PI / 2);
    addFencePanel(zone1, 1.55, 1.08, 0.14, SW_Y + 1.4, 21.79, wroughtFenceMat, 1.7, -Math.PI / 2);

    // 2-tier concrete sidewalk planter filled with colorful painted bucket flower pots
    addBox(zone1, 0.58, 0.36, 3.7, -0.3, SW_Y + 0.18, 20.85, concreteMat, false);
    addBox(zone1, 0.52, 0.16, 3.7, -0.84, SW_Y + 0.08, 20.85, concreteMat, false);
    // Short red steel bollards along lower curb
    for (const bz of [19.15, 20.35, 21.55, 22.55]) {
      addCyl(zone1, 0.035, 0.035, 0.52, 6, -1.04, SW_Y + 0.34, bz, redShutterMat, false);
    }
    // 14 colorful painted bucket flower pots + foliage tufts
    const potMats = [redShutterMat, orangeAccentMat, blueTranslucentMat, warmCreamWallMat, weatheredWhiteMat];
    for (let i = 0; i < 8; i += 1) {
      const pz = 19.18 + i * 0.46;
      const pm = potMats[i % potMats.length];
      addCyl(zone1, 0.13, 0.1, 0.24, 8, -0.32, SW_Y + 0.48, pz, pm, false);
      const tuft = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.22, 0)), foliageMat);
      tuft.position.set(-0.32, SW_Y + 0.72, pz);
      tuft.scale.set(1.0, 1.25, 1.0);
      zone1.add(tuft);
    }
    for (let i = 0; i < 6; i += 1) {
      const pz = 19.4 + i * 0.56;
      const pm = potMats[(i + 2) % potMats.length];
      addCyl(zone1, 0.1, 0.08, 0.18, 8, -0.82, SW_Y + 0.25, pz, pm, false);
      const tuft = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.15, 0)), foliageMat);
      tuft.position.set(-0.82, SW_Y + 0.42, pz);
      zone1.add(tuft);
    }

    // Twin tall shade trees arching over the sidewalk garden
    addShadeTree(zone1, 0.52, 19.75, 8.6, 2.45);
    addShadeTree(zone1, 0.42, 21.85, 9.2, 2.6);

    // Classic yellow-cream gable-roofed Bandung heritage house behind courtyard
    const hx = 6.2;
    const hz = 20.5;
    addBox(zone1, 4.6, 3.2, 4.6, hx, SW_Y + 1.6, hz, warmCreamWallMat, true);
    // Front veranda recessed doorway & symmetrical dark-wood windows
    addBox(zone1, 0.14, 2.05, 1.05, hx - 2.32, SW_Y + 1.04, hz, warmWoodSlatMat, false);
    addBox(zone1, 0.12, 1.2, 0.82, hx - 2.32, SW_Y + 1.45, hz - 1.35, darkWindowGlassMat, false);
    addBox(zone1, 0.12, 1.2, 0.82, hx - 2.32, SW_Y + 1.45, hz + 1.35, darkWindowGlassMat, false);
    // White gable roof fascia & pitched genteng roof slopes
    const leftSlope = addBox(zone1, 5.2, 0.18, 2.8, hx, SW_Y + 3.82, hz - 1.22, darkRoofMat, true);
    leftSlope.rotation.x = 0.46;
    const rightSlope = addBox(zone1, 5.2, 0.18, 2.8, hx, SW_Y + 3.82, hz + 1.22, darkRoofMat, true);
    rightSlope.rotation.x = -0.46;
    // White triangular gable pediment trim on front
    addBox(zone1, 0.16, 0.22, 4.9, hx - 2.36, SW_Y + 3.22, hz, weatheredWhiteMat, false);
    const gableRidge = addBox(zone1, 0.18, 1.15, 2.1, hx - 2.32, SW_Y + 3.75, hz, warmCreamWallMat, false);
    gableRidge.scale.set(1, 1, 0.85);
  }

  // -------------------------------------------------------------------------
  // 6. SAJI RASA SPESIALIS SAMBAL BAKAR + PLAT NOMOR KIOSK + WOOD-SLAT CAFFÉ
  //    (lz = 22.8 .. 30.2)
  // -------------------------------------------------------------------------
  {
    // Sloped concrete parking apron
    const apron = addBox(zone1, 4.6, 0.14, 7.2, 2.1, SW_Y + 0.05, 26.5, concreteMat, false);
    apron.rotation.z = 0.03;

    // Dark-wood / matte-black street kiosk (Plat Nomor 35.000 booth) on left
    addBox(zone1, 1.15, 2.28, 1.32, 0.35, SW_Y + 1.14, 23.62, matteBlackMat, true);
    const kioskRoof = addBox(zone1, 1.48, 0.08, 1.56, 0.32, SW_Y + 2.34, 23.62, darkRoofMat, false);
    kioskRoof.rotation.z = 0.12;
    addBox(zone1, 0.12, 0.95, 1.02, -0.24, SW_Y + 1.38, 23.62, darkSteelMat, false);
    // Yellow/red Plat Nomor 35.000 sidewalk A-frame sign
    addBox(zone1, 0.06, 0.72, 0.98, -0.68, SW_Y + 0.42, 23.88, darkSteelMat, false);
    addSign(zone1, 0.94, 0.56, -0.72, SW_Y + 0.48, 23.88, platNomorTile, -Math.PI / 2);

    // Saji Rasa Spesialis Sambal Bakar (lz = 23.2 .. 27.4, recessed at lx = 4.2..8.6)
    const srZ = 25.3;
    const srW = 4.2;
    addBox(zone1, 4.4, 4.9, srW, 6.4, SW_Y + 2.45, srZ, matteBlackMat, true);
    // Warm recessed dining storefront below awning
    addBox(zone1, 0.16, 2.7, srW - 0.5, 4.18, SW_Y + 1.38, srZ, warmInteriorGlassMat, false);
    addBox(zone1, 0.24, 2.8, 0.32, 4.12, SW_Y + 1.4, srZ - 1.35, matteBlackMat, false);
    addBox(zone1, 0.24, 2.8, 0.32, 4.12, SW_Y + 1.4, srZ + 1.35, matteBlackMat, false);
    // Grey sloped front awning
    const srAwning = addBox(zone1, 1.15, 0.1, srW + 0.16, 3.68, SW_Y + 2.86, srZ, greyAwningMat, false);
    srAwning.rotation.z = 0.22;
    // Matte-black upper fascia with glowing red flame wok Saji Rasa logo
    addSign(zone1, srW - 0.1, 1.58, 4.16, SW_Y + 4.02, srZ, sajiRasaFasciaTile, -Math.PI / 2);

    // Low concrete divider wall + street-edge pole with projecting Saji Rasa blade sign
    addBox(zone1, 4.2, 0.65, 0.22, 2.1, SW_Y + 0.34, 27.42, weatheredWhiteMat, false);
    addCyl(zone1, 0.06, 0.07, 4.4, 8, -0.28, SW_Y + 2.2, 27.38, darkSteelMat, false);
    addSign(zone1, 0.92, 0.46, -0.3, SW_Y + 3.42, 27.38, sajiRasaBladeTile, 0);

    // Modern warm-wood-slat CAFFÉ facade (lz = 27.4 .. 30.2, recessed at lx = 4.2..8.4)
    const cfZ = 28.8;
    const cfW = 2.8;
    addBox(zone1, 4.2, 4.3, cfW, 6.3, SW_Y + 2.15, cfZ, weatheredWhiteMat, true);
    addBox(zone1, 0.16, 2.6, cfW - 0.3, 4.18, SW_Y + 1.34, cfZ, warmInteriorGlassMat, false);
    // Cantilevered warm-wood-slat fascia
    addBox(zone1, 0.52, 1.22, cfW + 0.1, 4.05, SW_Y + 3.42, cfZ, warmWoodSlatMat, false);
    addSign(zone1, cfW, 1.12, 3.77, SW_Y + 3.42, cfZ, caffeFasciaTile, -Math.PI / 2);

    // Temporary wood-slat outdoor pergola with red-white independence flags (lz = 27.6 .. 30.1)
    const pgZ = 28.85;
    addBox(zone1, 0.1, 2.65, 0.1, 0.72, SW_Y + 1.32, 27.68, darkSteelMat, false);
    addBox(zone1, 0.1, 2.65, 0.1, 0.72, SW_Y + 1.32, 30.02, darkSteelMat, false);
    addBox(zone1, 0.1, 2.85, 0.1, 3.25, SW_Y + 1.42, 27.68, darkSteelMat, false);
    addBox(zone1, 0.1, 2.85, 0.1, 3.25, SW_Y + 1.42, 30.02, darkSteelMat, false);
    // Slanted warm-wood-slat pergola roof + back privacy slats
    const pgRoof = addBox(zone1, 2.75, 0.08, 2.52, 1.98, SW_Y + 2.76, pgZ, warmWoodSlatMat, false);
    pgRoof.rotation.z = 0.08;
    addBox(zone1, 2.45, 2.35, 0.08, 1.98, SW_Y + 1.24, 30.02, warmWoodSlatMat, false);
    // Vertical string of red-white Indonesian independence flags on front post
    for (let f = 0; f < 3; f += 1) {
      addSign(zone1, 0.42, 0.28, 0.46, SW_Y + 1.45 + f * 0.46, 29.85, indoFlagTile, 0.22);
    }
  }

  // =========================================================================
  // ZONE 2: DipatiUkurMotorToKamdagSeg1 (lz = 0.6 .. 22.8, strictly <= 23.0m)
  // =========================================================================

  // -------------------------------------------------------------------------
  // 7. GADAI EXPRESS + TOWERING TELECOM BTS MAST + DIPATI UKUR MOTOR (Shell HELIX)
  //    (lz = 0.6 .. 13.6)
  // -------------------------------------------------------------------------
  {
    // Gadai Express corner building & bold red-and-white vertical signboard (lz = 0.6 .. 2.4)
    addBox(zone2, 5.2, 4.4, 1.8, 3.4, SW_Y + 2.2, 1.5, weatheredWhiteMat, true);
    addBox(zone2, 0.1, 4.6, 0.1, -0.24, SW_Y + 2.3, 1.25, darkSteelMat, false);
    addSign(zone2, 1.35, 1.85, -0.28, SW_Y + 3.45, 1.25, gadaiExpressTile, -Math.PI / 2);

    // Towering silver cellular BTS tower mast (h = 15.5m) rising behind workshop
    const btsX = 6.2;
    const btsZ = 12.2;
    addBox(zone2, 1.8, 1.9, 1.6, btsX, SW_Y + 0.95, btsZ, weatheredWhiteMat, false);
    addCyl(zone2, 0.18, 0.36, 15.5, 10, btsX, SW_Y + 7.75, btsZ, galvSilverMat, true);
    // 3-tier sector antennas + microwave drum + red beacon tip
    for (const tierY of [11.4, 13.1, 14.6]) {
      addCyl(zone2, 0.56, 0.56, 0.08, 8, btsX, SW_Y + tierY, btsZ, darkSteelMat, false);
      for (let a = 0; a < 3; a += 1) {
        const ang = (a * Math.PI * 2) / 3 + 0.4;
        const panel = addBox(
          zone2,
          0.16,
          1.12,
          0.28,
          btsX + Math.cos(ang) * 0.62,
          SW_Y + tierY,
          btsZ + Math.sin(ang) * 0.62,
          weatheredWhiteMat,
          false
        );
        panel.rotation.y = -ang;
      }
    }
    const dish = addCyl(zone2, 0.38, 0.38, 0.14, 12, btsX - 0.52, SW_Y + 12.2, btsZ - 0.15, weatheredWhiteMat, false);
    dish.rotation.z = Math.PI / 2;
    addCyl(zone2, 0.06, 0.08, 0.45, 6, btsX, SW_Y + 15.72, btsZ, redShutterMat, false);

    // Dipati Ukur Motor workshop shell (lz = 2.4 .. 13.6)
    // Open courtyard concrete floor
    addBox(zone2, 5.4, 0.1, 11.2, 2.8, SW_Y + 0.05, 8.0, concreteMat, false);
    // Interior rear workshop building with yellow-and-red Shell HELIX wall
    addBox(zone2, 3.2, 4.6, 11.2, 6.8, SW_Y + 2.3, 8.0, warmCreamWallMat, true);
    addSign(zone2, 8.4, 2.9, 5.18, SW_Y + 1.55, 6.8, shellHelixWallTile, -Math.PI / 2);

    // Weathered red-and-white vertical striped metal upper workshop parapet (lz = 2.4 .. 13.5)
    addBox(zone2, 0.24, 1.65, 11.1, 3.45, SW_Y + 3.92, 7.95, weatheredWhiteMat, true);
    const stripeCount = 15;
    for (let s = 0; s < stripeCount; s += 1) {
      const sz = 2.75 + s * 0.72;
      if (s % 2 === 0) {
        addBox(zone2, 0.06, 1.62, 0.34, 3.3, SW_Y + 3.92, sz, redShutterMat, false);
      }
    }
    // Weathered DIPATI UKUR MOTOR main banner mounted on striped parapet
    addSign(zone2, 3.6, 1.15, 3.24, SW_Y + 3.92, 5.2, dipatiUkurMotorBannerTile, -Math.PI / 2);

    // Tall white vertical steel-bar security fence (alphaTest: 0.45) along frontage (lz = 2.5 .. 11.0)
    addBox(zone2, 0.26, 0.72, 8.5, 0.18, SW_Y + 0.36, 6.75, weatheredWhiteMat, false);
    for (const pz of [2.52, 6.35, 10.95]) {
      addBox(zone2, 0.36, 2.55, 0.36, 0.18, SW_Y + 1.28, pz, weatheredWhiteMat, false);
    }
    addFencePanel(zone2, 3.65, 1.85, 0.15, SW_Y + 1.64, 4.44, whiteBarFenceMat, 3.2, -Math.PI / 2);
    addFencePanel(zone2, 4.38, 1.85, 0.15, SW_Y + 1.64, 8.65, whiteBarFenceMat, 3.8, -Math.PI / 2);

    // Projecting blue/gold Shell HELIX / Service Station DIPATI UKUR MOTOR OIL double-sided signboard
    addCyl(zone2, 0.08, 0.1, 5.2, 8, -0.38, SW_Y + 2.6, 6.42, weatheredWhiteMat, false);
    addSign(zone2, 2.55, 1.12, -0.18, SW_Y + 3.05, 7.82, shellHelixProjectingTile, -Math.PI / 2);
    addSign(zone2, 1.95, 0.96, -0.42, SW_Y + 4.35, 6.42, shellHelixProjectingTile, 0);

    // Blue translucent awning over the side bay (lz = 6.2 .. 11.1)
    const blueAwning = addBox(zone2, 3.4, 0.08, 4.9, 1.85, SW_Y + 3.32, 8.65, blueTranslucentMat, false);
    blueAwning.rotation.z = 0.1;
    // Steel support trusses under blue awning
    for (const tz of [6.4, 8.65, 10.9]) {
      addBox(zone2, 3.3, 0.08, 0.08, 1.85, SW_Y + 3.22, tz, darkSteelMat, false);
    }

    // Open driveway bay on right (lz = 11.0 .. 13.5) with corrugated overhang
    const bayRoof = addBox(zone2, 4.4, 0.1, 2.6, 2.4, SW_Y + 2.86, 12.3, darkRoofMat, false);
    bayRoof.rotation.z = 0.06;

    // Stacked old tires on the sidewalk (rubberTireMat)
    const addTire = (tx: number, ty: number, tz: number) => {
      const tire = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.28, 0.11, 8, 16)), rubberTireMat);
      tire.position.set(tx, ty, tz);
      tire.rotation.x = Math.PI / 2;
      tire.receiveShadow = true;
      zone2.add(tire);
    };
    addTire(-1.12, SW_Y + 0.11, 3.6);
    addTire(-1.12, SW_Y + 0.31, 3.64);
    addTire(-1.26, SW_Y + 0.11, 6.12);
  }

  // -------------------------------------------------------------------------
  // 8. BENGKEL MOTOR MIZZLE / CHAMPIONSHIP PARTS & STREET KIOSK
  //    (lz = 13.6 .. 22.8, strictly <= 23.0m)
  // -------------------------------------------------------------------------
  {
    const zMid = 17.2;
    const width = 6.8;
    // Weathered 2-story Bandung motorcycle parts workshop
    addBox(zone2, 4.2, 5.7, width, 4.5, SW_Y + 2.85, zMid, weatheredWhiteMat, true);
    // Ground-floor recessed open parts counter & repair bay
    addBox(zone2, 2.4, 0.08, width, 1.3, SW_Y + 0.04, zMid, concreteMat, false);
    addBox(zone2, 2.4, 3.0, 0.24, 1.3, SW_Y + 1.5, 13.92, weatheredWhiteMat, false);
    addBox(zone2, 2.4, 3.0, 0.24, 1.3, SW_Y + 1.5, 20.48, weatheredWhiteMat, false);
    // Open parts shelves & counter inside
    addBox(zone2, 0.72, 1.02, 3.8, 1.65, SW_Y + 0.55, 17.6, warmInteriorGlassMat, false);
    addBox(zone2, 0.22, 2.5, 2.4, 1.9, SW_Y + 1.3, 15.3, darkWindowGlassMat, false);
    // Projecting weathered corrugated awning + CHAMPIONSHIP PARTS fascia
    const mAwning = addBox(zone2, 1.35, 0.08, width + 0.2, -0.22, SW_Y + 2.98, zMid, darkRoofMat, false);
    mAwning.rotation.z = 0.18;
    addSign(zone2, 4.8, 0.68, -0.45, SW_Y + 2.85, 18.0, championshipFasciaTile, -Math.PI / 2);

    // 2F weathered facade: timber casement windows on left, Mizzle / Championship banner on right
    addBox(zone2, 2.2, 2.6, width, 1.4, SW_Y + 4.35, zMid, weatheredWhiteMat, true);
    addBox(zone2, 0.14, 1.35, 0.86, 0.28, SW_Y + 4.42, 14.75, darkWindowGlassMat, false);
    addBox(zone2, 0.14, 1.35, 0.78, 0.28, SW_Y + 4.42, 15.85, darkWindowGlassMat, false);
    addSign(zone2, 4.15, 1.32, 0.22, SW_Y + 4.78, 18.4, mizzleUpperTile, -Math.PI / 2);
    // Pitched corrugated roof
    const mRoof = addBox(zone2, 6.6, 0.14, width + 0.3, 3.4, SW_Y + 5.82, zMid, darkRoofMat, true);
    mRoof.rotation.z = 0.1;

    // 3 parked motorcycles directly on zone2
    addBikeSlot(zone2, -0.68, 13.15, -Math.PI / 2 + 0.32, 'MATIC', 0x1e293b, 0.08, darkSteelMat);
    addBikeSlot(zone2, -0.76, 16.45, -Math.PI / 2 + 0.24, 'STREET', 0x991b1b, -0.07, redShutterMat);
    addBikeSlot(zone2, -0.72, 18.75, -Math.PI / 2 + 0.18, 'MAXI', 0x18181b, 0.08, matteBlackMat);

    // Small blue-tarp street food cart (gerobak) at the South/Kamdag end (lz = 20.8 .. 22.6 <= 23.0m)
    const cartZ = 21.75;
    addBox(zone2, 0.92, 0.95, 1.65, 0.45, SW_Y + 0.62, cartZ, warmWoodSlatMat, false);
    addBox(zone2, 0.82, 0.68, 1.52, 0.42, SW_Y + 1.42, cartZ, warmInteriorGlassMat, false);
    // Cart wheels (standing upright)
    const wheelL = addCyl(zone2, 0.24, 0.24, 0.08, 12, 0.45, SW_Y + 0.24, cartZ - 0.76, rubberTireMat, false);
    wheelL.rotation.x = Math.PI / 2;
    const wheelR = addCyl(zone2, 0.24, 0.24, 0.08, 12, 0.45, SW_Y + 0.24, cartZ + 0.76, rubberTireMat, false);
    wheelR.rotation.x = Math.PI / 2;
    // Slender corner poles + slanted blue-tarp canopy
    for (const [px, pz] of [
      [-0.25, 20.85],
      [-0.25, 22.65],
      [1.45, 20.85],
      [1.45, 22.65],
    ]) {
      addCyl(zone2, 0.035, 0.035, 2.38, 6, px, SW_Y + 1.19, pz, darkSteelMat, false);
    }
    const tarp = addBox(zone2, 2.05, 0.06, 2.0, 0.6, SW_Y + 2.38, cartZ, blueTranslucentMat, false);
    tarp.rotation.z = 0.14;
  }

  // Recessed party walls and matching paving at the two outer bends.
  for (const [zone, start, end] of [[zone1, 0, .6], [zone1, 30.2, 31], [zone2, 0, .6]] as const) {
    const mid = (start + end) / 2;
    addBox(zone, 6, 4.2, end - start, 5.4, SW_Y + 2.1, mid, concreteMat, true);
    addBox(zone, 2.4, .12, end - start, 1.2, SW_Y - .06, mid, concreteMat, false);
  }
  fitSimpangDagoFrontage(zone1, 'DU_CURVE_N2', 'DU_CURVE_N1', carSlots, bikeSlots, geometries);
  fitSimpangDagoFrontage(zone2, 'DU_CURVE_N1', 'DU_KAMPUS_N', carSlots, bikeSlots, geometries);
  const cullZones: NorthToBetuahCullZone[] = [
    { group: zone1, minZ: 110, maxZ: 164, name: 'VillaParfumToSajiRasaSeg2' },
    { group: zone2, minZ: 80, maxZ: 130, name: 'DipatiUkurMotorToKamdagSeg1' },
  ];

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    atlas.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    geometries.length = 0;
    materials.length = 0;
    textures.length = 0;
  };

  return {
    group,
    carSlots,
    bikeSlots,
    cullZones,
    dispose,
    signAtlasOverflow,
  };
}
