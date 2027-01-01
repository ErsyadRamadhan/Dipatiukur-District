"""Opposite bank of Penata Yudha to Puri Gardenia. Run in Blender 5.2.

The origin is the Penata centreline on DU. Local positive X points back
towards Pager Gunung. The house straddles the shallow bend at Kyai Luhur.
"""
import sys
from contextlib import contextmanager
from math import atan2, ceil, cos, hypot, pi, sin, tan, tau
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from dago_kit import (D, H, K, R, S, W, block, box, disc, front, graphic,
                      label, leaves, lots, panel, panes, part, plant, pos,
                      roof, row, solid, tube)
from dago_frontage import no_parking, sloping_sheet
from dipati_gardens import IVORY, banyan, bars, clipped, pillar, sidewalk, teak
from dipati_pager import concrete, garden, globe
from juanda_street import (building, cone, dark_glass, export_street, facing,
                           oriented_site, parked, plot)
from pasupati_kyai import HALF_DU, grate, pavers, vent
from pasupati_warung import INK, scooter_at, shade, stool, utility_pole

PENATA_HALF = 3.5
ANGLE = atan2(16.65, 41.19)
SKEW = ANGLE - atan2(8.32, 155.87)
TURN = atan2(32.44, 75.04) - ANGLE
BEND = hypot(41.19, 16.65) + HALF_DU*tan(TURN/2)
RADIUS = 5.0
SWEEP = pi/2 - SKEW
CORNER = (PENATA_HALF-HALF_DU*sin(SKEW))/cos(SKEW) + RADIUS*tan(SWEEP/2)
RETURN = 32
WHITE, CREAM, PLASTER = 'f7f7ee', 'e8e6d9', 'cbcecb'
NAVY = '172440'
BLUE, ORANGE, TILE = '143d87', 'f68336', '935338'


@contextmanager
def site(key, a, b, depth, gates=(), title='', entry=None):
    turn = TURN if a >= BEND else 0
    def frame(t):
        return (-BEND+(BEND-t)*cos(turn), HALF_DU-front+(BEND-t)*sin(turn))
    x,y = frame((a+b)/2)
    w = b-a
    plot(key,x-w/2,x+w/2,title,x+(entry-w/2 if entry is not None else 0),depth,pavement=False)
    lots[-1]['side'] = dict(back=y, angle=turn, start=a, end=b, curb=-1, street='Jl. Dipati Ukur')
    with oriented_site(*frame(b),turn):
        sidewalk(w,depth,gates,round(b*100),False,False)
        yield w


