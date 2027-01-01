"""Jl. Dipati Ukur by BCA Juanda, in metres along the tangent from the garden.

Looking in from the street, +x goes from the corner past the side gate to
the coffee pavilion. +y runs into the buildings. The same transformation
places parked vehicles, signs, collision bounds and trees in the Dago strip.
"""
from contextlib import contextmanager
from math import atan2, ceil, cos, pi, sin, tau
from random import Random
from mathutils import Vector

from dago_kit import (A, C, D, G, K, M, N, R, S, W, block, box, disc, graphic,
                      leaves, letters, lots, panel, part, plant, pos, roof, row, solid, tube)
from dago_frontage import drinks, graffiti, no_parking, sliding, sloping_sheet
from juanda_street import building, dark_glass, facing, oriented_site, parked, plot
from du_scooter import scooter_mesh
from pasupati_bridge import DU_X, DU_Y, du_point

HEADING = atan2(-DU_Y, -DU_X)
TIMBER, BAMBOO, RUST = '644332', 'b28454', '824231'
TARP, COBALT, TEAL = '203665', '214787', '246b63'
STEEL, INK, PAPER = '747474', '212223', 'eee4cc'
START, DRIVE, EATERY, GARDEN, END = 6.65, 29.88, 46.55, 62.43, 72.52


@contextmanager
def frontage(base, key, title, a, b, entry, depth, *, paved=True):
    # Store the real midpoint on Juanda for the linear road mesh importer.
    # The cross-street parcel, landmark and pavement run on the DU tangent.
    mid = (a+b)/2
    station, back = du_point(base, mid, 0)
    plot(key,station-(b-a)/2,station+(b-a)/2,title,station+entry-mid,depth,pavement=False)
    lots[-1]['side'] = dict(back=round(back,5), angle=round(HEADING,8),
                            start=a, end=b)
    with oriented_site(*base, HEADING):
        if paved:
            pavement(a, b, depth)
        overhead(a,b)
        yield


def driveway(x):
    return any(left<x<right for left,right in ((23.38,29.83),(49.67,59.4),
                                               (77.92,86.27),(98.55,101.75),(111.32,116.42)))


def pavement(a, b, depth):
    # Preserve an unobstructed footpath beside the kiosks. Flagstones stop
    # at the drives, where the pavers run right down to the gutter.
    rng = Random(round(100*a))
    block((a+b)/2,(depth+4.85)/2,-.088,b-a,depth-4.85,.213,'928a7a')
    block((a+b)/2,2.44,-.071,b-a,4.88,.199,'796e60')
    n=ceil((b-a)/.54)
    shades = ['988c7c','a29582','ad9e8a','a09280','9b8e7e','918679']
    # Each colour shares a single editable mesh, not a separate object per tile.
    batches={c:([],[]) for c in shades}
    for x in row((a+b)/2,b-a,n):
        entrance = driveway(x)
        for j in range(10):
            z=.035+rng.uniform(-.002,.002)
            d=(b-a)/n/2-.006
            verts,faces=batches[rng.choice(shades[1:4] if entrance else shades)]
            k=len(verts)
            verts.extend(pos(x+t*d,.104+j*.476+v,z) for t,v in [(-1,0),(1,0),(1,.465),(-1,.465)])
            faces.append((k,k+1,k+2,k+3))
    for c,(v,f) in batches.items():
        if v:
            part('Ubin batu',v,f,c)
    # The curved garden supplies the first fourteen metres of curb in Y.
    start=max(a,14/-DU_Y)
    n=ceil((b-start)/.84)
    for i,x in enumerate(row((start+b)/2,b-start,n)):
        drive = driveway(x)
        block(x,.049,-.048,(b-start)/n-.007,.168,.172,
              '999182' if drive else '363539' if i%2 else 'dcd7c9')
    for x in (7.397,15.188,22.729,33.807,45.719,61.67,70.631):
        if a<x<b:
            block(x,.253,.04,.713,.292,.009,INK)
            for u in row(x,.684,10):
                block(u,.253,.047,.026,.289,.011,'62584e')


def tree_pit(x,y,sx,sy,seed):
    # Eroded edges in the paving with a few dry leaves around the roots.
    rng=Random(seed)
    border=[]
    for i in range(26):
        a=i*tau/26
        r=rng.uniform(.824,1.073)
        border.append(pos(x+r*sx*cos(a),y+r*sy*sin(a),.045))
    part('Tanah',border,[tuple(range(len(border)))],'665444')
    for col in ['928068','9e8541','a99563','594734','524536','605538']:
        vs,fs=[],[]
        for j in range(17):
            a=rng.uniform(0,tau)
            r=rng.uniform(.317,1.148)
            u,v=x+sx*r*cos(a),y+sy*r*sin(a)
            t=rng.uniform(0,tau)
            l=rng.uniform(.034,.101)
            k=len(vs)
            vs.extend(pos(u+l*f*cos(t)-l*g*sin(t),v+l*f*sin(t)+l*g*cos(t),.048+rng.random()*.009)
                      for f,g in [(-1,0),(.27,-.449),(1,0),(.17,.367)])
            fs.append((k,k+1,k+2,k+3))
        part('Daun kering',vs,fs,col)


