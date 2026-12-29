"""Build Forklik in metres. The game supplies the existing exterior and floor slab."""
import math
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.fps = 30
materials = {}


def collection(name):
    group = bpy.data.collections.new(name)
    scene.collection.children.link(group)
    return group


def material(name, rgb, metal=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    node = mat.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value = mat.diffuse_color
    node.inputs['Roughness'].default_value = .42 if metal else .76
    node.inputs['Metallic'].default_value = metal
    materials[name] = mat
    return name


chalk = material('Plester hangat', (.76,.74,.66))
oak = material('Kayu jati', (.29,.13,.052))
stone = material('Teraso', (.48,.47,.42))
ink = material('Baja grafit', (.041,.051,.054), .55)
inox = material('Aluminium', (.46,.51,.52), .7)
white = material('Keramik', (.89,.88,.81))
felt = material('Laken hijau', (.023,.23,.15))
gold = material('Kuning Forklik', (.98,.65,.015))
red = material('Merah bata', (.61,.064,.033))
blue = material('Biru', (.03,.12,.53))


def finish(name, mat):
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(materials[mat])
    for parent in list(obj.users_collection):
        parent.objects.unlink(obj)
    group.objects.link(obj)
    return obj


def box(name, xyz, dims, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz)
    obj = finish(name, mat)
    obj.dimensions = dims
    return obj


def pipe(name, a, b, radius, mat):
    delta = Vector(b) - Vector(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=radius, depth=delta.length,
                                       location=(Vector(a)+Vector(b))*.5)
    obj = finish(name, mat)
    obj.rotation_euler = delta.to_track_quat('Z','Y').to_euler()


def ball(name, xyz, dims, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, location=xyz)
    finish(name, mat).dimensions = dims


def sign(word, x,y,z, size, mat):
    bpy.ops.object.text_add(location=(x,y,z), rotation=(math.pi/2,0,0))
    obj = finish(word, mat)
    obj.data.body = word
    obj.data.size = size
    obj.data.align_x = 'CENTER'
    obj.data.extrude = .004
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target='MESH')


# Bottom of drawing faces the street. X follows frontage, Y goes into the lot.
group = collection('02 | Kasir dan sirkulasi')
interior = [group]
H = 3.72
box('Dinding kasir', (3.9,13.83,H/2), (3.8,.14,H), chalk)
box('Meja kasir', (3.45,10.73,.49), (2.84,.64,.98), oak)
box('Top teraso', (3.45,10.73,1.015), (2.96,.74,.07), stone)
for i in range(23):
    box('Kisi meja', (2.13+i*.12,10.397,.49), (.035,.036,.85), ink)
box('Kaki POS', (3.75,10.72,1.15), (.09,.09,.2), inox)
box('POS', (3.75,10.72,1.38), (.47,.07,.29), ink)
sign('KASIR',3.92,13.74,2.4,.32,ink)
for y0,y1 in [(.18,5.8),(7.15,13.89)]:
    box('Partisi ruang biliar',(5.91,(y0+y1)/2,H/2),(.13,y1-y0,H),chalk)
box('Ambang biliar',(5.91,6.475,3.01),(.13,1.35,1.42),chalk)

group = collection('02 | Wastafel dan WC')
interior.append(group)
for y0,y1 in [(.2,1.9),(2.82,6.45),(8.6,13.9)]:
    box('Partisi sanitasi',(1.96,(y0+y1)/2,1.62),(.12,y1-y0,3.24),chalk)
box('Dinding WC',(1.04,4.69,1.62),(1.84,.13,3.24),chalk)
box('Pintu WC terbuka',(1.55,2.76,1.03),(.82,.055,2.06),oak)
box('Tangki kloset',(.61,3.95,.81),(.45,.21,.59),white)
ball('Kloset',(.61,3.55,.34),(.42,.67,.39),white)
for y in [10.1,11.55]:
    box('Kabinet wastafel',(.54,y,.45),(.61,1.24,.89),oak)
    box('Bibir wastafel',(.56,y,.91),(.67,1.28,.075),white)
    ball('Cekungan',(.58,y,.95),(.41,.65,.027),stone)
    pipe('Kran',(.31,y,.94),(.31,y,1.19),.023,inox)
    pipe('Mulut kran',(.31,y,1.19),(.5,y,1.19),.023,inox)
    box('Cermin',(.23,y,1.63),(.045,1.13,.72),inox)

group = collection('02 | Lift dan tangga')
interior.append(group)
box('Inti lift',(2.99,2.16,1.64),(1.87,3.84,3.28),chalk)
for x in [2.64,3.34]:
    box('Daun lift',(x,4.099,1.075),(.686,.035,2.15),inox)
box('Indikator lift',(2.99,4.104,2.43),(.58,.052,.21),ink)
box('Tombol lift',(3.79,4.107,1.14),(.09,.047,.2),gold)
# Two flights descend to the parking deck; reach the landing from the cashier lobby.
rise = 4.44 / 26
for i in range(13):
    for x,y,top in [(4.52,3.86-i*.243,-4.44+(i+1)*rise),
                    (5.43,.944+i*.243,-2.22+(i+1)*rise)]:
        box('Anak tangga',(x,y,top-.077),(.88,.25,.154),stone)
