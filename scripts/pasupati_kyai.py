"""North curb of Dipati Ukur and the skew return into Jl. Kyai Gede Utama.

Metres from the end of the BCA garden. The restaurant fronts face Dipati
Ukur. The radio entrance and guard hut face each other across Kyai Gede.
"""
from contextlib import contextmanager
from math import atan2, ceil, cos, pi, sin, tau
from random import Random

from dago_kit import (A, B, C, D, G, H, K, M, N, R, S, W, block, box, disc,
                      graphic, leaves, letters, lots, panel, part, plant, pos,
                      roof, row, solid, tube)
from dago_frontage import graffiti, sliding, sloping_sheet
from juanda_street import (building, cone, dark_glass, facing, oriented_site,
                           parked, plot, tiled_gable)
from pasupati_bridge import du_point
from pasupati_warung import (END, HEADING, INK, STEEL, TIMBER, counter, frontage,
                             scooter_at, shade, sheet, tree_pit)

# Project DU_KYAI_GEDE and the line to KYAI_GEDE_MID onto the DU tangent.
JUNCTION, HALF_DU, HALF_KYAI = 128.175406, 6.4, 4.2
ANGLE = atan2(144.384,86.756)
CS, SN = cos(ANGLE), sin(ANGLE)
DU_BEND = atan2(10.931,131.633)
# Intersection of the two road edges, measured along each street.
SKEW = ANGLE - DU_BEND
KYAI_TIP = (HALF_DU + HALF_KYAI*cos(SKEW))/sin(SKEW)
DU_TIP = (HALF_KYAI + HALF_DU*cos(SKEW))/sin(SKEW)
IRON, TILE, SLATE, PALE, BLUE = '353536', '9c523b', '49433f', 'ece9dc', '215499'
CORNER = (119.92,13.33)
RADIUS = 4
# Rotation centre of the curved balcony, expressed in the second curb frame.
TURN = (CORNER[0]-JUNCTION)*CS+(CORNER[1]+HALF_DU)*SN
FACE = (JUNCTION-CORNER[0])*SN+(CORNER[1]+HALF_DU)*CS-HALF_KYAI-RADIUS


def kyai_point(a,v=0,side=1):
    """a runs away from the junction, v inland from either road edge."""
    d=side*(HALF_KYAI+v)
    return JUNCTION+a*CS-d*SN,-HALF_DU+a*SN+d*CS


@contextmanager
def side_lot(base,key,name,start,end,entry,depth,side=1):
    mid=(start+end)/2
    station,back=du_point(base,*kyai_point(mid,0,side))
    origin=du_point(base,*kyai_point(0,0,side))
    yaw=HEADING+ANGLE+(pi if side<0 else 0)
    w=end-start
    plot(key,station-w/2,station+w/2,name,station+side*(entry-mid),depth,pavement=False)
    lots[-1]['side']=dict(back=round(back,5),angle=round(yaw,8),start=start,end=end,
                          street='Jl. Kyai Gede Utama',curb=side)
    with oriented_site(*origin,yaw):
        yield


def grate(x,y,w,d=.308):
    block(x,y,.042,w,d,.035,'282728')
    n=ceil(w/.107)
    for u in row(x,w,n):
        block(u,y,.065,.038,d,.024,'63594f')
    for s in (-1,1):
        block(x,y+s*d/2,.065,w,.033,.024,'544c43')


def planting(x,y,h,r,seed):
    tree_pit(x,y,1.28,.834,seed)
    shade(x,y,h,r,seed)
    for i in range(7):
        a=i*tau/7
        plant(x+.692*cos(a),y+.48*sin(a),.306+.1*cos(i*1.8),.032,False)


def pavers(x,y,w,d,z,seed):
    """Weathered staggered brick courses, batched by tint for the GLB."""
    rng=Random(seed)
    colors=['837f74','898572','75756a','80796f','888475']
    groups=[([],[]) for _ in colors]
    cols,rows=ceil(w/.452),ceil(d/.222)
    for j in range(rows):
        v=y+d*(j/rows-.5)
        for i in range(cols+j%2):
            a=max(0,i-.5*(j%2))
            b=min(cols,i+1-.5*(j%2))
            l=x+w*(a/cols-.5)+.004
            r=x+w*(b/cols-.5)-.004
            verts,faces=rng.choice(groups)
            k=len(verts)
            verts.extend(pos(u,t,z) for u,t in [(l,v),(r,v),(r,v+d/rows-.008),(l,v+d/rows-.008)])
            faces.append((k,k+1,k+2,k+3))
    for (verts,faces),c in zip(groups,colors):
        part('Paving bata',verts,faces,c)


def vent(x,y,z):
    """Wall-mounted condenser with round fan and two angle brackets."""
    block(x,y-.179,z,.81,.351,.556,'c6c1b1')
    disc('Kipas',x-.093,y-.36,z,.224,.222,'565452',16)
    for i in range(7):
        u=(i-3)*.058
        block(x-.093+u,y-.369,z,.013,.014,2*(.052-u*u)**.5,S)
    for side in (-1,1):
        block(x+side*.258,y-.175,z-.311,.048,.437,.053,D)
    block(x+.293,y-.361,z+.154,.102,.024,.048,B)


