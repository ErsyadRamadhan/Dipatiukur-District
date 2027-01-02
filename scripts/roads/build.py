"""Bake the survey into an editable Blender scene and an indexed glTF.

Run in Blender's Python interpreter. Coordinates from the game stay in metres
and Y-up until the last step, where they become Blender's X, -Z, Y.
"""
from collections import defaultdict
from math import ceil, floor, hypot
from pathlib import Path
import json
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from surface_atlas import BANDS, FINISH, ROOT, WORK

CELL = 128
UP = Vector((0, 1, 0))
PLAN = json.loads((WORK / 'plan.json').read_text(encoding='utf8'))


class Tile:
    def __init__(self):
        self.indices = {}
        self.faces = []
        self.seen = set()
        self.uvs = []
        self.finishes = []

    def face(self, points, uvs, finish, outward):
        # Reject zero-area faces before the glTF exporter computes split normals.
        normal = (points[1] - points[0]).cross(points[2] - points[0])
        if normal.length_squared < 1e-16:
            return
        if outward is not None and normal.dot(outward) < 0:
            points = points[::-1]
            uvs = uvs[::-1]
        ids = tuple(self.indices.setdefault((p.x, -p.z, p.y), len(self.indices)) for p in points)
        key = tuple(sorted(ids))
        if len(set(ids)) != len(ids) or key in self.seen:
            return
        self.seen.add(key)
        self.faces.append(ids)
        self.finishes.append(list(BANDS).index(finish))
        left, width, scale = BANDS[finish]
        for u, distance in uvs:
            self.uvs.extend((left + min(1, max(0, u)) * width, 1 - distance * scale))

    def build(self, name, material):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(list(self.indices.keys()), [], self.faces)
        mesh.materials.append(material)
        uv = mesh.uv_layers.new(name='Surface atlas')
        uv.data.foreach_set('uv', self.uvs)
        attr = mesh.attributes.new(name='finish_id', type='INT', domain='FACE')
        attr.data.foreach_set('value', self.finishes)
        mesh.update()
        if mesh.validate(verbose=True):
            raise ValueError(f'Invalid topology in {name}')
        obj = bpy.data.objects.new(name, mesh)
        return obj


tiles = defaultdict(Tile)


def face(points, uvs, finish, outward=UP):
    # Assign a whole face to one visibility tile. Never cut or snap a seam at
    # a tile boundary. The renderer computes a tight bound from the real mesh.
    x = sum(p.x for p in points) / len(points)
    z = sum(p.z for p in points) / len(points)
    tile = tiles[(floor(x / CELL), floor(z / CELL))]
    tile.face(points, uvs, finish, outward)


def interval(rows):
    """Remove redundant survey samples on straight, coplanar spans. Test both
    edges, preserving every driveway and every change in width or gradient."""
    if len(rows) < 3:
        return rows
    a, b = rows[0], rows[-1]
    worst = 1
    split = None
    distance = b[0] - a[0]
    if distance < 1e-6:
        return [a, b]
    for i, row in enumerate(rows[1:-1], 1):
        t = (row[0] - a[0]) / distance
        for j in (1, 2):
            d = row[j] - a[j].lerp(b[j], t)
            error = max(hypot(d.x, d.z) / .003, abs(d.y) / .0015)
            if error > worst:
                worst, split = error, i
    if split is None and distance > 24:
        split = len(rows) // 2
    if split is None:
        return [a, b]
    return interval(rows[:split + 1])[:-1] + interval(rows[split:])


