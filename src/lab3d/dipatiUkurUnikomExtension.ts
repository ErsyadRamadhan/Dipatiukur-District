import * as THREE from 'three';
import {
  createBotanicalFoliageMaterial,
  createBotanicalLeafClusterTexture,
  createCrossedBotanicalCardGeometry,
} from './CourtyardVisualAssets';
import type { InteractablePart } from '../store/useLabStore';
import type { OpenSourceCarManager } from './OpenSourceCarLoader';
import { createRealisticPortal } from './RealisticPortalMesh';

export interface DipatiUkurUnikomHandle {
  group: THREE.Group;
  vehicleGroups: THREE.Object3D[];
  update: (timeSec: number) => void;
  dispose: () => void;
}

const ROAD_SURFACE_Y = -0.14;
const ROAD_BASE_Y = -2.55;

function safeCanvas(
  w: number,
  h: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return null;
  return { canvas, ctx };
}

function makeTex(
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
 * Builds the extended realistic 3D Jl. Dipati Ukur corridor from Warmindo Betuah (x=64)
 * all the way to Kampus UNIKOM (Jl. Dipati Ukur No. 112-116, x=113..154),
 * featuring student-district rukos, street signs, shady trees, zebra cross, Bandung Angkot,
 * and the iconic 16-story UNIKOM Smart Building + Miracle Wing + clickable campus entrance.
 */
export function buildDipatiUkurUnikomExtension(
  parent: THREE.Object3D,
  interactables?: THREE.Object3D[],
  carManager?: OpenSourceCarManager
): DipatiUkurUnikomHandle {
  const root = new THREE.Group();
  root.name = 'BetuahDipatiUkurUnikomCorridor';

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
  // 1. SHARED ARCHITECTURAL MATERIALS
  // =========================================================================
  const unikomBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0046a8, roughness: 0.34, metalness: 0.18 })
  );
  const unikomBrightBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0b66e4, roughness: 0.32, metalness: 0.22 })
  );
  const whiteFacadeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.52, metalness: 0.06 })
  );
  const offWhiteWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6e8ec, roughness: 0.84, metalness: 0.02 })
  );
  const whiteSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45, metalness: 0.24 })
  );
  const darkIronMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.56, metalness: 0.55 })
  );
  const silverAluMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.72 })
  );
  const darkGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x162438, roughness: 0.16, metalness: 0.48 })
  );
  const warmLobbyGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.35,
    })
  );
  const graniteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.62, metalness: 0.12 })
  );
  const plazaTileMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdbe4ef, roughness: 0.78, metalness: 0.04 })
  );
  const concreteCurbMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb6bbc2, roughness: 0.88 })
  );
  const zebraWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const darkRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.82 })
  );
  const greyPoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x717882, roughness: 0.52, metalness: 0.45 })
  );
  const trunkMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x423226 }));
  const soilMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x3b2f24 }));
  const extBotanicalLeafTex = createBotanicalLeafClusterTexture();
  if (extBotanicalLeafTex) trackTex(extBotanicalLeafTex);
  const leafPalette = [
    trackMat(createBotanicalFoliageMaterial(extBotanicalLeafTex, 0x5c8c48, 0.86)),
    trackMat(createBotanicalFoliageMaterial(extBotanicalLeafTex, 0x7cb256, 0.82)),
    trackMat(createBotanicalFoliageMaterial(extBotanicalLeafTex, 0x9ed268, 0.8)),
  ];

  // =========================================================================
  // 2. PROCEDURAL SIGNAGE & SMART BUILDING CURTAIN-WALL TEXTURES
  // =========================================================================

  // 2A. UNIKOM Smart Building 16-Story Blue Reflective Curtain-Wall Facade
  let smartBuildingGlassTex: THREE.CanvasTexture | null = null;
  const sbC = safeCanvas(512, 1024);
  if (sbC) {
    const { canvas, ctx } = sbC;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, 1024);
    skyGrad.addColorStop(0, '#1e4fa3');
    skyGrad.addColorStop(0.45, '#123678');
    skyGrad.addColorStop(1, '#0b224f');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, 512, 1024);

    // 16 distinct office/classroom floor bands with spandrel panels & window reflections
    const floors = 16;
    const floorH = 1024 / floors;
    const cols = 8;
    const colW = 512 / cols;
    for (let f = 0; f < floors; f++) {
      const y = f * floorH;
      // Silver-blue structural spandrel band
      ctx.fillStyle = '#d7e3f4';
      ctx.fillRect(0, y, 512, 10);
      ctx.fillStyle = '#091b3d';
      ctx.fillRect(0, y + 10, 512, 6);

      for (let c = 0; c < cols; c++) {
        const x = c * colW;
        const winGrad = ctx.createLinearGradient(x, y + 16, x + colW, y + floorH);
        const lit = (f * 7 + c * 5) % 5 === 0;
        winGrad.addColorStop(0, lit ? '#60a5fa' : '#2563eb');
        winGrad.addColorStop(0.55, lit ? '#3b82f6' : '#163b7a');
        winGrad.addColorStop(1, '#0f2857');
        ctx.fillStyle = winGrad;
        ctx.fillRect(x + 4, y + 16, colW - 8, floorH - 20);

        // Diagonal specular cloud reflection sheen
        ctx.fillStyle = 'rgba(219, 234, 254, 0.14)';
        ctx.beginPath();
        ctx.moveTo(x + 6, y + 18);
        ctx.lineTo(x + colW * 0.65, y + 18);
        ctx.lineTo(x + 6, y + floorH - 8);
        ctx.closePath();
        ctx.fill();
      }
    }
    smartBuildingGlassTex = trackTex(makeTex(canvas, 1, 1, true));
  }

  // 2B. Monumental "UNIVERSITAS KOMPUTER INDONESIA (UNIKOM)" Signboard
  let unikomMonumentTex: THREE.CanvasTexture | null = null;
  const umC = safeCanvas(1024, 320);
  if (umC) {
    const { canvas, ctx } = umC;
    ctx.fillStyle = '#003888';
    ctx.fillRect(0, 0, 1024, 320);
    ctx.fillStyle = '#0046A8';
    ctx.fillRect(14, 14, 996, 292);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, 988, 284);

    // Emblem square on left
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(46, 62, 160, 196);
    ctx.fillStyle = '#0046A8';
    ctx.fillRect(58, 74, 136, 172);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(94, 108);
    ctx.lineTo(94, 178);
    ctx.arc(126, 178, 32, Math.PI, 0, true);
    ctx.lineTo(158, 108);
    ctx.stroke();
    ctx.fillStyle = '#93C5FD';
    ctx.fillRect(114, 102, 24, 16);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 72px "Segoe UI", Arial, sans-serif';
    ctx.fillText('UNIKOM', 238, 128);
    ctx.fillStyle = '#DBEAFE';
    ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
    ctx.fillText('UNIVERSITAS KOMPUTER INDONESIA', 238, 184);
    ctx.fillStyle = '#FCD34D';
    ctx.font = 'bold 26px "Consolas", monospace';
    ctx.fillText('Jl. Dipati Ukur No. 112 - 116 · Bandung', 238, 236);
    ctx.fillStyle = '#93C5FD';
    ctx.font = 'bold 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText('SMART BUILDING · QUALITY IS OUR TRADITION', 238, 276);

    unikomMonumentTex = trackTex(makeTex(canvas, 1, 1, true));
  }

  // 2C. Glowing Rooftop Crown Sign "UNIKOM" (readable down Jl. Dipati Ukur from Betuah!)
  let unikomRoofSignTex: THREE.CanvasTexture | null = null;
  const urC = safeCanvas(1024, 256);
  if (urC) {
    const { canvas, ctx } = urC;
    ctx.fillStyle = '#0046A8';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 1024, 16);
    ctx.fillRect(0, 240, 1024, 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 138px "Arial Black", "Segoe UI", sans-serif';
    ctx.fillText('UNIKOM', 512, 114);
    ctx.fillStyle = '#BAE6FD';
    ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
    ctx.fillText('SMART BUILDING · DIPATI UKUR', 512, 204);
    unikomRoofSignTex = trackTex(makeTex(canvas, 1, 1, true));
  }

  // 2D. Indonesian Green Street Nameplate "JL. DIPATI UKUR"
  let dipatiSignTex: THREE.CanvasTexture | null = null;
  const dsC = safeCanvas(512, 160);
  if (dsC) {
    const { canvas, ctx } = dsC;
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 140);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 48px "Segoe UI", Arial, sans-serif';
    ctx.fillText('JL. DIPATI UKUR', 256, 78);
    ctx.fillStyle = '#dcfce7';
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.fillText('KEC. COBLONG · KOTA BANDUNG', 256, 124);
    dipatiSignTex = trackTex(makeTex(canvas, 1, 1, true));
  }

  const makeShopSignMat = (
    bgHex: string,
    accentHex: string,
    title: string,
    subtitle: string,
    titleColor = '#ffffff'
  ): THREE.MeshStandardMaterial => {
    const sc = safeCanvas(512, 160);
    let tex: THREE.CanvasTexture | null = null;
    if (sc) {
      const { canvas, ctx } = sc;
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, 512, 160);
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 0, 512, 20);
      ctx.fillRect(0, 144, 512, 16);
      ctx.textAlign = 'center';
      ctx.fillStyle = titleColor;
      ctx.font = '900 42px "Segoe UI", Arial, sans-serif';
      ctx.fillText(title, 256, 76);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
      ctx.fillText(subtitle, 256, 122);
      tex = trackTex(makeTex(canvas, 1, 1, true));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: 0.42,
      })
    );
  };

  // =========================================================================
  // 3. JL. DIPATI UKUR COMMERCIAL CORRIDOR (x = 64..111, NORTH SIDE)
  // =========================================================================
  const shopsGroup = new THREE.Group();
  shopsGroup.name = 'DipatiUkurCommercialRow';

  interface ShopSpec {
    x: number;
    w: number;
    h: number;
    d: number;
    wallColor: number;
    awningColor: number;
    signBg: string;
    signAccent: string;
    title: string;
    subtitle: string;
    titleColor?: string;
  }

  const shops: ShopSpec[] = [
    {
      x: 67.5,
      w: 8.4,
      h: 9.6,
      d: 6.4,
      wallColor: 0xd8d3c8,
      awningColor: 0x1d4ed8,
      signBg: '#0f2d6e',
      signAccent: '#facc15',
      title: 'DU GRAPHICS',
      subtitle: 'FOTOKOPI · PRINT · JILID 24 JAM',
    },
    {
      x: 76.5,
      w: 8.2,
      h: 7.4,
      d: 6.2,
      wallColor: 0xb97a56,
      awningColor: 0x3b2416,
      signBg: '#29190e',
      signAccent: '#f59e0b',
      title: 'WARUNG KOPI DU',
      subtitle: 'KOPI SUSU · ROTI BAKAR · WIFI',
      titleColor: '#fde68a',
    },
    {
      x: 86.0,
      w: 9.2,
      h: 8.6,
      d: 6.5,
      wallColor: 0xf1f5f9,
      awningColor: 0xdc2626,
      signBg: '#0046a8',
      signAccent: '#dc2626',
      title: 'DU MART 24 JAM',
      subtitle: 'MINIMARKET · ATM · MINUMAN DINGIN',
      titleColor: '#fde047',
    },
    {
      x: 95.8,
      w: 8.8,
      h: 10.4,
      d: 6.6,
      wallColor: 0x475569,
      awningColor: 0x1e293b,
      signBg: '#111827',
      signAccent: '#38bdf8',
      title: 'DIPATI COFFEE',
      subtitle: 'CO-WORKING SPACE · MAHASISWA',
    },
    {
      x: 105.4,
      w: 8.6,
      h: 8.8,
      d: 6.2,
      wallColor: 0xedf5f0,
      awningColor: 0x15803d,
      signBg: '#14532d',
      signAccent: '#4ade80',
      title: 'APOTEK DIPATI UKUR',
      subtitle: 'OBAT RESEP · KLINIK PRATAMA',
    },
  ];

  for (const shop of shops) {
    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({ color: shop.wallColor, roughness: 0.8 })
    );
    const awningMat = trackMat(
      new THREE.MeshStandardMaterial({ color: shop.awningColor, roughness: 0.55 })
    );
    const totalH = shop.h - ROAD_BASE_Y;
    addBox(shopsGroup, shop.w, totalH, shop.d, shop.x, ROAD_BASE_Y + totalH / 2, 2.5, wallMat);

    // Ground-floor recessed glass shopfront
    addBox(shopsGroup, shop.w * 0.78, 2.6, 0.14, shop.x, 1.35, 5.72, darkGlassMat);
    // Upper floor windows
    for (let fy = 4.6; fy < shop.h - 1.1; fy += 2.8) {
      addBox(shopsGroup, shop.w * 0.66, 1.15, 0.14, shop.x, fy, 5.72, darkGlassMat);
    }
    // Overhanging storefront awning + printed signboard
    addBox(shopsGroup, shop.w + 0.18, 0.24, 1.45, shop.x, 3.18, 6.25, awningMat);
    const signMat = makeShopSignMat(
      shop.signBg,
      shop.signAccent,
      shop.title,
      shop.subtitle,
      shop.titleColor
    );
    const signMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(shop.w * 0.88, 1.12)),
      signMat
    );
    signMesh.position.set(shop.x, 3.85, 5.82);
    shopsGroup.add(signMesh);
  }
  root.add(shopsGroup);

  // =========================================================================
  // 4. STREET FURNITURE, GREEN STREET SIGNPOSTS, TREES, FENCE & ANGKOT #2
  // =========================================================================
  const corridorDetails = new THREE.Group();
  corridorDetails.name = 'DipatiUkurExtendedDetails';

  // Official green "JL. DIPATI UKUR" street signposts along North sidewalk edge
  const dipatiSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: dipatiSignTex ?? undefined,
      roughness: 0.36,
      side: THREE.DoubleSide,
    })
  );
  for (const sx of [55.8, 112.4]) {
    const pole = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.04, 0.045, 3.4, 8)),
      greyPoleMat
    );
    pole.position.set(sx, 1.7, 8.92);
    corridorDetails.add(pole);
    const board = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.42, 0.44)), dipatiSignMat);
    board.position.set(sx, 3.18, 8.96);
    corridorDetails.add(board);
  }

  // Zebra Cross right in front of Kampus UNIKOM main plaza (x = 124.2..131.8)
  for (let zx = 124.5; zx <= 131.5; zx += 1.0) {
    const stripe = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.55, 7.6)), zebraWhiteMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(zx, ROAD_SURFACE_Y + 0.012, 13.66);
    corridorDetails.add(stripe);
  }

  // Extended South-side Bandung Colonial White Fence & Institutional Pavilions (x = 66..158)
  const fenceZ = 20.68;
  addBox(corridorDetails, 92, 1.08, 0.24, 112, 0.54, fenceZ, offWhiteWallMat);
  addBox(corridorDetails, 92, 0.05, 0.05, 112, 2.34, fenceZ, whiteSteelMat);
  addBox(corridorDetails, 92, 0.05, 0.05, 112, 1.14, fenceZ, whiteSteelMat);
  for (let px = 68.3; px <= 156; px += 5.2) {
    addBox(corridorDetails, 0.36, 2.48, 0.36, px, 1.24, fenceZ, offWhiteWallMat);
    addBox(corridorDetails, 0.44, 0.1, 0.44, px, 2.52, fenceZ, offWhiteWallMat);
  }
  for (let gx = 66.8; gx <= 156; gx += 0.52) {
    addBox(corridorDetails, 0.03, 1.2, 0.03, gx, 1.74, fenceZ, whiteSteelMat);
  }

  // Institutional Bandung Colonial Buildings behind South fence (Unpad / Dipati Ukur row)
  const southPavilionXs = [72, 89, 107, 126, 144];
  for (const cx of southPavilionXs) {
    const bodyH = 5.4 - ROAD_BASE_Y;
    addBox(corridorDetails, 13.4, bodyH, 7.8, cx, ROAD_BASE_Y + bodyH / 2, 27.2, offWhiteWallMat);
    const roof = addBox(corridorDetails, 14.6, 0.3, 9.6, cx, 6.1, 26.8, darkRoofMat);
    roof.rotation.x = -0.18;
    addBox(corridorDetails, 10.2, 1.4, 5.2, cx, 6.6, 27.2, darkRoofMat);
    for (let wx = cx - 4.8; wx <= cx + 4.8; wx += 2.4) {
      addBox(corridorDetails, 1.1, 1.5, 0.1, wx, 2.4, 23.25, darkGlassMat);
    }
  }

  // Towering Shady Angsana Street Trees along South Sidewalk up to Kampus UNIKOM (alpha-cutout botanical cards!)
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.34, 1, 8));
  const crownGeo = trackGeo(createCrossedBotanicalCardGeometry(2.15));
  const extTreeXs = [67.5, 76.5, 85.5, 94.5, 103.5, 112.5, 121.5, 130.5, 139.5, 148.5];
  extTreeXs.forEach((tx, idx) => {
    const tz = 19.35 + (idx % 2) * 0.3;
    const tGroup = new THREE.Group();
    tGroup.name = 'DipatiUkurExtendedTree';
    tGroup.position.set(tx, 0, tz);
    addBox(tGroup, 1.55, 0.24, 1.45, 0, 0.12, 0, concreteCurbMat);
    addBox(tGroup, 1.35, 0.22, 1.25, 0, 0.14, 0, soilMat);
    const trunkH = 3.9 + (idx % 3) * 0.45;
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.scale.set(1, trunkH, 1);
    trunk.position.y = trunkH / 2;
    tGroup.add(trunk);
    const puffs: Array<[number, number, number, number, number]> = [
      [0, trunkH + 1.8, 0, 2.7, 1.65],
      [-1.5, trunkH + 1.25, -0.8, 1.9, 1.3],
      [1.5, trunkH + 1.35, -0.7, 1.9, 1.3],
      [0, trunkH + 1.15, -1.5, 1.85, 1.25],
    ];
    puffs.forEach(([px, py, pz, rx, ry], pi) => {
      const puff = new THREE.Mesh(crownGeo, leafPalette[(idx + pi) % leafPalette.length]);
      puff.scale.set(rx, ry, rx * 0.92);
      puff.position.set(px, py, pz);
      tGroup.add(puff);
    });
    corridorDetails.add(tGroup);
  });

  // Extended PJU Streetlights & Utility Poles + Overhead Wires from x = 60..148
  const extPoleXs = [60.0, 74.0, 88.0, 102.0, 116.0, 132.0, 146.0];
  for (let i = 1; i < extPoleXs.length; i++) {
    const px = extPoleXs[i];
    const poleH = 6.9 - ROAD_BASE_Y;
    const pole = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.08, 0.12, poleH, 10)),
      greyPoleMat
    );
    pole.position.set(px, ROAD_BASE_Y + poleH / 2, 9.05);
    corridorDetails.add(pole);
    // Streetlamp arm overhanging road
    addBox(corridorDetails, 0.08, 0.08, 1.35, px, 6.75, 9.7, greyPoleMat);
    addBox(corridorDetails, 0.28, 0.08, 0.48, px, 6.7, 10.3, darkIronMat);
  }
  for (let i = 0; i < extPoleXs.length - 1; i++) {
    const xA = extPoleXs[i];
    const xB = extPoleXs[i + 1];
    for (const [wy, sag] of [
      [4.75, 0.22],
      [5.1, 0.26],
      [6.2, 0.34],
    ] as const) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xA, wy, 9.08),
        new THREE.Vector3((xA + xB) / 2, wy - sag, 9.08),
        new THREE.Vector3(xB, wy, 9.08),
      ]);
      const wire = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(curve, 12, 0.015, 4, false)),
        darkIronMat
      );
      corridorDetails.add(wire);
    }
  }

  // Second Iconic Green Bandung Angkot cruising near Kampus UNIKOM (x = 100.2, facing -X)
  const angkot2 = new THREE.Group();
  angkot2.name = 'BetuahUnikomBandungAngkot';
  angkot2.position.set(100.2, ROAD_SURFACE_Y, 15.65);
  angkot2.rotation.y = -Math.PI / 2;
  const angkot2Fallback = new THREE.Group();
  angkot2Fallback.name = 'BetuahUnikomAngkotFallback';
  angkot2.add(angkot2Fallback);
  const angkotGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x158a55, roughness: 0.34, metalness: 0.24 })
  );
  const angkotOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.4 })
  );
  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88 }));
  addBox(angkot2Fallback, 1.62, 1.48, 3.65, 0, 1.08, -0.15, angkotGreenMat);
  addBox(angkot2Fallback, 1.66, 0.24, 3.1, 0, 0.84, -0.15, angkotOrangeMat);
  addBox(angkot2Fallback, 1.6, 0.72, 0.62, 0, 0.68, 1.92, angkotGreenMat);
  addBox(angkot2Fallback, 1.46, 0.64, 0.08, 0, 1.38, 1.78, darkGlassMat);
  addBox(angkot2Fallback, 1.65, 0.52, 2.75, 0, 1.42, -0.2, darkGlassMat);
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 14));
  for (const [wx, wz] of [
    [-0.78, 1.28],
    [0.78, 1.28],
    [-0.78, -1.24],
    [0.78, -1.24],
  ] as const) {
    const wMesh = new THREE.Mesh(wheelGeo, tireMat);
    wMesh.rotation.z = Math.PI / 2;
    wMesh.position.set(wx, 0.28, wz);
    angkot2Fallback.add(wMesh);
  }
  carManager?.registerSlot({
    carRoot: angkot2,
    drivable: true,
    fallbackGroup: angkot2Fallback,
    variant: 'VAN',
    bodyHex: 0x158a55,
    targetLength: 4.15,
    widthFactor: 0.84,
    heightFactor: 1.04,
    rimStyle: 'SILVER_ALLOY',
    castShadow: false,
  });
  corridorDetails.add(angkot2);

  root.add(corridorDetails);

  // =========================================================================
  // 5. KAMPUS UNIKOM — JL. DIPATI UKUR NO. 112-116 (SMART BUILDING + MIRACLE)
  // =========================================================================
  const unikomGroup = new THREE.Group();
  unikomGroup.name = 'BetuahUnikomCampus';

  // Paved Granite Front Forecourt Plaza (x in [112.5, 148], z in [3.4, 9.15])
  const plazaH = 0 - ROAD_BASE_Y;
  addBox(unikomGroup, 36, plazaH, 6.2, 130.5, ROAD_BASE_Y + plazaH / 2, 6.1, plazaTileMat);
  // Subtle UNIKOM Cobalt Blue inlaid plaza runway strips leading to main lobby
  addBox(unikomGroup, 0.26, 0.012, 4.8, 124.2, 0.008, 6.5, unikomBlueMat);
  addBox(unikomGroup, 0.26, 0.012, 4.8, 131.8, 0.008, 6.5, unikomBlueMat);

  // 5A. ICONIC 16-STORY UNIKOM SMART BUILDING (x = 128, z = -3.8, height ~39m)
  const smartTower = new THREE.Group();
  smartTower.name = 'BetuahUnikomSmartBuilding';
  const towerX = 128.0;
  const towerZ = -3.8;
  const towerW = 22.4;
  const towerD = 12.6;
  const towerH = 38.0;

  // Grounded deep foundation plinth
  addBox(
    smartTower,
    towerW + 0.6,
    -ROAD_BASE_Y + 0.2,
    towerD + 0.6,
    towerX,
    ROAD_BASE_Y / 2,
    towerZ,
    graniteMat
  );

  // Main blue reflective 16-story curtain-wall glass core
  const glassFacadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: smartBuildingGlassTex ?? undefined,
      roughness: 0.22,
      metalness: 0.45,
    })
  );
  const towerCoreMats: THREE.Material[] = [
    glassFacadeMat, // +X
    glassFacadeMat, // -X
    whiteFacadeMat, // roof
    graniteMat, // bottom
    glassFacadeMat, // +Z (facing Jl. Dipati Ukur)
    glassFacadeMat, // -Z
  ];
  const towerCore = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(towerW - 1.2, towerH, towerD - 0.8)),
    towerCoreMats
  );
  towerCore.position.set(towerX, towerH / 2, towerZ);
  smartTower.add(towerCore);

  // Crisp White Architectural Vertical Fins & Frame Columns (signature UNIKOM Smart Building look!)
  const finOffsets = [-10.8, -6.4, -2.2, 2.2, 6.4, 10.8];
  for (const fx of finOffsets) {
    const isOuter = Math.abs(fx) > 9;
    addBox(
      smartTower,
      isOuter ? 1.35 : 0.55,
      towerH + 1.4,
      isOuter ? towerD + 0.35 : 0.75,
      towerX + fx,
      (towerH + 1.4) / 2,
      isOuter ? towerZ : towerZ + towerD / 2 - 0.18,
      whiteFacadeMat
    );
  }
  // Horizontal accent floor ledges every 4 stories (L4, L8, L12, L16)
  for (const ly of [9.6, 19.2, 28.8, 37.8]) {
    addBox(
      smartTower,
      towerW + 0.75,
      0.55,
      towerD + 0.55,
      towerX,
      ly,
      towerZ,
      ly === 37.8 ? unikomBlueMat : whiteFacadeMat
    );
  }

  // Dramatic Cantilevered Rooftop Crown + Illuminated "UNIKOM" Signboard (visible from Betuah!)
  addBox(smartTower, towerW + 1.4, 3.2, 1.2, towerX, towerH + 1.9, towerZ + towerD / 2 + 0.25, unikomBlueMat);
  addBox(smartTower, towerW + 1.8, 0.45, towerD + 1.4, towerX, towerH + 3.65, towerZ, whiteFacadeMat);
  const roofSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: unikomRoofSignTex ?? undefined,
      emissive: 0x3b82f6,
      emissiveMap: unikomRoofSignTex ?? null,
      emissiveIntensity: 0.28,
      roughness: 0.3,
    })
  );
  // Front (+Z facing Jl. Dipati Ukur) AND West (-X facing directly down Jl. Dipati Ukur toward Betuah!)
  const roofSignFront = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(17.8, 3.0)),
    roofSignMat
  );
  roofSignFront.position.set(towerX, towerH + 1.95, towerZ + towerD / 2 + 0.9);
  smartTower.add(roofSignFront);

  const roofSignWest = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(11.2, 2.8)),
    roofSignMat
  );
  roofSignWest.position.set(towerX - towerW / 2 - 0.12, towerH + 1.95, towerZ);
  roofSignWest.rotation.y = -Math.PI / 2;
  smartTower.add(roofSignWest);

  // Grand Main Entrance Podium, Cobalt Blue Canopy & Illuminated Glass Lobby
  const lobbyZ = towerZ + towerD / 2; // 2.5
  addBox(smartTower, 13.6, 0.36, 3.4, towerX, 0.18, lobbyZ + 1.5, graniteMat);
  addBox(smartTower, 12.8, 0.48, 3.8, towerX, 4.45, lobbyZ + 1.65, unikomBlueMat);
  addBox(smartTower, 13.0, 0.14, 3.9, towerX, 4.74, lobbyZ + 1.65, whiteFacadeMat);
  // Entrance columns supporting canopy
  for (const cx of [-5.6, -2.8, 2.8, 5.6]) {
    addBox(smartTower, 0.46, 4.2, 0.46, towerX + cx, 2.3, lobbyZ + 3.1, whiteFacadeMat);
  }
  // Illuminated glass double lobby entrance doors + volumetric UNIKOM return portal veil
  addBox(smartTower, 6.4, 3.55, 0.18, towerX, 2.1, lobbyZ + 0.12, warmLobbyGlassMat);
  addBox(smartTower, 0.16, 3.55, 0.24, towerX, 2.1, lobbyZ + 0.14, silverAluMat);
  addBox(smartTower, 6.6, 0.16, 0.24, towerX, 3.9, lobbyZ + 0.14, silverAluMat);

  const unikomLobbyPortal = createRealisticPortal({
    variant: 'UNIKOM_LOBBY',
    width: 5.9,
    height: 3.35,
    facingZ: 1,
    includeFloorCaustics: true,
    includePointLight: false,
    name: 'UnikomLobbyPortalVisual',
  });
  unikomLobbyPortal.group.position.set(towerX, 2.08, lobbyZ + 0.28);
  unikomLobbyPortal.update(0, 0.92);
  smartTower.add(unikomLobbyPortal.group);

  // Interactive Campus Lobby Portal Hitbox -> click / press E to enter LAB-UNIKOM!
  if (interactables) {
    const portalHitbox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(7.2, 3.8, 1.4)),
      trackMat(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    );
    portalHitbox.name = 'UnikomCampusEntranceHitbox';
    portalHitbox.position.set(towerX, 2.0, lobbyZ + 1.0);
    portalHitbox.userData = {
      pcId: null,
      part: 'BETUAH_EXIT_PORTAL' satisfies InteractablePart,
      active: true,
    };
    interactables.push(portalHitbox);
    smartTower.add(portalHitbox);
  }

  unikomGroup.add(smartTower);

  // 5B. ADJACENT GEDUNG MIRACLE / KAMPUS UTAMA UNIKOM WING (x = 145.5, z = -2.2)
  const miracleWing = new THREE.Group();
  miracleWing.name = 'BetuahUnikomMiracleWing';
  const wingH = 21.5;
  addBox(miracleWing, 11.4, wingH - ROAD_BASE_Y, 10.6, 145.5, ROAD_BASE_Y + (wingH - ROAD_BASE_Y) / 2, -2.2, whiteFacadeMat);
  for (let wy = 3.6; wy < wingH - 1.2; wy += 3.1) {
    addBox(miracleWing, 10.2, 1.45, 0.18, 145.5, wy, 3.15, darkGlassMat);
    addBox(miracleWing, 11.7, 0.34, 10.9, 145.5, wy + 1.15, -2.2, unikomBrightBlueMat);
  }
  addBox(miracleWing, 11.8, 1.2, 11.0, 145.5, wingH + 0.6, -2.2, unikomBlueMat);
  unikomGroup.add(miracleWing);

  // 5C. MONUMENTAL CAMPUS SIGNBOARD "UNIVERSITAS KOMPUTER INDONESIA (UNIKOM)"
  const monument = new THREE.Group();
  monument.name = 'BetuahUnikomMonumentSign';
  monument.position.set(117.5, 0, 7.65);
  addBox(monument, 5.6, 0.65, 0.72, 0, 0.325, 0, graniteMat);
  addBox(monument, 5.2, 1.72, 0.42, 0, 1.5, 0, unikomBlueMat);
  const monFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: unikomMonumentTex ?? undefined,
      roughness: 0.34,
    })
  );
  const monFront = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(5.05, 1.58)), monFaceMat);
  monFront.position.set(0, 1.5, 0.22);
  monument.add(monFront);
  const monBack = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(5.05, 1.58)), monFaceMat);
  monBack.position.set(0, 1.5, -0.22);
  monBack.rotation.y = Math.PI;
  monument.add(monBack);
  unikomGroup.add(monument);

  // Twin Campus Flagpoles (Bendera Merah Putih & Bendera UNIKOM)
  const redMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55, side: THREE.DoubleSide }));
  const flagWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, side: THREE.DoubleSide }));
  const flagBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0046a8, roughness: 0.5, side: THREE.DoubleSide }));
  for (const [fx, isIndo] of [
    [121.6, true],
    [123.2, false],
  ] as const) {
    const fp = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.06, 7.2, 10)), silverAluMat);
    fp.position.set(fx, 3.6, 7.7);
    unikomGroup.add(fp);
    if (isIndo) {
      addBox(unikomGroup, 1.25, 0.4, 0.02, fx + 0.65, 6.85, 7.7, redMat);
      addBox(unikomGroup, 1.25, 0.4, 0.02, fx + 0.65, 6.45, 7.7, flagWhiteMat);
    } else {
      addBox(unikomGroup, 1.25, 0.8, 0.02, fx + 0.65, 6.65, 7.7, flagBlueMat);
    }
  }

  // 5D. POS SATPAM UNIKOM + PARKING BARRIER GATE ARM
  const posSatpam = new THREE.Group();
  posSatpam.name = 'BetuahUnikomSecurityPost';
  posSatpam.position.set(139.7, 0, 6.1);
  addBox(posSatpam, 2.4, 2.55, 2.2, 0, 1.275, 0, whiteFacadeMat);
  addBox(posSatpam, 2.75, 0.28, 2.6, 0, 2.66, 0, unikomBlueMat);
  addBox(posSatpam, 1.75, 1.05, 0.1, 0, 1.55, 1.12, darkGlassMat);
  addBox(posSatpam, 0.1, 1.05, 1.45, -1.22, 1.55, 0, darkGlassMat);
  // Striped red-white parking gate barrier arm
  addBox(posSatpam, 0.28, 0.95, 0.28, -1.65, 0.475, 1.45, unikomBlueMat);
  addBox(posSatpam, 2.6, 0.08, 0.06, -2.95, 0.86, 1.45, redMat);
  addBox(posSatpam, 0.55, 0.085, 0.065, -2.3, 0.86, 1.45, flagWhiteMat);
  addBox(posSatpam, 0.55, 0.085, 0.065, -3.45, 0.86, 1.45, flagWhiteMat);
  unikomGroup.add(posSatpam);

  root.add(unikomGroup);
  parent.add(root);

  return {
    group: root,
    vehicleGroups: [angkot2],
    update: (timeSec: number) => {
      unikomLobbyPortal.update(timeSec, 0.92);
    },
    dispose: () => {
      unikomLobbyPortal.dispose();
      parent.remove(root);
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
