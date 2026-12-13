import * as THREE from 'three';
import { createBotanicalLeafClusterTexture } from './CourtyardVisualAssets';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface JackalHolidaysOptions {
  groundY: number;
  renderer?: THREE.WebGLRenderer;
}

export interface JackalHolidaysResult {
  group: THREE.Group;
  dispose: () => void;
  signAtlasOverflow: boolean;
}

function makeCanvas(
  width: number,
  height: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function createAcpPanelTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture,
  maxAnisotropy: number
): THREE.CanvasTexture | null {
  const created = makeCanvas(512, 512);
  if (!created) return null;
  const { canvas, ctx } = created;

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#eef2f6');
  grad.addColorStop(0.5, '#e2e8f0');
  grad.addColorStop(1, '#d5dde6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural ACP panel joints
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.34)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = maxAnisotropy;
  return trackTex(tex);
}

function createDarkLouverTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture,
  maxAnisotropy: number
): THREE.CanvasTexture | null {
  const created = makeCanvas(256, 256);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.fillStyle = '#1f252c';
  ctx.fillRect(0, 0, 256, 256);

  // Crisp vertical charcoal ribbed louver slats
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = '#2d353f';
    ctx.fillRect(x, 0, 3, 256);
    ctx.fillStyle = '#11161c';
    ctx.fillRect(x + 4, 0, 2, 256);
  }
  // Subtle horizontal structural stiffener seams
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.fillRect(0, 126, 256, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.anisotropy = maxAnisotropy;
  return trackTex(tex);
}

function createJackalCutoutLettersTexture(
  trackTex: (t: THREE.CanvasTexture) => THREE.CanvasTexture,
  maxAnisotropy: number
): THREE.CanvasTexture | null {
  const created = makeCanvas(1024, 192);
  if (!created) return null;
  const { canvas, ctx } = created;

  ctx.clearRect(0, 0, 1024, 192);

  // Bold freestanding golden-yellow cutout letters "JACKAL HOLIDAYS"
  ctx.font = '900 108px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Subtle dark extrusion/shadow outline for crisp daytime legibility
  ctx.lineWidth = 14;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#78350f';
  ctx.strokeText('JACKAL HOLIDAYS', 512, 106);

  const grad = ctx.createLinearGradient(0, 42, 0, 156);
  grad.addColorStop(0, '#fef08a');
  grad.addColorStop(0.45, '#facc15');
  grad.addColorStop(1, '#ca8a04');
  ctx.fillStyle = grad;
  ctx.fillText('JACKAL HOLIDAYS', 512, 102);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return trackTex(tex);
}

