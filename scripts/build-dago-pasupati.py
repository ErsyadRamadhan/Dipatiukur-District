"""Southbound Dago, from Hasanudin to the Pasupati interchange, in metres.

    blender -b -t 4 --python-exit-code 1 -P scripts/build-dago-pasupati.py

Pack the exported GLB with gltfpack 1.3 -kn -km -noq -c -ce ext for production.
The editable scene, road furniture, collision plan and HUD share one station axis.
"""
from math import atan2, cos, hypot, sin, pi, tau, ceil
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parent))
from dago_kit import (A, B, C, D, F, G, H, K, L, M, N, R, S, T, W, block, box, disc,
                      fence, graphic, hedge, label, lantern, leaves, letters, lots, panel,
                      part, plant, pos, roof, row, shade, solid, tree, tube)
from juanda_street import (ball, bed, bench, bikes, building, cable, cone, court, dark_glass,
                           export_street, facing, inset_kerb, palm, parked, parking, plot, strip,
                           terrace, tiled_gable, walk, wall)
from pasupati_bridge import (BCA_CX, BCA_CY, BCA_DEPTH, BCA_LEFT, BCA_WIDTH, BCA_X, BCA_Y,
                             BCA_YAW, bca_corner, traffic_island, viaduct)
from pasupati_warung import bank_side
from pasupati_kyai import kyai_corner

ICE = 'f4f5f0'
IVORY = 'efe9dc'
SLATE = '504947'
CLAY = '824e3d'
WALNUT = '57362a'
STEEL = '898e8b'
ASPHALT = '454747'
TILE = '5d5453'
GOLD = 'f2bc53'
TERRACOTTA = 'ab6045'
PINE = '244835'
INK = '1a2025'
NAVY = '173e77'
SILVER = 'c9d0d1'
GRAPHITE = '323438'
SERIF = 'timesbd.ttf'
NARROW = 'arialnb.ttf'
FINE = 'segoeuil.ttf'


def site(key,a,b,title='',entry=None,depth=32):
    plot(key,a,b,title,entry,depth)
    # A continuous tactile route, interrupted at the two side streets.
    for t in (-.098,0,.098):
        strip('Jalur pemandu',a,b,-1.075+t,.09,.023,'dbaf5f')
    for u in row((a+b)/2,b-a,max(1,round((b-a)/1.86))):
        block(u,-1.026,.025,.025,.294,.005,'a67b44')


def steps(x,y,z,w,n,run=.3):
    for i in range(n):
        h=z*(i+1)/n
        block(x,y-(n-i-.5)*run,h/2,w,run,h,'837e76')
        block(x,y-(n-i-.5)*run-.014,h,w+.024,run+.03,.039,'b8b1a1')
    solid(x,y-n*run/2,w,n*run)


def column(x,y,h,r=.19,c=IVORY):
    tube('Kolom',(x,y,0),(x,y,h),r,c,10)
    for z,t in [(.11,.22),(.253,.08),(h-.096,.19),(h-.228,.08)]:
        tube('Lis',(x,y,z-t/2),(x,y,z+t/2),r*1.26,c,10)
    solid(x,y,2*r,2*r)


def rail(x,y,z,w,n=10):
    # Turned plaster balusters between a sill and a top rail.
    block(x,y,z+.083,w,.24,.17,'d7cdbb')
    block(x,y,z+.976,w,.245,.135,IVORY)
    block(x,y,z+1.063,w+.074,.302,.06,W)
    for u in row(x,w,n):
        for low,high,lr,hr in [(.151,.38,.062,.099),(.38,.74,.099,.044),(.74,.93,.044,.084)]:
            tube('Langkan',(u,y,z+low),(u,y,z+high),lr,W,6,r2=hr)


def diamond(x,y,z,r,c):
    graphic('Wajik',y,[(x-r,z),(x,z+r),(x+r,z),(x,z-r)],c)


def globe(x,y,z,r=.15):
    for i in range(6):
        a=pi*(i/6-.5)
        t=a+pi/6
        tube('Bola kaca',(x,y,z+sin(a)*r),(x,y,z+sin(t)*r),
             max(.008,r*cos(a)),'fff4d6',9,r2=max(.008,r*cos(t)))


def signpost(x,y,word,c=R):
    tube('Tiang rambu',(x,y,0),(x,y,3.2),.046,STEEL,8)
    disc('Bingkai',x,y-.058,2.91,.354,.354,c)
    disc('Latar',x,y-.064,2.91,.284,.284,W)
    label(word,x,y-.071,2.91,.264,.406,K)
    box('Larangan',x,y-.089,2.91,.095,.031,.505,c,lean=(-.39,0))
    solid(x,y,.145,.145)


def arrow_board(x,y,word):
    block(x,y,.598,.068,.07,1.2,STEEL)
    block(x,y,1.191,.48,.103,.72,NAVY)
    label(word,x,y-.063,.99,.399,.084)
    graphic('Arah masuk',y-.074,[(x-.16,1.11),(x-.16,1.386),(x-.062,1.294),
            (x+.092,1.49),(x+.168,1.401),(x+.021,1.206),(x+.12,1.119)],W)
    solid(x,y,.248,.132)


def booth(x,y,brick=False):
    c='916649' if brick else 'ede9dc'
    block(x,y,1.217,2.03,1.96,2.45,c)
    solid(x,y,2.03,1.96)
    if brick:
        for i in range(17):
            block(x,y-.986,.12+i*.132,2.02,.019,.025,'6b503d')
    dark_glass(x,y-1.003,1.53,1.54,1.12,2,C)
    for s in [-1,1]:
        block(x+s*1.016,y,1.575,.056,1.43,1.003,G)
        for v in [-.67,0,.67]:
            block(x+s*1.056,y+v,1.575,.057,.056,1.003,S)
    block(x,y,2.446,2.34,2.22,.21,D if brick else S)
    block(x,y,2.554,2.391,2.274,.088,c)


def kisah_manis():
    # The far kerb on Hasanudin follows a 5.29 degree skew to the plot edge.
    plot('hasanudin-selatan',1098.87,1120.15,depth=32,pavement=False)
    start=1103.97
    arc=[(start-4.71*sin(t),.5-4.71*cos(t)) for t in
         [(pi/2-.0922)*i/14 for i in range(15)]]
    inset_kerb(list(reversed(arc)))
    walk(start,1120.15)
    strip('Trotoar',start,1120.15,0,arc[-1][1],.014,'a49d92')
    pts=[pos(start,arc[-1][1],.014)]+[pos(x,y,.014) for x,y in arc]
    part('Sudut jalan',pts,[(0,i+2,i+1) for i in range(14)],'a49d92')
    strip('Aspal belokan',1098.72,start,-4.21,arc[-1][1]+4.21,-.069,'565657')
    for i,(p,q) in enumerate(zip(arc,arc[1:])):
        tube('Batu tepi',(*p,-.045),(*q,-.045),.106,D if i%2 else W,6)
    x0,y0=arc[-1]
    for i in range(32):
        a=x0-.0925*i
        b=a-.0925
        y=y0+i
        tube('Batu tepi',(a,y,-.045),(b,y+1,-.045),.103,D if i%2 else W,6)
        for j in [0,1]:
            v=[(a,y),(b,y+1),(b+3.87,y+1),(a+3.87,y)] if j==0 else [
                (a+3.87,y),(b+3.87,y+1),(1120.15,y+1),(1120.15,y)]
            part('Andesit',[pos(x,u,.014) for x,u in v],[(3,2,1,0)],'a49d92' if j==0 else '918b7e')
        if i%4==0:
            block(a+3.92,y,.755,.31,.327,1.65,W)
            block(a+3.92,y,1.592,.414,.428,.138,C)
            solid(a+3.92,y+1.95,.68,4)
        for h in [.26,.52,1.23]:
            tube('Pagar',(a+3.92,y,h),(b+3.92,y+1,h),.042,W,5)
    building('hasanudin-villa',1111.69,6.8,14.76,19.06,7.13,IVORY,SLATE)
    roof(1111.69,16.36,7.26,16.12,21.63,4.17,SLATE)
    roof(1111.71,7.64,3.64,16.3,6.63,1.414,'423b36')
    for u in [1105.45,1109.52,1113.83,1117.98]:
        dark_glass(u,6.769,1.81,2.746,2.521,4,WALNUT)
        dark_glass(u,6.77,5.91,1.6,1.514,2,D)
    for u in row(1111.69,16.8,6):
        column(u,4.58,3.57,.138)
    for v in row(16.7,18,5):
        for z in [1.82,5.38]:
            block(1104.29,v,z,.127,2.47,1.79,G)
            block(1104.212,v,z,.066,.07,1.82,C)
            block(1104.18,v,z-.945,.21,2.69,.113,W)
    fence(1103.17,1119.99)
    for u in row(1111.573,18.26,5):
        tube('Tutup pagar',(u,.26,1.8),(u,.26,1.996),.402,'d7c9aa',4,r2=.02)
    for x,y,h in [(1101.45,1.72,12.75),(1100.61,10.83,11.73),(1099.24,24.82,11.93)]:
        tree(x,y,h)
        leaves(x,y,h*.74,4.736,3.548)
    bed(1112.22,10.52)
    shade(1106.426,13.688)
    shade(1116.918,12.327)
    lantern(1111.32)
    ball(1104.8)
    ball(1119.67)
    cable(1105.1,1125.45,-.136,6.43)

    site('kisah-manis',1120.15,1145,'Kisah Manis Dago',1129.33)
    building('kisah-manis',1128.14,8.05,13.36,17.08,6.605,'f7f3e8',TILE)
    roof(1128.14,16.462,6.711,14.299,18.814,3.65,'514d45')
    block(1128.14,7.724,3.29,13.674,1.135,.175,'a79e8c')
    for i,u in enumerate([1122.74,1124.68,1125.7,1126.72,1127.74,1133.51]):
        dark_glass(u,8.02,1.505,1.383 if i in [0,5] else .735,2.63 if i in [0,5] else 1.717,1,WALNUT)
    for i,u in enumerate(row(1126.218,4.024,6)):
        dark_glass(u,8.018,4.976,.598,2.034,1,WALNUT)
    block(1126.383,7.815,3.655,8.376,.474,.59,'fff9ef')
    letters('kisah manis',1124.925,7.552,3.658,4.15,.327,'ce5927','georgiab.ttf')
    letters('d a g o',1129.156,7.552,3.626,1.133,.22,'ad542e')
    building('kisah-annex',1139.68,8.725,9.42,15.65,3.09,'e4decb')
    block(1139.698,8.44,3.24,9.654,2.447,.394,GRAPHITE)
    dark_glass(1137.153,8.681,1.55,3.339,2.88,3,WALNUT)
    dark_glass(1141.23,8.637,1.665,3.742,1.032,5)
    hedge(1139.64,7.782,8.93,.411)
    for s in [-1,1]:
        tube('Batang bercabang',(1130.45,6.64,0),(1130.45+s*1.493,6.527,8.258),.148,M,8,r2=.061)
        leaves(1130.45+s*1.493,6.58,8.407,1.868,2.383)
        for k in range(3):
            a=k*2.15+s*1.186
            end=(1130.45+s*1.495+1.365*cos(a),6.58+1.365*sin(a),7.137+.388*k)
            tube('Ranting',(1130.45+s*.956,6.587,5.314),end,.071,M,6,r2=.029)
            leaves(*end,1.216,1.272)
    tree(1144.029,6.116,11.368)
    leaves(1144.029,6.116,8.273,3.587,3.891)
    solid(1130.45,6.64,.446,.446)
    block(1120.331,11.11,.822,.346,22.15,1.659,W)
    solid(1120.331,11.11,.346,22.15)
    bikes(1122.969,5.412,5)
    parking(1139.355,4.342,3)
    parked(1136.73,4.342,'bbc53b',0,3.93)
    parked(1142.01,4.342,'66badd')
    block(1143.073,.487,1.85,.219,.326,3.845,D)
    block(1143.075,.474,2.794,1.089,.471,2.713,'d75423')
    letters('kisah',1143.072,.19,2.996,.871,.272,W,'georgia.ttf')
    letters('manis',1143.072,.19,2.619,.901,.28,W,'georgia.ttf')
    solid(1143.073,.487,.383,.354)
    arrow_board(1132.017,-.33,'MASUK')
    terrace(1135.12,-1.41)
    shade(1140.66,12.44)
    bed(1141.07,5.79)
    lantern(1143.682)
    cable(1125.45,1155.489,-.136,6.43)


