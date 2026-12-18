import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BallWake } from './BallWake';
import { TrailBuffer } from './TrailBuffer';
import { GRAVITY, TRAIL_MAX_POINTS } from '../core/constants';

describe('rastro da bola', () => {
  it('é finito no saque vertical e na troca de direção, sem recriar o buffer', () => {
    const wake = new BallWake();
    const history = new TrailBuffer(TRAIL_MAX_POINTS);
    const p = new Vector3(0, 1, 0);
    const v = new Vector3(0, 8, 0);
    const { position } = wake.mesh.geometry.attributes;
    for (let i = 0; i < 54; i++) {
      if (i === 12) v.set(19, -1, 5);
      p.addScaledVector(v, 1 / 60);
      history.push(p);
      wake.update(history, p, v, GRAVITY - 3);
    }
    expect(wake.mesh.geometry.attributes.position).toBe(position);
    expect(wake.mesh.visible).toBe(true);
    expect(position.array.every(Number.isFinite)).toBe(true);
    expect(wake.mesh.geometry.drawRange.count).toBeLessThanOrEqual(wake.mesh.geometry.index!.count);
    history.clear();
    wake.update(history, p, v, GRAVITY);
    expect(wake.mesh.visible).toBe(false);
  });
});
