"""Juanda's west side, viewed from the Ganesa turn towards ASTA (photos 61–70)."""
from math import cos, pi, sin, tau

from dago_kit import (C, D, F, G, H, K, M, N, R, S, W, block,
                      disc, graphic, hedge, label, lantern, leaves, letters,
                      panel, panes, part, plant, pos, roof, row, shade, solid, tube)
from dago_frontage import (drinks, frontage, graffiti, no_parking, number, picnic,
                           post, sliding, sloping_sheet, wire)
from juanda_street import (ball, bed, bikes, building, dark_glass, facing, palm,
                           parked, strip, tiled_gable)


def parcel(key, start, end, title='', **kwargs):
    return frontage(key, start, end, title, west=True, **kwargs)


def asta_logo(x,y,z,w):
    navy='27293e'
    r=w*.108
    u=x-w*.387
    disc('Tetes',u,y,z+.051*w,r*1.035,r*1.12,navy,36)
    disc('Putih',u,y-.008,z+.063*w,r*.89,r*.89,W,32)
    disc('Lingkaran',u,y-.013,z+.073*w,r*.765,r*.748,'45526c',32)
    disc('Benih',u-.006*w,y-.018,z+.076*w,r*.49,r*.49,'75a453')
    graphic('Daun',y-.019,[(u+.017*w,z+.145*w),(u+.091*w,z+.181*w),
                            (u+.072*w,z+.134*w),(u+.076*w,z+.11*w)],'445068')
    letters('ASTA',x+w*.126,y,z+.063*w,w*.738,w*.218,navy,'calibrib.ttf',.038,resolution=5)
    letters('TOKO BAHAN KUE',x,y,z-w*.144,w*.976,w*.079,navy,'arialbd.ttf',.026)


def asta():
    # The adjoining light blue garden wall is set back from the ADF car court.
    p=parcel('dago121',788,793.25)
    building('juanda-121',0,17,4.93,12,6.78,'b3afa2')
    panes(0,17,3.08,4.23,5.82,4,2,D)
    block(0,15.85,6.49,5.13,2.47,.375,C)
    for x in (-2.31,2.31):
        block(x,15.9,3.17,.32,2.4,6.4,C)
    block(0,1,.421,2*p,.215,.887,'91c7c2')
    solid(0,1,2*p,.22)
    strip('Rumput',-p,p,1.09,11,.026,'76844d')
    bed(0,4.94,2.43)
    shade(.36,11.9)

    p=parcel('asta',793.25,803.4,'ASTA Toko Bahan Kue',entry=.39,depth=34)
    building('juanda-asta-119',0,16.72,9.28,16.72,9.89,'ebece7')
    tiled_gable(0,17.49,9.78,8.47,15.87,1.32,W,'8e8981',H)
    block(0,16.34,6.612,9.37,.82,6.53,'f8f8f5')
    block(0,15.863,9.858,9.512,.273,.158,'b5b5ae')
    block(0,15.743,3.258,9.518,1.425,.154,C)
    for u in row(0,8.56,5):
        block(u,15.19,3.142,.508,.182,.053,'fff2d3')
    asta_logo(.015,15.857,5.889,5.22)
    dark_glass(.03,16.545,1.64,8.728,3.096,8,'afaaa2')
    for s in (-1,1):
        for u in row(s*4.13,.946,6):
            block(u,16.332,1.62,.119,.356,3.19,'b7bc6c')
        block(.936*s,16.302,1.17,.054,.059,.512,S)
    panel('Lemari pendingin',-.58,16.403,1.033,.752,1.854,'1c3b79')
    for z in row(1.013,1.4,5):
        panel('Rak',-.58,16.369,z,.695,.021,S)
    for i,u in enumerate(row(-.06,1.91,3)):
        panel('Diskon',u,15.323,2.967,.604,.706,('24447b','e8d584','1b325a')[i])
        letters(('PROMO','KUE','ASTA')[i],u,15.301,3.037,.487,.139,W)
    block(0,16.02,.112,8.26,1.15,.198,'c0b5a0')
    for s in (-1,1):
        x=s*(p-.161)
        block(x,8.2,.622,.316,16.32,1.34,'4e4943')
        solid(x,8.2,.32,16.32)
        for j,v in enumerate(row(8.21,16.26,23)):
            block(x-.154*s,v,.703,.058,.687,1.048,('60584e','777062','6f6355','524e49')[j%4])
        with facing(x,8.2,0,-s*pi/2):
            sliding_rail(16.125,1.309,1.21)
        block(x,.23,1.354,.354,.452,2.735,'393433')
    number(-4.884,-.019,1.944,'119',W,N)
    # Printed supplier boards run down the inside of the high right-hand wall.
    with facing(4.695,9.864,0,-pi/2):
        for i,u in enumerate(row(0,11.21,7)):
            block(u,0,2.59,1.514,.11,1.88,(R,'af823a',W,F,'225689','cd5036','a6a14c')[i])
            panel('Logo',u,-.071,2.76,1.441,.735,W)
            letters(('COKELAT','MENTEGA','ASTA','BAKING','TEPUNG','KUE','GULA')[i],u,-.082,2.751,1.206,.262,N)
            tube('Penyangga',(u,-.04,3.526),(u,-.528,3.846),.029,D,5)
            block(u,-.551,3.822,.333,.19,.092,K)
    # Supports meet the bottom rail of the lightbox, leaving both faces clear.
    for x,y in [(4.406,1.37),(4.848,.621)]:
        post(x,y,3.42,K,.056)
    with facing(4.628,.993,0,-pi*.33):
        block(0,0,4.103,2.895,.211,1.456,K)
        for s in (0,pi):
            with facing(0,0,0,s-pi*.33):
                panel('Kotak putih',0,-.113,4.103,2.798,1.366,W)
                asta_logo(0,-.158,4.103,2.447)
    for u in (2.24,5.04,7.84,10.64):
        with facing(-2.742,u,0,.394):
            block(0,0,.027,4.21,.071,.021,'d79d5a')
    parked(-2.484,5.195,'413f42',-1.141,4.32)
    bikes(2.255,14.22,4)
    post(-4.383,-.433,6.393,'453930',.094)
    wire(-4.38,5.075)
    block(-4.37,-.533,4.61,.342,.291,.641,D)