def corner(w):
    # A circular kerb tangent to both streets. The same fan is sent to
    # the driving surface query so vehicles can follow the curved edge.
    def arc(a,d=0):
        return w+(RADIUS-d)*sin(a), RADIUS-(RADIUS-d)*cos(a)
    tip = (w+RADIUS*tan(SWEEP/2),0)
    edge = [arc(i*SWEEP/20) for i in range(21)]
    lots[-1]['side'].update(corner=[tip,*edge],returnLength=RETURN)
    part('Asphalt', [pos(*p,-.078) for p in [tip,*edge]],[(0,i+1,i) for i in range(1,21)],'535456')
    for i in range(20):
        a,b = i*SWEEP/20,(i+1)*SWEEP/20
        part('Pelataran', [pos(*p,.017) for p in [arc(a),arc(b),(w,RADIUS)]],[(0,1,2)],'928772')
        for j in range(16):
            d=.15+j*.29
            part('Bata', [pos(*p,.024) for p in (arc(a,d),arc(b-.002,d),arc(b-.002,d+.281),arc(a,d+.281))],
                 [(0,1,2,3)],('968776','8c8273','a49a8f')[(i+2*j)%3])
    for i in range(9):
        a=SWEEP*(i+.5)/9
        with facing(*arc(a,.067),0,a):
            block(0,0,-.048,.69,.177,.18, D if i%2 else CREAM)
    start=arc(SWEEP)
    length=RETURN-((start[0]-w-CORNER)*sin(SKEW)+(start[1]+HALF_DU)*cos(SKEW))
    # The side lot grows wider behind the forecourt. Continue the wall
    # around the skew boundary, keeping the corner open to the shuttle bay.
    end=(start[0]+cos(SWEEP)*length,start[1]+sin(SWEEP)*length)
    part('Sudut', [pos(*p,.014) for p in [(w,RADIUS),start,end,(w,end[1])]],[(0,1,2,3)],'928b80')
    with oriented_site(*start,SWEEP):
        block(length/2,1,-.09,length,2,.208,'8e8677')
        pavers(length/2,.89,length,1.65,.026,77)
        n=ceil(length/.81)
        for i,x in enumerate(row(length/2,length,n)):
            block(x,.086,-.05,length/n-.005,.17,.182,D if i%2 else 'afa795')
        for x in [1.9,8.45,12.8,17.2]:
            shade(x,1.08,5.3+x*.09,1.66,round(x*40))
        bars(.48,length,1.89,1.09,'6f7572',sill=.43,pitch=.185)
        for x in row(length/2,length,7):
            pillar(x,1.88,1.26,'757b79','939893',.32)
        for u in (5.02,6.56):
            block(u,1.794,1.737,.068,.089,3.474,D)
        with facing(5.79,1.68,2.35,SWEEP+pi):
            block(0,0,0,2.3,.076,2.28,'873764')
            label('TRAVEL',0,-.05,.21,1.87,.33,W)
            label('BANDUNG',0,-.05,-.35,1.78,.26,W)
    for x,y in [(w+.6,1.52),(w+1.1,2.03),(w+1.46,2.56)]:
        cone(x,y)
    for u in [w+2.08,w+2.44]:
        utility_pole(u,3.57,7.63)
    tube('Tiang sudut',(w,.426,0),(w,.426,6.932),.096,'686967',8)
    block(w,.426,6.428,.151,.589,.099,D)
    solid(w,.426,.21,.21)
    for k in range(5):
        z=6.236+.083*k+.026*cos(k)
        tube('Kabel sudut',(w,.318+.047*k,z),(w+2.08,3.57,z),.022,INK,5)
    shade(w+2.85,4.8,12.63,4.52,761)


def shuttle(x,y,angle,number):
    """High roof travel van, rear doors facing the street."""
    with facing(x,y,0,angle):
        def shell():
            rings=[(.36,.94,2.65),(.58,1,2.76),(1.33,1,2.76),(2.16,.923,2.69),(2.38,.872,2.59),(2.47,.76,2.44)]
            vs=[]
            for z,u,v in rings:
                for a,b in [(-u+.17,-v),(u-.17,-v),(u,-v+.17),(u,v-.23),
                            (u-.18,v),(-u+.18,v),(-u,v-.23),(-u,-v+.17)]:
                    vs.append(pos(a,b-(max(z-1.33,0)*.55 if b>0 else 0),z))
            faces=[(8*j+i,8*j+(i+1)%8,8*j+(i+1)%8+8,8*j+i+8) for j in range(5) for i in range(8)]
            part('Hiace',vs,faces+[tuple(range(40,48))],WHITE,'Satin')
        shell()
        block(0,0,.373,1.83,5.19,.222,K)
        for side in [-1,1]:
            for axle in [-1.63,1.77]:
                a=side*.78
                for outside,r,c in [(1.046,.368,'222123'),(1.061,.215,'989792'),(1.075,.128,'4c5052'),(1.081,.066,S)]:
                    tube('Ban',(a,axle,.41),(side*outside,axle,.41),r,c,16)
            # Project the swept bands onto the vertical side, under tinted glass.
            for j,c in enumerate(['e4ad50','443076','245eac','d44164']):
                t=-2.46+j*.406
                for k in range(6):
                    def pt(f,d):
                        return pos(side*(1.006-.137*max(0,f-.48)),t+f*f*1.55+d,.61+1.49*f)
                    vertices=[pt(k/6,0),pt(k/6,.37),pt((k+1)/6,.37),pt((k+1)/6,0)]
                    part('Livery',vertices,[(0,1,2,3) if side==1 else (3,2,1,0)],c)
            for a,b in [(-2.51,-1.23),(-1.17,.13),(.19,1.27),(1.35,2.02)]:
                vs=[pos(side*u,v,h) for u,v,h in [(1.025,a,1.31),(1.025,b,1.31),(.962,b,2.018),(.962,a,2.018)]]
                part('Kaca film',vs,[(0,1,2,3) if side==1 else (3,2,1,0)],'192734','Satin')
            block(side*1.01,1.55,1.13,.06,.24,.054,K)
            block(side*1.072,2.02,1.57,.158,.183,.283,D)
            block(side*.847,-2.692,.924,.192,.158,.54,'b9292e')
            block(side*.847,-2.78,.964,.15,.036,.114,H)
            block(side*.722,2.68,.845,.398,.158,.18,H)
        box('Kaca depan',0,2.51,1.716,1.79,.087,.8,'273340','Satin',lean=(0,-.52))
        box('Kaca belakang',0,-2.752,1.672,1.62,.063,.727,'15232e','Satin',lean=(0,.056))
        block(0,-2.697,2.178,1.588,.066,.226,BLUE)
        label('LUXURY SHUTTLE',0,-2.742,2.178,1.308,.104,W)
        block(0,-2.761,.526,1.853,.109,.111,D)
        block(0,-2.77,1.124,.474,.041,.052,K)
        block(0,-2.776,.827,.488,.02,.144,'e4ae41')
        label('PARIWISATA',0,-2.787,.657,.763,.067,D)
        label('DU '+str(number),-.52,-2.78,1.16,.344,.079,K)
    solid(x,y,2,5.51,angle)


