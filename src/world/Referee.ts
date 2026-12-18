import * as THREE from 'three';
import { COURT, TeamSide, POINT_TIMING } from '../core/constants';
import { RiggedCharacter } from '../entities/rig/RiggedCharacter';

/** Árbitra na plataforma, voltada para +Z. Reutiliza as mesmas proporções e articulações
 * das atletas. O gesto e o olhar avançam exclusivamente pelo relógio da partida. */
export class Referee {
  readonly group: THREE.Group;
  readonly character: RiggedCharacter;
  private readonly left: THREE.Object3D;
  private readonly right: THREE.Object3D;
  private readonly head: THREE.Object3D;
  private gestureTime = Number.POSITIVE_INFINITY;
  private gestureSide: TeamSide = TeamSide.HOME;
  private clock = 0;

  constructor() {
    const official = new RiggedCharacter(
      {
        skin: 0xbe8056,
        hair: 0x281716,
        hairstyle: 'bun',
        jersey: 0xfcc822,
        shorts: 0x121c36,
        female: true,
        number: 0,
        heightScale: 0.97,
        buildScale: 0.96,
      },
      { decalTexture: null },
    );
    this.character = official;
    this.group = official.root;
    this.group.position.set(0, 1.51, -(COURT.halfWidth + 1.55));
    this.left = this.group.getObjectByName('upperArmL')!;
    this.right = this.group.getObjectByName('upperArmR')!;
    this.head = this.group.getObjectByName('head')!;
    this.head.rotation.x = 0.18;
    this.group.getObjectByName('forearmL')!.rotation.x = -0.17;
    this.group.getObjectByName('forearmR')!.rotation.x = -0.17;
    this.update(0);
  }

  signalPoint(side: TeamSide): void {
    this.gestureTime = 0;
    this.gestureSide = side;
  }

  update(dt: number): void {
    this.gestureTime += dt;
    this.clock += dt;
    const rise = THREE.MathUtils.smoothstep(this.gestureTime, 0, 0.34);
    const fall = THREE.MathUtils.smoothstep(
      this.gestureTime,
      POINT_TIMING.celebration - 0.38,
      POINT_TIMING.celebration,
    );
    const extension = 1.42 * rise * (1 - fall);
    this.left.rotation.z = 0.14 + (this.gestureSide === TeamSide.AWAY ? extension : 0);
    this.right.rotation.z = -0.14 - (this.gestureSide === TeamSide.HOME ? extension : 0);
    this.head.rotation.y = 0.48 * Math.sin(this.clock * 1.68);
  }
}
