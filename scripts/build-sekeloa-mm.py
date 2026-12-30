"""Jl. Sekeloa, from the one-way fork to Martabak MM, Blender 5.
blender -b --factory-startup --python-exit-code 1 -P scripts/build-sekeloa-mm.py
One metre per unit. Origin = SEKELOA_FORK, +Y down the lane, +X toward Pempek.
"""
import sys
from math import pi, tau, cos, sin
from pathlib import Path
from random import Random

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import du_blender as du
from du_blender import box, tube, section, panel, pos, part, disc, glass

rng = Random(119)
steel, black, zinc = '484445', '242327', '929491'
silver, rust, cement, cream = 'c0bbb0', '794735', '928d81', 'ece7d6'
blue, navy, gold = '1667b4', '153558', 'd1ac5e'
prints, faces, mapping = [], [], []


def decal(x, y, z, w, h, region, sag=0., folds=1):
    """Unwrap each sign onto its own frame. Points are TL, TR, BR, BL."""
    tl, tr, br, bl = region
    start = len(prints)
    for i in range(folds+1):
        t = i/folds
        for down, first, last in [(1, bl, br), (0, tl, tr)]:
            droop = sag*abs(sin(t*3*pi))
            prints.append(pos(x+w*(t-.5), y-.42*droop, z+h*(.5-down)-droop*(1-.65*down)))
            mapping.append(((first[0]*(1-t)+last[0]*t)/2048, 1-(first[1]*(1-t)+last[1]*t)/896))
        if i:
            k = start+2*i
            faces.append((k-2, k, k+1, k-1))


def tex_rect(x, y, z, w, h, u, v, a, b):
    decal(x, y, z, w, h, [(u,v),(a,v),(a,b),(u,b)])


def awning(x, y, z, w, d, drop=.16, hue=zinc, ridges=0):
    # The front eave, ridge and two sloped side returns are a closed shell.
    for i, (c, depth, lift) in enumerate([(hue, .046, 0), (steel, .053, -.065)]):
        if i and ridges:
            break
        pts = [pos(x+a*w/2, y+b*d/2, z+b*drop/2+k*depth/2+lift)
               for k in (-1, 1) for a, b in ((-1,-1),(1,-1),(1,1),(-1,1))]
        part('Seng • bidang', pts, du.CUBE, c)
    box('Lis depan', x, y-d/2, z-drop/2-.035, w+.025, .05, .09, steel)
    for i in range(ridges):
        xx = x-w/2 + (i+.5)*w/ridges
        tube('Gelombang seng', (xx,y-d/2-.026,z-drop/2+.012),
             (xx,y+d/2,z+drop/2+.012), .029, silver if i%5 else 'b0a79b', 5)


def grille(x, y, z, w, h, bars, rows, c=steel, r=.017):
    for i in range(bars+1):
        xx = x+w*(i/bars-.5)
        box('Jeruji', xx,y,z,r,r,h,c)
    for i in range(rows+1):
        box('Jeruji', x,y,z+h*(i/rows-.5),w,r,r,c)


def wire(a, b, sag=.18, radius=.013, c=black, steps=5):
    p = a
    for i in range(1, steps+1):
        t = i/steps
        p2 = (a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t,
              a[2]+(b[2]-a[2])*t-4*sag*t*(1-t))
        tube('Kabel', p, p2, radius, c, 5)
        p = p2


def foliage(x, y, z, width, height, n=45, pink=False):
    for i in range(n):
        a = rng.random()*tau
        r = (.28+.72*rng.random())*width
        p, q, h = x+cos(a)*r, y+sin(a)*r, z+rng.uniform(-height, height)
        size = rng.uniform(.11,.27) * min(1,width*1.55)
        c = (rng.choice(['c66679','af3c55','ee95a7']) if pink and i%5==0 else
             rng.choice(['324a22','425c30','738748','49672d','44603e','87944e']))
        pts = [pos(p,q,h+size*.4), pos(p-sin(a)*size*.58,q+cos(a)*size*.58,h),
               pos(p+cos(a)*size*1.7,q+sin(a)*size*1.7,h-size*.85),
               pos(p+sin(a)*size*.58,q-cos(a)*size*.58,h), pos(p+cos(a)*size*.58,q+sin(a)*size*.58,h+size*.18)]
        part('Daun',pts,[(0,1,4),(1,2,4),(2,3,4),(3,0,4),(3,2,1,0)],c)


