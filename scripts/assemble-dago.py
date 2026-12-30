"""Make an editable inspection scene with the source parcels and their street context.

  blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/assemble-dago.py -- Dago-Sepatu-Pasupati.blend

The separate strip generators still own the GLB exports. Here the road and
parked vehicles stand in for the simulator's dynamic objects. Units are metres,
grade is flat for architectural inspection. Cameras are bound to timeline markers.
"""
import json
from math import atan2, cos, pi, sin
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
ROOT = Path(__file__).resolve().parents[1]

DATA = ROOT / 'src/lab3d'
# The four Juanda segments from JUANDA_TU through SIMPANG_DU_SEL, in the
# simulator's X,-Z plane. Keep a single rigid rotation per parcel.
NODES = [(313.69,511), (391.27,676.03), (467.72,837.97), (537.97,1002.16), (635.3,1240.83)]
ROAD = []
start = 733.8118053
for a,b in zip(NODES,NODES[1:]):
    v = Vector(b)-Vector(a)
    bearing = atan2(v.y,v.x)
    origin = Vector((*a,0)) - Vector((v.x,v.y,0)).normalized()*start
    ROAD.append((start,start+v.length,bearing,origin))
    start += v.length
FRONT = 13.7
WHITE, BLACK = 'e8e5d7','23282a'
slots = []


def frame(s):
    _,_,angle,origin = next((seg for seg in ROAD if seg[1]>=s),ROAD[-1])
    return Matrix.Translation(origin) @ Matrix.Rotation(angle,4,'Z')


def read_plan(name):
    return json.loads((DATA/name).read_text(encoding='utf8'))


def collect(name, lots):
    """Read each file once. Keep disconnected mesh islands editable per lot."""
    print('Reading',name,flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/(name+'.blend')),load_ui=False)
    shoe = name=='Dago-Sepatu'
    parcels = {p['id']:p for p in lots}
    result = {}
    for collection in bpy.data.collections:
        if collection.name not in parcels and not (shoe and collection.name.startswith(name)):
            continue
        lot = lots[0] if shoe else parcels[collection.name]
        centre = (lot['start']+lot['end'])/2
        transform = frame(centre)
        if shoe:
            transform = transform @ Matrix.Translation((centre,FRONT,0))
        pivot = frame(centre) @ Vector((centre,0,0))
        verts,faces,colors,crowns = [],[],[],[]
        for obj in collection.objects:
            if obj.type!='MESH' or obj.hide_render:
                continue
            placement = transform @ obj.matrix_world
            if obj.data.name.startswith('Angsana crown'):
                crowns.append(placement)
                continue
            offset = len(verts)
            verts.extend(placement@v.co-pivot for v in obj.data.vertices)
            faces.extend(tuple(offset+i for i in f.vertices) for f in obj.data.polygons)
            colors.extend([obj.active_material.name]*len(obj.data.polygons))
        result[collection.name] = pivot,verts,faces,colors,crowns
    assert len(result)==(2 if shoe else len(parcels)), name
    for lot in lots:
        s = (lot['start']+lot['end'])/2
        for car in lot.get('cars',[]):
            z = -.08 if car['back'] < -4.2 else .019
            slots.append((frame(s) @ Matrix.Translation((s+car['x'],FRONT+car['back'],z))
                          @ Matrix.Rotation(car.get('yaw',0),4,'Z'),car['color'],car['length']))
    return result


def assemble(strips):
    # du_blender starts a fresh metric scene, so only import it after collecting.
    global scene, box, paint, section, tube
    from du_blender import scene, box, paint, section, tube
    from dago_kit import crown_mesh
    for name,parcels in strips.items():
        group = bpy.data.collections.new('Koridor • '+name)
        scene.collection.children.link(group)
        for title,(pivot,verts,faces,colors,crowns) in parcels.items():
            mesh = bpy.data.meshes.new(title)
            mesh.from_pydata(verts,[],faces)
            materials = {key:i for i,key in enumerate(dict.fromkeys(colors))}
            for key in materials:
                finish,hex_color = key.split()
                mesh.materials.append(paint(hex_color,finish))
            mesh.polygons.foreach_set('material_index',[materials[c] for c in colors])
            mesh.update()
            obj = bpy.data.objects.new(title,mesh)
            obj.location = pivot
            group.objects.link(obj)
            for matrix in crowns:
                leaves = bpy.data.objects.new('Daun • '+title,crown_mesh)
                leaves.parent = obj
                leaves.matrix_basis = Matrix.Translation(-pivot) @ matrix
                group.objects.link(leaves)