def sliding_rail(w,z,h,c=K):
    # Decorative rails on an existing solid wall.
    for v in (z+.113,z+h-.089):
        block(0,0,v,w,.066,.073,c)
    for u in row(0,w,int(w/.161)):
        block(u,0,z+h/2,.037,.038,h,c)


def villas():
    p=parcel('dago117',803.4,813.75,entry=-2.827)
    building('juanda-117',.039,13.55,9.613,13.665,3.535,'d0be9e','9e4f37')
    roof(.093,19.469,3.687,10.23,14.198,3.908,'ad5d41')
    dark_glass(1.871,13.465,1.873,5.39,2.313,5,'614338')
    panes(-2.927,13.513,1.298,3.335,2.561,3,1,'776850')
    sloping_sheet(1.537,11.836,2.83,6.965,1.78,.519,'a34a3b',.33)
    for x in (-1.824,4.813):
        block(x,12.039,1.485,.129,.14,2.96,'5a4740')
    for x in row(2.13,5.315,8):
        plant(x,11.875,.827+.355*cos(3*x))
    strip('Taman',-.279,5.09,.332,9.061,.03,'61824a')
    parked(-2.398,9.143,'2c3034',.105,4.402)
    # The gate is open, with its two leaves folded along the drive.
    block(-.863,.211,1.019,.448,.459,2.073,W)
    block(-.863,.211,2.095,.516,.518,.096,H)
    number(-.863,-.042,1.7,'117')
    for x in (-4.927,-1.129):
        with facing(x,1.098,0,pi/2):
            sliding_rail(1.853,.13,1.71,H)
        solid(x,1.104,.143,1.895)
    block(2.121,.219,.313,5.792,.25,.627,W)
    block(2.121,.083,.093,5.792,.044,.177,'363532')
    sliding(-.693,p-.131,.206,'cbc6b1',1.243,.603)
    for u in row(2.216,5.774,14):
        for s in [-1,1]:
            tube('Kisi',(u-.193,.113,1.812),(u+.193,.113,1.812+s*.343-.177),.018,C,4)
    for x in (.309,3.694):
        for s in [-1,1]:
            tube('Belah ketupat',(x-.395,.111,.839),(x,.111,.839+s*.35),.031,C,4)
            tube('Belah ketupat',(x,.111,.839+s*.35),(x+.395,.111,.839),.031,C,4)
    post(.085,2.98,4.209,K)
    block(.085,2.98,3.785,2.231,.158,.719,W)
    label('BANDUNG',.41,2.89,3.837,1.24,.211,'446682')
    disc('Lingkaran',-.642,2.882,3.798,.311,.311,'255071')
    shade(1.006,9.91)
    picnic(3.353)
    wire(-p,p)
    post(4.951,-.513,5.913,D,.059)

    p=parcel('dago115',813.75,824.85,entry=-2.34,depth=39)
    building('juanda-115',.17,18.659,10.21,16.421,7.471,W)
    dark_glass(1.214,18.604,2.011,7.498,3.112,6,H)
    dark_glass(1.214,18.602,5.55,7.49,2.87,5,H)
    block(-4.016,18.445,4.041,1.716,.566,8.137,'3b3835')
    for x in row(-4,1.408,5):
        block(x,18.137,4.147,.129,.174,7.31,'c6b996')
    for z,h in [(3.872,1.186),(7.279,.663)]:
        block(.513,17.774,z,7.366,1.737,h,W)
        # Quarter-round outer corner of the two white balcony fascias.
        tube('Balkon',(4.184,18.329,z-h/2),(4.184,18.329,z+h/2),1.298,W,28)
        block(.652,16.898,z-h/2,7.896,.142,.088,'d6d5c9')
    for x in (-2.877,4.824):
        block(x,17.535,3.571,.219,.243,7.077,W)
    strip('Rumput',-.161,5.5,.211,17.989,.031,'738749')
    for x,y,h in [(.646,10.812,7.207),(4.273,8.2,5.39),(3.037,14.095,5.926)]:
        palm(x,y,h)
    for i in range(9):
        plant(.571+i*.488,6.6+.8*sin(i),.766,.018,False)
    block(1.49,1.842,1.316,2.552,1.881,2.653,W)
    panes(1.456,.884,1.596,2.237,1.119,3,1,D)
    tube('Atap pos',(1.452,1.803,2.513),(1.452,1.803,2.711),1.753,W,32)
    solid(1.49,1.842,2.552,1.881)
    sliding(-4.626,-.421,.178,W,1.735)
    for x in (-4.84,-.185):
        block(x,.182,.936,.438,.399,1.934,'a65535')
        for z in row(.932,1.71,11):
            block(x,-.022,z,.44,.01,.016,'ce8766')
        tube('Lampu taman',(x,.187,1.875),(x,.187,2.142),.138,H,10,r2=.109)
    number(-.185,-.033,1.571,'115')
    sliding(-.003,p-.109,.191,W,1.163,.46,.19)
    block(2.694,.191,.23,5.501,.221,.482,W)
    hedge(4.064,4.04,2.614)
    shade(1.288,10.147)
    bed(-5.09,1.318)
    ball(4.393)
    lantern(4.88)
    wire(-p,p)



