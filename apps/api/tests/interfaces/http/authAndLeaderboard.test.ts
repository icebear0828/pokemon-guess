import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AuthMeResponseSchema,
  DailyLeaderboardResponseSchema,
  EndlessLeaderboardResponseSchema,
  MeStatsResponseSchema,
  type PokemonBaseRecord,
} from '@pokemon/shared';
import { createContainer, type AppContainer } from '../../../src/composition/container.js';
import { DiscordUser } from '../../../src/domain/identity/DiscordUser.js';
import { loadEnv } from '../../../src/infrastructure/config/env.js';
import { AUTH_SESSION_COOKIE, createHttpApp } from '../../../src/interfaces/http/index.js';

async function createSamplePng(): Promise<Buffer> {
  return sharp({
    create: { width: 64, height: 64, channels: 4, background: { r: 255, g: 200, b: 0, alpha: 1 } },
  })
    .png()
    .toBuffer();
}

const SAMPLE_PIKACHU: PokemonBaseRecord = {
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
  debutGames: ['红'],
  evolutionHintZh: '共 3 阶进化链，当前处于第 2 阶段（中间进化形态）',
  flavorTextsZh: ['皮卡丘储存电力。'],
  flavorTextsEn: ['Pikachu stores power.'],
  baseAssetKey: 'base/pikachu.png',
  syncedAt: '2026-12-11T00:00:00.000Z',
};

function extractCookieValue(setCookieHeaders: readonly string[], name: string): string | null {
  for (const header of setCookieHeaders) {
    const match = new RegExp(`^${name}=([^;]+)`).exec(header);
    if (match && match[1]) {
      return match[1];
    }
  }
  return null;
}

