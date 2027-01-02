import { createBranchSpray, treeFoliage } from './TreeAssets';
import * as THREE from 'three';
import { BANDUNG_NODES } from './BandungRoadNetwork';
import monjuApproach from './monjuApproach.json';
import { DU_BOULEVARD } from './bandungRoadPaths';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface UnpadMonjuBoulevardOptions {
  roadY: number;
  sidewalkY: number;
  renderer?: THREE.WebGLRenderer;
}

export interface UnpadMonjuBoulevardResult {
  group: THREE.Group;
  dispose: () => void;
  signAtlasOverflow: boolean;
}

/**
 * 1:1 Photorealistic UNPAD Dipatiukur <-> Monumen Perjuangan (MONJU) Divided Boulevard
 * ("Jalan Dipati Ukur — Jalan Tipe 3" per ITB study & Aug/Jun 2024 Street View photos):
 *  - Wide divided boulevard along `DU_UNPAD_NE -> DU_UNPAD_SE` (130.5 m) with two physically
 *    separated vehicle carriageways (West UNPAD side & East MONJU side, about 8.4 m each)
 *  - Substantial 2.2 m raised landscaped central median split cleanly at the UNPAD Main Gate
 *    crossover (`lz = 56..74 m`) with rounded semicircular black-and-white curbed noses,
 *    dark soil beds, variegated *lili paris* / butterfly-leaf (*Bauhinia*) groundcover,
 *    mature umbrella-shaped shade trees, twin-arm curved silver arch streetlamps, and
 *    red `Dilarang Masuk` + blue directional signs
 *  - Black ornate wrought-iron pedestrian guardrail along the UNPAD (West) outer sidewalk
 *  - Crisp white zebra crosswalks spanning both carriageways at UNPAD Main Gate
 *  - MONJU-side (East) DAMRI / Metro Jabar Trans bus staging bay with shelter, bus-stop pole,
 *    yellow bay markings, and 3 iconic blue-and-gold Sundanese batik `#KamiAdaUntukAnda` buses
 */