def parasol(x, y, radius, z, colors):
    tube('Tiang payung',(x,y,.04),(x,y,z+.08),.019,silver,8)
    for i in range(10):
        a, b = i*tau/10, (i+1)*tau/10
        xx, yy = x+cos(a)*radius,y+sin(a)*radius
        u, v = x+cos(b)*radius,y+sin(b)*radius
        p = [pos(x,y,z),pos(xx,yy,z-.34),pos(u,v,z-.34),
             pos(xx,yy,z-.47),pos(u,v,z-.47)]
        p += [v-du.Vector((0,0,.006)) for v in p]
        part('Payung • kain',p,[(0,1,2),(1,3,4,2),(7,6,5),(7,9,8,6)],colors[i%len(colors)])
        tube('Jari-jari payung',(x,y,z-.022),(xx,yy,z-.36),.009,steel,4)


def cart(x, y, w, kind, color, body):
    # Solid raised cabinets, shelves, glass, hand grips and spoked wheels.
    box(kind+' • kabinet',x,y,.56,w,.76,.77,color)
    box('Meja',x,y-.015,.966,w+.08,.87,.062,silver,'Satin')
    for side in (-1,1):
        for h in (.18,.93):
            box('Lis',x,y+side*.388,h,w,.035,.044,steel)
        for j in (-1,1):
            box('Bingkai',x+j*(w/2-.022),y+side*.362,.94,.048,.048,1.57,steel)
        box('Gagang',x-w*.5-.18,y+side*.295,.83,.38,.041,.05,steel)
        xx, yy = x+w*.29,y+side*.446
        # Hollow tyre with real spokes visible from either side.
        for i in range(16):
            a, b = i*tau/16,(i+1)*tau/16
            pt = (xx+.288*cos(a),yy,.314+.288*sin(a))
            tube('Ban',pt,(xx+.288*cos(b),yy,.314+.288*sin(b)),.031,black,6)
            if i%2==0:
                tube('Jari-jari roda',(xx,yy,.314),pt,.007,silver,4)
        tube('Poros',(xx,yy-.048,.314),(xx,yy+.048,.314),.05,steel,8)
        box('Standar',x-w*.41,y+side*.27,.11,.04,.045,.22,steel)
    box('Kaca belakang',x,y+.355,1.32,w-.055,.012,.66,'28333a')
    box('Rak',x,y,1.285,w,.69,.028,zinc)
    glass('Kaca gerobak',x,y-.363,1.34,w-.062,.675)
    box('Atap gerobak',x,y,1.723,w+.19,.95,.078,steel)
    box('Seng',x,y,1.771,w+.18,.94,.024,zinc,'Satin')
    decal(x,y-.39,.556,w-.046,.68,body)
    colors = ('e1c56c','a86e42','ba5631','d3c1a4','999f48')
    for i in range(6):
        xx = x+w*(i-2.5)/7
        box('Kemasan',xx,y-.11,1.10,w/8,.19,.195,colors[i%5])
        box('Label',xx,y-.21,1.108,w/9,.012,.053,cream)
    if kind=='SeGelas':
        tex_rect(x+.26,y-.29,1.338,.58,.625,1672,383,1715,469)
        for i in range(5):
            tube('Gelas', (x-.71+.13*i,y-.24,1.29),(x-.71+.13*i,y-.24,1.53),
                 .039, ('b48534','8d4724','a87a2f')[i%3],8,r2=.055)
    else:
        for i in range(3):
            box('Nampan', x+w*(i-1)*.29,y,1.33,w*.253,.6,.067,silver,'Satin')


