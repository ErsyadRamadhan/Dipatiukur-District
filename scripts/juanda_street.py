"""Street details for the Juanda shopfronts, hospital and flyover, in metres."""
from contextlib import contextmanager
import json
from math import ceil, cos, pi, sin, tau
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import du_blender as model
from dago_kit import (ROOT, A, C, D, F, G, H, K, L, M, N, R, S, T, W, block, box, crown_mesh, disc, export, front,
                      graphic, lantern, leaves, letters, lots, panel, part, plant, pos, row,
                      section, shade, solid, tube)


@contextmanager
def facing(x, y, z, yaw, flat=False):
    """Orient a group of details in the current collection, e.g. a hanging sign."""
    saved = model.base, model.u, model.v, model.up
    model.base = pos(x, y, z)
    model.u = Vector((cos(yaw), sin(yaw), 0))
    model.v = Vector((0, 0, -1)) if flat else Vector((-sin(yaw), cos(yaw), 0))
    model.up = model.u.cross(model.v)
    try:
        yield
    finally:
        model.base, model.u, model.v, model.up = saved


@contextmanager
def oriented_site(x, back, angle):
    """Align a group of structures and their footprints to the same site axes.

    Apply a rigid transform after modelling so that objects with their own
    facing (doors, signs, bikes) stay aligned. The exporter batches vertex
    positions, so bake rotation into unique meshes but keep crowns linked.
    """
    lot = lots[-1]
    keys = ('solids', 'buildings', 'cars', 'crowns')
    start = {key: len(lot.get(key, ())) for key in keys}
    first = len(model.parts)
    origin = model.base.copy()
    previous = set(model.collection.objects)
    yield
    rotation = Matrix.Rotation(angle, 4, 'Z')
    target = origin + Vector((x, back, 0))
    for obj, _ in model.parts[first:]:
        obj.location = target + rotation @ (obj.location - origin)
        obj.data.transform(rotation)
    for obj in model.collection.objects:
        if obj not in previous and obj.data == crown_mesh:
            obj.location = target + rotation @ (obj.location - origin)
            obj.rotation_euler.z += angle

    c, s = cos(angle), sin(angle)
    def point(a, b):
        return round(x + c*a - s*b, 3), round(back + s*a + c*b, 3)

    for key in keys:
        for item in lot.get(key, ())[start[key]:]:
            if key in ('buildings', 'cars'):
                item['x'], item['back'] = point(item['x'], item['back'])
                item['yaw'] = round(item.get('yaw', 0) + angle, 6)
            else:
                item[:2] = point(*item[:2])
                if len(item) == 4:
                    item.append(0)
                item[-1] = round(item[-1] + angle, 6)


def strip(name, x0, x1, y, depth, z, color):
    # Split the paving into short chords so it follows the street grade.
    n = max(1, ceil((x1-x0)/3))
    points = [pos(x0+(x1-x0)*i/n, v, z) for i in range(n+1) for v in (y, y+depth)]
    part(name, points, [(i,i+2,i+3,i+1) for i in range(0,2*n,2)], color)


def curb(a, b):
    n = ceil(b-a)
    for i, x in enumerate(row((a+b)/2, b-a, n)):
        block(x, -4.126, -.045, (b-a)/n, .165, .148, '383839' if i%2 else 'e2e0d8')


def walk(a, b, edge=-4.05):
    strip('Andesit', a, b, edge, -edge+.01, .014, 'a49d92')
    for i in range(1, 6):
        if -.68*i > edge:
            strip('Nat ubin', a, b, -.68*i, .016, .016, '857e77')
    for i, x in enumerate(row((a+b)/2, b-a, ceil((b-a)/.93))):
        block(x, edge/2, .017, .16 if i%5==0 else .014, -edge, .004,
              'c7bfb3' if i%5==0 else '8a857c')
    if edge == -4.05:
        curb(a,b)