def shade(x,y,h,r,seed,roots=False):
    """An asymmetric crown above the awnings, with clear space underneath."""
    rng=Random(seed)
    bark=['524137','5b4739','635042','493b31']
    foot=.517 if roots else .297
    solid(x,y,2*foot,2*foot)
    bend=(x+rng.uniform(-.433,.358),y-.205,h*rng.uniform(.257,.364))
    tube('Batang',(x,y,.009),bend,foot,bark[0],9,r2=foot*.73)
    for i in range(8):
        a=i*tau/8+.17*seed+rng.uniform(-.233,.233)
        def branch(d,z):
            return x+cos(a)*d,y+sin(a)*d,z
        tube('Akar',branch(foot*.53,.881),branch(foot*1.89,.022),.127,bark[i%4],6,r2=.021)
        p=branch(rng.uniform(.56,1.64),h*(.472+.057*sin(i)))
        q=branch(rng.uniform(.45,.73)*r,h*(.602+.067*cos(i)))
        tube('Cabang',bend,p,foot*rng.uniform(.245,.442),bark[i%4],7,r2=.086)
        tube('Ranting',p,q,.093,bark[i%4],6,r2=.031)
        if roots:
            d=.5+rng.random()*.3
            tube('Sulur',branch(d,.061),p,.049,bark[i%4],6,r2=.062)
            tube('Sulur',branch(d+.1,.062),branch(.21,h*.34),.085,bark[(i+1)%4],5,r2=.054)
    leaves(x,y,h*.76,r,h*.312)
    leaves(x+r*.424,y-r*.23,h*.629,r*.648,h*.219)
    leaves(x-r*.419,y+r*.312,h*.69,r*.712,h*.24)


def scooter_at(x,y,heading,i):
    scooter_mesh(x,y,.035,heading+pi,i)
    solid(x,y,.506,1.765,heading)


def counter(x,y,z,w,d,h,c=TIMBER):
    block(x,y,z+h-.046,w,d,.091,c)
    for u in (x-w*.42,x+w*.42):
        for v in (y-d*.359,y+d*.359):
            block(u,v,z+h/2,.056,.057,h,INK)
        block(u,y,z+h*.34,.044,d*.811,.048,INK)


def stool(x,y,c=TEAL,h=.423):
    block(x,y,h,.316,.306,.058,c)
    for s in (-1,1):
        for t in (-1,1):
            box('Kaki bangku',x+s*.122,y+t*.118,h*.502,.043,.052,h,c,
                lean=(-s*.055,-t*.051))
        block(x+s*.121,y,h*.43,.031,.266,.043,c)


def utility_pole(x,y,h,iron=STEEL):
    tube('Tiang listrik',(x,y,0),(x,y,h),.111,iron,9,r2=.067)
    solid(x,y,.244,.249)
    for v in (3.98,4.16,4.82,5.103,5.278):
        block(x,y,v,.329,.23,.084,INK)
    block(x-.233,y,4.053,.368,.308,.513,'8d8b81')
    for j in range(3):
        for i in range(16):
            def coil(t):
                return (x+.234+.287*cos(t),y-.064*j,4.484+.35*sin(t))
            tube('Gulungan kabel',coil(i*tau/16),coil((i+1)*tau/16),.021,K,4)


def overhead(first,last):
    poles=[(7.135,1.92),(21.866,3.117),(37.74,1.721),(46.09,2.29),(61.113,2.49),(72.11,1.344),
           (90.663,1.746),(101.847,1.357),(108.998,1.89),(121.981,1.453)]
    for i,(x,y) in enumerate(poles):
        if not first <= x < last:
            continue
        utility_pole(x,y,6.55 if i%2 else 7.14,'6a4c3d' if i in (0,1,3) else STEEL)
        if not i:
            continue
        a,b=poles[i-1]
        for j in range(8):
            sag=.228+.108*sin(j*2.184)+.027*j
            def point(t):
                return (a+(x-a)*t,b+(y-b)*t+.061*cos(j),
                        4.16+j*.153-sag*sin(pi*t)+.056*cos(j+i+t))
            for k in range(9):
                tube('Kabel udara',point(k/9),point((k+1)/9),.014 if j%3 else .022,INK,4)


def sheet(name,vertices,faces,color,finish='Matte'):
    # A shallow return at the edge keeps the underside visible from the seats.
    n=len(vertices)
    lower=[p-Vector((0,0,.019)) for p in vertices]
    sides=set()
    for face in faces:
        for a,b in zip(face,face[1:]+face[:1]):
            if (b,a) in sides:
                sides.remove((b,a))
            else:
                sides.add((a,b))
    bottom=[tuple(i+n for i in reversed(f)) for f in faces]
    return part(name,vertices+lower,faces+bottom+[(a,a+n,b+n,b) for a,b in sorted(sides)],color,finish)


