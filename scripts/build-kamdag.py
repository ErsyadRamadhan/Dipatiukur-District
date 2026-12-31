"""Build the enterable UNIKOM Dago classroom wing and its motorcycle yard.

blender -b --factory-startup --python-exit-code 1 -P scripts/build-kamdag.py

Heights relative to the raised L1 terrace, Blender XY = simulator (X,-Z).
Room locations keep the interactive L2 floor plan. The new yard follows the
photo sequence looking from the bridge towards the Juanda parking barrier.
"""
from pathlib import Path
import json
from math import cos, pi, sin, tau
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from dago_kit import ROOT, box, disc, export, graphic, letters, panel, row, section, tube
from juanda_street import bake_ao, facing
from kamdag_classrooms import (BLUE, CREAM, DARK, METAL, NAVY, TILE, UP, WHITE, WOOD,
                               awning, louvres, slab, upper_floor, window)
from kamdag_yard import RAMP, solid, yard

plan=dict(ramp=RAMP,solids=[],seats=[])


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
    with facing(32.287,-57.227,.06,pi):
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
    solid(plan,'rack',33.885,34.693,56.531,57.346)


def lobby():
    section('KamdagLobby')
    slab('Sayap lobi',29.799,45.194,57.304,65.811,-2.08,UP-.259)
    solid(plan,'lobby',29.796,45.214,57.204,65.83)
    slab('Serambi',29.798,45.214,54.659,57.328,-2.08,.063,TILE)
    slab('Bibir teras',29.798,45.214,54.587,54.715,-.01,.066,'b77d5b')
    slab('Pita kantor',34.692,45.21,57.247,57.305,.063,.842,NAVY)
    slab('Pita timur',45.19,45.23,57.276,65.818,-.001,.84,NAVY)
    slab('Lis',29.8,45.234,54.557,54.792,UP-.381,UP-.282,'dbd7c5')
    for x in (30.167,34.631,38.981,42.353,44.812):
        column(x,54.993)
        box('Lampu kanopi',x,-56.089,UP-.283,.186,.186,.067,'fffaf1','Lights')
    for x in (39.82,43.174):
        with facing(x,-57.187,1.681,pi):
            window(1.473,1.744,3,WOOD,'283b41',False)
            louvres(0,-.048,1.22)
    with facing(36.877,-57.219,.065,pi):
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
    for x in (35.124,39.192):
        box('Alas kerucut',x,-53.827,.054,.401,.403,.068,'50382e')
        for h,t,c in ((.081,.384,'de6e35'),(.384,.504,WHITE),(.504,.679,'da5a2b')):
            tube('Kerucut',(x,-53.827,h),(x,-53.827,t),.17-h*.215,c,12,r2=.17-t*.215)
        solid(plan,'cone-'+str(x),x-.168,x+.168,53.658,53.994)


def north_wing():
    section('KamdagNorth')
    # The corridor below the bridge stays open between the L1 stair and the WC wing.
    slab('Ruang bawah',24.402,36.044,36.789,47.579,-2.081,UP-.26)
    slab('Pita bawah',24.344,24.41,36.792,47.595,-.037,.762,NAVY)
    slab('Pita bawah',24.346,36.069,47.567,47.627,-.04,.764,NAVY)
    slab('Pita bawah',36.042,36.092,39.831,47.624,-.021,.764,NAVY)
    solid(plan,'north-wing',24.32,36.094,36.774,47.647)
    for z in (38.39,41.48,44.554):
        with facing(24.366,-z,1.787,-pi/2):
            window(2.661,1.776,4)
    with facing(24.321,-46.829,2.518,-pi/2):
        box('Petunjuk kelas',0,0,0,1.167,.1,.42,NAVY)
        letters('KELAS L2',0,-.057,.003,.967,.161,WHITE)
    for x in (26.384,29.761,33.707):
        with facing(x,-47.617,1.774,0):
            window(2.932,1.746,4)
    for z in (41.666,45.317):
        with facing(36.077,-z,1.797,pi/2):
            window(3.224,1.772,5)
    # The return at the end of the yard is set back behind the two bike rows.
    slab('Sayap timur',35.982,48.103,34.806,39.853,-2.06,6.841)
    solid(plan,'return',36.011,48.142,34.804,39.94)
    slab('Atap',35.989,48.314,34.562,40.025,6.839,7.061,CREAM)
    for level in (-.24,3.221):
        slab('Pita sayap',36.027,47.99,39.843,39.918,level,level+.96,BLUE)
    awning(41.957,39.88,12.024,0,6.729)
    for x in (37.884,41.612,45.483):
        for y in (1.794,5.296):
            with facing(x,-39.912,y,0):
                window(3.293,1.73,5,glass='827e6c')
    for x in (39.687,44.079):
        with facing(x,-39.969,3.985,0):
            box('Unit AC',0,-.24,0,.793,.445,.539,'c8c8c3')
            for u in row(-.082,.532,11):
                panel('Kisi',u,-.469,0,.017,.454,DARK)
            for u in (-.292,.292):
                box('Braket',u,-.208,-.301,.046,.549,.063,METAL)
            tube('Saluran',(.388,-.208,.013),(.635,-.208,.013),.024,CREAM,6)
            tube('Saluran',(.635,-.208,.013),(.635,-.208,-.833),.024,CREAM,6)


