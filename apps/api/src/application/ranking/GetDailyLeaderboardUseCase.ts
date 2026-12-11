import type {
  DailyLeaderboardEntry,
  DailyLeaderboardResponse,
  DateKey,
  LeaderboardScope,
} from '@pokemon/shared';
import { DailySelectionPolicy } from '../../domain/game/DailySelectionPolicy.js';
import type { GameSessionRepository } from '../../domain/game/ports.js';
import type { ClockPort } from '../../domain/shared/ports.js';

const DEFAULT_LEADERBOARD_LIMIT = 50;

export class GetDailyLeaderboardUseCase {
  constructor(
    private readonly sessions: GameSessionRepository,
    private readonly clock: ClockPort,
  ) {}

  async execute(
    scope: LeaderboardScope,
    dateKey?: DateKey,
  ): Promise<DailyLeaderboardResponse> {
    const targetDate = dateKey ?? DailySelectionPolicy.getShanghaiDateKey(this.clock.now());
    const rows = await this.sessions.listFinishedDailyWithUsers(targetDate, scope);

    interface RawEntry {
      readonly discordId: string;
      readonly displayName: string;
      readonly displayAvatarUrl: string | null;
      readonly isGuildMember: boolean;
      readonly score: number;
      readonly stepsUsed: number;
      readonly maxSteps: number;
      readonly durationMs: number;
      readonly status: 'won' | 'lost';
      readonly finishedAt: string;
    }

    const byUser = new Map<string, RawEntry>();

    for (const { session, user } of rows) {
      const status = session.status === 'won' ? 'won' : 'lost';
      const stepsUsed = Math.max(1, session.guesses.length || session.currentStep);
      const finishedAt = session.finishedAt ?? session.startedAt;
      const startMs = Date.parse(session.startedAt);
      const finishMs = Date.parse(finishedAt);
      const durationMs =
        Number.isFinite(startMs) && Number.isFinite(finishMs)
          ? Math.max(0, Math.round(finishMs - startMs))
          : 0;

      const candidate: RawEntry = {
        discordId: user.discordId,
        displayName: user.getDisplayName(),
        displayAvatarUrl: user.getDisplayAvatarUrl(),
        isGuildMember: user.isGuildMember,
        score: session.score,
        stepsUsed,
        maxSteps: session.maxSteps,
        durationMs,
        status,
        finishedAt,
      };

      const existing = byUser.get(user.discordId);
      if (
        !existing ||
        candidate.score > existing.score ||
        (candidate.score === existing.score && candidate.stepsUsed < existing.stepsUsed)
      ) {
        byUser.set(user.discordId, candidate);
      }
    }

    const sorted = Array.from(byUser.values()).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.status !== b.status) return a.status === 'won' ? -1 : 1;
      if (a.stepsUsed !== b.stepsUsed) return a.stepsUsed - b.stepsUsed;
      if (a.durationMs !== b.durationMs) return a.durationMs - b.durationMs;
      return a.finishedAt.localeCompare(b.finishedAt);
    });

    const entries: DailyLeaderboardEntry[] = sorted
      .slice(0, DEFAULT_LEADERBOARD_LIMIT)
      .map((item, idx) => ({
        rank: idx + 1,
        ...item,
      }));

    return {
      dateKey: targetDate,
      scope,
      entries,
    };
  }
}
