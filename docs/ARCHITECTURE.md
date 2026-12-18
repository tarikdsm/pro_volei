# Arquitetura

Como o Pró Volei é montado hoje e para onde a estrutura de código deve evoluir.

## Visão geral

O jogo é uma aplicação web single-page. `src/main.ts` monta o renderer Three.js, o mundo
(quadra, arena, torcida, juiz), os sistemas (câmera, efeitos) e a partida (`Match`), e roda
o game loop via `requestAnimationFrame`. Os modelos são procedurais. A fonte, a capa,
o panorama e a música fazem parte do pacote offline.

```
┌─────────────────────────────────────────────────────────────┐
│ main.ts  — renderer · scene · fixed step 60 Hz · slow-motion  │
│   injeta Hooks ─────────────┐                                 │
├─────────────────────────────┼───────────────────────────────┤
│ world/        systems/       │  game/            ui/          │
│ Court         CameraDirector │  Match ──Hooks──▶ HUD          │
│ Arena         Effects        │  Team             Menu         │
│ Crowd                        │                   TouchControls │
│ Referee                      │  entities/                     │
│                              │  PlayerCharacter · Ball        │
├──────────────────────────────────────────────────────────────┤
│ core/  constants · math3d (balística) · Input · AudioEngine   │
└──────────────────────────────────────────────────────────────┘
```

### Fronteira Hooks (importante)

`Match` **não** conhece o DOM nem a UI. Ele se comunica com o mundo externo por uma interface
`Hooks` (banner, hint, setScore, serveMeter, zoneHint, slowMo, matchEnd) e por referências
injetadas (audio, effects, camera, crowd, referee, arena). O wiring acontece em `main.ts`.

> **Regra:** lógica de jogo em `game/` fala com a apresentação só via `Hooks`/referências
> injetadas. Isso mantém a partida testável e portável (essencial para desktop/mobile depois).

## Camadas

| Pasta | Responsabilidade | Arquivos |
|---|---|---|
| `core/` | Fundamentos sem estado de jogo | `constants.ts` (dimensões, física, dificuldades, cores), `math3d.ts` (solvers balísticos, easing, RNG), `Input.ts` + `input/` (fila semântica e câmera), `time/` (runner fixo e slow-motion), `AudioEngine.ts` e `audio/` (síntese e mixagem) |
| `world/` | Cenário estático e ambiente | `Court.ts`, `Arena.ts`, `Crowd.ts` (torcida instanciada), `Stadium.ts`, `ArenaFocus.ts`, `Referee.ts` |
| `entities/` | Atores dinâmicos | `rig/` (`AthleteSkeleton` com 23 ossos, `AthleteBodyGeometry` com pesos de pele por região, `RiggedCharacter` — personagem padrão), `PlayerCharacter.ts` (contratos `CharVisual`/`CharFactory`/`CharLook` + humanoide legado), `Ball.ts` (rastro, sombra) |
| `systems/` | Sistemas transversais | `CameraDirector.ts` (câmera atrás da equipe, aproximação e destaques), `Effects.ts` (partículas, confete, shake) |
| `game/` | Regras, estado, IA e controle | `Match.ts` (orquestrador), `RallyState.ts`, `Team.ts`, `simulation/` (timeline analítica), `rules/`, `mechanics/`, `strategy/`, `ai/AiController`, `control/HumanController` |
| `ui/` | Apresentação e input do jogador | `HUD.ts`, `PlayGuide.ts`, `Menu.ts`, `TouchControls.ts`, `ReplayViewer.ts`, `AttackMap.ts`, `RosterView.ts` |

### Pipeline local de assets 2.0 e recursos da 3.0

O pacote de produção carrega arquivos de `public/assets/` por caminhos relativos. O
[manifesto](../assets-src/manifest.json) identifica origem, direitos, limite de bytes, SHA-256
e alternativa para cada item. A aplicação não depende de CDN nem de serviços de rede externos.
Renderização e animação consomem as poses e os eventos da simulação.

### Elenco e nível de detalhe

O esqueleto e as superfícies básicas permitem jogar enquanto os detalhes são carregados.
`detail/AthleteDetail` substitui as geometrias que recebem rosto e cabelo. O esqueleto,
os pesos da expressão e a identidade da atleta sobrevivem à troca. O penteado usa uma
tangente ao longo da mecha para orientar o brilho. A raiz reage ao deslocamento e à aterrissagem.
A ponta das tranças e dos rabos de cavalo acompanha a raiz com atraso. Os dedos de cada
mão compartilham uma articulação que abre no bloqueio e se fecha na comemoração.

