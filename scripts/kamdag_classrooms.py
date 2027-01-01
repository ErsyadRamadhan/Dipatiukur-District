"""Classrooms and covered link, in parking-aligned game X/Z metres."""
from math import atan2, pi
from kamdag_layout import BOARDS, BRIDGE, LANDING, LEFT, RIGHT, ROOFS, STAIR, WC, solid
from du_blender import CUBE
from dago_kit import box, letters, panel, part, pos, row, section, tube
from juanda_street import facing

WHITE, CREAM, BLUE, NAVY = 'eeeae1', 'ded9c8', '356cab', '1c4f88'
DARK, METAL, WOOD, TILE = '202832', '9ba4a8', '905335', 'e6dfd0'
UP = 3.63
HIGH = 3.16


def slab(name, x1, x2, z1, z2, bottom, top, color=WHITE, finish='Matte'):
    assert x1 < x2 and z1 < z2 and bottom < top, name
    return box(name, (x1+x2)/2, -(z1+z2)/2, (bottom+top)/2, x2-x1, z2-z1, top-bottom, color, finish)


def window(w, h, bars=3, frame=DARK, glass='495865', transom=True):
    """A window centred on the current XZ plane. Its outside faces local -Y."""
    for y in [-w/2,w/2]:
        box('Kusen tegak',y,0,0,.068,.104,h,frame,'Satin')
    for t in [-h/2,h/2]:
        box('Kusen datar',0,0,t,w+.075,.117,.073,frame,'Satin')
    box('Ambang',0,-.043,-h/2-.047,w+.156,.256,.068,CREAM)
    for i in range(1,bars):
        box('Bingkai',w*(i/bars-.5),-.008,0,.04,.073,h,frame,'Satin')
    if transom:
        box('Jendela atas',0,-.012,h*.222,w,.069,.041,frame,'Satin')
    if glass:
        for i,u in enumerate(row(0,w,bars)):
            panel('Kaca jendela',u,.025,0,w/bars-.013,h,glass,'Satin')
            panel('Pantulan',u,.021,h*.343,w/bars-.034,h*.246,('55606a','465863','43545e')[i%3],'Satin')
    else:
        # Separate transparent sheet with a frame visible from both sides of the room.
        box('Kaca jendela',0,0,0,w,.012,h,'94bdcb','Glass')


def louvres(x,y,h):
    for v in (-.267,0,.267):
        for j in range(2):
            panel('Ventilasi',x+v,y,h+j*.101,.218,.039,'4c4844')


def awning(x,z,width,angle,level,reach=1.24):
    with facing(x,-z,level,angle):
        for j in range(4):
            a=(j+.5)/4
            y=-reach*a
            h=-.315*a*a
            box('Kanopi polikarbonat',0,y,h,width,reach/4+.035,.045,'36849f','Satin')
        for u in row(0,width,max(2,round(width/1.51))):
            tube('Siku kanopi',(u,0,-.54),(u,-reach*.81,-.25),.03,METAL,6)
            for j in range(4):
                a,b=j/4,(j+1)/4
                tube('Rangka kanopi',(u,-reach*a,-.315*a*a-.043),
                     (u,-reach*b,-.315*b*b-.043),.032,'626d74',6)
        box('Tepi atap',0,-reach,-.31,width,.081,.086,'335b6b')


def wall(plan, name, u1, u2, v1, v2, *, rail=False):
    """The same bounds define the model and the upstairs collision rectangle."""
    solid(plan, name, u1, u2, v1, v2, upper=True)
    if not rail:
        slab('Dinding', u1, u2, v1, v2, UP, UP+HIGH)
        return
    slab('Pagar',u1,u2,v1,v2,UP-.273,UP+.235)
    slab('Pita biru',u1,u2,v1,v2,UP+.235,UP+.944,BLUE)
    slab('Lis balkon',u1-.012,u2+.012,v1-.012,v2+.012,UP+.944,UP+.997,NAVY)


