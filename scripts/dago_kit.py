"""Street furniture and architecture shared by both sides of Juanda."""
from pathlib import Path
from math import pi, sin, cos, tau, sqrt
import bpy
import json
import sys

sys.path.insert(0, str(Path(__file__).parent))
from du_blender import ROOT, artwork, box, disc, export, graphic, letters, panel, part, pos, section, tube

W, C, S, D, K, G = 'f3f1e7','d6d0be','a8b1b3','404144','20262b','26393d'
R, B, A, T, L, F = 'be2532','195499','ffbf39','8a5141','618040','315538'
N, M, H = '183455','72695e','dfe5e4'
lots = []
front = 13.7

def row(x, w, n):
    return [x+w*((i+.5)/n-.5) for i in range(n)]

def block(x,y,z,w,d,h,c):
    box('Detail',x,y,z,w,d,h,c)

def solid(x,y,w,d):
    lots[-1]['solids'].append([round(v,3) for v in (x,y,w,d)])

def mass(x,y,w,h,c,depth=12):
    box('Structure',x,y+depth/2,h/2-.15,w,depth,h+.3,c)
    solid(x,y+depth/2,w,depth)


def lantern(x):
    y=-3.67
    solid(x,y,.21,.21)
    tube('Cast iron',(x,y,0),(x,y,5.3),.081,D,8,r2=.045)
    tube('Foot',(x,y,0),(x,y,.7),.15,K,8,r2=.11)
    for z in [.09,.7,.84,2.94,5.22]:
        tube('Collar',(x,y,z),(x,y,z+.088),.14 if z<1 else .089,D,8)
    for s in [-1,1]:
        p=[(x+s*.53*(1-cos(i*pi/12)),y,4.66+.63*sin(i*pi/12)) for i in range(13)]
        p.extend([(x+s*1.06,y,4.42)])
        for a,b in zip(p,p[1:]):
            tube('Bracket',a,b,.031,D,5)
        spiral=[(x+s*(.47-(.46-.018*i)*cos(.39*i)),y,4.69+(.46-.018*i)*sin(.39*i)) for i in range(20)]
        for a,b in zip(spiral,spiral[1:]):
            tube('Scroll',a,b,.024,D,4)
        u=x+s*1.06
        tube('Lantern',(u,y,3.91),(u,y,4.36),.201,'d6cba9',4,r2=.275)
        tube('Finial',(u,y,4.36),(u,y,4.5),.338,K,4,r2=.067)
        tube('Finial',(u,y,3.78),(u,y,3.91),.041,K,4,r2=.26)
        for i in range(4):
            a=pi*i/2
            tube('Rail',(u+.21*cos(a),y+.21*sin(a),3.9),(u+.28*cos(a),y+.28*sin(a),4.37),.025,D,4)

# The Blend keeps linked crown meshes. In the game we batch the matching
# transforms into one instanced draw per strip instead of baking each canopy.
with bpy.data.libraries.load(str(ROOT / 'Bandung-Trees.blend')) as (_, data):
    data.meshes = ['Angsana crown']
crown_mesh = data.meshes[0]


def leaves(x, y, z, width, height):
    yaw = round((x*1.73+y*3.7+len(lots))%tau, 3)
    obj = bpy.data.objects.new('Leaf sprays', crown_mesh)
    obj.location = pos(x,y,z)
    obj.scale = (width,width,height)
    obj.rotation_euler.z = yaw
    bpy.data.collections[lots[-1]['id']].objects.link(obj)
    lots[-1].setdefault('crowns',[]).append([round(f,3) for f in (x,y,z,width,height,yaw)])