def plot(key, a, b, title='', entry=None, depth=32, pavement=True):
    """X is distance down Juanda; Y is the setback from the back of the footpath."""
    section(key, origin=(0,front,0))
    lots.append(dict(id=key, start=a, end=b, title=title, depth=depth,
                     entry=round(entry-(a+b)/2,3) if entry else 0,
                     solids=[], buildings=[]))
    if pavement:
        walk(a,b)
        court(a,b,depth)


def court(a,b,depth, start=0):
    n = ceil((depth-start)/4)
    for j in range(n):
        strip('Paving',a,b,start+(depth-start)*j/n,(depth-start)/n,.009,
              ['908b7e','8b867c','8e8a80','918c81'][j%4])


def inset_kerb(points):
    # The same profile cuts the game's sidewalk and lowers its physics surface.
    lots[-1]['kerb']=[[round(x,3),round(y,3)] for x,y in points]


def building(key,x,y,w,d,h,color,roof=None):
    # These volumes also drive the HUD footprints, occluders and solid walls.
    lots[-1]['buildings'].append(dict(id=key, x=x, back=round(y+d/2,3), width=w, depth=d,
                                       height=h, color=color, roof=roof or ''))
    box(key,x,y+d/2,h/2-.12,w,d,h+.24,color)


def local_plan(*, local=False):
    # The game uses offsets from each parcel centre. The .blend stays in metres.
    for lot in lots:
        # West-facing strips are drawn around each parcel's own origin.
        if local:
            continue
        mid = (lot['start']+lot['end'])/2
        for item in lot['solids'] + lot.get('crowns',[]):
            item[0] = round(item[0]-mid,3)
        for item in lot['buildings'] + lot.get('cars',[]):
            item['x'] = round(item['x']-mid,3)
    return dict(front=front,lots=lots)


def parked(x,back,color,yaw=0,length=4.45):
    lots[-1].setdefault('cars',[]).append(
        dict(x=round(x,3),back=round(back,3),length=length,color=color,yaw=round(yaw,5)))


def parking(x,y,count,pitch=2.62,depth=4.68):
    for i in range(count+1):
        t=x+pitch*(i-count/2)
        block(t,y,.019,.064,depth,.012,'e4bd64')
        if i != count:
            block(t+pitch/2,y+depth/2-.48,.069,1.25,.16,.135,'bbb8ad')
            block(t+.29,y-depth/2,.019,.52,.064,.012,'e4bd64')


def cone(x,y):
    block(x,y,.044,.35,.35,.07,K)
    tube('Kerucut',(x,y,.08),(x,y,.71),.151,'f15a22',9,r2=.045)
    for z in [.25,.49]:
        r=.157-(z-.08)*.167
        tube('Reflektor',(x,y,z),(x,y,z+.092),r,W,9,r2=r-.015)


def ball(x,y=-3.49):
    tube('Bola batu',(x,y,.012),(x,y,.165),.12,D,10,r2=.27)
    tube('Bola batu',(x,y,.165),(x,y,.37),.27,'4b4947',10,r2=.286)
    tube('Bola batu',(x,y,.37),(x,y,.54),.286,'535250',10,r2=.168)
    tube('Bola batu',(x,y,.54),(x,y,.59),.168,'5a5956',10,r2=.05)
    solid(x,y,.48,.48)


def bench(x,y=-2.7):
    box('Bangku batu',x,y,.255,1.86,.51,.48,'343231')
    block(x,y,.5,1.94,.53,.064,'635e58')
    solid(x,y,1.86,.51)


