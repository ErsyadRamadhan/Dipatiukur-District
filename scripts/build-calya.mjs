// Run with node scripts/build-calya.mjs. Metres, Y up, +Z forward.
// Original compact MPV loft. Keep the wheels rigid and body panels deformable.
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { writeFile } from 'node:fs/promises';

const scene = new T.Scene();
const V = (...p) => new T.Vector3(...p);
const paint = 'Ruby',
  glass = 'Tint',
  black = 'Trim',
  chrome = 'Metal';
const colors = {
  Ruby: 0xa10c17,
  Tint: 0x152432,
  Trim: 0x171719,
  Metal: 0xc2c6ca,
  Headlight: 0xeff7ff,
  Taillight: 0xd10717,
  Amber: 0xf69c36,
  Plate: 0xeeeeeb,
};
const parts = new Map();
function add(mat, geo) {
  for (const attr of Object.values(geo.attributes)) {
    if (!attr.array.every(Number.isFinite)) throw Error('Invalid ' + mat + ' ' + geo.type);
  }
  if (!parts.has(mat)) parts.set(mat, []);
  geo.deleteAttribute('uv');
  parts.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
}
function box(m, pos, size, tilt = 0) {
  add(m, new T.BoxGeometry(...size).rotateX(tilt).translate(...pos));
}
function orb(m, pos, size) {
  add(m, new T.SphereGeometry(1, 8, 4).scale(...size).translate(...pos));
}
function rail(m, points, r = 0.006) {
  for (let i = 1; i < points.length; i++) {
    const a = V(...points[i - 1]),
      b = V(...points[i]),
      d = b.clone().sub(a);
    const g = new T.CylinderGeometry(r, r, d.length(), 4, 1, true);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
    add(m, g.translate(...a.lerp(b, 0.5).toArray()));
  }
}
// Give each strip a consistent outward winding, including mirrored body panels.
function strip(mat, rows, outward) {
  const indices = [];
  const n = rows[0].length;
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const k = j * n + i;
      const a = V(...rows[j][i]);
      const normal = V(...rows[j][i + 1])
        .sub(a)
        .cross(V(...rows[j + 1][i]).sub(a));
      if (normal.dot(V(...outward)) >= 0) indices.push(k, k + 1, k + n, k + n, k + 1, k + n + 1);
      else indices.push(k, k + n, k + 1, k + n, k + n + 1, k + 1);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(rows.flat(2), 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  add(mat, g);
}
const steps = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);
const span = (a, b, t) => a + (b - a) * t;
const axles = [-1.18, 1.345];
const width = (z) => 0.819 - 0.085 * Math.max(0, (Math.abs(z) - 1.64) / 0.29) ** 2;
const belt = (z) => 1.088 - 0.047 * z - 0.173 * Math.max(0, z - 1.04);
const flank = (z, y) =>
  width(z) -
  0.05 * Math.max(0, (0.4 - y) / 0.2) -
  0.037 * Math.max(0, (y - 0.83) / 0.35) +
  0.008 * Math.cos(14 * y);
