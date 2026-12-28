import { createTreeCrown, treeFoliage } from './TreeAssets';
import * as THREE from 'three';
import { buildKebabMonsterBuilding } from './KebabMonsterBuilder';
import { buildMixuePahlawanGadgetBuilding } from './MixuePahlawanGadgetBuilder';
import { buildHannaraUdaUjangBuilding } from './HannaraUdaUjangBuilder';
import { buildAragonNusaKameraBuilding } from './AragonNusaKameraBuilder';
import { buildKabobsRedDoorzNspBuilding } from './KabobsRedDoorzNspBuilder';
import { buildRezHaircutBuilding } from './RezHaircutBuilder';
import { buildLaundryDayBuilding } from './LaundryDayBuilder';
import { buildKuePukisKotaBaruBuilding } from './KuePukisKotaBaruBuilder';
import { buildKiosDuBuilding } from './KiosDuBuilder';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';

export interface NorthToBetuahCarSlot {
  carRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceCarVariant;
  bodyHex: number;
  targetLength: number;
}

export interface NorthToBetuahBikeSlot {
  bikeRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceBikeVariant;
  bodyHex: number;
  leanZ: number;
}

export interface NorthToBetuahCullZone {
  group: THREE.Group;
  minZ: number;
  maxZ: number;
  name: string;
}

