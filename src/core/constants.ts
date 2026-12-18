// Dimensões oficiais (1 unidade = 1 metro) e tuning central do jogo.

export const COURT = {
  halfLength: 9, // cada lado tem 9m de fundo até a rede
  halfWidth: 4.5, // quadra tem 9m de largura
  netHeight: 2.43,
  attackLine: 3, // linha de 3m a partir da rede
  freeZone: 5, // zona livre ao redor
  floorY: 0,
};

// Física arcade: gravidade um pouco mais forte deixa o jogo mais ágil.
export const GRAVITY = -13.0;
export const BALL_RADIUS = 0.105;

export const NET = {
  // Abaixo desta fração do raio a bola morre na rede; acima, a fita cede.
  tapeThreshold: 0.4,
  loss: 0.55,
  lift: 0.23,
  rebound: 0.06,
  // Resposta visual em metros, segundos e radianos. Sem influência nas colisões.
  maxDisplacement: 0.19,
  fullSpeed: 19,
  frequency: 32,
  damping: 6.9,
  waveSpeed: 13,
  duration: 0.96,
  history: 8,
} as const;

export interface SimulationTiming {
  hz: number;
  maxRealFrame: number;
  maxStepsPerFrame: number;
}

export const SIMULATION_TIMING = {
  hz: 60,
  maxRealFrame: 0.25,
  maxStepsPerFrame: 5,
} as const satisfies SimulationTiming;

/** Envelopes de câmera da apresentação; todos avançam somente pelo dt recebido. */
export const CAMERA_FEEL = {
  baseFov: 55,
  fovKickMax: 6,
  fovAttackSeconds: 0.05,
  fovReleaseSeconds: 0.25,
  fovProjectionEpsilon: 0.01,
  shakeDurationSeconds: 0.3,
  shakeWorldMax: 0.35,
  shakeDesktopPixels: 12,
  shakeTouchPixels: 8,
  shakeFrequency: 45,
  spikeAnticipationSeconds: 0.35,
  pointHold: 0.21,
  pointDistance: 3.72,
} as const;

// Nº máximo de pontos do rastro luminoso da bola (capacidade do ring buffer).
export const TRAIL_MAX_POINTS = 26;

export enum TeamSide {
  HOME = 0,
  AWAY = 1,
} // HOME = humano, lado x negativo

export function sideSign(side: TeamSide): number {
  return side === TeamSide.HOME ? -1 : 1;
}

export function otherSide(side: TeamSide): TeamSide {
  return side === TeamSide.HOME ? TeamSide.AWAY : TeamSide.HOME;
}

export type TouchKind = 'serve' | 'pass' | 'set' | 'spike' | 'block' | 'freeball' | 'dig';

/**
 * Knobs de dificuldade da CPU. Critério 6 do design 2.0: dificuldade NÃO altera física —
 * apenas latência de reação, consistência técnica (probabilidades de erro/qualidade) e
 * decisão. Potência de saque vive em STRATEGIC_SERVE_TUNING.basePower, única para todos.
 */
export interface Difficulty {
  name: string;
  reactionDelay: number; // s até a IA reagir à trajetória
  passQuality: [number, number]; // faixa de qualidade de passe [min,max]
  attackError: number; // prob. de erro no ataque (rede/fora)
  serveError: number; // prob. de erro no saque
  blockChance: number; // prob. de tentar/acertar bloqueio
  digChance: number; // prob. de defender um ataque forte
}

export const DIFFICULTIES: Difficulty[] = [
  {
    name: 'Fácil',
    reactionDelay: 0.42,
    passQuality: [0.3, 0.75],
    attackError: 0.3,
    serveError: 0.18,
    blockChance: 0.22,
    digChance: 0.28,
  },
  {
    name: 'Normal',
    reactionDelay: 0.16,
    passQuality: [0.5, 0.92],
    attackError: 0.08,
    serveError: 0.06,
    blockChance: 0.45,
    digChance: 0.38,
  },
  {
    name: 'Difícil',
    reactionDelay: 0.1,
    passQuality: [0.7, 1.0],
    attackError: 0.05,
    serveError: 0.05,
    blockChance: 0.65,
    digChance: 0.75,
  },
];

