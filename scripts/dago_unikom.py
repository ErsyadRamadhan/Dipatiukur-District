"""Kiosk, shuttles, Indomaret Fresh and UNIKOM Pascasarjana, Juanda 168–162.

Each frontage is drawn from the street, with X increasing to the viewer's right.
Cars are placed by the game and the assembled .blend from the same layout.
"""
from math import cos, pi, sin, tau
from dago_kit import (A, C, D, F, G, H, K, M, N, R, S, W, artwork, block,
                      box, disc, graphic, label, lantern, letters, panel, panes,
                      part, pos, row, shade, solid, tube)
from dago_frontage import (drinks, frontage, no_parking, post,
                           sloping_sheet, wire)
from juanda_street import (bikes, building, cone, dark_glass, facing, oriented_site, parked,
                           parking, scooter, strip)

from kamdag_layout import GATE_AT, PASCA_AXIS

ORANGE='e87932'
BLUE='14569d'
GOLD='e8b640'
TEAL='067d89'
NAVY='163967'
CREAM='ede9dd'
BRICK='923f36'


def kiosk():
    # Recessed wooden display under the lean-to to the left of the ticket windows.
    x=-8.133
    building('juanda-kios',x,.977,4.31,2.926,2.48,'665043')
    block(x,.873,.615,4.294,.245,1.143,'615951')
    block(x,.719,1.386,4.279,.159,.264,'99968a')
    sloping_sheet(x,-.084,2.184,4.632,2.959,.428,'645f55',.114)
    for u in (-10.182,-8.818,-6.108):
        block(u,.127,1.145,.081,.094,2.265,'855940')
        tube('Siku',(u,.15,1.746),(u,.76,2.237),.043,'8e6142',4)
    for z in (1.02,1.932):
        block(x,.661,z,4.121,.464,.071,'70462e')
    # Stagger loose strings of snacks and coffee packets across the counter.
    for i,u in enumerate(row(-7.518,2.832,18)):
        for j in range(2+i%3):
            colour=('af3725','d0a242','888664','eec97c','af3429','558389')[i%6]
            z=1.823-j*.184
            block(u,.427,z,.131,.052,.169,colour)
            panel('Etiket',u,.397,z+.024,.109,.037,'eee1c3')
            panel('Segel',u,.397,z-.064,.128,.011,'64382d')
    drinks(-9.372,.521,1.062,10)
    drinks(-9.527,.514,1.979,7)
    block(-9.248,.182,.533,1.38,.788,.989,'be553b')
    block(-9.248,.182,1.048,1.429,.822,.076,'c2a98a')
    drinks(-9.325,-.052,1.094,9)
    for x,y in [(-10.101,-.495),(-9.767,-.799),(-9.356,-.696),(-8.997,-.589)]:
        block(x,y,.179,.35,.349,.328,'827f79')
        tube('Ember',(x,y,.331),(x,y,.665),.119,D,9,r2=.183)
        for j in range(8):
            u,v=x+.179*cos(j*2.4),y+.151*sin(j*2.4)
            h=.981+.113*sin(j*4+x)
            tube('Tangkai',(x,y,.485),(u,v,h),.012,F,4)
            tube('Bunga',(u,v,h-.059),(u,v,h+.031),.024,(W,'d65f79',A,'de3844')[j%4],6,r2=.063)
    solid(-9.54,-.083,1.724,1.621)
    block(-7.188,.111,.456,2.371,.675,.085,'694631')
    for x in (-8.23,-6.154):
        block(x,.111,.227,.125,.571,.434,'443c34')
    solid(-7.188,.111,2.371,.675)
    tube('Tempat sampah',(-8.489,-.634,.01),(-8.489,-.634,.732),.209,'417056',10,r2=.308)
    tube('Tutup',(-8.489,-.634,.732),(-8.489,-.634,.805),.322,'36654b',10)
    solid(-8.489,-.634,.526,.526)
    block(-4.686,-.19,.408,2.543,.795,.796,'6ab6c3')
    block(-4.686,-.19,.854,2.604,.837,.076,W)
    letters('PUCUK TEHNYA',-4.689,-.597,.524,1.584,.132,W)
    letters('ASLI SEGARNYA',-4.689,-.597,.313,1.517,.151,'af2331')
    drinks(-4.318,-.411,.894)
    tube('Panci',(-5.593,-.204,.897),(-5.593,-.204,1.142),.181,S,14)
    tube('Tutup',(-5.593,-.204,1.143),(-5.593,-.204,1.218),.191,H,14,r2=.043)
    solid(-4.686,-.19,2.543,.795)
    scooter(-3.861,-2.636,1.388,2)
    solid(-3.861,-2.636,.533,1.71,1.388)
    shade(-7.061,10.784)


def shuttle(x,y,z,w,h):
    """White minibus printed on the tinted windows."""
    graphic('Travel',y,[(x+a*w,z+b*h) for a,b in [(-.5,-.33),(-.47,.039),(-.338,.19),
            (-.24,.457),(-.133,.5),(.416,.5),(.479,.403),(.5,-.31)]],W)
    for i,u in enumerate(row(x+.188*w,.501*w,3)):
        panel('Kaca',u,y-.006,z+.177*h,.153*w,.381*h,N)
    graphic('Depan',y-.007,[(x-.328*w,z+.138*h),(x-.217*w,z+.39*h),
                             (x-.088*w,z+.39*h),(x-.088*w,z+.073*h)],G)
    panel('Bemper',x-.361*w,y-.011,z-.183*h,.208*w,.072*h,K)
    for u in (-.241,.298):
        disc('Ban',x+u*w,y-.014,z-.301*h,.165*h,.165*h,K,12)
        disc('Velg',x+u*w,y-.019,z-.301*h,.079*h,.079*h,S,10)


