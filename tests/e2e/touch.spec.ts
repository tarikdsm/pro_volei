import { expect, test } from '@playwright/test';
import {
  waitForSpikeCue,
  collectBrowserProblems,
  expectNoBrowserProblems,
  forceActionServeScenario,
  forceMatchEnd,
  openWithTouch,
  readActionSnapshot,
  readActionDown,
  readScreenAxis,
  readSimulationClock,
} from './gameHarness';

test('portrait pausa com a área de menu e landscape retoma automaticamente', async ({
  page,
}, testInfo) => {
  const browserProblems = collectBrowserProblems(page);
  // portrait ANTES do goto: sem autostart — a primeira tela é o título normal
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?touch=1&debug=1');

  await expect(page.locator('#menu')).toBeVisible();
  await page.getByRole('button', { name: 'JOGAR' }).click();

  // §7.1: partida em portrait = pausa com área de menu (girar + novo jogo + sair)
  await expect(page.locator('#portrait-break')).toBeVisible();
  await expect(page.locator('#portrait-break')).toContainText('Gire a tela');
  await expect(page.getByRole('button', { name: 'NOVO JOGO' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'SAIR', exact: true })).toBeVisible();
  await expect(page.locator('#touch-controls')).toBeHidden();
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('Space');
  const frozen = await readSimulationClock(page);
  await page.waitForTimeout(350);

  expect((await readSimulationClock(page)).tick).toBe(frozen.tick);

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('#menu')).toBeHidden();
  await expect(page.locator('#touch-controls')).toBeVisible();
  await expect
    .poll(async () => (await readSimulationClock(page)).tick)
    .toBeGreaterThan(frozen.tick);
  await expect.poll(() => readActionDown(page)).toBe(false);
  await expect.poll(async () => Math.hypot(...Object.values(await readScreenAxis(page)))).toBe(0);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('Space');
  await expect(page.locator('#menu')).toBeHidden();

  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toContainText('PAUSA');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#menu')).toContainText('PAUSA'); // pausa explícita vence o gate
  await page.keyboard.down('ArrowLeft');
  await page.keyboard.down('Space');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('#menu')).toContainText('PAUSA');
  await page.getByRole('button', { name: 'CONTINUAR' }).click();
  await expect.poll(() => readActionDown(page)).toBe(false);
  await expect.poll(async () => Math.hypot(...Object.values(await readScreenAxis(page)))).toBe(0);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.up('Space');

  await expectNoBrowserProblems(browserProblems, testInfo);
});