def shade(x,h):
    y=-2.98
    solid(x,y,1.48,1.26)
    block(x,y,.077,1.62,1.39,.21,'555755')
    block(x,y,.2,1.47,1.23,.08,'495937')
    for t in range(7):
        plant(x+.58*cos(t*tau/7),y+.48*sin(t*tau/7),.69,.19,False)
    tube('Bark',(x,y,0),(x+.15,y,h*.74),.31,'675445',9,r2=.16)
    for i in range(6):
        a=i*2.39
        z=h*(.61+.09*sin(1.5*a))
        fork=(x+.12*h*cos(a),y+.12*h*sin(a),z-.085*h)
        tube('Limb',(x,y,h*.36),fork,.116,'645442',5,r2=.072)
        tube('Branch',fork,(x+.24*h*cos(a+.18),y+.24*h*sin(a+.18),z),.075,'645442',4,r2=.018)
    leaves(x,y,h*.69,h*.382,h*.345)

# Coordinates relative to the middle of each property. Keep driveways open.
trees={
    'dago158':[-6,5], 'bunga':[-6], 'dago154':[-8,-1], 'ojk-jabar':[4,9.7],
    'klinik':[-6.9,4.5], 'dago148':[-7,3,12], 'dago146':[-10,4,13],
    'bri':[-10,-3], 'btn':[-10,4], 'dago140':[-8,7], 'evermos':[-5.1,5.6],
    'villa-batu':[-7,7], 'patra':[-11], 'equity':[-9.7], 'ocbc':[10.3],
    'lounge':[4], 'mega':[-4.8], 'batas':[-5,6], 'proyek':[-8,10], 'bca':[-5,7],
}
lamps={'dago158':1,'dago154':-5,'ojk-jabar':-8.9,'klinik':8,'dago148':-4,
       'dago146':-6,'bri':-6,'btn':-6,'dago140':2,'evermos':-7.2,
       'villa-batu':10,'patra':11,'ocbc':6,'mega':-7,'batas':2,'proyek':4,'bca':11}

def lot(key,a,b,title='',depth=29,entry=0,west=False,street=False):
    global half
    half=(b-a)/2
    lots.append(dict(id=key,start=a,end=b,title=title,depth=depth,entry=entry,solids=[]))
    section(key,origin=((a+b)/2*(-1 if west else 1),front,0))
    if street:
        return
    # Short slabs follow the grade on either side of the university plateau.
    for x in row(0,b-a,int((b-a)/4)+1):
        w=(b-a)/(int((b-a)/4)+1)
        for j in range(4):
            box('Court',x,depth*(j+.5)/4,-.205,w,depth/4,.41,('999687','a29d90','9c998f')[(int(x+half)+j)%3])
        block(x,-2.21,-.202,w,4.42,.409,'8d8a81')
        for v in row(-2.2,4.4,6):
            block(x,v,.004,w,.018,.006,'6e706f')
        block(x,-1.14,.007,w,.27,.018,'d2ad67')
        block(x,-1.14,.021,w,.065,.01,'f2cb77')
        block(x,-2.7,.005,.12,2.7,.015,C)
    for x in trees.get(key,[]):
        shade(x,9.7+1.3*sin(a+x))
    if key in lamps:
        lantern(lamps[key])
    if a>=115:
        for sign in [-1,1]:
            if key=='bca' and sign==1:
                continue
            block(sign*(half-.11),depth/2,.63,.18,depth,1.42,C)
        block(0,depth-.12,1,b-a-.3,.18,2.18,C)

def label(s,x,y,z,w,h,c=W,font='arialbd.ttf',depth=0):
    letters(s,x,y,z,w,h,c,font,depth,resolution=3)

def board(s,x,y,z,w,h,c,ink=W):
    box(s,x,y,z,w,.16,h,c)
    label(s,x,y-.094,z,w*.84,h*.52,ink)