def parking_yard():
    p=parcel('dago-parking',824.85,835.25,entry=-1.019,depth=37)
    building('juanda-kantor-parkir',0,19.96,10.05,15.32,6.91,'e5e5dc')
    panes(0,19.932,3.55,9.661,6.092,6,2,W)
    block(.73,18.98,3.44,8.919,2.018,.765,W)
    block(.73,19.081,6.883,8.918,1.811,.496,'dbd9cd')
    # Sloping parking shelter behind the wire fence.
    sloping_sheet(3.037,3.181,2.747,4.256,14.128,.446,S,.423)
    for x in (1.007,5.009):
        for v in (3.37,10.049,16.985):
            post(x,v,2.79+(v-3)*.031,H,.053)
    for y,c in [(6.024,'282d30'),(11.282,'797e81'),(16.374,'292d30')]:
        parked(2.767,y,c)
    for y,c in [(7.335,'a8adaf'),(12.672,W),(17.294,'333538')]:
        parked(-3.461,y,c,0,4.22)
    block(-4.047,1.297,1.376,2.194,2.441,2.741,'e2dfd4')
    block(-3.807,1.279,2.791,2.884,2.721,.182,W)
    solid(-4.047,1.297,2.194,2.441)
    with facing(-2.931,1.294,0,pi/2):
        panes(0,0,1.401,1.684,.661,2,1,D)
    graffiti(-4.101,.062,1.13,1.603,1.073,'817f79')
    block(-2.777,-.079,2.485,.904,.143,.248,K)
    letters('PARKIR',-2.777,-.158,2.497,.776,.15,'cb3c2f')
    sliding(.754,p-.079,.21,D,1.494,.449,.119)
    block(2.945,.21,.205,4.426,.256,.492,'d6d1c8')
    shade(1.454,10.766)
    picnic(3.437)
    no_parking(4.691,-3.538)
    wire(-p,p)
    post(-4.976,-.516,5.871,D,.064)


