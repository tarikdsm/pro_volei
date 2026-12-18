import * as THREE from 'three';
import { GRAVITY, BALL_RADIUS, COURT, TRAIL_MAX_POINTS } from '../core/constants';
import { positionAt, timeToHeight, lerpAngle } from '../core/math3d';
import { contactShadow } from './contactShadow';
import { BallWake } from './BallWake';
import { TrailBuffer } from './TrailBuffer';
import type { MatchBallPort } from '../game/simulation/BallSimulationPort';
import { stepBallPhysics } from '../game/simulation/BallPhysics';

// Bola com gomos (textura canvas), rastro luminoso e sombra projetada no chão.
export class Ball implements MatchBallPort {
  group = new THREE.Group();
  mesh: THREE.Mesh;
  private shadow: THREE.Mesh;
  private readonly wake = new BallWake();
  private trailPts = new TrailBuffer(TRAIL_MAX_POINTS);

  pos = new THREE.Vector3(0, 1, 0);
  private previousPos = new THREE.Vector3(0, 1, 0);
  private presentedPos = new THREE.Vector3(0, 1, 0);
  vel = new THREE.Vector3();
  gravity = GRAVITY;
  inFlight = false;
  /** após o ponto, a bola quica no chão em vez de encerrar o rally */
  bouncy = false;
  private spin = new THREE.Vector3();
  private rotation = new THREE.Vector3();
  private previousRotation = new THREE.Vector3();

  constructor() {
    const tex = makeBallTexture();
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 36, 24),
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.39,
        emissive: 0x412307,
        emissiveIntensity: 0.31,
      }),
    );
    this.mesh.castShadow = true;
    this.group.add(this.mesh);

    const shadow = contactShadow(BALL_RADIUS * 1.9, 0.56);
    this.shadow = new THREE.Mesh(shadow.geometry, shadow.material);
    this.shadow.rotation.x = -Math.PI / 2;
    this.group.add(this.shadow);

    this.group.add(this.wake.mesh);
    this.syncVisualSnapshots();
  }

  get replayMeshes() {
    return { shadow: this.shadow, trail: this.wake.mesh };
  }

  /** lança a bola com velocidade v0 a partir de p0 */
  launch(p0: THREE.Vector3, v0: THREE.Vector3, gravity = GRAVITY): void {
    this.gravity = gravity;
    this.pos.copy(p0);
    this.vel.copy(v0);
    this.inFlight = true;
    this.bouncy = false;
    // Eixo de rotação transversal à trajetória. A cortada com topspin gira para a frente.
    this.spin.set(v0.z, 0.08 * v0.x, -v0.x).multiplyScalar(gravity < GRAVITY ? 1.9 : 0.52);
  }

  hold(p: THREE.Vector3): void {
    this.gravity = GRAVITY;
    this.inFlight = false;
    this.pos.copy(p);
    this.vel.set(0, 0, 0);
    this.trailPts.clear();
    this.syncVisualSnapshots();
  }

  step(dt: number): void {
    if (this.inFlight) {
      stepBallPhysics(this, dt);
      this.rotation.addScaledVector(this.spin, dt);
      // quicando após o ponto
    }
  }

  /** Amostra o rastro uma única vez por tick, independentemente da segmentação de eventos. */
  endFixedStep(): void {
    if (this.inFlight && this.vel.length() > 6) {
      this.trailPts.push(this.pos);
    } else if (this.trailPts.length) {
      this.trailPts.shift();
    }
  }

  beginFixedStep(): void {
    this.previousPos.copy(this.pos);
    this.previousRotation.copy(this.rotation);
  }

  /** Interpola somente meshes/sombra; `pos`, `vel` e rotação lógica permanecem intactos. */
  present(alpha: number): THREE.Vector3 {
    const t = Math.max(0, Math.min(1, alpha));
    this.presentedPos.lerpVectors(this.previousPos, this.pos, t);
    this.mesh.position.copy(this.presentedPos);
    this.mesh.rotation.set(
      lerpAngle(this.previousRotation.x, this.rotation.x, t),
      lerpAngle(this.previousRotation.y, this.rotation.y, t),
      lerpAngle(this.previousRotation.z, this.rotation.z, t),
    );

    this.shadow.position.set(this.presentedPos.x, 0.012, this.presentedPos.z);
    const inArea =
      Math.abs(this.presentedPos.x) < COURT.halfLength + COURT.freeZone &&
      Math.abs(this.presentedPos.z) < COURT.halfWidth + COURT.freeZone;
    this.shadow.visible = inArea && this.presentedPos.y > 0.05;
    const scale = Math.max(0.4, 1.6 - this.presentedPos.y * 0.12);
    this.shadow.scale.set(scale, scale, 1);
    this.wake.update(this.trailPts, this.presentedPos, this.vel, this.gravity);
    return this.presentedPos;
  }

  private syncVisualSnapshots(): void {
    this.previousPos.copy(this.pos);
    this.previousRotation.copy(this.rotation);
    this.present(1);
  }

  /** ponto e tempo previstos de queda ao nível do chão (analítico) */
  predictLanding(): { point: THREE.Vector3; time: number } {
    const t = timeToHeight(this.pos, this.vel, BALL_RADIUS, this.gravity);
    const point = new THREE.Vector3();
    if (t < 0) return { point: point.copy(this.pos).setY(0), time: 0 };
    positionAt(this.pos, this.vel, t, point, this.gravity);
    point.y = 0;
    return { point, time: t };
  }

  /** tempo até descer à altura h (para agendar contatos) */
  timeToDescend(h: number): number {
    return timeToHeight(this.pos, this.vel, h, this.gravity);
  }

  posAt(t: number, out: THREE.Vector3): THREE.Vector3 {
    return positionAt(this.pos, this.vel, t, out, this.gravity);
  }
}

/** Gomos curvos em espiral. A textura atravessa a costura da esfera sem emenda vertical. */
function makeBallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const w = (canvas.width = 512);
  const h = (canvas.height = 256);
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#ffde20';
  c.fillRect(0, 0, w, h);
  const stripe = w / 9;
  const colors = ['#ffe31f', '#ffc80e', '#0e42bf'];
  const edge = (u: number, t: number) =>
    u * stripe + 62 * Math.cos(t * Math.PI) + 17 * Math.sin(t * 2 * Math.PI);
  for (let i = -3; i < 13; i++) {
    c.beginPath();
    c.moveTo(edge(i, 0), 0);
    for (let y = 0; y <= h; y += 4) c.lineTo(edge(i, y / h), y);
    for (let y = h; y >= 0; y -= 4) c.lineTo(edge(i + 1, y / h), y);
    c.closePath();
    c.fillStyle = colors[(i + 9) % 3];
    c.fill();
    c.strokeStyle = '#0e276490';
    c.lineWidth = 2.4;
    c.stroke();
  }
  c.fillStyle = '#ffffff40';
  for (let y = 2; y < h; y += 5) for (let x = 2; x < w; x += 5) c.fillRect(x, y, 1.5, 1.5);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}
