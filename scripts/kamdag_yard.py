"""Paving, parked scooters and shade between the Kamdag bridge and Jl. Juanda."""
from math import atan, cos, pi, sin, sqrt, tau
from mathutils import Matrix
from random import Random
import du_blender as model
from dago_kit import box, graphic, leaves, letters, lots, panel, part, pos, section, tube
from du_blender import CUBE
from juanda_street import facing
from kamdag_classrooms import BLUE, CREAM, DARK, METAL, NAVY, WHITE, slab

from kamdag_layout import ANGLE, CODELABS, GATE, RAMP, lane_edge, lane_point, solid

CONCRETE = ['b6ac99','a79e90','b3aa9b','ada597','b6b0a0','bab2a2','aa9f8c']


def ground(x):
    return -RAMP['drop']*min(1,max(0,(x-RAMP['start'])/(RAMP['end']-RAMP['start'])))


def paving(plan):
    # Break at the two ends of the slope so each hexagon stays on the surface.
    # From the DU terrace to the first bend, everything follows the classroom
    # walls. Only the strip alongside the ATM is aligned to Jl. Juanda.
    rects=plan['paving']=[
        [23.45,36,47.6,54.7], [36,42.5,36.8,54.7],
        *[[a,b,36.8,c] for a,b,c,_ in CODELABS[:2]],
        [45.2,48.11,36.8,CODELABS[2][2]],
    ]
    drive=plan['driveway']=[]
    for a,b,c,_ in CODELABS[2:]:
        a=max(48.11,a)
        drive.append([(a,lane_edge(a,-3.08)),(b,lane_edge(b,-3.08)),(b,c),(a,c)])
    x0=CODELABS[-1][1]
    x1=RAMP['end']
    def edge(x):
        return (x,lane_edge(x,-3.08)),(x,lane_edge(x,2.948))
    a,b=edge(x0)
    c,d=edge(x1)
    drive.extend([[a,c,d,b],[c,lane_point(GATE,-3.08),lane_point(GATE,2.948),d]])
    zones=[[(a,c),(b,c),(b,d),(a,d)] for a,b,c,d in rects]+drive

    def clip(verts,a,b):
        def side(p):
            return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])
        out=[]
        if not verts:
            return out
        old=verts[-1]
        so=side(old)
        for p in verts:
            s=side(p)
            if (so>0)!=(s>0):
                t=s/(s-so)
                out.append(tuple(u+(v-u)*t for u,v in zip(p,old)))
            if s>0:
                out.append(p)
            so,old=s,p
        return out

    def height(x):
        # The asphalt forecourt at Juanda sits 9 mm above the sidewalk mesh.
        return ground(x)+.019
    for poly in zones:
        part('Nat paving',[pos(x,-z,height(x)-.01) for x,z in poly],
             [tuple(reversed(range(len(poly))))],'696458')
        for a,b in zip(poly,poly[1:]+poly[:1]):
            part('Tepi beton',[pos(x,-z,y) for x,z,y in [
                (*a,-1.04),(*b,-1.04),(*b,height(b[0])-.01),(*a,height(a[0])-.01)]],
                [(3,2,1,0)],'8d897f')

    # One editable mesh per shade, with real joints that remain crisp at walking height.
    batches=[([],[]) for _ in CONCRETE]
    r=.174
    unit=[(cos(tau*i/6)*(r-.003),sin(tau*i/6)*(r-.003)) for i in range(6)]
    rng=Random(119)
    for poly in zones:
        xs,zs=zip(*poly)
        edges=list(zip(poly,poly[1:]+poly[:1]))
        for i in range(int(min(xs)/(1.5*r))-1,int(max(xs)/(1.5*r))+2):
            for j in range(int(min(zs)/(sqrt(3)*r))-2,int(max(zs)/(sqrt(3)*r))+2):
                x,z=i*1.5*r,(j+.5*(i%2))*sqrt(3)*r
                verts=[(x+u,z+v) for u,v in unit]
                for a,b in edges:
                    verts=clip(verts,a,b)
                if len(verts)<3:
                    continue
                pts,faces=rng.choice(batches)
                start=len(pts)
                pts.extend(pos(u,-v,height(u)) for u,v in verts)
                faces.append(tuple(reversed(range(start,len(pts)))))
    for c,(verts,faces) in zip(CONCRETE,batches):
        part('Paving segi enam',verts,faces,c)