def vacant_shop():
    p=parcel('dago-seng',835.25,841.94,depth=31)
    building('juanda-bangunan-kosong',0,12.18,6.563,16.961,6.12,'d0c7ad')
    dark_glass(.05,12.132,1.771,6.177,2.947,5,'4c4537')
    for i in range(7):
        block(-1.895,12.012,3.21+i*.436,2.693,.368,.432,'4b4e4d' if i%2 else 'efece0')
    sloping_sheet(-.067,10.69,3.037,6.482,1.881,.249,M)
    leaves(1.924,7.304,6.221,2.728,4.125)
    tube('Batang',(1.774,7.291,.01),(1.91,7.314,6.402),.248,'554534',9,r2=.102)
    # Mottled hoarding, painted tags and the city's red tax notice.
    block(-.491,.164,1.175,5.624,.113,2.31,'a7aaa6')
    solid(-.491,.164,5.624,.158)
    for i,x in enumerate(row(-.491,5.624,56)):
        block(x,.089,1.157,.046,.053,2.223+.058*cos(i*1.8),('bdc1be','9e9f96','b7b9b4','afaaa0')[i%4])
        if i%5 == 0:
            block(x,.059,2.038,.044,.019,.401+.174*sin(i),'8e6341')
    for x,w,c in [(-2.341,1.979,'403f39'),(-1.199,1.524,'e0e2dc'),(-.493,1.913,'362e28'),(1.046,1.67,'195451')]:
        graffiti(x,.033,1.129,w,1.747,c)
    block(1.187,-.005,1.41,2.54,.071,1.062,W)
    panel('Pemberitahuan',1.187,-.043,1.409,2.486,1.002,'c24238')
    for i,(txt,h,w) in enumerate([
        ('PEMERINTAH KOTA BANDUNG',.112,2.245),('BADAN PENDAPATAN DAERAH',.073,1.76),
        ('WAJIB PAJAK INI',.146,1.611),('MENUNGGAK PAJAK BUMI DAN BANGUNAN',.118,2.335)]):
        letters(txt,1.182,-.055,(1.793,1.652,1.371,1.139)[i],w,h,W,'arialnb.ttf')
    for z in (1.556,.986):
        panel('Lis',1.188,-.057,z,2.454,.035,W)
    # Tiny street vendor with a six-panel umbrella.
    x,y=2.76,-.283
    solid(x,y,.924,.679)
    block(x,y,.513,.894,.662,.909,'4284a1')
    label('Le Minerale',x,y-.348,.606,.798,.174,W)
    block(x,y,1,.973,.754,.089,'225469')
    drinks(x,y-.158,1.057)
    tube('Payung',(x,y,1),(x,y,2.45),.028,S,7)
    for i in range(8):
        a,b=i*pi/4,(i+1)*pi/4
        pts=[pos(x,y,2.43),pos(x+.927*cos(a),y+.927*sin(a),2.063),pos(x+.927*cos(b),y+.927*sin(b),2.063)]
        underside=[v-(pos(0,0,.017)-pos(0,0,0)) for v in pts]
        part('Payung',pts+underside,[(0,1,2),(3,5,4),(1,4,5,2)],'86c6d4' if i%2 else '36829d')
    ball(-2.537)
    lantern(2.156)
    wire(-p,p)


