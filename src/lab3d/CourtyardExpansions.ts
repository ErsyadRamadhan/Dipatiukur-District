import * as THREE from 'three';
import {
  COURTYARD_L2_FLOOR_Y,
  COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
  COURTYARD_SOUTH_OFFSET,
  COURTYARD_PARKING_Y,
} from './labLayout';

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

/**
 * Builds the 3 walkable campus map expansions:
 * 1) L2 Classroom / Sekretariat Legislatif UNIKOM (inside UnikomTwoStoryBuilding North Wing L2)
 * 2) Enterable Gedung Hits Radio 103.9 FM Broadcast Studio (ground floor of GedungHitsRadio)
 * 3) Open Lorong -> Fotokopi & Kios Kopi Kampus UNIKOM (North end of 2.6m LORONG beside Lab)
 */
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
  const chairBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.68, metalness: 0.06 })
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
  // 1. H-SHAPED L2 CAMPUS COMPLEX MATCHING USER'S FLOOR PLAN DIAGRAM
  //    TANGGA -> Skybridge (x: 23.45..27.60, z: 44.40..51.50)
  //    LEFT WING  (x: 24.40..36.00, z: 33.60..44.40): Left TERAS + KELAS 201 + KELAS 202
  //    RIGHT WING (x: 24.20..45.20, z: 51.50..62.60): Right TERAS + WC L2 + KELAS 203 + KELAS 204
  // =========================================================================
  const kelasL2Group = new THREE.Group();
  kelasL2Group.name = 'KelasL2SekretariatLegislatif';
  kelasL2Group.position.z = COURTYARD_RAMP_AND_CLASS_SHIFT_Z;
  const kFloorY = COURTYARD_L2_FLOOR_Y;
  const kWallH = 3.38;
  const kWallMidY = kFloorY + kWallH * 0.5;

  const wcTileMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdce7ee, roughness: 0.42, metalness: 0.06 })
  );
  const wcWallTileMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6f1f8, roughness: 0.28, metalness: 0.08 })
  );
  const wcCeramicMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfafcff, roughness: 0.2, metalness: 0.05 })
  );

  // Reusable room door plaque builder (rotated to face either South +Z or North -Z onto Teras corridor)
  const addRoomPlaque = (
    parent: THREE.Object3D,
    title: string,
    subtitle: string,
    px: number,
    pz: number,
    faceNorth = false
  ) => {
    const pCanvas = makeSafeCanvas(512, 128);
    if (!pCanvas) return;
    const { canvas, ctx } = pCanvas;
    ctx.fillStyle = '#0b4ba8';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.fillText(title, 256, 54);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 21px Arial, sans-serif';
    ctx.fillText(subtitle, 256, 94);
    const tex = trackTex(makeCanvasTexture(canvas));
    const plaque = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.2, 0.52, 0.06)),
      trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }))
    );
    plaque.position.set(px, kFloorY + 2.86, pz);
    if (faceNorth) plaque.rotation.y = Math.PI;
    parent.add(plaque);
  };

  // Shared whiteboard texture for L2 classrooms
  let sharedWbTex: THREE.CanvasTexture | null = null;
  const wbCanvas = makeSafeCanvas(768, 320);
  if (wbCanvas) {
    const { canvas, ctx } = wbCanvas;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 768, 320);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 760, 312);
    ctx.fillStyle = '#0046a8';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.fillText('SEKRETARIAT LEGISLATIF & PASCA SARJANA UNIKOM', 30, 52);
    ctx.fillStyle = '#1e293b';
    ctx.font = '20px Arial, sans-serif';
    ctx.fillText('Agenda Perkuliahan Lantai 2:', 32, 102);
    ctx.fillStyle = '#334155';
    ctx.font = '18px Arial, sans-serif';
    ctx.fillText('• 09:00  Rapat Pleno Mahasiswa & Praktikum Sistem Operasi', 44, 138);
    ctx.fillText('• 13:00  Seminar Arsitektur Komputer & Firmware UEFI/BIOS', 44, 172);
    ctx.fillText('• 15:30  Diskusi Terbuka Kampus Dipati Ukur Bandung', 44, 206);
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 3;
    ctx.strokeRect(520, 95, 210, 140);
    ctx.fillStyle = '#0369a1';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('POST -> BIOS -> OS', 536, 155);
    ctx.fillText('UNIKOM BANDUNG', 546, 192);
    sharedWbTex = trackTex(makeCanvasTexture(canvas));
  }

  // Aluminum doorway frame helper on a corridor wall along Z
  const addCorridorDoorFrame = (parent: THREE.Object3D, doorMinX: number, doorMaxX: number, wallZ: number) => {
    const midX = (doorMinX + doorMaxX) * 0.5;
    addBox(parent, 0.08, 2.36, 0.24, doorMinX + 0.02, kFloorY + 1.18, wallZ, darkAluMat);
    addBox(parent, 0.08, 2.36, 0.24, doorMaxX - 0.02, kFloorY + 1.18, wallZ, darkAluMat);
    addBox(parent, doorMaxX - doorMinX + 0.08, 0.08, 0.24, midX, kFloorY + 2.36, wallZ, darkAluMat);
  };

  let seatIdx = 0;
  const populateL2Classroom = (
    roomGroup: THREE.Group,
    centerX: number,
    frontWallZ: number,
    doorFacing: 'SOUTH' | 'NORTH'
  ) => {
    const dir = doorFacing === 'SOUTH' ? 1 : -1; // +1 means whiteboard on North wall (facing +Z); -1 means whiteboard on South wall (facing -Z)

    if (sharedWbTex) {
      const wbMesh = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.8, 1.36, 0.05)),
        trackMat(new THREE.MeshStandardMaterial({ map: sharedWbTex, roughness: 0.24, metalness: 0.05 }))
      );
      wbMesh.position.set(centerX - dir * 0.5, kFloorY + 1.66, frontWallZ + dir * 0.14);
      if (dir === -1) wbMesh.rotation.y = Math.PI;
      roomGroup.add(wbMesh);
      addBox(roomGroup, 2.84, 0.06, 0.12, centerX - dir * 0.5, kFloorY + 0.96, frontWallZ + dir * 0.18, silverAluMat);
    }

    // Ceiling projector + screen
    addBox(roomGroup, 0.08, 0.52, 0.08, centerX, kFloorY + kWallH - 0.26, frontWallZ + dir * 3.1, silverAluMat);
    addBox(roomGroup, 0.42, 0.15, 0.34, centerX, kFloorY + kWallH - 0.56, frontWallZ + dir * 3.1, whiteWallMat);
    addBox(roomGroup, 1.1, 0.98, 0.04, centerX + dir * 1.55, kFloorY + 1.7, frontWallZ + dir * 0.15, projectorGlowMat);
    addBox(roomGroup, 1.18, 0.07, 0.08, centerX + dir * 1.55, kFloorY + 2.22, frontWallZ + dir * 0.16, darkAluMat);

    // Overhead ceiling LED troffers
    for (const dOff of [2.2, 5.4]) {
      addBox(roomGroup, 1.1, 0.05, 0.42, centerX - 1.2, kFloorY + kWallH - 0.03, frontWallZ + dir * dOff, ceilingLightMat);
      addBox(roomGroup, 1.1, 0.05, 0.42, centerX + 1.2, kFloorY + kWallH - 0.03, frontWallZ + dir * dOff, ceilingLightMat);
    }

    // Lecturer podium desk
    addBox(roomGroup, 1.25, 0.76, 0.68, centerX - dir * 1.25, kFloorY + 0.38, frontWallZ + dir * 1.35, deskWoodMat, true, true);
    addBox(roomGroup, 0.42, 0.03, 0.28, centerX - dir * 1.25, kFloorY + 0.78, frontWallZ + dir * 1.35, darkAluMat);

    // 6 Student desks + clickable chairs facing whiteboard
    const deskCols = [centerX - 1.15, centerX + 1.15];
    const deskOffsets = [3.05, 4.7, 6.35];
    for (const dOff of deskOffsets) {
      const rz = frontWallZ + dir * dOff;
      for (const cx of deskCols) {
        addBox(roomGroup, 1.32, 0.06, 0.62, cx, kFloorY + 0.74, rz, deskWoodMat, true, true);
        for (const lx of [-0.56, 0.56]) {
          addBox(roomGroup, 0.05, 0.72, 0.52, cx + lx, kFloorY + 0.36, rz, darkAluMat);
        }

        const chairZ = rz + dir * 0.52;
        const chairGroup = new THREE.Group();
        chairGroup.name = `KelasL2Chair-${seatIdx}`;
        chairGroup.position.set(cx, kFloorY, chairZ);
        if (dir === -1) chairGroup.rotation.y = Math.PI;
        const seatPose = {
          x: cx,
          y: kFloorY + 1.24,
          z: chairZ + COURTYARD_RAMP_AND_CLASS_SHIFT_Z,
          yaw: dir === 1 ? 0 : Math.PI,
          floor: 2 as const,
        };
        const seatMesh = addBox(chairGroup, 0.46, 0.06, 0.44, 0, 0.45, 0, chairBlueMat, true, true);
        const backMesh = addBox(chairGroup, 0.46, 0.44, 0.05, 0, 0.7, 0.2, chairBlueMat, true, true);
        for (const [clx, clz] of [
          [-0.2, -0.18],
          [0.2, -0.18],
          [-0.2, 0.18],
          [0.2, 0.18],
        ] as const) {
          addBox(chairGroup, 0.04, 0.44, 0.04, clx, 0.22, clz, darkAluMat);
        }
        seatMesh.userData = { part: 'COURTYARD_KELAS_SEAT', seatPose };
        backMesh.userData = { part: 'COURTYARD_KELAS_SEAT', seatPose };
        interactables.push(seatMesh, backMesh);
        roomGroup.add(chairGroup);
        seatIdx += 1;
      }
    }
  };

  // --- Center Skybridge Parapets (East edge facing inner courtyard + stairhead West return) ---
  addBox(kelasL2Group, 0.18, 0.92, 7.1, 27.52, kFloorY + 0.46, 47.95, unikomBlueMat, false, true);
  addBox(kelasL2Group, 0.18, 0.92, 0.52, 23.48, kFloorY + 0.46, 44.66, unikomBlueMat, false, true);

  // =========================================================================
  // LEFT WING (worldX: 24.40 .. 36.00, worldZ: 33.60 .. 44.40)
  // Left TERAS (z: 41.60 .. 44.40) + KELAS 201 (x: 24.40..30.20) + KELAS 202 (x: 30.20..36.00)
  // =========================================================================
  const leftTerasGroup = new THREE.Group();
  leftTerasGroup.name = 'KelasL2LeftTeras';
  // Continuous floor & roof slab spanning Left TERAS + KELAS 201 + KELAS 202
  addBox(leftTerasGroup, 11.6, 0.34, 10.8, 30.2, kFloorY - 0.17, 39.0, creamTileMat, false, true);
  addBox(leftTerasGroup, 11.8, 0.26, 11.0, 30.2, kFloorY + kWallH + 0.13, 39.0, whiteWallMat, true, true);
  // Signature UNIKOM blue horizontal bands on flush West facade (x = 24.38)
  addBox(leftTerasGroup, 0.14, 0.56, 10.84, 24.38, COURTYARD_PARKING_Y + 3.72, 39.0, unikomBlueMat);
  addBox(leftTerasGroup, 0.18, 0.4, 10.88, 24.36, COURTYARD_PARKING_Y + 7.12, 39.0, unikomBlueMat);
  // Left TERAS blue safety parapets (open at bridge x = 24.40 .. 27.52)
  addBox(leftTerasGroup, 0.18, 0.92, 2.8, 24.48, kFloorY + 0.46, 43.0, unikomBlueMat, false, true);
  addBox(leftTerasGroup, 0.18, 0.92, 2.8, 35.92, kFloorY + 0.46, 43.0, unikomBlueMat, false, true);
  addBox(leftTerasGroup, 8.48, 0.92, 0.18, 31.76, kFloorY + 0.46, 44.31, unikomBlueMat, false, true);
  for (const lx of [26.5, 30.2, 33.8]) {
    addBox(leftTerasGroup, 1.0, 0.05, 0.38, lx, kFloorY + kWallH - 0.03, 43.0, ceilingLightMat);
  }
  // Shared North outer wall (z = 33.71), shared partition wall (x = 30.20), East outer wall (x = 35.89), & corridor South wall (z = 41.50)
  addBox(leftTerasGroup, 11.6, kWallH, 0.22, 30.2, kWallMidY, 33.71, whiteWallMat, true, true);
  addBox(leftTerasGroup, 0.2, kWallH, 8.0, 30.2, kWallMidY, 37.6, whiteWallMat, true, true);
  addBox(leftTerasGroup, 0.22, kWallH, 8.0, 35.89, kWallMidY, 37.6, whiteWallMat, true, true);
  // Solid West wall along KELAS 201 (x = 24.51, zero L2 West glass!)
  addBox(leftTerasGroup, 0.22, kWallH, 8.0, 24.51, kWallMidY, 37.6, whiteWallMat, true, true);
  // South corridor wall (z = 41.50) split around KELAS 201 (x = 26.4..28.0) & KELAS 202 (x = 32.2..33.8) doorways
  addBox(leftTerasGroup, 2.0, kWallH, 0.2, 25.4, kWallMidY, 41.5, whiteWallMat, true, true);
  addBox(leftTerasGroup, 1.6, 1.02, 0.2, 27.2, kFloorY + kWallH - 0.51, 41.5, whiteWallMat, true, true);
  addBox(leftTerasGroup, 4.2, kWallH, 0.2, 30.1, kWallMidY, 41.5, whiteWallMat, true, true);
  addBox(leftTerasGroup, 1.6, 1.02, 0.2, 33.0, kFloorY + kWallH - 0.51, 41.5, whiteWallMat, true, true);
  addBox(leftTerasGroup, 2.2, kWallH, 0.2, 34.9, kWallMidY, 41.5, whiteWallMat, true, true);
  addCorridorDoorFrame(leftTerasGroup, 26.4, 28.0, 41.5);
  addCorridorDoorFrame(leftTerasGroup, 32.2, 33.8, 41.5);
  addRoomPlaque(leftTerasGroup, 'RUANG KELAS 201', 'PASCA SARJANA · LANTAI 2', 27.2, 41.64, false);
  addRoomPlaque(leftTerasGroup, 'RUANG KELAS 202', 'SEKRETARIAT & KULIAH L2', 33.0, 41.64, false);
  kelasL2Group.add(leftTerasGroup);

  const room201Group = new THREE.Group();
  room201Group.name = 'KelasL2Room201';
  populateL2Classroom(room201Group, 27.3, 33.72, 'SOUTH');
  kelasL2Group.add(room201Group);

  const room202Group = new THREE.Group();
  room202Group.name = 'KelasL2Room202';
  populateL2Classroom(room202Group, 33.1, 33.72, 'SOUTH');
  kelasL2Group.add(room202Group);

  // =========================================================================
  // RIGHT WING (worldX: 24.20 .. 45.20, worldZ: 51.50 .. 62.60)
  // Right TERAS (z: 51.50..54.10) + WC L2 (x: 24.40..29.80) + KELAS 203 (x: 29.80..37.50) + KELAS 204 (x: 37.50..45.20)
  // =========================================================================
  const rightTerasGroup = new THREE.Group();
  rightTerasGroup.name = 'KelasL2RightTeras';
  addBox(rightTerasGroup, 21.0, 0.34, 11.1, 34.7, kFloorY - 0.17, 57.05, creamTileMat, false, true);
  addBox(rightTerasGroup, 21.2, 0.26, 11.3, 34.7, kFloorY + kWallH + 0.13, 57.05, whiteWallMat, true, true);
  // Signature UNIKOM blue horizontal bands along flush West edge (x = 24.38 above WC & x = 24.18 along Teras)
  addBox(rightTerasGroup, 0.14, 0.56, 8.54, 24.38, COURTYARD_PARKING_Y + 3.72, 58.35, unikomBlueMat);
  addBox(rightTerasGroup, 0.18, 0.4, 8.58, 24.36, COURTYARD_PARKING_Y + 7.12, 58.35, unikomBlueMat);
  addBox(rightTerasGroup, 0.14, 0.56, 2.64, 24.18, COURTYARD_PARKING_Y + 3.72, 52.8, unikomBlueMat);
  // Right TERAS blue safety parapets (open at bridge x = 24.20 .. 27.52)
  addBox(rightTerasGroup, 0.18, 0.92, 2.6, 24.29, kFloorY + 0.46, 52.8, unikomBlueMat, false, true);
  addBox(rightTerasGroup, 0.18, 0.92, 2.6, 45.11, kFloorY + 0.46, 52.8, unikomBlueMat, false, true);
  addBox(rightTerasGroup, 17.68, 0.92, 0.18, 36.36, kFloorY + 0.46, 51.59, unikomBlueMat, false, true);
  for (const lx of [26.5, 31.0, 35.5, 40.0, 43.5]) {
    addBox(rightTerasGroup, 1.0, 0.05, 0.38, lx, kFloorY + kWallH - 0.03, 52.8, ceilingLightMat);
  }
  // Outer walls & partitions for WC L2 + KELAS 203 + KELAS 204
  addBox(rightTerasGroup, 20.8, kWallH, 0.22, 34.8, kWallMidY, 62.49, whiteWallMat, true, true);
  addBox(rightTerasGroup, 0.22, kWallH, 8.5, 24.51, kWallMidY, 58.35, whiteWallMat, true, true);
  addBox(rightTerasGroup, 0.2, kWallH, 8.5, 29.8, kWallMidY, 58.35, whiteWallMat, true, true);
  addBox(rightTerasGroup, 0.2, kWallH, 8.5, 37.5, kWallMidY, 58.35, whiteWallMat, true, true);
  addBox(rightTerasGroup, 0.22, kWallH, 8.5, 45.09, kWallMidY, 58.35, whiteWallMat, true, true);
  // North corridor wall (z = 54.20) split around WC (26.2..27.8), KELAS 203 (32.85..34.45), & KELAS 204 (40.55..42.15) doorways
  addBox(rightTerasGroup, 1.8, kWallH, 0.2, 25.3, kWallMidY, 54.2, whiteWallMat, true, true);
  addBox(rightTerasGroup, 1.6, 1.02, 0.2, 27.0, kFloorY + kWallH - 0.51, 54.2, whiteWallMat, true, true);
  addBox(rightTerasGroup, 5.05, kWallH, 0.2, 30.325, kWallMidY, 54.2, whiteWallMat, true, true);
  addBox(rightTerasGroup, 1.6, 1.02, 0.2, 33.65, kFloorY + kWallH - 0.51, 54.2, whiteWallMat, true, true);
  addBox(rightTerasGroup, 6.1, kWallH, 0.2, 37.5, kWallMidY, 54.2, whiteWallMat, true, true);
  addBox(rightTerasGroup, 1.6, 1.02, 0.2, 41.35, kFloorY + kWallH - 0.51, 54.2, whiteWallMat, true, true);
  addBox(rightTerasGroup, 3.05, kWallH, 0.2, 43.675, kWallMidY, 54.2, whiteWallMat, true, true);
  addCorridorDoorFrame(rightTerasGroup, 26.2, 27.8, 54.2);
  addCorridorDoorFrame(rightTerasGroup, 32.85, 34.45, 54.2);
  addCorridorDoorFrame(rightTerasGroup, 40.55, 42.15, 54.2);
  addRoomPlaque(rightTerasGroup, 'WC LANTAI 2', 'TOILET & WASTAFEL', 27.0, 54.06, true);
  addRoomPlaque(rightTerasGroup, 'RUANG KELAS 203', 'PASCA SARJANA · LANTAI 2', 33.65, 54.06, true);
  addRoomPlaque(rightTerasGroup, 'RUANG KELAS 204', 'RUANG KULIAH TIMUR L2', 41.35, 54.06, true);
  kelasL2Group.add(rightTerasGroup);

  // L2 WC interior (directly above L1 WC: x = 24.40..29.80, z = 54.10..62.60)
  const wcL2Group = new THREE.Group();
  wcL2Group.name = 'KelasL2Wc';
  addBox(wcL2Group, 5.1, 0.04, 8.1, 27.1, kFloorY + 0.02, 58.35, wcTileMat, false, true);
  addBox(wcL2Group, 0.04, 1.4, 8.0, 24.64, kFloorY + 0.72, 58.35, wcWallTileMat);
  addBox(wcL2Group, 0.04, 1.4, 8.0, 29.68, kFloorY + 0.72, 58.35, wcWallTileMat);
  addBox(wcL2Group, 5.04, 1.4, 0.04, 27.16, kFloorY + 0.72, 62.36, wcWallTileMat);
  // 2 toilet cubicles along South wall (z = 60.2..62.4)
  addBox(wcL2Group, 0.08, 2.1, 2.2, 27.1, kFloorY + 1.05, 61.3, wcWallTileMat, false, true);
  for (const tx of [25.8, 28.4]) {
    addBox(wcL2Group, 0.44, 0.4, 0.56, tx, kFloorY + 0.22, 61.65, wcCeramicMat, true, true);
    addBox(wcL2Group, 0.44, 0.44, 0.18, tx, kFloorY + 0.58, 62.12, wcCeramicMat, true, true);
  }
  // Ceramic washbasin vanity + mirror along West wall (x = 24.85, z = 57.5)
  addBox(wcL2Group, 0.54, 0.84, 2.1, 24.9, kFloorY + 0.42, 57.5, wcCeramicMat, true, true);
  addBox(wcL2Group, 0.04, 0.92, 1.8, 24.66, kFloorY + 1.48, 57.5, silverAluMat);
  addBox(wcL2Group, 1.2, 0.05, 0.42, 27.1, kFloorY + kWallH - 0.03, 58.2, ceilingLightMat);
  kelasL2Group.add(wcL2Group);

  const room203Group = new THREE.Group();
  room203Group.name = 'KelasL2Room203';
  populateL2Classroom(room203Group, 33.65, 62.38, 'NORTH');
  kelasL2Group.add(room203Group);

  const room204Group = new THREE.Group();
  room204Group.name = 'KelasL2Room204';
  populateL2Classroom(room204Group, 41.35, 62.38, 'NORTH');
  kelasL2Group.add(room204Group);

  staticGroup.add(kelasL2Group);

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
