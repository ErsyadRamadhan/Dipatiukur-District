"""blender -b --factory-startup -P scripts/build-rumah-sekeloa.py
Metres, +Y into the site, +X to the right driveway. Origin on the front boundary.
"""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random
import sys
import bpy

sys.path.insert(0, str(Path(__file__).parent))
import du_blender as du
from mathutils import Vector
from du_blender import ROOT, section, box, panel, graphic, letters, tube, disc, pos, part

name = 'Rumah-Sekeloa-DU'
white, black, yellow = 'fffdf1', '191a1f', 'ffbf08'
frame, grey, oak = '252529', '706e66', '67412e'
rng = Random(73)
with bpy.data.libraries.load(str(ROOT/'Indomaret-DU95.blend')) as (_, lib):
    lib.materials = ['Sekeloa plaster','Sekeloa concrete']
materials = dict(zip(['Wall','Floor'],lib.materials))


def rod(a,b,r=.025,c=frame):
    tube('Steel',a,b,r,c,6,'Satin')


def wall(x,y,z,w,d,h,finish='Wall'):
    box(finish,x,y,z,w,d,h,white,finish)


section('Paving and tactile strip')
wall(0,11,-.095,38.8,22,.21,'Floor')
for x in range(-19,20):
    box('Joint',x,1.22,.013,.012,2.4,.01,grey)
for i in range(1,5):
    box('Joint',0,i*.48,.013,38.8,.012,.01,grey)
for i in range(4):
    box('Guidance',-2,.15+i*.06,.022,22,.045,.013,'d4a353')
    box('Turn',9-i*.06,1.38,.022,.045,2,.013,'d4a353')

section('Rumah and carport')
wall(.5,15.1,2.23,34,13.8,4.44)
wall(.5,7.1,.19,34,2.2,.38,'Floor')
box('Teak cladding',-3.6,8.12,2.2,9,.18,3.7,'532f24')
for x in (-14,-10,-5,-2,3,7,10):
    box('Sash',x,8,2.4,1.92,.18,1.91,white)
    for i in range(6):
        for j in range(4):
            panel('Pane',x+(i-2.5)*.29,7.90,2.4+(j-1.5)*.43,.255,.39,'26323c','Satin')
    box('Sill',x,7.92,1.4,2.1,.32,.12,white)
for x,w in [(0,1.35),(12,1.15),(15,4.46)]:
    box('Door jamb',x,8,1.7,w+.14,.26,2.73,oak)
    for j in range(12):
        box('Timber',x,7.84,.52+j*.213,w,.08,.202,['a2673d','995937','965736'][j%3])
    rod((x-w*.37,7.75,1.15),(x-w*.37,7.75,1.72),.034,'c28c47')
for x in (-16,-8,-.95,5.3,11.1,17.1):
    wall(x,5.26,2,.38,.42,4)
box('Canopy soffit',.5,6,3.96,35,4.8,.2,'61574b')
wall(.5,6,4.25,35,4.8,.42)
box('Drip edge',.5,3.57,4.45,35,.1,.09,grey)

section('Clay hip roof')
for i in range(25):
    t = i/25
    a,b = 17.65-8.5*t, 17.65-8.5*(i+1)/25
    def ring(r,z):
        d = r-9.15
        return [pos(.5+sx*r,13+sy*d,z) for sx,sy in ((-1,-1),(1,-1),(1,1),(-1,1))]
    low, high = ring(a,4.46+3.6*t), ring(b,4.46+3.6*(i+1)/25)
    for j in range(4):
        k = (j+1)%4
        pts = [low[j],low[k],high[k],high[j]]
        if i==24 and j%2:
            pts.pop()
        part('Pantile',pts,[tuple(range(len(pts)))],rng.choice(['904f37','864633','99553e','844533']))
        tube('Overlap',low[j],low[k],.036,'623829',5)
for side in (-1,1):
    for end in (-1,1):
        tube('Hip',(.5+17.65*side,13+8.5*end,4.46),(.5+9.15*side,13,8.06),.11,'aa684b',8)
tube('Ridge',(-8.65,13,8.06),(9.65,13,8.06),.14,'a46348')

section('Stucco and slatted gates')
materials['Sand'] = materials['Wall'].copy()
wall(6,2.54,1.02,16,.22,2.04,'Sand')
wall(18.86,2.54,1.02,1.08,.22,2.04,'Sand')
for x in (-19.28,19.28):
    wall(x,12.27,1,.2,19.46,2)