def staircase(plan):
    section('KamdagBridge')
    a,b,left,right=STAIR
    steps=21
    run=(b-a)/steps
    for i in range(steps):
        x=a+i*run
        h=UP*(i+1)/steps
        slab('Anak tangga',x,x+run+.006,left,right,-.41,h-.026,'c0b8a7')
        slab('Ubin tangga',x-.014,x+run,left,right,h-.026,h,TILE)
        slab('Karet tangga',x,x+.032,left+.04,right-.04,h,h+.008,'505054')
    for n,z in enumerate((left-.08,right+.08)):
        for bot,top,c in [(-.25,.36,WHITE),(.36,.88,BLUE)]:
            points=[pos(x,-z+v,base+t) for t in (bot,top)
                    for x,base,v in [(a,0,-.08),(b,UP,-.08),(b,UP,.08),(a,0,.08)]]
            part('Pagar samping',points,CUBE,c)
        tube('Pegangan',(a,-z,.902),(b,-z,UP+.902),.047,'e1dfd5',9)
        for upper in (False,True):
            solid(plan,'stair-rail-'+str(n),a,b,z-.08,z+.08,upper=upper)
    # Block the underside on L1. The overhead passage is beside the stair.
    solid(plan,'stair-soffit',b-.14,b,left,right)
    slab('Bordes',*LANDING,UP-.29,UP,TILE)
    slab('Jembatan kelas',*BRIDGE,UP-.29,UP,TILE)
    # Only the inside rail stops at the head of the stair.
    wall(plan,'bridge-front',BRIDGE[0],BRIDGE[0]+.2,right,RIGHT[2],rail=True)
    wall(plan,'bridge-back',BRIDGE[1]-.2,BRIDGE[1],LEFT[3],RIGHT[2],rail=True)
    wall(plan,'landing-return',b,b+.2,LEFT[3],left,rail=True)
    for x in (b+.12,BRIDGE[1]-.12):
        for z in (LEFT[3],RIGHT[2]):
            box('Pilar penghubung',x,-z,3.38,.205,.211,6.81,WHITE)
            box('Kaki pilar',x,-z,.38,.214,.223,.766,NAVY)
            solid(plan,f'bridge-{x:.2f}-{z:.2f}',x-.107,x+.107,z-.112,z+.112)
    for z in row((LEFT[3]+RIGHT[2])/2,RIGHT[2]-LEFT[3],3):
        box('Lampu lorong',(BRIDGE[0]+BRIDGE[1])/2,-z,UP-.309,.425,.39,.039,'fff3db','Lights')


def facade(plan, start, end, z, doors, side):
    edge=start
    for x,title in doors:
        wall(plan,'door-'+title,edge,x-.80,z-.108,z+.108)
        slab('Kepala pintu',x-.80,x+.80,z-.108,z+.108,UP+2.462,UP+HIGH)
        edge=x+.80
        with facing(x,-z,UP,0 if side>0 else pi):
            for k in (-1,1):
                box('Kusen pintu',.781*k,0,1.24,.078,.269,2.48,DARK)
                box('Profil',.716*k,-.141,1.224,.056,.046,2.469,WOOD)
            box('Kusen atas',0,0,2.444,1.641,.26,.097,DARK)
            box('Nomor kelas',0,-.152,2.777,1.644,.082,.367,NAVY)
            letters('RUANG KELAS '+title if title.isnumeric() else title,0,-.199,2.782,1.318,.164,WHITE,finish='Satin')
            box('Lampu pintu',0,-.582,HIGH-.043,.507,.186,.074,'fffaee','Lights')
    wall(plan,'end-'+str(side),edge,end,z-.108,z+.108)