def bri_sign(x,y,z,w):
    block(x,y,z,w,.201,1.071,BLUE)
    block(x,y-.107,z-.421,w,.021,.083,WHITE)
    block(x,y-.111,z-.498,w,.023,.073,ORANGE)
    label('BRI',x+.214,y-.118,z+.046,1.071,.518,WHITE)
    block(x-.636,y-.112,z+.046,.529,.013,.505,WHITE)
    block(x-.636,y-.123,z+.046,.463,.012,.436,BLUE)
    label('R',x-.636,y-.134,z+.046,.314,.354,WHITE)


def terminal(w):
    # Three full floors, stepped parapet, four recessed upper window bays.
    building('bri-dipati',13.6,13.82,25.22,14.57,11.94,PLASTER)
    block(13.6,13.46,7.95,25.32,.69,8.28,'d5d9d7')
    for i in range(4):
        x=4.25+i*6.19
        for z in [5.95,9.86]:
            if i==2 and z<7:
                panel('Loggia',x,13.092,z,5.91,3.358,'434545')
                panes(x+.81,13.075,z,2.773,2.521,3,2,S)
                for u in row(x,5.72,29):
                    block(u,12.805,4.806,.028,.039,.998,S)
                block(x,12.81,5.294,5.89,.06,.057,D)
            else:
                panes(x,13.104,z,2.944,3.094,3,3,S,True)
                for s in [-1,1]:
                    block(x+s*1.619,12.996,z,.228,.362,3.422,'b4b9bb')
            if i<2:
                vent(x+.646,12.76,z-1.265)
        for s in [-1,1]:
            block(x+s*2.34,13.028,8.026,1.27,.324,7.989,CREAM if i%2 else 'caced1')
            for j in range(10):
                block(x+s*2.34,12.858,4.791+.71*j,1.269,.029,.024,'939898')
        block(x,13.452,12.606,2.97,.864,.52,PLASTER)
        block(x,13.432,12.881,3.087,.921,.075,WHITE)
    for z in [3.89,7.878,11.748,12.246]:
        block(13.59,13.048,z,25.57,.92,.295,CREAM)
        block(13.59,12.581,z-.158,25.58,.044,.072,'999d9a')
        block(13.59,12.587,z+.153,25.64,.116,.065,WHITE)
    # Blue return facing Penata and roof stair tower.
    with facing(26.238,21.09,0,pi/2):
        block(0,0,7.83,14.74,.357,8.77,'bacddd')
        for z in (3.96,7.87,11.71,12.24):
            block(0,-.23,z,14.94,.314,.141,IVORY)
        for x in (-3.36,2.31,5.78):
            for z in (5.91,9.82):
                panes(x,-.194,z,1.58,3.094,2,2,H,True)
    block(22.51,20.9,12.97,4.04,5,2.09,'ced8de')
    block(22.51,20.9,14.07,4.36,5.32,.22,WHITE)
    for x in [15.77,18.61]:
        for s in [-1,1]:
            block(x+s*.23,19,14.44,.041,.047,5.22,S)
            for j in range(9):
                tube('Menara',(x+s*.23,19,12+j*.508),(x-s*.23,19,12.51+j*.508),.016,S,4)
            block(x+s*.32,19,16.42,.142,.211,1.311,PLASTER)
    # Roller door, ATM, central shop and covered coach parking.
    for x in (3.65,9.413,15.788,22.289):
        dark_glass(x,13.807,1.769,5.261,3.314,4,D)
    block(3.656,13.51,1.435,5.319,.174,2.854,'737b80')
    for z in row(1.434,2.766,27):
        block(3.656,13.422,z,5.306,.021,.021,'58606a')
    bri_sign(9.49,12.443,4.825,5.568)
    block(15.77,13.37,3.137,5.818,.571,.979,CREAM)
    label('@snikers_factory',15.755,13.066,3.252,3.971,.367,K)
    label('Jl. Dipatiukur No. 26 Bandung',15.76,13.062,2.924,2.713,.147,D)
    for x in [6.56,12.788,18.81,25.976]:
        block(x,13.473,1.946,.414,1.076,3.86,PLASTER)
    for x in (8.331,10.042):
        block(x,13.19,1.189,1.023,.628,2.33,BLUE)
        block(x,12.865,1.232,.817,.027,1.738,'959eaa')
        block(x,12.829,1.538,.581,.088,.433,NAVY)
        label('ATM',x,12.855,2.201,.523,.197,W)
    for x,y,width in [(6.861,11.477,11.867),(23.136,6.129,8.876)]:
        sloping_sheet(x,y,3.663,width,13.79-y,.214,'595d61',.475)
        for u in row(x,width,6):
            tube('Rangka',(u,y,3.546),(u,13.759,3.759),.048,K,6)
        for u in (x-width*.5,x+width*.5):
            block(u,y,1.82,.104,.104,3.651,D)
            solid(u,y,.127,.127)
            tube('Siku',(u,y,2.934),(u,y+1.12,3.63),.044,D,6)
        block(x,y,3.6,width,.105,.163,D)
    concrete(w/2,w-.42,13.496,553)
    for u in (4.87,7.642,12.914,15.72,18.62,21.53,24.435):
        block(u,7.573,.053,.062,8.693,.012,'d2cbbb')
    parked(3.45,9.21,'bcbec3',.063)
    parked(6.18,4.39,'545659',.08)
    parked(10.97,3.49,'f6f6ee',-.059)
    parked(14.11,9.86,'336552',-.019,4.23)
    for i in range(5):
        scooter_at(6.22+i*.96,10.332,.16,i+2)
    for i,(x,y,a) in enumerate([(16.98,7.8,.035),(20.03,9.36,0),(22.965,4.19,.217),(25.59,9.57,.03)]):
        shuttle(x,y,a,201+i)
    block(9.164,3.087,1.546,.176,.173,3.092,'737983')
    solid(9.164,3.087,.176,.173)
    with facing(9.164,3.087,0,-1.236):
        block(0,0,4.398,1.354,.291,3.141,WHITE)
        for sign in (-1,1):
            with facing(0,0,0,-1.236 if sign==1 else pi-1.236):
                bri_sign(0,-.192,5.367,1.333)
                label('ATM',0,-.164,4.391,1.007,.362,BLUE)
                block(0,-.157,3.206,1.353,.023,.434,BLUE)
    # Blue shuttle lightbox at the corner.
    for s in (-1,1):
        x,y=w-.22+s*1.242*cos(.266),2.74+s*1.242*sin(.266)
        block(x,y,1.46,.123,.13,2.92,K)
        solid(x,y,.159,.158)
    with facing(w-.22,2.74,0,.266):
        block(0,0,3.73,3.282,.309,1.831,K)
        block(0,-.167,3.73,3.185,.052,1.747,'4cb0e6')
        disc('Bola dunia',0,-.199,3.919,.906,.514,BLUE)
        for i in [-1,0,1]:
            block(0,-.211,3.933+i*.223,1.545,.019,.018,WHITE)
        block(0,-.221,3.943,1.86,.031,.287,'f7c34e')
        label('JACKAL HOLIDAYS',0,-.247,3.943,1.669,.171,NAVY,'arialbi.ttf')
        label('Luxury Shuttle',0,-.201,3.148,2.283,.291,NAVY,'ariali.ttf')
        block(0,0,2.354,3.108,.21,.524,'262729')
    corner(w)


