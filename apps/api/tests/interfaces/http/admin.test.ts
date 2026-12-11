import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  AdminAssetUploadResponseSchema,
  AdminDailyOverrideResponseSchema,
  AdminPokemonDetailResponseSchema,
  GameSessionResponseSchema,
  type PokemonBaseRecord,
} from '@pokemon/shared';
import { createContainer, type AppContainer } from '../../../src/composition/container.js';
import { DiscordUser } from '../../../src/domain/identity/DiscordUser.js';
import { loadEnv } from '../../../src/infrastructure/config/env.js';
import { AUTH_SESSION_COOKIE, createHttpApp } from '../../../src/interfaces/http/index.js';

async function createColorPng(r: number, g: number, b: number): Promise<Buffer> {
  return sharp({
    create: { width: 100, height: 100, channels: 4, background: { r, g, b, alpha: 1 } },
  })
    .png()
    .toBuffer();
}

const TEST_POKEMON: readonly PokemonBaseRecord[] = [
  {
    slug: 'pikachu',
    dexNumber: 25,
    formKey: 'default',
    isDefaultForm: true,
    generation: 1,
    regionZh: '关都地区',
    regionEn: 'Kanto',
    nameZhHans: '皮卡丘',
    nameZhHant: '皮卡丘',
    nameEn: 'Pikachu',
    pinyin: 'pikaqiu',
    pinyinInitials: 'pkq',
    aliases: [],
    genusZh: '鼠宝可梦',
    genusEn: 'Mouse Pokémon',
    types: ['electric'],
    stats: { hp: 35, atk: 55, def: 40, spa: 50, spd: 50, spe: 90, bst: 320 },
    abilities: ['静电'],
    debutGames: ['红', '绿'],
    evolutionHintZh: '第 2/3 阶段',
    flavorTextsZh: ['皮卡丘脸颊带电。'],
    flavorTextsEn: ['Pikachu has electric cheeks.'],
    baseAssetKey: 'base/pikachu.png',
    syncedAt: '2026-12-11T00:00:00.000Z',
  },
  {
    slug: 'mewtwo',
    dexNumber: 150,
    formKey: 'default',
    isDefaultForm: true,
    generation: 1,
    regionZh: '关都地区',
    regionEn: 'Kanto',
    nameZhHans: '超梦',
    nameZhHant: '超夢',
    nameEn: 'Mewtwo',
    pinyin: 'chaomeng',
    pinyinInitials: 'cm',
    aliases: [],
    genusZh: '基因宝可梦',
    genusEn: 'Genetic Pokémon',
    types: ['psychic'],
    stats: { hp: 106, atk: 110, def: 90, spa: 154, spd: 90, spe: 130, bst: 680 },
    abilities: ['压迫感'],
    debutGames: ['红', '绿'],
    evolutionHintZh: '无进化链',
    flavorTextsZh: ['超梦是由基因工程诞生的。'],
    flavorTextsEn: ['Mewtwo was created by science.'],
    baseAssetKey: 'base/mewtwo.png',
    syncedAt: '2026-12-11T00:00:00.000Z',
  },
];

