import type { DateKey, GameMode, UserStats } from '@pokemon/shared';
import { shiftDateKey } from '../game/DailySelectionPolicy.js';

export interface PlayerStatsSnapshot {
  readonly discordId: string;
  readonly dailyPlayed: number;
  readonly dailyWon: number;
  readonly dailyStreak: number;
  readonly dailyMaxStreak: number;
  readonly dailyLastDate: DateKey | null;
  readonly endlessPlayed: number;
  readonly endlessWon: number;
  readonly endlessStreak: number;
  readonly endlessMaxStreak: number;
  readonly totalScore: number;
  readonly bestScore: number;
  readonly updatedAt: string;
}

/**
 * Aggregate tracking a signed-in trainer's daily streaks, endless streaks, and score records.
 */
export class PlayerStats {
  public readonly discordId: string;

  private _dailyPlayed: number;
  private _dailyWon: number;
  private _dailyStreak: number;
  private _dailyMaxStreak: number;
  private _dailyLastDate: DateKey | null;
  private _endlessPlayed: number;
  private _endlessWon: number;
  private _endlessStreak: number;
  private _endlessMaxStreak: number;
  private _totalScore: number;
  private _bestScore: number;
  private _updatedAt: string;

  private constructor(snapshot: PlayerStatsSnapshot) {
    this.discordId = snapshot.discordId;
    this._dailyPlayed = snapshot.dailyPlayed;
    this._dailyWon = snapshot.dailyWon;
    this._dailyStreak = snapshot.dailyStreak;
    this._dailyMaxStreak = snapshot.dailyMaxStreak;
    this._dailyLastDate = snapshot.dailyLastDate;
    this._endlessPlayed = snapshot.endlessPlayed;
    this._endlessWon = snapshot.endlessWon;
    this._endlessStreak = snapshot.endlessStreak;
    this._endlessMaxStreak = snapshot.endlessMaxStreak;
    this._totalScore = snapshot.totalScore;
    this._bestScore = snapshot.bestScore;
    this._updatedAt = snapshot.updatedAt;
  }

  static createEmpty(discordId: string, now: Date): PlayerStats {
    return new PlayerStats({
      discordId,
      dailyPlayed: 0,
      dailyWon: 0,
      dailyStreak: 0,
      dailyMaxStreak: 0,
      dailyLastDate: null,
      endlessPlayed: 0,
      endlessWon: 0,
      endlessStreak: 0,
      endlessMaxStreak: 0,
      totalScore: 0,
      bestScore: 0,
      updatedAt: now.toISOString(),
    });
  }

  static reconstitute(snapshot: PlayerStatsSnapshot): PlayerStats {
    return new PlayerStats({ ...snapshot });
  }

  get dailyPlayed(): number {
    return this._dailyPlayed;
  }

  get dailyWon(): number {
    return this._dailyWon;
  }

  get dailyStreak(): number {
    return this._dailyStreak;
  }

  get dailyMaxStreak(): number {
    return this._dailyMaxStreak;
  }

  get dailyLastDate(): DateKey | null {
    return this._dailyLastDate;
  }

  get endlessPlayed(): number {
    return this._endlessPlayed;
  }

  get endlessWon(): number {
    return this._endlessWon;
  }

  get endlessStreak(): number {
    return this._endlessStreak;
  }

  get endlessMaxStreak(): number {
    return this._endlessMaxStreak;
  }

  get totalScore(): number {
    return this._totalScore;
  }

  get bestScore(): number {
    return this._bestScore;
  }

  get updatedAt(): string {
    return this._updatedAt;
  }

  getStreak(mode: GameMode): number {
    return mode === 'daily' ? this._dailyStreak : this._endlessStreak;
  }

  recordDailyOutcome(dateKey: DateKey, won: boolean, score: number, now: Date): void {
    this._dailyPlayed += 1;
    if (won) {
      this._dailyWon += 1;
      if (this._dailyLastDate === shiftDateKey(dateKey, -1)) {
        this._dailyStreak += 1;
      } else if (this._dailyLastDate !== dateKey) {
        this._dailyStreak = 1;
      }
      this._dailyMaxStreak = Math.max(this._dailyMaxStreak, this._dailyStreak);
    } else {
      this._dailyStreak = 0;
    }
    this._dailyLastDate = dateKey;
    this._totalScore += Math.max(0, score);
    this._bestScore = Math.max(this._bestScore, Math.max(0, score));
    this._updatedAt = now.toISOString();
  }

  recordEndlessOutcome(won: boolean, score: number, now: Date): void {
    this._endlessPlayed += 1;
    if (won) {
      this._endlessWon += 1;
      this._endlessStreak += 1;
      this._endlessMaxStreak = Math.max(this._endlessMaxStreak, this._endlessStreak);
    } else {
      this._endlessStreak = 0;
    }
    this._totalScore += Math.max(0, score);
    this._bestScore = Math.max(this._bestScore, Math.max(0, score));
    this._updatedAt = now.toISOString();
  }

  toUserStatsDto(): UserStats {
    return {
      discordId: this.discordId,
      dailyPlayed: this._dailyPlayed,
      dailyWon: this._dailyWon,
      dailyStreak: this._dailyStreak,
      dailyMaxStreak: this._dailyMaxStreak,
      dailyLastDate: this._dailyLastDate,
      endlessPlayed: this._endlessPlayed,
      endlessWon: this._endlessWon,
      endlessStreak: this._endlessStreak,
      endlessMaxStreak: this._endlessMaxStreak,
      totalScore: this._totalScore,
      bestScore: this._bestScore,
    };
  }

  toSnapshot(): PlayerStatsSnapshot {
    return {
      ...this.toUserStatsDto(),
      updatedAt: this._updatedAt,
    };
  }
}
