import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { BALL_RADIUS, CONTACT, TeamSide } from '../../core/constants';
import { ballisticDrive } from '../../core/math3d';
import { RallyState } from '../RallyState';
import { HeadlessBall } from '../simulation/HeadlessBall';
import { leaveOutBall } from './AiController';

function defense(x: number, z: number, time = 0.12) {
  const ball = new HeadlessBall();
  const rally = new RallyState();
  const origin = new Vector3(-7.6, CONTACT.pass, -2);
  const target = new Vector3(x, BALL_RADIUS, z);
  ball.launch(origin, ballisticDrive(origin, target, time).v0);
  rally.lastTouchTeam = TeamSide.AWAY;
  return { ball, rally };
}

const reception = { side: TeamSide.HOME, isHuman: false, kind: 'pass' } as const;

describe('leitura de bola fora', () => {
  it('deixa a pancada do rali longo passar pelo fundo e também lê a lateral', () => {
    expect(leaveOutBall(defense(-9.9, -3.3), reception)).toBe(true);
    expect(leaveOutBall(defense(-7, -5.7), { ...reception, kind: 'dig' })).toBe(true);
  });
  it('ainda disputa a linha e amplia a margem em bolas rápidas', () => {
    expect(leaveOutBall(defense(-9.1, -3.3), reception)).toBe(false);
    expect(leaveOutBall(defense(-9.63, -3.3), reception)).toBe(false);
    expect(leaveOutBall(defense(-9.63, -3.3, 0.4), reception)).toBe(true);
  });
  it('preserva a decisão humana e o salvamento do desvio no próprio bloqueio', () => {
    const ctx = defense(-10, -2);
    expect(leaveOutBall(ctx, { ...reception, isHuman: true })).toBe(false);
    expect(leaveOutBall(ctx, { ...reception, kind: 'set' })).toBe(false);
    ctx.rally.lastTouchTeam = TeamSide.HOME;
    ctx.rally.lastKind = 'block';
    expect(leaveOutBall(ctx, reception)).toBe(false);
  });
});
