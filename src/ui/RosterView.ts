import * as THREE from 'three';
import { COLORS } from '../core/constants';
import { RiggedCharacter } from '../entities/rig/RiggedCharacter';
import { applyAthleteDetail } from '../entities/rig/detail/AthleteDetail';
import { AWAY_ROSTER, HOME_ROSTER } from '../entities/rig/roster';
import { cosmeticById } from '../meta/cosmetics/CosmeticCatalog';
import { drawBackdrop } from './RosterBackdrop';
import './roster.css';

const ATHLETES = [...HOME_ROSTER, ...AWAY_ROSTER];
const FRONT = 0.24;
const TAU = 2 * Math.PI;

/** Provador isolado. Reutiliza o WebGL e os modelos da partida, sem alterar as
 * poses, a progressão ou o replay das atletas que estão em quadra. */
export class RosterView {
  private readonly background = new THREE.CanvasTexture(document.createElement('canvas'));
  private backdropDirty = true;
  private readonly scene = new THREE.Scene();
  private readonly lens = new THREE.PerspectiveCamera(26, 1, 0.05, 20);
  private readonly stage: HTMLElement;
  private readonly target = new THREE.Vector3();
  private readonly front = new THREE.Vector3();
  private readonly currentKit;
  private player!: RiggedCharacter;
  private index = 0;
  private yaw = FRONT;
  private facing = FRONT;
  private zoom = 0;
  private cheer = 0;
  private closeUp = false;
  private celebrating = false;
  private pointer: number | null = null;
  private lastX = 0;
  private dirty = true;
  private w = 0;
  private h = 0;
  private environment: THREE.Texture | null = null;

  constructor(menu: HTMLElement, kit: string, back: () => void) {
    const chosen = cosmeticById(kit);
    this.currentKit =
      chosen?.category === 'uniform'
        ? chosen.presentation
        : { jersey: COLORS.homeJersey, shorts: COLORS.homeShorts };
    this.scene.environmentIntensity = 0.29;
    this.scene.background = this.background;
    this.scene.add(new THREE.HemisphereLight(0xd0edff, 0x946144, 1.1));
    const light = (color: number, intensity: number, x: number, y: number, z: number) => {
      const key = new THREE.DirectionalLight(color, intensity);
      key.position.set(x, y, z);
      this.scene.add(key);
    };
    light(0xffecd8, 1.95, 5, 6, 6);
    light(0x9addff, 0.69, -3, 1, 3);
    light(0x2cb3ff, 2.7, -3, 3, -4);
    light(0xffc968, 1.34, 3, 2, -4);

    menu.innerHTML = `<div class="roster-view">
   <div class="roster-field" aria-hidden="true"></div>
   <header><span>PRÓ <b>VOLEI</b></span><span>ELENCO 3D</span></header>
   <div class="roster-info" aria-live="polite" aria-atomic="true">
    <div class="roster-team"></div>
    <h1></h1>
    <div class="roster-count"></div>
   </div>
   <div class="roster-cycle">
    <button id="roster-prev" aria-label="Atleta anterior">‹</button>
    <button id="roster-next" aria-label="Próxima atleta">›</button>
   </div>
   <div class="roster-tools">
    <button id="roster-zoom">ROSTO</button>
    <button id="roster-turn">GIRAR</button>
    <button id="roster-pose">COMEMORAR</button>
    <button id="roster-back">VOLTAR</button>
   </div>
   <span class="roster-hint">Arraste para girar</span>
  </div>`;
    this.stage = menu.querySelector('.roster-view')!;
    const button = (id: string) => this.stage.querySelector<HTMLButtonElement>('#roster-' + id)!;
    button('back').onclick = back;
    button('prev').onclick = () => this.select(this.index - 1);
    button('next').onclick = () => this.select(this.index + 1);
    button('turn').onclick = () => {
      this.facing += Math.PI / 2;
      this.dirty = true;
    };
    button('zoom').onclick = () => {
      this.closeUp = !this.closeUp;
      this.backdropDirty = true;
      button('zoom').textContent = this.closeUp ? 'CORPO' : 'ROSTO';
      this.dirty = true;
    };
    button('pose').onclick = () => {
      this.celebrating = !this.celebrating;
      button('pose').textContent = this.celebrating ? 'BASE' : 'COMEMORAR';
      this.player.setAction(this.celebrating ? 'celebrate' : 'idle');
      this.dirty = true;
    };
    const field = this.stage.querySelector<HTMLElement>('.roster-field')!;
    field.onpointerdown = (event) => {
      if (this.pointer !== null || event.button !== 0) return;
      this.pointer = event.pointerId;
      this.lastX = event.clientX;
      field.setPointerCapture(event.pointerId);
    };
    field.onpointermove = (event) => {
      if (this.pointer !== event.pointerId) return;
      this.yaw = this.facing =
        this.yaw +
        ((event.clientX - this.lastX) * TAU) / Math.max(250, this.stage.clientWidth * 0.73);
      this.lastX = event.clientX;
      this.dirty = true;
    };
    field.onlostpointercapture = () => {
      this.pointer = null;
    };
    this.select(0);
    button('next').focus({ preventScroll: true });
  }