def likmi():
    site('likmi',1145,1184,'STMIK LIKMI',1179.226,48)
    # Two symmetrical wings and the recessed stone portico.
    x=1164.01
    stone='835b50'
    building('likmi',x,10.563,26.63,36.57,14.16,ICE)
    block(x,11.242,2.417,26.954,1.729,4.971,'b39b87')
    for z in [4.845,9.046,13.647,14.294]:
        block(x,28.56,z,27.344,37.933,.327,ICE)
        block(x,9.55,z-.195,27.553,.471,.162,'c5c7c4')
    for s in [-1,1]:
        for z in [2.238,6.846,11.133]:
            for v in row(28.696,34.43,12):
                block(x+s*13.314,v,z,.082,1.35,2.334,G)
                block(x+s*13.389,v,z+.395,.093,1.407,.072,H)
                block(x+s*13.422,v,z-1.196,.216,1.52,.12,W)
        for u in [4.374,12.569]:
            block(x+s*u,10.23,2.408,1.547,1.662,4.82,stone)
            block(x+s*u,9.35,2.408,1.622,.142,4.82,'956d5c')
            for z in [1,2,3,4]:
                block(x+s*u,9.275,z,1.614,.017,.026,'604c41')
        for u in [6.361,7.842,9.333,10.819]:
            cx=x+s*u
            dark_glass(cx,10.325,2.431,.878,2.387,1,D)
            for z in [6.833,11.178]:
                block(cx,10.51,z,1.132,.151,2.698,'979a96')
                dark_glass(cx,10.391,z,.961,2.545,1,'505249')
                block(cx,10.053,z+1.312,1.316,.901,.217,W)
                block(cx,10.456,z-1.371,1.163,.364,.115,ICE)
            block(cx,10.523,13.128,.948,.185,.431,'5b6060')
        for u in [-1,1]:
            block(x+s*7.776+u*1.334,10.146,2.656,.158,.398,.415,K)
    block(x,9.32,4.65,27.341,.744,.98,stone)
    block(x,9.244,5.201,27.527,.976,.151,'a77f67')
    block(x,9.33,.344,26.709,2.522,.672,'696560')
    solid(x,9.33,26.709,2.522)
    steps(x,8.031,.683,6.07,4)
    dark_glass(x,10.263,2.475,5.431,3.527,5,'c6b497')
    for s in [-1,1]:
        u=x+s*3.148
        block(u,6.757,2.286,.688,.856,4.554,'c7af92')
        for z in [.281,4.13]:
            block(u,6.747,z,.911,1.029,.406,'a28b74')
        solid(u,6.757,.729,.946)
        tube('Rel',(u,6.703,.765),(u,8.259,1.55),.042,S,6)
    block(x,8.087,4.321,7.582,4.617,.293,'ebdfca')
    block(x,8.13,4.99,7.89,4.714,1.122,stone)
    block(x,8.141,5.616,8.05,4.828,.176,'ad8170')
    for s in [-1,1]:
        diamond(x+s*3.269,5.754,5.018,.287,'b58f75')
    letters('L I K M I',x,5.735,4.988,4.749,.654,'edbd59',SERIF,.036,finish='Satin')
    # Curved pediment, pentagonal crest and geometric stained glass.
    block(x,10.072,9.636,6.442,1.23,8.345,ICE)
    tiled_gable(x,9.441,13.629,7.344,4.314,1.775,ICE,'958d84',ICE)
    for i in range(22):
        a,b=pi*i/22,pi*(i+1)/22
        def u(t,r):
            return x+r*cos(t),13.112+r*sin(t)
        graphic('Lengkung',9.324,[u(a,1.349),u(a,1.746),u(b,1.746),u(b,1.349)],'e3e2db')
        tube('Profil',(u(a,1.77)[0],9.259,u(a,1.77)[1]),(u(b,1.77)[0],9.259,u(b,1.77)[1]),
             .09,W,6)
    for r,c,y in [(.673,'80736b',9.245),(.606,'d6bb82',9.228),(.558,'f7f2e3',9.217),(.451,NAVY,9.207),(.352,'ac3a36',9.201)]:
        graphic('Lambang LIKMI',y,[(x+r*sin(a*tau/5),13.352+r*cos(a*tau/5)) for a in range(5)],c)
    letters('LI',x,9.177,13.362,.394,.359,W,SERIF)
    block(x,9.367,9.331,2.876,.227,5.389,'58504c')
    for j in range(10):
        for i in range(7):
            u=x+(i-3)*.375
            h=9.343+(j-4.5)*.503
            c=('bd4741' if j in [1,4,5,8] or i in [1,5] else
               'd89f59' if j in [2,7] and i in [2,4] else '719669' if (j+i)%3 else '4c8784')
            box('Kaca patri',u,9.24,h,.355,.047,.477,c,'Satin')
    for s in [-1,1]:
        for t in [-1,1]:
            graphic('Sudut kaca patri',9.185,[(x+s*1.288,9.33+t*.074),
                    (x+s*1.288,9.33+t*1.076),(x+s*.458,9.33+t*.074)],'b7c4a3')
    # LIKMI monument and spear-topped white fence. Driveways at both ends.
    for a,b in [(1152.036,x-4.281),(x+4.281,1176.48),(1181.74,1183.985)]:
        fence(a,b,ICE,'d2cec0')
        for u in row((a+b)/2,b-a,ceil((b-a)/.459)):
            for s in [-1,1]:
                tube('Tempa',(u,.204,1.277),(u+s*.122,.205,1.497),.017,ICE,4)
        for u in row((a+b)/2,b-a,ceil((b-a)/.9)):
            plant(u,.551,1.174,.24,False)
    block(x,.329,1.137,8.68,.58,2.292,'d1cabc')
    block(x,.258,2.308,8.82,.706,.131,IVORY)
    block(x,-.024,1.187,8.038,.18,1.886,'795040')
    letters('STMIK LIKMI',x,-.141,1.505,6.422,.769,ICE,'arialbd.ttf',.045,finish='Satin')
    letters('School Of Business & IT',x,-.146,.683,6.431,.343,GOLD,finish='Satin')
    solid(x,.331,8.66,.742)
    for u in [1145.346,1152.013,1176.45,1181.736]:
        block(u,.31,.849,.451,.464,1.86,'d2ccbd')
        block(u,.31,1.798,.552,.546,.19,W)
        block(u,.31,.242,.48,.478,.512,'433f3c')
        solid(u,.31,.474,.468)
    block(1176.752,1.11,.565,.26,.339,1.12,'e0a144')
    solid(1176.752,1.11,.258,.334)
    for i in range(9):
        tube('Palang',(1176.752+.131*i,1.121,.971+i*.458),
             (1176.752+.131*(i+1),1.121,.971+(i+1)*.458),.054,R if i%2 else W,6)
    parking(1157.593,4.725,3)
    parked(1157.593,4.725,'58646a')
    for u in [1151.536,1174.389]:
        tree(u,-2.952,12.376)
    bed(1160.945,12.655)
    bed(1174.089,3.024)
    shade(1155.705,12.029)
    signpost(1160.496,-3.82,'P')
    lantern(1170.364)
    ball(1171.286)
    ball(1151.008)
    # Slim bus-stop marker at the campus entrance.
    block(1153.342,-3.249,1.248,.353,.138,2.496,NAVY)
    block(1153.342,-3.338,1.536,.314,.055,1.824,W)
    block(1153.342,-3.377,2.255,.314,.033,.37,'efbf2f')
    label('BUS',1153.342,-3.42,2.254,.267,.129,NAVY,NARROW)
    for i in range(9):
        block(1153.342,-3.382,1.883-i*.127,.245,.04,.023,B if i%2 else STEEL)
    solid(1153.342,-3.25,.257,.185)
    cable(1155.489,1186.167,-.136,6.43)