def cart(x,y):
    for sign in (-1,1):
        u=x+sign*.617
        tube('Roda',(u-.046,y,.365),(u+.046,y,.365),.303,K,14)
        tube('Pelek',(u-.051,y,.365),(u+.051,y,.365),.216,S,14)
        for v in (y-.384,y+.384):
            block(u,v,1.44,.068,.068,1.153,'764126')
    block(x,y,.833,1.249,.737,.678,'ad391c')
    block(x,y,1.132,1.532,.874,.084,S)
    dark_glass(x,y-.38,1.531,1.176,.639,2,'754424')
    block(x,y,1.962,1.553,1.013,.118,'753125')
    label('BUBUR AYAM',x,y-.457,1.592,.994,.193,'ffd353')
    block(x,y,2.048,1.635,1.135,.071,S)
    solid(x,y,1.38,.856)
    for i in range(3):
        stool(x-1.01-i*.544,y+.236,'865634')
    solid(x-1.56,y+.236,1.496,.336)


def lawn(a,b):
    garden(a,b,1.463,4.46,'7b924c')
    for v in (1.46,4.434):
        block((a+b)/2,v,.081,b-a,.12,.174,'af7158')
    for u in (a+.042,b-.042):
        block(u,2.946,.092,.096,3.021,.191,'b77956')