def breeze_blocks(x,y,w):
    # Small terracotta perforations below the Gacoan glazing.
    block(x,y,.625,w,.108,.931,'542e26')
    for j in range(4):
        block(x,y-.088,.17+j*.298,w,.133,.058,'bc7056')
    n=round(w/.328)
    for i in range(n+1):
        u=x-w/2+w*i/n
        block(u,y-.082,.618,.058,.129,.904,'cb856a')
        if i==n:
            continue
        for j in range(3):
            z=.319+j*.298
            box('Roster',u+w/n/2,y-.113,z,.054,.107,.268,TILE,
                lean=(.221 if (i+j)%2 else -.221,0))


def gacoan():
    # Parking is set well in front of the two-storey dining room.
    x=85.223
    building('mie-gacoan-du',x,12.83,24.37,10.625,6.576,PALE,'635c55')
    roof(81.612,18.126,6.58,17.886,11.123,1.72,'5f5952')
    for u in (75.34,79.27,83.2,87.13):
        dark_glass(u,12.806,5.342,3.33,1.572,3,'6c5042')
        block(u,12.739,4.471,3.58,.218,.138,C)
    # Right-hand charcoal gable, vertical profile, luminous red roundel and wordmark.
    g=92.73
    tiled_gable(g,12.377,6.293,9.228,10.994,2.039,'2a2b31','53504c',W)
    block(g,12.56,5.036,9.27,.457,2.529,'2e2e34')
    for t in row(g,9.12,39):
        h=2.43+2.021*(1-abs(t-g)/4.62)
        block(t,12.303,3.86+h/2,.029,.062,h,'45444a')
    for s in (-1,1):
        block(g+s*4.656,12.394,5.039,.182,.444,2.632,W)
    block(g,12.187,5.512,4.058,.1,2.053,'212028')
    disc('Mie',g,12.12,6.403,.763,.54,'eb3f69')
    letters('MIE',g,12.105,6.408,.944,.531,W,'trebucbd.ttf',.014)
    for i in range(2):
        tube('Sumpit',(g+.69+i*.09,12.106,6.49),(g+.76+i*.146,12.106,6.919),.023,'ef5a77',5)
    letters('GACoAN',g,12.082,5.437,3.664,1.012,'7eefff','segoeuil.ttf',.062)
    block(g,12.068,4.805,3.727,.062,.054,'a4f6ff')
    letters('MIE PEDAS',g-1.129,12.052,4.598,1.487,.182,'fe5372',depth=.012)
    letters('No. 1 di Indonesia',g+.821,12.052,4.599,1.996,.183,W,depth=.012)
    block(84.892,12.446,5.453,2.852,.81,2.966,'302f33')
    for i,t in enumerate(('MIE','JU','GA')):
        letters(t,84.892,12.029,6.282-i*.784,2.13,.672,A if i!=1 else W,'impact.ttf')
    letters('SEJAK 2016',84.892,12.028,4.267,1.18,.136,W)
    # Steel frames, folded open entrance and a pencil-thin yellow strip on the glass.
    block(x,12.045,.124,24.725,1.885,.218,'696460')
    for j,u in enumerate(row(x,24.372,8)):
        dark_glass(u,12.679,1.885,2.99,3.312,3)
        block(u,12.559,1.481,2.967,.035,.044,'d4ab58')
        if j in (0,1,6,7):
            breeze_blocks(u,12.503,2.96)
        if j==4:
            panel('Hall',u,12.53,1.738,2.12,2.986,'1b2223')
            for side in (-1,1):
                with facing(u+side*1.074,12.315,0,side*.68):
                    dark_glass(0,0,1.74,.52,3.026,1)
                    block(-side*.151,-.099,1.49,.025,.035,.634,S)
    for j in range(9):
        u=x-12.186+3.0465*j
        block(u,11.424,1.87,.128,.164,3.494,K)
        block(u,11.424,.824,.203,.221,1.282,W)
        solid(u,11.424,.182,.212)
    sloping_sheet(x,10.984,3.483,25.008,1.94,.417,'d5d3c4',.167)
    block(x,11.237,3.417,25,.133,.122,'514f48')
    # Broad entrance with the pin mural on the end wall.
    block(74.129,5.461,1.538,3.175,.279,3.05,'dddad1')
    solid(74.129,5.461,3.176,.278)
    for j in range(12):
        block(74.129,5.316,.168+j*.242,3.145,.019,.012,'978f84')
    disc('Pin',73.298,5.286,1.975,.549,.548,INK)
    graphic('Pin',5.284,[(72.801,1.762),(73.795,1.762),(73.293,.481)],INK)
    disc('Pin',73.298,5.261,1.975,.303,.293,'bf685c')
    for text,z in [('YOU',2.138),('ARE',1.461),('HERE',.782)]:
        letters(text,74.748,5.266,z,1.542,.567,INK,'impact.ttf')
    pavers(86.679,7.839,21.771,6.21,.041,744)
    for j in range(13):
        u=75.788+j*1.773
        block(u,8.297,.05,.064,4.593,.013,'d7b269')
        block(u+.175,6.022,.05,.415,.049,.013,'cfb168')
    # Ticket shelter with a split drive, low chain posts and corrugated drain grates.
    for u in (78.44,84.62):
        grate(u,2.654,4.49,.352)
    for u in (76.11,78.167,81.02,82.663,86.779,91.959,97.674):
        tube('Patok',(u,2.978,.012),(u,2.978,1.164),.036,K,6)
        tube('Kuning',(u,2.978,.64),(u,2.978,1.168),.04,A,6)
        solid(u,2.978,.091,.091)
    for u in (81.357,82.347):
        for v in (3.34,5.41):
            block(u,v,1.324,.086,.082,2.613,K)
            tube('Siku',(u,v,2.021),(81.842,v,2.546),.039,K,5)
        block(u,4.322,.552,.24,2.14,1.026,'525356')
        solid(u,4.322,.24,2.14)
    for s in (-1,1):
        for v in (3.028,5.758):
            tube('Rangka',(81.852,v,2.853),(81.852+s*1.52,v,2.367),.052,IRON,5)
        sheet('Pos parkir',[pos(81.852+s*k,y,2.881-.318*k) for k,y in
                             ((0,2.96),(1.57,2.96),(1.57,5.81),(0,5.81))],
              [(0,1,2,3) if s>0 else (3,2,1,0)],'42474a')
    block(81.833,3.416,.729,.423,.441,1.384,'db8a22')
    block(81.833,3.184,1.154,.338,.042,.257,K)
    solid(81.853,3.46,1.213,.58)
    for u in (80.264,83.484,96.248):
        cone(u,3.629)
    for u in (87.17,88.627):
        block(u,3.186,1.024,.048,.068,2.047,K)
        solid(u,3.186,.067,.069)
    block(87.898,3.181,1.432,1.536,.069,1.139,'336088')
    block(87.898,3.138,1.229,1.497,.02,.606,'ab3b52')
    for txt,z,w,h in [('PARKIR',1.763,1.229,.252),('KHUSUS PELANGGAN',1.354,1.354,.126),
                        ('MIE GACOAN',1.125,.968,.122)]:
        letters(txt,87.898,3.122,z,w,h,W)
    for i in range(3):
        scooter_at(92.175+i*.941,7.349+i*.27,.855+.078*i,i+2)
    planting(76.22,1.63,12.28,5.37,25)
    shade(74.409,8.22,11.53,4.61,26)
    # White service hut immediately before the ornate gate.
    building('gacoan-gudang',97.025,5.52,2.722,4.381,2.478,'d8d8d1')
    sloping_sheet(97.028,5.148,2.514,2.993,4.949,.456,'565354')
    block(96.467,5.489,1.097,1.212,.092,2.021,IRON)
    graffiti(97.794,5.445,1.412,.813,.787,INK)


