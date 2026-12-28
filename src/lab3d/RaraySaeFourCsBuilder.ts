import { createBranchSpray, treeFoliage } from './TreeAssets';
import * as THREE from 'three';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import { createSignTextureBinder } from './signTextureLoader';

export interface RaraySaeFourCsOptions {
  groundY: number;
}

export interface RaraySaeFourCsBikeSlot {
  bikeRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceBikeVariant;
  bodyHex: number;
  leanZ: number;
}

export interface RaraySaeFourCsHandle {
  group: THREE.Group;
  bikeSlots: RaraySaeFourCsBikeSlot[];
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

/**
 * 1:1 Photo-detailed East-side Jl. Dipati Ukur complex directly across from LaundryDay:
 *  - North half (z = -216.0 .. -204.2): THE RARAY Sae (white fence seam, hanging banner,
 *    "HELMNYA DIBAWA" / "NO PARKING" stump, sloped concrete driveway ramp, river-stone retaining wall,
 *    wheeled trash bins, bicycles, 5 parked scooters, cream minimalist beauty studio storefront).
 *  - South half (z = -204.2 .. -194.0): Four C's Cafe & Eatery (elevated terrace with white perforated
 *    roster beton balustrade, teal GrabFood banner, warm-lit open patio cafe, continuous steel-truss
 *    canopy, classic 2-story Bandung colonial house with terracotta genteng roof, sidewalk planters,
 *    staghorn-fern tree, vintage blue lamp post, and 4-pole utility cluster).
 */
export function buildRaraySaeFourCsBuilding(options: RaraySaeFourCsOptions): RaraySaeFourCsHandle {
  const SW_Y = options.groundY;
  const group = new THREE.Group();
  group.name = 'RaraySaeFourCsBuilding';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const bikeSlots: RaraySaeFourCsBikeSlot[] = [];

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

  // Smooth elevation helper along THE RARAY Sae sloped concrete driveway (x = -29.8 -> -22.2)
  const rampY = (x: number): number => SW_Y + 0.42 * Math.max(0, Math.min(1, (x - -29.8) / 7.6));

  // =========================================================================
  // 1. PROCEDURAL TEXTURES & MATERIALS
  // =========================================================================

  // 1A. Dark river-stone (batu kali) retaining wall with crisp white mortar lines (Photo 2)
  const riverStoneMat = (() => {
    const c = makeCanvas(256, 256);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      ctx.fillStyle = '#c8c5bc';
      ctx.fillRect(0, 0, 256, 256);
      const stones: Array<[number, number, number, number, string]> = [
        [24, 24, 42, 34, '#36332f'],
        [76, 28, 48, 36, '#433e38'],
        [136, 22, 44, 34, '#2d2b28'],
        [192, 30, 50, 38, '#3f3a34'],
        [28, 72, 46, 38, '#2f2c28'],
        [86, 76, 44, 34, '#47423c'],
        [142, 70, 52, 40, '#36322d'],
        [204, 78, 44, 36, '#3d3933'],
        [22, 124, 48, 36, '#403b35'],
        [82, 128, 50, 38, '#2d2a26'],
        [144, 122, 46, 36, '#48433d'],
        [200, 128, 48, 38, '#34302b'],
        [28, 178, 44, 36, '#332f2a'],
        [84, 182, 48, 38, '#45403a'],
        [146, 176, 50, 38, '#2e2b27'],
        [204, 184, 46, 34, '#3e3a34'],
        [30, 228, 48, 34, '#443f39'],
        [92, 232, 46, 34, '#312d29'],
        [152, 228, 50, 34, '#3d3832'],
        [212, 230, 44, 34, '#2c2925'],
      ];
      for (const [cx, cy, rx, ry, col] of stones) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 0.46, ry * 0.46, (cx % 7) * 0.14 - 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      map = trackTex(makeTex(canvas, 4, 1, true));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0x3b3732,
        map: map ?? undefined,
        roughness: 0.92,
      })
    );
  })();

  // 1B. Red-brick & grey banded Bandung sidewalk driveway apron (Photos 1 & 2 foreground)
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
      for (let y = 0; y <= 256; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
      }
      map = trackTex(makeTex(canvas, 1, 3, true));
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

  // 1C. Iconic white ornamental perforated concrete breeze-block (roster beton) balustrade (Photo 3!)
  const rosterBetonMat = (() => {
    const c = makeCanvas(256, 256);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      ctx.fillStyle = '#e8eaed';
      ctx.fillRect(0, 0, 256, 256);
      const cell = 64;
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          const x = col * cell;
          const y = row * cell;
          const cx = x + cell / 2;
          const cy = y + cell / 2;
          ctx.strokeStyle = '#cbd2d9';
          ctx.lineWidth = 3;
          ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4);
          // Dark perforated floral/circle-and-petal cutouts
          ctx.fillStyle = '#2c2f33';
          ctx.beginPath();
          ctx.arc(cx, cy, 10, 0, Math.PI * 2);
          ctx.fill();
          for (let a = 0; a < 4; a++) {
            const ang = (a * Math.PI) / 2 + Math.PI / 4;
            ctx.beginPath();
            ctx.arc(cx + Math.cos(ang) * 18, cy + Math.sin(ang) * 18, 7.5, 0, Math.PI * 2);
            ctx.fill();
          }
          for (let a = 0; a < 4; a++) {
            const ang = (a * Math.PI) / 2;
            ctx.beginPath();
            ctx.arc(cx + Math.cos(ang) * 20, cy + Math.sin(ang) * 20, 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      map = trackTex(makeTex(canvas, 6, 1, true));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0xe5e7eb,
        map: map ?? undefined,
        roughness: 0.86,
      })
    );
  })();

  // 1D. Weathered terracotta clay-tile (genteng) roof texture (Photo 1 skyline)
  const gentengRoofMat = (() => {
    const c = makeCanvas(256, 256);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      ctx.fillStyle = '#8b4a33';
      ctx.fillRect(0, 0, 256, 256);
      for (let row = 0; row < 16; row++) {
        const y = row * 16;
        ctx.fillStyle = row % 2 === 0 ? '#7c3f2b' : '#96543b';
        ctx.fillRect(0, y, 256, 13);
        ctx.fillStyle = 'rgba(28, 18, 12, 0.34)';
        ctx.fillRect(0, y + 13, 256, 3);
        for (let col = 0; col < 16; col++) {
          ctx.fillStyle = col % 3 === 0 ? 'rgba(55, 48, 38, 0.28)' : 'rgba(255, 220, 195, 0.08)';
          ctx.fillRect(col * 16 + (row % 2) * 8, y, 12, 12);
        }
      }
      map = trackTex(makeTex(canvas, 5, 3, true));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0x8b4a33,
        map: map ?? undefined,
        roughness: 0.88,
      })
    );
  })();

  // 1E. THE RARAY Sae cream storefront logo sign (Photo 2!)
  const rarayStoreSignMat = (() => {
    const c = makeCanvas(512, 160);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      ctx.fillStyle = '#dfd8cc';
      ctx.fillRect(0, 0, 512, 160);
      // Subtle arch accent border
      ctx.strokeStyle = 'rgba(130, 118, 102, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(256, 168, 220, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      // Woman profile silhouette inside black circle
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(256, 48, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dfd8cc';
      ctx.beginPath();
      ctx.arc(259, 44, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(251, 43, 14, 0, Math.PI * 2);
      ctx.fill();
      // "THE RARAY" crisp dark serif + "Sae" burgundy italic script
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#18181b';
      ctx.font = '700 34px Georgia, serif';
      ctx.fillText('THE RARAY', 222, 118);
      ctx.fillStyle = '#7f1d2d';
      ctx.font = 'italic 700 38px Georgia, serif';
      ctx.fillText('Sae', 348, 118);
      map = trackTex(makeTex(canvas));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0xdfd8cc,
        map: map ?? undefined,
        roughness: 0.72,
      })
    );
  })();

  // 1F. Hanging white vinyl banner at far-North fence ("The RaraySae — HEALTH AND BEAUTY STUDIO")
  const rarayFenceBannerMat = (() => {
    const c = makeCanvas(384, 224);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      ctx.fillStyle = '#ebe6dc';
      ctx.fillRect(0, 0, 384, 224);
      ctx.strokeStyle = '#c4baa8';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, 376, 216);
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(192, 62, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ebe6dc';
      ctx.beginPath();
      ctx.arc(195, 59, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#3f362c';
      ctx.font = 'bold 20px Georgia, serif';
      ctx.fillText('The RaraySae', 192, 122);
      ctx.fillStyle = '#8b6f47';
      ctx.font = 'bold 17px Arial, sans-serif';
      ctx.fillText('HEALTH AND BEAUTY STUDIO', 192, 154);
      ctx.fillStyle = '#6b7280';
      ctx.font = '13px Arial, sans-serif';
      ctx.fillText('Facial • Eyelash • Hair & Nail Care', 192, 184);
      map = trackTex(makeTex(canvas));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0xebe6dc,
        map: map ?? undefined,
        roughness: 0.82,
      })
    );
  })();

  // 1G. "HELMNYA DIBAWA" & "NO PARKING" signs on North stump (Photo 2!)
  const helmSignMat = (() => {
    const c = makeCanvas(256, 160);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(0, 0, 256, 160);
      ctx.fillStyle = '#18181b';
      ctx.textAlign = 'center';
      ctx.font = '900 36px Arial, sans-serif';
      ctx.fillText('HELMNYA', 128, 66);
      ctx.fillText('DIBAWA', 128, 118);
      map = trackTex(makeTex(canvas));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0xe5e7eb,
        map: map ?? undefined,
        roughness: 0.86,
      })
    );
  })();

  const noParkingSignMat = (() => {
    const c = makeCanvas(160, 160);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      ctx.fillStyle = '#f3f4f6';
      ctx.fillRect(0, 0, 160, 160);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, 148, 148);
      ctx.fillStyle = '#1f2937';
      ctx.textAlign = 'center';
      ctx.font = '900 28px Arial, sans-serif';
      ctx.fillText('NO', 80, 68);
      ctx.font = '900 24px Arial, sans-serif';
      ctx.fillText('PARKING', 80, 108);
      map = trackTex(makeTex(canvas));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0xf3f4f6,
        map: map ?? undefined,
        roughness: 0.8,
      })
    );
  })();

  // 1H. "Four C's Cafe & Eatery — Pesan di GrabFood" teal-green hanging banner (Photo 3!)
  const fourCsSignMat = (() => {
    const c = makeCanvas(512, 224);
    let map: THREE.CanvasTexture | null = null;
    if (c) {
      const { canvas, ctx } = c;
      const g = ctx.createLinearGradient(0, 0, 512, 224);
      g.addColorStop(0, '#1f6f78');
      g.addColorStop(0.65, '#2b8a83');
      g.addColorStop(1, '#379c84');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 198);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 198, 512, 26);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 46px "Segoe UI", Arial, sans-serif';
      ctx.fillText("Four C's", 256, 66);
      ctx.font = 'bold 40px "Segoe UI", Arial, sans-serif';
      ctx.fillText('Cafe & Eatery', 256, 120);
      ctx.fillStyle = '#dcfce7';
      ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
      ctx.fillText('Pesan di GrabFood', 256, 168);
      map = trackTex(makeTex(canvas));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: map ? 0xffffff : 0x267c7a,
        map: map ?? undefined,
        roughness: 0.48,
      })
    );
  })();

  // Shared solid materials
  const whitePlasterMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe9e8e3, roughness: 0.86 }));
  const creamStudioMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdfd8cc, roughness: 0.78 }));
  const warmInteriorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc9b59b, roughness: 0.84 }));
  const brickAccentMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8f4c35, roughness: 0.9 }));
  const concreteRampMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9b9890, roughness: 0.92 }));
  const paleConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc4c3bc, roughness: 0.9 }));
  const blackPlasterMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x242321, roughness: 0.9 }));
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x25282c, roughness: 0.56, metalness: 0.55 }));
  const rustyPoleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b362a, roughness: 0.85, metalness: 0.35 }));
  const silverPoleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb8bec6, roughness: 0.38, metalness: 0.65 }));
  const blueLampMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d409e, roughness: 0.42, metalness: 0.35 }));
  const silverBannerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.52 }));
  const darkGreenSignMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.48 }));
  const glassWindowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8fa7b8,
      roughness: 0.16,
      metalness: 0.24,
      transparent: true,
      opacity: 0.42,
    })
  );
  const canopyPolyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x33383d,
      roughness: 0.68,
      metalness: 0.25,
      transparent: true,
      opacity: 0.86,
    })
  );
  const warmGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfef0b3 }));
  const woodCafeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c5032, roughness: 0.78 }));
  const terracottaTileMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9e6f56, roughness: 0.82 }));
  const binGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.52 }));
  const binYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9a726, roughness: 0.52 }));
  const bucketWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8d5cc, roughness: 0.76 }));
  const coneOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.56 }));
  const barkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3f35, roughness: 0.94 }));
  const soilMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x312821, roughness: 0.96 }));
  const leafDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2d5e2e, roughness: 0.85 }));
  const leafMidMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x458038, roughness: 0.84 }));
  const leafBrightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x67a144, roughness: 0.82 }));
  const redShrubMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c2233, roughness: 0.82 }));
  const fernShieldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7a5c3e, roughness: 0.92 }));

  // =========================================================================
  // 2. NORTH HALF: THE RARAY SAE DRIVEWAY, RETAINING WALL & CREAM STUDIO
  //    (z = -216.0 .. -204.2)
  // =========================================================================
  const rarayGroup = new THREE.Group();
  rarayGroup.name = 'RaraySaeDrivewayAndStudio';

  // 2A. Far-North white colonial picket fence seam (z = -216.0 .. -213.4, Photo 1 far-left)
  addBox(rarayGroup, 0.24, 0.68, 2.6, -29.8, SW_Y + 0.34, -214.7, whitePlasterMat);
  addBox(rarayGroup, 0.08, 0.08, 2.6, -29.8, SW_Y + 1.56, -214.7, whitePlasterMat);
  addBox(rarayGroup, 0.08, 0.08, 2.6, -29.8, SW_Y + 0.92, -214.7, whitePlasterMat);
  for (let fz = -215.9; fz <= -213.5; fz += 0.26) {
    addBox(rarayGroup, 0.04, 1.05, 0.04, -29.8, SW_Y + 1.18, fz, whitePlasterMat);
  }
  addBox(rarayGroup, 0.36, 1.85, 0.36, -29.8, SW_Y + 0.92, -213.4, whitePlasterMat);

  // Hanging white "The RaraySae — HEALTH AND BEAUTY STUDIO" banner at North corner
  addBox(rarayGroup, 0.08, 3.25, 0.08, -29.95, SW_Y + 1.62, -213.55, darkSteelMat);
  addBox(rarayGroup, 0.06, 1.12, 1.88, -29.92, SW_Y + 2.38, -214.35, whitePlasterMat);
  addSignPlane(rarayGroup, 1.84, 1.08, -29.96, SW_Y + 2.38, -214.35, rarayFenceBannerMat, -Math.PI / 2);

  // Weathered tree/pillar stump with "HELMNYA DIBAWA" & "NO PARKING" signs + 2 white paint buckets
  const stump = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 1.68, 8)), barkMat);
  stump.position.set(-30.55, SW_Y + 0.84, -213.8);
  rarayGroup.add(stump);
  const helmSign = addSignPlane(rarayGroup, 0.56, 0.36, -30.78, SW_Y + 1.48, -213.78, helmSignMat, -Math.PI / 2);
  helmSign.rotation.x = -0.14;
  addSignPlane(rarayGroup, 0.34, 0.34, -30.78, SW_Y + 0.98, -213.8, noParkingSignMat, -Math.PI / 2);
  for (const bz of [-214.18, -213.68]) {
    const bucket = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.12, 0.32, 10)), bucketWhiteMat);
    bucket.position.set(-31.45, SW_Y + 0.16, bz);
    rarayGroup.add(bucket);
  }

  // 2B. Red-brick & grey banded Bandung sidewalk driveway apron (x = -31.85 .. -29.85, z = -213.2 .. -205.4)
  const apronMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.0, 7.8)), bandedApronMat);
  apronMesh.rotation.x = -Math.PI / 2;
  apronMesh.position.set(-30.85, SW_Y + 0.008, -209.3);
  rarayGroup.add(apronMesh);

  // Sloped concrete driveway ramp (x = -29.8 .. -22.2) + upper landing (-22.2 .. -15.2)
  const rampLen = Math.hypot(7.6, 0.42);
  const rampMesh = addBox(rarayGroup, rampLen, 0.16, 8.2, -26.0, SW_Y + 0.13, -209.1, concreteRampMat);
  rampMesh.rotation.z = Math.atan2(0.42, 7.6);
  addBox(rarayGroup, 7.2, 0.48, 8.4, -18.7, SW_Y + 0.18, -209.2, concreteRampMat);

  // 2C. North river-stone (batu kali) retaining wall + matte-black upper wall + planter + bins + bicycles + AC unit
  addBox(rarayGroup, 7.8, 1.55, 0.24, -25.8, SW_Y + 0.78, -213.35, riverStoneMat, true);
  addBox(rarayGroup, 7.8, 1.65, 0.22, -25.8, SW_Y + 2.35, -213.35, blackPlasterMat, true);
  addBox(rarayGroup, 7.9, 0.1, 0.3, -25.8, SW_Y + 1.55, -213.35, paleConcreteMat);
  // Concrete planter step + potted plants at North entry
  addBox(rarayGroup, 1.35, 0.56, 0.65, -29.2, SW_Y + 0.28, -212.88, paleConcreteMat);
  for (const px of [-29.6, -29.2, -28.8]) {
    addBox(rarayGroup, 0.24, 0.22, 0.24, px, SW_Y + 0.67, -212.88, whitePlasterMat);
    const plant = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.22, 0)), leafMidMat);
    plant.position.set(px, SW_Y + 0.9, -212.88);
    rarayGroup.add(plant);
  }
  // Green & yellow wheeled trash bins
  addBox(rarayGroup, 0.48, 0.82, 0.52, -28.35, rampY(-28.35) + 0.41, -212.75, binGreenMat);
  addBox(rarayGroup, 0.52, 0.08, 0.56, -28.35, rampY(-28.35) + 0.85, -212.75, binYellowMat);
  addBox(rarayGroup, 0.46, 0.78, 0.5, -27.78, rampY(-27.78) + 0.39, -212.75, binYellowMat);
  // 2 parked bicycles leaning along North retaining wall
  const bikeWheelGeo = trackGeo(new THREE.TorusGeometry(0.28, 0.025, 6, 14));
  for (const [bx, col] of [
    [-26.95, 0x1d4ed8],
    [-26.15, 0x991b1b],
  ] as const) {
    const by = rampY(bx);
    const bGrp = new THREE.Group();
    bGrp.position.set(bx, by, -212.6);
    bGrp.rotation.y = 0.22;
    bGrp.rotation.x = -0.14;
    const frameMat = trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.4 }));
    for (const wx of [-0.46, 0.46]) {
      const w = new THREE.Mesh(bikeWheelGeo, darkSteelMat);
      w.position.set(wx, 0.3, 0);
      bGrp.add(w);
    }
    addBox(bGrp, 0.88, 0.04, 0.04, 0, 0.56, 0, frameMat);
    addBox(bGrp, 0.04, 0.56, 0.04, -0.22, 0.54, 0, frameMat);
    addBox(bGrp, 0.04, 0.58, 0.04, 0.38, 0.58, 0, frameMat);
    addBox(bGrp, 0.04, 0.04, 0.46, 0.38, 0.88, 0, darkSteelMat);
    rarayGroup.add(bGrp);
  }
  // Wall-mounted AC outdoor unit high on North black wall right beside cream studio (Photo 2)
  addBox(rarayGroup, 0.32, 0.56, 0.76, -22.75, SW_Y + 2.68, -212.55, whitePlasterMat);
  const acFan = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 14)), darkSteelMat);
  acFan.rotation.z = Math.PI / 2;
  acFan.position.set(-22.92, SW_Y + 2.68, -212.48);
  rarayGroup.add(acFan);

  // 2D. Cream minimalist "THE RARAY Sae" studio storefront cube (x = -22.2 .. -15.4, z = -209.6 .. -205.0)
  const studioBaseY = SW_Y + 0.42;
  // Back & side walls enclosing warm-lit minimalist salon interior
  addBox(rarayGroup, 0.26, 3.55, 4.6, -15.6, studioBaseY + 1.78, -207.3, brickAccentMat);
  addBox(rarayGroup, 6.6, 3.55, 0.24, -18.9, studioBaseY + 1.78, -209.52, creamStudioMat, true);
  addBox(rarayGroup, 6.6, 3.55, 0.24, -18.9, studioBaseY + 1.78, -205.08, creamStudioMat, true);
  addBox(rarayGroup, 6.8, 0.24, 4.7, -18.9, studioBaseY + 3.58, -207.3, creamStudioMat);
  // Front cream facade frame (header + flanking piers + arch reveal)
  addBox(rarayGroup, 0.34, 1.05, 4.66, -22.12, studioBaseY + 3.04, -207.3, creamStudioMat, true);
  addBox(rarayGroup, 0.34, 2.55, 0.44, -22.12, studioBaseY + 1.28, -209.38, creamStudioMat, true);
  addBox(rarayGroup, 0.34, 2.55, 0.44, -22.12, studioBaseY + 1.28, -205.22, creamStudioMat, true);
  // Crisp "THE RARAY Sae" logo signboard on cream header
  addSignPlane(rarayGroup, 4.1, 0.92, -22.31, studioBaseY + 3.04, -207.3, rarayStoreSignMat, -Math.PI / 2);
  // 2 slim vertical glowing warm LED wall sconces on flanking piers
  addBox(rarayGroup, 0.04, 0.62, 0.04, -22.3, studioBaseY + 1.92, -209.32, warmGlowMat);
  addBox(rarayGroup, 0.04, 0.62, 0.04, -22.3, studioBaseY + 1.92, -205.28, warmGlowMat);
  // White-framed 3-bay full-height glass storefront & centered glass entry door
  addBox(rarayGroup, 0.08, 2.5, 3.74, -22.08, studioBaseY + 1.25, -207.3, glassWindowMat);
  for (const mz of [-209.12, -208.05, -206.55, -205.48]) {
    addBox(rarayGroup, 0.1, 2.52, 0.07, -22.12, studioBaseY + 1.26, mz, whitePlasterMat);
  }
  addBox(rarayGroup, 0.1, 0.07, 3.76, -22.12, studioBaseY + 2.48, -207.3, whitePlasterMat);
  addBox(rarayGroup, 0.1, 0.07, 3.76, -22.12, studioBaseY + 1.88, -207.3, whitePlasterMat);
  // Visible warm-lit salon interior (white reception counter, warm round pendant lamp, framed artwork)
  addBox(rarayGroup, 0.95, 0.96, 1.7, -18.8, studioBaseY + 0.48, -206.2, whitePlasterMat);
  const salonLamp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 10, 8)), warmGlowMat);
  salonLamp.position.set(-19.5, studioBaseY + 2.15, -207.3);
  rarayGroup.add(salonLamp);
  addBox(rarayGroup, 0.06, 0.9, 0.68, -15.8, studioBaseY + 1.55, -207.3, warmInteriorMat);

  // 2E. 5 Parked GLB Motorcycles strictly on the sloped driveway (x = -29.1 .. -24.1) + small cone
  const helmetShellGeo = trackGeo(new THREE.SphereGeometry(0.13, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.64));
  const bikeSpecs: Array<{
    x: number;
    z: number;
    rotY: number;
    variant: OpenSourceBikeVariant;
    bodyHex: number;
    leanZ: number;
    helmetHex?: number;
  }> = [
    { x: -29.05, z: -210.45, rotY: Math.PI / 2 - 0.36, variant: 'MATIC', bodyHex: 0x18181b, leanZ: 0.08 },
    { x: -27.65, z: -210.75, rotY: Math.PI / 2 - 0.24, variant: 'SCOOPY_RETRO', bodyHex: 0x991b1b, leanZ: -0.07, helmetHex: 0xb91c1c },
    { x: -25.45, z: -209.45, rotY: Math.PI / 2 + 0.18, variant: 'MATIC', bodyHex: 0x27272a, leanZ: 0.08, helmetHex: 0xd9a726 },
    { x: -24.75, z: -208.25, rotY: Math.PI / 2 - 0.16, variant: 'MAXI', bodyHex: 0x7f1d1d, leanZ: -0.07 },
    { x: -24.15, z: -207.15, rotY: Math.PI / 2 + 0.14, variant: 'MATIC', bodyHex: 0x1e293b, leanZ: 0.08 },
  ];
  for (const bs of bikeSpecs) {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(bs.x, rampY(bs.x) + 0.02, bs.z);
    bikeRoot.rotation.y = bs.rotY;
    const fallbackGroup = new THREE.Group();
    const bMat = trackMat(new THREE.MeshStandardMaterial({ color: bs.bodyHex, roughness: 0.42, metalness: 0.3 }));
    addBox(fallbackGroup, 0.42, 0.52, 1.48, 0, 0.54, 0, bMat);
    bikeRoot.add(fallbackGroup);
    if (bs.helmetHex !== undefined) {
      const hMat = trackMat(new THREE.MeshStandardMaterial({ color: bs.helmetHex, roughness: 0.28 }));
      const h = new THREE.Mesh(helmetShellGeo, hMat);
      h.position.set(0.16, 1.06, 0.4);
      bikeRoot.add(h);
    }
    rarayGroup.add(bikeRoot);
    bikeSlots.push({
      bikeRoot,
      fallbackGroup,
      variant: bs.variant,
      bodyHex: bs.bodyHex,
      leanZ: bs.leanZ,
    });
  }
  const smallCone = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.11, 0.44, 10)), coneOrangeMat);
  smallCone.position.set(-28.35, rampY(-28.35) + 0.22, -210.95);
  rarayGroup.add(smallCone);

  group.add(rarayGroup);

  // =========================================================================
  // 3. SOUTH HALF: FOUR C'S CAFE & EATERY TERRACE + UNIFIED CANOPY + COLONIAL HOUSE
  //    (z = -204.2 .. -194.0)
  // =========================================================================
  const cafeGroup = new THREE.Group();
  cafeGroup.name = 'FourCsCafeTerraceAndHouse';

  // 3A. Elevated pale-concrete terrace plinth (x = -29.65 .. -21.5, z = -204.2 .. -194.2) + dark base crack detail
  addBox(cafeGroup, 8.2, 0.48, 10.0, -25.55, SW_Y + 0.24, -199.2, paleConcreteMat);
  addBox(cafeGroup, 8.0, 0.04, 9.8, -25.55, SW_Y + 0.49, -199.2, terracottaTileMat);
  // Subtle dark plaster crack line on front plinth face (Photo 3!)
  addBox(cafeGroup, 0.03, 0.06, 2.2, -29.67, SW_Y + 0.22, -199.8, blackPlasterMat);

  // 3B. Iconic white perforated concrete breeze-block (roster beton) terrace balustrade (Photo 3!)
  addBox(cafeGroup, 0.18, 0.98, 9.6, -29.58, SW_Y + 0.97, -199.2, rosterBetonMat, true);
  addBox(cafeGroup, 0.24, 0.08, 9.8, -29.58, SW_Y + 1.49, -199.2, whitePlasterMat);
  for (const cz of [-204.05, -200.85, -197.6, -194.35]) {
    addBox(cafeGroup, 0.26, 1.06, 0.26, -29.58, SW_Y + 1.01, cz, whitePlasterMat);
  }

  // 3C. Teal-green "Four C's Cafe & Eatery — Pesan di GrabFood" hanging banner + round green lightbox sign
  addBox(cafeGroup, 0.1, 1.12, 2.82, -29.5, SW_Y + 2.98, -200.1, darkSteelMat);
  addSignPlane(cafeGroup, 2.76, 1.08, -29.56, SW_Y + 2.98, -200.1, fourCsSignMat, -Math.PI / 2);

  // Projecting circular dark-green/white lightbox sign on center-North column (Photos 1 & 2!)
  const roundSign = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 18)), darkGreenSignMat);
  roundSign.rotation.x = Math.PI / 2;
  roundSign.position.set(-29.85, SW_Y + 2.65, -204.3);
  cafeGroup.add(roundSign);
  const roundSignRim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 0.11, 18)), whitePlasterMat);
  roundSignRim.rotation.x = Math.PI / 2;
  roundSignRim.position.set(-29.85, SW_Y + 2.65, -204.3);
  cafeGroup.add(roundSignRim);

  // 3D. Open-air warm-lit cafe interior (tables, chairs, brick/vine accent wall, bar, Edison string lights)
  const cafeFloorY = SW_Y + 0.5;
  for (const [tx, tz] of [
    [-27.8, -202.2],
    [-27.8, -197.4],
    [-25.4, -202.4],
    [-25.4, -196.8],
  ] as const) {
    addBox(cafeGroup, 0.92, 0.06, 0.92, tx, cafeFloorY + 0.74, tz, woodCafeMat);
    addBox(cafeGroup, 0.08, 0.74, 0.08, tx, cafeFloorY + 0.37, tz, darkSteelMat);
    for (const dz of [-0.62, 0.62]) {
      addBox(cafeGroup, 0.42, 0.05, 0.42, tx, cafeFloorY + 0.44, tz + dz, woodCafeMat);
      addBox(cafeGroup, 0.42, 0.42, 0.05, tx, cafeFloorY + 0.66, tz + dz * 1.32, woodCafeMat);
    }
  }
  // Exposed terracotta brick + climbing greenery accent pillar inside cafe (Photo 3 center!)
  addBox(cafeGroup, 0.65, 2.95, 1.85, -24.6, cafeFloorY + 1.48, -199.6, brickAccentMat);
  for (const [vy, vz] of [
    [2.3, -200.1],
    [1.8, -199.7],
    [1.3, -200.2],
    [2.1, -199.2],
  ] as const) {
    const vine = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.28, 0)), leafMidMat);
    vine.position.set(-24.98, cafeFloorY + vy, vz);
    cafeGroup.add(vine);
  }
  // Rear cafe storefront wall, glowing counter & glass windows (x = -21.6)
  addBox(cafeGroup, 0.24, 3.2, 9.8, -21.55, cafeFloorY + 1.6, -199.2, warmInteriorMat);
  addBox(cafeGroup, 0.14, 2.25, 4.2, -21.68, cafeFloorY + 1.18, -201.4, glassWindowMat);
  addBox(cafeGroup, 0.14, 2.25, 3.6, -21.68, cafeFloorY + 1.18, -196.6, glassWindowMat);
  addBox(cafeGroup, 0.85, 1.02, 3.2, -22.4, cafeFloorY + 0.51, -201.6, woodCafeMat);
  // Warm Edison string lights hanging under canopy across cafe terrace
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.055, 6, 6));
  for (let lz = -203.4; lz <= -195.0; lz += 1.2) {
    for (const lx of [-28.2, -26.2, -23.6]) {
      const bulb = new THREE.Mesh(bulbGeo, warmGlowMat);
      bulb.position.set(lx, SW_Y + 3.28, lz);
      cafeGroup.add(bulb);
    }
  }

  // 3E. Full-width continuous black steel truss canopy spanning BOTH RaraySae & Four C's (z = -213.4 .. -194.2)
  const canopySlope = Math.atan2(0.36, 8.0);
  const canopyRoof = addBox(cafeGroup, 8.2, 0.08, 19.2, -25.8, SW_Y + 3.74, -203.8, canopyPolyMat, true);
  canopyRoof.rotation.z = canopySlope;
  // Front perimeter truss beams & steel columns
  addBox(cafeGroup, 0.08, 0.22, 19.2, -29.8, SW_Y + 3.5, -203.8, darkSteelMat);
  addBox(cafeGroup, 0.06, 0.06, 19.2, -27.2, SW_Y + 3.64, -203.8, darkSteelMat);
  addBox(cafeGroup, 0.06, 0.06, 19.2, -24.4, SW_Y + 3.78, -203.8, darkSteelMat);
  for (const pz of [-213.2, -208.8, -204.3, -199.2, -194.3]) {
    addBox(cafeGroup, 0.09, 3.55, 0.09, -29.75, SW_Y + 1.78, pz, darkSteelMat);
    const trussBar = addBox(cafeGroup, 8.0, 0.14, 0.06, -25.8, SW_Y + 3.62, pz, darkSteelMat);
    trussBar.rotation.z = canopySlope;
  }

  // 3F. Classic 2-story Bandung colonial house & terracotta genteng hipped roof behind canopy (x = -21.5 .. -15.0)
  addBox(cafeGroup, 6.4, 2.05, 19.0, -18.25, SW_Y + 4.58, -203.8, whitePlasterMat, true);
  for (const wz of [-211.0, -207.2, -203.6, -200.0, -196.4]) {
    addBox(cafeGroup, 0.12, 1.25, 1.85, -21.48, SW_Y + 4.55, wz, glassWindowMat);
    addBox(cafeGroup, 0.14, 0.08, 1.95, -21.5, SW_Y + 5.2, wz, whitePlasterMat);
    addBox(cafeGroup, 0.14, 0.08, 1.95, -21.5, SW_Y + 3.92, wz, whitePlasterMat);
  }
  // Sloped weathered terracotta genteng pitched roof + ridge cap (bounds strictly inside z = -213.3 .. -194.3)
  const westRoof = addBox(cafeGroup, 4.15, 0.18, 18.8, -19.85, SW_Y + 6.72, -203.8, gentengRoofMat, true);
  westRoof.rotation.z = 0.56;
  const eastRoof = addBox(cafeGroup, 4.15, 0.18, 18.8, -16.65, SW_Y + 6.72, -203.8, gentengRoofMat);
  eastRoof.rotation.z = -0.56;
  // Gable attic infill walls so zero sky gap under pitched roof
  addBox(cafeGroup, 3.6, 1.8, 18.4, -18.25, SW_Y + 6.35, -203.8, whitePlasterMat);
  addBox(cafeGroup, 0.34, 0.24, 18.9, -18.25, SW_Y + 7.82, -203.8, gentengRoofMat);

  group.add(cafeGroup);

  // =========================================================================
  // 4. SIDEWALK FOREGROUND: BLUE LAMP POST, PLANTERS, STAGHORN-FERN TREE,
  //    4-POLE UTILITY CLUSTER & LUSH FOLIAGE (x = -31.85 .. -29.8)
  // =========================================================================
  const sidewalkGroup = new THREE.Group();
  sidewalkGroup.name = 'RaraySaeFourCsSidewalkAndGreenery';

  // 4A. Blue vintage Bandung cast-iron lamp post + tall silver street banner (x = -31.55, z = -205.35, Photos 1 & 2)
  const lampBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 1.15, 10)), blueLampMat);
  lampBase.position.set(-31.55, SW_Y + 0.58, -205.35);
  sidewalkGroup.add(lampBase);
  const lampShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.085, 5.4, 10)), blueLampMat);
  lampShaft.position.set(-31.55, SW_Y + 3.82, -205.35);
  sidewalkGroup.add(lampShaft);
  addBox(sidewalkGroup, 0.06, 1.65, 0.36, -31.58, SW_Y + 4.05, -205.35, silverBannerMat);

  // 4B. Center sidewalk stone-curbed planter bed + staghorn-fern forked tree (x = -30.55, z = -204.3)
  addBox(sidewalkGroup, 1.25, 0.26, 2.5, -30.55, SW_Y + 0.13, -204.3, paleConcreteMat);
  addBox(sidewalkGroup, 1.05, 0.24, 2.28, -30.55, SW_Y + 0.16, -204.3, soilMat);
  // Burgundy-red cordyline/croton & tropical green understory shrubs (Photo 1 & 3!)
  for (const [sx, sy, sz, r, isRed] of [
    [-30.72, 0.65, -204.95, 0.38, true],
    [-30.42, 0.72, -204.5, 0.42, false],
    [-30.75, 0.68, -203.95, 0.4, true],
    [-30.35, 0.62, -203.45, 0.36, false],
    [-30.65, 0.58, -205.25, 0.34, false],
    [-30.52, 0.78, -204.18, 0.35, true],
  ] as const) {
    const shrub = new THREE.Mesh(
      trackGeo(new THREE.DodecahedronGeometry(r, 1)),
      isRed ? redShrubMat : leafMidMat
    );
    shrub.scale.set(0.95, 1.15, 0.95);
    shrub.position.set(sx, SW_Y + sy, sz);
    sidewalkGroup.add(shrub);
  }
  // Rough-barked forked tree trunk + iconic staghorn fern (simbar menjangan) mounted on bark!
  const centerTrunkLower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.34, 4.2, 9)), barkMat);
  centerTrunkLower.position.set(-30.55, SW_Y + 2.1, -204.3);
  sidewalkGroup.add(centerTrunkLower);
  const branchNorth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.21, 4.6, 8)), barkMat);
  branchNorth.position.set(-30.42, SW_Y + 6.1, -204.85);
  branchNorth.rotation.x = -0.22;
  sidewalkGroup.add(branchNorth);
  const branchSouth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.15, 0.22, 4.8, 8)), barkMat);
  branchSouth.position.set(-30.45, SW_Y + 6.2, -203.8);
  branchSouth.rotation.x = 0.2;
  sidewalkGroup.add(branchSouth);
  // Staghorn fern shield + drooping bright green fronds on trunk at y = SW_Y + 2.15
  const fernShield = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.26, 0)), fernShieldMat);
  fernShield.scale.set(0.7, 1.1, 1.0);
  fernShield.position.set(-30.82, SW_Y + 2.18, -204.35);
  sidewalkGroup.add(fernShield);
  const fernFronds = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.38, 1)), leafBrightMat);
  fernFronds.scale.set(0.8, 1.35, 0.95);
  fernFronds.position.set(-30.92, SW_Y + 1.88, -204.32);
  sidewalkGroup.add(fernFronds);
  // Center tree upper leafy canopy (strictly East of curb x >= -31.85)
  for (const [cx, cy, cz, r, mat] of [
    [-30.15, 7.6, -204.9, 1.25, leafDarkMat],
    [-29.9, 8.1, -203.7, 1.3, leafMidMat],
    [-30.45, 7.4, -204.2, 1.15, leafBrightMat],
  ] as const) {
    const crown = new THREE.Mesh(trackGeo(createBranchSpray(2 * r)), treeFoliage(mat));
    crown.scale.set(1.05, 0.78, 1.15);
    crown.position.set(cx, SW_Y + cy, cz);
    sidewalkGroup.add(crown);
  }

  // 4C. Iconic 4-pole utility cluster (3 rusty steel poles + 1 silver pole on concrete footing) & cable bundle (Photo 3!)
  for (const pz of [-202.3, -201.95, -201.6]) {
    const rustyPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.088, 8.8, 8)), rustyPoleMat);
    rustyPole.position.set(-30.55, SW_Y + 4.4, pz);
    sidewalkGroup.add(rustyPole);
  }
  addBox(sidewalkGroup, 0.36, 0.42, 0.36, -30.55, SW_Y + 0.21, -201.22, paleConcreteMat);
  const silverPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.082, 8.8, 8)), silverPoleMat);
  silverPole.position.set(-30.55, SW_Y + 4.4, -201.22);
  sidewalkGroup.add(silverPole);
  // Thick bundled dark overhead cables spanning across the entire frontage (z = -215.8 .. -194.2)
  for (const [cy, ox] of [
    [5.1, -0.05],
    [5.35, 0.06],
    [5.65, -0.08],
    [6.05, 0.04],
  ] as const) {
    addBox(sidewalkGroup, 0.045, 0.045, 21.6, -30.55 + ox, SW_Y + cy, -205.0, darkSteelMat);
  }

  // 4D. South-right sidewalk planter bed & lush feathery shade tree (x = -30.55, z = -195.8, biased North so max.z <= -193.7!)
  addBox(sidewalkGroup, 1.25, 0.26, 2.4, -30.55, SW_Y + 0.13, -195.8, paleConcreteMat);
  addBox(sidewalkGroup, 1.05, 0.24, 2.18, -30.55, SW_Y + 0.16, -195.8, soilMat);
  for (const [sx, sy, sz, r] of [
    [-30.65, 0.62, -196.45, 0.42],
    [-30.45, 0.7, -195.85, 0.45],
    [-30.62, 0.6, -195.25, 0.38],
  ] as const) {
    const s = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(r, 1)), leafDarkMat);
    s.position.set(sx, SW_Y + sy, sz);
    sidewalkGroup.add(s);
  }
  const southTrunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.3, 8.0, 9)), barkMat);
  southTrunk.position.set(-30.55, SW_Y + 4.0, -195.8);
  sidewalkGroup.add(southTrunk);
  // Low sweeping bright-green feathery tropical foliage framing Four C's Cafe right side (Photo 3!)
  for (const [fx, fy, fz, r, mat] of [
    [-30.45, 2.95, -197.45, 0.92, leafBrightMat],
    [-30.1, 3.65, -196.6, 1.05, leafMidMat],
    [-30.3, 4.45, -195.95, 1.08, leafBrightMat],
    [-29.95, 7.2, -196.2, 1.25, leafDarkMat],
    [-30.25, 6.8, -195.55, 1.15, leafMidMat],
  ] as const) {
    const f = new THREE.Mesh(trackGeo(createBranchSpray(2 * r)), treeFoliage(mat));
    f.scale.set(0.95, 0.85, 1.0);
    f.position.set(fx, SW_Y + fy, fz);
    sidewalkGroup.add(f);
  }

  // 4E. Far-North overhanging tropical tree above left white fence (x = -28.9, z = -214.8, biased South so min.z >= -216.2!)
  const northTrunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 4.8, 8)), barkMat);
  northTrunk.position.set(-28.9, SW_Y + 2.4, -214.65);
  sidewalkGroup.add(northTrunk);
  for (const [nx, ny, nz, r, mat] of [
    [-29.1, 4.95, -214.55, 1.1, leafDarkMat],
    [-28.5, 5.45, -214.1, 1.18, leafMidMat],
    [-29.35, 4.45, -214.4, 0.92, leafBrightMat],
  ] as const) {
    const nc = new THREE.Mesh(trackGeo(createBranchSpray(2 * r)), treeFoliage(mat));
    nc.scale.set(1.0, 0.82, 0.95);
    nc.position.set(nx, SW_Y + ny, nz);
    sidewalkGroup.add(nc);
  }

  group.add(sidewalkGroup);

  const signBinder = createSignTextureBinder(trackTex);
  signBinder.bind('/textures/unikom/brands/raraysae_fascia.jpg', rarayStoreSignMat, { alsoEmissiveMap: true });
  signBinder.bind('/textures/unikom/brands/raraysae_fascia.jpg', rarayFenceBannerMat);

  const dispose = () => {
    signBinder.markDisposed();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, bikeSlots, dispose };
}
