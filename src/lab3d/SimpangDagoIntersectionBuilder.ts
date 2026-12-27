import * as THREE from 'three';
import {
  BANDUNG_NODES, JUANDA_GAPURA_LAYOUT, SIMPANG_DAGO_MCD_ACCESS, SIMPANG_DAGO_MCDONALDS, SIMPANG_DAGO_POS_GATUR,
  SIMPANG_DAGO_TOWER, SIMPANG_DAGO_UTILITY_POLES, SIMPANG_DAGO_TREES, SIMPANG_DAGO_TRIM,
} from './BandungRoadNetwork';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface SimpangDagoIntersectionOptions {
  roadY: number;
  sidewalkY: number;
  renderer?: THREE.WebGLRenderer;
}

export interface SimpangDagoIntersectionResult {
  group: THREE.Group;
  dispose: () => void;
  signAtlasOverflow: boolean;
}

interface SegmentBasis {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  tx: number;
  tz: number;
  /** Right-hand normal (+tz, -tx) */
  rx: number;
  rz: number;
  length: number;
  rotY: number;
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

function computeBasis(ax: number, az: number, bx: number, bz: number): SegmentBasis {
  const dx = bx - ax;
  const dz = bz - az;
  const length = Math.hypot(dx, dz) || 1;
  const tx = dx / length;
  const tz = dz / length;
  return {
    ax,
    az,
    bx,
    bz,
    tx,
    tz,
    rx: tz,
    rz: -tx,
    length,
    rotY: Math.atan2(tx, tz),
  };
}

/**
 * 1:1 Photorealistic Simpang Dago Intersection & Iconic 4-Corner Landmarks
 * anchored around `BANDUNG_NODES.SIMPANG_DAGO` (`x: 42.0, z: 126.0`):
 *  1. East/NE Quadrant: 16-story cream-beige Dago Suites / Beverly Dago tower,
 *     McDonald's Simpang Dago pavilion + 16.5m Golden Arches DRIVE THRU pylon,
 *     NE corner black-pedestal LED videotron & tall RASA GARPIT billboard.
 *  2. SE Quadrant: 2-story TOMORO COFFEE dark-glass curtain-wall corner pavilion
 *     with orange fascia band, steel rooftop billboard frame & corner shade trees.
 *  3. SW Corner: Iconic black-pedestal LED videotron (`0821 9900 8999`) +
 *     blue `Belok Kiri Langsung` sign, clear of Lintas Shuttle & its corner tree.
 *  4. NW Corner: Towering `BAIC · GET READY TO BE SURPRISED` corner billboard
 *     with 5 gooseneck spotlights, `DI SEWAKAN HUB`, `RW 12`, potted sidewalk
 *     plants & 2-story weathered Jl. Dago North ruko (`Teh Lisu Geboy`, `Putu`).
 *  5. Intersection Hardware: 4-way white zebra crosswalks flush on asphalt,
 *     3 cantilever traffic-light mast arms & 4 ornate black double-scroll Dago
 *     street lamps with hanging flower baskets along Jl. Ir. H. Juanda medians.
 */
export function buildSimpangDagoIntersection(
  options: SimpangDagoIntersectionOptions
): SimpangDagoIntersectionResult {
  const { roadY, sidewalkY } = options;
  const maxAniso = options.renderer ? Math.min(8, options.renderer.capabilities.getMaxAnisotropy()) : 4;

  const group = new THREE.Group();
  group.name = 'SimpangDagoIntersectionAndLandmarks';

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
    mat: THREE.Material,
    castShadow = false
  ): THREE.Mesh => {
    const len = a.distanceTo(b);
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(thick, thick, len)), mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.lookAt(b);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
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
  // SHARED MATERIALS (20 base + 1 signAtlas = 21 total <= 22)
  // =========================================================================

  // 1. 512x512 Dago Suites / Beverly Dago cream-concrete & dark-glass apartment facade
  const towerFacadeMat = makePatternMat(
    512,
    512,
    (ctx, w, h) => {
      // Warm cream-beige stucco concrete base
      ctx.fillStyle = '#ddd3be';
      ctx.fillRect(0, 0, w, h);
      // Subtle horizontal plaster banding
      for (let i = 0; i < 160; i += 1) {
        const x = hash2(i, 1.7) * w;
        const y = hash2(i, 4.9) * h;
        const shade = 205 + Math.floor(hash2(i, 9.1) * 24);
        ctx.fillStyle = `rgba(${shade},${shade - 10},${shade - 26},0.22)`;
        ctx.fillRect(x, y, 24, 10);
      }
      // 4 stories x 4 apartment bays per tile
      const rows = 4;
      const cols = 4;
      const cellW = w / cols;
      const cellH = h / rows;
      for (let r = 0; r < rows; r += 1) {
        const y0 = r * cellH;
        // Horizontal cream floor slab & cornice shadow
        ctx.fillStyle = '#e7dfd0';
        ctx.fillRect(0, y0, w, 14);
        ctx.fillStyle = 'rgba(72,62,48,0.32)';
        ctx.fillRect(0, y0 + 14, w, 6);
        for (let c = 0; c < cols; c += 1) {
          const x0 = c * cellW;
          // Recessed dark-glass apartment window / sliding balcony door
          const winX = x0 + 16;
          const winY = y0 + 24;
          const winW = cellW - 32;
          const winH = cellH - 36;
          const g = ctx.createLinearGradient(winX, winY, winX, winY + winH);
          g.addColorStop(0, '#1e2c36');
          g.addColorStop(0.5, '#2b3e4a');
          g.addColorStop(1, '#18242c');
          ctx.fillStyle = g;
          ctx.fillRect(winX, winY, winW, winH);
          // Subtle sky reflection diagonal
          ctx.fillStyle = 'rgba(180,210,225,0.14)';
          ctx.beginPath();
          ctx.moveTo(winX, winY);
          ctx.lineTo(winX + winW * 0.55, winY);
          ctx.lineTo(winX, winY + winH * 0.55);
          ctx.closePath();
          ctx.fill();
          // Aluminum window mullions
          ctx.strokeStyle = '#62686c';
          ctx.lineWidth = 3;
          ctx.strokeRect(winX, winY, winW, winH);
          ctx.beginPath();
          ctx.moveTo(winX + winW * 0.5, winY);
          ctx.lineTo(winX + winW * 0.5, winY + winH);
          ctx.moveTo(winX, winY + winH * 0.42);
          ctx.lineTo(winX + winW, winY + winH * 0.42);
          ctx.stroke();
          // Balcony parapet rail on alternating bays
          if ((c + r) % 2 === 0) {
            ctx.fillStyle = '#c8bca6';
            ctx.fillRect(winX - 4, winY + winH - 22, winW + 8, 22);
            ctx.fillStyle = '#474540';
            ctx.fillRect(winX - 4, winY + winH - 25, winW + 8, 4);
          }
        }
      }
    },
    { repeatX: 2, repeatY: 4, roughness: 0.72, metalness: 0.08 }
  );

