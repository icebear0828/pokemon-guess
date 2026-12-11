import type { AuthSession } from './AuthSession.js';
import type { DiscordProfileData, DiscordUser } from './DiscordUser.js';

export type DiscordOAuthProfile = DiscordProfileData;

export interface AuthSessionWithUser {
  readonly session: AuthSession;
  readonly user: DiscordUser;
}

export interface UserRepository {
  findByDiscordId(discordId: string): Promise<DiscordUser | null>;
  upsert(user: DiscordUser): Promise<DiscordUser>;
}

export interface AuthSessionRepository {
  create(session: AuthSession): Promise<void>;
  findWithUserById(hashedId: string): Promise<AuthSessionWithUser | null>;
  deleteById(hashedId: string): Promise<void>;
}

export interface DiscordOAuthPort {
  isConfigured(): boolean;
  buildAuthorizeUrl(state: string): string;
  exchangeCodeForProfile(code: string): Promise<DiscordOAuthProfile>;
}
