import { describe, it, expect } from 'vitest';
import { PLAYER } from '../../core/constants';
import { jumpHeight, projectedJump } from './jump';

describe('salto da bloqueadora', () => {
  it('a altura no cruzamento independe de quantas fronteiras a timeline atravessou', () => {
    const dt = 0.197;
    const initial = PLAYER.blockJumpVel;
    const end = jumpHeight(0, initial, dt);
    for (const delay of [0.017, 0.043, 0.12, 0.177]) {
      const y = jumpHeight(0, initial, delay);
      const vy = initial + delay * PLAYER.jumpGravity;
      expect(
        projectedJump(
          { athlete: { jumpY: y, jumpSpeed: vy }, jumped: true, jumpIn: 0 },
          dt - delay,
        ),
      ).toBeCloseTo(end, 10);
    }
  });
  it('retira as mãos da trajetória quando o salto termina antes da bola chegar', () => {
    const plan = { athlete: { jumpY: 0, jumpSpeed: 0 }, jumped: false, jumpIn: 0.17 };
    expect(projectedJump(plan, 0.15)).toBe(0);
    expect(projectedJump(plan, 0.4)).toBeGreaterThan(0.55);
    expect(projectedJump(plan, 0.7)).toBe(0);
    expect(
      projectedJump({ ...plan, jumped: true, athlete: { jumpY: 0.18, jumpSpeed: -3 } }, 0.09),
    ).toBe(0);
  });
});
