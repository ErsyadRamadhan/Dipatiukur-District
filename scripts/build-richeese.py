"""Blender 5.2: blender -b --factory-startup -P scripts/build-richeese.py

Richeese Factory DU / Raden Patah. Modelled from the six supplied street
views, in metres. The 17 m DU frontage and parking slots anchor the scale.
Depth (17.5 m) and parapet (7.95 m) are estimates from the bay proportions.
Origin = left jamb of the DU frontage, local X along it, Y into the site.
The game supplies the surrounding paving, trees, vehicles and street props.
"""
import sys
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random

sys.path.insert(0, str(Path(__file__).parent))
from du_blender import artwork, box, disc, export, glass, graphic, letters, panel, part, pos, section, tube

rng = Random(95)
W, D, H = 17, 17.5, 7.95
steel, trim, dark = '20242b', '383b40', '15171d'
stone, tile = '797c84', 'aea699'
gold, red = 'ffb332', 'be2932'
ivory, silver = 'fff8e5', 'b8b6ad'


section('01  Structure')
box('Terrazzo', 8.32, 9.38, .16, 16.24, 16.24, .32, tile)
box('Lantai 2', 8.5, 8.79, 3.78, W, 17.42, .38, trim)
box('Roof deck', 8.5, 8.76, 7.48, W, 17.48, .38, trim)
box('Parapet', 8.5, D/2, 7.73, W, D, .42, stone)
box('Coping', 8.5, D/2, H-.01, W+.06, D+.06, .055, '5b606a')
box('Flat roof', 8.5, D/2, 7.976, W-.45, D-.45, .022, '92928d')
box('North wall', .16, D/2, 3.74, .28, D-.1, 7.48, stone)
box('East wall', 7.49, D-.18, 3.74, 14.92, .32, 7.48, stone)
box('Kitchen', 5.32, 11.32, 3.68, 10.34, 11.93, 7.36, '51443c')
box('Dining wall', 10.85, 4.85, 1.96, 7.65, .18, 3.27, '765740')
box('Balcony lining', 8.99, 4.84, 5.62, 12.1, .2, 3.29, '684935')
for x in (3.3, 9.2, 13.4):
    box('Support', x, 2.66, 5.62, .23, .23, 3.3, trim)
for x in (4.15, 5.48, 9.02, 10.52):
    box('Ventilator', 15.1, x, 8.22, .78, .89, .49, '707780')
    box('Vent hood', 15.1, x, 8.48, .86, .98, .06, trim)
    for i in range(4):
        box('Grille', 15.497, x, 8.1+.085*i, .024, .72, .044, steel)


def acp(a, b, count):
    box('Pier', (a+b)/2, .921, 3.96, b-a, 1.842, 7.92, '545762')
    width = (b-a)/count
    for i in range(count):
        for j in range(6):
            box('ACP', a+width*(i+.5), -.026, (j+.5)*1.32, width-.014, .056,
                1.307, rng.choice(('85868e','84858d','86878f','888990')), 'Satin')
    box('Skirting', (a+b)/2, -.04, .073, b-a, .06, .146, '61626a')


def light(x, y, z):
    for i, (r,color,finish) in enumerate(((.108,dark,'Matte'),(.076,'ffe1a1','Lights'))):
        points = [pos(x + r*sin(tau*k/10), y + r*cos(tau*k/10), z-.009-i*.004) for k in range(10)]
        part('Downlight', points, [tuple(range(10))], color, finish)


def table(x, y, floor):
    box('Oak table', x, y, floor+.74, .76, .62, .053, 'ca9864')
    box('Stem', x, y, floor+.36, .072, .072, .72, steel)
    box('Base', x, y, floor+.02, .44, .36, .04, steel)
    for k in (-1,1):
        xx = x+k*.54
        box('Seat', xx, y, floor+.457, .39, .4, .055, '7b4832')
        box('Backrest', xx+k*.19, y, floor+.744, .04, .396, .25, '644332')
        for dx in (-1,1):
            for dy in (-1,1):
                h = .675 if dx == k else .437
                box('Chair leg', xx+dx*.165, y+dy*.157, floor+h/2, .031, .031, h, steel)
    tube('Cup', (x-.14, y, floor+.77), (x-.14, y, floor+.91), .039, ivory, 8, r2=.057)
    tube('Straw', (x-.14,y,floor+.9), (x-.124,y,floor+.986), .008, red, 5)


