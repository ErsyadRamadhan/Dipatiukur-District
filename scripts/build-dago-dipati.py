"""ITB, Delapan Padi and the residential gardens across from the DU food stalls.

Run after build-dago-pasupati.py. Use its curb tangent to keep the two banks
aligned and to keep the junction free of duplicate stop bars and kerbs.
"""
import json
import sys
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random

sys.path.insert(0, str(Path(__file__).parent))
from dago_kit import (A, B, C, D, F, G, H, K, M, N, R, ROOT, S, W, block, box, disc,
                      front, graphic, label, leaves, letters, panel, panes, part,
                      plant, pos, roof, row, solid, tube)
from dago_frontage import no_parking, sloping_sheet
from juanda_street import building, cone, dark_glass, export_street, facing, oriented_site, parked
from pasupati_bridge import du_point
from pasupati_warung import (INK, TIMBER, counter, scooter_at, shade, stool, tarpaulin,
                            tree_pit, utility_pole, warung)
from pasupati_kyai import CS, SN, HALF_DU, JUNCTION, grate, pavers, planting, vent
from dipati_pager import garden, pager_to_penata
from dipati_gardens import (BRASS, COAL, EARTH, HOUSE_START, IVORY, JOIN, MILK, PINE, RAIL,
                            PADI_SHIFT, WOOD, banyan, bars, bed, clipped, kyai_axis, pillar, property_lot, teak)


def forecourt(w):
    # The bevel of the lawn follows the return onto the Surapati pavement.
    turf = [(0,4.51),(w,4.51),(w,8.93),(w-20.59,22.97),(0,22.97)]
    part('Rumput', [pos(x,y,.04) for x,y in turf], [(0,1,2,3,4)], '768a46')
    bars(.02,w-2.08,4.59,1.316,'969e94',pitch=.133)
    for j in range(9):
        a = pi*j/18
        with facing(w-2.08+1.96*sin(a), 6.55-1.96*cos(a), 0, a):
            block(.17,0,.135,.354,.21,.27,'868478')
            for z in (.296,1.197):
                block(.17,0,z,.369,.071,.052,RAIL)
            for u in (.042,.172,.304):
                block(u,0,.779,.039,.057,1.079,'969e94')
    solid(w-1.04,5.029,2.36,.234,.552)
    for x in [3.86,7.181,9.111,12.771,14.399]:
        leaves(x,10.63,.54,.803,.631)
        plant(x,9.84,.773,.042,False)
    block(7.176,11.663,.041,14.352,.966,.048,'aa9f89')
    for x,y,h in [(1.31,10.17,9.617),(5.286,16.38,5.123),(11.763,13.23,5.566)]:
        shade(x,y,h,h*.466,round(71*x))
    # Two planted strips frame the footpath through the lawn. Keep the
    # crowns low along the beam line and leave openings around the piers.
    for a,b in [(0,2.32),(3.601,10.474),(12.658,16.033)]:
        block((a+b)/2,12.991,.16,b-a,1.16,.257,'7a7769')
        for i,x in enumerate(row((a+b)/2,b-a,max(2,round(b-a)))):
            leaves(x,12.987,.679+.19*sin(i),.823,.561)
            plant(x,12.586,.748+.104*cos(i),.273,False)
    for i,x in enumerate((.96,3.412,6.231,8.695,11.056)):
        y=19.497+.617*sin(i)
        leaves(x,y,1.145,2.037,1.431+.266*cos(2.717*i))
        if i in (0,2,4):
            shade(x,y+.748,4.749+.335*sin(i),2.343,619+i)
    for i,x in enumerate((1.44,2.147,3.197,4.739,7.031,9.178,16.534,19.837)):
        plant(x,5.184,.452+.212*sin(i),.044,False)
    clipped(0,5.181,4.94,1.944)
    no_parking(4.413,.684)
    banyan(6.422,3.192,10.673,173,ivy=True)
    banyan(9.027,2.977,12.965,78)
    banyan(18.751,2.947,13.054,94)
    planting(21.183,3.256,8.711,4.884,95)
    # Mended paving between the pair of mature trunks and a plywood ramp.
    rng = Random(83)
    for j in range(6):
        for i in range(4):
            box('Tambalan',10.842+j*1.069,.66+i*.981,.034,1.049,.967,
                rng.uniform(.015,.029),rng.choice(['bcb6a3','b5ae9d','c3bba7']))
    for j in range(11):
        x,y = 11.916+rng.uniform(-.046,.226),2.863
        z = .071
        for _ in range(5):
            v = rng.uniform(-.371,.404)
            tube('Retak',(x,y,z),(x+v,y-.121,z),.009,M,4)
            x,y = x+v,y-.121
    for s in (-1,1):
        verts=[pos(16.99+s*k,y,z) for k,y,z in [(0,.043,.192),(.811,.043,.046),
                                                (.811,2.664,.046),(0,2.664,.192)]]
        part('Papan penutup',verts,[(0,1,2,3) if s>0 else (3,2,1,0)],'ab8765')
    box('Panel utilitas',20.466,2.57,.932,.766,.658,1.804,RAIL)
    panes(20.466,2.241,1.161,.633,.978,1,1,N)
    block(20.466,2.57,1.867,.824,.714,.103,N)
    solid(20.466,2.57,.797,.66)
    utility_pole(22.091,.428,6.634)