function buildCrossedLeafClusterGeo(): THREE.BufferGeometry {
  const p1 = new THREE.PlaneGeometry(1, 1);
  const p2 = new THREE.PlaneGeometry(1, 1);
  p2.rotateY(Math.PI * 0.5);
  const p3 = new THREE.PlaneGeometry(1, 1);
  p3.rotateX(Math.PI * 0.42);
  p3.rotateY(Math.PI * 0.25);

  const posArr: number[] = [];
  const normArr: number[] = [];
  const uvArr: number[] = [];
  const idxArr: number[] = [];
  let vOff = 0;

  for (const part of [p1, p2, p3]) {
    const p = part.attributes.position;
    const n = part.attributes.normal;
    const u = part.attributes.uv;
    for (let i = 0; i < p.count; i += 1) {
      posArr.push(p.getX(i), p.getY(i), p.getZ(i));
      normArr.push(n.getX(i), n.getY(i), n.getZ(i));
      uvArr.push(u.getX(i), u.getY(i));
    }
    if (part.index) {
      for (let i = 0; i < part.index.count; i += 1) {
        idxArr.push(part.index.getX(i) + vOff);
      }
    }
    vOff += p.count;
    part.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  merged.setIndex(idxArr);
  return merged;
}

/**
 * Extrudes a 2D polygon defined in (x, z) floor-plan coordinates vertically along +Y
 * from yBottom to yBottom + height.
 */
function createVerticalPrismGeo(
  pointsXZ: ReadonlyArray<readonly [number, number]>,
  yBottom: number,
  height: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  pointsXZ.forEach(([x, z], idx) => {
    // Shape uses (x, -z) so after rotateX(-PI/2), (x, y_shape, z_extrude) -> (x, z_extrude, -y_shape) = (x, +Y, z)
    if (idx === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
  });
  geo.clearGroups();
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yBottom, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a 1:1 photorealistic, high-FPS Three.js model of **Jackal Holidays Dipati Ukur**
 * (corner of Jl. Dipati Ukur & Jl. Raden Patah, directly North of Circle K / K-Korner).
 *
 * Local coordinate contract (inside DipatiUkurOppositeSmartBuilder's group, shifted by -3.0 in X):
 * - West sidewalk edge: localX >= -29.6 (worldX >= -32.6, zero asphalt overlap)
 * - East limit: localX <= -5.6 (worldX <= -8.6, 3.1m clear of East backdrop at worldX = -5.5)
 * - South limit: localZ <= -96.0 (strictly North of Circle K North fascia at localZ = -95.92)
 * - North sidewalk edge: localZ >= -112.9 (retaining wall at localZ = -111.3, strictly South of Jl. Raden Patah)
 */
export function buildJackalHolidaysComplex(
  options: JackalHolidaysOptions
): JackalHolidaysResult {
  const { groundY, renderer } = options;
  const maxAnisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;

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
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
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
    castShadow = false,
    name?: string
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    if (name) mesh.name = name;
    parent.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 1. SHARED MATERIALS (strictly <= 22 unique materials including SignAtlas)
  // =========================================================================
  const signAtlas = createSignAtlas(2048, 2048, 6);

  const acpTex = createAcpPanelTexture(trackTex, maxAnisotropy);
  const acpWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: acpTex ? 0xffffff : 0xe2e8f0,
      map: acpTex ?? undefined,
      roughness: 0.38,
      metalness: 0.24,
    })
  );

  const royalBlueAcpMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1549b8,
      roughness: 0.32,
      metalness: 0.26,
    })
  );

  const darkLouverTex = createDarkLouverTexture(trackTex, maxAnisotropy);
  const darkLouverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: darkLouverTex ? 0xffffff : 0x222831,
      map: darkLouverTex ?? undefined,
      roughness: 0.56,
      metalness: 0.34,
    })
  );

  const concretePlasterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa7adb3,
      roughness: 0.88,
      metalness: 0.02,
    })
  );

  const deckConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8a9096,
      roughness: 0.92,
      metalness: 0.02,
    })
  );

  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2630,
      roughness: 0.46,
      metalness: 0.68,
    })
  );

  const glassDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x13222e,
      roughness: 0.12,
      metalness: 0.74,
    })
  );

  const vanWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f7fb,
      roughness: 0.28,
      metalness: 0.18,
    })
  );

  const tireBlackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x14181f,
      roughness: 0.88,
    })
  );

  const accentRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd62424,
      roughness: 0.36,
      metalness: 0.12,
    })
  );

  const accentYellowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.38,
      metalness: 0.12,
    })
  );

  const accentBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d63c4,
      roughness: 0.42,
      metalness: 0.14,
    })
  );

  const warmWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8b5a2b,
      roughness: 0.76,
      metalness: 0.04,
    })
  );

  const galvSilverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xadb7c4,
      roughness: 0.38,
      metalness: 0.64,
    })
  );

  const terminalLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfef3c7,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    })
  );

  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4a3c2f,
      roughness: 0.94,
    })
  );

  const rawLeafTex = createBotanicalLeafClusterTexture();
  const leafTex = rawLeafTex ? trackTex(rawLeafTex) : null;
  if (leafTex) leafTex.anisotropy = maxAnisotropy;
  const foliageLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: leafTex ?? undefined,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.84,
    })
  );

  const jackalLettersTex = createJackalCutoutLettersTexture(trackTex, maxAnisotropy);
  const jackalLettersMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: jackalLettersTex ?? undefined,
      emissive: 0xfacc15,
      emissiveMap: jackalLettersTex ?? null,
      emissiveIntensity: 0.22,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.34,
    })
  );

  // =========================================================================
  // 2. SIGN ATLAS TILES (ALL procedural signage & van livery in ONE 2048x2048 atlas)
  // =========================================================================

  // 2A. Oval Jackal Holidays Crest Emblem (royal blue/red/gold)
  const emblemTile = signAtlas.addTile(
    384,
    192,
    (ctx, w, h) => {
      // Royal-blue base matching the diagonal ACP behind the oval disc
      ctx.fillStyle = '#1549b8';
      ctx.fillRect(0, 0, w, h);

      // Outer red rim
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.52, w * 0.46, h * 0.41, 0, 0, Math.PI * 2);
      ctx.fill();

      // Inner deep royal-blue oval globe
      ctx.fillStyle = '#0e3482';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.52, w * 0.41, h * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();

      // Top red crown crest accent
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.22, 34, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.22, 18, Math.PI, 0);
      ctx.fill();

      // Stylized white latitude lines on globe
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.52, w * 0.28, h * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Golden-yellow central ribbon banner
      const rGrad = ctx.createLinearGradient(0, h * 0.42, 0, h * 0.68);
      rGrad.addColorStop(0, '#fef08a');
      rGrad.addColorStop(0.5, '#facc15');
      rGrad.addColorStop(1, '#ca8a04');
      ctx.fillStyle = rGrad;
      ctx.beginPath();
      ctx.roundRect(w * 0.08, h * 0.41, w * 0.84, h * 0.26, 16);
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = 'italic 900 38px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Jackal Holidays', w * 0.5, h * 0.55);
    },
    { doubleSide: false }
  );

  // 2B. Terminal Hanging Bay Signs (DROP OFF, JALUR 1..4, JALUR 7)
  const makeBaySignTile = (label: string): SignAtlasTile =>
    signAtlas.addTile(
      256,
      96,
      (ctx, w, h) => {
        ctx.fillStyle = '#0f141a';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 6;
        ctx.strokeRect(4, 4, w - 8, h - 8);
        // Red directional dot/arrow on right
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(w - 28, h * 0.5, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 34px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, w * 0.44, h * 0.53);
      },
      { doubleSide: true }
    );

  const baySignTiles = {
    dropOff: makeBaySignTile('DROP OFF'),
    jalur1: makeBaySignTile('JALUR 1'),
    jalur2: makeBaySignTile('JALUR 2'),
    jalur3: makeBaySignTile('JALUR 3'),
    jalur4: makeBaySignTile('JALUR 4'),
    jalur7: makeBaySignTile('JALUR 7'),
  };

  // 2C. Iconic Purple-Blue Safety Banner (Photo 9 & 10)
  const safetyBannerTile = signAtlas.addTile(
    384,
    112,
    (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, w, 0);
      bg.addColorStop(0, '#4338ca');
      bg.addColorStop(0.5, '#4f46e5');
      bg.addColorStop(1, '#3730a3');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle top crest dot
      ctx.fillStyle = '#e0e7ff';
      ctx.beginPath();
      ctx.arc(w * 0.5, 16, 7, 0, Math.PI * 2);
      ctx.fill();

      // Helper to draw cartoon driver with red bucket hat
      const drawDriver = (cx: number, shirtColor: string) => {
        // Shoulders/shirt
        ctx.fillStyle = shirtColor;
        ctx.beginPath();
        ctx.roundRect(cx - 18, 66, 36, 44, 10);
        ctx.fill();
        // Head
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(cx, 50, 17, 0, Math.PI * 2);
        ctx.fill();
        // Eyes & smile
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx - 7, 46, 3, 4);
        ctx.fillRect(cx + 4, 46, 3, 4);
        ctx.beginPath();
        ctx.arc(cx, 54, 6, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Iconic Red Bucket Hat
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.ellipse(cx, 37, 23, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, 35, 15, Math.PI, 0);
        ctx.fill();
      };
      drawDriver(38, '#fef9c3');
      drawDriver(w - 38, '#fde047');

      // Exact safety motto text
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Driver hebat bukan yang paling kenceng di jalan,', w * 0.5, 48);
      ctx.fillText('tapi yang bisa selamat sampai tujuan!', w * 0.5, 68);
    },
    { doubleSide: false }
  );

  // 2D. HiAce Van Side Livery (2 fleet codes: JH-186 & JH-209)
  const makeVanLiveryTile = (fleetCode: string): SignAtlasTile =>
    signAtlas.addTile(
      384,
      144,
      (ctx, w, h) => {
        // Clean pearl-white body
        ctx.fillStyle = '#f3f6fa';
        ctx.fillRect(0, 0, w, h);

        // Dark tinted side passenger window band (upper half)
        ctx.fillStyle = '#13202c';
        ctx.beginPath();
        ctx.roundRect(18, 12, w - 36, 56, 8);
        ctx.fill();

        // Sweeping Jackal Holidays rainbow diagonal ribbons (purple, magenta, orange, gold, royal blue)
        const stripes = [
          { color: '#7e22ce', dx: 0 },
          { color: '#db2777', dx: 18 },
          { color: '#ea580c', dx: 34 },
          { color: '#facc15', dx: 50 },
          { color: '#1d4ed8', dx: 66 },
        ];
        for (const s of stripes) {
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.moveTo(96 + s.dx, h);
          ctx.lineTo(114 + s.dx, h);
          ctx.lineTo(192 + s.dx, 0);
          ctx.lineTo(174 + s.dx, 0);
          ctx.closePath();
          ctx.fill();
        }

        // Re-overlay tinted window glass with slight transparency over the top of stripes
        ctx.fillStyle = 'rgba(17, 29, 41, 0.84)';
        ctx.beginPath();
        ctx.roundRect(22, 16, w - 44, 48, 6);
        ctx.fill();

        // Rear gold/blue tail accent
        ctx.fillStyle = '#eab308';
        ctx.fillRect(w - 42, 68, 36, 26);
        ctx.fillStyle = '#1e40af';
        ctx.fillRect(w - 42, 94, 36, 18);

        // Fleet code text (JH-186 / JH-209)
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 16px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(fleetCode, 34, 38);

        // Subtle side door seam & trim line
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.4)';
        ctx.lineWidth = 2;
        ctx.strokeRect(2, 2, w - 4, h - 4);
      },
      { doubleSide: false }
    );

  const vanLivery186Tile = makeVanLiveryTile('JH-186');
  const vanLivery209Tile = makeVanLiveryTile('JH-209');

  // 2E. Red Vertical "Selalu ada YOGYA di antara kita" Billboard (Photos 3, 4, 11)
  const yogyaBillboardTile = signAtlas.addTile(
    192,
    256,
    (ctx, w, h) => {
      // Vibrant Yogya red background
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#dc2626');
      bg.addColorStop(0.75, '#b91c1c');
      bg.addColorStop(1, '#991b1b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Headline
      ctx.fillStyle = '#fef2f2';
      ctx.font = '600 18px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Selalu ada', w * 0.5, 44);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 42px "Segoe UI", Arial, sans-serif';
      ctx.fillText('YOGYA', w * 0.5, 90);

      ctx.font = '600 17px "Segoe UI", Arial, sans-serif';
      ctx.fillText('di antara kita', w * 0.5, 116);

      // Stylized happy shoppers illustration in center
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(w * 0.38, 152, 13, 0, Math.PI * 2);
      ctx.arc(w * 0.62, 156, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(w * 0.3, 166, 30, 38);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(w * 0.54, 169, 28, 35);
      // Red shopping basket
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(w * 0.42, 178, 28, 24);

      // White bottom footer bar: TOSERBA YOGYA | TOSERBA GRIYA
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, h - 46, w, 46);
      ctx.fillStyle = '#dc2626';
      ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
      ctx.fillText('TOSERBA', w * 0.27, h - 30);
      ctx.font = '900 16px "Segoe UI", Arial, sans-serif';
      ctx.fillText('YOGYA', w * 0.27, h - 13);

      ctx.fillStyle = '#15803d';
      ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
      ctx.fillText('TOSERBA', w * 0.73, h - 30);
      ctx.font = '900 16px "Segoe UI", Arial, sans-serif';
      ctx.fillText('GRIYA', w * 0.73, h - 13);
    },
    { doubleSide: true }
  );

  // 2F. Blue "traveloka" Arch Sign (Photos 3, 11)
  const travelokaTile = signAtlas.addTile(
    128,
    256,
    (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0284c7');
      bg.addColorStop(1, '#0369a1');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Golden oval Jackal badge at top
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, 42, 36, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f3685';
      ctx.font = '900 14px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('JACKAL', w * 0.5, 47);

      // Vertical traveloka wordmark
      ctx.save();
      ctx.translate(w * 0.5, h * 0.65);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('traveloka', 0, 8);
      ctx.restore();
    },
    { doubleSide: true }
  );

  // 2G. Green "JL. RADEN PATAH" Street Sign & Pos Satpam Plaque
  const radenPatahSignTile = signAtlas.addTile(
    256,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 26px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('JL. RADEN PATAH', w * 0.5, h * 0.52);
    },
    { doubleSide: true }
  );

  const posSatpamTile = signAtlas.addTile(
    160,
    96,
    (ctx, w, h) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#facc15';
      ctx.font = '900 24px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('POS', w * 0.5, 36);
      ctx.fillText('SATPAM', w * 0.5, 68);
    },
    { doubleSide: false }
  );

  // 2H. PKL Cart Banners (K-PAPS COFFEE, SEMPOL AYAM, CIRENG PERSIB, crepes/La-Vins, TELOR GULUNG, NASI KUNING)
  const makeCartBannerTile = (
    bgHex: string,
    accentHex: string,
    title: string,
    subtitle: string,
    textHex = '#ffffff'
  ): SignAtlasTile =>
    signAtlas.addTile(
      256,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = accentHex;
        ctx.fillRect(0, 0, w, 26);
        ctx.fillRect(0, h - 22, w, 22);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 4;
        ctx.strokeRect(3, 3, w - 6, h - 6);
        ctx.fillStyle = textHex;
        ctx.font = '900 30px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, w * 0.5, h * 0.48);
        ctx.font = '700 18px "Segoe UI", Arial, sans-serif';
        ctx.fillText(subtitle, w * 0.5, h * 0.74);
      },
      { doubleSide: true }
    );

  const kpapsTile = makeCartBannerTile('#dc2626', '#ffffff', 'K-PAPS', 'COFFEE • Rp 10.000', '#ffffff');
  const sempolTile = makeCartBannerTile('#ea580c', '#facc15', 'SEMPOL AYAM', 'Rp 1.000 • CRISPY', '#ffffff');
  const cirengTile = makeCartBannerTile('#1d4ed8', '#ffffff', 'CIRENG PERSIB', 'JUARA • BANDUNG', '#ffffff');
  const crepesTile = makeCartBannerTile('#facc15', '#dc2626', 'crepes', 'La-Vins • CRISPY', '#7f1d1d');
  const telorTile = makeCartBannerTile('#991b1b', '#facc15', 'TELOR GULUNG', 'JAJANAN SD', '#ffffff');
  const nasiKuningTile = makeCartBannerTile('#0284c7', '#facc15', 'NASI KUNING', 'AYAM GORENG', '#ffffff');

  signAtlas.finalize();

  // Helper to create an oval sign mesh mapped directly onto a signAtlas tile (zero extra material!)
  const createOvalAtlasMesh = (rx: number, ry: number, tile: SignAtlasTile): THREE.Mesh => {
    const planeSample = signAtlas.createSignMesh(1, 1, tile);
    const mat = planeSample.material;
    planeSample.geometry.dispose();

    const geo = trackGeo(new THREE.CircleGeometry(1, 28));
    geo.scale(rx, ry, 1);
    const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
    const du = tile.u1 - tile.u0;
    const dv = tile.v1 - tile.v0;
    for (let i = 0; i < uvAttr.count; i += 1) {
      const u = uvAttr.getX(i);
      const v = uvAttr.getY(i);
      uvAttr.setXY(i, tile.u0 + u * du, tile.v0 + v * dv);
    }
    uvAttr.needsUpdate = true;
    return new THREE.Mesh(geo, mat);
  };

  // =========================================================================
  // 3. ROOT GROUP & MAIN SUBGROUP ('DipatiUkurBlueCommercialBuilding')
  // =========================================================================
  const rootGroup = new THREE.Group();
  rootGroup.name = 'JackalHolidaysComplex';
  rootGroup.position.set(0, groundY, 0);

  const mainBldgGroup = new THREE.Group();
  mainBldgGroup.name = 'DipatiUkurBlueCommercialBuilding';
  rootGroup.add(mainBldgGroup);

  const DECK_Y = 1.15;

  // =========================================================================
  // 4. ELEVATED CONCRETE SHUTTLE DECK (+1.15m), RETAINING WALLS & RAMPS
  // =========================================================================
  // Sidewalk ground apron (West & North edges, strictly localX >= -29.6, localZ >= -112.9)
  addBox(mainBldgGroup, 24.0, 0.06, 16.9, -17.6, 0.03, -104.45, concretePlasterMat);

  // Main elevated shuttle deck slab:
  // North-West elevated zone (x = -27.8 .. -10.5, z = -111.3 .. -100.0)
  addBox(mainBldgGroup, 17.3, DECK_Y, 11.3, -19.15, DECK_Y * 0.5, -105.65, deckConcreteMat);
  // South-East elevated zone behind West Entry Ramp & under main/rear buildings (x = -21.8 .. -5.6, z = -107.6 .. -96.0)
  addBox(mainBldgGroup, 16.2, DECK_Y, 11.6, -13.7, DECK_Y * 0.5, -101.8, deckConcreteMat);

  // Sloped West Entry Ramp (between Circle K at z = -96.0 and West retaining wall at z = -100.0)
  // Rises smoothly from y = 0.04 at x = -28.6 up to y = 1.15 at x = -21.6
  const westRampShape = new THREE.Shape();
  westRampShape.moveTo(-28.6, 0.02);
  westRampShape.lineTo(-21.6, 0.02);
  westRampShape.lineTo(-21.6, DECK_Y);
  westRampShape.lineTo(-28.6, 0.06);
  westRampShape.closePath();
  const westRampGeo = trackGeo(
    new THREE.ExtrudeGeometry(westRampShape, { depth: 3.9, bevelEnabled: false })
  );
  westRampGeo.clearGroups();
  westRampGeo.translate(0, 0, -100.0);
  const westRampMesh = new THREE.Mesh(westRampGeo, deckConcreteMat);
  westRampMesh.receiveShadow = true;
  mainBldgGroup.add(westRampMesh);

  // Sloped North-East Exit Ramp onto Jl. Raden Patah (x = -10.6 .. -7.2, z = -112.4 .. -107.4)
  // Descends smoothly from y = 1.15 at z = -107.4 down to y = 0.05 at z = -112.4
  const neRampShape = new THREE.Shape();
  neRampShape.moveTo(0, 0.02);
  neRampShape.lineTo(5.0, 0.02);
  neRampShape.lineTo(5.0, DECK_Y);
  neRampShape.lineTo(0, 0.06);
  neRampShape.closePath();
  const neRampGeo = trackGeo(
    new THREE.ExtrudeGeometry(neRampShape, { depth: 3.4, bevelEnabled: false })
  );
  neRampGeo.clearGroups();
  // Rotate so shape +X goes along +Z (from -112.4 to -107.4), depth goes along +X (-10.6 to -7.2)
  neRampGeo.rotateY(-Math.PI / 2);
  neRampGeo.translate(-7.2, 0, -112.4);
  const neRampMesh = new THREE.Mesh(neRampGeo, deckConcreteMat);
  neRampMesh.receiveShadow = true;
  mainBldgGroup.add(neRampMesh);

  // West Concrete Retaining Wall (x = -27.8, z = -111.3 .. -100.1, h = 1.28m) + piers + twin dark steel guardrails
  addBox(mainBldgGroup, 0.34, 1.28, 11.2, -27.8, 0.64, -105.7, concretePlasterMat, true);
  addBox(mainBldgGroup, 0.42, 0.08, 11.28, -27.8, 1.32, -105.7, darkSteelMat);
  for (let pz = -111.1; pz <= -100.1; pz += 3.65) {
    addBox(mainBldgGroup, 0.46, 1.92, 0.46, -27.8, 0.96, pz, concretePlasterMat, true);
    addBox(mainBldgGroup, 0.54, 0.08, 0.54, -27.8, 1.94, pz, darkSteelMat);
  }
  for (const ry of [1.52, 1.82]) {
    addBox(mainBldgGroup, 0.06, 0.06, 11.0, -27.8, ry, -105.7, darkSteelMat);
  }

  // North Concrete Retaining Wall along Jl. Raden Patah (z = -111.3, x = -27.8 .. -10.6, h = 1.28m)
  addBox(mainBldgGroup, 17.2, 1.28, 0.34, -19.2, 0.64, -111.3, concretePlasterMat, true);
  addBox(mainBldgGroup, 17.28, 0.08, 0.42, -19.2, 1.32, -111.3, darkSteelMat);
  for (let px = -27.8; px <= -10.6; px += 3.42) {
    addBox(mainBldgGroup, 0.46, 1.92, 0.46, px, 0.96, -111.3, concretePlasterMat, true);
    addBox(mainBldgGroup, 0.54, 0.08, 0.54, px, 1.94, -111.3, darkSteelMat);
  }
  for (const ry of [1.52, 1.82]) {
    addBox(mainBldgGroup, 17.0, 0.06, 0.06, -19.2, ry, -111.3, darkSteelMat);
  }
  // Concrete plinth box on North retaining wall below "JACKAL HOLIDAYS" cutout letters (Photo 5)
  addBox(mainBldgGroup, 4.2, 1.38, 0.36, -23.8, 0.85, -111.55, concretePlasterMat);

  // Freestanding Bold Golden-Yellow Cutout Letters "JACKAL HOLIDAYS" atop NW retaining wall (Photos 4, 5, 6)
  const cutoutLettersMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(5.9, 1.05)),
    jackalLettersMat
  );
  cutoutLettersMesh.position.set(-23.8, 2.02, -111.56);
  cutoutLettersMesh.rotation.y = Math.PI;
  mainBldgGroup.add(cutoutLettersMesh);

  // Green "JL. RADEN PATAH" street sign on slim post beside the cutout letters (Photo 5)
  addBox(mainBldgGroup, 0.05, 2.85, 0.05, -20.5, 1.425, -111.65, galvSilverMat);
  const rpSignMesh = signAtlas.createSignMesh(1.35, 0.34, radenPatahSignTile, trackGeo);
  rpSignMesh.position.set(-20.5, 2.68, -111.68);
  rpSignMesh.rotation.y = Math.PI;
  mainBldgGroup.add(rpSignMesh);

  // =========================================================================
  // 5. MAIN 3-STORY BLUE-DIAGONAL & WHITE ACP CORNER BUILDING
  //    (x = -21.4 .. -12.2, z = -107.6 .. -96.1, chamfered NW corner)
  // =========================================================================
  // Chamfered polygon footprint for upper floors (y = 4.75 .. 11.75m)
  const mainPolyXZ: Array<[number, number]> = [
    [-21.4, -96.1],
    [-21.4, -105.3],
    [-19.1, -107.6],
    [-12.2, -107.6],
    [-12.2, -96.1],
  ];

  // Upper 2nd & 3rd floor clean white/silver ACP core
  const upperCoreMesh = new THREE.Mesh(
    trackGeo(createVerticalPrismGeo(mainPolyXZ, 4.75, 7.0)),
    acpWhiteMat
  );
  upperCoreMesh.castShadow = true;
  upperCoreMesh.receiveShadow = true;
  mainBldgGroup.add(upperCoreMesh);

  // Overhanging Royal-Blue Roof Parapet Cap wrapping entire chamfered perimeter (y = 11.5 .. 12.15m)
  const parapetPolyXZ: Array<[number, number]> = [
    [-21.75, -95.95],
    [-21.75, -105.45],
    [-19.25, -107.95],
    [-12.15, -107.95],
    [-12.15, -95.95],
  ];
  const parapetMesh = new THREE.Mesh(
    trackGeo(createVerticalPrismGeo(parapetPolyXZ, 11.5, 0.65)),
    royalBlueAcpMat
  );
  parapetMesh.castShadow = true;
  parapetMesh.receiveShadow = true;
  mainBldgGroup.add(parapetMesh);

  // Low-slope light-grey roof deck cap
  const roofCapMesh = new THREE.Mesh(
    trackGeo(createVerticalPrismGeo(mainPolyXZ, 12.15, 0.32)),
    concretePlasterMat
  );
  roofCapMesh.receiveShadow = true;
  mainBldgGroup.add(roofCapMesh);

  // Projecting Royal-Blue Ground-Floor Canopy Fascia (y = 4.35 .. 4.78m)
  const canopyPolyXZ: Array<[number, number]> = [
    [-21.72, -96.0],
    [-21.72, -105.42],
    [-19.22, -107.92],
    [-12.15, -107.92],
    [-12.15, -96.0],
  ];
  const canopyMesh = new THREE.Mesh(
    trackGeo(createVerticalPrismGeo(canopyPolyXZ, 4.35, 0.43)),
    royalBlueAcpMat
  );
  canopyMesh.castShadow = true;
  canopyMesh.receiveShadow = true;
  mainBldgGroup.add(canopyMesh);

  // Dark-Charcoal Ribbed Vertical Louver Frieze (y = 4.78 .. 6.48m) wrapping West-NW, Chamfer, and North
  // West-NW louver strip (z = -105.35 .. -101.2)
  addBox(mainBldgGroup, 0.24, 1.7, 4.15, -21.48, 5.63, -103.28, darkLouverMat);
  // North louver strip (x = -19.15 .. -12.2)
  addBox(mainBldgGroup, 6.95, 1.7, 0.24, -15.68, 5.63, -107.68, darkLouverMat);
  // Chamfered 45° NW corner louver strip (length sqrt(2.3^2 + 2.3^2) ≈ 3.28m)
  const chamferLouver = addBox(
    mainBldgGroup,
    3.32,
    1.7,
    0.24,
    -20.32,
    5.63,
    -106.52,
    darkLouverMat
  );
  chamferLouver.rotation.y = Math.PI / 4;

  // Dramatic Sweeping Royal-Blue ACP Diagonal Ribbon on West Face (exact Photos 1, 2, 11!)
  // Sweeps from upper-NW down-South toward Circle K
  const westDiagShape = new THREE.Shape();
  westDiagShape.moveTo(-101.8, 4.78);
  westDiagShape.lineTo(-97.2, 4.78);
  westDiagShape.lineTo(-100.1, 11.5);
  westDiagShape.lineTo(-104.2, 11.5);
  westDiagShape.closePath();
  const westDiagGeo = trackGeo(
    new THREE.ExtrudeGeometry(westDiagShape, { depth: 0.26, bevelEnabled: false })
  );
  westDiagGeo.clearGroups();
  const westDiagRibbon = new THREE.Mesh(westDiagGeo, royalBlueAcpMat);
  westDiagRibbon.rotation.y = -Math.PI / 2;
  westDiagRibbon.position.set(-21.38, 0, 0);
  westDiagRibbon.castShadow = true;
  westDiagRibbon.receiveShadow = true;
  mainBldgGroup.add(westDiagRibbon);

  // Royal-Blue ACP Band wrapping above the louver frieze across the NW Chamfer & North Face (Photos 4, 5, 6)
  addBox(mainBldgGroup, 0.26, 2.35, 3.6, -21.48, 7.65, -103.55, royalBlueAcpMat);
  const chamferBlueBand = addBox(
    mainBldgGroup,
    3.36,
    2.75,
    0.26,
    -20.32,
    7.85,
    -106.52,
    royalBlueAcpMat
  );
  chamferBlueBand.rotation.y = Math.PI / 4;
  addBox(mainBldgGroup, 6.95, 2.75, 0.26, -15.68, 7.85, -107.68, royalBlueAcpMat);

  // Iconic Oval "Jackal Holidays" Royal-Blue/Red/Gold Crest Emblem on BOTH West & North Faces!
  const westEmblem = createOvalAtlasMesh(1.38, 0.72, emblemTile);
  westEmblem.position.set(-21.66, 7.15, -99.85);
  westEmblem.rotation.y = -Math.PI / 2;
  mainBldgGroup.add(westEmblem);

  const northEmblem = createOvalAtlasMesh(1.22, 0.64, emblemTile);
  northEmblem.position.set(-20.46, 7.65, -106.66);
  northEmblem.rotation.y = -Math.PI * 0.75; // Faces directly NW toward Jl. Dipati Ukur / Jl. Raden Patah corner!
  mainBldgGroup.add(northEmblem);

  // 3rd-Floor Horizontal Dark-Framed Office Windows (y = 9.5 .. 11.0m)
  // West face (South of blue diagonal, above Circle K — Photos 1 & 2)
  for (const wz of [-98.7, -96.9]) {
    addBox(mainBldgGroup, 0.14, 1.48, 1.55, -21.44, 10.25, wz, glassDarkMat);
    addBox(mainBldgGroup, 0.18, 0.08, 1.62, -21.46, 11.0, wz, darkSteelMat);
    addBox(mainBldgGroup, 0.18, 0.08, 1.62, -21.46, 9.5, wz, darkSteelMat);
    addBox(mainBldgGroup, 0.18, 1.5, 0.07, -21.46, 10.25, wz, darkSteelMat);
  }
  // West face North of diagonal + Chamfer + North face L3 windows (Photos 1, 2, 6)
  addBox(mainBldgGroup, 0.14, 1.45, 2.1, -21.44, 10.25, -104.1, glassDarkMat);
  addBox(mainBldgGroup, 0.18, 0.08, 2.18, -21.46, 10.98, -104.1, darkSteelMat);
  addBox(mainBldgGroup, 0.18, 0.08, 2.18, -21.46, 9.52, -104.1, darkSteelMat);

  const chamferWin = addBox(
    mainBldgGroup,
    2.45,
    1.45,
    0.14,
    -20.28,
    10.25,
    -106.48,
    glassDarkMat
  );
  chamferWin.rotation.y = Math.PI / 4;

  for (const wx of [-17.6, -14.4]) {
    addBox(mainBldgGroup, 2.6, 1.45, 0.14, wx, 10.25, -107.64, glassDarkMat);
    addBox(mainBldgGroup, 2.68, 0.08, 0.18, wx, 10.98, -107.66, darkSteelMat);
    addBox(mainBldgGroup, 2.68, 0.08, 0.18, wx, 9.52, -107.66, darkSteelMat);
    addBox(mainBldgGroup, 0.07, 1.48, 0.18, wx, 10.25, -107.66, darkSteelMat);
  }

  // Open Recessed Ground-Floor Shuttle Terminal (y = 1.15 .. 4.35m)
  // Rear ticketing core & glass waiting lounge recessed 2.8m inward
  addBox(mainBldgGroup, 6.2, 3.25, 8.6, -15.3, DECK_Y + 1.625, -100.45, concretePlasterMat, true);
  // Glass waiting lounge facade facing West & North
  addBox(mainBldgGroup, 0.14, 2.75, 7.6, -18.45, DECK_Y + 1.4, -100.6, glassDarkMat);
  addBox(mainBldgGroup, 5.4, 2.75, 0.14, -15.5, DECK_Y + 1.4, -104.8, glassDarkMat);
  // Terminal ceiling soffit light strips (warm bright recessed illumination)
  for (const lz of [-103.6, -100.8, -98.0]) {
    addBox(mainBldgGroup, 2.4, 0.06, 0.24, -19.9, 4.3, lz, terminalLightMat);
  }
  for (const lx of [-18.2, -15.2]) {
    addBox(mainBldgGroup, 0.24, 0.06, 2.2, lx, 4.3, -106.2, terminalLightMat);
  }

  // Sturdy ground-floor structural columns supporting overhanging upper floors
  const colPositions: Array<[number, number, boolean]> = [
    [-21.1, -96.5, false],
    [-21.1, -100.6, false],
    [-21.1, -104.9, true],
    [-18.8, -107.25, true],
    [-15.4, -107.25, true],
    [-12.4, -107.25, true],
  ];
  for (const [cx, cz, isBlue] of colPositions) {
    addBox(
      mainBldgGroup,
      0.52,
      3.25,
      0.52,
      cx,
      DECK_Y + 1.625,
      cz,
      isBlue ? royalBlueAcpMat : concretePlasterMat,
      true
    );
  }

  // Hanging Black Terminal Bay Signs: DROP OFF (West) & JALUR 1 .. JALUR 4 (North/NW)
  const addHangingBaySign = (
    x: number,
    z: number,
    rotY: number,
    tile: SignAtlasTile
  ) => {
    const signMesh = signAtlas.createSignMesh(1.08, 0.38, tile, trackGeo);
    signMesh.position.set(x, 3.96, z);
    signMesh.rotation.y = rotY;
    mainBldgGroup.add(signMesh);
    // Two slim suspension rods
    addBox(mainBldgGroup, 0.03, 0.26, 0.03, x, 4.22, z, darkSteelMat);
  };
  addHangingBaySign(-21.25, -98.6, -Math.PI / 2, baySignTiles.dropOff);
  addHangingBaySign(-20.4, -106.25, -Math.PI * 0.75, baySignTiles.jalur1);
  addHangingBaySign(-17.7, -107.42, Math.PI, baySignTiles.jalur2);
  addHangingBaySign(-15.1, -107.42, Math.PI, baySignTiles.jalur3);
  addHangingBaySign(-12.8, -107.42, Math.PI, baySignTiles.jalur4);

  // =========================================================================
  // 6. 3-STORY WHITE OFFICE & SHUTTLE GARAGE EXTENSION WING (East side, Photos 6, 8, 9, 10)
  //    (x = -12.2 .. -5.6, z = -107.6 .. -96.2, flush with main corner building)
  // =========================================================================
  // Upper Floors 2 & 3 (y = 4.6 .. 11.7m)
  addBox(mainBldgGroup, 6.6, 7.1, 11.4, -8.9, 8.15, -101.9, acpWhiteMat, true);
  // Roof parapet trim & horizontal slab ledges between L1/L2/L3 (Photo 9)
  addBox(mainBldgGroup, 6.72, 0.35, 11.55, -8.9, 11.85, -101.9, concretePlasterMat);
  addBox(mainBldgGroup, 6.72, 0.22, 0.24, -8.9, 4.68, -107.68, concretePlasterMat);
  addBox(mainBldgGroup, 6.72, 0.22, 0.24, -8.9, 8.05, -107.68, concretePlasterMat);

  // Rhythmic dark-framed horizontal L2 & L3 office windows facing Jl. Raden Patah (Photo 9)
  for (const wy of [6.35, 9.75]) {
    for (const wx of [-10.9, -8.9, -6.9]) {
      addBox(mainBldgGroup, 1.65, 1.48, 0.14, wx, wy, -107.64, glassDarkMat);
      addBox(mainBldgGroup, 1.72, 0.08, 0.18, wx, wy + 0.75, -107.66, darkSteelMat);
      addBox(mainBldgGroup, 1.72, 0.08, 0.18, wx, wy - 0.75, -107.66, darkSteelMat);
      addBox(mainBldgGroup, 0.06, 1.5, 0.18, wx, wy, -107.66, darkSteelMat);
    }
  }
  // Small AC condenser units below L2 sill (Photo 9)
  addBox(mainBldgGroup, 0.62, 0.42, 0.28, -9.6, 5.18, -107.76, vanWhiteMat);
  addBox(mainBldgGroup, 0.62, 0.42, 0.28, -8.2, 5.18, -107.76, vanWhiteMat);

  // Ground-floor recessed shuttle garage (y = 1.15 .. 4.6m)
  // Rear garage wall & East side wall (open North front for exit ramp & JALUR 7!)
  addBox(mainBldgGroup, 6.6, 3.45, 2.4, -8.9, DECK_Y + 1.725, -97.4, concretePlasterMat, true);
  addBox(mainBldgGroup, 0.4, 3.45, 9.0, -5.8, DECK_Y + 1.725, -103.1, concretePlasterMat, true);
  // Blue structural pilasters framing the main exit bay (exact Photo 9!)
  addBox(mainBldgGroup, 0.42, 3.45, 0.48, -10.85, DECK_Y + 1.725, -107.4, royalBlueAcpMat, true);
  addBox(mainBldgGroup, 0.42, 3.45, 0.48, -6.95, DECK_Y + 1.725, -107.4, royalBlueAcpMat, true);
  // Garage ceiling light
  addBox(mainBldgGroup, 2.8, 0.06, 0.26, -8.9, 4.45, -103.8, terminalLightMat);

  // JALUR 7 hanging sign on West bay of white wing (Photo 9)
  addHangingBaySign(-11.55, -107.42, Math.PI, baySignTiles.jalur7);

  // Iconic Purple-Blue Safety Banner above the main exit garage bay (Photo 9 & 10)
  const safetyBannerMesh = signAtlas.createSignMesh(3.55, 0.78, safetyBannerTile, trackGeo);
  safetyBannerMesh.position.set(-8.9, 4.02, -107.68);
  safetyBannerMesh.rotation.y = Math.PI;
  mainBldgGroup.add(safetyBannerMesh);

  // =========================================================================
  // 7. POS SATPAM GUARD BOOTH & "DILARANG MASUK" SIGN AT NE EXIT RAMP (Photos 8 & 9)
  // =========================================================================
  // Guard booth East of NE exit ramp (x = -7.0 .. -5.65, z = -112.1 .. -109.9)
  addBox(mainBldgGroup, 1.35, 2.38, 2.15, -6.32, 1.19, -111.0, concretePlasterMat, true);
  addBox(mainBldgGroup, 1.62, 0.14, 2.48, -6.36, 2.44, -111.05, darkSteelMat, true);
  // Guard door & window facing North/West
  addBox(mainBldgGroup, 0.72, 1.85, 0.08, -6.48, 0.98, -112.1, warmWoodMat);
  addBox(mainBldgGroup, 0.46, 0.78, 0.08, -5.88, 1.56, -112.1, glassDarkMat);
  const satpamPlaque = signAtlas.createSignMesh(0.46, 0.28, posSatpamTile, trackGeo);
  satpamPlaque.position.set(-5.88, 2.12, -112.12);
  satpamPlaque.rotation.y = Math.PI;
  mainBldgGroup.add(satpamPlaque);

  // Gate pier flanking East side of NE Exit Ramp + Red Circular "DILARANG MASUK" sign (Photos 8 & 9)
  addBox(mainBldgGroup, 0.36, 2.05, 0.36, -7.12, 1.025, -111.95, concretePlasterMat, true);
  const dilarangDisc = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 18)),
    accentRedMat
  );
  dilarangDisc.rotation.x = Math.PI / 2;
  dilarangDisc.position.set(-7.12, 1.86, -112.16);
  mainBldgGroup.add(dilarangDisc);
  // Crisp white horizontal "NO ENTRY" bar across red disc
  addBox(mainBldgGroup, 0.34, 0.09, 0.06, -7.12, 1.86, -112.18, vanWhiteMat);

  // =========================================================================
  // 8. FLEET OF 6 CUSTOM STATIC JACKAL HOLIDAYS TOYOTA HIACE SHUTTLE VANS
  // =========================================================================
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 14));
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.24, 12));
  hubGeo.rotateZ(Math.PI / 2);

  const vanBodyGeo = trackGeo(new THREE.BoxGeometry(1.86, 1.66, 4.78));
  const vanRoofGeo = trackGeo(new THREE.BoxGeometry(1.74, 0.2, 4.35));
  const vanNoseGeo = trackGeo(new THREE.BoxGeometry(1.82, 0.62, 0.56));
  const vanWindshieldGeo = trackGeo(new THREE.BoxGeometry(1.74, 0.72, 0.08));
  const vanRearWinGeo = trackGeo(new THREE.BoxGeometry(1.66, 0.68, 0.08));
  const vanGrilleGeo = trackGeo(new THREE.BoxGeometry(1.18, 0.26, 0.06));
  const vanHeadlightGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.18, 0.06));
  const vanTaillightGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.44, 0.06));
  const vanPlateGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.13, 0.05));

  const addJackalHiAce = (
    x: number,
    y: number,
    z: number,
    rotY: number,
    pitchX: number,
    liveryTile: SignAtlasTile
  ) => {
    const van = new THREE.Group();
    van.position.set(x, y, z);
    van.rotation.order = 'YXZ';
    van.rotation.y = rotY;
    van.rotation.x = pitchX;

    // Main pearl-white HiAce body (+Z is front of van)
    const body = new THREE.Mesh(vanBodyGeo, vanWhiteMat);
    body.position.set(0, 1.18, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    van.add(body);

    const roof = new THREE.Mesh(vanRoofGeo, vanWhiteMat);
    roof.position.set(0, 2.08, -0.06);
    van.add(roof);

    const nose = new THREE.Mesh(vanNoseGeo, vanWhiteMat);
    nose.position.set(0, 0.72, 2.38);
    van.add(nose);

    // Front sloped windshield & rear window
    const ws = new THREE.Mesh(vanWindshieldGeo, glassDarkMat);
    ws.position.set(0, 1.56, 2.43);
    ws.rotation.x = -0.22;
    van.add(ws);

    const rw = new THREE.Mesh(vanRearWinGeo, glassDarkMat);
    rw.position.set(0, 1.56, -2.41);
    van.add(rw);

    // Silver front grille, headlights, yellow commercial plate & red taillights
    const grille = new THREE.Mesh(vanGrilleGeo, galvSilverMat);
    grille.position.set(0, 0.84, 2.67);
    van.add(grille);

    for (const hx of [-0.7, 0.7]) {
      const hl = new THREE.Mesh(vanHeadlightGeo, terminalLightMat);
      hl.position.set(hx, 0.88, 2.67);
      van.add(hl);
      const tl = new THREE.Mesh(vanTaillightGeo, accentRedMat);
      tl.position.set(hx * 1.12, 0.94, -2.41);
      van.add(tl);
    }

    const frontPlate = new THREE.Mesh(vanPlateGeo, accentYellowMat);
    frontPlate.position.set(0, 0.56, 2.68);
    van.add(frontPlate);
    const rearPlate = new THREE.Mesh(vanPlateGeo, accentYellowMat);
    rearPlate.position.set(0, 0.68, -2.41);
    van.add(rearPlate);

    // Signature rainbow diagonal side livery on BOTH sides via SignAtlas
    for (const side of [-0.942, 0.942]) {
      const panel = signAtlas.createSignMesh(4.56, 1.54, liveryTile, trackGeo);
      panel.position.set(side, 1.2, -0.02);
      panel.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      van.add(panel);
    }

    // 4 wheels with silver hubcaps
    for (const [wx, wz] of [
      [-0.86, 1.52],
      [0.86, 1.52],
      [-0.86, -1.48],
      [0.86, -1.48],
    ] as const) {
      const tire = new THREE.Mesh(wheelGeo, tireBlackMat);
      tire.position.set(wx, 0.33, wz);
      van.add(tire);
      const hub = new THREE.Mesh(hubGeo, galvSilverMat);
      hub.position.set(wx, 0.33, wz);
      van.add(hub);
    }

    mainBldgGroup.add(van);
  };

  // Van 1 (JH-186): Angled on the sloped West Entry Ramp right beside Circle K (exact Photos 1 & 2!)
  addJackalHiAce(-25.1, 0.58, -98.05, Math.PI * 0.44, -0.145, vanLivery186Tile);
  // Van 2 (JH-209): Parked on elevated deck right behind "JACKAL HOLIDAYS" cutout letters (Photos 4, 5, 6)
  addJackalHiAce(-24.4, DECK_Y, -109.2, -Math.PI * 0.5, 0, vanLivery209Tile);
  // Van 3 (JH-186): Parked in West shuttle bay JALUR 1 facing West
  addJackalHiAce(-24.3, DECK_Y, -104.2, -Math.PI * 0.5, 0, vanLivery186Tile);
  // Van 4 (JH-209): Parked on elevated deck along North retaining wall behind JALUR 2/3 (Photos 5, 6, 8)
  addJackalHiAce(-18.2, DECK_Y, -109.2, -Math.PI * 0.5, 0, vanLivery209Tile);
  // Van 5 (JH-186): Parked inside East white-wing garage bay facing North toward exit (Photo 9)
  addJackalHiAce(-8.9, DECK_Y, -102.6, Math.PI, 0, vanLivery186Tile);
  // Van 6 (JH-209): Descending the sloped NE Exit Ramp onto Jl. Raden Patah (Photos 8 & 9)
  addJackalHiAce(-8.9, 0.68, -109.5, Math.PI, 0.21, vanLivery209Tile);

  // =========================================================================
  // 9. CORNER BILLBOARD ("YOGYA"), "traveloka" ARCH & BANDUNG PKL FOOD CARTS
  // =========================================================================
  // 9A. Red Vertical "Selalu ada YOGYA di antara kita" Corner Billboard (Photos 3, 4, 11)
  const yogyaGroup = new THREE.Group();
  yogyaGroup.position.set(-29.05, 0, -110.25);
  yogyaGroup.rotation.y = -Math.PI * 0.22; // Angled nicely toward Jl. Dipati Ukur & Jl. Raden Patah corner
  const yogyaPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 8)),
    darkSteelMat
  );
  yogyaPole.position.set(0, 1.8, 0);
  yogyaPole.castShadow = true;
  yogyaGroup.add(yogyaPole);
  addBox(yogyaGroup, 1.68, 2.32, 0.14, 0, 3.95, 0, darkSteelMat, true);
  const yogyaFront = signAtlas.createSignMesh(1.58, 2.22, yogyaBillboardTile, trackGeo);
  yogyaFront.position.set(0, 3.95, -0.08);
  yogyaFront.rotation.y = Math.PI;
  yogyaGroup.add(yogyaFront);
  const yogyaBack = signAtlas.createSignMesh(1.58, 2.22, yogyaBillboardTile, trackGeo);
  yogyaBack.position.set(0, 3.95, 0.08);
  yogyaGroup.add(yogyaBack);
  mainBldgGroup.add(yogyaGroup);

  // 9B. Blue "traveloka" Arch Totem Sign beside West Entry Ramp (Photos 3, 11)
  addBox(mainBldgGroup, 0.24, 2.45, 0.72, -28.25, 1.225, -100.25, accentBlueMat, true);
  const travArchCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14)),
    accentBlueMat
  );
  travArchCap.rotation.z = Math.PI / 2;
  travArchCap.position.set(-28.25, 2.45, -100.25);
  mainBldgGroup.add(travArchCap);
  const travFront = signAtlas.createSignMesh(0.66, 2.35, travelokaTile, trackGeo);
  travFront.position.set(-28.39, 1.32, -100.25);
  travFront.rotation.y = -Math.PI / 2;
  mainBldgGroup.add(travFront);

  // 9C. Authentic Bandung PKL Food Carts (Gerobaks) — strictly on sidewalk (x >= -29.5, z >= -112.8)
  const cartWheelGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.07, 12));
  cartWheelGeo.rotateX(Math.PI / 2);

  const addPklCart = (
    x: number,
    z: number,
    rotY: number,
    bodyMat: THREE.Material,
    roofMat: THREE.Material,
    bannerTile: SignAtlasTile,
    opts?: { mini?: boolean; umbrella?: boolean; glassTop?: boolean }
  ) => {
    const cart = new THREE.Group();
    cart.position.set(x, 0.06, z);
    cart.rotation.y = rotY;
    const len = opts?.mini ? 1.15 : 1.55;
    const wid = opts?.mini ? 0.68 : 0.82;
    const baseH = opts?.mini ? 0.72 : 0.86;

    // Lower cart cabinet
    addBox(cart, len, baseH, wid, 0, 0.3 + baseH * 0.5, 0, bodyMat);
    // Front banner facing -Z in cart local space
    const banner = signAtlas.createSignMesh(len * 0.92, baseH * 0.82, bannerTile, trackGeo);
    banner.position.set(0, 0.3 + baseH * 0.5, -wid * 0.5 - 0.015);
    banner.rotation.y = Math.PI;
    cart.add(banner);

    // Spoked-style pushcart wheels
    for (const wx of [-len * 0.34, len * 0.34]) {
      const wMesh = new THREE.Mesh(cartWheelGeo, tireBlackMat);
      wMesh.position.set(wx, 0.28, -wid * 0.44);
      cart.add(wMesh);
    }

    if (!opts?.mini) {
      // Upper showcase frame (glass or open stall) + canopy roof
      const topY = 0.3 + baseH;
      if (opts?.glassTop !== false) {
        addBox(cart, len * 0.94, 0.66, wid * 0.88, 0, topY + 0.33, 0, glassDarkMat);
      }
      for (const px of [-len * 0.46, len * 0.46]) {
        for (const pz of [-wid * 0.42, wid * 0.42]) {
          addBox(cart, 0.045, 0.84, 0.045, px, topY + 0.42, pz, galvSilverMat);
        }
      }
      addBox(cart, len + 0.26, 0.09, wid + 0.28, 0, topY + 0.86, 0, roofMat);
    } else {
      // Mini coffee cart red/white display accents on top counter
      addBox(cart, 0.28, 0.24, 0.24, -0.22, 0.3 + baseH + 0.12, 0, accentRedMat);
      addBox(cart, 0.22, 0.28, 0.22, 0.24, 0.3 + baseH + 0.14, 0, vanWhiteMat);
    }

    if (opts?.umbrella) {
      // Blue "Le Minerale" sidewalk vendor umbrella
      addBox(cart, 0.05, 2.35, 0.05, 0.1, 1.18, 0.35, galvSilverMat);
      const canopy = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(1.18, 0.42, 8)),
        accentBlueMat
      );
      canopy.position.set(0.1, 2.42, 0.35);
      cart.add(canopy);
    }

    mainBldgGroup.add(cart);
  };

  // West sidewalk PKL carts (facing West -X -> rotY = +Math.PI/2 so cart -Z faces -X!)
  addPklCart(-29.0, -101.2, Math.PI / 2, vanWhiteMat, accentRedMat, kpapsTile, { mini: true });
  addPklCart(-28.95, -103.8, Math.PI / 2, galvSilverMat, galvSilverMat, sempolTile, { umbrella: true });
  addPklCart(-28.95, -106.9, Math.PI / 2, accentBlueMat, accentBlueMat, cirengTile);
  addPklCart(-28.9, -109.3, Math.PI / 2, accentYellowMat, accentYellowMat, crepesTile);

  // North sidewalk PKL carts along Jl. Raden Patah (facing North -Z -> rotY = 0!)
  addPklCart(-25.8, -112.25, 0, warmWoodMat, accentBlueMat, telorTile);
  addPklCart(-22.5, -112.25, 0, vanWhiteMat, accentBlueMat, sempolTile);
  addPklCart(-19.7, -112.25, 0, accentBlueMat, accentBlueMat, nasiKuningTile);

  // Shaded Concrete Corner Warung / Kiosk against North retaining wall (Photos 6 & 7)
  addBox(mainBldgGroup, 2.3, 2.35, 1.35, -17.3, 1.175, -111.75, concretePlasterMat, true);
  addBox(mainBldgGroup, 2.65, 0.12, 1.95, -17.3, 2.38, -111.95, vanWhiteMat);
  // Open front dark recess + colorful snack rows inside warung
  addBox(mainBldgGroup, 1.75, 1.85, 0.18, -17.3, 1.05, -112.38, darkSteelMat);
  addBox(mainBldgGroup, 0.48, 1.52, 0.12, -16.75, 0.92, -112.44, accentBlueMat); // Beverage chiller
  addBox(mainBldgGroup, 0.95, 0.22, 0.1, -17.65, 1.38, -112.44, accentRedMat); // Snack rack top
  addBox(mainBldgGroup, 0.95, 0.22, 0.1, -17.65, 1.02, -112.44, accentYellowMat); // Snack rack mid

  // =========================================================================
  // 10. LUSH TROPICAL SHADE TREES (W/ STAGHORN FERN) & RETAINING-WALL BUSHES
  //     (Single InstancedMesh for ALL foliage clusters = 1 draw call!)
  // =========================================================================
  const leafClusterGeo = trackGeo(buildCrossedLeafClusterGeo());
  const foliageCards: Array<{ matrix: THREE.Matrix4; colorHex: number }> = [];
  const dummy = new THREE.Object3D();
  const canopyPalette = [0x1f4f22, 0x2d682b, 0x3f8034, 0x56963e] as const;

  const addTropicalTree = (
    tx: number,
    tz: number,
    trunkH: number,
    canopyR: number,
    seed: number,
    withStaghornFern = false
  ) => {
    const trunk = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18, 0.28, trunkH, 7)),
      barkMat
    );
    trunk.position.set(tx, trunkH * 0.5, tz);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    mainBldgGroup.add(trunk);

    // 2 diverging upper boughs
    for (const [ang, tilt] of [
      [seed * 1.1, 0.34],
      [seed * 1.1 + 2.4, -0.32],
    ] as const) {
      const bough = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.09, 0.15, trunkH * 0.45, 6)),
        barkMat
      );
      bough.position.set(
        tx + Math.cos(ang) * 0.55,
        trunkH * 0.88,
        tz + Math.sin(ang) * 0.55
      );
      bough.rotation.z = tilt;
      bough.rotation.y = ang;
      mainBldgGroup.add(bough);
    }

    // Lush crossed-card botanical canopy
    const cardCount = 22;
    for (let i = 0; i < cardCount; i += 1) {
      const phi = (i * 2.39996 + seed) % (Math.PI * 2);
      const frac = (i + 0.5) / cardCount;
      const rad = canopyR * Math.sqrt(frac) * 0.92;
      const cy = trunkH + 0.65 + (1 - frac) * 2.4 + ((i % 3) - 1) * 0.42;
      const sc = 1.65 + (i % 4) * 0.36;
      dummy.position.set(tx + Math.cos(phi) * rad, cy, tz + Math.sin(phi) * rad);
      dummy.rotation.set(((i % 5) - 2) * 0.16, phi, ((i % 3) - 1) * 0.16);
      dummy.scale.set(sc, sc * 0.88, sc);
      dummy.updateMatrix();
      foliageCards.push({
        matrix: dummy.matrix.clone(),
        colorHex: canopyPalette[(i + seed) % canopyPalette.length],
      });
    }

    if (withStaghornFern) {
      // Iconic Staghorn fern (tanduk rusa) hugging the West corner tree trunk (exact Photos 1 & 2!)
      for (let f = 0; f < 5; f += 1) {
        const a = f * 1.25;
        dummy.position.set(tx + Math.cos(a) * 0.28, 2.65 + (f % 2) * 0.18, tz + Math.sin(a) * 0.28);
        dummy.rotation.set(0.32, a, 0.22);
        dummy.scale.set(0.72, 0.85, 0.72);
        dummy.updateMatrix();
        foliageCards.push({ matrix: dummy.matrix.clone(), colorHex: 0x5ea13c });
      }
    }
  };

  // 4 signature Bandung street shade trees around Jackal Holidays
  addTropicalTree(-28.55, -99.75, 5.4, 3.1, 1, true); // West corner tree w/ Staghorn fern (Photos 1 & 2)
  addTropicalTree(-27.25, -111.75, 5.8, 3.2, 2); // NW corner tree beside crepes & Telor Gulung
  addTropicalTree(-20.9, -111.8, 5.6, 3.0, 3); // North tree beside Nasi Kuning & cutout letters
  addTropicalTree(-12.6, -111.85, 5.2, 2.9, 4); // North-East garden tree beside exit ramp (Photos 7 & 8)

  // Broad-leaf tropical bushes lining the Jl. Raden Patah retaining wall (x = -15.8 .. -10.9, exact Photo 7!)
  for (let i = 0; i < 24; i += 1) {
    const t = i / 23;
    const bx = -15.7 + t * 4.7;
    const bz = -112.15 + ((i % 3) - 1) * 0.22;
    const by = 0.42 + (i % 3) * 0.22;
    const sc = 0.78 + (i % 4) * 0.16;
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(((i % 5) - 2) * 0.14, i * 1.12, ((i % 3) - 1) * 0.14);
    dummy.scale.set(sc, sc * 0.9, sc);
    dummy.updateMatrix();
    foliageCards.push({
      matrix: dummy.matrix.clone(),
      colorHex: canopyPalette[i % canopyPalette.length],
    });
  }

  const foliageInst = new THREE.InstancedMesh(
    leafClusterGeo,
    foliageLeafMat,
    foliageCards.length
  );
  foliageInst.castShadow = true;
  foliageInst.receiveShadow = true;
  const tmpColor = new THREE.Color();
  for (let i = 0; i < foliageCards.length; i += 1) {
    foliageInst.setMatrixAt(i, foliageCards[i].matrix);
    tmpColor.setHex(foliageCards[i].colorHex);
    foliageInst.setColorAt(i, tmpColor);
  }
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  mainBldgGroup.add(foliageInst);

  // =========================================================================
  // 11. CLEAN IDEMPOTENT DISPOSAL
  // =========================================================================
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    signAtlas.dispose();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
    geometries.length = 0;
    materials.length = 0;
    textures.length = 0;
  };

  return {
    group: rootGroup,
    dispose,
    signAtlasOverflow: signAtlas.hasOverflowed(),
  };
}
