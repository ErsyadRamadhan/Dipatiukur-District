"""Dipati Ukur, from Puri Gardenia to the Singa Perbangsa return.

Run with Blender in background mode. Distances in metres from DU_WASID_N,
+X along DU towards Kyai Luhur, +Y away from the carriageway.
"""
import sys
from contextlib import contextmanager
from math import atan2, ceil, cos, hypot, pi, sin, tan, tau
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from dago_kit import (A, B, C, D, H, K, N, R, S, W, block, box, disc, front,
                      graphic, label, lots, panel, panes, part, pos,
                      roof, row, solid, tube)
from dipati_gardens import banyan, bars, clipped, pillar, sidewalk
from dipati_pager import garden, globe
from dipati_shuttle import shuttle
from juanda_street import building, dark_glass, export_street, facing, oriented_site, parked, plot
from pasupati_kyai import HALF_DU, pavers
from pasupati_warung import counter, scooter_at, shade, stool, utility_pole

HEADING = atan2(32.44, 75.04)
TURN = atan2(34.14, 51.06) - HEADING
WASID = HEADING - atan2(20.60, 107.63)
SINGA = HEADING + TURN - atan2(51.35, 71.38)
LENGTH = hypot(51.06, 34.14)
HOTEL = hypot(75.04, 32.44) - 46.13 + HALF_DU*tan((HEADING-atan2(16.65,41.19))/2)
MILK, COAL, ROSE, TIMBER = 'eee9db', '37393b', 'ce386a', '653928'


