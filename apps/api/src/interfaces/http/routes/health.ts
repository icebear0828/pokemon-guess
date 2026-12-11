import { Hono } from 'hono';
import type { PokemonCatalogRepository } from '../../../domain/catalog/ports.js';
import type { DiscordOAuthPort } from '../../../domain/identity/ports.js';
import type { AppEnv } from '../types.js';

export interface HealthRoutesDeps {
  readonly catalog: PokemonCatalogRepository;
  readonly discordOAuth: DiscordOAuthPort;
}

export function createHealthRoutes(deps: HealthRoutesDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/', async (c) => {
    const pokemonCount = await deps.catalog.count({ onlyEnabled: true });
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      status: 'healthy',
      pokemonCount,
      oauthConfigured: deps.discordOAuth.isConfigured(),
    });
  });

  return router;
}
