"""Blender frontage at the junction of Dipati Ukur, Haur Pancuh and Monju.
X follows DU from the start of the median. Y runs inward from its centreline.
"""
import json
import sys
from contextlib import contextmanager
from math import atan2, ceil, cos, pi, sin, tau
from pathlib import Path
from random import Random

sys.path.insert(0, str(Path(__file__).parent))
from dago_kit import (A, C, D, H, K, R, S, W, block, box, disc, front, graphic,
                      label, leaves, lots, panel, panes, part, pos, roof, row, solid, tube)
from dipati_gardens import bars, clipped
from juanda_street import (bikes, building, cable, dark_glass, export_street,
                           facing, oriented_site, parked, plot)
from pasupati_warung import shade, stool
from pasupati_warung import cart as wood_cart

LAYOUT = json.loads((Path(__file__).resolve().parents[1] /
                     'src/lab3d/monjuApproach.json').read_text())
OPEN_N, OPEN_S = LAYOUT['entry']
END = LAYOUT['frontageEnd']
ROAD_EDGE, FENCE = 9.5, 11.7
CONCRETE, IRON = 'aba592', '333531'
BLUE, TEAL = '246ab3', '498b78'


@contextmanager
def site(key, left, right, depth, back=0, title='', entry=None):
    mid = (left+right)/2
    plot(key,left,right,title,entry if entry is not None else mid,depth,pavement=False)
    lots[-1]['side'] = dict(back=back-front,angle=0,start=left,end=right,street='Jl. Dipati Ukur',curb=-1)
    with oriented_site(0,-front,0):
        yield


def ground(name, points, paint):
    part(name,[pos(*p) for p in points],[tuple(range(len(points)))],paint)


def apron(x0,x1,y0,y1,z0,z1,paint):
    ground('Permukaan',[(x0,y0,z0),(x1,y0,z0),(x1,y1,z1),(x0,y1,z1)],paint)


def tiled_walk(a,b):
    # The curb tapers away from the open Monju driveway.
    tip = a+1.54
    outline = [(a,11.09,.052),(tip,ROAD_EDGE,.052),(tip,FENCE,.052),(a,FENCE,.052)]
    ground('Ujung trotoar',outline,'a39d8e')
    u,v = outline[0],outline[1]
    part('Sisi trotoar',[pos(*u),pos(u[0],u[1],-.15),pos(v[0],v[1],-.15),pos(*v)],
         [(0,1,2,3)],'928b7d')
    part('Jalur pemandu',[pos(a,11.24,.069),pos(tip,10.49,.069),
                         pos(tip,10.75,.069),pos(a,11.50,.069)],[(0,1,2,3)],'c5a264')
    a = tip
    apron(a,b,ROAD_EDGE-.03,FENCE+.07,.052,.052,'8d8a7e')
    n=ceil((b-a)/.587)
    for i,u in enumerate(row((a+b)/2,b-a,n)):
        w=(b-a)/n
        color=('98948b','b2ae9e','a29e90','a4a097','959186')[i%5]
        block(u,ROAD_EDGE+.073,-.083,w-.003,.156,.27,color)
        for j,v in enumerate([9.96,10.64,11.32]):
            block(u,v,.054,w-.014,.662,.022,color if j!=1 else 'b0a99a')
        block(u,10.61,.068,w-.013,.276,.012,'c7a169')
        for k in range(3):
            block(u,10.52+.09*k,.077,w-.024,.025,.009,'e4bd76')


def road_patch(x,y,w,d,seed):
    rng=Random(seed)
    for i in range(round(w*d*.38)):
        u=x+rng.uniform(-w*.5,w*.5)
        v=y+rng.uniform(-d*.5,d*.5)
        r=rng.uniform(.08,.72)
        points=[pos(u+r*cos(j*tau/7),v+r*.52*sin(j*tau/7),-.061) for j in range(7)]
        part('Tambalan',points,[tuple(range(7))],rng.choice(['827c72','89847b','999387','8e897e']))


