"""Generate the north frontage of Teuku Umar in Blender. Dimensions in metres."""
from pathlib import Path
from math import pi
import bpy

root = Path.cwd()
bpy.ops.wm.read_factory_settings(use_empty=True)
materials = {}
font = bpy.data.fonts.load('C:/Windows/Fonts/arialbd.ttf') if Path('C:/Windows/Fonts/arialbd.ttf').exists() else None


def finish(obj, color):
    if color not in materials:
        mat = bpy.data.materials.new(color)
        mat.diffuse_color = [pow(n / 255, 2.2) for n in bytes.fromhex(color)] + [1]
        mat.use_nodes = True
        mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = mat.diffuse_color
        materials[color] = mat
    obj.data.materials.append(materials[color])


def box(x, y, z, w, d, h, color):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x - 10.05, y, z))
    obj = bpy.context.object
    obj.scale = w, d, h
    finish(obj, color)


def sign(x, y, z, w, h, label, color):
    bpy.ops.object.text_add(location=(x - 10.05, y, z), rotation=(pi / 2, 0, 0))
    obj = bpy.context.object
    obj.name = label
    if font:
        obj.data.font = font
    obj.data.align_x = obj.data.align_y = 'CENTER'
    obj.data.body = label
    obj.data.resolution_u = 3
    bpy.context.view_layer.update()
    obj.scale = w / obj.dimensions.x, h / obj.dimensions.y, 1
    finish(obj, color)
    bpy.ops.object.convert(target='MESH')


ivory, red, charcoal = 'efe4ca', 'bd2027', '262629'
box(10.05, 2.9, .035, 20.1, 5.8, .16, 'ada699')
for i, (left, right, height, wall) in enumerate([
    (0, 6.4, 5.5, 'ae895f'), (6.4, 11.2, 6.7, 'bbbab1'),
    (11.2, 14.65, 5.9, '964443'), (14.65, 20.1, 4.75, '977964')
]):
    x, w = (left + right) / 2, right - left
    box(x, 3.55, height / 2, w, 4.5, height, wall)
    box(x, 3.1, height, w, 5.4, .18, '534840')
    for k in range(12):
        box(left + w * (k + .5) / 12, 3.1, height + .11, .055, 5.38, .075, '857c70')
    for side in [left + .085, right - .085]:
        box(side, .63, 1.9, .17, .39, 3.8, ivory)
    box(x, 1.2, 1.63, w - .15, .22, 3.1, charcoal)
    for k in range(4):
        mid = left + .16 + (w - .32) * (k + .5) / 4
        box(mid, 1.045, 1.57, (w - .32) / 4 - .06, .055, 2.67, '233138' if k % 3 else '324245')
        box(mid, 1, 1.4, (w - .32) / 4 - .06, .04, .085, red if not i else '98968b')
        if k in [0, 3]:
            box(mid, .99, 1.95, .34, .03, .46, 'dbc38d')
            box(mid, .97, 2.09, .34, .03, .1, red)
    box(x, .78, 3, w, 1.54, .15, charcoal)
    box(x, .7, 2.91, w * .7, .08, .04, 'fff9d7')
    if i in [1, 2]:
        box(x, 1.23, height - .83, w - .25, .16, 1.13, '454c51')
        for k in range(5):
            box(x + (k - 2) * w / 5, 1.12, height - .83, .065, .08, 1.13, 'e1daca')
    if not i:
        for k in range(43):
            box(.08 + k * .147, .42, 4.2, .11, .54, 2.18, '946f50')
        box(x, .24, 4.14, w, .28, 1.2, ivory)
        box(x, .085, 4.24, w, .065, .82, red)
        box(x, .085, 3.73, w, .065, .11, 'f38321')
        sign(x, .04, 4.25, 3.35, .5, 'CIRCLE K', ivory)
    elif i == 1:
        box(x, .24, 3.95, w, .36, 1.34, ivory)
        sign(x, .042, 4.14, 4.2, .26, 'COPY SERVICE CENTER', '33475f')
        sign(x, .042, 3.7, 3.08, .16, 'PRINT  /  SCAN  /  JILID', '703332')
    elif i == 2:
        box(x, .24, 3.85, w, .34, 1.23, '921627')
        sign(x, .045, 3.9, w - .24, .235, 'ROTI BAKAR Pujo', ivory)
    else:
        box(x, .24, 3.53, w, .34, .94, 'af3226')
        sign(x, .04, 3.66, w - .26, .24, 'ABREL PHOTOCOPY', ivory)
        sign(x, .04, 3.29, w - .64, .13, 'ATK   PRINT   LAMINATING', 'ffcf48')
        box(x, .82, .59, 3.5, .63, .93, '40545a')
        for k in range(4):
            box(x, .49, .18 + k * .28, 3.52, .1, .044, 'ddd6c9')
    if i in [1, 3]:
        for k in range(3):
            mid = left + (k + .5) * w / 3
            box(mid, .35, 4.94 if i == 1 else 4.38, w / 3 - .08, .4, .55, ivory)
            sign(mid, .14, 4.94 if i == 1 else 4.38, .84, .23, 'Canon', red)

bpy.ops.object.select_all(action='SELECT')
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(root / 'Teuku-Umar-Corner.blend'))
bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=str(root / 'public/models/street/du/Teuku-Umar-Corner.glb'),
                          export_format='GLB', export_cameras=False, export_lights=False)
