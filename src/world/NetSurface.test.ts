import { BufferGeometry, Float32BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { COURT, NET } from '../core/constants';
import { NetSurface } from './NetSurface';

function fixture() {
  const y = COURT.netHeight - 0.1;
  const points = new Float32BufferAttribute(
    [0, y, 0, 0, y, 1, 0, y, COURT.halfWidth, 0.01, y + 0.06, 0],
    3,
  );
  const surface = new NetSurface(new BufferGeometry().setAttribute('position', points));
  return { y, surface, points };
}

describe('vibração da rede', () => {
  it.each([-1, 1])(
    'propaga a pancada no sentido de entrada %i, com a antena presa',
    (direction) => {
      const { y, surface, points } = fixture();
      surface.hit(2, y, 0, direction * NET.fullSpeed);
      surface.present(2.04);
      const amplitude = points.getX(0);
      expect(direction * amplitude).toBeGreaterThan(0.08);
      expect(points.getX(1)).toBe(0);
      expect(points.getX(2)).toBe(0);
      expect(direction * (points.getX(3) - 0.01)).toBeGreaterThan(0.08);
      surface.present(2.12);
      expect(direction * points.getX(1)).toBeGreaterThan(0);
      expect(direction * points.getX(0)).toBeLessThan(0);
      expect(points.getX(2)).toBe(0);
      surface.present(2 + NET.duration + 0.1);
      expect(points.getX(0)).toBe(0);
      expect(points.getX(3)).toBeCloseTo(0.01);
      // Voltar à batida no replay reproduz a posição exata sem passos intermediários.
      surface.hit(4, y, 0, -3);
      surface.present(2.04);
      expect(points.getX(0)).toBe(amplitude);
      surface.clear();
      expect(points.getX(0)).toBe(0);
      surface.present(2.04);
      expect(points.getX(0)).toBe(0);
    },
  );

  it('poupa atualizações de buffer em repouso e não reage a bola abaixo do cordão', () => {
    const { surface, points } = fixture();
    surface.hit(1, 0.6, 0, 20);
    surface.present(1.05);
    expect(points.version).toBe(0);
  });
});