def gallery(a, b, panes, side=False):
    mid = (a+b)/2
    w = b-a
    box('Lintel', mid, .56, 7.55, w, 1.22, .77, '80838b', 'Satin')
    box('Reveal', mid, .065, 7.12, w, .19, .09, '555965')
    box('Shadow band', mid, .113, 3.69, w, .2, .42, steel)
    box('Cill', mid, .05, 3.95, w, .21, .25, '949599', 'Satin')
    box('Balcony floor', mid, 1.4, 4, w, 2.65, .105, '72695d')
    glass('Smoke glass', mid, .163, 4.554, w-.06, 1)
    for i in range(panes+1):
        box('Post', a+.033+(w-.066)*i/panes, .162, 4.55, .046, .057, 1.03, steel)
    for height in (4.11, 5.06):
        box('Rail', mid, .16, height, w, .068, .059, steel)
    for i in range(panes):
        light(a+(i+.5)*w/panes, 1.05, 7.29)
        light(a+(i+.5)*w/panes, .81, 3.59)
    for i in range(1 if side else 2):
        table(mid if side else mid-1.29+2.54*i, 1.08, 4.055)


def glazing(a, b, y, panes, door=-1):
    glass('Glazing', (a+b)/2, y, 1.926, b-a, 3.15)
    for height in (.4, 2.88, 3.47):
        box('Transom', (a+b)/2, y, height, b-a, .097, .095, steel)
    for i in range(panes+1):
        x = a+(b-a)*i/panes
        box('Mullion', x, y, 1.95, .057, .09, 3.21, dark)
        if i == door:
            for off in (-.105,.105):
                tube('Door handle', (x+off,y-.146,1.19), (x+off,y-.146,1.97), .019, silver, 8, 'Satin')
                for h in (1.25,1.91):
                    box('Bracket', x+off, y-.08, h, .03, .145, .033, silver, 'Satin')


section('02  Jl. Dipati Ukur')
acp(0,3.81,4)
acp(9.09,10.57,1)
gallery(3.81,9.09,4)
glazing(3.81,9.09,1.71,6,3)
for i in range(3):
    box('Porch step', 6.45, .6+.166*i, (i+1)*.054, 5.27, 2.23-.332*i, (i+1)*.108, tile)
    box('Nosing', 6.45, -.513+.332*i, (i+1)*.108-.017, 5.265, .02, .03, 'd0c7b0')
for x in (4.69,8.21):
    table(x,.974,.324)
box('Ceiling reveal', 6.45, .65, 3.51, 5.28, .1, .047, '575a62')
box('Tiled POS', 6.45, 4.55, .87, 4.86, 1.1, 1.1, '942027')
box('Countertop', 6.45, 4.55, 1.45, 4.98, 1.16, .09, 'c19e75')
for x in (5.49,7.44):
    box('Terminal', x, 4.42, 1.65, .43, .24, .31, steel)
for i in range(18):
    box('Timber slats', 3.95+i*.29,4.72,5.64,.074,.09,3.28,'543a2a')
letters('TAKE A BREAK',6.42,4.655,5.91,3.87,.38,'eac392','impact.ttf')
for x in (5.1, 6.4, 7.7):
    light(x, 3.99, 7.29)
    light(x, 3.76, 3.59)

section('03  Medallion and ice cream lightbox')
tube('Bronze rim', (1.905,-.04,6.22),(1.905,-.244,6.22),1.237,'d69a32',64,'Satin')
# The chef's cuff projects past the circle. Follow its outer silhouette,
# keeping the full OK gesture and the original gold gradient on the lightbox.
outline = [(222.5+193*cos(tau*i/96), 223.5-193*sin(tau*i/96)) for i in range(96)]
outline[53:60] = [(37,281),(33,289),(31,302),(34,315),(41,326),(51,334),
                  (62,339),(71,341),(78,348)]
artwork('RF-Chef', 'richeese-chef.png',
        [pos(1.905+(x-222.5)*.00639, -.251, 6.22+(223.5-y)*.00639) for x,y in outline],
        [(x/447, 1-y/447) for x,y in outline])
box('Display case',1.905,-.105,2.36,1.91,.136,1.86,steel)
panel('Ice cream',1.905,-.178,2.36,1.76,1.72,'657580')
for x,cream,delta in ((1.59,'fff7d4',0),(2.215,'ffdc59',.12)):
    graphic('Cornet',-.185,[(x-.182,2.395+delta),(x+.182,2.395+delta),(x,1.82+delta)],gold)
    for i in range(4):
        disc('Whip',x+.043*sin(i*2),-.191-i*.004,2.424+.112*i+delta,.235-i*.042,.104,cream,12)
letters('ICE CREAM',2.12,-.218,1.775,1.09,.155,ivory,'impact.ttf')

