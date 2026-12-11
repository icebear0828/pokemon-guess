import type { ImportPackItem } from '@pokemon/shared';
import type {
  AssetContentType,
  AssetStoragePort,
  BatchOverridePatchItem,
  ImageValidatorPort,
  PackSourcePort,
  PokemonCatalogRepository,
} from '../../domain/catalog/ports.js';
import type { ImageMaskRendererPort } from '../../domain/game/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';
import type { HmacSignerPort } from '../../domain/shared/ports.js';

const MIN_PACK_IMAGE_DIM = 16;

interface PlannedAssetUpload {
  readonly assetKey: string;
  readonly buffer: Buffer;
  readonly contentType: AssetContentType;
}

interface PlannedPackUpdate {
  readonly slug: string;
  readonly item: ImportPackItem;
  readonly assetUpload: PlannedAssetUpload | null;
}

export interface ImportPackInput {
  readonly packDir: string;
  readonly dryRun: boolean;
  readonly updatedBy?: string;
}

export interface ImportPackOutput {
  readonly dryRun: boolean;
  readonly packName: string | null;
  readonly itemCount: number;
  readonly plannedAssetUploads: number;
  readonly assetsUploaded: number;
  readonly slugs: readonly string[];
}

export interface ImportPackUseCaseDeps {
  readonly catalog: PokemonCatalogRepository;
  readonly assets: AssetStoragePort;
  readonly packSource: PackSourcePort;
  readonly imageValidator: ImageValidatorPort;
  readonly signer: HmacSignerPort;
  readonly maskRenderer?: ImageMaskRendererPort;
}

export class ImportPackUseCase {
  constructor(private readonly deps: ImportPackUseCaseDeps) {}

