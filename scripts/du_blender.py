"""Metric modelling and static GLB batching for the two DU corner buildings."""
from math import cos, sin, pi, tau
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.view_settings.view_transform = 'Standard'
bpy.context.preferences.filepaths.save_version = 0
parts = []
paints = {}
fonts = {}
textured = []


def section(name, *, origin=(0, 0, 0), angle=0, pitch=0):
    global collection, base, u, v, up
    collection = bpy.data.collections.new(name)
    scene.collection.children.link(collection)
    base = Vector(origin)
    u = Vector((cos(angle), sin(angle), 0))
    v = Vector((-sin(angle)*cos(pitch), cos(angle)*cos(pitch), sin(pitch)))
    up = u.cross(v)


def pos(x, y, z):
    return base + u*x + v*y + up*z


def paint(color, finish):
    key = (color, finish)
    if key not in paints:
        m = bpy.data.materials.new(f'{finish} {color}')
        rgb = [((int(color[i:i+2], 16)/255 + 0.055)/1.055)**2.4 for i in (0, 2, 4)]
        m.diffuse_color = (*rgb, 0.32 if finish == 'Glass' else 1)
        m.use_backface_culling = True
        bs = m.node_tree.nodes.get('Principled BSDF')
        bs.inputs['Base Color'].default_value = (*rgb, 1)
        bs.inputs['Alpha'].default_value = m.diffuse_color[3]
        m.roughness = {'Glass': .15, 'Satin': .38}.get(finish, .82)
        bs.inputs['Roughness'].default_value = m.roughness
        if finish == 'Glass':
            m.surface_render_method = 'BLENDED'
        if finish == 'Lights':
            bs.inputs['Emission Color'].default_value = (*rgb, 1)
            bs.inputs['Emission Strength'].default_value = 2.4
        paints[key] = m
    return paints[key]


def part(name, vertices, faces, color, finish='Matte'):
    mesh = bpy.data.meshes.new(name)
    center = sum(vertices, Vector()) / len(vertices)
    mesh.from_pydata([v-center for v in vertices], [], faces)
    mesh.update()
    assert not mesh.validate(), name
    obj = bpy.data.objects.new(name, mesh)
    obj.location = center
    obj.data.materials.append(paint(color, finish))
    collection.objects.link(obj)
    parts.append((obj, finish))
    return obj


CUBE = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def box(name, x, y, z, w, d, h, color, finish='Matte', lean=(0, 0)):
    points = [pos(x+a*w/2+c*lean[0]/2, y+b*d/2+c*lean[1]/2, z+c*h/2)
              for c in (-1, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return part(name, points, CUBE, color, finish)


def panel(name, x, y, z, w, h, color, finish='Matte'):
    return part(name, [pos(x+a*w/2, y, z+b*h/2)
                       for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))],
                [(0, 1, 2, 3)], color, finish)


def glass(name, x, y, z, w, h):
    panel(name, x, y, z, w, h, '435663', 'Glass')


def disc(name, x, y, z, rx, rz, color, n=24):
    points = [pos(x+rx*cos(tau*i/n), y, z+rz*sin(tau*i/n)) for i in range(n)]
    part(name, points, [tuple(range(n))], color)


def tube(name, a, b, r, color, n=10, finish='Matte', r2=None):
    a, b = pos(*a), pos(*b)
    axis = (b-a).normalized()
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    pts = [p + rad*(u*cos(tau*i/n)+v*sin(tau*i/n))
           for p, rad in ((a, r), (b, r if r2 is None else r2)) for i in range(n)]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    faces.extend((i, (i+1)%n, (i+1)%n+n, i+n) for i in range(n))
    part(name, pts, faces, color, finish)


def graphic(name, y, points, color):
    # Silkscreen details on the round lightbox and poster faces.
    area = sum(x*t - z*s for (x,z),(s,t) in zip(points, points[1:]+points[:1]))
    part(name, [pos(x, y, z) for x, z in points],
         [tuple(range(len(points))) if area > 0 else tuple(reversed(range(len(points))))], color)


