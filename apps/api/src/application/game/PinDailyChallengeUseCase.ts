import type {
  AdminDailyOverrideRequest,
  AdminDailyOverrideResponse,
  DateKey,
} from '@pokemon/shared';
import type { PokemonCatalogRepository } from '../../domain/catalog/ports.js';
import { DailyChallenge } from '../../domain/game/DailyChallenge.js';
import { DailySelectionPolicy } from '../../domain/game/DailySelectionPolicy.js';
import type { DailyChallengeRepository } from '../../domain/game/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';
import type { ClockPort, HmacSignerPort } from '../../domain/shared/ports.js';

export interface PinDailyChallengeUseCaseDeps {
  readonly catalog: PokemonCatalogRepository;
  readonly dailyChallenges: DailyChallengeRepository;
  readonly clock: ClockPort;
  readonly signer: HmacSignerPort;
  readonly dailySecret: string;
}

export class PinDailyChallengeUseCase {
  constructor(private readonly deps: PinDailyChallengeUseCaseDeps) {}

  async execute(
    dateKey: DateKey,
    input: AdminDailyOverrideRequest,
  ): Promise<AdminDailyOverrideResponse> {
    const pokemon = await this.deps.catalog.findBySlug(input.pokemonSlug);
    if (!pokemon) {
      throw new DomainError('NOT_FOUND', 'POKEMON_NOT_FOUND', `未找到宝可梦: ${input.pokemonSlug}`);
    }

    const maskSeed =
      input.maskSeed?.trim() ||
      DailySelectionPolicy.computeDailyMaskSeed(
        this.deps.signer,
        this.deps.dailySecret,
        dateKey,
        pokemon.slug,
      );

    const challenge = DailyChallenge.create({
      dateKey,
      pokemonSlug: pokemon.slug,
      maskSeed,
      now: this.deps.clock.now(),
    });

    const saved = await this.deps.dailyChallenges.upsert(challenge);

    return {
      dateKey: saved.dateKey,
      pokemonSlug: saved.pokemonSlug,
      maskSeed: saved.maskSeed,
    };
  }
}
