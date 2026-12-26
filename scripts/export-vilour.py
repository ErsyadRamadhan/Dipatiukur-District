"""blender -b Vilour.blend -P scripts/export-neo.py"""
import bpy, json, numpy as np
from pathlib import Path
scene=bpy.data.scenes['Vilour | Fasad referensi']
atlas=np.zeros((1024,1024,4),dtype=np.float32)
images={}
tiles={}
cursor=4
top=4
height=0
def tile(o):
    global cursor,top,height
    img=o.data.materials[0].node_tree.nodes.active.image
    w,h=img.size
    if img.name not in images:
        a=np.empty(w*h*4,dtype=np.float32)
        img.pixels.foreach_get(a)
        images[img.name]=a.reshape(h,w,4)
    uv=np.array([p.uv[:] for p in o.data.uv_layers[0].data])
    x,y=np.rint(uv.min(0)*[w,h]).astype(int)
    r,t=np.rint(uv.max(0)*[w,h]).astype(int)
    key=(img.name,x,y,r,t)
    if key not in tiles:
        block=np.pad(images[img.name][y:t,x:r],((4,4),(4,4),(0,0)),mode='edge')
        H,W=block.shape[:2]
        if cursor+W>1024:cursor,top,height=4,top+height,0
        atlas[top:top+H,cursor:cursor+W]=block
        tiles[key]=[cursor+4,top+4,W-8,H-8]
        cursor+=W
        height=max(height,H)
    return list(tiles).index(key)
# Bake the frontage in row coordinates. The game supplies pavement and the corner sign.
pos,uv,indices=[],[],[]
palette={}
for col in list(scene.collection.children)[:4]:
    for o in col.objects:
        if o.name.startswith('rod') and o.location.x>8.89 and o.location.y<-1.38:continue
        if o.name.startswith('fruit'):continue
        if o.name.startswith('Fasad'):
            index=tile(o)
            x,y,w,h=list(tiles.values())[index]
            coords=[(x,y),(x+w,y),(x+w,y+h),(x,y+h)]
        else:
            color=tuple(o.data.materials[0].diffuse_color)
            x=palette.setdefault(color,len(palette)*32)
            atlas[992:1024,x:x+32]=[v**(1/2.2) for v in color]
            coords=None
        for face in o.data.polygons:
            base=len(pos)//3
            for j,k in enumerate(face.vertices):
                a,b,c=o.matrix_world@o.data.vertices[k].co
                pos.extend(round(t*1000) for t in (-5.4-b,c,-32-a))
                uv.extend(coords[j] if coords else (x+16,1008))
                if j>=2:indices.extend([base,base+j-1,base+j])
assert top+height<992 and len(palette)<=32
im=bpy.data.images.new('Vilour',1024,1024,alpha=False)
im.pixels.foreach_set(atlas.ravel())
im.filepath_raw=str(Path('src/lab3d/vilour.png').resolve())
im.file_format='PNG'
im.save()
Path('src/lab3d/vilourMesh.json').write_text(json.dumps(dict(pos=pos,uv=uv,indices=indices),separators=(',',':')))
print(len(indices)//3,top+height)
