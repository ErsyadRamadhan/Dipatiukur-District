"""DU south curb, from the brown carport opposite Pager Gunung to Penata Yudha.

All coordinates are measured from the pavement, looking towards each house.
The small turn in DU falls inside the long rust-coloured fence.
"""
from math import ceil, cos, pi, sin, tau
from random import Random

from dago_kit import (A, C, D, F, K, R, S, W, block, box, disc, graphic, label,
                      leaves, panel, panes, part, plant, pos, roof, row, solid, tube)
from dago_frontage import sloping_sheet
from juanda_street import building, dark_glass, facing, oriented_site, parked
from pasupati_warung import INK, shade, utility_pole
from pasupati_kyai import HALF_DU, pavers, vent
from dipati_gardens import (BROWN_GATE, COAL, EARTH, END, GATE_Y, HOUSE_START,
                            IVORY, MILK, PAGER_JOIN, PENATA_CORNER, PENATA_HALF,
                            PENATA_RADIUS, PENATA_RETURN, PENATA_SKEW, WOOD, banyan,
                            bars, bed, clipped, pager_axis, pillar, property_lot, teak)

SAGE, TEA, TILE, RUST = 'c2c6aa','e9dfad','535456','81412a'
GLASS, FERNS, PEARL, FOREST = '354440','3f5c2b','d6d4c6','263f33'
ASH, IRON = '96958c','615e56'


def garden(a,b,front,back,shade='657740'):
    block((a+b)/2,(front+back)/2,.021,b-a,back-front,.053,shade)
    # A light scatter of windfall along the soil verge.
    rng=Random(round(a*100+b*7))
    for c in ('977044','987f5c','766342','545430'):
        verts,faces=[],[]
        for _ in range(ceil((b-a)*1.8)):
            x,y=rng.uniform(a,b),rng.uniform(front,back)
            angle,r=rng.random()*tau,rng.uniform(.033,.105)
            u,v=r*cos(angle),r*sin(angle)
            n=len(verts)
            verts.extend(pos(x+d,y+e,.052+h) for d,e,h in
                         [(u,v,0),(-v*.35,u*.35,.011),(-u,-v,0),(v*.35,-u*.35,.008)])
            faces.append((n,n+1,n+2,n+3))
        part('Daun kering',verts,faces,c)


def concrete(x,w,end,seed):
    block(x,(end+.18)/2,.025,w,end-.18,.043,'aca698')
    # Hairline cracks in the dropped driveway slab.
    rng=Random(seed)
    for y in (1.74,4.49,6.98):
        a=(x-w/2,y,.049)
        for i in range(12):
            b=(x+w*((i+1)/12-.5),y+rng.uniform(-.16,.16),.049)
            tube('Retak',a,b,.007,'6e6758',4)
            a=b


def spear(a,b,y,paint=RUST,gate=False,post=3.2):
    h=1.836 if gate else 1.746
    sill=.302 if gate else .208
    n=ceil((b-a)/.152)
    bars(a,b,y,h,paint,sill=sill,base='643b2e' if gate else '69665a',
         pitch=.152,post=post)
    for x in row((a+b)/2,b-a,n):
        tube('Tombak',(x,y-.036,h-.039),(x,y-.036,h+.113),.052,paint,4,r2=.004)
        block(x,y-.036,h-.101,.061,.072,.063,'995332' if paint==RUST else paint)
    if gate:
        block((a+b)/2,y-.027,.104,b-a,.116,.182,paint)
        for x in row((a+b)/2,b-a,round((b-a)/.304)):
            for sign in (-1,1):
                tube('Ornamen',(x,y-.053,.367),(x+sign*.101,y-.053,.518),.012,paint,5)
                tube('Ornamen',(x+sign*.101,y-.053,.518),(x,y-.053,.617),.012,paint,5)


def stone(x,h=1.989,cap=False):
    pillar(x,GATE_Y,h,'c8c7bb',PEARL,.458)
    block(x,GATE_Y-.236,1.012,.225,.056,1.637,'89877b')
    block(x,GATE_Y-.264,1.012,.143,.012,1.604,'615f54')
    if cap:
        block(x,GATE_Y,h+.116,.297,.308,.219,'d7c699')
        for side in (-1,1):
            block(x+.128*side,GATE_Y-.168,h+.14,.027,.029,.243,COAL)
        tube('Kap lampu',(x,GATE_Y,h+.229),(x,GATE_Y,h+.408),.358,'a56746',4,r2=.032)


