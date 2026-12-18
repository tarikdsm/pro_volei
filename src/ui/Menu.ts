import { DIFFICULTIES, MATCH_FORMATS } from '../core/constants';
import { MatchStats } from '../game/Match';
import type { CosmeticCategory } from '../platform/save/SaveSchema';
import type { Preferences } from '../platform/save/SaveSchema';
import type { AudioSettings } from '../core/audio/AudioSettings';
import { RELEASE_METADATA } from '../platform/ReleaseMetadata';
import type { PadCommand } from '../core/input/GamepadInput';
import { matchChoices, titleScreen, controlGuide } from './TitleScreen';
import type { ReplayViewer } from './ReplayViewer';
import { bindMenuFocusNavigation, navigatePad } from './MenuFocusNavigator';

export type PreferencePatch = Partial<Omit<Preferences, 'audio'>> & {
  readonly audio?: Partial<AudioSettings>;
};

export interface CupMenuRound {
  readonly name: string;
  readonly round: string;
  readonly identity: string;
  readonly rewardId: string;
  readonly losses: number;
  readonly status: 'won' | 'current' | 'locked';
}

export interface CupMenuState {
  readonly completed: boolean;
  readonly rounds: readonly CupMenuRound[];
}

export interface CupResultView {
  readonly homeWon: boolean;
  readonly stats: MatchStats;
  readonly scoreline: string;
  readonly status: 'retry' | 'next' | 'champion';
  readonly opponentName: string;
  readonly rewardId?: string;
}

export interface CosmeticMenuEntry {
  readonly id: string;
  readonly category: CosmeticCategory;
  readonly name: string;
  readonly requirement: string;
  readonly unlocked: boolean;
  readonly selected: boolean;
}

// Telas: título (com seleção de dificuldade/formato), pausa, fim de partida e, no touch,
// a pausa de portrait (§7.1) e a vitória compacta com contagem de revanche.
export class Menu {
  private root: HTMLElement;
  replay?: ReplayViewer;
  difficulty: 0 | 1 | 2 = 1;
  format: 0 | 1 | 2 = 0;
  onPractice: (() => void) | null = null;
  onStart: (() => void) | null = null;
  onCupStart: (() => void) | null = null;
  onCupRestart: (() => void) | null = null;
  onCosmeticSelect: ((category: CosmeticCategory, id: string) => void) | null = null;
  onPreferencesChange: ((patch: PreferencePatch) => void) | null = null;
  onResetProgress: (() => void) | null = null;
  onTitle: (() => void) | null = null;
  onResume: (() => void) | null = null;
  onSelectionChange: ((difficulty: 0 | 1 | 2, format: 0 | 1 | 2) => void) | null = null;
  private countdownId: ReturnType<typeof setInterval> | null = null;
  private cupState: CupMenuState = { completed: false, rounds: [] };
  private cosmetics: readonly CosmeticMenuEntry[] = [];
  private preferences: Readonly<Preferences> | null = null;
  private escapeAction: () => void = () => {};

  constructor(
    parent: HTMLElement,
    private touchMode = false,
    initial: { readonly difficulty?: number; readonly format?: number } = {},
  ) {
    this.difficulty = validIndex(initial.difficulty, DIFFICULTIES.length, 1);
    this.format = validIndex(initial.format, MATCH_FORMATS.length, 0);
    this.root = document.createElement('div');
    this.root.id = 'menu';
    parent.appendChild(this.root);
    bindMenuFocusNavigation(this.root, () => this.escapeAction());
    this.showTitle();
  }

  padCommand(command: PadCommand): void {
    navigatePad(this.root, command, this.escapeAction);
  }

  showTitle(): void {
    this.clearCountdown();
    this.onTitle?.();
    this.escapeAction = () => {};
    this.root.style.display = 'flex';
    this.root.innerHTML = titleScreen(this.difficulty, this.format, this.touchMode);
    this.root
      .querySelector('#btn-controls')!
      .addEventListener('click', () => this.showControls(() => this.showTitle()));
    this.bindOpts();
    this.root.querySelector('#btn-start')!.addEventListener('click', () => {
      this.hide();
      this.onStart?.();
    });
    this.root.querySelector('#btn-practice')!.addEventListener('click', () => {
      this.hide();
      this.onPractice?.();
    });
    this.root.querySelector('#btn-cup')!.addEventListener('click', () => this.showCup());
    this.root
      .querySelector('#btn-cosmetics')!
      .addEventListener('click', () => this.showCosmetics());
    this.root.querySelector('#btn-options')!.addEventListener('click', () => this.showOptions());
  }