def letters(word, x, y, z, w, h, color, font='arialbd.ttf', depth=0, shear=0, resolution=1, finish='Matte', closed=False):
    # Convert lettering to editable outlines so the blend does not require external fonts.
    if font not in fonts:
        fonts[font] = bpy.data.fonts.load('C:/Windows/Fonts/' + font)
    curve = bpy.data.curves.new(word, 'FONT')
    curve.body = word
    curve.font = fonts[font]
    curve.shear = shear
    curve.extrude = depth/2
    curve.resolution_u = max(3, resolution) if depth else resolution
    curve.fill_mode = 'BOTH' if closed else 'FRONT'
    obj = bpy.data.objects.new(word, curve)
    collection.objects.link(obj)
    bpy.context.view_layer.update()
    mesh = obj.to_mesh()
    xs = [v.co.x for v in mesh.vertices]
    ys = [v.co.y for v in mesh.vertices]
    cx, cy = (max(xs)+min(xs))/2, (max(ys)+min(ys))/2
    sx, sy = w/(max(xs)-min(xs)), h/(max(ys)-min(ys))
    verts = [pos(x+(p.co.x-cx)*sx, y-p.co.z, z+(p.co.y-cy)*sy) for p in mesh.vertices]
    part(word, verts, [tuple(f.vertices) for f in mesh.polygons], color, finish)
    obj.to_mesh_clear()
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.curves.remove(curve)



def artwork(name, filename, vertices, uv, *, emission=0):
    # Preserve the supplied artwork verbatim and clip the sign by its mesh.
    obj = part(name, vertices, [tuple(range(len(vertices)))], 'ffffff', 'Print')
    # Keep each sign's mapping and illumination independent of other prints.
    mat = obj.active_material.copy()
    obj.data.materials[0] = mat
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = bpy.data.images.load(str(ROOT / 'scripts/du-signs' / filename), check_existing=True)
    if not node.image.packed_file:
        node.image.pack()
    bs = mat.node_tree.nodes.get('Principled BSDF')
    if emission:
        bs.inputs['Base Color'].default_value = (0,0,0,1)
        bs.inputs['Specular IOR Level'].default_value = 0
        bs.inputs['Emission Strength'].default_value = emission
        mat.node_tree.links.new(node.outputs['Color'], bs.inputs['Emission Color'])
    else:
        mat.node_tree.links.new(node.outputs['Color'], bs.inputs['Base Color'])
    layer = obj.data.uv_layers.new(name='UVMap')
    for loop in obj.data.loops:
        layer.data[loop.index].uv = uv[loop.vertex_index]
    textured.append(obj)
    return obj


def mapped_batches(materials, prefix):
    # Keep original pieces editable. Each finish uses one UV mesh in-game.
    for key,mat in materials.items():
        objs = [obj for obj,kind in parts if kind==key]
        if not objs:
            continue
        coords,faces,uvs = [], [], []
        for obj in objs:
            obj.data.materials[0] = mat
            layer = obj.data.uv_layers.new()
            corners = [v.co+obj.location for v in obj.data.vertices]
            low = min(v.z for v in corners)
            span = max(v.z for v in corners) - low
            for face in obj.data.polygons:
                normal = face.normal
                faces.append(tuple(len(coords)+i for i in face.vertices))
                for index in face.loop_indices:
                    p = corners[obj.data.loops[index].vertex_index]
                    pitch = {'Wood':1.55,'Pavers':1.64}.get(key,3.4)
                    if abs(normal.z)>.6:
                        uv = (p.x/pitch,p.y/pitch)
                    else:
                        u = p.y if abs(normal.x)>.6 else p.x
                        uv = (u/pitch,.02+.96*(p.z-low)/max(span,.001) if key=='Wall' else p.z/pitch)
                    layer.data[index].uv = uv
                    uvs.append(uv)
            coords.extend(corners)
        mesh = bpy.data.meshes.new(key)
        mesh.from_pydata(coords,[],faces)
        mesh.update()
        layer = mesh.uv_layers.new()
        for slot,uv in zip(layer.data,uvs):
            slot.uv = uv
        obj = bpy.data.objects.new(prefix+'-'+key,mesh)
        mesh.materials.append(mat)
        scene.collection.objects.link(obj)
        obj.hide_render = True
        obj.hide_viewport = False
        textured.append(obj)
    parts[:] = [(obj,kind) for obj,kind in parts if kind not in materials]


