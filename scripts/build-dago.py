"""Blender 5.2 · Jl. Juanda, eastern frontage. Run with blender -b -P scripts/build-dago.py.
X = chainage south from Simpang Dago. Y = distance east from centreline.
Photos 01–52 give order, setbacks and proportions. Dimensions are estimates in metres.
"""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).parent))
from dago_kit import *

# Northern end of Juanda, between the angkot stop and no. 158.
from dago_unikom import build_unikom_side
from kamdag_layout import CAMPUS_END
build_unikom_side()

# 10–15. Houses, courtyard, and the provincial OJK office.
# The UNIKOM exit on the south side ends at the boundary of no. 158.
lot('dago158',CAMPUS_END,149.5,depth=28.34)
pier = (CAMPUS_END-149.5)/2+.215
villa(9,18.7,'a55a40',h=3.67,x=-2)
fence(pier,pier+4.706,'7d807a','575958',True)
# Narrow metal grille and stone base touching the BNI signpost.
for x in row(pier+2.353,4.434,36):
    block(x,.216,.68,.018,.033,1.056,'626863')
block(pier,.201,.63,.414,.454,1.347,'55595b')
for i in range(11):
    block(pier,.201,.074+.116*i,.432,.473,.102,'64676a' if i%2 else '5c6163')
for y in row(4.248,7.24,10):
    block(pier+.248,y,1.207,.628,.762,1.842,'556936')
    plant(pier+.245,y,.556,1.862,False)
fence(pier+4.706,-pier,K,W)
hedge(2.45,1.22,19.13,1.53)
label('158',pier+4.71,.05,1.27,.28,.14,K)
for x in (-5.252,6.487):
    tree(x,5,9.76,True)
lot('bunga',149.5,162.5)
villa(14,10.55,'5a4d45')
for x in [-3.8,3.8]:
    for d in [4.98,7.3,10]:
        bikes(x,d,4)
for i,x in enumerate([-5.7,-4.6,-3.6,-2.57,2.6,3.66,4.72,5.7]):
    plant(x,.59,1+.56*sin(4*i))
hut(-4.43,1.4)
board('BUNGA',-4.43,1.17,2.41,2.45,.45,'516835')
lot('dago154',162.5,179)
villa(10,14,'64584c',7.77)
panes(0,10,5.57,12.8,2.94,9,2,'795236')
block(0,8.3,3.42,13,3.7,.36,W)
for x in [-5.8,-2,2,5.8]:
    block(x,7,3.63,.55,.56,7.22,C)
    solid(x,7,.55,.56)
roof(0,8.5,7.43,14,4,1.31,'796c5e')
fence(-8.05,3,K,W)
fence(3,8.05,K,W,True)
block(1.9,.24,.89,2.2,.4,1.82,W)
label('154',2.42,.02,1.41,.5,.22,K)
hedge(-3,1.22,9,1.39)
for x in [-6.9,-4.5]:
    tree(x,3,11,True)
lot('ojk-jabar',189,224,'OJK Jawa Barat',31,-10.6)
mass(-2,13,20,10.55,W,16)
block(-2,12.88,1.93,20.04,.31,3.96,'323237')
for x in row(-2,19,10):
    disc('Arch',x,12.62,2.76,.61,.56,W)
    disc('Arch',x,12.6,2.74,.52,.47,G)
    panes(x,12.68,1.66,1.12,2.21,1)
    panes(x,12.97,5.77,1.18,2.4,2,4,W)
    block(x,12.77,7.1,1.57,.49,.16,C)
panes(-2,13,9.04,19.83,2.46,9,1,D)
for z in [3.87,7.61,10.66]:
    block(-2,12.42,z,20.52,1.48,.28,R if z>10 else W)
for x in row(-2,20,90):
    block(x,11.86,8.18,.04,.04,.93,W)
block(-2,11.86,8.65,20,.08,.074,W)
block(-2,12.09,10.24,20.8,1.72,.38,'82232a')
roof(-2,11.2,3.64,6.7,4.76,.89,R)
for x in [-4.8,.8]:
    block(x,9.21,1.85,.28,.3,3.7,K)
