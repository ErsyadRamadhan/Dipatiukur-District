import * as THREE from 'three';
import { BANDUNG_NODES, JUANDA_GAPURA_LAYOUT, type BandungNodeId } from './BandungRoadNetwork';
import { createSignAtlas, type SignAtlasTile } from './signAtlas';

export interface JuandaDagoBoulevardOptions {
  roadY: number;
  sidewalkY: number;
  renderer?: THREE.WebGLRenderer;
}

export interface JuandaDagoBoulevardResult {
  group: THREE.Group;
  dispose: () => void;
  signAtlasOverflow: boolean;
}

interface SegBasis {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  tx: number;
  tz: number;
  /** Right-hand normal (+tz, -tx) = West side when heading South along Jl. Ir. H. Juanda */
  rx: number;
  rz: number;
  length: number;
  rotY: number;
}

function computeBasis(ax: number, az: number, bx: number, bz: number): SegBasis {
  const dx = bx - ax;
  const dz = bz - az;
  const length = Math.hypot(dx, dz) || 1;
  const tx = dx / length;
  const tz = dz / length;
  return {
    ax,
    az,
    bx,
    bz,
    tx,
    tz,
    rx: tz,
    rz: -tx,
    length,
    rotY: Math.atan2(tx, tz),
  };
}

/**
 * 1:1 Photorealistic Jl. Ir. H. Juanda (Jl. Dago) Boulevard & Iconic Landmarks
 * reconstructed directly from Street View corridor video (`Simpang Dago -> Flyover Pasupati`):
 *  - Continuous black-and-white curbed median w/ terracotta paver deck, ornate Bandung
 *    double-scroll heritage lamps (w/ red flower baskets) & concrete median shrub planters
 *  - Green painted bicycle lanes (`jalur sepeda`) on both outer lanes
 *  - Tall columnar Cemara / Bandung cypress trees lining both sidewalks
 *  - SPBU Pertamina Dago, Wijaya Toyota Dago showroom, RS Santo Borromeus granite monument
 *    wall & overhead green directional gantry, SMA Negeri 1 Bandung + red ZoSS school zone
 *    & corrugated construction fence, and Flyover Pasupati viaduct over Simpang DU Selatan!
 */
