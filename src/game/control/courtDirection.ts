import type { CourtAxis } from '../../core/input/CameraSpaceMapper';

/** Deslocamento até o ponto apontado, com freio dentro do último metro. */
export function courtDirection(from: CourtAxis, to: CourtAxis): CourtAxis {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  if (!Number.isFinite(length) || length < 0.08) return { x: 0, z: 0 };
  return { x: dx / Math.max(1, length), z: dz / Math.max(1, length) };
}
