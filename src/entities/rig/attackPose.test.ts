import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import {
  BALL_RADIUS,
  BLOCK,
  COURT,
  CONTACT,
  DIRECT_PLAY,
  PLAYER,
  ACTION_WINDOWS,
  SIMULATION_TIMING,
} from '../../core/constants';
import { jumpHeight } from '../../game/mechanics/jump';
import { RiggedCharacter } from './RiggedCharacter';
import { HOME_ROSTER, AWAY_ROSTER } from './roster';

describe('contato da cortada', () => {
  it.each([...HOME_ROSTER, ...AWAY_ROSTER])('a mão de $name toca a bola no ápice', (entry) => {
    const athlete = new RiggedCharacter({ ...entry, jersey: 0, shorts: 0 }, { decalTexture: null });
    const frame = 1 / SIMULATION_TIMING.hz;
    const lead = ACTION_WINDOWS.attackIdealTicks;
    for (let i = 0; i < 50; i++) athlete.update(frame);
    athlete.setAction('spikeWindup');
    const impact = new Vector3(0, CONTACT.spike, DIRECT_PLAY.contactOffset);
    let velocity = PLAYER.jumpVel;
    const fingers = () =>
      athlete.root.getObjectByName('handR')!.localToWorld(new Vector3(0, -0.15, 0));
    for (let index = 1; index <= lead; index++) {
      athlete.jumpY = jumpHeight(athlete.jumpY, velocity, frame);
      velocity += PLAYER.jumpGravity * frame;
      athlete.setContactAim(0, impact.y - athlete.jumpY, impact.z, frame * (lead + 1 - index));
      athlete.update(frame);
      if (index === lead - 3) expect(fingers().distanceTo(impact)).toBeGreaterThan(BALL_RADIUS);
    }
    expect(fingers().distanceTo(impact)).toBeLessThan(BALL_RADIUS);
  });
});

describe('alcance do bloqueio', () => {
  it.each([...HOME_ROSTER, ...AWAY_ROSTER])(
    'as mãos de $name fecham a trajetória indicada do outro lado da rede',
    (entry) => {
      const athlete = new RiggedCharacter(
        { ...entry, jersey: 0, shorts: 0 },
        { decalTexture: null },
      );
      const frame = 1 / SIMULATION_TIMING.hz;
      athlete.guard = true;
      for (let i = 0; i < 40; i++) athlete.update(frame);
      athlete.setAction('block');
      for (let i = 1; i <= 18; i++) {
        athlete.jumpY = jumpHeight(0, PLAYER.blockJumpVel, i * frame);
        athlete.update(frame);

        for (const side of ['L', 'R']) {
          const tip = athlete.root
            .getObjectByName('hand' + side)!
            .localToWorld(new Vector3(0, -0.18, 0.022));
          if (tip.y < COURT.netHeight) expect(tip.z).toBeLessThan(BLOCK.netX);
          if (i < 10) continue;
          const top = DIRECT_PLAY.handHeight + athlete.jumpY;
          expect(Math.abs(tip.y + BALL_RADIUS - top)).toBeLessThan(BALL_RADIUS);
          expect(Math.abs(Math.abs(tip.x) + BALL_RADIUS - DIRECT_PLAY.handSpan)).toBeLessThan(0.05);
          expect(Math.abs(tip.z - BLOCK.netX)).toBeLessThan(BALL_RADIUS);
        }
      }
    },
  );
});
