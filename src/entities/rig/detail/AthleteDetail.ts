import type { CharVisual } from '../../PlayerCharacter';
import { RiggedCharacter } from '../RiggedCharacter';
import { makeSurfaces } from '../AthleteBodyGeometry';
import { sculptFace, sculptExpression } from './FaceSculpt';
import { finishHair } from './HairMaterial';
import { sculptHair } from './HairSculpt';
import { finishSkin } from './FaceMaterial';

/** Troca somente os atributos gráficos. As articulações e os pesos faciais
 * permanecem os mesmos para câmera, simulação e revisão de um lance. */
export function applyAthleteDetail(athlete: CharVisual, tier: number): void {
  if (!(athlete instanceof RiggedCharacter)) return;
  const { form, meshes } = athlete;
  const cut = makeSurfaces(athlete.boneIndex, form);
  const first = cut.skin.count;
  sculptFace(cut.skin, form.number ?? 0, tier);
  const hair = meshes.get('hair')!;
  const style = sculptHair(cut, form, tier);
  hair.geometry.dispose();
  hair.geometry = style;
  finishHair(hair.material, form.number ?? 0);
  const skin = meshes.get('skin')!;
  const gear = meshes.get('shoes')!;
  const expression = skin.morphTargetInfluences ?? gear.morphTargetInfluences;
  const geometry = cut.skin.buildGeometry();
  sculptExpression(geometry, first, form);
  skin.geometry.dispose();
  skin.geometry = geometry;
  gear.geometry.dispose();
  gear.geometry = cut.shoes.buildGeometry();
  skin.morphTargetInfluences = expression;
  gear.morphTargetInfluences = undefined;
  finishSkin(skin.material, form);
}

/** O perfil do elenco acompanha o orçamento de cena da arena a cada intervalo. */
export function detailCast(cast: readonly CharVisual[], mobile: boolean) {
  let loaded = -1;
  return (tier: number) => {
    const level = mobile ? Math.min(tier, 1) : tier;
    if (level === loaded) return;
    for (const athlete of cast) applyAthleteDetail(athlete, level);
    loaded = level;
  };
}
