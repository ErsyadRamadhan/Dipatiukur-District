"""Blender -b --factory-startup -P scripts/build-du95.py -- Indomaret|Tomoro
Local X goes right along the frontage. Y goes into the lot, Z up, in metres.
"""
from pathlib import Path
from math import pi, sin, cos, atan2, hypot
from random import Random
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import du_blender as du
from du_blender import ROOT, box, tube, section, panel, letters, disc, graphic

rng = Random(95)
white, ivory, charcoal, black = 'f7f6ee', 'd9d3c4', '353431', '16191b'
red, blue, gold, green, orange = 'da313a', '194f99', 'f5c754', '478b40', 'dd5725'
silver, rust, walnut, glass = 'a8a59b', '704938', '874f32', '23343b'
satin = 'Satin'
materials = {}
with bpy.data.libraries.load(str(ROOT/'SPBU-Sekeloa.blend')) as (_, lib):
    lib.materials = ['Sekeloa plaster', 'Sekeloa concrete']
materials['Wall'], materials['Floor'] = lib.materials


def row(x, width, count):
    return [x + width*((i+.5)/count-.5) for i in range(count)]


def rod(a, b, r=.024, c=charcoal):
    tube('Steel', a, b, r, c, 6, satin)


def run(a, b, c, r):
    for start, end in zip(a, b):
        rod(start, end, r, c)


def wall(x, y, z, w, d, h, kind='Wall'):
    box(kind, x, y, z, w, d, h, white, kind)


