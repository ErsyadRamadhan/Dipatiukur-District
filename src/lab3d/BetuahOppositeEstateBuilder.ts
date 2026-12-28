import { createBranchSpray, treeFoliage } from './TreeAssets';
import * as THREE from 'three';

export interface BetuahOppositeEstateOptions {
  groundY: number;
}

export interface BetuahOppositeEstateHandle {
  group: THREE.Group;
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
 * 1:1 Photo-faithful East-side Bandung Colonial White Villa & Lush Tropical Garden Estate
 * directly across Jl. Dipati Ukur from Warmindo Betuah (East side x = -32.0 .. -15.2, z = -228.0 .. -268.0).
 */
export function buildBetuahOppositeEstate(options: BetuahOppositeEstateOptions): BetuahOppositeEstateHandle {
  const SW_Y = options.groundY;
  const group = new THREE.Group();
  group.name = 'BetuahOppositeEstateBuilding';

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
    rotY = -Math.PI / 2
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
    opts?: { roughness?: number; doubleSide?: boolean; transparent?: boolean }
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
        roughness: opts?.roughness ?? 0.56,
        transparent: opts?.transparent ?? false,
        side: opts?.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      })
    );
  };

  // =========================================================================
  // SHARED ARCHITECTURAL & BOTANICAL MATERIALS
  // =========================================================================
  const colonialWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6e7e3, roughness: 0.84 }));
  const villaStuccoMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xefeee8, roughness: 0.8 }));
  const gateWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdcdfe3, roughness: 0.48, metalness: 0.28 }));
  const fenceGreySteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb6bcc2, roughness: 0.44, metalness: 0.42 }));
  const silverPoleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.42, metalness: 0.55 }));
  const cableBlackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.72 }));
  const darkWindowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x26211c, roughness: 0.16, metalness: 0.35 }));
  const concreteCurbMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x868a8d, roughness: 0.9 }));
  const drivewayConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9fa3a6, roughness: 0.86 }));
  const soilDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b3026, roughness: 0.95 }));
  const odpBeigeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8d3c5, roughness: 0.62 }));
  const lawnGrassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6f8f42, roughness: 0.9 }));
  const barkDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x453528, roughness: 0.94 }));
  const driedLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8d6c41, roughness: 0.88 }));
  const canopyDeepMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f451d, roughness: 0.82 }));
  const canopyMidMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x32642a, roughness: 0.78 }));
  const canopyBrightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4c8236, roughness: 0.76 }));
  const cordylineRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b2731, roughness: 0.72 }));
  const trashBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.58 }));
  const trashBlackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.42 }));
  const scooterDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.44, metalness: 0.35 }));

  // Weathered terracotta clay-tile genteng texture for South garden pavilion roof (Photo 1 & 2 right)
  const gentengMat = (() => {
    const res = makeCanvas(256, 256);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#8b4528';
      ctx.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 12; r += 1) {
        for (let c = 0; c < 10; c += 1) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#9e5030' : '#7a3c22';
          ctx.fillRect(c * 26 + 1, r * 22 + 1, 24, 19);
        }
      }
      tex = trackTex(makeTex(canvas, 2, 2, true));
    }
    return trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex ?? undefined, roughness: 0.84 }));
  })();

  // Procedural striped terracotta-red & grey driveway apron texture (Photo 1 & 2 right!)
  const stripedDrivewayMat = (() => {
    const res = makeCanvas(256, 512);
    let tex: THREE.CanvasTexture | null = null;
    if (res) {
      const { canvas, ctx } = res;
      ctx.fillStyle = '#9b9d9e';
      ctx.fillRect(0, 0, 256, 512);
      // Alternating dark-terracotta & light-grey longitudinal bands
      const bandH = 64;
      for (let y = 0; y < 512; y += bandH) {
        ctx.fillStyle = (y / bandH) % 2 === 0 ? '#7b635e' : '#a9aaab';
        ctx.fillRect(0, y, 256, bandH);
        ctx.fillStyle = 'rgba(40, 38, 36, 0.22)';
        ctx.fillRect(0, y, 256, 3);
      }
      // Subtle paver joint lines
      ctx.strokeStyle = 'rgba(50, 50, 52, 0.22)';
      ctx.lineWidth = 2;
      for (let x = 0; x < 256; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 512);
        ctx.stroke();
      }
      tex = trackTex(makeTex(canvas, 1, 1, false));
    }
    return trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex ?? undefined, roughness: 0.88 }));
  })();

  // Subtle faded grey-blue street graffiti on center lower white plinth wall (Photo 1 & 2 center!)
  const fadedWallGraffitiMat = makeBannerMat(
    512,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#e5e6e2';
      ctx.fillRect(0, 0, w, h);
      // Grime base along bottom
      ctx.fillStyle = 'rgba(92, 96, 98, 0.22)';
      ctx.fillRect(0, h - 22, w, 22);
      // Faded pale blue-grey spray mural
      ctx.strokeStyle = 'rgba(130, 152, 174, 0.42)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(55, 96);
      ctx.bezierCurveTo(105, 18, 175, 108, 235, 36);
      ctx.bezierCurveTo(295, 94, 370, 26, 440, 88);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(68, 76, 86, 0.35)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(95, 104);
      ctx.lineTo(395, 100);
      ctx.stroke();
    },
    { roughness: 0.88 }
  );

  // Far-North corner bold black tag ("HOPO") beside blue/black trash sacks (Photo 1 far-left!)
  const northCornerGraffitiMat = makeBannerMat(
    256,
    192,
    (ctx, w, h) => {
      ctx.fillStyle = '#dfe1dd';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#222428';
      ctx.textAlign = 'center';
      ctx.font = '900 44px "Comic Sans MS", Arial, sans-serif';
      ctx.fillText('HOPO', w / 2, 74);
      ctx.font = '900 32px Arial, sans-serif';
      ctx.fillText('BANDUNG', w / 2, 124);
      ctx.strokeStyle = '#1f2329';
      ctx.lineWidth = 4;
      ctx.strokeRect(24, 24, w - 48, h - 48);
    },
    { roughness: 0.9 }
  );

  // Square "No Parking (Crossed P)" plaque centered on each white driveway gate kick-plate (Photo 2!)
  const gateNoParkPlaqueMat = makeBannerMat(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#eef0f2';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.textAlign = 'center';
      ctx.font = '900 48px Arial, sans-serif';
      ctx.fillText('P', w / 2, h / 2 + 16);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(w / 2 - 24, h / 2 - 24);
      ctx.lineTo(w / 2 + 24, h / 2 + 24);
      ctx.stroke();
    },
    { roughness: 0.5 }
  );

  // =========================================================================
  // SUB-GROUP 1: COLONIAL WHITE PLINTH WALL, ORNATE SPEAR-TIP FENCE & DOUBLE GATE
  // =========================================================================
  const fenceGroup = new THREE.Group();
  fenceGroup.name = 'BetuahOppositeColonialFenceAndGates';
  group.add(fenceGroup);

  const FENCE_X = -29.75;

  // Helper: Build ornate pale-grey spear-tip steel fence bay with diamond lattice band (Photo 2!)
  const addFenceBay = (zStart: number, zEnd: number, bottomY: number, topY: number, mat: THREE.Material) => {
    const len = Math.abs(zEnd - zStart);
    const cz = (zStart + zEnd) / 2;
    const h = topY - bottomY;
    const midY = (bottomY + topY) / 2;
    // Bottom, mid-lower, mid-upper, and top horizontal rails
    addBox(fenceGroup, 0.045, 0.04, len, FENCE_X, bottomY + 0.04, cz, mat);
    addBox(fenceGroup, 0.045, 0.035, len, FENCE_X, bottomY + h * 0.44, cz, mat);
    addBox(fenceGroup, 0.045, 0.035, len, FENCE_X, bottomY + h * 0.72, cz, mat);
    addBox(fenceGroup, 0.045, 0.04, len, FENCE_X, topY - 0.08, cz, mat);

    // Dense vertical spear-tip bars (step ~0.24m for crisp detail without excessive draw count)
    const minZ = Math.min(zStart, zEnd);
    const maxZ = Math.max(zStart, zEnd);
    for (let bz = minZ + 0.14; bz <= maxZ - 0.12; bz += 0.24) {
      addBox(fenceGroup, 0.022, h, 0.022, FENCE_X, midY, bz, mat);
      // Pointed spear finial head
      const tip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.024, 0.09, 4)), mat);
      tip.position.set(FENCE_X, topY + 0.04, bz);
      fenceGroup.add(tip);
    }
    // Signature interlocking diagonal X / diamond lattice band between mid-lower and mid-upper rails
    const bandY = bottomY + h * 0.58;
    const bandH = h * 0.28;
    for (let dz = minZ + 0.22; dz <= maxZ - 0.22; dz += 0.36) {
      const d1 = addBox(fenceGroup, 0.018, bandH * 1.25, 0.016, FENCE_X, bandY, dz, mat);
      d1.rotation.x = 0.62;
      const d2 = addBox(fenceGroup, 0.018, bandH * 1.25, 0.016, FENCE_X, bandY, dz, mat);
      d2.rotation.x = -0.62;
    }
  };

  // Helper: Carved Colonial White Masonry Gate Pillar with base, recessed trim, cornice cap & dome finial
  const addColonialPillar = (pz: number) => {
    addBox(fenceGroup, 0.56, 0.34, 0.56, FENCE_X, SW_Y + 0.17, pz, colonialWhiteMat, true);
    addBox(fenceGroup, 0.46, 1.88, 0.46, FENCE_X, SW_Y + 1.28, pz, colonialWhiteMat, true);
    addBox(fenceGroup, 0.58, 0.14, 0.58, FENCE_X, SW_Y + 2.28, pz, colonialWhiteMat, true);
    const finial = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 10, 8)), colonialWhiteMat);
    finial.position.set(FENCE_X, SW_Y + 2.46, pz);
    finial.scale.set(1.0, 0.78, 1.0);
    fenceGroup.add(finial);
  };

  // Lower concrete plinth wall bays
  // 1) South bay (-228.0 .. -231.9)
  addBox(fenceGroup, 0.26, 0.96, 3.85, FENCE_X, SW_Y + 0.48, -229.95, colonialWhiteMat, true);
  addFenceBay(-228.25, -231.65, SW_Y + 0.96, SW_Y + 2.24, fenceGreySteelMat);
  // 2) Twin-pillar solid infill panel (-238.5 .. -240.3, right behind middle tree in Photo 2!)
  addBox(fenceGroup, 0.26, 1.72, 1.8, FENCE_X, SW_Y + 0.86, -239.4, colonialWhiteMat, true);
  // 3) Main long center-North bay (-240.3 .. -255.1) with faded grey-blue street graffiti
  addBox(fenceGroup, 0.26, 0.96, 14.8, FENCE_X, SW_Y + 0.48, -247.7, colonialWhiteMat, true);
  addSignPlane(fenceGroup, 5.2, 0.92, FENCE_X - 0.14, SW_Y + 0.48, -243.6, fadedWallGraffitiMat);
  addFenceBay(-240.55, -254.85, SW_Y + 0.96, SW_Y + 2.24, fenceGreySteelMat);
  // 4) Recessed white North pedestrian/service gate (-255.1 .. -257.7)
  addBox(fenceGroup, 0.18, 2.08, 2.45, FENCE_X + 0.08, SW_Y + 1.04, -256.4, colonialWhiteMat, true);
  // 5) Far-North corner wall (-257.7 .. -268.0) with bold black "HOPO" corner graffiti beside trash sacks!
  addBox(fenceGroup, 0.26, 1.25, 2.5, FENCE_X, SW_Y + 0.625, -258.95, colonialWhiteMat, true);
  addSignPlane(fenceGroup, 2.2, 1.15, FENCE_X - 0.14, SW_Y + 0.64, -258.95, northCornerGraffitiMat);
  addBox(fenceGroup, 0.26, 0.96, 7.8, FENCE_X, SW_Y + 0.48, -264.1, colonialWhiteMat, true);
  addFenceBay(-260.25, -267.65, SW_Y + 0.96, SW_Y + 2.24, fenceGreySteelMat);

  // Carved Colonial Pillars along frontage
  for (const pz of [-228.2, -231.9, -238.5, -240.3, -255.1, -257.7, -267.8]) {
    addColonialPillar(pz);
  }

  // Main Closed White Double-Leaf Driveway Gate (-232.15 .. -238.25, directly opposite Warmindo Betuah!)
  // Left leaf (-235.25 .. -238.20) & Right leaf (-232.20 .. -235.15)
  for (const [leafZ, plaqueZ] of [
    [-233.68, -233.68],
    [-236.72, -236.72],
  ] as const) {
    addBox(fenceGroup, 0.07, 0.68, 2.94, FENCE_X, SW_Y + 0.42, leafZ, gateWhiteMat, true);
    addSignPlane(fenceGroup, 0.34, 0.34, FENCE_X - 0.045, SW_Y + 0.48, plaqueZ, gateNoParkPlaqueMat);
  }
  addBox(fenceGroup, 0.06, 2.15, 0.06, FENCE_X, SW_Y + 1.12, -235.2, gateWhiteMat);
  addFenceBay(-232.2, -235.15, SW_Y + 0.76, SW_Y + 2.22, gateWhiteMat);
  addFenceBay(-235.25, -238.2, SW_Y + 0.76, SW_Y + 2.22, gateWhiteMat);

  // =========================================================================
  // SUB-GROUP 2: SUNLIT LAWN, CARPORT & 2-STORY WHITE COLONIAL BANDUNG VILLA
  // =========================================================================
  const villaGroup = new THREE.Group();
  villaGroup.name = 'BetuahOppositeWhiteColonialVilla';
  group.add(villaGroup);

  // Sunlit front estate lawn & concrete driveway leading from double gate to carport
  addBox(villaGroup, 14.2, 0.06, 39.8, -22.5, SW_Y + 0.01, -248.0, lawnGrassMat);
  addBox(villaGroup, 7.2, 0.04, 6.4, -26.0, SW_Y + 0.035, -235.2, drivewayConcreteMat);

  // 2-Story Modernist-Colonial White Bandung Villa (x = -22.4 .. -15.4, z = -229.5 .. -248.5)
  // L1 main white stucco block
  addBox(villaGroup, 7.0, 3.65, 19.0, -18.9, SW_Y + 1.825, -239.0, villaStuccoMat, true);
  // Crisp horizontal dark-bronze ribbon windows across L1 front facade (Photo 2!)
  for (const [wz, wd] of [
    [-233.6, 2.45],
    [-236.5, 1.5],
    [-238.4, 1.5],
  ] as const) {
    addBox(villaGroup, 0.14, 0.62, wd, -22.42, SW_Y + 2.62, wz, darkWindowMat);
  }
  // Projecting flat white cantilevered carport canopy & front terrace lintel (Photo 2!)
  addBox(villaGroup, 2.2, 0.28, 8.6, -23.4, SW_Y + 3.42, -236.8, villaStuccoMat, true);
  addBox(villaGroup, 0.34, 3.3, 0.34, -24.25, SW_Y + 1.65, -232.7, villaStuccoMat);
  // Stepped L2 white colonial upper story with horizontal concrete belt courses & overhanging flat roof
  addBox(villaGroup, 6.4, 3.6, 15.6, -18.6, SW_Y + 5.45, -238.2, villaStuccoMat, true);
  addBox(villaGroup, 6.8, 0.24, 16.2, -18.8, SW_Y + 3.72, -238.2, colonialWhiteMat);
  addBox(villaGroup, 7.0, 0.28, 16.4, -18.8, SW_Y + 7.36, -238.2, colonialWhiteMat, true);
  addBox(villaGroup, 0.14, 1.25, 3.4, -21.82, SW_Y + 5.55, -236.5, darkWindowMat);

  // South-right terracotta clay-tile (genteng) garden gazebo / side pavilion roof peeking in Photo 1 & 2 right!
  addBox(villaGroup, 2.4, 2.4, 2.4, -24.2, SW_Y + 1.2, -230.4, colonialWhiteMat);
  const gazeboRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.8, 1.15, 4)), gentengMat);
  gazeboRoof.position.set(-24.2, SW_Y + 2.95, -230.4);
  gazeboRoof.rotation.y = Math.PI / 4;
  villaGroup.add(gazeboRoof);

  // Low dark-green trimmed shrubs hugging the villa front base + dark parked scooter under carport (Photo 2!)
  for (const [sx, sz, r] of [
    [-23.1, -233.2, 0.52],
    [-23.2, -235.6, 0.46],
    [-23.1, -237.4, 0.42],
  ] as const) {
    const sh = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(r, 1)), canopyDeepMat);
    sh.position.set(sx, SW_Y + r * 0.72, sz);
    villaGroup.add(sh);
  }
  // Parked dark-charcoal motorcycle silhouette tucked behind North gate leaf under carport (Photo 2!)
  addBox(villaGroup, 1.35, 0.68, 0.48, -23.6, SW_Y + 0.58, -238.1, scooterDarkMat);
  addBox(villaGroup, 0.25, 0.35, 0.55, -24.1, SW_Y + 1.02, -238.1, cableBlackMat);

  // Secondary set-back white residential annex behind the North tropical canopy (-248.5 .. -267.5)
  addBox(villaGroup, 6.8, 6.2, 18.8, -19.2, SW_Y + 3.1, -258.0, villaStuccoMat);
  addBox(villaGroup, 7.2, 0.35, 19.2, -19.2, SW_Y + 6.35, -258.0, colonialWhiteMat);

  // =========================================================================
  // SUB-GROUP 3: TOWERING MATURE SIDEWALK TREES & DENSE INNER TROPICAL CANOPY
  // =========================================================================
  const canopyGroup = new THREE.Group();
  canopyGroup.name = 'BetuahOppositeDenseTropicalCanopy';
  group.add(canopyGroup);

  const addMatureBandungTree = (
    tx: number,
    tz: number,
    trunkR: number,
    height: number,
    hasVines: boolean,
    leanNorth = false
  ) => {
    const trunk = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(trunkR * 0.72, trunkR * 1.15, height, 10)),
      barkDarkMat
    );
    trunk.position.set(tx, SW_Y + height / 2, tz);
    trunk.castShadow = true;
    canopyGroup.add(trunk);

    // Climbing vines & golden dried leaf clusters hugging the gnarled bark (Photo 1 & 2!)
    if (hasVines) {
      for (let vi = 0; vi < 5; vi += 1) {
        const vine = new THREE.Mesh(
          trackGeo(new THREE.DodecahedronGeometry(trunkR * 0.92, 0)),
          vi % 2 === 0 ? canopyMidMat : driedLeafMat
        );
        const ang = vi * 1.4;
        vine.position.set(
          tx + Math.cos(ang) * trunkR * 0.9,
          SW_Y + 1.4 + vi * 0.95,
          tz + Math.sin(ang) * trunkR * 0.9
        );
        vine.scale.set(0.85, 1.3, 0.85);
        canopyGroup.add(vine);
      }
    }

    // Thick forked upper limbs & layered drooping tropical umbrella-leaf crown
    const zShift = leanNorth ? -1.45 : 0;
    const radScale = leanNorth ? 0.75 : 1.0;
    for (const [ox, oy, oz, rad, mat] of [
      [0, height + 0.6, 0, 2.65, canopyDeepMat],
      [-1.1, height - 0.2, -1.1, 2.15, canopyMidMat],
      [1.0, height - 0.1, 1.2, 2.25, canopyBrightMat],
      [-0.8, height - 1.1, 1.3, 1.85, canopyMidMat],
      [0.7, height - 1.0, -1.3, 1.9, canopyDeepMat],
    ] as const) {
      const crown = new THREE.Mesh(trackGeo(createBranchSpray(2 * rad * radScale)), treeFoliage(mat));
      crown.position.set(tx + ox, SW_Y + oy, tz + oz + zShift);
      crown.scale.set(1.15, 0.78, 1.15);
      crown.castShadow = true;
      canopyGroup.add(crown);
    }
  };

  // 4 Photo-exact towering sidewalk trees (driveway -232.0 .. -238.4 left 100% clear!)
  addMatureBandungTree(-30.55, -229.6, 0.34, 6.2, true, true); // South-right massive vine-wrapped tree (clears APOTEK)
  addMatureBandungTree(-30.55, -239.8, 0.26, 6.6, true); // Center slender tree beside North gate pillar
  addMatureBandungTree(-30.55, -250.2, 0.32, 6.8, true); // North-left gnarled tree beside No-Parking sign
  addMatureBandungTree(-30.55, -259.6, 0.28, 5.8, false); // Far-North tree beside trash sacks & HOPO wall

  // Dense inner-compound tropical foliage wall right behind North/center spear-tip fence (Photo 1 & 2!)
  const innerFoliageSpecs: Array<[number, number, number, number, THREE.Material]> = [
    [-27.8, 3.2, -241.8, 2.2, canopyDeepMat],
    [-27.2, 5.4, -243.5, 2.6, canopyMidMat],
    [-27.8, 2.9, -245.5, 2.1, canopyBrightMat],
    [-27.0, 5.8, -247.2, 2.7, canopyDeepMat],
    [-27.6, 3.4, -249.6, 2.3, canopyMidMat],
    [-26.8, 6.2, -252.0, 2.8, canopyDeepMat],
    [-27.6, 3.1, -254.2, 2.2, canopyBrightMat],
    [-27.0, 5.6, -256.8, 2.6, canopyMidMat],
    [-27.6, 3.3, -259.4, 2.3, canopyDeepMat],
    [-27.2, 5.2, -262.5, 2.4, canopyMidMat],
    [-27.6, 3.6, -264.6, 2.2, canopyDeepMat],
    // High umbrella-leaf overhangs drooping down behind fence
    [-28.8, 4.1, -244.0, 1.55, canopyBrightMat],
    [-28.8, 4.4, -248.6, 1.65, canopyMidMat],
    [-28.8, 4.2, -253.2, 1.6, canopyBrightMat],
  ];
  innerFoliageSpecs.forEach(([fx, fy, fz, r, mat]) => {
    const f = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(r, 1)), mat);
    f.position.set(fx, SW_Y + fy, fz);
    f.scale.set(1.05, 1.15, 1.25);
    canopyGroup.add(f);
  });

  // =========================================================================
  // SUB-GROUP 4: STRIPED DRIVEWAY APRON, PLANTER BEDS, NO-PARKING SIGN, CABLES & TRASH
  // =========================================================================
  const propsGroup = new THREE.Group();
  propsGroup.name = 'BetuahOppositeSidewalkFurnitureAndProps';
  group.add(propsGroup);

  // Striped alternating terracotta-red & grey driveway apron across East sidewalk (Photo 1 & 2 right!)
  addBox(propsGroup, 2.2, 0.016, 6.7, -30.92, SW_Y + 0.014, -235.2, stripedDrivewayMat);

  // 4 Curbed concrete sidewalk tree planter beds with dark soil, low green groundcover & red Cordyline plants (Photo 2!)
  for (const pz of [-229.6, -239.8, -250.2, -259.6]) {
    addBox(propsGroup, 1.18, 0.16, 2.15, -30.65, SW_Y + 0.08, pz, concreteCurbMat, true);
    addBox(propsGroup, 0.96, 0.15, 1.92, -30.65, SW_Y + 0.095, pz, soilDarkMat);
    // Low green groundcover & spiky reddish-burgundy Cordyline plants around tree base
    for (const [ox, oz, isRed] of [
      [-0.28, -0.68, true],
      [0.24, -0.58, false],
      [-0.26, 0.65, true],
      [0.22, 0.56, false],
      [-0.3, 0.05, false],
    ] as const) {
      const plant = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.18, isRed ? 0.56 : 0.36, 6)),
        isRed ? cordylineRedMat : canopyMidMat
      );
      plant.position.set(-30.65 + ox, SW_Y + (isRed ? 0.42 : 0.32), pz + oz);
      propsGroup.add(plant);
    }
  }

  // Twin beige Telkom/PLN ODP junction boxes & slender vertical riser pipe near pole (-245.8, Photo 2!)
  addBox(propsGroup, 0.04, 3.8, 0.04, -30.72, SW_Y + 1.9, -245.5, silverPoleMat);
  addBox(propsGroup, 0.24, 0.46, 0.34, -30.68, SW_Y + 3.15, -245.8, odpBeigeMat, true);
  addBox(propsGroup, 0.22, 0.38, 0.3, -30.68, SW_Y + 2.58, -245.8, odpBeigeMat, true);

  // Iconic Circular Red-and-White "DILARANG PARKIR" (Crossed P) Traffic Sign (Photo 1 & 2 center-left!)
  const noParkingSignMat = makeBannerMat(
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 118, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 104, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.textAlign = 'center';
      ctx.font = '900 138px Arial, sans-serif';
      ctx.fillText('P', w / 2, h / 2 + 48);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(w / 2 - 74, h / 2 - 74);
      ctx.lineTo(w / 2 + 74, h / 2 + 74);
      ctx.stroke();
    },
    { transparent: true, doubleSide: true }
  );
  addBox(propsGroup, 0.34, 0.16, 0.34, -31.18, SW_Y + 0.08, -248.2, concreteCurbMat);
  const npPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 2.55, 10)), silverPoleMat);
  npPost.position.set(-31.18, SW_Y + 1.35, -248.2);
  propsGroup.add(npPost);
  const npDisc = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.32, 20)), noParkingSignMat);
  npDisc.position.set(-31.22, SW_Y + 2.38, -248.2);
  npDisc.rotation.y = -Math.PI / 2 + 0.35;
  propsGroup.add(npDisc);

  // High back-facing circular traffic sign mounted on twin steel bars beside North-left tree (Photo 1!)
  addBox(propsGroup, 0.03, 0.03, 0.85, -31.05, SW_Y + 4.35, -249.55, silverPoleMat);
  addBox(propsGroup, 0.03, 0.03, 0.85, -31.05, SW_Y + 4.65, -249.55, silverPoleMat);
  const highDisc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 18)), silverPoleMat);
  highDisc.rotation.z = Math.PI / 2;
  highDisc.rotation.y = 0.25;
  highDisc.position.set(-31.08, SW_Y + 4.5, -249.25);
  propsGroup.add(highDisc);

  // Thick bundled black Bandung overhead fiber-optic cable trunk slicing horizontally across the canopy (Photo 1 & 2!)
  for (let ci = 0; ci < 5; ci += 1) {
    const cable = addBox(
      propsGroup,
      0.036,
      0.036,
      39.8,
      -30.35 + (ci % 2) * 0.05,
      SW_Y + 3.72 + ci * 0.085,
      -248.0,
      cableBlackMat
    );
    cable.rotation.x = 0.004 * (ci - 2);
  }

  // Far-North curbside tied blue tarp/sack + glossy black garbage bags beside HOPO corner (Photo 1 bottom-left!)
  const blueSack = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.38, 1)), trashBlueMat);
  blueSack.position.set(-30.92, SW_Y + 0.32, -261.9);
  blueSack.scale.set(1.25, 0.82, 1.35);
  const blackBag1 = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.28, 1)), trashBlackMat);
  blackBag1.position.set(-31.18, SW_Y + 0.25, -261.25);
  blackBag1.scale.set(1.1, 0.9, 1.05);
  const blackBag2 = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.24, 1)), trashBlackMat);
  blackBag2.position.set(-30.82, SW_Y + 0.22, -261.05);
  propsGroup.add(blueSack, blackBag1, blackBag2);

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, dispose };
}
