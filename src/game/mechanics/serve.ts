// Mecânica do saque: execução física + efeitos; a escolha estratégica da CPU vem do OpponentBrain.
// Funções livres sobre o MechanicsCtx, extraídas de Match.ts.
import * as THREE from 'three';
import {
  COURT,
  CONTACT,
  SERVE_TUNING,
  SERVE_UNDERHAND_POWER,
  STRATEGIC_SERVE_TUNING,
  otherSide,
  sideSign,
  type TeamSide,
} from '../../core/constants';
import { ballisticDrive, clamp, serveDrive, lerp } from '../../core/math3d';
import type { Athlete } from '../Team';
import type {
  ServeCommitmentRef,
  StrategicServeDirective,
  StrategicServeRealization,
  ServeOutcomeToken,
} from '../strategy/StrategicServeSystem';
import type { MechanicsCtx } from './context';

export type StrategicServeGuardStage = 'toss' | 'hit';

export interface StrategicServeHooks {
  guard(ref: ServeCommitmentRef, stage: StrategicServeGuardStage): boolean;
  onLaunched(ref: ServeCommitmentRef, realization: StrategicServeRealization): boolean;
}

function finishServe(
  ctx: MechanicsCtx,
  side: TeamSide,
  athleteIndex: number,
  power: number,
  target: THREE.Vector3,
  clearance: number,
  outcomeToken: ServeOutcomeToken | null,
): void {
  ctx.rally.serveOutcomeToken = outcomeToken;
  const p0 = ctx.ball.pos.clone();
  const { v0 } = serveDrive(p0, target, COURT.netHeight + clearance);
  ctx.ball.launch(p0, v0);
  if (outcomeToken === null) ctx.hooks.strike?.('serve', p0, v0);
  ctx.onBallContact({ side, kind: 'serve', athleteId: athleteIndex, outcomeToken });
  ctx.startRally();
  ctx.emitTelemetry({
    type: 'serve',
    side,
    athlete: athleteIndex,
    power,
    target: { x: target.x, y: target.y, z: target.z },
    clearance,
  });
  ctx.hooks.audio.hitHard(undefined, v0.length(), 'serve');
  ctx.rally.lastTouchTeam = side;
  ctx.rally.lastKind = 'serve';
  ctx.rally.possessionTeam = side;
  ctx.rally.possessionTouches = 0;
  ctx.hooks.camera.setMode('rally');
  ctx.planNext('pass');
}

function realizeStrategicServe(
  ctx: MechanicsCtx,
  side: TeamSide,
  directive: StrategicServeDirective,
): StrategicServeRealization {
  // Orçamento fixo: power, error, errorMode, dx, dz, clearance.
  const powerDraw = ctx.random.contact.nextFloat();
  const errorDraw = ctx.random.contact.nextFloat();
  const errorModeDraw = ctx.random.contact.nextFloat();
  const dxDraw = ctx.random.contact.nextFloat();
  const dzDraw = ctx.random.contact.nextFloat();
  const clearanceDraw = ctx.random.contact.nextFloat();
  const tuning = STRATEGIC_SERVE_TUNING.families[directive.family];
  const basePower = lerp(
    STRATEGIC_SERVE_TUNING.basePower[0],
    STRATEGIC_SERVE_TUNING.basePower[1],
    powerDraw,
  );
  const power = clamp(basePower + tuning.powerBias, 0, 1);
  const dx = (dxDraw * 2 - 1) * tuning.dispersion.x;
  const dz = (dzDraw * 2 - 1) * tuning.dispersion.z;
  const errorChance = clamp(ctx.diff.serveError * tuning.errorMultiplier, 0, 1);
  const error = errorDraw < errorChance;
  const longError = error && errorModeDraw < STRATEGIC_SERVE_TUNING.longErrorModeBelow;
  const netError = error && !longError;
  const x = longError
    ? sideSign(otherSide(side)) *
      lerp(
        STRATEGIC_SERVE_TUNING.longErrorDepth[0],
        STRATEGIC_SERVE_TUNING.longErrorDepth[1],
        dxDraw,
      )
    : directive.target.x + dx;
  const target = Object.freeze({ x, z: directive.target.z + dz });
  const clearance = netError
    ? lerp(
        STRATEGIC_SERVE_TUNING.netErrorClearance[0],
        STRATEGIC_SERVE_TUNING.netErrorClearance[1],
        clearanceDraw,
      )
    : longError
      ? lerp(
          STRATEGIC_SERVE_TUNING.longErrorClearance[0],
          STRATEGIC_SERVE_TUNING.longErrorClearance[1],
          clearanceDraw,
        )
      : Math.max(
          STRATEGIC_SERVE_TUNING.validClearanceMin,
          lerp(tuning.clearance[0], tuning.clearance[1], clearanceDraw) -
            power * STRATEGIC_SERVE_TUNING.validClearancePowerDrop,
        );
  return Object.freeze({ target, power, clearance });
}