def bus_stop():
    site('halte-likmi',1184,1209.7,'Halte LIKMI',1194.295,34)
    # The red bus box replaces the cycle marks for just these fourteen metres.
    start,end=1180.98,1195.642
    lots[-1]['busBay']=[start,end]
    strip('Halte',start,end,-6.765,2.469,-.051,'a04e47')
    for u in [start,end]:
        block(u,-5.531,-.047,.094,2.495,.006,'f4e9da')
    for y in [-6.77,-4.291]:
        strip('Marka halte',start,end,y,.078,-.044,'ebdfce')
    with facing(1192.747,-5.548,-.043,-pi/2,flat=True):
        letters('BUS',0,0,.482,1.578,.706,'f7ede2',NARROW)
        letters('STOP',0,0,-.467,1.691,.711,'f7ede2',NARROW)

    x=1189.184
    block(x,-2.443,.104,8.036,3.068,.177,'a19b8d')
    for y in [-3.796,-1.04]:
        block(x,y,.192,8.051,.097,.057,'dcaf48')
    for u in row(x,4.264,4):
        block(u,-1.863,1.497,.111,.123,2.601,GRAPHITE)
        block(u,-2.488,2.813,.092,2.29,.106,K)
        block(u,-1.903,.31,.216,.221,.224,'74706a')
    block(x,-1.84,1.705,3.242,.132,1.874,'292e35')
    for u in row(x,3.247,3):
        block(u,-1.928,1.715,1.039,.052,1.778,'3c4043')
    block(x,-2.49,2.896,4.757,2.571,.16,'b3b6b6')
    block(x,-2.479,2.998,4.832,2.654,.063,'dad8cf')
    for u in [x-1.32,x,x+1.32]:
        block(u,-2.198,.441,.148,.498,.421,K)
    for y in [-2.03,-2.194,-2.358]:
        block(x,y,.674,3.176,.153,.084,'b16a3e')
    block(x,-1.958,1.008,3.176,.12,.235,'a26138')
    solid(x,-2.145,3.36,.64)
    for u in row(x,8.52,8):
        if abs(u-x-2.5)<.4:
            continue
        tube('Bollard',(u,-3.766,.18),(u,-3.766,1.003),.057,GRAPHITE,8)
        for z in [.223,.864,.938]:
            tube('Reflektor',(u,-3.766,z),(u,-3.766,z+.023),.073,A if z>.5 else K,8)
        solid(u,-3.766,.156,.156)
    block(x+2.59,-1.851,1.537,.631,.451,2.61,IVORY)
    block(x+2.59,-2.09,1.336,.528,.052,1.689,'475364')
    label('TMB',x+2.59,-2.098,2.516,.499,.24,NAVY,NARROW)
    label('LIKMI',x+2.59,-2.143,1.808,.446,.134,W,NARROW)
    for i in range(5):
        block(x+2.59,-2.136,1.423-.141*i,.353,.031,.054,ICE)
    solid(x+2.59,-1.853,.631,.462)
    building('dago-taman-gantung',1196.875,10.83,25.026,21.467,7.533,'4c5055')
    dark_glass(1196.879,10.79,2.343,24.647,4.036,16,'494943')
    for z in [4.439,5.831,7.411]:
        block(1196.865,10.761,z,25.027,.17,.052,'363c41')
    block(1196.778,10.548,4.023,25.027,.68,.381,'5a6350')
    block(1196.873,9.94,.528,24.741,1.414,.967,'6e715e')
    solid(1196.873,9.94,24.741,1.414)
    for i,u in enumerate(row(1196.858,24.386,30)):
        leaves(u,10.123,4.222,.596,.356+.18*sin(i))
        plant(u,9.92,1.971,.984,False)
        for j in range(5):
            h=.516+.882*(.5+.5*cos(2.37*i+5.19*j))
            p=u+(j-2)*.166
            tube('Sulur',(p,10.103,4.174),(p+.116*sin(2*i+j),10.019,4.173-h),
                 .086,[F,L,'466247','374f39'][j%4],4,r2=.014)
    booth(1205.054,1.911)
    parking(1194.456,6.626,7,2.595)
    parked(1186.671,6.5,'b4babb')
    parked(1189.271,6.51,'d3d5d8')
    bikes(1195.722,6.7,8)
    bikes(1200.721,6.48,3)
    shade(1198.917,13.315)
    lantern(1196.183)
    bed(1198.852,3.491)
    ball(1184.224)
    signpost(1184.167,-2.394,'S')
    shade(1207.338,11.354)
    for i in range(7):
        a=i*2.397
        tube('Akar',(1207.338,-2.98,.748),(1207.338+1.158*cos(a),-2.98+.861*sin(a),.067),
             .154,'675042',5,r2=.039)
    cable(1186.167,1219.706,-.136,6.43)


def bosscha():
    site('bosscha',1209.7,1236.2,'Bosscha Space',1226.472,39)
    # Glazed two-storey annex with dark horizontal louvres and tenant directory.
    building('bosscha-barang',1215.215,7.73,10.731,28.71,7.733,'48493e')
    dark_glass(1214.695,7.683,1.749,9.174,3.391,7)
    dark_glass(1214.693,7.683,5.76,9.174,3.046,6)
    for z in [3.736,7.74]:
        block(1215.186,7.294,z,10.853,1.447,.29,'999987')
        block(1215.186,6.545,z,10.888,.086,.115,INK)
    block(1219.962,7.589,5.42,1.126,.377,4.437,D)
    for i in range(17):
        block(1219.966,7.356,3.865+.217*i,1.139,.225,.067,K)
    block(1216.748,7.341,3.953,4.953,.095,.476,'d0c8b4')
    label('BOSSCHA',1216.739,7.265,3.962,3.767,.29,G,FINE)
    parked(1212.193,4.424,'eeede8',.202,4.03)
    with facing(1218.797,.695,0,-.789):
        block(0,0,1.746,.752,.467,3.562,'434944')
        block(0,0,2.732,1.525,.53,2.564,'b84628')
        block(0,-.296,2.439,1.391,.087,1.846,PINE)
        for i,t in enumerate(['BOSSCHA','Tea & Resto','Meeting Room','Co-working','Salon','Parkir']):
            label(t,0,-.355,3.621-i*.364,1.19,.158,IVORY,NARROW)
    solid(1218.797,.695,1.153,1.193)
    x=1228.43
    building('bosscha',x,8.218,14.591,26.362,4.212,IVORY,CLAY)
    roof(x,13.156,4.366,15.737,15.126,4.341,'794b3e')
    roof(x+4.219,9.747,4.321,6.217,7.634,2.279,CLAY)
    block(x,7.766,.174,14.688,1.174,.335,'878379')
    solid(x,7.766,14.699,1.174)
    for u in [1222.593,1227.518,1231.32,1233.571]:
        dark_glass(u,8.163,1.937,2.12,1.799,3,WALNUT)
    dark_glass(1225.068,8.166,1.636,1.678,2.589,2,WALNUT)
    for u in [1221.446,1224.074,1226.171,1228.79]:
        block(u,6.616,1.855,.325,.417,3.594,IVORY)
        solid(u,6.616,.32,.443)
    for u in [1222.752,1227.483]:
        rail(u,6.622,.231,2.569,7)
        solid(u,6.622,2.591,.269)
    block(x,7.083,3.088,14.987,1.817,.16,INK)
    block(x,6.268,3.553,14.65,.217,.794,'353638')
    letters('BOSSCHA SPACE',1225.04,6.136,3.58,7.357,.621,ICE,'times.ttf',.034,finish='Satin')
    letters('TEA & RESTO',1231.1,6.136,3.501,4.082,.302,IVORY,FINE)
    parking(x,3.663,5,2.658)
    tube('Bendera',(1220.972,7.156,0),(1220.972,7.156,7.884),.043,S,6)
    for i,c in enumerate([R,ICE]):
        graphic('Merah putih',7.107,[(1220.972,7.825-i*.348),(1219.73,7.451-i*.348),
                (1219.73,7.103-i*.348),(1220.972,7.477-i*.348)],c)
    tree(1215.144,-2.926,10.44)
    tree(1231.928,-3.096,11.169)
    bed(1215.142,2.324)
    bed(1231.891,1.562)
    lantern(1216.874)
    signpost(1234.442,-3.274,'P')
    ball(1229.054)
    ball(1235.576)
    cable(1219.706,1243.013,-.136,6.43)


def flower_board(x,y,i):
    # Congratulatory flower boards resting on two timber legs.
    for u in [-.72,.72]:
        box('Kaki papan',x+u,y,.777,.076,.067,1.606,T,lean=(0,.152))
    block(x,y,1.12,2.171,.098,1.084,[R,'832345','913c2e'][i%3])
    block(x,y-.061,1.05,2.076,.044,.401,'ffe793' if i%2 else 'ffdcb7')
    label('Selamat & Sukses',x,y-.096,1.419,1.784,.195,'ffdc51','georgiai.ttf')
    label('GRAND OPENING',x,y-.094,1.06,1.65,.213,R,NARROW)
    for j,u in enumerate(row(x,2.446,17)):
        h=1.62+.372*cos((u-x)*1.47)
        disc('Bunga',u,y-.087,h,.104,.124,[A,R,'ff8c38','f6d842'][(j+i)%4],6)
    solid(x,y,2.152,.258)


