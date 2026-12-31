"""West side of Jl. Ir. H. Juanda from the Taman Dago kiosk to the Ganesha turn.

    blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/build-dago-ganesha.py

Use gltfpack -kn -km -noq -c -ce ext on the exported Dago-Ganesha.glb.
Distances inferred from the reference views are in metres. Local X points
north along the shop fronts, positive Y away from the street.
"""
from math import ceil, cos, pi, sin, tau
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parent))
from dago_kit import (A, B, C, D, F, H, K, L, M, N, R, S, T, W, block, board, box, disc,
                      fence, graphic, hedge, label, lantern, leaves, lot, lots, panes,
                      part, plant, pos, roof, row, solid, tree, tube)
from juanda_street import (ball, bed, bikes, building, cable, cone, court, dark_glass, export_street,
                           facing, palm, parked, parking, scooter, strip, tiled_gable, walk)

STONE = '494948'
CLAY = '98573b'
DUSK = '353136'
BONE = 'e5deca'
GOLD = 'd5a94c'
BLUE, YELLOW, GREEN = '123dba', 'ffd91b', '0a8246'
CARS = (W,'262931','adb5b6','e1e1db','4c5151','f1ede6','282c2b','9b2a28')


def roadside_tree(x,y,h=11,r=.242,band=True):
    # The three-colour wrappings follow the bark, including the thicker bases.
    a = sin(3.44*x)*.231
    def axis(z):
        return (x+z*a/h,y-.084*z/h,z)
    tube('Batang',axis(-.16),axis(.742*h),r,'645345',9,r2=r*.56)
    if band:
        for i,c in enumerate([BLUE,YELLOW,GREEN]):
            z=.464+i*.302
            tube('Bendera Bandung',axis(z),axis(z+.306),r+.016,c,12,r2=r+.006)
            tube('Lipat',axis(z+.027),axis(z+.043),r+.02,c,12)
    for j in range(6):
        v=2.393*j+x
        ht=h*(.509+.046*j)
        tip=(x+cos(v)*h*.093,y+sin(v)*h*.093,ht)
        tube('Cabang',axis(ht*.647),tip,r*.404,'604f40',6,r2=.039)
    # Vary mature umbrella trees and the narrower evergreens seen along Juanda.
    spread = .184+.055*cos(3.098*x)
    leaves(x+.27*a,y,.575*h,h*spread,h*.309)
    leaves(x+a,y-.044,.779*h,h*(spread-.04),h*.243)
    if r>.245 or sin(2.619*x)>.24:
        for j in range(3):
            t=x+j*tau/3
            u,v=x+h*.128*cos(t),y+h*.128*sin(t)
            leaves(u,v,h*(.616+.087*cos(t)),h*.171,h*.161)
    solid(x,y,r*2,r*2)


def site(key,a,b,name='',entry=0,depth=37,*,lamps=(),trees=(),beds=(),wire=True):
    lot(key,a,b,name,depth,entry,west=True,street=True)
    lots[-1]['buildings']=[]
    w=(b-a)*.5
    walk(-w,w)
    court(-w,w,depth)
    strip('Jalur pemandu',-w,w,-1.035,.27,.024,'cdb77e')
    if wire:
        n=max(1,ceil(2*w/31))
        for i in range(n):
            cable(-w+2*w*i/n,-w+2*w*(i+1)/n,-.216,5.71)
    for u in lamps:
        lantern(u)
    for j,x in enumerate(trees):
        roadside_tree(x,-2.482,9.86+1.64*sin(x+.84*j),.201+.046*cos(x*3.519))
    for x,width in beds:
        bed(x,width)
    return w


def car_row(x,y,n,first=0,pitch=2.68):
    parking(x,y,n,pitch)
    for i,u in enumerate(row(x,n*pitch,n)):
        parked(u,y+.077*sin(u),CARS[(i+first)%len(CARS)],.018*cos(u),4.38+.11*sin(i))


def banner_pole(x,y,colors=(GREEN,YELLOW,BLUE),h=5.84):
    tube('Umbul-umbul',(x,y,.02),(x+.126,y,h),.028,'d4c6ae',7,r2=.015)
    for i,c in enumerate(colors):
        a,b=.06+i*.693,.772+i*.693
        if len(colors)>4:
            a,b=.056+i*.458,.489+i*.458
        pts=[pos(x+.105-p*.285*t,y+.21*sin(t*4.79)*p,h-t) for t,p in
             [(a,0),(a,1),(b,1),(b,0)]]
        part('Kain',pts+pts,[(0,1,2,3),(7,6,5,4)],c)


def vanes(x,y,z,w,h,n,c):
    for u in row(x,w,n):
        block(u,y,z,.044,.083,h,c)


def stone(x,y,w,h,c='544f4a'):
    block(x,y,h/2-.06,w,.34,h+.12,c)
    for t in range(1,int(h/.235)+1):
        block(x,y-.173,t*.235,w,.014,.013,'80796d')
    block(x,y,h+.021,w,.386,.095,'857e74')
    solid(x,y,w,.34)


def security(x,y,w=2.52,d=2.55,c=W):
    solid(x,y,w,d)
    block(x,y,1.339,w,d,2.764,c)
    block(x,y,2.817,w+.57,d+.62,.267,c)
    block(x,y,2.974,w+.36,d+.39,.065,S)
    panes(x,y-d/2,1.623,w-.436,1.325,2,1,K)
    for s in (-1,1):
        block(x+s*(w/2+.01),y,1.617,.07,d-.43,1.39,'334247')
    block(x,y-d/2-.045,.396,w+.07,.125,.84,'716c61')


def barrier(x,y,s):
    solid(x,y,.385,.455)
    block(x,y,.614,.387,.461,1.205,'e37d19')
    block(x,y,1.197,.428,.494,.132,'4c5152')
    # Park the arms raised so each modelled driveway can actually be used.
    tube('Palang',(x,y,1.072),(x+.81*s,y,4.325),.065,W,6)
    for t in (.12,.338,.554,.775):
        tube('Strip',(x+s*t*.81,y,1.072+t*3.253),(x+s*(t+.108)*.81,y,1.072+(t+.108)*3.253),.068,'dd462a',6)


def table(x,y):
    for u in (-.56,0,.56):
        h=.74 if u==0 else .426
        for d in (-.49,.49):
            block(x+u,y+d,h/2,.052,.069,h,K)
        for b in (-.094,0,.094):
            block(x+u+b,y,h,.084,1.35,.04,'454342')
    solid(x,y,1.375,1.296)


def cycle_rack(x,y):
    for u in (-3.74,3.74):
        tube('Dok',(x+u,y,0),(x+u,y,.83),.053,S,7)
    tube('Rak',(x-3.74,y,.815),(x+3.74,y,.815),.058,H,8)
    block(x-3.63,y,1.301,.566,.168,.816,'175ca0')
    for u in row(x,7.468,9):
        block(u,y,.762,.116,.168,.153,B)
    for u in (-2.93,-1.26,-.43):
        with facing(x+u,y-.675,0,-.32):
            for hub in (-.497,.497):
                for j in range(16):
                    a,b=tau*j/16,tau*(j+1)/16
                    v=(0,hub+.311*cos(a),.316+.311*sin(a))
                    tube('Ban sepeda',v,(0,hub+.311*cos(b),.316+.311*sin(b)),.029,K,5)
                    if j%2==0:
                        tube('Jari-jari',v,(0,hub,.316),.009,S,4)
            for v,t in [((.497,.316),(.248,.86)),((-.497,.316),(-.141,.903)),
                        ((-.497,.316),(.052,.329)),((-.127,.79),(.26,.793)),
                        ((.052,.329),(.26,.793)),((.052,.329),(-.127,.79))]:
                tube('Rangka',(0,*v),(0,*t),.03,'167b8b',6)
            block(0,-.139,.939,.167,.238,.062,K)
            tube('Setang',(-.288,.248,.88),(.288,.248,.88),.022,K,6)
    solid(x,y-.51,7.52,1.262)


