"""Jl Ir H Juanda west frontage, measured in metres along -X, facing -Y.
Build via blender -b --factory-startup -P scripts/build-dago-barat.py.
Lot boundaries and setbacks estimated from supplied street views.
"""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).parent))
from dago_kit import *
from du_blender import parts
from mathutils import Matrix

orange, gold, clay, timber = 'f26a21','dda646','ae5036','543628'

def bench(x):
    solid(x,-3,2.12,1.28)
    for y,h in [(-3.55,.45),(-3,.77),(-2.45,.45)]:
        for u in [-.87,.87]:
            block(x+u,y,h/2,.065,.29,h,K)
        for v in row(y,.37,4):
            block(x,v,h,2.14,.081,.074,'795843')

def site(key,a,b,title='',depth=29,entry=0,shade_at=(),lamp=None,seat=None):
    trees[key]=shade_at
    if lamp is not None:
        lamps[key]=lamp
    lot(key,a,b,title,depth,entry,west=True)
    if seat is not None:
        bench(seat)
    # Keep the cable supports out of the driveways, next to an existing trunk.
    if a>=118 and shade_at:
        x=shade_at[-1]+.8
        y=-2.84
        solid(x,y,.18,.18)
        line((x,y,0),(x,y,7.31),.081,D)
        block(x,y,6.94,.12,.94,.098,D)
        for j in range(3):
            v=y-.32+j*.31
            for end in [-(b-a)/2,(b-a)/2]:
                pts=[]
                for i in range(6):
                    t=i/5
                    pts.append((x+(end-x)*t,v,6.92-.43*t-.19*sin(pi*t)+.09*j))
                for p,q in zip(pts,pts[1:]):
                    line(p,q,.022,K)
    if key in ('cimb-niaga','ftl','nike','toyota','dago157','dago129','spbu','gacoan'):
        x=lamp
        disc('Rambu',x,-3.83,2.77,.39,.39,R)
        disc('Rambu',x,-3.84,2.77,.325,.325,W)
        label('P',x,-3.85,2.77,.28,.46,K)
        line((x-.26,-3.88,3.03),(x+.26,-3.88,2.51),.043,R)
    # Raised stone beds on the kerb side of the pedestrian walkway.
    for x in shade_at:
        block(x,-4.83,.062,3.55,1.09,.22,M)
        hedge(x,-4.8,3.43,.37,.15)
        for u in row(x,3.3,5):
            plant(u,-4.61,.66+.18*cos(u),.4,False)

def park(xs,y):
    for x in xs:
        for q in [-1,1]:
            block(x+q*1.19,y+2,.023,.068,5.22,.011,'dedbc8')
        block(x,y+4.41,.081,1.32,.23,.16,M)
    for i,x in enumerate(xs):
        car(x,y+.18*sin(i),[D,W,'a6acb2',K,W,R,H,N][i%8])

def cone(x,y):
    block(x,y,.04,.41,.42,.08,D)
    tube('Cone',(x,y,.08),(x,y,.72),.177,orange,9,r2=.043)
    tube('Tape',(x,y,.37),(x,y,.47),.12,W,9,r2=.101)

def line(a,b,r,c):
    tube('Trim',a,b,r,c,6)

def gable(x,y,z,w,h,d,face,edge,cap=D):
    graphic('Gable',y,[(x-w/2,z),(x+w/2,z),(x,z+h)],face)
    for q in (-1,1):
        u=x+q*w/2
        p=[pos(x,y-.47,z+h),pos(u,y-.47,z),pos(u,y+d,z),pos(x,y+d,z+h)]
        part('Pitch',p,[(0,1,2,3) if q>0 else (3,2,1,0)],cap)
        line((u,y-.48,z),(x,y-.48,z+h),.125,edge)

def ribs(x,y,z,w,h,n,m,c):
    for i in range(n+1):
        block(x-w/2+w*i/n,y,z,.067,.21,h,c)
    for j in range(m+1):
        block(x,y,z-h/2+h*j/m,w,.22,.065,c)

def stop_arm(x,y):
    solid(x,y,.62,.62)
    block(x,y,.68,.58,.55,1.34,D)
    block(x+1.6,y,1.12,3.34,.11,.11,W)
    for i in range(5):
        block(x+.43+i*.64,y,1.12,.27,.12,.12,R)

def lane(key,a,b,name,width,depth):
    lot(key,a,b,name,depth,west=True,street=True)
    w=(b-a)/2
    for i,y in enumerate(row((depth-6.7)/2,depth+6.7,14)):
        block(0,y,-.17,2*w,(depth+6.7)/14,.37,'5b5b59')
        if i>2:
            block(0,y,.021,.097,1.66,.007,C)
        for q in (-1,1):
            block(q*(w+width/2)/2,y,-.12,w-width/2,(depth+6.7)/14,.43,'99978d')
            block(q*(width/2-.22),y,.022,.093,(depth+6.7)/14,.009,W)
    for x in row(0,width-.6,11):
        block(x,-2,.025,.36,2.59,.01,W)
    for q in (-1,1):
        for y in range(7,depth,10):
            tree(q*(w-.51),y,10+cos(y))
            for j in range(4):
                u=q*(w-.51)+1.29*cos(j*1.57)
                v=y+1.78*sin(j*1.57)
                line((q*(w-.51),y,3.68),(u,v,6.1),.108,M)
                tube('Branches',(u,v,5.42),(u,v,7.8),1.38,F,8,r2=2.21)
                tube('Leaves',(u,v,7.8),(u,v,9.61),2.21,L,8,r2=.69)
        block(q*w,depth/2,.62,.18,depth,1.38,M)
        solid(q*w,depth/2,.18,depth)
    x=w-.52
    line((x,0,0),(x,0,3.48),.071,K)
    board(name,x-.81,-.11,3.29,3.44,.54,'245d47')
    hedge(0,depth,2*w,2.5)
    solid(0,depth,2*w,.72)

# Simpang Dago. The existing police booth and gantry stay at the corner.
site('hokben-dago',19,42,'HokBen & TOMORO Coffee Dago',17,4)
mass(0,3.6,20.3,11.62,D,12)
panes(0,3.58,9.46,20.17,4.13,13,3,K,True)
panes(0,3.58,5.69,19.8,3.15,11,1,K)
panes(0,3.58,1.77,19.8,3.35,10,1,K)
for z,c in [(3.68,orange),(7.37,orange),(11.68,K)]:
    block(0,2.42,z,20.68,2.83,.32,c)
