import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import './style.css';
import { Court } from './world/Court';
import { ArenaFocus } from './world/ArenaFocus';
import { Arena } from './world/Arena';
import { Crowd } from './world/Crowd';
import { Referee } from './world/Referee';
import { Ball } from './entities/Ball';
import { Effects } from './systems/Effects';
import { CameraDirector } from './systems/CameraDirector';
import { PRACTICE_FORMAT } from './game/mechanics/AttackPractice';
import { Match, type MatchStats } from './game/Match';
import { CursorProjection } from './systems/camera/CursorProjection';
import { GamepadInput } from './core/input/GamepadInput';
import { bindMouse } from './core/input/MouseInput';
import { Input } from './core/Input';
import { FloorAudio } from './core/audio/FloorAudio';
import { AudioEngine } from './core/AudioEngine';
import { PlayGuide } from './ui/PlayGuide';
import { HUD } from './ui/HUD';
import { Menu, type CupResultView } from './ui/Menu';
import { TouchControls } from './ui/TouchControls';
import { AppState, nextAppState } from './ui/appState';
import { COLORS, QUALITY_TIERS, SIMULATION_TIMING } from './core/constants';
import { QualityManager } from './core/quality/QualityManager';
import { FpsMeter } from './core/quality/FpsMeter';
import { exporDebugHabilitado } from './core/debug';
import { mapScreenToCourt } from './core/input/CameraSpaceMapper';
import { FixedStepRunner, type FixedStepDiscard } from './core/time/FixedStepRunner';
import { SlowMotionClock } from './core/time/SlowMotionClock';
import { Haptics } from './systems/Haptics';
import { PresentationFeedback } from './systems/PresentationFeedback';
import { detectMotionProfile } from './systems/camera/MotionProfile';
import { createSafeFrame } from './ui/SafeFrameLayout';
import type { SafeFrame, ScreenRect } from './systems/camera/CameraFrame';
import { parseSeed, RandomHub } from './core/random';
import type { RallyJournal, RallyJournalEntry } from './game/simulation/RallyJournal';
import type { SimulationTelemetryPort } from './game/simulation/SimulationTelemetry';
import { loadAudioSettings, type AudioSettingsStorage } from './core/audio/AudioSettings';
import { registerPwa, type PwaCoordinator } from './platform/PwaCoordinator';
import { bindAudioUnlock } from './platform/AudioUnlock';
import { AppRecovery } from './platform/AppRecovery';
import { createSaveRepository, type SaveStorage } from './platform/save/SaveRepository';
import { CupSession, recordCareerResult, type CupMatchConfig } from './meta/cup/CupSession';
import { CUP_OPPONENTS } from './meta/cup/CupOpponents';
import { COSMETIC_CATALOG, cosmeticById, cosmeticFallback } from './meta/cosmetics/CosmeticCatalog';
import { cosmeticSelection, selectCosmetic } from './meta/cosmetics/CosmeticProgress';
import {
  resolveAccessibilityPreferences,
  type EffectiveAccessibilityPreferences,
} from './meta/preferences/AccessibilityPreferences';

const app = document.getElementById('app')!;
const recovery = new AppRecovery(app);
recovery.bindGlobal(window);
const loadingShell = document.getElementById('loading-shell');
let loadingShellRemoved = false;
function finishLoading(): void {
  if (loadingShellRemoved) return;
  loadingShellRemoved = true;
  loadingShell?.remove();
}
const debugWindow = window as unknown as {
  __match?: Match;
  __renderer?: THREE.WebGLRenderer;
  __controlFrame?: {
    simulationTick: number;
    screenAxis: { right: number; up: number };
    actionDown: boolean;
  };
  __selection?: ReturnType<Match['selectionSnapshot']>;
  __action?: ReturnType<Match['actionSnapshot']>;
  __feedback?: ReturnType<PresentationFeedback['snapshot']>;
  __cameraFrame?: ReturnType<CameraDirector['presentationSnapshot']>;
  __seed?: number;
  __random?: ReturnType<RandomHub['snapshot']>;
  __journal?: readonly Readonly<RallyJournalEntry>[];
  __journalHash?: string;
  __journalSerialized?: string;
  __readJournal?: () => {
    entries: readonly Readonly<RallyJournalEntry>[];
    hash: string | null;
    serialized: string | null;
  };
  __simulationClock?: {
    tick: number;
    simulationSeconds: number;
    alpha: number;
    discardedWallSeconds: number;
    discardedSimulationSeconds: number;
  };
};

// Uma tela sensível ao toque não deve transformar um notebook em celular.
// A entrada primária define a abertura e a orientação. Outros dispositivos seguem disponíveis.
const emulateTouch = new URLSearchParams(location.search).has('touch');
const canTouch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
const isTouch =
  emulateTouch ||
  matchMedia('(pointer: coarse)').matches ||
  (canTouch && !matchMedia('(pointer: fine)').matches);
if (isTouch) document.body.classList.add('touch');

function freshSeed(): number {
  const values = new Uint32Array(1);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(values);
    return values[0]!;
  }
  return (Date.now() ^ Math.floor(performance.timeOrigin)) >>> 0;
}

