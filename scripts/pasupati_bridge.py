"""Pasupati approach, corner garden and viaduct at Juanda–Dipati Ukur."""
from math import acos, ceil, cos, pi, sin, tau
from dago_kit import (A, B, C, D, F, G, H, K, L, M, N, R, S, T, W, block, box, disc, front,
                      graphic, label, leaves, letters, lots, panel, part, plant, pos, roof, row,
                      shade, solid, tree, tube)
from juanda_street import ball, bench, dark_glass, facing, plot, strip, walk, wall

# Chainage of the Juanda junction and the direction of incoming Dipati Ukur.
CROSS = 1531.586
DU_X, DU_Y = .563901685, -.825841928
STONE = '9a9992'
IRON = '383e40'
BLACK = '202329'
CREAM = 'f4ede0'
BLUE = '194989'
STEEL = '858583'


def rounded(x,y,z,w,h,r,c):
    pts=[]
    for i,(sx,sz) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
        for j in range(6):
            a=(i+j/5)*pi/2
            pts.append((x+sx*(w/2-r)+r*cos(a),z+sz*(h/2-r)+r*sin(a)))
    graphic('Sudut bulat',y,pts,c)


def coffee_billboard():
    # A version of the iced coffee panel drawn entirely in editable outlines.
    for w,h,y,c in [(8.75,4.861,-.213,'495156'),(8.55,4.659,-.228,'b7c0c2'),
                    (8.25,4.327,-.241,'49515a'),(8.039,4.091,-.26,'1265a6')]:
        rounded(0,y,4.644,w,h,.358,c)
    panel('Gradasi',0,-.27,3.474,8.01,1.731,'2888c5')
    for i,word in enumerate(['REFRESHING','ICE','COFFEE']):
        w=[2.945,1.008,2.127][i]
        letters(word,-3.811+w/2,-.294,6.067-.547*i,w,.481,'fffceb','arialnb.ttf',finish='Satin')
    for u in [-3.181,-1.928]:
        rounded(u,-.314,3.363,1.065,1.401,.074,BLUE if u<-3 else '118a8a')
        letters('CAFFINO',u,-.341,3.659,.939,.237,W,'arialnb.ttf')
        disc('Cangkir',u,-.344,2.986,.376,.287,'a66240',16)
        disc('Susu',u,-.354,3.066,.243,.173,'f3c78d',10)
    # Illustrated portrait and a translucent ice effect, without a photo texture.
    disc('Rambut',.137,-.354,4.669,1.327,1.827,'242431',28)
    disc('Leher',.572,-.366,3.692,.546,.774,'ce8469',18)
    graphic('Baju',-.383,[(-1.347,2.625),(-.892,3.064),(.277,3.745),(.821,3.627),
            (1.554,4.036),(1.974,3.56),(2.082,2.625)],'f7edf0')
    graphic('Kerah',-.395,[(-.146,3.524),(.476,3.255),(.946,3.846),(1.261,3.834),
            (.674,2.912)],'d1d5e5')
    face=[(-.694,5.194),(-.41,5.444),(-.17,5.674),(.345,5.083),(.778,4.87),
          (.658,4.378),(.114,3.953),(-.227,3.947),(-.618,4.347),(-.764,4.674)]
    graphic('Potret',-.411,face,'efb299')
    for u in [-.537,.058]:
        disc('Mata',u,-.427,4.901+u*.141,.098,.043,'463330',8)
        tube('Alis',(u-.138,-.43,5.006+u*.141),(u+.085,-.43,5.082+u*.141),.027,'664336',5)
    graphic('Senyum',-.433,[(-.486,4.376),(-.019,4.497),(-.154,4.288),(-.306,4.266)],'a63539')
    graphic('Senyum',-.444,[(-.454,4.379),(-.068,4.46),(-.164,4.367),(-.331,4.324)],W)
    disc('Anting',.706,-.47,4.533,.087,.087,'fff3c2')
    graphic('Kopi',-.503,[(1.524,2.627),(1.276,5.63),(3.786,5.63),(3.552,2.627)],'a95c3a')
    for i in range(9):
        u=1.652+.677*(i%3)+.076*sin(i*2)
        z=5.297+.215*(i//3)
        rounded(u,-.52-.01*i,z,.673,.545,.124,('df9d67','ce7751','f7b576','a85c39')[i%4])
    disc('Bibir gelas',2.535,-.613,5.953,1.284,.101,'f1c999')
    for s in [-1,1]:
        tube('Gelas',(2.532+s*1.26,-.625,5.958),(2.532+s*1.007,-.625,2.628),.021,'eed0b5',4)
    letters('DELIZIO',2.547,-.643,4.671,.952,.173,CREAM,'calibri.ttf')
    letters('CAFFINO',2.538,-.646,4.095,1.974,.689,W,'arialnb.ttf',finish='Satin')
    letters('PASTI RASA KOPINYA',2.54,-.648,3.428,1.69,.149,CREAM,'arialnb.ttf')


def banner(x,y,h,w,i,angle):
    # Two large orange/blue placards and smaller flyers on the planted island.
    with facing(x,y,0,angle):
        for u in [-w/2,w/2]:
            block(u,0,(h+.546)/2,.064,.083,h+.657,M)
        block(0,0,.427+h/2,w,.083,h,'df6f33' if i==0 else '344977')
        if i==0:
            for j,words in enumerate([('PANGAN','MURAH'),('KERJA','GAMPANG'),('SEHAT','MUDAH')]):
                u=(j-1)*w*.308
                for k,t in enumerate(words):
                    label(t,u,-.07,h-.167*k,w*.266,.131,CREAM,'arialnb.ttf')
            disc('Jas',-.086,-.072,1.029,.818,.618,CREAM)
            disc('Potret',-.056,-.089,1.691,.454,.615,'b57757')
            rounded(-.049,-.108,2.151,.953,.418,.067,K)
            for u in [-.231,.124]:
                disc('Kacamata',u,-.129,1.758,.161,.12,BLACK,12)
                disc('Kacamata',u,-.145,1.758,.13,.083,'b38a6a',12)
            panel('Nama',0,-.203,.79,w*.903,.509,CREAM)
            panel('Nomor',-.694,-.222,.79,.396,.48,A)
            label('2',-.688,-.249,.789,.217,.35,BLACK)
            label('DR. H. HARU',.186,-.236,.837,w*.573,.162,BLACK,'arialnb.ttf')
            label('SUANDHARU',.182,-.232,.664,w*.532,.104,N)
        else:
            panel('Kertas',0,-.061,2.661,w*.932,2.751,'cacfe4')
            panel('Judul',0,-.079,h+.121,w*.913,.316,'ba544d')
            label('SURAT SUARA PEMILIHAN UMUM',0,-.101,h+.115,w*.805,.142,W,'arialnb.ttf')
            for j,t in enumerate(['BANDUNG & CIMAHI','PARTAI NASDEM','NAMA CALON LAIN',
                                  'NAMA CALON LAIN','3   BOYKE LUTHFIANA','WARNA BIRU!']):
                z=h-.317-j*.331
                block(0,-.096,z-.152,w*.891,.017,.023,N)
                label(t,0,-.12,z,w*(.758 if j in [1,4] else .621),.183 if j not in [2,3] else .108,N,'arialnb.ttf')
            disc('Jas',.578,-.131,1.073,.552,.637,'29304a')
            disc('Potret',.586,-.14,1.697,.258,.346,'aa7663')
            panel('Kertas',-.464,-.13,1.148,.61,.772,'e6e7db')
            panel('Kertas',-.464,-.147,1.276,.544,.283,R)
            label('DPRD   JAWA BARAT',0,-.165,.555,w*.878,.185,'fac36b', 'arialnb.ttf')
    # The supports follow the diagonal on the island, leaving the kerb clear.
    for u in [-w*.33,0,w*.33]:
        solid(x+cos(angle)*u,y+sin(angle)*u,.749,.731)


def bca_corner():
    # Radius tangent to the two roads, including the 6.4 m half-width on DU.
    theta=acos(-DU_X)
    r=12.468
    corner=CROSS-(6.4+DU_X*9.5)/(-DU_Y)
    start=corner-r*(1+DU_X)/(-DU_Y)
    cy=r-4.2
    def arc(t,radius=r):
        return start+sin(t)*radius,cy-cos(t)*radius
    curve=[arc(theta*i/32) for i in range(33)]
    plot('taman-pasupati',1488.457,corner,depth=21,pavement=False)
    # The same vertices lower the sidewalk and cut the two straight curb meshes.
    lots[-1]['turn']=[[round(x,4),round(y,4)] for x,y in curve+[(corner,-4.2)]]
    walk(1488.457,start)
    # The working signal mast itself is drawn by cityTrafficSignals.
    solid(start-1.7,9.82-front,.16,.16)
    for t in [-.098,0,.098]:
        strip('Pemandu',1488.457,start,-1.075+t,.09,.023,'dbaf5f')
    strip('Taman',1488.457,start,0,cy,.013,'968d77')
    for i,(a,b) in enumerate(zip(curve,curve[1:])):
        t,u=theta*i/32,theta*(i+1)/32
        tube('Kanstin',(*a,-.045),(*b,-.045),.107,D if i%2 else W,6)
        part('Aspal',[pos(*p,-.066) for p in [a,(corner+.16,-4.301),b]],[(0,1,2)],'545456')
        for ri,ro,z,c in [(.002,r-4.211,.024,'716953'),(r-4.211,r-1.59,.014,'a49d92'),
                          (r-1.59,r-.23,.136,'67783c'),(r-.23,r,.011,'9e9788')]:
            pts=[pos(*arc(v,d),z) for v,d in [(t,ri),(t,ro),(u,ro),(u,ri)]]
            part('Pelataran taman',pts,[(0,1,2,3)],c)
        for v in [r-1.59,r-.23]:
            tube('Lis taman',(*arc(t,v),.096),(*arc(u,v),.096),.076,'837f6b',5)
        if i not in range(9,13):
            tube('Jalur pemandu',(*arc(t,r-3.16),.026),(*arc(u,r-3.16),.026),.121,'d8ab62',4)
        if i%3!=0:
            px,py=arc(t,r-.933)
            leaves(px,py,.383,.746,.37)
        if i%3==0:
            plant(*arc(t,r-.99),.696,.081,False)
    # Close the pocket at the far end of the arc against the cross street.
    qx,qy=curve[-1]
    for i in range(14):
        y=qy+i
        xa=qx+i*DU_X/DU_Y
        xb=xa+DU_X/DU_Y
        tube('Kanstin',(xa,y,-.042),(xb,y+1,-.042),.101,W if i%2==0 else D,6)
        pts=[pos(u,v,.014) for u,v in [(1488.457,y),(xa,y),(xb,y+1),(1488.457,y+1)]]
        part('Jalur timur',pts,[(0,1,2,3)],'9d978b')
        tube('Jalur pemandu',(xa-3.769,y,.023),(xb-3.769,y+1,.023),.091,'d9a957',4)
    part('Halaman',[pos(u,v,.012) for u,v in [(1488.457,cy),(start,cy),(qx,qy),(1488.457,qy)]],
         [(0,1,2,3)],'6a6e4c')
    wall(1488.457,1492.97,.314)
    for u in row(1490.807,4.495,7):
        leaves(u,.398,1.417,.674,.679)
    # Ad panel faces southwest, backed by a ventilation grille.
    bx,by=arc(1.016,5.17)
    with facing(bx,by,0,1.016):
        box('Caisson',0,0,4.659,8.416,.429,4.567,IRON)
        for i in range(25):
            block(0,.24,2.534+i*.178,8.248,.103,.069,'788180')
        for u in row(0,8.282,5):
            block(u,.342,4.67,.111,.11,4.456,D)
        for s in [-1,1]:
            box('Béquille',s*1.645,0,1.449,.244,.446,2.31,'b8b8af',lean=(s*1.427,0))
        graphic('Socle',-.156,[(-.956,.271),(.956,.271),(2.276,2.386),(-2.276,2.386)],'636b70')
        block(0,0,.325,2.194,1.116,.662,'6a726f')
        coffee_billboard()
    solid(bx,by,2.162,2.23)
    # Wrought iron leaves on the low stone bed at the foot of the billboard.
    for i in range(20):
        a=i*theta/20
        b=(i+1)*theta/20
        p,q=arc(a,7.872),arc(b,7.872)
        for z in [.201,.965]:
            tube('Pagar tanaman',(*p,z),(*q,z),.038,BLACK,5)
        tube('Tiang',(*p,.172),(*p,1.046),.043,K,6)
        tube('Silang',(*p,.231),(*q,.962),.018,BLACK,4)
        tube('Silang',(*q,.231),(*p,.962),.018,BLACK,4)
        if i%2==0:
            plant(*arc(a,7.554),1.245,.077,False)
            solid(*arc(a,7.679),1.161,1.261)
    # Billboard cluster by the left turn and the .bdg mark in the pocket park.
    banner(1502.75,12.843,2.869,2.141,0,1.756)
    banner(1501.906,15.567,3.741,2.591,1,2.097)
    for i,t in enumerate('.bdg'):
        with facing(1494.861-.677*i,14.482+1.011*i,.042,2.168):
            block(0,0,1.354,1.133,.322,2.743,'cb682f')
            label(t,0,-.189,1.671,.62,.991 if i else .581,CREAM)
            for z in [.234,.458,.689]:
                block(0,-.166,z,1.124,.081,.102,N)
    solid(1493.889,15.971,2.689,4.096)
    for x,y,h in [(1490.063,4.89,10.7),(1490.474,11.094,13.539),(1490.261,22.483,14.237),
                  (1497.345,13.76,11.119),(1495.531,22.63,11.547)]:
        tree(x,y,h)
        leaves(x,y,h*.663,3.641,2.842)
    bench(1491.045,-2.452)
    ball(1489.507)
    tube('Tiang',(1493.706,-.136,0),(1493.706,-.136,6.984),.091,D,7)
    solid(1493.706,-.136,.182,.182)
    # Angled zebra leading to the pedestrian refuge beneath the flyover.
    with facing(*arc(1.136,r+3.241),-.049,1.136-pi/2,flat=True):
        for u in row(0,6.448,9):
            block(u,0,0,.347,.009,2.73,CREAM)
    # A central luminaire stands on the black and white median.
    tube('Menara lampu',(1508.431,-front,0),(1508.431,-front,14.72),.153,STEEL,8,r2=.072)
    tube('Ring',(1508.431,-front,14.686),(1508.431,-front,14.836),.74,D,8)
    for i in range(8):
        u=1508.431+.67*cos(i*pi/4)
        v=-front+.67*sin(i*pi/4)
        block(u,v,14.864,.32,.32,.192,D)
        block(u,v,14.714,.241,.227,.063,'fff6da')


def parapet_tile(i):
    # Bandung's repeating wave and wayang reliefs on the northern fascia.
    motif='6e8183'
    block(0,0,8.548,2.337,.124,1.302,'d2d6ce' if i%2 else 'c9d1d0')
    for j in range(3):
        wave=[]
        for k in range(23):
            h=8.044+.034*cos(k*4*pi/11)+j*.118
            wave.extend([pos(-1.166+k*2.332/22,-.081,h+t) for t in [0,.044]])
        part('Gelombang',wave,[(k,k+2,k+3,k+1) for k in range(0,44,2)],motif)
    if i%13==0:
        block(0,-.079,8.79,.887,.049,.696,'ecbd45')
        for j in range(3):
            x=-.303+j*.274
            graphic('PU',-.114,[(x,9.056),(x+.205,9.056),(x+.205,8.706),(x,8.512)],BLUE)
        return
    if i%3==1:
        disc('Surya',0,-.084,8.823,.186,.186,motif,10)
        for j in range(8):
            a=j*pi/4
            def pt(b,r):
                return r*cos(b),8.823+r*sin(b)
            graphic('Kembang',-.085,[pt(a,.196),pt(a+.246,.306),pt(a,.393),pt(a-.246,.306)],motif)
    else:
        for j,x in enumerate([-.581,0,.581]):
            s=-1 if (i+j)%2 else 1
            graphic('Wayang',-.085,[(x+s*a,8.464+b) for a,b in [
                    (-.135,0),(-.16,.144),(-.088,.236),(-.132,.357),(-.22,.361),
                    (-.229,.413),(-.097,.458),(-.141,.524),(-.071,.594),(.024,.702),
                    (.101,.668),(.067,.585),(.17,.544),(.083,.481),(.124,.439),
                    (.231,.342),(.134,.337),(.074,.232),(.153,.128),(.147,0)]],motif)


def pier(d):
    y=d-front
    # Two splayed shafts carry a transverse cap and separate bearings.
    for sign in [-1,1]:
        x=CROSS+sign*4.242
        block(x,y,.247,2.583,2.534,.821,'575b5c')
        solid(x,y,2.583,2.534)
        block(x,y,2.341,1.964,2.024,3.936,'8d9290')
        for side in [-1,1]:
            block(x+side*.945,y,2.424,.193,2.151,3.738,'797e7c')
            box('Pilar bercabang',x+side*1.035,y,4.741,1.067,2.086,2.221,
                '999d98',lean=(side*1.207,0))
            box('Lis pilar',x+side*1.414,y,4.736,.139,2.188,2.212,
                '6a7171',lean=(side*1.233,0))
        block(x,y,3.501,2.108,2.135,.317,'717779')
        for s in [-1,1]:
            with facing(x+s*1.11,y,2.975,s*pi/2):
                block(0,0,0,.681,.043,.691,'f9f3db')
                block(0,-.038,.145,.618,.025,.174,R)
                letters('PU',0,-.065,-.131,.439,.217,BLUE)
    block(CROSS,y,6.023,14.688,2.291,.801,'8d9091')
    for u in row(CROSS,14.154,6):
        block(u,y,6.553,1.624,1.098,.274,IRON)


def underpass_ads():
    # The two illustrated boards flanking the passage face arriving traffic.
    for i,across in enumerate([-16.91,24.524]):
        x=CROSS-5.884
        y=across-front
        with facing(x,y,0,-pi/2+.21*(-1 if i else 1)):
            block(0,0,3.47,6.554,.296,3.591,BLACK)
            rounded(0,-.166,3.46,6.471,3.489,.136,'d1d3d0')
            rounded(0,-.194,3.46,6.283,3.312,.125,'e88a63' if i==0 else '3b264d')
            if i==0:
                for j,t in enumerate(['SPACE','AVAILABLE']):
                    letters(t,-.814,-.215,4.301-j*.689,3.843,.526,CREAM,'arialnb.ttf')
                block(-.169,-.222,3.112,5.345,.038,.032,CREAM)
                label('BANDUNG    •    DAGO',-.807,-.249,2.673,3.947,.274,W)
                for j in range(3):
                    disc('Titik',1.992+.338*j,-.245,4.526,.123,.123,CREAM,8)
            else:
                for j in range(10):
                    box('Cahaya',-2.788+j*.623,-.223,3.463,.146,.029,3.129,
                        ('bc3346','a04348','871f50')[j%3],lean=(-.472,0))
                disc('Panggung',0,-.253,3.462,1.346,1.346,'361f3d')
                label('HSS',0,-.281,3.752,2.355,.688,CREAM,'arialbi.ttf')
                label('BANDUNG',0,-.28,3.058,2.271,.305,'f9b45c')
        block(x+.096,y,1.012,.236,1.465,2.033,IRON)
        solid(x+.096,y,.281,1.464)


def refuge(d):
    """The inner piers sit on round-ended, striped traffic islands."""
    y=d-front
    r=2.231
    half=4.856
    ring=[]
    for s in [-1,1]:
        for i in range(13):
            a=i*pi/12
            ring.append((CROSS-s*(half+r*sin(a)),y+s*r*cos(a)))
        for i in range(1,17):
            ring.append((CROSS+s*half*(2*i/17-1),y-s*r))
    for i,(p,q) in enumerate(zip(ring,ring[1:]+ring[:1])):
        tube('Kanstin pulau',(*p,-.009),(*q,-.009),.103,K if i%2 else H,6)
        part('Suaka',[pos(CROSS,y,.072),pos(*p,.072),pos(*q,.072)],[(0,1,2)],'918977')
    for s in [-1,1]:
        block(CROSS,y+s*1.602,.127,7.223,.793,.183,'656b48')
        for i,u in enumerate(row(CROSS,7.094,8)):
            leaves(u,y+s*1.629,.472,.564,.497+.069*cos(i))
    for i,u in enumerate(row(CROSS,4.435,6)):
        plant(u,y,.724+.158*cos(i),.075,False)


def shade_tree(x,d,h):
    """Wide roadside angsana with separate, linked leaf sprays."""
    y=d-front
    solid(x,y,.48,.48)
    tube('Batang',(x,y,-.16),(x+.178,y,.669*h),.255,M,7,r2=.135)
    for j in range(4):
        a=2.394*j+x
        fork=(x+.233*h*cos(a),y+.233*h*sin(a),h*(.651+.051*cos(3*a)))
        tube('Cabang',(x+.11,y,h*.36),fork,.128,'675443',5,r2=.061)
    leaves(x+.12,y,h*.721,h*.394,h*.343)
    leaves(x+.183*h*cos(x),y+.183*h*sin(x),h*.583,h*.276,h*.213)


def backdrop():
    # South of the limit of the playable road, the tree line and roofscape
    # continue the view through the span. No extra driveable streets or POIs.
    for i,x in enumerate([1478.81,1486.07,1493.48,1499.88,1506.02,1511.53,1518.03]):
        d=-13.94+.73*cos(i)
        tree(x,d-front,11.612+1.66*sin(i))
        if i%2==0:
            leaves(x,d-front,3.47,1.672,1.81)
    for s in [-1,1]:
        for i,x in enumerate([1544.91,1554.66,1564.48,1574.36]):
            d=s*11.97-.086*(x-CROSS)
            shade_tree(x+.476*s,d,10.937+1.78*sin(i*3.72+s))
            block(x,d-front,.045,3.166,1.159,.202,'685c4d')
            for dx in [-.979,0,.979]:
                leaves(x+dx,d-front,.421,.676,.361)
        for i,x in enumerate([1515.85,1545.721,1554.92,1560.26,1571.9]):
            d=s*(34.147+3.26*cos(i*2.78))
            if s==1 and x<1520:
                continue  # Dipati Ukur descends diagonally here.
            shade_tree(x,d,12.892+1.93*cos(x))
        for d in [44.982,53.628,62.321,71.774]:
            shade_tree(1547.248+2.28*sin(d),d*s,12.5+2.15*cos(d))
    with facing(1584.578,-4.569-front,0,-pi/2-.086):
        for i in range(7):
            block(0,2.5+5*i,-.146,18.866,5,.138,'48484b')
            for s in [-1,1]:
                block(s*9.296,2.5+5*i,-.068,.136,5,.012,H)
                block(s*11.457,2.5+5*i,-.091,4.034,5,.161,'918f84')
            block(0,2.5+5*i,-.068,.151,5,.012,'d9ad45')
    # A pale hotel with a high slate roof and small dormers visible above the deck.
    with facing(1623.86,-front-3.83,0,-pi/2):
        block(0,9.715,11.105,25.3,19.43,22.713,'e4e0d1')
        for i in range(6):
            h=2.127+3.489*i
            for u in row(0,23.97,9):
                block(u,-.055,h,1.519,.129,2.069,'425463')
                block(u,-.157,h+.26,1.544,.117,.072,S)
            block(0,-.236,h+1.472,25.578,.627,.217,C)
        block(0,-.204,22.376,26.198,.888,.332,W)
        roof(0,9.451,22.644,26.412,20.101,5.225,'434e60')
        for u in row(0,16.284,5):
            block(u,2.141,23.504,1.792,3.629,1.742,CREAM)
            block(u,.235,23.441,1.198,.204,1.403,'475063')
            roof(u,2.061,24.445,2.122,4.232,.864,'535863')
    for s in [-1,1]:
        for i,x in enumerate([1589.51,1604.13,1617.88]):
            d=s*(23+i*2)-6
            with facing(x,d-front,0,(s-1)*pi/2):
                block(0,0,4.111,13.651,13.178,8.65,'c7c1b3')
                roof(0,0,8.539,14.335,14.021,3.098,('8b543c','65514c','774a36')[i])
                for z in [1.687,5.926]:
                    dark_glass(0,-6.623,z,10.811,2.341,7)
            for u in [-3.58,3.58]:
                v=s*(10.956+1.837*cos(x+u))-6
                h=10.274+1.718*sin(x+u)
                tube('Trunk',(x+u,v-front,-.147),(x+u,v-front,h*.73),.237,M,6,r2=.091)
                leaves(x+u,v-front,h*.68,4.982,4.488)
    for i,d in enumerate(row(-6,118,17)):
        leaves(1611.81+7*cos(i),d-front,5.947,6.953,6.771+2*sin(i))


def viaduct():
    # Transverse to Juanda. Only the supports occupy the ground-level collision map.
    plot('pasupati-pier',CROSS-8.4,CROSS+8.4,depth=156,pavement=False)
    lots[-1]['offset']=-78-front
    for d in [-66.85,-41.54,-16.91,24.524,45.77,66.971]:
        pier(d)
    # Cut the long girders into sections: the city's elevation is sampled per vertex.
    for i,v in enumerate(row(-front,156,12)):
        box('Pelat beton',CROSS,v,7.851,16.824,13,.612,'919595')
        box('Perkerasan',CROSS,v,8.182,16.248,13,.108,'45464a')
        for u in row(CROSS,14.154,6):
            block(u,v,7.119,1.417,13,.898,'555758')
            block(u,v,6.703,1.953,13,.216,'47494b')
            for s in [-1,1]:
                box('Haunch',u+s*.878,v,7.424,.332,13,.312,IRON,lean=(s*.303,0))
        block(CROSS,v+6.261,7.029,14.986,.401,.794,'616363')
        block(CROSS,v,8.527,.348,13,.612,'8a8e8c')
        for s in [-1,1]:
            u=CROSS+s*8.151
            block(u,v,8.683,.413,13,.998,'aeb5af')
            block(u,v,8.244,.582,13,.334,'878f8c')
            block(u,v,9.201,.459,13,.135,'9eaba7')
            block(u,v,9.41,.115,13,.109,'bb4b35')
            for t in row(v,13,7):
                block(u,t,9.28,.138,.084,.286,'ffc956')
            block(CROSS+s*7.49,v,8.246,.133,13,.011,'efdcac')
            for t in [v-3.25,v+3.25]:
                block(CROSS+s*3.876,t,8.247,.127,3.557,.019,CREAM)
        if i%2==0:
            tube('PJU',(CROSS,v,8.35),(CROSS,v,15.38),.105,STEEL,7,r2=.067)
            for s in [-1,1]:
                tube('Lengan lampu',(CROSS,v,15.269),(CROSS+s*1.729,v,16.327),.042,S,6)
                block(CROSS+s*1.815,v,16.334,.596,.267,.1,IRON)
                block(CROSS+s*1.845,v,16.278,.491,.24,.038,'fff5cb')
    for i,y in enumerate(row(-front,94.24,40)):
        with facing(CROSS-8.452,y,0,-pi/2):
            parapet_tile(i)
    # Depth under the bridge, two expansion joints and the central clearance sign.
    for d in [-16.91,24.524]:
        block(CROSS,d-front,8.239,16.49,.111,.037,BLACK)
        for side in [-1,1]:
            block(CROSS+side*8.309,d-front,8.603,.597,.109,1.372,IRON)
    with facing(CROSS-7.571,-front,0,-pi/2):
        block(0,0,7.077,2.145,.079,.706,CREAM)
        label('6,0 m',0,-.079,7.046,1.297,.393,K)
    underpass_ads()
    refuge(-16.91)
    refuge(24.524)
    backdrop()
