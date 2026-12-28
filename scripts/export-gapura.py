"""Run with blender -b Gapura-Detail.blend -P scripts/export-gapura.py."""
from pathlib import Path
import bpy
from mathutils import Vector

# Keep the authored metric space. The game fits the two bays to the reference road width.
scene = bpy.context.scene
gate = [obj for col in scene.collection.children if col.name.startswith(('01 |', '02 |', '03 |'))
        for obj in col.objects if obj.type in ('MESH', 'CURVE', 'FONT')]
verts, faces, colors, smooth_faces = [], [], [], []


def ribbon(obj):
    # The 9 mm chevrons and lattice sit flush on the masonry. A narrow strip
    # preserves the pattern on both elevations without hundreds of bevels.
    points = [obj.matrix_world @ p.co.xyz for p in obj.data.splines[0].points]
    for a, b in zip(points, points[1:]):
        normal = Vector((0, 1 if a.y > 0 else -1, 0))
        edge = normal.cross(b - a).normalized() * obj.data.bevel_depth
        i = len(verts)
        verts.extend(p + normal * 0.006 for p in (a - edge, b - edge, b + edge, a + edge))
        faces.append((i, i+1, i+2, i+3))


for obj in gate:
    if obj.type == 'CURVE':
        obj.data.bevel_resolution = 0
    if obj.type == 'FONT':
        obj.data.resolution_u = 2
        obj.data.extrude = 0
        obj.data.bevel_depth = 0

deps = bpy.context.evaluated_depsgraph_get()
for obj in gate:
    i = len(verts)
    first_face = len(faces)
    if obj.type == 'CURVE' and obj.name.startswith('Profil') and obj.data.bevel_depth < 0.01:
        ribbon(obj)
    else:
        evaluated = obj.evaluated_get(deps)
        mesh = evaluated.to_mesh()
        verts.extend(obj.matrix_world @ v.co for v in mesh.vertices)
        if obj.name.startswith(('Profil', 'fruit', 'rod')):
            smooth_faces.extend(range(len(faces), len(faces) + len(mesh.polygons)))
        faces.extend(tuple(i + v for v in p.vertices) for p in mesh.polygons)
        evaluated.to_mesh_clear()
    color = tuple(obj.active_material.diffuse_color)
    if obj.active_material.name.startswith('DU eeeae1'):
        color = (.86, .862, .85, 1)
    colors.extend([color] * (len(verts) - i))
    # The source has only the north-facing city marks. Rotate a copy to the
    # other approach so the letters remain legible in both driving directions.
    if obj.name.startswith(('Kota Bandung', 'KOTA BANDUNG', 'Maju')):
        n = len(verts) - i
        verts.extend([Vector((-p.x, -p.y, p.z)) for p in verts[i:]])
        colors.extend([color] * n)
        faces.extend(tuple(v + n for v in f) for f in faces[first_face:])


mesh = bpy.data.meshes.new('Gapura Djuanda')
mesh.from_pydata(verts, [], faces)
for index in smooth_faces:
    mesh.polygons[index].use_smooth = True
mesh.update()
attribute = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
for data, color in zip(attribute.data, colors):
    data.color = color
mesh.color_attributes.active_color = attribute
model = bpy.data.objects.new(mesh.name, mesh)
scene.collection.objects.link(model)
bpy.ops.object.select_all(action='DESELECT')
model.select_set(True)
bpy.context.view_layer.objects.active = model
target = Path.cwd() / 'public/models/street/du/Gapura-Djuanda.glb'
bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', use_selection=True, use_active_scene=True,
                          export_materials='NONE', export_vertex_color='ACTIVE',
                          export_texcoords=False, export_animations=False, export_extras=False)
