import { AuthMeResponseSchema, type AuthMeResponse } from '@pokemon/shared';
import { ApiClientError, requestJson } from '../../../shared/http/apiClient';
import { getOrCreateGuestToken } from './guestToken';

export const authApi = {
  getMe(signal?: AbortSignal): Promise<AuthMeResponse> {
    return requestJson('/api/auth/me', AuthMeResponseSchema, { signal });
  },

  async logout(): Promise<void> {
    const response = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Guest-Token': getOrCreateGuestToken(),
      },
    });
    if (!response.ok) {
      throw new ApiClientError(response.status, 'LOGOUT_FAILED', '退出登录失败，请稍后重试');
    }
  },
};
