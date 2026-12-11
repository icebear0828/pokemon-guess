import type { AdminBatchOverrideItem } from '@pokemon/shared';
import type { PokemonCatalogRepository } from '../../domain/catalog/ports.js';
import type { ImageMaskRendererPort } from '../../domain/game/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';

export interface BatchUpsertOverridesInput {
  readonly items: readonly AdminBatchOverrideItem[];
  readonly actorLabel: string;
}

export interface BatchUpsertOverridesOutput {
  readonly updated: number;
  readonly slugs: readonly string[];
}

export class BatchUpsertOverridesUseCase {
  constructor(
    private readonly catalog: PokemonCatalogRepository,
    private readonly maskRenderer: ImageMaskRendererPort,
  ) {}

  async execute(input: BatchUpsertOverridesInput): Promise<BatchUpsertOverridesOutput> {
    const missing: string[] = [];
    for (const item of input.items) {
      const exists = await this.catalog.findDetailBySlug(item.slug);
      if (!exists) {
        missing.push(item.slug);
      }
    }

    if (missing.length > 0) {
      throw new DomainError(
        'NOT_FOUND',
        'POKEMON_NOT_FOUND',
        `以下宝可梦不存在: ${missing.join(', ')}`,
        { missingSlugs: missing },
      );
    }

    const records = await this.catalog.batchUpsertOverrides(input.items, input.actorLabel);

    for (const item of input.items) {
      if (item.revealRegions !== undefined) {
        await this.maskRenderer.invalidateForAsset({ slug: item.slug });
      }
    }

    return {
      updated: records.length,
      slugs: records.map((r) => r.slug),
    };
  }
}
