"""blender -b --factory-startup -P scripts/build-waroeng-steak.py
Metres, +Y into the site, +X to the OUT lane. Origin on the front boundary.
"""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import du_blender as du
from du_blender import ROOT, section, box, panel, graphic, letters, tube, disc, pos, part

name = 'Waroeng-Steak-DU'
white, black, gold = 'fffdf1', '191a1f', 'ffbf08'
frame, grey, oak = '252529', '706e66', 'ad734e'
rng = Random(73)
with bpy.data.libraries.load(str(ROOT/'Indomaret-DU95.blend')) as (_, lib):
    lib.materials = ['Sekeloa plaster','Sekeloa concrete','Wood f7f6ee']
materials = dict(zip(['Wall','Floor','Wood'],lib.materials))


def rod(a,b,r=.025,c=frame):
    tube('Steel',a,b,r,c,6,'Satin')


def wall(x,y,z,w,d,h,finish='Wall'):
    box(finish,x,y,z,w,d,h,white,finish)


def strip(label,y,points,width,color):
    vertices = []
    faces = []
    for i,(x,z) in enumerate(points):
        a,b = points[max(0,i-1)],points[min(len(points)-1,i+1)]
        normal = Vector((a[1]-b[1],b[0]-a[0])).normalized()*width*.5
        for s in (-1,1):
            vertices.append(pos(x+s*normal.x,y,z+s*normal.y))
        if i:
            j = i*2
            faces.append((j-2,j,j+1,j-1))
    part(label,vertices,faces,color,'Satin')


def emblem(x,y,z,r,color):
    # Inclined steak and three curls of steam, shared by the wordmark and cafe badge.
    for a,b,w,offset in [(-3.96,1.48,.177,0),(-2.9,.56,.065,-.205)]:
        pts = []
        for i in range(25):
            t = a+(b-a)*i/24
            u,v = .988*cos(t),.598*sin(t)+offset
            pts.append((x+r*(.735*u-.678*v),z+r*(.678*u+.735*v)))
        strip('Steak',y,pts,r*w,color)
    for j in (-1,0,1):
        pts = [(x+r*(.4*j+.079*sin(i*.56)),z+r*(.26+.065*i+.18*(j==0))) for i in range(18)]
        strip('Steam',y-.004,pts,.088*r,color)


def wordmark(x,y,z,s):
    letters('WAR',x-1.68*s,y,z,2.49*s,.89*s,gold,'ariblk.ttf',.085*s)
    emblem(x+.008*s,y-.05,z,.579*s,gold)
    letters('ENG',x+1.64*s,y,z,2.23*s,.89*s,gold,'ariblk.ttf',.085*s)
    for txt,dx,w,c in [('STEAK',-.99,1.53,white),('&',.02,.38,gold),('SHAKE',1.04,1.57,white)]:
        letters(txt,x+dx*s,y,z-.77*s,w*s,.341*s,c,'ariblk.ttf',.064*s)


def planter(x,y,w,h):
    wall(x,y,h/2,w,.69,h)
    box('Soil',x,y,h+.008,w-.08,.58,.024,'382b22')
    vertices,faces = [],[]
    for i in range(int(w*10)):
        p = Vector((x+rng.uniform(-.48,.48)*w,y+rng.uniform(-.22,.22),h))
        for j in range(5):
            a = j*tau/5+rng.random()
            u = Vector((cos(a),sin(a),0))
            v = Vector((-sin(a),cos(a),0))*.084
            mid = p+u*.116+Vector((0,0,rng.uniform(.12,.24)))
            tip = p+u*rng.uniform(.17,.33)+Vector((0,0,rng.uniform(.25,.5)))
            k = len(vertices)
            vertices += [p,mid-v,tip,mid+v]*2
            faces += [(k,k+1,k+2,k+3),(k+7,k+6,k+5,k+4)]
        if i%10==9 or i==int(w*10)-1:
            part('Lily leaves',vertices,faces,rng.choice(['43612e','647b39','42532c','2e4d26']))
            vertices,faces = [],[]


section('01 | Forecourt and boundary')
# The southern edge tapers to meet the house lot at the street bend.
left_front, left_rear = -15.1, -16.25

def west_edge(y):
    return left_front + (left_rear-left_front)*y/22

def boundary_strip(label, y0, y1, z0, z1, offset, right, finish):
    points = []
    for z in (z0,z1):
        for y, x in ((y0,west_edge(y0)+offset),(y0,right(y0)),
                     (y1,right(y1)),(y1,west_edge(y1)+offset)):
            points.append(pos(x,y,z))
    part(label,points,du.CUBE,white,finish)

boundary_strip('Forecourt',0,22,-.18,0,0,lambda y:13,'Floor')
boundary_strip('House boundary',0,22,0,2.68,0,lambda y:west_edge(y)+.2,'Wall')
wall(12.9,11,1.34,.2,22,2.68)
for y in range(1,21,2):
    for x in (west_edge(y)+.205,12.77):
        box('Panel joint',x,y,1.34,.019,.029,2.68,grey)