def travel():
    frontage('trans',35,64,'WB Trans',depth=24,entry=-2.02)
    # Keep the stop at its original station. Extend the open shuttle parking
    # so Fresh and Juanda 162 share a boundary and an uninterrupted pavement.
    with oriented_site(-4,0,0):
        travel_office()
    parking(10.44,5.78,3,pitch=2.495)
    parked(9.956,5.587,'e5e4d9',.033,4.41)
    for x in (7.059,13.951):
        for y in (3.37,8.253):
            post(x,y,3.277,D,.065)
    sloping_sheet(10.51,3.092,3.18,7.439,5.731,.358,'787c7c',.431)
    wire(6.46,14.5,-2.492,5.691)


def travel_office():
    kiosk()
    building('juanda-wb-trans',-.405,.624,10.954,8.976,3.202,'89a051')
    building('juanda-travel-belakang',-2.251,10.153,15.252,11.921,5.603,'89857d')
    dark_glass(-.381,.555,1.571,10.567,2.473,10,BRICK)
    block(-4.538,.349,1.554,2.584,.277,2.811,'8aa456')
    for x in (-5.806,-3.315):
        block(x,.029,1.491,.238,.405,3.021,'a3b560')
    block(-4.517,.081,2.949,2.754,.644,.364,'93a950')
    block(-4.546,-.076,1.854,2.274,.078,1.735,'1f4d71')
    panel('Promo',-4.546,-.12,1.839,2.248,1.363,'90b9c4')
    label('Promo Akhir Tahun',-4.551,-.134,2.491,1.883,.149,W)
    label('Bandung – Subang',-4.554,-.136,2.216,1.314,.108,N)
    letters('TURUN HARGA!!',-4.546,-.14,1.942,1.933,.202,'174674','arialbd.ttf',shear=.103)
    shuttle(-4.131,-.146,1.434,1.158,.498)
    for x in (-2.369,.397,3.163):
        disc('Rute',x+.525,.407,1.459,.486,.457,ORANGE,24)
        panel('Garis',x,.392,1.226,2.182,.099,ORANGE)
        panel('Kaca bawah',x,.391,.69,2.19,.568,'193451')
        label('WB Trans',x-.131,.373,1.812,1.369,.207,ORANGE)
        shuttle(x-.12,.352,.947,1.239,.564)
    for x in row(.781,8.374,9):
        block(x,.271,1.531,.062,.169,2.509,'9f473d')
    sloping_sheet(-.32,-.48,2.946,11.329,1.927,.243,'47423d')
    block(.929,-.473,2.833,8.941,.188,.223,BRICK)
    block(-1.064,-.085,.481,2.931,.676,.132,'654735')
    for x in (-2.25,-.014):
        block(x,-.085,.247,.146,.567,.482,D)
    solid(-1.064,-.085,2.931,.676)
    # Shallow black ticker below the new white/orange transfer board.
    block(3.008,-.44,3.791,4.062,.16,1.394,W)
    panel('Rute',3.008,-.53,3.253,4.025,.251,ORANGE)
    letters('WB Trans',1.984,-.55,4.137,1.709,.314,N,'arialbd.ttf',shear=.12)
    letters('PINDAH KE SINI',3.871,-.55,4.145,1.882,.253,ORANGE)
    for i,txt in enumerate(['BANDUNG | SUBANG | KALIJATI','KARAWANG | CIKARANG']):
        label(txt,2.376,-.548,3.779-i*.219,2.373,.119,N)
    disc('Arah',4.339,-.554,3.597,.357,.351,N)
    graphic('Masuk',-.57,[(4.268,3.809),(4.416,3.809),(4.416,3.576),(4.535,3.576),
                        (4.337,3.373),(4.145,3.576),(4.268,3.576)],W)
    block(3.007,-.447,2.973,4.065,.186,.327,'241f23')
    letters('WB TRANS   •   BANDUNG   SUBANG',3.028,-.556,2.984,3.741,.136,'f87443')
    building('juanda-mr-trans',7.836,8.279,4.958,6.124,3.497,W)
    panes(7.818,8.255,1.55,4.384,2.602,3,1,W)
    block(7.852,8.012,3.389,4.977,.491,.991,W)
    label('MS    MR Trans',7.811,7.746,3.384,3.929,.408,BLUE)
    parked(7.849,4.826,'989b9e',.042,4.321)
    for x in (5.544,9.692):
        post(x,.294,4.716,D,.061)
    block(7.621,.289,3.823,4.294,.186,1.879,W)
    block(7.621,.28,2.545,3.714,.169,.816,'53819f')
    letters('MR',6.618,.173,4.247,1.291,.604,ORANGE,'arialbd.ttf',shear=.196)
    letters('Trans',8.357,.173,4.203,1.982,.555,'5498b0','arialbd.ttf',shear=.196)
    letters('MS',6.823,.173,3.495,1.402,.572,N,'arialbd.ttf',shear=.196)
    letters('Trans',8.359,.173,3.466,1.654,.456,S,'arialbd.ttf',shear=.196)
    for i,t in enumerate(['SUBANG    •    KALIJATI    •    PAGADEN','KARAWANG    •    CIKARANG']):
        label(t,7.617,.176,2.716-i*.326,3.227,.179,'f7dc87')
    for x in (5.165,10.282):
        block(x,7.446,.59,.196,14.769,1.251,C)
        solid(x,7.446,.202,14.769)
    with facing(10.282,4.121,0,-pi/2):
        for x in row(0,7.917,38):
            block(x,0,1.61,.072,.086,.872,'9f4837')
        block(0,0,1.741,7.917,.096,.074,'913c2d')
    shade(-.435,10.836)
    lantern(-1.671)
    post(4.353,-2.482,6.034,S,.083)
    no_parking(3.63,-3.662)
    wire(-10.462,10.5,-2.492,5.691)


def stripes(x,y,z,w,h):
    for i,c in enumerate(['f7c132','2864a6','c23639']):
        panel('Pita',x,y,z+(i-1)*h/3,w,h/3-.012,c)