  private select(index: number): void {
    if (this.player) this.release();
    this.backdropDirty = true;
    this.index = (index + ATHLETES.length) % ATHLETES.length;
    const entry = ATHLETES[this.index];
    const home = this.index < HOME_ROSTER.length;
    const palette = home
      ? this.currentKit
      : { jersey: COLORS.awayJersey, shorts: COLORS.awayShorts };
    this.player = new RiggedCharacter({ ...entry, ...palette });
    applyAthleteDetail(this.player, 2);
    this.player.setAction(this.celebrating ? 'celebrate' : 'idle');
    for (let i = 0; i < 25; i++) this.player.update(1 / 60);
    this.player.root.rotation.y = this.yaw;
    this.scene.add(this.player.root);
    this.stage.dataset.team = home ? 'home' : 'away';
    this.stage.querySelector('.roster-team')!.textContent =
      (home ? 'SUA EQUIPE' : 'ADVERSÁRIAS') + '  /  Nº ' + entry.number;
    this.stage.querySelector('h1')!.textContent = entry.name!;
    this.stage.querySelector('.roster-count')!.textContent =
      String(this.index + 1).padStart(2, '0') + '  /  ' + ATHLETES.length;
    this.dirty = true;
  }

  render(
    renderer: THREE.WebGLRenderer,
    env: THREE.Texture | null,
    dt: number,
    reduced: boolean,
  ): void {
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight;
    if (w < 1 || h < 1) return;
    if (reduced && !this.dirty && this.w === w && this.h === h && this.environment === env) return;
    if (this.backdropDirty || w !== this.w || h !== this.h) {
      drawBackdrop(this.background, w, h, ATHLETES[this.index].number, this.closeUp);
      this.backdropDirty = false;
    }
    this.w = w;
    this.h = h;
    this.environment = env;
    this.scene.environment = env;
    if (reduced) {
      for (let i = 0; i < 30; i++) this.player.update(1 / 60);
    } else this.player.update(Math.min(0.034, dt));
    const easing = reduced ? 1 : 1 - Math.exp(-12 * dt);
    this.cheer += ((this.celebrating ? 1 : 0) - this.cheer) * easing;
    this.zoom += ((this.closeUp ? 1 : 0) - this.zoom) * easing;
    this.yaw += (this.facing - this.yaw) * easing;
    this.player.root.rotation.y = this.yaw;
    this.player.root.updateMatrixWorld(true);
    this.player.root.getObjectByName('head')!.getWorldPosition(this.front);
    this.front.y -= 0.058;
    this.target.set(0, 0.919 + this.cheer * 0.204, 0).lerp(this.front, this.zoom);
    const tall = w / h < 0.97;
    const span =
      THREE.MathUtils.lerp(2.49 + this.cheer * 0.55, 0.68, this.zoom) * (tall ? 1.24 : 1);
    const depth = span / (2 * Math.tan(THREE.MathUtils.degToRad(this.lens.fov / 2)));
    this.lens.aspect = w / h;
    this.lens.updateProjectionMatrix();
    this.lens.position.copy(this.target);
    this.lens.position.z += depth;
    this.lens.position.y += 0.07 * depth;
    this.lens.lookAt(this.target);
    this.lens.projectionMatrix.elements[8] = tall ? 0 : -0.313;
    this.lens.projectionMatrix.elements[9] = tall ? 0.042 : -0.055;
    this.lens.projectionMatrixInverse.copy(this.lens.projectionMatrix).invert();
    renderer.render(this.scene, this.lens);
    this.dirty = false;
  }

  private release(): void {
    this.scene.remove(this.player.root);
    this.player.meshes.get('skin')!.skeleton.dispose();
    for (const { geometry, material } of this.player.meshes.values()) {
      geometry.dispose();
      material.dispose();
    }
  }
  dispose(): void {
    this.release();
    this.scene.environment = null;
    this.scene.clear();
    this.background.dispose();
  }
}
