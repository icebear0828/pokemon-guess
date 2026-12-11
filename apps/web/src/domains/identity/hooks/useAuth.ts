import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authApi } from '../api/authApi';

export function useAuth(onLogoutSuccess?: () => void, onLogoutError?: (message: string) => void) {
  const queryClient = useQueryClient();

  const authQuery = useQuery({
    queryKey: ['auth-me'],
    queryFn: ({ signal }) => authApi.getMe(signal),
    staleTime: 60_000,
    retry: 1,
  });

  const logoutMutation = useMutation({
    mutationFn: () => authApi.logout(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['auth-me'] });
      void queryClient.invalidateQueries({ queryKey: ['daily-session'] });
      void queryClient.invalidateQueries({ queryKey: ['me-stats'] });
      onLogoutSuccess?.();
    },
    onError: (err: Error) => {
      onLogoutError?.(err.message || '退出登录失败');
    },
  });

  return {
    user: authQuery.data?.user ?? null,
    oauthConfigured: authQuery.data?.oauthConfigured ?? false,
    isLoadingAuth: authQuery.isLoading,
    logout: () => logoutMutation.mutate(),
    isLoggingOut: logoutMutation.isPending,
  };
}
