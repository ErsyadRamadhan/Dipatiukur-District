"""Model Juanda from the shoe shop to the north side of Jl. Hasanudin.

    blender -b -t 4 --python-exit-code 1 -P scripts/build-dago-borromeus.py

Use gltfpack 1.3 with -kn -km -noq -c -ce ext on the exported GLB for deployment.
The uncompressed file is also directly usable by the game.
"""
from math import cos, sin, pi, tau, ceil
from pathlib import Path
import json
import sys

sys.path.insert(0,str(Path(__file__).parent))
from du_blender import parts
from dago_kit import (ROOT, A, B, C, D, F, G, H, K, L, M, N, R, S, T, W, block, box, disc,
                      export, graphic, label, lantern, leaves, letters, panel, part, plant,
                      pos, roof, row, shade, solid, tree, tube)
from borromeus_street import (bake_ao, ball, bed, bench, bikes, building, cable, cone, court,
                              dark_glass, inset_kerb, local_plan, palm, parked, parking, pillar, plot,
                              poster, scooter, signal, strip, terrace, tiled_gable, walk, wall)

TILE = 'a9573f'
SLATE = '564640'
STEEL = '777b7a'
IVORY = 'f5f1e7'


def riels():
    # Continue the striped parapet of the existing kiosk with the ice-cream cart.
    plot('riels-coffee',777,795,"Riel's Coffee",780.9)
    building('riels',785.82,4.32,17.56,17,6.98,'41474a')
    box('Lantai atas',784.65,5.04,5.55,15.3,1.49,3.86,'3b3d3f')
    for z in [4.2,5.5,6.8]:
        block(784.64,4.271,z,15.3,.12,.66,IVORY)
    block(793.44,4.1,3.73,2.19,.58,7.48,'e1ddd0')
    for x in [778.04,792.98]:
        block(x,3.843,1.78,1.83,1,3.68,IVORY)
        solid(x,3.843,1.83,1)
    dark_glass(785.53,4.27,1.65,13.16,3.19,11,'5b4c42')
    for x in row(783.37,4.23,34):
        block(x,4.11,1.65,.071,.096,2.8,'654234')
    block(783.37,3.89,.61,4.31,.45,1.09,'78533c')
    block(783.37,3.83,1.19,4.46,.69,.11,'482f25')
    solid(783.37,3.87,4.4,.57)
    # Shallow overlapping shed roofs, fascia, rafters and projecting nameplate.
    graphic('Bidang miring',2.76,[(777,3.32),(777,3.65),(782.38,4.55),(782.38,3.32)],H)
    graphic('Bidang miring',2.715,[(781.91,3.32),(781.91,4.68),(793.96,3.65),(793.96,3.32)],W)
    for a,b,z1,z2 in [(777,782.38,3.65,4.55),(781.9,793.96,4.68,3.65)]:
        tube('Lisplang',(a,2.686,z1),(b,2.686,z2),.071,'b7b2a5',4)
        part('Seng',[pos(*p) for p in [(a,2.68,z1),(b,2.68,z2),(b,5,z2),(a,5,z1)]],[(0,1,2,3)],S)
    block(785.56,2.93,3.388,16.63,3.15,.111,'d3cfc0')
    block(785.56,1.363,3.414,16.655,.125,.153,'faf4e3')
    for x in row(785.56,16,9):
        block(x,2.79,3.278,.063,2.96,.119,'666459')
    for x in [780.48,788.75,793.34]:
        block(x,1.61,1.648,.078,.083,3.29,STEEL)
        tube('Siku',(x,1.6,2.32),(x,.97,3.28),.036,STEEL,5)
        solid(x,1.61,.1,.1)
    box('Nama kedai',782.18,1.328,3.821,5.31,.119,.94,'1c2124')
    for z in [3.385,4.254]:
        block(782.18,1.251,z,5.28,.027,.022,'bbae8f')
    disc('Segel',780.1,1.243,3.81,.375,.375,'dad2b8')
    disc('Segel',780.1,1.231,3.81,.345,.345,'232729')
    label('R',780.1,1.21,3.81,.441,.451,W,'times.ttf')
    label("RIEL’S",782.044,1.23,3.836,2.912,.618,W,'timesbd.ttf')
    label('COFFEE',784.097,1.23,3.67,1.186,.223)
    box('Bak lidah mertua',787.38,1.295,.31,12.09,.754,.62,W)
    block(787.38,1.291,.615,11.9,.618,.064,'493a2d')
    solid(787.38,1.295,12.09,.754)
    for i,x in enumerate(row(787.38,11.66,23)):
        plant(x,1.29,.82+.17*cos(i),.63,False)
    for x in [780.72,789.52,793.02]:
        tube('Gantung',(x,2.52,3.24),(x,2.52,2.9),.014,K,4)
        tube('Lampion',(x,2.52,2.683),(x,2.52,2.91),.224,'d8ae64',9,r2=.064)
    parked(778.84,1.036,'232b3b',pi/2,3.99)
    bed(783.77,10.1)
    shade(786.25,10.85)
    lantern(781.88)
    terrace(791.55,-1.88)
    cable(777.18,795.266,-.16,6.435)


def daisy(x,y,z,r):
    for i in range(11):
        a=tau*i/11
        def p(t,u):
            return (x+r*(t*cos(a)-u*sin(a)),z+r*(t*sin(a)+u*cos(a)))
        graphic('Kelopak',y,[p(.43,0),p(.56,-.128),p(.796,-.126),p(1,.012),
                             p(.819,.112),p(.579,.11)],'eeb83b' if i%2 else 'ffc746')
    disc('Bunga',x,y-.02,z,.434*r,.434*r,'c84538')
    disc('Inti',x,y-.034,z,.266*r,.266*r,'f7b736')