A textura com a identificação do uniforme acompanha a superfície da camisa. Isso mantém
o nome e o número junto ao tecido quando os ombros giram. O nível de detalhe tem três
faixas. Em aparelhos móveis a partida usa no máximo a intermediária. O menu **VISUAL →
ELENCO 3D** carrega `RosterView` sob demanda e exibe uma atleta de cada vez. Os comandos de
comemoração e de rotação da galeria preservam a simulação da partida.

### Do comando ao contato na 3.0

1. `KeyboardInput`, `bindMouse`, `GamepadInput` e `TouchControls` escrevem em `InputHub`.
   A Gamepad API é lida no quadro de apresentação. O analógico passa por uma zona morta e a
   cruzeta usa a mesma base de tela. Desconectar cancela a carga. A mira do mouse projeta
   o cursor no piso com a câmera do quadro apresentado. A simulação recebe `ControlFrame`.
2. `AutoSelector` escolhe quem vai defender a bola. `directionalPass.ts` escolhe quem vai
   **receber o passe**. São decisões independentes. Ao chegar à marca (raio de 1,05 m,
   até 0,50 s do contato), a direção identifica a colega pelo ângulo e pela distância.
   `PassDirection` ignora mudanças menores que 10° e mantém o alvo em repouso. Uma posição
   de mouse perto da colega resolve duas opções no mesmo ângulo.
3. O levantamento usa três corredores. Quando a levantadora está na rede, a faixa central
   pode acionar uma atacante do fundo. O ponto de impulsão é calculado atrás da linha de
   ataque. O plano do toque carrega a destinatária entre a formação da equipe e o contato.
4. `attackFlight.ts` calcula o voo e o cruzamento da rede para a indicação na tela e para
   a jogada. A dispersão de execução entra no contato. O efeito do topspin é aproximado por
   uma aceleração vertical constante nesse voo curto. O salto analítico permite comparar a
   altura futura das mãos com o cruzamento, inclusive em passos fracionados por um evento.
5. O bloqueio escolhe a cobertura ao se formar. Um ataque forte nos últimos 9 cm do alcance
   lateral pode desviar nas mãos e continuar em jogo. A defesa pode deixar sair uma bola
   adversária que cairia claramente fora. O desvio na fita também altera a velocidade real
   da bola. Os parâmetros de controle e de contato ficam em `DIRECT_PLAY` e `BLOCK`.
6. `AttackPractice` repõe um passe em vez de iniciar um saque. Usa o mesmo motor de pontos,
   IA e contatos. Só o treino cria um `PracticeReport`. O relatório classifica cada golpe
   depois do rali, com o alvo anterior ao desvio. O mapa é carregado no fim da série.

### Apresentação e áudio

- `MatchView` entrega a posição da bola, a atleta ativa, a previsão de contato e a orientação
  do rali. `CameraDirector` enquadra por trás do time e aproxima a cortada. `PlayGuide` projeta
  a linha de passe, a trajetória e o alcance estimado das mãos com a mesma câmera.
- A preparação reduz a escala de tempo para 0,34 nos últimos 0,39 s simulados da cortada.
  A batida tem um pulso a 0,22. Os comandos permanecem ativos e as regras avançam em
  passos de 1/60 s. As opções de movimento e tremor são resolvidas na apresentação.
- `PoseInterpolation` interpola posição e rotação de 23 ossos entre passos em buffers fixos.
  Restaura os ângulos originais antes do solver para impedir que a taxa de quadros mude a
  próxima pose. `ProfileMesh`, os pesos de pele, os materiais de cabelo, pele e camiseta e
  os alvos de expressão trabalham no espaço de repouso de cada atleta.
- `Stadium` usa o panorama local atrás da torcida instanciada. `ArenaFocus` separa o fundo em
  um passe próprio nos perfis médio e alto. Os contadores de render incluem os dois passes.
  No perfil baixo, o jogo desenha diretamente. A arena mantém a iluminação procedural
  quando o panorama está indisponível.