def fence(a,b):
    bars(a,b,4.78,1.348,IVORY,sill=.244,pitch=.139,base='dfdfd2')
    count=ceil((b-a)/3.6)
    for i in range(count+1):
        x=a+i*(b-a)/count
        pillar(x,4.778,1.47,CREAM,WHITE,.327)
        tube('Tutup',(x,4.778,1.49),(x,4.778,1.64),.31,WHITE,4,r2=.028)
    clipped(a,b,5.282,.842,.066)


def side_garden(w):
    # Fill the wedge between the two road frames behind the curb.
    part('Batas kebun',[pos(0,0,.012),pos(0,26,.012),pos(-26*sin(TURN),26*cos(TURN),.012)],[(0,1,2)],'6a7348')
    garden(0,w,4.49,25.69)
    fence(.16,w-.139)
    lawn(.07,5.123)
    lawn(5.184,w-3.327)
    no_parking(2.925,1.47)
    solid(2.925,1.47,.135,.135)
    shade(.977,3.77,10.42,4.2,110)
    shade(6.733,3.04,9.48,3.62,106)
    banyan(w-2.504,3.497,11.8,410,ivy=True)
    utility_pole(w-1.496,3.29,7.487)
    cart(w-.415,1.849)
    scooter_at(w-.897,.884,pi/2,2)
    for x in (2.4,4.628,8.922):
        plant(x,6.88,1.782,.047,False)
    building('dipati-28-sayap',4.297,12.98,8.442,10.77,3.559,CREAM,TILE)
    roof(4.293,18.125,3.702,9.471,11.655,1.944,TILE)
    panes(4,12.967,1.793,4.867,1.94,5,2,'5b352d')
    with facing(w-.078,15.194,0,pi/2):
        bars(-10.57,10.18,0,1.676,IVORY,sill=.932,base='a6a698',collide=False)
    solid(w-.078,15.194,.203,20.742)