// Alturas de contato (m)
export const CONTACT = {
  pass: 1.05, // manchete
  set: 2.25, // toque
  spike: 3.0, // cortada no ápice do pulo
  serve: 2.35, // saque por cima
  blockReach: 3.08, // alcance das mãos no bloqueio
  reach: 1.15, // raio de alcance p/ jogar a bola
  lungeReach: 2.0, // raio de "peixinho" (toque fraco)
  lineMargin: 0.27, // zona de dúvida da defesa além da linha
  lineReadSeconds: 0.018, // bola rápida aumenta a margem para arriscar o contato
};

// Geometria e janela do bloqueio (mechanics/block.ts). blockChance/digChance NÃO ficam
// aqui — são probabilidade por dificuldade e vivem em Difficulty/DIFFICULTIES.
export const BLOCK = {
  window: 0.8, // janela de tempo (s) após o contato em que o bloqueio ainda pode acontecer
  nearNetX: 1.4, // distância máx. na rede (|x|) para o bloqueador contar como "na rede"
  zReach: 0.85, // distância máx. em z entre bloqueador e ponto de cruzamento para alcançar
  guardDistance: 1.22, // aproximação em que as mãos sobem antes da impulsão
  netX: 0.45, // x do bloqueador na rede (espelhado por sideSign)
  jumpReachFactor: 0.5, // ganho de alcance por metro de altura do pulo
  jumpDelayRange: [0.0, 0.12] as const, // faixa de atraso (s) do pulo agendado da IA
  stuffThreshold: 0.5, // limiar de prox p/ STUFF (devolve no chão do atacante)
  softThreshold: 0.95, // limiar de prox p/ pingo jogável (acima disso, explode pra fora)
} as const;

// Sweet-spots e curvas do timing humano (control/timing.ts).
export const HUMAN_TIMING = {
  contactBase: 0.45, // qualidade mínima do toque (timing zerado)
  contactSpan: 0.55, // ganho de qualidade do toque com timing perfeito
  hardPenalty: 0.8, // fator sobre bola forte (penaliza 20%)
} as const;

// Limiares e curvas do saque humano (control/HumanController.ts).
export const SERVE_TUNING = {
  perfectLo: 0.72, // início da zona verde (saque perfeito)
  perfectHi: 0.92, // fim da zona verde (acima arrisca sair longo)
  chargeRate: 1.05, // velocidade de carga/descarga do medidor por s
  tossSeconds: 0.42,
  ballForward: 0.48,
  ballLeft: 0.37,
  ballHeight: 1.28,
  contactForward: 0.25,
  contactRight: 0.16,
  clearanceHi: 1.3, // folga sobre a rede com força mínima (flutuante)
  clearanceLo: 0.16, // folga sobre a rede com força máxima (raspando a fita)
  clearanceJitter: [0.92, 1.08] as const, // ruído multiplicativo da folga
  perfectPower: 0.95, // potência aplicada num saque perfeito
} as const;

// Abaixo deste limiar o saque humano usa um lançamento baixo e contato abaixo do ombro.
export const SERVE_UNDERHAND_POWER = 0.4;

/**
 * Realização física do saque estratégico. O orçamento é invariável: seis draws de `contact`
 * na ordem power, error, errorMode, dx, dz e clearance. Decisão estratégica nunca consome aqui.
 */
export const STRATEGIC_SERVE_TUNING = {
  drawBudget: 6,
  basePower: [0.5, 0.8] as const, // faixa única (ex-Normal); dificuldade não altera física
  longErrorModeBelow: 0.5,
  longErrorDepth: [9.55, 10.85] as const,
  longErrorClearance: [0.3, 0.8] as const,
  netErrorClearance: [-0.5, -0.18] as const,
  validClearancePowerDrop: 0.24,
  validClearanceMin: 0.05,
  families: {
    'float-short': {
      powerBias: -0.08,
      clearance: [0.8, 1.15] as const,
      dispersion: { x: 0.28, z: 0.4 },
      errorMultiplier: 0.7,
      visual: { tossVelocity: 5.15, tossDuration: 0.46, hitDuration: 0.46 },
    },
    'float-deep': {
      powerBias: 0,
      clearance: [0.48, 0.74] as const,
      dispersion: { x: 0.46, z: 0.62 },
      errorMultiplier: 1,
      visual: { tossVelocity: 5.45, tossDuration: 0.5, hitDuration: 0.5 },
    },
    'power-deep': {
      powerBias: 0.1,
      clearance: [0.18, 0.34] as const,
      dispersion: { x: 0.7, z: 0.9 },
      errorMultiplier: 1.35,
      visual: { tossVelocity: 6.1, tossDuration: 0.62, hitDuration: 0.68 },
    },
  },
} as const;