def tarpaulin(x,y,w,d,h,rise,c):
    """Joined blue canvas strips with drooping edges and lighter creases."""
    n=ceil(w/.297)
    def xyz(u,v):
        ripple=sin(13.79*u+2*v)*.034+.016*cos(u*54)
        return (x+w*(u-.5),y+d*v,h+rise*v-.137*sin(pi*u)-.053*sin(pi*v)+ripple)
    for i in range(n):
        vs=[pos(*xyz(u/n,v/4)) for v in range(5) for u in (i,i+1)]
        faces=[(j,j+1,j+3,j+2) for j in range(0,8,2)]
        sheet('Terpal',vs,faces,c if i%6 else '354e80')
        tube('Keliman',xyz(i/n,0),xyz((i+1)/n,0),.021,'314977',5)
    for u in (x-w*.473,x+w*.473):
        tube('Bambu',(u,y+.134,.018),(u,y+.152,h),.039,BAMBOO,7)
        tube('Usuk',(u,y,h-.035),(u,y+d,h+rise-.038),.041,TIMBER,6)
    tube('Reng',(x-w/2,y+.073,h-.175),(x+w/2,y+.073,h-.175),.042,TIMBER,6)


def cart(x,y,words,ink):
    # Timber food cart. The near wheel, little caster, push bars and
    # serving shelves stand proud of the hand-painted menu windows.
    solid(x,y,2.119,.975)
    box('Badan gerobak',x,y,.692,2.082,.891,.75,'b99a70')
    panel('Seng',x,y-.453,.654,2.031,.604,'d0cbbb')
    for u in (-.976,0,.976):
        for v in (-.418,.418):
            block(x+u,y+v,1.116,.076,.069,1.689,BAMBOO)
    for z in (.309,1.022,1.761,1.935):
        block(x,y-.459,z,2.111,.059,.064,BAMBOO)
    for u in (-.489,.489):
        panel('Kaca etalase',x+u,y-.419,1.399,.913,.656,'31271e','Satin')
        if len(words)==2:
            for j,word in enumerate(words[int(u>0)]):
                letters(word,x+u,y-.447,1.613-j*.211,.807 if j!=1 else .532,.144,ink,'georgiab.ttf')
        else:
            for j in range(4):
                tube('Mangkuk',(x+u-.294+j*.181,y-.212,1.085),
                     (x+u-.294+j*.181,y-.212,1.178),.054,C,7,r2=.082)
    if len(words)!=2:
        for j,word in enumerate(words):
            letters(word,x,y-.509,1.601-.214*j,1.764-j*.278,.171,ink,'georgiab.ttf')
    for i,(u,r) in enumerate([(.577,.338),(-.868,.113)]):
        v=y-.491
        z=.048+r
        for j in range(16):
            a=tau*j/16
            def edge(t):
                return (x+u+r*cos(t),v,z+r*sin(t))
            tube('Ban',edge(a),edge(a+tau/16),.032 if not i else .024,K,6)
            if not j%2:
                tube('Jeruji',(x+u,v,z),edge(a),.009,S,4)
        tube('Poros',(x+u,v-.048,z),(x+u,y+.339,z),.046,D,6)
    block(x,y,1.989,2.258,1.104,.089,'805032')
    for v in (-.33,.33):
        tube('Dorongan',(x-1,y+v,.942),(x-1.523,y+v,.985),.03,BAMBOO,7)


def sachets(x,y,z,n):
    colors=['bf3823','efc045','2678a0','e5d4a2','73a349']
    for i,u in enumerate(row(x,.166*n,n)):
        for j in range(3+i%3):
            p,q=u+sin(i+j)*.012,z-j*.151
            box('Renteng',p,y,q,.144,.024,.143,colors[(i*3+j)%5],lean=(.016,-.013))
            panel('Merek',p,y-.024,q+.017,.109,.043,PAPER if i%3 else '953329')
            panel('Isi',p,y-.026,q-.033,.077,.037,colors[(i+2)%5])


def warung(x,y,w,printed=False):
    # Small walk-up snack stall with a shuttered side, upright fridge,
    # shelves of bottled tea, hanging packets and a plywood counter.
    solid(x,y+1.04,w,2.162)
    block(x,y+2.071,1.258,w,.096,2.524,TIMBER)
    block(x,y+.116,.439,w,.437,.811,'987254' if not printed else '958678')
    block(x,y-.113,.831,w+.097,.564,.064,'b89c7a')
    for u in (x-w*.481,x+w*.481):
        block(u,y+.981,1.203,.114,2.012,2.327,'604836')
        block(u,y-.171,1.029,.069,.073,2.078,TEAL if printed else BAMBOO)
        tube('Penahan',(u,y-.132,1.683),(u,y+.488,2.372),.05,BAMBOO,5)
    for j in range(3):
        level=.977+.39*j
        block(x-.41,y+.864,level,w-.95,.342,.049,TIMBER)
        drinks(x-.48,y+.771,level+.032,7+j%2)
    u=x+w/2-.596
    block(u,y+.081,1.335,.798,.552,1.761,'2b393a')
    panel('Pintu kulkas',u,y-.216,1.346,.723,1.547,'506569','Satin')
    for j in range(5):
        level=.601+j*.293
        block(u,y-.254,level,.703,.173,.029,C)
        drinks(u,y-.277,level+.021,6)
    box('Neon',u,y-.254,2.131,.681,.041,.058,'ffedc9','Lights')
    sachets(x-.44,y-.168,1.941,6)
    for i in range(3):
        u=x-w*.384+i*.25
        tube('Kaleng',(u,y-.214,.869),(u,y-.214,1.16),.093,('be5c34','ca9944','789244')[i],8)
        tube('Tutup',(u,y-.214,1.16),(u,y-.214,1.201),.1,'e1cfb1',9)
    sloping_sheet(x,y-.594,2.209,w+.453,2.924,.622,'847764' if printed else '87867d',.129)
    if printed:
        for j,(col,txt) in enumerate([('c15727','ES TEH'),('7c3553','KOPI'),('88932b','JERUK')]):
            u=x+(j-1)*w/3
            block(u,y-.664,2.052,w/3,.058,.366,col)
            letters(txt,u,y-.702,2.078,w*.243,.135,'f8efbb','arialbd.ttf')
            panel('Garis',u,y-.703,1.949,w*.222,.023,'f3c671')
            # Painted sloping valance follows the tin sheets, not the wall.
            def surface(p,v,h):
                return pos(u+p,y-.596+v,2.268+v*.213+h)
            for v,d,width,c,h in [(0,.948,w/3,col,0),(.07,.051,w/3-.082,'e5bb58',.007),
                    (.412,.263,.552,PAPER,.008),(.486,.145,.423,col,.016)]:
                pts=[surface(p*width,v+t*d,h) for p,t in [(-.5,0),(.5,0),(.5,1),(-.5,1)]]
                part('Iklan atap',pts,[(0,1,2,3)],c)
    for j in range(2):
        u=x+w*.19-.29*j
        tube('Ember',(u,y-.496,.052),(u,y-.496,.423),.115,R if j else W,9,r2=.161)
        tube('Bibir',(u,y-.496,.41),(u,y-.496,.444),.166,'bdb9ad',10)