for x in (-19,-14,-10,-6,-2.42):
    wall(x,2.54,1,.84,.26,2)
wall(-8,2.54,.45,12,.21,.9)
for a,b,base in [(-18.58,-14.42,.05),(-13.58,-10.42,.9),(-9.58,-6.42,.9),
                 (-5.58,-2.84,.9),(14,18.32,.05)]:
    for z in (base+.12,1.75):
        box('Runner',(a+b)/2,2.61,z,b-a,.065,.09,frame)
    count = round((b-a)/.155)
    step = (b-a)/count
    for i in range(count):
        box('Merbau',a+step*(i+.5),2.52,(base+1.96)/2,step*.76,.086,1.96-base,
            rng.choice(['462925','563730','694539','55312b']))
    if base<.1:
        box('Latch',(a+b)/2,2.46,1,.28,.06,.09,black)

section('Pedagang',origin=(9.75,1.27,.02))
rod((0,0,0),(0,0,2.87),.026,white)
for i in range(12):
    a,b = tau*i/12,tau*(i+1)/12
    def rim(angle,r,z):
        return (r*cos(angle),r*sin(angle),z)
    pts = [rim(t,r,z) for r,z in ((.06,2.82),(.83,2.66),(1.51,2.37)) for t in (a,b)]
    pts.extend([rim(a+.025,1.51,2.17),rim(b-.025,1.51,2.17)])
    faces = [(0,2,3,1),(2,4,5,3),(4,6,7,5)]
    part('Payung',[pos(*p) for p in pts],faces, '30468e' if i%2 else '243c84')
    rod(pts[6],pts[7],.012,white)
    rod(pts[0],pts[4],.012,'8c9ccc')
    if i%4==0:
        rod((0,0,.35),rim(a,.41,0),.018,white)
box('Bench',-.83,.04,.45,.37,1.84,.09,oak)
for y in (-.7,.72):
    box('Support',-.83,y,.23,.34,.1,.46,oak)
box('Kiosk',.72,.04,.35,1.02,.59,.69,oak)
box('Counter',.72,.04,.72,1.1,.68,.06,'b5885d')
for i in range(8):
    x=.28+i*.126
    c=rng.choice(['bc3222','f6a920','1471a5','e86525','f2e896'])
    for j in range(5):
        z=.15+j*.139
        box('Sachet',x,-.315,z,.117,.028,.134,c,'Satin')
        panel('Label',x,-.332,z+.02,.092,.038,white)
        panel('Seal',x,-.332,z-.025,.048,.027,frame)
tube('Bin',(1.57,.38,0),(1.57,.38,.73),.21,'387344',10,r2=.29)

section('Street hardware')
box('Pylon',-19,.72,2.65,.36,.54,5.3,'abaeae','Satin')
box('Lightbox',-19,.72,4.82,.76,.68,1.93,white)
panel('Accent',-19.33,.369,4.82,.07,1.92,'ed6627')
panel('ATM',-18.96,.369,4.35,.68,.47,'125582')
letters('BNI',-18.96,.36,4.94,.55,.23,'167485')
letters('ATM',-18.96,.36,4.35,.52,.19,white)
graphic('BNI',.36,[(-19.23,5.59),(-19.03,5.59),(-18.75,5.18),(-18.95,5.18)],'ec6222')
graphic('BNI',.36,[(-19.23,5.49),(-19.02,5.18),(-19.23,5.18)],'ec6222')
for x in (-13.7,-13.47,-13.23,18.82):
    rod((x,.66,0),(x,.66,7.8),.083,'5e483b')
for i in range(9):
    z=5.6+i*.105
    for j in range(8):
        def strand(k):
            return (-13.47+32.29*k/8,.65+i*.032,z-.52*sin(pi*k/8))
        tube('Cable',strand(j),strand(j+1),.022,black,4)
    tube('Cable',(-19.4,.65,z-.13),strand(0),.022,black,4)
rod((12.95,.45,0),(12.95,.45,6.6),.068,'1e3969')
rod((12.95,.45,6.5),(11.86,.45,6.5),.048,frame)
box('Banner',12.35,.45,5.37,.92,.05,2.12,'e6e5db')
rod((-1.85,.42,0),(-1.85,.42,3.67),.036,grey)
disc('Parking',-1.85,.34,3.45,.34,.34,'c22218')
disc('Parking',-1.85,.33,3.45,.286,.286,white)
letters('P',-1.85,.32,3.45,.27,.43,black)
rod((-2.07,.3,3.67),(-1.63,.3,3.23),.032,'c22218')

