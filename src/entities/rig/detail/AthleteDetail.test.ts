import { describe, expect, it } from 'vitest';
import { RiggedCharacter } from '../RiggedCharacter';
import { AWAY_ROSTER, HOME_ROSTER } from '../roster';
import { ReplayTape } from '../../../systems/replay/ReplayTape';
import { applyAthleteDetail, detailCast } from './AthleteDetail';

const entries = [...HOME_ROSTER, ...AWAY_ROSTER];
function model(player = 0) {
  return new RiggedCharacter(
    { ...entries[player], jersey: 0x1598e8, shorts: 0x0a1346 },
    { decalTexture: null },
  );
}

describe('elenco em três perfis de detalhe', () => {
  it.each([0, 1, 2])('mantém as doze atletas íntegras no nível %i', (level) => {
    const faces = new Set<string>();
    entries.forEach((entry, i) => {
      const athlete = model(i);
      applyAthleteDetail(athlete, level);
      const { meshes } = athlete;
      expect(meshes.size).toBe(5);
      let triangles = 0;
      for (const { geometry: g } of meshes.values()) {
        triangles += g.index!.count / 3;
        const count = g.getAttribute('position').count;
        for (const attribute of Object.values(g.attributes)) {
          expect(attribute.count).toBe(count);
          expect(attribute.array.every(Number.isFinite)).toBe(true);
        }
        expect(g.index!.array.every((index) => index < count)).toBe(true);
      }
      expect(triangles, entry.name).toBeLessThanOrEqual([4500, 5300, 8500][level]);
      const hair = meshes.get('hair')!.geometry;
      expect(hair.getAttribute('fiber').itemSize).toBe(4);
      const face = meshes.get('skin')!.geometry;
      const weights = face.getAttribute('skinIndex');
      let shape = '';
      const pos = face.getAttribute('position');
      for (let j = 0; j < weights.count; j++) {
        if (weights.getX(j) === athlete.boneIndex.head) shape += pos.getX(j).toFixed(5);
      }
      faces.add(shape);
      expect(face.morphAttributes.position).toHaveLength(2);
      for (const target of face.morphAttributes.position!) {
        let affected = 0;
        for (let j = 0; j < target.count; j++) {
          const delta = Math.hypot(target.getX(j), target.getY(j), target.getZ(j));
          if (!delta) continue;
          affected++;
          expect(weights.getX(j)).toBe(athlete.boneIndex.head);
          expect(delta).toBeLessThan(0.017);
        }
        expect(affected).toBeGreaterThan(40);
      }
    });
    expect(faces.size).toBe(entries.length);
  });

  it('retém a expressão do replay e o uniforme ao substituir os modelos em uso', () => {
    const athlete = model(5);
    const hair = athlete.meshes.get('hair')!;
    const weights = athlete.meshes.get('shoes')!.morphTargetInfluences!;
    const recording = new ReplayTape([athlete.root], []);
    const refresh = detailCast([athlete], true);
    athlete.setUniform(0xacceff, 0x002254);
    const skeleton = hair.skeleton;
    let retired = 0;
    hair.geometry.addEventListener('dispose', () => retired++);
    weights[1] = 1;
    recording.capture('rally', 1);
    refresh(1);
    const medium = hair.geometry;
    expect(retired).toBe(1);
    refresh(2);
    expect(hair.geometry).toBe(medium);
    refresh(0);
    expect(hair.geometry).not.toBe(medium);
    expect(hair.skeleton).toBe(skeleton);
    expect(athlete.meshes.get('jersey')!.material.color.getHex()).toBe(0xacceff);
    expect(athlete.meshes.get('skin')!.morphTargetInfluences).toBe(weights);
    weights[1] = 0;
    weights[0] = 1;
    recording.capture('point', 1.5);
    recording.present(0.125, () => expect(weights).toEqual([0.25, 0.75]));
    expect(weights).toEqual([1, 0]);
  });
});
