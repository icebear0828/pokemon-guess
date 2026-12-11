export type DomainErrorCategory =
  | 'VALIDATION'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'BAD_GATEWAY'
  | 'UNAVAILABLE'
  | 'INTERNAL';

/**
 * Framework-agnostic domain error carrying a stable semantic category and error code.
 * Driving adapters (e.g. HTTP errorHandler) map `category` to protocol-specific status codes.
 */
export class DomainError extends Error {
  public readonly category: DomainErrorCategory;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    category: DomainErrorCategory,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'DomainError';
    this.category = category;
    this.code = code;
    this.details = details;
  }
}

export function isDomainError(err: unknown): err is DomainError {
  return err instanceof DomainError;
}