mass(11.6,13.7,7.2,10.5,'c9b99d',14)
panes(11.6,13.7,5.41,6.52,3.33,3,1,D)
label('OJK',11.45,13.48,8.92,4.89,1.73,'86363b',depth=.09)
mass(-15,2.28,4.29,3,W,4.6)
panes(-15,2.28,1.46,4,2.67,4,1,S,True)
board('ATM Center',-15,1.95,3.04,4.39,.76,W,R)
for x in [-16.42,-15,-13.58]:
    board('ATM',x,1.99,2.45,1.26,.36,B)
hut(15.39,1.1)
fence(-7.83,8.6,K,K)
hedge(.2,1.16,15.99,1.21)
label('KANTOR OJK PROVINSI JAWA BARAT',.38,.13,1.79,15.78,.43,'912329',depth=.05)
for x in [-6,-5,-4]:
    tree(x,4.3,8.69)
car(4,4.7,D)
bikes(-10,7,4)

# 16–29. Supplied sign on the street wall, palm court, villas and banks.
lot('klinik',224,257,'Klinik Utama St. Paul',31,11)
mass(0,16.2,27,9,H,14)
panes(0,16.2,4.6,26.56,8.26,10,2,D,True)
block(-2,15.31,6.48,19,.39,4.63,'267e94')
label('KLINIK UTAMA ST. PAUL',-.6,15.05,6.48,14.46,1.38)
for w,h in [(2.6,.82),(.82,2.6)]:
    block(-9.59,15.03,6.48,w,.08,h,W)
for x in row(9.62,4.21,19):
    block(x,15.18,6.48,.12,.54,4.78,'b68657')
block(-.6,14.32,3.75,22,4.3,.27,W)
mass(-12.1,.21,8.18,4.43,'20655e',.27)
artwork('klinik-Print','dago-clinic.png',
        [pos(x,.186,z) for x,z in [(-16.17,0),(-8.03,0),(-8.03,4.43),(-16.17,4.43)]],
        [(0,0),(1,0),(1,1),(0,1)])
for x in [-15,-9,-5.8,-2,2,6]:
    tree(x,1.27,10.4+sin(x),True)
block(-.54,1.44,.11,15,.42,.32,W)
for i,x in enumerate(row(-1,23,8)):
    car(x,5+(i%2)*1.2,[W,K,S,W][i%4])
hut(7,1.4)
lot('dago148',257,288)
villa(12,22,'534c47')
hut(-7,2.4)
fence(-15.2,-9.2,W,C,True)
fence(-9.2,15.2,H,C)
hedge(2.7,1.41,22.3,1.48)
tree(-4,4,9)
tree(11,3,12)
bikes(12,-1.87,1)
lot('dago146',288,325,depth=34)
villa(17,27,'784638',4.4,0,True)
block(1,8,.014,23,14,.026,'75844c')
fence(-18.2,-12.8,W,W,True)
fence(-12.8,18.2,W,W)
block(2.7,.22,.13,31,.41,.29,K)
for x in row(2.7,31,64):
    for s in [-1,1]:
        box('Filigree',x,.17,.74,.032,.051,.34,W,lean=(.44*s,0))
label('146',-12.8,.05,1.35,.3,.15,K)
hedge(2.6,1.57,29,1.14)
for x in [-10,9,13]:
    tree(x,5,10,True)
lot('bri',325,355,'BRI Dago',29,11)
mass(0,16.4,25,10.76,H)
panes(0,16.4,5.46,24.3,9.81,12,5,S,True)
for x in [-11.7,11.7]:
    block(x,16,5.41,1.76,1,10.82,W)
    panes(x,15.5,7,1.02,5.9,1,4,S,True)
for z in [3.62,10.34]:
    block(0,15.92,z,25.26,1.21,.63,H)
block(-5,13.81,3.56,13.21,5.31,.61,H)
for x in [-10.5,.8]:
    block(x,11.64,1.78,.46,.47,3.56,W)
block(6,16,1.75,9.18,1,3.5,K)
board('BRI',-1.56,15.82,8.91,9,1.49,B)
board('Dago',4.43,15.82,8.91,2.98,1.49,W,N)
mass(-4.74,.17,19.38,1.01,'68635b',2.9)
hedge(-4.74,1.82,18.9,.45,1)
for i,x in enumerate(row(-5,18,9)):
    plant(x,.81,1.42,1,False)
    if i%3==0:
        tree(x,4,4.4)
