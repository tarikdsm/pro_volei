// Malha própria em metros, no espaço de repouso da atleta. Silhueta, tecido, tênis, rosto
// e penteado são seções contínuas. As cinco regiões mantêm as cores e sombras independentes.
import { Float32BufferAttribute, type BufferGeometry } from 'three';
import { ATHLETE_REST_POSE, type AthleteJointName } from './AthleteSkeleton';
import { ProfileMesh } from './ProfileMesh';

export type BodyRegion = 'skin' | 'jersey' | 'shorts' | 'shoes' | 'hair';
export interface AthleteBodyPart {
  readonly region: BodyRegion;
  readonly geometry: BufferGeometry;
}
export type AthleteHairstyle = 'short' | 'long' | 'ponytail' | 'bun' | 'braid';
export interface AthleteBodyOptions {
  readonly hairstyle: AthleteHairstyle;
  readonly number?: number;
  readonly heightScale?: number;
  readonly buildScale?: number;
}

export type Surfaces = Record<BodyRegion, ProfileMesh>;
const INK = 0x11182b;
const RIM = 0xdcefff;
const ACCENT = 0xfce555;
const WHITE = 0xffffff;

function torso({ skin, jersey }: Surfaces): void {
  // A gola e o recorte lateral acompanham o tórax. A barra fica presa ao quadril.
  jersey.loft(
    'chest',
    [
      [-0.298, 0.159, 0.099, 0, 0xb2b8d1, 'hips'],
      [-0.263, 0.157, 0.104, 0, 0xf4f8ff, ['hips', 'spine', 0.33]],
      [-0.228, 0.151, 0.1, -0.002, 0xd0d9fc, ['hips', 'spine', 0.56]],
      [-0.173, 0.143, 0.096, 0, WHITE, 'spine'],
      [-0.107, 0.156, 0.104, 0, 0xe2ebff, ['spine', 'chest', 0.6]],
      [-0.056, 0.174, 0.112, 0.005, WHITE],
      [0.011, 0.182, 0.119, 0.009],
      [0.079, 0.202, 0.109, 0.004],
      [0.134, 0.216, 0.092, 0],
      [0.157, 0.137, 0.082],
      [0.168, 0.078, 0.073],
      [0.174, 0.045, 0.052],
    ],
    16,
    {
      shape(p, c, i, s, f) {
        if (i > 7) p.y -= Math.max(0, 0.026 - 0.008 * (i - 8)) * Math.abs(s);
        if (i >= 8) p.y -= 0.041 * Math.max(0, f) ** 2;
        if (Math.abs(s) > 0.94 && i < 8) c.multiplyScalar(0.44);
        if (i > 5 && Math.abs(s) > 0.65 && Math.abs(s) < 0.93) c.multiplyScalar(1.34);
        if (i < 3) p.y += f * 0.007;
      },
    },
  );
  skin.loft(
    'neck',
    [
      [-0.047, 0.079, 0.066, -0.006, 0xc9ad9c, 'chest'],
      [0.017, 0.052, 0.054, -0.001, 0xe1c2b0],
      [0.065, 0.049, 0.052, 0, 0xf3e5d9, ['neck', 'head', 0.28]],
      [0.103, 0.057, 0.059, 0.005, 0xe6c8b8, 'head'],
    ],
    10,
  );
}

function uniformShorts(shorts: ProfileMesh): void {
  const belt = shorts.loft(
    'hips',
    [
      [-0.042, 0.201, 0.123, -0.009],
      [-0.006, 0.193, 0.121, -0.006],
      [0.027, 0.184, 0.112, -0.004],
      [0.055, 0.162, 0.107, 0, 0x9fa5c6],
      [0.067, 0.16, 0.104],
    ],
    16,
    { cap: 'top' },
  );
  const cuff = (leg: 'thighL' | 'thighR', sign: number) =>
    shorts.loft(
      leg,
      [
        [-0.17, 0.087, 0.094, 0.005, 0xadb3c9],
        [-0.152, 0.092, 0.1, 0.005],
        [-0.104, 0.097, 0.107, 0.001, WHITE, [leg, 'hips', 0.14]],
        [-0.063, 0.098, 0.109, -0.005, WHITE, [leg, 'hips', 0.38]],
      ],
      12,
      {
        cap: 'bottom',
        shape(p, c, i, s) {
          if (s * sign > 0.94) c.multiplyScalar(1.45);
          if (i === 3) p.y -= 0.017 * Math.max(0, -s * sign);
        },
      },
    ).last;
  shorts.joinShorts(belt.first, cuff('thighL', 1), cuff('thighR', -1));
}

