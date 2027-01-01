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
# Simulator node coordinates (X, -Z) from Simpang Dago to the flyover.
NODES = [(38,-166), (115.5,1), (161.91,190.23), (237.23,349.06),
         (313.69,511), (391.27,676.03), (467.72,837.97), (537.97,1002.16), (635.3,1240.83)]
ROAD = []
start = 0
for a,b in zip(NODES,NODES[1:]):
    v = Vector(b)-Vector(a)
    bearing = atan2(v.y,v.x)
    origin = Vector((*a,0)) - Vector((v.x,v.y,0)).normalized()*start
    ROAD.append((start,start+v.length,bearing,origin))
    start += v.length
NORTH,ROAD = ROAD[:4],ROAD[4:]
FRONT = 13.7
ASPHALT = '535456'
DU_ANGLE = atan2(.825841928,-.563901685)
WHITE, BLACK = 'e8e5d7','23282a'
slots = []
prints = []


def frame(s):
    _,_,angle,origin = next((seg for seg in NORTH+ROAD if seg[1]>=s),ROAD[-1])
    return Matrix.Translation(origin) @ Matrix.Rotation(angle,4,'Z')


def read_plan(name):
    return json.loads((DATA/name).read_text(encoding='utf8'))


def fit_edges(lot, lots, pivot, vertices):
    """Meet the next parcel on the angle bisector, like frontageJoints.ts."""
    mid = (lot['start'] + lot['end']) / 2
    road = frame(mid)
    inverse = road.inverted()
    for key, other_key in [('start', 'end'), ('end', 'start')]:
        edge = lot[key]
        neighbor = next((p for p in lots if p[other_key] == edge), None)
        if not neighbor or lot.get('side') or neighbor.get('side'):
            continue
        other = frame((neighbor['start']+neighbor['end'])/2)
        if other == road:
            continue
        origin = Vector((edge,0,0))
        translation = ((other @ origin) - (road @ origin)) / 2
        normal = road.to_3x3().col[1]
        turn = (normal+other.to_3x3().col[1]).normalized()-normal
        # The half of the lot opposite this seam stays fixed.
        for v in vertices:
            local = inverse @ (v + pivot)
            weight = (local.x - mid) / (edge - mid)
            if weight > 0:
                v += (translation + turn*local.y) * min(1,weight)


def collect(name, lots):
    """Read each file once. Keep disconnected mesh islands editable per lot."""
    print('Reading',name,flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/(name+'.blend')),load_ui=False)
    shoe = name=='Dago-Sepatu'
    west = name in ('Dago-Barat','Dago-Taman','Dago-Ganesha')
    parcels = {p['id']:p for p in lots}
    result = {}
    for collection in bpy.data.collections:
        if collection.name not in parcels and not (shoe and collection.name.startswith(name)):
            continue
        lot = lots[0] if shoe else parcels[collection.name]
        centre = (lot['start']+lot['end'])/2
        transform = frame(centre)
        if west:
            transform = transform @ Matrix.Rotation(pi,4,'Z')
        if collection.name in ('jl-ganesha','jl-ix','dayang-sumbi'):
            transform = transform @ Matrix.Translation((0,0,-.10))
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
            # Flat artwork carries UVs and its own packed texture. Keep it out
            # of the colour-only parcel batch so the LED remains re-texturable.
            if obj.active_material.name.startswith('Print '):
                nodes = obj.active_material.node_tree.nodes
                image = next(node.image for node in nodes if node.type=='TEX_IMAGE')
                shader = nodes['Principled BSDF'].inputs
                strength = shader['Emission Strength'].default_value if shader['Emission Color'].is_linked else 0
                layer = obj.data.uv_layers.active.data
                # Source artwork may also come from the project texture library.
                path = Path(bpy.path.abspath(image.filepath)).resolve()
                prints.append((collection.name,obj.name,path if path.exists() else path.name,
                               [placement @ obj.data.vertices[loop.vertex_index].co for loop in obj.data.loops],
                               [tuple(layer[loop.index].uv) for loop in obj.data.loops],strength))
                continue
            offset = len(verts)
            verts.extend(placement@v.co-pivot for v in obj.data.vertices)
            faces.extend(tuple(offset+i for i in f.vertices) for f in obj.data.polygons)
            colors.extend([obj.active_material.name]*len(obj.data.polygons))
        if not shoe:
            fit_edges(lot,lots,pivot,verts)
        result[collection.name] = pivot,verts,faces,colors,crowns
    assert len(result)==(2 if shoe else len(parcels)), name
    for lot in lots:
        s = (lot['start']+lot['end'])/2
        for car in lot.get('cars',[]):
            z = -.08 if car['back'] < -4.2 else .019
            orientation = Matrix.Rotation(pi if west else 0,4,'Z')
            at = (-s if west else s)+car['x']
            slots.append((frame(s) @ orientation @ Matrix.Translation((at,FRONT+car['back'],z))
                          @ Matrix.Rotation(car.get('yaw',0),4,'Z'),car['color'],car['length'],lot['id']))
    return result


def assemble(strips):
    # du_blender starts a fresh metric scene, so only import it after collecting.
    global scene, box, paint, section, tube
    from du_blender import artwork, scene, box, paint, section, tube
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
                # Continue the road material through the curved inlet at BCA.
                if title in ('taman-pasupati','pulau-du') and hex_color=='545456':
                    hex_color=ASPHALT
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
    if prints:
        section('Iklan • LED dan spanduk')
    for title,name,filename,vertices,uv,strength in prints:
        screen = artwork(name,filename,vertices,uv,emission=strength)
        screen.parent = bpy.data.objects[title]
        screen.matrix_parent_inverse = Matrix.Translation(-screen.parent.location)


def cars(filename,body,credit):
    # Keep each source mesh instanced. The local Suzuki faces in the opposite
    # direction to the Calya and BMW (see OpenSourceCarLoader).
    path = ROOT/'public/models/vehicles'/filename
    if filename!='calya.glb':
        with path.open('rb') as file:
            file.seek(12)
            size = int.from_bytes(file.read(4),'little')
            file.seek(20)
            source = json.loads(file.read(size))['asset']['extras']
        for key in ('title','author','source','license'):
            credit.write(source[key]+'\n')
        credit.write('Penyesuaian pada skala, orientasi, warna cat dan kaca.\n\n')
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    imported = list(bpy.context.selected_objects)
    models = [(o,o.matrix_world.copy()) for o in imported if o.type=='MESH']
    bounds = [mat@Vector(p) for o,mat in models for p in o.bound_box]
    low = [min(v[i] for v in bounds) for i in range(3)]
    high = [max(v[i] for v in bounds) for i in range(3)]
    center = Matrix.Translation((-(low[0]+high[0])/2,-(low[1]+high[1])/2,-low[2]))
    if filename=='car-van.glb':
        center = Matrix.Rotation(pi,4,'Z') @ center
    assert any(o.active_material and o.active_material.name==body for o,_ in models)
    return imported,[(o,center @ mat) for o,mat in models],body,high[1]-low[1]


