"""Run Blender in the repository: blender -b Kios-Kiri-ITHB.blend -P scripts/export-kios-kiri-ithb.py."""

from collections import defaultdict
import json
from math import isclose
from pathlib import Path

import bpy
from mathutils import Matrix


STOREFRONTS = {
    "02": "TokoSetiaAqua",
    "03": "WartegDuBahari",
    "04": "MartabakMertua",
    "05": "WarungDisny",
    "06": "MartabakPecenongan78",
}

# The Blender preview reads viewport colors. glTF reads the Principled shader instead.
palette = {}
for material in bpy.data.materials:
    if not material.name.startswith("DU "):
        continue
    color = tuple(material.diffuse_color)
    palette[material.name] = color
    roughness = material.roughness
    metallic = material.metallic
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic

bpy.context.view_layer.update()
collections = list(bpy.context.scene.collection.children)
for collection in collections:
    prefix = collection.name[:2]
    if prefix not in STOREFRONTS:
        # The game already supplies pavement and interactive parked scooters.
        for obj in list(collection.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        continue

    root = bpy.data.objects.new(STOREFRONTS[prefix], None)
    collection.objects.link(root)
    objects = [obj for obj in collection.objects if obj != root]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.convert(target="MESH")

    by_material = defaultdict(list)
    for obj in bpy.context.selected_objects:
        # Procedural meshes may share a datablock with objects at other scales.
        obj.data = obj.data.copy()
        obj.data.transform(obj.matrix_world)
        obj.matrix_world = Matrix.Identity(4)
        material = obj.data.materials[0]
        by_material[material].append(obj)

    for material, objects in by_material.items():
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        if len(objects) > 1:
            bpy.ops.object.join()
        joined = bpy.context.object
        joined.name = f"{root.name} - {material.name}"
        joined.parent = root

target = Path("public/models/street/kios-kiri-ithb.glb").resolve()
bpy.ops.export_scene.gltf(
    filepath=str(target),
    export_format="GLB",
    export_animations=False,
    export_image_format="JPEG",
    export_image_quality=86,
)

# Verify that the exporter preserved both untextured colors and the storefront photos.
with target.open("rb") as stream:
    stream.seek(12)
    json_length = int.from_bytes(stream.read(4), "little")
    stream.read(4)
    gltf = json.loads(stream.read(json_length))

materials = {entry["name"]: entry["pbrMetallicRoughness"] for entry in gltf["materials"]}
for name in palette.keys() & materials.keys():
    exported = materials[name].get("baseColorFactor", (1, 1, 1, 1))
    if any(not isclose(actual, expected, abs_tol=1e-5) for actual, expected in zip(exported, palette[name])):
        raise ValueError(f"Viewport color lost during GLB export: {name}")
for name in ("Setia", "Warteg", "Mertua", "Selera Asal", "Pecenongan"):
    if "baseColorTexture" not in materials[name]:
        raise ValueError(f"Storefront photo missing during GLB export: {name}")