section('01 | Pagar, pohon & gerbang', origin=(-5.15,0,0), angle=pi/2)
box('Dinding',1.36,.12,1.23,7.9,.24,2.82,'847e70')
box('Tutup garasi',-1.17,3.96,1.276,.21,6.83,2.95,'b3afa8')
box('Sudut gerbang',-2.47,2.93,1.22,.24,6.065,2.82,'7f7869')
box('Batas kiri',-2.47,3.15,2.66,.352,6.568,.117,zinc)
box('Sudut bangunan',11.914,.87,1.16,.27,1.17,2.8,cream)
for i in range(10):
    box('Kisi garasi',-1.29,1.54+i*.47,1.761,.04,.273,.56,'504e4d')
for i in range(5):
    tex_rect(-1.8+i*1.56,-.01,1.29,1.56,2.67,1073,364,1166,511)
box('Kepala pagar',1.36,.1,2.66,8,.43,.12,zinc)
box('Gedung putih',5.6,3.96,5.81,13.7,6.74,6.83,'e2e1da')
box('Kolom',5.58,.8,1.16,.36,.33,2.8,cream)
box('Garasi gelap',6.3,5.45,1.23,11.81,.25,2.87,'292930')
for i in range(6):
    box('Sirip beton',.2+2.24*i,.534,5.65,.17,.21,6.32,cream)
    box('Jendela',.95+2.24*i,.562,7.15,.91,.088,1.02,'3b464b')
grille(5.95,.058,1.08,3.92,2.13,29,2,black,.036)
box('Gerbang besi',5.95,.06,.31,3.89,.11,.64,black)
box('Belakang gerobak',10.02,.62,1.13,4.78,.28,2.54,'978f85')
tex_rect(9.99,.466,1.17,4.68,2.32,1208,442,1336,488)
for x in (-1.52,1.2,2.17,3.76,4.1,11.99,12.37):
    wire((x,.08,3.05),(x+.3,-.12,.85),.14,.021,'425839')
    foliage(x,-.04,2.41,.45,.69,40)
    foliage(x+.17,-.1,1.34,.25,.67,16)
tube('Batang',(1.9,-.23,-.1),(2.2,-.21,6.86),.28,'665242',10,r2=.17)
for i in range(15):
    wire((-1.55+.16*i,-.16,2.7),(1.64+.05*i,-.26,.13),rng.uniform(.19,.68),
         rng.uniform(.013,.032),rng.choice(['836940','82714b','635038']),7)
for i in range(5):
    foliage(-2.43,.22+i*.57,2.61,.76,.52,28)
for i in range(6):
    a = tau*i/6
    tube('Akar',(1.9,-.2,.23),(1.9+cos(a)*.87,-.25+sin(a)*.58,.02),.109,'665242',5,r2=.016)
    tube('Dahan',(2.06,-.2,3.39),(2+cos(a)*2.2,-.2+sin(a)*1.92,6.4),.132,'64513a',6,r2=.043)
    foliage(2+cos(a)*1.92,-.2+sin(a)*1.8,6.16,1.51,.95,58)

section('02 | PKL sebelah kiri', origin=(-5.24,0,0), angle=pi/2)
x,y=6.98,-.71
parasol(x,y+.24,1.23,2.37,['d78587','e49b97','c87e82'])
box('Cuanki',x,y,.48,1.14,.63,.84,'868080')
box('Etalase cuanki',x+.22,y,1.18,.64,.51,.52,steel)
glass('Bukaan',x+.22,y-.258,1.18,.58,.456)
box('Bibir atas',x,y,.92,1.19,.71,.05,silver)
decal(x,y-.324,.51,1.12,.72,[(44,540),(209,532),(203,626),(41,639)])
for i in (-1,1):
    tube('Roda cuanki',(x+.47*i,y-.36,.082),(x+.47*i,y-.26,.082),.08,black,8)
cart(8.84,-.648,1.78,'SeGelas','563727',[(294,487),(511,485),(496,548),(284,569)])
cart(10.78,-.644,1.53,'Ayam geprek bajak','aaa493',[(550,483),(740,498),(747,601),(546,576)])
decal(10.78,-1.05,1.647,1.55,.205,[(550,483),(740,498),(740,523),(548,508)])
grille(12.03,-.12,.92,1.22,1.73,9,11,rust)
box('Bibir saluran',12.06,.04,.165,1.22,.31,.33,cement)