def madtari():
    x=100.171
    building('cafe-madtari',x,10.267,3.501,9.542,6.218,'d6cebb')
    dark_glass(x,10.232,4.903,2.89,1.958,3,'8d826c')
    # Patinated steel canopy and a shallow arched pair of gates.
    sloping_sheet(x,3.003,3.452,3.71,7.682,.312,'343436')
    for side in (-1,1):
        u=x+side*1.542
        block(u,3.212,1.719,.153,.146,3.461,'563e31')
        block(u,6.747,3.352,.114,7.637,.14,INK)
        block(u,6.737,1.132,.141,6.75,2.236,'b0a392')
        solid(u,6.774,.17,7.206)
        for i in range(12):
            a,b=(i+.5)*.12,i*.12
            h=2.126-.359*a*a
            block(x+side*a,3.393,h/2,.029,.052,h,'523936')
            tube('Lengkung',(x+side*b,3.393,2.126-.359*b*b),
                 (x+side*(b+.12),3.393,2.126-.359*(b+.12)**2),.049,'563937',6)
        for z in (.443,1.208):
            block(x+side*.724,3.397,z,1.454,.066,.04,'533731')
            for i in range(3):
                u=x+side*(.253+i*.472)
                for a in (-1,1):
                    tube('Kisi',(u-.241,3.35,z),(u,3.35,z+.259*a),.014,'835741',4)
                    tube('Kisi',(u,3.35,z+.259*a),(u+.241,3.35,z),.014,'835741',4)
    solid(x,3.384,3.056,.126)
    block(x,3.246,2.816,3.026,.098,.84,'655134')
    letters('CAFE MADTARI',x,3.188,2.94,2.668,.287,'fbd783','georgiab.ttf',.009)
    letters('ROTI BAKAR   •   PISANG KEJU',x,3.188,2.589,2.487,.114,'e5d9b7')
    block(x+.757,3.281,1.114,1.076,.031,.403,'c5aa5d')
    letters('DILARANG PARKIR',x+.757,3.255,1.117,.973,.127,INK)
    with facing(x+1.461,2.968,2.83,-pi/2):
        block(0,0,0,1.181,.078,.442,'e2b854')
        letters('MADTARI',0,-.061,0,1.019,.233,INK,'impact.ttf')