def shell(name,slices,c,n=10,finish='Satin'):
    # Horizontal elliptical sections in the scooter's local coordinates.
    points=[pos(x+rx*cos(i*tau/n),y+ry*sin(i*tau/n),z)
            for x,y,z,rx,ry in slices for i in range(n)]
    last=len(points)-n
    faces=[tuple(reversed(range(n))),tuple(range(last,last+n))]
    for v in range(0,last,n):
        faces.extend((v+i,v+(i+1)%n,v+(i+1)%n+n,v+i+n) for i in range(n))
    part(name,points,faces,c,finish)


def scooter(x,z,yaw,i):
    c=['23282f','943639','181c23','e1dcca','52565b','24252b','304f6d','21232a','bbb9ac'][i%9]
    tyre,steel,trim='1b1b1e','888782','35363a'
    with facing(x,-z,ground(x)+.018,yaw):
        # Rotate the entire scooter around the site's cross-slope axis.
        # Both tyres touch the same plane, including diagonally parked bikes.
        if RAMP['start'] < x < RAMP['end']:
            slope=Matrix.Rotation(atan(RAMP['drop']/(RAMP['end']-RAMP['start'])),3,'Y')
            model.u,model.v,model.up = (slope @ axis for axis in (model.u,model.v,model.up))
        for t in (-.621,.621):
            tube('Ban',(-.073,t,.251),(.073,t,.251),.25,tyre,16)
            tube('Pelek',(-.077,t,.251),(.077,t,.251),.156,steel,12,'Satin')
            tube('Cakram',(-.082,t,.251),(.082,t,.251),.135,trim,12)
            tube('Poros',(-.103,t,.251),(.103,t,.251),.056,steel,8)
            # Cast alloy wheel faces on the exposed sides of the hub.
            verts,faces=[],[]
            for s in (-1,1):
                for j in range(5):
                    a=j*tau/5+i*.321
                    base=len(verts)
                    verts.extend(pos(s*.086,t+r*cos(a+v),.251+r*sin(a+v))
                                 for r,v in [(.052,-.23),(.154,.06),(.154,.168),(.052,.184)])
                    faces.append(tuple(base+k for k in (range(4) if s>0 else reversed(range(4)))))
            part('Ruji',verts,faces,'959590','Satin')
        box('Dek',0,.031,.274,.391,1.157,.099,trim)
        tube('Standar',(-.122,-.159,.29),(-.237,-.294,.015),.018,steel,6)
        box('Tapak',-.237,-.294,.018,.055,.113,.039,trim)
        shell('Sepatbor',[(0,.646,.466,.094,.216),(0,.645,.532,.123,.163),
                          (0,.601,.569,.089,.09)],c,8)
        for s in [-1,1]:
            tube('Garpu',(s*.095,.621,.251),(s*.095,.376,.803),.027,steel,6)
            tube('Shock',(s*.112,-.621,.251),(s*.157,-.433,.625),.032,steel,6)
        tube('Knalpot',(.173,-.135,.226),(.191,-.751,.365),.079,'565860',7,'Satin')
        shell('Bodi',[(0,-.317,.344,.164,.343),(0,-.38,.622,.245,.497),
                       (0,-.429,.712,.221,.451)],c)
        shell('Pelana',[(0,-.406,.668,.215,.465),(0,-.429,.773,.218,.453),
                         (0,-.439,.803,.176,.388)],'26282a')
        shell('Tameng',[(0,.449,.293,.186,.152),(0,.573,.699,.234,.155),
                        (0,.441,.892,.166,.164),(0,.377,1.005,.111,.129)],c,8)
        box('Lampu depan',0,.667,.776,.248,.056,.103,'d9dccd','Satin',lean=(0,-.08))
        box('Lampu rem',0,-.872,.642,.211,.041,.072,'b02929','Satin')
        for s in (-1,1):
            box('Sein',s*.135,-.855,.642,.046,.046,.059,'df8a40','Satin')
            tube('Begel',(s*.187,-.55,.737),(s*.156,-.839,.774),.016,steel,5)
        tube('Begel',(-.156,-.839,.774),(.156,-.839,.774),.016,steel,5)
        plate,ink=('252935','aeb3b6') if i%3 else ('dedacd','30333b')
        box('Plat',0,-.881,.529,.248,.034,.121,plate,lean=(0,-.028))
        for j,dx in enumerate((-.101,-.054,-.024,.006,.059,.091)):
            panel('Nomor',dx,-.902,.542,.013+j%3*.004,.045-.004*((i+j)%3),ink)
        panel('Masa berlaku',0,-.911,.492,.076,.009,ink)
        tube('Setang',(-.356,.351,.959),(.356,.351,.959),.035,DARK,6)
        for s in [-1,1]:
            tube('Spion',(s*.237,.389,.968),(s*.342,.393,1.18),.011,METAL,5)
            tube('Cermin',(s*.342,.412,1.182),(s*.342,.366,1.182),.068,trim,7)
            tube('Kaca',(s*.342,.365,1.182),(s*.342,.361,1.182),.057,'a8bfcd',7)
        if i%4!=2:
            px=.198 if i%3 else -.172
            base=1.006 if i%3 else .989
            color=['bababa','213348','1b1d22','eae6db','a02926','49695e','e5b32c'][i%7]
            shell('Helm',[(px,.352,base,.143,.152),(px,.353,base+.144,.157,.18),
                           (px,.35,base+.236,.132,.147),(px,.348,base+.279,.078,.086)],color)
            shell('Visor',[(px,.509,base+.048,.127,.061),(px,.486,base+.179,.122,.063)],'34404a',8)
            if i%3!=1:
                shell('Lis helm',[(px,.353,base+.116,.158,.181),
                                  (px,.353,base+.141,.161,.183)],'e8e6df' if i%2 else DARK)
            box('Stiker helm',px,.177,base+.133,.084,.012,.047,WHITE if i%2 else DARK)


