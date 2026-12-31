"""Kamdag's H-shaped upper floor. X and Z on the plan match the simulator.
The Blender XY plane is (X, -Z). All heights are relative to the tiled L1 terrace.
"""
from math import pi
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


def staircase():
    section('KamdagBridge')
    a,b=21.4,24.15
    for i in range(15):
        start=a+(b-a)*i/15
        h=UP*(i+1)/15
        slab('Anak tangga',start,start+(b-a)/15+.025,48.19,49.94,h-.432,h-.024,'c0b8a7')
        slab('Ubin tangga',start-.014,start+(b-a)/15+.021,48.165,49.96,h-.024,h,TILE)
        slab('Karet tangga',start,start+.032,48.212,49.93,h,h+.008,'505054')
    for z in (48.055,50.08):
        for i in range(2):
            bot,top,c=((-0.28,.36,WHITE),(.36,.88,BLUE))[i]
            # Fill the continuous parapet between the two sloping handrails.
            points=[pos(x,-z+v,base+t) for t in (bot,top)
                    for x,base,v in [(a,0,-.085),(b,UP,-.085),(b,UP,.085),(a,0,.085)]]
            part('Pagar samping',points,CUBE,c)
        tube('Pegangan',(a,-z,.902),(b,-z,UP+.902),.047,'e1dfd5',9)
    slab('Jembatan kelas',24.145,27.6,47.598,50.02,UP-.29,UP,TILE)
    slab('Jembatan kelas',23.45,27.6,50.02,54.704,UP-.29,UP,TILE)
    for x,z1,z2 in [(27.52,47.58,54.73),(23.48,50.04,54.7),(23.48,47.57,47.98)]:
        slab('Pagar jembatan',x-.099,x+.099,z1,z2,UP-.303,UP+.287,WHITE)
        slab('Pita biru',x-.1,x+.1,z1,z2,UP+.287,UP+.942,BLUE)
        slab('Lis jembatan',x-.132,x+.132,z1,z2,UP+.938,UP+.99,'2b5f91')
    # Steps open west into the existing DU parking terrace. Leave 3.3 m clear below.
    for x in (24.53,27.37):
        for z in (47.59,54.7):
            box('Pilar jembatan',x,-z,3.43,.235,.269,6.881,WHITE)
            box('Kaki biru',x,-z,.367,.239,.274,.742,NAVY)
    for z in (49.218,51.598,53.633):
        box('Lampu lorong',25.76,-z,UP-.304,.401,.387,.042,'fff3db','Lights')
    slab('Atap jembatan',23.594,28.166,47.4,54.902,UP+HIGH,UP+HIGH+.16,'b5b7b2')


def facade(x1,x2,wall,left,doors,labels):
    side=1 if left else -1
    edge=x1
    for x,title in zip(doors,labels):
        slab('Dinding koridor',edge,x-.8,wall-.109,wall+.109,UP,UP+HIGH)
        slab('Kepala pintu',x-.803,x+.803,wall-.109,wall+.109,UP+2.462,UP+HIGH)
        edge=x+.8
        with facing(x,-wall,UP,0 if left else pi):
            for s in (-1,1):
                box('Kusen pintu',.781*s,0,1.24,.078,.269,2.48,DARK)
                box('Profil',.716*s,-.141,1.224,.056,.046,2.469,WOOD)
            box('Kusen atas',0,0,2.444,1.641,.26,.097,DARK)
            box('Nomor kelas',0,-.152,2.777,1.644,.082,.367,NAVY)
            letters(title,0,-.199,2.782,1.318,.164,WHITE,finish='Satin')
            box('Lampu pintu',0,-.602,HIGH-.043,.507,.186,.074,'fffaee','Lights')
    slab('Ujung koridor',edge,x2,wall-.109,wall+.109,UP,UP+HIGH)
    # Opaque handrail along the courtyard side, interrupted at the skybridge.
    rail=47.51 if left else 54.764
    slab('Pagar balkon',27.61,x2,rail-.09,rail+.09,UP-.264,UP+.232)
    slab('Pita biru',27.61,x2,rail-.095,rail+.095,UP+.228,UP+.956,BLUE)
    slab('Ambang biru',27.61,x2,rail-.128,rail+.128,UP+.949,UP+.998,NAVY)
    slab('Lis bawah',27.62,x2,rail-.108,rail+.108,UP-.28,UP-.179,CREAM)
    for x in row((27.63+x2)/2,x2-27.63,3 if left else 5):
        box('Tiang teras',x,-(rail-side*.157),UP+1.62,.166,.174,3.188,WHITE)


def end_wall(x,za,zb,angle):
    z=(za+zb)/2
    for h,t in [(0,1.014),(2.581,HIGH)]:
        slab('Dinding luar',x-.1,x+.1,za,zb,h+UP,t+UP)
    for p in (za+.305,zb-.305):
        slab('Pilar tepi',x-.1,x+.1,p-.305,p+.305,UP+.99,UP+2.59)
    with facing(x,-z,UP+1.802,angle):
        window(zb-za-1.211,1.57,6,glass=None)
    awning(x,z,zb-za+.112,angle,UP+2.986)


