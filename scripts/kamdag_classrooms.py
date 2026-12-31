"""Classrooms and covered link. Local (U,V) is (X,-Y) before placement at Juanda."""
from math import atan2, pi
from kamdag_layout import BOARDS, BRIDGE, LEFT, RETURN, RIGHT, ROOFS, STAIR, solid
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
    run=(b-a)/18
    for i in range(18):
        x=a+i*run
        h=UP*(i+1)/18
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
    slab('Jembatan kelas',*BRIDGE,UP-.29,UP,TILE)
    for x in (round(BRIDGE[0]+.10,2),round(BRIDGE[1]-.10,2)):
        wall(plan,'bridge-'+str(x),x-.1,x+.1,10,12.8,rail=True)
        for z in (9.94,12.93):
            box('Pilar penghubung',x,-z,3.38,.205,.211,6.81,WHITE)
            box('Kaki pilar',x,-z,.38,.214,.223,.766,NAVY)
            solid(plan,f'bridge-{x}-{z}',x-.107,x+.107,z-.112,z+.112)
    for x in (-8.31,-6.39):
        box('Lampu lorong',x,-11.403,UP-.309,.425,.39,.039,'fff3db','Lights')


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
        window(zb-za-1.211,1.57,6,glass=None)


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
                desk(f'desk-{d}-{u}',u,d,1.321,.623)
                plan['seats'].append([code,*point(u,-v),du,dv])
        box('AC',1.013,-.246,2.791,1.392,.291,.351,'e0ded4')
        box('Kisi AC',1.013,-.396,2.711,1.201,.036,.063,DARK)


def restroom(plan):
    section('KelasL2Wc')
    slab('Ubin WC',-11.91,-8.38,14.713,19.582,UP,UP+.016,'c6d9de')
    slab('Bilik',-10.21,-10.09,17.534,19.57,UP,UP+2.107,'b9cdd3')
    solid(plan,'wc-divider',-10.21,-10.09,17.534,19.57,upper=True)
    for x in (-11.04,-9.28):
        box('Kloset',x,-18.86,UP+.214,.462,.648,.414,WHITE)
        box('Tangki',x,-19.27,UP+.536,.482,.224,.62,WHITE)
        tube('Dudukan',(x,-18.76,UP+.423),(x,-18.76,UP+.46),.221,'bbc8c8',14)
        solid(plan,'wc-'+str(x),x-.24,x+.24,18.47,19.45,upper=True)
    box('Wastafel',-11.619,-16.16,UP+.451,.584,1.715,.825,WHITE)
    solid(plan,'wc-vanity',-11.91,-11.32,15.3,17.02,upper=True)
    box('Cermin',-11.865,-16.16,UP+1.501,.065,1.413,.969,METAL,'Satin')
    box('Lampu',-10.1,-17.22,UP+HIGH-.061,1.164,.421,.064,'fffaf4','Lights')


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
    for x1,x2,z1,z2 in [(-14.67,-3.78,2.1,2.22),(-1.32,-1.19,12.87,19.75),
                        (3.53,20.13,11.72,11.84),(11.64,11.77,3.23,19.7)]:
        slab('Sambungan',x1,x2,z1,z2,h+.3,h+.367,'918d85')


def upper_floor(plan):
    staircase(plan)
    section('KelasL2LeftTeras')
    a,b,c,d=LEFT
    plan['decks']=[LEFT,RETURN,BRIDGE,(RIGHT[0],9,12.8,19.8)]
    # Full opening from the parking level to the head of the stairs.
    upstairs_tiles((a,b,c,STAIR[2]))
    upstairs_tiles((STAIR[1],b,STAIR[2],STAIR[3]))
    upstairs_tiles((a,b,STAIR[3],d))
    upstairs_tiles(RETURN)
    wall(plan,'outer-left',a,b,c,c+.2)
    wall(plan,'partition-201',-9.31,-9.13,c+.2,5.22)
    end_wall(plan,a+.1,c+.2,5.22,-pi/2)
    end_wall(plan,b-.1,c+.2,5.22,pi/2)
    facade(plan,a,b,5.22,[(-11.96,'201'),(-6.49,'202')],1)
    for name,x1,x2,z1,z2 in [
        ('landing',a,a+.19,5.27,7.55), ('post',a,a+.19,9.45,10.4),
        ('west',a,-9.1,10.2,10.4), ('east',-5.6,b,9.8,10),
        ('garden',b-.19,b,5.27,10)]:
        wall(plan,name,x1,x2,z1,z2,rail=True)
    for u in (-14.58,-12.02,-3.86):
        box('Tiang kiri',u,-9.833,UP+1.576,.179,.171,3.16,WHITE)
    awning(-3.75,1.01,9.38,pi/2,UP+HIGH-.011,.84)

    section('KelasL2RightTeras')
    a,b,c,d=plan['decks'][-1]
    upstairs_tiles((a,b,c,d))
    wall(plan,'outer-right',a,b,d-.21,d)
    wall(plan,'right-start',a,a+.19,c,d-.21)
    wall(plan,'right-end',b-.21,b,c,d-.21)
    for i,u in enumerate((-8.3,.3)):
        wall(plan,'partition-right-'+str(i),u-.1,u+.1,14.59,d-.21)
    facade(plan,a,b,14.6,[(-10.13,'WC LANTAI 2'),(-.79,'203'),(1.384,'204')],-1)
    for k,(u,w) in enumerate([(a,-9.1),(-5.6,3.4)]):
        wall(plan,'portico-'+str(k),u,w,c,c+.191,rail=True)
    wall(plan,'codelabs',3.4,b,c,c+.2)
    for u in (-11.95,-4.98,-2.187,1.099,3.257):
        box('Tiang teras',u,-13.011,UP+1.587,.159,.177,3.18,WHITE)
    awning(-1.021,12.8,8.763,pi,UP+HIGH+.036,1.025)
    restroom(plan)
    for code,board in BOARDS.items():
        classroom(plan,code,*board)
    roof()