section('04  Walnut corner and illuminated letters')
box('Upper corner',13.785,2.653,5.733,6.43,5.326,3.835,'412d24')
box('Canopy',13.785,2.603,3.623,6.566,5.547,.287,steel)
box('Corner bench',12.42,3.91,.562,3.61,.639,.49,'64362b')
box('Upholstery',12.42,4.136,1.08,3.61,.189,.673,'8d342b')
box('Corner screen',14.79,4.224,1.958,1.989,.28,3.27,'43362f')
for i in range(13):
    box('Oak louvre', 13.885+i*.147,4.051,1.953,.056,.089,3.25,'926041')
for i in range(23):
    color = rng.choice(('77513e','7e5640','825d46','7b543c','79543e'))
    box('Walnut DU',13.795,-.052,3.86+i*.167,6.442,.104,.159,color)
    box('Walnut Raden Patah',17.035,2.62,3.86+i*.167,.087,5.42,.159,color)
for x in (11.12,12.64,14.25,15.9):
    light(x,.56,3.48)
for y in (2,3.45,4.86):
    light(16.475,y,3.48)
# Channel letters and the long sweep of the capital R.
letters('Richeese',13.4,-.201,6.307,4.32,1.016,'fffdf5','FORTE.TTF',.188,.083)
letters('TM',15.729,-.204,6.608,.26,.148,ivory,'arialbd.ttf',.156)
letters('Factory',14.779,-.202,4.957,3.215,1.078,gold,'BRUSHSCI.TTF',.174)
swoosh = [(11.658,6.142),(11.9,6.052),(12.031,5.817),(12.164,5.722),(12.32,5.676),
          (13.15,5.718),(14.4,5.731),(15.63,5.685),(15.59,5.638),(14.41,5.596),
          (13.45,5.545),(12.925,5.494),(12.433,5.448),(12.14,5.473),(11.934,5.551),
          (11.782,5.726)]
graphic('R underline',-.312,swoosh,'fffdf5')
for i,(x,z) in enumerate(swoosh):
    u,v = swoosh[i-1]
    part('R returns', [pos(u,-.312,v),pos(x,-.312,z),pos(x,-.097,z),pos(u,-.097,v)],[(0,1,2,3)],'d4c7ad')
for x,y,dx,dy in ((12.2,.4,.25,-.1),(15,.4,-.27,-.08),(16.75,.4,.16,.07),(16.75,1.8,-.17,.26)):
    box('Angled SHS',x+dx/2,y+dy/2,1.755,.112,.112,3.51,steel,'Satin',(dx,dy))
    box('Footplate',x,y,.052,.208,.208,.104,trim)
glazing(10.56,15.74,1.795,4)
for x in (11.66,13.69):
    table(x,2.692,.325)
    tube('Pendant cable',(x,2.692,2.626),(x,2.692,3.61),.012,steel,6)
    tube('Pendant',(x,2.692,2.527),(x,2.692,2.76),.229,steel,12,r2=.092)
    light(x,2.692,2.528)
box('Planter',13.61,1.136,.182,4.61,.728,.364,'99958b')
box('Soil',13.61,1.136,.363,4.44,.61,.036,'39342b')
for i in range(34):
    x, y = rng.uniform(11.46,15.74), rng.uniform(.9,1.392)
    for j in range(5):
        tips = [(x,y,.377),(x-.051,y,.563),(x+rng.uniform(-.242,.239),y+rng.uniform(-.19,.19),
                                              rng.uniform(.648,.988)),(x+.056,y,.548)]
        part('Lili paris', [pos(*p) for p in tips],[(0,3,2),(0,2,1)],
             rng.choice(('61743d','909932','667c2a','3e582c','a4ae54')))

section('05  Jl. Raden Patah', origin=(W,0,0), angle=pi/2)
glazing(1.795,5.32,1.26,3)
acp(5.32,6.37,1)
acp(10.1,13.06,3)
gallery(6.37,10.1,3,side=True)
box('Entrance landing',8.24,.63,.16,3.73,1.316,.32,tile)
box('Entrance step',8.24,-.181,.078,3.725,.3,.156,stone)
glazing(6.37,10.1,1.187,4,3)
box('Spandrel',7.294,1.149,.916,1.812,.21,1.197,'706e66')
box('Gallery wall',8.26,4.25,5.63,4.6,.18,3.38,'765740')
box('Dark pier',9.42,2.217,5.61,.225,.24,3.39,steel)
box('Side lining',8.26,4.24,1.913,4.6,.18,3.36,'51443c')
letters('TAKE A BREAK',8.154,4.144,5.956,2.969,.292,'d2a479','impact.ttf')
box('Rear bay',15.28,1.25,5.738,4.44,2.438,4.303,dark)
# Continue the corrugation above and below the recessed six-light window.
for i in range(46):
    x = 13.106+i*.0964
    for z,h in ([(5.746,4.308)] if x<13.798 or x>16.749 else [(3.98,.816),(7.375,1.03)]):
        box('Rib',x,.005,z,.051,.128,h,'2b2e35','Satin')