def bank_stalls():
    # The first shelter is a sitting area rather than another solid shop.
    block(10.391,5.11,1.335,6.143,.213,2.713,'464234')
    solid(10.391,5.11,6.143,.223)
    block(10.493,4.76,1.133,5.749,.537,.196,'70513c')
    tarpaulin(10.454,2.046,6.349,3.239,2.478,.503,TARP)
    for u in (8.937,11.866):
        counter(u,3.753,.051,1.827,.703,.723)
        drinks(u,3.77,.792,5)
        counter(u,3.127,.048,1.519,.336,.411)
        solid(u,3.508,1.789,1.073)
        stool(u+.911,3.143,'827461')
    warung(15.139,2.796,2.712)
    block(16.53,2.493,.384,.396,.417,.763,'973c2f')
    block(16.53,2.493,.743,.437,.447,.112,'8b8e86')
    tarpaulin(18.077,1.956,3.226,3.428,2.413,.567,'1b3568')
    cart(18.27,2.715,['NASI SOTO AYAM','SATE AYAM','BUBUR'],'ffe1b1')
    stool(16.917,2.176)
    tube('Galon',(16.917,2.176,.451),(16.917,2.176,.868),.139,'4e8aa5',10)
    tube('Leher galon',(16.917,2.176,.868),(16.917,2.176,.966),.139,'6694ac',10,r2=.059)
    tarpaulin(21.38,2.284,3.198,2.962,2.339,.547,'243562')
    cart(21.57,2.938,[('KUPAT','TAHU','PETIS'),('LONTONG KARI','SAPI','MAS SUBUR')],'eea959')
    stool(20.095,2.377,'996743')
    no_parking(16.376,.511)
    scooter_at(8.829,1.013,1.195,4)
    scooter_at(12.255,1.154,-.978,1)
    scooter_at(18.675,.858,.378,3)
    # Cable cabinet by the junction with Juanda.
    block(7.563,1.957,.887,.775,.408,1.659,'a9a49b')
    solid(7.563,1.957,.779,.415)
    for j in range(6):
        block(7.563,1.745,.314+j*.042,.631,.024,.015,D)
    graffiti(7.563,1.741,1.157,.711,.756,'565354')
    shade(12.894,2.294,6.659,3.493,11)
    tree_pit(12.894,2.294,.639,.646,217)
    for j in range(13):
        leaves(6.31+.148*j,5.69+.216*j,1.539,.874,.953)
    shade(19.957,4.837,10.907,4.113,15)
    shade(22.628,4.146,9.233,3.173,4)


