import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveRepoRoot } from '../../src/infrastructure/config/env.js';
import { JsonMediaSeedSource } from '../../src/infrastructure/storage/index.js';

describe('curated media-appearances.json seed via JsonMediaSeedSource', () => {
  it('validates against MediaAppearanceSeedEntrySchema and covers Gen 1-9 iconic Pokemon', async () => {
    const seedPath = path.resolve(resolveRepoRoot(), 'data/seeds/media-appearances.json');
    const source = new JsonMediaSeedSource(seedPath);
    const parsed = await source.loadEntries();

    expect(parsed.length).toBeGreaterThanOrEqual(80);

    const slugs = new Set(parsed.map((entry) => entry.slug));
    expect(slugs.size).toBe(parsed.length);

    const requiredIconicSlugs = [
      'pikachu',
      'charizard',
      'gengar',
      'eevee',
      'snorlax',
      'mewtwo',
      'mew',
      'lugia',
      'celebi',
      'rayquaza',
      'jirachi',
      'lucario',
      'darkrai',
      'arceus',
      'zoroark',
      'greninja',
      'mimikyu',
      'zacian',
      'koraidon',
    ];

    for (const slug of requiredIconicSlugs) {
      expect(slugs.has(slug), `Expected curated seed to contain ${slug}`).toBe(true);
    }

    const dexNumbers = parsed
      .map((entry) => entry.dexNumber)
      .filter((dex): dex is number => dex !== undefined);
    expect(dexNumbers.some((d) => d >= 1 && d <= 151)).toBe(true);
    expect(dexNumbers.some((d) => d >= 152 && d <= 251)).toBe(true);
    expect(dexNumbers.some((d) => d >= 252 && d <= 386)).toBe(true);
    expect(dexNumbers.some((d) => d >= 387 && d <= 493)).toBe(true);
    expect(dexNumbers.some((d) => d >= 494 && d <= 649)).toBe(true);
    expect(dexNumbers.some((d) => d >= 650 && d <= 721)).toBe(true);
    expect(dexNumbers.some((d) => d >= 722 && d <= 809)).toBe(true);
    expect(dexNumbers.some((d) => d >= 810 && d <= 905)).toBe(true);
    expect(dexNumbers.some((d) => d >= 906 && d <= 1025)).toBe(true);
  });
});
