import * as THREE from 'three';
import {
  createBotanicalFoliageMaterial,
  createBotanicalLeafClusterTexture,
  createCrossedBotanicalCardGeometry,
} from './CourtyardVisualAssets';
import { DIPATI_UKUR_SHIFT_X, KAMDAG, KAMDAG_PLANTER_Z, KAMPUS_DAGO_FRONT_SHIFT_Z, kamdagDrivewayY } from './labLayout';
import type { OpenSourceBikeVariant } from './OpenSourceMotorcycleLoader';
import { createSignAtlas } from './signAtlas';
import { GRADE_STEPS, HITS, hitsPassageY } from './hitsRadioLayout';

export interface KampusDagoFrontOptions {
  y: number;
  swY: number;
  pavingMat?: THREE.Material;
  barkTexture?: THREE.Texture;
}

export interface KampusDagoOppositeKiosksOptions {
  swY: number;
}

export interface KioskBikeSlot {
  bikeRoot: THREE.Group;
  fallbackGroup: THREE.Group;
  variant: OpenSourceBikeVariant;
  bodyHex: number;
  leanZ?: number;
}

export interface SimpleSceneHandle {
  group: THREE.Group;
  bikeSlots?: KioskBikeSlot[];
  signAtlasOverflow?: boolean;
  dispose: () => void;
}

function makeCanvasTexture(
  textures: THREE.Texture[],
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, cw: number, ch: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  textures.push(tex);
  return tex;
}

/**
 * Photo 1: 1:1 Kampus Dago UNIKOM front parking entrance along Jl. Dipati Ukur
 * (x = -30.8 .. -25.1, z = 34 .. 58).
 * Wide-open paving-block parking vista framed by two mossy Bandung street trees
 * with hanging staghorn ferns (tanduk rusa), leaning utility pole, heavy bundled
 * black overhead cables, low rustic rope-post barrier, left green waiting chairs,
 * and right corner shelter + scooter — zero fake solid blue arch blocking the view.
 */