def gate79(a,b):
    n=round((b-a)/4.55)
    for i in range(n):
        x=a+(b-a)*(i+.5)/n
        w=(b-a)/n
        block(x,.123,.387,w,.264,.81,'858377')
        for s in [-1,1]:
            for dx in (.465,1.475):
                box('Chevron',x+s*dx,-.038,.42,.216,.072,.778,'464748',lean=(s*.777,0))
        for z in (.807,1.863):
            block(x,.04,z,w,.101,.076,K)
        for q in row(x,w,22):
            block(q,.04,1.385,.031,.045,1.173,'777464')
            tube('Ujung',(q,.04,1.911),(q,.04,2.014),.039,GOLD,4,r2=.001)
        if i%2==0:
            hedge(x,.928,w,1.64)
    for j in range(n+1):
        q=a+(b-a)*j/n
        block(q,.143,1.043,.421,.494,2.194,STONE)
        block(q,-.118,1.046,.219,.06,1.673,S)
        block(q,.126,2.142,.528,.62,.118,'716c64')
    solid((a+b)/2,.135,b-a,.426)


def dago79():
    w=site('dago-79',1445.5,1486.28,trees=(-9.902,1.574,10.748),
           lamps=(-11.15,12.348),beds=((-5.663,10.782),(6.535,11.513)),wire=False)
    building('villa-79',-.211,10.664,32.249,15.8,3.824,'b1ac98','63524b')
    roof(-.211,18.56,3.81,33.65,17.31,3.72,'63524b')
    for x in row(0,30.55,7):
        dark_glass(x,10.612,1.759,2.427,2.762,3,'795038')
        block(x-1.857,9.91,1.818,.276,.294,3.782,BONE)
    block(0,9.92,3.46,32.67,1.491,.372,M)
    gate79(-w,w-5.433)
    fence(w-5.433,w-.14,H,BONE,True)
    board('79',w-5.423,-.191,1.672,.381,.262,K,GOLD)
    for i,u in enumerate((-14.23,-8.431,-2.527,5.435,10.191)):
        roadside_tree(u,3.483+cos(u),8.72+1.394*cos(i),.192,False)
        leaves(u,3.453,3.951,2.615,1.675)
        plant(u,1.71,1.827,.052,False)
    for u in row(.732,23.918,14):
        plant(u,2.022,.918+.226*cos(u),.05,False)
    banner_pole(14.318,-.528)
    cycle_rack(-15.262,-.574)
    bikes(-5.16,-.911,4)
    ball(13.649)
    # Narrow return behind the LED and the first dark-green tree.
    roadside_tree(-w+1.18,1.72,9.885,.267,False)
    bed(-w+.85,1.69)


def cart(x,y,color,word):
    solid(x,y,1.655,.924)
    for u in (-.69,.69):
        tube('Roda',(x+u,y-.52,.317),(x+u,y+.392,.317),.273,K,10)
        disc('Velg',x+u,y-.534,.317,.172,.172,S,10)
    block(x,y,.716,1.671,.965,.694,BONE)
    block(x,y,1.29,1.564,.795,.593,'536464')
    block(x,y,1.657,1.927,1.073,.122,color)
    for u in (-.809,0,.809):
        block(x+u,y-.454,1.119,.051,.114,1.061,color)
    board(word,x,y-.511,.786,1.45,.357,color)
    for j,u in enumerate(row(x,1.317,7)):
        block(u,y-.432,1.152,.14,.146,.177,(A,'d3c6ac',R,W)[j%4])


def toko_pusat():
    site('morning-dew',1391.8,1445.5,'Morning Dew Factory Outlet',-15.46,depth=40,
           trees=(-10.47,-3.38,2.281,12.28,26.168),lamps=(-5.883,25.37),beds=((-8.15,8.77),(1.693,5.55)))
    # The three storefronts recede behind a shared parking court.
    building('morning-dew-outlet',-6.487,15.856,20.655,13.548,4.6,'d3c8b6',CLAY)
    roof(-6.487,22.568,4.631,21.612,14.916,4.931,CLAY)
    building('bolu-susu-lembang',-20.837,15.42,6.94,13.568,5.217,W,CLAY)
    tiled_gable(-20.837,15.398,5.19,7.38,13.59,2.057,W,'67544d')
    dark_glass(-20.87,15.302,1.728,5.444,3.038,4,W)
    block(-20.837,15.328,4.343,7.138,.244,2.083,W)
    label('B O L U   S U S U',-20.836,15.16,4.46,3.582,.269,K)
    label('LEMBANG',-20.836,15.159,3.94,4.025,.477,K,'ariblk.ttf',.04)
    board('LEMBANG',-20.836,15.202,5.823,1.192,.952,'173739')
    for u in (-16.42,-7.844,2.97):
        block(u,14.34,2.313,.47,2.905,4.735,'a23c54')
    dark_glass(-12.179,15.731,1.974,8.044,3.822,5,'d8cdc1')
    block(-12.354,14.166,4.147,8.926,2.719,.48,D)
    for u in row(-12.263,8.54,15):
        block(u,13.737,5.232,.049,.095,3.653,'23538b')
    board('morning dew',-12.24,13.504,6.041,7.704,1.328,'f1e7c6','47545b')
    board('FACTORY OUTLET',-12.24,13.555,5.154,7.703,.443,'326084')
    block(-12.221,12.727,4.142,8.554,.142,1.322,'cd3c34')
    label('BIGGEST',-14.827,12.635,4.471,2.568,.383,'ffe4a3')
    label('SALE',-14.817,12.634,3.887,2.617,.592,'ffd057')
    label('50%',-10.723,12.634,4.172,4.379,1.081,W,'timesbd.ttf')
    block(-12.277,12.934,4.992,8.418,.119,.337,'285580')
    label('MORNING DEW  FACTORY OUTLET',-12.221,12.864,5.002,7.944,.241,'ffeeab')
    tiled_gable(-2.788,13.92,4.407,10.931,7.651,2.847,DUSK,'6f4232',W)
    dark_glass(-2.68,15.717,1.852,9.083,3.493,5,T)
    for s in (-1,1):
        box('Serambi',-2.66+s*3.151,13.781,1.991,.298,.42,4.046,'de6527',lean=(-s*1.21,0))
    board('OLEH OLEH BANDUNG',-2.871,13.55,3.466,6.66,.974,'dd6126')
    disc('Lencana',-6.249,13.392,3.391,.787,.787,'ed713b')
    label('BOLU',-6.249,13.374,3.393,.883,.268,W)
    building('capital-dago',11.462,19.278,15.047,14.831,7.118,'d9ccba')
    for z in (1.778,5.1):
        dark_glass(11.49,19.109,z,12.948,2.605,6,'7d3a36')
    for z in (3.412,6.993):
        block(11.47,18.33,z,15.132,2.283,.273,'914542')
    vanes(11.47,17.346,4.042,14.55,1.17,82,W)
    block(11.47,17.296,4.599,14.67,.082,.108,W)
    board('CAPITAL    JUAL - BELI - SEWA - PROPERTI',11.522,17.16,7.38,14.762,1.41,W,'582928')
    board('MONEY CHANGER',11.405,17.068,3.033,8.834,.883,W,R)
    car_row(-5.837,9.511,5)
    car_row(8.51,12.055,3,2)
    bikes(-22.365,8.491,6)
    for u in (-22.84,-7.63,2.67):
        plant(u,13.19,1.307)
    # Open-fronted food stalls with individual counters, kitchen canopy and parcel desk.
    for u in (16.49,25.23):
        building('warung-'+str(int(u)),u,.949,2.768,13.985,2.522,'8f7458')
        dark_glass(u,.848,1.33,2.35,1.722,2,T)
    block(20.75,7.426,2.748,11.784,15.044,.17,'6a6054')
    for u in (15.24,18.16,23.368,26.45):
        block(u,.248,1.334,.131,.135,2.748,D)
        solid(u,.248,.137,.143)
    for i,(word,base,ink) in enumerate([('SOTO AYAM','207956',W),('WAHANA','dbd2bd','123b73'),('AGEN SPX','c13a2a',W)]):
        board(word,16.45+2.91*i,.062,2.343,2.81,.742,base,ink)
    board('DAPOER ACEH',19.091,.739,3.492,4.622,.962,N)
    with facing(15.311,1.814,0,-.824):
        board('DOLAR INDO',0,0,4.527,3.522,1.728,H,'bf3828')
    for x in (15.665,25.225):
        for i in range(3):
            plant(x+i*.372,.251,.76+.39*cos(x+i))
    for z in (.56,1.652):
        block(24.991,.603,z,2.822,.396,.146,'9f5733')
    for x in (21.983,22.749,23.538):
        for s in (-1,1):
            block(x+.182*s,.521,.198,.057,.39,.416,'ce6128')
        block(x,.521,.448,.457,.438,.076,'df6a31')
    for y in (2.54,5.461,8.38):
        table(18.87,y)
    cart(15.733,-.538,'38714e','SOTO AYAM')
    cart(-2.174,-.514,'2c7188','BUBUR AYAM')
    for u in [-10.47,-3.38,2.281]:
        plant(u+.841,-2.96,1.413,.146,False)
    for x in (-9.67,10.146):
        cone(x,4.842)
    ball(-12.593)
    ball(6.51)
    banner_pole(-25.178,-.263)
    # Circular mascot on the low wall and the two-sided blue outlet pylon.
    x=-14.721
    tube('Maskot',(x,-2.77,.1),(x,-2.77,1.31),.156,'754630',10,r2=.225)
    tube('Maskot',(x,-2.77,1.206),(x,-2.77,1.649),.317,'cf9c65',16,r2=.416)
    tube('Maskot',(x,-2.77,1.649),(x,-2.77,1.971),.416,'cf9c65',16,r2=.257)
    for s in (-1,1):
        disc('Mata',x+s*.144,-3.153,1.693,.047,.069,K)
    disc('Senyum',x,-3.169,1.521,.151,.062,R)
    solid(x,-2.771,.592,.592)
    tube('Papan',(9.788,-.314,0),(9.788,-.314,5.932),.084,K,8)
    with facing(9.788,-.314,0,1.191):
        board('LEMBANG',0,0,5.126,2.015,1.695,'174251')
    solid(9.788,-.314,.18,.18)


