import { describe, expect, it } from 'vitest';
import { attackLane, directionalRecipient, PassDirection } from './directionalPass';

describe('passe ao vivo', () => {
  const passer = { index: 0, pos: { x: -6, z: 0 } };
  const center = { index: 1, pos: { x: -1, z: 0 } };
  const left = { index: 2, pos: { x: -2, z: -3 } };
  const right = { index: 3, pos: { x: -2, z: 3 } };
  const back = { index: 4, pos: { x: -8, z: 0 } };
  const team = [passer, center, left, right, back];

  it('escolhe uma colega real em todas as direções e não a própria passadora', () => {
    expect(directionalRecipient(team, passer, { x: 1, z: 0 })).toBe(center);
    expect(directionalRecipient(team, passer, { x: 0, z: -1 })).toBe(left);
    expect(directionalRecipient(team, passer, { x: 1, z: 1 })).toBe(right);
    expect(directionalRecipient(team, passer, { x: -1, z: 0 })).toBe(back);
    expect(directionalRecipient([passer], passer, { x: 1, z: 0 })).toBeUndefined();
  });

  it('mantém a colega ao soltar, aceita correção e descarta seleção que virou passadora', () => {
    expect(directionalRecipient(team, passer, { x: 0, z: 0 }, right)).toBe(right);
    expect(directionalRecipient(team, passer, { x: 0, z: -1 }, right)).toBe(left);
    expect(directionalRecipient(team, right, { x: 0, z: 0 }, right)).toBeUndefined();
    expect(directionalRecipient(team, passer, { x: 0, z: 0.1 })).toBeUndefined();
  });

  it('o mouse também distingue atletas alinhadas sem tirar a prioridade do direcional longe delas', () => {
    const near = { index: 5, pos: { x: -4, z: 0 } };
    const axis = { x: 1, z: 0 };
    const line = [...team, near];
    expect(directionalRecipient(line, passer, axis, near, { x: -1.3, z: 0.2 })).toBe(center);
    expect(directionalRecipient(line, passer, axis, near, { x: -2.8, z: 0 })).toBe(near);
    expect(directionalRecipient(line, passer, axis, near, passer.pos)).toBe(near);
  });

  it('trava a direção entre dois cruzamentos e permite corrigir ou apontar de novo', () => {
    const aim = new PassDirection();
    const axis = { x: 0, z: 1 };
    expect(aim.changed(axis)).toBe(true);
    expect(aim.changed({ x: 0.02, z: 0.55 })).toBe(false);
    expect(aim.changed({ x: 0.5, z: 0.5 })).toBe(true);
    expect(aim.changed({ x: 0, z: 0 })).toBe(false);
    expect(aim.changed({ x: 0.5, z: 0.5 })).toBe(true);
    expect(aim.changed(axis, right.pos)).toBe(true);
    expect(aim.changed(axis, right.pos)).toBe(false);
    expect(aim.changed(axis, left.pos)).toBe(true);
  });

  it('pode voltar ao meio sem soltar nem abrir um menu', () => {
    expect(attackLane({ x: 1, z: 0 }, 2)).toBe(1);
    expect(attackLane({ x: 0, z: 0 }, 2)).toBe(2);
    expect(attackLane({ x: 0, z: 0 }, 1, { x: -1, z: -2 })).toBe(0);
  });
});
