import { afterEach, describe, expect, it, vi } from 'vitest';
import { ArenaTheme } from './ArenaTheme';

function rig() {
  const start = vi.fn();
  const track = { loop: false, loopEnd: 0, connect: vi.fn(), start };
  const fade = vi.fn();
  const ctx = {
    createGain: () => ({ gain: { value: 0, setTargetAtTime: fade }, connect: vi.fn() }),
    currentTime: 4,
    decodeAudioData: vi.fn(async () => ({ duration: 32.05 })),
    createBufferSource: () => track,
  };
  return { theme: new ArenaTheme(ctx as unknown as AudioContext, {} as GainNode), fade, track };
}

afterEach(() => vi.unstubAllGlobals());

describe('tema original da arena', () => {
  it('abaixa no rally, sai na câmera lenta e retorna no replay sem agendar rampas a cada frame', () => {
    const { theme, fade } = rig();
    theme.transition('menu');
    theme.transition('rally');
    theme.transition('rally');
    theme.transition('focus');
    theme.transition('replay');
    const [menu, rally, focus, replay] = fade.mock.calls;
    expect(fade).toHaveBeenCalledTimes(4);
    expect(rally[0]).toBeLessThan(menu[0] / 5);
    expect(focus[0]).toBe(0);
    expect(focus[2]).toBeLessThan(rally[2]);
    expect(replay[0]).toBeGreaterThan(rally[0]);
  });

  it('carrega a faixa local uma vez e remove a sobra do codificador no loop', async () => {
    const { theme, track } = rig();
    const request = vi.fn(async () => new Response('mp3'));
    vi.stubGlobal('fetch', request);
    await Promise.all([theme.start(), theme.start()]);
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0]).toEqual(['./assets/virada.mp3', { cache: 'force-cache' }]);
    expect(track.start).toHaveBeenCalledOnce();
    expect(track.loop).toBe(true);
    expect(track.loopEnd).toBe(32);
  });

  it('preserva a partida se o arquivo ou o codec não estiver disponível', async () => {
    const { theme, track } = rig();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sem cache')));
    await expect(theme.start()).resolves.toBeUndefined();
    expect(track.start).not.toHaveBeenCalled();
  });
});
