import { CAMERA_FEEL, COURT, DIRECT_PLAY, TeamSide } from '../../core/constants';
import type { CameraFrame, CameraPoint } from '../../systems/camera/CameraFrame';
import type { HumanController } from '../control/HumanController';
import type { RallyState } from '../RallyState';
import type { MatchStrategyState } from '../strategy/MatchStrategyCoordinator';
import { attackFlight } from '../mechanics/attackFlight';
import { projectedJump } from '../mechanics/jump';
import { attackRisk } from '../mechanics/blockRead';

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
    const crossing = flight?.crossing;
    const horizon = (valid?.contactIn ?? 0) + (crossing?.kind === 'cross' ? crossing.t : 0);
    const blockers = attacking
      ? this.rally.blockers
          .filter(({ athlete }) => athlete.side === TeamSide.AWAY)
          .map((block) => ({
            x: block.athlete.pos.x,
            y: projectedJump(block, horizon),
            z: block.athlete.pos.z,
          }))
      : [];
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
            pipe: mode === 'set' && Math.abs(recipient.target.x) > COURT.attackLine,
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
              risk: attackRisk(flight, blockers),
            }
          : undefined,
    };
  }
}
export type PlayGuide = ReturnType<MatchView['guidance']>;
