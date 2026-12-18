import { Bone, Group, InstancedMesh, Quaternion, SkinnedMesh, Vector3, type Object3D } from 'three';
import { REPLAY } from '../../core/constants';

type Samples = Float32Array | Float64Array;
const STRIDE = 11; // posição, quaternion, escala e visibilidade
const CAPACITY = REPLAY.seconds * REPLAY.hz + 1;

/** Memória circular exclusiva da apresentação. Não grava a tela, inputs ou o estado lógico. */
export class ReplayTape {
  private readonly nodes: Object3D[] = [];
  private readonly instances: InstancedMesh[] = [];
  private readonly expressions: number[][] = [];
  private readonly frames: Float32Array[] = [];
  private readonly stamps = new Float64Array(CAPACITY);
  private readonly original: Float64Array;
  private readonly tempQ = new Quaternion();
  private readonly tempV = new Vector3();
  private readonly hidden: boolean[] = [];
  private head = 0;
  private count = 0;
  private lastState = '';
  private stopAt = 0;
  private lastStrike = -Infinity;
  private mark = false;
  private side = 1;

  constructor(
    private readonly roots: readonly Object3D[],
    private readonly transient: readonly Object3D[],
  ) {
    let extra = 0;
    for (const root of roots) {
      root.traverse((node) => {
        if (node === root || node instanceof Group || node instanceof Bone) this.nodes.push(node);
        if (node instanceof SkinnedMesh && node.morphTargetInfluences?.length) {
          this.expressions.push(node.morphTargetInfluences);
          extra += node.morphTargetInfluences.length;
        }
        // Sombras de contato do time. As instâncias só têm escala variável e translação.
        if (node instanceof InstancedMesh) {
          this.instances.push(node);
          extra += node.instanceMatrix.array.length;
        }
      });
    }
    this.original = new Float64Array(this.nodes.length * STRIDE + extra);
  }

  clear(): void {
    this.head = this.count = this.stopAt = 0;
    this.lastStrike = -Infinity;
    this.side = 1;
    this.mark = false;
    this.lastState = '';
  }

  get strikeSide(): number {
    return this.side;
  }

  markStrike(z = 0): void {
    this.side = z < 0 ? -1 : 1;
    this.mark = true;
  }

  get strike(): number | undefined {
    const offset = this.lastStrike - this.stamps[this.head];
    return this.count && offset >= 0 && offset <= this.duration ? offset : undefined;
  }

  private index(order: number): number {
    return (this.head + order) % CAPACITY;
  }

  get duration(): number {
    if (this.count < 2) return 0;
    return this.stamps[this.index(this.count - 1)] - this.stamps[this.head];
  }

  get bytes(): number {
    return (
      this.frames.length * this.original.length * Float32Array.BYTES_PER_ELEMENT +
      this.stamps.byteLength +
      this.original.byteLength
    );
  }

  capture(state: string, seconds: number): void {
    if (state === 'rally' && this.lastState !== state) this.clear();
    if (state === 'point' && this.lastState === 'rally') this.stopAt = seconds + REPLAY.finish;
    const changed = this.mark || state !== this.lastState;
    this.lastState = state;
    if (state !== 'rally' && !(state === 'point' && this.stopAt > 0 && seconds <= this.stopAt))
      return;
    const elapsed = seconds - this.stamps[this.index(Math.max(0, this.count - 1))];
    if (this.count && (elapsed <= 0 || (!changed && elapsed < 1 / REPLAY.hz - 1e-6))) return;
    while (
      this.count > 0 &&
      (this.count === CAPACITY || seconds - this.stamps[this.head] > REPLAY.seconds + 1e-6)
    ) {
      this.head = this.index(1);
      this.count--;
    }
    const slot = this.index(this.count++);
    this.stamps[slot] = seconds;
    if (this.mark) {
      this.lastStrike = seconds;
      this.mark = false;
    }
    const data = (this.frames[slot] ??= new Float32Array(this.original.length));
    this.write(data);
  }

  /** Restaura até as poses intermediárias dos ossos se o WebGL falhar durante o desenho. */
  present(at: number, draw: (seconds: number) => void): void {
    if (!this.count) return;
    const absolute = this.stamps[this.head] + Math.min(Math.max(at, 0), this.duration);
    let after = 0;
    while (after + 1 < this.count && this.stamps[this.index(after)] < absolute) after++;
    const a = this.index(Math.max(0, after - 1));
    const b = this.index(after);
    const span = this.stamps[b] - this.stamps[a];
    const mix = span > 0 ? (absolute - this.stamps[a]) / span : 0;
    this.write(this.original);
    for (let i = 0; i < this.transient.length; i++) {
      this.hidden[i] = this.transient[i].visible;
      this.transient[i].visible = false;
    }
    try {
      this.apply(this.frames[a], this.frames[b], mix);
      draw(absolute);
    } finally {
      this.apply(this.original, this.original, 0);
      for (let i = 0; i < this.transient.length; i++) this.transient[i].visible = this.hidden[i];
      for (const root of this.roots) root.updateMatrixWorld(true);
    }
  }

  private write(data: Samples): void {
    let i = 0;
    for (const node of this.nodes) {
      node.position.toArray(data, i);
      node.quaternion.toArray(data, i + 3);
      node.scale.toArray(data, i + 7);
      data[i + 10] = Number(node.visible);
      i += STRIDE;
    }
    for (const mesh of this.instances) {
      data.set(mesh.instanceMatrix.array, i);
      i += mesh.instanceMatrix.array.length;
    }
    for (const weights of this.expressions) {
      data.set(weights, i);
      i += weights.length;
    }
  }

  private apply(a: Samples, b: Samples, ratio: number): void {
    let i = 0;
    for (const node of this.nodes) {
      node.position.fromArray(a, i);
      node.quaternion.fromArray(a, i + 3);
      node.scale.fromArray(a, i + 7);
      if (ratio > 0) {
        node.position.lerp(this.tempV.fromArray(b, i), ratio);
        node.quaternion.slerp(this.tempQ.fromArray(b, i + 3), ratio);
        node.scale.lerp(this.tempV.fromArray(b, i + 7), ratio);
      }
      node.visible = Boolean((ratio < 0.5 ? a : b)[i + 10]);
      i += STRIDE;
    }
    for (const mesh of this.instances) {
      const data = mesh.instanceMatrix.array;
      for (let j = 0; j < data.length; j++, i++) data[j] = a[i] + (b[i] - a[i]) * ratio;
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (const weights of this.expressions) {
      for (let j = 0; j < weights.length; j++, i++) weights[j] = a[i] + (b[i] - a[i]) * ratio;
    }
  }
}
