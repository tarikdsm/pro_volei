import type { Bone } from 'three';
import { lerp, lerpAngle } from '../../core/math3d';

const STRIDE = 6;

/** Ombros, quadril e rotações seguem o mesmo relógio interpolado da bola.
 * Guarda os ângulos originais do solver: a conversão de volta a partir do
 * quaternion pode inverter um braço quando ele passa acima da cabeça. */
export class PoseInterpolation {
  private readonly previous: Float64Array;
  private readonly current: Float64Array;
  private presented = false;
  private started = false;

  constructor(private readonly bones: readonly Bone[]) {
    this.previous = new Float64Array(bones.length * STRIDE);
    this.current = new Float64Array(this.previous.length);
  }

  private capture(buffer: Float64Array): void {
    for (let i = 0; i < this.bones.length; i++) {
      const { position, rotation } = this.bones[i];
      const offset = STRIDE * i;
      position.toArray(buffer, offset);
      buffer[offset + 3] = rotation.x;
      buffer[offset + 4] = rotation.y;
      buffer[offset + 5] = rotation.z;
    }
  }

  begin(): void {
    if (this.presented) {
      this.restore();
      this.previous.set(this.current);
    } else this.capture(this.previous);
    this.started = true;
  }

  private restore(): void {
    const b = this.current;
    for (let i = 0; i < this.bones.length; i++) {
      const { position, rotation } = this.bones[i];
      const k = i * STRIDE;
      position.fromArray(b, k);
      rotation.set(b[k + 3], b[k + 4], b[k + 5]);
    }
    this.presented = false;
  }

  present(t: number): void {
    if (!this.started) return;
    if (t === 1) {
      if (this.presented) this.restore();
      return;
    }
    const a = this.previous;
    const b = this.current;
    if (!this.presented) this.capture(b);
    this.presented = true;
    for (let i = 0; i < this.bones.length; i++) {
      const { position, rotation } = this.bones[i];
      const k = i * STRIDE;
      position.set(lerp(a[k], b[k], t), lerp(a[k + 1], b[k + 1], t), lerp(a[k + 2], b[k + 2], t));
      rotation.set(
        lerpAngle(a[k + 3], b[k + 3], t),
        lerpAngle(a[k + 4], b[k + 4], t),
        lerpAngle(a[k + 5], b[k + 5], t),
      );
    }
  }
}