def bistro_set(x,y,z):
    tube('Kaki meja',(x,y,z),(x,y,z+.688),.041,K,7)
    tube('Tapak',(x,y,z),(x,y,z+.047),.213,K,9)
    tube('Meja',(x,y,z+.681),(x,y,z+.734),.415,'946b4a',12)
    solid(x,y,2.177,.683)
    for s in (-1,1):
        u=x+s*.755
        tube('Rotan',(u,y,z+.411),(u,y,z+.46),.259,'ad8755',10)
        for a in (-1,1):
            for b in (-1,1):
                tube('Kaki',(u+a*.238,y+b*.176,z),(u+a*.154,y+b*.135,z+.422),.017,INK,5)
            tube('Sandaran',(u+s*.181,y+a*.155,z+.423),
                 (u+s*.297,y+a*.195,z+.861),.018,'c19e67',5)
        for h in (.671,.734,.798,.86):
            block(u+s*(.226+(h-.625)*.297),y,z+h,.027,.405,.043,'b6915c')


def laanor():
    x=105.48
    lots[-1]['terrace']=dict(x=x,width=6.813,steps=1.913,start=2.884,top=3.62,back=8.97,height=.389)
    building('laanor-kedai',x,8.972,6.925,9.624,3.412,'a26249')
    building('laanor-atas',x,13.172,7.014,7.191,7.724,'cecabd')
    dark_glass(x,13.136,6.543,6.295,2.138,7,'857868')
    block(x,13.125,7.846,7.373,1.727,.162,C)
    block(x,6.287,.192,6.823,5.346,.375,'8f5139')
    pavers(x,6.287,6.827,5.346,.396,106)
    for i in range(2):
        block(x,3.068+.367*i,.105+.09*i,1.913,.385,.18+.18*i,'b3a490')
        block(x,2.896+.367*i,.191+.184*i,1.92,.026,.038,C)
    for s in (-1,1):
        block(x+2.19*s,3.609,.219,2.446,.162,.418,'925439')
        solid(x+2.19*s,3.609,2.446,.163)
        solid(x+3.364*s,6.286,.149,5.354)
        plant(x+s*1.116,3.788,.971,.397)
        for i in range(3):
            block(x+2.19*s,3.519,.111+i*.118,2.438,.014,.013,'704130')
        for v in [4.978,7.215]:
            bistro_set(x+1.844*s,v,.394)
    dark_glass(x+1.482,8.865,1.907,3.468,2.407,4,'513728')
    block(x+1.478,8.628,1.106,3.498,.514,.098,TIMBER)
    block(x-1.793,8.907,1.647,2.768,.193,3.118,INK)
    for u in row(x-1.794,2.69,14):
        block(u,8.784,1.648,.029,.1,3.136,'3c3835')
    block(x-1.788,8.622,3.387,2.796,.438,1.029,PALE)
    letters('LAANOR',x-1.791,8.392,3.538,2.232,.319,IRON,'georgia.ttf',.016)
    letters('C O F F E E',x-1.791,8.389,3.164,1.263,.123,IRON,'georgia.ttf')
    sloping_sheet(x+1.509,7.482,2.969,3.836,1.532,.91,'373437')
    block(x+1.509,7.517,2.846,3.836,.076,.223,'373437')
    planting(103.334,1.625,11.927,4.96,23)


def balado():
    x=112.749
    building('dendeng-balado-du',x,9.382,7.438,9.081,6.831,PALE,SLATE)
    roof(x,13.873,6.814,8.32,10.252,1.947,SLATE)
    dark_glass(x,9.309,5.26,5.847,1.788,5,'655442')
    dark_glass(x-1.653,9.313,1.691,3.28,2.83,3,TIMBER)
    block(x+1.387,9.318,1.521,2.354,.134,2.989,'865639')
    for side in (-1,1):
        block(x+side*2.368,6.969,.517,2.421,.177,.98,'a8a195')
        solid(x+side*2.368,6.971,2.41,.178)
        counter(x+side*2.398,7.56,.018,1.385,.528,.752)
        for j in range(2):
            u=x+side*(3.392-.218*j)
            tube('Penyangga',(u+side*.514,6.994,.054),(u,6.173,3.131),.04,'d5d3c8',6)
    sloping_sheet(x,6.135,3.125,7.882,3.475,.369,'72635c')
    block(x,6.161,3.329,7.802,.113,.941,'f8f5ed')
    def title(u,y,z,w,h):
        letters('Dendeng',u-.209*w,y,z,.544*w,h,'765240','trebuc.ttf',.009)
        letters('Balado',u+.297*w,y,z,.426*w,h,'c94137','trebuc.ttf',.009)
    title(x,6.093,3.416,6.445,.462)
    letters('Resep Warisan Sejak 1969',x,6.093,3.044,2.547,.126,'614d40')
    with facing(109.641,1.591,2.568,-.757):
        block(0,0,-.47,.091,.104,4.196,IRON)
        block(0,0,.074,1.181,.145,2.434,IRON)
        panel('Dendeng',0,-.076,.069,1.106,2.322,W)
        title(0,-.079,.354,1.012,.168)
        panel('Merah',0,-.084,-.544,1.074,.784,'923129')
        disc('Cap',0,-.086,.832,.258,.232,'d1a14a')
    solid(109.641,1.591,.143,.155)
    shade(109.558,1.062,11.518,4.61,24)
    parked(112.288,4.301,'ece9e3',pi+.046,4.06)
    for i in range(3):
        scooter_at(115.064+.123*i,2.225+i*1.254,1.081,i+3)


