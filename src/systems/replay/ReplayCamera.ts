import { MathUtils, PerspectiveCamera, Vector3 } from 'three';

const screen = new Vector3();
export const ANGLES = ['LATERAL', 'FUNDO', 'REDE'] as const;

/** A câmera de análise é independente da câmera de jogo, inclusive ao arrastar o tempo. */
export function frameReplay(
  camera: PerspectiveCamera,
  view: number,
  ball: Readonly<Vector3>,
  aspect: number,
  side = 1,
): void {
  const { x, y, z } = ball;
  camera.aspect = aspect;
  const h = MathUtils.clamp(0.96 + y * 0.48, 1.15, 5.5);
  let fov = 43;
  if (view === 0) {
    camera.position.set(-2.4, 5.65, 13.6);
    camera.lookAt(x * 0.6, h, z * 0.4);
  } else if (view === 1) {
    camera.position.set(-14.8, 6.4, z * 0.3);
    camera.lookAt(x * 0.68 - 1.8, h, z * 0.69);
  } else {
    // Fica na mesma ponta da batida. A lateral não se inverte quando a bola cruza a quadra.
    camera.position.set(x * 0.62 - 3.6, 3.35, z * 0.16 + side * 6.95);
    camera.lookAt(x * 0.9 + 0.2, 0.28 + y * 0.67, z * 0.91);
    fov = 41;
  }
  camera.fov = Math.min(
    105,
    MathUtils.radToDeg(
      2 * Math.atan(Math.tan(MathUtils.degToRad(fov / 2)) * Math.max(1, 1.5 / aspect)),
    ),
  );
  camera.clearViewOffset();
  camera.updateMatrixWorld();
  const projected = screen.copy(ball).project(camera);
  // Reserva o rodapé dos controles, inclusive no celular em paisagem.
  const shift = MathUtils.clamp(projected.y, -0.42, 0.76) - projected.y;
  if (shift !== 0) camera.setViewOffset(aspect, 1, 0, shift / 2, aspect, 1);
}