def canopy(x,y,w,d,z,paint):
    sloping_sheet(x,y,z,w,d,.286,paint,.194)
    for sign in (-1,1):
        u=x+sign*(w/2-.167)
        block(u,y+.162,z*.5,.091,.097,z,IRON)
        solid(u,y+.162,.109,.113)
        for way in (-1,1):
            tube('Pengaku',(u,y+.16,z-.425),(u-.453*sign,y+.162+way*.011,z-.087),.032,IRON,5)
        tube('Gording',(u,y,z-.11),(u,y+d,z+.167),.053,IRON,5)
    block(x,y+.166,z-.097,w,.11,.132,IRON)
    block(x,y-.044,z-.062,w+.069,.099,.137,PEARL)


def windows(x,y,z,w,h,trim):
    panes(x,y,z,w,h,2,2,trim)
    block(x,y-.086,z-h/2-.085,w+.158,.267,.113,PEARL)
    for side in [-1,1]:
        block(x+side*(w/2+.076),y-.031,z,.116,.151,h+.186,PEARL)


def palm(x,y,h):
    tube('Palem',(x,y,.017),(x+.238,y,h),.109,'85714c',8,r2=.065)
    for i in range(12):
        a=i*2.39
        d=1.058+.42*cos(i*4)
        c=cos(a)*d
        s=sin(a)*d
        z=h+.66+.139*sin(i*2)
        tube('Pelepah',(x+.238,y,h-.121),(x+.423*c,y+.423*s,z),.031,FERNS,5)
        verts=[pos(x+.238,y,h-.121),pos(x+.423*c,y+.423*s,z),
               pos(x+.51*c-.187*s,y+.51*s+.187*c,z-.176),
               pos(x+c,y+s,h+.386*sin(i)),pos(x+.51*c+.187*s,y+.51*s-.187*c,z-.176)]
        part('Daun palem',verts,[(0,1,2),(2,1,3),(3,1,4),(4,1,0)],('637f35','567435','7d9239')[i%3])


def carport(w):
    # The centre of the rusty gate sits on the extended axis of Pager Gunung.
    x=PAGER_JOIN-BROWN_GATE
    left=x-2.146
    right=x+2.146
    garden(0,left-.21,1.894,4.694,'514c36')
    garden(0,left-.28,5.391,12.838)
    spear(0,left-.192,GATE_Y)
    spear(left+.162,right-.168,GATE_Y,gate=True,post=4.6)
    stone(left)
    stone(right)
    block(right+.125,GATE_Y+.042,.928,.218,.394,1.866,'b3b0a2')
    # Stagger the rail, driveway and eaves to preserve the view of the white car.
    building('pager-garasi',x,13.147,4.971,9.28,3.348,'c9c3a8','60564a')
    roof(x,17.682,3.423,5.174,10.098,1.474,'60564a')
    teak(x,13.073,1.38,3.864,2.743,6)
    canopy(x,6.719,4.873,6.658,2.968,'8b8b7e')
    pavers(x,6.785,3.983,12.547,.047,512)
    parked(x-.143,9.686,'f6f6f2',.021,4.57)
    for u in (1.126,3.63):
        plant(u,5.874,1.17,.039,False)
        leaves(u,3.916,.707,.524,.793)
    shade(2.835,2.74,8.463,3.61,598)
    utility_pole(4.019,2.342,7.032)
    for j in range(2):
        tube('Tiang telepon',(4.212+.18*j,2.38,0),(4.284+.18*j,2.38,6.679),.067,IRON,7)
    clipped(.119,4.84,11.94,1.387)
    block(w-.106,14.86,1.021,.179,19.17,2.125,PEARL)
    solid(w-.106,14.86,.179,19.17)


