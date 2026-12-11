import { Hono } from 'hono';
import { DateKeySchema, LeaderboardScopeSchema } from '@pokemon/shared';
import type { GetDailyLeaderboardUseCase } from '../../../application/ranking/GetDailyLeaderboardUseCase.js';
import type { GetEndlessLeaderboardUseCase } from '../../../application/ranking/GetEndlessLeaderboardUseCase.js';
import type { GetPlayerStatsUseCase } from '../../../application/ranking/GetPlayerStatsUseCase.js';
import { DomainError } from '../../../domain/shared/DomainError.js';
import type { AppEnv } from '../types.js';

export interface LeaderboardRoutesDeps {
  readonly getDailyLeaderboard: GetDailyLeaderboardUseCase;
  readonly getEndlessLeaderboard: GetEndlessLeaderboardUseCase;
}

export function createLeaderboardRoutes(deps: LeaderboardRoutesDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/daily', async (c) => {
    const rawScope = c.req.query('scope') ?? 'guild';
    const scope = LeaderboardScopeSchema.parse(rawScope);

    const rawDate = c.req.query('date')?.trim();
    const dateKey = rawDate && rawDate.length > 0 ? DateKeySchema.parse(rawDate) : undefined;

    const data = await deps.getDailyLeaderboard.execute(scope, dateKey);
    c.header('Cache-Control', 'no-store');
    return c.json(data);
  });

  router.get('/endless', async (c) => {
    const rawScope = c.req.query('scope') ?? 'guild';
    const scope = LeaderboardScopeSchema.parse(rawScope);

    const data = await deps.getEndlessLeaderboard.execute(scope);
    c.header('Cache-Control', 'no-store');
    return c.json(data);
  });

  return router;
}

export interface MeRoutesDeps {
  readonly getPlayerStats: GetPlayerStatsUseCase;
}

export function createMeRoutes(deps: MeRoutesDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/stats', async (c) => {
    const authUser = c.get('authUser');
    if (!authUser) {
      throw new DomainError('UNAUTHORIZED', 'AUTH_REQUIRED', '请先通过 Discord 登录查看个人战绩统计');
    }

    const data = await deps.getPlayerStats.execute(authUser.discordId);
    c.header('Cache-Control', 'no-store');
    return c.json(data);
  });

  return router;
}
