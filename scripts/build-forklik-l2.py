"""Build Forklik in metres. The game supplies the existing exterior and floor slab."""
import json
import math
import sys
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
    # Approximate the bounce from the overhead panels without a light per table.
    node.inputs['Emission Color'].default_value = mat.diffuse_color
    node.inputs['Emission Strength'].default_value = .26 if not metal else .15
    materials[name] = mat
    return name


chalk = material('Plester hangat', (.76,.74,.66))
oak = material('Kayu jati', (.29,.13,.052))
stone = material('Teraso', (.48,.47,.42))
ink = material('Baja grafit', (.041,.051,.054), .55)
inox = material('Aluminium', (.46,.51,.52), .7)
white = material('Keramik', (.89,.88,.81))
felt = material('Laken turnamen', (.035,.29,.68))
wine = material('Laken merah', (.51,.02,.078))
steel = material('Rangka hitam', (.014,.019,.027))
leather = material('Kulit karamel', (.32,.117,.064))
light = material('Panel LED', (.92,.97,1))
led = materials[light].node_tree.nodes.get('Principled BSDF')
led.inputs['Emission Color'].default_value = (.99,.956,.905,1)
led.inputs['Emission Strength'].default_value = 2
layout = json.loads((ROOT / 'src/lab3d/forklikLayout.json').read_text())
def padded(name, xyz, dims, mat, radius=.035):
    obj = box(name, xyz, dims, mat)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bevel = obj.modifiers.new('Tepi', 'BEVEL')
    bevel.width = radius
    bevel.segments = 2
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    return obj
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


# Coordinates are (frontage, depth into the site, height). In the game the
# first two axes become local Z and X. Keep the lift shaft open through slabs.
slate = material('Batu andesit',(.105,.125,.128))
teak = material('Jati muda',(.47,.248,.109))
grout = material('Nat batu',(.166,.176,.163))
tile = material('Ubin gading',(.57,.564,.486))
mirror = material('Cermin asap',(.29,.405,.43),.45)
edge = material('Garis kuningan',(.67,.407,.147),.46)
jade = material('Daun',(.062,.214,.089))
warm = material('Cahaya ambien',(.94,.631,.303))
materials[warm].node_tree.nodes.get('Principled BSDF').inputs['Emission Strength'].default_value=1.4

# Generate repeated cladding in one mesh so it stays cheap to edit and export.
def blocks(name, parts, mat):
    vertices,faces=[],[]
    for (x,y,z),(w,d,h) in parts:
        b=len(vertices)
        for k in (-1,1):
            for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]:
                vertices.append((x+i*w/2,y+j*d/2,z+k*h/2))
        for face in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
            faces.append(tuple(b+v for v in face))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    mesh.materials.append(materials[mat])
    group.objects.link(obj)

def planter(x,y,h):
    bpy.ops.mesh.primitive_cone_add(vertices=16,radius1=.125,radius2=.167,depth=.28,location=(x,y,h+.14))
    finish('Pot batu',slate)
    for i in range(9):
        a=math.tau*i/9
        tip=Vector((.26*math.cos(a),.26*math.sin(a),.20+.16*(i%3)))
        ball('Daun sirih',Vector((x,y,h+.26))+tip*.5,(.086,.04,tip.length),jade)
        bpy.context.object.rotation_euler=tip.to_track_quat('Z','Y').to_euler()

