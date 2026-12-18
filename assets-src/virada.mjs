// "Virada", composição original do Pró Volei. Execute node assets-src/virada.mjs
// com FFmpeg + libmp3lame para recriar o master. Não lê samples ou arquivos externos.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rate = 44100;
const step = 60 / 120 / 4;
const length = rate * 32; // 16 compassos de 4/4, a 120 bpm
const mix = new Float64Array(length * 2);
const tau = Math.PI * 2;
const { sin, cos, exp, tanh, min } = Math;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
let state = 988107;
const noise = () => {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0;
  return state / 2147483648 - 1;
};

// Cada instrumento é gravado na posição estéreo de origem. A cauda do último
// compasso entra no primeiro para que a volta do tema não tenha um corte.
function play(position, seconds, gain, pan, synth) {
  const at = Math.round(position * step * rate);
  const l = cos(((pan + 1) * Math.PI) / 4) * gain;
  const r = sin(((pan + 1) * Math.PI) / 4) * gain;
  const count = Math.ceil(seconds * rate);
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    const v = synth(t, i / count) * min(1, i / 42, (count - i) / 440);
    const j = ((at + i + length) % length) * 2;
    mix[j] += v * l;
    mix[j + 1] += v * r;
  }
}

function surdo(at, f, gain, pan = 0) {
  play(at, 0.44, gain, pan, (t) => {
    const phase = tau * (f * t + 1.71 * (1 - exp(-t * 61)));
    return (
      (sin(phase) + 0.23 * sin(phase * 2.018) * exp(-t * 27)) * exp(-t * 10) +
      noise() * exp(-t * 275) * 0.26
    );
  });
}
function shaker(at, gain, pan, tail = 0.076) {
  let previous = 0;
  play(at, tail, gain, pan, (_t, u) => {
    const white = noise();
    const high = white - previous;
    previous = white;
    return high * exp(-u * 5.3);
  });
}
function clap(at, gain) {
  for (const sign of [-1, 1]) {
    let lo = 0,
      hi = 0;
    play(at + sign * 0.024, 0.28, gain, 0.43 * sign, (t) => {
      const stick = noise();
      lo += 0.11 * (stick - lo);
      hi += 0.56 * (stick - hi);
      const layer = t < 0.033 ? 1 - (t % 0.011) / 0.011 : exp(-(t - 0.033) * 24) * 0.42;
      return (hi - lo) * layer + sin(t * 1240) * exp(-t * 43) * 0.17;
    });
  }
}
function bass(at, n, len) {
  const freq = hz(n);
  play(at, len * step, 0.42, 0, (t, u) => {
    const p = tau * freq * t;
    return (
      tanh(1.28 * sin(p) + 0.39 * sin(2 * p) * exp(-t * 7) + 0.23 * sin(4 * p) * exp(-t * 21)) *
      min(1, t * 320, (1 - u) * 5) *
      exp(-t * 1.8)
    );
  });
}
// Piano elétrico com ataque de palheta. A modulação perde brilho antes da nota.
function keys(at, notes, duration, level) {
  notes.forEach((note, i) => {
    const f = hz(note);
    play(at + i * 0.023, duration * step, level, 0.48 * (i % 2 ? 1 : -1), (t, u) => {
      const a = tau * f * t;
      return (
        (sin(a + sin(a * 2.001) * 1.58 * exp(-t * 9)) + 0.35 * sin(2.003 * a)) *
        exp(-t * 3.5) *
        (1 - u * u)
      );
    });
  });
}
function call(at, n, beats, gain) {
  for (const sign of [-1, 1]) {
    const f = hz(n) * (1 + 0.0032 * sign);
    play(at + sign * 0.016, beats * step, gain, 0.32 * sign, (t, u) => {
      const a = tau * f * (t - 0.00113 * (1 - exp(-t * 56))) + 0.032 * sin(tau * 5 * t);
      const reed =
        sin(a) + 0.46 * sin(2 * a + 0.21) + 0.2 * sin(3 * a) * exp(-t * 4) + 0.06 * sin(5 * a);
      return tanh(reed * 1.6) * min(1, t * 58, (1 - u) * 3.6) * (1 - 0.3 * u);
    });
  }
}

