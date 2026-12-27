"""Blender reconstruction of the shared west-side shop block opposite Sekeloa.
Run: blender -b --python scripts/alfamart_du.py
Local x increases to the right when viewed from the street, y runs into the lot.
"""
import bpy
from math import pi, sin, cos
from mathutils import Vector
from pathlib import Path
from collections import defaultdict
from random import Random

ROOT = Path.cwd()
NAME = "Alfamart-Piercing-DU"
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
rng = Random(53)
white, cream, stone, concrete = "fffefa","ede9df","bdb9ad","99958c"
ink, frame, iron, chrome = "12151b","252930","56565a","bac3c5"
glass, lightglass, shade = "20313c","475e69","192227"
red, amber, yellow, blue = "c92330","e78a39","f0bd35","114c98"
materials = {}
groups = {}
parts = defaultdict(lambda: ([], []))

def group(name):
    global section
    section = name
    if name not in groups:
        groups[name] = bpy.data.collections.new(name)
        scene.collection.children.link(groups[name])

def mat(hexcode):
    if hexcode not in materials:
        m = bpy.data.materials.new("DU " + hexcode)
        rgb = [v / 12.92 if v < .04045 else ((v+.055)/1.055)**2.4
               for v in (i/255 for i in bytes.fromhex(hexcode))]
        m.diffuse_color = (*rgb, 1)
        m.use_nodes = True
        shader = m.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = m.diffuse_color
        shader.inputs["Roughness"].default_value = .23 if hexcode in (glass,lightglass,chrome) else .72
        materials[hexcode] = m
    return materials[hexcode]

# Keep repeated details grouped by shop and finish instead of thousands of cube objects.
def mesh(vertices, faces, color):
    verts, polys = parts[section, color]
    base = len(verts)
    verts.extend(vertices)
    polys.extend(tuple(base+i for i in face) for face in faces)

def loft(rings, color):
    n = len(rings[0])
    last = (len(rings)-1)*n
    faces = [tuple(reversed(range(n))),tuple(range(last,last+n))]
    for i in range(0,last,n):
        for j in range(n):
            k = (j+1)%n
            faces.append((i+j,i+k,i+k+n,i+j+n))
    mesh([p for ring in rings for p in ring],faces,color)