def bank_gate():
    # The bank is clipped at the corner. Fit a reveal and the return glazing
    # to that existing wall, without placing a second building over it.
    with facing(21.08,7.949,0,-.0514):
        dark_glass(0,-.085,1.819,9.431,3.526,10,'3a4549')
        for z in (5.534,9.831,14.128):
            for u in row(0,9.702,6):
                block(u,-.051,z,1.595,.212,4.267,'c8ced1')
                block(u,-.161,z,1.588,.026,.032,'868f94')
            dark_glass(.148,-.219,z+.24,5.146,1.823,5,'677881')
        block(0,-.237,17.026,9.866,.641,.264,'555963')
        block(0,-.681,3.583,9.673,1.276,.211,'b3b7b4')
    for x in (23.973,29.82):
        block(x,3.812,.602,.521,.47,1.201,'928d7e')
        solid(x,3.812,.527,.475)
        block(x,3.812,1.221,.619,.585,.118,'534f45')
        tube('Lentera',(x,3.812,1.231),(x,3.812,1.44),.061,K,8)
        for j in range(7):
            a,b=pi*(j/7-.5),pi*((j+1)/7-.5)
            tube('Bola kaca',(x,3.812,1.593+.196*sin(a)),(x,3.812,1.593+.196*sin(b)),
                 max(.001,.196*cos(a)),'d4dbd4',10,'Satin',max(.001,.196*cos(b)))
    # A curved granite bed swings from behind the carts towards the driveway.
    for i in range(9):
        a=(i+.5)*pi/18
        x,y=21.61+2.99*sin(a),7.271-2.846*cos(a)
        with facing(x,y,0,a):
            block(0,0,.614,.569,.356,1.213,'5b554e')
            block(0,0,1.243,.574,.407,.084,'807c71')
        solid(x,y,.554,.361,a)
        leaves(x-.384,y+.334,1.486,.711,.553)
    for y in (5.62,6.82):
        plant(18.848,y,1.422,.063)
    # A shaded return beside the bank, continuing beyond the parked cars.
    block(28.875,17.957,2.013,5.767,.291,4.062,'a3a397')
    solid(28.875,17.957,5.767,.291)
    dark_glass(28.884,17.78,1.992,5.529,3.418,6,'515253')
    sloping_sheet(28.886,11.926,3.774,5.761,6.361,.422,'696e70')
    parked(28.361,14.935,'27282c',.017,4.317)
    # Small drop-off booth on the right. The sign by the stools points left.
    x,y=31.518,6.652
    block(x,y,.504,2.429,2.678,.964,'cdcabe')
    solid(x,y,2.439,2.682)
    block(x,y,.182,2.473,2.705,.291,'524f47')
    block(x,y,1.753,2.22,2.439,1.623,'314043')
    for u in (-1.137,1.137):
        for v in (-1.237,1.237):
            block(x+u,y+v,1.782,.149,.157,1.829,'ccc9c0')
    roof(x,y,2.739,3.273,3.461,.782,'473b32')
    for i in range(3):
        block(29.891+i*.457,4.787,.487,.427,.531,.861,'477e37' if not i else '75736c')
        block(29.891+i*.457,4.787,.962,.462,.572,.099,'383d32')
    solid(30.351,4.787,1.381,.538)
    tube('Larangan',(24.692,5.016,.031),(24.692,5.016,1.827),.033,S,7)
    tube('Larangan',(24.692,4.981,1.74),(24.692,5.046,1.74),.274,'ae2b27',24)
    panel('Garis',24.692,4.974,1.74,.408,.094,PAPER)
    solid(24.692,5.016,.073,.071)
    for u in (29.986,31.445):
        block(u,2.063,.549,.051,.084,1.08,M)
        block(u,2.063,.051,.134,.52,.08,D)
    block(30.715,2.063,.737,1.582,.064,.704,'184483')
    letters('BCA MASUK',30.715,2.024,.877,1.295,.174,W,'arialnb.ttf')
    graphic('Arah masuk',2.023,[(30.075,.586),(30.42,.431),(30.42,.537),(31.363,.537),
            (31.363,.635),(30.42,.635),(30.42,.739)],W)
    solid(30.715,2.063,1.573,.216)
    block(32.258,13.094,.711,.163,9.901,1.447,'9c988a')
    solid(32.258,13.094,.166,9.901)
    shade(31.143,4.268,12.49,5.961,23)
    tree_pit(31.143,4.268,.597,.645,144)
    shade(30.789,11.578,10.485,4.583,8)
    for y in (8.676,9.627,10.578):
        scooter_at(31.011,y,-1.169,3+round(y))


def twin_stall():
    # Bright snack wrappers and an open counter directly after the gate.
    warung(33.767,2.927,3.457,True)
    sloping_sheet(36.833,2.074,2.11,2.708,2.791,.65,'9c8361',.177)
    for x in (35.663,38.061):
        block(x,2.309,1.073,.084,.103,2.144,'967458')
        block(x,4.513,1.319,.121,.119,2.649,TIMBER)
        tube('Skur',(x,2.339,1.768),(x,3.18,2.342),.039,BAMBOO,6)
    block(36.825,4.471,1.314,2.512,.114,2.636,'494339')
    counter(36.894,2.98,.042,2.208,.715,.716)
    drinks(36.21,2.917,.813,5)
    for j in range(3):
        for i in range(3):
            x=37.034+.338*i
            z=.236+j*.277
            panel('Iklan',x,2.602,z,.338,.277,'e6a23b' if i!=j else 'cd5124')
            disc('Buah',x,2.592,z,.098,.093,'f1c341' if i==j else 'c75522',9)
            panel('Merek',x,2.584,z,.192,.045,PAPER)
    block(36.842,2.047,2.1,2.731,.087,.213,'6b5539')
    counter(31.417,2.944,.061,1.212,.476,.449,'aca795')
    for i,c in enumerate((TEAL,'953d38','2f7061','83775e')):
        stool(31.328+i*.572,2.19 if i!=1 else 2.362,c)
    solid(31.651,2.743,1.616,1.196)
    solid(36.825,3.571,2.523,2.031)
    scooter_at(32.917,.789,1.186,1)
    scooter_at(35.117,.891,.991,0)
    # Slim street light and back of the rectangular sign in the reference.
    tube('Lampu',(38.617,.86,0),(38.617,.86,6.385),.078,'393f54',8,r2=.044)
    for z,r in ((.014,.161),(.76,.124),(3.412,.092),(5.871,.091)):
        tube('Cincin',(38.617,.86,z),(38.617,.86,z+.124),r,K,10)
    tube('Lengan',(38.617,.86,6.31),(38.341,.228,6.506),.054,D,7)
    tube('Lengan',(38.341,.228,6.506),(38.006,-.237,6.318),.042,D,7)
    tube('Bohlam',(38.006,-.237,6.179),(38.006,-.237,6.321),.173,'f5ecd7',9,'Lights',.067)
    solid(38.617,.86,.237,.237)
    with facing(38.614,.883,0,-1.297):
        block(0,0,4.724,1.201,.139,2.281,'a3a49e')
        for z in (4.022,4.731,5.468):
            block(0,-.093,z,1.227,.068,.051,STEEL)


