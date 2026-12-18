# Desempenho do Pró Volei

Use o perfil de produção para medir a abertura e sessões longas. O teste curto do ambiente
de desenvolvimento continua disponível para inspecionar custos de desenho.

## Produção

```sh
npm run build
npx playwright install chromium
npm run perf:release           # três aberturas frias e três recargas
npm run perf:release -- 1800   # inclui uma partida de 30 minutos com revanches
```

O arquivo `tests/perf/session.mjs` serve uma cópia imutável de `dist/` em memória, apenas em
127.0.0.1 e porta aleatória. Aplica gzip quando há redução de tamanho e inclui as dependências
do modo offline na soma dos bytes. Usa o Chromium headless em 1366 × 768. Em Linux com X11
e driver de vídeo, `PRO_VOLEI_E2E_GPU=1 npm run perf:release -- 1800` habilita a GPU local.
Confira `session.renderer` no resultado. A opção sozinha não garante aceleração por hardware.

- Cada par de aberturas começa em um perfil novo, com simulação de 1,6 Mbps de download,
  750 kbps de upload e 150 ms de latência. A recarga vem depois que a PWA sinaliza
  a instalação do cache. Os tempos partem do início da navegação.
- `readyMs` marca a presença de JOGAR após a saída da tela de carregamento.
  `coverMs` espera a capa e as fontes. `courtMs` inclui o clique feito após a capa e a
  exibição do placar. Os três medem etapas distintas.
- Se houver uma duração, o script abre outra página sem limitação de banda, usa a semente
  10 e joga pelo teclado, sem modificar estado ou relógio da simulação. A cada sexto da
  sessão registra tempos de quadro e heap JavaScript depois da coleta de lixo. O primeiro
  intervalo serve de aquecimento. São cinco minutos de aquecimento para 1.800 s.
- O número de partidas, ataques acionados e mudanças no placar é cumulativo. Uma mudança
  no placar também pode ser o início de um set. O histograma usa décimos de milissegundo,
  com a última faixa em 100,1 ms ou mais.
- Saída local em `.playwright-mcp/release-profile.json`. Falta de avanço da partida longa,
  erros do navegador e falhas de carregamento encerram o comando com erro. As medidas de
  velocidade são informativas. Compare amostras do mesmo navegador, GPU, resolução e carga.

Os [orçamentos do projeto](../superpowers/specs/2026-07-12-pro-volei-2-0-design.md#102-orçamentos-de-release)
distinguem resultados de laboratório e aferição em aparelhos físicos. Emulação de tela e
toque não mede o desempenho de uma GPU móvel.

## Referência de desenvolvimento

O [perfil de 18/12/2026](baseline-2026-12-18.json) usou Chromium 149 em modo headless com
GPU AMD Radeon integrada e janela 1280 × 720. As medições de julho com renderização por
software não são comparáveis em FPS. O teste do contrato em `tests/perf/baseline.spec.ts`
confere a estrutura dos dados e não exige FPS do servidor de CI.

### Como o teste mede

O teste Playwright `tests/e2e/performance.spec.ts` executa a sequência abaixo.

1. Abre o jogo, inicia uma partida e exercita o saque (mesma sequência determinista do smoke).
2. Zera os contadores e observa **5 s** de jogo, coletando por frame:
   - **frame time** — `p50`, `p95`, `p99` e FPS médio a partir dos intervalos de `requestAnimationFrame`.
   - **draw calls** — dois métodos que se conferem: contagem real via _patch_ das chamadas
     `drawArrays/drawElements(Instanced)` do WebGL **e** `renderer.info.render.calls` do Three
     (exposto em `window.__renderer` só para leitura).
   - **triângulos por frame** — `renderer.info.render.triangles`.
   - **heap** — `performance.memory` no browser e `JSHeapUsedSize/TotalSize` via CDP
     (`Performance.getMetrics`), mais confiável em headless.
3. Valida o formato contra `tests/perf/schema.ts` e grava o resultado em
   [`baseline-latest.json`](./baseline-latest.json).

### Como rodar

```bash
npm run perf:baseline     # roda o harness e regenera docs/perf/baseline-latest.json
```

Sobe o dev server na porta dedicada **5199** (`--strictPort`; a 5173 colide com outro projeto).
O comando **reescreve** `baseline-latest.json` — é o arquivo regenerável. Também é regenerado ao
rodar a suíte e2e completa (`npm run test:e2e`).

## Fluxo antes/depois de otimizar

1. **Antes** de mexer: `npm run perf:baseline` e anote os números (ou use a última medição).
2. Aplique a otimização (ex.: instancing, merge de geometria, menos draw calls).
3. **Depois**: `npm run perf:baseline` de novo e compare `drawCallsPerFrameAvg`,
   `rendererInfoTrianglesAvg`, `frameTime.p95Ms` e `heap.cdpUsedBytes`.
4. Ao fechar um marco, congele uma cópia datada como snapshot histórico:
   ```bash
   cp docs/perf/baseline-latest.json docs/perf/baseline-AAAA-MM-DD.json
   ```

## Arquivos

- `baseline-latest.json` — última medição (regenerada pelo harness).
- `baseline-AAAA-MM-DD.json` — snapshots datados, congelados por marco (comparação histórica).

## Chaves do JSON

| Caminho | Significado |
|---|---|
| `frameTime.averageFps` | FPS médio na janela de 5 s |
| `frameTime.p50Ms` / `p95Ms` / `p99Ms` | tempo de frame (mediana / cauda) em ms |
| `rendering.drawCallsPerFrameAvg` / `Max` | draw calls por frame (patch WebGL) |
| `rendering.rendererInfoCallsAvg` | draw calls por frame (`renderer.info.render.calls`) |
| `rendering.rendererInfoTrianglesAvg` | triângulos por frame (`renderer.info.render.triangles`) |
| `heap.cdpUsedBytes` / `cdpTotalBytes` | heap JS via CDP (bytes) |
| `heap.browserUsedBytes` / `browserDeltaBytes` | heap via `performance.memory` (pode faltar) |