def blossom():
    plot('blossom',795,829,'Blossom',823.65,35)
    building('blossom',812.4,12.85,32.13,18.92,5.12,'725d51')
    # Roof rises gently to a short ridge on the left, then drops towards SANS.
    profile=[(796.32,9.93),(804.83,10.03),(828.52,5.219)]
    graphic('Gevel',12.37,[(796.32,4.41),(828.52,4.41)]+profile[::-1],'474749')
    for (a,z),(b,h) in zip(profile,profile[1:]):
        tube('Puncak',(a,12.306,z),(b,12.306,h),.079,C,4)
        part('Atap',[pos(*p) for p in [(a,12.36,z),(b,12.36,h),(b,31.9,h),(a,31.9,z)]],[(0,1,2,3)],'616263')
        for x in row((a+b)/2,b-a,ceil((b-a)/.448)):
            top=z+(h-z)*(x-a)/(b-a)
            bottom=4.46 if x>801 else .18
            block(x,12.261,(top+bottom)/2,.049,.164,top-bottom,'d4d2ca')
    panel('Dinding kiri',798.61,12.36,2.233,4.64,4.442,'414044')
    for x,h in [(796.34,9.91),(828.47,5.21)]:
        block(x,22.13,h/2,.21,18.94,h,'787571')
    block(812.4,12.182,4.466,32.24,.213,.127,C)
    label('bloss',802.08,12.082,6.863,6.18,1.344,W,'FRAHV.TTF')
    daisy(806.09,12.053,6.64,1.314)
    label('m',807.845,12.082,6.701,1.96,1.008,W,'FRAHV.TTF')
    daisy(819.09,12.054,5.844,1.22)
    # Thin stacked stones stop at the recessed display frames.
    for j in range(22):
        for i,u in enumerate(row(808.847,15.34,23)):
            u+=.284*(j%2)
            panel('Batu alam',u,12.798,.151+j*.191,.65,.171,
                  ('a08677','968471','c0ab91','c9b597','887265')[(i*9+j*j+int(u*33))%5])
    for i,x in enumerate([803.34,806.96,810.58,814.2]):
        poster(x,12.626,2.221,1.653,2.905,i)
    block(798.56,12.13,2.6,3.32,.167,3.25,'c93730')
    label('ALL ITEM',798.57,12.027,3.566,2.595,.464)
    label('20',798.322,12.027,2.315,2.362,1.45,W,'FRAHV.TTF')
    label('%',799.77,12.027,1.937,.522,.43)
    dark_glass(822.46,12.78,2.09,11.72,4.107,9)
    block(822.38,11.971,4.015,12.39,1.785,.609,IVORY)
    for x in [816.67,822.441,828.05]:
        box('Kolom',x,11.994,1.873,.422,1.687,3.78,IVORY)
        solid(x,11.995,.418,1.687)
    box('Bakmi',825.33,11.034,3.774,4.613,.158,1.13,W)
    label('SANS',825.34,10.94,3.983,2.713,.43,'384736','georgiai.ttf')
    label('BAKMI & COFFEE',825.34,10.94,3.503,3.72,.23,'ab4235')
    for x in [823.47,827.19]:
        plant(x,10.872,1.126)
    for x in [803.36,807.3,811.16,814.645]:
        plant(x,12.033,1.072)
    parking(808.85,9.13,5,2.94)
    parking(824.053,8.34,2,2.93)
    parking(810.17,2.37,5,2.92,4.25)
    bikes(798.44,10.713,5)
    cone(801.12,10.62)
    building('blossom-pos',796.39,1.25,2.617,2.7,2.73,W)
    dark_glass(796.4,1.207,1.596,2.27,1.226,3,'626668')
    block(796.41,1.984,2.67,3.41,3.19,.31,'c9c8b8')
    panel('BS',796.42,.353,2.654,3.433,.621,'e4e1d4')
    label('BS',795.516,.325,2.647,.681,.412,'318395')
    label('BLOSSOM',796.984,.325,2.662,1.867,.216,'43818e')
    for x in row(796.97,3.63,17):
        block(x,.131,.603,.04,.055,1.211,D)
    for h in [.113,1.15]:
        block(796.98,.131,h,3.7,.113,.078,K)
    solid(796.98,.13,3.7,.1)
    bed(810.61,16.47)
    shade(805.1,13.16)
    shade(815.418,12.46)
    lantern(812.247)
    terrace(820.56,-1.94)
    ball(798.822)
    cable(795.266,828.738,-.162,6.435)

def panin():
    plot('panin-dago',829,842,'PaninBank Dago',833.37,31)
    building('panin-dago',835.53,8.91,12.33,15.3,4.19,'eeede5',TILE)
    roof(835.58,17.7,4.16,12.77,12.91,3.25,'935943')
    dark_glass(833.109,8.846,1.702,7.121,3.26,5,'cbcbc6')
    for x in [829.845,833.63,836.452]:
        block(x,8.41,1.812,.29,1.13,3.61,'eeeae2')
    for x in [837.48,838.609,839.733,840.86]:
        dark_glass(x,8.817,1.59,.654,2.56,1,'b8b7b3')
    block(835.54,8.264,3.933,12.82,1.52,1.273,'f5f4ee')
    block(833.315,7.88,3.275,7.814,2.174,.107,'90ada2')
    block(833.315,6.796,3.247,7.851,.113,.13,'bfc6bd')
    block(839.777,7.985,4.794,3.7,1.549,1.286,W)
    for x in row(838.374,1.286,2):
        block(x,7.502,4.621,.12,.24,2.809,S)
    for z in row(4.74,2.62,7):
        block(838.32,7.268,z,1.62,.439,.113,STEEL)
    # Free-standing letters along the parapet.
    for x in [831.98,835.5]:
        block(x,7.679,4.97,.072,.088,.861,D)
    block(833.642,7.657,4.709,5.71,.081,.065,D)
    letters('Panin',832.232,7.58,5.049,2.71,.768,'c42a36','arialbd.ttf',.068)
    letters('Bank',834.999,7.58,5.049,2.731,.768,'215691','arialbd.ttf',.068)
    for x in [829.24,841.82]:
        block(x,4.375,.37,.204,8.7,.77,W)
        for y in row(4.4,8.58,32):
            block(x,y,1.091,.06,.037,.83,H)
        block(x,4.4,1.477,.08,8.51,.062,H)
        solid(x,4.375,.23,8.72)
    box('Nomor',829.314,.173,1.04,.585,.411,2.075,'e9e6d9')
    label('110',829.314,-.047,1.679,.49,.235,D)
    block(829.82,.786,2.742,.164,.164,5.47,H)
    solid(829.82,.786,.206,.206)
    for h,col in [(4.154,R),(5.292,B)]:
        block(829.819,.776,h,1.476,.337,.368,col)
    block(829.819,.776,4.724,1.476,.337,.791,W)
    label('ATM',829.82,.591,4.883,.914,.308,B)
    label('PaninBank',829.82,.591,4.515,1.214,.239,R)
    parking(838.653,5.641,2)
    parked(838.69,6.628,'edece8',pi/2,4.65)
    bikes(831.14,7.28,3)
    building('panin-satpam',840.041,1.041,2.685,2.238,2.467,'c4c3bf')
    block(840.04,1.969,2.528,3.228,2.812,.145,K)
    dark_glass(840.04,.98,1.613,2.36,1.264,3,W)
    shade(838.93,10.18)
    bed(838.871,5.751)
    ball(830.232)
    cable(828.738,841.765,-.162,6.435)


