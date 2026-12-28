"""blender -b --factory-startup -P scripts/export-ithb-cafes.py -- Fore|Brother-Chang
Editable sites use metres, +Y inland and +X towards Yamaha.
"""
from pathlib import Path
import sys
import bpy
import numpy as np
from mathutils import Matrix, Vector

root = Path(__file__).resolve().parents[1]
name = sys.argv[-1]
assert name in ('Fore', 'Brother-Chang')
fore = name == 'Fore'
source = root / (name+'-ITHB.blend')
bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False)
scene = bpy.context.scene
bpy.context.preferences.filepaths.save_version = 0
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1
scene.render.resolution_x = 1400
scene.render.resolution_y = 800
scene.render.resolution_percentage = 100
scene.camera.location = (5 if fore else -3, -18, 3.3)
scene.camera.rotation_euler = (Vector((0,6,2.65))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.lens = 28
scene.render.filepath = '//'+name+'-ITHB0001.png'

def prepare_site():
    if scene.get('ithb_metric_revision'):
        return
    with bpy.data.libraries.load(str(root/'Indomaret-DU95.blend')) as (_, lib):
        lib.materials = ['Sekeloa plaster','Pavers f7f6ee']
    plaster, paving = lib.materials
    for obj in list(scene.objects):
        if obj.type != 'MESH':
            continue
        if obj.name == 'Paving':
            # Replace 14,400 individual paver faces with one repeating material.
            bpy.data.objects.remove(obj,do_unlink=True)
            continue
        if obj.users_collection[0].name.startswith('02 ') and obj.name.startswith(('Kain','rod')):
            # Steepen the hips around each eave; the veranda, doors and slab stay put.
            base = 3.76 if fore else 3.72
            stretch = Matrix.Diagonal((1,1,1.22 if fore else 1.41,1))
            stretch[2][3] = base*(1-stretch[2][2])
            m = obj.matrix_world
            if obj.data.users > 1:
                obj.data = obj.data.copy()
            obj.data.transform(m.inverted()@stretch@m)
        if not obj.active_material:
            continue
        if obj.active_material.name.startswith('DU '):
            shader = obj.active_material.node_tree.nodes.get('Principled BSDF')
            shader.inputs['Base Color'].default_value = obj.active_material.diffuse_color
        if obj.name != 'box' and obj.active_material.name not in ('DU ada79a','DU a29f94','DU eeede6'):
            continue
        if obj.name != 'box' and not obj.name.startswith('box.'):
            continue
        obj.data = obj.data.copy()
        obj.data.materials[0] = paving if obj.name=='box' else plaster
        uv = obj.data.uv_layers.new()
        for face in obj.data.polygons:
            for i in face.loop_indices:
                p = obj.matrix_world @ obj.data.vertices[obj.data.loops[i].vertex_index].co
                if abs(face.normal.z)>.6:
                    uv.data[i].uv = p.x/2.4,p.y/2.4
                else:
                    uv.data[i].uv = (p.y if abs(face.normal.x)>.6 else p.x)/3.6,p.z/4.0
    scene['ithb_metric_revision'] = 1

prepare_site()
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(source),compress=True)
# The live street has its own tree sprites, utility lines and uninterrupted sidewalk.
for c in bpy.data.collections:
    if c.name.startswith('04 | Pohon'):
        c.hide_render = True
scene.render.engine = 'CYCLES'
scene.render.film_transparent = False
scene.view_settings.view_transform = 'AgX'
scene.view_settings.exposure = -.5
scene.cycles.samples = 4
scene.cycles.use_denoising = True
world = bpy.data.worlds.new('Overcast')
world.use_nodes = True
world.node_tree.nodes.get('Background').inputs[0].default_value = (.58,.69,.87,1)
scene.world = world
bpy.ops.object.light_add(type='SUN',rotation=(.78,-.41,.28))
bpy.context.object.data.energy = 2.4
bpy.context.object.data.angle = .13
bpy.ops.render.render(write_still=True)

