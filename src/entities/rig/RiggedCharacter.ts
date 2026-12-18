// Atleta com esqueleto real (Fase 4A): SkinnedMesh procedural + poses paramétricas em espaço de
// osso. Implementa o contrato CharVisual e substitui o humanoide de caixas via CharFactory —
// nada em game/ muda. Construtível em Node com decal desligado (decalTexture: null).
import * as THREE from 'three';
import {
  makeJerseyTexture,
  type CharFactory,
  type CharAction,
  type CharLook,
  type CharVisual,
} from '../PlayerCharacter';
import {
  buildAthleteBodyParts,
  type BodyRegion,
  type AthleteBodyOptions,
} from './AthleteBodyGeometry';
import { buildAthleteSkeleton, type AthleteSkeletonRig } from './AthleteSkeleton';
import { poseFor, locomotionPose } from './athletePoses';
import { classifyLocomotion } from './locomotion';
import { PoseInterpolation } from './PoseInterpolation';
import { makeFinish } from './AthleteMaterial';
import { makeShirt } from './UniformMaterial';
import { solveTwoBoneIK } from './TwoBoneIK';

/** Ações de gameplay que travam braços/pernas (IK de contato não deve competir com elas). */
const ARM_LOCK_ACTIONS: ReadonlySet<CharAction> = new Set([
  'spikeWindup',
  'spikeHit',
  'serveReady',
  'serveToss',
  'serveHit',
  'block',
  'celebrate',
  'dejected',
]);

const ARM_L1 = 0.285; // ombro→cotovelo
const ARM_L2 = 0.255; // cotovelo→punho
const LEG_L1 = 0.42; // quadril→joelho
const LEG_L2 = 0.44; // joelho→tornozelo
const PLANT_REPLANT_DISTANCE = 0.25; // root além disso força um passo curto (replante)
const AIM_HOLD_SECONDS = 0.3; // follow-through após o instante do contato
const HEAD_YAW_MAX = 1.0; // rad — além disso a atleta não "quebra o pescoço"
const HEAD_PITCH_MIN = -0.55; // olhar para cima
const HEAD_PITCH_MAX = 0.6; // olhar para baixo
const HAIR_STIFFNESS = 60; // mola do pêndulo do cabelo (rad/s² por rad)
const HAIR_DAMPING = 10; // amortecimento (1/s)
const HAIR_SWING_MAX = 0.7; // rad

export interface RiggedCharacterOptions {
  /**
   * Fábrica do decal de número/nome por face. Default: canvas do browser (makeJerseyTexture);
   * null = sem decal (necessário em Node/testes, onde não há DOM).
   */
  readonly decalTexture?: ((look: CharLook, face: 'front' | 'back') => THREE.Texture) | null;
}

const DEFAULT_DECAL = (look: CharLook, face: 'front' | 'back'): THREE.Texture =>
  face === 'front'
    ? makeJerseyTexture(look.number)
    : makeJerseyTexture(look.number, look.name ?? undefined);

export class RiggedCharacter implements CharVisual {
  readonly root = new THREE.Group();
  moveSpeed = 0;
  jumpY = 0;
  guard = false;

  readonly meshes = new Map<
    BodyRegion,
    THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  >();
  readonly form: AthleteBodyOptions;
  get boneIndex() {
    return this.rig.boneIndex;
  }
  private readonly body = new THREE.Group();
  private readonly rig: AthleteSkeletonRig;
  private readonly poses: PoseInterpolation;
  private action: CharAction = 'idle';
  private actionTime = 0;
  private runPhase = 0;
  private idleClock = 0;
  private celebrationY = 0;
  private readonly phaseSeed: number;
  private cheerTurn = 0;
  private expression?: number[];

  // Locomoção direcional (Fase 4B); sem setPlanarMotion cai no legado moveSpeed-para-frente.
  private planarForward = 0;
  private planarLateral = 0;
  private planarBraking = false;
  private planarFed = false;

  // Pêndulo do cabelo (hairTail): estado de mola amortecida, determinístico por dt.
  private hairAngleX = 0;
  private hairAngleZ = 0;
  private hairVelX = 0;
  private hairVelZ = 0;
  private prevJumpY = 0;

