import { test, expect, type Page } from '@playwright/test';
import type { Match } from '../../src/game/Match';
import {
  waitForSpikeCue,
  collectBrowserProblems,
  expectNoBrowserProblems,
  readSimulationClock,
} from './gameHarness';

function pausedState(page: Page) {
  return page.evaluate(() => {
    const { __match: m, __journalHash } = window as unknown as {
      __match: Match;
      __journalHash: string;
    };
    return {
      score: [...m.score],
      hash: __journalHash,
      ball: m.ball.pos.toArray(),
      players: [...m.home.athletes, ...m.away.athletes].map((a) => [
        ...a.pos.toArray(),
        ...a.char.root.position.toArray(),
        ...a.char.root.getObjectByName('handR')!.quaternion.toArray(),
      ]),
    };
  });
}

test('a revisão pausa na batida, aceita busca e troca de ângulo sem mover a partida', async ({
  page,
}, info) => {
  const problems = collectBrowserProblems(page);
  const requests: string[] = [];
  page.on('request', (request) => {
    if (/\/(ReplayViewer|arquibancada)/.test(request.url())) requests.push(request.url());
  });
  await page.goto('/?debug=1&tier=0&seed=13');
  await expect(page.locator('#btn-practice')).toBeVisible();
  expect(requests).toEqual([]);
  await page.locator('#btn-practice').click();
  await page.keyboard.down('ArrowLeft');
  await waitForSpikeCue(page);
  expect(requests.filter((url) => url.includes('/ReplayViewer'))).toHaveLength(1);
  expect(requests.filter((url) => url.includes('/arquibancada'))).toHaveLength(1);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('Space');
  await expect(page.locator('#shot-speed')).toContainText('ATAQUE');
  await page.keyboard.up('Space');
  await page.keyboard.press('Escape');
  const open = page.locator('#btn-replay');
  await expect(open).toBeVisible();
  const before = await pausedState(page);
  const { tick } = await readSimulationClock(page);
  await open.click();
  const toggle = page.locator('#replay-toggle');
  const angle = page.locator('#replay-angle');
  const speed = page.locator('#replay-speed');
  const timeline = page.getByRole('slider', { name: 'Tempo do lance' });
  await expect(toggle).toBeFocused();
  await expect(speed).toHaveText('0,5×');
  await page.locator('#replay-hit').click();
  await expect(toggle).toHaveText(/SEGUIR|REPETIR/);
  expect(Number(await timeline.inputValue())).toBeGreaterThan(1);
  for (const label of ['REDE', 'LATERAL', 'FUNDO']) {
    await expect(angle).toHaveText(label);
    await angle.click();
  }
  await timeline.fill('0');
  await expect(page.locator('.replay-clock')).toContainText('0,00 /');
  await speed.click();
  await expect(speed).toHaveText('1×');
  await speed.click();
  await expect(speed).toHaveText('0,25×');
  await toggle.click();
  await expect.poll(async () => Number(await timeline.inputValue())).toBeGreaterThan(0.1);
  await toggle.click();
  await page.setViewportSize({ width: 568, height: 320 });
  expect(
    await page.locator('.replay-buttons').evaluate((row) => row.scrollWidth <= row.clientWidth),
  ).toBe(true);
  expect(await pausedState(page)).toEqual(before);
  expect((await readSimulationClock(page)).tick).toBe(tick);
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await expect(page.locator('#replay')).toHaveCount(0);
  expect(await pausedState(page)).toEqual(before);
  await page.locator('#btn-resume').click();
  await expect.poll(async () => (await readSimulationClock(page)).tick).toBeGreaterThan(tick);
  await expectNoBrowserProblems(problems, info);
});

test('movimento reduzido dispensa a revisão da jogada', async ({ page }) => {
  let moduleRequested = false;
  page.on('request', (request) => {
    if (request.url().includes('/ReplayViewer')) moduleRequested = true;
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug=1&seed=13&tier=0');
  await page.locator('#btn-practice').click();
  await page.locator('#play-guide[data-phase="attack"]').waitFor({ timeout: 20000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('#btn-resume')).toBeVisible();
  await expect(page.locator('#btn-replay')).toHaveCount(0);
  expect(moduleRequested).toBe(false);
});

test('o treino chega à cortada mesmo se a revisão e o panorama estiverem indisponíveis', async ({
  page,
}) => {
  await page.route(/\/(ReplayViewer|arquibancada)/, (route) => route.abort());
  await page.goto('/?debug=1&seed=13&tier=0');
  await page.locator('#btn-practice').click();
  await waitForSpikeCue(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('#btn-resume')).toBeVisible();
  await expect(page.locator('#btn-replay')).toHaveCount(0);
});