def house83():
    w=site('dago-83',1363.8,1391.8,trees=(-8.937,9.733),lamps=(-6.113,),beds=((-8.21,9.52),))
    building('rumah-83',1.4,5.61,22.671,17.264,6.573,'f0ebdc','765249')
    roof(1.401,14.14,6.728,24.28,18.714,3.371,'785448')
    for x in (-6.41,.56,8.26):
        dark_glass(x,5.568,5.082,4.77,1.84,4,'735741')
    block(4.37,4.21,4.302,17.758,3.584,1.14,W)
    block(4.37,3.348,3.828,18.254,3.314,.331,'dfdcd1')
    block(5.529,5.511,1.635,7.622,.316,3.287,'866243')
    vanes(5.529,5.291,1.636,7.437,3.223,19,'684932')
    block(-3.171,5.211,1.571,4.302,.742,3.206,'694327')
    label('83',.902,5.486,2.812,.411,.306,K)
    for u in (.03,11.93):
        block(u,3.62,1.922,.523,.532,3.822,BONE)
    stone(-5.1,.076,17.718,.595)
    for u in row(-5.1,17.718,12):
        block(u,.081,1.302,1.399,.343,1.448,'dfdbcd')
        block(u,-.154,1.312,.125,.139,1.039,'c7c2b6')
    fence(3.712,w-.067,'9d7848',W,True,.026)
    for x in (3.785,8.38,13.712):
        block(x,.12,1.096,.547,.599,2.198,W)
        block(x,.102,2.204,.662,.716,.124,'d5cebd')
        block(x,.095,.253,.581,.611,.51,M)
    for x in (-11.787,-8.111):
        tree(x,2.562,8.813)
    ball(-4.125)


def kartika():
    site('kartika-sari',1316.6,1363.8,'Kartika Sari Dago',15.74,depth=45,
           trees=(-20.61,-1.665,8.03,21.42),lamps=(-11.753,6.861),
           beds=((-17.951,9.21),(-4.24,10.67),(7.74,6.79),(21.01,3.84)))
    building('kartika-sari-dago',.05,17.43,40.823,21.68,8.36,BONE,'625745')
    roof(0,28.238,8.597,42.871,23.68,4.41,'716553')
    # Dark framed vertical bays, roof-mounted PV racks and cloth awning.
    for j,x in enumerate(row(0,39.612,9)):
        dark_glass(x,17.358,2.054,3.917,3.724,3,'54402f')
        dark_glass(x,17.346,6.052,3.883,3.511,3,'704f3b')
        block(x-2.16,17.218,4.177,.433,.536,8.36,'e6e3d7')
        if j>1:
            for k in range(3):
                pts=[pos(x+u*2.022,18.391+v*.942,9.472+.362*v)
                     for u,v in ((-1,k),(1,k),(1,k+.946),(-1,k+.946))]
                part('Panel surya',pts,[(0,1,2,3)],'343e4b','Satin')
    for z in (4.024,8.312):
        block(0,16.937,z,41.579,1.348,.277,W)
    block(-9.73,15.131,4.777,18.322,4.931,1.381,'633928')
    for x in (-18.616,-.927):
        block(x,13.151,2.21,.796,.881,4.49,'7b6753')
        vanes(x,12.611,1.277,.715,2.424,8,'beab87')
    block(-9.73,14.921,5.53,19.07,5.725,.21,'76262a')
    label('Kartika Sari',-9.73,12.522,4.982,10.937,1.536,'de3534','BRUSHSCI.TTF',.126)
    for x in (2.143,14.665):
        for j,c in enumerate((R,F,'8a593e')):
            board(('Kartika','Cafe','Gift')[j],x,16.971,7.423-j*1.225,2.271,1.125,c)
    board('BANDUNG',8.351,16.898,6.152,7.842,3.493,'89afb6','483127')
    for s in [-1,1]:
        stone(s*5.21,.176,9.224,.542)
        fence(s*5.21-4.592,s*5.21+4.592,'4d3734','4c4843',True)
        stone(s*21.785,.176,3.301,1.461)
        barrier(s*19.302,2.18,-s)
        banner_pole(s*10.29,.432,(R,W)*4)
        banner_pole(s*3.457,.538,(R,W)*4)
        palm(s*14.43,5.803,10.733)
        solid(s*14.43,5.803,.412,.412)
        plant(s*9.71,.767,1.86,.06,False)
    car_row(-3.627,5.917,5,2)
    car_row(7.82,12.383,4)
    bikes(18.61,12.393,5)
    cone(11.631,1.933)
    cone(-12.123,1.714)
    ball(11.264)
    ball(-12.84)
    board('PARKIR',13.728,8.121,1.94,1.548,.567,N)
    tube('Parkir',(13.728,8.203,0),(13.728,8.203,1.712),.055,D,6)
    solid(13.728,8.203,.12,.12)
    block(-12.082,-2.617,1.075,.418,.184,2.15,'e5dbb9')
    board('BUS',-12.083,-2.711,1.868,.398,.415,'d7b03b',N)
    solid(-12.083,-2.617,.418,.184)


