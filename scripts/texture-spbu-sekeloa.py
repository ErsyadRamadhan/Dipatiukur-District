"""Run Blender -b SPBU-Sekeloa.blend -P scripts/texture-spbu-sekeloa.py.
Repack the shared Poly Haven concrete channels for UV-mapped station surfaces.
Review the results in node_modules/.cache/sekeloa before replacing the assets.
"""
from pathlib import Path
import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'node_modules/.cache/sekeloa'
CACHE.mkdir(exist_ok=True, parents=True)
scene = bpy.context.scene
bpy.context.preferences.filepaths.save_version = 0


def channels(name):
    img = bpy.data.images.load(str(ROOT / 'public/textures' / name))
    img.alpha_mode = 'CHANNEL_PACKED'
    img.colorspace_settings.name = 'Non-Color'
    rgba = np.empty((img.size[1], img.size[0], 4), dtype=np.float32)
    img.pixels.foreach_get(rgba.ravel())
    bpy.data.images.remove(img)
    return rgba


def pack(name, rgb, color=False):
    h, w, _ = rgb.shape
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=color)
    if not color:
        img.colorspace_settings.name = 'Non-Color'
    data = np.ones((h, w, 4), dtype=np.float32)
    data[:, :, :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(data.ravel())
    img.file_format = 'JPEG' if color else 'PNG'
    img.filepath_raw = str(CACHE / (name + ('.jpg' if color else '.png')))
    img.save()
    path = img.filepath_raw
    bpy.data.images.remove(img)
    img = bpy.data.images.load(path)
    if not color:
        img.colorspace_settings.name = 'Non-Color'
    img.pack()
    return img


surface = channels('dago-surface.png')
paint = channels('dago-plaster.png')
xy = (surface[:, :, :2] - .5) * 1.35
nz = np.sqrt(np.maximum(0, .25 - np.sum(xy * xy, axis=2)))
normal = pack('Sekeloa-Normal', np.dstack((xy + .5, nz + .5)))
rough = paint[:, :, 3].reshape(256, 2, 256, 2).mean(axis=(1, 3))
orm = pack('Sekeloa-ORM', np.dstack((surface[:, :, 3], .81 + 2.3 * (rough - .773),
                                      np.zeros_like(rough))))
# 0.5 represents the original paint. Mix two scales of the real concrete,
# with a darker splash zone at ground level and restrained runoff at the cap.
y, x = np.indices(paint.shape[:2])
v = (y + .5) / len(paint)
grain = surface[(y * 2) % 256, (x * 2) % 256, 2] - .5
weather = paint[:, :, 1] - .5
streak = sum(np.roll(weather, i, axis=0) for i in range(-16, 17)) / 33
base = np.exp(-v * 9) * np.clip(.60 + 3.5 * streak + weather, .18, .85)
cap = np.exp((v - 1) * 17) * np.clip(.30 + 3 * streak, .05, .58)
detail = (paint[:, :, :3] - .5) * 1.85 + grain[:, :, None] * .88
concrete = .67 + detail
walls = pack('Sekeloa-Plaster', concrete * (1 - base - cap)[:, :, None], True)
# The apron uses a repeatable slab without the wall's vertical shading.
edge = np.minimum.reduce([x, y, 511-x, 511-y])
joint = 1 - .48 * np.exp(-edge * .88)
apron = pack('Sekeloa-Apron', (.26 + .42 * detail) * joint[:, :, None], True)


def finish(name, albedo):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()

    def node(kind, x, y):
        n = nodes.new(kind)
        n.location = (x, y)
        return n

    def texture(img, y):
        n = node('ShaderNodeTexImage', -820, y)
        n.image = img
        return n.outputs['Color']

    bsdf = node('ShaderNodeBsdfPrincipled', 0, 300)
    links.new(bsdf.outputs[0], node('ShaderNodeOutputMaterial', 320, 300).inputs[0])
    links.new(texture(albedo, 550), bsdf.inputs['Base Color'])
    nm = node('ShaderNodeNormalMap', -380, -360)
    links.new(texture(normal, -360), nm.inputs['Color'])
    links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    split = node('ShaderNodeSeparateColor', -420, 100)
    links.new(texture(orm, 100), split.inputs[0])
    links.new(split.outputs[1], bsdf.inputs['Roughness'])
    links.new(split.outputs[2], bsdf.inputs['Metallic'])
    output = bpy.data.node_groups.get('glTF Material Output')
    if not output:
        output = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        output.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    ao = node('ShaderNodeGroup', -180, -175)
    ao.node_tree = output
    links.new(split.outputs[0], ao.inputs['Occlusion'])
    return mat


# Older DU files stored the actual palette in the viewport color only.
# The Blender 5.2 exporter reads Principled instead.
for mat in bpy.data.materials:
    if mat.name.startswith('DU '):
        mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = mat.diffuse_color

plaster = finish('Sekeloa plaster', walls)
slab = finish('Sekeloa concrete', apron)
# The original boxes share mesh data with fascia, sign letters and pumps.
# Select the structural pieces only. World metres set the horizontal pitch.
selected = 0
for obj in scene.objects:
    if obj.type != 'MESH' or not obj.name.startswith('box') or not obj.active_material:
        continue
    w, d, h = obj.dimensions
    src = obj.active_material.name
    floor = src in ('DU 898987', slab.name) and d > 30
    if not (floor or src in ('DU c2bdb2', plaster.name)
            or (src == 'DU eeede6' and h > 4 and min(w, d) > .6)):
        continue
    if obj.data.users > 1:
        obj.data = obj.data.copy()
    mesh = obj.data
    obj.active_material = slab if floor else plaster
    uv = mesh.uv_layers.active or mesh.uv_layers.new()
    for face in mesh.polygons:
        for i in face.loop_indices:
            local = mesh.vertices[mesh.loops[i].vertex_index].co
            p = obj.matrix_world @ local
            if abs(face.normal.z) > .5:
                coords = (p.x / 3.6, p.y / 3.6) if floor else (p.x / 4, .55 + local.y * .2)
            else:
                across = p.y if abs(face.normal.x) > .5 else p.x
                coords = (across / (4.3 if h < 4 else 5.6), .5 + local.z * .99)
            uv.data[i].uv = coords
    selected += 1
assert selected == 13, selected

bpy.ops.export_scene.gltf(filepath=str(CACHE / 'SPBU-Sekeloa.glb'), export_format='GLB',
                          export_texcoords=True, export_animations=False, export_cameras=False)
bpy.ops.wm.save_as_mainfile(filepath=str(CACHE / 'SPBU-Sekeloa.blend'), compress=True, copy=True)
