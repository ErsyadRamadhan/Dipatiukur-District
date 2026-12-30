"""blender -b -t 4 --python-exit-code 1 -P scripts/build-dago-sepatu.py"""
import json
import sys
from math import cos, sin, pi
from mathutils import Vector
from mathutils.geometry import interpolate_bezier
from mathutils.bvhtree import BVHTree
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from dago_kit import (ROOT, box, panel, section, export, tube, pos, part, letters, graphic, disc,
                      row, lots, solid, shade, lantern, car, plant)

# Metres, origin on the property line. Positive Y goes into the shop.
name = 'Dago-Sepatu'
section(name)
lots.append(dict(id=name, start=755, end=777, title='Toko Sepatu Dago',
                 depth=21, entry=2.6, entryBack=6.65, solids=[]))
ivory, ink, steel, green, rib = 'eeeae0', '19292a', '64706f', '305451', '203f3f'
oak, sand, orange, red, cream = 'a57046', 'd1b790', 'ff702f', 'aa372e', 'ffebbd'


def fixture(label, x, y, z, w, d, h, color):
    box(label, x, y, z, w, d, h, color)
    solid(x, y, w, d)


# Forecourt, tiled crossings, shaded parking on the left of the walk-in path.
for i, x in enumerate(row(0, 22, 11)):
    for j, y in enumerate(row(3.5, 7, 5)):
        box('Paving', x, y, -.082, 2, 1.4, .164, ('9d9990','a39f96','a09d92')[(i*7+j)%3])
    box('Trotoar', x, -2.2, -.098, 2, 4.4, .21, 'a29f98')
    for y in row(-2.2, 4.4, 6):
        box('Nat', x, y, .009, 2, .018, .004, '78766e')
for x in [-5.84, -3.08, -.32]:
    box('Parkir', x, 3, .012, .065, 4.9, .013, 'ded2a6')
car(-4.48, .9, '292e32')
lots[0]['cars'].append(dict(x=-1.7, back=3.33, color='304b6e', length=4.65, yaw=pi))
shade(-2.8, 11.4)
lantern(-1.28)
fixture('Bangku', -5.1, -2.66, .26, 1.68, .56, .49, '92938d')
box('Bangku', -5.1, -2.66, .53, 1.8, .63, .07, 'c7c5b8')
for x in [-10.6, -6.9, 6.95, 10.65]:
    plant(x, 4.7, 1.12)
    solid(x, 4.7, .46, .46)

# The tall, deep green ribbed parapet and continuous recessed concrete lintel.
for x in [-6.81, 6.81]:
    fixture('Dinding', x, 13.9, 2, .3, 14.2, 4.2, ivory)
fixture('Dinding belakang', 0, 20.82, 2, 13.6, .32, 4.2, ivory)
box('Lantai atas', 0, 13.58, 5.76, 13.98, 14.8, 4.32, green)
box('List atap', 0, 13.58, 7.98, 14.2, 14.94, .16, rib)
for x in row(0, 13.95, 40):
    box('Sirip', x, 6.14, 5.85, .045, .095, 4.17, rib)
for z in [4.1, 5.82, 7.61]:
    box('Sambungan', 0, 6.13, z, 14, .08, .041, steel)
box('Kanopi', 0, 6.13, 3.61, 14.32, 2.42, .23, 'cbc9be')
box('Bibir kanopi', 0, 4.91, 3.59, 14.43, .11, .26, ink)
box('Papan', 0, 6.87, 3.15, 13.7, .28, .78, ink)
letters('TOKO SEPATU', 1.17, 6.71, 3.16, 4.72, .41, ivory, depth=.045, shear=.12, finish='Lights')
# Trace the same cubic outline as the map icon into the fascia and till sign.
def heel(x, y, z, size):
    path = (ROOT/'public/images/map-icons/high-heel.svg').read_text().split('d="M ')[1].split(' Z')[0]
    segments = [[float(n) for n in c.split()] for c in path.split(' C ')]
    curve = [Vector(segments[0])]
    for c in segments[1:]:
        curve.extend(interpolate_bezier(curve[-1], Vector(c[:2]), Vector(c[2:4]), Vector(c[4:]), 8)[1:])
    disc('Enamel', x, y, z, size*.57, size*.57, ivory, 36)
    graphic('Hak tinggi', y-.015, [(x+(a-16)*size/32,z+(16-b)*size/32) for a,b in curve[:-1]], '080809')


