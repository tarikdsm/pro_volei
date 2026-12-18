import { PerspectiveCamera } from 'three';
import { expect, it } from 'vitest';
import { InputHub } from '../../core/input/InputHub';
import { CursorProjection } from './CursorProjection';

it('projeta no piso, conserva o alvo durante movimento de câmera e cede ao direcional', () => {
  const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 100);
  const cursor = new CursorProjection();
  const hub = new InputHub();
  camera.position.set(-14, 6, 0);
  camera.lookAt(4, 0, 2);
  camera.updateMatrixWorld();
  hub.setCursor({ right: 0, up: 0 }, 1);
  const hit = cursor.project(hub.consumeUntil(1).cursor, camera);
  expect(hit?.x).toBeCloseTo(4);
  expect(hit?.z).toBeCloseTo(2);
  camera.position.z = 1;
  camera.updateMatrixWorld();
  expect(cursor.project(hub.consumeUntil(2).cursor, camera)).toBe(hit);
  hub.setMove('gamepad', { right: 1, up: 0 }, 3);
  expect(cursor.project(hub.consumeUntil(3).cursor, camera)).toBeUndefined();
  hub.setMove('gamepad', { right: 0, up: 0 }, 4);
  expect(hub.consumeUntil(4).cursor).toBeUndefined();
});
