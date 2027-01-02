"""Dipati Ukur, Singa Perbangsa to the motorcycle court at Monju.
Blender metres in the DU_HASANUDIN frame. +X points towards Singa.
"""
import sys
from contextlib import contextmanager
from statistics import mean
from math import atan2, ceil, cos, hypot, pi, sin, tan, tau
from pathlib import Path
from random import Random

sys.path.insert(0, str(Path(__file__).parent))
from dago_kit import (A, B, C, D, H, K, N, R, S, W, block, box, disc, front,
                      graphic, label, leaves, lots, panel, panes, part, pos,
                      roof, row, solid, tube)
from dago_frontage import no_parking
from dipati_corner import Return, lamp
from dipati_gardens import banyan, bars, clipped
from dipati_pager import globe
from juanda_street import (bikes, building, cable, cone, dark_glass, export_street,
                           facing, oriented_site, parked, parking, plot)
from pasupati_kyai import HALF_DU, vent
from pasupati_warung import cart, counter, scooter_at, shade, stool, utility_pole

HEADING = atan2(70.53, 95.92)
TURN = atan2(62.06, 99.87)-HEADING
L = hypot(99.87, 62.06)
CORNER = Return(-1, HEADING-atan2(51.35, 71.38), 4.2, 3.96, 38)
END = hypot(95.92, 70.53)+CORNER.tangent
DEPTH = 38
CREAM, SALMON, BRONZE = 'eee4c9','ad6954','674439'


def pavement(left,right,gates,corner):
    """Same variable road edge as roadHalfWidthAt. Mitre both sides of the kink."""
    w = right-left
    def point(x,y,z):
        t = max(0, 1-(L+left+x)/36)
        extra = 3.1*t*t*(3-2*t)
        y += extra*max(0,1-max(0,y-2.28)/4)
        if (right==0 and abs(x-w)<1e-6) or (left==0 and x==0):
            x += (1 if left==0 else -1)*(HALF_DU+y)*tan(-TURN/2)
        return pos(x,y,z)

    def tile(a,b,c,d,z,paint):
        part('Ubin',[point(a,c,z),point(b,c,z),point(b,d,z),point(a,d,z)],
             [(0,1,2,3)],paint)

    edges = {0,w}
    edges.update(x for gate in gates for x in gate)
    if left+L<36:
        edges.update(m-left-L for m in range(7,37) if 0<m-left-L<w)
    cuts=sorted(edges)
    for a,b in zip(cuts,cuts[1:]):
        drive=any(start<=a and b<=end for start,end in gates)
        # Overlap adjacent edges beneath the surface to hide quantisation seams.
        block((a+b)/2,DEPTH/2,-.155,b-a+.15,DEPTH,.112,'766e61')
        tile(a,b,-.024,2.29,.014,'777066')
        tile(a,b,2.28,CORNER.radius if corner else 6.3,.008,'958d80' if drive else '806e58')
        if not corner:
            is_campus = lots[-1]['id'] in ('mm-unpad','pelataran-unpad','aula-du')
            if is_campus:
                tile(a,b,6.28,15.7,.009,'918b80')
                tile(a,b,15.69,DEPTH,.005,'797f61')
            else:
                tile(a,b,6.28,DEPTH,.009,'918b80')
        if drive:
            tile(a,b,.02,6.3,.018,'b1a999')
            for j in range(4):
                tile(a,b,3.36+j*.073,3.396+j*.073,.024,D)
        else:
            tile(a,b,2.98,3.52,.014,'423d37')
            tile(a,b,2.91,3.01,.031,'a7a296')
            tile(a,b,3.49,3.67,.032,'736f67')
            tile(a,b,1.09,1.39,.035,'d3ac59')
            for j in range(3):
                tile(a,b,1.14+j*.081,1.162+j*.081,.04,'ebc778')
    n=ceil(w/.56)
    for i,x in enumerate(row(w/2,w,n)):
        a,b=w*i/n,w*(i+1)/n
        if any(start<=x<=end for start,end in gates):
            continue
        p,q=point(a,.08,0),point(b,.08,0)
        with facing((p.x+q.x)/2,(p.y+q.y)/2-front,0,atan2(q.y-p.y,q.x-p.x)):
            block(0,0,-.055,(q-p).length+.002,.169,.188,W if i%2 else '383838')
        hue=('c7c0b2','b7afa0','918d84','aba49a','dad4c5','b5ab9c')[i%6]
        for c,d in ((.167,1.08),(1.4,2.27)):
            tile(a,b-.01,c,d,.025,hue)
            if i%4==1:
                tile(a,b-.32,c,d,.03,'ae7161')


