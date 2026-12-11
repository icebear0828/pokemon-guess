import { eq } from 'drizzle-orm';
import { AuthSession } from '../../../domain/identity/AuthSession.js';
import type {
  AuthSessionRepository,
  AuthSessionWithUser,
} from '../../../domain/identity/ports.js';
import type { AppDatabase } from './client.js';
import { authSessions, users } from './schema.js';
import { rowToDiscordUser } from './SqliteUserRepository.js';

export class SqliteAuthSessionRepository implements AuthSessionRepository {
  constructor(private readonly db: AppDatabase) {}

  async create(session: AuthSession): Promise<void> {
    const snap = session.toSnapshot();
    this.db
      .insert(authSessions)
      .values({
        id: snap.id,
        discordId: snap.discordId,
        expiresAt: snap.expiresAt,
        createdAt: snap.createdAt,
      })
      .run();
  }

  async findWithUserById(hashedId: string): Promise<AuthSessionWithUser | null> {
    const match = this.db
      .select({
        session: authSessions,
        user: users,
      })
      .from(authSessions)
      .innerJoin(users, eq(authSessions.discordId, users.discordId))
      .where(eq(authSessions.id, hashedId))
      .limit(1)
      .get();

    if (!match) {
      return null;
    }

    return {
      session: AuthSession.reconstitute({
        id: match.session.id,
        discordId: match.session.discordId,
        expiresAt: match.session.expiresAt,
        createdAt: match.session.createdAt,
      }),
      user: rowToDiscordUser(match.user),
    };
  }

  async deleteById(hashedId: string): Promise<void> {
    this.db.delete(authSessions).where(eq(authSessions.id, hashedId)).run();
  }
}
