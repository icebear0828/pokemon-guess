import { eq } from 'drizzle-orm';
import { DiscordUser } from '../../../domain/identity/DiscordUser.js';
import type { UserRepository } from '../../../domain/identity/ports.js';
import type { AppDatabase } from './client.js';
import { users, type UserRow } from './schema.js';

export function rowToDiscordUser(row: UserRow): DiscordUser {
  return DiscordUser.reconstitute({
    discordId: row.discordId,
    username: row.username,
    globalName: row.globalName ?? null,
    guildNick: row.guildNick ?? null,
    avatarUrl: row.avatarUrl ?? null,
    guildAvatarUrl: row.guildAvatarUrl ?? null,
    isGuildMember: row.isGuildMember === 1,
    createdAt: row.createdAt,
    lastLoginAt: row.lastLoginAt,
  });
}

export class SqliteUserRepository implements UserRepository {
  constructor(private readonly db: AppDatabase) {}

  async findByDiscordId(discordId: string): Promise<DiscordUser | null> {
    const row = this.db
      .select()
      .from(users)
      .where(eq(users.discordId, discordId))
      .get();

    return row ? rowToDiscordUser(row) : null;
  }

  async upsert(user: DiscordUser): Promise<DiscordUser> {
    const snap = user.toSnapshot();
    this.db
      .insert(users)
      .values({
        discordId: snap.discordId,
        username: snap.username,
        globalName: snap.globalName,
        guildNick: snap.guildNick,
        avatarUrl: snap.avatarUrl,
        guildAvatarUrl: snap.guildAvatarUrl,
        isGuildMember: snap.isGuildMember ? 1 : 0,
        createdAt: snap.createdAt,
        lastLoginAt: snap.lastLoginAt,
      })
      .onConflictDoUpdate({
        target: users.discordId,
        set: {
          username: snap.username,
          globalName: snap.globalName,
          guildNick: snap.guildNick,
          avatarUrl: snap.avatarUrl,
          guildAvatarUrl: snap.guildAvatarUrl,
          isGuildMember: snap.isGuildMember ? 1 : 0,
          lastLoginAt: snap.lastLoginAt,
        },
      })
      .run();

    const saved = await this.findByDiscordId(snap.discordId);
    return saved ?? user;
  }
}
