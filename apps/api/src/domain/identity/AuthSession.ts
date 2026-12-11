export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const OAUTH_STATE_TTL_SECONDS = 10 * 60; // 10 minutes

export interface AuthSessionSnapshot {
  readonly id: string;
  readonly discordId: string;
  readonly expiresAt: string;
  readonly createdAt: string;
}

/**
 * Entity representing a server-side authentication session keyed by a hashed opaque token.
 */
export class AuthSession {
  public readonly id: string;
  public readonly discordId: string;
  public readonly expiresAt: string;
  public readonly createdAt: string;

  private constructor(snapshot: AuthSessionSnapshot) {
    this.id = snapshot.id;
    this.discordId = snapshot.discordId;
    this.expiresAt = snapshot.expiresAt;
    this.createdAt = snapshot.createdAt;
  }

  static create(params: {
    readonly hashedId: string;
    readonly discordId: string;
    readonly now: Date;
    readonly ttlSeconds?: number;
  }): AuthSession {
    const ttl = params.ttlSeconds ?? SESSION_TTL_SECONDS;
    const expiresAt = new Date(params.now.getTime() + ttl * 1000);
    return new AuthSession({
      id: params.hashedId,
      discordId: params.discordId,
      expiresAt: expiresAt.toISOString(),
      createdAt: params.now.toISOString(),
    });
  }

  static reconstitute(snapshot: AuthSessionSnapshot): AuthSession {
    return new AuthSession({ ...snapshot });
  }

  isExpired(now: Date): boolean {
    return Date.parse(this.expiresAt) <= now.getTime();
  }

  toSnapshot(): AuthSessionSnapshot {
    return {
      id: this.id,
      discordId: this.discordId,
      expiresAt: this.expiresAt,
      createdAt: this.createdAt,
    };
  }
}
