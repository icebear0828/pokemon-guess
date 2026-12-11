import { eq } from 'drizzle-orm';
import type { LeaderboardScope } from '@pokemon/shared';
import { PlayerStats } from '../../../domain/ranking/PlayerStats.js';
import type {
  PlayerStatsRepository,
  PlayerStatsWithUser,
} from '../../../domain/ranking/ports.js';
import type { AppDatabase } from './client.js';
import { users, userStats, type UserStatsRow } from './schema.js';
import { rowToDiscordUser } from './SqliteUserRepository.js';

function rowToPlayerStats(row: UserStatsRow): PlayerStats {
  return PlayerStats.reconstitute({
    discordId: row.discordId,
    dailyPlayed: row.dailyPlayed,
    dailyWon: row.dailyWon,
    dailyStreak: row.dailyStreak,
    dailyMaxStreak: row.dailyMaxStreak,
    dailyLastDate: row.dailyLastDate ?? null,
    endlessPlayed: row.endlessPlayed,
    endlessWon: row.endlessWon,
    endlessStreak: row.endlessStreak,
    endlessMaxStreak: row.endlessMaxStreak,
    totalScore: row.totalScore,
    bestScore: row.bestScore,
    updatedAt: row.updatedAt,
  });
}

export class SqlitePlayerStatsRepository implements PlayerStatsRepository {
  constructor(private readonly db: AppDatabase) {}

  async findByDiscordId(discordId: string): Promise<PlayerStats | null> {
    const row = this.db
      .select()
      .from(userStats)
      .where(eq(userStats.discordId, discordId))
      .get();

    return row ? rowToPlayerStats(row) : null;
  }

  async ensureExists(discordId: string, now: Date): Promise<void> {
    this.db
      .insert(userStats)
      .values({
        discordId,
        updatedAt: now.toISOString(),
      })
      .onConflictDoNothing()
      .run();
  }

  async save(stats: PlayerStats): Promise<void> {
    const snap = stats.toSnapshot();
    this.db
      .insert(userStats)
      .values({
        discordId: snap.discordId,
        dailyPlayed: snap.dailyPlayed,
        dailyWon: snap.dailyWon,
        dailyStreak: snap.dailyStreak,
        dailyMaxStreak: snap.dailyMaxStreak,
        dailyLastDate: snap.dailyLastDate,
        endlessPlayed: snap.endlessPlayed,
        endlessWon: snap.endlessWon,
        endlessStreak: snap.endlessStreak,
        endlessMaxStreak: snap.endlessMaxStreak,
        totalScore: snap.totalScore,
        bestScore: snap.bestScore,
        updatedAt: snap.updatedAt,
      })
      .onConflictDoUpdate({
        target: userStats.discordId,
        set: {
          dailyPlayed: snap.dailyPlayed,
          dailyWon: snap.dailyWon,
          dailyStreak: snap.dailyStreak,
          dailyMaxStreak: snap.dailyMaxStreak,
          dailyLastDate: snap.dailyLastDate,
          endlessPlayed: snap.endlessPlayed,
          endlessWon: snap.endlessWon,
          endlessStreak: snap.endlessStreak,
          endlessMaxStreak: snap.endlessMaxStreak,
          totalScore: snap.totalScore,
          bestScore: snap.bestScore,
          updatedAt: snap.updatedAt,
        },
      })
      .run();
  }

  async listForEndlessLeaderboard(
    scope: LeaderboardScope,
  ): Promise<readonly PlayerStatsWithUser[]> {
    const query = this.db
      .select({
        stats: userStats,
        user: users,
      })
      .from(userStats)
      .innerJoin(users, eq(userStats.discordId, users.discordId));

    const rows =
      scope === 'guild' ? query.where(eq(users.isGuildMember, 1)).all() : query.all();

    return rows.map(({ stats, user }) => ({
      stats: rowToPlayerStats(stats),
      user: rowToDiscordUser(user),
    }));
  }
}
