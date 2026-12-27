"""Run from repository root using blender -b --factory-startup -P scripts/export-du-retail.py."""
from math import pi
from pathlib import Path

import bpy

root = Path.cwd()
output = root / "public/models/street/du"


def paint(obj, color):
    mat = bpy.data.materials.get(color)
    if mat is None:
        mat = bpy.data.materials.new(color)
        mat.diffuse_color = [pow(n / 255, 2.2) for n in bytes.fromhex(color)] + [1]
    obj.data.materials.append(mat)


def panel(x, y, z, w, d, h, color):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
    obj = bpy.context.object
    obj.scale = w, d, h
    paint(obj, color)


def text(label, x, y, z, width, height, color):
    bpy.ops.object.text_add(location=(x, y, z), rotation=(pi / 2, 0, 0))
    obj = bpy.context.object
    obj.data.body = label
    obj.data.align_x = obj.data.align_y = 'CENTER'
    obj.data.resolution_u = 3
    obj.data.extrude = .015
    if Path('C:/Windows/Fonts/arialbd.ttf').exists():
        obj.data.font = bpy.data.fonts.load('C:/Windows/Fonts/arialbd.ttf', check_existing=True)
    bpy.context.view_layer.update()
    obj.scale = width / obj.dimensions.x, height / obj.dimensions.y, .35
    paint(obj, color)
    bpy.ops.object.convert(target='MESH')


def export(name):
    for mat in bpy.data.materials:
        if mat.name.startswith('DU ') or len(mat.name) == 6 and all(c in '0123456789abcdef' for c in mat.name):
            color = mat.diffuse_color[:]
            mat.use_nodes = True
            mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = color
    bpy.ops.export_scene.gltf(filepath=str(output / (name + '.glb')), export_format="GLB",
                              use_visible=True, export_cameras=False, export_lights=False)


name = 'Sampono-Perfumery-DU'
bpy.ops.wm.open_mainfile(filepath=str(root / (name + '.blend')))
objects = bpy.data.objects
for key in ['Botol parfum', 'Tutup botol', 'SP', 'Perfect Smelling']:
    objects[key].location.z += .96
for key in ['Grafis 535dd9f0', 'box.235']:
    bpy.data.objects.remove(objects[key], do_unlink=True)
panel(0, -.65, 3.32, 5.46, .24, .54, '242426')
text('#BERSAMASAMPONO', -1.31, -.79, 3.32, 2.61, .30, 'e13b43')
text('WANGIKAN HARIMU', 1.37, -.79, 3.32, 2.46, .30, 'fff6e9')
text('SAMPONO', -1.01, -.68, 4.19, 3.2, .34, 'faf9ed')
text('perfumery', 1.65, -.68, 4.17, 1.88, .32, 'dc313b')
text('Perfect Smelling', 0, -.68, 3.82, 2.14, .18, 'eee5d8')
for x in [-1.88, .96]:
    panel(x, 1.28, 2.87, 1.22, .13, .05, 'fff9da')
export(name)

name = 'Indomaret-Gang-Cabang-DU'
bpy.ops.wm.open_mainfile(filepath=str(root / (name + '.blend')))
# Let the existing shelves show behind the four glass panels.
for index in [92, 96, 100, 104]:
    obj = bpy.data.objects[f'box.{index:03}']
    mat = obj.data.materials[0]
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (.042, .083, .092, 1)
    shader.inputs['Alpha'].default_value = .32
    mat.surface_render_method = 'BLENDED'
for x in [-3.5, -.95, 1.72]:
    for y in [.54, 1.8, 3.06]:
        panel(x, y, 3.23, 1.98, .095, .045, 'f5ffea')
for i, x in enumerate([-4.28, -3.49, -2.7, -1.52, -.53, .95, 1.74, 2.53]):
    z = 1.98 if i in [3, 4] else 1.86
    panel(x, -.032, z, .694, .012, .52, 'f5ead5')
    panel(x, -.044, z + .15, .69, .01, .2, 'b62235' if i % 2 else '194882')
    text('PROMO' if i not in [3, 4] else 'BUKA', x, -.055, z + .15, .48, .106, 'fffdf0')
    for j, color in enumerate(['eab846', 'd75330', '426ea5']):
        panel(x + (j - 1) * .2, -.047, z - .105, .138, .012, .19, color)
for x in [-4.28, -1.08, 2.15]:
    panel(x, -.53, 5.09, .045, 1.02, .045, '555151')
    panel(x, -1.04, 5.06, 1.16, .13, .12, 'dbd6c5')
export(name)
