import { test, expect } from '@playwright/test';
import {
  collectBrowserProblems,
  expectNoBrowserProblems,
  readSimulationClock,
} from './gameHarness';

test('visual permite ver as duas equipes e girar uma atleta sem iniciar a partida', async ({
  page,
}, info) => {
  const problems = collectBrowserProblems(page);
  await page.goto('/?debug=1&seed=10');
  await page.locator('#btn-cosmetics').click();
  const before = await readSimulationClock(page);
  const save = () => page.evaluate(() => localStorage.getItem('pro-volei.save.v1'));
  const initial = await save();
  await page.locator('#btn-roster').click();
  const name = page.locator('.roster-info h1');
  await expect(name).toHaveText('ELISA');
  await expect(page.locator('#roster-next')).toBeFocused();
  await page.locator('#roster-prev').click();
  await expect(name).toHaveText('BRUNA');
  await expect(page.locator('.roster-team')).toContainText('ADVERSÁRIAS');
  await page.locator('#roster-zoom').click();
  await expect(page.locator('#roster-zoom')).toHaveText('CORPO');
  await page.locator('#roster-pose').click();
  await expect(page.locator('#roster-pose')).toHaveText('BASE');
  await page.locator('#roster-turn').click();
  await page.locator('#roster-next').click();
  await expect(name).toHaveText('ELISA');
  await page.keyboard.press('Escape');
  await expect(page.locator('#btn-roster')).toBeFocused();
  await expect(page.locator('.roster-view')).toHaveCount(0);
  expect((await readSimulationClock(page)).tick).toBe(before.tick);
  expect(await save()).toEqual(initial);
  await page.locator('#btn-cosmetics-back').click();
  await page.locator('#btn-practice').click();
  await expect(page.locator('#score-sets')).toHaveText('TREINO · 5 PTS');
  await expect
    .poll(async () => (await readSimulationClock(page)).tick)
    .toBeGreaterThan(before.tick);
  await expectNoBrowserProblems(problems, info);
});
