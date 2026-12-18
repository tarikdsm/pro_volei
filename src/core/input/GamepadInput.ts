import type { InputSink, ScreenAxis } from './InputFrame';
import type { TimingFeedbackEvent } from '../../game/feedback/TimingFeedback';

export type PadCommand = 'confirm' | 'back' | 'pause' | 'up' | 'down' | 'left' | 'right';

const DEAD_ZONE = 0.18;
const ZERO = { right: 0, up: 0 } as const;

function pressed(pad: Gamepad, index: number): boolean {
  const button = pad.buttons[index];
  return Boolean(button && (button.pressed || button.value > 0.5));
}

/** Convenção do mapeamento standard: Y negativo para cima, cruzeta nos botões 12–15. */
export function padDirection(pad: Gamepad): ScreenAxis {
  const right = Number(pressed(pad, 15)) - Number(pressed(pad, 14));
  const up = Number(pressed(pad, 12)) - Number(pressed(pad, 13));
  if (right || up) return { right, up };
  const [x, y] = pad.axes;
  const length = Math.hypot(x, y);
  if (!Number.isFinite(length) || length <= DEAD_ZONE) return ZERO;
  const scale = Math.min(1, (length - DEAD_ZONE) / (1 - DEAD_ZONE)) / length;
  return { right: x * scale, up: -y * scale };
}

function navigation(axis: ScreenAxis): PadCommand | null {
  if (Math.max(Math.abs(axis.right), Math.abs(axis.up)) < 0.5) return null;
  if (Math.abs(axis.right) > Math.abs(axis.up)) return axis.right > 0 ? 'right' : 'left';
  return axis.up > 0 ? 'up' : 'down';
}

/** Uma leitura por frame de apresentação. O hub entrega as bordas uma só vez no tick correto. */
export class GamepadInput {
  private pad: Gamepad | null = null;
  private direction: ScreenAxis = ZERO;
  private down = false;
  private pause = false;
  private back = false;
  private menuDirection: PadCommand | null = null;
  private repeatAt = 0;
  private armed = true;
  private haptics = true;
  private usingPad = false;

  constructor(
    private readonly sink: InputSink,
    private readonly command: (command: PadCommand) => void,
    private readonly read: () => readonly (Gamepad | null)[] = () =>
      navigator.getGamepads?.() ?? [],
  ) {}

  get layout(): 'ps' | 'xbox' | null {
    if (!this.pad) return null;
    return /dualsense|dualshock|playstation|054c|^wireless controller$/i.test(this.pad.id)
      ? 'ps'
      : 'xbox';
  }

  reset(): void {
    this.direction = ZERO;
    this.armed = false;
    this.menuDirection = null;
  }

  poll(atMs: number, playing: boolean, focused: boolean): void {
    if (!focused) {
      this.reset();
      return;
    }
    let pads: readonly (Gamepad | null)[];
    try {
      pads = this.read();
    } catch {
      // API indisponível ou bloqueada pela política da página.
      pads = [];
    }
    let pad = this.pad && pads[this.pad.index];
    if (this.pad && (!pad?.connected || pad.id !== this.pad.id)) {
      this.sink.setMove('gamepad', ZERO, atMs);
      if (this.down && this.armed) this.sink.cancelAction('disconnect', atMs);
      this.pad = null;
      this.down = this.back = this.pause = this.usingPad = false;
      this.reset();
      pad = null;
    }
    if (!pad) pad = pads.find((p) => p?.connected && p.mapping === 'standard') ?? null;
    if (!pad) return;
    this.pad = pad;

    const axis = padDirection(pad);
    const pause = pressed(pad, 9);
    const back = pressed(pad, 1);
    const down = pressed(pad, 0) || pressed(pad, 7);
    const menuDirection = navigation(axis);
    const canPress = this.armed && !this.down && down;
    const pausePressed = this.armed && !this.pause && pause;
    const backPressed = this.armed && !this.back && back;
    const changed = this.down !== down;
    this.down = down;
    this.pause = pause;
    this.back = back;
    if (!this.armed) {
      this.armed = !down && !back && !pause;
      if (!this.armed) return;
    }
    if (pausePressed) {
      this.command('pause');
      return;
    }
    if (!playing) {
      if (backPressed) this.command('back');
      else if (canPress) this.command('confirm');
      else if (menuDirection && (menuDirection !== this.menuDirection || atMs >= this.repeatAt)) {
        this.repeatAt = atMs + (this.menuDirection === menuDirection ? 135 : 375);
        this.command(menuDirection);
      }
      this.menuDirection = menuDirection;
      return;
    }
    if (axis.right !== this.direction.right || axis.up !== this.direction.up) {
      this.direction = axis;
      this.sink.setMove('gamepad', axis, atMs);
    }
    if (changed) {
      this.usingPad = true;
      this.sink.setAction('gamepad', down, atMs);
    }
  }

  setHaptics(enabled: boolean): void {
    this.haptics = enabled;
  }

  useOtherDevice(): void {
    this.usingPad = false;
  }

  timingCue(event: Readonly<TimingFeedbackEvent>): void {
    if (!this.haptics || !this.usingPad) return;
    const impact = event.context === 'attack' || event.context === 'block';
    try {
      void this.pad?.vibrationActuator
        ?.playEffect('dual-rumble', {
          duration: impact ? 108 : 45,
          weakMagnitude: 0.35 + event.quality * 0.5,
          strongMagnitude: impact ? 0.45 + event.quality * 0.5 : 0.12,
        })
        .catch(() => {});
    } catch {
      // O navegador pode expor o atuador e recusar o efeito.
    }
  }
}
