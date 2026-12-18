import { expect, test } from '@playwright/test';
import {
  waitForSpikeCue,
  collectBrowserProblems,
  expectNoBrowserProblems,
  readActionSnapshot,
  readCameraFrame,
  waitForRecipient,
} from './gameHarness';

test('treino contínuo mostra o destino, aproxima por trás e registra a cortada', async ({
  page,
}, info) => {
  const errors = collectBrowserProblems(page);
  await page.goto('/?debug=1&tier=0&seed=13');
  await page.getByRole('button', { name: 'TREINO', exact: true }).click();
  await expect(page.locator('#score-sets')).toHaveText('TREINO · 5 PTS');
  await page.keyboard.down('ArrowLeft');
  const guide = page.locator('#play-guide');
  await expect(guide.locator('.recipient')).toContainText('MARINA', { timeout: 20_000 });
  const wide = await readCameraFrame(page);
  expect(wide.position.x).toBeLessThan(-9);
  await expect(guide).toHaveClass(/focus/, { timeout: 20_000 });
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('ArrowRight');
  await waitForSpikeCue(page);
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
  await waitForRecipient(page, 'receive', 'TAINÁ');
  await page.keyboard.down('ArrowLeft');
  await waitForRecipient(page, 'receive', 'ISABELA');
  await page.keyboard.up('ArrowLeft');
  const athlete = () =>
    page.evaluate(() => {
      const match = (window as unknown as { __match: import('../../src/game/Match').Match })
        .__match;
      return match.view.guidance().athlete;
    });
  await waitForRecipient(page, 'set', '');
  expect(await athlete()).toBe(2);
  await page.keyboard.down('ArrowRight');
  await waitForRecipient(page, 'set', 'TAINÁ');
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
  await waitForSpikeCue(page);
  await page.keyboard.down('Space');
  await expect(guide).toHaveAttribute('data-risk', 'open');
  await expect(page.locator('#shot-speed')).toContainText('ATAQUE');
  await page.keyboard.up('Space');
  await page.keyboard.up('ArrowLeft');
  await expect(page.locator('#banner.highlight.show')).toContainText(/MARINA\s+·\s+Ataque/);
  await expect(page.locator('#score-main')).toHaveText('1 : 0');
  await expectNoBrowserProblems(problems, info);
});

test('conclui o treino, mostra alvos e pontos reais e começa outra sessão limpa', async ({
  page,
}, info) => {
  const problems = collectBrowserProblems(page);
  await page.goto('/?debug=1&tier=0&seed=13');
  await page.locator('#btn-practice').click();
  // Conclui uma série de verdade no mesmo Match. Só a apresentação entre ticks é dispensada.
  const points = await page.evaluate(() => {
    const { __match: game, __simulationClock } = window as unknown as {
      __match: import('../../src/game/Match').Match;
      __simulationClock: { tick: number };
    };
    let down = false;
    const first = __simulationClock.tick;
    for (let tick = first + 1; tick <= first + 36000 && game.state !== 'matchEnd'; tick++) {
      const mode = game.view.guidance().mode;
      const fire = mode === 'attack' && (game.cameraFrameSnapshot().contactIn ?? 2) < 0.267;
      const change = fire !== down;
      down = fire;
      const time = (tick * 1000) / 60;
      const direction = game.score[0] % 2 === 1 ? 1 : -1;
      game.update(1 / 60, {
        simulationTick: tick,
        sampledAtMs: time,
        actionDown: down,
        cancellations: [],
        actionEdges: change
          ? [{ kind: down ? 'press' : 'release', source: 'keyboard', atMs: time, sequence: tick }]
          : [],
        screenAxis: { right: direction, up: 0 },
        courtAxis: { x: 0, z: direction },
      });
    }
    return game.score.join(' × ');
  });
  const result = page.locator('.training-result');
  await expect(result.locator('.tagline')).toContainText(points);
  await expect(result.locator('.stats')).toContainText('aproveitamento');
  const map = result.locator('.attack-map');
  await expect(map).toBeVisible();
  const count = Number(await result.locator('.stats span').first().textContent());
  expect(count).toBeGreaterThanOrEqual(5);
  expect(
    await map
      .locator('[data-count]')
      .evaluateAll((gs) => gs.reduce((n, g) => n + Number(g.getAttribute('data-count')), 0)),
  ).toBe(count);
  const next = result.getByRole('button', { name: 'Próximo ataque' });
  const prev = result.getByRole('button', { name: 'Ataque anterior' });
  await next.click();
  await expect(map.locator('[data-count]')).toHaveCount(1);
  await expect(result.locator('output')).toContainText(`1/${count} · `);
  await expect(result.locator('.selected')).toHaveCount(1);
  await prev.click();
  await expect(result.locator('output')).toHaveText('Todos');
  await prev.click();
  await expect(result.locator('output')).toContainText(`${count}/${count} · `);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(page.locator('#btn-again')).toBeInViewport();
  await expect(page.locator('#btn-end-menu')).toBeInViewport();
  expect(await result.evaluate((p) => p.scrollWidth <= p.clientWidth)).toBe(true);
  await page.locator('#btn-again').click();
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#score-main')).toHaveText('0 : 0');
  await expectNoBrowserProblems(problems, info);
});
