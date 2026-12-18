import { TeamSide, type TouchKind } from '../../core/constants';

export type Outcome = 'point' | 'lost' | 'defended';
export interface Attempt {
  readonly x: number;
  readonly z: number;
  readonly crossZ: number;
  readonly speed: number;
  outcome: Outcome;
}

/** Só existe no treino atual. Registra o alvo executado, antes de eventual desvio.
 * Uma bola defendida não vira ponto direto se a adversária depois errar o passe. */
export class PracticeReport {
  readonly attempts: Attempt[] = [];
  private lastAttack = -1;

  attack(
    touches: number,
    target: Readonly<{ x: number; z: number }>,
    speed: number,
    crossZ = 0,
  ): void {
    this.lastAttack = touches;
    this.attempts.push({
      crossZ,
      x: target.x,
      z: target.z,
      speed: Math.round(speed * 3.6),
      outcome: 'defended',
    });
  }

  endRally(winner: TeamSide, touches: number, lastKind: TouchKind): void {
    const last = this.attempts.at(-1);
    if (!last || this.lastAttack < 0) return;
    const direct = touches === this.lastAttack && lastKind === 'spike';
    const offBlock = touches === this.lastAttack + 1 && lastKind === 'block';
    if (direct || offBlock) last.outcome = winner === TeamSide.HOME ? 'point' : 'lost';
    this.lastAttack = -1;
  }

  get points(): number {
    return this.attempts.filter((a) => a.outcome === 'point').length;
  }

  get fastest(): number {
    return this.attempts.reduce((v, a) => Math.max(v, a.speed), 0);
  }
}
