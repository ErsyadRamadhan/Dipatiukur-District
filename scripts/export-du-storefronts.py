"""Export the Dipati Ukur Blender storefronts for the game."""
from pathlib import Path
import bpy

ROOT = Path.cwd()
OUTPUT = ROOT / "public/models/street/du"
OUTPUT.mkdir(parents=True, exist_ok=True)

for source in sorted(ROOT.glob("*-DU*.blend")):
    bpy.ops.wm.open_mainfile(filepath=str(source))
    for material in bpy.data.materials:
        if material.use_nodes and not material.name.startswith("DU "):
            continue
        color = material.diffuse_color[:]
        material.use_nodes = True
        shader = material.node_tree.nodes.get("Principled BSDF")
        if not shader or shader.inputs["Base Color"].is_linked:
            continue
        shader.inputs["Base Color"].default_value = color
        shader.inputs["Roughness"].default_value = material.roughness
        shader.inputs["Metallic"].default_value = material.metallic
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        if obj.type in {"MESH", "CURVE", "FONT", "EMPTY"} and not obj.hide_get():
            obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUTPUT / (source.stem + ".glb")),
        export_format="GLB",
        use_selection=True,
        export_cameras=False,
        export_lights=False,
        export_image_format="AUTO",
    )
