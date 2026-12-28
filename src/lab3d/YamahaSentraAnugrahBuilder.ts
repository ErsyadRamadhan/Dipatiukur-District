import { createBranchSpray, treeFoliage } from './TreeAssets';
﻿import * as THREE from 'three';
import type {
  NorthToBetuahBikeSlot,
  NorthToBetuahCarSlot,
  NorthToBetuahCullZone,
} from './DipatiUkurNorthToBetuahBuilder';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';

export interface YamahaSentraAnugrahHandle {
  group: THREE.Group;
  carSlots: NorthToBetuahCarSlot[];
  bikeSlots: NorthToBetuahBikeSlot[];
  cullZones: NorthToBetuahCullZone[];
  dispose: () => void;
}

// Exact East property edge aligned along Jl. Dipati Ukur (DU_BETUAH_S -> DU_MULTATULI).
// Facing East (+X) from Jl. Dipati Ukur (Martabak Mertua at localZ = -21.0 .. -26.0):
//   - Local -Z is SCREEN LEFT  (toward Jl. Multatuli: Utility Poles, Tree, Pos Satpam, 73A Gate, NO PORK LARD)
//   - Local -23.75 is SCREEN CENTER (YAMAHA SENTRA ANUGRAH MOTOR directly across from Martabak Mertua!)
//   - Local +Z is SCREEN RIGHT (toward DU_BETUAH_S: Black Gable, Red Car Driveway, Classic White Villa)
const DU_SOUTH_ROT_Y = -0.07815;
const EAST_ORIGIN_X = -32.926;
const EAST_ORIGIN_Z = -281.329;

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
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
 * 1:1 Photorealistic East-side Jl. Dipati Ukur frontage matching the 6 Street View photos
 * of Yamaha Sentra Anugrah Motor, aligned directly across from Martabak Mertua:
 *  1. Classic White Villa (+4.5 .. -7.5) & Red Car Driveway (-7.5 .. -11.3, Photo 4):
 *     - 2-story white Bandung residence with upper balcony, brown wood windows, hipped roof
 *     - Concrete driveway with painted white parking bay line, black sidewalk bollards + sagging chain,
 *       grey plastered wall + black vertical iron fence & galvanized mini gate, rear frosted-glass
 *       sliding gate under carport, and drivable Red Hatchback
 *  2. Peaked Black Corrugated Gable (-11.3 .. -15.5, Photo 4) & Main Yamaha Sentra Anugrah Motor
 *     (-15.5 .. -32.0, center -23.75, Photos 1, 2, 3, 5):
 *     - Dark vertical corrugated spandek gable with recessed upper-right square window & shadowed carport
 *     - High-res silver-grey ACP panel facade with crisp panel grid, parapet trim & shadowed soffit
 *     - Raised 3D ACP placard + 3D circular chrome/red Yamaha tuning-fork medallion + 3D relief text
 *     - Bright red fascia header "SALES • SERVICE • SPARE PART" wrapping left/center bays
 *     - Left 2-story black-slatted mezzanine overhang, yellow Fazzio/Filano promo banner, dark-blue
 *       Yamaha interior backdrop, ceiling light strips, 2 yellow display scooters, galvanized fence
 *       with yellow "DILARANG MEMBUANG SAMPAH DISINI !!" banner, and massive roadside tree with
 *       detailed Tanduk Rusa (staghorn fern) cluster
 *     - Center aluminum-framed glass doors + 2 detailed black mini pickup trucks with cab-guard racks,
 *       flatbed ribs & "Sentra" side decals
 *     - Right pleated off-white folding accordion gate ("pintu harmonika") + 6 angled motorcycles
 *  3. Left/South Transition (-32.0 .. -39.8, Photo 6):
 *     - 3 clustered dark utility poles + junction boxes + coiled cables + multi-strand overhead cables
 *       + 2 grey stone sphere bollards ("bola beton")
 *     - Shade tree in brick planter pit with yellow "DILARANG BUANG SAMPAH DISINI" trunk wrap
 *     - Dark grey concrete wall w/ textured stone base + recessed white guard room (Pos Satpam)
 *     - Black wrought-iron gate with 3 gold/yellow circular medallions + "73A" address pillar
 *     - Dark-grey & white "NO PORK NO LARD" booth ending cleanly at localZ = -39.8
 */