const matchSeed = parseSeed(new URLSearchParams(location.search).get('seed')) ?? freshSeed();
const randomHub = new RandomHub(matchSeed);
const debugEnabled = exporDebugHabilitado({ dev: import.meta.env.DEV, search: location.search });
const autoplay = debugEnabled && new URLSearchParams(location.search).has('autoplay');
// Só ferramentas de reprodução usam serialização e hash a cada quadro.
const Journal = debugEnabled ? (await import('./game/simulation/RallyJournal')).RallyJournal : null;
let debugJournal: RallyJournal | null = null;
const debugTelemetry: SimulationTelemetryPort | undefined = debugEnabled
  ? { emit: (event) => debugJournal?.emit(event) }
  : undefined;

// ---------- renderer ----------
let renderer: THREE.WebGLRenderer;
try {
  // powerPreference força o browser a usar a GPU de alto desempenho (notebooks com GPU dupla).
  // NÃO usar failIfMajorPerformanceCaveat: o CI roda WebGL por software e o smoke quebraria.
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (error) {
  const detail = error instanceof Error ? ` ${error.message}` : '';
  recovery.showFatal(`Não foi possível iniciar a renderização WebGL.${detail}`);
  finishLoading();
  throw error;
}
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouch ? 1.5 : 2));
renderer.shadowMap.enabled = true;
// PCFShadowMap em todos os dispositivos: PCFSoftShadowMap foi descontinuado no three r185
// (o renderer cai em PCF e emite warning no console). Sombra suave "de verdade" exigiria
// VSMShadowMap com tuning de blur — fora do escopo desta fase.
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.background);
scene.fog = new THREE.Fog(COLORS.background, 45, 90);

// Textura pré-filtrada só nos perfis que a utilizam. O conteúdo de um render target
// precisa ser reconstruído depois da perda de contexto, mesmo com o objeto JS intacto.
let reflectionMap: THREE.WebGLRenderTarget | null = null;
function arenaReflections(): THREE.Texture {
  if (!reflectionMap) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    try {
      reflectionMap = pmrem.fromScene(room, 0.04);
    } finally {
      room.dispose();
      pmrem.dispose();
    }
  }
  return reflectionMap.texture;
}
scene.environmentIntensity = 0.35;

// ---------- mundo (qualidade reduzida no celular) ----------
const court = new Court();
const arena = new Arena(isTouch);
const crowd = new Crowd(arena);
const referee = new Referee();
const effects = new Effects();
arena.stands.add(crowd.group);
scene.add(court.group, arena.group, referee.group, effects.group);
const arenaFocus = new ArenaFocus(renderer, scene, arena.stands);

// ---------- tiers de qualidade (§10.1) ----------
// Tier inicial por capacidade (touch = médio); ?tier=0|1|2 força em DEV/?debug para testes.
const tierParam = debugEnabled
  ? Number(new URLSearchParams(location.search).get('tier') ?? Number.NaN)
  : Number.NaN;
const forcedTier =
  Number.isInteger(tierParam) && tierParam >= 0 && tierParam < QUALITY_TIERS.length;
const initialTier = forcedTier ? tierParam : isTouch ? 1 : 2;
const quality = new QualityManager(initialTier, !forcedTier);
const fpsMeter = new FpsMeter();
let setAthleteDetail: ((tier: number) => void) | undefined;
let applyTeamShadowQuality: (enabled: boolean) => void = () => {};
function applyQualityTier(tier: number): void {
  const q = QUALITY_TIERS[tier];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.dpr));
  arena.setShadowResolution(q.shadowRes);
  crowd.setQuality(q.crowdDensity);
  arenaFocus.setEnabled(tier > 0);
  effects.particleScale = q.particleScale;
  applyTeamShadowQuality(!isTouch && tier > 0);
  setAthleteDetail?.(tier);
  // Environment só nos tiers médio/alto — no baixo, economiza amostragem por fragmento.
  scene.environment = tier >= 1 ? arenaReflections() : null;
}
applyQualityTier(quality.tier);
let lastMatchStateForQuality = '';
let lastActiveForQuality = false;

const systemMotionProfile = detectMotionProfile(window.matchMedia.bind(window));
const director = new CameraDirector(window.innerWidth / window.innerHeight, systemMotionProfile);
const input = new Input();
let saveStorage: (AudioSettingsStorage & SaveStorage) | null = null;
try {
  saveStorage = window.localStorage;
} catch {
  // Safari privado/políticas corporativas podem bloquear até o getter do storage.
}
const saveRepository = createSaveRepository(saveStorage, {
  legacyAudio: loadAudioSettings(saveStorage),
});
const cupSession = new CupSession(saveRepository);
const initialSave = saveRepository.snapshot();
let effectiveAccessibility: Readonly<EffectiveAccessibilityPreferences> =
  resolveAccessibilityPreferences(initialSave.preferences, systemMotionProfile);