section('03 | Martabak MM', origin=(-5.94,17.0,0), angle=pi/2)
box('Rumah toko',0,3.94,3.28,8.58,7.14,7.07,'ba8c82')
box('Beton atas',0,.33,5.42,8.5,.24,2.82,'bf9f50')
box('Lantai balkon',0,-.35,4.12,8.71,1.78,.23,cement)
box('Plafon balkon',0,-.39,6.98,8.8,2.14,.18,'36353b')
box('Lis hijau',0,-1.5,7.032,8.89,.14,.319,'9baa73')
box('Neon panjang',0,-.91,6.86,1.33,.095,.057,silver)
for i in (-1,1):
    box('Tiang teras',i*4.04,-.05,3.44,.26,.86,7.02,gold)
    box('Ujung rolling door',i*3.98,-.11,1.56,.17,.12,3.3,navy)
    box('Sisi kanopi',i*4.26,-.37,7.03,.14,2.38,.32,'92a66f')
    box('Kusen',i*1.845,.13,5.153,3.56,.18,1.92,'2a2b2d')
    for j in range(4):
        box('Pantulan jendela',i*1.845+(j-1.5)*.847,.03,5.188,.81,.04,1.711,
            ['39434b','3b494a','28292d','363940'][j])
    grille(i*1.845,-.015,5.182,3.42,1.81,28,3,black,.023)
    for j in range(3):
        box('Jendela samping',i*4.308,1.95+j*1.9,5.27,.083,.96,1.21,'373637')
    # Return rail around the ends of the balcony.
    for j in range(4):
        box('Railing samping',i*4.18,-.546,4.44+j*.21,.049,1.42,.051,black)
for j in range(5):
    box('Railing balkon',0,-1.177,4.39+j*.19,8.435,.071,.065,black)
for j in range(11):
    x = .838*(j-5)
    box('Penyangga',x,-1.177,4.73,.061,.063,1.018,steel)
    if j%2==0:
        tube('Diagonal',(x,-1.176,4.39),(x+.772,-1.176,5.112),.021,steel,5)
box('Pintu tertutup',0,.083,1.68,7.9,.257,3.36,'0b4486')
for j in range(72):
    x = (j-35.5)*.109
    box('Pintu lipat',x,-.094,1.593,.079,.105,3.15,['1268bd','1464b1','185a9a'][j%3])
box('Kunci',0,-.152,1.22,.071,.072,.155,'433f39')
box('Engsel kunci',0,-.17,1.16,.087,.057,.091,'bca363')
box('Plang biru',0,-1.171,3.426,8.22,.149,2.145,'3882bc')
decal(0,-1.255,3.427,8.218,2.138,[(12,54),(1045,28),(1034,292),(21,287)])
decal(0,-1.262,1.831,8.11,1.061,[(33,311),(1018,311),(1019,438),(31,410)],.056,24)
for x in (-3.86,-2,0,2,3.86):
    box('Batang baliho',x,-1.065,3.45,.056,.095,2.54,black)
    tube('Penyangga plang',(x,.26,4.56),(x,-1.113,4.56),.025,steel,6)
    tube('Penyangga plang',(x,.26,2.47),(x,-1.113,2.47),.025,steel,6)
for x in (-2.58,.77,2.68):
    tube('Braket lampu',(x,-1.2,4.57),(x,-1.77,4.81),.018,black,5)
    box('Sorot',x,-1.779,4.778,.29,.168,.157,black)
    box('Lensa',x,-1.771,4.691,.246,.145,.026,'c8c3af')
for x in (2.16,2.71):
    box('Tempat duduk',x,-.59,.43,.42,.4,.058,'654239')
    for i in (-1,1):
        box('Kaki bangku',x+i*.175,-.59,.2,.046,.344,.42,'4c332e',lean=(-.028*i,0))
    box('Palang',x,-.59,.12,.342,.042,.043,'61423b')