def co_arc():
    """The curved veranda binds two elevations without rotating either street."""
    def arc(t,r,h):
        return CORNER[0]+r*sin(t),CORNER[1]-r*cos(t),h
    for j in range(14):
        a,b=ANGLE*j/14,ANGLE*(j+1)/14
        for h,k,r,s,c in [
            (.016,1.1,RADIUS,RADIUS,'607ea4'),(1.1,3.067,RADIUS,RADIUS,PALE),
            (3.069,3.251,5.52,5.52,IRON),(3.251,3.584,5.52,4.529,SLATE),
            (3.584,4.038,4.529,4.16,'514b47'),(4.038,4.185,4.16,4.16,C),
            (4.186,6.627,3.211,3.211,PALE),(6.627,6.763,4.21,4.21,INK),
            (6.763,8.772,4.21,0,SLATE)]:
            verts=[pos(*arc(t,u,z)) for t,u,z in ((a,r,h),(b,r,h),(b,s,k),(a,s,k))]
            part('Serambi melengkung',verts[:3] if s==0 else verts,[(0,1,2) if s==0 else (0,1,2,3)],c)
        for r,h in [(4.16,4.188),(4.21,6.625),(5.52,3.072)]:
            part('Soffit',[pos(*arc(a,0,h)),pos(*arc(a,r,h)),pos(*arc(b,r,h))],[(0,1,2)],C)
        for h,r in [(3.362,5.21),(3.476,4.87),(3.677,4.468),
                    (3.827,4.359),(4.319,4.068),(4.642,4.068)]:
            tube('Lis',arc(a,r,h),arc(b,r,h),.022 if h<4 else .035,INK,5)
        if j%3==0:
            tube('Pagar',arc(a,4.068,4.183),arc(a,4.068,4.668),.026,INK,5)
            tube('Sirap',arc(a,4.21,6.782),arc(a,0,8.822),.043,'676055',5)
        if j%4==0:
            with facing(*arc(a+.073,3.234,5.402),a+.073):
                dark_glass(0,0,0,.714,1.534,1,TIMBER)
    for j,char in enumerate('CO&CO'):
        t=ANGLE/2+(j-2)*.142
        with facing(*arc(t,4.124,4.574),t):
            letters(char,0,-.048,0,.464,.386 if j==2 else .517,W,'georgia.ttf',.054)
    solid(121.11,12.145,4.562,2.989,ANGLE/2)


def veranda(x,y,w):
    # Three pitches form the skirt roof. The fascia follows the balcony above.
    for a,b,h,k in [(1.52,.529,3.251,3.584),(.529,.16,3.584,4.038)]:
        sheet('Sirap',[pos(x+u,y-v,z) for u,v,z in
                       [(-w/2,a,h),(w/2,a,h),(w/2,b,k),(-w/2,b,k)]],[(0,1,2,3)],SLATE)
        for j in range(1,4):
            block(x,y-a+(a-b)*j/4,h+(k-h)*j/4,w,.049,.047,'373536')
    block(x,y-1.52,3.156,w,.08,.188,IRON)
    block(x,y+.396,4.111,w,1.111,.15,C)
    for h in (4.302,4.642):
        block(x,y-.072,h,w,.052,.055,INK)
    for u in row(x,w,ceil(w/1.624)):
        block(u,y-.072,4.422,.052,.049,.526,INK)


def coco():
    # Rounded sidewalk leading to the blue fence. The apron between the
    # tangent and both walls is shared with the Mara parking court.
    x=116.468
    p0=kyai_point(TURN)
    p1=kyai_point(TURN,FACE)
    outer=[(x,0),(124.73,0),(125.94,.151),(126.705,.495),(127.284,1.009),
           kyai_point(6.635),p0]
    lot=outer+[p1,CORNER,(x,CORNER[1])]
    part('Halaman CO&CO',[pos(*p,.025) for p in lot],[tuple(range(len(lot)))],'868173')
    for j,(p,q) in enumerate(zip(outer,outer[1:])):
        tube('Bibir jalan',(*p,-.043),(*q,-.043),.081,'9b907c' if j==0 else '71685b',6)
    for t in (122.02,123.61):
        block(t,6.041,.034,.052,4.522,.01,'c4b794')
    pavers(119.451,5.192,5.94,7.463,.038,78)
    for i in range(6):
        scooter_at(117.617+.842*i,3.353+i*.469,.54,i)
    parked(124.544,5.281,'eaeae2',-.846,4.194)
    planting(120.717,1.182,12.423,5.433,43)
    planting(125.528,1.479,12.096,4.63,39)
    block(118.194,9.537,1.593,3.452,.394,3.123,'e9e6d8')
    building('co-co-hoek',118.194,10.108,3.452,8.416,6.631,PALE,SLATE)
    dark_glass(118.174,9.31,1.463,2.985,2.631,3)
    dark_glass(118.147,10.071,5.468,2.062,1.665,3,TIMBER)
    solid(118.194,9.539,3.451,.392)
    veranda(118.194,9.333,3.452)
    roof(118.25,14.429,6.772,4.649,10.648,1.98,SLATE)
    co_arc()


