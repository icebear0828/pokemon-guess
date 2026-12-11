import type { ErrorHandler } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ZodError } from 'zod';
import type { ApiError } from '@pokemon/shared';
import { isDomainError, type DomainErrorCategory } from '../../../domain/shared/DomainError.js';

const CATEGORY_TO_HTTP_STATUS: Readonly<Record<DomainErrorCategory, ContentfulStatusCode>> = {
  VALIDATION: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  BAD_GATEWAY: 502,
  UNAVAILABLE: 503,
  INTERNAL: 500,
};

export const errorHandler: ErrorHandler = (err, c) => {
  if (isDomainError(err)) {
    const status = CATEGORY_TO_HTTP_STATUS[err.category];
    const body: ApiError =
      err.details !== undefined
        ? { error: err.code, message: err.message, details: err.details }
        : { error: err.code, message: err.message };
    return c.json(body, status);
  }

  if (err instanceof ZodError) {
    const body: ApiError = {
      error: 'VALIDATION_ERROR',
      message: '请求参数校验失败',
      details: err.flatten(),
    };
    return c.json(body, 400);
  }

  if (err instanceof SyntaxError && err.message.toLowerCase().includes('json')) {
    const body: ApiError = {
      error: 'INVALID_JSON',
      message: '请求体不是有效的 JSON 格式',
    };
    return c.json(body, 400);
  }

  console.error('[api] unhandled error:', err);
  const body: ApiError = {
    error: 'INTERNAL_SERVER_ERROR',
    message: '服务器内部错误',
  };
  return c.json(body, 500);
};
