import { expect, it } from 'vitest';
import { courtDirection } from './courtDirection';

it('aponta para o alvo sem ganhar velocidade na diagonal e freia na chegada', () => {
  const origin = { x: -5, z: 2 };
  expect(courtDirection(origin, { x: -2, z: -2 })).toEqual({ x: 0.6, z: -0.8 });
  expect(courtDirection(origin, { x: -5.5, z: 2 })).toEqual({ x: -0.5, z: 0 });
  expect(courtDirection(origin, { x: -5.05, z: 2 })).toEqual({ x: 0, z: 0 });
});