section('Beringin')
def spray(x,y,z,r,n):
    verts,faces=[],[]
    for _ in range(n):
        a=rng.random()*tau
        d=r*rng.random()**.5
        center=pos(x+cos(a)*d,y+sin(a)*d,z+r*rng.uniform(-.32,.42))
        axis=Vector((cos(a),sin(a),rng.uniform(-1,.25)))*r*.27
        cross=Vector((-sin(a),cos(a),.19))*r*.119
        k=len(verts)
        leaf=[center-axis,center-cross,center+axis,center+cross]
        verts.extend(leaf+leaf[::-1])
        faces.extend([tuple(range(k,k+4)),tuple(range(k+4,k+8))])
    part('Leaves',verts,faces,rng.choice(['285131','466831','324f23','597835','244428']))

for x,y,r in [(-10,.92,.32),(-5.5,1,.51),(1.2,1.25,.36),(11.99,1.46,.41),
              (-8,4.2,.26),(4.8,4.35,.24)]:
    if y<2:
        wall(x,y,.082,1.4,1.46,.14,'Floor')
        box('Soil',x,y,.159,1.24,1.32,.025,'514530')
    h=rng.uniform(4.6,7.6)
    tube('Bark',(x,y,0),(x+.34,y,h),r,'493831',9,r2=r*.64)
    for i in range(9):
        a=tau*i/9
        root=(x+(.21+r)*cos(a),y+(.21+r)*sin(a),.13)
        fork=(x+.27+r*.64*cos(a),y+r*.64*sin(a),3.32)
        knee=(x+.08+r*.86*cos(a+.24),y+r*.86*sin(a+.24),rng.uniform(.4,1.9))
        tube('Root',root,knee,.112,'655141',5,r2=.067)
        tube('Root',knee,fork,.067,'534132',5,r2=.035)
        foot=(x+.24,y,h-.95+rng.random())
        reach=rng.uniform(1.6,3.95)
        tip=(x+reach*cos(a),y+reach*sin(a),h+rng.uniform(.25,3.68))
        elbow=(x+.38+reach*.56*cos(a+.36),y+reach*.52*sin(a+.36),h+.36)
        tube('Limb',foot,elbow,r*.42,'493c32',6,r2=r*.24)
        tube('Branch',elbow,tip,r*.24,'493c32',5,r2=.032)
        spray(*tip,1.82,44)
    spray(x,y,h+2,2.4,72)
    spray(x,y,rng.uniform(2.8,4.2),.92,48)
for x in (-11,-4,3,10):
    spray(x,4.6,2.24,1.64,74)
for i in range(5):
    spray(11.38+i*.39,1.45,.56,.62,36)

# Use the same plaster maps with a warm vertex tint on the street wall.
du.mapped_batches(materials,'Rumah')
tint=du.paint('ddc290','Matte').diffuse_color
mesh=bpy.data.objects['Rumah-Sand'].data
attr=mesh.color_attributes.new('Color','BYTE_COLOR','POINT')
for item in attr.data:
    item.color=tint
mesh.color_attributes.active_color=attr
du.export(name,'Rumah',(2,-27.5,3.2),(0,5,4.7),23,29)
sand_name = materials['Sand'].name
tint = tuple(tint)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/(name+'.blend')),load_ui=False)
scene = bpy.context.scene
for obj in list(scene.objects):
    if obj.hide_render and obj.name.startswith('Rumah-'):
        bpy.data.objects.remove(obj, do_unlink=True)
mat = bpy.data.materials[sand_name]
color = mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color']
mix = mat.node_tree.nodes.new('ShaderNodeMixRGB')
mix.blend_type = 'MULTIPLY'
mix.inputs[0].default_value = 1
mix.inputs[2].default_value = tint
mat.node_tree.links.new(color.links[0].from_socket,mix.inputs[1])
mat.node_tree.links.new(mix.outputs[0],color)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/(name+'.blend')),compress=True)
scene.cycles.samples = 6
scene.render.filepath = str(ROOT/(name+'.png'))
bpy.ops.render.render(write_still=True)
