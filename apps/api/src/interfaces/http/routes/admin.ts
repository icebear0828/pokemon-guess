import { Hono } from 'hono';
import {
  AdminBatchOverridesRequestSchema,
  AdminDailyOverrideRequestSchema,
  AdminOverridePatchRequestSchema,
  DateKeySchema,
  PokemonSlugSchema,
} from '@pokemon/shared';
import type { BatchUpsertOverridesUseCase } from '../../../application/catalog/BatchUpsertOverridesUseCase.js';
import type { GetPokemonAdminDetailUseCase } from '../../../application/catalog/GetPokemonAdminDetailUseCase.js';
import type { ResetPokemonOverrideUseCase } from '../../../application/catalog/ResetPokemonOverrideUseCase.js';
import type { UpdatePokemonOverrideUseCase } from '../../../application/catalog/UpdatePokemonOverrideUseCase.js';
import type { UploadPokemonAssetUseCase } from '../../../application/catalog/UploadPokemonAssetUseCase.js';
import type { PinDailyChallengeUseCase } from '../../../application/game/PinDailyChallengeUseCase.js';
import type { AdminAccessPolicy } from '../../../domain/identity/AdminAccessPolicy.js';
import { DomainError } from '../../../domain/shared/DomainError.js';
import { createAdminAuthMiddleware } from '../middleware/adminAuth.js';
import type { AppEnv } from '../types.js';

export interface AdminRoutesDeps {
  readonly adminPolicy: AdminAccessPolicy;
  readonly getAdminDetail: GetPokemonAdminDetailUseCase;
  readonly updateOverride: UpdatePokemonOverrideUseCase;
  readonly batchUpsertOverrides: BatchUpsertOverridesUseCase;
  readonly uploadAsset: UploadPokemonAssetUseCase;
  readonly resetOverride: ResetPokemonOverrideUseCase;
  readonly pinDailyChallenge: PinDailyChallengeUseCase;
}

function extractUploadedBlob(
  body: Record<string, string | File | (string | File)[]>,
): Blob | null {
  const preferredKeys = ['file', 'image', 'asset', 'artwork'];
  for (const key of preferredKeys) {
    const value = body[key];
    if (value instanceof Blob) {
      return value;
    }
    if (Array.isArray(value)) {
      const found = value.find((item): item is File => item instanceof Blob);
      if (found) {
        return found;
      }
    }
  }

  for (const value of Object.values(body)) {
    if (value instanceof Blob) {
      return value;
    }
    if (Array.isArray(value)) {
      const found = value.find((item): item is File => item instanceof Blob);
      if (found) {
        return found;
      }
    }
  }

  return null;
}

export function createAdminRoutes(deps: AdminRoutesDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.use('*', createAdminAuthMiddleware(deps.adminPolicy));

  router.get('/pokemon/:slug', async (c) => {
    const slug = PokemonSlugSchema.parse(c.req.param('slug'));
    const detail = await deps.getAdminDetail.execute(slug);
    c.header('Cache-Control', 'no-store');
    return c.json(detail);
  });

  router.patch('/pokemon/:slug/override', async (c) => {
    const slug = PokemonSlugSchema.parse(c.req.param('slug'));
    const rawBody: unknown = await c.req.json();
    const patch = AdminOverridePatchRequestSchema.parse(rawBody);
    const actorLabel = c.get('adminActor') ?? 'admin';

    const updated = await deps.updateOverride.execute({ slug, patch, actorLabel });
    c.header('Cache-Control', 'no-store');
    return c.json(updated);
  });

  router.post('/pokemon/overrides/batch', async (c) => {
    const rawBody: unknown = await c.req.json();
    const input = AdminBatchOverridesRequestSchema.parse(rawBody);
    const actorLabel = c.get('adminActor') ?? 'admin';

    const result = await deps.batchUpsertOverrides.execute({
      items: input.items,
      actorLabel,
    });
    c.header('Cache-Control', 'no-store');
    return c.json(result);
  });

  router.put('/pokemon/:slug/asset', async (c) => {
    const slug = PokemonSlugSchema.parse(c.req.param('slug'));
    const actorLabel = c.get('adminActor') ?? 'admin';
    const contentType = (c.req.header('content-type') ?? '').toLowerCase();

    let buffer: Buffer;
    if (contentType.includes('multipart/form-data')) {
      const parsedBody = await c.req.parseBody();
      const blob = extractUploadedBlob(parsedBody);
      if (!blob) {
        throw new DomainError(
          'VALIDATION',
          'MISSING_UPLOAD_FILE',
          '请在 multipart/form-data 中通过 file / image / asset 字段上传图片文件',
        );
      }
      buffer = Buffer.from(await blob.arrayBuffer());
    } else if (contentType.startsWith('image/png') || contentType.startsWith('image/webp')) {
      buffer = Buffer.from(await c.req.arrayBuffer());
    } else {
      throw new DomainError(
        'VALIDATION',
        'INVALID_CONTENT_TYPE',
        '请使用 multipart/form-data 上传 PNG/WebP 图片文件',
      );
    }

    const result = await deps.uploadAsset.execute({ slug, buffer, actorLabel });
    c.header('Cache-Control', 'no-store');
    return c.json(result);
  });

  router.delete('/pokemon/:slug/override', async (c) => {
    const slug = PokemonSlugSchema.parse(c.req.param('slug'));
    const result = await deps.resetOverride.execute(slug);
    c.header('Cache-Control', 'no-store');
    return c.json(result);
  });

  router.post('/daily/:dateKey', async (c) => {
    const dateKey = DateKeySchema.parse(c.req.param('dateKey'));
    const rawBody: unknown = await c.req.json();
    const input = AdminDailyOverrideRequestSchema.parse(rawBody);

    const result = await deps.pinDailyChallenge.execute(dateKey, input);
    c.header('Cache-Control', 'no-store');
    return c.json(result);
  });

  return router;
}