def vehicles():
    # One local Calya mesh, instanced with the paint and heading of each space.
    # In game the vehicle loader supplies different drivable models.
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'public/models/vehicles/calya.glb'))
    bpy.context.view_layer.update()
    originals = list(bpy.context.selected_objects)
    models = [(o,o.matrix_world.copy()) for o in originals if o.type=='MESH']
    bounds = [mat@Vector(p) for o,mat in models for p in o.bound_box]
    low = [min(v[i] for v in bounds) for i in range(3)]
    high = [max(v[i] for v in bounds) for i in range(3)]
    centre = Matrix.Translation((-(low[0]+high[0])/2,-(low[1]+high[1])/2,-low[2]))
    group = bpy.data.collections.new('Parkir • contoh Calya')
    scene.collection.children.link(group)
    traffic = bpy.data.collections.new('Lalu lintas • contoh')
    scene.collection.children.link(traffic)
    for i,(placement,color,length) in enumerate(slots):
        if i==parked_count:
            group=traffic
        parent = bpy.data.objects.new(('Parkir' if i<parked_count else 'Jalan')+' %02d'%(i+1),None)
        parent.empty_display_size = .45
        parent.matrix_world = placement
        group.objects.link(parent)
        k = length/(high[1]-low[1])
        resize = Matrix.Diagonal((min(1.1,k),k,k,1))
        for src,mat in models:
            car = src.copy()
            car.parent = parent
            car.matrix_parent_inverse = Matrix.Identity(4)
            car.matrix_basis = resize @ centre @ mat
            for slot in car.material_slots:
                if slot.material and slot.material.name.startswith('Ruby'):
                    slot.link = 'OBJECT'
                    slot.material = paint(color,'Satin')
            group.objects.link(car)
    for obj in originals:
        bpy.data.objects.remove(obj,do_unlink=True)


def stripe(x,y,length,width,z=-.059,color=WHITE):
    box('Marka',x,y,z,length,width,.006,color)


def bike(x,y):
    def stroke(a,b):
        tube('Jalur sepeda',(x+a[0],y+a[1],-.047),(x+b[0],y+b[1],-.047),.021,WHITE,5)
    for u in [-.492,.492]:
        ring = [(u+.282*cos(i*pi/8),.117+.282*sin(i*pi/8)) for i in range(16)]
        for p,q in zip(ring,ring[1:]+ring[:1]):
            stroke(p,q)
    points = [(-.492,.117),(-.192,-.233),(-.097,.117),(-.492,.117),
              (-.192,-.233),(.339,-.219),(-.097,.117)]
    for p,q in zip(points,points[1:]):
        stroke(p,q)
    stroke((.492,.117),(.284,-.363))
    stroke((.284,-.363),(.457,-.363))
    stroke((-.312,-.263),(-.129,-.263))


