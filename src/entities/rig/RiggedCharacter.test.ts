import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { RiggedCharacter } from './RiggedCharacter';
import type { CharAction } from '../PlayerCharacter';

const LOOK = {
  jersey: 0x1565e8,
  shorts: 0x0c2f6b,
  skin: 0xe8b98a,
  hair: 0xa87848,
  number: 7,
  hairstyle: 'ponytail' as const,
};

describe('RiggedCharacter', () => {
  it('constrói headless (sem DOM) com decal desligado', () => {
    const char = new RiggedCharacter(LOOK, { decalTexture: null });
    expect(char.root).toBeInstanceOf(THREE.Group);
    let skinned = 0;
    char.root.traverse((object) => {
      if ((object as THREE.SkinnedMesh).isSkinnedMesh) skinned += 1;
    });
    expect(skinned).toBe(5);
  });

  it('estampa duas faces na camisa deformável sem planos flutuantes ou chamadas extras', () => {
    const textures: THREE.Texture[] = [];
    const released: THREE.Texture[] = [];
    const athlete = new RiggedCharacter(LOOK, {
      decalTexture: () => {
        const print = new THREE.Texture();
        print.addEventListener('dispose', () => released.push(print));
        textures.push(print);
        return print;
      },
    });
    const surfaces: THREE.Mesh[] = [];
    athlete.root.traverse((object) => {
      if (object instanceof THREE.Mesh) surfaces.push(object);
    });
    expect(surfaces).toHaveLength(5);
    expect(surfaces.every((surface) => surface instanceof THREE.SkinnedMesh)).toBe(true);
    expect(textures).toHaveLength(2);
    for (const surface of surfaces) (surface.material as THREE.Material).dispose();
    expect(released).toEqual(textures);
  });

  it('cumpre o contrato CharVisual: ações, update determinístico e presentJump', () => {
    const a = new RiggedCharacter(LOOK, { decalTexture: null });
    const b = new RiggedCharacter(LOOK, { decalTexture: null });
    const actions: CharAction[] = [
      'idle',
      'run',
      'bump',
      'set',
      'spikeWindup',
      'spikeHit',
      'block',
      'serveToss',
      'serveHit',
      'dive',
      'celebrate',
      'dejected',
    ];
    for (const action of actions) {
      a.setAction(action);
      b.setAction(action);
      a.update(1 / 60);
      b.update(1 / 60);
    }
    const rotations = (char: RiggedCharacter) => {
      const out: number[] = [];
      char.root.traverse((object) => {
        if ((object as THREE.Bone).isBone) {
          out.push(object.rotation.x, object.rotation.y, object.rotation.z);
        }
      });
      return out;
    };
    expect(rotations(b)).toEqual(rotations(a)); // mesmo input ⇒ mesma pose (determinístico)
    a.presentJump(0.8);
    const body = a.root.children[0] as THREE.Group;
    expect(body.position.y).toBeCloseTo(0.8, 6);
  });

  it('interpola o giro da cortada e a altura dos ombros sem realimentar o próximo passo', () => {
    const live = new RiggedCharacter(LOOK, { decalTexture: null });
    const exact = new RiggedCharacter(LOOK, { decalTexture: null });
    const pose = (char: RiggedCharacter) => {
      const values: number[] = [];
      char.root.traverse((obj) => {
        if (obj instanceof THREE.Bone)
          values.push(...obj.position.toArray(), obj.rotation.x, obj.rotation.y, obj.rotation.z);
      });
      return values;
    };
    let fastest = 0;
    for (let tick = 0; tick < 42; tick++) {
      live.beginPoseStep();
      const from = pose(exact);
      expect(pose(live)).toEqual(from);
      for (const char of [live, exact]) {
        if (tick === 0) char.setAction('spikeWindup');
        if (tick === 23) char.setAction('spikeHit');
        char.update(1 / 60);
      }
      const to = pose(exact);
      const index = to.findIndex((v, i) => Math.abs(v - from[i]) > 0.02);
      if (index !== -1) {
        fastest = Math.max(fastest, Math.abs(to[index] - from[index]));
        for (const alpha of [0, 0.22, 0.65, 0.87, 0.22]) {
          live.presentPose(alpha);
          expect(pose(live)[index]).toBeCloseTo(
            from[index] + alpha * (to[index] - from[index]),
            10,
          );
        }
      }
      if (tick % 5 === 0) {
        live.presentPose(1);
        expect(pose(live)).toEqual(to);
      }
    }
    expect(fastest).toBeGreaterThan(0.04);
  });

  it('poses distintas movem juntas distintas (spikeWindup arma o braço de ataque)', () => {
    const idle = new RiggedCharacter(LOOK, { decalTexture: null });
    const spike = new RiggedCharacter(LOOK, { decalTexture: null });
    idle.setAction('idle');
    spike.setAction('spikeWindup');
    for (let i = 0; i < 30; i += 1) {
      idle.update(1 / 60);
      spike.update(1 / 60);
    }
    const armOf = (char: RiggedCharacter) => {
      let rotation = 0;
      char.root.traverse((object) => {
        if ((object as THREE.Bone).isBone && object.name === 'upperArmR') {
          rotation = object.rotation.x;
        }
      });
      return rotation;
    };
    expect(Math.abs(armOf(spike) - armOf(idle))).toBeGreaterThan(0.5);
  });

  it('corrida lateral pedala as pernas para o lado (≠ corrida frontal)', () => {
    const frontal = new RiggedCharacter(LOOK, { decalTexture: null });
    const lateral = new RiggedCharacter(LOOK, { decalTexture: null });
    frontal.setAction('run');
    lateral.setAction('run');
    let maxFrontZ = 0;
    let maxLateralZ = 0;
    for (let i = 0; i < 60; i += 1) {
      frontal.setPlanarMotion(3, 0, false);
      lateral.setPlanarMotion(0, 3, false);
      frontal.update(1 / 60);
      lateral.update(1 / 60);
      const zOf = (char: RiggedCharacter) => {
        let z = 0;
        char.root.traverse((object) => {
          if ((object as THREE.Bone).isBone && object.name === 'thighL') z = object.rotation.z;
        });
        return Math.abs(z);
      };
      maxFrontZ = Math.max(maxFrontZ, zOf(frontal));
      maxLateralZ = Math.max(maxLateralZ, zOf(lateral));
    }
    expect(maxLateralZ).toBeGreaterThan(0.1);
    expect(maxFrontZ).toBeLessThan(0.02);
  });

  it('foot planting: pé plantado desliza no máximo 0,15 m quando o root se move', () => {
    const char = new RiggedCharacter(LOOK, { decalTexture: null });
    char.setAction('idle');
    for (let i = 0; i < 30; i += 1) {
      char.setPlanarMotion(0, 0, false);
      char.update(1 / 60);
    }
    char.root.updateMatrixWorld(true);
    const before = new THREE.Vector3();
    char.root.traverse((object) => {
      if ((object as THREE.Bone).isBone && object.name === 'footL') {
        object.getWorldPosition(before);
      }
    });

    char.root.position.x += 0.2; // desloca o root sem passada (dentro do raio de replante)
    for (let i = 0; i < 20; i += 1) {
      char.setPlanarMotion(0, 0, false);
      char.update(1 / 60);
    }
    char.root.updateMatrixWorld(true);
    const after = new THREE.Vector3();
    char.root.traverse((object) => {
      if ((object as THREE.Bone).isBone && object.name === 'footL') {
        object.getWorldPosition(after);
      }
    });
    expect(after.distanceTo(before)).toBeLessThanOrEqual(0.15);
  });

  it('setContactAim leva a mão a ≤ 0,12 m do alvo alcançável na manchete', () => {
    const char = new RiggedCharacter(LOOK, { decalTexture: null });
    char.setAction('bump');
    const aim = new THREE.Vector3(0, 1.2, 0.3); // à frente do peito, ao alcance dos braços
    for (let i = 0; i < 60; i += 1) {
      char.setContactAim(aim.x, aim.y, aim.z, 0);
      char.update(1 / 60);
    }
    char.root.updateMatrixWorld(true);
    const hand = new THREE.Vector3();
    char.root.traverse((object) => {
      if ((object as THREE.Bone).isBone && object.name === 'handL') {
        object.getWorldPosition(hand);
      }
    });
    expect(hand.distanceTo(aim)).toBeLessThanOrEqual(0.12);
  });

  it('avança somente pelo dt recebido: dt zero não altera a pose', () => {
    const char = new RiggedCharacter(LOOK, { decalTexture: null });
    char.setAction('run');
    char.moveSpeed = 5;
    for (let i = 0; i < 10; i += 1) char.update(1 / 60);
    const before: number[] = [];
    char.root.traverse((object) => {
      if ((object as THREE.Bone).isBone) before.push(object.rotation.x);
    });
    char.update(0);
    const after: number[] = [];
    char.root.traverse((object) => {
      if ((object as THREE.Bone).isBone) after.push(object.rotation.x);
    });
    expect(after).toEqual(before);
  });

  it('troca somente as cores do uniforme, preservando rig e transformações', () => {
    const char = new RiggedCharacter(LOOK, { decalTexture: null });
    const before = char.root.toJSON().object;

    char.setUniform(0x00a8a8, 0x092b4c);

    const colors = new Set<number>();
    char.root.traverse((object) => {
      if (!(object as THREE.SkinnedMesh).isSkinnedMesh) return;
      const material = (object as THREE.SkinnedMesh).material as THREE.MeshStandardMaterial;
      colors.add(material.color.getHex());
    });
    expect(colors).toContain(0x00a8a8);
    expect(colors).toContain(0x092b4c);
    expect(char.root.toJSON().object).toEqual(before);
  });

  it('a cabeça gira em direção ao alvo do olhar, com clamp', () => {
    const char = new RiggedCharacter(LOOK, { decalTexture: null });
    char.setLookTarget!(2, 1.6, 1); // alvo à esquerda do modelo
    for (let i = 0; i < 60; i += 1) char.update(1 / 60);
    const head = char.root.getObjectByName('head')!;
    expect(head.rotation.y).toBeGreaterThan(0.2);
    expect(Math.abs(head.rotation.y)).toBeLessThanOrEqual(1.0);
  });

  it('sem alvo de olhar a cabeça volta ao yaw neutro', () => {
    const char = new RiggedCharacter(LOOK, { decalTexture: null });
    char.setLookTarget!(2, 1.6, 1);
    for (let i = 0; i < 60; i += 1) char.update(1 / 60);
    char.clearLookTarget();
    for (let i = 0; i < 90; i += 1) char.update(1 / 60);
    const head = char.root.getObjectByName('head')!;
    expect(Math.abs(head.rotation.y)).toBeLessThan(0.08);
  });

  it('abre as mãos no bloqueio, flexiona no levantamento e fecha na comemoração', () => {
    const char = new RiggedCharacter(LOOK, { decalTexture: null });
    for (const action of ['celebrate', 'set', 'block', 'spikeWindup'] as const) {
      char.setAction(action);
      for (let i = 0; i < 12; i++) char.update(1 / 60);
      for (const name of ['fingersL', 'fingersR']) {
        const finger = char.root.getObjectByName(name)!;
        const bend = finger.rotation.x;
        if (action === 'celebrate') expect(bend).toBeLessThan(-0.9);
        else if (action === 'set') expect(bend).toBeLessThan(-0.11);
        else expect(Math.abs(bend)).toBeLessThan(0.1);
        char.update(0);
        expect(finger.rotation.x).toBe(bend);
      }
    }
  });

  it('o cabelo balança ao correr e volta ao repouso, sempre dentro do clamp', () => {
    const char = new RiggedCharacter({ ...LOOK, hairstyle: 'ponytail' }, { decalTexture: null });
    const tail = char.root.getObjectByName('hairTail')!;
    char.setPlanarMotion(4, 0, false); // corrida à frente
    for (let i = 0; i < 60; i += 1) char.update(1 / 60);
    const tip = char.root.getObjectByName('hairTip')!;
    expect(tip.rotation.x).toBeGreaterThan(0.05);
    expect(tip.rotation.x).toBeLessThan(tail.rotation.x);
    const moving = tail.rotation.x;
    expect(Math.abs(moving)).toBeGreaterThan(0.05);
    expect(Math.abs(moving)).toBeLessThanOrEqual(0.7);
    char.setPlanarMotion(0, 0, false);
    for (let i = 0; i < 240; i += 1) char.update(1 / 60);
    expect(Math.abs(tail.rotation.x)).toBeLessThan(0.05);
    expect(Math.abs(tip.rotation.x)).toBeLessThan(0.01);
  });
});
