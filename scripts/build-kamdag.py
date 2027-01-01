"""Build the two-storey Kamdag courtyard, CodeLabs and the route to Dago.

blender -b --factory-startup --python-exit-code 1 -P scripts/build-kamdag.py
"""
from pathlib import Path
import json
from math import cos, pi, sin, tau
import sys
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
from dago_kit import ROOT, box, disc, export, graphic, letters, panel, row, section, tube
from juanda_street import bake_ao, facing
from kamdag_classrooms import (BLUE, CREAM, DARK, HIGH, METAL, NAVY, TILE, UP, WHITE, WOOD,
                               louvres, slab, upper_floor, window)
from kamdag_layout import BOARDS, CODELABS, LEFT, RAMP, RIGHT, WC, WC_DOORS, site_plan, solid
from kamdag_yard import ground, yard

plan=site_plan()


def column(x,z):
    for r1,r2,h1,h2,c in [(.231,.231,.008,.082,CREAM),(.215,.17,.082,.179,WHITE),
                           (.156,.135,.179,3.097,WHITE),(.14,.18,3.097,3.173,CREAM),
                           (.191,.201,3.173,3.242,WHITE),(.224,.224,3.242,3.41,'dfd8c6')]:
        tube('Pilar serambi',(x,-z,h1),(x,-z,h2),r1,c,16,'Matte',r2)
    for i in range(12):
        c,s=cos(tau*i/12),sin(tau*i/12)
        tube('Alur pilar',(x+c*.155,-z+s*.155,.211),(x+c*.134,-z+s*.134,3.067),
             .009,'d5d1c5',4)
    solid(plan,'column-'+str(x),x-.181,x+.181,z-.181,z+.181)


def studio():
    # Faceted blue entrance, three original poster miniatures and inset monitor.
    with facing(34.268,-60.619,.06,pi):
        panel('Dinding studio',0,0,1.658,4.807,3.353,'393d48')
        graphic('Kaca biru',-.012,[(-2.39,0),(-1.335,0),(-.411,1.371),(-1.382,3.294),
                                 (-2.39,3.294)],'143865')
        graphic('Pintu',-.019,[(-2.39,0),(-1.44,0),(-.523,1.371),(-1.461,3.294),
                               (-2.39,3.294)],'2961a6')
        box('Layar',-1.425,-.037,1.384,.748,.076,.421,DARK)
        panel('Piksel',-1.425,-.083,1.395,.68,.343,'0c2133','Satin')
        letters('UNIKOM',.851,-.025,2.86,1.231,.218,WHITE)
        letters('ANIMATION STUDIO',.871,-.025,2.515,2.772,.217,WHITE)
        box('Bingkai',.914,-.025,1.455,2.849,.056,1.529,'244f8b')
        for i,(title,c,bg,sky) in enumerate([('LANGIT','844050','d38f6d','f9e5a5'),
                                              ('PAGI','975426','dbad49','fceabe'),
                                              ('HUJAN','403463','5e729d','e8c1c7')]):
            x=.021+.893*i
            panel('Poster',x,-.065,1.491,.797,1.247,bg)
            disc('Bulan',x+.064,-.072,1.751,.209,.209,sky,18)
            for j in range(2):
                h=1.352-.141*j
                graphic('Langit kota',-.084-.01*j,[(x-.39,.875),(x-.39,h),
                        (x-.243,h+.246),(x+.076,h-.023),(x+.183,h+.118),(x+.389,h-.031),
                        (x+.389,.875)],c if not j else DARK)
            letters(title,x,-.108,1.054,.598,.098,WHITE)
        box('Rak sepatu',-2.014,-.42,.246,.711,.428,.393,'212a3a')
        for h in (.229,.449):
            box('Rak',-2.015,-.471,h,.779,.444,.037,'705743')
            for x in (-2.24,-2.09,-1.946,-1.812):
                box('Sepatu',x,-.491,h+.078,.102,.257,.112,CREAM if x<-2 else DARK)
    solid(plan,'rack',35.88,36.683,59.926,60.73)


