"""Pasupati approach, corner garden and viaduct at Juanda–Dipati Ukur."""
from math import acos, atan2, ceil, cos, hypot, pi, sin, tau
from dago_kit import (A, B, C, D, F, G, H, K, L, M, N, R, S, T, W, block, box, disc, front,
                      graphic, label, leaves, letters, lots, panel, part, plant, pos, roof, row,
                      shade, solid, tree, tube)
from du_blender import artwork
from juanda_street import ball, bench, dark_glass, facing, oriented_site, plot, strip, walk, wall


# Chainage of the Juanda junction and the direction of incoming Dipati Ukur.
CROSS = 1531.586
DECK = CROSS + 13.5
SURAPATI_EDGE = 1532.75
DU_X, DU_Y = .563901685, -.825841928

# Both faces use the same heading. The screen sits on the outward normal
# through the centre of the bank's corner facade, inside the planted curve.
BCA_LEFT, BCA_X, BCA_Y, BCA_DEPTH = 1452.86, 1480.39, 10.752, 14.65
BCA_WIDTH, BCA_YAW = 15.32, pi/3
BCA_CX = BCA_X + cos(BCA_YAW)*BCA_WIDTH/2
BCA_CY = BCA_Y + sin(BCA_YAW)*BCA_WIDTH/2
LED_X = 1499.05
LED_Y = BCA_CY - (LED_X-BCA_CX)*cos(BCA_YAW)/sin(BCA_YAW)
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
    # The cabinet, rolled aluminium trim and lit face are separate surfaces.
    for w,h,y,r,c in [(8.75,4.871,-.222,.502,'343e46'), (8.57,4.687,-.242,.431,'a0acb2'),
                      (8.259,4.367,-.258,.296,'3c4856'), (8.093,4.192,-.271,.201,'182735')]:
        rounded(0,y,4.644,w,h,r,c)
    for x in (-3.03,-1.51,0,1.51,3.03):
        for z in (2.394,6.894):
            block(x,-.247,z,.018,.011,.149,'596370')
    # Map the supplied PNG as-is. The narrow border belongs under the bezel.
    u0,u1,v0,v1=4/598,585/598,8/302,298/302
    artwork('taman-pasupati-Caffino','caffino-led.png',
            [pos(u,-.294,4.644+v) for u,v in [(-3.953,-1.976),(3.953,-1.976),
                                              (3.953,1.976),(-3.953,1.976)]],
            [(u0,v0),(u1,v0),(u1,v1),(u0,v1)],emission=1.12)


def du_point(base, t, d):
    """Distance from the garden tangent and setback from the DU curb."""
    return base[0]-DU_X*t+DU_Y*d, base[1]-DU_Y*t-DU_X*d