describe('Auth & Leaderboard HTTP routes', () => {
  let tempDir: string;
  let container: AppContainer | null = null;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'pokemon-http-auth-lb-'));
  });

  afterEach(async () => {
    container?.close();
    container = null;
    await rm(tempDir, { recursive: true, force: true });
  });

  it('handles missing Discord OAuth config cleanly with 503 and oauthConfigured=false', async () => {
    const env = loadEnv({
      NODE_ENV: 'test',
      DB_PATH: ':memory:',
      ASSETS_DIR: tempDir,
      DISCORD_CLIENT_ID: '',
      DISCORD_CLIENT_SECRET: '',
    });
    container = createContainer({ env });
    const app = createHttpApp(container);

    const meRes = await app.request('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(AuthMeResponseSchema.parse(await meRes.json())).toEqual({
      user: null,
      oauthConfigured: false,
    });

    const loginRes = await app.request('/api/auth/discord');
    expect(loginRes.status).toBe(503);
    const errBody = (await loginRes.json()) as { error: string; message: string };
    expect(errBody.error).toBe('DISCORD_OAUTH_NOT_CONFIGURED');
    expect(errBody.message.length).toBeGreaterThan(0);
  });

  it('completes Discord OAuth2 login flow with CSRF state check, session cookie, and logout', async () => {
    const mockFetch = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/oauth2/token')) {
        return new Response(JSON.stringify({ access_token: 'mock-tok', token_type: 'Bearer' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/users/@me')) {
        return new Response(
          JSON.stringify({
            id: '100000000000000001',
            username: 'red_champ',
            global_name: 'Red',
            avatar: 'avatar123',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ nick: '群内冠军', avatar: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const env = loadEnv({
      NODE_ENV: 'test',
      DB_PATH: ':memory:',
      ASSETS_DIR: tempDir,
      DISCORD_CLIENT_ID: '300000000000000001',
      DISCORD_CLIENT_SECRET: 'test-oauth-secret',
      DISCORD_GUILD_ID: '200000000000000001',
      ADMIN_DISCORD_USER_IDS: '100000000000000001',
      FRONTEND_URL: 'http://localhost:5173',
    });
    container = createContainer({ env, fetchImpl: mockFetch });
    const app = createHttpApp(container);

    const startRes = await app.request('/api/auth/discord');
    expect(startRes.status).toBe(302);
    const location = startRes.headers.get('location')!;
    const stateParam = new URL(location).searchParams.get('state')!;
    const stateCookie = extractCookieValue(startRes.headers.getSetCookie(), 'pokemon_oauth_state');
    expect(stateCookie).toBe(stateParam);

    // CSRF mismatch rejected
    const badStateRes = await app.request(
      '/api/auth/discord/callback?code=abc&state=wrong-state',
      { headers: { Cookie: `pokemon_oauth_state=${stateCookie}` } },
    );
    expect(badStateRes.status).toBe(400);

    // Valid callback sets HttpOnly session cookie and redirects back to frontend
    const callbackRes = await app.request(
      `/api/auth/discord/callback?code=valid-code&state=${stateParam}`,
      { headers: { Cookie: `pokemon_oauth_state=${stateCookie}` } },
    );
    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.get('location')).toBe('http://localhost:5173');

    const sessionToken = extractCookieValue(
      callbackRes.headers.getSetCookie(),
      AUTH_SESSION_COOKIE,
    );
    expect(sessionToken).toBeTruthy();

    const meRes = await app.request('/api/auth/me', {
      headers: { Cookie: `${AUTH_SESSION_COOKIE}=${sessionToken}` },
    });
    expect(meRes.status).toBe(200);
    const me = AuthMeResponseSchema.parse(await meRes.json());
    expect(me.oauthConfigured).toBe(true);
    expect(me.user?.displayName).toBe('群内冠军');
    expect(me.user?.isGuildMember).toBe(true);
    expect(me.user?.isAdmin).toBe(true);

    const logoutRes = await app.request('/api/auth/logout', {
      method: 'POST',
      headers: { Cookie: `${AUTH_SESSION_COOKIE}=${sessionToken}` },
    });
    expect(logoutRes.status).toBe(200);

    const afterLogout = AuthMeResponseSchema.parse(
      await (
        await app.request('/api/auth/me', {
          headers: { Cookie: `${AUTH_SESSION_COOKIE}=${sessionToken}` },
        })
      ).json(),
    );
    expect(afterLogout.user).toBeNull();
  });

  it('serves guild vs all leaderboards and spoiler-safe /api/me/stats', async () => {
    const fixedNow = new Date('2026-12-11T04:00:00.000Z');
    const env = loadEnv({
      NODE_ENV: 'test',
      DB_PATH: ':memory:',
      ASSETS_DIR: tempDir,
    });
    container = createContainer({
      env,
      clock: { now: () => fixedNow },
    });
    const app = createHttpApp(container);

    await container.repositories.catalog.upsertBase(SAMPLE_PIKACHU);
    await container.adapters.assets.put('base/pikachu.png', await createSamplePng(), 'image/png');

    await container.repositories.users.upsert(
      DiscordUser.fromOAuthProfile(
        {
          discordId: 'guild-user-1',
          username: 'guild_player',
          globalName: 'GuildPlayer',
          guildNick: '群内大佬',
          avatarUrl: null,
          guildAvatarUrl: null,
          isGuildMember: true,
        },
        fixedNow,
      ),
    );
    await container.repositories.users.upsert(
      DiscordUser.fromOAuthProfile(
        {
          discordId: 'global-user-2',
          username: 'global_player',
          globalName: '全服路人',
          guildNick: null,
          avatarUrl: null,
          guildAvatarUrl: null,
          isGuildMember: false,
        },
        fixedNow,
      ),
    );

    const guildSess = await container.useCases.identity.completeDiscordAuth.issueSessionForUser('guild-user-1');
    const globalSess = await container.useCases.identity.completeDiscordAuth.issueSessionForUser('global-user-2');

    // Global user wins at Lv1 (1000pts)
    const globalDaily = await app.request('/api/sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${AUTH_SESSION_COOKIE}=${globalSess.sessionToken}`,
      },
      body: JSON.stringify({ mode: 'daily', difficulty: 'normal' }),
    });
    const globalSessionId = ((await globalDaily.json()) as { id: string }).id;
    await app.request(`/api/sessions/${globalSessionId}/guess`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${AUTH_SESSION_COOKIE}=${globalSess.sessionToken}`,
      },
      body: JSON.stringify({ pokemonSlug: 'pikachu' }),
    });

    // Guild user wins at Lv2 (800pts)
    const guildDaily = await app.request('/api/sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${AUTH_SESSION_COOKIE}=${guildSess.sessionToken}`,
      },
      body: JSON.stringify({ mode: 'daily', difficulty: 'normal' }),
    });
    const guildSessionId = ((await guildDaily.json()) as { id: string }).id;
    await app.request(`/api/sessions/${guildSessionId}/hint`, {
      method: 'POST',
      headers: { Cookie: `${AUTH_SESSION_COOKIE}=${guildSess.sessionToken}` },
    });
    await app.request(`/api/sessions/${guildSessionId}/guess`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${AUTH_SESSION_COOKIE}=${guildSess.sessionToken}`,
      },
      body: JSON.stringify({ pokemonSlug: 'pikachu' }),
    });

    // In-progress endless session must NOT leak answer in /api/me/stats
    await app.request('/api/sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${AUTH_SESSION_COOKIE}=${guildSess.sessionToken}`,
      },
      body: JSON.stringify({ mode: 'endless', difficulty: 'normal' }),
    });

    const guildLb = DailyLeaderboardResponseSchema.parse(
      await (await app.request('/api/leaderboard/daily?date=2026-12-11&scope=guild')).json(),
    );
    expect(guildLb.entries).toHaveLength(1);
    expect(guildLb.entries[0]?.displayName).toBe('群内大佬');
    expect(guildLb.entries[0]?.score).toBe(800);

    const allLb = DailyLeaderboardResponseSchema.parse(
      await (await app.request('/api/leaderboard/daily?date=2026-12-11&scope=all')).json(),
    );
    expect(allLb.entries).toHaveLength(2);
    expect(allLb.entries[0]?.displayName).toBe('全服路人');
    expect(allLb.entries[0]?.score).toBe(1000);

    const endlessLb = EndlessLeaderboardResponseSchema.parse(
      await (await app.request('/api/leaderboard/endless?scope=all')).json(),
    );
    expect(endlessLb.entries.length).toBeGreaterThanOrEqual(2);

    expect((await app.request('/api/me/stats')).status).toBe(401);

    const statsRes = await app.request('/api/me/stats', {
      headers: { Cookie: `${AUTH_SESSION_COOKIE}=${guildSess.sessionToken}` },
    });
    expect(statsRes.status).toBe(200);
    const stats = MeStatsResponseSchema.parse(await statsRes.json());
    expect(stats.stats.dailyWon).toBe(1);
    expect(stats.stats.totalScore).toBe(800);

    const playingEntry = stats.recentSessions.find((s) => s.status === 'playing');
    const wonEntry = stats.recentSessions.find((s) => s.status === 'won');
    expect(playingEntry?.pokemonSlug).toBeUndefined();
    expect(playingEntry?.pokemonNameZh).toBeUndefined();
    expect(wonEntry?.pokemonSlug).toBe('pikachu');
    expect(wonEntry?.pokemonNameZh).toBe('皮卡丘');
  });
});