for i in range(8):
    box('Parking stripe',-8.5+2.43*i,6.28,.007,.065,4.25,.011,'e4d8bc')
for i in range(10):
    box('Concrete joint',-11.7+i*2.6,5.36,.002,.022,10.7,.004,'544f47')

boundary_strip('Rear boundary',21.81,21.99,0,2.7,.12,lambda y:12.9,'Wall')
section('02 | Dining room')
wall(.3,17.32,2.91,17.8,9.36,5.82)
wall(-.92,12.57,5.68,15.34,.37,1.88)
wall(-.92,12.54,6.62,15.56,.56,.14)
wall(-.92,12.32,4.45,15.35,.36,1.73,'Wood')
for i in range(10):
    box('Fascia reveal',-.92,12.13,3.65+i*.18,15.34,.024,.014,'995f44')
for x,w,n in [(-5.24,6.5,5),(-1.28,1.31,2),(1.03,3.22,3),(5.01,4.53,4)]:
    box('Window well',x,12.48,1.68,w,.16,2.97,black)
    for j in range(n):
        cx = x+w*((j+.5)/n-.5)
        panel('Tinted glass',cx,12.385,1.67,w/n-.054,2.76,'263037','Satin')
        graphic('Reflection',12.38,[(cx-w/n*.47,3.04),(cx+w/n*.47,3.04),
                (cx+w/n*.47,2.53),(cx-w/n*.47,2.05)],'384249')
        box('Mullion',cx-w/n*.5,12.36,1.68,.05,.095,2.97,black)
        if w>2:
            box('Table',cx,12.31,.95,w/n*.7,.04,.06,'795a40')
            for dx in [-.24,.24]:
                box('Seat',cx+dx,12.32,.77,.28,.04,.62,'373536')
    box('Transom',x,12.34,2.59,w,.085,.07,black)
for x in [-8.55,-1.95,2.68,7.39]:
    wall(x,12.27,1.72,.19,.59,3.44)
for x in [-1.35,-1.21]:
    rod((x,12.27,1.11),(x,12.27,1.62),.021,'c7c6bd')
wall(-.5,11.96,.093,16.6,1.45,.186,'Floor')
planter(-5.26,11.54,6.24,.37)
planter(3.43,11.54,7.69,.37)
box('Canopy',-.65,11.78,3.45,17.55,2.52,.12,'d6d0c1')
for i in range(117):
    x = -9.35+i*.15
    rod((x,10.5,3.49),(x,13.02,3.54),.047,white)
for i in range(9):
    x = -8.4+i*1.96
    rod((x,10.57,3.38),(x,12.39,3.05),.043)
    box('Downlight',x,11.34,3.374,.15,.15,.036,'ffe2b3','Lights')

section('03 | Smoked glass gable')
graphic('Gable panes',12.103,[(6.77,3.56),(10.71,3.56),(10.71,5.81),(8.74,7.21),(6.77,5.81)],'34383b')
graphic('Sky reflection',12.09,[(6.77,5.81),(8.74,7.21),(10.71,5.81),(9.06,3.56)],'4b5053')
for i in range(7):
    x = 6.77+i*3.94/6
    rod((x,12.07,3.55),(x,12.07,7.21-abs(x-8.74)*.71),.019)
for x in [6.77,10.71]:
    rod((x,12.07,5.81),(8.74,12.07,7.21),.037)
for z in [3.56,4.65,5.81]:
    rod((6.77,12.07,z),(10.71,12.07,z),.024)
tube('Cafe drum',(4.69,12.14,4.96),(4.69,11.905,4.96),1.036,black,48)
strip('Rim',11.893,[(4.69+.919*cos(i*pi/42),4.96+.919*sin(i*pi/42)) for i in range(43)],.062,white)
emblem(4.69,11.878,4.91,.426,white)
for i,ch in enumerate('THE COFFEE'):
    if ch==' ': continue
    a = (i-4.5)*.286
    letters(ch,4.69+.802*sin(a),11.875,4.96-.802*cos(a),.17,.215,white,'ariblk.ttf')
    du.parts[-1][0].rotation_euler.y = -a

section('04 | Service booth and louvres')
wall(10.92,10.02,1.37,3.7,4.34,2.74)
box('Booth window',10.72,7.802,1.66,1.33,.14,1.32,black)
for x in [10.39,11.05]:
    panel('Glazing',x,7.723,1.66,.59,1.2,'273238','Satin')
box('Service door',9.05,9.46,1.22,.16,2.91,2.44,black)
for i in range(19):
    box('Door vent',8.948,9.48,.31+i*.095,.072,2.76,.046,'816952')
