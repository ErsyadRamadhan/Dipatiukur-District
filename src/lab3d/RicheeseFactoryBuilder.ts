import { createBranchSpray, treeFoliage } from './TreeAssets';
import * as THREE from 'three';
import type { StreetSurfaceDetail } from './DagoSurfaceDetail';
import { loadDuBuilding } from './loadDuBuilding';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface RicheeseCarSlot {
  carRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceCarVariant;
  bodyHex: number;
  targetLength: number;
}

export interface RicheeseBikeSlot {
  bikeRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceBikeVariant;
  bodyHex: number;
  leanZ: number;
}

export interface RicheeseFactoryOptions {
  groundY: number;
  loadExternalModels?: boolean;
  streetDetail?: StreetSurfaceDetail;
}

export interface RicheeseFactoryHandle {
  group: THREE.Group;
  assetsReady: Promise<void>;
  carSlots: RicheeseCarSlot[];
  bikeSlots: RicheeseBikeSlot[];
  dispose: () => void;
  signAtlasOverflow: boolean;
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

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  repeat = false
): THREE.CanvasTexture {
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

function createPavingBlockTexture(): THREE.CanvasTexture | null {
  const res = makeCanvas(512, 512);
  if (!res) return null;
  const { canvas, ctx } = res;

  ctx.fillStyle = '#aba69c';
  ctx.fillRect(0, 0, 512, 512);

  // Realistic interlocking light-grey Bandung conblock paving
  const blockW = 32;
  const blockH = 16;
  for (let row = 0; row < 512 / blockH; row += 1) {
    const offsetX = (row % 2) * (blockW * 0.5);
    for (let col = -1; col <= 512 / blockW; col += 1) {
      const bx = col * blockW + offsetX;
      const by = row * blockH;
      const shade = 162 + (((row * 29 + col * 43) & 15) - 7) * 2;
      ctx.fillStyle = `rgb(${shade + 3}, ${shade}, ${shade - 5})`;
      ctx.fillRect(bx + 1, by + 1, blockW - 2, blockH - 2);
      ctx.strokeStyle = 'rgba(72, 68, 62, 0.36)';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(bx + 0.5, by + 0.5, blockW - 1, blockH - 1);
    }
  }
  return configureTexture(canvas, 4, 8, true);
}

function createBandungStripedSidewalkTexture(): THREE.CanvasTexture | null {
  const res = makeCanvas(512, 512);
  if (!res) return null;
  const { canvas, ctx } = res;

  // Iconic Bandung Jl. Dipati Ukur / Jl. Raden Patah alternating terracotta-red & light-grey granite stripes
  const stripeW = 64;
  for (let i = 0; i < 8; i += 1) {
    const isRed = i % 2 === 1;
    ctx.fillStyle = isRed ? '#9a7a74' : '#b8b5ae';
    ctx.fillRect(i * stripeW, 0, stripeW, 512);

    // Granite stone tile joints along each stripe
    for (let y = 0; y < 512; y += 64) {
      const delta = (((i * 17 + y * 3) & 7) - 3) * 3;
      ctx.fillStyle = isRed
        ? `rgb(${150 + delta}, ${118 + delta}, ${112 + delta})`
        : `rgb(${182 + delta}, ${179 + delta}, ${172 + delta})`;
      ctx.fillRect(i * stripeW + 2, y + 2, stripeW - 4, 60);
    }
    ctx.strokeStyle = 'rgba(55, 52, 48, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(i * stripeW, 0, stripeW, 512);
  }
  // Subtle yellow tactile paving strip along inner edge
  ctx.fillStyle = '#c2a655';
  ctx.fillRect(0, 0, 512, 22);
  return configureTexture(canvas, 2, 4, true);
}

export function buildRicheeseFactoryBuilding(
  options: RicheeseFactoryOptions
): RicheeseFactoryHandle {
  const SW_Y = options.groundY;
  const group = new THREE.Group();
  group.name = 'DipatiUkurRicheeseFactory';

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

  const pavingTex = trackTex(createPavingBlockTexture());
  const pavingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(pavingTex ? { map: pavingTex } : {}),
      roughness: 0.9,
    })
  );
  const sidewalkTex = trackTex(createBandungStripedSidewalkTexture());
  const bandungSidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(sidewalkTex ? { map: sidewalkTex } : {}),
      roughness: 0.88,
    })
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.42, metalness: 0.48 })
  );
  const concreteSmoothMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8f949b, roughness: 0.82 })
  );
  const concreteLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc9c4b8, roughness: 0.84 })
  );
  const glassCurtainMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.26,
      transparent: true,
      opacity: 0.48,
    })
  );
  const goldYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.3, metalness: 0.5 })
  );
  const chromeSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdce3ec, roughness: 0.2, metalness: 0.84 })
  );
  const terracottaMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa8412b, roughness: 0.76 })
  );
  const safetyOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42 })
  );
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x45372b, roughness: 0.94 })
  );
  const foliageMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.84 })
  );
  const greenBinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x16803c, roughness: 0.52 })
  );
  const bluePoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.46, metalness: 0.28 })
  );

  // Only the removable street furniture uses the sign atlas. The building
  // carries its own colour, glass, menus and raised lettering in the GLB.
  const signAtlas = createSignAtlas(1024, 512);
  const parkingInTile = signAtlas.addTile(128, 192, (ctx, w, h) => {
    ctx.fillStyle = '#14171c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(18, 16, w - 36, 44);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'italic 900 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Richeese', w * 0.5, 43);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('PARKING', w * 0.5, 92);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillText('IN', w * 0.5, 128);
    // Bold right arrow
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(26, 152, 54, 9);
    ctx.beginPath();
    ctx.moveTo(78, 142);
    ctx.lineTo(104, 156.5);
    ctx.lineTo(78, 171);
    ctx.closePath();
    ctx.fill();
  });

  // Black-and-red "PARKING OUT ->" pylon sign (Photos 5, 6, 7)
  const parkingOutTile = signAtlas.addTile(128, 192, (ctx, w, h) => {
    ctx.fillStyle = '#14171c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(18, 16, w - 36, 44);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'italic 900 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Richeese', w * 0.5, 43);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('PARKING', w * 0.5, 92);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.fillText('OUT', w * 0.5, 128);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(26, 152, 54, 9);
    ctx.beginPath();
    ctx.moveTo(78, 142);
    ctx.lineTo(104, 156.5);
    ctx.lineTo(78, 171);
    ctx.closePath();
    ctx.fill();
  });

  // Vertical "PRIA PUNYA SELERA" blue-pole street banner (Photos 1, 2, 3)
  const priaBannerTile = signAtlas.addTile(128, 192, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.5, '#0f172a');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Red-and-blue chevron accent
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(14, 72);
    ctx.lineTo(w * 0.5, 36);
    ctx.lineTo(w - 14, 72);
    ctx.lineTo(w * 0.5, 134);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('International', w * 0.5, 22);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.fillText('PRIA', w * 0.5, 72);
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillText('PUNYA', w * 0.5, 94);
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.fillText('SELERA', w * 0.5, 114);

    // Health warning strip at bottom
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(8, h - 32, w - 16, 24);
    ctx.fillStyle = '#111827';
    ctx.fillRect(42, h - 28, w - 54, 16);
  });

  // "BATAGOR SASKIA" pushcart signage (Photos 2 & 3)
  const batagorTile = signAtlas.addTile(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#ea580c';
    ctx.font = '900 38px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BATAGOR', w * 0.5, 52);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(36, 68, w - 72, 42);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 68, w - 72, 42);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.fillText('SASKIA', w * 0.5, 99);
  });

  // Counterweighted boom barrier black-and-yellow/white hazard stripes (Photos 5 & 6)
  const boomStripeTile = signAtlas.addTile(384, 48, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    const bandW = 48;
    for (let i = 0; i < w / bandW; i += 1) {
      if (i % 2 === 0) {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(i * bandW, 0, bandW, h);
        // Yellow reflective stripe inside dark band
        ctx.fillStyle = '#facc15';
        ctx.fillRect(i * bandW + 10, 8, bandW - 20, h - 16);
      }
    }
  });

  signAtlas.finalize();

  const addAtlasSign = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    tile: SignAtlasTile,
    x: number,
    y: number,
    z: number,
    rotY = 0
  ): THREE.Mesh => {
    const mesh = signAtlas.createSignMesh(w, h, tile, trackGeo);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  // Keep the original DU frontage. The side elevation extends 17.5 m
  // along Raden Patah to x = -2.15. All z values here precede the -4.2 m shift.
  addBox(group, 10.6, 0.12, 20, -24.5, SW_Y - 0.06, -131, pavingMat);
  addBox(group, 17.05, 0.12, 2.6, -10.675, SW_Y - 0.06, -122.3, pavingMat);
  addBox(group, 2.5, 0.04, 15.2, -28.85, SW_Y + 0.015, -128.6, bandungSidewalkMat);
  addBox(group, 10.3, 0.04, 1.45, -22.45, SW_Y + 0.015, -121.15, bandungSidewalkMat);
  addBox(group, 24.35, 2.35, 0.24, -14.325, SW_Y + 1.175, -140.95, concreteSmoothMat, true);
  addBox(group, 27.65, 0.14, 0.22, -15.975, SW_Y + 0.07, -121.02, concreteSmoothMat);
  addBox(group, 0.26, 2.65, 2.75, -2.28, SW_Y + 1.325, -122.32, concreteSmoothMat, true);

  // scripts/build-richeese.py places the origin on the left edge of the
  // frontage. Rotate the +Z glass doors towards DU and the return towards +Z.
  const building = new THREE.Group();
  building.name = 'RicheeseFactoryDU';
  building.position.set(-19.65, SW_Y, -140.6);
  building.rotation.y = -Math.PI / 2;
  group.add(building);

  // Named meshes stay out of static batches so the shell can be replaced
  // atomically even if loading finishes after the street has been frozen.
  addBox(building, 17, 7.95, 17.5, 8.5, 3.975, -8.75, concreteSmoothMat, true).name = 'RF-Shell';
  addBox(building, 6.43, 3.94, 5.4, 13.805, 5.71, -2.61, barkMat).name = 'RF-Corner';
  addBox(building, 5.28, 6.86, 0.08, 6.45, 3.75, 0.025, darkSteelMat).name = 'RF-Entry';

  let disposed = false;
  const assetsReady = options.loadExternalModels
    ? loadDuBuilding(building, 'Richeese-Factory-DU.glb?chef', {
        disposed: () => disposed, trackGeo, trackMat, trackTex, streetDetail: options.streetDetail,
      }).catch((error) => console.warn('Richeese Factory DU GLB', error))
    : Promise.resolve();

  // Keep the service area against the east boundary, clear of the side entrance.
  addBox(group, 0.95, 0.88, 0.72, -3.0, SW_Y + 0.56, -122.45, greenBinMat, true);
  addBox(group, 1.02, 0.12, 0.78, -3.0, SW_Y + 1.04, -122.45, goldYellowMat);
  for (const [wx, wz] of [
    [-3.33, -122.72],
    [-2.67, -122.72],
    [-3.33, -122.18],
    [-2.67, -122.18],
  ] as const) {
    const wh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12)), darkSteelMat);
    wh.rotation.x = Math.PI / 2;
    wh.position.set(wx, SW_Y + 0.11, wz);
    group.add(wh);
  }

  // Black-and-red "PARKING OUT ->" upright pylon sign at South-East exit (Photos 5, 6, 7)
  addBox(group, 0.52, 1.18, 0.14, -3.5, SW_Y + 0.59, -121.38, darkSteelMat, true);
  addAtlasSign(group, 0.48, 1.1, parkingOutTile, -3.5, SW_Y + 0.6, -121.3, 0);
  addAtlasSign(group, 0.48, 1.1, parkingOutTile, -3.5, SW_Y + 0.6, -121.46, Math.PI);

  // Neighboring Bandung house pitched terracotta clay roof peeking above East rear wall (Photo 7!)
  const neighborGroup = new THREE.Group();
  neighborGroup.name = 'NeighborBandungHouseRoof';
  neighborGroup.position.set(-1.6, SW_Y, -125.4);
  addBox(neighborGroup, 1.2, 2.2, 3.6, 0.15, 4.1, 0, concreteLightMat);
  // Dark wood multi-pane house window on South gable
  addBox(neighborGroup, 0.92, 0.78, 0.08, 0.1, 4.15, 1.82, barkMat);
  addBox(neighborGroup, 0.82, 0.68, 0.09, 0.1, 4.15, 1.83, glassCurtainMat);
  // Pitched terracotta clay roof (angled prism)
  const roofGeo = trackGeo(new THREE.ConeGeometry(2.85, 1.85, 4));
  const roofMesh = new THREE.Mesh(roofGeo, terracottaMat);
  roofMesh.position.set(0.15, 6.08, 0);
  roofMesh.rotation.y = Math.PI / 4;
  roofMesh.scale.set(0.75, 1, 1.05);
  neighborGroup.add(roofMesh);
  group.add(neighborGroup);

  // =========================================================================
  // 6. FORECOURT STREETSCAPE: PARKING IN, BOOM BARRIER, BOLLARDS, HYDRANT,
  //    BILLBOARD PIER, PRIA PUNYA SELERA BANNER, BATAGOR SASKIA CART & ANGSANA TREES
  // =========================================================================
  // 6A. Black-and-red "PARKING IN ->" upright sign stand on West forecourt (matches labLayout collider!)
  addBox(group, 0.14, 1.18, 0.48, -28.65, SW_Y + 0.59, -137.45, darkSteelMat, true);
  addAtlasSign(group, 0.44, 1.1, parkingInTile, -28.73, SW_Y + 0.6, -137.45, -Math.PI / 2);
  addAtlasSign(group, 0.44, 1.1, parkingInTile, -28.57, SW_Y + 0.6, -137.45, Math.PI / 2);

  // 6B. Slanted black-and-yellow striped counterweighted boom barrier gate on Jl. Raden Patah corner (Photos 5 & 6)
  const boomGroup = new THREE.Group();
  boomGroup.name = 'RadenPatahBoomBarrier';
  boomGroup.position.set(-20.45, SW_Y, -120.92);
  // Twin vertical steel pivot posts
  addBox(boomGroup, 0.09, 1.18, 0.09, -0.14, 0.59, 0, darkSteelMat, true);
  addBox(boomGroup, 0.09, 1.18, 0.09, 0.14, 0.59, 0, darkSteelMat, true);
  // Tilted boom arm (raised at ~42 deg like Photos 5 & 6!) + counterweight box
  const armPivot = new THREE.Group();
  armPivot.position.set(0, 0.92, 0);
  armPivot.rotation.z = 0.74;
  addBox(armPivot, 4.1, 0.11, 0.09, 1.55, 0, 0, darkSteelMat, true);
  addAtlasSign(armPivot, 3.8, 0.11, boomStripeTile, 1.65, 0, 0.052, 0);
  addAtlasSign(armPivot, 3.8, 0.11, boomStripeTile, 1.65, 0, -0.052, Math.PI);
  // Heavy counterweight concrete/steel box on tail end
  addBox(armPivot, 0.68, 0.42, 0.46, -0.68, -0.04, 0, concreteSmoothMat, true);
  boomGroup.add(armPivot);
  // Small wooden street table/bench beside boom barrier (Photos 5 & 6)
  addBox(boomGroup, 1.45, 0.07, 0.62, -1.55, 0.58, -0.15, barkMat, true);
  for (const [lx, lz] of [
    [-2.15, -0.38],
    [-0.95, -0.38],
    [-2.15, 0.08],
    [-0.95, 0.08],
  ] as const) {
    addBox(boomGroup, 0.06, 0.56, 0.06, lx, 0.28, lz, barkMat);
  }
  group.add(boomGroup);

  // 6C. Smooth grey granite sphere bollards (paired on West curb + corner + boom barrier, Photos 1, 2, 3, 6)
  const sphereGeo = trackGeo(new THREE.SphereGeometry(0.31, 20, 14));
  const bollardCoords: Array<[number, number]> = [
    [-29.9, -135.75],
    [-29.9, -134.95],
    [-29.45, -126.95],
    [-22.55, -120.82],
  ];
  for (const [bx, bz] of bollardCoords) {
    const sph = new THREE.Mesh(sphereGeo, concreteSmoothMat);
    sph.position.set(bx, SW_Y + 0.29, bz);
    sph.castShadow = true;
    sph.receiveShadow = true;
    group.add(sph);
  }

  // 6D. Yellow fire hydrant at SW corner sidewalk (Photos 3 & 4)
  const hydrantGroup = new THREE.Group();
  hydrantGroup.position.set(-28.45, SW_Y, -124.75);
  const hydBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.62, 14)), goldYellowMat);
  hydBody.position.y = 0.31;
  const hydCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.115, 12, 8)), goldYellowMat);
  hydCap.position.y = 0.62;
  const hydNoz = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.32, 10)), goldYellowMat);
  hydNoz.rotation.z = Math.PI / 2;
  hydNoz.position.y = 0.44;
  hydrantGroup.add(hydBody, hydCap, hydNoz);
  group.add(hydrantGroup);

  // The existing inDrive gantry supplies the concrete billboard pier.

  // 6F. Blue pole with "PRIA PUNYA SELERA" vertical banner (Photos 1, 2, 3)
  const poleMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.085, 6.4, 12)), bluePoleMat);
  poleMesh.position.set(-29.35, SW_Y + 3.2, -127.65);
  poleMesh.castShadow = true;
  group.add(poleMesh);
  addBox(group, 0.08, 2.05, 1.08, -29.35, SW_Y + 4.95, -127.65, darkSteelMat);
  addAtlasSign(group, 1.02, 1.96, priaBannerTile, -29.4, SW_Y + 4.95, -127.65, -Math.PI / 2);
  addAtlasSign(group, 1.02, 1.96, priaBannerTile, -29.3, SW_Y + 4.95, -127.65, Math.PI / 2);

  // 6G. "BATAGOR SASKIA" silver/glass street pushcart w/ green LPG canister & upright wheels (Photos 2 & 3)
  const cartGroup = new THREE.Group();
  cartGroup.name = 'BatagorSaskiaPushcart';
  cartGroup.position.set(-29.55, SW_Y, -123.65);
  cartGroup.rotation.y = 0.24;
  // Brushed silver lower metal cabinet
  addBox(cartGroup, 1.48, 0.78, 0.72, 0, 0.68, 0, chromeSteelMat, true);
  // Upper glass display vitrine + slim steel corner posts
  addBox(cartGroup, 1.42, 0.72, 0.66, 0, 1.43, 0, glassCurtainMat);
  for (const [px, pz] of [
    [-0.71, -0.33],
    [0.71, -0.33],
    [-0.71, 0.33],
    [0.71, 0.33],
  ] as const) {
    addBox(cartGroup, 0.04, 0.76, 0.04, px, 1.43, pz, chromeSteelMat);
  }
  // Slanted metal pushcart roof canopy
  const cartRoof = addBox(cartGroup, 1.66, 0.05, 0.88, 0, 1.84, 0, chromeSteelMat, true);
  cartRoof.rotation.x = 0.06;
  // Front & back "BATAGOR SASKIA" signs
  addAtlasSign(cartGroup, 1.24, 0.62, batagorTile, 0, 0.7, 0.37, 0);
  addAtlasSign(cartGroup, 1.24, 0.62, batagorTile, 0, 0.7, -0.37, Math.PI);
  // Green 3kg LPG canister resting on side rack
  const lpgBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.3, 14)), greenBinMat);
  lpgBody.position.set(-0.92, 0.42, 0.04);
  const lpgCollar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.09, 0.08, 12)), greenBinMat);
  lpgCollar.position.set(-0.92, 0.6, 0.04);
  cartGroup.add(lpgBody, lpgCollar);
  // Upright spoked wheels (rotation.x = Math.PI / 2 aligns axle along Z so wheel stands upright!)
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 20));
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 16));
  for (const wz of [-0.41, 0.41]) {
    const tire = new THREE.Mesh(wheelGeo, darkSteelMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(0.34, 0.28, wz);
    const hub = new THREE.Mesh(hubGeo, chromeSteelMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(0.34, 0.28, wz);
    cartGroup.add(tire, hub);
  }
  // Rear support legs
  for (const lz of [-0.28, 0.28]) {
    addBox(cartGroup, 0.05, 0.32, 0.05, -0.62, 0.16, lz, darkSteelMat);
  }
  group.add(cartGroup);

  // 6H. 2 Massive Staghorn-Fern Angsana Shade Trees in Raised Curbed Lili-Paris Beds (Photos 1, 2, 4, 5, 6)
  const addAngsanaTree = (tx: number, tz: number, bedW: number, bedD: number, height: number, withStaghorn: boolean) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, SW_Y, tz);
    // Raised curbed planter bed + dense lili-paris foliage groundcover
    addBox(tGroup, bedW, 0.22, bedD, 0, 0.11, 0, concreteSmoothMat);
    addBox(tGroup, bedW - 0.18, 0.18, bedD - 0.18, 0, 0.24, 0, foliageMat);
    // Furrowed Angsana main trunk + Y-fork branches
    const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.42, height * 0.62, 12)), barkMat);
    trunk.position.y = height * 0.31;
    trunk.castShadow = true;
    tGroup.add(trunk);

    for (const [bx, bz, rotZ, rotX] of [
      [-0.55, -0.3, 0.36, -0.18],
      [0.58, 0.25, -0.34, 0.2],
      [0.12, -0.5, -0.12, -0.35],
    ] as const) {
      const br = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.2, 2.8, 8)), barkMat);
      br.position.set(bx, height * 0.62, bz);
      br.rotation.set(rotX, 0, rotZ);
      tGroup.add(br);
    }

    // Epiphytic staghorn-fern (tanduk rusa) fronds clinging to trunk (Photos 1 & 2!)
    if (withStaghorn) {
      const fernNest = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 10, 8)), barkMat);
      fernNest.position.set(-0.34, 2.65, 0.18);
      tGroup.add(fernNest);
      for (const ang of [-0.55, -0.15, 0.25, 0.65]) {
        const frond = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.85, 0.04)), foliageMat);
        frond.position.set(-0.46 + Math.sin(ang) * 0.16, 2.35, 0.22 + Math.cos(ang) * 0.18);
        frond.rotation.set(0.45, ang, 0.32);
        tGroup.add(frond);
      }
    }

    // Lush spreading tropical canopy puffs high overhead (keeps building signs unobstructed!)
    const crownClusters: Array<[number, number, number, number]> = [
      [0, height * 0.86, 0, 2.15],
      [-1.35, height * 0.78, -0.75, 1.55],
      [1.35, height * 0.8, 0.65, 1.6],
      [0.35, height * 0.92, -1.15, 1.45],
      [-0.65, height * 0.84, 1.2, 1.4],
    ];
    for (const [cx, cy, cz, cr] of crownClusters) {
      const puff = new THREE.Mesh(trackGeo(createBranchSpray(2 * cr)), treeFoliage(foliageMat));
      puff.position.set(cx, cy, cz);
      puff.scale.set(1.12, 0.72, 1.08);
      tGroup.add(puff);
    }
    group.add(tGroup);
  };

  addAngsanaTree(-29.2, -138.85, 1.55, 2.1, 8.8, true);
  addAngsanaTree(-28.45, -129.1, 1.6, 2.95, 9.2, true);
  // The street corridor supplies the trees along the Raden Patah elevation.

  // 6I. Bright orange safety traffic cones with white reflective collars (Photos 1–7)
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.13, 0.66, 14));
  const coneBandGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.082, 0.12, 14));
  const coneCoords: Array<[number, number]> = [
    [-21.2, -132.25],
    [-25.15, -123.25],
    [-24.55, -123.1],
    [-3.0, -121.32],
    [-2.63, -121.42],
  ];
  for (const [cx, cz] of coneCoords) {
    addBox(group, 0.32, 0.04, 0.32, cx, SW_Y + 0.02, cz, safetyOrangeMat);
    const body = new THREE.Mesh(coneGeo, safetyOrangeMat);
    body.position.set(cx, SW_Y + 0.37, cz);
    const band = new THREE.Mesh(coneBandGeo, concreteLightMat);
    band.position.set(cx, SW_Y + 0.45, cz);
    group.add(body, band);
  }

  // =========================================================================
  // 7. REALISTIC GLB VEHICLE SLOTS (ZERO EXTRA FALLBACK MATERIALS!)
  // =========================================================================
  const carSlots: RicheeseCarSlot[] = [];
  const carSpecs: Array<{
    x: number;
    z: number;
    rotY: number;
    variant: OpenSourceCarVariant;
    bodyHex: number;
    targetLength: number;
    fbMat: THREE.Material;
  }> = [
    { x: -24.4, z: -139.2, rotY: Math.PI / 2 - 0.04, variant: 'MPV', bodyHex: 0xf1f5f9, targetLength: 4.35, fbMat: concreteLightMat },
    { x: -24.5, z: -136.4, rotY: Math.PI / 2 + 0.03, variant: 'HATCHBACK', bodyHex: 0x9a9c9d, targetLength: 3.95, fbMat: concreteSmoothMat },
    { x: -24.3, z: -133.5, rotY: Math.PI / 2 - 0.05, variant: 'SEDAN', bodyHex: 0x192132, targetLength: 4.4, fbMat: darkSteelMat },
  ];
  for (const cs of carSpecs) {
    const carRoot = new THREE.Group();
    carRoot.position.set(cs.x, SW_Y + 0.02, cs.z);
    carRoot.rotation.y = cs.rotY;
    const fallbackGroup = new THREE.Group();
    addBox(fallbackGroup, 1.72, 0.62, cs.targetLength * 0.9, 0, 0.56, 0, cs.fbMat);
    addBox(fallbackGroup, 1.5, 0.54, cs.targetLength * 0.5, 0, 1.12, -0.14, cs.fbMat);
    carRoot.add(fallbackGroup);
    group.add(carRoot);
    carSlots.push({
      carRoot,
      fallbackGroup,
      variant: cs.variant,
      bodyHex: cs.bodyHex,
      targetLength: cs.targetLength,
    });
  }

  // CRITICAL: Every bikeSlot.bikeRoot MUST be a direct child of `group` for RicheeseBikesBatch!
  const bikeSlots: RicheeseBikeSlot[] = [];
  const bikeSpecs: Array<{
    x: number;
    z: number;
    rotY: number;
    variant: OpenSourceBikeVariant;
    bodyHex: number;
    leanZ: number;
    fbMat: THREE.Material;
  }> = [
    { x: -21.85, z: -131.35, rotY: -Math.PI / 2 + 0.25, variant: 'MATIC', bodyHex: 0x18181b, leanZ: 0.08, fbMat: darkSteelMat },
    { x: -21.65, z: -129.35, rotY: -Math.PI / 2 + 0.12, variant: 'MAXI', bodyHex: 0x1e293b, leanZ: -0.07, fbMat: darkSteelMat },
    { x: -21.65, z: -128.35, rotY: -Math.PI / 2 - 0.08, variant: 'SCOOPY_RETRO', bodyHex: 0x991b1b, leanZ: 0.08, fbMat: terracottaMat },
    { x: -19.8, z: -123.15, rotY: -Math.PI / 2 - 0.14, variant: 'MATIC', bodyHex: 0x111827, leanZ: -0.07, fbMat: darkSteelMat },
    { x: -18.5, z: -122.45, rotY: Math.PI / 2 + 0.12, variant: 'STREET', bodyHex: 0x1d4ed8, leanZ: 0.08, fbMat: bluePoleMat },
    { x: -15.25, z: -122.34, rotY: Math.PI + 0.14, variant: 'MATIC', bodyHex: 0x18181b, leanZ: 0.07, fbMat: darkSteelMat },
  ];
  for (const bs of bikeSpecs) {
    const bikeRoot = new THREE.Group();
    bikeRoot.position.set(bs.x, SW_Y + 0.02, bs.z);
    bikeRoot.rotation.y = bs.rotY;
    const fallbackGroup = new THREE.Group();
    addBox(fallbackGroup, 0.42, 0.52, 1.45, 0, 0.54, 0, bs.fbMat);
    bikeRoot.add(fallbackGroup);
    group.add(bikeRoot);
    bikeSlots.push({
      bikeRoot,
      fallbackGroup,
      variant: bs.variant,
      bodyHex: bs.bodyHex,
      leanZ: bs.leanZ,
    });
  }

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    signAtlas.dispose();
  };

  return {
    group,
    assetsReady,
    carSlots,
    bikeSlots,
    dispose,
    signAtlasOverflow: signAtlas.hasOverflowed(),
  };
}
