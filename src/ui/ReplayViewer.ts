import { PerspectiveCamera, type Object3D } from 'three';
import { ANGLES, frameReplay } from '../systems/replay/ReplayCamera';
import { ReplayTape } from '../systems/replay/ReplayTape';
import './replay.css';

export { ReplayTape };

const speeds = [0.5, 1, 0.25] as const;
const format = (n: number) => n.toFixed(2).replace('.', ',');

/** Painel sob demanda. O menu continua dono do foco, da tecla Esc e do controle. */
export class ReplayViewer {
  private readonly camera = new PerspectiveCamera(43, 1, 0.08, 110);
  private panel?: HTMLElement;
  private position = 0;
  private speed = 0;
  private view = 0;
  private playing = true;
  private dirty = false;
  private scrub!: HTMLInputElement;
  private clock!: HTMLElement;
  private toggle!: HTMLButtonElement;

  constructor(
    readonly tape: ReplayTape,
    private readonly ball: Object3D,
    private readonly render: (camera: PerspectiveCamera, seconds: number) => void,
    private readonly refresh: () => void,
    private readonly onReview: (open: boolean) => void,
    private readonly hit: (side: number, speed: number) => void,
  ) {}

  get available(): boolean {
    return this.tape.duration > 0.2;
  }

  get visible(): boolean {
    return Boolean(this.panel?.isConnected);
  }

  open(parent: HTMLElement, close: () => void): void {
    const strike = this.tape.strike;
    this.panel = document.createElement('section');
    this.panel.id = 'replay';
    this.panel.setAttribute('aria-label', 'Rever lance');
    this.panel.innerHTML = `
      <div class="replay-tag">REPLAY</div>
      <div class="replay-controls">
        <input type="range" aria-label="Tempo do lance" min="0" max="${this.tape.duration}" step="0.02" value="0"/>
        <div class="replay-buttons">
          <button id="replay-toggle">PAUSAR</button>
          <button id="replay-speed" aria-label="Velocidade"></button>
          <button id="replay-angle" aria-label="Câmera"></button>
          ${strike !== undefined ? '<button id="replay-hit" aria-label="Ir à batida">BATIDA</button>' : ''}
          <span class="replay-clock"></span>
          <button id="replay-back">VOLTAR</button>
        </div>
      </div>`;
    parent.replaceChildren(this.panel);
    this.onReview(true);
    this.position = Math.max(0, (strike ?? 0) - 1.45);
    this.speed = 0;
    this.view = strike === undefined ? 0 : 2;
    this.playing = this.dirty = true;
    this.clock = this.panel.querySelector('.replay-clock')!;
    this.scrub = this.panel.querySelector('input')!;
    this.scrub.addEventListener('input', () => {
      this.position = this.scrub.valueAsNumber;
      this.playing = false;
      this.dirty = true;
    });
    this.panel.querySelector('#replay-hit')?.addEventListener('click', () => {
      this.position = strike ?? 0;
      this.hit(this.tape.strikeSide, speeds[this.speed]);
      this.playing = false;
      this.dirty = true;
    });
    this.toggle = this.panel.querySelector('#replay-toggle')!;
    this.toggle.onclick = () => {
      if (this.position >= this.tape.duration) this.position = 0;
      this.playing = !this.playing;
      this.dirty = true;
    };
    const speed = this.panel.querySelector<HTMLButtonElement>('#replay-speed')!;
    const angle = this.panel.querySelector<HTMLButtonElement>('#replay-angle')!;
    const refresh = () => {
      speed.textContent = String(speeds[this.speed]).replace('.', ',') + '×';
      angle.textContent = ANGLES[this.view];
      speed.setAttribute('aria-label', 'Velocidade ' + speed.textContent);
      angle.setAttribute('aria-label', 'Câmera ' + angle.textContent);
    };
    speed.onclick = () => {
      this.speed = (this.speed + 1) % speeds.length;
      refresh();
    };
    angle.onclick = () => {
      this.view = (this.view + 1) % ANGLES.length;
      refresh();
      this.dirty = true;
    };
    this.panel.querySelector<HTMLButtonElement>('#replay-back')!.onclick = close;
    refresh();
    this.toggle.focus();
  }

  close(): void {
    if (!this.panel) return;
    this.panel.remove();
    this.panel = undefined;
    this.onReview(false);
    this.refresh();
  }

  invalidate(): void {
    this.dirty = true;
  }

  frame(dt: number): boolean {
    if (!this.panel?.isConnected) return false;
    if (!this.playing && !this.dirty) return true;
    this.dirty = false;
    if (this.playing) {
      const before = this.position;
      this.position = Math.min(this.tape.duration, this.position + dt * speeds[this.speed]);
      const strike = this.tape.strike;
      if (strike !== undefined && before < strike && this.position >= strike) {
        this.hit(this.tape.strikeSide, speeds[this.speed]);
      }
      if (this.position >= this.tape.duration) this.playing = false;
    }
    const label = this.playing
      ? 'PAUSAR'
      : this.position === this.tape.duration
        ? 'REPETIR'
        : 'SEGUIR';
    if (this.toggle.textContent !== label) this.toggle.textContent = label;
    this.scrub.valueAsNumber = this.position;
    this.scrub.setAttribute('aria-valuetext', format(this.position) + ' segundos');
    this.clock.textContent = format(this.position) + ' / ' + format(this.tape.duration) + ' s';
    this.tape.present(this.position, (seconds) => {
      frameReplay(
        this.camera,
        this.view,
        this.ball.position,
        window.innerWidth / window.innerHeight,
        this.tape.strikeSide,
      );
      this.render(this.camera, seconds);
    });
    return true;
  }
}
