import { describe, it, expect } from 'vitest';
import { TeamSide } from '../../core/constants';
import { emptyStats } from './AttackPractice';
import { PracticeReport } from './PracticeReport';

describe('mapa do treino de ataque', () => {
  it('distingue bola defendida, ponto sem retorno e desvio no bloqueio', () => {
    const report = new PracticeReport();
    const target = { x: 6, z: -1 };
    report.attack(3, target, 22);
    target.z = 2;
    report.attack(10, target, 23);
    report.endRally(TeamSide.HOME, 11, 'block');
    report.attack(3, target, 19);
    report.endRally(TeamSide.AWAY, 4, 'block');
    report.attack(3, target, 24);
    report.endRally(TeamSide.HOME, 4, 'pass');
    report.attack(3, target, 21);
    report.endRally(TeamSide.HOME, 3, 'spike');
    // O ponto seguinte pode acabar sem uma cortada da casa.
    report.endRally(TeamSide.AWAY, 3, 'spike');
    expect(report.points).toBe(2);
    expect(report.fastest).toBe(86);
    expect(report.attempts[0].z).toBe(-1);
    expect(report.attempts.map((a) => a.outcome)).toEqual([
      'defended',
      'point',
      'lost',
      'defended',
      'point',
    ]);
  });

  it('isola cada treino e não grava alvos na partida normal', () => {
    const stats = emptyStats(true);
    stats.practice!.attack(3, { x: 4, z: -3.1 }, 21);
    expect(emptyStats(true).practice?.attempts).toEqual([]);
    expect(emptyStats(false).practice).toBeUndefined();
  });
});
