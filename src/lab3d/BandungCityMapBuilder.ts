import { createTreeTrunk, createTreeCrown, createTreeMaterial } from './TreeAssets';
import { createDagoAirParticles, createDagoSurfaceDetail } from './DagoSurfaceDetail';
import { buildDagoFrontages } from './DagoFrontages';
import { buildDagoShoeShop } from './DagoShoeShop';
import { createPropCuller } from './roadsidePropCulling';
import { DU_BOULEVARD, DU_FORK_HALF_WIDTH, isDuBoulevard, isDuSouthTaper, isJuandaApproach, isSekeloaApproach, roadHalfWidthAt, roadFrameAt, buildSegmentRibbonGeo, buildJunctionCornerFillGeos, pathSlice, straightPath, type RoadFrame } from './bandungRoadPaths';
import * as THREE from 'three';
import { islandEdge, islandRise, sekeloaPoint, SEKELOA_YAW, SEKELOA_SOUTH_MOUTH_M, SPBU_INLET_M } from './sekeloaJunctionLayout';
import { isPertaminaDrivewayCut, SPBU_SEKELOA_RISE_M } from './fuelStations';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BANDUNG_DIPATI_ANGLE_RAD,
  BANDUNG_DUMMY_BUILDINGS,
  BANDUNG_FRONTAGE_LINKS,
  BANDUNG_NODES,
  BANDUNG_ROADBLOCKS,
  BANDUNG_ROADS,
  BANDUNG_ROAD_SEGMENTS,
  BANDUNG_ROAD_PATHS,
  snapPointToRoadSegment,
  BANDUNG_STREET_FURNITURE_PLACEMENTS,
  BORROMEUS_COMPOUND_ZONES,
  DAGO_CROSSINGS,
  DAGO_INSET_KERBS,
  PASUPATI_TURN,
  DAGO_SIDE_STREETS,
  DAGO_WEST_LOTS,
  DISTRICT_DRIVEWAYS,
  DISTRICT_GARDENS,
  MONJU_COMPOUND_ZONES,
  MONJU_FRAME,
  MONJU_SOUTH_POOL_POS,
  SIMPANG_DAGO_MCD_ACCESS,
  SIMPANG_DAGO_TRIM,
  UNPAD_COMPOUND_ZONES,
  pxToGame,
  type BandungDummyBuilding,
  type BandungDummyBuildingKind,
  type BandungNodeId,
} from './BandungRoadNetwork';
import {
  BANDUNG_ASPHALT_REPEAT_M,
  BANDUNG_SIDEWALK_ATLAS_CELLS,
  BANDUNG_SIDEWALK_ATLAS_INSET,
  createBandungArchTrimTextures,
  createBandungBarrierTexture,
  createBandungBuildingFacadeTextures,
  createBandungFlatRoofDeckTextures,
  createDistrictSignAtlas,
  createBandungKanstinCurbTextures,
  createBandungRoadAsphaltTextures,
  createBandungRoadPaintTexture,
  createBandungSidewalkPavingTextures,
  createBandungStreetSignTexture,
  createBandungTerracottaRoofTextures,
  createBandungTreeBarkTextures,
  createBandungUrbanGroundTextures,
  createPbrMaterialParams,
  type PbrTexturePair,
} from './BandungCityTextures';
import type { GraphicsQuality } from '../store/useLabStore';
import { COURTYARD_UPPER_Y } from './labLayout';
import { batchStaticMeshes, freezeStaticTransforms } from './scenePerfUtils';
import {
  ViewCuller,
  aabbFromObject,
  makeBuildingOccluder,
  type CullAabb,
  type ViewCullTarget,
} from './viewCulling';
import { buildMonjuMonument } from './MonjuMonumentBuilder';
import { buildMonjuOuterPerimeter } from './MonjuOuterPerimeterBuilder';
import { buildSimpangDagoIntersection } from './SimpangDagoIntersectionBuilder';
import { buildDipatiUkurStorefronts } from './DipatiUkurStorefronts';
import { getDipatiUkurStorefrontLots } from './dipatiUkurStorefrontLayout';
import { buildJuandaDagoBoulevard } from './JuandaDagoBoulevardBuilder';
import { buildUnpadMonjuBoulevard } from './UnpadMonjuBoulevardBuilder';
import {
  buildDipatiUkurSidewalkDetails,
  getDipatiUkurSidewalkSpans,
  type DipatiUkurSidewalkSection,
  type SidewalkFinish,
} from './dipatiUkurSidewalkProfile';
import { buildUnpadDipatiUkurFront } from './UnpadDipatiUkurFrontBuilder';
import { applyBandungElevationToObject, getBandungElevationDeltaY } from './bandungElevationProfile';

export interface BandungCityMapHandle {
  group: THREE.Group;
  applyQuality: (quality: GraphicsQuality) => void;
  updateDistanceCulling: (
    playerPos: { x: number; z: number },
    renderDistance: number,
    quality: GraphicsQuality
  ) => void;
  updateViewCulling: (camera: THREE.Camera, fogFar?: number) => void;
  setForceAllVisibleForWarmup: (forceAll: boolean, focus?: { x: number; z: number }) => void;
  dispose: () => void;
}

interface DynamicMeshBuffer {
  pos: number[];
  norm: number[];
  uv: number[];
  col: number[];
}

function createMeshBuffer(): DynamicMeshBuffer {
  return { pos: [], norm: [], uv: [], col: [] };
}

function finalizeMeshBuffer(buf: DynamicMeshBuffer): THREE.BufferGeometry | null {
  if (buf.pos.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  return geo;
}

const SURFACE_CELL_METERS = 192;

// Assign whole triangles to cells so UVs, normals and road seams stay intact.
function partitionSurface(geometry: THREE.BufferGeometry): THREE.BufferGeometry[] {
  if (geometry.index) return [geometry];
  const position = geometry.getAttribute('position');
  const cells = new Map<string, number[]>();
  for (let i = 0; i < position.count; i += 3) {
    const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
    const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
    const key = Math.floor(x / SURFACE_CELL_METERS) + ',' + Math.floor(z / SURFACE_CELL_METERS);
    let triangles = cells.get(key);
    if (!triangles) {
      triangles = [];
      cells.set(key, triangles);
    }
    triangles.push(i);
  }
  if (cells.size <= 1) return [geometry];

  const surfaces: THREE.BufferGeometry[] = [];
  for (const triangles of cells.values()) {
    const surface = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      const stride = attribute.itemSize;
      const data = new Float32Array(triangles.length * 3 * stride);
      let offset = 0;
      for (const triangle of triangles) {
        const first = triangle * stride;
        for (let j = first; j < first + 3 * stride; j += 1) {
          data[offset++] = attribute.array[j];
        }
      }
      surface.setAttribute(name, new THREE.BufferAttribute(data, stride, attribute.normalized));
    }
    surfaces.push(surface);
  }
  geometry.dispose();
  return surfaces;
}

/**
 * Appends a single triangle with automatic outward-normal winding verification
 * (guarantees zero inside-out walls or roof slopes regardless of input vertex order).
 */
function pushOrientedTri(
  buf: DynamicMeshBuffer,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  c: readonly [number, number, number],
  uvA: readonly [number, number],
  uvB: readonly [number, number],
  uvC: readonly [number, number],
  expectedNormal: readonly [number, number, number],
  rgb: readonly [number, number, number]
): void {
  const e1x = b[0] - a[0];
  const e1y = b[1] - a[1];
  const e1z = b[2] - a[2];
  const e2x = c[0] - a[0];
  const e2y = c[1] - a[1];
  const e2z = c[2] - a[2];

  let nx = e1y * e2z - e1z * e2y;
  let ny = e1z * e2x - e1x * e2z;
  let nz = e1x * e2y - e1y * e2x;
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-8) return;

  const dot = nx * expectedNormal[0] + ny * expectedNormal[1] + nz * expectedNormal[2];
  let v1 = b;
  let v2 = c;
  let t1 = uvB;
  let t2 = uvC;
  if (dot < 0) {
    v1 = c;
    v2 = b;
    t1 = uvC;
    t2 = uvB;
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  const invLen = 1 / len;
  nx *= invLen;
  ny *= invLen;
  nz *= invLen;

  buf.pos.push(a[0], a[1], a[2], v1[0], v1[1], v1[2], v2[0], v2[1], v2[2]);
  buf.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  buf.uv.push(uvA[0], uvA[1], t1[0], t1[1], t2[0], t2[1]);
  buf.col.push(rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2]);
}

function pushOrientedQuad(
  buf: DynamicMeshBuffer,
  v0: readonly [number, number, number],
  v1: readonly [number, number, number],
  v2: readonly [number, number, number],
  v3: readonly [number, number, number],
  uv0: readonly [number, number],
  uv1: readonly [number, number],
  uv2: readonly [number, number],
  uv3: readonly [number, number],
  expectedNormal: readonly [number, number, number],
  rgb: readonly [number, number, number]
): void {
  pushOrientedTri(buf, v0, v1, v2, uv0, uv1, uv2, expectedNormal, rgb);
  pushOrientedTri(buf, v0, v2, v3, uv0, uv2, uv3, expectedNormal, rgb);
}

/**
 * Appends a world-rotated solid box into `buf` with metric UVs on all 6 faces.
 */
function pushMetricBox(
  buf: DynamicMeshBuffer,
  cx: number,
  yBottom: number,
  cz: number,
  width: number,
  height: number,
  depth: number,
  rotY: number,
  uvScale: number,
  rgb: readonly [number, number, number]
): void {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const yTop = yBottom + height;

  const toW = (lx: number, y: number, lz: number): [number, number, number] => [
    cx + lx * cos + lz * sin,
    y,
    cz - lx * sin + lz * cos,
  ];
  const nToW = (lx: number, ny: number, lz: number): [number, number, number] => [
    lx * cos + lz * sin,
    ny,
    -lx * sin + lz * cos,
  ];

  const b00 = toW(-hw, yBottom, -hd);
  const b10 = toW(hw, yBottom, -hd);
  const b11 = toW(hw, yBottom, hd);
  const b01 = toW(-hw, yBottom, hd);
  const t00 = toW(-hw, yTop, -hd);
  const t10 = toW(hw, yTop, -hd);
  const t11 = toW(hw, yTop, hd);
  const t01 = toW(-hw, yTop, hd);

  const uW = Math.max(0.25, width / uvScale);
  const uD = Math.max(0.25, depth / uvScale);
  const vH = Math.max(0.15, height / uvScale);

  // +Z, -Z, +X, -X walls
  pushOrientedQuad(buf, b01, b11, t11, t01, [0, 0], [uW, 0], [uW, vH], [0, vH], nToW(0, 0, 1), rgb);
  pushOrientedQuad(buf, b10, b00, t00, t10, [0, 0], [uW, 0], [uW, vH], [0, vH], nToW(0, 0, -1), rgb);
  pushOrientedQuad(buf, b11, b10, t10, t11, [0, 0], [uD, 0], [uD, vH], [0, vH], nToW(1, 0, 0), rgb);
  pushOrientedQuad(buf, b00, b01, t01, t00, [0, 0], [uD, 0], [uD, vH], [0, vH], nToW(-1, 0, 0), rgb);
  // Top + Bottom
  pushOrientedQuad(buf, t01, t11, t10, t00, [0, 0], [uW, 0], [uW, uD], [0, uD], [0, 1, 0], rgb);
  pushOrientedQuad(buf, b00, b10, b11, b01, [0, 0], [uW, 0], [uW, uD], [0, uD], [0, -1, 0], rgb);
}

/**
 * Appends a Bandung building's 4 metric-UV architectural walls into its archetype buffer.
 * Ground floor maps strictly to UV v in [0.005, 0.495]; each upper floor maps strictly
 * to UV v in [0.505, 0.995], with integer bay horizontal snapping so windows are never sliced.
 */
function appendArchitecturalBuildingWalls(
  buf: DynamicMeshBuffer,
  b: BandungDummyBuilding,
  baseY: number,
  rgb: readonly [number, number, number]
): void {
  const cos = Math.cos(b.rotY);
  const sin = Math.sin(b.rotY);
  const hw = b.width * 0.5;
  const hd = b.depth * 0.5;

  const toW = (lx: number, y: number, lz: number): [number, number, number] => [
    b.cx + lx * cos + lz * sin,
    y,
    b.cz - lx * sin + lz * cos,
  ];
  const nToW = (lx: number, lz: number): [number, number, number] => [
    lx * cos + lz * sin,
    0,
    -lx * sin + lz * cos,
  ];

  // Floor vertical bands: Ground Floor (<= 3.4m) + N equal Upper Floors (~3.2m each)
  const gfH = Math.min(b.height, 3.4);
  const remH = Math.max(0, b.height - gfH);
  const bands: Array<{ y0: number; y1: number; v0: number; v1: number }> = [
    { y0: baseY, y1: baseY + gfH, v0: 0.005, v1: 0.495 },
  ];
  if (remH > 0.35) {
    const numUpper = Math.max(1, Math.round(remH / 3.2));
    const upperStep = remH / numUpper;
    for (let f = 0; f < numUpper; f += 1) {
      bands.push({
        y0: baseY + gfH + f * upperStep,
        y1: baseY + gfH + (f + 1) * upperStep,
        v0: 0.505,
        v1: 0.995,
      });
    }
  }

  const faces: Array<{
    ax: number;
    az: number;
    bx: number;
    bz: number;
    nx: number;
    nz: number;
    span: number;
  }> = [
    { ax: -hw, az: hd, bx: hw, bz: hd, nx: 0, nz: 1, span: b.width },
    { ax: hw, az: -hd, bx: -hw, bz: -hd, nx: 0, nz: -1, span: b.width },
    { ax: hw, az: hd, bx: hw, bz: -hd, nx: 1, nz: 0, span: b.depth },
    { ax: -hw, az: -hd, bx: -hw, bz: hd, nx: -1, nz: 0, span: b.depth },
  ];

  for (const face of faces) {
    // Snap horizontal UV to whole architectural bays (0.5 texture = 1 bay = ~3.2m)
    const uMax = Math.max(1, Math.round(face.span / 3.2)) * 0.5;
    const wNorm = nToW(face.nx, face.nz);
    for (const band of bands) {
      const p0 = toW(face.ax, band.y0, face.az);
      const p1 = toW(face.bx, band.y0, face.bz);
      const p2 = toW(face.bx, band.y1, face.bz);
      const p3 = toW(face.ax, band.y1, face.az);
      pushOrientedQuad(
        buf,
        p0,
        p1,
        p2,
        p3,
        [0, band.v0],
        [uMax, band.v0],
        [uMax, band.v1],
        [0, band.v1],
        wNorm,
        rgb
      );
    }
  }
}