def fresh_mark(x,y,z,w):
    """Rounded, bowed brand lozenge above the italic green wordmark."""
    for i,(c,k) in enumerate([(W,1),('b92d38',.947),(W,.883)]):
        path=[]
        for j in range(40):
            a=j*tau/40
            u=.5*(abs(cos(a))**.41)*(1 if cos(a)>=0 else -1)
            v=.155*(abs(sin(a))**.59)*(1 if sin(a)>=0 else -1)
            path.append((x+w*u*k,z+w*(v*k+.069)))
        graphic('Indomaret',y-i*.005,path,c)
    letters('Indomaret',x,y-.022,z+.068*w,.805*w,.139*w,'205298','BRUSHSCI.TTF',.01,resolution=4)
    for i,c in enumerate([W,'348155']):
        letters('Fresh',x+.089*w,y-.034-i*.009,z-.137*w,w*(.628-i*.057),w*(.186-.033*i),
                c,'arialbi.ttf',.007,resolution=4)
    letters('24',x+.436*w,y-.035,z-.127*w,.097*w,.071*w,N,'arialbi.ttf')


def fresh_pylon(x,y):
    block(x,y,2.976,.288,.297,5.971,'ece2cd')
    block(x,y,.723,.389,.39,1.441,'215289')
    block(x,y,.151,.451,.452,.239,K)
    solid(x,y,.41,.413)
    with facing(x,y,0,-1.011):
        block(0,0,5.503,3.184,.341,1.58,W)
        block(0,0,4.302,2.864,.303,.709,W)
        for u in (-1.6,1.6):
            for z in (4.982,5.519,6.009):
                tube('Bohlam',(u-.037,0,z),(u+.037,0,z),.055,'efd99c',8)
        for u,c in [(-.612,ORANGE),(.612,'237b48')]:
            tube('Logo bundar',(u,-.128,3.449),(u,.128,3.449),.412,W,24)
            block(u,0,3.911,.101,.159,.411,W)
    for angle in (-1.011,pi-1.011):
        with facing(x,y,0,angle):
            stripes(0,-.178,5.497,3.061,1.439)
            fresh_mark(0,-.193,5.505,2.573)
            panel('Fasilitas',0,-.158,4.306,2.767,.617,'175190')
            for u,t in [(-.959,'24'),(-.321,'CAFE'),(.339,'ATM'),(.995,'WC')]:
                letters(t,u,-.172,4.315,.457,.212,W)
            block(0,-.194,3.773,.733,.119,.568,W)
            label('ATM',0,-.264,3.779,.545,.201,BLUE)
            for u,c,t in [(-.612,ORANGE,'SAY'),(.612,'237b48','point')]:
                disc('Merek',u,-.135,3.449,.364,.364,c,28)
                label(t,u,-.148,3.451,.487,.151,W)


def direction(x,y,z,word,reverse=False):
    block(x,y,z,.806,.236,1.681,'175189')
    block(x,y,z-.976,.821,.286,.314,K)
    solid(x,y,.83,.309)
    label(word,x,y-.126,z+.125,.531,.178,'f4c24a')
    for j,txt in enumerate(('DRIVE','THRU')):
        letters(txt,x,y-.127,z-.204-.301*j,.647,.229,W,'arialnb.ttf')
    path=[(-.097,.323),(.095,.323),(.095,.513),(.249,.513),(0,.747),(-.249,.513),(-.097,.513)]
    graphic('Panah',y-.13,[(x+u,z+(1.07-v if reverse else v)) for u,v in path],A)


def drive_arrow(x,y,angle):
    with facing(x,y,.034,angle,flat=True):
        graphic('Arah kendaraan',0,[(-.184,-1.294),(.184,-1.294),(.184,.179),(.777,.179),
                                     (0,1.296),(-.777,.179),(-.184,.179)],'dfaa47')


def promo_wall():
    # A row of separate illuminated placards, on the wall between the two sites.
    block(13.871,10.74,1.131,.226,21.41,2.312,'ccc6b7')
    solid(13.871,10.74,.25,21.41)
    with facing(13.649,7.346,0,-pi/2):
        for u in row(0,11.947,8):
            block(u,0,2.721,.081,.087,5.373,H)
            tube('Lengan',(u,0,5.28),(u,-.747,5.53),.038,C,6)
            block(u,-.763,5.498,.272,.29,.098,C)
        for i,u in enumerate(row(0,11.923,7)):
            c=('2758a0','175998','cd3039','b23920','a77932','91ae3c','8abc47')[i]
            block(u,-.064,3.499,1.697,.094,3.659,c)
            text=('SUPERS','HEMAT','AYAM','ROTI','KOPI','PIR','SUSU')[i]
            letters(text,u,-.131,4.952,1.341,.306,W,'arialbd.ttf',shear=.078)
            panel('Kertas',u,-.121,3.421,1.588,2.412,'f7f2e7')
            for j in range(3):
                q=u-.411+.409*j
                if i in (0,1,4,6):
                    panel('Kemasan',q,-.136,3.672,.316,.667,('ebba4b','5e91bb','e96944')[(i+j)%3])
                    panel('Merek',q,-.143,3.706,.309,.16,W)
                    panel('Tutup',q,-.143,4.071,.213,.109,'427aba')
                else:
                    disc('Buah',q,-.137-.006*j,3.73+.144*sin(j),.289,.383,
                         ('d1a145','a65728','d2b739')[(j+i)%3],17)
                    disc('Kilau',q-.076,-.169,3.882+.144*sin(j),.077,.109,'edce88',12)
            panel('Harga',u,-.147,2.759,1.341,.439,'edb432')
            label(('19.900','16.900','17.900','20.000','29.900','24.900','5.900')[i],u,-.165,2.759,1.162,.302,N)
            letters('PROMO',u,-.15,1.932,1.226,.264,W)
        block(0,-.072,1.122,10.487,.091,.976,'28508d')
        letters('PARKIR GRATIS',-.858,-.13,1.212,6.264,.541,W,'arialnb.ttf')
        label('KHUSUS PELANGGAN INDOMARET FRESH',-.889,-.128,.813,5.783,.134,W)
        fresh_mark(3.559,-.146,1.124,1.765)


