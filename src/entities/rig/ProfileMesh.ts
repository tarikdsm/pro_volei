import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Uint16BufferAttribute,
  Vector3,
} from 'three';
import { ATHLETE_REST_POSE, type AthleteJointName } from './AthleteSkeleton';

export type Anchor = AthleteJointName | [AthleteJointName, AthleteJointName, number];

/** Seção elíptica local em metros, de baixo para cima. Peso = participação do segundo osso. */
type Ring = [
  height: number,
  width: number,
  depth: number,
  forward?: number,
  tint?: number,
  anchor?: Anchor,
];

interface ProfileOptions {
  cap?: 'top' | 'bottom';
  x?: number;
  y?: number;
  z?: number;
  shape?: (point: Vector3, color: Color, ring: number, side: number, front: number) => void;
}

/**
 * Costura seções de uma mesma superfície. Cotovelos e joelhos compartilham anéis com pesos
 * graduais, inclusive quando a atleta flexiona a junta. Os detalhes usam a mesma chamada de
 * desenho da sua região. O gerador só roda na criação da equipe.
 */
export class ProfileMesh {
  private readonly positions: number[] = [];
  private readonly color: number[] = [];
  private readonly indices: number[] = [];
  private readonly joints: number[] = [];
  private readonly weights: number[] = [];
  private readonly point = new Vector3();
  private readonly tint = new Color();

  constructor(
    private readonly bones: Readonly<Record<AthleteJointName, number>>,
    private readonly height: number,
    private readonly build: number,
  ) {}

  get count(): number {
    return this.positions.length / 3;
  }

  loft(bone: AthleteJointName, rings: Ring[], sides = 12, options: ProfileOptions = {}) {
    const [x, y, z] = ATHLETE_REST_POSE[bone];
    const first = this.positions.length / 3;
    const { point, tint } = this;
    for (const [
      row,
      [dy, width, depth, forward = 0, color = 0xffffff, anchor = bone],
    ] of rings.entries()) {
      const [a, b, weight] = typeof anchor === 'string' ? ([anchor, anchor, 0] as const) : anchor;
      for (let i = 0; i < sides; i++) {
        const angle = (Math.PI * 2 * i) / sides;
        const side = Math.sin(angle);
        const front = Math.cos(angle);
        point.set(side * width, dy, front * depth + forward);
        tint.setHex(color);
        options.shape?.(point, tint, row, side, front);
        this.positions.push(
          (x + (options.x ?? 0) + point.x) * this.build,
          (y + (options.y ?? 0) + point.y) * this.height,
          z + ((options.z ?? 0) + point.z) * this.build,
        );
        this.color.push(tint.r, tint.g, tint.b);
        this.joints.push(this.bones[a], this.bones[b], 0, 0);
        this.weights.push(1 - weight, weight, 0, 0);
        if (row > 0) {
          const left = first + (row - 1) * sides + i;
          const right = first + (row - 1) * sides + ((i + 1) % sides);
          this.indices.push(left, right, left + sides, right, right + sides, left + sides);
        }
      }
    }
    const last = first + (rings.length - 1) * sides;
    for (let i = 1; i < sides - 1; i++) {
      if (options.cap !== 'top') this.indices.push(first, first + i + 1, first + i);
      if (options.cap !== 'bottom') this.indices.push(last, last + i, last + i + 1);
    }
    return { first, last };
  }

  /** Uma só malha fechada: 8 arestas externas de cada perna encontram a cintura.
   * As 4 internas se conectam entre si. Compartilhar os vértices evita um degrau
   * no quadril quando os ossos das coxas giram em sentidos opostos. */
  joinShorts(belt: number, left: number, right: number): void {
    const l = (i: number) => left + (i % 12);
    const r = (i: number) => right + (i % 12);
    for (let i = 0; i < 16; i++) {
      const a = i < 8 ? l : r;
      const k = i < 8 ? i + 11 : i - 3;
      const up = belt + i;
      this.indices.push(a(k), a(k + 1), up, a(k + 1), belt + ((i + 1) % 16), up);
    }
    for (let i = 0; i < 4; i++) {
      this.indices.push(l(7 + i), l(8 + i), r(5 - i), l(8 + i), r(4 - i), r(5 - i));
    }
    this.indices.push(r(1), l(11), belt, l(7), r(5), belt + 8);
  }

  /** Detalhe oval com curvatura em quatro seções. */
  oval(
    bone: AthleteJointName,
    center: [number, number, number],
    radius: [number, number, number],
    color = 0xffffff,
    sides = 8,
  ): void {
    const [x, y, z] = center;
    const [w, h, d] = radius;
    this.loft(
      bone,
      [
        [-h, w * 0.28, d * 0.28, 0, color],
        [-h * 0.36, w, d, 0, color],
        [h * 0.36, w, d, 0, color],
        [h, w * 0.28, d * 0.28, 0, color],
      ],
      sides,
      { x, y, z },
    );
  }

  buildGeometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.color, 3));
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(this.joints, 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(this.weights, 4));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}