const audio = new AudioEngine(initialSave.preferences.audio, () =>
  THREE.MathUtils.clamp(director.ballPos.z / 9, -0.65, 0.65),
);
bindAudioUnlock(document, audio);
const floorAudio = new FloorAudio(audio);
const haptics = new Haptics();
const cursorProjection = new CursorProjection();
const pad = new GamepadInput(input, (command) => {
  if (recovery.blocked) return;
  if (appState === 'playing' && !portraitBlocked) {
    if (command === 'pause') togglePause();
    return;
  }
  if (command === 'confirm' && appState === 'title') audio.init();
  menu.padCommand(command);
});
window.addEventListener('blur', () => pad.reset());
const feedback = new PresentationFeedback([effects, audio, haptics, pad]);
const hud = new HUD(app, new URLSearchParams(location.search).has('fps'));
document.getElementById('unlock-audio')!.addEventListener('click', () => audio.init());
const guide = new PlayGuide(document.getElementById('hud')!, director.camera);
audio.setCaptionSink(({ text, durationMs }) => hud.caption(text, durationMs));
hud.setScale(initialSave.preferences.hudScale);
const menu = new Menu(app, isTouch, initialSave.preferences);
menu.onSelectionChange = (difficulty, format) => {
  saveRepository.update((current) => ({
    ...current,
    preferences: { ...current.preferences, difficulty, format },
  }));
};
function refreshCupMenu(): void {
  const cup = cupSession.snapshot().cup;
  menu.setCupState({
    completed: cup.completed,
    rounds: CUP_OPPONENTS.map((opponent, index) => ({
      name: opponent.name,
      round: opponent.round,
      identity: opponent.identity,
      rewardId: opponent.rewardId,
      losses: cup.attempts[index] ?? 0,
      status: index < cup.currentRound ? 'won' : index === cup.currentRound ? 'current' : 'locked',
    })),
  });
}
refreshCupMenu();
function refreshCosmeticsMenu(): void {
  const unlocks = cupSession.snapshot().unlocks;
  const selected = cosmeticSelection(unlocks);
  menu.setCosmeticsState(
    COSMETIC_CATALOG.map((entry) => ({
      id: entry.id,
      category: entry.category,
      name: entry.name,
      requirement: entry.requirement,
      unlocked: unlocks.unlocked.includes(entry.id),
      selected: selected[entry.category] === entry.id,
    })),
  );
}
refreshCosmeticsMenu();
menu.setPreferencesState(initialSave.preferences);
const touch = isTouch || canTouch ? new TouchControls(app, input) : null;
if (touch) {
  touch.onPause = togglePause;
  if (!emulateTouch) touch.enableMixedInput(app, isTouch);
}
window.addEventListener('blur', () => touch?.resetPointers());
hud.show(false);

const cameraOverlaySelectors = [
  '#scoreboard',
  '#hint',
  '#caption',
  '#meter',
  '#zones',
  '#tc-stick',
  '#tc-action',
] as const;
let cameraLayoutDirty = true;
let meterWasVisible = false;
let zonesWereVisible = false;
let cameraSafeFrame: Readonly<SafeFrame> = createSafeFrame(
  { width: window.innerWidth, height: window.innerHeight },
  { top: 0, right: 0, bottom: 0, left: 0 },
  [],
);

function markCameraLayoutDirty(): void {
  cameraLayoutDirty = true;
}

function measureCameraSafeFrame(): Readonly<SafeFrame> {
  const rootStyle = getComputedStyle(document.documentElement);
  const inset = (name: string) => Number.parseFloat(rootStyle.getPropertyValue(name)) || 0;
  const overlays: ScreenRect[] = [];
  for (const selector of cameraOverlaySelectors) {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) continue;
    // Os controles laterais não devem recortar toda a metade inferior da tela.
    if (selector === '#tc-stick' || selector === '#tc-action') continue;
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')
      continue;
    const rect = element.getBoundingClientRect();
    overlays.push({ x: rect.x, y: rect.y, width: rect.width, height: rect.height });
  }
  return createSafeFrame(
    { width: window.innerWidth, height: window.innerHeight },
    {
      top: inset('--safe-area-top'),
      right: inset('--safe-area-right'),
      bottom: inset('--safe-area-bottom'),
      left: inset('--safe-area-left'),
    },
    overlays,
  );
}

// Gate de orientação (§7.1): a instrução de girar agora vive no menu de portrait (Fase 5A).
const portraitQuery = matchMedia('(orientation: portrait)');
let portraitBlocked = isTouch && portraitQuery.matches;

// ---------- tempo de simulação ----------
const slowMotionClock = new SlowMotionClock();
const fixedStepRunner = new FixedStepRunner(slowMotionClock);
function slowMo(scale: number, dur: number): void {
  if (!effectiveAccessibility.replayEnabled) return;
  if (dur > 0.6) audio.approach(dur);
  slowMotionClock.trigger(scale, dur);
}

// ---------- estado do app (título → jogo → pausa → fim) ----------
let appState: AppState = 'title';
const isPlaying = () => appState === 'playing' && !portraitBlocked && !recovery.blocked;
const resetMouse = bindMouse(
  emulateTouch ? renderer.domElement : app,
  input,
  isPlaying,
  togglePause,
);
let pwaCoordinator: PwaCoordinator | null = null;
function activatePwaUpdateIfSafe(): void {
  pwaCoordinator?.activateUpdateIfSafe();
}

