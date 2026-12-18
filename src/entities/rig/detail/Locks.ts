import { Float32BufferAttribute, Vector3 } from 'three';
import type { ProfileMesh, Anchor } from '../ProfileMesh';

/** Linha central e meia espessura, em milímetros no referencial da cabeça. */
export type Lock = [
  x: number,
  y: number,
  z: number,
  radius: number,
  depth?: number,
  anchor?: Anchor,
];

/** Mechas com a seção perpendicular ao movimento, inclusive nas voltas da trança.
 * Os quatro atributos descrevem a tangente e a posição transversal dos fios. */
export class Locks {
  private readonly fibers: number[] = [];
  constructor(
    readonly hair: ProfileMesh,
    readonly tier: number,
  ) {}

  strand(normal: Vector3, across: number): void {
    this.fibers.push(normal.x, normal.y, normal.z, across);
  }

  sweep(
    path: Lock[],
    sides: number,
    depthDirection: [number, number, number] = [0, 0, 1],
    tint = 1,
  ): void {
    const ns: Vector3[] = [],
      bs: Vector3[] = [],
      ts: Vector3[] = [];
    const normal = new Vector3(...depthDirection);
    const center = path.map(([x, y, z]) => new Vector3(x, y, z));
    for (let i = 0; i < path.length; i++) {
      const t = new Vector3()
        .subVectors(center[Math.min(i + 1, path.length - 1)], center[Math.max(0, i - 1)])
        .normalize();
      if (Math.abs(t.dot(normal)) > 0.998) normal.set(1, 0, 0);
      if (Math.abs(t.dot(normal)) > 0.998) normal.set(0, 1, 0);
      const b = t.clone().cross(normal).normalize();
      ns.push(normal.crossVectors(b, t).clone());
      ts.push(t);
      bs.push(b);
    }
    const count = this.hair.count;
    this.hair.loft(
      'head',
      path.map((p) => [0, 1, 1, 0, 0xffffff, p[5] ?? 'head']),
      sides,
      {
        shape: (p, c, i, s, f) => {
          const w = path[i][3];
          p.copy(center[i])
            .addScaledVector(bs[i], w * s)
            .addScaledVector(ns[i], (path[i][4] ?? w) * f)
            .multiplyScalar(0.001);
          c.multiplyScalar(
            tint * (0.93 + 0.1 * f - 0.15 * s * s) * (i === path.length - 1 ? 0.78 : 1),
          );
          this.strand(ts[i], count * 0.622 + w * (s + 0.25 * f));
        },
      },
    );
  }

  build() {
    const geometry = this.hair.buildGeometry();
    geometry.setAttribute('fiber', new Float32BufferAttribute(this.fibers, 4));
    return geometry;
  }
}