def street(stop_bar, bus):
    section('Tapak • Bandung')
    box('Tanah',495,900,-.484,913,1324,.608,'64704a')
    asphalt = '535456'
    for i,(a,b,angle,origin) in enumerate(ROAD):
        section('Jalan Juanda %d'%(i+1),origin=origin,angle=angle)
        left = max(755,a+14)
        right = b-14
        box('Aspal',(a+b)/2,0,-.17-i*.002,b-a+.62,19,.18,asphalt)
        box('Trotoar',(a+b)/2,-10.65,-.077,b-a,2.3,.16,'a49c90')
        if not i:
            box('Trotoar toko',766,11.6,-.073,22,4.2,.15,'a49c90')
        box('Median',(left+right)/2,0,.011,right-left,.66,.178,'a85f48')
        for sign in [-1,1]:
            n = int((right-left)/.915)
            w = (right-left)/n
            for j in range(n):
                box('Kanstin',left+(j+.5)*w,.397*sign,.017,w,.143,.18,WHITE if j%2 else BLACK)
            for j in range(int((right-left)/6)):
                stripe(left+1.75+6*j,4.33*sign,3.15,.121)
            for j in range(int((right-left)/2.8)):
                x = left+.7+2.8*j
                if sign<0 or not bus[0]-.82 < x < bus[1]+.82:
                    stripe(x,7.98*sign,1.38,.106)
            for j in range(int((right-left)/22)):
                x = left+8+j*22
                if sign<0 or not bus[0]-1.28 < x < bus[1]+1.28:
                    stripe(x,8.653*sign,2.4,1.12,-.061,'468064')
                    bike(x,8.653*sign)
    section('Hasanudin',origin=frame(1095)@Vector((1095.246,0,0)),angle=ROAD[1][2]+pi/2+.092)
    box('Hasanudin',52.25,0,-.169,86,9.6,.183,asphalt)
    for i in range(11):
        stripe(12.5,(i-5)*.832,3.1,.436)
    section('Dipati Ukur',origin=frame(1531)@Vector((1531.586,0,0)),angle=ROAD[-1][2]+2.17)
    box('Jalan',75,0,-.17,150,12.8,.178,asphalt)
    section('Pasupati',origin=ROAD[-1][3],angle=ROAD[-1][2])
    box('Ruas',1532,0,-.201,19.46,156,.213,asphalt)
    box('Simpang',1518,8.83,-.194,28.4,7.2,.198,asphalt)
    for sign in [-1,1]:
        for i in range(9):
            stripe(stop_bar+2.28,sign*(1.04+.983*i),2.72,.45)
    stripe(stop_bar,4.75,.28,9)
    bar = stop_bar+2
    tube('Tiang',(bar,9.82,0),(bar,9.82,6.25),.106,BLACK,9)
    tube('Lengan',(bar,9.82,5.74),(bar,4.41,5.74),.074,BLACK,8)
    for high in [True,False]:
        y,z = (5.04,5.74) if high else (9.82,3.04)
        box('APILL',bar-.194,y,z,.338,1.343 if high else .487,.487 if high else 1.343,BLACK)
        for i in [-1,0,1]:
            v,h = (y+i*.384,z) if high else (y,z-i*.384)
            tube('Sinyal',(bar-.382,v,h),(bar-.411,v,h),.152,
                 '29d973' if i==1 else '162122',16,'Lights' if i==1 else 'Matte')
    section('Selatan',origin=frame(1531)@Vector((1531.586,0,0)),angle=ROAD[-1][2]-.086)
    box('Jalan',26.61,0,-.177,53.24,19,.178,asphalt)
    stripe(32.937,0,40,.151,color='edc14c')


