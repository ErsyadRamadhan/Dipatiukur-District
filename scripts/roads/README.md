# Bandung streets

The road survey, junctions, campus paths and grade are shared with the game.
Blender builds the final sidewalk profiles, kerbs and UVs in 128 m tiles.
The runtime loads the compressed GLB. The Blender file contains the packed
surface atlas and can be opened without the intermediate files.

## Rebuild from the repository root

Install the project dependencies, Python with NumPy and Pillow, Blender 5.2
and gltfpack 1.3. Run these commands in order with the tools on PATH.
Regeneration overwrites the checked-in Blender scene and GLB.

```sh
python scripts/roads/materials.py
npx --no-install vite-node scripts/roads/export-plan.ts
blender --background --factory-startup --python-exit-code 1 --python scripts/roads/build.py
gltfpack -i .vercel/roads/streets.glb -o public/models/street/du/Bandung-Streets.glb -kn -km -vpf -vp 20 -vtf -vt 18 -vn 8 -cc -ce ext -v
npx --no-install vitest run src/lab3d/BlenderRoads.test.ts
```

Rebake after changing paths, cross sections, campus offset or elevation.
The export applies the offset and elevation once. Attach the GLB in city
space after deforming the rest of the city. The local geometry path is for
offline scenes and missing or delayed downloads.