def block71():
    plot('block71',842,864,'BLOCK71 Innovation Factory',851.61,31)
    building('block71',853.1,10.22,21.5,17.53,4.991,'7b7770')
    for x,w in [(845.407,5.916),(860.38,6.805)]:
        dark_glass(x,10.154,1.726,w,3.275,5,'353335')
        block(x,9.406,3.242,w+.059,1.62,.177,'413e39')
        for i,u in enumerate(row(x,w,5)):
            box('Beton',u,9.831,4.229,w/5-.024,.798,1.622,('85817b','949187','8d8981')[i%3])
        for s in [-1,1]:
            block(x+s*(w/2-.154),9.223,1.557,.183,.2,3.21,'353336')
    # Projecting charcoal box, with solid fins and a full-height slit sign.
    box('Atrium',853.081,10.21,5.235,8.568,3.163,4.126,'27272a')
    for u in row(853.081,8.518,58):
        block(u,8.596,5.243,.028,.079,4.069,'3f4040')
    label('INNOVATION',854.809,8.502,4.765,4.36,.531,'f1f0ed','arialbd.ttf')
    label('FACTORY',855.879,8.502,4.122,2.212,.394,'e8e3dc','calibril.ttf')
    for r,c in [(.208,'5f6269'),(.152,C),(.109,D),(.071,S)]:
        disc('Target',854.077,8.493-r*.01,4.76,r,r,c)
    block(854.088,9.784,1.666,6.41,.749,3.286,'f1eee7')
    dark_glass(852.576,9.32,1.634,3.191,3.045,4,'272527')
    for x in [852.489,852.672]:
        block(x,9.19,1.241,.031,.061,.492,'b7a477')
    for j in range(2):
        block(852.542,8.71+j*.31,.054+j*.094,3.55,.364,.14,STEEL)
    solid(854.088,9.757,6.536,.913)
    box('Blok',849.587,9.011,4.143,3.016,2.49,8.279,'232327')
    panel('Putih',849.587,7.748,4.141,2.221,7.421,'d7d9d7')
    solid(849.587,9.011,3.016,2.49)
    # Rotate the outlined type in the fascia plane, reading from the ground up.
    letters('BLOCK71',849.587,7.715,4.141,7.48,1.99,'242428','ARIALNB.TTF',resolution=4)
    obj=parts[-1][0]
    center=pos(849.587,7.715,4.141)
    for vert in obj.data.vertices:
        p=vert.co+obj.location-center
        p.x,p.z=-p.z,p.x
        vert.co=p+center-obj.location
    obj.data.update()
    for x in [848.267,849.03,850.21]:
        plant(x,7.459,.923)
    parking(853,4.369,8,2.656)
    bikes(845.485,6.744,6)
    parked(854.325,4.614,'b7bfca',0,4.17)
    parked(856.988,4.614,'2f3031',0,4.812)
    parked(862.247,4.614,'9c9e9d',0,4.314)
    for x,y in [(842.971,.44),(848.082,.628),(850.827,3.454),(853.013,3.493)]:
        cone(x,y)
    shade(842.71,12.871)
    terrace(853.74,-1.891)
    lantern(861.841)
    ball(854.994)
    cable(841.765,863.841,-.16,6.435)


def pizza_sign(x,y,z,s):
    pts=[(-.94,.662),(.912,.662),(.923,.512),(.062,-.754),(-.114,-.763),(-.992,.411)]
    graphic('Segitiga',y,[(x+u*s,z+v*s) for u,v in pts],'c02b29')
    letters('Richeese',x-.031*s,y-.021,z+.253*s,1.442*s,.35*s,W,'georgiaz.ttf',resolution=3)
    letters('Pizza',x+.012*s,y-.024,z-.061*s,.85*s,.308*s,A,'georgiaz.ttf',resolution=3)


def kiosk(x,y,z,s):
    box('Papan Circle K',x,y,z,1.256*s,.24,1.256*s,'b62530')
    disc('Lingkaran',x,y-.14,z,.468*s,.468*s,W)
    label('K',x,y-.153,z,.598*s,.73*s,'c6272f','FRAHV.TTF')


def richeese():
    plot('richeese-pizza',864,874.72,'Richeese Pizza',868.51)
    building('richeese-pizza',869.51,7.286,10.357,19.884,13.48,'676564')
    for j in range(3):
        dark_glass(869.524,7.216,7.284+j*2.46,10.27,2.441,5,'586262')
        block(869.52,7.062,6.082+j*2.462,10.36,.35,.127,'55585a')
        for y in row(14.9,15,6):
            block(864.269,y,7.275+j*2.459,.125,2.476,2.368,'476063')
    block(869.541,7.262,13.523,10.514,.65,.224,'888f8d')
    dark_glass(869.556,7.21,1.776,10.056,3.42,7,'382e2c')
    for j in range(18):
        block(869.522,6.875,3.51+.138*j,10.327,1.187,.126,'503d37' if j%3 else '453431')
    for x in [865.008,869.25,873.697]:
        block(x,6.445,1.726,.164,.2,3.45,'352c29')
        solid(x,6.445,.17,.2)
    pizza_sign(865.703,6.249,4.736,1.272)
    for i,x in enumerate(row(869.22,4.51,6)):
        disc('Piring',x,6.237,4.918,.303,.303,'efe3ce',15)
        disc('Pizza',x,6.222,4.918,.254,.254,'d39851',13)
        for j in range(5):
            a=j*tau/5+i
            disc('Taburan',x+.14*cos(a),6.209,4.918+.14*sin(a),.064,.059,'a04025' if j%2 else '8b8138',6)
    label('Richeese Pizza',869.141,6.226,4.261,4.223,.382,'f7ce7f','georgiaz.ttf')
    for x in [864.496,864.897]:
        tube('Tiang',(x,.492,0),(x,.492,9.231),.081,D,8)
        solid(x,.492,.171,.171)
    tube('Reklame',(864.697,.324,9.256),(864.697,.646,9.256),1.39,'aa2a30',28)
    disc('Layar',864.697,.31,9.256,1.3,1.3,W,32)
    pizza_sign(864.697,.299,9.224,1.064)
    for i,x in enumerate([872.165,874.001]):
        palm(x,1.518,5.03+.962*i)
        plant(x,1.518,.921,0,False)
        solid(x,1.518,.382,.382)
    bench(872.82)
    cable(863.841,886.107,-.16,6.435)


