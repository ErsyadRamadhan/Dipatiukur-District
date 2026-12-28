import { createBranchSpray, treeFoliage } from './TreeAssets';
import * as THREE from 'three';
import { fitSimpangDagoFrontage } from './simpangDagoFrontage';
import { BANDUNG_NODES } from './BandungRoadNetwork';
import type {
  NorthToBetuahBikeSlot,
  NorthToBetuahCarSlot,
  NorthToBetuahCullZone,
} from './DipatiUkurNorthToBetuahBuilder';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface CircleKLintasRowOptions {
  groundY: number;
  renderer?: THREE.WebGLRenderer;
}

export interface CircleKLintasRowResult {
  group: THREE.Group;
  carSlots: NorthToBetuahCarSlot[];
  bikeSlots: NorthToBetuahBikeSlot[];
  cullZones: NorthToBetuahCullZone[];
  dispose: () => void;
  signAtlasOverflow: boolean;
}

const ROAD_HALF_WIDTH = 6.4;
const SIDEWALK_WIDTH = 2.2;
const INNER_SIDEWALK_BACK_LAT = ROAD_HALF_WIDTH + SIDEWALK_WIDTH; // 8.6m
const ROAD_SURFACE_OFFSET_Y = -0.08; // Road asphalt sits 0.08m below sidewalk groundY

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
  repeatX = 1,
  repeatY = 1,
  repeat = false,
  anisotropy = 4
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

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function computeSegmentFrame(ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax;
  const dz = bz - az;
  const length = Math.hypot(dx, dz);
  const tx = dx / length;
  const tz = dz / length;
  // Inner-curve right-hand normal (+tz, -tx) points into the Simpang Dago inner lot
  const nx = tz;
  const nz = -tx;
  return {
    originX: ax + nx * INNER_SIDEWALK_BACK_LAT,
    originZ: az + nz * INNER_SIDEWALK_BACK_LAT,
    rotY: Math.atan2(tx, tz),
    length,
    tx,
    tz,
    nx,
    nz,
  };
}

/**
 * 1:1 Photorealistic Simpang Dago inner-curve East strip along `dipati-ukur-north`
 * (`DU_CURVE_N1 -> DU_CURVE_N2 -> SIMPANG_DAGO`):
 *  - Zone 1 (Segment 2): Mie Ayam Djadoel GODAGO & Oke Jus + Circle K Simpang Dago,
 *    KÖRNER hanging disc, Circle K/ATM BCA pylon & tangled 4-pole Bandung cable cluster
 *  - Zone 2 (Segment 3): Transition Annex + Lintas Shuttle Simpang Dago Office +
 *    4 custom white-and-green Toyota HiAce shuttle vans + Simpang Dago corner shade tree,
 *    green traffic-light cantilever mast arm & low black/white concrete approach median
 */