def sage_villa(w):
    x=10.504
    building('pager-vila',x,12.847,12.127,11.774,6.854,SAGE,TILE)
    roof(x,18.561,7.146,13.489,13.485,2.636,'49484a')
    # Layered broad fascia, small recessed upper sashes and lower tiled porch.
    for z,d,h,c in [(6.793,1.713,.452,IVORY),(7.063,1.764,.098,ASH),(7.184,1.731,.163,MILK)]:
        block(x,11.97,z,13.64,d,h,c)
    for u in (7.463,12.307):
        windows(u,12.821,5.299,2.446,1.468,'50382e')
        for j in (-1,0,1):
            block(u+j*.589,12.786,6.339,.466,.113,.086,IRON)
    block(9.894,12.653,5.299,.687,.512,2.884,'b6b99e')
    roof(10.515,11.621,3.434,13.132,3.414,1.017,TILE)
    block(10.515,9.896,3.301,13.391,.323,.293,PEARL)
    block(10.529,11.457,.154,12.674,3.422,.296,'afa28c')
    for u in (4.481,8.433,12.635,16.591):
        block(u,10.194,1.699,.228,.286,3.198,MILK)
    dark_glass(12.772,12.771,1.626,6.439,2.466,6,'50362b')
    teak(7.347,12.714,1.567,2.418,2.837,4)
    # Second brown driveway leads to the recessed garage at the other end.
    building('pager-sayap',2.612,13.34,4.916,10.117,4.338,'d6d9ca')
    teak(2.718,13.264,1.453,3.968,2.857,6)
    block(2.791,11.458,3.3,5.203,4.209,.322,PEARL)
    vent(1.471,13.312,3.914)
    pavers(2.67,6.86,4.38,12.827,.044,601)
    spear(.51,4.786,GATE_Y,gate=True,post=2.216)
    spear(5.112,w,GATE_Y)
    for i,u in enumerate((.311,4.978,10.392,15.847)):
        stone(u,1.897 if i in (1,2) else 2.034,i in (1,2))
    garden(4.936,w,5.298,9.877)
    garden(4.818,w,1.661,4.754,'514b34')
    palm(6.912,6.57,3.934)
    palm(13.237,8.664,3.194)
    for i,u in enumerate(row(11.153,11.438,11)):
        plant(u,5.91+.37*sin(i),1.033+.307*cos(i),.038,False)
        leaves(u,7.1+.652*sin(i),.631,.641,.515)
    for u in (9.194,10.765,12.664,15.021):
        leaves(u,3.854,.78,.519,.863)
        leaves(u,3.854,1.394,.384,.373)
    banyan(5.697,2.606,12.521,614)
    utility_pole(8.61,2.968,6.691,'4e4235')
    for u in (7.726,8.265,8.97):
        tube('Tiang kabel',(u,3.394,0),(u,3.394,6.755),.05,INK,6)
    block(14.872,5.743,2.127,1.517,.136,.731,'b8b5a4')
    for u in (14.277,15.467):
        block(u,5.764,1.061,.049,.062,2.106,IRON)
    panel('Pelat',14.872,5.667,2.13,1.42,.635,'969b8f')


def pointed_post(x):
    pillar(x,GATE_Y,1.779,PEARL,IVORY,.344)
    tube('Tutup pilar',(x,GATE_Y,1.781),(x,GATE_Y,1.985),.347,'c8c8bf',4,r2=.019)