/**
 * Appends a 3D hipped Bandung terracotta genteng roof (for HOUSE & CAMPUS) with eave overhang.
 * Returns the peak Y height for signboard placement clearance.
 */
function appendHippedTerracottaRoof(
  buf: DynamicMeshBuffer,
  b: BandungDummyBuilding,
  baseY: number,
  rgb: readonly [number, number, number]
): number {
  const cos = Math.cos(b.rotY);
  const sin = Math.sin(b.rotY);
  const ov = 0.48;
  const hw = b.width * 0.5 + ov;
  const hd = b.depth * 0.5 + ov;
  const eaveY = baseY + b.height;
  const ridgeH = Math.min(2.9, Math.max(1.2, Math.min(b.width, b.depth) * 0.22));
  const peakY = eaveY + ridgeH;

  const toW = (lx: number, y: number, lz: number): [number, number, number] => [
    b.cx + lx * cos + lz * sin,
    y,
    b.cz - lx * sin + lz * cos,
  ];
  const nToW = (lx: number, ny: number, lz: number): [number, number, number] => [
    lx * cos + lz * sin,
    ny,
    -lx * sin + lz * cos,
  ];

  // Four eave corners
  const c00 = toW(-hw, eaveY, -hd);
  const c10 = toW(hw, eaveY, -hd);
  const c11 = toW(hw, eaveY, hd);
  const c01 = toW(-hw, eaveY, hd);

  const tileScale = 3.6;
  if (hw >= hd) {
    const ridgeHalf = Math.max(0.25, hw - hd * 0.65);
    const r0 = toW(-ridgeHalf, peakY, 0);
    const r1 = toW(ridgeHalf, peakY, 0);
    const slopeLong = Math.hypot(hd, ridgeH) / tileScale;
    const slopeEnd = Math.hypot(hw - ridgeHalf, ridgeH) / tileScale;
    const uLong = (hw * 2) / tileScale;
    const uRidge = (ridgeHalf * 2) / tileScale;
    const uPad = (uLong - uRidge) * 0.5;
    const uEnd = (hd * 2) / tileScale;

    // +Z trapezoid, -Z trapezoid, +X hip triangle, -X hip triangle
    pushOrientedQuad(buf, c01, c11, r1, r0, [0, 0], [uLong, 0], [uLong - uPad, slopeLong], [uPad, slopeLong], nToW(0, 0.7, 0.7), rgb);
    pushOrientedQuad(buf, c10, c00, r0, r1, [0, 0], [uLong, 0], [uLong - uPad, slopeLong], [uPad, slopeLong], nToW(0, 0.7, -0.7), rgb);
    pushOrientedTri(buf, c11, c10, r1, [0, 0], [uEnd, 0], [uEnd * 0.5, slopeEnd], nToW(0.7, 0.7, 0), rgb);
    pushOrientedTri(buf, c00, c01, r0, [0, 0], [uEnd, 0], [uEnd * 0.5, slopeEnd], nToW(-0.7, 0.7, 0), rgb);
  } else {
    const ridgeHalf = Math.max(0.25, hd - hw * 0.65);
    const r0 = toW(0, peakY, -ridgeHalf);
    const r1 = toW(0, peakY, ridgeHalf);
    const slopeLong = Math.hypot(hw, ridgeH) / tileScale;
    const slopeEnd = Math.hypot(hd - ridgeHalf, ridgeH) / tileScale;
    const uLong = (hd * 2) / tileScale;
    const uRidge = (ridgeHalf * 2) / tileScale;
    const uPad = (uLong - uRidge) * 0.5;
    const uEnd = (hw * 2) / tileScale;

    // +X trapezoid, -X trapezoid, +Z hip triangle, -Z hip triangle
    pushOrientedQuad(buf, c11, c10, r0, r1, [0, 0], [uLong, 0], [uLong - uPad, slopeLong], [uPad, slopeLong], nToW(0.7, 0.7, 0), rgb);
    pushOrientedQuad(buf, c00, c01, r1, r0, [0, 0], [uLong, 0], [uLong - uPad, slopeLong], [uPad, slopeLong], nToW(-0.7, 0.7, 0), rgb);
    pushOrientedTri(buf, c01, c11, r1, [0, 0], [uEnd, 0], [uEnd * 0.5, slopeEnd], nToW(0, 0.7, 0.7), rgb);
    pushOrientedTri(buf, c10, c00, r0, [0, 0], [uEnd, 0], [uEnd * 0.5, slopeEnd], nToW(0, 0.7, -0.7), rgb);
  }

  // Soffit underside closing the eave overhang cleanly
  pushOrientedQuad(buf, c00, c10, c11, c01, [0, 0], [1, 0], [1, 1], [0, 1], [0, -1, 0], [rgb[0] * 0.65, rgb[1] * 0.65, rgb[2] * 0.65]);
  return peakY;
}

/**
 * Appends a flat commercial/hospital roof deck with raised parapet rim and rooftop utility penthouse.
 * Returns the top Y height for signboard placement clearance.
 */
function appendFlatParapetRoof(
  buf: DynamicMeshBuffer,
  b: BandungDummyBuilding,
  baseY: number,
  rgb: readonly [number, number, number]
): number {
  const roofY = baseY + b.height;
  const parapetH = b.kind === 'HOSPITAL' ? 0.75 : 0.58;
  // Main roof parapet slab
  pushMetricBox(buf, b.cx, roofY, b.cz, b.width + 0.34, parapetH, b.depth + 0.34, b.rotY, 6.0, rgb);

  let topY = roofY + parapetH;
  // Rooftop HVAC / staircase penthouse mass on taller buildings for authentic Bandung skyline
  if (b.height >= 10.5 && b.width >= 10 && b.depth >= 10) {
    const pentW = Math.min(b.width * 0.36, 7.5);
    const pentD = Math.min(b.depth * 0.34, 6.2);
    const pentH = b.kind === 'HOSPITAL' ? 2.1 : 1.55;
    pushMetricBox(
      buf,
      b.cx,
      topY,
      b.cz,
      pentW,
      pentH,
      pentD,
      b.rotY,
      4.5,
      [rgb[0] * 0.92, rgb[1] * 0.92, rgb[2] * 0.92]
    );
    topY += pentH;
  }
  return topY;
}

// Subdivide long straights for elevation. All layers share the curve samples.
function gradeSamples(path: readonly RoadFrame[], spacing = 8) {
  const result = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const count = Math.ceil((b.m - a.m) / spacing);
    for (let j = 1; j < count; j++) {
      const t = j / count;
      result.push({ m: a.m + t * (b.m - a.m), x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z),
        nx: a.nx + t * (b.nx - a.nx), nz: a.nz + t * (b.nz - a.nz) });
    }
    result.push(b);
  }
  return result;
}

function sidewalkEdgeFrame(x: number, z: number) {
  const road = snapPointToRoadSegment(x, z);
  if (!road) return null;
  const path = BANDUNG_ROAD_PATHS.paths.get(road.seg);
  if (!path) return null;
  const frame = roadFrameAt(path, road.distToFrom);
  const halfWidth = roadHalfWidthAt(road.seg, road.distToFrom);
  return { road, frame, edge: halfWidth + road.seg.sidewalkWidth };
}

function buildFrontageSlab(
  cx: number,
  cz: number,
  ox: number,
  oz: number,
  halfDepth: number,
  halfWidth: number,
  topY: number,
  bottomY: number
): THREE.BufferGeometry {
  const tx = -oz;
  const tz = ox;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const inset = BANDUNG_SIDEWALK_ATLAS_INSET;
  const scale = .5 - 2 * inset;
  type Point = [number, number, number];
  const point = (d: number, w: number): Point => [cx + ox * d + tx * w, topY, cz + oz * d + tz * w];
  function quad(a: Point, b: Point, c: Point, d: Point, normal: Point, width: number, height: number) {
    const u = inset + scale * Math.min(1, width / 2.4);
    const v = inset + scale * height / 4.8;
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) normals.push(...normal);
    uvs.push(inset, inset, u, inset, u, v, inset, inset, u, v, inset, v);
  }
  function wall(a: Point, b: Point) {
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const length = Math.hypot(dx, dz);
    quad(a, [a[0], bottomY, a[2]], [b[0], bottomY, b[2]], b,
      [-dz / length, 0, dx / length], topY - bottomY, length);
  }
  // Restart UVs at atlas boundaries, never interpolate wrapped corner UVs across a whole lot.
  for (let x = -halfDepth; x < halfDepth - 1e-6; x += 2.4) {
    const endX = Math.min(halfDepth, x + 2.4);
    for (let z = -halfWidth; z < halfWidth - 1e-6; z += 4.8) {
      const endZ = Math.min(halfWidth, z + 4.8);
      const a = point(x, z), b = point(x, endZ), c = point(endX, endZ), d = point(endX, z);
      quad(b, c, d, a, [0, 1, 0], endX - x, endZ - z);
      if (x === -halfDepth) wall(a, b);
      if (endZ === halfWidth) wall(b, c);
      if (endX === halfDepth) wall(c, d);
      if (z === -halfWidth) wall(d, a);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/** Pave the strip between the sidewalk and a street-facing building with the same trotoar. */
function buildBuildingFrontagePad(
  building: BandungDummyBuilding,
  topY: number,
  bottomY: number
): THREE.BufferGeometry | null {
  const edge = sidewalkEdgeFrame(building.cx, building.cz);
  if (!edge || edge.road.seg.isExistingDetailed) return null;
  const dx = building.cx - edge.frame.x;
  const dz = building.cz - edge.frame.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1) return null;
  const ox = dx / dist;
  const oz = dz / dist;
  const tx = -oz;
  const tz = ox;
  const cos = Math.cos(building.rotY);
  const sin = Math.sin(building.rotY);
  const hw = building.width * 0.5;
  const hd = building.depth * 0.5;
  const corners: Array<[number, number]> = [
    [building.cx - hw * cos - hd * sin, building.cz + hw * sin - hd * cos],
    [building.cx + hw * cos - hd * sin, building.cz - hw * sin - hd * cos],
    [building.cx + hw * cos + hd * sin, building.cz - hw * sin + hd * cos],
    [building.cx - hw * cos + hd * sin, building.cz + hw * sin + hd * cos],
  ];
  let front = Infinity;
  let minT = Infinity;
  let maxT = -Infinity;
  for (const [x, z] of corners) {
    front = Math.min(front, (x - edge.frame.x) * ox + (z - edge.frame.z) * oz);
    const t = (x - building.cx) * tx + (z - building.cz) * tz;
    minT = Math.min(minT, t);
    maxT = Math.max(maxT, t);
  }
  const gap = front - edge.edge;
  if (gap < 0.08 || gap > 18 || maxT - minT < 1.2) return null;
  const inner = edge.edge - 0.08;
  const outer = front + 0.24;
  const midT = (minT + maxT) * 0.5;
  return buildFrontageSlab(
    edge.frame.x + ox * (inner + outer) * 0.5 + tx * midT,
    edge.frame.z + oz * (inner + outer) * 0.5 + tz * midT,
    ox,
    oz,
    (outer - inner) * 0.5,
    (maxT - minT) * 0.5 + 0.12,
    topY,
    bottomY
  );
}

function buildStorefrontFrontagePad(
  lotX: number,
  lotZ: number,
  width: number,
  topY: number,
  bottomY: number
): THREE.BufferGeometry | null {
  const edge = sidewalkEdgeFrame(lotX, lotZ);
  if (!edge) return null;
  const dx = lotX - edge.frame.x;
  const dz = lotZ - edge.frame.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1) return null;
  const ox = dx / dist;
  const oz = dz / dist;
  const inner = edge.edge - 0.12;
  const outer = Math.max(dist, edge.edge) + 1.6;
  return buildFrontageSlab(
    edge.frame.x + ox * (inner + outer) * 0.5,
    edge.frame.z + oz * (inner + outer) * 0.5,
    ox,
    oz,
    (outer - inner) * 0.5,
    width * 0.5 + 0.08,
    topY,
    bottomY
  );
}