def itb_lawn(w):
    # Continue the ITB compound up to the old house at no. 6. The setback
    # leaves a garden between the MWA drive and the annex parking area.
    bars(0,w,4.57,1.439,'9daca8',pitch=.139)
    block(w/2,10.84,.026,w,12.846,.023,'798e51')
    block(w/2,12.847,.047,w,1.345,.022,'b1ad9f')
    block(17.651,10.865,.054,1.636,12.383,.017,'aca595')
    building('itb-taman',w/2,17.423,w-.35,7.61,6.433,MILK,'505857')
    roof(w/2,21.228,6.45,w+.29,8.443,2.281,'4d5352')
    for j,x in enumerate(row(w/2,w-.74,7)):
        dark_glass(x,17.404,4.867,3.119,1.842,4,'807967')
        dark_glass(x,17.384,1.661,3.239,2.52,4)
        block(x-1.81,16.373,1.661,.248,.281,3.322,IVORY)
        if j != 4:
            leaves(x,14.628,.562,1.216,.532)
            plant(x,14.261,1.143,.068,False)
    block(w/2,16.82,3.471,w,2.339,.268,H)
    for i,x in enumerate((1.462,8.127,14.14,22.779,26.664)):
        shade(x,7.19+1.17*sin(i),8.78+1.2*cos(i),3.513,290+i)
        clipped(x-1.31,x+1.311,5.271,.677)
    for i,x in enumerate((2.476,11.26,20.531)):
        banyan(x,2.917,11.927+1.47*cos(i),250+i,ivy=i==1)


def gate_annex(w):
    # A narrow secondary drive beside the security booth, then the long
    # silver pickets looking into the parking court.
    # The hipped annex sits beyond the lawn, just clear of the bridge.
    building('itb-sayap',3.873,17.423,7.398,5.251,6.432,MILK,'485054')
    roof(3.873,20.049,6.479,8.421,6.168,2.551,'454547')
    dark_glass(3.873,17.399,4.67,6.783,2.07,6,'756f5a')
    dark_glass(3.873,17.399,1.52,5.763,2.54,5)
    block(3.873,16.859,3.486,7.479,1.446,.491,H)
    for x in (.489,2.293,5.451,7.281):
        block(x,16.275,1.631,.325,.384,3.322,IVORY)
    block(3.873,16.469,.129,7.452,2.54,.244,S)
    bars(0,8.68,4.57,1.439,'9daca8',pitch=.139)
    bars(12.169,w,4.57,1.439,'9daca8',pitch=.139)
    bars(8.677,12.157,4.586,1.442,'a9b2aa',sill=.058,pitch=.131)
    for x in (8.634,12.216):
        pillar(x,4.67,1.664,'a5a9a1',C,.237)
    block(w/2,10.15,.023,w,11.181,.018,'96958b')
    block(6.418,19.412,.034,12.823,7.614,.044,'9e9c8f')
    building('itb-pos',11.15,13.26,6.113,7.069,3.253,IVORY)
    dark_glass(11.218,13.224,1.548,5.783,1.994,6)
    block(11.15,12.662,3.203,6.822,2.522,.331,'918878')
    for u in (7.949,14.353):
        block(u,11.747,1.612,.191,.191,3.213,H)
    for u in (1.225,3.946,6.667):
        block(u-1.354,13.034,.041,.063,4.781,.012,IVORY)
    parked(3.946,13.119,'27262a',.053)
    parked(10.425,2.484,'aa2530',pi+.133,4.12)
    banyan(3.328,3.233,10.517,312)
    banyan(7.125,3.19,12.586,215,ivy=True)
    planting(13.15,3.514,9.766,4.653,135)
    for j in range(4):
        plant(4.462+.69*j,3.381,1.417-.561*sin(j*4),.028,False)
    bed(4.42,6.611,3.561,.979,.457)
    clipped(12.418,w,5.148,2.189)