test('primeira abertura em landscape inicia a partida rápida sozinha', async ({
  page,
}, testInfo) => {
  const browserProblems = collectBrowserProblems(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?touch=1&debug=1');

  await expect(page.locator('#menu')).toBeHidden();
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#touch-controls')).toBeVisible();
  const before = await readSimulationClock(page);
  await expect
    .poll(async () => (await readSimulationClock(page)).tick)
    .toBeGreaterThan(before.tick);

  await expectNoBrowserProblems(browserProblems, testInfo);
});

test('fim de partida em landscape conta e relança a revanche sozinha', async ({
  page,
}, testInfo) => {
  const browserProblems = collectBrowserProblems(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?touch=1&debug=1&rematch=1');
  await expect(page.locator('#menu')).toBeHidden(); // autostart

  await forceMatchEnd(page, 0);
  await expect(page.locator('#compact-victory')).toBeVisible();
  await expect(page.locator('#compact-victory')).toContainText('Revanche em');

  // com ?rematch=1 a contagem expira em ~1 s e a partida seguinte entra sozinha
  await expect(page.locator('#compact-victory')).toBeHidden({ timeout: 5000 });
  await expect(page.locator('#hud')).toBeVisible();
  const before = await readSimulationClock(page);
  await expect
    .poll(async () => (await readSimulationClock(page)).tick)
    .toBeGreaterThan(before.tick);

  await expectNoBrowserProblems(browserProblems, testInfo);
});

test('girar durante a contagem cancela a revanche e abre o painel completo', async ({
  page,
}, testInfo) => {
  const browserProblems = collectBrowserProblems(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?touch=1&debug=1&rematch=9');
  await expect(page.locator('#menu')).toBeHidden();

  await forceMatchEnd(page, 1);
  await expect(page.locator('#compact-victory')).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#compact-victory')).toBeHidden();
  await expect(page.locator('#menu')).toContainText('DERROTA');
  await expect(page.getByRole('button', { name: 'JOGAR DE NOVO' })).toBeVisible();

  await expectNoBrowserProblems(browserProblems, testInfo);
});

test('zonas laterais preservam o centro nos viewports mobile obrigatórios', async ({ page }) => {
  for (const viewport of [
    { width: 568, height: 320 },
    { width: 667, height: 375 },
    { width: 844, height: 390 },
    { width: 1024, height: 768 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/?touch=1');

    const action = await page.locator('#tc-action-zone').boundingBox();
    const movement = await page.locator('#tc-move-zone').boundingBox();
    expect(action).not.toBeNull();
    expect(movement).not.toBeNull();
    if (!action || !movement) continue;

    expect(action.x + action.width).toBeLessThanOrEqual(Math.floor(viewport.width / 3) + 1);
    expect(movement.x).toBeGreaterThanOrEqual(viewport.width - Math.floor(viewport.width / 3) - 1);
    expect(
      await page.evaluate(
        ({ x, y }) =>
          document.elementFromPoint(x, y)?.closest('#tc-action-zone, #tc-move-zone')?.id ?? null,
        { x: viewport.width / 2, y: viewport.height * 0.72 },
      ),
    ).toBeNull();

    await page.mouse.move(movement.x + movement.width - 1, movement.y + movement.height - 1);
    await page.mouse.down();
    const stick = await page.locator('#tc-stick').boundingBox();
    const knob = await page.locator('#tc-knob').boundingBox();
    await page.mouse.up();
    expect(stick).not.toBeNull();
    expect(knob).not.toBeNull();
    if (stick) {
      expect(stick.x).toBeGreaterThanOrEqual(movement.x - 1);
      expect(stick.y).toBeGreaterThanOrEqual(movement.y - 1);
      expect(stick.x + stick.width).toBeLessThanOrEqual(movement.x + movement.width + 1);
      expect(stick.y + stick.height).toBeLessThanOrEqual(movement.y + movement.height + 1);
    }
    if (knob) {
      expect(knob.x).toBeGreaterThanOrEqual(movement.x - 1);
      expect(knob.y).toBeGreaterThanOrEqual(movement.y - 1);
      expect(knob.x + knob.width).toBeLessThanOrEqual(movement.x + movement.width + 1);
      expect(knob.y + knob.height).toBeLessThanOrEqual(movement.y + movement.height + 1);
    }
  }
});

test('joystick e ação aceitam dois dedos reais e cancelamento não sintetiza teclado', async ({
  page,
}, testInfo) => {
  const browserProblems = collectBrowserProblems(page);
  await openWithTouch(page);
  await forceActionServeScenario(page);

  const stickBox = await page.locator('#tc-move-zone').boundingBox();
  const actionBox = await page.locator('#tc-action-zone').boundingBox();
  expect(stickBox).not.toBeNull();
  expect(actionBox).not.toBeNull();
  if (!stickBox || !actionBox) return;

  const stick = { x: stickBox.x + stickBox.width / 2, y: stickBox.y + stickBox.height / 2 };
  const action = { x: actionBox.x + actionBox.width / 2, y: actionBox.y + actionBox.height / 2 };
  const cdp = await page.context().newCDPSession(page);

  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { ...stick, id: 1, radiusX: 8, radiusY: 8 },
      { ...action, id: 2, radiusX: 8, radiusY: 8 },
    ],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: stick.x + 44, y: stick.y - 18, id: 1, radiusX: 8, radiusY: 8 },
      { ...action, id: 2, radiusX: 8, radiusY: 8 },
    ],
  });

  await expect(page.locator('#tc-action')).toHaveClass(/pressed/);
  await expect(page.locator('#tc-knob')).toHaveAttribute('style', /calc/);
  await expect.poll(() => readActionDown(page)).toBe(true);
  await expect
    .poll(async () => Math.hypot(...Object.values(await readScreenAxis(page))))
    .toBeGreaterThan(0.2);

  // Pausar enquanto os dois dedos continuam na tela deve cancelar hub, captures e feedback visual.
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toContainText('PAUSA');
  await expect(page.locator('#tc-action')).not.toHaveClass(/pressed/);
  await expect(page.locator('#tc-knob')).toHaveAttribute('style', /translate\(-50%, -50%\)/);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

  await page.getByRole('button', { name: 'CONTINUAR' }).click();
  await expect.poll(() => readActionDown(page)).toBe(false);

  // Pointer capture mantém a ação pressionada fora do botão e libera somente no pointerup real.
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ ...action, id: 4, radiusX: 8, radiusY: 8 }],
  });
  await expect(page.locator('#tc-action')).toHaveClass(/pressed/);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: action.x - 240, y: Math.max(20, action.y - 120), id: 4, radiusX: 8, radiusY: 8 },
    ],
  });
  await expect(page.locator('#tc-action')).toHaveClass(/pressed/);
  await expect.poll(async () => (await readActionSnapshot(page)).charge).toBeGreaterThan(0.45);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.locator('#tc-action')).not.toHaveClass(/pressed/);
  await expect.poll(() => readActionDown(page)).toBe(false);
  await expect.poll(async () => (await readActionSnapshot(page)).lastTechnique).toBe('power-serve');

  // Tap imediato pelo touch produz a técnica segura sem depender de timeout do browser.
  await forceActionServeScenario(page);
  await page.locator('#tc-action-zone').tap();
  await expect.poll(async () => (await readActionSnapshot(page)).lastTechnique).toBe('float-serve');

  // Hold com o outro dedo movendo o joystick produz a mesma intenção potente do teclado.
  await forceActionServeScenario(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { ...stick, id: 6, radiusX: 8, radiusY: 8 },
      { ...action, id: 7, radiusX: 8, radiusY: 8 },
    ],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: stick.x + 38, y: stick.y, id: 6, radiusX: 8, radiusY: 8 },
      { ...action, id: 7, radiusX: 8, radiusY: 8 },
    ],
  });
  await expect.poll(async () => (await readActionSnapshot(page)).charge).toBeGreaterThan(0.45);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => (await readActionSnapshot(page)).lastTechnique).toBe('power-serve');
  expect((await readActionSnapshot(page)).lastCharge).toBeGreaterThan(0.4);

  await expect(page.getByRole('button', { name: 'Pausar partida' })).toBeVisible();

  await testInfo.attach('touch-landscape', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
  await expectNoBrowserProblems(browserProblems, testInfo);
});