def context():
    """Street trees and cross traffic seen from the junction cameras."""
    from dago_kit import crown_mesh
    from du_blender import pos
    section('Pepohonan dan halaman • seberang Juanda',origin=ROAD[-1][3],angle=ROAD[-1][2])
    foliage = bpy.data.collections.new('Tajuk • seberang Juanda')
    scene.collection.children.link(foliage)

    def angsana(x,y,h):
        tube('Batang',(x,y,-.23),(x+.23,y,h*.676),.27,'665447',8,r2=.118)
        for j in range(5):
            a=x+2.38*j
            dx,dy=cos(a)*.235*h,sin(a)*.235*h
            tube('Ranting',(x+.18,y,h*.34),(x+dx,y+dy,h*.67),.112,'604a3a',6,r2=.045)
        for a,b,k,r,v in [(0,0,.684,.379,.343),(.165*cos(x),.168*sin(x),.53,.252,.216)]:
            crown = bpy.data.objects.new('Tajuk',crown_mesh)
            crown.location = pos(x+a*h,y+b*h,h*k)
            crown.scale = (r*h,r*h,v*h)
            crown.rotation_euler.z = x+y
            foliage.objects.link(crown)

    # Tree screens close the views beyond the photographed properties.
    for side in [-1,1]:
        for x in range(1286,1445,9):
            if side==-1 or x<1398:
                angsana(x,side*(15.1 if side<0 else 62.63)+1.89*cos(x),12.6+1.8*cos(1.8*x))
        for x in range(1427,1473,7):
            angsana(x,side*(25.1 if side<0 else 56.31)+1.9*cos(x),13.5+2.1*sin(1.8*x))
    for x in range(1446,1520,8):
        angsana(x,-15.9+1.94*cos(x),11.2+1.79*sin(x))
    for i in range(8):
        angsana(1513.63+1.38*cos(i),-19.217-7.11*i,12.143+1.927*sin(i))
    for sign in [-1,1]:
        for i in range(11):
            angsana(1554+3.11*cos(i),sign*(18+5.565*i),13.7+1.561*sin(2.435*i))
        for x in [1550.56,1563.737,1576.32]:
            y=sign*19.52-.086*(x-1531.586)
            box('Rumah',x,y,3.87,11.3,11.2,8.1,'c9c0af')
            box('Atap',x,y,7.99,11.7,11.6,.3,'674a41')
            for z in [1.96,5.584]:
                box('Kaca',x-5.657,y,z,.121,9.977,2.35,'4a5961')
                box('Kaca',x,y-sign*5.635,z,9.87,.178,2.35,'425060')
                for d in [-5.06,-2.54,0,2.54,5.06]:
                    box('Pilar',x-5.736,y+d,z,.216,.349,2.48,'e6dcc7')
                    box('Pilar',x+d,y-sign*5.758,z,.341,.213,2.48,'e6dcc7')
                box('Kanopi',x-5.843,y,z+1.316,.886,10.582,.218,'dbd4be')
            angsana(x+3.553,y-sign*6.506,10.447+.76*sin(x))
        for x in [1543.2,1559.868,1574.21,1587.11,1602]:
            angsana(x,sign*(12.253+.953*sin(x))-.086*(x-1531.586),11.276+.98*cos(x))
    for x,y in [(1486.29,33.2),(1490.61,29.483),
                (1418.884,24.85),(1449.126,31.563),(1451.16,37.483)]:
        angsana(x,y,12.461+sin(x)*1.68)

    for i in range(8):
        angsana(1515.4+cos(i),40+6.84*i,12.623+1.8*cos(i))
    section('Tepi Hasanudin',origin=frame(1095)@Vector((1095.246,0,0)),angle=ROAD[1][2]+pi/2+.092)
    for s in [-1,1]:
        for i in range(8):
            angsana(45.76+6.827*i,s*(9.03+1.52*cos(i)),12.583+1.433*sin(i*1.286))
        for i in range(6):
            angsana(97.21+5.749*cos(i),s*(2.246+5.533*i),12.219+1.552*cos(i))
    section('Tepi toko',origin=ROAD[0][3],angle=ROAD[0][2])
    for i in range(6):
        angsana(750.35+.92*sin(i),16.89+5.26*i,11.548+1.314*sin(i*1.381))

    # The traffic layer is independently hideable for checking road widths.
    for x,y,yaw,k,color,h in [
        (1496.82,6.17,pi/2,4.141,'202832',-.082),
        (1504.21,2.64,pi/2,4.37,'e7e5dc',-.082),
        (1512.47,6.45,pi/2,4.53,'252a32',-.082),
        (1525.55,3.06,pi/2,4.09,'70aece',-.082),
        (1535.34,6.19,pi/2,4.34,'d9d7cc',-.082),
        (1544.98,1.54,pi/2-.087,4.29,'3d414a',-.082),
        (1502.24,-6.563,-pi/2,4.52,'46494c',-.082),
        (1517.11,-2.52,-pi/2,4.17,'e4e5df',-.082),
        (1538.41,-6.417,-pi/2,4.265,'2b3537',-.082),
        (1533.261,16.33,0,4.138,'e3e5e6',8.24),
        (1536.798,-6.59,0,4.25,'2d3336',8.24),
        (1526.741,-12.77,pi,4.27,'557687',8.24),
        (1529.944,9.649,pi,4.404,'303237',8.24)
    ]:
        placement=frame(x) @ Matrix.Translation((x,y,h)) @ Matrix.Rotation(yaw,4,'Z')
        slots.append((placement,color,k))