heel(-1.86, 6.685, 3.15, .625)
for x in [-5.7, -3.1, -.5, 2.6, 5.6]:
    box('Lampu kanopi', x, 5.56, 3.477, .39, .14, .04, cream, 'Lights')

# Unobstructed 2.4 m passage between the sliding glass leaves.
for x, w in [(-2.69, 8.18), (5.29, 2.98)]:
    fixture('Ambang etalase', x, 7, .145, w, .22, .29, ink)
    box('Kaca', x, 7, 1.53, w, .027, 2.49, '89aaa9', 'Glass')
    box('Pita', x, 6.976, 1.24, w, .021, .035, ivory)
for x in [-6.7,-5.05,-3.44,-1.83,-.22,1.4,3.8,5.28,6.7]:
    box('Kusen', x, 7, 1.42, .088, .15, 2.84, ink)
for x in [1.28,3.92]:
    box('Gagang', x, 6.89, 1.12, .045, .065, .71, sand)
# This distant-view cover is only for the game, never block the editable doorway.
cover = box('Tint at distance', 0, 7.16, 1.45, 13.4, .05, 2.9, '172725', 'Backdrop')
cover.hide_render = True
cover.hide_viewport = True
box('Keset', 2.6, 6.52, .023, 2.31, .95, .036, '484745')

# Flanking kiosks in the reference. Both are closed to foot traffic.
for side in [-1, 1]:
    x = side*9
    fixture('Kios', x, 12.65, 1.92, 4, 16.7, 4, 'cdc9bc')
    box('Atap kios', x, 4.52, 3.43, 4.12, 2.96, .18, ivory)
    for u in [x-1.86,x+1.86]:
        box('Tiang', u, 3.19, 1.7, .083, .083, 3.42, ink)
        solid(u, 3.19, .09, .09)
    box('Jendela kios', x, 4.24, 1.77, 3.52, .16, 1.95, '52382b' if side<0 else ink)
    box('Meja kios', x, 4.09, .96, 3.44, .43, .105, sand)
panel('Spanduk', -9, 3.02, 3.44, 3.95, .82, 'f1dfbd')
letters('Sate Taichan', -9, 2.99, 3.52, 2.98, .32, red, shear=.2)
letters('MASGIB', -9, 2.99, 3.21, 1.64, .22, red)
for i in range(12):
    box('Krepyak', -9, 4.12, 1.1+i*.116, 3.2, .056, .104, 'b29777')
for z in [4.2,5.5,6.8]:
    box('Dinding belang', 9, 13, z, 4, 14.92, 1.3, '353d40')
    box('List putih', 9, 5.47, z, 4, .16, .66, ivory)
fixture('Gerobak', 8.85, 2.35, .65, 1.48, .74, .92, 'c94a65')
for x in [8.25,9.45]:
    tube('Roda', (x,1.91,.22), (x,2.01,.22), .2, ink, 12)
    box('Penyangga', x, 2.36, 1.47, .04, .04, 1, ivory)
box('Kaca gerobak',8.85,2.36,1.39,1.26,.63,.58,'bbe8d9','Glass')
for x in row(8.85,1,4):
    tube('Cone',(x,2.22,1.16),(x,2.22,1.37),.014,sand,7,r2=.096)
    tube('Krim',(x,2.22,1.37),(x,2.22,1.51),.096,ivory,7,r2=.021)
for i,x in enumerate(row(8.85,1.73,7)):
    box('Tenda', x, 2.36, 2, .247, 1.13, .18, ivory if i%2 else 'e28087')
letters('ES KRIM', 8.85, 1.955, .7, 1.07, .22, ivory)
lots[0]['id'] = 'toko-sepatu'

# Interior and its collision rectangles share the same coordinate system.
section(name+'-Interior')
styles = [
    ('f3ebd7','c34526','fffcef'), ('364248','95cc90','d5d6cc'),
    ('d95b32','652c26','ffebd5'), ('427685','e8bd65','fff6db'),
    ('c3b198','7a4831','ede2cd'), ('e4ded2','4d7588','faf6eb'),
]