function arms({ skin, jersey, shoes }: Surfaces, side: 'R' | 'L'): void {
  const sign = side === 'L' ? 1 : -1;
  const arm = `upperArm${side}` as const;
  const lower = `forearm${side}` as const;
  const hand = `hand${side}` as const;
  // Unir a manga no próprio ombro evita uma fenda ao levar a mão acima da cabeça.
  jersey.loft(
    arm,
    [
      [-0.141, 0.057, 0.057, 0, 0xc8d7ff],
      [-0.09, 0.061, 0.063],
      [-0.025, 0.064, 0.07, 0, WHITE, [arm, 'chest', 0.08]],
      [0.015, 0.064, 0.071, 0, WHITE, [arm, 'chest', 0.26]],
      [0.041, 0.053, 0.056, 0, WHITE, [arm, 'chest', 0.4]],
      [0.053, 0.024, 0.03, 0, WHITE, [arm, 'chest', 0.5]],
    ],
    10,
    {
      shape(p, _c, i) {
        if (i >= 2) p.x -= sign * 0.015 * (i - 1);
      },
    },
  );
  shoes.loft(
    arm,
    [
      [-0.148, 0.057, 0.058, 0, RIM],
      [-0.133, 0.059, 0.059, 0, WHITE],
    ],
    10,
  );
  skin.loft(
    arm,
    [
      [-0.558, 0.027, 0.025, 0, 0xe6bfaa, hand],
      [-0.533, 0.028, 0.027, 0, WHITE, [lower, hand, 0.25]],
      [-0.449, 0.033, 0.034, 0, WHITE, lower],
      [-0.36, 0.046, 0.044, 0.001, WHITE, lower],
      [-0.32, 0.043, 0.042, 0, WHITE, [lower, arm, 0.12]],
      [-0.285, 0.038, 0.043, -0.004, 0xe9d4c4, [lower, arm, 0.5]],
      [-0.25, 0.041, 0.044, 0, WHITE, [arm, lower, 0.12]],
      [-0.192, 0.053, 0.054, 0],
      [-0.089, 0.052, 0.053, 0, 0xcab09c],
    ],
    10,
  );
  shoes.loft(
    lower,
    [
      [-0.236, 0.033, 0.032, 0, RIM],
      [-0.205, 0.036, 0.034],
    ],
    8,
  );
  skin.loft(
    hand,
    [
      [-0.108, 0.035, 0.016, 0.01, 0xead1bc],
      [-0.078, 0.043, 0.021, 0.005],
      [-0.035, 0.036, 0.024],
      [0.014, 0.025, 0.023],
    ],
    8,
  );
  const fingers = `fingers${side}` as const;
  const lengths = [0.058, 0.072, 0.078, 0.072];
  for (const [index, length] of lengths.entries()) {
    const spread = (index - 1.5) * sign;
    skin.loft(
      hand,
      [
        [-0.1 - length, 0.0064, 0.007, 0.022, 0xf1dbcb, fingers],
        [-0.123, 0.009, 0.011, 0.014, WHITE, [hand, fingers, 0.92]],
        [-0.084, 0.011, 0.014, 0.007],
      ],
      5,
      {
        x: spread * 0.019,
        shape(p, _c, i) {
          p.x += spread * (2 - i) * 0.003;
        },
      },
    );
  }
  skin.loft(
    hand,
    [
      [-0.104, 0.008, 0.008, 0.037],
      [-0.071, 0.014, 0.014, 0.022],
      [-0.039, 0.015, 0.014, 0.003],
    ],
    6,
    {
      shape(p, _c, i) {
        p.x = p.x - sign * (0.065 - i * 0.019);
      },
    },
  );
}