def pier(x,y,h=1.65):
    block(x,y,h/2,.486,.492,h,CONCRETE)
    block(x,y,.105,.551,.561,.24,'706c5f')
    block(x,y,h-.052,.603,.61,.11,'b7ad95')
    tube('Tutup',(x,y,h),(x,y,h+.212),.409,'baad90',4,r2=.044)
    solid(x,y,.49,.49)


def fence(a,b):
    n=ceil((b-a)/3.84)
    for x in row((a+b)/2,b-a,n):
        w=(b-a)/n
        block(x,FENCE,.17,w,.246,.37,'817a68')
        block(x,FENCE,1.394,w,.233,.268,CONCRETE)
        block(x,FENCE,1.509,w,.323,.064,'c2bda9')
        for i,u in enumerate(row(x,w,9)):
            block(u,FENCE,.787,w/9-.133,.226,1.013,
                  ('a5a094','a9a495','aaa48e','96927f')[i%4])
        # Paint remnants on the top rail.
        for i,u in enumerate(row(x,w-.28,5)):
            z=1.4+.033*sin(i)
            points=[(u+.28*cos(t*.36),z+.054*sin(t*.36)) for t in range(16)]
            for (u0,z0),(u1,z1) in zip(points,points[1:]):
                graphic('Grafiti',FENCE-.121,[(u0,z0-.009),(u1,z1-.009),
                                              (u1,z1+.009),(u0,z0+.009)],'4d4942')
    for i in range(n+1):
        pier(a+(b-a)*i/n,FENCE,1.625 if i else 1.75)
    solid((a+b)/2,FENCE,b-a,.31)


def barrier(x,y,yaw=0):
    with oriented_site(x,y,yaw):
        block(0,0,.082,1.3,.55,.196,'b84229')
        box('Pembatas plastik',0,0,.412,1.22,.28,.684,'cb523c','Satin')
        block(0,0,.753,1.28,.32,.081,'df6049')
        for u in (-.4,0,.4):
            block(u,-.15,.38,.124,.09,.54,'ac3727')
        block(0,-.165,.636,.76,.021,.094,'b0a773')
        solid(0,0,1.23,.54)


def folding_gate(x,angle):
    with oriented_site(x,FENCE+.041,angle):
        bars(0,3.97,0,1.81,IRON,sill=0,pitch=.156)
        for i,u in enumerate([.13,1.91,3.87]):
            block(u,0,1.09,.083,.075,2.16 if i==2 else 1.96,IRON)
        for u in row(1.984,3.65,12):
            pts=[(u+.113*cos(t*tau/12),-.012,1.534+.113*sin(t*tau/12)) for t in range(12)]
            for a,b in zip(pts,pts[1:]+pts[:1]):
                tube('Cincin pagar',a,b,.014,IRON,4)
        block(1.99,.013,.504,3.79,.031,.62,'d2ccbf')


def tarp(name,x,y,w,d,h,pitch,paint):
    # Two sloped fabric sheets with creases and slightly uneven hems.
    n=ceil(w/.55)
    vertices=[]
    for v,z in [(y-d/2,h),(y,h+pitch),(y+d/2,h-.045)]:
        for i in range(n+1):
            vertices.append(pos(x-w/2+w*i/n,v+.048*sin(i*2.51),z+.065*cos(i*2.38)))
    faces=[(j*(n+1)+i,j*(n+1)+i+1,(j+1)*(n+1)+i+1,(j+1)*(n+1)+i)
           for j in range(2) for i in range(n)]
    part(name,vertices,faces,paint,'Satin')
    for u in [x-w/2+.12,x+w/2-.1]:
        for v in [y-d/2+.22,y+d/2-.22]:
            tube('Rangka tenda',(u,v,0),(u,v,h+.06),.058,'635747',6)