for y in row(9.53,11.62,7):
    block(10.18,y,9.49,.1,1.61,3.91,'345676')
    block(10.23,y,5.65,.08,1.57,2.8,G)
for x in [-10,-.4,10]:
    block(x,1.31,3.52,.35,.47,7.26,D)
    solid(x,1.31,.35,.47)
ribs(0,1.16,4.31,19.84,.89,31,2,W)
label('TOMORO COFFEE',3.4,.99,5.15,10.14,.8,W,depth=.09)
block(-5.2,1.14,2.03,9.58,.4,3.82,'ffb71b')
block(-5.19,.91,1.2,7.41,.09,2.32,K)
board('HokBen',-5.2,.82,3.05,5,1.09,'ffbc21',K)
label('TOMORO COFFEE',4.26,.98,3.68,5.1,.26)
for i in range(8):
    block(4.48,1.46+i*.25,.4+i*.19,4.99,.25,.26,'635744')
for x in [1.92,6.97]:
    line((x,-.46,.96),(x,3.31,2.8),.059,S)
    for y in [-.46,1.38,3.31]:
        line((x,y,.21+.48*y),(x,y,1.19+.48*y),.045,S)
for i in range(5):
    block(4.5,-.33+i*.31,.075*(i+1),5,.32,.15*(i+1),S)
fence(-10.94,-1.1,K,D)
block(-9.3,.47,3.5,.23,.26,7,D)
board('HokBen',-9.3,.18,6.32,3.38,1.93,A,K)
block(-9.3,.17,5.41,3.38,.2,.17,R)

site('shu-guo',42,62,'Shu Guo Yin Xiang',23)
mass(0,8,19.5,5.23,W,13)
panes(0,8,1.83,19,3.44,12,1,timber)
for i,x in enumerate(row(0,19,5)):
    z=6.54-abs(i-2)*.68
    block(x,7.53,(z+3.58)/2,3.84,1,z-3.58,W)
    for q in [-1,1]:
        line((x+q*1.98,6.87,z+.44),(x+q*1.43,6.87,z+.09),.107,clay)
        block(x+q*1.8,7,1.87,.19,.23,3.75,R)
    block(x,7.11,z,3.95,1.03,.2,clay)
    disc('Lantern',x,6.88,3.32,.27,.34,R)
label('蜀国印象',0,6.87,5.46,4.06,.91,K,'msyh.ttc')
block(-2.65,6.88,5.46,.88,.13,.96,R)
label('蜀',-2.65,6.79,5.46,.62,.69,W,'msyh.ttc')
label('Shu Guo Yin Xiang',0,6.84,4.48,6.5,.42,R)
park([-8,-5.37,4.7,7.4],1.52)
site('villa-gapura',62,85,depth=27,lamp=4,seat=1)
villa(13,18,clay)
hedge(0,1.42,22.5,2.72)
mass(0,.12,22.6,1.57,D,.37)
for x in [-9,8]:
    tree(x,4,10,True)

site('seuri',85,118,'Seuri Imah Sunda',29,-11)
lime='a6ba51'
mass(0,9.4,29,9.16,K,15)
panes(0,9.4,2.28,28,4,14,1,timber)
for x in row(0,29,8):
    block(x,5.81,2.1,.39,.48,4.4,'875834')
    solid(x,5.81,.39,.48)
block(0,6.39,4.42,30.54,7.19,.48,K)
block(0,7.91,6.99,29.7,3.2,4.66,'6e8236')
ribs(0,6.19,6.99,29.7,4.65,88,14,lime)
for x in row(0,29.7,11):
    block(x,6.14,7,.14,.25,4.69,lime)
block(-7.12,6,6.99,10.6,.24,4.6,'95a643')
label('SEURI',-6.6,5.81,7.34,6.7,1.6,W,'timesbd.ttf',.09)
label('I M A H   S U N D A',-6.6,5.81,6.07,4.76,.38)
for i in range(7):
    disc('Flower',-10.83+.45*cos(i*tau/7),5.8,7.24+.42*sin(i*tau/7),.26,.27,W)
for u in row(5.5,21.5,6):
    block(u,.62,1.63,3.56,.42,3.43,W)
    block(u,.37,1.68,3.28,.11,2.94,'577132')
    ribs(u,.28,1.68,3.28,2.94,10,9,lime)
    plant(u,1.43,3.97)
solid(5.5,.62,21.5,.42)
hut(-6.9,1.08)
for x in [-15,13.5]:
    tree(x,3.8,7.54,True)
for i in range(10):
    z=2.35*i
    for q in [-1,1]:
        line((10+q,25,z),(10+q,25,z+2.35),.071,S)
        line((10+q,25,z),(10-q,25,z+2.35),.04,S)

site('renovasi',118,131,depth=23,shade_at=[-4])
mass(0,6,12,5.1,C)
mass(0,.17,12.54,2.39,'ae9170',.21)
ribs(0,.13,1.18,12.5,2.4,14,1,M)

site('aroem',131,169,'Aroem Dago',37,14,[-16,-9,8],4,1)
villa(22,31,'484744',4.91)
block(0,20.31,4.22,31,.67,.77,W)
disc('Seal',0,20.7,6.78,1.6,1.6,gold)
disc('Seal',0,20.65,6.78,1.45,1.45,D)
for i in range(8):
    a=i*pi/4
    line((1.32*cos(a),20.54,6.78+1.32*sin(a)),(1.32*cos(a+2.36),20.54,6.78+1.32*sin(a+2.36)),.067,gold)
label('A R O E M',0,20.35,5.15,6.3,.61)
park([-14,-11.3,-8.6,-6,5.5,8.2,11,14],13)
park([-6,-3,1,4,7],2.6)
mass(0,.36,18,.68,'635e54',1.07)
hedge(0,.86,17.8,.44,.66)
label('GREY  MARTHA',-2,.31,1.29,10,.75,W,'timesbd.ttf',.1)
label('The Timeless',5.75,.31,1.15,4.75,.53,W,'timesi.ttf')
mass(-15,1.44,3.2,2.75,W,3)
panes(-15,1.41,1.73,3,1.3,3,1,K)
block(-15,2.69,2.74,3.56,3.72,.31,'176573')
stop_arm(-13,2)
for j,name in enumerate(['GREY','MARTHA','AROÉM']):
    board(name,10,.9,3.4+j*1.11,3.1,1.06,K if j!=1 else W,W if j!=1 else K)