export function buildYamahaSentraAnugrahRow(options: { groundY: number }): YamahaSentraAnugrahHandle {
  const SW_Y = options.groundY;
  const group = new THREE.Group();
  group.name = 'DipatiUkurYamahaOppositeRow';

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

  const signAtlas = createSignAtlas(2048, 2048);

  const addSignPlane = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    matOrTile: THREE.Material | SignAtlasTile,
    rotY = -Math.PI / 2
  ): THREE.Mesh => {
    const mesh =
      'u0' in matOrTile
        ? signAtlas.createSignMesh(w, h, matOrTile, trackGeo)
        : new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, h)), matOrTile);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  const makePatternMat = (
    w: number,
    h: number,
    drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    opts?: {
      repeatX?: number;
      repeatY?: number;
      roughness?: number;
      metalness?: number;
      transparent?: boolean;
      opacity?: number;
    }
  ): THREE.MeshStandardMaterial => {
    const res = makeCanvas(w, h);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      drawFn(res.ctx, w, h);
      const rep = (opts?.repeatX ?? 1) !== 1 || (opts?.repeatY ?? 1) !== 1;
      tex = trackTex(makeTex(res.canvas, opts?.repeatX ?? 1, opts?.repeatY ?? 1, rep));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: opts?.roughness ?? 0.65,
        metalness: opts?.metalness ?? 0.08,
        ...(opts?.transparent ? { transparent: true, opacity: opts.opacity ?? 0.75 } : {}),
      })
    );
  };

  // =========================================================================
  // SHARED ARCHITECTURAL & PHOTO-MATCHED PBR MATERIALS
  // =========================================================================
  const acpCladdingMat = makePatternMat(
    512,
    512,
    (ctx, w, h) => {
      // Brushed silver-grey aluminum composite panel gradient (Photos 1 & 2)
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#cfd4da');
      grad.addColorStop(0.5, '#c5cbd2');
      grad.addColorStop(1, '#bcc2ca');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle brushed aluminum sheen & panel-to-panel tonal variation
      const cols = 3;
      const rows = 4;
      const cw = w / cols;
      const ch = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const delta = ((r * 7 + c * 13) % 5) - 2;
          ctx.fillStyle = delta >= 0 ? `rgba(255,255,255,${0.025 * delta})` : `rgba(20,25,35,${-0.02 * delta})`;
          ctx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);
          // Upper bevel highlight
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(c * cw + 2, r * ch + 3, cw - 4, 3);
        }
      }
      // Crisp recessed dark panel joints
      ctx.fillStyle = '#5e656f';
      for (let r = 0; r < rows; r++) {
        ctx.fillRect(0, Math.round(r * ch), w, 4);
      }
      for (let c = 0; c < cols; c++) {
        ctx.fillRect(Math.round(c * cw), 0, 4, h);
      }
    },
    { repeatX: 2, repeatY: 1, roughness: 0.36, metalness: 0.42 }
  );

  const blackSpandekMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      // Matte charcoal-black vertical corrugated spandek sheets (Photo 4)
      ctx.fillStyle = '#252930';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = '#14171c';
        ctx.fillRect(x, 0, 5, h);
        ctx.fillStyle = 'rgba(255,255,255,0.09)';
        ctx.fillRect(x + 5, 0, 3, h);
        ctx.fillStyle = '#2d323a';
        ctx.fillRect(x + 8, 0, 8, h);
      }
      // Horizontal sheet lap seam
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 126, w, 3);
    },
    { repeatX: 2, repeatY: 2, roughness: 0.54, metalness: 0.28 }
  );

  const conblockApronMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      // Weathered grey-beige interlocking conblock forecourt (Photos 1 & 2)
      ctx.fillStyle = '#979087';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(42,38,34,0.3)';
      ctx.lineWidth = 2;
      for (let r = 0; r < 16; r += 1) {
        const y = r * 16;
        const off = (r % 2) * 16;
        for (let c = -1; c < 9; c += 1) {
          const shade = ((r * 5 + c * 11) % 7) - 3;
          ctx.fillStyle = shade > 0 ? `rgba(255,250,242,${shade * 0.025})` : `rgba(30,28,25,${-shade * 0.025})`;
          ctx.fillRect(c * 32 + off + 1, y + 1, 30, 14);
          ctx.strokeRect(c * 32 + off, y, 32, 16);
        }
      }
      // Subtle pale stall stripe
      ctx.fillStyle = 'rgba(241,245,249,0.42)';
      ctx.fillRect(10, 0, 7, h);
    },
    { repeatX: 4, repeatY: 6, roughness: 0.9 }
  );

  const drivewayConcreteMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      // Light grey concrete driveway with subtle conblock texture & tire wear (Photo 4)
      ctx.fillStyle = '#b4b1aa';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(65,62,58,0.18)';
      ctx.lineWidth = 1.5;
      for (let r = 0; r < 16; r++) {
        const y = r * 16;
        const off = (r % 2) * 16;
        for (let c = -1; c < 9; c++) {
          ctx.strokeRect(c * 32 + off, y, 32, 16);
        }
      }
      ctx.fillStyle = 'rgba(70,68,62,0.12)';
      ctx.fillRect(36, 0, 42, h);
      ctx.fillRect(168, 0, 42, h);
    },
    { repeatX: 2, repeatY: 3, roughness: 0.88 }
  );

  const foldingGateMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      // Realistic pleated off-white folding accordion gate ("pintu harmonika", Photos 1 & 2)
      ctx.fillStyle = '#d3d7dc';
      ctx.fillRect(0, 0, w, h);
      const pleats = 8;
      const pw = w / pleats;
      for (let i = 0; i < pleats; i++) {
        const x = i * pw;
        const grad = ctx.createLinearGradient(x, 0, x + pw, 0);
        grad.addColorStop(0, '#8d949e');
        grad.addColorStop(0.18, '#e3e6ea');
        grad.addColorStop(0.75, '#c7ccd3');
        grad.addColorStop(1, '#7a818b');
        ctx.fillStyle = grad;
        ctx.fillRect(x, 0, pw, h);
        // Vertical hinge seam
        ctx.fillStyle = '#4b525c';
        ctx.fillRect(x, 0, 2, h);
      }
      // Mid-height lock bar & subtle wear at bottom
      ctx.fillStyle = '#5f6773';
      ctx.fillRect(0, 128, w, 5);
      ctx.fillStyle = 'rgba(40,42,46,0.18)';
      ctx.fillRect(0, h - 22, w, 22);
    },
    { repeatX: 2, repeatY: 1, roughness: 0.52, metalness: 0.34 }
  );

  const frostedGateMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      // Translucent frosted polycarbonate/glass sliding gate under carport (Photo 4)
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#9ba2ab');
      grad.addColorStop(0.45, '#c4cad1');
      grad.addColorStop(1, '#7c838c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      // Dark steel frame grid
      ctx.strokeStyle = '#20242a';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      for (let x = 64; x < w; x += 64) {
        ctx.fillStyle = '#20242a';
        ctx.fillRect(x - 3, 0, 6, h);
      }
      ctx.fillStyle = '#20242a';
      ctx.fillRect(0, 150, w, 7);
    },
    { repeatX: 1, repeatY: 1, roughness: 0.32, metalness: 0.25, transparent: true, opacity: 0.88 }
  );

  const villaRoofMat = makePatternMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#624839';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 20) {
        ctx.fillStyle = y % 40 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.06)';
        ctx.fillRect(0, y, w, 5);
      }
    },
    { repeatX: 3, repeatY: 3, roughness: 0.86 }
  );

  const whiteWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.82 }));
  const creamWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe9e4d9, roughness: 0.84 }));
  const greyWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8d9196, roughness: 0.88 }));
  const darkConcreteWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b4e52, roughness: 0.9 }));
  const darkStoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x52565c, roughness: 0.9 }));
  const bollardStoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.88 }));
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d2128, roughness: 0.48, metalness: 0.45 }));
  const galvSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xaab1ba, roughness: 0.4, metalness: 0.5 }));
  const cableBlackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.72 }));
  const yamahaRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd02a1f, roughness: 0.38, metalness: 0.14 }));
  const yamahaBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x172b5e, roughness: 0.58, metalness: 0.15 }));
  const chromeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.18, metalness: 0.82 }));
  const darkInteriorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x191c20, roughness: 0.92 }));
  const soffitDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2a2d32, roughness: 0.86 }));
  const paintLineWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.85 }));
  const ceilingLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe2ecff, emissiveIntensity: 0.85, roughness: 0.25 })
  );
  const woodBrownMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b2f21, roughness: 0.74 }));
  const glassShopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x243447,
      roughness: 0.14,
      metalness: 0.34,
      transparent: true,
      opacity: 0.54,
    })
  );
  const pickupBlackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.34, metalness: 0.44 }));
  const pickupBedFloorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4a433d, roughness: 0.82 }));
  const pickupTireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.88 }));
  const amberLightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3 }));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x564638, roughness: 0.94 }));
  const mossBrownMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x865432, roughness: 0.92 }));
  const fernGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4d8b31, roughness: 0.76 }));
  const fernLightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6ca442, roughness: 0.74 }));
  const leafDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x255323, roughness: 0.8 }));
  const leafMidMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b7731, roughness: 0.76 }));

  // =========================================================================
  // MAIN WORLD-ALIGNED EAST ZONE CONTAINER
  // =========================================================================
  const zone = new THREE.Group();
  zone.name = 'YamahaSentraAnugrahRow';
  zone.position.set(EAST_ORIGIN_X, SW_Y, EAST_ORIGIN_Z);
  zone.rotation.y = DU_SOUTH_ROT_Y;
  group.add(zone);

  const carSlots: NorthToBetuahCarSlot[] = [];
  const bikeSlots: NorthToBetuahBikeSlot[] = [];

  const addCarSlot = (
    x: number,
    z: number,
    rotY: number,
    variant: OpenSourceCarVariant,
    bodyHex: number,
    targetLength: number
  ) => {
    const carRoot = new THREE.Group();
    carRoot.position.set(x, 0.03, z);
    carRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    const fbMat = trackMat(new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.35, metalness: 0.3 }));
    addBox(fallbackGroup, 1.7, 1.28, targetLength * 0.9, 0, 0.7, 0, fbMat);
    carRoot.add(fallbackGroup);
    zone.add(carRoot);
    carSlots.push({ carRoot, fallbackGroup, variant, bodyHex, targetLength });
  };

  const addBikeSlot = (
    x: number,
    z: number,
    rotY: number,
    variant: OpenSourceBikeVariant,
    bodyHex: number,
    leanZ: number
  ) => {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(x, 0.03, z);
    bikeRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    const fbMat = trackMat(new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.42, metalness: 0.3 }));
    addBox(fallbackGroup, 0.42, 0.52, 1.45, 0, 0.54, 0, fbMat);
    bikeRoot.add(fallbackGroup);
    zone.add(bikeRoot);
    bikeSlots.push({ bikeRoot, fallbackGroup, variant, bodyHex, leanZ });
  };

  const addShadeTree = (parent: THREE.Object3D, x: number, z: number, scale = 1.0) => {
    addCyl(parent, 0.22 * scale, 0.34 * scale, 3.8 * scale, 8, x, 1.9 * scale, z, trunkMat, true);
    const c1 = new THREE.Mesh(trackGeo(createBranchSpray(2 * 1.75 * scale)), treeFoliage(leafDarkMat));
    c1.position.set(x, 4.6 * scale, z);
    c1.scale.set(1.18, 0.85, 1.18);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(trackGeo(createBranchSpray(2 * 1.4 * scale)), treeFoliage(leafMidMat));
    c2.position.set(x - 0.55 * scale, 5.2 * scale, z + 0.35 * scale);
    const c3 = new THREE.Mesh(trackGeo(createBranchSpray(2 * 1.25 * scale)), treeFoliage(leafMidMat));
    c3.position.set(x + 0.45 * scale, 4.9 * scale, z - 0.45 * scale);
    parent.add(c1, c2, c3);
  };

  // =========================================================================
  // ATLAS SIGNAGE & PHOTO-MATCHED BANNERS (packed onto 1 shared 2048x2048 atlas)
  // =========================================================================
  const yamahaBoardTile = signAtlas.addTile(512, 140, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#cfd4da');
    grad.addColorStop(1, '#bfc5cd');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(80,86,96,0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    // Circular red/chrome tuning-fork emblem (backed by 3D medallion in scene)
    const cx = 74;
    const cy = h / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.fillStyle = '#b91c1c';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#e5e7eb';
    ctx.stroke();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    for (const ang of [-Math.PI / 2, -Math.PI / 2 + (2 * Math.PI) / 3, -Math.PI / 2 - (2 * Math.PI) / 3]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * 34, cy + Math.sin(ang) * 34);
      ctx.stroke();
    }
    // 3D relief drop shadow + bold red-orange YAMAHA lettering (Photos 1 & 2)
    ctx.font = '900 74px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(35,18,15,0.48)';
    ctx.fillText('YAMAHA', 135, cy + 8);
    ctx.fillStyle = '#d94524';
    ctx.fillText('YAMAHA', 131, cy + 4);
  });

  const sentraSubTile = signAtlas.addTile(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#c8cdd4';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(90,96,106,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
    ctx.font = '900 32px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillText('SENTRA ANUGRAH MOTOR', w / 2 + 2, h / 2 + 2);
    ctx.fillStyle = '#181b20';
    ctx.fillText('SENTRA ANUGRAH MOTOR', w / 2, h / 2);
  });

  const serviceHeaderTile = signAtlas.addTile(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#cc291f';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, 0, w, 6);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('SALES • SERVICE • SPARE PART', 26, h / 2 + 1);
  });

  const dilarangTile = signAtlas.addTile(320, 140, (ctx, w, h) => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#18181b';
    ctx.font = '900 28px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DILARANG', w / 2, 40);
    ctx.font = '700 20px Arial, sans-serif';
    ctx.fillText('MEMBUANG SAMPAH', w / 2, 76);
    ctx.font = '900 30px Arial, sans-serif';
    ctx.fillText('DISINI !!', w / 2, 114);
  });

  const fazzioBannerTile = signAtlas.addTile(384, 160, (ctx, w, h) => {
    // Yellow Yamaha Fazzio/Filano retro scooter promo banner (Photos 2 & 3)
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#fde047');
    grad.addColorStop(1, '#facc15');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Red corner burst
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(178, 42, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 13px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HYBRID', 178, 46);
    // Stylized retro scooter silhouettes (left dark/cream, right mint/black)
    const drawScooter = (sx: number, sy: number, body: string) => {
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(sx - 26, sy + 28, 16, 0, Math.PI * 2);
      ctx.arc(sx + 28, sy + 28, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = body;
      ctx.fillRect(sx - 28, sy - 6, 46, 26);
      ctx.fillRect(sx + 10, sy - 34, 14, 52);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(sx + 20, sy - 26, 9, 0, Math.PI * 2);
      ctx.fill();
    };
    drawScooter(76, 96, '#334155');
    drawScooter(250, 96, '#0f766e');
    drawScooter(335, 98, '#1e3a8a');
    ctx.fillStyle = '#1e293b';
    ctx.font = '900 18px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('YAMAHA FAZZIO', 14, 24);
  });

  const yamahaBackdropTile = signAtlas.addTile(320, 180, (ctx, w, h) => {
    // Dark-blue Yamaha interior showroom backdrop wall (Photos 2 & 3)
    ctx.fillStyle = '#13234d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YAMAHA', w / 2, 32);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(24, 54, w - 48, 5);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 16px Arial, sans-serif';
    ctx.fillText('SEMAKIN DI DEPAN', w / 2, 84);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(28, 102, 118, 64);
    ctx.fillRect(174, 102, 118, 64);
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 102, 118, 64);
    ctx.strokeRect(174, 102, 118, 64);
  });

  const pickupDecalTile = signAtlas.addTile(256, 128, (ctx, w, h) => {
    // Black pickup side cab/bed decal: white "Sentra" script + red stripe (Photo 3!)
    ctx.fillStyle = '#181a1f';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic 900 42px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Sentra', w / 2, 48);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(22, 82, w - 44, 12);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 14px Arial, sans-serif';
    ctx.fillText('YAMAHA ANUGRAH MOTOR', w / 2, 110);
  });

  const trunkDilarangTile = signAtlas.addTile(256, 128, (ctx, w, h) => {
    // Yellow "DILARANG BUANG SAMPAH DISINI" sign wrapped around shade tree trunk (Photo 6)
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#854d0e';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#18181b';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DILARANG BUANG', w / 2, 48);
    ctx.fillText('SAMPAH DISINI', w / 2, 86);
  });

  const pillar73ATile = signAtlas.addTile(160, 220, (ctx, w, h) => {
    // White gate pillar with crisp "73A" address plate & street stencil (Photo 6)
    ctx.fillStyle = '#e8eaed';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#18181b';
    ctx.font = '900 42px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('73A', w / 2, 74);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(34, 112);
    ctx.bezierCurveTo(118, 122, 32, 158, 122, 178);
    ctx.stroke();
    ctx.font = 'italic 800 24px Arial, sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText('DU', w / 2, 206);
  });

  const goldGatePanelTile = signAtlas.addTile(384, 144, (ctx, w, h) => {
    // Black iron gate lower panel with 3 gold/yellow ornate circular medallions (Photo 6!)
    ctx.fillStyle = '#141619';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2e3238';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    for (const cx of [64, 192, 320]) {
      ctx.beginPath();
      ctx.arc(cx, h / 2, 48, 0, Math.PI * 2);
      ctx.fillStyle = '#b59224';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#18181b';
      ctx.stroke();
      // Inner stylized swirling motif matching Photo 6
      ctx.strokeStyle = '#231f14';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx - 10, h / 2 - 4, 24, 0.2, Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 12, h / 2 + 6, 20, Math.PI * 0.8, Math.PI * 2.1);
      ctx.stroke();
    }
  });

  const stonePlinthTile = signAtlas.addTile(256, 96, (ctx, w, h) => {
    // Textured dark stone plinth under grey wall (Photo 6)
    ctx.fillStyle = '#2d3138';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    for (let y = 8; y < h; y += 22) {
      for (let x = 6; x < w; x += 28) {
        ctx.strokeRect(x + ((y / 22) % 2) * 10, y, 22, 16);
      }
    }
  });

  const posKeamananTile = signAtlas.addTile(384, 96, (ctx, w, h) => {
    // Light-grey ACP frieze: burgundy octagon "NO PORK LARD" badges flanking a leaping orange tiger
    ctx.fillStyle = '#d4d7da';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b9bdc1';
    ctx.fillRect(0, h - 6, w, 6);
    const octagon = (cx: number, cy: number, r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (Math.PI / 4) * i + Math.PI / 8;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };
    const badge = (cx: number) => {
      const cy = h / 2;
      octagon(cx, cy, 42);
      ctx.fillStyle = '#7a1f2b';
      ctx.fill();
      octagon(cx, cy, 36);
      ctx.strokeStyle = '#f1e4d0';
      ctx.lineWidth = 2;
      ctx.stroke();
      octagon(cx, cy, 31);
      ctx.strokeStyle = '#c99a8f';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#f8efe0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 17px Georgia, serif';
      ctx.fillText('NO', cx, cy - 15);
      ctx.fillText('PORK', cx, cy);
      ctx.fillText('LARD', cx, cy + 15);
    };
    badge(52);
    badge(w - 52);
    // Small side "NO" oval emblems
    for (const ox of [112, w - 112]) {
      ctx.beginPath();
      ctx.ellipse(ox, h / 2, 16, 22, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#7a1f2b';
      ctx.fill();
      ctx.fillStyle = '#f8efe0';
      ctx.font = '900 15px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NO', ox, h / 2);
    }
    // Leaping orange tiger (stylised)
    const tiger = (cx: number, cy: number, s: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(s, s);
      ctx.fillStyle = '#e8741c';
      ctx.beginPath();
      ctx.ellipse(0, 0, 34, 13, -0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(34, -9, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-28, 6, 6, 18);
      ctx.fillRect(-14, 8, 6, 18);
      ctx.fillRect(14, 6, 6, 17);
      ctx.fillRect(26, 4, 6, 15);
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#e8741c';
      ctx.beginPath();
      ctx.moveTo(-32, -2);
      ctx.quadraticCurveTo(-52, -26, -40, -30);
      ctx.stroke();
      ctx.fillStyle = '#2a1608';
      for (let i = -3; i <= 2; i += 1) {
        ctx.fillRect(i * 11, -12, 3.5, 12);
      }
      ctx.beginPath();
      ctx.arc(38, -11, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    tiger(w / 2, h / 2 + 2, 1.15);
  });

  const boothCharcoalTile = signAtlas.addTile(256, 192, (ctx, w, h) => {
    // Dark warm-charcoal ACP cladding with panel grid joints
    ctx.fillStyle = '#3b3633';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 3;
    for (let x = 0; x <= w; x += w / 4) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let x = 0; x < w; x += w / 4) ctx.fillRect(x + 3, 3, 4, h - 6);
  });

  const boothWhiteBandTile = signAtlas.addTile(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#f4f5f6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c9cdd1';
    ctx.lineWidth = 2;
    for (let x = w / 4; x < w; x += w / 4) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  });
  const pillarGraffitiTile = signAtlas.addTile(160, 220, (ctx, w, h) => {
    ctx.fillStyle = '#9aa0a6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.font = 'italic 900 32px Arial, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('DU', 34, 80);
    ctx.strokeText('BDG', 28, 130);
    ctx.font = '800 22px Arial, sans-serif';
    ctx.fillText('X.87', 52, 175);
  });

  // =========================================================================
  // 1. CLASSIC WHITE VILLA (+4.5 .. -7.5) & RED CAR DRIVEWAY (-7.5 .. -11.3, Photo 4)
  // =========================================================================
  const whiteVilla = new THREE.Group();
  whiteVilla.name = 'YamahaSouthDrivewayAndWhiteVilla';

  // Ornamental White Pillared Fence (+4.5 .. -7.5) seamlessly joining East corridor North
  for (const pz of [4.2, 1.3, -1.6, -4.5, -7.35]) {
    addBox(whiteVilla, 0.46, 2.45, 0.46, 0.28, 1.225, pz, whiteWallMat, true);
    addBox(whiteVilla, 0.54, 0.14, 0.54, 0.28, 2.5, pz, whiteWallMat);
  }
  addBox(whiteVilla, 0.18, 0.65, 11.7, 0.28, 0.34, -1.55, whiteWallMat);
  addBox(whiteVilla, 0.08, 0.08, 11.7, 0.28, 2.15, -1.55, whiteWallMat);
  for (let pz = 3.9; pz >= -7.0; pz -= 0.32) {
    addBox(whiteVilla, 0.04, 1.6, 0.04, 0.28, 1.35, pz, whiteWallMat);
  }
  addCyl(whiteVilla, 0.075, 0.095, 7.0, 7, -0.08, 3.5, -7.45, cableBlackMat);

  // Small covered vintage outbuilding beside driveway
  addBox(whiteVilla, 4.4, 2.45, 3.2, 5.2, 1.225, -5.6, creamWallMat, true);
  addBox(whiteVilla, 4.8, 0.82, 3.6, 5.2, 2.8, -5.6, villaRoofMat, true);

  // Grand 2-Story Classic White Bandung Residence (x = 7.0 .. 17.6, z = +4.2 .. -7.4)
  addBox(whiteVilla, 10.6, 6.85, 11.6, 12.3, 3.425, -1.6, whiteWallMat, true);
  addBox(whiteVilla, 2.1, 0.28, 11.2, 6.15, 3.42, -1.6, whiteWallMat, true);
  addBox(whiteVilla, 0.1, 0.9, 11.0, 5.15, 4.02, -1.6, whiteWallMat);
  for (const colZ of [3.7, 0.2, -3.4, -6.9]) {
    addBox(whiteVilla, 0.4, 6.75, 0.4, 5.3, 3.38, colZ, whiteWallMat, true);
  }
  for (const wz of [2.0, -1.6, -5.2]) {
    addBox(whiteVilla, 0.16, 1.62, 2.2, 6.95, 5.1, wz, woodBrownMat);
    addBox(whiteVilla, 0.2, 1.32, 1.9, 6.91, 5.1, wz, glassShopMat);
  }
  const hipRoofGeo = trackGeo(new THREE.ConeGeometry(8.6, 2.7, 4));
  const hipRoof = new THREE.Mesh(hipRoofGeo, villaRoofMat);
  hipRoof.rotation.y = Math.PI / 4;
  hipRoof.scale.set(1.0, 1.0, 0.96);
  hipRoof.position.set(12.0, 8.15, -1.6);
  hipRoof.castShadow = true;
  whiteVilla.add(hipRoof);
  addShadeTree(whiteVilla, 3.2, 1.4, 1.12);

  // Red Car Driveway (localZ = -7.5 .. -11.3, Photo 4!)
  addBox(whiteVilla, 12.2, 0.08, 3.8, 6.0, 0.02, -9.4, drivewayConcreteMat);
  // Right boundary grey plastered wall (z = -7.55) + corner graffiti pillar
  addBox(whiteVilla, 11.6, 2.38, 0.24, 5.9, 1.19, -7.55, greyWallMat, true);
  addBox(whiteVilla, 0.48, 2.45, 0.36, 0.2, 1.225, -7.55, greyWallMat, true);
  addSignPlane(whiteVilla, 0.36, 1.5, -0.05, 1.05, -7.55, pillarGraffitiTile);
  // Left boundary dividing Red Car Driveway from Black Gable / Yamaha (z = -11.25):
  // Smooth grey plastered wall in back (x = 3.6 .. 11.8) + black vertical iron fence on front corner (x = 0.2 .. 3.6)
  addBox(whiteVilla, 8.2, 2.25, 0.24, 7.7, 1.125, -11.25, greyWallMat, true);
  addBox(whiteVilla, 3.4, 0.34, 0.22, 1.9, 0.17, -11.25, greyWallMat);
  addBox(whiteVilla, 3.4, 0.06, 0.08, 1.9, 2.22, -11.25, darkSteelMat);
  addBox(whiteVilla, 3.4, 0.06, 0.08, 1.9, 0.38, -11.25, darkSteelMat);
  for (let fx = 0.32; fx <= 3.45; fx += 0.22) {
    addBox(whiteVilla, 0.035, 1.84, 0.035, fx, 1.3, -11.25, darkSteelMat);
  }
  // Small galvanized mini gate on the front corner (Photo 2 & 4 right edge of Yamaha)
  addBox(whiteVilla, 0.08, 1.18, 0.95, 0.18, 0.62, -11.75, galvSteelMat);
  for (let gz = -12.15; gz <= -11.35; gz += 0.2) {
    addBox(whiteVilla, 0.04, 1.14, 0.035, 0.18, 0.62, gz, galvSteelMat);
  }
  // Painted white parking bay line on driveway concrete (Photo 4!)
  addBox(whiteVilla, 7.4, 0.015, 0.09, 4.2, 0.068, -9.62, paintLineWhiteMat);
  addBox(whiteVilla, 0.09, 0.015, 1.95, 0.55, 0.068, -8.68, paintLineWhiteMat);
  addBox(whiteVilla, 7.4, 0.015, 0.09, 4.2, 0.068, -7.75, paintLineWhiteMat);
  // Black sidewalk chain posts + sagging metal chain across bay entrance (Photo 4!)
  addCyl(whiteVilla, 0.038, 0.042, 0.88, 8, -0.08, 0.44, -9.62, darkSteelMat);
  addCyl(whiteVilla, 0.038, 0.042, 0.88, 8, -0.08, 0.44, -7.75, darkSteelMat);
  const chainLinks = 9;
  for (let i = 0; i < chainLinks; i++) {
    const t0 = i / chainLinks;
    const t1 = (i + 1) / chainLinks;
    const tm = (t0 + t1) * 0.5;
    const cz = -9.62 + tm * 1.87;
    const sag = 4 * tm * (1 - tm) * 0.34;
    const cy = 0.78 - sag;
    const slope = ((t1 - t0) > 0 ? ((4 * t0 * (1 - t0) - 4 * t1 * (1 - t1)) * 0.34) / (1.87 / chainLinks) : 0);
    const link = addBox(whiteVilla, 0.03, 0.03, 0.22, -0.08, cy, cz, galvSteelMat);
    link.rotation.x = Math.atan(slope);
  }
  // Rear frosted-glass sliding gate & carport canopy at x = 8.8 (Photo 4!)
  addBox(whiteVilla, 0.16, 2.05, 3.55, 8.85, 1.04, -9.4, frostedGateMat);
  addBox(whiteVilla, 4.2, 0.24, 3.8, 9.6, 3.05, -9.4, soffitDarkMat);
  addBox(whiteVilla, 0.25, 3.0, 3.6, 12.1, 1.5, -9.4, whiteWallMat);
  // Drivable Red Mazda2 Hatchback parked inside the white bay (nose pointing +X into carport)
  addCarSlot(4.65, -8.7, Math.PI / 2, 'HATCHBACK', 0xdc2626, 3.9);

  zone.add(whiteVilla);

  // =========================================================================
  // 2. PEAKED BLACK GABLE (-11.3 .. -15.5) & MAIN YAMAHA SENTRA ANUGRAH MOTOR (-15.5 .. -32.0)
  // =========================================================================
  const yamaha = new THREE.Group();
  yamaha.name = 'YamahaSentraAnugrahMotor';

  // --- Peaked Black Corrugated Gable Overhang (localZ = -11.3 .. -15.5, Photo 4!) ---
  const gableCenterZ = -13.4;
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2.1, 0);
  gableShape.lineTo(2.1, 0);
  gableShape.lineTo(2.1, 2.95);
  gableShape.lineTo(0, 5.7);
  gableShape.lineTo(-2.1, 2.95);
  gableShape.closePath();
  const gableGeo = trackGeo(
    new THREE.ExtrudeGeometry(gableShape, {
      depth: 7.6,
      bevelEnabled: false,
      steps: 1,
    })
  );
  const gableMesh = new THREE.Mesh(gableGeo, blackSpandekMat);
  gableMesh.rotation.y = Math.PI / 2;
  gableMesh.position.set(4.55, 3.05, gableCenterZ);
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  yamaha.add(gableMesh);

  // Recessed square dark-framed 2-pane window on upper-right (+Z) face of the black gable (Photo 4!)
  addBox(yamaha, 0.16, 0.96, 0.96, 4.5, 4.45, -12.22, darkSteelMat);
  addBox(yamaha, 0.12, 0.82, 0.82, 4.46, 4.45, -12.22, glassShopMat);
  addBox(yamaha, 0.15, 0.86, 0.05, 4.45, 4.45, -12.22, darkSteelMat);

  // Shadowed open carport tunnel beneath the black gable (x = 4.55 .. 12.15, z = -11.3 .. -15.5)
  addBox(yamaha, 7.6, 0.08, 4.2, 8.35, 0.02, gableCenterZ, drivewayConcreteMat);
  addBox(yamaha, 7.6, 0.14, 4.18, 8.35, 3.02, gableCenterZ, soffitDarkMat);
  addBox(yamaha, 0.24, 3.05, 0.24, 4.65, 1.525, -15.42, greyWallMat);
  addBox(yamaha, 0.24, 3.05, 0.24, 4.65, 1.525, -11.38, greyWallMat);
  // Subtle carport soffit ceiling lamp
  addCyl(yamaha, 0.07, 0.07, 0.12, 8, 5.1, 2.9, gableCenterZ, ceilingLightMat);
  // Rear frosted sliding gate + sunlit courtyard wall glimpse behind carport
  addBox(yamaha, 0.14, 2.02, 3.9, 9.4, 1.02, gableCenterZ, frostedGateMat);
  addBox(yamaha, 0.24, 3.1, 4.1, 12.15, 1.55, gableCenterZ, creamWallMat);
  // Smooth grey wall separating carport tunnel from Yamaha bike bay
  addBox(yamaha, 6.2, 2.25, 0.22, 2.5, 1.125, -15.45, greyWallMat, true);

  // --- Main Yamaha Sentra Anugrah Motor (localZ = -15.5 .. -32.0, center = -23.75) ---
  const yamahaCenterZ = -23.75;
  const yamahaSpanZ = 16.5;

  // Interlocking conblock forecourt apron
  addBox(yamaha, 5.95, 0.08, yamahaSpanZ, 2.92, 0.02, yamahaCenterZ, conblockApronMat);
  // Main 2-story building mass & dark ground-floor showroom interior
  addBox(yamaha, 9.2, 7.5, yamahaSpanZ, 12.1, 3.75, yamahaCenterZ, creamWallMat, true);
  addBox(yamaha, 2.2, 3.05, yamahaSpanZ - 0.2, 6.6, 1.525, yamahaCenterZ, darkInteriorMat);
  // Bright interior showroom ceiling fluorescent strips (visible in Photos 2 & 3)
  for (const lz of [-21.5, -24.0, -26.8, -28.6]) {
    addBox(yamaha, 2.6, 0.06, 0.18, 7.3, 2.92, lz, ceilingLightMat);
  }
  // Interior dark-blue Yamaha corporate backdrop wall (left/center showroom, Photos 2 & 3)
  addBox(yamaha, 0.2, 2.65, 5.4, 10.6, 1.38, -27.2, yamahaBlueMat);
  addSignPlane(yamaha, 4.4, 2.35, 10.46, 1.48, -27.2, yamahaBackdropTile);
  // Interior service & parts counter desk inside center bay
  addBox(yamaha, 0.9, 1.05, 2.8, 7.6, 0.54, -22.2, whiteWallMat);
  addBox(yamaha, 0.96, 0.08, 2.9, 7.6, 1.08, -22.2, yamahaRedMat);

  // Silver-Grey Metallic ACP Panel Facade (y = 3.15 .. 7.55) + parapet cap + shadowed soffit
  addBox(yamaha, 2.45, 4.4, yamahaSpanZ, 6.62, 5.35, yamahaCenterZ, acpCladdingMat, true);
  addBox(yamaha, 2.65, 0.18, yamahaSpanZ + 0.14, 6.65, 7.62, yamahaCenterZ, galvSteelMat);
  addBox(yamaha, 0.45, 0.16, yamahaSpanZ, 5.62, 3.08, yamahaCenterZ, soffitDarkMat);

  // Raised Upper-Right 3D ACP Placard + 3D Circular Chrome/Red Yamaha Emblem + Relief Text (Photos 1 & 2)
  // Placard center z = -19.85 (screen right half of Yamaha), width = 6.0m (z = -22.85 .. -16.85)
  const placardCenterZ = -19.85;
  addBox(yamaha, 0.28, 1.5, 6.0, 5.26, 6.02, placardCenterZ, acpCladdingMat, true);
  addSignPlane(yamaha, 5.88, 1.4, 5.1, 6.02, placardCenterZ, yamahaBoardTile);

  // 3D circular Yamaha tuning-fork medallion aligned cleanly over emblem (u = 74/512 -> offset -2.09m from center)
  const emblemZ = placardCenterZ - 2.09;
  const badgeDisc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.47, 0.47, 0.12, 20)), yamahaRedMat);
  badgeDisc.rotation.z = Math.PI / 2;
  badgeDisc.position.set(5.12, 6.02, emblemZ);
  const badgeRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.46, 0.048, 8, 20)), chromeMat);
  badgeRim.rotation.y = Math.PI / 2;
  badgeRim.position.set(5.06, 6.02, emblemZ);
  yamaha.add(badgeDisc, badgeRim);
  // 3 chrome tuning-fork spokes inside the 3D medallion
  for (let s = 0; s < 3; s++) {
    const spoke = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.72, 0.045)), chromeMat);
    spoke.position.set(5.05, 6.02, emblemZ);
    spoke.rotation.x = (s * Math.PI) / 3;
    yamaha.add(spoke);
  }
  // Raised dark "SENTRA ANUGRAH MOTOR" relief bar below placard
  addBox(yamaha, 0.12, 0.56, 5.65, 5.36, 4.9, placardCenterZ, acpCladdingMat);
  addSignPlane(yamaha, 5.58, 0.5, 5.29, 4.9, placardCenterZ, sentraSubTile);

  // Ground-Floor Structural Columns
  for (const cz of [-15.65, -20.55, -24.85, -29.25, -31.85]) {
    addBox(yamaha, 0.36, 3.15, 0.36, 5.65, 1.575, cz, galvSteelMat);
  }

  // Bright Red Fascia Header: "SALES • SERVICE • SPARE PART" wrapping left & center bays (Photos 2 & 3!)
  addBox(yamaha, 0.4, 0.56, 9.25, 5.35, 3.04, -27.25, yamahaRedMat, true);
  addSignPlane(yamaha, 9.1, 0.48, 5.13, 3.04, -27.25, serviceHeaderTile);

  // Center Aluminum-Framed Glass Sliding Doors & Transoms (localZ = -20.55 .. -24.85, Photo 3!)
  addBox(yamaha, 0.08, 2.88, 2.25, 5.75, 1.44, -21.75, glassShopMat);
  for (const mz of [-20.65, -21.75, -22.85]) {
    addBox(yamaha, 0.12, 2.9, 0.06, 5.75, 1.45, mz, galvSteelMat);
  }
  addBox(yamaha, 0.12, 0.07, 2.28, 5.75, 2.15, -21.75, galvSteelMat);
  addBox(yamaha, 0.12, 0.07, 2.28, 5.75, 1.15, -21.75, galvSteelMat);

  // Right Bay Pleated Off-White Accordion Folding Gate ("pintu harmonika", localZ = -15.65 .. -20.55, Photos 1 & 2!)
  addBox(yamaha, 0.18, 2.96, 4.86, 5.68, 1.48, -18.1, foldingGateMat, true);

  // Far-Left 2-Story Dark Black-Slatted Mezzanine Overhang (Photos 2, 3, 6!)
  const mezzZ = -31.05;
  addBox(yamaha, 3.6, 0.2, 2.45, 3.85, 2.52, mezzZ, darkSteelMat, true);
  addBox(yamaha, 3.6, 0.18, 2.45, 3.85, 5.15, mezzZ, darkSteelMat, true);
  addBox(yamaha, 3.4, 2.55, 2.25, 3.9, 3.84, mezzZ, darkInteriorMat);
  // Front & side vertical black slats on mezzanine overhang
  for (let sz = -32.15; sz <= -29.95; sz += 0.24) {
    addBox(yamaha, 0.05, 2.55, 0.07, 2.08, 3.84, sz, darkSteelMat);
  }
  for (let sx = 2.2; sx <= 5.5; sx += 0.28) {
    addBox(yamaha, 0.07, 2.55, 0.05, sx, 3.84, -32.22, darkSteelMat);
  }
  // Yellow Yamaha Fazzio/Filano promo banner hanging underneath the left mezzanine (Photos 2 & 3!)
  addBox(yamaha, 0.04, 0.96, 2.28, 2.08, 1.98, mezzZ, darkSteelMat);
  addSignPlane(yamaha, 2.22, 0.92, 2.04, 1.98, mezzZ, fazzioBannerTile);

  // Left Galvanized Steel Fence + Yellow "DILARANG MEMBUANG SAMPAH DISINI !!" Banner (Photos 1, 2, 5!)
  addBox(yamaha, 0.2, 0.34, 2.75, 0.18, 0.17, -30.65, greyWallMat);
  addBox(yamaha, 0.08, 0.06, 2.75, 0.18, 1.66, -30.65, galvSteelMat);
  addBox(yamaha, 0.08, 0.06, 2.75, 0.18, 0.42, -30.65, galvSteelMat);
  for (let fz = -31.9; fz <= -29.4; fz += 0.22) {
    addBox(yamaha, 0.04, 1.32, 0.035, 0.18, 1.04, fz, galvSteelMat);
  }
  addSignPlane(yamaha, 1.56, 0.72, 0.12, 1.05, -30.65, dilarangTile);

  // Massive Roadside Tree in Raised Square Stone Pit + Detailed Tanduk Rusa (Staghorn Fern) Cluster! (Photos 1, 2, 5)
  const treeX = -0.66;
  const treeZ = -29.65;
  addBox(yamaha, 1.68, 0.22, 1.68, treeX, 0.11, treeZ, darkStoneMat);
  addCyl(yamaha, 0.32, 0.48, 6.5, 10, treeX, 3.25, treeZ, trunkMat, true);
  // Flared root buttresses at base of trunk
  for (let r = 0; r < 4; r++) {
    const ang = (r * Math.PI) / 2 + 0.4;
    const buttress = addBox(
      yamaha,
      0.24,
      0.85,
      0.42,
      treeX + Math.cos(ang) * 0.32,
      0.42,
      treeZ + Math.sin(ang) * 0.32,
      trunkMat
    );
    buttress.rotation.y = -ang;
    buttress.rotation.z = 0.25;
  }
  const bigCanopy = new THREE.Mesh(trackGeo(createBranchSpray(5.5)), treeFoliage(leafDarkMat));
  bigCanopy.position.set(treeX, 6.85, treeZ);
  bigCanopy.scale.set(1.25, 0.86, 1.38);
  bigCanopy.castShadow = true;
  const sideCanopy = new THREE.Mesh(trackGeo(createBranchSpray(4.2)), treeFoliage(leafMidMat));
  sideCanopy.position.set(treeX - 0.85, 6.2, treeZ - 0.95);
  const topCanopy = new THREE.Mesh(trackGeo(createBranchSpray(3.7)), treeFoliage(leafMidMat));
  topCanopy.position.set(treeX + 0.55, 7.25, treeZ + 0.65);
  yamaha.add(bigCanopy, sideCanopy, topCanopy);

  // Detailed Tanduk Rusa (Platycerium staghorn fern) wrapping the trunk at y ~ 1.95
  for (const offset of [
    [-0.28, 2.08, 0.0],
    [-0.18, 2.12, 0.28],
    [-0.18, 2.12, -0.28],
  ]) {
    const shield = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.36, 0)), mossBrownMat);
    shield.position.set(treeX + offset[0], offset[1], treeZ + offset[2]);
    shield.scale.set(0.75, 1.05, 0.92);
    yamaha.add(shield);
  }
  for (let f = 0; f < 10; f += 1) {
    const angle = (f / 9 - 0.5) * Math.PI * 1.15;
    const mat = f % 2 === 0 ? fernGreenMat : fernLightMat;
    const frond = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 1.05, 0.24)), mat);
    frond.position.set(
      treeX - 0.36 - Math.cos(angle) * 0.18,
      1.66 - Math.abs(f - 4.5) * 0.04,
      treeZ + Math.sin(angle) * 0.56
    );
    frond.rotation.set(angle * 0.48, 0, -0.34 - Math.cos(angle) * 0.14);
    yamaha.add(frond);
  }

  // 2 Detailed Black Mini Pickup Trucks (Suzuki Carry / GranMax bak terbuka) Backed into Center Forecourt (Photos 1, 2, 3!)
  const buildMiniPickup = (tx: number, tz: number, yaw: number) => {
    const truck = new THREE.Group();
    truck.position.set(tx, 0, tz);
    truck.rotation.y = yaw;
    // Flatbed deck & ribbed side panels
    addBox(truck, 2.05, 0.16, 1.5, -0.48, 0.62, 0, pickupBedFloorMat, true);
    addBox(truck, 2.05, 0.38, 0.08, -0.48, 0.88, 0.72, pickupBlackMat, true);
    addBox(truck, 2.05, 0.38, 0.08, -0.48, 0.88, -0.72, pickupBlackMat, true);
    addBox(truck, 0.08, 0.38, 1.5, -1.48, 0.88, 0, pickupBlackMat, true);
    // Flatbed vertical side ribs
    for (let rx = -1.3; rx <= 0.35; rx += 0.42) {
      addBox(truck, 0.04, 0.36, 0.03, rx, 0.88, 0.77, darkSteelMat);
      addBox(truck, 0.04, 0.36, 0.03, rx, 0.88, -0.77, darkSteelMat);
    }
    // Rear steel bumper, red/amber taillights & white license plate
    addBox(truck, 0.1, 0.12, 1.46, -1.52, 0.46, 0, darkSteelMat);
    addBox(truck, 0.05, 0.09, 0.24, -1.52, 0.58, 0.52, yamahaRedMat);
    addBox(truck, 0.05, 0.09, 0.24, -1.52, 0.58, -0.52, yamahaRedMat);
    addBox(truck, 0.05, 0.09, 0.1, -1.52, 0.58, 0.66, amberLightMat);
    addBox(truck, 0.05, 0.09, 0.1, -1.52, 0.58, -0.66, amberLightMat);
    addBox(truck, 0.03, 0.11, 0.34, -1.54, 0.46, 0, whiteWallMat);
    // Steel cab-guard rollbar/rack behind cab (Photo 3!)
    addBox(truck, 0.05, 0.72, 0.05, 0.5, 1.42, 0.68, darkSteelMat);
    addBox(truck, 0.05, 0.72, 0.05, 0.5, 1.42, -0.68, darkSteelMat);
    addBox(truck, 0.05, 0.05, 1.4, 0.5, 1.76, 0, darkSteelMat);
    addBox(truck, 0.04, 0.04, 1.34, 0.5, 1.48, 0, darkSteelMat);
    // Boxy pickup cab + windows + side mirrors
    addBox(truck, 1.24, 1.26, 1.46, 1.14, 1.12, 0, pickupBlackMat, true);
    addBox(truck, 0.08, 0.52, 1.26, 1.75, 1.38, 0, glassShopMat);
    addBox(truck, 0.06, 0.42, 0.96, 0.51, 1.42, 0, glassShopMat);
    addBox(truck, 0.68, 0.46, 0.04, 1.26, 1.4, 0.74, glassShopMat);
    addBox(truck, 0.68, 0.46, 0.04, 1.26, 1.4, -0.74, glassShopMat);
    // Side door white "Sentra" script + red stripe decals (Photo 3!)
    addSignPlane(truck, 0.88, 0.44, 1.14, 0.88, 0.745, pickupDecalTile, 0);
    addSignPlane(truck, 0.88, 0.44, 1.14, 0.88, -0.745, pickupDecalTile, Math.PI);
    // 4 tires with silver hubs
    for (const wx of [-0.76, 1.18]) {
      for (const wz of [-0.68, 0.68]) {
        const wheel = addCyl(truck, 0.28, 0.28, 0.18, 12, wx, 0.28, wz, pickupTireMat);
        wheel.rotation.x = Math.PI / 2;
        const hub = addCyl(truck, 0.14, 0.14, 0.19, 10, wx, 0.28, wz, galvSteelMat);
        hub.rotation.x = Math.PI / 2;
      }
    }
    yamaha.add(truck);
  };
  buildMiniPickup(2.8, -26.7, 0.02);
  buildMiniPickup(2.65, -24.2, -0.04);

  // 6 Angled Parked Motorcycles in front of White Folding Gate (Photos 1 & 2, directly parented to zone!)
  addBikeSlot(2.15, -20.1, -Math.PI / 2 - 0.34, 'SPORT', 0x1e293b, 0.09);
  addBikeSlot(2.9, -19.45, -Math.PI / 2 - 0.38, 'MATIC', 0x0f172a, 0.09);
  addBikeSlot(2.35, -18.55, -Math.PI / 2 - 0.32, 'MAXI', 0x1f2937, 0.09);
  addBikeSlot(3.35, -17.9, -Math.PI / 2 - 0.4, 'STREET', 0xdc2626, 0.09);
  addBikeSlot(2.1, -17.15, -Math.PI / 2 - 0.36, 'MAXI', 0x111827, 0.09);
  addBikeSlot(3.05, -16.45, -Math.PI / 2 - 0.35, 'MATIC', 0xe2e8f0, 0.09);

  // Row of 3 Parked Scooters behind Left Galvanized Fence (Photos 2 & 3)
  addBikeSlot(2.4, -29.85, -Math.PI / 2 + 0.28, 'MATIC', 0xb91c1c, 0.08);
  addBikeSlot(2.55, -29.05, -Math.PI / 2 + 0.26, 'MATIC', 0x1e293b, 0.08);
  addBikeSlot(2.75, -28.25, -Math.PI / 2 + 0.24, 'MATIC', 0x334155, 0.08);

  // Twin Yellow Retro Scooters (Fazzio/Filano) visible inside Left Showroom Bay (Photos 1 & 2)
  addBikeSlot(6.1, -27.55, -Math.PI / 2 + 0.12, 'SCOOPY_RETRO', 0xfacc15, 0.04);
  addBikeSlot(6.1, -26.75, -Math.PI / 2 + 0.12, 'SCOOPY_RETRO', 0xfacc15, 0.04);

  zone.add(yamaha);

  // =========================================================================
  // 3. LEFT/SOUTH TRANSITION: POLES, POS SATPAM, 73A GATE & NO PORK LARD BOOTH
  //    (localZ = -32.0 .. -39.8, Photo 6!)
  // =========================================================================
  const southSecurity = new THREE.Group();
  southSecurity.name = 'YamahaLeftPosSatpamAndPoles';

  // 2 Grey Stone Sphere Bollards ("bola beton", Photos 1 & 5)
  for (const bz of [-32.05, -32.72]) {
    const bola = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 12, 10)), bollardStoneMat);
    bola.position.set(-0.44, 0.28, bz);
    bola.castShadow = true;
    southSecurity.add(bola);
  }

  // 3 Clustered Dark Utility Poles + Streetlight Pole + Junction Boxes + Coiled Fiber Cables (Photos 1, 5, 6!)
  for (const pz of [-31.95, -32.42, -32.88]) {
    addCyl(southSecurity, 0.082, 0.11, 7.4, 8, -0.15, 3.7, pz, cableBlackMat, true);
  }
  addCyl(southSecurity, 0.065, 0.085, 8.2, 8, -0.26, 4.1, -33.25, galvSteelMat, true);
  // Electrical junction boxes strapped to poles
  addBox(southSecurity, 0.28, 0.44, 0.28, -0.18, 4.55, -32.42, creamWallMat);
  addBox(southSecurity, 0.24, 0.36, 0.24, -0.14, 3.85, -31.95, darkSteelMat);
  addBox(southSecurity, 0.22, 0.3, 0.22, -0.2, 4.95, -32.88, galvSteelMat);
  // Coiled black cable loops hanging on the utility poles (distinctive in Photos 1, 5, 6!)
  for (const coilZ of [-32.15, -32.75]) {
    const coil = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.32, 0.045, 7, 16)), cableBlackMat);
    coil.rotation.y = Math.PI / 2;
    coil.position.set(-0.18, 5.25, coilZ);
    southSecurity.add(coil);
  }

  // Multi-strand black overhead utility cables spanning across Yamaha, Black Gable & White Villa (-39.8 .. +4.5)
  const cableSpanZ = 44.3;
  const cableCenterZ = -17.65;
  for (const [cy, cx, thick] of [
    [4.65, -0.14, 0.05],
    [4.8, -0.16, 0.06],
    [4.95, -0.13, 0.05],
    [5.12, -0.15, 0.07],
    [5.32, -0.17, 0.055],
    [5.52, -0.14, 0.045],
    [5.95, -0.16, 0.04],
  ]) {
    addBox(southSecurity, thick, thick, cableSpanZ, cx, cy, cableCenterZ, cableBlackMat);
  }

  // Dark Grey Concrete Wall w/ Textured Stone Plinth Base + Recessed White Guard Room (localZ = -32.2 .. -35.3, Photo 6!)
  addBox(southSecurity, 0.26, 2.38, 3.1, 0.72, 1.19, -33.75, darkConcreteWallMat, true);
  // Textured dark stone plinth along lower left section of wall
  addBox(southSecurity, 0.3, 0.62, 1.42, 0.68, 0.31, -34.55, darkStoneMat);
  addSignPlane(southSecurity, 1.38, 0.56, 0.52, 0.31, -34.55, stonePlinthTile);
  // Recessed White Concrete Guard Room (Pos Satpam) rising behind the dark grey wall (Photo 6!)
  addBox(southSecurity, 2.4, 3.25, 2.1, 2.05, 1.625, -34.55, whiteWallMat, true);
  addBox(southSecurity, 2.7, 0.2, 2.35, 1.9, 3.3, -34.55, whiteWallMat);
  addBox(southSecurity, 0.14, 1.25, 0.92, 0.84, 2.15, -34.75, darkInteriorMat);
  addBox(southSecurity, 0.12, 1.15, 0.82, 0.82, 2.15, -34.75, glassShopMat);

  // Shade Tree in Brick/Stone Planter Pit + Yellow "DILARANG BUANG SAMPAH DISINI" Trunk Wrap (Photo 6!)
  const sTreeX = -0.45;
  const sTreeZ = -33.75;
  addBox(southSecurity, 1.48, 0.22, 1.72, sTreeX, 0.11, sTreeZ, darkStoneMat);
  addShadeTree(southSecurity, sTreeX, sTreeZ, 1.22);
  // Yellow trunk wrap sign facing street & angled flanks
  addSignPlane(southSecurity, 0.52, 0.42, sTreeX - 0.39, 1.18, sTreeZ, trunkDilarangTile, -Math.PI / 2);
  addSignPlane(southSecurity, 0.36, 0.42, sTreeX - 0.25, 1.18, sTreeZ + 0.32, trunkDilarangTile, -Math.PI / 4);
  addSignPlane(southSecurity, 0.36, 0.42, sTreeX - 0.25, 1.18, sTreeZ - 0.32, trunkDilarangTile, (-3 * Math.PI) / 4);

  // White "73A" Address Pillar + Black Wrought-Iron Gate w/ 3 Gold Circular Medallions (localZ = -35.3 .. -37.2, Photo 6!)
  addBox(southSecurity, 0.42, 2.55, 0.42, 0.72, 1.275, -35.42, whiteWallMat, true);
  addSignPlane(southSecurity, 0.38, 1.55, 0.5, 1.15, -35.42, pillar73ATile);

  const gateCenterZ = -36.38;
  const gateW = 1.56;
  // Lower black solid metal panel with 3 ornate gold/yellow circular medallions
  addBox(southSecurity, 0.08, 0.78, gateW, 0.72, 0.44, gateCenterZ, darkSteelMat, true);
  addSignPlane(southSecurity, gateW - 0.04, 0.74, 0.67, 0.44, gateCenterZ, goldGatePanelTile);
  // Upper wrought-iron vertical bars + top/mid rails
  addBox(southSecurity, 0.07, 0.06, gateW, 0.72, 1.92, gateCenterZ, darkSteelMat);
  addBox(southSecurity, 0.07, 0.06, gateW, 0.72, 0.85, gateCenterZ, darkSteelMat);
  for (let gz = -37.1; gz <= -35.65; gz += 0.14) {
    addBox(southSecurity, 0.035, 1.16, 0.035, 0.72, 1.44, gz, darkSteelMat);
  }
  // Recessed alley behind 73A gate with deep blue metal folding door & awning (Photo 6!)
  addBox(southSecurity, 3.2, 0.14, 1.75, 2.4, 2.58, gateCenterZ, creamWallMat);
  addBox(southSecurity, 0.14, 2.45, 1.65, 3.85, 1.225, gateCenterZ, yamahaBlueMat);

  // Dark-Grey & White "NO PORK NO LARD" Booth (localZ = -37.2 .. -39.8, ends cleanly at -39.8!)
  const boothCenterZ = -38.5;
  const boothW = 2.6;
  addBox(southSecurity, 2.7, 1.72, boothW, 1.55, 0.86, boothCenterZ, darkStoneMat, true);
  addBox(southSecurity, 2.7, 0.72, boothW, 1.55, 2.08, boothCenterZ, whiteWallMat, true);
  addBox(southSecurity, 3.05, 0.46, boothW + 0.18, 1.38, 2.66, boothCenterZ, whiteWallMat, true);
  addSignPlane(southSecurity, boothW + 0.08, 0.4, -0.16, 2.66, boothCenterZ, posKeamananTile);
  addSignPlane(southSecurity, 2.85, 0.4, 1.38, 2.66, boothCenterZ + boothW / 2 + 0.1, posKeamananTile, 0);
  addSignPlane(southSecurity, 2.85, 0.4, 1.38, 2.66, boothCenterZ - boothW / 2 - 0.1, posKeamananTile, Math.PI);
  // Photo-matched ACP cladding faces on the street (-X) side: charcoal lower, white band, corner security windows w/ depth
  addSignPlane(southSecurity, boothW, 0.86, 0.19, 0.43, boothCenterZ, boothCharcoalTile);
  addSignPlane(southSecurity, boothW, 0.72, 0.19, 2.08, boothCenterZ, boothWhiteBandTile);
  addBox(southSecurity, 0.12, 0.98, 1.9, 0.14, 1.48, boothCenterZ, darkInteriorMat);
  addBox(southSecurity, 0.05, 0.12, 1.9, 0.1, 0.96, boothCenterZ, whiteWallMat);
  addBox(southSecurity, 0.04, 0.82, 1.7, 0.08, 1.48, boothCenterZ, glassShopMat);

  addBox(southSecurity, 0.14, 0.92, 1.8, 1.55, 1.48, -39.78, glassShopMat);

  zone.add(southSecurity);

  signAtlas.finalize();

  // World Z span of White Villa + Red Car Driveway + Black Gable + Yamaha + Left Transition (-39.8 .. +4.5)
  const cullZones: NorthToBetuahCullZone[] = [
    { group: zone, minZ: -322.5, maxZ: -275.0, name: 'YamahaSentraAnugrahRow' },
  ];

  const dispose = () => {
    signAtlas.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, carSlots, bikeSlots, cullZones, dispose };
}

