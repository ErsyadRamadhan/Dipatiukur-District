"""Opposite curb of Dipati Ukur. All lengths in metres, looking in from DU.

A parcel's local X starts on its left edge (away from the flyover). Its
positive Y goes inland. Reverse both axes on this curb, including parked
vehicle headings, text, footprints and the location of the entry marker.
"""
from contextlib import contextmanager
from math import atan2, ceil, cos, hypot, pi, sin, tan, tau
from random import Random

from dago_kit import (C, D, F, H, K, M, S, W, block, box, leaves, lots,
                      panel, part, plant, pos, row, solid, tube)
from juanda_street import oriented_site, plot
from pasupati_bridge import du_point
from pasupati_kyai import ANGLE, DU_BEND as BEND, HALF_DU, JUNCTION
from pasupati_warung import HEADING, INK, shade, tree_pit

# The two tangents meet on the bisector opposite the Kyai Gede mouth.
JOIN = JUNCTION + HALF_DU * tan(BEND / 2)
# Pin both the forecourt and facade to the extension of Kyai Gede. Local
# shop X runs towards the junction, opposite to increasing DU chainage.
PADI_SHIFT = JOIN - 100.25
def kyai_axis(inset):
    return JOIN-JUNCTION + (HALF_DU+inset)/tan(ANGLE)

# Site dimensions in the same frame as DU_KYAI_GEDE. The next two road
# chords are DU_PAGER_GUNUNG and DU_H_WASID (Penata Yudha in the street grid).
TO_PAGER = hypot(126.39, 38.37)
TO_PENATA = hypot(65.17, 14.95)
PAGER_BEND = atan2(14.95,65.17) - atan2(38.37,126.39)
PAGER_ANGLE = atan2(85.48,25.81) - atan2(38.37,126.39)
PAGER_CENTER = JOIN + (JOIN-JUNCTION) + TO_PAGER
PAGER_JOIN = PAGER_CENTER + HALF_DU*tan(PAGER_BEND/2)
PENATA_CENTER = PAGER_JOIN + (PAGER_JOIN-PAGER_CENTER) + TO_PENATA
PENATA_SKEW = atan2(14.95,65.17) - atan2(8.32,155.87)
PENATA_HALF = 3.5
PENATA_RADIUS = 5.15
# At inset=0 the corner starts at the tangent of the round kerb. The
# boundary returns along Penata, whose centreline is skew to the DU axis.
PENATA_CORNER = ((PENATA_HALF + HALF_DU*sin(PENATA_SKEW)) / cos(PENATA_SKEW)
                 + PENATA_RADIUS*tan(pi/4+PENATA_SKEW/2))
END = PENATA_CENTER - PENATA_CORNER
PENATA_RETURN = 31.5


def pager_axis(inset):
    """Projection of the Pager Gunung centreline onto the south frontage."""
    return PAGER_CENTER - (HALF_DU+inset)/tan(PAGER_ANGLE)


GATE_Y = 5.12
BROWN_GATE = pager_axis(GATE_Y)
# The driveway and the white gate of No. 18 share a stone pier.
HOUSE_START = {10: JOIN, 12: JOIN+26.4, 14: JOIN+51.4, 16: JOIN+74.2,
               18: JOIN+101.6, 'carport': BROWN_GATE-2.393,
               'villa': PAGER_JOIN, 'lawn': PAGER_JOIN+17.48, 'corner': PAGER_JOIN+40.36}

MILK, BRASS, IVORY, COAL = 'eeeae0', 'ac915d', 'f6f5ed', '303437'
PINE, RAIL, WOOD, EARTH = '34552c', '65726d', '714534', '574b3f'


def opposite(t, inset=0):
    if t < JOIN:
        return t, -2 * HALF_DU - inset
    a = t - JOIN - (JOIN - JUNCTION)
    x,y,angle = JUNCTION,-HALF_DU,BEND
    if t >= PAGER_JOIN:
        x += TO_PAGER*cos(BEND)
        y += TO_PAGER*sin(BEND)
        angle += PAGER_BEND
        a = t - PAGER_JOIN - (PAGER_JOIN - PAGER_CENTER)
    return (x + a*cos(angle) + (HALF_DU+inset)*sin(angle),
            y + a*sin(angle) - (HALF_DU+inset)*cos(angle))


