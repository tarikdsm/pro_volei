import { expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { solveRearFrame } from './solveRearFrame';
import type { CameraFrame } from './CameraFrame';

it('preserva sujeitos e o eixo da quadra nas duas pontas e no ápice do levantamento', () => {
  for (const [width, height] of [
    [1280, 720],
    [844, 390],
    [1024, 768],
    [568, 320],
  ]) {
    for (const z of [-4.45, 0, 4.45]) {
      for (const close of [true, false]) {
        const frame: CameraFrame = {
          ball: { x: close ? -1 : -5, y: close ? 3.5 : 6, z },
          controlled: { x: close ? -1.5 : -7.2, y: 1, z },
          destination: { x: close ? -1 : 8, y: close ? 3 : 1, z: -z },
          bounds: { min: { x: -14, y: 0, z: -8 }, max: { x: 14, y: 10, z: 8 } },
          phase: close ? 'spike' : 'rally',
          contactIn: 0.25,
        };
        const safe = { x: 12, y: 60, width: width - 24, height: height - 112 };
        const { eye, focus } = solveRearFrame(frame, safe, height, 55, close, {
          eye: new Vector3(),
          focus: new Vector3(),
        });
        expect(eye.x).toBeLessThan(frame.controlled!.x);
        expect(eye.z).toBe(focus.z);
        const camera = new PerspectiveCamera(55, width / height, 0.1, 200);
        camera.position.copy(eye);
        camera.lookAt(focus.x, focus.y, focus.z);
        camera.updateMatrixWorld();
        for (const p of [frame.controlled!, frame.ball, frame.destination!]) {
          const ndc = new Vector3().copy(p).project(camera);
          expect(Math.abs(ndc.x) * width).toBeLessThan(safe.width);
          expect(Math.abs(ndc.y) * height).toBeLessThan(safe.height);
        }
      }
    }
  }
});