def warung(x,y,w,d,kind,paint=BLUE):
    block(x,y+d*.433,1.22,w,.136,2.5,'6c6357')
    for u in [x-w*.49,x+w*.49]:
        block(u,y,1.21,.106,d,2.45,'5b584d')
    block(x,y,.087,w,d,.172,'b1a596')
    tarp('Terpal warung',x,y-.165,w+.81,d+.84,2.43,.94,paint)
    block(x,y-d*.29,.498,w*.88,.65,1.0,'a29376')
    block(x,y-d*.308,1.036,w*.88,.8,.104,'6d5744')
    panel('Menu',x,y-d*.63,2.22,w*.73,.45,'402c22')
    label(kind,x,y-d*.63-.017,2.22,w*.68,.282,'e4c48b')
    for i,u in enumerate(row(x,w*.62,7)):
        tube('Botol',(u,y-d*.28,1.085),(u,y-d*.28,1.34),.046,
             ('98713a','d2b966','517744','ae6357')[i%4],6,r2=.03)
    solid(x,y,w,d)


def parasol(x,y,paint,r=1.08):
    tube('Payung',(x,y,0),(x,y,2.54),.031,D,8)
    for i in range(12):
        a,b=tau*i/12,tau*(i+1)/12
        v=[pos(x,y,2.54),pos(x+.5*r*cos(a),y+.5*r*sin(a),2.435),
           pos(x+.5*r*cos(b),y+.5*r*sin(b),2.435),
           pos(x+r*cos(a),y+r*sin(a),2.116),pos(x+r*cos(b),y+r*sin(b),2.116)]
        part('Kain payung',v,[(0,1,2),(1,3,4,2)],paint if i%3 else 'b5ae8e')


def vendor(x,y,words,ink,cover,yaw=0):
    with oriented_site(x,y,yaw):
        wood_cart(0,0,words,ink)
        parasol(.38,.13,cover)
        stool(.95,.87,'357966')


def streetlight(x,y):
    solid(x,y,.18,.18)
    points=[(x,y,0),(x,y,5.14)]
    points.extend((x+.92*(1-cos(i*pi/16)),y-.24*sin(i*pi/16),5.14+1.47*sin(i*pi/16))
                  for i in range(1,9))
    for a,b in zip(points,points[1:]):
        tube('Tiang lampu',a,b,.058,'494c49',8)
    box('Lampu',x+1.006,y-.247,6.62,.324,.192,.10,'c7baa3','Satin')


def wire(a,b,sag=.56):
    for i in range(9):
        def pt(j):
            t=j/9
            return tuple((1-t)*u+t*v-(sag*sin(pi*t) if k==2 else 0) for k,(u,v) in enumerate(zip(a,b)))
        tube('Kabel',pt(i),pt(i+1),.019,'332e2a',5)


def sign_frame(x,y,w,h,z,yaw=0,edge='a4a7a3',paper='ccd0c6'):
    # Frame and foot take the same rotation as the sign art.
    tube('Pipa reklame',(x,y,0),(x,y,z+h/2),.171,D,9,r2=.134)
    solid(x,y,.35,.35)
    with facing(x,y,z,yaw):
        box('Rangka reklame',0,0,0,w,.193,h,edge)
        panel('Cetak',0,-.102,0,w-.218,h-.224,paper)
        for u in [-w*.31,w*.31]:
            tube('Dudukan reflektor',(u,0,h/2),(u,-.45,h/2+.49),.029,D,6)
            block(u,-.485,h/2+.51,.18,.14,.068,'999891')


def monju_billboard():
    x,y,z=39.9,12.07,5.93
    sign_frame(x,y,3.81,5.61,z,.12,paper='c3c9c8')
    with facing(x,y,z,.12):
        for i in range(7):
            for j in range(10):
                panel('Pola cetak',-.999+.369*i,-.105,-.497+.283*j,.16,.134,'cbd0d0')
        label('DJOY',-.16,-.126,2.00,2.43,.475,'505f62','arialbd.ttf')
        label('BEAM',1.28,-.126,2.02,.60,.2,'537b62')
        label('UNSTOPPABLE JOY',0,-.126,1.44,3.04,.289,'a46172')
        graphic('Harga',-.135,[(-.95,.95),(-.8,1.11),(.85,1.11),(1.0,.91),(.86,.741),(-.88,.741)],'64877b')
        label('Rp67.000',.026,-.144,.92,1.49,.222,'e9e9de')
        for i,(u,v,hue) in enumerate([(-1.21,-.81,'d7b477'),(-.63,-.45,'78618e'),
                                       (-.03,-.282,'b7766b'),(.574,.14,'8a9a58'),(1.13,.287,'bd8171')]):
            graphic('Ilustrasi',-.137,[(u-.22,v-.51),(u+.29,v-.47),
                     (u+.42,v+.31),(u-.42,v+.19)],'e5e5dd')
            disc('Ilustrasi',u-.085,-.142,v+.35,.154,.175,hue,13)
            disc('Ilustrasi',u+.137,-.144,v+.27,.185,.142,hue,14)
        label('1200 X JOY',.831,-.128,-1.49,1.32,.265,'9f5765')
        block(0,-.105,-1.84,3.57,.024,.248,'aeb3ae')
        label('21+  PRODUK INI MENGANDUNG NIKOTIN',0,-.129,-2.21,3.21,.123,'5f625e')