def tile_material(key, color, brick=False):
    # Bake joints and grain once, not per fragment in the game.
    import numpy as np
    guess = np.random.default_rng(12)
    n = 512
    y, x = np.indices((n,n))
    if brick:
        u = (x + (y//32 % 2)*32) % n
        joint = np.minimum(u%64,y%32)
        grain = guess.normal(.97,.055,(16,8))[y//32,u//64]
        grain *= np.where(joint==0,.44,np.where(joint==1,.80,1))
        grain += guess.normal(0,.054,(n,n))
    else:
        grain = guess.normal(1,.038,(n,1)) + guess.normal(0,.013,(n,n))
        grain += .037*np.sin(.65*y + 1.2*np.sin(.051*y + .024*x))
        grain += .041*np.sin(.28*y+.003*x)
        grain[y%64==0] *= .46
        grain[y%64==1] *= 1.17
    pixels = np.ones((n,n,4), dtype=np.float32)
    pixels[:,:,:3] = grain[:,:,None] * np.array([int(color[i:i+2],16)/255 for i in (0,2,4)])
    image = bpy.data.images.new(key, n, n, alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    mat = du.paint(white,key)
    tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tex.location = (-470,150)
    shader = mat.node_tree.nodes.get('Principled BSDF')
    mat.node_tree.links.new(tex.outputs[0],shader.inputs['Base Color'])
    materials[key] = mat


def mapped_batches():
    # Keep original pieces editable. Each finish uses one UV mesh in-game.
    for key,mat in materials.items():
        objs = [obj for obj,kind in du.parts if kind==key]
        if not objs:
            continue
        coords,faces,uvs = [], [], []
        for obj in objs:
            obj.data.materials[0] = mat
            layer = obj.data.uv_layers.new()
            corners = [v.co+obj.location for v in obj.data.vertices]
            low = min(v.z for v in corners)
            span = max(v.z for v in corners) - low
            for face in obj.data.polygons:
                normal = face.normal
                faces.append(tuple(len(coords)+i for i in face.vertices))
                for index in face.loop_indices:
                    p = corners[obj.data.loops[index].vertex_index]
                    pitch = {'Wood':1.55,'Pavers':1.64}.get(key,3.4)
                    if abs(normal.z)>.6:
                        uv = (p.x/pitch,p.y/pitch)
                    else:
                        u = p.y if abs(normal.x)>.6 else p.x
                        uv = (u/pitch,.02+.96*(p.z-low)/max(span,.001) if key=='Wall' else p.z/pitch)
                    layer.data[index].uv = uv
                    uvs.append(uv)
            coords.extend(corners)
        mesh = bpy.data.meshes.new(key)
        mesh.from_pydata(coords,[],faces)
        mesh.update()
        layer = mesh.uv_layers.new()
        for slot,uv in zip(layer.data,uvs):
            slot.uv = uv
        obj = bpy.data.objects.new('DU95-'+key,mesh)
        mesh.materials.append(mat)
        du.scene.collection.objects.link(obj)
        obj.hide_render = True
        obj.hide_viewport = False
        du.textured.append(obj)
    du.parts[:] = [(obj,kind) for obj,kind in du.parts if kind not in materials]


def glazing(x,y,z,w,h,n,frame=ivory):
    # Reflective panes, streetside shade, and thin aluminium sliding tracks.
    box('Recess',x,y+.12,z,w,.08,h,'151a1b')
    for i,cx in enumerate(row(x,w,n)):
        col = ['344047','252f34','536168','1c2728','465153','273435'][i%6]
        panel('Tint',cx,y+.025,z,w/n-.012,h-.04,col,satin)
        if i%3!=1:
            a,b = cx-w/n*.48,cx+w/n*.48
            graphic('Reflected sky',y+.017,[(a,z+.18*h),(b,z+.05*h),(b,z+.48*h),(a,z+.48*h)],
                    ['54626b','4b565a','78848b'][i%3])
    for i in range(n+1):
        box('Sliding sash',x-w/2+w*i/n,y,z,.046,.088,h,frame,satin)
    for t in (-1,1):
        box('Track',x,y,z+t*h*.5,w,.10,.066,frame,satin)


def badge(x,y,z,w,h):
    for j,(size,c) in enumerate([(1,white),(.955,red),(.887,white)]):
        pts = []
        for i in range(48):
            a = 2*pi*i/48
            pts.append((x+w*.5*size*cos(a)*abs(cos(a))**(-.42),
                        z+h*.5*size*sin(a)*(abs(sin(a))+.00001)**(-.13)+w*.027*cos(a)))
        graphic('Indomaret oval',y-j*.008,pts,c)
    letters('Indomaret',x,y-.028,z,w*.83,h*.47,'164479','BRUSHSCI.TTF',resolution=4)
    for f,c in [(1,red),(.66,white),(.48,red),(.25,white)]:
        disc('Ring',x-w*.111,y-.039+.006*f,z-.073*h,h*.086*f,h*.086*f,c)


def stripes(x,y,z,w,h):
    box('Lightbox',x,y,z,w,.135,h,white)
    for i,c in enumerate([gold,blue,red]):
        panel('Acrylic stripe',x,y-.071,z+(i-1)*.317*h,w-.044,.301*h,c)


def pole():
    section('Jalan Dipati Ukur • pylon',origin=(7.52,-9.42,0))
    rod((0,0,0),(0,0,5.83),.114,white)
    for h in [3.24,4.2,4.49,5.55]:
        rod((0,0,h),(0,-1.95,h),.04,white)
    for side in [1,-1]:
        section('Backlit panels',origin=(7.52,-10.74,0),angle=side*pi/2)
        if side==1:
            stripes(0,0,5.07,2.48,1.02)
            box('Facilities',0,0,3.97,2.48,.133,.58,white)
            box('ATM',-.97,0,3.45,.51,.11,.31,blue)
            tube('Point Coffee',(side*-.97,-.065,3.01),(side*-.97,.065,3.01),.23,white,32)
        else:
            for i,c in enumerate([gold,blue,red]):
                panel('Reverse',0,-.071,5.07+(i-1)*.323,2.436,.306,c)
        badge(0,-.08,5.07,1.8,.90)
        letters('24',1.073,-.08,4.686,.16,.105,blue)
        panel('Blue panel',0,-.071,3.97,2.41,.51,blue)
        x=-.97*side
        letters('ATM',x,-.064,3.512,.295,.087,white,'arialbi.ttf')
        letters('BCA',x,-.064,3.392,.33,.105,white,'arialbi.ttf')
        disc('Point green',x,-.078,3.01,.21,.21,'388841')
        letters('point',x,-.086,2.99,.326,.108,white,'ariali.ttf')
        for r in [.12,.20,.285]:
            points=[(-1.064+r*cos(i*pi/20),-.083,3.832+r*sin(i*pi/20)) for i in range(11)]
            run(points,points[1:],white,.014)
        disc('WiFi',-1.06,-.09,3.834,.028,.028,white)
        for a,b in [(-.48,-.12),(-.54,-.43),(-.17,-.06)]:
            h=4.012 if a==-.48 else 3.932
            box('Table top',(a+b)/2,-.086,h,b-a,.014,.03,white)
            for cx in (a+.025,b-.025):
                rod((cx,-.084,3.841),(cx,-.084,h),.011,white)
        for cx in [-.534,-.066,.28,.38]:
            rod((cx,-.084,3.85),(cx,-.084,4.085),.01,white)
        disc('Spoon',.38,-.084,4.062,.036,.067,white)
        for cx in [.255,.28,.305]:
            rod((cx,-.084,4.02),(cx,-.084,4.109),.008,white)
        graphic('Cone',-.084,[(.87,3.94),(1.0,3.94),(.935,3.79)],white)
        for i in range(3):
            disc('Soft serve',.935,-.084,3.978+.054*i,.093-i*.018,.046,white)


def promo(x,y,z,w,h,title):
    box('Poster',x,y,z,w,.038,h,white)
    panel('Offer',x,y-.022,z+.38*h,w*.97,.20*h,red)
    letters(title,x,y-.027,z+.38*h,.82*w,.115*h,white)
    count = 3 if w > h else 1
    for i,cx in enumerate(row(x,w,count)):
        width = w/count
        panel('Product',cx,y-.022,z,width*.94,h*.48,[gold,'ef9e76','86c9ce'][i])
        for k in range(3):
            u = cx+(k-1)*width*.213
            v = z+.025*h*(k%2)
            panel('Cup',u,y-.026,v,.20*width,h*.285,['814836','c46333','43774a'][k])
            panel('Lid',u,y-.028,v+.15*h,.22*width,h*.04,white)
            disc('Label',u,y-.03,v,.066*width,h*.063,white,10)
            panel('Straw',u+.04*width,y-.028,v+.196*h,.015*width,.065*h,red)
        panel('Price',cx,y-.022,z-.345*h,width*.89,h*.126,red)
        letters(['12.000','15.000','8.500'][i],cx,y-.028,z-.345*h,width*.55,h*.08,white)


def indomaret():
    section('Indomaret • DU 95')
    tile_material('Pavers','948778',True)
    tile_material('Wood','ca925b')
    wall(0,-.74,-.105,15.94,16.9,.2,'Pavers')
    wall(0,-9.72,-.082,15.94,1.06,.16,'Floor')
    wall(0,4.71,4.0,15.9,5.07,8.18)
    wall(0,.51,.121,15.9,2.88,.28,'Floor')
    for i in range(2):
        box('Tile step',0,-1.30+.24*i,.057+.069*i,15.7,.26,.12+.081*i,'dedad1')
    for x in [-7.85,7.85]:
        wall(x,1.01,3.60,.18,2.5,7.35)
    for i,x in enumerate([-7.63,-3.74,3.4,4.81,7.68]):
        box('Square pier',x,.23,1.87,.32,.36,3.25,ivory)
        box('Plinth',x,.23,.43,.34,.38,.35,silver)
    for i in range(8):
        box('Parking bay',(-4.28 if i<4 else 4.35)+(i%4-1.5)*1.04,-4.71,.003,.05,2.38,.009,'dcb24b')
    for x in (-7.86,7.88):
        wall(x,-5.31,.28,.146,8.10,.63)
    section('Gallery and recessed entry')
    for x,w,n in [(-5.83,3.8,4),(-.18,6.86,7),(4.11,1.13,1),(6.22,2.47,3)]:
        glazing(x,1.91,1.8,w,3.03,n,'474441')
    for x in [-.76,.32]:
        box('Sliding door',x,1.81,1.62,1.038,.035,2.74,'303b3a',satin)
        for s in [-1,1]:
            box('Door stile',x+s*.514,1.777,1.62,.029,.04,2.74,silver,satin)
        rod((x+.34,1.737,1.27),(x+.34,1.737,1.92),.021,silver)
    for k,col in enumerate([red,blue,gold]):
        box('Safety stripe',-.14,1.735,1.28-k*.035,6.67,.01,.029,col)
    for x in [-2.58,1.89,4.12]:
        promo(x,1.69,1.51,.87,1.23,'PROMO')
    for x in [-5.52,-2.88,-.28,2.29]:
        box('Fluorescent',x,1.02,3.20,1.63,.115,.045,white,'Lights')
    box('Gallery floor',-1.56,.81,3.67,12.86,2.9,.70,'f0ede1')
    glazing(-1.53,.392,5.345,12.45,1.94,10,white)
    for cx in [-7.71,-5.28,-2.77,.85,2.13,4.63]:
        box('White frame',cx,.29,5.24,.11,.15,2.17,white)
    box('Upper sill',1.7,.165,4.563,5.95,.29,.24,white)
    box('Eaves',-1.54,.68,6.364,12.93,2.9,.176,'514732')
    for z,h in [(4.02,1.03),(7.36,2.04)]:
        wall(-1.53,-.39,z,12.91,.62,h,'Wood')
        for dz in [-1,1]:
            box('Aluminium cap',-1.53,-.71,z+dz*h/2,12.96,.105,.05,'775134')
    stripes(-1.53,-.835,7.592,12.74,.832)
    for x in row(-1.53,12.74,10):
        box('Joint',x-.637,-.918,7.592,.018,.018,.84,ivory)
    badge(3.14,-.955,7.605,2.19,.81)
    section('Shop canopy')
    box('Corrugated awning',-1.54,-.884,3.29,12.90,1.48,.057,'887c68',lean=(0,0)).name='Valance'
    for x in row(-1.54,12.88,116):
        rod((x,-.16,3.46),(x,-1.61,3.225),.032,'a3977d')
    for x in row(-1.54,12.8,8):
        rod((x,-.56,3.62),(x,-1.65,3.18),.029,white)
    box('Fascia channel',-1.54,-1.635,3.187,12.9,.084,.135,'6b6051')
    for x,w,h,title in [(-3.63,3.18,.72,'HEMAT SETIAP HARI'),(2.62,1.08,.68,'PROMO')]:
        promo(x,-1.59,2.684,w,h,title)
        for end in (-1,1):
            rod((x+end*w*.435,-1.59,2.95),(x+end*w*.435,-1.59,3.18),.009)
    section('Steel stairs and covered landing')
    box('Landing',6.42,1.20,3.485,3.0,2.03,.35,white)
    box('Upper storage',6.4,1.94,5.15,3,.15,3.23,'453b30')
    for j in range(15):
        box('Shutter',6.41,1.785,3.96+j*.153,2.73,.07,.141,'5e564a')
    for i in range(12):
        t=i/11
        box('Tread',7.15,-1.45+2.20*t,.29+3.28*t,1.08,.238,.045,'62503b',satin)
    for x in [6.61,7.69]:
        for h in [0,.51,1.01]:
            rod((x,-1.55,h+.12),(x,.91,h+3.70),.043 if h==0 else .023)
        for j in range(5):
            rod((x,-1.53+j*.60,.17+.874*j),(x,-1.53+j*.60,1.15+.874*j))
        rod((x,-1.52,0),(x,-1.52,3.98))
    for i in range(13):
        rod((4.91,.13,3.65+i*.082),(6.53,.13,3.65+i*.082),.014)
    for x in [4.95,5.74,6.49]:
        rod((x,.13,3.65),(x,.13,4.76))
    box('Flat roof',6.4,.91,6.91,3.04,2.6,.14,charcoal)
    section('Brown rain cover',origin=(7.14,-1.75,3.74),pitch=atan2(3.07,2.55))
    box('Tin roof',0,2,0,1.44,4.05,.067,'654e40')
    for x in row(0,1.43,14):
        box('Seam',x,2,.036,.027,4.03,.029,'806958')
    for x in [-.7,.7]:
        box('Flashing',x,2,-.064,.05,4.04,.148,rust)
    section('Water and LPG racks')
    for x,c in [(5.25,'578aad'),(5.95,'cf3547')]:
        for dx in [-.32,.32]:
            for y in [-.345,.22]:
                rod((x+dx,y,.26),(x+dx,y,1.47),.022,white)
        for j in range(3):
            h=.28+j*.4
            box('Shelf',x,-.04,h,.655,.59,.036,white)
            for dx in [-.144,.144]:
                tube('Bottle',(x+dx,-.064,h+.02),(x+dx,-.064,h+.35),.128,c,9,satin,.101)
            rod((x-.32,-.347,h+.22),(x+.32,-.347,h+.22),.014,white)
    section('Outdoor seating')
    box('Roof',-6.778,-4.88,2.81,2.37,8.53,.112,'8d8579')
    for x in [-7.86,-5.67]:
        for y in [-8.99,-6.19,-3.4,-.68]:
            rod((x,y,0),(x,y,2.78),.046,ivory)
            rod((x,y,2.68),(x+(.41 if x<-7 else -.41),y,2.84),.035,ivory)
        for z in [.37,1.04,2.68]:
            rod((x,-9.1,z),(x,-.61,z),.037,walnut if z==1.04 else charcoal)
    for x in row(-6.74,2.29,22):
        box('Ridge',x,-4.88,2.88,.033,8.46,.04,silver)
    wall(-6.76,-9.04,.19,2.33,.21,.4)
    box('Timber counter',-5.89,-4.87,.96,.57,7.71,.073,walnut)
    for y in row(-4.81,7.3,7):
        box('Stool',-6.53,y,.60,.37,.39,.07,walnut)
        rod((-6.53,y,0),(-6.53,y,.58),.076)
    for x in [-4.9,2.5,5.95]:
        box('Table',x,-.54,1.15,.86,.52,.059,walnut)
        for s in (-1,1):
            rod((x+s*.34,-.54,.27),(x+s*.34,-.54,1.13))
    for cx,cy in [(6.92,-9.92),(-5.13,-8.71)]:
        box('Foot',cx,cy,.027,.4,.4,.05,black)
        tube('Cone',(cx,cy,.05),(cx,cy,.65),.18,orange,12,r2=.026)
        tube('Reflector',(cx,cy,.37),(cx,cy,.453),.102,white,12,r2=.08)
    box('Waste bin',7.45,-9.99,.425,.62,.62,.85,'e5ae28')
    box('Bin lid',7.45,-9.99,.886,.68,.68,.09,black)
    section('Promo billboard',origin=(7.45,-6.15,0),angle=-.44)
    for x in [-.54,.54]:
        rod((x,.07,0),(x,.07,4.3),.046,silver)
        promo(x,0,3.12,1.026,2.36,'YUMMY CHOICE' if x<0 else 'Glass Food')
    pole()


def tomoro():
    section('TOMORO • Concrete entrance')
    wall(0,2.59,-.12,10.97,5.71,.24,'Floor')
    wall(0,9.94,.085,10.92,9.47,.375,'Floor')
    wall(0,11.49,2.35,10.95,6.47,4.49)
    wall(-5.385,4.06,1.59,.19,8.36,3.42)
    wall(5.385,4.06,1.59,.19,8.36,3.42)
    for i in range(2):
        box('Entry riser',0,5.004+i*.23,.07+.067*i,2.87,.25,.14+i*.133,'494440')
    box('Deck facing',0,5.157,.085,10.89,.094,.36,'272423')
    for i in range(9):
        box('Bike bay',4.42,.174+i*.57,.011,1.67,.064,.012,ivory)
    for x in (-4.2,3.9):
        box('Bench',x,5.89,.76,2.05,.56,.33,'b48a64')
        for dx in (-.89,.89):
            box('Leg',x+dx,5.89,.48,.093,.49,.43,black)
    for x in [-2.58,2.62]:
        tube('Bin',(x,5.16,.29),(x,5.16,1.22),.175,silver,16,satin)
        tube('Opening',(x,5.16,1.22),(x,5.16,1.247),.169,black,16)
    glazing(.14,8.118,1.86,10.13,3.22,9,black)
    for x in [-.61,.61]:
        rod((x,8,1.18),(x,8,2.06),.024,silver)
    for x in [-2.6,2.6]:
        box('Bistro table',x,7.04,1.02,1.04,.58,.063,'9d6a47')
        rod((x,7.04,.29),(x,7.04,1.02),.065)
    box('Photo booth',-4.12,7,1.64,1.87,1.94,2.75,'25202a')
    panel('Curtain',-4.12,6.014,1.58,1.68,2.28,'47302c')
    promo(-4.43,5.978,1.985,.89,1.27,'PHOTO')
    box('Header',-4.12,5.98,2.92,1.93,.09,.208,ivory)
    letters('MEENIE BOX',-4.12,5.918,2.92,1.52,.141,black)
    for y in [1.1,2.7,4.3,6.9]:
        box('Track',0,y,3.06,10.73,.07,.09,silver)
        for x in row(0,8.28,6):
            rod((x,y,3.02),(x+.05,y-.05,2.88),.055,ivory)
            box('Lamp',x+.05,y-.05,2.873,.09,.086,.015,white,'Lights')
    section('Canopy truss')
    box('Ceiling',0,4.21,3.40,10.95,8.91,.21,'a59d8e')
    for y in [.12,3.8]:
        for z in [2.824,3.25]:
            box('Chord',0,y,z,10.9,.073,.062,'b1a591')
        for i in range(18):
            x = (i-9)*.60
            rod((x,y,2.823),(x,y,3.25),.023,silver)
            rod((x,y,2.823 if i%2 else 3.25),(x+.60,y,3.25 if i%2 else 2.823),.022,silver)
    for x in [-5.33,5.33]:
        box('Corner post',x,-.017,1.498,.16,.182,3.05,ivory)
    section('Raised fascia')
    box('Orange sign',0,-.02,3.981,11.0,.39,1.066,'d35c35')
    for x in row(0,11,3):
        for i in range(3):
            wall(x,-.046,2.936+i*.208,3.65,.37,.199)
    for x in [-5.48,-1.833,1.833,5.48]:
        box('Panel join',x,-.22,3.981,.015,.01,1.056,'a54829')
    letters('TOMORO',-1.917,-.304,3.999,3.94,.688,'fcfcfb','ariblk.ttf',depth=.157)
    letters('COFFEE',1.998,-.304,3.999,3.51,.676,'f9f8f3','ARIALN.TTF',depth=.157)
    box('Capping',0,-.031,4.543,11.06,.54,.074,silver)
    for s in [1,-1]:
        section('Clay roof',origin=(0,4.46,5.96),angle=pi if s==1 else 0,pitch=-.342)
        box('Clay tiles',0,2.2,0,10.6,4.63,.133,'94533c')
        for y in row(2.2,4.51,17):
            box('Course',0,y,.071,10.6,.06,.045,'79432e')
        for x in row(0,10.6,58):
            box('Tile ridge',x,2.2,.072,.057,4.58,.044,'ad684f')
    section('Cat mural',origin=(-5.273,0,0),angle=pi/2)
    graphic('Black cat',0,[(.47,.63),(.48,2.41),(.89,2.14),(1.44,2.15),(1.83,2.54),
                           (1.94,1.49),(2.14,1.05),(2.14,.64)],'100f18')
    graphic('Eye',-.012,[(1.18,1.84),(1.48,1.905),(1.374,1.731)],ivory)
    curve=[(1.96,1.24),(2.15,1.56),(2.38,1.61),(2.51,1.51),(2.51,1.35),(2.38,1.29),
           (2.265,1.354),(2.24,1.61),(2.36,1.995),(2.54,2.192),(2.727,2.252),(2.92,2.15)]
    pts=[(x,-.017,z) for x,z in curve]
    run(pts,pts[1:],'110e18',.054)
    letters('@',3.49,-.01,2.033,.523,.509,orange)
    letters('TOMOROCOFFEE',5.923,-.014,2.02,4.128,.479,black,'ARIALNB.TTF')
    letters('“Emang Boleh se-TOMORO itu...?”',5.74,-.015,1.26,4.367,.246,black,'ARIALN.TTF')
    section('Rolling iron gate')
    wall(-7.32,4.11,-.138,3.72,8.64,.24,'Floor')
    box('Passage',-7.32,.92,1.84,3.78,.12,3.72,'0c0e10')
    wall(-7.32,2.81,4.244,3.75,6.12,1.04)
    for i in range(28):
        x=-9.16+i*.134
        box('Picket',x,-.113,1.65,.052,.107,3.31,'2a2d31',satin)
    for z in [.12,1.883,2.73,3.24]:
        box('Gate rail',-7.33,-.186,z,3.73,.105,.075,black)
    for x in [-9.153,-7.33,-5.54]:
        box('Gate post',x,-.195,1.7,.105,.122,3.52,black)
    box('Latch',-7.33,-.286,1.202,.26,.083,.123,silver)
    wall(6.227,4.154,1.76,1.39,8.1,3.77)
    section('Street blade',origin=(5.81,-.75,0),angle=pi/2)
    rod((0,0,0),(0,0,4.92),.063,black)
    tube('Sign case',(0,-.082,4.0),(0,.082,4.0),.77,'3b2a22',36)
    for sign in [1,-1]:
        section('Blade badge',origin=(5.81,-.75,0),angle=sign*pi/2)
        disc('Coffee',0,-.096,4,.728,.728,'e25d37',40)
        letters('TOMORO',0,-.103,4.074,1.163,.252,white,'ariblk.ttf')
        letters('C O F F E E',0,-.103,3.812,.793,.126,white)


name=sys.argv[-1]
if name=='Indomaret':
    indomaret()
    eye,target,lens = (-5.95,-24.6,3.12),(1.2,-3.7,3.37),29
else:
    assert name=='Tomoro'
    tomoro()
    eye,target,lens = (-.45,-14.65,2.05),(-1.48,1.1,2.28),29
mapped_batches()
du.export(name+'-DU95',name,eye,target,lens,20)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/(name+'-DU95.blend')),load_ui=False)
du.scene = bpy.context.scene
# Only the game export needs merged UV batches. Keep the editable originals.
for obj in list(du.scene.objects):
    if obj.hide_render and obj.name.startswith('DU95-'):
        bpy.data.objects.remove(obj, do_unlink=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/(name+'-DU95.blend')),compress=True)
du.scene.cycles.samples = 6
du.scene.render.filepath=str(ROOT/(name+'-DU95.png'))
bpy.ops.render.render(write_still=True)
