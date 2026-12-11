import type { AuthUser } from '@pokemon/shared';
import type { AdminAccessPolicy } from '../../domain/identity/AdminAccessPolicy.js';
import { AuthSession } from '../../domain/identity/AuthSession.js';
import { DiscordUser } from '../../domain/identity/DiscordUser.js';
import type {
  AuthSessionRepository,
  DiscordOAuthPort,
  UserRepository,
} from '../../domain/identity/ports.js';
import type { PlayerStatsRepository } from '../../domain/ranking/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';
import type { ClockPort, HmacSignerPort, IdGeneratorPort } from '../../domain/shared/ports.js';

export interface CompleteDiscordAuthUseCaseDeps {
  readonly discordOAuth: DiscordOAuthPort;
  readonly users: UserRepository;
  readonly authSessions: AuthSessionRepository;
  readonly playerStats: PlayerStatsRepository;
  readonly adminPolicy: AdminAccessPolicy;
  readonly clock: ClockPort;
  readonly idGen: IdGeneratorPort;
  readonly signer: HmacSignerPort;
  readonly sessionSecret: string;
}

export interface CompleteDiscordAuthOutput {
  readonly user: AuthUser;
  readonly sessionToken: string;
  readonly expiresAt: Date;
}

export class CompleteDiscordAuthUseCase {
  constructor(private readonly deps: CompleteDiscordAuthUseCaseDeps) {}

  async issueSessionForUser(
    discordId: string,
  ): Promise<{ readonly sessionToken: string; readonly expiresAt: Date }> {
    const now = this.deps.clock.now();
    const sessionToken = this.deps.idGen.randomBase64Url(32);
    const hashedId = this.deps.signer.hmacSha256Hex(this.deps.sessionSecret, sessionToken);
    const authSession = AuthSession.create({
      hashedId,
      discordId,
      now,
    });
    await this.deps.authSessions.create(authSession);
    return {
      sessionToken,
      expiresAt: new Date(authSession.expiresAt),
    };
  }

  async execute(code: string): Promise<CompleteDiscordAuthOutput> {
    if (!this.deps.discordOAuth.isConfigured()) {
      throw new DomainError(
        'UNAVAILABLE',
        'DISCORD_OAUTH_NOT_CONFIGURED',
        'Discord OAuth2 尚未配置。',
      );
    }

    const profile = await this.deps.discordOAuth.exchangeCodeForProfile(code);
    const now = this.deps.clock.now();

    const existing = await this.deps.users.findByDiscordId(profile.discordId);
    let user: DiscordUser;
    if (existing) {
      existing.updateFromDiscordProfile(profile, now);
      user = await this.deps.users.upsert(existing);
    } else {
      user = await this.deps.users.upsert(DiscordUser.fromOAuthProfile(profile, now));
    }

    await this.deps.playerStats.ensureExists(user.discordId, now);

    const { sessionToken, expiresAt } = await this.issueSessionForUser(user.discordId);
    const isAdmin = this.deps.adminPolicy.isAdminDiscordId(user.discordId);

    return {
      user: user.toAuthUser(isAdmin),
      sessionToken,
      expiresAt,
    };
  }
}