cart(4.85,-.472,1.41,'Nasi Kuning','a69778',[(874,496),(981,488),(973,600),(869,612)])
parasol(5.08,-.576,1.131,2.287,['c8d5ca','96bbb5','d8cda6','d8aca7'])
box('Kanopi samping',4.61,.12,3.42,1.27,1.78,.13,'888685')
for i in range(6):
    x = 5.1+rng.random()*3.7
    tube('Pohon teras',(x,.61,.02),(x+.18,.23,3.51),.079,'614437',6,r2=.031)
    foliage(x,.086,3.73,1.13,1.021,91,True)
    foliage(x,-.46,.61,.66,.469,30)
box('Pagar tanaman',7.27,-.17,.208,4.1,.7,.433,'807b6a')

section('04 | Pempek MM Palembang',origin=(4.6,2.9,0),angle=-.593)
ochre = 'c2985e'
box('Ubin',3.84,1.59,.034,7.77,3.32,.228,'766956')
box('Atas pintu',3.84,.131,2.61,7.71,.28,.81,'c6a570')
box('Dinding belakang',3.84,2.95,1.503,7.69,.28,3.05,'6a5744')
for x,w in ((.364,.73),(3.449,1.268),(6.85,1.79)):
    box('Pilar luar',x,.41,1.39,w,.83,2.879,ochre)
    box('Kaki pilar',x,.394,.35,w+.015,.84,.55,'a38a64')
for x in (1.783,5.018):
    box('Bingkai pintu',x,.125,2.176,2.14,.151,.114,'574435')
    for side in (-1,1):
        box('Kusen besi',x+side*.972,.12,1.151,.049,.055,2.053,'263448')
        box('Kursi',x+side*.643,1.722,.38,.441,.428,.44,black)
    box('Kaca mati',x-.51,.15,1.15,.927,.028,1.96,'60818a','Glass')
    box('Meja',x,1.56,.743,1.4,.582,.068,'967853')
    for side in (-1,1):
        box('Kaki meja',x+side*.476,1.56,.425,.12,.419,.614,steel)
    box('Etalase',x,2.421,.631,1.98,.526,.981,'493d33')
    for i in range(6):
        tube('Toples',(x-.76+.29*i,2.33,1.126),(x-.76+.29*i,2.33,1.362),.105,'b49765',8)
awning(3.792,1.07,3.102,8.016,3.81,.163,'605f59',57)
box('Bibir atap',3.792,-.825,3.018,8.05,.134,.207,'3e3733')
tex_rect(1.74,-.029,2.558,2.76,.581,417,686,669,741)
decal(5.136,-.038,2.515,2.796,.741,[(729,686),(871,686),(867,714),(726,713)])
box('Kotak listrik',3.416,-.049,2,.257,.154,.293,'868071')
wire((3.352,-.125,2.162),(4.495,-.155,2.921),.607,.014)
grille(3.259,-.225,.603,.65,.922,1,2,steel,.038)
for i in range(2):
    box('Kontainer',3.248,-.346,.923+i*.356,.542,.434,.336,'c0beb2')
    box('Tutup',3.248,-.346,1.077+i*.356,.552,.457,.052,['648d89','45885d'][i])
box('Jerigen',3.098,-.575,.335,.296,.19,.4,'163d78')
box('Partisi kanan',7.67,1.62,1.41,.18,3.324,3.13,ochre)

section('05 | Papan imbauan & got',origin=(4.64,6.162,0),angle=-pi/2)
box('Dinding samping',1.68,.094,1.445,3.36,.19,3.128,'c6a567')
box('Dinding balik',.044,2.71,1.444,.13,5.4,3.111,ochre)
box('Lantai belakang',1.68,2.704,-.06,3.36,5.41,.29,'766956')
box('Jendela biru',2.538,-.013,1.391,1.179,.097,1.482,blue)
panel('Jendela',2.538,-.073,1.391,1.05,1.34,'3e4445')
grille(2.538,-.088,1.391,1.097,1.416,2,2,'204880',.051)
awning(1.326,1.63,3.061,3.78,3.82,.246,'69594f',28)
box('Parit',1.21,-.205,.013,2.65,.43,.044,'1a1a1e')
grille(1.464,-.321,1.45,2.995,2.53,18,16,steel,.011)
for x in (-.011,2.961):
    box('Tiang',x,-.332,1.372,.069,.075,2.777,rust)
    box('Kaki',x,-.332,.265,.19,.21,.53,cement)