export function buildCircleKLintasSimpangDagoRow(
  options: CircleKLintasRowOptions
): CircleKLintasRowResult {
  const SW_Y = options.groundY;
  const maxAniso = options.renderer ? Math.min(8, options.renderer.capabilities.getMaxAnisotropy()) : 4;

  const group = new THREE.Group();
  group.name = 'CircleKLintasSimpangDagoRow';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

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

  const addBeam = (
    parent: THREE.Object3D,
    a: THREE.Vector3,
    b: THREE.Vector3,
    thick: number,
    mat: THREE.Material
  ): THREE.Mesh => {
    const len = a.distanceTo(b);
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(thick, thick, len)), mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.lookAt(b);
    parent.add(mesh);
    return mesh;
  };

  const makePatternMat = (
    w: number,
    h: number,
    drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    opts?: { repeatX?: number; repeatY?: number; roughness?: number; metalness?: number }
  ): THREE.MeshStandardMaterial => {
    const res = makeCanvas(w, h);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      drawFn(res.ctx, w, h);
      const rep = (opts?.repeatX ?? 1) !== 1 || (opts?.repeatY ?? 1) !== 1;
      tex = trackTex(makeTex(res.canvas, opts?.repeatX ?? 1, opts?.repeatY ?? 1, rep, maxAniso));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: opts?.roughness ?? 0.84,
        metalness: opts?.metalness ?? 0.04,
      })
    );
  };

  // =========================================================================
  // SHARED ARCHITECTURAL & PROP MATERIALS (20 base + 1 signAtlas = 21 total <= 22)
  // =========================================================================
  const volcanicStoneMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#383430';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 64; i += 1) {
        const cx = hash2(i, 1.3) * w;
        const cy = hash2(i, 4.7) * h;
        const rw = 24 + hash2(i, 8.1) * 28;
        const rh = 18 + hash2(i, 9.4) * 22;
        const shade = 52 + Math.floor(hash2(i, 2.9) * 44);
        ctx.fillStyle = `rgb(${shade}, ${shade - 3}, ${shade - 6})`;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rw * 0.5, rh * 0.5, hash2(i, 6.2) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,18,16,0.65)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      // Subtle moss & weathering along top/bottom
      ctx.fillStyle = 'rgba(65,82,48,0.16)';
      ctx.fillRect(0, 0, w, 34);
    },
    { repeatX: 3, repeatY: 2, roughness: 0.95 }
  );

  const apronConcreteMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#6b6c6a';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 240; i += 1) {
        const x = hash2(i, 11.2) * w;
        const y = hash2(i, 17.5) * h;
        const s = 92 + Math.floor(hash2(i, 23.1) * 32);
        ctx.fillStyle = `rgba(${s},${s},${s - 2},0.22)`;
        ctx.fillRect(x, y, 10, 10);
      }
      ctx.strokeStyle = 'rgba(42,42,40,0.16)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
    },
    { repeatX: 5, repeatY: 8, roughness: 0.92 }
  );

  const weatheredWhiteMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#e7eaed';
      ctx.fillRect(0, 0, w, h);
      // Rain weathering streaks near top parapet
      const g = ctx.createLinearGradient(0, 0, 0, h * 0.35);
      g.addColorStop(0, 'rgba(90,94,88,0.32)');
      g.addColorStop(1, 'rgba(90,94,88,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h * 0.35);
      // Subtle architectural panel grid
      ctx.strokeStyle = 'rgba(130,138,146,0.22)';
      ctx.lineWidth = 2;
      for (let x = 64; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 85; y < h; y += 85) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    },
    { repeatX: 2, repeatY: 1, roughness: 0.82 }
  );

  const weatheredGreyMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#7c8287';
      ctx.fillRect(0, 0, w, h);
      // Bandung tropical dampness / moss stains from upper parapet (Photos 10 & 11)
      for (let i = 0; i < 24; i += 1) {
        const x = hash2(i, 3.3) * w;
        const len = 45 + hash2(i, 7.9) * 145;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(98,104,70,0.26)' : 'rgba(48,52,55,0.24)';
        ctx.fillRect(x, 0, 12 + hash2(i, 5.1) * 16, len);
      }
    },
    { repeatX: 2, repeatY: 1, roughness: 0.9 }
  );

  const lightBlueTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x73a8d9, roughness: 0.56 }));
  const circleKRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc8232c, roughness: 0.48 }));
  const circleKOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xec7c1a, roughness: 0.46 }));
  const godagoLimeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5cc534, roughness: 0.55 }));
  const lintasEmeraldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e8a4c, roughness: 0.44 }));
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e2227, roughness: 0.54, metalness: 0.36 }));
  const rustSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.84, metalness: 0.25 }));
  const galvSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb8c0c9, roughness: 0.38, metalness: 0.52 }));
  const hiaceWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.3, metalness: 0.14 }));
  const blueDrumMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e5dc0, roughness: 0.42 }));
  const darkGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x14202b,
      roughness: 0.14,
      metalness: 0.36,
      transparent: true,
      opacity: 0.78,
    })
  );
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4c3a2d, roughness: 0.94 }));
  const leafDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x244f21, roughness: 0.82 }));
  const leafMidMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3e7b30, roughness: 0.76 }));
  const signalGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x14f288,
      emissive: 0x00ff7f,
      emissiveIntensity: 2.2,
      roughness: 0.18,
    })
  );
  const warmGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff5da,
      emissive: 0xfbd36d,
      emissiveIntensity: 0.95,
      roughness: 0.32,
    })
  );

  // =========================================================================
  // SINGLE SHARED 2048x2048 SIGN ATLAS (ALL 15 PROCEDURAL SIGNS -> 1 MATERIAL)
  // =========================================================================
  const signAtlas = createSignAtlas(2048, 2048);

  const addSignPlane = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    tile: SignAtlasTile,
    rotY = -Math.PI / 2
  ): THREE.Mesh => {
    const mesh = signAtlas.createSignMesh(w, h, tile, trackGeo);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  // 1. Mie Ayam Djadoel GODAGO green banner (Photos 8 & 9)
  const godagoBannerTile = signAtlas.addTile(300, 192, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#1fa34a');
    g.addColorStop(0.5, '#198b3e');
    g.addColorStop(1, '#127232');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d9f99d';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Stylized steaming noodle bowl emblem at center
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(w * 0.5, 68, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(w * 0.5, 62, 28, 0, Math.PI * 2);
    ctx.fill();
    // Pangsit & toppings
    ctx.fillStyle = '#b45309';
    ctx.fillRect(w * 0.5 - 22, 44, 18, 14);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(w * 0.5 + 8, 48, 12, 10);
    // Chopsticks
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + 10, 52);
    ctx.lineTo(w * 0.5 + 48, 14);
    ctx.moveTo(w * 0.5 + 18, 56);
    ctx.lineTo(w * 0.5 + 56, 22);
    ctx.stroke();

    // Ribbon badge text
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(w * 0.5 - 76, 86, 152, 50);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.strokeRect(w * 0.5 - 76, 86, 152, 50);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.font = '800 13px Arial, sans-serif';
    ctx.fillText('MIE AYAM djadoel', w * 0.5, 102);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px Georgia, serif';
    ctx.fillText('GODAGO', w * 0.5, 129);

    // Side menu bullet lists
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fef08a';
    ctx.font = '800 12px Arial, sans-serif';
    ctx.fillText('• Pangsit', 12, 114);
    ctx.fillText('• Ceker', 12, 134);
    ctx.fillText('• Kerupuk', 12, 154);

    ctx.textAlign = 'right';
    ctx.fillText('Aneka Minuman', w - 12, 124);
    ctx.fillText('Panas / Dingin', w - 12, 146);

    // Bottom street address strip
    ctx.fillStyle = '#0e5826';
    ctx.fillRect(8, h - 28, w - 16, 22);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.font = '800 10px Arial, sans-serif';
    ctx.fillText('JALAN DIPATIUKUR NO.109 SIMPANG DAGO BANDUNG', w * 0.5, h - 13);
  });

  // 2. GoDago A-frame sidewalk stand (Photo 9)
  const godagoAFrameTile = signAtlas.addTile(160, 224, (ctx, w, h) => {
    ctx.fillStyle = '#53c637';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    // Cute red/white mascot emblem
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(w * 0.5, 76, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(w * 0.5, 68, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(w * 0.5, 76, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#14532d';
    ctx.font = 'italic 900 32px Georgia, serif';
    ctx.fillText('GoDago', w * 0.5, 148);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px Arial, sans-serif';
    ctx.fillText('MIE AYAM DJADOEL', w * 0.5, 178);
    ctx.fillStyle = '#fef08a';
    ctx.font = '700 12px Arial, sans-serif';
    ctx.fillText('PANGSIT • CEKER', w * 0.5, 200);
  });

  // 3. OKE JUS overhanging cream/brown signboard (Photo 9)
  const okeJusSignTile = signAtlas.addTile(320, 96, (ctx, w, h) => {
    ctx.fillStyle = '#ddd7c5';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6b4c35';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5c281b';
    ctx.font = 'italic 900 44px Georgia, serif';
    ctx.fillText('OKE JUS', w * 0.45, 56);
    ctx.fillStyle = '#475569';
    ctx.font = 'italic 700 14px Arial, sans-serif';
    ctx.fillText('Simpang Dago • Fresh Juice', w * 0.45, 78);
    // Colorful fruit cluster on right
    const fruits: Array<[number, number, string]> = [
      [268, 42, '#f97316'],
      [290, 52, '#ef4444'],
      [276, 66, '#84cc16'],
      [296, 36, '#eab308'],
    ];
    for (const [fx, fy, col] of fruits) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(fx, fy, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // 4. White GODAGO hanging signboard inside stall (Photo 9)
  const godagoStallSignTile = signAtlas.addTile(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#166534';
    ctx.font = 'italic 700 16px Georgia, serif';
    ctx.fillText('Kedai Mie Ayam', w * 0.5, 34);
    ctx.font = '900 42px Georgia, serif';
    ctx.fillText('GODAGO', w * 0.5, 80);
    ctx.fillStyle = '#475569';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText('Makanan & Minuman', w * 0.5, 108);
  });

  // 5. Dark-green GODAGO wall menu board (Photo 9)
  const godagoMenuBoardTile = signAtlas.addTile(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#164e2b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.font = '900 20px Arial, sans-serif';
    ctx.fillText('DAFTAR MENU GODAGO', w * 0.5, 30);
    ctx.textAlign = 'left';
    ctx.font = '700 13px Arial, sans-serif';
    const items = [
      ['Mie Ayam Original', '15K'],
      ['Mie Ayam Bakso', '19K'],
      ['Mie Ayam Pangsit', '18K'],
      ['Mie Ayam Ceker', '19K'],
      ['Mie Yamin Manis', '17K'],
      ['Oke Jus Alpukat', '12K'],
      ['Es Teh Manis', '5K'],
    ];
    items.forEach(([name, price], idx) => {
      const y = 56 + idx * 19;
      ctx.fillStyle = '#ecfdf5';
      ctx.fillText(name, 16, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fde047';
      ctx.fillText(price, w - 16, y);
      ctx.textAlign = 'left';
    });
  });

  // 6. Iconic Circle K square red-and-white K pylon sign (Photos 8 & 9)
  const circleKPylonTile = signAtlas.addTile(192, 192, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    // Main red square field
    ctx.fillStyle = '#cc2229';
    ctx.fillRect(10, 10, w - 20, h - 46);
    // White circle + bold red K
    const cx = w * 0.5;
    const cy = 10 + (h - 46) * 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cc2229';
    ctx.font = '900 84px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('K', cx + 2, cy + 4);
    // Bottom orange-gold bar
    ctx.fillStyle = '#f28518';
    ctx.fillRect(10, h - 30, w - 20, 20);
  });

  // 7. Blue ATM BCA mini pylon sign (Photo 8)
  const atmBcaTile = signAtlas.addTile(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#0056a4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, 10);
    ctx.fillRect(0, h - 10, w, 10);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde047';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('ATM', 54, h * 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 44px Arial, sans-serif';
    ctx.fillText('BCA', 164, h * 0.52);
  });

  // 8. Circle K horizontal red-orange-yellow fascia (Photos 8 & 10)
  const circleKFasciaTile = signAtlas.addTile(384, 96, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    // Red main band
    ctx.fillStyle = '#cc2229';
    ctx.fillRect(4, 6, w - 8, 60);
    // Subtle vertical white divider bands near center logo (Photo 8 & 10)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(w * 0.27, 6, 8, 60);
    ctx.fillRect(w * 0.72, 6, 8, 60);
    // CIRCLE + White Circle K
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px Arial, sans-serif';
    ctx.fillText('CIRCLE', w * 0.54, 38);
    ctx.beginPath();
    ctx.arc(w * 0.61, 36, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cc2229';
    ctx.font = '900 26px Arial, sans-serif';
    ctx.fillText('K', w * 0.61 + 1, 38);
    // Bottom orange-yellow stripe
    ctx.fillStyle = '#f28b1a';
    ctx.fillRect(4, 72, w - 8, 18);
  });

  // 9. Circle K dark-red promo header "BERANI JADI IKON PROGRESIF" (Photos 8 & 10)
  const circleKPromoTile = signAtlas.addTile(384, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#18090b');
    g.addColorStop(0.5, '#6a1219');
    g.addColorStop(1, '#b91c1c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.fillText('BERANI JADI', w * 0.48, 52);
    ctx.fillStyle = '#f3f4f6';
    ctx.font = '900 30px Arial, sans-serif';
    ctx.fillText('IKON PROGRESIF', w * 0.48, 92);
    // White stylized right accent swirl
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(w - 36, h * 0.5, 22, 0, Math.PI * 1.6);
    ctx.stroke();
  });

  // 10. Protruding round forest-green KÖRNER hanging disc lightbox (Photos 8 & 10)
  const kornerDiscTile = signAtlas.addTile(192, 192, (ctx, w, h) => {
    ctx.fillStyle = '#154731';
    ctx.fillRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.strokeStyle = '#d1fae5';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px Arial, sans-serif';
    ctx.fillText('KÖRNER', cx, cy + 4);
    ctx.fillStyle = '#86efac';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText('COFFEE • SNACKS', cx, cy + 36);
  });

  // 11. Small red CIRCLE K right corner sign (Photos 8, 10, 11)
  const circleKSmallTile = signAtlas.addTile(192, 96, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#cc2229';
    ctx.fillRect(6, 6, w - 12, h - 22);
    ctx.fillStyle = '#f28b1a';
    ctx.fillRect(6, h - 14, w - 12, 8);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('CIRCLE', w * 0.64, h * 0.44);
    ctx.beginPath();
    ctx.arc(w * 0.79, h * 0.44, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cc2229';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('K', w * 0.79, h * 0.45);
  });

  // 12. Vuse blue-purple promo standee beside Circle K right pillar (Photos 8 & 11)
  const vuseStandeeTile = signAtlas.addTile(128, 192, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#312e81');
    g.addColorStop(0.6, '#4338ca');
    g.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px Arial, sans-serif';
    ctx.fillText('vuse', w * 0.5, 42);
    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(w * 0.5 - 12, 68, 24, 88);
    ctx.fillStyle = '#e0e7ff';
    ctx.font = '700 11px Arial, sans-serif';
    ctx.fillText('SIMPANG DAGO', w * 0.5, 178);
  });

  // 13. Prominent emerald-green Lintas Shuttle "SHUTTLE · PAKET · RENTAL" banner (Photos 11 & 12)
  const lintasBannerTile = signAtlas.addTile(384, 144, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#2a854c');
    g.addColorStop(0.5, '#2f9456');
    g.addColorStop(1, '#1d6f40');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Darker lower half band
    ctx.fillStyle = 'rgba(12, 68, 36, 0.28)';
    ctx.fillRect(0, h * 0.52, w, h * 0.48);

    // Top-right white Lintas pill
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(w - 50, 5, 44, 15);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#15803d';
    ctx.font = '900 9px Arial, sans-serif';
    ctx.fillText('LINTAS', w - 28, 16);

    // Column headings
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 24px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SHUTTLE', 12, 34);
    ctx.textAlign = 'center';
    ctx.fillText('PAKET', w * 0.46, 34);
    ctx.fillText('RENTAL', w * 0.78, 34);

    // Subheaders
    ctx.fillStyle = '#dcfce7';
    ctx.font = '700 9px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Jurusan Ke:', 22, 48);
    ctx.textAlign = 'center';
    ctx.fillText('Ke Banyak Kota!', w * 0.46, 48);
    ctx.fillText('Mulai dari', w * 0.78, 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 13px Arial, sans-serif';
    ctx.fillText('Rp 1.300.000*', w * 0.78, 60);

    // Shuttle routes with yellow bullet dots
    const leftRoutes = ['JABODETABEK', 'BANDARA SOETTA', 'KARAWANG'];
    const rightRoutes = ['LAMPUNG', 'SUKABUMI'];
    ctx.font = '800 8.5px Arial, sans-serif';
    ctx.textAlign = 'left';
    leftRoutes.forEach((route, i) => {
      const y = 76 + i * 16;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(12, y - 3, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(route, 19, y);
    });
    rightRoutes.forEach((route, i) => {
      const y = 76 + i * 16;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(92, y - 3, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(route, 99, y);
    });

    // PAKET price + yellow-jacket courier holding parcel (Photo 12)
    ctx.fillStyle = '#e2fbe8';
    ctx.font = '700 10px Arial, sans-serif';
    ctx.fillText('Mulai dari', 148, 80);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px Arial, sans-serif';
    ctx.fillText('Rp 25.000*', 146, 98);

    // Stylized yellow-jacket courier + helmet + brown parcel
    ctx.fillStyle = '#eab308'; // yellow helmet
    ctx.beginPath();
    ctx.arc(224, 58, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde68a'; // face
    ctx.beginPath();
    ctx.arc(224, 61, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15'; // yellow jacket torso
    ctx.fillRect(208, 72, 32, 48);
    ctx.fillStyle = '#1f2937'; // jacket straps
    ctx.fillRect(214, 72, 5, 44);
    ctx.fillRect(229, 72, 5, 44);
    ctx.fillStyle = '#d4a373'; // cardboard box parcel
    ctx.fillRect(200, 96, 30, 24);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(200, 96, 30, 24);

    // 3 White Toyota HiAce shuttle graphics under RENTAL (Photo 12)
    const vanPositions = [260, 294, 330];
    vanPositions.forEach((vx, idx) => {
      const vw = 34 + idx * 4;
      const vh = 28 + idx * 4;
      const vy = 98 - idx * 2;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(vx, vy - vh * 0.5, vw, vh);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(vx + 3, vy - vh * 0.35, vw - 6, vh * 0.34);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(vx + 6, vy + 2, vw - 12, 6);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(vx + 3, vy + vh * 0.42, 7, 5);
      ctx.fillRect(vx + vw - 10, vy + vh * 0.42, 7, 5);
    });

    // Bottom dark-green contact strip
    ctx.fillStyle = '#0d4a26';
    ctx.fillRect(w * 0.52, h - 20, w * 0.48 - 4, 16);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 10px Arial, sans-serif';
    ctx.fillText('0821 2929 4925  ·  mylintas.co.id', w * 0.76, h - 9);
  });

  // 14. Lintas Shuttle green side logo decal for the HiAce vans (Photos 11 & 13)
  const lintasSideLogoTile = signAtlas.addTile(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#f4f6f8';
    ctx.fillRect(0, 0, w, h);
    // Iconic green L-swoosh mark
    ctx.fillStyle = '#1e8a4c';
    ctx.beginPath();
    ctx.moveTo(22, 18);
    ctx.lineTo(44, 18);
    ctx.lineTo(54, 62);
    ctx.lineTo(74, 52);
    ctx.lineTo(70, 74);
    ctx.lineTo(36, 74);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#84cc16';
    ctx.fillRect(22, 70, 18, 8);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#166534';
    ctx.font = 'italic 900 40px Arial, sans-serif';
    ctx.fillText('LINTAS', 84, 54);
    ctx.fillStyle = '#15803d';
    ctx.font = '700 15px Arial, sans-serif';
    ctx.fillText('SHUTTLE • BANDUNG', 86, 76);
  });

  // 15. Lintas Office green portico fascia sign (Photo 11)
  const lintasOfficeFasciaTile = signAtlas.addTile(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#1e8a4c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, h - 16, w, 16);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 32px Arial, sans-serif';
    ctx.fillText('LINTAS', w * 0.5, 42);
    ctx.fillStyle = '#bbf7d0';
    ctx.font = '800 16px Arial, sans-serif';
    ctx.fillText('SIMPANG DAGO', w * 0.5, 68);
  });

  // =========================================================================
  // VEHICLE SLOT HELPERS (DIRECTLY PARENTED TO THEIR CULL ZONE GROUP!)
  // =========================================================================
  const shuttles: THREE.Group[] = [];
  const carSlots: NorthToBetuahCarSlot[] = [];
  const bikeSlots: NorthToBetuahBikeSlot[] = [];

  const addCarSlot = (
    zoneGroup: THREE.Group,
    x: number,
    z: number,
    rotY: number,
    variant: OpenSourceCarVariant,
    bodyHex: number,
    targetLength: number
  ) => {
    const carRoot = new THREE.Group();
    carRoot.position.set(x, 0.02, z);
    carRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    addBox(fallbackGroup, 1.72, 1.32, targetLength * 0.9, 0, 0.72, 0, darkSteelMat);
    carRoot.add(fallbackGroup);
    zoneGroup.add(carRoot);
    carSlots.push({ carRoot, fallbackGroup, variant, bodyHex, targetLength });
  };

  const addBikeSlot = (
    zoneGroup: THREE.Group,
    x: number,
    z: number,
    rotY: number,
    variant: OpenSourceBikeVariant,
    bodyHex: number,
    leanZ: number
  ) => {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(x, 0.02, z);
    bikeRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    addBox(fallbackGroup, 0.42, 0.52, 1.45, 0, 0.54, 0, darkSteelMat);
    bikeRoot.add(fallbackGroup);
    zoneGroup.add(bikeRoot);
    bikeSlots.push({ bikeRoot, fallbackGroup, variant, bodyHex, leanZ });
  };

  // Helper: Lush tropical Bandung shade tree
  const addTropicalTree = (
    parent: THREE.Object3D,
    x: number,
    z: number,
    height: number,
    canopyRadius: number,
    leanX = 0,
    castShadow = true
  ) => {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    const trunkH = height * 0.58;
    const trunk = addCyl(tree, 0.16, 0.28, trunkH, 8, leanX * 0.4, trunkH * 0.5, 0, trunkMat, castShadow);
    trunk.rotation.z = -leanX * 0.14;
    const c1 = new THREE.Mesh(trackGeo(createBranchSpray(2 * canopyRadius)), treeFoliage(leafDarkMat));
    c1.position.set(leanX, trunkH + canopyRadius * 0.55, 0);
    c1.scale.set(1.22, 0.82, 1.18);
    c1.castShadow = castShadow;
    c1.receiveShadow = true;
    const c2 = new THREE.Mesh(trackGeo(createBranchSpray(2 * canopyRadius * 0.76)), treeFoliage(leafMidMat));
    c2.position.set(leanX + canopyRadius * 0.45, trunkH + canopyRadius * 0.85, canopyRadius * 0.35);
    c2.scale.set(1.15, 0.85, 1.1);
    const c3 = new THREE.Mesh(trackGeo(createBranchSpray(2 * canopyRadius * 0.7)), treeFoliage(leafDarkMat));
    c3.position.set(leanX - canopyRadius * 0.42, trunkH + canopyRadius * 0.42, -canopyRadius * 0.35);
    tree.add(c1, c2, c3);
    parent.add(tree);
  };

  // Helper: Custom-detailed White-and-Green Lintas Shuttle Toyota HiAce Van (Photos 10, 11, 13)
  const addLintasHiAceVan = (parent: THREE.Object3D, x: number, z: number, rotY: number) => {
    const van = new THREE.Group();
    van.position.set(x, 0, z);
    van.rotation.y = rotY;
    // Local +Z = front nose, -Z = rear tailgate (length 5.2m, width 1.88m, height 2.26m)

    // Lower white body shell + front nose step
    addBox(van, 1.86, 0.92, 4.78, 0, 0.78, -0.06, hiaceWhiteMat, true);
    addBox(van, 1.84, 0.68, 0.56, 0, 0.68, 2.46, hiaceWhiteMat, true);
    // Front and rear sculpted bumpers
    addBox(van, 1.9, 0.24, 0.16, 0, 0.42, 2.74, hiaceWhiteMat);
    addBox(van, 1.9, 0.24, 0.14, 0, 0.42, -2.48, hiaceWhiteMat);

    // Upper cabin glazing core + emerald-green roof cap & upper-window Lintas wrap
    addBox(van, 1.8, 0.74, 4.54, 0, 1.56, -0.14, darkGlassMat);
    // White side structural pillars around tinted cabin windows
    for (const pz of [-2.36, -1.15, 0.1, 1.38, 2.12]) {
      addBox(van, 1.84, 0.76, 0.1, 0, 1.56, pz, hiaceWhiteMat);
    }
    // Signature Lintas emerald-green roof wrap + upper stripe + rear hatch green crown
    addBox(van, 1.84, 0.3, 4.66, 0, 2.08, -0.1, lintasEmeraldMat, true);
    addBox(van, 1.72, 0.12, 4.18, 0, 2.24, -0.14, lintasEmeraldMat);
    addBox(van, 1.88, 0.14, 4.72, 0, 1.24, -0.1, lintasEmeraldMat);
    // Rear upper hatch green frame & spoiler lip
    addBox(van, 1.86, 0.22, 0.14, 0, 2.02, -2.44, lintasEmeraldMat);
    // Sloped front windshield
    const windshield = addBox(van, 1.74, 0.78, 0.08, 0, 1.52, 2.24, darkGlassMat);
    windshield.rotation.x = -0.34;
    // Front silver Toyota HiAce grille + headlights + yellow commercial plate
    addBox(van, 1.06, 0.26, 0.06, 0, 0.74, 2.75, galvSteelMat);
    addBox(van, 0.34, 0.2, 0.06, -0.7, 0.76, 2.74, warmGlowMat);
    addBox(van, 0.34, 0.2, 0.06, 0.7, 0.76, 2.74, warmGlowMat);
    addBox(van, 0.42, 0.14, 0.04, 0, 0.44, 2.82, circleKOrangeMat);
    // Vertical rear HiAce red taillights + rear license plate
    addBox(van, 0.16, 0.56, 0.06, -0.82, 0.88, -2.47, circleKRedMat);
    addBox(van, 0.16, 0.56, 0.06, 0.82, 0.88, -2.47, circleKRedMat);
    addBox(van, 0.44, 0.15, 0.04, 0, 0.76, -2.48, circleKOrangeMat);
    // Side wing mirrors
    addBox(van, 0.18, 0.22, 0.1, -1.0, 1.32, 2.04, darkSteelMat);
    addBox(van, 0.18, 0.22, 0.1, 1.0, 1.32, 2.04, darkSteelMat);

    // 4 black rubber tires with silver rims
    for (const [wx, wz] of [
      [-0.9, 1.62],
      [0.9, 1.62],
      [-0.9, -1.48],
      [0.9, -1.48],
    ]) {
      const tire = addCyl(van, 0.36, 0.36, 0.24, 12, wx, 0.36, wz, darkSteelMat);
      tire.rotation.z = Math.PI / 2;
      const rim = addCyl(van, 0.21, 0.21, 0.26, 10, wx, 0.36, wz, galvSteelMat);
      rim.rotation.z = Math.PI / 2;
    }

    // Crisp LINTAS green side logos on both sides of the white lower body
    addSignPlane(van, 1.45, 0.52, -0.945, 0.78, 0.25, lintasSideLogoTile, -Math.PI / 2);
    addSignPlane(van, 1.45, 0.52, 0.945, 0.78, 0.25, lintasSideLogoTile, Math.PI / 2);

    shuttles.push(van);
    parent.add(van);
  };

  // =========================================================================
  // ZONE 1: SEGMENT 2 (DU_CURVE_N1 -> DU_CURVE_N2)
  //   Lot 1: Mie Ayam Djadoel GODAGO & Oke Jus (lz = 17.6 .. 22.8)
  //   Lot 2: Circle K Simpang Dago, KÖRNER, Pylon & Tangled Cable Poles (lz = 22.8 .. 30.2)
  // =========================================================================
  const n1 = BANDUNG_NODES.DU_CURVE_N1;
  const n2 = BANDUNG_NODES.DU_CURVE_N2;
  const simpang = BANDUNG_NODES.SIMPANG_DAGO;
  const seg2 = computeSegmentFrame(n1.x, n1.z, n2.x, n2.z);
  const seg3 = computeSegmentFrame(n2.x, n2.z, simpang.x, simpang.z);

  const zone1 = new THREE.Group();
  zone1.name = 'GodagoCircleKSegment2';
  zone1.position.set(seg2.originX, SW_Y, seg2.originZ);
  zone1.rotation.y = seg2.rotY;
  group.add(zone1);

  // Continuous weathered forecourt concrete/asphalt apron flush with sidewalk (y = 0)
  addBox(zone1, 13.8, 0.24, 12.6, 6.9, -0.12, 23.9, apronConcreteMat);

  // -------------------------------------------------------------------------
  // LOT 1: MIE AYAM DJADOEL GODAGO & OKE JUS (lz = 17.6 .. 22.8, Photos 8 & 9)
  // -------------------------------------------------------------------------
  const godagoGroup = new THREE.Group();
  godagoGroup.name = 'MieAyamDjadoelGodagoAndOkeJus';

  // Left volcanic dark stone retaining wall (lx = 0.0 .. 6.2, lz = 17.75)
  addBox(godagoGroup, 6.2, 2.35, 0.38, 3.1, 1.175, 17.75, volcanicStoneMat, true);
  // White plastered lower buttress corner on left near sidewalk (Photo 9)
  addBox(godagoGroup, 1.05, 0.88, 0.44, 0.55, 0.44, 17.78, weatheredWhiteMat);
  // White diagonal-slatted fence atop the stone retaining wall (Photo 9)
  addBox(godagoGroup, 5.4, 0.05, 0.05, 3.1, 2.42, 17.75, darkSteelMat);
  addBox(godagoGroup, 5.4, 0.05, 0.05, 3.1, 2.94, 17.75, darkSteelMat);
  for (let i = 0; i < 18; i += 1) {
    const slat = addBox(godagoGroup, 0.06, 0.62, 0.04, 0.55 + i * 0.295, 2.68, 17.75, hiaceWhiteMat);
    slat.rotation.z = -0.3;
  }
  // Overhanging shade foliage peeking over the left retaining wall (Photos 8 & 9)
  addTropicalTree(godagoGroup, 1.1, 17.25, 4.9, 1.65, -0.45, false);

  // Bright green "MIE AYAM djadoel GODAGO" banner standing in front of the volcanic wall
  addBox(godagoGroup, 1.92, 0.05, 0.05, 1.75, 1.68, 18.02, godagoLimeMat);
  addBox(godagoGroup, 1.92, 0.05, 0.05, 1.75, 0.34, 18.02, godagoLimeMat);
  addBox(godagoGroup, 0.05, 1.68, 0.05, 0.82, 0.84, 18.02, godagoLimeMat);
  addBox(godagoGroup, 0.05, 1.68, 0.05, 2.68, 0.84, 18.02, godagoLimeMat);
  addSignPlane(godagoGroup, 1.84, 1.28, 1.75, 1.01, 18.06, godagoBannerTile, 0);

  // Blue HDPE plastic water drum + grey top washbasin beside banner (Photos 8 & 9)
  addCyl(godagoGroup, 0.28, 0.27, 0.92, 12, 3.18, 0.46, 18.28, blueDrumMat, true);
  addCyl(godagoGroup, 0.26, 0.21, 0.16, 10, 3.18, 0.99, 18.28, weatheredGreyMat);

  // Lime-green privacy screen panel + red plastic stool tucked in front (Photo 9)
  addBox(godagoGroup, 1.48, 1.28, 0.06, 4.45, 0.96, 18.75, godagoLimeMat, true);
  addBox(godagoGroup, 0.05, 1.56, 0.05, 3.74, 0.78, 18.75, godagoLimeMat);
  addBox(godagoGroup, 0.05, 1.56, 0.05, 5.16, 0.78, 18.75, godagoLimeMat);
  addBox(godagoGroup, 0.05, 0.05, 0.52, 3.74, 0.03, 18.75, godagoLimeMat);
  addBox(godagoGroup, 0.05, 0.05, 0.52, 5.16, 0.03, 18.75, godagoLimeMat);
  // Red plastic stool (Photo 9)
  addBox(godagoGroup, 0.34, 0.05, 0.34, 4.28, 0.46, 19.16, circleKRedMat);
  for (const [sx, sz] of [
    [-0.13, -0.13],
    [0.13, -0.13],
    [-0.13, 0.13],
    [0.13, 0.13],
  ]) {
    addBox(godagoGroup, 0.04, 0.45, 0.04, 4.28 + sx, 0.225, 19.16 + sz, circleKRedMat);
  }

  // Green "GoDago" A-frame sidewalk stand (lx = -0.2, lz = 21.8, Photo 9)
  const aFrame = new THREE.Group();
  aFrame.position.set(-0.2, 0, 21.8);
  aFrame.rotation.y = 0.28;
  const aLeftLeg = new THREE.Group();
  aLeftLeg.position.set(-0.14, 0.47, 0);
  aLeftLeg.rotation.z = -0.24;
  addBox(aLeftLeg, 0.05, 0.98, 0.62, 0, 0, 0, godagoLimeMat, true);
  addSignPlane(aLeftLeg, 0.56, 0.88, -0.028, 0.01, 0, godagoAFrameTile, -Math.PI / 2);
  const aRightLeg = new THREE.Group();
  aRightLeg.position.set(0.14, 0.47, 0);
  aRightLeg.rotation.z = 0.24;
  addBox(aRightLeg, 0.05, 0.98, 0.62, 0, 0, 0, godagoLimeMat);
  addSignPlane(aRightLeg, 0.56, 0.88, 0.028, 0.01, 0, godagoAFrameTile, Math.PI / 2);
  aFrame.add(aLeftLeg, aRightLeg);
  godagoGroup.add(aFrame);

  // Open Mie Ayam & Oke Jus stall under crisp white canopy (lx = 4.2 .. 9.6, lz = 18.0 .. 22.8)
  addBox(godagoGroup, 4.2, 0.14, 4.7, 7.3, 0.07, 20.4, weatheredWhiteMat); // raised stall floor
  addBox(godagoGroup, 0.28, 3.25, 4.8, 9.45, 1.625, 20.4, darkSteelMat, true); // recessed dark back wall
  // Subtle red DayTrans-side back wall peek above canopy (Photos 8 & 9)
  addBox(godagoGroup, 0.3, 1.35, 3.2, 9.45, 3.72, 19.8, circleKRedMat);
  // Crisp white sloped canopy roof + front PVC rain gutter pipe & support posts
  const godagoCanopy = addBox(godagoGroup, 5.4, 0.14, 5.0, 6.85, 2.95, 20.4, hiaceWhiteMat, true);
  godagoCanopy.rotation.z = 0.07;
  addCyl(godagoGroup, 0.055, 0.055, 5.05, 8, 4.2, 2.74, 20.4, hiaceWhiteMat).rotation.x = Math.PI / 2;
  addCyl(godagoGroup, 0.04, 0.04, 0.85, 8, 4.2, 2.34, 17.95, hiaceWhiteMat);
  for (const pz of [18.15, 20.45, 22.65]) {
    addBox(godagoGroup, 0.09, 2.8, 0.09, 4.45, 1.4, pz, galvSteelMat);
  }
  // Warm interior ceiling light strip + two dark-green wall menu boards
  addBox(godagoGroup, 0.18, 0.06, 3.4, 7.4, 2.82, 20.4, warmGlowMat);
  addSignPlane(godagoGroup, 1.35, 0.96, 9.28, 2.1, 19.65, godagoMenuBoardTile, -Math.PI / 2);
  addSignPlane(godagoGroup, 1.35, 0.96, 9.28, 2.1, 21.15, godagoMenuBoardTile, -Math.PI / 2);

  // Overhanging "OKE JUS" fascia sign + crisp white hanging "GODAGO" signboard (Photo 9)
  addBox(godagoGroup, 0.08, 0.46, 1.62, 4.34, 2.52, 18.92, weatheredWhiteMat);
  addSignPlane(godagoGroup, 1.56, 0.42, 4.28, 2.52, 18.92, okeJusSignTile, -Math.PI / 2);
  addBox(godagoGroup, 0.06, 0.56, 1.2, 5.15, 2.48, 21.1, hiaceWhiteMat);
  addSignPlane(godagoGroup, 1.14, 0.52, 5.1, 2.48, 21.1, godagoStallSignTile, -Math.PI / 2);

  // Glass noodle showcase counter (etalase) + stainless pot + green benches/tables
  addBox(godagoGroup, 0.92, 0.82, 2.15, 7.15, 0.55, 20.55, galvSteelMat, true);
  addBox(godagoGroup, 0.06, 0.24, 2.16, 6.68, 0.65, 20.55, godagoLimeMat);
  addBox(godagoGroup, 0.64, 0.62, 1.35, 7.05, 1.27, 20.55, darkGlassMat);
  addBox(godagoGroup, 0.48, 0.08, 1.18, 7.05, 1.24, 20.55, warmGlowMat);
  addCyl(godagoGroup, 0.2, 0.2, 0.44, 10, 7.45, 0.36, 19.15, galvSteelMat); // stainless broth pot
  // Green dining bench & tables
  addBox(godagoGroup, 0.36, 0.44, 1.85, 6.28, 0.36, 20.55, godagoLimeMat);
  addBox(godagoGroup, 0.72, 0.74, 1.15, 6.9, 0.51, 22.15, weatheredWhiteMat);
  addBox(godagoGroup, 0.34, 0.42, 0.34, 6.18, 0.35, 22.15, galvSteelMat);

  zone1.add(godagoGroup);

  // 1 Parked motorcycle directly parented to zone1 in front of Godago (Photo 9)
  addBikeSlot(zone1, 3.45, 20.55, -Math.PI / 2 + 0.52, 'MATIC', 0x1b1e24, 0.08);

  // -------------------------------------------------------------------------
  // LOT 2: CIRCLE K SIMPANG DAGO, K-KORNER, PYLON & TANGLED POLES (lz = 22.8 .. 30.2)
  // -------------------------------------------------------------------------
  const circleKGroup = new THREE.Group();
  circleKGroup.name = 'CircleKSimpangDagoAndTangledPoles';

  // Iconic roadside Circle K square red-and-white K pylon + blue ATM BCA mini signboard (lx = 0.4, lz = 18.6)
  addBox(circleKGroup, 0.44, 0.26, 0.44, 0.4, 0.13, 18.6, weatheredGreyMat);
  addCyl(circleKGroup, 0.08, 0.095, 5.5, 10, 0.4, 2.75, 18.6, galvSteelMat, true);
  // Horizontal cantilever bracket arm holding square Circle K lightbox
  addCyl(circleKGroup, 0.04, 0.04, 1.35, 8, 0.4, 3.68, 19.25, galvSteelMat).rotation.x = Math.PI / 2;
  addBox(circleKGroup, 0.24, 1.34, 1.34, 0.4, 4.42, 19.28, galvSteelMat, true);
  addSignPlane(circleKGroup, 1.28, 1.28, 0.275, 4.42, 19.28, circleKPylonTile, -Math.PI / 2);
  addSignPlane(circleKGroup, 1.28, 1.28, 0.525, 4.42, 19.28, circleKPylonTile, Math.PI / 2);
  // Blue ATM BCA mini signboard mounted on left (-Z) side of pylon pole (Photo 8)
  addBox(circleKGroup, 0.14, 0.48, 1.06, 0.4, 4.65, 18.0, galvSteelMat);
  addSignPlane(circleKGroup, 1.02, 0.44, 0.325, 4.65, 18.0, atmBcaTile, -Math.PI / 2);
  addSignPlane(circleKGroup, 1.02, 0.44, 0.475, 4.65, 18.0, atmBcaTile, Math.PI / 2);

  // Legendary Bandung Tangled 4-Pole Utility Cluster (lx = -1.3, lz = 22.4 .. 23.8, Photos 8 & 9)
  const poleSpecs: Array<[number, number, number, number, boolean]> = [
    [-1.36, 22.48, 8.2, 0.02, true],
    [-1.24, 22.88, 8.6, -0.015, false],
    [-1.32, 23.34, 8.3, 0.018, true],
    [-1.18, 23.76, 7.9, -0.022, false],
  ];
  for (const [px, pz, ph, tilt, rusty] of poleSpecs) {
    const pMat = rusty ? rustSteelMat : darkSteelMat;
    const pole = addCyl(circleKGroup, 0.068, 0.095, ph, 8, px, ph * 0.5, pz, pMat, true);
    pole.rotation.z = tilt;
    // Weathered rusty lower base collar
    addCyl(circleKGroup, 0.11, 0.12, 1.45, 8, px, 0.72, pz, rustSteelMat);
  }
  // Small concrete utility junction pedestal + lush roadside weeds at base of pole cluster (Photo 8)
  addBox(circleKGroup, 0.36, 0.85, 0.32, -1.42, 0.425, 22.25, weatheredWhiteMat);
  const poleBush = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.46, 0)), leafMidMat);
  poleBush.position.set(-1.12, 0.52, 23.12);
  poleBush.scale.set(0.8, 1.35, 1.3);
  circleKGroup.add(poleBush);
  // Two circular road-sign discs mounted on front pole (Photo 8 & 9)
  for (const sy of [2.55, 3.55]) {
    const disc = addCyl(circleKGroup, 0.34, 0.34, 0.04, 12, -1.46, sy, 22.48, galvSteelMat);
    disc.rotation.x = Math.PI / 2;
  }
  // Giant Coiled Black Fiber-Optic Cable Loops (10 torus rings! Photos 8 & 9)
  const coilSpecs: Array<[number, number, number, number, number, number]> = [
    [-1.38, 6.25, 22.52, 0.46, 0.068, 0.18],
    [-1.28, 6.08, 22.68, 0.42, 0.062, -0.22],
    [-1.22, 6.18, 23.02, 0.38, 0.056, 0.32],
    [-1.34, 5.58, 23.48, 0.48, 0.068, -0.14],
    [-1.24, 5.42, 23.62, 0.42, 0.058, 0.26],
    [-1.3, 4.95, 22.85, 0.34, 0.052, -0.35],
    [-1.34, 4.55, 23.22, 0.38, 0.056, 0.15],
    [-1.2, 4.35, 23.58, 0.32, 0.048, -0.24],
    [-1.32, 3.92, 22.65, 0.3, 0.044, 0.42],
    [-1.26, 6.72, 23.18, 0.36, 0.054, -0.18],
  ];
  for (const [cx, cy, cz, rad, tube, ry] of coilSpecs) {
    const coil = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(rad, tube, 6, 14)), darkSteelMat);
    coil.position.set(cx, cy, cz);
    coil.rotation.set(0.14, Math.PI / 2 + ry, 0.08);
    circleKGroup.add(coil);
  }
  // Bundled Overhead Bandung Cable Strands running left (DayTrans) and right (Lintas)
  const cableHeights = [5.65, 5.95, 6.25, 6.55, 6.85, 7.15, 7.45];
  cableHeights.forEach((cy, idx) => {
    const xOff = (idx % 3 - 1) * 0.12;
    addBeam(
      circleKGroup,
      new THREE.Vector3(-1.3 + xOff, cy - 0.55, 16.2),
      new THREE.Vector3(-1.3 + xOff, cy, 23.1),
      0.032,
      darkSteelMat
    );
    addBeam(
      circleKGroup,
      new THREE.Vector3(-1.3 + xOff, cy, 23.1),
      new THREE.Vector3(-1.28 + xOff, cy - 0.25, 31.2),
      0.032,
      darkSteelMat
    );
  });

  // 2-Story Circle K Simpang Dago Building (lx = 6.2 .. 13.4, lz = 22.8 .. 29.8, Photos 8 & 10)
  // Upper 2nd-story weathered white paneled box (y = 3.35 .. 6.85)
  addBox(circleKGroup, 7.2, 3.5, 7.0, 9.8, 5.1, 26.3, weatheredWhiteMat, true);
  // Roof parapet coping & subtle sloped gable contour trim
  addBox(circleKGroup, 7.36, 0.22, 7.16, 9.8, 6.92, 26.3, weatheredGreyMat);
  // Iconic light-blue horizontal architectural trim band wrapping front & right side
  addBox(circleKGroup, 0.14, 0.42, 7.08, 6.18, 4.18, 26.3, lightBlueTrimMat);
  // 2nd-floor upper-left recessed dark tinted window (Photos 8 & 10)
  addBox(circleKGroup, 0.14, 1.55, 1.65, 6.18, 5.15, 24.3, darkGlassMat);
  addBox(circleKGroup, 0.18, 0.08, 1.72, 6.18, 5.94, 24.3, galvSteelMat);
  addBox(circleKGroup, 0.18, 0.08, 1.72, 6.18, 4.38, 24.3, galvSteelMat);

  // Ground-floor convenience store structural shell + recessed glass storefront (y = 0 .. 3.35)
  addBox(circleKGroup, 6.4, 3.35, 7.0, 10.2, 1.675, 26.3, weatheredWhiteMat, true); // rear interior mass
  addBox(circleKGroup, 0.55, 3.35, 0.55, 6.48, 1.675, 23.08, weatheredWhiteMat); // left pier
  addBox(circleKGroup, 0.65, 3.35, 0.72, 6.48, 1.675, 29.55, circleKRedMat); // right red promo corner pier
  // Reflective dark convenience store glass wall + mullions + double entrance doors
  addBox(circleKGroup, 0.12, 2.85, 5.95, 6.68, 1.425, 26.3, darkGlassMat);
  for (const mz of [23.8, 24.9, 25.9, 26.9, 28.0, 29.0]) {
    addBox(circleKGroup, 0.14, 2.88, 0.06, 6.66, 1.44, mz, galvSteelMat);
  }
  // Warm interior ceiling strip glow & shelving visible behind dark glass
  addBox(circleKGroup, 0.35, 0.1, 5.2, 7.25, 2.75, 26.3, warmGlowMat);
  addBox(circleKGroup, 0.42, 1.45, 2.4, 7.6, 0.725, 25.0, weatheredWhiteMat);

  // Corrugated white canopy awning projecting forward over entrance (lx = 5.3 .. 6.72, y = 2.95)
  const ckAwning = addBox(circleKGroup, 1.55, 0.14, 7.15, 5.96, 2.96, 26.35, hiaceWhiteMat, true);
  ckAwning.rotation.z = 0.12;
  addBox(circleKGroup, 0.08, 0.22, 7.16, 5.2, 2.86, 26.35, galvSteelMat);

  // Iconic horizontal red-orange-yellow CIRCLE K fascia (y = 3.55, Photos 8 & 10)
  addBox(circleKGroup, 0.22, 0.94, 6.2, 6.18, 3.56, 26.15, circleKRedMat, true);
  addBox(circleKGroup, 0.24, 0.14, 6.22, 6.18, 3.12, 26.15, circleKOrangeMat);
  addSignPlane(circleKGroup, 6.12, 0.9, 6.06, 3.56, 26.15, circleKFasciaTile, -Math.PI / 2);

  // Dark-red promo header "BERANI JADI IKON PROGRESIF" under canopy (Photos 8 & 10)
  addBox(circleKGroup, 0.08, 0.96, 3.65, 6.56, 2.34, 27.55, circleKRedMat);
  addSignPlane(circleKGroup, 3.58, 0.92, 6.5, 2.34, 27.55, circleKPromoTile, -Math.PI / 2);

  // Protruding round forest-green KÖRNER hanging disc lightbox (Photos 8 & 10)
  const kornerRim = addCyl(circleKGroup, 0.54, 0.54, 0.16, 18, 5.66, 3.36, 29.38, lintasEmeraldMat, true);
  kornerRim.rotation.z = Math.PI / 2;
  addBox(circleKGroup, 0.58, 0.08, 0.08, 5.95, 3.36, 29.38, darkSteelMat);
  const kornerAtlasSample = addSignPlane(circleKGroup, 0.92, 0.42, 6.06, 3.92, 29.68, circleKSmallTile, -Math.PI / 2);
  const atlasMat = kornerAtlasSample.material;
  const makeKornerDiscFace = (lx: number, rotY: number) => {
    const discGeo = trackGeo(new THREE.CircleGeometry(0.51, 20));
    const uvAttr = discGeo.attributes.uv as THREE.BufferAttribute;
    const du = kornerDiscTile.u1 - kornerDiscTile.u0;
    const dv = kornerDiscTile.v1 - kornerDiscTile.v0;
    for (let i = 0; i < uvAttr.count; i += 1) {
      uvAttr.setXY(i, kornerDiscTile.u0 + uvAttr.getX(i) * du, kornerDiscTile.v0 + uvAttr.getY(i) * dv);
    }
    uvAttr.needsUpdate = true;
    const discMesh = new THREE.Mesh(discGeo, atlasMat);
    discMesh.position.set(lx, 3.36, 29.38);
    discMesh.rotation.y = rotY;
    circleKGroup.add(discMesh);
  };
  makeKornerDiscFace(5.575, -Math.PI / 2);
  makeKornerDiscFace(5.745, Math.PI / 2);

  // Small red CIRCLE K right wall sign + Vuse promo standee + dark-green wheeled trash bin
  addBox(circleKGroup, 0.14, 0.46, 0.96, 6.14, 3.92, 29.68, circleKRedMat);
  addBox(circleKGroup, 0.08, 1.38, 0.54, 6.15, 0.72, 29.65, darkSteelMat);
  addSignPlane(circleKGroup, 0.5, 1.32, 6.09, 0.72, 29.65, vuseStandeeTile, -Math.PI / 2);
  // Dark-green wheeled trash bin (Photos 8 & 11)
  addBox(circleKGroup, 0.54, 0.88, 0.52, 5.72, 0.48, 29.12, lintasEmeraldMat, true);
  addBox(circleKGroup, 0.58, 0.08, 0.56, 5.72, 0.95, 29.12, lintasEmeraldMat);
  addCyl(circleKGroup, 0.09, 0.09, 0.58, 8, 5.92, 0.09, 29.12, darkSteelMat).rotation.x = Math.PI / 2;

  zone1.add(circleKGroup);

  // 1 Parked black MPV directly parented to zone1 in front of Circle K (Photos 8 & 10)
  addCarSlot(zone1, 2.6, 27.0, 0.12, 'MPV', 0x15181e, 4.45);

  // =========================================================================
  // ZONE 2: SEGMENT 3 (DU_CURVE_N2 -> SIMPANG_DAGO)
  //   Lot 3: Transition Annex + Lintas Shuttle Office + 4 White-and-Green HiAce Vans
  //   Lot 4: Simpang Dago Corner Tree, Green Traffic-Light Cantilever & Approach Median
  // =========================================================================
  const zone2 = new THREE.Group();
  zone2.name = 'LintasSimpangDagoSegment3';
  zone2.position.set(seg3.originX, SW_Y, seg3.originZ);
  zone2.rotation.y = seg3.rotY;
  group.add(zone2);

  // Wide smooth concrete/asphalt shuttle terminal apron (y = -0.006 prevents z-fighting with Zone 1)
  addBox(zone2, 16.4, 0.24, 26.2, 8.2, -0.126, 14.5, apronConcreteMat);

  // Low weathered curb edging along the inner sidewalk (lz = 1.8 .. 26.8, Photos 10 & 11)
  addBox(zone2, 0.26, 0.16, 7.6, 0.12, 0.07, 5.6, weatheredGreyMat);
  addBox(zone2, 0.26, 0.16, 13.8, 0.12, 0.07, 19.9, weatheredGreyMat);
  // Subtle sidewalk curb weeds (Photo 11 foreground detail)
  for (const wz of [3.4, 7.6, 13.8, 22.4]) {
    const tuft = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.22, 0)), leafMidMat);
    tuft.position.set(0.1, 0.16, wz);
    tuft.scale.set(1.0, 0.65, 1.35);
    zone2.add(tuft);
  }

  // Slender roadside tropical tree on sidewalk between Circle K & Lintas (Photo 10 foreground!)
  addTropicalTree(zone2, -0.58, 10.6, 7.2, 2.35, -0.45, true);

  // Continuous bundled Bandung overhead utility cables running along Segment 3 to Simpang Dago
  for (const [cy, xOff] of [
    [5.85, -1.25],
    [6.15, -1.35],
    [6.45, -1.2],
    [6.75, -1.32],
    [7.05, -1.26],
  ]) {
    addBeam(
      zone2,
      new THREE.Vector3(xOff, cy, 0.0),
      new THREE.Vector3(xOff - 0.25, cy - 0.35, 29.8),
      0.032,
      darkSteelMat
    );
  }

  // -------------------------------------------------------------------------
  // LOT 3: LINTAS SHUTTLE SIMPANG DAGO OFFICE & HIACE FLEET (lz = 4.4 .. 26.5)
  // -------------------------------------------------------------------------
  const lintasGroup = new THREE.Group();
  lintasGroup.name = 'LintasShuttleSimpangDagoAndFleet';

  // Left Transition Annex (lz = 6.25 .. 11.4, lx = 8.8 .. 15.6) connecting cleanly from Circle K
  // Front corner fascia wing projects left to lz = 4.95 without intersecting Zone 1 Circle K!
  addBox(lintasGroup, 6.8, 4.15, 5.15, 12.2, 5.42, 8.825, weatheredGreyMat, true);
  addBox(lintasGroup, 0.85, 4.15, 1.3, 9.225, 5.42, 5.6, weatheredGreyMat, true);
  // Iconic light-blue horizontal band continuing seamlessly at y = 4.18 from Circle K (Photos 10 & 11)
  addBox(lintasGroup, 0.14, 0.42, 6.5, 8.78, 4.18, 8.18, lightBlueTrimMat);
  // Upper dark recessed window notch on Transition Annex (Photo 11)
  addBox(lintasGroup, 0.35, 1.12, 3.1, 8.95, 5.55, 8.4, darkGlassMat);
  // Ground-floor recessed dark-glass commercial arcade behind Vans 1 & 2
  addBox(lintasGroup, 5.8, 3.35, 5.15, 12.6, 1.675, 8.825, weatheredGreyMat, true);
  addBox(lintasGroup, 0.12, 3.1, 4.8, 9.65, 1.55, 8.825, darkGlassMat);
  for (const cz of [6.4, 8.8, 11.15]) {
    addBox(lintasGroup, 0.42, 3.35, 0.42, 9.0, 1.675, cz, weatheredGreyMat);
  }

  // Lintas Shuttle Office (lz = 11.4 .. 17.6, lx = 9.0 .. 16.4, Photos 11 & 12)
  // 2-story weathered white upper concrete volume
  addBox(lintasGroup, 7.4, 4.25, 6.2, 12.7, 5.48, 14.5, weatheredWhiteMat, true);
  // Slim rooftop steel frame on top-left corner (Photo 11)
  addBox(lintasGroup, 1.2, 0.06, 0.06, 9.8, 8.15, 11.55, darkSteelMat);
  addBox(lintasGroup, 0.06, 0.65, 0.06, 9.2, 7.85, 11.55, darkSteelMat);
  addBox(lintasGroup, 0.06, 0.65, 0.06, 10.4, 7.85, 11.55, darkSteelMat);

  // Ground-floor recessed office mass + emerald-green portico fascia & columns (Photo 11)
  addBox(lintasGroup, 6.2, 3.35, 6.1, 13.3, 1.675, 14.5, weatheredWhiteMat, true);
  addBox(lintasGroup, 0.14, 2.85, 4.4, 10.16, 1.55, 14.8, darkGlassMat); // dark office reception glass
  addBox(lintasGroup, 0.25, 0.08, 3.8, 9.5, 3.05, 14.8, warmGlowMat); // warm reception ceiling glow
  // Raised light-concrete porch platform & steps
  addBox(lintasGroup, 2.5, 0.34, 5.8, 8.95, 0.17, 14.6, weatheredWhiteMat);
  addBox(lintasGroup, 0.55, 0.16, 4.2, 7.45, 0.08, 15.2, weatheredWhiteMat);
  // Reception counter desk & passenger bench inside portico
  addBox(lintasGroup, 0.65, 0.98, 2.1, 9.45, 0.82, 15.5, weatheredWhiteMat);
  addBox(lintasGroup, 0.45, 0.44, 1.6, 8.2, 0.56, 16.4, darkSteelMat);

  // Emerald-green portico upper canopy box & thick emerald columns (Photo 11)
  addBox(lintasGroup, 2.45, 0.82, 6.15, 8.8, 3.45, 14.55, lintasEmeraldMat, true);
  addBox(lintasGroup, 0.44, 3.25, 0.44, 7.72, 1.625, 13.85, lintasEmeraldMat, true);
  addBox(lintasGroup, 0.44, 3.25, 0.44, 7.72, 1.625, 17.2, lintasEmeraldMat, true);
  // Side LINTAS portico sign facing Simpang Dago (+Z) and front fascia facing road (-X)
  addSignPlane(lintasGroup, 2.2, 0.72, 8.8, 3.48, 17.64, lintasOfficeFasciaTile, 0);
  addSignPlane(lintasGroup, 2.2, 0.72, 7.56, 3.48, 15.55, lintasOfficeFasciaTile, -Math.PI / 2);

  // Prominent emerald-green "SHUTTLE · PAKET · RENTAL" banner on white upper wall (Photos 11 & 12)
  addBox(lintasGroup, 0.1, 1.72, 4.7, 8.94, 4.62, 13.85, lintasEmeraldMat);
  addSignPlane(lintasGroup, 4.62, 1.64, 8.88, 4.62, 13.85, lintasBannerTile, -Math.PI / 2);

  // 4 Custom-detailed White-and-Green Lintas Shuttle Toyota HiAce Vans across terminal apron
  addLintasHiAceVan(lintasGroup, 5.8, 5.7, -Math.PI / 2 - 0.14);
  addLintasHiAceVan(lintasGroup, 5.6, 8.7, -Math.PI / 2 - 0.28);
  addLintasHiAceVan(lintasGroup, 7.4, 19.8, -Math.PI / 2 + 0.06);
  addLintasHiAceVan(lintasGroup, 4.6, 23.6, -Math.PI / 2 - 0.44);

  zone2.add(lintasGroup);

  // -------------------------------------------------------------------------
  // LOT 4: SIMPANG DAGO CORNER TREE, TRAFFIC LIGHT & APPROACH MEDIAN (lz = 26.5 .. 33.5)
  // -------------------------------------------------------------------------
  const simpangCornerGroup = new THREE.Group();
  simpangCornerGroup.name = 'SimpangDagoCornerTreeSignalAndMedian';

  // Lush overhanging tropical corner shade tree (lx = 1.2, lz = 28.5, Photos 11 & 13)
  addTropicalTree(simpangCornerGroup, 1.2, 28.5, 7.6, 2.65, -0.85, true);
  // Dense lower green corner foliage skirt right beside the trunk (Photo 13)
  const cornerSkirt = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.15, 1)), leafMidMat);
  cornerSkirt.position.set(0.85, 1.35, 28.6);
  cornerSkirt.scale.set(1.15, 1.05, 1.35);
  simpangCornerGroup.add(cornerSkirt);

  // Dense green background treeline behind Lintas Shuttle terminal (lx = 14.5 .. 19.0, lz = 16.5 .. 27.5)
  const bgTrees: Array<[number, number, number, number]> = [
    [15.8, 18.2, 10.6, 3.2],
    [16.8, 21.4, 11.4, 3.4],
    [15.2, 24.4, 9.8, 3.0],
    [18.2, 26.4, 10.2, 3.1],
    [13.8, 27.0, 8.8, 2.7],
  ];
  for (const [tx, tz, th, tr] of bgTrees) {
    addTropicalTree(simpangCornerGroup, tx, tz, th, tr, -0.3, false);
  }

  // Tall curved galvanized Simpang Dago traffic-light cantilever mast arm (lx = -1.6, lz = 29.8, Photo 13)
  addCyl(simpangCornerGroup, 0.16, 0.19, 0.5, 10, -1.6, 0.25, 29.8, weatheredGreyMat);
  addCyl(simpangCornerGroup, 0.085, 0.115, 6.2, 10, -1.6, 3.1, 29.8, galvSteelMat, true);
  // Graceful curved gooseneck streetlamp top arm arching over the lane (Photo 13)
  const lampCurvePts = [
    new THREE.Vector3(-1.6, 6.1, 29.8),
    new THREE.Vector3(-1.72, 7.05, 29.8),
    new THREE.Vector3(-2.35, 7.75, 29.8),
    new THREE.Vector3(-3.45, 8.05, 29.8),
    new THREE.Vector3(-4.45, 8.18, 29.8),
  ];
  for (let i = 0; i + 1 < lampCurvePts.length; i += 1) {
    addBeam(simpangCornerGroup, lampCurvePts[i], lampCurvePts[i + 1], 0.085, galvSteelMat);
  }
  addBox(simpangCornerGroup, 0.56, 0.12, 0.24, -4.65, 8.15, 29.8, darkSteelMat);
  addBox(simpangCornerGroup, 0.42, 0.05, 0.18, -4.65, 8.08, 29.8, warmGlowMat);

  // Horizontal traffic-signal cantilever mast arm reaching out over Dipati Ukur lane
  const mastArm = addCyl(simpangCornerGroup, 0.06, 0.08, 4.45, 8, -3.82, 5.48, 29.8, galvSteelMat, true);
  mastArm.rotation.z = Math.PI / 2;
  // Diagonal brace strut for realistic structural fidelity
  addBeam(
    simpangCornerGroup,
    new THREE.Vector3(-1.6, 4.75, 29.8),
    new THREE.Vector3(-2.7, 5.48, 29.8),
    0.05,
    galvSteelMat
  );
  // 3-aspect vertical traffic signal head facing oncoming traffic (-Z) with glowing green light (Photo 13)
  addBox(simpangCornerGroup, 0.34, 0.96, 0.32, -5.65, 5.05, 29.8, darkSteelMat, true);
  addBox(simpangCornerGroup, 0.08, 0.26, 0.08, -5.65, 5.55, 29.8, galvSteelMat);
  // Top (dim red), middle (dim yellow), bottom (glowing emerald-green LED!) lenses + sun visors
  const lensOffsets: Array<[number, THREE.Material]> = [
    [5.35, darkSteelMat],
    [5.05, darkSteelMat],
    [4.75, signalGreenMat],
  ];
  for (const [ly, lMat] of lensOffsets) {
    const lens = addCyl(simpangCornerGroup, 0.105, 0.105, 0.05, 12, -5.65, ly, 29.63, lMat);
    lens.rotation.x = Math.PI / 2;
    addBox(simpangCornerGroup, 0.26, 0.04, 0.16, -5.65, ly + 0.11, 29.58, darkSteelMat);
  }

  // Short black-and-white painted concrete approach median island (lx = -8.6 road centerline, lz = 20.0 .. 31.0)
  // Flush on road asphalt (ROAD_SURFACE_OFFSET_Y = -0.08), strictly low (0.18m high, 0.55m wide)
  const medianStartZ = 20.0;
  const medianEndZ = 31.0;
  const medianBlocks = 18;
  const blockLen = (medianEndZ - medianStartZ) / medianBlocks;
  const medianH = 0.18;
  const medianW = 0.55;
  const medianCenterY = ROAD_SURFACE_OFFSET_Y + medianH * 0.5;
  for (let i = 0; i < medianBlocks; i += 1) {
    const bz = medianStartZ + (i + 0.5) * blockLen;
    const isEnd = i === 0 || i === medianBlocks - 1;
    const w = isEnd ? medianW * 0.78 : medianW;
    const mat = i % 2 === 0 ? darkSteelMat : hiaceWhiteMat;
    addBox(simpangCornerGroup, w, medianH, blockLen + 0.004, -8.6, medianCenterY, bz, mat);
  }
  // Weathered concrete top cap strip along the median
  addBox(
    simpangCornerGroup,
    medianW * 0.62,
    0.02,
    medianEndZ - medianStartZ - 0.3,
    -8.6,
    ROAD_SURFACE_OFFSET_Y + medianH + 0.008,
    (medianStartZ + medianEndZ) * 0.5,
    weatheredGreyMat
  );

  zone2.add(simpangCornerGroup);

  signAtlas.finalize();
  const signAtlasOverflow = signAtlas.hasOverflowed();

  fitSimpangDagoFrontage(zone1, 'DU_CURVE_N1', 'DU_CURVE_N2', carSlots, bikeSlots, shuttles);
  fitSimpangDagoFrontage(zone2, 'DU_CURVE_N2', 'SIMPANG_DAGO', carSlots, bikeSlots, shuttles);
  const cullZones: NorthToBetuahCullZone[] = [
    { group: zone1, minZ: 94, maxZ: 148, name: 'GodagoCircleKSegment2' },
    { group: zone2, minZ: 117, maxZ: 171, name: 'LintasSimpangDagoSegment3' },
  ];

  const dispose = () => {
    signAtlas.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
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