  async execute(input: ImportPackInput): Promise<ImportPackOutput> {
    const updatedBy = input.updatedBy ?? 'cli:import-pack';
    const manifest = await this.deps.packSource.readManifest(input.packDir);

    // Stage 1: validate every target Pokémon and image file BEFORE any writes
    const plannedUpdates: PlannedPackUpdate[] = [];
    const seenSlugs = new Set<string>();

    for (let index = 0; index < manifest.items.length; index += 1) {
      const item = manifest.items[index];
      if (!item) {
        continue;
      }

      let resolvedSlug: string | null = null;
      if (item.slug !== undefined) {
        const bySlug = await this.deps.catalog.findBySlug(item.slug);
        if (!bySlug) {
          throw new DomainError(
            'NOT_FOUND',
            'PACK_POKEMON_NOT_FOUND',
            `Manifest item[${index}]: slug "${item.slug}" does not exist in pokemon_base`,
          );
        }
        if (item.dexNumber !== undefined && bySlug.dexNumber !== item.dexNumber) {
          throw new DomainError(
            'VALIDATION',
            'PACK_DEX_MISMATCH',
            `Manifest item[${index}]: slug "${item.slug}" has dexNumber ${bySlug.dexNumber}, not ${item.dexNumber}`,
          );
        }
        resolvedSlug = bySlug.slug;
      } else if (item.dexNumber !== undefined) {
        const byDex = await this.deps.catalog.findByDexNumber(item.dexNumber, true);
        if (!byDex) {
          throw new DomainError(
            'NOT_FOUND',
            'PACK_POKEMON_NOT_FOUND',
            `Manifest item[${index}]: dexNumber ${item.dexNumber} does not exist in pokemon_base`,
          );
        }
        resolvedSlug = byDex.slug;
      }

      if (resolvedSlug === null) {
        throw new DomainError(
          'VALIDATION',
          'PACK_ITEM_UNRESOLVED',
          `Manifest item[${index}] failed to resolve a target Pokémon`,
        );
      }

      if (seenSlugs.has(resolvedSlug)) {
        throw new DomainError(
          'CONFLICT',
          'PACK_DUPLICATE_SLUG',
          `Manifest contains duplicate entry for slug "${resolvedSlug}"`,
        );
      }
      seenSlugs.add(resolvedSlug);

      let assetUpload: PlannedAssetUpload | null = null;
      if (item.assetFile !== undefined) {
        const buffer = await this.deps.packSource.readImageFile(input.packDir, item.assetFile);
        const inspected = await this.deps.imageValidator.inspect(buffer);
        if (!inspected) {
          throw new DomainError(
            'UNSUPPORTED_MEDIA_TYPE',
            'PACK_INVALID_IMAGE',
            `Manifest item[${index}] (${resolvedSlug}): "${item.assetFile}" is not a valid PNG or WebP image`,
          );
        }
        if (inspected.width < MIN_PACK_IMAGE_DIM || inspected.height < MIN_PACK_IMAGE_DIM) {
          throw new DomainError(
            'VALIDATION',
            'PACK_IMAGE_TOO_SMALL',
            `Manifest item[${index}] (${resolvedSlug}): image dimensions too small (${inspected.width}x${inspected.height})`,
          );
        }

        const hash12 = this.deps.signer.sha256Hex(buffer).slice(0, 12);
        const ext = inspected.contentType === 'image/webp' ? 'webp' : 'png';
        const assetKey = `custom/${resolvedSlug}-${hash12}.${ext}`;

        assetUpload = {
          assetKey,
          buffer,
          contentType: inspected.contentType,
        };
      }

      plannedUpdates.push({
        slug: resolvedSlug,
        item,
        assetUpload,
      });
    }

    const plannedAssetUploads = plannedUpdates.filter((u) => u.assetUpload !== null).length;
    const slugs = plannedUpdates.map((u) => u.slug);

    if (input.dryRun) {
      return {
        dryRun: true,
        packName: manifest.name ?? null,
        itemCount: plannedUpdates.length,
        plannedAssetUploads,
        assetsUploaded: 0,
        slugs,
      };
    }

    // Stage 2: write assets (tracking newly created keys for rollback on DB error)
    const uploadedNewKeys: string[] = [];
    let assetsUploaded = 0;

    try {
      for (const plan of plannedUpdates) {
        if (plan.assetUpload !== null) {
          const existedBefore = await this.deps.assets.exists(plan.assetUpload.assetKey);
          await this.deps.assets.put(
            plan.assetUpload.assetKey,
            plan.assetUpload.buffer,
            plan.assetUpload.contentType,
          );
          if (!existedBefore) {
            uploadedNewKeys.push(plan.assetUpload.assetKey);
          }
          assetsUploaded += 1;
        }
      }

      // Stage 3: atomically upsert all overrides in one transaction
      const batchItems: BatchOverridePatchItem[] = plannedUpdates.map((plan) => ({
        slug: plan.slug,
        enabled: plan.item.enabled,
        customNames: plan.item.customNames,
        customAliases: plan.item.customAliases,
        customLoreZh: plan.item.customLoreZh,
        mediaAppearances: plan.item.mediaAppearances,
        customExtraHints: plan.item.customExtraHints,
        revealRegions: plan.item.revealRegions,
        customAssetKey: plan.assetUpload ? plan.assetUpload.assetKey : undefined,
      }));

      await this.deps.catalog.batchUpsertOverrides(batchItems, updatedBy);
    } catch (error) {
      for (const key of uploadedNewKeys) {
        await this.deps.assets.delete(key).catch(() => undefined);
      }
      throw error;
    }

    if (this.deps.maskRenderer) {
      for (const plan of plannedUpdates) {
        if (plan.assetUpload !== null || plan.item.revealRegions !== undefined) {
          await this.deps.maskRenderer.invalidateForAsset({ slug: plan.slug });
        }
      }
    }

    return {
      dryRun: false,
      packName: manifest.name ?? null,
      itemCount: plannedUpdates.length,
      plannedAssetUploads,
      assetsUploaded,
      slugs,
    };
  }
}
