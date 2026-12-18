// Poses paramétricas da atleta, no referencial das juntas do rig.
// Diferença deliberada: o balanço do idle usa um relógio acumulado por dt (determinístico),
// não performance.now() — apresentação avança somente pelo dt recebido (pausa/slow-mo corretos).
import type { CharAction } from '../PlayerCharacter';
import type { LocomotionState } from './locomotion';

/** Convenção: valor positivo = membro à frente/para cima (+z do modelo). */
export interface AthletePose {
  torsoPitch: number;
  torsoYaw: number;
  headPitch: number;
  lShX: number;
  rShX: number;
  lShZ: number;
  rShZ: number;
  lElX: number;
  rElX: number;
  lHipX: number;
  rHipX: number;
  lKneeX: number;
  rKneeX: number;
  hips: number;
  knees: number;
  /** Balanço lateral das coxas (rad) — passada lateral da locomoção direcional. */
  lHipZ: number;
  rHipZ: number;
  /** Inclinação lateral do tronco (rad) na corrida lateral. */
  spineRoll: number;
  /** Salto extra da comemoração aplicado ao body (soma ao jumpY). */
  bounceY: number;
}

function defaultPose(): AthletePose {
  return {
    torsoPitch: 0.1,
    torsoYaw: 0,
    headPitch: 0,
    lShX: 0.3,
    rShX: 0.3,
    lShZ: -0.12,
    rShZ: 0.12,
    lElX: -0.35,
    rElX: -0.35,
    lHipX: 0,
    rHipX: 0,
    lKneeX: 0,
    rKneeX: 0,
    hips: 0.12,
    knees: -0.2,
    lHipZ: 0,
    rHipZ: 0,
    spineRoll: 0,
    bounceY: 0,
  };
}

/**
 * Pose de locomoção direcional (substitui o par idle/run binário quando nenhuma ação de
 * gameplay está ativa): passada orientada por strideYaw, ajuste curto e freada.
 */
export function locomotionPose(state: LocomotionState, runPhase: number): AthletePose {
  const p = defaultPose();
  if (state.mode === 'idle') return poseFor('idle', 0, runPhase, runPhase, 0);
  if (state.mode === 'brake') {
    p.torsoPitch = -0.18;
    p.hips = 0.5;
    p.knees = -0.9;
    p.lShX = 0.9;
    p.rShX = 0.9;
    p.lElX = -0.4;
    p.rElX = -0.4;
    return p;
  }
  const amplitude = state.mode === 'adjust' ? 0.35 : 1;
  const s = Math.sin(runPhase);
  const c = Math.cos(runPhase);
  const along = Math.cos(state.strideYaw); // componente frontal da passada
  const side = Math.sin(state.strideYaw); // componente lateral (esquerda positiva)
  p.torsoPitch = (0.1 + 0.2 * Math.abs(along)) * amplitude + state.lean * along;
  p.spineRoll = -state.lean * side;
  p.lHipX = s * 0.7 * amplitude * along;
  p.rHipX = -s * 0.7 * amplitude * along;
  p.lHipZ = s * 0.55 * amplitude * side;
  p.rHipZ = -s * 0.55 * amplitude * side;
  p.lKneeX = -0.4 - Math.max(0, c) * 0.7 * amplitude;
  p.rKneeX = -0.4 - Math.max(0, -c) * 0.7 * amplitude;
  p.lShX = -s * 0.8 * amplitude * along + 0.2;
  p.rShX = s * 0.8 * amplitude * along + 0.2;
  p.lElX = -0.7;
  p.rElX = -0.7;
  return p;
}

function ease01(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - x, 3);
}

/** Normaliza t no intervalo [start, end] com clamp em [0, 1]. */
export function phase(t: number, start: number, end: number): number {
  return Math.min(1, Math.max(0, (t - start) / (end - start)));
}