def golden():
    site('golden-dago',1282.4,1316.6,'Golden Money Changer',11.903,trees=(-8.67,7.51),
           lamps=(-11.415,6.288),beds=((-7.334,9.612),(6.12,4.526)))
    building('golden-89',-.182,9.451,25.378,19.457,8.141,'ebe5d4')
    block(-.182,9.268,.891,25.43,.433,1.957,'856b5a')
    block(-.182,9.238,5.424,25.87,.531,.163,W)
    block(-.182,9.273,8.012,26.011,.621,.263,W)
    for u in (-5.17,1.256,7.64):
        panes(u,9.158,2.339,2.675,2.511,2,1,K)
    block(1.242,7.281,3.897,15.562,4.568,.324,W)
    for u in (-6.02,8.677):
        block(u,5.42,1.977,.421,.473,3.955,'eee7d1')
    for i in range(6):
        block(1.245,5.521+i*.462,.072+i*.148,13.336,.485,.161,'cbbda3')
    solid(1.245,6.792,13.31,2.706)
    label('89',-11.837,9.354,3.437,.542,.318,K)
    stone(-.55,.142,18.95,.387)
    for u in row(-.551,18.354,14):
        leaves(u,.155,1.096,.878,.386)
    hedge(-.55,.285,18.836,.897,.428)
    security(-15.61,1.751,2.33,2.546,BONE)
    security(8.13,1.947,2.407,3.615,BONE)
    for x in (-10.26,14.614):
        barrier(x,2.541,-1)
        banner_pole(x+.317,.294,(R,W)*4)
    car_row(-3.678,3.229,3,4)
    palm(2.922,1.839,11.188)
    table(2.516,-2.643)
    plant(-8.233,-2.574,2.102,.119,False)
    ball(4.117)
    tube('Mât',(-9.897,.41,0),(-9.897,.41,6.23),.144,M,8)
    solid(-9.897,.41,.321,.321)
    with facing(-9.897,.41,0,1.02):
        block(0,0,5.621,4.928,.478,1.921,'c1baab')
        label('GOLDEN',0,-.279,5.928,4.253,.859,'695538','timesbd.ttf',.06)
        label('MONEY CHANGER',0,-.278,5.112,4.273,.479,'514438','timesbd.ttf',.06)


def money():
    site('dolarasia',1246.4,1282.4,'Dolarasia Money Changer',-3.11,
           trees=(1.713,14.503),lamps=(15.72,),beds=((1.623,2.213),(15.271,4.957)))
    building('dolarasia-91',-.363,13.294,32.807,13.293,7.632,'bbac94')
    dark_glass(0,13.171,2.021,29.947,3.869,15,'613a2b')
    for i in range(31):
        block(-11.342,12.889,4.475+i*.104,8.327,.217,.064,'5c4837')
    for i,(name,base,ink) in enumerate([('MONEY CHANGER',W,R),('REPUBLIK',R,W),('RCB','7c7669','f1bf62')]):
        u=-2.25+6.711*i
        board(name,u,13.015,6.215,6.599,1.939,base,ink)
        block(u,12.281,4.339,6.585,2.004,.189,R)
    board('dolarasia',-2.384,12.757,4.968,5.97,.625,'f6cd63','724a23')
    bikes(-5.872,10.445,5)
    bikes(6.136,10.447,6)
    car_row(-3.28,5.567,2,1)
    # Golden ribbed takeaway kiosk with a wire screen facing Juanda.
    x=10.794
    building('cheesecuit',x,.351,5.403,8.679,3.742,'e5ad20')
    block(x,.14,1.977,5.431,.384,3.787,'85542a')
    block(x,.051,.565,5.266,.334,1.068,W)
    dark_glass(x,-.011,1.923,5.248,2.192,5,GOLD)
    for j in range(24):
        block(x,-.131,.123+j*.126,5.479,.035,.022,'e8b937')
    for u in row(x,5.471,45):
        block(u,-.159,1.551,.018,.038,3.133,'f5ce56')
        block(u,-.096,3.736,.044,.192,1.35,'ffd347')
    for u in row(x,5.462,6):
        block(u,-.18,1.552,.072,.093,3.167,'f9bf2f')
    block(x,-.03,3.781,5.603,.173,1.416,'e6ac24')
    disc('Emblem',x+.972,-.211,3.949,.769,.748,'fff7dc')
    label('CHEESECUIT',x+.972,-.233,3.954,1.302,.217,K,'georgiab.ttf')
    for u in (-.903,1.753):
        tube('Sorot',(x+u,-.065,4.325),(x+u,-.78,4.785),.043,K,6)
        block(x+u,-.799,4.758,.273,.221,.132,D)
    solid(x,.162,5.461,.574)
    tube('Tiang',(-9.605,.476,0),(-9.605,.476,5.623),.144,H,8)
    with facing(-9.605,.476,0,-.427):
        board('MONEY CHANGER',0,0,5.152,6.88,1.436,'ece9d6','be2930')
        board('MASUK  >',-2.186,-.057,4.098,2.486,.625,'19765c')
        board('dolarasia',1.236,-.057,4.099,4.312,.625,'f2d051','196291')
    solid(-9.605,.476,.301,.301)
    security(-13.316,1.843,2.623,2.936,'865746')
    board('POS MANG DEDI',-13.316,.267,2.975,3.221,.663,'3283a6')
    banner_pole(-11.728,.43)
    ball(16.977)


