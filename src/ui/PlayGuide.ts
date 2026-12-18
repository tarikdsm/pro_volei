import { Vector3, type PerspectiveCamera } from 'three';
import { ACTION_WINDOWS, BALL_RADIUS, DIRECT_PLAY, SIMULATION_TIMING } from '../core/constants';
import { clamp, positionAt } from '../core/math3d';
import { HOME_ROSTER } from '../entities/rig/roster';
import type { PlayGuide as Guide } from '../game/camera/MatchView';
import type { CameraFrame, CameraPoint } from '../systems/camera/CameraFrame';
import './playGuide.css';

const LEAD = {
  receive: ACTION_WINDOWS.receiveIdealTicks,
  freeball: ACTION_WINDOWS.freeballIdealTicks,
  set: ACTION_WINDOWS.setIdealTicks,
  attack: ACTION_WINDOWS.attackIdealTicks,
  block: ACTION_WINDOWS.blockIdealTicks,
};

function setLabel(element: HTMLElement, label: string): void {
  if (element.textContent !== label) element.textContent = label;
}

/** Sobreposição vetorial em pixels CSS. Uma única projeção é compartilhada com a cena 3D. */
export class PlayGuide {
  private readonly root = document.createElement('div');
  private readonly line: SVGPathElement;
  private readonly wall: SVGPathElement;
  private readonly target: HTMLElement;
  private readonly label: HTMLElement;
  private readonly meter: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly cue: HTMLElement;
  private readonly vector = new Vector3();
  private readonly sample = new Vector3();
  private width = 1;
  private height = 1;

  constructor(
    parent: HTMLElement,
    private readonly camera: PerspectiveCamera,
  ) {
    this.root.id = 'play-guide';
    this.root.innerHTML = `
      <svg width="100%" height="100%" aria-hidden="true">
        <path class="wall"/><path class="route"/>
      </svg>
      <div class="target"></div>
      <div class="recipient"></div>
      <div class="timing">
        <strong></strong><div class="track"><i></i></div>
      </div>`;
    parent.prepend(this.root);
    this.line = this.root.querySelector('.route')!;
    this.wall = this.root.querySelector('.wall')!;
    this.target = this.root.querySelector('.target')!;
    this.label = this.root.querySelector('.recipient')!;
    this.meter = this.root.querySelector('.timing')!;
    this.clock = this.root.querySelector('.track')!;
    this.cue = this.root.querySelector('strong')!;
  }