def palais():
    site('palais-dago',1236.2,1261.4,'Palais Dago Hotel',1256.54,41)
    building('palais-dago',1248.862,11.738,24.147,11.422,8.81,'f2ebde',TILE)
    roof(1248.844,23.373,8.956,24.896,26.41,3.361,'665952')
    building('palais-chambres',1248.747,23.16,23.551,16.539,13.19,'e4dfd5')
    for u in row(1248.747,22.884,10):
        dark_glass(u,23.126,11.036,1.433,1.932,2,H)
    # Rounded glazed stair tower, tall balcony and circular porte-cochere.
    x,y=1241.285,11.581
    for u in [1240.397,1247.739,1256.982]:
        dark_glass(u,11.646,2.199,6.873 if u!=1256.982 else 7.194,3.798,7,WALNUT)
    for z in [4.327,8.617]:
        block(1249.491,11.37,z,23.213,1.379,.271,IVORY)
    dark_glass(1247.822,11.617,6.462,8.318,3.801,9,H)
    block(1248.035,10.788,8.341,8.161,.964,.621,'97544a')
    block(1247.84,10.454,4.094,8.6,2.633,.553,'934439')
    for u in [1244.551,1245.151,1250.21,1250.81]:
        column(u,9.456,3.892,.179,'d2b695')
    for u in [1248.751,1253.855,1258.882]:
        column(u,10.262,4.587,.204,ICE)
    for i in range(16):
        a=-pi/2+i*pi/16
        b=a+pi/16
        def at(t,r,z):
            return x+r*sin(t),y-r*cos(t),z
        for z,d,r,c in [(4.121,.46,2.722,IVORY),(6.468,4.191,2.257,ICE if i<4 or i>=12 else G),
                        (8.611,.449,2.585,ICE),(8.889,.103,2.633,'dcdcd3')]:
            verts=[pos(*at(t,s,z+v*d)) for v in [-.5,.5] for t,s in [(a,r),(b,r),(b,.01),(a,.01)]]
            part('Rotunda',verts,[(0,1,5,4),(1,2,6,5),(3,0,4,7),(4,5,6,7),(3,2,1,0)],c)
        if 4<=i<=12:
            tube('Kusen',at(a,2.269,4.336),at(a,2.269,8.468),.069,W,5)
        for z in [4.689,4.981,5.359]:
            tube('Pagar',at(a,2.679,z),at(b,2.679,z),.038,ICE,6)
        if i%2==0:
            tube('Tiang',at(a,2.673,4.271),at(a,2.673,5.38),.043,ICE,6)
    steps(1238.348,9.821,4.312,1.91,24,.274)
    for s in [-1,1]:
        u=1238.348+s*.929
        tube('Balok tangga',(u,3.138,.124),(u,9.82,4.303),.155,IVORY,4)
        for i in range(23):
            p=3.386+i*.273
            z=.179*(i+1)
            tube('Langkan tangga',(u,p,z),(u,p,z+.97),.096,IVORY,6,r2=.057)
        tube('Susuran',(u,3.099,1.008),(u,9.848,5.428),.147,ICE,8)
    rail(1241.616,8.904,4.26,4.268,12)
    rail(1244.836,8.898,4.251,2.113,7)
    rail(1250.332,8.898,4.251,2.113,7)
    block(1247.565,9.789,4.01,8.207,2.421,.881,'a64f44')
    block(1247.565,8.474,4.071,3.653,.289,1.182,'8e887d')
    block(1247.565,8.288,4.071,3.539,.093,1.098,'ebe4d3')
    for i,t in enumerate(['PALAIS','DAGO','HOTEL']):
        letters(t,1247.748,8.219,4.4-i*.316,1.931-i*.202,.239,NAVY,'georgiai.ttf')
    for i in range(2):
        for j in range(2):
            block(1246.268+.195*i,8.218,3.82+.496*j,.161,.048,.453,NAVY)
    block(1256.152,11.12,6.952,8.873,1.664,4.323,IVORY)
    dark_glass(1256.152,10.237,6.952,8.784,4.219,10,H)
    block(1256.15,11.014,9.204,9.232,2.501,.213,IVORY)
    block(1256.15,10.224,4.601,9.259,1.027,1.227,ICE)
    for v in [5.603,6.71,7.826]:
        block(1256.15,10.112,v,8.841,.124,.059,H)
    letters('iganaga',1256.131,9.631,4.912,5.296,.775,'cc382d','georgiab.ttf',.025)
    letters('BREAKFAST · LUNCH · DINNER',1256.112,9.627,4.246,5.038,.274,'aa3229',NARROW)
    for i,u in enumerate([1242.311,1246.561,1248.937,1253.317,1255.613,1259.419]):
        flower_board(u,8.071 if i<3 else 8.723,i)
    parked(1254.612,5.572,'303538',1.553,4.654)
    parked(1241.127,1.998,'c3c1bc',1.631)
    booth(1237.758,1.473,True)
    # Pavement vendor and folded parasol ribs.
    block(1236.068,1.327,.492,1.119,.693,.883,'dfddc9')
    tube('Payung',(1236.086,1.306,0),(1236.086,1.306,2.078),.043,S,6)
    for i in range(10):
        vs=[pos(1236.086+1.124*cos(a*tau/10),1.306+1.124*sin(a*tau/10),1.926) for a in (i,i+1)]
        vs.append(pos(1236.086,1.306,2.31))
        part('Kain',vs+vs,[(0,1,2),(5,4,3)],'615994' if i%2 else '8277aa')
    solid(1236.08,1.326,1.13,.7)
    for u in [1236.713,1238.684,1259.443]:
        cone(u,.152)
    bed(1246.23,8.749)
    shade(1242.54,11.918)
    bench(1252.923,-3.429)
    cable(1243.013,1268.171,-.136,6.43)


def derma():
    site('adc-dago',1261.4,1273.833,'Aesthetic Derma Centre',1267.148)
    x=1267.718
    building('adc-dago',x,8.87,11.851,19.271,7.696,'626364')
    dark_glass(x,8.82,1.803,11.041,3.312,9,'827971')
    # Perforated grey screen folding up and away from the entrance.
    for i in range(17):
        z=3.29+i*.258
        y=7.784+i*.058
        block(x,y,z,11.757,.232,.264,'666a6b' if i%2 else '737877')
        for u in row(x+.134*(i%2),11.596,33):
            panel('Lubang roster',u,y-.124,z,.17,.091,'454b4d')
    letters('adc',1265.345,7.712,3.992,1.949,.683,H,FINE)
    letters('AESTHETIC DERMA CENTRE',1269.069,7.715,4.019,5.176,.242,W,FINE)
    booth(1262.552,1.435)
    label('KLINIK UTAMA',1262.553,.279,2.164,1.586,.164,NAVY,NARROW)
    block(1273.198,.934,2.091,.816,.733,4.268,IVORY)
    block(1273.198,.909,4.713,.882,.791,1.246,K)
    label('adc',1273.195,.482,4.845,.787,.387,H,FINE)
    for i,t in enumerate(['AESTHETIC','DERMA','CENTRE']):
        label(t,1273.196,.55,3.671-.31*i,.68,.153,K,NARROW)
    solid(1273.198,.934,.813,.733)
    parking(1268.725,5.791,3)
    parked(1271.345,5.8,'333637',-.113)
    plant(1264.151,2.887,1.673)
    plant(1264.362,1.24,1.312)
    shade(1270.537,12.148)
    lantern(1272.061)
    ball(1273.019)
    cable(1268.171,1288.67,-.136,6.43)


def boven():
    site('boven',1273.833,1286.5,'Boven Coffee',1276.822)
    x=1280.25
    building('boven-ruko',1283.537,.815,5.266,10.85,6.799,'403f40')
    building('boven-belakang',1280.218,11.66,12.053,18.177,7.796,'d7cbb9')
    block(x,5.838,3.767,12.282,11.447,.27,'363638')
    block(x,6.613,5.478,12.041,10.001,3.407,'373537')
    dark_glass(1278.216,1.578,5.193,7.104,2.631,7)
    # Thin canopy pitches down to the right, exposing the steel frame at left.
    for z,c in [(7.515,'464644'),(7.623,'aaa99c')]:
        pts=[pos(x+s*6.392,y,z-s*.845) for s,y in [(-1,.026),(1,.026),(1,12.51),(-1,12.51)]]
        part('Kanopi miring',pts,[(0,1,2,3)] if z>7.6 else [(3,2,1,0)],c)
    for u in [1274.417,1278.747,1280.969,1286.163]:
        h=7.54-(u-x)*.132
        block(u,.318,(h+3.846)/2,.118,.128,h-3.846,GRAPHITE)
        if u!=1278.747:
            block(u,.318,1.916,.226,.317,3.861,'343132')
            solid(u,.318,.246,.336)
    for y in row(5.783,11.246,5):
        block(1274.317,y,1.364,.093,.106,2.766,K)
    for h in [.21,1.356,2.72]:
        block(1274.317,5.784,h,.125,11.228,.089,K)
    solid(1274.317,5.783,.133,11.246)
    for u in row(1276.585,4.143,28):
        block(u,.459,5.982,.095,.097,3.372,'312d2b')
    block(1283.306,.278,6.323,5.441,.246,1.265,'64615c')
    block(1283.291,.125,5.624,5.522,.133,.103,'b6ae9c')
    for z in [4.058,5.211]:
        block(x,.178,z,12.211,.138,.092,K)
    for u in row(x,12.043,60):
        block(u,.196,4.654,.027,.04,1.114,K)
    for i in range(6):
        block(x,.176,4.206+i*.176,12.179,.048,.022,'242b2e')
    # High walkway left open beneath the upper floor. Snack stall at street edge.
    block(x,.129,3.661,12.3,.279,.721,'333332')
    block(1276.424,-.05,3.649,1.668,.131,.458,W)
    label('CUANKI',1276.417,-.133,3.664,1.533,.336,'469250',NARROW)
    block(1278.782,-.048,3.654,1.831,.132,.456,W)
    label('BOVEN',1278.782,-.135,3.712,1.539,.221,K,'times.ttf')
    label('COFFEE HOUSE',1278.782,-.135,3.493,1.244,.091,K,NARROW)
    for s in [1,-1]:
        disc('Logo Boven',1278.782,-.111+s*.011,4.218,.41+s*.038,.556+s*.042,ICE if s==1 else D)
    for h in [4.129,4.296,4.463]:
        block(1278.78,-.137,h,.436,.022,.051,ICE)
    for i in range(12):
        a=tau*i/12
        graphic('Surya',-.161,[(1280.749+.478*cos(a+t),4.116+.478*sin(a+t))
                for t in [-.22,.22]]+[(1280.749+.799*cos(a),4.116+.799*sin(a))],S)
    disc('86',1280.749,-.169,4.116,.567,.567,INK)
    label('86',1280.749,-.181,4.11,.598,.478,'ffe793',NARROW)
    dark_glass(1283.509,.786,1.24,4.618,2.319,4,WALNUT)
    block(1283.718,.474,.606,3.702,.674,1.18,'bd722b')
    for u in [1281.811,1285.62]:
        block(u,.196,1.433,.164,.168,2.879,'d18b34')
    block(1283.539,.238,3.021,5.156,.453,1.122,'f5b659')
    label('DeBunzi Risol',1283.54,-.017,3.235,4.792,.426,'68291c',SERIF)
    label('SPICY HONEY   ·   MOZZARELLA',1283.537,-.02,2.724,4.072,.227,R,NARROW)
    solid(1283.577,.52,3.963,.617)
    parked(1277.053,7.781,'3e4144')
    bikes(1279.886,8.139,2)
    tree(1285.794,-2.544,8.953)
    bed(1285.441,1.815)


def edu_logo(x,y,z,r):
    # Hexagon split into three facets, also used on the tower.
    for i,c in enumerate(['eaca82','243766','b94739']):
        a=pi*(1+2*i)/3
        pts=[(x,z)]+[(x+r*cos(a+t*pi/3),z+r*sin(a+t*pi/3)) for t in [-1,0,1]]
        graphic('EduPlex',y,pts,c)


