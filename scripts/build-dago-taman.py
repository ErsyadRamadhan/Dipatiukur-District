"""Taman Dago on the west side of the Pasupati crossing.

Run blender -b --factory-startup --python-exit-code 1 -P scripts/build-dago-taman.py
Then use gltfpack -kn -km -noq -c -ce ext on Dago-Taman.glb as for Pasupati.
The plan and 3D model use the same metric radii and tread depths.
"""
from math import asin, cos, pi, sin, sqrt, tau
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parent))
from dago_kit import (A, B, C, D, F, G, H, K, L, M, N, R, S, W, artwork, block, box, disc,
                      leaves, letters, lot, lots, part, plant, pos, row, solid, tree, tube)
from juanda_street import (building, cone, export_street, facing, scooter, strip, walk)

# Local right is north when looking across Juanda from BCA. The granite
# forecourt opens directly onto the path. Leave the western lane continuous.
START, END = 1486.28, 1520.02
CENTRE = (START+END)/2
LEFT, RIGHT = CENTRE-END, CENTRE-START
CY, RADIUS, BASE = 7.32, 7.30, .183
FIRST, RUN, RISE, TIERS = 8.075, .684, .188, 4
TOP = BASE + TIERS*RISE
WIDTH, BACK = 13.35, 26.28
STONE, LIP = '4a4948', 'a29b8d'
SLABS = ('868074','898477','928b7c','918a7c','857f75')
# The atlas positions and hits stay local to the parcel midpoint, so centre
# the whole plaza on the parcel axis. The left pine garden extends to the pier.


def polar(r, a, z):
    return pos(r*cos(a), CY+r*sin(a), z)


