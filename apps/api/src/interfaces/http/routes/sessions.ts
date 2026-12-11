import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import {
  CreateSessionRequestSchema,
  SubmitGuessRequestSchema,
} from '@pokemon/shared';
import type { GetSessionImageUseCase } from '../../../application/game/GetSessionImageUseCase.js';
import type { GetSessionUseCase } from '../../../application/game/GetSessionUseCase.js';
import type { RequestHintUseCase } from '../../../application/game/RequestHintUseCase.js';
import type { StartSessionUseCase } from '../../../application/game/StartSessionUseCase.js';
import type { SubmitGuessUseCase } from '../../../application/game/SubmitGuessUseCase.js';
import type { SessionActor } from '../../../domain/game/GameSession.js';
import type { IdGeneratorPort } from '../../../domain/shared/ports.js';
import type { EnvConfig } from '../../../infrastructure/config/env.js';
import { GUEST_TOKEN_COOKIE, type AppEnv } from '../types.js';

const GUEST_COOKIE_MAX_AGE = 365 * 24 * 60 * 60; // 1 year

export interface SessionRoutesDeps {
  readonly startSession: StartSessionUseCase;
  readonly getSession: GetSessionUseCase;
  readonly submitGuess: SubmitGuessUseCase;
  readonly requestHint: RequestHintUseCase;
  readonly getSessionImage: GetSessionImageUseCase;
  readonly idGen: IdGeneratorPort;
  readonly env: EnvConfig;
}

export function createSessionRoutes(deps: SessionRoutesDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const isSecureCookie =
    deps.env.nodeEnv === 'production' && deps.env.frontendUrl.startsWith('https://');

  router.post('/', async (c) => {
    const rawBody: unknown = await c.req.json();
    const input = CreateSessionRequestSchema.parse(rawBody);

    const authUser = c.get('authUser');
    let guestToken = c.get('guestToken');

    if (!authUser) {
      if (!guestToken) {
        guestToken = `guest_${deps.idGen.nextUuid()}`;
      }
      if (getCookie(c, GUEST_TOKEN_COOKIE) !== guestToken) {
        setCookie(c, GUEST_TOKEN_COOKIE, guestToken, {
          httpOnly: true,
          sameSite: 'Lax',
          secure: isSecureCookie,
          path: '/',
          maxAge: GUEST_COOKIE_MAX_AGE,
        });
      }
    }

    const actor: SessionActor = {
      userId: authUser?.discordId ?? null,
      guestToken: authUser ? null : guestToken,
    };

    const { session, created } = await deps.startSession.execute(actor, input);
    c.header('Cache-Control', 'no-store');
    return c.json(session, created ? 201 : 200);
  });

  router.get('/:id', async (c) => {
    const id = c.req.param('id');
    const authUser = c.get('authUser');
    const actor: SessionActor = {
      userId: authUser?.discordId ?? null,
      guestToken: c.get('guestToken'),
    };

    const session = await deps.getSession.execute(id, actor);
    c.header('Cache-Control', 'no-store');
    return c.json(session);
  });

  router.get('/:id/image', async (c) => {
    const id = c.req.param('id');
    const step = c.req.query('step');

    const img = await deps.getSessionImage.execute(id, step);
    return c.body(new Uint8Array(img.buffer), 200, {
      'Content-Type': img.contentType,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      ETag: `"${img.etag}"`,
    });
  });

  router.post('/:id/guess', async (c) => {
    const id = c.req.param('id');
    const rawBody: unknown = await c.req.json();
    const input = SubmitGuessRequestSchema.parse(rawBody);

    const authUser = c.get('authUser');
    const actor: SessionActor = {
      userId: authUser?.discordId ?? null,
      guestToken: c.get('guestToken'),
    };

    const session = await deps.submitGuess.execute(id, actor, input.pokemonSlug);
    c.header('Cache-Control', 'no-store');
    return c.json(session);
  });

  router.post('/:id/hint', async (c) => {
    const id = c.req.param('id');
    const authUser = c.get('authUser');
    const actor: SessionActor = {
      userId: authUser?.discordId ?? null,
      guestToken: c.get('guestToken'),
    };

    const session = await deps.requestHint.execute(id, actor);
    c.header('Cache-Control', 'no-store');
    return c.json(session);
  });

  return router;
}
