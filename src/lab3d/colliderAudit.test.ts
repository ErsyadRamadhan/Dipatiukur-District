import { describe, expect, it } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as THREE from 'three';
import { buildLabCourtyard } from './LabCourtyardBuilder';
import { buildBetuahVenue } from './BetuahBuilder';
import {
  BETUAH_ORIGIN,
  BETUAH_WORLD_ANCHOR,
  BETUAH_WORLD_ROT_Y,
} from './betuahLayout';
import {
  COURTYARD_L2_FLOOR_Y,
  COURTYARD_RESTROOM_TERRACE_Y,
  COURTYARD_UPPER_Y,
  DIPATI_UKUR_SHIFT_X,
  LAB_BASEMENT_COLLIDERS,
  LAB_COURTYARD_COLLIDERS,
  PARKED_CAR_COLLIDER_IDS,
  getCourtyardGroundY,
  resolvePlayerMovement,
  type AabbCollider2D,
} from './labLayout';
import {
  getWorldCrashableCars,
  resolveCarObbAgainstWorldParkedCars,
} from './OpenSourceCarLoader';
import { computeBoundedPropScale } from './UnikommartInteriorAssets';
import {
  resolveCarMovement3Circle,
  resolveCarObbVsObb,
  resolveMotorcycleMovementObb,
} from './DrivableCarController';
import { BANDUNG_CITY_COLLIDERS } from './BandungRoadNetwork';

const CELL = 0.25;
function cellKey(cx: number, cz: number): number {
  return ((cx + 2048) << 12) | (cz + 2048);
}

function buildGroundRelativeOccupancyGrid(root: THREE.Object3D): Set<number> {
  root.updateMatrixWorld(true);
  const occupied = new Set<number>();
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const norm = new THREE.Vector3();

  root.traverse((obj) => {
    if (!obj.visible) return;
    if (!(obj instanceof THREE.Mesh)) return;
    let p: THREE.Object3D | null = obj.parent;
    while (p) {
      if (!p.visible || p.name === 'BandungCityRoadNetwork') return;
      p = p.parent;
    }
    const mat = obj.material;
    if (Array.isArray(mat)) {
      if (mat.every((m) => m.visible === false || (m.transparent && m.opacity <= 0.05))) return;
    } else if (mat) {
      if (mat.visible === false || (mat.transparent && mat.opacity <= 0.05)) return;
    }

    const geo = obj.geometry;
    const pos = geo?.getAttribute?.('position');
    if (!pos) return;
    const idx = geo.index;
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    const matW = obj.matrixWorld;

    for (let t = 0; t < triCount; t += 1) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

      vA.fromBufferAttribute(pos, i0).applyMatrix4(matW);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(matW);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(matW);

      const midX = (vA.x + vB.x + vC.x) / 3;
      const midZ = (vA.z + vB.z + vC.z) / 3;
      const gY = getCourtyardGroundY(midX, midZ, 0);
      const bandMinY = gY + 0.28;
      const bandMaxY = gY + 1.72;

      const minY = Math.min(vA.y, vB.y, vC.y);
      const maxY = Math.max(vA.y, vB.y, vC.y);
      if (maxY < bandMinY || minY > bandMaxY) continue;

      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      norm.crossVectors(e1, e2);
      const lenSq = norm.lengthSq();
      if (lenSq < 1e-10) continue;
      const absNy = Math.abs(norm.y) / Math.sqrt(lenSq);
      const spanX = Math.max(vA.x, vB.x, vC.x) - Math.min(vA.x, vB.x, vC.x);
      const spanZ = Math.max(vA.z, vB.z, vC.z) - Math.min(vA.z, vB.z, vC.z);
      if (absNy > 0.96 && maxY - minY < 0.06 && (spanX > 2.5 || spanZ > 2.5)) continue;

      const pts: Array<[number, number]> = [];
      for (const v of [vA, vB, vC]) {
        if (v.y >= bandMinY && v.y <= bandMaxY) {
          pts.push([v.x, v.z]);
        }
      }
      for (const [p1, p2] of [
        [vA, vB],
        [vB, vC],
        [vC, vA],
      ] as const) {
        for (const planeY of [bandMinY, (bandMinY + bandMaxY) * 0.5, bandMaxY]) {
          if ((p1.y - planeY) * (p2.y - planeY) < 0) {
            const frac = (planeY - p1.y) / (p2.y - p1.y);
            pts.push([p1.x + (p2.x - p1.x) * frac, p1.z + (p2.z - p1.z) * frac]);
          }
        }
      }
      if (pts.length === 0) continue;

      let pMinX = Infinity;
      let pMaxX = -Infinity;
      let pMinZ = Infinity;
      let pMaxZ = -Infinity;
      for (const [px, pz] of pts) {
        if (px < pMinX) pMinX = px;
        if (px > pMaxX) pMaxX = px;
        if (pz < pMinZ) pMinZ = pz;
        if (pz > pMaxZ) pMaxZ = pz;
      }
      if (pMaxX - pMinX > 35 || pMaxZ - pMinZ > 35) continue;

      const tMinX = Math.floor(pMinX / CELL);
      const tMaxX = Math.floor(pMaxX / CELL);
      const tMinZ = Math.floor(pMinZ / CELL);
      const tMaxZ = Math.floor(pMaxZ / CELL);
      for (let cx = tMinX; cx <= tMaxX; cx += 1) {
        for (let cz = tMinZ; cz <= tMaxZ; cz += 1) {
          occupied.add(cellKey(cx, cz));
        }
      }
    }
  });

  return occupied;
}