@contextmanager
def site(key,left,right,gates=(),title='',entry=None,corner=False):
    angle = TURN if right<=0 else 0
    w=right-left
    x=(left+right)/2*cos(angle)-HALF_DU*sin(angle)
    y=(left+right)/2*sin(angle)+HALF_DU*cos(angle)-front
    plot(key,x-w/2,x+w/2,title,x if entry is None else x+entry-w/2,DEPTH,pavement=False)
    lots[-1]['side']=dict(back=y,angle=angle,start=left,end=right,street='Jl. Dipati Ukur',curb=-1)
    with oriented_site(x-w/2*cos(angle),y-w/2*sin(angle),angle):
        pavement(left,right,gates,corner)
        if corner:
            CORNER.pave(w,DEPTH,side_fence=False)
        yield w
        # Return the campus wall behind the two driveways and motor court.
        x0 = (DEPTH+HALF_DU)*tan(-TURN/2) if left==0 else 0
        x1 = w-((DEPTH+HALF_DU)*tan(-TURN/2) if right==0 else 0)
        if corner:
            x1 += 1+(DEPTH-6.8)*tan(CORNER.skew)
        spans = () if key in ('mm-unpad','pelataran-unpad','aula-du') else ((x0, x1),)
        for a,b in spans:
            if b > a:
                block((a+b)/2,DEPTH-.086,1.17,b-a+.05,.197,2.46,'a49b86')
                solid((a+b)/2,DEPTH-.086,b-a,.197)
        # Loose stone between the tiled path and the open channel.
        rng=Random(round(left*100))
        for i in range(round(w*1.34)):
            u=rng.uniform(.6,w-.6)
            if u+left+L<36 or any(a-.1<u<b+.1 for a,b in gates):
                continue
            v=rng.uniform(2.37,2.88)
            with facing(u,v,0,rng.random()*pi):
                block(0,0,.027,rng.uniform(.052,.187),.085,rng.uniform(.052,.128),
                      rng.choice(['817562','9f8668','6e655d','ac9f8a']))


def tag(x,y,z,seed):
    rng=Random(seed)
    ink=rng.choice([K,'252225','242124','75302c','332d32','4b4545','ae8534'])
    vs,fs=[],[]
    def stroke(path):
        for (a,b),(u,v) in zip(path,path[1:]):
            r=.018/hypot(u-a,v-b)
            dx,dz=(v-b)*r,(a-u)*r
            i=len(vs)
            vs.extend(pos(x+s,y,z+t) for s,t in
                      [(a+dx,b+dz),(u+dx,v+dz),(u-dx,v-dz),(a-dx,b-dz)])
            fs.append((i,i+1,i+2,i+3))
    for i in range(rng.randint(3,6)):
        u=i*.403
        h=rng.uniform(.19,.48)
        if rng.random()<.62:
            stroke([(u+.26*cos(t)+.09*sin(t),h*sin(t)+.07*cos(3*t))
                    for t in (j*.36 for j in range(21))])
        else:
            stroke([(u-.21,h*.57),(u+.24,h),(u-.1,-h),(u+.09,.11),(u+.4,-.28)])
    stroke([(-.29,-.51),(.68,-.39),(1.76,-.39),(2.03,-.49)])
    part('Cat semprot',vs,fs,ink)