def export(name, prefix, eye, target, lens, distance, by_section=False, split_sections=False, bake=None):
    # Keep the blend editable. Bake the untextured geometry by finish in the GLB.
    for font in fonts.values():
        bpy.data.fonts.remove(font)
    scene.world = bpy.data.worlds.new('Overcast sky')
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.64,.74,.89,1)
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .72
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.render.resolution_x, scene.render.resolution_y = 1400, 840
    scene.render.resolution_percentage = 100
    bpy.ops.object.light_add(type='SUN', location=(16,-5,16))
    sun = bpy.context.object
    sun.data.energy = 2.3
    sun.data.angle = .16
    sun.rotation_euler = Vector((.47 if eye[0] < 0 else -.37,.44,-1)).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.camera_add(location=eye)
    cam = bpy.context.object
    cam.rotation_euler = (Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens = lens
    scene.camera = cam
    bpy.ops.object.select_all(action='DESELECT')
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.shading.color_type = 'TEXTURE'
                space.shading.show_cavity = True
                space.overlay.show_overlays = False
                space.region_3d.view_distance = distance
                space.region_3d.view_location = target
                space.region_3d.view_rotation = cam.rotation_euler.to_quaternion()
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / (name+'.blend')), compress=True)

    for sign in textured:
        sign.select_set(True)
    batches = {}
    for obj, kind in parts:
        if kind == 'Print':
            continue
        label = obj.users_collection[0].name if by_section or split_sections else prefix
        batches.setdefault((label, kind), []).append(obj)
    for (label, finish), objects in batches.items():
        vertices, faces, colors = [], [], []
        for obj in objects:
            mesh = obj.data
            offset = len(vertices)
            vertices.extend(v.co + obj.location for v in mesh.vertices)
            colors.extend([tuple(obj.active_material.diffuse_color)[:3]+(1,)] * len(mesh.vertices))
            faces.extend(tuple(offset+i for i in f.vertices) for f in mesh.polygons)
        if not vertices:
            continue
        mesh = bpy.data.meshes.new(label + '-' + finish)
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        attr = bake(mesh, colors) if bake else None
        if attr is None:
            attr = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
            for item, color in zip(attr.data, colors):
                item.color = color
        mesh.color_attributes.active_color = attr
        model = bpy.data.objects.new(mesh.name, mesh)
        model.data.materials.append(paint('ffe4ad' if finish == 'Lights' else 'ffffff', finish))
        scene.collection.objects.link(model)
        model.select_set(True)
        bpy.context.view_layer.objects.active = model
        print(mesh.name, 'triangles', len(mesh.loop_triangles))

    # Optional per-collection GLBs let an enterable site share one editable file.
    selected = list(bpy.context.selected_objects)
    for file in dict.fromkeys(label for label, _ in batches) if split_sections else [name]:
        if split_sections:
            for obj in selected:
                obj.select_set(obj.name.rsplit('-', 1)[0] == file)
        target = ROOT / 'public/models/street/du' / (file+'.glb')
        bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', use_selection=True,
                                  export_vertex_color='ACTIVE', export_texcoords=True,
                                  export_animations=False, export_extras=False, export_cameras=False)