def panes(x,y,z,w,h,n=4,m=1,frame=H,blue=False):
    # Contrast between the recessed glazing, transoms and bright projecting sills.
    box('Reveal',x,y-.045,z,w,.11,h,K)
    for i,u in enumerate(row(x,w,n)):
        for j,v in enumerate(row(z,h,m)):
            col=(['274666','39618a','305677','3a698b'] if blue else ['344548','293639','425253','2a3a3c'])[(i*3+j)%4]
            panel('Glazing',u,y-.108,v,w/n-.025,h/m-.03,col,'Satin')
            panel('Sky',u,y-.115,v+h/m*.32,w/n-.03,h/m*.31,'507896' if blue else '485659','Satin')
    for i in range(n+1):
        block(x-w/2+i*w/n,y-.14,z,.065,.11,h+.06,frame)
    for j in range(m+1):
        block(x,y-.155,z-h/2+j*h/m,w+.13,.12,.075,frame)

def roof(x,y,z,w,d,h,c):
    # Hipped roof, seams, hip caps and eave shadow.
    l,r=x-w/2,x+w/2
    a,b=y-d/2,y+d/2
    k=min(w*.43,d*.43)
    p=[(l,a,z),(r,a,z),(r,b,z),(l,b,z),(l+k,y,z+h),(r-k,y,z+h)]
    part('Limas',[pos(*v) for v in p],[(0,1,5,4),(1,2,5),(2,3,4,5),(3,0,4)],c)
    box('Eaves',x,y,z-.09,w,d,.18,D)
    for i,j in [(0,4),(1,5),(2,5),(3,4),(4,5)]:
        tube('Hip',p[i],p[j],.079,c,6)
    for i in range(1,int(h/.17)):
        t=i*.17/h
        block(x,a+t*d/2,z+t*h,w-2*k*t,.058,.053,'453c36' if c!=B else N)

def fence(a,b,c=W,base=C,gate=False,y=.26):
    w=b-a
    x=(a+b)/2
    solid(x,y,w,.24)
    if not gate:
        block(x,y,.19,w,.28,.56,base)
    for z in [.48,1.47]:
        block(x,y,z,w,.09,.075,c)
    for u in row(x,w,max(2,int(w/.20))):
        block(u,y,.98,.045,.055,1.28,c)
    n=max(1,round(w/4.2))
    for i in range(n+1):
        u=a+w*i/n
        if gate and i not in [0,n]:
            continue
        block(u,y,.82,.28,.34,1.79,base)
        block(u,y,1.73,.36,.43,.10,base)

def hedge(x,y,w,h=.75,z=0):
    for i,u in enumerate(row(x,w,max(1,int(w/.94)))):
        block(u,y,z+h*.48,w/max(1,int(w/.94)),.74,h*(1+.05*sin(i)),[F,'426535','3c592e'][i%3])
        block(u,y,z+h,w/max(1,int(w/.94)),.65,.11,L)

def plant(x,y,h=1,z=0,pot=True):
    if pot:
        tube('Pot',(x,y,z),(x,y,z+.38*h),.18*h,M,8,r2=.26*h)
        z+=.37*h
    for i in range(9):
        a=i*2.4
        dx,dy=.52*h*cos(a),.52*h*sin(a)
        t=h*(.49+.21*sin(i*4))
        p=[(x,y,z),(x+dx*.5+dy*.25,y+dy*.5-dx*.25,z+t*.8),(x+dx,y+dy,z+t),
           (x+dx*.5-dy*.25,y+dy*.5+dx*.25,z+t*.8),(x+dx*.6,y+dy*.6,z+t)]
        part('Leaf',[pos(*v) for v in p],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],(L,F,'80963a')[i%3])

def tree(x,y,h=8,palm=False):
    tube('Trunk',(x,y,-.15),(x,y,h*.83),.15,M,8,r2=.1)
    if palm:
        for i in range(11):
            a=i*2.4
            dx,dy=h*.32*cos(a),h*.32*sin(a)
            p=[(x+dx*t+dy*r,y+dy*t-dx*r,h*(.83+.18*sin(t*pi)-t*t*(i%3)*.08)) for t,r in
               [(0,0),(.45,.12),(1,0),(.45,-.12),(.52,0)]]
            part('Palm',[pos(*v) for v in p],[(0,1,4),(4,1,2),(0,4,3),(3,4,2)],L if i%2 else F)
    else:
        # Narrow, tapered columnar trees behind the setbacks.
        leaves(x,y,h*.46,h*.157,h*.34)
        leaves(x,y,h*.752,h*.113,h*.26)
    solid(x,y,.32,.32)

