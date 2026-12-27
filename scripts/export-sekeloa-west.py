"""Run with blender -b --python scripts/export-sekeloa-west.py from the project root."""
from pathlib import Path
import bpy
from math import pi

out = Path.cwd() / "public/models/street/du"
out.mkdir(exist_ok=True, parents=True)

def export(name):
    for m in bpy.data.materials:
        if m.use_nodes and not m.name.startswith("DU "):
            continue
        color = m.diffuse_color[:]
        m.use_nodes = True
        shader = m.node_tree.nodes.get("Principled BSDF")
        if shader and not shader.inputs["Base Color"].is_linked:
            shader.inputs["Base Color"].default_value = color
    bpy.ops.export_scene.gltf(filepath=str(out / (name + ".glb")), export_format="GLB",
                              use_visible=True, export_cameras=False, export_lights=False)

bpy.ops.wm.open_mainfile(filepath=str(Path.cwd() / "SPBU-Sekeloa.blend"))
export("SPBU-Sekeloa")
bpy.ops.wm.read_factory_settings(use_empty=True)

def paint(obj, color):
    key = 'DU ' + color
    m = bpy.data.materials.get(key)
    if not m:
        m = bpy.data.materials.new(key)
        m.diffuse_color = [v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4
                           for v in (i/255 for i in bytes.fromhex(color))] + [1]
    obj.data.materials.append(m)

def box(x,y,z,w,d,h,c):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x,y,z))
    obj = bpy.context.object
    obj.dimensions = (w,d,h)
    paint(obj,c)

def label(text,x,y,z,size,c):
    bpy.ops.object.text_add(location=(x,y,z), rotation=(pi/2,0,0))
    obj = bpy.context.object
    obj.data.body = text
    obj.data.align_x = obj.data.align_y = 'CENTER'
    obj.data.size = size
    obj.data.extrude = .015
    obj.data.resolution_u = 4
    paint(obj,c)

cream, white, steel, glass = 'e4ddcb','fffef6','252c32','32505b'
red, gold, blue = 'd92230','ffc727','164588'
# Single green roof over both premises. Local +X points north on the west frontage.
box(0,14,-.15,30,28,.3,'999894')
box(0,17,.09,29,22,.18,'c6c0b4')
box(0,18,4,29,20,7.8,cream)
box(0,17.5,8,30,21,.3,'477568')
for x in range(-14,15):
    box(x,17.5,8.18,.07,21,.09,'608777')
for x in range(-12,13,4):
    box(x,7.91,6,3.45,.16,2.3,steel)
    for dx in [-.83,.83]:
        box(x+dx,7.79,6,1.55,.12,2.08,glass)
    box(x,7.64,4.8,3.7,.5,.12,white)
box(0,6.9,3.6,29.6,3,.21,steel)
for x in [-14.25,0,14.25]:
    box(x,6.8,1.8,.45,2.6,3.6,white)
for mid in [-7,7]:
    for j in range(-4,5):
        x = mid+j*1.5
        box(x,7.93,1.8,1.5,.13,3.3,steel)
        box(x,7.82,1.8,1.4,.12,3.1,glass)
        box(x,7.74,1.23,1.48,.04,.09,white)
        if abs(j)>1:
            box(x,7.72,2.1,.88,.04,1,blue if mid<0 else steel)
            for k,c in enumerate([white,gold,red]):
                box(x,7.68,2.42-k*.24,.71,.04,.12,c)
    for dx in [-.22,.22]:
        box(mid+dx,7.64,1.48,.045,.12,.64,white)
    for j in range(-2,3):
        box(mid+j*2.65,2.9,.015,.08,4,.028,white)
box(-7.25,5.45,3.95,14.5,.32,1.32,white)
for i,c in enumerate([red,gold,blue]):
    box(-7.25,5.27,4.35-i*.4,14.5,.06,.32,c)
box(-7.25,5.18,3.95,6,.16,1.45,white)
label('Alfa',-8.55,5.07,3.99,1.26,blue)
label('mart',-6.05,5.07,3.99,1.26,red)
box(7.25,5.45,3.95,14.5,.32,1.32,steel)
label('P I E R C I N G   I N D O N E S I A',7.25,5.24,4.05,.78,white)
label('B A N D U N G',7.25,5.24,3.54,.32,gold)
for x in [1.35,13.15]:
    bpy.ops.mesh.primitive_torus_add(location=(x,5.21,3.96), rotation=(pi/2,0,0),
                                    major_radius=.38,minor_radius=.052,major_segments=24,minor_segments=6)
    paint(bpy.context.object,gold)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6,radius=.12,location=(x,5.19,3.58))
    paint(bpy.context.object,white)
export("Alfamart-Piercing-DU")