def lobby():
    section('KamdagLobby')
    a,b,c,d=WC[1],RIGHT[1],RIGHT[2],RIGHT[3]
    slab('Sayap lobi',a,b,60.7,d,-2.08,UP-.259)
    solid(plan,'lobby',a,b,60.601,d)
    slab('Serambi',a,b,c-.041,60.721,-2.08,.063,TILE)
    slab('Bibir teras',a,b,c-.113,c+.015,-.01,.066,'b77d5b')
    slab('Pita kantor',36.668,b,60.643,60.702,.063,.842,NAVY)
    slab('Pita selatan',a,b,d-.003,d+.04,-.001,.84,NAVY)
    slab('Lis',a,b,c-.143,c+.092,UP-.381,UP-.282,'dbd7c5')
    for x in (32.904,36.71,40.45,44.03):
        column(x,c+.293)
        box('Lampu kanopi',x,-59.62,UP-.283,.186,.186,.067,'fffaf1','Lights')
    for x in (41.37,43.22):
        with facing(x,-60.59,1.681,pi):
            window(1.392,1.744,3,WOOD,'283b41',False)
            louvres(0,-.048,1.22)
    with facing(38.518,-60.612,.065,pi):
        panel('Lobi',0,0,1.331,3.168,2.672,'334345','Satin')
        for u in row(0,3.124,4):
            panel('Kaca pintu',u,-.012,1.104,.758,2.178,'4f5d56' if abs(u)>.7 else '344446','Satin')
            panel('Kaca atas',u,-.018,2.443,.76,.419,'263438')
        for u in (-1.578,-.788,0,.788,1.578):
            box('Kusen',u,-.039,1.346,.031,.066,2.697,METAL,'Satin')
        for h in (.111,1.015,2.238,2.674):
            box('Lis pintu',0,-.067,h,3.176,.042,.076 if h==1.015 else .038,'c5c4b4','Satin')
        for u in (-.084,.084):
            tube('Pegangan',(u,-.14,.824),(u,-.14,1.562),.021,'dcddd8',8,'Satin')
        box('Plakat',-1.894,-.03,1.873,.48,.12,.738,NAVY)
        disc('Lambang',-1.894,-.092,1.918,.184,.191,'d5ae47')
        disc('Lingkaran',-1.894,-.095,1.918,.124,.126,NAVY)
        letters('UNIKOM',-1.894,-.101,1.671,.393,.074,WHITE)
    studio()
    for x in (36.819,40.391):
        box('Alas kerucut',x,-57.946,.054,.401,.403,.068,'50382e')
        for h,t,c in ((.081,.384,'de6e35'),(.384,.504,WHITE),(.504,.679,'da5a2b')):
            tube('Kerucut',(x,-57.946,h),(x,-57.946,t),.17-h*.215,c,12,r2=.17-t*.215)
        solid(plan,'cone-'+str(x),x-.168,x+.168,57.778,58.114)


def north_wing():
    section('KamdagNorth')
    a,b,c,d=LEFT
    slab('Ruang bawah',a,b,c,d,-2.081,UP-.26)
    slab('Pita bawah',a-.05,a,c,d,-.037,.762,NAVY)
    slab('Pita bawah',a,b,d,d+.044,-.04,.764,NAVY)
    slab('Pita bawah',b,b+.052,c,d+.044,-.021,.764,NAVY)
    solid(plan,'north-wing',a-.06,b+.06,c,d+.05)
    for z in row((c+d-1.41)/2,d-c-1.48,5):
        with facing(a-.044,-z,1.787,-pi/2):
            window((d-c-1.48)/5-.165,1.776,4)
    with facing(a-.079,-d+.793,2.518,-pi/2):
        box('Petunjuk kelas',0,0,0,1.167,.1,.42,NAVY)
        letters('KELAS L2',0,-.057,.003,.967,.161,WHITE)
    with facing(a-.088,-(c+d)/2+.705,2.989,-pi/2):
        box('Papan',0,0,0,4.433,.08,.504,NAVY)
        letters('KAMPUS DAGO   /   KELAS',0,-.056,.011,3.915,.214,WHITE)
    for x in (29.98,33.58):
        with facing(x,-d-.04,1.774,0):
            window(3.023,1.746,4)
    for z in row((c+d)/2,d-c-.25,4):
        with facing(b+.043,-z,1.797,pi/2):
            window((d-c-.25)/4-.186,1.772,5)