def food_cart():
    x,y=-6.414,-4.249
    block(x,y,.671,1.226,.706,.758,'8b3023')
    block(x,y,1.109,1.347,.792,.093,'afa691')
    for u in (-.598,.598):
        for v in (-.335,.335):
            block(x+u,y+v,1.438,.047,.055,.723,'754531')
    for u in (-.43,.43):
        tube('Panci',(x+u,y,1.14),(x+u,y,1.36),.147,S,9)
        tube('Kubah',(x+u,y,1.363),(x+u,y,1.45),.172,H,9,r2=.041)
    for v in (-.414,.414):
        tube('Ban',(x+.28,y+v-.044,.313),(x+.28,y+v+.044,.313),.305,K,16)
        tube('Velg',(x+.28,y+v-.051,.313),(x+.28,y+v+.051,.313),.236,'a7a69e',16)
    block(x-.486,y,.207,.081,.085,.432,D)
    sloping_sheet(x,y-.55,1.723,1.766,1.125,.247,'5689bd')
    panel('Papan',x,y-.368,.681,1.147,.639,'eecd7e')
    for i,t in enumerate(['BATAGOR','& SIOMAY']):
        label(t,x,y-.387,.796-i*.241,.981,.184,'aa3527')
    solid(x,y,1.358,.878)


def fresh():
    frontage('indomaret-fresh',64,92,'Indomaret Fresh Drive Thru',depth=27.14,entry=-11.465)
    building('juanda-indomaret',0,13.221,18.578,8.662,8.288,'e8e3d7')
    dark_glass(0,13.132,1.921,18.166,3.573,15,'a2a198')
    # Shelves, colour blocks and ceiling luminaires behind the black canopy.
    for j in range(3):
        for i,u in enumerate(row(0,17.916,60)):
            if abs(u)<1.858 or i%12 in (5,6):
                continue
            panel('Rak',u,13.049,.561+j*.323,.284,.283,('88775b','535e4f','72674c','4b5653','73604b')[(i+j*3)%5])
        panel('Ambalan',0,13.042,.418+j*.323,18.08,.028,'b7af8d')
    for x in (-8.862,-4.527,.027,4.736,8.847):
        block(x,12.946,1.804,.377,.641,3.583,'e7dcc7')
        panel('Iklan',x,12.618,1.621,.354,1.288,'a74329')
        for z in row(1.635,.962,4):
            panel('Menu',x,12.607,z,.319,.173,'ecce93')
    for x in (-1.029,1.029):
        for z in (1.153,1.812):
            block(x,12.989,z,.679,.034,.049,H)
        block(x,12.971,1.497,.054,.051,.677,H)
    for x in row(0,17.404,12):
        box('Neon',x,13.007,3.267,.898,.051,.047,'f8efd7','Lights')
    for x,c in [(-8.053,BLUE),(-3.689,BRICK),(3.907,'99724c'),(8.261,BLUE)]:
        block(x,12.222,.672,.579,.432,1.253,c)
        for i,z in enumerate([1.051,.824,.436]):
            panel('Menu',x,11.995,z,.448,.171 if i<2 else .317,W if i!=1 else A)
        solid(x,12.222,.575,.411)
    block(0,11.546,3.616,19.385,3.426,.112,'383936')
    for u in row(0,19.14,42):
        block(u,11.567,3.567,.064,3.412,.125,'2e2f2d')
    for x in row(0,18.812,9):
        tube('Siku kanopi',(x,12.865,4.316),(x,9.881,3.683),.033,K,5)
    block(0,9.834,3.674,19.462,.122,.167,K)
    # The wood surround projects around a recessed strip of black-framed glass.
    dark_glass(0,12.643,6.233,17.489,2.814,12,'333636')
    for u in (-8.792,8.792):
        block(u,12.836,6.241,.209,1.206,2.959,K)
    for z in (4.859,7.625):
        block(0,12.656,z,17.813,1.08,.191,K)
    for u in (-5.191,-.173,4.284):
        block(u,12.447,6.098,.23,.295,2.352,W)
    for i,u in enumerate(row(0,16.72,15)):
        box('Neon',u,12.529,6.187-.061*cos(i),.693,.061,.027,'f9f8e5','Lights')
    block(0,12.407,8.194,18.91,1.694,.992,'99633e')
    block(0,12.407,4.235,18.91,1.694,.993,'99633e')
    for i,z in enumerate(row(6.218,4.948,30)):
        c=('a7744d','9a6846','b17d54','a97349','a06c47')[(i*3)%5]
        if i<6 or i>=24:
            block(0,11.531,z,18.913,.093,.156,c)
        for s in (-1,1):
            block(9.076*s,12.422,z,.746,1.86,.157,c)
    for s in (-1,1):
        block(s*8.562,11.889,6.216,.294,1.034,3.047,'30312f')
    block(0,12.49,8.849,18.67,1.826,.438,'efeee5')
    block(0,11.931,7.021,16.809,.233,.952,'b3ae95')
    stripes(0,11.798,7.038,16.634,.838)
    for u in row(0,16.652,16):
        block(u,11.785,7.032,.021,.012,.862,C)
    panel('Alamat',-7.221,11.777,7.324,1.821,.197,'a9322b')
    label('FRESH DAGO 166',-7.214,11.76,7.332,1.479,.119,W)
    fresh_mark(6.863,11.728,7.032,2.288)
    # Entry left, service window around the back and exit at the campus.
    block(-13.859,12.58,1.062,.221,25.03,2.177,'d0cbbd')
    solid(-13.859,12.58,.24,25.03)
    for s in (-1,1):
        for i in range(24 if s>0 else 28):
            block(s*13.652,.497+i*.892,.093,.216,.89,.157,K if i%2 else 'f5c54c')
        block(s*9.793,16.272,.028,.071,11.135,.022,GOLD)
        for y in (3.092,15.76,20.87):
            drive_arrow(s*11.467,y,pi if s>0 else 0)
    for x in (-6.93,0,6.93):
        drive_arrow(x,26.114,-pi/2)
    with facing(.083,21.914,0,pi):
        panes(0,0,1.651,3.684,1.574,4,1,H)
        block(0,-.299,.834,4.194,.625,.141,S)
        block(0,-.62,3.303,5.131,1.352,.141,K)
        block(0,-.145,2.787,4.156,.168,.557,BLUE)
        label('DRIVE THRU',0,-.239,2.805,3.652,.369,W)
    direction(-8.307,1.207,1.146,'IN')
    direction(8.448,1.29,1.145,'OUT',True)
    parking(.437,9.091,6,pitch=2.811,depth=5.08)
    for i,(x,c) in enumerate([(-6.529,'272b2e'),(-3.714,'475056'),(-.944,'414144'),(4.638,H),(7.438,W)]):
        parked(x,9.196,c,.024*sin(i*2),4.406)
    for i in range(20):
        block(-7.386+i*.78,.431,.117,.774,.216,.213,K if i%2 else 'ecb843')
    solid(.024,.431,15.582,.21)
    for x,n in [(-5.366,4),(-1.285,4),(3.054,5),(6.395,2)]:
        bikes(x,1.784,n)
    promo_wall()
    fresh_pylon(13.065,.489)
    for x in (-7.303,5.117):
        post(x,.771,3.681,K,.047)
        block(x,.744,3.612,.107,.724,.077,K)
        block(x,.391,3.566,.348,.245,.091,H)
    food_cart()
    post(-5.089,-4.217,6.809,'756d61',.086)
    block(-5.13,-4.402,3.944,.581,.373,.865,'948f7d')
    wire(-14,14,-2.492,5.691)
    shade(6.544,11.612)
    lantern(-7.954)
    no_parking(2.569,-3.778)
    block(2.569,-3.851,2.504,.74,.041,.73,'e0d6a2')
    label('DILARANG',2.569,-3.884,2.55,.608,.122,K)
    label('PARKIR',2.569,-3.884,2.339,.497,.122,K)
    # Blue bus-stop flag perpendicular to the curb.
    post(.932,-4.932,5.008,D,.057)
    with facing(.932,-5.448,0,pi/2):
        block(0,0,4.629,1.042,.085,.989,'25508b')
    for angle in (pi/2,-pi/2):
        with facing(.932,-5.448,0,angle):
            v=-.05
            panel('Halte',0,v,4.629,.871,.82,W)
            panel('Bus',0,v*1.059,4.688,.702,.271,K)
            for u in row(0,.613,5):
                panel('Kaca',u,v*1.11,4.722,.091,.108,W)
            for u in (-.251,.251):
                disc('Ban',u,v*1.168,4.536,.058,.058,K,10)


