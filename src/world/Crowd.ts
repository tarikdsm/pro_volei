import * as THREE from 'three';
import type { Arena } from './Arena';
import { Xoshiro128StarStar } from '../core/random';

// Torcida 2.0 (Fase 8): matrizes de instância ESTÁTICAS + animação inteira no vertex shader
// (pulo, esticada e ola) via atributos por instância e uniforms O(1). A CPU não recompõe
// matrizes nem reenvia buffers por frame — a torcida anima a todo frame em todos os tiers.
// Duas malhas instanciadas: corpo (cor de camisa) e cabeça (cor de pele).

/** Estado de "humor" da torcida — puro e testável. */
export interface CrowdMood {
  excitement: number;
  waveTimer: number;
  waveActive: boolean;
  wavePos: number;
}

export function initialCrowdMood(): CrowdMood {
  return { excitement: 0.25, waveTimer: 0, waveActive: false, wavePos: 0 };
}

/** Avança decaimento da empolgação e ciclo da ola espontânea (mesmas regras da v2.0.0). */
export function advanceCrowdMood(mood: CrowdMood, dt: number): CrowdMood {
  const excitement = Math.max(0.12, mood.excitement - dt * 0.12);
  let { waveTimer, waveActive, wavePos } = mood;
  waveTimer += dt;
  if (!waveActive && waveTimer > 25 && excitement > 0.5) {
    waveActive = true;
    wavePos = -Math.PI;
    waveTimer = 0;
  }
  if (waveActive) {
    wavePos += dt * 1.6;
    if (wavePos > Math.PI * 1.5) waveActive = false;
  }
  return { excitement, waveTimer, waveActive, wavePos };
}

export interface CrowdSpot {
  pos: { x: number; y: number; z: number };
  angle: number;
}

/** Sorteia assentos ocupados a partir das arquibancadas. Puro com `rand` injetado. */
export function computeCrowdSpots(
  stands: readonly {
    origin: THREE.Vector3;
    right: THREE.Vector3;
    up: THREE.Vector3;
    rows: number;
    cols: number;
  }[],
  emptySeatChance: number,
  rand: () => number,
): CrowdSpot[] {
  const spots: CrowdSpot[] = [];
  const pos = new THREE.Vector3();
  for (const s of stands) {
    for (let r = 0; r < s.rows; r += 1) {
      for (let c = 0; c < s.cols; c += 1) {
        if (rand() < emptySeatChance) continue;
        const t = c / (s.cols - 1) - 0.5;
        pos
          .copy(s.origin)
          .addScaledVector(s.right, t * s.cols * 0.75)
          .add(new THREE.Vector3(s.up.x * r, s.up.y * r + 0.55, s.up.z * r));
        const x = pos.x + (rand() - 0.5) * 0.18;
        const z = pos.z + (rand() - 0.5) * 0.18;
        spots.push({ pos: { x, y: pos.y, z }, angle: Math.atan2(z, x) });
      }
    }
  }
  return spots;
}

/** Uniforms compartilhados entre os materiais do corpo e da cabeça. */
interface CrowdUniforms {
  uTime: { value: number };
  uAmp: { value: number };
  uFreq: { value: number };
  uWavePos: { value: number };
  uWaveBoost: { value: number };
}

/** Injeta a deformação da torcida (pulo + esticada + ola) num material Lambert. */
function patchCrowdMaterial(material: THREE.MeshLambertMaterial, uniforms: CrowdUniforms): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'attribute float aPhase;',
          'attribute float aAngle;',
          'attribute float aArm;',
          'uniform float uTime;',
          'uniform float uAmp;',
          'uniform float uFreq;',
          'uniform float uWavePos;',
          'uniform float uWaveBoost;',
        ].join('\n'),
      )
      .replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          '// pulo senoidal por pessoa + ola por setor (mesmas curvas do loop de CPU legado)',
          'float crowdBounce = max(0.0, sin(uTime * uFreq + aPhase)) * uAmp;',
          'float crowdDelta = abs(mod(aAngle - uWavePos + PI, PI2) - PI);',
          'crowdBounce += max(0.0, 0.5 - crowdDelta) * 1.3 * uWaveBoost;',
          'float raised = max(0.0, sin(uTime * 1.65 + aPhase)) * smoothstep(0.4, 0.96, cos(aPhase*7.0));',
          'raised = max(raised, smoothstep(0.22,0.55,crowdBounce));',
          'float sway = sin(uTime*1.9 + aPhase) * 0.035;',
          'transformed.x += aArm * sign(position.x) * (raised * 0.13 + sway);',
          'transformed.y += aArm * raised * 0.68;',
          'transformed.y *= 1.0 + crowdBounce * 0.5;',
          'transformed.y += crowdBounce;',
        ].join('\n'),
      );
  };
}

