import { expect, test } from '@playwright/test';
import { collectBrowserProblems, expectNoBrowserProblems } from './gameHarness';

test('render de áudio estéreo tem ataque, cauda, panorama e silêncio no canal zerado', async ({
  page,
}, info) => {
  const problems = collectBrowserProblems(page);
  await page.goto('/?debug=1&tier=0');
  const results = await page.evaluate(async () => {
    const modulePath = '/src/core/AudioEngine.ts';
    const { AudioEngine } = (await import(
      /* @vite-ignore */ modulePath
    )) as typeof import('../../src/core/AudioEngine');
    const base = window.AudioContext;
    const rate = 44100;
    async function take(pan: number, effects: number) {
      const ctx = new OfflineAudioContext(2, rate, rate);
      try {
        Object.defineProperty(window, 'AudioContext', {
          configurable: true,
          value: function () {
            return ctx;
          },
        });
        const audio = new AudioEngine({ master: 0.8, effects, crowd: 0, music: 0 });
        audio.init();
        audio.hitHard(pan, 23);
        const buffer = await ctx.startRendering();
        const meter = (ch: number) => {
          const samples = buffer.getChannelData(ch);
          let peak = 0,
            energy = 0,
            tail = 0;
          for (let i = 0; i < samples.length; i++) {
            peak = Math.max(peak, Math.abs(samples[i]));
            energy += samples[i] * samples[i];
            if (i > 0.27 * rate) tail += samples[i] * samples[i];
          }
          return { peak, energy, tail };
        };
        return { left: meter(0), right: meter(1) };
      } finally {
        Object.defineProperty(window, 'AudioContext', { configurable: true, value: base });
      }
    }
    return { left: await take(-0.76, 1), right: await take(0.76, 1), muted: await take(0, 0) };
  });
  expect(results.left.left.energy).toBeGreaterThan(results.left.right.energy * 2);
  expect(results.right.right.energy).toBeGreaterThan(results.right.left.energy * 2);
  expect(results.left.left.peak).toBeGreaterThan(0.1);
  expect(results.left.left.peak).toBeLessThan(1);
  expect(results.right.right.tail).toBeGreaterThan(0.00001);
  expect(results.muted.left.peak + results.muted.right.peak).toBeLessThan(0.000001);
  console.info('AUDIO_MIX', JSON.stringify(results));
  await expectNoBrowserProblems(problems, info);
});

test('a trilha respeita a troca de aba e a pausa manual', async ({ page }, info) => {
  const problems = collectBrowserProblems(page);
  await page.addInitScript(() => {
    const Base = window.AudioContext;
    window.AudioContext = class extends Base {
      constructor(options?: AudioContextOptions) {
        super(options);
        Object.defineProperty(window, 'audioState', { get: () => this.state });
      }
    };
  });
  const state = () =>
    page.evaluate(() => (window as typeof window & { audioState?: string }).audioState);
  const visibility = (value: DocumentVisibilityState) =>
    page.evaluate((visible) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: visible });
      document.dispatchEvent(new Event('visibilitychange'));
    }, value);
  await page.goto('/?debug=1&tier=0&seed=1');
  await expect(page.locator('#btn-start')).toBeVisible();
  expect(await state()).toBeUndefined();
  const track = page.waitForResponse((res) => res.url().endsWith('/assets/virada.mp3'));
  await page.locator('#btn-start').click();
  expect((await track).ok()).toBe(true);
  await expect.poll(state).toBe('running');
  await visibility('hidden');
  await expect.poll(state).toBe('suspended');
  await visibility('visible');
  await expect.poll(state).toBe('running');
  await page.keyboard.press('Escape');
  await expect(page.locator('#btn-resume')).toBeVisible();
  await expect.poll(state).toBe('suspended');
  await visibility('hidden');
  await visibility('visible');
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  expect(await state()).toBe('suspended');
  await page.locator('#btn-resume').click();
  await expect.poll(state).toBe('running');
  await expectNoBrowserProblems(problems, info);
});
