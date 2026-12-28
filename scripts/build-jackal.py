"""Blender -b --factory-startup -P scripts/build-jackal.py

Dipati Ukur 89. Metres, +Y into the DU garage, -X faces Raden Patah.
The van envelope and the two rows of windows set the storey heights.
"""
from math import pi, sin, cos, sqrt
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parent))
from du_blender import artwork, box, disc, export, graphic, letters, panel, part, pos, section, tube

W, D, CUT = 16.7, 29.6, 3.4
DECK = 1.15
LIFT = .48  # Floor above the 4.17 m clear garage opening.
RAMP_L, RAMP_R = 5.75, 12.45
BLUE, INK, WHITE, GOLD = '2464cd', '18325b', 'e5e6e4', 'ffbf35'
METAL, DARK, CEMENT = '677581', '252d36', 'a9a9a6'


def slab(name, shape, lo, hi, color):
    n = len(shape)
    sides = [(i, (i+1)%n, (i+1)%n+n, i+n) for i in range(n)]
    part(name, [pos(x,y,z) for z in (lo,hi) for x,y in shape],
         [tuple(reversed(range(n))), tuple(range(n,2*n)), *sides], color)


def fascia(name, shape, depth, color):
    # The blue panel stands proud of the silver wall at both corners.
    n = len(shape)
    part(name, [pos(x,y,z) for y in (-depth,0) for x,z in shape],
         [tuple(range(n)), tuple(reversed(range(n,2*n)))] +
         [(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)], color, 'Satin')


def windows(x, h, w, height=1.42):
    box('Window reveal', x,-.038,h,w,.10,height,DARK)
    panel('Tinted office glazing', x,-.093,h,w-.09,height-.1,'435469','Satin')
    panel('Transom reflection', x,-.095,h+height*.34,w-.10,height*.24,'728496','Satin')
    panel('Blind', x,-.096,h-.12,w*.62,height*.69,'686a73')
    for side in (-1,1):
        box('Casement', x+side*w*.32,-.115,h,.042,.06,height,METAL)
    box('Header', x,-.117,h+height*.21,w,.05,.041,DARK)
    box('Sill', x,-.10,h-height/2,w+.08,.21,.075,'c4c9cd')


def rails(a,b,y):
    for h in (DECK+.50, DECK+.92):
        tube('Safety rail',(a,y,h),(b,y,h),.044,METAL,8,'Satin')
    count = round((b-a)/3.3)
    for i in range(count+1):
        x = a+.11+(b-a-.22)*i/count
        box('Pier',x,y,DECK+.48,.23,.25,.96,CEMENT)
        box('Cap',x,y,DECK+.99,.29,.29,.08,'81888d')


def ramp(x,w,run):
    # One continuous slope from sidewalk to platform.
    p = [pos(x+dx,y,z) for dx in (-w/2,w/2) for y,z in
         ((-run,-.12),(0,-.12),(0,DECK),(-run,.02))]
    part('Ramp',p,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],'949391')
    for i in range(1,6):
        box('Grip strip',x,-run+.11*i,.032+.11*i*DECK/run,w,.045,.022,METAL)


section('01 • Raised forecourt and entry ramp')
slab('Deck', [(-3,-7.45),(RAMP_L,-7.45),(RAMP_L,0),(W,0),(W,D),
              (-3,D),(-3,D-2.9),(0,D-2.9),(0,D-6.3),(-3,D-6.3)],-.15,DECK,'928f8b')
ramp((RAMP_L+RAMP_R)/2,RAMP_R-RAMP_L,8.25)
box('Retaining wall',(RAMP_L-3)/2,-7.34,.63,RAMP_L+3,.22,1.26,CEMENT)
rails(-3,RAMP_L,-7.34)
for x in (RAMP_L+.12,RAMP_R-.12):
    tube('Ramp post',(x,-6,.34),(x,-6,1.13),.065,'ec8a31')
    tube('Reflector',(x,-6,.95),(x,-6,1.05),.068,WHITE)
section('02 • Raden Patah exit and fence', origin=(0,D,0),angle=-pi/2)
ramp(4.6,3.4,4.2)
for a,b in ((0,2.9),(6.3,D+7.45)):
    box('Retaining wall',(a+b)/2,-2.91,.63,b-a,.18,1.26,CEMENT)
    rails(a,b,-2.91)