def crest(x,y,z,w):
    # Reuse the university crest already in the project. Clip the decal and
    # the raised metal backing to the actual shield, without a square margin.
    uv=[(.5,.996),(.788,.882),(.988,.623),(.952,.308),(.804,.067),
        (.647,.018),(.5,.005),(.344,.018),(.205,.067),(.053,.292),(.009,.629),(.222,.882)]
    uv.reverse()
    rim=[pos(x+w*(u-.5),y,z+w*(v-.5)) for u,v in uv]
    back=[pos(x+w*(u-.5),y+.163,z+w*(v-.5)) for u,v in uv]
    n=len(uv)
    part('Lencana',rim+back,[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)],'a88739')
    artwork('pascasarjana-Unikom','../../public/textures/unikom/logo_unikom_crest.png',rim,uv)


def satellite(x,y,z,r,heading):
    # Parabolic dish, braced foot, feed horn and rear ribs. The antenna looks
    # up and slightly away from Juanda so the framework shows from the road.
    with facing(x,y,z,heading):
        def pt(t,a):
            p=r*t*cos(a)
            q=r*t*sin(a)
            dish=.289*r*t*t
            return (p,.638*q-.771*dish,1.243*r+.771*q+.638*dish)
        for offset in (-.438,.438):
            tube('Kaki antena',(offset*r,.344,0),(0,0,1.236*r),.041,M,6)
        tube('Pipa',(0,-.11,0),(0,0,1.263*r),.064,'57483c',8)
        tube('Feed',(0,0,1.24*r),(0,-.46,1.24*r+.376),.039,D,6)
        n=24
        for j in range(n):
            a,b=j*tau/n,(j+1)*tau/n
            for i in range(3):
                ring=[pt(i/3,a),pt((i+1)/3,a),pt((i+1)/3,b)]
                if i:
                    ring.append(pt(i/3,b))
                # A separate coloured inner and outer skin avoids backface holes.
                verts=[pos(u,v+offset*.015,h) for offset in (0,1) for u,v,h in ring]
                k=len(ring)
                part('Parabola',verts,[tuple(range(k)),tuple(reversed(range(k,2*k)))],
                     'd5c8b4' if j%3 else 'e3d7c4')
            tube('Tepi parabola',pt(1,a),pt(1,b),.027,H,6)
            if j%3==0:
                tube('Rusuk',pt(0,a),pt(1,a),.021,M,5)
            tube('Ring',pt(.593,a),pt(.593,b),.019,M,5)