/** Ease com overshoot contido (snap de jogada): passa do alvo e acomoda. */
export function easeOutBack(t: number, s = 1.4): number {
  const x = Math.min(1, Math.max(0, t));
  const c = s + 1;
  return 1 + c * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
}

/**
 * Pose-alvo da ação no instante `t` (s desde o setAction). `idleClock` é o relógio acumulado do
 * personagem e `phaseSeed` dessincroniza atletas de forma determinística (ex.: número da camisa).
 */
export function poseFor(
  action: CharAction,
  t: number,
  runPhase: number,
  idleClock: number,
  phaseSeed: number,
  contactIn = Number.POSITIVE_INFINITY,
): AthletePose {
  const p = defaultPose();
  switch (action) {
    case 'idle': {
      const bob = Math.sin(idleClock * 2.2 + phaseSeed) * 0.04;
      p.torsoPitch = 0.27;
      p.hips = 0.32;
      p.knees = -0.55;
      p.headPitch = -0.22;
      p.lShZ = 0.075;
      p.rShZ = -0.075;
      p.lShX = 0.48 + bob;
      p.rShX = 0.48 - bob;
      p.lElX = -0.92;
      p.rElX = -0.92;
      break;
    }
    case 'run': {
      const s = Math.sin(runPhase);
      const c = Math.cos(runPhase);
      p.torsoPitch = 0.3;
      p.lHipX = s * 0.7;
      p.rHipX = -s * 0.7;
      p.lKneeX = -0.4 - Math.max(0, c) * 0.7;
      p.rKneeX = -0.4 - Math.max(0, -c) * 0.7;
      p.lShX = -s * 0.8 + 0.2;
      p.rShX = s * 0.8 + 0.2;
      p.lElX = -0.7;
      p.rElX = -0.7;
      break;
    }
    case 'bump': {
      // manchete: dip curto (anticipação) e extensão com leve overshoot
      const dip = ease01(phase(t, 0, 0.07) * 3);
      const ext = easeOutBack(phase(t, 0.05, 0.24), 1.2);
      p.torsoPitch = 0.12 * dip + 0.4 * ext;
      p.hips = 0.5 + 0.12 * dip - 0.06 * ext;
      p.knees = -0.8 - 0.2 * dip + 0.1 * ext;
      p.lShX = 0.3 * dip + 0.78 * ext;
      p.rShX = 0.3 * dip + 0.78 * ext;
      p.lShZ = -0.25 * ext;
      p.rShZ = 0.25 * ext;
      p.lElX = 0;
      p.rElX = 0;
      break;
    }
    case 'set': {
      // toque: mãos sobem acima da testa e os cotovelos "estalam" no release
      const rise = easeOutBack(phase(t, 0, 0.18), 1.1);
      const flick = ease01(phase(t, 0.2, 0.38) * 2);
      p.torsoPitch = -0.08 * rise;
      p.hips = 0.25 + 0.08 * (1 - rise);
      p.knees = -0.4 - 0.15 * (1 - rise);
      p.lShX = 2.6 * rise;
      p.rShX = 2.6 * rise;
      p.lShZ = -0.4 * rise;
      p.rShZ = 0.4 * rise;
      p.lElX = -0.85 * rise + 0.35 * flick;
      p.rElX = -0.85 * rise + 0.35 * flick;
      break;
    }
    case 'spikeWindup': {
      // Primeiro o cotovelo sobe e o tronco abre. A palma já vem à frente ANTES do contato.
      const k = ease01(t * 6);
      const swing = phase(0.154 - contactIn, 0, 0.14);
      const release = swing * swing * (3 - 2 * swing);
      p.torsoPitch = -0.23 + 0.35 * release;
      p.torsoYaw = -0.62 * k + 0.82 * release;
      p.spineRoll = 0.085 * k - 0.17 * release;
      p.rShX = 2.46 * k + 0.28 * release;
      p.rShZ = -1.05 * k + 1.23 * release;
      p.rElX = -1.82 * k + 1.79 * release;
      p.lShX = 2.56 * k - 1.74 * release;
      p.lShZ = 0.21;
      p.lElX = -0.19 - 0.48 * release;
      p.lHipX = 0.16 + 0.32 * release;
      p.rHipX = -0.12 + 0.24 * release;
      p.lKneeX = -0.82;
      p.rKneeX = -1.14;
      break;
    }
    case 'spikeHit': {
      const whip = easeOutBack(phase(t, 0, 0.23), 1.15);
      p.torsoPitch = 0.12 + 0.35 * whip;
      p.torsoYaw = 0.2 + 0.33 * whip;
      p.spineRoll = -0.085;
      p.rShX = 2.74 - 1.79 * whip;
      p.rShZ = 0.18 + 0.33 * whip;
      p.rElX = -0.03 - 0.29 * whip;
      p.lShX = 0.8 - 0.57 * whip;
      p.lElX = -0.68;
      p.lKneeX = -0.85 + 0.4 * whip;
      p.rKneeX = -1.06 + 0.42 * whip;
      break;
    }
    case 'block': {
      // braços disparam retos para cima com leve overshoot e pressão à frente
      const rise = easeOutBack(phase(t, 0, 0.102), 0.65);
      p.torsoPitch = 0.02 + 0.17 * rise;
      // Cotovelos junto ao corpo, antebraços verticais. Pressiona a rede só acima da fita.
      p.lShX = p.rShX = 0.62 + 2.215 * rise;
      p.lShZ = 0.145;
      p.rShZ = -0.145;
      p.lElX = p.rElX = -Math.min(2.42, 3.26 - p.lShX) * (1 - phase(t, 0.072, 0.122));
      break;
    }
    case 'serveReady': {
      p.torsoPitch = 0.056;
      p.torsoYaw = -0.15;
      p.headPitch = -0.1;
      p.lShX = 0.66;
      p.lShZ = 0.34;
      p.lElX = -0.97;
      p.rShX = -0.25;
      p.rShZ = -0.18;
      p.rElX = -0.36;
      break;
    }
    case 'serveToss': {
      // lançamento com carga nas pernas (anticipação do saque por cima)
      const k = ease01(t * 4);
      const load = ease01(phase(t, 0, 0.2) * 2);
      p.torsoPitch = -0.1;
      p.hips = 0.12 + 0.18 * load;
      p.knees = -0.2 - 0.3 * load;
      p.lShX = 2.6 * k; // braço esquerdo lança a bola
      p.lElX = -0.2;
      p.rShX = 2.4 * k; // direito armado atrás
      p.rShZ = -0.83 * k;
      p.rElX = -1.65 * k;
      break;
    }
    case 'serveHit': {
      const k = ease01(t * 9);
      p.torsoPitch = 0.3 * k;
      p.rShX = 2.91 - 1.75 * phase(t, 0.086, 0.31);
      p.rShZ = 0.01;
      p.rElX = -0.1;
      p.lShX = 0.9 - 0.5 * k;
      break;
    }
    case 'serveUnderhand': {
      // saque por baixo: corpo curvado, braço direito pêndulo de trás para frente,
      // mão esquerda apresenta a bola à frente
      const wind = ease01(phase(t, 0, 0.3) * 1.5);
      const swing = easeOutBack(phase(t, 0.3, 0.48), 1.2);
      p.torsoPitch = 0.35 - 0.18 * swing;
      p.hips = 0.35;
      p.knees = -0.5 + 0.15 * swing;
      p.rShX = -0.9 * wind + 2.5 * swing; // termina ~1.6 (pêndulo completo)
      p.rElX = -0.1;
      p.lShX = 0.9 - 0.5 * swing; // apresenta a bola e recolhe
      p.lElX = -0.6;
      break;
    }
    case 'land': {
      // aterrissagem: agachamento curto de absorção com braços à frente para equilíbrio
      const k = ease01(t * 8);
      const recover = ease01(phase(t, 0.14, 0.3));
      p.torsoPitch = 0.4 * k * (1 - 0.5 * recover);
      p.hips = 0.12 + 0.5 * k * (1 - recover * 0.6);
      p.knees = -0.2 - 0.95 * k * (1 - recover * 0.6);
      p.lShX = 0.55 * k;
      p.rShX = 0.55 * k;
      p.lElX = -0.3;
      p.rElX = -0.3;
      break;
    }
    case 'dive': {
      // peixinho
      const k = ease01(t * 7);
      p.torsoPitch = 1.25 * k;
      p.lShX = 1.6 * k;
      p.rShX = 1.6 * k;
      p.lElX = 0;
      p.rElX = 0;
      p.lHipX = -0.6 * k;
      p.rHipX = -0.6 * k;
      p.lKneeX = -0.3;
      p.rKneeX = -0.3;
      break;
    }
    case 'celebrate': {
      // Uma impulsão curta, seguida de uma aterrissagem. O número da camisa
      // varia o instante e o gesto sem consumir a aleatoriedade da partida.
      const style = Math.round(phaseSeed / 0.7) % 3;
      const s = t - (0.08 + 0.065 * Math.sin(phaseSeed * 2));
      const lift = ease01(phase(s, 0, 0.38));
      const pull = ease01(phase(s, 0.43, 0.73));
      const settle = ease01(phase(s, 1.1, 1.58));
      const flight = phase(s, 0.13, 0.51);
      const hop = 4 * flight * (1 - flight);
      const load = Math.max(0, 1 - Math.abs(s - 0.08) / 0.14);
      const land = Math.max(0, 1 - Math.abs(s - 0.56) / 0.14);
      p.bounceY = (style === 1 ? 0.04 : 0.17) * hop;
      p.torsoPitch = 0.23 * (load + land) - 0.095 * lift + 0.17 * pull;
      p.torsoYaw = Math.sin(phaseSeed) * (lift - 0.8 * pull) * 0.35;
      p.headPitch = -0.15 * lift + 0.16 * pull;
      p.hips = 0.12 + 0.24 * (load + land);
      p.knees = -0.16 - 0.51 * (load + land) - 0.25 * hop;
      p.lHipZ = 0.095;
      p.rHipZ = -0.095;
      // Duas mãos ao alto, braços abertos ou punho direito puxado ao peito.
      const raise = lift * (1 - 0.86 * settle);
      const pump = pull * (1 - settle);
      p.lShX =
        0.28 +
        (style === 0 ? 2.42 : style === 1 ? 1.83 : 0.55) * raise -
        (style === 0 ? 1.06 : 0.24) * pump;
      p.rShX = 0.28 + (style === 1 ? 1.52 : 2.48) * raise - (style === 1 ? 0.28 : 1.34) * pump;
      p.lShZ = (style === 1 ? 0.78 : 0.44) * raise;
      p.rShZ = -p.lShZ;
      p.lElX = -0.26 - 0.69 * pump - (style === 1 ? 0.41 * raise : 0);
      p.rElX = -0.25 - (style === 2 ? 1.48 : 0.65) * pump - (style === 1 ? 0.58 * raise : 0);
      break;
    }
    case 'dejected': {
      const k = ease01(t * 2.5 - 0.24 * Math.cos(phaseSeed)) * (1 - 0.72 * phase(t, 0.88, 1.46));
      p.torsoPitch = (0.31 + 0.21 * Math.cos(phaseSeed * 3)) * k;
      p.torsoYaw = 0.27 * Math.sin(phaseSeed) * k;
      p.headPitch = 0.32 * k;
      p.lShZ = 0.14;
      p.rShZ = -0.14;
      p.lShX = 0.15;
      p.rShX = 0.15;
      p.lElX = -0.1;
      p.rElX = -0.1;
      p.hips = 0.25;
      p.knees = -0.35;
      break;
    }
  }
  return p;
}
