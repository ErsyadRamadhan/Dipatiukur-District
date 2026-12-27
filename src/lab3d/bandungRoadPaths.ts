import * as THREE from 'three';
import type { BandungNodeId, BandungRoadSegment } from './BandungRoadNetwork';

// Half-width including the paved shoulders at the Teuku Umar fork.
// Return to the existing divided boulevard before the UNPAD fence.
export const DU_FORK_HALF_WIDTH = 13.5;
export const DU_FORK_APPROACH_M = 19;
const DU_FORK_EXIT_TAPER_M = 24;
const DU_FORK_MEDIAN_CLEARANCE_M = 5;
export function roadHalfWidthAt(seg: BandungRoadSegment, m: number) {
  const approach = seg.fromNodeId === 'DU_MID_CURVE' && seg.toNodeId === 'DU_BEBEK_ALI';
  const exit = seg.fromNodeId === 'DU_BEBEK_ALI' && seg.toNodeId === 'DU_UNPAD_NE';
  if (!approach && !exit) return seg.halfWidth;
  const t = Math.min(1, Math.max(0, approach
    ? (m - seg.length + DU_FORK_APPROACH_M) / DU_FORK_APPROACH_M
    : (seg.length - DU_FORK_MEDIAN_CLEARANCE_M - m) / DU_FORK_EXIT_TAPER_M));
  return seg.halfWidth + (DU_FORK_HALF_WIDTH - seg.halfWidth) * t * t * (3 - 2 * t);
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
    if (links.length !== 2) continue;
    const [a, b] = links;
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
    if (seg.roadId !== 'dipati-ukur-south') continue;
    const entering = seg.toNodeId === 'DU_BEBEK_ALI';
    if (!entering && seg.fromNodeId !== 'DU_BEBEK_ALI') continue;
    const to = entering ? seg.length : seg.length - DU_FORK_MEDIAN_CLEARANCE_M;
    const from = to - (entering ? DU_FORK_APPROACH_M : DU_FORK_EXIT_TAPER_M);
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