def hoarding(length,seed):
    rng=Random(seed)
    block(length/2,0,.282,length+.04,.32,.651,'706b62')
    solid(length/2,0,length,.33)
    n=ceil(length/.86)
    for i,x in enumerate(row(length/2,length,n)):
        w=length/n
        h=1.64+rng.uniform(-.06,.09)
        paint=rng.choice(['b5b2a7','bbb7a9','c4c0b9','c8c4b9','aaa79e'])
        box('Seng',x,0,.58+h/2,w+.005,.088,h,paint,'Satin')
        for u in row(x,w,5):
            block(u,-.051,.58+h/2,.044,.032,h,'918d84')
        if rng.random()<.44:
            for j in range(6):
                a=x-w*.5+w*j/6
                graphic('Karat',-.071,[(a,.58),(a+w/6,.58),(a+w/9,.59+rng.random()**3*.38)],'8b5d44')
        if i%7==1:
            panel('Selebaran',x,-.073,1.68,.19,.24,'ded7c8')
            panel('Cetak',x,-.075,1.72,.17,.058,'416775')
        if i%3==0 and x+2.1<length:
            tag(x,-.081,1.27+rng.uniform(-.12,.16),seed+i)


def fenced_land(w):
    with oriented_site(0,4.42,0):
        hoarding(w-1,71)
    with oriented_site(w-1,4.42,atan2(2.38,2)):
        hoarding(hypot(2,2.38),82)
    with oriented_site(w+1,6.8,pi/2-CORNER.skew):
        hoarding(DEPTH-6.8,95)
    block(w/2,21.4,.014,w,33.47,.005,'676b42')
    for i,x in enumerate(row(w/2,w-4,7)):
        shade(x,8+3*(i%2),10+i%4,4.3,221+i)
        shade(x,22+sin(i)*4,13+i%5,5.7,511+i)
        for j in range(4):
            leaves(x+2*cos(i+j),6.8+j,2.23+j*.45,2.5,1.96)
    for i,x in enumerate([3,10,17,24,31,38,44,52]):
        if i in (2,6):
            banyan(x,2.43,11.6,701+i,ivy=True)
        else:
            shade(x,.79,6.8+sin(i),2.26,101+i)
    lamp(w-3.1,.53)
    block(w-3.1,1.19,4.1,.073,1.25,2.26,D)
    with facing(w-3.055,1.19,4.1,pi/2):
        panel('Iklan',0,0,0,1.18,2.16,H)
        for i,s in enumerate(['SPACE','AVAILABLE']):
            label(s,0,-.02,.24-i*.18,.96,.143,D)
    for i,x in enumerate([4.2,19.5,36.5,w-5.9]):
        shade(x,15.43+i,13.5+i,6.84,878+i)
    clipped(w-13,w-.64,5.34,2.6)
    no_parking(26.2,.46)
    cable(.24,w/2,2.49,6.36)
    cable(w/2,w-.16,2.49,6.36)
    utility_pole(w-.16,2.49,7.1)
    for i in range(3):
        shade(w+2.25,10+i*8,8.7,2.91,422+i)


def crest(x,y,z,r,mono=False):
    # Layered shield, twin wings, torch and spoked wheel.
    gold,blue,red=('b3a88e','37332d','675a49') if mono else ('daa946','304769','922d38')
    def shape(points,d,c):
        graphic('Unpad',y-d,[(x+u*r,z+v*r) for u,v in points],c)
    shape([(0,1),(-.97,.39),(-.82,-.39),(-.56,-.87),(0,-.96),
           (.56,-.87),(.82,-.39),(.97,.39)],0,gold)
    for s in (-1,1):
        for i in range(4):
            b=i*.137
            shape([(s*(.71-b*.48),.4-b),(s*(.72-b*.3),-.18-b*.66),
                   (s*.45,-.56-b*.27),(s*.09,-.66-b*.24),(s*.41,-.41-b*.49)],.01+i*.006,
                  blue if i%2==0 else C)
    shape([(-.16,.35),(.04,.79),(.07,.58),(.18,.4),(.06,.22),
           (.23,.18),(.04,.1),(.02,-.19),(-.055,-.19),(-.08,.16)],.03,red)
    for i,(size,paint) in enumerate([(.287,red),(.227,gold),(.105,red)]):
        disc('Cakra',x,y-.04-i*.006,z-r*.29,r*size,r*size,paint,16)
    for i in range(8):
        t=i*pi/4
        shape([(0,-.29),(.24*cos(t),.24*sin(t)-.29),
               (.24*cos(t+.25),.24*sin(t+.25)-.29)],.06,red)