def classroom(plan,code,x,z,sign):
    name='KelasL2Room'+str(code)
    section(name)
    # Board faces the centre aisle, classroom floor is 3.63 m above the breezeway.
    with facing(x,-z,UP,0 if sign==1 else pi):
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
        for v in (2.16,5.496):
            for u in (-1.184,1.184):
                box('Rumah lampu',u,-v,HIGH-.036,1.181,.49,.061,'677074')
                box('Lampu',u,-v,HIGH-.075,1.109,.432,.021,'fff7ed','Lights')
        box('Meja dosen',-1.25,-1.35,.392,1.25,.68,.767,WOOD)
        box('Daun meja',-1.25,-1.35,.797,1.307,.717,.076,'c78f61')
        box('Laptop',-1.25,-1.35,.857,.4,.285,.036,DARK)
        box('Layar laptop',-1.25,-1.457,.982,.405,.032,.254,DARK,lean=(0,-.057))
        for d in (3.05,4.7,6.35):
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
                plan['seats'].append([code,round(x+u*sign,3),round(z-v*sign,3),sign])
        box('AC',1.013,-.246,2.791,1.392,.291,.351,'e0ded4')
        box('Kisi AC',1.013,-.396,2.711,1.201,.036,.063,DARK)


def restroom():
    section('KelasL2Wc')
    slab('Lantai keramik',24.388,29.719,57.445,65.689,UP,UP+.019,'c6d9de')
    slab('Bilik',27.04,27.16,63.454,65.669,UP,UP+2.107,'b9cdd3')
    for x in (25.826,28.423):
        box('Kloset',x,-64.85,UP+.214,.462,.648,.414,WHITE)
        box('Tangki',x,-65.279,UP+.536,.482,.224,.62,WHITE)
        tube('Dudukan',(x,-64.763,UP+.423),(x,-64.763,UP+.46),.221,'bbc8c8',14)
    box('Wastafel',24.854,-60.762,UP+.451,.584,2.075,.825,WHITE)
    box('Cermin',24.657,-60.762,UP+1.501,.065,1.834,.969,METAL,'Satin')
    box('Lampu',27.1,-61.38,UP+HIGH-.061,1.164,.421,.064,'fffaf4','Lights')


def upper_floor(plan):
    staircase()
    for name,x1,x2,z1,z2 in [('KelasL2LeftTeras',24.4,36,36.8,47.6),
                             ('KelasL2RightTeras',24.2,45.2,54.7,65.8)]:
        section(name)
        slab('Lantai dua',x1,x2,z1,z2,UP-.26,UP,TILE)
        slab('Atap',x1-.4,x2+.4,z1-.46,z2+.46,UP+HIGH,UP+HIGH+.231,'c5c9c6')
        slab('Lis atap',x1-.422,x2+.422,z1-.487,z2+.487,UP+HIGH+.157,UP+HIGH+.267,WHITE)
        for x in row((x1+x2)/2,x2-x1,round((x2-x1)/.648)):
            slab('Nat',x-.005,x+.005,z1,z2,UP,UP+.003,'b4b1a6')
        for z in row((z1+z2)/2,z2-z1,17):
            slab('Nat',x1,x2,z-.005,z+.005,UP,UP+.003,'b4b1a6')
        if x2==36:
            slab('Dinding utara',x1,x2,z1,z1+.22,UP,UP+HIGH)
            slab('Sekat',30.1,30.3,z1,44.729,UP,UP+HIGH)
            end_wall(24.5,z1,44.704,-pi/2)
            end_wall(35.91,z1,44.704,pi/2)
            facade(x1,x2,44.707,True,[27.2,33],['RUANG KELAS 201','RUANG KELAS 202'])
            for x in (24.51,35.91):
                slab('Pagar teras',x-.103,x+.103,44.712,47.594,UP,UP+.98,BLUE)
        else:
            slab('Dinding selatan',x1,x2,z2-.22,z2,UP,UP+HIGH)
            for x in (29.8,37.5):
                slab('Sekat',x-.109,x+.109,57.37,z2,UP,UP+HIGH)
            slab('Dinding WC',24.2,24.56,57.351,65.79,UP,UP+HIGH)
            end_wall(45.097,57.379,z2,pi/2)
            facade(x1,x2,57.378,False,[27,33.65,41.35],['WC LANTAI 2','RUANG KELAS 203','RUANG KELAS 204'])
            for x in (24.295,45.103):
                slab('Pagar teras',x-.094,x+.094,54.714,57.393,UP,UP+.98,BLUE)
    awning(37.493,54.701,15.557,pi,UP+HIGH+.037,1.786)
    restroom()
    for code,x,z,d in [(201,27.3,36.92,1),(202,33.1,36.92,1),
                       (203,33.65,65.58,-1),(204,41.35,65.58,-1)]:
        classroom(plan,code,x,z,d)
