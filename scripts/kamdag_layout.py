"""The Kamdag site plan in metres, rectified from the marked aerial view.

Look towards Juanda. +U points up the image, +V to the right. The origin
is the second bend in the blue line. V=0 meets the centre of the two booths.
The red perimeter is traced independently of the street-facing buildings.
"""
from math import atan2, cos, sin

ANGLE = atan2(77.5, 167)
C, S = cos(ANGLE), sin(ANGLE)
# Same street station as the existing Unikom gate, at the back of the pavement.
STATION = (84 + 115) / 2 + 12.278
GATE = 38.05
ORIGIN = (38 + STATION*S - (13.7+GATE)*C, 166 - STATION*C - (13.7+GATE)*S)
RAMP = dict(start=4.6, end=17.4, minV=-3.8, maxV=7.2, drop=.8)
STAIR = (-14.7, -10.5, 7.55, 9.45)
AISLE = 11.55

# Non-overlapping roof rectangles (minU,maxU,minV,maxV). The two notches
# flanking the bridge and the three steps at CodeLabs are intentional.
LEFT = (-14.7, -3.75, -3.8, 10.0)
RETURN = (-14.7, -9.1, 10.0, 10.4)
BRIDGE = (-9.1, -5.6, 10.0, 12.8)
RIGHT = (-12.1, 3.4, 12.8, 19.8)
CODELABS = [
    (3.4, 4.65, 7.2, 19.8),
    (4.65, 7.22, 4.9, 19.8),
    (7.22, 17.6, 3.15, 19.8),
    (17.6, 20.2, 6.5, 19.8),
]
ROOFS = [LEFT, RETURN, BRIDGE, RIGHT, *CODELABS]
# The desks of 203 and 204 face down the length of the narrow wing.
# Each entry is a board centre followed by the direction to the back row.
BOARDS = {
    201: (-11.96, -3.6, 0, 1),
    202: (-6.49, -3.6, 0, 1),
    203: (-8.19, 17.2, 1, 0),
    204: (8.78, 17.2, -1, 0),
}


def world(u, v):
    return ORIGIN[0]+C*u-S*v, ORIGIN[1]+S*u+C*v


def local(x, z):
    dx, dz = x-ORIGIN[0], z-ORIGIN[1]
    return C*dx+S*dz, C*dz-S*dx


def site_plan():
    return dict(origin=ORIGIN, angle=ANGLE, gate=GATE, roofs=ROOFS,
                ramp=RAMP, stairs=STAIR, aisle=AISLE,
                solids=[], upstairs=[], seats=[])


def solid(plan, name, *bounds, upper=False):
    u1,u2,v1,v2 = bounds
    assert u2>u1 and v2>v1, name
    key = 'upstairs' if upper else 'solids'
    plan[key].append(['l2-'+name if upper else 'kamdag-'+name,
                      *(round(n,3) for n in bounds)])