/** Realização física das decisões de levantamento e ataque já comprometidas pela estratégia. */
export const STRATEGIC_OFFENSE_REALIZATION = {
  setDrawBudget: 2,
  attackDrawBudget: 4,
  setDispersion: { x: 0.22, z: 0.32 },
  setApex: { quick: 0.42, accelerated: 0.9, high: 1.55 },
  safety: { depth: 6, lateral: 2.8, apex: 2.2 },
  attackDispersion: { power: 0.55, placed: 0.3, tip: 0.2 },
  attackSpeed: { power: [18, 23], placed: [13, 17] } as const,
  tipApex: 0.68,
  error: {
    netModeBelow: 0.5,
    longDepth: [9.6, 11.2] as const,
    lateral: 4.8,
    netDepth: 0.3,
    netHeight: 1,
  },
} as const;

// Posições-base por slot de rodízio (para o lado HOME, x negativo).
// Slots: 0..5 = posições 1(fundo-dir), 6(fundo-centro), 5(fundo-esq), 4(frente-esq), 3(frente-centro), 2(frente-dir)
// Do ponto de vista de quem olha para a rede no lado HOME: +z é a direita.
export const BASE_SLOTS: { x: number; z: number }[] = [
  { x: -6.5, z: 3.0 }, // pos 1  fundo direita (sacador)
  { x: -6.8, z: 0.0 }, // pos 6  fundo centro
  { x: -6.5, z: -3.0 }, // pos 5  fundo esquerda
  { x: -2.2, z: -3.0 }, // pos 4  frente esquerda (ponteiro)
  { x: -2.0, z: 0.0 }, // pos 3  frente centro
  { x: -2.2, z: 3.0 }, // pos 2  frente direita
];

export const SETTER_SPOT = { x: -0.95, z: 1.1 }; // ponto-alvo do passe (lado HOME; espelhar p/ AWAY)
export const SERVE_SPOT = { x: -9.7, z: 3.2 };

/** Geometria determinística das formações coletivas, expressa no referencial local HOME. */
export const TEAM_TACTICS = {
  courtMargin: 0.35,
  netMargin: 0.45,
  targetSeparation: 0.65,
  setterRelease: { x: -1.15, z: 1.1 },
  reception: [
    { role: 'receive-left', target: { x: -5.4, z: -2.8 } },
    { role: 'receive-center', target: { x: -6, z: 0 } },
    { role: 'receive-right', target: { x: -5.4, z: 2.8 } },
    { role: 'cover-deep', target: { x: -7.6, z: 0 } },
  ],
  // Com levantadora na rede, a atacante do fundo parte de trás da linha de três metros.
  pipe: { role: 'attack-center', target: { x: -4.35, z: 0 } },
  offenseTransition: [
    { role: 'attack-left', target: { x: -2.2, z: -3 } },
    { role: 'attack-center', target: { x: -1.8, z: 0 } },
    { role: 'attack-right', target: { x: -2.2, z: 3 } },
    { role: 'cover-short-left', target: { x: -4.2, z: -1.4 } },
    { role: 'cover-short-right', target: { x: -4.2, z: 1.4 } },
  ],
  attackCoverage: {
    setterDepth: -2.4,
    setterLateralOffset: 1.2,
    shortDepth: -3.2,
    shortLateralOffset: 1.1,
    deepDepth: -6.2,
    oppositeAttackZ: 3.1,
  },
  blockDefense: {
    blockGap: 0.72,
    arrivalRadius: 0.08,
    lanes: [
      { role: 'defend-line', target: { x: -5.7, z: 2.8 } },
      { role: 'defend-cross', target: { x: -5.7, z: -2.8 } },
      { role: 'defend-seam', target: { x: -6.6, z: 0 } },
      { role: 'cover-short-left', target: { x: -3.5, z: -2.5 } },
      { role: 'cover-short-right', target: { x: -3.5, z: 2.5 } },
    ],
  },
} as const;