function legs({ skin, shoes }: Surfaces, side: 'R' | 'L'): void {
  const thigh = `thigh${side}` as const;
  const shin = `shin${side}` as const;
  const foot = `foot${side}` as const;
  skin.loft(
    thigh,
    [
      [-0.81, 0.036, 0.038, -0.002, 0xd3bba8, shin],
      [-0.705, 0.042, 0.044, -0.01, WHITE, shin],
      [-0.61, 0.058, 0.06, -0.021, WHITE, shin],
      [-0.55, 0.061, 0.063, -0.017, WHITE, shin],
      [-0.442, 0.047, 0.053, 0, 0xd0b29f, shin],
      [-0.403, 0.055, 0.056, 0, 0xc1a897, [shin, thigh, 0.55]],
      [-0.322, 0.063, 0.067, 0.004],
      [-0.24, 0.075, 0.083, 0.007],
      [-0.127, 0.088, 0.094, 0.006, 0xe0cbbb],
    ],
    10,
  );
  // Joelheira com espuma frontal e bordas de malha; meias caneladas e solado em camadas.
  shoes.loft(
    shin,
    [
      [-0.101, 0.061, 0.067, -0.012, INK],
      [-0.075, 0.066, 0.076, -0.003, 0x25344a],
      [-0.011, 0.069, 0.081, 0.008, 0x131e36, [shin, thigh, 0.43]],
      [0.054, 0.068, 0.069, 0.007, 0x263952, [shin, thigh, 0.88]],
      [0.082, 0.064, 0.068, 0.006, INK, thigh],
    ],
    10,
  );
  shoes.loft(
    shin,
    [
      [-0.465, 0.046, 0.05, 0, RIM],
      [-0.396, 0.045, 0.048, -0.001],
      [-0.305, 0.052, 0.056, -0.01],
      [-0.283, 0.052, 0.057, -0.01, 0xaec1d9],
      [-0.276, 0.053, 0.058, -0.01],
    ],
    8,
  );
  shoes.loft(
    foot,
    [
      [-0.07, 0.057, 0.124, 0.025, INK],
      [-0.056, 0.064, 0.135, 0.025, 0x324269],
      [-0.048, 0.065, 0.135, 0.025, WHITE],
      [-0.032, 0.064, 0.131, 0.024, RIM],
      [-0.012, 0.06, 0.12, 0.015, WHITE],
      [0.007, 0.056, 0.084, -0.014, ACCENT],
      [0.031, 0.052, 0.061, -0.039, WHITE],
      [0.044, 0.045, 0.05, -0.04, INK],
    ],
    10,
    {
      shape(p, c, i, s, f) {
        if (i >= 3 && i <= 5 && Math.abs(s) > 0.9) c.setHex(0x2a5793);
        if (f > 0.8 && i < 3) p.y += 0.009;
      },
    },
  );
}

