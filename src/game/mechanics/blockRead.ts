import { Vector3 } from 'three';
import { BLOCK, CONTACT, COURT, DIRECT_PLAY } from '../../core/constants';
import { clipsTape } from './net';
import { clamp } from '../../core/math3d';
import type { attackFlight } from './attackFlight';
import type { BlockCrossing } from './block';

/** O bloqueador (posição na rede + altura do pulo) alcança a bola no cruzamento? */
export function blockerReaches(
  blockerX: number,
  blockerZ: number,
  jumpY: number,
  cross: BlockCrossing,
  zReachBonus = 0,
  heightBonus = 0,
): boolean {
  const nearNet = Math.abs(blockerX) < BLOCK.nearNetX;
  const zDist = Math.abs(blockerZ - cross.z);
  if (!nearNet || zDist > BLOCK.zReach + zReachBonus) return false;
  const reach = CONTACT.blockReach + jumpY * BLOCK.jumpReachFactor + heightBonus;
  return cross.y <= reach;
}

/** Com a dupla comprometida, só os dedos e o raio da bola ampliam a área de contato. */
export function wallReaches(x: number, z: number, jumpY: number, cross: BlockCrossing): boolean {
  return (
    Math.abs(x) <= DIRECT_PLAY.blockDepth &&
    jumpY > 0 &&
    Math.abs(z - cross.z) <= DIRECT_PLAY.handSpan &&
    cross.y <= DIRECT_PLAY.handHeight + jumpY
  );
}

/** A CPU lê o levantamento uma só vez, antes de a atacante poder mirar. A dupla
 * fecha a paralela ou a diagonal nas pontas. No meio, protege um dos dois ângulos. */
export function blockReadZ(z: number, roll: number): number {
  const middle = Math.abs(z) < 1;
  const shift = middle
    ? (roll < 0.5 ? -1 : 1) * DIRECT_PLAY.protectMiddle
    : Math.sign(z) * (roll < 0.5 ? DIRECT_PLAY.protectLine : -DIRECT_PLAY.protectCross);
  const edge = COURT.halfWidth - DIRECT_PLAY.handSpan;
  return clamp(z + shift, -edge, edge);
}

/** O vão entre duas mãos sobrepostas continua fechado. Só uma borda livre pode desviar. */
export function isGlance(offset: number, speed: number, count: number): boolean {
  const gap = DIRECT_PLAY.handSpan - Math.abs(offset);
  return (
    count === 1 && speed >= DIRECT_PLAY.toolSpeed && gap >= -1e-9 && gap < DIRECT_PLAY.fingerBand
  );
}

export function glanceVelocity(speed: number, offset: number): Vector3 {
  const d = DIRECT_PLAY.deflection;
  return new Vector3(
    speed * d.forward,
    speed * d.rise,
    Math.sign(offset) * Math.min(d.maxSpeed, speed * d.lateral),
  );
}

export function attackRisk(
  flight: ReturnType<typeof attackFlight>,
  wall: readonly Readonly<{ x: number; y: number; z: number }>[],
): 'open' | 'net' | 'tape' | 'edge' | 'block' {
  const cross = flight.crossing;
  if (cross.kind === 'net') return 'net';
  if (cross.kind !== 'cross') return 'open';
  let count = 0;
  let offset = 0;
  for (const p of wall) {
    if (wallReaches(p.x, p.z, p.y, cross)) {
      count++;
      offset = cross.z - p.z;
    }
  }
  if (!count) return clipsTape(cross.y) ? 'tape' : 'open';
  return isGlance(offset, Math.hypot(flight.v0.x, flight.v0.z), count) ? 'edge' : 'block';
}