# Group flat finishes by vertex colour. Repack only the UV rectangles used by signs.
groups = {}
images = {}
graph = bpy.context.evaluated_depsgraph_get()
for obj in list(scene.objects):
    if obj.type not in ('MESH','FONT','CURVE') or obj.users_collection[0].name.startswith('04 | Pohon'):
        continue
    if obj.users_collection[0].name.startswith('01 ') and obj.location.y < 0:
        continue
    mat = obj.active_material
    if not mat:
        continue
    ev = obj.evaluated_get(graph)
    mesh = ev.to_mesh()
    coords = [obj.matrix_world@v.co for v in mesh.vertices]
    if mat.name.startswith('DU '):
        key = 'Satin' if obj.type in ('FONT','CURVE') or mat.name.endswith(('303736','231e1b','212528')) else 'Matte'
    elif mat.name.startswith('Sekeloa'):
        key = 'Wall'
    elif mat.name.startswith('Pavers'):
        key = 'Paving'
    else:
        key = 'Artwork'
    points,faces,colors,uvs = groups.setdefault(key,([],[],[],[]))
    # Replace round tile battens by a shallow V profile at game resolution.
    if obj.name.startswith('rod') and obj.users_collection[0].name.startswith('02 ') and len(coords)==24:
        axis = (coords[1]-coords[0]).normalized()
        side = axis.cross(Vector((0,0,1))).normalized()
        up = side.cross(axis)
        a = sum(coords[::2],Vector())/12
        b = sum(coords[1::2],Vector())/12
        radius = (coords[0]-a).length
        i = len(points)
        for delta in (-side*radius, up*radius, side*radius):
            points.extend((a+delta,b+delta))
        faces.extend([(i,i+1,i+3,i+2),(i+2,i+3,i+5,i+4)])
        colors.extend([tuple(mat.diffuse_color)]*6)
        ev.to_mesh_clear()
        continue
    offset = len(points)
    points.extend(coords)
    colors.extend([tuple(mat.diffuse_color)]*len(coords))
    for f in mesh.polygons:
        faces.append(tuple(offset+j for j in f.vertices))
    if key in ('Wall','Paving','Artwork'):
        uv = [tuple(t.uv) for t in mesh.uv_layers.active.data]
        if key=='Artwork':
            image = next(n.image for n in mat.node_tree.nodes if n.type=='TEX_IMAGE')
            images.setdefault(image,[]).extend(range(len(uvs),len(uvs)+len(uv)))
        uvs.extend(uv)
    ev.to_mesh_clear()

def artwork(uvs):
    crops = []
    for image,indices in images.items():
        w,h = image.size
        data = np.empty(w*h*4,dtype=np.float32)
        image.pixels.foreach_get(data)
        pixels = data.reshape(h,w,4)
        xy = np.array([uvs[i] for i in indices])*(w,h)
        x,y = np.maximum(np.floor(xy.min(axis=0)).astype(int)-2,0)
        r,t = np.minimum(np.ceil(xy.max(axis=0)).astype(int)+2,(w,h))
        crops.append((indices,xy-(x,y),np.pad(pixels[y:t,x:r],((3,3),(3,3),(0,0)),mode='edge')))
    width = max(a.shape[1] for _,_,a in crops)
    height = sum(a.shape[0] for _,_,a in crops)
    atlas = np.ones((height,width,4),dtype=np.float32)
    cursor = 0
    for indices,xy,a in crops:
        atlas[cursor:cursor+len(a),:a.shape[1]] = a
        for i,p in zip(indices,(xy+(3,cursor+3))/(width,height)):
            uvs[i] = p
        cursor += len(a)
    image = bpy.data.images.new(name+' signs',width,height,alpha=False)
    image.pixels.foreach_set(atlas.ravel())
    image.pack()
    mat = bpy.data.materials.new(name+' artwork')
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = image
    mat.node_tree.links.new(tex.outputs[0],nodes.get('Principled BSDF').inputs['Base Color'])
    return mat

bpy.ops.object.select_all(action='DESELECT')
for key,(points,faces,colors,uvs) in groups.items():
    mesh = bpy.data.meshes.new(name+'-'+key)
    mesh.from_pydata(points,[],faces)
    mesh.update()
    obj = bpy.data.objects.new(mesh.name,mesh)
    scene.collection.objects.link(obj)
    if uvs:
        mat = artwork(uvs) if key=='Artwork' else bpy.data.materials['Sekeloa plaster' if key=='Wall' else 'Pavers f7f6ee']
        layer = mesh.uv_layers.new()
        layer.data.foreach_set('uv',np.asarray(uvs,dtype=np.float32).ravel())
    else:
        mat = bpy.data.materials.new(key)
        mat.use_nodes = True
        shader = mat.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = (1,1,1,1)
        shader.inputs['Roughness'].default_value = .38 if key=='Satin' else .88
        layer = mesh.color_attributes.new('Color','BYTE_COLOR','POINT')
        layer.data.foreach_set('color',np.asarray(colors,dtype=np.float32).ravel())
    mesh.materials.append(mat)
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(root/'public/models/street/du'/(name+'-ITHB.glb')),
    use_selection=True,export_vertex_color='ACTIVE',export_all_vertex_colors=True,
    export_cameras=False,export_lights=False,export_yup=True,export_format='GLB')
