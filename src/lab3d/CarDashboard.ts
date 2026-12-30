import * as THREE from 'three';
import type { OpenSourceCarVariant } from './OpenSourceCarLoader';

type Pixel = [number, number];

interface Wheel {
  cx: number;
  cy: number;
  radius: number;
  ratio: number;
  // Right halves of the openings between the spokes, relative to the pivot.
  upper: Pixel[];
  lower: Pixel[];
}

interface Dashboard {
  wheel: Wheel;
  file: string;
  // The visible edge below the windshield, in pixels from the top left.
  edge: Pixel[];
}

const xl7: Dashboard = {
  file: 'suzuki-xl7',
  wheel: {
    cx: 1762, cy: 365, radius: 308, ratio: 15.2,
    upper: [[0,-90],[44,-84],[80,-69],[117,-45],[200,-34],[244,-25],[263,-30],
      [277,-47],[291,-72],[272,-121],[235,-187],[181,-236],[129,-269],[64,-293],[0,-296]],
    lower: [[145,92],[250,85],[268,95],[269,117],[244,166],[209,213],[166,248],
      [126,272],[90,282],[67,277],[97,179],[127,145]],
  },
  edge: [
    [0,60], [147,60], [290,65], [408,55],
    [854,34], [1064,30], [1495,34], [1574,25], [1706,22], [1748,18],
    [1805,21], [1865,30], [1932,47], [2030,51], [2172,51],
  ],
};

const dashboards: Record<OpenSourceCarVariant, Dashboard> = {
  SEDAN: {
    file: 'bmw-m3-e30',
    wheel: {
      cx: 1691, cy: 374, radius: 303, ratio: 16.2,
      upper: [[0,-95],[34,-89],[64,-72],[102,-39],[121,-35],[219,-32],[252,-29],
        [268,-36],[288,-52],[277,-100],[253,-148],[224,-191],[176,-236],[121,-269],[62,-289],[0,-295]],
      lower: [[107,54],[223,46],[253,49],[267,58],[271,71],[258,113],[234,159],
        [201,200],[164,237],[113,268],[74,282],[56,284],[45,278],[41,263],[43,125],[55,102]],
    },
    edge: [
      [0,120], [135,120], [171,97], [252,71],
      [374,53], [446,45], [496,45], [677,57], [818,82], [933,60], [1131,45],
      [1185,45], [1367,57], [1469,75], [1532,53], [1587,48], [1656,31],
      [1708,29], [1752,34], [1811,52], [1865,80], [1906,112], [2025,128], [2172,128],
    ],
  },
  HATCHBACK: {
    file: 'hyundai-ioniq-5-n',
    wheel: {
      cx: 1740, cy: 374, radius: 331, ratio: 12.5,
      upper: [[0,-97],[49,-96],[76,-89],[126,-52],[158,-54],[162,-81],[204,-79],
        [230,-54],[249,-55],[263,-63],[267,-80],[256,-100],[232,-132],[209,-170],
        [183,-195],[140,-230],[96,-254],[54,-267],[0,-271]],
      lower: [[147,71],[200,78],[242,67],[253,74],[253,95],[238,136],[210,179],
        [174,215],[132,244],[102,256],[82,252],[121,160],[157,160],[178,144],[182,116],[171,99]],
    },
    edge: [
      [0,118], [115,118], [228,106], [370,98],
      [677,89], [1106,84], [1129,78], [1353,84], [1573,85], [1607,68],
      [1658,51], [1698,44], [1732,42], [1780,45], [1830,56], [1882,77],
      [1931,107], [2058,118], [2172,118],
    ],
  },
  SUV: {
    file: 'audi-q7-v12',
    wheel: {
      cx: 1719, cy: 378, radius: 309, ratio: 15.6,
      upper: [[0,-97],[51,-90],[92,-72],[124,-51],[220,-34],[255,-23],[275,-25],
        [293,-39],[290,-64],[279,-105],[254,-152],[224,-193],[178,-237],[121,-271],[63,-291],[0,-296]],
      lower: [[150,58],[247,59],[265,69],[273,87],[266,124],[244,169],
        [210,215],[171,249],[138,266],[112,272],[91,267],[84,252],[98,175],[133,128]],
    },
    edge: [
      [0,90], [142,90], [249,78], [407,67],
      [738,55], [1201,52], [1492,57], [1545,35], [1599,20], [1661,11],
      [1716,10], [1776,16], [1826,28], [1868,44], [1925,77], [2042,92], [2172,92],
    ],
  },
  CALYA: {
    file: 'toyota-calya',
    wheel: {
      cx: 1715, cy: 391, radius: 313, ratio: 15.8,
      upper: [[0,-86],[68,-82],[152,-65],[234,-45],[266,-45],[282,-55],[284,-78],
        [276,-120],[249,-168],[208,-218],[162,-252],[109,-279],[55,-295],[0,-300]],
      lower: [[164,96],[267,61],[280,68],[284,86],[276,119],[251,165],[211,212],
        [168,248],[120,274],[91,284],[78,276],[79,244],[113,205],[137,169]],
    },
    edge: [
      [0,88], [178,88], [386,72], [567,63],
      [1056,49], [1521,45], [1616,39], [1749,42], [1846,56], [1913,72],
      [1999,80], [2172,80],
    ],
  },
  MPV: xl7,
  VAN: xl7, // Both use the Suzuki body.
};