function head({ skin, hair, shoes }: Surfaces, style: AthleteHairstyle, number: number): void {
  const width = Math.sin(number * 2.4);
  const angle = Math.sin(number * 1.71);
  const spacing = 0.032 + angle * 0.0018;
  // O perfil varia entre queixo, maçãs do rosto, testa e crânio.
  skin.loft(
    'head',
    [
      [-0.091 + 0.004 * angle, 0.033 + width * 0.005, 0.037, 0.043, 0xe8c3b3],
      [-0.07, 0.061 + width * 0.005, 0.062, 0.029, 0xf7decd],
      [-0.031, 0.081 + angle * 0.003, 0.083, 0.014, 0xffeddf],
      [0.004, 0.086, 0.092, 0.006],
      [0.036, 0.086, 0.092, 0.002],
      [0.085, 0.07, 0.084, -0.004],
      [0.113, 0.045, 0.051, -0.007],
    ],
    16,
  );
  for (const sign of [-1, 1]) {
    skin.oval('head', [0.085 * sign, -0.012, 0.003], [0.011, 0.025, 0.016], 0xf1c0ac, 6);
    shoes.oval('head', [spacing * sign, 0.005, 0.093], [0.016, 0.0075, 0.004], 0xc8bac0, 8);
    shoes.oval(
      'head',
      [spacing * sign, 0.0058, 0.096],
      [0.0076, 0.0078, 0.0035],
      number % 3 === 0 ? 0x34231e : 0x17192b,
      8,
    );
    shoes.oval('head', [spacing * sign - 0.002, 0.0085, 0.099], [0.002, 0.002, 0.0015], WHITE, 5);
    shoes.loft(
      'head',
      [
        [0.018, 0.019, 0.003, 0.091, 0x2c1c23],
        [0.022, 0.017, 0.004, 0.091, 0x38292d],
      ],
      6,
      {
        x: spacing * sign,
        shape(p) {
          p.y += sign * p.x * (0.06 + 0.09 * width) - Math.abs(p.x) * 0.14;
          p.z -= sign * p.x * 0.34;
        },
      },
    );
  }
  skin.loft(
    'head',
    [
      [-0.027, 0.011 + 0.002 * width, 0.008, 0.097, 0xcf9683],
      [-0.018, 0.009, 0.009, 0.099],
      [0.008, 0.006, 0.004, 0.096],
    ],
    6,
  );
  shoes.oval('head', [0, -0.047, 0.095], [0.0225, 0.004, 0.004], 0x852f3a, 12);
  shoes.oval('head', [0, -0.046, 0.089], [0.0178, 0.002, 0.001], 0xfff7eb, 12);
  hair.loft(
    'head',
    [
      [-0.067, 0.075, 0.083, -0.02, 0x99817a],
      [-0.035, 0.09, 0.098, -0.016, 0xb9a69a],
      [0.018, 0.1, 0.115, -0.014],
      [0.078, 0.094, 0.111, -0.009],
      [0.116, 0.064, 0.077, -0.014],
      [0.129, 0.031, 0.039, -0.017],
    ],
    16,
    {
      shape(p, c, i, s, f) {
        // Levanta a linha da testa. Mechas convergem para a amarração traseira.
        if (i < 4 && f > 0) {
          p.y += Math.pow(f, 0.58) * [0.126, 0.104, 0.064, 0.02][i] + s * 0.011;
          p.z += f * 0.014;
        }
        if (Math.abs(s) > 0.32 && Math.abs(s) < 0.65) c.multiplyScalar(0.68);
        if (style === 'short' && i > 2) {
          p.x += 0.007 * (i - 2);
          p.y += Math.sin(17 * s + 2 * i) * 0.004;
        }
      },
    },
  );
  if (style === 'short') return;
  if (style === 'bun') {
    hair.oval('head', [0, 0.124, -0.074], [0.062, 0.062, 0.063], WHITE, 10);
    return;
  }
  shoes.oval('head', [0, 0.053, -0.111], [0.046, 0.032, 0.031], ACCENT, 8);
  const long = style === 'long';
  const braid = style === 'braid';
  hair.loft(
    'hairTail',
    [
      [-0.348, 0.013, 0.014, -0.104, 0xa59586],
      [-0.29, 0.032, 0.031, -0.081, 0xe0d3c8],
      [-0.211, 0.042, 0.041, -0.084],
      [-0.147, 0.05, 0.051, -0.093],
      [-0.073, 0.045, 0.052, -0.09],
      [-0.019, 0.049, 0.058, -0.076],
      [0.027, 0.042, 0.046, -0.049],
      [0.049, 0.023, 0.029, -0.037],
    ],
    10,
    {
      shape(p, c, i, s) {
        if (long) {
          p.x *= 2.15;
          p.y *= 1.12;
          p.z += 0.038;
        }
        if (braid) {
          p.x = p.x * 0.65 + (i % 2 ? 0.013 : -0.013);
          p.z = p.z * 0.72;
        } else if (!long) {
          p.y *= 0.84;
          p.x += p.y * 0.12;
        }
        if (Math.abs(s) > 0.65) c.multiplyScalar(0.72);
      },
    },
  );
}

