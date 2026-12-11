import type {
  EndlessLeaderboardEntry,
  EndlessLeaderboardResponse,
  LeaderboardScope,
} from '@pokemon/shared';
import type { PlayerStatsRepository } from '../../domain/ranking/ports.js';

const DEFAULT_LEADERBOARD_LIMIT = 50;

export class GetEndlessLeaderboardUseCase {
  constructor(private readonly playerStats: PlayerStatsRepository) {}

  async execute(scope: LeaderboardScope): Promise<EndlessLeaderboardResponse> {
    const rows = await this.playerStats.listForEndlessLeaderboard(scope);
    const filtered = rows.filter(
      ({ stats }) => stats.endlessPlayed > 0 || stats.totalScore > 0,
    );

    const sorted = [...filtered].sort((a, b) => {
      if (b.stats.endlessMaxStreak !== a.stats.endlessMaxStreak) {
        return b.stats.endlessMaxStreak - a.stats.endlessMaxStreak;
      }
      if (b.stats.totalScore !== a.stats.totalScore) {
        return b.stats.totalScore - a.stats.totalScore;
      }
      if (b.stats.bestScore !== a.stats.bestScore) {
        return b.stats.bestScore - a.stats.bestScore;
      }
      return b.stats.endlessWon - a.stats.endlessWon;
    });

    const entries: EndlessLeaderboardEntry[] = sorted
      .slice(0, DEFAULT_LEADERBOARD_LIMIT)
      .map(({ stats, user }, idx) => ({
        rank: idx + 1,
        discordId: user.discordId,
        displayName: user.getDisplayName(),
        displayAvatarUrl: user.getDisplayAvatarUrl(),
        isGuildMember: user.isGuildMember,
        endlessMaxStreak: stats.endlessMaxStreak,
        endlessStreak: stats.endlessStreak,
        totalScore: stats.totalScore,
        bestScore: stats.bestScore,
        endlessWon: stats.endlessWon,
        endlessPlayed: stats.endlessPlayed,
      }));

    return {
      scope,
      entries,
    };
  }
}
