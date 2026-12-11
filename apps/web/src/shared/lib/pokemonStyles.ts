import type { MediaAppearanceType, PokemonType, StatKey } from '@pokemon/shared';

export interface TypePalette {
  readonly bg: string;
  readonly text: string;
  readonly border: string;
}

/**
 * Official-inspired solid Pokédex type pill colors engineered for crisp WCAG contrast
 * on both Archival Ivory (light) and Collector's Midnight Folio (dark) surfaces.
 */
export const POKEMON_TYPE_PALETTES: Readonly<Record<PokemonType, TypePalette>> = {
  normal: { bg: '#6D685E', text: '#FFFFFF', border: '#4A463F' },
  fire: { bg: '#DC4318', text: '#FFFFFF', border: '#9E2A0B' },
  water: { bg: '#2563EB', text: '#FFFFFF', border: '#1D4ED8' },
  electric: { bg: '#EAB308', text: '#1C1917', border: '#A16207' },
  grass: { bg: '#15803D', text: '#FFFFFF', border: '#166534' },
  ice: { bg: '#0891B2', text: '#FFFFFF', border: '#155E75' },
  fighting: { bg: '#B91C1C', text: '#FFFFFF', border: '#7F1D1D' },
  poison: { bg: '#9333EA', text: '#FFFFFF', border: '#6B21A8' },
  ground: { bg: '#B45309', text: '#FFFFFF', border: '#78350F' },
  flying: { bg: '#4F46E5', text: '#FFFFFF', border: '#3730A3' },
  psychic: { bg: '#DB2777', text: '#FFFFFF', border: '#9D174D' },
  bug: { bg: '#65A30D', text: '#FFFFFF', border: '#3F6212' },
  rock: { bg: '#78716C', text: '#FFFFFF', border: '#44403C' },
  ghost: { bg: '#6D28D9', text: '#FFFFFF', border: '#4C1D95' },
  dragon: { bg: '#4338CA', text: '#FFFFFF', border: '#312E81' },
  dark: { bg: '#374151', text: '#FFFFFF', border: '#1F2937' },
  steel: { bg: '#475569', text: '#FFFFFF', border: '#334155' },
  fairy: { bg: '#E11D48', text: '#FFFFFF', border: '#9F1239' },
} as const;

export const STAT_BAR_HEX: Readonly<Record<StatKey, string>> = {
  hp: '#DC2626',
  atk: '#EA580C',
  def: '#CA8A04',
  spa: '#2563EB',
  spd: '#059669',
  spe: '#9333EA',
} as const;

export const MEDIA_TYPE_LABELS_ZH: Readonly<Record<MediaAppearanceType, string>> = {
  movie: '剧场版',
  anime: '动画',
  manga: '漫画',
  game: '衍生游戏',
  other: '特别企划',
} as const;

export const MEDIA_TYPE_COLORS: Readonly<Record<MediaAppearanceType, TypePalette>> = {
  movie: { bg: '#E3350D', text: '#FFFFFF', border: '#991B1B' },
  anime: { bg: '#2563EB', text: '#FFFFFF', border: '#1E40AF' },
  manga: { bg: '#059669', text: '#FFFFFF', border: '#065F46' },
  game: { bg: '#7C3AED', text: '#FFFFFF', border: '#5B21B6' },
  other: { bg: '#57534E', text: '#FFFFFF', border: '#292524' },
} as const;
