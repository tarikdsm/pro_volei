import { ATTACK_ZONES, DIRECT_PLAY } from '../../core/constants';
import type { CourtAxis } from '../../core/input/CameraSpaceMapper';

interface Teammate {
  readonly index: number;
  readonly pos: CourtAxis;
}

/** Favorece o ângulo apontado. Uma margem pequena estabiliza a escolha entre rotas vizinhas. */
export function directionalRecipient<T extends Teammate>(
  teammates: readonly T[],
  passer: T,
  axis: CourtAxis,
  previous?: T,
  target?: CourtAxis,
): T | undefined {
  const magnitude = Math.hypot(axis.x, axis.z);
  const valid =
    previous && previous !== passer && teammates.includes(previous) ? previous : undefined;
  // O ponto do mouse distingue duas colegas alinhadas no mesmo raio.
  if (target) {
    let closest: T | undefined;
    let radius: number = DIRECT_PLAY.cursorRadius;
    for (const candidate of teammates) {
      if (candidate.index === passer.index) continue;
      const distance = Math.hypot(target.x - candidate.pos.x, target.z - candidate.pos.z);
      if (distance < radius) {
        closest = candidate;
        radius = distance;
      }
    }
    if (closest) return closest;
  }
  if (magnitude < DIRECT_PLAY.direction || !Number.isFinite(magnitude)) return valid;

  let choice: T | undefined;
  let best = -1;
  for (const candidate of teammates) {
    if (candidate.index === passer.index) continue;
    const x = candidate.pos.x - passer.pos.x;
    const z = candidate.pos.z - passer.pos.z;
    const distance = Math.hypot(x, z);
    if (distance < 0.1) continue;
    const dot = (x * axis.x + z * axis.z) / (distance * magnitude);
    if (dot < DIRECT_PLAY.minAlignment) continue;
    const score =
      dot -
      distance * DIRECT_PLAY.distanceWeight +
      (candidate === valid ? DIRECT_PLAY.stickiness : 0);
    if (score > best || (score === best && choice && candidate.index < choice.index)) {
      best = score;
      choice = candidate;
    }
  }
  return choice ?? valid;
}

/** Esquerda, frente (meio) e direita. Soltar preserva a escolha até o contato. */
export function attackLane(axis: CourtAxis, current: number, target?: CourtAxis): number {
  if (target) return target.z < ATTACK_ZONES[0] / 2 ? 0 : target.z > ATTACK_ZONES[2] / 2 ? 2 : 1;
  if (Math.abs(axis.z) >= DIRECT_PLAY.direction) return axis.z < 0 ? 0 : 2;
  return axis.x >= DIRECT_PLAY.direction ? 1 : current;
}

/** A atleta escolhida pode correr enquanto o comando fica parado. Recalcular pelo
 * ângulo de várias colegas em movimento faria o nome trocar sozinho no contato. */
export class PassDirection {
  private direction?: CourtAxis;
  private target?: CourtAxis;

  changed(axis: CourtAxis, target?: CourtAxis): boolean {
    const previous = this.direction;
    const pointerMoved = target !== undefined && target !== this.target;
    this.target = target;
    const length = Math.hypot(axis.x, axis.z);
    if (!Number.isFinite(length) || length < DIRECT_PLAY.direction) {
      this.direction = undefined;
      return pointerMoved;
    }
    const x = axis.x / length;
    const z = axis.z / length;
    if (!pointerMoved && previous && previous.x * x + previous.z * z >= DIRECT_PLAY.turnCos) {
      return false;
    }
    this.direction = { x, z };
    return true;
  }
}