// Zonas de ataque na rede (z), do lado que ataca
export const ATTACK_ZONES = [-3.1, 0, 3.1]; // esquerda, centro, direita (perspectiva HOME)

export const PLAYER = {
  speed: 6.2, // m/s humano controlado
  aiSpeed: 5.6,
  acceleration: 31, // m/s² — atinge velocidade máxima em ~200 ms
  deceleration: 38, // m/s² — freada curta e legível
  jumpGravity: -22,
  jumpVel: 5.4, // impulso de pulo (ataque)
  blockJumpVel: 5.05,
  height: 1.88,
};

/**
 * Ataque da IA (ai/AiController.ts). No ar a velocidade cai a 25% (Team.ts); pular longe do
 * ponto de contato congelava a aproximação e deixava o levantamento cair sem disputa.
 */
export const AI_ATTACK = {
  jumpLeadSeconds: 0.26, // antecedência do pulo em relação ao contato no ápice
  jumpMaxDistance: 1.25, // distância máx. (m) ao ponto de contato para deixar o chão
} as const;

export const AUTO_SELECTOR = {
  switchAdvantage: 0.15,
  lockWindow: 0.35,
  maxSwitches: 2,
  assistanceRadius: 0.65,
  netMargin: 0.15,
  unreachablePenalty: 10,
  latenessWeight: 4,
  frontRowCost: 0.08,
  coverageCostPerMeter: 0.025,
  movingAwayCost: 0.12,
} as const;

/** Gramática do botão de ação em ticks da simulação fixa de 60 Hz. */
export const ACTION_BUTTON = {
  tapTicks: 12,
  bufferTicks: 9,
  fullChargeTicks: 30,
  deliberateDirection: 0.35,
} as const;

/** Janelas contextuais também expressas em ticks de 60 Hz. */
export const ACTION_WINDOWS = {
  receiveLeadTicks: 48,
  setLeadTicks: 48,
  attackLeadTicks: 42,
  blockLeadTicks: 45,
  freeballLeadTicks: 48,
  receiveIdealTicks: 5,
  setIdealTicks: 5,
  attackIdealTicks: 16,
  blockIdealTicks: 19,
  freeballIdealTicks: 5,
} as const;

/** Transição sem bola entre o apito e a próxima preparação de saque. */
export const POINT_TIMING = {
  nextServe: 1.85,
  celebration: 1.65,
  setWarning: 1,
  banner: 1.32,
} as const;

export const TIMING_FEEDBACK = {
  perfectMin: 0.85,
  goodMin: 0.55,
  onTimeToleranceTicks: 1,
  visualDuration: { perfect: 0.24, good: 0.19, off: 0.15 },
  colors: { perfect: 0xeaffff, good: 0xffd45a, off: 0xff665f },
  haptics: { perfect: [20, 30, 20], good: [15], off: [10] },
} as const;

/**
 * Formato de partida: alvo dos sets iniciais, alvo do set decisivo e caps (§3.2 do design 2.0).
 * `cap === null` significa sem teto (vantagem de 2 obrigatória, formato legado).
 */
export interface MatchFormat {
  name: string;
  sets: number;
  pointsPerSet: number; // alvo dos sets não decisivos
  decidingPoints: number; // alvo do set decisivo
  cap: number | null; // teto dos sets não decisivos
  decidingCap: number | null; // teto do set decisivo
}

/** Fatia do formato usada pelas regras puras (sem o nome de exibição). */
export type SetScoringFormat = Omit<MatchFormat, 'name'>;

export const MATCH_FORMATS: MatchFormat[] = [
  {
    name: 'Oficial — melhor de 3 (11·11·7)',
    sets: 3,
    pointsPerSet: 11,
    decidingPoints: 7,
    cap: 15,
    decidingCap: 11,
  },
  {
    name: 'Rápida — 1 set de 15',
    sets: 1,
    pointsPerSet: 15,
    decidingPoints: 15,
    cap: null,
    decidingCap: null,
  },
  {
    name: 'Clássica — melhor de 3 a 25',
    sets: 3,
    pointsPerSet: 25,
    decidingPoints: 25,
    cap: null,
    decidingCap: null,
  },
];