H=3.78
cashier = collection('02 | Kasir')
group=cashier
box('Meja kasir',(3.45,10.73,.49),(2.84,.64,.98),slate)
padded('Top teraso',(3.45,10.73,1.015),(2.96,.74,.07),stone,.018)
blocks('Bilah jati meja',[((2.10+i*.096,10.392,.504),(.068,.049,.855)) for i in range(29)],oak)
box('Pijar bawah meja',(3.45,10.395,.083),(2.75,.018,.018),warm)
box('Lis meja',(3.45,10.37,.942),(2.86,.026,.018),edge)
box('Dudukan monitor',(3.76,10.73,1.07),(.32,.22,.03),ink)
box('Kaki POS',(3.76,10.73,1.21),(.068,.067,.26),inox)
padded('POS',(3.76,10.73,1.36),(.485,.069,.293),ink,.019)
box('Layar POS',(3.76,10.766,1.36),(.449,.009,.252),mirror)
sign('FORKLIK',3.76,10.691,1.338,.058,white)
padded('Mesin struk',(3.23,10.65,1.116),(.187,.198,.13),ink,.018)
box('Struk',(3.23,10.655,1.214),(.108,.008,.093),white).rotation_euler.x=-.32
box('Papan ketik',(3.78,10.963,1.066),(.443,.147,.025),ink)
box('Alas nomor',(2.65,10.63,1.061),(.242,.117,.019),edge)
box('Papan jumlah meja',(2.65,10.643,1.173),(.205,.012,.222),steel)
sign('01 - 04',2.65,10.631,1.145,.043,white)
box('Panel utama kasir',(3.53,13.618,1.916),(2.18,.064,1.84),slate)
for h in (1.02,2.81):
    box('Garis tepi',(3.53,13.58,h),(2.14,.031,.027),edge)
sign('FORKLIK',3.53,13.57,2.154,.335,warm)
sign('K A S I R',3.53,13.57,1.685,.162,white)
sign('B I L L I A R D     /     0 2',3.53,13.57,1.362,.071,white)
for bx in (2.31,4.68):
    pipe('Kabel lampu',(bx,10.75,2.57),(bx,10.75,3.66),.009,steel)
    bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=.182,radius2=.061,depth=.174,location=(bx,10.75,2.506))
    finish('Kap kuningan',edge)
    ball('Lampu gantung',(bx,10.75,2.415),(.236,.236,.049),light)
planter(4.573,10.71,1.055)

upper=collection('03–04 | Bangku tunggu')
group=upper
padded('Bangku lobi',(3.54,13.28,.427),(2.52,.623,.168),leather)
padded('Sandaran lobi',(3.54,13.527,.787),(2.52,.162,.636),leather)
for bx in (2.46,4.62):
    box('Kaki bangku',(bx,13.27,.20),(.1,.47,.38),ink)
box('Bingkai',(3.55,13.644,2.054),(2.24,.043,1.31),edge)
box('Papan klub',(3.55,13.61,2.054),(2.165,.033,1.239),steel)
sign('FORKLIK',3.55,13.58,2.053,.307,white)
sign('B I L L I A R D',3.55,13.58,1.746,.122,warm)
planter(5.25,13.28,0)
upper.hide_viewport=True

group=collection('Bersama | Lobi dan partisi')
interior=[group]
box('Dinding belakang',(3.92,13.90,H/2),(3.99,.17,H),chalk)
box('Bayang kisi',(3.91,13.78,H/2),(3.82,.068,H),ink)
blocks('Kisi dinding',[((2.09+i*.086,13.728,H/2),(.06,.08,H-.09)) for i in range(43)],teak)
box('Plint lobi',(3.91,13.678,.104),(3.82,.055,.187),slate)
box('Lampu dinding',(3.91,13.668,3.47),(3.82,.055,.045),warm)
# Large terrazzo tiles and a recessed ceiling with an opening over the car.
box('Nat lantai luar',(5.012,7.084,.003),(1.836,13.75,.006),grout)
box('Nat lantai dalam',(2.126,9.098,.003),(3.984,9.884,.006),grout)
box('Nat ruang cuci',(1.018,2.156,.003),(1.77,4,.006),grout)
for name,x0,y0,w,d,n,m in [('Sirkulasi',4.092,.209,1.835,13.75,3,22),
    ('Lobi',.135,4.156,3.958,9.884,6,16),('Toilet',.135,.156,1.77,4,3,7)]:
    blocks('Teraso '+name,[((x0+(i+.5)*w/n,y0+(j+.5)*d/m,.008),(w/n-.006,d/m-.006,.007))
        for i in range(n) for j in range(m)],tile)