for z in (.306,.626,.894,2.708):
    box('Palang',1.472,-.36,z,3.01,.052,.048,'594436')
tex_rect(1.444,-.373,1.879,2.48,1.18,11,679,361,849)

section('06 | Kelontong & bengkel',origin=(4.975,12.7,0),angle=-pi/2)
box('Pelataran',3.292,1.23,.048,6.715,3.643,.221,cement)
box('Kios',3.29,2.95,1.419,6.571,4.96,2.906,'716357')
box('Panel',1.43,.212,1.069,2.867,.663,1.895,'a6a191')
# Recessed kiosk bays and a chamfered packet display.
box('Kaki kios',4.76,.23,.273,3.823,.541,.295,'7c6e57')
tex_rect(1.48,-.134,1.124,2.742,1.737,1193,148,1422,197)
for j in range(3):
    wire((.16+j*.83,-.139,.361),(.698+j*.84,-.139,1.07),.428,.015,'201a1c',8)
for x in (2.918,4.67,5.406,6.432):
    box('Tiang kios',x,.038,1.227,.078,.148,2.144,'352d29')
box('Lemari dingin',5.021,.21,1.246,.678,.532,1.89,silver)
decal(5.021,-.071,1.235,.557,1.693,[(1579,134),(1622,128),(1617,246),(1575,250)])
glass('Kaca lemari',5.022,-.09,1.236,.545,1.673)
for x,w in ((3.78,1.666),(5.932,.957)):
    box('Rak makanan',x,.227,1.16,w,.153,1.87,'412e24')
    for j in range(5):
        box('Bibir rak',x,.049,.404+.345*j,w,.31,.046,'887566')
        for i in range(6):
            shade = rng.choice(['e5a11c','b83c26','2488a8','d3c843','3c754c','d4bf8e'])
            xx, zz = x+w*(i-2.5)/6, .57+.345*j
            box('Bungkus',xx,.004,zz,w/6-.021,.155,.29,shade)
            box('Etiket',xx,-.078,zz,w/6-.05,.009,.067,cream)
    tex_rect(x,-.118,1.266,w,.896,1422,367,1560,463)
for i in range(7):
    x = 3.18+i*.22
    wire((x,-.12,2.22),(x,-.207,1.87),.021,.007)
    disc('Bola mainan',x,-.217,1.81+.105*sin(i),.133,.147,('bd5941','d1ae3e','656e9b')[i%3],8)
box('Seng atas',3.25,1.103,2.799,6.756,2.139,.668,'656563')
grille(3.256,.014,2.817,6.749,.593,1,8,'808381',.021)
awning(3.24,-.19,2.576,6.889,1.603,.347,'94928d',64)
for x,w,uv in [(1.095,2.241,[(1120,69),(1303,70),(1321,137),(1124,128)]),
               (3.498,2.523,[(1321,69),(1554,64),(1564,139),(1327,137)]),
               (5.782,2.051,[(1563,58),(1737,54),(1747,114),(1572,124)])]:
    decal(x,-.913,1.969,w,.682,uv,.049,14)

box('Gudang',-2.487,3.645,1.92,4.961,6.51,4.219,'787369')
for x in (-4.936,-2.116,-.057):
    box('Kolom gudang',x,.352,1.933,.201,.286,4.385,'847d73')
for x,w in ((-3.551,2.619),(-1.07,1.879)):
    tex_rect(x,.237,3.47,w,.976,1205,367,1397,411)
    tex_rect(x,.246,2.336,w,1.184,1075,371,1168,483)
    box('Pintu',x,.32,1.006,w,.143,1.746,'3e3736')
    grille(x,.209,1.05,w-.043,1.701,19,2,'6f6b65',.049)
box('Beton ambang',-3.54,.192,.54,2.63,.273,1.111,'857b6d')
for i in range(5):
    tube('Besi tulangan',(-4.96+i*1.18,.61,3.92),(-4.96+i*1.18,.61,4.422),.024,rust,5)

