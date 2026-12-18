import { describe, it, expect, vi } from 'vitest';
import { synthesizeCourtSound, arenaImpulse } from './CourtFoley';
import { FloorAudio } from './FloorAudio';

function energy(signal: Float32Array): number {
  return signal.reduce((sum, v) => sum + v * v, 0);
}

describe('sons da quadra', () => {
  it.each([
    'spike',
    'serve',
    'pass',
    'set',
    'block',
    'floor',
    'net',
    'step',
    'shoe',
    'air',
    'clap',
  ] as const)('%s é finito, audível e tem margem no pico', (kind) => {
    const sound = synthesizeCourtSound(kind, 48000);
    const peak = sound.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    expect(peak).toBeCloseTo(0.84, 4);
    expect(energy(sound)).toBeGreaterThan(0.25);
    expect(Math.abs(sound[0])).toBeLessThan(0.001);
    expect(Math.abs(sound.at(-1)!)).toBeLessThan(0.016);
    expect(sound.every(Number.isFinite)).toBe(true);
  });

  it('a resposta da sala preserva o transiente, difere nos canais e decai', () => {
    const left = arenaImpulse(0, 44100);
    const right = arenaImpulse(1, 44100);
    expect(energy(left.subarray(0, 440))).toBe(0);
    expect(left[617]).not.toBe(right[617]);
    expect(energy(left.subarray(0, 3000))).toBeGreaterThan(energy(left.subarray(-3000)) * 100);
  });

  it('o som vem do lado do movimento e a aterrissagem não repete em pausa', () => {
    const sink = { footstep: vi.fn() };
    const floor = new FloorAudio(sink);
    const player = { pos: { z: -3 }, velocity: { x: 0, z: 0 }, jumpY: 0 };
    floor.update([player], 1 / 60, true);
    player.velocity.z = -4;
    floor.update([player], 1 / 60, true);
    expect(sink.footstep).toHaveBeenCalledWith(-0.5, 0.71, 'start');
    player.jumpY = 0.51;
    floor.update([player], 0.31, true);
    player.jumpY = 0;
    floor.update([player], 0, true);
    expect(sink.footstep).toHaveBeenCalledTimes(1);
    floor.update([player], 1 / 60, true);
    expect(sink.footstep).toHaveBeenCalledWith(-0.5, 1, 'land');
    floor.update([player], 0.45, true);
    expect(sink.footstep).toHaveBeenCalledTimes(2);
    player.velocity.z = 0;
    floor.update([player], 1 / 60, true);
    expect(sink.footstep).toHaveBeenLastCalledWith(-0.5, 0.52, 'brake');
  });
});