def lawn_villa(w):
    # The white double gate sits beside the green sliding gate on the corner.
    house=13.822
    building('penata-rumah-kuning',house,13.312,16.529,11.833,6.414,TEA,'66625c')
    roof(house,18.972,6.564,17.761,13.6,2.977,'585556')
    block(house,12.508,6.373,17.688,1.969,.256,IVORY)
    for u in (7.256,10.091,14.118,17.538,20.114):
        windows(u,13.253,5.059,1.921,1.93,'8e7051')
    # A shallow projecting upper bay, continuous pale balcony and broad veranda.
    block(15.236,12.678,4.872,5.763,1.382,2.697,'eee4b8')
    windows(15.236,11.954,5.043,5.378,1.737,'889396')
    block(15.24,11.878,4.047,6.538,.462,.563,IVORY)
    block(15.24,11.915,6.349,6.417,1.1,.29,IVORY)
    roof(house,11.637,3.209,17.479,3.696,.986,'615e5a')
    block(house,9.762,3.184,17.683,.214,.134,IVORY)
    block(house,11.696,.213,16.805,3.341,.392,'bfb4a3')
    for u in (5.809,9.395,13.591,17.79,21.805):
        block(u,10.289,1.698,.168,.218,2.979,MILK)
    teak(11.432,13.172,1.623,2.163,2.576,4)
    for u in (7.994,15.243,19.748):
        windows(u,13.215,1.761,3.575,2.127,'a5a18f')
    building('penata-garage',2.942,14.699,5.558,10.37,4.855,IVORY)
    block(2.752,14.538,1.546,4.494,.456,3.069,'888e89')
    for x in row(2.745,4.463,12):
        block(x,14.294,1.527,.342,.061,2.968,'bcc0b8')
    for x in (2.646,2.839):
        block(x,14.196,1.38,.024,.145,.282,COAL)
    sloping_sheet(2.918,11.821,3.115,5.736,2.844,.278,'838579')
    concrete(2.443,4.191,14.339,210)
    garden(4.73,w-.13,5.228,9.992,'768948')
    garden(4.817,w-.13,1.976,4.849,'645940')
    bars(.29,4.481,GATE_Y,1.53,IVORY,sill=.103,pitch=.155,post=2.1)
    bars(4.786,w-.049,GATE_Y,1.671,'dddcd3',sill=.25,pitch=.148,post=4.61)
    for u in (.178,4.632,9.024,13.502,17.966,22.491):
        pointed_post(u)
    for y in (1.018,1.096):
        block(w/2,GATE_Y-.066,y,w-.312,.037,.078,'cecfc5')
    block(13.93,4.551,.122,18.073,.456,.205,'9e9789')
    # Sword-shaped leaves of the Sansevieria border.
    groups=[([],[]) for _ in range(3)]
    for i,x in enumerate(row(13.897,17.863,95)):
        for j in range(4):
            a=i*2.34+j*1.566
            x1=x+.138*sin(a)
            y=4.53+.075*cos(a)
            h=.815+.271*cos(i*2+j)
            verts,faces=groups[(i+j)%3]
            k=len(verts)
            verts.extend([pos(x,y,.207),pos(x-.061,y-.019,h*.623),pos(x1,y,h+.165),
                          pos(x+.051,y-.021,h*.644),pos(x,y-.062,.562*h)])
            faces.extend([(k,k+4,k+1),(k+1,k+4,k+2),(k+2,k+4,k+3),(k+3,k+4,k)])
    for c,(verts,faces) in zip(['243c29','355439','46613b'],groups):
        part('Lidah mertua',verts,faces,c)
    shade(7.651,3.096,8.021,3.877,121)
    banyan(13.25,2.557,13.274,117)
    shade(20.442,3.403,9.629,4.609,149)
    utility_pole(5.949,2.756,6.674)
    # Simple, swept arm lamp by the adjacent driveways.
    tube('PJU',(4.814,1.328,.012),(4.814,1.328,6.228),.086,IRON,9,r2=.048)
    tube('Lengan lampu',(4.814,1.328,6.228),(4.814,-.054,6.742),.048,IRON,7)
    block(4.814,-.264,6.713,.198,.585,.106,COAL)
    block(4.814,-.264,6.658,.153,.503,.04,MILK)


def globe(x,y,z):
    for j in range(8):
        def ring(i):
            a=pi*(i/8-.5)
            return (x,y,z+.218*sin(a)),max(.008,.218*cos(a))
        a,r=ring(j)
        b,t=ring(j+1)
        tube('Lampu bola',a,b,r,IVORY if j!=4 else ASH,12,r2=t)


