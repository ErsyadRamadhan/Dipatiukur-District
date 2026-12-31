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
from kamdag_layout import (ANGLE, BOARDS, CODELABS, LEFT, ORIGIN, RAMP, local, site_plan,
                           solid, world)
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
    with facing(-6.013,-14.923,.06,pi):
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
    solid(plan,'rack',-4.417,-3.607,14.23,15.01)


def lobby():
    section('KamdagLobby')
    slab('Sayap lobi',-8.42,3.4,15,19.8,-2.08,UP-.26)
    solid(plan,'lobby',-8.42,3.4,14.89,19.8)
    slab('Serambi',-8.42,3.4,12.79,15,-2.08,.063,TILE)
    slab('Bibir teras',-8.42,3.4,12.73,12.86,-.01,.066,'b77d5b')
    slab('Pita kantor',-3.61,3.4,14.945,15.004,.063,.842,NAVY)
    slab('Pita belakang',-8.422,3.4,19.799,19.84,-.023,.841,NAVY)
    slab('Lis',-8.45,3.4,12.77,12.89,UP-.381,UP-.282,'dbd7c5')
    for x in (-4.97,-3.382,.686,3.135):
        column(x,13.129)
        box('Lampu kanopi',x,-14.037,UP-.283,.186,.186,.067,'fffaf1','Lights')
    for x in (1.365,2.704):
        with facing(x,-14.904,1.681,pi):
            window(1.135,1.744,3,WOOD,'283b41',False)
            louvres(0,-.048,1.22)
    with facing(-1.342,-14.916,.065,pi):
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
    for x in (-3.4,.657):
        box('Alas kerucut',x,-12.32,.054,.401,.403,.068,'50382e')
        for h,t,c in ((.081,.384,'de6e35'),(.384,.504,WHITE),(.504,.679,'da5a2b')):
            tube('Kerucut',(x,-12.32,h),(x,-12.32,t),.17-h*.215,c,12,r2=.17-t*.215)
        solid(plan,'cone-'+str(x),x-.177,x+.177,12.14,12.5)


def north_wing():
    section('KamdagNorth')
    a,b,c,_=LEFT
    slab('Sayap kelas',a,b,c,7.39,-2.08,UP-.26)
    solid(plan,'north-wing',a-.053,b+.063,c,7.396)
    slab('Pita bawah',a-.048,a,c,7.392,-.037,.765,NAVY)
    slab('Pita parkiran',b,b+.056,c,7.39,-.018,.759,NAVY)
    slab('Pita lorong',-10.52,b,7.383,7.44,-.018,.772,NAVY)
    for z in (-1.921,1.426,4.583):
        with facing(a-.034,-z,1.787,-pi/2):
            window(2.67,1.776,4)
        with facing(b+.038,-z,1.741,pi/2):
            window(2.916,1.744,5,glass='828574')
    with facing(a-.051,-6.641,2.33,-pi/2):
        box('Petunjuk kelas',0,0,0,1.358,.1,.421,NAVY)
        letters('KELAS L2',0,-.057,.003,1.041,.167,WHITE)
    with facing(a-.052,-1.453,2.989,-pi/2):
        box('Papan',0,0,0,4.433,.08,.504,NAVY)
        letters('KAMPUS DAGO   /   KELAS',0,-.056,.011,3.915,.214,WHITE)
    for x in (-8.719,-5.447):
        with facing(x,-7.419,1.774,0):
            window(2.931,1.746,4)
    for u in (-10.37,-3.905):
        box('Pilar bawah',u,-9.816,1.7,.269,.287,3.406,WHITE)
        box('Kaki biru',u,-9.816,.38,.279,.296,.776,NAVY)
        solid(plan,'pier-'+str(u),u-.139,u+.139,9.666,9.967)


