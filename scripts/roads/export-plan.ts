// Run with vite-node. Only the baker and the missing-asset fallback need to
// tessellate streets. The shipped scene uses the finished Blender meshes.
import { mkdirSync, writeFileSync } from 'node:fs';
import { DIPATI_UKUR_SHIFT_X } from '../../src/lab3d/labLayout';
import { buildBandungRoadSurfaces, type Footpath } from '../../src/lab3d/bandungRoadSurfaces';
import { buildCampusPaving } from '../../src/lab3d/dipatiUkurPaving';
import { getBandungElevationDeltaY } from '../../src/lab3d/bandungElevationProfile';
import { BANDUNG_ROADS, BANDUNG_ROAD_SEGMENTS } from '../../src/lab3d/BandungRoadNetwork';

const out = '.vercel/roads';
mkdirSync(out, { recursive: true });
const cityWalks: Footpath[] = [], campusWalks: Footpath[] = [];
const city = buildBandungRoadSurfaces(cityWalks);
const campus = buildCampusPaving(campusWalks);
function section({ path, roadEdge, outside, finish, topY, bottomY }: Footpath, dx = 0) {
  const rows = path.map(({ x, z, nx, nz, m }) => {
    function edge(d: number) {
      const px = x + d * nx + dx, pz = z + d * nz;
      return [px, topY + getBandungElevationDeltaY(px, pz), pz];
    }
    return [m - path[0].m, ...edge(roadEdge), ...edge(outside)];
  });
  return { finish, height: topY - bottomY, rows };
}
const walks = [...cityWalks.map(w => section(w)), ...campusWalks.map(w => section(w, DIPATI_UKUR_SHIFT_X))];
const rebuilt = new Set(['BandungSidewalksMesh', 'BandungSidewalkCurbsMesh', 'SimpangPaving',
  'SimpangKerb']);
for (const { geometry } of campus) geometry.translate(DIPATI_UKUR_SHIFT_X, 0, 0);
const layers = [...city, ...campus].filter(({ name }) => !rebuilt.has(name)).map(({ name, geometry }) => {
  if (geometry.index) throw new Error(`Expected a triangle list for ${name}`);
  const pos = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, pos.getY(i) + getBandungElevationDeltaY(pos.getX(i), pos.getZ(i)));
  }
  const vertices = Array.from(pos.array), texcoords = Array.from(uv.array);
  if (!vertices.every(Number.isFinite) || !texcoords.every(Number.isFinite) || pos.count !== uv.count) {
    throw new Error(`Invalid surface data in ${name}`);
  }
  console.log(name, pos.count / 3);
  geometry.dispose();
  return { name, vertices, texcoords };
});
console.log(BANDUNG_ROADS.length, 'roads,', BANDUNG_ROAD_SEGMENTS.length, 'segments');
writeFileSync(out + '/plan.json', JSON.stringify({ layers, walks }));