letters('JACKAL HOLIDAYS',33,-3.14,2.23,7.76,.56,GOLD,'arialbd.ttf',.1)
box('Sign foot',33,-3.08,1.953,7.9,.105,.06,'4f5258')
# Small gatekeeper house on the uphill end of the exit.
box('Security post',1.9,-1.32,2.38,1.85,2.22,2.46,'cdc9c0')
box('Security roof',1.9,-1.32,3.66,2.23,2.60,.13,'62666b')
box('Door',2.24,-2.46,2.22,.83,.08,2.13,'473f38')
panel('Door glass',2.24,-2.51,2.66,.64,.94,'344353')
box('Side glass',2.84,-1.32,2.65,.04,1.58,.91,'314459')
tube('Sign post',(2.85,-3.24,.06),(2.85,-3.24,2.36),.033,METAL)
disc('No entry',2.85,-3.29,2.36,.28,.28,'cd2d34')
panel('Bar',2.85,-3.30,2.36,.44,.09,WHITE)

section('03 • Terminal shell',origin=(0,0,LIFT))
footprint = [(0,CUT),(CUT,0),(W,0),(W,D),(0,D)]
slab('Office floors',footprint,5.05,12.83,WHITE)
slab('Soffit',footprint,4.84,5.05,'77787a')
for h,overhang,thickness in ((4.87,.24,.29),(12.72,.46,.32)):
    rim = [(-overhang,CUT-.1),(CUT-.1,-overhang),(W+overhang,-overhang),
           (W+overhang,D+overhang),(-overhang,D+overhang)]
    slab('Fascia return',rim,h,h+thickness,'1c4dab')
    slab('Drip edge',rim,h+thickness,h+thickness+.053,'c7d1d8')
roof = [pos(x,y,13.09) for x,y in footprint]+[pos(W/2,y,14.58) for y in (8,D-7)]
part('Hip roof',roof,[(0,1,5),(1,2,5),(2,3,6,5),(3,4,6),(4,0,5,6)],'cbbead')
for i,j in ((0,5),(1,5),(2,5),(3,6),(4,6),(5,6)):
    tube('Ridge cap',tuple(roof[i]),tuple(roof[j]),.068,'dcd3c2',6)
section('03b • Boarding lounge')
box('Party wall',W-.11,D/2,3.24,.22,D,4.18,'aaaeb1')
box('End wall',W/2,D-.11,3.24,W,.22,4.18,'999ca1')
box('Waiting room',11.45,18.15,3.24,10.4,22.48,4.18,'434c57')
# Street-facing glazed lobby, with a lower ceiling and ticket windows set back.
for i in range(5):
    x=6.87+1.84*i
    box('Glass bay',x,3.8,2.66,1.803,.058,2.99,'234152','Glass')
    box('Mullion',x-.913,3.8,2.66,.06,.12,3.01,'18232d')
    box('Transom',x,3.8,3.57,1.83,.13,.066,DARK)
    box('Glazing stripe',x,3.742,2.35,1.81,.014,.048,'5e86a3')
    box('Ticket booth',x,6.86,2.8,1.71,.13,2.33,'253445','Satin')
    panel('Counter trim',x,6.78,2.2,1.71,.16,BLUE)
    box('Counter',x,6.52,2.14,1.8,.48,.096,'c3bcb2')
    box('Light',x,5.56,4.076,1.25,.16,.065,'ffe4ad','Lights')
    if i==1:
        for dx in (-.113,.113):
            tube('Pull',(x+dx,3.68,2.03),(x+dx,3.68,2.66),.024,'c7cdd2',8,'Satin')
        box('Door frame',x,3.8,2.345,.035,.08,2.39,METAL)
    else:
        box('Board',x,3.71,2.79,.57,.04,.76,INK)
        panel('Poster',x,3.682,2.85,.5,.38,'4273ae')
        panel('Footer',x,3.682,2.516,.5,.061,GOLD)
box('Lobby lintel',10.75,4.98,4.74,10.99,2.62,1.19,'2d3542')
letters('JACKAL HOLIDAYS',8.8,3.62,4.48,3.25,.27,'f3cb76','arialbd.ttf')
for x in (3.69,10.32,W-.26):
    box('Portal',x,.23,3.24,.48,.56,4.18,'245699')
    box('Skirting',x,.23,1.30,.50,.58,.29,METAL)
