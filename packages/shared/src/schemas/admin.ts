import { z } from 'zod';
import {
  CustomNamesSchema,
  MediaAppearanceSchema,
  MergedPokemonSchema,
  PokemonBaseRecordSchema,
  PokemonOverrideRecordSchema,
  RevealRegionsSchema,
} from './catalog.js';
import { DateKeySchema, PokemonSlugSchema } from './common.js';

export const AdminOverridePatchRequestSchema = z.object({
  enabled: z.boolean().optional(),
  customNames: CustomNamesSchema.nullable().optional(),
  customAliases: z.array(z.string().min(1)).nullable().optional(),
  customLoreZh: z.string().min(1).nullable().optional(),
  mediaAppearances: z.array(MediaAppearanceSchema).nullable().optional(),
  customExtraHints: z.array(z.string().min(1)).nullable().optional(),
  revealRegions: RevealRegionsSchema.nullable().optional(),
});
export type AdminOverridePatchRequest = z.infer<typeof AdminOverridePatchRequestSchema>;

export const AdminBatchOverrideItemSchema = AdminOverridePatchRequestSchema.extend({
  slug: PokemonSlugSchema,
});
export type AdminBatchOverrideItem = z.infer<typeof AdminBatchOverrideItemSchema>;

export const AdminBatchOverridesRequestSchema = z.object({
  items: z.array(AdminBatchOverrideItemSchema).min(1).max(500),
});
export type AdminBatchOverridesRequest = z.infer<typeof AdminBatchOverridesRequestSchema>;

export const AdminDailyOverrideRequestSchema = z.object({
  pokemonSlug: PokemonSlugSchema,
  maskSeed: z.string().min(1).optional(),
});
export type AdminDailyOverrideRequest = z.infer<typeof AdminDailyOverrideRequestSchema>;

export const AdminDailyOverrideResponseSchema = z.object({
  dateKey: DateKeySchema,
  pokemonSlug: PokemonSlugSchema,
  maskSeed: z.string().min(1),
});
export type AdminDailyOverrideResponse = z.infer<typeof AdminDailyOverrideResponseSchema>;

export const AdminPokemonDetailResponseSchema = z.object({
  base: PokemonBaseRecordSchema,
  override: PokemonOverrideRecordSchema.nullable(),
  merged: MergedPokemonSchema,
});
export type AdminPokemonDetailResponse = z.infer<typeof AdminPokemonDetailResponseSchema>;

export const AdminAssetUploadResponseSchema = z.object({
  slug: PokemonSlugSchema,
  assetKey: z.string().min(1),
  etag: z.string().min(1),
  cacheInvalidated: z.boolean(),
});
export type AdminAssetUploadResponse = z.infer<typeof AdminAssetUploadResponseSchema>;