  // 2. Cream-beige architectural concrete (Dago Suites fins, curved balconies, trims)
  const creamConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2d8c4, roughness: 0.82, metalness: 0.03 })
  );

  // 3. Warm brown/terracotta vertical accent shafts on Dago Suites
  const terracottaShaftMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8e5c45, roughness: 0.78, metalness: 0.05 })
  );

  // 4. Dark reflective curtain-wall glass (Dago Suites penthouse, McDonald's, TOMORO COFFEE)
  const darkGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1a2832, roughness: 0.16, metalness: 0.72 })
  );

  // 5. Dark charcoal metal/cladding (McDonald's pavilion, videotron pedestals/bezels, Dago lamps)
  const darkCharcoalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x202327, roughness: 0.48, metalness: 0.55 })
  );

  // 6. Iconic McDonald's Golden Arches yellow
  const mcdYellowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffc700,
      emissive: 0x553b00,
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.18,
    })
  );

  // 7. McDonald's signature crimson accent
  const mcdRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, metalness: 0.1 })
  );

  // 8. Bright warm orange (TOMORO COFFEE fascia)
  const tomoroOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.44, metalness: 0.08 })
  );

  // 9. Weathered grey Bandung concrete (NW ruko upper walls, videotron bases)
  const weatheredConcreteMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#5c5e5d';
      ctx.fillRect(0, 0, w, h);
      const g = ctx.createLinearGradient(0, 0, 0, h * 0.45);
      g.addColorStop(0, 'rgba(34,36,34,0.48)');
      g.addColorStop(1, 'rgba(34,36,34,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h * 0.45);
      for (let i = 0; i < 180; i += 1) {
        const x = hash2(i, 3.1) * w;
        const y = hash2(i, 8.3) * h;
        const s = 72 + Math.floor(hash2(i, 12.4) * 38);
        ctx.fillStyle = `rgba(${s},${s},${s - 2},0.22)`;
        ctx.fillRect(x, y, 14, 10);
      }
    },
    { repeatX: 2, repeatY: 2, roughness: 0.92 }
  );

  // 10. Weathered off-white plaster / corrugated parapet / median white
  const weatheredWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe5e6e2, roughness: 0.84, metalness: 0.04 })
  );

  // 11. Galvanized steel (billboard trusses, cantilever mast arms, mullions, gooseneck arms)
  const galvSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.36, metalness: 0.78 })
  );

  // 12. Dark volcanic/andesite retaining terrace stone (McDonald's terrace, planters)
  const darkStoneMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#33302d';
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r += 1) {
        const y = r * 32;
        for (let c = 0; c < 4; c += 1) {
          const x = c * 64 + (r % 2 === 0 ? 0 : 32);
          const s = 44 + Math.floor(hash2(r * 7 + c, 2.5) * 28);
          ctx.fillStyle = `rgb(${s},${s - 2},${s - 4})`;
          ctx.fillRect(x % w, y + 2, 60, 28);
        }
      }
    },
    { repeatX: 4, repeatY: 1, roughness: 0.94 }
  );

  // 13. Tropical tree & palm trunk bark
  const trunkBarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c4b3c, roughness: 0.94, metalness: 0.02 })
  );

  // 14. Deep tropical foliage green
  const foliageDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x265226, roughness: 0.86, metalness: 0.02 })
  );

  // 15. Sunlit vibrant tropical foliage / palm frond green
  const foliageLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x457c2d, roughness: 0.82, metalness: 0.02 })
  );

  // 16. Red-magenta bougainvillea flower baskets & potted plant accents
  const flowerRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd62d55, roughness: 0.76, metalness: 0.02 })
  );

  // 17. Glowing red traffic signal lens
  const signalRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff2a2a,
      emissive: 0xff1e1e,
      emissiveIntensity: 1.6,
      roughness: 0.25,
    })
  );

  // 18. Glowing emerald-green traffic signal lens
  const signalGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10e868,
      emissive: 0x0fd85e,
      emissiveIntensity: 1.6,
      roughness: 0.25,
    })
  );

  // 19. Warm glowing lamp globes & pavilion interior soffits
  const warmLampGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d1,
      emissive: 0xffd27d,
      emissiveIntensity: 1.15,
      roughness: 0.3,
    })
  );

  // 20. Crisp road-paint white for zebra crosswalks (polygonOffset avoids z-fighting)
  const roadPaintWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f4f0,
      roughness: 0.78,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const bikePaintMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x657d64, roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -1,
  }));

  // =========================================================================
  // SINGLE SHARED SIGN ATLAS (2048x2048, 1 front material => total mats = 21)
  // =========================================================================
  const signAtlas = createSignAtlas(2048, 2048, 6);

  // 1. Red McDonald's pylon sign (Photos 1, 2, 7)
  const mcdRedSignTile = signAtlas.addTile(320, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#c81e1e');
    g.addColorStop(1, '#991b1b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 46px Arial, sans-serif';
    ctx.fillText("McDonald's", w * 0.5, h * 0.66);
  });

  // 2. Dark DRIVE THRU pylon sub-sign (Photos 1, 2, 7)
  const mcdDriveThruTile = signAtlas.addTile(320, 96, (ctx, w, h) => {
    ctx.fillStyle = '#262729';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#52525b';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 36px Arial Black, Arial, sans-serif';
    ctx.fillText('DRIVE THRU', w * 0.5, h * 0.66);
  });

  // 3. NE Corner LED Videotron screen (Photos 5 & 6 dark matte LED cabinet)
  const neVideotronTile = signAtlas.addTile(384, 192, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#3a3c36');
    bg.addColorStop(0.5, '#333630');
    bg.addColorStop(1, '#262823');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Subtle matte LED cabinet grid lines
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 2);
    for (let x = 0; x < w; x += 32) ctx.fillRect(x, 0, 1, h);
    // Subtle sky sheen across upper left
    const sheen = ctx.createLinearGradient(0, 0, w * 0.7, h * 0.7);
    sheen.addColorStop(0, 'rgba(220,228,220,0.09)');
    sheen.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
  });

  // 4. Tall RASA GARPIT · 16.000 vertical billboard (Photos 2 & 5)
  const rasaGarpitTile = signAtlas.addTile(192, 320, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#c2b28f');
    g.addColorStop(0.68, '#b5a27d');
    g.addColorStop(1, '#332d26');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Blue BARU corner ribbon
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(w - 58, 0, 58, 28);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 13px Arial, sans-serif';
    ctx.fillText('BARU', w - 29, 19);
    // Bold headline
    ctx.fillStyle = '#292118';
    ctx.font = '900 30px Georgia, serif';
    ctx.fillText('RASA', w * 0.5, 56);
    ctx.font = '700 11px Arial, sans-serif';
    ctx.fillText('LEGENDARIS', w * 0.5, 74);
    ctx.font = '900 29px Arial Black, Arial, sans-serif';
    ctx.fillText('GARPIT', w * 0.5, 106);
    // Classic maroon pack graphic
    ctx.fillStyle = '#6b2220';
    ctx.fillRect(w * 0.25, 122, w * 0.5, 102);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 4;
    ctx.strokeRect(w * 0.25 + 4, 126, w * 0.5 - 8, 94);
    ctx.fillStyle = '#fde68a';
    ctx.font = '800 14px Georgia, serif';
    ctx.fillText('GUDANG', w * 0.5, 162);
    ctx.fillText('GARAM', w * 0.5, 180);
    ctx.font = '700 11px Arial, sans-serif';
    ctx.fillText('KRETEK', w * 0.5, 206);
    // Price badge
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(22, 236, w - 44, 34);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 22px Arial Black, Arial, sans-serif';
    ctx.fillText('Rp 16.000', w * 0.5, 261);
    // Health warning footer band
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, h - 38, w, 38);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '700 10px Arial, sans-serif';
    ctx.fillText('PERINGATAN MEROKOK', w * 0.5, h - 15);
  });

  // 5. TOMORO COFFEE warm orange fascia band (Photos 3 & 4)
  const tomoroFasciaTile = signAtlas.addTile(384, 96, (ctx, w, h) => {
    ctx.fillStyle = '#1f2326';
    ctx.fillRect(0, 0, w, h);
    // Bright warm orange top & bottom accent bars
    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillRect(0, h - 10, w, 10);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 36px Arial Black, Arial, sans-serif';
    ctx.fillText('TOMORO COFFEE', w * 0.5, 62);
  });

  // 6. SE Corner `SIDO MUNCUL NATURAL CALCI BONE - Bergerak Bebas Tanpa Batas` wrap billboard (Photos 2, 5, 7)
  const tomoroNoticeTile = signAtlas.addTile(384, 144, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#f3f7e8');
    g.addColorStop(0.55, '#d9f0a3');
    g.addColorStop(1, '#a7d96c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Subtle botanical wave accent
    ctx.fillStyle = 'rgba(22, 163, 74, 0.16)';
    ctx.beginPath();
    ctx.arc(w * 0.85, h * 0.9, 90, 0, Math.PI * 2);
    ctx.fill();
    // Left branding: SIDO MUNCUL NATURAL / CALCI BONE
    ctx.fillStyle = '#15803d';
    ctx.textAlign = 'left';
    ctx.font = '800 13px Arial, sans-serif';
    ctx.fillText('SIDO MUNCUL', 18, 42);
    ctx.fillStyle = '#166534';
    ctx.font = '700 10px Arial, sans-serif';
    ctx.fillText('NATURAL', 18, 56);
    ctx.fillStyle = '#14532d';
    ctx.font = '900 22px Arial Black, Arial, sans-serif';
    ctx.fillText('CALCI BONE', 18, 86);
    // Center product bottle graphic
    ctx.fillStyle = '#15803d';
    ctx.fillRect(w * 0.44, 24, 34, 86);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(w * 0.44 + 4, 42, 26, 48);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(w * 0.44 + 7, 16, 20, 10);
    // Right slogan: Bergerak Bebas Tanpa Batas
    ctx.fillStyle = '#14532d';
    ctx.textAlign = 'left';
    ctx.font = 'italic 900 20px Georgia, serif';
    ctx.fillText('Bergerak Bebas', w * 0.58, 62);
    ctx.fillText('Tanpa Batas', w * 0.58, 88);
    // Clean dark-green bottom rule
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, h - 12, w, 12);
  });

  // 7. SW Corner LED Videotron screen (Photo 1 crimson-red & charcoal abstract ad)
  const swVideotronTile = signAtlas.addTile(384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#241b1b';
    ctx.fillRect(0, 0, w, h);
    // Deep crimson-red angled ad panels (Photo 1!)
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#7f1d1d');
    g.addColorStop(0.45, '#b91c1c');
    g.addColorStop(0.7, '#451a1a');
    g.addColorStop(1, '#991b1b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Stylized dark silhouette center graphic matching Photo 1 LED board
    ctx.fillStyle = 'rgba(28, 34, 30, 0.72)';
    ctx.beginPath();
    ctx.arc(w * 0.48, h * 0.54, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(w * 0.72, 18, 76, h - 36);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
  });

  // 8. Blue Indonesian `BELOK KIRI LANGSUNG` / pedestrian sign
  const belokKiriTile = signAtlas.addTile(192, 160, (ctx, w, h) => {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px Arial Black, Arial, sans-serif';
    ctx.fillText('BELOK KIRI', w * 0.5, 58);
    ctx.fillText('LANGSUNG', w * 0.5, 92);
    // Left arrow
    ctx.fillRect(62, 114, 72, 14);
    ctx.beginPath();
    ctx.moveTo(42, 121);
    ctx.lineTo(68, 102);
    ctx.lineTo(68, 140);
    ctx.closePath();
    ctx.fill();
  });

  // 9. NW Corner towering `BAIC T1 · GET INSPIRED` SUV billboard (Photo 1!)
  const baicBillboardTile = signAtlas.addTile(384, 192, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#93a8c4');
    g.addColorStop(0.55, '#64748b');
    g.addColorStop(1, '#334155');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Metallic blue-grey BAIC SUV silhouette on left half
    ctx.fillStyle = '#2d3d52';
    ctx.beginPath();
    ctx.moveTo(18, 134);
    ctx.lineTo(34, 86);
    ctx.lineTo(86, 58);
    ctx.lineTo(166, 58);
    ctx.lineTo(208, 90);
    ctx.lineTo(222, 134);
    ctx.closePath();
    ctx.fill();
    // SUV cabin glass & LED DRL headlight bar
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(72, 66, 84, 24);
    ctx.fillStyle = '#f0f9ff';
    ctx.fillRect(194, 96, 24, 9);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(66, 136, 19, 0, Math.PI * 2);
    ctx.arc(174, 136, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(66, 136, 9, 0, Math.PI * 2);
    ctx.arc(174, 136, 9, 0, Math.PI * 2);
    ctx.fill();
    // BAIC T1 branding on right (Photo 1!)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 18px Arial, sans-serif';
    ctx.fillText('BAIC', 238, 44);
    ctx.font = '900 48px Arial Black, Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('T1', 238, 92);
    ctx.font = '800 15px Arial, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('GET INSPIRED', 238, 122);
    // Clean white bottom footer strip
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, h - 28, w, 28);
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = '800 13px Arial, sans-serif';
    ctx.fillText('BAIC BANDUNG · SIMPANG DAGO · 0811-2200-888', w * 0.5, h - 9);
  });

  // 10. White `DI SEWAKAN 10 X 5` corner sign (Photo 1)
  const disewakanTile = signAtlas.addTile(320, 112, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 30px Arial Black, Arial, sans-serif';
    ctx.fillText('DI SEWAKAN 10 X 5', w * 0.5, 48);
    ctx.font = '800 22px Arial, sans-serif';
    ctx.fillStyle = '#1d4ed8';
    ctx.fillText('0811-2334-704', w * 0.5, 86);
  });

  // 11. Green/white `RW 12` Bandung neighborhood sign (Photos 2 & 6)
  const rw12Tile = signAtlas.addTile(256, 80, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#15803d';
    ctx.textAlign = 'center';
    ctx.font = '900 34px Arial Black, Arial, sans-serif';
    ctx.fillText('RW 12', w * 0.5, 52);
  });

  // 12. `Teh Lisu Geboy` NW ruko banner (Photos 5 & 6)
  const tehLisuTile = signAtlas.addTile(320, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#fde047');
    g.addColorStop(1, '#f59e0b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#b91c1c';
    ctx.font = 'italic 900 36px Georgia, serif';
    ctx.fillText('Teh Lisu Geboy', w * 0.5, 56);
    ctx.fillStyle = '#1e293b';
    ctx.font = '800 18px Arial, sans-serif';
    ctx.fillText('ES TEH SEGAR · SIMPANG DAGO', w * 0.5, 98);
  });

  // 13. `MARTABAK & PUTU` NW ruko green/yellow fascia (Photo 5)
  const putuShopTile = signAtlas.addTile(320, 112, (ctx, w, h) => {
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.font = '900 28px Arial Black, Arial, sans-serif';
    ctx.fillText('MARTABAK & PUTU', w * 0.5, 52);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 16px Arial, sans-serif';
    ctx.fillText('KUE TRADISIONAL JL. DAGO', w * 0.5, 86);
  });

  // 14. Red McDonald's `DISKON 100RB` street promo board near NE corner (Photo 6)
  const mcdPromoTile = signAtlas.addTile(224, 160, (ctx, w, h) => {
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fef2f2';
    ctx.fillRect(10, 10, w - 20, 42);
    ctx.fillStyle = '#be123c';
    ctx.textAlign = 'center';
    ctx.font = '900 18px Arial, sans-serif';
    ctx.fillText('PROMO BANK VISA', w * 0.5, 37);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 22px Arial Black, Arial, sans-serif';
    ctx.fillText('DISKON', w * 0.5, 82);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 36px Arial Black, Arial, sans-serif';
    ctx.fillText('100RB', w * 0.5, 118);
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText("McDonald's SIMPANG DAGO", w * 0.5, 146);
  });

  // 15. Dark brown `McCafé` fascia script sign for McDonald's pavilion (Photo 6)
  const mcdCafeSignTile = signAtlas.addTile(256, 80, (ctx, w, h) => {
    ctx.fillStyle = '#3b2419';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic 900 38px Georgia, serif';
    ctx.fillText('McCafé', w * 0.5, 54);
  });

  // 16. `Indomaret Fresh` fascia sign before Gapura Jl. Dago (Photo 4)
  const indomaretFreshTile = signAtlas.addTile(320, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    // Iconic Red / Blue / Yellow top stripes
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, 18);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 18, w, 14);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 32, w, 10);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'italic 900 36px Arial Black, Arial, sans-serif';
    ctx.fillText('Indomaret', w * 0.5, 80);
    ctx.fillStyle = '#15803d';
    ctx.font = 'italic 800 26px Georgia, serif';
    ctx.fillText('Fresh', w * 0.5, 112);
  });

  // 17. Blue `DRIVE THRU` arrow sign at Indomaret Fresh (Photo 4)
  const driveThruBlueTile = signAtlas.addTile(160, 160, (ctx, w, h) => {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = '900 26px Arial Black, Arial, sans-serif';
    ctx.fillText('DRIVE', w * 0.5, 58);
    ctx.fillText('THRU', w * 0.5, 92);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.fillText('↙', w * 0.5, 134);
  });

  // 18. Indonesian Traffic Signs: Pedestrian Crosswalk, Bike Lane & No-Stopping (Photos 1, 2, 3, 6)
  const pedCrossSignTile = signAtlas.addTile(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    // White triangle + walking person silhouette
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 22);
    ctx.lineTo(w - 20, h - 22);
    ctx.lineTo(20, h - 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(w * 0.5, 54, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(w * 0.5 - 5, 62, 10, 22);
    ctx.fillRect(w * 0.5 - 12, 84, 8, 16);
    ctx.fillRect(w * 0.5 + 4, 84, 8, 16);
  });

  const noStopSignTile = signAtlas.addTile(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = '900 58px Arial Black, Arial, sans-serif';
    ctx.fillText('S', w * 0.5, h * 0.5 + 21);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(26, 26);
    ctx.lineTo(w - 26, h - 26);
    ctx.stroke();
  });

  const addSignPlane = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    tile: SignAtlasTile,
    rotY = 0
  ): THREE.Mesh => {
    const mesh = signAtlas.createSignMesh(w, h, tile, trackGeo);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  const posGaturTile = signAtlas.addTile(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#214e86';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f1d272';
    ctx.font = 'bold 31px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('POS GATUR', w / 2, 40);
    ctx.fillStyle = '#f2f1e8';
    ctx.font = 'bold 23px Arial';
    ctx.fillText('SIMPANG DAGO', w / 2, 73);
  });

  // Reusable tropical shade tree & Royal Palm helpers
  const sharedCrownGeo = trackGeo(new THREE.DodecahedronGeometry(1.0, 1));
  const sharedPotGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 8));

  const addTropicalTree = (
    parent: THREE.Object3D,
    x: number,
    z: number,
    height: number,
    crownR: number,
    castShadow = true
  ) => {
    const trunkH = height * 0.55;
    addCyl(parent, 0.16, 0.26, trunkH, 8, x, sidewalkY + trunkH * 0.5, z, trunkBarkMat, castShadow);
    const puffs: Array<[number, number, number, number, THREE.Material]> = [
      [0, height * 0.72, 0, crownR, foliageDarkMat],
      [crownR * 0.42, height * 0.76, crownR * 0.26, crownR * 0.72, foliageLightMat],
      [-crownR * 0.38, height * 0.68, -crownR * 0.24, crownR * 0.74, foliageDarkMat],
      [0, height * 0.88, 0, crownR * 0.65, foliageLightMat],
    ];
    for (const [ox, oy, oz, r, mat] of puffs) {
      const m = new THREE.Mesh(sharedCrownGeo, mat);
      m.position.set(x + ox, sidewalkY + oy, z + oz);
      m.scale.set(r, r * 0.74, r);
      m.castShadow = castShadow && oy > height * 0.75;
      m.receiveShadow = true;
      parent.add(m);
    }
  };

  const addRoyalPalm = (parent: THREE.Object3D, x: number, z: number, height: number, castShadow = false) => {
    // Slender ringed grey-brown Royal Palm trunk
    addCyl(parent, 0.15, 0.24, height * 0.82, 8, x, sidewalkY + height * 0.41, z, trunkBarkMat, castShadow);
    // Green crownshaft
    addCyl(parent, 0.17, 0.16, height * 0.16, 8, x, sidewalkY + height * 0.88, z, foliageLightMat, false);
    // 6 arching palm fronds
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + hash2(x, z) * 0.6;
      const frond = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.08, 2.5)), i % 2 === 0 ? foliageLightMat : foliageDarkMat);
      frond.position.set(x + Math.sin(a) * 1.15, sidewalkY + height * 0.94, z + Math.cos(a) * 1.15);
      frond.rotation.set(0.32, a, 0, 'YXZ');
      parent.add(frond);
    }
  };

  // Tall columnar Cemara / Bandung Cypress trees lining Jl. Ir. H. Juanda toward Gapura (Photos 2, 3, 4, 7)
  const addCemaraTree = (parent: THREE.Object3D, x: number, z: number, height: number, castShadow = false) => {
    const trunkH = height * 0.76;
    addCyl(parent, 0.10, 0.27, trunkH + 0.25, 7, x, sidewalkY + (trunkH - 0.25) * 0.5, z, trunkBarkMat, castShadow);
    const tiers = 7;
    for (let t = 0; t < tiers; t += 1) {
      const frac = t / (tiers - 1);
      const cy = sidewalkY + height * (0.38 + frac * 0.54);
      const radius = (1.72 - frac * 1.36) * (height / 13.5);
      for (let side = 0; side < 3; side += 1) {
        const angle = side * Math.PI * 2 / 3 + t * 1.7 + hash2(x, z);
        const crown = new THREE.Mesh(sharedCrownGeo, side === 0 ? foliageLightMat : foliageDarkMat);
        crown.position.set(x + Math.cos(angle) * radius * 0.48, cy + side * radius * 0.13,
          z + Math.sin(angle) * radius * 0.48);
        crown.scale.set(radius * 0.82, Math.max(0.65, radius * 1.12), radius * 0.76);
        crown.castShadow = castShadow;
        crown.receiveShadow = true;
        parent.add(crown);
      }
    }
  };

  // =========================================================================
  // ROAD SEGMENT BASES FROM BANDUNG_NODES (SINGLE SOURCE OF TRUTH)
  // =========================================================================
  const SD = BANDUNG_NODES.SIMPANG_DAGO; // (42.0, 126.0)
  const duNorthIn = computeBasis(SD.x, SD.z, BANDUNG_NODES.DU_CURVE_N2.x, BANDUNG_NODES.DU_CURVE_N2.z);
  const juandaSouth = computeBasis(SD.x, SD.z, BANDUNG_NODES.JUANDA_KAMPUS.x, BANDUNG_NODES.JUANDA_KAMPUS.z);
  const juandaNorth = computeBasis(SD.x, SD.z, BANDUNG_NODES.JUANDA_NORTH_END.x, BANDUNG_NODES.JUANDA_NORTH_END.z);
  const westBend = BANDUNG_NODES.SILIWANGI_BEND;
  const siliwangi = computeBasis(SD.x, SD.z, westBend.x, westBend.z);

  // =========================================================================
  // 1. EAST / NE QUADRANT: DAGO SUITES 16-STORY TOWER + McDONALD'S + NE VIDEOTRON + RASA GARPIT
  // =========================================================================
  const neGroup = new THREE.Group();
  neGroup.name = 'SimpangDagoEastNEQuadrant';
  group.add(neGroup);

  // --- 1A. 16-Story Cream-Beige High-Rise Apartment Tower (Dago Suites / Beverly Dago) ---
  const towerGroup = new THREE.Group();
  towerGroup.name = 'DagoSuitesHighRiseTower';
  towerGroup.position.set(SIMPANG_DAGO_TOWER.x, sidewalkY, SIMPANG_DAGO_TOWER.z);
  neGroup.add(towerGroup);

  // Ground-floor commercial podium (16m x 5.2m x 28m)
  addBox(towerGroup, 16.0, 5.2, 28.0, 0, 2.6, 0, creamConcreteMat, true);
  addBox(towerGroup, 0.25, 4.0, 25.0, -7.95, 2.2, 0, darkGlassMat);
  // Main 16-story tower slab (14.6m deep along X, 38.8m high, 24.4m wide along Z)
  addBox(towerGroup, 14.6, 38.8, 24.4, 0.4, 5.2 + 19.4, 0, towerFacadeMat, true);
  // Warm brown/terracotta vertical accent shafts on West facade (Photos 1 & 2)
  for (const sz of [-5.8, -1.8, 2.6, 6.8]) {
    addBox(towerGroup, 0.55, 38.6, 1.35, -6.95, 5.2 + 19.3, sz, terracottaShaftMat);
  }
  // Vertical cream architectural pilasters framing corners
  for (const [px, pz] of [
    [-6.9, -12.1],
    [-6.9, 12.1],
    [7.6, -12.1],
    [7.6, 12.1],
  ]) {
    addBox(towerGroup, 1.1, 39.2, 1.1, px, 5.2 + 19.6, pz, creamConcreteMat);
  }
  // Stepped upper penthouse glass crown (y = 44.0 .. 48.2m, Photos 1 & 2)
  addBox(towerGroup, 11.4, 4.2, 19.6, 0.6, 46.1, -1.2, darkGlassMat, true);
  addBox(towerGroup, 12.2, 0.85, 20.4, 0.6, 48.4, -1.2, creamConcreteMat);
  // Recessed rows of balconies and a taller end bay give the tower its stepped profile.
  for (let floor = 0; floor < 13; floor += 1) {
    const y = 6.45 + floor * 2.85;
    for (const z of [-5.2, -0.2, 4.8, 9.0]) {
      addBox(towerGroup, 0.09, 1.96, 2.65, -6.96, y + 0.84, z, darkGlassMat);
      addBox(towerGroup, 1.58, 0.26, 3.25, -7.33, y - 0.19, z, creamConcreteMat);
      addBox(towerGroup, 0.12, 0.59, 3.1, -8.05, y + 0.22, z, creamConcreteMat);
    }
  }
  addBox(towerGroup, 7.8, 5.2, 5.1, -2.25, 48.1, -8.35, creamConcreteMat, true);
  addBox(towerGroup, 0.10, 3.5, 2.6, -6.18, 48.12, -8.35, darkGlassMat);
  // Twin dramatic angled/triangular roof-crown fins on top-left peak (Photo 1 signature!)
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(3.8, 0);
  finShape.lineTo(0.8, 5.4);
  finShape.lineTo(0, 5.4);
  finShape.closePath();
  const finGeo = trackGeo(new THREE.ExtrudeGeometry(finShape, { depth: 0.72, bevelEnabled: false }));
  for (const fz of [-9.4, -6.8]) {
    const fin = new THREE.Mesh(finGeo, creamConcreteMat);
    fin.position.set(-4.2, 48.4, fz);
    fin.castShadow = true;
    fin.receiveShadow = true;
    towerGroup.add(fin);
  }
  // Curved tiered balconies cascading down the South/left flank (z = -12.2, Photo 1!)
  const curvedBalconyGeo = trackGeo(new THREE.CylinderGeometry(3.8, 3.8, 0.55, 12, 1, false, Math.PI, Math.PI));
  const curvedBalconyGlassGeo = trackGeo(new THREE.CylinderGeometry(3.45, 3.45, 2.3, 12, 1, false, Math.PI, Math.PI));
  for (let floor = 0; floor < 7; floor += 1) {
    const by = 8.4 + floor * 5.1;
    const slab = new THREE.Mesh(curvedBalconyGeo, creamConcreteMat);
    slab.position.set(-1.2, by, -12.1);
    slab.rotation.y = -Math.PI * 0.5;
    slab.castShadow = floor === 6;
    slab.receiveShadow = true;
    towerGroup.add(slab);
    const gl = new THREE.Mesh(curvedBalconyGlassGeo, darkGlassMat);
    gl.position.set(-1.2, by + 1.35, -12.1);
    gl.rotation.y = -Math.PI * 0.5;
    towerGroup.add(gl);
  }

  // Keep the street mouth and the driveway behind the restaurant clear.
  for (const [i, [x, z, height]] of SIMPANG_DAGO_TREES.entries()) {
    if (i < 4) addRoyalPalm(neGroup, x, z, height, false);
    else addTropicalTree(neGroup, x, z, height, height * 0.36);
  }

  // McDonald's forecourt and short bays beside the driveway.
  addBox(neGroup, 16.8, 0.18, 21, 60.1, roadY - 0.085, 148.8, weatheredConcreteMat);
  for (let i = 0; i < 6; i++) {
    addBox(neGroup, 0.09, 0.01, 4.2, 55 + i * 2.5, roadY + 0.018, 140.4, roadPaintWhiteMat);
  }

  // McDonald's sits on the north corner of the open Siliwangi arm.
  const mcdGroup = new THREE.Group();
  mcdGroup.name = 'McDonaldsSimpangDago';
  mcdGroup.position.set(SIMPANG_DAGO_MCDONALDS.x, sidewalkY, SIMPANG_DAGO_MCDONALDS.z);
  neGroup.add(mcdGroup);

  const { minX, maxX, minZ, maxZ, surfaceOffset } = SIMPANG_DAGO_MCD_ACCESS;
  const access = addBox(neGroup, maxX - minX, 0.18, maxZ - minZ, (minX + maxX) / 2,
    roadY + surfaceOffset - 0.09, (minZ + maxZ) / 2, weatheredConcreteMat);
  access.name = 'McDonaldsSideAccess';

  // Dark volcanic-stone retaining terrace & elevated patio (11.2m x 1.2m x 14.4m) + black-white curb blocks
  addBox(mcdGroup, 11.2, 1.2, 14.4, 0, 0.6, 0, darkStoneMat, true);
  for (let i = 0; i < 12; i += 1) {
    addBox(
      mcdGroup,
      0.24,
      0.22,
      1.15,
      -5.72,
      0.11,
      -6.4 + i * 1.16,
      i % 2 === 0 ? darkCharcoalMat : weatheredWhiteMat
    );
  }
  // Manicured green shrub hedge lining top of dark stone retaining terrace (Photo 6!)
  for (let hz = -6.0; hz <= 6.0; hz += 1.5) {
    const shrub = new THREE.Mesh(sharedCrownGeo, hz % 3 === 0 ? foliageLightMat : foliageDarkMat);
    shrub.position.set(-5.05, 1.48, hz);
    shrub.scale.set(0.55, 0.42, 0.72);
    mcdGroup.add(shrub);
  }
  // Dark metal perimeter terrace fence posts along West frontage
  for (let fz = -6.4; fz <= 6.4; fz += 1.6) {
    addBox(mcdGroup, 0.08, 1.15, 0.08, -5.45, 1.75, fz, darkCharcoalMat);
  }
  addBox(mcdGroup, 0.08, 0.08, 13.0, -5.45, 2.3, 0, darkCharcoalMat);
  // Sleek 2-story dark-charcoal & glass curved-corner restaurant pavilion (Photo 6!)
  addBox(mcdGroup, 8.6, 5.4, 11.4, 0.8, 1.2 + 2.7, 0, darkCharcoalMat, true);
  // Curved semi-cylindrical glass & steel corner bay facing Simpang Dago (-X, Photo 6)
  const mcdCurvedGlass = addCyl(mcdGroup, 3.6, 3.6, 4.6, 14, -2.1, 1.2 + 2.35, -0.4, darkGlassMat, true);
  mcdCurvedGlass.scale.set(0.72, 1, 1.25);
  // Curved white mid-level & roof fascia bands wrapping pavilion (Photo 6!)
  const mcdCurvedCanopy = addCyl(mcdGroup, 4.15, 4.15, 0.34, 14, -2.1, 1.2 + 2.95, -0.4, weatheredWhiteMat);
  mcdCurvedCanopy.scale.set(0.75, 1, 1.28);
  const mcdCurvedRoof = addCyl(mcdGroup, 4.35, 4.35, 0.52, 14, -2.1, 1.2 + 5.15, -0.4, darkCharcoalMat, true);
  mcdCurvedRoof.scale.set(0.88, 1, 1.32);
  mcdCurvedRoof.position.y = 6.86;
  // Floor-to-ceiling tinted glass dining frontage + warm interior soffit glow
  addBox(mcdGroup, 0.16, 3.6, 9.8, -3.52, 1.2 + 1.85, 0, darkGlassMat);
  addBox(mcdGroup, 0.4, 0.1, 9.2, -3.1, 1.2 + 3.45, 0, warmLampGlowMat);
  // Signature crimson vertical accent column on North/right flank of pavilion (Photo 6!)
  addBox(mcdGroup, 1.4, 5.2, 1.9, -2.8, 1.2 + 2.6, 5.15, mcdRedMat, true);
  // Cantilevered dark-charcoal roof overhang + white fascia + `McCafé` script sign (Photo 6!)
  addBox(mcdGroup, 10.2, 0.68, 12.6, 0.2, 1.2 + 5.35, 0, darkCharcoalMat, true);
  addBox(mcdGroup, 0.2, 0.26, 12.65, -4.92, 1.2 + 3.05, 0, weatheredWhiteMat);
  addSignPlane(mcdGroup, 2.8, 0.88, -5.05, 1.2 + 3.65, -3.4, mcdCafeSignTile, -Math.PI / 2);
  addSignPlane(mcdGroup, 3.2, 1.12, -5.05, 1.2 + 5.35, 0.6, mcdRedSignTile, -Math.PI / 2);
  // Blue pedestrian crossing sign on pole right in front of McDonald's corner (Photo 6!)
  addCyl(mcdGroup, 0.04, 0.045, 3.0, 8, -6.15, 1.5, -1.8, galvSteelMat);
  addSignPlane(mcdGroup, 0.68, 0.68, -6.22, 2.75, -1.8, pedCrossSignTile, -Math.PI / 2);

  // --- 1C. Iconic Towering Golden Arches `M` + `McDonald's` + `DRIVE THRU` Pylon (h = 16.5m) ---
  // Positioned at (56.5, 139.0) — strictly 17.43m East of Juanda North centerline!
  const pylonGroup = new THREE.Group();
  pylonGroup.name = 'McDonaldsGoldenArchesPylon';
  pylonGroup.position.set(56.5, sidewalkY, 139.0);
  pylonGroup.rotation.y = -0.22; // Angled slightly toward Simpang Dago center
  neGroup.add(pylonGroup);

  // Concrete pedestal + tall dark-charcoal steel mast (y = 0 .. 12.2m)
  addBox(pylonGroup, 0.95, 0.8, 0.95, 0, 0.4, 0, weatheredConcreteMat);
  addCyl(pylonGroup, 0.2, 0.28, 11.6, 10, 0, 6.4, 0, darkCharcoalMat, true);
  // Dark `DRIVE THRU` sign box (y = 11.4m)
  addBox(pylonGroup, 0.42, 0.82, 2.75, 0, 11.4, 0, darkCharcoalMat, true);
  addSignPlane(pylonGroup, 2.68, 0.74, -0.22, 11.4, 0, mcdDriveThruTile, -Math.PI / 2);
  addSignPlane(pylonGroup, 2.68, 0.74, 0.22, 11.4, 0, mcdDriveThruTile, Math.PI / 2);
  // Red `McDonald's` sign box (y = 12.75m)
  addBox(pylonGroup, 0.48, 1.38, 3.15, 0, 12.75, 0, mcdRedMat, true);
  addSignPlane(pylonGroup, 3.05, 1.28, -0.25, 12.75, 0, mcdRedSignTile, -Math.PI / 2);
  addSignPlane(pylonGroup, 3.05, 1.28, 0.25, 12.75, 0, mcdRedSignTile, Math.PI / 2);
  // Sculpted 3D Golden Arches `M` crowning the top (y = 13.45 .. 16.5m)
  const buildArchCurve = (zOffset: number) =>
    new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 13.45, zOffset - 0.68),
      new THREE.Vector3(0, 19.1, zOffset),
      new THREE.Vector3(0, 13.45, zOffset + 0.68)
    );
  const archLeftMesh = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(buildArchCurve(-0.62), 18, 0.16, 8, false)),
    mcdYellowMat
  );
  archLeftMesh.castShadow = true;
  pylonGroup.add(archLeftMesh);
  const archRightMesh = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(buildArchCurve(0.62), 18, 0.16, 8, false)),
    mcdYellowMat
  );
  archRightMesh.castShadow = true;
  pylonGroup.add(archRightMesh);

  // --- 1D. NE Corner Black-Pedestal LED Videotron (6.2m x 3.6m) at (53.5, 137.5) ---
  const neVideoGroup = new THREE.Group();
  neVideoGroup.name = 'NECornerLEDVideotron';
  neVideoGroup.position.set(53.5, sidewalkY, 137.5);
  neVideoGroup.rotation.y = -Math.PI * 0.62; // Faces West/SW into Simpang Dago
  neGroup.add(neVideoGroup);

  addBox(neVideoGroup, 1.35, 1.15, 0.85, 0, 0.575, 0, weatheredConcreteMat, true);
  addBox(neVideoGroup, 1.15, 3.45, 0.68, 0, 1.15 + 1.725, 0, darkCharcoalMat, true);
  addBox(neVideoGroup, 6.2, 3.6, 0.48, 0, 6.25, 0, darkCharcoalMat, true);
  addSignPlane(neVideoGroup, 5.92, 3.32, 0, 6.25, 0.25, neVideotronTile, 0);

  // Red McDonald's street promo board tucked behind NE corner (x = 52.8, z = 144.2, d_juandaN = 15.2m)
  const promoGroup = new THREE.Group();
  promoGroup.position.set(52.8, sidewalkY, 144.2);
  promoGroup.rotation.y = -Math.PI * 0.78;
  neGroup.add(promoGroup);
  addBox(promoGroup, 2.2, 1.8, 0.18, 0, 1.35, 0, mcdRedMat);
  addSignPlane(promoGroup, 2.12, 1.7, 0, 1.35, 0.1, mcdPromoTile, 0);
  addCyl(promoGroup, 0.06, 0.06, 0.9, 6, -0.7, 0.45, 0, darkCharcoalMat);
  addCyl(promoGroup, 0.06, 0.06, 0.9, 6, 0.7, 0.45, 0, darkCharcoalMat);

  // --- 1E. Tall `RASA GARPIT · 16.000` Vertical Billboard at (46.5, 154.0) ---
  // Distance to Juanda North centerline = 11.76m (>= 9.5m!)
  const garpitGroup = new THREE.Group();
  garpitGroup.name = 'RasaGarpitBillboard';
  garpitGroup.position.set(46.5, sidewalkY, 154.0);
  garpitGroup.rotation.y = Math.PI - 0.22; // Faces South toward Simpang Dago
  neGroup.add(garpitGroup);

  addBox(garpitGroup, 0.85, 0.65, 0.85, 0, 0.325, 0, weatheredConcreteMat);
  addCyl(garpitGroup, 0.22, 0.26, 6.4, 10, 0, 3.2, 0, galvSteelMat, true);
  addBox(garpitGroup, 3.2, 5.4, 0.38, 0, 8.9, 0, darkCharcoalMat, true);
  addSignPlane(garpitGroup, 3.04, 5.2, 0, 8.9, 0.2, rasaGarpitTile, 0);
  addTropicalTree(neGroup, 53.2, 149.5, 9.2, 3.1, true);

  // =========================================================================
  // 2. SE QUADRANT: 2-STORY `TOMORO COFFEE` GLASS CURTAIN-WALL CORNER PAVILION
  // Aligned to `ir-h-juanda` South: s = 20..36m, offset_east = 10.5..20.5m
  // (World center x ≈ 65.36, z ≈ 104.13; front glass strictly >= 10.5m from centerline)
  // =========================================================================
  const seGroup = new THREE.Group();
  seGroup.name = 'SimpangDagoSEQuadrantTomoroCoffee';
  // Local frame: +Z runs along Juanda South, +X runs East (away from road)
  // Note: for juandaSouth, right-hand normal (+tz, -tx) = (-0.9516, -0.3074) points West;
  // so East normal is (-rx, -rz) = (+0.9516, +0.3074).
  const juandaEastX = -juandaSouth.rx;
  const juandaEastZ = -juandaSouth.rz;
  const tomoroS = 28.0;
  const tomoroOffEast = 15.5;
  seGroup.position.set(
    SD.x + juandaSouth.tx * tomoroS + juandaEastX * tomoroOffEast,
    sidewalkY,
    SD.z + juandaSouth.tz * tomoroS + juandaEastZ * tomoroOffEast
  );
  // Align local +Z with juandaSouth tangent, local +X with juandaEast (-rx, -rz)
  // In Three.js rotation.y = theta: local +Z -> (sin(theta), cos(theta)), local +X -> (cos(theta), -sin(theta)).
  // Here sin(theta) = tx = +0.3074, cos(theta) = tz = -0.9516 => local +X = (-0.9516, -0.3074) = West!
  // So local -X points East (+juandaEast) and local +X points West (toward road)!
  seGroup.rotation.y = juandaSouth.rotY;
  group.add(seGroup);

  // Main 3-story recessed dark-tinted glass curtain-wall mass (9.6m deep X, 10.6m high, 15.6m wide Z, Photos 2, 5, 7)
  // Front glass faces local +X (West toward Jl. Ir. H. Juanda) and local -Z (North toward Simpang Dago)
  addBox(seGroup, 9.6, 10.4, 15.6, -0.2, 5.2, 0, darkGlassMat, true);
  // Concrete structural ground plinth & rooftop slab
  addBox(seGroup, 10.4, 0.38, 16.4, 0, 0.19, 0, weatheredConcreteMat);
  addBox(seGroup, 10.35, 0.45, 16.35, 0, 10.55, 0, darkCharcoalMat);
  // Iconic WHITE CONCRETE OUTER PORTAL FRAME wrapping L1-L3 (Photos 2, 5, 7!)
  for (const pz of [-8.0, -2.6, 2.8, 8.0]) {
    addBox(seGroup, 0.56, 10.6, 0.56, 5.08, 5.3, pz, weatheredWhiteMat, true);
  }
  for (const px of [-4.8, 0.2, 5.08]) {
    addBox(seGroup, 0.56, 10.6, 0.56, px, 5.3, -8.0, weatheredWhiteMat, true);
  }
  // White horizontal concrete portal beams at L2 (y=4.85m) and L3 roof (y=10.35m)
  addBox(seGroup, 0.62, 0.58, 16.56, 5.08, 4.85, 0, weatheredWhiteMat, true);
  addBox(seGroup, 0.62, 0.58, 16.56, 5.08, 10.35, 0, weatheredWhiteMat, true);
  addBox(seGroup, 10.45, 0.58, 0.62, 0.14, 4.85, -8.0, weatheredWhiteMat, true);
  addBox(seGroup, 10.45, 0.58, 0.62, 0.14, 10.35, -8.0, weatheredWhiteMat, true);
  // Exposed dark-charcoal steel grid & diagonal X-bracing exoskeleton over L2-L3 glass (Photos 2 & 5!)
  for (let mz = -7.5; mz <= 7.5; mz += 1.875) {
    addBox(seGroup, 0.09, 5.4, 0.09, 4.78, 7.6, mz, darkCharcoalMat);
  }
  for (const my of [6.3, 7.8, 9.2]) {
    addBox(seGroup, 0.09, 0.09, 15.8, 4.78, my, 0, darkCharcoalMat);
    addBox(seGroup, 9.8, 0.09, 0.09, -0.1, my, -7.82, darkCharcoalMat);
  }
  for (const bz of [-5.3, 0.1, 5.4]) {
    addBeam(
      seGroup,
      new THREE.Vector3(4.82, 5.15, bz - 2.4),
      new THREE.Vector3(4.82, 10.05, bz + 2.4),
      0.065,
      darkCharcoalMat
    );
    addBeam(
      seGroup,
      new THREE.Vector3(4.82, 10.05, bz - 2.4),
      new THREE.Vector3(4.82, 5.15, bz + 2.4),
      0.065,
      darkCharcoalMat
    );
  }
  // Warm interior glow bands behind ground & 2nd floor glass
  addBox(seGroup, 0.25, 0.14, 14.6, 4.45, 3.25, 0, warmLampGlowMat);
  addBox(seGroup, 0.25, 0.14, 14.6, 4.45, 7.55, 0, warmLampGlowMat);
  // Recessed warm orange `TOMORO COFFEE` fascia band inside L2 portal (Photos 5 & 7!)
  addBox(seGroup, 9.95, 0.82, 15.85, -0.05, 4.15, 0, tomoroOrangeMat, true);
  addSignPlane(seGroup, 7.2, 0.74, 4.94, 4.15, -2.2, tomoroFasciaTile, Math.PI / 2);
  addSignPlane(seGroup, 6.2, 0.74, 1.0, 4.15, -7.95, tomoroFasciaTile, Math.PI);

  // Corner steel upper billboard truss frame on NW roof corner (Photo 7 signature!)
  const frameX = 4.65;
  const frameZ = -7.6;
  addBox(seGroup, 0.12, 4.6, 0.12, frameX, 8.2, frameZ, galvSteelMat);
  addBox(seGroup, 0.12, 4.6, 0.12, frameX, 8.2, frameZ + 4.4, galvSteelMat);
  addBox(seGroup, 0.12, 0.12, 4.5, frameX, 10.45, frameZ + 2.2, galvSteelMat);
  addBox(seGroup, 0.12, 0.12, 4.5, frameX, 6.45, frameZ + 2.2, galvSteelMat);
  addBeam(
    seGroup,
    new THREE.Vector3(frameX, 6.45, frameZ),
    new THREE.Vector3(frameX, 10.45, frameZ + 4.4),
    0.07,
    galvSteelMat
  );

  // Ground-floor wraparound `SIDO MUNCUL NATURAL CALCI BONE` billboard + low green planter + black-white curb (Photos 2, 5, 7!)
  addBox(seGroup, 0.28, 2.05, 11.4, 5.42, 2.35, -2.1, weatheredWhiteMat);
  addSignPlane(seGroup, 11.1, 1.92, 5.58, 2.35, -2.1, tomoroNoticeTile, Math.PI / 2);
  addBox(seGroup, 7.4, 2.05, 0.28, 1.6, 2.35, -8.22, weatheredWhiteMat);
  addSignPlane(seGroup, 7.15, 1.92, 1.6, 2.35, -8.38, tomoroNoticeTile, Math.PI);
  // Low green foliage planter strip & black-white curb along Juanda frontage (Photos 2 & 5)
  for (let pz = -7.2; pz <= 4.2; pz += 1.4) {
    const shrub = new THREE.Mesh(sharedCrownGeo, Math.abs(pz) % 2 < 1 ? foliageLightMat : foliageDarkMat);
    shrub.position.set(5.65, 0.45, pz);
    shrub.scale.set(0.45, 0.42, 0.65);
    seGroup.add(shrub);
  }
  for (let i = 0; i < 12; i += 1) {
    addBox(
      seGroup,
      0.24,
      0.2,
      1.2,
      6.12,
      0.1,
      -7.4 + i * 1.24,
      i % 2 === 0 ? darkCharcoalMat : weatheredWhiteMat
    );
  }

  // Lush tall corner shade trees flanking TOMORO COFFEE (strictly East of sidewalk, Photos 3 & 4)
  const seTreeCoords: Array<[number, number, number, number]> = [
    [16.5, 13.8, 12.2, 3.6], // Tall corner canopy North of TOMORO
    [18.8, 17.6, 10.4, 3.2],
    [39.2, 13.2, 11.4, 3.3], // South flank tall tree
    [43.5, 14.5, 10.6, 3.0],
  ];
  for (const [ts, toff, th, tr] of seTreeCoords) {
    const tx = SD.x + juandaSouth.tx * ts + juandaEastX * toff;
    const tz = SD.z + juandaSouth.tz * ts + juandaEastZ * toff;
    addTropicalTree(group, tx, tz, th, tr, true);
  }

  // =========================================================================
  // 3. SW CORNER: ICONIC BLACK-PEDESTAL LED VIDEOTRON + `BELOK KIRI LANGSUNG`
  // Positioned at (35.0, 114.5) — >10.1m from both roads, clear of Lintas tree & vans!
  // =========================================================================
  const swGroup = new THREE.Group();
  swGroup.name = 'SimpangDagoSWCornerVideotron';
  group.add(swGroup);

  const swVideo = new THREE.Group();
  swVideo.position.set(35.0, sidewalkY, 111.5);
  swVideo.rotation.y = Math.PI * 0.22; // Faces NE toward Simpang Dago & Jl. Ir. H. Juanda (Photos 3 & 6)
  swGroup.add(swVideo);

  // Weathered concrete sticker/graffiti base + dark-charcoal steel column
  addBox(swVideo, 1.25, 1.65, 0.78, 0, 0.825, 0, weatheredConcreteMat, true);
  addBox(swVideo, 1.12, 2.75, 0.64, 0, 1.65 + 1.375, 0, darkCharcoalMat, true);
  // Wide 5.8m x 3.4m LED videotron cabinet centered at y = 6.0m
  addBox(swVideo, 5.8, 3.4, 0.46, 0, 6.0, 0, darkCharcoalMat, true);
  addSignPlane(swVideo, 5.54, 3.14, 0, 6.0, 0.24, swVideotronTile, 0);

  // Blue `Belok Kiri Langsung` sign beside SW videotron at (36.6, 113.8)
  const swSignPole = new THREE.Group();
  swSignPole.position.set(36.6, sidewalkY, 113.8);
  swSignPole.rotation.y = Math.PI * 0.22;
  swGroup.add(swSignPole);
  addCyl(swSignPole, 0.045, 0.055, 3.1, 8, 0, 1.55, 0, galvSteelMat);
  addBox(swSignPole, 0.92, 0.76, 0.06, 0, 2.75, 0, darkCharcoalMat);
  addSignPlane(swSignPole, 0.86, 0.7, 0, 2.75, 0.036, belokKiriTile, 0);

  // =========================================================================
  // 4. NW CORNER: `BAIC` CORNER BILLBOARD + `DI SEWAKAN` + `RW 12` + 2-STORY RUKO
  // Strictly clear of `tubagus-ismail-east` (>= 8.95m) & `ir-h-juanda-north-cap` (>= 10.2m)!
  // =========================================================================
  const nwGroup = new THREE.Group();
  nwGroup.name = 'SimpangDagoNWCornerLandmarkAndRuko';
  group.add(nwGroup);

  // --- 4A. Towering `BAIC · GET READY TO BE SURPRISED` corner billboard at (25.0, 140.4) ---
  const baicGroup = new THREE.Group();
  baicGroup.name = 'BAICCornerBillboard';
  baicGroup.position.set(25.0, sidewalkY, 140.4);
  baicGroup.rotation.y = Math.PI * 0.82; // Faces SE toward Simpang Dago & Dipati Ukur (Photos 6 & 7)
  nwGroup.add(baicGroup);

  // Twin galvanized steel support legs + cross brace
  addCyl(baicGroup, 0.14, 0.17, 6.8, 8, -2.0, 3.4, -0.22, galvSteelMat, true);
  addCyl(baicGroup, 0.14, 0.17, 6.8, 8, 2.0, 3.4, -0.22, galvSteelMat, true);
  addBox(baicGroup, 4.4, 0.14, 0.14, 0, 4.6, -0.22, galvSteelMat);
  // Massive 7.4m x 3.8m billboard panel (y = 6.9m)
  addBox(baicGroup, 7.4, 3.8, 0.34, 0, 6.9, 0, darkCharcoalMat, true);
  addSignPlane(baicGroup, 7.18, 3.58, 0, 6.9, 0.18, baicBillboardTile, 0);
  // 5 iconic gooseneck spotlight arms extending along the top edge (Photos 6 & 7!)
  for (let i = -2; i <= 2; i += 1) {
    const sx = i * 1.48;
    addBeam(
      baicGroup,
      new THREE.Vector3(sx, 8.75, 0.1),
      new THREE.Vector3(sx, 9.65, 1.05),
      0.045,
      galvSteelMat
    );
    addBeam(
      baicGroup,
      new THREE.Vector3(sx, 9.65, 1.05),
      new THREE.Vector3(sx, 9.32, 1.48),
      0.045,
      galvSteelMat
    );
    addBox(baicGroup, 0.24, 0.12, 0.18, sx, 9.28, 1.52, darkCharcoalMat);
  }
  // White `DI SEWAKAN HUB` signboard below BAIC (y = 3.65m)
  addBox(baicGroup, 3.5, 1.2, 0.14, 0.4, 3.65, 0.08, weatheredWhiteMat);
  addSignPlane(baicGroup, 3.38, 1.1, 0.4, 3.65, 0.16, disewakanTile, 0);
  // Green `RW 12` neighborhood corner sign (y = 2.35m)
  addBox(baicGroup, 1.55, 0.52, 0.1, -2.55, 2.35, 0.35, weatheredWhiteMat);
  addSignPlane(baicGroup, 1.48, 0.46, -2.55, 2.35, 0.41, rw12Tile, 0);
  // Colorful potted sidewalk plants lining the NW corner curb (Photos 2, 6, 7)
  for (let idx = 0; idx < 7; idx += 1) {
    const p = -2.85 + idx * 0.95;
    const pot = new THREE.Mesh(sharedPotGeo, idx % 2 === 0 ? terracottaShaftMat : darkCharcoalMat);
    pot.position.set(p, 0.21, 0.95);
    baicGroup.add(pot);
    const bush = new THREE.Mesh(sharedCrownGeo, Math.abs(p) < 1.2 ? flowerRedMat : foliageLightMat);
    bush.position.set(p, 0.62, 0.95);
    bush.scale.set(0.32, 0.34, 0.32);
    baicGroup.add(bush);
  }

  // --- 4B. Classic 2-Story Weathered Jl. Dago North Ruko (`Teh Lisu Geboy`, `Putu`) ---
  // Aligned to `ir-h-juanda-north-cap` West side: s = 21.0..37.5m, off_west = 10.2..17.2m
  const juandaNorthWestX = -juandaNorth.rx; // (-0.9642, -0.2652)
  const juandaNorthWestZ = -juandaNorth.rz;
  const rukoCenterS = 29.25;
  const rukoCenterOffW = 13.7;
  const nwRukoGroup = new THREE.Group();
  nwRukoGroup.name = 'JlDagoNorthWeatheredRuko';
  nwRukoGroup.position.set(
    SD.x + juandaNorth.tx * rukoCenterS + juandaNorthWestX * rukoCenterOffW,
    sidewalkY,
    SD.z + juandaNorth.tz * rukoCenterS + juandaNorthWestZ * rukoCenterOffW
  );
  // In Three.js rotation.y = juandaNorth.rotY: local +Z = juandaNorth tangent,
  // local +X = (+tz, -tx) = (+0.9642, +0.2652) = East (facing Jl. Dago North!).
  nwRukoGroup.rotation.y = juandaNorth.rotY;
  nwGroup.add(nwRukoGroup);

  // Bay 1 (South half, z = -8.25 .. -0.25): Weathered dark-grey 2-story ruko + `Teh Lisu Geboy`
  addBox(nwRukoGroup, 7.0, 6.8, 8.0, 0, 3.4, -4.25, weatheredConcreteMat, true);
  // Recessed dark shopfront & upper timber-shutter window
  addBox(nwRukoGroup, 0.16, 2.75, 6.2, 3.46, 1.38, -4.25, darkGlassMat);
  addBox(nwRukoGroup, 0.2, 1.45, 2.2, 3.46, 4.95, -4.25, darkCharcoalMat);
  // Slanted corrugated shop awning + `Teh Lisu Geboy` banner facing East (+X)
  const awning1 = addBox(nwRukoGroup, 1.55, 0.14, 7.6, 4.1, 3.05, -4.25, galvSteelMat);
  awning1.rotation.z = -0.24;
  addSignPlane(nwRukoGroup, 4.4, 1.35, 3.62, 3.55, -4.25, tehLisuTile, Math.PI / 2);

  // Bay 2 (North half, z = -0.25 .. +8.25): White corrugated parapet ruko + `MARTABAK & PUTU`
  addBox(nwRukoGroup, 7.0, 6.4, 8.5, 0, 3.2, 4.0, weatheredWhiteMat, true);
  addBox(nwRukoGroup, 0.16, 2.75, 6.8, 3.46, 1.38, 4.0, darkGlassMat);
  const awning2 = addBox(nwRukoGroup, 1.5, 0.14, 8.0, 4.08, 3.02, 4.0, mcdRedMat);
  awning2.rotation.z = -0.22;
  addSignPlane(nwRukoGroup, 5.2, 1.2, 3.62, 3.48, 4.0, putuShopTile, Math.PI / 2);
  // Iconic rooftop cylindrical water tank silhouette (Photo 5!)
  addCyl(nwRukoGroup, 0.65, 0.65, 1.45, 10, 1.8, 7.12, 1.8, darkCharcoalMat);

  // =========================================================================
  // 5. SIMPANG DAGO INTERSECTION HARDWARE
  // =========================================================================
  const hwGroup = new THREE.Group();
  hwGroup.name = 'SimpangDagoIntersectionHardware';
  group.add(hwGroup);

  const booth = SIMPANG_DAGO_POS_GATUR;
  const posGatur = new THREE.Group();
  posGatur.name = 'PosGaturSimpangDago';
  posGatur.position.set(booth.x, sidewalkY, booth.z);
  group.add(posGatur);
  addBox(posGatur, booth.width, 3, booth.depth, 0, 1.36, 0, weatheredWhiteMat, true);
  addBox(posGatur, 3.35, 0.25, 4.75, 0, 2.94, 0, darkCharcoalMat, true);
  addBox(posGatur, 0.08, 1.03, 2.65, -1.52, 1.64, 0.44, darkGlassMat);
  addBox(posGatur, 2.15, 1.03, 0.08, 0, 1.64, 2.23, darkGlassMat);
  addSignPlane(posGatur, 2.85, 0.68, -1.55, 2.53, 0, posGaturTile, -Math.PI / 2);

  const utility = new THREE.Group();
  utility.name = 'SimpangDagoOverheadUtilities';
  hwGroup.add(utility);
  for (const { x, z, height } of SIMPANG_DAGO_UTILITY_POLES) {
    addCyl(utility, 0.10, 0.146, height + 0.22, 8, x, sidewalkY + (height - 0.22) / 2, z, galvSteelMat);
    addBox(utility, 1.38, 0.10, 0.10, x, sidewalkY + height - 0.3, z, darkCharcoalMat);
    addBox(utility, 0.44, 0.56, 0.31, x - 0.15, sidewalkY + 4.1, z, weatheredConcreteMat);
  }
  const cableRuns = [[0, 1, 5], [1, 2, 4], [2, 3, 6], [3, 0, 4], [1, 3, 3], [0, 2, 3]] as const;
  for (const [from, to, strands] of cableRuns) {
    const a = SIMPANG_DAGO_UTILITY_POLES[from];
    const b = SIMPANG_DAGO_UTILITY_POLES[to];
    for (let i = 0; i < strands; i += 1) {
      const lateral = (i - (strands - 1) * 0.5) * 0.17;
      const start = new THREE.Vector3(a.x + lateral, sidewalkY + a.height - 0.45 - i * 0.22, a.z);
      const end = new THREE.Vector3(b.x - lateral, sidewalkY + b.height - 0.72 - i * 0.19, b.z);
      const middle = start.clone().lerp(end, 0.5);
      middle.y -= 0.68 + i * 0.09;
      const curve = new THREE.CatmullRomCurve3([start, middle, end]);
      const cable = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 16, i < 2 ? 0.037 : 0.024, 5)), darkCharcoalMat);
      utility.add(cable);
    }
  }

  // Follow the actual tangents of each approach, including the skewed western arm.
  // The reverse side of an outgoing arm meets the positive side of the next arm.
  const arms: [SegmentBasis, number][] = [[siliwangi, 4.8], [juandaNorth, 7], [duNorthIn, 6.4], [juandaSouth, 7]];
  function curbEnd(b: SegmentBasis, offset: number) {
    return new THREE.Vector2(b.tx * SIMPANG_DAGO_TRIM + b.rx * offset,
      b.tz * SIMPANG_DAGO_TRIM + b.rz * offset);
  }
  for (let i = 0; i < arms.length; i++) {
    const [a, aw] = arms[i];
    const [b, bw] = arms[(i + 1) % arms.length];
    const start = curbEnd(a, -aw);
    const end = curbEnd(b, bw);
    const control = start.clone().add(end).setLength(10.4);
    const points = new THREE.QuadraticBezierCurve(start, control, end).getPoints(10);
    for (let j = 1; j < points.length; j++) {
      const prev = points[j - 1], next = points[j];
      const mid = prev.clone().lerp(next, 0.5);
      const normal = new THREE.Vector2(next.y - prev.y, prev.x - next.x).normalize();
      const yaw = Math.atan2(prev.y - next.y, next.x - prev.x);
      const length = prev.distanceTo(next);
      for (const curb of [false, true]) {
        const center = mid.clone().addScaledVector(normal, curb ? 0.08 : 0.97);
        const mat = curb ? (j % 2 ? weatheredWhiteMat : darkCharcoalMat) : weatheredConcreteMat;
        const height = sidewalkY - roadY + 0.22;
        addBox(hwGroup, length + (curb ? 0.02 : 0.25), height, curb ? 0.18 : 1.64,
          SD.x + center.x, sidewalkY - height / 2, SD.z + center.y, mat).rotation.y = yaw;
      }
    }
  }

  // --- 5A. 4-Way White Zebra Crosswalks flush on asphalt (y = roadY + 0.016) ---
  const stripeGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.012, 3.1));
  const addZebraCrosswalk = (basis: SegmentBasis, distFromCenter: number, roadWidth: number) => {
    const cwGroup = new THREE.Group();
    cwGroup.position.set(
      basis.ax + basis.tx * distFromCenter,
      roadY + 0.016,
      basis.az + basis.tz * distFromCenter
    );
    cwGroup.rotation.y = basis.rotY;
    hwGroup.add(cwGroup);

    const usableW = roadWidth - 0.85;
    const count = Math.floor(usableW / 0.83);
    const step = usableW / count;
    for (let i = 0; i < count; i += 1) {
      const lx = -usableW * 0.5 + (i + 0.5) * step;
      const stripe = new THREE.Mesh(stripeGeo, roadPaintWhiteMat);
      stripe.position.set(lx, 0, 0);
      stripe.receiveShadow = true;
      cwGroup.add(stripe);
    }
    // The stop bar belongs to the incoming lanes of the left-hand carriageway.
    addBox(cwGroup, usableW * 0.42, 0.012, 0.32, -usableW * 0.26, 0, 2.45, roadPaintWhiteMat);
  };

  addZebraCrosswalk(duNorthIn, 11.8, 12.8); // Dipati Ukur approach
  addZebraCrosswalk(juandaSouth, 12.2, 14.0); // Jl. Ir. H. Juanda South
  addZebraCrosswalk(juandaNorth, 12.2, 14.0); // Jl. Ir. H. Juanda North
  addZebraCrosswalk(siliwangi, 12.2, 9.6); // Jl. Siliwangi beside McDonald's

  // --- 5B. 3 Cantilever Traffic-Light Mast Arms (NW, NE, SE corners) ---
  // (Complementing Lintas Shuttle's existing SW corner cantilever mast arm!)
  const addCantileverSignal = (
    x: number,
    z: number,
    armDirAngleY: number,
    isGreen: boolean
  ) => {
    const sigGroup = new THREE.Group();
    sigGroup.position.set(x, sidewalkY, z);
    sigGroup.rotation.y = armDirAngleY; // local +Z points out over the road lane
    hwGroup.add(sigGroup);

    // Swept steel mast, turning into the horizontal arm above the lane.
    addCyl(sigGroup, 0.16, 0.19, 0.45, 8, 0, 0.225, 0, weatheredConcreteMat);
    addBeam(sigGroup, new THREE.Vector3(0, 0.1, 0), new THREE.Vector3(0, 4.25, 0), 0.105, galvSteelMat, true);
    const bend = new THREE.CubicBezierCurve3(new THREE.Vector3(0, 4.25, 0), new THREE.Vector3(0, 5.62, 0),
      new THREE.Vector3(0, 5.65, 0.77), new THREE.Vector3(0, 5.65, 1.45));
    const elbow = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(bend, 12, 0.085, 8)), galvSteelMat);
    sigGroup.add(elbow);
    addBeam(sigGroup, bend.v3, new THREE.Vector3(0, 5.65, 4.18), 0.071, galvSteelMat, true);
    // 3-aspect horizontal/vertical signal head suspended at z = 3.85m
    addBox(sigGroup, 0.34, 0.96, 0.32, 0, 5.2, 3.85, darkCharcoalMat, true);
    const lenses: Array<[number, THREE.Material]> = [
      [5.5, isGreen ? darkCharcoalMat : signalRedMat],
      [5.2, darkCharcoalMat],
      [4.9, isGreen ? signalGreenMat : darkCharcoalMat],
    ];
    for (const [ly, mat] of lenses) {
      // Twin-facing lenses so visible from both approaches
      const lensA = addCyl(sigGroup, 0.105, 0.105, 0.05, 10, 0.17, ly, 3.85, mat);
      lensA.rotation.z = Math.PI / 2;
      const lensB = addCyl(sigGroup, 0.105, 0.105, 0.05, 10, -0.17, ly, 3.85, mat);
      lensB.rotation.z = Math.PI / 2;
    }
  };

  // NW corner mast arm (on West sidewalk of Juanda North, s = 14.5m, off_west = 7.8m -> reaches East over lane)
  addCantileverSignal(
    SD.x + juandaNorth.tx * 14.5 + juandaNorthWestX * 7.8,
    SD.z + juandaNorth.tz * 14.5 + juandaNorthWestZ * 7.8,
    Math.atan2(juandaNorth.rx, juandaNorth.rz),
    true
  );
  // NE corner mast arm (on East sidewalk of Juanda North, s = 13.5m, off_east = 7.8m -> reaches West over lane)
  addCantileverSignal(
    SD.x + juandaNorth.tx * 13.5 + juandaNorth.rx * 7.8,
    SD.z + juandaNorth.tz * 13.5 + juandaNorth.rz * 7.8,
    Math.atan2(juandaNorthWestX, juandaNorthWestZ),
    false
  );
  // SE corner mast arm (on East sidewalk of Juanda South, s = 14.5m, off_east = 7.8m -> reaches West over lane)
  addCantileverSignal(
    SD.x + juandaSouth.tx * 14.5 + juandaEastX * 7.8,
    SD.z + juandaSouth.tz * 14.5 + juandaEastZ * 7.8,
    Math.atan2(juandaSouth.rx, juandaSouth.rz),
    true
  );

  // --- 5C. 4 Iconic Ornate Black Double-Scroll Dago Street Lamps w/ Hanging Flower Baskets ---
  // Strictly centered on narrow low median islands along Jl. Ir. H. Juanda North & South!
  const lampGlobeGeo = trackGeo(new THREE.SphereGeometry(0.22, 10, 8));
  const basketGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.16, 0.24, 8));

  const addOrnateDagoLamp = (basis: SegmentBasis, sAlong: number) => {
    const lampGroup = new THREE.Group();
    lampGroup.position.set(
      basis.ax + basis.tx * sAlong,
      roadY,
      basis.az + basis.tz * sAlong
    );
    lampGroup.rotation.y = basis.rotY; // local +Z along road, local +-X across lanes
    hwGroup.add(lampGroup);

    // Narrow low black-and-white painted concrete median plinth (0.62m wide, 0.22m high, 2.6m long)
    for (let i = 0; i < 4; i += 1) {
      addBox(
        lampGroup,
        0.62,
        0.22,
        0.65,
        0,
        0.11,
        -0.975 + i * 0.65,
        i % 2 === 0 ? darkCharcoalMat : weatheredWhiteMat
      );
    }
    // Ornate black cast-iron twin-column base & tall shaft (h = 6.2m)
    addCyl(lampGroup, 0.14, 0.22, 0.9, 8, 0, 0.67, 0, darkCharcoalMat, true);
    addCyl(lampGroup, 0.075, 0.105, 5.4, 8, 0, 3.6, 0, darkCharcoalMat, true);
    // Central finial ornament at top
    addCyl(lampGroup, 0.02, 0.08, 0.55, 6, 0, 6.55, 0, darkCharcoalMat);

    // Twin ornate double-scroll arches reaching +-1.35m laterally across the median (Photos 2, 3, 5)
    for (const side of [-1, 1]) {
      const arch = new THREE.CubicBezierCurve3(new THREE.Vector3(0, 5.62, 0), new THREE.Vector3(0, 7.68, 0),
        new THREE.Vector3(side * 1.52, 7.64, 0), new THREE.Vector3(side * 1.52, 6.21, 0));
      lampGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(arch, 18, 0.038, 6)), darkCharcoalMat));
      for (const t of [0.23, 0.38, 0.53, 0.68, 0.83]) {
        const at = arch.getPoint(t);
        const curls: THREE.Vector3[] = [];
        for (let j = 0; j <= 12; j += 1) {
          const angle = j * Math.PI / 6;
          const radius = 0.12 * (1 - j / 16);
          curls.push(new THREE.Vector3(at.x + side * Math.sin(angle) * radius,
            at.y - 0.12 + Math.cos(angle) * radius, at.z));
        }
        const scroll = new THREE.CatmullRomCurve3(curls);
        lampGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(scroll, 12, 0.013, 4)), darkCharcoalMat));
      }
      // Warm glowing heritage globe lantern
      const globe = new THREE.Mesh(lampGlobeGeo, warmLampGlowMat);
      globe.position.set(side * 1.52, 5.95, 0);
      lampGroup.add(globe);
      addCyl(lampGroup, 0.24, 0.14, 0.12, 8, side * 1.52, 6.16, 0, darkCharcoalMat);

      // Hanging flower basket at mid-height (y = 3.55m, Photo 3 red blossoms!)
      addBeam(
        lampGroup,
        new THREE.Vector3(0, 3.92, 0),
        new THREE.Vector3(side * 0.46, 3.92, 0),
        0.04,
        darkCharcoalMat
      );
      const basket = new THREE.Mesh(basketGeo, darkCharcoalMat);
      basket.position.set(side * 0.44, 3.58, 0);
      lampGroup.add(basket);
      const blossoms = new THREE.Mesh(sharedCrownGeo, flowerRedMat);
      blossoms.position.set(side * 0.44, 3.76, 0);
      blossoms.scale.set(0.28, 0.22, 0.28);
      lampGroup.add(blossoms);
    }
  };

  // 2 lamps along Jl. Ir. H. Juanda North (z ≈ 144, 156)
  const island = new THREE.Group();
  island.name = 'JuandaNorthMedian';
  island.position.set(SD.x, roadY, SD.z);
  island.rotation.y = juandaNorth.rotY;
  hwGroup.add(island);
  addBox(island, 0.68, 0.18, 32, 0, 0.09, 30, weatheredConcreteMat);
  addCyl(island, 0.34, 0.34, 0.18, 12, 0, 0.09, 14, weatheredConcreteMat);
  for (let i = 0; i < 32; i++) {
    addBox(island, 0.7, 0.04, 1, 0, 0.2, 14.5 + i, i % 2 ? weatheredWhiteMat : darkCharcoalMat);
  }
  addOrnateDagoLamp(juandaNorth, 18.5);
  addOrnateDagoLamp(juandaNorth, 31.0);
  // 3 lamps along Jl. Ir. H. Juanda South leading up to Gapura Jl. Dago (Photos 2, 3, 4)
  addOrnateDagoLamp(juandaSouth, 19.5);
  addOrnateDagoLamp(juandaSouth, 34.0);
  addOrnateDagoLamp(juandaSouth, 47.5);

  // =========================================================================
  // 6. JL. IR. H. JUANDA SOUTH CORRIDOR: WHITE TWIN-ARCH GAPURA JL. DAGO,
  //    CONTINUOUS MEDIAN, COLUMNAR CEMARA AVENUE, INDOMARET FRESH & SW ANGKOT POOL
  //    (Photos 1, 2, 3, 4, 7)
  // =========================================================================
  const juandaSouthWestX = juandaSouth.rx; // (-0.9516, -0.3074) points West
  const juandaSouthWestZ = juandaSouth.rz;

  // --- 6A. Continuous Raised Median Strip connecting Simpang Dago lamps to Gapura (s = 16..55m, Photos 2, 3, 4) ---
  const medianGroup = new THREE.Group();
  medianGroup.name = 'JuandaSouthContinuousMedian';
  medianGroup.position.set(
    SD.x + juandaSouth.tx * 36.0,
    roadY,
    SD.z + juandaSouth.tz * 36.0
  );
  medianGroup.rotation.y = juandaSouth.rotY;
  hwGroup.add(medianGroup);
  // Continuous grey paver median deck (0.64m wide) flanked by twin black-and-white curbstones (zero z-fighting!)
  addBox(medianGroup, 0.64, 0.18, 39.0, 0, 0.09, 0, weatheredConcreteMat);
  // The rounded nose runs up to the zebra crossing, beneath the first heritage lamp.
  addBox(medianGroup, 0.78, 0.16, 2.15, 0, 0.08, -20.5, weatheredConcreteMat);
  addCyl(medianGroup, 0.39, 0.39, 0.16, 14, 0, 0.08, -21.57, weatheredConcreteMat);
  for (let i = 0; i < 16; i += 1) {
    const mz = -18.2 + i * 2.42;
    const mat = i % 2 === 0 ? weatheredWhiteMat : darkCharcoalMat;
    addBox(medianGroup, 0.12, 0.19, 2.34, -0.38, 0.095, mz, mat);
    addBox(medianGroup, 0.12, 0.19, 2.34, 0.38, 0.095, mz, mat);
  }
  for (let s = -19.0, i = 0; s < 20; s += 0.7, i += 1) {
    addBox(medianGroup, 0.62, 0.009, 0.68, 0, 0.183, s, i % 3 === 0 ? terracottaShaftMat : weatheredConcreteMat);
  }

  const cycling = new THREE.Group();
  cycling.name = 'JuandaApproachCycleMarkings';
  cycling.position.set(SD.x, roadY, SD.z);
  cycling.rotation.y = juandaSouth.rotY;
  hwGroup.add(cycling);
  const cycleWheel = trackGeo(new THREE.RingGeometry(0.148, 0.174, 16).rotateX(-Math.PI / 2));
  for (const side of [-1, 1]) {
    for (let s = 16; s <= 59; s += 2.8) {
      addBox(cycling, 0.10, 0.008, 1.25, side * 5.53, 0.018, s, roadPaintWhiteMat);
    }
    for (const s of [22, 39, 52.5]) {
      const mark = new THREE.Group();
      mark.position.set(side * 6.16, 0.013, s);
      mark.rotation.y = side > 0 ? Math.PI : 0;
      cycling.add(mark);
      addBox(mark, 1.12, 0.008, 2.4, 0, 0, 0, bikePaintMat);
      for (const z of [-0.27, 0.27]) {
        const wheel = new THREE.Mesh(cycleWheel, roadPaintWhiteMat);
        wheel.position.set(0, 0.010, z);
        mark.add(wheel);
      }
      for (const [a, b] of [[[-0.13, -0.14], [0.11, 0.10]], [[0.11, 0.10], [0, 0.27]], [[-0.13, -0.14], [0, -0.27]], [[-0.13, -0.14], [0, 0.27]]]) {
        addBeam(mark, new THREE.Vector3(a[0], 0.014, a[1]), new THREE.Vector3(b[0], 0.014, b[1]), 0.022, roadPaintWhiteMat);
      }
    }
  }

  // --- 6B. Iconic White Classical Twin-Arch Gate (`Gapura Jl. Dago`) at s = 56.0m (Photos 2, 3, 4, 7!) ---
  const gapuraGroup = new THREE.Group();
  gapuraGroup.name = 'GapuraJlDagoTwinArch';
  gapuraGroup.position.set(
    SD.x + juandaSouth.tx * JUANDA_GAPURA_LAYOUT.station,
    roadY,
    SD.z + juandaSouth.tz * JUANDA_GAPURA_LAYOUT.station
  );
  gapuraGroup.rotation.y = juandaSouth.rotY;
  group.add(gapuraGroup);

  const { outerPier, pedestrianPier, vehicleSpring, vehicleCrown } = JUANDA_GAPURA_LAYOUT;
  const chamferedPier = (width: number, depth: number, height: number, x: number, base: number, cut: number, material: THREE.Material) => {
    const w = width / 2;
    const d = depth / 2;
    const profile = new THREE.Shape([
      new THREE.Vector2(-w + cut, -d), new THREE.Vector2(w - cut, -d),
      new THREE.Vector2(w, -d + cut), new THREE.Vector2(w, d - cut),
      new THREE.Vector2(w - cut, d), new THREE.Vector2(-w + cut, d),
      new THREE.Vector2(-w, d - cut), new THREE.Vector2(-w, -d + cut),
    ]);
    const geometry = trackGeo(new THREE.ExtrudeGeometry(profile, { depth: height, bevelEnabled: false }));
    geometry.rotateX(-Math.PI / 2).translate(x, base, 0);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    gapuraGroup.add(mesh);
  };

  for (const x of [-outerPier, 0, outerPier]) {
    const width = x === 0 ? 0.86 : 1.26;
    chamferedPier(width + 0.26, 1.66, 0.54, x, -0.16, 0.18, darkStoneMat);
    chamferedPier(width + 0.19, 1.49, 1.03, x, 0.38, 0.17, weatheredWhiteMat);
    chamferedPier(width + 0.22, 1.52, 0.17, x, 1.39, 0.17, creamConcreteMat);
    chamferedPier(width, 1.23, vehicleSpring - 1.52, x, 1.52, 0.12, weatheredWhiteMat);
    for (const [offset, projection] of [[-0.18, 0.19], [-0.06, 0.24], [0.06, 0.13]]) {
      chamferedPier(width + projection, 1.46, 0.12, x, vehicleSpring + offset, 0.14, creamConcreteMat);
    }
  }

  // Flat crowns with quarter-curve shoulders, stepped cornices and shallow peaked pediments.
  const addGatewayBay = (centerX: number, halfSpan: number, spring: number, crown: number, eave: number, peak: number, depth: number) => {
    const flatHalf = halfSpan * 0.47;
    const rise = crown - spring;
    const shape = new THREE.Shape();
    shape.moveTo(centerX - halfSpan, spring);
    shape.bezierCurveTo(centerX - halfSpan, spring + rise * 0.62, centerX - flatHalf - halfSpan * 0.25, crown, centerX - flatHalf, crown);
    shape.lineTo(centerX + flatHalf, crown);
    shape.bezierCurveTo(centerX + flatHalf + halfSpan * 0.25, crown, centerX + halfSpan, spring + rise * 0.62, centerX + halfSpan, spring);
    shape.lineTo(centerX + halfSpan + 0.23, spring);
    shape.lineTo(centerX + halfSpan + 0.23, eave);
    shape.lineTo(centerX, peak);
    shape.lineTo(centerX - halfSpan - 0.23, eave);
    shape.lineTo(centerX - halfSpan - 0.23, spring);
    shape.closePath();
    const body = new THREE.Mesh(trackGeo(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 18 }).translate(0, 0, -depth / 2)), weatheredWhiteMat);
    body.castShadow = true;
    body.receiveShadow = true;
    gapuraGroup.add(body);

    for (const face of [-1, 1]) {
      for (const [offset, radius] of [[0.045, 0.058], [0.20, 0.045]]) {
        const z = face * (depth / 2 + 0.033);
        const w = halfSpan + offset;
        const y = crown + offset;
        const point = (x: number, h: number) => new THREE.Vector3(centerX + x, h, z);
        const trim = new THREE.CurvePath<THREE.Vector3>();
        trim.add(new THREE.CubicBezierCurve3(point(-w, spring), point(-w, spring + rise * 0.62),
          point(-flatHalf - w * 0.25, y), point(-flatHalf, y)));
        trim.add(new THREE.LineCurve3(point(-flatHalf, y), point(flatHalf, y)));
        trim.add(new THREE.CubicBezierCurve3(point(flatHalf, y), point(flatHalf + w * 0.25, y),
          point(w, spring + rise * 0.62), point(w, spring)));
        gapuraGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(trim, 32, radius, 5)), creamConcreteMat));
      }
      for (const band of [0.05, 0.23]) {
        for (const side of [-1, 1]) {
          const z = face * (depth / 2 + 0.035);
          addBeam(gapuraGroup, new THREE.Vector3(centerX + side * (halfSpan + 0.25), eave - band, z),
            new THREE.Vector3(centerX, peak - band, z), 0.13, creamConcreteMat);
        }
      }
    }
  };

  for (const side of [-1, 1]) {
    const center = side * (outerPier / 2 + 0.05);
    addGatewayBay(center, 3.23, vehicleSpring, vehicleCrown, 8.48, 9.08, 1.12);
    addBox(gapuraGroup, 1.18, 1.05, 1.13, center, 9.12, 0, weatheredWhiteMat, true);
    for (const face of [-1, 1]) {
      const z = face * 0.605;
      addBox(gapuraGroup, 3.92, 0.27, 0.065, center, 7.95, z, creamConcreteMat);
      addBox(gapuraGroup, 3.72, 0.16, 0.07, center, 7.95, z + face * 0.028, weatheredWhiteMat);
      const shield = new THREE.Shape([
        new THREE.Vector2(-0.39, 0.38), new THREE.Vector2(0.39, 0.38),
        new THREE.Vector2(0.36, -0.17), new THREE.Vector2(0, -0.39), new THREE.Vector2(-0.36, -0.17),
      ]);
      const relief = new THREE.Mesh(trackGeo(new THREE.ExtrudeGeometry(shield, { depth: 0.07, bevelEnabled: false })), creamConcreteMat);
      relief.position.set(center, 8.96, z);
      relief.rotation.y = face === 1 ? 0 : Math.PI;
      gapuraGroup.add(relief);
      for (const y of [-0.15, -0.02, 0.11]) {
        addBox(gapuraGroup, 0.56, 0.035, 0.022, center, 8.96 + y, z + face * 0.079, weatheredWhiteMat);
      }
    }
    chamferedPier(0.68, 1.04, 0.47, side * pedestrianPier, -0.16, 0.12, darkStoneMat);
    chamferedPier(0.58, 0.91, 2.24, side * pedestrianPier, 0.31, 0.10, weatheredWhiteMat);
    addGatewayBay(side * (outerPier + pedestrianPier) / 2, 1.15, 2.55, 3.53, 3.94, 4.07, 0.8);
  }

  // --- 6C. Tall Columnar Cemara / Cypress Trees lining both sides of Jl. Ir. H. Juanda South (Photos 2, 3, 4, 7) ---
  const cemaraPlacements: Array<[number, number, number]> = [
    // [sAlongJuandaSouth, lateralOffset (+West / -East), height]
    [25.0, 10.6, 14.5],
    [35.5, 10.8, 16.0],
    [45.5, 11.2, 15.2],
    [52.0, 10.8, 13.8],
    [29.0, -11.4, 13.5],
    [42.0, -11.2, 15.8],
    [50.5, -11.4, 14.6],
  ];
  for (const [cs, coff, ch] of cemaraPlacements) {
    const cx = SD.x + juandaSouth.tx * cs + juandaSouthWestX * coff;
    const cz = SD.z + juandaSouth.tz * cs + juandaSouthWestZ * coff;
    addCemaraTree(group, cx, cz, ch, false);
  }

  // --- 6D. `Indomaret Fresh` + Blue `DRIVE THRU` Frontage on West side before Gapura (s = 44..51m, Photo 4) ---
  const indoFreshGroup = new THREE.Group();
  indoFreshGroup.name = 'IndomaretFreshBeforeGapura';
  indoFreshGroup.position.set(
    SD.x + juandaSouth.tx * 47.5 + juandaSouthWestX * 13.6,
    sidewalkY,
    SD.z + juandaSouth.tz * 47.5 + juandaSouthWestZ * 13.6
  );
  indoFreshGroup.rotation.y = juandaSouth.rotY;
  group.add(indoFreshGroup);
  // Crisp white commercial building backdrop + Indomaret Fresh pylon & fascia sign
  addBox(indoFreshGroup, 5.2, 5.2, 8.6, 1.4, 2.6, 0, weatheredWhiteMat, true);
  addBox(indoFreshGroup, 0.2, 2.6, 7.7, -1.25, 1.35, 0, darkGlassMat);
  addBox(indoFreshGroup, 0.12, 1.55, 7.6, -1.24, 3.62, 0, darkGlassMat);
  for (let z = -3.6; z <= 3.6; z += 1.2) {
    addBox(indoFreshGroup, 0.18, 4.7, 0.065, -1.35, 2.42, z, galvSteelMat);
  }
  addBox(indoFreshGroup, 0.94, 0.17, 8.66, -1.59, 2.69, 0, darkCharcoalMat);
  addBox(indoFreshGroup, 0.3, 0.49, 8.6, -1.36, 4.88, 0, terracottaShaftMat);
  const marketBand = signAtlas.addTile(192, 28, (ctx, w, h) => {
    for (const [i, color] of ['#b73332', '#194a85', '#d3ab47'].entries()) {
      ctx.fillStyle = color;
      ctx.fillRect(0, h * i / 3, w, h / 3 + 1);
    }
  });
  addSignPlane(indoFreshGroup, 8.62, 0.27, -1.53, 4.51, 0, marketBand, -Math.PI / 2);
  addCyl(indoFreshGroup, 0.14, 0.16, 6.2, 8, -2.6, 3.1, 1.8, galvSteelMat, true);
  addBox(indoFreshGroup, 0.36, 1.7, 3.4, -2.6, 5.65, 1.8, weatheredWhiteMat, true);
  addSignPlane(indoFreshGroup, 3.25, 1.56, -2.79, 5.65, 1.8, indomaretFreshTile, -Math.PI / 2);
  addSignPlane(indoFreshGroup, 3.25, 1.56, -2.41, 5.65, 1.8, indomaretFreshTile, Math.PI / 2);
  // Blue `DRIVE THRU` directional sign on sidewalk edge (Photo 4!)
  addBox(indoFreshGroup, 0.16, 1.65, 1.15, -3.15, 0.85, -3.6, darkCharcoalMat);
  addSignPlane(indoFreshGroup, 1.08, 1.08, -3.24, 1.12, -3.6, driveThruBlueTile, -Math.PI / 2);

  const campusSign = signAtlas.addTile(384, 112, (ctx, w, h) => {
    ctx.fillStyle = '#dddcd5';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#253e61';
    ctx.font = 'bold 35px Arial';
    ctx.fillText('PASCASARJANA', 54, 39);
    ctx.fillStyle = '#842c39';
    ctx.font = 'bold 19px Arial';
    ctx.fillText('• PROGRAM DOKTOR', 54, 68);
    ctx.fillText('• PROGRAM MAGISTER', 54, 93);
    ctx.fillStyle = '#d3b568';
    ctx.beginPath();
    ctx.arc(26, 56, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#253e61';
    ctx.font = 'bold 10px Arial';
    ctx.fillText('UNIKOM', 6, 60);
  });
  const campus = new THREE.Group();
  campus.name = 'UnikomPascasarjanaJuandaFrontage';
  campus.position.set(SD.x + juandaSouth.tx * 60.5 + juandaSouthWestX * 14.7, sidewalkY,
    SD.z + juandaSouth.tz * 60.5 + juandaSouthWestZ * 14.7);
  campus.rotation.y = juandaSouth.rotY;
  group.add(campus);
  addBox(campus, 6.9, 0.32, 17.1, -1.32, -0.07, 0, weatheredConcreteMat);
  addBox(campus, 6.40, 5.25, 14.8, 3.45, 2.54, -0.1, weatheredWhiteMat, true);
  addBox(campus, 0.16, 2.22, 12.8, 0.19, 1.18, -0.1, darkGlassMat);
  addBox(campus, 0.36, 0.61, 14.88, 0.13, 2.47, -0.1, galvSteelMat);
  addBox(campus, 0.15, 0.47, 14.84, 0.16, 5.05, -0.1, darkGlassMat);
  addSignPlane(campus, 9.3, 2.52, 0.16, 3.83, -0.55, campusSign, -Math.PI / 2);
  for (const z of [-6, -3, 0, 3, 6]) {
    addBox(campus, 0.14, 2.26, 0.11, 0.10, 1.18, z, galvSteelMat);
  }
  // Open paved forecourt with a security kiosk to the side of the drive.
  addBox(campus, 1.55, 2.22, 1.6, -1.85, 1.11, 7.27, weatheredWhiteMat, true);
  addBox(campus, 0.05, 0.9, 1.16, -2.65, 1.48, 7.27, darkGlassMat);
  addBox(campus, 1.93, 0.13, 1.85, -1.85, 2.26, 7.27, creamConcreteMat);

  // --- 6E. SW Corner Stone Retaining Wall, Street Signs, Blue-Tarp Stall & Parked Angkot Pool (Photos 1, 2, 3) ---
  const swPoolGroup = new THREE.Group();
  swPoolGroup.name = 'SimpangDagoSWAngkotPoolAndStall';
  swPoolGroup.position.set(
    SD.x + juandaSouth.tx * 24.5 + juandaSouthWestX * 10.6,
    sidewalkY,
    SD.z + juandaSouth.tz * 24.5 + juandaSouthWestZ * 10.6
  );
  swPoolGroup.rotation.y = juandaSouth.rotY;
  group.add(swPoolGroup);
  // Low volcanic-stone retaining wall bordering the shaded SW corner terrace (Photos 1, 2, 3)
  addBox(swPoolGroup, 0.55, 0.92, 16.0, 0.45, 0.46, 0, darkStoneMat, true);
  // Crossed-S No-Stopping traffic sign & blue pedestrian sign on sidewalk poles (Photos 1, 2, 3)
  addCyl(swPoolGroup, 0.04, 0.045, 3.4, 8, -1.65, 1.7, -5.8, galvSteelMat);
  addSignPlane(swPoolGroup, 0.64, 0.64, -1.7, 3.1, -5.8, noStopSignTile, -Math.PI / 2);
  addCyl(swPoolGroup, 0.04, 0.045, 2.9, 8, -1.65, 1.45, -7.8, galvSteelMat);
  addSignPlane(swPoolGroup, 0.68, 0.68, -1.7, 2.65, -7.8, pedCrossSignTile, -Math.PI / 2);
  // Small roadside food cart & canopy stall (Photos 1, 2, 3!)
  addBox(swPoolGroup, 1.6, 1.1, 2.2, -0.5, 0.55, 4.2, weatheredWhiteMat);
  addBox(swPoolGroup, 2.1, 0.14, 2.8, -0.5, 2.35, 4.2, darkCharcoalMat, true);
  for (const [px, pz] of [
    [-1.4, 3.0],
    [-1.4, 5.4],
    [0.4, 3.0],
    [0.4, 5.4],
  ]) {
    addCyl(swPoolGroup, 0.035, 0.035, 2.35, 6, px, 1.175, pz, galvSteelMat);
  }
  // 2 iconic parked Bandung green-and-white Angkot minivans tucked at SW pangkalan (Photos 1, 2, 3!)
  for (const [az, bodyMat] of [
    [-2.4, foliageLightMat],
    [0.4, weatheredWhiteMat],
  ] as Array<[number, THREE.Material]>) {
    addBox(swPoolGroup, 1.55, 1.05, 3.35, -0.55, 0.72, az, bodyMat, true);
    addBox(swPoolGroup, 1.48, 0.62, 2.95, -0.55, 1.48, az, darkGlassMat);
    addBox(swPoolGroup, 1.5, 0.16, 3.05, -0.55, 1.85, az, weatheredWhiteMat);
    for (const [wx, wz] of [
      [-1.3, az - 1.05],
      [0.2, az - 1.05],
      [-1.3, az + 1.05],
      [0.2, az + 1.05],
    ]) {
      const wheel = addCyl(swPoolGroup, 0.28, 0.28, 0.18, 8, wx, 0.28, wz, darkCharcoalMat);
      wheel.rotation.z = Math.PI / 2;
    }
  }

  signAtlas.finalize();
  const signAtlasOverflow = signAtlas.hasOverflowed();

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    signAtlas.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group,
    dispose,
    signAtlasOverflow,
  };
}