box('Bordes',(4.975,.59,-2.30),(1.79,.48,.16),stone)
for x,z0,z1 in [(4.08,-3.36,-1.16),(5.87,.96,-1.16)]:
    pipe('Pegangan tangga',(x,3.91,z0),(x,.89,z1),.031,inox)
    for t in (0,.5,1):
        y=3.91-3.02*t
        z=z0+(z1-z0)*t
        pipe('Tiang pegangan',(x,y,z-.94),(x,y,z),.02,ink)

group = collection('02 | Ruang biliar')
interior.append(group)
for y in (4.8,10.65):
    x=9.12
    for dx in (-.55,.55):
        for dy in (-.99,.99):
            box('Kaki meja',(x+dx,y+dy,.36),(.17,.17,.72),ink)
    box('Meja biliar',(x,y,.735),(1.56,2.83,.18),oak)
    box('Laken',(x,y,.834),(1.41,2.66,.025),felt)
    for dx in (-.75,.75):
        box('Bantalan panjang',(x+dx,y,.853),(.09,2.76,.07),oak)
    for dy in (-1.37,1.37):
        box('Bantalan pendek',(x,y+dy,.853),(1.42,.08,.07),oak)
    for dx in (-.68,.68):
        for dy in (-1.30,0,1.30):
            pipe('Lubang bola',(x+dx,y+dy,.847),(x+dx,y+dy,.869),.064,ink)
    # The game owns all ten balls so spectators see the same live rack.
    for dy in (-.63,.63):
        pipe('Suspensi lampu',(x,y+dy,2.42),(x,y+dy,4.12),.012,ink)
    box('Lampu meja',(x,y,2.41),(.22,1.75,.1),ink)
    box('Diffuser',(x,y,2.35),(.18,1.66,.02),white)
for y in (4.7,10.45):
    box('Dudukan bangku',(12.78,y,.42),(.54,2.1,.18),oak)
    for dy in (-.75,.75):
        box('Penyangga',(12.78,y+dy,.17),(.42,.09,.34),ink)
box('Rak stik',(10.88,13.71,1.03),(1.29,.15,1.49),oak)
for i in range(6):
    x=10.42+i*.18
    pipe('Stik',(x,13.57,.41),(x,13.54,1.87),.016,stone)

# Architectural context stays editable and can be toggled for plan inspection.
group = collection('Selubung dan parkir | referensi')
glass = material('Kaca fasad',(.22,.42,.44))
gm = materials[glass]
gm.diffuse_color=(.22,.42,.44,.22)
gm.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.22
for x in (.28,6.8,13.29):
    for y in (.30,13.87):
        box('Kolom parkir',(x,y,-2.25),(.42,.42,4.5),chalk)
box('Pelataran',(6.8,4.85,-4.58),(17,20,.16),stone)
shell=group
group=collection('02 | Pelat dan tepi denah')
for x0,x1,y0,y1 in [(0,4.04,0,14.2),(5.91,13.6,0,14.2),(4.04,5.91,4.03,14.2),(4.04,5.91,0,.31)]:
    box('Pelat lantai',((x0+x1)/2,(y0+y1)/2,-.11),(x1-x0,y1-y0,.22),stone)
for x in (.06,13.54):
    box('Tepi lantai',(x,7.1,.09),(.12,14.18,.18),ink)
for y in (.06,14.14):
    box('Tepi lantai',(6.8,y,.09),(13.38,.12,.18),ink)
group=shell
sign('Forklik',6.8,-4.47,-3.36,1.15,gold)
box('Plint papan nama',(6.8,-4.39,-4.05),(6.8,.65,.9),stone)
for level in (0,4.55,9.1):
    box('Kaca depan',(6.8,.01,level+2.11),(13.58,.055,4.21),glass)
    box('Kaca samping',(13.58,7.1,level+2.11),(.055,14.16,4.21),glass)
    box('Lis lantai',(6.8,7.1,level+4.38),(13.8,14.36,.24),ink)
    for i in range(11):
        box('Mullion',(i*1.35+.05,-.024,level+2.11),(.055,.085,4.22),inox)
    for i in range(14):
        box('Sirip samping',(13.61,.4+i,level+2.11),(.19,.045,4.22),inox)
scene.cursor.location=(6.8,7.1,0)
# Open in top view with the exterior hidden so the submitted plan reads immediately.
group.hide_viewport=True
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.region_3d.view_rotation=(1,0,0,0)
        space.region_3d.view_distance=23
        space.region_3d.view_location=(6.8,7.1,0)
        space.region_3d.view_perspective='ORTHO'
        space.shading.color_type='MATERIAL'
bpy.ops.object.select_all(action='DESELECT')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Forklik-L2.blend'))

# Batch by finish only for the game export.
objects=[obj for section in interior for obj in section.objects]
runtime=[]
for mat in materials.values():
    batch=[obj for obj in objects if obj.name in bpy.data.objects and obj.data.materials[0]==mat]
    if not batch:
        continue
    bpy.ops.object.select_all(action='DESELECT')
    for obj in batch:
        obj.select_set(True)
    bpy.context.view_layer.objects.active=batch[0]
    objects=[obj for obj in objects if obj not in batch]
    bpy.ops.object.join()
    bpy.context.object.name='Forklik L2 - '+mat.name
    runtime.append(bpy.context.object)
bpy.ops.object.select_all(action='DESELECT')
for obj in runtime:
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models/street/du/Forklik-L2.glb'),
                          use_selection=True, export_animations=False, export_yup=True)