def poster_group(x,y,colors,headline):
    z=5.35+sin(x)*.27
    sign_frame(x,y,2.83,4.14,z,.12,paper=colors[0])
    with facing(x,y,z,.12):
        for i in range(4):
            r=1-i*.217
            disc('Cetak',.23*sin(i),-.107-i*.004,.12-i*.067,r*.85,r*.96,colors[1+i%2],18)
        label(headline,0,-.146,1.413,2.39,.41,W)
        block(0,-.116,-1.64,2.62,.02,.276,'bbb8a9')
        label('DIPATI UKUR',0,-.144,-1.64,1.64,.153,D)


def gapura():
    for x in [-3.83,4.17]:
        block(x,13.91,1.62,.59,.68,3.27,TEAL)
        block(x,13.91,.21,.72,.82,.46,'747667')
        block(x,13.91,3.26,.73,.83,.17,'638d7e')
        solid(x,13.91,.62,.73)
    block(.17,13.91,3.02,8.0,.473,.214,'9e6051')
    block(.17,13.85,3.171,8.14,.63,.098,'82968a')
    label('RW 04 HAUR PANCUH',.17,13.52,3.538,8.73,.583,'bdc5bc','arialbd.ttf',.055)
    for i in range(7):
        x=-2.9+i*.99
        graphic('Umbul-umbul',16.464,[(x,3.06),(x+.44,2.931),(x+.57,3.048)],'b83931' if i%2 else W)
    wire((-3.8,16.461,3.08),(3.75,16.46,3.09),.078)
    for s in (-1,1):
        x=4.97*s
        tube('Tiang listrik',(x,14.64,0),(x,14.64,7.05),.098,'74736a',8)
        solid(x,14.64,.2,.2)
        for i in range(3):
            block(x,14.61,5.91+i*.34,.676,.052,.046,IRON)
            wire((-17.01,6.43,5.92+i*.34),(x,14.64,5.91+i*.34),.55+i*.08)
            wire((x,14.64,5.91+i*.34),(37.5,11.85,6.82+i*.24),.62+i*.073)
    # Shoulder flares meet the continuous asphalt of the mapped road.
    ground('Bahu simpang',[(2.64,6.08,-.084),(11.45,9.44,-.084),(7.68,10.32,-.078),
                          (4.19,14.91,-.076),(3.33,20.6,-.075),(2.61,24.06,-.075)],'888279')
    ground('Bahu simpang',[(-10.26,3.52,-.087),(-2.39,5.58,-.082),(-2.58,24.06,-.076),
                          (-3.48,24.06,-.073),(-5.4,11.61,-.078),(-8.7,7.64,-.075)],'938d82')
    for i,v in enumerate([21.33,29.45,37.52,45.34]):
        u=-6.5-.128*i
        with oriented_site(u,v,-pi/2):
            warung(0,0,5.6,4.55,['NASI PADANG','KOPI & TEH','WARUNG RW 04','TOKO KELONTONG'][i],
                   ('986353','35729c','768078','555b6a')[i])
        if i<3:
            with oriented_site(7.8,v,pi/2):
                warung(0,0,5.24,3.74,['BAKSO URAT','SOTO BANDUNG','ES TEH'][i],('375b75','a44b3c','476f63')[i])


