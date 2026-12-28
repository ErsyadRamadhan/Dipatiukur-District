"""Export the full-size Sekeloa shops, with the studio pavement omitted."""
from collections import defaultdict
from pathlib import Path

import bpy
import numpy as np

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(root / 'Sekeloa-Service-HP.blend'), load_ui=False)
depsgraph = bpy.context.evaluated_depsgraph_get()
source_collections = ('02 | Service HP', '03 | Castrol', '04 | Pangkas rambut', '05 | Utilitas')
batches = defaultdict(lambda: ([], [], [], []))

for collection in source_collections:
    for obj in bpy.data.collections[collection].objects:
        if obj.type not in {'MESH', 'CURVE'} or obj.hide_render or not obj.active_material:
            continue
        material = obj.active_material
        image = next((node.image for node in material.node_tree.nodes
                      if node.type == 'TEX_IMAGE' and node.image), None)
        vertices, faces, colors, uvs = batches[image]
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        offset = len(vertices)
        vertices.extend(obj.matrix_world @ vertex.co for vertex in mesh.vertices)
        faces.extend(tuple(offset + index for index in face.vertices) for face in mesh.polygons)
        if image:
            uvs.extend(tuple(uv.uv) for uv in mesh.uv_layers.active.data)
        else:
            colors.extend([tuple(material.diffuse_color)] * len(mesh.vertices))
        evaluated.to_mesh_clear()

bpy.ops.object.select_all(action='DESELECT')
for index, (image, (vertices, faces, colors, uvs)) in enumerate(batches.items()):
    name = f'Sekeloa-Shops-{index}-Wall' if image else 'Sekeloa-Shops-Matte'
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (1, 1, 1, 1)
    shader.inputs['Roughness'].default_value = 0.87
    if image:
        mesh.uv_layers.new().data.foreach_set('uv', np.asarray(uvs, dtype=np.float32).ravel())
        texture = material.node_tree.nodes.new('ShaderNodeTexImage')
        texture.image = image
        material.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    else:
        attribute = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
        attribute.data.foreach_set('color', np.asarray(colors, dtype=np.float32).ravel())
    mesh.materials.append(material)
    obj.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=str(root / 'public/models/street/du/Sekeloa-Shops.glb'),
    use_selection=True, export_yup=True, export_cameras=False, export_lights=False,
    export_vertex_color='ACTIVE', export_all_vertex_colors=True,
    export_image_format='JPEG', export_jpeg_quality=85, export_format='GLB',
)
