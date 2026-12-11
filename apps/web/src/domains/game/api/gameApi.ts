import {
  GameSessionResponseSchema,
  type CreateSessionRequest,
  type GameSessionResponse,
  type SubmitGuessRequest,
} from '@pokemon/shared';
import { requestJson } from '../../../shared/http/apiClient';

export const gameApi = {
  createSession(payload: CreateSessionRequest, signal?: AbortSignal): Promise<GameSessionResponse> {
    return requestJson('/api/sessions', GameSessionResponseSchema, {
      method: 'POST',
      body: payload,
      signal,
    });
  },

  getSession(sessionId: string, signal?: AbortSignal): Promise<GameSessionResponse> {
    return requestJson(`/api/sessions/${encodeURIComponent(sessionId)}`, GameSessionResponseSchema, {
      signal,
    });
  },

  submitGuess(sessionId: string, payload: SubmitGuessRequest): Promise<GameSessionResponse> {
    return requestJson(
      `/api/sessions/${encodeURIComponent(sessionId)}/guess`,
      GameSessionResponseSchema,
      {
        method: 'POST',
        body: payload,
      },
    );
  },

  requestHint(sessionId: string): Promise<GameSessionResponse> {
    return requestJson(
      `/api/sessions/${encodeURIComponent(sessionId)}/hint`,
      GameSessionResponseSchema,
      {
        method: 'POST',
      },
    );
  },
};
