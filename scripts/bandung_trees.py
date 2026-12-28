"""blender -b -t 4 --factory-startup -P scripts/bandung_trees.py [-- preview]
Build editable Angsana meshes and a single RGBA branch texture. The small JSON
export is read synchronously by the game's static batching and collision code.
"""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import json
import sys

import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
LEAVES = ROOT / 'public/textures/bandung-leaves.png'
rng = Random(4251)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene


def branch_texture():
    # Paint once at asset build time. Each card contains a forked branch with
    # pinnate leaves, narrow tips and a slightly lighter sun-facing leaflet half.
    size = 512
    rgba = np.zeros((size, size, 4), dtype=np.float32)

    def stroke(p, q, width, tint, leaf=False):
        d = q - p
        a = np.minimum(p, q) - width
        b = np.maximum(p, q) + width
        x, y = np.clip(a * size, 0, size).astype(int)
        u, v = np.clip(b * size + 1, 0, size).astype(int)
        if u <= x or v <= y:
            return
        sy, sx = np.ogrid[y:v, x:u]
        sx, sy = (sx + .5) / size - p[0], (sy + .5) / size - p[1]
        t = (sx * d[0] + sy * d[1]) / d.dot(d)
        h = (sy * d[0] - sx * d[1]) / (np.linalg.norm(d) * width)
        if leaf:
            h -= .20 * np.sin(pi*t)
            inside = (t > 0) & (t < 1) & (abs(h) < 4*t*(1-t))
            light = np.where(h[inside] > 0, 1.16, .84) + .12*t[inside]
            tint = light[:, None] * tint
        else:
            inside = (t >= -.01) & (t <= 1.01) & (abs(h) < 1-.35*t)
        patch = rgba[y:v, x:u]
        patch[inside, :3] = tint
        patch[inside, 3] = 1

    def along(angle, length):
        return np.array((cos(angle), sin(angle))) * length

    # Irregular perimeter, staggered depths. Leave open sky between the sprays.
    tips = [(.15,.31),(.123,.56),(.18,.74),(.30,.82),(.43,.887),(.62,.885),(.77,.81),
            (.874,.67),(.87,.47),(.81,.27),(.28,.51),(.53,.69),(.69,.54),(.44,.40)]
    root = np.array((.48,.045))
    for j, tip in enumerate(tips):
        end = np.array(tip)
        bend = rng.uniform(-.095,.095)
        prev = root
        for i in range(1, 9):
            t = i/8
            p = root + (end-root)*t + np.array((bend*sin(t*pi), .065*sin(pi*t)))
            stroke(prev, p, .004*(1-.67*t), (.084,.052,.025))
            heading = np.arctan2(*(p-prev)[::-1])
            prev = p
            if i < (3 if j > 8 else 4):
                continue
            for side in (-1, 1):
                a = heading + side*rng.uniform(.48,1.42)
                length = rng.uniform(.085,.156) * (1 if i < 8 else .64)
                q = p + along(a,length)
                q[1] -= .031
                stroke(p,q,.0019,(.089,.092,.021))
                base = np.array(rng.choice([(.107,.235,.042),(.084,.191,.039),
                                            (.20,.32,.06),(.060,.147,.036),(.13,.25,.064)]))
                base *= (.48 + .81*p[1]) * (1 if j < 10 else 1.14)
                for k in range(9):
                    b = p + (q-p)*(.19+.081*k)
                    angle = a + (-1 if k%2 else 1) * rng.uniform(.46,1.19)
                    dest = b + along(angle,rng.uniform(.036,.073))
                    dest[1] -= rng.uniform(0,.033)
                    stroke(b,dest,rng.uniform(.005,.0098),base*rng.uniform(.74,1.35), True)
    # Keep the longest twigs clear of neighbouring mip texels.
    rgba[:9] = rgba[-9:] = rgba[:,:9] = rgba[:,-9:] = 0
    # Colour padding prevents dark outlines on minified cutouts.
    mask = rgba[:,:,3] > 0
    print('Leaf coverage', round(mask.mean(),3))
    for _ in range(4):
        for axis, step in ((0,1),(1,-1),(0,-1),(1,1)):
            fill = np.roll(mask,step,axis) & ~mask
            rgba[fill,:3] = np.roll(rgba[:,:,:3],step,axis)[fill]
            mask |= fill
    image = bpy.data.images.new('Angsana sprays', size, size, alpha=True, float_buffer=True)
    image.pixels.foreach_set(rgba.ravel())
    image.file_format = 'PNG'
    image.filepath_raw = str(LEAVES)
    image.save()
    bpy.data.images.remove(image)
    image = bpy.data.images.load(str(LEAVES))
    image.pack()
    return image


def material(name, color):
    mat = bpy.data.materials.new(name)
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = .85
    return mat


leaf = material('Angsana leaves', (.22,.32,.06))
tex = leaf.node_tree.nodes.new('ShaderNodeTexImage')
tex.image = branch_texture()
shader = leaf.node_tree.nodes.get('Principled BSDF')
leaf.node_tree.links.new(tex.outputs['Color'], shader.inputs['Base Color'])
leaf.node_tree.links.new(tex.outputs['Alpha'], shader.inputs['Alpha'])
bark = material('Angsana bark', (.115,.067,.039))


