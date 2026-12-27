import * as THREE from 'three';
import type {
  NorthToBetuahBikeSlot,
  NorthToBetuahCarSlot,
  NorthToBetuahCullZone,
} from './DipatiUkurNorthToBetuahBuilder';
import { sekeloaPoint } from './sekeloaJunctionLayout';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';

export interface SekeloaToRizkiEyeHandle {
  group: THREE.Group;
  carSlots: NorthToBetuahCarSlot[];
  bikeSlots: NorthToBetuahBikeSlot[];
  cullZones: NorthToBetuahCullZone[];
  dispose: () => void;
}

// Exact alignment along DU_SEKELOA (-71.74, -524.74) -> DU_MID_CURVE (-97.36, -607.76)
const DU_SEK_MID_ROT_Y = 0.29933;
const ROW_ORIGIN_X = -79.96;
const ROW_ORIGIN_Z = -522.2;

function makeCanvas(
  w: number,
  h: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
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
  repeat = false
): THREE.CanvasTexture {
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
 * 1:1 Photo-faithful Jl. Dipati Ukur continuation south of Jl. Sekeloa through Graha 68 & Optik Rizki Eye+:
 *  1. ServiceHpDokterGadgetRow (-14.2 .. -27.5): Sekeloa slip-lane no-entry disc, oil banner kiosk,
 *     graffiti rolling shutter, 1-story weathered asbestos-roof SERVICE HP DISINI / Dokter Gadget shopfront
 *  2. DBestoAndJawaraRow (-27.5 .. -38.5): d'BestO Chicken & Burger Dipatiukur (double scalloped awning,
 *     warm fried-chicken showcase, tall oval pole sign, vertical menu lightbox, red BAKSO gerobak + 3kg LPG)
 *     and JAWARA GROUP Ayam & Bebek Asap (red/yellow/green banner, white SPESIAL gerobak, 3 stacked round signs)
 *  3. PrintCopyAndYakinikuNokiRow (-38.5 .. -49.5): 2-story teal EPSON / Canon NP PHOTO COPY shophouse,
 *     cobalt-blue rolling shutter + 70% promo banner, Yakiniku Noki sakura fascia & red/white BIKIN KUNCI booth
 *  4. Graha68OrinsComplex (-49.5 .. -62.5): 2-story royal-blue & white GRAHA 68 building with triangular gable,
 *     Orins mascot blade sign, Warmindo Anak Medan, magenta Martabak Pizza Orins Outlet #115, Warunx KD,
 *     Cloud Laundry Express Lantai 2 + silver MPV parked out front
 *  5. VapebossOptikRizkiEyeBlock (-62.5 .. -75.5): Twin blue/red & iron exterior stairs, 3-tier stacked
 *     Gadai / JNE Express / Cloud Laundry lightboxes, matte-black VAPEBOSS 24 Jam gable storefront,
 *     Optik Rizki Eye+ with pink/white graffiti folding doors, RGB Rumah Gadai Bandung Lantai 2,
 *     and tall dark-steel billboard truss tower + curb gerobak cart.
 */
