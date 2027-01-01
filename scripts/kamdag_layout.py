"""Kamdag in game metres. +X runs from the DU car park towards Jl. Juanda.

The street frontage, side wall and both booths use one Juanda grid. The
change to the DU courtyard bearing happens behind the motorcycle parking.
"""
from math import atan2, cos, sin

# Juanda (station, inset) -> game (x, z). Inset zero is the back of the walk.
JUANDA_ANGLE = atan2(77.5, 167)
C, S = cos(JUANDA_ANGLE), sin(JUANDA_ANGLE)
WALK = 13.7
PASCA_BACK = 54.8
LANE_Z = 39.722


def street(at, inset):
    return 38 + at*S - (WALK+inset)*C, 166 - at*C - (WALK+inset)*S


def station(x, z):
    return (x-38)*S + (166-z)*C


def rear(at):
    """Depth where the Juanda parcel meets the x=54.8 CodeLabs wall."""
    return (38+at*S-PASCA_BACK)/C - WALK


# Looking from DU, the left room block meets the open stair. The bridge
# spans only the passage. The right-hand end of the WC is on the site line.
# Last and first yellow posts in the two runs of parking rope. The approach,
# stair flight, and landing share the midpoint of that opening.
PARKING_GAP = (49.6, 53.0)
STAIR_Z = sum(PARKING_GAP)/2
LEFT = (21.4, 35.5, 36.8, round(STAIR_Z-1.25, 3))
STAIR = (LEFT[0], 28.1, round(STAIR_Z-.95, 3), round(STAIR_Z+.95, 3))
LANDING = (STAIR[1], 32.95, LEFT[3], round(STAIR_Z+1.15, 3))
RIGHT = (24.8, 44.35, 57.05, 67.2)
BRIDGE = (*LANDING[:2], LANDING[3], RIGHT[2])
AISLE = 55.8
WC = (RIGHT[0], 31.8, RIGHT[2], RIGHT[3])
# Local offsets in order from the breezeway to the boundary wall.
# Extending the wing toward the stairs keeps the four original doors in place.
WC_DOORS = (1.35, 2.65, 3.95, 6.05, 7.35)
ORIGIN = ((LEFT[1] + RIGHT[1]) / 2, LANE_Z)
# Frontage traced between the Fresh dividing wall and the blue/white wall.
# The ATM wing steps back behind the main roof at the entrance to the lane.
FRESH_END, PASCA_AXIS, GATE_AT = 92., 108., 106.5
MAIN_END, ATM_END = PASCA_AXIS+4.555, PASCA_AXIS+9.354
CAMPUS_END = station(PASCA_BACK, LEFT[2])
GLASS = 6.74
ATM_FRONT = GLASS + 1.759
STATION = (ATM_END+CAMPUS_END)/2
# Intersect the road-normal centreline with the existing aisle beside the bikes.
TURN = (STATION-station(*ORIGIN))/S
GATE = TURN + (166-LANE_Z-STATION*C)/S - WALK
JOIN = station(PASCA_BACK, RIGHT[3])
# Extend the left party wall to the back of the CodeLabs block. Only the
# joint behind the street wings is oblique, never the side of the entrance.
FRESH_REAR = (166-RIGHT[3]-FRESH_END*C)/S - WALK
STREET_ROOFS = [
    [(FRESH_END, GLASS-1.55), (MAIN_END, GLASS-1.55), (MAIN_END, rear(MAIN_END)),
     (JOIN, rear(JOIN)), (FRESH_END, FRESH_REAR)],
    [(MAIN_END, ATM_FRONT), (ATM_END, ATM_FRONT),
     (ATM_END, rear(ATM_END)), (MAIN_END, rear(MAIN_END))],
]
RAMP = dict(start=RIGHT[1], end=PASCA_BACK, drop=.8)

# Follow the three distinct setbacks on the inner side of CodeLabs. The
# rear edge meets the street model at the back walls of BNI and UNIKOM.
CODELABS = [
    (RIGHT[1], 46.43, 51.14, RIGHT[3]),
    (46.43, 49.9, 48.32, RIGHT[3]),
    (49.9, PASCA_BACK, 45.62, RIGHT[3]),
]
ROOFS = [LEFT, LANDING, BRIDGE, RIGHT, *CODELABS]
BOARDS = {
    201: (24.925, 37.02, 0, 1),
    202: (31.975, 37.02, 0, 1),
    203: (34.94, 66.98, 0, -1),
    204: (41.21, 66.98, 0, -1),
}


def lane_point(u, v=0):
    if u <= TURN:
        return ORIGIN[0]+u, ORIGIN[1]+v
    return street(STATION-v, GATE-u)


def site_plan():
    return dict(lane=dict(origin=ORIGIN, turn=TURN, gate=GATE, direction=[C,S]),
                streetRoofs=[[street(*p) for p in ring] for ring in STREET_ROOFS],
                archStation=GATE_AT,
                roofs=ROOFS, overhead=[ROOFS.index(b) for b in (LANDING, BRIDGE)],
                wc=WC, wcDoors=WC_DOORS, ramp=RAMP, stairs=STAIR, aisle=AISLE,
                solids=[], upstairs=[], seats=[])


def solid(plan, name, *bounds, upper=False):
    u1,u2,v1,v2 = bounds
    assert u2>u1 and v2>v1, name
    key = 'upstairs' if upper else 'solids'
    plan[key].append(['l2-'+name if upper else 'kamdag-'+name,
                      *(round(n,3) for n in bounds)])
