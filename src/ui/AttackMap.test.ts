import { describe, expect, it } from 'vitest';
import type { Attempt } from '../game/mechanics/PracticeReport';
import { groupShots } from './AttackMap';

describe('mapa da meia quadra', () => {
  const shot: Attempt = { x: 2.3, z: -3.7, crossZ: 0, speed: 74, outcome: 'defended' };

  it('preserva as coordenadas e agrupa alvos próximos sem misturar as duas pontas', () => {
    const saved = Object.freeze({ ...shot, outcome: 'point' as const, x: 2.32 });
    const groups = groupShots([shot, saved, { ...shot, z: 3.8, x: 7 }]);
    expect(groups.map((g) => g.shots.length)).toEqual([2, 1]);
    expect(groups[0].shots[1]).toBe(saved);
    expect(groups[0].x).toBeLessThan(groups[1].x);
    expect(groups[0].y).toBeGreaterThan(groups[1].y);
  });

  it('mantém erros para fora visíveis além das linhas', () => {
    const [out] = groupShots([{ ...shot, z: -6, x: 12 }]);
    expect(out.x).toBeGreaterThanOrEqual(12);
    expect(out.y).toBeLessThan(19);
    expect(groupShots([])).toEqual([]);
  });
});