// ---------- partida ----------
let activeMatchMode: 'quick' | 'cup' | 'practice' = 'quick';
let activeCupMatch: Readonly<CupMatchConfig> | null = null;
let lastVictory: { homeWon: boolean; stats: MatchStats; scoreline: string } | null = null;
let lastCupResult: CupResultView | null = null;
const matchBall = new Ball();
const match = new Match(
  {
    banner: (t, s, highlight) => hud.banner(t, s, highlight),
    hint: (t) => {
      hud.hint(t);
      markCameraLayoutDirty();
    },
    setScore: (h, a, hs, as, n, sv) => {
      hud.setScore(
        h,
        a,
        hs,
        as,
        n,
        sv,
        activeMatchMode === 'practice' ? PRACTICE_FORMAT.pointsPerSet : undefined,
      );
      markCameraLayoutDirty();
    },
    serveMeter: (v, val) => {
      hud.serveMeter(v, val);
      if (v !== meterWasVisible) {
        meterWasVisible = v;
        markCameraLayoutDirty();
      }
    },
    zoneHint: (z) => {
      hud.zoneHint(z);
      const visible = z !== null;
      if (visible !== zonesWereVisible) {
        zonesWereVisible = visible;
        markCameraLayoutDirty();
      }
    },
    slowMo,
    netImpact: (point, vx, tick) => {
      if (effectiveAccessibility.motionProfile === 'full')
        court.net.hit(tick / SIMULATION_TIMING.hz, point.y, point.z, vx);
    },
    strike: (kind, origin, velocity) => {
      hud.showSpeed(kind, velocity.length());
      if (kind === 'spike' && effectiveAccessibility.replayEnabled)
        menu.replay?.tape.markStrike(origin.z);
      if (effectiveAccessibility.motionProfile === 'full') effects.impact.trigger(origin, velocity);
    },
    matchEnd: (homeWon, stats, scoreline) => {
      // fim da partida: trava o estado em 'ended' para o Escape não abrir a pausa
      // sobre a tela de vitória (sobrescreveria o innerHTML e travaria a UI).
      appState = nextAppState(appState, 'matchEnded');
      audio.setScene('menu');
      activatePwaUpdateIfSafe();
      updateTouchOrientationPresentation();
      hud.show(false);
      if (activeMatchMode === 'practice') {
        lastCupResult = null;
        lastVictory = { homeWon, stats, scoreline };
        menu.showVictory(homeWon, stats, scoreline, true);
      } else if (activeMatchMode === 'cup' && activeCupMatch) {
        const opponent = activeCupMatch.opponent;
        const result = cupSession.recordResult(activeCupMatch.token, homeWon, stats);
        refreshCupMenu();
        refreshCosmeticsMenu();
        lastVictory = null;
        lastCupResult = {
          homeWon,
          stats,
          scoreline,
          status: result.status,
          opponentName: opponent.name,
          rewardId: result.rewardId,
        };
        activeCupMatch = null;
        if (isTouch && !portraitBlocked) {
          menu.showCupResultCompact(lastCupResult, rematchSeconds, startCupFromMenu);
        } else {
          menu.showCupResult(lastCupResult);
        }
      } else {
        saveRepository.update((current) => ({
          ...current,
          stats: recordCareerResult(current.stats, homeWon, stats),
        }));
        lastCupResult = null;
        lastVictory = { homeWon, stats, scoreline };
        if (isTouch && !portraitBlocked) {
          // §7.1: em landscape o resultado é compacto e a revanche entra sozinha na contagem.
          menu.showVictoryCompact(homeWon, scoreline, rematchSeconds, startMatchFromMenu);
        } else {
          menu.showVictory(homeWon, stats, scoreline);
        }
      }
      markCameraLayoutDirty();
    },
    feedback,
    audio,
    effects,
    camera: director,
    crowd,
    referee,
    arena,
  },
  {
    random: randomHub,
    telemetry: debugTelemetry,
    humanSide: autoplay ? null : undefined,
    ball: matchBall,
  },
);
scene.add(match.group);
// Carrega a revisão só no primeiro jogo que a usa. Até o módulo chegar, a
// partida segue normalmente, sem registrar quadros ou bloquear a entrada.
let loadingReplay = false;
async function prepareReplay(): Promise<void> {
  if (loadingReplay || menu.replay || !effectiveAccessibility.replayEnabled) return;
  loadingReplay = true;
  const module = await import('./ui/ReplayViewer').catch(() => null);
  loadingReplay = false;
  // Falha de rede antes do cache local: a revisão é opcional.
  if (!module || !effectiveAccessibility.replayEnabled) return;
  const { ReplayTape, ReplayViewer } = module;
  // A seleção, os efeitos e o rastro do instante pausado ficam fora do replay.
  const teams = [match.home.group, match.away.group];
  const overlays = match.group.children.filter(
    (child) =>
      child !== matchBall.group && child !== match.home.group && child !== match.away.group,
  );
  const tape = new ReplayTape(
    [...teams, referee.group, matchBall.mesh, matchBall.replayMeshes.shadow],
    [...overlays, effects.group, matchBall.replayMeshes.trail],
  );
  menu.replay = new ReplayViewer(
    tape,
    matchBall.mesh,
    (camera, seconds) => {
      court.net.present(seconds);
      arenaFocus.render(camera);
    },
    markCameraLayoutDirty,
    (open) => {
      audio.setScene(open ? 'replay' : appState === 'ended' ? 'menu' : 'rally');
      if (!open && appState === 'paused') audio.suspend();
      else if (!recovery.blocked) audio.resume();
    },
    (side, speed) => audio.replayImpact(side, speed),
  );
}

applyTeamShadowQuality = (enabled) => {
  match.home.setDynamicShadows(enabled);
  match.away.setDynamicShadows(enabled);
};
applyTeamShadowQuality(!isTouch && quality.tier > 0);