/** Menos de 150 triângulos por pessoa incluindo cabelo, pernas e braços animados. */
function buildBodyGeometry(): THREE.BufferGeometry {
  const torso = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.16, 0.04),
      new THREE.Vector2(0.149, 0.24),
      new THREE.Vector2(0.19, 0.48),
      new THREE.Vector2(0.17, 0.545),
      new THREE.Vector2(0.063, 0.592),
    ],
    6,
  ).scale(1.16, 1, 0.77);
  const parts: THREE.BufferGeometry[] = [torso];
  for (const side of [-1, 1]) {
    parts.push(
      new THREE.BoxGeometry(0.132, 0.145, 0.35).translate(side * 0.093, 0.072, 0.09),
      new THREE.CylinderGeometry(0.071, 0.049, 0.365, 5, 1, true)
        .rotateZ(side * 0.24)
        .translate(side * 0.202, 0.376, 0.031),
    );
  }
  const geometry = mergeGeos(parts);
  const { position } = geometry.attributes;
  const arms: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const arm = Math.abs(position.getX(i)) > 0.165 && y < 0.45;
    arms.push(arm ? Math.max(0, (0.55 - y) * 2.74) : 0);
    const light = y < 0.15 ? 0.08 : 0.39;
    colors.push(light * 0.64, light * 0.85, light * 1.32);
  }
  geometry.setAttribute('aArm', new THREE.Float32BufferAttribute(arms, 1));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function buildHeadGeometry(): THREE.BufferGeometry {
  const head = new THREE.SphereGeometry(0.103, 6, 4).scale(0.92, 1.2, 1).translate(0, 0.68, 0);
  const { position } = head.attributes;
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const hair = position.getY(i) > 0.71 || position.getZ(i) < -0.028;
    colors.push(...(hair ? [0.065, 0.089, 0.18] : [0.23, 0.28, 0.38]));
  }
  head.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  head.setAttribute('aArm', new THREE.Float32BufferAttribute(new Float32Array(position.count), 1));
  return head;
}

export class Crowd {
  readonly group = new THREE.Group();
  /** 0..1 empolgação atual (decai sozinha) */
  excitement = 0.25;

  private readonly bodyMesh: THREE.InstancedMesh;
  private readonly headMesh: THREE.InstancedMesh;
  private readonly count: number;
  private mood = initialCrowdMood();
  private time = 0;
  private readonly uniforms: CrowdUniforms = {
    uTime: { value: 0 },
    uAmp: { value: 0.06 },
    uFreq: { value: 2.2 },
    uWavePos: { value: 0 },
    uWaveBoost: { value: 0 },
  };

