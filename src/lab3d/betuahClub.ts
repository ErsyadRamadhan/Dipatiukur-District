import * as THREE from 'three';
import { polishedFloor } from './floorMaterial';
import {
  BETUAH_CLUB_BOUNDS,
  BETUAH_CLUB_DOOR_BOUNDS,
  BETUAH_CLUB_MID_LANDING_BOUNDS,
  BETUAH_CLUB_STAIR_LOWER_BOUNDS,
  BETUAH_CLUB_STAIR_UPPER_BOUNDS,
  BETUAH_CLUB_STAGE_BOUNDS,
  BETUAH_CLUB_STAGE_NORTH_STAIRS,
  BETUAH_CLUB_STAGE_SOUTH_STAIRS,
  BETUAH_CLUB_VESTIBULE_BOUNDS,
  BETUAH_L2_FLOOR_Y,
} from './betuahLayout';

export interface ClubLightPreset {
  x: number;
  y: number;
  z: number;
  color: number;
  altColor?: number;
  intensity: number;
  distance: number;
  pulseScale: number;
}

export interface BetuahClubHandle {
  group: THREE.Group;
  stairwellGroup: THREE.Group;
  hallGroup: THREE.Group;
  djConsoleHitbox: THREE.Mesh;
  clubLightPresets: readonly ClubLightPreset[];
  update: (
    dtSec: number,
    nowMs: number,
    beatPulse: number,
    isActive: boolean,
    trackTitle?: string
  ) => void;
  dispose: () => void;
}

function makeTextSignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  accentColor: string
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  ctx.fillStyle = accentColor;
  ctx.font = 'bold 30px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, canvas.width / 2, 38);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(subtitle, canvas.width / 2, 70);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeEpoxyFloorTextures(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d');
  if (!cctx) return null;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');
  if (!rctx) return null;

  // Dark charcoal slate epoxy floor with subtle tile grid & glossy reflection patches
  cctx.fillStyle = '#0e1018';
  cctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#424242';
  rctx.fillRect(0, 0, size, size);

  const tiles = 4;
  const step = size / tiles;
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const shade = 13 + ((tx * 7 + ty * 13) % 7);
      cctx.fillStyle = `rgb(${shade}, ${shade + 1}, ${shade + 6})`;
      cctx.fillRect(tx * step + 2, ty * step + 2, step - 4, step - 4);

      // Subtle glossy sheen variation per tile so neon reflections break realistically
      const rVal = 48 + ((tx * 19 + ty * 11) % 34);
      rctx.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      rctx.fillRect(tx * step + 2, ty * step + 2, step - 4, step - 4);
    }
  }

  // Fine dark grout lines (higher roughness inside seams)
  cctx.strokeStyle = '#05060a';
  cctx.lineWidth = 2;
  rctx.strokeStyle = '#b0b0b0';
  rctx.lineWidth = 3;
  for (let i = 0; i <= tiles; i++) {
    const pos = i * step;
    cctx.beginPath();
    cctx.moveTo(pos, 0);
    cctx.lineTo(pos, size);
    cctx.moveTo(0, pos);
    cctx.lineTo(size, pos);
    cctx.stroke();

    rctx.beginPath();
    rctx.moveTo(pos, 0);
    rctx.lineTo(pos, size);
    rctx.moveTo(0, pos);
    rctx.lineTo(size, pos);
    rctx.stroke();
  }

  // Subtle floor micro-scuffs for authentic nightclub texture
  for (let i = 0; i < 90; i++) {
    const px = (i * 73) % size;
    const py = (i * 137) % size;
    cctx.fillStyle = 'rgba(255,255,255,0.025)';
    cctx.fillRect(px, py, 3, 2);
    rctx.fillStyle = 'rgba(210,210,210,0.22)';
    rctx.fillRect(px, py, 4, 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 7);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 7);

  return { map, roughnessMap };
}

function makeAcousticSlatWallTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Deep acoustic felt backing
  ctx.fillStyle = '#090a10';
  ctx.fillRect(0, 0, size, size);

  // Vertical dark espresso-charcoal acoustic wood slats catching grazing club light
  const slatCount = 16;
  const slotW = size / slatCount;
  for (let i = 0; i < slatCount; i++) {
    const x = i * slotW + 2;
    const w = slotW - 5;
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#131520');
    grad.addColorStop(0.5, '#1d1f2d');
    grad.addColorStop(1, '#10121b');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, w, size);
  }

  // Subtle horizontal acoustic seam
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(0, size * 0.5 - 1, size, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2);
  return tex;
}

function makeTuftedLeatherTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#1b1424';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(6,4,10,0.68)';
  ctx.lineWidth = 2;
  const step = 32;
  for (let y = -size; y < size * 2; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(size, y);
    ctx.lineTo(0, y + size);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = step / 2; y < size; y += step) {
    for (let x = step / 2; x < size; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function makeSoftBeamGradientTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Bright at fixture lens (top y=0), fading smoothly to atmospheric haze (bottom y=128)
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.48)');
  grad.addColorStop(0.65, 'rgba(255,255,255,0.14)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function makeRadialGlowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.14)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function buildBetuahUndergroundClub(parent: THREE.Group): BetuahClubHandle {
  const clubGroup = new THREE.Group();
  clubGroup.name = 'BetuahUndergroundClub';
  parent.add(clubGroup);

  const disposableTextures: THREE.Texture[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture | null>(t: T): T => {
    if (t) disposableTextures.push(t);
    return t;
  };

  // Procedural nightclub surface textures
  const floorTexSet = makeEpoxyFloorTextures();
  if (floorTexSet) {
    disposableTextures.push(floorTexSet.map, floorTexSet.roughnessMap);
  }
  const acousticWallTex = trackTex(makeAcousticSlatWallTexture());
  const tuftedLeatherTex = trackTex(makeTuftedLeatherTexture());
  const softBeamTex = trackTex(makeSoftBeamGradientTexture());
  const radialGlowTex = trackTex(makeRadialGlowTexture());

  // Shared PBR materials tuned for realistic moody club specular contrast
  const exteriorConcreteMat = trackMat(
    new THREE.MeshLambertMaterial({ color: 0x7d7a72 })
  );
  const darkAcousticMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: acousticWallTex ? 0xffffff : 0x12141e,
      map: acousticWallTex ?? undefined,
      roughness: 0.78,
      metalness: 0.14,
    })
  );
  const darkCeilingMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x090a10, roughness: 0.92, metalness: 0.08 })
  );
  const darkFloorMat = trackMat(
    polishedFloor({
      color: floorTexSet ? 0xffffff : 0x0e1018,
      map: floorTexSet?.map ?? undefined,
      roughnessMap: floorTexSet?.roughnessMap ?? undefined,
      roughness: 0.56,
    })
  );
  const darkStairMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x161822, roughness: 0.68, metalness: 0.18 })
  );
  const trussMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262a38, roughness: 0.36, metalness: 0.82 })
  );
  const stageDeckMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x141622, roughness: 0.32, metalness: 0.35 })
  );
  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: tuftedLeatherTex ? 0xffffff : 0x20172c,
      map: tuftedLeatherTex ?? undefined,
      roughness: 0.46,
      metalness: 0.14,
    })
  );
  const speakerCabinetMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x13151c, roughness: 0.78, metalness: 0.18 })
  );
  const barMarbleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x181b26, roughness: 0.18, metalness: 0.45 })
  );

  const neonMagentaMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff248f }));
  const neonCyanMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x00e5ff }));
  const neonVioletMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x9333ea }));
  const neonAmberMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffa630 }));
  const stairStripMagentaMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xe84393 }));

  const hallGroup = new THREE.Group();
  hallGroup.name = 'BetuahClubHall';
  clubGroup.add(hallGroup);

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    name?: string,
    target: THREE.Object3D = hallGroup
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    if (name) mesh.name = name;
    target.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 1. DARK ENCLOSED DESCENDING STAIRWELL ANNEX (x in [45.20, 46.68], z in [-16.96, -12.06])
  //    Full 3.04m portal headroom into underground club so climbing up/down never clips!
  // =========================================================================
  const stairwellGroup = new THREE.Group();
  stairwellGroup.name = 'BetuahClubStairwell';
  clubGroup.add(stairwellGroup);

  const annexMinX = 45.26;
  const annexMaxX = 46.66;
  const annexMinZ = -16.95;
  const annexMaxZ = -12.06;
  const annexTopY = 6.14;
  const annexCenterX = (annexMinX + annexMaxX) / 2;
  const annexCenterZ = (annexMinZ + annexMaxZ) / 2;
  const annexW = annexMaxX - annexMinX;
  const annexD = annexMaxZ - annexMinZ;
  const portalHeightY = 3.04;

  // Exterior concrete shell (East, North, South, Roof)
  addBox(0.12, annexTopY + 0.16, annexD + 0.08, annexMaxX + 0.04, annexTopY / 2, annexCenterZ, exteriorConcreteMat, 'ClubStairwellExtEast', stairwellGroup);
  addBox(annexW + 0.16, annexTopY + 0.16, 0.12, annexCenterX, annexTopY / 2, annexMinZ - 0.04, exteriorConcreteMat, 'ClubStairwellExtNorth', stairwellGroup);
  addBox(annexW + 0.16, annexTopY + 0.16, 0.12, annexCenterX, annexTopY / 2, annexMaxZ + 0.04, exteriorConcreteMat, 'ClubStairwellExtSouth', stairwellGroup);
  addBox(annexW + 0.2, 0.14, annexD + 0.2, annexCenterX, annexTopY + 0.05, annexCenterZ, exteriorConcreteMat, 'ClubStairwellExtRoof', stairwellGroup);

  // Dark acoustic slatted interior lining inside the stairwell annex
  addBox(0.06, annexTopY, annexD - 0.04, annexMaxX - 0.05, annexTopY / 2, annexCenterZ, darkAcousticMat, undefined, stairwellGroup);
  addBox(annexW - 0.04, annexTopY, 0.06, annexCenterX, annexTopY / 2, annexMinZ + 0.05, darkAcousticMat, undefined, stairwellGroup);
  addBox(annexW - 0.04, annexTopY, 0.06, annexCenterX, annexTopY / 2, annexMaxZ - 0.05, darkAcousticMat, undefined, stairwellGroup);
  addBox(annexW - 0.04, 0.06, annexD - 0.04, annexCenterX, annexTopY - 0.04, annexCenterZ, darkCeilingMat, undefined, stairwellGroup);

  // Matte black inner West lining proud of L2 East wall outer face (x = 45.36) so ZERO red-yellow-green leaks into stairwell
  // Leaves L2 service doorway open (z in [-13.13, -12.17], y in [3.34, 5.46])
  // and leaves full-height lower club portal open (z in [-16.85, -15.65], y in [0, 3.04])
  const doorMinZ = BETUAH_CLUB_DOOR_BOUNDS.centerZ - BETUAH_CLUB_DOOR_BOUNDS.halfWidth;
  const doorMaxZ = BETUAH_CLUB_DOOR_BOUNDS.centerZ + BETUAH_CLUB_DOOR_BOUNDS.halfWidth;
  const westLiningX = 45.38;
  const westLiningMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0a0b0f, roughness: 0.92, metalness: 0.04 })
  );
  // 1. Upper North section (from stairwell north wall to club door north jamb, above lower portal y = 3.04..annexTopY)
  addBox(
    0.03,
    annexTopY - portalHeightY,
    Math.abs(doorMinZ - (annexMinZ + 0.05)),
    westLiningX,
    portalHeightY + (annexTopY - portalHeightY) / 2,
    (doorMinZ + (annexMinZ + 0.05)) / 2,
    westLiningMat,
    'ClubStairWestWallUpperNorth',
    stairwellGroup
  );
  // 2. Lower South-to-Mid section (from lower portal south edge z = -15.65 to stairwell south wall, y = 0..3.34)
  addBox(
    0.03,
    BETUAH_L2_FLOOR_Y,
    Math.abs(BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ - (annexMaxZ - 0.05)),
    westLiningX,
    BETUAH_L2_FLOOR_Y / 2,
    (BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ + (annexMaxZ - 0.05)) / 2,
    westLiningMat,
    'ClubStairWestWallLower',
    stairwellGroup
  );
  // 3. Transom directly above L2 club door (y = 5.46..annexTopY)
  addBox(
    0.03,
    annexTopY - (BETUAH_L2_FLOOR_Y + 2.12),
    doorMaxZ - doorMinZ + 0.08,
    westLiningX,
    BETUAH_L2_FLOOR_Y + 2.12 + (annexTopY - (BETUAH_L2_FLOOR_Y + 2.12)) / 2,
    BETUAH_CLUB_DOOR_BOUNDS.centerZ,
    westLiningMat,
    'ClubStairWestWallTransom',
    stairwellGroup
  );
  // 4. Upper South jamb strip (from club door south jamb to stairwell south wall, y = 3.34..annexTopY)
  const southJambSpan = annexMaxZ - 0.05 - doorMaxZ;
  if (southJambSpan > 0.01) {
    addBox(
      0.03,
      annexTopY - BETUAH_L2_FLOOR_Y,
      southJambSpan,
      westLiningX,
      BETUAH_L2_FLOOR_Y + (annexTopY - BETUAH_L2_FLOOR_Y) / 2,
      doorMaxZ + southJambSpan / 2,
      westLiningMat,
      'ClubStairWestWallUpperSouth',
      stairwellGroup
    );
  }
  // 5. Matte black doorway jamb liners covering wall thickness (x in [45.28, 45.395]) on stairwell side
  addBox(0.11, 2.14, 0.04, 45.34, BETUAH_L2_FLOOR_Y + 1.07, doorMinZ + 0.01, westLiningMat, undefined, stairwellGroup);
  addBox(0.11, 2.14, 0.04, 45.34, BETUAH_L2_FLOOR_Y + 1.07, doorMaxZ - 0.01, westLiningMat, undefined, stairwellGroup);
  addBox(0.11, 0.04, doorMaxZ - doorMinZ + 0.04, 45.34, BETUAH_L2_FLOOR_Y + 2.13, BETUAH_CLUB_DOOR_BOUNDS.centerZ, westLiningMat, undefined, stairwellGroup);

  // Dark upper vestibule floor (flush with L2 floor y = 3.34)
  const vestW = BETUAH_CLUB_VESTIBULE_BOUNDS.maxX - BETUAH_CLUB_VESTIBULE_BOUNDS.minX + 0.08;
  const vestD = BETUAH_CLUB_VESTIBULE_BOUNDS.maxZ - BETUAH_CLUB_VESTIBULE_BOUNDS.minZ;
  addBox(
    vestW,
    0.14,
    vestD,
    (BETUAH_CLUB_VESTIBULE_BOUNDS.minX + BETUAH_CLUB_VESTIBULE_BOUNDS.maxX) / 2,
    BETUAH_L2_FLOOR_Y - 0.07,
    (BETUAH_CLUB_VESTIBULE_BOUNDS.minZ + BETUAH_CLUB_VESTIBULE_BOUNDS.maxZ) / 2,
    darkStairMat,
    'ClubStairVestibuleFloor',
    stairwellGroup
  );

  // Upper descending stair flight (12 steps North -Z: z = -13.22 -> -15.65, y = 3.34 -> 1.24)
  const upperSteps = BETUAH_CLUB_STAIR_UPPER_BOUNDS.stepCount;
  const upperSpanZ =
    BETUAH_CLUB_STAIR_UPPER_BOUNDS.topZ - BETUAH_CLUB_STAIR_UPPER_BOUNDS.bottomZ;
  const upperSpanY =
    BETUAH_CLUB_STAIR_UPPER_BOUNDS.topY - BETUAH_CLUB_STAIR_UPPER_BOUNDS.bottomY;
  const upperStepD = upperSpanZ / upperSteps;
  const upperStepH = upperSpanY / upperSteps;
  const upperW =
    BETUAH_CLUB_STAIR_UPPER_BOUNDS.maxX - BETUAH_CLUB_STAIR_UPPER_BOUNDS.minX + 0.06;
  const upperCenterX =
    (BETUAH_CLUB_STAIR_UPPER_BOUNDS.minX + BETUAH_CLUB_STAIR_UPPER_BOUNDS.maxX) / 2;

  for (let i = 0; i < upperSteps; i++) {
    const stepTopY = BETUAH_CLUB_STAIR_UPPER_BOUNDS.topY - (i + 1) * upperStepH;
    const stepZ = BETUAH_CLUB_STAIR_UPPER_BOUNDS.topZ - (i + 0.5) * upperStepD;
    const blockH = Math.max(0.24, stepTopY - (BETUAH_CLUB_MID_LANDING_BOUNDS.elevationY - 0.2));
    addBox(
      upperW,
      blockH,
      upperStepD + 0.02,
      upperCenterX,
      stepTopY - blockH / 2,
      stepZ,
      darkStairMat,
      undefined,
      stairwellGroup
    );
    // Subtle magenta LED step nosing strip
    addBox(
      upperW - 0.14,
      0.015,
      0.018,
      upperCenterX,
      stepTopY + 0.008,
      stepZ - upperStepD / 2 + 0.012,
      stairStripMagentaMat,
      undefined,
      stairwellGroup
    );
  }

  // Wall-mounted brushed steel handrail + soft vertical LED wall guide strip along East stairwell wall
  const railLen = Math.hypot(upperSpanZ, upperSpanY);
  const railMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.04, 0.04, railLen)),
    trussMat
  );
  railMesh.position.set(
    BETUAH_CLUB_STAIR_UPPER_BOUNDS.maxX - 0.02,
    (BETUAH_CLUB_STAIR_UPPER_BOUNDS.topY + BETUAH_CLUB_STAIR_UPPER_BOUNDS.bottomY) / 2 + 0.86,
    (BETUAH_CLUB_STAIR_UPPER_BOUNDS.topZ + BETUAH_CLUB_STAIR_UPPER_BOUNDS.bottomZ) / 2
  );
  railMesh.rotation.x = Math.atan2(upperSpanY, upperSpanZ);
  stairwellGroup.add(railMesh);

  // Subtle ambient magenta wall accent strip following the handrail
  const railLed = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.018, 0.018, railLen - 0.2)),
    stairStripMagentaMat
  );
  railLed.position.set(
    BETUAH_CLUB_STAIR_UPPER_BOUNDS.maxX - 0.03,
    (BETUAH_CLUB_STAIR_UPPER_BOUNDS.topY + BETUAH_CLUB_STAIR_UPPER_BOUNDS.bottomY) / 2 + 0.78,
    (BETUAH_CLUB_STAIR_UPPER_BOUNDS.topZ + BETUAH_CLUB_STAIR_UPPER_BOUNDS.bottomZ) / 2
  );
  railLed.rotation.x = Math.atan2(upperSpanY, upperSpanZ);
  stairwellGroup.add(railLed);

  // Dark corner mid-landing (y = 1.24)
  const midW = BETUAH_CLUB_MID_LANDING_BOUNDS.maxX - BETUAH_CLUB_MID_LANDING_BOUNDS.minX + 0.08;
  const midD = BETUAH_CLUB_MID_LANDING_BOUNDS.maxZ - BETUAH_CLUB_MID_LANDING_BOUNDS.minZ + 0.06;
  addBox(
    midW,
    BETUAH_CLUB_MID_LANDING_BOUNDS.elevationY,
    midD,
    (BETUAH_CLUB_MID_LANDING_BOUNDS.minX + BETUAH_CLUB_MID_LANDING_BOUNDS.maxX) / 2,
    BETUAH_CLUB_MID_LANDING_BOUNDS.elevationY / 2,
    (BETUAH_CLUB_MID_LANDING_BOUNDS.minZ + BETUAH_CLUB_MID_LANDING_BOUNDS.maxZ) / 2,
    darkStairMat,
    'ClubStairMidLanding',
    stairwellGroup
  );

  // Neon direction sign on North wall of mid-landing pointing West into Betuah Night Club
  const dirTex = trackTex(makeTextSignTexture('<- BETUAH', 'NIGHT CLUB', '#090a12', '#ff248f'));
  if (dirTex) {
    const dirSign = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.86, 0.32)),
      trackMat(new THREE.MeshBasicMaterial({ map: dirTex }))
    );
    dirSign.position.set(
      (BETUAH_CLUB_MID_LANDING_BOUNDS.minX + BETUAH_CLUB_MID_LANDING_BOUNDS.maxX) / 2,
      BETUAH_CLUB_MID_LANDING_BOUNDS.elevationY + 1.48,
      annexMinZ + 0.1
    );
    stairwellGroup.add(dirSign);
  }

  // Lower descending stair flight (7 steps West -X: x = 45.32 -> 43.10, y = 1.24 -> 0)
  const lowerSteps = BETUAH_CLUB_STAIR_LOWER_BOUNDS.stepCount;
  const lowerSpanX =
    BETUAH_CLUB_STAIR_LOWER_BOUNDS.topX - BETUAH_CLUB_STAIR_LOWER_BOUNDS.bottomX;
  const lowerSpanY =
    BETUAH_CLUB_STAIR_LOWER_BOUNDS.topY - BETUAH_CLUB_STAIR_LOWER_BOUNDS.bottomY;
  const lowerStepW = lowerSpanX / lowerSteps;
  const lowerStepH = lowerSpanY / lowerSteps;
  const lowerD =
    BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ - BETUAH_CLUB_STAIR_LOWER_BOUNDS.minZ;
  const lowerCenterZ =
    (BETUAH_CLUB_STAIR_LOWER_BOUNDS.minZ + BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ) / 2;

  for (let i = 0; i < lowerSteps; i++) {
    const stepTopY = BETUAH_CLUB_STAIR_LOWER_BOUNDS.topY - (i + 1) * lowerStepH;
    const stepX = BETUAH_CLUB_STAIR_LOWER_BOUNDS.topX - (i + 0.5) * lowerStepW;
    const blockH = Math.max(0.08, stepTopY);
    addBox(
      lowerStepW + 0.02,
      blockH,
      lowerD,
      stepX,
      blockH / 2,
      lowerCenterZ,
      darkStairMat,
      undefined,
      stairwellGroup
    );
    // Cyan neon nosing along leading West edge
    addBox(
      0.018,
      0.016,
      lowerD - 0.14,
      stepX - lowerStepW / 2 + 0.012,
      stepTopY + 0.008,
      lowerCenterZ,
      neonCyanMat,
      undefined,
      stairwellGroup
    );
  }

  // Sleek waist-high balustrade guard walls flanking lower stair + glowing cyan handrail strips
  const guardH = BETUAH_CLUB_MID_LANDING_BOUNDS.elevationY;
  const guardCx = (BETUAH_CLUB_STAIR_LOWER_BOUNDS.bottomX + BETUAH_CLUB_STAIR_LOWER_BOUNDS.topX) / 2 + 0.06;
  addBox(
    lowerSpanX - 0.12,
    guardH,
    0.08,
    guardCx,
    guardH / 2,
    BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ + 0.04,
    darkAcousticMat,
    'ClubLowerStairSouthGuard',
    stairwellGroup
  );
  addBox(
    lowerSpanX - 0.12,
    0.024,
    0.09,
    guardCx,
    guardH + 0.012,
    BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ + 0.04,
    neonCyanMat,
    undefined,
    stairwellGroup
  );
  addBox(
    lowerSpanX - 0.12,
    guardH,
    0.08,
    guardCx,
    guardH / 2,
    BETUAH_CLUB_STAIR_LOWER_BOUNDS.minZ - 0.04,
    darkAcousticMat,
    'ClubLowerStairNorthGuard',
    stairwellGroup
  );
  addBox(
    lowerSpanX - 0.12,
    0.024,
    0.09,
    guardCx,
    guardH + 0.012,
    BETUAH_CLUB_STAIR_LOWER_BOUNDS.minZ - 0.04,
    neonCyanMat,
    undefined,
    stairwellGroup
  );

  // Sleek vertical neon frame flanking the full-height East stair portal
  addBox(0.03, portalHeightY - 0.1, 0.03, 45.06, portalHeightY / 2, BETUAH_CLUB_STAIR_LOWER_BOUNDS.minZ - 0.03, neonCyanMat, undefined, stairwellGroup);
  addBox(0.03, portalHeightY - 0.1, 0.03, 45.06, portalHeightY / 2, BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ + 0.03, neonCyanMat, undefined, stairwellGroup);

  // Illuminated Exit Sign mounted cleanly on East wall right beside the stair opening (never blocks headroom!)
  const exitTex = trackTex(makeTextSignTexture('<- LANTAI 2', 'NAIK / KELUAR', '#061412', '#22d3ee'));
  if (exitTex) {
    const exitSign = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.92, 0.34)),
      trackMat(new THREE.MeshBasicMaterial({ map: exitTex }))
    );
    exitSign.position.set(45.04, 2.22, -15.05);
    exitSign.rotation.y = -Math.PI / 2;
    stairwellGroup.add(exitSign);
  }

  // =========================================================================
  // 2. SOUNDPROOF UNDERGROUND NIGHTCLUB HALL (directly underneath Lantai 2)
  // =========================================================================
  const clubMinX = BETUAH_CLUB_BOUNDS.minX - 0.09; // 34.86
  const clubMaxX = BETUAH_CLUB_BOUNDS.maxX + 0.09; // 45.14
  const clubMinZ = BETUAH_CLUB_BOUNDS.minZ - 0.09; // -17.94
  const clubMaxZ = BETUAH_CLUB_BOUNDS.maxZ + 0.05; // -6.30
  const clubW = clubMaxX - clubMinX;
  const clubD = clubMaxZ - clubMinZ;
  const clubCenterX = (clubMinX + clubMaxX) / 2;
  const clubCenterZ = (clubMinZ + clubMaxZ) / 2;
  const clubCeilY = 3.08;

  // Glossy epoxy dark tile dancefloor slab
  addBox(clubW, 0.08, clubD, clubCenterX, -0.04, clubCenterZ, darkFloorMat, 'ClubMainFloor');
  // Acoustic dark ceiling
  addBox(clubW, 0.08, clubD, clubCenterX, clubCeilY + 0.04, clubCenterZ, darkCeilingMat, 'ClubCeiling');

  // Slatted dark acoustic walls lining the hollow concrete substructure
  addBox(0.08, clubCeilY, clubD, clubMinX + 0.04, clubCeilY / 2, clubCenterZ, darkAcousticMat, 'ClubWestWall');
  addBox(clubW, clubCeilY, 0.08, clubCenterX, clubCeilY / 2, clubMinZ + 0.04, darkAcousticMat, 'ClubNorthWall');
  addBox(clubW, clubCeilY, 0.08, clubCenterX, clubCeilY / 2, clubMaxZ - 0.04, darkAcousticMat, 'ClubSouthWall');
  // East wall split around full-height lower stair portal (z in [-16.85, -15.65], y in [0, 3.04])
  const eastSouthLen = clubMaxZ - BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ;
  addBox(
    0.08,
    clubCeilY,
    eastSouthLen,
    clubMaxX - 0.04,
    clubCeilY / 2,
    BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ + eastSouthLen / 2,
    darkAcousticMat,
    'ClubEastWallSouth'
  );
  const eastNorthLen = BETUAH_CLUB_STAIR_LOWER_BOUNDS.minZ - clubMinZ;
  addBox(
    0.08,
    clubCeilY,
    eastNorthLen,
    clubMaxX - 0.04,
    clubCeilY / 2,
    clubMinZ + eastNorthLen / 2,
    darkAcousticMat,
    'ClubEastWallNorth'
  );
  // Thin 4cm ceiling trim header above portal (3.04..3.08) so zero face clipping!
  addBox(
    0.08,
    clubCeilY - portalHeightY,
    lowerD + 0.08,
    clubMaxX - 0.04,
    portalHeightY + (clubCeilY - portalHeightY) / 2,
    lowerCenterZ,
    darkCeilingMat,
    'ClubEastWallHeader'
  );

  // Subtle recessed neon dancefloor grid lines in front of stage
  const subtleGridViolet = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x7c3aed, transparent: true, opacity: 0.45 })
  );
  const subtleGridCyan = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.42 })
  );
  for (let gx = 38.4; gx <= 43.21; gx += 1.2) {
    addBox(0.022, 0.006, 4.8, gx, 0.004, -11.9, subtleGridViolet);
  }
  for (let gz = -14.3; gz <= -9.49; gz += 1.2) {
    addBox(4.8, 0.006, 0.022, 40.8, 0.004, gz, subtleGridCyan);
  }

  // Architectural recessed architectural wall cove strips (subtle indirect neon wash)
  addBox(clubW - 0.6, 0.028, 0.024, clubCenterX, 2.78, clubMinZ + 0.1, neonAmberMat);
  addBox(clubW - 0.6, 0.028, 0.024, clubCenterX, 2.78, clubMaxZ - 0.1, neonVioletMat);
  addBox(0.024, 0.028, eastSouthLen - 0.4, clubMaxX - 0.1, 2.78, BETUAH_CLUB_STAIR_LOWER_BOUNDS.maxZ + eastSouthLen / 2, neonCyanMat);

  // Overhead brushed-steel lighting truss rig
  const trussY = 2.86;
  addBox(6.8, 0.1, 0.1, 40.2, trussY, -14.4, trussMat);
  addBox(6.8, 0.1, 0.1, 40.2, trussY, -9.4, trussMat);
  addBox(0.1, 0.1, 5.1, 36.85, trussY, -11.9, trussMat);
  addBox(0.1, 0.1, 5.1, 43.55, trussY, -11.9, trussMat);
  for (const [tx, tz] of [
    [36.85, -14.4],
    [36.85, -9.4],
    [43.55, -14.4],
    [43.55, -9.4],
  ]) {
    addBox(0.09, 0.24, 0.09, tx, trussY + 0.12, tz, trussMat);
  }

  // =========================================================================
  // 3. ELEVATED DJ STAGE, BOOTH, LED VISUALIZER, PIXEL TUBES & SPEAKER TOWERS
  // =========================================================================
  const stageGroup = new THREE.Group();
  stageGroup.name = 'ClubDJStage';
  clubGroup.add(stageGroup);

  // Walkable Stage platform (x in [34.95, 37.90], z in [-14.55, -9.45], height 0.44m)
  const stageW = BETUAH_CLUB_STAGE_BOUNDS.maxX - BETUAH_CLUB_STAGE_BOUNDS.minX;
  const stageD = BETUAH_CLUB_STAGE_BOUNDS.maxZ - BETUAH_CLUB_STAGE_BOUNDS.minZ;
  const stageCx = (BETUAH_CLUB_STAGE_BOUNDS.minX + BETUAH_CLUB_STAGE_BOUNDS.maxX) / 2;
  const stageCz = (BETUAH_CLUB_STAGE_BOUNDS.minZ + BETUAH_CLUB_STAGE_BOUNDS.maxZ) / 2;
  const stageH = BETUAH_CLUB_STAGE_BOUNDS.elevationY;
  addBox(stageW, stageH, stageD, stageCx, stageH / 2, stageCz, stageDeckMat, 'ClubStageDeck', stageGroup);
  addBox(0.03, 0.035, stageD + 0.02, BETUAH_CLUB_STAGE_BOUNDS.maxX + 0.01, stageH - 0.01, stageCz, neonCyanMat, undefined, stageGroup);
  addBox(0.03, 0.028, stageD + 0.02, BETUAH_CLUB_STAGE_BOUNDS.maxX + 0.01, 0.05, stageCz, neonMagentaMat, undefined, stageGroup);

  // Illuminated North & South 3-step DJ Stage staircases so players walk right up behind the DJ booth
  const stageStepCount = 3;
  const buildStageStairs = (
    name: string,
    minX: number,
    maxX: number,
    bottomZ: number,
    topZ: number
  ): void => {
    const sw = maxX - minX;
    const scx = (minX + maxX) / 2;
    const dir = topZ > bottomZ ? 1 : -1;
    const span = Math.abs(topZ - bottomZ);
    const stepD = span / stageStepCount;
    const stepH = stageH / stageStepCount;
    for (let s = 0; s < stageStepCount; s++) {
      const h = (s + 1) * stepH;
      const cz = bottomZ + dir * (s + 0.5) * stepD;
      addBox(sw, h, stepD + 0.015, scx, h / 2, cz, darkStairMat, s === 0 ? name : undefined, stageGroup);
      // Glowing cyan leading step strip facing the dancefloor approach
      addBox(sw - 0.08, 0.014, 0.016, scx, h + 0.007, cz - dir * (stepD / 2 - 0.01), neonCyanMat, undefined, stageGroup);
    }
  };
  buildStageStairs(
    'ClubStageNorthStairs',
    BETUAH_CLUB_STAGE_NORTH_STAIRS.minX,
    BETUAH_CLUB_STAGE_NORTH_STAIRS.maxX,
    BETUAH_CLUB_STAGE_NORTH_STAIRS.bottomZ,
    BETUAH_CLUB_STAGE_NORTH_STAIRS.topZ
  );
  buildStageStairs(
    'ClubStageSouthStairs',
    BETUAH_CLUB_STAGE_SOUTH_STAIRS.minX,
    BETUAH_CLUB_STAGE_SOUTH_STAIRS.maxX,
    BETUAH_CLUB_STAGE_SOUTH_STAIRS.bottomZ,
    BETUAH_CLUB_STAGE_SOUTH_STAIRS.topZ
  );

  // Angled DJ stage monitor wedges at front outer edges (clear of booth walkway)
  for (const mz of [-13.42, -10.58]) {
    const wedge = addBox(0.3, 0.2, 0.44, 37.65, stageH + 0.1, mz, speakerCabinetMat, undefined, stageGroup);
    wedge.rotation.z = -0.35;
  }

  // DJ Booth Console on front-center of stage (matches club-dj-booth collider: x in [36.68, 37.44], z in [-13.08, -10.92])
  addBox(0.76, 1.04, 2.15, 37.06, stageH + 0.52, -12.0, darkStairMat, 'ClubDJBooth', stageGroup);
  addBox(0.025, 0.032, 2.08, 37.45, stageH + 0.92, -12.0, neonMagentaMat, undefined, stageGroup);
  addBox(0.025, 0.032, 2.08, 37.45, stageH + 0.14, -12.0, neonCyanMat, undefined, stageGroup);
  const boothFrontTex = trackTex(makeTextSignTexture('BETUAH', 'NIGHT CLUB', '#0c0818', '#00e5ff'));
  if (boothFrontTex) {
    const boothSign = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.78, 0.66)),
      trackMat(new THREE.MeshBasicMaterial({ map: boothFrontTex }))
    );
    boothSign.position.set(37.455, stageH + 0.53, -12.0);
    boothSign.rotation.y = Math.PI / 2;
    stageGroup.add(boothSign);
  }

  // Dual CDJ Decks & 4-Channel Mixer atop booth
  const deckY = stageH + 1.06;
  addBox(0.44, 0.06, 0.46, 37.05, deckY, -12.58, trussMat, undefined, stageGroup);
  addBox(0.44, 0.06, 0.46, 37.05, deckY, -11.42, trussMat, undefined, stageGroup);
  addBox(0.44, 0.06, 0.52, 37.05, deckY, -12.0, speakerCabinetMat, undefined, stageGroup);
  const jogGeo = trackGeo(new THREE.TorusGeometry(0.11, 0.012, 8, 20));
  for (const jz of [-12.58, -11.42]) {
    const jog = new THREE.Mesh(jogGeo, neonCyanMat);
    jog.rotation.x = Math.PI / 2;
    jog.position.set(37.08, deckY + 0.04, jz);
    stageGroup.add(jog);
  }
  addBox(0.08, 0.015, 0.32, 37.1, deckY + 0.04, -12.0, neonMagentaMat, undefined, stageGroup);
  const laptopScreen = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.02, 0.24, 0.36)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }))
  );
  laptopScreen.position.set(36.88, deckY + 0.22, -12.82);
  laptopScreen.rotation.z = -0.28;
  laptopScreen.rotation.y = 0.35;
  stageGroup.add(laptopScreen);

  // Invisible interactive hitbox over the DJ Booth CDJ Console & Laptop (clickable from behind or beside booth)
  const djConsoleHitbox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.15, 1.38, 2.3)),
    trackMat(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    )
  );
  djConsoleHitbox.name = 'ClubDjConsoleHitbox';
  djConsoleHitbox.position.set(37.06, stageH + 0.92, -12.0);
  stageGroup.add(djConsoleHitbox);

  // Animated CanvasTexture LED Visualizer Wall behind DJ (x = 35.03, facing East +X)
  let ledCanvas: HTMLCanvasElement | null = null;
  let ledCtx: CanvasRenderingContext2D | null = null;
  let ledTex: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    ledCanvas = document.createElement('canvas');
    ledCanvas.width = 128;
    ledCanvas.height = 64;
    ledCtx = ledCanvas.getContext('2d');
    if (ledCtx) {
      ledTex = new THREE.CanvasTexture(ledCanvas);
      ledTex.colorSpace = THREE.SRGBColorSpace;
      ledTex.magFilter = THREE.LinearFilter;
      disposableTextures.push(ledTex);
    }
  }
  const ledWallMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: ledTex ? 0xffffff : 0x6d28d9,
      map: ledTex ?? undefined,
    })
  );
  const ledWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.1, 2.2)), ledWallMat);
  ledWall.name = 'ClubLedVisualizerWall';
  ledWall.position.set(35.03, 1.66, -12.0);
  ledWall.rotation.y = Math.PI / 2;
  stageGroup.add(ledWall);

  // 4 Vertical Beat-Reactive LED Pixel Tubes flanking the LED Visualizer Wall
  const pixelTubeMats: THREE.MeshBasicMaterial[] = [];
  const pixelTubeGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 2.15, 8));
  for (const [idx, tz] of ([-14.32, -14.12, -9.88, -9.68] as const).entries()) {
    const tubeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? 0xff1e7a : 0x00e5ff,
        transparent: true,
        opacity: 0.85,
      })
    );
    const tube = new THREE.Mesh(pixelTubeGeo, tubeMat);
    tube.position.set(35.08, 1.64, tz);
    stageGroup.add(tube);
    pixelTubeMats.push(tubeMat);
  }

  // Dual Pulsing Club Speaker Stacks flanking outer stage corners (leaves wide >=1m corridor behind DJ booth!)
  const speakerWoofers: THREE.Mesh[] = [];
  const wooferRingGeo = trackGeo(new THREE.TorusGeometry(0.18, 0.02, 8, 20));
  for (const sz of [-14.15, -9.85]) {
    addBox(0.66, 1.15, 0.64, 35.54, stageH + 0.575, sz, speakerCabinetMat, undefined, stageGroup);
    addBox(0.56, 0.82, 0.56, 35.54, stageH + 1.15 + 0.41, sz, speakerCabinetMat, undefined, stageGroup);
    for (const wy of [0.8, 1.32, 1.96]) {
      const ring = new THREE.Mesh(wooferRingGeo, wy === 1.96 ? neonCyanMat : neonMagentaMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(35.88, wy, sz);
      stageGroup.add(ring);
      speakerWoofers.push(ring);
    }
  }

  // =========================================================================
  // 4. VOLUMETRIC MOVING-HEAD SPOTLIGHTS + FLOOR GOBO POOLS, LASERS, DISCO SPARKLES & HAZE
  // =========================================================================
  const discoBallGroup = new THREE.Group();
  discoBallGroup.name = 'ClubDiscoBall';
  discoBallGroup.position.set(40.6, 2.58, -12.0);
  clubGroup.add(discoBallGroup);

  const discoBallMesh = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(0.27, 1)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.1,
        metalness: 0.96,
        flatShading: true,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.32,
      })
    )
  );
  discoBallGroup.add(discoBallMesh);
  addBox(0.03, 0.36, 0.03, 0, 0.34, 0, trussMat, undefined, discoBallGroup);

  // 14 Soft Rotating Mirror-Ball Light Sparkles projected across dancefloor & lower walls
  const sparkleRig = new THREE.Group();
  sparkleRig.name = 'ClubDiscoSparkles';
  sparkleRig.position.set(40.6, 0.015, -12.0);
  clubGroup.add(sparkleRig);

  const sparkleGeo = trackGeo(new THREE.PlaneGeometry(0.18, 0.18));
  const sparkleColors = [0xffffff, 0x7dd3fc, 0xf472b6, 0xc4b5fd, 0xfde68a];
  for (let s = 0; s < 14; s++) {
    const angle = (s / 14) * Math.PI * 2;
    const radius = 1.45 + (s % 3) * 0.95;
    const spMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: sparkleColors[s % sparkleColors.length],
        map: radialGlowTex ?? undefined,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const sp = new THREE.Mesh(sparkleGeo, spMat);
    sp.rotation.x = -Math.PI / 2;
    sp.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    sparkleRig.add(sp);
  }

  // 2 Ultra-Subtle Slow-Drifting Atmospheric Stage Haze Planes (adds depth without clutter)
  const hazeMeshes: THREE.Mesh[] = [];
  if (radialGlowTex) {
    const hazeGeo = trackGeo(new THREE.PlaneGeometry(6.4, 2.6));
    for (const [idx, hz] of ([-12.6, -11.2] as const).entries()) {
      const hazeMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: idx === 0 ? 0xff248f : 0x00d8ff,
          map: radialGlowTex,
          transparent: true,
          opacity: 0.048,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const haze = new THREE.Mesh(hazeGeo, hazeMat);
      haze.position.set(38.6 + idx * 1.4, 1.55, hz);
      haze.rotation.y = Math.PI / 2;
      clubGroup.add(haze);
      hazeMeshes.push(haze);
    }
  }

  // 6 Moving-Head Fixtures with soft gradient volumetric cones, glowing lenses & gliding floor gobo pools
  interface MovingHead {
    pivot: THREE.Group;
    coneMat: THREE.MeshBasicMaterial;
    goboMesh: THREE.Mesh;
    goboMat: THREE.MeshBasicMaterial;
    originX: number;
    originZ: number;
    baseYaw: number;
    basePitch: number;
    phase: number;
    speed: number;
  }
  const movingHeads: MovingHead[] = [];
  const headPositions: readonly { x: number; z: number; color: number; baseYaw: number; basePitch: number; phase: number }[] = [
    { x: 37.0, z: -14.2, color: 0xff1e7a, baseYaw: 0.35, basePitch: 0.48, phase: 0.0 },
    { x: 37.0, z: -9.6, color: 0x00e5ff, baseYaw: -0.35, basePitch: 0.48, phase: 1.1 },
    { x: 40.2, z: -14.3, color: 0xa855f7, baseYaw: 0.1, basePitch: 0.36, phase: 2.2 },
    { x: 40.2, z: -9.5, color: 0xff1e7a, baseYaw: -0.1, basePitch: 0.36, phase: 3.3 },
    { x: 43.4, z: -14.2, color: 0x00e5ff, baseYaw: -0.42, basePitch: 0.42, phase: 4.4 },
    { x: 43.4, z: -9.6, color: 0xff9f1c, baseYaw: 0.42, basePitch: 0.42, phase: 5.5 },
  ];

  const coneGeo = trackGeo(new THREE.ConeGeometry(0.95, 3.05, 16, 1, true));
  coneGeo.translate(0, -1.525, 0);
  const goboGeo = trackGeo(new THREE.PlaneGeometry(1.75, 1.75));
  const lensGeo = trackGeo(new THREE.CircleGeometry(0.068, 12));

  for (let i = 0; i < headPositions.length; i++) {
    const spec = headPositions[i];
    const pivot = new THREE.Group();
    pivot.name = `ClubMovingHead-${i}`;
    pivot.position.set(spec.x, trussY - 0.08, spec.z);
    clubGroup.add(pivot);

    addBox(0.16, 0.18, 0.16, 0, -0.05, 0, trussMat, undefined, pivot);

    // Bright emissive lens disc at aperture of moving head
    const lens = new THREE.Mesh(
      lensGeo,
      trackMat(new THREE.MeshBasicMaterial({ color: spec.color }))
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, -0.145, 0);
    pivot.add(lens);

    const coneMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: spec.color,
        map: softBeamTex ?? undefined,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const cone = new THREE.Mesh(coneGeo, coneMat);
    pivot.add(cone);

    // Gliding additive floor spotlight pool (gobo) projected onto glossy dancefloor
    const goboMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: spec.color,
        map: radialGlowTex ?? undefined,
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const goboMesh = new THREE.Mesh(goboGeo, goboMat);
    goboMesh.rotation.x = -Math.PI / 2;
    goboMesh.position.set(spec.x, 0.012, spec.z);
    clubGroup.add(goboMesh);

    movingHeads.push({
      pivot,
      coneMat,
      goboMesh,
      goboMat,
      originX: spec.x,
      originZ: spec.z,
      baseYaw: spec.baseYaw,
      basePitch: spec.basePitch,
      phase: spec.phase,
      speed: 0.75 + (i % 3) * 0.22,
    });
  }

  // 8 Sweeping Neon Laser Beams slicing from stage truss across dancefloor
  interface LaserBeam {
    pivot: THREE.Group;
    mat: THREE.MeshBasicMaterial;
    phase: number;
    baseZAngle: number;
    baseYAngle: number;
  }
  const lasers: LaserBeam[] = [];
  const laserGeo = trackGeo(new THREE.CylinderGeometry(0.007, 0.01, 7.6, 6, 1, true));
  laserGeo.rotateZ(-Math.PI / 2);
  laserGeo.translate(3.8, 0, 0);

  const laserColors = [0x00f0ff, 0x39ff14, 0xff248f, 0x00f0ff, 0xff248f, 0x39ff14, 0xa855f7, 0x00f0ff];
  for (let i = 0; i < 8; i++) {
    const pivot = new THREE.Group();
    pivot.name = `ClubLaser-${i}`;
    const lz = -13.7 + (i / 7) * 3.4;
    pivot.position.set(36.9, 2.74, lz);
    clubGroup.add(pivot);

    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: laserColors[i],
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const beam = new THREE.Mesh(laserGeo, mat);
    pivot.add(beam);

    lasers.push({
      pivot,
      mat,
      phase: i * 0.72,
      baseZAngle: -0.22 - (i % 2) * 0.08,
      baseYAngle: (i - 3.5) * 0.14,
    });
  }

  // =========================================================================
  // 5. BACKLIT NEON COCKTAIL BAR (South wall) & WARM AMBER VIP LOUNGE BOOTHS (North wall)
  // =========================================================================
  const barGroup = new THREE.Group();
  barGroup.name = 'ClubNeonBar';
  clubGroup.add(barGroup);

  // Main dark marble bar counter
  addBox(5.2, 1.02, 0.72, 40.7, 0.51, -7.24, darkStairMat, 'ClubBarCounter', barGroup);
  addBox(5.32, 0.06, 0.86, 40.7, 1.05, -7.24, barMarbleMat, undefined, barGroup);
  addBox(5.1, 0.03, 0.024, 40.7, 0.98, -7.62, neonCyanMat, undefined, barGroup);
  addBox(5.1, 0.03, 0.024, 40.7, 0.08, -7.62, neonVioletMat, undefined, barGroup);

  // 3 Hanging Warm-Amber Glass Pendant Lights over the Bar (emissive filament glow, zero extra PointLights!)
  const pendantCordGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.88, 6));
  const pendantBulbGeo = trackGeo(new THREE.SphereGeometry(0.075, 12, 10));
  const pendantGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffb347 }));
  for (const px of [39.1, 40.7, 42.3]) {
    const cord = new THREE.Mesh(pendantCordGeo, trussMat);
    cord.position.set(px, 2.64, -7.24);
    barGroup.add(cord);
    const bulb = new THREE.Mesh(pendantBulbGeo, pendantGlowMat);
    bulb.position.set(px, 2.18, -7.24);
    barGroup.add(bulb);
    if (radialGlowTex) {
      const halo = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(0.42, 0.42)),
        trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xff9f1c,
            map: radialGlowTex,
            transparent: true,
            opacity: 0.35,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        )
      );
      halo.position.set(px, 2.18, -7.24);
      barGroup.add(halo);
    }
  }

  // Backlit bottle shelves along South wall
  for (const sy of [1.18, 1.66, 2.12]) {
    addBox(4.4, 0.05, 0.28, 40.7, sy, -6.5, trussMat, undefined, barGroup);
    addBox(4.32, 0.02, 0.02, 40.7, sy + 0.035, -6.38, sy === 1.66 ? neonAmberMat : neonVioletMat, undefined, barGroup);
  }
  const bottleColors = [0xff248f, 0x00e5ff, 0x39ff14, 0xffa630, 0x9333ea];
  const bottleGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.048, 0.28, 8));
  for (let i = 0; i < 15; i++) {
    const bx = 38.75 + i * 0.28;
    const by = i % 2 === 0 ? 1.35 : 1.83;
    const bMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: bottleColors[i % bottleColors.length],
        emissive: bottleColors[i % bottleColors.length],
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.1,
      })
    );
    const bottle = new THREE.Mesh(bottleGeo, bMat);
    bottle.position.set(bx, by, -6.5);
    barGroup.add(bottle);
  }

  // 4 High Bar Stools in front of counter
  const stoolSeatGeo = trackGeo(new THREE.CylinderGeometry(0.17, 0.16, 0.07, 12));
  const stoolLegGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.035, 0.7, 8));
  for (let i = 0; i < 4; i++) {
    const sx = 39.1 + i * 1.05;
    const sz = -7.92;
    const leg = new THREE.Mesh(stoolLegGeo, trussMat);
    leg.position.set(sx, 0.35, sz);
    barGroup.add(leg);
    const seat = new THREE.Mesh(stoolSeatGeo, leatherMat);
    seat.position.set(sx, 0.72, sz);
    barGroup.add(seat);
  }

  // 2 VIP Lounge Sofa Booths along North wall with warm amber wall sconces & cocktail glasses
  const glassGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.024, 0.1, 8));
  const bucketGeo = trackGeo(new THREE.CylinderGeometry(0.095, 0.075, 0.17, 10));
  const vipBoothCenters = [37.45, 40.85];
  for (let b = 0; b < vipBoothCenters.length; b++) {
    const cx = vipBoothCenters[b];
    addBox(2.5, 0.44, 0.62, cx, 0.22, -17.46, leatherMat);
    addBox(2.5, 0.56, 0.16, cx, 0.68, -17.7, leatherMat);
    addBox(0.24, 0.58, 1.32, cx - 1.18, 0.29, -17.08, leatherMat);
    addBox(0.24, 0.58, 1.32, cx + 1.18, 0.29, -17.08, leatherMat);
    // Illuminated VIP cocktail table
    addBox(1.3, 0.42, 0.62, cx, 0.21, -16.65, barMarbleMat);
    addBox(1.34, 0.026, 0.66, cx, 0.43, -16.65, b === 0 ? neonAmberMat : neonCyanMat);
    // Ice bucket & cocktail tumblers on VIP table
    const bucket = new THREE.Mesh(bucketGeo, trussMat);
    bucket.position.set(cx, 0.52, -16.65);
    clubGroup.add(bucket);
    for (const gx of [-0.36, 0.36]) {
      const glass = new THREE.Mesh(glassGeo, b === 0 ? neonAmberMat : neonCyanMat);
      glass.position.set(cx + gx, 0.49, -16.62);
      clubGroup.add(glass);
    }
    // Warm amber architectural wall sconce above each VIP booth
    addBox(0.08, 0.36, 0.06, cx - 0.75, 1.68, -17.85, trussMat);
    addBox(0.05, 0.26, 0.04, cx - 0.75, 1.68, -17.81, neonAmberMat);
    addBox(0.08, 0.36, 0.06, cx + 0.75, 1.68, -17.85, trussMat);
    addBox(0.05, 0.26, 0.04, cx + 0.75, 1.68, -17.81, neonAmberMat);
  }

  // =========================================================================
  // 6. CINEMATIC WARM-VS-COOL 5-POINTLIGHT POOL PRESETS (reuses Betuah's 5 PointLights!)
  // =========================================================================
  const clubLightPresets: readonly ClubLightPreset[] = [
    { x: 37.7, y: 2.35, z: -12.0, color: 0xff1e7a, altColor: 0xc026d3, intensity: 4.8, distance: 11.5, pulseScale: 0.42 },
    { x: 40.9, y: 2.55, z: -12.2, color: 0x00d8ff, altColor: 0x3b82f6, intensity: 4.2, distance: 12.0, pulseScale: 0.32 },
    { x: 38.8, y: 2.15, z: -16.6, color: 0xff8c2b, intensity: 3.2, distance: 8.5, pulseScale: 0.1 },
    { x: 40.7, y: 2.1, z: -7.4, color: 0xb026ff, intensity: 3.4, distance: 8.5, pulseScale: 0.16 },
    { x: 45.75, y: 2.15, z: -15.6, color: 0xe11d48, intensity: 2.8, distance: 7.5, pulseScale: 0.1 },
  ];

  // =========================================================================
  // 7. DETERMINISTIC SYNCED ANIMATION LOOP (identical across all clients at syncedNowMs!)
  // =========================================================================
  let lastLedFrameSlot = -1;

  const toSyncedSeconds = (syncedNowMs: number): number =>
    (((syncedNowMs % 86_400_000) + 86_400_000) % 86_400_000) * 0.001;

  const drawLedWall = (syncedNowMs: number, beatPulse: number, trackTitle?: string): void => {
    if (!ledCtx || !ledCanvas || !ledTex) return;
    const t = toSyncedSeconds(syncedNowMs);
    const w = ledCanvas.width;
    const h = ledCanvas.height;

    ledCtx.fillStyle = '#070411';
    ledCtx.fillRect(0, 0, w, h);

    // 16 equalizer bars driven deterministically by synced clock + beatPulse
    const barCount = 16;
    const barW = Math.floor(w / barCount);
    for (let i = 0; i < barCount; i++) {
      const wave = 0.45 + 0.55 * Math.sin(t * 4.6 + i * 0.55);
      const heightRatio = Math.min(0.92, 0.18 + wave * 0.48 + beatPulse * 0.32);
      const barH = Math.max(4, Math.floor(heightRatio * (h - 20)));
      const hue = (290 + i * 11 + t * 28) % 360;
      ledCtx.fillStyle = `hsl(${hue.toFixed(0)}, 95%, ${Math.round(52 + beatPulse * 18)}%)`;
      ledCtx.fillRect(i * barW + 1, h - barH, barW - 2, barH);
    }

    // Top banner text showing active DJ track title (or BETUAH NIGHT CLUB default)
    const banner = (trackTitle && trackTitle.trim().length > 0 ? trackTitle.trim() : 'BETUAH NIGHT CLUB')
      .toUpperCase()
      .slice(0, 18);
    ledCtx.fillStyle = `rgba(255, 255, 255, ${(0.82 + beatPulse * 0.18).toFixed(2)})`;
    ledCtx.font = 'bold 10px monospace';
    ledCtx.textAlign = 'center';
    ledCtx.textBaseline = 'top';
    ledCtx.fillText(banner, w / 2, 5);

    ledTex.needsUpdate = true;
  };

  // Initial static render so the LED wall looks great even on the very first frame
  drawLedWall(0, 0.4);

  const update = (
    _dtSec: number,
    syncedNowMs: number,
    beatPulse: number,
    isActive: boolean,
    trackTitle?: string
  ): void => {
    if (!isActive) return;

    const t = toSyncedSeconds(syncedNowMs);

    // Deterministic mirror disco ball angle + projected sparkle ring synced identically across all players
    const discoAngle = (t * 0.72) % (Math.PI * 2);
    discoBallGroup.rotation.y = discoAngle;
    sparkleRig.rotation.y = discoAngle * 1.4;

    // Sweep moving-head spotlights, volumetric beams & gliding dancefloor gobo pools
    for (let i = 0; i < movingHeads.length; i++) {
      const mh = movingHeads[i];
      const yaw = mh.baseYaw + Math.sin(t * mh.speed + mh.phase) * 0.65;
      const pitch = mh.basePitch + Math.cos(t * mh.speed * 0.7 + mh.phase) * 0.34;
      mh.pivot.rotation.y = yaw;
      mh.pivot.rotation.z = pitch;
      mh.coneMat.opacity = 0.16 + beatPulse * 0.16;

      // Project approximate floor gobo impact position directly beneath aimed beam
      const reach = Math.sin(pitch) * 2.55;
      const gx = Math.max(38.1, Math.min(44.2, mh.originX + Math.cos(yaw) * reach));
      const gz = Math.max(-15.8, Math.min(-8.4, mh.originZ - Math.sin(yaw) * reach));
      mh.goboMesh.position.set(gx, 0.012, gz);
      mh.goboMat.opacity = 0.16 + beatPulse * 0.22;
    }

    // Sweep neon lasers in smooth crisscrossing arcs
    for (let i = 0; i < lasers.length; i++) {
      const l = lasers[i];
      l.pivot.rotation.y = l.baseYAngle + Math.sin(t * 1.35 + l.phase) * 0.36;
      l.pivot.rotation.z = l.baseZAngle + Math.cos(t * 0.95 + l.phase * 1.3) * 0.18;
      l.mat.opacity = 0.36 + beatPulse * 0.48;
    }

    // Pulse speaker woofer rings & vertical stage LED pixel tubes on kick beat
    const wooferScale = 1 + beatPulse * 0.075;
    for (let i = 0; i < speakerWoofers.length; i++) {
      speakerWoofers[i].scale.setScalar(wooferScale);
    }
    for (let i = 0; i < pixelTubeMats.length; i++) {
      pixelTubeMats[i].opacity = 0.48 + beatPulse * 0.5;
    }

    // Subtle slow drift on atmospheric haze layers
    for (let i = 0; i < hazeMeshes.length; i++) {
      hazeMeshes[i].position.z = (i === 0 ? -12.6 : -11.2) + Math.sin(t * 0.35 + i * 2.1) * 0.55;
    }

    // Redraw LED wall canvas at ~18 Hz keyed to global frame slot
    const frameSlot = Math.floor(syncedNowMs / 55);
    if (frameSlot !== lastLedFrameSlot) {
      lastLedFrameSlot = frameSlot;
      drawLedWall(syncedNowMs, beatPulse, trackTitle);
    }
  };

  const dispose = (): void => {
    for (const tex of disposableTextures) tex.dispose();
    for (const geo of disposableGeos) geo.dispose();
    for (const mat of disposableMats) mat.dispose();
    parent.remove(clubGroup);
  };

  // Group all interior club elements (stage, truss, lasers, disco ball, bar, sofas, haze) into hallGroup
  // so the entire underground club hall can be culled cleanly when outside in Betuah!
  for (const child of [...clubGroup.children]) {
    if (child !== stairwellGroup && child !== hallGroup) {
      hallGroup.add(child);
    }
  }

  return {
    group: clubGroup,
    stairwellGroup,
    hallGroup,
    djConsoleHitbox,
    clubLightPresets,
    update,
    dispose,
  };
}
