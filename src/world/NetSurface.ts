import { MathUtils, type BufferAttribute, type BufferGeometry } from 'three';
import { COURT, NET } from '../core/constants';

interface Impact {
  seconds: number;
  height: number;
  z: number;
  amplitude: number;
}

/**
 * Malha e faixas compartilham uma onda amortecida. O tempo é absoluto para que
 * rever a batida, pausar ou pular até outro quadro nunca exija integrar a malha.
 * As posições já estão em coordenadas da quadra, com a rede no plano x = 0.
 */
export class NetSurface {
  private readonly surfaces: { positions: BufferAttribute; rest: Float32Array }[] = [];
  private readonly hits: Impact[] = [];
  private deformed = false;

  constructor(...geometries: BufferGeometry[]) {
    for (const geometry of geometries) {
      const positions = geometry.getAttribute('position') as BufferAttribute;
      const rest = new Float32Array(positions.count);
      for (let i = 0; i < rest.length; i++) rest[i] = positions.getX(i);
      this.surfaces.push({ positions, rest });
    }
  }

  clear(): void {
    this.hits.length = 0;
    this.present(0);
  }

  hit(seconds: number, y: number, z: number, vx: number): void {
    if (y < COURT.netHeight - 1.1) return;
    if (this.hits.length === NET.history) this.hits.shift();
    this.hits.push({
      seconds,
      height: Math.min(COURT.netHeight, y),
      z,
      amplitude: NET.maxDisplacement * MathUtils.clamp(vx / NET.fullSpeed, -1, 1),
    });
  }

  present(seconds: number): void {
    let hit: Impact | undefined;
    for (let i = this.hits.length - 1; i >= 0; --i) {
      const item = this.hits[i];
      if (item.seconds > seconds) continue;
      if (seconds - item.seconds < NET.duration) hit = item;
      break;
    }
    if (!hit && !this.deformed) return;
    this.deformed = !!hit;
    for (const { positions, rest } of this.surfaces) {
      for (let i = 0; i < positions.count; i++) {
        let offset = 0;
        if (hit) {
          const z = positions.getZ(i);
          const dy = positions.getY(i) - hit.height;
          const distance = Math.abs(z - hit.z);
          const t = seconds - hit.seconds - distance / NET.waveSpeed;
          const pin = MathUtils.clamp((COURT.halfWidth - Math.abs(z)) * 3, 0, 1);
          if (t > 0 && pin > 0) {
            offset =
              pin *
              hit.amplitude *
              Math.sin(NET.frequency * t) *
              Math.exp(-NET.damping * t - 1.12 * distance - 2.5 * dy * dy);
          }
        }
        positions.setX(i, rest[i] + offset);
      }
      positions.needsUpdate = true;
    }
  }
}
