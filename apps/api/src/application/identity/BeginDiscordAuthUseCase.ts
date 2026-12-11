import type { DiscordOAuthPort } from '../../domain/identity/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';
import type { IdGeneratorPort } from '../../domain/shared/ports.js';

export interface BeginDiscordAuthOutput {
  readonly url: string;
  readonly state: string;
}

export class BeginDiscordAuthUseCase {
  constructor(
    private readonly discordOAuth: DiscordOAuthPort,
    private readonly idGen: IdGeneratorPort,
  ) {}

  execute(): BeginDiscordAuthOutput {
    if (!this.discordOAuth.isConfigured()) {
      throw new DomainError(
        'UNAVAILABLE',
        'DISCORD_OAUTH_NOT_CONFIGURED',
        'Discord OAuth2 尚未配置，当前可直接使用游客模式游玩。',
      );
    }

    const state = this.idGen.randomHex(24);
    const url = this.discordOAuth.buildAuthorizeUrl(state);
    return { url, state };
  }
}
