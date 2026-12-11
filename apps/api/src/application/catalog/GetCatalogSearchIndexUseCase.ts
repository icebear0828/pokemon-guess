import type { CatalogIndexResponse } from '@pokemon/shared';
import type { PokemonCatalogRepository } from '../../domain/catalog/ports.js';

export interface CatalogSearchIndexOutput {
  readonly payload: CatalogIndexResponse;
  readonly etag: string;
}

export class GetCatalogSearchIndexUseCase {
  constructor(private readonly catalog: PokemonCatalogRepository) {}

  async execute(): Promise<CatalogSearchIndexOutput> {
    const { items, etag } = await this.catalog.getSearchIndex({ onlyEnabled: true });
    return {
      payload: {
        items: [...items],
        total: items.length,
      },
      etag,
    };
  }
}
