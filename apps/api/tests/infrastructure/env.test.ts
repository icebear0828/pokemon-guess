import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadEnv, resolveRepoRoot } from '../../src/infrastructure/config/env.js';

describe('infrastructure env config', () => {
  it('applies clean public-safe defaults with no hardcoded Discord IDs when omitted', () => {
    const repoRoot = resolveRepoRoot();
    const config = loadEnv({});

    expect(config.port).toBe(3001);
    expect(config.nodeEnv).toBe('development');
    expect(config.frontendUrl).toBe('http://localhost:5173');
    expect(config.dbPath).toBe(path.resolve(repoRoot, 'data/pokemon.db'));
    expect(config.assetsDir).toBe(path.resolve(repoRoot, 'data/assets'));
    expect(config.assetProvider).toBe('local');
    expect(config.discordClientId).toBeUndefined();
    expect(config.discordGuildId).toBeUndefined();
    expect(config.discordClientSecret).toBeUndefined();
    expect(config.discordRedirectUri).toBe('http://localhost:3001/api/auth/discord/callback');
    expect(config.discordOAuthConfigured).toBe(false);
    expect(config.adminDiscordUserIds).toEqual([]);
    expect(config.adminApiKey).toBe('dev-pokemon-admin-key');
    expect(config.sessionSecret.length).toBeGreaterThanOrEqual(16);
    expect(config.dailySecret.length).toBeGreaterThanOrEqual(16);
  });

  it('requires BOTH DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET to enable Discord OAuth', () => {
    expect(loadEnv({ DISCORD_CLIENT_SECRET: 'only-secret' }).discordOAuthConfigured).toBe(false);
    expect(loadEnv({ DISCORD_CLIENT_ID: '100000000000000001' }).discordOAuthConfigured).toBe(false);

    const configured = loadEnv({
      DISCORD_CLIENT_ID: '100000000000000001',
      DISCORD_CLIENT_SECRET: 'test-secret-value',
      DISCORD_GUILD_ID: '200000000000000001',
    });
    expect(configured.discordClientId).toBe('100000000000000001');
    expect(configured.discordClientSecret).toBe('test-secret-value');
    expect(configured.discordGuildId).toBe('200000000000000001');
    expect(configured.discordOAuthConfigured).toBe(true);
  });

  it('preserves :memory: and absolute paths while parsing production values', () => {
    const config = loadEnv({
      PORT: '4100',
      NODE_ENV: 'production',
      DB_PATH: ':memory:',
      ASSETS_DIR: '/tmp/pokemon-assets-test',
      ASSET_PROVIDER: 'http',
      ASSET_HTTP_BASE_URL: 'https://cdn.example.com/pokemon',
      ADMIN_DISCORD_USER_IDS: '111, 222, ,333',
      ADMIN_API_KEY: '',
      SESSION_SECRET: 'prod-session-secret-123456',
      DAILY_SECRET: 'prod-daily-secret-123456',
    });

    expect(config.port).toBe(4100);
    expect(config.nodeEnv).toBe('production');
    expect(config.dbPath).toBe(':memory:');
    expect(config.assetsDir).toBe('/tmp/pokemon-assets-test');
    expect(config.assetProvider).toBe('http');
    expect(config.assetHttpBaseUrl).toBe('https://cdn.example.com/pokemon');
    expect(config.adminDiscordUserIds).toEqual(['111', '222', '333']);
    expect(config.adminApiKey).toBeUndefined();
  });

  it('rejects invalid port and invalid asset provider', () => {
    expect(() => loadEnv({ PORT: 'not-a-port' })).toThrow();
    expect(() => loadEnv({ ASSET_PROVIDER: 'ftp' })).toThrow();
  });
});
