import {
  DailyLeaderboardResponseSchema,
  EndlessLeaderboardResponseSchema,
  MeStatsResponseSchema,
  type DailyLeaderboardResponse,
  type EndlessLeaderboardResponse,
  type LeaderboardScope,
  type MeStatsResponse,
} from '@pokemon/shared';
import { requestJson } from '../../../shared/http/apiClient';

export const leaderboardApi = {
  getDaily(
    scope: LeaderboardScope,
    date?: string,
    signal?: AbortSignal,
  ): Promise<DailyLeaderboardResponse> {
    const params = new URLSearchParams({ scope });
    if (date && date.trim().length > 0) {
      params.set('date', date);
    }
    return requestJson(
      `/api/leaderboard/daily?${params.toString()}`,
      DailyLeaderboardResponseSchema,
      { signal },
    );
  },

  getEndless(
    scope: LeaderboardScope,
    signal?: AbortSignal,
  ): Promise<EndlessLeaderboardResponse> {
    const params = new URLSearchParams({ scope });
    return requestJson(
      `/api/leaderboard/endless?${params.toString()}`,
      EndlessLeaderboardResponseSchema,
      { signal },
    );
  },

  getMyStats(signal?: AbortSignal): Promise<MeStatsResponse> {
    return requestJson('/api/me/stats', MeStatsResponseSchema, { signal });
  },
};