# Alley behind the kiosk, low roofs and the receding decorative frontage.
section('07 | Gang samping dan rumah',origin=(7.71,19.58,0),angle=-pi/2)
box('Gang',0,3.76,-.132,4.31,15.464,.21,'746f62')
box('Dinding gang',0,7.88,1.23,4.31,.15,3.01,cement)
for sign in (1,-1):
    for i in range(7):
        tube('Pot',(sign*1.722,i*1.271-.644,.01),(sign*1.722,i*1.271-.644,.314),.127,'68513e',8,r2=.19)
        foliage(sign*1.722,i*1.271-.644,.493,.26,.2,12)
for i,(side,m,w,d,h,c) in enumerate([
    (1,25.414,7.554,6.65,3.53,'cec4af'),(1,32.66,6.96,6.19,2.96,'b3947b'),
    (-1,25.616,8.32,6.66,4.25,'b88175'),(-1,33.507,7.46,6.18,3.43,'bab09a')]):
    section('08 | Lanjutan %s'%i,origin=(side*d,m,0),angle=-side*pi/2)
    box('Rumah',0,3.381,h/2-.22,w,6.83,h+.42,c)
    box('Plint',0,-.059,.339,w,.083,.687,'847d75')
    box('Daun pintu',-.401,-.117,1.137,1.446,.086,2.299,'524038')
    for j in (-1,1):
        box('Jendela',j*2.185,-.123,1.357,1.436,.084,1.326,'323d40')
        grille(j*2.185,-.195,1.359,1.433,1.365,3,2,silver,.039)
    for j in (-1,1):
        awning(0,3.34+1.928*j,h+.697,w+.46,3.873,-j*1.45,['904533','945444','a6654a','984d35'][i])
    for j in range(2):
        box('Tiang kanopi',(w/2-.32)*(j*2-1),-1.022,1.301,.089,.084,2.603,steel)
    awning(0,-.572,2.694,w,1.448,.238,'625b52')
    box('Teras',0,.106,-.16,w,3.232,.419,cement)

section('09 | Talud dan utilitas')
# Convex mirror and its angled support at the hairpin.
tube('Tiang cermin',(3.987,2.328,-.22),(3.987,2.328,2.432),.037,black,8)
tube('Lengan cermin',(3.987,2.328,2.275),(3.71,2.35,2.35),.033,steel,8)
disc('Cermin merah',3.716,2.341,2.343,.36,.36,'a1372d')
disc('Cermin simpang',3.716,2.328,2.343,.328,.329,'9da7a9')
for x,y,h in [(-4.39,-.37,6.686),(-5,6.102,7.583),(-4.921,11.953,7.083),(-5.164,21.526,6.682),
              (-6.02,34.702,6.681),(4.724,6.165,6.673),(5.223,13.224,6.455),(5.643,28.081,6.736)]:
    tube('Tiang PLN',(x,y,-.226),(x,y,h),.074,'3b3432',9,r2=.052)
    box('Konsol',x,y,h-.18,.813,.063,.057,steel)
    for j in (-1,0,1):
        tube('Isolator',(x+j*.283,y,h-.19),(x+j*.283,y,h-.042),.048,'665349',6)
    for j in range(3):
        tube('Pita',(x,y,1.15+j*.063),(x,y,1.207+j*.063),.077,[cream,rust,cream][j],8)
for a,b,n in [((-4.39,-.37,6.686),(-5,6.102,7.583),6),
              ((-5,6.102,7.583),(-4.921,11.953,7.083),8),
              ((-4.921,11.953,7.083),(-5.164,21.526,6.682),15),
              ((-5.164,21.526,6.682),(-6.02,34.702,6.681),9),
              ((4.724,6.165,6.673),(5.223,13.224,6.455),6),
              ((5.223,13.224,6.455),(5.643,28.081,6.736),6),
              ((4.724,6.165,6.673),(-4.39,-.37,6.686),5),
              ((5.223,13.224,6.455),(-5,6.102,7.583),4),
              ((5.643,28.081,6.736),(-4.921,11.953,7.083),4)]:
    for j in range(n):
        # Land the three high lines on the insulators, bind the telecom
        # bundle directly to each post, and vary only the span sag.
        offset = (j-1)*.283 if j<3 else rng.uniform(-.036,.036)
        lift = -.08 if j<3 else -1.623+rng.uniform(-.13,.46)
        wire((a[0]+offset,a[1],a[2]+lift),(b[0]+offset,b[1],b[2]+lift),
             rng.uniform(.093,.55),.012 if j%4 else .021,black,6)