def itb(w):
    # The narrow lower gallery carries the broad aluminium-clad upper hall.
    chalk, frame = 'e6e8e1','908976'
    building('mwa-itb',w/2,14.718,w-1.018,12.329,7.352,chalk)
    block(w/2,20.778,7.423,w-.775,12.377,.214,H)
    block(w/2,14.576,1.404,w-1.031,.321,2.823,'d6d3c3')
    for i,x in enumerate(row(w/2,w-2.536,7)):
        dark_glass(x,14.368,1.463,2.356 if i!=5 else 2.878,1.69 if i!=5 else 2.396,3,frame)
    box('Atap selasar',w/2,13.703,2.895,w+.111,2.581,.174,'5f5f55')
    for i,x in enumerate(row(w/2,w-.323,9)):
        block(x,12.729,1.421,.109,.124,2.85,'b3ada1')
        block(x,12.729,.162,.161,.18,.324,C)
    block(w/2,13.598,.077,w-.211,2.274,.147,'b4ad9c')
    main=10.749
    box('Gedung MWA dan SA',main,13.323,5.275,18.552,2.981,4.494,'babdb8')
    for x in row(main,18.552,10):
        for h in row(5.314,4.493,4):
            block(x,11.843,h,1.843,.117,1.115,chalk)
    block(main,11.795,7.602,18.672,.16,.108,IVORY)
    label('MAJELIS WALI AMANAT - SENAT AKADEMIK',main+.655,11.731,5.96,14.602,.52,'786039','timesbd.ttf',.039)
    label('INSTITUT TEKNOLOGI BANDUNG',main+.239,11.724,4.788,12.105,.549,'424338','timesbd.ttf',.044)
    crest=main-7.712
    disc('ITB',crest,11.753,5.447,.612,.658,'75613d',32)
    disc('Lingkaran',crest,11.742,5.447,.548,.594,BRASS,32)
    disc('Bidang',crest,11.736,5.447,.489,.535,'263d4a',32)
    for j in range(13):
        a=pi*j/12
        disc('Emas',crest+.385*cos(a),11.72,5.432+.413*sin(a),.032,.032,'e3d199',7)
    label('ITB',crest,11.682,5.432,.589,.27,'d4c388','timesbd.ttf')
    # Separate vertical returns with louvres and a glazed canopy over the gate.
    dark_glass(w-3.882,14.656,5.158,4.573,2.317,6,IVORY)
    block(w-3.71,12.523,3.291,6.631,4.614,.186,MILK)
    for x in (w-6.763,w-.622):
        block(x,10.615,1.698,.248,.32,3.374,W)
        solid(x,10.615,.248,.32)
    for x in (w-1.252,w-3.956):
        cone(x,12.288)
    for j,x in enumerate(row(10.614,19.339,8)):
        block(x,10.135,.031,.062,4.597,.016,IVORY)
        if j in (1,2,3):
            scooter_at(x+.741,11.443,-.089,j)
    parked(16.786,10.168,'c8c8b9',-.017,4.251)
    bars(0,w-6.372,4.61,1.407,'7f8783',sill=.215,base='45433e',pitch=.194,lean=-.261,post=3.953)
    for x in (w-6.358,w-.341):
        box('Ujung pagar',x,4.609,.692,.297,.343,1.376,MILK,lean=(-.22,0))
        solid(x,4.612,.42,.337)
    block(w/2,8.733,.019,w,8.426,.014,'8e8b83')
    banyan(1.107,3.364,12.659,37,ivy=True)
    for i,x in enumerate([5.531,20.486]):
        if i:
            banyan(x,3.043,11.314,446)
        else:
            planting(x,3.186,7.593,2.341,55)
    bed(3.044,7.512,3.434,1.537,.324)
    for x in (1.911,2.102,2.371):
        tube('Tiang',(x,4.109,0),(x,4.109,6.959),.082,'564539',7)
    for j in range(4):
        scooter_at(.862+j*.927,6.478,.171,26+j)


def shutters(x,y,z,w,h):
    dark_glass(x,y,z,w,h,3,WOOD)
    block(x,y-.09,z-h/2-.101,w+.183,.276,.148,MILK)


def villa_six(w):
    sand, tile = 'e2d5ac', '4d4841'
    building('du-enam',w/2,12.702,w-1.602,11.667,7.342,sand,tile)
    roof(w/2,18.493,7.388,w-.237,13.157,3.194,tile)
    for u in (5.213,7.841,10.469,13.326):
        shutters(u,12.681,5.663,1.992,2.166)
        shutters(u,12.663,1.651,2.022,2.227)
    # Tall grey corner cladding, cream verandah and the deep bronze entry.
    for j in range(3):
        block(1.444+j*1.083,11.714,3.229,1.062,2.089,6.57,'797a72')
    block(9.388,11.862,3.69,10.543,1.86,.275,MILK)
    for x in (4.235,6.452,9.319,12.179,14.546):
        block(x,11.126,5.452,.231,.337,3.576,IVORY)
    block(8.109,11.052,4.274,7.986,.123,.973,sand)
    block(13.29,11.052,4.564,2.52,.174,.167,IVORY)
    for x in row(13.29,2.425,9):
        block(x,11.052,4.189,.116,.127,.768,IVORY)
    for x in (6.816,9.213):
        block(x,11.379,1.64,.368,.463,3.34,IVORY)
    block(12.513,10.737,3.161,5.716,1.024,.876,'62564b')
    block(14.976,11.011,1.398,.785,1.572,2.811,'695e52')
    dark_glass(12.118,11.578,1.374,4.563,2.603,4,'736453')
    label('6',14.639,10.194,3.168,.244,.369,IVORY,'timesbd.ttf')
    clipped(.172,7.146,5.436,2.074)
    clipped(9.793,14.583,8.729,1.989)
    for i,x in enumerate((.422,3.196,5.069,6.413)):
        plant(x,4.19,1.779,.063,False)
        leaves(x,4.021,1.497,.763,.438)
    bars(0,7.464,4.839,1.97,PINE,sill=.36)
    bars(7.462,13.308,4.775,1.903,'364032',sill=.065,pitch=.091)
    bars(13.623,w,4.775,1.933,'4f5649',sill=.124,pitch=.111)
    block((w+13.599)/2,4.842,.987,w-13.599,.035,1.863,'d1d2c9')
    for x in (7.399,13.484,w-.207):
        pillar(x,4.774,2.068,MILK,'ccc6af',.368)
    label('6',13.48,4.549,1.618,.111,.142,K)
    pavers(10.401,7.957,5.761,6.761,.035,64)
    grate(10.441,4.017,1.616)
    banyan(4.367,2.827,10.759,615)
    for x in (6.869,13.74,w-.48):
        plant(x,4.17,1.132)
    tube('Lampu',(14.326,.544,0),(14.326,.544,5.563),.073,RAIL,7)