block(2,1,4.55,2.01,.49,8.8,B)
board('BRI',2,.58,8.33,1.93,1.02,B)
board('ATM',2,.58,6.36,1.93,2.92,W,B)
board('KC DAGO',2,.58,4.5,1.93,.66,B)
for i,x in enumerate([3,6,9,12]):
    car(x,7.65 if i<3 else 3.89,[D,S,K,H][i])

lot('btn',390,425,'BTN Prioritas',35,14)
villa(19,24,T,4.25)
board('btn',0,16.7,3.41,9,1.32,W,B)
block(0,8.68,.018,21,16.91,.036,'7e8c50')
fence(-11.75,11.85,W,'716c5e')
mass(-2,.06,6.45,1.62,H,.41)
label('btn',-3.65,.017,.96,2.39,.68,N)
label('prioritas',-.64,.017,.92,3.31,.42,M,'arial.ttf')
label('JL. IR. H. JUANDA NO. 142',-2,.017,.34,5,.185,N)
hut(9.78,1.41)
board('MASUK',11.6,.12,2,.85,.5,B)
for x in [-9,6,8]:
    tree(x,9,8.7)
car(0,12,K)
bikes(-4,-1.86,2)
for x in [.9,2.1]:
    block(x,-2.5,.41,.48,1.56,.12,'805b3c')
    for y in [-3.12,-1.89]:
        block(x,y,.21,.43,.084,.46,D)
    solid(x,-2.5,.45,1.55)
lot('dago140',425,460,depth=34)
villa(17,24,B,4.2)
block(0,9,.02,22,15,.04,'758740')
fence(-17,-12,N,M,True)
fence(-12,12,N,M)
fence(12,17,N,M,True)
for x in row(0,24,67):
    box('Spikes',x,.26,1.56,.065,.07,.49,N,lean=(.18,0))
label('140',-12,.058,.9,.33,.18,W)
for x in [-10,-6,7,10]:
    tree(x,6,9)
hedge(0,2,21)
lot('evermos',460,490,'Evermos',33,9)
villa(17,21,'664c44')
for x in [-11,11]:
    mass(x,14,5,3.85,'bd735b',5)
for x in [-9,9]:
    fence(x-2.81,x+2.81,D,C,True)
    mass(x*1.43,.17,2.07,1.54,C,.51)
mass(0,.31,12,1.91,'bbb6a6',.51)
label('evermos',0,.21,1.19,8.88,.97,'191c23',depth=.126)
label('138',-5.41,.29,1.62,.64,.25,W)
for x in [-13,-5,5,13]:
    plant(x,.09,1.71)
    tree(x,2.8,5.3,True)
lot('villa-batu',490,515)
mass(0,10,19.6,7.77,'706860')
for z in [1.71,5.32]:
    panes(-1.91,10,z,8,2.72,5,1,'805f42')
    block(-2,8.52,z+1.73,12,3.17,.39,C)
block(3,9.69,3.68,1.89,.87,7.54,'595648')
for i in range(8):
    hedge(5.6,9.51,3,.88,i*.86)
for x in row(-2,10,42):
    block(x,7.19,4.16,.076,.073,1.24,D)
block(-2,7.19,4.76,10,.12,.11,D)
fence(-12.3,12.3,K,M)
hedge(0,1.58,22,1.52)
tree(-8,5,10)
car(-2,3,K)

# 35–42. Patra, Equity Life, OCBC and the recessed shophouses.
lot('patra',515,544,'Patra Bandung',33,-6)
mass(0,13,23,24.71,'adaea8',19)
panes(0,13,12.51,22.63,23.75,14,7,K,True)
block(-10.5,12.51,14,2.2,1.55,28.44,H)
tube('Aerial',(-10.5,12.45,28),(-10.5,12.45,33),.055,S)
for z,h in [(6.8,4.7),(13.1,5.6),(18.8,3.8),(22.86,2.44)]:
    block(3.5,12.14,z,15.97,1.36,h,'383433')
    for x in row(3.5,16,82):
        block(x,11.23,z,.075,.57,h+.08,'66534a')