- `ReplayTape` mantém uma janela circular de seis segundos simulados a 30 amostras por
  segundo e inclui o gesto da árbitra. `ReplayViewer` interpola as amostras com a partida
  parada. O desenho restaura os objetos ao sair. Não há ressimulação, avanço do placar,
  consumo de aleatoriedade tática ou gravação do replay no save.
- `CourtFoley` e `FloorAudio` geram impactos e movimento. `ArenaTheme` toca a composição
  estéreo local *Virada*. O mixer separa som geral, efeitos, torcida e música. O ciclo de
  vida trata a perda de foco e o desbloqueio do áudio. O jogo permanece utilizável sem som
  ou vibração disponíveis.

## Física

Trajetórias são resolvidas de forma **analítica** (não há integrador de física genérico) em
`core/math3d.ts` e `game/mechanics/attackFlight.ts`. Os solvers básicos são os seguintes.

- `ballisticArc(p0, target, apexAbove)` — passe/levantamento em arco; garante chegada no alvo.
- `ballisticDrive(p0, target, time)` calcula a velocidade para um tempo de voo escolhido.
- `serveDrive(p0, target, crossHeight)` — saque que cruza o plano da rede numa altura exata
  (evita o bug histórico de "todo saque na rede").
- `timeToHeight` / `positionAt` — previsão para IA e posicionamento de defensores.

Coberto por testes em `src/core/math3d.test.ts`.

## Game loop

`main.ts::frame(now)` entrega o intervalo real ao `FixedStepRunner`. O runner acumula tempo,
aplica o `SlowMotionClock` e executa somente ticks de `1/60 s`, no máximo cinco por rAF e com
janela real limitada a 250 ms. Cada ticket contém o cutoff monotônico usado para consumir o
`InputHub`; pausas executam zero ticks. Em `wall-cap`, somente ação/carga antiga é cancelada e a
direção fisicamente mantida sobrevive; o limite de passos também preserva estado contínuo para
hardware lento.

Dentro de cada tick, `MatchTimeline` integra bola, atletas e timers até o próximo evento analítico
(callback, contato, rede, antena, pulo ou chão), resolve-o e continua pelo tempo restante. No fim,
`Match.present(alpha)` interpola bola, atletas, marker, sombra e ponta do rastro sem alterar estado
lógico. Câmera, HUD, áudio e renderer continuam uma vez por rAF.

---

## Estrutura de `game/` (refatoração concluída)

A Fase 1 — quebrar o antigo `Match.ts` monolítico (~1100 linhas) — está **concluída**.
`Match` é o orquestrador de state machine/event queue. Ele está acima do tamanho-alvo e não deve
crescer; novos contratos, seletores, input e IA entram em módulos focados e testáveis. A lógica
vive em colaboradores focados, cada um sobre um **contexto injetado** (a fatia do `Match` que ele
precisa) em vez de acessar o `Match` inteiro.

### Estrutura atual

