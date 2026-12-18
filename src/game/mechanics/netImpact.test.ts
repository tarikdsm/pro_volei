import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { BALL_RADIUS, COURT, NET } from '../../core/constants';
import { RallyState } from '../RallyState';
import { HeadlessBall } from '../simulation/HeadlessBall';
import type { MatchHooks } from '../ports/MatchHooks';
import { createHeadlessHooks } from '../simulation/HeadlessHooks';
import { attackFlight } from './attackFlight';
import { attackRisk } from './blockRead';
import { clipsTape, outgoingNetVelocity, resolveNetImpact } from './net';

describe('desvio na fita', () => {
  const bottom = COURT.netHeight + NET.tapeThreshold * BALL_RADIUS;
  const top = COURT.netHeight + BALL_RADIUS;
  it('limita a faixa de contato à parte baixa da bola', () => {
    expect(clipsTape(bottom - 1e-5)).toBe(false);
    expect(clipsTape(bottom)).toBe(true);
    expect(clipsTape(top - 1e-5)).toBe(true);
    expect(clipsTape(top)).toBe(false);
  });

  it('não acrescenta energia nem inverte o lado ao raspar, dos dois lados', () => {
    for (const vx of [-21, -1, 1, 22])
      for (const vy of [-10, -3, 1, 9]) {
        const v = new Vector3(vx, vy, 2);
        let previous = 0;
        for (let y = bottom; y < top; y += 0.002) {
          const next = outgoingNetVelocity(y, v);
          expect(next.length()).toBeLessThan(v.length());
          expect(Math.sign(next.x)).toBe(Math.sign(v.x));
          expect(Math.abs(next.x)).toBeGreaterThan(previous);
          previous = Math.abs(next.x);
        }
      }
  });

  it('o saque que passa sobre a fita continua vivo e usa o ponto analítico para som e imagem', () => {
    const ball = new HeadlessBall();
    const rally = new RallyState();
    const hooks: MatchHooks = createHeadlessHooks();
    const netImpact = vi.fn();
    hooks.netImpact = netImpact;
    const ctx = { ball, rally, hooks };
    rally.lastKind = 'serve';
    rally.netEventPoint = new Vector3(0, bottom + 0.02, -1);
    ball.launch(new Vector3(-0.08, bottom, 0), new Vector3(17, -3, 0));
    expect(resolveNetImpact(ctx, 315)).toBe('tape');
    expect(netImpact).toHaveBeenCalledWith(new Vector3(0, bottom + 0.02, -1), 17, 315);
    expect(rally.netEventPoint).toBeNull();
    expect(ball.vel.x).toBeGreaterThan(0);
    expect(ball.vel.x).toBeLessThan(17);
    expect(ball.predictLanding().point.x).toBeGreaterThan(0);
    ball.pos.y = bottom - 0.01;
    expect(resolveNetImpact(ctx, 320)).toBe('serve-fault');
    expect(ball.vel.x).toBeLessThan(0);
    rally.lastKind = 'spike';
    expect(resolveNetImpact(ctx, 404)).toBe('live');
  });

  it('mostra o risco da fita antes da batida e dá prioridade ao bloqueio na frente', () => {
    const shot = attackFlight(
      new Vector3(-1, 3, 0),
      { x: 7, z: 0 },
      { technique: 'power-spike', power: 1, precision: 0.5 },
      1,
    );
    shot.crossing = { kind: 'cross', t: 0.05, y: bottom + 0.01, z: 0 };
    expect(attackRisk(shot, [])).toBe('tape');
    expect(attackRisk(shot, [{ x: 0.45, y: 0.4, z: 0 }])).toBe('block');
  });
});
