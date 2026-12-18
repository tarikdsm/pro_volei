import { Vector3, MathUtils } from 'three';
import type { AthleteBodyOptions, Surfaces } from '../AthleteBodyGeometry';
import type { Anchor, ProfileMesh } from '../ProfileMesh';
import { Locks, type Lock } from './Locks';

const GOLD = 0xffce3c;
const ICE = 0x58eaf0;
const WHITE = 0xfffaf1;
const { smoothstep } = MathUtils;
const tau = Math.PI * 2;
const deg = Math.PI / 180;
const taper: Anchor = ['hairTail', 'hairTip', 0.48];
const tie: Anchor = ['head', 'hairTail', 0.52];

/** Linha do cabelo, costeletas e volume da raiz de acordo com o penteado. */
function crown(locks: Locks, number: number): void {
  const { tier, hair } = locks;
  const rows = (number === 6 ? [7, 11, 20] : [5, 7, 10])[tier];
  const sides = (number === 6 ? [20, 24, 43] : [14, 20, 30])[tier];
  const crop = number === 6 || number === 8;
  const curls = number === 6;
  const fringe = number === 8 || number === 3 || number === 12;
  const swept = number % 2 ? 1 : -1;
  const volume = crop ? 9 : 0;
  const center = crop ? 22 : 24;
  const depth = 113 + volume;
  const w = 94 + volume;
  const h = 107 + volume;
  const groove = number === 9 ? 0.6 : 1;
  const tangent = new Vector3();
  hair.loft(
    'head',
    Array.from({ length: rows }, () => [0, 1, 1]),
    sides,
    {
      shape(p, c, i, s, f) {
        const theta = Math.atan2(s, f);
        const widow = number === 4 || number === 11;
        const rise = smoothstep(f, -0.22, 0.72);
        const line =
          -59 +
          54 * smoothstep(f, -1, -0.1) +
          rise * (number % 4 === 2 ? 48 : 65) -
          s * swept * (fringe ? 11 : 5) * rise -
          (widow ? 6 : 2) * Math.exp(-25 * s * s);
        const lat = Math.asin((line - center) / h);
        const v = i / (rows - 1);
        const phi = lat + (Math.PI * 0.491 - lat) * v;
        const arc = Math.cos(phi),
          top = Math.sin(phi);
        const spread = Math.min(1, (1 - v) * 5);
        const angle = theta + 0.09 * swept * v;
        const texture =
          groove * (1.8 * Math.sin(8 * angle + 2 * v) + 1.2 * Math.cos(15 * angle - 4 * v));
        const coils =
          Math.sin(angle * 13 + v * 6) * Math.cos(v * 44) +
          0.62 * Math.cos(angle * 10 - v * 12) * Math.sin(v * 37);
        const lift = spread * texture * Math.sin(v * 2.1);
        const raised = smoothstep(center + h * top, 47, 88);
        const puff = curls ? raised * (14 + 3.5 * coils) - 4 * (1 - raised) : 0;
        p.set(
          (w + lift + puff) * arc * Math.sin(angle) + swept * top * top * (fringe ? 11 : 4),
          center + top * (h + lift + puff * 0.96),
          -9 + (depth + lift + puff) * arc * Math.cos(angle),
        );
        if (f < 0) p.z -= 8 * (1 - v) * -f;
        if (number === 8) {
          p.x -= 15 * top * top;
          p.y += 11 * top ** 2 * Math.max(0, f);
        }
        p.multiplyScalar(0.001);
        c.multiplyScalar(
          (0.94 + 0.055 * texture + (curls ? 0.26 * coils : 0)) *
            (i === 0 ? 0.58 : i === 1 ? 0.87 : 1),
        );
        // A risca corre por cima do crânio até a nuca.
        tangent.set(-0.26 * s, Math.cos(angle) * arc, -top).normalize();
        locks.strand(tangent, Math.atan2(p.x, p.y + 0.015) * 61 + 7 * Math.sin(p.z * 18) * swept);
      },
    },
  );
}

function flyaways(locks: Locks, number: number): void {
  const sides = locks.tier === 2 ? 6 : 4;
  for (const sign of [-1, 1]) {
    locks.sweep(
      [
        [62 * sign, 68, 37, 5, 2],
        [78 * sign, 47, 36, 10, 5],
        [83 * sign, 30, 34, 9, 4],
        [84 * sign, 16, 26, 6, 3],
        [83 * sign, -7, 24, 0.6, 0.8],
      ],
      sides,
      [sign, 0, 0.35],
      0.83,
    );
    if (locks.tier === 2 && [1, 3, 5, 7, 9, 11, 12].includes(number)) {
      // Uma mecha solta reage visualmente à curva da têmpora.
      const d = sign === (number % 3 ? 1 : -1) ? 17 : 0;
      locks.sweep(
        [
          [51 * sign, 66, 44, 1],
          [70 * sign, 51, 53, 2.7],
          [82 * sign, 31, 49, 2.2],
          [87 * sign, 18, 45, 1.5],
          [84 * sign, 1 - d * 0.5, 47, 1.25],
          [81 * sign, -9 - d, 53, 0.15],
        ],
        4,
        [sign, 0, 0.38],
        1.2,
      );
    }
  }
}

