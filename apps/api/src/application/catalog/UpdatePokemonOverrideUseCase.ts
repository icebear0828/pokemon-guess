import type {
  AdminOverridePatchRequest,
  AdminPokemonDetailResponse,
} from '@pokemon/shared';
import type { PokemonCatalogRepository } from '../../domain/catalog/ports.js';
import type { ImageMaskRendererPort } from '../../domain/game/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';

export interface UpdatePokemonOverrideInput {
  readonly slug: string;
  readonly patch: AdminOverridePatchRequest;
  readonly actorLabel: string;
}

export class UpdatePokemonOverrideUseCase {
  constructor(
    private readonly catalog: PokemonCatalogRepository,
    private readonly maskRenderer: ImageMaskRendererPort,
  ) {}

  async execute(input: UpdatePokemonOverrideInput): Promise<AdminPokemonDetailResponse> {
    const existing = await this.catalog.findDetailBySlug(input.slug);
    if (!existing) {
      throw new DomainError('NOT_FOUND', 'POKEMON_NOT_FOUND', `未找到宝可梦: ${input.slug}`);
    }

    await this.catalog.upsertOverride(input.slug, input.patch, input.actorLabel);

    if (input.patch.revealRegions !== undefined) {
      await this.maskRenderer.invalidateForAsset({
        slug: input.slug,
        assetKey: existing.merged.assetKey,
      });
    }

    const updated = await this.catalog.findDetailBySlug(input.slug);
    if (!updated) {
      throw new DomainError('INTERNAL', 'OVERRIDE_READBACK_FAILED', '覆盖补丁回读失败');
    }
    return updated;
  }
}
