import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BALL_RADIUS, COURT, DIRECT_PLAY, TeamSide } from '../../core/constants';
import { attackFlight } from './attackFlight';
import { attackRisk, blockReadZ, glanceVelocity } from './blockRead';
import { projectedJump } from './jump';
import { HeadlessBall } from '../simulation/HeadlessBall';

import { RandomHub } from '../../core/random';
import { resolveBlock } from './block';
import { RallyState } from '../RallyState';
import type { Athlete } from '../Team';
import type { MechanicsCtx } from './context';
import { createHeadlessHooks } from '../simulation/HeadlessHooks';

const power = { technique: 'power-spike', power: 1, precision: 0.5 } as const;

describe('opções contra o bloqueio armado', () => {
  it.each([-3.1, 0, 3.1])('mantém uma saída e uma zona de perigo em z=%s', (z) => {
    for (const coverage of [0.1, 0.9]) {
      for (const depth of [0.8, 0.95, 1.1]) {
        const origin = new Vector3(-depth, 3, z);
        const primary = blockReadZ(z, coverage);
        const towardCenter = z === 0 ? Math.sign(primary) : -Math.sign(z);
        const wall = [primary, primary + towardCenter * 0.76].map((position) => ({
          x: 0.72,
          y: 0.57,
          z: position,
        }));
        const results = { open: 0, block: 0, net: 0, edge: 0, tape: 0 };
        for (let d = 1; d <= 8.6; d += 0.5)
          for (let v = -4.2; v < 4.21; v += 0.3) {
            const flight = attackFlight(origin, { x: d, z: v }, power, 1);
            results[attackRisk(flight, wall)]++;
          }
        const clear = results.open / (results.open + results.edge + results.block);
        expect(clear).toBeGreaterThan(0.17);
        expect(clear).toBeLessThan(0.67);
        expect(results.net).toBeGreaterThan(0);
        expect(results.edge).toBeGreaterThan(0);
        expect(results.block).toBeGreaterThan(0);
      }
    }
  });
  it('abre a paralela sobre quem já desce, mas fecha contra quem sobe da mesma altura', () => {
    const shot = attackFlight(new Vector3(-1, 3, 0), { x: 7, z: 0 }, power, 1);
    if (shot.crossing.kind !== 'cross') throw new Error('deve cruzar');
    const { t } = shot.crossing;
    const forecast = (jumpSpeed: number) => {
      const y = projectedJump({ athlete: { jumpY: 0.27, jumpSpeed }, jumped: true, jumpIn: 0 }, t);
      return attackRisk(shot, [{ x: 0.45, y, z: 0 }]);
    };
    expect(forecast(3.5)).toBe('block');
    expect(forecast(-3.5)).toBe('open');
  });

  it('a mesma largada não é classificada como uma pancada na ponta dos dedos', () => {
    const origin = new Vector3(-1, 3, -3);
    const shot = attackFlight(origin, { x: 7, z: 0 }, power, 1);
    if (shot.crossing.kind !== 'cross') throw new Error('deve cruzar');
    const wall = [{ x: 0.7, y: 0.6, z: shot.crossing.z - 0.38 }];
    expect(attackRisk(shot, wall)).toBe('edge');
    expect(attackRisk({ ...shot, v0: new Vector3(7, 2, 1) }, wall)).toBe('block');
    expect(attackRisk(shot, [...wall, { x: 0.7, y: 0.6, z: shot.crossing.z + 0.38 }])).toBe(
      'block',
    );
    expect(attackRisk(shot, [])).toBe('open');
  });
  it.each([-1, 1])('o desvio dos dedos perde energia e pode sair pela lateral %i', (direction) => {
    const incoming = new Vector3(21, -5, 2);
    const after = glanceVelocity(incoming.length(), direction * 0.4);
    expect(after.length()).toBeLessThan(incoming.length());
    expect(after.y).toBeGreaterThan(0);
    const ball = new HeadlessBall();
    ball.launch(new Vector3(0, 2.8, direction * 2), after);
    expect(ball.predictLanding().point.z * direction).toBeGreaterThan(
      COURT.halfWidth + BALL_RADIUS,
    );
  });
  it('a previsão nos dedos produz um único toque e saída pela lateral no voo real', () => {
    const origin = new Vector3(-1, 3, 1.5);
    const shot = attackFlight(origin, { x: 7, z: 1.5 }, power, 1);
    const wall = { x: 0.7, y: 0.6, z: 1.5 - 0.38 };
    expect(attackRisk(shot, [wall])).toBe('edge');
    const blocker = {
      index: 3,
      pos: new Vector3(wall.x, 0, wall.z),
      jumpY: wall.y,
      jumpSpeed: 0,
      act() {},
    } as unknown as Athlete;
    const ball = new HeadlessBall();
    ball.launch(origin, shot.v0, shot.gravity);
    const rally = new RallyState();
    rally.blockers = [{ athlete: blocker, jumpIn: 0, jumped: true }];
    const events: unknown[] = [];
    const next: string[] = [];
    const ctx = {
      ball,
      rally,
      hooks: createHeadlessHooks(),
      teamOf: () => ({ frontRow: () => [blocker] }),
      isHumanSide: (side: TeamSide) => side === TeamSide.HOME,
      random: { contact: new RandomHub(2).stream('contact') },
      after: (time: number, f: () => void) => {
        ball.step(time);
        expect(ball.pos.x).toBeCloseTo(0);
        f();
      },
      emitTelemetry: (event: unknown) => events.push(event),
      onBallContact() {},
      planNext: (kind: string) => next.push(kind),
    } as unknown as MechanicsCtx;
    resolveBlock(ctx, TeamSide.HOME);
    expect(events).toEqual([
      expect.objectContaining({ type: 'block', side: TeamSide.AWAY, outcome: 'out' }),
    ]);
    expect(rally.lastToucher).toBe(blocker);
    expect(rally.possessionTouches).toBe(0);
    expect(next).toEqual(['pass']);
    expect(ball.predictLanding().point.z).toBeGreaterThan(COURT.halfWidth + BALL_RADIUS);
  });
  it('limita a leitura da bloqueadora ao corredor entre as antenas', () => {
    expect(Math.abs(blockReadZ(COURT.halfWidth, 0))).toBeLessThanOrEqual(
      COURT.halfWidth - DIRECT_PLAY.handSpan,
    );
  });
});