def terrace(x,y):
    tube('Kaki meja',(x,y,0),(x,y,.708),.046,K,8)
    tube('Meja',(x,y,.708),(x,y,.763),.453,'ac8462',16)
    tube('Alas',(x,y,.018),(x,y,.056),.32,K,10)
    for a in [.14,2.17,4.17]:
        def v(u,t,h):
            return (x+cos(a)*(.93+t)-sin(a)*u,y+sin(a)*(.93+t)+cos(a)*u,h)
        for s in [-1,1]:
            for t in [-1,1]:
                tube('Kursi',v(s*.24,t*.24,.016),v(s*.24,-t*.175,.437),.016,K,4)
            tube('Kursi',v(s*.245,-.2,.44),v(s*.245,.2,.44),.021,K,4)
        for u in row(0,.51,8):
            tube('Anyaman',v(u,-.2,.45),v(u,.18,.44),.014,K,4)
            tube('Sandaran',v(u,.18,.44),v(u,.31,.82),.014,K,4)
        for t,z in [(-.2,.44),(.18,.44),(.31,.825)]:
            tube('Kursi',v(-.246,t,z),v(.246,t,z),.021,K,4)
    solid(x,y,2.08,1.87)


def bed(x,w,y=-3.19):
    box('Bedeng',x,y,.061,w,1.5,.115,'574b37')
    for t in (-.74,.74):
        block(x,y+t,.098,w,.068,.13,'79766a')
    for i,u in enumerate(row(x,w,max(1,int(w/1.22)))):
        leaves(u,y+.12*cos(i*2.8),.389,.82,.39+.08*cos(i))
        if i%3 == 0:
            plant(u+.13,y-.53,.78,.13,False)
    solid(x,y,w,1.34)


def palm(x,y,h):
    tube('Palem',(x,y,-.1),(x+.18,y,h),.19,'64503f',10,r2=.125)
    for t in range(7):
        tube('Pelepah',(x+.18,y,h-t*.119),(x+.18,y,h-t*.119+.11),.184,M,8,r2=.158)
    for i in range(19):
        a=i*2.4
        length=1.72+.54*cos(i*.59)
        rise=.75+.5*sin(i*3.4)
        def frond(t,r):
            d=length*t
            return pos(x+.18+cos(a)*d-r*sin(a),y+sin(a)*d+r*cos(a),
                       h+rise*sin(t*2.16)-(i%4)*.55*t*t-abs(r)*.83)
        pts=[frond(j/5,r*.19*(1-abs(j/5-.46)*1.56)) for j in range(6) for r in [-1,0,1]]
        faces=[(j,j+3,j+4,j+1) for j in range(15) if j%3!=2]
        part('Daun palem',pts+pts,faces+[tuple(t+len(pts) for t in f[::-1]) for f in faces],
             (F,L,'657238','507040')[i%4])


def signal(x,y):
    tube('Tiang',(x,y,0),(x,y,3.72),.057,'43454a',8)
    box('APILL',x,y,3.16,.34,.34,1.03,K)
    for z,c in [(2.835,'22604b'),(3.155,'603e1d'),(3.475,'d83a2c')]:
        for s in [-1,1]:
            tube('Lampu',(x+.17*s,y,z),(x+.19*s,y,z),.118,c,10)
            block(x+.246*s,y,z+.131,.185,.28,.036,K)
    solid(x,y,.18,.18)


def scooter(x,y,a,i):
    # A skewed row at the corner leaves the full lane on Hasanudin open.
    def v(u,t,h):
        return (x+cos(a)*u-sin(a)*t,y+sin(a)*u+cos(a)*t,h)
    def panel_box(name,t,z,w,d,h,c,lean=0):
        verts=[pos(*v(u*w/2,t+r*d/2+s*lean/2,z+s*h/2)) for s in [-1,1]
               for u,r in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        part(name,verts,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],c)
    color=[K,'575d68','a64338','f9f6ec','1e2531','273740'][i%6]
    for t in [-.585,.585]:
        tube('Ban',v(-.077,t,.25),v(.077,t,.25),.248,'1f2021',10)
        tube('Velg',v(-.082,t,.25),v(.082,t,.25),.137,'756f6c',8)
    panel_box('Rangka',.08,.369,.36,1.1,.18,K)
    panel_box('Jok',.317,.786,.403,.78,.138,K,.035)
    panel_box('Bodi',.327,.578,.437,.896,.249,color,.104)
    panel_box('Tameng',-.489,.649,.416,.23,.54,color,.264)
    panel_box('Headlamp',-.505,.791,.268,.066,.115,'c0cacc',.047)
    panel_box('Stoplamp',.79,.68,.196,.06,.091,R)
    panel_box('Plat',.814,.572,.247,.036,.115,K)
    tube('Setang',v(-.316,-.377,.971),v(.316,-.377,.971),.036,D,6)
    for u in [-.24,.24]:
        tube('Spion',v(u,-.377,.971),v(u*1.34,-.4,1.167),.012,D,4)
        tube('Kaca',v(u*1.34,-.423,1.167),v(u*1.34,-.38,1.167),.061,K,6)
    if i%3:
        tube('Helm',v(-.2,-.286,.989),v(-.2,-.286,1.16),.137,
             ['3d525b','e3dbcf','4b8156','232632'][i%4],8,r2=.082)


