import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import {
  BALL_RADIUS,
  CONTACT,
  DIRECT_PLAY,
  PLAYER,
  ACTION_WINDOWS,
  SIMULATION_TIMING,
} from '../../core/constants';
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
      velocity += PLAYER.jumpGravity * frame;
      athlete.jumpY += velocity * frame;
      athlete.setContactAim(0, impact.y - athlete.jumpY, impact.z, frame * (lead + 1 - index));
      athlete.update(frame);
      if (index === lead - 3) expect(fingers().distanceTo(impact)).toBeGreaterThan(BALL_RADIUS);
    }
    expect(fingers().distanceTo(impact)).toBeLessThan(BALL_RADIUS);
  });
});
