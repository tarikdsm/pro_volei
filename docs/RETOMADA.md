# Pró Volei • retomada de 19/12/2026

**Ponto de partida** — [versão 3.0.0](https://github.com/tarikdsm/pro_volei/releases/tag/v3.0.0)
em [GitHub Pages](https://tarikdsm.github.io/pro_volei/). O menu **OPÇÕES** identifica o commit.
Confira a [verificação da versão](release/3.0.0-verification.md) e o
[guia em 32 s](https://github.com/tarikdsm/pro_volei/releases/download/v3.0.0/Pro-Volei-Guia-de-ataque.mp4).

## Abrir o projeto

Leia [AGENTS.md](../AGENTS.md) e [CLAUDE.md](../CLAUDE.md). Confira a árvore e preserve
alterações locais. Com a árvore livre, em `main`, use Node 22.

```sh
git status -sb
git pull --ff-only origin main
node --version
npm ci
npm run dev
```

Para validar o que foi publicado, compare a tag anotada com o commit em **OPÇÕES**.
Se houver alterações posteriores, registre também o SHA da versão que estiver em teste.

```sh
git ls-remote origin refs/heads/main 'refs/tags/v3.0.0^{}'
```

## Reproduzir o lance de referência

1. Use um perfil de teste com as configurações padrão. Adicione `?debug=1&seed=10`
   ao endereço do servidor local. Escolha **JOGAR** no teclado.
2. A direção em repouso aponta para Tainá. Assim que a linha do passe surgir, pressione
   **←** até aparecer **Isabela** e solte. No levantamento, pressione **→** para chamar
   **Tainá**. O relógio da partida deve continuar.
3. Na câmera lenta, segure **Espaço** na janela verde e ajuste a diagonal com **←**.
   Compare a mira nas mãos do bloqueio com o alvo livre. O vídeo mostra uma execução de
   87 km/h. O tempo de comando e a direção podem produzir resultados diferentes.
4. Após o ponto, pause, use **REVER LANCE → BATIDA** e compare os ângulos da rede, do fundo
   e da lateral. Confira contato da mão, alcance do bloqueio, pouso e leitura da bola.
5. Em **VISUAL → ELENCO 3D**, alterne entre as duas equipes e confira rosto, uniforme,
   giro e comemoração. Veja as mesmas atletas em movimento pelo **TREINO**.

Os testes em `tests/e2e/attack.spec.ts`, `devices.spec.ts`, `replay.spec.ts` e
`roster.spec.ts` reproduzem essas áreas sem depender de um controle físico.

## Prioridades para a próxima sessão

| Ordem | Ensaio | Evidência para guardar |
|---|---|---|
| 1 | DualSense e Xbox, por USB e Bluetooth em navegador com Gamepad API | Sistema, navegador, mapeamento, zona morta, A/×, RT/R2, pausa, desconexão durante a carga, som e vibração |
| 2 | Chrome no Galaxy A52 e Safari no iPhone 12 ou equivalentes documentados, mais um tablet | Início horizontal, giro, toque com dois dedos, mira, legibilidade da linha de passe, instalação, reabertura offline e comportamento térmico |
| 3 | Desktop com Intel UHD 620 ou equivalente, incluindo qualidade baixa | Média, p95 e p99 por intervalo após aquecimento. Repetir em máquina ociosa e confrontar com o [orçamento](superpowers/specs/2026-07-12-pro-volei-2-0-design.md#102-orçamentos-de-release) |
| 4 | Sessão de 30 min com revanches | Guardar o JSON de `perf:release`. Se o heap subir em três leituras seguidas, comparar snapshots do V8 e objetos retidos pelo jogo após a coleta de lixo |
| 5 | Repetir o lance com seis rotações, nos três níveis de detalhe | Registrar vídeo com a semente e o instante do erro para distinguir falhas de mira, simulação, câmera e pose |

Comece pelos dispositivos que estiverem disponíveis. Registre o modelo, navegador,
versão do jogo, método de entrada e passos de reprodução. Emulação e controles simulados
já têm cobertura. As medições de hardware seguem em aberto.

## Onde ajustar

- Passe e ataque ficam em `src/game/control/directionalPass.ts` e
  `src/game/mechanics/attackFlight.ts`.
  Os parâmetros de jogo ficam em `src/core/constants.ts`.
- Câmera e replay ficam em `src/systems/`. O relógio de apresentação fica em
  `src/core/time/SlowMotionClock.ts`. Mantenha a simulação a 60 Hz e compare o registro
  das jogadas em 30, 60 e 120 Hz.
- O corpo, o esqueleto e as poses ficam em `src/entities/rig/`. Rostos e mechas ficam
  em `detail/`. Ao mexer em alcance, confira as 12 atletas e os três ângulos do replay.
- Confira o JavaScript inicial após alterar importações. O pacote está próximo do limite
  de 250 kB gzip. A galeria e o acabamento dos personagens carregam sob demanda.

## Antes de publicar mudanças

```sh
npm run check
npx playwright install chromium firefox webkit
npm run test:e2e
npm run build
npm run test:e2e:smoke:prod
npm run test:e2e:offline
npm run test:e2e:matrix
npm run perf:release -- 1800
```

O perfil longo usa Chromium. Em Linux com X11, `PRO_VOLEI_E2E_GPU=1` solicita aceleração
local. Confirme o renderizador no JSON. A suíte em desenvolvimento grava
`docs/perf/baseline-latest.json`. Confira o diff antes de incluir medições.

Siga o [fluxo de publicação](deployment/web.md). Faça commits específicos em `main`,
envie com `git push origin main` e confira CI, Pages, SHA e atualização offline. Mantenha
o histórico e as tags já publicados.
