import { describe, expect, it, vi } from 'vitest';
import { GamepadInput, padDirection } from './GamepadInput';
import { InputHub } from './InputHub';
import type { TimingFeedbackEvent } from '../../game/feedback/TimingFeedback';

function gamepad(id = 'DualSense Wireless Controller') {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  const axes = [0, 0, 0, 0];
  const playEffect = vi.fn().mockResolvedValue('complete');
  const pad = {
    id,
    connected: true,
    index: 1,
    axes,
    buttons,
    mapping: 'standard',
    vibrationActuator: { playEffect },
  } as unknown as Gamepad;
  const devices: (Gamepad | null)[] = [null, pad];
  const hub = new InputHub();
  const command = vi.fn();
  const adapter = new GamepadInput(hub, command, () => devices);
  return { adapter, command, hub, buttons, axes, devices, pad, playEffect };
}

describe('GamepadInput', () => {
  it('aplica zona morta radial, preserva diagonais e prioriza a cruzeta', () => {
    const { pad, axes, buttons } = gamepad();
    axes[1] = -0.12;
    expect(padDirection(pad)).toEqual({ right: 0, up: 0 });
    axes[0] = 1;
    axes[1] = -1;
    expect(padDirection(pad).right).toBeCloseTo(Math.SQRT1_2);
    expect(padDirection(pad).up).toBeCloseTo(Math.SQRT1_2);
    buttons[14].pressed = true;
    expect(padDirection(pad)).toEqual({ right: -1, up: 0 });
  });

  it.each([
    ['DualSense', 'ps'],
    ['Xbox Series X', 'xbox'],
    ['Xbox Wireless Controller', 'xbox'],
    ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'ps'],
  ])('combina ação e gatilho do %s', (id, layout) => {
    const { adapter, hub, buttons, playEffect } = gamepad(id);
    buttons[0].pressed = true;
    adapter.poll(1, true, true);
    expect(adapter.layout).toBe(layout);
    buttons[7].value = 0.8;
    adapter.poll(2, true, true);
    buttons[0].pressed = false;
    adapter.poll(3, true, true);
    expect(hub.consumeUntil(3).actionEdges.map((e) => e.kind)).toEqual(['press']);
    buttons[7].value = 0;
    adapter.poll(4, true, true);
    expect(hub.consumeUntil(4).actionEdges.map((e) => e.kind)).toEqual(['release']);
    const cue = { context: 'attack', quality: 1 } as TimingFeedbackEvent;
    adapter.timingCue(cue);
    expect(playEffect).toHaveBeenCalledWith(
      'dual-rumble',
      expect.objectContaining({ duration: 108 }),
    );
    adapter.setHaptics(false);
    adapter.timingCue(cue);
    expect(playEffect).toHaveBeenCalledTimes(1);
  });

  it('desconectar durante a carga cancela sem sacar e preserva a direção do teclado', () => {
    const { adapter, hub, buttons, devices } = gamepad();
    hub.setMove('keyboard', { right: 1, up: 0 }, 0);
    buttons[0].pressed = buttons[14].pressed = true;
    adapter.poll(1, true, true);
    expect(hub.consumeUntil(1).screenAxis.right).toBe(-1);
    devices[1] = null;
    adapter.poll(2, true, true);
    expect(hub.consumeUntil(2)).toMatchObject({
      actionDown: false,
      actionEdges: [],
      screenAxis: { right: 1 },
      cancellations: [{ reason: 'disconnect' }],
    });
    expect(adapter.layout).toBeNull();
  });

  it('navega sem alimentar o jogo nem repetir confirmações, pausa e volta sem nova carga', () => {
    const { adapter, hub, buttons, command } = gamepad();
    buttons[12].pressed = true;
    adapter.poll(1, false, true);
    adapter.poll(2, false, true);
    buttons[12].pressed = false;
    buttons[0].pressed = true;
    adapter.poll(3, false, true);
    adapter.poll(4, true, true);
    buttons[9].pressed = true;
    adapter.poll(5, true, true);
    adapter.reset();
    adapter.poll(6, false, true);
    expect(hub.consumeUntil(6)).toMatchObject({ actionEdges: [], screenAxis: { right: 0, up: 0 } });
    expect(command.mock.calls.flat()).toEqual(['up', 'confirm', 'pause']);
  });

  it('continua jogável se a Gamepad API for bloqueada', () => {
    const hub = new InputHub();
    const pad = new GamepadInput(hub, vi.fn(), () => {
      throw new Error('denied');
    });
    expect(() => pad.poll(1, true, true)).not.toThrow();
  });
});