def wire_panel(x,y,w,angle=0):
    with facing(x,y,0,angle):
        for z in (.177,1.432):
            block(0,0,z,w,.057,.053,BLUE)
        for j in range(9):
            block(0,0,.291+j*.124,w,.011,.012,'295da7')
        for u in row(0,w,ceil(w/.142)):
            block(u,0,.783,.013,.015,1.233,BLUE)
        for u in (-w/2,0,w/2):
            block(u,0,.781,.062,.076,1.417,BLUE)
            tube('Siku',(u,0,1.418),(u,.476,.065),.023,BLUE,5)
    solid(x,y,w,.099,angle)


def radio():
    # Kyai side. Leave the centre of the fence open for a car to enter.
    y=FACE
    length=31.52-TURN
    x=TURN+length/2
    building('mara-studio',x,y,length,8.09,6.646,PALE,SLATE)
    block(x,y-.05,.634,length,.142,1.269,'638abb')
    block(x,y-.086,.243,length,.114,.483,'655952')
    veranda(x,y,length)
    roof(x,y+4.167,6.768,length+1.46,10.292,2.223,'484649')
    # Secondary roof over the first two bays closest to the corner.
    roof(17.578,y+2.697,6.871,6.128,7.836,1.664,'50494a')
    for u in (14.357,17.155,21.322,24.44,29.468):
        dark_glass(u,y-.062,5.416,1.754,1.633,2,TIMBER)
        block(u,y-.123,4.561,1.881,.292,.099,C)
    for u in (18.805,19.953,27.612,30.914):
        vent(u,y-.067,4.993)
    for u in (13.201,22.907,29.718):
        tube('Talang',(u,y-.242,3.793),(u,y-.242,6.592),.038,H,6)
    for u in (14.775,18.951,22.904,26.739,29.414):
        dark_glass(u,y-.119,1.56,1.434 if u!=14.775 else 2.21,2.67,2,INK)
    for i in range(15):
        u=TURN+i*.294
        tube('Teralis',(u,y-.251,.148),(u+.721,y-.251,2.85),.013,BLUE,5)
        tube('Teralis',(u+.721,y-.251,.148),(u,y-.251,2.85),.013,BLUE,5)
    for u in (TURN,TURN+2.411,TURN+4.872):
        block(u,y-.251,1.528,.067,.079,2.927,BLUE)
    for u in (18.681,20.706):
        block(u,y-.286,1.936,1.768,.096,.889,'b68c52')
    for z in (1.14,1.85):
        vent(24.14,y-.131,z)
    block(26.171,y-.064,5.469,1.071,.091,1.048,INK)
    for txt,z in [('LOKA',5.611),('LIMA',5.377)]:
        letters(txt,26.171,y-.127,z,.806,.198,PALE)
    letters('WORKS & CO.',26.171,y-.127,5.178,.731,.089,C)
    for i in range(2):
        block(22.891,y-.39+i*.249,.079+i*.086,1.744,.5,.163+i*.161,'968b7b')
    block(33.235,8.139,1.523,5.165,4.671,3.128,'e2e1da')
    solid(33.235,8.139,5.165,4.671)
    block(33.232,5.778,.734,5.184,.121,1.435,'6494ce')
    block(33.223,8.041,3.124,5.786,5.019,.214,'3878bf')
    block(31.729,5.654,1.186,1.138,.155,2.278,B)
    block(33.231,5.763,3.747,4.668,.212,.841,'bfc5c6')
    for text,u,z,w,h,c in [('106.7',32.105,3.786,2.114,.667,'ec8235'),
                            ('Mara',34.23,3.866,1.783,.51,'2889ce'),('FM',34.147,3.471,.61,.174,B)]:
        letters(text,u,5.591,z,w,h,c,'trebucbd.ttf',.068)
    # Ribbed water tank, access ladder, blue mobile fencing and drainage slots.
    for z in (.163,.445,.797,1.147,1.491,1.832):
        tube('Ring tandon',(33.61,4.889,z),(33.61,4.889,z+.053),.811,'bc4935',16)
    tube('Tandon',(33.61,4.889,.088),(33.61,4.889,1.942),.795,'c43f29',16)
    tube('Tutup',(33.61,4.889,1.942),(33.61,4.889,2.143),.781,'bc4130',16,r2=.431)
    solid(33.61,4.889,1.61,1.61)
    for u in (32.625,33.152):
        tube('Tangga',(u,3.475,.065),(u,4.067,2.447),.032,S,6)
    for j in range(7):
        block(32.888,3.51+j*.082,.222+.331*j,.52,.038,.038,H)
    wire_panel(14.97,1.916,4.308)
    wire_panel(17.138,5.321,6.829,pi/2)
    wire_panel(27.682,1.971,5.847)
    wire_panel(33.316,1.971,5.436)
    for u in (17.707,24.268):
        grate(u,1.797,1.321,.877)
    for u in (18.164,21.273,24.337,27.394):
        block(u,5.256,.049,.049,4.683,.017,'bbb8a5')
    parked(14.95,5.89,'d4d1c8',.015,4.18)
    parked(19.58,5.77,'f3f3ef',-.116,4.445)
    parked(25.97,5.417,'dededa',.083,4.629)
    for i in range(4):
        scooter_at(28.669+.968*i,3.799,.344,i+6)
    # Stacked crates and the small yellow wheelie bin beside the annex.
    for i in range(3):
        block(24.331,8.069,.188+i*.242,.493,.374,.23,'b0976c')
        block(24.331,7.873,.212+i*.242,.328,.018,.092,'e4dfcd')
    block(32.288,5.184,.553,.588,.541,.98,'cea434')
    block(32.288,5.184,1.068,.641,.596,.078,'dbb541')
    for v in (4.986,5.382):
        tube('Roda',(32.056,v,.15),(32.521,v,.15),.121,INK,8)
    for u in [15.03,16.41,18.62,22.36,24.56,27.72]:
        tube('Kabel',(u,y-.579,5.985),(u+1.855,y-.611,5.835),.015,INK,5)