```
src/game/
├── Match.ts              orquestrador: state machine, event queue, update loop, makeCtx/makeScoringCtx
├── RallyState.ts         estado do rally (posse, nº de toques, plano do contato, eventos de rede)
├── simulation/
│   ├── EventTimeline.ts  seleção determinística por instante, prioridade e sequência
│   ├── MatchTimeline.ts  segmentação do tick e integração dos eventos da partida
│   ├── HeadlessRallyRunner.ts  CPU×CPU, traces, batches e checkpoint estocástico
│   ├── RallyJournal.ts        eventos físicos versionados e serialização determinística
│   └── TacticalTrace.ts       execução coletiva observável por rally
├── rules/
│   ├── scoring.ts        funções puras: rally point, set/match point, vantagem de 2, ace, queda
│   ├── rotation.ts       rodízio de 6 posições
│   └── SetMatch.ts       orquestração ponto → set → partida sobre ScoringCtx
├── mechanics/
│   ├── context.ts        MechanicsCtx — fatia do Match injetada nas mecânicas
│   ├── serve.ts          performServe + realização física guardada do saque estratégico
│   ├── touch.ts          executeTouch, doPass, doSet, doSpike e diretivas estratégicas
│   ├── block.ts          geometria pura + prepareBlock, resolveBlock
│   └── net.ts            geometria de cruzamento da rede
├── ai/
│   └── AiController.ts   aproximação, pulos agendados e rolagens de qualidade por dificuldade
├── strategy/
│   ├── StrategyTypes.ts              DTOs e vocabulário estratégico
│   ├── CourtZones.ts                 opções canônicas e espelhamento da quadra
│   ├── StrategyObservationAdapter.ts observação pública validada, frozen e whitelisted
│   ├── StrategyMemory.ts             memória limitada de escolhas e resultados
│   ├── OpponentBrain.ts              pontuação e escolha de candidatas
│   ├── OpponentStrategySystem.ts     percepção atrasada, commits, outcomes e outbox
│   ├── StrategicServeSystem.ts       lifecycle causal do saque adaptativo
│   ├── StrategicOffenseSystem.ts     lifecycle causal de set, ataque e fallbacks seguros
│   ├── OwnContactRead.ts             propriocepção validada depois do contato executado
│   ├── ServeReceptionOutcome.ts      efetividade física da recepção
│   ├── StrategyTrace.ts              auditoria headless canônica, quantizada e hashável
│   ├── MatchStrategyBridge.ts        porta estrutural sobre os sistemas privados
│   └── MatchStrategyCoordinator.ts   wiring de lifecycle, observação e hooks do Match
└── control/
    ├── ControlFrame.ts      InputFrame já convertido para o plano da quadra
    ├── kinematics.ts        aceleração/frenagem compartilhadas por Athlete e ETA
    ├── AutoSelector.ts      score, histerese, máximo de trocas e lock por plano
    ├── AutoSelectionSession.ts adaptação Team/Athlete → candidatos de recepção/bloqueio
    ├── HumanAutoControl.ts  rebind + alvo manual + assistência limitada
    ├── ActionIntent.ts      DTO semântico de gesto/técnica/parâmetros
    ├── ActionButtonMachine.ts tap/hold/buffer/cancel por token e tick fixo
    ├── ActionResolver.ts    matriz pura contexto × gesto → técnica
    ├── ActionControl.ts     adaptador ControlFrame + pending até o contato
    ├── HumanController.ts  movimento/mira + ActionControl + estado + marker
    └── timing.ts           helpers puros timing → qualidade (recepção/pulo)
```

### Pipeline de estratégia — marco 3A–3C concluído

`Match` delega o wiring ao `MatchStrategyCoordinator`, que acessa a estratégia somente pela porta
estrutural `MatchStrategyPort`; o bridge mantém `OpponentStrategySystem`,
`StrategicServeSystem` e `StrategicOffenseSystem` privados. A instância de produção recebe dois
streams determinísticos exclusivos do `RandomHub`, `strategy.home` e `strategy.away`, separados de
`rules`, `ai`, `contact` e `control`. Assim, decisões de um lado e mudanças na estratégia não
deslocam o orçamento aleatório das demais camadas.

No início de cada tick, logo depois de `Match` registrar `simulationTick` e antes de consumir input
ou avançar a simulação, o coordinator captura uma observação canônica. O adaptador aceita somente o recorte
público permitido: placar, fase, posse, saque, toques, bola e os 12 atletas na ordem atual dos
`Team.slots`. A estratégia percebe versões atrasadas desse histórico de acordo com a dificuldade;
ela não recebe objetos internos do `Match`, previsões privadas nem o input do tick corrente.

Cada preparação de saque abre um token de época. No saque da CPU, o atraso de apresentação consome
uma única rolagem de `ai`; o commit estratégico usa o stream do lado e, se a percepção ainda não
estiver pronta, tenta novamente um tick depois sem novo draw de `ai`. Guardas validam partida,
saque, lado e atleta no toss e no hit. Depois da realização física validada, o bridge marca o saque
e libera seu `ServeOutcomeToken`; a mecânica então chama `ball.launch` e publica o contato de
domínio. O token segue pelo `RallyState` e pelos `TouchPlan`.

Os hooks de domínio `MechanicsCtx.onBallContact` e `ScoringCtx.onPointResolved` fecham o outcome
uma única vez: pela primeira recepção adversária válida ou pelo ponto, ainda com o lado sacador
anterior à troca de saque. Esse caminho é interno e independente da telemetria; ausência ou falha
do sink de telemetria não muda memória, decisão nem resolução estratégica. Tokens de partida e
saque descartam callbacks antigos e impedem dupla resolução. Saque, levantamento e ataque da CPU
estão ligados a esse lifecycle adaptativo.