def car(x,y,c=W,van=False):
    # y at front bumper
    d=5.36 if van else 4.3
    high=2.25 if van else 1.56
    solid(x,y+d/2,1.81,d)
    block(x,y+d/2,.65,1.85,d,.72,c)
    # Sloped windscreen and tapered pillars.
    r=.132 if van else .206
    top=.178 if van else .341
    back=.986 if van else .94
    p=[pos(x+s*w,y+d*t,z) for w,l,h,z in [(.89,r,.99,.94),(.76,top,back,high)]
       for s,t in [(-1,l),(1,l),(1,h),(-1,h)]]
    part('Cabin',p,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],'273942','Satin')
    block(x,y+d*(top+back)/2,high,1.59,d*(back-top),.079,c)
    block(x,y+.01,.37,1.71,.11,.13,K)
    block(x,y-.044,.54,1.32,.072,.056,S)
    for q in [-1,1]:
        for l,h in [(r,top),(.565,.565),(.99,back)]:
            tube('Pillar',(x+q*.9,y+d*l,.94),(x+q*.77,y+d*h,high),.048,c,5)
        block(x+q*.96,y+d*(r+.07),1.14,.23,.21,.142,c)
        block(x+q*.918,y+d*.62,.85,.05,.22,.043,S)
    for s in [-1,1]:
        for a in [.2,.8]:
            u=x+s*.91
            v=y+a*d
            tube('Tyre',(u-.09,v,.32),(u+.09,v,.32),.32,K,10)
            tube('Rim',(u-.096,v,.32),(u+.096,v,.32),.185,S,8)
        block(x+s*.64,y-.02,.82,.43,.07,.17,H)
    block(x,y-.02,.65,.85,.07,.28,K)
    block(x,y-.064,.737,.88,.035,.041,S)
    block(x,y-.07,.47,.46,.042,.134,D)
    if van:
        block(x,y-.066,.93,1.79,.022,.105,'19a39b')
        for s in [-1,1]:
            box('Livery',x+s*.933,y+2.7,.73,.025,4.5,.25,B)
        label('TRANS',x,y+.805,1.93,1,.19,W)

def bikes(x,y,n):
    solid(x,y,n*.87,1.58)
    for i,u in enumerate(row(x,n*.87,n)):
        for t in [-.58,.58]:
            tube('Tyre',(u-.08,y+t,.27),(u+.08,y+t,.27),.26,K,9)
        block(u,y,.53,.33,1.1,.36,K)
        box('Scooter',u,y-.39,.74,.46,.34,.59,[K,D,R,N][i%4],lean=(0,.19))
        block(u,y+.22,.81,.4,.78,.14,D)
        block(u,y-.35,1.04,.66,.07,.065,K)
        block(u,y-.54,.91,.24,.04,.105,H)

def hut(x,y):
    mass(x,y,2.45,2.65,W,2.25)
    panes(x,y,1.6,2,1.14,2,1,D)
    roof(x,y+1.08,2.75,3.25,3.1,.83,'554c42')

def villa(y,w,c=T,h=4,x=0,arch=False):
    mass(x,y,w,h,W)
    roof(x,y+5.8,h+.13,w+1.5,14.2,3.4 if w>15 else 2.6,c)
    block(x,y-.93,3.04,w+.32,2.2,.26,C)
    for u in row(x,w,7):
        if arch:
            disc('Fanlight',u,y-.05,3.18,.56,.51,'5d3726')
            disc('Transom',u,y-.06,3.18,.47,.41,G)
        panes(u,y,1.51,w/7-.48,2.48,2,1,'a28d77')
    for u in row(x,w,6):
        block(u,y-1.66,1.42,.27,.29,2.87,W)
    block(x,y-.89,.13,w,2,.28,M)