def bca_corner():
    # Radius tangent to the two roads, including the 6.4 m half-width on DU.
    theta=acos(-DU_X)
    r=12.468
    corner=CROSS-(6.4+DU_X*9.5)/(-DU_Y)
    start=corner-r*(1+DU_X)/(-DU_Y)
    cy=r-4.2
    def arc(t,radius=r):
        return start+sin(t)*radius,cy-cos(t)*radius
    def guide(t):
        # Bend the tactile strip around the east end of the planting bed.
        m=max(0,min(1,(t-1.013)/.699))
        return r-3.125+.892*m*m*(3-2*m)
    curve=[arc(theta*i/32) for i in range(33)]
    plot('taman-pasupati',1488.457,corner,depth=21,pavement=False)
    # The same vertices lower the sidewalk and cut the two straight curb meshes.
    lots[-1]['turn']=[[round(x,4),round(y,4)] for x,y in curve+[(corner,-4.2)]]
    walk(1488.457,start)
    # The working signal mast itself is drawn by cityTrafficSignals.
    solid(start+.6,9.82-front,.16,.16)
    for t in [-.098,0,.098]:
        strip('Pemandu',1488.457,start,-1.075+t,.09,.023,'dbaf5f')
    strip('Pelataran',1488.457,start,0,cy,.009,'908b7e')
    for i,(a,b) in enumerate(zip(curve,curve[1:])):
        t,u=theta*i/32,theta*(i+1)/32
        tube('Kanstin',(*a,-.045),(*b,-.045),.107,D if i%2 else W,6)
        part('Aspal',[pos(*p,-.066) for p in [a,(corner+.16,-4.301),b]],[(0,1,2)],'545456')
        for ri,ro,z,c in [(.002,r-5.229,.009,'908b7e'),(r-5.229,r-1.59,.014,'a49d92'),
                          (r-1.59,r-.23,.136,'67783c'),(r-.23,r,.011,'9e9788')]:
            pts=[pos(*arc(v,d),z) for v,d in [(t,ri),(t,ro),(u,ro),(u,ri)]]
            part('Pelataran taman',pts,[(0,1,2,3)],c)
        for v in [r-1.59,r-.23]:
            tube('Lis taman',(*arc(t,v),.096),(*arc(u,v),.096),.076,'837f6b',5)
        for d in (-.101,0,.101):
            pts=[pos(*arc(v,guide(v)+d+k),.024) for v,k in [(t,-.046),(t,.046),(u,.046),(u,-.046)]]
            part('Jalur pemandu',pts,[(0,1,2,3)],'d8ab62')
        for ring in [r-4.467,r-3.701,r-2.935,r-2.179]:
            tube('Nat ubin',(*arc(t,ring),.012),(*arc(u,ring),.012),.009,'847f75',4)
        if i%2==0:
            tube('Nat ubin',(*arc(t,r-5.225),.011),(*arc(t,r-1.593),.011),.011,'837f6b',4)
        for j in (0,1):
            v=t+(u-t)*(.26+.5*j)
            px,py=arc(v,r-.931+.142*sin(4*i+j))
            leaves(px,py,.306+.061*cos(15*v),.431+.063*cos(i+j),.258+.064*sin(i+j))
        if i%3==0:
            plant(*arc(t,r-.97),.617,.102,False)
    # Close the pocket at the far end of the arc against the cross street.
    qx,qy=curve[-1]
    guide_offset=(r-guide(theta))/(-DU_Y)
    for i in range(14):
        y=qy+i
        xa=qx+i*DU_X/DU_Y
        xb=xa+DU_X/DU_Y
        tube('Kanstin',(xa,y,-.042),(xb,y+1,-.042),.101,W if i%2==0 else D,6)
        for x1,x2,x3,x4,h,c in [(1488.457,xa-5.031,xb-5.031,1488.457,.009,'918c81'),
                                (xa-5.031,xa,xb,xb-5.031,.014,'9d978b')]:
            pts=[pos(u,v,h) for u,v in [(x1,y),(x2,y),(x3,y+1),(x4,y+1)]]
            part('Jalur timur',pts,[(0,1,2,3)],c)
        for d in (-.108,0,.108):
            pts=[pos(u-guide_offset-.294*min(4,v-qy)+d+off,v,.024)
                 for u,v,off in [(xa,y,-.05),(xa,y,.05),(xb,y+1,.05),(xb,y+1,-.05)]]
            part('Jalur pemandu',pts,[(0,1,2,3)],'d9a957')
    part('Halaman',[pos(u,v,.009) for u,v in [(1488.457,cy),(start,cy),(qx,qy),(1488.457,qy)]],
         [(0,1,2,3)],'908b7e')
    wall(1488.457,1492.97,.314)
    for u in row(1490.807,4.495,7):
        leaves(u,.398,1.417,.674,.679)
    bx,by=LED_X,LED_Y
    with facing(bx,by,0,BCA_YAW):
        box('Caisson',0,0,4.659,8.416,.429,4.567,IRON)
        for i in range(25):
            block(0,.24,2.534+i*.178,8.248,.103,.069,'788180')
        for u in row(0,8.282,5):
            block(u,.342,4.67,.111,.11,4.456,D)
        for s in [-1,1]:
            box('Béquille',s*1.645,0,1.325,.247,.477,2.129,'abb8c2',lean=(s*1.427,0))
        foot=[(-.956,.271),(.956,.271),(2.286,2.349),(-2.286,2.349)]
        part('Panel kaki',[pos(u,v,z) for v in (-.172,.172) for u,z in foot],
             [(0,1,2,3),(7,6,5,4)]+[(i,i+4,4+(i+1)%4,(i+1)%4) for i in range(4)],'495665')
        block(0,0,.325,2.194,1.116,.662,'6a726f')
        block(0,-.226,.671,2.35,.073,.097,'c3cccd')
        coffee_billboard()
    solid(bx,by,2.35,1.116,BCA_YAW)
    # An oval stone bed aligned to the screen, inside the larger street radius.
    # Lay out the ironwork by arc length, keeping the foreshortened ends dense.
    def led_point(u,n):
        return bx+cos(BCA_YAW)*u+sin(BCA_YAW)*n,by+sin(BCA_YAW)*u-cos(BCA_YAW)*n
    def border(t,k=1):
        return led_point(5.59*k*sin(t),2.12*k*cos(t)-.31)
    rim=[border(i*tau/48) for i in range(48)]
    part('Tanah taman',[pos(*p,.219) for p in rim],[tuple(range(len(rim)))],'584939')
    for i,(p,q) in enumerate(zip(rim,rim[1:]+rim[:1])):
        dx,dy=q[0]-p[0],q[1]-p[1]
        with facing((p[0]+q[0])/2,(p[1]+q[1])/2,0,atan2(dy,dx)):
            block(0,0,.124,hypot(dx,dy)+.015,.148,.245,'8d9187' if i%2 else '95988d')
            block(0,0,.245,hypot(dx,dy)+.014,.158,.048,IRON)
        t=tau*i/48
        leaves(*border(t,.766),.55+.068*cos(t*9),.651,.414)
        if i%3==0:
            plant(*border(t,.672),1.094,.219,False)
        if i%2==0:
            x2,y2=rim[(i+2)%len(rim)]
            solid((p[0]+x2)/2,(p[1]+y2)/2,hypot(x2-p[0],y2-p[1])+.04,.238,
                  atan2(y2-p[1],x2-p[0]))
    # Each leaf has a pointed top, alternating black veins and silver inserts.
    angles=[-1.768,-1.453,-1.184,-.965,-.781,-.617,-.461,-.305,-.153,0]
    angles.extend(-t for t in reversed(angles[:-1]))
    for i,(a,b) in enumerate(zip(angles,angles[1:])):
        p,q=border(a),border(b)
        dx,dy=q[0]-p[0],q[1]-p[1]
        width=hypot(dx,dy)
        with facing((p[0]+q[0])/2,(p[1]+q[1])/2,0,atan2(dy,dx)):
            block(0,-.012,.289,width+.023,.05,.055,BLACK)
            block(-width/2,0,.606,.044,.054,.664,BLACK)
            for s in [-1,1]:
                tube('Pucuk',(width*.5*s,0,.929),(0,0,1.117),.022,BLACK,5)
                for j in range(3):
                    h=.334+j*.17
                    if i%3==0:
                        graphic('Daun perak',-.021,[(width*s*u,h+v) for u,v in
                                [(.035,0),(.166,.164),(.431,.24),(.328,.089),(.156,.028)]],'b7bbae')
                    else:
                        tube('Urat',(0,0,h),(width*.5*s,0,h+.228),.017,BLACK,4)
            tube('Batang',(0,0,.278),(0,0,1.115),.021,BLACK,5)
    # Clipped hedge separates the lower parking court from the sign garden.
    wall_offset=-3.742
    with facing(*led_point(0,wall_offset),0,BCA_YAW):
        block(0,0,.352,13.305,.345,.712,'5d6057')
        block(0,0,.718,13.384,.424,.095,'868572')
        block(0,0,1.123,13.135,.631,.812,'2e4c2d')
        for u in [-6.39,-4.24,4.24,6.39]:
            block(u,0,.965,.444,.597,1.937,'8b887f')
            block(u,0,1.855,.538,.701,.134,'4f4f48')
            tube('Tutup',(u,0,1.921),(u,0,2.117),.417,IRON,4,r2=.162)
            tube('Bola lampu',(u,0,2.113),(u,0,2.334),.171,CREAM,10)
    solid(*led_point(0,wall_offset),13.38,.688,BCA_YAW)
    for i,u in enumerate(row(0,13.24,16)):
        leaves(*led_point(u,wall_offset),1.425,.752,.565+.124*sin(i*3))
    for side in (-1,1):
        p=led_point(6.248*side,wall_offset+.334)
        tree(*p,8.174)
        leaves(*p,4.489,1.985,1.889)
        for i in range(5):
            leaves(*led_point((5.656+.389*i)*side,wall_offset+.754),1.639,.93,.949)
    for u,v,h in [(1493.117,1.372,1.781),(1493.475,2.84,1.964),(1493.721,4.279,1.715)]:
        leaves(u,v,1.058,1.152,h*.612)
    # The bank side has the LED in its garden and an open path to the warungs.
    end=curve[-1]
    for j in range(10):
        u,v=du_point(end,.92+.567*j,3.825+.09*sin(j))
        leaves(u,v,.263,.482,.329)
        if j%2==0:
            plant(u,v,.67,.038,False)
    for x,y,h in [(1489.3,3.5,11.119),(1493.37,2.84,13.539),
                  (1492.5,21.2,7.239),(*du_point(end,7.132,6.396),8.824)]:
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
    return end