def end_wall(plan,x,za,zb,angle):
    solid(plan,'window-'+str(x),x-.1,x+.1,za,zb,upper=True)
    for h,t in [(0,1.014),(2.581,HIGH)]:
        slab('Dinding luar',x-.1,x+.1,za,zb,h+UP,t+UP)
    for p in (za+.31,zb-.31):
        slab('Pilar tepi',x-.1,x+.1,p-.31,p+.31,UP+.99,UP+2.59)
    with facing(x,-(za+zb)/2,UP+1.802,angle):
        window(zb-za-1.211,1.57,round((zb-za)/1.12),glass=None)


def classroom(plan,code,x,z,du,dv):
    name='KelasL2Room'+str(code)
    section(name)
    # Board faces the centre aisle, classroom floor is 3.63 m above the breezeway.
    def point(s,t):
        return round(x+s*dv+t*du,4), round(z-s*du+t*dv,4)

    def desk(name,s,t,w,d):
        u,v=point(s,t)
        a,b=(w/2,d/2) if dv else (d/2,w/2)
        solid(plan,f'room-{code}-{name}',u-a,u+a,v-b,v+b,upper=True)

    desk('podium',-1.25,1.35,1.307,.717)
    with facing(x,-z,UP,atan2(du,dv)):
        box('Papan tulis',-.52,-.164,1.746,2.869,.104,1.401,'606a70')
        panel('Papan enamel',-.52,-.224,1.746,2.783,1.317,'ededdf','Satin')
        box('Baki spidol',-.52,-.252,1.062,2.876,.099,.062,METAL)
        for i,c in enumerate((NAVY,'ba3e38',DARK)):
            box('Spidol',-1.676+i*.213,-.28,1.107,.152,.024,.022,c)
        letters('UNIKOM   /   KAMPUS DAGO',-.55,-.233,2.178,2.288,.108,NAVY)
        letters('SISTEM KOMPUTER',-.55,-.235,1.919,1.606,.104,DARK)
        for i,stage in enumerate(['BIOS','POST','BOOT','OS']):
            u=-1.446+.592*i
            box('Tahap',u,-.243,1.512,.477,.012,.249,NAVY)
            letters(stage,u,-.253,1.517,.306,.087,WHITE)
            if i<3:
                panel('Alur',u+.297,-.248,1.51,.128,.017,NAVY)
        box('Layar',1.507,-.155,1.715,1.077,.08,1.375,'cfdbe1')
        box('Rol',1.507,-.18,2.437,1.209,.15,.091,DARK)
        letters(str(code),1.507,-.211,1.935,.631,.277,NAVY)
        letters('PASCASARJANA',1.507,-.215,1.596,.879,.084,BLUE)
        box('Gantungan',0,-3.1,HIGH-.254,.089,.088,.506,METAL)
        box('Proyektor',0,-3.1,HIGH-.553,.452,.362,.149,WHITE)
        tube('Lensa',(.128,-2.872,HIGH-.552),(.128,-2.932,HIGH-.552),.06,DARK,12)
        for v in ((1.74,4.03,6.32,8.61) if code<203 else (1.91,4.65)):
            for u in (-1.184,1.184):
                box('Rumah lampu',u,-v,HIGH-.036,1.181,.49,.061,'677074')
                box('Lampu',u,-v,HIGH-.075,1.109,.432,.021,'fff7ed','Lights')
        box('Meja dosen',-1.25,-1.35,.392,1.25,.68,.767,WOOD)
        box('Daun meja',-1.25,-1.35,.797,1.307,.717,.076,'c78f61')
        box('Laptop',-1.25,-1.35,.857,.4,.285,.036,DARK)
        box('Layar laptop',-1.25,-1.457,.982,.405,.032,.254,DARK,lean=(0,-.057))
        rows = (2.65,4.08,5.51,6.94,8.37) if code < 203 else (2.22,3.54,4.86)
        for d in rows:
            for u in (-1.15,1.15):
                box('Meja',u,-d,.746,1.321,.623,.069,'c99562')
                box('Ambalan',u,-d+.244,.578,1.267,.066,.279,'9e6945')
                for side in (-.57,.57):
                    box('Kaki meja',u+side,-d,.348,.045,.044,.705,DARK)
                    box('Alas',u+side,-d,.028,.049,.51,.056,DARK)
                v=-d-.52
                box('Jok',u,v,.445,.482,.439,.084,'255491','Satin')
                box('Sandaran',u,v-.202,.741,.469,.065,.343,'224979','Satin',lean=(0,-.042))
                for s in (-.189,.189):
                    box('Penyangga',u+s,v-.181,.517,.029,.035,.571,DARK)
                    for t in (-.172,.172):
                        tube('Kaki kursi',(u+s,v+t,.012),(u+s*.95,v+t*.92,.439),.021,DARK,6)
                desk(f'desk-{d}-{u}',u,d,1.321,.623)
                plan['seats'].append([code,*point(u,-v),du,dv])
        box('AC',1.013,-.246,2.791,1.392,.291,.351,'e0ded4')
        box('Kisi AC',1.013,-.396,2.711,1.201,.036,.063,DARK)


