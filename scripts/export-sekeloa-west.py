"""Run with blender -b --python scripts/export-sekeloa-west.py from the project root."""
from pathlib import Path
import bpy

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

# Export the saved project so manual Blender edits survive the next map build.
bpy.ops.wm.open_mainfile(filepath=str(Path.cwd() / "Alfamart-Piercing-DU.blend"))
bpy.ops.export_scene.gltf(filepath=str(out / "Alfamart-Piercing-DU.glb"), export_format="GLB",
                          use_visible=True, export_cameras=False, export_lights=False)
