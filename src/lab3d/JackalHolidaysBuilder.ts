import * as THREE from 'three';
import type { StreetSurfaceDetail } from './DagoSurfaceDetail';
import { JACKAL } from './jackalLayout';
import { loadDuBuilding } from './loadDuBuilding';
import { createBotanicalLeafClusterTexture } from './CourtyardVisualAssets';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface JackalHolidaysOptions {
  groundY: number;
  loadExternalModels?: boolean;
  streetDetail?: StreetSurfaceDetail;
  renderer?: THREE.WebGLRenderer;
}

export interface JackalHolidaysResult {
  group: THREE.Group;
  assetsReady: Promise<void>;
  dispose: () => void;
  signAtlasOverflow: boolean;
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
  const signAtlas = createSignAtlas(1024, 1024, 6);

  const concretePlasterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa7adb3,
      roughness: 0.88,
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

      ctx.beginPath();
      ctx.ellipse(64, 43, 37, 29, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#49bcf2';
      ctx.fill();
      ctx.strokeStyle = '#155295';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(64, 43, 18, 29, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffdfa2';
      ctx.fillRect(25, 36, 78, 16);
      ctx.fillStyle = '#67301b';
      ctx.font = 'italic bold 11px Georgia';
      ctx.textAlign = 'center';
      ctx.fillText('Jackal Holidays', 64, 47, 73);
      ctx.fillStyle = '#84bd38';
      ctx.fillRect(0, 78, w, 18);

      // Vertical traveloka wordmark
      ctx.save();
      ctx.translate(w * 0.5, h * 0.69);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('traveloka', 0, 8, 136);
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

  // =========================================================================
  // 3. ROOT GROUP & MAIN SUBGROUP ('DipatiUkurBlueCommercialBuilding')
  // =========================================================================
  const rootGroup = new THREE.Group();
  rootGroup.name = 'JackalHolidaysComplex';
  rootGroup.position.set(0, groundY, 0);

  const mainBldgGroup = new THREE.Group();
  mainBldgGroup.name = 'DipatiUkurBlueCommercialBuilding';
  rootGroup.add(mainBldgGroup);

  // The DU doors face west. The long return runs east along Raden Patah.
  // Named temporary meshes stay outside the permanent street batches.
  const building = new THREE.Group();
  building.name = 'JackalTerminal';
  building.position.set(JACKAL.front, 0, JACKAL.north);
  building.rotation.y = -Math.PI / 2;
  mainBldgGroup.add(building);
  addBox(building, 16.7, 7.97, 29.6, 8.35, 9.305, -14.8, vanWhiteMat, true, 'JH-Shell');
  addBox(building, 16.7, 0.33, 29.8, 8.35, 5.46, -14.8, accentBlueMat, false, 'JH-Trim');
  addBox(building, 19.7, 1.15, 29.6, 6.85, 0.575, -14.8, concretePlasterMat, false, 'JH-Apron');
  addBox(building, 10.4, 4.18, 22.48, 11.45, 3.24, -18.15, darkSteelMat, false, 'JH-Office');
  const assetsReady = options.loadExternalModels
    ? loadDuBuilding(building, 'Jackal-Holidays-DU.glb', {
        disposed: () => disposed, trackGeo, trackMat, trackTex, streetDetail: options.streetDetail,
      }).catch((error) => console.warn('Jackal Holidays DU GLB', error))
    : Promise.resolve();

  // Green "JL. RADEN PATAH" street sign on slim post beside the cutout letters (Photo 5)
  addBox(mainBldgGroup, 0.05, 2.85, 0.05, -20.5, 1.425, -111.65, galvSilverMat);
  const rpSignMesh = signAtlas.createSignMesh(1.35, 0.34, radenPatahSignTile, trackGeo);
  rpSignMesh.position.set(-20.5, 2.68, -111.68);
  rpSignMesh.rotation.y = Math.PI;
  mainBldgGroup.add(rpSignMesh);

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
  addBox(mainBldgGroup, 0.24, 2.45, 0.72, -28.25, 1.225, -102.98, accentBlueMat, true);
  const travArchCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14)),
    accentBlueMat
  );
  travArchCap.rotation.z = Math.PI / 2;
  travArchCap.position.set(-28.25, 2.45, -102.98);
  mainBldgGroup.add(travArchCap);
  const travFront = signAtlas.createSignMesh(0.66, 2.35, travelokaTile, trackGeo);
  travFront.position.set(-28.39, 1.32, -102.98);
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
  addPklCart(-29.0, -103.32, Math.PI / 2, vanWhiteMat, accentRedMat, kpapsTile, { mini: true });
  addPklCart(-28.95, -105.06, Math.PI / 2, galvSilverMat, galvSilverMat, sempolTile, { umbrella: true });
  addPklCart(-28.95, -107.68, Math.PI / 2, accentBlueMat, accentBlueMat, cirengTile);
  addPklCart(-28.9, -109.44, Math.PI / 2, accentYellowMat, accentYellowMat, crepesTile);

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

  // Keep the globe and drop-off ramp clear from the DU approach.
  addTropicalTree(-28.55, -106.39, 6.8, 2.85, 1, true); // Left of the DU vehicle entrance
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
    assetsReady,
    dispose,
    signAtlasOverflow: signAtlas.hasOverflowed(),
  };
}