block(10,1.11,1.56,.27,.28,3.02,K)
site('proyek-barat',169,181,depth=24,shade_at=[4],lamp=-4)
mass(0,7,11.7,8.5,W)
panes(0,7,2.05,11.1,3.62,5)
panes(0,7,6.36,11.2,3.72,5,1,K)
ribs(0,6.42,6.47,11.81,4.17,51,14,C)
for u in row(0,11.6,6):
    block(u,6.3,6.47,.37,.8,4.28,W)
fence(-5.8,5.8,M,S,True)
for u in [-3,-1.68,-.36]:
    block(u,-.48,.61,1,.69,1.12,F)
    block(u,-.48,1.18,1.11,.78,.11,'234331')
solid(-1.68,-.48,3.65,.7)
site('kios',186,202,depth=26,shade_at=[-6,5],lamp=-4)
mass(0,12,15,5.14,C)
panes(1,12,1.82,8,3.31,4,1,K)
block(1,11.6,4.12,5,.96,2,clay)
block(1,11.07,4.37,4.6,.16,1.35,D)
for x in [-1.31,3.31]:
    block(x,11.54,1.61,.37,.83,3.3,clay)
fence(-7.77,7.77,K,D,True)
board('TERIMA KASIH',1,.09,.84,5.1,1.29,gold,K)
hut(-6,1.3)
site('cimb-niaga',202,237,'CIMB Niaga Dago',36,14,[-14,-6,2,10],-11,6)
villa(21,27,clay)
board('CIMB NIAGA',0,19.45,3.62,8,1.23,R)
park([-13,-10.3,-7.6,-4.9,3.6,6.4,9.2,12],12.5)
park(row(0,21,8),2.1)
fence(-16.8,10.9,S,M)
hedge(-1,1,23,.82)
block(-12,.25,.84,8,.46,1.61,D)
label('CIMB NIAGA',-12,-.04,1,6.81,.69,R,depth=.099)
lane('dayang-sumbi',237,250,'Jl. Dayang Sumbi',8.4,57)
site('saisan',250,278,'Saisan Teppan',30,-9,[-4,5,11],9)
mass(0,15,24,6.52,D)
panes(0,15,2,22,3.61,12,1,K)
block(0,13.4,4.11,25.32,4,.28,W)
for x in row(0,23,37):
    block(x,14.57,5.4,.19,.55,2.24,'866147')
mass(3,.4,17,.69,M,1)
hedge(3,1,16,.52,.63)
label('S A I S A N',1,.23,1.38,8,.86,W,depth=.074)
park([-4,-1.2,1.6,4.4],3.4)
tree(10,3,8,True)
site('circle-k',278,302,'Circle K Juanda',23,0,[-8,8],6)
mass(0,9,21,4.22,W)
panes(0,9,1.7,18.6,3.13,10)
for x,y,z,w,h in [(1,8.7,3.62,10,1.29),(-9,.21,4,2.12,2.35)]:
    block(x,y,z,w,.22,h,R)
    block(x,y-.02,z-h*.54,w,.22,.16,orange)
    r=h*.388
    disc('Roundel',x+w*.31,y-.13,z,r,r,W)
    label('K',x+w*.31,y-.16,z,r*1.3,r*1.6,R)
label('CIRCLE',.32,8.52,3.64,4.95,.68)
block(-9,.37,1.97,.16,.16,4,W)
solid(-9,.37,.24,.26)
block(-6,5.98,3.41,5.34,6.92,.25,timber)
for y in [2.67,5.04,7.4]:
    block(-8.39,y,1.7,.21,.21,3.4,timber)
    block(-6,y,.68,2.4,.76,.15,D)
    for q in [-1,1]:
        block(-6,y+q*.68,.27,2.3,.45,.57,'992e25')
solid(-6.2,5.3,4.7,7.14)
bikes(8.38,3,5)
site('dago157',302,326,depth=28,shade_at=[-9,7],lamp=5,seat=3)
villa(12,20,T)
block(0,10.9,4,21,1.71,1.49,S)
fence(-11.75,11.75,K,C)
hedge(1,8,14,2.78)
for key,a,b in [('dago155',326,357),('dago153',357,375),('taman-ix',385,406)]:
    w=(b-a)/2
    site(key,a,b,depth=28,shade_at=[3-w,w-3],lamp=-4,seat=4 if w>10 else 0)
    villa(14,2*w-4,clay,arch=True)
    block(-w/2-1,6,.03,w-2,10,.08,L)
    tree(-w+2,7,7.8,True)
    fence(-w+.3,1,D,C)
    fence(w-4,w-.3,D,C)
    hedge(-w/2,2,w-1,1.65)
    for x in (3-w,w-3):
        for i,c in enumerate((B,A,'277448')):
            tube('Band',(x,-2.98,.58+i*.24),(x,-2.98,.82+i*.24),.316,c,10)
lane('jl-ix',406,417,'Jl. IX',6,39)

site('skin',417,455,'Bandung Skin Centre',30,8,[-14,3,14],-6,-4)
villa(15,18,clay)
fence(-18.8,5,D,M)
fence(11,18.8,D,M)
label('BANDUNG SKIN CENTRE',-3.2,.04,1.05,12.83,.65,H,depth=.067)
board('QACA',3.91,.083,1,1.36,1.21,K)
bikes(-6,9,7)
tree(-8,3,6,True)
for x in [-14,14]:
    hedge(x,2,7)
    tree(x,10,8)

site('ftl',455,490,'FTL Gym Dago',36,-14,[-12,6,14],-9,-2)
mass(0,19,32,13.82,'928f87',15)
panes(0,19,2.45,31.54,4.56,14,1,K)
for x in row(0,32,4):
    block(x,18.41,2.4,.4,1.23,4.82,W)
# Warm satin cladding, with narrow recessed joints between sheets.
for i,x in enumerate(row(0,32,24)):
    for j,z in enumerate(row(9.31,9.02,4)):
        shade=('a39f95','aca89f','b5b1a9','c2bfb6')[j]
        panel('Aluminium',x,18.94,z,32/24-.022,2.23,shade,'Satin')
        block(x-.61,18.91,z+1.04,.044,.035,.044,'e0ddd5')

# Separate tapered strokes with a blue return below the raised white faces.
def ftl_stripe(points,white):
    graphic('Stripe return',18.80,[(x+.08,z-.27) for x,z in points],
            '184b91' if white else '193e78')
    graphic('Stripe',18.72,points,'f7f8f9' if white else '205eb7')