def eduplex():
    site('eduplex',1286.5,1310.2,'EduPlex',1304.491,44)
    x=1291.044
    building('ayam-kukus-priangan',x,.754,8.837,8.076,3.854,'eee6d2',TILE)
    roof(x,4.795,3.913,9.174,8.741,2.735,TILE)
    dark_glass(x,.705,1.567,6.616,2.621,6,'775d41')
    block(x,.406,3.167,9.127,.927,.11,'afbf92')
    for u in row(x,9.077,45):
        block(u,.321,3.237,.044,.739,.052,'e1d9b9')
    block(x,.227,4.149,8.971,.204,1.709,'194532')
    disc('Cap',1287.669,.104,4.151,.704,.707,'e2e7cc')
    # Hen silhouette on the green fascia.
    graphic('Ayam',.081,[(1287.22,3.964),(1287.36,4.141),(1287.56,4.224),(1287.548,4.465),
            (1287.425,4.587),(1287.617,4.562),(1287.651,4.686),(1287.751,4.575),
            (1287.827,4.649),(1287.865,4.481),(1288.095,4.326),(1287.873,4.338),
            (1287.795,4.239),(1287.935,4.018),(1287.938,3.899),(1287.815,3.678),
            (1287.449,3.644)],PINE)
    disc('Mata',1287.771,.059,4.452,.044,.044,W,8)
    letters('AYAM KUKUS PRIANGAN',1292.338,.096,4.484,6.749,.477,'faf1d2',SERIF)
    letters('Kepulan Hangat, Rempah Memikat',1292.336,.096,3.987,5.156,.244,'eee6c7','georgiai.ttf')
    label('JL. IR. H. JUANDA NO. 84   BANDUNG',1292.35,.096,3.577,5.264,.139,IVORY,NARROW)
    block(x,.248,2.396,5.908,.115,1.166,'302e2a')
    label('SARAPAN BARU',1290.143,.164,2.577,3.388,.447,'fbd061',NARROW)
    label('07.00  –  10.00',1290.124,.163,2.071,2.774,.213,W)
    for u in [1292.341,1293.308]:
        disc('Piring',u,.177,2.384,.469,.419,'f9e9c5')
        disc('Nasi',u,.157,2.4,.334,.323,'b17533')
        for t in range(6):
            disc('Lauk',u+.262*sin(t),.137,2.404+.172*cos(t),.082,.068,[F,A,R][t%3],7)
    for i,u in enumerate(row(x,6.542,5)):
        plant(u,.262,.722+.26*cos(i))
    solid(x,.321,6.594,.528)
    cone(1295.735,.329)
    # Nested roofs on a low pavilion. The taller louvered school is set well back.
    building('eduplex',1299.706,6.97,12.693,14.89,4.022,'e3d8c1','534d45')
    roof(1299.803,13.561,4.166,13.716,15.377,4.553,'564d46')
    dark_glass(1300.58,6.926,1.993,10.75,3.82,9)
    block(1300.37,6.643,3.576,11.664,1.718,.311,GRAPHITE)
    block(1300.37,5.783,3.812,11.674,.109,.104,'b9babc')
    for u in [1296.153,1303.636]:
        column(u,6.044,3.44,.116,G)
    letters('EduPlex',1300.713,5.582,4.433,6.629,1.09,'fff8e5','segoeuib.ttf',.052)
    letters('EduPlex',1300.71,5.503,4.43,6.415,1.003,'385888','segoeuib.ttf',.044,finish='Satin')
    edu_logo(1296.537,5.468,5.092,1.012)
    building('eduplex-tower',1301.313,21.986,16.477,21.289,14.198,'afb4ac','504b45')
    roof(1301.376,32.299,14.338,18.158,22.859,3.673,'5e554f')
    dark_glass(1301.332,21.939,9.588,15.758,8.978,6,H)
    for z in [6.932,10.263,13.829]:
        block(1301.351,21.755,z,16.751,.721,.207,'d0d0ca')
    for i in range(30):
        block(1301.35,21.319,7.798+i*.201,16.565,.113,.091,'c0c2b5')
    edu_logo(1299.049,21.149,11.569,1.179)
    letters('EduPlex',1303.527,21.113,11.526,6.62,1.183,NAVY,FINE)
    block(1308.585,1.6,2.381,.153,.144,4.831,K)
    disc('EduLab',1308.598,1.428,4.247,.842,.842,'212937')
    disc('EduLab',1308.598,1.412,4.247,.753,.753,'f5cb28')
    label('edulab',1308.585,1.389,4.255,1.209,.379,K,'calibri.ttf')
    solid(1308.585,1.602,.191,.18)
    for i in range(5):
        with facing(1309.804,3.634+1.973*i,0,-pi/2):
            block(0,0,1.794,1.955,.152,3.496,IVORY)
            block(0,-.081,3.133,1.924,.064,.706,[A,B,F,R,N][i])
            label('EDULAB',0,-.139,3.123,1.623,.309,W)
            for j in range(4):
                block(0,-.103,2.281-.31*j,1.42,.056,.129,STEEL)
    solid(1309.804,7.573,.218,9.851)
    parking(1299.411,3.162,2)
    parked(1298.077,3.109,'f4f1dc',pi,4.787)
    cone(1305.131,3.66)
    tree(1308.174,14.146,8.329)
    leaves(1308.174,14.146,6.033,2.379,2.625)
    tree(1290.337,14.661,12.315)
    leaves(1290.337,14.661,9.497,4.697,3.988)
    lantern(1306.622)
    cable(1288.67,1316.315,-.136,6.43)


def dago82():
    site('dago-82',1310.2,1329.5)
    x=1319.699
    building('dago-82',x,7.718,15.734,17.325,4.154,'faf3db',CLAY)
    roof(x,15.648,4.247,17.234,18.513,4.506,'734937')
    for u in [1315.274,1319.281,1323.489]:
        dark_glass(u,7.664,2.036,3.696,2.111,5,WALNUT)
        for v in row(u,3.559,5):
            block(v,7.65,3.701,.175,.196,.176,G)
    palm(1326.594,6.935,10.453)
    # White chevron fence, gates, globe lights and the house number.
    for a,b,n in [(1310.361,1314.906,2),(1314.906,1325.315,4),(1325.315,1329.278,2)]:
        solid((a+b)/2,.263,b-a,.327)
        for u in row((a+b)/2,b-a,n):
            w=(b-a)/n
            block(u,.298,1.125,w-.052,.062,2.151,'d7dcd9')
            for z in [.136,.394,.603,1.515,1.77,2.11]:
                block(u,.209,z,w-.026,.076,.058,ICE)
            for s in [-1,1]:
                for i in range(5):
                    h=.619+i*.14
                    tube('Pagar putih',(u,.172,h+.244),(u+s*(w*.5-.044),.172,h),.027,ICE,5)
            block(u,.165,1.024,.048,.057,.802,W)
            block(u+w/2,.209,1.138,.116,.168,2.347,ICE)
    for u in [1310.361,1314.906,1325.315,1329.278]:
        block(u,.227,1.181,.417,.475,2.432,'868986')
        block(u,.215,2.356,.473,.506,.151,GRAPHITE)
        globe(u,.215,2.562,.151)
    block(1314.905,-.046,2.031,.372,.087,.315,'803f31')
    label('82',1314.904,-.11,2.026,.276,.206,ICE)
    block(1320.104,-.279,.181,10.228,.498,.317,'5f645b')
    for u in row(1320.104,10.208,15):
        plant(u,-.249,.757,.309,False)
    tree(1318.378,-2.913,11.807)
    shade(1323.761,11.284)
    bed(1321.606,6.094)
    ball(1316.724)
    tube('Rambu',(1316.961,-3.096,0),(1316.961,-3.096,3.145),.042,S,7)
    with facing(1316.961,-3.104,2.945,-.862):
        disc('Rambu',0,0,0,.399,.399,ICE)
        disc('Sepeda',0,-.009,0,.376,.376,B)
        for u in [-.162,.162]:
            disc('Roda',u,-.02,-.083,.123,.123,W,12)
            disc('Ban',u,-.028,-.083,.099,.099,B,12)
        for a,b in [((-.162,-.083),(-.052,.119)),((-.052,.119),(.162,-.083)),
                    ((-.162,-.083),(.045,-.083)),((.045,-.083),(.143,.155))]:
            tube('Sepeda',(a[0],-.041,a[1]),(b[0],-.041,b[1]),.013,ICE,4)
        block(0,0,-.604,.678,.065,.365,W)
        label('JALUR SEPEDA',0,-.043,-.603,.626,.108,D,NARROW)
    solid(1316.961,-3.096,.154,.154)
    cable(1316.315,1341.793,-.136,6.43)


def asri():
    site('asri-dago',1329.5,1342)
    x=1335.765
    building('asri-dago',x,7.987,11.603,21.113,12.812,'b7bbba')
    dark_glass(x,7.945,1.87,10.595,3.498,8,'626666')
    block(x,7.764,7.896,11.693,.492,9.316,'c8cbca')
    block(x,7.483,11.996,11.882,1.18,1.798,'d7dad8')
    for s in [-1,1]:
        block(x+s*5.627,7.433,7.393,.668,1.092,8.011,'d1d3d1')
    for i in range(7):
        block(x+(i-3)*1.585,6.879,11.998,.017,.038,1.748,'969c9d')
    for z in [3.618,6.333,9.564]:
        block(x,7.498,z,10.714,.063,.036,'919896')
    block(x-2.359,7.064,3.626,6.421,2.142,.539,'858886')
    block(x-2.461,7.296,1.735,3.872,1.358,3.258,'535963')
    dark_glass(x-2.456,6.59,1.548,2.637,2.549,2,'447187')
    steps(x-2.456,6.615,.403,3.949,3)
    solid(x-2.461,7.296,3.872,1.358)
    disc('Medali',1339.126,7.459,9.021,.668,.601,'a69675')
    disc('Medali',1339.126,7.433,9.021,.572,.515,'53627b')
    graphic('Teratai',7.389,[(1338.682,9.2),(1339.037,8.973),(1339.108,9.421),(1339.253,8.984),
            (1339.567,9.179),(1339.317,8.753),(1338.888,8.753)],'c8b28d')
    letters('asri',1338.423,7.44,8.057,2.206,.795,'435977','georgiai.ttf',.021)
    for u in row(x,11.805,6):
        block(u,3.659,.021,.052,7.281,.015,'515c43')
    for y in [1.33,3.447,5.484]:
        block(x,y,.021,11.809,.059,.012,'56574e')
    for u in [1330.177,1341.364]:
        tree(u,4.55,6.731)
        plant(u,.64,1.603)
    fence(1329.617,1335.414,'292f33',D,True,.223)
    fence(1340.86,1341.89,'292f33',D,True,.223)
    lantern(1331.435)
    ball(1330.762)

    site('dago-78',1342,1356)
    building('dago-78',1349.116,4.822,13.356,17.593,3.922,'d7d0ba',CLAY)
    roof(1349.122,12.563,4.086,13.865,19.048,3.891,'755341')
    dark_glass(1349.11,4.767,1.955,10.816,2.684,11,WALNUT)
    for j in range(9):
        t=j/9
        box('Carport',1349.026,1.441+3.33*t,2.906+.471*sin(t*pi),13.149,.417,.081,'605b50')
    fence(1342.103,1355.901,G,'9d9b8e')
    for u in row(1349.014,13.777,89):
        block(u,.161,1.449,.083,.107,1.755,'2c3935')
    block(1349.019,.162,2.341,13.895,.109,.105,G)
    for u in [1342.247,1355.74]:
        block(u,.299,1.191,.422,.546,2.54,W)
    shade(1346.324,12.181)
    leaves(1346.431,-3.027,3.507,.842,1.126)
    lantern(1351.708)
    cable(1341.793,1369.117,-.136,6.43)


