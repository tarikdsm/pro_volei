import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import manifest from '../../assets-src/manifest.json';

const root = new URL('../../public/', import.meta.url);
describe('mídia distribuída com o jogo', () => {
  it('registra a pasta inteira e entrega a licença das fontes', () => {
    expect(readdirSync(new URL('assets/', root)).sort()).toEqual(
      manifest.map((entry) => entry.file).sort(),
    );
    expect(readFileSync(new URL('licenses/BarlowCondensed.txt', root), 'utf8')).toContain(
      'SIL OPEN FONT LICENSE Version 1.1',
    );
  });
  it.each(manifest)('$file respeita a autoria, a integridade e o limite de tamanho', (entry) => {
    const bytes = readFileSync(new URL('assets/' + entry.file, root));
    expect(entry.source).toBeTruthy();
    expect(entry.rights).toBeTruthy();
    expect(entry.fallback).toBeTruthy();
    expect(bytes.length).toBeLessThanOrEqual(entry.maxBytes);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(entry.sha256);
  });
});
