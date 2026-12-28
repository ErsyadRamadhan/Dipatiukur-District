"""Run Blender headless from the project root. The mast foot is the origin."""
from pathlib import Path
from math import pi, sin, cos
import bpy

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
white = (.88, .89, .86, 1)
blue = (.006, .075, .38, 1)
steel = (.34, .37, .4, 1)
verts, faces, colors = [], [], []

def shell(a, b, color):
    start = len(verts)
    verts.extend(a + b)
    n = len(a)
    faces.append(tuple(start+i for i in reversed(range(n))))
    faces.append(tuple(start+n+i for i in range(n)))
    for i in range(n):
        j = (i+1) % n
        faces.append((start+i, start+j, start+j+n, start+i+n))
    colors.extend([color]*(2*n))

def pipe(x,y,z,r,h,color=white,arm=False):
    def ring(t):
        return [(x+t, y+r*cos(i*pi/8), z+r*sin(i*pi/8)) if arm else
                (x+r*cos(i*pi/8), y+r*sin(i*pi/8), z+t) for i in range(16)]
    shell(ring(0), ring(h), color)

def outline(x,z,w,h,r):
    return [(x+dx*(w/2-r)+r*cos(a),z+dz*(h/2-r)+r*sin(a))
            for k,(dx,dz) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)])
            for a in [(k+j/4)*pi/2 for j in range(5)]]

def plate(x,z,w,h,r,d,color=white):
    points = outline(x,z,w,h,r) if r else [(x+i*w/2,z+j*h/2) for i,j in [(1,1),(-1,1),(-1,-1),(1,-1)]]
    shell([(u,d/2,v) for u,v in points],[(u,-d/2,v) for u,v in points],color)

pipe(0,0,0,.155,.24,steel)
pipe(0,0,.24,.092,5.48)
for h in [.24, 3.84, 4.82, 5.42]:
    pipe(0,0,h,.104,.065,steel)
for h,length in [(3.87,.24),(4.85,.24),(5.46,2.69)]:
    pipe(0,0,h,.045,length,arm=True)
for x in [.47,2.43]:
    pipe(x,0,4.1,.032,1.36,steel)
plate(1.45,4.87,2.56,.95,.078,.18)
plate(1.45,3.92,2.56,.56,.065,.16)
plate(1.45,3.92,2.48,.48,.04,.17,blue)

# Raised pictograms visible from both directions.
def icon(x,z,w,h,r=0):
    plate(x,3.92+z,w,h,r,.18)
icon(.51,.035,.22,.16)
icon(.675,.005,.084,.10)
for x in [.46,.65]: icon(x,-.083,.066,.066,.033)
icon(1.12,.037,.21,.026)
for s in [-1,1]:
    icon(1.12+s*.055,-.053,.022,.17)
    icon(1.12+s*.159,.043,.023,.2)
    icon(1.12+s*.123,-.026,.09,.023)
    icon(1.12+s*.095,-.085,.022,.115)
for x in [1.67,1.88]:
    icon(x,.114,.069,.069,.034)
    icon(x,.01,.095,.11)
    for s in [-1,1]:
        icon(x+s*.029,-.097,.032,.115)
        icon(x+s*.066,.001,.022,.12)
icon(1.67,-.046,.126,.05)
icon(1.775,0,.012,.31)
icon(2.39,0,.33,.22,.028)
plate(2.39,3.97,.336,.038,0,.187,blue)
plate(2.30,3.889,.066,.04,0,.187,blue)

def mesh(name, v, f):
    data = bpy.data.meshes.new(name)
    data.from_pydata(v,[],f)
    data.update()
    obj = bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    data.materials.append(mat)
    return data, mat.node_tree

body,tree = mesh('Indomaret Frame',verts,faces)
col = body.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
for i,c in enumerate(colors): col.data[i].color = c
attr = tree.nodes.new('ShaderNodeVertexColor')
attr.layer_name = 'Color'
tree.links.new(attr.outputs['Color'],tree.nodes['Principled BSDF'].inputs['Base Color'])

points = outline(1.45,4.87,2.5,.875,.059)
n = len(points)
logo,tree = mesh('Indomaret Logo',[(x,-side*.092,z) for side in [1,-1] for x,z in points],
                 [tuple(range(n)),tuple(reversed(range(n,2*n)))])
uv = logo.uv_layers.new()
for loop in logo.loops:
    x,y,z = logo.vertices[loop.vertex_index].co
    uv.data[loop.index].uv = (.5+(x-1.45)/2.5*(1 if y<0 else -1),.5+(z-4.87)/.875)
tex = tree.nodes.new('ShaderNodeTexImage')
tex.image = bpy.data.images.load(str(root/'scripts/indomaret-logo.png'))
tex.image.pack()
tree.links.new(tex.outputs['Color'],tree.nodes['Principled BSDF'].inputs['Base Color'])
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'Indomaret-Sign.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root/'public/models/street/du/Indomaret-Sign.glb'),
                          export_format='GLB', export_yup=True)
