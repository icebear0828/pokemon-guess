import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Difficulty, GameSessionResponse, Generation } from '@pokemon/shared';
import { gameApi } from '../api/gameApi';

export interface SessionActionCallbacks {
  readonly onFinished?: (session: GameSessionResponse) => void;
}

export function useDailySession(callbacks: SessionActionCallbacks = {}) {
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);
  const queryKey = ['daily-session'] as const;

  const query = useQuery<GameSessionResponse>({
    queryKey,
    queryFn: ({ signal }) =>
      gameApi.createSession({ mode: 'daily', difficulty: 'normal' }, signal),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  function applyUpdate(updated: GameSessionResponse) {
    setActionError(null);
    queryClient.setQueryData(queryKey, updated);
    if (updated.status !== 'playing') {
      void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
      void queryClient.invalidateQueries({ queryKey: ['me-stats'] });
      callbacks.onFinished?.(updated);
    }
  }

  const guessMutation = useMutation({
    mutationFn: ({ sessionId, slug }: { sessionId: string; slug: string }) =>
      gameApi.submitGuess(sessionId, { pokemonSlug: slug }),
    onSuccess: applyUpdate,
    onError: (err: Error) => setActionError(err.message || '提交猜测失败，请重试'),
  });

  const hintMutation = useMutation({
    mutationFn: (sessionId: string) => gameApi.requestHint(sessionId),
    onSuccess: applyUpdate,
    onError: (err: Error) => setActionError(err.message || '获取提示失败，请重试'),
  });

  return {
    session: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    actionError,
    clearError: () => setActionError(null),
    isSubmitting: guessMutation.isPending || hintMutation.isPending,
    submitGuess: (sessionId: string, slug: string) => guessMutation.mutate({ sessionId, slug }),
    requestHint: (sessionId: string) => hintMutation.mutate(sessionId),
  };
}

export interface EndlessSessionParams {
  readonly roundNonce: number;
  readonly difficulty: Difficulty;
  readonly generations: readonly Generation[];
}

export function useEndlessSession(
  params: EndlessSessionParams,
  callbacks: SessionActionCallbacks = {},
) {
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);

  const generationsKey = params.generations.join(',');
  const queryKey = [
    'endless-session',
    params.roundNonce,
    params.difficulty,
    generationsKey,
  ] as const;

  const query = useQuery<GameSessionResponse>({
    queryKey,
    queryFn: ({ signal }) =>
      gameApi.createSession(
        {
          mode: 'endless',
          difficulty: params.difficulty,
          generations: [...params.generations],
        },
        signal,
      ),
    staleTime: Infinity,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  function applyUpdate(updated: GameSessionResponse) {
    setActionError(null);
    queryClient.setQueryData(queryKey, updated);
    if (updated.status !== 'playing') {
      void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
      void queryClient.invalidateQueries({ queryKey: ['me-stats'] });
      callbacks.onFinished?.(updated);
    }
  }

  const guessMutation = useMutation({
    mutationFn: ({ sessionId, slug }: { sessionId: string; slug: string }) =>
      gameApi.submitGuess(sessionId, { pokemonSlug: slug }),
    onSuccess: applyUpdate,
    onError: (err: Error) => setActionError(err.message || '提交猜测失败，请重试'),
  });

  const hintMutation = useMutation({
    mutationFn: (sessionId: string) => gameApi.requestHint(sessionId),
    onSuccess: applyUpdate,
    onError: (err: Error) => setActionError(err.message || '获取提示失败，请重试'),
  });

  return {
    session: query.data,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    actionError,
    clearError: () => setActionError(null),
    isSubmitting: guessMutation.isPending || hintMutation.isPending,
    submitGuess: (sessionId: string, slug: string) => guessMutation.mutate({ sessionId, slug }),
    requestHint: (sessionId: string) => hintMutation.mutate(sessionId),
  };
}