def far_wall():
    # Continue the line of sight past the entry rather than closing it with a wall.
    block(43.35,6.987,1.963,15.012,.175,3.948,'799bc0')
    solid(43.35,6.987,15,.164)
    for u in (36.09,41.814,49.667):
        block(u,6.884,2.018,.564,.267,4.048,'c7bfaa')
    building('kyai-villa',43.376,10.217,13.226,9.368,5.268,'d6cdbb','8a4b3a')
    roof(43.376,14.867,5.242,14.331,10.826,2.083,'924938')
    dark_glass(43.376,10.172,4.435,9.422,1.474,9,TIMBER)
    for i in range(4):
        scooter_at(36.711+.904*i,3.568,-.429,4+i)


def tutor_time():
    # The two streets form an acute corner. The rear of the school is
    # set back far enough to clear the pavement on Dipati Ukur as well.
    x=-33.728
    building('tutor-time-kyai',x,7.741,17.78,6.49,6.31,'e4d6b8','504741')
    roof(x,10.986,6.323,19.401,8.437,2.54,'574c47')
    dark_glass(x,7.684,5.151,16.76,1.834,15,'595141')
    for u in (x-7.703,x-4.044,x+2.133,x+7.404):
        block(u,7.511,4.992,.538,.441,2.696,'9e4234')
    sloping_sheet(x,6.219,2.719,18.345,1.596,.77,'5a5047')
    dark_glass(x,7.612,1.51,16.196,2.584,14,'463829')
    block(x,7.49,3.781,10.63,.347,1.188,'e6dabd')
    for word,s in [('TUTOR',-1),('TIME',1)]:
        letters(word,x+1.945*s,7.276,3.867,2.978,.531,'b83241','trebucbd.ttf',.061)
    disc('Jam',x,7.271,3.873,.377,.393,'247e86')
    disc('Jam',x,7.264,3.873,.291,.306,W)
    graphic('Jarum',7.256,[(x-.033,4.075),(x+.048,4.077),(x+.034,3.89),
                           (x+.193,3.84),(x+.184,3.772),(x-.039,3.846)],K)
    letters('EARLY CHILDHOOD EDUCATION',x,7.268,3.377,5.612,.172,N)
    with facing(x+8.891,10.986,0,pi/2):
        for z in (1.59,5.154):
            dark_glass(0,-.02,z,5.545,1.823,6,'595141')
        block(0,-.124,3.483,6.604,.281,.412,'9e4234')
    # Timber play tower and tubular slide peeking over the hedge.
    for u in (-23.690,-22.443):
        for v in (5.198,6.421):
            block(u,v,1.383,.123,.123,2.766,'ab6d33')
    tube('Menara',(-23.061,5.81,2.69),(-23.061,5.81,3.487),1.362,BLUE,8,r2=.091)
    for i in range(11):
        t=i/10
        tube('Perosotan',(-22.417+2.431*t,5.81,1.518-1.19*t),
             (-22.417+2.431*(t+.1),5.81,1.518-1.19*(t+.1)),.517,A if i%3 else 'df8333',10)
    for a,b in [(-51,-27.740),(-23.276,-15.437)]:
        block((a+b)/2,3.34,.356,b-a,.47,.708,'786c60')
        solid((a+b)/2,3.335,b-a,.78)
        for j,u in enumerate(row((a+b)/2,b-a,ceil((b-a)/1.13))):
            block(u,3.356,1.162,1.085,.521,1.522,'425833')
            leaves(u,3.297,1.911,.686,.451+.05*sin(j))
        for u in (a,b):
            block(u,3.303,1.175,.691,.783,2.392,'4d4f54')
            block(u,3.296,2.392,.802,.873,.082,IRON)
            block(u,3.296,.474,.763,.839,.921,'81796e')
    sliding(-27.746,-23.188,3.342,IRON,1.679)
    for j,s in enumerate('RW08'):
        letters(s,-15.437,2.905,2.102-.31*j,.246,.25,W,depth=.008)
    # Booth faces the street. Its name plate and raised parallel arms face incoming traffic.
    block(-18.468,2.028,1.139,3.73,2.303,2.301,'e2e1d9')
    solid(-18.468,2.028,3.73,2.303)
    block(-18.468,2.028,.273,3.792,2.384,.495,'665e52')
    dark_glass(-18.642,.829,1.384,2.847,1.024,4)
    with facing(-16.576,2.037,0,pi/2):
        dark_glass(-.284,0,1.48,1.161,.869,2)
    roof(-18.474,1.986,2.393,4.767,3.368,.787,SLATE)
    with facing(-16.688,.408,1.694,.707):
        block(0,0,-.807,.063,.063,1.719,STEEL)
        block(0,0,0,2.057,.051,.335,'216654')
        letters('JL. KYAI GEDE UTAMA',0,-.035,0,1.876,.179,W,'ARIALNB.TTF')
    solid(-16.688,.408,.082,.082)
    u=-15.893
    for t in (-.202,.202):
        block(u+t,1.044,.539,.149,.172,1.119,'9b2d25')
        def pt(f):
            return (u+t,1.172-f*6.187,.572+f*5.212)
        for j in range(12):
            tube('Portal',pt(j/12),pt((j+1)/12),.063,W if j%2 else R,8)
        for f in (.347,.716):
            a,v,h=pt(f)
            with facing(a+.079,v,h,pi/2):
                tube('Rambu',(0,-.02,0),(0,.023,0),.348,'a9322a',20)
                for s in (-1,1):
                    block(0,s*.027,0,.515,.018,.119,W)
    solid(u,1.083,.542,.421)
    # Kerbside parking stays clear of the travel lane.
    for j,(a,c) in enumerate(((22.355,'454951'),(27.904,'eeefe7'),(33.007,'dddfdf'))):
        parked(-a,.728,c,pi/2+(.017 if j else -.024),4.273)
    cone(-36.619,.12)
    for u in (-20.992,-29.581,-36.712,-42.265,-48.371):
        shade(u,4.233,13.493,5.89,round(-u))


