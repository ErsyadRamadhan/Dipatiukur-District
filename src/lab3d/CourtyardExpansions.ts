import * as THREE from 'three';
import { COURTYARD_SOUTH_OFFSET } from './labLayout';

function makeSafeCanvas(
  w: number,
  h: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return null;
  }
  if (!ctx) return null;
  return { canvas, ctx };
}

function makeCanvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface CourtyardExpansionHandle {
  staticGroup: THREE.Group;
  dynamicGroup: THREE.Group;
  interactables: THREE.Object3D[];
  update: (timeSec: number, hitsRadioStation: number) => void;
  dispose: () => void;
}

/** HITS Radio, pos satpam and the kiosks beside the lab. The classroom wing lives in Kamdag. */
export function buildCourtyardExpansions(): CourtyardExpansionHandle {
  const S = COURTYARD_SOUTH_OFFSET;

  const staticGroup = new THREE.Group();
  staticGroup.name = 'CourtyardExpansionsStatic';
  const dynamicGroup = new THREE.Group();
  dynamicGroup.name = 'CourtyardExpansionsDynamic';
  const interactables: THREE.Object3D[] = [];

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
    receiveShadow = true
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  };

  // Shared materials
  const whiteWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeff3f7, roughness: 0.86, metalness: 0.02 })
  );
  const creamTileMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6e4dc, roughness: 0.58, metalness: 0.04 })
  );
  const unikomBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1656b6, roughness: 0.52, metalness: 0.08 })
  );
  const darkAluMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.42, metalness: 0.55 })
  );
  const silverAluMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.34, metalness: 0.65 })
  );
  const clearGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.34,
    })
  );
  const deskWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb98552, roughness: 0.62, metalness: 0.04 })
  );
  const ceilingLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff8e7,
      emissiveIntensity: 1.35,
      roughness: 0.25,
    })
  );
  const projectorGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x93c5fd,
      emissiveIntensity: 0.42,
      roughness: 0.3,
    })
  );

  // =========================================================================
  // 2. ENTERABLE INTERIOR: GEDUNG HITS RADIO 103.9 FM BROADCAST STUDIO
  // Ground floor of GedungHitsRadio: X = -20.2 .. -13.0, Z = 13.6 .. 17.5 + S (24.5), Y = 0 .. 3.35
  // Open East entrance doorway at x = -13.0, z = 17.4 .. 19.0
  // =========================================================================
  const radioStatic = new THREE.Group();
  radioStatic.name = 'HitsRadioStudioInterior';
  const rMinX = -20.2;
  const rMaxX = -13.0;
  const rMinZ = 13.6;
  const rMaxZ = 17.5 + S; // 24.5
  const rMidX = (rMinX + rMaxX) * 0.5; // -16.6
  const rH = 3.35;

  const studioWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.65, metalness: 0.04 })
  );
  const acousticFoamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262933, roughness: 0.94, metalness: 0.02 })
  );
  const acousticAccentMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.88, metalness: 0.04 })
  );
  const studioConsoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x141820, roughness: 0.36, metalness: 0.42 })
  );
  const radioOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42, metalness: 0.1 })
  );

  // Warm wood floor & studio ceiling (L-shaped: main studio z = 13.6..19.1 + South-East vestibule x = -16.8..-13.0, z = 19.1..24.5)
  const rMainEndZ = 19.1;
  const rMainDepth = rMainEndZ - rMinZ; // 5.5
  const rMainMidZ = (rMinZ + rMainEndZ) * 0.5; // 16.35
  addBox(radioStatic, 7.2, 0.08, rMainDepth, rMidX, 0.04, rMainMidZ, studioWoodMat, false, true);
  addBox(radioStatic, 7.2, 0.14, rMainDepth, rMidX, rH - 0.07, rMainMidZ, acousticFoamMat, false, true);
  addBox(radioStatic, 3.8, 0.08, rMaxZ - rMainEndZ, -14.9, 0.04, (rMainEndZ + rMaxZ) * 0.5, studioWoodMat, false, true);
  addBox(radioStatic, 3.8, 0.14, rMaxZ - rMainEndZ, -14.9, rH - 0.07, (rMainEndZ + rMaxZ) * 0.5, acousticFoamMat, false, true);

  // Hollow perimeter walls (L-shaped West wall clears recessed alcove x = -20.2..-16.8, z = 22.7..24.5;
  // South shared wall at z = 24.5 has 1.6m connecting doorway x = -16.8..-15.2 into compact Pos Satpam)
  addBox(radioStatic, 0.24, rH, rMainDepth, rMinX + 0.12, rH * 0.5, rMainMidZ, whiteWallMat, true, true);
  addBox(radioStatic, 3.4, rH, 0.24, -18.5, rH * 0.5, rMainEndZ - 0.12, whiteWallMat, true, true);
  addBox(radioStatic, 0.24, rH, rMaxZ - rMainEndZ, -16.68, rH * 0.5, (rMainEndZ + rMaxZ) * 0.5, whiteWallMat, true, true);
  addBox(radioStatic, 7.2, rH, 0.24, rMidX, rH * 0.5, rMinZ + 0.12, whiteWallMat, true, true);
  addBox(radioStatic, 2.2, rH, 0.24, -14.1, rH * 0.5, rMaxZ - 0.12, whiteWallMat, true, true);
  addBox(radioStatic, 1.6, 0.95, 0.24, -16.0, rH - 0.475, rMaxZ - 0.12, whiteWallMat, true, true);
  addBox(radioStatic, 0.08, 2.4, 0.28, -16.78, 1.2, rMaxZ - 0.12, darkAluMat);
  addBox(radioStatic, 0.08, 2.4, 0.28, -15.22, 1.2, rMaxZ - 0.12, darkAluMat);
  addBox(radioStatic, 1.64, 0.08, 0.28, -16.0, 2.4, rMaxZ - 0.12, darkAluMat);
  // East wall north of doorway (z = 13.6 .. 17.4) & south of doorway (z = 19.0 .. 24.5) + header
  addBox(radioStatic, 0.24, rH, 17.4 - rMinZ, rMaxX - 0.12, rH * 0.5, (rMinZ + 17.4) * 0.5, whiteWallMat, true, true);
  addBox(radioStatic, 0.24, rH, 5.5, rMaxX - 0.12, rH * 0.5, 21.75, whiteWallMat, true, true);
  addBox(radioStatic, 0.24, 0.95, 1.6, rMaxX - 0.12, rH - 0.475, 18.2, whiteWallMat, true, true);
  // Sleek dark-aluminum doorway frame + glass door propped open inward
  addBox(radioStatic, 0.28, 2.4, 0.08, rMaxX - 0.12, 1.2, 17.42, darkAluMat);
  addBox(radioStatic, 0.28, 2.4, 0.08, rMaxX - 0.12, 1.2, 18.98, darkAluMat);
  addBox(radioStatic, 0.28, 0.08, 1.64, rMaxX - 0.12, 2.4, 18.2, darkAluMat);
  addBox(radioStatic, 0.96, 2.26, 0.05, rMaxX - 0.62, 1.15, 17.48, clearGlassMat);

  // Acoustic foam treatment panels lining West (North block z <= 21.5) and North studio walls
  for (let pz = rMinZ + 1.2; pz <= rMainEndZ - 1.2; pz += 1.6) {
    addBox(radioStatic, 0.08, 2.1, 1.25, rMinX + 0.28, 1.65, pz, pz % 3.2 < 1.6 ? acousticFoamMat : acousticAccentMat);
  }
  for (let px = rMinX + 1.2; px <= rMaxX - 1.2; px += 1.5) {
    addBox(radioStatic, 1.2, 2.0, 0.08, px, 1.65, rMinZ + 0.28, acousticFoamMat);
  }

  // Acoustic glass control-room booth partition splitting vocal booth (North z: 12.2..15.8) from live DJ room!
  addBox(radioStatic, 5.2, 1.0, 0.18, rMidX - 0.6, 0.5, 15.8, acousticFoamMat, true, true);
  addBox(radioStatic, 5.2, 0.65, 0.18, rMidX - 0.6, 3.02, 15.8, acousticFoamMat, true, true);
  const acousticGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.9, 1.72, 0.06)), clearGlassMat);
  acousticGlass.position.set(rMidX - 0.6, 1.85, 15.8);
  radioStatic.add(acousticGlass);
  addBox(radioStatic, 0.1, 1.74, 0.2, rMidX - 3.05, 1.85, 15.8, darkAluMat);
  addBox(radioStatic, 0.1, 1.74, 0.2, rMidX + 1.85, 1.85, 15.8, darkAluMat);

  // Studio ceiling warm lights
  addBox(radioStatic, 1.4, 0.05, 0.35, rMidX, rH - 0.16, 18.2, ceilingLightMat);
  addBox(radioStatic, 1.2, 0.05, 0.35, rMidX - 0.4, rH - 0.16, 14.0, ceilingLightMat);

  // Broadcast Desk + Audio Mixer Console (tucked cleanly inside z <= 18.8: x = -16.8, z = 17.5)
  const deskX = -16.8;
  const deskZ = 17.5;
  addBox(radioStatic, 1.45, 0.78, 2.4, deskX, 0.39, deskZ, studioConsoleMat, true, true);
  addBox(radioStatic, 1.52, 0.06, 2.5, deskX, 0.8, deskZ, deskWoodMat, true, true);

  // Interactive Broadcast Mixer Console (clickable / E-interactable -> switch 103.9 FM radio channel!)
  const mixerMesh = addBox(radioStatic, 0.68, 0.14, 1.25, deskX + 0.18, 0.89, deskZ, studioConsoleMat, true, true);
  mixerMesh.name = 'HitsRadioMixerConsole';
  mixerMesh.userData = { part: 'HITS_RADIO_CONSOLE' };
  interactables.push(mixerMesh);

  // Mixer fader channels + colorful EQ knobs
  for (let fi = 0; fi < 6; fi += 1) {
    const fz = deskZ - 0.45 + fi * 0.18;
    addBox(radioStatic, 0.22, 0.02, 0.025, deskX + 0.28, 0.97, fz, silverAluMat);
    addBox(radioStatic, 0.045, 0.045, 0.05, deskX + 0.24 + (fi % 3) * 0.04, 0.985, fz, radioOrangeMat);
  }

  // Dual Studio Monitor Speakers + Dual Articulated Broadcast Boom Microphones
  for (const sz of [deskZ - 0.95, deskZ + 0.95]) {
    addBox(radioStatic, 0.34, 0.44, 0.32, deskX - 0.38, 1.05, sz, darkAluMat, true, true);
    const woofer = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12)), radioOrangeMat);
    woofer.rotation.z = Math.PI / 2;
    woofer.position.set(deskX - 0.2, 0.98, sz);
    radioStatic.add(woofer);
  }
  for (const mz of [deskZ - 0.62, deskZ + 0.62]) {
    // Articulated boom arm + broadcast condenser mic
    addBox(radioStatic, 0.04, 0.52, 0.04, deskX - 0.22, 1.08, mz, darkAluMat);
    const arm = addBox(radioStatic, 0.48, 0.035, 0.035, deskX + 0.02, 1.32, mz, darkAluMat);
    arm.rotation.z = -0.18;
    const micBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.18, 10)), silverAluMat);
    micBody.rotation.z = Math.PI / 2.6;
    micBody.position.set(deskX + 0.25, 1.24, mz);
    const popFilter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.015, 12)), acousticFoamMat);
    popFilter.rotation.z = Math.PI / 2;
    popFilter.position.set(deskX + 0.34, 1.24, mz);
    radioStatic.add(micBody, popFilter);
  }

  // Studio wall branding banner behind broadcast desk
  const studioWallCanvas = makeSafeCanvas(512, 192);
  if (studioWallCanvas) {
    const { canvas, ctx } = studioWallCanvas;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 0, 512, 16);
    ctx.fillRect(0, 176, 512, 16);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.font = '900 44px Arial, sans-serif';
    ctx.fillText('HITS RADIO 103.9 FM', 256, 88);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText('BANDUNG CAMPUS BROADCAST STUDIO', 256, 134);
    const tex = trackTex(makeCanvasTexture(canvas));
    const banner = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.05, 1.05, 2.4)),
      trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }))
    );
    banner.position.set(rMinX + 0.34, 1.85, deskZ);
    radioStatic.add(banner);
  }

  // Dynamic glowing ON AIR sign + live animated VU meter LED bars inside dynamicGroup!
  const onAirMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.6,
      roughness: 0.25,
    })
  );
  const onAirCanvas = makeSafeCanvas(256, 96);
  let onAirFaceMat = onAirMat;
  if (onAirCanvas) {
    const { canvas, ctx } = onAirCanvas;
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#fecaca';
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, 244, 84);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 44px Arial, sans-serif';
    ctx.fillText('ON AIR', 128, 64);
    const tex = trackTex(makeCanvasTexture(canvas));
    onAirFaceMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        emissive: 0xef4444,
        emissiveMap: tex,
        emissiveIntensity: 1.4,
        roughness: 0.22,
      })
    );
  }
  // Inside above vocal booth glass + outside above East studio entrance!
  const onAirInterior = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.32, 0.12)), onAirFaceMat);
  onAirInterior.name = 'HitsRadioOnAirSign';
  onAirInterior.position.set(rMidX - 0.6, 2.86, 15.92);
  const onAirExterior = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.32, 0.95)), onAirFaceMat);
  onAirExterior.name = 'HitsRadioOnAirExteriorSign';
  onAirExterior.position.set(rMaxX + 0.04, 2.74, 18.2);
  dynamicGroup.add(onAirInterior, onAirExterior);

  // Animated 5-bar mixer VU equalizer LEDs
  const vuBars: THREE.Mesh[] = [];
  const vuGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 1.2 })
  );
  const vuAmberMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 1.2 })
  );
  const vuBarGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.16, 0.08));
  for (let bi = 0; bi < 5; bi += 1) {
    const bar = new THREE.Mesh(vuBarGeo, bi >= 3 ? vuAmberMat : vuGreenMat);
    bar.position.set(deskX - 0.02, 1.0, deskZ - 0.32 + bi * 0.16);
    dynamicGroup.add(bar);
    vuBars.push(bar);
  }

  staticGroup.add(radioStatic);

  // 2B. UNIFIED COMPACT POS SATPAM SECURITY ROOM BEHIND HITS RADIO (X = -16.62..-13.18, Z = 24.5..31.52)
  const satpamInterior = new THREE.Group();
  satpamInterior.name = 'PosSatpamUnifiedInterior';
  addBox(satpamInterior, 3.44, 0.08, 7.02, -14.9, 0.04, 28.01, creamTileMat, false, true);
  addBox(satpamInterior, 3.44, 0.12, 7.02, -14.9, 3.19, 28.01, whiteWallMat, false, true);
  addBox(satpamInterior, 1.4, 0.05, 0.36, -14.9, 3.11, 28.0, ceilingLightMat);
  // Security Guard Desk & Monitor Console (East-South corner, leaves central walkway wide open!)
  addBox(satpamInterior, 2.2, 0.76, 0.85, -14.6, 0.38, 29.6, studioConsoleMat, true, true);
  addBox(satpamInterior, 2.28, 0.06, 0.92, -14.6, 0.79, 29.6, deskWoodMat, true, true);
  // Dual CCTV Monitors facing North/West + Guard Office Chair
  for (const mx of [-15.05, -14.15]) {
    addBox(satpamInterior, 0.62, 0.38, 0.05, mx, 1.06, 29.75, darkAluMat, true);
    addBox(satpamInterior, 0.56, 0.32, 0.02, mx, 1.06, 29.72, projectorGlowMat);
  }
  addBox(satpamInterior, 0.52, 0.44, 0.48, -14.6, 0.44, 30.35, studioConsoleMat, true);
  addBox(satpamInterior, 0.52, 0.52, 0.08, -14.6, 0.88, 30.56, acousticAccentMat, true);
  // Wall Key Cabinet & Schedule Board on new West Wall (x = -16.58)
  addBox(satpamInterior, 0.14, 0.82, 0.65, -16.58, 1.55, 27.6, silverAluMat, true);
  addBox(satpamInterior, 0.06, 0.95, 1.8, -16.62, 1.62, 29.4, whiteWallMat);
  staticGroup.add(satpamInterior);

  // =========================================================================
  // 3. OPEN LORONG -> FOTOKOPIAN & KIOS KOPI KAMPUS UNIKOM
  // Extends North past LORONG (z = 4.5) into X = -11.6 .. -7.6, Z = -1.6 .. 4.5
  // =========================================================================
  const kiosGroup = new THREE.Group();
  kiosGroup.name = 'LorongFotokopiKiosKopi';

  const concreteFloorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9, metalness: 0.02 })
  );
  const kiosCounterMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.62, metalness: 0.04 })
  );
  const copierBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.14 })
  );
  const paperWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 })
  );
  const coffeeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.35 })
  );
  const teaMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, transparent: true, opacity: 0.86 })
  );
  const awningStripeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.65 })
  );
  const redAccentMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 })
  );

  // Extended paved Lorong floor reaching the Kios (-11.6 .. -7.6, z = -1.6 .. 4.6)
  addBox(kiosGroup, 4.2, 0.06, 6.4, -9.6, 0.03, 1.5, concreteFloorMat, false, true);
  // Cozy perimeter walls enclosing the Kios alcove cleanly behind Old Kelas (-10.2) & beside Lab (-7.6)
  addBox(kiosGroup, 4.2, 3.25, 0.24, -9.6, 1.625, -1.6, whiteWallMat, true, true);
  addBox(kiosGroup, 0.24, 3.25, 6.2, -11.6, 1.625, 1.5, whiteWallMat, true, true);
  // Sloped corrugated awning canopy spanning the Lorong kiosk bay
  const kiosAwning = addBox(kiosGroup, 4.35, 0.1, 6.5, -9.6, 3.22, 1.55, awningStripeMat, true, true);
  kiosAwning.rotation.x = 0.06;
  // Warm ceiling light under canopy
  addBox(kiosGroup, 1.2, 0.06, 0.28, -9.2, 3.05, 1.8, ceilingLightMat);

  // Crisp Hanging Signboard visible straight down the 2.6m LORONG!
  const kiosSignCanvas = makeSafeCanvas(512, 160);
  if (kiosSignCanvas) {
    const { canvas, ctx } = kiosSignCanvas;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 160);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, 512, 22);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 138, 512, 22);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 34px Arial, sans-serif';
    ctx.fillText('FOTOKOPI & KIOS KOPI', 256, 74);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 21px Arial, sans-serif';
    ctx.fillText('PRINT TUGAS · JILID · KOPI & ES TEH', 256, 114);
    const tex = trackTex(makeCanvasTexture(canvas));
    const signMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.55, 0.72, 0.08)),
      trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.36 }))
    );
    signMesh.position.set(-8.9, 2.72, 4.35);
    kiosGroup.add(signMesh);
  }

  // Service counter along back North end (z = -0.35, x = -11.2 .. -7.8)
  addBox(kiosGroup, 3.4, 0.92, 0.78, -9.5, 0.46, -0.35, kiosCounterMat, true, true);
  addBox(kiosGroup, 3.46, 0.06, 0.84, -9.5, 0.94, -0.35, deskWoodMat, true, true);

  // 3A. Detailed 3D Multifunction Photocopier / Printer (Left side of Kios: x = -10.55, z = 0.75) -> INTERACTABLE!
  const copierRoot = new THREE.Group();
  copierRoot.name = 'LorongPhotocopierMachine';
  copierRoot.position.set(-10.55, 0.06, 0.75);
  const copierBase = addBox(copierRoot, 0.76, 0.84, 0.72, 0, 0.42, 0, copierBodyMat, true, true);
  const copierLid = addBox(copierRoot, 0.78, 0.14, 0.74, 0, 0.92, 0, darkAluMat, true, true);
  addBox(copierRoot, 0.62, 0.14, 0.05, 0, 0.24, 0.36, silverAluMat);
  addBox(copierRoot, 0.62, 0.14, 0.05, 0, 0.46, 0.36, silverAluMat);
  // Side output tray with freshly printed A4 sheets
  addBox(copierRoot, 0.26, 0.03, 0.34, 0.48, 0.72, 0, darkAluMat);
  addBox(copierRoot, 0.22, 0.04, 0.28, 0.48, 0.75, 0, paperWhiteMat);
  // Green ready LED
  addBox(copierRoot, 0.08, 0.03, 0.03, 0.22, 0.86, 0.37, vuGreenMat);
  copierBase.userData = { part: 'COURTYARD_KIOS_PRINT' };
  copierLid.userData = { part: 'COURTYARD_KIOS_PRINT' };
  interactables.push(copierBase, copierLid);
  kiosGroup.add(copierRoot);

  // Stacks of A4 paper reams & printed Modul Praktikum on counter left
  addBox(kiosGroup, 0.28, 0.14, 0.22, -10.55, 1.04, -0.35, paperWhiteMat, true, true);
  addBox(kiosGroup, 0.28, 0.14, 0.22, -10.22, 1.04, -0.35, paperWhiteMat, true, true);
  addBox(kiosGroup, 0.24, 0.05, 0.32, -10.55, 1.13, -0.35, unikomBlueMat);

  // 3B. Kios Kopi & Es Teh Display Counter (Right side: x = -8.55, z = -0.35) -> INTERACTABLE!
  const coffeeCase = addBox(kiosGroup, 1.25, 0.56, 0.54, -8.55, 1.25, -0.35, clearGlassMat);
  addBox(kiosGroup, 1.28, 0.04, 0.58, -8.55, 1.54, -0.35, silverAluMat);
  // Red hot water thermos + iced tea dispenser + coffee cups
  const thermos = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 0.42, 12)), redAccentMat);
  thermos.position.set(-9.4, 1.18, -0.4);
  const teaJar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.13, 0.38, 12)), teaMat);
  teaJar.position.set(-8.9, 1.16, -0.35);
  const coffeeCup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.042, 0.13, 10)), coffeeMat);
  coffeeCup.position.set(-8.32, 1.03, -0.22);
  const coffeeCup2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.042, 0.13, 10)), paperWhiteMat);
  coffeeCup2.position.set(-8.12, 1.03, -0.22);
  coffeeCase.userData = { part: 'COURTYARD_KIOS_COFFEE' };
  thermos.userData = { part: 'COURTYARD_KIOS_COFFEE' };
  teaJar.userData = { part: 'COURTYARD_KIOS_COFFEE' };
  interactables.push(coffeeCase, thermos, teaJar);
  kiosGroup.add(thermos, teaJar, coffeeCup, coffeeCup2);

  // Two casual plastic stools in front of the coffee counter
  for (const sx of [-9.35, -8.35]) {
    addBox(kiosGroup, 0.34, 0.44, 0.34, sx, 0.25, 0.72, unikomBlueMat, true, true);
  }

  staticGroup.add(kiosGroup);

  const update = (timeSec: number, hitsRadioStation: number) => {
    const isRadioOn = hitsRadioStation > 0;
    const pulse = isRadioOn ? 1.1 + Math.sin(timeSec * 3.6) * 0.45 : 0.12;
    onAirFaceMat.emissiveIntensity = pulse;

    for (let i = 0; i < vuBars.length; i += 1) {
      const targetScale = isRadioOn
        ? 0.25 + Math.abs(Math.sin(timeSec * (5.2 + i * 1.7) + i * 1.3)) * 1.15
        : 0.12;
      vuBars[i].scale.y = targetScale;
      vuBars[i].position.y = 0.96 + targetScale * 0.08;
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { staticGroup, dynamicGroup, interactables, update, dispose };
}
