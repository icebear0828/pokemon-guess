import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { ApiError } from '@pokemon/shared';
import type { AppContainer } from '../../composition/container.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createSessionAuthMiddleware } from './middleware/sessionAuth.js';
import { createAdminRoutes } from './routes/admin.js';
import { createAuthRoutes } from './routes/auth.js';
import { createCatalogRoutes } from './routes/catalog.js';
import { createHealthRoutes } from './routes/health.js';
import { createLeaderboardRoutes, createMeRoutes } from './routes/leaderboard.js';
import { createSessionRoutes } from './routes/sessions.js';
import type { AppEnv } from './types.js';

export function createHttpApp(container: AppContainer): Hono<AppEnv> {
  const { env, useCases, repositories, adapters, adminPolicy, idGen } = container;
  const app = new Hono<AppEnv>();

  app.onError(errorHandler);

  app.use(
    '/api/*',
    cors({
      origin: (origin) => {
        if (!origin) {
          return env.frontendUrl;
        }
        if (origin === env.frontendUrl) {
          return origin;
        }
        if (
          env.nodeEnv !== 'production' &&
          /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
        ) {
          return origin;
        }
        return undefined;
      },
      credentials: true,
      allowHeaders: ['Content-Type', 'Accept', 'X-Guest-Token', 'X-Admin-Api-Key', 'If-None-Match'],
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      exposeHeaders: ['ETag'],
    }),
  );

  app.use('/api/*', createSessionAuthMiddleware(useCases.identity.getCurrentUser));

  app.route(
    '/api/health',
    createHealthRoutes({
      catalog: repositories.catalog,
      discordOAuth: adapters.discordOAuth,
    }),
  );

  app.route(
    '/api/auth',
    createAuthRoutes({
      beginDiscordAuth: useCases.identity.beginDiscordAuth,
      completeDiscordAuth: useCases.identity.completeDiscordAuth,
      logout: useCases.identity.logout,
      discordOAuth: adapters.discordOAuth,
      env,
    }),
  );

  app.route(
    '/api/catalog',
    createCatalogRoutes({
      getSearchIndex: useCases.catalog.getSearchIndex,
    }),
  );

  app.route(
    '/api/sessions',
    createSessionRoutes({
      startSession: useCases.game.startSession,
      getSession: useCases.game.getSession,
      submitGuess: useCases.game.submitGuess,
      requestHint: useCases.game.requestHint,
      getSessionImage: useCases.game.getSessionImage,
      idGen,
      env,
    }),
  );

  app.route(
    '/api/leaderboard',
    createLeaderboardRoutes({
      getDailyLeaderboard: useCases.ranking.getDailyLeaderboard,
      getEndlessLeaderboard: useCases.ranking.getEndlessLeaderboard,
    }),
  );

  app.route(
    '/api/me',
    createMeRoutes({
      getPlayerStats: useCases.ranking.getPlayerStats,
    }),
  );

  app.route(
    '/api/admin',
    createAdminRoutes({
      adminPolicy,
      getAdminDetail: useCases.catalog.getAdminDetail,
      updateOverride: useCases.catalog.updateOverride,
      batchUpsertOverrides: useCases.catalog.batchUpsertOverrides,
      uploadAsset: useCases.catalog.uploadAsset,
      resetOverride: useCases.catalog.resetOverride,
      pinDailyChallenge: useCases.game.pinDailyChallenge,
    }),
  );

  app.notFound((c) => {
    const body: ApiError = {
      error: 'NOT_FOUND',
      message: `接口不存在: ${c.req.method} ${c.req.path}`,
    };
    return c.json(body, 404);
  });

  return app;
}