def accreditation(x,y):
    # Steel gantry over the motorcycle lane. Leave the entry full width.
    for u in (-2.857,2.857):
        for d in (-.118,.662):
            post(x+u,y+d,10.443,D,.067)
        for j in range(8):
            tube('Kuda-kuda',(x+u,y-.118,3.364+.842*j),
                 (x+u,y+.662,4.206+.842*j),.033,D,5)
    for z in (3.337,6.772,10.415):
        block(x,y+.133,z,6.012,.189,.148,'353d40')
    block(x,y-.223,6.981,5.946,.132,6.928,'285489')
    # The board faces Juanda. The campus side exposes its metal backing and truss.
    for i,u in enumerate(row(x,5.921,27)):
        block(u,y-.136,6.981,.219,.049,6.908,('d7c7aa','decfb5','c9b9a4','cfbea5')[i%4])
        block(u-.091,y-.1,7.011,.018,.038,6.805,'a99477')
    for i in range(4):
        h=3.493+1.724*i
        block(x,y+.664,h,5.821,.077,.068,'5b483e')
        for j in range(3):
            a=x-2.853+1.902*j
            block(a,y+.625,h+.862,.066,.071,1.724,'745444')
            tube('Pengaku silang',(a,y+.664,h),(a+1.902,y+.664,h+1.724),.036,'774c34',5)
            tube('Pengaku silang',(a,y+.668,h+1.724),(a+1.902,y+.668,h),.027,'514339',5)
    v=y-.302
    for z,h,c in [(8.096,.802,'e3e4df'),(4.672,1.409,'d7e1e1'),(3.762,.39,'234271')]:
        panel('Media',x,v,z,5.876,h,c)
    label('UNIKOM',x,v-.028,9.974,4.736,.591,W)
    label('UNIVERSITAS KOMPUTER INDONESIA',x,v-.029,9.39,5.238,.211,W)
    label('AKREDITASI BAN-PT  UNGGUL',x,v-.03,8.878,5.18,.282,'f3d495')
    for i,t in enumerate(['ASEAN','ICT AWARDS','APICTA','UNIKOM']):
        u=x-2.13+i*1.428
        disc('Bintang',u,v-.018,8.245,.169,.162,('b84c35','c69935','3976a4',TEAL)[i])
        label(t,u,v-.029,7.919,1.138,.136,N)
    for s,caption in [(-1,'WORLD CLASS CAMPUS'),(1,'AKREDITASI BAN-PT')]:
        u=x+s*1.448
        panel('Bidang',u,v-.009,6.535,2.849,2.247,'214988' if s<0 else '467a9f')
        label(caption,u,v-.025,7.431,2.573,.196,'fcdf91')
        for i,(r,c) in enumerate([(.681,'d8b354'),(.611,CREAM),(.536,'bea572'),(.433,'345378'),(.363,GOLD)]):
            disc('Medali',u,v-.024-.006*i,6.525,r,r,c,28)
        label('A' if s==1 else 'WCU',u,v-.064,6.534,.419,.192,'112e59')
        for i in range(9):
            a=pi*(1.067+i*.107)
            for mult in (-1,1):
                disc('Daun',u+.928*mult*cos(a*.47),v-.074,6.529+.849*sin(a*.47+pi/2),.073,.112,'dbbd72',8)
        label('UNIVERSITAS UNGGUL' if s>0 else 'WORLD CLASS UNIVERSITY',u,v-.047,5.589,2.484,.135,W)
    label('PROGRAM PASCASARJANA',x,v-.037,5.051,4.934,.302,BLUE)
    for i,c in enumerate([NAVY,'5b819e',R,BLUE,'739ba4',D,ORANGE,'22588c']):
        panel('Info',x-2.38+i*.682,v-.019,4.39,.626,.471,c)
        for h in (4.313,4.433):
            panel('Cetak',x-2.38+i*.682,v-.029,h,.488,.042,H)
    label('www.unikom.ac.id',x,v-.05,3.773,3.497,.221,W)


def gatehouse(x,y):
    block(x,y,1.33,1.829,2.287,2.626,'ede9de')
    block(x,y,.305,1.878,2.344,.61,'324d6b')
    solid(x,y,1.91,2.352)
    panes(x,y-1.152,1.703,1.403,1.172,2,1,'b8b4a6')
    for s in (-1,1):
        with facing(x+s*.926,y,0,s*pi/2):
            panes(0,0,1.727,1.99,1.255,3,1,C)
    block(x,y,2.694,2.178,2.876,.296,'cdccc3')
    tube('Atap pos',(x,y-1.182,2.553),(x,y-1.182,2.807),1.088,'e0ddd3',32)
    for s in (-1,1):
        u=x+.889+(2.109+s*2.108)
        block(u,y-1.323,.572,.455,.431,1.124,'eab641')
        block(u,y-1.323,1.16,.499,.476,.079,'d4d0c6')
        solid(u,y-1.323,.455,.44)
        for j in range(5):
            p=(u-s*j*.187,y-1.409,.94+j*.324)
            q=(u-s*(j+1)*.187,y-1.409,1.264+j*.324)
            tube('Palang',p,q,.064,R if j%2 else W,4)
    for u in (-1.259,-.034,1.25):
        post(x+u,y-1.911,.713,S,.037)
    for j in range(2):
        prev=None
        for i in range(10):
            v=(x+(j-1)*1.248+i*1.248/9,y-1.911,.618-.194*sin(pi*i/9))
            if prev:
                tube('Rantai',prev,v,.021,GOLD if i%2 else D,5)
            prev=v


def service_works():
    # Roadside concrete channels and a wheelbarrow on the boundary with Fresh.
    x=-14.016
    for i,u in enumerate([x-1.038,x,x+1.041]):
        for side in (-1,1):
            block(u+side*.337,-3.116,.219,.094,1.631,.437,'b3ada1')
        block(u,-3.116,.464,.764,1.631,.123,'beb9ac')
        if i!=1:
            with facing(u,-3.1,.504,0):
                cone(0,0)
    solid(x,-3.116,2.886,1.644)
    with facing(-11.742,-3.345,0,.44):
        block(0,0,.603,.585,.76,.299,'a84629')
        for u in (-.294,.294):
            tube('Gagang',(u,-.55,.333),(u,1,.753),.031,'9a784b',6)
            tube('Kaki',(u,.253,.013),(u,.298,.494),.027,M,5)
        tube('Roda',(-.099,-.551,.235),(.099,-.551,.235),.218,K,12)
        tube('Ember',(0,0,.722),(0,0,1.017),.127,'e2a03e',8,r2=.196)
    solid(-11.742,-3.345,.677,1.518,.44)