def context():
    # The standalone file shows exactly where the ramp meets the actual Juanda gate.
    # The game already gets this frontage from Dago-Juanda.glb.
    from math import atan2
    from mathutils import Matrix
    from du_blender import parts
    count=len(parts)
    section('KamdagContext')
    slab('Teras barat',17.2,23.451,36.811,67.156,-2.061,0,TILE)
    slab('Lahan parkir',-24.8,17.2,36.811,67.156,-2.061,-.16,'a7a193')
    slab('WC lantai dasar',22.792,29.8,54.713,67.005,-2.064,3.362)
    slab('Pita WC',22.746,29.799,54.68,54.714,0,.769,NAVY)
    for z in (55.978,57.289,59.449,60.803):
        with facing(22.739,-z,1.181,-pi/2):
            box('Pintu WC',0,0,0,1.001,.103,2.355,CREAM)
            panel('Panel',0,-.056,0,.882,2.21,'9baab5')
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
    for x,z in [(27.3,40.7),(33.1,40.7),(33.65,61.67),(41.35,61.67)]:
        diffuser(x,z,UP+2.94,155,3.9,5.02)
    for x in (32.22,37.045,42.147):
        diffuser(x,55.686,3.241,39,3.17,1.42)
    diffuser(25.746,51.092,3.197,26,2,4)


def surface(mesh,colors):
    # Soft local contact occlusion. Avoid a runtime pass over the whole city.
    if mesh.name=='KamdagGround-Matte':
        for i,v in enumerate(mesh.vertices):
            x,y,h=v.co
            z=-y
            if h>.03 or h<-.79 or x>54:
                continue
            shade=1
            for b in plan['solids']:
                dx=max(0,b['minX']-x,x-b['maxX'])
                dz=max(0,b['minZ']-z,z-b['maxZ'])
                dist=dx*dx+dz*dz
                if dist<.68:
                    dark=.48 if 'bikes-' in b['id'] else .34
                    shade=min(shade,1-dark*(1-dist/.68)**3)
            colors[i]=tuple(a*shade for a in colors[i][:3])+(1,)
        return None
    return bake_ao(mesh,colors)


def cameras():
    from kamdag_views import VIEWS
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
        cam.data.lens=lens
        scene.timeline_markers.new(name,frame=i).camera=cam
    return VIEWS[0]


if __name__=='__main__':
    north_wing()
    lobby()
    upper_floor(plan)
    yard(plan)
    context()
    lighting()
    _,x,z,h,u,v,t,lens=cameras()
    export('Kamdag','Kamdag',(x,-z,h),(u,-v,t),lens,9.5,by_section=True,bake=surface)
    # Small companion plan keeps collision volumes and clickable seats in lockstep.
    data=json.dumps(plan,ensure_ascii=False,indent=2)
    (ROOT/'src/lab3d/kamdagPlan.json').write_text(data+'\n',encoding='utf-8')
