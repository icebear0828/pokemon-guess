import type { Generation, PokemonSearchItem } from '@pokemon/shared';

export interface FilterPokemonOptions {
  readonly excludedSlugs?: ReadonlySet<string>;
  readonly generations?: readonly Generation[];
  readonly limit?: number;
}

interface ScoredItem {
  readonly item: PokemonSearchItem;
  readonly score: number;
}

function normalizeQuery(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '');
}

function scorePokemonMatch(item: PokemonSearchItem, query: string): number | null {
  if (query.length === 0) {
    return 1000 + item.dexNumber;
  }

  const numericCandidate = query.replace(/^#/, '');
  const isNumericQuery = /^\d+$/.test(numericCandidate);
  const parsedNumber = isNumericQuery ? Number.parseInt(numericCandidate, 10) : Number.NaN;
  const dexStr = String(item.dexNumber);
  const paddedDex = dexStr.padStart(4, '0');

  const nameZhHans = item.nameZhHans.toLowerCase();
  const nameZhHant = item.nameZhHant.toLowerCase();
  const nameEn = item.nameEn.toLowerCase().replace(/\s+/g, '');
  const slugCompact = item.slug.toLowerCase().replace(/-/g, '');
  const pinyin = item.pinyin.toLowerCase().replace(/\s+/g, '');
  const initials = item.pinyinInitials.toLowerCase().replace(/\s+/g, '');

  if (
    (isNumericQuery && parsedNumber === item.dexNumber) ||
    nameZhHans === query ||
    nameZhHant === query ||
    nameEn === query ||
    item.slug === query ||
    pinyin === query ||
    initials === query
  ) {
    return 0;
  }

  if (
    nameZhHans.startsWith(query) ||
    nameZhHant.startsWith(query) ||
    nameEn.startsWith(query) ||
    slugCompact.startsWith(query) ||
    pinyin.startsWith(query) ||
    initials.startsWith(query)
  ) {
    return 10;
  }

  if (
    isNumericQuery &&
    (dexStr.startsWith(numericCandidate) || paddedDex.includes(numericCandidate))
  ) {
    return 20;
  }

  if (
    nameZhHans.includes(query) ||
    nameZhHant.includes(query) ||
    nameEn.includes(query) ||
    slugCompact.includes(query) ||
    pinyin.includes(query) ||
    initials.includes(query)
  ) {
    return 30;
  }

  return null;
}

export function filterPokemonCatalog(
  catalog: readonly PokemonSearchItem[],
  rawQuery: string,
  options: FilterPokemonOptions = {},
): PokemonSearchItem[] {
  const { excludedSlugs, generations, limit = 10 } = options;
  const generationSet =
    generations && generations.length > 0 ? new Set<Generation>(generations) : null;
  const query = normalizeQuery(rawQuery);

  const scored: ScoredItem[] = [];

  for (const item of catalog) {
    if (excludedSlugs?.has(item.slug)) {
      continue;
    }
    if (generationSet && !generationSet.has(item.generation)) {
      continue;
    }

    const score = scorePokemonMatch(item, query);
    if (score !== null) {
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => {
    if (a.score !== b.score) {
      return a.score - b.score;
    }
    return a.item.dexNumber - b.item.dexNumber;
  });

  return scored.slice(0, limit).map((entry) => entry.item);
}
