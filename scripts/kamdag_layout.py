"""Kamdag in game metres. The buildings face the DU parking lot along -X.
Only the last stretch of driveway follows the angle of Jl. Juanda.
"""
from math import atan2, cos, sin

ANGLE = atan2(77.5, 167)
C, S = cos(ANGLE), sin(ANGLE)
STATION = (84 + 115) / 2 + 12.278
GATE = 38.05
ORIGIN = (38 + STATION*S - (13.7+GATE)*C, 166 - STATION*C - (13.7+GATE)*S)
RAMP = dict(start=45.2, end=56.8, drop=.8)

# The left wing and WC end against the two existing parking walls. Keep the
# gap between the stair and the WC clear beneath the first-floor walkway.
STAIR = (21.4, 24.15, 48.12, 50.02)
AISLE = 52.15
LEFT = (24.4, 36, 36.8, 47.6)
LANDING = (STAIR[1], 27.6, 47.6, STAIR[3])
BRIDGE = (23.45, 27.6, STAIR[3], 54.7)
RIGHT = (22.8, 45.2, 54.7, 67.2)
WC = (RIGHT[0], 29.8, RIGHT[2], RIGHT[3])
# Stepped courtyard edge, then shorter returns up against the diagonal
# boundary behind the gallery. The last panel meets the Juanda access lane.
CODELABS = [
    (42.5, 43.75, 49.98, 54.7),
    (43.75, 45.2, 48.55, 54.7),
    (45.2, 48.98, 50.91, 67.2),
    (48.98, 52.75, 53.03, 59.18),
    (52.75, 55.07, 54.12, 54.98),
]
ROOFS = [LEFT, LANDING, BRIDGE, RIGHT, *CODELABS]
BOARDS = {
    201: (27.3, 37.02, 0, 1),
    202: (33.1, 37.02, 0, 1),
    203: (33.65, 66.98, 0, -1),
    204: (41.35, 66.98, 0, -1),
}


def lane_point(u, v):
    return ORIGIN[0]+C*u-S*v, ORIGIN[1]+S*u+C*v


def lane_edge(x, v):
    return ORIGIN[1]+((x-ORIGIN[0])*S+v)/C


def site_plan():
    return dict(lane=dict(origin=ORIGIN, angle=ANGLE, gate=GATE),
                roofs=ROOFS, overhead=[ROOFS.index(b) for b in (LANDING, BRIDGE)],
                wc=WC, ramp=RAMP, stairs=STAIR, aisle=AISLE,
                solids=[], upstairs=[], seats=[])


def solid(plan, name, *bounds, upper=False):
    u1,u2,v1,v2 = bounds
    assert u2>u1 and v2>v1, name
    key = 'upstairs' if upper else 'solids'
    plan[key].append(['l2-'+name if upper else 'kamdag-'+name,
                      *(round(n,3) for n in bounds)])