def sneaker(x, y, z, angle, i):
    # 29 cm last. Heel, collar, tongue, vamp and toe; no hidden outsole faces.
    upper, trim, sole = styles[i % len(styles)]
    a, b = cos(angle), sin(angle)
    def v(u, t, h):
        return pos(x+u*a-t*b, y+u*b+t*a, z+h)
    stations = [(-.144,.032,.092),(-.114,.045,.118),(-.06,.043,.084),
                (-.018,.044,.118),(.062,.055,.065),(.127,.046,.055),(.146,.025,.045)]
    points = []
    for u,w,h in stations:
        points.extend([v(u,-w,.025),v(u,-w*.72,h),v(u,w*.72,h),v(u,w,.025)])
    faces = [(0,1,2,3),(27,26,25,24)]
    for j in range(0,24,4):
        faces.extend((k,k+4,k+5,k+1) for k in range(j,j+3))
    part('Upper', points, faces, upper)
    points = [v(u,t*(w+.003),h+max(u-.1,0)*.28)
              for u,w,_ in stations for t,h in [(-1,0),(-1,.029),(1,.029),(1,0)]]
    part('Outsole',points,faces,sole)
    for sign in [-1,1]:
        badge = [v(u,sign*t,h) for u,t,h in
                 [(-.104,.046,.038),(-.011,.046,.081),(.048,.055,.053),(-.012,.047,.06)]]
        part('Chevron',badge,[(0,1,2,3) if sign>0 else (3,2,1,0)],trim)
    for u in [-.006,.011,.028]:
        part('Lace',[v(u+du,t,.11-(u+du)*.66)
                     for du,t in [(0,-.028),(.007,-.028),(.007,.028),(0,.028)]],[(0,1,2,3)],sole)
    part('Collar',[v(u,t,.086+abs(u+.06)*.61)
                   for u,t in [(-.092,-.021),(-.043,-.021),(-.043,.021),(-.092,.021)]],[(0,1,2,3)],ink)


def shoebox(x, y, z, color):
    box('Dus', x,y,z+.062,.34,.211,.124,color)
    box('Tutup', x,y,z+.133,.35,.221,.035,ink)
    panel('Label', x+.074,y-.108,z+.062,.108,.061,ivory)


# Outward-facing window plinths, kept clear of the centre entry.
for x,w in [(-2.8,6.4),(5.3,1.88)]:
    fixture('Etalase',x,7.66,.285,w,.72,.57,oak)
    box('Top',x,7.66,.59,w+.03,.76,.05,ivory)
    for i,u in enumerate(row(x,w,round(w/.88))):
        h = .18*(i%3)
        if h:
            box('Pedestal', u,7.64,.615+h/2,.46,.38,h,green)
        sneaker(u,7.65,.618+h,-.38,i)
# A fine mesh only on the top of the tiles lets shadowing fall off under furniture.
for i,x in enumerate(row(0,13.4,10)):
    for j,y in enumerate(row(13.86,13.72,10)):
        tiles = [pos(x+(u-2)*.335,y+(v-2)*.343,.014) for v in range(5) for u in range(5)]
        part('Ubin',tiles,[(a,a+1,a+6,a+5) for a in range(20) if a%5<4],
             ('c4b9a8','cfc4b4','c8beaf')[(i+j*4)%3])
for sign in [-1,1]:
    x = 6.33*sign
    fixture('Rak dinding', x,13.76,.19,.65,10.4,.36,ink)
    box('Panel kayu',6.605*sign,13.76,1.54,.08,10.4,2.83,oak)
    for y in row(13.76,11.44,11):
        box('Upright',6.51*sign,y,1.52,.19,.04,2.42,ink)
    for j in range(5):
        z=.41+j*.46
        box('Ambalan',x,13.76,z,.67,10.42,.048,sand)
        box('Lampu rak',6.084*sign,13.76,z-.033,.026,10.36,.016,cream,'Lights')
        for i,y in enumerate(row(13.76,10.4,10)):
            sneaker(x,y,z+.025,pi/2+sign*.43,i*5+j+sign)
            box('Harga',5.99*sign,y,z,.018,.127,.057,ivory)
    box('List', x,13.76,2.68,.71,10.43,.14,ink)
    for y in [10.34,14.82,18.74]:
        box('Lampu',4.66*sign,y,3.552,.11,2.89,.046,cream,'Lights')