def codelabs():
    section('KamdagCodeLabs')
    for i,(a,b,c,d) in enumerate(CODELABS):
        solid(plan,'code-'+str(i),a,b,c,d)
        slab('CodeLabs',a,b,c,d,-1.14,UP+HIGH)
        for h,t in [(-1.05,.742+ground(a)),(3.146,3.941)]:
            slab('Pita samping',a,b,c-.046,c,h,t,BLUE)
            if i==0:
                slab('Pita halaman',a-.062,a,c,RIGHT[2],h,t,NAVY)
            elif c<CODELABS[i-1][2]:
                slab('Pita halaman',a-.062,a,c,CODELABS[i-1][2],h,t,NAVY)
            else:
                slab('Pita balik',a,a+.04,CODELABS[i-1][2],c,h,t,NAVY)
        for level in (1.792+ground(a),5.239):
            with facing((a+b)/2,-c+.055,level,pi):
                window(b-a-.38,1.73,4 if b-a>3 else 2,glass='767462')
            if not i:
                with facing(a-.048,-(c+RIGHT[2])/2,level,-pi/2):
                    window(RIGHT[2]-c-.65,1.72,5,glass='706e5d')
    with facing(CODELABS[0][0]-.093,-54.924,3.073,-pi/2):
        box('Plakat CodeLabs',0,0,0,3.833,.125,.579,NAVY)
        letters('UNIKOM  CodeLabs',0,-.072,.016,3.275,.286,WHITE)
    for x,z in [(47.87,48.25),(51.68,45.55)]:
        with facing(x,-z,3.7,pi):
            box('Unit AC',0,-.24,0,.794,.445,.54,'c8c8c3')
            for u in row(-.082,.532,11):
                panel('Kisi',u,-.469,0,.017,.454,DARK)
            for u in (-.292,.292):
                box('Braket',u,-.208,-.302,.046,.55,.063,METAL)
            tube('Saluran',(.388,-.208,.013),(.635,-.208,.013),.024,CREAM,6)
            tube('Saluran',(.635,-.208,.013),(.635,-.208,-.833),.024,CREAM,6)
    for x in (33.44,37.06,40.58,43.25,47.1,50.38,53.39):
        with facing(x,-67.245,1.75,0):
            window(2.419,1.663,4)


def context():
    # In the game these are supplied by the parking deck and the five hinged WC doors.
    from math import atan2
    from du_blender import parts
    count=len(parts)
    section('KamdagContext')
    slab('Teras barat',17.2,WC[1],36.81,67.156,-2.061,0,TILE)
    slab('Lahan parkir',-24.8,17.2,36.811,67.156,-2.061,-.16,'a7a193')
    slab('Batas parkir',-24.8,WC[0],66.475,67.025,-2.064,2.49,'b7a68e')
    slab('Tutup batas',-24.8,WC[0],66.43,67.07,2.49,2.6,'b6b5aa')
    slab('Dinding tetangga',-24.8,WC[0],66.6,67.2,2.6,8.69,'928e86')
    slab('WC lantai dasar',*WC,-2.064,3.362)
    slab('Pita WC',WC[0]-.049,WC[0],WC[2],WC[3],0,.769,NAVY)
    slab('Kanopi WC',WC[0]-1.325,WC[0],WC[2]+.04,67.16,2.78,2.836,'78a7a7','Satin')
    for i,z in enumerate(WC[2]+v for v in WC_DOORS):
        with facing(WC[0]-.08,-z,1.181,-pi/2):
            box('Kusen WC',0,0,0,.9,.103,2.355,'39322d')
            panel('Pintu WC',0,-.056,0,.817,2.282,'473c35')
            panel('Tanda WC',0,-.061,.526,.19,.184,'264e94' if i<3 else 'c38b28')
            letters('WC',0,-.065,.529,.128,.058,WHITE)
            for j in range(5):
                panel('Kisi pintu',0,-.061,-.974+.042*j,.561,.018,DARK)
            box('Gagang',.301,-.106,-.133,.158,.05,.032,METAL,'Satin')
    # Context belongs to the .blend only. No repeated walls or roadway in GLB.
    del parts[count:]
    with bpy.data.libraries.load(str(ROOT/'Dago-Juanda.blend')) as (src,dst):
        assert 'pascasarjana' in src.collections
        dst.collections=['pascasarjana']
    lot=dst.collections[0]
    bpy.context.scene.collection.children.link(lot)
    lot.name='Juanda 162'
    transform=Matrix.Translation((38,-166,-RAMP['drop'])) @ Matrix.Rotation(atan2(167,77.5),4,'Z')
    # Linked objects have no evaluated world matrices until the view layer updates.
    bpy.context.view_layer.update()
    for obj in lot.all_objects:
        if not obj.parent:
            obj.matrix_world=transform @ obj.matrix_world
    from kamdag_views import juanda_arch
    juanda_arch(bpy.context.scene,ROOT,transform)
    section('Jalan Dago')
    with facing(38,-166,-RAMP['drop'],atan2(167,77.5)):
        box('Aspal',110,0,-.157,78,16,.161,'53545a')
        box('Median Juanda',110,0,.009,78,.791,.176,'847564')
        for x in range(74,148,6):
            box('Pemisah lajur',x,3.584,-.069,3.07,.126,.016,WHITE)
        for x in range(80,142,18):
            box('Lajur sepeda',x,7.256,-.072,2.416,1.142,.009,'49785e')
        for x in range(71,149,3):
            box('Marka',x,6.535,-.072,1.597,.118,.015,WHITE)
        for x in range(71,149):
            box('Kanstin',x,7.966,-.065,1,.083,.134,WHITE if x%2 else DARK)
    del parts[count:]


