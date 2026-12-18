import {
  Bone,
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  SkinnedMesh,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { REPLAY } from '../../core/constants';
import { ReplayTape } from './ReplayTape';
import { ANGLES, frameReplay } from './ReplayCamera';

describe('replay em memória', () => {
  it('interpola expressões sem deixar o sorriso da comemoração no lance', () => {
    const mesh = new SkinnedMesh();
    const weights = [0, 1];
    mesh.morphTargetInfluences = weights;
    const tape = new ReplayTape([mesh], []);
    tape.capture('rally', 1);
    weights[0] = 1;
    weights[1] = 0;
    tape.capture('point', 1.5);
    tape.present(0.125, () => expect(weights).toEqual([0.25, 0.75]));
    expect(weights).toEqual([1, 0]);
  });

  it('interpola poses, bola e sombras sem alterar o quadro que ficou na pausa', () => {
    const root = new Group();
    const hand = new Bone();
    const shadow = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 1);
    root.add(hand, shadow);
    const marker = new Group();
    const tape = new ReplayTape([root], [marker]);
    tape.capture('rally', 1);
    root.position.x = 2;
    root.scale.y = 2;
    hand.rotation.z = Math.PI * 0.5;
    shadow.setMatrixAt(0, new Matrix4().makeTranslation(2, 0, 0));
    tape.capture('rally', 1.5);
    root.position.x = 5;
    const rotation = hand.quaternion.clone();
    const m = new Matrix4();
    tape.present(0.25, () => {
      expect(root.position.x).toBeCloseTo(1);
      expect(root.scale.y).toBeCloseTo(1.5);
      expect(hand.rotation.z).toBeCloseTo(Math.PI * 0.25);
      expect(marker.visible).toBe(false);
      shadow.getMatrixAt(0, m);
      expect(m.elements[12]).toBeCloseTo(1);
    });
    expect(() =>
      tape.present(0, () => {
        throw new Error('simulando perda de contexto');
      }),
    ).toThrow();
    expect(root.position.x).toBe(5);
    expect(hand.quaternion.equals(rotation)).toBe(true);
    expect(marker.visible).toBe(true);
    shadow.getMatrixAt(0, m);
    expect(m.elements[12]).toBe(2);
  });

  it('limita a memória, retém o último lance no intervalo e separa os ralis', () => {
    const ball = new Group();
    const actors = Array.from({ length: 12 }, () => {
      const actor = new Group();
      for (let i = 0; i < 22; i++) actor.add(new Bone());
      return actor;
    });
    const tape = new ReplayTape([ball, ...actors], []);
    tape.capture('servePrep', 0);
    expect(tape.duration).toBe(0);
    for (let i = 0; i <= 60 * 60; i++) {
      ball.position.x = i / 60;
      tape.capture('rally', i / 60);
    }
    expect(tape.bytes).toBeLessThan(3 * 1024 * 1024);
    expect(tape.duration).toBeCloseTo(REPLAY.seconds);
    tape.present(-1, () => expect(ball.position.x).toBeCloseTo(60 - REPLAY.seconds));
    tape.present(120, () => expect(ball.position.x).toBeCloseTo(60));
    tape.capture('point', 60.02);
    tape.capture('point', 60.4);
    tape.capture('servePrep', 64);
    expect(tape.duration).toBeGreaterThan(REPLAY.seconds - 0.1);
    tape.capture('rally', 66);
    expect(tape.duration).toBe(0);
    tape.capture('rally', 66.1);
    expect(tape.duration).toBeCloseTo(0.1);
    tape.clear();
    expect(tape.duration).toBe(0);
  });

  it.each(ANGLES)('mantém a bola no enquadramento %s', (angle) => {
    for (const aspect of [4 / 3, 16 / 9, 844 / 390, 390 / 844]) {
      const camera = new PerspectiveCamera();
      for (const x of [-9.7, -4, 0, 4, 9.7])
        for (const y of [0.11, 3, 6.5])
          for (const z of [-4.5, 0, 4.5]) {
            const p = new Vector3(x, y, z);
            frameReplay(camera, ANGLES.indexOf(angle), p, aspect);
            camera.updateMatrixWorld();
            const projected = p.clone().project(camera);
            expect(projected.y).toBeGreaterThanOrEqual(-0.43);
            expect(
              Math.max(Math.abs(projected.x), Math.abs(projected.y)),
              JSON.stringify({ x, y, z, aspect, projected }),
            ).toBeLessThan(0.94);
          }
    }
  });
});

it('amostra a batida fora da cadência, apaga a marca expirada e não a leva ao próximo ponto', () => {
  const tape = new ReplayTape([new Group()], []);
  tape.capture('rally', 1);
  tape.markStrike(-3);
  tape.capture('rally', 1 + 1 / 60);
  expect(tape.strikeSide).toBe(-1);
  expect(tape.strike).toBeCloseTo(1 / 60);
  tape.capture('rally', 2);
  expect(tape.strike).toBeCloseTo(1 / 60);
  tape.capture('rally', 10);
  expect(tape.strike).toBeUndefined();
  tape.markStrike();
  tape.capture('rally', 10.1);
  tape.capture('point', 10.2);
  expect(tape.strike).toBeCloseTo(0.1);
  tape.capture('servePrep', 12);
  tape.capture('rally', 13);
  expect(tape.strike).toBeUndefined();
});