def box(x,y,z,w,d,h,c):
    loft([[(x+i*w/2,y+j*d/2,z+u*h/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
          for u in [-1,1]],c)

def rod(a,b,r,c,n=8):
    axis = (Vector(b)-Vector(a)).normalized()
    u = axis.orthogonal().normalized()*r
    v = axis.cross(u)
    loft([[Vector(p)+u*cos(i*2*pi/n)+v*sin(i*2*pi/n) for i in range(n)] for p in (a,b)],c)

def rail(x,y,z,h,r=.04,c=iron):
    rod((x,y,z),(x,y,z+h),r,c)

fonts = {}
def label(text,x,y,z,w,h,c=white,font="arialbd.ttf",thick=.012):
    if font not in fonts:
        file = Path('C:/Windows/Fonts') / font
        fonts[font] = bpy.data.fonts.load(str(file)) if file.exists() else bpy.data.fonts[0]
    curve = bpy.data.curves.new(text,'FONT')
    curve.font,curve.body = fonts[font], text
    curve.align_x = curve.align_y = 'CENTER'
    curve.extrude,curve.resolution_u = (thick if h>.26 else 0),2
    obj = bpy.data.objects.new(text,curve)
    groups[section].objects.link(obj)
    curve.materials.append(mat(c))
    obj.rotation_euler.x = pi/2
    # Fit the visible glyphs to each board, independent of font metrics.
    bpy.context.view_layer.update()
    bb = obj.bound_box
    left,bottom = bb[0][0],bb[0][1]
    right,top = bb[6][0],bb[6][1]
    sx,sy = w/(right-left),h/(top-bottom)
    obj.scale = (sx,sy,1)
    obj.location = (x-(left+right)*sx/2,y,z-(bottom+top)*sy/2)
    return obj

def plaque(x,y,z,w,h,c,r=.09):
    # Rounded edges in the XZ plane, extruded towards the street.
    points = []
    for i,(dx,dz) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
        for k in range(5):
            a = (i+k/4)*pi/2
            points.append((x+dx*(w/2-r)+r*cos(a),z+dz*(h/2-r)+r*sin(a)))
    loft([[(a,b,d) for a,d in points] for b in (y+.07,y)],c)

def alfa(x,y,z,w):
    plaque(x,y,z,w,.47*w,red,.094*w)
    plaque(x,y-.026,z,w*.91,.395*w,white,.074*w)
    label("Alfa",x-.211*w,y-.054,z+.03*w,.373*w,.158*w,blue,"arialbi.ttf")
    label("mart",x+.182*w,y-.054,z+.014*w,.41*w,.125*w,red,"arialbi.ttf")
    box(x+.07*w,y-.052,z-.097*w,.58*w,.015,.018*w,red)
    box(x+.07*w,y-.052,z-.12*w,.58*w,.015,.014*w,yellow)

group("01 | Concrete forecourt and markings")
# Slab datum defines the 30 x 28 metre loader bounds. Saw cuts break up the parking apron.
box(0,14,-.16,30,28,.3,"777473")
for i in range(10):
    for j in range(5):
        box(-13.5+i*3,1.4+j*2.8,-.042,2.986,2.786,.085,
            rng.choice(["a49f93","a39e95","a8a397","9f9a90","aba698"]))
for i in range(9):
    box(-12.75+i*3,6.55,.012,.067,6.15,.018,"d5a03a")
for i in range(8):
    x=-11.25+3*i
    box(x,9.59,.013,2.93,.075,.017,"d5a03a")
    box(x,9.18,.075,1.56,.19,.15,concrete)
    for d in (-.54,.54):
        box(x+d,9.18,.153,.26,.2,.008,yellow)
box(-1.35,14.51,.073,26.85,1.85,.15,stone)
for i in range(45):
    box(-14.5+i*.598,14.5,.159,.591,1.79,.026,cream)

group("02 | Common structure and upper windows")
box(-1.35,22.42,3.78,26.9,11.16,7.56,cream)
box(-1.35,20.95,5.68,26.9,13.95,4.08,cream)
box(-1.35,20.6,7.62,27.25,14.62,.36,white)
box(-1.35,20.6,7.97,27.25,14.62,.34,"c94e3e")
box(-1.35,20.6,8.165,27.31,14.68,.065,stone)
box(-1.35,20.8,8.21,26.7,14.1,.04,"648278")
for i in range(17):
    box(-14.13+i*1.59,13.278,7.8,.016,.035,.67,iron)
# Opaque pale panes over the convenience store, dark ribbon glazing over the salon row.
for a,b,n in [(-14.55,-7.22,6),(-5.74,-.47,4),(-.2,6.23,5),(6.49,11.85,4)]:
    box((a+b)/2,13.92,5.91,b-a,.16,2.88,frame)
    width=(b-a)/n
    for i in range(n):
        x=a+width*(i+.5)
        c=rng.choice(["94a2a4","89979c","a7b0b2"]) if a<-10 else rng.choice([glass,"263944","2b4148"])
        box(x,13.82,5.91,width-.045,.07,2.75,c)
        box(x-width/2+.034,13.771,5.92,.018,.035,2.74,iron)
        if a>-10:
            box(x,13.77,6.9,width,.04,.047,frame)
            box(x,13.77,5.78,width,.04,.041,frame)
box(-6.48,13.83,5.87,1.22,.22,2.96,ink)
for i in range(17):
    box(-7.05+i*.071,13.69,5.87,.028,.12,2.92,iron)
box(-10.89,13.69,5.085,7.42,.33,1.27,cream)
box(-1.35,14.6,3.81,27.17,3.76,.22,stone)
box(-1.35,12.69,3.81,27.2,.11,.2,white)
box(-1.35,12.61,3.68,27.2,.09,.075,iron)
for x in [-14.66,-6.65,-2.85,1.36,4.57,8.15,11.96]:
    box(x,15.31,1.91,.25,3.12,3.82,cream)
    box(x,13.71,1.8,.27,.12,3.24,stone)
for i in range(22):
    box(-14.24+i*1.2,14.02,3.68,.93,.19,.045,"fff4d7")

def storefront(a,b,silver=False):
    center=(a+b)/2
    c=chrome if silver else frame
    box(center,15.92,1.94,b-a,1.96,3.54,shade)
    n=round((b-a)/1.04)
    step=(b-a)/n
    for i in range(n):
        x=a+(i+.5)*step
        box(x,14.903,1.9,step-.05,.08,3.34,rng.choice([glass,"273b45","2c3b42"]))
        box(x-step/2,14.82,1.94,.063,.13,3.52,c)
        box(x,14.8,2.88,step,.12,.074,c)
    for d in (-.12,.12):
        rail(center+d,14.68,1,.74,.022,chrome)
    box(center,14.81,.26,b-a,.15,.15,c)

group("03 | Alfamart and BRI")
storefront(-14.53,-6.78,True)
box(-13.95,14.71,1.55,1.11,.18,2.73,"163970")
label("BRI",-13.95,14.59,1.98,.76,.26)
box(-13.95,14.53,.94,.76,.25,1.39,chrome)
box(-13.95,14.38,1.32,.55,.08,.4,ink)
box(-13.95,14.33,1.32,.45,.04,.28,"537f9e")
# Product shelves, glass entry and red checkout graphics.
for x in [-12.74,-11.56,-8.67,-7.49]:
    box(x,14.62,1.4,1.08,.24,2.36,ink)
    for k in range(5):
        box(x,14.45,.38+k*.42,1.09,.44,.052,white)
        for j in range(6):
            box(x-.445+j*.178,14.38,.57+k*.42,.148,.24,.31,
                rng.choice([amber,blue,"418963","e9ce87",red,"d9dcde"]))
            box(x-.445+j*.178,14.252,.59+k*.42,.12,.021,.066,cream)
for x in [-10.59,-9.61]:
    box(x,14.55,1.57,.96,.07,2.74,"324552")
    box(x,14.498,1.12,.95,.04,.11,red)
    box(x,14.497,1.04,.95,.04,.036,white)
    box(x,14.49,1.96,.53,.04,.69,red)
    label("PROMO",x,14.45,2.05,.45,.105)
    box(x,14.45,1.85,.4,.03,.12,yellow)
    rail(x+(.38 if x<-10 else -.38),14.39,1,.75,.025,chrome)
box(-10.78,12.74,4.57,8.31,.33,1.08,white)
box(-10.78,12.54,4.81,8.31,.09,.56,"ba2a28")
box(-10.78,12.54,4.19,8.31,.09,.29,yellow)
alfa(-10.78,12.36,4.55,2.05)
for x in (-13.1,-8.45):
    for dx in (-.47,.47):
        rod((x+dx,12.9,5),(x+dx,12.1,5.48),.025,iron)
    box(x,12.1,5.48,1.25,.21,.09,stone)
    box(x,12.1,5.41,1.17,.18,.044,white)
for i,txt in enumerate(["BEBAS ONGKIR","BELANJA HEMAT","KEJUTAN","SPESIAL"]):
    x=-13.11+i*1.58
    box(x,12.61,3.23,1.54,.046,.91,cream)
    box(x,12.569,3.23,1.47,.05,.84,red if i!=3 else blue)
    label(txt,x,12.52,3.45,1.27,.124)
    for j in range(3):
        box(x-.42+j*.42,12.52,3.17,.32,.04,.18,[yellow,cream,amber][j])
    box(x,12.52,2.961,1.32,.03,.045,white)

group("04 | Badass Shop")
storefront(-6.52,-2.98)
box(-4.76,13.18,4.62,3.08,.25,1.32,"eeeae3")
label("BADASS",-4.76,13.01,4.92,1.68,.49,ink,"impact.ttf")
label("S H O P",-4.76,13.01,4.46,1.26,.255,red)
box(-4.76,13.01,4.17,1.85,.05,.18,red)
label("DIPATIUKUR  -  BANDUNG",-4.76,12.97,4.17,1.65,.094)
box(-4.72,13.8,3.07,3.46,.25,.84,ink)
label("FOOM",-5.19,13.64,3.02,1.89,.44,cream,"GOTHIC.TTF")
label("SHOP",-3.54,13.64,3.04,.71,.18,cream)
box(-5.49,12.5,3.48,3.61,.035,.57,white)
label("VAPE UNTUK 21+",-5.49,12.46,3.48,2.81,.24,red)
label("FOOM",-4.72,14.655,2.18,1.25,.3,white,"GOTHIC.TTF")

group("05 | Golden Barber")
storefront(-2.72,1.23)
box(-.75,13.24,4.63,3.97,.27,1.41,"dbd9d6")
box(-.75,12.8,4.15,4.32,.43,.46,white)
label("GOLDEN", -1.635,12.54,4.15,1.92,.32,ink)
label("B A R B E R",.341,12.54,4.15,1.72,.306,ink,"arial.ttf")
mesh([(-2.71,13.68,3.81),(1.19,13.68,3.81),(1.19,11.94,3.08),(-2.71,11.94,3.08)],[(0,3,2,1)],frame)
box(-.76,11.94,3.02,3.91,.09,.14,ink)
for i in range(14):
    rail(1.18,13.37,1.22+i*.115,.116,.092,[red,white,blue,white][i%4])
for z in [1.17,2.86]:
    rail(1.18,13.37,z,.1,.135,chrome)
box(-.85,14.71,2.18,.85,.12,.4,white)
label("OPEN",-.85,14.62,2.18,.66,.19,ink)

group("06 | MED Parfum")
storefront(1.49,4.44)
def med(x,y,z,w):
    box(x,y,z,w,.18,w*.54,ink)
    label("M",x-w*.295,y-.12,z,w*.34,w*.33,white,"georgiab.ttf")
    label("MED",x+w*.18,y-.12,z+w*.052,w*.51,w*.162,white,"georgiab.ttf")
    label("P A R F U M",x+w*.18,y-.12,z-w*.092,w*.45,w*.059,white)
med(2.98,13.04,4.58,2.34)
med(2.98,14.56,2.85,1.36)

group("07 | SPX and Piercing Indonesia")
for a,b,c,rib in [(4.71,8.02,"b1432a","d76342"),(8.26,11.85,"aaa69b","deddd8")]:
    x=(a+b)/2
    box(x,14.77,1.88,b-a,.28,3.39,c)
    for j in range(26):
        box(a+.08+j*(b-a-.16)/25,14.6,1.86,.068,.1,3.37,rib)
    box(x,14.478,1.56,.044,.17,.22,iron)
box(6.36,13.01,4.46,3.24,.22,.91,"e2804b")
label("SPX",5.76,12.86,4.46,1.19,.43,white,"arialbi.ttf")
label("EXPRESS",7.11,12.86,4.41,1.13,.18)
box(10.07,13.04,4.27,3.9,.31,.72,"dad6ca")
label("OYO",9.51,12.8,4.42,2.12,.84,white,"GOTHICB.TTF",.08)
box(10.29,12.56,3.54,3.98,.24,.47,ink)
label("PIERCING INDONESIA",10.29,12.404,3.54,3.62,.272)
box(11.36,12.91,4.52,1.39,.2,1.14,white)
label("BNI",11.36,12.77,4.76,.87,.34,"177888")
box(11.36,12.77,4.32,1.28,.06,.38,"167ea4")
label("ATM",11.36,12.71,4.32,.65,.185)
box(11.54,13.89,1.45,.91,.45,2.65,"d05c34")
box(11.54,13.6,1.27,.69,.2,1.96,stone)
box(11.54,13.48,1.49,.5,.065,.37,frame)

group("08 | Exterior staircase and railings")
# Stairs rise from the right edge of the forecourt to the upstairs landing.
for i in range(24):
    h = (i+1)*.175
    box(13.39,8.18+i*.31,h/2,2.51,.31,h,cream)
    box(13.39,8.18+i*.31,h,2.5,.315,.033,stone)
box(13.39,16.3,2.1,2.51,1.66,4.2,cream)
box(13.39,22.56,3.81,2.51,10.88,7.62,"dddcd8")
box(13.39,17.059,5.71,1.65,.09,2.98,glass)
for x in (12.25,14.58):
    for i in range(0,24,2):
        rail(x,8.18+i*.31,(i+1)*.175,.92,.028,chrome)
    for level in [.49,.76,1.095]:
        rod((x,8.18,level),(x,15.62,level+4.2),.026,chrome)
        rod((x,15.62,level+4.2),(x,17.06,level+4.2),.026,chrome)
for x in (10.15,14.82):
    for i in range(28):
        rail(x,3.6+i*.32,.03,1.13,.029,iron)
    for z in [.16,1.17]:
        rod((x,3.53,z),(x,12.38,z),.046,iron)
for x in (10.15,14.82):
    rail(x,3.6,0,1.29,.072,yellow)
med(12.62,4.75,2.02,2.98)
for x in (11.44,13.79):
    rail(x,4.86,0,2.46,.05)
for i,(text,z,c) in enumerate([("SHOES",2.31,white),("PIERCE",3.49,ink),("FOOM",4.6,white)]):
    rod((10.32,5.12,z),(10.32,5.32,z),.56,c,24)
    label(text,10.32,5.085,z,.82,.19,ink if c==white else yellow)
rail(10.32,5.35,0,4.68,.058)

group("09 | Pylon, utility cabinets and lighting")
for i in range(4):
    y=10.3+i*.91
    box(-14.49,y,1.76,.73,.79,1.13,stone)
    box(-14.08,y,1.97,.12,.35,.26,iron)
    rod((-14.52,y,2.31),(-14.52,y,3.74),.038,frame)
box(-14.86,12.07,1.84,.22,4.94,3.68,"bcb7ad")
box(-13.18,2.48,.67,.53,.61,1.34,cream)
rail(-13.18,2.48,1.33,4.4,.079,"a54e3b")
rail(-14.74,2.48,0,5.68,.09,iron)
alfa(-13.27,2.31,5.38,3.09)
box(-13.27,2.39,4.49,3.06,.14,.44,red)
box(-13.27,2.29,4.49,2.88,.07,.335,yellow)
label("24 JAM    •    ATM    •    KOPI",-13.27,2.22,4.49,2.36,.16,ink)
for x in [-13.88,-12.83,9.28]:
    box(x,2.96,.22,.39,.36,.44,"e3a332")
    box(x,2.96,.45,.45,.43,.054,yellow)
    box(x,2.96,.48,.38,.35,.01,"75532f")
for x in [-12.35,-6.32,8.68]:
    rail(x,10.01,0,.9,.068,yellow)
    rail(x,10.01,.86,.1,.074,ink)
# Three scalloped festoon runs clear of the shop signs.
for a,b in [(-14.72,-6.55),(-6.55,2.26),(2.26,12.02)]:
    def cord(t):
        return (a+(b-a)*t,11.63,4.18-.6*sin(pi*t))
    rod((a,13.43,3.89),cord(0),.037,iron)
    for j in range(13):
        rod(cord(j/13),cord((j+1)/13),.011,ink,5)
        x,y,z=cord(j/13)
        rail(x,y,z-.093,.093,.022,ink)
        rail(x,y,z-.168,.079,.041,"ffedb1")
rod((12.02,13.43,3.89),cord(1),.037,iron)
# Offset mast and antenna panels on the roof.
for x,y in [(-6,19),(-5,19),(-5.5,19.86)]:
    rail(x,y,8.23,4.69,.048,iron)
for i in range(5):
    z=8.37+.91*i
    rod((-6,19,z),(-5,19,z+.89),.025,chrome)
    rod((-5,19,z),(-6,19,z+.89),.025,chrome)
    rod((-6,19,z),(-5,19,z),.037,iron)
for x,h in [(-6.4,1.45),(-5.58,1.77),(-4.67,1.47)]:
    rod((-5.5,19,11.83),(x,18.59,11.83),.044,iron)
    box(x,18.53,12.13,.27,.21,h,stone)
rail(-5.5,19,12,.99,.034,iron)

# Purpose-built low-poly parked vehicles. Each section can be hidden separately in Blender.
def car(x,y,color,front,length):
    f = -1 if front else 1
    half = length/2
    def ring(z,w,d,corner,offset=0):
        return [(x+i,y+offset+j,z) for i,j in [
            (-w+corner,-d),(w-corner,-d),(w,-d+corner),(w,d-corner),
            (w-corner,d),(-w+corner,d),(-w,d-corner),(-w,-d+corner)]]
    loft([ring(.19,.81,half-.08,.18),ring(.37,.91,half,.2),
          ring(.84,.93,half,.17),ring(1.01,.87,half-.13,.18)],color)
    loft([ring(1.008,.875,half-.2,.16,-f*.095),
          ring(1.61,.745,half-.75,.16,-f*.49)],"192734")
    loft([ring(1.61,.768,half-.738,.15,-f*.49),ring(1.69,.64,half-.83,.17,-f*.49)],color)
    for side in [-1,1]:
        for dy in [-half+.74,half-.74]:
            def wheel(d,r,c):
                rod((x+side*(d-.15),y+dy,.307),(x+side*d,y+dy,.307),r,c,14)
            wheel(.955,.303,ink)
            wheel(.964,.198,chrome)
            wheel(.97,.134,iron)
        for dy in [-1.24,-.1,.93]:
            rod((x+side*.88,y+f*dy,1),(x+side*.747,y+f*(dy-.25),1.614),.049,frame)
        box(x+side*.966,y+.84*f,1.095,.23,.19,.14,color)
        box(x+side*.768,y+half*f,.73,.155,.05,.182,white)
        box(x+side*.59,y+half*f,.73,.28,.05,.157,"d6e6f1")
        rod((x+side*.63,y+f*(half+.035),.736),(x+side*.63,y+f*(half+.054),.736),.066,iron,12)
        box(x+side*.664,y+f*(half+.018),.373,.124,.035,.087,ink)
        box(x+side*.64,y-half*f,.82,.33,.055,.245,red)
        box(x+side*.64,y-(half+.035)*f,.83,.28,.027,.049,cream)
        box(x+side*.69,y-(half-.072)*f,1.012,.124,.13,.27,red)
        box(x+side*.54,y-half*f,.362,.19,.042,.059,red)
    box(x,y+f*half,.576,1.08,.05,.435,frame)
    for i in range(3):
        box(x,y+f*(half+.026),.47+i*.094,.99,.04,.028,chrome)
    box(x,y-half*f,.92,1.07,.051,.059,chrome)
    box(x,y-half*f,.291,1.22,.053,.096,ink)
    box(x,y-f*(half-.19),1.624,1.52,.23,.084,color)
    box(x,y-f*(half-.06),1.61,.48,.036,.038,red)
    box(x,y-half-.079,.615 if not front else .461,.485,.042,.156,ink)
    if not front:
        box(x,y-half-.022,.954,1.23,.081,.035,chrome)
        rod((x-.28,y-half+.09,1.12),(x+.27,y-half+.09,1.156),.022,ink)
        for dx in (-.678,.678):
            box(x+dx,y-half+.064,1.13,.106,.081,.336,red)
        rod((x,y-half-.015,.823),(x,y-half-.052,.823),.069,chrome,10)
    else:
        rod((x,y-half-.047,.701),(x,y-half-.091,.701),.095,chrome,12)
    for i in range(7):
        box(x-.168+i*.056,y-half-.106,.613 if not front else .461,.025,.012,.068,white)

for i,(x,c,length) in enumerate([(-5.25,"b8bdc0",4.42),(-2.25,white,4.23),(.75,"eeeae1",4.48),(3.75,white,4.02)]):
    group("10 | Parked car %d"%(i+1))
    car(x,6.67,c,i==2,length)

group("11 | Motorcycle parking")
for i,x in enumerate([-12.54,-11.58,-10.62,-9.68,-8.68,-7.73,-6.77,-5.82,-4.86,-3.87,.88,1.91,2.9,3.84]):
    y = 11.62 + rng.uniform(-.24,.23)
    c = rng.choice([ink,frame,blue,white,red,"354651"])
    for dy in (-.62,.62):
        rod((x-.075,y+dy,.261),(x+.075,y+dy,.261),.253,ink,12)
        rod((x-.082,y+dy,.261),(x+.082,y+dy,.261),.148,chrome,10)
    box(x,y,.29,.37,1.16,.122,frame)
    box(x,y-.38,.516,.402,.811,.313,c)
    box(x,y-.36,.727,.431,.86,.126,ink)
    box(x,y-.798,.57,.296,.046,.11,red)
    box(x,y-.844,.4,.279,.039,.124,ink)
    rod((x+.19,y-.76,.294),(x+.19,y-.14,.25),.067,chrome)
    rod((x,y+.51,.297),(x,y+.365,1.02),.129,c)
    box(x,y+.37,.94,.41,.21,.177,c)
    box(x,y+.491,.945,.26,.052,.112,white)
    rod((x-.354,y+.36,1),(x+.354,y+.36,1),.026,ink)
    for side in [-1,1]:
        rod((x+side*.22,y+.372,1),(x+side*.336,y+.369,1.23),.015,iron)
        box(x+side*.334,y+.37,1.24,.136,.055,.088,ink)

for (name,color),(verts,faces) in parts.items():
    data=bpy.data.meshes.new(name+' '+color)
    data.from_pydata(verts,[],faces)
    data.update()
    obj=bpy.data.objects.new(data.name,data)
    data.materials.append(mat(color))
    groups[name].objects.link(obj)

# Save the street camera and a daylight rig with the editable Blender project.
def point_at(obj, target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(-1.6,-26,4.38))
scene.camera=bpy.context.object
scene.camera.data.lens=32
point_at(scene.camera,(-.38,13.8,4.38))
bpy.ops.object.light_add(type='SUN',location=(-14,-16,24))
sun=bpy.context.object
sun.data.energy=3.5
sun.data.angle=.11
point_at(sun,(0,13,0))
scene.world=bpy.data.worlds.new("Bandung daylight")
scene.world.use_nodes=True
world=scene.world.node_tree
background=world.nodes.get('Background')
background.inputs[0].default_value=(.77,.851,1,1)
background.inputs[1].default_value=.83
scene.render.engine='CYCLES'
scene.cycles.samples=10
scene.cycles.max_bounces=3
scene.cycles.use_denoising=True
scene.render.resolution_x=1600
scene.render.resolution_y=740
scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.render.filepath="//Alfamart-Piercing-DU.png"
for font in fonts.values():
    if font.filepath and font.filepath!='<builtin>':
        font.pack()
# Keep the .blend fully editable. The simulator uses the mesh export below.
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.region_3d.view_perspective = 'CAMERA'
        view.shading.color_type = 'MATERIAL'
        view.overlay.show_overlays = False
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/(NAME+'.blend')),compress=True,relative_remap=False)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models/street/du'/(NAME+'.glb')),
    export_format='GLB',use_visible=True,export_cameras=False,export_lights=False)