export function buildSekeloaToRizkiEyeRow(options: { groundY: number }): SekeloaToRizkiEyeHandle {
  const SW_Y = options.groundY;
  const group = new THREE.Group();
  group.name = 'DipatiUkurSekeloaToRizkiEyeRow';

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
    rotY = Math.PI / 2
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

  const makeBannerMat = (
    cw: number,
    ch: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    opts?: { emissive?: number; emissiveIntensity?: number; roughness?: number; doubleSide?: boolean }
  ): THREE.MeshStandardMaterial => {
    const c = makeCanvas(cw, ch);
    let tex: THREE.CanvasTexture | null = null;
    if (c) {
      draw(c.ctx, cw, ch);
      tex = trackTex(makeTex(c.canvas));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...(tex ? { map: tex } : {}),
        roughness: opts?.roughness ?? 0.44,
        metalness: 0.06,
        ...(opts?.emissive !== undefined
          ? { emissive: opts.emissive, emissiveIntensity: opts.emissiveIntensity ?? 0.2 }
          : {}),
        ...(opts?.doubleSide ? { side: THREE.DoubleSide } : {}),
      })
    );
  };

  // --- Shared Procedural Materials ---
  const asbestosTex = (() => {
    const c = makeCanvas(256, 256);
    if (!c) return null;
    const { ctx } = c;
    ctx.fillStyle = '#8b8378';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 12) {
      ctx.fillStyle = '#a39b8f';
      ctx.fillRect(x, 0, 5, 256);
      ctx.fillStyle = '#5c544b';
      ctx.fillRect(x + 7, 0, 4, 256);
    }
    // Weathered dry Bandung leaves & grime patches on roof (Photo 1)
    for (let i = 0; i < 420; i += 1) {
      const lx = (i * 53) % 256;
      const ly = (i * 97) % 256;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(92,64,38,0.52)' : 'rgba(138,108,68,0.44)';
      ctx.fillRect(lx, ly, 6 + (i % 5), 3 + (i % 4));
    }
    return trackTex(makeTex(c.canvas, 4, 2, true));
  })();
  const asbestosRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdfd8cf,
      ...(asbestosTex ? { map: asbestosTex } : {}),
      roughness: 0.88,
      metalness: 0.08,
    })
  );

  const graffitiShutterTex = (() => {
    const c = makeCanvas(256, 256);
    if (!c) return null;
    const { ctx } = c;
    ctx.fillStyle = '#888b90';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 8) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, y, 256, 2);
    }
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 6;
    ctx.strokeRect(26, 72, 200, 118);
    ctx.fillStyle = '#d4d4d8';
    ctx.font = '900 52px Impact, Arial, sans-serif';
    ctx.fillText('DU68', 46, 152);
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(30, 195);
    ctx.bezierCurveTo(90, 90, 165, 220, 232, 110);
    ctx.stroke();
    return trackTex(makeTex(c.canvas));
  })();
  const graffitiShutterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(graffitiShutterTex ? { map: graffitiShutterTex } : {}),
      roughness: 0.65,
      metalness: 0.25,
    })
  );

  const rizkiGraffitiDoorTex = (() => {
    const c = makeCanvas(384, 256);
    if (!c) return null;
    const { ctx } = c;
    ctx.fillStyle = '#8f969e';
    ctx.fillRect(0, 0, 384, 256);
    // Vertical folding metal gate panels
    for (let x = 0; x < 384; x += 48) {
      ctx.fillStyle = 'rgba(15,23,42,0.28)';
      ctx.fillRect(x, 0, 4, 256);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + 4, 0, 2, 256);
    }
    // Signature pale-pink/white Bandung street tags across Rizki Eye folding doors (Photos 8-9)
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#f9a8d4';
    ctx.fillStyle = 'rgba(251, 207, 232, 0.34)';
    ctx.beginPath();
    ctx.moveTo(28, 175);
    ctx.lineTo(68, 76);
    ctx.lineTo(118, 145);
    ctx.lineTo(164, 68);
    ctx.lineTo(222, 152);
    ctx.lineTo(278, 86);
    ctx.lineTo(315, 176);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(42, 130);
    ctx.quadraticCurveTo(148, 92, 260, 158);
    ctx.stroke();
    return trackTex(makeTex(c.canvas));
  })();
  const rizkiDoorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(rizkiGraffitiDoorTex ? { map: rizkiGraffitiDoorTex } : {}),
      roughness: 0.56,
      metalness: 0.32,
    })
  );

  const pavementMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6f7378, roughness: 0.9, metalness: 0.04 })
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85, metalness: 0.04 })
  );
  const whiteStuccoMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.72, metalness: 0.04 })
  );
  const creamWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2d7be, roughness: 0.78, metalness: 0.04 })
  );
  const tealWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e6b63, roughness: 0.76, metalness: 0.05 })
  );
  const royalBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55, metalness: 0.08 })
  );
  const cobaltShutterMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.52, metalness: 0.34 })
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.44, metalness: 0.62 })
  );
  const matteBlackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.48, metalness: 0.3 })
  );
  const redPaintMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.48, metalness: 0.14 })
  );
  const maroonShutterMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.56, metalness: 0.28 })
  );
  const orangeConeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.08 })
  );
  const greenLpgMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.42, metalness: 0.22 })
  );
  const silverSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.36, metalness: 0.68 })
  );
  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b3324, roughness: 0.82, metalness: 0.04 })
  );
  const darkInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.92 })
  );
  const warmInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2e2620,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.22,
      roughness: 0.72,
    })
  );
  const shopGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.12,
      metalness: 0.55,
      transparent: true,
      opacity: 0.42,
    })
  );
  const warmDisplayGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.15,
      transparent: true,
      opacity: 0.78,
    })
  );
  const redPlasticMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 })
  );
  const blueDrumMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.48 })
  );
  const whiteTileMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.06 })
  );
  const darkGreyWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.75, metalness: 0.08 })
  );

  // Aligned street zone along DU_SEKELOA -> DU_MID_CURVE
  const zone = new THREE.Group();
  zone.name = 'SekeloaToRizkiEyeZone';
  zone.position.set(ROW_ORIGIN_X, SW_Y, ROW_ORIGIN_Z);
  zone.rotation.y = DU_SEK_MID_ROT_Y;
  group.add(zone);

  const carSlots: NorthToBetuahCarSlot[] = [];
  const bikeSlots: NorthToBetuahBikeSlot[] = [];

  const addCarSlot = (
    lx: number,
    lz: number,
    rotY: number,
    variant: OpenSourceCarVariant,
    bodyHex: number,
    targetLength: number
  ) => {
    const carRoot = new THREE.Group();
    carRoot.position.set(lx, 0.04, lz);
    carRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    const paint = trackMat(
      new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.34, metalness: 0.32 })
    );
    addBox(fallbackGroup, 1.78, 0.7, targetLength * 0.9, 0, 0.56, 0, paint);
    addBox(fallbackGroup, 1.54, 0.56, targetLength * 0.54, 0, 1.16, -0.1, paint);
    carRoot.add(fallbackGroup);
    zone.add(carRoot);
    carSlots.push({ carRoot, fallbackGroup, variant, bodyHex, targetLength });
  };

  const addBikeSlot = (
    lx: number,
    lz: number,
    rotY: number,
    variant: OpenSourceBikeVariant,
    bodyHex: number,
    leanZ: number
  ) => {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(lx, 0.04, lz);
    bikeRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    const paint = trackMat(
      new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.4, metalness: 0.24 })
    );
    addBox(fallbackGroup, 0.42, 0.52, 1.55, 0, 0.56, 0, paint);
    addBox(fallbackGroup, 0.54, 0.08, 0.12, 0, 1.02, 0.46, darkSteelMat);
    bikeRoot.add(fallbackGroup);
    zone.add(bikeRoot);
    bikeSlots.push({ bikeRoot, fallbackGroup, variant, bodyHex, leanZ });
  };

  // Continuous concrete front apron/sidewalk shoulder (-14.2 .. -75.5)
  addBox(zone, 6.4, 0.08, 61.3, -3.2, 0.02, -44.85, pavementMat);

  // =========================================================================
  // 1. SEKELOA SLIP-LANE & SERVICE HP DISINI / DOKTER GADGET (-14.2 .. -27.5, Photos 1-2)
  // =========================================================================
  const serviceHp = new THREE.Group();
  serviceHp.name = 'ServiceHpDokterGadgetRow';

  // No-entry sign next to the banyan, facing drivers at the outgoing mouth.
  const exitSign = sekeloaPoint(10.2, 9.3);
  const signLocal = zone.worldToLocal(new THREE.Vector3(exitSign.x, SW_Y, exitSign.z));
  addCyl(serviceHp, 0.04, 0.04, 1.89, 8, signLocal.x, 0.945, signLocal.z, silverSteelMat);
  const noEntryMat = makeBannerMat(
    128,
    128,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(18, h / 2 - 12, w - 36, 24);
    },
    { doubleSide: true }
  );
  const noEntryDisc = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.28, 18)), noEntryMat);
  noEntryDisc.position.set(signLocal.x + 0.046, 1.76, signLocal.z);
  noEntryDisc.rotation.y = Math.PI / 2;
  serviceHp.add(noEntryDisc);

  // 1-story weathered asbestos-roof row (-17.5 .. -27.5)
  addBox(serviceHp, 9.2, 3.25, 10.0, -10.8, 1.625, -22.5, creamWallMat, true);
  // Sloped corrugated leaf-strewn asbestos roof
  const shpRoof = addBox(serviceHp, 10.6, 0.16, 10.3, -10.1, 3.85, -22.5, asbestosRoofMat, true);
  shpRoof.rotation.z = -0.22;
  // Front corrugated awning overhang
  const shpAwning = addBox(serviceHp, 2.6, 0.08, 10.1, -5.0, 2.75, -22.5, asbestosRoofMat, true);
  shpAwning.rotation.z = -0.18;

  // Left bay (-17.5 .. -21.5): small kiosk + oil banner + graffiti rolling shutter
  const oilBannerMat = signAtlas.addTile(384, 144, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, 110, h);
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 28px Arial, sans-serif';
    ctx.fillText('Motor MATICmu', 124, 58);
    ctx.fillStyle = '#111827';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.fillText('Makin NgeGAS!', 124, 104);
  });
  addSignPlane(serviceHp, 2.8, 0.96, -5.45, 2.55, -19.2, oilBannerMat);
  addBox(serviceHp, 0.24, 2.45, 2.4, -6.15, 1.24, -20.2, graffitiShutterMat);

  // Main bay (-21.5 .. -27.5): SERVICE HP DISINI / Dokter Gadget
  addBox(serviceHp, 1.2, 2.55, 5.7, -6.6, 1.28, -24.5, darkInteriorMat);
  // Glass display counter inside + 3 dark chairs
  addBox(serviceHp, 0.72, 1.05, 4.6, -6.35, 0.54, -24.5, whiteTileMat);
  addBox(serviceHp, 0.74, 0.56, 4.5, -6.32, 0.78, -24.5, shopGlassMat);
  for (const cz of [-23.0, -24.5, -26.0]) {
    addBox(serviceHp, 0.42, 0.48, 0.42, -5.4, 0.24, cz, darkSteelMat);
  }
  // Thin weathered front awning support posts
  addCyl(serviceHp, 0.04, 0.04, 2.7, 6, -4.3, 1.35, -21.5, darkSteelMat);
  addCyl(serviceHp, 0.04, 0.04, 2.7, 6, -4.3, 1.35, -27.3, darkSteelMat);

  // Big crisp white/green-bordered "SERVICE HP DISINI" + "Dokter Gadget" banner (Photo 1!)
  const serviceHpBannerMat = signAtlas.addTile(768, 224, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    // Green border frame around main white section
    ctx.strokeStyle = '#65a30d';
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, w * 0.76 - 16, h - 20);
    // Bold blue "SERVICE HP" + red "DISINI"
    ctx.font = '900 76px Arial, sans-serif';
    ctx.fillStyle = '#1e3a8a';
    ctx.fillText('SERVICE HP', 28, 128);
    ctx.fillStyle = '#dc2626';
    ctx.fillText('DISINI', 402, 128);
    // 3 red downward arrows
    ctx.fillStyle = '#dc2626';
    for (const ax of [125, 290, 455]) {
      ctx.beginPath();
      ctx.moveTo(ax - 18, 152);
      ctx.lineTo(ax + 18, 152);
      ctx.lineTo(ax, 184);
      ctx.closePath();
      ctx.fill();
    }
    // Right Dokter Gadget panel (silver gradient + Apple & Android icons)
    ctx.fillStyle = '#d4d8de';
    ctx.fillRect(w * 0.76, 0, w * 0.24, h);
    ctx.fillStyle = '#111827';
    ctx.font = '700 22px Arial, sans-serif';
    ctx.fillText('Dokter Gadget', w * 0.775, 42);
    // Black Apple-like silhouette
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(w * 0.835, 148, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(w * 0.832, 106, 8, 18);
    // Green Android silhouette
    ctx.fillStyle = '#65a30d';
    ctx.beginPath();
    ctx.arc(w * 0.935, 96, 22, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(w * 0.913, 98, 44, 40);
  });
  addSignPlane(serviceHp, 5.9, 1.38, -4.18, 2.38, -24.45, serviceHpBannerMat);
  zone.add(serviceHp);

  // Parked motorcycles at Service HP (Photo 1)
  addBikeSlot(-3.4, -21.8, -Math.PI / 2 + 0.18, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(-3.1, -26.5, -Math.PI / 2 - 0.16, 'MAXI', 0xf1f5f9, -0.07);

  // =========================================================================
  // 2. d'BestO CHICKEN & BURGER + JAWARA GROUP AYAM & BEBEK ASAP (-27.5 .. -38.5, Photos 3-6)
  // =========================================================================
  const dbestoJawara = new THREE.Group();
  dbestoJawara.name = 'DBestoAndJawaraRow';

  // 2A. d'BestO Chicken & Burger (-27.5 .. -32.7)
  addBox(dbestoJawara, 9.8, 4.4, 5.2, -11.2, 2.2, -30.1, creamWallMat, true);
  addBox(dbestoJawara, 1.4, 3.0, 4.6, -6.5, 1.5, -30.1, warmInteriorMat);
  // Warm lit fried-chicken warmer glass showcase inside d'BestO
  addBox(dbestoJawara, 0.95, 1.05, 2.2, -6.1, 0.54, -30.1, redPaintMat);
  addBox(dbestoJawara, 0.92, 0.86, 2.1, -6.1, 1.42, -30.1, warmDisplayGlassMat);
  // Red steel frame posts
  addCyl(dbestoJawara, 0.06, 0.06, 4.8, 8, -4.45, 2.4, -27.6, redPaintMat, true);
  addCyl(dbestoJawara, 0.07, 0.07, 5.7, 8, -4.45, 2.85, -32.6, redPaintMat, true);

  // d'BestO red/orange/yellow horizontal fascia sign (Photos 3-4)
  const dbestoFasciaMat = signAtlas.addTile(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, h * 0.36);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, h * 0.36, w, h * 0.32);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
    ctx.fillStyle = '#fef9c3';
    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillText('DIPATIUKUR', 18, 28);
    // Central yellow pill with red border & d'BestO
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 8;
    ctx.fillRect(148, 28, 216, 98);
    ctx.strokeRect(148, 28, 216, 98);
    ctx.fillStyle = '#dc2626';
    ctx.font = 'italic 900 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText("d'BestO", w / 2, 88);
    ctx.fillStyle = '#18181b';
    ctx.font = '700 16px Arial, sans-serif';
    ctx.fillText('chicken & burger', w / 2, 114);
  });
  addBox(dbestoJawara, 0.26, 1.32, 5.1, -4.45, 3.82, -30.1, redPaintMat, true);
  addSignPlane(dbestoJawara, 5.02, 1.24, -4.3, 3.82, -30.1, dbestoFasciaMat);

  // Double scalloped red & yellow striped awning valances
  const scallopedAwningMat = signAtlas.addTile(
    512,
    96,
    (ctx, w, h) => {
      for (let x = 0; x < w; x += 32) {
        ctx.fillStyle = (x / 32) % 2 === 0 ? '#dc2626' : '#facc15';
        ctx.fillRect(x, 0, 32, h);
      }
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(0, h - 8, w, 8);
    },
    { doubleSide: true }
  );
  addSignPlane(dbestoJawara, 4.95, 0.56, -4.38, 2.94, -30.1, scallopedAwningMat);
  addSignPlane(dbestoJawara, 4.75, 0.48, -4.85, 2.52, -30.1, scallopedAwningMat);

  // Iconic tall dark-oval d'BestO backlit pole sign at right corner (-32.6, y = 5.4m, Photos 5-6)
  const dbestoOvalMat = signAtlas.addTile(
    256,
    144,
    (ctx, w, h) => {
      ctx.fillStyle = '#27272a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 10;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.fillStyle = '#facc15';
      ctx.font = 'italic 900 50px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText("d'BestO", w / 2, 86);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 18px Arial, sans-serif';
      ctx.fillText('chicken & burger', w / 2, 114);
    },
    { doubleSide: true }
  );
  addBox(dbestoJawara, 0.36, 1.15, 2.05, -4.45, 5.4, -32.6, matteBlackMat, true);
  addSignPlane(dbestoJawara, 1.92, 1.04, -4.25, 5.4, -32.6, dbestoOvalMat);
  addSignPlane(dbestoJawara, 1.92, 1.04, -4.65, 5.4, -32.6, dbestoOvalMat, -Math.PI / 2);

  // Vertical red PAKET HEMAT menu lightbox on right post (-32.55, y = 1.95m)
  const dbestoMenuMat = signAtlas.addTile(160, 320, (ctx, w, h) => {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAKET', w / 2, 42);
    ctx.fillText('HEMAT', w / 2, 70);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(14, 90, w - 28, 210);
    ctx.fillStyle = '#ea580c';
    for (let y = 110; y <= 250; y += 54) {
      ctx.fillRect(24, y, w - 48, 36);
    }
  });
  addBox(dbestoJawara, 0.24, 1.48, 0.68, -4.18, 1.95, -32.55, redPaintMat, true);
  addSignPlane(dbestoJawara, 0.62, 1.4, -4.04, 1.95, -32.55, dbestoMenuMat);

  // Front-left Red-Framed BAKSO Gerobak Cart + spoked wheels + 3kg LPG cylinder (Photos 3-4!)
  addBox(dbestoJawara, 0.85, 1.52, 1.45, -2.55, 0.96, -28.5, redPaintMat, true);
  addBox(dbestoJawara, 0.78, 0.66, 1.32, -2.52, 1.28, -28.5, shopGlassMat);
  const baksoHeaderMat = signAtlas.addTile(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 36px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BAKSO • BAKSO', w / 2, 46);
  });
  addSignPlane(dbestoJawara, 1.38, 0.26, -2.11, 1.58, -28.5, baksoHeaderMat);
  const baksoWheel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 14)),
    darkSteelMat
  );
  baksoWheel.rotation.z = Math.PI / 2;
  baksoWheel.position.set(-2.1, 0.42, -28.5);
  dbestoJawara.add(baksoWheel);
  // Green 3kg LPG cylinder beside cart
  addCyl(dbestoJawara, 0.16, 0.16, 0.36, 10, -2.65, 0.18, -27.55, greenLpgMat);

  // 2B. JAWARA GROUP Ayam & Bebek Asap (-32.7 .. -38.5, Photos 3-6)
  addBox(dbestoJawara, 10.2, 4.9, 5.8, -11.4, 2.45, -35.6, creamWallMat, true);
  addBox(dbestoJawara, 1.4, 3.2, 5.2, -6.5, 1.6, -35.6, warmInteriorMat);
  // Yellow-cream structural pillars
  addBox(dbestoJawara, 0.45, 4.8, 0.45, -5.0, 2.4, -32.85, creamWallMat, true);
  addBox(dbestoJawara, 0.45, 4.8, 0.45, -5.0, 2.4, -38.35, creamWallMat, true);

  // Massive Jawara Group red/yellow/green fascia banner (Photos 3-6)
  const jawaraMat = signAtlas.addTile(640, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, w, h * 0.62);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, h * 0.62, w, h * 0.06);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
    // Flame-rooster circle emblem left
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(82, 78, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 20px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JAWARA', 82, 84);
    // 6 white culinary brand tiles across top red band
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(162 + i * 112, 22, 98, 118);
      ctx.fillStyle = '#7f1d1d';
      ctx.font = '800 14px Arial, sans-serif';
      ctx.fillText(i === 2 ? 'AYAM & BEBEK' : 'JAWARA', 211 + i * 112, 78);
      ctx.fillText(i === 2 ? 'ASAP' : 'GRUP', 211 + i * 112, 100);
    }
    ctx.fillStyle = '#dcfce7';
    ctx.font = '600 18px Arial, sans-serif';
    ctx.fillText('Jl. Dipati Ukur, Lebakgede, Kecamatan Coblong', w / 2, 218);
  });
  addBox(dbestoJawara, 0.24, 2.2, 5.4, -4.9, 3.85, -35.6, darkSteelMat, true);
  addSignPlane(dbestoJawara, 5.32, 2.12, -4.76, 3.85, -35.6, jawaraMat);

  // White/silver stainless-glass street gerobak cart ("SPESIAL") + black stools (Photos 3-6)
  addBox(dbestoJawara, 0.92, 1.65, 1.82, -2.85, 1.02, -34.7, whiteTileMat, true);
  addBox(dbestoJawara, 0.94, 0.78, 1.72, -2.82, 1.42, -34.7, shopGlassMat);
  const whiteWheel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 14)),
    darkSteelMat
  );
  whiteWheel.rotation.z = Math.PI / 2;
  whiteWheel.position.set(-2.36, 0.4, -34.7);
  dbestoJawara.add(whiteWheel);
  for (const sz of [-33.0, -33.45, -33.9]) {
    addBox(dbestoJawara, 0.34, 0.44, 0.34, -3.2, 0.22, sz, matteBlackMat);
  }

  // 3 stacked circular backlit round signs on thin steel pole at right edge (-38.4, Photos 5-6)
  addCyl(dbestoJawara, 0.045, 0.055, 5.6, 8, -4.45, 2.8, -38.4, darkSteelMat);
  for (const [ry, col] of [
    [4.4, '#dc2626'],
    [3.55, '#eab308'],
    [2.7, '#f8fafc'],
  ] as const) {
    const discMat = makeBannerMat(
      128,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 6;
        ctx.stroke();
      },
      { doubleSide: true }
    );
    const disc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 16)), discMat);
    disc.rotation.z = Math.PI / 2;
    disc.position.set(-4.15, ry, -38.4);
    dbestoJawara.add(disc);
  }
  // Wooden "MAAF PARKIR MOTOR KHUSUS TAMU PHOTO COPY" curb sign
  addBox(dbestoJawara, 0.12, 0.85, 0.56, -2.75, 0.52, -38.35, darkWoodMat);
  zone.add(dbestoJawara);

  // Parked scooters at d'BestO & Jawara (Photos 3-6)
  addBikeSlot(-3.15, -31.3, -Math.PI / 2 + 0.22, 'SCOOPY_RETRO', 0x57534e, 0.08);
  addBikeSlot(-2.55, -36.5, -Math.PI / 2 + 0.35, 'MATIC', 0xea580c, 0.08);
  addBikeSlot(-2.65, -37.45, -Math.PI / 2 + 0.3, 'MATIC', 0x18181b, 0.07);

  // =========================================================================
  // 3. EPSON/CANON PHOTO COPY + BLUE SHUTTER + YAKINIKU NOKI + BIKIN KUNCI (-38.5 .. -49.5, Photo 6)
  // =========================================================================
  const printYakiniku = new THREE.Group();
  printYakiniku.name = 'PrintCopyAndYakinikuNokiRow';

  // Bay A (-38.5 .. -42.7): 2-story teal-green EPSON / Canon NP PHOTO COPY shophouse
  addBox(printYakiniku, 10.2, 6.8, 4.2, -11.4, 3.4, -40.6, tealWallMat, true);
  // 2nd floor recessed balcony window
  addBox(printYakiniku, 0.35, 1.85, 3.1, -6.32, 5.2, -40.6, darkWoodMat);
  addBox(printYakiniku, 0.14, 1.45, 2.7, -6.18, 5.2, -40.6, shopGlassMat);
  // Weathered white hanging upper vinyl banner
  const oldPrintBannerMat = signAtlas.addTile(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#475569';
    ctx.font = '800 30px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PHOTO COPY • PRINT', w / 2, 62);
    ctx.fillText('JILID • LAMINATING', w / 2, 102);
  });
  addSignPlane(printYakiniku, 4.0, 1.15, -5.82, 3.95, -40.6, oldPrintBannerMat);

  // Ground floor EPSON COPY COLOUR + twin Canon NP PHOTO COPY signs
  const canonEpsonMat = signAtlas.addTile(512, 144, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    // Left EPSON black/white panel
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, 152, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.fillText('EPSON', 18, 56);
    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillText('COPY COLOUR', 12, 92);
    // Twin Canon NP PHOTO COPY panels
    for (const cx of [170, 344]) {
      ctx.fillStyle = '#dc2626';
      ctx.font = '900 38px Georgia, serif';
      ctx.fillText('Canon', cx, 54);
      ctx.fillStyle = '#1d4ed8';
      ctx.font = '900 30px Arial, sans-serif';
      ctx.fillText('NP', cx + 44, 92);
      ctx.font = '800 18px Arial, sans-serif';
      ctx.fillText('PHOTO COPY', cx + 6, 124);
    }
  });
  addBox(printYakiniku, 0.22, 1.05, 4.05, -6.12, 2.72, -40.6, whiteStuccoMat);
  addSignPlane(printYakiniku, 3.98, 0.98, -5.99, 2.72, -40.6, canonEpsonMat);
  addBox(printYakiniku, 1.2, 2.2, 3.6, -6.65, 1.1, -40.6, darkInteriorMat);
  addBox(printYakiniku, 0.65, 0.95, 2.8, -6.25, 0.48, -40.6, whiteTileMat);
  // Blue water drums + orange traffic cone
  addCyl(printYakiniku, 0.28, 0.28, 0.85, 10, -4.8, 0.425, -38.8, blueDrumMat);
  addCyl(printYakiniku, 0.06, 0.2, 0.62, 8, -3.15, 0.31, -42.5, orangeConeMat);

  // Bay B (-42.7 .. -45.5): Narrow cobalt-blue rolling shutter + upper promo & yellow 70% banner
  addBox(printYakiniku, 10.0, 6.2, 2.8, -11.4, 3.1, -44.1, creamWallMat, true);
  addBox(printYakiniku, 0.22, 2.85, 2.5, -6.32, 1.425, -44.1, cobaltShutterMat);
  const promo70Mat = signAtlas.addTile(
    192,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#b91c1c';
      ctx.font = '900 72px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('70%', w / 2, 128);
      ctx.fillStyle = '#18181b';
      ctx.font = '800 26px Arial, sans-serif';
      ctx.fillText('DISKON', w / 2, 188);
    },
    { doubleSide: true }
  );
  addSignPlane(printYakiniku, 1.1, 1.55, -5.1, 4.15, -45.4, promo70Mat, 0);

  // Bay C (-45.5 .. -49.5): Yakiniku Noki + Red/White BIKIN KUNCI Booth (Photo 6 & 7!)
  addBox(printYakiniku, 10.2, 5.8, 4.0, -11.4, 2.9, -47.5, darkGreyWallMat, true);
  addBox(printYakiniku, 1.4, 3.0, 3.4, -6.5, 1.5, -47.2, darkInteriorMat);
  const yakinikuMat = signAtlas.addTile(512, 176, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    // Dark sakura corner branches
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.lineTo(120, 62);
    ctx.moveTo(w, 28);
    ctx.lineTo(w - 110, 74);
    ctx.stroke();
    // Red bowl circle icon
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(92, 88, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(68, 92, 48, 22);
    // Bold Yakiniku Noki text
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 44px Georgia, serif';
    ctx.fillText('Yakiniku', 158, 66);
    ctx.font = '900 58px Georgia, serif';
    ctx.fillText('Noki', 162, 126);
    ctx.fillStyle = '#64748b';
    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillText('DONBURI • COFFEE • MILK TEA', 158, 158);
  });
  addBox(printYakiniku, 0.24, 1.48, 3.7, -4.85, 3.85, -47.5, darkSteelMat, true);
  addSignPlane(printYakiniku, 3.62, 1.4, -4.71, 3.85, -47.5, yakinikuMat);

  // Iconic Red-and-White Horizontally Striped BIKIN KUNCI Locksmith Booth (-48.6, Photos 6-7)
  const bikinKunciBodyMat = makeBannerMat(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 118, w, 46);
    ctx.fillRect(0, 204, w, 40);
  });
  addBox(printYakiniku, 1.55, 2.38, 1.55, -4.4, 1.19, -48.65, bikinKunciBodyMat, true);
  addBox(printYakiniku, 1.58, 0.84, 1.24, -4.36, 1.52, -48.65, shopGlassMat);
  const bikinKunciSignMat = signAtlas.addTile(256, 72, (ctx, w, h) => {
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#18181b';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BIKIN KUNCI', w / 2, 48);
  });
  addSignPlane(printYakiniku, 1.44, 0.34, -3.6, 2.15, -48.65, bikinKunciSignMat);
  // 3 concrete-bucket steel bollards in front of Yakiniku Noki / Bikin Kunci
  for (const bz of [-45.8, -47.0, -48.2]) {
    addCyl(printYakiniku, 0.14, 0.16, 0.24, 8, -2.55, 0.12, bz, concreteMat);
    addCyl(printYakiniku, 0.03, 0.03, 0.78, 6, -2.55, 0.54, bz, silverSteelMat);
  }
  zone.add(printYakiniku);

  // Parked scooters at Print/Copy & Blue Shutter (Photo 6)
  addBikeSlot(-3.45, -40.2, -Math.PI / 2 + 0.16, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(-3.45, -41.1, -Math.PI / 2 + 0.12, 'MATIC', 0x334155, -0.07);
  addBikeSlot(-3.2, -44.6, -Math.PI / 2 - 0.14, 'SCOOPY_RETRO', 0xf1f5f9, 0.08);

  // =========================================================================
  // 4. GRAHA 68 — 2-STORY BLUE & WHITE BUILDING (ORINS, WARMINDO, CLOUD LAUNDRY, WARUNX KD) (-49.5 .. -62.5, Photos 7-8)
  // =========================================================================
  const graha68 = new THREE.Group();
  graha68.name = 'Graha68OrinsComplex';

  // Main 2-story white stucco massing (-49.5 .. -62.5, depth 12.2m)
  addBox(graha68, 12.2, 7.6, 13.0, -12.3, 3.8, -56.0, whiteStuccoMat, true);
  // Iconic royal-blue concrete vertical structural columns framing the 3 bays
  for (const colZ of [-49.75, -53.6, -58.35, -62.25]) {
    addBox(graha68, 0.56, 7.65, 0.48, -6.15, 3.825, colZ, royalBlueMat, true);
  }
  // Horizontal blue parapet & slab bands
  addBox(graha68, 0.58, 0.36, 13.0, -6.15, 3.92, -56.0, royalBlueMat);
  addBox(graha68, 0.58, 0.42, 13.0, -6.15, 7.58, -56.0, royalBlueMat);
  // Iconic stepped triangular blue-trimmed central gable parapet with GRAHA 68 crest (Photo 7!)
  addBox(graha68, 0.48, 1.35, 4.6, -6.35, 8.28, -56.0, whiteStuccoMat, true);
  const gableCrestMat = signAtlas.addTile(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e8edf2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.ellipse(w / 2, 46, 36, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('68', w / 2, 54);
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '900 28px Georgia, serif';
    ctx.fillText('GRAHA 68', w / 2, 102);
  });
  addSignPlane(graha68, 3.2, 1.25, -6.09, 8.28, -56.0, gableCrestMat);

  // Left protruding circular orange ORINS cartoon chef mascot blade sign (-49.7, y = 3.8m, Photos 6-7)
  const orinsCircleMat = makeBannerMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 118, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.fillStyle = '#fef9c3';
      ctx.font = 'italic 900 66px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('Orins', w / 2, 168);
      // Stylized twin chef hats above logo
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(96, 86, 24, 0, Math.PI * 2);
      ctx.arc(160, 86, 24, 0, Math.PI * 2);
      ctx.fill();
    },
    { emissive: 0x431407, emissiveIntensity: 0.25, doubleSide: true }
  );
  addCyl(graha68, 0.05, 0.05, 4.6, 8, -4.35, 2.3, -49.7, darkSteelMat);
  const orinsDisc = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.92, 0.92, 0.22, 20)),
    orinsCircleMat
  );
  orinsDisc.rotation.z = Math.PI / 2;
  orinsDisc.position.set(-4.1, 3.85, -49.7);
  graha68.add(orinsDisc);

  // Ground Bay 1 (-49.5 .. -53.2): WARMINDO ANAK MEDAN
  const warmindoMedanMat = signAtlas.addTile(384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 48px Impact, Arial, sans-serif';
    ctx.fillText('WARMINDO', 22, 74);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.fillText('ANAK MEDAN', 22, 118);
    ctx.fillStyle = '#fef2f2';
    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillText('NASI GORENG - INDOMIE - LONTONG MEDAN', 16, 162);
  });
  addBox(graha68, 0.26, 1.5, 3.55, -5.65, 3.1, -51.45, redPaintMat, true);
  addSignPlane(graha68, 3.48, 1.42, -5.5, 3.1, -51.45, warmindoMedanMat);
  // Open dining table + 2 red stools
  addBox(graha68, 0.85, 0.72, 1.4, -5.6, 0.36, -52.4, darkWoodMat);
  addBox(graha68, 0.34, 0.44, 0.34, -5.0, 0.22, -52.1, redPlasticMat);
  addBox(graha68, 0.34, 0.44, 0.34, -5.0, 0.22, -52.7, redPlasticMat);

  // Ground Bay 2 (-53.2 .. -58.2): MARTABAK PIZZA ORINS Outlet #115 (Signature Magenta Fascia, Photo 7!)
  const orinsMagentaMat = signAtlas.addTile(640, 240, (ctx, w, h) => {
    ctx.fillStyle = '#be185d';
    ctx.fillRect(0, 0, w, h);
    // Corrugated vertical ribs texture
    for (let x = 0; x < w; x += 14) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, 0, 4, h);
    }
    ctx.fillStyle = '#fde047';
    ctx.font = '900 58px Arial, sans-serif';
    ctx.fillText('MARTABAK', 34, 82);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px Arial, sans-serif';
    ctx.fillText('PIZZA ORINS', 34, 144);
    ctx.fillStyle = '#fce7f3';
    ctx.font = '700 22px Arial, sans-serif';
    ctx.fillText('Outlet #115  Dipati Ukur - Bandung', 36, 198);
    // Chef mascot badge right
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(544, 118, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.font = 'italic 900 32px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Orins', 544, 130);
  });
  addBox(graha68, 0.34, 2.0, 4.95, -5.62, 3.45, -55.85, matteBlackMat, true);
  addSignPlane(graha68, 4.88, 1.92, -5.43, 3.45, -55.85, orinsMagentaMat);
  // Green/cream JAPAN SERIES hanging valance below Orins
  const japanSeriesMat = signAtlas.addTile(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#bef264';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(16, 10, w - 32, h - 20);
    ctx.fillStyle = '#991b1b';
    ctx.font = '900 40px Georgia, serif';
    ctx.fillText('JAPAN SERIES', 34, 62);
    ctx.fillStyle = '#15803d';
    ctx.font = '800 24px Arial, sans-serif';
    ctx.fillText('#OrderGaPakeRibet', 300, 58);
  });
  addSignPlane(graha68, 4.75, 0.64, -5.4, 2.1, -55.85, japanSeriesMat);
  addBox(graha68, 0.22, 2.15, 4.4, -6.22, 1.08, -55.85, maroonShutterMat);

  // Ground Bay 3 (-58.2 .. -62.5): WARUNX KD
  const warunxKdMat = signAtlas.addTile(512, 192, (ctx, w, h) => {
    ctx.fillStyle = '#c2410c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, w, 62);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 44px Impact, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WARUNX KD', w / 2, 48);
    ctx.fillStyle = '#fef08a';
    ctx.font = '800 22px Arial, sans-serif';
    ctx.fillText('ENAKNYA NAMPOL, MINUMANNYA SEGAR POLL', w / 2, 174);
  });
  addBox(graha68, 0.24, 1.45, 4.05, -5.75, 2.75, -60.35, darkSteelMat, true);
  addSignPlane(graha68, 3.98, 1.38, -5.61, 2.75, -60.35, warunxKdMat);
  addBox(graha68, 0.2, 2.05, 3.6, -6.22, 1.025, -60.35, darkGreyWallMat);

  // 2nd Floor of Graha 68: D.U. 68 MUSIK (left), TELAH HADIR (center), CLOUD LAUNDRY EXPRESS (right)
  const du68MusikMat = signAtlas.addTile(256, 112, (ctx, w, h) => {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '900 34px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('D.U. 68 MUSIK', w / 2, 68);
  });
  addSignPlane(graha68, 3.3, 1.25, -6.02, 6.2, -51.65, du68MusikMat);

  const cloudLaundryMat = signAtlas.addTile(384, 288, (ctx, w, h) => {
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = '900 58px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CLOUD', w / 2, 92);
    ctx.fillText('LAUNDRY', w / 2, 154);
    ctx.font = '700 26px Arial, sans-serif';
    ctx.fillText('EXPRESS', w / 2, 192);
    ctx.fillStyle = '#1e40af';
    ctx.fillRect(0, 214, w, 74);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillText('LANTAI 2 / TEKAN BELL DI TANGGA KANAN', w / 2, 256);
  });
  addBox(graha68, 0.24, 2.35, 3.8, -5.98, 6.55, -60.35, whiteStuccoMat, true);
  addSignPlane(graha68, 3.72, 2.28, -5.84, 6.55, -60.35, cloudLaundryMat);
  const fourHourMat = signAtlas.addTile(320, 96, (ctx, w, h) => {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('4 JAM SELESAI', w / 2, 42);
    ctx.fillStyle = '#fde047';
    ctx.font = '800 22px Arial, sans-serif';
    ctx.fillText('FREE DELIVERY', w / 2, 76);
  });
  addSignPlane(graha68, 3.6, 0.88, -5.9, 4.35, -60.35, fourHourMat);
  zone.add(graha68);

  // Drivable GLB Silver MPV parked in front of Graha 68 (Photo 7!) + 2 scooters
  addCarSlot(-2.85, -57.6, -0.06, 'MPV', 0xd4d8de, 4.45);
  addBikeSlot(-3.45, -61.0, -Math.PI / 2 + 0.2, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(-3.45, -61.9, -Math.PI / 2 + 0.16, 'MATIC', 0x7f1d1d, -0.07);

  // =========================================================================
  // 5. TWIN STAIRS + STACKED BLADE SIGNS + VAPEBOSS 24 JAM + OPTIK RIZKI EYE+ + BILLBOARD TRUSS (-62.5 .. -75.5, Photos 8-9)
  // =========================================================================
  const vapebossRizki = new THREE.Group();
  vapebossRizki.name = 'VapebossOptikRizkiEyeBlock';

  // 5A. Twin Exterior Staircases & 3-Tier Stacked Blade Signs (-62.5 .. -64.8, Photo 8!)
  // Left blue/red painted concrete stair stringer & right matte-black iron staircase
  const stairBlue = addBox(vapebossRizki, 3.8, 0.28, 0.9, -4.65, 1.95, -63.1, royalBlueMat, true);
  stairBlue.rotation.z = -0.68;
  const stairRedRail = addBox(vapebossRizki, 3.8, 0.12, 0.08, -4.5, 2.65, -62.72, redPaintMat);
  stairRedRail.rotation.z = -0.68;
  const stairIron = addBox(vapebossRizki, 3.8, 0.24, 0.92, -4.65, 1.92, -64.25, matteBlackMat, true);
  stairIron.rotation.z = -0.68;
  const stairIronRail = addBox(vapebossRizki, 3.8, 0.1, 0.08, -4.5, 2.62, -64.68, darkSteelMat);
  stairIronRail.rotation.z = -0.68;

  // Tall steel mast at -63.35 carrying 3 protruding perpendicular double-sided lightboxes (GADAI / JNE / CLOUD LAUNDRY)
  addCyl(vapebossRizki, 0.07, 0.08, 6.8, 8, -3.55, 3.4, -63.35, darkSteelMat, true);
  const stackBlades: Array<{ y: number; h: number; w: number; draw: (ctx: CanvasRenderingContext2D, cw: number, ch: number) => void }> = [
    {
      y: 5.75,
      h: 1.55,
      w: 1.65,
      draw: (ctx, cw, ch) => {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, cw, ch);
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 8;
        ctx.strokeRect(6, 6, cw - 12, ch - 12);
        ctx.fillStyle = '#18181b';
        ctx.font = '900 52px Impact, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('GADAI', cw / 2, 74);
        ctx.font = '800 22px Arial, sans-serif';
        ctx.fillText('RUMAH GADAI BANDUNG', cw / 2, 118);
        ctx.fillText('0853-2009-4422', cw / 2, 152);
      },
    },
    {
      y: 4.1,
      h: 1.05,
      w: 1.75,
      draw: (ctx, cw, ch) => {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, cw, ch);
        ctx.fillStyle = '#1d4ed8';
        ctx.font = 'italic 900 62px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('JNE', cw / 2, 76);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(24, 86, cw - 48, 8);
        ctx.fillStyle = '#1e3a8a';
        ctx.font = '800 24px Arial, sans-serif';
        ctx.fillText('EXPRESS • 99-4219-037', cw / 2, 126);
      },
    },
    {
      y: 2.85,
      h: 1.05,
      w: 1.55,
      draw: (ctx, cw, ch) => {
        ctx.fillStyle = '#eff6ff';
        ctx.fillRect(0, 0, cw, ch);
        ctx.fillStyle = '#1e40af';
        ctx.font = '900 38px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('CLOUD', cw / 2, 62);
        ctx.fillText('LAUNDRY', cw / 2, 108);
      },
    },
  ];
  for (const sb of stackBlades) {
    const bMat = signAtlas.addTile(256, 176, sb.draw, { doubleSide: true });
    addBox(vapebossRizki, sb.w, sb.h, 0.24, -3.55 + sb.w * 0.45, sb.y, -63.35, darkSteelMat, true);
    addSignPlane(vapebossRizki, sb.w - 0.08, sb.h - 0.08, -3.55 + sb.w * 0.45, sb.y, -63.22, bMat, 0);
    addSignPlane(vapebossRizki, sb.w - 0.08, sb.h - 0.08, -3.55 + sb.w * 0.45, sb.y, -63.48, bMat, Math.PI);
  }

  // 5B. 2-Story Modern Grey/Black Ruko Massing for Vapeboss + Optik Rizki Eye+ (-64.8 .. -73.4)
  addBox(vapebossRizki, 11.4, 7.6, 8.6, -11.9, 3.8, -69.1, darkGreyWallMat, true);
  // White tiled entry threshold step
  addBox(vapebossRizki, 1.4, 0.14, 8.6, -5.65, 0.07, -69.1, whiteTileMat);
  // 2nd Floor cantilevered balcony slab & horizontal metal railing
  addBox(vapebossRizki, 1.35, 0.24, 8.7, -5.95, 3.85, -69.1, concreteMat, true);
  addBox(vapebossRizki, 0.08, 0.92, 8.6, -5.32, 4.42, -69.1, darkSteelMat);

  // Ground Left (-64.8 .. -69.1): VAPEBOSS "vape like a boss" + red circular BUKA 24 JAM badge (Photo 8!)
  addBox(vapebossRizki, 0.36, 3.7, 4.3, -6.12, 1.85, -66.95, matteBlackMat, true);
  // Warm lit interior + mullioned clear glass double storefront
  addBox(vapebossRizki, 1.1, 2.55, 3.85, -6.55, 1.35, -66.95, warmInteriorMat);
  addBox(vapebossRizki, 0.1, 2.55, 3.85, -5.98, 1.35, -66.95, shopGlassMat);
  for (const mz of [-65.9, -66.95, -68.0]) {
    addBox(vapebossRizki, 0.14, 2.58, 0.08, -5.95, 1.35, mz, matteBlackMat);
  }
  // Matte-black VAPEBOSS fascia with white serif text + vapor cloud emblem + "vape like a boss"
  const vapebossMat = signAtlas.addTile(512, 176, (ctx, w, h) => {
    ctx.fillStyle = '#141619';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px Georgia, serif';
    ctx.fillText('VAPE', 26, 86);
    ctx.fillText('SS', 392, 86);
    // Stylized white vapor cloud center emblem
    ctx.beginPath();
    ctx.arc(276, 74, 34, 0, Math.PI * 2);
    ctx.arc(248, 80, 22, 0, Math.PI * 2);
    ctx.arc(304, 80, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(268, 22, 16, 32);
    ctx.font = 'italic 700 32px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('"vape like a boss"', w / 2, 146);
  });
  addBox(vapebossRizki, 0.34, 1.25, 4.25, -5.85, 3.22, -66.95, matteBlackMat, true);
  addSignPlane(vapebossRizki, 4.18, 1.18, -5.66, 3.22, -66.95, vapebossMat);
  // Glowing red circular "BUKA 24 jam" badge at top-right of Vapeboss
  const buka24Mat = makeBannerMat(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 50px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('24', w / 2, 74);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 20px Arial, sans-serif';
      ctx.fillText('JAM', w / 2, 102);
    },
    { emissive: 0x7f1d1d, emissiveIntensity: 0.45, doubleSide: true }
  );
  const buka24Disc = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.42, 18)), buka24Mat);
  buka24Disc.position.set(-5.58, 4.02, -68.65);
  buka24Disc.rotation.y = Math.PI / 2;
  vapebossRizki.add(buka24Disc);

  // Ground Right (-69.1 .. -73.4): Optik Rizki Eye+ (Photos 8-9!)
  const rizkiFasciaMat = signAtlas.addTile(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, w, h * 0.78);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(0, h * 0.78, w, h * 0.22);
    // Iconic stylized blue eye logo left
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(66, 62, 42, 24, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(66, 62, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(66, 62, 7, 0, Math.PI * 2);
    ctx.fill();
    // Text
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '900 42px Arial, sans-serif';
    ctx.fillText('Optik Rizki Eye+', 124, 72);
    ctx.fillStyle = '#0284c7';
    ctx.font = '700 20px Arial, sans-serif';
    ctx.fillText('SOLUSI MATA KELUARGA ANDA', 128, 108);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 17px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PERIKSA MATA GRATIS MENGGUNAKAN KOMPUTER', w / 2, 148);
  });
  addBox(vapebossRizki, 0.3, 1.25, 4.3, -5.85, 3.22, -71.25, whiteStuccoMat, true);
  addSignPlane(vapebossRizki, 4.22, 1.18, -5.68, 3.22, -71.25, rizkiFasciaMat);
  // Grey metal folding doors with signature pink/white graffiti tags
  addBox(vapebossRizki, 0.24, 2.55, 4.15, -6.15, 1.32, -71.25, rizkiDoorMat);

  // 2nd Floor above Vapeboss & Optik Rizki Eye+: DISEWAKAN (left) & RGB RUMAH GADAI BANDUNG (right, Photos 8-9!)
  const disewakanMat = signAtlas.addTile(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 34px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DISEWAKAN', w / 2, 52);
    ctx.fillStyle = '#18181b';
    ctx.font = '900 30px Arial, sans-serif';
    ctx.fillText('08112133132', w / 2, 102);
  });
  addSignPlane(vapebossRizki, 2.2, 1.1, -5.95, 5.95, -66.8, disewakanMat);

  const rgbGadaiMat = signAtlas.addTile(384, 224, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = '900 54px Arial, sans-serif';
    ctx.fillText('RGB', 28, 72);
    ctx.font = '900 28px Arial, sans-serif';
    ctx.fillText('RUMAH GADAI', 162, 52);
    ctx.fillText('BANDUNG PT', 162, 86);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 174, w, 50);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JL. DIPATIUKUR NO.68 LANTAI 2 • 0853-2009-4422', w / 2, 206);
  });
  addBox(vapebossRizki, 0.24, 1.85, 3.5, -5.9, 6.45, -70.6, whiteStuccoMat, true);
  addSignPlane(vapebossRizki, 3.42, 1.78, -5.76, 6.45, -70.6, rgbGadaiMat);

  // 5C. Right Corner Tall Dark-Steel Billboard Truss Tower & Curb Gerobak Cart (-73.4 .. -75.5, Photo 9!)
  // Main twin vertical steel columns rising to y = 11.2m
  addCyl(vapebossRizki, 0.14, 0.16, 11.2, 8, -3.55, 5.6, -73.75, darkSteelMat, true);
  addCyl(vapebossRizki, 0.11, 0.13, 11.2, 8, -5.25, 5.6, -73.75, darkSteelMat, true);
  // Overhead open angled steel billboard truss frame (y = 6.2 .. 11.0m)
  addBox(vapebossRizki, 3.4, 0.16, 0.16, -4.4, 6.25, -73.75, darkSteelMat);
  addBox(vapebossRizki, 3.4, 0.16, 0.16, -4.4, 10.95, -73.75, darkSteelMat);
  for (let ty = 7.0; ty <= 10.2; ty += 1.05) {
    addBox(vapebossRizki, 3.2, 0.08, 0.08, -4.4, ty, -73.75, darkSteelMat);
  }
  // Diagonal truss cross-braces
  const brace1 = addBox(vapebossRizki, 3.6, 0.08, 0.08, -4.4, 8.6, -73.75, darkSteelMat);
  brace1.rotation.z = 0.72;
  const brace2 = addBox(vapebossRizki, 3.6, 0.08, 0.08, -4.4, 8.6, -73.75, darkSteelMat);
  brace2.rotation.z = -0.72;

  // Lower pole-mounted VAPEBOSS | BUKA 24 JAM + OPTIK Rizki eye+ vertical lightboxes (Photo 9)
  const trussVapeMat = signAtlas.addTile(
    224,
    224,
    (ctx, w, h) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w * 0.78, h);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(w * 0.78, 0, w * 0.22, h);
      ctx.fillStyle = '#18181b';
      ctx.font = '900 28px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('VAPEBOSS', w * 0.39, 126);
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 20px Arial, sans-serif';
      ctx.fillText('24J', w * 0.89, 118);
    },
    { doubleSide: true }
  );
  addBox(vapebossRizki, 1.35, 1.35, 0.22, -4.25, 4.55, -73.75, darkSteelMat);
  addSignPlane(vapebossRizki, 1.28, 1.28, -4.25, 4.55, -73.63, trussVapeMat, 0);
  addSignPlane(vapebossRizki, 1.28, 1.28, -4.25, 4.55, -73.87, trussVapeMat, Math.PI);

  const trussRizkiMat = signAtlas.addTile(
    224,
    224,
    (ctx, w, h) => {
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 0, w, h * 0.76);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(0, h * 0.76, w, h * 0.24);
      ctx.fillStyle = '#1e3a8a';
      ctx.font = '900 32px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OPTIK', w / 2, 54);
      ctx.fillText('Rizki eye+', w / 2, 108);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 16px Arial, sans-serif';
      ctx.fillText('SOLUSI MATA ANDA', w / 2, 202);
    },
    { doubleSide: true }
  );
  addBox(vapebossRizki, 1.35, 1.25, 0.22, -4.25, 3.15, -73.75, darkSteelMat);
  addSignPlane(vapebossRizki, 1.28, 1.18, -4.25, 3.15, -73.63, trussRizkiMat, 0);
  addSignPlane(vapebossRizki, 1.28, 1.18, -4.25, 3.15, -73.87, trussRizkiMat, Math.PI);

  // Sidewalk blue "BELI KACAMATA GRATIS LENSA" promo stand + wood-and-glass street cart (-74.2, Photo 9)
  const promoEyeMat = signAtlas.addTile(160, 256, (ctx, w, h) => {
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BELI KACAMATA', w / 2, 46);
    ctx.fillStyle = '#dc2626';
    ctx.fillText('GRATIS LENSA', w / 2, 84);
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '900 36px Arial, sans-serif';
    ctx.fillText('100K', w / 2, 152);
  });
  addBox(vapebossRizki, 0.14, 1.25, 0.68, -3.55, 0.64, -73.5, royalBlueMat);
  addSignPlane(vapebossRizki, 0.62, 1.18, -3.46, 0.64, -73.5, promoEyeMat);

  addBox(vapebossRizki, 0.85, 1.55, 1.65, -2.55, 0.96, -74.55, darkWoodMat, true);
  addBox(vapebossRizki, 0.88, 0.72, 1.54, -2.52, 1.32, -74.55, shopGlassMat);
  const rizkiCartWheel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 14)),
    darkSteelMat
  );
  rizkiCartWheel.rotation.z = Math.PI / 2;
  rizkiCartWheel.position.set(-2.1, 0.4, -74.55);
  vapebossRizki.add(rizkiCartWheel);

  zone.add(vapebossRizki);
  signAtlas.finalize();

  // 5 parked Bandung scooters lined up nose-in along Vapeboss & Optik Rizki Eye+ (Photos 8-9!)
  addBikeSlot(-3.45, -67.8, -Math.PI / 2 + 0.14, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(-3.45, -68.9, -Math.PI / 2 + 0.12, 'MATIC', 0x334155, -0.07);
  addBikeSlot(-3.45, -70.1, -Math.PI / 2 + 0.16, 'SCOOPY_RETRO', 0x1e293b, 0.08);
  addBikeSlot(-3.45, -71.3, -Math.PI / 2 + 0.1, 'MAXI', 0x111827, -0.07);
  addBikeSlot(-3.45, -72.5, -Math.PI / 2 + 0.18, 'MATIC', 0x1e3a8a, 0.08);

  const cullZones: NorthToBetuahCullZone[] = [
    { group: zone, minZ: -600.0, maxZ: -528.0, name: 'SekeloaToRizkiEyeZone' },
  ];

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    signAtlas.dispose();
  };

  return { group, carSlots, bikeSlots, cullZones, dispose };
}