def shops():
    ground('Pelataran kios',[(-32,-8.1,-.06),(-11,-.84,-.066),(-4.2,6.9,-.068),
                             (-6.0,46,.013),(-32,46,.012)],'9b9181')
    ground('Jalur pejalan kaki',[(-13,-.03,.03),(-8.28,2.61,.021),(-7.6,4.9,-.057),(-13.88,2.28,.03)],'aaa393')
    with oriented_site(-15.75,8.48,.323):
        warung(0,0,13.1,6.19,'MASAKAN PADANG',BLUE)
        vendor(-4.12,-3.68,[['LONTONG','SAYUR'],['PADANG','PICAL']],A,'9f976b')
        for i,u in enumerate([-6.7,-2.8,1.27,5.12]):
            parked(u,-7.75,['26282b','4c5054','deded8','a8b0b8'][i],0,4.32)
    with oriented_site(-27.45,4.94,.323):
        warung(0,0,8.87,4.73,'WARUNG NASI', '536271')
        parked(-1.81,-5.2,'444647',.055,4.31)
        parked(1.56,-5.5,'bbbec0',.15,4.48)
    building('haur-ruko-atap-genteng',-15.91,14.72,14.46,10.94,7.26,'c0b49f')
    roof(-15.91,20.2,7.37,15.94,12.28,2.47,'915038')
    for i,u in enumerate(row(-15.91,11.72,4)):
        panes(u,14.7,5.31,1.51,1.94,2,1,'6b4e40')
        panes(u,14.7,2.29,1.69,2.42,2,1,'58483e')
        block(u,14.49,6.378,2.04,.43,.13,'c3ad89')
    building('haur-ruko-sudut',-8.92,14.3,4.5,5.38,6.86,'949895')
    panes(-8.92,14.27,5.68,1.13,1.79,2,1,'80634d')
    for i,u in enumerate([-27.8,-23.69,-19.63]):
        poster_group(u,4.21+i*.955,[('263544','3e5166','694a44'),
                        ('4f5135','718049','ac9754'),('74a3bf','57638b','b0c9d1')][i],
                     ['BIOSKOP','PILIHAN BARU','SKUTER'][i])
    streetlight(-5.47,9.84)
    shade(-20.15,22.63,9.43,4.35,410)
    shade(-31.41,12.26,10.02,4.42,551)
    cable(-26.64,-11.08,6.41,6.16)