export function buildKampusDagoFrontParking(
  options: KampusDagoFrontOptions
): SimpleSceneHandle {
  const { y: Y, swY: SW_Y } = options;
  const kz = KAMPUS_DAGO_FRONT_SHIFT_Z;
  const group = new THREE.Group();
  group.name = 'KampusDagoMainGate';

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

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    name?: string,
    castShadow = false
  ): THREE.Mesh => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    if (name) m.name = name;
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Materials
  const pavingMat =
    options.pavingMat ??
    trackMat(new THREE.MeshStandardMaterial({ color: 0xb7b2a4, roughness: 0.9 }));
  const fadedLineMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.88 })
  );
  const mossyBarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: options.barkTexture ? 0xffffff : 0x776d5d,
      map: options.barkTexture,
      roughness: 0.97,
    })
  );
  const mossPatchMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c7742, roughness: 0.92 })
  );
  const kdBotanicalLeafTex = createBotanicalLeafClusterTexture();
  if (kdBotanicalLeafTex) textures.push(kdBotanicalLeafTex);
  const canopyDarkMat = trackMat(createBotanicalFoliageMaterial(kdBotanicalLeafTex, 0x5c8c48, 0.85));
  const canopyMidMat = trackMat(createBotanicalFoliageMaterial(kdBotanicalLeafTex, 0x7cb256, 0.82));
  const canopyLightMat = trackMat(createBotanicalFoliageMaterial(kdBotanicalLeafTex, 0x9ed268, 0.8));
  const fernShieldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c5a3c, roughness: 0.9 })
  );
  const fernFrondMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x97be64,
      roughness: 0.78,
      side: THREE.DoubleSide,
    })
  );
  const poleGalvMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.6 })
  );
  const ropeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc2b294, roughness: 0.92 })
  );
  const rustPostMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.78, metalness: 0.35 })
  );
  const shelterWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.86 })
  );
  const zincMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x78828f, roughness: 0.52, metalness: 0.45 })
  );
  const darkSlateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1f242c, roughness: 0.75 })
  );

  // The curb cut, entrance and painted lines follow the same profile as foot
  // and vehicle movement. Each strip is one mesh, not a staircase of boxes.
  const k = KAMDAG;
  const stations = [k.sidewalk, ...Array.from({ length: GRADE_STEPS + 1 },
    (_, i) => THREE.MathUtils.lerp(k.foot, k.crest, i / GRADE_STEPS))];
  const surface = (x: number) => kamdagDrivewayY(x, SW_Y) + .015;
  function strip(name: string, xs: number[], material: THREE.Material,
    edges: (x: number) => [number, number, number, number]) {
    const pos: number[] = [], uv: number[] = [], indices: number[] = [];
    for (const x of xs) {
      const [y0, z0, y1, z1] = edges(x);
      const i = pos.length / 3, u = (x - k.sidewalk) / (k.crest - k.sidewalk);
      pos.push(x, y0, z0, x, y1, z1);
      uv.push(u, (k.end - z0) / 22.5, u, (k.end - z1) / 22.5);
      if (i) indices.push(i - 2, i - 1, i, i - 1, i + 1, i);
    }
    const geo = trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  strip('KamdagCurbCut', [k.road, k.sidewalk], pavingMat, x => {
    const y = x === k.road ? Y + .003 : surface(x);
    return [y, k.gateNorth, y, k.gateSouth];
  });
  strip('KamdagDriveway', stations, pavingMat, x => [surface(x), HITS.end, surface(x), k.shelter]);
  const concrete = trackMat(new THREE.MeshStandardMaterial({ color: 0x868379, roughness: .96 }));
  strip('KamdagHitsEdge', stations, concrete, x => [SW_Y - .05, HITS.end, surface(x), HITS.end]);
  strip('KamdagShelterEdge', stations, concrete, x => [surface(x), k.shelter, SW_Y - .05, k.shelter]);
  addBox(group, k.crest - k.sidewalk, .14, k.end - k.shelter, (k.sidewalk + k.crest) / 2,
    surface(k.sidewalk) - .07, (k.end + k.shelter) / 2, pavingMat, 'KamdagShelterPad');

  const painted = [-32, ...stations.filter(x => x > -32 && x < -25.8), -25.8];
  for (const z of [43.5 + kz, 46.8 + kz, 50.1 + kz]) {
    strip('KamdagLaneLine', painted, fadedLineMat, x => [surface(x) + .005, z - .06, surface(x) + .005, z + .06]);
  }

  // 2. Two towering hero mossy Bandung street trees with hanging 3D staghorn ferns (tanduk rusa)
  const addStaghornFern = (
    parent: THREE.Object3D,
    fx: number,
    fy: number,
    fz: number,
    rotY: number,
    scale = 1.0
  ) => {
    const fern = new THREE.Group();
    fern.name = 'StaghornFernCluster';
    fern.position.set(fx, fy, fz);
    fern.rotation.y = rotY;

    const shield = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.24 * scale, 10, 8)),
      fernShieldMat
    );
    shield.scale.set(0.6, 1.1, 1.0);
    fern.add(shield);

    for (let i = 0; i < 7; i += 1) {
      const spread = (i - 3) * 0.22;
      const frond = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.11 * scale, 0.82 * scale, 0.025 * scale)),
        fernFrondMat
      );
      frond.position.set(
        -0.12 * scale - Math.abs(spread) * 0.08 * scale,
        -0.38 * scale,
        spread * 0.32 * scale
      );
      frond.rotation.z = -0.26 - (i % 2) * 0.12;
      frond.rotation.x = spread * 0.45;
      fern.add(frond);
    }
    parent.add(fern);
  };

  const addHeroMossyStreetTree = (tx: number, tz: number, seed: number, yardScale?: number) => {
    const tree = new THREE.Group();
    tree.name = `KampusDagoHeroTree_${seed}`;
    tree.position.set(tx, SW_Y, tz);

    // Start every limb inside its parent trunk, and terminate it in the
    // matching crown. Absolute rotations left detached log ends over the path.
    const up = new THREE.Vector3(0,1,0);
    const branch = (a:THREE.Vector3,b:THREE.Vector3,base:number,tip:number,segments=8) => {
      const axis = b.clone().sub(a);
      const geo = trackGeo(new THREE.CylinderGeometry(tip,base,axis.length()+.065,segments,2));
      const p=geo.attributes.position;
      for (let j=0;j<p.count;j++){
        const scale=1+.067*Math.sin(Math.atan2(p.getZ(j),p.getX(j))*5+seed);
        p.setX(j,p.getX(j)*scale);
        p.setZ(j,p.getZ(j)*scale);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo,mossyBarkMat);
      mesh.position.addVectors(a,b).multiplyScalar(.5);
      mesh.quaternion.setFromUnitVectors(up,axis.normalize());
      mesh.receiveShadow=mesh.castShadow=true;
      tree.add(mesh);
    };
    const root = new THREE.Vector3(0,-.17,0);
    const fork = new THREE.Vector3(.18*Math.sin(seed),4.17,.23*Math.cos(seed));
    branch(root,fork,.424,.318,13);
    branch(fork,new THREE.Vector3(.1,9.75,.1),.325,.121,10);
    for (const [i,[x,z]] of [[-1.94,-1.38],[1.55,1.23],[-1.41,1.97],[1.22,-1.91]].entries()) {
      const base = fork.clone();
      base.y+=i*.41;
      const bend = new THREE.Vector3(.61*x,6.49+i*.23,.59*z);
      branch(base,bend,.214,.143);
      branch(bend,new THREE.Vector3(x,9.12,z),.149,.067);
      branch(bend,new THREE.Vector3(x+.52*z,8.74,z-.54*x),.095,.039,6);
    }

    // Vary the overlap and tilt of the leaf clusters without separate lights.
    const kdCrownCardGeo = trackGeo(createCrossedBotanicalCardGeometry(2.8));
    const crownPuffs: [number, number, number, number, number][] = [
      [0, 9.8, 0, 1.55, 0],
      [-1.7, 9.0, -1.4, 1.3, 1],
      [0.95, 9.3, 1.2, 1.15, 2],
      [-1.5, 8.8, 1.7, 1.32, 1],
      [0.9, 9.0, -1.5, 1.12, 0],
      [0.0, 11.1, 0.2, 1.28, 2],
      [-0.85, 10.4, -0.75, 1.2, 1],
      [0.55, 10.3, 0.85, 1.1, 2],
      [-2.1, 9.7, 0.15, 1.18, 0],
      [0.2, 8.7, -2.0, 1.15, 1],
      [-0.3, 8.9, 2.0, 1.18, 2],
      [-0.95, 10.6, 1.15, 1.12, 1],
    ];
    crownPuffs.forEach(([cx, cy, cz, sc, matIdx], ci) => {
      const puff = new THREE.Mesh(
        kdCrownCardGeo,
        matIdx === 0 ? canopyDarkMat : matIdx === 1 ? canopyMidMat : canopyLightMat
      );
      const spread = yardScale ? 1.47 : 1.12;
      puff.scale.set(sc * spread, sc * (yardScale ? .91 : .78), sc * spread);
      puff.position.set(cx, cy, cz);
      puff.rotation.set(((ci % 3) - 1) * 0.22, ci * 1.15 + seed * 0.7, ((ci % 5) - 2) * 0.14);
      puff.castShadow = true;
      tree.add(puff);
    });

    if (yardScale) {
      tree.position.y = (hitsPassageY(tx,tz,SW_Y) ?? (tx<HITS.apron?SW_Y:0)) - .03;
      tree.scale.set(yardScale, yardScale, yardScale);
      tree.rotation.y = seed * 1.37;
      if (seed===4 || seed===6) addStaghornFern(tree, -.39, 3.4, .04, -.12, .82);
      hitsShade.add(tree);
      return;
    }
    // Sidewalk concrete tree planter curb bed + lush botanical groundcover (Image 1 — zero low-poly tufts!)
    addBox(tree, 1.28, 0.24, 3.1, 0, 0.12, 0, rustPostMat);
    addBox(tree, 1.1, 0.26, 2.92, 0, 0.13, 0, mossPatchMat);
    const kdTuftGeo = trackGeo(createCrossedBotanicalCardGeometry(0.42));
    for (let g = 0; g < 10; g += 1) {
      const gx = ((g % 2) * 2 - 1) * 0.34;
      const gz = (Math.floor(g / 2) - 2) * 0.56;
      const tuft = new THREE.Mesh(
        kdTuftGeo,
        g % 2 === 0 ? canopyLightMat : canopyMidMat
      );
      tuft.scale.set(1.15, 0.72, 1.15);
      tuft.position.set(gx, 0.32, gz);
      tuft.rotation.y = g * 0.85;
      tree.add(tuft);
    }

    // Photo 1 iconic hanging staghorn ferns (tanduk rusa) mounted on street-facing (-X) mossy bark
    addStaghornFern(tree, -0.44, 2.55, -0.2, 0.15, 1.16);
    addStaghornFern(tree, -0.4, 2.95, 0.28, -0.25, 1.0);

    group.add(tree);
  };

  const hitsShade = new THREE.Group();
  hitsShade.name = 'HitsShadeTrees';
  group.add(hitsShade);
  HITS.trees.forEach(([x,z,s], i)=>addHeroMossyStreetTree(x,z,4+i,s));
  KAMDAG_PLANTER_Z.forEach((z, i) => addHeroMossyStreetTree(k.sidewalk - .65, z, i + 1));

  // Two pairs of square grey concrete sidewalk cube bollards (0.48m cubes matching Image 1 foreground)
  for (const cz of [34.3, 35.1, k.gateNorth - 1.07, k.gateNorth - .38]) {
    addBox(
      group,
      0.48,
      0.46,
      0.48,
      -30.95 + DIPATI_UKUR_SHIFT_X,
      SW_Y + 0.23,
      cz,
      rustPostMat,
      undefined,
      true
    );
  }

  // The two-sided campus notice lives beside the HITS benches on the same apron.

  // Orange safety traffic cone near campus signboard (Image 2 right)
  const signConeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42 }));
  const signCone = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.13, 0.58, 12)),
    signConeMat
  );
  const cone = new THREE.Group();
  cone.position.set(-27.2, surface(-27.2), 39 + kz);
  cone.rotation.z = Math.atan2(surface(-27) - surface(-27.4), .4);
  signCone.position.y = .342;
  addBox(cone, .40, .052, .40, 0, .026, 0, rustPostMat);
  const coneStripe = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(.048,.069,.086,12)), fadedLineMat
  );
  coneStripe.position.y = .382;
  signCone.castShadow = true;
  cone.add(signCone, coneStripe);
  group.add(cone);

  // 3. Utility poles & heavy bundled black overhead utility cables (z = 19.5 .. 58.0)
  const galvPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.06, 0.085, 7.6, 10)),
    poleGalvMat
  );
  galvPole.position.set(-30.1 + DIPATI_UKUR_SHIFT_X, SW_Y + 3.8, 36.0);
  group.add(galvPole);

  const darkTelecomPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.085, 0.115, 8.8, 10)),
    darkSlateMat
  );
  darkTelecomPole.position.set(-29.9 + DIPATI_UKUR_SHIFT_X, SW_Y + 4.4, 33.1);
  group.add(darkTelecomPole);

  // 4. Low rustic rope-and-post barrier (North segment z=37.4..41.5 + South segment z=49.4..57.0)
  //    Leaves wide vehicle entry driveway (z = 41.5..49.4) completely open!
  const addRopeSegmentGroup = (zs: readonly number[]) => {
    const barrierX = -29.45 + DIPATI_UKUR_SHIFT_X;
    for (let i = 0; i < zs.length; i += 1) {
      const pz = zs[i];
      const post = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.035, 0.042, 0.82, 8)),
        rustPostMat
      );
      post.position.set(barrierX, SW_Y + 0.41, pz);
      group.add(post);

      if (i < zs.length - 1) {
        const nextZ = zs[i + 1];
        const ropeCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(barrierX, SW_Y + 0.68, pz),
          new THREE.Vector3(barrierX, SW_Y + 0.56, (pz + nextZ) * 0.5),
          new THREE.Vector3(barrierX, SW_Y + 0.68, nextZ)
        );
        group.add(
          new THREE.Mesh(
            trackGeo(new THREE.TubeGeometry(ropeCurve, 8, 0.015, 5, false)),
            ropeMat
          )
        );
      }
    }
  };
  addRopeSegmentGroup([37.4 + kz, 39.5 + kz, 41.5 + kz]);
  addRopeSegmentGroup([49.4 + kz, 51.8 + kz, 54.4 + kz, 57.0 + kz]);

  // 5. South corner UNIKOM Kampus Dago Motorcycle Parking Gate Shelter (1:1 Photo 1!)
  //    x = -29.4 + DIPATI_UKUR_SHIFT_X .. -24.8, z = 52.8 + kz .. 58.6 + kz
  const sx = DIPATI_UKUR_SHIFT_X;
  const shelterGroup = new THREE.Group();
  shelterGroup.name = 'KampusDagoMotorcycleGateShelter';

  const signAtlas = createSignAtlas(2048, 2048);

  // Procedural corrugated galvalume/zinc roof texture for the sloped shelter roof
  const shelterRoofTex = makeCanvasTexture(
    textures,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#9ea6ae';
      ctx.fillRect(0, 0, w, h);
      for (let rx = 0; rx < w; rx += 16) {
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(rx, 0, 6, h);
        ctx.fillStyle = 'rgba(30,38,48,0.26)';
        ctx.fillRect(rx + 8, 0, 5, h);
      }
      // Subtle tropical rain streak & leaf stain near eaves
      ctx.fillStyle = 'rgba(72, 66, 52, 0.14)';
      ctx.fillRect(0, 0, w, h * 0.24);
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
    },
    3,
    2
  );
  const shelterRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8dfe6,
      map: shelterRoofTex ?? undefined,
      roughness: 0.46,
      metalness: 0.48,
    })
  );
  const unikomBlueSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x154b9e,
      roughness: 0.42,
      metalness: 0.46,
    })
  );
  const unikomWallWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xedeff2,
      roughness: 0.84,
    })
  );
  const unikomDadoBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0d367d,
      roughness: 0.72,
    })
  );
  const concretePadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa4a6a2,
      roughness: 0.92,
    })
  );
  const ticketBoxOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc96414,
      roughness: 0.46,
      metalness: 0.25,
    })
  );
  const ticketBoxAmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2801a,
      roughness: 0.5,
      metalness: 0.22,
    })
  );
  const milestoneYellowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9a816,
      roughness: 0.74,
    })
  );

  // 5a. Concrete floor pad & gentle ramp curb inside the shelter bay
  const padTopY = SW_Y + 0.02;
  const roofFrontX = -29.38 + sx;
  const roofBackX = -24.82;
  const roofDepthX = roofBackX - roofFrontX;
  const roofCenterX = (roofFrontX + roofBackX) * 0.5;
  const roofCenterZ = 55.65 + kz;
  const roofSpanZ = 5.78;

  addBox(
    shelterGroup,
    roofDepthX,
    0.1,
    5.65,
    roofCenterX,
    padTopY - 0.05,
    55.68 + kz,
    concretePadMat,
    'ParkingGateConcretePad'
  );
  // Dark shadowed rear parking bay ceiling interior backdrop on East-South corner
  addBox(
    shelterGroup,
    0.18,
    3.1,
    2.1,
    -24.92,
    padTopY + 1.55,
    57.35 + kz,
    darkSlateMat
  );

  // 5b. Sloped corrugated galvalume/zinc roof + steel eaves purlins + blue painted cylindrical steel posts
  const roofPlate = addBox(
    shelterGroup,
    roofDepthX,
    0.09,
    roofSpanZ,
    roofCenterX,
    padTopY + 2.98,
    roofCenterZ,
    shelterRoofMat,
    'ParkingGateCorrugatedRoof',
    true
  );
  roofPlate.rotation.z = 0.06; // Gently slopes down toward Jl. Dipati Ukur (-X)

  // Front fascia & corrugated edge trim bar along eaves
  addBox(
    shelterGroup,
    0.1,
    0.12,
    roofSpanZ,
    roofFrontX + 0.06,
    padTopY + 2.74,
    roofCenterZ,
    zincMat
  );
  // Roof purlins & weathered timber eaves rafters supporting the corrugated sheet
  for (const px of [roofFrontX + 1.6, roofCenterX, roofBackX - 0.5]) {
    const t = (px - roofFrontX) / roofDepthX;
    addBox(
      shelterGroup,
      0.08,
      0.09,
      roofSpanZ - 0.12,
      px,
      padTopY + 2.71 + t * 0.45,
      roofCenterZ,
      px === roofBackX - 0.5 ? shelterWoodMat : darkSlateMat
    );
  }

  // Blue painted cylindrical steel support posts (matching Photo 1 front-left & interior posts)
  const bluePostGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.055, 2.86, 10));
  const postPositions: ReadonlyArray<readonly [number, number, number]> = [
    [-29.1 + sx, 53.72 + kz, 2.76],
    [-27.1 + sx, 54.45 + kz, 2.88],
    [-25.05, 53.35 + kz, 3.16],
    [-25.05, 57.6 + kz, 3.16],
  ];
  for (const [px, pz, ph] of postPositions) {
    const post = new THREE.Mesh(bluePostGeo, unikomBlueSteelMat);
    post.scale.y = ph / 2.86;
    post.position.set(px, padTopY + ph * 0.5, pz);
    post.castShadow = true;
    post.receiveShadow = true;
    shelterGroup.add(post);
  }

  // 5c. Giant horizontal banner draped across front eaves:
  //     "KAMPUS UNIKOM / BEBAS ASAP ROKOK" (lime-green), "NO SMOKING AREA !!!" (red), + large No-Smoking icon (white right third)
  const noSmokingBannerTile = signAtlas.addTile(
    768,
    256,
    (ctx, w, h) => {
      const splitX = Math.round(w * 0.72);
      const redTopY = Math.round(h * 0.65);

      // Left upper lime-green band
      const greenGrad = ctx.createLinearGradient(0, 0, 0, redTopY);
      greenGrad.addColorStop(0, '#6db324');
      greenGrad.addColorStop(1, '#79bf2a');
      ctx.fillStyle = greenGrad;
      ctx.fillRect(0, 0, splitX, redTopY);

      // Left lower bright crimson red band
      ctx.fillStyle = '#c81c1c';
      ctx.fillRect(0, redTopY, splitX, h - redTopY);

      // Right third clean off-white vinyl panel
      ctx.fillStyle = '#eef2f5';
      ctx.fillRect(splitX, 0, w - splitX, h);

      // Subtle vertical tarpaulin ripple shading
      for (let vx = 24; vx < w; vx += 78) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
        ctx.fillRect(vx, 0, 18, h);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fillRect(vx + 22, 0, 14, h);
      }

      // Typography on left 72%
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Line 1: KAMPUS UNIKOM (gold-outlined bold letters)
      ctx.font = '900 58px sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#d97706';
      ctx.strokeText('KAMPUS UNIKOM', splitX * 0.5, h * 0.22);
      ctx.fillStyle = '#f2f7b0';
      ctx.fillText('KAMPUS UNIKOM', splitX * 0.5, h * 0.22);

      // Line 2: BEBAS ASAP ROKOK (crisp white bold letters)
      ctx.font = '900 46px sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#365314';
      ctx.strokeText('BEBAS ASAP ROKOK', splitX * 0.5, h * 0.49);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText('BEBAS ASAP ROKOK', splitX * 0.5, h * 0.49);

      // Line 3: NO SMOKING AREA !!! (bright yellow-gold on red)
      ctx.font = '900 46px sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#7f1d1d';
      ctx.strokeText('NO SMOKING AREA !!!', splitX * 0.5, redTopY + (h - redTopY) * 0.52);
      ctx.fillStyle = '#fde047';
      ctx.fillText('NO SMOKING AREA !!!', splitX * 0.5, redTopY + (h - redTopY) * 0.52);

      // Right third: huge bold red circle-slash No Smoking cigarette icon
      const cx = splitX + (w - splitX) * 0.5;
      const cy = h * 0.52;
      const rad = Math.min(w - splitX, h) * 0.4;

      // Diagonal cigarette (tan filter top-left -> white body -> ash tip bottom-right)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI * 0.25);
      // Filter
      ctx.fillStyle = '#c98226';
      ctx.fillRect(-rad * 1.05, -13, rad * 0.62, 26);
      // White paper body
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(-rad * 0.43, -13, rad * 1.28, 26);
      ctx.strokeStyle = '#9ca3af';
      ctx.lineWidth = 2;
      ctx.strokeRect(-rad * 1.05, -13, rad * 1.9, 26);
      // Ash tip
      ctx.fillStyle = '#374151';
      ctx.fillRect(rad * 0.85, -13, rad * 0.22, 26);
      ctx.restore();

      // Wispy smoke curl on right of cigarette tip
      ctx.strokeStyle = '#9ca3af';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx + rad * 0.62, cy + rad * 0.22);
      ctx.bezierCurveTo(cx + rad * 0.88, cy + rad * 0.05, cx + rad * 0.52, cy - rad * 0.2, cx + rad * 0.78, cy - rad * 0.42);
      ctx.stroke();

      // Bold red prohibition circle & diagonal slash
      ctx.strokeStyle = '#c81e1e';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - rad * 0.72, cy + rad * 0.72);
      ctx.lineTo(cx + rad * 0.72, cy - rad * 0.72);
      ctx.stroke();
    },
    { doubleSide: true }
  );
  const bannerMesh = signAtlas.createSignMesh(4.65, 1.02, noSmokingBannerTile, trackGeo);
  bannerMesh.name = 'UnikomNoSmokingBanner';
  bannerMesh.position.set(roofFrontX - 0.015, padTopY + 2.26, 55.22 + kz);
  bannerMesh.rotation.y = -Math.PI / 2;
  shelterGroup.add(bannerMesh);

  // 5d. Raised concrete curb island + 2 tall orange/amber automated parking ticket dispenser boxes
  const islandX = -27.25 + sx;
  const islandZ = 55.98 + kz;
  addBox(
    shelterGroup,
    2.05,
    0.16,
    0.72,
    islandX,
    padTopY + 0.08,
    islandZ,
    concretePadMat,
    'TicketDispenserIsland',
    true
  );

  // Front orange ticket dispenser cabinet
  const frontTicketX = -27.9 + sx;
  addBox(
    shelterGroup,
    0.5,
    1.22,
    0.54,
    frontTicketX,
    padTopY + 0.16 + 0.61,
    islandZ,
    ticketBoxOrangeMat,
    'TicketDispenserFront',
    true
  );
  // Subtle recessed dark dispenser slot & keypad cavity on West face + side service panel bevel
  addBox(
    shelterGroup,
    0.04,
    0.26,
    0.28,
    frontTicketX - 0.25,
    padTopY + 0.98,
    islandZ,
    darkSlateMat
  );
  addBox(
    shelterGroup,
    0.34,
    0.72,
    0.04,
    frontTicketX,
    padTopY + 0.76,
    islandZ + 0.27,
    darkSlateMat
  );

  // Crisp "TAKE TICKET HERE" plaque on front orange ticket dispenser
  const takeTicketTile = signAtlas.addTile(192, 160, (ctx, w, h) => {
    ctx.fillStyle = '#f3ead2';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 32px sans-serif';
    ctx.fillText('TAKE', w * 0.5, h * 0.28);
    ctx.fillText('TICKET', w * 0.5, h * 0.54);
    ctx.fillText('HERE', w * 0.5, h * 0.8);
  });
  const takeTicketFace = signAtlas.createSignMesh(0.24, 0.2, takeTicketTile, trackGeo);
  takeTicketFace.position.set(frontTicketX - 0.262, padTopY + 0.74, islandZ);
  takeTicketFace.rotation.y = -Math.PI / 2;
  shelterGroup.add(takeTicketFace);

  // Rear golden-amber second automated gate cabinet + raised barrier arm inside bay
  const rearTicketX = -26.82 + sx;
  addBox(
    shelterGroup,
    0.48,
    1.18,
    0.5,
    rearTicketX,
    padTopY + 0.16 + 0.59,
    islandZ,
    ticketBoxAmberMat,
    'TicketDispenserRear',
    true
  );
  addBox(
    shelterGroup,
    0.06,
    0.06,
    1.55,
    rearTicketX + 0.18,
    padTopY + 1.06,
    islandZ + 0.85,
    fadedLineMat
  );

  // 5e. Blue concrete-filled bucket bollards + draped dark metal chain barrier
  const bucketGeo = trackGeo(new THREE.CylinderGeometry(0.165, 0.14, 0.38, 12));
  const bucketRimGeo = trackGeo(new THREE.CylinderGeometry(0.175, 0.175, 0.04, 12));
  const bucketConcreteGeo = trackGeo(new THREE.CylinderGeometry(0.155, 0.155, 0.03, 12));
  const addBlueBucket = (bx: number, bz: number) => {
    const b = new THREE.Mesh(bucketGeo, unikomBlueSteelMat);
    b.position.set(bx, padTopY + 0.19, bz);
    b.castShadow = true;
    b.receiveShadow = true;
    const rim = new THREE.Mesh(bucketRimGeo, unikomBlueSteelMat);
    rim.position.set(bx, padTopY + 0.37, bz);
    const cap = new THREE.Mesh(bucketConcreteGeo, concretePadMat);
    cap.position.set(bx, padTopY + 0.38, bz);
    shelterGroup.add(b, rim, cap);
  };

  // Front-left standalone blue bucket bollard with short vertical pipe
  const frontBucketX = -29.12 + sx;
  const frontBucketZ = 54.96 + kz;
  addBlueBucket(frontBucketX, frontBucketZ);
  const bucketPipe = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.024, 0.026, 0.44, 8)),
    unikomBlueSteelMat
  );
  bucketPipe.position.set(frontBucketX, padTopY + 0.58, frontBucketZ);
  shelterGroup.add(bucketPipe);

  // Inner steel divider post behind motorcycle
  const innerChainPost = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.028, 0.94, 8)),
    poleGalvMat
  );
  innerChainPost.position.set(-27.65 + sx, padTopY + 0.47, 54.68 + kz);
  shelterGroup.add(innerChainPost);

  // Draped dark metal chains (left bay & front entry bay)
  const addDrapedChain = (p0: THREE.Vector3, p1: THREE.Vector3, sag: number) => {
    const mid = p0.clone().lerp(p1, 0.5);
    mid.y -= sag;
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
    const chain = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, 12, 0.016, 6, false)),
      darkSlateMat
    );
    shelterGroup.add(chain);
  };
  addDrapedChain(
    new THREE.Vector3(frontBucketX, padTopY + 0.72, frontBucketZ),
    new THREE.Vector3(-29.06 + sx, padTopY + 0.52, 57.06 + kz),
    0.34
  );
  addDrapedChain(
    new THREE.Vector3(-29.1 + sx, padTopY + 0.78, 53.72 + kz),
    new THREE.Vector3(-27.65 + sx, padTopY + 0.82, 54.68 + kz),
    0.16
  );

  // 5f. Right/South white perimeter wall with dark-blue bottom dado stripe + overhanging green vines
  const southWallZ = 58.35 + kz;
  // White upper perimeter wall extending along South edge of shelter
  addBox(
    shelterGroup,
    roofDepthX,
    2.22,
    0.26,
    roofCenterX,
    padTopY + 0.68 + 1.11,
    southWallZ,
    unikomWallWhiteMat,
    'UnikomSouthPerimeterWall',
    true
  );
  // Dark-blue bottom dado stripe along the perimeter wall
  addBox(
    shelterGroup,
    roofDepthX + 0.02,
    0.68,
    0.28,
    roofCenterX,
    padTopY + 0.34,
    southWallZ,
    unikomDadoBlueMat
  );
  // Front-facing West return wall behind the blue U-frame sign stand (matches Photo 1 right backdrop!)
  const wallFaceX = -28.92 + sx;
  addBox(
    shelterGroup,
    0.26,
    2.22,
    1.55,
    wallFaceX,
    padTopY + 0.68 + 1.11,
    57.68 + kz,
    unikomWallWhiteMat,
    undefined,
    true
  );
  addBox(
    shelterGroup,
    0.28,
    0.68,
    1.57,
    wallFaceX,
    padTopY + 0.34,
    57.68 + kz,
    unikomDadoBlueMat
  );
  // Crisp white end corner pier at South edge (z = 58.52 + kz, meeting the colonial villa compound)
  addBox(
    shelterGroup,
    0.5,
    2.96,
    0.38,
    -29.26 + sx,
    padTopY + 1.48,
    58.48 + kz,
    unikomWallWhiteMat,
    undefined,
    true
  );

  // Overhanging lush green vines cascading down top-right edge of the white wall (Photo 1 upper right!)
  const vineCardGeo = trackGeo(createCrossedBotanicalCardGeometry(0.74));
  const vineCoords: ReadonlyArray<readonly [number, number, number, number]> = [
    [-29.28 + sx, padTopY + 2.86, 57.65 + kz, 1.05],
    [-29.22 + sx, padTopY + 2.66, 58.02 + kz, 1.15],
    [-29.32 + sx, padTopY + 2.38, 58.28 + kz, 0.92],
    [-29.15 + sx, padTopY + 2.94, 58.38 + kz, 1.08],
    [-28.85 + sx, padTopY + 2.82, 57.88 + kz, 0.88],
    [-29.18 + sx, padTopY + 2.02, 58.26 + kz, 0.62],
  ];
  vineCoords.forEach(([vx, vy, vz, sc], vi) => {
    const vine = new THREE.Mesh(
      vineCardGeo,
      vi % 2 === 0 ? canopyMidMat : canopyLightMat
    );
    vine.position.set(vx, vy, vz);
    vine.scale.set(sc * 0.85, sc * 1.12, sc * 0.85);
    vine.rotation.set(0.15, vi * 0.9, -0.18);
    shelterGroup.add(vine);
  });

  // 5g. Blue U-shaped tubular steel sign stand in twin blue concrete-filled buckets
  //     holding the weathered white "UNIVERSITAS KOMPUTER INDONESIA · PINTU MASUK" instructions board
  const signStandX = -29.1 + sx;
  const signLeftZ = 57.08 + kz;
  const signRightZ = 57.86 + kz;
  const signMidZ = (signLeftZ + signRightZ) * 0.5;
  addBlueBucket(signStandX, signLeftZ);
  addBlueBucket(signStandX, signRightZ);

  const standLegGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 1.56, 8));
  for (const lz of [signLeftZ, signRightZ]) {
    const leg = new THREE.Mesh(standLegGeo, unikomBlueSteelMat);
    leg.position.set(signStandX, padTopY + 0.36 + 0.78, lz);
    shelterGroup.add(leg);
  }
  // Rounded U-top horizontal bar & curved corners
  const topBar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.024, 0.024, signRightZ - signLeftZ - 0.14, 8)),
    unikomBlueSteelMat
  );
  topBar.rotation.x = Math.PI / 2;
  topBar.position.set(signStandX, padTopY + 1.98, signMidZ);
  shelterGroup.add(topBar);
  const cornerArcGeo = trackGeo(new THREE.TorusGeometry(0.07, 0.024, 6, 8, Math.PI * 0.5));
  const leftCorner = new THREE.Mesh(cornerArcGeo, unikomBlueSteelMat);
  leftCorner.rotation.y = Math.PI / 2;
  leftCorner.rotation.z = Math.PI * 0.5;
  leftCorner.position.set(signStandX, padTopY + 1.91, signLeftZ + 0.07);
  const rightCorner = new THREE.Mesh(cornerArcGeo, unikomBlueSteelMat);
  rightCorner.rotation.y = Math.PI / 2;
  rightCorner.position.set(signStandX, padTopY + 1.91, signRightZ - 0.07);
  shelterGroup.add(leftCorner, rightCorner);

  // Metal backing board + weathered white UNIVERSITAS KOMPUTER INDONESIA · PINTU MASUK texture
  addBox(
    shelterGroup,
    0.032,
    1.34,
    0.76,
    signStandX + 0.01,
    padTopY + 1.24,
    signMidZ,
    unikomWallWhiteMat
  );
  const pintuMasukTile = signAtlas.addTile(256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#e8ebee';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '800 18px sans-serif';
    ctx.fillText('UNIVERSITAS', w * 0.5, 42);
    ctx.font = '900 17px sans-serif';
    ctx.fillText('KOMPUTER INDONESIA', w * 0.5, 64);

    // Weathered emblem/window box in middle
    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(w * 0.2, 86, w * 0.6, 84);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 5;
    ctx.strokeRect(w * 0.2, 86, w * 0.6, 84);
    // Subtle weathering blotches inside box
    ctx.fillStyle = '#334155';
    ctx.fillRect(w * 0.28, 102, 16, 22);
    ctx.fillRect(w * 0.58, 118, 22, 14);

    ctx.fillStyle = '#1e3a8a';
    ctx.font = '800 15px sans-serif';
    ctx.fillText('PINTU MASUK', w * 0.5, 194);

    // Subtle faded street marker scribble matching Photo 1
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * 0.28, 238);
    ctx.bezierCurveTo(w * 0.4, 218, w * 0.56, 254, w * 0.68, 230);
    ctx.stroke();

    // Parking instruction rules at lower third
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '800 12px sans-serif';
    ctx.fillText('HATI-HATI PALANG OTOMATIS', w * 0.5, 286);
    ctx.fillText('TANPA STNK DILARANG MASUK', w * 0.5, 304);
    ctx.fillText('GUNAKAN KUNCI GANDA', w * 0.5, 322);
    ctx.font = '900 13px sans-serif';
    ctx.fillText('PARKIR MOTOR Rp. 1.000,- FLAT', w * 0.5, 344);
  });
  const pintuMasukFace = signAtlas.createSignMesh(0.74, 1.3, pintuMasukTile, trackGeo);
  pintuMasukFace.name = 'UnikomPintuMasukBoard';
  pintuMasukFace.position.set(signStandX - 0.016, padTopY + 1.24, signMidZ);
  pintuMasukFace.rotation.y = -Math.PI / 2;
  shelterGroup.add(pintuMasukFace);

  // 5h. Small yellow "RMJ 2019" roadside concrete milestone block at base of white/blue wall
  const milestoneX = -29.14 + sx;
  const milestoneZ = 58.22 + kz;
  addBox(
    shelterGroup,
    0.18,
    0.54,
    0.2,
    milestoneX,
    padTopY + 0.27,
    milestoneZ,
    milestoneYellowMat,
    'MilestoneRMJ2019',
    true
  );
  const rmjTile = signAtlas.addTile(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e293b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 38px sans-serif';
    ctx.fillText('RMJ', w * 0.5, 42);
    // Small Bandung/Jabar crest shield
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(w * 0.3, 74, w * 0.4, 46);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(w * 0.3, 98, w * 0.4, 22);
    ctx.fillStyle = '#1e293b';
    ctx.font = '900 34px sans-serif';
    ctx.fillText('2019', w * 0.5, 160);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(w * 0.24, 198, w * 0.52, 26);
  });
  const rmjFace = signAtlas.createSignMesh(0.18, 0.5, rmjTile, trackGeo);
  rmjFace.position.set(milestoneX - 0.1, padTopY + 0.27, milestoneZ);
  rmjFace.rotation.y = -Math.PI / 2;
  shelterGroup.add(rmjFace);

  signAtlas.finalize();
  group.add(shelterGroup);

  // 5i. 3 Parked motorcycles (1 dark-red sport/commuter bike inside left shelter bay matching Photo 1 + 2 clear slots)
  //     Directly parented to `group` so existing callers work identically!
  const frontBikeSlots: KioskBikeSlot[] = [];
  const addScooterSlot = (
    sxPos: number,
    szPos: number,
    rotY: number,
    hex: number,
    lean: number,
    variant: OpenSourceBikeVariant = 'MATIC'
  ) => {
    const sGroup = new THREE.Group();
    sGroup.position.set(sxPos, padTopY, szPos);
    sGroup.rotation.y = rotY;
    const fb = new THREE.Group();
    const paintMat = trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.34 }));
    addBox(fb, 0.42, 0.4, 1.72, 0, 0.56, 0, paintMat);
    addBox(fb, 0.46, 0.58, 0.28, 0, 0.86, 0.62, paintMat);
    addBox(fb, 0.64, 0.06, 0.08, 0, 1.12, 0.58, darkSlateMat);
    for (const wz of [0.64, -0.62]) {
      const w = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.25, 0.25, 0.11, 10)),
        darkSlateMat
      );
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.25, wz);
      fb.add(w);
    }
    sGroup.add(fb);
    group.add(sGroup);
    frontBikeSlots.push({
      bikeRoot: sGroup,
      fallbackGroup: fb,
      variant,
      bodyHex: hex,
      leanZ: lean,
    });
  };
  // Photo 1 dark-red sport/commuter motorcycle parked inside left bay behind chain
  addScooterSlot(-28.15 + sx, 54.22 + kz, -0.62, 0x7f1d1d, 0.08, 'SPORT');
  // Two additional commuter scooters neatly tucked inside East-North side of shelter clear of ticket island & chain
  addScooterSlot(-25.95, 53.75 + kz, -0.32, 0x1e293b, -0.06, 'MATIC');
  addScooterSlot(-25.85, 54.95 + kz, -0.4, 0x1d4ed8, 0.07, 'MATIC');

  return {
    group,
    bikeSlots: frontBikeSlots,
    signAtlasOverflow: signAtlas.hasOverflowed(),
    dispose: () => {
      signAtlas.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Photos 2, 3, 4: 1:1 row of 5 iconic Bandung roadside kiosks directly across Jl. Dipati Ukur
 * from Kampus Dago (x = -47.6 front face, extending West, z = 57.8 South down to z = 18.8 North):
 * 1. FAMILY Photocopy + Canon + Grab Jastip + Gerobak Kaca Blue Tarp (z = 57.8..49.2)
 * 2. Kios Hijau 2 Lantai + Tangga Putar Biru + Curved Canopy + Blue Gable Roof (z = 49.2..42.2)
 * 3. METRO Digital P.Copy/Print/Laser 24 Jam + Etalase Kaca + Tangga Besi + GoFood (z = 42.2..34.0)
 * 4. SAMBAL MANGGA CAK KOHAR + L2 Batako DISEWAKAN + AC + Pintu Harmonika (z = 34.0..26.2)
 * 5. Canon imageRUNNER Digital Copier / Printing (z = 26.2..18.8)
 */
export function buildKampusDagoOppositeKiosks(
  options: KampusDagoOppositeKiosksOptions
): SimpleSceneHandle {
  const { swY: SW_Y } = options;
  const group = new THREE.Group();
  group.name = 'KampusDagoOppositeKiosks';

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

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    name?: string,
    castShadow = false
  ): THREE.Mesh => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    if (name) m.name = name;
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const addEastPlane = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    name?: string
  ): THREE.Mesh => {
    const p = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, h)), mat);
    p.position.set(x, y, z);
    p.rotation.y = Math.PI / 2;
    if (name) p.name = name;
    parent.add(p);
    return p;
  };

  // Shared procedural textures
  const zincTex = makeCanvasTexture(
    textures,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#7c858f';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(x, 0, 6, h);
        ctx.fillStyle = 'rgba(20,25,30,0.22)';
        ctx.fillRect(x + 8, 0, 5, h);
      }
      ctx.fillStyle = 'rgba(110, 74, 48, 0.14)';
      ctx.fillRect(0, h * 0.65, w, h * 0.35);
    },
    3,
    1
  );

  const batakoTex = makeCanvasTexture(
    textures,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#9ca3af';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 3;
      const rows = 8;
      const rh = h / rows;
      for (let r = 0; r < rows; r += 1) {
        const y = r * rh;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
        const off = r % 2 === 0 ? 0 : 32;
        for (let x = off; x < w; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + rh);
          ctx.stroke();
        }
      }
    },
    3,
    2
  );

  const harmonikaTex = makeCanvasTexture(
    textures,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 14) {
        ctx.fillStyle = '#292524';
        ctx.fillRect(x, 0, 8, h);
        ctx.fillStyle = '#44403c';
        ctx.fillRect(x + 8, 0, 2, h);
      }
    },
    2,
    1
  );

  // Shared materials
  const weatheredPlasterMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcfd3d0, roughness: 0.9 })
  );
  const whiteWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xedf1f4, roughness: 0.78 })
  );
  const limeGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x43a832, roughness: 0.68 })
  );
  const brightGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3f9e2f, roughness: 0.72 })
  );
  const blueGableMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1662b4, roughness: 0.56 })
  );
  const spiralBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2a78b8, roughness: 0.44, metalness: 0.45 })
  );
  const metroRedWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8f2e2b, roughness: 0.84 })
  );
  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.78 })
  );
  const lightWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.82 })
  );
  const darkInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.92 })
  );
  const warmInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b352c,
      emissive: 0x453520,
      emissiveIntensity: 0.28,
      roughness: 0.85,
    })
  );
  const zincRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: zincTex ?? undefined,
      roughness: 0.58,
      metalness: 0.42,
    })
  );
  const batakoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: batakoTex ?? undefined,
      roughness: 0.94,
    })
  );
  const harmonikaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: harmonikaTex ?? undefined,
      roughness: 0.54,
      metalness: 0.52,
    })
  );
  const steelDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.52, metalness: 0.6 })
  );
  const whiteTileMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 })
  );
  const brownCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8a7254,
      transparent: true,
      opacity: 0.76,
      roughness: 0.32,
      side: THREE.DoubleSide,
    })
  );
  const blueTarpMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e88e5, roughness: 0.72, side: THREE.DoubleSide })
  );
  const glassCaseMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xcbe4f0,
      transparent: true,
      opacity: 0.46,
      roughness: 0.12,
      metalness: 0.1,
    })
  );
  const redAccentMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.62 })
  );
  const orangeRackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9532f, roughness: 0.55, metalness: 0.35 })
  );
  const goFoodRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38 })
  );
  const silverMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.65 })
  );

  // Helper: realistic 1:1 GLB commuter scooter slot tucked neatly in front of kiosks (stays x <= -44.2!)
  const kioskBikeSlots: KioskBikeSlot[] = [];
  const addParkedScooter = (
    parent: THREE.Object3D,
    x: number,
    z: number,
    rotY: number,
    bodyHex: number,
    variant: OpenSourceBikeVariant = 'MATIC'
  ) => {
    const s = new THREE.Group();
    s.position.set(x, SW_Y, z);
    s.rotation.y = rotY;
    const fb = new THREE.Group();
    const bMat = trackMat(
      new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.34, metalness: 0.25 })
    );
    addBox(fb, 0.4, 0.4, 1.72, 0, 0.56, 0, bMat);
    addBox(fb, 0.44, 0.56, 0.28, 0, 0.86, 0.62, bMat);
    addBox(fb, 0.62, 0.055, 0.07, 0, 1.1, 0.56, steelDarkMat);
    addBox(fb, 0.36, 0.13, 0.68, 0, 0.82, -0.22, steelDarkMat);
    for (const wz of [0.62, -0.6]) {
      const w = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.11, 10)),
        steelDarkMat
      );
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.24, wz);
      fb.add(w);
    }
    s.add(fb);
    parent.add(s);
    kioskBikeSlots.push({
      bikeRoot: s,
      fallbackGroup: fb,
      variant,
      bodyHex,
      leanZ: 0.07,
    });
  };

  // Helper: glass display case (etalase kaca) stocked with colorful snack/stationery boxes
  const addEtalaseKaca = (parent: THREE.Object3D, x: number, z: number, lenZ: number) => {
    const e = new THREE.Group();
    e.position.set(x, SW_Y, z);
    addBox(e, 0.56, 0.96, lenZ, 0, 0.48, 0, glassCaseMat);
    // Aluminum frame bars
    addBox(e, 0.58, 0.04, lenZ + 0.02, 0, 0.96, 0, silverMetalMat);
    addBox(e, 0.58, 0.06, lenZ + 0.02, 0, 0.03, 0, silverMetalMat);
    addBox(e, 0.54, 0.03, lenZ - 0.04, 0, 0.48, 0, silverMetalMat);
    // Colorful interior stationery/snack stock rows
    const colors = [0xeab308, 0xef4444, 0x3b82f6, 0x22c55e, 0xf97316];
    const count = Math.max(3, Math.floor(lenZ / 0.34));
    for (let i = 0; i < count; i += 1) {
      const iz = -lenZ * 0.4 + (i / Math.max(1, count - 1)) * lenZ * 0.8;
      const itemMat = trackMat(
        new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.65 })
      );
      addBox(e, 0.32, 0.16, 0.22, 0, 0.62, iz, itemMat);
      addBox(e, 0.34, 0.18, 0.24, 0, 0.22, iz, itemMat);
    }
    parent.add(e);
  };

  const frontX = -47.6;

  // =========================================================================
  // KIOS 1: FAMILY PHOTOCOPY + CANON + GRAB JASTIP + GEROBAK BLUE TARP (z = 57.8..49.2)
  // =========================================================================
  const familyGroup = new THREE.Group();
  familyGroup.name = 'KiosFamilyPhotocopy';
  const famZ = 53.5;
  addBox(familyGroup, 10.2, 6.4, 8.6, frontX - 5.1, SW_Y + 3.2, famZ, weatheredPlasterMat, undefined, true);
  // Open shop recess
  addBox(familyGroup, 1.4, 2.75, 7.6, frontX - 0.65, SW_Y + 1.4, famZ, warmInteriorMat);
  // Red shop columns & interior photocopy machines
  for (const pz of [57.2, 54.4, 51.8, 49.6]) {
    addBox(familyGroup, 0.24, 2.8, 0.24, frontX - 0.08, SW_Y + 1.4, pz, redAccentMat);
  }
  addBox(familyGroup, 0.72, 0.95, 1.1, frontX - 0.9, SW_Y + 0.48, 55.4, whiteWallMat);
  addBox(familyGroup, 0.72, 0.95, 1.1, frontX - 0.9, SW_Y + 0.48, 52.8, whiteWallMat);
  // Orange-red metal corner rack/stair on right edge (Photo 2!)
  addBox(familyGroup, 0.32, 2.1, 1.4, frontX - 0.1, SW_Y + 1.25, 50.6, orangeRackMat);

  // Wide overhanging sloped corrugated zinc roof
  const famRoof = addBox(familyGroup, 12.2, 0.16, 8.9, frontX - 4.8, SW_Y + 6.55, famZ, zincRoofMat, undefined, true);
  famRoof.rotation.z = -0.14;

  // Giant faded red vinyl banner "FAMILY" (Photo 2)
  const familyBannerTex = makeCanvasTexture(textures, 768, 384, (ctx, w, h) => {
    ctx.fillStyle = '#b9382e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, 0, w, 32);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 96px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('FAMILY', 56, 125);
    ctx.font = '700 26px sans-serif';
    ctx.fillText('Melayani :', 68, 178);
    ctx.font = '600 22px sans-serif';
    ctx.fillText('• Photo Copy   • Laminating', 52, 224);
    ctx.fillText('• Jilid Hard   • Jilid Soft', 52, 260);
    ctx.fillText('• Cetak Photo  • Jilid Ring Kawat', 52, 296);
    ctx.fillText('• ATK, DLL', 52, 332);
    ctx.fillText('Laminating', 470, 120);
    ctx.fillText('Jilid Hard / Soft', 470, 165);
    ctx.fillText('Cetak Photo', 470, 210);
    ctx.fillText('Jilid Ring Kawat', 470, 255);
    ctx.fillText('ATK, DLL', 470, 300);
  });
  const familyBannerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: familyBannerTex ?? undefined, roughness: 0.72 })
  );
  addEastPlane(familyGroup, 7.6, 2.55, frontX + 0.35, SW_Y + 4.45, famZ, familyBannerMat);

  // 3 white/red Canon lightboxes on left + yellow-green Grab Jastip sign on right (Photo 2)
  const canonSmallTex = makeCanvasTexture(textures, 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c62828';
    ctx.font = '900 44px serif';
    ctx.textAlign = 'center';
    ctx.fillText('Canon', w * 0.5, 52);
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '700 18px sans-serif';
    ctx.fillText('imageRUNNER', w * 0.5, 82);
    ctx.fillText('DIGITAL COPIER', w * 0.5, 106);
  });
  const canonSmallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: canonSmallTex ?? undefined, roughness: 0.55 })
  );
  for (const cz of [56.6, 55.2, 53.8]) {
    addBox(familyGroup, 0.16, 0.78, 1.24, frontX + 0.25, SW_Y + 2.68, cz, whiteWallMat);
    addEastPlane(familyGroup, 1.2, 0.74, frontX + 0.34, SW_Y + 2.68, cz, canonSmallMat);
  }
  const jastipTex = makeCanvasTexture(textures, 384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#d9f99d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 140, w, 52);
    ctx.fillStyle = '#14532d';
    ctx.font = '700 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Family Photocopy 122', w * 0.5, 48);
    ctx.font = '900 32px sans-serif';
    ctx.fillText('Grab Jastip', w * 0.5, 102);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px sans-serif';
    ctx.fillText('JASTIP KAMPUS DU', w * 0.5, 172);
  });
  const jastipMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: jastipTex ?? undefined, roughness: 0.45 })
  );
  addBox(familyGroup, 0.18, 1.15, 2.25, frontX + 0.28, SW_Y + 2.68, 51.3, whiteWallMat);
  addEastPlane(familyGroup, 2.2, 1.1, frontX + 0.38, SW_Y + 2.68, 51.3, jastipMat);

  // Iconic Photo 2 street food cart (Gerobak Kaca) topped with bright BLUE TARP & 2 stones!
  const gerobak = new THREE.Group();
  gerobak.name = 'GerobakKacaBlueTarp';
  gerobak.position.set(frontX + 1.25, SW_Y, 51.4);
  addBox(gerobak, 0.78, 0.72, 1.56, 0, 0.54, 0, weatheredPlasterMat, undefined, true);
  addBox(gerobak, 0.74, 0.72, 1.5, 0, 1.26, 0, glassCaseMat);
  // Corner frame uprights
  for (const [gx, gz] of [
    [-0.36, -0.74],
    [0.36, -0.74],
    [-0.36, 0.74],
    [0.36, 0.74],
  ] as const) {
    addBox(gerobak, 0.05, 1.68, 0.05, gx, 0.9, gz, silverMetalMat);
  }
  // Blue tarp roof draped over top + 2 stone weights on top (Photo 2!)
  const tarp = addBox(gerobak, 1.12, 0.05, 1.88, 0.02, 1.78, 0, blueTarpMat);
  tarp.rotation.z = -0.1;
  addBox(gerobak, 0.16, 0.1, 0.14, 0.14, 1.85, 0.46, weatheredPlasterMat);
  addBox(gerobak, 0.14, 0.09, 0.16, -0.1, 1.86, -0.42, weatheredPlasterMat);
  // Cart wheels
  for (const wz of [-0.55, 0.55]) {
    const cw = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 10)),
      steelDarkMat
    );
    cw.rotation.z = Math.PI / 2;
    cw.position.set(0.32, 0.18, wz);
    gerobak.add(cw);
  }
  familyGroup.add(gerobak);
  addParkedScooter(familyGroup, frontX + 1.3, 55.2, 1.1, 0x1e293b, 'SCOOPY_RETRO');

  group.add(familyGroup);

  // =========================================================================
  // KIOS 2: KIOS HIJAU 2 LANTAI + TANGGA PUTAR BIRU + ATAP PELANA BIRU (z = 49.2..42.2)
  // =========================================================================
  const hijauGroup = new THREE.Group();
  hijauGroup.name = 'KiosHijauTanggaBiru';
  const hijZ = 45.7;

  // Ground floor vibrant lime-green concrete block + recessed open shopfront
  addBox(hijauGroup, 9.8, 3.45, 7.0, frontX - 4.9, SW_Y + 1.725, hijZ, limeGreenMat, undefined, true);
  addBox(hijauGroup, 1.6, 2.55, 4.4, frontX - 0.72, SW_Y + 1.32, hijZ - 0.15, warmInteriorMat);
  // Blue metal folding door jambs & brown doorway curtain inside
  for (const jz of [hijZ - 2.38, hijZ + 2.08]) {
    addBox(hijauGroup, 0.24, 2.58, 0.26, frontX - 0.04, SW_Y + 1.34, jz, blueGableMat);
  }
  addBox(hijauGroup, 0.14, 2.25, 1.6, frontX - 0.85, SW_Y + 1.18, hijZ + 0.45, darkWoodMat);
  addBox(hijauGroup, 0.42, 0.48, 0.42, frontX - 0.85, SW_Y + 0.24, hijZ - 0.95, lightWoodMat);
  // White tiled entrance step + raised green concrete block on right (Photo 2!)
  addBox(hijauGroup, 1.5, 0.12, 5.2, frontX + 0.65, SW_Y + 0.06, hijZ - 0.1, whiteTileMat);
  addBox(hijauGroup, 1.55, 0.44, 0.92, frontX + 0.72, SW_Y + 0.22, 42.68, limeGreenMat);

  // 2nd Floor white plaster room with dark-wood center panel door + 2 tall multi-pane windows
  addBox(hijauGroup, 8.8, 3.05, 6.8, frontX - 5.4, SW_Y + 4.95, hijZ, whiteWallMat, undefined, true);
  // Lime-green balcony parapet + blue metal railing
  addBox(hijauGroup, 0.22, 0.55, 6.8, frontX - 0.12, SW_Y + 3.72, hijZ, limeGreenMat);
  addBox(hijauGroup, 0.12, 0.88, 1.6, frontX - 0.12, SW_Y + 4.25, 42.7, spiralBlueMat);
  addBox(hijauGroup, 0.12, 0.62, 1.4, frontX - 0.12, SW_Y + 4.1, 47.4, spiralBlueMat);
  // Center wooden panel door + flanking tall wood-framed windows
  addBox(hijauGroup, 0.16, 2.15, 1.05, frontX - 0.95, SW_Y + 4.68, hijZ, darkWoodMat);
  for (const wz of [hijZ - 1.55, hijZ + 1.55]) {
    addBox(hijauGroup, 0.14, 1.85, 0.95, frontX - 0.95, SW_Y + 4.82, wz, darkWoodMat);
    addBox(hijauGroup, 0.17, 1.58, 0.72, frontX - 0.93, SW_Y + 4.82, wz, darkInteriorMat);
  }

  // Signature UNIKOM-blue painted gable roof pediment (atap pelana biru, Photo 2!)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-3.65, 0);
  gableShape.lineTo(0, 1.58);
  gableShape.lineTo(3.65, 0);
  gableShape.closePath();
  const gableGeo = trackGeo(
    new THREE.ExtrudeGeometry(gableShape, { depth: 9.8, bevelEnabled: false })
  );
  const gableMesh = new THREE.Mesh(gableGeo, whiteWallMat);
  gableMesh.rotation.y = Math.PI / 2;
  gableMesh.position.set(frontX - 10.0, SW_Y + 6.45, hijZ);
  hijauGroup.add(gableMesh);
  // Bold blue gable fascia trim beams & overhanging blue roof slopes
  const roofSlopeL = addBox(hijauGroup, 10.6, 0.18, 4.15, frontX - 5.1, SW_Y + 7.22, hijZ + 1.88, blueGableMat, undefined, true);
  roofSlopeL.rotation.x = 0.4;
  const roofSlopeR = addBox(hijauGroup, 10.6, 0.18, 4.15, frontX - 5.1, SW_Y + 7.22, hijZ - 1.88, blueGableMat, undefined, true);
  roofSlopeR.rotation.x = -0.4;
  addBox(hijauGroup, 0.24, 0.28, 7.5, frontX + 0.18, SW_Y + 6.42, hijZ, blueGableMat);

  // Curved arched brown translucent canopy awning on slender black steel posts (Photo 2!)
  const canopySegs = 5;
  const canopySpanZ = 6.9;
  for (let i = 0; i < canopySegs; i += 1) {
    const tm = (i + 0.5) / canopySegs;
    const cz = hijZ - canopySpanZ * 0.5 + tm * canopySpanZ;
    const archY = Math.sin(tm * Math.PI) * 0.62;
    const seg = addBox(
      hijauGroup,
      2.35,
      0.06,
      canopySpanZ / canopySegs + 0.08,
      frontX + 1.1,
      SW_Y + 3.12 + archY,
      cz,
      brownCanopyMat
    );
    seg.rotation.x = (tm - 0.5) * 0.52;
  }
  for (const pz of [49.0, 42.4]) {
    addBox(hijauGroup, 0.06, 3.12, 0.06, frontX + 2.15, SW_Y + 1.56, pz, steelDarkMat);
  }

  // Signature 3D Exterior Blue Metal Spiral Staircase (TanggaPutarBiruKios, Photo 2!)
  const spiralStair = new THREE.Group();
  spiralStair.name = 'TanggaPutarBiruKios';
  spiralStair.position.set(frontX + 0.72, SW_Y, 48.15);
  const centerPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 3.65, 10)),
    spiralBlueMat
  );
  centerPole.position.y = 1.825;
  spiralStair.add(centerPole);
  for (let step = 0; step < 11; step += 1) {
    const ang = (step / 11) * Math.PI * 2.15;
    const sy = 0.24 + step * 0.3;
    const tread = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.045, 0.26)), spiralBlueMat);
    tread.position.set(Math.cos(ang) * 0.36, sy, Math.sin(ang) * 0.36);
    tread.rotation.y = -ang;
    const baluster = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.85, 6)),
      spiralBlueMat
    );
    baluster.position.set(Math.cos(ang) * 0.66, sy + 0.42, Math.sin(ang) * 0.66);
    spiralStair.add(tread, baluster);
  }
  hijauGroup.add(spiralStair);
  addParkedScooter(hijauGroup, frontX + 1.25, 45.8, -0.25, 0x111827);

  group.add(hijauGroup);

  // =========================================================================
  // KIOS 3: METRO DIGITAL P.COPY / PRINT / LASER 24 JAM (z = 42.2..34.0, Photos 3 & 4)
  // =========================================================================
  const metroGroup = new THREE.Group();
  metroGroup.name = 'KiosMetroPrinting';
  const metZ = 38.1;

  // Ground floor + dark red/terracotta 2nd floor with green-framed windows
  addBox(metroGroup, 9.8, 3.45, 8.2, frontX - 4.9, SW_Y + 1.725, metZ, weatheredPlasterMat, undefined, true);
  addBox(metroGroup, 9.6, 3.1, 8.2, frontX - 5.0, SW_Y + 4.95, metZ, metroRedWallMat, undefined, true);
  const metroRoof = addBox(metroGroup, 11.4, 0.16, 8.4, frontX - 4.6, SW_Y + 6.6, metZ, zincRoofMat, undefined, true);
  metroRoof.rotation.z = -0.12;
  // L2 green-framed windows & wooden balcony railing (Photo 3!)
  for (const wz of [40.4, 38.6, 36.8]) {
    addBox(metroGroup, 0.12, 1.35, 1.25, frontX - 0.15, SW_Y + 4.95, wz, brightGreenMat);
    addBox(metroGroup, 0.16, 1.12, 1.02, frontX - 0.13, SW_Y + 4.95, wz, darkInteriorMat);
  }
  addBox(metroGroup, 0.1, 0.1, 7.6, frontX + 0.02, SW_Y + 4.25, metZ, lightWoodMat);

  // Deep open shop interior + yellow/red "METRO CIPTA PRINTING" header
  addBox(metroGroup, 1.6, 2.75, 6.4, frontX - 0.72, SW_Y + 1.4, metZ + 0.5, darkInteriorMat);
  const metroIntTex = makeCanvasTexture(textures, 512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7f1d1d';
    ctx.font = '900 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('METRO CIPTA PRINTING', w * 0.5, 58);
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 24px sans-serif';
    ctx.fillText('FOTOCOPY • PRINT LASER • JILID • ATK', w * 0.5, 102);
  });
  const metroIntMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: metroIntTex ?? undefined, roughness: 0.5 })
  );
  addEastPlane(metroGroup, 4.4, 0.82, frontX + 0.04, SW_Y + 2.86, metZ + 0.2, metroIntMat);

  // Giant Navy-Blue & White Banner "METRO" with curled white corner flaps (Photos 3 & 4!)
  const metroBannerTex = makeCanvasTexture(textures, 768, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1e2b58';
    ctx.fillRect(0, 0, w, h);
    // White folded/curled tarp corners on left & right matching Photos 3 & 4
    ctx.fillStyle = '#e5e7eb';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(118, 0);
    ctx.lineTo(0, 155);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w, 0);
    ctx.lineTo(w - 115, 0);
    ctx.lineTo(w, 165);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ef4444';
    ctx.font = '900 54px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('METRO', w * 0.45, 62);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('• Print Warna / Laser', 130, 118);
    ctx.fillText('• Print Skripsi / Tugas', 130, 152);
    ctx.fillText('• Cetak Foto / Poster', 130, 186);
    ctx.fillText('• Jilid Hard Cover', 405, 118);
    ctx.fillText('• Jilid Soft / Ring Kawat', 405, 152);
    ctx.fillText('• Laminating / Scan', 405, 186);
  });
  const metroBannerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: metroBannerTex ?? undefined, roughness: 0.62 })
  );
  addBox(metroGroup, 2.25, 0.1, 7.8, frontX + 1.1, SW_Y + 3.42, metZ + 0.1, zincRoofMat);
  addEastPlane(metroGroup, 7.6, 1.72, frontX + 2.24, SW_Y + 4.18, metZ + 0.1, metroBannerMat);
  for (const pz of [41.9, 34.4]) {
    addBox(metroGroup, 0.06, 3.45, 0.06, frontX + 2.15, SW_Y + 1.725, pz, steelDarkMat);
  }

  // Left weathered white/red "Canon imageRUNNER ADVANCE" lightbox (Photo 3!)
  const canonAdvTex = makeCanvasTexture(textures, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e7e5e4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '900 56px serif';
    ctx.textAlign = 'center';
    ctx.fillText('Canon', w * 0.5, 92);
    ctx.fillStyle = '#1f2937';
    ctx.font = '700 28px sans-serif';
    ctx.fillText('imageRUNNER', w * 0.5, 150);
    ctx.font = '800 32px sans-serif';
    ctx.fillText('ADVANCE', w * 0.5, 196);
  });
  const canonAdvMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: canonAdvTex ?? undefined, roughness: 0.52 })
  );
  addBox(metroGroup, 0.18, 1.18, 1.52, frontX + 1.05, SW_Y + 2.65, 41.2, weatheredPlasterMat);
  addEastPlane(metroGroup, 1.48, 1.14, frontX + 1.16, SW_Y + 2.65, 41.2, canonAdvMat);

  // 3 Glass display counters (etalase kaca) along front porch (Photos 3 & 4!)
  addEtalaseKaca(metroGroup, frontX + 0.52, 40.9, 1.45);
  addEtalaseKaca(metroGroup, frontX + 0.52, 39.2, 1.55);
  addEtalaseKaca(metroGroup, frontX + 0.52, 37.3, 1.55);

  // Tall black/blue standing signboard: METRO DIGITAL P.COPY PRINT LASER 24 JAM (Photos 3 & 4)
  const metroStandTex = makeCanvasTexture(textures, 256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#ef4444';
    ctx.font = '900 46px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('METRO', w * 0.5, 72);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 34px sans-serif';
    ctx.fillText('DIGITAL', w * 0.5, 152);
    ctx.fillText('P.COPY', w * 0.5, 212);
    ctx.fillText('PRINT', w * 0.5, 272);
    ctx.fillText('LASER', w * 0.5, 332);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(46, 378, 164, 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px sans-serif';
    ctx.fillText('24 JAM', w * 0.5, 440);
  });
  const metroStandMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: metroStandTex ?? undefined, roughness: 0.48 })
  );
  addBox(metroGroup, 0.14, 2.15, 0.96, frontX + 1.65, SW_Y + 1.55, 35.2, steelDarkMat);
  addEastPlane(metroGroup, 0.92, 2.1, frontX + 1.74, SW_Y + 1.55, 35.2, metroStandMat);

  // Steep dark-grey metal straight staircase in right gap (z = 34.4) + circular red GoFood sign!
  const stairGroup = new THREE.Group();
  stairGroup.position.set(frontX + 0.35, SW_Y, 34.35);
  for (let s = 0; s < 10; s += 1) {
    addBox(stairGroup, 0.24, 0.045, 0.78, 0.78 - s * 0.15, 0.28 + s * 0.31, 0, steelDarkMat);
  }
  const rail = addBox(stairGroup, 3.6, 0.05, 0.05, 0.1, 2.35, 0.4, steelDarkMat);
  rail.rotation.z = -1.08;
  metroGroup.add(stairGroup);

  const goFoodDisc = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 18)),
    goFoodRedMat
  );
  goFoodDisc.rotation.x = Math.PI / 2;
  goFoodDisc.position.set(frontX + 2.05, SW_Y + 2.35, 34.05);
  metroGroup.add(goFoodDisc);

  addParkedScooter(metroGroup, frontX + 1.45, 36.4, 0.55, 0x1d4ed8, 'MATIC');
  addParkedScooter(metroGroup, frontX + 1.55, 37.6, 0.45, 0x1f2937, 'MAXI');

  group.add(metroGroup);

  // =========================================================================
  // KIOS 4: SAMBAL MANGGA CAK KOHAR + L2 BATAKO DISEWAKAN + HARMONIKA (z = 34.0..26.2)
  // =========================================================================
  const koharGroup = new THREE.Group();
  koharGroup.name = 'KiosSambalManggaCakKohar';
  const kohZ = 30.1;

  // Ground floor lime-green piers + dark folding steel harmonika shutter gate (Photo 4!)
  addBox(koharGroup, 9.6, 3.35, 7.8, frontX - 4.8, SW_Y + 1.675, kohZ, brightGreenMat, undefined, true);
  addBox(koharGroup, 0.25, 2.65, 5.4, frontX + 0.02, SW_Y + 1.35, kohZ, harmonikaMat);
  addBox(koharGroup, 1.2, 0.1, 6.2, frontX + 0.55, SW_Y + 0.05, kohZ, whiteTileMat);

  // Yellow & red fascia strip "SAMBAL MANGGA CAK KOHAR CABANG UNPAD" above gate
  const koharSubTex = makeCanvasTexture(textures, 512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#fde047';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '900 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SAMBAL MANGGA CAK KOHAR CABANG UNPAD', w * 0.5, h * 0.52);
  });
  const koharSubMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: koharSubTex ?? undefined, roughness: 0.55 })
  );
  addEastPlane(koharGroup, 6.2, 0.52, frontX + 0.14, SW_Y + 2.95, kohZ, koharSubMat);

  // 2nd Floor unfinished raw grey exposed concrete-block (batako) wall + DISEWAKAN + AC unit (Photo 4!)
  addBox(koharGroup, 9.4, 3.05, 7.6, frontX - 4.9, SW_Y + 4.85, kohZ, batakoMat, undefined, true);
  const koharRoof = addBox(koharGroup, 11.4, 0.16, 7.9, frontX - 4.6, SW_Y + 6.45, kohZ, zincRoofMat, undefined, true);
  koharRoof.rotation.z = -0.1;
  // Dark shuttered L2 window + white balcony pipes + AC outdoor condenser
  addBox(koharGroup, 0.18, 1.2, 1.4, frontX - 0.16, SW_Y + 4.9, kohZ + 1.6, darkInteriorMat);
  addBox(koharGroup, 0.36, 0.56, 0.78, frontX + 0.08, SW_Y + 5.15, kohZ - 2.1, whiteWallMat);
  addBox(koharGroup, 0.38, 0.38, 0.38, frontX + 0.1, SW_Y + 5.15, kohZ - 1.98, steelDarkMat);
  for (const pz of [33.4, 26.8]) {
    addBox(koharGroup, 0.08, 3.0, 0.08, frontX + 0.55, SW_Y + 4.9, pz, whiteWallMat);
  }
  const disewakanTex = makeCanvasTexture(textures, 256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DISEWAKAN', w * 0.5, 62);
    ctx.fillStyle = '#fde047';
    ctx.font = '700 22px sans-serif';
    ctx.fillText('HUBUNGI KAMI', w * 0.5, 116);
  });
  const disewakanMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: disewakanTex ?? undefined, roughness: 0.65 })
  );
  addEastPlane(koharGroup, 1.55, 0.95, frontX - 0.12, SW_Y + 5.0, kohZ, disewakanMat);

  // Huge Cream-White Banner: "SAMBAL MANGGA CAK KOHAR" (Photos 3 & 4!)
  const koharBannerTex = makeCanvasTexture(textures, 768, 288, (ctx, w, h) => {
    ctx.fillStyle = '#f5f2e6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#9ca3af';
    ctx.font = '900 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('"SAMBAL MANGGA CAK KOHAR"', w * 0.5, 68);
    ctx.fillStyle = '#1e5a78';
    ctx.font = '800 34px sans-serif';
    ctx.fillText('Bebek Goreng   •   Ayam Goreng', w * 0.5, 134);
    ctx.fillText('Pecel Lele  •  Soto Ayam  •  Soto Kikil', w * 0.5, 186);
    ctx.fillStyle = '#475569';
    ctx.font = '700 22px sans-serif';
    ctx.fillText('Jl. Dipati Ukur No. 122 A Bandung 40132', w * 0.5, 246);
  });
  const koharBannerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: koharBannerTex ?? undefined, roughness: 0.68 })
  );
  addBox(koharGroup, 2.0, 0.1, 7.6, frontX + 0.95, SW_Y + 3.28, kohZ, zincRoofMat);
  addEastPlane(koharGroup, 7.45, 2.05, frontX + 1.98, SW_Y + 4.3, kohZ, koharBannerMat);

  // High projecting vertical green-bordered corner signboard on left edge (Photo 4!)
  addBox(koharGroup, 0.95, 2.4, 0.14, frontX + 2.05, SW_Y + 5.45, 33.85, brightGreenMat);

  group.add(koharGroup);

  // =========================================================================
  // KIOS 5: CANON IMAGERUNNER DIGITAL COPIER / PRINTING (z = 26.2..18.8, Photo 4 right)
  // =========================================================================
  const canonGroup = new THREE.Group();
  canonGroup.name = 'KiosCanonDigitalCopier';
  const canZ = 22.5;

  addBox(canonGroup, 9.6, 5.8, 7.4, frontX - 4.8, SW_Y + 2.9, canZ, weatheredPlasterMat, undefined, true);
  addBox(canonGroup, 1.4, 2.65, 5.6, frontX - 0.65, SW_Y + 1.35, canZ, darkInteriorMat);
  // Green framing piers + red fascia strip "DIGITAL PRINTING & COPY"
  for (const pz of [25.8, 19.2]) {
    addBox(canonGroup, 0.28, 2.95, 0.42, frontX + 0.04, SW_Y + 1.48, pz, brightGreenMat);
  }
  addBox(canonGroup, 0.18, 0.45, 6.8, frontX + 0.14, SW_Y + 2.75, canZ, redAccentMat);
  addBox(canonGroup, 1.95, 0.1, 7.2, frontX + 0.95, SW_Y + 3.05, canZ, zincRoofMat);

  // Double stacked Canon imageRUNNER DIGITAL COPIER lightboxes on right edge (Photo 4 far right!)
  const canonLargeTex = makeCanvasTexture(textures, 512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 84px serif';
    ctx.textAlign = 'center';
    ctx.fillText('Canon', w * 0.5, 96);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = '800 36px sans-serif';
    ctx.fillText('imageRUNNER', w * 0.5, 158);
    ctx.fillText('DIGITAL COPIER', w * 0.5, 208);
  });
  const canonLargeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: canonLargeTex ?? undefined, roughness: 0.45 })
  );
  for (const cy of [SW_Y + 4.85, SW_Y + 3.55]) {
    addBox(canonGroup, 0.2, 1.18, 2.75, frontX + 1.85, cy, 20.4, whiteWallMat);
    addEastPlane(canonGroup, 2.68, 1.12, frontX + 1.97, cy, 20.4, canonLargeMat);
  }
  addParkedScooter(canonGroup, frontX + 1.45, 24.4, 0.72, 0x0f172a, 'SCOOPY_RETRO');
  addParkedScooter(canonGroup, frontX + 1.5, 21.8, 0.6, 0x334155, 'MATIC');

  group.add(canonGroup);

  return {
    group,
    bikeSlots: kioskBikeSlots,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