const zs = [-1.92, -1.83, -1.7, 1.81, 1.92, ...steps(11).map((t) => span(-0.8, 0.96, t))];
for (const z of axles) for (const t of steps(14)) zs.push(z - 0.344 * Math.cos(Math.PI * t));
zs.sort((a, b) => a - b);
for (const s of [-1, 1]) {
  const edge = zs.map((z) => {
    const d = Math.min(...axles.map((a) => Math.abs(z - a)));
    return d <= 0.34401 ? 0.29 + Math.sqrt(Math.max(0, 0.344 ** 2 - d * d)) : 0.19;
  });
  strip(
    paint,
    [0, 0.11, 0.4, 0.64, 0.8, 0.93, 1].map((t) =>
      zs.map((z, i) => {
        const y = span(edge[i], belt(z), t);
        return [s * flank(z, y), y, z];
      }),
    ),
    [s, 0, 0],
  );
  for (const a of axles) {
    // Dark inner arch masks the empty engine and cargo cavities.
    add(
      black,
      new T.CylinderGeometry(0.342, 0.342, 0.045, 18, 1, false, 0, Math.PI)
        .rotateZ(Math.PI / 2)
        .translate(s * 0.57, 0.29, a),
    );
    const arc = steps(14).map((t) => [
      a - 0.344 * Math.cos(Math.PI * t),
      0.29 + 0.344 * Math.sin(Math.PI * t),
    ]);
    strip(
      black,
      [0, 1].map((t) => arc.map(([z, y]) => [s * span(flank(z, y), 0.59, t), y, z])),
      [0, -1, 0],
    );
    strip(
      paint,
      [0, 0.025].map((h) => arc.map(([z, y]) => [s * (flank(z, y) + 0.004), y + h, z])),
      [s, 0, 0],
    );
  }
  box(paint, [s * 0.765, 0.213, 0.08], [0.085, 0.078, 1.81]);
  // Shoulder line, sill and recessed fuel flap.
  rail(
    paint,
    steps(10).map((t) => {
      const z = span(-1.6, 1.15, t),
        y = belt(z) - 0.085;
      return [s * (flank(z, y) + 0.002), y, z];
    }),
    0.006,
  );
  if (s > 0)
    rail(
      black,
      [
        [-1.38, 0.79],
        [-1.38, 0.922],
        [-1.186, 0.922],
        [-1.186, 0.79],
        [-1.38, 0.79],
      ].map(([z, y]) => [flank(z, y) + 0.005, y, z]),
      0.003,
    );
  for (const [z, lo] of [
    [-1.08, 0.658],
    [-0.012, 0.245],
    [0.94, 0.245],
  ]) {
    rail(
      black,
      steps(10).map((t) => {
        const y = span(lo, belt(z), t);
        return [s * (flank(z, y) + 0.004), y, z];
      }),
      0.0038,
    );
  }
  for (const z of [-0.86, 0.16]) {
    orb(black, [s * 0.816, 0.944 - 0.045 * z, z], [0.012, 0.026, 0.091]);
    orb(paint, [s * 0.836, 0.946 - 0.045 * z, z], [0.021, 0.021, 0.097]);
  }
}
// Cabin loft and glazing. Narrow roof, swept A pillars and rising rear waistline.
const roofY = (z) => 1.593 - 0.024 * (z + 0.61) ** 2;
const side = (s, z, t, off = 0) => [
  s * (span(flank(z, belt(z)), 0.639, t) + off),
  span(belt(z), roofY(z), t),
  z,
];
const back = (t) => -1.92 + 0.263 * t;
const front = (t) => 1.04 - 0.805 * t;
const cols = steps(10).map((t) => 2 * t - 1);
for (const s of [-1, 1]) {
  strip(
    paint,
    [0, 0.42, 0.91, 1].map((t) => steps(12).map((u) => side(s, span(back(t), front(t), u), t))),
    [s, 0, 0],
  );
  function pane(mat, l, r, bottom, top, offset) {
    strip(
      mat,
      steps(3).map((v) => {
        const t = span(bottom, top, v);
        return steps(4).map((u) => side(s, span(l(t), r(t), u), t, offset));
      }),
      [s, 0, 0],
    );
  }
  pane(
    black,
    (t) => -1.79 + 0.26 * t,
    (t) => front(t) - 0.043,
    0.018,
    0.932,
    0.012,
  );
  pane(
    glass,
    (t) => -1.73 + 0.26 * t + 0.5 * (t - 0.46) ** 2,
    (t) => -1.151 + 0.047 * t,
    0.103,
    0.856,
    0.018,
  );
  pane(
    glass,
    (t) => -1.047 + 0.05 * t,
    (t) => -0.105 + 0.025 * t,
    0.089,
    0.864,
    0.018,
  );
  pane(
    glass,
    (t) => 0.008 + 0.025 * t,
    (t) => front(t) - 0.096,
    0.087,
    0.864,
    0.018,
  );
  rail(
    black,
    [
      [s * 0.764, 1.09, 0.79],
      [s * 0.912, 1.115, 0.79],
    ],
    0.029,
  );
  orb(black, [s * 0.91, 1.137, 0.79], [0.111, 0.071, 0.069]);
  orb(paint, [s * 0.914, 1.155, 0.802], [0.109, 0.059, 0.069]);
  box('Plate', [s * 0.938, 1.137, 0.863], [0.102, 0.012, 0.01]);
}
strip(
  paint,
  steps(6).map((v) =>
    cols.map((u) => {
      const z = span(back(1), front(1), v);
      return [0.639 * u, roofY(z) + 0.041 * (1 - u ** 4), z];
    }),
  ),
  [0, 1, 0],
);
box(paint, [0, 1.576, -1.685], [1.3, 0.045, 0.136], 0.06);
rail(
  black,
  [
    [0, 1.62, -1.37],
    [0, 1.761, -1.565],
  ],
  0.008,
);
orb(black, [0, 1.614, -1.37], [0.033, 0.026, 0.066]);

