import { PLAYER } from '../../core/constants';

/** Trajetória vertical sob gravidade constante, também nos subpassos de contato. */
export function jumpHeight(y: number, velocity: number, seconds: number): number {
  return Math.max(0, y + (velocity + 0.5 * PLAYER.jumpGravity * seconds) * seconds);
}

interface TimedJump {
  readonly jumpIn: number;
  readonly jumped: boolean;
  readonly athlete: { readonly jumpY: number; readonly jumpSpeed: number };
}

/** A mesma leitura serve à mira no ar e à decisão física do desvio. */
export function projectedJump(block: TimedJump, seconds: number): number {
  if (!block.jumped) return jumpHeight(0, PLAYER.blockJumpVel, Math.max(0, seconds - block.jumpIn));
  return jumpHeight(block.athlete.jumpY, block.athlete.jumpSpeed, seconds);
}