def seng(key,a,b,trees,lamps):
    w=site(key,a,b,depth=36,trees=trees,lamps=lamps)
    # Weathered zinc behind the old low wall, with uneven paint repairs.
    n=ceil(2*w/.732)
    for i,x in enumerate(row(0,2*w,n)):
        c=('9d9680','8b8570','817b6f','a7a291','978571','898879','ada388')[i%7]
        y=.358+.038*sin(11*i)
        block(x,y,1.257,2*w/n+.035,.092,2.696+.056*sin(i),c)
        for v in (-.269,.103):
            block(x+v,y-.061,1.338,.032,.069,2.512,c)
            h=.362+.215*sin(i*3.4+v)
            block(x+v,y-.107,2.556-h/2,.074,.018,h,'95552e' if i%3 else '705036')
        if i%9 in [0,1,2,3]:
            block(x,.213,1.136,2*w/n,.032,1.543+.124*sin(i*2.43),'b3aea0')
    solid(0,.32,w*2,.213)
    stone(0,.034,2*w,.264)
    if a==1132:
        for x in row(0,2*w,ceil(w/2.21)):
            block(x,-.02,.604,.447,.453,1.219,'d9d1c3')
        vanes(0,-.087,.813,2*w,.885,int(w*8.344),'34302e')
        block(0,-.128,1.141,2*w,.091,.064,K)
    for x in row(0,2*w-1,5):
        bed(x,(2*w-1)/5-.829)
        plant(x+.286,-3.317,1.287+.537*cos(x),.082,False)
    for i,u in enumerate(row(0,2*w-6,6)):
        roadside_tree(u,4.6+sin(u),11.9+2.46*cos(i*3.73),.303,False)
        leaves(u,5.6,7.321,4.265,3.135)
    for u in row(0,2*w-3,3):
        tree(u,16.817+sin(u),11.67)
    for s in (-1,1):
        u=s*(w*.5+1.815)
        building('belakang-'+key+str(s),u,21.484,17.352,10.63,4.58,'c5bdaf',CLAY)
        roof(u,26.853,4.636,18.429,11.713,2.986,CLAY)
    if a==1132:
        table(-w+4.216,-1.18)
        roadside_tree(-w+8.836,1.216,14.526,.483,False)
        leaves(-w+8.741,1.192,8.144,6.831,3.573)
        leaves(-w+5.671,-1.235,9.984,5.349,2.836)
        ball(1.121)
        block(-w+2.443,-2.127,2.692,1.104,.107,.813,W)
        for i,txt in enumerate(('TEMPAT','BERHENTI','ANGKUTAN')):
            label(txt,-w+2.443,-2.196,2.924-i*.226,.923,.157,K)
        tube('Halte',(-w+2.443,-2.081,.027),(-w+2.443,-2.081,2.441),.046,D,8)
        solid(-w+2.443,-2.081,.115,.115)
    else:
        ball(1.23)
        banner_pole(6.325,-.693)
        scooter(-3.427,-1.422,-1.135,4)
        solid(-3.427,-1.422,1.48,.592)


def bunting(x,y,z,w,n):
    # Tangled red and white half-rounds hung from a straight top rail.
    block(x,y,z,w,.068,.108,R)
    for u in row(x,w,n):
        for j in range(9):
            a,b=j*pi/9,(j+1)*pi/9
            for t0,t1,c in ((.87,1,W),(.51,.87,'c42629'),(.33,.51,W)):
                pts=[pos(u+t*w*.497/n*cos(v),y-.069-(1-t)*.039,z-t*.446*sin(v))
                     for t,v in ((t0,a),(t0,b),(t1,b),(t1,a))]
                part('Merah putih',pts,[(0,1,2,3)],c)


def emblem(x,y,z,h):
    for d,s,c in ((0,1,N),(.016,.903,'e3c36d'),(.032,.822,'dfebed')):
        graphic('Perisai',y-d,[(x+h*s*u,z+h*s*v) for u,v in
                ((-.364,.288),(0,.498),(.364,.288),(.326,-.256),(0,-.48),(-.326,-.256))],c)
    label('1',x,y-.048,z,.157*h,.495*h,'183e71','timesbd.ttf')


def smansa():
    w=site('sman1-dago',1046,1132,'SMA Negeri 1 Bandung',-18,depth=44,
           trees=(-24.346,9.23,21.35,28.87),lamps=(-22.617,-2.522,26.069,40.684),
           beds=((-24.554,4.127),(9.677,5.539),(21.625,7.642),(29.257,4.542)))
    e=-18
    building('aula-smansa',-2.942,14.184,75.78,16.113,5.42,'e8dfc9','986048')
    roof(-2.942,22.235,5.392,77.655,18.097,4.573,'9a644b')
    # A narrow band of dark ventilation glass, a masonry frieze and low sill.
    for x in row(-2.919,75.51,28):
        dark_glass(x,14.087,4.725,2.471,.837,3,'53483e')
    for h,c in ((5.218,'53493d'),(4.216,'a39b87'),(3.668,'d0c5ad'),(.234,'8e897b')):
        block(-2.941,13.908,h,75.736,.785,.158,c)
    for u in row(-2.949,74.91,193):
        if abs(u-6.922)>4.252:
            block(u,13.644,3.955,.206,.259,.232,'bc443a')
    label('SMAN 1 BANDUNG',6.916,13.642,3.941,7.774,.364,'b9332c','arialbd.ttf',.05)
    for i,u in enumerate(row(1.587,54.245,14)):
        if abs(u-e)<5:
            continue
        if i in (5,11):
            board('SMAN 1 BANDUNG',u,13.723,2.427,3.513,1.314,'3b778b')
        block(u,13.374,.231,.862,.912,.443,'8c6e55')
        leaves(u,13.365,1.173,.539,1.136)
    # The cap is higher than the clay ridge. The three deep reveals cast their own shadows.
    building('menara-smansa',e,12.592,5.63,6.372,11.17,'eee8d5')
    block(e,15.366,11.223,7.181,8.814,.249,'d2cbb5')
    block(e,15.382,11.436,7.327,8.924,.167,'6c675c')
    for x in (e-1.238,e,e+1.238):
        block(x,12.335,7.22,.974,.619,5.624,'1e2b31')
        block(x-.551,12.117,7.22,.226,.858,5.731,BONE)
    block(e,12.017,6.652,4.63,.267,.48,BONE)
    label('ONE FOR ALL',e,12.388,10.512,3.972,.423,'a83232','ariblk.ttf',.05)
    emblem(e,11.827,6.581,1.432)
    dark_glass(e,12.518,1.91,5.43,3.677,5,'4b3829')
    block(e,11.264,3.822,10.958,3.684,.318,BONE)
    for s in (-1,1):
        block(e+s*4.788,10.133,1.761,.473,.55,3.752,BONE)
        for j in range(4):
            block(e+s*4.788,9.808,.225+j*.295,.525,.187,.084,'918776')
    label('SMANSA',e,9.563,4.593,8.709,1.112,'b22628','timesbd.ttf',.151)
    bunting(e,9.331,3.715,9.523,8)
    building('sayap-smansa',37.858,11.201,7.298,21.562,6.489,'eee5d2')
    tiled_gable(37.861,11.195,6.469,7.71,13.087,2.041,W,CLAY)
    dark_glass(37.858,11.131,1.947,6.66,3.779,4,K)
    block(37.858,10.467,4.736,7.597,1.789,1.427,W)
    label('SMANSA',37.858,9.482,4.742,6.394,.801,'ad3231','timesbd.ttf',.083)
    box('Kanopi',37.89,9.815,3.498,5.731,2.65,.143,'318160',lean=(0,.175))
    for s in (-1,1):
        block(37.86+s*2.734,8.658,1.815,.081,.084,3.484,'276448')
    # Iron railings are split at both entrances, including the sliding gate returns.
    for a,b in ((-w,e-3.46),(e+3.46,33.048),(40.724,w)):
        fence(a,b,'302d2c','ddd6bf')
        for x in row((a+b)/2,b-a,max(2,round((b-a)/.591))):
            tube('Pucuk',(x,.252,1.579),(x,.252,1.734),.057,'b09d61',4,r2=.003)
    for s in (-1,1):
        u=e+s*4.548
        block(u,.13,1.938,2.225,.834,3.942,'e7dfcf')
        solid(u,.13,2.261,.865)
        graphic('Gerbang',-.306,[(u-s*1.108,3.866),(u+s*1.11,3.866),(u-s*1.108,5.472)],BONE)
        for z in (2.184,3.877):
            tube('Bibir',(u+s*1.18,-.331,z),(u-s*1.149,-.331,z+1.633),.091,'908877',6)
        emblem(u,-.381,3.416,.826)
        block(u,-.48,.315,2.226,.714,.614,BONE)
        plant(u,-.481,1.21,.62,False)
    for i,u in enumerate((-32.824,-25.779,-10.776,-4.322,2.61,12.291,19.724,27.81,32.391)):
        banner_pole(u,.552,(R,W)*4 if i%3 else (GREEN,YELLOW,BLUE))
    car_row(-5.412,5.722,6,5)
    car_row(13.747,6.576,7,1)
    bikes(-27.681,6.588,9)
    bikes(28.29,7.282,7)
    tree(-34.819,5.848,13.911)
    leaves(-30.121,2.157,9.572,5.781,2.828)
    leaves(-25.872,1.697,10.346,4.678,2.194)
    leaves(-32.193,5.621,8.207,7.731,3.331)
    table(6.712,-2.546)
    ball(4.436)
    for x in (-8.011,-6.251):
        block(x,-2.893,.31,.448,.484,.588,'675f52')
        solid(x,-2.893,.448,.484)
    # The cantilevered blue school marker is at the crossing, south of the main gate.
    u=-30.534
    school=lots[-1]
    school['crossing']=(school['start']+school['end'])/2-u
    tube('Tiang',(u,-1.994,.021),(u,-1.994,6.182),.123,'606260',8)
    solid(u,-1.994,.297,.297)
    with facing(u,-1.994,0,-1.431):
        for z in (5.936,6.23):
            tube('Rangka',(0,0,z),(5.322,0,z),.059,'704f40',6)
        for i in range(13):
            t=i*.409
            tube('Rangka',(t,0,5.936+.294*(i%2)),(t+.409,0,6.23-.294*(i%2)),.031,'604436',6)
        block(4.135,0,6.11,3.372,.376,1.515,'d8dddc')
        block(4.135,-.169,6.11,3.253,.115,1.426,'153f8d')
        label('SMA NEGERI 1',4.135,-.243,6.336,2.942,.441,W,'arialbd.ttf',.013)
        label('BANDUNG',4.135,-.243,5.878,1.943,.289,W)
        graphic('Arah',-.25,[(2.711,5.622),(3.088,5.755),(3.088,5.684),(4.034,5.684),
                              (4.034,5.576),(3.088,5.576),(3.088,5.494)],W)