# The lobby remains visible through black framed glass next to the opening.
clear = material('Partisi kaca', (.24,.32,.34))
partition = materials[clear]
partition.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value = .19
partition.surface_render_method = 'BLENDED'
for a,b in [(.18,3.45),(7.15,9.45)]:
    box('Dinding ruang biliar',(5.91,(a+b)/2,H/2),(.13,b-a,H),chalk)
for a,b in [(3.45,5.8),(9.45,13.97)]:
    count = round((b-a)/1.12)
    box('Kaca lobi',(5.91,(a+b)/2,1.55),(.026,b-a,3.1),clear)
    for i in range(count+1):
        box('Kusen',(5.91,a+(b-a)*i/count,1.55),(.10,.054,3.1),steel)
    for h in (.08,2.43,3.08):
        box('Ambang kaca',(5.91,(a+b)/2,h),(.091,b-a,.082),steel)
box('Ambang biliar',(5.91,6.475,2.76),(.13,1.35,.66),chalk)
box('Atas partisi',(5.91,7.09,3.49),(.16,13.9,.78),chalk)
box('Pintu terbuka',(6.53,5.8,1.22),(1.21,.04,2.42),clear)
for h in (.06,2.4):
    box('Pintu atas bawah',(6.53,5.8,h),(1.23,.068,.068),steel)
for x in (5.94,7.12):
    box('Pintu tepi',(x,5.80,1.22),(.065,.068,2.43),steel)
pipe('Handle',(6.99,5.88,.84),(6.99,5.88,1.49),.016,inox)
# Frosted round decals on the entrance glass and the open leaf.
for x,y,normal in [(5.935,5.21,(1,0,0)), (6.52,5.774,(0,-1,0))]:
    center=Vector((x,y,1.37))
    bpy.ops.mesh.primitive_torus_add(major_radius=.167, minor_radius=.065, major_segments=32,
        minor_segments=6, location=center)
    ring=finish('Lingkar kaca buram',white)
    ring.rotation_euler=Vector(normal).to_track_quat('Z','Y').to_euler()
    ring.scale.z=.014
sign('FORKLIK   /   BILLIARD',6.52,5.772,1.027,.051,white)

group=collection('Bersama | Wastafel dan WC')
interior.append(group)
# Offset entries separate the toilet from the open wash alcove and the shaft.
for y0,y1 in [(.16,6.40),(8.64,13.94)]:
    box('Partisi sanitasi',(1.96,(y0+y1)/2,H/2),(.12,y1-y0,H),chalk)
    box('Plint batu',(2.029,(y0+y1)/2,.115),(.038,y1-y0,.214),slate)
    box('Rel kayu',(2.032,(y0+y1)/2,1.12),(.041,y1-y0,.059),teak)
    blocks('Panel andesit',[((2.026,y0+(i+.5)*(y1-y0)/9,.638),(.015,(y1-y0)/9-.012,.868))
        for i in range(9)],grout)
for x in (.267,1.722):
    box('Kusen WC',(x,4.69,1.15),(.35,.153,2.3),chalk)
box('Ambang WC',(1.0,4.69,3.02),(1.86,.153,1.52),chalk)
for x in (.435,1.55):
    box('Lis pintu WC',(x,4.69,1.119),(.063,.193,2.236),ink)
box('Ambang atas WC',(.995,4.69,2.237),(1.184,.193,.072),ink)
box('Daun WC terbuka',(1.475,4.131,1.119),(.063,1.054,2.186),oak)
pipe('Handel WC',(1.411,3.68,.941),(1.411,3.87,.941),.022,edge)
box('Batas privasi',(.99,.164,H/2),(1.84,.10,H),chalk)
box('Tangki kloset',(.934,.397,.804),(.506,.221,.583),white)
ball('Kloset',(.934,.789,.34),(.451,.722,.431),white)
padded('Dudukan',(.934,.782,.543),(.464,.693,.071),white,.03)
for word,bx,by,bz,size in [('WC',1.,4.782,2.489,.245),('WASTAFEL',7.52,2.049,2.469,.157)]:
    if word=='WC':
        sign(word,bx,by,bz,size,steel)
        bpy.context.object.rotation_euler.z=math.pi
    else:
        box('Ambang cuci',(1.96,bx,3.018),(.13,2.24,1.524),slate)
        sign(word,by,bx,bz,size,warm)
        bpy.context.object.rotation_euler.z=math.pi/2