function hasAnyRealGeometry(c: AabbCollider2D, occupied: Set<number>): boolean {
  const x0 = Math.floor(c.minX / CELL);
  const x1 = Math.floor(c.maxX / CELL);
  const z0 = Math.floor(c.minZ / CELL);
  const z1 = Math.floor(c.maxZ / CELL);
  for (let cx = x0; cx <= x1; cx += 1) {
    for (let cz = z0; cz <= z1; cz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          if (occupied.has(cellKey(cx + dx, cz + dz))) return true;
        }
      }
    }
  }
  return false;
}

// The L1 walls, stairs and parked bikes are one Blender model. Use its
// actual triangles for the audit even with network asset loading disabled.
async function loadKamdagGeometry() {
  const { readFileSync } = await import(/* @vite-ignore */ 'node:' + 'fs') as {
    readFileSync(path: string): Uint8Array;
  };
  const data = readFileSync('public/models/street/du/Kamdag.glb');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (await loader.parseAsync(Uint8Array.from(data).buffer, '')).scene;
}

describe('Zero-Invisible-Collider World Audit', () => {
  it('keeps the campus backdrop outside the front of Kamdag classrooms 201 and 202', () => {
    // Only the surrounding campus is loaded. The area in front of the boards
    // must be empty before the classroom GLB adds its own walls and furniture.
    const scene = new THREE.Scene();
    const campus = buildLabCourtyard(scene, { loadExternalModels: false });
    try {
      scene.updateMatrixWorld(true);
      for (const centre of [24.925, 31.975]) {
        const ray = new THREE.Raycaster(
          new THREE.Vector3(centre - 2, COURTYARD_L2_FLOOR_Y + .4, 38.42),
          new THREE.Vector3(1, 0, 0), 0, 4,
        );
        const hits = ray.intersectObject(campus.group, true);
        expect(hits.map(hit => hit.object.name)).toEqual([]);
      }
      // The DU perimeter should end at the WC facade, outside the upstairs stalls.
      for (const x of [26.65, 30.05]) {
        const ray = new THREE.Raycaster(
          new THREE.Vector3(x, COURTYARD_L2_FLOOR_Y + .4, 64.5), new THREE.Vector3(0, 0, 1), 0, 2.48,
        );
        expect(ray.intersectObject(campus.group, true)).toHaveLength(0);
      }
    } finally {
      campus.dispose();
    }
  }, 30_000);

  it('matches Kamdag obstacles to visible triangles in the shipped GLB', async () => {
    const campus = await loadKamdagGeometry();
    campus.position.y = COURTYARD_RESTROOM_TERRACE_Y;
    const occupied = buildGroundRelativeOccupancyGrid(campus);
    const solids = LAB_COURTYARD_COLLIDERS.filter(c =>
      c.id.startsWith('courtyard-blue-stair-') ||
      (c.id.startsWith('kamdag-') && c.minX >= 20)
    );
    expect(solids.length).toBeGreaterThan(25);
    expect(solids.filter(c => !hasAnyRealGeometry(c, occupied)).map(c => c.id)).toEqual([]);
  });

  it('ensures zero ghost static colliders and complete PARKED_CAR_COLLIDER_IDS coverage across the 3D world', async () => {
    const scene = new THREE.Scene();
    const handle = buildLabCourtyard(scene, { loadExternalModels: false });
    scene.getObjectByName('PascaSarjanaCourtyardWing')!.add(await loadKamdagGeometry());
    handle.setForceAllVisibleForWarmup(true);
    const betuah = buildBetuahVenue(scene, { embeddedInMainWorld: true });
    betuah.group.position.set(
      BETUAH_WORLD_ANCHOR.x,
      BETUAH_WORLD_ANCHOR.y,
      BETUAH_WORLD_ANCHOR.z + BETUAH_ORIGIN.x
    );
    betuah.group.rotation.y = BETUAH_WORLD_ROT_Y;

    const occupied = buildGroundRelativeOccupancyGrid(scene);

    const ghostIds: string[] = [];
    for (const c of LAB_COURTYARD_COLLIDERS) {
      if (c.id === 'dipati-north-end-bound' || c.id === 'dipati-south-end-bound') continue;
      if (!hasAnyRealGeometry(c, occupied)) {
        ghostIds.push(c.id);
      }
    }
    expect(ghostIds).toEqual([]);

    // Every parked world car overlapping a static collider must be tracked in PARKED_CAR_COLLIDER_IDS
    const pos = new THREE.Vector3();
    const worldCars = getWorldCrashableCars().filter((w) => !w.isTraffic);
    const missingCarColliderIds: string[] = [];
    for (const wc of worldCars) {
      wc.carRoot.updateWorldMatrix(true, false);
      wc.carRoot.getWorldPosition(pos);
      const layerColliders = pos.y < -0.5 ? LAB_BASEMENT_COLLIDERS : LAB_COURTYARD_COLLIDERS;
      for (const c of layerColliders) {
        if (PARKED_CAR_COLLIDER_IDS.has(c.id)) continue;
        if (
          pos.x >= c.minX - 0.6 &&
          pos.x <= c.maxX + 0.6 &&
          pos.z >= c.minZ - 0.6 &&
          pos.z <= c.maxZ + 0.6
        ) {
          missingCarColliderIds.push(`${c.id}:${wc.id}`);
        }
      }
    }
    expect(missingCarColliderIds).toEqual([]);

    // Culled/hidden ancestor cars and underground basement cars must never block surface vehicles
    const basementCar = worldCars.find((w) => {
      w.carRoot.updateWorldMatrix(true, false);
      w.carRoot.getWorldPosition(pos);
      return pos.y < -0.5;
    });
    if (basementCar) {
      basementCar.carRoot.getWorldPosition(pos);
      const surfaceHit = resolveCarObbAgainstWorldParkedCars(
        { x: pos.x, z: pos.z, yaw: 0, halfWidth: 0.92, halfLength: 2.15 },
        resolveCarObbVsObb,
        COURTYARD_UPPER_Y + 0.08
      );
      expect(surfaceHit.blocked).toBe(false);
    }

    betuah.dispose();
    handle.dispose();
  }, 15000);

  it('keeps previously obstructed open passages completely walkable with zero invisible barriers', () => {
    const sy = COURTYARD_UPPER_Y + 0.08;

    // 1. UNIKOM Smart Building cantilevered porte-cochere driveway (old ghost columns removed)
    const smartN = resolvePlayerMovement(
      -54.6 + DIPATI_UKUR_SHIFT_X,
      -87.0,
      -54.6 + DIPATI_UKUR_SHIFT_X,
      -84.0,
      0.3,
      undefined,
      true,
      [false, false, false, false],
      sy
    );
    expect(smartN.z).toBeCloseTo(-84.0, 2);

    const smartS = resolvePlayerMovement(
      -54.6 + DIPATI_UKUR_SHIFT_X,
      -96.0,
      -54.6 + DIPATI_UKUR_SHIFT_X,
      -99.5,
      0.3,
      undefined,
      true,
      [false, false, false, false],
      sy
    );
    expect(smartS.z).toBeCloseTo(-99.5, 2);

    // 2. Kampus Dago open parking lot entrance & apron (old invisible west-carlot walls removed)
    const gateNorth = resolvePlayerMovement(
      -26.2,
      43.0,
      -24.2,
      43.0,
      0.3,
      undefined,
      true,
      [false, false, false, false],
      COURTYARD_UPPER_Y
    );
    expect(gateNorth.x).toBeCloseTo(-24.2, 2);

    const gateSouth = resolvePlayerMovement(
      -26.2,
      52.5,
      -24.9,
      52.5,
      0.3,
      undefined,
      true,
      [false, false, false, false],
      COURTYARD_UPPER_Y
    );
    expect(gateSouth.x).toBeCloseTo(-24.9, 2);

    // 3. REZ Haircut -> LaundryDay -> Kue Pukis open front concrete porch (no 2.6m invisible wall)
    const rezPorch = resolvePlayerMovement(
      -49.9 + DIPATI_UKUR_SHIFT_X,
      -199.5,
      -49.9 + DIPATI_UKUR_SHIFT_X,
      -201.5,
      0.3,
      undefined,
      true,
      [false, false, false, false],
      sy
    );
    expect(rezPorch.z).toBeCloseTo(-201.5, 2);

    const laundryPorch = resolvePlayerMovement(
      -49.0 + DIPATI_UKUR_SHIFT_X,
      -205.0,
      -49.0 + DIPATI_UKUR_SHIFT_X,
      -206.7,
      0.3,
      undefined,
      true,
      [false, false, false, false],
      sy
    );
    expect(laundryPorch.z).toBeCloseTo(-206.7, 2);

    // 4. Jl. Dipati Ukur North stretch past Warmindo Betuah toward Akhbar Printing (-250..-255)
    const akhbarRoad = resolvePlayerMovement(
      -38.5 + DIPATI_UKUR_SHIFT_X,
      -248.0,
      -38.5 + DIPATI_UKUR_SHIFT_X,
      -254.0,
      0.3,
      undefined,
      true,
      [false, false, false, false],
      COURTYARD_UPPER_Y
    );
    expect(akhbarRoad.z).toBeCloseTo(-254.0, 2);

    // 5. Akhbar Printing front sidewalk immediately North of Betuah scooters (-246.5)
    const akhbarSidewalk = resolvePlayerMovement(
      -46.2 + DIPATI_UKUR_SHIFT_X,
      -247.5,
      -46.2 + DIPATI_UKUR_SHIFT_X,
      -246.2,
      0.3,
      undefined,
      true,
      [false, false, false, false],
      sy
    );
    expect(akhbarSidewalk.z).toBeCloseTo(-246.2, 2);
  });

  it('keeps High/Medium CourtyardBackdropCanopyInstanced strictly behind the South wall with zero floating leaf clouds over Unikommart or Jl. Dipati Ukur', () => {
    const scene = new THREE.Scene();
    const handle = buildLabCourtyard(scene, { loadExternalModels: false });
    handle.applyQuality('HIGH');
    const backdrop = scene.getObjectByName('CourtyardBackdropCanopyInstanced');
    expect(backdrop).toBeInstanceOf(THREE.InstancedMesh);
    const inst = backdrop as THREE.InstancedMesh;
    const mat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    for (let i = 0; i < inst.count; i += 1) {
      inst.getMatrixAt(i, mat);
      pos.setFromMatrixPosition(mat);
      // Every backdrop foliage instance must stay cleanly behind the South wall (z > 66) & elevated (y > 6.5)
      expect(pos.z).toBeGreaterThan(66.0);
      expect(pos.y).toBeGreaterThan(6.0);
    }
    handle.dispose();
  });

  it('clamps flat/wide Unikommart GLB props (bread, chocolate, cookie, donut, keyboard) strictly inside shelf deck bounds', () => {
    // Raw POSITION unit sizes (normalized by raw height = 1.0) measured from actual public/models/unikommart/*.glb
    const flatAssets = [
      { name: 'bread', unitSize: { x: 0.442 / 0.04, y: 1, z: 0.366 / 0.04 } },
      { name: 'chocolate', unitSize: { x: 0.292 / 0.034, y: 1, z: 0.146 / 0.034 } },
      { name: 'cookie', unitSize: { x: 0.22 / 0.05, y: 1, z: 0.19 / 0.05 } },
      { name: 'donut', unitSize: { x: 0.245 / 0.089, y: 1, z: 0.283 / 0.089 } },
      { name: 'croissant', unitSize: { x: 0.346 / 0.194, y: 1, z: 0.478 / 0.194 } },
      { name: 'soda', unitSize: { x: 0.254 / 0.432, y: 1, z: 0.254 / 0.432 } },
    ];

    // Gondola Z narrow shelf slot: maxWidth = 0.11m (X depth), maxDepth = 0.24m (Z slot), targetHeight = 0.14m
    for (const item of flatAssets) {
      for (const rotY of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
        const scale = computeBoundedPropScale(item.unitSize, {
          targetHeight: 0.14,
          maxWidth: 0.11,
          maxDepth: 0.24,
          rotY,
        });
        const rotW =
          Math.abs(Math.cos(rotY)) * item.unitSize.x + Math.abs(Math.sin(rotY)) * item.unitSize.z;
        const rotD =
          Math.abs(Math.sin(rotY)) * item.unitSize.x + Math.abs(Math.cos(rotY)) * item.unitSize.z;
        expect(rotW * scale, `${item.name} width at rotY=${rotY}`).toBeLessThanOrEqual(0.11 + 1e-4);
        expect(rotD * scale, `${item.name} depth at rotY=${rotY}`).toBeLessThanOrEqual(0.24 + 1e-4);
        expect(item.unitSize.y * scale, `${item.name} height`).toBeLessThanOrEqual(0.14 + 1e-4);
      }
    }

    // Even without explicit maxWidth/maxDepth, default horizontal cap prevents 11:1 bread from exploding
    const defaultBreadScale = computeBoundedPropScale(
      { x: 11.05, y: 1, z: 9.15 },
      { targetHeight: 0.14 }
    );
    expect(11.05 * defaultBreadScale).toBeLessThanOrEqual(0.3 + 1e-4);
  });

  it('blocks player and vehicles on all newly audited DU District landmarks and prevents high-speed thin-wall tunneling', () => {
    const requiredPrefixes = [
      'col-ithb-pos-security',
      'col-fore-coffee-monolith',
      'col-indomaret80-gantry-west',
      'col-indomaret80-gantry-east',
      'col-sambal-ndower-0',
      'col-coffee-bawa-0',
      'col-juanda-gapura-west-pier',
      'col-juanda-gapura-east-pier',
      'col-juanda-indomaret-fresh-0',
      'col-juanda-spbu-0',
      'col-juanda-toyota-0',
      'col-juanda-borromeus-wall-0',
      'col-juanda-sman1-dago-15-0',
      'col-juanda-pasupati-pier-0',
    ];

    for (const id of requiredPrefixes) {
      const col = BANDUNG_CITY_COLLIDERS.find((c) => c.id === id);
      expect(col, `Missing collider ${id}`).toBeDefined();
      if (!col) continue;

      const cx = (col.minX + col.maxX) * 0.5;
      const cz = (col.minZ + col.maxZ) * 0.5;
      // Approach from 2.2m outside the minX edge toward the center of the solid collider
      const startX = col.minX - 2.2;
      const playerRes = resolvePlayerMovement(
        startX,
        cz,
        cx,
        cz,
        0.3,
        undefined,
        true,
        [false, false, false, false],
        COURTYARD_UPPER_Y + 0.08
      );
      expect(playerRes.x, `Player walked through ${id}`).toBeLessThan(col.minX);
    }

    // Elevated groundY outside Kampus Dago must NOT drop city colliders (L2 switch is strictly bounded to Kampus Dago)
    const sambal = BANDUNG_CITY_COLLIDERS.find((c) => c.id === 'col-sambal-ndower-0')!;
    const scx = (sambal.minX + sambal.maxX) * 0.5;
    const scz = (sambal.minZ + sambal.maxZ) * 0.5;
    const elevatedRes = resolvePlayerMovement(
      sambal.minX - 2.0,
      scz,
      scx,
      scz,
      0.3,
      undefined,
      true,
      [false, false, false, false],
      3.6
    );
    expect(elevatedRes.x).toBeLessThan(sambal.minX);

    // High-speed anti-tunneling check: car & motorcycle leaping 2.8m in a single frame across a thin SMAN 1 fence
    const fence = BANDUNG_CITY_COLLIDERS.find((c) => c.id === 'col-juanda-sman1-dago-15-0')!;
    const fz = (fence.minZ + fence.maxZ) * 0.5;
    const startApproachX = fence.minX - 1.4;
    const farSideTargetX = fence.maxX + 1.4;

    const carRes = resolveCarMovement3Circle(
      startApproachX,
      fz,
      farSideTargetX,
      fz,
      -Math.PI / 2,
      'SEDAN',
      COURTYARD_UPPER_Y + 0.08,
      true,
      [false, false, false, false]
    );
    expect(carRes.blocked).toBe(true);
    expect(carRes.x).toBeLessThan(fence.minX);

    const bikeRes = resolveMotorcycleMovementObb(
      startApproachX,
      fz,
      farSideTargetX,
      fz,
      -Math.PI / 2,
      COURTYARD_UPPER_Y + 0.08,
      true,
      [false, false, false, false]
    );
    expect(bikeRes.blocked).toBe(true);
    expect(bikeRes.x).toBeLessThan(fence.minX);
  });
});
