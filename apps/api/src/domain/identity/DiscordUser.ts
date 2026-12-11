import type { AuthUser } from '@pokemon/shared';

export interface DiscordUserSnapshot {
  readonly discordId: string;
  readonly username: string;
  readonly globalName: string | null;
  readonly guildNick: string | null;
  readonly avatarUrl: string | null;
  readonly guildAvatarUrl: string | null;
  readonly isGuildMember: boolean;
  readonly createdAt: string;
  readonly lastLoginAt: string;
}

export interface DiscordProfileData {
  readonly discordId: string;
  readonly username: string;
  readonly globalName: string | null;
  readonly guildNick: string | null;
  readonly avatarUrl: string | null;
  readonly guildAvatarUrl: string | null;
  readonly isGuildMember: boolean;
}

/**
 * Aggregate representing an authenticated Discord trainer profile, preferring guild-specific
 * nickname and avatar when present.
 */
export class DiscordUser {
  public readonly discordId: string;
  public readonly createdAt: string;

  private _username: string;
  private _globalName: string | null;
  private _guildNick: string | null;
  private _avatarUrl: string | null;
  private _guildAvatarUrl: string | null;
  private _isGuildMember: boolean;
  private _lastLoginAt: string;

  private constructor(snapshot: DiscordUserSnapshot) {
    this.discordId = snapshot.discordId;
    this.createdAt = snapshot.createdAt;
    this._username = snapshot.username;
    this._globalName = snapshot.globalName;
    this._guildNick = snapshot.guildNick;
    this._avatarUrl = snapshot.avatarUrl;
    this._guildAvatarUrl = snapshot.guildAvatarUrl;
    this._isGuildMember = snapshot.isGuildMember;
    this._lastLoginAt = snapshot.lastLoginAt;
  }

  static fromOAuthProfile(profile: DiscordProfileData, now: Date): DiscordUser {
    const nowIso = now.toISOString();
    return new DiscordUser({
      discordId: profile.discordId,
      username: profile.username,
      globalName: profile.globalName,
      guildNick: profile.guildNick?.trim() || null,
      avatarUrl: profile.avatarUrl,
      guildAvatarUrl: profile.guildAvatarUrl,
      isGuildMember: profile.isGuildMember,
      createdAt: nowIso,
      lastLoginAt: nowIso,
    });
  }

  static reconstitute(snapshot: DiscordUserSnapshot): DiscordUser {
    return new DiscordUser({ ...snapshot });
  }

  get username(): string {
    return this._username;
  }

  get globalName(): string | null {
    return this._globalName;
  }

  get guildNick(): string | null {
    return this._guildNick;
  }

  get avatarUrl(): string | null {
    return this._avatarUrl;
  }

  get guildAvatarUrl(): string | null {
    return this._guildAvatarUrl;
  }

  get isGuildMember(): boolean {
    return this._isGuildMember;
  }

  get lastLoginAt(): string {
    return this._lastLoginAt;
  }

  getDisplayName(): string {
    const guildNick = this._guildNick?.trim();
    if (guildNick) {
      return guildNick;
    }
    const globalName = this._globalName?.trim();
    if (globalName) {
      return globalName;
    }
    return this._username;
  }

  getDisplayAvatarUrl(): string | null {
    return this._guildAvatarUrl ?? this._avatarUrl ?? null;
  }

  updateFromDiscordProfile(profile: Omit<DiscordProfileData, 'discordId'>, now: Date): void {
    this._username = profile.username;
    this._globalName = profile.globalName;
    this._guildNick = profile.guildNick?.trim() || null;
    this._avatarUrl = profile.avatarUrl;
    this._guildAvatarUrl = profile.guildAvatarUrl;
    this._isGuildMember = profile.isGuildMember;
    this._lastLoginAt = now.toISOString();
  }

  toAuthUser(isAdmin: boolean): AuthUser {
    return {
      discordId: this.discordId,
      username: this._username,
      globalName: this._globalName,
      guildNick: this._guildNick,
      displayName: this.getDisplayName(),
      avatarUrl: this._avatarUrl,
      guildAvatarUrl: this._guildAvatarUrl,
      displayAvatarUrl: this.getDisplayAvatarUrl(),
      isGuildMember: this._isGuildMember,
      isAdmin,
    };
  }

  toSnapshot(): DiscordUserSnapshot {
    return {
      discordId: this.discordId,
      username: this._username,
      globalName: this._globalName,
      guildNick: this._guildNick,
      avatarUrl: this._avatarUrl,
      guildAvatarUrl: this._guildAvatarUrl,
      isGuildMember: this._isGuildMember,
      createdAt: this.createdAt,
      lastLoginAt: this._lastLoginAt,
    };
  }
}