def house(w):
    garden(5.106,w,4.51,25.56)
    lawn(5.212,w-.015)
    concrete(2.626,4.92,14.52,42)
    grate(2.634,4.724,4.51)
    parked(2.764,7.995,'2e3637',pi+.027,4.27)
    pillar(.395,4.773,1.44,IVORY,H,.452)
    globe(.395,4.773,1.701)
    fence(5.173,w-.109)
    utility_pole(4.674,1.557,7.711,'69544a')
    shade(10.88,2.711,10.811,4.672,35)
    # Orange blossoms spill across the white ironwork.
    tube('Batang',(8.131,6.17,.058),(7.87,5.84,3.233),.098,'544634',7)
    for i in range(36):
        a=i*2.4
        x=8.13+sin(a)*(1.3-.54*cos(i))
        y=5.813+.86*cos(a)
        z=3.288+.72*sin(2*a)+.31*sin(i)
        if i%3==0:
            leaves(x,y,z,1.166,.785)
        for j in range(3):
            u=x+.132*cos(j*2.1)
            v=y-.755-.154*sin(j*2.1)
            h=z+.15*sin(j+i)
            tube('Bunga',(u,v,h),(u,v-.071,h+.08),.047,'e96931',5,r2=.078)
    building('dipati-28',7.558,12.347,13.513,12.676,6.972,IVORY,TILE)
    roof(7.552,18.744,7.179,14.393,13.966,3.196,TILE)
    roof(7.483,12.426,3.329,14.62,4.88,1.131,TILE)
    for u in (1.012,5.22,9.048,13.95):
        pillar(u,10.575,3.311,IVORY,WHITE,.311)
    for u in (2.995,7.423,11.865):
        dark_glass(u,12.341,5.139,2.674,1.786,3,'4e3126')
        if u>5:
            dark_glass(u,12.338,1.785,2.67,1.995,3,'4e3126')
    teak(3.213,12.216,1.356,3.922,2.58,5)
    block(9.194,11.412,5.068,9.822,1.985,.192,WHITE)
    for x in (4.444,8.768,13.944):
        block(x,10.55,5.492,.246,.246,3.079,IVORY)
    block(9.21,10.55,4.386,9.877,.22,.777,IVORY)
    for i in range(3):
        scooter_at(5.908+i*.927,9.88,.179,i)


def arch(x,y,z,w,h):
    # A thick elliptical lintel with an exposed soffit.
    verts=[]
    for i in range(17):
        t=i*pi/16
        u=x-w*.5*cos(t)
        for v,k in [(y,z+h*sin(t)),(y+.547,z+h*sin(t)),(y+.547,z+h+.218),(y,z+h+.218)]:
            verts.append(pos(u,v,k))
    faces=[]
    for j in range(16):
        for k in range(4):
            p=j*4+k
            q=j*4+(k+1)%4
            faces.append((p,q,q+4,p+4))
    part('Lengkung lobi',verts,faces,IVORY)


def planter(a,b,z):
    x,y=a
    dx,dy=b[0]-x,b[1]-y
    length=hypot(dx,dy)
    with facing(x+dx/2,y+dy/2,z,atan2(dy,dx)):
        block(0,0,-.293,length+.04,.344,.514,WHITE)
        block(0,-.012,-.008,length+.04,.457,.115,PLASTER)
        block(0,0,.156,length,.329,.243,'a55c3c')
        for i,u in enumerate(row(0,length,ceil(length/.437))):
            block(u,-.166,.148,.015,.03,.245,'763a25')
            for j in range(3):
                tube('Daun',(u,0,.255),(u+.147*(j-1),-.087,.447+.133*sin(3*i+j)),.057,
                     ['447139','567940','853834'][(i+j)%3],4,r2=.008)
        for u in (-length/2+.03,length/2-.03):
            block(u,0,.533,.034,.039,1.021,D)
        block(0,0,1.028,length,.047,.052,D)


