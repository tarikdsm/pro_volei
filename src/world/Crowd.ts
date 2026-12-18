import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Arena } from './Arena';
import { Xoshiro128StarStar } from '../core/random';

// Torcida 2.0 (Fase 8): matrizes de instância ESTÁTICAS + animação inteira no vertex shader
// (pulo, esticada e ola) via atributos por instância e uniforms O(1). A CPU não recompõe
// matrizes nem reenvia buffers por frame — a torcida anima a todo frame em todos os tiers.
// Duas malhas instanciadas: roupa e pele.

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
  uBeat: { value: number };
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
          'uniform float uBeat;',
          'uniform float uWavePos;',
          'uniform float uWaveBoost;',
        ].join('\n'),
      )
      .replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          'float bounce = max(0.0, sin(uBeat + aPhase)) * uAmp;',
          'float arc = abs(mod(aAngle - uWavePos + PI, PI2) - PI);',
          'bounce += max(0.0, 0.5 - arc) * 0.93 * uWaveBoost;',
          'float sway = sin(uTime*1.9 + aPhase)*0.022;',
          'if (aArm != 0.) {',
          '  float side = sign(aArm);',
          '  float raised = max(smoothstep(.085,.202,bounce), smoothstep(.55,1.,sin(uTime*1.35+aPhase))*smoothstep(.37,.87,cos(aPhase*9.)));',
          '  float clap = (.5+.5*sin(uTime*11.0+aPhase))*smoothstep(-.3,.6,cos(4.*aPhase+uTime));',
          '  vec3 pivot = vec3(side*.17,.494,.058);',
          '  vec3 axis=normalize(mix(vec3(side*.19,-.94,.39),vec3(side*.29,.92,.22),raised));',
          '  if(abs(aArm)>1.5){',
          '    pivot+=axis*.24;',
          '    axis=normalize(mix(vec3(-side*(.31+.58*clap),.18+.37*clap,.9-.54*clap),vec3(side*(.12+sway*14.),1.,.05),raised));',
          '  }',
          '  vec3 front = normalize(cross(axis,vec3(1.,0.,0.)));',
          '  transformed = pivot - position.y*axis + position.z*front + position.x*cross(front,axis);',
          '}',
          'transformed.x += sway * max(0.,transformed.y);',
          'transformed.y += bounce * smoothstep(-.31,.1,transformed.y);',
        ].join('\n'),
      );
  };
}

/** Geometria compartilhada por todo o setor. A pessoa sentada tem no total 180 triângulos.
 * aArm distingue braço (±1) e antebraço (±2). O sinal indica o lado da articulação. */
function buildCrowdMeshes(): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const shirt: THREE.BufferGeometry[] = [];
  const skin: THREE.BufferGeometry[] = [];
  function add(
    batch: THREE.BufferGeometry[],
    geometry: THREE.BufferGeometry,
    arm: number,
    shade: (y: number, z: number) => number,
  ) {
    const geo = geometry.index ? geometry.toNonIndexed() : geometry;
    const { position } = geo.attributes;
    const colors: number[] = [];
    for (let i = 0; i < position.count; i++) {
      const light = shade(position.getY(i), position.getZ(i));
      colors.push(light * 0.68, light * 0.91, light * 1.26);
    }
    geo.setAttribute(
      'aArm',
      new THREE.Float32BufferAttribute(new Float32Array(position.count).fill(arm), 1),
    );
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    batch.push(geo);
  }
  const torso = new THREE.LatheGeometry(
    [
      [0.155, 0.01],
      [0.156, 0.22],
      [0.198, 0.45],
      [0.158, 0.529],
      [0.064, 0.574],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    6,
  )
    .scale(1.15, 1, 0.8)
    .rotateX(0.1);
  add(shirt, torso, 0, (y) => (y < 0.16 ? 0.12 : y > 0.512 ? 0.68 : 0.43));
  add(
    skin,
    new THREE.SphereGeometry(0.105, 6, 4).scale(0.94, 1.22, 1).translate(0, 0.669, 0.062),
    0,
    (y, z) => (y > 0.717 || z < 0.039 ? 0.036 : y < 0.62 ? 0.16 : 0.35),
  );
  for (const side of [-1, 1]) {
    const legX = side * 0.091;
    add(
      shirt,
      new THREE.CylinderGeometry(0.078, 0.087, 0.31, 4, 1, true)
        .rotateX(Math.PI / 2)
        .translate(legX, 0.057, 0.105),
      0,
      () => 0.12,
    );
    add(
      shirt,
      new THREE.CylinderGeometry(0.08, 0.049, 0.387, 4, 1, true)
        .rotateX(-0.12)
        .translate(legX, -0.128, 0.222),
      0,
      () => 0.063,
    );
    add(
      shirt,
      new THREE.OctahedronGeometry(0.085).scale(0.94, 0.71, 1.48).translate(legX, -0.348, 0.295),
      0,
      () => 0.14,
    );
    add(
      shirt,
      new THREE.CylinderGeometry(0.084, 0.05, 0.258, 4, 1, true).translate(0, -0.106, 0),
      side,
      (y) => (y < -0.21 ? 0.71 : 0.46),
    );
    add(
      skin,
      new THREE.CylinderGeometry(0.054, 0.036, 0.23, 4, 1, true).translate(0, -0.104, 0),
      2 * side,
      () => 0.265,
    );
    add(skin, new THREE.OctahedronGeometry(0.066).translate(0, -0.242, 0), 2 * side, () => 0.41);
  }
  return [mergeGeometries(shirt), mergeGeometries(skin)];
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
    uBeat: { value: 0 },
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
      0x213555, 0x2e669d, 0x865053, 0x49608e, 0x356db5, 0xaf8840, 0x364e8a, 0x8293a5, 0x1f468b,
      0x172c57,
    ];

    const [bodyGeo, headGeo] = buildCrowdMeshes();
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
    this.uniforms.uAmp.value = 0.015 + this.excitement * 0.24;
    // Integrar a frequência mantém o ritmo contínuo durante as mudanças de empolgação.
    this.uniforms.uBeat.value += dt * (2.2 + this.excitement * 6);
    this.uniforms.uWavePos.value = this.mood.wavePos;
    this.uniforms.uWaveBoost.value = this.mood.waveActive ? 1 : 0;
  }
}
