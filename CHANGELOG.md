# Changelog

Todas as mudanças notáveis do Pró Volei. Formato baseado em
[Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/); versionamento
[SemVer](https://semver.org/lang/pt-BR/).

## [3.0.0] — 2026-12-18

### Adicionado

- Câmera atrás da equipe, indicação da destinatária em tempo real e escolha pelo direcional
  na recepção e no levantamento. Ataque pelo meio a partir do fundo quando a levantadora está na rede.
- Mouse com projeção na quadra, controles padrão Gamepad API (DualSense e Xbox), vibração
  opcional, pausa no toque e guia de comandos acessível pelo título e pela pausa.
- Preparação da cortada em câmera lenta, indicação das mãos do bloqueio, potência, largada,
  colocada, ataque explorando os dedos e velocidade da bola em km/h.
- Treino até cinco com reposição, aproveitamento e mapa de cada ataque. Replay com três
  câmeras, três velocidades, barra de tempo e acesso direto ao contato.
- Arena com nova iluminação, arquibancada, foco em profundidade, reflexos e torcida articulada.
- **Visual → Elenco 3D** permite girar cada uma das 12 atletas, aproximar o rosto e ver a
  comemoração. As jogadoras ganharam rostos próprios, expressões, tênis, uniformes com
  escudo, dedos articulados e penteados que reagem à corrida, ao salto e à aterrissagem.
- Esqueleto com 23 ossos, poses interpoladas entre passos e três níveis de detalhe.
- Trilha original *Virada*, passos, derrapagens, diferentes timbres de bola, espaço estéreo,
  reverberação, transições de torcida e som do golpe no replay.
- Tela inicial e placar redesenhados. Medidor de FPS disponível com `?fps`.
- Rastreio da bola pela cabeça das atletas, com clamp anatômico e retorno suave ao neutro.
- Saque por baixo visual quando a carga do medidor humano é baixa e aterrissagem de absorção após
  cortada/bloqueio — apenas apresentação: trajetória e resultado do saque continuam decididos por
  `finishServe`.
- Cabelo 2.0: osso `hairTail` no esqueleto, penteados compostos (rabo, trança, longo, coque) e
  pêndulo amortecido determinístico por dt.
- Textura taraflex procedural no piso e environment map procedural (`RoomEnvironment`) por tier.

### Modificado

- A física da cortada usa o mesmo cálculo para a mira e a trajetória, com rotação para a frente.
  O salto segue uma curva analítica até nos passos com contato. A fita desvia a bola e oscila.
- A defesa antecipa a trajetória, compromete o bloqueio antes da escolha final e deixa passar
  bolas claramente fora. A dificuldade mantém a mesma física.
- Replay e mapa carregam sob demanda. A PWA armazena todas as dependências localmente.
  O formato de save permanece compatível com a versão 2.0.
- Dependências de desenvolvimento atualizadas e cache identificado pelo conteúdo do build.
- Renderer usa `powerPreference: 'high-performance'`.
- QualityManager baixa o tier quando o p95 fica pior que ~55 fps (alvo 60 fps sempre).
- Torcida animada inteiramente em vertex shader (custo de CPU por frame O(1)), com corpo em cor de
  camisa e cabeça em tom de pele próprio; segmentos de geometria enxutos para caber no orçamento
  §10.2 de triângulos no tier móvel padrão (~230 mil).
- Poses de jogada (manchete, toque, cortada, bloqueio, saque) com preparação, contato e
  finalização do gesto.

### Corrigido

- Comandos no fim de um quadro longo deixam de se perder por arredondamento do relógio.
- O saque que morre na rede dá ponto à recepção. O gesto da árbitra no replay segue
  o instante original do apito.
- Sombra usa `PCFShadowMap`: `PCFSoftShadowMap` foi descontinuado no three r185 (caía em PCF e
  emitia warning no console).

## [2.0.0] — 2026-07-19

### Adicionado

- Persistência local versionada com migrações, validação, fallback seguro e reset de progresso que
  preserva as preferências do jogador.
- Copa curta com quatro confrontos, identidades táticas próprias e retomada integral offline.
- Quatro recompensas cosméticas apenas de apresentação: uniforme, paleta, quadra e efeito visual.
- Painel de opções com acessibilidade, escalas de HUD, assistência de timing, navegação por teclado
  e preferências de áudio, legendas, vibração e movimento reduzido.
- Recuperação global para erros fatais e perda real do contexto WebGL, com pausa segura da
  simulação/entrada/áudio, uma tentativa de restauração e fallback de recarregamento.
- Metadados de release validados e visíveis em OPÇÕES (`v2.0.0 · <sha>`), vinculando o artefato ao
  commit publicado.
- Núcleo de controle 2.0 com `InputHub` timestamped, `InputFrame`, `ControlFrame` e mapeamento de
  direção relativo à câmera.
- Testes determinísticos de bordas, cancelamento, composição teclado/touch e teste Chromium de
  dois toques simultâneos com hit-testing real.
- Simulação fixa a 60 Hz com câmera lenta determinística, limite de 250 ms/5 ticks, diagnóstico de
  stalls e consumo de input no cutoff real exato de cada tick.
- Timeline analítica para callbacks, contatos, pulos, rede, antena e chão, com ordenação estável e
  tolerância numérica determinística nas fronteiras.
- Interpolação visual de bola, atletas, rotação, salto, marker, sombra e rastro entre snapshots da
  simulação, sem contaminar regras ou IA.
- AutoSelector para recepção/defesa e bloqueio com ETA 2D igual ao movimento real, custos táticos,
  histerese de 15%, máximo de duas trocas por plano e lock nos 350 ms finais.
- Movimento planar com aceleração/frenagem arcade e assistência de alvo limitada a 0,65 m, sem
  teleporte nem corrida humana automática até o contato.
- Máquina contextual única para Espaço/toque com tap abaixo de 12 ticks, hold/carga progressiva,
  buffer de 9 ticks, cancelamento por lifecycle e identidade vinculada ao plano.
- Técnicas semânticas para saque flutuante/potente, manchete/mergulho, set alto/rápido,
  largada/ataque colocado/cortada, bloqueio rápido/penetrante e terceiro toque para a quadra rival.
- Feedback compacto da ação no anel da atleta, snapshot DEV readonly e E2E determinístico da
  mesma gramática no teclado e no multitouch com joystick simultâneo.
- Feedback de timing sincronizado, câmera broadcast com safe frame, envelopes determinísticos de
  FOV/shake e modo reduced motion.
- `RandomHub` com streams independentes, simulação headless CPU×CPU, `RallyJournal` v1 e
  `TacticalTrace` reproduzíveis em 30/60/120 Hz.
- `TeamBrain`/`TeamTacticsSystem` para recepção, transição, cobertura de ataque, defesa por
  corredores e bloqueio simples/duplo coordenado das seis atletas.
- `OpponentBrain` puro com percepção pública atrasada, memória curta e compromissos causais de
  saque, levantamento e ataque para os dois lados no headless.
- Execução estratégica de saques float/power, sets alto/rápido/acelerado e ataques
  power/placed/tip, com fallbacks físicos seguros e sem retarget.
- `StrategyTrace` canônico e `HeadlessStochasticCheckpoint` transacional para auditar candidatas,
  outcomes, budget de RNG e restaurar RNG+estratégia sem rebobinar o `Match`.
- Formato oficial 2.0 de partida: melhor de 3 com sets a 11/11/7, diferença de 2 e caps
  15/15/11 ("no cap vence quem marcar o ponto"), agora o formato padrão do menu.
- Métricas de balanceamento no runner headless: side-outs, classificação decisivo/erro gratuito,
  corredores de destino do ataque e partidas completas com resumo por set (`runHeadlessMatches`).
- Baterias de regressão do balanceamento como gates: 1.000 rallies/20 seeds (mediana de contatos,
  share decisivo, zona máxima) e 30 partidas/10 seeds (mediana e p90 de duração) na dificuldade
  Normal, dentro das faixas do design 2.0 (§4.3/§3.2).
- Atleta 2.0 com esqueleto real: 19 ossos nomeados, malha `SkinnedMesh` procedural por região de
  material (5 draw calls por atleta) e as 12 poses portadas para espaço de osso, adotada como
  personagem padrão. Draw calls da cena em rally caíram de ~515 para 235; idle passou a ser
  determinístico por dt e o decal de camisa é injetável (constrói em Node sem DOM).
- Locomoção direcional e IK: corrida frontal/lateral com freada e inclinação, solver analítico
  de dois ossos, foot planting (deslize ≤ 0,15 m) e mãos buscando o ponto analítico do contato
  (≤ 0,12 m quando alcançável), com antecipação vinda do plano do rally via canal opcional do
  `CharVisual` (`setPlanarMotion`/`setContactAim`).
- Elenco nomeado 2.0: 12 atletas fictícias com identidades visuais próprias (altura, porte,
  penteado — incluindo coque e trança novos —, pele e cabelo), Elisa/Heloisa/Isabela
  preservadas e o time vermelho deixou de ser genérico; galeria determinística DEV-only
  (`?gallery`) para aceite visual do elenco.
- Arena premium (§6.1): paleta navy/teal/coral centralizada em `COLORS` (quadra coral, zona
  livre teal, arquibancada azul-marinho, torcida com tintas silenciadas da identidade),
  contra-luz fria de transmissão, taraflex com brilho e anel duplo ciano da atleta controlada
  (dupla codificação forma+cor, legível para daltonismo).
- Quality tiers (§10.1): `QualityManager` com janela p95, histerese e cooldown, trocando tier
  somente na entrada do estado de ponto; tiers aplicam pixel ratio, resolução de sombra,
  densidade/cadência da torcida e escala de partículas (`?tier=` força em DEV). Arquibancada
  mesclada por material (48 meshes → 2): rally no tier alto caiu para 218–226 draw calls.
- Orientation gate completo (§7.1): em touch, portrait abre a área de menu (girar + novo jogo +
  sair) com jogo congelado e áudio suspenso; landscape retoma sozinho e a primeira abertura na
  horizontal já entra na partida rápida padrão; fim de partida em landscape tem resultado
  compacto com contagem de revanche in-place (girar cancela). JOGAR DE NOVO reinicia sem
  recarregar a página também no desktop.
- Layout touch por polegares: ação no terço esquerdo, joystick flutuante no terço direito,
  ponteiros simultâneos e centro livre; o HUD esportivo compacto usa dicas transitórias e três
  escalas sem encobrir a quadra nos viewports mobile suportados.
- Mixer Web Audio em quatro canais (`master`, `effects`, `crowd`, `music`) com limiter,
  espacialização, agenda pelo relógio de áudio, preferências locais resilientes, legendas de
  eventos e haptics opcionais.
- PWA instalável com manifest, ícone local, loading shell e service worker gerado pelo build. O
  app shell usa cache versionado/atômico, update somente em estado seguro e suporta reload mais
  uma partida completa sem rede.
- Ferramental de qualidade: ESLint 10 (flat config) + Prettier 3, `.editorconfig`,
  `.gitattributes` (LF), `.nvmrc` (Node 22).
- Testes com Vitest 4 e primeira suíte cobrindo os solvers balísticos (`math3d`).
- CI no GitHub Actions: typecheck · lint · format · test · build em push em main.
- Deploy contínuo do GitHub Pages após cobertura, build e smoke do `dist`, usando
  `checkout@v7`, `setup-node@v6`, `upload-pages-artifact@v5`, `configure-pages@v6` e
  `deploy-pages@v5`.
- Scripts npm: `typecheck`, `lint`, `lint:fix`, `format`, `format:check`, `test`,
  `test:watch`, `check`.
- Documentação: `CLAUDE.md`, `CONTRIBUTING.md`, `CHANGELOG.md`,
  `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/deployment/*`, `docs/claude-code-setup.md`.
- Campo `engines` no `package.json` (Node ≥ 20.19).

### Alterado

- Renderização mobile usa sombras blob instanciadas, enquanto desktop preserva sombras dinâmicas;
  a matriz Chromium/Firefox/WebKit e perfis Pixel 5/iPhone 12 permanece dentro dos orçamentos.
- Dependências compatíveis atualizadas para os patches finais de Vite 8, ESLint 10, Prettier 3,
  typescript-eslint 8 e tipos do Three.js, sem vulnerabilidades conhecidas no `npm audit`.
- Dificuldade não altera mais a física: a potência do saque usa uma faixa única
  (`STRATEGIC_SERVE_TUNING.basePower`) no lugar do multiplicador legado `servePower` por
  dificuldade (critério 6 do design 2.0). Knobs do Normal re-tunados (reação 0,16 s, erros de
  saque/ataque 6%/8%, defesa 38%, perfil estratégico mais explorador) para as faixas §4.3.
- A atacante da CPU só pula perto do ponto de contato e inicia a aproximação da jogada própria
  imediatamente; levantamento como terceiro toque vira bola para a quadra rival; o quick-center
  aceita a central chegando junto com a bola (folga de 0,2 s), espalhando os corredores de ataque.
- Gameplay do teclado simplificado para setas + Espaço; touch agora alimenta diretamente o mesmo
  contrato semântico, com ownership e captura de ponteiro.
- Em telas touch, portrait pausa a partida e pede rotação; landscape retoma o jogo com o máximo de
  área útil e controles simultâneos.
- `HumanController` deixou de consultar teclas/DOM; a direção do levantamento substitui A/W/D e
  cancelamentos de blur/pausa não fabricam release de ação.
- `Match` delega a segmentação temporal a `MatchTimeline`; regras e física não dependem mais do FPS
  de renderização, e pausa/resume não reapresenta snapshots antigos.
- Stalls acima de 250 ms cancelam ação/carga sem apagar setas ou joystick mantidos; o smoke de
  produção força um frame de 350 ms para proteger esse comportamento em hardware lento.
- `TouchPlan` ganhou identidade monotônica; rebind de atleta preserva timing, mira e ação do mesmo
  plano, e o bloqueio usa um canal HOME separado da atacante AWAY.
- CI ampliado: typecheck de produção/testes/configs, cobertura V8 de todo `src`, build e smoke
  Chromium do artefato servido por `vite preview`.
- O mesmo `dist/` aprovado pelo job `check` agora é publicado automaticamente pelo job `deploy`.
  O primeiro deploy foi o run `29201051491` attempt 1 (`c917145`) e o segundo foi o run
  `29201410995` attempt 1 (`da18cbd`). O rollback pelo attempt 2 do primeiro run promoveu
  `c917145` no deployment `5414503098`; o attempt 2 do segundo restaurou `da18cbd` no deployment
  `5414518284`. Ambos os deployments ficaram verdes e passaram smoke público, concluindo a Fase
  1C e autorizando a Fase 1D.
- A Fase 1D removeu o caminho concorrente após o run `29202163302` do SHA `dcba25b` e o deployment
  `5414657439` ficarem verdes. O smoke público passou antes e depois da exclusão; Pages permaneceu
  em workflow/HTTPS, com policy `main`, e o remoto passou a listar somente `main`.
- Design da versão 2.0 aprovado: controles de setas + ação contextual, IA coletiva,
  personagens locais animados, experiência mobile landscape e Copa curta. A implementação ocorre
  em fases; esta entrada não anuncia essas features como disponíveis na v1.1.
- Política offline permite assets locais originais/licenciados e continua proibindo URLs remotas
  em runtime.
- Baseline de formatação do código aplicado com Prettier.
- `PLAN.md` movido para `docs/history/PROTOTYPE-PLAN.md` (registro histórico do protótipo);
  o planejamento vivo agora é `docs/ROADMAP.md`.

### Corrigido

- Removidas duas pendências apontadas pelo lint (atribuição inútil em `Match.ts`,
  variável morta em `Team.ts`) — sem mudança de comportamento.

### Removido

- `KeyState`, WASD de gameplay, zonas touch clicáveis e todos os `KeyboardEvent` sintéticos usados
  por joystick, ação e pausa.
- Script npm e pacote do deploy legado, seguidos pela exclusão da branch `gh-pages`. O SHA
  histórico de recuperação `15f9c244f7ab6fb58a4114a926d3c061a087a336` foi registrado, mas não
  precisou ser usado porque o smoke pós-exclusão permaneceu verde.

---

## [1.1.0] — protótipo

Estado herdado do desenvolvimento inicial (feito no macOS). Marco de referência.

### Adicionado

- Jogo de vôlei 3D completo e jogável: humano vs CPU, 6×6, quadra oficial.
- Motor de rally com regras reais (rally point, 3 toques, rodízio, bloqueio não conta,
  set/match point com vantagem de 2, formatos de 1 set a 15 ou melhor de 3 a 25).
- IA em 3 dificuldades (Fácil/Normal/Difícil).
- Câmera broadcast dinâmica com spike-cam e slow-motion; efeitos, torcida (~1500), juiz.
- Controles de teclado e de toque (celular). Deploy no GitHub Pages.
- Jogadoras personalizadas (Elisa, Heloisa, Isabela) com nomes e visuais.

> Histórico detalhado das fases de construção em
> [docs/history/PROTOTYPE-PLAN.md](docs/history/PROTOTYPE-PLAN.md) e no `git log`.
