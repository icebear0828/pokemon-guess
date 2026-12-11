import type { PokemonCatalogRepository } from '../../domain/catalog/ports.js';
import type { ImageMaskRendererPort } from '../../domain/game/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';

export interface ResetPokemonOverrideOutput {
  readonly slug: string;
  readonly deleted: boolean;
  readonly cacheInvalidated: boolean;
}

export class ResetPokemonOverrideUseCase {
  constructor(
    private readonly catalog: PokemonCatalogRepository,
    private readonly maskRenderer: ImageMaskRendererPort,
  ) {}

  async execute(slug: string): Promise<ResetPokemonOverrideOutput> {
    const detail = await this.catalog.findDetailBySlug(slug);
    if (!detail) {
      throw new DomainError('NOT_FOUND', 'POKEMON_NOT_FOUND', `未找到宝可梦: ${slug}`);
    }

    const previousAssetKey = detail.merged.assetKey;
    const deleted = await this.catalog.deleteOverride(slug);
    await this.maskRenderer.invalidateForAsset({
      slug,
      assetKey: previousAssetKey,
    });

    return {
      slug,
      deleted,
      cacheInvalidated: true,
    };
  }
}