def granite(x, y, floor, r=.30):
    # Rounded bollards on recessed steel pins with banded, speckled stone.
    tube('Pin', (x,y,floor), (x,y,floor+.092), r*.344, '343634', 8)
    n = 18
    for j in range(10):
        pts = [pos(x+r*cos(a)*cos(tau*i/n), y+r*cos(a)*sin(tau*i/n),
                   floor+r*(1.02+sin(a)))
               for a in ((j-5)*.303,(j-4)*.303) for i in range(n)]
        faces = [(i,(i+1)%n,(i+1)%n+n,n+i) for i in range(n)]
        if j == 9:
            faces.append(tuple(range(n,2*n)))
        part('Bola andesit',pts,faces,('686760','767568','858372','928f80','99968a')[j//2])
    solid(x, y, r*1.86, r*1.86)


def wedges(name, inner, outer, z, shades, count, gap=0, drop=0, shift=0):
    """Thin rings of paint and paving. Vertical strips form the cut stone edge."""
    for i in range(count):
        a,b = shift+tau*i/count+gap, shift+tau*(i+1)/count-gap
        color = shades[i%len(shades)]
        pts = [polar(inner,a,z-drop),polar(outer,a,z),polar(outer,b,z),polar(inner,b,z-drop)]
        part(name,pts,[(0,1,2,3)],color)


def plaza():
    # Inlaid compass rose on an independently raised circular apron.
    tube('Alas', (0,CY,-.04), (0,CY,BASE-.004), RADIUS, '343332', 128)
    for j in range(1,11):
        wedges('Batu plaza',max(.001,(j-1)*.73),.73*j-.004,BASE, SLABS, j*12,
               .00072,shift=.037*(j%2))
    wedges('Tepi',RADIUS,RADIUS,BASE,(STONE,D,'434342'),128,.0015,BASE-.014)
    for j,r in enumerate((4.24,4.93,5.61,6.31,6.96)):
        colors = ('c94b3c','d06047','d4c979','c7cc82','b9c786','e4c87a','d75745','d64c44')
        wedges('Lingkaran',r-.041,r+.041,BASE+.007,colors[j:]+colors[:j],160,shift=j*.16)
    for r in (1.04,3.21):
        wedges('Kompas',r-.064,r+.064,BASE+.008,('f4f0dc',),112)
    for j in range(8):
        a = j*tau/8
        tip = polar(3.04 if j%2==0 else 2.34, a, BASE+.009)
        left,right = (polar(1.02,a+s*.318,BASE+.009) for s in (-1,1))
        mid = polar(.99,a,BASE+.009)
        part('Mata angin',[mid,left,tip],[(0,1,2)],W)
        part('Mata angin',[mid,tip,right],[(0,1,2)],'d6d4c7')
    for j in range(9):
        a = tau*j/9-.127
        granite(3.877*cos(a), CY+3.877*sin(a), BASE, .315)
    # The crescent of four steps ends in short straight runs on both sides.
    for j in range(TIERS):
        radius, y = FIRST+RUN*j, CY+RUN*j
        floor, z = BASE+j*RISE, BASE+(j+1)*RISE
        t = asin((y-CY)/radius)
        count = 76
        arc = [(radius*cos(a),CY+radius*sin(a)) for a in
               (pi-t-(pi-2*t)*i/count for i in range(count+1))]
        left = -WIDTH
        right = WIDTH
        edge = [(left,y)]+arc+[(right,y)]
        back = [(right,BACK),(left,BACK)]
        part('Undakan', [pos(x,v,z) for x,v in edge+back],
             [tuple(range(len(edge)+len(back)))],('787365','827c70','7e796c','898476')[j])
        loop = edge+back+[edge[0]]
        for i,((x,v),(u,w)) in enumerate(zip(loop,loop[1:])):
            for za,zb,c in [(floor,z-.026,STONE if i%4 else '43413c'),(z-.026,z,LIP)]:
                part('Pundak tangga',[pos(x,v,za),pos(u,w,za),pos(u,w,zb),pos(x,v,zb)],
                     [(0,1,2,3)],c)
    for i, (char, c) in enumerate(zip('DAGO', ('e32c32','32bc4b','efac20','1561de'))):
        x = (i-1.5)*5.08
        y = CY+sqrt(11.94**2-x*x)
        yaw = -.42*x/11.94
        with facing(x,y,TOP,yaw):
            block(0,0,.095,1.09,.635,.19,'333235')
            block(0,0,.186,1.17,.653,.05,K)
            letters(char,0,0,1.198,1.36 if char!='D' else 1.23,1.99,c,
                    'ariblk.ttf',depth=.454,resolution=8,closed=True)
        solid(x,y,1.26,.63,yaw)


def press(label,lower,upper,z,h,coords,led=False):
    # Source rectangles are picked on the supplied photos. Preserve their
    # pixels and let the planes on the booth, its return and the LED carry UVs.
    image,w,d = ('taman-dago-led.png',1564,907) if led else ('pos-dago.png',789,686)
    corners=[pos(*v,z+t*h) for v,t in ((lower,0),(upper,0),(upper,1),(lower,1))]
    artwork('taman-dago-'+label,image,corners,[(x/w,1-y/d) for x,y in coords],
            emission=1.53 if led else 0)


def pos_dago():
    # The second screen faces approaching northbound traffic. Its splayed
    # piers continue down behind the offset traffic-police kiosk.
    x,y,yaw = 11.88, 4.33, -.682
    with facing(x,y,BASE,yaw):
        for s in (-1,1):
            block(3.18*s,.451,2.41,.55,1.21,4.82,'696d69')
            box('Kaki videotron',s*.81,.47,2.31,.88,1.14,4.62,'657078',lean=(s*1.02,0))
            box('Pita',s*.81,-.12,2.31,.34,.104,4.62,'394452',lean=(s*1.02,0))
            box('Mahkota',s*.59,.422,8.45,.47,.82,2.38,'74797c',lean=(-s*1.11,0))
            box('Jalur mahkota',s*.59,-.012,8.45,.243,.10,2.38,'333843',lean=(-s*1.11,0))
        block(0,.043,6.118,8.032,.69,4.416,'575f64')
        block(0,-.314,6.118,7.878,.136,4.148,'222631')
        block(0,-.02,8.311,8.16,.89,.126,'404448')
        for u in row(0,7.91,10):
            block(u,.397,6.118,.055,.135,4.216,'3a4147')
        press('Videotron',(-3.835,-.39),(3.835,-.39),4.155,3.926,
              [(1071,351),(1347,302),(1346,81),(1071,190)],True)
    for u in (-3.18,0,3.18):
        solid(x+u*cos(yaw)-.46*sin(yaw),y+u*sin(yaw)+.46*cos(yaw),.56 if u else 1.43,1.22,yaw)
    x,y,yaw = 10.461, 2.146, -.42
    with facing(x,y,BASE,yaw):
        block(.413,.39,1.225,4.028,2.1,2.45,'787e84')
        block(-.427,-.145,.43,2.96,2.234,.86,'b7c3ca')
        block(-.427,-.145,1.499,2.96,2.226,1.295,'142025')
        # Shallow reflections, sill and service window frames on the glazing.
        for i in range(4):
            block(-1.883+.957*i,-1.272,1.493,.045,.052,1.382,'343941')
        for z in (.83,2.12):
            block(-.427,-1.287,z,3.048,.136,.052,'c2bfb3')
            block(-1.945,-.111,z,.08,2.41,.044,'90959b')
        block(1.648,-.183,1.193,1.195,2.078,2.386,'bac9cc')
        block(-.377,-.213,2.654,3.512,2.489,1.112,'e5dfc9')
        for z in (2.112,3.231):
            block(-.377,-.213,z,3.57,2.58,.08,'e3ded0')
        press('TolakAngin',(-2.118,-1.469),(1.364,-1.469),2.156,1.026,
              [(216,196),(544,197),(542,80),(215,70)])
        press('Pesan',(-2.14,1.021),(-2.14,-1.451),2.156,1.026,
              [(157,199),(210,196),(208,71),(156,100)])
        press('LaluLintas',(-1.907,-1.274),(1.044,-1.274),.031,.783,
              [(251,455),(504,449),(502,365),(246,371)])
        press('Poster',(1.062,-1.237),(2.241,-1.237),.035,2.061,
              [(511,446),(617,441),(615,216),(510,216)])
        block(2.271,.32,1.62,.116,2.64,3.24,'515961')
        block(.295,.25,3.255,4.195,2.751,.146,'b0b3ae')
        for u in (2.68,2.935):
            block(u,-.721,.313,.203,.455,.608,'d84519')
            block(u,-.721,.591,.204,.271,.224,'ec5622')
            block(u,-.965,.516,.118,.055,.146,'dab33b')
    solid(x,y,4.51,2.644,yaw)
    cone(13.236,.436)


def pine(x,y,h,base=0):
    # Irregular whorls along a tapering trunk, with a central spire. Sprays
    # share the same crown mesh as the avenue in both Blender and the game.
    tube('Cemara',(x,y,-.1),(x+.09,y,h+base),.0147*h,'564e41',9,r2=.033)
    for j in range(8):
        z = base+h*(.29+.091*j)
        reach = (.196-.017*j)*h
        for k in range(5):
            a = x+2.43*j+k*tau/5
            r = reach*(.82+.147*cos(a*2.3))
            tip = (x+r*cos(a),y+r*sin(a),z+h*(.022+.025*sin(a)+.004*j))
            tube('Dahan cemara',(x+.06,y,z-.023*h),tip,.058,'524d40',5,r2=.016)
            if k%2 == j%2:
                leaves(x+.744*r*cos(a),y+.744*r*sin(a),tip[2],.59*reach+.135,.059*h)
    leaves(x,y+.087,base+.916*h,.062*h,.139*h)
    solid(x,y,.027*h,.027*h)


def garden():
    # The plinth on the far side continues as a shaded pedestrian path.
    for s in [-1,1]:
        block(s*7.568,23.159,TOP+.015,11.475,6.03,.051,'526437')
        block(s*7.568,20.154,TOP+.054,11.57,.138,.154,LIP)
        for i,u in enumerate(row(7.59*s,11.16,11)):
            plant(u,20.514,.964+.182*cos(i),TOP+.03,False)
        for d in (.93,1.98,3.03):
            tube('Rambat',(s*1.83,20.09+d,TOP),(s*1.83,20.09+d,TOP+.88),.034,K,6)
        for h in (.39,.87):
            tube('Pagar',(s*1.83,21,TOP+h),(s*1.83,23.14,TOP+h),.023,K,6)
        solid(s*1.83,22,.08,2.22)
        x,y = s*4.5,20.29
        tube('Tiang',(x,y,TOP),(x,y,TOP+4.36),.053,D,8,r2=.034)
        for b in (-1,1):
            arch=[(x+.872*b*(1-cos(t*pi/16)),y,TOP+4.355+.965*sin(t*pi/16)) for t in range(9)]
            for a,t in zip(arch,arch[1:]):
                tube('Lengan',a,t,.029,D,6)
            block(x+.89*b,y,TOP+5.301,.251,.173,.074,H)
        solid(x,y,.136,.136)
    for x,y,h in [(-11.68,12.13,15.1),(-8.9,20.89,16.23),(-5.62,24.83,14.34),
                  (5.77,21.51,13.67),(10.38,17.34,17.22),(12.1,24.54,14.38)]:
        pine(x,y,h,TOP)
    for x,y,h in [(-16.182,4.024,15.76),(-14.536,14.33,18.04),(-15.97,19.16,14.26),
                  (15.64,7.11,13.847)]:
        pine(x,y,h)
    for x in (-13.39,13.39):
        block(x,17.13,.73,.21,18.34,1.69,'69665a')
        solid(x,17.13,.23,18.46)
    # Stair edges, terrestrial ground and the rear wing seen between the trees.
    for x in (-8.97,8.93):
        solid(x,23.136,8.66,6.05)
    block(0,26.53,.781,27,.496,1.617,'686e63')
    solid(0,26.55,27,.455)
    building('taman-dago-belakang',-.73,28.64,21.5,9.83,12.57,'dddcd2')
    for z in (1.77,5.02,8.28,11.53):
        block(-.73,28.39,z,21.89,.627,.366,'e9e7df')
        for x in row(-.73,21.33,9):
            block(x,28.268,z,.436,.748,3.31,'edebe2')
            if abs(x)>2.41:
                block(x+1.18,28.556,z-1.08,1.204,.19,1.37,'576565')
    for u in row(-.73,21.4,31):
        block(u,28.211,12.211,.155,.252,.921,H)
    for u in (-15.13,-12.45,-9.81,-7.242,-3.36,4.49,7.082,11.751,14.252):
        leaves(u,24.11+sin(u),6.41+.88*sin(u),3.391,3.746)
        leaves(u,23.11+cos(u),3.98+.343*sin(u),2.52,1.99)
        tube('Batang',(u,24,.81),(u+.283,24,6.6),.155,'584634',8,r2=.085)
    for u in (-14.65,-11.71,10.94,14.244):
        tree(u,27.741,12+2.56*sin(u))
    for i,x in enumerate((3.283,3.723,4.163)):
        block(x,19.536,TOP+.37,.392,.43,.738,('2861a0','d69124','338747')[i])
        block(x,19.536,TOP+.781,.435,.459,.09,K)
    solid(3.72,19.54,1.34,.52)


def apron():
    walk(LEFT,RIGHT)
    strip('Paving',LEFT,RIGHT,0,39,.008,'8d887a')
    for u in row(0,32.77,11):
        block(u,-2.023,.023,.116,4.029,.006,'d6d2c5')
    strip('Jalur landai',LEFT,RIGHT,-3.846,.14,.026,'dfd9c9')
    strip('Pemandu',LEFT,RIGHT,-.394,.263,.027,'c6b68b')
    for x in (-14.1,-9.26,3.256,12.56):
        granite(x,-3.347,.025,.273)
    for x in (-7.352,-6.173):
        block(x,-2.906,.233,.414,.449,.446,'79776a')
        solid(x,-2.906,.425,.443)
    # The stage projects 1.16 m into the front walk.
    for s in [-1,1]:
        n=32
        angle = asin((CY-1.16)/RADIUS)
        edge=[(RADIUS*s*cos(i*angle/n),CY-RADIUS*sin(i*angle/n)) for i in range(n+1)]
        pts=edge+[(s*WIDTH,1.16),(s*WIDTH,CY)]
        idx=list(range(len(pts)))
        if s==-1:
            idx.reverse()
        part('Plataran', [pos(x,y,BASE-.006) for x,y in pts],[tuple(idx)],'858076')
        # Low returns leave the round front of the stage proud of the apron.
        corner = abs(edge[-1][0])
        block(s*(WIDTH+corner)/2,1.169,.089,WIDTH-corner,.041,.177,STONE)
        block(s*WIDTH,(CY+1.16)/2,.089,.052,CY-1.16,.177,STONE)
    # A narrow return at the straight ends of the semicircle.
    for s in (-1,1):
        pts=[(s*FIRST*cos(i*pi/2/48),CY+FIRST*sin(i*pi/2/48)) for i in range(49)]
        part('Akses', [pos(x,y,BASE-.0045) for x,y in pts+[(0,CY)]],
             [tuple(range(50)) if s>0 else tuple(reversed(range(50)))],'847f71')
    # Pedestrian signal and slim black-and-white public light.
    x,y=6.48,-2.735
    block(x,y,.124,.346,.366,.213,'868072')
    tube('Sinyal',(x,y,.15),(x,y,3.79),.064,'777771',8)
    block(x,y,3.41,.203,.357,.667,'565b55')
    for z,c in [(3.241,'37493e'),(3.573,'c63e31')]:
        tube('Lensa',(x-.105,y,z),(x-.134,y,z),.112,c,12)
        tube('Kap',(x-.103,y,z+.119),(x-.269,y,z+.119),.105,D,6,r2=.015)
    solid(x,y,.327,.33)
    block(-8.49,2.613,1.32,.245,.236,2.477,K)
    block(-8.49,2.486,1.556,.201,.043,1.56,'e6e5dd')
    solid(-8.49,2.613,.275,.27)
    # Tent and motorcycle bay facing the underpass.
    x,y=-15.32,1.87
    for a in (-1,1):
        for b in (-1,1):
            tube('Penyangga',(x+a,y+b,0),(x+a,y+b,2.45),.038,S,6)
    tube('Tenda',(x,y,2.25),(x,y,3.52),1.786,'dbd5be',4,r2=.082)
    block(x,y+.86,1.097,2.208,.175,2.228,'929c8e')
    block(x,y,0.54,1.496,.916,1.06,'6c8277')
    solid(x,y,2.028,1.897)
    for i in range(8):
        scooter(-15.134-.088*cos(i),5.627+.926*i,-1.26+.087*cos(i),i)
    solid(-15.126,8.859,1.684,7.313)


lot('taman-dago',START,END,'Taman Dago',39,0,west=True,street=True)
lots[-1].update(buildings=[],plaza=dict(y=CY, radius=RADIUS, first=FIRST,
    run=RUN,rise=RISE,tiers=TIERS,base=BASE,apron=1.16,halfWidth=WIDTH,back=BACK))
apron()
plaza()
pos_dago()
garden()
export_street('Taman',(-CENTRE,-3.99,2.743),(-CENTRE,21.42,3.64),21,33,local=True)
