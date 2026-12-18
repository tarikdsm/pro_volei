import { POINT_TIMING, TeamSide } from '../core/constants';
import { AWAY_ROSTER, HOME_ROSTER } from '../entities/rig/roster';
import type { PointHighlight } from '../game/camera/pointHighlight';
import { normalizeHudScale, reduceHint, type HintState, type HudScale } from './HudPreferences';

// Feedback visual da escolha transitória de levantamento. A direção agora vem do InputFrame;
// estes elementos não são botões e nunca sintetizam teclado.
export const ZONE_LABELS = ['← ESQUERDA', '↑ MEIO', 'DIREITA →'] as const;

// HUD em HTML/CSS sobre o canvas: placar, medidor de saque, banners, dicas, zonas.
export class HUD {
  private root: HTMLElement;
  private scoreEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private bannerSub!: HTMLElement;
  private hintEl!: HTMLElement;
  private captionEl!: HTMLElement;
  private meterWrap!: HTMLElement;
  private meterFill!: HTMLElement;
  private zonesEl!: HTMLElement;
  private fpsEl!: HTMLElement;
  private lastFpsText = '';
  private bannerTimer = 0;
  private speedTimer = 0;
  private speedEl: HTMLElement;
  private readonly audioButton: HTMLButtonElement;
  private lockedSeconds = 0;
  private hintState: HintState = { text: '', remaining: 0 };
  private captionState: HintState = { text: '', remaining: 0 };

  constructor(parent: HTMLElement, showFps = false) {
    this.root = document.createElement('div');
    this.root.id = 'hud';
    this.root.innerHTML = `
      <button id="unlock-audio" hidden title="Clique, toque ou pressione uma tecla para ouvir a partida">Ativar som</button>
      <div id="shot-speed" hidden><span></span><strong></strong> km/h</div>
      <div id="fps" aria-hidden="true"></div>
      <div id="scoreboard">
        <div class="team home"><span class="name">VOCÊ</span><span class="serve-dot" id="serve-home">●</span></div>
        <div class="score-block"><div class="score" id="score-main">0 : 0</div><div class="sets" id="score-sets">SET 1 · 0 — 0</div></div>
        <div class="team away"><span class="serve-dot" id="serve-away">●</span><span class="name">CPU</span></div>
      </div>
      <div id="banner"><div id="banner-text"></div><div id="banner-sub"></div></div>
      <div id="hint"></div>
      <div id="caption" role="status" aria-live="polite"></div>
      <div id="meter"><div id="meter-perfect"></div><div id="meter-fill"></div></div>
      <div id="zones" aria-label="Direção do levantamento">
        ${ZONE_LABELS.map((label, zone) => `<span data-z="${zone}">${label}</span>`).join('')}
      </div>
    `;
    parent.appendChild(this.root);
    this.scoreEl = this.root.querySelector('#score-main')!;
    this.bannerEl = this.root.querySelector('#banner-text')!;
    this.bannerSub = this.root.querySelector('#banner-sub')!;
    this.hintEl = this.root.querySelector('#hint')!;
    this.captionEl = this.root.querySelector('#caption')!;
    this.meterWrap = this.root.querySelector('#meter')!;
    this.meterFill = this.root.querySelector('#meter-fill')!;
    this.zonesEl = this.root.querySelector('#zones')!;
    this.fpsEl = this.root.querySelector('#fps')!;
    this.speedEl = this.root.querySelector('#shot-speed')!;
    this.fpsEl.hidden = !showFps;
    this.audioButton = this.root.querySelector('#unlock-audio')!;
  }

  /** Só mostra o desbloqueio após a latência normal de inicialização do dispositivo. */
  audioPrompt(dt: number, locked: boolean): void {
    this.lockedSeconds = locked ? this.lockedSeconds + dt : 0;
    const hidden = this.lockedSeconds < 0.5;
    if (this.audioButton.hidden !== hidden) this.audioButton.hidden = hidden;
  }

  show(visible: boolean): void {
    if (visible) {
      this.banner('');
      this.hint('');
      this.caption('', 0);
      this.serveMeter(false);
      this.zoneHint(null);
      this.speedEl.hidden = true;
      this.speedTimer = 0;
    }
    this.root.style.display = visible ? 'block' : 'none';
  }

  showSpeed(kind: 'serve' | 'spike', speed: number): void {
    this.hint('');
    this.speedEl.querySelector('span')!.textContent = kind === 'serve' ? 'SAQUE' : 'ATAQUE';
    this.speedEl.querySelector('strong')!.textContent = String(Math.round(speed * 3.6));
    this.speedEl.hidden = false;
    this.speedTimer = 1.28;
  }