def padi_sign(x,y):
    # Cantilevered yellow sign, in line with the street. Both faces read
    # correctly from their own direction, as on the double-sided photo.
    for u in (-.269,.269):
        block(x+u,y,2.349,.114,.167,4.657,COAL)
        block(x+u,y-1.727,4.564,.088,3.556,.078,COAL)
        solid(x+u,y,.13,.189)
    for z in (3.59,4.527):
        block(x,y-1.743,z,.607,3.431,.064,COAL)
    for j in range(6):
        tube('Tiang diagonal',(x-.268,y-j*.501,3.689),
             (x+.268,y-(j+1)*.501,4.547),.033,COAL,5)
    for s in (-1,1):
        with facing(x+s*.349,y-2.181,4.142,s*pi/2):
            block(0,0,0,3.359,.11,1.173,'383d3b')
            panel('Kuning',0,-.063,0,3.25,1.063,'d5902c')
            disc('Piring',1.15,-.072,0,.412,.417,IVORY)
            for i in range(5):
                disc('Padi',1.143+.088*cos(i),-.084,.101*i-.18,.116,.043,'688447',10)
            label('DELAPAN PADI',-.452,-.078,.081,2.091,.27,IVORY)
            label('Berbagi Rasa Berbagi Cerita',-.452,-.079,-.206,1.919,.106,MILK,'timesi.ttf')
    # Separate round wayfinding signs at the guard kiosk.
    for i,(word,c,ink) in enumerate([('MARVEL',W,'34453a'),('PETAK','a54a36',IVORY)]):
        with facing(x,y+.395,3.57-1.047*i,-1.011):
            tube('Cakram',(0,-.057,0),(0,.051,0),.549 if not i else .439,K,24)
            disc('Penanda',0,-.067,0,.513 if not i else .397,.513 if not i else .397,c)
            label(word,0,-.078,.004,.784 if not i else .556,.132,ink)
            if not i:
                label('Board Game Cafe',0,-.079,-.185,.571,.063,ink,'arial.ttf')


def padi(w):
    stone, steel, orange = 'a4a6a0','545957','b77f55'
    building('delapan-padi',kyai_axis(16.366),16.366,25.129,12.553,7.601,stone)
    block(13.648,15.948,5.811,24.13,1.019,3.602,'c3c3b9')
    block(9.337,15.389,5.59,15.962,.356,3.843,'818585')
    dark_glass(8.326,15.18,5.583,12.194,1.516,9,'474f50')
    block(9.655,16.969,7.69,19.157,6.693,.284,'666d6d')
    block(9.655,13.57,7.683,19.336,.177,.259,S)
    for x in (16.439,18.047,24.36):
        block(x,15.073,5.624,1.122,.41,3.966,'878d8b')
    block(22.933,21.8,8.39,6.009,6.57,1.904,IVORY)
    block(22.933,21.8,9.43,6.437,6.916,.182,'474e4b')
    for x in row(22.793,4.514,11):
        block(x,18.48,8.375,.118,.176,1.891,WOOD)
    # Low planted canopy. Recess the dark centre and vary the materials on
    # each side, including timber round the full-height glazing on the left.
    dark_glass(7.111,16.317,1.548,11.683,2.817,8,'694736')
    dark_glass(16.268,16.302,1.548,6.363,2.781,5,'343c39')
    dark_glass(21.378,16.311,1.552,3.436,2.774,4,'79583b')
    block(24.476,16.179,1.507,2.419,.26,3.048,MILK)
    block(13.318,15.587,3.292,25.924,3.28,.383,stone)
    for x in (1.014,6.349,12.042,18.971,23.064,25.956):
        block(x,14.014,1.618,.157,.23,3.263,'474943')
        solid(x,14.02,.146,.239)
    for x,width,c in ((6.321,11.502,'9faeb0'),(15.54,6.909,'7b8788'),(22.489,6.962,orange)):
        sloping_sheet(x,13.663,2.847,width,1.405,.573,c,.171)
    # Thin planter and feathery grasses visible against the upper floor.
    block(9.454,14.646,3.561,17.944,.951,.237,'737e75')
    rng=Random(92)
    for i,x in enumerate(row(9.454,17.95,64)):
        h=.502+.148*cos(i*3.8)+rng.random()*.227
        for j in range(6):
            y=14.612+rng.uniform(-.33,.33)
            u=rng.uniform(-.179,.179)
            part('Rumput jepang',[pos(x-.052,y,3.613),pos(x+.044,y,3.613),
                 pos(x+u,y-.117,3.617+h*rng.uniform(.54,1.067))],[(0,1,2)],
                 rng.choice(['7e9849','778446','53652f','617832']))
    for u in (2.124,4.465,10.412,20.274):
        plant(u,13.87,1.161)
    block(w/2,9.139,.018,w,9.198,.012,'afa89a')
    for x in row(11.877,20.876,9):
        block(x,8.945,.031,.032,8.789,.012,'8e8475')
    for i,(x,c) in enumerate([(2.373,'b8b9b2'),(5.059,'808589'),(12.481,'382e30'),
                              (15.268,'22232a'),(18.084,'f2eee3')]):
        parked(x,10.68,c,(i-1)*.019,4.412)
    for x in (2.37,5.06,12.481,15.268,18.084):
        block(x,12.954,.084,1.39,.131,.154,'a69a8a')
    # Motorcycles are at right angles to the cars on the right edge.
    for j in range(12):
        scooter_at(23.361,1.384+j*.905,pi/2+.213,23+j)
    for j in range(3):
        scooter_at(22.393-j*.932,1.824,.279,31+j)
    building('padi-pos',25.61,6.041,2.314,3.743,2.601,IVORY)
    block(25.61,7.451,2.694,2.767,4.527,.205,'775443')
    dark_glass(25.61,6.039,1.558,1.976,.937,2)
    warung(w-1.813,2.616,3.167,True)
    padi_sign(24.998,4.229)
    # Vegetation behind the guard kiosk separates the cafe and the villa.
    clipped(26.878,w-.108,6.382,1.879)
    shade(27.673,8.259,9.641,3.441,391)
    shade(27.796,14.436,11.383,3.422,404)
    for j in range(5):
        plant(27.756,6.221+1.273*j,1.724+.539*cos(j*3),.062,False)
    trunk = kyai_axis(2.932)+1.14
    banyan(trunk,2.932,11.941,320,ivy=True)
    planting(1.245,3.178,10.172,4.199,324)
    counter(trunk,2.028,.034,2.277,.375,.438,TIMBER)
    solid(trunk,2.028,2.275,.389)
    cone(1.079,5.231)
    grate(8.818,4.719,14.822,.253)
    for j in range(4):
        plant(.763,6.105+1.479*j,1.843,.051,False)


