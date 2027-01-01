"""Kamdag in game metres. +X runs from the DU car park towards Jl. Juanda.

The classroom court and side passage use campus axes. The Pascasarjana
front and the parking apron face Juanda, with a tapered join at CodeLabs.
The satellite grid spans about 30.7 m per arcsecond at this latitude.
"""
from math import atan2, cos, sin

# This survey origin is shared with the UNIKOM frontage in dago_unikom.
JUANDA_ANGLE = atan2(77.5, 167)
C, S = cos(JUANDA_ANGLE), sin(JUANDA_ANGLE)
# Juanda stations of the main elevation's datum and the white arch.
PASCA_AXIS, GATE_AT = 112.0, 106.5
PASCA = (72.65, 52)
PASCA_BACK = round(PASCA[0] - 17.85, 3)
LANE_Z = PASCA[1] - 12.278
STATION = (166 - LANE_Z - 13.7*S)/C
STREET_X = 38 + STATION*S - 13.7*C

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
GATE = STREET_X - ORIGIN[0]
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
    return ORIGIN[0]+u, ORIGIN[1]+v


def site_plan():
    return dict(lane=dict(origin=ORIGIN, gate=round(GATE,5)), archStation=GATE_AT,
                roofs=ROOFS, overhead=[ROOFS.index(b) for b in (LANDING, BRIDGE)],
                wc=WC, wcDoors=WC_DOORS, ramp=RAMP, stairs=STAIR, aisle=AISLE,
                solids=[], upstairs=[], seats=[])


def solid(plan, name, *bounds, upper=False):
    u1,u2,v1,v2 = bounds
    assert u2>u1 and v2>v1, name
    key = 'upstairs' if upper else 'solids'
    plan[key].append(['l2-'+name if upper else 'kamdag-'+name,
                      *(round(n,3) for n in bounds)])