  // Alvo de contato (referencial do root); expira sozinho.
  private readonly aim = new THREE.Vector3();
  private aimTimeLeft = Number.NEGATIVE_INFINITY;

  // Alvo do olhar (referencial do root); null = cabeça neutra.
  private readonly look = new THREE.Vector3();
  private lookActive = false;

  // Foot planting: âncoras de mundo dos tornozelos e do root no instante do plante.
  private readonly plantedL = new THREE.Vector3();
  private readonly plantedR = new THREE.Vector3();
  private readonly plantAnchor = new THREE.Vector3();
  private planted = false;

  // Temporários reutilizados (zero alocação por frame).
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpC = new THREE.Vector3();
  private readonly tmpQ = new THREE.Quaternion();

  private readonly heightScale: number;
  private readonly jerseyMaterial: THREE.MeshStandardMaterial;
  private readonly shortsMaterial: THREE.MeshStandardMaterial;

  constructor(look: CharLook, options: RiggedCharacterOptions = {}) {
    this.heightScale = 1.1 * (look.heightScale ?? 1);
    const buildScale = look.buildScale ?? 1;
    this.rig = buildAthleteSkeleton({ heightScale: this.heightScale, buildScale });
    this.poses = new PoseInterpolation(this.rig.skeleton.bones);
    this.phaseSeed = (look.number % 12) * 0.7;

    const decal = options.decalTexture === undefined ? DEFAULT_DECAL : options.decalTexture;
    const prints = decal ? { front: decal(look, 'front'), back: decal(look, 'back') } : undefined;
    this.jerseyMaterial = makeShirt(look.jersey, buildScale, this.heightScale, prints);
    this.shortsMaterial = new THREE.MeshStandardMaterial({ color: look.shorts, roughness: 0.75 });
    const materials: Record<BodyRegion, THREE.MeshStandardMaterial> = {
      skin: makeFinish('skin', look.skin, buildScale, this.heightScale),
      jersey: this.jerseyMaterial,
      shorts: this.shortsMaterial,
      shoes: new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.85 }),
      hair: makeFinish('hair', look.hair, buildScale, this.heightScale),
    };

    this.body.add(this.rig.rootBone);
    this.form = {
      hairstyle: look.hairstyle ?? 'short',
      number: look.number,
      heightScale: this.heightScale,
      buildScale,
    };
    for (const part of buildAthleteBodyParts(this.rig.boneIndex, this.form)) {
      materials[part.region].vertexColors = true;
      const mesh = new THREE.SkinnedMesh(part.geometry, materials[part.region]);
      this.meshes.set(part.region, mesh);
      if (part.region === 'shoes') this.expression = mesh.morphTargetInfluences;
      // Bind com matriz identidade: os vértices já estão no espaço de mundo do rest pose.
      mesh.bind(this.rig.skeleton, new THREE.Matrix4());
      // A caixa de repouso não cobre o alcance dos braços durante o salto.
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      this.body.add(mesh);
    }

    this.root.add(this.body);

    // Ordem YXZ nas cadeias de IK: o solver devolve Ry(yaw)·Rx(pitch).
    for (const joint of ['upperArmL', 'upperArmR'] as const) {
      this.rig.joints[joint].rotation.order = 'YXZ';
    }
    this.rig.joints.thighL.rotation.order = 'ZXY';
    this.rig.joints.thighR.rotation.order = 'ZXY';
  }

  setUniform(jersey: number, shorts: number): void {
    this.jerseyMaterial.color.setHex(jersey);
    this.shortsMaterial.color.setHex(shorts);
  }

  setPlanarMotion(forward: number, lateral: number, braking: boolean): void {
    this.planarForward = forward;
    this.planarLateral = lateral;
    this.planarBraking = braking;
    this.planarFed = true;
  }

  setContactAim(x: number, y: number, z: number, inSeconds: number): void {
    this.aim.set(x, y, z);
    this.aimTimeLeft = inSeconds;
  }

  setLookTarget(x: number, y: number, z: number): void {
    this.look.set(x, y, z);
    this.lookActive = true;
  }

  clearLookTarget(): void {
    this.lookActive = false;
  }

  setCheerTurn(yaw: number): void {
    this.cheerTurn = yaw;
  }

  setAction(action: CharAction): void {
    if (this.action !== action) {
      this.action = action;
      this.actionTime = 0;
    }
  }

  beginPoseStep(): void {
    this.poses.begin();
  }

  presentPose(alpha: number): void {
    this.poses.present(alpha);
  }

  presentJump(jumpY: number): void {
    // O contato de ataque é comum a todas. A impulsão visual compensa a diferença do
    // alcance vertical do elenco apenas no ar, sem mover o ponto de contato nem o marcador.
    const attacking = this.action === 'spikeWindup' || this.action === 'spikeHit';
    const reachCorrection =
      attacking || this.action === 'block' ? Math.max(0, (1.129 - this.heightScale) * 2.06) : 0;
    this.body.position.y = jumpY + this.celebrationY + reachCorrection * Math.min(1, jumpY / 0.59);
  }

  // Pose paramétrica por frame com damping das juntas + locomoção direcional, IK de contato
  // e foot planting (Fase 4B). Tudo avança somente pelo dt recebido.
  update(dt: number): void {
    this.actionTime += dt;
    this.idleClock += dt;
    this.aimTimeLeft -= dt;

    const loco = classifyLocomotion(
      this.planarFed ? this.planarForward : this.moveSpeed,
      this.planarFed ? this.planarLateral : 0,
      this.planarFed ? this.planarBraking : false,
    );
    this.runPhase += dt * Math.max(2, loco.speed * 2.6);

    const locomotionDriven = this.action === 'idle' || this.action === 'run';
    const p = locomotionDriven
      ? locomotionPose(loco, this.action === 'idle' && loco.mode === 'idle' ? 0 : this.runPhase)
      : poseFor(
          this.action,
          this.actionTime,
          this.runPhase,
          this.idleClock,
          this.phaseSeed,
          this.aimTimeLeft,
        );
    if (locomotionDriven && loco.mode === 'idle') {
      // idle mantém o balanço determinístico próprio da atleta
      const bob = Math.sin(this.idleClock * 2.2 + this.phaseSeed) * 0.04;
      p.lShX += bob;
      p.rShX -= bob;
    }
    if (locomotionDriven && this.guard) {
      p.torsoPitch = 0.1;
      p.lShX = p.rShX = 0.62;
      p.lElX = p.rElX = -2.42;
      p.lShZ = 0.18;
      p.rShZ = -0.18;
    }
    const cheering = this.action === 'celebrate' && this.jumpY <= 0;
    if (this.expression) {
      const blinkTime = (this.idleClock + this.phaseSeed) % 3.51;
      this.expression[0] += ((cheering ? 1 : 0) - this.expression[0]) * (1 - Math.exp(-11 * dt));
      this.expression[1] = Math.max(0, 1 - Math.abs(blinkTime - 0.07) / 0.07);
    }
    const turn = cheering ? this.cheerTurn : 0;
    this.body.rotation.y += (turn - this.body.rotation.y) * (1 - Math.exp(-10 * dt));
    this.celebrationY = cheering ? p.bounceY : 0;
    this.presentJump(this.jumpY);
    const j = this.rig.joints;
    const blocking = this.action === 'block';
    const l = 1 - Math.exp(-(blocking ? 36 : 16) * dt);
    const crouch =
      this.jumpY > 0
        ? 0
        : this.action === 'dive'
          ? 0.44
          : this.action === 'land' || this.action === 'bump'
            ? Math.abs(p.knees) * 0.128
            : loco.mode === 'idle' && locomotionDriven
              ? 0.078
              : 0.036;
    j.hips.position.y += ((0.95 - crouch) * this.heightScale - j.hips.position.y) * l;
    const swinging = this.action === 'spikeWindup' || this.action === 'spikeHit';
    const reach = blocking
      ? Math.min(1, this.actionTime / 0.08)
      : swinging
        ? Math.max(0, 1 - Math.abs(this.aimTimeLeft) / 0.16)
        : 0;
    j.neck.position.y = 0.183 * this.heightScale;
    j.shoulderL.position.y +=
      ((0.09 + (blocking ? 0.14 * reach : 0)) * this.heightScale - j.shoulderL.position.y) *
      (1 - Math.exp(-42 * dt));
    j.shoulderR.position.y +=
      ((0.09 + (blocking ? 0.14 : 0.12) * reach) * this.heightScale - j.shoulderR.position.y) *
      (1 - Math.exp(-42 * dt));
    j.handR.rotation.x += ((this.action === 'spikeHit' ? -0.55 : 0) - j.handR.rotation.x) * l;

    // IK resolvido ANTES do damping (com matrizes do frame anterior — 1 frame de atraso é
    // invisível) e misturado nos ALVOS: pose e IK nunca competem no mesmo damping.
    const armIK = this.solveArmAim(dt);
    const legIK = this.solveFootPlanting(dt, loco.mode, locomotionDriven);
    const mix = (pose: number, ik: number, w: number) => pose + (ik - pose) * w;

    // Ombros/quadris/joelhos são negados: pose positiva = membro à frente (+z do modelo).
    j.spine.rotation.x += (p.torsoPitch - j.spine.rotation.x) * l;
    j.spine.rotation.y += (p.torsoYaw - j.spine.rotation.y) * l;
    j.spine.rotation.z += (p.spineRoll - j.spine.rotation.z) * l;
    // Rastreio da bola: yaw/pitch do alvo no referencial do root, com clamp anatômico.
    // Celebração/decepção mantêm a cabeça coreografada.
    let headYawTarget = 0;
    let headPitchTarget = p.headPitch;
    if (this.lookActive && this.action !== 'celebrate' && this.action !== 'dejected') {
      const dx = this.look.x;
      const dy = this.look.y - 1.54 * this.heightScale; // altura aprox. dos olhos
      const dz = this.look.z;
      const flat = Math.hypot(dx, dz);
      headYawTarget = Math.max(-HEAD_YAW_MAX, Math.min(HEAD_YAW_MAX, Math.atan2(dx, dz)));
      headPitchTarget = Math.max(
        HEAD_PITCH_MIN,
        Math.min(HEAD_PITCH_MAX, p.headPitch - Math.atan2(dy, Math.max(0.4, flat))),
      );
    }
    j.head.rotation.x += (headPitchTarget - j.head.rotation.x) * l;
    j.head.rotation.y += (headYawTarget - j.head.rotation.y) * l;

    const aw = armIK?.weight ?? 0;
    const armLX = armIK ? mix(-p.lShX, armIK.left.rootPitch, aw) : -p.lShX;
    const armRX = armIK ? mix(-p.rShX, armIK.right.rootPitch, aw) : -p.rShX;
    const armLY = armIK ? mix(0, armIK.left.rootYaw, aw) : 0;
    const armRY = armIK ? mix(0, armIK.right.rootYaw, aw) : 0;
    const armLZ = armIK ? mix(p.lShZ, 0, aw) : p.lShZ;
    const armRZ = armIK ? mix(p.rShZ, 0, aw) : p.rShZ;
    const elbowL = armIK ? mix(p.lElX, armIK.left.midFlex, aw) : p.lElX;
    const elbowR = armIK ? mix(p.rElX, armIK.right.midFlex, aw) : p.rElX;
    const rightDamp =
      this.action === 'serveHit'
        ? 1 - Math.exp(-56 * dt)
        : swinging
          ? 1 - Math.exp(-(24 + 68 * reach) * dt)
          : l;
    j.upperArmL.rotation.x += (armLX - j.upperArmL.rotation.x) * l;
    j.upperArmR.rotation.x += (armRX - j.upperArmR.rotation.x) * rightDamp;
    j.upperArmL.rotation.y += (armLY - j.upperArmL.rotation.y) * l;
    j.upperArmR.rotation.y += (armRY - j.upperArmR.rotation.y) * rightDamp;
    j.upperArmL.rotation.z += (armLZ - j.upperArmL.rotation.z) * l;
    j.upperArmR.rotation.z += (armRZ - j.upperArmR.rotation.z) * rightDamp;
    j.forearmL.rotation.x += (elbowL - j.forearmL.rotation.x) * l;
    j.forearmR.rotation.x += (elbowR - j.forearmR.rotation.x) * rightDamp;

    const lHipX = p.lHipX !== 0 ? p.lHipX : p.hips;
    const rHipX = p.rHipX !== 0 ? p.rHipX : p.hips;
    const lKneeX = p.lKneeX !== 0 ? p.lKneeX : p.knees;
    const rKneeX = p.rKneeX !== 0 ? p.rKneeX : p.knees;
    const legL = legIK?.left;
    const legR = legIK?.right;
    const thighLX = legL ? -legL.rootPitch : -lHipX;
    const thighRX = legR ? -legR.rootPitch : -rHipX;
    const thighLY = legL ? -legL.rootYaw : 0;
    const thighRY = legR ? -legR.rootYaw : 0;
    const thighLZ = legL ? legL.roll : p.lHipZ;
    const thighRZ = legR ? legR.roll : p.rHipZ;
    const shinLX = legL ? -legL.midFlex : -lKneeX;
    const shinRX = legR ? -legR.midFlex : -rKneeX;
    const legDamp = legIK ? 1 - Math.exp(-28 * dt) : l;
    j.thighL.rotation.x += (thighLX - j.thighL.rotation.x) * legDamp;
    j.thighR.rotation.x += (thighRX - j.thighR.rotation.x) * legDamp;
    j.thighL.rotation.y += (thighLY - j.thighL.rotation.y) * legDamp;
    j.thighR.rotation.y += (thighRY - j.thighR.rotation.y) * legDamp;
    j.thighL.rotation.z += (thighLZ - j.thighL.rotation.z) * legDamp;
    j.thighR.rotation.z += (thighRZ - j.thighR.rotation.z) * legDamp;
    j.shinL.rotation.x += (shinLX - j.shinL.rotation.x) * legDamp;
    j.shinR.rotation.x += (shinRX - j.shinR.rotation.x) * legDamp;

    const planted = this.jumpY < 0.01 && loco.mode !== 'run';
    j.footL.rotation.x +=
      ((planted ? -j.thighL.rotation.x - j.shinL.rotation.x : 0.24) - j.footL.rotation.x) * legDamp;
    j.footR.rotation.x +=
      ((planted ? -j.thighR.rotation.x - j.shinR.rotation.x : 0.24) - j.footR.rotation.x) * legDamp;
    j.footL.rotation.z = -j.thighL.rotation.z;
    j.footR.rotation.z = -j.thighR.rotation.z;

    // Os dedos estendem antes do contato e fecham no embalo da corrida.
    const grip = blocking
      ? 0.075
      : swinging || this.action === 'serveHit'
        ? -0.035
        : this.action === 'set'
          ? -0.165
          : cheering
            ? -1.13
            : this.action === 'bump' || loco.mode === 'run'
              ? -0.78
              : -0.34;
    j.fingersL.rotation.x += (grip - j.fingersL.rotation.x) * l;
    j.fingersR.rotation.x += (grip - j.fingersR.rotation.x) * l;

    // Movimento secundário do cabelo: pêndulo amortecido reagindo à locomoção e ao pulo.
    if (dt > 0) {
      const verticalVel = (this.jumpY - this.prevJumpY) / dt;
      this.prevJumpY = this.jumpY;
      const fwd = Math.max(-6, Math.min(6, this.planarForward));
      const lat = Math.max(-6, Math.min(6, this.planarLateral));
      // correr à frente joga o rabo para trás (pitch +); cair joga para cima
      const targetX = 0.09 * fwd - 0.05 * Math.max(-8, Math.min(8, verticalVel));
      const targetZ = -0.08 * lat;
      this.hairVelX +=
        ((targetX - this.hairAngleX) * HAIR_STIFFNESS - this.hairVelX * HAIR_DAMPING) * dt;
      this.hairVelZ +=
        ((targetZ - this.hairAngleZ) * HAIR_STIFFNESS - this.hairVelZ * HAIR_DAMPING) * dt;
      this.hairAngleX = Math.max(
        -HAIR_SWING_MAX,
        Math.min(HAIR_SWING_MAX, this.hairAngleX + this.hairVelX * dt),
      );
      this.hairAngleZ = Math.max(
        -HAIR_SWING_MAX,
        Math.min(HAIR_SWING_MAX, this.hairAngleZ + this.hairVelZ * dt),
      );
      const tail = this.rig.joints.hairTail;
      tail.rotation.x = this.hairAngleX;
      tail.rotation.z = this.hairAngleZ;
      // A mecha distal acompanha a raiz com atraso, inclusive ao frear ou pousar.
      const tip = j.hairTip.rotation;
      const follow = 1 - Math.exp(-12 * dt);
      tip.x += (0.44 * this.hairAngleX - 0.042 * this.hairVelX - tip.x) * follow;
      tip.z += (0.44 * this.hairAngleZ - 0.042 * this.hairVelZ - tip.z) * follow;
    }
  }

  /** Soluções de IK das mãos ao alvo de contato, ou null quando inativo. */
  private solveArmAim(dt: number): {
    weight: number;
    left: ReturnType<typeof solveTwoBoneIK>;
    right: ReturnType<typeof solveTwoBoneIK>;
  } | null {
    if (dt <= 0) return null;
    if (this.aimTimeLeft <= -AIM_HOLD_SECONDS || ARM_LOCK_ACTIONS.has(this.action)) return null;
    const weight = Math.min(1, Math.max(0, 1 - Math.max(0, this.aimTimeLeft) / 0.4));
    if (weight <= 0) return null;
    const separation = this.action === 'set' ? 0.09 : 0.05;
    this.root.updateMatrixWorld(true);
    const j = this.rig.joints;
    const solve = (side: -1 | 1) => {
      const upperArm = side < 0 ? j.upperArmL : j.upperArmR;
      const shoulder = side < 0 ? j.shoulderL : j.shoulderR;
      this.tmpB.copy(this.aim);
      this.tmpB.x += -side * separation; // lado esquerdo do modelo é +x local
      this.body.localToWorld(this.tmpB);
      upperArm.getWorldPosition(this.tmpA);
      shoulder.getWorldQuaternion(this.tmpQ).invert();
      this.tmpC.copy(this.tmpB).sub(this.tmpA).applyQuaternion(this.tmpQ);
      return solveTwoBoneIK(this.tmpC, ARM_L1 * this.heightScale, ARM_L2 * this.heightScale);
    };
    return { weight, left: solve(-1), right: solve(1) };
  }

  /** Soluções de IK das pernas para manter os pés plantados, ou null fora do plante. */
  private solveFootPlanting(dt: number, mode: string, locomotionDriven: boolean) {
    const grounded = this.jumpY <= 1e-3;
    const shouldPlant = grounded && locomotionDriven && (mode === 'idle' || mode === 'adjust');
    if (!shouldPlant) {
      this.planted = false;
      return null;
    }
    if (dt <= 0) return null;
    this.root.updateMatrixWorld(true);
    if (!this.planted || this.root.position.distanceTo(this.plantAnchor) > PLANT_REPLANT_DISTANCE) {
      this.plantAnchor.copy(this.root.position);
      this.plantedL.set(0.225, 0.07 * this.heightScale, 0.085);
      this.root.localToWorld(this.plantedL);
      this.plantedR.set(-0.225, 0.07 * this.heightScale, -0.025);
      this.root.localToWorld(this.plantedR);
      this.planted = true;
    }
    const j = this.rig.joints;
    const solve = (side: -1 | 1) => {
      const thigh = side < 0 ? j.thighL : j.thighR;
      const planted = side < 0 ? this.plantedL : this.plantedR;
      thigh.getWorldPosition(this.tmpA);
      j.hips.getWorldQuaternion(this.tmpQ).invert();
      this.tmpC.copy(planted).sub(this.tmpA).applyQuaternion(this.tmpQ);
      // Abertura lateral pelo quadril. O joelho continua dobrando para a frente.
      const { x, y, z } = this.tmpC;
      const roll = Math.atan2(x, -y);
      const down = Math.hypot(x, y);
      const l1 = LEG_L1 * this.heightScale;
      const l2 = LEG_L2 * this.heightScale;
      const distance = Math.max(0.001, Math.hypot(down, z));
      const bend = Math.acos(
        THREE.MathUtils.clamp((distance * distance - l1 * l1 - l2 * l2) / (2 * l1 * l2), -1, 1),
      );
      const pitch = Math.atan2(z, down) + Math.atan2(l2 * Math.sin(bend), l1 + l2 * Math.cos(bend));
      return { rootYaw: 0, rootPitch: pitch, midFlex: -bend, roll };
    };
    return { left: solve(-1), right: solve(1) };
  }
}

export const createRiggedCharacter: CharFactory = (look) => new RiggedCharacter(look);