const chords = [
  [38, 54, 57, 61, 64],
  [40, 56, 59, 61, 64],
  [42, 57, 61, 64, 68],
  [37, 52, 57, 59, 61],
  [35, 54, 57, 61, 62],
  [38, 54, 57, 61, 64],
  [40, 52, 57, 59, 64],
  [33, 52, 56, 59, 61],
];
// Resposta dos metais em contratempo, em semicolcheias [posição, nota MIDI, duração].
const hook = [
  [
    [0, 73, 2.5],
    [3, 69, 1.7],
    [6, 71, 2.6],
    [10, 66, 3.7],
  ],
  [
    [0, 68, 2.1],
    [3, 71, 2],
    [6, 73, 2.8],
    [11, 71, 1.6],
    [14, 68, 1.8],
  ],
  [
    [0, 69, 4.2],
    [6, 66, 1.6],
    [9, 64, 1.7],
    [12, 61, 3.7],
  ],
  [
    [2, 64, 2],
    [6, 69, 2],
    [10, 68, 4],
  ],
  [
    [0, 66, 2.2],
    [3, 69, 2],
    [6, 71, 3],
    [12, 73, 2.8],
  ],
  [
    [0, 76, 5.8],
    [7, 73, 1.7],
    [10, 69, 3.1],
  ],
  [
    [2, 71, 3.9],
    [8, 68, 2.2],
    [11, 64, 1.4],
    [14, 68, 1.8],
  ],
  [
    [0, 69, 6],
    [10, 64, 2],
    [13, 68, 1.8],
  ],
];
for (let bar = 0; bar < 16; bar++) {
  const pos = bar * 16;
  const [root, ...notes] = chords[bar % 8];
  const breakBar = bar === 7 || bar === 15;
  const quiet = bar >= 8 && bar <= 11;
  for (let i = 0; i < 16; i++) {
    const at = pos + i + 0.04 * (i % 2) + 0.012 * noise();
    if (breakBar && i >= 10) continue;
    if (i === 0 || i === 8 || (!quiet && (i === 6 || i === 14)))
      surdo(at, 53, i % 8 === 0 ? 0.79 : 0.47);
    if (i === 4 || i === 12) clap(at, quiet ? 0.29 : 0.53);
    if (i % 4 === 2) shaker(at, 0.15, 0.38, 0.16);
    else shaker(at, 0.054 + noise() * 0.019, i % 2 ? -0.55 : 0.42);
    if ([3, 7, 10, 13].includes(i)) surdo(at, i === 10 ? 195 : 155, 0.16 + noise() * 0.046, -0.5);
  }
  bass(pos, root, 2.5);
  bass(pos + 3, root + 12, 1.62);
  bass(pos + 6, root, 3.35);
  bass(pos + 10, root + 7, 1.76);
  if (!breakBar) bass(pos + 13, root + 12, 2.4);
  keys(pos, notes, quiet ? 8 : 3.18, 0.103);
  keys(pos + 6, notes, 2.9, 0.095);
  keys(pos + 11, notes, 4.94, 0.082);
  if (!quiet) {
    for (const [i, n, d] of hook[bar % 8]) {
      call(pos + i, n, d, 0.104);
      call(pos + i + 3, n, d, 0.022);
      if (bar >= 12) call(pos + i, n - 12, d, 0.046);
    }
  } else {
    for (const [i, n] of hook[bar % 8]) keys(pos + i, [n + 12], 4.5, 0.092);
  }
  if (breakBar)
    for (const [i, n] of [
      [10, 183],
      [12, 159],
      [13, 159],
      [14, 120],
      [15, 89],
    ])
      surdo(pos + i, n, 0.34, 0.4 - (i - 10) * 0.16);
}

// Retornos cruzados sobre o período inteiro e saturação suave antes da codificação.
const out = new Float32Array(mix.length);
for (let i = 0; i < out.length; i++) {
  let v = mix[i];
  for (const [delay, volume] of [
    [0.039, 0.074],
    [0.063, 0.068],
    [0.128, 0.045],
    [0.375, 0.057],
  ]) {
    const j = (i - 2 * Math.round(rate * delay) + mix.length) % mix.length;
    v += mix[j ^ 1] * volume;
  }
  out[i] = 0.81 * tanh(v * 1.5);
}
const destination = fileURLToPath(new URL('../public/assets/virada.mp3', import.meta.url));
execFileSync(
  'ffmpeg',
  [
    '-v',
    'error',
    '-y',
    '-f',
    'f32le',
    '-ar',
    String(rate),
    '-ac',
    '2',
    '-i',
    'pipe:0',
    '-fflags',
    '+bitexact',
    '-flags:a',
    '+bitexact',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '128k',
    '-metadata',
    'title=Virada',
    '-metadata',
    'artist=Pró Volei',
    destination,
  ],
  { input: Buffer.from(out.buffer) },
);