ftl_stripe([(-16,7.14),(-13.9,7.14),(-5.9,9.86),(-3.6,9.86),(.8,11.25),
            (-5.9,11.25),(-13.9,8.54),(-16,8.54)],True)
ftl_stripe([(-16,4.99),(-13.9,4.99),(-6.1,7.72),(-3.8,7.72),(-.15,9.1),
            (-6.1,9.1),(-13.9,6.39),(-16,6.39)],False)
ftl_stripe([(-10.7,5.05),(-6.1,6.49),(-4.6,6.49),(2,8.06),(4.4,8.06),(10.2,10.79),
            (16,10.79),(16,9.36),(10.2,9.36),(4.4,6.63),(2,6.63),
            (-4.6,5.05)],True)
ftl_stripe([(-2.6,4.99),(2,6.04),(4.4,6.04),(10.2,8.75),(16,8.75),
            (16,7.32),(10.2,7.32),(5.2,4.99)],False)
letters('FTL GYM',10.66,18.78,12.35,9.42,1.43,'fffaf0',depth=.29,shear=.22,resolution=3)
park(row(0,28,10),12.7)
park(row(1,23,8),2.34)
mass(1,.33,23,.51,B,.46)
hedge(1,.97,22.81,.54,.36)
hut(-15,6.28)
for x in [-15.8,-12.8]:
    cone(x,.21)

# Across the same stretch of Juanda as villa-batu (490–515).
site('gacoan',490,515,'Mie Gacoan Dago',40,0,[-10],10)
ink, pink, cyan = '191b1d','ca385e','42b9ef'
mass(0,25,22,4.65,ink,14)
block(1.9,32,6.45,18.2,14,3.6,ink)
gable(1.9,24.82,8.23,19.8,2.84,14.2,ink,K,ink)
panes(1.9,24.79,7.04,18.03,2.31,16,2,ink)
for i in range(-7,8):
    h=2.62-abs(i)*.32
    block(1.9+i*1.12,24.74,8.23+h/2,.06,.1,h,K)
block(1.9,24.71,9.31,11.6,.12,.07,K)
block(1.9,24.64,5.28,18.2,.32,1.1,K)
for x in row(1.9,18,93):
    block(x,24.46,5.26,.03,.04,1,ink)
block(1.9,24.42,5.85,18.2,.16,.1,W)
block(-9.12,24.94,5.85,3.73,.34,2.44,S)
for x in row(-9.12,3.7,10):
    block(x,24.74,5.85,.048,.07,2.43,D)
block(0,23.96,4.63,22.6,2.36,.18,D)
block(0,22.74,4.64,22.62,.09,.15,ink)
# Folding dark doors with two brass rails and a recessed entrance.
for x,w,n in [(-8.94,4,5),(-1.84,1.1,1),(3.53,6.86,7)]:
    panes(x,24.91,2.59,w,3.63,n,1,ink)
    for u in row(x,w,n):
        for z in [1.5,3.58]:
            block(u,24.72,z,w/n-.11,.08,.055,gold)
for x in [-6.8,-3.27,.95,5.53]:
    block(x,24.49,2.59,.27,.41,3.94,ink)
    block(x,24.45,1.33,.34,.55,1.26,H)
    block(x,24.45,1.98,.35,.56,.11,orange)
for i in range(4):
    block(-1.96,23.32+i*.43,.09+i*.09,17.99,.43,.18+i*.18,D)
for i in range(25):
    for j,x in enumerate(row(9,4,10)):
        if x>9.6 and i<17: continue
        block(x,24.86,.78+i*.15,.39,.17,.143,['92583d','a46949','8b5138'][(i+j*3)%3])
for x in [8.1,9.35]:
    block(x,24.33,5.43,.81,.37,.51,ink)
    block(x,24.12,5.46,.62,.09,.08,M)
block(8.59,23.4,1.13,1.43,.85,1.91,K)
for x in [8.28,8.91]:
    block(x,22.96,1.15,.59,.08,1.17,'1c7775')
for x in [-.88,-.45,0,.45,.88]:
    line((x,23.98,.53),(x,23.98,1.6),.04,gold)
for z in [.79,1.6]:
    line((-.88,23.98,z),(.88,23.98,z),.04,gold)
disc('Mie',1.9,24.33,8.89,1.03,1.02,pink)
label('MIE',1.9,24.29,8.91,1.42,1.17,W,'times.ttf')
label('GACOAN',1.9,24.32,7.12,5.42,1.93,cyan,'arial.ttf',.07)
label('MIE PEDAS',.04,24.37,5.28,1.88,.34,pink,'arialbi.ttf')
label('No. 1 di Indonesia',2.8,24.37,5.3,3.4,.42,W)
# Open parking court, parallel bays, kerbed garden and boundary mural.
for x,w in [(-7,9),(6.2,6.4)]:
    for i in range(9):
        block(x,3+i*2.35,.012,w,.09,.018,'dbb259')
    block(x+(w/2 if x<0 else -w/2),12.4,.012,.09,18.8,.018,'dbb259')
block(10.93,7,.13,2.66,13.6,.29,C)
block(10.93,7,.28,2.43,13.37,.045,'73793e')
solid(10.93,7,2.66,13.6)
for q in [-1,1]:
    x=q*12.24
    solid(x,12.5,.18,25)
    for i in range(20):
        block(x,.625+i*1.25,1.37,.15,1.24,2.76,W if q>0 else S)
        if q>0:
            box('Leaf',x-.1,.625+i*1.25,1.28,.08,.64,1.94+.35*sin(i),[L,F,orange,F][i%4],lean=(0,.36))
    bikes(q*9.13,20.39,5)
    line((q*11.7,16,0),(q*11.7,16,6.8),.07,K)
    block(q*11.31,16,6.76,.95,.32,.1,K)
    block(q*11,16,6.68,.31,.26,.05,W)
    cone(q*8.2,.52)
board('MIE GACOAN',-9.25,1.32,1.89,4.94,1.34,W,ink)
for x in [-11.42,-7.08]:
    block(x,1.32,.69,.09,.09,1.38,K)
solid(-9.25,1.32,4.94,.19)

site('dago149',515,535,depth=29,shade_at=[-7,6],lamp=8,seat=2)
villa(13,18,B)
roof(-2,16,4.3,13,13,4.84,'2566aa')
block(0,6,.036,18.5,10,.08,L)
for x in [-7,6]:
    tree(x,5,6,True)