label('PATRA',-1.67,10.86,23.27,4.68,.81,W)
label('BANDUNG',-1.67,10.86,22.36,4.52,.59,W)
block(0,10.84,3.68,23.5,5,.41,'544134')
panes(0,10,1.84,21.75,3.45,11,1,'5a4336')
board('Kopi Dago',8.21,8.26,3.05,4.52,.92,'4e372c')
for i in range(5):
    block(0,7.9+i*.3,.079*(i+1),10,.35,.158*(i+1),S)
car(-8,1,'50a4c6')
car(10,3,K)
mass(4,.49,6.21,.29,C,1.42)
hedge(4,1.52,5.86,.71,.3)
label('PATRA',4,.53,1.49,5.82,1.19,'106043',depth=.135)
label('BANDUNG',4,.49,.63,4,.46,'124635',depth=.102)
for x in [-12.6,12.6]:
    tree(x,6,10.7,True)
    plant(x,2.7,2.4)
lot('equity',564,586,'Graha Equity Life',26,7)
mass(0,8,20.6,11.49,H,17)
panes(0,8,5.76,20.25,10.91,12,3,D)
for z in [2.2,6.81,11.36]:
    block(0,7.73,z,20.78,.54,.84,S)
for x in [-10,-6,-2,2,6,10]:
    block(x,7.53,5.76,.41,.65,11.53,H)
for x in [-6,6]:
    block(x,7.34,11.78,.39,.42,2.82,H)
block(0,7.34,13.18,12.39,.42,.39,H)
label('GRAHA EQUITY LIFE',0,7,12.37,10.85,.73,'226c4a',depth=.08)
for i in range(14):
    block(0,3.28+i*.32,(i+1)*.087,3.66,.34,(i+1)*.174,D)
for x in [-1.76,1.76]:
    tube('Handrail',(x,3.29,.91),(x,7.49,3.21),.056,S)
    for j in range(4):
        block(x,3.29+1.27*j,.47+.675*j,.06,.93*.08,.93,S)
block(0,6.24,6.51,4.64,3.3,.38,H)
fence(-7.43,4,S,D)
mass(-9,.21,3.19,1.15,'70b0c7',1.89)
for j in range(3):
    for i,x in enumerate(row(-9,2.95,11)):
        block(x,.46,1.33+j*.31,.21,.36,.24,[A,B,W,R][(i+j)%4])
board('WARUNG MAMAN',-9,.06,2.38,3.66,.52,W,R)
lot('ocbc',586,614,'OCBC Dago',25,10)
mass(0,8.6,27.34,10.54,'514c47',16)
panes(0,8.6,1.55,25.68,2.79,9,1,K)
block(0,6.2,6.89,27.51,5.23,7.37,K)
panes(0,3.59,4.91,27.25,3.08,12,1,D)
for x in row(0,27.36,49):
    for z in [3.99,5.54]:
        # Woven, staggered octagonal grill.
        p=[(x+dx,3.27,z+dz) for dx,dz in [(-.27,-.45),(0,-.78),(.27,-.45),(.27,.45),(0,.78),(-.27,.45)]]
        for i in [0,1,2,3,4]:
            a,b=p[i],p[(i+1)%6]
            if i==2:
                block(a[0],3.27,z,.039,.072,.91,'787b7a')
            else:
                box('Lattice',(a[0]+b[0])/2,3.27,(a[2]+b[2])/2,.041,.066,.335,'878989',
                    lean=((b[0]-a[0])*(1 if b[2]>a[2] else -1),0))
for i,x in enumerate(row(0,27.47,132)):
    base=3.25+3.08*sqrt(1-(min(0,x+8)/5.8)**2)
    block(x,3.26,(base+10.55)/2,.128,.53,10.55-base,['be6242','99503a','b1553d'][i%3])
for z in [8,9.3]:
    block(0,3.06,z,27.47,.15,.073,'693c31')
board('OCBC',1.05,3,4.24,5.63,1.49,R)
solid(-10.2,.52,1.56,.65)
block(-10.2,.52,4.32,1.55,.65,8.68,R)
block(-10.2,.52,.57,1.58,.68,1.16,K)
for i,c in enumerate('OCBC'):
    label(c,-10.2,.178,6.17-i*1.13,.98,.89,W)