// Uma franja de cada lado converge para a amarração nas costas.
function sweptBangs(locks: Locks, number: number): void {
  const sign = number % 2 ? 1 : -1;
  if ([4, 5, 7, 8, 9, 11].includes(number)) return;
  const long = number === 12;
  const n = long ? 3 : number === 3 ? 1 : 2;
  const count = locks.tier === 2 ? n : 1;
  const sides = locks.tier === 2 ? 6 : 4;
  for (let i = 0; i < count; i++) {
    const path: Lock[] = [];
    const spans = locks.tier === 2 ? 11 : 7;
    for (let j = 0; j <= spans; j++) {
      const u = j / spans;
      const t = ((number === 3 ? -0.73 : -0.86) + u * 2.28) * sign;
      const wave = Math.sin(Math.PI * u);
      const radius = wave * (12 + 9 * (1 - u)) + 0.25;
      const h = long ? 1.08 : 0.9;
      const phi =
        (number === 3 ? 0.61 : 0.51) +
        0.113 * i +
        0.186 * Math.sin(u * 3.67) -
        h * (0.42 * u + 0.17 * u * u);
      const volume = wave * 3.2 - 12 * (1 - wave) ** 1.7 + (long ? Math.max(0, 3 - 4 * u) : 0);
      path.push([
        Math.sin(t) * Math.cos(phi) * (93 + volume),
        24 + Math.sin(phi) * (106 + volume),
        -11 + Math.cos(t) * Math.cos(phi) * (111 + volume),
        radius,
        radius * 0.49,
      ]);
    }
    locks.sweep(path, sides, [-0.48 * sign, 0.59, 0.93], 1.06 - i * 0.09);
  }
}

function headband(gear: ProfileMesh, tier: number, number: number): void {
  const tint = number === 2 ? ICE : number === 6 ? GOLD : WHITE;
  const extra = number === 6 ? 6 : 0;
  gear.loft(
    'head',
    [
      [26, 97 + extra, 113 + extra, -8, 0x9b7054],
      [29, 100 + extra, 115 + extra, -8, tint],
      [46, 99 + extra, 113 + extra, -8, tint],
      [49, 97 + extra, 113 + extra, -8, WHITE],
    ],
    tier === 2 ? 30 : 18,
    {
      shape(p, _c, _i, s, f) {
        p.y += 9 * f - 6 * s;
        p.z -= f > 0 ? extra * 0.05 * f : 10 * -f;
        p.multiplyScalar(0.001);
      },
    },
  );
}

// Os coques são construídos ao redor de uma volta inclinada, com torção das mechas.
function bun(locks: Locks, gear: ProfileMesh, number: number): void {
  const double = number === 10;
  for (const side of double ? [-1, 1] : [0]) {
    const x = side * 58,
      y = double ? 91 : 107,
      z = double ? -67 : -81,
      r = double ? 36 : 54;
    const rows = locks.tier === 2 ? 7 : 5;
    const sides = locks.tier === 2 ? 14 : 9;
    locks.hair.loft(
      'head',
      Array.from({ length: rows }, () => [0, 1, 1]),
      sides,
      {
        shape(p, c, i, s, f) {
          const a = Math.atan2(s, f),
            phi = (i / (rows - 1) - 0.5) * Math.PI * 0.92;
          const wave = Math.sin(a * 5 - phi * 4);
          const k = (r + wave * 3) * Math.cos(phi);
          p.set(
            x + k * s,
            y + (r + 3) * Math.sin(phi),
            z + k * f - 3 * Math.sin(phi),
          ).multiplyScalar(0.001);
          c.multiplyScalar(0.88 + 0.2 * wave);
          locks.strand(new Vector3(f, 0.33, -s).normalize(), phi * r + wave * 1.3);
        },
      },
    );
    if (number !== 0) {
      gear.oval(
        'head',
        [x * 0.001, (y - r * 0.78) * 0.001, z * 0.001],
        [r * 0.00086, 0.009, r * 0.00083],
        double ? GOLD : ICE,
        8,
      );
      if (locks.tier === 2) {
        const loop: Lock[] = [];
        for (let i = 0; i <= 11; i++) {
          const a = (tau * i) / 11;
          loop.push([x + Math.sin(a) * r, y + Math.sin(a * 2) * 12, z + Math.cos(a) * r, 6.5]);
        }
        locks.sweep(loop, 5, [0, 1, 0], 1.16);
      }
    }
  }
}