def lighting():
    # Diffusers above the desks and portico for the Blender views. Game meshes
    # use the fixtures' Lights material, so no extra real-time lights are needed.
    group=bpy.data.collections.new('KamdagLighting')
    bpy.context.scene.collection.children.link(group)
    def diffuser(x,z,h,power,w,d):
        lamp=bpy.data.lights.new('Plafon','AREA')
        lamp.energy=power
        lamp.shape='RECTANGLE'
        lamp.size=w
        lamp.size_y=d
        lamp.color=(1,.974,.92)
        obj=bpy.data.objects.new('Cahaya plafon',lamp)
        obj.location=(x,-z,h)
        group.objects.link(obj)
    for x,z,du,dv in BOARDS.values():
        diffuser(x+du*3,z+dv*3,UP+2.94,158,3.84,4.18)
        if dv>0:
            diffuser(x,z+7.65,UP+2.94,158,3.84,4.18)
    for x in (34.26,38.51,42.52):
        diffuser(x,59.51,3.24,44,3.17,1.42)
    diffuser(30.52,53.55,3.199,33,2.12,3.29)


def surface(mesh,colors):
    if mesh.name!='KamdagGround-Matte':
        return bake_ao(mesh,colors)
    for i,vertex in enumerate(mesh.vertices):
        x,y,h=vertex.co
        if h>.03 or h<-.79:
            continue
        u,v=x,-y
        shade=1
        for key,u1,u2,v1,v2 in plan['solids']:
            du=max(0,u1-u,u-u2)
            dv=max(0,v1-v,v-v2)
            dist=du*du+dv*dv
            if dist<.68:
                dark=.48 if 'bikes-' in key else .34
                shade=min(shade,1-dark*(1-dist/.68)**3)
        colors[i]=tuple(a*shade for a in colors[i][:3])+(1,)
    return None


def cameras():
    from kamdag_views import VIEWS, set_plan_camera
    scene=bpy.context.scene
    scene.frame_end=len(VIEWS)
    group=bpy.data.collections.new('Kamera Kamdag')
    scene.collection.children.link(group)
    for i,(label,x,z,h,u,v,t,lens) in enumerate(VIEWS,1):
        name=f'{i:02d} • {label}'
        cam=bpy.data.objects.new(name,bpy.data.cameras.new(name))
        group.objects.link(cam)
        cam.location=(x,-z,h)
        cam.rotation_euler=(Vector((u,-v,t))-cam.location).to_track_quat('-Z','Y').to_euler()
        if lens:
            cam.data.lens=lens
        else:
            set_plan_camera(cam)
        scene.timeline_markers.new(name,frame=i).camera=cam
    return VIEWS[0]


if __name__=='__main__':
    north_wing()
    lobby()
    codelabs()
    upper_floor(plan)
    yard(plan)
    context()
    lighting()
    _,x,z,h,u,v,t,lens=cameras()
    export('Kamdag','Kamdag',(x,-z,h),(u,-v,t),lens,9.5,by_section=True,bake=surface)
    # Small companion plan keeps collision volumes and clickable seats in lockstep.
    # One line per shape keeps the exported plan readable in version control.
    fields=[]
    for key,value in plan.items():
        if isinstance(value,list) and value and isinstance(value[0],list):
            encoded='[\n    '+',\n    '.join(json.dumps(item,ensure_ascii=False) for item in value)+'\n  ]'
        else:
            encoded=json.dumps(value,ensure_ascii=False)
        fields.append(f'  "{key}": {encoded}')
    data='{\n'+',\n'.join(fields)+'\n}\n'
    assert json.loads(data)==json.loads(json.dumps(plan))
    (ROOT/'src/lab3d/kamdagPlan.json').write_text(data,encoding='utf-8')