def hotel_sign(x,y):
    # Double-sided blade on a tapered, forked white support.
    box('Beton',x,y,1.625,.414,.365,3.25,IVORY,lean=(.494,0))
    for s in (-1,1):
        box('Penyangga',x+.242,y+s*.69,3.442,.428,.372,.73,IVORY,lean=(0,s*1.346))
    solid(x,y,.591,.506)
    block(x+.24,y,3.784,.81,4.45,.242,WHITE)
    block(x+.24,y,5.092,.719,4.266,2.449,'333437')
    for s in [-1,1]:
        with facing(x+.24+s*.367,y,5.158,s*pi/2):
            label('HOTEL',0,-.034,.544,2.438,.561,'cfb993','timesbd.ttf',.044)
            label('PURI GARDENIA',0,-.037,-.29,4.034,.65,'b84636','timesbd.ttf',.042)
            label('BANDUNG',0,-.039,-.887,2.254,.211,CREAM,'timesbd.ttf')
    block(x+.24,y-2.186,5.094,.84,.154,2.521,WHITE)
    for i,c in enumerate('HOTEL'):
        label(c,x+.24,y-2.282,6.014-.459*i,.379,.353,'623128','arialbd.ttf',.058)
    block(x+.24,y,6.532,2.271,4.875,.153,'757975')
    for u in (x-.764,x+1.221):
        block(u,y,6.401,.069,4.691,.13,K)
    for u in row(x+.24,2.149,7):
        block(u,y,6.631,.042,4.869,.047,S)
    for v in row(y,4.695,6):
        block(x+.24,v,6.401,2.205,.077,.107,D)


def conifer(x,y,h):
    tube('Cemara',(x,y,0),(x,y,h),.18,'513f31',9,r2=.026)
    solid(x,y,.389,.389)
    for i in range(14):
        z=h*(.24+.054*i)
        r=1.848-.102*i
        for j in range(5):
            t=j*tau/5+i*.715
            tube('Dahan',(x,y,z),(x+r*cos(t),y+r*sin(t),z+.371),.049,'38472c',5,r2=.012)
            leaves(x+r*.751*cos(t),y+r*.751*sin(t),z+.394,r*.434,.277)


