import type { GameSessionResponse } from '@pokemon/shared';
import type { PokemonCatalogRepository } from '../../domain/catalog/ports.js';
import type { SessionActor } from '../../domain/game/GameSession.js';
import type { GameSessionRepository } from '../../domain/game/ports.js';
import type { PlayerStatsRepository } from '../../domain/ranking/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';
import type { HmacSignerPort } from '../../domain/shared/ports.js';
import { presentGameSession, resolveSessionStreak } from './sessionPresenter.js';

export interface GetSessionUseCaseDeps {
  readonly catalog: PokemonCatalogRepository;
  readonly sessions: GameSessionRepository;
  readonly playerStats: PlayerStatsRepository;
  readonly signer: HmacSignerPort;
}

export class GetSessionUseCase {
  constructor(private readonly deps: GetSessionUseCaseDeps) {}

  async execute(sessionId: string, actor: SessionActor): Promise<GameSessionResponse> {
    const session = await this.deps.sessions.findById(sessionId);
    if (!session) {
      throw new DomainError('NOT_FOUND', 'SESSION_NOT_FOUND', '对局不存在');
    }

    session.assertAccessibleBy(actor);

    const pokemon = await this.deps.catalog.findBySlug(session.pokemonSlug);
    if (!pokemon) {
      throw new DomainError('INTERNAL', 'SESSION_POKEMON_MISSING', '对局关联的宝可梦数据不存在');
    }

    const streak = await resolveSessionStreak(
      session,
      this.deps.sessions,
      this.deps.playerStats,
    );

    return presentGameSession({
      session,
      pokemon,
      streak,
      signer: this.deps.signer,
    });
  }
}