Depois de um passe executado, o coordinator cria `OwnContactRead` somente com a bola já lançada e
o elenco próprio atual. A leitura é combinada com o snapshot adversário atrasado para escolher a
levantadora, comprometer corredor/tempo e preparar o ataque sem reler a defesa. O bind ocorre
depois de o `TouchPlan` receber `planId`, `tacticalRevision` e atleta; mechanics apenas consome a
identidade confirmada. Set alto, rápido e acelerado têm voos distintos; power, placed e tip têm
realizações físicas distintas. Posse, plano ou ponto obsoleto revogam o compromisso, e fallbacks
tipados preservam uma bola jogável sem gerar memória falsa.

No headless, `StrategyTraceCollector` recebe o outbox comprometido e registra candidatas
quantizadas, escolha, ticket, janela de dois draws e outcome terminal. O fechamento de cada batch
exige cardinalidade igual às sequências comprometidas, zero outcome pendente e draws reais iguais
ao budget. `HeadlessStochasticCheckpoint` reúne `RandomHub` e estratégia na fronteira de ponto;
um fingerprint de placar, rotação, tick e epochs impede seu uso como rewind do estado físico.
Restore é transacional e reverte RNG e estratégia se qualquer metade falhar. O browser de produção
não instancia nem retém esse histórico de diagnóstico.

### Pipeline de controle

`InputHub` preserva pressionamentos, solturas e cancelamentos com o horário do evento.
`main.ts` converte o `InputFrame` de espaço de tela com `CameraDirector.inputBasis()` e
entrega somente `ControlFrame` ao jogo. O código em `game/` interpreta a direção sem
conhecer DOM, códigos de tecla ou o dispositivo físico.

`ActionButtonMachine` consome esse quadro uma vez por tick. O limiar do gesto longo é
de 12 ticks e a carga chega ao máximo após mais 30 ticks. Na cortada, os intervalos
são de 7 e 8 ticks para compensar a dilatação do tempo. Um comando até 9 ticks antes
da janela fica em espera. O gesto pertence ao `planId`, sobrevive à troca de atleta do
mesmo plano e é cancelado em uma mudança de plano ou perda de foco. `ActionResolver`
gera `ActionIntent` e `ActionControl` a retém até `Match` entregá-la a `touch` ou `block`.
Todos os dispositivos usam a mesma gramática.

Recepção/defesa e bloqueio passam por `AutoSelector`. O ETA replica o mesmo integrador planar de
`Athlete.update`, inclusive velocidade lateral, aceleração e frenagem. A atribuição inicial não
conta como troca; depois exige score 15% menor, aceita no máximo duas trocas e trava nos 350 ms
finais. Ataque, levantamento e saque permanecem fora desse seletor. O alvo manual é a âncora da
assistência, que corrige no máximo 0,65 m sem acumular ou mover diretamente a atleta.

> Saque, levantamento e ataque da CPU são escolhidos por `strategy/OpponentBrain.ts` sobre opções
> de `CourtZones.ts`. `mechanics/serve.ts` e `mechanics/touch.ts` aplicam qualidade, erro,
> dispersão e trajetória às diretivas já comprometidas; não pontuam candidatas nem retargeteiam.

### Padrão a seguir (strangler, com TDD)

O mesmo método que quebrou o `Match` vale para qualquer mudança em `game/`:

1. **Congele o comportamento com testes primeiro** — regras/lógica pura ganham teste de
   caracterização antes de mover (padrão de `math3d`/`scoring`/`timing`).
2. **Extraia funções puras** (sem estado, sem `this`) e cubra-as.
3. **Estado explícito** (`RallyState`) em vez de campos espalhados no `Match`.
4. **Colaboradores sobre contexto injetado** (`MechanicsCtx`/`ScoringCtx`): o `Match` mantém o
   estado e fornece uma fatia via getters (valores mutáveis) e métodos de intenção (transições
   de estado) — não exponha os internos crus.
5. Rode `npm run check` + `/playtest` a cada passo. Nenhum passo muda comportamento observável;
   se mudar, é bug — investigue (skill `superpowers:systematic-debugging`).

> Meta atingida: cada regra/mecânica testável isoladamente, IA e controle humano plugáveis, e
> nenhum arquivo de `game/` acima de ~300 linhas exceto o próprio `Match` (o orquestrador).

## Convenções de código

Ver [CLAUDE.md](../CLAUDE.md#convenções) e [CONTRIBUTING.md](../CONTRIBUTING.md).