function screen(s, t, u, offset = 0) {
  const z = s > 0 ? front(t) : back(t);
  const [x, y] = side(1, z, t);
  return [
    u * x,
    y + (0.041 * t + 0.018 * (1 - t)) * (1 - u ** 4),
    z + s * (offset + 0.048 * (1 - u * u) * Math.sin(t * Math.PI)),
  ];
}
for (const s of [-1, 1]) {
  for (const [mat, lo, hi, w, offset] of [
    [paint, 0, 1, 1, 0],
    [black, 0.022, 0.96, 0.964, 0.009],
    [glass, 0.085, 0.911, 0.914, 0.015],
  ]) {
    strip(
      mat,
      steps(3).map((v) => cols.map((u) => screen(s, span(lo, hi, v), u * w, offset))),
      [0, 0, s],
    );
  }
  rail(
    black,
    steps(6).map((t) => screen(s, 0.115 + 0.054 * t, -0.5 + 0.93 * t, 0.025)),
    0.012,
  );
}
strip(
  paint,
  steps(8).map((t) =>
    cols.map((u) => {
      const z = span(1.04, 1.92, t);
      return [
        u * flank(z, belt(z)),
        belt(z) + (0.018 + 0.024 * Math.sin(t * Math.PI)) * (1 - u ** 4),
        z + 0.097 * t * (1 - u * u),
      ];
    }),
  ),
  [0, 1, 0],
);

