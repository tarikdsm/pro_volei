import { Xoshiro128StarStar } from '../random';

export type CourtSound =
  'spike' | 'serve' | 'pass' | 'set' | 'block' | 'floor' | 'net' | 'step' | 'shoe' | 'air' | 'clap';

// Frequências iniciais em Hz. Os modos desaceleram durante o relaxamento da bola.
// A primeira reflexão do piso e o ruído de palma ficam separados da ressonância.
const CONTACTS = {
  spike: [147, 358, 828, 0.72, 0.23],
  serve: [162, 440, 927, 0.48, 0.19],
  pass: [186, 304, 584, 0.25, 0.14],
  set: [240, 508, 1130, 0.12, 0.105],
  block: [118, 280, 656, 0.63, 0.26],
  floor: [123, 213, 530, 0.34, 0.3],
  net: [109, 322, 651, 0.36, 0.37],
  step: [83, 205, 357, 0.49, 0.145],
  clap: [698, 1240, 2050, 0.76, 0.106],
} as const;

const TAU = Math.PI * 2;
export function synthesizeCourtSound(kind: CourtSound, rate: number): Float32Array {
  const movement = kind === 'shoe' || kind === 'air';
  const [f1, f2, f3, snap, duration] = movement
    ? [0, 0, 0, 0, kind === 'shoe' ? 0.11 : 0.48]
    : CONTACTS[kind];
  const data = new Float32Array(Math.max(1, Math.ceil(rate * duration)));
  const rng = new Xoshiro128StarStar(0xa3bb + Math.round(f1));
  let low = 0;
  let mid = 0;
  let phase = 0;
  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    const x = i / data.length;
    const sample = rng.nextFloat() * 2 - 1;
    low += 0.086 * (sample - low);
    mid += 0.42 * (sample - mid);
    let result: number;
    if (kind === 'shoe') {
      // Borracha escorrega, agarra e chia novamente ao frear.
      phase += (TAU * (1230 + 153 * Math.sin(7 * x) + 70 * Math.sin(42 * x) + 240 * mid)) / rate;
      const motion = Math.sin(x * Math.PI) ** 1.35 * (0.58 + 0.42 * Math.sin(x * 17));
      result =
        (0.65 * Math.sin(phase) + 0.27 * Math.sin(2.08 * phase) + 1.4 * (mid - low)) * motion;
    } else if (kind === 'air') {
      const swell = Math.sin(Math.PI * x) ** 2;
      result = (low + mid * x * x * 0.29) * swell * (0.4 + x);
    } else {
      const attack = 1 - Math.exp(-t * 3600);
      const pulse = t - 0.23 * (t + 0.018 * (Math.exp(-t / 0.018) - 1));
      const modes =
        Math.sin(TAU * f1 * pulse) * Math.exp(-x * 6.9) +
        0.42 * Math.sin(TAU * f2 * pulse) * Math.exp(-x * 10.7) +
        0.21 * Math.sin(TAU * f3 * t) * Math.exp(-x * 16.1);
      const skin = (0.22 * sample + 0.78 * (mid - low)) * Math.exp(-t * 98);
      const secondary =
        kind === 'block' || kind === 'set' || kind === 'clap'
          ? Math.exp(-Math.abs(t - 0.012) * 320)
          : 0;
      const body = kind === 'clap' ? 0.25 : kind === 'net' ? 0.48 : 1;
      result =
        attack *
        (body * modes + snap * (3.9 * skin + secondary * mid * 1.4) + low * Math.exp(-x * 6));
    }
    // Breve ruído do tecido e rebote do tirante após o primeiro estalo.
    if (kind === 'net') {
      const ripple = Math.sin(42 * t) ** 2 + 0.29;
      result += (mid - low) * ripple * Math.exp(-t * 13) * Math.min(1, t * 2300) * 1.6;
    }
    peak = Math.max(peak, Math.abs(result));
    data[i] = result;
  }
  const volume = peak > 0 ? 0.84 / peak : 0;
  for (let i = 0; i < data.length; i++) data[i] *= volume;
  return data;
}

/** Resposta estéreo de um ginásio fechado. As reflexões começam depois do som direto, e os
 * agudos se dissipam antes dos graves. Ruído independente por canal com seed cosmética. */
export function arenaImpulse(channel: 0 | 1, rate: number): Float32Array {
  const impulse = new Float32Array(Math.ceil(rate * 0.86));
  const rng = new Xoshiro128StarStar(0xb1e + channel * 109);
  let shade = 0;
  for (let i = 0; i < impulse.length; i++) {
    const t = i / rate;
    if (t < 0.039) continue;
    shade += (rng.nextFloat() * 2 - 1 - shade) * Math.max(0.09, 0.54 - t * 0.6);
    impulse[i] = shade * Math.exp(-t * 7.8) * 0.026 * Math.sqrt(48000 / rate);
  }
  for (const [time, level] of [
    [0.014, 0.29],
    [0.026, -0.18],
    [0.033, 0.13],
    [0.058, 0.11],
    [0.082, -0.08],
  ]) {
    impulse[Math.floor((time + channel * 0.0024) * rate)] = level;
  }
  return impulse;
}

/** Uma única convolução para todos os efeitos. O envio sai depois do volume de efeitos. */
export function connectArena(ctx: AudioContext, effects: GainNode, master: GainNode): void {
  if (typeof ctx.createConvolver !== 'function') return;
  const room = ctx.createConvolver();
  const ir = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 0.86), ctx.sampleRate);
  ir.getChannelData(0).set(arenaImpulse(0, ctx.sampleRate));
  ir.getChannelData(1).set(arenaImpulse(1, ctx.sampleRate));
  room.normalize = false;
  room.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.52;
  effects.connect(room).connect(wet).connect(master);
}

/** Amostras curtas sintetizadas uma vez por contexto e compartilhadas pelos disparos. */
export class CourtFoley {
  private readonly buffers = new Map<CourtSound, AudioBuffer>();
  constructor(private readonly ctx: AudioContext) {}

  play(
    kind: CourtSound,
    destination: AudioNode,
    gain: number,
    pan: number,
    when = this.ctx.currentTime,
    rate = 1,
  ): void {
    const { ctx } = this;
    let buffer = this.buffers.get(kind);
    if (!buffer) {
      const samples = synthesizeCourtSound(kind, ctx.sampleRate);
      buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      this.buffers.set(kind, buffer);
    }
    const sample = ctx.createBufferSource();
    sample.buffer = buffer;
    sample.playbackRate.value = rate;
    const output = ctx.createGain();
    output.gain.value = gain;
    sample.connect(output);
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.min(1, Math.max(-1, Number.isFinite(pan) ? pan : 0));
      output.connect(panner).connect(destination);
    } else output.connect(destination);
    sample.start(when);
  }
}