recovery.bindRenderer(renderer.domElement, {
  onBlock: () => {
    cancelGameplayInput('recovery');
    audio.suspend();
  },
  onRestore: () => {
    match.snapPresentation();
    lastPresentationNow = performance.now();
    menu.replay?.invalidate();
    if (document.visibilityState === 'visible' && canListen()) audio.resume();
  },
  resetRenderer: () => {
    renderer.resetState();
    reflectionMap?.dispose();
    reflectionMap = null;
    scene.environment = quality.tier >= 1 ? arenaReflections() : null;
    markCameraLayoutDirty();
  },
});

function applyCosmetics(): void {
  const save = saveRepository.snapshot();
  const selected = cosmeticSelection(save.unlocks);
  const uniform = cosmeticById(selected.uniform) ?? cosmeticFallback('uniform');
  const palette = cosmeticById(selected.palette) ?? cosmeticFallback('palette');
  const courtTheme = cosmeticById(selected.court) ?? cosmeticFallback('court');
  const effectTheme = cosmeticById(selected.effect) ?? cosmeticFallback('effect');
  if (uniform.category === 'uniform') match.home.setUniform(uniform.presentation);
  if (palette.category === 'palette') {
    arena.setPalette(palette.presentation);
    (scene.background as THREE.Color).setHex(palette.presentation.background);
    scene.fog?.color.setHex(palette.presentation.background);
  }
  if (courtTheme.category === 'court') {
    const theme = { ...courtTheme.presentation };
    if (save.preferences.colorPreset === 'protan-deutan') {
      Object.assign(theme, { free: 0x155d75, floor: 0xb875d4, zone: 0x8f55b5 });
    } else if (save.preferences.colorPreset === 'tritan') {
      Object.assign(theme, { free: 0x176b61, floor: 0xd9578c, zone: 0xb83e72 });
    }
    if (save.preferences.highContrast) theme.lines = 0xffffff;
    court.setTheme(theme);
  }
  if (effectTheme.category === 'effect') {
    const theme = { ...effectTheme.presentation };
    if (save.preferences.colorPreset === 'protan-deutan') {
      Object.assign(theme, { landing: 0xffd44d, aim: 0x37d6ff, cue: 0xffffff });
    } else if (save.preferences.colorPreset === 'tritan') {
      Object.assign(theme, { landing: 0x7dff8a, aim: 0xff72c6, cue: 0xffffff });
    }
    effects.setTheme(theme);
  }
  document.documentElement.dataset.uniform = selected.uniform;
  document.documentElement.dataset.palette = selected.palette;
  document.documentElement.dataset.court = selected.court;
  document.documentElement.dataset.effect = selected.effect;
}

function applyPreferences(): void {
  const preferences = saveRepository.snapshot().preferences;
  effectiveAccessibility = resolveAccessibilityPreferences(preferences, systemMotionProfile);
  if (!effectiveAccessibility.replayEnabled) menu.replay?.tape.clear();
  else if (appState !== 'title') void prepareReplay();
  if (effectiveAccessibility.motionProfile !== 'full') court.net.clear();
  menu.setPreferencesState(preferences);
  hud.setScale(preferences.hudScale);
  director.setMotionPreferences(
    effectiveAccessibility.motionProfile,
    effectiveAccessibility.shakeEnabled,
  );
  audio.applySettings(preferences.audio);
  audio.setCaptionSink(
    effectiveAccessibility.captionsEnabled
      ? ({ text, durationMs }) => hud.caption(text, durationMs)
      : null,
  );
  if (!effectiveAccessibility.captionsEnabled) hud.caption('', 0);
  pad.setHaptics(effectiveAccessibility.hapticsEnabled);
  haptics.setEnabled(effectiveAccessibility.hapticsEnabled);
  match.setHumanTimingToleranceScale(effectiveAccessibility.timingToleranceScale);
  document.documentElement.dataset.colorPreset = preferences.colorPreset;
  document.documentElement.dataset.contrast = preferences.highContrast ? 'high' : 'default';
  document.documentElement.dataset.motion = effectiveAccessibility.motionProfile;
  document.documentElement.dataset.shake = String(effectiveAccessibility.shakeEnabled);
  document.documentElement.dataset.replay = String(effectiveAccessibility.replayEnabled);
  document.documentElement.dataset.captions = String(effectiveAccessibility.captionsEnabled);
  document.documentElement.dataset.haptics = String(effectiveAccessibility.hapticsEnabled);
  document.documentElement.dataset.timingAssist = preferences.timingAssist;
  applyCosmetics();
}
applyPreferences();

// ganchos de depuração globais: em dev sempre; no build de produção só com ?debug na URL
// (mesmo opt-in do ?touch=1), para não vazar a superfície de depuração no bundle publicado.
if (debugEnabled) {
  // acesso de depuração no console do browser
  debugWindow.__match = match;
  // hook de perf: expõe o renderer para o harness de baseline ler renderer.info.render
  // (draw calls / triângulos por frame). Só leitura; não altera o jogo.
  debugWindow.__renderer = renderer;
  debugWindow.__seed = matchSeed;
  debugWindow.__readJournal = () => ({
    entries: debugJournal?.entries ?? [],
    hash: debugJournal?.hash() ?? null,
    serialized: debugJournal?.serialize() ?? null,
  });
}

// Contagem de revanche (§7.1); ?rematch=N em DEV/?debug encurta para os E2E.
const rematchParam = debugEnabled
  ? Number(new URLSearchParams(location.search).get('rematch'))
  : Number.NaN;
