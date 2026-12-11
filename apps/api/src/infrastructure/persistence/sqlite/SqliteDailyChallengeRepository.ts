import { and, eq, gte, lt } from 'drizzle-orm';
import type { DateKey } from '@pokemon/shared';
import { DailyChallenge } from '../../../domain/game/DailyChallenge.js';
import type { DailyChallengeRepository } from '../../../domain/game/ports.js';
import type { AppDatabase } from './client.js';
import { dailyChallenges, type DailyChallengeRow } from './schema.js';

function rowToDailyChallenge(row: DailyChallengeRow): DailyChallenge {
  return DailyChallenge.reconstitute({
    dateKey: row.dateKey,
    pokemonSlug: row.pokemonSlug,
    maskSeed: row.maskSeed,
    createdAt: row.createdAt,
  });
}

export class SqliteDailyChallengeRepository implements DailyChallengeRepository {
  constructor(private readonly db: AppDatabase) {}

  async findByDateKey(dateKey: DateKey): Promise<DailyChallenge | null> {
    const row = this.db
      .select()
      .from(dailyChallenges)
      .where(eq(dailyChallenges.dateKey, dateKey))
      .get();

    return row ? rowToDailyChallenge(row) : null;
  }

  async findRecentSlugs(
    startDateKeyInclusive: DateKey,
    endDateKeyExclusive: DateKey,
  ): Promise<readonly string[]> {
    const rows = this.db
      .select({ pokemonSlug: dailyChallenges.pokemonSlug })
      .from(dailyChallenges)
      .where(
        and(
          gte(dailyChallenges.dateKey, startDateKeyInclusive),
          lt(dailyChallenges.dateKey, endDateKeyExclusive),
        ),
      )
      .all();

    return rows.map((row) => row.pokemonSlug);
  }

  async insertIfAbsent(challenge: DailyChallenge): Promise<DailyChallenge> {
    const snap = challenge.toSnapshot();
    this.db
      .insert(dailyChallenges)
      .values({
        dateKey: snap.dateKey,
        pokemonSlug: snap.pokemonSlug,
        maskSeed: snap.maskSeed,
        createdAt: snap.createdAt,
      })
      .onConflictDoNothing()
      .run();

    const persisted = await this.findByDateKey(snap.dateKey);
    return persisted ?? challenge;
  }

  async upsert(challenge: DailyChallenge): Promise<DailyChallenge> {
    const snap = challenge.toSnapshot();
    this.db
      .insert(dailyChallenges)
      .values({
        dateKey: snap.dateKey,
        pokemonSlug: snap.pokemonSlug,
        maskSeed: snap.maskSeed,
        createdAt: snap.createdAt,
      })
      .onConflictDoUpdate({
        target: dailyChallenges.dateKey,
        set: {
          pokemonSlug: snap.pokemonSlug,
          maskSeed: snap.maskSeed,
        },
      })
      .run();

    const persisted = await this.findByDateKey(snap.dateKey);
    return persisted ?? challenge;
  }
}
