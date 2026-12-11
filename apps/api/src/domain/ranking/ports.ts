import type { LeaderboardScope } from '@pokemon/shared';
import type { DiscordUser } from '../identity/DiscordUser.js';
import type { PlayerStats } from './PlayerStats.js';

export interface PlayerStatsWithUser {
  readonly stats: PlayerStats;
  readonly user: DiscordUser;
}

export interface PlayerStatsRepository {
  findByDiscordId(discordId: string): Promise<PlayerStats | null>;
  ensureExists(discordId: string, now: Date): Promise<void>;
  save(stats: PlayerStats): Promise<void>;
  listForEndlessLeaderboard(scope: LeaderboardScope): Promise<readonly PlayerStatsWithUser[]>;
}
