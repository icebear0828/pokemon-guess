import type { AuthUser } from '@pokemon/shared';
import { DomainError } from '../shared/DomainError.js';
import type { HmacSignerPort } from '../shared/ports.js';

export interface AdminAccessPolicyOptions {
  readonly adminDiscordUserIds: readonly string[];
  readonly adminApiKey?: string;
  readonly signer: HmacSignerPort;
}

export interface AdminAuthorizationInput {
  readonly apiKey?: string | null;
  readonly user?: AuthUser | null;
}

/**
 * Domain service governing dual administrative access:
 * 1) Constant-time `X-Admin-Api-Key` verification, OR
 * 2) Authenticated Discord session belonging to the configured admin allowlist.
 */
export class AdminAccessPolicy {
  private readonly adminDiscordUserIds: ReadonlySet<string>;
  private readonly adminApiKey?: string;
  private readonly signer: HmacSignerPort;

  constructor(options: AdminAccessPolicyOptions) {
    this.adminDiscordUserIds = new Set(options.adminDiscordUserIds);
    this.adminApiKey = options.adminApiKey;
    this.signer = options.signer;
  }

  isAdminDiscordId(discordId: string): boolean {
    return this.adminDiscordUserIds.has(discordId);
  }

  verifyApiKey(candidate: string): boolean {
    if (!this.adminApiKey || this.adminApiKey.length === 0 || candidate.length === 0) {
      return false;
    }
    return this.signer.constantTimeEqual(candidate, this.adminApiKey);
  }

  /**
   * Authorizes an administrative request and returns the audit actor label.
   * Throws `FORBIDDEN` if signed in as a non-admin, or `UNAUTHORIZED` if unauthenticated.
   */
  authorize(input: AdminAuthorizationInput): string {
    const trimmedKey = input.apiKey?.trim();
    if (trimmedKey && this.verifyApiKey(trimmedKey)) {
      return 'api-key';
    }

    if (input.user) {
      if (input.user.isAdmin || this.isAdminDiscordId(input.user.discordId)) {
        return input.user.discordId;
      }
      throw new DomainError('FORBIDDEN', 'ADMIN_FORBIDDEN', '当前账号没有管理员权限');
    }

    throw new DomainError(
      'UNAUTHORIZED',
      'ADMIN_UNAUTHORIZED',
      '需要管理员身份或有效的 X-Admin-Api-Key',
    );
  }
}