class Return:
    def __init__(self, side, skew, half, radius, length):
        self.side, self.skew, self.radius, self.length = side, skew, radius, length
        self.sweep = pi/2 + side*skew
        self.run = radius*tan(self.sweep/2)
        self.tangent = (HALF_DU*sin(skew)+side*half)/cos(skew) + side*self.run

    def pave(self, w, depth):
        s, r, sweep = self.side, self.radius, self.sweep
        x = 0 if s == 1 else w

        def arc(t, inset=0):
            return x-s*(r-inset)*sin(t), r-(r-inset)*cos(t)

        def surface(name, vertices, h, paint):
            vs = [pos(*p,h) for p in vertices]
            order = tuple(range(len(vs)))
            part(name,vs,[order if s==1 else order[::-1]],paint)

        edge = [arc(i*sweep/20) for i in range(21)]
        tip = (x-s*self.run,0)
        lots[-1]['side'].update(corner=[tip,*edge], returnLength=self.length)
        # Underlap the road meshes. Their grade and quantisation are baked
        # independently, so coincident outline vertices alone leave pinholes.
        for a,b in [(tip,edge[0]),(edge[-1],tip)]:
            dx,dy=b[0]-a[0],b[1]-a[1]
            def shifted(p,k):
                return p[0]+s*k*dy/self.run,p[1]-s*k*dx/self.run
            surface('Sambungan',[shifted(a,.13),shifted(b,.13),shifted(b,-.12),shifted(a,-.12)],-.104,'4c4d4e')
        for i in range(20):
            a,b = sweep*i/20,sweep*(i+1)/20
            surface('Asphalt',[tip,edge[i],edge[i+1]],-.078,'535456')
            surface('Sudut',[edge[i+1],edge[i],(x,r)],.015,'81786d')
            for j in range(7):
                d = .16+.255*j
                surface('Ubin',[arc(b,d),arc(a,d),arc(a,d+.248),arc(b,d+.248)],.024,
                        ('90877c','a39a8f','968677')[(i+j//2)%3])
        n=ceil(r*sweep/.724)
        for i in range(n):
            t=(i+.5)*sweep/n
            with facing(*arc(t,.073),0,-s*t):
                block(0,0,-.05,r*sweep/n,.17,.185,MILK if i%2 else COAL)
                if r>4:
                    block(0,-.251,-.069,(r+.2)*sweep/n+.006,.107,.006,'e5b54c')

        # At the skew Wasid entrance the kerb crosses the projection of
        # the shop's left edge. Cut the yard itself to the oblique boundary.
        u,v=edge[-1]
        c,k=cos(self.skew),sin(self.skew)
        length=self.length-((u-x+self.tangent)*k+(v+HALF_DU)*c)
        end=(u+length*k,v+length*c)
        far=w-x
        ring=[(x,r),edge[-1],end,(far,end[1]),(far,r)]
        surface('Pelataran',ring[::-1],.011,'847d70')
        if depth>end[1]:
            surface('Belakang',[end,(far,end[1]),(far,depth),(end[0]+(depth-end[1])*k/c,depth)],.011,'847d70')
        with oriented_site(u,v,pi/2-self.skew):
            block(length/2,-s*.93,-.101,length,1.86,.238,'746e64')
            pavers(length/2,-s*.964,length,1.55,.026,43)
            n=ceil(length/.78)
            for i,b in enumerate(row(length/2,length,n)):
                block(b,-s*.079,-.045,length/n-.007,.18,.173,COAL if i%2 else MILK)
            if r>4:
                block(length/2,.18,-.069,length,.11,.006,'e5b54c')
            else:
                bars(.55,length,-s*1.8,1.53,COAL,sill=.71,pitch=.18)
                for t in row(length/2,length,4):
                    shade(t,-s*1.19,7.71,2.05,round(t*30))
        utility_pole(x+s*.16,.49,7.46)


EAST = Return(1,WASID,3.2,2.96,26)
WEST = Return(-1,WASID+TURN,3.2,3.04,28)
BEND = Return(1,SINGA,4.2,4.5,39)


@contextmanager
def site(key, left, right, depth, gates, title='', corner=None):
    angle = TURN if right < 0 else 0
    w = right-left
    x = (left+right)/2*cos(angle)-HALF_DU*sin(angle)
    y = (left+right)/2*sin(angle)+HALF_DU*cos(angle)-front
    plot(key,x-w/2,x+w/2,title,x,depth,pavement=False)
    lots[-1]['side']=dict(back=y,angle=angle,start=left,end=right,street='Jl. Dipati Ukur',curb=-1)
    with oriented_site(x-w/2*cos(angle),y-w/2*sin(angle),angle):
        sidewalk(w,4.61 if corner else depth,gates,round(left*100),False,False)
        if corner:
            corner.pave(w,depth)
        # Keep a buried return across each party line, including the join
        # with the separate Gardenia asset. Never bridge a side street.
        if corner is None or corner.side == 1:
            block(w,depth/2,-.121,.36,depth,.174,'766f64')
        yield w


def wall(x,a,b,h=1.95):
    block(x,(a+b)/2,h/2-.04,.178,b-a,h+.08,'a19f96')
    block(x,(a+b)/2,h,.221,b-a,.092,C)
    solid(x,(a+b)/2,.178,b-a)


def rail(x,y,z,w,c=K):
    for dz in (.12,.48,.97):
        block(x,y,z+dz,w,.055,.043,c)
    for u in row(x,w,ceil(w/.225)):
        block(u,y,z+.49,.026,.029,.954,c)


def yucca(x,y,h):
    tube('Batang',(x,y,.03),(x,y,h),.113,'625437',7,r2=.071)
    for i in range(33):
        t=i*2.4
        r=(.37+.64*(i%9)/9)*min(1.34,h+.36)
        z=h+(1.18-r*.94)*(.92+.22*sin(i))
        def point(f,a,b):
            return pos(x+f*r*cos(t)-a*sin(t),y+f*r*sin(t)+a*cos(t),h+f*(z-h)+b)
        vs=[point(0,0,0),point(.48,-.066,.147),point(1,0,0),point(.48,.066,.147),point(.52,0,.18)]
        fs=[(j,(j+1)%4,4) for j in range(4)]
        part('Yucca',vs+vs,fs+[tuple(5+i for i in f[::-1]) for f in fs],('78833a','42572c','586834','97a34a')[i%4])


def lamp(x,y):
    # The twin swan-neck lamps over the DU kerb.
    solid(x,y,.19,.19)
    tube('Tiang',(x,y,.02),(x,y,5.971),.088,'162736',8,r2=.049)
    for side in (-1,1):
        def point(i):
            return x,y+side*(.754-.754*cos(i*pi/12)),5.794+.889*sin(i*pi/12)
        for i in range(12):
            tube('Lengkung',point(i),point(i+1),.032,N,6)
        globe(x,y+side*1.508,5.64)


def window_display(u,y,z,i):
    # Display dummies and a low contrast reflection on the lit shop windows.
    col=('bca28a','a1a6a2','857781','a9b9bb')[i%4]
    block(u,y,z+.112,1.072,.077,.224,'797b55')
    for s in (-1,1):
        block(u+.094*s,y-.05,z+.395,.109,.074,.368,'474b50')
    graphic('Busana',y-.116,[(u-.164,z+1.495),(u-.391,z+.903),(u-.267,z+.849),
                              (u-.189,z+1.061),(u-.314,z+.464),(u+.296,z+.464),
                              (u+.185,z+1.031),(u+.291,z+.851),(u+.382,z+.921),
                              (u+.17,z+1.495),(u,z+1.584)],col)
    disc('Manekin',u,y-.124,z+1.681,.128,.175,'cbbcac',10)
    graphic('Syal',y-.128,[(u-.13,z+1.654),(u-.18,z+1.332),(u+.154,z+1.236),
                           (u+.084,z+1.45),(u+.119,z+1.629)],MILK)
    block(u,y-.145,z+2.62,.516,.027,.028,'edd59e')


def poster(u,y,z,color):
    panel('Menu',u,y,z,.528,.942,color)
    for j in range(3):
        disc('Roti',u,y-.013-j*.003,z+.021+j*.07,.201,.071,('d49647','69864c','ebb661')[j],12)
    for j in range(3):
        block(u,y-.017,z-.157-j*.071,.358 if j<2 else .222,.015,.024,MILK)


def villa(w):
    x=w/2
    building('villa-balkon',x,11,w,14.94,7.15,MILK)
    roof(x,17.33,7.23,w+.22,16.44,2.62,'84543e')
    for u in row(x,w-1,4):
        for z in (1.67,5.38):
            panes(u,10.965,z,2.51,2.16,3,1,TIMBER)
    block(x,10,3.45,w,2.42,.314,W)
    for u in (.28,x,w-.28):
        block(u,9.13,3.48,.318,.301,6.97,W)
    rail(x,8.83,3.56,w,W)
    for u in row(x,w,65):
        box('Balkon',u,8.791,4,.032,.04,.88,H,lean=(.31,0))
    garden(3.32,w-3.32,2.13,8.64,'524f37')
    for a,b in [(0,3.32),(w-3.32,w)]:
        bars(a,b,4.67,1.75,K,sill=.025,pitch=.157)
        block((a+b)/2,7.73,.02,b-a,6.45,.021,'ada696')
        pillar((a+b)/2,4.67,1.02,COAL,K,.088)
    clipped(3.26,w-3.26,4.92,2.19)
    solid(x,4.92,w-6.5,.68)
    for u in (.18,3.3,x,w-3.3,w-.18):
        pillar(u,4.64,1.79,MILK,W)
    globe(w-.18,4.64,2.03)
    for u,h in [(3.58,.67),(5.5,.92),(8,.71),(11.07,1.85)]:
        yucca(u,3.51,h)
    banyan(4.49,2.74,13.75,181,ivy=True)
    shade(9.3,2.6,10.19,3.1,78)
    wall(w-.09,4.61,27,2.383)
    block(w+.283,23.276,2.412,1.482,5.476,4.972,'a7a299')
    solid(w+.283,23.276,1.482,5.476)
    wall(.09,4.61,11)
    # The rear service wing closes the view down the hotel driveway.
    block(w+.639,25.861,1.158,3.814,.22,2.361,'8a8981')
    solid(w+.639,25.861,3.814,.22)
    block(x,26.58,1.28,w,.22,2.66,'948c7e')
    utility_pole(w-.24,.45,7.17)
    lamp(.221,.494)


def print_cafe(w):
    # The upstairs residence spans the print shop and the open-air café.
    building('kip',5.22,9.33,6.44,9.32,6.83,MILK)
    building('rumah-34',(8.44+w)/2,9.64,w-8.44,13.4,7.48,H)
    roof(5.26,13.92,6.89,7.39,10.51,1.96,'695549')
    for u in (3.69,6.64):
        panes(u,9.3,5.22,2.28,1.86,3,1,TIMBER)
    block(8.81,9.319,3.79,.724,.791,7.58,COAL)
    for z in (1.62,5.36):
        dark_glass(10.87,9.58,z,2.88,2.22,3,K)
    for z in (3.33,6.85):
        block(10.65,9,z,3.76,1.41,.21,W)
    rail(10.69,8.37,6.91,3.58)
    block(10.75,6.74,3.03,3.5,5.7,.131,'8a8579')
    for x in (9.2,w-.09):
        block(x,4.12,1.55,.108,.131,3.11,K)
    bars(8.96,w,4.51,1.84,'29262a',sill=.21,pitch=.087)
    label('34',10.69,3.85,2.97,.25,.139,W)
    for u in (8.25,8.69):
        yucca(u,4.87,1.6)
    block(7.97,4.59,1.78,.152,.16,3.556,D)
    block(7.97,4.45,3.37,1.134,.174,.84,MILK)
    label('militer',7.97,4.347,3.359,.871,.226,D,'timesbd.ttf')
    for i,x in enumerate((8.32,9.17)):
        scooter_at(x,2.87,.34,i)
    block(3.59,9.241,1.64,3.12,.16,3.22,'696e72')
    for i in range(24):
        block(3.59,9.139,.151+.1*i,3.08,.069,.027,'85888b')
    panel('Cetak',3.58,9.122,2.96,3.075,.66,'a33227')
    label('TERIMA PRINT WARNA',3.58,9.105,3.071,2.69,.184,W)
    label('A4  S/D  A0',3.58,9.104,2.818,1.19,.145,W)
    block(1.37,6.11,1.56,1.561,2.28,3.12,'747374')
    solid(1.37,6.11,1.561,2.28)
    block(1.826,8.368,1.584,.673,2.633,3.267,'747374')
    solid(1.826,8.368,.673,2.633)
    dark_glass(1.37,4.96,1.31,1.397,1.37,2,TIMBER)
    block(1.48,4.932,2.735,2.06,.11,1.229,MILK)
    label('FOTOCOPY DIGITAL',1.48,4.855,3.177,1.76,.139,K)
    label('SUPER BESAR',1.48,4.855,2.944,1.78,.194,R)
    label('KIP',1.48,4.855,2.485,1.239,.51,B)
    block(1.54,4.896,3.758,2.21,.11,.78,W)
    label('Korean Snow Bingsu Cafe',1.54,4.83,3.75,1.987,.173,ROSE)
    dark_glass(6.79,9.291,1.52,3.13,2.879,3)
    block(6.74,6.59,3.51,3.28,4.84,.115,W)
    for u in row(6.74,3.24,8):
        block(u,6.58,3.422,.327,4.76,.088,'d1ae84')
    block(6.04,5.15,1.67,1.99,.196,3.37,MILK)
    solid(6.04,5.15,1.99,.196)
    disc('Taman',6.04,5.033,1.935,.794,.794,'324435')
    label('Melting',6.04,5.015,2.1,1.12,.262,'ffb2ac','timesbi.ttf')
    label('Moment',6.04,5.015,1.76,1.23,.22,W,'timesbi.ttf')
    for u in row(7.75,1.231,5):
        block(u,5.172,1.702,.108,.17,3.412,'994f31')
    for a,b in [(2.23,4.815),(5.21,8.32)]:
        bars(a,b,4.17,1.33,'1a4578',sill=.021,pitch=.142)
        for u in row((a+b)/2,b-a,10):
            for s in (-1,1):
                box('Kisi',u,4.108,1.145,.024,.021,.2,W,lean=(s*(b-a)/10,0))
    shade(4.61,2.24,11.16,4.58,38)
    tube('Cat',(4.61,2.24,.91),(4.61,2.24,1.51),.377,MILK,12)
    label('38',4.61,1.839,1.207,.39,.287,K)
    block(7.31,18.6,1.28,10.38,.21,2.61,'807768')
    utility_pole(w-.155,.478,6.97)


def park_lines(a,b,n,ink=W):
    for i in range(n+1):
        u=a+i*(b-a)/n
        block(u,7.08,.039,.069,4.91,.012,ink)
        block(u,4.63,.039,.33,.069,.012,ink)


def terminal(w):
    cut=6.65
    building('tiuwoo',cut/2,11.65,cut,10.58,10.86,'544844')
    building('kencana',(cut+w)/2,11.58,w-cut,10.65,7.393,'575858')
    roof((cut+w)/2,17.17,7.42,w-cut+.15,10.35,1.57,'574b41')
    for i in range(42):
        block(.82,11.5,.141+i*.253,1.58,.498,.243,'3c3a38' if i%3 else '494642')
    for z in (1.72,5.03,8.11):
        dark_glass(4.13,11.57,z,4.92,2.72,5,TIMBER)
        for u in (1.73,4.13,6.53):
            block(u,11.27,z,.18,.694,2.94,C)
    for z in (3.46,6.544,9.62):
        block(4.02,10.985,z,5.18,1.46,.213,MILK)
        if z<9:
            rail(4.03,10.246,z+.1,5)
    block(3.34,10.199,3.469,6.623,.227,.921,W)
    label('KLINIK PRATAMA',2.14,10.062,3.47,2.48,.239,COAL)
    label('TIUWOO',5.09,10.05,3.57,2.886,.5,N,'timesbd.ttf',.032)
    label('KOREAN BEAUTY',5.29,10.05,3.16,2.33,.137,D)
    box('Kanopi',4.07,10.34,9.82,5.52,2.57,.052,'8fa2a1','Satin')
    for u in row(4.07,5.51,10):
        block(u,10.34,9.76,.055,2.63,.08,K)
    for y in row(10.34,2.57,5):
        block(4.07,y,9.71,5.65,.06,.048,K)
    for j in range(3):
        block(3.31,10.73+j*.176,.089+j*.122,6.61,1.929-j*.352,.148,'6c6962')
    x=(cut+w)/2
    block(x,11.374,6.93,w-cut,.497,1.011,COAL)
    label('KENCANA',8.69,11.098,6.934,3.452,.488,'e1cf97','times.ttf',.027)
    label('PAJAJARAN',13.06,11.098,6.934,4.005,.488,'e1cf97','times.ttf',.027)
    graphic('Mahkota',11.067,[(10.503,7),(10.617,6.733),(10.913,6.733),(11,7),(10.75,7.38)],'ceb571')
    for i,u in enumerate(row(x,w-cut,3)):
        dark_glass(u,11.55,1.479,3.16,2.772,3)
        panes(u,11.55,5.31,3.013,1.843,5,3,K)
        if i<2:
            for j in range(5):
                for k in range(3):
                    color=('eed99d','d98083','77a978','6787a0','e4c757')[(j*3+k)%5] if i else H
                    disc('Mural',u+(j-2)*.604,11.411,5.31+(k-1)*.614,.266,.25,color,9)
                    if not i:
                        disc('Motif',u+(j-2)*.604,11.404,5.31+(k-1)*.614,.167,.185,K,8)
            if i:
                label('D O S E',u,11.309,5.32,2.199,.445,W)
    block(w-2.03,11.217,3.461,4.066,.764,1.064,'434447')
    label('JACKAL HOLIDAYS SHUTTLE',w-2.03,10.82,3.63,3.87,.329,A,depth=.019)
    block(w-2.03,10.834,3.182,2.721,.071,.232,N)
    label('BANDUNG - JAKARTA',w-2.03,10.784,3.18,2.457,.139,W)
    pavers(w/2,7.988,w,7,.031,783)
    park_lines(.4,w-.4,6,'deba60')
    parked(1.72,7.05,'26252b')
    parked(4.38,7.177,'ebe8df')
    parked(7.15,7.01,'56575d')
    shuttle(11.57,7.347,-.076,40)
    shuttle(14.836,6.252,-.23,42)
    shade(3.66,2.398,14.74,5.78,402,True)
    lamp(12.087,.38)
    utility_pole(.26,.482,7.33)
    # The splayed boundary widens along Wasid. Wrap it with a service wing.
    with oriented_site(w+2.19,10.6,-WASID-TURN):
        building('loket',-.55,0,4.52,9.47,3.79,'918b81')
        dark_glass(-.55,-.075,1.756,3.88,2.46,4)
        block(-.55,-.421,3.29,4.71,1.114,.141,K)
    block(w+1.028,16.96,1.821,2.489,9.74,3.722,'838079')
    solid(w+1.028,16.96,2.489,9.74)
    for i in range(3):
        scooter_at(w+.11+i*.8,6.93,.16,i)


def umbrella(x,y,z):
    tube('Penyangga',(x,y,z),(x,y,z+2.26),.032,K,7)
    for i in range(8):
        a,b=tau*i/8,tau*(i+1)/8
        pts=[pos(x+r*cos(t),y+r*sin(t),z+h) for r,t,h in
             [(0,0,2.44),(1.03,a,2.071),(1.03,b,2.071),(1.03,a,1.98),(1.03,b,1.98)]]
        part('Payung',pts+pts[:3],[(0,1,2),(7,6,5),(1,3,4,2)],'174634' if i%2 else '205f43')
    tube('Meja',(x,y,z+.711),(x,y,z+.768),.423,'514638',12)
    for s in (-1,1):
        block(x+s*.65,y,z+.44,.375,.41,.045,K)
        for t in (-.17,.17):
            block(x+s*.81,y+t,z+.411,.032,.032,.822,K)
            block(x+s*.48,y+t,z+.228,.035,.035,.457,K)
        block(x+s*.81,y,z+.754,.046,.395,.151,K)


def coffee(w):
    sand='aa9b87'
    building('starbucks-subway',w/2,11.83,w,11.782,4.313,sand)
    building('teras-kopi',w/2,14.83,w,8.776,7.524,'b6aa93')
    block(10.08,12.982,5.922,3.52,3.74,3.322,sand)
    for h,d,c in [(5.94,3.37,sand),(7.63,.176,K),(7.747,.142,MILK)]:
        tube('Sudut bundar',(11.77,12.896,h-d/2),(11.77,12.896,h+d/2),
             1.786 if d>1 else 2.014,c,32)
    for z,c in ((7.64,K),(7.76,MILK)):
        block(10.07,12.888,z,3.56,4.055,.146,c)
    dark_glass(4.23,14.784,5.958,7.52,2.691,7)
    panes(9.242,11.091,5.913,1.637,1.964,3,1,'625d52')
    for i in range(3):
        umbrella(1.84+i*2.47,12.417,4.391)
    block(4.21,13.29,4.309,8.32,3.871,.172,'655b50')
    rail(4.23,11.37,4.389,8.42)
    for u in row(6.88,12.696,13):
        block(u,11.777,3.981,.426,.211,.253,'665c51')
    for u,b in [(1.92,2.56),(6.13,3.24),(10.43,2.35),(13.477,2.54)]:
        dark_glass(u,11.772,1.794,b,2.807,3)
        block(u,11.65,2.671,b,.083,.067,K)
    for u in (1.18,5.13,9.72,11.19):
        poster(u,11.677,1.896,'106047' if u<6 else '8b492b')
    for u in (6.03,6.23,10.32,10.54):
        block(u,11.586,1.325,.022,.082,.68,'b9ab91')
    for i in range(3):
        block(7.25,10.91+.173*i,.088+i*.118,11.776,1.727-i*.346,.138,'82796c')
    part('Ramp',[pos(u,y,z) for u,y,z in [(10.95,9.18,.039),(12.13,9.18,.039),
                                         (12.13,11.1,.431),(10.95,11.1,.431)]],[(0,1,2,3)],'aca597')
    block(7.46,11.005,3.288,14.748,1.858,.164,K)
    block(7.427,10.083,3.194,14.849,.091,.092,C)
    for u in row(7.45,13.78,9):
        block(u,10.487,3.17,.108,.573,.086,W)
    label('STARBUCKS COFFEE',4.113,10.199,3.693,6.244,.404,W,depth=.067)
    disc('Kopi',3.859,11.751,1.985,.517,.517,'074832',32)
    disc('Medalion',3.859,11.729,1.985,.372,.372,W,24)
    label('★',3.86,11.705,2.027,.566,.561,'075739','seguisym.ttf')
    yellow,green='ffab09','39aa35'
    label('SUB',9.396,10.158,3.762,1.993,.618,yellow,'ariblk.ttf',.071)
    label('WAY',11.486,10.158,3.762,2.174,.618,green,'ariblk.ttf',.071)
    for z,col in [(6.277,green),(5.796,yellow)]:
        pts=[(11.83+.46*cos(i*pi/12),z+.302*sin(i*pi/12)) for i in range(7,20)]
        if col==yellow:
            pts=[(23.66-u,2*z-v) for u,v in pts]
        for a,b in zip(pts,pts[1:]):
            tube('S',(a[0],10.993,a[1]),(b[0],10.993,b[1]),.126,col,8)
    tube('S',(11.72,10.982,5.984),(11.964,10.982,6.08),.126,green,8)
    for u,z,s,c in [(11.82,6.578,1,green),(11.84,5.498,-1,yellow),(12.567,4,1,green),(8.421,3.493,-1,yellow)]:
        graphic('Panah',10.876 if z>5 else 10.088,[(u,z-.193),(u,z+.193),(u+s*.313,z)],c)
    for j in range(13):
        t=(j-6)*.124
        with facing(2.01+2.345*sin(t),10.672-2.345*cos(t),.447,t):
            block(0,0,0,.31,.129,.814,'6e6358')
        if j%3==0:
            solid(2.01+2.345*sin(t),10.672-2.345*cos(t),.834,.14,t)
    pavers(w/2,8.146,w,7.32,.031,103)
    park_lines(3.74,11.74,3)
    parked(5.08,7.34,'1f252e')
    scooter_at(12.73,8.219,-.66,8)
    wall(w-.093,3.34,11.89,1.383)
    # Painted parking booth, far right of the open forecourt.
    x=w-.873
    solid(x,3.945,1.37,1.41)
    block(x,3.945,1.156,1.37,1.41,2.312,'19483e')
    dark_glass(x,3.215,1.556,1.315,1.227,2,W)
    with facing(x-.698,3.946,1.58,-pi/2):
        dark_glass(0,0,0,1.357,1.183,2,W)
    block(x,3.941,2.352,1.673,1.738,.115,W)
    banyan(13.065,2.246,13.657,54,ivy=True)
    lamp(.21,.381)
    utility_pole(w-.246,.417,7.192)


def cart(x,y,side=False):
    ink='1d396e'
    if not side:
        part('Tenda',[pos(x+u,y+v,2.235) for u,v in [(-1.68,-1.68),(1.68,-1.68),(1.68,1.68),(-1.68,1.68)]]
             +[pos(x,y,3.755)],[(i,(i+1)%4,4) for i in range(4)],'2355b2')
        for s in (-1,1):
            for t in (-1,1):
                block(x+s*1.62,y+t*1.62,1.14,.047,.047,2.28,S)
            block(x,y+s*1.62,2.193,3.354,.059,.307,ink)
        label('AQUA    AIR MINERAL',x,y-1.664,2.198,2.87,.185,W)
        counter(x,y+.42,.05,1.82,.636,.721)
        for u in row(x,1.78,3):
            stool(u,y-.204)
    else:
        block(x,y,2.211,3.764,1.717,.125,'244a87')
    cy=y-1.34 if not side else y
    block(x,cy,.803,1.517,.741,.94,ink)
    block(x,cy,1.785,1.71,.831,.131,ink)
    dark_glass(x,cy-.362,1.471,1.488,.548,3,'545755')
    for u in (x-.673,x+.673):
        block(u,cy,1.322,.064,.67,.92,ink)
        tube('Roda',(u,cy-.433,.36),(u,cy+.41,.36),.32,K,12)
        tube('Roda',(u,cy-.444,.36),(u,cy-.41,.36),.227,S,12)
    panel('Menu',x,cy-.395,.875,1.503,.598,'e9c654')
    label('NASI GUDEG YOGYA' if side else 'BUBUR AYAM',x,cy-.412,.992,1.423,.194,ink)
    label('AYAM PENYET' if side else 'H. UCU',x,cy-.412,.746,1.233,.202,ink)


def family(x,y,z,scale):
    # Original, layered vector silhouettes on both billboards.
    for i,(dx,h,coat) in enumerate([(-.192,.88,'a5aba8'),(.189,.817,'ccd0c9'),(-.139,.522,'74777b'),(.134,.48,'c09e91')]):
        u=x+scale*dx
        v=y-.051*i
        r=scale*(.073 if i<2 else .059)
        top=z+h*scale
        for s in (-1,1):
            panel('Celana',u+s*r*.55,v,z+h*scale*.22,r*.82,h*scale*.413,'525462')
            disc('Sepatu',u+s*r*.614,v-.006,z+.09*r,.527*r,.134*r,K,10)
        def shape(name,pts,paint,offset):
            graphic(name,v-offset,[(u+a*r,top+b*r) for a,b in pts],paint)
        shape('Busana',[(-1.88,-1.11),(-.49,-.58),(.62,-.58),(1.93,-1.16),
                        (2.1,-5.64),(1.43,-5.79),(1.19,-3.37),(1.6,-6.51 if i<2 else -4.68),
                        (-1.7,-6.67 if i<2 else -4.63),(-1.29,-3.31),(-1.63,-5.58),(-2.03,-5.42)],coat,.009)
        disc('Rambut',u,v-.017,top,r*1.06,r*1.17,'3d3a39' if i%2==0 else MILK)
        disc('Wajah',u,v-.024,top-.16*r,r*.812,r*.974,'c59981')
        if i%2:
            shape('Kerudung',[(-1,-.21),(.02,-1.19),(.96,-.39),(1.43,-2.048),(-.52,-2.72),(-1.51,-2)],'eee0cd',.031)
        else:
            shape('Poni',[(-1,.09),(-.82,.81),(.11,1.13),(.9,.64),(.83,.02),(.38,.44),(-.58,.04)],'403b37',.033)
        for s in (-1,1):
            disc('Mata',u+s*.336*r,v-.037,top-.139*r,.071*r,.052*r,K,8)
        disc('Bibir',u,v-.04,top-.624*r,.218*r,.044*r,'875147',8)


def flag(x,y,i):
    c=ROSE if i%2 else '51254f'
    tube('Tiang',(x,y,.02),(x,y,4.609),.032,S,6)
    block(x+.329,y,2.698,.647,.042,3.733,c)
    graphic('Pita',y-.038,[(x,4.56),(x+.643,4.56),(x+.643,3.79),(x,3.498)],'e2b257' if not i%2 else W)
    for j,t in enumerate('rabbani'):
        label(t,x+.331,y-.044,3.321-j*.343,.224,.26,W)
    label('rabbani',x+.329,y-.049,1.025,.54,.117,W)


def rabbani(w):
    pink='db5881'
    building('rabbani-showroom',7.019,12.37,10.72,8.75,7.255,W)
    roof(7.022,16.59,7.284,12.08,9.984,2.38,'554b44')
    building('rabbani-utama',9.72,21.12,16.12,10.56,14.693,'a7a3b1')
    building('rabbani-timur',(12.34+w)/2,11.78,w-12.34,9.34,4.2,'dccec2')
    # The deep ribbed barrel cap runs across the building into Singa.
    for i in range(24):
        a,b=pi*i/24,pi*(i+1)/24
        def arch(x,t,r):
            return pos(x,26.4+6.21*cos(t),14.69+r*sin(t))
        part('Lengkung',[arch(x,t,r) for r in (3.01,3.22) for x,t in
                          [(.78,a),(18,a),(18,b),(.78,b)]],
             [(4,5,6,7),(3,2,1,0),(0,4,7,3),(1,2,6,5)],'bfc1c9')
        part('Gable',[pos(1.65,26.4,14.655),arch(1.65,b,3.014),arch(1.65,a,3.014)],[(0,1,2)],MILK)
    for z in (1.946,5.49):
        dark_glass(7.02,12.31,z,10.58,3.096,8,H)
        with facing(1.609,16.743,z,-pi/2):
            dark_glass(0,0,0,8.56,3.086,6,H)
        for i,u in enumerate((2.36,3.701,10.336,11.657)):
            window_display(u,12.186,z-1.44,i)
        with facing(1.492,16.743,z-1.44,-pi/2):
            for i,u in enumerate((-3.56,-2.14,.71,2.14,3.58)):
                window_display(u,0,0,i)
        for u in (1.72,5.34,8.74,12.31):
            block(u,12.201,z,.217,.346,3.53,W)
    for z in (3.687,7.087):
        block(7.014,12.133,z,10.953,.413,.519,W)
        block(1.535,16.739,z,.398,9.429,.519,W)
    # Angled pink frame with a narrower foot and radiused upper corners.
    for pad,y,c in [(0,10.97,pink),(.566,10.921,'ddd8c3')]:
        pts=[]
        for u,z,rad,q in [(16.461,4.51,.914,3),(16.48,14.291,1.48,0),
                           (10.817,14.291,1.48,1),(12.57,4.51,.914,2)]:
            for j in range(8):
                t=(q+j/7)*pi/2
                pts.append((u+(rad-pad)*cos(t),z+(rad-pad)*sin(t)))
        graphic('Bingkai',y,pts,c)
    box('Badan billboard',13.819,16.15,9.282,6.318,10.274,10.913,'a99eac',lean=(-1.52,0))
    for u in row(13.63,6.66,29):
        box('Sirip',u,11.075,9.56,.053,.131,10.78,'cac4ce',lean=(-1.53,0))
    label('AKSA RASA',13.652,10.83,13.462,3.735,.654,'908772','times.ttf')
    family(14.066,10.826,4.379,8.22)
    block(7,11.165,.17,6.09,2.62,.314,'a69683')
    for u,s in [(4.991,1),(10.371,-1)]:
        box('Pilar',u,9.111,1.88,.267,.38,3.778,W,lean=(s*.64,0))
    block(7.683,10.389,3.769,6.02,3.981,.312,W)
    block(7.667,8.446,4.369,4.79,.262,1.27,W)
    label('rabbani',7.665,8.261,4.45,4.254,.731,ROSE,'arialbi.ttf',.047)
    for u in (6.915,8.34):
        block(u,12.09,1.78,.051,.066,2.891,S)
        block(u+(1 if u<7 else -1)*.126,12.049,1.689,.036,.061,.554,H)
    for i in range(3):
        block(7.672,9.573+.197*i,.068+i*.091,5.72,.486,.121,'a89986')
    block(w-1.773,10.586,2.97,3.55,2.64,.182,pink)
    label('BAZAR',w-1.769,9.229,2.977,2.126,.24,W)
    for x in (w-.153,w-3.401):
        block(x,9.48,1.481,.096,.096,2.962,ROSE)
    wall(w-.09,4.494,12.391)
    block(w/2,7.972,.021,w,6.984,.017,'706059')
    park_lines(.39,13.69,5)
    for u in (4.16,6.86,9.54):
        stool(u,5.81)
    shuttle(1.846,7.473,.04,1,retail=True)
    for i,u in enumerate((.004,2.281,9.917,11.687)):
        flag(u,3.752,i)
    block(5.759,3.824,2.729,5.99,.071,1.356,pink)
    label('rabbani    •    PROMO',5.761,3.765,3.092,4.341,.306,W)
    label('30%     50%',5.768,3.756,2.521,4.715,.567,'ffdfc4')
    for u in (2.841,8.692):
        block(u,3.9,1.742,.046,.058,3.484,D)
    x=w-1.91
    cart(x,3.89)
    solid(x,2.55,1.517,.943)
    solid(x,4.313,1.826,.636)
    for i in range(3):
        scooter_at(x-2.041-i*.792,3.261,.13,i+3)
    # Side elevation, viewed looking back along Singa Perbangsa.
    with facing(1.61,26.397,0,-pi/2):
        block(0,-.16,8.044,10.409,.342,9.121,pink)
        for u in row(0,10.16,9):
            block(u,-.343,8.04,.022,.026,9.095,'e48ba5')
        graphic('Baliho',-.372,[(-.12,3.492),(5.199,3.492),(5.199,12.606),(1.396,12.606),
                                  (-1.67,9.39),(-1.86,8.26),(-1.579,7.01)],'cbc9ca')
        family(1.768,-.406,3.597,7.619)
        label('Fitri bersama',1.77,-.696,5.212,5.537,.826,K,'timesbi.ttf')
        dark_glass(.01,-.078,1.88,9.36,3.124,8,S)
        for i,u in enumerate((-1.733,-.59,.59,1.733,2.93,4.09)):
            window_display(u,-.195,.43,i)
        block(-3.41,-.411,10.688,2.44,.277,2.107,'9e2a53')
        label('rabbani',-3.41,-.578,10.69,2.097,.54,W,'arialbi.ttf')
        label('rabbani',0,-.098,15.716,3.678,.773,D,'arialbi.ttf')
        for u in row(0,7.81,5):
            panel('Jendela',u,-.098,13.628,.72,1.054,K,'Satin')
    with oriented_site(.09,30.271,-pi/2):
        building('palestine-mart',0,0,4.285,6.631,3.532,'86878a')
        dark_glass(0,-.062,1.331,3.74,2.39,4)
        block(0,-.24,3.48,4.561,.56,1.416,W)
        block(0,-.549,3.13,4.53,.099,.681,'547936')
        graphic('Bidang',-.609,[(-1.658,4.121),(0,2.775),(1.683,4.121)],'bc4236')
        label('PALESTINE',0,-.648,3.727,3.768,.474,W,'arialbi.ttf')
        label('MART',0,-.654,3.192,.994,.264,K)
        cart(.327,-1.487,True)
        solid(.327,-1.487,1.55,.871)
    with oriented_site(-3.61,15.286,-pi/2-SINGA):
        for i,u in enumerate((-12.246,-5.068,-.6,4.407,8.961)):
            flag(u,.051,i+1)
        block(5.846,.122,3.302,6.451,.064,1.239,'d5983e')
        for j,line in enumerate(['DAN JANGANLAH KAMU BERBUAT KERUSAKAN',
                                 'DI BUMI. SESUNGGUHNYA ALLAH TIDAK MENYUKAI',
                                 'ORANG-ORANG YANG BERBUAT KERUSAKAN.', '(QS. AL-QASAS:77)']):
            label(line,5.219,.06,3.638-j*.229,4.83 if j<3 else 1.827,.151,K)
        block(8.329,.042,3.31,1.226,.055,1.121,ROSE)
        label('rabbani',8.329,.003,3.31,1.059,.293,W,'arialbi.ttf')
        for u in (2.725,8.96):
            block(u,.13,2.01,.064,.069,4.021,D)
        for i,u in enumerate((-4.87,-1.99,.89)):
            parked(u,2.703,('c2c6c4','f0ecea','1c3458')[i],.13,4.14)
            block(u-1.371,2.776,.037,.066,4.68,.014,W)
    banyan(-3.38,7.672,13.127,46,ivy=True)
    shade(-3.519,18.31,13.127,5.646,47)
    shade(-3.729,31.557,12.881,5.553,48)
    for j in range(4):
        tube('Kabel',(-3.015,6.527,6.31+j*.108),(-3.78,29.514,6.07+j*.108),.021,K,5)
    utility_pole(-3.78,29.514,7.294)
    # Terminate the return with a tiled boundary behind the food stall.
    wall(w-.102,21.12,31.92,3.48)
    block(9.25,32.444,1.178,18.321,.21,2.413,'918781')
    solid(9.25,32.444,18.321,.21)
    utility_pole(-3.015,6.527,7.294)
    utility_pole(w-.056,.513,7.241)


if __name__ == '__main__':
    with site('villa-yucca',HOTEL-14.8,HOTEL,27,[(0,3.32),(11.48,14.8)]) as w:
        villa(w)
    with site('kip-bingsu',EAST.tangent,HOTEL-14.8,23,[(2.21,8.27),(9,12.46)],
              'KIP & Melting Moment',EAST) as w:
        print_cafe(w)
    with site('kencana-pajajaran',WEST.tangent-16.91,WEST.tangent,23,[(0,16.9)],
              'TIUWOO & Kencana Pajajaran',WEST) as w:
        terminal(w)
    with site('kopi-du',WEST.tangent-31.91,WEST.tangent-16.91,24,[(.28,13.69)],
              'Starbucks & Subway') as w:
        coffee(w)
    with site('rabbani',-LENGTH+BEND.tangent,WEST.tangent-31.91,32.68,[(.51,13.89)],
              'Rabbani Dipati Ukur',BEND) as w:
        rabbani(w)
    export_street('Singa',(-51.7,-13,3.46),(-46.1,11.43,6.14),21,34)