fence(-9.8,9.8,B,W)
for x in row(0,19,44):
    disc('Brass',x,.15,1.41,.061,.061,gold,8)

site('nike',535,562,'Nike Factory Store Dago',31,-9,[-2,7,11],-11)
mass(-3.36,14,18.6,6.72,W,15)
panes(-.11,14,2.11,11.58,3.62,6,1,G)
graphic('Swoosh',13.92,[(-11,5.91),(-11.31,5.11),(-11.22,4.77),(-10.83,4.53),(-10.21,4.62),(-6.49,6.04),(-10.44,5.22),(-10.81,5.29)],orange)
label('NikeFactoryStore',-.16,13.89,5.62,9.17,.98,K)
for i,x in enumerate(row(0,7.64,5)):
    disc('Head',x,13.8,2.69,.18,.22,C)
    box('Shirt',x,13.8,2.05,.61,.1,.81,[H,R,W,K,B][i])
    for q in [-1,1]:
        block(x+q*.19,13.8,1.13,.24,.12,.99,D)
mass(9.44,14,6.81,5.93,G)
board('PUMA',9.43,13.8,4.71,6.7,1.82,R)
fence(-12.9,13.1,H,S,True)
board('SALE    50%',4,.06,.92,6.01,1.42,'482844')
site('dago143',562,582,depth=25,shade_at=[-7,6],lamp=-4,seat=-2)
mass(0,8,16,7.23,W)
roof(0,13.62,7.4,17.8,13.97,2.26,'733f30')
for x in [-5,0,5]:
    panes(x,8,5.36,3.08,2.29,3,1,timber)
    panes(x,8,1.76,4.25,2.91,4,1,timber)
block(0,6.72,3.55,16.21,3,.56,'8b5037')
block(1,7.72,1.52,2,.21,3,timber)
label('143',4,7.62,3,1.09,.42,K)
fence(-9.8,9.8,'234c3d',W)
ribs(0,.19,1.02,19.6,1.31,31,4,'214937')
hedge(-2,1.3,13,1)

# The two working pump centres are local x = -1.8, back = 18.6 and 23.4.
site('spbu',582,627,'SPBU Pertamina Dago',46,-14,[-20,-6,6,19],8,1)
def pertamina(x,y,z,k):
    block(x,y,z,3.03*k,.22,1.93*k,W)
    for dx,dz,col,lean in [(-.75,-.33,N,.51),(.28,-.33,'549131',.51),(.28,.49,R,-.51)]:
        box('Pertamina',x+dx*k,y-.13,z+dz*k,.83*k,.08,.72*k,col,lean=(lean*k,0))

block(0,21,5.96,30,14,1.04,W)
for q in [-1,1]:
    block(q*15,21,6.18,.11,14,.82,R)
    block(0,21+q*7,6.12,30,.12,.88,'d8202f')
pertamina(-13.76,13.85,6.18,.83)
label('PERTAMINA',-8.86,13.89,6.17,6.22,.63)
for x in [-10.3,-1.8,7.45]:
    for y in [16.33,25.67]:
        mass(x,y-.31,.72,5.48,W,.62)
        block(x,y,1,.75,.67,2.2,R)
        block(x,y,4.55,1.34,1.04,.75,R)
    block(x,21,.1,1.75,10.42,.2,S)
    solid(x,21,1.75,10.42)
    for j,y in enumerate([18.6,23.4]):
        block(x,y,1,.94,.89,1.83,R if j else '2b8875')
        block(x,y,1.58,1.14,.94,1,W)
        block(x,y-.488,1.62,.81,.056,.49,K)
        for q in [-1,1]:
            for v in [-.23,.23]:
                line((x+q*.52,y+v,1.91),(x+q*.72,y+v,.41),.044,K)
            line((x+q*.72,y-.23,.41),(x+q*.72,y+.23,.41),.044,K)
        block(x,y,2.17,1.31,1.02,.19,R)
for x in row(0,29,8):
    for y in [15,21,27]:
        block(x,y,5.42,1.26,.28,.06,'fff9d9')
mass(0,34,41,4.51,W,10)
panes(0,34,2.01,39.9,3.42,21)
block(0,33.12,4.4,41.71,2.28,.51,R)
board('bright',-13,31.84,3.91,5.11,1.44,'2f985d')
block(-11,39,8.41,17,9,7.9,W)
for z in [6.74,10.54]:
    panes(-11,34.45,z,15.69,2.03,9)
roof(-11,39,12.58,18.8,11,3,T)
park([-18,-15,13,16,19],27)
car(11,14,W)
car(-6,24,D)
for y in range(2,16,2):
    cone(-17,y)
for x in [-7,0,7]:
    cone(x,5)
mass(1,.41,17,.62,D,2.73)
hedge(1,1.21,16,.82,.61)
block(-3,1.09,4.23,3.02,.66,8.51,W)
pertamina(-3,.68,7.45,1)
for i,name in enumerate(['PERTAMINA','PERTAMAX','PERTALITE','DEX']):
    board(name,-3,.65,5.98-i*.86,3,.81,[R,B,'26834c',D][i])