section('03c • Drop off',origin=(0,0,LIFT))
for x in (5.27,8.35,11.97,14.76):
    for y in (1.65,4.35):
        box('Light strip',x,y,4.79,.12,1.37,.06,'ffe4ad','Lights')
    if x>10:
        box('Bike marking',x-1.43,1.64,DECK-LIFT+.006,.065,3.2,.012,'e7e1c7')
for i in range(2):
    for band,clr in enumerate(('b62730','eee9df')):
        drape = [(3.96+2.85*i+t*.285,4.77-band*.104-.25*sin(pi*t/10)) for t in range(11)]
        graphic('Bunting',-.15,drape+[(x,z-.11) for x,z in reversed(drape)],clr)
box('Drop off',6.81,-.22,4.55,1.65,.12,.34,INK)
letters('DROP OFF',6.81,-.287,4.55,1.26,.182,'ff755a','impact.ttf')

section('04 • Dipati Ukur – ACP cladding',origin=(0,0,LIFT))
for i in range(1,9):
    panel('Joint',CUT+i*(W-CUT)/9,-.005,8.99,.015,7.57,'9ea5ae')
for i in range(1,6):
    panel('Joint',(W+CUT)/2,-.008,5.15+i*1.26,W-CUT,.016,'aab2bb')
for x in (11.21,14.66):
    windows(x,11.13,3.13)
fascia('Diagonal blue aluminium',[(9.15,5.14),(13.44,5.14),(8.26,12.78),
        (3.36,12.78),(3.36,9.60),(6.31,9.60)],.217,BLUE)
for z in (6.41,7.67,8.93,10.19,11.45):
    left = 3.37 if z>9.6 else 9.15-(z-5.14)*2.84/4.46
    right = 13.44-(z-5.14)*5.18/7.64
    panel('ACP horizontal',(left+right)/2,-.22,z,right-left,.016,'1d4b94')
for x in (4.6,5.86,7.12,8.38,9.64,10.9,12.16):
    high = min(12.73,5.14+(13.44-x)*7.64/5.18)
    low = min(9.6,5.14+max(0,9.15-x)*4.46/2.84)
    panel('ACP vertical',x,-.222,(low+high)/2,.013,high-low,'1f4e97')
letters('JACKAL HOLIDAYS SHUTTLE',5.78,-.071,6.56,4.02,.304,'dc9e38','impact.ttf',.11)

section('05 • Globe lightbox',origin=(10.15,-.221,6.73+LIFT))
tube('Shadow box',(0,0,0),(0,-.15,0),1.119,INK,48)
disc('Gilt rim',0,-.159,0,1.094,1.094,'e6ab50',48)
disc('Globe',0,-.164,0,1.06,1.06,'39abec',48)
for k in (-.74,-.36,0,.36,.74):
    for vertical in (True,False):
        r = 1.047 if vertical else sqrt(1-k*k)*1.04
        arc = [(r*sin(t*pi/20), k*(1.05*cos(t*pi/20) if vertical else .85+.2*cos(t*pi/20)))
               for t in range(-10,11)]
        line = arc+[(a,b+.024) for a,b in reversed(arc)]
        graphic('Meridian',-.17 if vertical else -.174,
                [(b,a) for a,b in line] if vertical else line,'153f83')
for side in (-1,1):
    disc('Shoe',side*.47,-.18,-.966,.277,.122,'d64c39')
    disc('Glove',side*.905,-.185,.541,.159,.149,'fff2dd')
    for i in range(4):
        t = .43+i*.176
        disc('Finger',side*1.067*cos(t),-.19-.004*i,1.067*sin(t),.101,.105,'fff6ef',12)
graphic('Cap',-.184,[(-.48,.96),(-.06,1.41),(.13,1.407),(.48,.96)],'e43a31')
disc('Hat band',0,-.20,1.042,.421,.099,WHITE)
for y,h,c in ((-.204,.353,'a46526'),(-.21,.321,'fff2d1')):
    graphic('Ribbon',y,[(i/10,h+.079*(i/10)**2) for i in range(-11,12)] +
            [(i/10,-h-.079*(i/10)**2) for i in range(11,-12,-1)],c)
letters('Jackal Holidays',0,-.223,.012,2.012,.39,'905614','BRUSHSCI.TTF',.014)

def slats(x,w):
    box('Recessed louvres',x,-.036,6.08,w,.125,1.82,'222932')
    for i in range(round(w/.125)):
        panel('Fin',x-w/2+.06+i*.125,-.104,6.08,.049,1.79,'525b65')