def plaque(x,doctoral):
    block(x,4.57,1.07,5.05,.47,2.18,'bbb39e')
    box('Granit',x,4.315,1.23,4.73,.086,1.62,'1b1c1e','Satin')
    crest(x,4.255,1.66,.342,True)
    words=['PROGRAM STUDI DOKTOR ILMU MANAJEMEN','FAKULTAS EKONOMI DAN BISNIS'] if doctoral else ['MAGISTER MANAJEMEN']
    words.append('UNIVERSITAS PADJADJARAN')
    for i,word in enumerate(reversed(words)):
        label(word,x,4.243,.632+i*(.236 if doctoral else .35),
              min(4.35,len(word)*.154),.169 if doctoral else .219,'c8bda2','arialbd.ttf',.012)


def banner(x):
    block(x,4.73,3.58,4.42,.074,1.58,'193565')
    for s in (-1,1):
        tube('Spanduk',(x+s*2.26,4.74,.03),(x+s*2.26,4.74,4.52),.032,D,6)
        for j in range(3):
            block(x+s*(1.82+j*.12),4.682,3.58,.029,.015,1.39,'466195')
    block(x,4.68,4.24,1.21,.024,.204,W)
    label('Unpad',x,4.651,4.24,.65,.146,N)
    for i,word in enumerate(['PARKIR','R2 & R4','PENGELOLA','UNPAD']):
        label(word,x,4.666,3.96-i*.289,[1.63,1.86,2.59,1.47][i],.234,W if i%2==0 else 'ffc965')


def car_row(x,y,n,seed):
    parking(x,y,n)
    for i,u in enumerate(row(x,2.62*n,n)):
        if (i+seed)%7!=0:
            parked(u,y-.23,('202327','dbdad1','525863','eff0ec','333338','8b999d')[(i+seed)%6],
                   pi if i%3==0 else 0,4.32)