  update(frame: CameraFrame, guide: Guide, visible: boolean): void {
    const { mode, attack, recipient, token } = guide;
    const active = visible && mode !== 'none' && (guide.serveTarget || token !== undefined);
    this.root.hidden = !active;
    if (!active) return;

    this.camera.updateMatrixWorld();
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    const remaining = frame.contactIn ?? 0;
    const risk = attack?.risk ?? 'open';
    const focus = Boolean(attack && remaining <= DIRECT_PLAY.focusSeconds);
    this.root.dataset.phase = mode;
    this.root.dataset.risk = risk;
    this.root.classList.toggle('focus', focus);
    this.target.hidden = !attack && !guide.serveTarget;
    this.label.hidden = !recipient;
    const origin = frame.controlled;
    this.meter.hidden = mode === 'serve';
    if (mode === 'serve') {
      this.line.setAttribute('d', '');
      this.wall.setAttribute('d', '');
      if (guide.serveTarget) {
        const where = this.project(guide.serveTarget);
        this.place(this.target, where.x, where.y);
      }
      return;
    }
    if (attack) {
      this.drawShot(attack);
    } else if (recipient && origin) {
      const source = this.project({ ...origin, y: 0.12 });
      const dest = this.project({ ...recipient, y: 0.12 });
      this.line.setAttribute('d', `M ${source.x} ${source.y} L ${dest.x} ${dest.y}`);
      const anchor = this.project({ ...recipient, y: 2.12 });
      const name = HOME_ROSTER[recipient.index];
      setLabel(this.label, `${recipient.pipe ? 'FUNDO · ' : ''}${name.number}  ${name.name}`);
      this.place(this.label, anchor.x, anchor.y);
    } else {
      this.line.setAttribute('d', '');
    }
    if (!attack) this.wall.setAttribute('d', '');

    // A marca fixa é o instante ideal de pressionar. Depois do salto, a faixa mede potência.
    const lead = LEAD[mode] / SIMULATION_TIMING.hz;
    const span = lead + 0.52;
    const ideal = 1 - lead / span;
    const onTime = Math.abs(remaining - lead) < (mode === 'attack' ? 0.065 : 0.08);
    const charging = guide.status === 'charging' || guide.status === 'pressed';
    const committed = charging || guide.status === 'committed';
    const power = Boolean(attack && committed);
    this.meter.classList.toggle('power', power);
    this.meter.classList.toggle('now', onTime && !committed);
    this.clock.style.setProperty('--ideal', `${ideal * 100}%`);
    this.clock.style.setProperty(
      '--progress',
      `${(power ? guide.charge : clamp(1 - remaining / span, 0, 1)) * 100}%`,
    );
    const label =
      mode === 'attack'
        ? !committed
          ? onTime
            ? 'SEGURE PARA CORTAR'
            : remaining < lead
              ? 'AÇÃO AGORA'
              : 'PREPARE O SALTO'
          : guide.technique === 'tip'
            ? 'LARGADA'
            : guide.technique === 'placed-shot'
              ? 'COLOCADA'
              : risk === 'edge'
                ? 'EXPLORE AS MÃOS'
                : risk === 'block'
                  ? 'DESVIE DO BLOQUEIO'
                  : risk === 'net'
                    ? 'MIRE MAIS FUNDO'
                    : risk === 'tape'
                      ? 'RASPA NA FITA'
                      : 'CAMINHO LIVRE'
        : mode === 'set'
          ? onTime
            ? 'TOQUE AGORA'
            : 'ESCOLHA A ATACANTE'
          : mode === 'block'
            ? onTime
              ? 'PULE AGORA'
              : 'BLOQUEIO'
            : mode === 'freeball'
              ? 'DEVOLVA A BOLA'
              : guide.ready
                ? onTime
                  ? 'PASSE AGORA'
                  : 'DIRECIONE O PASSE'
                : 'RECEPÇÃO';
    setLabel(this.cue, label);
  }

  private drawShot(attack: NonNullable<Guide['attack']>): void {
    const { origin, flight, blockers } = attack;
    let route = '';
    for (let step = 0; step <= 16; step++) {
      positionAt(origin, flight.v0, (flight.time * step) / 16, this.sample, flight.gravity);
      const p = this.project(this.sample);
      route += `${step === 0 ? 'M' : 'L'}${p.x} ${p.y} `;
    }
    this.line.setAttribute('d', route);
    const end = this.project(flight.target);
    this.place(this.target, end.x, end.y);
    let wall = '';
    for (const player of blockers) {
      if (player.y <= 0 || Math.abs(player.x) > DIRECT_PLAY.blockDepth) continue;
      const top = DIRECT_PLAY.handHeight - BALL_RADIUS + player.y;
      const a = this.project({ x: 0, y: top, z: player.z - DIRECT_PLAY.handSpan });
      const b = this.project({ x: 0, y: top, z: player.z + DIRECT_PLAY.handSpan });
      // Colchetes curtos deixam a bola visível mesmo alinhada com as mãos.
      wall += `M${a.x} ${a.y + 9} v-9 h8 M${b.x} ${b.y + 9} v-9 h-8 `;
    }
    this.wall.setAttribute('d', wall);
  }

  private project(p: CameraPoint) {
    const v = this.vector.copy(p).project(this.camera);
    return {
      x: Math.round((v.x + 1) * this.width * 0.5),
      y: Math.round((1 - v.y) * this.height * 0.5),
    };
  }

  private place(el: HTMLElement, x: number, y: number): void {
    el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
  }
}