def restroom(plan):
    section('KelasL2Wc')
    slab('Ubin WC',25.0,31.69,60.81,66.98,UP,UP+.016,'c6d9de')
    slab('Bilik',28.28,28.4,64.72,66.98,UP,UP+2.107,'b9cdd3')
    solid(plan,'wc-divider',28.28,28.4,64.72,66.98,upper=True)
    for x in (26.65,30.05):
        box('Kloset',x,-66.14,UP+.214,.462,.648,.414,WHITE)
        box('Tangki',x,-66.55,UP+.536,.482,.224,.62,WHITE)
        tube('Dudukan',(x,-66.04,UP+.423),(x,-66.04,UP+.46),.221,'bbc8c8',14)
        solid(plan,'wc-'+str(x),x-.24,x+.24,65.75,66.73,upper=True)
    box('Wastafel',25.29,-62.56,UP+.451,.584,1.715,.825,WHITE)
    solid(plan,'wc-vanity',25,25.59,61.7,63.42,upper=True)
    box('Cermin',25.035,-62.56,UP+1.501,.065,1.413,.969,METAL,'Satin')
    for z in (62.23,65.22):
        box('Lampu',28.33,-z,UP+HIGH-.061,1.164,.421,.064,'fffaf4','Lights')


def upstairs_tiles(bounds):
    x1,x2,z1,z2=bounds
    slab('Lantai dua',*bounds,UP-.26,UP,TILE)
    for x in row((x1+x2)/2,x2-x1,round((x2-x1)/.64)):
        slab('Nat',x-.005,x+.005,z1,z2,UP,UP+.003,'b4b1a6')
    for z in row((z1+z2)/2,z2-z1,round((z2-z1)/.64)):
        slab('Nat',x1,x2,z-.005,z+.005,UP,UP+.003,'b4b1a6')


