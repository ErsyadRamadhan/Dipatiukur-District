import * as THREE from 'three';
import type { BandungNodeId, BandungRoadSegment } from './BandungRoadNetwork';

export const DU_FORK_HALF_WIDTH = 9.0;
const DU_BOULEVARD_HALF_WIDTH = 9.5;
// Offsets from the boulevard axis in metres.
export const DU_BOULEVARD = {
  half: DU_BOULEVARD_HALF_WIDTH,
  medianEdge: 1.13,
  bus: DU_BOULEVARD_HALF_WIDTH - 1.7,
  rail: -DU_BOULEVARD_HALF_WIDTH - .25,
  shelter: DU_BOULEVARD_HALF_WIDTH + 1.05,
  monjuBack: DU_BOULEVARD_HALF_WIDTH + 2.2,
  unpadFence: DU_BOULEVARD_HALF_WIDTH + 2.35 + .45,
};
export function isDuBoulevard(seg: BandungRoadSegment) {
  return seg.fromNodeId === 'DU_UNPAD_NE' && seg.toNodeId === 'DU_UNPAD_SE';
}
export function isDuSouthTaper(seg: BandungRoadSegment) {
  return seg.fromNodeId === 'DU_UNPAD_SE' && seg.toNodeId === 'DU_HASANUDIN';
}
export const DU_FORK_APPROACH_M = 19;
const DU_SOUTH_TAPER_M = 36;
const DU_NORTH_TAPER_M = 20;
function isDuNorthTaper(seg: BandungRoadSegment) {
  return seg.fromNodeId === 'DU_BEBEK_ALI' && seg.toNodeId === 'DU_UNPAD_NE';
}
// The outside piers start beyond the paved cycle lanes. Ease back to the
// ordinary boulevard section after the gateway.
export const JUANDA_GATE_HALF_WIDTH = 8;
export const JUANDA_APPROACH_END = 115;
const JUANDA_TAPER_LENGTH = 30;
export function isJuandaApproach(seg: BandungRoadSegment) {
  return seg.fromNodeId === 'SIMPANG_DAGO' && seg.toNodeId === 'JUANDA_KAMPUS';
}

export function isSekeloaApproach(seg: BandungRoadSegment) {
  return seg.fromNodeId === 'SEKELOA_FORK' && seg.toNodeId === 'SEKELOA_END';
}

export function roadHalfWidthAt(seg: BandungRoadSegment, m: number) {
  if (isSekeloaApproach(seg)) {
    const t = Math.min(1, Math.max(0, (m - 8) / 24));
    return 3.1 + (seg.halfWidth - 3.1) * t * t * (3 - 2 * t);
  }
  if (isJuandaApproach(seg)) {
    const t = Math.min(1, Math.max(0, (m - JUANDA_APPROACH_END) / JUANDA_TAPER_LENGTH));
    return JUANDA_GATE_HALF_WIDTH + (seg.halfWidth - JUANDA_GATE_HALF_WIDTH) * t * t * (3 - 2 * t);
  }
  if (isDuNorthTaper(seg)) {
    const t = Math.min(1, Math.max(0, 1 - (seg.length - m) / DU_NORTH_TAPER_M));
    return DU_FORK_HALF_WIDTH + (DU_BOULEVARD.half - DU_FORK_HALF_WIDTH) * t * t * (3 - 2 * t);
  }
  const approach = seg.fromNodeId === 'DU_MID_CURVE' && seg.toNodeId === 'DU_BEBEK_ALI';
  if (!approach && !isDuSouthTaper(seg)) return seg.halfWidth;
  if (approach) {
    const t = Math.min(1, Math.max(0, (m - seg.length + DU_FORK_APPROACH_M) / DU_FORK_APPROACH_M));
    return seg.halfWidth + (DU_FORK_HALF_WIDTH - seg.halfWidth) * t * t * (3 - 2 * t);
  }
  const t = Math.min(1, Math.max(0, 1 - m / DU_SOUTH_TAPER_M));
  return seg.halfWidth + (DU_BOULEVARD.half - seg.halfWidth) * t * t * (3 - 2 * t);
}