def motorcycle_rows(plan):
    section('KamdagParking')
    # Park parallel to the cross aisle on both sides. The path makes a
    # left, then a right into the side lane before the ATM and guard booths.
    index=0
    for n,u,v,angle in [
        (4,28.655,48.613,0), (3,33.9,48.586,0), (7,28.252,53.584,pi),
        (3,39.935,53.552,pi), (12,37.19,38.135,pi/2),
        (4,41.414,47.692,-pi/2), (8,38.837,37.85,0),
        (4,42.841,40.138,pi),
    ]:
        along=angle in (0,pi)
        du,dv=(.878,0) if along else (0,.878)
        for j in range(n):
            x,z=u+j*du,v+j*dv
            scooter(x,z+.041*sin(index*1.33),angle+.183+.086*cos(index),index)
            index+=1
        a,b=(.417,.897) if along else (.897,.417)
        solid(plan,'bikes-'+str(index),u-a,u+du*(n-1)+a,v-b,v+dv*(n-1)+b)
    # The row on the slope uses the street frame for the mesh and collider.
    for j in range(5):
        scooter(*lane_point(12.1+j*.878,-1.96),pi-ANGLE+.15,index)
        index+=1
    plan['laneBikes']=[11.683,16.029,-2.857,-1.063]
    plan['bikes']=index


def shade_trees(plan):
    section('KamdagTrees')
    lots.append(dict(id='KamdagTrees'))
    for k,(x,z,h,w) in enumerate([(32.42,48.52,6.18,3.21),
                                  (46.71,41.896,4.281,2.939),
                                  (*lane_point(10.54,-2.22),5.319,3.301),
                                  (*lane_point(17.53,-2.23),4.584,2.876),
                                  (*lane_point(14.33,2.233),5.032,2.474)]):
        level=ground(x)
        shade='564339' if k==0 else '675442'
        for j in range(5):
            a=1.257*j+k
            tube('Akar',(x,-z,level+.482),(x+.456*cos(a),-z+.418*sin(a),level+.008),
                 .121,shade,7,r2=.036)
        p=(x,-z,level)
        q=(x+.258,-z+.125,level+h*.574)
        tube('Batang',p,q,.296 if not k else .235,shade,9,r2=.168)
        solid(plan,'tree-'+str(k),x-.251,x+.416,z-.281,z+.255)
        for j in range(7):
            a=2.39996*j+k
            b=(x+w*.254*cos(a),-z+w*.23*sin(a),level+h*(.643+.05*sin(a)))
            end=(x+w*.611*cos(a),-z+w*.616*sin(a),level+h*(.871+.064*cos(a)))
            tube('Dahan',(x+.168,-z+.08,level+h*(.334+.033*j)),b,.106,shade,6,r2=.065)
            tube('Cabang',b,end,.072,shade,6,r2=.024)
        leaves(x,-z,level+h,w,w*.702)
        leaves(x+.412,-z+.191,level+h*1.201,w*.676,w*.768)
    plan['crowns']=[[x,-y,h,r,v,a] for x,y,h,r,v,a in lots.pop()['crowns']]