def path_strip(points,width,z,color,kerb=False):
    """Short painted segments follow the actual outline, including the tight tip."""
    index=0
    for (x,y),(u,v) in zip(points,points[1:]):
        span=hypot(u-x,v-y)
        count=max(1,round(span/.71)) if kerb else 1
        for j in range(count):
            t=(j+.5)/count
            with facing(x+(u-x)*t,y+(v-y)*t,z,atan2(v-y,u-x)):
                if kerb:
                    block(0,0,0,span/count+.009,width,.209,BLACK if index%2 else W)
                else:
                    block(0,0,0,span+.031,width,.007,color)
            index+=1


def road_dividers(stop, split_tip):
    # Alternating battered precast barriers, with a low foot and a narrow flared head.
    for i,x in enumerate(row(.48,15.54,7)):
        cross=[(-.28,-.082),(.28,-.082),(.28,.057),(.124,.202),(.09,.521),
               (-.09,.521),(-.124,.202),(-.28,.057)]
        pts=[pos(x+u,-6.4+v,z) for u in (-1.067,1.067) for v,z in cross]
        faces=[(j,(j+1)%8,(j+1)%8+8,j+8) for j in range(8)]
        part('Median beton',pts,faces+[tuple(reversed(range(8))),tuple(range(8,16))],
             ['838177','938f87','7b7d76'][i%3])
        for s in (-1,1):
            block(x+s*.852,-6.4,.526,.123,.178,.012,'b3ad98')
            block(x+s*1.073,-6.4,.392,.014,.118,.088,'eec356')
        solid(x,-6.4,2.153,.546)
    # One white centre line forks around the concrete. Both arms start
    # outside the last foot, so the V is paint only and stays drivable.
    shoulder = 8.985
    for s in (-1,1):
        edge = -6.4+s*.534
        path_strip([(-8.355,edge),(shoulder,edge),(split_tip,-6.4+s*.018)],.113,-.053,CREAM)
        block(stop,-6.4+s*3.403,-.051,.242,5.312,.012,W)
        for d in row(-6.4+s*3.43,5.51,8):
            block(-12.493,d,-.051,2.751,.325,.012,'f5f2e7')
    # A keep-left disc and clipped shrubs at the nose, just before the crossing.
    x=-8.16
    tube('Rambu',(x,-6.4,0),(x,-6.4,2.72),.044,STEEL,8)
    with facing(x,-6.4,2.558,pi/2):
        tube('Pelat',(0,-.039,0),(0,.039,0),.486,'8e9499',24)
        disc('Biru',0,-.043,0,.454,.454,'1356a2')
        graphic('Ikuti kiri',-.052,[(-.325,-.124),(-.137,.213),(-.085,.071),
                                     (.243,.203),(.307,.046),(-.03,-.087),(.023,-.218)],W)
    for x in (-7.6,-8.1,-8.66,-9.19,-9.74):
        leaves(x,-6.401,.251,.321,.32)


