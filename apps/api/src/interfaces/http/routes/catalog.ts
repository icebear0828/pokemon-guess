import { Hono } from 'hono';
import type { GetCatalogSearchIndexUseCase } from '../../../application/catalog/GetCatalogSearchIndexUseCase.js';
import type { AppEnv } from '../types.js';

export interface CatalogRoutesDeps {
  readonly getSearchIndex: GetCatalogSearchIndexUseCase;
}

export function createCatalogRoutes(deps: CatalogRoutesDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/index', async (c) => {
    const { payload, etag } = await deps.getSearchIndex.execute();
    const quotedEtag = `"${etag}"`;
    const ifNoneMatch = c.req.header('if-none-match');

    c.header('ETag', quotedEtag);
    c.header('Cache-Control', 'public, max-age=60, must-revalidate');

    if (ifNoneMatch && ifNoneMatch.split(',').some((tag) => tag.trim() === quotedEtag)) {
      return c.body(null, 304);
    }

    return c.json(payload, 200);
  });

  return router;
}
