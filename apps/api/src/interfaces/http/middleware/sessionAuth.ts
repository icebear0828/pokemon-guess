import { getCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import type { GetCurrentUserUseCase } from '../../../application/identity/GetCurrentUserUseCase.js';
import { AUTH_SESSION_COOKIE, GUEST_TOKEN_COOKIE, type AppEnv } from '../types.js';

export function createSessionAuthMiddleware(getCurrentUser: GetCurrentUserUseCase) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const sessionToken = getCookie(c, AUTH_SESSION_COOKIE);
    const authUser = sessionToken ? await getCurrentUser.resolveUser(sessionToken) : null;

    const headerGuest = c.req.header('x-guest-token')?.trim();
    const cookieGuest = getCookie(c, GUEST_TOKEN_COOKIE)?.trim();
    const guestToken =
      headerGuest && headerGuest.length >= 4
        ? headerGuest
        : cookieGuest && cookieGuest.length >= 4
          ? cookieGuest
          : null;

    c.set('authUser', authUser);
    c.set('guestToken', guestToken);
    c.set('adminActor', null);

    await next();
  });
}
