import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DAGO_SHOE_SHOP as site, insideDagoShoeShop } from './BandungRoadNetwork';
import { applyBandungElevationToObject } from './bandungElevationProfile';
import type { createDagoSurfaceDetail } from './DagoSurfaceDetail';

type Point = { x: number; z: number };

// Use the threshold for approach, then the room itself, including its rear corners.
export function shoeShopProximity(player: Point, wasNear: boolean) {
  const dx = player.x - site.entrance.x, dz = player.z - site.entrance.z;
  const inside = insideDagoShoeShop(player.x, player.z);
  const distanceSq = dx * dx + dz * dz;
  const show = inside || distanceSq <= (wasNear ? 11 : 8) ** 2;
  return {
    preload: inside || distanceSq <= 14 ** 2,
    show,
    obscurity: show ? 0 : 1,
  };
}

export function buildDagoShoeShop(sidewalkY: number, detail?: ReturnType<typeof createDagoSurfaceDetail>) {
  const group = new THREE.Group();
  group.name = 'Toko Sepatu Dago';
  group.visible = false;
  const loader = new GLTFLoader();
  const shell = 'Dago-Sepatu', interior = shell + '-Interior';
  const base = import.meta.env.BASE_URL + 'models/street/du/';
  const retryAfter = new Map<string, number>();
  let room: THREE.Group | undefined;
  let windowView: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
  let near = false, disposed = false;
  let fadeFrame = 0;

  function sync(obscurity = near ? 0 : 1) {
    cancelAnimationFrame(fadeFrame);
    if (!room || !windowView) {
      if (room) room.visible = near;
      return;
    }
    // Finish the crossfade even when the player stops at the threshold.
    const view = windowView, interiorGroup = room;
    const from = view.material.opacity;
    const start = performance.now();
    const fade = (now: number) => {
      const t = group.visible && from !== obscurity ? THREE.MathUtils.smoothstep(now - start, 0, 150) : 1;
      const opacity = THREE.MathUtils.lerp(from, obscurity, t);
      view.material.opacity = opacity;
      view.visible = opacity > 0;
      interiorGroup.visible = opacity < 1;
      if (t < 1) fadeFrame = requestAnimationFrame(fade);
    };
    fade(start);
  }

  // The Blender cover marks the opening behind the glass. Fit the baked
  // showroom to its front face before the street grade deforms the vertices.
  function installWindowView(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>) {
    mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox!;
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    mesh.geometry.dispose();
    mesh.geometry = new THREE.PlaneGeometry(size.x, size.y).translate(center.x, center.y, bounds.max.z);
    mesh.material.dispose();
    const material = new THREE.MeshBasicMaterial({
      color: 0x172725, toneMapped: false, transparent: true, depthWrite: false,
    });
    mesh.material = material;
    mesh.renderOrder = -1; // Draw before the transparent storefront glazing.
    windowView = mesh;
    new THREE.TextureLoader().load(base + shell + '-Window.webp', texture => {
      if (disposed) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      material.color.set(0xffffff);
      material.map = texture;
      material.needsUpdate = true;
    });
  }

  function release(root: THREE.Object3D) {
    root.traverse(mesh => {
      if (!(mesh instanceof THREE.Mesh)) return;
      mesh.geometry.dispose();
      mesh.material.dispose();
    });
  }

  function request(name: string) {
    if (typeof window === 'undefined' || import.meta.env.MODE === 'test') return;
    const retry = retryAfter.get(name);
    if (retry === Infinity || (retry && performance.now() < retry)) return;
    retryAfter.set(name, Infinity);
    loader.load(base + name + '.glb', ({ scene }) => {
      if (disposed) { release(scene); return; }
      const outside = name === shell;
      scene.name = name;
      scene.position.set(site.front.x, sidewalkY, site.front.z);
      scene.rotation.y = site.rotY;
      scene.traverse(mesh => {
        if (!(mesh instanceof THREE.Mesh)) return;
        if (outside && mesh.name.endsWith('-Backdrop')) installWindowView(mesh);
        if (outside && mesh.name.endsWith('-Matte')) {
          mesh.receiveShadow = mesh.castShadow = true;
          detail?.apply(mesh.material, false);
        } else if (!outside && !mesh.name.endsWith('-Lights')) {
          // Baked vertex colours stay readable under the opaque roof without local lights.
          const material = mesh.material;
          mesh.material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
          material.dispose();
        }
      });
      applyBandungElevationToObject(scene);
      group.add(scene);
      if (!outside) room = scene;
      sync();
    }, undefined, error => {
      console.warn('Gagal memuat ' + name, error);
      retryAfter.set(name, performance.now() + 15000);
    });
  }

  // Queue the small shell alongside the other Juanda facades, before its
  // parking slots and canopy can become visible. Only the room streams in.
  request(shell);
  return {
    group,
    updateVisibility(player: Point, distance: number) {
      const x = player.x - site.center.x, z = player.z - site.center.z;
      group.visible = x * x + z * z <= (distance + 20) ** 2;
      if (disposed || !group.visible) {
        if (near) { near = false; sync(); }
        return;
      }
      if (retryAfter.get(shell) !== Infinity) request(shell);
      const proximity = shoeShopProximity(player, near);
      if (proximity.preload) request(interior);
      if (near !== proximity.show) {
        near = proximity.show;
        sync(proximity.obscurity);
      }
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(fadeFrame);
      windowView?.material.map?.dispose();
      release(group);
      group.clear();
    },
  };
}
