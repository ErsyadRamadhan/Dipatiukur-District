"""Campus eye and target in simulator X,Z and height over the L1 terrace."""
from math import pi

VIEWS = [
    ('Halaman Kamdag',38.109,46.867,1.646,36.723,55.78,3.144,15.313),
    ('Parkir motor',39.137,50.875,1.591,39.47,38.848,1.86,16.827),
    ('Animation Studio',34.401,52.007,1.572,32.273,57.357,1.616,18.451),
    ('Bawah jembatan',40.034,51.309,1.607,24.195,51.772,2.536,17.672),
    ('Lorong teduh',41.117,44.117,1.63,51.289,48.971,1.501,18.664),
    ('Papan dari dalam',56.212,51.117,1.04,63.092,54.529,2.47,15.278),
    ('Keluar ke Dago',62.048,53.883,.861,70.98,58.033,.637,17.985),
    ('Selasar kelas',26.264,48.267,5.233,26.078,56.759,5.157,16.546),
    ('Ruang kelas 201',27.351,44.159,5.217,27.1,37.695,4.853,18.211),
    ('Ruang kelas 204',41.583,57.864,5.231,40.93,65.457,4.758,18.511),
    ('Dari parkiran DU',6.35,52.03,2.164,24.8,52.03,3.34,19.43),
    ('Denah dari parkir ke Dago',47.4,51.75,76,47.4,51.75,0,0),
]


def set_plan_camera(cam):
    cam.data.type='ORTHO'
    cam.data.ortho_scale=111
    cam.rotation_euler=(0,0,-pi/2)