def add_walk(walk):
    finish = FINISH.get(walk['finish'], walk['finish'])
    rows = interval([(r[0], Vector(r[1:4]), Vector(r[4:7])) for r in walk['rows']])
    depth = walk['height'] * UP

    def profile(road, rear):
        w = max((rear - road).length, .01)
        # A rounded upper arris catches sunlight on the 18 cm kanstin. The
        # paving shares its vertices with the inside edge, with no decal layer.
        return (road - depth, road - .018 * UP, road.lerp(rear, .022 / w) + .004 * UP,
                road.lerp(rear, .18 / w), rear, rear - depth)

    for i, ((m, a, b), (n, c, d)) in enumerate(zip(rows, rows[1:])):
        first, last = profile(a, b), profile(c, d)
        inside = b - a
        for k, kind, u0, u1, normal in (
            (0, 'kerb', 0, .43, -inside),
            (1, 'kerb', .43, .53, UP),
            (2, 'kerb', .53, 1, UP),
            (3, finish, 0, 1, UP),
            (4, 'SLABS', .1, .21, inside),
        ):
            face((first[k], first[k+1], last[k+1], last[k]),
                 ((u0, m), (u1, m), (u1, n), (u0, n)), kind, normal)
        for is_end, prof, tangent in [(i == 0, first, a - c), (i == len(rows)-2, last, c - a)]:
            if not is_end:
                continue
            width = (prof[0] - prof[-1]).length
            # Close the cross-section only at the physical ends, never between tiles.
            face((prof[0], prof[1], prof[2], prof[3]),
                 ((0, 0), (.6, 0), (1, .022), (1, .18)), 'kerb', tangent)
            face((prof[0], prof[3], prof[4], prof[5]),
                 ((0, 0), (.12, .18), (.12, width), (0, width)), 'SLABS', tangent)


def tiled_face(points, uv, finish):
    """Clip wide plazas to transverse UV bands without stretching the pavers."""
    low = floor(min(u for u, v in uv))
    high = ceil(max(u for u, v in uv))
    for left in range(low, high):
        poly = [(p, u, v) for p, (u, v) in zip(points, uv)]
        for cut, side in [(left, 1), (left + 1, -1)]:
            result = []
            for (a, u, v), (b, s, t) in zip(poly, poly[1:] + poly[:1]):
                if (u - cut) * side >= 0:
                    result.append((a, u, v))
                if (u - cut) * (s - cut) < 0:
                    f = (cut - u) / (s - u)
                    result.append((a.lerp(b, f), cut, v + (t - v) * f))
            poly = result
        for j in range(1, len(poly)-1):
            tri = [poly[0], poly[j], poly[j+1]]
            face([p for p, _, _ in tri], [(u-left, v) for _, u, v in tri], finish)