disc('OCBC',-10.2,.18,7.72,.58,.58,W)
disc('OCBC',-10.36,.16,7.81,.46,.46,R)
for i in range(4):
    block(-10.41,.14,7.63+.126*i,.61,.03,.034,W)
bikes(-7,2.07,7)
for i,x in enumerate([-1,3,7,11]):
    car(x,1.71,[B,S,K,W][i])
lot('lounge',614,623,'Coffee Beer Lounge',14)
mass(0,.71,8.87,4.18,K,13)
panes(-1.74,.71,1.66,5.24,3.13,10,3,R)
for i,x in enumerate(row(2.58,3.09,3)):
    for j in range(2):
        board(['COFFEE','BURGER','HOT DOG','BEER','GRILL','FOOD'][3*j+i],x,.53,1.04+j*1.06,.99,.99,'a23029',A)
block(0,.21,3.39,8.93,1.38,.23,D)
board('32   COFFEE  BEER  LOUNGE',.99,.32,4.21,6.81,1.07,K)
graphic('Star',.13,[(-3.19+cos(i*pi/5+pi/2)*r,4.29+sin(i*pi/5+pi/2)*r) for i,r in enumerate([.91,.42]*5)],R)
lot('mega',623,645,'ASCON / Bank Mega',25)
mass(0,7.56,20.88,12.7,'e6dbc7',17)
panes(-7.36,7.56,6.28,5.94,11.74,4,3,K)
for x in row(3,13.97,9):
    for z in [5.67,9.34]:
        panes(x,7.56,z,.78,2.33,1,1,M)
for x in [-4,2.96,9.93]:
    block(x,7.21,6.65,.5,.86,12.13,'c37752')
for z in [7.17,10.86,12.36]:
    block(3,7.06,z,14.3,1.12,.41,W)
for z in row(1.64,3.2,18):
    block(-.47,7.41,z,6.49,.32,.162,M)
panes(6.48,7.56,1.71,6.42,3.26,4,1,D)
board('ASCON    2533999',-.47,7.02,4.01,6.92,1.2,W,N)
board('BANK MEGA',6.99,7.01,3.94,5.82,1.22,W,D)
block(3.65,6.9,3.94,.97,.07,1.2,'ef8e20')
block(10.35,.58,3.5,.53,.41,7.13,'df8a27')
for i,x in enumerate([-7.21,4.64,8.26]):
    car(x,.98,[N,S,W][i])

# 43–52. Weathered boundary and construction frontage to the Teuku Umar return.
lot('batas',645,661,depth=34)
villa(20,13)
fence(-7.8,7.8,K,M)
hedge(0,1.21,15,1.66)
for x in row(0,15,41):
    block(x,.168,1,.11,.061,.81,'8d7455')
for x in [-6,5]:
    tree(x,4,10)
lot('proyek',661,691,depth=32)
mass(0,.19,29.96,3.46,'eae8e0',.18)
block(0,.19,3.48,30,.29,.16,N)
for x in row(0,30,51):
    block(x,.072,1.69,.026,.043,3.41,S)
for i,x in enumerate([-12,-10,-8,-5,6,8,10,12,13.5]):
    for j in range(3):
        c=R if i%3==0 else K
        a=x+.46*j
        z=1.45+.4*sin(i*6+j)
        p=[(a+.5*cos(t*.31)+.18*sin(.62*t),.036,z+.58*sin(.31*t)+.22*cos(t*.66)) for t in range(23)]
        for u,v in zip(p,p[1:]):
            tube('Tag',u,v,.026,c,4)
for x in [-5.7,5.7]:
    block(x,1.4,3.1,.21,.31,6.2,D)
block(0,1.4,6.08,11.61,.31,.26,D)
for x in [4,5.2]:
    block(x,21,9,.136,.16,18,'c69240')
for j in range(15):
    box('Truss',4.6,21,.6+1.2*j,.078,.1,1.2,'bf904d',lean=(1.2*(-1)**j,0))
