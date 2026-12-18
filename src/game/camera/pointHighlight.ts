import { CAMERA_FEEL, TeamSide, sideSign, type TouchKind } from '../../core/constants';
import { clamp } from '../../core/math3d';

type Position = Readonly<{ x: number; z: number }>;
type Player = Readonly<{ index: number; pos: Position; side: TeamSide }>;

export interface PointHighlight extends Position {
  readonly index: number;
  readonly side: TeamSide;
  readonly kind: TouchKind;
  readonly yaw: number;
}

/** Escolhe uma linha de visão sem atravessar a rede nem filmar as costas de uma colega. */
export function pointHighlight(
  scorer: Player,
  team: readonly Player[],
  kind: TouchKind,
): PointHighlight {
  const { x, z } = scorer.pos;
  const sign = sideSign(scorer.side);
  const center = Math.atan2(sign * 4.5 - x, -z);
  let yaw = center;
  let best = -Infinity;
  for (let k = 0; k < 24; k++) {
    const angle = (k * Math.PI) / 12;
    const dx = Math.sin(angle);
    const dz = Math.cos(angle);
    if ((x + dx * CAMERA_FEEL.pointDistance) * sign < 0.45) continue;
    let score = Math.cos(angle - center) - sign * dx * 0.22;
    for (const mate of team) {
      if (mate.index === scorer.index) continue;
      const mx = mate.pos.x - x;
      const mz = mate.pos.z - z;
      const depth = dx * mx + dz * mz;
      if (depth <= 0 || depth > CAMERA_FEEL.pointDistance + 0.4) continue;
      const gap = Math.abs(dx * mz - dz * mx);
      score -= 8 * clamp(0.86 - gap, 0, 1);
    }
    if (score > best) {
      best = score;
      yaw = angle;
    }
  }
  return { index: scorer.index, side: scorer.side, x, z, yaw, kind };
}

/** Giro visual mais curto para a roda do time. A direção tática continua a mesma. */
export function turnToTeam(athlete: Player, focus?: PointHighlight): number {
  const sign = sideSign(athlete.side);
  const { x, z } = athlete.pos;
  const target =
    focus?.index === athlete.index
      ? focus.yaw + sign * 0.23
      : Math.atan2((focus?.x ?? sign * 4.5) - x, (focus?.z ?? 0) - z);
  const delta = target + (sign * Math.PI) / 2;
  return Math.atan2(Math.sin(delta), Math.cos(delta));
}
