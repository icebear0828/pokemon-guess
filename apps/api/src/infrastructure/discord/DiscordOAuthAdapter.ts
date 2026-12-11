import { z } from 'zod';
import type { DiscordOAuthPort, DiscordOAuthProfile } from '../../domain/identity/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DISCORD_AUTHORIZE_URL = 'https://discord.com/api/oauth2/authorize';
const DISCORD_CDN_BASE = 'https://cdn.discordapp.com';
const DISCORD_SCOPES = 'identify guilds.members.read';

const DiscordTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.string().min(1),
  expires_in: z.number().optional(),
  scope: z.string().optional(),
});

const DiscordUserResponseSchema = z.object({
  id: z.string().min(1),
  username: z.string().min(1),
  global_name: z.string().nullable().optional(),
  avatar: z.string().nullable().optional(),
});

const DiscordGuildMemberResponseSchema = z.object({
  nick: z.string().nullable().optional(),
  avatar: z.string().nullable().optional(),
});

export interface DiscordOAuthAdapterOptions {
  readonly clientId?: string;
  readonly clientSecret?: string;
  readonly guildId?: string;
  readonly redirectUri: string;
  readonly fetchImpl?: typeof fetch;
}

function buildAvatarExtension(hash: string): 'gif' | 'png' {
  return hash.startsWith('a_') ? 'gif' : 'png';
}

function buildGlobalAvatarUrl(
  discordId: string,
  avatarHash: string | null | undefined,
): string | null {
  if (!avatarHash) {
    return null;
  }
  const ext = buildAvatarExtension(avatarHash);
  return `${DISCORD_CDN_BASE}/avatars/${discordId}/${avatarHash}.${ext}?size=256`;
}

function buildGuildAvatarUrl(
  guildId: string,
  discordId: string,
  avatarHash: string | null | undefined,
): string | null {
  if (!avatarHash) {
    return null;
  }
  const ext = buildAvatarExtension(avatarHash);
  return `${DISCORD_CDN_BASE}/guilds/${guildId}/users/${discordId}/avatars/${avatarHash}.${ext}?size=256`;
}

export class DiscordOAuthAdapter implements DiscordOAuthPort {
  private readonly clientId?: string;
  private readonly clientSecret?: string;
  private readonly guildId?: string;
  private readonly redirectUri: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: DiscordOAuthAdapterOptions) {
    this.clientId = options.clientId?.trim() || undefined;
    this.clientSecret = options.clientSecret?.trim() || undefined;
    this.guildId = options.guildId?.trim() || undefined;
    this.redirectUri = options.redirectUri;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  isConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret);
  }

  buildAuthorizeUrl(state: string): string {
    if (!this.clientId || !this.clientSecret) {
      throw new DomainError(
        'UNAVAILABLE',
        'DISCORD_OAUTH_NOT_CONFIGURED',
        'Discord OAuth2 尚未配置，当前可直接使用游客模式游玩。',
      );
    }

    const url = new URL(DISCORD_AUTHORIZE_URL);
    url.searchParams.set('client_id', this.clientId);
    url.searchParams.set('redirect_uri', this.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', DISCORD_SCOPES);
    url.searchParams.set('state', state);
    return url.toString();
  }

  async exchangeCodeForProfile(code: string): Promise<DiscordOAuthProfile> {
    if (!this.clientId || !this.clientSecret) {
      throw new DomainError(
        'UNAVAILABLE',
        'DISCORD_OAUTH_NOT_CONFIGURED',
        'Discord OAuth2 尚未配置。',
      );
    }

    const tokenBody = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.redirectUri,
    });

    const tokenRes = await this.fetchImpl(`${DISCORD_API_BASE}/oauth2/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: tokenBody.toString(),
    });

    if (!tokenRes.ok) {
      throw new DomainError(
        'BAD_GATEWAY',
        'DISCORD_TOKEN_EXCHANGE_FAILED',
        'Discord OAuth2 令牌交换失败',
      );
    }

    const tokenJson: unknown = await tokenRes.json();
    const tokenParsed = DiscordTokenResponseSchema.safeParse(tokenJson);
    if (!tokenParsed.success) {
      throw new DomainError('BAD_GATEWAY', 'DISCORD_TOKEN_INVALID', 'Discord 令牌响应格式异常');
    }

    const accessToken = tokenParsed.data.access_token;

    const userRes = await this.fetchImpl(`${DISCORD_API_BASE}/users/@me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });

    if (!userRes.ok) {
      throw new DomainError('BAD_GATEWAY', 'DISCORD_PROFILE_FAILED', '获取 Discord 用户信息失败');
    }

    const userJson: unknown = await userRes.json();
    const userParsed = DiscordUserResponseSchema.safeParse(userJson);
    if (!userParsed.success) {
      throw new DomainError(
        'BAD_GATEWAY',
        'DISCORD_PROFILE_INVALID',
        'Discord 用户信息格式异常',
      );
    }

    const discordUser = userParsed.data;
    const globalAvatarUrl = buildGlobalAvatarUrl(discordUser.id, discordUser.avatar);

    let isGuildMember = false;
    let guildNick: string | null = null;
    let guildAvatarUrl: string | null = null;

    if (this.guildId) {
      try {
        const memberRes = await this.fetchImpl(
          `${DISCORD_API_BASE}/users/@me/guilds/${encodeURIComponent(this.guildId)}/member`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
              Accept: 'application/json',
            },
          },
        );
        if (memberRes.ok) {
          const memberJson: unknown = await memberRes.json();
          const memberParsed = DiscordGuildMemberResponseSchema.safeParse(memberJson);
          if (memberParsed.success) {
            isGuildMember = true;
            guildNick = memberParsed.data.nick?.trim() || null;
            guildAvatarUrl = buildGuildAvatarUrl(
              this.guildId,
              discordUser.id,
              memberParsed.data.avatar,
            );
          }
        }
      } catch {
        // Gracefully fall back to global Discord profile when guild member lookup fails
        isGuildMember = false;
        guildNick = null;
        guildAvatarUrl = null;
      }
    }

    return {
      discordId: discordUser.id,
      username: discordUser.username,
      globalName: discordUser.global_name ?? null,
      guildNick,
      avatarUrl: globalAvatarUrl,
      guildAvatarUrl,
      isGuildMember,
    };
  }
}