describe('Admin HTTP routes', () => {
  let tempDir: string;
  let container: AppContainer;
  let app: ReturnType<typeof createHttpApp>;
  const ADMIN_KEY = 'test-admin-api-key-999';
  const ADMIN_DISCORD_ID = '100000000000000099';
  const FIXED_NOW = new Date('2026-12-11T04:00:00.000Z');

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'pokemon-http-admin-'));
    const env = loadEnv({
      NODE_ENV: 'test',
      DB_PATH: ':memory:',
      ASSETS_DIR: tempDir,
      ADMIN_API_KEY: ADMIN_KEY,
      ADMIN_DISCORD_USER_IDS: ADMIN_DISCORD_ID,
    });

    container = createContainer({
      env,
      clock: { now: () => FIXED_NOW },
    });
    app = createHttpApp(container);

    await container.repositories.catalog.upsertBaseMany(TEST_POKEMON);
    await container.adapters.assets.put('base/pikachu.png', await createColorPng(255, 220, 0), 'image/png');
    await container.adapters.assets.put('base/mewtwo.png', await createColorPng(180, 120, 220), 'image/png');
  });

  afterEach(async () => {
    container.close();
    await rm(tempDir, { recursive: true, force: true });
  });

  it('enforces dual auth (401 unauth, 403 non-admin Discord user, 200 API key or admin Discord user)', async () => {
    expect((await app.request('/api/admin/pokemon/pikachu')).status).toBe(401);
    expect(
      (
        await app.request('/api/admin/pokemon/pikachu', {
          headers: { 'X-Admin-Api-Key': 'wrong-key' },
        })
      ).status,
    ).toBe(401);

    await container.repositories.users.upsert(
      DiscordUser.fromOAuthProfile(
        {
          discordId: 'regular-user',
          username: 'normal',
          globalName: 'Normal',
          guildNick: null,
          avatarUrl: null,
          guildAvatarUrl: null,
          isGuildMember: true,
        },
        FIXED_NOW,
      ),
    );
    await container.repositories.users.upsert(
      DiscordUser.fromOAuthProfile(
        {
          discordId: ADMIN_DISCORD_ID,
          username: 'admin_boss',
          globalName: 'Admin',
          guildNick: '管理员',
          avatarUrl: null,
          guildAvatarUrl: null,
          isGuildMember: true,
        },
        FIXED_NOW,
      ),
    );

    const regularSession =
      await container.useCases.identity.completeDiscordAuth.issueSessionForUser('regular-user');
    expect(
      (
        await app.request('/api/admin/pokemon/pikachu', {
          headers: { Cookie: `${AUTH_SESSION_COOKIE}=${regularSession.sessionToken}` },
        })
      ).status,
    ).toBe(403);

    const adminSession =
      await container.useCases.identity.completeDiscordAuth.issueSessionForUser(ADMIN_DISCORD_ID);
    const byDiscord = await app.request('/api/admin/pokemon/pikachu', {
      headers: { Cookie: `${AUTH_SESSION_COOKIE}=${adminSession.sessionToken}` },
    });
    expect(byDiscord.status).toBe(200);
    AdminPokemonDetailResponseSchema.parse(await byDiscord.json());

    const byKey = await app.request('/api/admin/pokemon/pikachu', {
      headers: { 'X-Admin-Api-Key': ADMIN_KEY },
    });
    expect(byKey.status).toBe(200);
    AdminPokemonDetailResponseSchema.parse(await byKey.json());
  });

  it('patches overrides, batch upserts, pins daily challenge, and reflects changes in live game clues', async () => {
    const authHeaders = {
      'Content-Type': 'application/json',
      'X-Admin-Api-Key': ADMIN_KEY,
    };

    const pinRes = await app.request('/api/admin/daily/2026-12-11', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ pokemonSlug: 'pikachu', maskSeed: 'pinned-seed-123' }),
    });
    expect(pinRes.status).toBe(200);
    expect(AdminDailyOverrideResponseSchema.parse(await pinRes.json()).pokemonSlug).toBe('pikachu');

    const patchRes = await app.request('/api/admin/pokemon/pikachu/override', {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        customLoreZh: '热更新故事：皮卡丘在测试中大放异彩。',
        mediaAppearances: [
          {
            type: 'movie',
            title: '剧场版《特别测试冒险》',
            year: 2026,
            roleNote: '作为核心主角登场',
          },
        ],
      }),
    });
    expect(patchRes.status).toBe(200);
    const patched = AdminPokemonDetailResponseSchema.parse(await patchRes.json());
    expect(patched.merged.hasOverride).toBe(true);
    expect(patched.merged.mediaAppearances[0]?.title).toBe('剧场版《特别测试冒险》');

    const guestHeaders = { 'Content-Type': 'application/json', 'X-Guest-Token': 'guest_admin_e2e' };
    const created = GameSessionResponseSchema.parse(
      await (
        await app.request('/api/sessions', {
          method: 'POST',
          headers: guestHeaders,
          body: JSON.stringify({ mode: 'daily', difficulty: 'normal' }),
        })
      ).json(),
    );

    let current = created;
    for (let i = 0; i < 5; i += 1) {
      current = GameSessionResponseSchema.parse(
        await (
          await app.request(`/api/sessions/${created.id}/hint`, {
            method: 'POST',
            headers: guestHeaders,
          })
        ).json(),
      );
    }

    expect(current.currentStep).toBe(6);
    expect(current.clues.lv5?.flavorTextZh).toContain('热更新故事');
    expect(current.clues.lv5?.flavorTextZh).not.toContain('皮卡丘');
    expect(current.clues.lv6?.mediaAppearances[0]?.title).toBe('剧场版《特别测试冒险》');

    const batchRes = await app.request('/api/admin/pokemon/overrides/batch', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        items: [{ slug: 'mewtwo', customLoreZh: '批量更新的超梦背景故事。' }],
      }),
    });
    expect(batchRes.status).toBe(200);
    expect(await batchRes.json()).toEqual({ updated: 1, slugs: ['mewtwo'] });
  });

  it('uploads custom PNG asset, invalidates mask cache immediately, rejects non-images, and reverts on DELETE override', async () => {
    const badForm = new FormData();
    badForm.append('file', new Blob(['not an image'], { type: 'text/plain' }), 'bad.txt');
    const badRes = await app.request('/api/admin/pokemon/pikachu/asset', {
      method: 'PUT',
      headers: { 'X-Admin-Api-Key': ADMIN_KEY },
      body: badForm,
    });
    expect(badRes.status).toBe(415);

    await app.request('/api/admin/daily/2026-12-11', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Api-Key': ADMIN_KEY },
      body: JSON.stringify({ pokemonSlug: 'pikachu', maskSeed: 'cache-test-seed' }),
    });

    const guestHeaders = { 'Content-Type': 'application/json', 'X-Guest-Token': 'guest_asset_swap' };
    const sess = GameSessionResponseSchema.parse(
      await (
        await app.request('/api/sessions', {
          method: 'POST',
          headers: guestHeaders,
          body: JSON.stringify({ mode: 'daily', difficulty: 'normal' }),
        })
      ).json(),
    );
    await app.request(`/api/sessions/${sess.id}/hint`, { method: 'POST', headers: guestHeaders });
    await app.request(`/api/sessions/${sess.id}/hint`, { method: 'POST', headers: guestHeaders });

    const beforeBuf = Buffer.from(
      await (await app.request(`/api/sessions/${sess.id}/image?step=3`)).arrayBuffer(),
    );

    const newPng = await createColorPng(20, 220, 90);
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(newPng)], { type: 'image/png' }), 'custom-pikachu.png');

    const uploadRes = await app.request('/api/admin/pokemon/pikachu/asset', {
      method: 'PUT',
      headers: { 'X-Admin-Api-Key': ADMIN_KEY },
      body: form,
    });
    expect(uploadRes.status).toBe(200);
    const uploaded = AdminAssetUploadResponseSchema.parse(await uploadRes.json());
    expect(uploaded.slug).toBe('pikachu');
    expect(uploaded.assetKey).toMatch(/^custom\/pikachu-/);
    expect(uploaded.cacheInvalidated).toBe(true);

    const afterUploadBuf = Buffer.from(
      await (await app.request(`/api/sessions/${sess.id}/image?step=3`)).arrayBuffer(),
    );
    expect(afterUploadBuf.equals(beforeBuf)).toBe(false);

    const deleteRes = await app.request('/api/admin/pokemon/pikachu/override', {
      method: 'DELETE',
      headers: { 'X-Admin-Api-Key': ADMIN_KEY },
    });
    expect(deleteRes.status).toBe(200);

    const detailAfterDelete = AdminPokemonDetailResponseSchema.parse(
      await (
        await app.request('/api/admin/pokemon/pikachu', {
          headers: { 'X-Admin-Api-Key': ADMIN_KEY },
        })
      ).json(),
    );
    expect(detailAfterDelete.override).toBeNull();
    expect(detailAfterDelete.merged.assetKey).toBe('base/pikachu.png');

    const afterDeleteBuf = Buffer.from(
      await (await app.request(`/api/sessions/${sess.id}/image?step=3`)).arrayBuffer(),
    );
    expect(afterDeleteBuf.equals(beforeBuf)).toBe(true);
  });
});
