import { Vector3 } from 'three';
import { CONTACT, SETTER_SPOT, TeamSide, type MatchFormat } from '../../core/constants';
import { ballisticArc } from '../../core/math3d';
import type { MatchStats } from '../ports/MatchHooks';
import { PracticeReport } from './PracticeReport';
import type { MechanicsCtx } from './context';

export const PRACTICE_FORMAT: MatchFormat = {
  name: 'Treino de ataque',
  sets: 1,
  pointsPerSet: 5,
  decidingPoints: 5,
  cap: 5,
  decidingCap: 5,
};

export function emptyStats(practice = false): MatchStats {
  const stats: MatchStats = { aces: 0, blocks: 0, longestRally: 0, points: [0, 0] };
  if (practice) stats.practice = new PracticeReport();
  return stats;
}

/** Bola de treino: inicia o rally com um passe controlado, depois segue as mesmas regras. */
export function feedAttackPractice(ctx: MechanicsCtx): void {
  const side = TeamSide.HOME;
  const team = ctx.teamOf(side);
  const [passer, setter] = team.backRow();
  // Na reposição a passadora continua na sua posição. O restante da equipe recompõe.
  passer.moveTo(passer.pos.x, passer.pos.z);
  const from = new Vector3(passer.pos.x + 0.32, CONTACT.pass, passer.pos.z);
  const to = new Vector3(SETTER_SPOT.x, CONTACT.set, SETTER_SPOT.z);
  ctx.hooks.camera.setMode('serveAway', { cut: true });
  ctx.hooks.hint('Treino de ataque · primeiro a 5');
  ctx.ball.hold(from);
  ctx.after(0.75, () => {
    ctx.startRally();
    const { rally } = ctx;
    rally.lastToucher = passer;
    rally.lastTouchTeam = side;
    rally.countTouch(side);
    rally.rallyTouches = 1;
    rally.lastKind = 'pass';
    rally.setterHold = setter;
    passer.act('bump', 0.55);
    ctx.hooks.audio.hitSoft(undefined, 'pass');
    ctx.ball.launch(from, ballisticArc(from, to, 3.1).v0);
    ctx.onBallContact({ side, kind: 'pass', athleteId: passer.index, outcomeToken: null });
    ctx.emitTelemetry({
      type: 'contact',
      side,
      kind: 'pass',
      athlete: passer.index,
      possessionTouch: 1,
      rallyTouch: 1,
      quality: 1,
      point: { x: from.x, y: from.y, z: from.z },
      target: { x: to.x, y: to.y, z: to.z },
    });
    ctx.planNext('set');
  });
}
