import * as THREE from 'three';
import { BANDUNG_NODES } from './BandungRoadNetwork';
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

  // 3. NE Corner LED Videotron screen (Photo 5 red burst / dark LED matrix)
  const neVideotronTile = signAtlas.addTile(384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#2b2d29';
    ctx.fillRect(0, 0, w, h);
    // Subtle LED pixel grid
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
    // Dynamic crimson-coral particle burst (Photo 5)
    const rg = ctx.createRadialGradient(w * 0.48, h * 0.42, 8, w * 0.48, h * 0.46, 120);
    rg.addColorStop(0, 'rgba(248,113,113,0.92)');
    rg.addColorStop(0.55, 'rgba(220,38,38,0.68)');
    rg.addColorStop(1, 'rgba(43,45,41,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i += 1) {
      const a = hash2(i, 2.2) * Math.PI * 2;
      const rad = 14 + hash2(i, 6.7) * 96;
      const px = w * 0.48 + Math.cos(a) * rad * 1.15;
      const py = h * 0.45 + Math.sin(a) * rad * 0.72;
      ctx.fillStyle = i % 3 === 0 ? '#fecaca' : '#ef4444';
      ctx.fillRect(px, py, 5, 5);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '800 20px Arial, sans-serif';
    ctx.fillText('SIMPANG DAGO · BANDUNG', w * 0.5, h - 22);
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

  // 6. SE Corner blue/yellow police traffic & green promo street notice board (Photos 3 & 4)
  const tomoroNoticeTile = signAtlas.addTile(320, 160, (ctx, w, h) => {
    // Upper blue Polrestabes banner
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, 58);
    ctx.fillStyle = '#facc15';
    ctx.textAlign = 'center';
    ctx.font = '900 16px Arial, sans-serif';
    ctx.fillText('SATUAN LALU LINTAS POLRESTABES BANDUNG', w * 0.5, 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 14px Arial, sans-serif';
    ctx.fillText('PATUHI RAMBU - RAMBU LALU LINTAS', w * 0.5, 46);
    // Lower bright lime-yellow/white banner
    ctx.fillStyle = '#ecfccb';
    ctx.fillRect(0, 58, w, h - 58);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(w * 0.36, 72, w * 0.28, 72);
    ctx.fillStyle = '#166534';
    ctx.font = '900 18px Arial, sans-serif';
    ctx.fillText('DAGO', w * 0.18, 114);
    ctx.fillText('BANDUNG', w * 0.82, 114);
  });

  // 7. SW Corner LED Videotron screen (`0821 9900 8999` warm glowing ad, Photo 3)
  const swVideotronTile = signAtlas.addTile(384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#2d312c';
    ctx.fillRect(0, 0, w, h);
    // Warm amber glowing central LED panel
    const rg = ctx.createRadialGradient(w * 0.5, h * 0.52, 6, w * 0.5, h * 0.52, 130);
    rg.addColorStop(0, '#f59e0b');
    rg.addColorStop(0.45, '#9a5428');
    rg.addColorStop(1, '#2d312c');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(138, 74, 38, 0.78)';
    ctx.fillRect(w * 0.2, h * 0.24, w * 0.6, h * 0.52);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.strokeRect(w * 0.2, h * 0.24, w * 0.6, h * 0.52);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef3c7';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('0821 9900 8999', w * 0.5, h * 0.44);
    ctx.fillText('0821 1511 4474', w * 0.5, h * 0.58);
    ctx.fillText('0812 1217 1011', w * 0.5, h * 0.72);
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

  // 9. NW Corner towering `BAIC · GET READY TO BE SURPRISED` SUV billboard (Photos 6 & 7)
  const baicBillboardTile = signAtlas.addTile(384, 192, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#64748b');
    g.addColorStop(0.55, '#475569');
    g.addColorStop(1, '#1e293b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Stylized metallic SUV silhouette on left half
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(22, 128);
    ctx.lineTo(36, 86);
    ctx.lineTo(84, 62);
    ctx.lineTo(156, 62);
    ctx.lineTo(194, 92);
    ctx.lineTo(206, 128);
    ctx.closePath();
    ctx.fill();
    // SUV cabin glass & headlight glow
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(72, 70, 74, 24);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(182, 98, 20, 10);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(64, 130, 18, 0, Math.PI * 2);
    ctx.arc(166, 130, 18, 0, Math.PI * 2);
    ctx.fill();
    // BAIC branding on right
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 22px Arial Black, Arial, sans-serif';
    ctx.fillText('BAIC', 228, 42);
    ctx.font = '900 18px Arial, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('GET READY TO', 218, 86);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('BE SURPRISED', 218, 110);
    // Clean white bottom footer strip
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, h - 32, w, 32);
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = '800 14px Arial, sans-serif';
    ctx.fillText('BAIC BANDUNG · SIMPANG DAGO · 0811-2200-888', w * 0.5, h - 11);
  });

  // 10. White `DI SEWAKAN HUB` corner sign (Photos 6 & 7)
  const disewakanTile = signAtlas.addTile(320, 112, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 32px Arial Black, Arial, sans-serif';
    ctx.fillText('DI SEWAKAN HUB', w * 0.5, 48);
    ctx.font = '800 24px Arial, sans-serif';
    ctx.fillStyle = '#1d4ed8';
    ctx.fillText('0811-2244-8899', w * 0.5, 88);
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

  // 14. Red McDonald's street promo board near NE corner (Photo 2)
  const mcdPromoTile = signAtlas.addTile(224, 160, (ctx, w, h) => {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.font = '900 28px Arial Black, Arial, sans-serif';
    ctx.fillText('PAKET HEMAT', w * 0.5, 52);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px Arial Black, Arial, sans-serif';
    ctx.fillText('100RB', w * 0.5, 102);
    ctx.font = '700 15px Arial, sans-serif';
    ctx.fillText("McDonald's DAGO 24 JAM", w * 0.5, 138);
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

  // =========================================================================
  // ROAD SEGMENT BASES FROM BANDUNG_NODES (SINGLE SOURCE OF TRUTH)
  // =========================================================================
  const SD = BANDUNG_NODES.SIMPANG_DAGO; // (42.0, 126.0)
  const duNorthIn = computeBasis(SD.x, SD.z, BANDUNG_NODES.DU_CURVE_N2.x, BANDUNG_NODES.DU_CURVE_N2.z);
  const juandaSouth = computeBasis(SD.x, SD.z, BANDUNG_NODES.JUANDA_KAMPUS.x, BANDUNG_NODES.JUANDA_KAMPUS.z);
  const juandaNorth = computeBasis(SD.x, SD.z, BANDUNG_NODES.JUANDA_NORTH_END.x, BANDUNG_NODES.JUANDA_NORTH_END.z);
  const tubagusWest = computeBasis(SD.x, SD.z, BANDUNG_NODES.TUBAGUS_ISMAIL_END.x, BANDUNG_NODES.TUBAGUS_ISMAIL_END.z);

  // =========================================================================
  // 1. EAST / NE QUADRANT: DAGO SUITES 16-STORY TOWER + McDONALD'S + NE VIDEOTRON + RASA GARPIT
  // =========================================================================
  const neGroup = new THREE.Group();
  neGroup.name = 'SimpangDagoEastNEQuadrant';
  group.add(neGroup);

  // --- 1A. 16-Story Cream-Beige High-Rise Apartment Tower (Dago Suites / Beverly Dago) ---
  // Centered at (78.0, 138.0), footprint x = 70..86, z = 124..152, h = 44m (facing West -X)
  const towerGroup = new THREE.Group();
  towerGroup.name = 'DagoSuitesHighRiseTower';
  towerGroup.position.set(78.0, sidewalkY, 138.0);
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

  // Royal Palms & lush tropical podium trees flanking Dago Suites front (x = 68.5..70.5)
  addRoyalPalm(neGroup, 69.2, 124.2, 9.6, false);
  addRoyalPalm(neGroup, 69.6, 130.5, 10.4, false);
  addRoyalPalm(neGroup, 69.4, 137.0, 9.2, false);
  addRoyalPalm(neGroup, 68.8, 144.0, 10.0, false);
  addTropicalTree(neGroup, 61.5, 139.5, 8.6, 3.0, true);
  addTropicalTree(neGroup, 64.5, 145.5, 9.4, 3.2, false);

  // --- 1B. McDonald's Simpang Dago (`McDonald's DRIVE THRU`, x = 57..68, z = 122..136) ---
  const mcdGroup = new THREE.Group();
  mcdGroup.name = 'McDonaldsSimpangDago';
  mcdGroup.position.set(62.5, sidewalkY, 129.0);
  neGroup.add(mcdGroup);

  // Dark volcanic-stone retaining terrace & elevated patio (11m x 1.1m x 14m)
  addBox(mcdGroup, 11.0, 1.1, 14.0, 0, 0.55, 0, darkStoneMat, true);
  // Dark metal perimeter terrace fence posts along West frontage
  for (let fz = -6.4; fz <= 6.4; fz += 1.6) {
    addBox(mcdGroup, 0.08, 1.15, 0.08, -5.35, 1.65, fz, darkCharcoalMat);
  }
  addBox(mcdGroup, 0.08, 0.08, 13.0, -5.35, 2.2, 0, darkCharcoalMat);
  // Sleek dark-charcoal & glass modern restaurant pavilion (8.6m x 4.6m x 11.4m)
  addBox(mcdGroup, 8.6, 4.6, 11.4, 0.8, 1.1 + 2.3, 0, darkCharcoalMat, true);
  // Floor-to-ceiling tinted glass dining frontage facing Simpang Dago (-X)
  addBox(mcdGroup, 0.16, 3.3, 9.8, -3.52, 1.1 + 1.75, 0, darkGlassMat);
  // Warm interior ceiling glow strip visible through glass
  addBox(mcdGroup, 0.4, 0.1, 9.2, -3.1, 1.1 + 3.25, 0, warmLampGlowMat);
  // Cantilevered dark-charcoal roof overhang + signature McDonald's crimson/gold fascia trim
  addBox(mcdGroup, 10.2, 0.72, 12.6, 0.2, 1.1 + 4.85, 0, darkCharcoalMat, true);
  addBox(mcdGroup, 0.18, 0.22, 12.65, -4.92, 1.1 + 4.92, 0, mcdRedMat);
  addBox(mcdGroup, 0.18, 0.12, 12.65, -4.92, 1.1 + 4.68, 0, mcdYellowMat);
  // Crimson fascia accent sign on pavilion front
  addSignPlane(mcdGroup, 3.2, 1.15, -4.95, 1.1 + 4.9, 0, mcdRedSignTile, -Math.PI / 2);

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

  // Main 2-story dark-tinted reflective glass curtain-wall mass (10m deep X, 8.4m high, 16m wide Z)
  // Front glass faces local +X (West toward Jl. Ir. H. Juanda) and local -Z (North toward Simpang Dago)
  addBox(seGroup, 10.0, 8.4, 16.0, 0, 4.2, 0, darkGlassMat, true);
  // Concrete structural floor slabs & rooftop coping
  addBox(seGroup, 10.3, 0.35, 16.3, 0, 0.175, 0, weatheredConcreteMat);
  addBox(seGroup, 10.25, 0.45, 16.25, 0, 8.45, 0, darkCharcoalMat);
  // Warm interior glow bands behind ground & 2nd floor glass
  addBox(seGroup, 0.25, 0.14, 14.8, 4.82, 3.35, 0, warmLampGlowMat);
  addBox(seGroup, 0.25, 0.14, 14.8, 4.82, 7.65, 0, warmLampGlowMat);
  // Crisp aluminum curtain-wall vertical & horizontal mullions (West +X and North -Z faces)
  for (let mz = -7.5; mz <= 7.5; mz += 2.5) {
    addBox(seGroup, 0.12, 8.3, 0.1, 5.04, 4.2, mz, galvSteelMat);
  }
  for (let mx = -4.5; mx <= 4.5; mx += 2.25) {
    addBox(seGroup, 0.1, 8.3, 0.12, mx, 4.2, -8.04, galvSteelMat);
  }
  for (const my of [2.1, 6.2]) {
    addBox(seGroup, 0.1, 0.1, 16.08, 5.04, my, 0, galvSteelMat);
    addBox(seGroup, 10.08, 0.1, 0.1, 0, my, -8.04, galvSteelMat);
  }
  // Bright warm orange horizontal `TOMORO COFFEE` fascia band wrapping mid-level (Photos 3 & 4)
  addBox(seGroup, 10.48, 0.96, 16.48, 0, 4.25, 0, tomoroOrangeMat, true);
  addSignPlane(seGroup, 7.6, 0.86, 5.26, 4.25, -2.8, tomoroFasciaTile, Math.PI / 2);
  addSignPlane(seGroup, 6.4, 0.86, 1.2, 4.25, -8.26, tomoroFasciaTile, Math.PI);

  // Corner steel upper billboard truss frame on NW roof corner (Photo 4 signature!)
  const frameX = 4.6;
  const frameZ = -7.6;
  addBox(seGroup, 0.12, 4.6, 0.12, frameX, 6.6, frameZ, galvSteelMat);
  addBox(seGroup, 0.12, 4.6, 0.12, frameX, 6.6, frameZ + 4.4, galvSteelMat);
  addBox(seGroup, 0.12, 0.12, 4.5, frameX, 8.85, frameZ + 2.2, galvSteelMat);
  addBox(seGroup, 0.12, 0.12, 4.5, frameX, 4.85, frameZ + 2.2, galvSteelMat);
  addBeam(
    seGroup,
    new THREE.Vector3(frameX, 4.85, frameZ),
    new THREE.Vector3(frameX, 8.85, frameZ + 4.4),
    0.07,
    galvSteelMat
  );

  // Street-level blue/yellow Polrestabes + green promo notice board on front-North corner (Photos 3 & 4)
  addBox(seGroup, 0.32, 2.75, 4.2, 5.65, 1.375, -6.2, weatheredWhiteMat);
  addSignPlane(seGroup, 4.05, 1.85, 5.83, 1.85, -6.2, tomoroNoticeTile, Math.PI / 2);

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
  swVideo.position.set(35.0, sidewalkY, 114.5);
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

    const usableW = roadWidth - 0.9;
    const count = Math.max(6, Math.floor(usableW / 1.15));
    const step = usableW / Math.max(1, count - 1);
    for (let i = 0; i < count; i += 1) {
      const lx = -usableW * 0.5 + i * step;
      const stripe = new THREE.Mesh(stripeGeo, roadPaintWhiteMat);
      stripe.position.set(lx, 0, 0);
      stripe.receiveShadow = true;
      cwGroup.add(stripe);
    }
    // Crisp white stop bar 2.2m behind the crosswalk
    addBox(cwGroup, usableW, 0.012, 0.42, 0, 0, 2.35, roadPaintWhiteMat);
  };

  addZebraCrosswalk(duNorthIn, 11.8, 12.8); // Dipati Ukur approach
  addZebraCrosswalk(juandaSouth, 12.2, 14.0); // Jl. Ir. H. Juanda South
  addZebraCrosswalk(juandaNorth, 12.2, 14.0); // Jl. Ir. H. Juanda North
  addZebraCrosswalk(tubagusWest, 11.5, 10.6); // Jl. Tubagus Ismail West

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

    // Pole base + vertical steel mast (h = 6.2m)
    addCyl(sigGroup, 0.16, 0.19, 0.45, 8, 0, 0.225, 0, weatheredConcreteMat);
    addCyl(sigGroup, 0.085, 0.115, 6.2, 10, 0, 3.1, 0, galvSteelMat, true);
    // Horizontal cantilever mast arm reaching 4.4m over the lane
    const arm = addCyl(sigGroup, 0.06, 0.08, 4.4, 8, 0, 5.65, 2.2, galvSteelMat, true);
    arm.rotation.x = Math.PI / 2;
    addBeam(
      sigGroup,
      new THREE.Vector3(0, 4.85, 0),
      new THREE.Vector3(0, 5.65, 1.15),
      0.05,
      galvSteelMat
    );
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
      const scrollPts = [
        new THREE.Vector3(0, 5.65, 0),
        new THREE.Vector3(side * 0.42, 6.45, 0),
        new THREE.Vector3(side * 1.05, 6.62, 0),
        new THREE.Vector3(side * 1.38, 6.22, 0),
      ];
      for (let i = 0; i + 1 < scrollPts.length; i += 1) {
        addBeam(lampGroup, scrollPts[i], scrollPts[i + 1], 0.055, darkCharcoalMat);
      }
      // Decorative lower scroll brace
      addBeam(
        lampGroup,
        new THREE.Vector3(0, 4.95, 0),
        new THREE.Vector3(side * 0.78, 6.18, 0),
        0.04,
        darkCharcoalMat
      );
      // Warm glowing heritage globe lantern
      const globe = new THREE.Mesh(lampGlobeGeo, warmLampGlowMat);
      globe.position.set(side * 1.38, 5.95, 0);
      lampGroup.add(globe);
      addCyl(lampGroup, 0.24, 0.14, 0.12, 8, side * 1.38, 6.16, 0, darkCharcoalMat);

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
  addOrnateDagoLamp(juandaNorth, 18.5);
  addOrnateDagoLamp(juandaNorth, 31.0);
  // 2 lamps along Jl. Ir. H. Juanda South (z ≈ 106, 92)
  addOrnateDagoLamp(juandaSouth, 21.0);
  addOrnateDagoLamp(juandaSouth, 35.5);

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