def model(name, points, faces, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    assert not mesh.validate(), name
    mesh.update()
    uv = mesh.uv_layers.new(name='UVMap')
    for poly in mesh.polygons:
        for index, coord in zip(poly.loop_indices, [(0,0),(1,0),(1,1),(0,1)]):
            uv.data[index].uv = coord
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def cards(name, layout):
    points, faces = [], []
    for angle, radial, height, tilt, width, length in layout:
        radial_axis = Vector((cos(angle),sin(angle),0))
        side = Vector((-sin(angle),cos(angle),0))
        up = Vector((0,0,1))
        origin = radial_axis*radial + up*height
        tip = origin + (radial_axis*sin(tilt) + up*cos(tilt))*length
        tip += side*rng.uniform(-.11,.11)
        idx = len(points)
        # Tilt individual sprays around the branch axis to break straight edges.
        roll = .54*sin(angle*3.26 + height)
        cross = (tip-origin).normalized().cross(side)
        spread = (side*cos(roll)+cross*sin(roll))*width
        points.extend([origin-spread*.41, origin+spread*.41,
                       tip+spread*.50, tip-spread*.50])
        faces.append((idx,idx+1,idx+2,idx+3))
    return model(name,points,faces,leaf)


def trunk():
    points, faces = [], []
    def limb(start, end, radius, tip, n):
        axis = (end-start).normalized()
        x = axis.orthogonal().normalized()
        y = axis.cross(x)
        first = len(points)
        for center, r in [(start,radius),(end,tip)]:
            for j in range(n):
                a = j*tau/n
                points.append(center + (x*cos(a) + y*sin(a))*r)
        for j in range(n):
            i, k = first+j, first+(j+1)%n
            faces.append((i,k,k+n,i+n))
    fork = Vector((.085,.05,.56))
    limb(Vector((0,0,-1.83)),fork,.223,.133,6)
    limb(fork,Vector((-.12,-.12,3.33)),.144,.029,5)
    for j in range(5):
        a = j*2.4
        start = fork + Vector((0,0,j*.205-.16))
        elbow = Vector((.77*cos(a)+.03,.77*sin(a),1.76+.32*sin(2*a)))
        limb(start,elbow,.098,.062,3)
        limb(elbow,Vector((1.66*cos(a+.13),1.66*sin(a+.13),2.42+.42*sin(2*a))),.064,.014,3)
    return model('Angsana fork',points,faces,bark)


# Outside sprays open horizontally, upper ones reach skyward. No solid core.
layout = []
for n, radius, z, angle, w, h in [(7,.20,-.53,.91,1.02,.91),(6,.17,-.37,.56,1.09,1.25),(3,.04,-.31,.26,1.14,1.25)]:
    for i in range(n):
        layout.append((tau*i/n+z*4,radius,z+rng.uniform(-.21,.12),
                       angle+rng.uniform(-.25,.22),w*rng.uniform(.88,1.11),h*rng.uniform(.78,1.08)))
crown = cards('Angsana crown',layout)
spray = cards('Angsana branch',[(0,0,-.5,.14,1,1),(1.74,0,-.44,-.21,.98,.97),
                                 (3.65,-.42,-.22,1.15,.96,.99)])
# Legacy placements pass a diameter. Fit each spray inside that footprint
# at any yaw so its outer corners stay behind curbs and plot boundaries.
for face in spray.data.polygons:
    coords = [spray.data.vertices[i].co for i in face.vertices]
    xy = .5 / max(v.xy.length for v in coords)
    height = .5 / max(abs(v.z) for v in coords)
    for v in coords:
        v.x *= xy
        v.y *= xy
        v.z *= height
spray.data.update()
spray.hide_render = True
spray.hide_set(True)
wood = trunk()
wood.location.z = 1.8
crown.location.z = 4.35
crown.scale = (2.55,2.55,1.68)

# Export Blender's actual mesh coordinates with Y up, independent of object scale.
def export(obj):
    mesh = obj.data
    return [[round(f,4) for v in face.vertices for f in
             (mesh.vertices[v].co.x,mesh.vertices[v].co.z,-mesh.vertices[v].co.y)]
            for face in mesh.polygons]


data = dict(crown=export(crown), spray=export(spray), trunk=export(wood))
path = ROOT / 'src/lab3d/treeMeshes.json'
path.write_text('{\n'+',\n'.join('  "'+key+'": [\n    '+',\n    '.join(json.dumps(f) for f in rows)+'\n  ]'
                            for key,rows in data.items())+'\n}\n')
scene.world = bpy.data.worlds.new('Evening sky')
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.62,.69,.77,1)
bpy.ops.object.light_add(type='SUN', location=(0,0,8))
light = bpy.context.object
light.rotation_euler = (.6,-.7,.2)
light.data.energy = 2.2
light.data.angle = .20
bpy.ops.object.camera_add(location=(4,-13,3.75))
cam = bpy.context.object
cam.rotation_euler = (Vector((0,0,3))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens = 47
scene.camera = cam
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4
scene.cycles.transparent_max_bounces = 24
scene.render.resolution_x = 780
scene.render.resolution_y = 690
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'Standard'
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        space = area.spaces.active
        space.overlay.show_overlays = False
        space.shading.type = 'MATERIAL'
        space.region_3d.view_location = (0,0,3)
        space.region_3d.view_distance = 9
        space.region_3d.view_rotation = cam.rotation_euler.to_quaternion()
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'Bandung-Trees.blend'), compress=True)
if 'preview' in sys.argv:
    scene.render.filepath = str(ROOT / 'Bandung-Trees.png')
    bpy.ops.render.render(write_still=True)