def campus_exit():
    # View from Kamdag, looking out under the billboard towards the two booths.
    # Keep the gap between the arms (x=10.21..14.43) clear all the way to the road.
    for x in (9.376,14.862):
        block(x,6.539,1.768,.097,.092,3.496,'e4dfd1')
        solid(x,6.539,.1,.1)
    for y in (4.428,5.71,6.981,8.267,9.537):
        block(12.064,y,3.224,6.02,.084,.161,'e0dccd')
    for x in row(12.063,6,7):
        block(x,6.996,3.25,.064,5.425,.084,'789193')
        box('Atap kaca',x,6.996,3.325,.848,5.425,.046,'9cc3c6','Glass')
    block(14.566,6.016,1.322,1.078,2.481,2.616,W)
    solid(14.566,6.016,1.088,2.497)
    block(14.566,6.016,.365,1.102,2.5,.726,'304d71')
    block(14.566,6.016,2.735,1.349,2.777,.206,'e6e0cd')
    with facing(14.012,6.016,0,-pi/2):
        panes(0,0,1.633,2.228,1.379,3,1,'e5dfcd')
    for x,y,w in [(14.566,7.279,.933),(9.319,6.351,1.626)]:
        with facing(x,y,0,pi):
            panes(0,0,1.645,w,1.336,2,1,'e5dfcd')
    with facing(9.369,12.394,0,pi/2):
        panes(0,0,1.734,3.151,2.937,3,1,'ece6da')
        block(0,0,3.696,3.377,.113,.198,TEAL)
        for j in range(5):
            block(0,-.145,1.138+j*.092,3.093,.031,.022,'adafa5')
        for u in row(0,3.574,5):
            block(u,-.454,3.272,.056,1.207,.093,'94acae')
        box('Kaca ATM',0,-.454,3.337,3.563,1.207,.054,'86b7b7','Glass')
        block(2.714,-.092,2.039,.391,.218,.645,'9c9f9d')
        block(2.714,-.203,2.146,.194,.015,.161,'485456')
        for j in range(3):
            u=2.53+.099*j
            tube('Kabel',(u,-.099,2.331),(u,-.099,4.977),.017,D,5)
            for i in range(16):
                def wire_pt(t):
                    return (u+.222*cos(t),-.167,1.491+.261*sin(t))
                tube('Gulungan',wire_pt(tau*i/16),wire_pt(tau*(i+1)/16),.016,D,4)
    with facing(6.997,17.868,0,pi):
        panes(0,0,2.081,3.652,1.902,5,1,'6d5039')
        block(0,0,.408,4.659,.121,.801,'46698e')
        for u in (-1.419,1.419):
            for j in range(6):
                block(u,0,5.322+j*.196,.339,.103,.111,'43434a')


def graduate_wing():
    x=-5.323
    # Regular frontage volumes meet the tapered rear roof at CodeLabs.
    building('juanda-pascasarjana-162',x,8.913,19.749,3.738,10.574,'cfcec6')
    building('juanda-bni',6.995,10.672,4.717,7.178,9.677,'d5d4cc')
    # Deep entrance recess under the blue folded metal fascia.
    dark_glass(-5.431,8.855,1.69,18.742,3.128,13,'5e6060')
    block(-13.265,8.759,1.613,3.536,.335,3.217,'e4dcca')
    for u in (-14.199,-13.118,-12.031):
        panel('Pintu',u,8.581,1.589,.914,2.901,'9e9583')
        for h in (.704,1.99,2.883):
            panel('Panel',u,8.569,h,.811,.911 if h<2 else .43,'d8cbb4')
        disc('Ornamen',u,8.555,1.754,.145,.397,K,12)
    block(-5.1,8.633,1.612,2.239,.648,3.238,'423e39')
    for z in row(1.624,3.146,17):
        block(-5.112,8.296,z,2.212,.023,.019,'5c5449')
    letters('162',-5.091,8.262,1.824,1.015,.543,'bf9960','georgia.ttf',.049)
    for x0 in (-1.336,.091):
        block(x0,8.727,1.327,.038,.073,.768,S)
    for u in (-14.973,4.312):
        block(u,8.348,1.697,.489,1.323,3.367,W)
    block(-.396,8.033,.104,6.911,1.573,.191,'c0b7a7')
    block(-.396,7.238,.063,7.154,.423,.106,'a99f93')
    # Recessed window on the left breaks the aluminium panel grid.
    block(x,8.247,6.859,19.746,1.325,7.273,'888c8d')
    for i,u in enumerate(row(x,19.758,13)):
        for j,z in enumerate(row(7.122,5.823,4)):
            if i<4 and j==1:
                continue
            block(u,7.539,z,1.499,.191,1.439,('d4d4d0','d9d9d5','d3d4d1')[(i*2+j)%3])
        block(u,7.553,3.596,1.508,.372,1.283,('2d4c75','36587c','365983')[i%3])
        block(u,7.564,10.553,1.506,.276,1.037,('53718d','47637e','4d6d8a')[i%3])
    dark_glass(-12.166,7.567,6.39,6.042,1.442,5,'989892')
    block(x,8.179,3.099,19.813,1.612,.182,'314763')
    block(x,8.131,11.056,19.83,1.636,.095,'5b6878')
    crest(-7.253,7.211,7.078,2.652)
    for word,u,z,w,h,c in [('PASCASARJANA',-.581,7.993,9.363,1.052,'19355a'),
                           ('PROGRAM DOKTOR',-1.395,6.881,7.073,.589,'9b293b'),
                           ('PROGRAM MAGISTER',-.873,6.105,8.117,.591,'9b293b')]:
        letters(word,u,7.336,z,w,h,c,'arialnb.ttf',.204,resolution=3,closed=True)
    for z in (6.881,6.105):
        tube('Poin',(-5.383,7.22,z),(-5.383,7.436,z),.153,'9b293b',18)
    parked(-12.924,5.904,W,.01,4.152)
    # ATM gallery in the low setback on the right, with bright orange lobby.
    block(6.925,9.673,2.103,4.73,2.021,4.133,W)
    solid(6.925,9.673,4.731,2.021)
    panes(6.898,8.636,1.702,4.309,3.229,4,1,'b5b2a9')
    for i in range(7):
        panel('Stiker',5.71,8.452,.903+.133*i,1.961,.028,'9ca7a6')
    panel('Interior ATM',7.964,8.465,1.702,1.997,3.052,'ad6026')
    block(6.953,8.415,3.744,5.219,1.275,.812,'e3e2da')
    block(6.953,7.775,3.619,5.211,.051,.213,TEAL)
    panel('BNI',5.043,7.717,3.928,.249,.222,ORANGE)
    label('BNI',5.519,7.714,3.934,.536,.218,TEAL)
    label('ATM GALLERY',5.743,7.719,3.623,1.524,.119,W)
    block(6.908,8.302,.099,4.645,.74,.143,C)
    for i,(u,v,r) in enumerate([(5.691,9.412,.826),(7.023,8.693,1.017),(8.528,9.216,.766)]):
        satellite(u,v,4.158,r,pi+.218+i*.168)