def asphalt_texture():
    # Scale the aggregate in metres across all four road sections.
    mat = paint('535456','Matte')
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    coord = nodes.new('ShaderNodeTexCoord')
    grain = nodes.new('ShaderNodeTexNoise')
    grain.inputs['Scale'].default_value = 31
    grain.inputs['Detail'].default_value = 3.7
    links.new(coord.outputs['Object'],grain.inputs['Vector'])
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (.042,.044,.049,1)
    ramp.color_ramp.elements[1].color = (.167,.166,.164,1)
    links.new(grain.outputs['Fac'],ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'],nodes['Principled BSDF'].inputs['Base Color'])
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .19
    bump.inputs['Distance'].default_value = .007
    links.new(grain.outputs['Fac'],bump.inputs['Height'])
    links.new(bump.outputs['Normal'],nodes['Principled BSDF'].inputs['Normal'])


def cameras():
    shots = [
        ('01 • Toko Sepatu',766,-2,2.24,766,20,2.98,24),
        ('02 • Donatello',896.17,-4,2.48,897,22,3.92,24),
        ('03 • IGD',964.53,-3,2.51,964,18,3.19,23),
        ('04 • RS Santo Borromeus',1019,-5.4,2.78,1019,20,5.98,22),
        ('05 • Jl. Hasanudin',1097.2,-6,3.11,1092,21,3.53,22),
        ('06 • Kisah Manis',1128,1.6,2.35,1129,21,3.4,22),
        ('07 • STMIK LIKMI',1162.14,-3.09,2.7,1164,19,5.46,23),
        ('08 • Halte',1191,1.31,2.46,1189,18,2.72,20),
        ('09 • Bosscha',1223,1.11,2.37,1222,21,3.85,24),
        ('10 • Palais Dago',1247.08,-.42,2.38,1249,21,4.11,23),
        ('11 • EduPlex',1296.4,.72,2.07,1299,19,4.18,23),
        ('12 • Samsung',1367.84,.23,2.05,1365,17,4.06,24),
        ('13 • Jabarano',1402.46,-1.36,2.07,1405.98,19,3.85,24),
        ('14 • East Indies',1434.12,-.36,2.43,1434,21,4.79,24),
        ('15 • BCA',1458.43,2.74,2.48,1463,19,5.39,21),
        ('16 • Taman',1512.42,11.81,2.45,1499,17.46,4.09,22),
        ('17 • Pasupati',1481.126,6.285,2.673,1531.56,3.07,4.146,25),
        ('18 • Simpang',1494.81,-14.39,31.64,1511.57,12.61,1.14,22)
    ]
    group = bpy.data.collections.new('Kamera • pilih penanda di linimasa')
    scene.collection.children.link(group)
    scene.frame_end = len(shots)
    for i,(name,x,y,h,u,v,k,lens) in enumerate(shots,1):
        cam = bpy.data.objects.new(name,bpy.data.cameras.new(name))
        group.objects.link(cam)
        cam.location = frame(x) @ Vector((x,y,h))
        target = frame(u) @ Vector((u,v,k))
        cam.rotation_euler = (target-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.lens = lens
        cam.data.clip_end = 1250
        scene.timeline_markers.new(name,frame=i).camera = cam
        if i==17:
            scene.camera = cam
    scene.frame_set(17)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space = area.spaces.active
                space.clip_end = 1750
                space.shading.color_type = 'TEXTURE'
                space.shading.show_cavity = True
                space.overlay.show_overlays = False
                space.region_3d.view_location = frame(1531) @ Vector((1531,4,4.5))
                space.region_3d.view_distance = 33
                space.region_3d.view_rotation = scene.camera.rotation_euler.to_quaternion()
                space.region_3d.view_perspective = 'CAMERA'


def save(path):
    scene.world = bpy.data.worlds.new('Langit')
    background = scene.world.node_tree.nodes['Background']
    background.inputs['Color'].default_value = (.614,.763,.941,1)
    background.inputs['Strength'].default_value = .762
    sun = bpy.data.objects.new('Matahari',bpy.data.lights.new('Pagi','SUN'))
    scene.collection.objects.link(sun)
    sun.data.energy = 2.78
    sun.data.angle = .084
    sun.rotation_euler = Vector((.391,-.628,-1)).to_track_quat('-Z','Y').to_euler()
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.transparent_max_bounces = 16
    scene.render.resolution_x,scene.render.resolution_y = 1600,900
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = .45
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)
    print(len(scene.objects),'objects,',parked_count,'parking spaces,',len(scene.timeline_markers),'cameras')


if __name__=='__main__':
    output = Path(sys.argv[sys.argv.index('--')+1]).resolve()
    if output.suffix.lower()!='.blend' or output.stem.lower() in (
            'dago-borromeus','dago-sepatu','dago-pasupati','bandung-trees'):
        raise ValueError("Choose a separate .blend file for the assembled corridor")
    hospital = read_plan('dagoBorromeusLots.json')['lots']
    pasupati = read_plan('dagoPasupatiLots.json')['lots']
    stop = next(p['turn'][0][0] for p in pasupati if 'turn' in p)-3.7
    bay = next(p['busBay'] for p in pasupati if 'busBay' in p)
    assemble({
        'Toko Sepatu': collect('Dago-Sepatu',[read_plan('dagoShoeShop.json')]),
        'Borromeus': collect('Dago-Borromeus',hospital),
        'Pasupati': collect('Dago-Pasupati',pasupati),
    })
    street(stop,bay)
    parked_count = len(slots)
    context()
    asphalt_texture()
    vehicles()
    cameras()
    save(output)