def deno():
    x=41.576
    building('ayam-bakar-deno',x,5.617,9.238,7.985,4.972,TIMBER,'634c3b')
    # Split bamboo cladding on a high concrete plinth. Leave the stair open
    # between the railings. A second banner hangs from the outer bamboo beam.
    block(x,4.944,.358,9.265,1.378,.676,'61594f')
    solid(x,4.944,9.265,1.382)
    for i in range(4):
        block(x,3.172+.29*i,.091+.084*i,2.343,.305,.171+.168*i,'a19787')
    solid(x,3.613,2.348,1.159)
    for u in (x-1.187,x+1.187):
        tube('Handrail',(u,3.082,.768),(u,4.584,1.445),.042,D,6)
        for j in (0,1,2):
            block(u,3.115+.656*j,.444+.149*j,.072,.057,.816+.298*j,INK)
    for u in row(x,9.176,83):
        block(u,5.542,1.897,.102,.167,2.474,
              ['825c3a','67462c','836140','624934','9c764a'][int(u*11)%5])
    for z in (.762,1.592,2.711):
        block(x,5.398,z,9.256,.167,.091,'523822')
    for u in row(x,9.19,6):
        block(u,4.639,2.173,.111,.122,3.144,TIMBER)
        tube('Skur',(u,4.647,2.846),(u,3.904,3.521),.05,BAMBOO,6)
    counter(x,4.875,.731,2.016,.443,.465,'9c7752')
    sloping_sheet(x,3.779,3.652,9.823,2.341,.519,'645444',.152)
    block(x,4.884,4.981,9.254,.219,1.641,'725333')
    for u in row(x,9.217,84):
        block(u,4.759,4.986,.078,.067,1.569,BAMBOO)
    block(x,4.637,5.076,8.864,.183,1.253,'9c2327')
    for z in (4.551,5.604):
        block(x,4.535,z,8.607,.039,.022,'e5b98d')
    letters('AYAM BAKAR PEDAS H. DENO',x,4.519,5.094,8.003,.466,PAPER,'arialbd.ttf',.025)
    # Blue serif lettering and a ceramic bowl on the white cloth.
    u=x+.539
    block(u,4.008,2.809,6.995,.033,1.351,'dbd8c8')
    for z in (2.182,3.432):
        panel('Pita',u,3.986,z,6.931,.045,N)
    for j,(word,w) in enumerate([('Baso Haji',3.842),('Sudrajat',3.699)]):
        letters(word,u+.234,3.977,3.175-j*.458,w,.397,'202f55','georgiab.ttf')
    panel('Pita',u+.251,3.977,2.357,3.784,.177,'252e45')
    letters('BAKSO BERKUALITAS, RASA MEMUASKAN',u+.251,3.971,2.357,3.448,.073,PAPER)
    panel('Menu',u+2.342,3.979,2.816,.025,1.079,N)
    for j,word in enumerate(['BASO','MIE','URAT','YAMIN']):
        z=3.221-.262*j
        disc('Titik',u+2.528,3.977,z,.079,.079,N,10)
        letters(word,u+2.954,3.977,z,.501,.101,N,'arialnb.ttf')
    u-=2.485
    graphic('Mangkok',3.975,[(u-.654,2.906),(u-.391,2.473),(u-.162,2.36),
            (u+.236,2.36),(u+.456,2.518),(u+.646,2.906)],N)
    disc('Mangkok',u,3.958,2.926,.653,.211,'b9b4a1',22)
    disc('Kuah',u,3.948,2.933,.578,.184,'a76f36',22)
    for j in range(5):
        disc('Baso',u+.393*cos(j*2.5),3.935-.003*j,2.992+.119*sin(j*2.5),.117,.096,'e8bf8b',9)
    for j in range(3):
        disc('Bawang',u-.292+.26*j,3.905,2.871,.045,.033,'6c8c33',7)
    # Sun-faded perpendicular sign with the small hanging roundel.
    post=45.69
    angle=-1.16
    for d in (-1.149,1.149):
        u,v=post+cos(angle)*d,2.773+sin(angle)*d
        block(u,v,2.297,.086,.091,4.566,INK)
        solid(u,v,.092,.094)
    with facing(post,2.773,0,angle):
        block(0,0,4.055,2.739,.121,1.397,'ad2926')
        for i,word in enumerate(('AYAM BAKAR','PEDAS','HAJI DENO')):
            letters(word,0,-.079,4.416-.359*i,2.189 if i!=1 else 1.131,.253,PAPER,'arialbd.ttf')
        tube('Papan bulat',(0,-.09,2.78),(0,.06,2.78),.461,PAPER,24)
        letters('SUDRAJAT',0,-.097,2.744,.752,.123,N,'georgiab.ttf')
    shade(46.977,1.661,11.91,5.005,6,True)
    tree_pit(46.835,1.678,2.592,1.235,544)
    scooter_at(43.604,.861,1.341,3)
    # Old tree pit between the two driveways.
    for j in range(7):
        u=45.373+j*.411
        r=.156+.152*abs(sin(j*2))
        y=2.388+.376*cos(j*5)
        tube('Batu',(u,y,.036),(u,y,.204),r,'74695a',7,r2=r*.748)
    block(47.66,3.181,.535,.618,.651,.98,'47523a')
    block(47.66,3.181,1.066,.698,.669,.12,'353a32')
    solid(47.66,3.181,.675,.657)


