"""Local parcel details shared by the Ganesa and Simpang Dago shop fronts."""
from math import ceil, cos, pi, sin, tau

from dago_kit import (A, C, D, H, K, R, S, W, block, disc, graphic, letters, lot,
                      lots, panel, row, solid, tube)
from juanda_street import court, facing, strip, walk


def frontage(key, start, end, title='', *, depth=32, entry=0, west=False, rear_wall=True):
    """Use the parcel centre as x=0. Positive y goes into the site from the property line."""
    lot(key, start, end, title, depth, entry, west, street=True)
    lots[-1]['buildings'] = []
    half = (end-start)/2
    walk(-half, half, -4.05 if west else -5.7)
    court(-half, half, depth)
    strip('Jalur pemandu', -half, half, -1.26, .27, .024, 'd8bd82')
    for v in (-1.22,-1.15,-1.08):
        strip('Rusuk pemandu', -half, half, v, .022, .027, 'e8cf95')
    if rear_wall:
        block(0, depth-.11, 1, 2*half, .2, 2.25, 'aba699')
        solid(0, depth-.11, 2*half, .2)
    return half


def post(x,y,h,c=D,r=.07):
    tube('Tiang',(x,y,0),(x,y,h),r,c,8,r2=r*.81)
    tube('Kaki',(x,y,.01),(x,y,.19),r*1.72,K,8,r2=r*1.4)
    solid(x,y,2*r,2*r)


def wire(a,b,y=-.51,z=5.43):
    for j in range(2):
        line = [(a+(b-a)*i/9,y+.097*j,z+.214*j-(.23+j*.17)*sin(i*pi/9)) for i in range(10)]
        for p,q in zip(line,line[1:]):
            tube('Kabel',p,q,.017,K,4)


def no_parking(x,y,notice=False):
    post(x,y,3.79,S,.047)
    tube('Cakram',(x,y-.088,3.395),(x,y-.035,3.395),.416,R,36)
    disc('Putih',x,y-.092,3.395,.349,.349,W,36)
    letters('P',x,y-.097,3.395,.29,.449,K)
    graphic('Garis larangan',y-.103,[(x-.315,3.616),(x-.261,3.683),(x+.32,3.18),(x+.262,3.112)],R)
    if notice:
        block(x,y-.062,2.62,.54,.04,.605,C)
        for i,word in enumerate(['SAMPAI','RAMBU','BERIKUT']):
            letters(word,x,y-.089,2.803-.179*i,.464,.128,K,'arialnb.ttf')
        block(x,y-.068,1.955,.91,.053,.59,W)
        panel('Perhatian',x,y-.099,2.137,.91,.191,'eca544')
        letters('PERINGATAN',x,y-.11,2.126,.755,.127,K)
        for i,word in enumerate(['KAWASAN BEBAS','KABEL UDARA','SERAT OPTIK']):
            letters(word,x,y-.102,1.967-i*.103,.65,.078,D)


def sliding(a,b,y,c=W,h=1.66,z=.038,spacing=.137):
    """Thin, see-through welded gate with a single footprint."""
    x,w=(a+b)/2,b-a
    for level in (z+.07,z+h-.11):
        block(x,y,level,w,.071,.057,c)
    for u in row(x,w,max(2,round(w/spacing))):
        block(u,y,z+h/2,.032,.045,h,c)
    for u in (a,b):
        block(u,y,z+h/2,.071,.082,h,c)
    solid(x,y,w,.112)


def number(x,y,z,txt,c=K,ink=W):
    block(x,y,z,.433,.044,.271,c)
    letters(txt,x,y-.026,z,.307,.154,ink,depth=.007)


def graffiti(x,y,z,w,h,ink='d5d9d5'):
    """A few continuous strokes of spray paint, clipped within each wall."""
    for k in range(4):
        t = k*.23-.34
        path = []
        for i in range(17):
            a = i*tau/16
            u = t+.112*cos(a)+.034*sin(a*3+k)+.039*sin(a)
            v = .361*sin(a)+.079*cos(a*3+k)+.04*sin(k*2)
            path.append((x+w*u,y,z+h*v))
        for p,q in zip(path,path[1:]):
            tube('Cat',p,q,.013*h,ink,4)
    tube('Garis',(x-w*.37,y,z-.38*h),(x+w*.425,y,z-.29*h),.014*h,ink,4)


def sloping_sheet(x,y,z,w,d,rise,c,step=.235):
    """Corrugated awning with a shallow pitch rising away from the road."""
    for u in row(x,w,ceil(w/step)):
        tube('Gelombang',(u,y,z+.025),(u,y+d,z+rise+.025),.023,c,5)
    from dago_kit import part, pos
    pts = [pos(x+s*w/2,y+d*t,z+rise*t+v)
           for v in [-.067,0] for s,t in [(-1,0),(1,0),(1,1),(-1,1)]]
    part('Atap seng',pts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(2,3,7,6),(3,0,4,7),(1,2,6,5)],c)
    block(x,y,z-.04,w,.085,.105,c)


def picnic(x,y=-2.91):
    for dx in [-.69,.69]:
        block(x+dx,y,.356,.075,.071,.709,D)
        block(x+dx,y,.374,.075,1.37,.082,K)
        for s in [-1,1]:
            block(x+dx,y+s*.585,.207,.067,.07,.419,K)
    for v in row(y,.58,5):
        block(x,v,.749,1.71,.101,.066,'725341')
    for s in [-1,1]:
        for v in row(y+s*.585,.315,3):
            block(x,v,.446,1.71,.093,.056,'674b3a')
    solid(x,y,1.68,1.406)


def drinks(x,y,z,n=8):
    for i,u in enumerate(row(x,n*.105,n)):
        c = ('74a6aa','c65229','95aaab','446645','854320')[i%5]
        tube('Botol',(u,y,z),(u,y,z+.187),.041,c,7,r2=.038)
        tube('Leher',(u,y,z+.187),(u,y,z+.227),.038,c,7,r2=.017)
        tube('Tutup',(u,y,z+.227),(u,y,z+.249),.018,W if i%2 else R,7)
        tube('Etiket',(u,y,z+.061),(u,y,z+.119),.043,('71cbdc',A,W,R)[i%4],7)
