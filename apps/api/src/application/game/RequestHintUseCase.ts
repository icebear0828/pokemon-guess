import type { GameSessionResponse } from '@pokemon/shared';
import type { PokemonCatalogRepository } from '../../domain/catalog/ports.js';
import { DailySelectionPolicy } from '../../domain/game/DailySelectionPolicy.js';
import type { SessionActor } from '../../domain/game/GameSession.js';
import type { GameSessionRepository } from '../../domain/game/ports.js';
import { PlayerStats } from '../../domain/ranking/PlayerStats.js';
import type { PlayerStatsRepository } from '../../domain/ranking/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';
import type { ClockPort, HmacSignerPort } from '../../domain/shared/ports.js';
import { presentGameSession, resolveSessionStreak } from './sessionPresenter.js';

export interface RequestHintUseCaseDeps {
  readonly catalog: PokemonCatalogRepository;
  readonly sessions: GameSessionRepository;
  readonly playerStats: PlayerStatsRepository;
  readonly clock: ClockPort;
  readonly signer: HmacSignerPort;
}

export class RequestHintUseCase {
  constructor(private readonly deps: RequestHintUseCaseDeps) {}

  async execute(sessionId: string, actor: SessionActor): Promise<GameSessionResponse> {
    const session = await this.deps.sessions.findById(sessionId);
    if (!session) {
      throw new DomainError('NOT_FOUND', 'SESSION_NOT_FOUND', '对局不存在');
    }

    session.assertAccessibleBy(actor);

    const outcome = session.requestHint(this.deps.clock);
    await this.deps.sessions.save(session);

    if (outcome.finished && session.userId !== null) {
      const now = this.deps.clock.now();
      const existingStats =
        (await this.deps.playerStats.findByDiscordId(session.userId)) ??
        PlayerStats.createEmpty(session.userId, now);

      if (session.mode === 'daily') {
        const dateKey = session.dateKey ?? DailySelectionPolicy.getShanghaiDateKey(now);
        existingStats.recordDailyOutcome(dateKey, false, 0, now);
      } else {
        existingStats.recordEndlessOutcome(false, 0, now);
      }
      await this.deps.playerStats.save(existingStats);
    }

    const targetPokemon = await this.deps.catalog.findBySlug(session.pokemonSlug);
    if (!targetPokemon) {
      throw new DomainError('INTERNAL', 'SESSION_POKEMON_MISSING', '对局关联的宝可梦数据不存在');
    }

    const streak = await resolveSessionStreak(
      session,
      this.deps.sessions,
      this.deps.playerStats,
    );

    return presentGameSession({
      session,
      pokemon: targetPokemon,
      streak,
      signer: this.deps.signer,
    });
  }
}