def boutique():
    # Deep forecourt and one continuous upper balcony behind the iron fence.
    x=54.282
    building('sinar-warisan-du',x,12.846,14.883,9.216,7.024,'dfded4','4c4740')
    roof(x,17.285,7.061,15.734,10.089,1.527,'625346')
    block(x,12.016,.314,15.057,1.716,.576,'9e998e')
    for i in range(3):
        block(x-.643,10.429+i*.308,.103+.091*i,4.082,.315,.171+i*.179,'968f82')
    solid(x,11.62,15.057,1.977)
    dark_glass(x,12.733,1.996,14.296,2.718,12,'dedacc')
    dark_glass(x-.003,12.742,5.556,13.976,2.375,10,'e1ddcd')
    for u in row(x,14.743,6):
        block(u,11.909,1.886,.362,.603,3.794,'e2ded0')
        block(u,12.401,5.528,.317,.967,2.985,'dedad0')
    block(x,11.921,3.831,15.225,2.307,.44,'e1ddd5')
    block(x,10.744,3.963,15.236,.094,.584,'f2efe2')
    for z in (4.477,4.89):
        block(x,11.04,z,14.887,.076,.036,'494945')
    for u in row(x,14.798,20):
        block(u,11.04,4.469,.047,.055,.858,D)
    for u in (49.158,54.233):
        block(u,12.577,6.226,1.049,.434,.677,'c5c6bb')
        tube('Kipas',(u-.144,12.331,6.236),(u-.144,12.354,6.236),.243,'62655c',15)
    # Clothes on hangers are visible in the two right-hand windows.
    for u in (56.88,59.779):
        block(u,12.116,2.284,1.977,.058,.043,'71716a')
        for j,t in enumerate(row(u,1.85,9)):
            z=1.257+.26*sin(j*2.49)
            col=['708e97','ba8755','dad7c8','34465e','914b45','b5b2a4'][j%6]
            block(t,12.136,(2.117+z)/2,.188,.217,2.117-z,col)
            tube('Gantungan',(t,12.128,2.106),(t,12.122,2.307),.013,S,5)
            block(t,12.123,2.066,.193,.488,.114,col)
        block(u,11.998,.885,2.103,.419,.558,W)
    for u in (47.658,60.994):
        plant(u,10.904,1.303)
    for j in range(4):
        scooter_at(49.025+j*.943,8.917+.043*cos(j),.257+.099*j,j+3)
    scooter_at(56.572,9.683,.209,1)
    for a,b in ((46.99,50.863),(50.881,54.041),(55.874,58.979),(58.992,62.132)):
        sliding(a,b,4.095,INK,1.611,.051,.158)
    for t in (48.967,51.89):
        block(t,4.22,2.024,.084,.074,3.969,INK)
    block(50.416,4.193,3.28,3.191,.146,1.29,'ded3b9')
    panel('Sinar Warisan',50.416,4.113,3.28,3.088,1.191,'9e3b31')
    letters('SINAR WARISAN',50.416,4.099,3.36,2.742,.32,'ffefd0','arialbd.ttf',.013)
    panel('Garis',50.416,4.095,3.044,1.612,.021,'d6a872')
    shade(61.874,2.778,12.873,5.762,33,True)
    tree_pit(61.874,2.778,1.843,1.582,73)
    for i in range(9):
        u=61.378+.534*sin(i*2.399)
        y=2.739+.788*cos(i*2.399)
        tube('Akar gantung',(u,y,.068),(u+.25,y-.179,4.831+.547*sin(i)),.076,'544139',6,r2=.023)