// Keep distances along the original blocks so driveway cuts and frontage
// measurements still use the same stationing after rounding a bend.
export interface RoadFrame {
  m: number;
  x: number;
  z: number;
  nx: number;
  nz: number;
}

export function straightPath(ax: number, az: number, bx: number, bz: number, nx: number, nz: number) {
  return [
    { m: 0, x: ax, z: az, nx, nz },
    { m: Math.hypot(bx - ax, bz - az), x: bx, z: bz, nx, nz },
  ];
}

export function buildRoadPaths(segments: readonly BandungRoadSegment[]) {
  const paths = new Map<BandungRoadSegment, RoadFrame[]>();
  const adjacent = new Map<BandungNodeId, BandungRoadSegment[]>();
  const rounded = new Set<BandungNodeId>();
  for (const s of segments) {
    paths.set(s, straightPath(s.ax, s.az, s.bx, s.bz, s.normX, s.normZ));
    for (const id of [s.fromNodeId, s.toNodeId]) {
      const list = adjacent.get(id) ?? [];
      list.push(s);
      adjacent.set(id, list);
    }
  }

  for (const [id, links] of adjacent) {
    // Haur Pancuh joins the side of the existing rounded DU carriageway.
    const through = id === 'DU_UNPAD_NE' ? links.filter(s => s.roadId === 'dipati-ukur-south') : links;
    if (through.length !== 2) continue;
    const [a, b] = through;
    if (a.toNodeId !== id || b.fromNodeId !== id || a.roadId !== b.roadId || a.isExistingDetailed) continue;
    const dot = a.dirX * b.dirX + a.dirZ * b.dirZ;
    if (dot < Math.SQRT1_2) continue; // Keep sharp turns and their original aprons.
    rounded.add(id);
    const angle = Math.acos(Math.min(1, dot));
    if (angle < 1e-6) continue;

    // Quadratic Bezier tangent to both legs. Limit apex movement to 1 m
    // beside existing shops, and leave a straight between neighbouring bends.
    const reach = Math.min(16, a.length * .38, b.length * .38, 2 / Math.sin(angle / 2));
    const steps = Math.max(3, Math.ceil(reach / 1.5), Math.ceil(angle * 90 / Math.PI));
    const incoming = paths.get(a)!;
    const outgoing = paths.get(b)!;
    incoming.pop();
    outgoing.shift();
    const secondHalf: RoadFrame[] = [];
    for (let i = -steps; i <= steps; i++) {
      const t = (i + steps) / (2 * steps), u = 1 - t;
      const dx = u * a.dirX + t * b.dirX, dz = u * a.dirZ + t * b.dirZ;
      const scale = Math.hypot(dx, dz);
      const frame = {
        x: a.bx + reach * (t * t * b.dirX - u * u * a.dirX),
        z: a.bz + reach * (t * t * b.dirZ - u * u * a.dirZ),
        nx: -dz / scale, nz: dx / scale,
      };
      const offset = reach * i / steps;
      if (i <= 0) incoming.push({ ...frame, m: a.length + offset });
      if (i >= 0) secondHalf.push({ ...frame, m: offset });
    }
    outgoing.unshift(...secondHalf);
  }
  // Keep the same stations for the asphalt mesh, curb, minimap and driving surface.
  for (const [seg, path] of paths) {
    // The existing UNIKOM road ends exactly at this seam, facing +Z.
    if (seg.fromNodeId === 'DU_KAMPUS_N' && seg.toNodeId === 'DU_CURVE_N1') {
      const reach = Math.min(15, path[1].m);
      const frames: RoadFrame[] = [];
      for (let i = 0; i < 40; i++) {
        const t = i / 40, m = reach * t;
        const dx = seg.dirX * t * (4 - 3 * t);
        const len = Math.hypot(dx, seg.dirZ);
        frames.push({ m, x: seg.ax + seg.dirX * m * t * (2 - t), z: seg.az + seg.dirZ * m,
          nx: -seg.dirZ / len, nz: dx / len });
      }
      if (reach < path[1].m) frames.push(roadFrameAt(path, reach));
      path.splice(0, 1, ...frames);
    }
    if (isSekeloaApproach(seg)) {
      const original = path.slice();
      for (let m = 8; m <= 32; m += 2) path.push(roadFrameAt(original, m));
      path.sort((a, b) => a.m - b.m);
      continue;
    }
    const gateway = isJuandaApproach(seg);
    const entering = seg.toNodeId === 'DU_BEBEK_ALI';
    const exiting = isDuNorthTaper(seg);
    if (!gateway && !entering && !exiting && !isDuSouthTaper(seg)) continue;
    const to = gateway ? JUANDA_APPROACH_END + JUANDA_TAPER_LENGTH : entering || exiting ? seg.length : DU_SOUTH_TAPER_M;
    const from = gateway ? JUANDA_APPROACH_END : entering ? to - DU_FORK_APPROACH_M : exiting ? to - DU_NORTH_TAPER_M : 0;
    const original = path.slice();
    for (let m = from; m <= to; m += 1) {
      if (!path.some(p => Math.abs(p.m - m) < .01)) path.push(roadFrameAt(original, m));
    }
    path.sort((a, b) => a.m - b.m);
  }
  // Use one common cross-section where the DU legs meet. This closes the
  // outside edge without a separate circular asphalt patch over the junction.
  const links = adjacent.get('DU_BEBEK_ALI');
  const a = links?.find(s => s.fromNodeId === 'DU_MID_CURVE');
  const b = links?.find(s => s.toNodeId === 'DU_UNPAD_NE');
  if (a && b) {
    const scale = 1 / (1 + a.dirX * b.dirX + a.dirZ * b.dirZ);
    const join = { nx: (a.normX + b.normX) * scale, nz: (a.normZ + b.normZ) * scale };
    const incoming = paths.get(a)!;
    Object.assign(incoming[incoming.length - 1], join);
    Object.assign(paths.get(b)![0], join);
  }
  return { paths, rounded };
}