def samsung():
    site('samsung-dago',1356,1374,'Samsung Dago',1365.619)
    building('samsung-dago',1364.999,10.516,17.064,18.562,9.326,'e4e0d9')
    dark_glass(1368.333,10.421,1.928,10.034,3.455,8,'3c3c36')
    block(1368.33,10.226,4.267,10.442,.842,1.548,'181c20')
    letters('SAMSUNG',1366.471,9.764,4.322,5.607,.608,ICE,'arialbd.ttf',.022,finish='Satin')
    block(1359.74,10.346,1.853,5.631,.352,3.339,NAVY)
    for i in range(35):
        block(1357.022+.157*i,10.138,1.798,.074,.089,3.129,'1c3652')
    block(1359.786,10.104,4.124,6.576,.358,1.313,'184989')
    block(1359.84,10.001,3.151,6.526,.384,.726,W)
    label('Applenesia',1359.777,9.888,4.097,4.537,.592,W,'calibrib.ttf')
    label('SERVICE   •   BATERAI   •   AKSESORIS',1359.793,9.776,3.145,5.939,.301,N,NARROW)
    for a,b in [(1356.353,1363.021),(1363.065,1373.544)]:
        block((a+b)/2,10.036,7.203,b-a,.418,4.387,'f1f1ed')
    label('iPHONE RUSAK?',1359.743,9.775,8.716,4.953,.409,K,NARROW)
    label('SERVICE DI APPLENESIA AJA!',1359.757,9.77,8.113,5.764,.332,'c8542e',NARROW)
    for i,u in enumerate([1357.653,1358.991,1360.331,1361.679,1364.787,1366.426]):
        r=1 if i<4 else 1.417
        z=6.314 if i<4 else 7.157
        block(u,9.732,z,1.023*r,.126,2.023*r,('627c91','cab496','334e60','a09c8f',INK,'a5a8b6')[i])
        for j in range(3):
            disc('Lensa',u-.33*r,9.623,z+.709*r-j*.26*r,.109*r,.109*r,'172534',10)
    letters('The all-new',1370.224,9.758,7.876,3.543,.413,INK,'calibri.ttf')
    letters('Galaxy Z Fold',1370.225,9.758,7.069,4.638,.612,INK,'calibrib.ttf')
    for u in row(1365,16.87,6):
        tube('Lampu',(u,10.14,9.347),(u,8.877,9.848),.037,STEEL,5)
        block(u,8.884,9.838,.349,.231,.081,D)
    for u,word,h in [(1356.791,'Applenesia',4.933),(1373.398,'SAMSUNG',5.553)]:
        block(u,.678,h/2,.117,.151,h,K)
        with facing(u,.678,h,-.838):
            c,ink=(ICE,K) if h<5 else (K,ICE)
            block(0,0,0,1.646,.23,1.543,c)
            label(word,0,-.128,-.269,1.499,.313,ink,'calibrib.ttf')
            if h<5:
                for i in range(3):
                    block(i*.083-.082,-.131,.297,.076,.032,.303+.141*i,D)
        solid(u,.678,.237,.237)
    for i in range(5):
        tube('Marka',(1369.814,1.671+i*1.594,.023),(1373.546,.328+i*1.594,.023),.032,GOLD,4)
    parked(1371.49,7.286,'e7e8df',1.227)
    bikes(1359.191,8.422,4)
    shade(1358.371,10.907)
    bed(1358.436,1.929)
    cable(1369.117,1396.973,-.136,6.43)


def jabarano():
    site('dago-paviliun',1374,1394.5)
    building('dago-paviliun',1380.18,9.363,11.929,16.909,3.869,'dbd3c5','54463f')
    roof(1380.152,16.257,3.979,12.047,18.381,3.516,'56443c')
    dark_glass(1380.269,9.314,1.839,10.857,2.812,9,WALNUT)
    block(1380.163,7.066,3.735,12.038,.251,.327,'335048')
    for u in row(1380.218,13.867,5):
        column(u,7.118,3.655,.096,'394c46')
    building('dago-paviliun-baru',1390.122,7.656,7.854,16.892,6.321,'e9e8e1')
    dark_glass(1390.055,7.572,1.864,7.02,2.798,4)
    block(1390.218,7.031,3.488,8.072,2.372,.224,GRAPHITE)
    block(1390.953,6.658,5.276,6.666,.176,3.486,G)
    # The folded screen has alternating grey and ivory aluminium strips.
    for i in range(4):
        u=1388.47+1.644*i
        s=-1 if i%2==0 else 1
        for j in range(6):
            h=4.15+j*.419
            pts=[pos(u+t*.787,6.518,h+s*t*.546+v) for t,v in
                 [(-1,0),(1,0),(1,.221),(-1,.221)]]
            part('Kisi zigzag',pts,[(0,1,2,3)],['b3b6af','e4d9c7','737b78'][j%3])
        block(u-.819,6.417,5.327,.115,.26,3.548,K)
    for y in [6.193,14.81]:
        tube('Lis',(1385.416,y,7.744),(1394.243,y,6.974),.112,'363638',4)
    v=[pos(u,y,h) for u,h in [(1385.416,7.744),(1394.243,6.974)] for y in [6.105,24.743]]
    part('Atap miring',v+v,[(0,2,3,1),(5,7,6,4)],'555553')
    fence(1374.123,1385.861,'4d473d','796957')
    fence(1385.933,1394.193,'514d40','676357',True)
    for u in [1374.4,1385.821,1394.111]:
        block(u,.304,.281,.839,.467,.576,'ac9e87')
    ball(1391.956)
    lantern(1393.51)

    site('jabarano',1394.5,1418.5,'Jabarano Coffee',1398.624,43)
    building('jabarano',1406.511,9.576,22.889,31.738,3.904,'e7e1ce',SLATE)
    roof(1406.382,17.227,4.048,18.583,17.442,3.708,'54473d')
    roof(1411.788,23.284,4.128,11.676,12.77,3.957,TILE)
    dark_glass(1406.569,9.511,1.954,22.232,3.679,16,'473832')
    block(1405.968,8.348,3.734,22.712,3.982,.408,'454440')
    block(1405.969,6.421,3.623,22.79,.239,.666,IVORY)
    for u in [1395.267,1399.522,1407.487,1412.538,1416.831]:
        block(u,6.973,1.743,.239,.215,3.431,'b0a78e')
        solid(u,6.973,.235,.225)
    letters('JABARANO COFFEE',1403.571,6.262,4.193,8.99,.667,'514539','georgiab.ttf',.038)
    letters('JABARANO COFFEE',1403.534,6.198,4.233,8.95,.637,'f8eedc','georgiab.ttf',.034,finish='Satin')
    # Copper-red chameleon curling around the first letter.
    u,y,z=1398.121,6.203,4.2
    disc('Kepala',u+.342,y,z+.302,.244,.238,'b5332d')
    disc('Mata',u+.377,y-.018,z+.348,.085,.089,IVORY)
    disc('Mata',u+.388,y-.025,z+.36,.049,.051,K)
    graphic('Badan',y,[(u+.36,z+.11),(u+.191,z+.449),(u-.287,z+.355),(u-.629,z-.161),
                     (u-.491,z-.268),(u-.113,z+.062),(u+.087,z+.024)],'ad2825')
    for t in [-.384,-.096,.148]:
        tube('Kaki',(u+t,y,z+.136),(u+t+.152,y,z-.157),.066,R,5)
    for i in range(15):
        def curl(t):
            a=2.387+t*.368
            return u-.586+(.345-.018*t)*cos(a),y,z-.41+(.345-.018*t)*sin(a)
        tube('Ekor',curl(i),curl(i+1),.061-i*.0026,'b32e25',5)
    block(1412.788,7.937,4.411,7.739,.498,1.402,'382e2a')
    letters('sarae',1411.659,7.631,4.408,2.918,.623,'f4e5c5','georgia.ttf')
    letters('bakery',1414.431,7.631,4.297,1.92,.323,'f4e5c5','georgia.ttf')
    for i,t in enumerate(['JABARANO','COFFEE ROASTER','PASTRY & FOOD','MEETING ROOM','WORKING SPOT','S A R A E','MUSHALA']):
        with facing(1395.824,.844,0,-.559):
            h=4.151-i*.386
            block(0,0,h,1.831,.111,.351,'394d80')
            letters(t,0,-.069,h,1.506,.148,IVORY,NARROW)
    block(1395.824,.848,2.129,.159,.106,4.39,INK)
    solid(1395.824,.848,1.193,.566)
    parking(1404.706,3.904,6,2.569)
    for i,u in enumerate(row(1404.706,15.414,6)):
        parked(u,3.899-.162*cos(i*1.7),['a5abae','303538','1c2027','ecebe8','ecedee','565756'][i],.022*sin(i),4.315)
    # Three freestanding rounded screens facing into the terrace.
    for i in range(3):
        with facing(1417.337,1.445+2.426*i,0,-pi/2):
            block(0,0,2.057,2.294,.478,4.122,IVORY)
            for j in range(14):
                a,b=j*pi/14,(j+1)*pi/14
                p=[pos(1.139*cos(t),v,4.101+1.188*sin(t)) for v in [-.244,.244] for t in [a,b]]
                part('Busur',p,[(0,2,3,1)],W)
                for r in [.921,1.112]:
                    tube('Profil',(r*cos(a),-.267,4.109+r*sin(a)),(r*cos(b),-.267,4.109+r*sin(b)),.067,W,6)
            disc('Dinding',0,-.235,4.079,1.142,1.162,IVORY)
            for t in [-1.107,-.923,.923,1.107]:
                block(t,-.261,2.054,.084,.079,4.111,W)
    solid(1417.337,3.884,.521,7.088)
    block(1414.148,2.382,.43,.752,4.407,.846,'635e54')
    solid(1414.148,2.382,.76,4.402)
    for v in row(2.383,4.402,7):
        leaves(1414.151,v,.94,.649,.456)
    terrace(1415.709,4.395)
    palm(1416.793,7.664,8.164)
    palm(1417.692,9.09,10.209)
    tree(1394.471,16.256,10.928)
    leaves(1394.471,16.256,8.909,3.143,3.564)
    palm(1413.987,6.758,9.478)
    shade(1396.969,11.955)
    cone(1396.361,1.465)
    cone(1413.335,.559)
    cable(1396.973,1423.131,-.136,6.43)


