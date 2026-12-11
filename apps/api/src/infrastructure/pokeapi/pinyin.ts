import { pinyin } from 'pinyin-pro';

export interface PinyinResult {
  readonly pinyin: string;
  readonly pinyinInitials: string;
}

/**
 * Computes tone-less lowercase full pinyin and initials for Simplified Chinese
 * Pokemon names, stripping punctuation and non-ASCII trailing symbols.
 */
export function computePinyin(text: string): PinyinResult {
  const syllables = pinyin(text, {
    toneType: 'none',
    type: 'array',
    v: true,
  });

  const normalizedTokens: string[] = [];
  for (const syllable of syllables) {
    const cleaned = syllable.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (cleaned.length > 0) {
      normalizedTokens.push(cleaned);
    }
  }

  return {
    pinyin: normalizedTokens.join(''),
    pinyinInitials: normalizedTokens.map((token) => token[0] ?? '').join(''),
  };
}