def bikes(x,y,n):
    for i,u in enumerate(row(x,n*.837,n)):
        scooter(u,y+.06*sin(i),.23+.07*cos(i),i)
    solid(x,y,n*.837,1.62)

def dark_glass(x,y,z,w,h,n,frame=K):
    # Slim mullions in front of alternating panes. Narrow diagonal sky reflections
    # read through the overhang without another reflective render pass.
    panel('Interior',x,y,z,w,h,'1c2426')
    step=w/n
    for i,u in enumerate(row(x,w,n)):
        p=step/2-.032
        panel('Kaca',u,y-.013,z,2*p,h-.08,('293538','344044','283538','293a3e')[i%4],'Satin')
        v=z+h*(.14+.08*sin(i*2.3))
        pts=[(u-p,v),(u+p,v+step*.085),(u+p,z+h/2-.05),(u-p,z+h/2-.05)]
        part('Pantulan',[pos(a,y-.02,b) for a,b in pts],[(0,1,2,3)],
             ('435659','496065','405156')[i%3],'Satin')
    for i in range(n+1):
        block(x-w/2+i*step,y-.052,z,.066,.11,h+.07,frame)
    for t in [-.5,.29,.5]:
        block(x,y-.058,z+h*t,w+.068,.104,.07,frame)


def tiled_gable(x,y,z,w,d,h,wall=W,tile='9e533b',trim=W):
    a=w/2
    graphic('Gunungan',y,[(x-a,z),(x+a,z),(x,z+h)],wall)
    for s in [-1,1]:
        pts=[(x+s*t*a,v,z+h*(1-t)+.065) for v,t in [(y-.38,0),(y-.38,1),(y+d,1),(y+d,0)]]
        part('Genteng',[pos(*p) for p in pts],[(0,1,2,3) if s>0 else (3,2,1,0)],tile)
        tube('Bingkai gevel',(x+s*(a+.09),y-.405,z),(x,y-.405,z+h+.07),.145,trim,4)
    block(x,y-.195,z,w+.12,.48,.15,trim)
    block(x,y-.026,z+.23,w*.83,.07,.07,C)


def poster(x,y,z,w,h,i):
    """Small framed fashion illustrations separated from the window behind."""
    box('Bingkai',x,y,z,w,.11,h,'252527')
    u=y-.068
    panel('Latar',x,u,z,w-.096,h-.12,('68564f','394147','5b4f48','415259')[i%4])
    panel('Lampu foto',x,u-.006,z+.02,w*.65,h-.22,('886d5e','596571','937d72','607778')[i%4])
    def sil(coords,c,j):
        graphic('Mode',u-.011-j*.005,[(x+s*w,z+t*h) for s,t in coords],c)
    sil([(-.14,.01),(.11,.01),(.2,-.39),(.074,-.39),(0,-.12),(-.095,-.39),(-.17,-.39)],'242932',0)
    sil([(-.07,.26),(-.23,.2),(-.29,-.04),(-.2,-.06),(-.135,.08),(-.166,-.07),
         (.17,-.07),(.135,.13),(.28,.053),(.25,.19),(.1,.26)],('e7d6b8','7b9fc0','483541','d1b6a0')[i%4],1)
    disc('Rambut',x,u-.03,z+h*.303,w*.123,h*.078,'2c2121',9)
    disc('Wajah',x+.013,u-.035,z+h*.286,w*.081,h*.051,'deab87',9)
    panel('Caption',x,u-.046,z-h*.42,w*.67,h*.018,H)


