import { describe, expect, it } from 'vitest';
import { CAMERA_FEEL, TeamSide, sideSign } from '../../core/constants';
import { pointHighlight, turnToTeam } from './pointHighlight';

describe('enquadramento da jogadora que marcou', () => {
  it.each([TeamSide.HOME, TeamSide.AWAY])(
    'não cruza a rede e evita uma colega no eixo da lente — lado %s',
    (side) => {
      const sign = sideSign(side);
      const scorer = { side, index: 1, pos: { x: sign * 0.71, z: 0 } };
      const mate = { side, index: 2, pos: { x: sign * 2.6, z: 0 } };
      const focus = pointHighlight(scorer, [scorer, mate], 'spike');
      expect(focus.index).toBe(1);
      expect((focus.x + CAMERA_FEEL.pointDistance * Math.sin(focus.yaw)) * sign).toBeGreaterThan(
        0.4,
      );
      expect(Math.abs((mate.pos.x - scorer.pos.x) * Math.cos(focus.yaw))).toBeGreaterThan(0.7);
      expect(Math.abs(turnToTeam(scorer, focus))).toBeLessThanOrEqual(Math.PI);
      expect(turnToTeam(mate, focus)).toBeCloseTo(0);
      scorer.pos.x = 8;
      expect(focus.x).toBeCloseTo(sign * 0.71);
    },
  );

  it('mantém um lado válido nas pontas, no meio e no fundo', () => {
    for (const side of [TeamSide.HOME, TeamSide.AWAY]) {
      const sign = sideSign(side);
      for (const x of [0.25, 1.5, 3.5, 4.5, 9.5]) {
        for (const z of [-4.4, 0, 4.4]) {
          const athlete = { side, index: 0, pos: { x: x * sign, z } };
          const { yaw } = pointHighlight(athlete, [athlete], 'serve');
          expect(x + sign * CAMERA_FEEL.pointDistance * Math.sin(yaw)).toBeGreaterThan(0.4);
        }
      }
    }
  });
});
