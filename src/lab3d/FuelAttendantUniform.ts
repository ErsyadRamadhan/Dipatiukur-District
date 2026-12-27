import * as THREE from 'three';

// Only the attendant owns these overrides. Other avatars keep their shared GLB materials.
export function fitFuelUniform(model: THREE.Object3D): () => void {
  const red = new THREE.MeshStandardMaterial({ color: 0xc21824, roughness: 0.78 });
  const navy = new THREE.MeshStandardMaterial({ color: 0x1b2130, roughness: 0.7 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f1e7, roughness: 0.8 });
  const jacket = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  const geometry: THREE.BufferGeometry[] = [];
  model.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = false;
    if (child.name === 'Wolf3D_Headwear') child.visible = false;
    if (child.name === 'Wolf3D_Outfit_Bottom') child.material = red;
    if (child.name === 'Wolf3D_Outfit_Footwear') child.material = navy;
    if (child.name !== 'Wolf3D_Outfit_Top') return;
    const geo = child.geometry.clone();
    const pos = geo.getAttribute('position');
    const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i = 0; i < pos.count; i++) {
      const x = Math.abs(pos.getX(i)), y = pos.getY(i);
      const color = y > 1.483 && x > 0.085 ? white.color : y < 0.82 && x > 0.35 ? navy.color : red.color;
      colors.setXYZ(i, color.r, color.g, color.b);
    }
    geo.setAttribute('color', colors);
    geometry.push(geo);
    child.geometry = geo;
    child.material = jacket;
  });

  // Fit in the model's rest pose, then parent to bones so the cap and badge follow the clips.
  const fit = (bone: string, geo: THREE.BufferGeometry, mat: THREE.Material,
    x: number, y: number, z: number) => {
    const accessory = new THREE.Mesh(geo, mat);
    geometry.push(geo);
    accessory.position.set(x, y, z);
    model.add(accessory);
    model.getObjectByName(bone)?.attach(accessory);
  };
  fit('Head', new THREE.SphereGeometry(1, 18, 9, 0, 2 * Math.PI, 0, 1.66).scale(0.104, 0.103, 0.124),
    red, 0, 1.773, 0.017);
  fit('Head', new THREE.CylinderGeometry(1, 1, 0.012, 20).scale(0.103, 1, 0.079).rotateX(0.115),
    red, 0, 1.76, 0.128);
  fit('Head', new THREE.BoxGeometry(0.046, 0.02, 0.004).rotateX(-0.28),
    white, 0, 1.799, 0.137);
  fit('Spine2', new THREE.BoxGeometry(0.098, 0.046, 0.01).rotateY(-0.19),
    navy, -0.089, 1.404, 0.142);
  fit('Spine2', new THREE.BoxGeometry(0.075, 0.012, 0.012).rotateY(-0.19),
    white, -0.089, 1.407, 0.145);
  return () => {
    for (const g of geometry) g.dispose();
    for (const mat of [red, white, navy, jacket]) mat.dispose();
  };
}