def corner_house(w):
    x=w-4.804
    building('penata-sudut',w*.51,12.18,w-1.782,11.867,6.857,MILK,'515155')
    roof(w*.51,17.992,7.068,w-.048,13.39,2.721,TILE)
    block(w*.5,11.751,6.844,w-.086,1.55,.301,'99b7a8')
    for u in (2.295,4.741,8.731,11.562,13.741):
        windows(u,12.148,5.31,1.507,1.795,'66817a')
    teak(6.443,12.034,1.478,2.426,2.848,4)
    windows(3.294,12.098,1.702,2.731,2.013,'537166')
    windows(9.421,12.098,1.702,2.552,2.013,'537166')
    block(6.071,10.874,3.843,10.677,2.805,1.087,'97b5a6')
    block(6.071,10.782,4.406,10.799,3.082,.141,IVORY)
    for u in (1.084,5.263,10.997):
        block(u,9.829,1.611,.263,.265,3.35,IVORY)
    canopy(w-2.537,7.718,4.651,4.496,3.174,'9b9e92')
    dark_glass(w-2.831,12.109,1.394,3.784,2.672,4,IRON)
    concrete(w-2.397,4.154,11.98,463)
    parked(w-2.447,9.436,'e0e3de',pi,4.286)
    garden(.012,x-.191,5.17,9.353)
    garden(.033,x-.224,1.801,4.815,'5b523e')
    bars(x+.23,w-.408,GATE_Y,1.528,FOREST,sill=.192,base=FOREST,pitch=.093,post=5)
    for u in (x,w-.235):
        pillar(u,GATE_Y,1.913,'585750','62615b',.394)
        globe(u,GATE_Y,2.155)
    clipped(0,x-.155,4.746,1.879,.037)
    solid(x/2,4.746,x,.707)
    for a,b in ((.044,4.17),(4.626,7.884),(8.433,x-.3)):
        clipped(a,b,2.81,.516,.073)
    # Brown pavilion set behind the corner hedge.
    roof(2.641,7.856,2.479,4.307,3.51,1.139,'805039')
    for u in (1.055,4.162):
        for y in (6.554,9.216):
            block(u,y,1.266,.121,.121,2.387,WOOD)
    block(2.64,7.858,.291,3.597,2.998,.482,'756450')
    solid(2.64,7.858,3.61,2.998)
    banyan(1.429,2.528,12.917,723,ivy=True)
    shade(6.125,3.621,8.877,3.655,732)
    shade(9.595,2.952,10.224,4.012,716)
    plant(3.511,3.37,1.716,.035,False)
    utility_pole(.164,1.974,6.705)
    block(.164,1.808,4.579,.254,.246,.406,'d16e26')
    # No-stopping roundel facing traffic, with a weathered white centre.
    u=4.319
    tube('Tiang rambu',(u,.851,0),(u,.851,3.755),.056,S,7)
    solid(u,.851,.119,.119)
    with facing(u,.851,3.328,.816):
        tube('Dilarang berhenti',(0,-.056,0),(0,.026,0),.433,R,32)
        disc('Rambu',0,-.063,0,.352,.352,PEARL,32)
        label('S',0,-.074,0,.344,.491,COAL)
        tube('Coret',(-.285,-.099,.241),(.281,-.099,-.236),.049,R,7)