for y in (6.41,8.64):
    box('Bingkai bukaan',(1.96,y,1.15),(.192,.07,2.29),oak)
# Recessed wash counter with tile joints, inset oval bowls and backlit mirrors.
box('Nat dinding',(.19,9.35,1.83),(.063,9.1,3.64),grout)
blocks('Keramik dinding',[((.231,4.81+(j+.5)*.502,.17+i*.31),(.028,.496,.304))
    for j in range(18) for i in range(11)],tile)
box('Kabinet gantung',(.537,10.85,.565),(.552,2.993,.55),oak)
box('Lampu kabinet',(.743,10.85,.284),(.037,2.908,.028),warm)
for i in range(5):
    box('Panel kabinet',(.82,9.68+i*.585,.572),(.028,.573,.486),teak)
    box('Tarikan kabinet',(.842,9.68+i*.585,.726),(.021,.24,.021),ink)
padded('Batu wastafel',(.569,10.85,.879),(.683,3.125,.101),stone,.018)
for y in [10.14,11.56]:
    ball('Cekungan porselen',(.597,y,.938),(.448,.694,.035),chalk)
    bpy.ops.mesh.primitive_torus_add(major_radius=.223,minor_radius=.034,major_segments=28,
        minor_segments=8,location=(.597,y,.95))
    sink=finish('Bibir wastafel',white)
    sink.scale.y=1.54
    pipe('Afvoer',(.597,y,.947),(.597,y,.958),.033,ink)
    pipe('Kran',(.32,y,.926),(.32,y,1.213),.025,inox)
    pipe('Mulut kran',(.32,y,1.21),(.509,y,1.21),.022,inox)
    pipe('Aerator',(.506,y,1.21),(.506,y,1.157),.021,inox)
    padded('Cahaya cermin',(.264,y,1.816),(.039,1.103,1.173),warm,.016)
    padded('Bingkai',(.291,y,1.816),(.032,1.066,1.133),ink,.012)
    padded('Cermin',(.312,y,1.816),(.017,1.019,1.084),mirror,.006)
    box('Pantulan cahaya',(.322,y-.318,1.868),(.004,.017,.631),inox).rotation_euler.x=-.364
    padded('Dispenser sabun',(.435,y+.486,1.018),(.119,.092,.176),white,.016)
    pipe('Pompa sabun',(.435,y+.486,1.115),(.435,y+.486,1.159),.011,ink)
    pipe('Nozzle',(.435,y+.486,1.158),(.515,y+.486,1.158),.008,ink)
planter(.454,12.182,.934)
padded('Tisu lipat',(.344,8.517,1.518),(.164,.412,.335),white,.022)
box('Celah tisu',(.419,8.517,1.407),(.015,.269,.027),steel)
box('Tisu',(.405,8.517,1.331),(.007,.189,.105),white)
# The cabin, buttons and sliding doors are moving parts built by Three.js.
liftRef=collection('01–04 | Inti lift (referensi)')
group=liftRef
for level,base in enumerate(layout['levels'],1):
    y=base-layout['levels'][1]
    for side in (-1,1):
        box('Daun lift '+str(level),(2.99+side*.301,4.105,y+1.125),(.60,.058,2.25),inox)
        box('Dinding shaft',(2.99+side*.98,3.172,y+2.181),(.098,1.973,4.361),slate)
        box('Sisi pintu',(2.99+side*.814,4.117,y+1.143),(.406,.093,2.286),chalk)
    box('Kepala lift',(2.99,4.108,y+2.951),(2.038,.107,1.364),slate)
    sign('LIFT   /   0'+str(level),2.99,4.172,y+2.485,.195,gold)
    bpy.context.object.rotation_euler.z=math.pi

