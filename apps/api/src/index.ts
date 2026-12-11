import { serve } from '@hono/node-server';
import { createContainer } from './composition/container.js';
import { createHttpApp } from './interfaces/http/index.js';

async function main(): Promise<void> {
  const container = createContainer();
  const app = createHttpApp(container);
  const { env, repositories, adapters } = container;

  const pokemonCount = await repositories.catalog.count({ onlyEnabled: true });

  const server = serve(
    {
      fetch: app.fetch,
      port: env.port,
    },
    (info) => {
      console.log(
        `[pokemon-api] listening on http://localhost:${info.port} (db=${env.dbPath}, pokemon=${pokemonCount}, discordOAuth=${adapters.discordOAuth.isConfigured() ? 'enabled' : 'disabled'})`,
      );
    },
  );

  const shutdown = (signal: string): void => {
    console.log(`[pokemon-api] received ${signal}, shutting down...`);
    server.close(() => {
      container.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err: unknown) => {
  console.error('[pokemon-api] failed to start:', err);
  process.exit(1);
});