@contextmanager
def property_lot(base, key, a, b, depth, gates=(), title='', entry=None, *, guide=False):
    assert a < b and not any(a < t < b for t in (JOIN,PAGER_JOIN))
    center = (a+b)/2
    x, y = du_point(base, *opposite(center))
    angle = HEADING - pi + (BEND if a >= JOIN else 0) + (PAGER_BEND if a >= PAGER_JOIN else 0)
    w = b-a
    delta = 0 if entry is None else entry-w/2
    plot(key, x-w/2, x+w/2, title, x+delta, depth, pavement=False)
    lots[-1]['side'] = dict(back=round(y, 5), angle=round(angle, 8),
                            start=a, end=b, curb=-1, street='Jl. Dipati Ukur')
    if key == 'penata-yudha':
        lots[-1]['side']['returnLength'] = PENATA_RETURN
    origin = x-w*cos(angle)/2, y-w*sin(angle)/2
    with oriented_site(*origin, angle):
        sidewalk(w, depth, gates, round(100*b), guide, key == 'taman-itb')
        yield w


def sidewalk(w, depth, gates, seed, guide, corner):
    rng = Random(seed)
    if corner:
        # Cut the back corner along Surapati instead of paving over its lane.
        from pasupati_bridge import SURAPATI_EDGE, DU_X, DU_Y
        tip_x = (lots[-1]['start']+lots[-1]['end'])/2 + w/2*DU_X
        inset = (SURAPATI_EDGE-tip_x)/(-DU_Y)
        cut = (depth-inset)*(-DU_Y)/DU_X
        ring = [(0,4.5),(w,4.5),(w,inset),(w-cut,depth),(0,depth)]
        part('Tanah ITB',[pos(x,y,.011) for x,y in ring],[tuple(range(5))],'89837a')
    else:
        block(w/2, (depth+4.5)/2, -.096, w, depth-4.5, .213, '89837a')
    block(w/2, 2.27, -.094, w, 4.54, .229, '736b5f')
    # Subtle variations in the paving, batched by colour. The dropped kerbs
    # are continuous with the gates and drainage grates behind them.
    def drive(x):
        return any(a < x < b for a,b in gates)
    n = ceil(w/.362)
    colors = ['938473','957f69','887565','8f8272','978574','a09685','9b9181','a39a8b']
    parts = [([],[]) for _ in colors]
    for j in range(15):
        y = .167 + j*.29
        for i in range(n+(j%2)):
            x0 = max(0,(i-(j%2)*.5)*w/n)
            x1 = min(w,(i+1-(j%2)*.5)*w/n)
            level = rng.uniform(.023,.026)
            verts, faces = parts[rng.randrange(5,8) if drive((x0+x1)/2) else rng.randrange(5)]
            k = len(verts)
            verts.extend(pos(x,v,level) for x,v in [(x0,y),(x1-.007,y),(x1-.007,y+.284),(x0,y+.284)])
            faces.append((k,k+1,k+2,k+3))
    for c,(vs,fs) in zip(colors,parts):
        if vs:
            part('Paving blok',vs,fs,c)
    n = ceil(w/.76)
    for i,x in enumerate(row(w/2,w,n)):
        dropped = drive(x)
        block(x,.071,-.067 if dropped else -.042,w/n-.009,.177,.175,
              '968c7d' if dropped else '373632' if i%2 else 'ddd9cb')
    if guide:
        for i in range(3):
            block(w/2,1.315+i*.075,.031,w,.064,.011,'d1a639')
    for a,b in gates:
        block((a+b)/2,4.344,.028,b-a,.233,.009,INK)
        for d in row(4.344,.217,5):
            block((a+b)/2,d,.037,b-a,.023,.015,RAIL)
    # Thin, slightly sagging communication lines along the kerb.
    for k in range(5):
        y, z = .318+.047*k, 6.236+.083*k+.026*cos(k)
        for j in range(6):
            def pt(i):
                return w*i/6, y, z-.033*w*sin(pi*i/6)
            tube('Kabel DU',pt(j),pt(j+1),.022 if k!=2 else .036,INK,5)


