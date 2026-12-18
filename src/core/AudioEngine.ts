// Web Audio local: sons da quadra, torcida, vinhetas e tema musical.
import { ArenaTheme, type MusicScene } from './audio/ArenaTheme';
import type { TimingFeedbackEvent } from '../game/feedback/TimingFeedback';
import { CourtFoley, connectArena, type CourtSound } from './audio/CourtFoley';
import type { FootContact } from './audio/FloorAudio';
import { scheduleSequence } from './audio/AudioScheduler';
import {
  DEFAULT_AUDIO_SETTINGS,
  normalizeAudioSettings,
  type AudioSettings,
} from './audio/AudioSettings';

export interface AudioCaption {
  readonly text: string;
  readonly durationMs: number;
}

type AudioCaptionSink = (caption: Readonly<AudioCaption>) => void;
type MixerChannel = 'effects' | 'crowd' | 'music';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private foley: CourtFoley | null = null;
  private master!: GainNode;
  private effectsGain!: GainNode;
  private crowdBus!: GainNode;
  private musicGain!: GainNode;
  private reviewGain!: GainNode;
  private theme?: ArenaTheme;
  private scene: MusicScene = 'menu';
  private noiseBuf!: AudioBuffer;
  private crowdEnvelope!: GainNode;
  private crowdFilter!: BiquadFilterNode;
  private crowdTarget = 0.05;
  private settings: AudioSettings;
  private captionSink: AudioCaptionSink | null = null;
  enabled = true;

  constructor(
    initialSettings: AudioSettings = DEFAULT_AUDIO_SETTINGS,
    private readonly panProvider: () => number = () => 0,
  ) {
    this.settings = normalizeAudioSettings(initialSettings);
  }

  // Precisa ser chamado após um gesto do usuário (política de autoplay).
  init(): void {
    if (this.ctx) {
      this.resume();
      return;
    }
    const audioGlobal = globalThis as typeof globalThis & {
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioContextConstructor = audioGlobal.AudioContext ?? audioGlobal.webkitAudioContext;
    if (typeof AudioContextConstructor !== 'function') {
      this.enabled = false;
      return;
    }
    let ctx: AudioContext;
    try {
      ctx = new AudioContextConstructor({ latencyHint: 'interactive' });
    } catch {
      this.enabled = false;
      return;
    }
    this.ctx = ctx;
    this.foley = new CourtFoley(ctx);

    this.master = ctx.createGain();
    this.effectsGain = ctx.createGain();
    this.crowdBus = ctx.createGain();
    this.musicGain = ctx.createGain();
    this.reviewGain = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 8;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    this.effectsGain.connect(this.master);
    this.crowdBus.connect(this.master);
    this.musicGain.connect(this.master);
    this.reviewGain.connect(this.master);
    this.master.connect(limiter).connect(ctx.destination);
    connectArena(ctx, this.effectsGain, this.master);
    if (typeof ctx.decodeAudioData === 'function') {
      this.theme = new ArenaTheme(ctx, this.musicGain);
      this.theme.transition(this.scene);
    }
    this.applySettings(this.settings);

    const len = ctx.sampleRate * 3;
    this.noiseBuf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = this.noiseBuf.getChannelData(channel);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    this.crowdFilter = ctx.createBiquadFilter();
    this.crowdFilter.type = 'bandpass';
    this.crowdFilter.frequency.value = 520;
    this.crowdFilter.Q.value = 0.6;
    this.crowdEnvelope = ctx.createGain();
    this.crowdEnvelope.gain.value = 0;
    src.connect(this.crowdFilter).connect(this.crowdEnvelope).connect(this.crowdBus);
    // Duas faixas de ressonância independentes para as vozes nas arquibancadas.
    for (const [frequency, level] of [
      [880, 0.28],
      [1420, 0.12],
    ]) {
      const voices = ctx.createBiquadFilter();
      voices.type = 'bandpass';
      voices.frequency.value = frequency;
      voices.Q.value = 3.2;
      const mix = ctx.createGain();
      mix.gain.value = level;
      src.connect(voices).connect(mix).connect(this.crowdEnvelope);
    }
    src.start();

    this.resume();
  }

  applySettings(settings: AudioSettings): void {
    this.settings = normalizeAudioSettings(settings);
    if (!this.ctx) return;
    this.master.gain.value = this.settings.master;
    const replay = this.scene === 'replay';
    this.effectsGain.gain.value = replay ? 0 : this.settings.effects;
    this.crowdBus.gain.value = replay ? 0 : this.settings.crowd;
    this.reviewGain.gain.value = replay ? this.settings.effects : 0;
    this.musicGain.gain.value = this.settings.music;
    if (this.settings.music && this.settings.master) void this.theme?.start();
  }

  setScene(scene: MusicScene): void {
    if (scene === this.scene) return;
    const switchBus = this.scene === 'replay' || scene === 'replay';
    this.scene = scene;
    this.theme?.transition(scene);
    if (switchBus) this.applySettings(this.settings);
  }

  replayImpact(side: number, speed: number): void {
    if (!this.ctx || this.suspended || !this.enabled || this.scene !== 'replay') return;
    this.foley?.play(
      'spike',
      this.reviewGain,
      0.92,
      side * 0.44,
      this.ctx.currentTime,
      0.55 + 0.45 * speed,
    );
  }

  settingsSnapshot(): Readonly<AudioSettings> {
    return Object.freeze({ ...this.settings });
  }

  setCaptionSink(sink: AudioCaptionSink | null): void {
    this.captionSink = sink;
  }

  /** Em tempo real, o relógio suspenso não deve acumular uma fila de golpes.
   * Um contexto offline, por outro lado, é programado antes de iniciar o render. */
  private get suspended(): boolean {
    return this.ctx?.state === 'suspended' && !('startRendering' in this.ctx);
  }

  get needsGesture(): boolean {
    return this.enabled && this.settings.master > 0 && this.suspended;
  }

  resume(): void {
    void this.ctx?.resume().catch(() => {});
  }

  suspend(): void {
    void this.ctx?.suspend().catch(() => {});
  }

  update(dt: number, timeScale = 1): void {
    if (!this.ctx) return;
    const gain = this.crowdEnvelope.gain;
    const focused = timeScale < 0.5;
    const target = this.crowdTarget * (focused ? 0.21 : 1);
    gain.value += (target - gain.value) * Math.min(1, dt * (focused ? 9 : 3));
    this.crowdFilter.frequency.value +=
      ((focused ? 235 : 550) - this.crowdFilter.frequency.value) * Math.min(1, dt * 8);
    this.crowdTarget += (0.05 - this.crowdTarget) * Math.min(1, dt * 0.35);
  }

  excite(intensity: number): void {
    this.crowdTarget = Math.max(this.crowdTarget, 0.05 + intensity * 0.22);
  }

  private noiseBurst(
    dur: number,
    freq: number,
    q: number,
    gain: number,
    type: BiquadFilterType = 'bandpass',
    when = this.ctx?.currentTime ?? 0,
    pan = 0,
    channel: MixerChannel = 'effects',
  ): void {
    if (!this.ctx || this.suspended || !this.enabled) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 1;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const envelope = ctx.createGain();
    const attenuation = 1 - Math.abs(clampPan(pan)) * 0.12;
    envelope.gain.setValueAtTime(0.0001, when);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain * attenuation), when + 0.003);
    envelope.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filter).connect(envelope);
    this.connectToChannel(envelope, channel, pan);
    src.start(when, Math.random() * 1.2, dur + 0.05);
  }

  private tone(
    freq: number,
    dur: number,
    gain: number,
    type: OscillatorType = 'sine',
    slideTo?: number,
    when = this.ctx?.currentTime ?? 0,
    channel: MixerChannel = 'effects',
    pan = 0,
  ): void {
    if (!this.ctx || this.suspended || !this.enabled) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, when + dur);
    const envelope = ctx.createGain();
    const attenuation = 1 - Math.abs(clampPan(pan)) * 0.12;
    envelope.gain.setValueAtTime(0.0001, when);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain * attenuation), when + 0.003);
    envelope.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(envelope);
    this.connectToChannel(envelope, channel, pan);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  private connectToChannel(source: AudioNode, channel: MixerChannel, pan: number): void {
    if (!this.ctx) return;
    const destination =
      channel === 'music' ? this.musicGain : channel === 'crowd' ? this.crowdBus : this.effectsGain;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = clampPan(pan);
      source.connect(panner).connect(destination);
      return;
    }
    source.connect(destination);
  }

  private caption(text: string, durationMs = 900): void {
    this.captionSink?.({ text, durationMs });
  }

  private effect(kind: CourtSound, gain: number, pan: number, speed = 1, delay = 0): void {
    if (!this.ctx || this.suspended || !this.enabled) return;
    this.foley?.play(kind, this.effectsGain, gain, pan, this.ctx.currentTime + delay, speed);
  }

  whistle(): void {
    this.caption('Apito');
    this.whistleSound(0.38);
  }

  whistleLong(): void {
    this.caption('Fim do ponto');
    this.whistleSound(0.6);
  }

  private whistleSound(duration: number): void {
    this.tone(2240, duration, 0.061, 'sine', 2185);
    this.tone(2261, duration * 0.92, 0.036, 'sine', 2226);
    this.tone(3120, duration * 0.88, 0.019, 'sine', 3050);
    this.noiseBurst(duration * 0.56, 2600, 4, 0.11);
  }

  hitHard(pan = this.panProvider(), speed = 19, kind: 'serve' | 'spike' = 'spike'): void {
    this.caption(kind === 'spike' ? 'Ataque' : 'Saque');
    const strength = Math.min(1, Math.max(0, speed / 24));
    const pitch = 0.87 + 0.18 * strength + (Math.random() - 0.5) * 0.04;
    this.effect(kind, 0.62 + 0.44 * strength, pan, pitch);
    this.tone(127, 0.15, 0.12 * strength, 'sine', 68, this.ctx?.currentTime, 'effects', pan);
  }

  hitSoft(pan = this.panProvider(), kind: 'set' | 'pass' = 'set'): void {
    this.caption(kind === 'set' ? 'Toque' : 'Manchete');
    this.effect(kind, kind === 'set' ? 0.42 : 0.56, pan, 0.97 + Math.random() * 0.07);
  }

  approach(duration: number): void {
    this.effect('air', 0.37, this.panProvider(), 0.96, Math.max(0, duration - 0.38));
  }

  footstep(pan: number, intensity: number, contact: FootContact): void {
    const pitch = 0.82 + 0.37 * Math.random();
    const land = contact === 'land';
    this.effect('step', (land ? 0.32 : 0.19) * intensity, pan, land ? 0.83 * pitch : pitch);
    if (contact !== 'start') this.effect('shoe', (land ? 0.025 : 0.054) * intensity, pan, pitch);
  }

  timingCue(event: Readonly<TimingFeedbackEvent>): void {
    this.caption(
      event.tier === 'perfect'
        ? 'Tempo perfeito'
        : event.tier === 'good'
          ? 'Bom tempo'
          : 'Fora do tempo',
      650,
    );
    if (event.tier === 'perfect') {
      this.tone(880, 0.08, 0.055, 'sine', 1040);
      this.tone(1320, 0.09, 0.035, 'sine', 1560);
    } else if (event.tier === 'good') {
      this.tone(760, 0.07, 0.05, 'sine', 830);
    } else {
      this.tone(220, 0.055, 0.045, 'triangle', 180);
    }
  }

  bounce(pan = this.panProvider()): void {
    this.caption('Bola no chão');
    this.effect('floor', 0.78, pan, 0.99 + Math.random() * 0.06);
  }

  netTouch(pan = this.panProvider()): void {
    this.caption('Rede');
    this.noiseBurst(0.25, 1600, 0.8, 0.15, 'highpass', this.ctx?.currentTime, pan);
  }

  block(pan = this.panProvider()): void {
    this.caption('Bloqueio');
    this.effect('block', 0.91, pan, 0.94 + Math.random() * 0.1);
  }

  cheer(big = false): void {
    this.caption('Torcida', big ? 1300 : 900);
    if (!this.ctx || this.suspended || !this.enabled) return;
    const count = big ? 5 : 3;
    const times = scheduleSequence(
      this.ctx.currentTime,
      Array.from({ length: count }, (_, index) => index * 0.09),
    );
    for (const when of times) {
      this.noiseBurst(
        big ? 1.4 : 0.8,
        700 + Math.random() * 500,
        0.5,
        big ? 0.22 : 0.12,
        'bandpass',
        when,
        Math.random() * 1.6 - 0.8,
        'crowd',
      );
    }
    for (let i = 0; i < (big ? 10 : 5); i++) {
      const frequency = 340 + Math.random() * 265;
      const when = this.ctx.currentTime + Math.random() * 0.32;
      const pan = Math.random() * 1.9 - 0.95;
      const rising = frequency * (1.06 + Math.random() * 0.38);
      this.tone(frequency, 0.52 + Math.random() * 0.4, 0.017, 'sine', rising, when, 'crowd', pan);
      this.tone(frequency * 2, 0.37, 0.006, 'sine', rising * 2, when, 'crowd', pan);
    }
    this.excite(big ? 1 : 0.55);
  }

  applause(dur = 1.6): void {
    this.caption('Aplausos', Math.round(dur * 1000));
    this.scheduleApplause(dur);
  }

  private scheduleApplause(dur: number): void {
    if (!this.ctx || this.suspended || !this.enabled) return;
    const count = Math.floor(dur * 26);
    const times = scheduleSequence(
      this.ctx.currentTime,
      Array.from({ length: count }, () => Math.random() * dur),
    );
    for (const when of times) {
      this.foley?.play(
        'clap',
        this.crowdBus,
        0.07 + Math.random() * 0.15,
        Math.random() * 1.9 - 0.95,
        when,
        0.71 + Math.random() * 0.55,
      );
    }
  }

  scoreJingle(home: boolean): void {
    this.caption(home ? 'Ponto do seu time' : 'Ponto da CPU');
    if (!this.ctx || this.suspended || !this.enabled) return;
    const notes = home ? [440, 554.37, 659.25, 880] : [369.99, 293.66];
    const bass = home ? 110 : 146.83;
    this.tone(bass, 0.54, 0.17, 'sine', bass * 0.98, this.ctx.currentTime, 'music');
    const times = scheduleSequence(
      this.ctx.currentTime,
      notes.map((_, index) => index * 0.095),
    );
    notes.forEach((frequency, index) =>
      this.tone(
        frequency,
        0.33,
        0.082,
        'triangle',
        frequency * 1.01,
        times[index],
        'music',
        index % 2 ? 0.22 : -0.22,
      ),
    );
  }

  victoryFanfare(): void {
    this.caption('Vitória', 1800);
    if (!this.ctx || this.suspended || !this.enabled) return;
    const notes = [440, 554.37, 659.25, 880, 739.99, 659.25, 1108.73, 880];
    [110, 164.81, 220].forEach((root, index) =>
      this.tone(
        root,
        0.79,
        0.16,
        'triangle',
        root * 0.99,
        this.ctx!.currentTime + 0.39 * index,
        'music',
      ),
    );
    const times = scheduleSequence(
      this.ctx.currentTime,
      notes.map((_, index) => index * 0.16),
    );
    notes.forEach((frequency, index) =>
      this.tone(frequency, 0.3, 0.14, 'triangle', undefined, times[index], 'music'),
    );
    this.scheduleApplause(4);
    this.excite(1);
  }

  uiClick(): void {
    this.tone(740, 0.084, 0.064, 'sine', 1080);
    this.tone(280, 0.095, 0.055, 'triangle', 190);
  }
}

function clampPan(value: number): number {
  return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
}