def traveller(x,y):
    # Upright fan of long banana leaves, each with a curved spine and folded blades.
    for i in range(17):
        a=-1.014+i*.127
        length=5.654+.871*sin(i*3.71)
        d=.493*sin(i*2.379)
        def spine(t,r):
            return (x+length*t*sin(a)*.74+r*cos(a),
                    y+d*t*1.683+abs(r)*.662-.87*t**4,
                    .192+length*t*cos(a)-r*sin(a)-.619*t**6)
        tube('Pelepah',spine(0,0),spine(.536,0),.073,'526733',6,r2=.042)
        p=[pos(*spine(.435+j*.0941,r*.361*sin(pi*(j+.1)/6.2))) for j in range(7) for r in [-1,0,1]]
        f=[(k,k+1,k+4,k+3) for k in range(18) if k%3!=2]
        part('Daun',p+p,f+[tuple(v+len(p) for v in face[::-1]) for face in f],
             ['386134','627937','2c552f','74852f'][i%4])
    solid(x,y,1.046,1.014)


def stripes(x,y,z,k,c):
    for i in range(3):
        u=x+k*(i-.854)*.369
        h=k*(.326+i*.293)
        graphic('Tiga garis',y,[(u,z),(u+.311*k,z),(u+.31*k-h*.492,z+h),(u-h*.492,z+h-.136*k)],c)


def outlet():
    site('east-indies',1418.5,1449.75,'Adidas Outlet · East Indies',1433.195,39)
    x=1433.504
    # Two nested steep pitched roofs flanking a deep timber porch.
    building('adidas-outlet',x,10.482,17.328,17.468,4.612,'f4eedc',TILE)
    tiled_gable(x,9.645,4.592,17.349,18.922,8.116,'eee8d8','4d4644','504137')
    for i in range(26):
        t=(i+1)/27
        for s in [-1,1]:
            block(x+s*8.668*t,18.633,12.795-8.12*t,.068,18.618,.064,'433c39')
    for s in [-1,1]:
        block(x+s*8.39,10.021,3.826,.446,1.218,1.841,'e5e0c8')
    diamond(x,9.552,9.78,.361,'354647')
    stripes(x+.077,9.578,7.243,1.943,'948c7f')
    stripes(x,9.536,7.338,1.943,'d1d3cb')
    roof(x,9.891,4.646,16.117,6.361,1.967,'463e37')
    block(x,8.168,4.438,15.623,2.743,.273,'695444')
    for u in [x-5.227,x+5.227]:
        column(u,7.436,4.415,.226,IVORY)
    block(x,9.142,.284,15.741,2.924,.525,'68665a')
    solid(x,9.142,15.741,2.924)
    steps(x,7.674,.517,7.237,3)
    for i,u in enumerate(row(x,15.754,7)):
        block(u,10.338,2.143,2.251,.364,3.289,'684333')
        dark_glass(u,10.105,2.316,1.832,2.397,2,'724734')
        block(u,9.946,2.134,.076,.092,3.166,'775141')
        block(u+1.086,10.113,2.047,.174,.489,2.994,IVORY)
        if i in [1,2,4,5]:
            block(u-.538,9.991,2.331,.488,.081,1.999,'941f23')
            for j,letter in enumerate('SALE'):
                label(letter,u-.538,9.918,2.983-j*.432,.259,.334,IVORY,NARROW)
    block(x,9.731,3.966,13.331,.364,.602,'584b3d')
    stripes(x-.976,9.511,3.631,.804,ICE)
    letters('OUTLET',x+1.097,9.519,3.917,1.831,.459,ICE,NARROW,.023,finish='Lights')
    for u in [x-6.061,x+6.061]:
        block(u,6.768,.41,4.37,1.03,.773,'625c50')
        solid(u,6.768,4.37,1.03)
        for t in row(u,4.182,8):
            plant(t,6.823,1.044,.774,False)
    building('east-indies',1442.079,28.726,12.848,9.491,6.158,'e1d6bd',TILE)
    tiled_gable(1442.079,28.576,6.142,13.167,9.742,3.442,'eee4ce','524439','615049')
    dark_glass(1442.109,28.663,4.457,8.088,2.217,8)
    dark_glass(1442.109,28.663,1.447,9.718,2.826,5)
    for u in [1418.786,1449.464]:
        block(u,14.868,1.355,.25,29.698,2.762,'b7ae99')
        solid(u,14.868,.25,29.698)
        for v in row(14.863,27.924,8):
            block(u,v,1.36,.441,.321,2.893,'9b907a')
    bikes(1443.602,17.731,3)
    traveller(1424.419,5.819)
    traveller(1422.396,7.943)
    tree(1420.771,16.755,12.764)
    leaves(1420.771,16.755,9.297,3.412,3.611)
    palm(1420.317,3.497,8.779)
    palm(1420.082,9.226,7.145)
    for u in [1422.781,1448.015]:
        block(u,3.074,1.361,.091,.091,2.77,K)
        block(u,3.024,2.637,1.406,.107,.979,'ebdebc')
        label('EAST INDIES',u,2.959,2.397,1.268,.132,WALNUT,SERIF)
        diamond(u,2.938,2.839,.207,WALNUT)
        solid(u,3.074,.173,.173)
    with facing(1449.186,7.07,2.162,-pi/2):
        block(0,0,0,5.728,.151,.872,R)
        label('SALE   UP TO 70%',0,-.104,0,4.69,.626,ICE,NARROW)
    lantern(1430.46)
    bed(1444.295,3.161)
    cable(1423.131,1447.588,-.136,6.43)


def bca_logo(x,y,z,k=1):
    # Three leaves in a circle at the side facing the intersection.
    for r,c,d in [(1.042,NAVY,.0),(.962,ICE,.015)]:
        disc('Lingkaran',x,y-d,z,k*r,k*r,c,26)
    for i in [-1,0,1]:
        disc('Daun',x+i*k*.444,y-.025,z+k*(.425-.343*abs(i)),.283*k,.347*k,B,12)
        graphic('Tangkai',y-.032,[(x+k*(i*.453-.153),z+k*(.437-.389*abs(i))),
                (x+k*(i*.453+.153),z+k*(.437-.389*abs(i))),(x+k*(.083+i*.098),z-.637*k),
                (x+k*(-.072+i*.098),z-.637*k)],B)
    letters('BCA',x+3.587*k,y-.062,z,k*4.58,k*1.597,B,'arialbi.ttf',.054,finish='Satin')