def kyai_corner(base):
    with frontage(base,'gacoan-du','Mie Gacoan Dipati Ukur',END,98.42,84.628,24):
        gacoan()
    with frontage(base,'madtari-du','Cafe Madtari',98.42,101.944,100.132,20):
        madtari()
    with frontage(base,'laanor-du','Laanor Coffee',101.944,109.011,105.48,21):
        laanor()
    with frontage(base,'dendeng-balado','Dendeng Balado',109.011,116.468,113.91,19):
        balado()
    with frontage(base,'co-co','CO&CO',116.468,125.255,118.887,19,paved=False):
        coco()
    with side_lot(base,'mara-fm','106.7 Mara FM',6.635,50.86,22.639,18.6):
        block((TURN+50.86)/2,4.667,-.092,50.86-TURN,9.334,.232,'756f65')
        pavers(24.211,4.578,22.659,8.887,.036,93)
        radio()
        far_wall()
        for j,u in enumerate([9.448,15.961,27.731,35.6,41.073,48.828]):
            planting(u,.914,12.418+sin(j*2),5.65+cos(j),63+j)
        # Bundles of service cables turn with the road, above the parking entrance.
        spans=[(5.32,3.168),(16.385,1.292),(31.304,.973),(47.6,1.209)]
        for i,(u,v) in enumerate(spans[1:]):
            a,b=spans[i]
            tube('Tiang',(u,v,0),(u,v,7.144),.096,STEEL,8,r2=.061)
            solid(u,v,.179,.174)
            for j in range(6):
                def pt(t):
                    return (a+(u-a)*t,b+(v-b)*t,5.57+j*.154-(.387+j*.053)*sin(pi*t))
                for k in range(7):
                    tube('Kabel',pt(k/7),pt((k+1)/7),.017,INK,4)
    with side_lot(base,'tutor-time','Tutor Time',KYAI_TIP,51,21.29,18.7,-1):
        lots[-1]['side']['returnLength'] = DU_TIP
        # Clip the stone forecourt to the other curb, including the junction tip.
        far = KYAI_TIP + 8.526 * cos(SKEW)/sin(SKEW)
        paving = [(-51,0),(-KYAI_TIP,0),(-far,8.526),(-51,8.526)]
        part('Trotoar simpang',[pos(a,v,.027) for a,v in paving],[(0,1,2,3)],'8b8173')
        for j in range(9):
            t = (j+.5)/9
            u = -KYAI_TIP-(far-KYAI_TIP)*t
            v = 8.526*t
            with facing(u-.102,v,.039,pi-SKEW):
                box('Kanstin DU',0,0,0,1.151,.212,.102,W if j%2 else S)
        tutor_time()