/** Duas expressões esculpidas no repouso, antes da deformação pelos ossos.
 * Os olhos e a boca compartilham o material dos detalhes brancos do uniforme. */
function expressions(g: BufferGeometry, first: number, height: number, width: number): void {
  const positions = g.getAttribute('position');
  const colors = g.getAttribute('color');
  const smile = new Float32Array(positions.count * 3);
  const blink = new Float32Array(positions.count * 3);
  for (let i = first; i < positions.count; i++) {
    const x = positions.getX(i) / width;
    const y = positions.getY(i) / height - ATHLETE_REST_POSE.head[1];
    const z = positions.getZ(i) / width;
    if (z < 0.07 || y > 0.032) continue;
    if (y < -0.03) {
      const tooth = colors.getX(i) > 0.7;
      const curve = (x / 0.023) ** 2;
      smile[i * 3] = x * 0.26 * width;
      smile[i * 3 + 1] = height * (0.012 * curve + (y + 0.047) * (tooth ? 1.4 : 1.25));
      smile[i * 3 + 2] = width * ((tooth ? 0.012 : 0.001) - 0.004 * curve);
    } else if (y < 0.014) {
      blink[i * 3 + 1] = height * (0.005 - y) * 0.93;
      blink[i * 3 + 2] = -0.001 * width;
      smile[i * 3 + 1] = height * (0.005 - y) * 0.23;
    } else smile[i * 3 + 1] = 0.004 * height;
  }
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [
    new Float32BufferAttribute(smile, 3),
    new Float32BufferAttribute(blink, 3),
  ];
}

export function makeSurfaces(
  boneIndex: Readonly<Record<AthleteJointName, number>>,
  options: AthleteBodyOptions,
): Surfaces {
  const mesh = () => new ProfileMesh(boneIndex, options.heightScale ?? 1, options.buildScale ?? 1);
  const surfaces: Surfaces = {
    skin: mesh(),
    jersey: mesh(),
    shorts: mesh(),
    shoes: mesh(),
    hair: mesh(),
  };
  torso(surfaces);
  uniformShorts(surfaces.shorts);
  for (const side of ['L', 'R'] as const) {
    arms(surfaces, side);
    legs(surfaces, side);
  }
  return surfaces;
}

export function buildAthleteBodyParts(
  boneIndex: Readonly<Record<AthleteJointName, number>>,
  options: AthleteBodyOptions,
): readonly AthleteBodyPart[] {
  const surfaces = makeSurfaces(boneIndex, options);
  const number = options.number ?? 0;
  // A faixa acompanha a cabeça. Não recebe a deformação das sobrancelhas.
  if (number % 4 === 2) {
    surfaces.shoes.loft(
      'head',
      [
        [0.032, 0.101, 0.117, -0.01, 0xddba40],
        [0.038, 0.102, 0.118, -0.01, ACCENT],
        [0.055, 0.101, 0.118, -0.01, ACCENT],
        [0.058, 0.1, 0.117, -0.01, WHITE],
      ],
      18,
      {
        shape(p, _c, _i, s, f) {
          p.y += f * 0.004 - s * 0.005;
        },
      },
    );
  }
  const face = surfaces.shoes.count;
  head(surfaces, options.hairstyle, number);
  return (Object.keys(surfaces) as BodyRegion[]).map((region) => {
    const geometry = surfaces[region].buildGeometry();
    if (region === 'shoes')
      expressions(geometry, face, options.heightScale ?? 1, options.buildScale ?? 1);
    return { region, geometry };
  });
}
