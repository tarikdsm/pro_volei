import { expect, test } from '@playwright/test';
import {
  collectBrowserProblems,
  expectNoBrowserProblems,
  forceActionServeScenario,
  openGameAndStartMatch,
  readActionDown,
  readActionSnapshot,
  readScreenAxis,
} from './gameHarness';

test('controle standard navega no menu, aponta, carrega e cancela ao desconectar', async ({
  page,
}, info) => {
  const errors = collectBrowserProblems(page);
  await page.addInitScript(() => {
    const pad = {
      id: 'DualSense',
      connected: true,
      mapping: 'standard',
      axes: [0, 0],
      index: 0,
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
  });
  await page.goto('/?tier=0&seed=1');
  await expect(page.locator('body')).toHaveAttribute('data-gamepad', 'ps');
  const press = (index: number, down: boolean) =>
    page.evaluate(
      ([button, value]) => {
        (navigator.getGamepads()[0]!.buttons[button] as { pressed: boolean }).pressed =
          Boolean(value);
      },
      [index, Number(down)],
    );
  await press(0, true);
  await expect(page.locator('#menu')).toBeHidden();
  await press(0, false);
  await forceActionServeScenario(page);
  await press(15, true);
  await expect.poll(async () => (await readScreenAxis(page)).right).toBe(1);
  await press(0, true);
  await expect.poll(() => readActionDown(page)).toBe(true);
  await page.evaluate(() => {
    (navigator.getGamepads()[0] as { connected: boolean }).connected = false;
  });
  await expect
    .poll(async () => (await readActionSnapshot(page)).lastCancellation)
    .toBe('disconnect');
  expect(await readActionDown(page)).toBe(false);
  await expect(page.locator('#meter')).toBeVisible();
  await expectNoBrowserProblems(errors, info);
});

test('mouse projeta o cursor no piso e usa o mesmo gesto do saque', async ({ page }, info) => {
  const errors = collectBrowserProblems(page);
  await openGameAndStartMatch(page, { search: '?tier=0&seed=1' });
  await forceActionServeScenario(page);
  await page.mouse.move(640, 400);
  await page.mouse.down();
  await expect.poll(() => readActionDown(page)).toBe(true);
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean(
          (window as typeof window & { __controlFrame?: { courtTarget?: unknown } }).__controlFrame
            ?.courtTarget,
        ),
      ),
    )
    .toBe(true);
  await page.mouse.up();
  await expect.poll(async () => (await readActionSnapshot(page)).lastTechnique).toMatch(/serve/);
  await page.mouse.click(620, 450, { button: 'right' });
  await expect(page.locator('#btn-resume')).toBeVisible();
  await expectNoBrowserProblems(errors, info);
});
