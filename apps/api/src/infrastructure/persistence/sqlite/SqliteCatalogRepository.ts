import { createHash } from 'node:crypto';
import type Database from 'better-sqlite3';
import { asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import {
  BaseStatsSchema,
  CustomNamesSchema,
  GenerationSchema,
  MediaAppearanceSchema,
  PokemonTypeSchema,
  RevealRegionsSchema,
  type MediaAppearanceSeedEntry,
  type PokemonBaseRecord,
  type PokemonOverrideRecord,
  type PokemonSearchItem,
} from '@pokemon/shared';
import { PokemonEntry } from '../../../domain/catalog/PokemonEntry.js';
import type {
  BatchOverridePatchItem,
  CatalogListFilter,
  CatalogSearchIndexResult,
  MediaSeedLoadOptions,
  MediaSeedLoadResult,
  OverridePatchInput,
  PokemonCatalogRepository,
  PokemonDetailRecord,
  SearchIndexFilter,
} from '../../../domain/catalog/ports.js';
import { DomainError } from '../../../domain/shared/DomainError.js';
import { computePinyin } from '../../pokeapi/pinyin.js';
import type { AppDatabase } from './client.js';
import {
  pokemonBase,
  pokemonOverrides,
  type PokemonBaseRow,
  type PokemonOverrideRow,
} from './schema.js';

const StringArraySchema = z.array(z.string());
const PokemonTypeArraySchema = z.array(PokemonTypeSchema).min(1);
const MediaAppearanceArraySchema = z.array(MediaAppearanceSchema);

function parseJsonColumn<T>(raw: string, schema: z.ZodType<T>, context: string): T {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid JSON in ${context}: ${String(error)}`);
  }
  return schema.parse(parsed);
}

function parseNullableJsonColumn<T>(
  raw: string | null,
  schema: z.ZodType<T>,
  context: string,
): T | null {
  if (raw === null) {
    return null;
  }
  return parseJsonColumn(raw, schema, context);
}

export function rowToPokemonBase(row: PokemonBaseRow): PokemonBaseRecord {
  return {
    slug: row.slug,
    dexNumber: row.dexNumber,
    formKey: row.formKey,
    isDefaultForm: row.isDefaultForm === 1,
    generation: GenerationSchema.parse(row.generation),
    regionZh: row.regionZh,
    regionEn: row.regionEn,
    nameZhHans: row.nameZhHans,
    nameZhHant: row.nameZhHant,
    nameEn: row.nameEn,
    pinyin: row.pinyin,
    pinyinInitials: row.pinyinInitials,
    aliases: parseJsonColumn(row.aliasesJson, StringArraySchema, `${row.slug}.aliases_json`),
    genusZh: row.genusZh,
    genusEn: row.genusEn,
    types: parseJsonColumn(row.typesJson, PokemonTypeArraySchema, `${row.slug}.types_json`),
    stats: parseJsonColumn(row.statsJson, BaseStatsSchema, `${row.slug}.stats_json`),
    abilities: parseJsonColumn(row.abilitiesJson, StringArraySchema, `${row.slug}.abilities_json`),
    debutGames: parseJsonColumn(
      row.debutGamesJson,
      StringArraySchema,
      `${row.slug}.debut_games_json`,
    ),
    evolutionHintZh: row.evolutionHintZh,
    flavorTextsZh: parseJsonColumn(
      row.flavorTextsZhJson,
      StringArraySchema,
      `${row.slug}.flavor_texts_zh_json`,
    ),
    flavorTextsEn: parseJsonColumn(
      row.flavorTextsEnJson,
      StringArraySchema,
      `${row.slug}.flavor_texts_en_json`,
    ),
    baseAssetKey: row.baseAssetKey,
    syncedAt: row.syncedAt,
  };
}

export function rowToPokemonOverride(row: PokemonOverrideRow): PokemonOverrideRecord {
  return {
    slug: row.slug,
    enabled: row.enabled === 1,
    customNames: parseNullableJsonColumn(
      row.customNamesJson,
      CustomNamesSchema,
      `${row.slug}.custom_names_json`,
    ),
    customAliases: parseNullableJsonColumn(
      row.customAliasesJson,
      StringArraySchema,
      `${row.slug}.custom_aliases_json`,
    ),
    customLoreZh: row.customLoreZh,
    mediaAppearances: parseNullableJsonColumn(
      row.mediaAppearancesJson,
      MediaAppearanceArraySchema,
      `${row.slug}.media_appearances_json`,
    ),
    customExtraHints: parseNullableJsonColumn(
      row.customExtraHintsJson,
      StringArraySchema,
      `${row.slug}.custom_extra_hints_json`,
    ),
    customAssetKey: row.customAssetKey,
    revealRegions: parseNullableJsonColumn(
      row.revealRegionsJson,
      RevealRegionsSchema,
      `${row.slug}.reveal_regions_json`,
    ),
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt,
  };
}

export class SqliteCatalogRepository implements PokemonCatalogRepository {
  private readonly searchIndexCache = new Map<string, CatalogSearchIndexResult>();
  private searchIndexCacheHits = 0;

  constructor(
    private readonly db: AppDatabase,
    private readonly sqlite: Database.Database,
  ) {}

  /** Exposed for observability & cache-invalidation tests. */
  public getSearchIndexCacheStats(): { readonly size: number; readonly hits: number } {
    return {
      size: this.searchIndexCache.size,
      hits: this.searchIndexCacheHits,
    };
  }

  public invalidateSearchIndexCache(): void {
    this.searchIndexCache.clear();
  }

  private upsertBaseSync(record: PokemonBaseRecord): void {
    const values = {
      slug: record.slug,
      dexNumber: record.dexNumber,
      formKey: record.formKey,
      isDefaultForm: record.isDefaultForm ? 1 : 0,
      generation: record.generation,
      regionZh: record.regionZh,
      regionEn: record.regionEn,
      nameZhHans: record.nameZhHans,
      nameZhHant: record.nameZhHant,
      nameEn: record.nameEn,
      pinyin: record.pinyin,
      pinyinInitials: record.pinyinInitials,
      aliasesJson: JSON.stringify(record.aliases),
      genusZh: record.genusZh,
      genusEn: record.genusEn,
      typesJson: JSON.stringify(record.types),
      statsJson: JSON.stringify(record.stats),
      abilitiesJson: JSON.stringify(record.abilities),
      debutGamesJson: JSON.stringify(record.debutGames),
      evolutionHintZh: record.evolutionHintZh,
      flavorTextsZhJson: JSON.stringify(record.flavorTextsZh),
      flavorTextsEnJson: JSON.stringify(record.flavorTextsEn),
      baseAssetKey: record.baseAssetKey,
      syncedAt: record.syncedAt,
    };

    this.db
      .insert(pokemonBase)
      .values(values)
      .onConflictDoUpdate({
        target: pokemonBase.slug,
        set: {
          dexNumber: values.dexNumber,
          formKey: values.formKey,
          isDefaultForm: values.isDefaultForm,
          generation: values.generation,
          regionZh: values.regionZh,
          regionEn: values.regionEn,
          nameZhHans: values.nameZhHans,
          nameZhHant: values.nameZhHant,
          nameEn: values.nameEn,
          pinyin: values.pinyin,
          pinyinInitials: values.pinyinInitials,
          aliasesJson: values.aliasesJson,
          genusZh: values.genusZh,
          genusEn: values.genusEn,
          typesJson: values.typesJson,
          statsJson: values.statsJson,
          abilitiesJson: values.abilitiesJson,
          debutGamesJson: values.debutGamesJson,
          evolutionHintZh: values.evolutionHintZh,
          flavorTextsZhJson: values.flavorTextsZhJson,
          flavorTextsEnJson: values.flavorTextsEnJson,
          baseAssetKey: values.baseAssetKey,
          syncedAt: values.syncedAt,
        },
      })
      .run();
  }

  private upsertOverrideSync(
    slug: string,
    patch: OverridePatchInput,
    updatedBy: string,
    nowIso: string,
  ): PokemonOverrideRecord {
    const existingBase = this.db
      .select({ slug: pokemonBase.slug })
      .from(pokemonBase)
      .where(eq(pokemonBase.slug, slug))
      .get();

    if (!existingBase) {
      throw new DomainError(
        'NOT_FOUND',
        'POKEMON_NOT_FOUND',
        `Pokemon base record not found for slug "${slug}"`,
      );
    }

    const existingRow = this.db
      .select()
      .from(pokemonOverrides)
      .where(eq(pokemonOverrides.slug, slug))
      .get();

    const enabled =
      patch.enabled !== undefined
        ? patch.enabled
          ? 1
          : 0
        : (existingRow?.enabled ?? 1);

    const customNamesJson =
      patch.customNames !== undefined
        ? patch.customNames === null
          ? null
          : JSON.stringify(patch.customNames)
        : (existingRow?.customNamesJson ?? null);

    const customAliasesJson =
      patch.customAliases !== undefined
        ? patch.customAliases === null
          ? null
          : JSON.stringify(patch.customAliases)
        : (existingRow?.customAliasesJson ?? null);

    const customLoreZh =
      patch.customLoreZh !== undefined
        ? patch.customLoreZh
        : (existingRow?.customLoreZh ?? null);

    const mediaAppearancesJson =
      patch.mediaAppearances !== undefined
        ? patch.mediaAppearances === null
          ? null
          : JSON.stringify(patch.mediaAppearances)
        : (existingRow?.mediaAppearancesJson ?? null);

    const customExtraHintsJson =
      patch.customExtraHints !== undefined
        ? patch.customExtraHints === null
          ? null
          : JSON.stringify(patch.customExtraHints)
        : (existingRow?.customExtraHintsJson ?? null);

    const customAssetKey =
      patch.customAssetKey !== undefined
        ? patch.customAssetKey
        : (existingRow?.customAssetKey ?? null);

    const revealRegionsJson =
      patch.revealRegions !== undefined
        ? patch.revealRegions === null
          ? null
          : JSON.stringify(patch.revealRegions)
        : (existingRow?.revealRegionsJson ?? null);

    const rowToSave: PokemonOverrideRow = {
      slug,
      enabled,
      customNamesJson,
      customAliasesJson,
      customLoreZh,
      mediaAppearancesJson,
      customExtraHintsJson,
      customAssetKey,
      revealRegionsJson,
      updatedBy,
      updatedAt: nowIso,
    };

    this.db
      .insert(pokemonOverrides)
      .values(rowToSave)
      .onConflictDoUpdate({
        target: pokemonOverrides.slug,
        set: {
          enabled: rowToSave.enabled,
          customNamesJson: rowToSave.customNamesJson,
          customAliasesJson: rowToSave.customAliasesJson,
          customLoreZh: rowToSave.customLoreZh,
          mediaAppearancesJson: rowToSave.mediaAppearancesJson,
          customExtraHintsJson: rowToSave.customExtraHintsJson,
          customAssetKey: rowToSave.customAssetKey,
          revealRegionsJson: rowToSave.revealRegionsJson,
          updatedBy: rowToSave.updatedBy,
          updatedAt: rowToSave.updatedAt,
        },
      })
      .run();

    return rowToPokemonOverride(rowToSave);
  }

  async findDetailBySlug(slug: string): Promise<PokemonDetailRecord | null> {
    const joined = this.db
      .select({
        base: pokemonBase,
        override: pokemonOverrides,
      })
      .from(pokemonBase)
      .leftJoin(pokemonOverrides, eq(pokemonBase.slug, pokemonOverrides.slug))
      .where(eq(pokemonBase.slug, slug))
      .get();

    if (!joined) {
      return null;
    }

    const base = rowToPokemonBase(joined.base);
    const override = joined.override ? rowToPokemonOverride(joined.override) : null;
    const entry = PokemonEntry.compose(base, override, computePinyin);

    return {
      base,
      override,
      merged: entry.toMergedRecord(),
    };
  }

  async findBySlug(slug: string): Promise<PokemonEntry | null> {
    const joined = this.db
      .select({
        base: pokemonBase,
        override: pokemonOverrides,
      })
      .from(pokemonBase)
      .leftJoin(pokemonOverrides, eq(pokemonBase.slug, pokemonOverrides.slug))
      .where(eq(pokemonBase.slug, slug))
      .get();

    if (!joined) {
      return null;
    }

    const base = rowToPokemonBase(joined.base);
    const override = joined.override ? rowToPokemonOverride(joined.override) : null;
    return PokemonEntry.compose(base, override, computePinyin);
  }

  async findByDexNumber(
    dexNumber: number,
    defaultFormOnly = true,
  ): Promise<PokemonEntry | null> {
    const rows = this.db
      .select({
        base: pokemonBase,
        override: pokemonOverrides,
      })
      .from(pokemonBase)
      .leftJoin(pokemonOverrides, eq(pokemonBase.slug, pokemonOverrides.slug))
      .where(eq(pokemonBase.dexNumber, dexNumber))
      .orderBy(asc(pokemonBase.slug))
      .all();

    const matched = defaultFormOnly
      ? rows.find((entry) => entry.base.isDefaultForm === 1) ?? null
      : rows[0] ?? null;

    if (!matched) {
      return null;
    }

    const base = rowToPokemonBase(matched.base);
    const override = matched.override ? rowToPokemonOverride(matched.override) : null;
    return PokemonEntry.compose(base, override, computePinyin);
  }

  async listPlayable(filter: CatalogListFilter = {}): Promise<PokemonEntry[]> {
    const onlyEnabled = filter.onlyEnabled ?? true;
    const defaultFormOnly = filter.defaultFormOnly ?? true;

    const query = this.db
      .select({
        base: pokemonBase,
        override: pokemonOverrides,
      })
      .from(pokemonBase)
      .leftJoin(pokemonOverrides, eq(pokemonBase.slug, pokemonOverrides.slug));

    const rows =
      filter.generations && filter.generations.length > 0
        ? query
            .where(inArray(pokemonBase.generation, [...filter.generations]))
            .orderBy(asc(pokemonBase.dexNumber), asc(pokemonBase.slug))
            .all()
        : query.orderBy(asc(pokemonBase.dexNumber), asc(pokemonBase.slug)).all();

    const results: PokemonEntry[] = [];
    for (const row of rows) {
      if (defaultFormOnly && row.base.isDefaultForm !== 1) {
        continue;
      }
      const base = rowToPokemonBase(row.base);
      const override = row.override ? rowToPokemonOverride(row.override) : null;
      const entry = PokemonEntry.compose(base, override, computePinyin);
      if (onlyEnabled && !entry.isPlayable()) {
        continue;
      }
      results.push(entry);
    }

    return results;
  }

  async getSearchIndex(filter: SearchIndexFilter = {}): Promise<CatalogSearchIndexResult> {
    const onlyEnabled = filter.onlyEnabled ?? true;
    const defaultFormOnly = filter.defaultFormOnly ?? true;
    const cacheKey = `${onlyEnabled ? '1' : '0'}:${defaultFormOnly ? '1' : '0'}`;

    const cached = this.searchIndexCache.get(cacheKey);
    if (cached !== undefined) {
      this.searchIndexCacheHits += 1;
      return cached;
    }

    const rows = this.db
      .select({
        slug: pokemonBase.slug,
        dexNumber: pokemonBase.dexNumber,
        isDefaultForm: pokemonBase.isDefaultForm,
        generation: pokemonBase.generation,
        nameZhHans: pokemonBase.nameZhHans,
        nameZhHant: pokemonBase.nameZhHant,
        nameEn: pokemonBase.nameEn,
        pinyin: pokemonBase.pinyin,
        pinyinInitials: pokemonBase.pinyinInitials,
        overrideEnabled: pokemonOverrides.enabled,
        customNamesJson: pokemonOverrides.customNamesJson,
      })
      .from(pokemonBase)
      .leftJoin(pokemonOverrides, eq(pokemonBase.slug, pokemonOverrides.slug))
      .orderBy(asc(pokemonBase.dexNumber), asc(pokemonBase.slug))
      .all();

    const items: PokemonSearchItem[] = [];
    for (const row of rows) {
      if (defaultFormOnly && row.isDefaultForm !== 1) {
        continue;
      }
      const enabled = row.overrideEnabled === null ? true : row.overrideEnabled === 1;
      if (onlyEnabled && !enabled) {
        continue;
      }

      const customNames = parseNullableJsonColumn(
        row.customNamesJson,
        CustomNamesSchema,
        `${row.slug}.custom_names_json`,
      );
      const nameZhHans = customNames?.zhHans ?? row.nameZhHans;
      const nameZhHant = customNames?.zhHant ?? row.nameZhHant;
      const nameEn = customNames?.en ?? row.nameEn;

      const pinyinValues =
        nameZhHans !== row.nameZhHans
          ? computePinyin(nameZhHans)
          : { pinyin: row.pinyin, pinyinInitials: row.pinyinInitials };

      items.push({
        slug: row.slug,
        dexNumber: row.dexNumber,
        nameZhHans,
        nameZhHant,
        nameEn,
        pinyin: pinyinValues.pinyin,
        pinyinInitials: pinyinValues.pinyinInitials,
        generation: GenerationSchema.parse(row.generation),
      });
    }

    const serialized = JSON.stringify({ items, total: items.length });
    const etag = createHash('sha256').update(serialized).digest('hex').slice(0, 24);
    const result: CatalogSearchIndexResult = { items, etag };
    this.searchIndexCache.set(cacheKey, result);
    return result;
  }

  async count(filter: CatalogListFilter = {}): Promise<number> {
    const list = await this.listPlayable(filter);
    return list.length;
  }

  async upsertBase(record: PokemonBaseRecord): Promise<void> {
    this.upsertBaseSync(record);
    this.invalidateSearchIndexCache();
  }

  async upsertBaseMany(records: readonly PokemonBaseRecord[]): Promise<number> {
    const tx = this.sqlite.transaction((items: readonly PokemonBaseRecord[]) => {
      for (const record of items) {
        this.upsertBaseSync(record);
      }
      return items.length;
    });
    const count = tx(records);
    this.invalidateSearchIndexCache();
    return count;
  }

  async upsertOverride(
    slug: string,
    patch: OverridePatchInput,
    updatedBy: string,
  ): Promise<PokemonOverrideRecord> {
    const saved = this.upsertOverrideSync(slug, patch, updatedBy, new Date().toISOString());
    this.invalidateSearchIndexCache();
    return saved;
  }

  async batchUpsertOverrides(
    items: readonly BatchOverridePatchItem[],
    updatedBy: string,
  ): Promise<PokemonOverrideRecord[]> {
    const nowIso = new Date().toISOString();
    const tx = this.sqlite.transaction((batch: readonly BatchOverridePatchItem[]) => {
      const saved: PokemonOverrideRecord[] = [];
      for (const item of batch) {
        const { slug, ...patch } = item;
        saved.push(this.upsertOverrideSync(slug, patch, updatedBy, nowIso));
      }
      return saved;
    });
    const result = tx(items);
    this.invalidateSearchIndexCache();
    return result;
  }

  async setCustomAssetKey(
    slug: string,
    customAssetKey: string | null,
    updatedBy: string,
  ): Promise<PokemonOverrideRecord> {
    return this.upsertOverride(slug, { customAssetKey }, updatedBy);
  }

  async deleteOverride(slug: string): Promise<boolean> {
    const result = this.db
      .delete(pokemonOverrides)
      .where(eq(pokemonOverrides.slug, slug))
      .run();
    if (result.changes > 0) {
      this.invalidateSearchIndexCache();
      return true;
    }
    return false;
  }

  async applyMediaSeedEntries(
    entries: readonly MediaAppearanceSeedEntry[],
    options: MediaSeedLoadOptions = {},
  ): Promise<MediaSeedLoadResult> {
    const overwriteNonSeed = options.overwriteNonSeed ?? false;
    const nowIso = new Date().toISOString();

    const tx = this.sqlite.transaction(() => {
      const baseRows = this.db
        .select({
          slug: pokemonBase.slug,
          dexNumber: pokemonBase.dexNumber,
          isDefaultForm: pokemonBase.isDefaultForm,
        })
        .from(pokemonBase)
        .all();

      const slugSet = new Set<string>();
      const dexToDefaultSlug = new Map<number, string>();
      for (const row of baseRows) {
        slugSet.add(row.slug);
        if (row.isDefaultForm === 1 && !dexToDefaultSlug.has(row.dexNumber)) {
          dexToDefaultSlug.set(row.dexNumber, row.slug);
        }
      }

      let matchedInBase = 0;
      let inserted = 0;
      let updated = 0;
      let skippedAdminOverrides = 0;
      let skippedMissingBase = 0;

      for (const entry of entries) {
        const resolvedSlug = slugSet.has(entry.slug)
          ? entry.slug
          : entry.dexNumber !== undefined
            ? (dexToDefaultSlug.get(entry.dexNumber) ?? null)
            : null;

        if (resolvedSlug === null) {
          skippedMissingBase += 1;
          continue;
        }
        matchedInBase += 1;

        const existing = this.db
          .select()
          .from(pokemonOverrides)
          .where(eq(pokemonOverrides.slug, resolvedSlug))
          .get();

        const serializedMedia = JSON.stringify(entry.mediaAppearances);

        if (!existing) {
          this.db
            .insert(pokemonOverrides)
            .values({
              slug: resolvedSlug,
              enabled: 1,
              mediaAppearancesJson: serializedMedia,
              updatedBy: 'seed',
              updatedAt: nowIso,
            })
            .run();
          inserted += 1;
          continue;
        }

        if (existing.mediaAppearancesJson === null) {
          this.db
            .update(pokemonOverrides)
            .set({
              mediaAppearancesJson: serializedMedia,
            })
            .where(eq(pokemonOverrides.slug, resolvedSlug))
            .run();
          updated += 1;
          continue;
        }

        if (existing.updatedBy === 'seed' || overwriteNonSeed) {
          this.db
            .update(pokemonOverrides)
            .set({
              mediaAppearancesJson: serializedMedia,
              updatedBy: existing.updatedBy === 'seed' ? 'seed' : existing.updatedBy,
              updatedAt: nowIso,
            })
            .where(eq(pokemonOverrides.slug, resolvedSlug))
            .run();
          updated += 1;
        } else {
          skippedAdminOverrides += 1;
        }
      }

      return {
        totalInSeed: entries.length,
        matchedInBase,
        inserted,
        updated,
        skippedAdminOverrides,
        skippedMissingBase,
      };
    });

    const result = tx();
    if (result.inserted > 0 || result.updated > 0) {
      this.invalidateSearchIndexCache();
    }
    return result;
  }
}