  setCupState(state: CupMenuState): void {
    this.cupState = state;
  }

  setCosmeticsState(entries: readonly CosmeticMenuEntry[]): void {
    this.cosmetics = entries;
  }

  setPreferencesState(preferences: Readonly<Preferences>): void {
    this.preferences = preferences;
  }

  showCosmetics(
    back: 'title' | 'portrait' = 'title',
    mode: 'quick' | 'cup' | 'practice' = 'quick',
    focusId?: string,
  ): void {
    this.clearCountdown();
    this.escapeAction = () => {
      if (back === 'portrait') {
        this.showPortraitBreak(mode);
        this.restoreFocus('#btn-visual-portrait');
      } else {
        this.showTitle();
        this.restoreFocus('#btn-cosmetics');
      }
    };
    this.root.style.display = 'flex';
    const categories = ['uniform', 'palette', 'court', 'effect'] as const;
    this.root.innerHTML = `
      <div class="panel cosmetics-panel">
        <h1 class="endtitle">VISUAL</h1>
        <p class="tagline">recompensas da Copa · apresentação sem vantagem</p>
        <div class="cosmetics-grid">
          ${categories
            .map(
              (category) => `
                <section class="cosmetic-category">
                  <h2>${categoryLabel(category)}</h2>
                  ${this.cosmetics
                    .filter((entry) => entry.category === category)
                    .map(
                      (entry) => `
                        <button
                          class="cosmetic-option ${entry.selected ? 'sel' : ''}"
                          data-category="${entry.category}"
                          data-id="${entry.id}"
                          data-unlocked="${entry.unlocked}"
                          aria-label="${escapeHtml(
                            entry.unlocked
                              ? `${entry.name}${entry.selected ? ', selecionado' : ''}`
                              : `${entry.name}, bloqueado: ${entry.requirement}`,
                          )}"
                          aria-disabled="${!entry.unlocked}"
                        >
                          <strong>${escapeHtml(entry.name)}</strong>
                          <span>${escapeHtml(entry.unlocked ? (entry.selected ? 'SELECIONADO' : 'LIBERADO') : entry.requirement)}</span>
                        </button>`,
                    )
                    .join('')}
                </section>`,
            )
            .join('')}
        </div>
        <button id="btn-cosmetics-back" class="ghost-btn">VOLTAR</button>
      </div>`;
    this.root.querySelectorAll<HTMLButtonElement>('.cosmetic-option').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.dataset.unlocked !== 'true') return;
        this.onCosmeticSelect?.(
          button.dataset.category as CosmeticCategory,
          button.dataset.id ?? '',
        );
        this.showCosmetics(back, mode, button.dataset.id);
      });
    });
    this.root.querySelector('#btn-cosmetics-back')!.addEventListener('click', () => {
      this.escapeAction();
    });
    if (focusId) this.restoreFocus(`cosmetic:${focusId}`);
  }

  showCup(): void {
    this.clearCountdown();
    this.escapeAction = () => this.showTitle();
    this.root.style.display = 'flex';
    const champion = this.cupState.completed;
    this.root.innerHTML = `
      <div class="panel cup-panel">
        <h1 class="endtitle ${champion ? 'win' : ''}">${champion ? '🏆 CAMPEÃ DA COPA' : 'COPA PRÓ VOLEI'}</h1>
        <p class="tagline">quatro confrontos · formato Oficial</p>
        <div class="cup-bracket">
          ${this.cupState.rounds
            .map(
              (entry) => `
                <article class="cup-round ${entry.status}" data-status="${entry.status}">
                  <span class="cup-round-name">${escapeHtml(entry.round)}</span>
                  <strong>${escapeHtml(entry.name)}</strong>
                  <span>Identidade: ${escapeHtml(entry.identity)}</span>
                  <span>Recompensa: ${escapeHtml(rewardLabel(entry.rewardId))}</span>
                  ${entry.losses > 0 ? `<span>${entry.losses} tentativa${entry.losses === 1 ? '' : 's'} extra${entry.losses === 1 ? '' : 's'}</span>` : ''}
                </article>`,
            )
            .join('')}
        </div>
        <button id="btn-cup-play" class="big-btn">${champion ? 'REINICIAR COPA' : 'CONTINUAR COPA'}</button>
        <button id="btn-cup-back" class="ghost-btn">VOLTAR</button>
      </div>`;
    this.root.querySelector('#btn-cup-play')!.addEventListener('click', () => {
      if (champion) {
        this.onCupRestart?.();
        this.showCup();
        return;
      }
      this.hide();
      this.onCupStart?.();
    });
    this.root.querySelector('#btn-cup-back')!.addEventListener('click', () => this.showTitle());
  }

  private bindOpts(): void {
    for (const group of this.root.querySelectorAll('.opts')) {
      const buttons = group.querySelectorAll<HTMLButtonElement>('button');
      buttons.forEach((button) =>
        button.addEventListener('click', () => {
          const index = Number(button.dataset.i);
          if (group.id === 'opt-diff') this.difficulty = validIndex(index, DIFFICULTIES.length, 1);
          else this.format = validIndex(index, MATCH_FORMATS.length, 0);
          buttons.forEach((item) => {
            item.classList.toggle('sel', item === button);
            item.setAttribute('aria-pressed', String(item === button));
          });
          this.onSelectionChange?.(this.difficulty, this.format);
        }),
      );
    }
  }

  private showControls(back: () => void): void {
    this.escapeAction = () => {
      back();
      this.restoreFocus('#btn-controls');
    };
    this.root.innerHTML = controlGuide();
    this.root.querySelector('#btn-controls-back')!.addEventListener('click', this.escapeAction);
  }

  showOptions(
    back: 'title' | 'portrait' | 'pause' = 'title',
    mode: 'quick' | 'cup' | 'practice' = 'quick',
    confirmReset = false,
    focusTarget?: string,
  ): void {
    this.clearCountdown();
    const preferences = this.preferences;
    if (!preferences) return;
    const goBack = (): void => {
      if (back === 'portrait') {
        this.showPortraitBreak(mode);
        this.restoreFocus('#btn-options-portrait');
      } else if (back === 'pause') {
        this.showPause();
        this.restoreFocus('#btn-options-pause');
      } else {
        this.showTitle();
        this.restoreFocus('#btn-options');
      }
    };
    this.escapeAction = goBack;
    this.root.style.display = 'flex';
    this.root.innerHTML = `
      <div class="panel options-panel">
        <h1 class="endtitle">OPÇÕES</h1>
        <p class="tagline">preferências aplicadas e salvas imediatamente</p>
        <div class="options-grid">
          ${preferenceChoices('COR', 'colorPreset', preferences.colorPreset, [
            ['default', 'Padrão'],
            ['protan-deutan', 'Protan/Deutan'],
            ['tritan', 'Tritan'],
          ])}
          ${preferenceChoices('CONTRASTE', 'highContrast', String(preferences.highContrast), [
            ['false', 'Padrão'],
            ['true', 'Alto'],
          ])}
          ${preferenceChoices('HUD', 'hudScale', String(preferences.hudScale), [
            ['0.85', '85%'],
            ['1', '100%'],
            ['1.15', '115%'],
          ])}
          ${preferenceChoices('TIMING HUMANO', 'timingAssist', preferences.timingAssist, [
            ['normal', 'Normal'],
            ['wide', 'Amplo'],
          ])}
          <section class="option-section toggles-section">
            <h2>ACESSIBILIDADE</h2>
            ${togglePreference('Movimento reduzido', 'reducedMotion', preferences.reducedMotion)}
            ${togglePreference('Shake e câmera dinâmica', 'shakeEnabled', preferences.shakeEnabled)}
            ${togglePreference('Slow-motion / replay', 'replayEnabled', preferences.replayEnabled)}
            ${togglePreference('Legendas de áudio', 'captionsEnabled', preferences.captionsEnabled)}
            ${togglePreference('Vibração', 'hapticsEnabled', preferences.hapticsEnabled)}
          </section>
          <section class="option-section audio-section">
            <h2>ÁUDIO</h2>
            ${audioSlider('Master', 'master', preferences.audio.master)}
            ${audioSlider('Efeitos', 'effects', preferences.audio.effects)}
            ${audioSlider('Torcida', 'crowd', preferences.audio.crowd)}
            ${audioSlider('Música', 'music', preferences.audio.music)}
          </section>
        </div>
        <div class="reset-progress">
          ${
            confirmReset
              ? `<p role="alert">Apagar Copa, estatísticas e recompensas? Suas opções serão preservadas.</p>
                 <div class="inline-confirm"><button id="btn-reset-confirm" class="danger-btn">CONFIRMAR RESET</button><button id="btn-reset-cancel" class="ghost-btn">CANCELAR</button></div>`
              : '<button id="btn-reset" class="danger-btn">RESETAR PROGRESSO</button>'
          }
        </div>
        <button id="btn-options-back" class="ghost-btn">VOLTAR</button>
        <p id="release-metadata" class="release-metadata" aria-label="Versão do jogo"></p>
      </div>`;

    this.root
      .querySelector('#release-metadata')
      ?.replaceChildren(`v${RELEASE_METADATA.version} · ${RELEASE_METADATA.sha}`);

    this.root.querySelectorAll<HTMLButtonElement>('[data-pref]').forEach((button) => {
      button.addEventListener('click', () => {
        const key = button.dataset.pref as keyof Omit<Preferences, 'audio'>;
        const raw = button.dataset.value ?? '';
        const value: string | number | boolean =
          raw === 'true'
            ? true
            : raw === 'false'
              ? false
              : Number.isNaN(Number(raw))
                ? raw
                : Number(raw);
        this.onPreferencesChange?.({ [key]: value } as PreferencePatch);
        this.showOptions(back, mode, false, `preference:${key}`);
      });
    });
    this.root.querySelectorAll<HTMLInputElement>('[data-audio]').forEach((input) => {
      input.addEventListener('input', () => {
        const channel = input.dataset.audio as keyof AudioSettings;
        const value = Math.max(0, Math.min(1, Number(input.value) / 100));
        input.parentElement
          ?.querySelector('output')
          ?.replaceChildren(`${Math.round(value * 100)}%`);
        this.onPreferencesChange?.({ audio: { [channel]: value } });
      });
    });
    this.root
      .querySelector('#btn-reset')
      ?.addEventListener('click', () => this.showOptions(back, mode, true, '#btn-reset-confirm'));
    this.root.querySelector('#btn-reset-confirm')?.addEventListener('click', () => {
      this.onResetProgress?.();
    });
    this.root
      .querySelector('#btn-reset-cancel')
      ?.addEventListener('click', () => this.showOptions(back, mode, false, '#btn-reset'));
    this.root.querySelector('#btn-options-back')!.addEventListener('click', goBack);
    if (focusTarget) this.restoreFocus(focusTarget);
  }

  /** Pausa de portrait (§7.1): instrução de girar + meta (novo jogo/sair) — só no touch. */
  showPortraitBreak(mode: 'quick' | 'cup' | 'practice' = 'quick'): void {
    this.clearCountdown();
    this.escapeAction = () => {};
    this.root.style.display = 'flex';
    this.root.innerHTML = `
      <div class="panel" id="portrait-break">
        <h2>↻ Gire a tela</h2>
        <p class="tagline">a partida continua na horizontal</p>
        ${matchChoices(this.difficulty, this.format)}
        <button id="btn-new" class="big-btn">NOVO JOGO</button>
        <div class="portrait-tools">
          <button id="btn-practice-portrait" class="ghost-btn">TREINO</button>
          <button id="btn-visual-portrait" class="ghost-btn">VISUAL</button>
          <button id="btn-options-portrait" class="ghost-btn">OPÇÕES</button>
          <button id="btn-controls" class="ghost-btn">COMANDOS</button>
        </div>
        <button id="btn-quit-portrait" class="ghost-btn">SAIR</button>
      </div>`;
    this.bindOpts();
    this.root
      .querySelector('#btn-controls')!
      .addEventListener('click', () => this.showControls(() => this.showPortraitBreak(mode)));
    this.root.querySelector('#btn-new')!.addEventListener('click', () => {
      this.hide();
      if (mode === 'practice') this.onPractice?.();
      else if (mode === 'cup') this.onCupStart?.();
      else this.onStart?.();
    });
    this.root.querySelector('#btn-practice-portrait')!.addEventListener('click', () => {
      this.hide();
      this.onPractice?.();
    });
    this.root
      .querySelector('#btn-visual-portrait')!
      .addEventListener('click', () => this.showCosmetics('portrait', mode));
    this.root
      .querySelector('#btn-options-portrait')!
      .addEventListener('click', () => this.showOptions('portrait', mode));
    this.root.querySelector('#btn-quit-portrait')!.addEventListener('click', () => {
      this.showTitle();
    });
  }

  /** Vitória compacta em landscape: contagem regressiva de revanche automática (§7.1). */
  showVictoryCompact(
    homeWon: boolean,
    scoreline: string,
    seconds: number,
    onExpire: () => void,
  ): void {
    this.clearCountdown();
    this.root.style.display = 'flex';
    let remaining = Math.max(1, Math.round(seconds));
    this.root.innerHTML = `
      <div class="panel compact-victory" id="compact-victory">
        <h2 class="endtitle ${homeWon ? 'win' : 'lose'}">${homeWon ? '🏆 VITÓRIA' : 'DERROTA'} · Sets ${scoreline}</h2>
        <p class="tagline">Revanche em <span id="rematch-count">${remaining}</span> s · gire para o menu</p>
      </div>`;
    this.offerReplay(() => this.showVictoryCompact(homeWon, scoreline, seconds, onExpire));
    const label = this.root.querySelector('#rematch-count')!;
    this.countdownId = setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        label.textContent = String(remaining);
        return;
      }
      this.clearCountdown();
      this.hide();
      onExpire();
    }, 1000);
  }

  /** Resultado compacto da Copa em landscape; a chave completa fica no portrait. */
  showCupResultCompact(view: CupResultView, seconds: number, onContinue: () => void): void {
    this.clearCountdown();
    this.root.style.display = 'flex';
    const champion = view.status === 'champion';
    const action = champion
      ? 'VER CHAVE'
      : view.status === 'retry'
        ? 'REPETIR CONFRONTO'
        : 'PRÓXIMA PARTIDA';
    let remaining = Math.max(1, Math.round(seconds));
    this.root.innerHTML = `
      <div class="panel compact-victory compact-cup-result" id="compact-cup-result">
        <h2 class="endtitle ${view.homeWon ? 'win' : 'lose'}">${champion ? '🏆 CAMPEÃ DA COPA!' : view.homeWon ? 'VITÓRIA NA COPA' : 'DERROTA NA COPA'} · Sets ${escapeHtml(view.scoreline)}</h2>
        <p class="tagline">${escapeHtml(view.opponentName)}${champion ? ' · gire ou toque para ver a chave' : ` · ${action} em <span id="cup-count">${remaining}</span> s · gire para a chave`}</p>
        ${view.rewardId ? `<p class="cup-reward">Recompensa: ${escapeHtml(rewardLabel(view.rewardId))}</p>` : ''}
        <button id="btn-cup-compact" class="big-btn">${action}</button>
      </div>`;

    this.offerReplay(() => this.showCupResult(view));
    const continueFlow = (): void => {
      this.clearCountdown();
      if (champion) {
        this.showCup();
        return;
      }
      this.hide();
      onContinue();
    };
    this.root.querySelector('#btn-cup-compact')!.addEventListener('click', continueFlow);
    if (champion) return;

    const label = this.root.querySelector('#cup-count')!;
    this.countdownId = setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        label.textContent = String(remaining);
        return;
      }
      continueFlow();
    }, 1000);
  }

  private offerReplay(back: () => void): void {
    const replay = this.replay;
    const panel = this.root.querySelector('.panel');
    if (!replay?.available || !panel) return;
    const button = document.createElement('button');
    button.className = 'ghost-btn';
    button.id = 'btn-replay';
    button.textContent = 'REVER LANCE';
    const primary = panel.querySelector('.big-btn');
    if (primary) primary.after(button);
    else panel.append(button);
    button.addEventListener('click', () => {
      this.clearCountdown();
      const previous = this.escapeAction;
      this.escapeAction = () => {
        replay.close();
        this.escapeAction = previous;
        back();
        this.root.querySelector<HTMLButtonElement>('#btn-replay')?.focus();
      };
      replay.open(this.root, this.escapeAction);
    });
  }

  private clearCountdown(): void {
    this.replay?.close();
    if (this.countdownId !== null) {
      clearInterval(this.countdownId);
      this.countdownId = null;
    }
  }

  showPause(): void {
    this.clearCountdown();
    this.escapeAction = () => {
      this.hide();
      this.onResume?.();
    };
    this.root.style.display = 'flex';
    this.root.innerHTML = `
      <div class="panel pause-panel">
        <h2>PAUSA</h2>
        <button id="btn-resume" class="big-btn">CONTINUAR</button>
        <button id="btn-options-pause" class="ghost-btn">OPÇÕES</button>
        <button id="btn-controls" class="ghost-btn">COMANDOS</button>
        <button id="btn-quit" class="ghost-btn">SAIR PARA O MENU</button>
      </div>`;
    this.root
      .querySelector('#btn-controls')!
      .addEventListener('click', () => this.showControls(() => this.showPause()));
    this.offerReplay(() => this.showPause());
    this.root.querySelector('#btn-resume')!.addEventListener('click', () => {
      this.hide();
      this.onResume?.();
    });
    this.root
      .querySelector('#btn-options-pause')!
      .addEventListener('click', () => this.showOptions('pause'));
    this.root.querySelector('#btn-quit')!.addEventListener('click', () => this.showTitle());
  }

  showVictory(homeWon: boolean, stats: MatchStats, scoreline: string, practice = false): void {
    this.clearCountdown();
    this.root.style.display = 'flex';
    const report = stats.practice;
    this.root.innerHTML = `
      <div class="panel ${report ? 'training-result' : ''}">
        <h1 class="endtitle ${homeWon ? 'win' : 'lose'}">${homeWon ? '🏆 VITÓRIA!' : 'DERROTA'}</h1>
        <p class="tagline">${practice ? 'Treino de ataque · ' + stats.points.join(' × ') : 'Sets ' + scoreline}</p>
        ${
          report
            ? `<div class="attack-report"><div class="stats">
          <div><span>${report.attempts.length}</span>ataques</div>
          <div><span>${report.attempts.length ? Math.round((100 * report.points) / report.attempts.length) : 0}%</span>aproveitamento</div>
          <div><span>${report.fastest || '—'}</span>km/h · máxima</div>
        </div></div>`
            : `<div class="stats">
          <div><span>${stats.points[0]}</span>seus pontos</div>
          <div><span>${stats.aces}</span>aces</div>
          <div><span>${stats.blocks}</span>bloqueios</div>
          <div><span>${stats.longestRally}</span>maior rally</div>
        </div>`
        }
        <button id="btn-again" class="big-btn">${practice ? 'REPETIR TREINO' : 'JOGAR DE NOVO'}</button>
        <button id="btn-end-menu" class="ghost-btn">MENU PRINCIPAL</button>
      </div>`;

    const result = this.root.querySelector<HTMLElement>('.attack-report');
    if (report && result && report.attempts.length) {
      // Mesmo sem carregar o diagrama, os números e as ações já estão visíveis.
      void import('./AttackMap')
        .then(({ drawAttackMap }) => {
          if (result.isConnected) drawAttackMap(result, report);
        })
        .catch(() => {});
    }
    this.offerReplay(() => this.showVictory(homeWon, stats, scoreline, practice));
    this.root.querySelector('#btn-end-menu')!.addEventListener('click', () => this.showTitle());
    // Revanche in-place (5A): preserva dificuldade/formato escolhidos, sem recarregar a página.
    this.root.querySelector('#btn-again')!.addEventListener('click', () => {
      this.hide();
      if (practice) this.onPractice?.();
      else this.onStart?.();
    });
  }

  showCupResult(view: CupResultView): void {
    this.clearCountdown();
    this.root.style.display = 'flex';
    const champion = view.status === 'champion';
    const action = champion
      ? 'VER CHAVE'
      : view.status === 'retry'
        ? 'REPETIR CONFRONTO'
        : 'PRÓXIMA PARTIDA';
    this.root.innerHTML = `
      <div class="panel cup-result-panel">
        <h1 class="endtitle ${view.homeWon ? 'win' : 'lose'}">${champion ? '🏆 CAMPEÃ DA COPA!' : view.homeWon ? 'VITÓRIA NA COPA' : 'DERROTA NA COPA'}</h1>
        <p class="tagline">${escapeHtml(view.opponentName)} · Sets ${escapeHtml(view.scoreline)}</p>
        <div class="stats">
          <div><span>${view.stats.points[0]}</span>seus pontos</div>
          <div><span>${view.stats.aces}</span>aces</div>
          <div><span>${view.stats.blocks}</span>bloqueios</div>
          <div><span>${view.stats.longestRally}</span>maior rally</div>
        </div>
        ${view.rewardId ? `<p class="cup-reward">Recompensa liberada: ${escapeHtml(rewardLabel(view.rewardId))}</p>` : ''}
        <button id="btn-cup-result" class="big-btn">${action}</button>
        <button id="btn-cup-result-back" class="ghost-btn">VOLTAR AO MENU</button>
      </div>`;
    this.offerReplay(() => this.showCupResult(view));
    this.root.querySelector('#btn-cup-result')!.addEventListener('click', () => {
      if (champion) this.showCup();
      else {
        this.hide();
        this.onCupStart?.();
      }
    });
    this.root
      .querySelector('#btn-cup-result-back')!
      .addEventListener('click', () => this.showTitle());
  }

  hide(): void {
    this.clearCountdown();
    this.escapeAction = () => {};
    if (
      document.activeElement instanceof HTMLElement &&
      this.root.contains(document.activeElement)
    ) {
      document.activeElement.blur();
    }
    this.root.style.display = 'none';
  }

  private restoreFocus(target: string): void {
    queueMicrotask(() => {
      let element: HTMLElement | undefined | null;
      if (target.startsWith('preference:')) {
        const key = target.slice('preference:'.length);
        const controls = Array.from(
          this.root.querySelectorAll<HTMLElement>(`[data-pref="${key}"]`),
        );
        element = controls.find((control) => control.getAttribute('aria-pressed') === 'true');
        element ??= controls[0];
      } else if (target.startsWith('cosmetic:')) {
        const id = target.slice('cosmetic:'.length);
        element = Array.from(this.root.querySelectorAll<HTMLElement>('[data-id]')).find(
          (control) => control.dataset.id === id,
        );
      } else {
        element = this.root.querySelector<HTMLElement>(target);
      }
      element?.focus();
    });
  }

  get visible(): boolean {
    return this.root.style.display !== 'none';
  }
}

