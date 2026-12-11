import type { MergedPokemon } from '@pokemon/shared';
import type { PokemonEntry } from './PokemonEntry.js';

export const REDACTION_MASK = '███';

export type RedactableTarget =
  | PokemonEntry
  | Pick<MergedPokemon, 'nameZhHans' | 'nameZhHant' | 'nameEn' | 'aliases' | 'slug'>;

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripDiacritics(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function isAsciiTerm(term: string): boolean {
  return /^[\x20-\x7E]+$/.test(term);
}

/**
 * Normalizes raw PokéAPI / custom flavor text whitespace (form-feeds, line breaks)
 * without introducing awkward spaces inside CJK sentences.
 */
export function normalizeFlavorText(raw: string): string {
  const withoutCjkBreaks = raw.replace(
    /(?<=[\u3000-\u303F\u4E00-\u9FFF\uFF00-\uFFEF])[\f\r\n]+(?=[\u3000-\u303F\u4E00-\u9FFF\uFF00-\uFFEF])/g,
    '',
  );
  return withoutCjkBreaks.replace(/[\f\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

function extractAliases(target: RedactableTarget): readonly string[] {
  if ('getEffectiveAliases' in target && typeof target.getEffectiveAliases === 'function') {
    return target.getEffectiveAliases();
  }
  return (target as Pick<MergedPokemon, 'aliases'>).aliases;
}

function collectRedactionTerms(target: RedactableTarget): string[] {
  const rawTerms: string[] = [
    target.nameZhHans,
    target.nameZhHant,
    target.nameEn,
    ...extractAliases(target),
  ];

  const asciiName = stripDiacritics(target.nameEn);
  if (asciiName !== target.nameEn) {
    rawTerms.push(asciiName);
  }
  if (target.slug.length >= 3) {
    rawTerms.push(target.slug);
  }

  const seen = new Set<string>();
  const terms: string[] = [];

  for (const raw of rawTerms) {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      continue;
    }
    if (isAsciiTerm(trimmed) && trimmed.length < 2) {
      continue;
    }
    const dedupeKey = trimmed.toLowerCase();
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    terms.push(trimmed);
  }

  // Match longer names/aliases before shorter substrings
  terms.sort((a, b) => b.length - a.length);
  return terms;
}

/**
 * Redacts all zh-Hans, zh-Hant, English names (case-insensitive, including plural/possessive),
 * and aliases of the target Pokémon from text, replacing them with `███`.
 */
export function redactPokemonLore(text: string, target: RedactableTarget): string {
  let result = normalizeFlavorText(text);
  if (result.length === 0) {
    return result;
  }

  const terms = collectRedactionTerms(target);
  for (const term of terms) {
    const escaped = escapeRegExp(term);
    if (isAsciiTerm(term) && /[A-Za-z0-9]/.test(term)) {
      const startsAlphaNum = /^[A-Za-z0-9]/.test(term);
      const endsAlphaNum = /[A-Za-z0-9]$/.test(term);
      const prefix = startsAlphaNum ? '(?<![A-Za-z0-9])' : '';
      const suffix = endsAlphaNum ? '(?:s)?(?![A-Za-z0-9])' : '';
      const regex = new RegExp(`${prefix}${escaped}${suffix}`, 'gi');
      result = result.replace(regex, REDACTION_MASK);
    } else {
      const regex = new RegExp(escaped, 'giu');
      result = result.replace(regex, REDACTION_MASK);
    }
  }

  return result;
}

export const LoreRedactor = {
  mask: REDACTION_MASK,
  normalize: normalizeFlavorText,
  redact: redactPokemonLore,
} as const;