function tail(locks: Locks, gear: ProfileMesh, number: number, long: boolean): void {
  const sign = number === 3 || number === 7 ? -1 : 1;
  const w = long ? 1.5 : 1;
  const length = number === 3 ? 0.86 : long ? 1.08 : 1;
  const offset = number === 11 ? 16 : number === 3 ? 22 : 0;
  const points: Lock[] = [
    [0, 59 + offset, -92, 25, 22, 'head'],
    [0, 61 + offset, -127, 37, 31, tie],
    [0, 39 + offset, -162, 39, 35, 'hairTail'],
    [1, -13, -181, 42, 36, 'hairTail'],
    [7, -65, -181, 43, 34, 'hairTail'],
    [6, -131, -172, 39, 26, 'hairTail'],
    [3, -203, -158, 33, 25, 'hairTail'],
    [-8, -248, -168, 20, 20, 'hairTail'],
    [-18, -278, -188, 4, 4, 'hairTail'],
  ];
  if (long) {
    points[0] = [0, 25, -86, 46, 29, 'head'];
    points[1] = [0, 31, -128, 57, 37, tie];
  } else
    gear.oval(
      'head',
      [0, (57 + offset) * 0.001, -0.119],
      [0.042, 0.039, 0.017],
      number === 3 ? ICE : GOLD,
      9,
    );
  const count = locks.tier === 2 ? 5 : locks.tier === 1 ? 2 : 0;
  for (let i = 0; i <= count; i++) {
    const k = i === 0 ? 0 : Math.cos((tau * i) / count);
    const b = i === 0 ? 0 : Math.sin((tau * i) / count);
    const path: Lock[] = points.map(([x, y, z, r, d, anchor], j) => {
      const t = j / (points.length - 1);
      const motion = long ? (number === 7 ? 2 : 0.55) : 1;
      const fork = Math.sin(t * 6 + i * 0.68) * t * t * 18 * motion;
      const [a, front] = [
        x * sign + (r * 0.85 + 23 * t) * k + fork,
        z - ((d ?? r) * 0.8 + 10 * t) * b,
      ];
      return [
        a * (long && i !== 0 ? 1.48 : 1),
        y * length + 6 * k * t,
        front,
        r * (i === 0 ? w : 0.36),
        (d ?? r) * (i === 0 ? 1 : 0.32),
        y < -185 ? 'hairTip' : y < -65 ? taper : anchor,
      ];
    });
    locks.sweep(
      path,
      i === 0 ? (locks.tier === 2 ? 14 : 9) : locks.tier === 2 ? 6 : 4,
      [0, 1, 0],
      i === 0 ? 0.91 : 1.09,
    );
  }
}

function braid(locks: Locks, gear: ProfileMesh, number: number): void {
  const pair = number === 9;
  const r = pair ? 12 : 17;
  for (const sign of pair ? [1, -1] : [0]) {
    const n = locks.tier === 2 ? 18 : 10;
    for (let k = 0; k < 3; k++) {
      const plait: Lock[] = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const a = i * (locks.tier === 2 ? 82 : 119) * deg + (k * tau) / 3;
        const shift = (1 - t * 0.73) * r;
        plait.push([
          sign * (46 + 22 * t) + Math.sin(t * 7) * 15 + Math.cos(a) * shift,
          2 - 321 * t,
          -103 - 83 * Math.sin(Math.min(1, t * 2) * 1.47) + Math.sin(a) * shift,
          i === n ? 2 : shift * 0.96,
          shift * 0.95,
          t < 0.04 ? 'head' : t < 0.16 ? tie : t < 0.42 ? 'hairTail' : t < 0.65 ? taper : 'hairTip',
        ]);
      }
      locks.sweep(plait, locks.tier === 2 ? 6 : 4, [0, 0, 1], 0.94 + 0.09 * k);
    }
    if (locks.tier === 2) {
      gear.oval(
        'hairTip',
        [(sign * 66 + 3) * 0.001, -0.157, -0.014],
        [0.017, 0.012, 0.018],
        GOLD,
        6,
      );
    }
  }
}

export function sculptHair(
  { shoes, hair }: Surfaces,
  { hairstyle, number = 0 }: AthleteBodyOptions,
  tier: number,
) {
  const locks = new Locks(hair, tier);
  crown(locks, number);
  if (tier > 0) flyaways(locks, number);
  if (number % 4 === 2) headband(shoes, tier, number);
  if (number % 4 !== 2 && tier > 0) sweptBangs(locks, number);
  if (hairstyle === 'bun') bun(locks, shoes, number);
  else if (hairstyle === 'braid') braid(locks, shoes, number);
  else if (hairstyle !== 'short') tail(locks, shoes, number, hairstyle === 'long');
  return locks.build();
}
