"""Run from the repo root with blender -b -P scripts/export-graha68.py."""
from pathlib import Path
import bpy

root = Path.cwd()
bpy.ops.wm.open_mainfile(filepath=str(root / "Ruko-Depan-SPBU.blend"))
# Preserve the source pivot. The slab is 18 m wide and its front is at Y=-6.
for code, name in [("462c30e0", "Martabak Pizza Orins"), ("63290c76", "Cloud Laundry")]:
    bpy.data.objects[code].name = name
for mat in bpy.data.materials:
    if mat.name.startswith("DU "):
        color = mat.diffuse_color[:]
        mat.use_nodes = True
        mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = color
bpy.ops.export_scene.gltf(
    filepath=str(root / "public/models/street/du/Ruko-Depan-SPBU.glb"),
    export_format="GLB", use_visible=True, export_cameras=False, export_lights=False,
)