def motor_arrow(x,v,h,angle,word):
    with facing(x,-v,h,angle,flat=True):
        graphic('Arah',0,[(-.157,-.28),(.157,-.28),(.157,.124),(.432,.124),
                          (0,.584),(-.432,.124),(-.157,.124)],'dfc278')
        letters(word,0,-.004,-.586,1.158,.224,'e8d79c')


def yard(plan):
    section('KamdagGround')
    paving(plan)
    # Match the existing lip between DU parking and the raised WC terrace.
    ramp=plan['apron']=dict(start=15.91,end=17.2,minZ=49.81,maxZ=53.494,drop=.16)
    pts=[]
    for top,h in [(False,-.36),(True,.002)]:
        for x,z,slope in [(ramp['start'],ramp['maxZ'],-ramp['drop']),
                          (ramp['end'],ramp['maxZ'],0),
                          (ramp['end'],ramp['minZ'],0),
                          (ramp['start'],ramp['minZ'],-ramp['drop'])]:
            pts.append(pos(x,-z,h+(slope if top else 0)))
    part('Ambang parkir',pts,CUBE,'aba799')
    # The weathered wall opposite the studio stops exactly at the existing
    # Juanda parcel wall. It never crosses the path to the booths.
    slab('Dinding ujung',36,48.189,36.58,36.807,-1.022,5.944,'c9c8c1')
    slab('Pita dinding',36,48.189,36.804,36.844,-.488,.653,BLUE)
    slab('Lis beton',35.97,48.23,36.55,36.859,5.943,6.056,'969287')
    solid(plan,'end-wall',36,48.19,36.58,36.844)
    end=lane_edge(48.11,-3.08)
    slab('Sambungan',48.002,48.19,36.806,end,-1.022,5.944,'c9c8c1')
    slab('Pita sambungan',47.96,48.005,36.844,end,-.488,.653,BLUE)
    solid(plan,'wall-return',47.96,48.19,36.806,end)
    rng=Random(5)
    for i in range(84):
        u=rng.uniform(36.12,47.93)
        h=rng.uniform(.08,1.042)
        box('Jejak hujan',u,-36.81,5.914-h/2,rng.uniform(.017,.112),.012,h,
            rng.choice(['aba99e','bcbbb1','b2b2aa']))
    for j in range(3):
        for k in range(2):
            box('Roster',38.08+j*.163,-36.817,4.241+k*.134,.123,.03,.088,DARK)
    # Visible cues for both changes of direction.
    with facing(42.368,-53.719,1.829,-pi/2):
        box('Petunjuk',0,0,0,1.366,.077,.411,NAVY)
        letters('KELUAR',.11,-.043,0,.846,.156,WHITE)
        graphic('Kiri',-.045,[(-.338,-.042),(-.465,-.042),(-.465,-.093),
                (-.598,0),(-.465,.093),(-.465,.042),(-.338,.042)],'f5d36c')
    with facing(39.361,-36.872,2.206,0):
        box('Petunjuk',0,0,0,2.017,.08,.53,NAVY)
        letters('JL. DAGO',-.171,-.045,.009,1.297,.224,WHITE)
        graphic('Kanan',-.047,[(.603,-.044),(.737,-.044),(.737,-.113),(.897,0),
                (.737,.113),(.737,.044),(.603,.044)],'f5d36c')
    motor_arrow(32.26,52.15,.026,-pi/2,'KELUAR')
    motor_arrow(39.1,47.58,.026,0,'KELUAR')
    motor_arrow(*lane_point(5.93,0),.026,-pi/2-ANGLE,'DAGO')
    motorcycle_rows(plan)
    shade_trees(plan)