def bca_shell():
    # The long roof follows Dago. The second wing turns towards the junction,
    # with a clipped east end and a valley at the back of the main ridge.
    edge=(BCA_X+BCA_WIDTH*cos(BCA_YAW), BCA_Y+BCA_WIDTH*sin(BCA_YAW))
    plan=[(BCA_LEFT,BCA_Y), (BCA_X,BCA_Y), edge, (1482.97,32.348),
          (1472.05,BCA_Y+BCA_DEPTH), (BCA_LEFT,BCA_Y+BCA_DEPTH)]
    n=len(plan)
    sides=[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    def extrusion(name,points,low,high,c):
        part(name,[pos(x,y,z) for z in (low,high) for x,y in points],
             [tuple(reversed(range(n))),tuple(range(n,2*n))]+sides,c)
    extrusion('BCA Juanda',plan,-.24,17.08,'c4ccc9')
    # The game and HUD use rotated rectangles for the two wings. Keep the
    # diagonal face on its own heading to leave the parking apron accessible.
    for i,d,key in [(0,BCA_DEPTH,'bca-juanda'),(1,7.3,'bca-finance'),
                    (2,6.4,'bca-timur'),(3,5.31,'bca-belakang')]:
        a,b=plan[i],plan[i+1]
        angle=atan2(b[1]-a[1],b[0]-a[0])
        lots[-1]['buildings'].append(dict(id=key,x=(a[0]+b[0]-sin(angle)*d)/2,
            back=round((a[1]+b[1]+cos(angle)*d)/2,3),width=round(hypot(b[0]-a[0],b[1]-a[1]),3),
            yaw=round(angle,6),depth=d,height=17.08,color='c4ccc9',roof='4d5056'))
    # Narrow glazed storeys and joint lines wrap around the end walls.
    for i in [2,3,4,5]:
        a,b=plan[i],plan[(i+1)%n]
        width=hypot(b[0]-a[0],b[1]-a[1])
        with facing((a[0]+b[0])/2,(a[1]+b[1])/2,0,atan2(b[1]-a[1],b[0]-a[0])):
            for u in row(0,width,ceil(width/1.51)):
                block(u,-.063,8.58,width/ceil(width/1.51)-.024,.145,16.998,'d1dada')
            for z in [4.92,8.553,13.923,16.879]:
                block(0,-.147,z,width,.032,.034,'a2adae')
            if i!=5:
                for z in [2.187,6.997,11.47]:
                    dark_glass(0,-.15,z,width-1.513,2.468,ceil(width/2),STEEL)
    # A recessed clerestory below a dark six-sided hip roof.
    inset=[(1453.63,11.56),(1479.9,11.56),(1487.12,24.03),
           (1482.71,31.21),(1472.29,24.6),(1453.63,24.6)]
    extrusion('Kaca atap',inset,17.075,17.949,G)
    eaves=[(1453.08,10.99),(1480.255,10.99),(1487.77,24.015),
           (1482.9,32.02),(1472.115,25.17),(1453.08,25.17)]
    extrusion('Talang metal',eaves,17.895,18.056,'4c545a')
    roof_pts=[(*p,18.05) for p in eaves]+[(1459.39,18.08,19.482),
              (1475.416,18.08,19.482),(BCA_CX-1.841*sin(BCA_YAW),BCA_CY+1.841*cos(BCA_YAW),20.145)]
    for j,face in enumerate([(0,1,7,6),(1,8,7),(1,2,8),(2,3,8),(3,4,8),(4,7,8),(4,5,6,7),(5,0,6)]):
        part('Atap BCA',[pos(*roof_pts[i]) for i in face],[tuple(range(len(face)))],
             ['393f48','30353d','414944','3a4149'][j%4])
    for i,j in [(0,6),(1,7),(1,8),(2,8),(3,8),(4,8),(4,7),(5,6),(6,7),(7,8)]:
        tube('Nok',roof_pts[i],roof_pts[j],.062,'72777e',6)


def bca():
    site('bca-juanda',1449.75,1488.457,'BCA Dago',1458.775,33)
    x=(BCA_LEFT+BCA_X)/2
    length=BCA_X-BCA_LEFT
    y=BCA_Y
    bca_shell()
    building('bca-atm',1452.658,1.189,4.452,4.283,2.908,'e4ded3')
    # On the diagonal wing, the emblem is centred on the LED's viewing axis.
    with facing(BCA_CX,BCA_CY,0,BCA_YAW):
        for u in row(0,BCA_WIDTH,10):
            block(u,-.065,8.51,BCA_WIDTH/10-.022,.148,17.126,'e1e7e7')
        for z in [4.827,8.86,13.546,16.985]:
            block(0,-.145,z,BCA_WIDTH,.028,.048,'8c969a')
        for z,h in [(2.392,4.382),(6.838,3.118),(11.321,3.613)]:
            dark_glass(0,-.164,z,12.286,h,8,'77898d')
            block(0,-.304,z-h/2,12.639,.448,.193,'a5afb1')
        for side in (-1,1):
            block(side*7.441,-.227,8.482,.38,.488,17.177,'c3ccce')
            block(side*6.232,-.228,6.689,.247,.433,13.48,'b4bfc1')
        for u in row(0,13.093,6):
            block(u,.528,17.493,.072,.095,.804,STEEL)
        for u in row(0,12.29,4):
            block(u,.26,17.132,.107,.981,.097,'838987')
        bca_logo(-2.424,-.212,15.322)
        block(0,-1.145,4.555,10.326,2.731,.418,'d9dfe1')
        block(0,-2.517,4.586,10.339,.112,.206,'778891')
        for side in (-1,1):
            tube('Kolom',(side*4.612,-2.194,.038),(side*4.612,-2.194,4.398),.185,STEEL,12)
    for side in (-1,1):
        solid(BCA_CX+side*4.612*cos(BCA_YAW)+2.194*sin(BCA_YAW),
              BCA_CY+side*4.612*sin(BCA_YAW)-2.194*cos(BCA_YAW),.37,.37)
    # The silver facade, projecting garage canopy and ATM face Jl. Dago.
    for u in row(x,length,18):
        block(u,y-.071,15.478,length/18-.023,.18,3.213,'dfe4e5')
    for h in [14.49,16.121]:
        block(x,y-.18,h,length,.067,.027,'a7afae')
    for s in [-1,1]:
        for i in range(3):
            block(x+s*(length/2-.62-i*1.24),y-.188,9.317,1.215,.449,9.221,'d9e1e3')
        for j in range(6):
            block(x+s*(length/2-1.86),y-.423,5.038+j*1.629,3.716,.042,.023,'959fa2')
    for v in [11.537,18.115,24.918]:
        tube('Pipa',(1452.657,v,.109),(1452.657,v,17.186),.061,'878f94',6)
        for z in [2.118,6.439,11.632,15.799]:
            block(1452.685,v,z,.201,.219,.098,'717779')
    dark_glass(x,y-.081,2.414,length-.45,4.676,14,G)
    for z in [4.996,9.474]:
        dark_glass(x,y-.04,z+2.71,20.214,3.405,9,'667983')
        for u in row(x,20.064,9):
            panel('Pantulan langit',u,y-.116,z+3.297,2.158,1.741,'658aa2','Satin')
            block(u,y-.2,z+2.417,1.218,.074,1.492,'53748b')
            panel('Ventilasi',u,y-.265,z+2.417,1.132,1.39,'7893a7','Satin')
        for u in row(x,20.223,4):
            block(u,y-.341,z+2.781,.349,.571,3.314,'cecebd')
        block(x,y-.863,z,20.297,2.025,1.115,'a7aeae')
        for j in range(5):
            block(x,y-1.972,z-.429+.285*j,20.411,.245,.218,'d6dedd')
        for u in row(x,20.4,5):
            block(u,y-2.109,z+.168,.058,.077,1.454,'849098')
    # Recessed garage portal and a barred shutter behind the five blue diamonds.
    block(1457.234,10.494,1.841,7.997,.199,3.782,'171c1d')
    for u in [1453.538,1461.009]:
        block(u,9.776,1.806,.41,1.683,3.696,'656861')
        block(u,8.897,1.811,.486,.106,3.648,'8b8b82')
    for z in (.259,.528,.798,1.063,1.338,1.616,1.876,2.146):
        block(1457.234,10.372,z,7.012,.047,.022,'34393c')
    block(1457.234,10.184,2.891,7.152,.456,1.235,'b5bcba')
    block(1457.234,9.92,2.283,7.17,.089,.095,'595e60')
    disc('Garasi',1457.234,9.934,2.618,.177,.177,R)
    block(1457.234,9.909,2.618,.226,.023,.065,ICE)
    block(1457.234,9.486,4.878,8.559,2.548,2.119,'dae1e1')
    block(1457.236,9.496,3.785,8.57,2.619,.127,'666d6e')
    for u in row(1457.24,7.968,5):
        block(u,8.161,5.294,.938,.117,.922,'919995')
        block(u,8.071,5.294,.862,.092,.831,ICE)
        diamond(u,8.014,5.294,.393,NAVY)
    for u in [1453.538,1461.009]:
        column(u,8.646,3.784,.195,'847969')
    # The casement booth and the separate ATM marker sit inside a low diamond grille.
    dark_glass(1452.656,1.14,1.741,3.682,1.908,4,'d9d4c7')
    block(1452.605,1.119,.391,4.52,.254,.857,'787367')
    for s in [-1,1]:
        block(1452.658+2.23*s,3.344,1.777,.064,3.675,1.903,G)
        for v in [1.54,2.657,4.078,5.154]:
            block(1452.658+2.305*s,v,1.765,.102,.119,2.078,IVORY)
    block(1452.647,3.266,3.023,5.027,5.043,.383,'e7e9e3')
    block(1452.647,3.266,3.277,5.116,5.173,.141,'acb0aa')
    with facing(1451.85,1.327,3.933,-.631):
        block(0,0,0,1.412,.244,1.053,NAVY)
        label('ATM',0,-.14,.174,.948,.322,ICE)
        label('BCA',0,-.14,-.199,.898,.321,ICE,'arialbi.ttf')
    fence(1449.925,1455.411,S,'807e78')
    for u in row(1452.662,5.237,4):
        diamond(u,.164,.954,.311,'80868a')
        diamond(u,.142,.954,.258,'d0d7d8')
    for u in [1449.952,1455.311]:
        globe(u,.255,1.916,.19)
    block(1461.819,-.227,.772,.113,.143,1.541,S)
    disc('Dilarang masuk',1461.819,-.315,1.499,.387,.387,W)
    disc('Dilarang masuk',1461.819,-.329,1.499,.331,.331,R)
    block(1461.819,-.344,1.499,.509,.022,.093,W)
    block(1461.819,-.314,.914,.942,.085,.333,NAVY)
    label('KELUAR',1461.819,-.378,.909,.713,.161,W,NARROW)
    solid(1461.819,-.227,.173,.147)
    for u in [1455.887,1460.285]:
        cone(u,7.819)
    # Slate garden wall, regularly clipped hedge and forked garden lights.
    wall(1462.278,1488.457,.314)
    hedge(1475.36,.473,26.173,.796,1.09)
    for i,u in enumerate(row(1475.36,25.817,24)):
        leaves(u,.317,1.761+.054*sin(3*i),.793,.489)
    for i,u in enumerate(row(1475.339,26.177,8)):
        block(u,.139,1.361,.303,.314,.732,SLATE)
        block(u,-.038,1.362,.167,.064,.551,'d4c2a1')
        block(u,.124,1.786,.403,.413,.167,G)
        globe(u,.119,2.031,.144)
        if i%3==0:
            tube('Lampu taman',(u,1.422,0),(u,1.422,4.226),.05,S,6)
            for s in [-1,1]:
                for j in range(2):
                    a=(u,1.422,2.477+.548*j)
                    b=(u+s*(.962-.323*j),1.422,3.119+.548*j)
                    tube('Lengan',a,b,.037,S,6)
                    globe(b[0],b[1],b[2]+.166,.219)
            globe(u,1.422,4.371,.221)
    parking(1473.351,5.411,8,2.602)
    for i,u in enumerate(row(1473.351,20.816,8)):
        if i in [1,5]:
            continue
        parked(u,5.348+.115*sin(i),['283037','d1d4d3','c2beb3','852824','f7f4ed'][i%5],.019*cos(i))
    # The second row turns with the bank behind the planted island.
    px,py=1490.375,14.117
    with facing(px,py,0,BCA_YAW):
        parking(0,0,4,2.487,4.49)
    for i,u in enumerate(row(0,9.948,4)):
        if i!=1:
            parked(px+cos(BCA_YAW)*u,py+sin(BCA_YAW)*u,
                   ['464e60','fafafa','e1e2dc','ba9674'][i],BCA_YAW,4.18)
    for u,h in [(1464.175,8.67),(1466.914,8.116),(1474.137,10.081),(1481.845,12.916),(1486.271,12.173)]:
        tree(u,1.94,h)
    shade(1452.077,11.761)
    bed(1452.573,3.854)
    shade(1470.433,11.277)
    shade(1484.938,10.724)
    lantern(1466.319)
    lantern(1480.372)
    ball(1478.729)
    cable(1447.588,1472.29,-.136,6.43)
    cable(1472.29,1493.706,-.136,6.43)


if __name__ == '__main__':
    kisah_manis()
    likmi()
    bus_stop()
    bosscha()
    palais()
    derma()
    boven()
    eduplex()
    dago82()
    asri()
    samsung()
    jabarano()
    outlet()
    bca()
    base=bca_corner()
    traffic_island(base)
    bank_side(base)
    kyai_corner(base)
    viaduct()
    export_street('Pasupati',(1488.1,-4.73,3.42),(1529.7,1.46,4.29),29,38)