  constructor(arena: Arena, density = 1) {
    // Lotação máxima sempre; a densidade efetiva vira um prefixo via InstancedMesh.count
    // (tiers da 4E). O shuffle torna o prefixo um subconjunto uniforme.
    // Fluxo cosmético isolado da partida: a lotação não muda ao retomar um save.
    const random = new Xoshiro128StarStar(0x756f6c65);
    const draw = () => random.nextFloat();
    const spots = computeCrowdSpots(arena.standsInfo, 0.12, draw);
    for (let i = spots.length - 1; i > 0; i -= 1) {
      const j = Math.floor(draw() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    this.count = spots.length;

    const phase = new Float32Array(this.count);
    const angle = new Float32Array(this.count);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const skinPalette = [0xd6a77a, 0x8d5524, 0xc68642, 0xe0ac69, 0xf1c27d, 0x5d4037];
    // Torcida "silenciada" (§6.1): tintas dessaturadas navy/teal/coral — o fundo nunca
    // contrasta mais que a quadra nem compete com a bola em voo.
    const shirtPalette = [
      0x192d4a, 0x185478, 0x974645, 0x475477, 0x2868ae, 0x9d7431, 0x303d67, 0x8390a4,
    ];

    const bodyGeo = buildBodyGeometry();
    const headGeo = buildHeadGeometry();
    const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const headMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    patchCrowdMaterial(bodyMat, this.uniforms);
    patchCrowdMaterial(headMat, this.uniforms);
    this.bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, this.count);
    this.headMesh = new THREE.InstancedMesh(headGeo, headMat, this.count);

    for (let i = 0; i < this.count; i += 1) {
      const s = spots[i];
      phase[i] = draw() * Math.PI * 2;
      angle[i] = s.angle;
      dummy.position.set(s.pos.x, s.pos.y, s.pos.z);
      // encara o centro da quadra + jitter, constante por pessoa
      dummy.rotation.y = Math.atan2(-s.pos.x, -s.pos.z) + (draw() - 0.5) * 0.4;
      const sc = 0.9 + draw() * 0.25;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      this.bodyMesh.setMatrixAt(i, dummy.matrix);
      this.headMesh.setMatrixAt(i, dummy.matrix);
      color.setHex(shirtPalette[Math.floor(draw() * shirtPalette.length)]);
      this.bodyMesh.setColorAt(i, color);
      color.setHex(skinPalette[Math.floor(draw() * skinPalette.length)]);
      this.headMesh.setColorAt(i, color);
    }
    for (const mesh of [this.bodyMesh, this.headMesh]) {
      mesh.instanceColor!.needsUpdate = true;
      mesh.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
      mesh.geometry.setAttribute('aAngle', new THREE.InstancedBufferAttribute(angle, 1));
      mesh.count = this.visibleFor(density);
      this.group.add(mesh);
    }
  }

  private visibleFor(density: number): number {
    const clamped = Math.min(1, Math.max(0, density));
    return Math.max(1, Math.round(this.count * clamped));
  }

  /** Ajusta a densidade visível em runtime (tiers de qualidade, 4E). */
  setQuality(density: number): void {
    const visible = this.visibleFor(density);
    this.bodyMesh.count = visible;
    this.headMesh.count = visible;
  }

  /** dispara empolgação: 0.3 = toque legal, 1 = ponto/bloqueio espetacular */
  excite(amount: number): void {
    this.excitement = Math.min(1, Math.max(this.excitement, amount));
  }

  startWave(): void {
    if (!this.mood.waveActive) {
      this.mood = { ...this.mood, waveActive: true, wavePos: -Math.PI };
    }
  }

  update(dt: number): void {
    this.time += dt;
    this.mood = advanceCrowdMood({ ...this.mood, excitement: this.excitement }, dt);
    this.excitement = this.mood.excitement;
    this.uniforms.uTime.value = this.time;
    this.uniforms.uAmp.value = 0.06 + this.excitement * 0.3;
    this.uniforms.uFreq.value = 2.2 + this.excitement * 6;
    this.uniforms.uWavePos.value = this.mood.wavePos;
    this.uniforms.uWaveBoost.value = this.mood.waveActive ? 1 : 0;
  }
}

// merge simples de geometrias não-indexadas (posição + normal)
function mergeGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = geos.map((g) => g.toNonIndexed());
  let total = 0;
  for (const g of nonIndexed) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const norm = new Float32Array(total * 3);
  let off = 0;
  for (const g of nonIndexed) {
    pos.set(g.attributes.position.array as Float32Array, off * 3);
    norm.set(g.attributes.normal.array as Float32Array, off * 3);
    off += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  return out;
}
