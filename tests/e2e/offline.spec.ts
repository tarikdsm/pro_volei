import { expect, test, type Page } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { collectBrowserProblems, expectNoBrowserProblems } from './gameHarness';

// O registro pronto e o controle da página são etapas distintas. Ao recarregar,
// a criação do contexto WebGL em software pode ocupar a thread da página por
// mais tempo que o limite padrão de uma asserção do Playwright.
const boot = { timeout: 45_000 };

async function waitForInstallation(page: Page) {
  await expect(page.locator('#loading-shell')).toHaveCount(0, boot);
  await expect(page.locator('html')).toHaveAttribute('data-offline-ready', 'true', boot);
  await page.waitForFunction(
    () => navigator.serviceWorker.controller?.state === 'activated',
    undefined,
    { ...boot, polling: 100 },
  );
}

async function reloadFromWorker(page: Page) {
  const navigation = await page.reload(boot);
  expect(navigation?.fromServiceWorker()).toBe(true);
  await waitForInstallation(page);
  await expect(page.locator('#menu')).toBeVisible(boot);
}

async function runCurrentCpuMatch(page: Page) {
  return page.evaluate(() => {
    const debugWindow = window as unknown as {
      __simulationClock?: { tick: number };
      __match?: {
        state: string;
        score: readonly number[];
        sets: readonly number[];
        update(dt: number, frame: unknown): void;
      };
    };
    const match = debugWindow.__match;
    if (!match) throw new Error('window.__match ausente no modo debug');
    const firstTick = (debugWindow.__simulationClock?.tick ?? 0) + 1;
    const maxTick = firstTick + 300_000;
    let tick = firstTick;
    for (; tick <= maxTick && match.state !== 'matchEnd'; tick++) {
      match.update(1 / 60, {
        simulationTick: tick,
        sampledAtMs: tick * (1_000 / 60),
        screenAxis: { right: 0, up: 0 },
        courtAxis: { x: 0, z: 0 },
        actionDown: false,
        actionEdges: [],
        cancellations: [],
      });
    }
    return {
      state: match.state,
      score: [...match.score],
      sets: [...match.sets],
      ticks: tick,
      maxTick,
    };
  });
}

test('cache limpo instala e completa uma partida rápida após reload offline', async ({
  context,
  page,
}, testInfo) => {
  // A jornada inclui quatro inicializações, uma partida rápida e a Copa inteira.
  test.setTimeout(420_000);
  const browserProblems = collectBrowserProblems(page);
  // O CI rasteriza por software. Mantém a câmera e a qualidade automáticas
  // durante as partidas da Copa, com uma janela menor que a do smoke.
  await page.setViewportSize({ width: 854, height: 480 });
  await page.goto('/?debug=1&autoplay=1&seed=13', boot);
  await waitForInstallation(page);

  const cacheSnapshot = await page.evaluate(async () => {
    const names = await caches.keys();
    const entries = await Promise.all(
      names.map(async (name) => {
        const cache = await caches.open(name);
        const requests = await cache.keys();
        return {
          name,
          assets: await Promise.all(
            requests.map(async (request) => ({
              url: request.url,
              bytes: (await (await cache.match(request))!.arrayBuffer()).byteLength,
            })),
          ),
        };
      }),
    );
    return entries;
  });
  await testInfo.attach('cache-snapshot', {
    body: JSON.stringify(cacheSnapshot, null, 2),
    contentType: 'application/json',
  });
  expect(cacheSnapshot).toHaveLength(1);
  const files = cacheSnapshot[0]!.assets.map((asset) => new URL(asset.url).pathname);
  const built = readdirSync('dist', { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name !== 'sw.js')
    .map((e) => '/' + relative('dist', join(e.parentPath, e.name)).split(sep).join('/'));
  expect(files.sort()).toEqual(['/', ...built].sort());
  expect(files).toContain('/licenses/BarlowCondensed.txt');
  expect(files).toContain('/assets/virada.mp3');
  expect(cacheSnapshot[0]!.assets.every((asset) => asset.bytes > 0)).toBe(true);

  await reloadFromWorker(page);
  await context.setOffline(true);
  await reloadFromWorker(page);
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  expect(
    await page.evaluate(async () => {
      const image = new Image();
      image.src = './assets/arena-title.webp';
      const panorama = new Image();
      panorama.src = './assets/arquibancada.webp';
      await Promise.all([image.decode(), panorama.decode()]);
      await document.fonts.ready;
      return [
        image.naturalWidth,
        panorama.naturalWidth,
        document.fonts.check('italic 900 42px "Barlow Condensed"'),
      ];
    }),
  ).toEqual([1672, 1935, true]);
  const theme = await page.evaluate(async () => {
    const response = await fetch('./assets/virada.mp3');
    const audio = new OfflineAudioContext(2, 44100, 44100);
    const track = await audio.decodeAudioData(await response.arrayBuffer());
    return [track.numberOfChannels, Math.round(track.duration)];
  });
  expect(theme).toEqual([2, 32]);
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Rápida — 1 set de 15' }).click();
  await page.getByRole('button', { name: 'JOGAR' }).click();
  await expect(page.locator('#hud')).toBeVisible(boot);
  const completed = await runCurrentCpuMatch(page);
  expect(completed.state).toBe('matchEnd');
  expect(completed.ticks).toBeLessThanOrEqual(completed.maxTick);
  await expect(page.locator('#menu')).toContainText(/VITÓRIA|DERROTA/, { timeout: 20_000 });

  // Instalação já está offline: completa agora a Copa inteira com simulação CPU×CPU real.
  await reloadFromWorker(page);
  await page.getByRole('button', { name: 'COPA', exact: true }).click();
  await page.getByRole('button', { name: 'CONTINUAR COPA' }).click();
  let cupSnapshot: { currentRound: number; completed: boolean; attempts: number[] } | null = null;
  for (let matchCount = 0; matchCount < 20; matchCount++) {
    const cupMatch = await runCurrentCpuMatch(page);
    expect(cupMatch.state).toBe('matchEnd');
    await expect(page.locator('#menu')).toContainText(/VITÓRIA NA COPA|DERROTA NA COPA|CAMPEÃ/, {
      timeout: 20_000,
    });
    cupSnapshot = await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('pro-volei.save.v1') ?? '{}');
      return saved.cup;
    });
    if (cupSnapshot?.completed) break;
    const next = page.getByRole('button', { name: /PRÓXIMA PARTIDA|REPETIR CONFRONTO/ });
    await next.click();
  }
  expect(cupSnapshot).toMatchObject({ currentRound: 4, completed: true });
  const unlocks = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('pro-volei.save.v1') ?? '{}');
    return saved.unlocks.unlocked;
  });
  expect(unlocks).toEqual(
    expect.arrayContaining([
      'uniform.copa-saque',
      'palette.copa-velocidade',
      'court.copa-bloqueio',
      'effect.copa-leitura',
    ]),
  );

  await expectNoBrowserProblems(browserProblems, testInfo);
});
