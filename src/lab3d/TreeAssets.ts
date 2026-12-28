import * as THREE from 'three';
import meshes from './treeMeshes.json';

// Blender exports independent quads with their UV seams intact. Load them
// synchronously so the city can batch, grade and cull them like any other mesh.
function treeMesh(kind: keyof typeof meshes, scale: number) {
  const quads = meshes[kind];
  const positions = new Float32Array(quads.length * 12);
  const uv = new Float32Array(quads.length * 8);
  const indices: number[] = [];
  quads.forEach((quad, i) => {
    positions.set(quad, i * 12);
    uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
    const v = i * 4;
    indices.push(v, v + 1, v + 2, v, v + 2, v + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.name = 'Angsana ' + kind;
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo.scale(scale, scale, scale);
}

export const createTreeTrunk = () => treeMesh('trunk', 1);
export const createTreeCrown = (radius = 1) => treeMesh('crown', radius);
export const createBranchSpray = (diameter = 1) => treeMesh('spray', diameter);

// Each builder owns its texture handle. Sharing the Source gives WebGL one
// image upload and lets builders release their handles independently.
let leafImage: Promise<THREE.Source<HTMLImageElement>> | undefined;
export function createLeafTexture() {
  const map = new THREE.Texture();
  map.name = 'Bandung leaf sprays';
  map.colorSpace = THREE.SRGBColorSpace;
  if (typeof document !== 'undefined' && import.meta.env.MODE !== 'test') {
    leafImage ??= new THREE.ImageLoader()
      .loadAsync(import.meta.env.BASE_URL + 'textures/bandung-leaves.png')
      .then(image => new THREE.Source(image));
    leafImage.then(source => {
      map.source = source;
      map.needsUpdate = true;
    }, () => { leafImage = undefined; });
  }
  return map;
}

export function createTreeMaterial() {
  const map = createLeafTexture();
  const material = new THREE.MeshLambertMaterial({
    map, alphaTest: 0.32, side: THREE.DoubleSide,
  });
  material.addEventListener('dispose', () => map.dispose());
  return material;
}

// Some older builders use the same green paint for hedges, signs and trees.
// Derive the cutout material once per paint without changing those other props.
const foliage = new WeakMap<THREE.Material, THREE.MeshLambertMaterial>();
export function treeFoliage(paint: THREE.Material) {
  const cached = foliage.get(paint);
  if (cached) return cached;
  const leaves = createTreeMaterial();
  if ('color' in paint && paint.color instanceof THREE.Color) {
    leaves.color.lerp(paint.color, 0.18);
  }
  const release = () => {
    paint.removeEventListener('dispose', release);
    foliage.delete(paint);
    leaves.dispose();
  };
  paint.addEventListener('dispose', release);
  foliage.set(paint, leaves);
  return leaves;
}