for x in [2,4,6,8]:
    line((x,2,0),(x,2,6.42),.046,H)
    block(x+.36,2,4.18,.69,.068,4.42,[B,W,R,'299358'][x//2-1])
# Ground lettering follows the entrance lane.
def ground_word():
    label('SELAMAT DATANG',-12,0,0,8.7,.7,W)
    obj=parts[-1][0]
    obj.data.transform(Matrix.Rotation(pi/2,4,'X'))
    obj.location.y=front+1.12
    obj.location.z=.031
ground_word()
for x,y in [(-12,3),(14,3)]:
    for i in range(3):
        block(x,y+.33*i,.021,1.6-.46*i,.34,.016,W)
    block(x,y-.54,.021,.49,1.04,.016,W)

site('krom',627,645,'Krom Bank Dago',27,6,[-7,-1],7,-4)
villa(12,15,'62554a')
fence(-8.7,3,D,M)
mass(-4,.42,8,1.29,M,.41)
label('krom',-4,.32,1.72,4.15,.81,'43338f',depth=.12)
board('krom',7.73,.76,1.92,2.2,.96,W,'403b8a')
site('dago133',645,661,depth=24,shade_at=[-6],lamp=6)
mass(0,6,13,6.81,W)
gable(1,5.64,6.76,5.2,1.29,12,W,W)
for x in [-4,4]:
    panes(x,6,5.37,3.76,2.11,2,1,timber)
block(0,5.21,3.51,13.69,2.27,.51,H)
block(-2,5.87,1.56,8,.32,3.16,timber)
gable(2,3.91,3.72,4.3,1.39,2.11,W,W)
fence(-4,7.8,W,W,True)
hedge(-6,1.13,4,2.64)
tree(-6,4,10)
tree(6,4,9)

site('toyota',661,695,'Wijaya Toyota Dago',34,12,[-15,-8,3.8],-10,-11.7)
mass(0,17,31,10.54,H,15)
panes(0,17,6.92,29.81,4.51,12,2,S,True)
panes(0,17,2.23,29.81,4.13,12,1,S)
block(0,15.94,9.96,31.75,2.39,1.62,W)
block(0,15.91,4.47,31.78,2.44,1.04,W)
block(-6,14.53,4.31,19.71,.29,.53,R)
block(-6,14.53,4.74,19.71,.28,.24,'1b8a66')
for x in [-15,-6,3,15]:
    block(x,14.92,2,.59,.61,4.1,H)
    solid(x,14.92,.59,.61)
label('TOYOTA',-8.19,14.67,10,7.52,1.05,R,depth=.08)
label('Wijaya Toyota',8.11,14.67,10,9,.92,K)
label('Servis & Suku Cadang',9,14.58,4.41,9.93,.55,K)
def toyota(x,y,z,k):
    for w,h,dz in [(1,.64,0),(.31,.59,0),(.78,.29,.23)]:
        p=[(x+w*k*cos(tau*i/24),y,z+k*(dz+h*sin(tau*i/24))) for i in range(24)]
        for a,b in zip(p,p[1:]+p[:1]):
            line(a,b,.054*k,'888f8e')
toyota(-13.71,14.61,10,.99)
mass(5,1.17,3.07,8.86,H,1.29)
toyota(5,1,7.86,1.11)
label('TOYOTA',5,.94,6.66,2.62,.49,R)
label('Wijaya Toyota',5,.94,4.8,2.88,.39,D)
mass(-4.93,.49,20.9,1.36,'5d574d',1.31)
label('WIJAYA TOYOTA DAGO',-5,.42,1.97,19.7,1.05,'cf2425',depth=.15)
hedge(-5,2.3,20,1.69)
park([-11,-8.1,-5.2,-2.3,.6],6)
for x in [-14,2.9,15.7]:
    tree(x,3.6,10.41)
block(13,6,3.04,6.91,6,.65,R)
mass(15,4,2.11,2.79,W,4)
board('<  MASUK',7,.38,.72,2.23,.65,B)

site('dago129',695,716,depth=31,shade_at=[-7,2,8],lamp=5)
mass(0,11,17,11.85,W,17)
gable(0,10.89,11.73,17.87,4.93,18,W,'457167')
for x in [-5.38,0,5.38]:
    for z in [2.53,6.36,10.18]:
        disc('Fanlight',x,10.9,z+.74,1.24,1.24,G)
        panes(x,11,z-.39,2.49,2.33,3)
    block(x,10.3,4.64,5.21,1.55,.34,H)
gable(3.33,9.84,11.74,6.99,3.64,5,W,'557568')
tube('Cupola',(-2,22,14),(-2,22,17.4),2.11,W,8)
tube('Spire',(-2,22,17.4),(-2,22,19.2),2.55,G,8,r2=.24)
fence(-10.21,10.21,K,C)
hedge(2,1.6,13,1.61)

site('dago-panyawangan',716,746,'Dago Panyawangan',35,0,[-13,13],11)
for x in [-7.8,7.8]:
    for i in range(5):
        block(x,1.2+i*2.52,.016,4.95,.093,.014,C)
    block(x,6.24,.016,.11,10.18,.014,C)
for i in range(2):
    block(-1.75,1.02,.54+i*.81,.64,.32,1.08,M)
board('127',-1.75,.79,1.54,.61,.42,timber)
solid(-1.75,1.02,.64,.32)
mass(0,17,25,4.74,timber,15)
roof(0,23.35,4.99,27,18,3.29,'514638')
panes(0,17,2.73,23.32,3.04,13,1,timber)
block(-2.55,16.69,2.41,3.9,.43,4.46,'241c15')
block(-2.55,16.44,2.36,3.45,.07,3.42,'141211')
for i in range(4):
    block(-2.55,11.91+i*.59,.088*(i+1),6.35,.59,.176*(i+1),'995239')
block(0,15.52,.33,19,2.61,.68,'854832')
gable(0,13.46,4.66,17.6,8.36,16,'d6b689',timber,'382f2b')
for q in [-1,1]:
    line((q*8.86,12.83,4.51),(-q*1.06,12.83,14.06),.151,'b47043')
    line((q*8.42,12.82,4.57),(0,12.82,12.57),.162,timber)
    for i in range(-6,7):
        x=i*1.19
        t=(8.8-x)/2
        line((q*x,13.38,4.66),(q*(x+t),13.38,4.66+t*.95),.059,timber)
    for x in [7.6,12.35]:
        block(q*x,13.27,2.39,.41,.52,4.83,timber)
        solid(q*x,13.27,.41,.52)
        tube('Woven lamp',(q*(x-1),13.02,3.3),(q*(x-1),13.02,4.45),.256,'edbc6b',8)
    for i in range(4):
        plant(q*(6.17+i*.82),12,1.35+.63*cos(i))
    tree(q*9.71,11,6.3,True)
# Slatted ridge vent, twin dormers and open basket lanterns.
graphic('Vent',13.25,[(-2.49,10.27),(2.49,10.27),(0,12.67)],'211b16')
for i in range(-10,11):
    h=2.27-.211*abs(i)
    block(i*.22,13.19,10.27+h/2,.052,.067,h,'745239')
for x in [-3.48,3.48]:
    gable(x,13.08,4.72,3.21,1.96,1.8,'39251c',timber,'43372c')
    for q in [-1,1]:
        block(x+q*.39,13,5.04,.69,.09,.49,'d8c7a5')
    block(x,12.98,5.51,.1,.13,1.57,timber)
block(0,13.18,6.63,13.25,.16,.15,timber)
for i,x in enumerate([-12.1,-10.5,-8.1,-6,-4.37,-2.46,0,4.58,6.2,8.1,10.6]):
    z=5.96+.72*cos(i*1.63)
    line((x,12.3,z+.49),(x,13.51,z+1.04),.024,K)
    for j in range(8):
        a=tau*j/8
        mid=(x+.48*cos(a),12.3+.48*sin(a),z)
        for q in [-1,1]:
            line(mid,(x+.24*cos(a),12.3+.24*sin(a),z+q*.49),.027,'846f56')
    tube('Lantern',(x,12.3,z-.36),(x,12.3,z+.37),.23,'c0a578',8)
block(0,13.19,4.66,17.47,.56,.36,timber)
block(0,13.27,2.39,.39,.45,4.78,timber)
solid(0,13.27,.39,.45)
board('127',0,12.92,3.86,.81,.62,'d1aa62',K)
block(0,13.21,8.52,.29,.22,7.72,timber)
for x in [-6,-4.6,4.6,6]:
    block(x,14.77,2.25,.41,.49,4.47,'ba8e5d')
for x in [-6.8,.75]:
    for i in range(3):
        plant(x+.53*i,11.67,1.41-.23*i)
for x in [7.5,11.6]:
    block(x,1,2,.22,.23,4.12,timber)
    solid(x,1,.22,.23)
board('DAGO',9.53,.92,3.67,4.54,.94,gold,K)
board('PANYAWANGAN',9.53,.92,2.76,4.54,.91,gold,'722d1a')
bikes(11.56,8,4)

site('russ',746,766,'RUSS & Co',28,-4,[-7,1],-6)
mass(0,13,19.55,6.05,'514b43',14)
roof(-1,20.6,5.82,17,13,3.12,'754638')
panes(0,13,1.96,19.24,3.21,12,1,'302c28')
for i in range(3):
    block(-4.66,11.98+i*.34,.06*(i+1),10,.34,.12*(i+1),M)
block(0,11.59,3.61,19.79,2.98,.14,K)
for x in [-1.6,2.12,5.84,9.56]:
    block(x,10.27,1.75,.17,.19,3.5,'ad6537')
    solid(x,10.27,.17,.19)
block(3.96,10.28,3.39,11.6,.19,.25,'ad6537')
for i,x in enumerate(row(0,19.6,28)):
    block(x,11.03,4.91,.69,.25,2.54,'dae1bf' if i<9 else '805247' if i<15 else '686258')
label('episode',-1.4,10.84,5.12,3.34,.72,W,'ariali.ttf',.056)
label('fashion house',-1.13,10.84,4.57,1.81,.21)
label('RUSS',4.14,10.79,5.04,2.67,.71,W,depth=.14)
disc('Ring',6.37,10.81,5.04,.61,.61,W,32)
disc('Inset',6.37,10.8,5.04,.53,.53,'504c44',32)
label('CO',6.37,10.76,5.04,.79,.36,W,depth=.05)
def clearance(x,y,z,w,h):
    block(x,y,z,w,.09,h,'de3137')
    for word,d,scale,height in [('CLEARANCE SALE',.36,.93,.092),('DISCOUNT',.24,.56,.09),
                                ('50%',-.035,.83,.37),('ALL ITEM',-.36,.54,.089)]:
        label(word,x,y-.062,z+h*d,w*scale,h*height,W)
clearance(-6.64,10.8,4.98,4.63,2.11)
mass(8.11,.64,2.68,2.81,'d1d9b6',3.2)
block(8.11,2.1,2.9,3.19,3.87,.18,D)
block(6.75,2,1.58,.09,1.44,1.15,G)
clearance(8.11,.54,1.66,2.59,2.27)
block(-.72,1.68,.16,1.21,1.25,.32,M)
block(-.72,1.68,1.85,.93,.33,3.14,'762930')
solid(-.72,1.68,1.21,1.25)
label('episode',-.72,1.48,1.85,2.68,.58,W,'ariali.ttf')
parts[-1][0].data.transform(Matrix.Rotation(-pi/2,4,'Y'))
for x in [1,5.98]:
    bikes(x,8,3)

# West frontage runs toward negative local X when viewed from the street.
def cross_park(x,y,color,heading,van=False):
    car(x,y-(2.68 if van else 2.15),color,van)
    lots[-1]['cars'][-1]['yaw']=heading*pi/2

site('adf-outlet',766,788,'ADF Outlet Dago',32,0,[-9],9)
slate='343442'
mass(0,17,21,5.48,'837b72',14)
roof(0,23.6,5.55,21.6,14,3.6,'64564c')
panes(0,17,1.69,20.5,3.17,10,1,slate)
block(0,15.56,3.35,21.5,3.18,.24,slate)
block(-1,14.1,4.55,18.98,.43,2.56,slate)
for x in [-10.2,-4.08,2.06,8.02]:
    block(x,14,1.65,.56,.57,3.3,slate)
    solid(x,14,.56,.57)
    line((x,14,5.74),(x,13.21,6.13),.042,K)
    block(x,13.21,6.12,.47,.25,.09,D)
block(-1,13.84,3.84,19,.1,.98,H)
letters('ADF',-3.17,13.78,5.06,2.81,.75,W,depth=.08,shear=.21)
label('OUTLET',.17,13.78,5.06,3.46,.65,W,'arial.ttf',.06)
label('DAGO',7.24,13.78,5,1.16,.34,H)
graphic('Swoosh',13.76,[(-10,3.94),(-9.94,3.7),(-9.76,3.66),(-8.82,4),(-9.76,3.82)],slate)
letters('PUMA    asics    BROOKS',-5.86,13.76,3.86,5.31,.34,slate,shear=.16)
bikes(-6,11.94,8)
bikes(3.05,11.94,2)
cross_park(7.35,11.72,W,-1,True)
cross_park(-7.52,5.8,H,-1)

site('dago121',788,799,depth=30)
mass(0,16,10.54,7.51,'aca99e')
panes(0,16,3.61,9.94,6.97,5,2,K)
for x in [-5.02,5.02]:
    mass(x,12.44,.49,7.51,C,3.56)
block(0,14.22,7.28,10.56,4.14,.54,C)
block(-2.48,12.12,7.67,5.49,1.61,.97,'c4c3b5')
for i in range(4):
    panel('Tint',-4+i,15.78,2.7,.96,4.64,['518679','759e8e'][i%2],'Satin')
block(2.44,13.6,3.93,4.42,5.08,.15,D)
for x in [.42,4.45]:
    block(x,11.18,1.97,.086,.086,3.94,K)
label('121',2.48,15.73,3.12,.78,.38,W)
mass(0,.16,10.71,.59,C,.31)
mass(-5.14,.35,.31,2.41,'848878',12)
block(-3.92,6,.025,1.98,10.94,.05,'778050')
for i in range(9):
    plant(-4.25+.29*sin(i),1.13+i*.94,.64+.21*cos(i),0,False)

def asta(x,y,z,s):
    block(x,y,z,9.81*s,.17,4.64*s,W)
    disc('Asta',x-2.28*s,y-.12,z+.2*s,.67*s,.67*s,N)
    disc('Ring',x-2.28*s,y-.13,z+.2*s,.53*s,.53*s,W)
    disc('Seed',x-2.2*s,y-.14,z+.27*s,.39*s,.39*s,'288469')
    label('ASTA',x+.83*s,y-.16,z+.23*s,4.28*s,1.23*s,N,depth=.06)
    label('TOKO BAHAN KUE',x,y-.16,z-.83*s,5.98*s,.45*s,N,depth=.05)

site('asta',799,811,'ASTA Toko Bahan Kue',34,0,[],5)
mass(0,20,10.4,9.67,H,13)
gable(0,20,9.64,10.81,1.11,13,H,S,S)
panes(0,20,1.74,9.56,3.4,6,1,H)
asta(0,19.64,5.82,1)
for i in range(5):
    line((-5.66,2+i*3.32,.032),(-.62,4+i*3.32,.032),.042,gold)
for q in [-1,1]:
    mass(q*5.68,.24,.28,1.19,M,19.61)
    for y in row(10,19.4,62):
        block(q*5.68,y,1.72,.056,.062,1.22,K)
    block(q*5.68,10,2.21,.088,19.56,.084,K)
for i,title in enumerate(['AJI-PLUS','MASAKO','BOLA','FILMA','MYCHIZ','Sania','CAP GARPU']):
    y=2.2+i*2.53
    block(5.44,y,3.25,.12,2.38,1.54,[W,A,R,W,B,H,'247967'][i])
    label(title,5.36,y,3.23,1.98,.42,N if i in [0,1,3,5] else W)
    parts[-1][0].data.transform(Matrix.Rotation(-pi/2,4,'Z'))
    block(5.44,y,2.22,.071,.082,1.28,K)
mass(-5.51,.12,.61,3.04,slate,.63)
board('119',-5.51,.01,2.47,.54,.37,C,B)
for x in [2.21,5.36]:
    block(x,.65,2.31,.12,.12,4.62,K)
    solid(x,.65,.12,.12)
asta(3.78,.63,3.99,.31)
bikes(2.98,18.3,4)

site('dago117',811,832,depth=37,entry=-7,shade_at=[-3,5],lamp=8)
villa(22,16,'995945',3.68,1)
block(1,19.69,3.19,15.4,2.76,.17,'984b43')
block(-6.94,11,.02,5.54,21.8,.044,'65605a')
block(2.51,9,.02,12.76,17,.06,'627342')
car(-5.8,13.9,K)
fence(-4.69,10.3,H,W)
for x in row(2.8,14.64,39):
    for z in [.61,1.39]:
        for q in [-1,1]:
            line((x-.18,.15,z),(x,.15,z+q*.17),.019,H)
            line((x+.18,.15,z),(x,.15,z+q*.17),.019,H)
for x in [-9.76,-4.69]:
    mass(x,.12,.41,2.21,W,.44)
    block(x,1.61,1,.08,2.54,1.82,H)
    solid(x,1.61,.08,2.54)
board('117',-4.69,.02,1.76,.38,.28,D)
hedge(3,3,13,.91)
for x in [-2,4,9]:
    tree(x,5,9.8)

site('dago115',832,858,depth=42,shade_at=[-6,8],lamp=4)
mass(0,28,17.9,7.57,W,13)
for z in [1.6,5.11]:
    panes(0,28,z,16.8,2.66,9,1,H)
    block(0,27,z+1.79,18.4,3.48,.95,W)
block(2.96,13.76,.03,19.49,27.36,.061,'849457')
block(-9.31,14,.022,4.97,27.82,.045,'444542')
for x in [-12.1,-6.56]:
    mass(x,.14,.75,2.05,'ad6147',.68)
    for i in range(13):
        block(x,.13,.13+i*.15,.74,.032,.012,'884631')
for x in row(-9.33,4.82,49):
    block(x,.35,1.05,.041,.079,1.82,W)
for z in [.16,1.94]:
    block(-9.33,.35,z,4.84,.09,.081,W)
solid(-9.33,.35,4.84,.1)
board('115',-6.56,.03,1.69,.51,.29,K)
fence(-6.12,12.78,S,C)
mass(-3.41,1.68,4.94,2.77,W,3.64)
panes(-3.41,1.68,1.65,4.33,1.46,2,1,timber)
tube('Portico',(-3.41,3.46,2.76),(-3.41,3.46,2.99),3.16,C,24)
for x,y in [(1,8),(9,4),(3,24),(-5,17),(9,20)]:
    tree(x,y,9.3,y>15)
for i in range(6):
    plant(1.4+i*1.86,1.8,1.36+.35*sin(i),.05,False)

site('dago-parking',858,880,depth=39,entry=-5,shade_at=[-.5,7],lamp=9,seat=3)
mass(-8.95,.36,3.48,2.86,W,4.22)
block(-8.95,2.42,2.96,3.97,4.84,.23,C)
block(-7.19,2.49,1.52,.051,2.71,.64,'27282b')
board('PARKIR',-7.84,.23,2.52,1.03,.31,K,W)
fence(-2.21,10.78,D,W)
cone(-6.73,4.44)
for q in [-1,1]:
    for i,col in enumerate([K,S,W,D,H]):
        cross_park(q*7.16,7.38+i*3.29,col,-q)
mass(0,27,17.41,7.42,W,11)
for z in [1.57,5.32]:
    panes(0,27,z,15.67,2.6,7,1,K)
    block(0,26,z+1.67,17.94,2.51,.82,W)
for x in [-9,9]:
    tree(x,24,11)
tree(5,3,8.3)

(ROOT/'src/lab3d/dagoWestLots.json').write_text('{"front": '+str(front)+', "lots": [\n  '+',\n  '.join(json.dumps(item) for item in lots)+'\n]}\n')
export('Dago-Barat','DB',(-727,-23,6),(-731,26,5),40,39,by_section=True)
