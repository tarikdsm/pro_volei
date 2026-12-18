import { clamp } from '../../core/math3d';
import type { CameraFrame, CameraPoint, ScreenRect } from './CameraFrame';

const DEG = Math.PI / 180;
export interface RearPose {
  eye: { x: number; y: number; z: number };
  focus: { x: number; y: number; z: number };
}

/**
 * Eixo óptico sempre aponta para +X, direita da tela = +Z. Para cada ponto, a distância
 * mínima vem das duas desigualdades de perspectiva no retângulo livre da interface.
 * A translação lateral acompanha a jogada sem nunca girar o eixo do direcional.
 */
export function solveRearFrame(
  frame: CameraFrame,
  safe: ScreenRect,
  height: number,
  fov: number,
  close: boolean,
  out: RearPose,
): RearPose {
  const { ball, controlled, destination } = frame;
  const angle = (close ? 30 : 26) * DEG;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const focal = height / (2 * Math.tan((fov * DEG) / 2));
  const mx = (2 * focal) / Math.max(safe.width, 1);
  const my = (2 * focal) / Math.max(safe.height, 1);
  const lateral = controlled?.z ?? destination?.z ?? ball.z;
  const focus = out.focus;
  focus.x = close ? -0.65 : -2.45;
  focus.y = close ? 1.85 : 1.25 + clamp((ball.y - 3) * 0.13, 0, 0.62);
  focus.z = close
    ? clamp(lateral * 0.76, -3, 3)
    : clamp(lateral * 0.14 + ball.z * 0.055, -0.92, 0.92);

  let distance = close ? 6.7 : 13.4;
  const fit = (p: CameraPoint, radius: number) => {
    const x = p.x - focus.x;
    const y = p.y - focus.y;
    const depth = x * cos - y * sin;
    distance = Math.max(
      distance,
      (Math.abs(p.z - focus.z) + radius) * mx - depth,
      (Math.abs(x * sin + y * cos) + radius) * my - depth,
    );
  };
  fit(ball, 0.32);
  if (controlled) fit(controlled, 0.84);
  if (destination) fit(destination, 0.42);
  if (!close) {
    // As companheiras no fundo precisam permanecer visíveis mesmo com a bola na outra quadra.
    fit({ x: -7.7, y: 0.45, z: focus.z > 0 ? -4.15 : 4.15 }, 0.22);
  } else {
    // A câmera de ataque inclui a linha de fundo adversária para mirar uma paralela longa.
    fit({ x: 9, y: 0, z: focus.z > 0 ? -4.5 : 4.5 }, 0.16);
  }
  out.eye.x = focus.x - distance * cos;
  out.eye.y = focus.y + distance * sin;
  out.eye.z = focus.z;
  return out;
}