def towers():
    site('kantor-95',1009.5,1046,depth=44,trees=(-5.311,6.811),lamps=(7.987,),
           beds=((-6.828,10.811),(4.277,9.627)))
    building('kantor-juanda-95',-.047,13.411,25.436,23.807,19.693,'eee9da')
    # The pair of hipped end caps and the tall central white fins are visible above the palms.
    for s in (-1,1):
        x=s*9.572
        block(x,14.601,10.24,6.711,4.507,20.556,W)
        for i in range(5):
            z=2.711+3.433*i
            panes(x,12.341,z,1.373,1.401,2,1,'c3bdac')
            for v in (-.774,.749):
                block(x,12.238,z+v,1.643,.284,.118,'d8d1c1')
        for i in range(13):
            block(x,12.338,1.11+i*1.342,6.717,.059,.04,'c8c4b7')
        block(x,15.393,20.529,6.723,7.723,.881,'dad2c3')
        block(x,15.384,21.103,6.871,7.762,.292,W)
        roof(x,15.392,21.294,6.513,7.181,1.744,'66534c')
        for v in row(25.64,20.37,6):
            block(s*12.788,v,10.21,.231,.533,18.702,W)
        for z in [3.893,7.362,10.813,14.226,17.627]:
            block(s*12.756,25.561,z,.173,20.377,.258,'d2cdbf')
    for j in range(3):
        z=6.131+4.086*j
        panes(0,13.373,z,12.442,3.598,8,2,H)
        block(0,12.573,z+1.854,12.812,1.844,.571,W)
        for u in row(0,11.774,8):
            block(u,12.938,z,.286,1.047,3.861,'dfdccf')
            block(u,12.642,z+1.426,.367,.652,.53,W)
    for z in (17.728,18.057,19.925,20.123):
        block(0,12.285,z,26.279,1.16,.235,W)
    block(0,12.586,18.914,25.691,.693,1.703,'b8b6a7')
    for x in row(0,25.754,56):
        block(x,12.001,18.891,.213,.687,1.744,W)
    dark_glass(0,13.222,2.148,12.577,3.891,7,H)
    block(0,10.196,4.308,16.622,7.2,.623,W)
    block(0,10.138,4.623,16.964,7.436,.137,'d3c9ba')
    for s in (-1,1):
        block(s*6.84,7.136,2.021,.694,.815,4.216,BONE)
        solid(s*6.84,7.136,.711,.83)
        security(s*16.933,1.783,2.166,3.213)
        banner_pole(s*10.771,.711,(R,W)*4)
        bunting(s*16.933,-.175,2.702,2.648,4)
        palm(s*7.186,-2.152,11.833)
        solid(s*7.186,-2.152,.398,.398)
        palm(s*5.324,2.143,7.192)
    stone(-.134,.284,20.907,1.284)
    hedge(-.135,.36,20.719,.612,1.323)
    for u in row(0,19.77,15):
        leaves(u,.109,1.744,.831,.442)
    for u in row(0,19.56,10):
        plant(u,1.19,2.048+.63*cos(u),.282,False)
    car_row(-1.343,5.041,4)
    fence(10.442,15.748,'cfcac6','e7dfd2',True)
    table(9.437,-2.232)
    # The south drive slopes up from the school guard post.
    pts=[pos(x,y,z) for x,y,z in [(-15.793,.342,.021),(-10.768,.342,.021),
                                    (-10.768,11.477,1.018),(-15.793,11.477,1.018)]]
    part('Lintas menanjak',pts,[(0,1,2,3)],'6f6961')
    lots[-1]['ramp']=dict(left=-15.793,right=-10.768,start=.342,landing=11.477,
                         end=14.091,low=.021,high=1.018)
    block(-13.281,12.778,.494,5.037,2.625,1.047,'706960')
    stone(-13.281,14.141,5.156,1.997)
    hedge(-13.29,14.141,5.128,.775,2.023)
    for s in (-15.857,-10.702):
        for j in range(6):
            h=(j+1)*.197
            block(s,1.327+1.872*j,h/2,.219,1.882,h,'615d53')
        solid(s,5.921,.231,11.297)