export function buildJuandaDagoBoulevard(
  options: JuandaDagoBoulevardOptions
): JuandaDagoBoulevardResult {
  const { roadY, sidewalkY } = options;

  const group = new THREE.Group();
  group.name = 'JuandaDagoBoulevard';
  const zoneNorth = group;
  const zoneMid = group;
  const zoneSouth = group;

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
  // SHARED PBR MATERIALS (grouped into 3 PBR tiers so batchStaticMeshes
  // merges the entire 1.5km boulevard into just ~6 GPU draw calls!)
  // =========================================================================
  // Tier A: Metal (roughness 0.42, metalness 0.65) -> 1 merged draw call
  const darkCharcoalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x202428, roughness: 0.42, metalness: 0.65 })
  );
  const galvSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa4acb5, roughness: 0.42, metalness: 0.65 })
  );
  // Tier B: Matte concrete, masonry, foliage, paint (roughness 0.86, metalness 0.04) -> 1 merged draw call
  const crispWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xecedeb, roughness: 0.86, metalness: 0.04 })
  );
  const concreteGreyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.86, metalness: 0.04 })
  );
  const concreteDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b4f54, roughness: 0.86, metalness: 0.04 })
  );
  const terracottaPaverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8f5d47, roughness: 0.86, metalness: 0.04 })
  );
  const pertaminaRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcc1f26, roughness: 0.86, metalness: 0.04 })
  );
  const rustZincMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x87543a, roughness: 0.86, metalness: 0.04 })
  );
  const trunkBarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x574738, roughness: 0.86, metalness: 0.04 })
  );
  const foliageDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x245025, roughness: 0.86, metalness: 0.04 })
  );
  const foliageLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x437a2c, roughness: 0.86, metalness: 0.04 })
  );
  const flowerRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd62d55, roughness: 0.86, metalness: 0.04 })
  );
  // Tier C: Reflective architectural glass -> 1 merged draw call
  const darkGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1a2a36, roughness: 0.16, metalness: 0.72 })
  );
  // Tier D: Emissive lamp globes -> 1 merged draw call
  const warmLampGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d1,
      emissive: 0xffd27d,
      emissiveIntensity: 1.15,
      roughness: 0.3,
    })
  );
  // Tier E: Flush road markings (same polygonOffset -> 1 merged draw call)
  const bikeLaneGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2e7d52,
      roughness: 0.86,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const zossRedPaintMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb83735,
      roughness: 0.86,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  // =========================================================================
  // SINGLE SHARED SIGN ATLAS (2048x2048, auto-trimmed on finalize)
  // =========================================================================
  const signAtlas = createSignAtlas(2048, 2048, 6);

  const pertaminaFasciaTile = signAtlas.addTile(384, 96, (ctx, w, h) => {
    ctx.fillStyle = '#cc1f26';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, h - 18, w, 18);
    // Pertamina tri-arrow emblem on left
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(24, 18, 22, 46);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(50, 26, 20, 38);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 38px Arial Black, Arial, sans-serif';
    ctx.fillText('PERTAMINA', w * 0.56, 58);
  });

  const wijayaToyotaPylonTile = signAtlas.addTile(192, 384, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#d1d5db');
    g.addColorStop(0.5, '#e5e7eb');
    g.addColorStop(1, '#9ca3af');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Silver oval Toyota emblem
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, 58, 44, 28, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(w * 0.5, 58, 12, 26, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#b91c1c';
    ctx.textAlign = 'center';
    ctx.font = '900 28px Arial Black, Arial, sans-serif';
    ctx.fillText('TOYOTA', w * 0.5, 118);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(14, 140, w - 28, 4);
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('Wijaya Toyota', w * 0.5, 182);
    ctx.font = '700 16px Arial, sans-serif';
    ctx.fillStyle = '#374151';
    ctx.fillText('Penjualan', w * 0.5, 220);
    ctx.fillText('Servis', w * 0.5, 246);
    ctx.fillText('Suku Cadang', w * 0.5, 272);
    ctx.fillText('Tukar Tambah', w * 0.5, 298);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, h - 34, w, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 16px Arial, sans-serif';
    ctx.fillText('DAGO · BANDUNG', w * 0.5, h - 12);
  });

  const borromeusWallTile = signAtlas.addTile(512, 112, (ctx, w, h) => {
    ctx.fillStyle = '#25292d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6b7280';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '900 36px Arial Black, Arial, sans-serif';
    ctx.fillText('RS SANTO BORROMEUS', w * 0.5, 64);
    ctx.fillStyle = '#9ca3af';
    ctx.font = '700 16px Arial, sans-serif';
    ctx.fillText('JL. IR. H. JUANDA NO. 100 BANDUNG', w * 0.5, 94);
  });

  const greenDirectionSignTile = signAtlas.addTile(384, 160, (ctx, w, h) => {
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('↑  CIKAPAYANG / MERDEKA', 22, 48);
    ctx.fillText('←  DIPATI UKUR / UNPAD', 22, 92);
    ctx.fillText('→  TAMANSARI / CIHAMPELAS', 22, 134);
  });

  const sman1SignTile = signAtlas.addTile(320, 144, (ctx, w, h) => {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 7;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px Arial Black, Arial, sans-serif';
    ctx.fillText('SMA NEGERI 1', w * 0.5, 58);
    ctx.font = '800 24px Arial, sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText('BANDUNG', w * 0.5, 96);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText('JL. IR. H. JUANDA NO. 93', w * 0.5, 124);
  });

  const noParkSignTile = signAtlas.addTile(128, 128, (ctx, w, h) => {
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
    ctx.fillText('P', w * 0.5, h * 0.5 + 21);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(26, 26);
    ctx.lineTo(w - 26, h - 26);
    ctx.stroke();
  });

  // =========================================================================
  // HELPER FUNCTIONS
  // =========================================================================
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

  const lampGlobeGeo = trackGeo(new THREE.SphereGeometry(0.2, 8, 6));
  const planterPotGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.28, 0.56, 8));
  const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.42, 0));
  const cemaraConeGeo = trackGeo(new THREE.ConeGeometry(1.0, 2.8, 7));

  const addHeritageLamp = (parent: THREE.Object3D, basis: SegBasis, sAlong: number) => {
    const lg = new THREE.Group();
    lg.position.set(basis.ax + basis.tx * sAlong, roadY + 0.19, basis.az + basis.tz * sAlong);
    lg.rotation.y = basis.rotY;
    parent.add(lg);

    addCyl(lg, 0.13, 0.2, 0.85, 8, 0, 0.425, 0, darkCharcoalMat);
    addCyl(lg, 0.07, 0.1, 5.2, 8, 0, 3.4, 0, darkCharcoalMat);
    addCyl(lg, 0.02, 0.07, 0.48, 6, 0, 6.24, 0, darkCharcoalMat);

    for (const side of [-1, 1]) {
      const pts = [
        new THREE.Vector3(0, 5.4, 0),
        new THREE.Vector3(side * 0.42, 6.18, 0),
        new THREE.Vector3(side * 1.02, 6.32, 0),
        new THREE.Vector3(side * 1.32, 5.95, 0),
      ];
      for (let i = 0; i + 1 < pts.length; i += 1) {
        addBeam(lg, pts[i], pts[i + 1], 0.05, darkCharcoalMat);
      }
      addBeam(lg, new THREE.Vector3(0, 4.75, 0), new THREE.Vector3(side * 0.72, 5.92, 0), 0.036, darkCharcoalMat);
      const globe = new THREE.Mesh(lampGlobeGeo, warmLampGlowMat);
      globe.position.set(side * 1.32, 5.7, 0);
      lg.add(globe);
      // Hanging red-flower basket
      const blossom = new THREE.Mesh(shrubGeo, flowerRedMat);
      blossom.position.set(side * 0.4, 3.65, 0);
      blossom.scale.set(0.65, 0.5, 0.65);
      lg.add(blossom);
    }
  };

  const addMedianPlanter = (parent: THREE.Object3D, basis: SegBasis, sAlong: number) => {
    const px = basis.ax + basis.tx * sAlong;
    const pz = basis.az + basis.tz * sAlong;
    const pot = new THREE.Mesh(planterPotGeo, concreteDarkMat);
    pot.position.set(px, roadY + 0.19 + 0.28, pz);
    parent.add(pot);
    const bush = new THREE.Mesh(shrubGeo, foliageLightMat);
    bush.position.set(px, roadY + 0.19 + 0.66, pz);
    bush.scale.set(1.05, 0.85, 1.05);
    parent.add(bush);
  };

  const addCemaraTree = (parent: THREE.Object3D, x: number, z: number, height: number) => {
    const trunkH = height * 0.34;
    addCyl(parent, 0.12, 0.2, trunkH, 7, x, sidewalkY + trunkH * 0.5, z, trunkBarkMat);
    for (let t = 0; t < 4; t += 1) {
      const frac = t / 3;
      const r = (1.6 - frac * 0.92) * (height / 14.0);
      const cy = sidewalkY + height * (0.36 + frac * 0.54);
      const cone = new THREE.Mesh(cemaraConeGeo, t % 2 === 0 ? foliageDarkMat : foliageLightMat);
      cone.position.set(x, cy, z);
      cone.scale.set(r, (height * 0.27) / 2.8, r);
      cone.receiveShadow = true;
      parent.add(cone);
    }
  };

  // =========================================================================
  // 1. CONTINUOUS BOULEVARD SPINE (MEDIAN, BIKE LANES, HERITAGE LAMPS, CEMARA)
  // =========================================================================
  const juandaNodeChain: BandungNodeId[] = [
    'SIMPANG_DAGO',
    'JUANDA_KAMPUS',
    'JUANDA_RP',
    'JUANDA_MULTATULI',
    'JUANDA_TU',
    'JUANDA_BORROMEUS',
    'JUANDA_HASANUDIN',
    'JUANDA_SEL_MID',
    'SIMPANG_DU_SEL',
  ];

  const bases: SegBasis[] = [];
  for (let i = 0; i + 1 < juandaNodeChain.length; i += 1) {
    const a = BANDUNG_NODES[juandaNodeChain[i]];
    const b = BANDUNG_NODES[juandaNodeChain[i + 1]];
    bases.push(computeBasis(a.x, a.z, b.x, b.z));
  }

  for (let segIdx = 0; segIdx < bases.length; segIdx += 1) {
    const basis = bases[segIdx];
    const targetZone = segIdx <= 1 ? zoneNorth : segIdx <= 4 ? zoneMid : zoneSouth;

    // On segment 0 (SIMPANG_DAGO -> JUANDA_KAMPUS), SimpangDagoIntersectionBuilder covers s = 0..59m!
    const startS = segIdx === 0 ? 60.0 : 14.0;
    const endS = basis.length - 14.0;
    if (endS <= startS + 6.0) continue;

    const spanLen = endS - startS;
    const midS = (startS + endS) * 0.5;

    const segGroup = new THREE.Group();
    segGroup.position.set(basis.ax + basis.tx * midS, roadY, basis.az + basis.tz * midS);
    segGroup.rotation.y = basis.rotY;
    targetZone.add(segGroup);

    // Warm terracotta paver median core (0.68m wide x 0.18m high, flush between twin curbstones — zero z-fighting!)
    addBox(segGroup, 0.68, 0.18, spanLen, 0, 0.09, 0, terracottaPaverMat);
    // Crisp alternating black-and-white twin curbstone strips flanking left & right edges (x = ±0.40m)
    const curbSegLen = 3.2;
    const curbCount = Math.max(2, Math.floor(spanLen / curbSegLen));
    const actualStep = spanLen / curbCount;
    for (let c = 0; c < curbCount; c += 1) {
      const cz = -spanLen * 0.5 + (c + 0.5) * actualStep;
      const mat = c % 2 === 0 ? crispWhiteMat : darkCharcoalMat;
      addBox(segGroup, 0.12, 0.19, actualStep * 0.96, -0.4, 0.095, cz, mat);
      addBox(segGroup, 0.12, 0.19, actualStep * 0.96, 0.4, 0.095, cz, mat);
    }

    // Green painted bicycle lanes (`jalur sepeda`) flush along both outer lanes (x = ±6.15m)
    addBox(segGroup, 1.15, 0.012, spanLen, -6.15, 0.012, 0, bikeLaneGreenMat);
    addBox(segGroup, 1.15, 0.012, spanLen, 6.15, 0.012, 0, bikeLaneGreenMat);

    // Ornate Bandung double-scroll heritage lamps every ~36m + median planter pots between them
    const lampStep = 36.0;
    for (let s = startS + 14.0; s < endS - 10.0; s += lampStep) {
      const nearGapura = segIdx === 0 && Math.abs(s - JUANDA_GAPURA_LAYOUT.station) < 8;
      if (!nearGapura) addHeritageLamp(targetZone, basis, s);
      if (s + lampStep * 0.5 < endS - 8.0) {
        addMedianPlanter(targetZone, basis, s + lampStep * 0.5);
      }
    }

    // Tall columnar Cemara / Cypress trees along both sidewalks (offset ±10.6m, every ~24m)
    // Skip West-side trees directly inside SPBU Pertamina (seg 2) & Wijaya Toyota (seg 3) forecourts!
    for (let s = startS + 10.0; s < endS - 6.0; s += 24.0) {
      const hW = 13.5 + ((segIdx * 7 + Math.floor(s)) % 4) * 1.1;
      const hE = 14.0 + ((segIdx * 5 + Math.floor(s)) % 4) * 1.0;
      const skipWest =
        (segIdx === 2 && Math.abs(s - basis.length * 0.55) < 12.0) ||
        (segIdx === 3 && Math.abs(s - basis.length * 0.48) < 13.0);
      if (!skipWest) {
        addCemaraTree(
          targetZone,
          basis.ax + basis.tx * s + basis.rx * 10.6,
          basis.az + basis.tz * s + basis.rz * 10.6,
          hW
        );
      }
      addCemaraTree(
        targetZone,
        basis.ax + basis.tx * s - basis.rx * 10.6,
        basis.az + basis.tz * s - basis.rz * 10.6,
        hE
      );
    }
  }

  // =========================================================================
  // 2. ICONIC VIDEO LANDMARKS ALONG JL. IR. H. JUANDA
  // =========================================================================

  // --- 2A. SPBU Pertamina Dago (Video 01:06-01:08, West side of seg 2: JUANDA_RP -> JUANDA_MULTATULI) ---
  {
    const b = bases[2];
    const s = b.length * 0.55;
    const g = new THREE.Group();
    g.name = 'SpbuPertaminaDago';
    g.position.set(b.ax + b.tx * s + b.rx * 14.5, sidewalkY, b.az + b.tz * s + b.rz * 14.5);
    g.rotation.y = b.rotY;
    zoneMid.add(g);

    // Concrete forecourt pad
    addBox(g, 11.0, 0.16, 16.0, 0, 0.08, 0, concreteGreyMat);
    // Iconic red-and-white cantilevered fuel canopy (height 5.4m)
    addBox(g, 9.6, 0.95, 13.5, 0, 5.4, 0, pertaminaRedMat, true);
    addBox(g, 9.7, 0.22, 13.6, 0, 4.85, 0, crispWhiteMat);
    addSignPlane(g, 8.2, 0.88, -4.85, 5.42, 0, pertaminaFasciaTile, -Math.PI / 2);
    // 4 white structural canopy columns + fuel pump islands
    for (const [cx, cz] of [
      [-1.8, -3.8],
      [-1.8, 3.8],
      [2.2, -3.8],
      [2.2, 3.8],
    ]) {
      addBox(g, 0.45, 4.8, 0.45, cx, 2.4, cz, crispWhiteMat, true);
    }
    for (const pz of [-2.4, 2.4]) {
      addBox(g, 0.9, 1.55, 0.65, -1.8, 0.85, pz, pertaminaRedMat);
      addBox(g, 0.92, 0.55, 0.67, -1.8, 1.25, pz, crispWhiteMat);
    }
    // Roadside Pertamina red-white totem
    addBox(g, 0.45, 5.2, 1.35, -5.2, 2.6, -6.4, pertaminaRedMat, true);
    addBox(g, 0.48, 2.2, 1.28, -5.2, 2.3, -6.4, crispWhiteMat);
  }

  // --- 2B. Wijaya Toyota Dago Showroom (Video 01:18 / frame_078, West side of seg 3: JUANDA_MULTATULI -> JUANDA_TU) ---
  {
    const b = bases[3];
    const s = b.length * 0.48;
    const g = new THREE.Group();
    g.name = 'WijayaToyotaDagoShowroom';
    g.position.set(b.ax + b.tx * s + b.rx * 15.2, sidewalkY, b.az + b.tz * s + b.rz * 15.2);
    g.rotation.y = b.rotY;
    zoneMid.add(g);

    // Modern silver-grey curved showroom facade + dark-glass floor-to-ceiling display
    addBox(g, 10.5, 8.2, 18.0, 1.2, 4.1, 0, concreteGreyMat, true);
    addBox(g, 0.25, 4.8, 15.2, -4.12, 2.5, 0, darkGlassMat);
    // Signature projecting metallic silver canopy soffit
    addBox(g, 12.2, 0.68, 19.2, 0.4, 5.35, 0, galvSteelMat, true);
    addBox(g, 11.4, 2.4, 18.6, 0.9, 7.2, 0, galvSteelMat, true);
    // Iconic tall vertical silver `TOYOTA / Wijaya Toyota` corner pylon (frame_078!)
    addBox(g, 0.95, 9.6, 2.4, -5.2, 4.8, -5.8, galvSteelMat, true);
    addSignPlane(g, 2.28, 4.55, -5.7, 6.2, -5.8, wijayaToyotaPylonTile, -Math.PI / 2);
    addSignPlane(g, 2.28, 4.55, -4.7, 6.2, -5.8, wijayaToyotaPylonTile, Math.PI / 2);
    // Red 3D `DAGO` ground accent wall on sidewalk edge (frame_078!)
    addBox(g, 0.6, 1.05, 5.2, -5.4, 0.525, 3.2, darkCharcoalMat);
    addBox(g, 0.35, 0.72, 3.8, -5.4, 1.4, 3.2, pertaminaRedMat);
    // Crossed-P No-Parking gantry pole on sidewalk (frame_078!)
    addCyl(g, 0.05, 0.06, 4.2, 8, -6.2, 2.1, -8.2, galvSteelMat);
    addSignPlane(g, 0.72, 0.72, -6.28, 3.7, -8.2, noParkSignTile, -Math.PI / 2);
  }

  // --- 2C. RS Santo Borromeus Granite Monument Wall & Overhead Green Sign (Video 01:58 / frame_118, East side at JUANDA_BORROMEUS) ---
  {
    const b = bases[4]; // JUANDA_TU -> JUANDA_BORROMEUS
    const s = b.length - 26.0;
    const g = new THREE.Group();
    g.name = 'BorromeusJuandaFrontMonument';
    g.position.set(b.ax + b.tx * s - b.rx * 10.4, sidewalkY, b.az + b.tz * s - b.rz * 10.4);
    g.rotation.y = b.rotY;
    zoneMid.add(g);

    // Dark granite monument wall with crisp `RS SANTO BORROMEUS` lettering (frame_118!)
    addBox(g, 0.65, 2.35, 11.2, 0.4, 1.175, 0, concreteDarkMat, true);
    addSignPlane(g, 10.6, 2.1, 0.75, 1.22, 0, borromeusWallTile, Math.PI / 2);
    // Low manicured green shrub hedge & cubic dark-stone sidewalk bollards (frame_118!)
    for (let hz = -6.0; hz <= 6.0; hz += 1.5) {
      const bush = new THREE.Mesh(shrubGeo, foliageLightMat);
      bush.position.set(1.45, 0.36, hz);
      bush.scale.set(1.0, 0.75, 1.4);
      g.add(bush);
    }
    for (const bz of [-4.2, -1.4, 1.4, 4.2]) {
      addBox(g, 0.56, 0.56, 0.56, 1.15, 0.28, bz, concreteDarkMat);
    }
    // Overhead green directional gantry sign reaching over East lane (frame_118!)
    addCyl(g, 0.11, 0.14, 6.2, 8, 1.85, 3.1, 6.2, darkCharcoalMat, true);
    const arm = addCyl(g, 0.08, 0.09, 5.2, 8, 4.2, 5.45, 6.2, darkCharcoalMat);
    arm.rotation.z = Math.PI / 2;
    addBox(g, 4.2, 1.75, 0.14, 4.4, 5.45, 6.2, concreteDarkMat, true);
    addSignPlane(g, 4.05, 1.62, 4.4, 5.45, 6.11, greenDirectionSignTile, Math.PI);
  }

  // --- 2D. SMA Negeri 1 Bandung (`SMAN 1`), Red ZoSS School Crossing & Corrugated Fence (Video 02:26-02:42 / frame_140) ---
  {
    const b = bases[5]; // JUANDA_BORROMEUS -> JUANDA_HASANUDIN
    const s = b.length * 0.55;
    const g = new THREE.Group();
    g.name = 'Sman1BandungAndZossCrossing';
    g.position.set(b.ax + b.tx * s, roadY, b.az + b.tz * s);
    g.rotation.y = b.rotY;
    zoneSouth.add(g);

    // Red painted `ZONA SELAMAT SEKOLAH (ZoSS)` asphalt carpet + white zebra stripes across both lanes (frame_140!)
    addBox(g, 13.6, 0.012, 9.5, 0, 0.015, 0, zossRedPaintMat);
    for (let sx = -5.8; sx <= 5.8; sx += 1.15) {
      if (Math.abs(sx) < 0.75) continue;
      addBox(g, 0.52, 0.014, 3.0, sx, 0.02, 0, crispWhiteMat);
    }

    // West sidewalk: Iconic blue `SMA NEGERI 1 BANDUNG` sign on pole (frame_140!)
    addCyl(g, 0.07, 0.09, 4.8, 8, 8.8, 2.4, -2.5, darkCharcoalMat, true);
    addBox(g, 0.18, 1.48, 3.2, 8.8, 4.15, -2.5, darkCharcoalMat, true);
    addSignPlane(g, 3.08, 1.38, 8.69, 4.15, -2.5, sman1SignTile, -Math.PI / 2);
    addSignPlane(g, 3.08, 1.38, 8.91, 4.15, -2.5, sman1SignTile, Math.PI / 2);

    // Colonial white masonry piers + black wrought-iron fence along SMAN 1 frontage (x = +10.8m)
    addBox(g, 0.35, 0.95, 22.0, 10.8, 0.55, -8.0, crispWhiteMat, true);
    for (let pz = -18.5; pz <= 2.5; pz += 3.5) {
      addBox(g, 0.52, 2.35, 0.52, 10.8, 1.25, pz, crispWhiteMat, true);
    }
    addBox(g, 0.1, 1.15, 21.5, 10.8, 1.62, -8.0, darkCharcoalMat);

    // Adjacent weathered rust-orange corrugated zinc construction fence South of SMAN 1 (Video 02:30-02:42!)
    addBox(g, 0.14, 2.6, 36.0, 10.8, 1.38, 22.0, rustZincMat, true);
    for (let fz = 6.0; fz <= 38.0; fz += 4.0) {
      addBox(g, 0.22, 2.68, 0.14, 10.72, 1.4, fz, concreteDarkMat);
    }
  }

  // --- 2E. ICONIC FLYOVER PASUPATI (`Jl. Layang Prof. Mochtar Kusumaatmadja`) over Simpang DU Selatan (Video 02:58-03:14 / frame_182!) ---
  {
    const sdSel = BANDUNG_NODES.SIMPANG_DU_SEL;
    const lastBasis = bases[bases.length - 1];
    const flyoverGroup = new THREE.Group();
    flyoverGroup.name = 'FlyoverPasupatiViaduct';
    // Positioned spanning East-West across SIMPANG_DU_SEL (orthogonal to Jl. Ir. H. Juanda!)
    flyoverGroup.position.set(sdSel.x, roadY, sdSel.z);
    flyoverGroup.rotation.y = lastBasis.rotY;
    zoneSouth.add(flyoverGroup);

    const deckSpanX = 136.0; // Total East-West viaduct span
    const deckWidthZ = 15.6; // 4-lane elevated highway width
    const clearHeight = 7.6; // Generous bus/truck clearance underneath

    // Main concrete box-girder deck & trapezoidal dark soffit
    addBox(flyoverGroup, deckSpanX, 1.45, deckWidthZ - 1.8, 0, clearHeight + 0.725, 0, concreteDarkMat, true);
    addBox(flyoverGroup, deckSpanX, 0.52, deckWidthZ, 0, clearHeight + 1.65, 0, concreteGreyMat, true);
    // North & South concrete New-Jersey parapet guardrails + steel top rails
    addBox(flyoverGroup, deckSpanX, 1.05, 0.45, 0, clearHeight + 2.42, -deckWidthZ * 0.5 + 0.22, concreteGreyMat, true);
    addBox(flyoverGroup, deckSpanX, 1.05, 0.45, 0, clearHeight + 2.42, deckWidthZ * 0.5 - 0.22, concreteGreyMat, true);
    addBox(flyoverGroup, deckSpanX, 0.14, 0.12, 0, clearHeight + 3.05, -deckWidthZ * 0.5 + 0.22, galvSteelMat);
    addBox(flyoverGroup, deckSpanX, 0.14, 0.12, 0, clearHeight + 3.05, deckWidthZ * 0.5 - 0.22, galvSteelMat);

    // Heavy twin tapered concrete bridge piers strictly outside Jl. Ir. H. Juanda (±14.5m, ±40m, ±62m)
    for (const px of [-60.0, -38.0, -14.8, 14.8, 38.0, 60.0]) {
      // Pier cap beam supporting box girder
      addBox(flyoverGroup, 2.4, 1.15, deckWidthZ - 1.6, px, clearHeight - 0.55, 0, concreteGreyMat, true);
      // Twin massive concrete columns
      for (const pz of [-4.2, 4.2]) {
        addBox(flyoverGroup, 1.95, clearHeight - 1.0, 2.25, px, (clearHeight - 1.0) * 0.5, pz, concreteGreyMat, true);
        addBox(flyoverGroup, 2.35, 0.65, 2.65, px, 0.325, pz, concreteDarkMat);
      }
    }

    // Elevated highway lamp poles lining the viaduct center median
    for (let lx = -54; lx <= 54; lx += 18) {
      addCyl(flyoverGroup, 0.08, 0.11, 6.2, 6, lx, clearHeight + 5.0, 0, galvSteelMat);
      addBox(flyoverGroup, 0.12, 0.12, 3.2, lx, clearHeight + 8.0, 0, galvSteelMat);
    }

    // Tall central high-mast floodlight pole on median approaching Flyover Pasupati (frame_182!)
    addCyl(flyoverGroup, 0.14, 0.24, 15.5, 8, 0, 7.75, -24.0, galvSteelMat, true);
    addBox(flyoverGroup, 1.8, 0.38, 1.8, 0, 15.5, -24.0, darkCharcoalMat);
    addBox(flyoverGroup, 1.4, 0.14, 1.4, 0, 15.28, -24.0, warmLampGlowMat);
  }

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
