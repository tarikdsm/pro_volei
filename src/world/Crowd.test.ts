import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Arena } from './Arena';
import { Crowd, advanceCrowdMood, computeCrowdSpots, initialCrowdMood } from './Crowd';

describe('advanceCrowdMood', () => {
  it('a empolgação decai até o piso 0.12', () => {
    let mood = { ...initialCrowdMood(), excitement: 0.5 };
    for (let i = 0; i < 600; i += 1) mood = advanceCrowdMood(mood, 1 / 60);
    expect(mood.excitement).toBeCloseTo(0.12, 5);
  });

  it('dispara a ola espontânea após 25 s de jogo animado e a percorre até o fim', () => {
    let mood = { ...initialCrowdMood(), excitement: 1 };
    for (let i = 0; i < 26 * 60; i += 1) {
      mood = advanceCrowdMood(mood, 1 / 60);
      mood = { ...mood, excitement: 1 }; // jogo segue animado
    }
    expect(mood.waveActive).toBe(true);
    for (let i = 0; i < 10 * 60; i += 1) mood = advanceCrowdMood(mood, 1 / 60);
    expect(mood.waveActive).toBe(false);
  });

  it('não dispara ola com a torcida fria', () => {
    let mood = { ...initialCrowdMood(), excitement: 0.2 };
    for (let i = 0; i < 30 * 60; i += 1) mood = advanceCrowdMood(mood, 1 / 60);
    expect(mood.waveActive).toBe(false);
  });
});

describe('computeCrowdSpots', () => {
  const stands = [
    {
      origin: new THREE.Vector3(0, 0, 10),
      right: new THREE.Vector3(1, 0, 0),
      up: new THREE.Vector3(0, 0.55, 0.9),
      rows: 3,
      cols: 8,
    },
  ];

  it('é determinístico com o rand injetado e respeita assentos vazios', () => {
    let n = 0;
    const rand = () => {
      n = (n * 16807 + 1) % 2147483647;
      return (n % 1000) / 1000;
    };
    const spots = computeCrowdSpots(stands, 0.18, rand);
    expect(spots.length).toBeGreaterThan(0);
    expect(spots.length).toBeLessThan(3 * 8);
    for (const s of spots) {
      expect(Number.isFinite(s.pos.x)).toBe(true);
      expect(Number.isFinite(s.angle)).toBe(true);
    }
  });
});

describe('torcida 3D articulada', () => {
  it('usa duas chamadas e até 180 triângulos por pessoa e mantém as instâncias estáticas', () => {
    const crowd = new Crowd({
      standsInfo: [
        {
          origin: new THREE.Vector3(0, 0, 10),
          right: new THREE.Vector3(1, 0, 0),
          up: new THREE.Vector3(0, 0.42, 0.9),
          rows: 11,
          cols: 38,
        },
      ],
    } as Arena);
    const parts = crowd.group.children as THREE.InstancedMesh[];
    expect(parts).toHaveLength(2);
    const triangles = parts.reduce((n, mesh) => n + mesh.geometry.attributes.position.count / 3, 0);
    expect(triangles).toBeGreaterThan(130);
    expect(triangles).toBeLessThanOrEqual(180);
    const total = parts[0].count;
    const version = parts.map((mesh) => mesh.instanceMatrix.version);
    crowd.excite(1);
    crowd.startWave();
    for (let i = 0; i < 200; i++) crowd.update(1 / 60);
    crowd.setQuality(0.5);
    expect(parts.map((mesh) => mesh.instanceMatrix.version)).toEqual(version);
    expect(parts.every((mesh) => mesh.count === Math.round(total / 2))).toBe(true);
    const groups = parts.flatMap((mesh) => Array.from(mesh.geometry.attributes.aArm.array));
    expect([...new Set(groups)].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2]);
  });
});