def graduate_return():
    """Join a square street elevation to the stepped CodeLabs wing.

    The two skew roof edges are measured at the existing rear walls.
    Keep this wedge out of the parking area and out of the exit lane.
    """
    from kamdag_layout import PASCA_BACK, RIGHT, C as c, S as s
    def rear(z):
        dx,dz=PASCA_BACK-38,z-166
        return dx*s-dz*c-PASCA_AXIS,-dx*c-dz*s-13.7
    x0,y0=rear(RIGHT[3])
    x1,y1=rear(42.65)
    split=4.555
    join=y0+(split-x0)*s/c
    def prism(name,ring,h,col):
        n=len(ring)
        pts=[pos(x,y,z) for z in (-.231,h) for x,y in ring]
        faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
        faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
        part(name,pts,faces,col)
    prism('Sambungan CodeLabs',[(-15.198,12.63),(split,12.63),(split,join),(x0,y0)],
          10.693,'cfcec6')
    prism('Belakang ATM',[(split,17.832),(9.355,17.832),(x1,y1),(split,join)],9.795,'d5d4cc')
    # Block the actual returns, including the short recess behind BNI.
    for i in range(12):
        a=x0+(split-x0)*i/12
        b=x0+(split-x0)*(i+1)/12
        d=y0+(b-x0)*s/c-12.63
        solid((a+b)/2,12.63+d/2,b-a,d)
    solid((split+x1)/2,19.84,x1-split,4.111)
    solid((x1+9.355)/2,18.182,9.355-x1,.742)
    # A low parapet and the return seam behind the projecting blue cap.
    block(-5.32,9.242,10.879,19.779,.18,.386,'657887')
    for j in range(7):
        block(-15.206,9.296+j*.528,5.31,.066,.044,10.72,'92928f')
    with facing(-15.23,10.695,0,-pi/2):
        panes(0,0,6.314,3.52,1.461,3,1,'7c8487')


def graduate_parking():
    # The parking apron is open from the Fresh side. The last bay stops
    # before the diagonally aligned motorcycle access and guard house.
    for i,x in enumerate(row(-3.135,32.81,13)):
        for j in range(4):
            block(x,1.128+j*2.138,.024,2.509,2.123,.017,
                  ('a19b90','a7a094','aaa397','a49d93')[(i+3*j)%4])
    for i in range(10):
        x=-14.165+i*2.579
        block(x,2.911,.038,.066,4.794,.011,'ede9dc')
        if i<9:
            block(x+1.29,.833,.103,1.074,.162,.145,'887e70')
    for x in (-10.45,-6.894,-2.524,2.278,6.799):
        cone(x,2.958)
    block(-2.496,.223,.165,23.67,.319,.313,'b1aa9d')
    solid(-2.496,.223,23.67,.319)
    for x in (-14.341,9.348):
        block(x,.223,.107,.33,.317,.206,'bab4a9')
    # The low curb and its two dropped ends separate parking from the sidewalk.
    for i in range(10):
        block(-13.167+2.372*i,.058,.187,.017,.021,.274,'867f72')
    # A parked scooter tucked by the orange ATM window.
    scooter(8.197,6.679,1.284,2)


def graduate_school():
    from kamdag_layout import PASCA, STATION, JUANDA_ANGLE, C as c, S as s
    start,end=92,136
    mid=(start+end)/2
    frontage('pascasarjana',start,end,'Pascasarjana UNIKOM',depth=32,
             entry=round(STATION-mid,4),rear_wall=False)

    # The blue fascia and BNI gallery are parallel to the kerb. Only the
    # service passage, gate and courtyard retain the rear campus bearings.
    with oriented_site(PASCA_AXIS-mid,0,0):
        graduate_wing()
        graduate_return()
        graduate_parking()
    dx,dz=PASCA[0]-38,PASCA[1]-166
    u,v=dx*s-dz*c-mid,-dx*c-dz*s-13.7
    with oriented_site(u,v,JUANDA_ANGLE):
        block(15.324,6.495,.828,.226,22.71,1.682,W)
        block(15.18,6.495,.396,.094,22.71,.837,'486790')
        solid(15.298,6.495,.349,22.71)
        gatehouse(9.319,5.189)
        accreditation(12.072,9.757)
        campus_exit()

    # BNI pole at the end of the wall. Keep the sloping exit free.
    x=135.33-mid
    post(x,.517,4.86,'c9c6b9',.157)
    with facing(x,.517,0,-.716):
        block(0,0,4.117,1.017,.282,2.019,W)
        panel('BNI',.351,-.155,4.124,.111,1.94,ORANGE)
        panel('ATM',0,-.158,3.639,.947,.459,TEAL)
        label('ATM',-.043,-.171,3.64,.757,.246,W)
        label('BNI',-.092,-.171,4.297,.593,.391,TEAL)
        panel('BNI',-.109,-.167,4.809,.467,.35,ORANGE)
    with oriented_site(93.612-mid+14.016,0,0):
        service_works()
    # The white pedestrian arch frames the left side of the blue frontage.
    shade(GATE_AT+2.46-mid,12.227)
    shade(119.67-mid,12.563)
    lantern(GATE_AT+1.022-mid)
    lantern(116.21-mid)
    post(117.524-mid,-2.468,6.76,'554740',.087)
    block(117.524-mid,-2.614,4.354,.253,.248,.418,D)
    wire(start-mid,end-mid,-2.492,5.691)


def build_unikom_side():
    travel()
    fresh()
    graduate_school()
