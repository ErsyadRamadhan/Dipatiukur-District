import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { COURTYARD_L2_FLOOR_Y, COURTYARD_RESTROOM_TERRACE_Y } from './labLayout';
import { createTreeCrown, createTreeMaterial } from './TreeAssets';
import plan from './kamdagPlan.json';
import { kamdagPoint, kamdagYaw } from './kamdagLayout';

// Approximate the diffuse light from the Blender ceiling panels, including at
// night. Keep the vertex colours and baked contact shadows, and avoid adding
// real-time point lights to every material in the city.
function withCeilingLight(source: THREE.MeshStandardMaterial) {
  const lit = source.clone();
  lit.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vRoomPos;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `#include <project_vertex>
      vRoomPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
    );
    shader.uniforms.classFloor = { value: COURTYARD_L2_FLOOR_Y };
    shader.fragmentShader = 'varying vec3 vRoomPos;\nuniform float classFloor;\n' +
      shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `
        #include <emissivemap_fragment>
        float height = vRoomPos.y - classFloor;
        float light;
        // Project onto V so the row of lamps follows each rotated wing.
        vec2 delta = vRoomPos.xz - vec2(${plan.origin[0]}, ${plan.origin[1]});
        float v = dot(delta, vec2(${-Math.sin(plan.angle)}, ${Math.cos(plan.angle)}));
        if (height > -0.1) {
          float room = 1.0 - smoothstep(4.6, 5.5, v) + smoothstep(14.2, 15.1, v);
          float ceiling = 1.0 - smoothstep(3.16, 3.26, height);
          light = (0.08 + 0.24 * room) * ceiling;
        } else {
          float toPortico = abs(v - 13.94);
          light = 0.19 * (1.0 - smoothstep(0.45, 2.1, toPortico));
        }
        totalEmissiveRadiance += diffuseColor.rgb * light * vec3(1.0, 0.96, 0.89);
      `);
  };
  return lit;
}

/** The GLB uses world X/Z. Interaction anchors use the same frame as the floor plan. */
export function buildKamdag(loadExternalModels: boolean) {
  const group = new THREE.Group();
  group.name = 'PascaSarjanaCourtyardWing';
  group.position.y = COURTYARD_RESTROOM_TERRACE_Y;
  const upstairs = new THREE.Group();
  upstairs.name = 'KelasL2SekretariatLegislatif';
  group.add(upstairs);
  const rooms = new Map<string, THREE.Group>();
  function section(name: string) {
    let root = rooms.get(name);
    if (!root) {
      root = new THREE.Group();
      root.name = name;
      (name.startsWith('KelasL2') ? upstairs : group).add(root);
      rooms.set(name, root);
    }
    return root;
  }
  section('KelasL2LeftTeras');
  section('KelasL2RightTeras');
  section('KelasL2Wc');

  // Chairs are part of a single batch per room. Individual raycast targets
  // keep sitting, camera orientation and multiplayer occupancy per chair.
  const target = new THREE.BoxGeometry(.48, .55, .46);
  const invisible = new THREE.MeshBasicMaterial({ visible: false });
  const interactables = plan.seats.map(([room, u, v, du, dv], i) => {
    const { x, z } = kamdagPoint(u, v);
    const yaw = Math.atan2(du, dv) + kamdagYaw;
    const seat = new THREE.Mesh(target, invisible);
    seat.name = 'KelasL2Chair-' + i;
    seat.position.set(x, COURTYARD_L2_FLOOR_Y - group.position.y + .64, z);
    seat.rotation.y = yaw;
    seat.userData = {
      part: 'COURTYARD_KELAS_SEAT',
      seatPose: { x, y: COURTYARD_L2_FLOOR_Y + 1.24, z, yaw, floor: 2 },
    };
    section('KelasL2Room' + room).add(seat);
    return seat;
  });

  const materials = new Set<THREE.Material>([invisible]);
  const geometries = new Set<THREE.BufferGeometry>([target]);
  let canopy: THREE.InstancedMesh | undefined;
  let disposed = false;
  function dispose() {
    disposed = true;
    canopy?.dispose();
    canopy = undefined;
    geometries.forEach(geo => geo.dispose());
    materials.forEach(mat => mat.dispose());
    geometries.clear();
    materials.clear();
  }

  async function load() {
    if (!loadExternalModels || typeof window === 'undefined' || import.meta.env.MODE === 'test') return;
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const url = import.meta.env.BASE_URL + 'models/street/du/Kamdag.glb';
    const { scene } = await loader.loadAsync(url).catch(error => {
      if (disposed) throw error;
      return loader.loadAsync(url);
    });
    const indoor = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
    for (const mesh of [...scene.children]) {
      if (!(mesh instanceof THREE.Mesh)) continue;
      geometries.add(mesh.geometry);
      materials.add(mesh.material);
      if (disposed) continue;
      const split = mesh.name.lastIndexOf('-');
      const finish = mesh.name.slice(split + 1);
      const opaque = finish === 'Matte' || finish === 'Satin';
      mesh.castShadow = mesh.receiveShadow = opaque;
      const id = mesh.name.slice(0, split);
      if (opaque) {
        mesh.material.color.setScalar(finish === 'Satin' ? 1.72 : 1.4);
        if (id.startsWith('KelasL2') || id === 'KamdagLobby') {
          let lit = indoor.get(mesh.material);
          if (!lit) {
            lit = withCeilingLight(mesh.material);
            indoor.set(mesh.material, lit);
            materials.add(lit);
          }
          mesh.material = lit;
        }
      }
      section(id).add(mesh);
    }
    if (disposed) return dispose();

    const geo = createTreeCrown();
    const leaves = createTreeMaterial();
    geometries.add(geo);
    materials.add(leaves);
    canopy = new THREE.InstancedMesh(geo, leaves, plan.crowns.length);
    canopy.name = 'Kamdag-Angsana';
    canopy.castShadow = canopy.receiveShadow = true;
    const dummy = new THREE.Object3D();
    plan.crowns.forEach(([u, v, h, radius, vertical, yaw], i) => {
      const { x, z } = kamdagPoint(u, v);
      dummy.position.set(x, h, z);
      dummy.rotation.y = yaw + kamdagYaw;
      dummy.scale.set(radius, vertical, radius);
      dummy.updateMatrix();
      canopy!.setMatrixAt(i, dummy.matrix);
    });
    group.add(canopy);
  }

  const ready = load().catch(error => {
    if (!disposed) console.warn('Kamdag.glb failed to load', error);
  });
  return { group, interactables, ready, dispose };
}