def circle():
    plot('circle-k-borromeus',874.72,886,'Circle K Borromeus',884.863)
    building('circle-k-borromeus',880.299,8.811,11.079,18.11,13.48,'747473')
    dark_glass(880.352,8.681,4.899,5.955,9.551,6,'677070')
    for z in [3.582,6.419]:
        block(880.252,7.99,z,6.66,1.328,.132,'718886')
    # The squared opening is genuinely recessed, including the tiled soffit.
    for x,z,w,h in [(876.02,6.722,2.62,13.542),(884.49,8.475,2.932,10.04),(880.183,11.49,5.746,4.009)]:
        block(x,7.459,z,w,2.67,h,'929999')
        m,n=round(w/.723),round(h/.81)
        for i,u in enumerate(row(x,w,m)):
            for j,v in enumerate(row(z,h,n)):
                panel('Panel opal',u,6.101,v,w/m-.046,h/n-.037,
                      ('bfc9c8','c8d0d1','ced4d3','bec7c7')[(i+2*j)%4])
    for x in [877.35,883.014]:
        block(x,7.525,4.706,.126,2.82,9.411,'acb6b5')
        for z in row(4.65,9.3,11):
            block(x,7.531,z,.154,2.753,.033,'555d60')
        solid(x,7.525,.16,2.82)
    solid(876.02,7.459,2.62,2.67)
    block(884.513,6.59,3.069,2.904,1.013,.714,'c2212f')
    label('CIRCLE',884.075,6.067,3.075,1.605,.27)
    kiosk(885.334,6.072,3.073,.481)
    dark_glass(884.54,7.326,1.368,2.61,2.615,3,W)
    solid(884.54,7.72,2.61,.81)
    for z,c in [(2.67,'e4572a'),(2.583,'e8a345')]:
        block(884.49,6.09,z,2.91,.213,.066,c)
    block(885.67,.38,2.732,.166,.146,5.46,'d2d4d6')
    solid(885.67,.38,.2,.2)
    kiosk(885.67,.188,5.165,1.174)
    for h,c in [(4.329,'e4562d'),(4.157,'eea136')]:
        block(885.67,.164,h,1.48,.172,.159,c)
    parked(879.021,4.562,'282b2c',pi,4.68)
    bikes(885.118,4.658,2)
    bed(877.508,5.46)
    shade(875.228,11.79)
    lantern(879.687)
    terrace(881.721,-2.128)
    ball(884.685)

def donatello():
    plot('donatello',886,908.48,'Donatello Dago',896.35,30,False)
    walk(886,908.48)
    court(886,906.85,30)
    x=896.39
    building('donatello',x,9.52,19.132,14.331,4.064,'eae2d1',TILE)
    roof(x,16.479,4.231,19.961,15.693,3.93,TILE)
    # The pediment overlaps the hip roof, leaving a small diamond attic vent.
    block(x,9.11,3.093,7.051,1.36,2.543,IVORY)
    tiled_gable(x,8.382,4.157,7.123,4.877,2.519,'f6ecdb',TILE)
    block(x,8.334,5.477,.506,.066,.706,'584f48')
    for s in [-1,1]:
        tube('Kisi',(x-s*.22,8.288,5.19),(x+s*.22,8.288,5.766),.025,C,4)
    block(x,8.32,4.162,5.121,.113,1.055,'f3ebdc')
    label('House of',x+.111,8.227,4.461,1.344,.176,'625b52','georgiai.ttf')
    letters('donatello',x,8.215,4.117,3.412,.422,'655e53','calibri.ttf',.021)
    disc('Monogram',x-1.48,8.173,4.114,.451,.449,'c7612e',22)
    disc('Monogram',x-1.48,8.153,4.114,.334,.329,IVORY)
    label('d',x-1.466,8.136,4.194,.464,.644,'c7612e')
    block(x+.312,8.227,3.781,2.32,.058,.217,'453d36')
    label('LOVE YOUR FEET',x+.31,8.182,3.782,2.124,.154)
    for i in range(3):
        block(x,7.749+.402*i,.081+.126*i,7.109,.828,.146,'8a7765')
    block(x,8.741,.363,7.82,1.7,.121,'977963')
    for u in [x-2.183,x,x+2.183]:
        dark_glass(u,9.425,1.53,1.905,2.356,2,'402f29')
        for s in [-1,1]:
            block(u+s*.131,9.289,1.539,.044,.068,.581,'bb8d54')
        block(u,8.371,3.288,1.474,.198,.644,'5b5149')
        panel('Bovenlicht',u,8.257,3.288,1.232,.492,'322e29')
    block(x,8.14,2.833,7.636,.965,.129,IVORY)
    for i,u in enumerate(row(x,8.654,4)):
        col='754632' if i in [0,3] else IVORY
        for z,w,h,c in [(1.546,.336,2.595,col),(2.715,.483,.179,W),(.454,.421,.651,'6f4b36')]:
            block(u,8.163,z,w,w,h,c)
        solid(u,8.163,.412,.412)
    for s in [-1,1]:
        v=x+6.552*s
        for i,u in enumerate(row(v,5.799,3)):
            poster(u,9.414,1.48,1.16,2.182,i+(1 if s>0 else 0))
            block(u-.797,9.283,1.538,.209,.435,2.707,W)
        block(v,9.001,2.832,5.972,1.535,.165,IVORY)
        block(v,9.076,2.994,6.107,1.638,.158,SLATE)
        block(v,9.42,3.471,1.33,.21,.528,'595046')
        block(v,8.283,.286,5.812,.641,.541,'884f36')
        solid(v,8.283,5.812,.641)
        for u in row(v,5.669,9):
            plant(u,8.286,.575,.54,False)
        plant(x+s*3.86,7.574,1.328)
        block(v+.269*s,.436,.243,6.321,.724,.449,'704331')
        block(v+.269*s,.436,.495,6.387,.77,.073,IVORY)
        solid(v+.269*s,.436,6.321,.724)
        for i,u in enumerate(row(v+.269*s,5.851,5)):
            h=1.317 if i in [0,4] else .743
            plant(u,.436,h,.517)
            leaves(u,.436,.576+h*.85,.474*h,.382*h)
    parking(896.431,4.54,5,2.751,4.831)
    bikes(905.261,5.639,3)
    bed(888.323,3.556)
    shade(889.223,12.671)
    bed(903.791,5.834)
    shade(903.637,11.872)
    lantern(901.806)
    cable(886.107,906.976,-.16,6.435)
    cable(906.976,922.265,-.16,6.435)