# Editable proxies in Blender only. The live tables include open pockets,
# cushions and balls, shared by spectators and both players.
room = collection('02 | Ruang biliar')
interior.append(room)
tables = collection('02 | Meja biliar (referensi)')
for spec in layout['tables']:
    x,y = spec['z'],spec['x']
    def pos(u,v,h):
        return (x+v,y+u,h) if spec['yaw']==180 else (x+u,y+v,h)
    def piece(name,u,v,h,du,dv,dh,mat):
        dims=(dv,du,dh) if spec['yaw']==180 else (du,dv,dh)
        return box(name,pos(u,v,h),dims,mat)
    group = tables
    cloth = wine if spec['red'] else felt
    for i in (-1,1):
        for j in (-1,1):
            pipe('Kaki silinder',pos(i*1.13,j*.64,.05),pos(i*1.03,j*.53,.64),.122,steel)
            pipe('Sepatu krom',pos(i*1.13,j*.64,.016),pos(i*1.13,j*.64,.05),.137,inox)
            piece('Sudut baja',i*1.35,j*.72,.84,.218,.23,.09,inox)
        for u in (-.665,.665):
            piece('Rel samping',u,i*.779,.81,1.15,.118,.136,steel)
            piece('Lis baja',u,i*.833,.856,1.15,.024,.028,inox)
            piece('Bantalan',u,i*.726,.863,1.19,.06,.044,cloth)
        piece('Rel kepala',i*1.4,0,.81,.12,1.22,.136,steel)
        piece('Bantalan kepala',i*1.357,0,.863,.06,1.28,.044,cloth)
        for u in (-1.33,0,1.33):
            pipe('Lubang bola',pos(u,i*.705,.84),pos(u,i*.705,.847),.066,ink)
    piece('Meja biliar',0,0,.704,2.91,1.64,.235,steel)
    piece('Laken',0,0,.834,2.66,1.41,.025,cloth)
    # The high camera passes below the rig. No room meshes change at shot time.
    group = room
    for u in (-.76,.76):
        for v in (-.28,.28):
            pipe('Kabel suspensi',pos(u,v,2.915),pos(u,v,3.93),.009,steel)
    piece('Punggung armatur',0,0,2.987,2.02,.087,.11,steel)
    for j in (-1,1):
        frame = piece('Panel rangkap',0,j*.223,2.949,2.01,.39,.062,ink)
        tube = piece('Diffuser',0,j*.223,2.912,1.955,.35,.022,light)
        if spec['yaw']==180:
            frame.rotation_euler.y=tube.rotation_euler.y=.18*j
        else:
            frame.rotation_euler.x=tube.rotation_euler.x=-.18*j
        for u in (-.34,.34):
            piece('Pemisah LED',u,j*.226,2.875,.016,.37,.022,ink)

for y,x in layout['pillars']:
    box('Tiang putih',(x,y,1.93),(.38,.38,3.86),chalk)
    box('Kepala tiang',(x,y,3.65),(.43,.47,.32),steel)
    for signDir in (-1,1):
        pipe('Siku balok',(x,y,3.48),(x,y+signDir*.55,3.86),.071,steel)
for y,x,front in layout['seats']:
    padded('Dudukan sofa',(x,y,.345),(.66,1.65,.22),leather,.06)
    padded('Sandaran sofa',(x-front*.261,y,.673),(.14,1.63,.63),leather,.037)
    for i in range(17):
        padded('Jahit vertikal',(x-front*.188,y+(i-8)*.092,.717),(.073,.089,.54),leather,.026)
    for i in (-1,1):
        for j in (-1,1):
            pipe('Rangka sofa',(x+j*.235,y+i*.79,.012),(x+j*.235,y+i*.79,.614),.019,steel)
        padded('Lengan sofa',(x,y+i*.79,.62),(.52,.055,.045),ink,.012)
    padded('Meja minum',(x,y+1.162,.59),(.57,.494,.04),oak,.01)
    for i in (-1,1):
        for j in (-1,1):
            pipe('Kaki meja',(x+i*.238,y+1.162+j*.212,.016),(x+i*.238,y+1.162+j*.212,.585),.013,steel)
    box('Tisu',(x,y+1.21,.672),(.12,.196,.127),steel)
    pipe('Gelas',(x+.13,y+1.01,.609),(x+.13,y+1.01,.733),.038,red)
    pipe('Tutup',(x+.13,y+1.01,.733),(x+.13,y+1.01,.746),.041,white)