def coffee():
    # Open steel A-frame, stepped concrete deck and a little circular
    # red-and-white sign. The translucent roof is open at both gables.
    x=67.436
    lots[-1]['terrace']=dict(x=x,width=9.311,steps=2.347,start=2.378,top=3.945,back=11.65,height=.879)
    building('kozi-counter',x,11.561,8.715,5.143,3.496,'714330','4a4138')
    block(x,7.798,.411,9.311,7.702,.736,'80786d')
    block(x,7.798,.821,9.443,7.766,.115,'a9a292')
    for j in range(5):
        h=.175*(j+1)
        block(x,2.538+.311*j,h/2,2.347,.32,h,'948e82')
        block(x,2.382+.311*j,h-.028,2.358,.037,.053,'aea597')
    for s in (-1,1):
        block(x+s*2.893,3.846,.496,3.432,.229,.884,'888275')
        solid(x+s*2.893,3.846,3.432,.229)
        solid(x+s*4.452,7.822,.283,7.722)
    # A continuous slender ridge and alternating clear/translucent strips.
    for side in (-1,1):
        for j in range(11):
            y0,y1=3.426+.843*j,3.426+.843*(j+1)
            pts=[pos(x+side*d,y,z) for d,z,y in [(0,5.977,y0),(4.887,2.63,y0),
                                                  (4.887,2.63,y1),(0,5.977,y1)]]
            sheet('Atap bening',pts,[(0,1,2,3) if side==1 else (3,2,1,0)],
                 'a09d87' if j%4==0 else 'bdc2b8','Matte' if j%4==0 else 'Glass')
        for i in range(5):
            u=i*1.222
            block(x+side*u,8.042,5.989-u*.685,.111,9.42,.109,'393b37')
        for y in (3.519,5.849,8.179,10.509,12.639):
            tube('Kuda-kuda',(x,y,5.923),(x+side*4.936,y,2.541),.104,INK,5)
            block(x+side*4.287,y,1.98,.118,.132,2.955,INK)
            tube('Skur',(x+side*4.287,y,2.246),(x+side*3.255,y,3.682),.061,INK,5)
        for z in (1.264,1.867):
            block(x+side*4.289,7.991,z,.057,8.909,.057,INK)
        for y in row(7.936,8.78,14):
            block(x+side*4.291,y,1.346,.046,.042,.987,INK)
        for y in (6.164,8.627):
            u=x+side*2.586
            counter(u,y,.864,2.051,.812,.779,'906644')
            for i in (-1,1):
                counter(u,y+i*.676,.869,1.854,.348,.443,'715842')
            solid(u,y,2.058,1.759)
    for y in (4.077,8.676):
        for j in range(14):
            def light(t):
                return (x-3.66+t*7.32,y,3.433-.541*sin(pi*t))
            p=light(j/14)
            tube('Lampu gantung',p,light((j+1)/14),.017,INK,5)
            u,v,z=p
            block(u,v,z-.044,.036,.043,.104,INK)
            tube('Lampu',(u,v,z-.17),(u,v,z-.074),.063,'ffe9b2',7,'Lights',.042)
    counter(x,10.871,.86,7.876,.73,1.097,'936745')
    block(x,10.837,1.336,7.827,.637,.943,'724737')
    solid(x,10.884,7.861,.811)
    for u in row(x,7.724,45):
        block(u,10.502,1.365,.086,.043,.952,'976448')
    for v in (2.504,3.187):
        block(x,11.384,v,5.81,.435,.067,'7f5e3c')
        for u in (x-1.959,x+.356):
            drinks(u,11.187,v+.041,8)
    block(x+1.843,10.851,2.259,1.045,.542,.594,'48473f')
    block(x+1.843,10.743,2.318,1.064,.357,.114,'a39e93')
    for i in range(6):
        u=x-3.395+i*1.376
        tube('Bangku',(u,10.053,.894),(u,10.053,1.517),.057,D,7)
        tube('Dudukan',(u,10.053,1.505),(u,10.053,1.593),.207,BAMBOO,10)
    # Freestanding enamel coffee sign beside the stair.
    u=x+2.07
    for s in (-1,1):
        tube('Kaki papan',(u+s*.473,3.551,.867),(u+s*.144,3.847,2.117),.033,'ae4031',6)
    tube('Neon',(u,3.487,1.736),(u,3.761,1.736),.657,'d1d9e4',40,'Satin')
    disc('Merah',u,3.472,1.736,.593,.593,'c72b26',36)
    disc('Putih',u,3.46,1.752,.431,.426,'efece1',36)
    letters('KOZI',u,3.436,1.698,.524,.14,'4f3033','arialbd.ttf',.012)
    for j in range(2):
        for i in range(9):
            def wave(t):
                return (u-.186+t*.372,3.439,1.871+.024*sin(t*tau)+.035*j)
            tube('Kopi',wave(i/9),wave((i+1)/9),.012,R,4)
    plant(x+3.717,4.306,1.609,.882)
    plant(x-3.811,4.242,1.097,.882)
    tree_pit(65.399,1.293,1.265,.741,413)
    shade(65.399,1.293,11.161,4.783,13)
    shade(71.733,2.631,9.938,4.394,14)
    scooter_at(69.397,1.707,.407,0)
    block(71.922,9.582,1.963,.147,10.261,3.917,'824e3b')
    for z in (.454,.697,1.133,2.263):
        block(71.829,9.578,z,.041,10.227,.032,'764030')
    for j in range(4):
        plant(70.778,5.249+j*1.522,1.651+.439*sin(2*j),.879)
    for j in range(6):
        plant(63.601,5.211+j*1.022,1.22+.63*cos(j),.879)


def bank_side(base):
    with frontage(base,'warung-bca','Warung BCA Dipati Ukur',START,DRIVE,27.166,18):
        bank_stalls()
        bank_gate()
    with frontage(base,'haji-deno','Ayam Bakar H. Deno & Baso Haji Sudrajat',DRIVE,EATERY,40.548,18):
        twin_stall()
        deno()
    with frontage(base,'sinar-warisan','Sinar Warisan',EATERY,GARDEN,54.928,22):
        boutique()
    with frontage(base,'kozi-du','Kozi Dipati Ukur',GARDEN,END,67.436,17):
        coffee()