def management():
    car_row(16.65,11.01,5,4)
    car_row(35.76,11.01,5,1)
    bars(9.5,46.67,4.62,1.96,'774738',sill=.84,base='44403e',pitch=.178)
    for x in row(28.08,37.17,9):
        block(x,4.61,.85,4.14,.327,.139,'bbb09e')
    for i in range(10):
        u=9.5+4.13*i
        block(u,4.62,1.03,.53,.48,2.12,'4a4543')
        block(u,4.37,1.06,.18,.06,1.79,'b7aa8a')
        block(u,4.62,2.11,.64,.62,.14,C)
        if i%3==0:
            globe(u,4.62,2.39)
    plaque(38.36,True)
    plaque(16.04,False)
    for x in (39.82,43):
        block(x,5.6,2.12,.075,.079,4.23,BRONZE)
    block(41.41,5.6,3.66,3.67,.11,1.33,'ab9c82')
    panel('Enamel',41.41,5.529,3.66,3.58,1.247,'ddd5bf')
    for i,s in enumerate(['PROGRAM MAGISTER MANAJEMEN','UNIVERSITAS PADJADJARAN','JL. DIPATI UKUR 46 BANDUNG']):
        label(s,41.41,5.507,4-i*.317,3.15,.142,D)
    for u,s in [(46.66,-1),(51.43,1)]:
        block(u,4.4,.79,.4,.45,1.65,'514c43')
        with oriented_site(u,4.42,pi/2+s*.065):
            bars(0,2.14,0,1.93,S,sill=0,pitch=.105)
    bars(.43,2.89,4.59,1.86,BRONZE,sill=.82)
    bars(2.89,3.56,4.64,1.7,D,sill=0)
    bars(8.82,9.51,4.64,1.7,D,sill=0)
    banner(6.19)
    # Confer depth on the basalt plinth below the painted metal bars.
    rng=Random(483)
    for j in range(3):
        for i in range(78):
            u=9.8+i*.461+j%2*.211
            panel('Batu',u,4.496,.147+j*.26,.447,.246,
                  rng.choice(['605952','514f4b','4e4743','625d55','534f4c']))
    banyan(31.46,2.54,12.7,298)
    shade(20,2.45,9.46,3.56,516)
    shade(12,7.1,10.36,4.31,422)
    for i,x in enumerate([13,23.8,39.7,41.6,43.2]):
        leaves(x,13,1.43,1.17,1.34)
        if i>=3:
            leaves(x,13,3.38,1.01,2.53)
    no_parking(25.1,.42)
    cable(.45,25.91,2.49,6.36)
    cable(25.91,51.74,2.49,6.36)
    cart(10.92,3.26,[['KUPAT','TAHU'],['BUBUR','AYAM']],A)
    for i in range(3):
        stool(13.1+i*.61,3.65,B if i!=1 else R)


def boundary(a,b):
    n=round((b-a)/4.3)
    solid((a+b)/2,4.62,b-a,.31)
    for x in row((a+b)/2,b-a,n):
        span=(b-a)/n
        block(x,4.62,.23,span,.267,.52,CREAM)
        block(x,4.487,.139,span,.048,.119,'b9ae99')
        block(x,4.62,1.449,span,.29,.265,CREAM)
        block(x,4.62,1.576,span,.368,.069,'f4ecd7')
        for u in row(x,span,10):
            block(u,4.62,.89,span/10-.179,.194,.912,CREAM)
    for i in range(n+1):
        u=a+(b-a)*i/n
        block(u,4.62,.876,.392,.394,1.819,SALMON)
        tube('Kepala',(u,4.62,1.785),(u,4.62,1.977),.301,'cf8f6c',4,r2=.036)


def umbrella(x,y,c,r=1.14):
    solid(x,y,.088,.088)
    tube('Payung',(x,y,.016),(x,y,2.69),.027,D,6)
    for i in range(12):
        def p(j,f,z):
            return pos(x+r*f*cos(tau*j/12),y+r*f*sin(tau*j/12),z)
        vs=[p(i,0,2.69),p(i,.68,2.49),p(i+1,.68,2.49),
            p(i,1,2.16),p(i+1,1,2.16),p(i+.5,.967,2.04)]
        part('Payung',vs,[(0,1,2),(1,3,4,2),(3,5,4)],c if i%3 else 'dfdac6')


def yard(w):
    boundary(0,w-.43)
    car_row(10,8.07,6,5)
    car_row(11.27,16.72,7,2)
    building('pos-unpad',w-4.74,6.2,3.15,2.93,2.89,'ac957b')
    roof(w-4.74,7.68,2.999,4.63,4.5,1.24,'744635')
    panes(w-4.74,6.196,1.68,2.64,1.39,3,1,BRONZE)
    with facing(w-3.165,7.68,0,pi/2):
        panes(0,0,1.68,2.19,1.39,3,1,BRONZE)
    for i,x in enumerate([.95,15.35,23.42]):
        banyan(x,7.7 if i==2 else 2.57,11.92+i,614+i)
    lamp(w-11,.57)
    cable(1.92,w+.47,2.49,6.36)
    cart(w-7.04,3.25,[['LONTONG','KARI'],['KOPI','SUSU']],W)
    umbrella(w-9.45,3.29,'b4c9dc')
    counter(w-9.45,3.29,0,1.49,.71,.83)
    for i in range(4):
        stool(w-12.32+i*.539,3.23,B)