# Spare cues in the timber holder behind the window-side lounge.
for h in (.20,1.43):
    padded('Rak stik',(6.075,1.74,h),(.16,1.47,.063),oak,.015)
for i in range(8):
    y=1.136+i*.168
    pipe('Grip stik',(6.13,y,.23),(6.13,y,.66),.017,ink if i%3 else red)
    pipe('Ring stik',(6.13,y,.66),(6.13,y,.679),.016,inox)
    pipe('Batang stik',(6.13,y,.679),(6.13,y,1.68),.011,oak if i%3==2 else stone)
    pipe('Kapuran',(6.13,y,1.68),(6.13,y,1.69),.009,blue)
# Personal cue case resting next to the sofa, outside the playing aisle.
case=material('Sarung stik',(.66,.022,.103))
pipe('Tas stik',(12.84,9.82,.014),(12.897,9.91,.955),.073,case)
for h in (.05,.17,.82,.946):
    pipe('Lis tas',(12.84+.06*h,9.82+.095*h,h),(12.841+.06*h,9.822+.095*h,h+.016),.076,steel)
padded('Saku stik',(12.81,9.85,.37),(.084,.145,.3),steel,.027).rotation_euler.y=.06
# Tilt-in windows, black frames, climate units and the monitor above the entry.
for i in range(12):
    y=.16+i*1.15
    box('Kusen samping',(13.476,y,1.98),(.07,.042,3.96),steel)
    if i%3==1:
        box('Bukaan',(13.435,y+.575,1.85),(.069,1.17,.07),steel)
        box('Bukaan',(13.435,y+.575,1.49),(.026,1.1,.67),clear).rotation_euler.y=.16
for i in range(10):
    x=5.98+i*.84
    box('Kusen barat',(x,.087,1.98),(.045,.076,3.96),steel)
    if i in (1,4,7):
        box('Bukaan atas',(x+.42,.105,1.85),(.86,.086,.069),steel)
        box('Bukaan',(x+.42,.19,1.49),(.79,.029,.67),clear).rotation_euler.x=-.16
for h in (.04,1.112,3.58):
    box('Sponing samping',(13.465,7.04,h),(.075,13.77,.04),steel)
    box('Sponing barat',(9.77,.101,h),(7.56,.082,.04),steel)
for y in (2.35,9.93,12.49):
    padded('AC split',(6.15,y,3.022),(.28,1.055,.31),white)
    box('Kisi AC',(6.295,y,2.945),(.03,.96,.046),ink)
box('Monitor di atas pintu',(6.10,5.57,2.75),(.133,.79,.46),steel)
box('Layar',(6.171,5.57,2.75),(.016,.731,.403),ink)
for y in (3.85,9):
    pipe('CCTV',(6.04,y,3.28),(6.236,y,3.24),.068,ink)

ceiling = collection('02 | Plafon baja')
interior.append(ceiling)
group = ceiling
box('Plafon',(9.77,7.1,4.045),(7.65,14.1,.058),steel)
for x,y,w,d in [(1.011,7.08,1.912,14.09),(4.99,7.08,1.932,14.09),
                (2.99,9.12,2.069,9.938),(2.99,1.088,2.069,2.145)]:
    box('Plafon lobi',(x,y,3.733),(w,d,.083),slate)
for x,y in [(.96,2.32),(.96,6.57),(.96,10.72),(.96,12.47),(2.94,5.45),
            (4.9,4.78),(4.9,8.69),(3.7,12.56),(5.1,12.44)]:
    pipe('Spot',(x,y,3.619),(x,y,3.728),.106,ink)
    pipe('Spot LED',(x,y,3.613),(x,y,3.622),.086,light)
