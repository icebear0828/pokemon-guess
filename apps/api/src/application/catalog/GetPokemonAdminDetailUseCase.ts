import type { AdminPokemonDetailResponse } from '@pokemon/shared';
import type { PokemonCatalogRepository } from '../../domain/catalog/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';

export class GetPokemonAdminDetailUseCase {
  constructor(private readonly catalog: PokemonCatalogRepository) {}

  async execute(slug: string): Promise<AdminPokemonDetailResponse> {
    const detail = await this.catalog.findDetailBySlug(slug);
    if (!detail) {
      throw new DomainError('NOT_FOUND', 'POKEMON_NOT_FOUND', `未找到宝可梦: ${slug}`);
    }
    return detail;
  }
}