// Curved bumpers, chrome grille, optics and tailgate. Project trim onto the
// same cross-section as the skin to keep damage continuous around the nose.
function face(s, x, y, h = 0) {
  const w = flank(1.92 * s, y);
  return [
    x,
    y,
    s * (1.92 + 0.097 * (1 - (x / w) ** 2) * (s > 0 ? 1 : Math.min(1, (belt(-1.92) - y) * 4)) + h),
  ];
}
for (const s of [1, -1]) {
  strip(
    paint,
    steps(8).map((t) =>
      cols.map((u) => {
        const y = span(0.19, belt(1.92 * s) + (s > 0 ? 0.018 : 0) * (1 - u ** 4), t);
        return face(s, u * flank(1.92 * s, y), y);
      }),
    ),
    [0, 0, s],
  );
  function panel(m, rows, h = 0.009) {
    strip(
      m,
      rows.map(([y, l, r]) =>
        steps(Math.abs(rows[0][2] - rows[0][1]) > 0.55 ? 6 : 3).map((t) => face(s, span(l, r, t), y, h)),
      ),
      [0, 0, s],
    );
  }
  if (s > 0) {
    panel(black, [
      [0.205, -0.55, 0.55],
      [0.255, -0.59, 0.59],
      [0.49, -0.509, 0.509],
      [0.609, -0.43, 0.43],
    ]);
    for (let i = 0; i < 7; i++) {
      const y = 0.246 + i * 0.051,
        w = 0.567 - i * 0.023;
      panel(
        i === 0 ? chrome : black,
        [
          [y, -w, w],
          [y + 0.014, -w, w],
        ],
        0.021,
      );
    }
    for (const x of [-0.34, -0.17, 0, 0.17, 0.34]) {
      rail(black, [face(1, x, 0.226, 0.017), face(1, x, 0.602, 0.017)], 0.007);
    }
    panel(black, [
      [0.624, -0.099, 0.099],
      [0.707, -0.47, 0.47],
      [0.779, -0.53, 0.53],
    ]);
    panel(
      chrome,
      [
        [0.62, -0.09, 0.09],
        [0.69, -0.453, 0.453],
        [0.713, -0.47, 0.47],
      ],
      0.016,
    );
  } else {
    panel(chrome, [
      [0.777, -0.47, 0.47],
      [0.824, -0.517, 0.517],
    ]);
    panel(black, [
      [0.224, -0.632, 0.632],
      [0.246, -0.645, 0.645],
    ]);
    for (const x of [-0.51, -0.267, 0.267, 0.51]) orb(black, face(s, x, 0.31, 0.01), [0.014, 0.014, 0.009]);
  }
  for (const k of [-1, 1]) {
    const lens = (m, rows, h) =>
      panel(
        m,
        rows.map(([y, l, r]) => [y, l * k, r * k]),
        h,
      );
    if (s > 0) {
      lens(
        chrome,
        [
          [0.63, 0.558, 0.57],
          [0.689, 0.419, 0.658],
          [0.778, 0.489, 0.704],
          [0.847, 0.666, 0.688],
        ],
        0.014,
      );
      lens(
        'Headlight',
        [
          [0.651, 0.548, 0.579],
          [0.696, 0.445, 0.644],
          [0.768, 0.51, 0.68],
          [0.822, 0.653, 0.669],
        ],
        0.022,
      );
      lens(
        'Amber',
        [
          [0.749, 0.64, 0.679],
          [0.808, 0.659, 0.67],
        ],
        0.026,
      );
      lens(
        black,
        [
          [0.296, 0.62, 0.67],
          [0.51, 0.56, 0.704],
        ],
        0.011,
      );
      orb(chrome, face(s, 0.636 * k, 0.443, 0.021), [0.059, 0.06, 0.027]);
      orb('Headlight', face(s, 0.636 * k, 0.443, 0.044), [0.041, 0.042, 0.017]);
    } else {
      lens(
        'Taillight',
        [
          [0.664, 0.561, 0.66],
          [0.876, 0.558, 0.71],
          [0.973, 0.219, 0.729],
          [1.087, 0.407, 0.697],
        ],
        0.017,
      );
      lens(
        'Plate',
        [
          [0.743, 0.585, 0.667],
          [0.883, 0.59, 0.689],
        ],
        0.022,
      );
      for (const y of [0.93, 0.981, 1.035])
        lens(
          black,
          [
            [y, 0.454, 0.694],
            [y + 0.008, 0.46, 0.69],
          ],
          0.023,
        );
    }
    strip(
      s > 0 ? 'Headlight' : 'Taillight',
      [0, 1].map((t) =>
        steps(5).map((u) => {
          const z = s * (1.92 - u * (s > 0 ? 0.26 : 0.19));
          const y =
            s > 0
              ? span(0.688 + 0.204 * u, 0.84 + 0.058 * u, t)
              : span(0.676 + 0.322 * u, 1.087 + 0.019 * u, t);
          return [k * (flank(z, y) + 0.006), y, z];
        }),
      ),
      [k, 0, 0],
    );
  }
  if (s < 0) {
    // Small raised CALYA badge, viewed from behind.
    const letters = [
      [
        [1, 0],
        [0, 0],
        [0, 1],
        [1, 1],
      ],
      [
        [0, 1],
        [0.5, 0],
        [1, 1],
        [0.8, 0.6],
        [0.2, 0.6],
      ],
      [
        [0, 0],
        [0, 1],
        [1, 1],
      ],
      [
        [0, 0],
        [0.5, 0.5],
        [0.5, 1],
        [0.5, 0.5],
        [1, 0],
      ],
      [
        [0, 1],
        [0.5, 0],
        [1, 1],
        [0.8, 0.6],
        [0.2, 0.6],
      ],
    ];
    letters.forEach((path, i) =>
      rail(
        chrome,
        path.map(([u, v]) => face(-1, -0.3 - 0.042 * i - 0.03 * u, 0.565 - v * 0.04, 0.009)),
        0.0038,
      ),
    );
    rail(
      black,
      [
        [-0.06, 1.142, -1.944],
        [0.012, 1.17, -1.95],
        [0.35, 1.2, -1.947],
      ],
      0.013,
    );
  }
  const cy = s > 0 ? 0.703 : 0.851;
  orb(black, face(s, 0, cy, 0.021), [0.091, 0.061, 0.017]);
  for (const [a, b, dy] of [
    [0.084, 0.054, 0],
    [0.022, 0.05, 0],
    [0.063, 0.019, 0.018],
  ]) {
    add(chrome, new T.TorusGeometry(1, 0.083, 3, 14).scale(a, b, 0.069).translate(0, cy + dy, s * 2.056));
  }
  // Wrap each lamp around the rounded corner to meet the side reflector.
  for (const k of [-1, 1]) {
    const ys = s > 0 ? [0.692, 0.748, 0.833] : [0.693, 0.876, 1.087];
    strip(
      s > 0 ? chrome : 'Taillight',
      ys.map((y) => [
        face(s, k * (s > 0 ? 0.657 : 0.67), y, 0.017),
        [k * (flank(1.92 * s, y) + 0.006), y, 1.92 * s],
      ]),
      [k, 0, s],
    );
  }
  const py = s > 0 ? 0.425 : 0.632;
  box(black, [0, py, s * 2.031], [0.445, 0.14, 0.026]);
  box('Plate', [0, py, s * 2.046], [0.42, 0.116, 0.006]);
  // Registration D 1724 DU drawn as vector strokes; no bitmap texture.
  const glyphs = ['abcedf', 'bc', 'abc', 'abdeg', 'bcfg', 'abcdef', 'bcdef'];
  const segments = [
    [0, 0, 1, 0],
    [1, 0, 1, 1],
    [1, 1, 1, 2],
    [0, 2, 1, 2],
    [0, 1, 0, 2],
    [0, 0, 0, 1],
    [0, 1, 1, 1],
  ];
  glyphs.forEach((letters, i) => {
    const x = (i - 3) * 0.051;
    for (const c of letters) {
      const [a, b, d, e] = segments[c.charCodeAt(0) - 97];
      add(
        black,
        new T.PlaneGeometry(0.007 + 0.03 * (d - a), 0.007 + 0.034 * (e - b))
          .rotateY(s > 0 ? 0 : Math.PI)
          .translate(s * (x + (a + d - 1) * 0.015), py + 0.017 * (2 - b - e), s * 2.051),
      );
    }
  });
}
box(black, [0, 0.207, 0], [1.22, 0.068, 3.79]);