section('06 • Chamfer',origin=(0,CUT,LIFT),angle=-pi/4)
span = CUT*sqrt(2)
slats(span/2,span)
windows(span/2,11.12,span-.5)
fascia('Folded panel',[(0,7.0),(span,7.0),(span,9.60),(0,8.78)],.196,BLUE)
for i in range(1,4):
    h=1.78+.82*i/4
    panel('Break',span*i/4,-.203,7+h/2,.02,h,INK)

section('07 • Raden Patah – office and boarding bays',origin=(0,D,LIFT),angle=-pi/2)
for i in range(8):
    x=1.62+i*3.27
    windows(x,11.1,2.79)
    if i<5:
        windows(x,7.06,2.79)
box('Sunshade',8.24,-.21,9.02,16.53,.48,.17,'d5dde1')
box('Parapet',8.21,-.21,12.92,16.42,.55,.51,WHITE)
box('Office sill',8.21,-.21,5.26,16.42,.55,.61,'cbd3db')
slats(21.3,9.8)
fascia('Side blue return',[(16.4,7),(26.2,7),(26.2,8.78),(21.5,9.67),(16.4,9.67)],.193,BLUE)
for i in range(1,8):
    x=16.4+i*1.23
    h=2.67-max(0,x-21.5)*.19
    panel('Joint',x,-.20,7+h/2,.014,h,INK)
for x in (5.9,13.23):
    box('Condenser',x,-.28,5.97,.9,.47,.63,'c2c5be')
    disc('Fan',x-.09,-.524,5.97,.246,.246,METAL,16)
    disc('Hub',x-.09,-.527,5.97,.063,.063,WHITE,12)
for i in range(8):
    x=2.94+3.32*i
    box('Column',x,.27,3-LIFT/2,.34,.48,3.7+LIFT,'23509d')
    box('Column foot',x,.27,1.34-LIFT,.39,.51,.38,'36404c')
    if i==7:
        break
    cx=x+1.66
    hz = 3.88 if i<2 else 4.45
    box('Jalur',cx,.23,hz,1.53,.095,.38,'152139')
    for dx in (-.58,.58):
        box('Hanger',cx+dx,.23,(4.84+hz)/2,.022,.024,4.84-hz,METAL)
    letters('JALUR',cx-.14,.176,hz,.85,.171,WHITE,'impact.ttf')
    letters(str(7-i),cx+.47,.175,hz,.191,.26,'ff5832','impact.ttf')
    box('White line',x,3.59,DECK-LIFT+.007,.07,6.12,.014,'fffadd')
    box('Tube light',cx,3.17,4.785,.126,2,.056,'ffe4ad','Lights')
    box('Bumper',cx,5.55,1.22-LIFT,1.8,.16,.136,'f2af28')
    for j in (-1,1):
        box('Caution',cx+.47*j,5.55,1.222-LIFT,.33,.164,.14,'242529')
artwork('JH-Banner','jackal-banner.png',
        [pos(x,-.52,z) for x,z in [(2.96,4.19),(9.54,4.19),(9.54,5.36),(2.96,5.36)]],
        [(0,0),(1,0),(1,1),(0,1)])

