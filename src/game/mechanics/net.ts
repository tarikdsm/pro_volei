// Geometria de cruzamento e resposta ao contato com a rede no plano x = 0.
import * as THREE from 'three';
import { COURT, BALL_RADIUS, GRAVITY, NET } from '../../core/constants';
import type { MechanicsCtx } from './context';

export type NetCrossing =
  | { kind: 'none' }
  | { kind: 'net'; t: number; y: number; z: number }
  | { kind: 'cross'; t: number; y: number; z: number }
  | { kind: 'outAntenna'; t: number; y: number; z: number };

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Quando e como a bola cruza o plano da rede (x = 0), dada posição e velocidade atuais.
 * - `none`: não vai cruzar (sem componente horizontal ou cruzamento no passado);
 * - `net`: cruza na faixa de altura/largura da rede (bate na rede);
 * - `cross`: passa por cima, com possível desvio na fita, dentro das antenas;
 * - `outAntenna`: cruza fora do corredor entre as antenas (falta de quem enviou).
 */
export function computeNetCrossing(pos: Vec3, vel: Vec3, gravity = GRAVITY): NetCrossing {
  if (Math.abs(vel.x) < 0.01) return { kind: 'none' };
  const t = -pos.x / vel.x;
  if (t <= 0.005) return { kind: 'none' };
  const y = pos.y + vel.y * t + 0.5 * gravity * t * t;
  const z = pos.z + vel.z * t;
  // corredor legal de cruzamento: as antenas ficam nas linhas laterais (z = ±halfWidth).
  // Qualquer cruzamento acima do chão porém fora desse corredor é falta de "fora da antena".
  const overFloor = y > BALL_RADIUS;
  if (overFloor && Math.abs(z) > COURT.halfWidth) return { kind: 'outAntenna', t, y, z };
  const hitsNet =
    y > BALL_RADIUS &&
    y < COURT.netHeight + BALL_RADIUS * NET.tapeThreshold &&
    Math.abs(z) <= COURT.halfWidth;
  return hitsNet ? { kind: 'net', t, y, z } : { kind: 'cross', t, y, z };
}

/**
 * Ponto analítico onde a bola toca a rede (plano x = 0), para snapar a bola no evento
 * de rede antes de resolvê-lo — evita usar a posição stale do frame anterior.
 */
export function netTouchPoint(cross: { y: number; z: number }): THREE.Vector3 {
  return new THREE.Vector3(0, cross.y, cross.z);
}

/** Se a parte inferior da bola roça a fita, o lance ainda pode atravessar. */
export function clipsTape(y: number): boolean {
  return (
    y >= COURT.netHeight + BALL_RADIUS * NET.tapeThreshold && y < COURT.netHeight + BALL_RADIUS
  );
}

export function outgoingNetVelocity(y: number, velocity: Readonly<Vec3>): THREE.Vector3 {
  const { x, y: vertical, z } = velocity;
  if (!clipsTape(y)) return new THREE.Vector3(-x * NET.rebound, Math.min(vertical, 0.5), z * 0.25);

  // Quanto mais baixa, maior a parcela da energia horizontal absorvida pela fita.
  // Só parte do impulso perdido volta como elevação. Mantém o sinal de travessia.
  const depth = (COURT.netHeight + BALL_RADIUS - y) / (BALL_RADIUS * (1 - NET.tapeThreshold));
  return new THREE.Vector3(
    x * (1 - NET.loss * depth),
    vertical * (1 - 0.73 * depth) + Math.abs(x) * NET.lift * depth,
    z * (1 - 0.32 * depth),
  );
}

export function resolveNetImpact(
  ctx: Pick<MechanicsCtx, 'ball' | 'rally' | 'hooks'>,
  tick: number,
): 'serve-fault' | 'live' | 'tape' {
  const { ball, rally, hooks } = ctx;
  if (rally.netEventPoint) ball.pos.copy(rally.netEventPoint);
  rally.netEventPoint = null;
  const tape = clipsTape(ball.pos.y);
  hooks.netImpact?.(ball.pos, ball.vel.x, tick);
  hooks.audio.netTouch();
  hooks.camera.addShake(tape ? 0.1 : 0.2);
  ball.launch(ball.pos, outgoingNetVelocity(ball.pos.y, ball.vel));
  if (tape) return 'tape';
  return rally.lastKind === 'serve' ? 'serve-fault' : 'live';
}