/** A sacadora humana apresenta a bola na esquerda e a lança para a mão de ataque. */
export function serveStart(spot: { x: number; z: number }): THREE.Vector3 {
  return new THREE.Vector3(
    spot.x + SERVE_TUNING.ballForward,
    SERVE_TUNING.ballHeight,
    spot.z - SERVE_TUNING.ballLeft,
  );
}

export function humanToss(spot: { x: number; z: number }, underhand: boolean) {
  const start = serveStart(spot);
  const contact = new THREE.Vector3(
    spot.x + SERVE_TUNING.contactForward,
    underhand ? CONTACT.pass : CONTACT.serve,
    spot.z + SERVE_TUNING.contactRight,
  );
  const { v0, time } = ballisticDrive(start, contact, SERVE_TUNING.tossSeconds);
  return { start, v0, time };
}

export function performServe(
  ctx: MechanicsCtx,
  server: Athlete,
  power: number,
  target: THREE.Vector3,
  clearance: number,
): void {
  const side = ctx.servingTeam;
  const serverIndex = server.index;
  ctx.hooks.serveMeter(false);
  ctx.hooks.effects.showAim(null);
  const underhand = power < SERVE_UNDERHAND_POWER;
  server.act(underhand ? 'serveUnderhand' : 'serveToss', underhand ? 0.9 : 0.5);
  const toss = humanToss(server.reachPoint(), underhand);
  ctx.ball.launch(toss.start, toss.v0);
  if (!underhand) ctx.after(0.34, () => server.act('serveHit', 0.5));
  ctx.after(toss.time, () => {
    finishServe(ctx, side, serverIndex, power, target, clearance, null);
  });
}

export function performStrategicServe(
  ctx: MechanicsCtx,
  server: Athlete,
  directive: StrategicServeDirective,
  hooks: StrategicServeHooks,
): void {
  const capturedServer = server;
  const ref = Object.freeze({ ...directive.ref });
  if (
    ctx.servingTeam !== ref.side ||
    capturedServer.side !== ref.side ||
    capturedServer.index !== ref.serverAthleteId
  ) {
    return;
  }
  const side = ref.side;
  const serverIndex = ref.serverAthleteId;
  const capturedDirective = Object.freeze({
    ref,
    family: directive.family,
    target: Object.freeze({ x: directive.target.x, z: directive.target.z }),
  });
  const visual = STRATEGIC_SERVE_TUNING.families[capturedDirective.family].visual;

  if (!hooks.guard(ref, 'toss')) return;
  ctx.hooks.serveMeter(false);
  ctx.hooks.effects.showAim(null);
  capturedServer.act('serveToss', visual.tossDuration);
  const hand = capturedServer.reachPoint();
  ctx.ball.launch(
    new THREE.Vector3(hand.x, 1.15, hand.z),
    new THREE.Vector3(0, visual.tossVelocity, 0),
  );
  ctx.after(0.34, () => {
    if (!hooks.guard(ref, 'hit')) return;
    capturedServer.act('serveHit', visual.hitDuration);
  });
  ctx.after(0.42, () => {
    if (!hooks.guard(ref, 'hit')) return;
    const realization = realizeStrategicServe(ctx, side, capturedDirective);
    if (!hooks.onLaunched(ref, realization)) return;
    const target = new THREE.Vector3(realization.target.x, 0, realization.target.z);
    const outcomeToken = Object.freeze({
      matchEpoch: ref.matchEpoch,
      serveEpoch: ref.serveEpoch,
    });
    finishServe(
      ctx,
      side,
      serverIndex,
      realization.power,
      target,
      realization.clearance,
      outcomeToken,
    );
  });
}
