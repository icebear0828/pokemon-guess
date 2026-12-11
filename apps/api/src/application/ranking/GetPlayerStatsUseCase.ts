import type { MeStatsResponse, RecentSessionItem } from '@pokemon/shared';
import type { GameSessionRepository } from '../../domain/game/ports.js';
import { PlayerStats } from '../../domain/ranking/PlayerStats.js';
import type { PlayerStatsRepository } from '../../domain/ranking/ports.js';
import type { ClockPort } from '../../domain/shared/ports.js';

const RECENT_SESSIONS_LIMIT = 20;

export class GetPlayerStatsUseCase {
  constructor(
    private readonly playerStats: PlayerStatsRepository,
    private readonly sessions: GameSessionRepository,
    private readonly clock: ClockPort,
  ) {}

  async execute(discordId: string): Promise<MeStatsResponse> {
    const existing =
      (await this.playerStats.findByDiscordId(discordId)) ??
      PlayerStats.createEmpty(discordId, this.clock.now());

    const recentRecords = await this.sessions.listRecentForUser(
      discordId,
      RECENT_SESSIONS_LIMIT,
    );

    const recentSessions: RecentSessionItem[] = recentRecords.map(
      ({ session, pokemonNameZh }) => {
        const item: RecentSessionItem = {
          id: session.id,
          mode: session.mode,
          dateKey: session.dateKey,
          difficulty: session.difficulty,
          status: session.status,
          score: session.score,
          stepsUsed: session.guesses.length,
          maxSteps: session.maxSteps,
          startedAt: session.startedAt,
          finishedAt: session.finishedAt,
        };

        // Anti-spoiler invariant: never leak target identity for in-progress sessions
        if (session.isFinished()) {
          item.pokemonSlug = session.pokemonSlug;
          if (pokemonNameZh) {
            item.pokemonNameZh = pokemonNameZh;
          }
        }

        return item;
      },
    );

    return {
      stats: existing.toUserStatsDto(),
      recentSessions,
    };
  }
}