// Interpolate the actual strip edges so even a partial dash or paving tile
// follows exactly the same polygon as the asphalt beneath it.
export function roadFrameAt(path: readonly RoadFrame[], m: number): RoadFrame {
  if (m <= 0) return path[0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    if (m > b.m) continue;
    const t = (m - a.m) / (b.m - a.m);
    return { m, x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z),
      nx: a.nx + t * (b.nx - a.nx), nz: a.nz + t * (b.nz - a.nz) };
  }
  return path[path.length - 1];
}

export function pathSlice(path: readonly RoadFrame[], start: number, end: number) {
  return [roadFrameAt(path, start), ...path.filter(p => p.m > start + .001 && p.m < end - .001),
    roadFrameAt(path, end)];
}

export function buildSegmentRibbonGeo(
  path: readonly RoadFrame[],
  latMin: number,
  latMax: number,
  y: number,
  uvLengthScale = 12,
  uWidthScale?: number,
  vOffset = 0
): THREE.BufferGeometry {
  const uMax = uWidthScale ? Math.abs(latMax - latMin) / Math.max(0.25, uWidthScale) : 1;
  const segs = path.length - 1;
  const positions = new Float32Array(segs * 18);
  const normals = new Float32Array(segs * 18);
  const uvs = new Float32Array(segs * 12);

  for (let s = 0; s < segs; s += 1) {
    const a = path[s], b = path[s + 1];
    const p0x = a.x + a.nx * latMin, p0z = a.z + a.nz * latMin;
    const p1x = a.x + a.nx * latMax, p1z = a.z + a.nz * latMax;
    const p2x = b.x + b.nx * latMax, p2z = b.z + b.nz * latMax;
    const p3x = b.x + b.nx * latMin, p3z = b.z + b.nz * latMin;
    const ny = (p1z - p0z) * (p2x - p0x) - (p1x - p0x) * (p2z - p0z);
    const v0 = vOffset + (a.m - path[0].m) / uvLengthScale;
    const v1 = vOffset + (b.m - path[0].m) / uvLengthScale;
    const pi = s * 18;
    const ui = s * 12;

    if (ny >= 0) {
      positions.set([p0x, y, p0z, p1x, y, p1z, p2x, y, p2z, p0x, y, p0z, p2x, y, p2z, p3x, y, p3z], pi);
      uvs.set([0, v0, uMax, v0, uMax, v1, 0, v0, uMax, v1, 0, v1], ui);
    } else {
      positions.set([p0x, y, p0z, p2x, y, p2z, p1x, y, p1z, p0x, y, p0z, p3x, y, p3z, p2x, y, p2z], pi);
      uvs.set([0, v0, uMax, v1, uMax, v0, 0, v0, 0, v1, uMax, v1], ui);
    }
    normals.set([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], pi);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

export interface JunctionArm {
  dx: number;
  dz: number;
  halfWidth: number;
}

export interface JunctionCorner {
  ax: number;
  az: number;
  cx: number;
  cz: number;
  bx: number;
  bz: number;
}

/** Outer corners where two road ribbons leave a gap at a turn or junction. */
export function junctionCornerGaps(
  nodeX: number,
  nodeZ: number,
  arms: readonly JunctionArm[]
): JunctionCorner[] {
  if (arms.length < 2) return [];
  const sorted = arms
    .map((arm) => {
      const len = Math.hypot(arm.dx, arm.dz) || 1;
      const dx = arm.dx / len;
      const dz = arm.dz / len;
      return { dx, dz, nx: -dz, nz: dx, halfWidth: arm.halfWidth + 0.06, angle: Math.atan2(dz, dx) };
    })
    .sort((a, b) => a.angle - b.angle);

  const corners: JunctionCorner[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const a = sorted[i];
    const b = sorted[(i + 1) % sorted.length];
    let turn = Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz);
    if (turn < 0) turn += Math.PI * 2;
    const offThrough = Math.abs(turn - Math.PI);
    if (turn < 18 * Math.PI / 180 || offThrough < 18 * Math.PI / 180) continue;

    const ax = nodeX + a.nx * a.halfWidth;
    const az = nodeZ + a.nz * a.halfWidth;
    const bx = nodeX - b.nx * b.halfWidth;
    const bz = nodeZ - b.nz * b.halfWidth;
    const denom = a.dx * b.dz - a.dz * b.dx;
    if (Math.abs(denom) < 1e-6) continue;
    const t = ((bx - ax) * b.dz - (bz - az) * b.dx) / denom;
    const cx = ax + a.dx * t;
    const cz = az + a.dz * t;
    const reach = Math.hypot(cx - nodeX, cz - nodeZ);
    const maxReach = Math.max(a.halfWidth, b.halfWidth) / Math.max(0.28, Math.sin(turn * 0.5));
    if (reach < 0.2 || reach > maxReach + 0.4) continue;
    corners.push({ ax, az, cx, cz, bx, bz });
  }
  return corners;
}

export function buildJunctionCornerFillGeos(
  nodeX: number,
  nodeZ: number,
  arms: readonly JunctionArm[],
  y: number,
  uvScale = 12
): THREE.BufferGeometry[] {
  return junctionCornerGaps(nodeX, nodeZ, arms).map((corner) => {
    const ny = (corner.cz - corner.az) * (corner.bx - corner.ax) - (corner.cx - corner.ax) * (corner.bz - corner.az);
    const positions = ny >= 0
      ? [corner.ax, y, corner.az, corner.cx, y, corner.cz, corner.bx, y, corner.bz]
      : [corner.ax, y, corner.az, corner.bx, y, corner.bz, corner.cx, y, corner.cz];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([
      positions[0] / uvScale, positions[2] / uvScale,
      positions[3] / uvScale, positions[5] / uvScale,
      positions[6] / uvScale, positions[8] / uvScale,
    ], 2));
    return geo;
  });
}