def ward(key,x,y,w,d,n,tiled=False):
    """Arcaded wards flank the entrance. Panelled towers rise behind them."""
    height=4.1+3.35*(n-1)
    building('borromeus-'+key,x,y,w,d,height,'f2efe5' if tiled else 'e7e7e4',SLATE if tiled else None)
    bays=max(3,round((w-2.16)/3.84))
    cols=row(x,w-2.16,bays)
    # Both inner courtyard walls are visible from the street.
    sides=row(y+d/2,d-1.6,round((d-1.6)/4.13))
    for j in range(n):
        base=0 if not j else .75+j*3.35
        z=base+(1.962 if not j else 1.664)
        top=4.1+j*3.35
        for i,u in enumerate(cols):
            wide=tiled or (i+j)%4==0
            win=2.224 if wide else 1.414
            block(u,y-.048,z,win+.2,.116,1.786,'cbc9c1')
            panel('Kusen',u,y-.113,z,win,1.607,'383b3d')
            panel('Kaca',u,y-.12,z,win-.112,1.493,'566467' if (i+j)%3 else '697a80','Satin')
            panel('Krepyak',u,y-.132,z+.44,win,.058,'353b3a')
            if wide:
                block(u,y-.14,z,.064,.08,1.578,'3c4243')
            if i<bays-1:
                panel('Ventilasi',u+1.685,y-.04,z+.586,.487,.355,'5d6062')
        for s in [-1,1]:
            edge=x+s*w/2
            for i,v in enumerate(sides):
                block(edge+s*.048,v,z,.117,2.33,1.531,'454746')
                block(edge+s*.126,v,z-.026,.069,2.17,1.349,
                      '697774' if (j+i)%3 else '596261')
                block(edge+s*.158,v,z,.048,.054,1.477,D)
            block(edge+s*.18,y+d/2,top-.136,.806 if tiled else .62,d+.508,.318,
                  IVORY if tiled else '8fa1ab')
        if tiled:
            # Continuous shallow roof skirts cap the portico and each balcony.
            block(x,y-.723,top-.181,w+1.3,1.884,.253,IVORY)
            box('Tritisan',x,y-.67,top+.116,w+1.268,.109,.431,SLATE,lean=(0,1.867))
            for s in [-1,1]:
                block(x+s*(w/2+.566),y+d/2,top-.255,1.693,d+2.786,.24,IVORY)
                box('Tritisan',x+s*(w/2+.655),y+d/2,top+.048,.072,d+2.822,.446,
                    SLATE,lean=(-s*1.686,0))
            for u in row(x,w+1,6):
                block(u,y-.846,base+1.575,.29,.286,3.501,IVORY)
            if j>0:
                block(x,y-1.22,base+.594,w+.119,.084,.611,'c3c3b6')
                block(x,y-1.22,base+.913,w+.168,.132,.072,'665144')
                for s in [-1,1]:
                    block(x+s*(w/2+1.09),y+d/2,base+.673,.095,d-.175,.713,'c7c5b7')
                    block(x+s*(w/2+1.09),y+d/2,base+1.05,.127,d,.086,'655443')
        else:
            block(x,y-.181,top-.139,w+.622,.684,.296,'8d9fae')
            block(x,y-.242,top-.332,w+.479,.422,.093,'657177')
            for u in row(x,w,round(w/2.4)):
                panel('Nat',u,y-.014,z,.021,3.361,'a3a8a9')
    for s in [-1,1]:
        u=x+s*(w/2-.3)
        block(u,y-.19,height/2,.723,.566,height+.06,IVORY)
    if tiled:
        roof(x,y+d/2,height+.47,w+3.47,d+3.156,3.64,SLATE)
        for u in row(x,w-1.69,4):
            block(u,y+.282,height+.925,2.419,1.27,1.071,W)
            dark_glass(u,y-.38,height+1.031,1.218,.97,2,STEEL)
            tiled_gable(u,y-.429,height+1.466,2.622,2.669,.94,IVORY,SLATE)
    else:
        block(x,y+d/2,height+.266,w+.416,d+.416,.484,'e3e4df')
        block(x,y+d/2,height+.568,w-.41,d-.357,.16,'828383')
        block(x,y+d/2,height+1.031,w*.314,d*.355,1.66,C)
        for u in row(x,w-.87,6):
            block(u,y+d-.19,height+.94,.103,.11,1.429,STEEL)
        block(x,y+d-.19,height+1.62,w,.111,.11,STEEL)
    return height


def gate_sign(x,label_text):
    box('Petunjuk',x,.036,1.91,.575,.274,3.84,'c82e32')
    panel('Panah',x,-.117,3.348,.539,.49,W)
    graphic('Arah',-.136,[(x-.22,3.355),(x-.047,3.512),(x-.047,3.412),(x+.197,3.412),
                          (x+.197,3.291),(x-.047,3.291),(x-.047,3.19)],R)
    for j,char in enumerate(label_text):
        label(char,x,-.124,2.912-.288*j,.186,.213)
    block(x,.035,.248,.598,.295,.505,N)
    solid(x,.036,.581,.297)


def access(x,y):
    # One raised barrier, paired ticket machines and the yellow splitter island.
    y1=y+1.96
    block(x+2.394,y1,.119,.957,4.986,.239,'d9a648')
    solid(x+2.394,y1,.953,4.986)
    for i,v in enumerate(row(y1,4.943,8)):
        block(x+1.902,v,.119,.082,.602,.233,'343236' if i%2 else 'edb148')
    for u in [x+2.19,x+2.614]:
        block(u,y+.607,.986,.386,.344,1.626,'284571')
        block(u,y+.401,1.454,.307,.059,.261,'add6d5')
        block(u,y+.396,.952,.297,.058,.089,'ffcd55')
    tube('Tiang',(x+2.237,y1,.26),(x+2.237,y1,3.233),.073,'b9bbb5',7)
    block(x+1.449,y1,3.285,3.825,2.611,.091,'a6abab')
    for v in row(y1,2.588,4):
        block(x+1.452,v,3.236,3.865,.067,.135,H)
    block(x+2.227,y1+.916,.747,.414,.396,1.118,'dd542d')
    for i in range(9):
        tube('Palang naik',(x+2.239-i*.086,y1+.916,1.165+i*.375),
             (x+2.153-i*.086,y1+.916,1.54+i*.375),.055,R if i%2 else W,6)
    for s in [-1,1]:
        pillar(x+3.37*s)
    block(x-2.801,.961,.916,.647,.216,1.866,N)
    label('MASUK',x-2.801,.828,1.464,.59,.163)
    label('PARKIR',x-2.801,.828,1.172,.57,.12,A)
    solid(x-2.801,.961,.646,.234)