def hotel(w):
    # Recessed lobby between two white, faceted balcony stacks.
    building('puri-gardenia',15.75,14.52,27.94,15.16,10.566,'dddcd3')
    for x in (6.56,24.94):
        building('gardenia-bay-'+str(round(x)),x,12.867,9.54,1.653,10.51,IVORY)
        for z in (1.886,5.16,8.481):
            for u in (x-2.17,x+2.17):
                dark_glass(u,12.854,z,2.312,1.772,2,'4a4140')
                block(u,12.738,z-.943,2.437,.349,.133,WHITE)
                if z>3:
                    vent(u-1.664,12.804,z+.574)
        for z in (3.614,6.938):
            block(x,12.329,z-.345,9.73,2.137,.337,IVORY)
            outline=[(x-4.87,11.30),(x-2.8,11.30),(x-1.395,10.897),
                     (x+1.395,10.897),(x+2.8,11.30),(x+4.87,11.30)]
            for a,b in zip(outline,outline[1:]):
                planter(a,b,z)
            block(x,11.241,z-.339,3.06,.66,.388,WHITE)
        block(x,12.49,10.527,9.99,2.28,.364,WHITE)
        block(x,12.516,10.21,9.87,2.046,.244,CREAM)
    block(15.75,14.003,8.09,9.323,2.638,8.458,WHITE)
    block(15.75,14.001,12.168,27.922,2.568,3.677,IVORY)
    block(15.75,21.971,12.2,27.931,14.213,3.613,IVORY)
    for x in row(15.75,27.9,10):
        for k in range(11):
            u=x+(k-5)*.247
            h=.127+.69*((k-5)/5)**2
            block(u,12.859,14+h/2,.252,.279,h,IVORY)
            for j in range(int(h/.113)):
                block(u,12.711,14+.113*j,.243,.014,.014,S)
    for z in (5.196,8.555,11.813):
        for s in (-1,1):
            with facing(15.75+s*.699,12.411,z,s*.366):
                dark_glass(0,0,0,1.479,2.812,2,K)
                block(0,0,-1.487,1.548,.209,.136,WHITE)
                block(0,0,1.477,1.548,.209,.105,WHITE)
    dark_glass(15.75,14.493,1.63,8.722,3.181,7,K)
    block(15.75,12.314,.123,9.09,4.501,.22,'b4afa6')
    block(15.75,11.22,3.794,9.408,5.045,.237,CREAM)
    for i in range(3):
        arch(12.67+i*3.082,8.474,3.042,3.086,.656)
    for x in (11.126,14.207,17.293,20.374):
        pillar(x,8.823,3.229,IVORY,WHITE,.309)
    block(15.75,8.887,4.443,9.184,.107,.978,'252627')
    label('P U R I   G A R D E N I A',15.749,8.808,4.442,8.896,.667,'cdc6ae','timesbd.ttf',.036)
    for x in (11.936,19.508):
        plant(x,10.382,1.322,.215)
    hotel_sign(20.397,5.269)
    utility_pole(.129,.433,7.207)
    block(.129,.45,6.459,.29,.614,.091,D)
    pavers(w/2,8.729,w-.172,8.385,.031,927)
    concrete(2.083,4.109,10.741,872)
    concrete(w-1.835,3.632,12.89,739)
    for u in (2.061,w-1.837):
        grate(u,4.769,3.603)
    garden(4.14,w-3.68,1.376,4.444)
    bars(4.31,w-3.746,4.984,1.325,WHITE,sill=.171,pitch=.23)
    clipped(4.211,w-3.691,4.535,1.111,.061)
    for x in (4.229,w-3.727):
        pillar(x,4.862,1.301,CREAM,WHITE)
        globe(x,4.862,1.557)
    # Glass guardhouse, open drive to its left.
    x,y=6.714,7.141
    solid(x,y,3.71,2.828)
    block(x,y,.367,3.71,2.828,.739,'d5cfc3')
    for u in (-1.793,1.793):
        for v in (-1.366,1.366):
            block(x+u,y+v,1.558,.127,.125,2.786,WHITE)
    dark_glass(x,y-1.402,1.693,3.441,1.81,4,IVORY)
    for s in (-1,1):
        with facing(x+s*1.849,y,1.733,s*pi/2):
            dark_glass(0,0,0,2.594,1.794,3,IVORY)
    roof(x,y,2.826,4.733,3.86,1.61,'68594b')
    conifer(10.605,6.3,14.462)
    conifer(26.912,6.742,13.277)
    banyan(7.866,3.083,15.852,802,ivy=True)
    banyan(w-4.478,2.771,14.245,839,ivy=True)
    utility_pole(w-3.968,1.612,7.787)
    block(w-3.969,1.466,3.982,.859,.069,1.232,WHITE)
    label('DIJUAL',w-3.969,1.419,4.393,.729,.159,R)
    label('CIHAMPELAS',w-3.969,1.419,4.073,.761,.098,NAVY)
    block(w-3.969,1.421,3.604,.822,.048,.171,R)
    block(w-.115,15.739,.764,.181,21.613,1.498,'999b94')
    solid(w-.115,15.739,.181,21.613)


if __name__ == '__main__':
    with site('shuttle-penata',CORNER,31.5,29.2,[(2.188,24.503)],
              'BRI & Jackal Holidays',12.575) as w:
        terminal(w)
    with site('kebun-28',31.5,BEND,26) as w:
        side_garden(w)
    with site('rumah-28',BEND,BEND+14.63,26,[(.144,5.192)]) as w:
        house(w)
    with site('puri-gardenia',BEND+14.63,BEND+46.13,30,[(0,4.146),(27.828,31.5)],
              'Hotel Puri Gardenia',1.983) as w:
        hotel(w)
    export_street('Gardenia',(-75.3,-3.6,2.61),(-74.9,18.2,5.66),20.5,26)
