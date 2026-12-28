"""Export the existing Rumah-ITHB-71A.blend via Blender in background mode.

The editable house retains its own scenic street. The game supplies pavement,
trees and utilities, so only the house, gates and return hedge are exported.
"""
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(root / 'Rumah-ITHB-71A.blend'), load_ui=False)
scene = bpy.context.scene
graph = bpy.context.evaluated_depsgraph_get()
batches = {}

for obj in list(scene.objects):
    if obj.type not in {'MESH', 'CURVE', 'FONT'} or not obj.active_material or obj.hide_render:
        continue
    names = {collection.name for collection in obj.users_collection}
    if 'Jalan' in names or ('01 | Rumah 69' in names and obj.name != 'box' and obj.location.y < -0.55):
        continue
    evaluated = obj.evaluated_get(graph)
    mesh = evaluated.to_mesh()
    material = obj.active_material
    image = next((n.image for n in material.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
    # Batch by actual texture, since the hedge's repeated panels share the same source.
    finish = image.name if image else ('Satin' if obj.type == 'FONT' else 'Matte')
    batch = batches.setdefault(finish, {'vertices': [], 'faces': [], 'colors': [], 'uvs': [], 'image': image})
    vertices, faces, colors, uvs = (batch[name] for name in ('vertices', 'faces', 'colors', 'uvs'))
    coords = [obj.matrix_world @ v.co for v in mesh.vertices]
    if not coords:
        evaluated.to_mesh_clear()
        continue
    # Refit flat parcel floors to the hedge rather than carrying ground slabs across the side road.
    if max(v.z for v in coords) < 0.25 and min(v.z for v in coords) < 0.07:
        for v in coords:
            v.x = max(-15.93, min(8.46, v.x))
            v.y = max(-0.45, v.y)
    # Roof battens keep their silhouette at street distance with a shallow V profile.
    if '01 | Rumah 69' in names and obj.name.startswith('rod') and len(coords) == 24:
        axis = (coords[1] - coords[0]).normalized()
        side = axis.cross(Vector((0, 0, 1))).normalized()
        up = side.cross(axis)
        if side.length > 0.5:
            a = sum(coords[::2], Vector()) / 12
            b = sum(coords[1::2], Vector()) / 12
            radius = (coords[0] - a).length
            offset = len(vertices)
            for delta in (-side * radius, up * radius, side * radius):
                vertices.extend((a + delta, b + delta))
            faces.extend([(offset, offset + 1, offset + 3, offset + 2),
                          (offset + 2, offset + 3, offset + 5, offset + 4)])
            colors.extend([tuple(material.diffuse_color)] * 6)
            evaluated.to_mesh_clear()
            continue
    offset = len(vertices)
    vertices.extend(coords)
    faces.extend(tuple(offset + i for i in polygon.vertices) for polygon in mesh.polygons)
    if image and mesh.uv_layers.active:
        uvs.extend(tuple(loop.uv) for loop in mesh.uv_layers.active.data)
    elif image:
        uvs.extend([(0.0, 0.0)] * len(mesh.loops))
    else:
        colors.extend([tuple(material.diffuse_color)] * len(coords))
    evaluated.to_mesh_clear()

bpy.ops.object.select_all(action='DESELECT')
for index, (finish, batch) in enumerate(batches.items()):
    suffix = f'Wall-{index}' if batch['image'] else finish
    name = f'Rumah-ITHB-71A-{suffix}'
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(batch['vertices'], [], batch['faces'])
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (1, 1, 1, 1)
    shader.inputs['Roughness'].default_value = 0.83 if finish != 'Satin' else 0.45
    if batch['image']:
        uv = mesh.uv_layers.new()
        uv.data.foreach_set('uv', np.asarray(batch['uvs'], dtype=np.float32).ravel())
        texture = material.node_tree.nodes.new('ShaderNodeTexImage')
        texture.image = batch['image']
        material.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    else:
        color = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
        color.data.foreach_set('color', np.asarray(batch['colors'], dtype=np.float32).ravel())
    mesh.materials.append(material)
    obj.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=str(root / 'public/models/street/du/Rumah-ITHB-71A.glb'),
    use_selection=True, export_yup=True, export_cameras=False, export_lights=False,
    export_vertex_color='ACTIVE', export_all_vertex_colors=True,
    export_image_format='JPEG', export_jpeg_quality=83, export_format='GLB',
)
