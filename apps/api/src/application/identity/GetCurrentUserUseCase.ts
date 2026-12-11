import type { AuthMeResponse, AuthUser } from '@pokemon/shared';
import type { AdminAccessPolicy } from '../../domain/identity/AdminAccessPolicy.js';
import type {
  AuthSessionRepository,
  DiscordOAuthPort,
} from '../../domain/identity/ports.js';
import type { ClockPort, HmacSignerPort } from '../../domain/shared/ports.js';

export interface GetCurrentUserUseCaseDeps {
  readonly authSessions: AuthSessionRepository;
  readonly discordOAuth: DiscordOAuthPort;
  readonly adminPolicy: AdminAccessPolicy;
  readonly clock: ClockPort;
  readonly signer: HmacSignerPort;
  readonly sessionSecret: string;
}

export class GetCurrentUserUseCase {
  constructor(private readonly deps: GetCurrentUserUseCaseDeps) {}

  async resolveUser(sessionToken: string | null | undefined): Promise<AuthUser | null> {
    if (!sessionToken || sessionToken.trim().length === 0) {
      return null;
    }

    const hashedId = this.deps.signer.hmacSha256Hex(this.deps.sessionSecret, sessionToken);
    const found = await this.deps.authSessions.findWithUserById(hashedId);
    if (!found) {
      return null;
    }

    if (found.session.isExpired(this.deps.clock.now())) {
      await this.deps.authSessions.deleteById(hashedId);
      return null;
    }

    const isAdmin = this.deps.adminPolicy.isAdminDiscordId(found.user.discordId);
    return found.user.toAuthUser(isAdmin);
  }

  async execute(sessionToken: string | null | undefined): Promise<AuthMeResponse> {
    const user = await this.resolveUser(sessionToken);
    return {
      user,
      oauthConfigured: this.deps.discordOAuth.isConfigured(),
    };
  }
}
