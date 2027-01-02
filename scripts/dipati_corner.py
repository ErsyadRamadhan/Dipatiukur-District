"""Tangent kerb, side pavement and swan-neck street lamps on Dipati Ukur."""
from math import ceil, cos, pi, sin, tan
from dago_kit import N, block, lots, part, pos, row, solid, tube
from dipati_gardens import bars
from dipati_pager import globe
from juanda_street import facing, oriented_site
from pasupati_kyai import HALF_DU, pavers
from pasupati_warung import shade, utility_pole

MILK, COAL = 'eee9db', '37393b'


class Return:
    def __init__(self, side, skew, half, radius, length):
        self.side, self.skew, self.radius, self.length = side, skew, radius, length
        self.sweep = pi/2 + side*skew
        self.run = radius*tan(self.sweep/2)
        self.tangent = (HALF_DU*sin(skew)+side*half)/cos(skew) + side*self.run

    def pave(self, w, depth, *, side_fence=True):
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
            elif side_fence:
                bars(.55,length,-s*1.8,1.53,COAL,sill=.71,pitch=.18)
                for t in row(length/2,length,4):
                    shade(t,-s*1.19,7.71,2.05,round(t*30))
        utility_pole(x+s*.16,.49,7.46)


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
