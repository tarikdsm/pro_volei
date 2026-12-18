import { Float32BufferAttribute, type BufferGeometry } from 'three';
import { ATHLETE_REST_POSE } from '../AthleteSkeleton';
import type { AthleteBodyOptions } from '../AthleteBodyGeometry';
import type { ProfileMesh } from '../ProfileMesh';

/** Forma, inclinação do canto dos olhos, cor da íris e largura da boca por uniforme.
 * Os valores alteram a arte e não mudam o alcance físico das jogadoras. */
const FEATURES = [
  // mandíbula, olhos, inclinação, largura do nariz, boca, matiz da íris
  [0.06, 1.02, 0.14, 0.97, 0.98, 0.16],
  [-0.22, 1.05, 0.02, 0.91, 1.03, 0.73],
  [-0.08, 1.01, 0.19, 0.94, 0.96, 0.1],
  [0.47, 0.99, 0.09, 0.94, 1.02, 1.0],
  [0.68, 1.06, 0.11, 1.23, 1.1, 0.16],
  [-0.46, 0.95, 0.18, 1.11, 1.01, 0.27],
  [0.16, 1.02, 0.22, 1.1, 1.06, 0.21],
  [-0.15, 1.01, 0.05, 1.24, 1.16, 0.06],
  [0.56, 0.96, -0.03, 0.91, 1.05, 0.64],
  [-0.59, 1.0, 0.12, 1.01, 0.91, 0.36],
  [0.34, 1.06, 0.02, 1.05, 1.09, 0.11],
  [-0.21, 0.98, 0.16, 0.92, 1.07, 0.43],
  [0.27, 1.07, 0.2, 0.88, 0.94, 0.87],
] as const;
export function features(number = 0) {
  const [jaw, eyes, tilt, nose, mouth, iris] = FEATURES[number] ?? FEATURES[0];
  return { jaw, eyes, tilt, nose, mouth, iris };
}

// A frente recebe a maior densidade de vértices para esculpir pálpebras e septo.
// Os anéis fecham na nuca. A ponta do nariz faz parte da mesma superfície da face.
const FINE = [
  0,
  0.057,
  0.113,
  0.169,
  0.235,
  0.301,
  0.38,
  0.478,
  0.57,
  0.665,
  0.799,
  0.966,
  1.17,
  1.39,
  1.64,
  1.92,
  2.26,
  2.67,
  Math.PI,
];
const MEDIUM = [0, 0.084, 0.165, 0.26, 0.379, 0.51, 0.67, 0.89, 1.16, 1.52, 1.95, 2.49, Math.PI];
const FAST = [0, 0.103, 0.218, 0.357, 0.52, 0.74, 1.025, 1.43, 1.86, 2.47, Math.PI];

export function sculptFace(mesh: ProfileMesh, number: number, tier: number): void {
  const { jaw, nose, eyes } = features(number);
  const angles = tier === 2 ? FINE : tier === 1 ? MEDIUM : FAST;
  // altura, raios transversal e sagital, centro, profundidade do nariz (milímetros)
  const sections = [
    [-90, 18, 23, 42, 0],
    [-87, 31, 40, 38, 0],
    [-80, 45, 51, 32, 0],
    [-72, 56, 58, 27, 0],
    [-64, 62, 63, 23, 0],
    [-56, 66, 66, 21, 0],
    [-51, 68, 69, 19, 0],
    [-46, 70, 71, 18, 0],
    [-39, 72, 73, 17, 1],
    [-34, 74, 74, 17, 3],
    [-30, 75, 76, 15, 10],
    [-26, 76, 77, 14, 16],
    [-21, 77, 79, 12, 18],
    [-16, 78, 80, 11, 16],
    [-8, 79, 82, 8, 12],
    [0, 80, 83, 7, 8],
    [9, 80, 85, 6, 6],
    [17, 81, 87, 5, 2],
    [27, 82, 89, 4, 0],
    [42, 81, 89, 3, 0],
    [59, 79, 87, 1, 0],
    [79, 71, 78, 0, 0],
    [94, 60, 67, -3, 0],
    [108, 39, 47, -5, 0],
    [115, 14, 18, -7, 0],
  ].filter((_, i) => tier === 2 || ![4, 6, 8, 11, 13, 17, 20, 22].includes(i));
  const sides = (angles.length - 1) * 2;
  mesh.loft(
    'head',
    sections.map(([y, w, d, z]) => [y / 1000, w / 1000, d / 1000, z / 1000]),
    sides,
    {
      shape(p, c, i, s, f) {
        const ai = Math.round((Math.acos(Math.min(1, Math.max(-1, f))) * (sides / 2)) / Math.PI);
        const a = angles[ai] * Math.sign(s);
        const [y, w, d, z, bump] = sections[i];
        const front = Math.cos(a);
        const side = Math.sin(a);
        const low = Math.max(0, Math.min(1, (-y - 18) / 66));
        const x = side * (w * (1 + jaw * 0.205 * low + 0.027 * Math.sin(number * 1.85)));
        const ax = Math.abs(x);
        const bell = (u: number, v: number) => Math.exp(-u * u - v * v);
        const cheek = bell((ax - 43) / 23, (y + 19) / 23);
        const socket = bell((ax - eyes * 31) / 16, (y - 2) / 10);
        const ridge = bell((ax - 31) / 21, (y - 19) / 9);
        const lip = bell(ax / 23, (y + 51) / 6);
        const alar = bell((ax - 11 * nose) / 6, (y + 27) / 5);
        const plane = front > 0 ? front * (1 + 0.17 * (1 - front * front)) : front;
        const profile =
          front > 0
            ? bump * Math.exp(-((x / (9.1 * nose)) ** 2)) +
              4.2 * alar +
              2.2 * cheek +
              1.7 * ridge -
              2.3 * socket +
              1.5 * lip
            : 0;
        p.set(
          x,
          y + (1 - front) * Math.pow(low, 2.0) * 8 - jaw * 4.2 * low,
          z + d * plane + profile,
        ).multiplyScalar(0.001);
        if (front > 0) {
          c.multiplyScalar(0.99 - 0.085 * socket - 0.102 * low * low + 0.034 * cheek);
          c.g *= 1 - 0.08 * cheek;
          c.b *= 1 - 0.055 * cheek;
        }
      },
    },
  );
  for (const sign of [-1, 1]) {
    mesh.loft(
      'head',
      [
        [-0.039, 0.004, 0.007, 0.001, 0xd09782],
        [-0.027, 0.008, 0.013, 0.002, 0xf8d4c0],
        [-0.012, 0.011, 0.015, 0.001, 0xe3b098],
        [0.002, 0.01, 0.016, -0.002, 0xf2cbb3],
        [0.009, 0.006, 0.011, -0.003, 0xfde4cf],
      ],
      tier === 2 ? 10 : 6,
      {
        x: 0.08 * sign,
        shape(p) {
          p.x += p.y * sign * 0.12;
        },
      },
    );
  }
}

