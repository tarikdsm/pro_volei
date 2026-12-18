import { Vector3 } from 'three';
import { BALL_RADIUS, DIRECT_PLAY, GRAVITY } from '../../core/constants';
import { ballisticArc, ballisticDrive, clamp, lerp } from '../../core/math3d';
import type { ActionTechnique } from '../control/ActionIntent';
import { computeNetCrossing } from './net';

export interface Shot {
  readonly technique: ActionTechnique;
  readonly power: number;
  readonly precision: number;
}

/** Mesma trajetória para a prévia e o contato. O desvio de execução só entra no alvo final. */
export function attackFlight(
  origin: Vector3,
  aim: Readonly<{ x: number; z: number }>,
  shot: Shot,
  quality: number,
) {
  const target = new Vector3(aim.x, BALL_RADIUS, aim.z);
  const power = shot.technique === 'power-spike';
  const tip = shot.technique === 'tip';
  // Aproximação do efeito Magnus por aceleração vertical constante durante este voo curto.
  const gravity = GRAVITY - (power ? DIRECT_PLAY.topspin * shot.power : 0);
  const strength = power ? shot.power : shot.precision;
  const [low, high] = power ? DIRECT_PLAY.powerSpeed : DIRECT_PLAY.placedSpeed;
  const speed = lerp(low, high, clamp(strength * (0.65 + 0.35 * quality), 0, 1));
  const distance = Math.hypot(target.x - origin.x, target.z - origin.z);
  const driveTime = clamp(distance / speed, ...DIRECT_PLAY.flightTime);
  const { v0, time } = tip
    ? ballisticArc(origin, target, DIRECT_PLAY.tipApex)
    : ballisticDrive(origin, target, driveTime, gravity);
  return { target, v0, time, gravity, crossing: computeNetCrossing(origin, v0, gravity) };
}