def ten(w):
    # Terracotta balcony band and the tall glass stair window are visible
    # through the branches. The iron gate is solid up to the lower rail.
    sand, clay, bronze = 'dfc7ab','bc7051','574031'
    building('du-sepuluh',w/2,9.274,w-1.061,12.546,7.143,sand,'734839')
    roof(w/2,15.426,7.294,w-.117,13.714,2.348,'704e40')
    teak(3.443,9.266,1.39,4.818,2.742,8)
    for x in row(3.443,4.637,6):
        panes(x,9.197,3.046,.334,.361,2,2,C)
    for x in (2.204,4.661,11.607):
        shutters(x,9.242,5.585,1.719,1.928)
    teak(8.533,9.21,1.61,1.897,3.104,4)
    for x in (6.738,10.332,12.553):
        shutters(x,9.218,1.78,1.163,2.462)
    block(8.55,8.729,5.481,3.683,1.226,4.161,MILK)
    panes(8.527,8.061,5.671,2.898,2.981,7,5,RAIL)
    block(w/2,8.756,3.601,w-.237,1.461,.51,clay)
    block(8.614,7.977,3.64,5.306,1.739,.521,clay)
    block(8.614,7.913,3.302,5.498,2.022,.212,IVORY)
    for x in (6.367,10.896):
        tube('Kolom',(x,7.503,.133),(x,7.503,3.231),.16,IVORY,12)
        for z in (.259,3.085):
            block(x,7.503,z,.407,.403,.236,C)
    block(8.614,8.496,.116,5.484,2.711,.203,'b99879')
    # Broad terracotta eave and shaded right-hand veranda beside Delapan Padi.
    for x in (15.578,18.892,21.116,24.193):
        shutters(x,9.235,5.509,1.643,1.987)
        shutters(x,9.227,1.765,1.797,2.369)
    block(19.249,8.679,3.262,13.294,1.656,.217,MILK)
    block(19.249,8.643,.136,13.257,1.689,.281,'ae937b')
    for x in (13.315,18.856,24.48):
        tube('Pilar serambi',(x,8.154,.218),(x,8.154,3.131),.164,IVORY,10)
    garden(12.041,w-.116,5.109,7.717)
    for x in (.234,5.922,9.797,13.803,17.987,22.199,w-.276):
        pillar(x,4.788,1.918,clay,bronze,.409)
        block(x,4.554,1.08,.262,.047,1.037,'523e33')
    bars(.426,5.701,4.824,1.563,bronze,sill=.543,base='483a31',pitch=.119)
    bars(6.039,w-.506,4.847,1.617,bronze,sill=.501,base=clay,pitch=.147)
    for u in row(w*.5,w-.863,41):
        block(u,4.748,1.066,.067,.069,.094,BRASS)
    label('10',5.92,4.511,1.193,.214,.138,'d2bf93')
    bed(6.134,w-.676,3.654,.793,.418)
    for j,x in enumerate((7.917,11.658,15.64,22.634)):
        planting(x,3.479,9.317,3.934,125+j)
    for j,x in enumerate(row(10.19,7.124,6)):
        plant(x,5.752,.953+.297*sin(j),.036,False)
    banyan(5.621,2.937,12.12,735,ivy=True)
    banyan(18.896,2.84,13.685,798)
    for x in row(19.59,11.151,9):
        plant(x,5.914,.852+.36*sin(x),.058,False)
    clipped(22.921,w-.054,5.882,1.163)
    for i in range(3):
        tube('Tiang besi',(.327+i*.213,3.587,0),(.327+i*.213,3.587,7.415),.076,'534136',8)


