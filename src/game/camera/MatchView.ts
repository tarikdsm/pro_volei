import { CAMERA_FEEL, DIRECT_PLAY, TeamSide } from '../../core/constants';
import type { CameraFrame, CameraPoint } from '../../systems/camera/CameraFrame';
import type { HumanController } from '../control/HumanController';
import type { RallyState } from '../RallyState';
import type { MatchStrategyState } from '../strategy/MatchStrategyCoordinator';
import { attackFlight } from '../mechanics/attackFlight';
import { AIRBORNE_WALL, blockerReaches } from '../mechanics/block';

const BOUNDS = {
  min: { x: -14, y: 0, z: -8 },
  max: { x: 14, y: 10, z: 8 },
} as const;

/** Leituras apenas de apresentação. Jamais consulta RNG ou altera um plano. */
export class MatchView {
  private readonly subject = { x: 0, y: 0, z: 0 };
  constructor(
    private readonly human: HumanController,
    private readonly rally: RallyState,
  ) {}

  frame(state: MatchStrategyState, ball: CameraPoint): Readonly<CameraFrame> {
    const plan = this.rally.plan && !this.rally.plan.done ? this.rally.plan : null;
    const phase =
      state === 'servePrep'
        ? 'serve'
        : state === 'point'
          ? 'point'
          : state === 'setEnd' || state === 'matchEnd'
            ? 'setEnd'
            : plan?.kind === 'spike' && plan.contactIn <= CAMERA_FEEL.spikeAnticipationSeconds
              ? 'spike'
              : 'rally';
    const target = plan?.point;
    return {
      ball: { x: ball.x, y: ball.y, z: ball.z },
      controlled: this.human.writeCameraSubject(this.subject) ? { ...this.subject } : undefined,
      destination: target ? { x: target.x, y: target.y, z: target.z } : undefined,
      phase,
      bounds: BOUNDS,
      contactIn: plan?.contactIn ?? null,
      attacking: plan?.isHuman && plan.kind === 'spike',
    };
  }

  guidance() {
    const plan = this.rally.plan;
    const mode = this.human.mode;
    const action = this.human.actionSnapshot();
    const valid = plan && !plan.done && (plan.isHuman || mode === 'block') ? plan : null;
    const recipient = valid?.recipient;
    const aim = this.human.aim;
    const attacking = mode === 'attack' && valid?.kind === 'spike';
    const flight = attacking
      ? attackFlight(
          valid.point,
          aim,
          this.human.peekActionIntent() ?? {
            technique: 'power-spike',
            power: 1,
            precision: 0.5,
          },
          1,
        )
      : undefined;
    const cross = flight?.crossing;
    const blockers = attacking
      ? this.rally.blockers
          .filter(({ athlete }) => athlete.side === TeamSide.AWAY)
          .map(({ athlete }) => ({
            x: athlete.pos.x,
            y: athlete.jumpY,
            z: athlete.pos.z,
          }))
      : [];
    const blocked =
      cross?.kind === 'cross' &&
      blockers.some((p) =>
        blockerReaches(p.x, p.z, p.y, cross, AIRBORNE_WALL.lateral, AIRBORNE_WALL.vertical),
      );
    const flightRisk = cross?.kind === 'net' ? 'net' : blocked ? 'block' : 'open';
    return {
      mode,
      serveTarget: mode === 'serve' ? { x: aim.x, y: 0.04, z: aim.z } : undefined,
      token: valid?.planId,
      athlete: this.human.controlSnapshot().athleteId,
      charge: action.charge,
      status: action.status,
      technique: action.pendingTechnique,
      recipient: recipient
        ? {
            index: recipient.index,
            x: recipient.char.root.position.x,
            z: recipient.char.root.position.z,
          }
        : undefined,
      ready:
        valid &&
        mode === 'receive' &&
        valid.contactIn <= DIRECT_PLAY.passWindow &&
        Math.hypot(valid.point.x - valid.athlete.pos.x, valid.point.z - valid.athlete.pos.z) <=
          DIRECT_PLAY.platformRadius,
      attack:
        flight && valid
          ? {
              origin: valid.point.clone(),
              flight,
              blockers,
              risk: flightRisk,
            }
          : undefined,
    };
  }
}
export type PlayGuide = ReturnType<MatchView['guidance']>;