/** Paleta 2.0 (§6.1): azul-marinho + teal + coral; bola e equipes com o maior contraste. */
export const COLORS = {
  homeJersey: 0x1565e8,
  homeShorts: 0x0c2f6b,
  awayJersey: 0xc9302c, // carmim profundo: identidade vermelha sem brigar com o piso coral
  awayShorts: 0x6e1210,
  floorCourt: 0xe0704a, // taraflex coral
  floorZone: 0xd4603c, // faixa de ataque, coral mais profundo
  floorFree: 0x1f6f6a, // zona livre teal
  lines: 0xf7f5f0,
  net: 0xeeeeee,
  arenaSteps: 0x2a3644, // arquibancada azul-marinho
  arenaFaces: 0x202c3a,
  arenaWall: 0x152030,
  arenaCeiling: 0x101823,
  bannerWall: 0x1c4a52, // placas com acento teal
  background: 0x0b1420, // fundo/fog: mais escuro que a quadra, sempre
};

/**
 * Tiers de qualidade (§10.1), aplicados pela apresentação (main.ts). O QualityManager decide
 * trocas por frame time com histerese e SOMENTE entre pontos; física/simulação não mudam.
 */
export const QUALITY_TIERS = [
  {
    name: 'baixo',
    dpr: 1.25,
    shadowRes: 1024,
    crowdDensity: 0.55,
    particleScale: 0.5,
  },
  {
    name: 'medio',
    dpr: 1.5,
    shadowRes: 2048,
    crowdDensity: 0.73,
    particleScale: 1,
  },
  { name: 'alto', dpr: 2, shadowRes: 2048, crowdDensity: 1, particleScale: 1 },
] as const;

// Torcida instanciada (~1300 pessoas). A animação (pulo/ola) roda no vertex shader com
// atributos por instância (Fase 8) — custo de CPU por frame O(1), sem reupload de buffer.
export const CROWD = {
  density: 1, // fração de assentos ocupados no desktop
  densityLow: 0.55, // fração de assentos ocupados no celular
};

/** Leituras do direcional durante uma jogada, em metros e segundos simulados. */
export const DIRECT_PLAY = {
  direction: 0.35,
  minAlignment: 0.12,
  stickiness: 0.065,
  distanceWeight: 0.014,
  passWindow: 0.5,
  basicTiming: 0.3, // contato simples de quem chegou à marca, sem o bônus de tempo do botão
  platformRadius: 1.05,
  cursorRadius: 0.65,
  turnCos: Math.cos(Math.PI / 18), // ignora oscilação menor que 10º no analógico
  serveAimRate: 5,
  spikeAimRate: 15,
  focusSeconds: 0.39,
  focusScale: 0.34,
  jumpLead: 0.32,
  blockLead: 0.24,
  // Bloqueio já comprometido no ar: duas mãos, meia largura dos ombros e raio da bola.
  handSpan: 0.43,
  // Compromisso lateral da dupla em relação ao ponto do levantamento.
  protectLine: 0.52,
  protectCross: 0.64,
  protectMiddle: 0.2,
  fingerBand: 0.09,
  toolSpeed: 16,
  deflection: { forward: 0.17, lateral: 0.5, rise: 0.15, maxSpeed: 9 },
  handHeight: 2.5, // dedos estendidos mais o raio da bola, antes da impulsão
  blockDepth: 0.78, // limite do último passo para pressionar a rede
  contactOffset: 0.365,
  pipeDepth: [COURT.attackLine + 0.08, COURT.attackLine + 0.2],
  pipeAim: 7.9,
  takeoffMargin: 0.24, // a ponta do tênis ainda precisa estar atrás da linha
  attackTapTicks: 7,
  attackChargeTicks: 8,
  topspin: 5.8,
  powerSpeed: [15, 24],
  placedSpeed: [11, 16],
  flightTime: [0.28, 0.85],
  tipApex: 0.65,
  shotDispersion: 1.65,
  impactScale: 0.22,
  impactSeconds: 0.14,
} as const;

// Seis segundos simulados do rali, com um breve trecho da queda após o apito.
export const REPLAY = { seconds: 6, hz: 30, finish: 0.45 } as const;
