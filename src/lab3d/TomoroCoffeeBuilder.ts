import { TOMORO_SHIFT_Z } from './tomoroFrontage';
import * as THREE from 'three';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import { createSignTextureBinder } from './signTextureLoader';

export interface TomoroCoffeeOptions {
  groundY: number;
}

export interface TomoroCoffeeBikeSlot {
  bikeRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceBikeVariant;
  bodyHex: number;
  leanZ: number;
}

export interface TomoroCoffeeHandle {
  group: THREE.Group;
  bikeSlots: TomoroCoffeeBikeSlot[];
  dispose: () => void;
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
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

function makeTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/** Tomoro Coffee and the gated side passage beside Indomaret DU 95. */
export function buildTomoroCoffeeBuilding(options: TomoroCoffeeOptions): TomoroCoffeeHandle {
  const SW_Y = options.groundY;
  const group = new THREE.Group();
  group.name = 'TomoroCoffeeBuilding';
  group.position.z = TOMORO_SHIFT_Z;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const bikeSlots: TomoroCoffeeBikeSlot[] = [];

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

  const addSignPlane = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rotY = -Math.PI / 2
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, h)), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 1. PROCEDURAL TEXTURES & MATERIALS
  // =========================================================================

  // 1A. Iconic Burnt-Orange "TOMORO COFFEE" Upper Fascia Texture (Photo 3 close-up!)
  const tomoroFasciaMat = (() => {
    const c = makeCanvas(1024, 192);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      const g = ctx.createLinearGradient(0, 0, 0, 192);
      g.addColorStop(0, '#e37a4e');
      g.addColorStop(0.55, '#da7144');
      g.addColorStop(1, '#c8643a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1024, 192);
      // Subtle weathered vertical panel seams
      ctx.strokeStyle = 'rgba(72, 32, 16, 0.22)';
      ctx.lineWidth = 3;
      for (const sx of [256, 512, 768]) {
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, 192);
        ctx.stroke();
      }
      // Crisp raised 3D channel-letter shadow + bright white "TOMORO" (bold) & "COFFEE" (sleek)
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      ctx.font = '900 104px "Arial Black", "Segoe UI", sans-serif';
      ctx.fillStyle = 'rgba(42, 18, 8, 0.42)';
      ctx.fillText('TOMORO', 536, 102);
      ctx.fillStyle = '#f3f4f6';
      ctx.fillText('TOMORO', 530, 96);

      ctx.textAlign = 'left';
      ctx.font = '500 98px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = 'rgba(42, 18, 8, 0.38)';
      ctx.fillText('COFFEE', 558, 102);
      ctx.fillStyle = '#e5e7eb';
      ctx.fillText('COFFEE', 552, 96);

      map = trackTex(makeTex(canvas));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0xdf7649,
        map: map ?? undefined,
        roughness: 0.62,
      })
    );
  })();

  // 1B. Lower White Horizontal Slatted Aluminium Fascia Band (Photo 3!)
  const whiteSlattedFasciaMat = (() => {
    const c = makeCanvas(512, 128);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      ctx.fillStyle = '#d8dad8';
      ctx.fillRect(0, 0, 512, 128);
      for (let y = 0; y < 128; y += 32) {
        ctx.fillStyle = 'rgba(65, 68, 70, 0.28)';
        ctx.fillRect(0, y, 512, 3);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.fillRect(0, y + 3, 512, 2);
      }
      ctx.fillStyle = 'rgba(48, 52, 56, 0.34)';
      for (const sx of [168, 344]) {
        ctx.fillRect(sx, 0, 3, 128);
      }
      map = trackTex(makeTex(canvas, 2, 1, true));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0xd8dad8,
        map: map ?? undefined,
        roughness: 0.72,
      })
    );
  })();

  // 1C. Iconic Round Terracotta-Orange TOMORO Cat-With-Coffee-Bean Logo (Photo 4 close-up!)
  const tomoroRoundLogoMat = (() => {
    const c = makeCanvas(512, 512);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      const cx = 256;
      const cy = 256;
      ctx.fillStyle = '#bd5b4a';
      ctx.fillRect(0, 0, 512, 512);
      // Warm terracotta-orange gradient disc
      const g = ctx.createRadialGradient(cx, cy - 30, 30, cx, cy, 260);
      g.addColorStop(0, '#cf6b56');
      g.addColorStop(1, '#a94f41');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);

      // Stylized white sitting cat silhouette with ears, tail & coffee-bean cutout
      ctx.fillStyle = '#ece9e1';
      ctx.beginPath();
      ctx.moveTo(202, 248);
      ctx.lineTo(206, 102);
      ctx.lineTo(238, 134);
      ctx.lineTo(274, 134);
      ctx.lineTo(304, 96);
      ctx.lineTo(310, 248);
      ctx.closePath();
      ctx.fill();
      // Curving cat tail on right
      ctx.strokeStyle = '#ece9e1';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(304, 238);
      ctx.quadraticCurveTo(342, 232, 336, 178);
      ctx.stroke();
      // Coffee-bean arch negative space in cat belly
      ctx.fillStyle = '#b95847';
      ctx.beginPath();
      ctx.ellipse(256, 220, 24, 38, -0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ece9e1';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(246, 186);
      ctx.quadraticCurveTo(264, 220, 250, 254);
      ctx.stroke();
      // Cute tiny nose dot
      ctx.fillStyle = '#b95847';
      ctx.beginPath();
      ctx.arc(256, 152, 5, 0, Math.PI * 2);
      ctx.fill();

      // "TOMORO" & "COFFEE" text
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ece9e1';
      ctx.font = '900 72px "Arial Black", "Segoe UI", sans-serif';
      ctx.fillText('TOMORO', cx, 326);
      ctx.font = '500 44px "Segoe UI", Arial, sans-serif';
      ctx.fillText('C O F F E E', cx, 388);

      map = trackTex(makeTex(canvas));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0xc76450,
        map: map ?? undefined,
        emissive: 0xc76450,
        emissiveMap: map ?? null,
        emissiveIntensity: 0.22,
        roughness: 0.42,
      })
    );
  })();

  // 1D. "MEENIE BOX" Photo-Booth Kiosk Graphic (Photos 5 & 6 left!)
  const meenieBoxMat = (() => {
    const c = makeCanvas(512, 512);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      // White upper wall
      ctx.fillStyle = '#e7e8ea';
      ctx.fillRect(0, 0, 512, 320);
      // Dark navy lower panel with diagonal white stripes
      ctx.fillStyle = '#1e2c4f';
      ctx.fillRect(0, 320, 512, 192);
      ctx.strokeStyle = 'rgba(235, 240, 248, 0.24)';
      ctx.lineWidth = 18;
      for (let i = -100; i < 620; i += 54) {
        ctx.beginPath();
        ctx.moveTo(i, 320);
        ctx.lineTo(i + 120, 512);
        ctx.stroke();
      }
      // Top header bar: "MEENIE BOX • MEENIE BOX"
      ctx.fillStyle = '#f3f4f6';
      ctx.fillRect(0, 0, 512, 48);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 48, 512, 6);
      ctx.textAlign = 'center';
      ctx.font = '900 24px Arial, sans-serif';
      ctx.fillText('MEENIE BOX    •    MEENIE BOX', 256, 32);
      // Minimalist navy-blue circular 'O' & bar graphic
      ctx.strokeStyle = '#1d356b';
      ctx.lineWidth = 34;
      ctx.beginPath();
      ctx.arc(256, 158, 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#1d356b';
      ctx.beginPath();
      ctx.arc(178, 128, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(184, 242, 148, 34);
      map = trackTex(makeTex(canvas));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0xe7e8ea,
        map: map ?? undefined,
        roughness: 0.65,
      })
    );
  })();

  // 1E. Red-brick & grey banded Bandung sidewalk driveway apron (Photos 2 & 7!)
  const bandedApronMat = (() => {
    const c = makeCanvas(256, 256);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      ctx.fillStyle = '#a8a299';
      ctx.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 256; y += 64) {
        ctx.fillStyle = '#996a60';
        ctx.fillRect(0, y, 256, 26);
        ctx.fillStyle = '#b4afa7';
        ctx.fillRect(0, y + 26, 256, 38);
      }
      ctx.strokeStyle = 'rgba(40,36,32,0.22)';
      ctx.lineWidth = 2;
      for (let x = 0; x <= 256; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      map = trackTex(makeTex(canvas, 1, 5, true));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0xa39d94,
        map: map ?? undefined,
        roughness: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
  })();

  // 1F. Subtle TOMORO stencil mural on left carport concrete wall (Photos 1 & 2)
  const carportStencilMat = (() => {
    const c = makeCanvas(512, 256);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      ctx.fillStyle = '#b7b5ae';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#27272a';
      ctx.font = '900 44px Arial, sans-serif';
      ctx.fillText('TOMORO COFFEE', 135, 118);
      ctx.fillStyle = '#c8643a';
      ctx.beginPath();
      ctx.arc(82, 110, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f3f4f6';
      ctx.fillRect(68, 92, 28, 34);
      map = trackTex(makeTex(canvas));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0xb7b5ae,
        map: map ?? undefined,
        roughness: 0.88,
      })
    );
  })();

  // 1G. Coffee Promo Easel Posters (cream left + dark right, Photos 5 & 6)
  const creamPosterMat = (() => {
    const c = makeCanvas(256, 384);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      ctx.fillStyle = '#eae2d3';
      ctx.fillRect(0, 0, 256, 384);
      ctx.fillStyle = '#6b4f3a';
      ctx.textAlign = 'center';
      ctx.font = 'bold 24px Georgia, serif';
      ctx.fillText('MATCHA & LATTE', 128, 62);
      for (const [cx, cy, col] of [
        [82, 200, '#5a8f49'],
        [174, 215, '#9c6239'],
        [128, 285, '#c49664'],
      ] as const) {
        ctx.fillStyle = col;
        ctx.fillRect(cx - 28, cy - 42, 56, 78);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(cx - 30, cy - 48, 60, 12);
      }
      map = trackTex(makeTex(canvas));
    }
    return trackMat(new THREE.MeshStandardMaterial({ color: map ? 0xffffff : 0xeae2d3, map: map ?? undefined, roughness: 0.6 }));
  })();

  const darkPosterMat = (() => {
    const c = makeCanvas(256, 384);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      ctx.fillStyle = '#1c1f24';
      ctx.fillRect(0, 0, 256, 384);
      ctx.fillStyle = '#df7649';
      ctx.fillRect(0, 0, 256, 48);
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.fillText('SIGNATURE SERIES', 128, 32);
      ctx.fillStyle = '#4a3525';
      ctx.beginPath();
      ctx.arc(128, 195, 64, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e5e7eb';
      ctx.font = 'bold 22px Arial, sans-serif';
      ctx.fillText('TOMORO COFFEE', 128, 320);
      map = trackTex(makeTex(canvas));
    }
    return trackMat(new THREE.MeshStandardMaterial({ color: map ? 0xffffff : 0x1c1f24, map: map ?? undefined, roughness: 0.52 }));
  })();

  // Shared solid materials
  const darkIronMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.62, metalness: 0.55 }));
  const speckledGateMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c2e33, roughness: 0.78, metalness: 0.32 }));
  const concreteFloorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x999790, roughness: 0.92 }));
  const wallGreyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb7b5ae, roughness: 0.88 }));
  const whiteSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe3e5e8, roughness: 0.54, metalness: 0.25 }));
  const creamUpperMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xded9ce, roughness: 0.86 }));
  const darkSlateDeckMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.84 }));
  const lightWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc7ad89, roughness: 0.72 }));
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3e2a, roughness: 0.82 }));
  const chromeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.22, metalness: 0.86 }));
  const maroonRailMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b2626, roughness: 0.68, metalness: 0.3 }));
  const gentengMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x864731, roughness: 0.9 }));
  const corrugatedAwningMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b6a64, roughness: 0.78, metalness: 0.28 }));
  const warmCafeInteriorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c6854, roughness: 0.84 }));
  const orangeAccentMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd96b43, roughness: 0.52 }));
  const warmDownlightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
  const glassFrontMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x89a1b0,
      roughness: 0.14,
      metalness: 0.28,
      transparent: true,
      opacity: 0.36,
    })
  );
  const binGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.55 }));
  const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b7234, roughness: 0.84 }));
  const bollardStoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x86847d, roughness: 0.94 }));

  // =========================================================================
  // 2. NORTH SEAM: BLACK IRON-GATED SIDE PASSAGE (z = -194.0 .. -190.2, Photos 1, 2, 7)
  // =========================================================================
  const alleyGroup = new THREE.Group();
  alleyGroup.name = 'TomoroSideAlleyGate';

  // Concrete base & recessed dark hallway behind gate
  addBox(alleyGroup, 8.2, 0.14, 3.8, -25.7, SW_Y + 0.07, -192.1, concreteFloorMat);
  addBox(alleyGroup, 0.24, 3.2, 3.8, -21.8, SW_Y + 1.6, -192.1, darkWoodMat);
  addBox(alleyGroup, 8.0, 3.2, 0.2, -25.7, SW_Y + 1.6, -193.92, darkWoodMat);
  // Warm interior hall glow bulb visible through upper bars
  const hallBulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.08, 6, 6)), warmDownlightMat);
  hallBulb.position.set(-26.2, SW_Y + 2.45, -192.1);
  alleyGroup.add(hallBulb);

  // Full-height black vertical-bar iron security gate (x = -29.75, z = -193.9 .. -190.3)
  addBox(alleyGroup, 0.08, 3.16, 0.08, -29.75, SW_Y + 1.58, -193.88, darkIronMat);
  addBox(alleyGroup, 0.08, 3.16, 0.08, -29.75, SW_Y + 1.58, -190.32, darkIronMat);
  addBox(alleyGroup, 0.08, 0.08, 3.64, -29.75, SW_Y + 3.14, -192.1, darkIronMat);
  addBox(alleyGroup, 0.08, 0.08, 3.64, -29.75, SW_Y + 2.52, -192.1, darkIronMat);
  addBox(alleyGroup, 0.08, 0.08, 3.64, -29.75, SW_Y + 0.08, -192.1, darkIronMat);
  // Inset central pedestrian door frame + speckled dark sheet lower panel
  addBox(alleyGroup, 0.05, 1.82, 3.52, -29.72, SW_Y + 0.96, -192.1, speckledGateMat);
  addBox(alleyGroup, 0.08, 2.44, 0.06, -29.76, SW_Y + 1.3, -192.85, darkIronMat);
  addBox(alleyGroup, 0.08, 2.44, 0.06, -29.76, SW_Y + 1.3, -191.35, darkIronMat);
  for (let gz = -193.7; gz <= -190.5; gz += 0.18) {
    addBox(alleyGroup, 0.035, 3.08, 0.035, -29.76, SW_Y + 1.58, gz, darkIronMat);
  }
  // Sloped corrugated weathered metal awning over side passage
  const alleyAwning = addBox(alleyGroup, 7.6, 0.08, 3.8, -26.0, SW_Y + 3.32, -192.1, corrugatedAwningMat, true);
  alleyAwning.rotation.z = 0.05;
  // Upper 2nd-story white balcony & weathered terracotta roof continuing from Four C's Cafe behind
  addBox(alleyGroup, 7.2, 2.1, 3.8, -18.8, SW_Y + 4.5, -192.1, creamUpperMat);
  addBox(alleyGroup, 0.08, 0.95, 3.5, -22.45, SW_Y + 4.05, -192.1, whiteSteelMat);
  const alleyRoof = addBox(alleyGroup, 4.4, 0.16, 3.8, -19.8, SW_Y + 6.45, -192.1, gentengMat);
  alleyRoof.rotation.z = 0.52;
  const alleyRoofBack = addBox(alleyGroup, 4.4, 0.16, 3.8, -16.8, SW_Y + 6.45, -192.1, gentengMat);
  alleyRoofBack.rotation.z = -0.52;

  group.add(alleyGroup);

  // =========================================================================
  // 3. MAIN BUILDING: TOMORO COFFEE CARPORT, FASCIA & GLASS CAFE (z = -190.2 .. -179.2)
  // =========================================================================
  const tomoroGroup = new THREE.Group();
  tomoroGroup.name = 'TomoroCoffeeCarportAndFacade';

  // 3A. Banded sidewalk driveway apron across carport mouth (x = -31.85 .. -29.85, z = -190.1 .. -179.3)
  const apron = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.0, 10.8)), bandedApronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(-30.85, SW_Y + 0.008, -184.7);
  tomoroGroup.add(apron);

  // 3B. Iconic two-tier TOMORO COFFEE fascia signboard (Photo 2 & Photo 3 close-up!)
  addBox(tomoroGroup, 0.24, 0.96, 11.0, -29.74, SW_Y + 3.96, -184.7, orangeAccentMat, true);
  addSignPlane(tomoroGroup, 10.94, 0.94, -29.88, SW_Y + 3.96, -184.7, tomoroFasciaMat, -Math.PI / 2);
  // Lower white horizontal slatted aluminium fascia band
  addBox(tomoroGroup, 0.22, 0.68, 11.0, -29.74, SW_Y + 3.16, -184.7, whiteSlattedFasciaMat, true);
  // 2nd-story cream building volume behind the fascia (x = -23.5 .. -15.0)
  addBox(tomoroGroup, 8.6, 2.2, 11.0, -19.2, SW_Y + 5.15, -184.7, creamUpperMat);
  addBox(tomoroGroup, 0.14, 1.15, 9.6, -23.54, SW_Y + 5.1, -184.7, glassFrontMat);
  addBox(tomoroGroup, 9.0, 0.24, 11.1, -19.2, SW_Y + 6.32, -184.7, darkIronMat);

  // 3C. Deep covered concrete carport (x = -29.7 .. -24.4, z = -190.1 .. -179.3)
  addBox(tomoroGroup, 5.4, 0.12, 10.9, -27.05, SW_Y + 0.06, -184.7, concreteFloorMat);
  // Carport ceiling roof slab + white painted steel truss grid + cylindrical spotlights
  addBox(tomoroGroup, 6.4, 0.16, 11.0, -26.55, SW_Y + 2.94, -184.7, whiteSteelMat, true);
  for (const tz of [-189.2, -187.0, -184.7, -182.4, -180.2]) {
    addBox(tomoroGroup, 5.8, 0.08, 0.06, -26.8, SW_Y + 2.82, tz, whiteSteelMat);
  }
  for (const lx of [-28.4, -26.6, -24.8]) {
    addBox(tomoroGroup, 0.06, 0.06, 10.6, lx, SW_Y + 2.8, -184.7, whiteSteelMat);
    for (const lz of [-188.4, -186.0, -183.4, -181.0]) {
      const spot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 8)), whiteSteelMat);
      spot.position.set(lx, SW_Y + 2.72, lz);
      tomoroGroup.add(spot);
    }
  }
  // Left/North concrete side wall (z = -190.1) with subtle TOMORO stencil mural
  addBox(tomoroGroup, 14.5, 3.0, 0.22, -22.45, SW_Y + 1.5, -190.12, wallGreyMat, true);
  addSignPlane(tomoroGroup, 3.8, 1.55, -27.4, SW_Y + 1.65, -189.99, carportStencilMat, 0);
  // Right/South side wall (z = -179.3) with white steel grid, maroon railing & AC condenser
  addBox(tomoroGroup, 14.5, 3.0, 0.22, -22.45, SW_Y + 1.5, -179.28, wallGreyMat, true);
  addBox(tomoroGroup, 4.4, 1.15, 0.08, -27.1, SW_Y + 1.28, -179.42, maroonRailMat);
  for (const fx of [-29.0, -27.6, -26.2, -24.8]) {
    addBox(tomoroGroup, 0.06, 2.8, 0.06, fx, SW_Y + 1.45, -179.44, whiteSteelMat);
  }
  addBox(tomoroGroup, 0.72, 0.54, 0.32, -27.2, SW_Y + 2.32, -179.58, whiteSteelMat);
  addBox(tomoroGroup, 0.42, 0.72, 0.42, -28.9, SW_Y + 0.48, -179.72, binGreenMat);

  // Open folded black iron carport gates tucked 90° inward along left & right walls
  for (const gz of [-189.94, -179.46]) {
    addBox(tomoroGroup, 1.15, 1.85, 0.08, -29.15, SW_Y + 0.98, gz, darkIronMat);
  }

  // 3D. 3 Parked Dark GLB Motorcycles inside carport (strictly x > -29.8, clear of gates & step!)
  const helmetGeo = trackGeo(new THREE.SphereGeometry(0.13, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.64));
  const carportBikes: Array<{
    x: number;
    z: number;
    rotY: number;
    variant: OpenSourceBikeVariant;
    bodyHex: number;
    leanZ: number;
    helmetHex?: number;
  }> = [
    { x: -28.05, z: -188.65, rotY: Math.PI / 2 - 0.34, variant: 'MATIC', bodyHex: 0x18181b, leanZ: 0.08, helmetHex: 0x27272a },
    { x: -27.25, z: -187.75, rotY: Math.PI / 2 - 0.22, variant: 'MATIC', bodyHex: 0x27272a, leanZ: -0.07 },
    { x: -26.85, z: -181.25, rotY: Math.PI / 2 + 0.32, variant: 'MAXI', bodyHex: 0x15171a, leanZ: 0.08, helmetHex: 0x18181b },
  ];
  for (const bs of carportBikes) {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(bs.x, SW_Y + 0.12, bs.z);
    bikeRoot.rotation.y = bs.rotY;
    const fallbackGroup = new THREE.Group();
    const bMat = trackMat(new THREE.MeshStandardMaterial({ color: bs.bodyHex, roughness: 0.42, metalness: 0.3 }));
    addBox(fallbackGroup, 0.42, 0.52, 1.48, 0, 0.54, 0, bMat);
    bikeRoot.add(fallbackGroup);
    if (bs.helmetHex !== undefined) {
      const hMat = trackMat(new THREE.MeshStandardMaterial({ color: bs.helmetHex, roughness: 0.28 }));
      const h = new THREE.Mesh(helmetGeo, hMat);
      h.position.set(0.15, 1.05, 0.38);
      bikeRoot.add(h);
    }
    tomoroGroup.add(bikeRoot);
    bikeSlots.push({
      bikeRoot,
      fallbackGroup,
      variant: bs.variant,
      bodyHex: bs.bodyHex,
      leanZ: bs.leanZ,
    });
  }

  // Centered dark concrete entrance step leading up to elevated patio deck (Photos 5 & 6)
  addBox(tomoroGroup, 0.72, 0.16, 1.68, -24.82, SW_Y + 0.18, -184.7, darkSlateDeckMat);

  // 3E. Elevated Semi-Outdoor Patio & Glass Cafe Storefront (x = -24.5 .. -15.2, deck SW_Y + 0.28)
  const patioY = SW_Y + 0.28;
  addBox(tomoroGroup, 9.4, 0.28, 10.7, -19.8, SW_Y + 0.14, -184.7, darkSlateDeckMat);
  // 2 light-wood planter benches + 2 cylindrical brushed-chrome standing trash bins flanking entry
  for (const [bz, len] of [
    [-188.2, 2.8],
    [-181.2, 2.8],
  ] as const) {
    addBox(tomoroGroup, 0.48, 0.42, len, -24.22, patioY + 0.21, bz, lightWoodMat);
    addBox(tomoroGroup, 0.32, 0.24, len - 0.3, -24.22, patioY + 0.46, bz, foliageMat);
  }
  const binCylGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.76, 12));
  for (const tz of [-186.5, -182.9]) {
    const bin = new THREE.Mesh(binCylGeo, chromeMat);
    bin.position.set(-24.22, patioY + 0.38, tz);
    tomoroGroup.add(bin);
  }

  // Left/North "MEENIE BOX" photo-booth kiosk (z = -189.6 .. -186.8, Photos 5 & 6!)
  addBox(tomoroGroup, 1.8, 2.45, 2.6, -22.65, patioY + 1.22, -188.35, whiteSteelMat);
  addSignPlane(tomoroGroup, 2.52, 2.38, -23.57, patioY + 1.22, -188.35, meenieBoxMat, -Math.PI / 2);

  // Standing vertical coffee promo poster easels (cream left + dark right, Photos 5 & 6)
  for (const [ez, mat] of [
    [-186.65, creamPosterMat],
    [-182.1, darkPosterMat],
  ] as const) {
    addBox(tomoroGroup, 0.05, 1.78, 0.05, -23.95, patioY + 0.89, ez, darkIronMat);
    addBox(tomoroGroup, 0.04, 1.02, 0.74, -23.98, patioY + 1.38, ez, darkIronMat);
    addSignPlane(tomoroGroup, 0.7, 0.98, -24.01, patioY + 1.38, ez, mat, -Math.PI / 2);
  }

  // Center full-height frameless glass storefront & double glass doors + warm recessed interior
  addBox(tomoroGroup, 0.08, 2.55, 5.2, -23.4, patioY + 1.28, -184.4, glassFrontMat);
  addBox(tomoroGroup, 0.06, 0.65, 0.06, -23.46, patioY + 1.12, -184.55, chromeMat);
  addBox(tomoroGroup, 0.06, 0.65, 0.06, -23.46, patioY + 1.12, -184.25, chromeMat);
  // Warm recessed cafe interior (back wall, barista counter, wooden stools, glowing downlights)
  addBox(tomoroGroup, 0.24, 3.0, 10.6, -15.35, patioY + 1.5, -184.7, warmCafeInteriorMat);
  addBox(tomoroGroup, 1.1, 1.02, 4.6, -18.4, patioY + 0.51, -185.0, lightWoodMat);
  addBox(tomoroGroup, 0.14, 0.68, 2.2, -15.6, patioY + 1.85, -184.7, orangeAccentMat);
  for (const [sx, sz] of [
    [-21.2, -185.6],
    [-21.2, -183.6],
    [-22.6, -180.6],
    [-22.6, -188.2],
  ] as const) {
    const tbl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 12)), lightWoodMat);
    tbl.position.set(sx, patioY + 0.72, sz);
    tomoroGroup.add(tbl);
    addBox(tomoroGroup, 0.06, 0.7, 0.06, sx, patioY + 0.35, sz, darkIronMat);
  }
  for (const lz of [-186.2, -184.4, -182.6]) {
    const dl = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.07, 6, 6)), warmDownlightMat);
    dl.position.set(-22.2, patioY + 2.48, lz);
    tomoroGroup.add(dl);
  }

  // Right/South interior glowing round terracotta "TOMORO COFFEE" cat-logo sign + black wall fan (Photos 5 & 6)
  const innerDisc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 20)), orangeAccentMat);
  innerDisc.rotation.z = Math.PI / 2;
  innerDisc.position.set(-23.22, patioY + 1.72, -180.65);
  tomoroGroup.add(innerDisc);
  const innerFace = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.41, 20)), tomoroRoundLogoMat);
  innerFace.rotation.y = -Math.PI / 2;
  innerFace.position.set(-23.27, patioY + 1.72, -180.65);
  tomoroGroup.add(innerFace);
  // Wall-mounted oscillating black fan high on right wall
  const fanHead = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12)), darkIronMat);
  fanHead.rotation.x = Math.PI / 2;
  fanHead.position.set(-23.6, patioY + 2.25, -179.55);
  tomoroGroup.add(fanHead);

  group.add(tomoroGroup);

  // =========================================================================
  // 4. Shared boundary with Indomaret and the Tomoro roadside sign.
  // =========================================================================
  const signGroup = new THREE.Group();
  signGroup.name = 'TomoroRoadsideSignAndSouthSeam';

  // Iconic double-sided round terracotta "TOMORO COFFEE" cat-logo lollipop sign (Photo 4 close-up!)
  // Mounted on dark twin-bracket steel pole at x = -30.55, z = -179.19 (faces +Z and -Z along Jl. Dipati Ukur!)
  addBox(signGroup, 0.1, 4.15, 0.1, -30.55, SW_Y + 2.08, -179.19, darkIronMat);
  addBox(signGroup, 0.72, 0.08, 0.08, -30.55, SW_Y + 3.12, -179.19, darkIronMat);
  addBox(signGroup, 0.72, 0.08, 0.08, -30.55, SW_Y + 4.12, -179.19, darkIronMat);
  const lollipopDrum = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.78, 0.78, 0.18, 28)), darkIronMat);
  lollipopDrum.rotation.x = Math.PI / 2;
  lollipopDrum.position.set(-30.55, SW_Y + 3.92, -179.19);
  signGroup.add(lollipopDrum);
  const faceSouth = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.75, 28)), tomoroRoundLogoMat);
  faceSouth.position.set(-30.55, SW_Y + 3.92, -179.19 + 0.095);
  signGroup.add(faceSouth);
  const faceNorth = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.75, 28)), tomoroRoundLogoMat);
  faceNorth.rotation.y = Math.PI;
  faceNorth.position.set(-30.55, SW_Y + 3.92, -179.19 - 0.095);
  signGroup.add(faceNorth);

  // Corner concrete gate pillar + small green shrub beside pole base
  addBox(signGroup, 0.42, 1.95, 0.42, -29.8, SW_Y + 0.98, -179.15, creamUpperMat);
  const cornerBush = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.38, 1)), foliageMat);
  cornerBush.position.set(-30.1, SW_Y + 0.42, -179.55);
  signGroup.add(cornerBush);

  // Small weathered grey concrete bollard sphere at North curb seam (Photo 7 bottom-left!)
  const bollardSphere = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 10, 8)), bollardStoneMat);
  bollardSphere.position.set(-31.55, SW_Y + 0.22, -193.85);
  signGroup.add(bollardSphere);

  group.add(signGroup);

  const signBinder = createSignTextureBinder(trackTex);
  signBinder.bind('/textures/unikom/brands/tomoro_fascia.jpg', tomoroFasciaMat, { alsoEmissiveMap: true });
  signBinder.bind('/textures/unikom/brands/tomoro_promo_poster.jpg', creamPosterMat);
  signBinder.bind('/textures/unikom/brands/tomoro_promo_poster.jpg', darkPosterMat);

  const dispose = () => {
    signBinder.markDisposed();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, bikeSlots, dispose };
}