box('Booth cap',10.72,9.88,2.92,4.35,4.95,.69,'212324')
for i in range(33):
    box('Fluting',8.59+i*.133,7.354,2.92,.042,.136,.65,'34373b')
for i in range(9):
    box('Crate',10.05,7.33,.085+i*.161,.74,.54,.148,'c9c6bd')
for side in [-1,1]:
    section('Offers',origin=(west_edge(4.7)+.66 if side<0 else 12.25,4.7,0),angle=-side*pi*.415)
    box('Banner',0,0,2.3,3.45,.09,1.94,black)
    panel('Offer',0,-.06,2.71,3.38,.99,'f4c940')
    letters('PROMO' if side<0 else 'EVENT SPACE',0,-.07,2.92,2.61,.37,'982a20')
    letters('25.000' if side<0 else 'HINGGA 100 ORANG',0,-.07,2.46,2.43,.31,'79241c')
    letters('BEEF HAMBURG' if side<0 else 'WAROENG STEAK',0,-.064,1.82,2.97,.29,white)

section('05 | Entrance and raised lettering')
wall(-.9,1.02,.586,13.8,.25,1.172)
planter(-.9,.541,13.8,.56)
for i in range(11):
    x = -4.77+i*.687
    rod((x,.981,1.16),(x,.981,2.61),.022,black)
for z in [1.22,1.46,2.1]:
    rod((-4.78,.98,z),(2.14,.98,z),.025,black)
wordmark(-1.28,.846,2.245,1.18)
for x,txt,c in [(-8.92,'IN','529637'),(7.62,'OUT','c13622')]:
    wall(x,.96,.42,.96,.53,.84)
    box('Driveway marker',x,.96,1.304,.968,.28,.924,black)
    letters(txt,x,.795,1.129,.66,.284,white,'ariblk.ttf')
    disc('Arrow disc',x,.794,1.536,.17,.17,c)
    direction = 1 if x<0 else -1
    strip('Arrow',.786,[(x+.086*j,1.536+direction*(.05-.09*abs(j))) for j in [-1,0,1]],.033,white)
    strip('Stem',.786,[(x,1.452),(x,1.582)],.035,white)
for x,w in [(6.58,1.14),(-8.08,.61)]:
    for dx in [-w/2,0,w/2]:
        rod((x+dx,.94,.01),(x+dx,.94,1.13))
    for z in [.09,.98,1.13]:
        rod((x-w/2,.94,z),(x+w/2,.94,z))
    for s in [-1,1]:
        rod((x-s*w/2,.94,.09),(x+s*w/2,.94,1.13))
rod((-8.92,.97,.01),(-8.92,.97,4.72),.076,black)
box('Projecting lightbox',-8.92,1.02,3.89,3.31,.21,1.48,black)
wordmark(-8.92,.855,3.99,.51)
for x in [-10.56,10.56]:
    for i in range(2):
        rod((x+(-1)**i*1.4,1.1,0),(x+(-1)**i*1.4,1.1,.69),.044)

section('06 | Rear service wing and entrance')
wall(9.94,16.09,2.02,1.33,7.94,4.04)
box('Rear shade',-10.8,15.9,2.94,4.4,3.56,.19,'383532')
for x in [-12.65,-8.95]:
    rod((x,14.19,.01),(x,14.19,2.94),.062)
planter(-10.82,18.86,3.48,.41)
box('Entry poster',-.32,11.35,1.14,.48,.09,1.95,'ecac24',lean=(.14,0))
letters('PROMO',-.29,11.29,1.57,.38,.116,black)
disc('Dish',-.34,11.29,1.06,.195,.205,white)
disc('Dish',-.34,11.28,1.06,.167,.164,'975330')
for i in range(3):
    box('Hinge',12.63,1.18+i*1.33,.52,.08,1.26,.94,frame)
    rod((12.57,.58+i*1.33,.09),(12.57,1.78+i*1.33,.96),.028,grey)
    rod((12.57,1.78+i*1.33,.09),(12.57,.58+i*1.33,.96),.028,grey)
du.mapped_batches(materials,'Waroeng')
# A single broad band of timber veneer with horizontal cladding joints.
for obj in du.scene.objects:
    if obj.type=='MESH' and obj.active_material == materials['Wood']:
        for uv in obj.data.uv_layers.active.data:
            uv.uv.y *= .21
du.export(name,'Waroeng',(2.7,-20.8,4.35),(0,6.3,2.72),27,24)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/(name+'.blend')),load_ui=False)
scene = bpy.context.scene
for obj in list(scene.objects):
    if obj.hide_render and obj.name.startswith('Waroeng-'):
        bpy.data.objects.remove(obj, do_unlink=True)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/(name+'.blend')),compress=True)
scene.cycles.samples = 6
scene.render.filepath = str(ROOT/(name+'.png'))
bpy.ops.render.render(write_still=True)