def shuttle(index, x, y, angle):
    section(f'HiAce JH-{index}',origin=(x,y,DECK),angle=angle)
    # Each ring follows the same eight corners from bumper to rain channel.
    def ring(z,half,front,back):
        return [pos(u,v,z) for u,v in [(-half+.14,front),(half-.14,front),
            (half,front+.21),(half,back-.14),(half-.14,back),(-half+.14,back),
            (-half,back-.14),(-half,front+.21)]]
    rings=[ring(.24,.87,-2.53,2.54),ring(.52,.936,-2.585,2.585),
           ring(1.12,.936,-2.49,2.585),ring(1.99,.892,-2.06,2.54),
           ring(2.26,.85,-1.98,2.48),ring(2.343,.75,-1.87,2.39)]
    shell=[(i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8)]
    for i,c in enumerate(('c5c9cf','f1f0eb','192734','f8f8f5','e0e4eb')):
        faces=shell+([tuple(range(8,16))] if i==4 else [])
        part('Body',rings[i]+rings[i+1],faces,c,'Satin')
    for side in (-1,1):
        for axle in (-1.58,1.53):
            def wheel(r,a,b,col):
                tube('Wheel',(a*side,axle,.339),(b*side,axle,.339),r,col,16)
            wheel(.339,.77,.968,'181a1e')
            wheel(.219,.969,.976,'8c949d')
            wheel(.165,.977,.982,'3e454c')
            wheel(.092,.983,.99,'b1b6c1')
        box('Mirror stem',side*.995,-1.99,1.24,.23,.056,.056,DARK)
        box('Wing mirror',side*1.102,-2,1.356,.133,.145,.245,'e0e2df')
        box('Headlamp',side*.59,-2.532,.91,.363,.117,.195,'d1e1e7','Satin')
        box('Indicator',side*.74,-2.583,.91,.079,.046,.141,'ffb632')
        box('Taillight',side*.78,2.559,.83,.158,.097,.59,'c22425','Satin')
        box('Reverse',side*.78,2.611,.83,.149,.039,.091,WHITE)
        for v in (-.85,.52,1.63):
            box('Pillar',side*.918,v,1.56,.024,.05,.88,'0e161f',lean=(-side*.044,0))
        for v in (-1.028,-.522):
            box('Door handle',side*.949,v,1.01,.031,.247,.045,METAL)
        # Swept fleet livery stays flush to the tapered side of the van.
        for i,clr in enumerate(('e3a630','aa2866','2156b7','57449e','eeb343')):
            v=i*.39
            for profile in (((v-1.92,.32),(v-1.56,.32),(v-.30,1.12),(v-.66,1.12)),
                            ((v-.66,1.99),(v-.30,1.99),(v-.53,2.26),(v-.89,2.26))):
                vertices=[pos(side*(.942 if z<1.8 else .899-(z-1.99)*.15),a,z) for a,z in profile]
                part('Ribbon',vertices,[(0,1,2,3) if side>0 else (3,2,1,0)],clr)
        # Rain gutters, sliding door guides and rear hatch trim.
        box('Door guide',side*.943,1.38,1.02,.022,1.94,.032,METAL)
        box('Drip rail',side*.86,.27,2.24,.024,4.15,.034,'cad0d1')
    box('Rear glass trim',0,2.587,1.105,1.56,.033,.074,'0c1620')
    box('Latch',0,2.606,.998,.38,.035,.07,METAL)
    box('High brake lamp',0,2.54,2.06,.42,.047,.06,'9f2128')
    tube('Wiper',(.43,2.603,1.16),(-.35,2.603,1.25),.018,'060e16',6)
    for dx in (-.4,.4):
        tube('Wiper',(dx+.3,-2.51,1.15),(dx-.25,-2.458,1.25),.018,'090f15',6)
    box('Rear apron',0,2.552,.35,1.72,.134,.239,'d5d6d7')
    box('Grille',0,-2.553,.825,.84,.084,.36,'192028')
    disc('Chrome badge',0,-2.608,.817,.082,.057,'e6e9e9',12)
    disc('Badge',0,-2.611,.817,.059,.037,'53616c',12)
    for z in (.72,.817,.914):
        panel('Chrome',0,-2.6,z,.84,.031,'acb4bc','Satin')
    box('Intake',0,-2.574,.47,1.18,.058,.18,DARK)
    for v in (-2.618,2.607):
        box('Plate',0,v,.533,.46,.036,.143,'e7ae2b')
    box('Sun visor',0,-2.152,1.834,1.505,.042,.15,INK,lean=(0,.073))
    letters(f'JH-{index}',0,-2.204,1.834,.514,.083,WHITE,'impact.ttf')


for i,(x,y,a) in enumerate(((3.93,-3.53,pi),
                            (2.72,25,-pi/2),(3.08,18.36,pi/2),(2.83,11.72,-pi/2),
                            (-1.48,7.24,pi),(-1.44,13.72,pi))):
    shuttle(283+i,x,y,a)

section('08 • Forecourt markings')
for x,y in ((5.28,.52),(10.20,.79),(-1.94,22.6)):
    z=DECK
    box('Cone foot',x,y,z+.03,.37,.37,.06,'373a3e')
    tube('Cone',(x,y,z+.05),(x,y,z+.67),.154,'ed5928',10,r2=.036)
    tube('Reflector',(x,y,z+.35),(x,y,z+.45),.101,WHITE,10,r2=.084)

export('Jackal-Holidays-DU','JH',eye=(-22,-26,7),target=(6,9,5.9),lens=32,distance=39)