# Concrete setbacks, divided into short sections to follow the road grade.
for side in (-1,1):
    for i in range(19):
        m = 2*i+.95
        edge = 3.1+1.1*min(1,max(0,(m-8)/24))**2*(3-2*min(1,max(0,(m-8)/24)))
        box('Bahu jalan',side*(edge+4.55),m,-.183,6.617,2.002,.349,
            ['989186','999289','a39a8c','989387'][i%4])
# Photo-mapped prints share one draw call. No street-view screenshots on walls.
section('10 | Cetak spanduk')
art = part('Sekeloa-Print',prints,faces,'ffffff','Print')
mat = art.active_material
node = mat.node_tree.nodes.new('ShaderNodeTexImage')
node.image = bpy.data.images.load(str(du.ROOT/'scripts/du-signs/Sekeloa-MM.jpg'))
node.image.pack()
mat.node_tree.links.new(node.outputs['Color'],mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
layer = art.data.uv_layers.new(name='UVMap')
for loop in art.data.loops:
    layer.data[loop.index].uv = mapping[loop.vertex_index]
du.textured.append(art)

# Keep the road visible in the editable scene. The game supplies its own
# continuous street and terrain, so leave these surfaces out of the GLB.
section('11 | Jalan • pratinjau Blender')
preview = len(du.parts)
box('Aspal', 0,21,-.28,10.84,48,.29,'514f4d')
box('Aspal simpang', 0,-3.52,-.282,29,10.82,.288,'514f4d')
box('Lahan', 0,18,-.445,34,54,.20,'766b59')
def shoulder(m):
    t = min(1, max(0, (m-8)/24))
    return 3.1+1.1*t*t*(3-2*t)


for side in (-1, 1):
    for i in range(19):
        m = 2*i+.95
        verts = [pos(side*(shoulder(y)+v), y, z)
                 for z in (-.2,-.012)
                 for v,y in ((0,m-1),(1.46,m-1),(1.46,m+1),(0,m+1))]
        part('Semen pejalan kaki',verts,du.CUBE if side>0 else [f[::-1] for f in du.CUBE],
             ('938b83','8b857f','9b958d')[i%3])
# Beyond this block the live road and buildings come from the city map.
# Give the camera the same receding roof line when previewing in Blender.
box('Aspal lanjutan',0,54,-.28,11,18,.29,'514f4d')
for i in range(12):
    side = 1 if i%2 else -1
    x, y = side*9.3, 40.9+6.7*(i//2)
    height = [3.2,4.1,5.6,3.5,6.5][i%5]
    box('Hunian',x,y,height*.5-.23,7.75,6.7,height+.25,['ad9887','d4c9b5','ebe5d3'][i%3])
    box('List genteng',x,y,height,8.28,6.96,.27,'85412e')
    for j in (-1, 1):
        box('Kusen',x-side*3.887,y+j*1.942,height*.45,.091,1.46,1.58,'3d3b38')
for i in range(5):
    height = [4,7,4.8,6.3,5.7][i]
    x = 6.2*(i-2)+.8
    box('Hunian simpang',x,65.82,height/2-.1,6.17,6,height+.2,['b29d86','d0bba4','e0d4bf'][i%3])
    for j in (-1,1):
        awning(x,65.82+1.56*j,height+.63,6.49,3.246,-j*1.25,'914d36')
        box('Jendela',x+j*1.63,62.78,2.132,1.45,.092,1.573,'3e4043')
del du.parts[preview:]
du.export('Sekeloa-MM','Sekeloa',(.31,1.66,2.41),(-.13,17.5,1.95),22,15.75)