def hall():
    boundary(0,24)
    boundary(31,54)
    bars(24,25.02,4.62,1.57,K,sill=0)
    bars(29.99,31,4.62,1.57,K,sill=0)
    banner(27.5)
    cone(29.58,5.43)
    car_row(40.84,9.26,6,3)
    car_row(15.83,9.31,5,1)
    for i,u in enumerate([8.65,16.51,37.39,46.52]):
        shade(u,2.51,8.89+i*.76,3.76,829+i)
    umbrella(6.28,3.17,'c45746',1.02)
    cart(21.79,3.18,[['SUSU','JAHE'],['ROTI','BAKAR']],A)
    scooter_at(9.83,2.58,-1.29,1)
    no_parking(11.3,.61)
    cable(3.5,23.36,2.49,6.36)
    cable(23.36,55.92,2.49,6.36)


def directions():
    # Read from the divided approach, over the near lane.
    tube('Galvanis',(1.46,3.69,-.08),(1.46,3.69,7.45),.145,'858582',10,r2=.106)
    solid(1.46,3.69,.29,.29)
    with facing(1.46,3.69,0,-pi/2):
        for z in [5.69,7.05]:
            tube('Penyangga',(0,0,z),(4.17,0,z),.074,S,8)
        block(2.31,-.114,6.39,3.88,.096,2.57,S)
        panel('Penunjuk arah',2.31,-.175,6.39,3.82,2.51,'14745b')
        block(2.31,-.19,6.74,3.85,.02,.031,W)
        for i,s in enumerate(['SURAPATI / GD. SATE','CICAHEUM','IR. H. DJUANDA / DAGO',
                              'ITB / TAMAN SARI','BALAI KOTA','PASTEUR / JAKARTA']):
            width=min(2.86,.151*len(s))
            label(s,.55+width/2,-.202,7.41-i*.399-(.073 if i>=2 else 0),width,.233,W)
        for i,z in enumerate([7.15,5.94]):
            arrow=[(-.083,-.31),(.083,-.31),(.083,.013),(.29,.013),(0,.33),(-.29,.013),(-.083,.013)]
            graphic('Arah',-.204,[(3.78+(v if i else u),z+(-u if i else v)) for u,v in arrow],W)