const rematchSeconds =
  Number.isInteger(rematchParam) && rematchParam >= 1 && rematchParam <= 10 ? rematchParam : 5;

function startConfiguredMatch(
  difficulty: 0 | 1 | 2,
  format: 0 | 1 | 2,
  awayTacticalProfile?: CupMatchConfig['awayTacticalProfile'],
): void {
  slowMotionClock.trigger(1, 0);
  // No primeiro acesso, prioriza os recursos visíveis na capa. O público
  // procedural permanece enquanto a textura final chega em segundo plano.
  court.net.clear();
  arena.loadPanorama();
  menu.replay?.tape.clear();
  void prepareReplay();
  if (!portraitBlocked) audio.resume();
  audio.uiClick();
  appState = nextAppState(appState, 'start');
  activatePwaUpdateIfSafe();
  hud.show(true);
  if (Journal) {
    debugJournal = new Journal({
      seed: matchSeed,
      difficulty,
      format,
      simulationHz: SIMULATION_TIMING.hz,
    });
  }
  document.body.dataset.matchMode = activeMatchMode;
  match.startMatch(difficulty, format, {
    awayTacticalProfile,
    practice: activeMatchMode === 'practice',
  });
  if (portraitBlocked) {
    cancelGameplayInput('portrait');
    audio.suspend();
    menu.showPortraitBreak(activeMatchMode);
  }
  updateTouchOrientationPresentation();
  markCameraLayoutDirty();
}

/** Início/reinício de partida rápida com as configurações atuais do menu. */
function startMatchFromMenu(): void {
  activeMatchMode = 'quick';
  activeCupMatch = null;
  startConfiguredMatch(menu.difficulty, menu.format);
}

function startCupFromMenu(): void {
  const cupMatch = cupSession.startCurrent();
  if (!cupMatch) {
    refreshCupMenu();
    menu.showCup();
    return;
  }
  activeMatchMode = 'cup';
  activeCupMatch = cupMatch;
  startConfiguredMatch(cupMatch.difficulty, cupMatch.format, cupMatch.awayTacticalProfile);
}
menu.onTitle = () => {
  if (appState === 'title') return;
  appState = nextAppState(appState, 'returnToTitle');
  cancelGameplayInput('pause');
  activeCupMatch = null;
  lastVictory = null;
  lastCupResult = null;
  audio.setScene('menu');
  audio.resume();
  hud.show(false);
  updateTouchOrientationPresentation();
  activatePwaUpdateIfSafe();
  markCameraLayoutDirty();
};
menu.onStart = startMatchFromMenu;
menu.onPractice = () => {
  activeMatchMode = 'practice';
  activeCupMatch = null;
  startConfiguredMatch(menu.difficulty, 0);
};
menu.onCupStart = startCupFromMenu;
menu.onCupRestart = () => {
  cupSession.restart();
  refreshCupMenu();
  refreshCosmeticsMenu();
};
menu.onCosmeticSelect = (category, id) => {
  saveRepository.update((current) => ({
    ...current,
    unlocks: selectCosmetic(current.unlocks, category, id),
  }));
  refreshCosmeticsMenu();
  applyCosmetics();
};
menu.onPreferencesChange = (patch) => {
  saveRepository.update((current) => ({
    ...current,
    preferences: {
      ...current.preferences,
      ...patch,
      audio: patch.audio
        ? { ...current.preferences.audio, ...patch.audio }
        : current.preferences.audio,
    },
  }));
  applyPreferences();
};
menu.onResetProgress = () => {
  cupSession.resetProgress();
  location.reload();
};
menu.onResume = () => {
  // botão CONTINUAR: o Menu já chamou hide(); aqui só destravamos o estado.
  match.snapPresentation();
  appState = nextAppState(appState, 'resume');
  activatePwaUpdateIfSafe();
  cancelGameplayInput(portraitBlocked ? 'portrait' : 'pause');
  updateTouchOrientationPresentation();
  audio.uiClick();
  if (portraitBlocked) menu.showPortraitBreak(activeMatchMode);
  else audio.resume();
  markCameraLayoutDirty();
};

// §7.1: primeira abertura já na horizontal (touch) entra direto na partida rápida padrão —
// preferências salvas chegam com o save da Fase 6A; até lá, Normal + formato oficial.
// (O áudio pode nascer suspenso pela política de autoplay; o primeiro gesto o retoma.)
if (isTouch && !portraitBlocked) {
  menu.hide();
  startMatchFromMenu();
}

function togglePause(): void {
  if (recovery.blocked) return;
  if (appState !== 'playing' && appState !== 'paused') return;

  const previous = appState;
  appState = nextAppState(appState, 'togglePause');
  activatePwaUpdateIfSafe();
  if (appState === 'paused') {
    cancelGameplayInput('pause');
    audio.suspend();
    menu.showPause();
  } else if (previous === 'paused') {
    match.snapPresentation();
    if (portraitBlocked) menu.showPortraitBreak(activeMatchMode);
    else {
      menu.hide();
      audio.resume();
    }
  }
  updateTouchOrientationPresentation();
  markCameraLayoutDirty();
}

function cancelGameplayInput(reason: 'pause' | 'portrait' | 'recovery'): void {
  resetMouse();
  pad.reset();
  if (touch) touch.cancel(reason);
  else input.cancel(reason);
  match.cancelPendingAction(reason);
}