def wall(a,b,y=.125):
    n=ceil((b-a)/3.94)
    for i,u in enumerate(row((a+b)/2,b-a,n)):
        w=(b-a)/n
        for j in range(4):
            box('Batu andesit',u,y,.235+j*.24,w,.225,.238,
                ('695f55','5a554d','625c54','73695e')[(i+j*3)%4])
        block(u,y,.09,w,.31,.18,'363631')
        block(u,y,1.105,w,.255,.068,'857971')
    for i in range(n+1):
        u=a+(b-a)*i/n
        block(u,y,.607,.276,.31,1.28,'353434')
        block(u,y,1.257,.332,.354,.095,'494741')
    solid((a+b)/2,y,b-a+.28,.34)


def pillar(x,y=.16):
    box('Pilar batu',x,y,1.072,.53,.53,2.14,'ad9e8c')
    block(x,y,.123,.6,.6,.25,'594d42')
    for h,w,c in [(2.11,.61,'625e51'),(2.205,.56,'c8b8a3'),(2.33,.448,'b4a389')]:
        block(x,y,h,w,w,.131,c)
    tube('Lampu',(x,y,2.35),(x,y,2.69),.164,'e1ca8f',4,r2=.2)
    tube('Atap',(x,y,2.69),(x,y,2.82),.293,'3d3831',4,r2=.09)
    solid(x,y,.59,.59)


def cable(a,b,y,z):
    # Shallow sag between poles, split to keep the cable on the same grade.
    for dz in [0,.163]:
        line = [(a+(b-a)*t/8,y+dz,z+dz-.39*sin(pi*t/8)) for t in range(9)]
        for p,q in zip(line,line[1:]):
            tube('Kabel',p,q,.016,'292628',4)
    tube('Tiang utilitas',(a,y,-.04),(a,y,z+.52),.087,D,7,r2=.071)
    block(a,y,z+.146,.11,.84,.08,'524639')
    solid(a,y,.176,.176)


def bake_ao(mesh, colors):
    # Small-scale ambient occlusion around reveals, canopy returns and cornices.
    # Store it in vertex colours once rather than sampling it per frame.
    if not mesh.name.endswith('-Matte'):
        return None
    vertices = [v.co.copy() for v in mesh.vertices]
    faces = [tuple(p.vertices) for p in mesh.polygons]
    tree = BVHTree.FromPolygons(vertices,faces)
    attr = mesh.color_attributes.new('Color','BYTE_COLOR','CORNER')
    for f in mesh.polygons:
        n=f.normal
        if not n.length:
            continue
        a=n.orthogonal().normalized()
        b=n.cross(a)
        rays=[(n*.72+a*cos(t*2.4)+b*sin(t*2.4)).normalized() for t in range(6)]
        for loop in f.loop_indices:
            i=mesh.loops[loop].vertex_index
            origin=vertices[i].lerp(f.center,.043)+n*.005
            strength=1
            for ray in rays:
                d=tree.ray_cast(origin,ray,1.35)[3]
                if d is not None:
                    strength-=.085*(1-d/1.35)
            r,g,bv,_=colors[i]
            attr.data[loop].color=(r*strength,g*strength,bv*strength,1)
    return attr


def export_street(name, eye, target, lens=33, distance=40, *, local=False):
    export('Dago-'+name,'Juanda',eye,target,lens,distance,
           by_section=True,bake=bake_ao)
    plan=local_plan(local=local)
    data=',\n'.join('  '+json.dumps(lot,ensure_ascii=False) for lot in plan['lots'])
    (ROOT/f'src/lab3d/dago{name}Lots.json').write_text(
        '{"front": '+str(plan['front'])+', "lots": [\n'+data+'\n]}\n',encoding='utf-8')
