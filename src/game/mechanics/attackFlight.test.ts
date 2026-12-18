import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BALL_RADIUS, GRAVITY } from '../../core/constants';
import { HeadlessBall } from '../simulation/HeadlessBall';
import { attackFlight, type Shot } from './attackFlight';
import { AIRBORNE_WALL, blockerReaches, blockCrossing } from './block';

const power: Shot = { technique: 'power-spike', power: 1, precision: 0.5 };
const start = new Vector3(-1, 3, -2.5);

describe('cortada e leitura da rede', () => {
  it.each(['tip', 'placed-shot', 'power-spike'] as const)(
    'a prévia de %s coincide com o voo segmentado e a queda',
    (technique) => {
      const shot = attackFlight(start, { x: 7.6, z: 3.2 }, { ...power, technique }, 1);
      const ball = new HeadlessBall();
      ball.launch(start, shot.v0, shot.gravity);
      expect(ball.predictLanding().time).toBeCloseTo(shot.time, 9);
      expect(ball.timeToDescend(BALL_RADIUS)).toBeCloseTo(shot.time, 9);
      if (shot.crossing.kind !== 'cross') throw new Error('esperava bola sobre a rede');
      const cross = blockCrossing(ball.pos, ball.vel, ball.gravity)!;
      ball.step(cross.t);
      expect(ball.pos.y).toBeCloseTo(shot.crossing.y, 9);
      expect(ball.pos.z).toBeCloseTo(cross.z, 9);
      ball.step(shot.time - cross.t);
      expect(ball.pos.distanceTo(shot.target)).toBeLessThan(1e-8);
      ball.launch(start, shot.v0);
      expect(ball.gravity).toBe(GRAVITY);
    },
  );

  it('a mesma batida muda de bloqueável para livre ao virar a diagonal', () => {
    const origin = new Vector3(-1, 3, -3.2);
    const reaches = (z: number) => {
      const flight = attackFlight(origin, { x: 5, z }, power, 1);
      const cross = flight.crossing;
      if (cross.kind !== 'cross') throw new Error('a bola não passou sobre a rede');
      return [-3.2, -2.5].some((blockerZ) =>
        blockerReaches(0.72, blockerZ, 0.4, cross, AIRBORNE_WALL.lateral, AIRBORNE_WALL.vertical),
      );
    };
    expect(reaches(-3.2)).toBe(true);
    expect(reaches(4.1)).toBe(false);
  });

  it('distingue bola na fita, diagonal e largada acima do bloqueio', () => {
    const drive = attackFlight(start, { x: 1, z: -2.5 }, power, 1);
    const tip = attackFlight(start, { x: 2, z: 1 }, { ...power, technique: 'tip' }, 1);
    const diagonal = attackFlight(start, { x: 6, z: 4 }, power, 1);
    expect(drive.crossing.kind).toBe('net');
    expect(tip.crossing).toMatchObject({ kind: 'cross' });
    expect(diagonal.gravity).toBeLessThan(GRAVITY);
    expect(diagonal.time).toBeLessThan(tip.time);
    expect(diagonal.crossing.kind !== 'none' && diagonal.crossing.z).toBeGreaterThan(-1.7);
  });
});