def emergency():
    # Leave the entire road between Donatello and the first gate open.
    plot('borromeus-igd',921.4,977.9,'IGD Santo Borromeus',964.53,104)
    wall(921.55,961.95)
    wall(967.09,977.9)
    gate_sign(922.174,'EMERGENCY')
    gate_sign(967.902,'EMERGENCY')
    for s in [-1,1]:
        u=964.52+s*2.437
        pillar(u)
        # Gates folded back so the approach is actually driveable.
        block(u,.985,.374,.094,1.427,.615,'808d88')
        for i,v in enumerate(row(1.037,1.54,10)):
            height=1.43+.261*cos(i*.327)
            block(u,v,height*.5,.057,.072,height,'bdc3b8')
        for z in [.68,1.331]:
            block(u,1.048,z,.115,1.589,.073,'8e9a91')
        solid(u,1.087,.118,1.587)
    box('Pos IGD',959.254,2.163,1.39,3.442,3.29,2.809,'e1d8c7')
    block(959.254,2.14,2.817,3.77,3.66,.271,'ded9c8')
    dark_glass(959.254,.471,1.576,2.868,1.341,3,'656159')
    label('SECURITY',959.254,.311,2.808,1.498,.176,'364678')
    solid(959.254,2.163,3.442,3.29)
    # The parking machine is to the right of the cross street.
    block(921.899,1.776,.862,.484,.86,1.77,'203461')
    label('P',921.899,1.319,1.387,.227,.308)
    solid(921.899,1.776,.484,.86)
    ward('yosef-tower',940.225,16.1,28.36,49.22,7)
    # Blue glass return, service core, two recessed roof pavilions and topiary.
    dark_glass(945.759,15.671,14.32,5.364,12.526,6,'9eb0b8')
    for z in [10.961,14.32,17.68]:
        block(945.759,15.51,z,5.47,.226,.23,'94a5ab')
    for u in [933.694,946.854]:
        roof(u,38.058,25.004,11.361,15.011,2.394,'8f513f')
    for u in row(940,24,8):
        leaves(u,15.61,8.743,.75,1.313)
    block(940.135,15.848,7.853,26.854,2.608,.641,'d2d2cf')
    ward('north-atrium',949.429,74.45,50.18,17.6,3)
    ward('nw-pavilion',966.418,19.1,21.485,28.58,3)
    roof(966.418,33.39,11.73,22.462,29.22,3.085,'979188')
    dark_glass(966.426,18.894,2.429,21.006,4.747,11,'483f3c')
    block(966.367,15.663,4.507,21.164,7.832,.384,'d7cdbe')
    box('Kanopi IGD',966.367,11.99,4.835,21.429,.876,2.202,'c43137')
    for i,u in enumerate(row(966.394,21.338,10)):
        panel('Panel merah',u,11.548,4.827,2.111,2.148,'c5353e' if i%3 else 'c33239')
    for u in [956.526,972.906,976.1]:
        block(u,12.496,2.054,.57,.664,4.204,'675b56')
        solid(u,12.496,.57,.664)
    letters('INSTALASI GAWAT DARURAT',966.331,11.491,5.119,16.648,.741,W,'arialbd.ttf',.064)
    label('Emergency',962.052,11.467,4.279,5.268,.484,'ffefe0','ariali.ttf')
    block(966.432,12.834,6.001,21.384,2.34,.207,'646355')
    for u in row(966.294,20.775,17):
        leaves(u,12.776,6.332,.914,.485)
    for x,w in [(940.79,37.318),(973.618,7.788)]:
        bed(x,w,6.237)
    for x,h in [(925.8,9.71),(934.512,11.03),(944.61,12.38),(950.72,8.51),(957.32,8.42),(974.74,9.42)]:
        tree(x,5.87,h)
    parking(940.388,11.329,8)
    for i,x in enumerate(row(940.388,21,8)):
        if i not in [2,6]:
            parked(x,11.22,['dfdfdc','393e44','252b32','c6c5b5'][i%4],pi*(i%2))
    bed(937.17,24.43)
    bed(955.264,8.62)
    bed(973.092,8.937)
    for x,h in [(928.23,13.66),(936.144,12.35),(946.716,11.572),(955.47,13.35),(970.617,12.63)]:
        shade(x,h)
    for x in [930.158,953.24]:
        lantern(x)
    terrace(950.021,-1.85)
    bench(975.953)
    cable(922.265,945.64,-.16,6.435)
    cable(945.64,978.631,-.16,6.435)


def parking_entrance():
    plot('borromeus-masuk',977.9,1004.9,entry=991,depth=104)
    wall(977.9,987.618)
    wall(994.382,1004.9)
    access(991,1.826)
    ward('children-center',990.716,12.96,19.718,44.479,4,True)
    # Long covered drop-off with a second tiled roof behind the entrance pillars.
    block(990.673,10.281,4.413,21.54,6.238,.581,'ebe8e0')
    roof(990.673,10.281,4.801,21.77,6.441,1.279,SLATE)
    for u in row(990.676,24,6):
        block(u,7.564,2.153,.332,.35,4.301,W)
        block(u,7.564,3.912,.534,.53,.452,C)
        block(u,7.564,.247,.5,.486,.51,C)
        solid(u,7.564,.417,.427)
    for u in [985.621,995.588]:
        dark_glass(u,12.753,1.961,4.047,3.213,4,'776f63')
    for i in range(4):
        block(990.816,11.592+i*.321,.061+i*.124,12.975,.63,.153,H)
    box('Direktori',979.44,2.128,2.874,2.06,.374,5.773,'255875')
    label('Borromeus',979.44,1.917,5.268,1.727,.325)
    for i,x in enumerate([978.978,979.905]):
        for j in range(6):
            panel('Papan petunjuk',x,1.915,1.23+j*.564,.883,.528,IVORY if (i+j)%3 else '4b7aa6')
            panel('Piktogram',x,1.899,1.34+j*.564,.427,.14,[R,S,N,'70998a'][(i+j)%4])
            panel('Baris',x,1.899,1.105+j*.564,.616,.044,'696961')
    solid(979.44,2.128,2.06,.374)
    for x,y in [(980.895,6.03),(997.83,3.765)]:
        palm(x,y,9.584)
        solid(x,y,.369,.369)
    bed(982.352,6.313)
    bed(1001.392,6.759)
    shade(983.981,14.192)
    shade(999.462,11.092)
    signal(986.483,-3.692)
    signal(996.705,-3.692)
    lantern(1003.11)
    bikes(997.658,1.814,3)
    terrace(980.651,-1.297)
    ball(995.537)
    parked(1000.878,4.895,'e8e1cb')
    cable(978.631,1004.359,-.16,6.435)