export interface DipatiUkurNorthToBetuahHandle {
  group: THREE.Group;
  carSlots: NorthToBetuahCarSlot[];
  bikeSlots: NorthToBetuahBikeSlot[];
  cullZones: NorthToBetuahCullZone[];
  dispose: () => void;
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

function makeTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1:1 Photo-faithful West-side Jl. Dipati Ukur building row stretching from North of Warkop Suka Rasa
 * (z = -147.2) all the way up to Warmindo Betuah (z = -253.8) and Akhbar Digital Printing (z = -264.2..-278.5).
 * Every single building features recessed ground-floor interiors/verandas, 2nd-4th floor open balconies,
 * corrugated canopies, pitched genteng roofs, realistic signage, and GLB vehicle slots (ZERO solid plain boxes!).
 */
export function buildDipatiUkurNorthToBetuahRow(options: { groundY: number }): DipatiUkurNorthToBetuahHandle {
  const SW_Y = options.groundY;
  const group = new THREE.Group();
  group.name = 'DipatiUkurNorthToBetuahWestRow';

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

  const addSignPlane = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rotY = Math.PI / 2
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, h)), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  const makeBannerMat = (
    w: number,
    h: number,
    drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    opts?: { roughness?: number; emissiveHex?: number; emissiveIntensity?: number; doubleSide?: boolean }
  ): THREE.MeshStandardMaterial => {
    const res = makeCanvas(w, h);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      drawFn(res.ctx, w, h);
      tex = trackTex(makeTex(res.canvas));
    }
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex ?? undefined,
        roughness: opts?.roughness ?? 0.52,
        emissive: opts?.emissiveHex ?? 0x000000,
        emissiveIntensity: opts?.emissiveIntensity ?? 0,
        side: opts?.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      })
    );
  };

  // =========================================================================
  // SHARED ARCHITECTURAL MATERIALS
  // =========================================================================
  const whiteWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.84 }));
  const creamWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1e7d0, roughness: 0.82 }));
  const warmInteriorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdfd3be, roughness: 0.86 }));
  const concreteFloorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9ea2a6, roughness: 0.9 }));
  const darkConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b5058, roughness: 0.88 }));
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.58, metalness: 0.42 }));
  const hannaraYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6b43c, roughness: 0.68 }));
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7b4f2b, roughness: 0.74 }));
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.8 }));
  const acpGreyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9aa4af, roughness: 0.44, metalness: 0.32 }));
  const acpWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdce1e7, roughness: 0.42, metalness: 0.25 }));
  const leafDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x234f24, roughness: 0.78 }));
  const leafMidMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3a7331, roughness: 0.74 }));
  const leafLightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c943e, roughness: 0.72 }));
  const warmGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e7,
      emissive: 0xfde68a,
      emissiveIntensity: 1.35,
      roughness: 0.25,
    })
  );
  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2b3a,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.56,
    })
  );

  // Procedural weathered clay-terracotta genteng roof texture for Heritage House No. 90 (Photo 6)
  const gentengRoofMat = (() => {
    const res = makeCanvas(512, 512);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#9e4e2d';
      ctx.fillRect(0, 0, 512, 512);
      const rowH = 22;
      const colW = 28;
      for (let r = 0; r < 512 / rowH; r += 1) {
        for (let c = 0; c < 512 / colW; c += 1) {
          const jitter = ((r * 37 + c * 19) % 21) - 10;
          ctx.fillStyle = `rgb(${168 + jitter}, ${86 + Math.round(jitter * 0.6)}, ${52 + Math.round(jitter * 0.4)})`;
          ctx.fillRect(c * colW + 1, r * rowH + 1, colW - 2, rowH - 3);
          ctx.fillStyle = 'rgba(35, 18, 10, 0.35)';
          ctx.fillRect(c * colW, r * rowH + rowH - 3, colW, 3);
        }
      }
      tex = trackTex(makeTex(canvas, 4, 3, true));
    }
    return trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex ?? undefined, roughness: 0.88 }));
  })();

  // Procedural weathered red-brick wall for Heritage House No. 90 South neighbor (Photo 6 left)
  const redBrickMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#8b4e38';
      ctx.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 16; r += 1) {
        const off = (r % 2) * 16;
        for (let c = -1; c < 9; c += 1) {
          const shade = ((r * 17 + c * 29) % 24) - 12;
          ctx.fillStyle = `rgb(${144 + shade}, ${76 + Math.round(shade * 0.5)}, ${54 + Math.round(shade * 0.4)})`;
          ctx.fillRect(c * 32 + off + 1, r * 16 + 1, 30, 14);
        }
      }
      tex = trackTex(makeTex(canvas, 3, 2, true));
    }
    return trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex ?? undefined, roughness: 0.92 }));
  })();

  // Procedural black concrete gate pillar with white graffiti tag (Photo 6 bottom-left)
  const graffitiPillarMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#242528';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(235,235,230,0.72)';
      ctx.lineWidth = 5;
      ctx.font = 'italic 800 56px Arial, sans-serif';
      ctx.strokeText('WAB', 24, 155);
      ctx.strokeText('DU', 126, 210);
      tex = trackTex(makeTex(canvas));
    }
    return trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex ?? undefined, roughness: 0.9 }));
  })();

  // Procedural green/white vertical corrugated fascia for Akhbar Printing (Photo 8 right)
  const akhbarGreenCorrugMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#1d7a46';
      ctx.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 12) {
        ctx.fillStyle = x % 24 === 0 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.12)';
        ctx.fillRect(x, 0, 6, 256);
      }
      tex = trackTex(makeTex(canvas, 3, 1, true));
    }
    return trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex ?? undefined, roughness: 0.62 }));
  })();

  // =========================================================================
  // SEGMENT 1: 2-STORY RUKO STRIP 1 (z = -147.2 .. -192.0, Photos 1 & 2)
  //   Kebab Monster + Mixue/Pahlawan Gadget + Soto Padang Uda Ujang/Hannara + Aragon Transport/Nusa Kamera
  // =========================================================================
  const rukoStrip1Group = new THREE.Group();
  rukoStrip1Group.name = 'DipatiUkurNorthRukoStrip1';

  // Rear structural shells (split so Mixue/Uda Ujang/Aragon walk-in interiors to x=-56.4 stay 100% unobstructed!)
  addBox(rukoStrip1Group, 5.7, 8.2, 7.4, -56.65, SW_Y + 4.1, -150.9, whiteWallMat);
  addBox(rukoStrip1Group, 3.2, 8.2, 18.0, -58.1, SW_Y + 4.1, -163.6, whiteWallMat);
  addBox(rukoStrip1Group, 7.5, 0.34, 7.4, -52.85, SW_Y + 3.85, -150.9, whiteWallMat);
  addBox(rukoStrip1Group, 11.2, 0.34, 18.0, -53.9, SW_Y + 3.85, -163.6, darkConcreteMat);
  addBox(rukoStrip1Group, 12.0, 0.48, 25.4, -53.6, SW_Y + 8.34, -159.9, darkSteelMat);
  // Concrete forecourt apron connecting flush to West sidewalk (-47.2)
  addBox(rukoStrip1Group, 6.8, 0.12, 27.4, -50.6, SW_Y - 0.06, -160.9, concreteFloorMat);

  // Party walls dividing the 4 ruko bays (deeper x = -56.5 .. -48.0 behind Mixue/Uda Ujang/Aragon)
  addBox(rukoStrip1Group, 5.8, 8.15, 0.28, -50.9, SW_Y + 4.08, -147.3, whiteWallMat, true);
  for (const pz of [-154.6, -160.6, -166.6, -172.6]) {
    addBox(rukoStrip1Group, 8.5, 8.15, 0.28, -52.25, SW_Y + 4.08, pz, whiteWallMat, true);
  }

  // --- 1A. STAIRWAY + 1:1 PHOTO-DETAILED WALK-IN KEBAB MONSTER + L2 DIKONTRAKAN & NBA 2K24 (z = -147.2 .. -154.6, Photos 1-4!) ---
  const kebabMonster = buildKebabMonsterBuilding({ groundY: SW_Y });
  rukoStrip1Group.add(kebabMonster.group);

  // --- 1B. 1:1 PHOTO-DETAILED WALK-IN MIXUE (L1) + PAHLAWAN GADGET (L2) (z = -154.6 .. -160.6) ---
  const mixuePahlawan = buildMixuePahlawanGadgetBuilding({ groundY: SW_Y });
  rukoStrip1Group.add(mixuePahlawan.group);

  // --- 1C. 1:1 PHOTO-DETAILED WALK-IN HANNARA (L2) + GALERI PESTA / WEBSTATION (Mid) + SOTO PADANG UDA UJANG (L1) (z = -160.6 .. -166.6) ---
  const hannaraUdaUjang = buildHannaraUdaUjangBuilding({ groundY: SW_Y });
  rukoStrip1Group.add(hannaraUdaUjang.group);

  // --- 1D. 1:1 PHOTO-DETAILED ARAGON TRANSPORT (L1) + NUSA KAMERA (L2) + STACKED SIGN TOWER & WALKABLE GANG KECIL (z = -166.6 .. -174.6) ---
  const aragonNusa = buildAragonNusaKameraBuilding({ groundY: SW_Y });
  rukoStrip1Group.add(aragonNusa.group);

  group.add(rukoStrip1Group);

  // =========================================================================
  // SEGMENT 2: 1:1 PHOTO-DETAILED 4-STORY KABOBS PREMIUM KEBAB + REDDOORZ PLUS + BLUE NSP TOWER (z = -174.6 .. -194.6)
  // =========================================================================
  const kabobsRedDoorzGroup = new THREE.Group();
  kabobsRedDoorzGroup.name = 'DipatiUkurNorthKabobsRedDoorz';
  const kabobsRedDoorz = buildKabobsRedDoorzNspBuilding({ groundY: SW_Y });
  kabobsRedDoorzGroup.add(kabobsRedDoorz.group);
  group.add(kabobsRedDoorzGroup);

  // =========================================================================
  // SEGMENT 3: REZ HAIRCUT + LAUNDRYDAY + KUE PUKIS + DIPATI UKUR COMMERCIAL + HERITAGE HOUSE 90 + KIOS DU (z = -194.6 .. -253.8)
  // =========================================================================
  const rezHeritageKiosGroup = new THREE.Group();
  rezHeritageKiosGroup.name = 'DipatiUkurNorthRezHeritageKios';

  // Concrete apron strip along Rez/LaundryDay/Kue Pukis/Heritage 90/Kios DU (-194.6 .. -234.4, stops flush at Warmindo Betuah!)
  addBox(rezHeritageKiosGroup, 6.8, 0.12, 39.8, -50.6, SW_Y - 0.06, -214.5, concreteFloorMat);

  // --- 3A. 1:1 PHOTO-DETAILED WALK-IN REZ HAIRCUT (-194.6 .. -200.4) + LAUNDRYDAY (-200.4 .. -206.0) + KUE PUKIS (-206.0 .. -211.6) ---
  const rezHaircut = buildRezHaircutBuilding({ groundY: SW_Y });
  rezHeritageKiosGroup.add(rezHaircut.group);
  const laundryDay = buildLaundryDayBuilding({ groundY: SW_Y });
  rezHeritageKiosGroup.add(laundryDay.group);
  const kuePukis = buildKuePukisKotaBaruBuilding({ groundY: SW_Y });
  rezHeritageKiosGroup.add(kuePukis.group);

  // --- 3B & 3C SHIFTED +19.4m SOUTH (immediately North of Kue Pukis: Heritage House 90 [-211.6..-225.2] + Kios DU [-225.2..-234.4]) ---
  const heritageKiosShiftGroup = new THREE.Group();
  heritageKiosShiftGroup.position.z = 19.4;
  rezHeritageKiosGroup.add(heritageKiosShiftGroup);

  // --- 3B. VINTAGE BANDUNG HERITAGE HOUSE NO. 90 (world z = -211.6 .. -225.2, Photo 6) ---
  // Low weathered red-brick neighbor edge wall on South seam beside Kue Pukis
  addBox(heritageKiosShiftGroup, 6.4, 3.6, 0.32, -53.8, SW_Y + 1.8, -231.15, redBrickMat, true);
  // Set-back vintage cream residence (x = -51.6 .. -58.8) with recessed veranda, garage door '90' & slatted porch screen
  addBox(heritageKiosShiftGroup, 7.2, 3.35, 13.0, -55.2, SW_Y + 1.68, -237.8, creamWallMat, true);
  // Dark brown wooden garage door on South/left bay + yellow "90" plaque
  addBox(heritageKiosShiftGroup, 0.18, 2.45, 3.1, -51.62, SW_Y + 1.24, -233.6, darkWoodMat);
  const plaque90Mat = makeBannerMat(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 72px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('90', w / 2, 92);
  });
  addSignPlane(heritageKiosShiftGroup, 0.34, 0.34, -51.5, SW_Y + 2.38, -235.4, plaque90Mat);
  // Recessed dark slatted wooden porch screen on right/North half
  addBox(heritageKiosShiftGroup, 0.2, 2.25, 5.2, -51.65, SW_Y + 1.15, -240.6, darkWoodMat);
  addBox(heritageKiosShiftGroup, 0.14, 0.55, 5.2, -51.65, SW_Y + 2.58, -240.6, glassMat);
  // Authentic sloped weathered clay-terracotta genteng pitched roof (front & rear slopes + ridge cap!)
  const frontGenteng = addBox(heritageKiosShiftGroup, 4.9, 0.18, 13.5, -53.0, SW_Y + 4.25, -237.8, gentengRoofMat, true);
  frontGenteng.rotation.z = -0.44;
  const backGenteng = addBox(heritageKiosShiftGroup, 4.9, 0.18, 13.5, -57.2, SW_Y + 4.25, -237.8, gentengRoofMat);
  backGenteng.rotation.z = 0.44;
  addBox(heritageKiosShiftGroup, 0.34, 0.24, 13.6, -55.1, SW_Y + 5.28, -237.8, gentengRoofMat);
  // Black wrought-iron front fence on low mossy stone curb + graffiti-tagged black concrete gate pillar!
  addBox(heritageKiosShiftGroup, 0.32, 0.34, 9.6, -48.35, SW_Y + 0.17, -239.6, concreteFloorMat);
  addBox(heritageKiosShiftGroup, 0.1, 0.1, 13.4, -48.35, SW_Y + 1.25, -237.8, darkSteelMat);
  addBox(heritageKiosShiftGroup, 0.1, 0.1, 13.4, -48.35, SW_Y + 0.48, -237.8, darkSteelMat);
  for (let fz = -244.4; fz <= -231.2; fz += 0.34) {
    addBox(heritageKiosShiftGroup, 0.04, 1.15, 0.04, -48.35, SW_Y + 0.78, fz, darkSteelMat);
  }
  addBox(heritageKiosShiftGroup, 0.68, 1.52, 1.12, -48.35, SW_Y + 0.76, -235.5, graffitiPillarMat, true);
  // Lush overgrown Bandung garden bushes & tall wispy tree inside fence (Photo 6!)
  const bushSpecs: Array<[number, number, number, number]> = [
    [-49.5, 1.35, -237.4, 1.25],
    [-49.8, 0.95, -238.8, 0.92],
    [-49.2, 0.78, -240.4, 0.85],
    [-49.3, 0.82, -242.0, 0.9],
    [-49.1, 0.72, -243.4, 0.78],
  ];
  bushSpecs.forEach(([bx, by, bz, r], idx) => {
    const b = new THREE.Mesh(
      trackGeo(new THREE.DodecahedronGeometry(r, 1)),
      idx % 2 === 0 ? leafMidMat : leafDarkMat
    );
    b.position.set(bx, SW_Y + by, bz);
    b.scale.set(0.95, 0.85, 1.1);
    heritageKiosShiftGroup.add(b);
  });
  const yardTrunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 3.6, 8)), woodMat);
  yardTrunk.position.set(-50.1, SW_Y + 1.8, -242.6);
  heritageKiosShiftGroup.add(yardTrunk);
  const yardCrown = new THREE.Mesh(trackGeo(createTreeCrown(1.15)), treeFoliage(leafLightMat));
  yardCrown.position.set(-50.1, SW_Y + 3.6, -242.6);
  heritageKiosShiftGroup.add(yardCrown);

  // --- 3C. 1:1 PHOTO-DETAILED KIOS DU (CLAS MILD PURPLE DUO / BLUETEA DUO) + ALLEY INTO WARMINDO BETUAH (world z = -225.2 .. -234.4) ---
  const kiosDu = buildKiosDuBuilding({ groundY: SW_Y });
  rezHeritageKiosGroup.add(kiosDu.group);

  group.add(rezHeritageKiosGroup);

  // =========================================================================
  // SEGMENT 4: AKHBAR DIGITAL PRINTING NORTH OF WARMINDO BETUAH (world z = -244.8 .. -252.8)
  // =========================================================================
  const akhbarPrintingGroup = new THREE.Group();
  akhbarPrintingGroup.name = 'DipatiUkurNorthAkhbarPrinting';
  akhbarPrintingGroup.position.z = 19.4;

  addBox(akhbarPrintingGroup, 6.8, 0.12, 8.0, -50.6, SW_Y - 0.06, -268.2, concreteFloorMat);
  addBox(akhbarPrintingGroup, 6.4, 5.2, 7.9, -55.8, SW_Y + 2.6, -268.2, whiteWallMat);
  addBox(akhbarPrintingGroup, 11.4, 0.36, 8.0, -53.2, SW_Y + 5.38, -268.2, darkSteelMat);

  // 4A. Akhbar Digital Printing (-264.2 .. -272.2): white/green corrugated upper fascia + bright yellow banner + recessed glass print shop
  addBox(akhbarPrintingGroup, 0.18, 2.05, 7.95, -48.25, SW_Y + 4.18, -268.2, acpWhiteMat, true);
  addBox(akhbarPrintingGroup, 0.14, 3.1, 7.6, -50.4, SW_Y + 1.58, -268.2, glassMat);
  for (const mz of [-264.6, -266.8, -269.6, -271.8]) {
    addBox(akhbarPrintingGroup, 0.16, 3.12, 0.09, -50.35, SW_Y + 1.58, mz, acpWhiteMat);
  }
  addBox(akhbarPrintingGroup, 0.16, 0.11, 7.6, -50.35, SW_Y + 2.48, -268.2, acpWhiteMat);
  addBox(akhbarPrintingGroup, 0.16, 3.1, 7.6, -52.6, SW_Y + 1.58, -268.2, warmInteriorMat);
  addBox(akhbarPrintingGroup, 0.9, 0.92, 3.6, -51.6, SW_Y + 0.46, -268.2, whiteWallMat);
  addBox(akhbarPrintingGroup, 0.65, 1.35, 1.6, -51.9, SW_Y + 0.68, -265.4, acpGreyMat);
  addBox(akhbarPrintingGroup, 0.65, 1.35, 1.6, -51.9, SW_Y + 0.68, -270.8, acpGreyMat);
  addBox(akhbarPrintingGroup, 0.18, 0.6, 3.2, -52.45, SW_Y + 2.4, -268.2, warmGlowMat);
  const akhbarBannerMat = makeBannerMat(768, 224, (ctx, w, h) => {
    ctx.fillStyle = '#f3e34c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111827';
    ctx.font = '800 22px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('STICKER • ARTPAPER', 28, 52);
    ctx.fillText('NAMETAG • BUKU', 28, 86);
    ctx.fillText('KEYCHAIN', 28, 120);
    ctx.textAlign = 'right';
    ctx.fillText('X-BANNER • ROLL BANNER', w - 28, 52);
    ctx.fillText('HOLOGRAM • TUMBLER', w - 28, 86);
    ctx.fillText('PLAKAT', w - 28, 120);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'italic 900 72px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Akhbar', w / 2, 118);
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '800 26px Arial, sans-serif';
    ctx.fillText('DIGITAL PRINTING • WA 0812 1423 2144', w / 2, 178);
  });
  addBox(akhbarPrintingGroup, 0.22, 1.52, 7.8, -48.12, SW_Y + 3.45, -268.2, hannaraYellowMat, true);
  addSignPlane(akhbarPrintingGroup, 7.65, 1.44, -47.99, SW_Y + 3.45, -268.2, akhbarBannerMat);
  // Green corrugated top accent trim connecting cleanly into Dokter Gigi next door
  addBox(akhbarPrintingGroup, 0.2, 0.42, 7.95, -48.2, SW_Y + 5.02, -268.2, akhbarGreenCorrugMat);

  group.add(akhbarPrintingGroup);

  // =========================================================================
  // REALISTIC GLB VEHICLE SLOTS (White Aragon Toyota HiAce Van + 14 Parked Scooters!)
  // =========================================================================
  const carSlots: NorthToBetuahCarSlot[] = [];
  const vanRoot = new THREE.Group();
  vanRoot.position.set(-49.35, SW_Y + 0.02, -169.85);
  vanRoot.rotation.y = Math.PI / 2;
  const vanFb = new THREE.Group();
  const vanWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32, metalness: 0.28 }));
  addBox(vanFb, 1.82, 1.38, 4.5, 0, 0.96, 0, vanWhiteMat);
  vanRoot.add(vanFb);
  rukoStrip1Group.add(vanRoot);
  carSlots.push({
    carRoot: vanRoot,
    fallbackGroup: vanFb,
    variant: 'VAN',
    bodyHex: 0xf8fafc,
    targetLength: 4.9,
  });

  const bikeSlots: NorthToBetuahBikeSlot[] = [];
  const bikeHelmetShellGeo = trackGeo(new THREE.SphereGeometry(0.135, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.64));
  const bikeHelmetVisorGeo = trackGeo(
    new THREE.CylinderGeometry(0.138, 0.142, 0.068, 10, 1, true, -Math.PI * 0.42, Math.PI * 0.84)
  );
  const bikeHelmetVisorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.16, metalness: 0.55, side: THREE.DoubleSide })
  );
  const addBikeSlot = (
    parent: THREE.Group,
    x: number,
    z: number,
    rotY: number,
    variant: OpenSourceBikeVariant,
    bodyHex: number,
    leanZ: number,
    helmetHex?: number
  ) => {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(x, SW_Y + 0.02, z);
    bikeRoot.rotation.y = rotY;
    const fallbackGroup = new THREE.Group();
    const fbMat = trackMat(new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.42, metalness: 0.32 }));
    addBox(fallbackGroup, 0.42, 0.52, 1.45, 0, 0.54, 0, fbMat);
    bikeRoot.add(fallbackGroup);
    if (helmetHex !== undefined) {
      const hMat = trackMat(new THREE.MeshStandardMaterial({ color: helmetHex, roughness: 0.26, metalness: 0.18 }));
      const hGrp = new THREE.Group();
      hGrp.position.set(0.18, 1.08, 0.42);
      hGrp.rotation.set(0.16, 0.4, -0.2);
      const hShell = new THREE.Mesh(bikeHelmetShellGeo, hMat);
      const hVisor = new THREE.Mesh(bikeHelmetVisorGeo, bikeHelmetVisorMat);
      hVisor.position.y = -0.015;
      hGrp.add(hShell, hVisor);
      bikeRoot.add(hGrp);
    }
    parent.add(bikeRoot);
    bikeSlots.push({ bikeRoot, fallbackGroup, variant, bodyHex, leanZ });
  };

  // Scooters in front of Kebab Monster (flanking open monster-mouth doorway with glossy helmets!), Mixue & Soto Padang Uda Ujang
  addBikeSlot(rukoStrip1Group, -47.45, -149.1, -Math.PI / 2 + 0.34, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(rukoStrip1Group, -47.45, -153.2, -Math.PI / 2 + 0.22, 'MATIC', 0x18181b, 0.08, 0x18181b);
  addBikeSlot(rukoStrip1Group, -47.45, -153.95, -Math.PI / 2 + 0.16, 'SCOOPY_RETRO', 0x27272a, -0.07, 0x5c3a21);
  addBikeSlot(rukoStrip1Group, -47.45, -155.15, -Math.PI / 2 + 0.14, 'MAXI', 0x1e293b, -0.07);
  addBikeSlot(rukoStrip1Group, -47.45, -156.25, -Math.PI / 2 + 0.18, 'MATIC', 0x991b1b, 0.08, 0x3b82f6);
  addBikeSlot(rukoStrip1Group, -47.45, -160.35, -Math.PI / 2 - 0.12, 'SCOOPY_RETRO', 0x111827, -0.08, 0xfef08a);
  addBikeSlot(rukoStrip1Group, -47.55, -165.45, -Math.PI / 2 + 0.36, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(rukoStrip1Group, -50.65, -167.35, Math.PI / 2 - 0.14, 'STREET', 0xf1f5f9, 0.08);

  // Scooters in front of KABOBS Premium Kebab (flanking open central walk-in path z = -183.6 .. -181.8 clear!)
  addBikeSlot(kabobsRedDoorzGroup, -48.3, -178.7, -Math.PI / 2 + 0.22, 'MATIC', 0x18181b, 0.08);
  addBikeSlot(kabobsRedDoorzGroup, -48.2, -179.8, -Math.PI / 2 + 0.14, 'MATIC', 0x27272a, -0.07);
  addBikeSlot(kabobsRedDoorzGroup, -48.1, -180.9, -Math.PI / 2 + 0.1, 'SCOOPY_RETRO', 0xbfdbfe, -0.07, 0xfef3c7);
  addBikeSlot(kabobsRedDoorzGroup, -48.3, -185.2, -Math.PI / 2 - 0.15, 'MAXI', 0x1e293b, 0.08);
  addBikeSlot(kabobsRedDoorzGroup, -48.2, -186.4, -Math.PI / 2 + 0.12, 'STREET', 0x991b1b, -0.08);

  // Scooters in front of REZ Haircut & Shaves + LaundryDay (clear of REZ green bench)
  addBikeSlot(rezHeritageKiosGroup, -47.65, -195.95, -Math.PI / 2 + 0.32, 'MATIC', 0x18181b, 0.08, 0x1e463a);
  addBikeSlot(rezHeritageKiosGroup, -47.72, -197.05, -Math.PI / 2 + 0.16, 'SCOOPY_RETRO', 0xf8fafc, -0.07);
  addBikeSlot(rezHeritageKiosGroup, -48.45, -201.35, -Math.PI / 2 + 0.14, 'MATIC', 0x1e2024, 0.08);

  // Scooters in front of Akhbar Printing (Photo 8 right)
  addBikeSlot(akhbarPrintingGroup, -47.55, -266.2, -Math.PI / 2 + 0.16, 'MATIC', 0x1d4ed8, 0.08);
  addBikeSlot(akhbarPrintingGroup, -47.55, -270.4, -Math.PI / 2 - 0.1, 'MAXI', 0x18181b, -0.07);

  const cullZones: NorthToBetuahCullZone[] = [
    { group: rukoStrip1Group, minZ: -175.5, maxZ: -147.0, name: 'DipatiUkurNorthRukoStrip1' },
    { group: kabobsRedDoorzGroup, minZ: -195.5, maxZ: -174.0, name: 'DipatiUkurNorthKabobsRedDoorz' },
    { group: rezHeritageKiosGroup, minZ: -235.0, maxZ: -194.0, name: 'DipatiUkurNorthRezHeritageKios' },
    { group: akhbarPrintingGroup, minZ: -253.5, maxZ: -244.5, name: 'DipatiUkurNorthAkhbarPrinting' },
  ];

  const dispose = () => {
    kebabMonster.dispose();
    mixuePahlawan.dispose();
    hannaraUdaUjang.dispose();
    aragonNusa.dispose();
    kabobsRedDoorz.dispose();
    rezHaircut.dispose();
    laundryDay.dispose();
    kuePukis.dispose();
    kiosDu.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, carSlots, bikeSlots, cullZones, dispose };
}
