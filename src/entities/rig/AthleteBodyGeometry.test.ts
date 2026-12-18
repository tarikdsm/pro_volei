import { describe, expect, it } from 'vitest';
import { HOME_ROSTER, AWAY_ROSTER } from './roster';
import { ATHLETE_REST_POSE, buildAthleteSkeleton } from './AthleteSkeleton';
import { buildAthleteBodyParts } from './AthleteBodyGeometry';

describe('buildAthleteBodyParts', () => {
  const rig = buildAthleteSkeleton();

  it('a cintura e as pernas formam uma única superfície fechada e orientada', () => {
    const parts = buildAthleteBodyParts(rig.boneIndex, { hairstyle: 'short' });
    const shorts = parts.find((p) => p.region === 'shorts')!.geometry;
    const indices = shorts.getIndex()!.array;
    const edges = new Set<string>();
    for (let i = 0; i < indices.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const edge = indices[i + j] + ':' + indices[i + ((j + 1) % 3)];
        expect(edges.has(edge), edge).toBe(false);
        edges.add(edge);
      }
    }
    for (const edge of edges)
      expect(edges.has(edge.split(':').reverse().join(':')), edge).toBe(true);
    // Característica de Euler de uma superfície esférica, sem regiões soltas.
    expect(shorts.getAttribute('position').count - edges.size / 2 + indices.length / 3).toBe(2);
  });

  it('os dois alvos faciais afetam somente detalhes da cabeça', () => {
    const parts = buildAthleteBodyParts(rig.boneIndex, { hairstyle: 'long', heightScale: 1.13 });
    const mesh = parts.find((p) => p.region === 'shoes')!.geometry;
    const joints = mesh.getAttribute('skinIndex');
    expect(mesh.morphAttributes.position).toHaveLength(2);
    for (const target of mesh.morphAttributes.position!) {
      let moved = 0;
      for (let i = 0; i < target.count; i++) {
        const length = Math.hypot(target.getX(i), target.getY(i), target.getZ(i));
        if (length === 0) continue;
        expect(length).toBeLessThan(0.024);
        expect(joints.getX(i)).toBe(rig.boneIndex.head);
        moved++;
      }
      expect(moved).toBeGreaterThan(40);
    }
  });

  it('produz as cinco regiões, transições de articulação e pesos normalizados', () => {
    const parts = buildAthleteBodyParts(rig.boneIndex, { hairstyle: 'ponytail' });
    expect(parts.map((part) => part.region).sort()).toEqual([
      'hair',
      'jersey',
      'shoes',
      'shorts',
      'skin',
    ]);
    let blended = 0;
    for (const part of parts) {
      const skinIndex = part.geometry.getAttribute('skinIndex');
      const skinWeight = part.geometry.getAttribute('skinWeight');
      const position = part.geometry.getAttribute('position');
      expect(part.geometry.getAttribute('color').count).toBe(position.count);
      expect(skinIndex.count).toBe(position.count);
      expect(skinWeight.count).toBe(position.count);
      for (let i = 0; i < position.count; i += 1) {
        const [a, b, c, d] = [
          skinWeight.getX(i),
          skinWeight.getY(i),
          skinWeight.getZ(i),
          skinWeight.getW(i),
        ];
        expect(a + b + c + d).toBeCloseTo(1, 6);
        expect(Math.min(a, b, c, d)).toBeGreaterThanOrEqual(0);
        if (b > 0) {
          expect(skinIndex.getY(i)).toBeLessThan(rig.skeleton.bones.length);
          expect(skinIndex.getY(i)).not.toBe(skinIndex.getX(i));
          blended++;
        }
        expect(skinIndex.getX(i)).toBeGreaterThanOrEqual(0);
        expect(skinIndex.getX(i)).toBeLessThan(rig.skeleton.bones.length);
      }
    }
    expect(blended).toBeGreaterThan(100);
  });

  it('penteados pendentes têm vértices skinnados no hairTail', () => {
    for (const hairstyle of ['ponytail', 'braid', 'long'] as const) {
      const rig = buildAthleteSkeleton();
      const parts = buildAthleteBodyParts(rig.boneIndex, { hairstyle });
      const hair = parts.find((p) => p.region === 'hair')!;
      const skinIndex = hair.geometry.getAttribute('skinIndex');
      let tailVerts = 0;
      for (let i = 0; i < skinIndex.count; i += 1) {
        if (skinIndex.getX(i) === rig.boneIndex.hairTail) tailVerts += 1;
      }
      expect(tailVerts, hairstyle).toBeGreaterThan(0);
    }
  });

  it('coque e curto permanecem 100% na cabeça', () => {
    for (const hairstyle of ['bun', 'short'] as const) {
      const rig = buildAthleteSkeleton();
      const parts = buildAthleteBodyParts(rig.boneIndex, { hairstyle });
      const hair = parts.find((p) => p.region === 'hair')!;
      const skinIndex = hair.geometry.getAttribute('skinIndex');
      for (let i = 0; i < skinIndex.count; i += 1) {
        expect(skinIndex.getX(i)).toBe(rig.boneIndex.head);
      }
    }
  });

  it.each([...HOME_ROSTER, ...AWAY_ROSTER])(
    '$name fica dentro do orçamento de triângulos por atleta',
    (look) => {
      const parts = buildAthleteBodyParts(rig.boneIndex, {
        ...look,
        hairstyle: look.hairstyle ?? 'short',
      });
      const triangles = parts.reduce((sum, part) => {
        const index = part.geometry.getIndex();
        const count = index ? index.count : part.geometry.getAttribute('position').count;
        return sum + count / 3;
      }, 0);
      expect(triangles).toBeGreaterThan(500); // sanidade: não é um corpo vazio
      expect(triangles).toBeLessThanOrEqual(4500);
    },
  );

  it('a faixa acompanha a cabeça sem subir com a sobrancelha ou o sorriso', () => {
    const gear = (number: number) =>
      buildAthleteBodyParts(rig.boneIndex, { hairstyle: 'short', number }).find(
        (p) => p.region === 'shoes',
      )!.geometry;
    const base = gear(1);
    const band = gear(2);
    const position = band.getAttribute('position');
    const extra = position.count - base.getAttribute('position').count;
    expect(extra).toBeGreaterThan(0);
    let crown = 0;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < ATHLETE_REST_POSE.head[1] + 0.024 || position.getZ(i) < 0.07) continue;
      for (const attribute of band.morphAttributes.position!) {
        expect([attribute.getX(i), attribute.getY(i), attribute.getZ(i)]).toEqual([0, 0, 0]);
      }
      crown++;
    }
    expect(crown).toBeGreaterThan(2);
  });

  it.each(['short', 'long', 'ponytail', 'bun', 'braid'] as const)(
    '%s tem geometria de cabelo própria',
    (h) => {
      const parts = buildAthleteBodyParts(rig.boneIndex, { hairstyle: h });
      const hair = parts.find((part) => part.region === 'hair')!;
      expect(hair.geometry.getAttribute('position').count).toBeGreaterThan(0);
    },
  );

  it('corpo alto e forte continua no orçamento e mais alto que o base', () => {
    const tall = buildAthleteBodyParts(rig.boneIndex, {
      hairstyle: 'short',
      heightScale: 1.06,
      buildScale: 1.1,
    });
    const triangles = tall.reduce((sum, part) => {
      const index = part.geometry.getIndex();
      const count = index ? index.count : part.geometry.getAttribute('position').count;
      return sum + count / 3;
    }, 0);
    expect(triangles).toBeLessThanOrEqual(4500);
    const maxY = (parts: typeof tall) =>
      Math.max(
        ...parts.map((part) => {
          part.geometry.computeBoundingBox();
          return part.geometry.boundingBox!.max.y;
        }),
      );
    const base = buildAthleteBodyParts(rig.boneIndex, { hairstyle: 'short' });
    expect(maxY(tall)).toBeGreaterThan(maxY(base) * 1.03);
  });
});
