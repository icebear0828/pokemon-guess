import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AuthMeResponse } from '@pokemon/shared';
import type { BeginDiscordAuthUseCase } from '../../../application/identity/BeginDiscordAuthUseCase.js';
import type { CompleteDiscordAuthUseCase } from '../../../application/identity/CompleteDiscordAuthUseCase.js';
import type { LogoutUseCase } from '../../../application/identity/LogoutUseCase.js';
import {
  OAUTH_STATE_TTL_SECONDS,
  SESSION_TTL_SECONDS,
} from '../../../domain/identity/AuthSession.js';
import type { DiscordOAuthPort } from '../../../domain/identity/ports.js';
import { DomainError } from '../../../domain/shared/DomainError.js';
import type { EnvConfig } from '../../../infrastructure/config/env.js';
import { AUTH_SESSION_COOKIE, OAUTH_STATE_COOKIE, type AppEnv } from '../types.js';

export interface AuthRoutesDeps {
  readonly beginDiscordAuth: BeginDiscordAuthUseCase;
  readonly completeDiscordAuth: CompleteDiscordAuthUseCase;
  readonly logout: LogoutUseCase;
  readonly discordOAuth: DiscordOAuthPort;
  readonly env: EnvConfig;
}

export function createAuthRoutes(deps: AuthRoutesDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const isSecureCookie =
    deps.env.nodeEnv === 'production' && deps.env.frontendUrl.startsWith('https://');

  router.get('/discord', (c) => {
    const { url, state } = deps.beginDiscordAuth.execute();

    setCookie(c, OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: isSecureCookie,
      path: '/',
      maxAge: OAUTH_STATE_TTL_SECONDS,
    });

    return c.redirect(url, 302);
  });

  router.get('/discord/callback', async (c) => {
    const oauthError = c.req.query('error');
    if (oauthError) {
      deleteCookie(c, OAUTH_STATE_COOKIE, { path: '/' });
      const redirectUrl = new URL(deps.env.frontendUrl);
      redirectUrl.searchParams.set('authError', oauthError);
      return c.redirect(redirectUrl.toString(), 302);
    }

    const code = c.req.query('code')?.trim();
    const state = c.req.query('state')?.trim();
    const expectedState = getCookie(c, OAUTH_STATE_COOKIE);
    deleteCookie(c, OAUTH_STATE_COOKIE, { path: '/' });

    if (!code) {
      throw new DomainError('VALIDATION', 'MISSING_OAUTH_CODE', '缺少 Discord 授权码 code');
    }
    if (!state || !expectedState || state !== expectedState) {
      throw new DomainError(
        'VALIDATION',
        'INVALID_OAUTH_STATE',
        'OAuth2 状态校验失败，请重新发起登录',
      );
    }

    const { sessionToken } = await deps.completeDiscordAuth.execute(code);

    setCookie(c, AUTH_SESSION_COOKIE, sessionToken, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: isSecureCookie,
      path: '/',
      maxAge: SESSION_TTL_SECONDS,
    });

    return c.redirect(deps.env.frontendUrl, 302);
  });

  router.get('/me', (c) => {
    const response: AuthMeResponse = {
      user: c.get('authUser'),
      oauthConfigured: deps.discordOAuth.isConfigured(),
    };
    c.header('Cache-Control', 'no-store');
    return c.json(response);
  });

  router.post('/logout', async (c) => {
    const token = getCookie(c, AUTH_SESSION_COOKIE);
    if (token) {
      await deps.logout.execute(token);
    }
    deleteCookie(c, AUTH_SESSION_COOKIE, { path: '/' });
    c.header('Cache-Control', 'no-store');
    return c.json({ ok: true });
  });

  return router;
}
