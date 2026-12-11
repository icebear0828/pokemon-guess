import { z } from 'zod';
import { GenerationSchema, PokemonSlugSchema, PokemonTypeSchema } from './common.js';

export const BaseStatsSchema = z.object({
  hp: z.number().int().min(1).max(255),
  atk: z.number().int().min(1).max(255),
  def: z.number().int().min(1).max(255),
  spa: z.number().int().min(1).max(255),
  spd: z.number().int().min(1).max(255),
  spe: z.number().int().min(1).max(255),
  bst: z.number().int().min(6).max(1530),
});
export type BaseStats = z.infer<typeof BaseStatsSchema>;

export const MediaAppearanceTypeSchema = z.enum(['movie', 'anime', 'manga', 'game', 'other']);
export type MediaAppearanceType = z.infer<typeof MediaAppearanceTypeSchema>;

export const MediaAppearanceSchema = z.object({
  type: MediaAppearanceTypeSchema,
  title: z.string().min(1),
  year: z.number().int().min(1995).max(2100).optional(),
  roleNote: z.string().min(1).optional(),
});
export type MediaAppearance = z.infer<typeof MediaAppearanceSchema>;

export const MediaAppearanceSeedEntrySchema = z.object({
  slug: PokemonSlugSchema,
  dexNumber: z.number().int().positive().optional(),
  mediaAppearances: z.array(MediaAppearanceSchema).min(1),
});
export type MediaAppearanceSeedEntry = z.infer<typeof MediaAppearanceSeedEntrySchema>;

export const RevealCircleSchema = z.object({
  cx: z.number().min(0).max(1),
  cy: z.number().min(0).max(1),
  r: z.number().gt(0).max(1),
});
export type RevealCircle = z.infer<typeof RevealCircleSchema>;

export const RevealRegionsSchema = z.object({
  stage3: z.array(RevealCircleSchema).min(1),
  stage4: z.array(RevealCircleSchema).min(1),
});
export type RevealRegions = z.infer<typeof RevealRegionsSchema>;

export const CustomNamesSchema = z.object({
  zhHans: z.string().min(1).optional(),
  zhHant: z.string().min(1).optional(),
  en: z.string().min(1).optional(),
});
export type CustomNames = z.infer<typeof CustomNamesSchema>;

export const PokemonBaseRecordSchema = z.object({
  slug: PokemonSlugSchema,
  dexNumber: z.number().int().positive(),
  formKey: z.string().min(1).default('default'),
  isDefaultForm: z.boolean().default(true),
  generation: GenerationSchema,
  regionZh: z.string().min(1),
  regionEn: z.string().min(1),
  nameZhHans: z.string().min(1),
  nameZhHant: z.string().min(1),
  nameEn: z.string().min(1),
  pinyin: z.string(),
  pinyinInitials: z.string(),
  aliases: z.array(z.string().min(1)),
  genusZh: z.string(),
  genusEn: z.string(),
  types: z.array(PokemonTypeSchema).min(1),
  stats: BaseStatsSchema,
  abilities: z.array(z.string().min(1)),
  debutGames: z.array(z.string().min(1)),
  evolutionHintZh: z.string(),
  flavorTextsZh: z.array(z.string()),
  flavorTextsEn: z.array(z.string()),
  baseAssetKey: z.string().min(1),
  syncedAt: z.string(),
});
export type PokemonBaseRecord = z.infer<typeof PokemonBaseRecordSchema>;

export const PokemonOverrideRecordSchema = z.object({
  slug: PokemonSlugSchema,
  enabled: z.boolean().default(true),
  customNames: CustomNamesSchema.nullable().optional(),
  customAliases: z.array(z.string().min(1)).nullable().optional(),
  customLoreZh: z.string().min(1).nullable().optional(),
  mediaAppearances: z.array(MediaAppearanceSchema).nullable().optional(),
  customExtraHints: z.array(z.string().min(1)).nullable().optional(),
  customAssetKey: z.string().min(1).nullable().optional(),
  revealRegions: RevealRegionsSchema.nullable().optional(),
  updatedBy: z.string().min(1),
  updatedAt: z.string(),
});
export type PokemonOverrideRecord = z.infer<typeof PokemonOverrideRecordSchema>;

export const MergedPokemonSchema = PokemonBaseRecordSchema.extend({
  enabled: z.boolean(),
  assetKey: z.string().min(1),
  mediaAppearances: z.array(MediaAppearanceSchema),
  customLoreZh: z.string().nullable(),
  customExtraHints: z.array(z.string()),
  revealRegions: RevealRegionsSchema.nullable(),
  hasOverride: z.boolean(),
});
export type MergedPokemon = z.infer<typeof MergedPokemonSchema>;

/**
 * Spoiler-safe search index entry served by GET /api/catalog/index.
 * Deliberately excludes types, stats, lore, media appearances, and asset keys.
 */
export const PokemonSearchItemSchema = z.object({
  slug: PokemonSlugSchema,
  dexNumber: z.number().int().positive(),
  nameZhHans: z.string().min(1),
  nameZhHant: z.string().min(1),
  nameEn: z.string().min(1),
  pinyin: z.string(),
  pinyinInitials: z.string(),
  generation: GenerationSchema,
});
export type PokemonSearchItem = z.infer<typeof PokemonSearchItemSchema>;

export const CatalogIndexResponseSchema = z.object({
  items: z.array(PokemonSearchItemSchema),
  total: z.number().int().nonnegative(),
});
export type CatalogIndexResponse = z.infer<typeof CatalogIndexResponseSchema>;

export const ImportPackItemSchema = z
  .object({
    slug: PokemonSlugSchema.optional(),
    dexNumber: z.number().int().positive().optional(),
    enabled: z.boolean().optional(),
    customNames: CustomNamesSchema.nullable().optional(),
    customAliases: z.array(z.string().min(1)).nullable().optional(),
    customLoreZh: z.string().min(1).nullable().optional(),
    mediaAppearances: z.array(MediaAppearanceSchema).nullable().optional(),
    customExtraHints: z.array(z.string().min(1)).nullable().optional(),
    revealRegions: RevealRegionsSchema.nullable().optional(),
    assetFile: z.string().min(1).optional(),
  })
  .refine((item) => item.slug !== undefined || item.dexNumber !== undefined, {
    message: 'Each manifest item must provide either slug or dexNumber',
  });
export type ImportPackItem = z.infer<typeof ImportPackItemSchema>;

export const ImportPackManifestSchema = z.object({
  version: z.literal(1).default(1),
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  items: z.array(ImportPackItemSchema).min(1),
});
export type ImportPackManifest = z.infer<typeof ImportPackManifestSchema>;