def vehicles():
    credit = bpy.data.texts.new('Kredit aset')
    credit.write('Jl. Ir. H. Juanda dari Simpang Dago sampai Pasupati\n\n'
                 'Geser linimasa ke frame 1–103 untuk mengganti kamera. Tekan F12 untuk merender.\n'
                 'BCA Dago terlihat di frame 15, iklan Caffino di frame 16 dan denah atap di frame 19.\n'
                 'Taman Dago ada di frame 20–23. Susuri sisi barat ke Jl. Ganesa di frame 24–37.\n'
                 'Susuri sisi Ganesa sampai ASTA di frame 41–49 dan kios sampai UNIKOM di frame 50–58.\n'
                 'Frame 59–69 menampilkan Kamdag dan ruang kelas. Frame 70 memperlihatkan denah menuju Jl. Dago.\n'
                 'Frame 71–77 menyusuri Jl. Dipati Ukur dari tikungan BCA sampai Kozi.\n'
                 'Frame 78–85 menampilkan pulau jalan, Mie Gacoan, CO&CO dan belokan ke Jl. Kyai Gede Utama.\n'
                 'Frame 86–97 mengikuti sisi seberang BCA dari taman ITB ke Delapan Padi dan rumah nomor 18.\n'
                 'Frame 98–103 mengikuti pagar cokelat di depan Pager Gunung sampai tikungan Penata Yudha.\n'
                 'Tekstur LED dari pengguna dan lambang UNIKOM dari proyek dikemas di dalam berkas.\n'
                 'Satuan meter. Ukuran fasad dan jarak diperkirakan dari foto dan jalan dalam game.\n'
                 'Tanah dibuat rata untuk memeriksa bangunan. Di game, jalan mengikuti elevasi peta.\n'
                 'Koleksi Parkir, Lalu lintas, serta Latar dapat disembunyikan di Outliner.\n\n')
    sky_credit = (ROOT/'public/textures/daylight-credits.txt').read_text(encoding='utf8')
    credit.write(sky_credit.split('\n\n')[0]+'\n\n'+sky_credit.split('\n\n')[-1]+'\n\n')
    fleet = {
        'Calya':cars('calya.glb','Ruby',credit),
        'BMW':cars('car-sedan.glb','BMW_E30_M3_PAINT',credit),
        'Suzuki':cars('car-van.glb','primary',credit),
    }
    parking = bpy.data.collections.new('Parkir • kendaraan')
    traffic = bpy.data.collections.new('Lalu lintas • contoh')
    for group in [parking,traffic]:
        scene.collection.children.link(group)
    for i,(placement,color,length,lot_id) in enumerate(slots):
        group = parking if i<parked_count else traffic
        if length<4.15 or lot_id=='pager-carport':
            name='Calya'
        elif length>=4.49:
            name='Suzuki'
        else:
            name=('Calya','BMW','Suzuki','Calya','Suzuki')[i%5]
        _,models,body,original_length = fleet[name]
        parent = bpy.data.objects.new('%s %02d'%(name,i+1),None)
        parent.empty_display_size = .45
        parent.matrix_world = placement
        group.objects.link(parent)
        k = length/original_length
        resize = Matrix.Diagonal((min(1.06,k),k,k,1))
        for src,mat in models:
            car = src.copy()
            car.parent = parent
            car.matrix_parent_inverse = Matrix.Identity(4)
            car.matrix_basis = resize @ mat
            for slot in car.material_slots:
                if not slot.material:
                    continue
                if slot.material.name==body:
                    slot.link = 'OBJECT'
                    slot.material = paint(color,'Satin')
                elif slot.material.name in ('glass','glass.001','PaletteMaterial002'):
                    slot.link = 'OBJECT'
                    slot.material = paint('25333c','Satin')
            group.objects.link(car)
    for originals,_,_,_ in fleet.values():
        for obj in originals:
            bpy.data.objects.remove(obj,do_unlink=True)