def monju():
    # Roadside apron stays at carriageway height until it reaches the pavement.
    apron(2.84,OPEN_N,ROAD_EDGE-.09,15.49,-.073,-.061,'8d8476')
    apron(OPEN_N,OPEN_S,ROAD_EDGE-.08,12.5,-.076,.018,'8c857a')
    apron(OPEN_S,END,ROAD_EDGE-.065,FENCE,-.077,.006,'8f897b')
    apron(4.16,END,FENCE-.05,43.21,.019,.019,'8a8275')
    apron(13.76,40.28,43.17,66.09,.02,.021,'87857a')
    road_patch(11.1,11.94,12.0,3.74,745)
    tiled_walk(OPEN_S+.18,END+.10)
    fence(6.18,OPEN_N-.23)
    fence(OPEN_S+.24,END)
    pier(OPEN_N-.18,FENCE,2.07)
    pier(OPEN_S+.18,FENCE,2.07)
    folding_gate(OPEN_N-.28,pi/2+.25)
    folding_gate(OPEN_S+.33,pi/2-.19)
    # Parallel edges on either side of the long parking aisle.
    for j,v in enumerate([19.7,25.9,32.1,38.28,44.5,50.7,56.9,63.1]):
        for x in [19.79,27.43]:
            block(x,v,.026,4.34,.058,.01,'bdb195')
        if j<7:
            parked(19.78,v+2.59,('cecec4','787f85','6c3436','454745')[j%4],pi/2,4.43)
            parked(27.95,v+2.66,('353737','aaaaa2','d8d3c6','777c79')[j%4],-pi/2,4.52)
    parked(12.65,16.39,'7b8483',pi/2,4.36)
    parked(34.17,15.31,'53585b',pi/2,4.54)
    # Coach and blue municipal carts sit behind the gates.
    x,y=13.26,25.1
    box('Bus pariwisata',x,y,1.821,2.46,10.75,2.985,'80bcd2','Satin')
    block(x,y,3.38,2.29,9.84,.187,'c6d8d8')
    dark_glass(x,y-5.39,2.61,2.27,1.14,2)
    block(x,y-5.41,.54,2.44,.155,.323,'626e74')
    block(x,y-5.50,1.026,1.45,.034,.219,'464e4e')
    label('PARIWISATA',x,y-5.488,1.822,1.45,.208,'f1eee0')
    for u in [x-.923,x+.923]:
        panel('Lampu depan',u,y-5.5,.839,.285,.179,'dedfd2','Satin')
        tube('Spion',(u,y-5.17,2.7),(u+(-.4 if u<x else .4),y-5.48,2.67),.034,D,7)
        block(u+(-.4 if u<x else .4),y-5.49,2.57,.168,.163,.266,K)
    block(x,y-5.506,.481,.397,.027,.155,'d5a743')
    for s in [-1,1]:
        with facing(x+s*1.241,y,0,s*pi/2):
            dark_glass(0,0,2.641,9.23,1.017,8)
            graphic('Livery',-.026,[(-5.2,1.04),(4.99,1.82),(5.11,1.42),(-5.2,.86)],'d57d36')
            label('PARIWISATA',.7,-.038,1.619,2.33,.338,'efe0bc')
        for v in [-3.23,3.36]:
            tube('Roda',(x+s*.97,y+v,.48),(x+s*1.25,y+v,.48),.488,K,12)
    solid(x,y,2.48,10.75)
    for x,y in [(35.12,13.93),(39.4,16.12)]:
        block(x,y,.46,2.18,3.56,.85,'2370ae')
        for u in [-.9,.9]:
            tube('Dudukan',(x+u,y-.81,.57),(x+u,y-.86,2.21),.064,'29749e',7)
        block(x,y-.32,2.24,2.13,1.56,.069,'3584b6')
        block(x,y-.98,1.13,1.52,.681,.07,K)
        solid(x,y,2.18,3.56)
    for a,b,angle in [(15.08,10.72,.13),(30.47,10.2,-.09),(32.14,10.19,.07)]:
        barrier(a,b,angle)
    for x,y,h,r,seed in [(8.84,26.9,12.2,5.41,89),(33.1,25.12,12.22,5.53,71),
                          (43.86,21.5,11.6,5.65,92),(36.15,38.13,13.3,6.2,94),
                          (15.8,45.2,11.44,4.57,97),(33.45,53.7,11.72,4.39,395)]:
        shade(x,y,h,r,seed,roots=True)
    for x,y,h,r,seed in [(16.15,34.3,10.85,4.52,766),(41.82,33.71,12.32,5.8,608),
                          (33.03,43.12,11.83,5.29,669)]:
        shade(x,y,h,r,seed)
    for x,a,b in [(42.1,39.27,44.95),(35.43,32.4,39.1)]:
        clipped(a,b,26.41,2.36)
        leaves(x,24.82,2.49,2.86,2.33)
    with oriented_site(42.48,12.95,pi/2):
        bikes(0,0,4)
    vendor(7.24,9.22,[['NASI','KUNING'],['SOTO','AYAM']],W,'b0a478',.22)
    vendor(11.44,10.21,[['BASO','URAT'],['ES TEH','MANIS']],A,'a292a8',.1)
    vendor(14.67,12.99,[['ES TEH','SEGAR'],['KOPI','SUSU']],W,'5d82ad')
    monju_billboard()
    cable(9.98,37.5,11.85,6.44)


if __name__ == '__main__':
    with site('haur-warung',-32,-4.1,42,5.87):
        shops()
    with site('haur-pancuh-mouth',-4.1,6.3,44,11.8,'Gapura RW 04 Haur Pancuh',.17):
        gapura()
    with site('monju-parking-north',6.3,END,58,9.5,'Pintu Parkir Monju',(OPEN_N+OPEN_S)/2):
        monju()
    export_street('Monju',(3,-9,2.49),(12,15,3.57),25,28)