def diamond_gate(a,b,y,h,gate=False):
    # Repeating nested squares with a diagonal centre picket.
    w = b-a
    solid((a+b)/2,y,w,.142)
    block((a+b)/2,y,.181,w,.157,.328,IVORY)
    for z in (.362,h-.053,(h+.332)/2):
        block((a+b)/2,y,z,w,.074,.055,IVORY)
    n=round(w/.61)
    for i,x in enumerate(row((a+b)/2,w,n)):
        u=x-w/n/2
        block(u,y,(h+.327)/2,.041,.07,h-.328,MILK)
        for j,z in enumerate(row((h+.342)/2,h-.439,2)):
            if gate and i%2==j:
                block(x,y,z,.28,.066,.28,'dddcd0')
            else:
                for s in (-1,1):
                    block(x+s*.116,y,z,.022,.037,.228,IVORY)
                    block(x,y,z+s*.116,.252,.037,.022,IVORY)
                    for r in (-1,1):
                        tube('Silang',(x+s*.193,y-.036,z),(x,y-.036,z+r*.193),.016,IVORY,5)
            for s in (-1,1):
                block(x,y,z+s*.221,.035,.037,.172,IVORY)


def twelve(w):
    brick = 'ac825e'
    building('du-duabelas',w/2,10.211,w-.54,11.881,7.236,IVORY,'58483b')
    roof(w/2,16.081,7.318,w-.055,13.283,2.41,'534338')
    block(5.037,9.882,1.834,8.143,.745,3.579,brick)
    for z in row(1.853,3.381,8):
        block(5.047,9.501,z,8.109,.026,.017,'826248')
    teak(3.892,9.431,1.491,5.312,2.927,8)
    label('12',7.008,9.464,1.823,.333,.271,W,'timesbd.ttf')
    shutters(11.41,10.157,1.74,2.491,2.296)
    for i,x in enumerate((1.921,4.384,8.839,11.252)):
        shutters(x,10.155,5.624,1.328,2.19)
    block(12.737,9.942,5.64,.357,.93,3.612,brick)
    block(w/2,8.919,3.557,w-.34,3.013,.361,W)
    block(w/2,8.734,3.844,w-.423,2.678,.174,IVORY)
    for x in (14.661,17.117,19.78,22.897):
        shutters(x,10.165,5.621,1.487,2.065)
        shutters(x,10.148,1.649,1.622,2.489)
    block(16.776,9.408,1.659,.658,1.674,3.386,brick)
    block(22.216,9.408,1.659,.678,1.674,3.386,brick)
    garden(8.42,w-.187,5.194,8.984)
    for x in (.397,7.544,9.467,12.911,16.847,20.761,w-.249):
        pillar(x,4.844,1.867,W,MILK,.304)
    diamond_gate(.581,7.349,4.792,1.537,True)
    diamond_gate(7.714,9.326,4.792,1.566)
    diamond_gate(9.661,12.729,4.792,1.566)
    for left,right in ((12.911,16.847),(16.847,20.761),(20.761,w-.249)):
        diamond_gate(left+.172,right-.172,4.792,1.561)
        bed(left+.122,right-.112,4.041,.796,.462,.038,IVORY)
    for x in row(18.614,10.634,9):
        plant(x,5.751,1.324+.264*cos(x),.067,False)
    banyan(20.917,2.494,12.653,913,ivy=True)
    shade(15.885,2.677,6.917,2.342,119)
    label('12',.417,4.643,1.379,.191,.142,COAL)
    parked(4.166,7.139,'27272b',.006,4.085)
    block(10.39,4.171,.138,6.841,.594,.225,IVORY)
    for x in row(10.394,6.649,9):
        plant(x,4.15,.814,.207,False)
    # Two circular tree beds and a shallow curved half planter.
    for i,x in enumerate((8.429,11.774)):
        tube('Bak bulat',(x,2.775,.042),(x,2.775,.234),.841,IVORY,24)
        tube('Tanah',(x,2.775,.234),(x,2.775,.247),.763,EARTH,24)
        for j in range(5):
            plant(x+.36*cos(j*1.257),2.775+.36*sin(j*1.257),.624,.242,False)
        solid(x,2.775,1.334,1.334)
    for i in range(12):
        a=(i-5.5)*.109
        x,y = 10.23+2.241*sin(a),6.317-2.241*cos(a)
        with facing(x,y,0,a):
            block(0,0,.698,.256,.163,.383,W)
        if i%2==1:
            plant(x,y+.073,.78,.756,False)
    banyan(6.62,2.706,11.569,833)
    planting(10.107,3.431,4.19,1.674,376)
    tube('Tiang',(5.681,.544,0),(5.681,.544,5.931),.069,'646a65',7)


