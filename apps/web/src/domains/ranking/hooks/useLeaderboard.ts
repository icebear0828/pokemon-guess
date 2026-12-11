import { useQuery } from '@tanstack/react-query';
import type { LeaderboardScope } from '@pokemon/shared';
import { leaderboardApi } from '../api/leaderboardApi';

export function useDailyLeaderboard(scope: LeaderboardScope, date: string, enabled: boolean) {
  return useQuery({
    queryKey: ['leaderboard', 'daily', scope, date],
    queryFn: ({ signal }) => leaderboardApi.getDaily(scope, date, signal),
    enabled,
    staleTime: 30_000,
  });
}

export function useEndlessLeaderboard(scope: LeaderboardScope, enabled: boolean) {
  return useQuery({
    queryKey: ['leaderboard', 'endless', scope],
    queryFn: ({ signal }) => leaderboardApi.getEndless(scope, signal),
    enabled,
    staleTime: 30_000,
  });
}

export function useMyStats(discordId: string | null) {
  return useQuery({
    queryKey: ['me-stats', discordId ?? 'guest'],
    queryFn: ({ signal }) => leaderboardApi.getMyStats(signal),
    enabled: discordId !== null,
    staleTime: 30_000,
  });
}
