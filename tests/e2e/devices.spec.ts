import { expect, test, type Page } from '@playwright/test';
import {
  waitForSpikeCue,
  collectBrowserProblems,
  expectNoBrowserProblems,
  forceActionServeScenario,
  openGameAndStartMatch,
  readActionDown,
  readActionSnapshot,
  readScreenAxis,
  waitForRecipient,
} from './gameHarness';

async function controller(page: Page, id: string) {
  await page.addInitScript((id) => {
    const pad = {
      id,
      connected: true,
      mapping: 'standard',
      axes: [0, 0],
      index: 0,
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
      vibrationActuator: {
        playEffect: async (kind: string, params: { duration: number }) => {
          document.documentElement.dataset.feedback = `${kind}/${params.duration}`;
          return 'complete';
        },
      },
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
  }, id);
  return {
    button: (index: number, value: number) =>
      page.evaluate(
        ([i, v]) => {
          (navigator.getGamepads()[0]!.buttons[i] as { value: number }).value = v;
        },
        [index, value],
      ),
    axis: (x: number, y = 0) =>
      page.evaluate(
        ([x, y]) => {
          const axes = navigator.getGamepads()[0]!.axes as number[];
          axes[0] = x;
          axes[1] = y;
        },
        [x, y],
      ),
  };
}

test('controle standard navega no menu, aponta, carrega e cancela ao desconectar', async ({
  page,
}, info) => {
  const errors = collectBrowserProblems(page);
  const { button } = await controller(page, 'DualSense');
  await page.goto('/?tier=0&seed=1');
  await expect(page.locator('body')).toHaveAttribute('data-gamepad', 'ps');
  await button(0, 1);
  await expect(page.locator('#menu')).toBeHidden();
  await button(0, 0);
  await forceActionServeScenario(page);
  await button(15, 1);
  await expect.poll(async () => (await readScreenAxis(page)).right).toBe(1);
  await button(0, 1);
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

test('controle Xbox usa o analógico, RT no saque e Menu para pausar e voltar', async ({
  page,
}, info) => {
  const errors = collectBrowserProblems(page);
  const { button, axis } = await controller(page, 'Xbox Wireless Controller');
  await page.goto('/?tier=0&debug=1&seed=1');
  await expect(page.locator('.device-strip .xbox')).toBeVisible();
  await expect(page.locator('.device-strip .ps')).toBeHidden();
  await button(0, 1);
  await expect(page.locator('#menu')).toBeHidden();
  await button(0, 0);
  await forceActionServeScenario(page);
  await axis(0.58);
  await expect.poll(async () => (await readScreenAxis(page)).right).toBeCloseTo(0.488, 2);
  await button(7, 0.8);
  await expect.poll(async () => (await readActionSnapshot(page)).charge).toBeGreaterThan(0.45);
  await button(7, 0);
  await expect.poll(async () => (await readActionSnapshot(page)).lastTechnique).toBe('power-serve');
  await button(9, 1);
  await expect(page.locator('#btn-resume')).toBeVisible();
  await button(9, 0);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await button(9, 1);
  await expect(page.locator('#menu')).toBeHidden();
  await button(9, 0);
  await expectNoBrowserProblems(errors, info);
});

test('teclado acessa o guia, retorna com foco e aciona a opção com Espaço', async ({ page }) => {
  await page.goto('/?tier=0');
  await page.keyboard.press('End');
  await expect(page.locator('#btn-controls')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('.controls-panel')).toContainText('Cortada');
  await page.keyboard.press('Escape');
  await expect(page.locator('#btn-controls')).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('Space');
  await expect(page.locator('#opt-diff button').first()).toHaveAttribute('aria-pressed', 'true');
});

test('guia em janela baixa rola com a cruzeta e o teclado sem perder o botão de voltar', async ({
  page,
}) => {
  const { button } = await controller(page, 'Xbox');
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?tier=0');
  await page.locator('#btn-controls').click();
  const guide = page.locator('.guide-scroll');
  const back = page.locator('#btn-controls-back');
  await expect(back).toBeInViewport({ ratio: 1 });
  const start = await back.boundingBox();
  const offset = () => guide.evaluate((el) => el.scrollTop);
  await button(13, 1);
  await expect.poll(offset).toBeGreaterThan(0);
  await button(13, 0);
  await page.keyboard.press('Home');
  await expect.poll(offset).toBe(0);
  await page.keyboard.press('End');
  await expect(guide.locator('li').last()).toBeInViewport();
  expect(await back.boundingBox()).toEqual(start);
  await button(1, 1);
  await expect(page.locator('#btn-controls')).toBeFocused();
  await button(1, 0);
});

test('DualSense conduz a recepção e o levantamento e finaliza com R2 e vibração', async ({
  page,
}, info) => {
  const errors = collectBrowserProblems(page);
  const { button, axis } = await controller(page, 'DualSense Wireless Controller');
  await page.goto('/?tier=0&debug=1&seed=10');
  await expect(page.locator('.device-strip .ps')).toBeVisible();
  await button(0, 1);
  await expect(page.locator('#menu')).toBeHidden();
  await button(0, 0);
  const guide = page.locator('#play-guide');
  await waitForRecipient(page, 'receive', 'TAINÁ');
  await button(14, 1);
  await waitForRecipient(page, 'receive', 'ISABELA');
  await button(14, 0);
  await waitForRecipient(page, 'set', '');
  await axis(0.92);
  await waitForRecipient(page, 'set', 'TAINÁ');
  await axis(0);
  await waitForSpikeCue(page);
  expect(await page.locator('#score-main').textContent()).toBe('0 : 0');
  expect((await readActionSnapshot(page)).lastTechnique).toBeNull();
  await axis(-0.91);
  await button(7, 0.95);
  await expect(guide.locator('.timing')).toHaveClass(/power/);
  await expect(page.locator('#shot-speed')).toContainText('ATAQUE');
  await button(7, 0);
  await axis(0);
  expect((await readActionSnapshot(page)).lastTechnique).toBe('power-spike');
  await expect(page.locator('html')).toHaveAttribute('data-feedback', 'dual-rumble/108');
  await expectNoBrowserProblems(errors, info);
});

test('mouse indica a ponta e muda o alvo da cortada durante a aproximação', async ({
  page,
}, info) => {
  const errors = collectBrowserProblems(page);
  await page.goto('/?tier=0&debug=1&seed=13');
  await page.locator('#btn-practice').click();
  const { width, height } = page.viewportSize()!;
  const point = (x: number, y: number) => page.mouse.move(width * x, height * y);
  await point(0.27, 0.54);
  const guide = page.locator('#play-guide');
  await expect(guide.locator('.recipient:visible')).toContainText('MARINA', { timeout: 20000 });
  await page.waitForFunction(
    () => document.querySelector('#play-guide')?.getAttribute('data-phase') === 'attack',
  );
  const target = () =>
    page.evaluate(() => {
      const { __match: match } = window as unknown as {
        __match: import('../../src/game/Match').Match;
      };
      return match.view.guidance().attack?.flight.target.z;
    });
  await point(0.64, 0.42);
  await expect.poll(target).toBeGreaterThan(1);
  await waitForSpikeCue(page);
  await page.mouse.down();
  await point(0.33, 0.41);
  await expect.poll(target).toBeLessThan(-1);
  await expect(page.locator('#shot-speed')).toContainText('ATAQUE');
  await page.mouse.up();
  expect((await readActionSnapshot(page)).lastTechnique).toBe('power-spike');
  await expectNoBrowserProblems(errors, info);
});

test.describe('notebook com tela sensível ao toque', () => {
  test.use({ hasTouch: true });
  test('abre como desktop e alterna entre o primeiro toque e o mouse sobre o direcional', async ({
    page,
  }, info) => {
    const errors = collectBrowserProblems(page);
    await page.addInitScript(() => {
      const media = window.matchMedia.bind(window);
      window.matchMedia = (query: string) => {
        const result = media(query);
        if (query === '(pointer: fine)' || query === '(pointer: coarse)')
          Object.defineProperty(result, 'matches', { value: query === '(pointer: fine)' });
        return result;
      };
    });
    await page.goto('/?tier=0&debug=1&seed=1');
    await expect(page.locator('#btn-start')).toBeVisible();
    await page.locator('#btn-start').click();
    const stick = page.locator('#tc-stick');
    await expect(stick).toBeHidden();
    const box = await page.locator('#tc-move-zone').boundingBox();
    if (!box) throw new Error('Falta a área do direcional');
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + 60, y, id: 1 }],
    });
    await expect(stick).toBeVisible();
    await expect.poll(async () => (await readScreenAxis(page)).right).toBeGreaterThan(0.8);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.mouse.move(x, y);
    await page.mouse.down();
    await expect(stick).toBeHidden();
    await expect.poll(() => readActionDown(page)).toBe(true);
    expect((await readScreenAxis(page)).right).toBe(0);
    await page.mouse.up();
    await page.mouse.click(x, y, { button: 'right' });
    await expect(page.locator('#btn-resume')).toBeVisible();
    await expectNoBrowserProblems(errors, info);
  });
});

test('controle sem permissão de áudio oferece desbloqueio e não dispara ação no clique', async ({
  page,
}) => {
  const { button } = await controller(page, 'Xbox');
  await page.addInitScript(() => {
    const Base = window.AudioContext;
    let unlocked = false;
    document.addEventListener(
      'pointerdown',
      () => {
        unlocked = true;
      },
      true,
    );
    window.AudioContext = class extends Base {
      get state(): AudioContextState {
        return unlocked ? super.state : 'suspended';
      }
      resume() {
        return unlocked ? super.resume() : Promise.resolve();
      }
    };
  });
  await page.goto('/?tier=0&debug=1&seed=1');
  await expect(page.locator('.device-strip .xbox')).toBeVisible();
  await button(0, 1);
  await expect(page.locator('#menu')).toBeHidden();
  await button(0, 0);
  const unlock = page.getByRole('button', { name: 'Ativar som' });
  await unlock.click();
  await expect(unlock).toBeHidden();
  expect(await readActionDown(page)).toBe(false);
  expect((await readActionSnapshot(page)).lastTechnique).toBeNull();
});