box('Bay sill',15.28,-.021,3.585,4.465,.234,.125,trim)
for i in range(3):
    for j in range(2):
        panel('Frosting',14.312+i*.969,-.067,5.042+j*1.164,.935,1.13,
              ('778691','657884','748492','829096','606f75','687476')[2*i+j],'Satin')
for x in (13.82,14.79,15.76,16.73):
    box('Window stile',x,-.127,5.62,.095,.237,2.51,steel,'Satin')
for z in (4.421,5.62,6.824):
    box('Frame',15.276,-.139,z,3.02,.263,.114,steel,'Satin')
box('Delivery bay',15.28,2.24,1.855,4.46,.24,3.71,'524d47')
box('End wall',17.394,1.051,1.825,.211,2.084,3.65,stone)
box('Utility door',15.448,2.066,1.434,1.19,.098,2.286,steel)
panel('Door panel',15.448,2.011,1.421,1.026,2.09,'353238')
box('Latch',15.82,1.968,1.399,.194,.084,.04,silver)
box('Side window',13.805,2.027,1.986,1.429,.207,1.495,steel)
for z in (1.52,1.96,2.4):
    panel('Awning glass',13.82,1.919,z,1.278,.387,'3d4b50','Satin')
box('Paving',15.28,.643,.161,4.423,1.315,.322,'8c8983')
box('Step',15.28,-.18,.081,4.42,.329,.162,'7c7a77')
for i in range(3):
    for j in range(2):
        x, z = 14.035+.4*j,.32+.409*i
        tube('Container',(x,.768,z),(x,.768,z+.406),.153,'dadbd6',12,r2=.183)
        tube('Label',(x,.768,z+.102),(x,.768,z+.318),.17,'324065',12,r2=.184)
        tube('Lid',(x,.768,z+.38),(x,.768,z+.41),.19,trim,12)
light(15.46,1.121,3.59)

section('06  Menu boards')
def poster(x, y, z, size, color, title):
    w, h = size, size*1.175
    panel('Promotion',x,y,z,w,h,color)
    if size > .55:
        letters(title,x,y-.009,z+.368*h,w*.837,h*.137,ivory,'impact.ttf')
    else:
        for i in range(2):
            panel('Specials',x,y-.008,z+(.31+.108*i)*h,w*(.53+i*.261),h*.052,ivory)
    disc('Plate',x,y-.013,z-.068*w,.407*w,.247*w,'f3dbad',14)
    for i in range(4):
        px = x + rng.uniform(-.21,.19)*w
        pz = z + rng.uniform(-.166,.025)*h
        disc('Chicken',px,y-.016-i*.003,pz,.123*w,.118*w,rng.choice(('b9441d','e77720','e99d23')),8)
    panel('Promotion band',x,y-.039,z-.372*h,w*.92,.105*h,'f5b938')
    panel('Small print',x,y-.04,z-.469*h,w*.86,.022*h,ivory)


for i,(bg,title) in enumerate((('b52129','FIRE'),('e07625','COMBO'),('923538','CHEESE'),
                               ('922540','LAVA'),('463431','BBQ'),('af3520','SPICY'))):
    poster(4.455+i*.8,4.091,2.538,.757,bg,title)
for i,bg in enumerate(('c71e21','cd7231','67202a','4890a3')):
    poster(4.219+i*.394,1.623,2.462,.363,bg,'FIRE')
poster(8.495,1.627,2.275,.586,'7e3347','COMBO')
poster(5.39,1.624,1.914,.372,'dc6722','FIRE')
section('07  Side posters', origin=(W,0,0), angle=pi/2)
poster(7.596,1.108,2.354,.614,'b5651f','FIRE')

# Shallow fabric waves below the fascia, as in the corner view.
for right, start, end, n in ((False,3.81,9.09,5),(False,10.5,17.12,6),(True,-.12,5.32,5)):
    section('08  Bunting ' + ('Raden Patah' if right else 'Dipati Ukur'),
            origin=(W,0,0) if right else (0,0,0), angle=pi/2 if right else 0)
    for j in range(n):
        for layer, color in enumerate((red,'f6f3e9')):
            pts = []
            faces = []
            for i in range(9):
                wave = sin(i*pi/8)
                x = start+(end-start)*(j+i/8)/n
                for k in (layer, layer+1):
                    pts.append(pos(x,-.147-.059*wave-.018*k,3.48-k*(.173+.072*wave)))
                if i:
                    t = 2*i
                    faces.append((t-2,t-1,t+1,t))
            part('Merah Putih',pts,faces,color)

export('Richeese-Factory-DU', 'RF', (21,-21,5.25), (9,3,3.8), 38, 26)