  setScale(scale: HudScale): void {
    this.root.style.setProperty('--hud-scale', String(normalizeHudScale(scale)));
  }

  /** Chip discreto de FPS (canto superior esquerdo). null = janela ainda aberta, mantém o texto. */
  setFps(fps: number | null): void {
    if (fps === null || this.fpsEl.hidden) return;
    const text = `${fps} FPS`;
    if (text === this.lastFpsText) return;
    this.lastFpsText = text;
    this.fpsEl.textContent = text;
    this.fpsEl.classList.toggle('warn', fps < 55 && fps >= 30);
    this.fpsEl.classList.toggle('bad', fps < 30);
  }

  setScore(
    h: number,
    a: number,
    hs: number,
    as: number,
    setNum: number,
    serving: TeamSide,
    practiceTarget?: number,
  ): void {
    this.scoreEl.textContent = `${h} : ${a}`;
    this.root.querySelector('#score-sets')!.textContent = practiceTarget
      ? `TREINO · ${practiceTarget} PTS`
      : `SET ${setNum} · ${hs} — ${as}`;
    (this.root.querySelector('#serve-home') as HTMLElement).style.opacity =
      serving === TeamSide.HOME ? '1' : '0.12';
    (this.root.querySelector('#serve-away') as HTMLElement).style.opacity =
      serving === TeamSide.AWAY ? '1' : '0.12';
    this.scoreEl.classList.remove('pop');
    void (this.scoreEl as HTMLElement).offsetWidth;
    this.scoreEl.classList.add('pop');
  }

  banner(text: string, sub = '', highlight?: PointHighlight): void {
    if (!text && !sub) {
      this.bannerEl.parentElement!.classList.remove('show');
      return;
    }
    this.bannerEl.textContent = text;
    const el = this.bannerEl.parentElement!;
    el.classList.toggle('highlight', Boolean(highlight));
    if (highlight) {
      const roster = highlight.side === TeamSide.HOME ? HOME_ROSTER : AWAY_ROSTER;
      const player = roster[highlight.index];
      const kind =
        highlight.kind === 'spike'
          ? 'Ataque'
          : highlight.kind === 'block'
            ? 'Bloqueio'
            : highlight.kind === 'serve'
              ? 'Saque'
              : sub;
      this.bannerSub.textContent = `${player.number}  ${player.name}  ·  ${kind}`;
    } else {
      this.bannerSub.textContent = sub;
    }
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    this.bannerTimer = POINT_TIMING.banner;
  }

  hint(text: string): void {
    this.hintState = reduceHint(this.hintState, { type: 'show', text, seconds: 2.5 });
    this.renderHint();
  }

  caption(text: string, durationMs: number): void {
    this.captionState = reduceHint(this.captionState, {
      type: 'show',
      text,
      seconds: Math.max(0, durationMs) / 1000,
    });
    this.renderCaption();
  }

  serveMeter(visible: boolean, value = 0): void {
    this.meterWrap.style.display = visible ? 'block' : 'none';
    if (visible) {
      this.meterFill.style.width = `${value * 100}%`;
      const inPerfect = value >= 0.72 && value <= 0.92;
      this.meterFill.style.background = inPerfect
        ? 'linear-gradient(90deg,#43e97b,#38f9d7)'
        : value > 0.92
          ? 'linear-gradient(90deg,#f5576c,#f093fb)'
          : 'linear-gradient(90deg,#4facfe,#00f2fe)';
    }
  }

  zoneHint(zone: number | null): void {
    this.zonesEl.style.display = zone === null ? 'none' : 'flex';
    this.zonesEl.querySelectorAll('span').forEach((s) => {
      s.classList.toggle('active', s.dataset.z === String(zone));
    });
  }

  update(dt: number): void {
    if (this.speedTimer > 0) {
      this.speedTimer -= dt;
      if (this.speedTimer <= 0) this.speedEl.hidden = true;
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerEl.parentElement!.classList.remove('show');
      }
    }
    const nextHint = reduceHint(this.hintState, { type: 'tick', dt });
    if (nextHint.text !== this.hintState.text) {
      this.hintState = nextHint;
      this.renderHint();
    } else {
      this.hintState = nextHint;
    }
    const nextCaption = reduceHint(this.captionState, { type: 'tick', dt });
    if (nextCaption.text !== this.captionState.text) {
      this.captionState = nextCaption;
      this.renderCaption();
    } else {
      this.captionState = nextCaption;
    }
  }

  private renderHint(): void {
    this.hintEl.textContent = this.hintState.text;
    this.hintEl.style.opacity = this.hintState.text ? '1' : '0';
  }

  private renderCaption(): void {
    this.captionEl.textContent = this.captionState.text;
    this.captionEl.style.opacity = this.captionState.text ? '1' : '0';
  }
}
