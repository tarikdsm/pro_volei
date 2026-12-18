// Fluxo de ponto → set → partida: orquestração (placar + apresentação + transições) sobre um
// contexto injetado. As decisões puras ficam em rules/scoring.ts; aqui é o "como" (banners,
// áudio, câmera, rodízio, agendamento). Extraído de Match.ts (1.6).
import {
  POINT_TIMING,
  TeamSide,
  otherSide,
  sideSign,
  type SetScoringFormat,
} from '../../core/constants';
import type { BallSimulationPort } from '../simulation/BallSimulationPort';
import { pointHighlight } from '../camera/pointHighlight';
import { Team } from '../Team';
import { RallyState } from '../RallyState';
import type { MatchHooks as Hooks, MatchStats } from '../ports/MatchHooks';
import type { SimulationTelemetryEmitter } from '../simulation/SimulationTelemetry';
import type { PointCause } from '../simulation/SimulationTelemetry';
import {
  isSetOver,
  setWinner,
  isMatchOver,
  setPointLeader,
  setTargets,
  isAce,
  resolveRallyOutcome,
  isDecidingSet,
  nextFirstServer,
} from './scoring';

export interface PointResolvedEvent {
  readonly servingSide: TeamSide;
  readonly winner: TeamSide;
  readonly ace: boolean;
  readonly cause: PointCause;
}

// A fatia do Match que o fluxo de pontuação precisa. `state` continua sendo do orquestrador: em vez
// de setters crus, transições vêm por métodos de intenção (enterPoint/enterSetEnd/enterMatchEnd).
export interface ScoringCtx {
  ball: BallSimulationPort;
  rally: RallyState;
  hooks: Hooks;
  emitTelemetry: SimulationTelemetryEmitter;
  onPointResolved(event: PointResolvedEvent): void;
  readonly score: [number, number]; // mutado in-place
  readonly sets: [number, number]; // mutado in-place
  readonly stats: MatchStats; // mutado in-place
  readonly format: SetScoringFormat;
  servingTeam: TeamSide; // leitura + escrita (troca de saque)
  setNumber: number; // leitura + escrita (próximo set)
  firstServerOfSet: TeamSide; // leitura + escrita (quem sacou primeiro no set atual — base da alternância)
  teamOf(side: TeamSide): Team;
  after(t: number, fn: () => void): void;
  coinTossSide(): TeamSide; // sorteio de posse (mantém a aleatoriedade fora das regras puras)
  releaseControl(): void; // human.release()
  beginServePrep(): void;
  enterPoint(): void; // state='point'; stateTime=0; events=[]
  enterSetEnd(): void; // state='setEnd'; stateTime=0
  enterMatchEnd(): void; // state='matchEnd'
  isRally(): boolean; // guard: state === 'rally'
}

/** Resolve o vencedor pela queda da bola e concede o ponto. */
export function resolvePoint(ctx: ScoringCtx): void {
  const { winner, inCourt, landSide } = resolveRallyOutcome(
    ctx.ball.pos,
    ctx.rally.lastTouchTeam,
    ctx.servingTeam,
  );
  const reason = inCourt
    ? landSide === TeamSide.HOME
      ? 'Bola no seu chão'
      : 'Bola no chão deles!'
    : 'Bola fora';
  awardPoint(ctx, winner, reason, inCourt ? 'floor-in' : 'floor-out');
}