function updateTouchOrientationPresentation(): void {
  const blockingGameplay = portraitBlocked && appState === 'playing';
  touch?.show(appState === 'playing' && !portraitBlocked);
  document.body.classList.toggle('portrait-blocked', blockingGameplay);
}

function syncTouchOrientation(): void {
  const nextBlocked = isTouch && portraitQuery.matches;
  if (nextBlocked === portraitBlocked) return;
  portraitBlocked = nextBlocked;
  activatePwaUpdateIfSafe();

  if (appState === 'playing') {
    cancelGameplayInput('portrait');
    if (nextBlocked) {
      // §7.1: portrait pausa e vira área de menu (girar + novo jogo + sair), áudio suspenso.
      audio.suspend();
      menu.showPortraitBreak(activeMatchMode);
    } else {
      menu.hide();
      match.snapPresentation();
      audio.resume();
    }
  } else if (appState === 'ended' && nextBlocked) {
    // Girar durante um resumo interrompe a continuidade e abre o painel completo correspondente.
    if (lastCupResult) menu.showCup();
    else if (lastVictory)
      menu.showVictory(
        lastVictory.homeWon,
        lastVictory.stats,
        lastVictory.scoreline,
        activeMatchMode === 'practice',
      );
  }
  updateTouchOrientationPresentation();
  markCameraLayoutDirty();
}
// Robustez além do resize: a media query de orientação notifica a rotação diretamente.
portraitQuery.addEventListener('change', syncTouchOrientation);

window.addEventListener('keydown', (e) => {
  // ignora auto-repeat (segurar Escape não deve piscar a pausa) e só alterna em jogo/pausa
  if (e.code === 'Escape' && !e.repeat) togglePause();
});

function canListen(): boolean {
  return (
    menu.replay?.visible ||
    appState === 'title' ||
    appState === 'ended' ||
    (appState === 'playing' && !portraitBlocked)
  );
}

// O tema também deve parar na troca de aplicativo, inclusive no menu e no replay.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') audio.suspend();
  else if (!recovery.blocked && canListen()) audio.resume();
});

// ---------- resize ----------
window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  director.camera.aspect = window.innerWidth / window.innerHeight;
  director.camera.updateProjectionMatrix();
  touch?.refreshLayout();
  menu.replay?.invalidate();
  syncTouchOrientation();
  markCameraLayoutDirty();
});

function discardStalledInput(discard: FixedStepDiscard): void {
  // Step-cap também ocorre em hardware lento: preserva estado contínuo e entrega suas bordas no
  // próximo tick. Wall-cap invalida somente ações/cargas antigas; direção mantida continua válida.
  if (discard.reason !== 'wall-cap') return;
  input.cancelAction('stall', discard.toMs);
  input.consumeUntil(discard.toMs);
  match.cancelPendingAction('stall');
}