def main_gate():
    # A polished name in front of a clipped hedge, with the original white
    # portico, its red-and-white flag and the tower set back across the court.
    plot('borromeus-wall',1004.9,1033.39,depth=104)
    box('Alas batu',1018.785,.481,.312,20.971,1.064,.624,'352e2d')
    solid(1018.785,.481,20.971,1.064)
    block(1018.785,.419,.681,20.989,1.207,.144,'272624')
    block(1018.785,.853,1.36,20.407,.813,1.445,'35492a')
    for i,u in enumerate(row(1018.785,20.34,27)):
        leaves(u,1.049,1.414,.79,.781+.051*sin(i))
        leaves(u,.625,2.004,.686,.201+.023*sin(i))
        block(u,.618,2.001,.79,.489,.167,'54642e' if i%2 else '6b6739')
    letters('RS SANTO BORROMEUS',1018.815,-.171,1.272,16.437,.843,'e0ddd1','arialbd.ttf',.113,finish='Satin')
    for u in row(1018.784,19.411,6):
        block(u,-.418,.365,.372,.209,.188,'383530')
        panel('Lampu sorot',u,-.529,.368,.269,.123,'b3ab98')
    for u in [1008.354,1029.311]:
        leaves(u,.583,1.225,1.065,1.444)
    wall(1004.9,1008.309)
    wall(1029.326,1033.39)
    building('borromeus-central-connector',1018.314,27.473,22.681,10.912,4.61,'f5f1e9',SLATE)
    roof(1018.314,32.733,4.847,24.51,13.44,4.086,SLATE)
    x=1018.331
    tiled_gable(x,25.716,5.015,11.852,5.285,3.741,IVORY,SLATE,'696055')
    for u in row(x,10.376,11):
        height=3.485-abs(u-x)*.62
        block(u,25.651,5.015+height/2,.101,.075,height,'746b62')
    disc('Lambang',x,25.53,6.635,.633,.784,'b0a28b',18)
    disc('Lambang',x,25.505,6.635,.488,.615,'315366',18)
    block(x,25.466,6.635,.578,.045,.119,IVORY)
    block(x,25.466,6.635,.121,.045,.812,IVORY)
    label('1921',x,25.502,5.606,1.113,.363,'5a5248','timesbd.ttf')
    dark_glass(x,27.282,1.911,17.834,3.73,10,'56483e')
    block(x,25.059,4.238,23.3,4.868,.751,IVORY)
    roof(x,24.716,4.721,23.834,5.821,.846,SLATE)
    for u in row(x,26.654,8):
        block(u,23.109,1.979,.395,.413,4.012,IVORY)
        block(u,23.109,3.589,.62,.622,.42,C)
        block(u,23.109,.364,.724,.722,.717,C)
        solid(u,23.109,.471,.471)
    letters('RS SANTO BORROMEUS',x,22.571,4.261,9.486,.472,'a38646','timesbd.ttf',.026)
    panel('Selamat datang',x,22.623,3.094,10.376,1.427,'d8e3e7')
    label('SELAMAT DATANG',x,22.589,3.324,7.446,.592,'246185')
    label('RUMAH SAKIT SANTO BORROMEUS',x,22.589,2.707,7.094,.24,'3d7798')
    for j in range(3):
        block(x,23.012+j*.395,.086+j*.134,21.756,.49,.151,'998b75')
    tube('Tiang bendera',(x,17.452,-.03),(x,17.452,11.747),.073,S,8,r2=.044)
    solid(x,17.452,.176,.176)
    for j,c in enumerate([R,W]):
        for i in range(6):
            points=[pos(x+.4*k,17.451+.129*sin(k*1.63),11.439-.736*(j+t)-.052*k)
                    for k,t in [(i,0),(i,1),(i+1,1),(i+1,0)]]
            part('Merah Putih',points+points,[(0,1,2,3),(7,6,5,4)],c)
    height=ward('central-hospital',1018.133,39.69,30.412,22.939,8)
    roof(1018.132,51.139,height+1.221,31.658,23.094,4.822,'8d8a84')
    for s in [-1,1]:
        block(1018.133+s*12.765,39.101,12.336,4.721,1.244,25.186,'e5e4df')
        block(1018.133+s*11.007,38.402,12.336,.162,.178,25.357,'bac8cc')
    ward('mid-east-wing',1008.889,67.537,54.838,15.37,4)
    ward('chapel-east',1028.321,85.207,22.917,13.438,3,True)
    for s in [-1,1]:
        u=1018.477+10.213*s
        palm(u,19.483,10.903)
        solid(u,19.483,.33,.33)
        parking(u,10.384,4)
        for i,c in enumerate(['e3e4e2','363639','aeac9e']):
            parked(u+(1.5-i)*s*2.62,10.413,c,pi*(i%2),4.37)
        bed(u,9.654,4.036)
    ball(1029.843)
    lantern(1031.267)
    bench(1006.403)
    cable(1004.359,1032.116,-.16,6.435)


def taxi_bay():
    plot('borromeus-taxi',1033.39,1065.26,depth=104,pavement=False)
    # Set the kerb back for three parallel parking spaces. The cycle lane stays open.
    left,right=1035.2,1060.44
    inset_kerb([(left,-4.2),(left+2.5,-1.875),(right-2.5,-1.875),(right,-4.2)])
    walk(1033.39,left)
    walk(left,right,-1.849)
    walk(right,1065.26)
    court(1033.39,1065.26,104)
    strip('Kantong taksi',1035.2,1060.44,-4.215,2.377,-.066,'595755')
    strip('Garis putih',1035.21,1060.43,-4.147,.077,-.055,'d1cec2')
    for i,x in enumerate(row(1047.82,20.24,21)):
        block(x,-1.875,-.058,.964,.161,.164,D if i%2 else IVORY)
    for s in [-1,1]:
        a=1047.82+10.12*s
        for i in range(4):
            p=a+s*.625*i
            v=-1.875-.581*i
            tube('Batu tepi',(p,v,-.027),(p+s*.625,v-.581,-.027),.111,D if i%2 else IVORY,4)
        pts=[pos(a,-1.857,.014),pos(a+s*2.514,-4.201,.014),pos(a+s*2.514,-1.857,.014)]
        part('Sudut',pts,[(0,1,2) if s>0 else (2,1,0)],'9c9586')
    # Preserve taxi silhouettes and colours at distance without live reflections.
    for i,x in enumerate([1040.12,1048.441,1054.651]):
        parked(x,-3.052,'7fbed2' if i else 'e4e5e4',pi/2,4.56)
    wall(1033.39,1065.26)
    ward('main-heritage-south',1048.625,17.811,19.85,59.642,4,True)
    for z in [7.16,10.54,13.88]:
        for x in [1043.31,1052.331]:
            block(x,16.894,z,6.114,.825,.67,'d8cdb4')
            for u in row(x,6.16,7):
                leaves(u,16.624,z+.392,.677,.468)
    parking(1049.32,10.621,10)
    parking(1049.32,4.326,10)
    for i,c in enumerate(['2d2d2f','f4f5f5','3e4952','d6d2c7','d6d7d8','1c202b']):
        parked(1038.835+4.189*i,10.867 if i%2 else 4.332,c,pi*(i%2))
    for x,h in [(1034.437,13.304),(1041.903,10.78),(1051.49,12.028),(1059.668,13.71)]:
        tree(x,1.412,h)
        leaves(x,1.36,.615*h,.438*h,.287*h)
        for j in range(3):
            end=(x+3.062*cos(j*2.31),1.36+2.764*sin(j*2.31),.561*h)
            tube('Dahan',(x,1.412,1.618),end,.144,'514336',7,r2=.067)
            leaves(*end,3.191,2.689)
    shade(1063.31,12.472)
    bed(1062.903,4.379)
    cable(1032.116,1061.878,-.16,6.435)