/** Concede o ponto: placar, celebração, troca de saque/rodízio e agenda o próximo passo. */
export function awardPoint(
  ctx: ScoringCtx,
  winner: TeamSide,
  reason: string,
  pointCause: PointCause = 'other',
): void {
  if (!ctx.isRally()) return;
  const ace = isAce(ctx.rally.lastKind, winner, ctx.servingTeam, ctx.rally.rallyTouches);
  const cause: PointCause = ace ? 'ace' : pointCause;
  ctx.onPointResolved({ servingSide: ctx.servingTeam, winner, ace, cause });
  ctx.enterPoint();
  ctx.rally.plan = null;
  ctx.releaseControl();
  ctx.ball.bouncy = true;
  ctx.hooks.effects.showLanding(null);
  ctx.hooks.effects.showAim(null);
  ctx.hooks.serveMeter(false);
  ctx.hooks.zoneHint(null);

  ctx.score[winner]++;
  ctx.stats.points[winner]++;
  ctx.stats.practice?.endRally(winner, ctx.rally.rallyTouches, ctx.rally.lastKind);
  ctx.stats.longestRally = Math.max(ctx.stats.longestRally, ctx.rally.rallyTouches);
  ctx.emitTelemetry({
    type: 'point',
    winner,
    cause,
    ace,
    score: [ctx.score[0], ctx.score[1]],
    lastTouchSide: ctx.rally.lastTouchTeam,
    lastKind: ctx.rally.lastKind,
  });
  ctx.emitTelemetry({ type: 'rally-end', winner, cause, touches: ctx.rally.rallyTouches });

  // banners com personalidade
  let text = winner === TeamSide.HOME ? 'PONTO SEU!' : 'PONTO DA CPU';
  if (ace) {
    text = winner === TeamSide.HOME ? 'ACE!' : 'ACE DA CPU';
    if (winner === TeamSide.HOME) ctx.stats.aces++;
  } else if (ctx.rally.rallyTouches >= 8) text = `QUE RALLY! ${ctx.rally.rallyTouches} toques`;
  const team = ctx.teamOf(winner);
  const scorer = ace ? team.server() : ctx.rally.lastToucher;
  const highlight =
    scorer?.side === winner ? pointHighlight(scorer, team.athletes, ctx.rally.lastKind) : undefined;
  ctx.hooks.banner(text, reason, highlight);

  ctx.hooks.audio.whistleLong();
  ctx.hooks.audio.scoreJingle(winner === TeamSide.HOME);
  ctx.hooks.audio.cheer(winner === TeamSide.HOME);
  if (winner === TeamSide.HOME) ctx.hooks.audio.applause(1.4);
  ctx.hooks.referee.signalPoint(winner);
  ctx.hooks.crowd.excite(winner === TeamSide.HOME ? 1 : 0.55);
  ctx.hooks.camera.setMode('point', { side: winner, highlight });

  team.celebrate(highlight);
  ctx.teamOf(otherSide(winner)).deject();

  // troca de saque + rodízio
  if (winner !== ctx.servingTeam) {
    ctx.servingTeam = winner;
    ctx.teamOf(winner).rotate();
  }
  pushScore(ctx);

  // fim de set? (alvo e cap do set corrente — set decisivo usa alvos próprios)
  const { target, cap } = setTargets(ctx.format, ctx.setNumber);
  const [h, a] = ctx.score;
  const setOver = isSetOver(h, a, target, cap);
  ctx.after(POINT_TIMING.nextServe, () => {
    if (setOver) endSet(ctx, setWinner(h, a));
    else ctx.beginServePrep();
  });

  // set point / match point aviso
  const spLeader = setPointLeader(h, a, target, cap);
  if (spLeader !== null) {
    ctx.after(POINT_TIMING.setWarning, () =>
      ctx.hooks.banner(spLeader === TeamSide.HOME ? 'SET POINT — VOCÊ!' : 'SET POINT — CPU', ''),
    );
  }
}

/** Encerra o set: contabiliza, celebra e agenda fim de partida ou próximo set. */
export function endSet(ctx: ScoringCtx, winner: TeamSide): void {
  ctx.sets[winner]++;
  ctx.enterSetEnd();
  ctx.hooks.camera.setMode('setEnd');
  ctx.hooks.effects.confetti(sideSign(winner) * 4);
  ctx.hooks.audio.victoryFanfare();
  ctx.hooks.crowd.excite(1);
  ctx.hooks.crowd.startWave();

  const matchOver = isMatchOver(ctx.sets[winner], ctx.format.sets);
  ctx.hooks.banner(
    matchOver ? '' : winner === TeamSide.HOME ? 'SET SEU! 🏐' : 'SET DO CPU',
    matchOver ? '' : `Sets ${ctx.sets[0]} × ${ctx.sets[1]}`,
  );
  pushScore(ctx);

  ctx.after(matchOver ? 1.2 : 4.0, () => {
    if (matchOver) {
      ctx.enterMatchEnd();
      const scoreline = `${ctx.sets[0]} × ${ctx.sets[1]}`;
      ctx.hooks.matchEnd(winner === TeamSide.HOME, ctx.stats, scoreline);
    } else {
      ctx.setNumber++;
      ctx.score[0] = 0;
      ctx.score[1] = 0;
      // Primeiro saque do novo set: sorteio no set decisivo; nos demais, alterna a partir de
      // quem sacou primeiro no set anterior (regra FIVB — não segue mais o vencedor do set).
      const next = isDecidingSet(ctx.setNumber, ctx.format.sets)
        ? ctx.coinTossSide()
        : nextFirstServer(ctx.firstServerOfSet);
      ctx.firstServerOfSet = next;
      ctx.servingTeam = next;
      pushScore(ctx);
      ctx.beginServePrep();
    }
  });
}

/** Empurra o placar para o HUD e o placar da arena. */
export function pushScore(ctx: ScoringCtx): void {
  ctx.hooks.setScore(
    ctx.score[0],
    ctx.score[1],
    ctx.sets[0],
    ctx.sets[1],
    ctx.setNumber,
    ctx.servingTeam,
  );
  ctx.hooks.arena.updateScoreboard(
    ctx.score[0],
    ctx.score[1],
    ctx.sets[0],
    ctx.sets[1],
    ctx.setNumber,
  );
}