/** O sorriso ergue as bochechas e relaxa o queixo. As pálpebras deformam antes dos ossos. */
export function sculptExpression(g: BufferGeometry, first: number, form: AthleteBodyOptions): void {
  const h = form.heightScale ?? 1,
    w = form.buildScale ?? 1;
  const position = g.getAttribute('position');
  const smile = new Float32Array(position.count * 3);
  const blink = new Float32Array(position.count * 3);
  for (let i = first; i < position.count; i++) {
    const x = position.getX(i) / w;
    const y = position.getY(i) / h - ATHLETE_REST_POSE.head[1];
    const z = position.getZ(i) / w;
    if (z < 0.038 || y > 0.049) continue;
    const ax = Math.abs(x);
    const eye = Math.exp(-(((ax - 0.032) / 0.024) ** 2 + (y / 0.016) ** 2));
    const cheek = Math.exp(-(((ax - 0.035) / 0.029) ** 2 + ((y + 0.035) / 0.027) ** 2));
    const chin = Math.exp(-((x / 0.046) ** 2 + ((y + 0.081) / 0.022) ** 2));
    smile[i * 3] = Math.sign(x) * 0.002 * cheek * w;
    smile[i * 3 + 1] = (0.004 * cheek - 0.0035 * chin) * h;
    smile[i * 3 + 2] = 0.0017 * (cheek - chin) * w;
    blink[i * 3 + 1] = -0.3 * y * eye * h;
    blink[i * 3 + 2] = 0.002 * eye * w;
  }
  // Duas passagens só nas normais do rosto suavizam os reflexos entre os anéis.
  const normals = g.getAttribute('normal');
  const count = position.count;
  const edges = g.getIndex()!.array;
  const temp = new Float32Array(count * 3);
  for (let pass = 0; pass < 2; pass++) {
    temp.fill(0);
    for (let j = 0; j < edges.length; j += 3) {
      const a = edges[j];
      if (a < first) continue;
      for (let n = 0; n < 3; n++) {
        const current = edges[j + n],
          after = edges[j + ((n + 1) % 3)];
        for (let k = 0; k < 3; k++) {
          temp[current * 3 + k] += normals.array[after * 3 + k];
          temp[after * 3 + k] += normals.array[current * 3 + k];
        }
      }
    }
    for (let i = first; i < count; i++) {
      const weight = Math.abs(position.getX(i)) < 0.015 ? 31 : 7;
      const x = normals.getX(i) * weight + temp[i * 3];
      const y = normals.getY(i) * weight + temp[i * 3 + 1];
      const z = normals.getZ(i) * weight + temp[i * 3 + 2];
      const norm = Math.hypot(x, y, z) || 1;
      normals.setXYZ(i, x / norm, y / norm, z / norm);
    }
  }
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [
    new Float32BufferAttribute(smile, 3),
    new Float32BufferAttribute(blink, 3),
  ];
}
