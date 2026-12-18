import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Uint16BufferAttribute,
  Vector3,
} from 'three';
import { ATHLETE_REST_POSE, type AthleteJointName } from './AthleteSkeleton';

type Anchor = AthleteJointName | [AthleteJointName, AthleteJointName, number];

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

  loft(bone: AthleteJointName, rings: Ring[], sides = 12, options: ProfileOptions = {}): void {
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
      this.indices.push(first, first + i + 1, first + i, last, last + i, last + i + 1);
    }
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