def codelabs():
    # Each setback is a real corner. The upper 204 classroom cuts into the
    # back of the first three blocks, so it cannot share a solid box with L1.
    section('KamdagCodeLabs')
    for i,(a,b,c,d) in enumerate(CODELABS):
        solid(plan,'code-'+str(i),a,b,c,d)
        slab('CodeLabs L1',a,b,c,d,-1.14,UP-.26)
        if a<9:
            slab('CodeLabs L2',a,min(b,9),c,12.8,UP-.26,UP+HIGH)
        if b>9:
            slab('CodeLabs L2',max(a,9),b,c,d,UP-.26,UP+HIGH)
        for h,t in [(-1.05,.742),(3.146,3.941)]:
            if h<0:
                t+=ground(a)
            slab('Pita samping',a,b,c-.046,c,h,t,BLUE)
            if i<3:
                stop=CODELABS[i-1][2] if i else 12.8
                slab('Pita halaman',a-.062,a,c,stop,h,t,NAVY)
    for u,va,vb in [(3.4,7.2,12.8),(4.65,4.9,7.2),(7.22,3.15,4.9)]:
        for level in (1.792,5.239):
            with facing(u-.039,-(va+vb)/2,level,-pi/2):
                window(vb-va-.568,1.72,5 if u==3.4 else 2,glass='706e5d')
    for u in (8.984,12.371,15.877):
        for level in (1.789+ground(u),5.326):
            with facing(u,-3.11,level,pi):
                window(2.944,1.71,5,glass='767462')
    for x in (10.63,14.041):
        with facing(x,-3.076,3.7,pi):
            box('Unit AC',0,-.24,0,.794,.445,.54,'c8c8c3')
            for u in row(-.082,.532,11):
                panel('Kisi',u,-.469,0,.017,.454,DARK)
            for u in (-.292,.292):
                box('Braket',u,-.208,-.302,.046,.55,.063,METAL)
            tube('Saluran',(.388,-.208,.013),(.635,-.208,.013),.024,CREAM,6)
            tube('Saluran',(.635,-.208,.013),(.635,-.208,-.833),.024,CREAM,6)
    with facing(3.315,-9.997,3.073,-pi/2):
        box('Plakat CodeLabs',0,0,0,3.833,.125,.579,NAVY)
        letters('UNIKOM  CodeLabs',0,-.072,.016,3.275,.286,WHITE)
    for u in (4,5.9,7.9,10.2,13.35,16.5,19):
        for h in (1.699,5.233):
            with facing(u,-19.843,h,0):
                window(1.426 if u<8 else 2.118,1.663,3)
    # The foot of this side wall closes against the back of the ATM gallery.
    slab('Dinding servis',17.598,20.2,3.15,6.505,-1.025,UP-.71,'e3e0d6')
    solid(plan,'utility',17.6,20.2,3.15,6.5)


def place_site():
    """Bake the campus orientation into both the editable scene and GLB."""
    from du_blender import parts
    rotation=Matrix.Rotation(-ANGLE,4,'Z')
    for obj,_ in parts:
        obj.data.transform(rotation)
        x,z=world(obj.location.x,-obj.location.y)
        obj.location=(x,-z,obj.location.z)
    # The instanced leaf sprays have linked data and aren't batched in the GLB.
    for obj in bpy.data.collections['KamdagTrees'].objects:
        if obj.name.startswith('Leaf sprays'):
            x,z=world(obj.location.x,-obj.location.y)
            obj.location=(x,-z,obj.location.z)
            obj.rotation_euler.z-=ANGLE


def context():
    # In the game these are supplied by the parking deck and the four hinged WC doors.
    from math import atan2
    from du_blender import parts
    count=len(parts)
    section('KamdagContext')
    slab('Teras barat',17.2,29.8,36.81,67.156,-2.061,0,TILE)
    slab('Lahan parkir',-24.8,17.2,36.811,67.156,-2.061,-.16,'a7a193')
    with facing(ORIGIN[0],-ORIGIN[1],0,-ANGLE):
        slab('WC lantai dasar',-12.1,-8.42,12.8,19.8,-2.064,3.362)
        slab('Pita WC',-12.147,-12.1,12.801,19.798,0,.769,NAVY)
    for v in (14.15,15.45,17.55,18.85):
        x,z=world(-12.159,v)
        with facing(x,-z,1.181,-pi/2-ANGLE):
            box('Pintu WC',0,0,0,.85,.103,2.355,CREAM)
            panel('Panel',0,-.056,0,.786,2.21,'9baab5')
            letters('WC',0,-.061,.491,.392,.175,WHITE)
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
    section('Jalan Dago')
    with facing(38,-166,-RAMP['drop'],atan2(167,77.5)):
        box('Aspal',100,0,-.157,65,16,.161,'53545a')
        for x in range(69,132,3):
            box('Marka',x,6.535,-.072,1.597,.118,.015,WHITE)
        for x in range(69,132):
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
        diffuser(*world(x+du*4,z+dv*4),UP+2.94,158,3.84,4.18)
    for x in (-5.81,-1.3,2.142):
        diffuser(*world(x,13.889),3.24,44,3.17,1.42)
    diffuser(*world(-7.388,11.4),3.199,33,2.12,3.29)


def surface(mesh,colors):
    if mesh.name!='KamdagGround-Matte':
        return bake_ao(mesh,colors)
    for i,vertex in enumerate(mesh.vertices):
        x,y,h=vertex.co
        if h>.03 or h<-.79:
            continue
        u,v=local(x,-y)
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
    place_site()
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