# Long central aisle along the line of the door, low displays and a fitting area.
for k,(x,y) in enumerate([(-2.48,10.54),(.14,14.6),(4.44,11.42)]):
    fixture('Meja koleksi',x,y,.45,1.46,2.29,.85,green)
    box('Kayu',x,y,.912,1.52,2.35,.08,sand)
    for i,u in enumerate(row(x,1.3,3)):
        for j,t in enumerate(row(y,2,3)):
            h=.17 if i==1 else 0
            if h:
                box('Dudukan',u,t,.95+h/2,.39,.38,h,ivory)
            sneaker(u,t,.954+h,-.61,i+2*j+k)
    letters(['LARI','KASUAL','BARU'][k],x,y-1.16,.61,.83,.16,ivory,shear=.15)
for x,y in [(-3.6,14.9),(4.12,16.1)]:
    fixture('Bangku coba',x,y,.225,.75,2.4,.42,oak)
    box('Bantalan',x,y,.475,.82,2.48,.122,'b9673e')
    for v in [y-.41,y+.41]:
        box('Jahitan',x,v,.534,.83,.02,.014,'783c25')
for x in [-6.6,6.6]:
    box('Cermin',x,8,1.43,.052,.85,2.37,'a6c3c2')
fixture('Kasir',-.15,18.62,.555,4.35,.9,1.06,green)
box('Meja kasir',-.15,18.62,1.12,4.47,.98,.087,sand)
letters('KASIR',-.15,18.15,.68,1.24,.245,ivory)
box('POS',.87,18.57,1.285,.075,.12,.28,ink)
box('Layar',.87,18.57,1.47,.51,.065,.33,ink)
box('Terminal',.15,18.32,1.22,.21,.2,.1,steel)
plant(-1.86,18.61,.61,1.17)
panel('Aksen',0,20.64,1.81,5.96,3.56,green)
letters('TOKO SEPATU',0,20.6,2.38,4.66,.46,ivory,shear=.12)
letters('D  A  G  O',0,20.6,1.82,1.32,.21,orange)
heel(0, 20.6, 3.06, .59)
for x in [-4.74,4.74]:
    fixture('Stok',x,20.35,1.42,3.22,.43,2.8,ink)
    for i,u in enumerate(row(x,3.07,7)):
        for j in range(6):
            shoebox(u,19.996,.37+j*.37,[red,orange,oak,steel][(i+j)%4])
    for j in range(6):
        box('Ambalan',x,20.15,.344+j*.37,3.25,.63,.048,sand)
    plant(x,19.09,1.4)
    solid(x,19.09,.68,.68)
for x in [-1.7,1.7]:
    box('Rel',x,13.84,3.51,.061,12.85,.08,ink)
    for y in row(13.84,12.4,7):
        tube('Spot',(x,y,3.33),(x,y,3.5),.078,ink,8)
        tube('LED',(x,y,3.31),(x,y,3.34),.07,cream,8,'Lights')

def bake_showroom(mesh, colors):
    """Bake soft occlusion and display lighting once, with no runtime point lights."""
    if mesh.name != name+'-Interior-Matte':
        return None
    coords = [v.co.copy() for v in mesh.vertices]
    tree = BVHTree.FromPolygons(coords, [p.vertices[:] for p in mesh.polygons])
    attr = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
    key = Vector((-.44,-.57,.7))
    for face in mesh.polygons:
        n = face.normal
        if not n.length:
            continue
        side = n.orthogonal().normalized()
        up = n.cross(side)
        rays = [(n*.76+side*cos(t*2.4)+up*sin(t*2.4)).normalized() for t in range(9)]
        light = .55+.22*n.z+.28*max(0,n.dot(key))
        for loop in face.loop_indices:
            idx = mesh.loops[loop].vertex_index
            p = coords[idx].lerp(face.center,.036)+n*.002
            ao = 0
            for ray in rays:
                hit = tree.ray_cast(p,ray,.95)[3]
                if hit is not None:
                    ao += 1-hit/.95
            power = light*(1-.076*ao)
            attr.data[loop].color = tuple(c*power for c in colors[idx][:3])+(1,)
    return attr


export(name,name,(1,-17,3.1),(0,6,3.25),30,28,split_sections=True,bake=bake_showroom)
(ROOT/'src/lab3d/dagoShoeShop.json').write_text(json.dumps(lots[0],indent=2)+'\n',encoding='utf-8')
