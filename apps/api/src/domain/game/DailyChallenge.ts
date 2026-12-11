import type { DateKey } from '@pokemon/shared';

export interface DailyChallengeSnapshot {
  readonly dateKey: DateKey;
  readonly pokemonSlug: string;
  readonly maskSeed: string;
  readonly createdAt: string;
}

/**
 * Entity representing the deterministic global daily challenge pinned to a Shanghai calendar date.
 */
export class DailyChallenge {
  public readonly dateKey: DateKey;
  public readonly pokemonSlug: string;
  public readonly maskSeed: string;
  public readonly createdAt: string;

  private constructor(snapshot: DailyChallengeSnapshot) {
    this.dateKey = snapshot.dateKey;
    this.pokemonSlug = snapshot.pokemonSlug;
    this.maskSeed = snapshot.maskSeed;
    this.createdAt = snapshot.createdAt;
  }

  static create(params: {
    readonly dateKey: DateKey;
    readonly pokemonSlug: string;
    readonly maskSeed: string;
    readonly now: Date;
  }): DailyChallenge {
    return new DailyChallenge({
      dateKey: params.dateKey,
      pokemonSlug: params.pokemonSlug,
      maskSeed: params.maskSeed,
      createdAt: params.now.toISOString(),
    });
  }

  static reconstitute(snapshot: DailyChallengeSnapshot): DailyChallenge {
    return new DailyChallenge({ ...snapshot });
  }

  toSnapshot(): DailyChallengeSnapshot {
    return {
      dateKey: this.dateKey,
      pokemonSlug: this.pokemonSlug,
      maskSeed: this.maskSeed,
      createdAt: this.createdAt,
    };
  }
}
