"""Export just the Sambal Ndower restaurant from the existing Ndower-DU67.blend scene."""
from collections import defaultdict
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(root / 'Ndower-DU67.blend'), load_ui=False)
depsgraph = bpy.context.evaluated_depsgraph_get()
batches = defaultdict(lambda: ([], [], [], []))
images = {}

for obj in list(bpy.context.scene.objects):
    collections = {c.name[:2] for c in obj.users_collection}
    # Preserve the restaurant's own pole sign. The world already contains the Elif board and street furniture.
    if not collections.intersection({'01', '02', '03'}) and obj.name not in {'72afac4f', 'box.487', 'rod.301'}:
        continue
    material = obj.active_material
    if obj.type not in {'MESH', 'CURVE', 'FONT'} or not material or obj.hide_render:
        continue
    image = next((node.image for node in material.node_tree.nodes if node.type == 'TEX_IMAGE' and node.image), None)
    name = image.name if image else ('Glass' if material.diffuse_color[3] < 0.99 else 'Matte')
    if image:
        images[name] = image
    vertices, faces, colors, uvs = batches[name]
    evaluated = obj.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    coords = [obj.matrix_world @ v.co for v in mesh.vertices]
    start = len(vertices)
    if '02' in collections and obj.name.startswith('rod') and len(coords) == 24:
        axis = (coords[1] - coords[0]).normalized()
        side = axis.cross(Vector((0, 0, 1))).normalized()
        if side.length > 0.5:
            a = sum(coords[::2], Vector()) / 12
            b = sum(coords[1::2], Vector()) / 12
            radius = (coords[0] - a).length
            for offset in (-side * radius, side.cross(axis) * radius, side * radius):
                vertices.extend((a + offset, b + offset))
            faces.extend([(start, start + 1, start + 3, start + 2),
                          (start + 2, start + 3, start + 5, start + 4)])
            colors.extend([tuple(material.diffuse_color)] * 6)
            evaluated.to_mesh_clear()
            continue
    # Move the pole toward its own entrance so its base stays on the Multatuli sidewalk.
    if obj.name in {'72afac4f', 'box.487', 'rod.301'}:
        for coord in coords:
            coord.x -= 0.55
    vertices.extend(coords)
    faces.extend(tuple(start + i for i in face.vertices) for face in mesh.polygons)
    if image:
        uvs.extend(tuple(loop.uv) for loop in mesh.uv_layers.active.data)
    elif name != 'Glass':
        colors.extend([tuple(material.diffuse_color)] * len(coords))
    evaluated.to_mesh_clear()

bpy.ops.object.select_all(action='DESELECT')
for index, (name, (vertices, faces, colors, uvs)) in enumerate(batches.items()):
    suffix = f'Sign-{index}' if name in images else name
    asset_name = f'Sambal-Ndower-{suffix}'
    mesh = bpy.data.meshes.new(asset_name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(asset_name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    material = bpy.data.materials.new(asset_name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (1, 1, 1, 1)
    shader.inputs['Roughness'].default_value = 0.83
    if name in images:
        uv = mesh.uv_layers.new()
        uv.data.foreach_set('uv', np.asarray(uvs, dtype=np.float32).ravel())
        texture = material.node_tree.nodes.new('ShaderNodeTexImage')
        texture.image = images[name]
        material.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    elif name == 'Glass':
        shader.inputs['Base Color'].default_value = (0.05, 0.08, 0.09, 1)
        shader.inputs['Roughness'].default_value = 0.28
        shader.inputs['Alpha'].default_value = 0.43
        material.surface_render_method = 'BLENDED'
    else:
        color = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
        color.data.foreach_set('color', np.asarray(colors, dtype=np.float32).ravel())
    mesh.materials.append(material)
    obj.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=str(root / 'public/models/street/du/Sambal-Ndower.glb'),
    use_selection=True, export_yup=True, export_cameras=False, export_lights=False,
    export_vertex_color='ACTIVE', export_all_vertex_colors=True,
    export_image_format='JPEG', export_jpeg_quality=85, export_format='GLB',
)