def stripe(x,y,length,width,z=-.078,color=WHITE):
    # Flat thermoplastic markings must not cast a free-standing shadow.
    from du_blender import pos,part
    points = [pos(x+a*length/2,y+b*width/2,z) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    part('Marka',points,[(0,1,2,3)],color).visible_shadow = False


def bike(x,y):
    from du_blender import pos,part
    def stroke(a,b):
        dx,dy=b[0]-a[0],b[1]-a[1]
        r=.021/(dx*dx+dy*dy)**.5
        corners = [(x+u-s*dy*r,y+v+s*dx*r) for (u,v),s in [(a,-1),(b,-1),(b,1),(a,1)]]
        part('Sepeda',[pos(u,v,-.076) for u,v in corners],[(0,1,2,3)],WHITE).visible_shadow=False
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


def northern_street():
    """Continue the carriageway from the arch to Teuku Umar."""
    from du_blender import part, pos
    def edge(x):
        t = max(0,min(1,(x-115)/30))
        return 8+1.5*t*t*(3-2*t)

    for i,(a,b,angle,origin) in enumerate(NORTH):
        section('Juanda utara %d'%(i+1),origin=origin,angle=angle)
        if not i:
            for j in range(16):
                stripe(12.2,(j-7.5)*.938,3.04,.471)
            box('Tepi pangkalan',17.47,10.87,-.073,34.96,5.674,.146,'9c968b')
        # The first 115 m are 16 m wide between the piers. Taper over 30 m.
        points=[a-.6]+([115+2*j for j in range(16)] if not i else [])+[b+.6]
        for u,v in zip(points,points[1:]):
            part('Aspal',[pos(x,s*edge(x),-.081-i*.0003) for x,s in
                [(u,-1),(v,-1),(v,1),(u,1)]],[(0,1,2,3)],ASPHALT)
        left,right=a+14,b-14
        box('Median',(left+right)/2,0,.013,right-left,.68,.174,'a66f53')
        for sign in (-1,1):
            for j in range(int(right-left)):
                box('Kanstin median',left+.5+j,.391*sign,.017,1,.132,.18,BLACK if j%2 else WHITE)
            for j in range(int((right-left)/6)):
                x=left+1.97+6*j
                stripe(x,sign*(edge(x)-1.44)*.537,3.08,.119)
            for j in range(int((right-left)/2.8)):
                x=left+.745+2.8*j
                stripe(x,sign*(edge(x)-1.47),1.288,.105)
            for j in range(int((right-left)/18)):
                x=left+2.08+18*j
                y=sign*(edge(x)-.817)
                stripe(x,y,2.43,1.116,-.078,'468064')
                bike(x,y)
            for j in range(int(b-a)):
                x=a+.5+j
                if x<14 or (sign==-1 and (237<=x<=250 or 406<=x<=417)):
                    continue
                w=edge(x)
                box('Kanstin',x,sign*(w+.079),-.053,1,.153,.157,BLACK if j%2 else WHITE)
                if sign==1 and 35<=x<115:
                    continue
                box('Trotoar',x,sign*((13.7+w)/2),-.088,1.014,13.7-w,.167,'a29787')
    section('Simpang Dago',origin=NORTH[0][3],angle=NORTH[0][2])
    box('Jalan',-17.883,0,-.177,36.035,18,.179,ASPHALT)
    box('Jalan lintang',0,0,-.179,16.415,139,.177,ASPHALT)
    for j in range(8):
        stripe(-15.341-j*2.76,0,1.44,.11)
    from kamdag_layout import GATE_AT
    from kamdag_views import juanda_arch
    juanda_arch(scene,ROOT,frame(GATE_AT))


def street(stop_bar, bus, hospital_crossing, school_crossing, lane):
    from du_blender import pos
    northern_street()
    section('Tapak • Bandung')
    box('Tanah',440,647,-.484,1294,1852,.608,'64704a')
    asphalt = ASPHALT
    street_centre = (lane['start'] + lane['end'])/2
    corner = lane['junction']['width']/2 + lane['junction']['radius']
    for i,(a,b,angle,origin) in enumerate(ROAD):
        section('Jalan Juanda %d'%(i+1),origin=origin,angle=angle)
        left = max(755,a+14)
        right = b-14
        box('Aspal',(a+b)/2,0,-.17-i*.0003,b-a+.62,19,.18,asphalt)
        # The straight school frontage continues past the Hasanudin bend. Run
        # the asphalt below the outer curb until it rejoins the next parcel.
        if i:
            box('Bahu',a+19.5,-10.12,-.173,40.3,1.69,.173,asphalt)
        if not i:
            box('Trotoar',(a+788)/2,-10.65,-.087,788-a,2.3,.16,'a49c90')
            box('Trotoar toko',766,11.6,-.073,22,4.2,.15,'a49c90')
        box('Median',(left+right)/2,0,.011,right-left,.66,.178,'a85f48')
        # Cut-outs at the side street and the two pedestrian crossings.
        if i == 3:
            from dago_kit import crown_mesh
            for x in (1489.5,1493.55,1497.6,1505.7,1509.75,1513.8):
                tube('Pot',(x,0,.102),(x,0,.713),.283,'756e62',12,r2=.409)
                tube('Bibir',(x,0,.674),(x,0,.747),.431,'888274',12)
                shrub=bpy.data.objects.new('Perdu median',crown_mesh)
                shrub.location=pos(x,0,.81)
                shrub.scale=(.427,.421,.314)
                bpy.data.collections['Jalan Juanda 4'].objects.link(shrub)
        for sign in [-1,1]:
            n = int((right-left)/.915)
            w = (right-left)/n
            for j in range(n):
                box('Kanstin',left+(j+.5)*w,.397*sign,.017,w,.143,.18,WHITE if j%2 else BLACK)
            for j in range(int((right-left)/6)):
                x = left+1.75+6*j
                if abs(x-school_crossing)<(6.34 if sign<0 else 3.12) or abs(x-hospital_crossing)<3.12:
                    continue
                if x+1.58<stop_bar-.5:
                    stripe(x,4.33*sign,3.15,.121)
            for j in range(int((right-left)/2.8)):
                x = left+.7+2.8*j
                if abs(x-hospital_crossing)<2.21 or abs(x-school_crossing)<2.21:
                    continue
                if sign<0 and (abs(x-street_centre)<corner+.7 or abs(x-school_crossing)<5.45):
                    continue
                if x<stop_bar-1 and (sign<0 or not bus[0]-.82 < x < bus[1]+.82):
                    stripe(x,7.98*sign,1.38,.106)
            for j in range(int((right-left)/22)):
                x = left+8+j*22
                if abs(x-hospital_crossing)<2.72 or abs(x-school_crossing)<2.72:
                    continue
                if sign<0 and (abs(x-street_centre)<corner+1.2 or abs(x-school_crossing)<5.96):
                    continue
                if x<stop_bar-10 and (sign<0 or not bus[0]-1.28 < x < bus[1]+1.28):
                    stripe(x,8.653*sign,2.4,1.12,-.078,'468064')
                    bike(x,8.653*sign)
        if i in (1,2):
            at = school_crossing if i==2 else hospital_crossing
            if i==2:
                stripe(at,-5.051,9.5,8.523,-.076,'9f403e')
            for s in (-1,1):
                for j in range(7):
                    stripe(at,s*(1.154+j*1.15),3.0,.52,-.071)
    stripe(stop_bar-2.14,8.653,2.4,1.12,-.078,'468064')
    bike(stop_bar-2.14,8.653)
    section('Hasanudin',origin=frame(1095)@Vector((1095.246,0,0)),angle=ROAD[1][2]+pi/2+.092)
    box('Hasanudin',52.25,0,-.169,86,9.6,.183,asphalt)
    for i in range(11):
        stripe(12.5,(i-5)*.832,3.1,.436,-.076)
    section('Dipati Ukur',origin=frame(1531)@Vector((1531.586,0,0)),angle=ROAD[-1][2]+DU_ANGLE)
    from pasupati_kyai import ANGLE, DU_TIP, HALF_KYAI, JUNCTION, SKEW
    from dipati_gardens import (BEND, JOIN, PAGER_ANGLE, PAGER_BEND, PENATA_CORNER, PENATA_RETURN,
                                PENATA_SKEW, TO_PAGER, TO_PENATA)
    junction=DU_ZERO+JUNCTION
    # Asphalt under the bevel at CO&CO between the two skew road ribbons.
    box('Sudut CO&CO',junction-3.165,6.317,-.205,7.619,3.689,.207,asphalt)
    box('Jalan',junction/2,0,-.17,junction+1.1,12.8,.178,asphalt)
    # The Pasupati mesh owns the two arms of the V around the concrete.
    start=DU_ZERO+next(p['splitTip'] for p in pasupati if 'splitTip' in p)
    stripe((start+junction)/2,0,junction-start,.148,color='f4ede0')
    for sign in [-1,1]:
        start=DU_ZERO+(0 if sign>0 else dipati[0]['side']['start'])
        end=DU_END if sign>0 else DU_ZERO+JOIN
        stripe((start+end)/2,sign*6.17,end-start,.121)
    turn_origin=pos(junction,0,0)
    road_angle=ROAD[-1][2]+DU_ANGLE+BEND
    section('Dipati Ukur • Kyai Gede – Pager Gunung',origin=turn_origin,angle=road_angle)
    pager_origin=pos(TO_PAGER,0,0)
    box('Jalan',TO_PAGER/2,0,-.171,TO_PAGER+.71,12.8,.178,asphalt)
    # The south curb is part of the individual house lots.
    start=DU_TIP+2.82*cos(SKEW)/sin(SKEW)
    end=TO_PAGER-(4.2+6.4*cos(PAGER_ANGLE))/sin(PAGER_ANGLE)
    box('Trotoar',(start+end)/2,7.81,-.077,end-start,2.82,.16,'a49c90')
    for sign in (-1,1):
        stripe(TO_PAGER/2,sign*.14,TO_PAGER,.115,color='e4b551')
        a,b=(DU_TIP,end) if sign>0 else (0,TO_PAGER)
        stripe((a+b)/2,sign*6.17,b-a,.121)
    section('Dipati Ukur • Pager Gunung – Penata Yudha',origin=pager_origin,angle=road_angle+PAGER_BEND)
    penata_origin=pos(TO_PENATA,0,0)
    box('Jalan',TO_PENATA/2+18,0,-.172,TO_PENATA+36.74,12.8,.179,asphalt)
    box('Trotoar',TO_PENATA/2+19,7.81,-.078,TO_PENATA+33,2.82,.159,'a49c90')
    stripe((TO_PENATA-PENATA_CORNER)/2,-6.17,TO_PENATA-PENATA_CORNER,.121)
    stripe(TO_PENATA/2+19,6.17,TO_PENATA+33,.121)
    for sign in (-1,1):
        stripe(TO_PENATA/2,sign*.14,TO_PENATA,.115,color='e4b551')
    section('Jl. Pager Gunung',origin=pager_origin,angle=road_angle+PAGER_ANGLE)
    box('Jalan',43.6,0,-.18,87.2,8.4,.184,asphalt)
    for sign in (-1,1):
        start=(6.4+sign*4.2*cos(PAGER_ANGLE))/sin(PAGER_ANGLE)+1.16
        box('Trotoar',(start+87)/2,sign*5.03,-.077,87-start,1.66,.163,'8b8374')
    section('Jl. Penata Yudha',origin=penata_origin,angle=road_angle+PAGER_BEND-pi/2-PENATA_SKEW)
    box('Jalan',36.13,0,-.183,72.23,7,.186,asphalt)
    for sign,start in [(-1,PENATA_RETURN),(1,7.23)]:
        box('Trotoar',(start+72)/2,sign*4.2,-.078,72-start,1.4,.165,'908976')
    for i in range(10):
        stripe(15.76+5.633*i,0,2.793,.127)
    section('Kyai Gede Utama',origin=turn_origin,angle=ROAD[-1][2]+DU_ANGLE+ANGLE)
    box('Jalan',51,0,-.171,102,HALF_KYAI*2,.177,asphalt)
    for sign in [-1,1]:
        box('Trotoar',76,sign*(HALF_KYAI+.798),-.076,50,1.602,.162,'81796b')
    section('Pasupati',origin=ROAD[-1][3],angle=ROAD[-1][2])
    from pasupati_bridge import DECK, du_point
    for sign in [-1,1]:
        for i in range(9):
            stripe(stop_bar+2.28,sign*(1.04+.983*i),2.72,.45)
    stripe(stop_bar,4.88,.28,8.8)
    bar = stop_bar+4.3
    tube('Tiang',(bar,9.82,0),(bar,9.82,6.25),.106,BLACK,9)
    tube('Lengan',(bar,9.82,5.74),(bar,4.41,5.74),.074,BLACK,8)
    for high in [True,False]:
        y,z = (5.04,5.74) if high else (9.82,3.04)
        box('APILL',bar-.194,y,z,.338,1.343 if high else .487,.487 if high else 1.343,BLACK)
        for i in [-1,0,1]:
            v,h = (y+i*.384,z) if high else (y,z-i*.384)
            tube('Sinyal',(bar-.382,v,h),(bar-.411,v,h),.152,
                 'e53221' if i==-1 else '162122',16,'Lights' if i==-1 else 'Matte')
    island=next(lot for lot in pasupati if 'slip' in lot)
    u,v=du_point(DU_BASE,island['stopLine']-2,-6.4)
    for name,x,y,yaw in [('DU',u,v+FRONT,DU_ANGLE-pi),('Surapati',DECK-6.5,24.524,pi/2)]:
        section('Lampu '+name,origin=frame(1531)@Vector((x,y,0)),angle=ROAD[-1][2]+yaw)
        tube('Tiang',(0,0,0),(0,0,4.07),.081,BLACK,10)
        box('Kaki',0,0,.165,.337,.337,.343,'84837b')
        box('APILL',-.187,0,3.31,.34,.48,1.25,BLACK)
        for j in range(3):
            z=3.69-j*.38
            tube('Sinyal',(-.364,0,z),(-.398,0,z),.145,
                 '29d973' if j==2 else '162122',16,'Lights' if j==2 else 'Matte')
    section('Selatan',origin=frame(1531)@Vector((1531.586,0,0)),angle=ROAD[-1][2]-.086)
    box('Jalan',26.61,0,-.177,53.24,19,.178,asphalt)
    stripe(40.12,0,25.63,.151,-.086,'edc14c')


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

    # Low, independently hideable scenery behind gaps in the street fronts.
    # These are silhouettes, not additional surveyed parcels.
    def backdrop(x,y,n):
        for i in range(n):
            u=x+10.65*i
            h=4.9+1.5*sin(1.294*u)
            box('Dinding',u,y,h/2-.15,10.61,10.21,h,('d7c9ad','adaba1','c6c2b6')[i%3])
            box('Atap',u,y,h-.11,11.04,10.83,.21,'5e4540')
            for j in range(5):
                box('Genteng',u,y,h+.171+.361*j,10.98-j*1.187,10.782-1.996*j,.385,'845246')
            for side in (-1,1):
                for j in range(3):
                    box('Jendela',u+2.59*(j-1),y+5.151*side,h*.53,1.81,.131,1.97,'3d4d4c')
            angsana(u+2.4,y-6.3,10.12+2.33*cos(2*i))
            for j in range(5):
                bush=bpy.data.objects.new('Pagar hidup',crown_mesh)
                bush.location=pos(u-4.39+2.19*j,y-6.52,.81)
                bush.scale=(1.82,1.54,1.166+.33*cos(j+u))
                foliage.objects.link(bush)

    # Cross-street buildings set back from Dipati Ukur.
    section('Latar • Dipati Ukur',origin=frame(1531)@Vector((1531.586,0,0)),angle=ROAD[-1][2]+DU_ANGLE)
    from pasupati_kyai import ANGLE, DU_BEND, JUNCTION
    turn_origin=pos(DU_ZERO+JUNCTION,0,0)
    section('Latar • lanjutan DU',origin=turn_origin,angle=ROAD[-1][2]+DU_ANGLE+DU_BEND)
    backdrop(45.41,19.961,4)
    for j in range(9):
        angsana(24.381+j*6.877,9.76+.799*cos(j),11.467+2.437*cos(j*1.88))
    # The south side now has a continuous frontage. Fill only the far
    # sidewalks beyond the new T junctions in the assembled street view.
    from dipati_gardens import (PAGER_ANGLE, PAGER_BEND, PENATA_SKEW,
                                TO_PAGER, TO_PENATA)
    road_angle=ROAD[-1][2]+DU_ANGLE+DU_BEND
    pager_origin=pos(TO_PAGER,0,0)
    backdrop(89.85,19.44,3)
    section('Latar • Pager Gunung',origin=pager_origin,angle=road_angle+PAGER_ANGLE)
    for sign in (-1,1):
        backdrop(21.492,sign*13.712,6)
        for j in range(9):
            angsana(16.516+j*7.641,sign*(5.917+.329*cos(j)),10.264+1.468*sin(j))
    section('Latar • Penata Yudha',origin=pager_origin,angle=road_angle+PAGER_BEND)
    penata_origin=pos(TO_PENATA,0,0)
    backdrop(11.947,18.48,6)
    for j in range(8):
        angsana(8.886+j*7.153,9.717+.518*cos(j),11.565+.873*sin(j))
    section('Latar • Penata',origin=penata_origin,angle=road_angle+PAGER_BEND-pi/2-PENATA_SKEW)
    backdrop(14.342,13.423,6)
    backdrop(38.84,-12.62,3)
    section('Latar • Kyai Gede Utama',origin=turn_origin,angle=ROAD[-1][2]+DU_ANGLE+ANGLE)
    for s in (-1,1):
        for j in range(7):
            angsana(52.82+j*7.31,s*(5.78+.523*sin(j)),13.26+1.196*cos(j))
        backdrop(57.31,s*16.88,4)
    for j in range(5):
        angsana(108.2+3.73*cos(j),j*5.5-11.31,11.937+1.448*sin(j))
    section('Latar • Hasanudin',origin=frame(1095)@Vector((1095.246,0,0)),angle=ROAD[1][2]+pi/2+.092)
    box('Ujung jalan',103.1,0,-.174,16.2,9.6,.179,'535456')
    for s in [-1,1]:
        box('Tembok',73.29,9.552*s,.892,56.017,.297,2.188,'aaa799')
        box('Lis',73.29,9.552*s,1.99,56.017,.382,.201,'5d5f56')
        box('Trotoar',79,6.86*s,-.095,56.16,4.156,.17,'999387')
    section('Latar • ujung Hasanudin',origin=frame(1095)@Vector((1095.246,0,0)),angle=ROAD[1][2]+pi+.092)
    backdrop(-20.82,-115.75,5)
    section('Latar • taman sisi toko',origin=ROAD[0][3],angle=ROAD[0][2])
    box('Pagar',747.91,14.721,.692,13.88,.274,1.687,'a59e8d')
    for i in range(5):
        angsana(744.81+1.95*i,20+1.35*sin(i),10.97+2.264*sin(i))
        shrub = bpy.data.objects.new('Pucuk merah',crown_mesh)
        shrub.location=pos(744.29+2.24*i,15.51,1.929)
        shrub.scale=(2.342,1.064,1.412)
        foliage.objects.link(shrub)
    section('Latar • kolong',origin=ROAD[-1][3],angle=ROAD[-1][2])
    # The two sides of the cross street remain visible beneath the deck.
    for s in [-1,1]:
        for i in range(8):
            x = 1564.18+5.27*cos(3*i+s)
            y = s*(32.6+7.71*i)
            angsana(x,y,11.92+3.21*sin(x))
            box('Tembok',x+9,y,1.07,.226,8.2,2.54,'a5a28c')
        for i in range(6):
            x = 1559.33+2.38*cos(i)
            y = s*(31.73+8.55*i)
            box('Pagar kebun',x,y,.81,.281,9.87,2,'6b6b62')
            box('Tanaman',x,y,2.01,.94,9.87,.851,'48512f')
            for j in range(3):
                box('Tiang pagar',x-.21,y+3.29*(j-1),.97,.344,.361,2.37,'54504a')
    # The west side now has its own buildings, pines and forecourts.
    for x in range(1286,1398,9):
        angsana(x,62.63+1.89*cos(x),12.6+1.8*cos(1.8*x))
    for x in range(1427,1473,7):
        angsana(x,56.31+1.9*cos(x),13.5+2.1*sin(1.8*x))
    from pasupati_bridge import DECK,CROSS
    shift=DECK-CROSS
    for sign in [-1,1]:
        for i in range(11):
            angsana(1554+shift+3.11*cos(i),sign*(18+5.565*i),13.7+1.561*sin(2.435*i))
        for at in [1550.56,1563.737,1576.32]:
            x=at+shift
            y=sign*19.52-.086*(x-DECK)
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
        for at in [1545.94,1559.868,1574.21,1587.11,1602]:
            x=at+shift
            angsana(x,sign*(12.253+.953*sin(x))-.086*(x-DECK),11.276+.98*cos(x))
    for x,y in [(1418.884,24.85),(1449.126,31.563),(1451.16,37.483)]:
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

    for i,(a,b,angle,origin) in enumerate(ROAD):
        section('Latar barat %d'%(i+1),origin=origin,angle=angle)
        start=max(a,881)
        for x in range(int(start)+3,int(b),8):
            angsana(x,-65.2+2.18*cos(x),13.9+1.992*sin(2.87*x))
        backdrop(start+5.77,-79.047,int((b-start)/10.65))
    section('Pepohonan • Ganesa',origin=ROAD[0][3],angle=ROAD[0][2])
    # Low canopy behind the end of the accessible part of Jl. Ganesa.
    for i in range(9):
        angsana(861.04+6.938*i,-58.281+2.773*sin(i),12.51+2.233*cos(i))
    for i in range(4):
        angsana(867.437, -37.883-5.085*i, 14.21+1.058*sin(i))
    # Leave the completed northern street fronts visible. Put silhouettes
    # and a second line of angsana behind the plots instead of across Juanda.
    for i,(a,b,angle,origin) in enumerate(NORTH):
        section('Latar utara %d'%(i+1),origin=origin,angle=angle)
        for s in (-1,1):
            for j in range(19):
                x=a+6.75+9.255*j
                # Keep the bridge, parking deck and L2 out of the distant treeline.
                if not i and s==1 and 60 < x < 151:
                    continue
                angsana(x,s*(60.24+4.425*sin(x)),13.846+2.31*cos(1.645*x))
            if not i and s==1:
                backdrop(6.043,73.3,5)
                backdrop(155.143,73.3,3)
                # Set the silhouettes behind the existing DU side of the deck.
                backdrop(44.97,125,9)
            else:
                backdrop(a+6.043,73.3*s,17)
        if not i:
            for x,y in [(25,10.6),(20.6,-11.4),(42,-11.2),(59.2,-11.4),
                        (62,-12.6),(74,-12.3),(86,-13.4),(97,-12.8),(110,-12.6)]:
                angsana(x,y,12.381+1.251*sin(x))
            for x in (-27.834,-18.62,-10.691):
                for y in (-21.827,-11.213,12.089,23.177):
                    angsana(x,y,11.72+2.931*sin(x+y))
    # The traffic layer is independently hideable for checking road widths.
    for x,y,yaw,k,color,h in [
        (845.34,5.88,pi/2,4.32,'d5d8d7',-.081),
        (857.17,-2.52,-pi/2,4.15,'303436',-.081),
        (942.54,5.91,pi/2,4.19,'7f9897',-.081),
        (1015.37,-6.113,-pi/2,4.26,'272a30',-.081),
        (1053.42,5.95,pi/2,4.38,'525453',-.081),
        (1076.6,-2.36,-pi/2,4.14,'27282d',-.081),
        (1082.59,2.61,pi/2,4.16,'a83427',-.081),
        (1089.4,-6.123,-pi/2,4.58,'e5e6de',-.081),
        (1141.7,2.44,pi/2,4.17,'deddd8',-.081),
        (1237.11,-5.85,-pi/2,4.11,'23292c',-.081),
        (1309.78,-2.458,-pi/2,4.31,'cedcd9',-.081),
        (1365.12,2.65,pi/2,4.33,'cedad8',-.081),
        (1451.28,-6.06,-pi/2,4.03,'eeeeea',-.081),
        (1496.82,6.17,pi/2,4.53,'202832',-.082),
        (1504.21,2.64,pi/2,4.55,'e7e5dc',-.082),
        (1512.47,6.45,pi/2,4.31,'252a32',-.082),
        (1525.55,3.06,pi/2,4.09,'70aece',-.082),
        (1535.34,6.19,pi/2,4.34,'d9d7cc',-.082),
        (1544.98,1.54,pi/2-.087,4.29,'3d414a',-.082),
        (1482.54,-6.563,-pi/2,4.36,'46494c',-.082),
        (1517.11,-2.52,-pi/2,4.17,'e4e5df',-.082),
        (1538.41,-6.417,-pi/2,4.265,'2b3537',-.082),
        (1533.261,16.33,0,4.138,'e3e5e6',8.24),
        (1536.798,-6.59,0,4.25,'2d3336',8.24),
        (1526.741,-12.77,pi,4.27,'557687',8.24),
        (1529.944,9.649,pi,4.404,'303237',8.24)
    ]:
        placement=frame(x) @ Matrix.Translation((x,y,h)) @ Matrix.Rotation(yaw,4,'Z')
        slots.append((placement,color,k,None))


def asphalt_texture():
    # Scale the aggregate in metres across the whole corridor.
    mat = paint(ASPHALT,'Matte')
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


def campus():
    # Bring in the editable courtyard and interior, omitting its stand-in road
    # and gate. The Juanda strip already contains the actual facade and booths.
    with bpy.data.libraries.load(str(ROOT/'Kamdag.blend')) as (src,dst):
        dst.collections = [c for c in src.collections if c.startswith(('Kamdag','KelasL2'))]
    campus = bpy.data.collections.new('Kampus Dago')
    scene.collection.children.link(campus)
    for area in dst.collections:
        campus.children.link(area)
    for obj in campus.all_objects:
        if not obj.parent:
            obj.location.z += TERRACE


def cameras():
    from pasupati_bridge import BCA_YAW, LED_X, LED_Y, DECK
    from kamdag_layout import GATE_AT, STATION
    from dipati_gardens import (BROWN_GATE, END, GATE_Y, HOUSE_START as s, JOIN,
                                PADI_SHIFT, kyai_axis, opposite, pager_axis)
    from pasupati_kyai import JUNCTION, HALF_DU, CS, SN
    # Keep the street-level view on the same axis as the screen and bank logo.
    screen_y = FRONT + LED_Y
    eye_x,eye_y = LED_X+10.7*sin(BCA_YAW),screen_y-10.7*cos(BCA_YAW)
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
        ('15 • BCA',1455.46,-1.24,2.48,1462.4,23.7,6.81,21),
        ('16 • Taman',eye_x,eye_y,2.45,LED_X,screen_y,3.257,15.6),
        ('17 • Pasupati',1531.027,-5.277,2.547,DECK-16.068,23.541,3.89,16.788),
        ('18 • Simpang',1498.8,-23.44,39.64,1522.3,12.61,1.14,22),
        ('19 • Denah BCA',1479.35,28.48,82,1479.35,28.48,0,0),
        ('20 • Taman Dago',1502.81,3.624,2.612,1503.38,-20.23,3.79,20),
        ('21 • Pos Dago',1499.06,-2.71,2.38,1492.23,-17.81,3.55,24),
        ('22 • Taman dan Pasupati',1492.75,1.035,2.716,1513.19,-10.58,3.036,18),
        ('23 • Plaza DAGO',1506.25,-7.45,2.81,1503.4,-24.59,2.136,29),
        ('24 • Dago 79',1472.13,.88,2.55,1471.12,-15.41,2.69,18),
        ('25 • Bolu Susu Lembang dan Morning Dew',1433.236,-3.136,2.53,1427.825,-27.16,3.227,24),
        ('26 • Warung dan gerobak',1403.12,-.66,2.55,1398.72,-15.211,2.491,22),
        ('27 • Gerbang 83',1384.185,-1.832,2.642,1373.31,-19.7,3.345,23),
        ('28 • Kartika Sari',1349.417,1.226,2.741,1345.41,-27.631,4.378,19),
        ('29 • Golden dan Dolarasia',1295.58,1.131,2.669,1289.91,-19.432,3.567,17),
        ('30 • Cheesecuit',1271.63,-1.881,2.623,1257.26,-16.28,2.686,24),
        ('31 • Pagar seng',1188.397,1.212,2.783,1177.041,-16.838,3.028,19),
        ('32 • SMAN 1 Bandung',1104.03,4.814,2.651,1103.04,-26.78,4.613,18.75),
        ('33 • Menara dan palem',1034.99,4.355,2.877,1024.89,-25.443,9.892,18.5),
        ('34 • Roger’s',997.171,-2.95,2.594,999.341,-22.639,6.513,21.4),
        ('35 • Dago 99',979.11,.189,2.503,974.768,-21.887,4.883,23),
        ('36 • Dago 101',948.52,1.917,2.776,946.946,-23.23,4.484,24),
        ('37 • Belokan Ganesa',896.46,-4.277,2.61,887.95,-18.903,2.319,19),
        ('38 • Zona sekolah',1135.15,-5.738,2.612,1115.312,-13.224,3.456,20),
        ('39 • Rumah sudut',918.483,-1.177,2.774,911.271,-19.635,3.237,21.6),
        ('40 • Taman dan BCA',1536.41,17.93,41.5,1494.71,3.331,4.02,21),
        ('41 • Sudut Ganesa',875.394,-4.45,2.44,875.219,-16.817,3.401,21.7),
        ('42 • SeaBank',865.363,-4.213,2.571,864.54,-20.643,4.063,24),
        ('43 • Gudang',857.632,-4.103,2.361,854.575,-19.975,3.721,22.8),
        ('44 • Vila biru',847.318,-4.436,2.441,846.032,-21.089,3.273,24),
        ('45 • Pagar seng',838.738,-5.913,2.531,837.694,-14.229,2.589,20),
        ('46 • Parkir',831.63,-4.277,2.365,829.427,-17.24,3.319,22),
        ('47 • Dago 115',819.64,-5.239,2.469,820.47,-17.53,3.34,21),
        ('48 • Dago 117',809.279,-5.465,2.389,809.73,-19.716,3.194,22),
        ('49 • ASTA',797.896,-6.24,2.608,798.465,-27.856,4.812,26),
        ('50 • Kios',39.024,7.039,2.026,40.076,13.7,2.124,18.8),
        ('51 • WB Trans',55.44,6.355,2.418,51.83,13.7,2.53,16.878),
        ('52 • Indomaret Fresh',73.984,2.448,2.603,76.244,22.842,4.552,19.636),
        ('53 • Drive Thru',82.785,2.769,2.397,82.983,21.052,4.067,19.884),
        ('54 • Keluar Fresh',88.621,4.1,2.509,94.716,17.916,4.248,20.341),
        ('55 • UNIKOM',103.7,5.1,2.587,103.5,22.14,4.987,17.43),
        ('56 • ATM BNI',115.27,5.435,2.642,114.95,23.35,3.44,19.7),
        ('57 • Pos UNIKOM',STATION,7.36,2.278,STATION,24.76,4.298,21.545),
        ('58 • Gapura Djuanda',127.871,5.064,2.47,GATE_AT,13.219,3.456,16.931),
    ]
    from kamdag_views import VIEWS, set_plan_camera
    campus_first = len(shots)+1
    shots.extend((f'{i:02d} • {label}',x,-z,h+TERRACE,u,-v,k+TERRACE,lens)
                 for i,(label,x,z,h,u,v,k,lens) in enumerate(VIEWS,campus_first))
    side_first = len(shots)+1
    # The Dipati Ukur cameras follow the same curb tangent as the shops and the return onto Kyai Gede Utama.
    def side(t,d):
        return (DU_BASE[0]+cos(DU_ANGLE)*t-sin(DU_ANGLE)*d,
                DU_BASE[1]+FRONT+sin(DU_ANGLE)*t+cos(DU_ANGLE)*d)
    for i,(label,t,d,h,u,v,k,lens) in enumerate([
            ('Tikungan BCA',3.318,-7.9,2.56,12.05,4.214,4.49,14.72),
            ('Warung soto',16,-5.556,2.34,16,4,3.161,16.987),
            ('Masuk BCA',26,-4.775,2.272,26.676,6.199,2.592,18.541),
            ('Kios Dipati Ukur',32,-5.716,2.519,34.24,4,2.451,15.649),
            ('Haji Deno',44.125,-6.11,2.45,44.12,4.43,2.588,17.743),
            ('Sinar Warisan',55,-6.288,2.399,54.297,9.147,2.737,18.052),
            ('Kozi',64.1,-5.627,2.39,65.031,4.712,2.879,20.472),
            ('Baliho ITB dan pulau jalan',-35.41,-4.15,2.42,-13,-15.18,3.154,16.47),
            ('Pembatas DU',-3.05,-3.428,2.31,-25.552,-6.82,2.38,15.98),
            ('Mie Gacoan',84.33,-6.79,2.353,84.931,11.853,3.461,19.594),
            ('Gerbang Madtari',100.614,-4.495,2.42,101.73,5.038,2.674,17.63),
            ('Laanor dan Dendeng Balado',110.716,-6.839,2.436,111.468,7.219,2.984,18.93),
            ('Sudut CO&CO',126.077,-6.86,2.41,119.51,8.72,2.999,19.988),
            ('Mara FM',143.061,10.321,2.482,130.763,17.711,2.873,17.083),
            ('Jl. Kyai Gede Utama',130.0,-3.16,2.327,143.845,15.97,2.691,14.87),
            ('Dua jalur depan BCA',20.75,-8.74,2.39,-13.6,-8.27,2.54,18.147),
            ('Taman berpagar ITB',-3.94,-7.43,2.39,-3.93,-20,2.677,15.446),
            ('Pintu samping ITB',16.84,-6.57,2.39,17.45,-20.9,2.789,16.99),
            ('Majelis Wali Amanat ITB',42.63,-7.273,2.39,43.775,-25.261,3.535,16.485),
            ('Rumah nomor 6',61.533,-6.18,2.39,62.26,-23.76,3.449,18.372),
            ('Papan Delapan Padi',70.352,-7.38,2.39,77.823,-16.58,3.172,16.156),
            ('Delapan Padi dari Kyai Gede',JUNCTION+4.5*CS,-HALF_DU+4.5*SN,2.39,
             JOIN-kyai_axis(16.366),-2*HALF_DU-16.366,3.18,17.25),
            ('Pagar perunggu',s[10]+17.83,-6.86,2.39,s[10]+17.83,-22,3.549,16.815),
            ('Rumah nomor 12',s[12]+20.63,-6.741,2.39,s[12]+20.63,-23,3.468,17.555),
            ('Taman nomor 14',s[14]+16.81,-6,2.39,s[14]+16.81,-22.1,3.563,16.414),
            ('Gerbang kayu',s[16]+21.53,-5.787,2.39,s[16]+21.53,-20.776,3.259,18.139),
            ('Warung nomor 18',s['carport']-5.53,-5.199,2.39,s['carport']-5.82,-17.795,2.768,16.913),
            ('Pagar cokelat dari Pager Gunung',pager_axis(-15.8),3.0,2.31,BROWN_GATE,-2*HALF_DU-GATE_Y,1.48,20),
            ('Dua gerbang',BROWN_GATE,-8.32,2.352,BROWN_GATE,-21.74,1.932,16.7),
            ('Rumah seberang Pager Gunung',s['villa']+7.113,-7.875,2.357,s['villa']+7.113,-22.872,3.441,17.3),
            ('Pagar putih',s['lawn']+9.68,-7.135,2.27,s['lawn']+9.681,-24.547,3.73,17.42),
            ('Gerbang hijau',s['corner']-.551,-8.071,2.374,s['corner']+.568,-22.117,2.473,17.02),
            ('Tikungan Penata Yudha',END+6.52,-8.024,2.49,END+2.11,-19.471,2.071,13.7)],side_first):
        if 89 <= i <= 91:
            t,u=t+PADI_SHIFT,u+PADI_SHIFT
        elif i>=93:
            # The approach from Pager Gunung lies on the extension of the
            # preceding tangent even though its eye projects past the bend.
            u,v=opposite(u,-v-2*HALF_DU)
            if i==98:
                a,b=opposite(pager_axis(0))
                t,d=a+(a-u)*9.4/GATE_Y,b+(b-v)*9.4/GATE_Y
            else:
                t,d=opposite(t,-d-2*HALF_DU)
        shots.append((f'{i:02d} • {label}',*side(t,d),h,*side(u,v),k,lens))
    group = bpy.data.collections.new('Kamera • pilih penanda di linimasa')
    scene.collection.children.link(group)
    scene.frame_end = len(shots)
    for i,(name,x,y,h,u,v,k,lens) in enumerate(shots,1):
        cam = bpy.data.objects.new(name,bpy.data.cameras.new(name))
        group.objects.link(cam)
        if campus_first <= i < side_first:
            cam.location = Vector((x,y,h))
            target = Vector((u,v,k))
        else:
            cam.location = frame(x) @ Vector((x,y,h))
            target = frame(u) @ Vector((u,v,k))
        cam.rotation_euler = (target-cam.location).to_track_quat('-Z','Y').to_euler()
        if lens:
            cam.data.lens = lens
        elif campus_first <= i < side_first:
            set_plan_camera(cam)
        else:
            # North-up aerial view, with Jl. Dago along the left edge.
            cam.data.type = 'ORTHO'
            cam.data.ortho_scale = 118
            cam.rotation_euler.z = ROAD[-1][2]+pi/2+.04
        cam.data.clip_end = 1250
        scene.timeline_markers.new(name,frame=i).camera = cam
        if i==campus_first:
            scene.camera = cam
            focus = target
    scene.frame_set(campus_first)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space = area.spaces.active
                space.clip_end = 1750
                space.shading.color_type = 'TEXTURE'
                space.shading.show_cavity = True
                space.overlay.show_overlays = False
                space.region_3d.view_location = focus
                space.region_3d.view_distance = (focus-scene.camera.location).length
                space.region_3d.view_rotation = scene.camera.rotation_euler.to_quaternion()
                space.region_3d.view_perspective = 'CAMERA'

