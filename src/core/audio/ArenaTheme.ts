const LEVEL = { menu: 0.54, serve: 0.19, rally: 0.053, focus: 0, point: 0.3, replay: 0.47 };
export type MusicScene = keyof typeof LEVEL;

/** Uma única faixa em loop no relógio do áudio. O ataque abre espaço para o som da bola. */
export class ArenaTheme {
  private readonly fader: GainNode;
  private requested = false;
  private current?: MusicScene;

  constructor(
    private readonly ctx: AudioContext,
    music: GainNode,
  ) {
    this.fader = ctx.createGain();
    this.fader.gain.value = 0;
    this.fader.connect(music);
  }

  transition(scene: MusicScene): void {
    if (scene === this.current) return;
    this.current = scene;
    const level = this.fader.gain;
    const fade = scene === 'focus' ? 0.035 : scene === 'rally' ? 0.1 : 0.21;
    level.setTargetAtTime(LEVEL[scene], this.ctx.currentTime, fade);
  }

  async start(): Promise<void> {
    if (this.requested) return;
    this.requested = true;
    try {
      const response = await fetch('./assets/virada.mp3', { cache: 'force-cache' });
      if (!response.ok) return;
      const decoded = await this.ctx.decodeAudioData(await response.arrayBuffer());
      const source = this.ctx.createBufferSource();
      source.buffer = decoded;
      source.loop = true;
      source.loopEnd = Math.min(32, decoded.duration);
      source.connect(this.fader);
      source.start();
    } catch {
      // Um codec ausente ou falha de leitura não interrompe os sons procedurais da partida.
    }
  }
}
