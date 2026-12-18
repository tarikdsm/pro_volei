import { describe, expect, it } from 'vitest';
import { Match } from '../Match';
import { RandomHub } from '../../core/random';
import { HeadlessBall } from '../simulation/HeadlessBall';
import { createHeadlessCharacter } from '../simulation/HeadlessCharacter';
import { createHeadlessHooks } from '../simulation/HeadlessHooks';
import type { SimulationTelemetryEvent } from '../simulation/SimulationTelemetry';

describe('treino de ataque', () => {
  it.each([-1, 0, 1])(
    'aceita levantamento na faixa %i e cortada com comando humano real',
    (lane) => {
      const hooks = createHeadlessHooks();
      const events: SimulationTelemetryEvent[] = [];
      const match = new Match(hooks, {
        random: new RandomHub(14),
        charFactory: createHeadlessCharacter,
        ball: new HeadlessBall(),
        telemetry: {
          emit(event) {
            events.push(event);
          },
        },
      });
      match.startMatch(1, 0, { practice: true });
      let down = false;
      let attackAt = -1;
      let recipient: number | undefined;
      for (let tick = 1; tick < 560; tick++) {
        const guide = match.view.guidance();
        const contact = match.cameraFrameSnapshot().contactIn ?? 5;
        const set = guide.mode === 'set';
        if (set) recipient = guide.recipient?.index;
        const press = guide.mode === 'attack' && !down && contact <= 0.267;
        if (press) {
          expect(guide.attack?.blockers.length).toBeGreaterThan(0);
          attackAt = tick;
          down = true;
        }
        match.update(1 / 60, {
          simulationTick: tick,
          sampledAtMs: (tick * 1000) / 60,
          actionEdges: press
            ? [{ kind: 'press', source: 'keyboard', atMs: (tick * 1000) / 60, sequence: 1 }]
            : [],
          actionDown: down,
          cancellations: [],
          screenAxis: { right: 0, up: 0 },
          courtAxis: set ? { x: lane === 0 ? 1 : 0, z: lane } : { x: 0.5, z: 0 },
        });
        if (attackAt > 0 && tick - attackAt > 22) break;
      }
      const contacts = events.filter((e) => e.type === 'contact');
      expect(contacts.slice(0, 3).map((e) => e.kind)).toEqual(['pass', 'set', 'spike']);
      expect(contacts[2].athlete).toBe(recipient);
      expect(contacts[2].point.z * lane).toBeGreaterThanOrEqual(lane === 0 ? 0 : 2.8);
      expect(contacts[2].quality).toBeGreaterThan(0.85);
      expect(hooks.feedbackEvents.at(-1)?.context).toBe('attack');
    },
  );
});