def fourteen(w):
    building('du-empatbelas',w*.5,9.409,w-.669,10.346,6.252,IVORY,'544739')
    roof(w*.5,14.413,6.349,w-.132,11.589,2.546,'604739')
    teak(4.756,9.383,1.523,4.042,2.968,6)
    for x in (2.194,5.193):
        shutters(x,9.373,4.663,1.416,2.081)
    for x in (8.642,12.134,15.755,19.743):
        shutters(x,9.253,4.842,1.691,1.674)
        shutters(x,9.231,1.718,1.854,2.389)
    garden(7.181,w-.169,5.38,8.474)
    block(w*.5,8.51,3.242,w-.257,2.053,.277,IVORY)
    bars(.076,w-.065,4.951,1.64,W,sill=.311,base=MILK)
    for x in (2.663,6.839):
        pillar(x,4.882,1.914,MILK,W,.316)
    clipped(0,2.459,4.622)
    clipped(7.041,w,4.611)
    bed(.112,2.19,2.683,1.833,.386)
    banyan(1.265,3.15,12.36,852,ivy=True)
    tube('Tiang',(6.261,.752,.021),(6.261,.752,5.409),.049,M,7)
    for i in range(8):
        tube('Marka',(6.261,.752,.164+i*.214),(6.261,.752,.377+i*.214),
             .064,W if i%2 else A,7)
    bed(7.044,w-.126,3.137,1.664,.483)
    clipped(7.135,w-.067,2.208,.343,.044)
    for i,x in enumerate((9.473,12.441,14.95,17.627,20.639)):
        plant(x,3.187,.881+.24*cos(x),.153,False)
        if i%2==0:
            planting(x,3.464,6.481+.766*i,3.234,871+i)
    banyan(14.093,3.216,12.495,753)
    pavers(4.755,4.346,3.947,8.559,.043,190)
    label('14',6.83,4.682,1.399,.149,.102,K)


def sixteen(w):
    building('du-enambelas',w/2,12.512,w-1.166,10.599,6.883,'dadacb','565245')
    roof(w/2,17.686,6.991,w-.221,11.629,2.523,'464337')
    for x in (2.49,5.016,8.499):
        shutters(x,12.486,5.113,1.522,1.834)
    dark_glass(5.384,12.48,1.667,6.748,2.79,6)
    block(5.582,10.614,3.334,8.421,4.173,.341,MILK)
    for x in (1.692,9.431):
        block(x,8.989,1.658,.303,.314,3.287,RAIL)
        block(x,8.989,1.623,.328,.341,3.181,COAL)
    vent(7.038,12.378,4.584)
    for j in range(5):
        scooter_at(2.493+j*1.188,10.361,.02*j,48+j)
    for x in (12.268,16.914,20.174,23.943):
        shutters(x,12.436,5.318,1.987,1.971)
        shutters(x,12.437,1.757,2.569,2.518)
    roof(18.326,11.313,3.267,16.651,3.124,1.228,'484742')
    for x in (11.253,16.899,22.586,25.342):
        block(x,10.181,1.645,.238,.263,3.249,'a2a397')
    garden(10.118,w-.24,4.837,9.983)
    banyan(18.136,3.495,13.017,714)
    for i,x in enumerate((14.177,21.593,24.768)):
        planting(x,3.182,7.652+i*.574,3.519,876+i)
    bars(.075,w-.06,4.673,1.809,INK,sill=.095,pitch=.172)
    for x in row(5.861,4.529,22):
        block(x,4.621,.889,.158,.103,1.401,'74503f')
    for x in (.342,3.399,8.354,13.654,19.485,24.218,w-.362):
        pillar(x,4.653,1.994,'333732',RAIL,.319)
    clipped(.091,3.085,4.425,1.788)
    clipped(8.616,w,4.463,1.883)
    label('16',8.355,4.444,1.409,.213,.164,'d2c882','timesbd.ttf')
    for a,b in ((.011,3.423),(8.493,w)):
        bed(a,b,3.149,1.678,.596)
        clipped(a,b,2.361,.443,.046)
    pavers(5.889,4.774,4.438,8.956,.046,99)
    banyan(10.394,3.591,11.942,341,ivy=True)
    planting(1.673,3.904,8.189,3.408,254)
    tube('Lampu',(7.891,5.277,.031),(7.891,5.277,2.357),.051,INK,8)
    tube('Leher',(7.891,5.277,2.357),(7.463,5.277,3.175),.049,INK,8)
    block(7.397,5.277,3.177,.254,.375,.072,COAL)


