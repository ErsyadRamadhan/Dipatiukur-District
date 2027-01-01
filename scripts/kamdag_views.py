"""Campus eye and target in simulator X,Z and height over the L1 terrace."""
from math import pi
from kamdag_layout import JUANDA_ANGLE, lane_point

VIEWS = [
    ('Halaman Kamdag',39.183,45.109,1.646,38.722,59.18,3.144,15.313),
    ('Parkir motor',39.877,54.875,1.591,39.87,38.848,1.86,16.827),
    ('Animation Studio',35.604,55.716,1.572,34.27,60.707,1.616,18.451),
    ('Bawah jembatan',40.034,56.175,1.607,24.195,56.29,2.536,17.672),
    ('Lorong teduh',39.878,39.813,1.63,52.289,39.74,1.501,18.664),
    ('Papan dari dalam',*lane_point(14),1.04,*lane_point(25),2.47,15.278),
    ('Keluar ke Dago',*lane_point(21),.861,*lane_point(35),.637,17.985),
    ('Selasar kelas',30.753,48.676,5.233,30.383,59.251,5.157,16.546),
    ('Ruang kelas 201',25.356,46.732,5.217,24.748,37.695,4.853,20.211),
    ('Ruang kelas 204',41.343,61.118,5.231,41.14,66.437,4.758,18.511),
    ('Dari parkiran DU',4.65,51.3,2.164,24.8,51.3,3.34,18.13),
    ('Denah dari parkir ke Dago',48.4,51.75,76,48.4,51.75,0,0),
]


def juanda_arch(scene, root, frame):
    import bpy
    from mathutils import Matrix
    from kamdag_layout import GATE_AT
    # Import the same arch and pier spacing that the simulator uses.
    before=set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(root/'public/models/street/du/Gapura-Djuanda.glb'))
    arch = [obj for obj in scene.objects if obj not in before and obj.type=='MESH']
    assert len(arch)==1
    obj=arch[0]
    obj.name='Gapura Djuanda'
    obj.matrix_world=(frame @ Matrix.Translation((GATE_AT,0,-.081))
                      @ Matrix.Rotation(pi/2,4,'Z') @ Matrix.Scale(1.16,4) @ obj.matrix_world)
    mat=bpy.data.materials.new('Warna gapura')
    mat.use_nodes=True
    shader=mat.node_tree.nodes['Principled BSDF']
    attr=mat.node_tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name=obj.data.color_attributes[0].name
    mat.node_tree.links.new(attr.outputs['Color'],shader.inputs['Base Color'])
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def set_plan_camera(cam):
    cam.data.type='ORTHO'
    cam.data.ortho_scale=139
    cam.rotation_euler=(0,0,pi-JUANDA_ANGLE)