function preferenceChoices(
  label: string,
  key: string,
  selected: string,
  values: readonly (readonly [string, string])[],
): string {
  return `<section class="option-section">
    <h2>${escapeHtml(label)}</h2>
    <div class="option-buttons">
      ${values
        .map(
          ([value, name]) =>
            `<button data-pref="${key}" data-value="${value}" class="${value === selected ? 'sel' : ''}" aria-pressed="${value === selected}">${escapeHtml(name)}</button>`,
        )
        .join('')}
    </div>
  </section>`;
}

function togglePreference(label: string, key: string, enabled: boolean): string {
  return `<button class="toggle-option ${enabled ? 'sel' : ''}" data-pref="${key}" data-value="${!enabled}" aria-pressed="${enabled}"><span>${escapeHtml(label)}</span><strong>${enabled ? 'LIGADO' : 'DESLIGADO'}</strong></button>`;
}

function audioSlider(label: string, channel: keyof AudioSettings, value: number): string {
  const percentage = Math.round(value * 100);
  return `<label class="audio-slider"><span>${escapeHtml(label)}</span><input type="range" min="0" max="100" step="1" value="${percentage}" data-audio="${channel}" aria-label="Volume ${escapeHtml(label)}"><output>${percentage}%</output></label>`;
}

function rewardLabel(rewardId: string): string {
  return rewardId.split('.').slice(1).join(' ').replaceAll('-', ' ');
}

function categoryLabel(category: CosmeticCategory): string {
  return {
    uniform: 'UNIFORME',
    palette: 'ARENA',
    court: 'QUADRA',
    effect: 'EFEITO',
  }[category];
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    };
    return entities[character];
  });
}

function validIndex(value: number | undefined, length: number, fallback: 0 | 1 | 2): 0 | 1 | 2 {
  return Number.isInteger(value) && value !== undefined && value >= 0 && value < length
    ? (value as 0 | 1 | 2)
    : fallback;
}