for y in (6.52,8.08,9.64):
    box('LED lorong',(3.83,y,3.669),(2.68,.049,.038),light)
for i in range(96):
    box('Rusuk plafon',(9.77,.14+i*.144,4.001),(7.65,.041,.033),ink)
for y in (.23,3.75,8.72,13.75):
    box('Balok utama',(9.77,y,3.846),(7.65,.22,.31),steel)
    box('Flens baja',(9.77,y,3.693),(7.65,.31,.032),ink)
for x in (6.09,9.8,13.25):
    box('Anak balok',(x,7.1,3.822),(.134,13.98,.18),steel)
    for y in (1.27,4.65,8.14,12.46):
        pipe('Downlight',(x,y,3.765),(x,y,3.57),.051,steel)
        pipe('LED',(x,y,3.57),(x,y,3.564),.047,light)
group = room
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
slab=group
for x,y,w,d in [(.98,7.1,1.96,14.2),(8.81,7.1,9.58,14.2),(2.99,9.18,2.06,10.04),(2.99,1.08,2.06,2.16)]:
    box('Pelat lantai',(x,y,-.11),(w,d,.22),stone)
for x in (.06,13.54):
    box('Tepi lantai',(x,7.1,.09),(.12,14.18,.18),ink)
for y in (.06,14.14):
    box('Tepi lantai',(6.8,y,.09),(13.38,.12,.18),ink)
group=shell
sign('Forklik',6.8,-4.47,-3.36,1.15,gold)
box('Plint papan nama',(6.8,-4.39,-4.05),(6.8,.65,.9),stone)
for level in [h-layout['levels'][1] for h in layout['levels'][1:]]:
    box('Kaca depan',(6.8,.01,level+2.11),(13.58,.055,4.21),glass)
    box('Kaca samping',(13.58,7.1,level+2.11),(.055,14.16,4.21),glass)
    box('Lis depan',(6.8,.015,level+4.29),(13.8,.23,.24),ink)
    box('Lis samping',(13.58,7.1,level+4.29),(.23,14.36,.24),ink)
    for i in range(11):
        box('Mullion',(i*1.35+.05,-.024,level+2.11),(.055,.085,4.22),inox)
    for i in range(14):
        box('Sirip samping',(13.61,.4+i,level+2.11),(.19,.045,4.22),inox)
# Linked geometry, no duplicate vertices. Toggle the upper floors in Outliner.
for level in (3,4):
    copies=collection('0'+str(level)+' | Biliar tanpa kasir')
    for section in interior+[upper,slab,tables]:
        for obj in section.objects:
            clone=obj.copy()
            clone.location.z+=layout['levels'][level-1]-layout['levels'][1]
            copies.objects.link(clone)
    copies.hide_viewport=True
scene.cursor.location=(6.8,7.1,0)
# Open in top view with the exterior hidden so the submitted plan reads immediately.
group.hide_viewport=True
ceiling.hide_viewport=True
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
if '--runtime-only' not in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Forklik-L2.blend'))

# Batch by finish only for the game export.
for obj in bpy.data.objects:
    if obj.type=='MESH' and obj.data.users>1 and obj.users_collection[0] in interior+[upper]:
        obj.data=obj.data.copy()
ceiling.hide_viewport=False
upper.hide_viewport=False
runtime=[]
for label,sections in [('Shared',interior),('Cashier',[cashier]),('Upper',[upper])]:
    objects=[obj for section in sections for obj in section.objects]
    for mat in materials.values():
        batch=[obj for obj in objects if obj.data.materials[0]==mat]
        if not batch:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for obj in batch:
            obj.select_set(True)
        bpy.context.view_layer.objects.active=batch[0]
        objects=[obj for obj in objects if obj not in batch]
        if len(batch)>1:
            bpy.ops.object.join()
        bpy.context.object.name=label+'_'+mat.name
        runtime.append(bpy.context.object)
bpy.ops.object.select_all(action='DESELECT')
for obj in runtime:
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models/street/du/Forklik-L2.glb'),
                          use_selection=True, export_animations=False, export_yup=True)