def roof():
    section('KamdagRoof')
    # Keep the outline legible from above, including the return on the stair
    # side. Flashing and seams follow the footprint instead of a bounding box.
    h=UP+HIGH
    for i,(a,b,c,d) in enumerate(ROOFS):
        top=h+(.156 if i==2 else .235 if i<4 else .281)
        slab('Pelat atap',a,b,c,d,h,top,'cdccc6')
        shade=('a9a9a6','b9b8b0','a9b2b5','b7b6af','a7a59f')[min(i,4)]
        slab('Atap seng',a+.035,b-.035,c+.034,d-.034,top,top+.042,shade)
        for v in row((c+d)/2,d-c,round((d-c)/.611)):
            slab('Lipatan seng',a+.053,b-.053,v-.013,v+.013,top+.04,top+.065,'979795')
    for a,b,c,d in (LEFT,RIGHT):
        x=(a+b)/2
        slab('Sambungan',x-.06,x+.06,c+.03,d-.03,h+.29,h+.354,'918d85')
    # The satellite view shows a slim, lower roof outside the long wall.
    # Stop it at the end of CodeLabs so the open yard and ramp stay visible.
    x0,x1=LEFT[1],ROOFS[-1][1]
    outer,inner=LEFT[2]-5.87,LEFT[2]-.25
    slab('Atap servis',x0,x1,outer,inner,5.764,5.913,'827f77')
    slab('Lis servis',x0,x1,outer,outer+.123,5.697,6.028,'aaa79d')
    for x in row((x0+x1)/2,x1-x0,32):
        slab('Rusuk',x-.018,x+.018,outer+.099,inner,5.912,5.955,'96948b')
    for x in (x0+.12,x0+6.3,x1-6.3,x1-.12):
        slab('Penyangga',x-.096,x+.096,outer+.142,outer+.332,-.92,5.781,'787979')
    # The low roof continues along the stair wing. A narrow gutter and
    # downpipes describe the break between the two wings from outside.
    slab('Talang',LEFT[0],x1,LEFT[2]-.28,LEFT[2]-.149,5.87,6.055,'737476')
    for x in (LEFT[0]+.5,x0+.07,x1-.275):
        tube('Pipa atap',(x,-LEFT[2]+.219,-.862),(x,-LEFT[2]+.219,5.913),.073,METAL,8)


def upper_floor(plan):
    staircase(plan)
    plan['decks']=[LEFT,LANDING,BRIDGE,RIGHT]
    section('KelasL2LeftTeras')
    a,b,c,d=LEFT
    front=d-2.8
    upstairs_tiles(LEFT)
    wall(plan,'outer-left',a,b,c,c+.2)
    wall(plan,'partition-201',(a+b)/2-.1,(a+b)/2+.1,c+.2,front)
    end_wall(plan,a+.1,c+.2,front,-pi/2)
    end_wall(plan,b-.1,c+.2,front,pi/2)
    facade(plan,a,b,front,[(BOARDS[n][0],str(n)) for n in (201,202)],1)
    for x in (a,b-.19):
        wall(plan,'left-'+str(x),x,x+.19,front+.108,d,rail=True)
    wall(plan,'stair-balcony',a,LANDING[0],d-.19,d,rail=True)
    wall(plan,'balcony-left',LANDING[1],b,d-.19,d,rail=True)
    for u in (a+.135,24.77,b-.135):
        box('Tiang kiri',u,-d+.119,UP+1.576,.179,.171,3.16,WHITE)
    awning(b,(front+c)/2,front-c+.21,pi/2,UP+HIGH-.011,.84)

    section('KelasL2RightTeras')
    a,b,c,d=RIGHT
    front=c+3.65
    upstairs_tiles(RIGHT)
    wall(plan,'outer-right',a,b,d-.21,d)
    wall(plan,'right-end',b-.21,b,c,d-.21)
    for i,u in enumerate((WC[1],(WC[1]+b)/2)):
        wall(plan,'partition-right-'+str(i),u-.1,u+.1,front,d-.21)
    facade(plan,a,b,front,[(28.3,'WC LANTAI 2'),(BOARDS[203][0],'203'),(BOARDS[204][0],'204')],-1)
    wall(plan,'right-start',a,a+.19,front,d-.21)
    wall(plan,'wc-balcony',a,a+.19,c,front,rail=True)
    for z in (61.93,64,66.07):
        with facing(a-.026,-z,UP+2.288,-pi/2):
            window(1.628,.715,4,glass='839499',transom=False)
    for k,(u,w) in enumerate([(a,BRIDGE[0]),(BRIDGE[1],b)]):
        wall(plan,'portico-'+str(k),u,w,c,c+.191,rail=True)
    for u in (a+.122,36.71,40.45,b-.32):
        box('Tiang teras',u,-c-.15,UP+1.587,.159,.177,3.18,WHITE)
    awning((WC[1]+b)/2,c,b-WC[1],pi,UP+HIGH+.036,1.53)
    restroom(plan)
    for code,board in BOARDS.items():
        classroom(plan,code,*board)
    roof()
