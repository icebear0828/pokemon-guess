import type { AuthUser } from '@pokemon/shared';

export function resolveTrainerDisplayName(user: AuthUser): string {
  return user.guildNick ?? user.globalName ?? user.username;
}

export function resolveTrainerAvatar(user: AuthUser): string | null {
  return user.guildAvatarUrl ?? user.avatarUrl ?? user.displayAvatarUrl;
}

export function getTrainerInitial(displayName: string): string {
  const trimmed = displayName.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 1).toUpperCase() : '?';
}