def eighteen(w):
    building('du-delapanbelas',w/2,10.632,w-.73,11.516,6.618,'ded7b9','5c493e')
    roof(w/2,16.365,6.724,w+.106,12.314,2.717,'55463a')
    for x in (1.61,4.277,6.931):
        shutters(x,10.579,4.836,1.524,1.885)
    dark_glass(3.81,10.61,1.455,5.844,2.477,5,WOOD)
    block(4.14,9.561,3.051,7.491,2.943,.22,MILK)
    # The western edge touches the brown carport. The white gate is on the
    # same fence line, independent of the terrace further back.
    for x in (10.258,13.49,17.344):
        shutters(x,10.589,4.907,1.647,1.671)
        shutters(x,10.542,1.625,1.686,2.212)
    block(6.147,9.696,3.896,10.437,1.986,1.186,'dbdac6')
    block(6.147,9.654,4.489,10.588,2.067,.117,MILK)
    sloping_sheet(6.152,8.275,6.165,10.896,2.443,.166,'514a3e')
    for x in (1.239,6.427,11.052):
        block(x,8.751,3.167,.09,.091,6.053,COAL)
    garden(4.176,w-.075,5.533,8.498)
    garden(9.147,w-.075,1.83,4.555,'564933')
    banyan(12.294,2.95,13.431,607,ivy=True)
    shade(17.679,3.302,8.145,3.723,659)
    bed(9.265,w-.132,3.778,1.137,.583)
    bars(.29,w,5.123,1.738,IVORY,sill=.104)
    for x in (.352,3.779):
        pillar(x,5.126,1.798,'908771',C,.368)
    label('18',.354,4.89,1.079,.224,.174,W)
    clipped(3.997,w,5.031,1.739)
    # Three linked stalls under canvas, clear of the white entrance.
    banyan(4.422,3.529,11.887,44)
    for i in range(5):
        plant(3.92+.259*i,2.732,.461+.107*i)
    warung(7.35,2.023,2.546)
    tarpaulin(5.746,1.413,1.944,3.073,2.558,.583,'344981')
    tarpaulin(7.613,1.057,2.153,1.433,2.453,.363,'909bb6')
    for x,y in ((4.826,1.547),(6.666,1.547),(6.595,1.191),(8.631,1.191)):
        solid(x,y,.094,.102)
    # Red side awning, under the blue rain cover.
    with facing(4.814,2.936,1.407,-pi/2):
        block(0,0,0,2.707,.037,1.216,'ae3530')
        label('WARUNG',0,-.031,.213,1.965,.248,IVORY)
        label('MIE  •  KOPI',0,-.031,-.234,1.864,.187,IVORY)
    block(5.391,2.209,1.37,.086,.095,2.655,'81623f')
    solid(5.422,2.956,.91,1.75)
    stool(5.503,2.814,'804229')
    for j,(word,c,ink) in enumerate([('MIE SEDAAP',IVORY,R),('ES TEH','324e8f',W)]):
        z=1.768-.814*j
        block(5.536,2.116,z,1.277,.073,.791,c)
        label(word,5.54,2.069,z+.127,1.139,.189,ink)
        label('FAVORIT SEMUA',5.54,2.069,z-.079,.929,.106,ink)
        block(5.54,2.067,z-.312,1.267,.012,.088,'98a44e')
    counter(6.997,1.223,.025,1.841,.317,.396)
    solid(6.997,1.223,1.84,.317)
    block(7.181,1.836,.47,1.337,.108,.672,'ae2425')
    label('Teh Pucuk',7.184,1.776,.549,.859,.143,W)
    plant(w-.137,1.685,1.053)
    utility_pole(5.029,3.494,6.645)


if __name__ == '__main__':
    plan = json.loads((ROOT/'src/lab3d/dagoPasupatiLots.json').read_text(encoding='utf-8'))
    island = next(lot for lot in plan['lots'] if 'slip' in lot)
    base = next(lot['turn'][-2] for lot in plan['lots'] if 'turn' in lot)
    # Match the first paving stone to the end of the black-and-white curve.
    slip_x, slip_y = island['slip'][0]
    from pasupati_warung import HEADING
    edge = round((slip_x-base[0])*cos(HEADING)+(slip_y-base[1])*sin(HEADING), 3)
    with property_lot(base,'taman-itb',edge,12.25,29,guide=True) as w:
        forecourt(w)
    k = PADI_SHIFT
    with property_lot(base,'halaman-itb',12.25,27+k,27,[(8.67+k,12.16+k)]) as w:
        itb_lawn(k)
        with oriented_site(k,0,0):
            gate_annex(w-k)
    with property_lot(base,'mwa-itb',27+k,54.55+k,28,[(21.26,27.33)],
                      'Majelis Wali Amanat - Senat Akademik ITB',24.357) as w:
        itb(w)
    with property_lot(base,'dipati-6',54.55+k,71.55+k,26,[(7.489,16.68)]) as w:
        villa_six(w)
    with property_lot(base,'delapan-padi',71.55+k,JOIN,30,[(2.49,6.1),(8.02,16.48),(19.136,22.18)],
                      'Delapan Padi',kyai_axis(1.32)) as w:
        padi(w)
    # Allocate the frontage between the two measured street axes. The
    # extra width belongs to the verandas, side gardens and shaded fences.
    s=HOUSE_START
    with property_lot(base,'dipati-10',s[10],s[12],25,[(.477,5.216)]) as w:
        ten(w)
    with property_lot(base,'dipati-12',s[12],s[14],25,[(.523,6.829)]) as w:
        twelve(w)
    with property_lot(base,'dipati-14',s[14],s[16],23,[(2.762,6.701)]) as w:
        fourteen(w)
    with property_lot(base,'dipati-16',s[16],s[18],25,[(3.58,8.169)]) as w:
        sixteen(w)
    with property_lot(base,'dipati-18',s[18],s['carport'],24,[(.428,3.614)]) as w:
        eighteen(w)
    pager_to_penata(base)

    def camera(t,d,z):
        x,y = du_point(base,t,d)
        return x, y+front, z
    export_street('Dipati',camera(JUNCTION+5*CS,-HALF_DU+5*SN,2.285),
                  camera(JOIN-kyai_axis(16.366),-2*HALF_DU-16.366,3.341),17.66,34)