test('pausa na horizontal volta à capa e permite treinar uma cortada com dois dedos', async ({
  page,
}, info) => {
  const problems = collectBrowserProblems(page);
  await page.goto('/?debug=1&touch=1&tier=0&seed=13');
  await page.getByRole('button', { name: 'Pausar partida' }).tap();
  await expect(page.locator('#menu')).toContainText('PAUSA');
  await expect(page.locator('#touch-controls')).toBeHidden();
  const frozen = await readSimulationClock(page);
  await page.getByRole('button', { name: 'COMANDOS' }).tap();
  await expect(page.locator('#menu')).toContainText('Lado esquerdo');
  await expect(page.locator('#btn-controls-back')).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'VOLTAR' }).tap();
  await page.getByRole('button', { name: 'SAIR PARA O MENU' }).tap();
  await expect(page.locator('.title-panel')).toBeVisible();
  expect((await readSimulationClock(page)).tick).toBe(frozen.tick);
  await page.getByRole('button', { name: 'TREINO', exact: true }).tap();
  await expect(page.locator('#meter')).toBeHidden();
  await expect(page.locator('#score-sets')).toHaveText('TREINO · 5 PTS');
  const guide = page.locator('#play-guide');
  const cdp = await page.context().newCDPSession(page);
  const stick = { x: 700, y: 240, id: 1 };
  const action = { x: 100, y: 200, id: 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [stick] });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ ...stick, x: 650 }],
  });
  await expect(guide.locator('.recipient')).toContainText('MARINA', { timeout: 20000 });
  await expect(guide).toHaveClass(/focus/, { timeout: 20000 });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ ...stick, x: 750 }],
  });
  await waitForSpikeCue(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ ...stick, x: 750 }, action],
  });
  await expect
    .poll(async () => (await readActionSnapshot(page)).lastTechnique, { timeout: 20000 })
    .toBe('power-spike');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.locator('#shot-speed')).toContainText('ATAQUE');
  await page.getByRole('button', { name: 'Pausar partida' }).tap();
  await page.locator('#btn-replay').tap();
  await page.locator('#replay-hit').tap();
  await expect(page.locator('#replay-toggle')).toHaveText(/SEGUIR|REPETIR/);
  await expect(page.locator('#replay-angle')).toHaveText('REDE');
  await page.locator('#replay-angle').tap();
  await expect(page.locator('#replay-angle')).toHaveText('LATERAL');
  await page.locator('#replay-back').tap();
  await expect(page.locator('#btn-resume')).toBeVisible();
  await expectNoBrowserProblems(problems, info);
});

test('pausa de rotação expõe os atalhos e o guia em tela de 320 por 568', async ({ page }) => {
  await page.goto('/?touch=1&tier=0');
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.locator('#btn-quit-portrait')).toBeInViewport({ ratio: 1 });
  await page.locator('#btn-controls').tap();
  await expect(page.locator('#btn-controls-back')).toBeInViewport({ ratio: 1 });
  const guide = page.locator('.guide-scroll');
  expect(await guide.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.locator('#btn-controls-back').tap();
  await expect(page.locator('#btn-options-portrait')).toBeInViewport({ ratio: 1 });
});
