import type { BandungDummyBuilding, BandungRoadSegment } from './BandungRoadNetwork';

type Lot = Pick<BandungDummyBuilding, 'cx' | 'cz' | 'width' | 'depth' | 'rotY'>;
interface Rectangle extends Lot {
  cos: number;
  sin: number;
  extentX: number;
  extentZ: number;
}

function rectangle(lot: Lot, padding: number): Rectangle {
  const cos = Math.cos(lot.rotY);
  const sin = Math.sin(lot.rotY);
  const width = lot.width + 2 * padding;
  const depth = lot.depth + 2 * padding;
  return {
    ...lot, width, depth, cos, sin,
    extentX: (Math.abs(cos) * width + Math.abs(sin) * depth) / 2,
    extentZ: (Math.abs(sin) * width + Math.abs(cos) * depth) / 2,
  };
}

// Separating axes of both rectangles. A centre-distance test misses the corners
// of narrow ruko and incorrectly rejects adjacent rows of attached houses.
function overlaps(a: Rectangle, b: Rectangle): boolean {
  const x = b.cx - a.cx;
  const z = b.cz - a.cz;
  if (Math.abs(x) >= a.extentX + b.extentX || Math.abs(z) >= a.extentZ + b.extentZ) return false;
  const cos = Math.abs(a.cos * b.cos + a.sin * b.sin);
  const sin = Math.abs(a.cos * b.sin - a.sin * b.cos);
  return 2 * Math.abs(x * a.cos - z * a.sin) < a.width + cos * b.width + sin * b.depth
    && 2 * Math.abs(x * a.sin + z * a.cos) < a.depth + sin * b.width + cos * b.depth
    && 2 * Math.abs(x * b.cos - z * b.sin) < b.width + cos * a.width + sin * a.depth
    && 2 * Math.abs(x * b.sin + z * b.cos) < b.depth + sin * a.width + cos * a.depth;
}

/** Temporary index for layout only. The game uses the normal shared city colliders. */
export function createDistrictLots(roads: readonly BandungRoadSegment[], reserved: readonly Lot[]) {
  const cells = new Map<number, Rectangle[]>();
  function visit(rect: Rectangle, insert: boolean): boolean {
    const minX = Math.floor((rect.cx - rect.extentX) / 40);
    const maxX = Math.floor((rect.cx + rect.extentX) / 40);
    const minZ = Math.floor((rect.cz - rect.extentZ) / 40);
    const maxZ = Math.floor((rect.cz + rect.extentZ) / 40);
    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        const key = x * 1024 + z;
        const cell = cells.get(key);
        if (insert) {
          if (cell) cell.push(rect);
          else cells.set(key, [rect]);
        } else if (cell?.some(other => overlaps(rect, other))) {
          return false;
        }
      }
    }
    return true;
  }

  for (const road of roads) {
    const width = road.width + 2 * road.sidewalkWidth;
    visit(rectangle({
      cx: (road.ax + road.bx) / 2, cz: (road.az + road.bz) / 2,
      width, depth: road.length + width, rotY: Math.atan2(road.dirX, road.dirZ),
    }, 0.35), true);
  }
  // Include the actual canopy and eave overhang on all four sides.
  const reserve = (lot: Lot) => visit(rectangle(lot, 0.57), true);
  for (const lot of reserved) reserve(lot);
  return { reserve, fits: (lot: Lot) => visit(rectangle(lot, 0.57), false) };
}