def penata_return():
    """Fillet between the two true road tangents, including the tactile strip."""
    from dago_kit import lots
    sn,cs=sin(PENATA_SKEW),cos(PENATA_SKEW)
    r=PENATA_RADIUS
    sweep=pi/2+PENATA_SKEW
    tangent=PENATA_CORNER*sn+(HALF_DU+r)*cs
    run=PENATA_RETURN-tangent

    def arc(a,d=0):
        return -(r-d)*sin(a),r-(r-d)*cos(a)

    def straight(u,d=0):
        x,y=arc(sweep,d)
        return x+u*sn,y+u*cs

    # The same little wedge of asphalt serves the street mesh and the tyres.
    edge=[arc(sweep*i/24) for i in range(25)]
    fillet=[(-r*sin(sweep)/(1+cos(sweep)),0),*edge]
    lots[-1]['side']['corner']=fillet
    part('Sambungan aspal',[pos(x,y,-.078) for x,y in fillet],
         [(0,i,i+1) for i in range(1,len(fillet)-1)],'535456')

    def strip(a,b,c,d,z,colour):
        part('Trotoar lengkung',[pos(*p,z) for p in (a,b,c,d)],[(0,1,2,3)],colour)

    # Staggered radial brick courses. A black and white kerb wraps the verge.
    for j in range(16):
        inner=j*.27+.13
        n=max(4,round((r-inner)*sweep/.329))
        for i in range(n):
            a=sweep*i/n
            b=sweep*(i+1)/n-.002
            strip(arc(a,inner),arc(a,inner+.261),arc(b,inner+.261),arc(b,inner),
                  .027,('877b68','958469','978672','887e69')[(2*j+i)%4])
    for i in range(24):
        a,b=sweep*i/24,sweep*(i+1)/24
        strip(arc(a),arc(a,r-.01),arc(b,r-.01),arc(b),.018,'756d5f')
        for d in (.59,.659,.728):
            strip(arc(a,d),arc(a,d+.057),arc(b,d+.057),arc(b,d),.035,'d3af5d')
        strip(arc(a,-.247),arc(a,-.152),arc(b,-.152),arc(b,-.247),-.061,'ddd8c9')
    for i in range(13):
        a,b=arc(sweep*i/13,.05),arc(sweep*(i+1)/13,.05)
        with facing((a[0]+b[0])/2,(a[1]+b[1])/2,0,-sweep*(i+.5)/13):
            block(0,0,-.039,(r-.05)*sweep/13,.192,.193,COAL if i%2 else PEARL)
    for i in range(9):
        a=sweep*(i+.5)/9
        with oriented_site(*arc(a,2.562),-a):
            clipped(-.308,.308,0,1.811,.053)
            solid(0,0,.623,.634)
    # The sign and verge seedlings are tucked inside the curved pavement.
    x,y=arc(1.157,1.657)
    tube('Rambu jalan',(x,y,.01),(x,y,2.462),.041,S,8)
    solid(x,y,.091,.091)
    with facing(x,y,2.327,-.784):
        for k in (-1,1):
            block(0,k*.033,0,1.384,.057,.335,'22674e')
        panel('Pelat',0,-.064,0,1.344,.287,'19724f')
        label('Jl. PENATA YUDHA',0,-.079,0,1.26,.161,IVORY,'arialnb.ttf')
    for a in (.374,.828,1.513):
        plant(*arc(a,1.989),.689,.034,False)

    # Keep the zebra crossing square to Penata rather than to the DU kerb.
    with oriented_site(*straight(0),pi/2-PENATA_SKEW):
        block(run/2,-1.379,-.079,run,2.755,.185,'837963')
        pavers(run/2,-.726,run,1.322,.022,506)
        for d in (.591,.661,.731):
            block(run/2,-d,.029,run,.057,.018,'d4b56c')
        n=ceil(run/.823)
        for i,u in enumerate(row(run/2,run,n)):
            block(u,-.048,-.044,run/n-.005,.181,.181,COAL if i%2 else PEARL)
        block(run/2,.198,-.061,run,.098,.011,IVORY)
        for i in range(8):
            block(-1.177,.62+i*.817,-.059,2.556,.436,.013,'e1dfd5')
        clipped(0,run,-2.494,1.844,.031)
        solid(run/2,-2.543,run,.673)
        for i in range(5):
            u=1.824+3.652*i
            shade(u,-1.677,5.024+.311*i,1.356+.211*i,783+i)
        # Back of the divider visible through the small gaps in the hedge.
        block(run/2,-2.809,.81,run,.12,1.588,'7b8068')
    # Soil between the outer wall and the hedge along the side street.
    strip((0,r),straight(0,2.6),straight(run,2.6),(2.3,24.4),.012,'675d44')


def pager_to_penata(base):
    carport_x=PAGER_JOIN-BROWN_GATE
    with property_lot(base,'pager-carport',HOUSE_START['carport'],PAGER_JOIN,25,
                      [(carport_x-2.084,carport_x+2.084)],
                      entry=PAGER_JOIN-pager_axis(1.32)) as w:
        carport(w)
    with property_lot(base,'pager-villa',PAGER_JOIN,HOUSE_START['lawn'],26,
                      [(.56,4.748)]) as w:
        sage_villa(w)
    with property_lot(base,'penata-lawn',HOUSE_START['lawn'],HOUSE_START['corner'],26,
                      [(.319,4.442)]) as w:
        lawn_villa(w)
    corner_w=END-HOUSE_START['corner']
    with property_lot(base,'penata-yudha',HOUSE_START['corner'],END,25,
                      [(corner_w-4.544,corner_w-.4)]) as w:
        corner_house(w)
        penata_return()
