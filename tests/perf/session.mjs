// Perfil opcional do dist em Chromium. A taxa de quadros depende da máquina
// local. Não há limite de FPS no CI. O navegador sempre recebe um perfil novo.
import { chromium } from '@playwright/test';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { setTimeout as delay } from 'node:timers/promises';

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

// Congela o artefato antes da sessão. Só os arquivos já lidos podem ser servidos.
// A saída do Vite em disco é descomprimida, a entrega usa gzip quando vantajoso.
async function serveBuild() {
  const files = new Map();
  let bytes = 0;
  let entryBytes = 0;
  for (const item of await readdir('dist', { recursive: true, withFileTypes: true })) {
    if (!item.isFile()) continue;
    const name = join(item.parentPath, item.name);
    const route = name.slice('dist'.length).split(sep).join('/');
    const raw = await readFile(name);
    const zipped = gzipSync(raw);
    const body = zipped.length < raw.length ? zipped : raw;
    bytes += body.length;
    files.set(route, {
      body,
      headers: {
        'Content-Type': contentTypes[extname(route)] ?? 'application/octet-stream',
        'Content-Length': body.length,
        'Cache-Control': 'public, max-age=600',
        ...(body === zipped ? { 'Content-Encoding': 'gzip' } : {}),
      },
    });
  }
  if (!files.has('/index.html') || !files.has('/sw.js'))
    throw new Error('Execute npm run build antes do perfil.');
  // O Vite pode separar Three.js e o esqueleto em módulos pré-carregados.
  // A conta inclui toda a entrada declarada no HTML, uma vez por arquivo.
  const html = await readFile('dist/index.html', 'utf8');
  const initial = new Set(
    Array.from(html.matchAll(/(?:src|href)="\.?([^"]+\.js)"/g), (match) => match[1]),
  );
  for (const route of initial) {
    if (!files.has(route)) throw new Error(`Módulo inicial ausente: ${route}`);
    entryBytes += files.get(route).body.length;
  }
  if (!entryBytes) throw new Error('Nenhum módulo de entrada no HTML.');
  const server = createServer((request, response) => {
    const route = request.url.split('?')[0];
    const file = files.get(route === '/' ? '/index.html' : route);
    if (!file) return response.writeHead(404).end();
    response.writeHead(200, file.headers).end(file.body);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return { server, url: `http://127.0.0.1:${server.address().port}/`, bytes, entryBytes };
}

const viewport = { width: 1366, height: 768 };
const errors = [];
async function freshPage(browser) {
  const page = await browser.newPage({ viewport });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return page;
}
async function measureStartup(browser, url) {
  const page = await freshPage(browser);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  // Fast 4G da especificação do projeto. Banda em bytes/s, latência em ms.
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 200000,
    uploadThroughput: 93750,
    connectionType: 'cellular4g',
  });
  await page.addInitScript(() => {
    const observe = new MutationObserver(() => {
      if (!document.querySelector('#btn-start') || document.querySelector('#loading-shell')) return;
      performance.mark('pronto');
      observe.disconnect();
    });
    observe.observe(document, { subtree: true, childList: true });
  });
  const timings = [];
  for (const cold of [true, false]) {
    if (cold) await page.goto(url, { waitUntil: 'commit' });
    else await page.reload({ waitUntil: 'commit' });
    await page.locator('#btn-start').waitFor();
    await page.waitForFunction(() => performance.getEntriesByName('pronto').length > 0);
    const sample = await page.evaluate(async () => {
      const ready = performance.getEntriesByName('pronto')[0].startTime;
      const image = new Image();
      image.src = './assets/arena-title.webp';
      await Promise.all([image.decode(), document.fonts.ready]);
      return { readyMs: Math.round(ready), coverMs: Math.round(performance.now()) };
    });
    await page.locator('#btn-start').click();
    await page.locator('#hud').waitFor();
    const courtMs = await page.evaluate(() => Math.round(performance.now()));
    await page.waitForFunction(() => document.documentElement.dataset.offlineReady === 'true');
    timings.push({ cold, ...sample, courtMs });
  }
  await page.close();
  return timings;
}