// ---------- loop ----------
let lastPresentationNow = performance.now();
function frame(now: number): void {
  requestAnimationFrame(frame);
  const frameSeconds = Math.max(0, (now - lastPresentationNow) / 1000);
  const visualDt = Math.min(0.05, frameSeconds);
  lastPresentationNow = Math.max(lastPresentationNow, now);

  // só o estado 'playing' avança a partida; título/pausa/fim congelam o tempo de jogo
  pad.poll(now, isPlaying(), document.hasFocus() && !recovery.blocked);
  const gamepadLayout = pad.layout ?? '';
  if (document.body.dataset.gamepad !== gamepadLayout)
    document.body.dataset.gamepad = gamepadLayout;
  const active = isPlaying();
  hud.audioPrompt(visualDt, active && document.visibilityState === 'visible' && audio.needsGesture);
  const cameraBasis = active ? director.inputBasis() : undefined;
  const simulationFrame = fixedStepRunner.advance(now, {
    paused: !active,
    onDiscard: discardStalledInput,
    onTick: (ticket) => {
      const inputFrame = input.consumeUntil(ticket.inputThroughMs);
      if (
        inputFrame.actionEdges.some((edge) => edge.kind === 'press' && edge.source !== 'gamepad')
      ) {
        pad.useOtherDevice();
      }
      if (
        touch &&
        inputFrame.actionEdges.some((edge) => edge.kind === 'press' && edge.source !== 'touch')
      )
        touch.usePeripheral();
      const controlFrame = {
        courtTarget: cursorProjection.project(inputFrame.cursor, director.camera),
        ...inputFrame,
        simulationTick: ticket.tick,
        courtAxis: mapScreenToCourt(inputFrame.screenAxis, cameraBasis!),
      };
      if (debugEnabled) debugWindow.__controlFrame = controlFrame;
      match.update(ticket.dt, controlFrame);
    },
  });

  // Menus/pausa/fim drenam bordas antigas sem entregá-las à simulação.
  if (!active) {
    input.consumeUntil(now);
    if (!recovery.blocked && menu.roster) {
      menu.roster.render(
        renderer,
        scene.environment,
        visualDt,
        effectiveAccessibility.motionProfile === 'reduced',
      );
      markCameraLayoutDirty();
      return;
    }
    if (!recovery.blocked && menu.replay?.frame(visualDt)) return;
    // A primeira cena aquece os shaders e mantém o fundo dos painéis. Enquanto ela
    // estiver congelada, o relógio e os controles continuam ativos sem redesenhar a arena.
    if (!lastActiveForQuality && !cameraLayoutDirty && loadingShellRemoved) {
      hud.update(visualDt);
      return;
    }
  }
  match.present(active ? simulationFrame.alpha : 1);
  if (cameraLayoutDirty) {
    cameraSafeFrame = measureCameraSafeFrame();
    cameraLayoutDirty = false;
  }
  const cameraFrame = match.cameraFrameSnapshot();
  director.setFrame(cameraFrame, cameraSafeFrame);

  // Tiers: amostra o frame em jogo e só avalia troca ao ENTRAR no estado de ponto (§10.1).
  if (active) {
    if (!lastActiveForQuality) {
      quality.resetWindow();
      fpsMeter.reset();
    } else {
      // A limitação de 50 ms só vale para animações. A telemetria mede o frame real.
      quality.sampleFrame(frameSeconds);
      hud.setFps(fpsMeter.sample(frameSeconds));
    }
    if (match.state === 'point' && lastMatchStateForQuality !== 'point') {
      const nextTier = quality.evaluateAtBreak();
      if (nextTier !== null) applyQualityTier(nextTier);
    }
    lastMatchStateForQuality = match.state;
  }
  lastActiveForQuality = active;

  const simulatedDt = simulationFrame.steps / SIMULATION_TIMING.hz;
  // A sinalização pertence ao instante em que o ponto foi decidido.
  referee.update(simulatedDt);
  if (active && effectiveAccessibility.replayEnabled && !recovery.blocked) {
    menu.replay?.tape.capture(match.state, simulationFrame.simulationSeconds);
  }
  crowd.update(simulatedDt);
  effects.update(simulatedDt);
  court.net.present(simulationFrame.simulationSeconds);
  if (active) {
    audio.setScene(
      match.state === 'rally'
        ? slowMotionClock.scale < 0.5
          ? 'focus'
          : 'rally'
        : match.state === 'servePrep'
          ? 'serve'
          : 'point',
    );
  }
  audio.update(visualDt, slowMotionClock.scale);
  floorAudio.update(match.home.athletes, simulatedDt, match.state === 'rally');
  hud.update(visualDt);
  director.update(visualDt);
  guide.update(cameraFrame, match.view.guidance(), active);

  if (debugEnabled) {
    debugWindow.__selection = match.selectionSnapshot();
    debugWindow.__action = match.actionSnapshot();
    debugWindow.__feedback = feedback.snapshot();
    debugWindow.__cameraFrame = director.presentationSnapshot();
    debugWindow.__random = randomHub.snapshot();
    debugWindow.__journal = debugJournal?.entries;
    debugWindow.__journalHash = debugJournal?.hash();
    debugWindow.__journalSerialized = debugJournal?.serialize();
    debugWindow.__simulationClock = {
      tick: simulationFrame.tick,
      simulationSeconds: simulationFrame.simulationSeconds,
      alpha: simulationFrame.alpha,
      discardedWallSeconds: simulationFrame.diagnostics.discardedWallSeconds,
      discardedSimulationSeconds: simulationFrame.diagnostics.discardedSimulationSeconds,
    };
  }

  if (!recovery.blocked) arenaFocus.render(director.camera);
  finishLoading();
}

if (import.meta.env.PROD) {
  pwaCoordinator = registerPwa({
    state: () => ({ appState, portrait: portraitBlocked }),
    onUpdateReady: () => {
      document.documentElement.dataset.updateReady = 'true';
    },
    onOfflineReady: () => {
      document.documentElement.dataset.offlineReady = 'true';
    },
    onError: () => {
      document.documentElement.dataset.offlineReady = 'false';
    },
  });
}

// Galeria de aceite do elenco (Fase 4C, DEV/?debug + ?gallery): cena própria no mesmo
// renderer, overlays ocultos; import dinâmico mantém o bundle de gameplay limpo.
const galleryEnabled = debugEnabled && new URLSearchParams(location.search).has('gallery');
if (galleryEnabled) {
  for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('div'))) {
    if (!el.querySelector('canvas')) el.style.display = 'none';
  }
  void import('./ui/galleryMode').then(({ startGalleryMode }) => {
    const galleryScene = new THREE.Scene();
    const galleryCamera = new THREE.PerspectiveCamera(
      50,
      window.innerWidth / window.innerHeight,
      0.1,
      100,
    );
    const stepGallery = startGalleryMode(renderer, galleryScene, galleryCamera);
    window.addEventListener('resize', () => {
      galleryCamera.aspect = window.innerWidth / window.innerHeight;
      galleryCamera.updateProjectionMatrix();
    });
    let last = performance.now();
    const galleryFrame = (now: number): void => {
      requestAnimationFrame(galleryFrame);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      stepGallery(dt);
      finishLoading();
    };
    requestAnimationFrame(galleryFrame);
  });
} else {
  requestAnimationFrame(frame);
  // A primeira cena já tem modelos completos. Assim que o título aparece
  // instalamos os detalhes da malha sem interromper os comandos ou o replay.
  requestAnimationFrame(() => {
    void import('./entities/rig/detail/AthleteDetail').then(
      ({ detailCast }) => {
        const cast = [...match.home.athletes, ...match.away.athletes].map((a) => a.char);
        setAthleteDetail = detailCast([...cast, referee.character], isTouch);
        setAthleteDetail(quality.tier);
        markCameraLayoutDirty();
      },
      () => {
        /* A malha original permanece disponível em falha de leitura local. */
      },
    );
  });
}