def save(path):
    scene.world = bpy.data.worlds.new('Langit')
    # The same packed sky panorama as the game, balanced here for daylight.
    sky = scene.world.node_tree
    coord = sky.nodes.new('ShaderNodeTexCoord')
    rotate = sky.nodes.new('ShaderNodeVectorRotate')
    rotate.rotation_type = 'Z_AXIS'
    rotate.inputs['Angle'].default_value = 1.675
    env = sky.nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(str(ROOT/'public/textures/kloofendal-sky-1k.hdr'))
    env.image.pack()
    balance = sky.nodes.new('ShaderNodeVectorMath')
    balance.operation = 'MULTIPLY_ADD'
    balance.inputs[1].default_value = (2.22,3.18,4.29)
    balance.inputs[2].default_value = (.092,.113,.151)
    background = sky.nodes['Background']
    background.inputs['Strength'].default_value = .93
    for i,node in enumerate([balance,env,rotate,coord],1):
        node.location = (-220-293*i,300)
    sky.links.new(coord.outputs['Generated'],rotate.inputs['Vector'])
    sky.links.new(rotate.outputs[0],env.inputs['Vector'])
    sky.links.new(env.outputs['Color'],balance.inputs[0])
    sky.links.new(balance.outputs[0],background.inputs['Color'])
    sun = bpy.data.objects.new('Matahari',bpy.data.lights.new('Pagi','SUN'))
    scene.collection.objects.link(sun)
    sun.data.energy = 3.23
    sun.data.color = (1,.938,.847)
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
            'dago-borromeus','dago-sepatu','dago-pasupati','dago-taman','dago-ganesha','dago-barat',
            'dago-juanda','dago-dipati','kamdag','bandung-trees'):
        raise ValueError("Choose a separate .blend file for the assembled corridor")
    hospital = read_plan('dagoBorromeusLots.json')['lots']
    pasupati = read_plan('dagoPasupatiLots.json')['lots']
    dipati = read_plan('dagoDipatiLots.json')['lots']
    west = read_plan('dagoGaneshaLots.json')['lots']
    west_north = read_plan('dagoWestLots.json')['lots']
    east_north = read_plan('dagoLots.json')['lots']
    turn = next(p['turn'] for p in pasupati if 'turn' in p)
    stop = turn[0][0]-3.7
    DU_BASE = turn[-2]
    DU_ZERO = (DU_BASE[0]-1531.586)*cos(DU_ANGLE)+(FRONT+DU_BASE[1])*sin(DU_ANGLE)
    DU_END = DU_ZERO+max(p['side']['end'] for p in pasupati if 'side' in p and not p['side'].get('street'))
    bay = next(p['busBay'] for p in pasupati if 'busBay' in p)
    assemble({
        'Toko Sepatu': collect('Dago-Sepatu',[read_plan('dagoShoeShop.json')]),
        'Borromeus': collect('Dago-Borromeus',hospital),
        'Pasupati': collect('Dago-Pasupati',pasupati),
        'Seberang BCA': collect('Dago-Dipati',dipati),
        'Utara Ganesa': collect('Dago-Barat',west_north),
        'Simpang Dago – Teuku Umar': collect('Dago-Juanda',east_north),
        'Ganesa – Dago 79': collect('Dago-Ganesha',west),
        'Taman Dago': collect('Dago-Taman',read_plan('dagoTamanLots.json')['lots']),
    })
    gate = next(lot for lot in hospital if lot['id']=='borromeus-masuk')
    school_crossing = next(p['crossing'] for p in west if 'crossing' in p)
    street(stop,bay,(gate['start']+gate['end'])/2-4.92,school_crossing,west[0])
    parked_count = len(slots)
    context()
    asphalt_texture()
    vehicles()
    TERRACE = read_plan('kamdagPlan.json')['ramp']['drop']
    campus()
    cameras()
    save(output)