def traffic_island(base):
    """A single planted crescent between DU and the turn into Surapati."""
    angle=atan2(-DU_Y,-DU_X)
    x,y=du_point(base,-18,-19)
    plot('pulau-du',x-19,x+19,depth=28,pavement=False)
    lot=lots[-1]
    lot['side']=dict(back=round(y,5),angle=round(angle,8),start=-37,end=1)
    lot['stopLine']=-10.455
    lot['splitTip']=12.45

    # Keep the two tangent points fixed. The outer kerb turns through 145.7
    # degrees from the ITB fence into the lane parallel to the viaduct.
    def street(x,y):
        return x,y-front
    def du(t,d):
        return du_point(base,t,d)
    start=du(-11.3,-12.8)
    radius=(SURAPATI_EDGE-start[0])/(1-DU_Y)
    cx,cy=SURAPATI_EDGE-radius,start[1]+radius*DU_X
    sweep=pi-atan2(DU_X,-DU_Y)
    def arc(i,r=radius):
        a=(i/32-1)*sweep
        return cx+r*cos(a),cy+r*sin(a)
    edge=[arc(i) for i in range(33)]
    # The paved corner wraps around the existing .bdg forecourt.
    for i in range(32):
        for a,b,z,c in [(.001,radius,.009,'9c9a8e'),(radius-1.49,radius-1.217,.024,'dbad4a')]:
            part('Sudut ITB',[pos(*arc(k,r),z) for k,r in [(i,a),(i,b),(i+1,b),(i+1,a)]],
                 [(0,1,2,3)],c)
    # Triangular return to the straight kerb at the end of the ITB lawn.
    junction = (SURAPATI_EDGE,cy+radius*DU_X/(-DU_Y))
    part('Sambungan trotoar',[pos(*p,.009) for p in [(cx,cy),edge[-1],junction]],[(0,1,2)],'9c9a8e')
    path_strip([edge[-1],(SURAPATI_EDGE,cy+45)],.192,-.012,None,True)
    path_strip([arc(32,radius-1.35),(SURAPATI_EDGE-1.35,cy+45)],.27,.028,'dbad4a')
    path_strip(edge,.187,-.012,None,True)
    path_strip([arc(i,radius+.31) for i in range(33)],.098,-.051,W)
    for i in (5,10,15,20,25,30):
        path_strip([arc(i,.1),arc(i,radius-1.55)],.022,.014,'766f69')
    # Fill the curved inlet all the way to the crossing on Surapati.
    slip=edge+[street(SURAPATI_EDGE+5.2,cy+front),street(SURAPATI_EDGE+5.2,8.7),du(-31.4,-9.3),du(-11.3,-11.9)]
    lot['slip']=[[round(a,4),round(b,4)] for a,b in slip]
    for x in row(1523.4,23.4,6):
        block(x,.96,-.143,3.9,12.33,.128,'545456')
    part('Aspal belokan',[pos(*p,-.066) for p in slip],[tuple(reversed(range(len(slip))))],'545456')
    with oriented_site(*base,angle):
        road_dividers(lot['stopLine'],lot['splitTip'])

    # Cubic pieces meet tangentially at the broad nose. In plan, the
    # outer edge bows into the intersection, the inner edge guides the turn.
    def curve(a,b,c,d,n=10):
        return [tuple((1-t)**3*u+3*t*(1-t)**2*v+3*t*t*(1-t)*w+t**3*q
                      for u,v,w,q in zip(a,b,c,d)) for t in (i/n for i in range(n))]
    west=du(-7.16,-6.4)
    bend=street(1524.8,12.18)
    tip=street(1533.78,17.853)
    inner=street(1524.81,18.292)
    ring=(curve(west,du(-7.96,-5.66),du(-12.07,-6.353),du(-17,-5.81))+
          curve(du(-17,-5.81),du(-21.14,-5.35),street(1520.95,12.18),bend)+
          curve(bend,street(1528.61,12.18),street(1533.01,16.37),tip)+
          curve(tip,street(1534.14,18.57),street(1533.38,18.54),street(1532.15,18.18),5)+
          curve(street(1532.15,18.18),street(1529.21,17.34),street(1526.84,17.46),inner)+
          curve(inner,street(1521.12,19.816),du(-14,-7.14),du(-9.47,-6.87))+
          curve(du(-9.47,-6.87),du(-8.55,-6.81),du(-7.3,-6.83),west,4))
    path_strip(ring+[west],.194,.005,None,True)
    part('Pulau hijau',[pos(*p,.078) for p in ring],[tuple(range(len(ring)))],'697642')
    # Offset the line along the normal, never across the curved entry.
    paint=[]
    for i,(x,y) in enumerate(ring):
        dx,dy=ring[(i+1)%len(ring)][0]-ring[i-1][0],ring[(i+1)%len(ring)][1]-ring[i-1][1]
        k=.308/hypot(dx,dy)
        paint.append((x+dy*k,y-dx*k))
    path_strip(paint[2:-1],.098,-.05,CREAM)
    for i in range(23):
        t=-10.09-i*.441
        leaves(*du(t,-6.391+.171*sin(i*.82)),.246,.437,.32 if i<6 else .216)
    for i in range(26):
        x=1521.9+i*.419
        y=13.17+.053*(x-1524.163)**2
        plant(x,y-front,.372+.186*cos(i*2.345),.081,False)
        if i%2==0:
            leaves(x,y-front+.19,.242,.389,.241)
    for x,y in [(1532.16,17.576),(1531.58,17.318),(1531.26,16.794)]:
        for i in range(5):
            tube('Patok',(x,y-front,.061+.155*i),(x,y-front,.216+.155*i),.058,BLACK if i%2==0 else A,8)
    x,y=street(1526.12,15.287)
    tree(x,y,7.68)
    leaves(x,y,5.76,2.582,1.686)
    # Paired equipment poles, control box and the small horn at the tree.
    for x,y,h in [(1521.026,15.626,6.04),(1521.674,15.45,7.141)]:
        tube('Tiang APILL',(x,y-front,0),(x,y-front,h),.079,STEEL,9,r2=.054)
        block(x,y-front,.204,.32,.32,.366,STONE)
        block(x,y-front,3.04,.368,.342,.446,'999d95')
        tube('Corong',(x,y-front,4.12),(x-.415,y-front,4.17),.047,'d4d1b7',10,r2=.171)
    solid(*du(-11.58,-6.41),8.55,.622,angle)
    solid(*du(-18.67,-6.39),5.938,1.17,angle)
    for x,y,w,d,a in [(1522.95,14.94,4.21,2.247,-.41),(1526.28,15.09,4.435,4.03,0),
                      (1530.72,16.256,5.758,1.412,.522)]:
        solid(x,y-front,w,d,a)

    # Both vertical boards stand on the ITB pavement, beyond the turning
    # carriageway. Their faces are visible from the open intersection.
    for i,(x,d,w,h) in enumerate([(1524.5,26.398,3.01,5.95),(1529.57,27.567,3.43,5.11)]):
        y=d-front
        yaw=.135 if not i else -.164
        with facing(x,y,0,yaw):
            tube('Tiang baliho',(0,0,0),(0,0,3.96),.148,STEEL,12)
            tube('Kaki baliho',(0,0,0),(0,0,.32),.219,IRON,12)
            block(0,0,3.59+h/2,w+.19,.264,h+.19,'bdc3c1')
            for z in (3.88,3.55+h*.5,3.29+h):
                block(0,.182,z,w+.024,.126,.093,IRON)
            uv=[[(9,208),(106,213),(105,11),(9,6)],[(164,210),(263,212),(264,67),(166,71)]][i]
            artwork('pulau-du-Baliho'+str(i+1),'itb-du.png',
                    [pos(u,-.14,3.59+v) for u,v in [(-w/2,0),(w/2,0),(w/2,h),(-w/2,h)]],
                    [(u/277,1-v/222) for u,v in uv])
        solid(x,y,.388,.388)
    for i,t in enumerate(['b','d','g','bandung']):
        x,y=street(1521.19+i*1.356,29.396+i*.181)
        with facing(x,y,0,.128):
            block(0,0,1.422,1.234,.366,2.822,'ba522c')
            label(t,0,-.192,1.855,.943,.922 if i<3 else .193,'266aa1' if i<3 else CREAM)
            for z in (.224,.381,.538):
                block(0,-.193,z,1.23,.031,.091,'235884')
        solid(x,y,1.241,.361,.128)
    # Set the crossing across the outbound slip lane, beside the boards.
    for x in row(SURAPATI_EDGE+2.988,5.564,8):
        block(x,cy+.34,-.053,.356,2.194,.012,CREAM)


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
        x=DECK+sign*4.242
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
    block(DECK,y,6.023,14.688,2.291,.801,'8d9091')
    for u in row(DECK,14.154,6):
        block(u,y,6.553,1.624,1.098,.274,IRON)