export function buildUnpadMonjuBoulevard(
  options: UnpadMonjuBoulevardOptions
): UnpadMonjuBoulevardResult {
  const { roadY } = options;

  const group = new THREE.Group();
  group.name = 'UnpadMonjuDividedBoulevard';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // =========================================================================
  // SHARED 5-TIER PBR MATERIALS (matching JuandaDagoBoulevardBuilder for
  // single-pass color batching = 0 extra geometry draw calls!)
  // =========================================================================
  // Tier A: Metal (roughness 0.42, metalness 0.65)
  const darkIronMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d2126, roughness: 0.42, metalness: 0.65 })
  );
  const silverSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa6aeb8, roughness: 0.42, metalness: 0.65 })
  );
  const busBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1642a8, roughness: 0.42, metalness: 0.65 })
  );

  // Tier B: Matte concrete, soil, foliage, curbs (roughness 0.86, metalness 0.04)
  const crispWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeeefec, roughness: 0.86, metalness: 0.04 })
  );
  const curbBlackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.86, metalness: 0.04 })
  );
  const soilBedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b3128, roughness: 0.86, metalness: 0.04 })
  );
  const trunkBarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x524234, roughness: 0.86, metalness: 0.04 })
  );
  const foliageDeepMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x245224, roughness: 0.86, metalness: 0.04 })
  );
  const foliageSunlitMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b852e, roughness: 0.86, metalness: 0.04 })
  );
  const foliageVariegatedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x89ab5e, roughness: 0.86, metalness: 0.04 })
  );
  const busGoldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe69f1e, roughness: 0.86, metalness: 0.04 })
  );

  // Tier C: Reflective glass (bus panoramic windows, shelter glass)
  const darkGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x162430, roughness: 0.16, metalness: 0.72 })
  );

  // Tier D: Emissive lamp fixtures & bus headlights/LEDs
  const warmLampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d1,
      emissive: 0xffd27d,
      emissiveIntensity: 1.15,
      roughness: 0.3,
    })
  );

  // Tier E: Flush road markings (zebra crosswalks, DAMRI bus bay lines)
  const roadWhiteMarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf2f3ee,
      roughness: 0.86,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const busBayYellowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.86,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  // =========================================================================
  // SINGLE SHARED SIGN ATLAS (DAMRI batik wrap, Halte sign, traffic signs)
  // =========================================================================
  const signAtlas = createSignAtlas(2048, 2048, 6);

  // 1. Iconic Blue-Gold Sundanese Batik Metro Jabar Trans / DAMRI Bus Side Livery (Photos 1, 4, 6!)
  const damriSideTile = signAtlas.addTile(512, 160, (ctx, w, h) => {
    // Upper royal blue roofline & dark panoramic window band
    ctx.fillStyle = '#143ea3';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111c28';
    ctx.fillRect(14, 14, w - 28, 64);
    // Window pillar dividers
    ctx.fillStyle = '#143ea3';
    for (let x = 76; x < w - 40; x += 68) {
      ctx.fillRect(x, 14, 6, 64);
    }
    // Crisp white `#KamiAdaUntukAnda` hashtag above windows (Photo 4!)
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 11px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('#KamiAdaUntukAnda', 22, 11);

    // Lower geometric Sundanese batik & Gedung Sate silhouette livery (gold / cyan / orange)
    const lowerY = 82;
    const lowerH = h - lowerY;
    ctx.fillStyle = '#1e4fc2';
    ctx.fillRect(0, lowerY, w, lowerH);
    // Gold & cyan diamond batik wave blocks
    for (let i = 0; i < 8; i += 1) {
      const bx = 18 + i * 60;
      ctx.fillStyle = i % 2 === 0 ? '#f59e0b' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(bx + 26, lowerY + 6);
      ctx.lineTo(bx + 52, lowerY + lowerH * 0.52);
      ctx.lineTo(bx + 26, h - 6);
      ctx.lineTo(bx, lowerY + lowerH * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#143ea3';
      ctx.beginPath();
      ctx.arc(bx + 26, lowerY + lowerH * 0.52, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    // Iconic Gedung Sate stepped spire silhouette + Metro Jabar Trans badge
    ctx.fillStyle = '#facc15';
    ctx.fillRect(w * 0.42, lowerY + 12, 86, 46);
    ctx.fillStyle = '#1e3a8a';
    ctx.textAlign = 'center';
    ctx.font = '900 15px Arial Black, Arial, sans-serif';
    ctx.fillText('DAMRI', w * 0.42 + 43, lowerY + 34);
    ctx.font = '800 10px Arial, sans-serif';
    ctx.fillText('DIPATIUKUR', w * 0.42 + 43, lowerY + 50);
  });

  // 2. DAMRI Front Destination LED Header (`DIPATIUKUR - LEUWI PANJANG`)
  const damriDestTile = signAtlas.addTile(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#facc15';
    ctx.textAlign = 'center';
    ctx.font = '900 20px monospace';
    ctx.fillText('K2 · DIPATIUKUR', w * 0.5, 40);
  });

  // 3. Blue Halte Bus DAMRI / UNPAD Dipatiukur shelter sign
  const halteDamriTile = signAtlas.addTile(320, 112, (ctx, w, h) => {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, w, 16);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px Arial Black, Arial, sans-serif';
    ctx.fillText('HALTE DAMRI', w * 0.5, 58);
    ctx.fillStyle = '#fde047';
    ctx.font = '800 18px Arial, sans-serif';
    ctx.fillText('UNPAD DIPATIUKUR · MONJU', w * 0.5, 92);
  });

  // 4. Red No-Entry (`Dilarang Masuk`) circular sign on median nose (Photos 1, 2, 4!)
  const noEntryTile = signAtlas.addTile(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(24, h * 0.5 - 12, w - 48, 24);
  });

  // 5. Blue Keep-Left / Directional Arrow sign on median nose (Photos 1 & 4!)
  const keepLeftTile = signAtlas.addTile(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 28);
    ctx.lineTo(w * 0.5 + 26, 62);
    ctx.lineTo(w * 0.5 + 10, 62);
    ctx.lineTo(w * 0.5 + 10, 96);
    ctx.lineTo(w * 0.5 - 10, 96);
    ctx.lineTo(w * 0.5 - 10, 62);
    ctx.lineTo(w * 0.5 - 26, 62);
    ctx.closePath();
    ctx.fill();
  });

  // 6. Crossed-S No-Stopping sign along UNPAD sidewalk guardrail (Photo 3!)
  const noStopTile = signAtlas.addTile(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = '900 58px Arial Black, Arial, sans-serif';
    ctx.fillText('S', w * 0.5, h * 0.5 + 21);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(26, 26);
    ctx.lineTo(w - 26, h - 26);
    ctx.stroke();
  });

  // =========================================================================
  // ANCHOR LOCAL FRAME TO `DU_UNPAD_NE -> DU_UNPAD_SE` (length ~130.5 m)
  // Local +Z = Southward along boulevard (lz = 0 at DU_UNPAD_NE -> 130.5 at DU_UNPAD_SE)
  // Local +X = East (toward MONJU / DAMRI side), Local -X = West (toward UNPAD side)
  // =========================================================================
  const A = BANDUNG_NODES.DU_UNPAD_NE;
  const B = BANDUNG_NODES.DU_UNPAD_SE;
  const dx = B.x - A.x;
  const dz = B.z - A.z;
  const segLen = Math.hypot(dx, dz) || 130.5;
  const tx = dx / segLen;
  const tz = dz / segLen;

  const root = new THREE.Group();
  root.position.set(A.x, roadY, A.z);
  root.rotation.y = Math.atan2(tx, tz);
  group.add(root);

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

  const addBeam = (
    parent: THREE.Object3D,
    a: THREE.Vector3,
    b: THREE.Vector3,
    thick: number,
    mat: THREE.Material
  ): THREE.Mesh => {
    const len = a.distanceTo(b);
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(thick, thick, len)), mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.lookAt(b);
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
    tile: SignAtlasTile,
    rotY = 0
  ): THREE.Mesh => {
    const mesh = signAtlas.createSignMesh(w, h, tile, trackGeo);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  const crownGeo = trackGeo(createBranchSpray(2));
  const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.45, 0));

  // Umbrella-shaped mature shade tree (Photos 1, 2, 3, 4, 6!)
  const addUmbrellaTree = (lz: number, height: number, canopyR: number, lx = 0) => {
    const trunkH = height * 0.56;
    addCyl(root, 0.17, 0.28, trunkH, 8, lx, 0.24 + trunkH * 0.5, lz, trunkBarkMat, true);
    // Broad flat umbrella canopy puffs extending over both carriageways
    const puffs: Array<[number, number, number, number, number, THREE.Material]> = [
      [0, height * 0.72, 0, canopyR, canopyR * 0.54, foliageDeepMat],
      [canopyR * 0.52, height * 0.76, canopyR * 0.25, canopyR * 0.72, canopyR * 0.44, foliageSunlitMat],
      [-canopyR * 0.5, height * 0.74, -canopyR * 0.28, canopyR * 0.74, canopyR * 0.46, foliageDeepMat],
      [0, height * 0.84, canopyR * 0.35, canopyR * 0.65, canopyR * 0.4, foliageSunlitMat],
    ];
    for (const [ox, oy, oz, rx, ry, mat] of puffs) {
      const m = new THREE.Mesh(crownGeo, treeFoliage(mat));
      m.position.set(lx + ox, 0.24 + oy, lz + oz);
      m.scale.set(rx, ry, rx * 0.92);
      m.receiveShadow = true;
      root.add(m);
    }
  };

  // Modern Y-shaped curved twin-arm silver-grey boulevard streetlamp on central median (Photo 3!)
  const addCurvedTwinArchLamp = (lz: number) => {
    addCyl(root, 0.08, 0.12, 6.2, 8, 0, 0.24 + 3.1, lz, silverSteelMat);
    for (const side of [-1, 1]) {
      const pts = [
        new THREE.Vector3(0, 5.4, lz),
        new THREE.Vector3(side * 0.55, 6.45, lz),
        new THREE.Vector3(side * 1.45, 7.1, lz),
        new THREE.Vector3(side * 2.35, 7.22, lz),
      ];
      for (let i = 0; i + 1 < pts.length; i += 1) {
        addBeam(root, pts[i], pts[i + 1], 0.065, silverSteelMat);
      }
      addBox(root, 0.52, 0.1, 0.24, side * 2.45, 7.18, lz, darkIronMat);
      addBox(root, 0.4, 0.05, 0.18, side * 2.45, 7.12, lz, warmLampMat);
    }
  };

  // =========================================================================
  // 1. SUBSTANTIAL 2.2m LANDSCAPED CENTRAL MEDIAN (NORTH & SOUTH ISLANDS)
  //    Cleanly split at UNPAD Main Gate crossover (`lz = 56..74 m`)!
  // =========================================================================
  const buildMedianIsland = (zStart: number, zEnd: number) => {
    const islandLen = zEnd - zStart;
    const zMid = (zStart + zEnd) * 0.5;
    const halfW = DU_BOULEVARD.medianEdge - .08;

    // Subdivided raised dark soil planter bed (width 1.92 m, height 0.24 m — zero z-fighting with curbs)
    const bedSegs = Math.max(2, Math.ceil(islandLen / 8));
    const bedStep = islandLen / bedSegs;
    for (let s = 0; s < bedSegs; s += 1) {
      addBox(root, 1.92, 0.24, bedStep + 0.02, 0, 0.12, zStart + (s + 0.5) * bedStep, soilBedMat);
    }

    // Alternating crisp black-and-white painted kanstin curbstone blocks flanking left & right edges
    const curbCount = Math.max(4, Math.floor(islandLen / 2.2));
    const curbStep = islandLen / curbCount;
    for (let c = 0; c < curbCount; c += 1) {
      const cz = zStart + (c + 0.5) * curbStep;
      const mat = c % 2 === 0 ? crispWhiteMat : curbBlackMat;
      addBox(root, 0.16, 0.26, curbStep * 0.96, -halfW, 0.13, cz, mat);
      addBox(root, 0.16, 0.26, curbStep * 0.96, halfW, 0.13, cz, mat);
    }

    // Rounded semicircular curbed end-noses at both ends of the median island (Photos 1, 2, 4, 5!)
    for (const endZ of [zStart, zEnd]) {
      addCyl(root, halfW + 0.06, halfW + 0.08, 0.26, 12, 0, 0.13, endZ, crispWhiteMat);
      addCyl(root, halfW - 0.1, halfW - 0.1, 0.27, 12, 0, 0.135, endZ, soilBedMat);
    }

    // Dense ornamental variegated *lili paris* / butterfly-leaf (*Bauhinia*) shrub groundcover (Photos 1-6)
    for (let pz = zStart + 1.4; pz <= zEnd - 1.4; pz += 2.2) {
      for (const side of [-0.52, 0.52]) {
        const bush = new THREE.Mesh(
          shrubGeo,
          Math.floor(pz) % 3 === 0 ? foliageVariegatedMat : foliageSunlitMat
        );
        bush.position.set(side, 0.42, pz);
        bush.scale.set(1.15, 0.72, 1.55);
        root.add(bush);
      }
    }

    // Central butterfly-leaf ornamental hedge spine
    for (let hz = zStart + 2.5; hz <= zEnd - 2.5; hz += 3.8) {
      const midShrub = new THREE.Mesh(shrubGeo, foliageDeepMat);
      midShrub.position.set(0, 0.62, hz);
      midShrub.scale.set(1.25, 1.05, 1.8);
      root.add(midShrub);
    }

    // Signpost on the UNPAD-gate-facing nose (Photos 1, 2, 4!)
    const gateNoseZ = Math.abs(zEnd - 56.0) < 2.0 ? zEnd - 0.6 : Math.abs(zStart - 74.0) < 2.0 ? zStart + 0.6 : zMid;
    if (gateNoseZ !== zMid) {
      const faceSignRot = gateNoseZ < 65.0 ? 0 : Math.PI;
      addCyl(root, 0.04, 0.045, 2.75, 8, -0.55, 1.5, gateNoseZ, silverSteelMat);
      addSignPlane(root, 0.62, 0.62, -0.55, 2.55, gateNoseZ + (faceSignRot === 0 ? 0.05 : -0.05), noEntryTile, faceSignRot);
      addCyl(root, 0.04, 0.045, 2.75, 8, 0.55, 1.5, gateNoseZ, silverSteelMat);
      addSignPlane(root, 0.62, 0.62, 0.55, 2.55, gateNoseZ + (faceSignRot === 0 ? 0.05 : -0.05), keepLeftTile, faceSignRot);
    }
  };

  // North median island (`lz = 6..56 m`) & South median island (`lz = 74..124 m`)
  buildMedianIsland(6.0, 56.0);
  buildMedianIsland(74.0, 124.0);

  // Mature umbrella-shaped shade trees & butterfly-leaf trees spaced naturally along median (Photos 1-6)
  addUmbrellaTree(14.0, 9.2, 3.6);
  addUmbrellaTree(27.5, 11.4, 4.4);
  addUmbrellaTree(42.0, 8.6, 3.2);
  addUmbrellaTree(51.5, 10.2, 3.8);
  addUmbrellaTree(80.5, 10.8, 4.1);
  addUmbrellaTree(96.0, 9.0, 3.5);
  addUmbrellaTree(113.0, 11.6, 4.3);

  // Modern curved twin-arm silver arch streetlamps along central median (Photo 3!)
  addCurvedTwinArchLamp(21.0);
  addCurvedTwinArchLamp(46.5);
  addCurvedTwinArchLamp(88.0);
  addCurvedTwinArchLamp(118.0);

  // =========================================================================
  // 2. UNPAD MAIN GATE CROSSOVER ZEBRA CROSSWALKS (BOTH CARRIAGEWAYS, PHOTOS 1 & 2)
  // =========================================================================
  const { half, medianEdge, rail, bus, shelter } = DU_BOULEVARD;
  const stripeStep = (half - medianEdge) / 7;
  for (const cwZ of [57.8, 72.2]) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i += 1) {
        addBox(root, 0.56, 0.012, 2.8, side * (medianEdge + (i + .5) * stripeStep), 0.018, cwZ, roadWhiteMarkMat);
      }
    }
  }

  // =========================================================================
  // 3. UNPAD-SIDE (WEST) BLACK ORNATE WROUGHT-IRON SIDEWALK GUARDRAIL (PHOTO 3!)
  //    Leaves UNPAD Main Gate entrance (`lz = 56..74 m`) 100% OPEN!
  // =========================================================================
  const buildSidewalkGuardrail = (zStart: number, zEnd: number) => {
    const railX = rail;
    const span = zEnd - zStart;
    const zMid = (zStart + zEnd) * 0.5;
    addBox(root, 0.07, 0.06, span, railX, 1.02, zMid, darkIronMat);
    addBox(root, 0.06, 0.05, span, railX, 0.24, zMid, darkIronMat);
    for (let pz = zStart; pz <= zEnd + 0.01; pz += 2.4) {
      addBox(root, 0.07, 1.0, 0.07, railX, 0.56, pz, darkIronMat);
      if (pz + 1.2 < zEnd) {
        addBox(root, 0.04, 0.78, 0.04, railX, 0.62, pz + 1.2, darkIronMat);
      }
    }
  };
  buildSidewalkGuardrail(4.0, 55.5);
  buildSidewalkGuardrail(74.5, 126.0);
  // Crossed-S No-Stopping pole along UNPAD curb (Photo 3)
  addCyl(root, 0.04, 0.045, 3.2, 8, rail - .2, 1.65, 32.0, silverSteelMat);
  addSignPlane(root, 0.62, 0.62, rail - .2, 2.95, 32.05, noStopTile, 0);

  // =========================================================================
  // 4. MONJU-SIDE (EAST) DAMRI / METRO JABAR TRANS BUS STOP & 3 STAGED BUSES
  //    (Photos 1, 2, 4, 6 — cleanly leaves Monju main gate lz=104.5..111.5 open!)
  // =========================================================================
  // Yellow painted DAMRI bus bay markings along East outer lane
  for (const [bStart, bEnd] of [
    [46.0, 61.0],
    [76.0, 100.0],
  ] as const) {
    const bLen = bEnd - bStart;
    const bMid = (bStart + bEnd) * 0.5;
    addBox(root, 0.16, 0.012, bLen, bus - 1.35, 0.016, bMid, busBayYellowMat);
    addBox(root, 2.7, 0.012, 0.18, bus, 0.016, bStart, busBayYellowMat);
    addBox(root, 2.7, 0.012, 0.18, bus, 0.016, bEnd, busBayYellowMat);
  }

  // Halte DAMRI on the MONJU sidewalk opposite the UNPAD gate
  addBox(root, 1.65, 0.14, 5.4, shelter, 2.75, 64.0, silverSteelMat, true);
  addBox(root, 0.12, 0.72, 4.8, shelter - .8, 2.75, 64.0, busBlueMat);
  addSignPlane(root, 4.6, 0.64, shelter - .88, 2.75, 64.0, halteDamriTile, -Math.PI / 2);
  for (const pz of [61.6, 66.4]) {
    addCyl(root, 0.06, 0.065, 2.7, 8, shelter + .4, 1.4, pz, silverSteelMat);
  }
  addBox(root, 0.45, 0.45, 4.2, shelter + .3, 0.55, 64.0, silverSteelMat);

  // 3 Iconic 1:1 Blue-and-Gold Sundanese Batik DAMRI / Metro Jabar Trans Buses (Photos 1, 4, 6!)
  const addDamriBus = (lz: number) => {
    const bg = new THREE.Group();
    bg.position.set(bus, 0.0, lz);
    root.add(bg);

    // Main lower chassis & royal-blue body shell (2.35 m wide x 2.85 m tall x 10.2 m long)
    addBox(bg, 2.34, 2.65, 10.2, 0, 1.72, 0, busBlueMat, true);
    // Roof AC pod unit
    addBox(bg, 1.45, 0.34, 3.6, 0, 3.22, -0.5, crispWhiteMat);
    // Panoramic tinted front windshield & rear glass
    addBox(bg, 2.18, 1.45, 0.12, 0, 2.12, 5.12, darkGlassMat);
    addBox(bg, 2.12, 1.15, 0.12, 0, 2.25, -5.12, darkGlassMat);
    // Gold bumper accent & headlights
    addBox(bg, 2.36, 0.38, 0.14, 0, 0.65, 5.1, busGoldMat);
    addBox(bg, 0.42, 0.2, 0.08, -0.82, 0.85, 5.13, warmLampMat);
    addBox(bg, 0.42, 0.2, 0.08, 0.82, 0.85, 5.13, warmLampMat);
    // Illuminated LED destination header on front (`K2 · DIPATIUKUR`)
    addSignPlane(bg, 1.65, 0.34, 0, 2.85, 5.15, damriDestTile, 0);
    // Full-length Sundanese batik & `#KamiAdaUntukAnda` livery on BOTH sides (Photos 1, 4, 6!)
    addSignPlane(bg, 9.85, 2.48, -1.19, 1.74, 0, damriSideTile, -Math.PI / 2);
    addSignPlane(bg, 9.85, 2.48, 1.19, 1.74, 0, damriSideTile, Math.PI / 2);
    // 4 heavy bus tires with silver hubcaps
    for (const [wx, wz] of [
      [-1.12, 3.1],
      [1.12, 3.1],
      [-1.12, -2.9],
      [1.12, -2.9],
    ]) {
      const tire = addCyl(bg, 0.48, 0.48, 0.28, 12, wx, 0.48, wz, curbBlackMat);
      tire.rotation.z = Math.PI / 2;
      const hub = addCyl(bg, 0.26, 0.26, 0.3, 10, wx, 0.48, wz, silverSteelMat);
      hub.rotation.z = Math.PI / 2;
    }
  };

  // Staged cleanly in the DAMRI bus bay (Photos 1, 4, 6)
  for (const station of monjuApproach.busStations) addDamriBus(station);

  signAtlas.finalize();
  const signAtlasOverflow = signAtlas.hasOverflowed();

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    signAtlas.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return {
    group,
    dispose,
    signAtlasOverflow,
  };
}