def add_layer(layer):
    name = layer['name']
    v = layer['vertices']
    tex = layer['texcoords']
    for i in range(0, len(v), 9):
        j = i // 3 * 2
        pos = [Vector(v[k:k+3]) for k in range(i, i+9, 3)]
        uv = [(tex[k], tex[k+1]) for k in range(j, j+6, 2)]
        if name in ('BandungRoadsAsphaltMesh', 'JlDipatiUkurAsphaltDeck', 'DipatiUkurJlRadenPatahRoad'):
            if any(u < 0 or u > 1 for u, _ in uv):
                # Junction fillets have world-planar UVs. Keep the dark edge
                # wear confined to ribbons, off the middle of intersections.
                uv = [(.23 + .54 * abs((u % 2) - 1), v) for u, v in uv]
            face(pos, [(u, v*18) for u, v in uv], 'asphalt')
        elif name in ('CampusPaint', 'JuandaLanePaint', 'BandungWhiteMarkingsMesh', 'BandungYellowMarkingsMesh'):
            kind = 'yellow' if 'Yellow' in name else 'white'
            face(pos, [(u, v*4) for u, v in uv], kind)
        elif name == 'BandungBuildingFrontageMesh':
            # Decode the survey's original 2 x 2 UV grid with its 8/1024 inset.
            face(pos, [((u-1/128)*64/31, (v-1/128)*64/31*4.8) for u, v in uv], 'TILES', None)
        elif name == 'MonjuStoneInlay':
            face(pos, [(0.65, v * 18) for _, v in uv], 'white', None)
        elif name in ('BandungCompoundGardens', 'BandungCompoundPaving'):
            if name.endswith('Gardens'):
                tiled_face(pos, [(u, v*8) for u, v in uv], 'grass')
            else:
                tiled_face(pos, [(u*8/2.4, v*8) for u, v in uv], 'SLABS')
        elif name in ('PertaminaCycleMarking', 'CampusCycle', 'JuandaApproachCycleMarkings'):
            face(pos, [(u, v * (3.45/.9 if name == 'PertaminaCycleMarking' else 3.45)) for u, v in uv], 'cycle')
        elif name == 'JuandaWalkways':
            face(pos, [(u, v*4.8) for u, v in uv], 'SLABS')
        elif name == 'JuandaWalkwaySides':
            face(pos, [(.2 + .1*v, u*1.8) for u, v in uv], 'SLABS', None)
        elif name == 'Grates':
            face(pos, [(u, v * .72) for u, v in uv], name)
        elif name == 'Tactile':
            face(pos, [(u, v * 2.4) for u, v in uv], name)
        elif name in ('StationRampWalls', 'SekeloaVendorIsland'):
            normal = (pos[1]-pos[0]).cross(pos[2]-pos[0])
            if normal.y < -1e-6:
                continue  # underground underside
            if normal.y > 1e-6:
                tiled_face(pos, [(p.x/2.4, p.z) for p in pos], 'SLABS')
            else:
                face(pos, [(.45 + (p.y % 1)*.22, p.x + p.z) for p in pos], 'SLABS', None)
        elif name in ('DrivewayRamp', 'CampusGrooves', 'CampusSlabs', 'MiraclePavers', 'DagoTerrazzo'):
            kind = FINISH.get(name, 'CampusGrooves')
            face(pos, [(u, v * (.95 if name == 'DrivewayRamp' else 4.8)) for u, v in uv], kind)
        else:
            raise KeyError(name)


def make_material():
    image = bpy.data.images.load(str(WORK / 'Bandung-Surfaces.webp'))
    image.name = 'Bandung | Aggregate, paving and paint'
    image.pack()
    material = bpy.data.materials.new('Bandung | Streets')
    material.use_nodes = True
    material.use_backface_culling = True
    nodes = material.node_tree.nodes
    texture = nodes.new('ShaderNodeTexImage')
    texture.image = image
    texture.location = (-480, 310)
    texture.extension = 'REPEAT'
    shader = nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = .95
    material.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    return material


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = 'Bandung Streets'
scene.unit_settings.system = 'METRIC'
scene['surface_ids'] = ', '.join(f'{i} {k}' for i, k in enumerate(BANDS))
scene['tile_size_metres'] = CELL
material = make_material()
for item in PLAN['walks']:
    add_walk(item)
for item in PLAN['layers']:
    add_layer(item)

collection = bpy.data.collections.new('Bandung | Road and footpath tiles')
scene.collection.children.link(collection)
for (x, z), tile in sorted(tiles.items()):
    collection.objects.link(tile.build(f'Street_{x:+03d}_{z:+03d}', material))

# A material-colour viewport lets the artist inspect the packed file offline.
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type != 'VIEW_3D':
            continue
        view = area.spaces.active
        view.shading.color_type = 'TEXTURE'
        view.region_3d.view_location = (-41.5, 75, 1.2)
        view.region_3d.view_distance = 52
        view.clip_end = 5000
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'Bandung-Streets.blend'), compress=True)
bpy.ops.export_scene.gltf(
    filepath=str(WORK / 'streets.glb'), export_format='GLB',
    export_texcoords=True, export_normals=True, export_yup=True, export_animations=False,
    export_image_format='WEBP', export_image_quality=87, export_extras=False,
)
print('Baked', len(tiles), 'tiles and', sum(len(t.faces) for t in tiles.values()), 'faces')
