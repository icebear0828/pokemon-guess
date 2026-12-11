import { and, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { z } from 'zod';
import {
  DifficultySchema,
  GameModeSchema,
  GenerationSchema,
  GuessRecordSchema,
  HardcoreTransformSchema,
  SessionStatusSchema,
  StagePlanStepSchema,
  type DateKey,
  type GameMode,
  type LeaderboardScope,
} from '@pokemon/shared';
import { GameSession, type SessionActor } from '../../../domain/game/GameSession.js';
import type {
  DailySessionWithUser,
  GameSessionRepository,
  RecentSessionRecord,
} from '../../../domain/game/ports.js';
import { DiscordUser } from '../../../domain/identity/DiscordUser.js';
import type { AppDatabase } from './client.js';
import {
  gameSessions,
  pokemonBase,
  users,
  type GameSessionRow,
  type UserRow,
} from './schema.js';

const GenerationsArraySchema = z.array(GenerationSchema).min(1);
const StagePlanArraySchema = z.array(StagePlanStepSchema).min(1);
const GuessRecordArraySchema = z.array(GuessRecordSchema);

function rowToGameSession(row: GameSessionRow): GameSession {
  const generations = GenerationsArraySchema.parse(JSON.parse(row.generationsJson));
  const stagePlan = StagePlanArraySchema.parse(JSON.parse(row.stagePlanJson));
  const guesses = GuessRecordArraySchema.parse(JSON.parse(row.guessesJson));

  return GameSession.reconstitute({
    id: row.id,
    mode: GameModeSchema.parse(row.mode),
    dateKey: row.dateKey ?? null,
    difficulty: DifficultySchema.parse(row.difficulty),
    generations,
    userId: row.userId ?? null,
    guestToken: row.guestToken ?? null,
    pokemonSlug: row.pokemonSlug,
    maskSeed: row.maskSeed,
    hardcoreTransform: HardcoreTransformSchema.parse(row.hardcoreTransform),
    stagePlan,
    currentStep: row.currentStep,
    guesses,
    status: SessionStatusSchema.parse(row.status),
    score: row.score,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt ?? null,
  });
}

function rowToDiscordUser(row: UserRow): DiscordUser {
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

export class SqliteGameSessionRepository implements GameSessionRepository {
  constructor(private readonly db: AppDatabase) {}

  async findById(id: string): Promise<GameSession | null> {
    const row = this.db
      .select()
      .from(gameSessions)
      .where(eq(gameSessions.id, id))
      .get();

    return row ? rowToGameSession(row) : null;
  }

  async findDailyForActor(actor: SessionActor, dateKey: DateKey): Promise<GameSession | null> {
    const actorCondition =
      actor.userId !== null
        ? eq(gameSessions.userId, actor.userId)
        : actor.guestToken !== null
          ? and(isNull(gameSessions.userId), eq(gameSessions.guestToken, actor.guestToken))
          : null;

    if (!actorCondition) {
      return null;
    }

    const row = this.db
      .select()
      .from(gameSessions)
      .where(
        and(
          eq(gameSessions.mode, 'daily'),
          eq(gameSessions.dateKey, dateKey),
          actorCondition,
        ),
      )
      .orderBy(desc(gameSessions.startedAt))
      .limit(1)
      .get();

    return row ? rowToGameSession(row) : null;
  }

  async findLastEndlessSlugForActor(actor: SessionActor): Promise<string | null> {
    const actorCondition =
      actor.userId !== null
        ? eq(gameSessions.userId, actor.userId)
        : actor.guestToken !== null
          ? and(isNull(gameSessions.userId), eq(gameSessions.guestToken, actor.guestToken))
          : null;

    if (!actorCondition) {
      return null;
    }

    const row = this.db
      .select({ pokemonSlug: gameSessions.pokemonSlug })
      .from(gameSessions)
      .where(and(eq(gameSessions.mode, 'endless'), actorCondition))
      .orderBy(desc(gameSessions.startedAt))
      .limit(1)
      .get();

    return row?.pokemonSlug ?? null;
  }

  async computeGuestStreak(guestToken: string, mode: GameMode): Promise<number> {
    const rows = this.db
      .select({ status: gameSessions.status })
      .from(gameSessions)
      .where(
        and(
          isNull(gameSessions.userId),
          eq(gameSessions.guestToken, guestToken),
          eq(gameSessions.mode, mode),
          inArray(gameSessions.status, ['won', 'lost']),
        ),
      )
      .orderBy(desc(gameSessions.finishedAt), desc(gameSessions.startedAt))
      .limit(100)
      .all();

    let streak = 0;
    for (const row of rows) {
      if (row.status === 'won') {
        streak += 1;
      } else {
        break;
      }
    }
    return streak;
  }

  async save(session: GameSession): Promise<void> {
    const snap = session.toSnapshot();
    const values = {
      id: snap.id,
      mode: snap.mode,
      dateKey: snap.dateKey,
      difficulty: snap.difficulty,
      generationsJson: JSON.stringify(snap.generations),
      userId: snap.userId,
      guestToken: snap.guestToken,
      pokemonSlug: snap.pokemonSlug,
      maskSeed: snap.maskSeed,
      hardcoreTransform: snap.hardcoreTransform,
      stagePlanJson: JSON.stringify(snap.stagePlan),
      currentStep: snap.currentStep,
      guessesJson: JSON.stringify(snap.guesses),
      status: snap.status,
      score: snap.score,
      startedAt: snap.startedAt,
      finishedAt: snap.finishedAt,
    };

    this.db
      .insert(gameSessions)
      .values(values)
      .onConflictDoUpdate({
        target: gameSessions.id,
        set: {
          currentStep: values.currentStep,
          guessesJson: values.guessesJson,
          status: values.status,
          score: values.score,
          finishedAt: values.finishedAt,
        },
      })
      .run();
  }

  async listFinishedDailyWithUsers(
    dateKey: DateKey,
    scope: LeaderboardScope,
  ): Promise<readonly DailySessionWithUser[]> {
    const conditions = [
      eq(gameSessions.mode, 'daily'),
      eq(gameSessions.dateKey, dateKey),
      inArray(gameSessions.status, ['won', 'lost']),
      isNotNull(gameSessions.userId),
    ];

    if (scope === 'guild') {
      conditions.push(eq(users.isGuildMember, 1));
    }

    const rows = this.db
      .select({
        session: gameSessions,
        user: users,
      })
      .from(gameSessions)
      .innerJoin(users, eq(gameSessions.userId, users.discordId))
      .where(and(...conditions))
      .all();

    return rows.map(({ session, user }) => ({
      session: rowToGameSession(session),
      user: rowToDiscordUser(user),
    }));
  }

  async listRecentForUser(
    discordId: string,
    limit: number,
  ): Promise<readonly RecentSessionRecord[]> {
    const rows = this.db
      .select({
        session: gameSessions,
        pokemonNameZh: pokemonBase.nameZhHans,
      })
      .from(gameSessions)
      .leftJoin(pokemonBase, eq(gameSessions.pokemonSlug, pokemonBase.slug))
      .where(eq(gameSessions.userId, discordId))
      .orderBy(desc(gameSessions.startedAt))
      .limit(limit)
      .all();

    return rows.map(({ session, pokemonNameZh }) => ({
      session: rowToGameSession(session),
      pokemonNameZh: pokemonNameZh ?? null,
    }));
  }
}