// Apenas controles e informações públicas da interface. O teste não depende de
// window.__match, de aceleração do relógio ou de manipular resultados de pontos.
function followPlay() {
  const el = (selector) => document.querySelector(selector);
  const guide = el('#play-guide');
  const meter = el('#meter-fill');
  const timing = el('#play-guide .timing');
  const recipient = el('#play-guide .recipient');
  const board = el('#score-main');
  const bins = new Uint32Array(1002);
  let total = 0,
    frames = 0,
    last = 0,
    games = 1,
    attacks = 0,
    changes = 0,
    lastScore = board.textContent;
  let phase = '',
    move = '',
    held = false,
    played = false,
    start = 0,
    choice = 0;
  const key = (code, down) =>
    window.dispatchEvent(
      new KeyboardEvent(down ? 'keydown' : 'keyup', {
        code,
        key: code === 'Space' ? ' ' : code,
        bubbles: true,
        cancelable: true,
      }),
    );
  function charge(down) {
    if (held !== down) key('Space', down);
    held = down;
  }
  function direct(direction) {
    if (move === direction) return;
    if (move) key(move, false);
    move = direction;
    if (move) key(move, true);
  }
  function frame(time) {
    if (last) {
      const dt = time - last;
      bins[Math.min(1001, Math.round(dt * 10))]++;
      frames++;
      total += dt;
    }
    last = time;
    const again = el('#btn-again');
    if (again?.getClientRects().length) {
      direct('');
      charge(false);
      phase = '';
      games++;
      again.click();
    }
    if (lastScore !== board.textContent) {
      changes++;
      lastScore = board.textContent;
    }
    const next = guide.hidden ? '' : guide.dataset.phase;
    if (next !== phase) {
      charge(false);
      direct('');
      played = false;
      phase = next;
      start = time;
      if (phase === 'set') direct(['ArrowLeft', 'ArrowUp', 'ArrowRight'][choice++ % 3]);
    }
    if (!played) {
      if (phase === 'serve') {
        if (!held && time - start > 240) charge(true);
        if (held && (parseFloat(meter.style.width) >= 82 || time - start > 1300)) {
          charge(false);
          played = true;
        }
      } else if (phase === 'receive' && !recipient.hidden) {
        direct(['ArrowRight', 'ArrowLeft', 'ArrowUp'][choice % 3]);
        played = true;
      } else if (
        phase === 'attack' &&
        guide.classList.contains('focus') &&
        timing.classList.contains('now')
      ) {
        direct(choice % 2 ? 'ArrowLeft' : 'ArrowRight');
        charge(true);
        attacks++;
        played = true;
      } else if (phase === 'block' && timing.classList.contains('now')) {
        charge(true);
        played = true;
      }
    }
    requestAnimationFrame(frame);
  }
  // Histograma por intervalo com memória constante. 100,1 representa tempo acima de 100 ms.
  window.readInterval = () => {
    function percentile(ratio) {
      let sum = 0;
      for (let i = 0; i < bins.length; i++) {
        sum += bins[i];
        if (sum >= frames * ratio) return i / 10;
      }
    }
    const result = {
      frames,
      fps: Number(((1000 * frames) / total).toFixed(2)),
      p95Ms: percentile(0.95),
      p99Ms: percentile(0.99),
      games,
      attacks,
      scoreChanges: changes,
    };
    bins.fill(0);
    total = frames = 0;
    return result;
  };
  requestAnimationFrame(frame);
}

async function measureSession(browser, url, seconds) {
  const page = await freshPage(browser);
  const cdp = await page.context().newCDPSession(page);
  await page.goto(url + '?seed=10');
  await page.locator('#btn-options').click();
  const release = await page.locator('#release-metadata').innerText();
  await page.locator('#btn-options-back').click();
  await page.locator('#btn-start').click();
  await page.locator('#hud').waitFor();
  const renderer = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null;
  });
  await page.evaluate(followPlay);
  const start = performance.now();
  const samples = [];
  for (let i = 1; i <= 6; i++) {
    await delay(Math.max(0, start + (seconds * 1000 * i) / 6 - performance.now()));
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize } = await cdp.send('Runtime.getHeapUsage');
    const timing = await page.evaluate(() => window.readInterval());
    if (!timing.frames) throw new Error('A partida não está mais ativa.');
    const sample = {
      second: Math.round((performance.now() - start) / 1000),
      heapBytes: usedSize,
      ...timing,
    };
    samples.push(sample);
    console.log(JSON.stringify(sample));
  }
  await page.close();
  if (seconds >= 60 && samples.at(-1).scoreChanges === 0)
    throw new Error('A partida não avançou o placar.');
  const heapGrowthPercent = 100 * (samples.at(-1).heapBytes / samples[0].heapBytes - 1);
  return {
    seconds,
    seed: 10,
    release,
    renderer,
    samples,
    heapGrowthPercent: Number(heapGrowthPercent.toFixed(2)),
  };
}

const seconds = Number(process.argv[2] ?? 0);
if (!Number.isInteger(seconds) || seconds < 0 || (seconds > 0 && seconds < 12) || seconds > 86400)
  throw new Error('Use a duração em segundos (12 a 86400) ou omita para medir só a abertura.');
const { server, url, bytes, entryBytes } = await serveBuild();
let browser;
try {
  const args =
    process.env.PRO_VOLEI_E2E_GPU === '1'
      ? ['--enable-gpu', '--use-angle=gl', '--ozone-platform=x11']
      : [];
  browser = await chromium.launch({ args });
  const report = {
    collectedAt: new Date().toISOString(),
    chromium: browser.version(),
    viewport,
    bytes,
    entryBytes,
    startup: [],
    errors,
  };
  for (let i = 0; i < 3; i++) report.startup.push(...(await measureStartup(browser, url)));
  console.log(JSON.stringify(report));
  if (seconds) report.session = await measureSession(browser, url, seconds);
  await mkdir('.playwright-mcp', { recursive: true });
  await writeFile('.playwright-mcp/release-profile.json', JSON.stringify(report, null, 2) + '\n');
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser?.close();
  server.close();
}