const WIDTH = 2172, HEIGHT = 724;
const PIXEL = 1.596 / WIDTH;
const TOP = -.14, DEPTH = -.72;

function arc(radius: number, start: number, span: number, steps: number): Pixel[] {
  return Array.from({ length: steps }, (_, i) => {
    const a = start + i * span / steps;
    return [Math.cos(a) * radius, Math.sin(a) * radius];
  });
}

function mirror([x, y]: Pixel): Pixel {
  return [-x, y];
}

// The dashboard, shadow behind the spokes and rotating cutout share one image
// and one draw. Coordinates below are measured on the supplied 2172 × 724s.
function photoGeometry({ edge, wheel }: Dashboard) {
  const positions: number[] = [], uv: number[] = [], indices: number[] = [];
  const { cx, cy, radius, upper, lower } = wheel;
  const columnX = (cx - WIDTH / 2) * PIXEL, columnY = TOP - cy * PIXEL;
  function vertex(x: number, y: number, offset = 0, shadow = false) {
    positions.push((x - WIDTH / 2) * PIXEL, TOP - y * PIXEL, DEPTH + offset);
    // Sample unlit trim at the bottom of the same photo beneath the wheel.
    if (shadow) uv.push(.15 + x / WIDTH * .05, .025 + y / HEIGHT * .04);
    else uv.push(x / WIDTH, 1 - y / HEIGHT);
  }
  for (const [x, y] of edge) {
    const i = positions.length / 3;
    vertex(x, y + 3);
    vertex(x, HEIGHT);
    if (i) indices.push(i-2, i-1, i, i, i-1, i+1);
  }
  function layer(boundary: Pixel[], holes: Pixel[][], offset: number, shadow: boolean) {
    const first = positions.length / 3;
    const path = (points: Pixel[]) => points.map(([x, y]) => new THREE.Vector2(x, -y));
    const outer = path(boundary), inner = holes.map(path);
    for (const face of THREE.ShapeUtils.triangulateShape(outer, inner)) {
      for (const i of face) indices.push(first + i);
    }
    for (const ring of [outer, ...inner]) {
      for (const p of ring) vertex(cx + p.x, cy - p.y, offset, shadow);
    }
  }
  const upperGap = [...upper, ...upper.slice(1, -1).reverse().map(mirror)];
  const lip = upper.findIndex(([x], i) => i > 0 && x < upper[i-1][0]);
  const cover = upper.slice(0, lip).map(([x,y]): Pixel => [x, y-2]);
  const shadowAngle = Math.asin(cover[cover.length-1][1] / (radius - 5));
  layer([...cover.slice(1).reverse().map(mirror), ...cover,
    ...arc(radius - 5, shadowAngle, Math.PI - 2 * shadowAngle, 28)], [], .001, true);
  const firstWheel = positions.length / 3;
  layer(arc(radius, 0, 2 * Math.PI, 64), [upperGap, lower, lower.map(mirror)], .002, false);

  const geometry = new THREE.BufferGeometry();
  const points = new THREE.Float32BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', points);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  return { geometry, points, firstWheel, columnX, columnY, original: points.array.slice() };
}

type Deform = (x: number, y: number, z: number, out: THREE.Vector3) => THREE.Vector3;

export function createCarDashboard() {
  const loader = new THREE.TextureLoader();
  const material = new THREE.MeshBasicMaterial({ fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.name = 'CarDashboard';
  const temp = new THREE.Vector3();
  let current: Dashboard | undefined;
  let photo: ReturnType<typeof photoGeometry>;
  let deform: Deform;
  let angle = 0;

  function project(all: boolean) {
    const { points, firstWheel, columnX, columnY, original } = photo;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    for (let i = all ? 0 : firstWheel; i < points.count; i++) {
      let x = original[i*3], y = original[i*3+1];
      if (i >= firstWheel && angle !== 0) {
        const dx = x - columnX, dy = y - columnY;
        x = columnX + dx*cos - dy*sin;
        y = columnY + dx*sin + dy*cos;
      }
      deform(x, y, original[i*3+2], temp);
      points.setXYZ(i, temp.x, temp.y, temp.z);
    }
    points.needsUpdate = true;
    if (all) mesh.geometry.computeBoundingSphere();
  }

  return {
    mesh,
    fit(variant: OpenSourceCarVariant, transform: Deform) {
      const next = dashboards[variant];
      if (current !== next) {
        current = next;
        const map = loader.load(import.meta.env.BASE_URL + 'images/dashboards/' + next.file + '.webp');
        map.colorSpace = THREE.SRGBColorSpace;
        map.name = next.file;
        material.map?.dispose();
        material.map = map;
        mesh.geometry.dispose();
        photo = photoGeometry(next);
        mesh.geometry = photo.geometry;
      }
      deform = transform;
      project(true);
    },
    steer(frontAngle: number, dt: number, snap: boolean) {
      if (!current) return;
      // Road wheels already include speed taper, counter-steer and damage.
      // Limit hand-over-hand travel independently of the simulation tick.
      const target = Math.abs(frontAngle) < .0001 ? 0 : frontAngle * current.wheel.ratio;
      if (angle === target) return;
      const rate = Math.abs(target) < Math.abs(angle) ? 15 : 11;
      const step = dt * rate;
      angle = snap || Math.abs(target - angle) <= step
        ? target : angle + Math.sign(target - angle) * step;
      project(false);
    },
    dispose() {
      mesh.geometry.dispose();
      material.map?.dispose();
      material.dispose();
    },
  };
}