def renovation():
    p=parcel('renovasi-ganesa',841.94,851.02,entry=-2.937)
    building('juanda-vila-biru',.051,10.672,8.622,13.824,3.663,'c7c2b7','465366')
    roof(0,17.012,3.861,9.017,15.737,3.367,'535e6a')
    dark_glass(-.116,10.612,1.968,7.982,2.575,7,'645f57')
    # A lower, projecting blue hip, with a raised unfinished veranda below.
    roof(1.184,10.769,3.52,6.364,7.66,2.473,'3d5069')
    block(1.181,8.863,.356,6.197,3.54,.652,'aba798')
    solid(1.181,8.863,6.197,3.54)
    block(1.181,7.102,3.334,6.271,.221,.242,'dedacb')
    for u in (-1.649,3.993):
        block(u,7.33,1.936,.347,.31,2.919,W)
        block(u,7.33,3.084,.47,.42,.244,C)
        block(u,7.33,.891,.431,.413,.453,C)
    block(.684,7.262,.908,4.871,.262,.515,'c2bcab')
    block(.684,7.236,1.181,5.016,.327,.067,'83796c')
    for j in range(3):
        block(3.549,6.434+j*.251,.11+j*.163,1.008,.267,.223,'b7ac99')
    for i in range(13):
        block(2.705+.491*(i%3),5.368+(i%2)*.371,.098+.17*(i//3),.449,.354,.162,'dad5c8')
    for v in (9.677,11.516):
        tube('Bambu',(-4.426,v,0),(-2.344,v,3.853),.038,'95765d',5)
        tube('Bambu',(-2.344,v,0),(-4.426,v,3.853),.038,'95765d',5)
    strip('Tanah',-1.966,4.493,.362,6.091,.036,'a98f73')
    for x in (-1.206,3.813):
        v=3.746
        tube('Pinus',(x,v,.01),(x+.1,v,9.011),.223,'615447',9,r2=.133)
        leaves(x+.115,v,8.425,2.443,3.262)
        solid(x,v,.462,.462)
    sliding(-1.942,p-.087,.203,H,1.343,.237,.117)
    block(1.159,.206,.119,6.473,.244,.274,W)
    for x in (-2.043,1.247,p-.146):
        block(x,.206,.846,.342,.368,1.681,W)
    shade(-1.146,9.471)
    bed(2.628,3.747)
    wire(-p,p)


def depot():
    p=parcel('gudang-ganesa',851.02,859.25,entry=-2.184)
    building('juanda-gudang',0,16.367,7.976,15.214,7.008,'c4beb0')
    for x in row(0,7.959,45):
        block(x,16.306,6.332,.051,.163,1.426,'d7d4cb')
    block(.004,16.204,4.451,7.964,.344,1.807,'474443')
    for x in row(0,7.824,6):
        block(x,16.004,4.457,.099,.115,1.884,C)
    block(-1.139,16.011,1.668,5.362,.317,3.188,K)
    for v in row(1.668,2.94,16):
        block(-1.139,15.843,v,5.137,.038,.068,'383b3b')
    sloping_sheet(.242,11.988,3.976,7.526,4.44,.285,'b4b09d')
    for u in (-3.324,3.792):
        post(u,12.233,4.109,W,.092)
    block(.931,9.02,1.266,2.177,2.42,2.588,W)
    panes(.931,7.798,1.641,1.868,1.171,3,1,'705340')
    roof(.92,9,2.721,2.705,2.981,1.07,'b2593d')
    solid(.931,9.02,2.177,2.42)
    parked(2.698,4.112,'545c61',.048,4.381)
    # Mixed stone plinth, dark railing and weathered green sign board.
    block(1.765,.243,.291,4.62,.323,.588,'665d55')
    for j in range(2):
        for i,u in enumerate(row(1.765,4.593,10)):
            block(u,.068,.15+.282*j,.435,.059,.258,(M,'817367','8f8476','645c53')[(i+2*j)%4])
    sliding(-.512,p-.084,.244,'2f302d',1.368,.531,.091)
    for x in (-.539,1.728,3.919):
        block(x,.228,.989,.28,.429,2.013,'b2a99b')
        block(x,.228,2.038,.356,.461,.127,C)
    for x in (-.008,2.352):
        block(x,.33,2.801,.068,.078,2.819,S)
    block(1.172,.271,3.304,2.879,.178,1.209,'26796e')
    panel('Cetak',1.164,.167,3.286,1.847,.947,'b8b15a')
    letters('BANDUNG',1.167,.157,3.527,1.342,.164,'315d4e')
    graphic('Gunung',.136,[(.304,2.931),(.938,3.372),(1.283,3.108),(1.567,3.257),(2.038,2.931)],'677d49')
    shade(3.043,10.92)
    picnic(.788)
    ball(-.625)
    wire(-p,p)


def bank_mark(x,y,z,w,backing=True):
    coral='de6857'
    if backing:
        block(x,y,z,w,.222,w*.374,W)
    panel('Fasia',x,y-.114,z,w*.974,w*.342,coral,'Satin')
    y-=.128
    r=w*.108
    u=x-.306*w
    disc('Ombak',u,y,z+.019*w,r,r,W,44)
    disc('Bibir',u,y-.004,z+.019*w,.868*r,.868*r,coral,44)
    disc('Bulat',u,y-.01,z+.019*w,.8*r,.8*r,W,44)
    letters('S',u,y-.017,z+.015*w,r*.638,r*.887,coral,'segoeuib.ttf',resolution=4)
    for j in range(2):
        pts=[(u+q*r,y-.019,z+r*(-.836-.234*j-.133*sin(3.18*q))) for q in (i/8 for i in range(-8,9))]
        for p,b in zip(pts,pts[1:]):
            tube('Ombak',p,b,.061*r,W,6)
    letters('SeaBank',x+.126*w,y-.023,z-.004*w,.521*w,.103*w,W,'segoeuib.ttf',.012,resolution=5)


def seabank():
    p=parcel('seabank',859.25,870.27,'SeaBank Dago',entry=.577,depth=30)
    # The white wing and the gabled bank have independent setbacks.
    building('juanda-seabank',0,8.607,10.69,19.319,5.776,'f2f0e8')
    tiled_gable(-.921,8.419,5.732,8.904,19.501,2.511,'e6e1d4','864533','7c6352')
    graphic('Dakraam',8.374,[(-2.185,5.744),(.341,5.744),(.341,6.31),(-.921,7.173),(-2.185,6.31)],G)
    for s in (-1,1):
        tube('Lis gevel',(-.921,8.346,7.194),(-.921+s*1.297,8.346,6.303),.072,W,4)
    block(-.921,8.312,6.443,.073,.082,1.355,'847765')
    block(-.921,8.311,6.349,2.515,.081,.072,'847765')
    block(3.878,8.604,4.817,2.896,.664,3.718,W)
    panes(4.136,8.251,4.804,1.923,2.954,3,1,W)
    panes(-3.121,8.534,4.27,2.492,2.164,3,1,H)
    block(.358,8.263,4.905,6.145,.601,2.482,W)
    bank_mark(.334,7.782,4.907,6.402)
    sloping_sheet(.051,6.913,3.085,10.792,1.887,.182,'d8d8cf',.174)
    block(-3.634,8.424,1.509,3.276,.435,3.011,'697e7d')
    for x in row(-3.64,3.049,3):
        panel('Etalase',x,8.197,1.516,.966,2.807,'586e6b','Satin')
    dark_glass(.151,8.421,1.527,4.007,2.886,4,'989991')
    for v in (1.181,1.536):
        panel('Kaca buram',.156,8.342,v,3.992,.321,'697871','Satin')
    for x in (-.079,.391):
        block(x,8.289,1.216,.039,.079,.474,S)
    disc('Pintu',.161,8.297,2.187,.148,.148,'c14937')
    for x in (-1.981,2.31):
        block(x,8.302,1.486,.423,.684,2.984,'918d84')
    for z in row(1.452,2.879,25):
        block(3.873,8.451,z,2.586,.352,.111,'635f5c')
    block(.124,7.918,.08,4.008,.828,.168,'e6e0cb')
    parked(-3.001,5.627,'f6f4f0',-pi/2,4.262)
    bikes(3.597,6.436,4)
    # Silver gates on wheels flank the open driveway.
    for a,b in [(-p+.126,-1.777),(2.646,p-.111)]:
        sliding(a,b,.219,'918f85',1.279,.105,.128)
        for z in row(.755,1.059,5):
            block((a+b)/2,.174,z,b-a,.021,.019,'b1b2a6')
        for x in (a+.124,b-.124):
            tube('Roda',(x,.161,.123),(x,.256,.123),.101,K,8)
    for v in (.963,5.724):
        block(p-.141,v,1.055,.237,4.766,2.126,C)
    solid(p-.141,4.243,.24,8.354)
    post(4.747,.342,4.432,'868580',.086)
    for index,yaw in enumerate((-pi*.391,pi*.609)):
        with facing(4.416,-.598,0,yaw):
            bank_mark(0,0,4.021,2.59,backing=index==0)
            letters('Cabang Bandung',.571,-.158,3.675,.945,.069,W)
    shade(-4.556,10.121)
    bed(-3.462,1.838)
    for x in (-2.27,-1.669):
        block(x,-2.349,.246,.359,.49,.491,'72685b')
        solid(x,-2.349,.36,.49)
    wire(-p,p)
    post(-3.241,-.515,6.13,D,.073)
    ball(3.321)
    lantern(4.293)


def ganesa_corner():
    p=parcel('sudut-ganesa',870.27,880,entry=1.319,depth=36)
    building('juanda-sudut-ganesa',-.362,8.166,8.79,14.426,6.412,'ede6d8','9e5941')
    roof(-.301,15.023,6.564,9.146,15.97,2.572,'96523c')
    block(-.356,7.836,3.132,8.938,.896,.336,W)
    for x,w in [(-3.196,1.484),(-.77,.986),(1.392,1.051),(3.423,.519)]:
        panes(x,8.142,4.841,w,1.51 if w>.9 else .734,1,1,'654333')
        block(x,7.948,5.919,.103,.429,.831,'514133')
    for x in (-2.87,.383,2.063):
        panes(x,8.135,1.56,1.209,1.846,6,8,'d3d1bf')
    for x,z in [(1.48,3.701),(2.983,2.506)]:
        block(x,7.926,z,.754,.438,.527,'ddd8cc')
        disc('Kipas',x-.116,7.693,z,.211,.211,'746d60')
        for u in row(x-.116,.375,7):
            block(u,7.679,z,.013,.018,.367,C)
    # The low plinth and planting turn into the side street with a rounded corner.
    strip('Taman',-4.665,-.479,1.084,6.726,.031,'5d6f38')
    block(-2.179,.287,.537,3.488,.302,1.17,'454144')
    solid(-2.179,.287,3.489,.31)
    hedge(-2.179,.39,3.456,.586,1.099)
    graffiti(-2.188,.121,.574,2.946,.615,'9c9790')
    for i in range(7):
        t=(i+.5)*pi/14
        x,y=-3.871-.846*sin(t),1.133-.846*cos(t)
        with facing(x,y,0,-t):
            block(0,0,.531,.233,.317,1.186,'454144')
            block(0,0,1.403,.379,.528,.599,F)
        solid(x,y,.239,.317,-t)
    block(-4.709,10.331,.559,.291,18.432,1.158,'454144')
    solid(-4.709,10.331,.301,18.432)
    with facing(-4.616,10.218,0,pi/2):
        hedge(0,0,18.217,.603,1.133)
    for x,y,h in [(-3.948,2.074,7.457),(-2.993,4.468,8.335),(-1.998,3.336,5.439),(.041,6.782,6.486)]:
        tube('Cemara',(x,y,0),(x,y,h*.79),.114,'584733',8,r2=.039)
        for j in range(3):
            leaves(x,y,(.441+j*.203)*h,(.132-.031*j)*h,.257*h)
    sliding(-.369,2.97,.217,'664838',1.539,.086,.093)
    block(1.3,.156,.39,3.346,.096,.576,'63483c')
    for x in (-.461,3.053):
        block(x,.24,.823,.219,.309,1.731,'995237')
        block(x,.24,1.702,.303,.367,.105,C)
    block(3.949,.251,.577,1.771,.248,1.159,'433f3d')
    graffiti(3.994,.108,.59,1.777,.964,'9fcec4')
    block(3.887,3.286,1.154,1.793,5.475,2.307,'50817a')
    sloping_sheet(3.076,.473,2.262,3.416,5.664,.39,'31766a')
    solid(3.972,3.106,1.754,5.337)
    shade(-1.552,9.663)
    bed(-3.628,2.398)
    no_parking(-.378,-3.197,True)
    ball(.293)
    lantern(3.571)
    bed(4.206,1.21)
    post(4.444,-.557,6.08,D,.066)
    wire(-p,p)


def build_asta_side():
    # Increasing distance along the game road, i.e. right to left in the photos.
    asta()
    villas()
    parking_yard()
    vacant_shop()
    renovation()
    depot()
    seabank()
    ganesa_corner()
