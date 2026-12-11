import type {
  BaseStats,
  Generation,
  MediaAppearance,
  MergedPokemon,
  PokemonBaseRecord,
  PokemonOverrideRecord,
  PokemonSearchItem,
  PokemonType,
  RevealRegions,
} from '@pokemon/shared';

export interface PokemonDisplayNames {
  readonly zhHans: string;
  readonly zhHant: string;
  readonly en: string;
}

export interface PinyinResult {
  readonly pinyin: string;
  readonly pinyinInitials: string;
}

export type PinyinResolver = (nameZhHans: string) => PinyinResult;

function dedupeStrings(items: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (trimmed.length > 0 && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

/**
 * Aggregate representing a Pokémon catalog entry composed from immutable PokéAPI base data
 * and an optional non-destructive administrative/curated override layer.
 */
export class PokemonEntry {
  private readonly record: MergedPokemon;

  private constructor(record: MergedPokemon) {
    this.record = record;
  }

  static fromMerged(merged: MergedPokemon): PokemonEntry {
    return new PokemonEntry({
      ...merged,
      aliases: [...merged.aliases],
      types: [...merged.types],
      stats: { ...merged.stats },
      abilities: [...merged.abilities],
      debutGames: [...merged.debutGames],
      flavorTextsZh: [...merged.flavorTextsZh],
      flavorTextsEn: [...merged.flavorTextsEn],
      mediaAppearances: merged.mediaAppearances.map((m) => ({ ...m })),
      customExtraHints: [...merged.customExtraHints],
      revealRegions: merged.revealRegions
        ? {
            stage3: merged.revealRegions.stage3.map((c) => ({ ...c })),
            stage4: merged.revealRegions.stage4.map((c) => ({ ...c })),
          }
        : null,
    });
  }

  static compose(
    base: PokemonBaseRecord,
    override: PokemonOverrideRecord | null,
    pinyinResolver?: PinyinResolver,
  ): PokemonEntry {
    const nameZhHans = override?.customNames?.zhHans ?? base.nameZhHans;
    const nameZhHant = override?.customNames?.zhHant ?? base.nameZhHant;
    const nameEn = override?.customNames?.en ?? base.nameEn;

    const pinyinChanged = nameZhHans !== base.nameZhHans;
    const computedPinyin: PinyinResult =
      pinyinChanged && pinyinResolver
        ? pinyinResolver(nameZhHans)
        : { pinyin: base.pinyin, pinyinInitials: base.pinyinInitials };

    const aliases = dedupeStrings([...base.aliases, ...(override?.customAliases ?? [])]);

    const merged: MergedPokemon = {
      ...base,
      nameZhHans,
      nameZhHant,
      nameEn,
      pinyin: computedPinyin.pinyin,
      pinyinInitials: computedPinyin.pinyinInitials,
      aliases,
      enabled: override ? override.enabled : true,
      assetKey: override?.customAssetKey ?? base.baseAssetKey,
      mediaAppearances: override?.mediaAppearances
        ? override.mediaAppearances.map((m) => ({ ...m }))
        : [],
      customLoreZh: override?.customLoreZh ?? null,
      customExtraHints: override?.customExtraHints ? [...override.customExtraHints] : [],
      revealRegions: override?.revealRegions
        ? {
            stage3: override.revealRegions.stage3.map((c) => ({ ...c })),
            stage4: override.revealRegions.stage4.map((c) => ({ ...c })),
          }
        : null,
      hasOverride: override !== null,
    };

    return new PokemonEntry(merged);
  }

  get slug(): string {
    return this.record.slug;
  }

  get dexNumber(): number {
    return this.record.dexNumber;
  }

  get generation(): Generation {
    return this.record.generation;
  }

  get regionZh(): string {
    return this.record.regionZh;
  }

  get regionEn(): string {
    return this.record.regionEn;
  }

  get nameZhHans(): string {
    return this.record.nameZhHans;
  }

  get nameZhHant(): string {
    return this.record.nameZhHant;
  }

  get nameEn(): string {
    return this.record.nameEn;
  }

  get genusZh(): string {
    return this.record.genusZh;
  }

  get genusEn(): string {
    return this.record.genusEn;
  }

  get types(): readonly PokemonType[] {
    return this.record.types;
  }

  get stats(): BaseStats {
    return { ...this.record.stats };
  }

  get abilities(): readonly string[] {
    return this.record.abilities;
  }

  get debutGames(): readonly string[] {
    return this.record.debutGames;
  }

  get evolutionHintZh(): string {
    return this.record.evolutionHintZh;
  }

  get flavorTextsZh(): readonly string[] {
    return this.record.flavorTextsZh;
  }

  get flavorTextsEn(): readonly string[] {
    return this.record.flavorTextsEn;
  }

  get baseAssetKey(): string {
    return this.record.baseAssetKey;
  }

  get customLoreZh(): string | null {
    return this.record.customLoreZh;
  }

  get mediaAppearances(): readonly MediaAppearance[] {
    return this.record.mediaAppearances;
  }

  get customExtraHints(): readonly string[] {
    return this.record.customExtraHints;
  }

  get revealRegions(): RevealRegions | null {
    return this.record.revealRegions;
  }

  get hasOverride(): boolean {
    return this.record.hasOverride;
  }

  isPlayable(): boolean {
    return this.record.enabled;
  }

  getAssetKey(): string {
    return this.record.assetKey;
  }

  getDisplayNames(): PokemonDisplayNames {
    return {
      zhHans: this.record.nameZhHans,
      zhHant: this.record.nameZhHant,
      en: this.record.nameEn,
    };
  }

  getEffectiveLore(): { readonly zh: string | null; readonly en: string | null } {
    const custom = this.record.customLoreZh?.trim();
    const zh = custom && custom.length > 0 ? custom : (this.record.flavorTextsZh[0]?.trim() || null);
    const en = this.record.flavorTextsEn[0]?.trim() || null;
    return { zh, en };
  }

  getEffectiveAliases(): readonly string[] {
    return [...this.record.aliases];
  }

  /**
   * Produces the strictly spoiler-safe 8-field search index DTO.
   */
  toSearchItem(): PokemonSearchItem {
    return {
      slug: this.record.slug,
      dexNumber: this.record.dexNumber,
      nameZhHans: this.record.nameZhHans,
      nameZhHant: this.record.nameZhHant,
      nameEn: this.record.nameEn,
      pinyin: this.record.pinyin,
      pinyinInitials: this.record.pinyinInitials,
      generation: this.record.generation,
    };
  }

  toMergedRecord(): MergedPokemon {
    return {
      ...this.record,
      aliases: [...this.record.aliases],
      types: [...this.record.types],
      stats: { ...this.record.stats },
      abilities: [...this.record.abilities],
      debutGames: [...this.record.debutGames],
      flavorTextsZh: [...this.record.flavorTextsZh],
      flavorTextsEn: [...this.record.flavorTextsEn],
      mediaAppearances: this.record.mediaAppearances.map((m) => ({ ...m })),
      customExtraHints: [...this.record.customExtraHints],
      revealRegions: this.record.revealRegions
        ? {
            stage3: this.record.revealRegions.stage3.map((c) => ({ ...c })),
            stage4: this.record.revealRegions.stage4.map((c) => ({ ...c })),
          }
        : null,
    };
  }
}
