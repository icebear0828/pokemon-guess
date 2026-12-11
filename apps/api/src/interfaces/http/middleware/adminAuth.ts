import { createMiddleware } from 'hono/factory';
import type { AdminAccessPolicy } from '../../../domain/identity/AdminAccessPolicy.js';
import type { AppEnv } from '../types.js';

export function createAdminAuthMiddleware(adminPolicy: AdminAccessPolicy) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const apiKey = c.req.header('x-admin-api-key');
    const authUser = c.get('authUser');

    const actor = adminPolicy.authorize({
      apiKey,
      user: authUser,
    });

    c.set('adminActor', actor);
    await next();
  });
}