def motorcourt():
    bars(0,25,7.18,1.78,D,sill=.397,pitch=.211)
    with oriented_site(25,4.62,pi/2):
        bars(0,2.56,0,1.76,D,sill=.352,pitch=.208)
    for y in [.77,1.19,1.62]:
        block(12.5,7.16,y,25,.028,.025,D)
    with oriented_site(0,7.18,pi/2):
        bars(0,28.67,0,1.7,D,sill=.38,pitch=.192)
    for u in [0,5,10,15,20,25]:
        block(u,7.18,.943,.313,.317,1.91,'927666')
        tube('Kepala',(u,7.18,1.88),(u,7.18,2.04),.241,C,4,r2=.027)
    for i,u in enumerate([3.2,11.54,19.7]):
        shade(u,28+cos(i)*3,12+sin(i),5.72,472+i)
        clipped(u-2.92,u+3.13,35.66,2.69)
    for j in range(3):
        bikes(10.4+j*.47,8.71+2.81*j,21)
    for i,x in enumerate([4,14,22]):
        banyan(x,18.03,14+i,329+i,ivy=True)
    shade(16.94,3.47,10.58,4.78,99)
    shade(21.83,2.31,9.28,3.18,91)
    lamp(11.67,2.43)
    cable(3.8,28.5,3.89,6.36)
    directions()
    # Snack stall under a peaked blue flysheet at the end of the wire fence.
    x,y=2.42,5.66
    for s in [-1,1]:
        for t in [-1,1]:
            block(x+s*1.42,y+t*1.32,1.23,.053,.054,2.44,S)
    solid(x,y,2.84,2.64)
    block(x,y,2.41,3.03,2.87,.264,'5286ae')
    label('AIR MINERAL',x,y-1.46,2.41,1.79,.18,H)
    vs=[pos(x+u*f,y+v*f,z) for f,z in [(1,2.54),(.51,2.94),(.032,3.86)]
        for u,v in [(-1.51,-1.43),(1.51,-1.43),(1.51,1.43),(-1.51,1.43)]]
    for i in range(4):
        part('Terpal',vs,[(i,(i+1)%4,(i+1)%4+4,i+4),(i+4,(i+1)%4+4,(i+1)%4+8,i+8)],
             ('659dc5','4c789e','587da4','80b6cf')[i])
    cart(x,y,[],W)
    for j,u in enumerate(row(x,1.72,11)):
        for i in range(5):
            panel('Renceng',u,y-.53,1.15+i*.164,.136,.149,
                  ['c74938','efc155','7ca679','e1d6bc','5e91b4'][(j+j//2+i//4)%5])
    umbrella(6.07,5.71,'528e38',1.31)
    counter(6.07,5.71,0,1.62,.82,.91)
    for i in range(4):
        stool(7.48+i*.53,6.34,'287b6a')
    for u in [10.94,13.16]:
        block(u,5.58,.156,1.81,.57,.258,'bb4327')
        block(u,5.58,.498,1.76,.32,.62,'cf482d')
        for i in range(3):
            block(u+(i-1)*.496,5.41,.674,.213,.035,.133,W)
        solid(u,5.58,1.81,.57)


# Coordinates traced from the user's marked Earth view. The origin is the DU
# bend and the second point follows the DU centreline. The scale is estimated
# from the round Taman 1 forecourt, then held fixed for the entire campus.
DU_BEND_PIXEL = (177,448)
DU_AXIS_ANGLE = atan2(510-448,815-177)
METRES_PER_PIXEL = .224
CAMPUS_BOUNDARY = [(256,306),(691,50),(878,369),(718,455),(638,463),(268,379)]
CAMPUS_BLOCKS = [
    ('aula-unpad',[(349,282),(483,218),(548,351),(420,413)],
     'AULA UNIVERSITAS PADJADJARAN',13.15,'ddd1b5','a69f92'),
    ('magister-unpad',[(483,218),(558,181),(622,315),(548,351)],
     'MAGISTER MANAJEMEN',15.25,'d0c5ab','58524a'),
    ('doktor-manajemen-unpad',[(558,181),(677,138),(746,274),(624,319)],
     'DOKTOR ILMU MANAJEMEN',14.85,'aba89e','514c46'),
    ('cisral-unpad',[(610,334),(753,268),(808,355),(672,433)],
     'CISRAL UNPAD',9.9,'b7a78f','795849'),
]


def earth_point(pixel):
    px,py=pixel
    dx=(px-DU_BEND_PIXEL[0])*METRES_PER_PIXEL
    dy=(DU_BEND_PIXEL[1]-py)*METRES_PER_PIXEL
    along=dx*cos(DU_AXIS_ANGLE)-dy*sin(DU_AXIS_ANGLE)-L
    inward=dx*sin(DU_AXIS_ANGLE)+dy*cos(DU_AXIS_ANGLE)
    return along*cos(TURN)-inward*sin(TURN),along*sin(TURN)+inward*cos(TURN)


def rotated_block(key,pixels,title,h,wall,tile):
    corners=[earth_point(pixel) for pixel in pixels]
    x,y=[mean(axis) for axis in zip(*corners)]
    a,b,c,d=corners
    direction=(b[0]-a[0]+c[0]-d[0],b[1]-a[1]+c[1]-d[1])
    angle=atan2(direction[1],direction[0])
    w=hypot(*direction)/2-.61
    depth=(hypot(d[0]-a[0],d[1]-a[1])+hypot(c[0]-b[0],c[1]-b[1]))/2-.61
    n=ceil(w/5.6)
    with oriented_site(x,y,angle):
        face=-depth/2
        building(key,0,face,w,depth,h,wall,tile)
        hip=2.75 if key=='aula-unpad' else 2.82
        roof(0,0,h+.17,w+.66,depth+.63,hip,tile)
        if key=='aula-unpad':
            block(0,0,h+hip+.18,5.78,4.06,.35,'706958')
            box('Skylight',0,0,h+hip+.41,5.61,3.91,.19,'74838b','Satin')
            for u in row(0,5.38,5):
                block(u,0,h+hip+.52,.09,3.98,.056,'b9b7ac')
        for floor in range(round(h/3.5)):
            level=2.01+floor*3.45
            for j,u in enumerate(row(0,w-1.44,n)):
                if key=='aula-unpad':
                    dark_glass(u,face-.041,level,w/n-.67,1.76,4,'473e35')
                else:
                    panes(u,face-.015,level,w/n-1.64,1.72,2,2,'d4cbb8')
                    if (floor+j)%4==2:
                        vent(u,face-.16,level-1.07)
            block(0,face-.14,level+1.44,w+.11,.55,.18,
                  '8e8980' if key=='aula-unpad' else '68645a')
        for side in (-1,1):
            with facing(side*(w/2+.015),0,0,side*pi/2):
                for u in row(0,depth-2.2,ceil(depth/4.75)):
                    for z in [2.01,5.46,8.91]:
                        panes(u,0,z,2.15,1.58,2,1,'8e826f')
        block(0,face-.198,3.42,min(w-.38,12.66),.29,.73,'514c42')
        label(title,0,face-.36,3.42,min(w-.62,11.8),.43,W)
        if key=='magister-unpad':
            block(w/2-1.6,face-.22,h*.54,2.76,.44,h*1.08,'75697c')
            crest(w/2-1.6,face-.45,h*.84,.83)


def campus_from_aerial():
    outline=[earth_point(pixel) for pixel in CAMPUS_BOUNDARY]
    left=min(x for x,y in outline)
    right=max(x for x,y in outline)
    near=min(y for x,y in outline)
    depth=max(y for x,y in outline)-near
    plot('tapak-unpad',left,right,depth=depth,pavement=False)
    lots[-1]['side']=dict(back=near-front,angle=0,start=left,end=right,street='Jl. Dipati Ukur',curb=-1)
    with oriented_site(0,-front,0):
        part('Pelataran Unpad',[pos(x,y,.023) for x,y in outline],[tuple(reversed(range(len(outline))))],'8c8373')
        for key,pixels,title,h,wall,tile in CAMPUS_BLOCKS:
            rotated_block(key,pixels,title,h,wall,tile)
        for i,pixel in enumerate([(288,346),(331,307),(410,255),(469,199),
                                  (555,155),(603,132),(674,83),(720,139),
                                  (760,196),(800,268),(831,334),(759,398),
                                  (615,424),(547,398),(465,420)]):
            x,y=earth_point(pixel)
            shade(x,y,9.9+(i%4)*.91,3.4+(i%5)*.28,419+i)
        for i,pixel in enumerate([(296,363),(340,367),(350,383),(375,396)]):
            x,y=earth_point(pixel)
            parked(x,y,('bbbcb3','41474b','697581','dbd8cb')[i],TURN,4.31)


if __name__ == '__main__':
    with site('seng-singa',51.5,END,corner=True) as w:
        fenced_land(w)
    with site('mm-unpad',0,51.5,[(2.9,9.5),(46.67,51.5)],'Magister Manajemen Unpad',6.19):
        management()
    with site('pelataran-unpad',86-L,0) as w:
        yard(w)
    with site('aula-du',32-L,86-L,[(24,31)],'Aula Unpad Dipati Ukur',27.5):
        hall()
    with site('parkir-monju',7-L,32-L):
        motorcourt()
    campus_from_aerial()
    export_street('Unpad',(-65,-8,4.2),(-54,32,8),26,50)