def underpass_ads():
    # The two illustrated boards flanking the passage face arriving traffic.
    for i,across in enumerate([-16.91,24.524]):
        x=DECK-5.884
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
            ring.append((DECK-s*(half+r*sin(a)),y+s*r*cos(a)))
        for i in range(1,17):
            ring.append((DECK+s*half*(2*i/17-1),y-s*r))
    for i,(p,q) in enumerate(zip(ring,ring[1:]+ring[:1])):
        tube('Kanstin pulau',(*p,-.009),(*q,-.009),.103,K if i%2 else H,6)
        part('Suaka',[pos(DECK,y,.072),pos(*p,.072),pos(*q,.072)],[(0,1,2)],'918977')
    for s in [-1,1]:
        block(DECK,y+s*1.602,.127,7.223,.793,.183,'656b48')
        for i,u in enumerate(row(DECK,7.094,8)):
            leaves(u,y+s*1.629,.472,.564,.497+.069*cos(i))
    for i,u in enumerate(row(DECK,4.435,6)):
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
    for s in [-1,1]:
        for i,x in enumerate([1544.91,1554.66,1564.48,1574.36]):
            d=s*11.97-.086*(x-CROSS)
            shade_tree(x+.476*s,d,10.937+1.78*sin(i*3.72+s))
            block(x,d-front,.045,3.166,1.159,.202,'685c4d')
            for dx in [-.979,0,.979]:
                leaves(x+dx,d-front,.421,.676,.361)
        for i,x in enumerate([1545.721,1554.92,1560.26,1571.9],1):
            d=s*(34.147+3.26*cos(i*2.78))
            shade_tree(x,d,12.892+1.93*cos(x))
        for d in [44.982,53.628,62.321,71.774]:
            shade_tree(1547.248+2.28*sin(d),d*s,12.5+2.15*cos(d))
    # Looking through the columns from the ITB fence, the opposite tree
    # belt and low roofs break up the gap between the two distant rows.
    for i,x in enumerate((1557.3,1568.7,1580.4,1592.3)):
        v=53.6+3.5*i-front
        block(x,v,2.521,11.732,8.61,5.339,('b3afa2','bbb7ac')[i%2])
        roof(x,v,5.211,12.707,9.214,2.139,'735b53' if i%2 else '544d47')
        for z in (1.421,3.888):
            dark_glass(x,v-4.381,z,10.591,1.726,9,'8f9284')
        for j in (-1,1):
            shade_tree(x+j*2.94,v+front-7.029+1.4*sin(i+j),10.622+2.45*cos(i*2.47+j))
            leaves(x+j*2.94,v-7.703,1.044,3.324,1.342+.215*j)
    with facing(1584.578,-4.569-front,0,-pi/2-.086):
        for i in range(-3,7):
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
    plot('pasupati-pier',DECK-8.4,DECK+8.4,depth=156,pavement=False)
    lots[-1]['offset']=-78-front
    # Both surface lanes run alongside the deck. Keep the opening between
    # the two round refuges clear across the full width of Juanda.
    width=DECK-SURAPATI_EDGE
    lots[-1]['surapati']=dict(halfWidth=round(width,3),halfLength=78,
                               refuge=[-16.91,24.524],median=7.087)
    for i in range(26):
        block(DECK,-front-75+6*i,-.143,width*2,6,.128,'545456')
    for s,d in [(-1,-16.91),(1,24.524)]:
        stop=78-abs(d)
        for i in range(10):
            v=d-front+s*(i+.5)*stop/10
            block(DECK,v,-.015,14.174,stop/10,.139,'797970')
            for side in (-1,1):
                u=DECK+side*7.087
                path_strip([(u,v-stop/20),(u,v+stop/20)],.179,-.014,None,True)
                path_strip([(u+side*.233,v-stop/20),(u+side*.233,v+stop/20)],.113,-.051,CREAM)
                if i > 0:
                    block(u-side*1.435,v,.108,1.024,stop/10,.17,'65704a')
                    for y in row(v,stop/10,4):
                        leaves(u-side*1.435,y,.391,.815,.418+.069*cos(y))
    solid(DECK-6.5,24.524-front,.197,.197)
    for d in [-66.85,-41.54,-16.91,24.524,45.77,66.971]:
        pier(d)
    # Cut the long girders into sections: the city's elevation is sampled per vertex.
    for i,v in enumerate(row(-front,156,12)):
        box('Pelat beton',DECK,v,7.851,16.824,13,.612,'919595')
        box('Perkerasan',DECK,v,8.182,16.248,13,.108,'45464a')
        for u in row(DECK,14.154,6):
            block(u,v,7.119,1.417,13,.898,'555758')
            block(u,v,6.703,1.953,13,.216,'47494b')
            for s in [-1,1]:
                box('Haunch',u+s*.878,v,7.424,.332,13,.312,IRON,lean=(s*.303,0))
        block(DECK,v+6.261,7.029,14.986,.401,.794,'616363')
        block(DECK,v,8.527,.348,13,.612,'8a8e8c')
        for s in [-1,1]:
            u=DECK+s*8.151
            block(u,v,8.683,.413,13,.998,'aeb5af')
            block(u,v,8.244,.582,13,.334,'878f8c')
            block(u,v,9.201,.459,13,.135,'9eaba7')
            block(u,v,9.41,.115,13,.109,'bb4b35')
            for t in row(v,13,7):
                block(u,t,9.28,.138,.084,.286,'ffc956')
            block(DECK+s*7.49,v,8.246,.133,13,.011,'efdcac')
            for t in [v-3.25,v+3.25]:
                block(DECK+s*3.876,t,8.247,.127,3.557,.019,CREAM)
        if i%2==0:
            tube('PJU',(DECK,v,8.35),(DECK,v,15.38),.105,STEEL,7,r2=.067)
            for s in [-1,1]:
                tube('Lengan lampu',(DECK,v,15.269),(DECK+s*1.729,v,16.327),.042,S,6)
                block(DECK+s*1.815,v,16.334,.596,.267,.1,IRON)
                block(DECK+s*1.845,v,16.278,.491,.24,.038,'fff5cb')
    for i,y in enumerate(row(-front,94.24,40)):
        with facing(DECK-8.452,y,0,-pi/2):
            parapet_tile(i)
    # Depth under the bridge, two expansion joints and the central clearance sign.
    for d in [-16.91,24.524]:
        block(DECK,d-front,8.239,16.49,.111,.037,BLACK)
        for side in [-1,1]:
            block(DECK+side*8.309,d-front,8.603,.597,.109,1.372,IRON)
    with facing(DECK-7.571,-front,0,-pi/2):
        block(0,0,7.077,2.145,.079,.706,CREAM)
        label('6,0 m',0,-.079,7.046,1.297,.393,K)
    underpass_ads()
    refuge(-16.91)
    refuge(24.524)
    with oriented_site(DECK-CROSS,0,0):
        backdrop()
