import type {
  CustomNames,
  Generation,
  ImportPackManifest,
  MediaAppearance,
  MediaAppearanceSeedEntry,
  MergedPokemon,
  PokemonBaseRecord,
  PokemonOverrideRecord,
  PokemonSearchItem,
  RevealRegions,
} from '@pokemon/shared';
import type { PokemonEntry } from './PokemonEntry.js';

export type AssetContentType = 'image/png' | 'image/webp';

export interface AssetObject {
  readonly buffer: Buffer;
  readonly etag: string;
  readonly contentType: AssetContentType;
}

export interface AssetPutResult {
  readonly assetKey: string;
  readonly etag: string;
}

export interface AssetStoragePort {
  get(assetKey: string): Promise<AssetObject | null>;
  put(assetKey: string, data: Buffer, contentType: AssetContentType): Promise<AssetPutResult>;
  delete(assetKey: string): Promise<void>;
  exists(assetKey: string): Promise<boolean>;
}

export interface ImageInspectionResult {
  readonly contentType: AssetContentType;
  readonly width: number;
  readonly height: number;
}

export interface ImageValidatorPort {
  inspect(buffer: Buffer): Promise<ImageInspectionResult | null>;
}

export interface CatalogListFilter {
  readonly generations?: readonly Generation[];
  readonly onlyEnabled?: boolean;
  readonly defaultFormOnly?: boolean;
}

export interface SearchIndexFilter {
  readonly onlyEnabled?: boolean;
  readonly defaultFormOnly?: boolean;
}

export interface CatalogSearchIndexResult {
  readonly items: readonly PokemonSearchItem[];
  readonly etag: string;
}

export interface PokemonDetailRecord {
  readonly base: PokemonBaseRecord;
  readonly override: PokemonOverrideRecord | null;
  readonly merged: MergedPokemon;
}

/**
 * Partial override patch input.
 * - `undefined`: preserve existing field value
 * - `null`: explicitly clear field back to null
 * - concrete value: set/overwrite field
 */
export interface OverridePatchInput {
  readonly enabled?: boolean;
  readonly customNames?: CustomNames | null;
  readonly customAliases?: readonly string[] | null;
  readonly customLoreZh?: string | null;
  readonly mediaAppearances?: readonly MediaAppearance[] | null;
  readonly customExtraHints?: readonly string[] | null;
  readonly customAssetKey?: string | null;
  readonly revealRegions?: RevealRegions | null;
}

export interface BatchOverridePatchItem extends OverridePatchInput {
  readonly slug: string;
}

export interface MediaSeedLoadOptions {
  readonly overwriteNonSeed?: boolean;
}

export interface MediaSeedLoadResult {
  readonly totalInSeed: number;
  readonly matchedInBase: number;
  readonly inserted: number;
  readonly updated: number;
  readonly skippedAdminOverrides: number;
  readonly skippedMissingBase: number;
}

export interface PokemonCatalogRepository {
  findBySlug(slug: string): Promise<PokemonEntry | null>;
  findDetailBySlug(slug: string): Promise<PokemonDetailRecord | null>;
  findByDexNumber(dexNumber: number, defaultFormOnly?: boolean): Promise<PokemonEntry | null>;
  listPlayable(filter?: CatalogListFilter): Promise<PokemonEntry[]>;
  getSearchIndex(filter?: SearchIndexFilter): Promise<CatalogSearchIndexResult>;
  count(filter?: CatalogListFilter): Promise<number>;
  upsertBase(record: PokemonBaseRecord): Promise<void>;
  upsertBaseMany(records: readonly PokemonBaseRecord[]): Promise<number>;
  upsertOverride(
    slug: string,
    patch: OverridePatchInput,
    updatedBy: string,
  ): Promise<PokemonOverrideRecord>;
  batchUpsertOverrides(
    items: readonly BatchOverridePatchItem[],
    updatedBy: string,
  ): Promise<PokemonOverrideRecord[]>;
  setCustomAssetKey(
    slug: string,
    customAssetKey: string | null,
    updatedBy: string,
  ): Promise<PokemonOverrideRecord>;
  deleteOverride(slug: string): Promise<boolean>;
  applyMediaSeedEntries(
    entries: readonly MediaAppearanceSeedEntry[],
    options?: MediaSeedLoadOptions,
  ): Promise<MediaSeedLoadResult>;
}

export interface MediaSeedSourcePort {
  loadEntries(seedPath?: string): Promise<readonly MediaAppearanceSeedEntry[]>;
}

export interface PackSourcePort {
  readManifest(packDir: string): Promise<ImportPackManifest>;
  readImageFile(packDir: string, assetFile: string): Promise<Buffer>;
}

export interface PokeApiFetchedPokemon {
  readonly record: PokemonBaseRecord;
  readonly artworkUrl: string | null;
}

export interface PokeApiDownloadedArtwork {
  readonly buffer: Buffer;
  readonly contentType: AssetContentType;
}

export interface PokeApiSourcePort {
  fetchPokemonByDexId(dexId: number): Promise<PokeApiFetchedPokemon>;
  downloadArtwork(artworkUrl: string): Promise<PokeApiDownloadedArtwork>;
}
