import * as THREE from 'three';
import { DU_BOULEVARD, JUANDA_APPROACH_END, JUANDA_GATE_HALF_WIDTH } from './bandungRoadPaths';
import {
  BANDUNG_NODES, DAGO_CROSSINGS, DAGO_PARK, DAGO_SIDE_STREETS, JUANDA_GAPURA_LAYOUT,
  LIKMI_STOP, PASUPATI_TURN, type BandungNodeId,
} from './BandungRoadNetwork';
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
  /** Local +X (+tz, -tx) = East side when heading South along Jl. Ir. H. Juanda */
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
 * Jl. Ir. H. Juanda (Jl. Dago) boulevard
 * reconstructed directly from Street View corridor video (`Simpang Dago -> Flyover Pasupati`):
 *  - Continuous black-and-white curbed median w/ terracotta paver deck, ornate Bandung
 *    double-scroll heritage lamps (w/ red flower baskets) & concrete median shrub planters
 *  - Green painted bicycle lanes (`jalur sepeda`) on both outer lanes
 *  - Direction sign by RS Santo Borromeus, hospital crossing and SMAN 1 ZoSS
 *  - The Blender strips supply both frontages, trees, street signs and viaduct.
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
  // Tier B: Matte concrete, masonry, foliage, paint (roughness 0.86, metalness 0.04) -> 1 merged draw call
  const crispWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xecedeb, roughness: 0.86, metalness: 0.04 })
  );
  const concreteDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b4f54, roughness: 0.86, metalness: 0.04 })
  );
  const terracottaPaverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8f5d47, roughness: 0.86, metalness: 0.04 })
  );
  const foliageLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x437a2c, roughness: 0.86, metalness: 0.04 })
  );
  const flowerRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd62d55, roughness: 0.86, metalness: 0.04 })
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
  // The green patch sits below the white bike glyph. A depth bias on the
  // patch would obscure the glyph as the camera drops to rider height.
  const bikeLaneGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2e7d52,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const zossRedPaintMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xad413c,
      roughness: 0.86,
      metalness: 0.04,
    })
  );

  // =========================================================================
  // SINGLE SHARED SIGN ATLAS (2048x2048, auto-trimmed on finalize)
  // =========================================================================
  const signAtlas = createSignAtlas(2048, 2048, 6);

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

  // =========================================================================
  // 1. CONTINUOUS BOULEVARD SPINE (MEDIAN, BIKE LANES, HERITAGE LAMPS)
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

  const wheel = trackGeo(new THREE.RingGeometry(.148, .174, 16).rotateX(-Math.PI / 2));
  for (let segIdx = 0; segIdx < bases.length; segIdx += 1) {
    const basis = bases[segIdx];
    const targetZone = segIdx <= 1 ? zoneNorth : segIdx <= 4 ? zoneMid : zoneSouth;

    // On segment 0 (SIMPANG_DAGO -> JUANDA_KAMPUS), SimpangDagoIntersectionBuilder covers the gateway approach.
    const startS = segIdx === 0 ? JUANDA_APPROACH_END : 14.0;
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

    const crossing = DAGO_CROSSINGS.find(c => c.segment.fromNodeId === juandaNodeChain[segIdx]);
    for (const side of [-1, 1]) {
      const active = (s: number, margin: number) => {
        if (crossing && Math.abs(s - crossing.along) < (side < 0 ? crossing.westHalf : crossing.half) + margin) return false;
        if (side < 0) return !DAGO_SIDE_STREETS.some(lane =>
          lane.segment.fromNodeId === juandaNodeChain[segIdx] && Math.abs(s - lane.along) < lane.mouthWidth / 2 + margin);
        if (juandaNodeChain[segIdx] === PASUPATI_TURN.segment.fromNodeId && s + margin >= PASUPATI_TURN.start - 3.2) return false;
        if (juandaNodeChain[segIdx] !== LIKMI_STOP.segment.fromNodeId) return true;
        const [start, end] = LIKMI_STOP.busBay!;
        return s + margin < start || s - margin > end;
      };
      const offset = (s: number) => side * ((segIdx ? DU_BOULEVARD.half :
        THREE.MathUtils.lerp(JUANDA_GATE_HALF_WIDTH, DU_BOULEVARD.half,
          THREE.MathUtils.smoothstep(s, JUANDA_APPROACH_END, JUANDA_APPROACH_END + 30))) - .85);
      for (let s = startS + .7; s < endS; s += 2.8) {
        if (!active(s, .65)) continue;
        addBox(segGroup, .1, .008, 1.25, offset(s) - side * .63, .018, s - midS, crispWhiteMat);
      }
      for (let s = startS + 8; s < endS - 2; s += 22) {
        if (!active(s, 1.25)) continue;
        const mark = new THREE.Group();
        mark.position.set(offset(s), .013, s - midS);
        mark.rotation.y = side > 0 ? Math.PI : 0;
        segGroup.add(mark);
        addBox(mark, 1.12, .008, 2.4, 0, 0, 0, bikeLaneGreenMat);
        for (const z of [-.27, .27]) {
          const mesh = new THREE.Mesh(wheel, crispWhiteMat);
          mesh.position.set(0, .01, z);
          mark.add(mesh);
        }
        for (const [ax, az, bx, bz] of [[-.13,-.14,.11,.1],[.11,.1,0,.27],[-.13,-.14,0,-.27],[-.13,-.14,0,.27]]) {
          addBeam(mark, new THREE.Vector3(ax,.014,az), new THREE.Vector3(bx,.014,bz), .022, crispWhiteMat);
        }
      }
    }

    // Ornate Bandung double-scroll heritage lamps every ~36m + median planter pots between them
    const lampStep = 36.0;
    for (let s = startS + 14.0; s < endS - 10.0; s += lampStep) {
      const nearGapura = segIdx === 0 && Math.abs(s - JUANDA_GAPURA_LAYOUT.station) < 8;
      if (!nearGapura) addHeritageLamp(targetZone, basis, s);
      if (s + lampStep * 0.5 < endS - 8.0) {
        addMedianPlanter(targetZone, basis, s + lampStep * 0.5);
      }
    }

    if (juandaNodeChain[segIdx] === DAGO_PARK.segment.fromNodeId) {
      for (const delta of [-13.65, -9.6, -5.55, 2.55, 6.6, 10.65]) {
        const s = DAGO_PARK.along + delta;
        const phase = (s - startS - 14) % (lampStep / 2);
        if (s < endS - 1 && phase > 1 && phase < lampStep / 2 - 1) addMedianPlanter(targetZone, basis, s);
      }
    }
  }

  // =========================================================================
  // 2. ICONIC VIDEO LANDMARKS ALONG JL. IR. H. JUANDA
  // =========================================================================

  // The silver hospital letters are modelled on the hedge. Keep the green
  // overhead sign just north of them, facing approaching traffic.
  {
    const b = bases[5];
    const s = 92;
    const g = new THREE.Group();
    g.name = 'BorromeusJuandaGantry';
    g.position.set(b.ax + b.tx * s, sidewalkY, b.az + b.tz * s);
    g.rotation.y = b.rotY;
    zoneSouth.add(g);
    addCyl(g, .11, .14, 6.2, 8, 10.16, 3.1, 0, darkCharcoalMat, true);
    const arm = addCyl(g, .08, .09, 5.2, 8, 7.62, 5.45, 0, darkCharcoalMat);
    arm.rotation.z = Math.PI / 2;
    addBox(g, 4.2, 1.75, .14, 7.62, 5.45, 0, concreteDarkMat, true);
    addSignPlane(g, 4.05, 1.62, 7.62, 5.45, -.09, greenDirectionSignTile, Math.PI);
  }

  // Separate the hospital zebra from the red ZoSS in front of the school.
  for (const { id, segment, along: s, half, westHalf } of DAGO_CROSSINGS) {
    if (id === 'pasupati') continue; // Rendered on the curved ribbon at the junction.
    const b = bases[juandaNodeChain.indexOf(segment.fromNodeId)];
    const g = new THREE.Group();
    g.name = id === 'sman1' ? 'Sman1BandungAndZossCrossing' : 'BorromeusCrossing';
    g.position.set(b.ax + b.tx * s, roadY, b.az + b.tz * s);
    g.rotation.y = b.rotY;
    zoneSouth.add(g);
    if (id === 'sman1') {
      addBox(g, DU_BOULEVARD.half - 1, .012, 2 * westHalf, -DU_BOULEVARD.half / 2 - .3, .015, 0, zossRedPaintMat);
    }
    for (let sx = -8.05; sx <= 8.06; sx += 1.15) {
      if (Math.abs(sx) < .75) continue;
      addBox(g, .52, .008, 2 * half, sx, .03, 0, crispWhiteMat);
    }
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
