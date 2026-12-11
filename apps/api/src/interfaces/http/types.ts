import type { AuthUser } from '@pokemon/shared';

export const AUTH_SESSION_COOKIE = 'pokemon_auth_session';
export const OAUTH_STATE_COOKIE = 'pokemon_oauth_state';
export const GUEST_TOKEN_COOKIE = 'pokemon_guest';

export interface AppVariables {
  authUser: AuthUser | null;
  guestToken: string | null;
  adminActor: string | null;
}

export interface AppEnv {
  Variables: AppVariables;
}