/** Close the raised Pertamina ramp sides so the slope does not float above the sidewalk. */
function buildRaisedRampSideWalls(
  path: readonly RoadFrame[],
  latA: number,
  latB: number,
  roadY: number,
  outerY: number,
  sidewalkY: number
): THREE.BufferGeometry[] {
  if (path.length < 2) return [];
  const walls: THREE.BufferGeometry[] = [];
  for (const frame of [path[0], path[path.length - 1]]) {
    const steps = 4;
    const positions: number[] = [];
    for (let i = 0; i < steps; i += 1) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const lat0 = latA + (latB - latA) * t0;
      const lat1 = latA + (latB - latA) * t1;
      const top0 = roadY + (outerY - roadY) * t0;
      const top1 = roadY + (outerY - roadY) * t1;
      const bot0 = Math.min(top0, sidewalkY) - 0.03;
      const bot1 = Math.min(top1, sidewalkY) - 0.03;
      const x0 = frame.x + frame.nx * lat0, z0 = frame.z + frame.nz * lat0;
      const x1 = frame.x + frame.nx * lat1, z1 = frame.z + frame.nz * lat1;
      positions.push(
        x0, bot0, z0, x1, bot1, z1, x1, top1, z1,
        x0, bot0, z0, x1, top1, z1, x0, top0, z0
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    const uv = new Float32Array((positions.length / 3) * 2);
    for (let i = 0; i < positions.length / 3; i += 1) {
      uv[i * 2] = positions[i * 3] / 4;
      uv[i * 2 + 1] = positions[i * 3 + 2] / 4;
    }
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    walls.push(geo);
  }
  return walls;
}

/**
 * Builds separate sidewalk paving top geometry and road-facing kanstin curb skirt geometry
 * so top paving tiles and black-and-white Bandung curbs each get dedicated metric textures.
 */
function buildSidewalkTopAndCurbGeo(
  path: readonly RoadFrame[],
  start: number,
  end: number,
  latMin: number,
  latMax: number,
  bottomY: number,
  topY: number,
  finish: SidewalkFinish
): { topParts: THREE.BufferGeometry[]; curb: THREE.BufferGeometry } {
  const len = end - start;
  const repeatAlong = 4.8;
  const repeatAcross = 2.4;
  const sectionCount = Math.ceil(len / repeatAlong);
  const [column, row] = BANDUNG_SIDEWALK_ATLAS_CELLS[finish];
  const inset = BANDUNG_SIDEWALK_ATLAS_INSET;
  const uvScale = 0.5 - 2 * inset;
  const topParts: THREE.BufferGeometry[] = [];

  // Clip both the paving and the curb at the same atlas boundaries.
  const curbPath: RoadFrame[] = [];
  for (let section = 0; section < sectionCount; section += 1) {
    const from = start + section * repeatAlong;
    const tilePath = pathSlice(path, from, Math.min(end, from + repeatAlong));
    curbPath.push(...tilePath.slice(section === 0 ? 0 : 1));
    for (let left = latMin; left < latMax; left += repeatAcross) {
      const right = Math.min(latMax, left + repeatAcross);
      const tile = buildSegmentRibbonGeo(tilePath, left, right, topY, repeatAlong, repeatAcross);
      const uv = tile.getAttribute('uv');
      for (let i = 0; i < uv.count; i += 1) {
        uv.setXY(i, column * 0.5 + inset + uv.getX(i) * uvScale,
          row * 0.5 + inset + uv.getY(i) * uvScale);
      }
      topParts.push(tile);
    }
  }

  // Close both long edges and the exposed ends at driveways and intersections.
  const sideSegs = curbPath.length * 2;
  const sidePositions = new Float32Array(sideSegs * 18);
  const sideNormals = new Float32Array(sideSegs * 18);
  const sideUvs = new Float32Array(sideSegs * 12);

  function edgePoint(i: number) {
    const forward = i < curbPath.length;
    const frame = curbPath[forward ? i : sideSegs - 1 - i];
    const lat = forward ? latMax : latMin;
    return [frame.x + frame.nx * lat, frame.z + frame.nz * lat];
  }
  let u0 = 0;
  for (let s = 0; s < sideSegs; s += 1) {
    const [sx0, sz0] = edgePoint(s);
    const [sx1, sz1] = edgePoint((s + 1) % sideSegs);
    const length = Math.hypot(sx1 - sx0, sz1 - sz0) || 1;
    const nx = (sz0 - sz1) / length, nz = (sx1 - sx0) / length;
    const u1 = u0 + length / 1.8;
    const pi = s * 18;
    const ui = s * 12;

    sidePositions.set([sx0, bottomY, sz0, sx1, bottomY, sz1, sx1, topY, sz1, sx0, bottomY, sz0, sx1, topY, sz1, sx0, topY, sz0], pi);
    sideUvs.set([u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1], ui);
    u0 = u1;
    sideNormals.set([nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz], pi);
  }

  const curb = new THREE.BufferGeometry();
  curb.setAttribute('position', new THREE.BufferAttribute(sidePositions, 3));
  curb.setAttribute('normal', new THREE.BufferAttribute(sideNormals, 3));
  curb.setAttribute('uv', new THREE.BufferAttribute(sideUvs, 2));

  return { topParts, curb };
}

/**
 * Builds the real-life scaled Bandung Dago–Dipati Ukur road network, sidewalks,
 * black-and-white kanstin curbs, Indonesian street signs,
 * map boundary roadblocks, streetlights, multi-lobed roadside trees, and
 * metric-UV cohesive architectural buildings (< 45 draw calls total).
 */
export function buildBandungCityMap(dagoDetail = createDagoSurfaceDetail()): BandungCityMapHandle {
  const group = new THREE.Group();
  group.name = 'BandungCityRoadNetwork';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T | null): T | null => {
    if (t) texs.push(t);
    return t;
  };
  const trackPair = (pair: PbrTexturePair | null): PbrTexturePair | null => {
    if (pair) {
      texs.push(pair.map, pair.bumpMap);
      if (pair.roughnessMap) texs.push(pair.roughnessMap);
    }
    return pair;
  };

  const ROAD_Y = COURTYARD_UPPER_Y; // 1.18m exact match with existing Jl. Dipati Ukur
  const SIDEWALK_Y = COURTYARD_UPPER_Y + 0.08; // 1.26m exact match with existing sidewalks
  const BASE_GROUND_Y = COURTYARD_UPPER_Y - 0.14; // 1.04m clean backing under roads & blocks
  const footingDepth = SIDEWALK_Y - BASE_GROUND_Y + 0.12;

  // =========================================================================
  // 1. CITY BASE GROUND SLABS (textured Bandung urban concrete/grass parcels,
  //    4 non-overlapping tiles leaving exact cutout for Kampus Dago & Basement)
  // =========================================================================
  const groundPair = trackPair(createBandungUrbanGroundTextures());
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial(
      createPbrMaterialParams(
        {
          color: groundPair ? 0xffffff : 0x767c6f,
          roughness: 0.94,
          metalness: 0.0,
        },
        groundPair,
        0.08
      )
    )
  );
  const MAP_MIN_X = -680;
  const MAP_MAX_X = 780;
  const MAP_MIN_Z = -1580;
  const MAP_MAX_Z = 280;
  const CUT_MIN_X = -102;
  const CUT_MAX_X = 50;
  const CUT_MIN_Z = -282;
  const CUT_MAX_Z = 86;

  const groundSlabs: Array<[number, number, number, number]> = [
    // Refine just the side-valley patch. Partition matching edge samples at the seam
    // so the ground backing never chords across the sloping Sekeloa carriageways.
    [MAP_MIN_X, MAP_MAX_X, MAP_MIN_Z, -750],
    [MAP_MIN_X, 40, -750, CUT_MIN_Z],
    [40, MAP_MAX_X, -750, CUT_MIN_Z],
    [MAP_MIN_X, MAP_MAX_X, CUT_MAX_Z, MAP_MAX_Z],
    [MAP_MIN_X, CUT_MIN_X, CUT_MIN_Z, CUT_MAX_Z],
    [CUT_MAX_X, MAP_MAX_X, CUT_MIN_Z, CUT_MAX_Z],
    // The detailed DU concrete deck ends at world X=15. Join its rear edge
    // to Raden Patah without covering the lower lab courtyard or UNIKOM B1.
    [15, CUT_MAX_X, CUT_MIN_Z, -27],
  ];
  const groundParts: THREE.BufferGeometry[] = [];
  const surfaceMeshes: THREE.Mesh[] = [];
  for (const [x0, x1, z0, z1] of groundSlabs) {
    const w = x1 - x0;
    const d = z1 - z0;
    const segsX = Math.max(4, Math.ceil(w / (x1 === 40 ? 6 : 48)));
    // At the flat-to-uphill transition on Juanda, a 20 m chord cuts through
    // the asphalt, particularly beneath the northern face of the gate.
    const segsZ = Math.max(4, Math.ceil(d / (z0 === CUT_MAX_Z ? 4 : z0 === -750 ? 6 : 20)));
    const raw = new THREE.PlaneGeometry(w, d, segsX, segsZ);
    raw.rotateX(-Math.PI / 2);
    raw.translate((x0 + x1) * 0.5, BASE_GROUND_Y, (z0 + z1) * 0.5);
    const nonIdx = raw.toNonIndexed();
    raw.dispose();
    const pos = nonIdx.getAttribute('position');
    const uv = nonIdx.getAttribute('uv');
    for (let i = 0; i < pos.count; i += 1) {
      uv.setXY(i, pos.getX(i) / 28, pos.getZ(i) / 28);
    }
    groundParts.push(nonIdx);
  }
  const mergedGround = mergeGeometries(groundParts, false);
  for (const g of groundParts) g.dispose();
  if (mergedGround) {
    for (const geometry of partitionSurface(mergedGround)) {
      const groundMesh = new THREE.Mesh(trackGeo(geometry), groundMat);
      groundMesh.name = 'BandungCityBaseGround';
      groundMesh.receiveShadow = true;
      surfaceMeshes.push(groundMesh);
      group.add(groundMesh);
    }
  }

  // =========================================================================
  // 2. ROAD ASPHALT RIBBONS, JUNCTION APRONS, MARKINGS, SIDEWALKS & CURBS
  // =========================================================================
  const asphaltPair = trackPair(createBandungRoadAsphaltTextures());
  const asphaltMat = trackMat(
    new THREE.MeshStandardMaterial(
      createPbrMaterialParams(
        {
          color: asphaltPair ? 0xffffff : 0x53545a,
          roughness: 0.68,
          metalness: 0,
        },
        asphaltPair,
        0.042
      )
    )
  );
  const curbPair = trackPair(createBandungKanstinCurbTextures());
  const curbMat = trackMat(
    new THREE.MeshStandardMaterial(
      createPbrMaterialParams(
        {
          color: curbPair ? 0xffffff : 0xc8ccd0,
          roughness: 0.84,
          metalness: 0.02,
        },
        curbPair,
        0.03
      )
    )
  );

  const yellowPaintTex = trackTex(createBandungRoadPaintTexture('#f4c430', 101));
  const whitePaintTex = trackTex(createBandungRoadPaintTexture('#edf1f5', 202));
  const yellowLineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: yellowPaintTex ? 0xffffff : 0xf4c430,
      ...(yellowPaintTex ? { map: yellowPaintTex } : {}),
      roughness: 0.74,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const whiteLineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: whitePaintTex ? 0xffffff : 0xe8edf2,
      ...(whitePaintTex ? { map: whitePaintTex } : {}),
      roughness: 0.74,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );

  // Low raised triangular vendor refuge between the two slip lanes, independent of traffic.
  const islandOutline = new THREE.Shape();
  islandEdge.forEach(([s, q], i) => {
    if (i === 0) islandOutline.moveTo(-s, q); else islandOutline.lineTo(-s, q);
  });
  islandOutline.closePath();
  const islandGeo = trackGeo(new THREE.ExtrudeGeometry(islandOutline, { depth: 0.08, bevelEnabled: false }));
  islandGeo.rotateX(-Math.PI / 2);
  const vertices = islandGeo.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    vertices.setY(i, vertices.getY(i) > 0.04 ? SIDEWALK_Y + islandRise(-vertices.getX(i)) : ROAD_Y - 0.18);
  }
  islandGeo.computeVertexNormals();
  islandGeo.rotateY(SEKELOA_YAW);
  const origin = sekeloaPoint(0, 0);
  islandGeo.translate(origin.x, 0, origin.z);
  const island = new THREE.Mesh(islandGeo, curbMat);
  island.name = 'SekeloaVendorIsland';
  island.receiveShadow = true;
  group.add(island);

  // Track max road half-width meeting at each node so sidewalk trims fit 1:1
  const nodeMaxHalfWidth = new Map<BandungNodeId, number>();
  const nodeHasNewRoad = new Set<BandungNodeId>();
  const nodeDegree = new Map<BandungNodeId, number>();
  for (const seg of BANDUNG_ROAD_SEGMENTS) {
    for (const nid of [seg.fromNodeId, seg.toNodeId]) {
      nodeMaxHalfWidth.set(nid, Math.max(nodeMaxHalfWidth.get(nid) ?? 0, seg.halfWidth));
      nodeDegree.set(nid, (nodeDegree.get(nid) ?? 0) + 1);
      if (!seg.isExistingDetailed) nodeHasNewRoad.add(nid);
    }
  }

  function trimAt(id: BandungNodeId, halfWidth: number) {
    if (id === 'DU_BEBEK_ALI') return DU_FORK_HALF_WIDTH + 2.2;
    if (BANDUNG_ROAD_PATHS.rounded.has(id)) return 0;
    if (id === 'SIMPANG_DAGO') return SIMPANG_DAGO_TRIM;
    if (id === 'SILIWANGI_BEND' || id === 'JUANDA_NORTH_END') return 0;
    return (nodeDegree.get(id) ?? 1) >= 2 ? (nodeMaxHalfWidth.get(id) ?? halfWidth) + 1.4 : 0;
  }

  const asphaltParts: THREE.BufferGeometry[] = [];
  const junctionArms = new Map<BandungNodeId, Array<{ dx: number; dz: number; halfWidth: number }>>();
  for (const seg of BANDUNG_ROAD_SEGMENTS) {
    if (seg.isExistingDetailed) continue;
    const path = BANDUNG_ROAD_PATHS.paths.get(seg)!;
    const pushArm = (nid: BandungNodeId, fromStart: boolean) => {
      const a = fromStart ? path[0] : path[path.length - 1];
      const b = fromStart ? path[1] : path[path.length - 2];
      const list = junctionArms.get(nid) ?? [];
      list.push({
        dx: b.x - a.x,
        dz: b.z - a.z,
        halfWidth: roadHalfWidthAt(seg, fromStart ? 0 : seg.length),
      });
      junctionArms.set(nid, list);
    };
    pushArm(seg.fromNodeId, true);
    pushArm(seg.toNodeId, false);
  }
  // Pave the shoulders around the triangular island, below the two traffic ribbons.
  for (const [s0,s1,q0,q1] of [[5,10,-4.4,15.2], [10,16,-4.4,14], [16,21,-4.4,9.2], [21,28,-3.2,4.8]]) {
    const a = sekeloaPoint(s0,0), b = sekeloaPoint(s1,0);
    asphaltParts.push(buildSegmentRibbonGeo(straightPath(a.x,a.z,b.x,b.z,-Math.sin(SEKELOA_YAW),
      -Math.cos(SEKELOA_YAW)),q0,q1,ROAD_Y-0.014,12,12));
  }
  const sidewalkTopParts: THREE.BufferGeometry[] = [];
  const sidewalkSections: DipatiUkurSidewalkSection[] = [];
  const sidewalkCurbParts: THREE.BufferGeometry[] = [];
  const yellowLineParts: THREE.BufferGeometry[] = [];
  const whiteLineParts: THREE.BufferGeometry[] = [];

  for (const road of BANDUNG_ROADS) {
    if (road.isExistingDetailed) continue;
    let asphaltDistance = 0;
    let dashPhase = 1.5;
    for (const seg of BANDUNG_ROAD_SEGMENTS) {
      if (seg.roadId !== road.id) continue;
      const nA = BANDUNG_NODES[seg.fromNodeId], nB = BANDUNG_NODES[seg.toNodeId];
      const { length: len, dirX, normX } = seg;
      const gateway = isJuandaApproach(seg);
      const sekeloa = isSekeloaApproach(seg);
      const steepApproach = sekeloa || road.id === 'sekeloa-up' || road.id === 'sekeloa-down';
      const path = gradeSamples(BANDUNG_ROAD_PATHS.paths.get(seg)!, gateway || steepApproach ? 2 : 4);
      const hw = seg.halfWidth;
      const westStreets = DAGO_SIDE_STREETS.filter(lane => lane.segment === seg);
      const crossing = DAGO_CROSSINGS.find(c => c.segment === seg);
      const boulevard = isDuBoulevard(seg);
      const taper = isDuSouthTaper(seg);
      const fork = road.id === 'dipati-ukur-south' && (nA.id === 'DU_BEBEK_ALI' || nB.id === 'DU_BEBEK_ALI');
      const variableWidth = fork || gateway || sekeloa || taper;
      const asphaltPath = variableWidth ? path.map(p => {
        const scale = roadHalfWidthAt(seg, p.m) / hw;
        return { ...p, nx: p.nx * scale, nz: p.nz * scale };
      }) : path;
      // Subtle hierarchy Y offset eliminates z-fighting wherever roads intersect
      const segRoadY =
        road.category === 'ARTERIAL'
          ? ROAD_Y
          : road.category === 'COLLECTOR'
            ? ROAD_Y - 0.0015
            : ROAD_Y - 0.003;

      // Full continuous asphalt ribbon
      asphaltParts.push(
        buildSegmentRibbonGeo(
          asphaltPath, -hw, hw, segRoadY,
          BANDUNG_ASPHALT_REPEAT_M, undefined, asphaltDistance / BANDUNG_ASPHALT_REPEAT_M
        )
      );
      asphaltDistance += len;

      // Clip sidewalks cleanly outside intersection radii so curbs NEVER cross intersecting streets
      // At Pasupati, the elevated deck and the surface road sit beyond
      // the intersection. Keep both curbs and the centre paint out of it.
      const trimA = road.id === 'ir-h-juanda-south-cap' ? PASUPATI_TURN.southStart + 1.1 : trimAt(nA.id, hw);
      const trimB = trimAt(nB.id, hw);
      if (len > trimA + trimB + 2.0) {
        const sw = road.sidewalkWidth;
        if (road.id === 'sekeloa-up' || road.id === 'sekeloa-down') continue;

        // Per-segment, side-independent sidewalk widths, curb heights & real driveway interruptions
        const atPertamina = nA.id === 'SEKELOA_UPPER_S' && nB.id === 'DU_MID_CURVE';
        const posSideLabel = !boulevard && normX >= 0 ? 'EAST' : 'WEST';
        const negSideLabel = posSideLabel === 'EAST' ? 'WEST' : 'EAST';
        const posSwRes = getDipatiUkurSidewalkSpans(
          nA.id,
          nB.id,
          posSideLabel,
          trimA,
          trimB,
          len,
          sw,
          SIDEWALK_Y - ROAD_Y
        );
        const negSwRes = getDipatiUkurSidewalkSpans(
          nA.id,
          nB.id,
          negSideLabel,
          trimA,
          trimB,
          len,
          sw,
          SIDEWALK_Y - ROAD_Y
        );

        for (const [side, result] of [[1, posSwRes], [-1, negSwRes]] as const) {
          const curbPath = variableWidth ? path.map(p => {
            const extra = side * (roadHalfWidthAt(seg, p.m) - hw);
            return { ...p, x: p.x + p.nx * extra, z: p.z + p.nz * extra };
          }) : path;
          const { record } = result;
          let { spans } = result;
          if (side === -1 && road.id === 'ir-h-juanda') {
            for (const { segment, start, end } of DAGO_INSET_KERBS) {
              if (segment !== seg) continue;
              spans = spans.flatMap(span => [
                { ...span, endM: Math.min(span.endM, start) },
                { ...span, startM: Math.max(span.startM, end) },
              ].filter(piece => piece.endM > piece.startM));
            }
          }
          // The Blender strip supplies the garden, slip road and both corner
          // pavements on Kyai Gede. End the generic curb at the same vertices.
          let curbEnd = len;
          if (side === -1 && seg === PASUPATI_TURN.segment) curbEnd = PASUPATI_TURN.start;
          if (seg === PASUPATI_TURN.du) {
            curbEnd = side === 1 ? PASUPATI_TURN.duEnd - PASUPATI_TURN.sideLength : 0;
          }
          if (seg === PASUPATI_TURN.continuation) {
            curbEnd = side === 1 ? len - PASUPATI_TURN.tutorSidewalk : 0;
          }
          if (seg === PASUPATI_TURN.pagerToPenata && side === -1) curbEnd = 0;
          if (seg === PASUPATI_TURN.penata && side === 1) {
            spans = spans.map(span => ({ ...span, startM: Math.max(span.startM, PASUPATI_TURN.penataReturn) }))
              .filter(span => span.endM > span.startM);
          }
          if (seg === PASUPATI_TURN.kyai) {
            curbEnd = len - PASUPATI_TURN.kyaiLength(side);
          }
          if (curbEnd < len) {
            spans = spans.map(span => ({ ...span, endM: Math.min(span.endM, curbEnd) }))
              .filter(span => span.endM > span.startM);
          }
          if (road.id === 'hasanudin' && nA.id === 'JUANDA_HASANUDIN') {
            // The court and the villa model both sides of this turn.
            spans = spans.map(span => ({ ...span, startM: Math.max(span.startM, 14.4) }))
              .filter(span => span.endM > span.startM);
          }
          if (side === 1 && road.id === 'ir-h-juanda') {
            const cuts = westStreets.map(lane => ({ at: lane.along, width: lane.mouthWidth, ramp: false }));
            const station = DAGO_WEST_LOTS.find(lot => lot.id === 'spbu' && lot.segment === seg);
            if (station) {
              cuts.push({ at: station.along + 12, width: 8, ramp: true },
                { at: station.along - 14, width: 7, ramp: true });
            }
            for (const { at, width, ramp } of cuts) {
              const start = at - width / 2, end = at + width / 2;
              spans = spans.flatMap(span => [
                { ...span, endM: Math.min(span.endM, start) },
                { ...span, startM: Math.max(span.startM, end) },
              ].filter(piece => piece.endM > piece.startM));
              if (ramp) {
                const apron = buildSegmentRibbonGeo(pathSlice(path, start, end), hw, hw + sw, ROAD_Y, 5);
                const pos = apron.getAttribute('position'), uv = apron.getAttribute('uv');
                for (let i = 0; i < pos.count; i++) if (uv.getX(i)) pos.setY(i, SIDEWALK_Y);
                apron.computeVertexNormals();
                asphaltParts.push(apron);
              }
            }
          }
          if (road.id === 'siliwangi' && nA.id === 'SIMPANG_DAGO' && side === 1) {
            const start = (SIMPANG_DAGO_MCD_ACCESS.minX - nA.x - normX * hw) / dirX;
            const end = (SIMPANG_DAGO_MCD_ACCESS.maxX - nA.x - normX * (hw + sw)) / dirX;
            spans = spans.flatMap((span) => [
              { ...span, endM: Math.min(span.endM, start) },
              { ...span, startM: Math.max(span.startM, end) },
            ].filter((piece) => piece.endM > piece.startM));
          }
          if (record && spans.length > 0) {
            sidewalkSections.push({ record, spans, path: curbPath, halfWidth: hw, lateralSign: side });
          }

          if (atPertamina && record) {
            // Slope the driveway from the asphalt up to the imported slab.
            // Pertamina MASUK/KELUAR meet the raised forecourt, a little above the sidewalk.
            for (const cut of record.interruptions) {
              const section = pathSlice(path, cut.startM, cut.endM);
              const ramp = buildSegmentRibbonGeo(section, side * hw, side * (hw + sw), ROAD_Y, 5);
              const pos = ramp.getAttribute('position'), uv = ramp.getAttribute('uv');
              const outerY = SIDEWALK_Y + (isPertaminaDrivewayCut(cut.reason) ? SPBU_SEKELOA_RISE_M : 0);
              for (let i = 0; i < pos.count; i++) pos.setY(i, uv.getX(i) ? outerY : ROAD_Y);
              ramp.computeVertexNormals();
              asphaltParts.push(ramp);
              if (isPertaminaDrivewayCut(cut.reason)) {
                sidewalkCurbParts.push(...buildRaisedRampSideWalls(section, side * hw, side * (hw + sw), ROAD_Y, outerY, SIDEWALK_Y));
              }
            }
          }
          for (const sp of spans) {
            const curb = side * hw;
            const outer = side * (hw + sp.widthM);
            const sidewalk = buildSidewalkTopAndCurbGeo(
              curbPath, sp.startM, sp.endM,
              Math.min(curb, outer),
              Math.max(curb, outer),
              ROAD_Y - 0.04,
              ROAD_Y + sp.curbHeightM,
              sekeloa ? 'SLABS' : record?.surfaceFinish ?? 'TILES'
            );
            sidewalkTopParts.push(...sidewalk.topParts);
            sidewalkCurbParts.push(sidewalk.curb);
          }
        }

        // Lane markings along trimmed segment (crisp multi-lane Bandung asphalt markings)
        // Skip painted DOUBLE_YELLOW centerline on DU_UNPAD_NE -> DU_UNPAD_SE (replaced by physical landscaped median!)
        const markY = ROAD_Y + 0.016;
        const duApproach = seg === PASUPATI_TURN.du;
        const paintEnd = duApproach ? PASUPATI_TURN.duPaintEnd : len - trimB;
        const marked = pathSlice(gateway || taper ? asphaltPath : path, trimA, paintEnd);
        if (atPertamina) {
          const at = SPBU_INLET_M - SEKELOA_SOUTH_MOUTH_M;
          const patch = buildSegmentRibbonGeo(pathSlice(path, at + 4, at + 7.6), hw - 1.22, hw - .12, markY, 4);
          const cycleMark = new THREE.Mesh(trackGeo(patch), trackMat(new THREE.MeshStandardMaterial({
            color: 0x659077, roughness: .92, polygonOffset: true, polygonOffsetFactor: -2,
          })));
          cycleMark.name = 'PertaminaCycleMarking';
          group.add(cycleMark);
        }
        const doubleYellow = !duApproach && road.dividerStyle === 'DOUBLE_YELLOW' && !boulevard && !atPertamina && (!variableWidth || taper);
        const dashed = fork || atPertamina || road.dividerStyle === 'DASHED_WHITE';
        if (duApproach) {
          // The single line meets the painted V in Dago-Pasupati.glb.
          whiteLineParts.push(buildSegmentRibbonGeo(marked, -.074, .074, markY, 8));
        } else if (doubleYellow) {
          yellowLineParts.push(buildSegmentRibbonGeo(marked, -0.22, -0.07, markY, 8),
            buildSegmentRibbonGeo(marked, 0.07, 0.22, markY, 8));
        }
        if (!atPertamina && !fork && !sekeloa && (doubleYellow || dashed || road.width >= 7)) {
          const inner = hw - (doubleYellow ? .35 : dashed ? .28 : .26);
          const outer = hw - (doubleYellow ? .2 : dashed ? .16 : .15);
          // Break the curb stripe at the same tangencies as the sidewalk,
          // including the flared corners at the Ganesa turn.
          let west = [{ start: trimA, end: len - trimB }];
          for (const { along, mouthWidth } of westStreets) {
            west = west.flatMap(({ start, end }) => [
              { start, end: Math.min(end, along - mouthWidth / 2) },
              { start: Math.max(start, along + mouthWidth / 2), end },
            ].filter(p => p.end > p.start));
          }
          for (const { start, end } of west) {
            const piece = duApproach ? pathSlice(path, start, PASUPATI_TURN.duEnd) :
              seg === PASUPATI_TURN.continuation ? pathSlice(path, start, len - PASUPATI_TURN.tutorCorner) :
              westStreets.length ? pathSlice(marked, start, end) : marked;
            whiteLineParts.push(buildSegmentRibbonGeo(piece, inner, outer, markY, 8));
          }
          const east = duApproach ? pathSlice(path, trimA, PASUPATI_TURN.slipStart) :
            seg === PASUPATI_TURN.kyai ? pathSlice(path, trimA, len - PASUPATI_TURN.kyaiCorner) :
            seg === PASUPATI_TURN.segment
              ? pathSlice(marked, trimA, Math.min(len - trimB, PASUPATI_TURN.start)) : marked;
          whiteLineParts.push(buildSegmentRibbonGeo(east, -outer, -inner, markY, 8));
        }
        if (boulevard || dashed || (doubleYellow && road.width >= 11)) {
          // Carry the dash pattern around a bend, including split dashes at the seam.
          const step = 6.5, dash = 2.8;
          const divider = (hw + (boulevard ? DU_BOULEVARD.medianEdge : 0)) / 2;
          const lanes = atPertamina ? [0, hw - 1.35, 1.35 - hw] : dashed ? [0] : [-divider, divider];
          const halfPaint = dashed ? .09 : .075;
          const continuous = BANDUNG_ROAD_PATHS.rounded.has(nB.id);
          const end = paintEnd;
          let d = trimA + dashPhase;
          for (; d < end; d += step) {
            if (!continuous && d + dash > end - 1.5) break;
            const from = Math.max(trimA, d), to = Math.min(end, d + dash);
            if (to - from < .001) continue;
            if (boulevard && from < 74 && to > 56) continue;
            const part = pathSlice(taper ? asphaltPath : path, from, to);
            for (const lane of lanes) {
              if (crossing) {
                const clearance = lane > 0 ? crossing.westHalf : crossing.half;
                if (from < crossing.along + clearance && to > crossing.along - clearance) continue;
              }
              whiteLineParts.push(buildSegmentRibbonGeo(part, lane - halfPaint, lane + halfPaint, markY, 4));
            }
          }
          dashPhase = continuous ? d - step - end : 1.5;
        } else {
          dashPhase = 1.5;
        }
      }
    }
  }

  // Fill the asphalt corners at turns and junctions so the ribbons meet without a circular patch.
  for (const nid of nodeHasNewRoad) {
    if (nid === 'DU_BEBEK_ALI' || BANDUNG_ROAD_PATHS.rounded.has(nid)) continue;
    const arms = junctionArms.get(nid);
    if (!arms || arms.length < 2) continue;
    const n = BANDUNG_NODES[nid];
    asphaltParts.push(...buildJunctionCornerFillGeos(n.x, n.z, arms, ROAD_Y - 0.005, BANDUNG_ASPHALT_REPEAT_M));
  }

  // Zebra crossings at major junctions
  const zebraNodes: readonly BandungNodeId[] = [
    'DU_HASANUDIN',
    'JUANDA_TU',
    // Pasupati's two crossings are split by the refuge in the Blender strip.
  ];
  for (const nid of zebraNodes) {
    const seg = BANDUNG_ROAD_SEGMENTS.find(
      (s) => !s.isExistingDetailed && (s.fromNodeId === nid || s.toNodeId === nid)
    );
    if (!seg) continue;
    const n = BANDUNG_NODES[nid];
    const sign = seg.fromNodeId === nid ? 1 : -1;
    const cx = n.x + seg.dirX * sign * (seg.halfWidth + 2.6);
    const cz = n.z + seg.dirZ * sign * (seg.halfWidth + 2.6);
    const stripes = Math.max(4, Math.floor((seg.width - 1.4) / 1.15));
    for (let k = 0; k < stripes; k += 1) {
      const lat = -seg.halfWidth + 0.9 + k * 1.15;
      whiteLineParts.push(
        buildSegmentRibbonGeo(
          straightPath(cx - seg.dirX * 1.4, cz - seg.dirZ * 1.4,
            cx + seg.dirX * 1.4, cz + seg.dirZ * 1.4, seg.normX, seg.normZ),
          lat,
          lat + 0.52,
          ROAD_Y + 0.016,
          4
        )
      );
    }
  }

  // North approach at BCA. Keep the median exposed and align the stripes
  // with the stop bar used by the traffic simulation.
  const { segment, along, half } = DAGO_CROSSINGS.find(c => c.id === 'pasupati')!;
  const zebra = pathSlice(BANDUNG_ROAD_PATHS.paths.get(segment)!, along - half, along + half);
  for (const side of [-1, 1]) for (let k = 0; k < 9; k++) {
    const start = side * (1.04 + k * .983);
    whiteLineParts.push(buildSegmentRibbonGeo(zebra, start - .225, start + .225, ROAD_Y + .023, 4));
  }

  // The crossing in front of the corner court spans Hasanudin, not the Dago median.
  const hasanudin = BANDUNG_ROAD_SEGMENTS.find(s => s.fromNodeId === 'JUANDA_HASANUDIN' && s.roadId === 'hasanudin')!;
  const crossing = pathSlice(BANDUNG_ROAD_PATHS.paths.get(hasanudin)!, 10.95, 14.05);
  for (let i = 0; i < 11; ++i) {
    const start = -.2 + (i - 5) * .84;
    whiteLineParts.push(buildSegmentRibbonGeo(crossing, start, start + .4, ROAD_Y + .016, 4));
  }

  const extraDisposers: Array<() => void> = [];
  const culledLandmarkObjects: THREE.Object3D[] = [];
  const addMergedMesh = (
    parts: THREE.BufferGeometry[],
    mat: THREE.Material,
    name: string,
    receiveShadow = true,
    partition = false
  ) => {
    if (parts.length === 0) return;
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (!merged) return;
    for (const geometry of partition ? partitionSurface(merged) : [merged]) {
      const mesh = new THREE.Mesh(trackGeo(geometry), mat);
      mesh.name = name;
      mesh.receiveShadow = receiveShadow;
      group.add(mesh);
      if (partition) surfaceMeshes.push(mesh);
    }
  };

  addMergedMesh(asphaltParts, asphaltMat, 'BandungRoadsAsphaltMesh', true);
  const sidewalkPair = trackPair(createBandungSidewalkPavingTextures());
  const sidewalkMat = trackMat(new THREE.MeshStandardMaterial(createPbrMaterialParams(
    { color: sidewalkPair ? 0xffffff : 0xa6a49c, roughness: 0.93, metalness: 0 }, sidewalkPair, 0.026
  )));
  addMergedMesh(sidewalkTopParts, sidewalkMat, 'BandungSidewalksMesh', true, true);
  addMergedMesh(sidewalkCurbParts, curbMat, 'BandungSidewalkCurbsMesh', true, true);
  const frontageParts: THREE.BufferGeometry[] = [];
  // Keep overlapping filler edges below both the sidewalk tiles and shop floors.
  const frontageY = SIDEWALK_Y - 0.015;
  for (const building of BANDUNG_DUMMY_BUILDINGS) {
    if (building.source === 'BLENDER') continue;
    const pad = buildBuildingFrontagePad(building, frontageY, BASE_GROUND_Y - 0.02);
    if (pad) frontageParts.push(pad);
  }
  for (const lot of getDipatiUkurStorefrontLots(BANDUNG_ROAD_SEGMENTS)) {
    if (lot.name === 'SPBU-Sekeloa') continue;
    const pad = buildStorefrontFrontagePad(lot.x, lot.z, lot.width, frontageY, BASE_GROUND_Y - 0.02);
    if (pad) frontageParts.push(pad);
  }
  addMergedMesh(frontageParts, sidewalkMat, 'BandungBuildingFrontageMesh', true, true);
  addMergedMesh(yellowLineParts, yellowLineMat, 'BandungYellowMarkingsMesh', false);

  // RS Santo Borromeus satellite site plan: paved parking/driveways + painted bays + inner courtyard gardens
  {
    const buildOrientedGroundSlab = (
      cx: number,
      cz: number,
      width: number,
      depth: number,
      rotY: number,
      y: number,
      uvScale: number
    ): THREE.BufferGeometry => {
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      const hw = width * 0.5;
      const hd = depth * 0.5;
      const toW = (lx: number, lz: number): [number, number] => [
        cx + lx * cos + lz * sin,
        cz - lx * sin + lz * cos,
      ];
      const [x0, z0] = toW(-hw, -hd);
      const [x1, z1] = toW(hw, -hd);
      const [x2, z2] = toW(hw, hd);
      const [x3, z3] = toW(-hw, hd);
      const uW = Math.max(0.5, width / uvScale);
      const uD = Math.max(0.5, depth / uvScale);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [x0, y, z0, x3, y, z3, x2, y, z2, x0, y, z0, x2, y, z2, x1, y, z1],
          3
        )
      );
      geo.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)
      );
      geo.setAttribute(
        'uv',
        new THREE.Float32BufferAttribute([0, 0, 0, uD, uW, uD, 0, 0, uW, uD, uW, 0], 2)
      );
      return geo;
    };

    const compoundPavingParts: THREE.BufferGeometry[] = [];
    const compoundGardenParts: THREE.BufferGeometry[] = [];
    for (const zones of [BORROMEUS_COMPOUND_ZONES, UNPAD_COMPOUND_ZONES, MONJU_COMPOUND_ZONES, DISTRICT_GARDENS, DISTRICT_DRIVEWAYS]) {
      for (let i = 0; i < zones.length; i += 1) {
        const zone = zones[i];
        // Long gardens and driveways need intermediate elevation samples.
        if (zones === DISTRICT_GARDENS || zones === DISTRICT_DRIVEWAYS || zones === BORROMEUS_COMPOUND_ZONES) {
          const garden = zone.kind === 'GARDEN';
          const plane = new THREE.PlaneGeometry(zone.width, zone.depth,
            Math.ceil(zone.width / 6), Math.ceil(zone.depth / 6));
          plane.rotateX(-Math.PI / 2);
          plane.rotateY(zone.rotY);
          plane.translate(zone.cx, SIDEWALK_Y - (garden ? 0.006 : 0.012), zone.cz);
          const uv = plane.getAttribute('uv');
          for (let j = 0; j < uv.count; j++) {
            uv.setXY(j, uv.getX(j) * zone.width / 8, uv.getY(j) * zone.depth / 8);
          }
          const target = garden ? compoundGardenParts : compoundPavingParts;
          target.push(plane.toNonIndexed());
          plane.dispose();
        } else if (zone.kind === 'PARKING') {
          compoundPavingParts.push(
            buildOrientedGroundSlab(
              zone.cx,
              zone.cz,
              zone.width,
              zone.depth,
              zone.rotY,
              SIDEWALK_Y - 0.012,
              10
            )
          );
        } else {
          compoundGardenParts.push(
            buildOrientedGroundSlab(
              zone.cx,
              zone.cz,
              zone.width,
              zone.depth,
              zone.rotY,
              SIDEWALK_Y - 0.006,
              8
            )
          );
        }
      }
    }

    // The Borromeus parking markings are in the Blender model.
    const bormeRot = -BANDUNG_DIPATI_ANGLE_RAD;
    for (let px = 290; px <= 316; px += 3.2) {
      const nBay = pxToGame(px - 7, 502);
      whiteLineParts.push(
        buildOrientedGroundSlab(nBay.x, nBay.z, 0.14, 4.6, bormeRot, SIDEWALK_Y - 0.004, 2)
      );
      const sBay = pxToGame(px + 2, 616.5);
      whiteLineParts.push(
        buildOrientedGroundSlab(sBay.x, sBay.z, 0.14, 4.6, bormeRot, SIDEWALK_Y - 0.004, 2)
      );
    }
    // Painted parking stall ticks along Monju east perimeter driveway
    for (let py = 514; py <= 586; py += 2.8) {
      const eBay = pxToGame(443.2, py);
      whiteLineParts.push(
        buildOrientedGroundSlab(eBay.x, eBay.z, 4.6, 0.14, bormeRot, SIDEWALK_Y - 0.004, 2)
      );
    }

    addMergedMesh(compoundPavingParts, asphaltMat, 'BandungCompoundPaving', true);
    const compoundGardenMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x4b6b3c,
        roughness: 0.94,
        metalness: 0.0,
      })
    );
    addMergedMesh(compoundGardenParts, compoundGardenMat, 'BandungCompoundGardens', true);

    // 1:1 Universitas Padjadjaran (Kampus Iwa Koesoemasoemantri) Front Complex:
    // Gedung 1, D-shaped roundabout lawn, tiered fountain & flagpole, open-frame sign,
    // front perimeter fence, open main gate & twin Pos Satpam along Jl. Dipati Ukur
    const unpadFront = buildUnpadDipatiUkurFront({ groundY: SIDEWALK_Y, foundationDepth: footingDepth });
    const unpadFrontBatch = batchStaticMeshes(unpadFront.group, {
      batchNamePrefix: 'BandungUnpadFront',
      includeNamedMeshes: true,
      mergeByColor: true,
    });
    for (const bm of unpadFrontBatch.mergedMeshes) {
      const posAttr = bm.geometry.getAttribute('position');
      if (posAttr && !bm.geometry.getAttribute('uv')) {
        bm.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posAttr.count * 2), 2));
      }
    }
    group.add(unpadFront.group);
    unpadFrontBatch.sealColorBatches();
    culledLandmarkObjects.push(unpadFront.group);
    extraDisposers.push(unpadFrontBatch.dispose, unpadFront.dispose);

    // Monumen Perjuangan Rakyat Jawa Barat (MONJU) + Taman 1 Reflecting Pool
    // Single vertex-colored merged mesh (1 draw call for entire sculptural monument + amphitheater + pool!)
    {
      const colorizePart = (
        raw: THREE.BufferGeometry,
        rgb: readonly [number, number, number]
      ): THREE.BufferGeometry => {
        const geo = raw.toNonIndexed();
        raw.dispose();
        const count = geo.getAttribute('position').count;
        const col = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
          col[i * 3] = rgb[0];
          col[i * 3 + 1] = rgb[1];
          col[i * 3 + 2] = rgb[2];
        }
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        return geo;
      };

      const addMonjuCyl = (
        cx: number,
        cz: number,
        rTop: number,
        rBot: number,
        h: number,
        seg: number,
        yOff: number,
        rgb: readonly [number, number, number]
      ): THREE.BufferGeometry => {
        const raw = new THREE.CylinderGeometry(rTop, rBot, h, seg);
        raw.translate(cx, SIDEWALK_Y + yOff, cz);
        return colorizePart(raw, rgb);
      };

      const monjuParts: THREE.BufferGeometry[] = [
        // 4. Taman 1 south circular reflecting fountain pool
        addMonjuCyl(MONJU_SOUTH_POOL_POS.x, MONJU_SOUTH_POOL_POS.z, 17.0, 17.4, 0.18, 32, 0.06, [0.48, 0.48, 0.49]),
        addMonjuCyl(MONJU_SOUTH_POOL_POS.x, MONJU_SOUTH_POOL_POS.z, 9.2, 9.5, 0.58, 28, 0.34, [0.78, 0.79, 0.8]),
        addMonjuCyl(MONJU_SOUTH_POOL_POS.x, MONJU_SOUTH_POOL_POS.z, 8.1, 8.1, 0.54, 28, 0.38, [0.16, 0.38, 0.25]),
        addMonjuCyl(MONJU_SOUTH_POOL_POS.x, MONJU_SOUTH_POOL_POS.z, 2.2, 2.5, 0.78, 18, 0.48, [0.74, 0.76, 0.78]),
      ];

      const monjuMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.72,
          metalness: 0.06,
        })
      );
      addMergedMesh(monjuParts, monjuMat, 'BandungMonjuTamanPool', true);
      const tamanPoolMesh = group.children[group.children.length - 1];
      if (tamanPoolMesh) culledLandmarkObjects.push(tamanPoolMesh);

      // The monument itself: photo-matched rebuild in its own frame (faces real South), see MonjuMonumentBuilder.ts
      const monju = buildMonjuMonument(footingDepth);
      monju.group.position.set(MONJU_FRAME.cx, SIDEWALK_Y, MONJU_FRAME.cz);
      monju.group.rotation.y = MONJU_FRAME.rotY;
      group.add(monju.group);
      culledLandmarkObjects.push(monju.group);
      extraDisposers.push(monju.dispose);

      // 1:1 Monju outer perimeter fence, gates, white sarnafil tents, PKL carts, guardhouse & billboard (depan UNPAD)
      const monjuPerimeter = buildMonjuOuterPerimeter({ groundY: SIDEWALK_Y, foundationDepth: footingDepth });
      const monjuPerimeterBatch = batchStaticMeshes(monjuPerimeter.group, {
        batchNamePrefix: 'BandungMonjuPerimeter',
        includeNamedMeshes: true,
        mergeByColor: true,
      });
      for (const bm of monjuPerimeterBatch.mergedMeshes) {
        const posAttr = bm.geometry.getAttribute('position');
        if (posAttr && !bm.geometry.getAttribute('uv')) {
          bm.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posAttr.count * 2), 2));
        }
      }
      group.add(monjuPerimeter.group);
      monjuPerimeterBatch.sealColorBatches();
      culledLandmarkObjects.push(monjuPerimeter.group);
      extraDisposers.push(monjuPerimeterBatch.dispose, monjuPerimeter.dispose);
    }
  }

  // 1:1 Simpang Dago Intersection & Iconic 4-Corner Landmarks (Dago Suites, McDonald's, Tomoro Coffee, Videotrons, BAIC/Dago North ruko)
  const simpangDagoHub = buildSimpangDagoIntersection({ roadY: ROAD_Y, sidewalkY: SIDEWALK_Y });
  {
    const simpangDagoHubBatch = batchStaticMeshes(simpangDagoHub.group, {
      batchNamePrefix: 'BandungSimpangDagoHub',
      excludeSubtrees: [simpangDagoHub.gate.group],
      includeNamedMeshes: true,
      mergeByColor: true,
    });
    for (const bm of simpangDagoHubBatch.mergedMeshes) {
      const posAttr = bm.geometry.getAttribute('position');
      if (posAttr && !bm.geometry.getAttribute('uv')) {
        bm.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posAttr.count * 2), 2));
      }
    }
    group.add(simpangDagoHub.group);
    simpangDagoHubBatch.sealColorBatches();
    culledLandmarkObjects.push(simpangDagoHub.group);
    extraDisposers.push(simpangDagoHubBatch.dispose, simpangDagoHub.dispose);
  }

  // 1:1 Jl. Ir. H. Juanda (Jl. Dago) Boulevard + UNPAD-MONJU Divided Boulevard (merged into ~6 shared GPU draw calls!)
  {
    const boulevardsGroup = new THREE.Group();
    boulevardsGroup.name = 'BandungDividedBoulevards';
    const juandaBoulevard = buildJuandaDagoBoulevard({ roadY: ROAD_Y, sidewalkY: SIDEWALK_Y });
    const unpadMonjuBoulevard = buildUnpadMonjuBoulevard({ roadY: ROAD_Y, sidewalkY: SIDEWALK_Y });
    const duSidewalkDetails = buildDipatiUkurSidewalkDetails(ROAD_Y, sidewalkSections);
    boulevardsGroup.add(juandaBoulevard.group, unpadMonjuBoulevard.group, duSidewalkDetails.group);
    const boulevardBatch = batchStaticMeshes(boulevardsGroup, {
      batchNamePrefix: 'BandungJuandaBoulevard',
      includeNamedMeshes: true,
      mergeByColor: true,
    });
    for (const bm of boulevardBatch.mergedMeshes) {
      const posAttr = bm.geometry.getAttribute('position');
      if (posAttr && !bm.geometry.getAttribute('uv')) {
        bm.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posAttr.count * 2), 2));
      }
    }
    group.add(boulevardsGroup);
    boulevardBatch.sealColorBatches();
    extraDisposers.push(
      boulevardBatch.dispose,
      juandaBoulevard.dispose,
      unpadMonjuBoulevard.dispose,
      duSidewalkDetails.dispose
    );
  }

  addMergedMesh(whiteLineParts, whiteLineMat, 'BandungWhiteMarkingsMesh', false, true);

  // =========================================================================
  // 3. COHESIVE METRIC-UV ARCHITECTURAL BUILDINGS (8 DRAW CALLS FOR 450+ BLOCKS!)
  //    5 Archetype Facade Batches + 2 Roof Batches + 1 Grounding Trim Batch
  // =========================================================================
  const trimPair = trackPair(createBandungArchTrimTextures());
  const trimMat = trackMat(
    new THREE.MeshStandardMaterial(
      createPbrMaterialParams(
        {
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.88,
          metalness: 0.05,
        },
        trimPair,
        0.05
      )
    )
  );

  const CITY_CHUNK_M = 280;
  interface BuildingChunkBuffers {
    walls: Record<BandungDummyBuildingKind, DynamicMeshBuffer>;
    hipped: DynamicMeshBuffer;
    flat: DynamicMeshBuffer;
    trim: DynamicMeshBuffer;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    maxH: number;
  }
  const buildingChunks = new Map<number, BuildingChunkBuffers>();
  const buildingOccluders: CullAabb[] = [];
  const chunkKey = (cx: number, cz: number): number =>
    ((Math.floor(cx / CITY_CHUNK_M) + 512) << 10) | (Math.floor(cz / CITY_CHUNK_M) + 512);
  const getBuildingChunk = (cx: number, cz: number): BuildingChunkBuffers => {
    const key = chunkKey(cx, cz);
    let chunk = buildingChunks.get(key);
    if (!chunk) {
      chunk = {
        walls: {
          RUKO: createMeshBuffer(),
          HOUSE: createMeshBuffer(),
          OFFICE: createMeshBuffer(),
          CAMPUS: createMeshBuffer(),
          HOSPITAL: createMeshBuffer(),
        },
        hipped: createMeshBuffer(),
        flat: createMeshBuffer(),
        trim: createMeshBuffer(),
        minX: cx,
        maxX: cx,
        minZ: cz,
        maxZ: cz,
        maxH: 4,
      };
      buildingChunks.set(key, chunk);
    }
    return chunk;
  };

  if (BANDUNG_DUMMY_BUILDINGS.length > 0) {
    let wallBuffers: Record<BandungDummyBuildingKind, DynamicMeshBuffer> = getBuildingChunk(0, 0).walls;
    let hippedRoofBuf = getBuildingChunk(0, 0).hipped;
    let flatRoofBuf = getBuildingChunk(0, 0).flat;
    let trimBuf = getBuildingChunk(0, 0).trim;

    const tmpColor = new THREE.Color();
    const white = new THREE.Color(0xffffff);

    for (let i = 0; i < BANDUNG_DUMMY_BUILDINGS.length; i += 1) {
      const b = BANDUNG_DUMMY_BUILDINGS[i];
      buildingOccluders.push(
        makeBuildingOccluder(
          b.cx,
          b.cz,
          b.width,
          b.depth,
          b.rotY,
          b.height,
          BASE_GROUND_Y + getBandungElevationDeltaY(b.cx, b.cz)
        )
      );

      if (b.source === 'BLENDER') continue;
      const chunk = getBuildingChunk(b.cx, b.cz);
      wallBuffers = chunk.walls;
      hippedRoofBuf = chunk.hipped;
      flatRoofBuf = chunk.flat;
      trimBuf = chunk.trim;
      chunk.minX = Math.min(chunk.minX, b.cx - b.width);
      chunk.maxX = Math.max(chunk.maxX, b.cx + b.width);
      chunk.minZ = Math.min(chunk.minZ, b.cz - b.depth);
      chunk.maxZ = Math.max(chunk.maxZ, b.cz + b.depth);
      chunk.maxH = Math.max(chunk.maxH, b.height + 4);

      // Gentle per-building tint preserves architectural color harmony without muddying windows
      tmpColor.setHex(b.colorHex).lerp(white, 0.28);
      const wallRgb: [number, number, number] = [tmpColor.r, tmpColor.g, tmpColor.b];
      appendArchitecturalBuildingWalls(wallBuffers[b.kind], b, BASE_GROUND_Y, wallRgb);

      // Roof geometry by archetype (honoring explicit per-building roofStyle for RS Santo Borromeus)
      tmpColor.setHex(b.roofHex).lerp(white, 0.22);
      const roofRgb: [number, number, number] = [tmpColor.r, tmpColor.g, tmpColor.b];
      const useHipped = b.roofStyle
        ? b.roofStyle === 'HIPPED'
        : b.kind === 'HOUSE' || b.kind === 'CAMPUS';
      const roofPeakY = useHipped
        ? appendHippedTerracottaRoof(hippedRoofBuf, b, BASE_GROUND_Y, roofRgb)
        : appendFlatParapetRoof(flatRoofBuf, b, BASE_GROUND_Y, roofRgb);

      // Ground stone plinth collar anchoring every building firmly to the parcel
      pushMetricBox(
        trimBuf,
        b.cx,
        BASE_GROUND_Y,
        b.cz,
        b.width + 0.24,
        0.56,
        b.depth + 0.24,
        b.rotY,
        3.0,
        [0.72, 0.72, 0.7]
      );

      // Ground-floor projecting canopy / awning ledge for commercial, campus & hospital facades
      if (b.kind !== 'HOUSE' && b.height >= 4.2) {
        const gfH = Math.min(b.height, 3.4);
        const canopyColor: [number, number, number] =
          b.kind === 'HOSPITAL'
            ? [0.92, 0.94, 0.96]
            : b.kind === 'CAMPUS'
              ? [0.9, 0.87, 0.82]
              : [0.84, 0.85, 0.86];
        pushMetricBox(
          trimBuf,
          b.cx,
          BASE_GROUND_Y + gfH - 0.14,
          b.cz,
          b.width + 1.12,
          0.22,
          b.depth + 1.12,
          b.rotY,
          4.0,
          canopyColor
        );
      }

      // Rooftop landmark signs stand on two supports that extend into the roof.
      if (b.label) {
        const bg =
          b.kind === 'HOSPITAL'
            ? '#b91c1c'
            : b.kind === 'CAMPUS'
              ? '#1e3a8a'
              : '#9a3412';
        const sub =
          b.kind === 'HOSPITAL'
            ? 'IGD 24 JAM · JL. IR. H. JUANDA'
            : b.kind === 'CAMPUS'
              ? 'KAMPUS DIPATI UKUR · BANDUNG'
              : 'JL. TEUKU UMAR · DIPATI UKUR';
        const signTex = trackTex(createBandungStreetSignTexture(b.label, sub, bg));
        const signMat = trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xffffff,
            ...(signTex ? { map: signTex } : {}),
            side: THREE.DoubleSide,
          })
        );
        const signWidth = Math.min(b.width * 0.85, 18);
        const supportBaseY = BASE_GROUND_Y + b.height - 0.08;
        const supportHeight = roofPeakY + 0.82 - supportBaseY;
        const cos = Math.cos(b.rotY);
        const sin = Math.sin(b.rotY);
        for (const offset of [-signWidth * 0.32, signWidth * 0.32]) {
          pushMetricBox(trimBuf, b.cx + cos * offset, supportBaseY, b.cz - sin * offset,
            0.16, supportHeight, 0.18, b.rotY, 3, [0.25, 0.26, 0.26]);
        }
        const signGeo = trackGeo(new THREE.PlaneGeometry(signWidth, 3.6));
        const signMesh = new THREE.Mesh(signGeo, signMat);
        signMesh.name = `BandungLandmarkSign_${b.id}`;
        signMesh.position.set(b.cx, roofPeakY + 2.4, b.cz);
        signMesh.rotation.y = b.rotY;
        group.add(signMesh);
      }
    }

    for (const link of BANDUNG_FRONTAGE_LINKS) {
      const trim = getBuildingChunk(link.cx, link.cz).trim;
      tmpColor.setHex(link.colorHex).lerp(white, 0.28);
      pushMetricBox(trim, link.cx, BASE_GROUND_Y, link.cz, link.width, link.height, link.depth,
        link.rotY, 3, [tmpColor.r, tmpColor.g, tmpColor.b]);
      pushMetricBox(trim, link.cx, BASE_GROUND_Y + link.height, link.cz, link.width, .13,
        link.depth + .12, link.rotY, 3, [.19, .18, .17]);
    }
    const sites = BANDUNG_DUMMY_BUILDINGS.filter(b => b.frontage);
    const signBuffer = createMeshBuffer();
    sites.forEach((b, index) => {
      const chunk = getBuildingChunk(b.cx, b.cz);
      hippedRoofBuf = chunk.hipped;
      trimBuf = chunk.trim;
      const cos = Math.cos(b.rotY);
      const sin = Math.sin(b.rotY);
      const width = Math.min(12, b.width * 0.86, (b.height - 3.6) * 6.4);
      const height = width / 6.4;
      const y = BASE_GROUND_Y + 3.35;
      const z = b.depth / 2;
      const institutional = b.kind === 'HOSPITAL' || b.kind === 'CAMPUS' || b.kind === 'OFFICE';
      const accent: [number, number, number] = b.kind === 'HOSPITAL' ? [0.06, 0.31, 0.32]
        : institutional ? [0.12, 0.19, 0.3] : [0.28, 0.15, 0.09];
      const trim = (offset: number, base: number, w: number, h: number, projection: number,
        colour: [number, number, number]) => {
        pushMetricBox(trimBuf, b.cx + cos * offset + sin * z, BASE_GROUND_Y + base,
          b.cz - sin * offset + cos * z, w, h, projection * 2, b.rotY, 3, colour);
      };
      // Glazed entry, paired pull handles and rain canopy face the reserved driveway.
      trim(0, 0.23, 2.84, 2.91, 0.15, [0.045, 0.073, 0.085]);
      for (const side of [-1, 1]) {
        trim(side * 1.44, 0.2, 0.14, 3.14, 0.23, accent);
        trim(side * 0.12, 1.06, 0.05, 0.96, 0.2, [0.72, 0.7, 0.64]);
      }
      trim(0, 3.04, Math.min(width, 6.4), 0.21, institutional ? 2.2 : 1.4, accent);
      if (institutional) {
        for (const side of [-1, 1]) {
          const offset = side * (b.width / 2 - 0.35);
          trim(offset, 0, 0.72, b.height + 0.24, 0.44, [0.82, 0.8, 0.76]);
          trim(offset, 0.3, 0.24, b.height - 0.3, 0.48, accent);
        }
        trim(0, b.height - 0.52, b.width, 0.44, 0.37, accent);
      }
      if (b.id === 'baitussalam') {
        // Two smaller pitched tiers over the square prayer hall.
        for (const [span, rise] of [[9, 2.2], [4.6, 3.7]]) {
          appendHippedTerracottaRoof(hippedRoofBuf,
            { ...b, width: span, depth: span, height: b.height + rise },
            BASE_GROUND_Y, [0.08, 0.31, 0.22]);
        }
      }
      // A backing just above the ground-floor awning supports the fascia.
      pushMetricBox(trimBuf, b.cx + sin * z, y, b.cz + cos * z,
        width + 0.16, height + 0.12, 0.32, b.rotY, 3, [0.24, 0.23, 0.22]);
      const corner = (dx: number, dy: number): [number, number, number] => [
        b.cx + dx * cos + (z + 0.175) * sin, y + 0.06 + dy,
        b.cz - dx * sin + (z + 0.175) * cos,
      ];
      const halfWidth = width / 2;
      const v0 = 1 - (index + 0.985) / sites.length;
      const v1 = 1 - (index + 0.015) / sites.length;
      pushOrientedQuad(signBuffer, corner(-halfWidth, 0), corner(halfWidth, 0), corner(halfWidth, height), corner(-halfWidth, height),
        [0, v0], [1, v0], [1, v1], [0, v1], [sin, 0, cos], [1, 1, 1]);
    });
    const signGeo = finalizeMeshBuffer(signBuffer);
    if (signGeo) {
      const atlas = trackTex(createDistrictSignAtlas(sites));
      const signs = new THREE.Mesh(trackGeo(signGeo), trackMat(new THREE.MeshBasicMaterial({ map: atlas })));
      signs.name = 'BandungDistrictShopfronts';
      group.add(signs);
    }

    const kinds: readonly BandungDummyBuildingKind[] = [
      'RUKO',
      'HOUSE',
      'OFFICE',
      'CAMPUS',
      'HOSPITAL',
    ];
    const wallMats = {} as Record<BandungDummyBuildingKind, THREE.MeshStandardMaterial>;
    for (const kind of kinds) {
      const facadePair = trackPair(createBandungBuildingFacadeTextures(kind));
      wallMats[kind] = trackMat(
        new THREE.MeshStandardMaterial(
          createPbrMaterialParams(
            {
              color: 0xffffff,
              vertexColors: true,
              roughness: facadePair?.roughnessMap ? 1.0 : kind === 'OFFICE' || kind === 'HOSPITAL' ? 0.68 : 0.82,
              // Glass is already defined by the facade roughness map.
              metalness: 0,
            },
            facadePair,
            0.065
          )
        )
      );
    }
    const terracottaPair = trackPair(createBandungTerracottaRoofTextures());
    const hippedMat = trackMat(
      new THREE.MeshStandardMaterial(
        createPbrMaterialParams(
          {
            color: 0xffffff,
            vertexColors: true,
            roughness: 0.88,
            metalness: 0.04,
          },
          terracottaPair,
          0.09
        )
      )
    );
    const flatPair = trackPair(createBandungFlatRoofDeckTextures());
    const flatMat = trackMat(
      new THREE.MeshStandardMaterial(
        createPbrMaterialParams(
          {
            color: 0xffffff,
            vertexColors: true,
            roughness: 0.9,
            metalness: 0.04,
          },
          flatPair,
          0.06
        )
      )
    );

    let chunkSerial = 0;
    for (const chunk of buildingChunks.values()) {
      const chunkGroup = new THREE.Group();
      chunkGroup.name = `BandungBuildingChunk_${chunkSerial}`;
      chunkSerial += 1;
      for (const kind of kinds) {
        const geo = finalizeMeshBuffer(chunk.walls[kind]);
        if (!geo) continue;
        trackGeo(geo);
        const mesh = new THREE.Mesh(geo, wallMats[kind]);
        mesh.name = `BandungBuildings_${kind}`;
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        mesh.frustumCulled = true;
        chunkGroup.add(mesh);
      }
      const hippedRoofGeo = finalizeMeshBuffer(chunk.hipped);
      if (hippedRoofGeo) {
        trackGeo(hippedRoofGeo);
        const mesh = new THREE.Mesh(hippedRoofGeo, hippedMat);
        mesh.name = 'BandungRoofs_TerracottaHipped';
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        mesh.frustumCulled = true;
        chunkGroup.add(mesh);
      }
      const flatRoofGeo = finalizeMeshBuffer(chunk.flat);
      if (flatRoofGeo) {
        trackGeo(flatRoofGeo);
        const mesh = new THREE.Mesh(flatRoofGeo, flatMat);
        mesh.name = 'BandungRoofs_FlatConcrete';
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        mesh.frustumCulled = true;
        chunkGroup.add(mesh);
      }
      const trimGeo = finalizeMeshBuffer(chunk.trim);
      if (trimGeo) {
        trackGeo(trimGeo);
        const trimMesh = new THREE.Mesh(trimGeo, trimMat);
        trimMesh.name = 'BandungBuildings_ArchTrim';
        trimMesh.receiveShadow = true;
        trimMesh.castShadow = false;
        trimMesh.frustumCulled = true;
        chunkGroup.add(trimMesh);
      }
      if (chunkGroup.children.length > 0) group.add(chunkGroup);
    }
  }

  // =========================================================================
  // 4. CLOSED OUTER STUB ROADBLOCKS ("BATAS AREA MAP")
  // =========================================================================
  const barrierTex = trackTex(createBandungBarrierTexture());
  const barrierMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(barrierTex ? { map: barrierTex } : {}),
      roughness: 0.76,
    })
  );
  const barrierSignTex = trackTex(
    createBandungStreetSignTexture('BATAS AREA MAP', 'AKSES DITUTUP · BANDUNG LOOP', '#b91c1c')
  );
  const barrierSignMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      ...(barrierSignTex ? { map: barrierSignTex } : {}),
      side: THREE.DoubleSide,
    })
  );
  const poleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.65 })
  );

  const barrierGeo = trackGeo(new THREE.BoxGeometry(1.0, 1.05, 0.65));
  const barrierSignGeo = trackGeo(new THREE.PlaneGeometry(4.4, 1.35));
  const barrierPostGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 8));
  const barrierParts: THREE.BufferGeometry[] = [];
  const barrierPosts: THREE.BufferGeometry[] = [];
  const barrierSigns: THREE.BufferGeometry[] = [];
  for (const rb of BANDUNG_ROADBLOCKS) {
    const yaw = Math.atan2(rb.dirX, rb.dirZ);
    const place = (geo: THREE.BufferGeometry, x: number, y: number) =>
      geo.translate(x, y, 0).rotateY(yaw).translate(rb.x, ROAD_Y, rb.z);
    barrierParts.push(place(barrierGeo.clone().scale(rb.width, 1, 1), 0, 0.525));
    barrierPosts.push(place(barrierPostGeo.clone(), -2, 1.4), place(barrierPostGeo.clone(), 2, 1.4));
    barrierSigns.push(place(barrierSignGeo.clone(), 0, 2.35));
  }
  addMergedMesh(barrierParts, barrierMat, 'BandungRoadblockBarriers');
  addMergedMesh(barrierPosts, poleMat, 'BandungRoadblockPosts');
  addMergedMesh(barrierSigns, barrierSignMat, 'BandungRoadblockSigns');

  // =========================================================================
  // 5. INDONESIAN GREEN STREET-NAME SIGNPOSTS AT MAJOR INTERSECTIONS
  // =========================================================================
  const signPoleGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 3.6 + footingDepth, 8)
    .translate(0, -footingDepth * 0.5, 0));
  const streetSignBoardGeo = trackGeo(new THREE.PlaneGeometry(2.6, 0.82));

  const signPolePositions = BANDUNG_STREET_FURNITURE_PLACEMENTS.signPositions;
  for (const sp of signPolePositions) {
    const sTex = trackTex(createBandungStreetSignTexture(sp.title, 'BANDUNG', '#0b6b3a'));
    const sMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        ...(sTex ? { map: sTex } : {}),
        side: THREE.DoubleSide,
      })
    );
    const board = new THREE.Mesh(streetSignBoardGeo, sMat);
    board.position.set(sp.x, SIDEWALK_Y + 3.45, sp.z);
    board.rotation.y = sp.rotY;
    group.add(board);
  }
  if (signPolePositions.length > 0) {
    const signPoleInst = new THREE.InstancedMesh(signPoleGeo, poleMat, signPolePositions.length);
    signPoleInst.name = 'BandungStreetSignPoles';
    const poleDummy = new THREE.Object3D();
    for (let i = 0; i < signPolePositions.length; i += 1) {
      poleDummy.position.set(signPolePositions[i].x, SIDEWALK_Y + 1.8, signPolePositions[i].z);
      poleDummy.rotation.set(0, 0, 0);
      poleDummy.scale.set(1, 1, 1);
      poleDummy.updateMatrix();
      signPoleInst.setMatrixAt(i, poleDummy.matrix);
    }
    signPoleInst.instanceMatrix.needsUpdate = true;
    if (typeof signPoleInst.computeBoundingSphere === 'function') signPoleInst.computeBoundingSphere();
    group.add(signPoleInst);
  }

  // =========================================================================
  // 6. INSTANCED STREETLAMPS & LAYERED TEXTURED BANDUNG TREES (5 DRAW CALLS!)
  // =========================================================================
  const lampTransforms = BANDUNG_STREET_FURNITURE_PLACEMENTS.lampTransforms;
  const treeTransforms = BANDUNG_STREET_FURNITURE_PLACEMENTS.treeTransforms.map((t) => ({ ...t }));

  const dummy = new THREE.Object3D();

  if (lampTransforms.length > 0) {
    const lPoleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 6.2 + footingDepth, 6)
      .translate(0, -footingDepth * 0.5, 0));
    const lHeadGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.14, 0.95));
    const lHeadMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfde68a,
        emissiveIntensity: 0.45,
        roughness: 0.3,
      })
    );
    const poleInst = new THREE.InstancedMesh(lPoleGeo, poleMat, lampTransforms.length);
    poleInst.name = 'BandungStreetLampPoles';
    poleInst.castShadow = false;
    poleInst.frustumCulled = true;
    const headInst = new THREE.InstancedMesh(lHeadGeo, lHeadMat, lampTransforms.length);
    headInst.name = 'BandungStreetLampHeads';
    headInst.frustumCulled = true;

    for (let i = 0; i < lampTransforms.length; i += 1) {
      const lt = lampTransforms[i];
      dummy.position.set(lt.x, SIDEWALK_Y + 3.1, lt.z);
      dummy.rotation.set(0, lt.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(
        lt.x + Math.sin(lt.rotY) * 0.42,
        SIDEWALK_Y + 6.18,
        lt.z + Math.cos(lt.rotY) * 0.42
      );
      dummy.updateMatrix();
      headInst.setMatrixAt(i, dummy.matrix);
    }
    poleInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    if (typeof poleInst.computeBoundingSphere === 'function') poleInst.computeBoundingSphere();
    if (typeof headInst.computeBoundingSphere === 'function') headInst.computeBoundingSphere();
    group.add(poleInst, headInst);
  }

  let treeTrunkInst: THREE.InstancedMesh | null = null;
  let treeCrownInst: THREE.InstancedMesh | null = null;
  let treePlanterInst: THREE.InstancedMesh | null = null;
  let totalTreeCount = 0;
  let nearLowTreeCount = 0;

  if (treeTransforms.length > 0) {
    // Sort closest to Jl. Dipati Ukur center (-41.5, -80) first so LOW quality can cap instance count cleanly
    const duCenterX = -41.5;
    const duCenterZ = -80;
    treeTransforms.sort((a, b) => {
      const da = (a.x - duCenterX) * (a.x - duCenterX) + (a.z - duCenterZ) * (a.z - duCenterZ);
      const db = (b.x - duCenterX) * (b.x - duCenterX) + (b.z - duCenterZ) * (b.z - duCenterZ);
      return da - db;
    });
    totalTreeCount = treeTransforms.length;
    const nearRadiusSq = 195 * 195;
    let nearCount = 0;
    for (let i = 0; i < totalTreeCount; i += 1) {
      const dx = treeTransforms[i].x - duCenterX;
      const dz = treeTransforms[i].z - duCenterZ;
      if (dx * dx + dz * dz <= nearRadiusSq) nearCount += 1;
    }
    nearLowTreeCount = Math.min(totalTreeCount, Math.max(120, nearCount));

    const barkPair = trackPair(createBandungTreeBarkTextures());
    const trunkGeo = trackGeo(createTreeTrunk());
    const crownGeo = trackGeo(createTreeCrown());
    const planterGeo = trackGeo(new THREE.BoxGeometry(1.15, 0.24 + footingDepth, 1.15)
      .translate(0, -footingDepth * 0.5, 0));

    const trunkMat = trackMat(
      new THREE.MeshStandardMaterial(
        createPbrMaterialParams(
          {
            color: barkPair ? 0xffffff : 0x5c4632,
            roughness: 0.94,
          },
          barkPair,
          0.07
        )
      )
    );
    const crownMat = trackMat(createTreeMaterial());
    const planterMat = trackMat(
      new THREE.MeshStandardMaterial(
        createPbrMaterialParams(
          {
            color: trimPair ? 0xd8dad6 : 0x8d9196,
            roughness: 0.9,
          },
          trimPair,
          0.04
        )
      )
    );

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
    trunkInst.name = 'BandungRoadsideTreeTrunks';
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;
    trunkInst.frustumCulled = true;
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeTransforms.length);
    crownInst.name = 'BandungRoadsideTreeCrowns';
    crownInst.castShadow = true;
    crownInst.receiveShadow = true;
    crownInst.frustumCulled = true;
    const planterInst = new THREE.InstancedMesh(planterGeo, planterMat, treeTransforms.length);
    planterInst.name = 'BandungRoadsideTreePlanters';
    planterInst.frustumCulled = true;

    const foliagePalette = [0xf2ffdd, 0xd1e6ca, 0xfff4cc, 0xcbdcca];
    const tmpCol = new THREE.Color();

    for (let i = 0; i < treeTransforms.length; i += 1) {
      const tt = treeTransforms[i];
      const yaw = (i * 1.17) % (Math.PI * 2);

      dummy.position.set(tt.x, SIDEWALK_Y + 0.12, tt.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      planterInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tt.x, SIDEWALK_Y + 1.8 * tt.scale, tt.z);
      dummy.scale.setScalar(tt.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tt.x, SIDEWALK_Y + 4.35 * tt.scale, tt.z);
      dummy.scale.set(tt.scale * 2.55, tt.scale * 1.68, tt.scale * 2.55);
      dummy.updateMatrix();
      crownInst.setMatrixAt(i, dummy.matrix);
      crownInst.setColorAt(i, tmpCol.setHex(foliagePalette[i % foliagePalette.length]));
    }
    planterInst.instanceMatrix.needsUpdate = true;
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    if (typeof planterInst.computeBoundingSphere === 'function') planterInst.computeBoundingSphere();
    if (typeof trunkInst.computeBoundingSphere === 'function') trunkInst.computeBoundingSphere();
    if (typeof crownInst.computeBoundingSphere === 'function') crownInst.computeBoundingSphere();
    treeTrunkInst = trunkInst;
    treeCrownInst = crownInst;
    treePlanterInst = planterInst;
    group.add(planterInst, trunkInst, crownInst);
  }

  // Conform all Bandung city roads, sidewalks, curbs, terrain, buildings, landmarks, lamps & trees
  // seamlessly to the real-world Dipatiukur–Simpang Dago–Juanda elevation profile!
  for (const geometry of applyBandungElevationToObject(group)) trackGeo(geometry);
  const dagoFrontages = [
    buildDagoFrontages(SIDEWALK_Y, 'Dago-Juanda', dagoDetail),
    buildDagoFrontages(SIDEWALK_Y, 'Dago-Barat', dagoDetail),
    buildDagoFrontages(SIDEWALK_Y, 'Dago-Borromeus', dagoDetail),
    buildDagoFrontages(SIDEWALK_Y, 'Dago-Pasupati', dagoDetail),
    buildDagoFrontages(SIDEWALK_Y, 'Dago-Dipati', dagoDetail),
    buildDagoFrontages(SIDEWALK_Y, 'Dago-Taman', dagoDetail),
    buildDagoFrontages(SIDEWALK_Y, 'Dago-Ganesha', dagoDetail),
    buildDagoShoeShop(SIDEWALK_Y, dagoDetail),
  ];
  const particleAnchors = DAGO_WEST_LOTS.filter((_, index) => index % 2 === 0).map(({ entrance }) =>
    new THREE.Vector3(entrance.x, SIDEWALK_Y + getBandungElevationDeltaY(entrance.x, entrance.z), entrance.z));
  const dagoAir = createDagoAirParticles(particleAnchors);
  group.add(dagoAir.points);
  extraDisposers.push(dagoDetail.dispose, dagoAir.dispose);
  for (const dago of dagoFrontages) {
    group.add(dago.group);
    extraDisposers.push(dago.dispose);
  }
  const storefronts = buildDipatiUkurStorefronts(SIDEWALK_Y, dagoDetail);
  group.add(storefronts.group);
  extraDisposers.push(storefronts.dispose);

  freezeStaticTransforms(group);

  // Precompute 2D bounding circles for heavy Bandung mega-landmarks (UNPAD, Monju, Simpang Dago)
  // so distant landmarks emit 0 draw calls and 0 triangles when the player is hundreds of meters away.
  group.updateMatrixWorld(true);
  const tmpLandmarkBox = new THREE.Box3();
  const tmpLandmarkCenter = new THREE.Vector3();
  const tmpLandmarkSize = new THREE.Vector3();
  const culledLandmarks = culledLandmarkObjects.map((obj) => {
    tmpLandmarkBox.setFromObject(obj);
    tmpLandmarkBox.getCenter(tmpLandmarkCenter);
    tmpLandmarkBox.getSize(tmpLandmarkSize);
    const radius = Math.hypot(tmpLandmarkSize.x * 0.5, tmpLandmarkSize.z * 0.5);
    return {
      object: obj,
      centerX: tmpLandmarkCenter.x,
      centerZ: tmpLandmarkCenter.z,
      radius: Number.isFinite(radius) ? radius : 45,
      distanceVisible: obj.visible,
    };
  });

  const viewCuller = new ViewCuller();
  viewCuller.setOccluders(buildingOccluders);
  const buildingChunkTargets: Array<ViewCullTarget & { distanceVisible: boolean }> = [];
  for (let i = 0; i < group.children.length; i += 1) {
    const child = group.children[i];
    if (!child.name.startsWith('BandungBuildingChunk_')) continue;
    buildingChunkTargets.push({
      object: child,
      aabb: aabbFromObject(child),
      // 280m merged chunks cannot be occlusion-tested as one box without hiding the street in front.
      occlude: false,
      distanceVisible: child.visible,
    });
  }
  const landmarkTargets: ViewCullTarget[] = culledLandmarks.map((lm) => ({
    object: lm.object,
    aabb: aabbFromObject(lm.object),
    occlude: true,
    minOccludeDist: 28,
  }));

  const propFrustum = new THREE.Frustum();
  const propProjection = new THREE.Matrix4();
  const localEye = new THREE.Vector3();
  const localToView = new THREE.Matrix4();
  const surfaceBounds = surfaceMeshes.map(mesh => {
    mesh.geometry.computeBoundingBox();
    return { mesh, bounds: mesh.geometry.boundingBox! };
  });
  let lowTrees = false;
  const propCullers = group.children
    .filter((obj): obj is THREE.InstancedMesh => obj instanceof THREE.InstancedMesh &&
      /^(BandungRoadsideTree|BandungStreetLamp|BandungStreetSignPoles)/.test(obj.name))
    .map(mesh => {
      const cull = createPropCuller(mesh);
      extraDisposers.push(() => mesh.dispose());
      return (view: THREE.Frustum | null) => cull(view, localEye,
        lowTrees && (mesh === treeTrunkInst || mesh === treeCrownInst) ? nearLowTreeCount : undefined);
    });
  let forceAllLandmarksVisible = false;
  const setForceAllVisibleForWarmup = (forceAll: boolean, focus?: { x: number; z: number }): void => {
    forceAllLandmarksVisible = forceAll;
    if (forceAll) for (const cull of propCullers) cull(null);
    if (forceAll) {
      for (const mesh of surfaceMeshes) mesh.visible = true;
      for (let i = 0; i < culledLandmarks.length; i += 1) {
        culledLandmarks[i].object.visible = true;
        culledLandmarks[i].distanceVisible = true;
      }
      for (let i = 0; i < buildingChunkTargets.length; i += 1) {
        buildingChunkTargets[i].object.visible = true;
        buildingChunkTargets[i].distanceVisible = true;
      }
    } else if (focus) {
      for (let i = 0; i < culledLandmarks.length; i += 1) {
        const lm = culledLandmarks[i];
        const dist = Math.hypot(focus.x - lm.centerX, focus.z - lm.centerZ);
        lm.object.visible = dist <= lm.radius + 145;
        lm.distanceVisible = lm.object.visible;
      }
      for (let i = 0; i < buildingChunkTargets.length; i += 1) {
        const chunk = buildingChunkTargets[i];
        const cx = (chunk.aabb.minX + chunk.aabb.maxX) * 0.5;
        const cz = (chunk.aabb.minZ + chunk.aabb.maxZ) * 0.5;
        chunk.object.visible = Math.hypot(focus.x - cx, focus.z - cz) <= 220;
        chunk.distanceVisible = chunk.object.visible;
      }
    }
  };

  const updateDistanceCulling = (
    playerPos: { x: number; z: number },
    renderDistance: number,
    quality: GraphicsQuality
  ): void => {
    dagoDetail.setQuality(quality);
    dagoAir.points.visible = (quality === 'HIGH' || quality === 'ULTRA') &&
      particleAnchors.some(p => (p.x - playerPos.x) ** 2 + (p.z - playerPos.z) ** 2 < 58 ** 2);
    simpangDagoHub.gate.updateDistance(playerPos);
    storefronts.updateVisibility(playerPos, quality === 'LOW' ? 65 : Math.min(155, renderDistance));
    for (const dago of dagoFrontages) dago.updateVisibility(playerPos, forceAllLandmarksVisible ? Infinity : quality === 'LOW' ? 85 : Math.min(200, renderDistance));
    if (forceAllLandmarksVisible) return;
    const rawRadius = Math.max(85, Math.min(260, renderDistance + 35));
    const cullRadius =
      quality === 'LOW'
        ? Math.min(rawRadius, 110)
        : quality === 'MEDIUM'
          ? Math.min(rawRadius, 155)
          : rawRadius;
    for (let i = 0; i < culledLandmarks.length; i += 1) {
      const lm = culledLandmarks[i];
      const hyst = lm.distanceVisible ? 14 : 0;
      const maxDist = lm.radius + cullRadius + hyst;
      const dx = playerPos.x - lm.centerX;
      const dz = playerPos.z - lm.centerZ;
      const near = dx * dx + dz * dz <= maxDist * maxDist;
      lm.distanceVisible = near;
      lm.object.visible = near;
    }
    for (let i = 0; i < buildingChunkTargets.length; i += 1) {
      const chunk = buildingChunkTargets[i];
      const cx = (chunk.aabb.minX + chunk.aabb.maxX) * 0.5;
      const cz = (chunk.aabb.minZ + chunk.aabb.maxZ) * 0.5;
      const radius = Math.hypot(chunk.aabb.maxX - cx, chunk.aabb.maxZ - cz);
      const hyst = chunk.distanceVisible ? 18 : 0;
      const maxDist = radius + cullRadius + hyst;
      const dx = playerPos.x - cx;
      const dz = playerPos.z - cz;
      const near = dx * dx + dz * dz <= maxDist * maxDist;
      chunk.distanceVisible = near;
      chunk.object.visible = near;
    }
  };

  const updateViewCulling = (camera: THREE.Camera, fogFar = Infinity): void => {
    if (forceAllLandmarksVisible) return;
    viewCuller.update(camera, buildingChunkTargets);
    localToView.multiplyMatrices(camera.matrixWorldInverse, group.matrixWorld);
    propProjection.multiplyMatrices(camera.projectionMatrix, localToView);
    propFrustum.setFromProjectionMatrix(propProjection, camera.coordinateSystem);
    const view = localToView.elements;
    for (const { mesh, bounds } of surfaceBounds) {
      // Linear fog uses view-space depth. Test the closest corner to avoid
      // clipping road surfaces at the edges of the camera's field of view.
      const closestZ = view[2] * (view[2] < 0 ? bounds.min.x : bounds.max.x) +
        view[6] * (view[6] < 0 ? bounds.min.y : bounds.max.y) +
        view[10] * (view[10] < 0 ? bounds.min.z : bounds.max.z) + view[14];
      const withinFog = mesh.name === 'BandungCityBaseGround' || closestZ >= -fogFar - 10;
      mesh.visible = withinFog && propFrustum.intersectsBox(bounds);
    }
    localEye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(propProjection.copy(group.matrixWorld).invert());
    for (const cull of propCullers) cull(propFrustum);
    viewCuller.update(camera, landmarkTargets);
  };

  const applyQuality = (quality: GraphicsQuality): void => {
    dagoDetail.setQuality(quality);
    if (quality === 'LOW' || quality === 'MEDIUM') dagoAir.points.visible = false;
    if (!treeTrunkInst || !treeCrownInst || !treePlanterInst) return;
    lowTrees = quality === 'LOW';
    for (const cull of propCullers) cull(null);
    if (quality === 'LOW') {
      treeCrownInst.count = nearLowTreeCount;
      treeTrunkInst.count = nearLowTreeCount;
      treePlanterInst.visible = false;
      treeCrownInst.castShadow = false;
      treeTrunkInst.castShadow = false;
    } else if (quality === 'MEDIUM') {
      treeCrownInst.count = totalTreeCount;
      treeTrunkInst.count = totalTreeCount;
      treePlanterInst.visible = true;
      treeCrownInst.castShadow = false;
      treeTrunkInst.castShadow = false;
    } else {
      treeCrownInst.count = totalTreeCount;
      treeTrunkInst.count = totalTreeCount;
      treePlanterInst.visible = true;
      treeCrownInst.castShadow = true;
      treeTrunkInst.castShadow = true;
    }
  };

  return {
    group,
    applyQuality,
    updateDistanceCulling,
    updateViewCulling,
    setForceAllVisibleForWarmup,
    dispose: () => {
      group.parent?.remove(group);
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
      for (const d of extraDisposers) d();
    },
  };
}
