"""Camera marks in plan coordinates, shared with the assembled street."""
from math import pi
from kamdag_layout import ANGLE, world

SHOTS = [
    ('Halaman Kamdag',-.271,4.795,1.64,-1.817,14.92,3.179,15.412),
    ('Parkir motor',.553,10.91,1.556,-.234,-2.465,2.124,17.81),
    ('Animation Studio',-4.645,10.619,1.579,-5.945,14.935,1.649,17.811),
    ('Bawah jembatan',.106,11.429,1.626,-8.981,11.591,2.539,16.682),
    ('Lorong teduh',1.561,-.241,1.594,11.959,.197,1.652,18.976),
    ('Papan dari dalam',21.661,.315,.954,28.24,-.158,2.395,15.278),
    ('Keluar ke Dago',28.294,0,.856,36.236,.078,.75,18.179),
    ('Selasar kelas',-7.412,6.433,5.241,-7.278,13.5,5.089,16.523),
    ('Ruang kelas 201',-11.953,4.743,5.216,-12.051,-2.861,4.862,18.241),
    ('Ruang kelas 204',.982,17.243,5.229,8.532,17.141,4.789,18.514),
    ('Jalur Kamdag',-27.4,6.242,27.491,2.86,6.467,.931,19.373),
    ('Denah dari parkir ke Dago',9.7,7.3,76,9.7,7.3,0,0),
]
VIEWS = [(name,*world(u,v),h,*world(p,q),k,lens) for name,u,v,h,p,q,k,lens in SHOTS]


def set_plan_camera(cam):
    # Keep the exit at the top in the same orientation as the reference.
    cam.data.type='ORTHO'
    cam.data.ortho_scale=111
    cam.rotation_euler=(0,0,-pi/2-ANGLE)