block(2,21,17.72,22,.31,.34,'cb9244')
tube('Cable',(-8,21,17.7),(-8,21,9),.026,D)
lot('bca',691,724,'BCA Dago',54,-12)
mass(0,30,27,31.11,'afb5b6',21)
panes(0,30,15.81,26.8,29.43,15,9,S,True)
for side in [-1,1]:
    for x,w,c in [(12.78,1.49,H),(9.37,1.96,W),(7.64,1.25,N)]:
        block(side*x,29.32,15.16,w,1.41,30.2,c)
    block(side*13.54,40,15.46,.24,18.64,29,N)
    for y in row(40,17.9,9):
        block(side*13.68,y,15.46,.07,1.88,28.93,'36587c')
    for z in row(15.46,29,9):
        block(side*13.66,40,z,.38,19,.17,S)
block(0,29.26,29.68,20.5,1.87,1.48,H)
block(0,30.63,31.13,17.07,4.16,1.94,W)
block(0,31.41,32.23,19,7.84,.31,H)
label('BCA',0,28.48,31.22,5.2,1.52,B,depth=.15)
villa(14,20,'764937')
hut(-15,1.83)
mass(3,.63,26.46,1.07,'373237',.31)
for x in row(3,26,8):
    block(x,.72,.86,.38,.46,1.79,D)
    block(x,.72,1.8,.41,.48,.12,W)
for z in [1.19,1.44,1.69]:
    block(3,.65,z,26.46,.076,.079,S)
for x in [-8,-5,4,8,12]:
    tree(x,3,9.7+sin(x))
board('<  BCA MASUK',-11.6,-2.69,.84,2.04,.68,N)
for x in [-12.3,-10.9]:
    solid(x,-2.68,.046,.09)
    block(x,-2.68,.29,.046,.09,.59,W)
mass(15.93,.89,.39,1.22,'373237',51)
# Teuku Umar converges on the return wall by 6.7 cm per metre.
for y in row(25,48,13):
    edge = 19.49 - .067*y
    solid(edge,y,.11,.11)
    block(15.88,y,.9,.52,.49,1.87,K)
    block(15.88,y,1.88,.52,.49,.11,C)
    block(edge,y,.44,.098,.098,.96,K)
    if y>5:
        for u in [y-1.07,y+1.07]:
            block(edge-.24,u,.36,.062,.062,.73,B)
        block(edge-.24,y,.71,.065,2.16,.071,B)
for z in [1.28,1.51,1.72]:
    block(15.94,25,z,.084,49,.081,S)
for y in [10,16,24,30,41]:
    tree(14.82,y,10)
# Bronze tree at the corner. Individually tapered pierced lobes with rolled edges.
x0,y0=16.59,-2.31
solid(x0,y0,2.51,.87)
block(x0,y0,.19,2.51,.87,.39,D)
block(x0,y0,.43,2.57,.9,.13,C)
for s in [-1,1]:
    tube('Roots',(x0+s*.63,y0,.47),(x0+s*.46,y0,1.46),.072,'714332',10,r2=.165)
for s in [-1,1]:
    for i,(x,z,rx,rz) in enumerate([(.24,1.61,.31,.24),(.52,1.39,.29,.24),(.89,1.64,.26,.26),
                                      (.63,1.99,.30,.27),(.27,2.15,.29,.33),(.68,2.42,.29,.41),(.24,2.79,.35,.46)]):
        p=[]
        faces=[]
        for j in range(16):
            a=tau*j/16
            for r,d in [(.53,-.064),(.61,-.093),(.96,-.093),(1,-.045),(1,.074),(.53,.074)]:
                p.append(pos(x0+s*(x+rx*r*cos(a)+.27*rz*r*sin(a)),y0+d-.017*i,z+rz*r*sin(a)))
            for k in range(6):
                face=tuple(6*((j+t)%16)+(k+u)%6 for t,u in [(0,0),(1,0),(1,1),(0,1)])
                faces.append(face if s<0 else face[::-1])
        part('Bronze',p,faces,['946249','78533e','875a44'][i%3],'Satin')

(ROOT/'src/lab3d/dagoLots.json').write_text('{"front": '+str(front)+', "lots": [\n  '+',\n  '.join(json.dumps(lot) for lot in lots)+'\n]}'+'\n')
export('Dago-Juanda','DJ',(592,-24,8),(599,17,5),42,35,by_section=True)
