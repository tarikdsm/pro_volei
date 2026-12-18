import { expect, it } from 'vitest';
import { TeamSide } from '../../core/constants';
import { RandomHub } from '../../core/random';
import { Match } from '../Match';
import { HeadlessBall } from '../simulation/HeadlessBall';
import { createHeadlessCharacter } from '../simulation/HeadlessCharacter';
import { createHeadlessHooks } from '../simulation/HeadlessHooks';
import type { SimulationTelemetryEvent } from '../simulation/SimulationTelemetry';

it('mostra a colega no neutro, permite corrigir ao vivo e respeita o último nome até o levantamento', () => {
  const contacts: number[] = [];
  let faults = 0;
  const match = new Match(createHeadlessHooks(), {
    random: new RandomHub(18),
    charFactory: createHeadlessCharacter,
    ball: new HeadlessBall(),
    telemetry: {
      emit(event: SimulationTelemetryEvent) {
        if (event.type === 'point' && event.cause === 'serve-net') {
          expect(event.lastKind).toBe('serve');
          expect(event.winner).toBe(TeamSide.HOME);
          faults++;
        }
        if (event.type === 'contact' && event.side === TeamSide.HOME) contacts.push(event.athlete);
      },
    },
  });
  const recipients = new Set<number>();
  let changes = 0;
  let tick = 0;
  let sequence = 0;
  for (let run = 0; run < 20; run++) {
    do {
      match.startMatch(1, 0);
    } while (match.servingTeam === TeamSide.HOME);
    contacts.length = 0;
    const previousFaults = faults;
    let prior = false;
    let lastName: number | undefined;
    let held: number | undefined;
    for (let step = 0; step < 400 && contacts.length < 2; step++) {
      const guide = match.view.guidance();
      const { contactIn, controlled, destination } = match.cameraFrameSnapshot();
      const t = contactIn ?? 10;
      let x = 0;
      let z = 0;
      if (guide.mode === 'receive' && controlled && destination) {
        if (guide.ready) {
          // Primeiro mostra a levantadora natural, depois corrige e solta o analógico.
          if (run % 4 !== 0 && t < 0.4 && t > 0.15) z = run % 2 ? -1 : 1;
          if (guide.recipient) {
            expect(guide.recipient.index).not.toBe(guide.athlete);
            if (lastName !== undefined && lastName !== guide.recipient.index) changes++;
            lastName = guide.recipient.index;
            if (t <= 0.14) {
              held ??= lastName;
              expect(lastName).toBe(held);
            }
          }
        } else {
          const dx = destination.x - controlled.x;
          const dz = destination.z - controlled.z;
          const distance = Math.hypot(dx, dz);
          if (distance > 0.45) {
            x = dx / distance;
            z = dz / distance;
          }
        }
      }
      const down = t < 0.11 && t > 0.08;
      const atMs = (++tick * 1000) / 60;
      match.update(1 / 60, {
        simulationTick: tick,
        sampledAtMs: atMs,
        screenAxis: { right: z, up: x },
        courtAxis: { x, z },
        actionDown: down,
        actionEdges:
          down === prior
            ? []
            : [{ kind: down ? 'press' : 'release', source: 'gamepad', atMs, sequence: sequence++ }],
        cancellations: [],
      });
      prior = down;
      match.present(1);
      if (faults !== previousFaults) break;
    }
    if (faults !== previousFaults) {
      expect(contacts).toHaveLength(0);
      expect(match.view.guidance().mode).toBe('none');
      continue;
    }
    expect(held).toBeDefined();
    expect(contacts).toHaveLength(2);
    expect(contacts[1]).toBe(lastName);
    recipients.add(contacts[1]);
  }
  expect(faults).toBeGreaterThan(0);
  expect(faults).toBeLessThan(5);
  expect(changes).toBeGreaterThan(3);
  expect(recipients.size).toBeGreaterThanOrEqual(3);
});