def rogers():
    site('rogers',987.5,1009.5,"Roger's Beauty Salon",.873,lamps=(9.978,),
           beds=((-9.232,3.462),))
    building('rogers-salon',0,9.923,19.289,16.284,13.923,'eeeee7')
    # Three setback depths between the shop glass, the balcony and the stone portal.
    dark_glass(-1.536,9.854,1.703,15.887,3.197,8,H)
    block(-3.557,8.776,5.216,12.719,2.693,4.644,'d7dbd5')
    dark_glass(-3.566,7.41,5.068,10.1,2.964,5,'555b55')
    for z in [3.552,6.615]:
        block(-3.535,7.329,z,10.415,.332,.133,W)
    dark_glass(-2.451,9.859,10.732,13.681,5.462,6,K)
    panes(5.334,9.833,10.571,3.917,5.764,3,3,S,True)
    for x in (-8.953,-4.012,.112,3.477):
        block(x,9.685,10.757,.301,.562,5.44,H)
    block(0,17.267,13.798,20.613,19.972,.334,'7c523b')
    block(0,17.268,14.071,20.917,20.476,.368,W)
    for i in range(8):
        block(-3.467,7.466,7.524+i*.128,12.892,.042,.029,'e0e4e0')
    for x in row(-3.467,12.839,6):
        block(x,7.47,7.944,.041,.058,1.074,'dadad3')
    block(-3.318,8.413,9.427,12.8,3.064,.088,'819091')
    for x in row(-3.286,12.435,13):
        block(x,8.41,9.363,.041,3.101,.128,S)
    for y in (6.827,7.871,8.883):
        block(-3.291,y,9.375,12.846,.052,.134,'deded3')
    label('R',-4.703,7.104,7.073,2.353,1.464,'203754','BRUSHSCI.TTF',.096)
    label('CAFE & LOUNGE',-1.055,7.105,6.985,4.774,.401,'25364b','georgiab.ttf',.068)
    for x in (3.882,8.602):
        block(x,8.269,4.745,1.576,3.42,9.48,'4a4a46')
        solid(x,8.269,1.575,3.414)
        for j in range(26):
            for i in range(3):
                block(x+.507*(i-1),6.547-(j%3)*.013,.17+j*.351,.482,.074,.329,
                      ('524f47','5e5a50','6b6658','515046')[(j*7+i+j//2)%4])
    block(6.24,8.182,8.616,6.293,3.315,1.734,'504f47')
    block(6.24,8.531,3.566,4.236,4.929,.244,'f1e5cc')
    block(6.25,9.573,1.811,2.756,.811,3.631,'7c513a')
    bunting(6.24,6.007,3.625,4.113,4)
    label("Roger's",6.169,6.441,8.795,6.048,1.484,'c1925c','BRUSHSCI.TTF',.156)
    label('SALON',8.004,6.461,8.074,1.167,.225,'b78d5a','timesbd.ttf',.051)
    for x in (3.712,8.591):
        plant(x,6.075,1.188)
    for x in row(-1.002,17.708,8):
        block(x,3.511,.021,.073,6.962,.013,'eae6cf')
    parked(-4.762,3.84,'f7f7f3',-.109,4.806)
    # A small street kiosk sits below the two-tone script sign.
    x=-8.611
    solid(x,1.392,3.543,2.561)
    block(x,1.454,1.203,3.412,2.61,2.429,'805d42')
    block(x,1.273,2.537,3.922,3.065,.234,'463d34')
    bunting(x,-.272,2.497,3.869,5)
    block(x,.043,1.148,3.365,.223,1.677,'435353')
    for j in range(4):
        block(x,-.082,.46+j*.375,3.363,.235,.07,'b58a57')
        for i,u in enumerate(row(x,3.297,13)):
            block(u,-.084,.625+j*.373,.214,.126,.223,(R,W,B,GOLD,'709771')[(i*2+j*3)%5])
    for u in [-9.718,-7.513]:
        block(u,.556,3.418,.087,.091,1.813,K)
    with facing(x,.443,0,-.227):
        block(0,0,4.171,4.137,.188,2.682,'28262a')
        label("Roger's",0,-.104,4.664,3.505,.975,W,'BRUSHSCI.TTF',.032)
        label('BEAUTY SALON',0,-.104,3.848,3.558,.423,W,'timesbd.ttf')
        label('Jl. Ir. H. Juanda 97',0,-.104,3.246,2.64,.182,C)
    palm(-10.028,-2.698,10.732)
    bikes(9.484,4.972,2)


def mirror99():
    site('dago-99',965.5,987.5,trees=(-7.377,8.438),lamps=(-9.882,),
           beds=((-7.442,1.712),(8.433,4.486)))
    building('galeri-99',0,8.839,20.12,19.349,11.371,'dbdad2')
    for i in range(6):
        for j,x in enumerate(row(0,20.151,10)):
            block(x,8.743,3.431+i*1.402,1.988,.232,1.384,
                  ('d9d8d4','cecec8','dcddd8','d9d9d4')[(i*2+j)%4])
    panes(.683,8.542,6.946,8.914,8.215,6,5,'344958',True)
    for i in range(3):
        u=-5.969+5.92*i
        block(u,8.707,1.428,5.735,.327,2.867,('346063','4f534a','c5beb1')[i])
        vanes(u,8.513,1.443,5.67,2.806,27,'869289' if i==0 else '837e73')
    block(.138,7.952,3.066,9.127,2.042,.348,'e6e3d7')
    block(.138,7.063,3.578,9.172,.397,1.017,'dbdbd4')
    label('99',3.137,8.431,2.128,.424,.286,K)
    fence(-8.549,8.52,'d6d4c8','e2dfd6',True)
    for s in (-1,1):
        stone(s*9.773,.283,2.448,1.761,'e7e1d1')
        roadside_tree(s*9.081,4.771,9.81,.196,False)
    bikes(5.041,5.612,3)
    banner_pole(-5.679,.689)


def campus():
    w=site('dago-101',930,965.5,trees=(-14.45,-1.456,7.189),lamps=(1.459,),
           beds=((-14.59,5.929),(-3.414,6.429),(6.762,4.791)))
    building('gedung-101',-1.122,12.69,27.39,16.155,11.051,'e4e1d3',CLAY)
    roof(-1.122,20.77,11.165,29.093,17.688,3.938,'98563f')
    for j in range(3):
        z=1.765+3.618*j
        block(-1.13,12.579,z-.778,27.552,.377,1.977,'986546')
        for u in row(-1.109,27.289,8):
            dark_glass(u,12.36,z+.461,3.165,2.217,3,'93613f')
            block(u-1.653,12.073,z,.286,.993,3.657,W)
        block(-1.112,11.939,z+1.721,27.719,1.739,.263,W)
        if j:
            block(-1.11,11.269,z-1.176,27.628,.312,1.047,W)
            for x in row(-1.112,26.77,8):
                block(x,11.061,z-1.239,.542,.131,.202,'926649')
    board('DIRGAHAYU REPUBLIK INDONESIA',-1.72,11.014,4.619,8.41,.863,'c23737')
    block(-.274,10.816,3.209,7.036,3.812,.412,W)
    for s in (-1,1):
        block(-.274+s*3.327,9.134,1.613,.258,.358,3.238,H)
        solid(-.274+s*3.327,9.134,.259,.367)
    car_row(-4.118,5.351,5,3)
    for a,b in ((-w,10.381),(16.35,w)):
        x=(a+b)/2
        stone(x,.127,b-a,1.41,'eae4d5')
        block(x,-.072,.925,b-a-.337,.054,.679,'343333')
    for i,x in enumerate((-10.43,3.451,9.978,16.743)):
        banner_pole(x,.481,(R,W)*4 if i%2 else ('1657a5',)*4)
    roadside_tree(-7.312,-2.342,13.629,.498)
    leaves(-7.23,-2.381,8.371,4.257,2.77)
    table(3.281,-2.266)
    palm(-12.517,4.466,9.87)
    palm(7.391,4.768,10.113)


def villa():
    w=site('villa-ganesha',894.25,930,trees=(-6.722,4.991,13.146),lamps=(-3.641,11.637),
           beds=((-5.323,6.51),(6.921,10.89)))
    building('rumah-sudut',-1.611,8.175,27.274,15.681,4.02,'e1d1b6','8c553a')
    roof(-1.611,16.122,4.192,29.863,18.313,3.79,'925f47')
    for u in row(-1.627,26.927,9):
        dark_glass(u,8.114,1.731,2.051,2.602,3,'724d34')
        block(u-1.225,7.422,1.966,.23,.24,3.918,'ebe0c9')
    block(1.967,7.855,3.642,12.343,2.523,.358,'e9dbbd')
    roof(3.681,11.824,3.937,11.889,11.383,3.889,'815039')
    tiled_gable(1.471,6.406,3.695,7.072,5.041,1.832,'e5d7bb','895137',W)
    panes(1.476,7.449,1.961,4.245,2.481,5,1,'75523b')
    block(-9.667,7.213,3.102,6.825,2.179,.368,W)
    car_row(-11.453,3.614,2,2)
    bikes(-7.785,4.062,2)
    for x in (-13.512,-5.383,4.646,13.856):
        banner_pole(x,.386,(R,W)*4 if x<6 else (GREEN,YELLOW,BLUE))
    # The clipped hedge follows the curb round the last house into Jl. Ganesa.
    end=w-2.811
    hedge((end-8.117)*.5,.353,end+8.117,1.697)
    solid((end-8.117)*.5,.353,end+8.117,.728)
    for i in range(8):
        a=(i+.5)*pi/16
        x=end+2.364*sin(a)
        y=2.717-2.364*cos(a)
        with facing(x,y,0,a):
            hedge(0,0,.58,1.672)
        solid(x,y,.566,.731,a)
    with facing(w-.446,15.027,0,pi/2):
        hedge(0,0,24.632,1.695)
    solid(w-.446,15.014,.759,24.621)
    for x,y in ((-8.711,1.87),(13.342,4.216),(14.453,19.15)):
        roadside_tree(x,y,10.932,.273,False)
        leaves(x,y,7.174,4.3,3.054)
    banner_pole(-16.107,.784)
    ball(-14.421)
    ball(15.867,-2.941)
    for u in row((end-8.117)*.5,end+8.117,22):
        leaves(u,.237,1.31,.742,.661)
    leaves(12.151,.678,9.663,6.428,3.327)
    # Tied cables and a service loop at the corner.
    x=w-1.151
    tube('Listrik',(x,-.49,.022),(x,-.49,7.421),.139,'464749',9,r2=.103)
    solid(x,-.49,.285,.285)
    for j in range(3):
        p=[(x+.451*cos(i*pi/9),-.668-.033*j,4.35+.462*sin(i*pi/9)) for i in range(19)]
        for a,b in zip(p,p[1:]):
            tube('Gulungan',a,b,.021,K,5)
        tube('Kabel',(x+.113*j,-.654,.343),(x+.113*j,-.677,6.456),.031,K,5)


def ganesha():
    # The side street uses the road datum. The two flanking footpaths meet
    # the +0.10 m sidewalk on Juanda and open on the zebra at the corner.
    a,b,d=880,894.25,55
    lot('jl-ganesha',a,b,'Jl. Ganesa · Taman Ganesha',d,0,west=True,street=True)
    lots[-1]['buildings']=[]
    w=(b-a)/2
    r=4.2
    radius=1.936
    edge=-4.2+radius
    lots[-1]['junction']=dict(width=2*r,radius=radius,edge=edge)
    strip('Aspal',-w,w,-4.21,edge+4.21,.016,'575854')
    n=18
    for i,y in enumerate(row((d+edge)/2,d-edge,n)):
        step=(d-edge)/n
        block(0,y,-.188,2*w,step,.395,'575854')
        if i>2:
            block(0,y,.019,.089,1.621,.006,'cfcac0')
        for s in (-1,1):
            x=s*(r+w)*.5
            block(x,y,-.146,w-r,step,.495,'9e998d')
            block(s*(r-.185),y,.021,.082,step,.009,'efe8d8')
            block(x,y,.103,w-r,.035,.004,'797974')
            block(x,y,.105,.302,step,.005,'c9b676')
    for x in row(0,7.716,12):
        block(x,-1.12,.023,.328,2.536,.011,W)
    for s in (-1,1):
        # Curved returns stop at the existing kerb. The painted line and
        # the tire query use the same arc instead of a square protrusion.
        def corner(t,dr=0,z=.102):
            return pos(s*(r+radius-(radius+dr)*cos(t)),edge-(radius+dr)*sin(t),z)
        for j in range(16):
            a,b=pi*j/32,pi*(j+1)/32
            pavement=[corner(a),corner(b),pos(s*w,edge-radius*sin(b),.102),
                      pos(s*w,edge-radius*sin(a),.102)]
            part('Sudut trotoar',pavement,[(0,1,2,3) if s>0 else (3,2,1,0)],'9e998d')
            for k in range(2):
                z=.022 if k else .113
                points=[corner(a,k*.194,z),corner(b,k*.194,z),
                        corner(b,k*.194-(.084 if k else .162),z),corner(a,k*.194-(.084 if k else .162),z)]
                c=W if k or j//4%2 else '343638'
                part('Belokan',points,[(0,1,2,3) if s>0 else (3,2,1,0)],c)
            part('Tepi kerb',[corner(a,0,.113),corner(b,0,.113),corner(b,0,0),corner(a,0,0)],
                 [(3,2,1,0) if s>0 else (0,1,2,3)],'ddd9ce' if j//4%2 else '343638')
        block(s*(w+r+radius)/2,-4.124,.032,w-r-radius,.155,.163,W)
        for i,y in enumerate(row((d+edge)*.5,d-edge,60)):
            block(s*(r+.079),y,.032,.154,(d-edge)/60,.164,'343638' if i%2 else 'ddd9ce')
        for i,y in enumerate((3.779,10.748,19.817,27.822,37.039,47.158)):
            x=s*(w-.72)
            roadside_tree(x,y,10.542+2.347*cos(i),.275,False)
            leaves(x,y,6.127,3.555,2.616)
            if i%2==0:
                block(x,y,.28,1.221,2.275,.361,'797363')
                for v in (-.626,.593):
                    plant(x,y+v,1.218,.46,False)
        block(s*(w-.09),31.627,.713,.176,46.649,1.459,'7b7468')
        solid(s*(w-.09),31.626,.184,46.651)
        for j in range(4):
            block(s*(w-.131),13.844+j*12,1.06,.287,.284,2.107,'eee6d1')
        for j in (0,1):
            block(s*6.701,1.326+j*1.374,.333,.514,.457,.527,'777467')
            solid(s*6.701,1.326+j*1.374,.536,.48)
        block(s*5.659,-1.633,.109,1.213,1.38,.005,'737769')
        with facing(s*5.659,-1.633,.118,pi/2*s,True):
            for j in range(18):
                a0,b0=tau*j/18,tau*(j+1)/18
                tube('Akses',(.253*cos(a0)-.061,0,.247*sin(a0)-.064),
                     (.253*cos(b0)-.061,0,.247*sin(b0)-.064),.021,W,6)
            disc('Kepala',-.082,0,.325,.083,.083,W)
            for p,q in (((-.103,.22),(-.054,-.024)),((-.077,-.012),(.267,-.023)),
                        ((.238,-.01),(.345,-.21)),((-.103,.126),(.177,.126))):
                tube('Kursi',(p[0],0,p[1]),(q[0],0,q[1]),.034,W,5)
    tube('Rambu',(-6.622,.228,.005),(-6.622,.228,3.57),.061,K,8)
    board('JL. GANESA',-5.81,.193,3.311,3.291,.554,'1e6347')
    solid(-6.622,.228,.159,.159)
    hedge(0,d,2*w,2.229)
    solid(0,d,2*w,.734)


# Ascending chainage is shared by the game loader and Blender assembly.
ganesha()
villa()
campus()
mirror99()
rogers()
towers()
smansa()
seng('seng-selatan',1132,1188.6,(-21.5,-15,-6,8,16,24),(-18,11))
seng('seng-utara',1188.6,1246.4,(-26,-19,-14,-8,2,9,16,24),(-22,-4,18))
money()
golden()
kartika()
house83()
toko_pusat()
dago79()
export_street('Ganesha',(-1099,-3.87,2.68),(-1099,24,4.5),22,34,local=True)
