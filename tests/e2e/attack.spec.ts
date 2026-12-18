import { expect, test } from '@playwright/test';
import {
  collectBrowserProblems,
  expectNoBrowserProblems,
  readActionSnapshot,
  readCameraFrame,
} from './gameHarness';

test('treino contínuo mostra o destino, aproxima por trás e registra a cortada', async ({
  page,
}, info) => {
  const errors = collectBrowserProblems(page);
  await page.goto('/?debug=1&tier=0&seed=13');
  await page.getByRole('button', { name: 'TREINO', exact: true }).click();
  await page.keyboard.down('ArrowLeft');
  const guide = page.locator('#play-guide');
  await expect(guide.locator('.recipient')).toContainText('MARINA', { timeout: 20_000 });
  const wide = await readCameraFrame(page);
  expect(wide.position.x).toBeLessThan(-9);
  await expect(guide).toHaveClass(/focus/, { timeout: 20_000 });
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('ArrowRight');
  await guide.locator('.timing.now').waitFor({ timeout: 20_000 });
  await page.keyboard.down('Space');
  await expect(guide.locator('.timing')).toHaveClass(/power/);
  await expect(guide.locator('.wall')).toHaveAttribute('d', /^M/);
  const close = await readCameraFrame(page);
  expect(close.position.x).toBeGreaterThan(wide.position.x);
  expect(close.position.x).toBeLessThan(0);
  await expect
    .poll(async () => (await readActionSnapshot(page)).lastTechnique, { timeout: 20_000 })
    .toBe('power-spike');
  await expect(page.locator('#shot-speed')).toContainText(/ATAQUE\s*\d+ km\/h/);
  await page.keyboard.up('Space');
  await page.keyboard.up('ArrowRight');
  await expectNoBrowserProblems(errors, info);
});

test('o direcional sozinho troca a levantadora e escolhe a atacante, sem interromper o jogo', async ({
  page,
}, info) => {
  const errors = collectBrowserProblems(page);
  await page.goto('/?debug=1&tier=0&seed=10');
  await page.getByRole('button', { name: 'JOGAR', exact: true }).click();
  const waitForName = (phase: string, name: string) =>
    page.waitForFunction(
      ({ phase, name }) => {
        const label = document.querySelector<HTMLElement>(
          `#play-guide[data-phase="${phase}"]:not([hidden]) .recipient:not([hidden])`,
        );
        return label?.textContent?.includes(name);
      },
      { phase, name },
      { timeout: 20_000 },
    );
  await waitForName('receive', 'TAINÁ');
  await page.keyboard.down('ArrowLeft');
  await waitForName('receive', 'ISABELA');
  await page.keyboard.up('ArrowLeft');
  const athlete = () =>
    page.evaluate(() => {
      const match = (window as unknown as { __match: import('../../src/game/Match').Match })
        .__match;
      return match.view.guidance().athlete;
    });
  await waitForName('set', '');
  expect(await athlete()).toBe(2);
  await page.keyboard.down('ArrowRight');
  await waitForName('set', 'TAINÁ');
  await page.keyboard.up('ArrowRight');
  await page.locator('#play-guide[data-phase="attack"]').waitFor({ timeout: 20_000 });
  expect(await athlete()).toBe(5);
  expect((await readActionSnapshot(page)).lastTechnique).toBeNull();
  await expectNoBrowserProblems(errors, info);
});

test('a paralela livre destaca a atacante depois que a bola cai', async ({ page }, info) => {
  const problems = collectBrowserProblems(page);
  await page.goto('/?debug=1&tier=0&seed=13');
  await page.locator('#btn-practice').click();
  await page.keyboard.down('ArrowLeft');
  const guide = page.locator('#play-guide');
  await expect(guide.locator('.recipient')).toContainText('MARINA', { timeout: 20000 });
  await page.locator('#play-guide.focus .timing.now').waitFor({ timeout: 20000 });
  await page.keyboard.down('Space');
  await expect(guide).toHaveAttribute('data-risk', 'open');
  await expect(page.locator('#shot-speed')).toContainText('ATAQUE');
  await page.keyboard.up('Space');
  await page.keyboard.up('ArrowLeft');
  await expect(page.locator('#banner.highlight.show')).toContainText(/MARINA\s+·\s+Ataque/);
  await expect(page.locator('#score-main')).toHaveText('1 : 0');
  await expectNoBrowserProblems(problems, info);
});