def banyan(x,y,h,seed,*,ivy=False):
    tree_pit(x,y,1.31,.976,seed)
    shade(x,y,h,h*.49,seed,True)
    rng = Random(seed)
    # Flaring roots, thin tendrils and climbing vines on older street trees.
    for j in range(17):
        a = tau*j/17
        def pt(r,z):
            return x+r*cos(a), y+r*sin(a), z
        knee = pt(rng.uniform(.38,.56),rng.uniform(.33,1.39))
        tube('Banir',pt(rng.uniform(.69,1.08),.047),knee,.078,
             '645141' if j%2 else '58483c',6,r2=.117)
        tube('Sulur',knee,pt(.32,rng.uniform(2.38,3.88)),.093,'635240',6,r2=.049)
    if ivy:
        for j in range(19):
            a = j*2.79
            leaves(x+.434*cos(a),y+.427*sin(a),.406+j*.189,.31+.052*sin(a),.367)


def bed(a,b,y,d,h=.46,z=.04,stone='928a80'):
    n = max(1,ceil((b-a)/.85))
    block((a+b)/2,y,z+.065,b-a,d,.13,stone)
    block((a+b)/2,y,z+.141,b-a-.098,d-.087,.023,EARTH)
    for i,x in enumerate(row((a+b)/2,b-a,n)):
        leaves(x,y,z+h*.73,.493,h*.52)
        if i%2==0:
            plant(x,y-.186,h*1.16,z+.143,False)


def clipped(a,b,y,h=1.66,z=.12):
    n = max(1,ceil((b-a)/.88))
    block((a+b)/2,y,z+h*.46,b-a,.697,h*.92,'304728')
    for i,x in enumerate(row((a+b)/2,b-a,n)):
        leaves(x,y-.13,z+h-.184,.594,.246+.024*sin(i*3))
        if i%2==0:
            leaves(x,y-.303,z+h*.541,.575,h*.439)


def bars(a,b,y,h,paint,*,sill=.186,base='7d8076',pitch=.125,lean=0,post=2.43,collide=True):
    w = b-a
    if collide:
        solid((a+b)/2,y,w,.173)
    if sill:
        block((a+b)/2,y,sill/2,w,.229,sill,base)
    for z in (sill+.087,h-.104):
        block((a+b)/2,y+.013,z,w,.065,.053,paint)
    for x in row((a+b)/2,w,ceil(w/pitch)):
        box('Jeruji',x,y-.036,h/2+sill/2,.034,.05,h-sill,paint,lean=(lean,0))
    n = max(1,ceil(w/post))
    for i in range(n+1):
        x = a+w*i/n
        block(x,y,h*.511,.084,.106,h*1.023,paint)
        block(x,y,h*1.026,.11,.125,.04,paint)


def pillar(x,y,h,wall,trim,cap=.399):
    block(x,y,h/2,cap,cap,h,wall)
    for z,thick,extra in [(.133,.252,.042),(h-.153,.065,.032),(h-.055,.094,.087)]:
        block(x,y,z,cap+extra,cap+extra,thick,trim)
    solid(x,y,cap+.061,cap+.061)


def teak(x,y,z,w,h,n):
    block(x,y,z,w,.203,h,'50352c')
    step = (w-.108)/n
    for i,u in enumerate(row(x,w-.108,n)):
        shade = ('83533e','714230','7e503c')[i%3]
        block(u,y-.102,z,step-.026,.051,h-.133,shade)
        for ratio,size in [(-.303,.233),(.081,.471),(.383,.082)]:
            block(u,y-.137,z+h*ratio,step-.128,.028,h*size,'58372a')
            block(u,y-.159,z+h*ratio,step-.174,.026,h*size-.058,shade)
    for u in (x-.091,x+.091):
        block(u,y-.219,z-.107,.03,.076,.257,BRASS)
