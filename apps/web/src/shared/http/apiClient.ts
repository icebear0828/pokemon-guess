import { ApiErrorSchema } from '@pokemon/shared';
import { getOrCreateGuestToken } from '../../domains/identity/api/guestToken';

export interface SafeParseSchema<T> {
  safeParse(input: unknown):
    | { readonly success: true; readonly data: T }
    | {
        readonly success: false;
        readonly error: { readonly issues: readonly { readonly message: string }[] };
      };
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  public constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export interface RequestJsonOptions {
  readonly method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  readonly body?: unknown;
  readonly includeGuestToken?: boolean;
  readonly signal?: AbortSignal;
}

export async function requestJson<T>(
  path: string,
  schema: SafeParseSchema<T>,
  options: RequestJsonOptions = {},
): Promise<T> {
  const { method = 'GET', body, includeGuestToken = true, signal } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (includeGuestToken) {
    headers['X-Guest-Token'] = getOrCreateGuestToken();
  }

  const response = await fetch(path, {
    method,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  const text = await response.text();
  let parsedJson: unknown = null;

  if (text.length > 0) {
    try {
      parsedJson = JSON.parse(text) as unknown;
    } catch {
      parsedJson = null;
    }
  }

  if (!response.ok) {
    const apiError = ApiErrorSchema.safeParse(parsedJson);
    if (apiError.success) {
      throw new ApiClientError(response.status, apiError.data.error, apiError.data.message);
    }
    throw new ApiClientError(response.status, 'HTTP_ERROR', `请求失败 (${response.status})`);
  }

  const parsed = schema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new ApiClientError(
      500,
      'INVALID_RESPONSE_SCHEMA',
      `接口返回数据结构异常: ${parsed.error.issues[0]?.message ?? 'unknown error'}`,
    );
  }

  return parsed.data;
}