for (const [name, geos] of parts) {
  const material = new T.MeshStandardMaterial({
    name,
    color: colors[name],
    metalness: name === chrome ? 0.7 : 0.18,
    roughness: name === black ? 0.59 : 0.24,
  });
  const mesh = new T.Mesh(mergeVertices(mergeGeometries(geos)), material);
  mesh.name = 'Calya_' + name;
  scene.add(mesh);
}

// One shared mesh and one draw per wheel. Keep wheel colour in vertices.
const wheels = [];
function wheelPart(g, hex) {
  g.deleteAttribute('uv');
  const rgb = new T.Color(hex);
  const c = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
  for (let i = 0; i < c.count; i++) c.setXYZ(i, rgb.r, rgb.g, rgb.b);
  g.setAttribute('color', c);
  wheels.push(g.toNonIndexed());
}
function disc(radius, depth, x, color) {
  wheelPart(
    new T.CylinderGeometry(radius, radius, depth, 20, 1, radius === 0.259)
      .rotateZ(Math.PI / 2)
      .translate(x, 0, 0),
    color,
  );
}
disc(0.29, 0.154, 0, 0x161619);
disc(0.259, 0.178, 0, 0x202124);
wheelPart(new T.RingGeometry(0.18, 0.259, 20).rotateY(Math.PI / 2).translate(0.09, 0, 0), 0x202124);
disc(0.183, 0.18, 0, 0x101116);
disc(0.142, 0.008, 0.092, 0x393939);
disc(0.05, 0.021, 0.095, 0xa7a7a7);
wheelPart(new T.TorusGeometry(0.18, 0.01, 4, 20).rotateY(Math.PI / 2).translate(0.091, 0, 0), 0xb1b3b4);
for (let i = 0; i < 5; i++)
  for (const side of [-1, 1]) {
    wheelPart(
      new T.BoxGeometry(0.014, 0.142, 0.021)
        .rotateX(side * 0.23)
        .translate(0.098, 0.109, side * 0.025)
        .rotateX((i * Math.PI * 2) / 5),
      0x969b9e,
    );
  }
for (let i = 0; i < 4; i++)
  wheelPart(
    new T.BoxGeometry(0.011, 0.012, 0.012).translate(0.108, 0.034, 0).rotateX((i * Math.PI) / 2),
    0x35383a,
  );
const wheel = new T.Mesh(
  mergeVertices(mergeGeometries(wheels)),
  new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.53, metalness: 0.22 }),
);
for (const z of axles)
  for (const s of [-1, 1]) {
    const copy = wheel.clone();
    copy.name = 'Wheel_' + (z > 0 ? 'F' : 'R') + (s > 0 ? 'L' : 'R');
    copy.position.set(0.705 * s, 0.29, z);
    if (s < 0) copy.rotation.y = Math.PI;
    scene.add(copy);
  }

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const binary = await new GLTFExporter().parseAsync(scene, { binary: true });
await writeFile(new URL('../public/models/vehicles/calya.glb', import.meta.url), new Uint8Array(binary));
const meshes = scene.children;
console.log(
  binary.byteLength,
  'bytes,',
  meshes.length,
  'meshes,',
  meshes.reduce((n, m) => n + m.geometry.index.count / 3, 0),
  'triangles',
);