def hasanudin():
    # The two centrelines in the city plan meet at 95.29 degrees.
    plot('hasanudin',1065.26,1089.12,depth=52,pavement=False)
    start=1084.82
    walk(1065.26,start)
    def kerb(y):
        return 1089.15-.0925*y
    # Swept radius, tangent to both streets. The lower triangle is asphalt.
    arc=[(start+4.31*sin(a),.19-4.31*cos(a)) for a in
         [(pi/2+.0922)*i/12 for i in range(13)]]
    inset_kerb(arc[:-1])
    y0=arc[-1][1]
    pts=[pos(start,y0,.014)]+[pos(x,y,.014) for x,y in arc]
    part('Trotoar lengkung',pts,[(0,i+1,i+2) for i in range(12)],'a49d92')
    pts=[pos(start,-4.21,-.069),pos(1089.67,-4.21,-.069),pos(1089.67,y0,-.069),
         pos(start,y0,-.069)]
    part('Belokan',pts,[(0,1,2,3)],'555456')
    for i,(p,q) in enumerate(zip(arc,arc[1:])):
        tube('Batu tepi',(*p,-.044),(*q,-.044),.103,D if i%2 else IVORY,6)
    strip('Andesit',1065.26,start,0,y0,.014,'a49d92')
    for i in range(52):
        y=y0+(52-y0)*i/52
        v=y0+(52-y0)*(i+1)/52
        p,q=kerb(y),kerb(v)
        tube('Batu tepi',(p,y,-.044),(q,v,-.044),.104,D if i%2 else IVORY,6)
        for j in range(2):
            left=1065.26 if j==0 else p-4.17
            right=p-4.17 if j==0 else p
            r=right+q-p
            l=1065.26 if j==0 else left+q-p
            pts=[pos(left,y,.014),pos(right,y,.014),pos(r,v,.014),pos(l,v,.014)]
            part('Pelataran',pts,[(0,1,2,3)],'918b80' if not j else 'a59d8f')
        if i%4==0:
            block(p-2.158,y,.016,4.068,.106,.004,'c8c0ac')

    building('borromeus-sw-gatehouse',1069.85,20.54,6.62,6.2,3.58,IVORY,SLATE)
    roof(1069.85,23.64,3.67,7.617,7.2,1.615,SLATE)
    dark_glass(1069.85,20.486,1.685,4.806,2.832,4)
    block(1073.177,23.611,1.9,.1,4.291,1.82,N)
    for u in row(23.611,4.25,4):
        block(1073.235,u,1.913,.08,.987,1.698,'516767')
    wall(1065.26,1077.62)
    # High wire enclosure, built on a rendered plinth with visible vines.
    x0,x1=1077.62,kerb(.23)-4.17
    block((x0+x1)/2,.243,1.039,x1-x0,.278,2.121,'d0c4aa')
    solid((x0+x1)/2,.243,x1-x0,.29)
    for i in range(5):
        x=x0+(x1-x0)*i/4
        block(x,.24,3.166,.072,.097,5.231,'294b42')
    for j in range(13):
        block((x0+x1)/2,.24,2.15+.298*j,x1-x0,.034,.065 if j%6==0 else .015,'294b42')
    for x in row((x0+x1)/2,x1-x0,22):
        block(x,.24,3.955,.012,.014,3.606,'2a453e')
    for i in range(19):
        x=x0+.18+i*.366
        k=x+.133*sin(i*1.33)
        tube('Sulur',(x,.094,2.069),(k,.09,.532+.6*cos(i)),.016,'534b33',4)
        if i%3==0:
            leaves(x,.143,2.024,.431,.291+.22*sin(i))
    for i in range(15):
        y=.228+i*3.45
        p=kerb(y)-4.17
        q=p-.0925*3.45
        verts=[pos(x+s*.14,v,z) for z in [-.11,2.112]
               for x,v,s in [(p,y,-1),(p,y,1),(q,y+3.45,1),(q,y+3.45,-1)]]
        part('Pagar',verts,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],
             '90836e' if i%3 else '897f6c')
        solid((p+q)/2,y+1.725,.51,3.45)
        block(p,y,2.917,.114,.126,5.895,'234236')
        for j in range(10):
            z=2.148+j*.39
            tube('Jala',(p,y,z),(q,y+3.45,z),.032 if j in [0,9] else .009,'2b463d',4)
        for j in range(1,9):
            x=p+(q-p)*j/9
            block(x,y+3.45*j/9,3.903,.024,.018,3.511,'2d473a')
    panel('Papan jalan',1083.118,.066,1.149,2.746,1.121,'e8e6de')
    label('JL. HASANUDIN',1083.118,.052,1.178,2.446,.326,'2f6392')
    lantern(1069.145)
    ball(1066.66)
    ball(1078.682)
    bench(1072.13)
    terrace(1067.767,-1.478)
    shade(1075.455,13.742)
    bed(1075.427,4.272)
    bed(1082.868,3.733,-2.983)
    for i in range(4):
        x,y=1075.47,-2.991
        a=3.577*i
        fork=(x+2.067*cos(a),y+1.667*sin(a),4.652+i*.696)
        tip=(x+4.932*cos(a),y+4.832*sin(a),6.423+i*.754)
        tube('Dahan',(x,y,1.863),fork,.214,'59483d',8,r2=.143)
        tube('Dahan',fork,tip,.149,'53483c',8,r2=.053)
        leaves(*tip,3.897,2.669)
    for u,h in [(1081.831,10.43),(1083.818,12.219)]:
        tree(u,-2.652,h)
        leaves(u,-2.652,h*.687,h*.312,h*.288)
    for u,y in [(1086.794,.171),(1086.33,1.475),(1085.001,3.612)]:
        leaves(u,y,.693,1.345,1.078)
        leaves(u-.305,y-.607,.447,1.108,.749)
        solid(u,y,1.711,1.527)
    for y,h in [(5.35,11.293),(13.817,12.813),(21.016,10.15),(28.58,14.123),
                (36.27,12.031),(46.891,12.193)]:
        u=kerb(y)-3.372
        tree(u,y,h)
        leaves(u,y,h*.709,h*.414,h*.336)
        leaves(u+.304,y,h*.52,h*.228,h*.227)
    for i in range(39):
        y=6.432+i*1.108
        x=kerb(y)-1.254-.067*cos(i*1.96)
        scooter(x,y,1.189+.063*sin(i*1.43),i)
        solid(x,y,1.644,.932)
    cable(1061.878,1080.615,-.16,6.435)
    tube('Tiang utilitas',(1080.615,-.16,0),(1080.615,-.16,7),.09,D,8)
    solid(1080.615,-.16,.178,.178)


def export_street():
    export('Dago-Borromeus','Juanda',(845,-17,5.6),(854,21,3.4),33,40,
           by_section=True,bake=bake_ao)
    plan=local_plan()
    data=',\n'.join('  '+json.dumps(lot,ensure_ascii=False) for lot in plan['lots'])
    (ROOT/'src/lab3d/dagoBorromeusLots.json').write_text(
        '{"front": '+str(plan['front'])+', "lots": [\n'+data+'\n]}\n',encoding='utf-8')


if __name__ == '__main__':
    riels()
    blossom()
    panin()
    block71()
    richeese()
    circle()
    donatello()
    emergency()
    parking_entrance()
    main_gate()
    taxi_bay()
    hasanudin()
    export_street()
