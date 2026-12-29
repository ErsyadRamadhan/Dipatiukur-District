import * as THREE from 'three';

// GLB base-colour maps use repeating UVs. Separate mip chains keep tiny grilles,
// tyres and badges from bleeding into one another as the car recedes.
function trafficMaterial(maps: THREE.Texture[]) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 1,
  });
  let layers: THREE.DataArrayTexture | undefined;
  if (maps.length && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    const width = 128;
    canvas.width = canvas.height = width;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      const stride = width * width * 4;
      const pixels = new Uint8Array(stride * (maps.length + 1));
      pixels.fill(255, 0, stride); // Layer zero is untextured paint.
      maps.forEach((map, i) => {
        ctx.clearRect(0, 0, width, width);
        ctx.drawImage(map.image as CanvasImageSource, 0, 0, width, width);
        pixels.set(ctx.getImageData(0, 0, width, width).data, (i + 1) * stride);
      });
      layers = new THREE.DataArrayTexture(pixels, width, width, maps.length + 1);
      layers.colorSpace = THREE.SRGBColorSpace;
      layers.wrapS = layers.wrapT = THREE.RepeatWrapping;
      layers.magFilter = THREE.LinearFilter;
      layers.minFilter = THREE.LinearMipmapLinearFilter;
      layers.generateMipmaps = true;
      layers.needsUpdate = true;
    }
  }
  mat.customProgramCacheKey = () => layers ? 'traffic-mapped-v1' : 'traffic-paint-v1';
  mat.onBeforeCompile = shader => {
    if (layers) shader.uniforms.carMaps = { value: layers };
    const varying = 'varying vec2 vCarFinish; varying vec3 vCarUv;\n';
    shader.vertexShader = 'attribute vec3 carFinish;\n' + varying + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCarFinish = carFinish.xy;
        vCarUv = vec3(uv, carFinish.z * 255.0);`);
    shader.fragmentShader = (layers ? 'uniform highp sampler2DArray carMaps;\n' : '') +
      varying + shader.fragmentShader
        .replace('#include <map_fragment>', layers ? 'diffuseColor.rgb *= texture(carMaps, vCarUv).rgb;' : '')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vCarFinish.x;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vCarFinish.y;');
  };
  return { mat, layers };
}

// Collapse vertices into a common grid across all panels, including the
// wheels. Keep material boundaries in the colour stream, not separate draws.
export function simplifyCar(holder: THREE.Group, size: THREE.Vector3, paint: THREE.Material, traffic = false) {
  holder.updateWorldMatrix(true,true);
  const inverse = holder.matrixWorld.clone().invert();
  const local = new THREE.Matrix4();
  const p = new THREE.Vector3(), tint = new THREE.Color(), fallback = new THREE.Color(0x282828);
  const cells = new Map<number, number>();
  const positions: number[] = [], counts: number[] = [];
  const faces: number[] = [], colors: number[] = [], painted: number[] = [];
  const maps: THREE.Texture[] = [], uvs: number[] = [], finishes: number[] = [];
  holder.traverseVisible(mesh => {
    if (!(mesh instanceof THREE.Mesh) || mesh.name === 'CarContactShadow' ||
        Array.isArray(mesh.material)) return;
    const g = mesh.geometry, pos = g.attributes.position, rgb = g.attributes.color;
    const uv = g.attributes.uv, rm = g.attributes.rmAttr;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    let layer = 0;
    if (traffic && uv && mat.map?.image) {
      layer = maps.indexOf(mat.map) + 1;
      if (!layer) layer = maps.push(mat.map);
    }
    const index = g.index;
    local.multiplyMatrices(inverse,mesh.matrixWorld);
    const ids = new Uint32Array(pos.count);
    for (let i=0;i<pos.count;i++) {
      p.fromBufferAttribute(pos,i).applyMatrix4(local).divide(size);
      const key = Math.round(p.x*20) + 64*Math.round(p.y*18) + 4096*Math.round(p.z*46);
      let id = cells.get(key);
      if (id === undefined) {
        id = counts.length;
        cells.set(key,id);
        counts.push(0);
        positions.push(0,0,0);
      }
      ids[i] = id;
      counts[id]++;
      positions[id*3] += p.x;
      positions[id*3+1] += p.y;
      positions[id*3+2] += p.z;
    }
    for (let i=0;i<(index?.count ?? pos.count);i+=3) {
      const first = index ? index.getX(i) : i;
      const second = index ? index.getX(i+1) : i+1, third = index ? index.getX(i+2) : i+2;
      const a = ids[first], b = ids[second], c = ids[third];
      if (a===b || b===c || a===c) continue;
      faces.push(a,b,c);
      if (mesh.material === paint) painted.push(colors.length);
      for (let j=0;j<3;j++) {
        // Positions can be welded at panel seams, UVs and material factors cannot.
        const src = j === 0 ? first : j === 1 ? second : third;
        tint.copy(mat.color ?? fallback);
        if (rgb && mat.vertexColors) {
          tint.r *= rgb.getX(src);
          tint.g *= rgb.getY(src);
          tint.b *= rgb.getZ(src);
        }
        colors.push(tint.r,tint.g,tint.b);
        if (traffic) {
          uvs.push(layer ? uv.getX(src) : 0, layer ? uv.getY(src) : 0);
          finishes.push(255 * (rm?.getX(src) ?? mat.roughness ?? .7),
            255 * (rm?.getY(src) ?? mat.metalness ?? 0), layer);
        }
      }
    }
  });
  const vertices = new Float32Array(faces.length*3);
  for (let i=0;i<faces.length;i++) {
    const id = faces[i];
    for (let j=0;j<3;j++) vertices[i*3+j] = positions[id*3+j]/counts[id];
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.BufferAttribute(vertices,3));
  shape.computeVertexNormals();
  shape.computeBoundingSphere();
  if (traffic) {
    shape.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    shape.setAttribute('carFinish', new THREE.Uint8BufferAttribute(finishes, 3, true));
  }
  const palette = Uint8ClampedArray.from(colors, v => 255*v);
  function geometryFor(color: THREE.Color) {
    const geo = new THREE.BufferGeometry();
    for (const name in shape.attributes) geo.setAttribute(name, shape.attributes[name]);
    geo.boundingSphere = shape.boundingSphere;
    const data = palette.slice();
    for (const start of painted) for (let i=start;i<start+9;i+=3) {
      data[i] = color.r*255;
      data[i+1] = color.g*255;
      data[i+2] = color.b*255;
    }
    geo.setAttribute('color',new THREE.BufferAttribute(new Uint8Array(data.buffer),3,true));
    return geo;
  }
  return { geometryFor, surface: traffic ? trafficMaterial(maps) : undefined };
}
