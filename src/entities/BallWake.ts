import * as THREE from 'three';
import { BALL_RADIUS, GRAVITY, TRAIL_MAX_POINTS } from '../core/constants';
import type { TrailBuffer } from './TrailBuffer';

const SIDES = 6;
const SIN = Array.from({ length: SIDES }, (_, i) => Math.sin((i * 2 * Math.PI) / SIDES));
const COS = Array.from({ length: SIDES }, (_, i) => Math.cos((i * 2 * Math.PI) / SIDES));

/** Rastro volumétrico da bola. Posições no espaço da quadra, sem billboard nem alocações
 * por frame. A ponta segue a interpolação e a cauda desvanece com a velocidade. */
export class BallWake {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly positions = new THREE.BufferAttribute(
    new Float32Array(TRAIL_MAX_POINTS * SIDES * 3),
    3,
  );
  private readonly colors = new THREE.BufferAttribute(
    new Float32Array(TRAIL_MAX_POINTS * SIDES * 4),
    4,
  );
  private readonly direction = new THREE.Vector3();
  private readonly lateral = new THREE.Vector3();
  private readonly perpendicular = new THREE.Vector3();

  constructor() {
    const indices: number[] = [];
    for (let i = 0; i < TRAIL_MAX_POINTS - 1; i++) {
      for (let k = 0; k < SIDES; k++) {
        const a = i * SIDES + k;
        const b = i * SIDES + ((k + 1) % SIDES);
        indices.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', this.positions.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', this.colors.setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    mat.forceSinglePass = true;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  update(history: TrailBuffer, tip: THREE.Vector3, velocity: THREE.Vector3, gravity: number): void {
    const speed = velocity.length();
    const n = Math.min(history.length, Math.ceil(6 + 0.34 * speed), TRAIL_MAX_POINTS);
    this.mesh.visible = n > 1 && speed > 5.8;
    if (!this.mesh.visible) return;
    const fast = gravity < GRAVITY;
    const gain = THREE.MathUtils.clamp((speed - 5.8) / 11, 0.04, 1);
    const first = history.length - n;
    const { direction, perpendicular, lateral } = this;
    for (let row = 0; row < n; row++) {
      const p = row === n - 1 ? tip : history.at(first + row);
      const next = row >= n - 2 ? tip : history.at(first + row + 1);
      const previous = history.at(first + Math.max(0, row - 1));
      direction.subVectors(next, previous);
      if (direction.lengthSq() < 1e-8) direction.copy(velocity);
      direction.normalize();
      lateral.set(-direction.z, 0, direction.x);
      if (lateral.lengthSq() < 1e-6) lateral.set(1, 0, 0);
      lateral.normalize();
      perpendicular.crossVectors(direction, lateral);
      const t = row / (n - 1);
      const radius = BALL_RADIUS * (0.12 + 0.56 * gain) * t;
      for (let k = 0; k < SIDES; k++) {
        const a = radius * COS[k];
        const b = radius * SIN[k];
        const index = row * SIDES + k;
        this.positions.setXYZ(
          index,
          p.x + a * lateral.x + b * perpendicular.x,
          p.y + a * lateral.y + b * perpendicular.y,
          p.z + a * lateral.z + b * perpendicular.z,
        );
        this.colors.setXYZW(
          index,
          1,
          fast ? 0.46 + 0.5 * t : 0.86,
          fast ? 0.12 : 0.66,
          t * t * (0.07 + gain * 0.21),
        );
      }
    }
    this.mesh.geometry.setDrawRange(0, (n - 1) * SIDES * 6);
    this.positions.needsUpdate = true;
    this.colors.needsUpdate = true;
  }
}
