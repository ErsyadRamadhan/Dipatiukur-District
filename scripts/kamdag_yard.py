"""Paving, parked scooters and shade between the Kamdag bridge and Jl. Juanda."""
from math import atan, cos, pi, sin, sqrt, tau
from random import Random
from du_scooter import scooter_mesh
from dago_kit import box, graphic, leaves, letters, lots, panel, part, pos, section, tube
from du_blender import CUBE
from juanda_street import facing
from kamdag_classrooms import BLUE, CREAM, DARK, NAVY, WHITE, slab

from kamdag_layout import (AISLE, C, S, CODELABS, LANE_Z, LEFT, ORIGIN, PASCA, PASCA_AXIS, RAMP,
                           PARKING_GAP, RIGHT, STAIR, STREET_X, lane_point, solid)

CONCRETE = ['b6ac99','a79e90','b3aa9b','ada597','b6b0a0','bab2a2','aa9f8c']


def ground(x):
    return -RAMP['drop']*min(1,max(0,(x-RAMP['start'])/(RAMP['end']-RAMP['start'])))


def paving(plan):
    # Break only where the grade changes, following each CodeLabs setback.
    # The far pair of corners is clipped to the oblique Juanda footpath.
    rects=plan['paving']=[
        [STAIR[0],STAIR[1],STAIR[3]+.16,RIGHT[2]],
        [STAIR[1],LEFT[1],LEFT[3],RIGHT[2]],
        [LEFT[1],RIGHT[1],LEFT[2],RIGHT[2]],
        *[[a,b,LEFT[2],c] for a,b,c,_ in CODELABS],
    ]
    x0=RAMP['end']
    z0,z1=LEFT[2],PASCA[1]-9.35
    def edge(z):
        return STREET_X+(LANE_Z-z)*S/C,z
    drive=plan['driveway']=[[(x0,z0),edge(z0),edge(z1),(x0,z1)]]
    # Carry the hexagonal pavers to the Juanda kerb. Keep a continuous
    # return into the driveway with no tiles or barriers across the lane.
    def apron_corner(offset,back):
        at=PASCA_AXIS+offset
        return (38+at*S-(13.7+back)*C,166-at*C-(13.7+back)*S)
    lane_start=(166-z1-13.7*S)/C-PASCA_AXIS
    drive.append([apron_corner(-19.86,.05),apron_corner(-19.86,8.41),
                  apron_corner(lane_start-8.41*S/C,8.41),apron_corner(lane_start,.05)])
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
        # Put the front courses just above the joint bed of the street model.
        lift=.017 if poly is drive[-1] else 0
        part('Nat paving',[pos(x,-z,height(x)-.01+lift) for x,z in poly],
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
                pts.extend(pos(u,-v,height(u)+lift) for u,v in verts)
                faces.append(tuple(reversed(range(start,len(pts)))))
    for c,(verts,faces) in zip(CONCRETE,batches):
        part('Paving segi enam',verts,faces,c)


def scooter(x,z,yaw,i):
    pitch = atan(RAMP['drop']/(RAMP['end']-RAMP['start'])) if RAMP['start'] < x < RAMP['end'] else 0
    scooter_mesh(x,-z,ground(x)+.018,yaw,i,pitch)


def motorcycle_rows(plan):
    section('KamdagParking')
    # Park parallel to the cross aisle on both sides. The path makes a
    # left, then a right into the side lane before the ATM and guard booths.
    index=0
    for n,u,v,angle in [
        (4,28.91,51.28,0), (2,34.06,51.28,0),
        (3,33.67,57.62,pi), (3,41.71,57.62,pi),
        (19,36.61,37.64,pi/2), (12,43.16,43.57,-pi/2),
        (2,45.02,50.06,pi), (5,49.79,44.22,pi),
    ]:
        along=angle in (0,pi)
        du,dv=(.878,0) if along else (0,.878)
        for j in range(n):
            x,z=u+j*du,v+j*dv
            scooter(x,z+.041*sin(index*1.33),angle+.159+.072*cos(index),index)
            index+=1
        a,b=(.417,.897) if along else (.897,.417)
        solid(plan,'bikes-'+str(index),u-a,u+du*(n-1)+a,v-b,v+dv*(n-1)+b)
    plan['bikes']=index


def shade_trees(plan):
    section('KamdagTrees')
    lots.append(dict(id='KamdagTrees'))
    # The shade tree is in the open court at the end of the bike row.
    # Keep the trunk off the bridge and the spreading canopy above its roof.
    for k,(x,z,h,w) in enumerate([(36.246,54.471,10.136,3.074),
                                  (44.471,41.992,4.281,2.939),
                                  (48.372,37.48,5.319,3.301),
                                  (53.328,37.55,4.584,2.876),
                                  (51.654,42.397,5.032,2.474)]):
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
    ramp=plan['apron']=dict(start=15.91,end=17.2,minZ=PARKING_GAP[0],maxZ=PARKING_GAP[1],drop=.16)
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
    a,b=LEFT[1],RAMP['end']
    slab('Dinding ujung',a,b,36.58,36.807,-1.022,5.944,'c9c8c1')
    slab('Pita dinding',a,RAMP['start'],36.804,36.844,-.488,.653,BLUE)
    slope=[pos(x,-36.826+v,ground(x)+h)
           for h in (-.248,.653) for x,v in [(RAMP['start'],-.018),(b,-.018),(b,.018),(RAMP['start'],.018)]]
    part('Pita turunan',slope,CUBE,BLUE)
    slab('Lis beton',a-.03,b+.04,36.55,36.859,5.943,6.056,'969287')
    solid(plan,'end-wall',a,b,36.58,36.844)
    rng=Random(5)
    for i in range(133):
        u=rng.uniform(a+.12,b-.19)
        h=rng.uniform(.08,1.042)
        box('Jejak hujan',u,-36.81,5.914-h/2,rng.uniform(.017,.112),.012,h,
            rng.choice(['aba99e','bcbbb1','b2b2aa']))
    for j in range(3):
        for k in range(2):
            box('Roster',38.08+j*.163,-36.817,4.241+k*.134,.123,.03,.088,DARK)
    # Visible cues for both changes of direction.
    with facing(44.257,-56.932,1.829,-pi/2):
        box('Petunjuk',0,0,0,1.366,.077,.411,NAVY)
        letters('KELUAR',.11,-.043,0,.846,.156,WHITE)
        graphic('Kiri',-.045,[(-.338,-.042),(-.465,-.042),(-.465,-.093),
                (-.598,0),(-.465,.093),(-.465,.042),(-.338,.042)],'f5d36c')
    with facing(ORIGIN[0],-36.89,2.206,0):
        box('Petunjuk',0,0,0,2.017,.08,.53,NAVY)
        letters('JL. DAGO',-.171,-.045,.009,1.297,.224,WHITE)
        graphic('Kanan',-.047,[(.603,-.044),(.737,-.044),(.737,-.113),(.897,0),
                (.737,.113),(.737,.044),(.603,.044)],'f5d36c')
    motor_arrow(32.26,AISLE,.026,-pi/2,'KELUAR')
    motor_arrow(ORIGIN[0],47.58,.026,0,'KELUAR')
    motor_arrow(*lane_point(3.17),.026,-pi/2,'DAGO')
    motorcycle_rows(plan)
    shade_trees(plan)
