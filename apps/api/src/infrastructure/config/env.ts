import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const DEFAULT_DEV_ADMIN_API_KEY = 'dev-pokemon-admin-key';
const DEFAULT_SESSION_SECRET = 'pokemon-guess-dev-session-secret-change-in-prod';
const DEFAULT_DAILY_SECRET = 'pokemon-guess-dev-daily-secret-change-in-prod';

let cachedRepoRoot: string | null = null;
let dotenvLoaded = false;

/**
 * Resolves the monorepo root by walking upward from this module until
 * `pnpm-workspace.yaml` is found, ensuring relative default paths like
 * `./data/pokemon.db` resolve identically whether launched from repo root
 * or from `apps/api`.
 */
export function resolveRepoRoot(): string {
  if (cachedRepoRoot !== null) {
    return cachedRepoRoot;
  }

  let currentDir = path.dirname(fileURLToPath(import.meta.url));
  for (let depth = 0; depth < 8; depth += 1) {
    if (fs.existsSync(path.join(currentDir, 'pnpm-workspace.yaml'))) {
      cachedRepoRoot = currentDir;
      return currentDir;
    }
    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) {
      break;
    }
    currentDir = parentDir;
  }

  cachedRepoRoot = process.cwd();
  return cachedRepoRoot;
}

function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

const RawEnvSchema = z.object({
  PORT: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(65535).default(3001),
  ),
  NODE_ENV: z.preprocess(
    emptyToUndefined,
    z.enum(['development', 'test', 'production']).default('development'),
  ),
  FRONTEND_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default('http://localhost:5173'),
  ),
  DB_PATH: z.preprocess(emptyToUndefined, z.string().min(1).default('./data/pokemon.db')),
  ASSETS_DIR: z.preprocess(emptyToUndefined, z.string().min(1).default('./data/assets')),
  ASSET_PROVIDER: z.preprocess(
    emptyToUndefined,
    z.enum(['local', 's3', 'http']).default('local'),
  ),
  ASSET_S3_BUCKET: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  ASSET_S3_REGION: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  ASSET_S3_ENDPOINT: z.preprocess(emptyToUndefined, z.string().url().optional()),
  ASSET_HTTP_BASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  MEDIA_SEED_PATH: z.preprocess(
    emptyToUndefined,
    z.string().min(1).default('./data/seeds/media-appearances.json'),
  ),
  DISCORD_CLIENT_ID: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  DISCORD_CLIENT_SECRET: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  DISCORD_GUILD_ID: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  DISCORD_REDIRECT_URI: z.preprocess(
    emptyToUndefined,
    z.string().url().default('http://localhost:3001/api/auth/discord/callback'),
  ),
  ADMIN_DISCORD_USER_IDS: z.preprocess(emptyToUndefined, z.string().default('')),
  ADMIN_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  SESSION_SECRET: z.preprocess(
    emptyToUndefined,
    z.string().min(8).default(DEFAULT_SESSION_SECRET),
  ),
  DAILY_SECRET: z.preprocess(
    emptyToUndefined,
    z.string().min(8).default(DEFAULT_DAILY_SECRET),
  ),
});

export type AssetProviderKind = 'local' | 's3' | 'http';
export type NodeEnvironment = 'development' | 'test' | 'production';

export interface EnvConfig {
  readonly port: number;
  readonly nodeEnv: NodeEnvironment;
  readonly frontendUrl: string;
  readonly dbPath: string;
  readonly assetsDir: string;
  readonly assetProvider: AssetProviderKind;
  readonly assetS3Bucket?: string;
  readonly assetS3Region?: string;
  readonly assetS3Endpoint?: string;
  readonly assetHttpBaseUrl?: string;
  readonly mediaSeedPath: string;
  readonly discordClientId?: string;
  readonly discordClientSecret?: string;
  readonly discordGuildId?: string;
  readonly discordRedirectUri: string;
  readonly discordOAuthConfigured: boolean;
  readonly adminDiscordUserIds: readonly string[];
  readonly adminApiKey?: string;
  readonly sessionSecret: string;
  readonly dailySecret: string;
}

function resolveDataPath(rawPath: string, repoRoot: string): string {
  if (rawPath === ':memory:' || path.isAbsolute(rawPath)) {
    return rawPath;
  }
  return path.resolve(repoRoot, rawPath);
}

function parseCommaSeparatedIds(raw: string): readonly string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (trimmed.length > 0 && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

function loadDotenvOnce(): void {
  if (dotenvLoaded) {
    return;
  }
  dotenvLoaded = true;
  const repoRoot = resolveRepoRoot();
  const rootEnvFile = path.join(repoRoot, '.env');
  if (fs.existsSync(rootEnvFile)) {
    dotenv.config({ path: rootEnvFile, quiet: true });
  }
  const cwdEnvFile = path.join(process.cwd(), '.env');
  if (cwdEnvFile !== rootEnvFile && fs.existsSync(cwdEnvFile)) {
    dotenv.config({ path: cwdEnvFile, quiet: true });
  }
}

export function loadEnv(rawEnv?: Readonly<Record<string, string | undefined>>): EnvConfig {
  let sourceEnv: Readonly<Record<string, string | undefined>>;
  if (rawEnv !== undefined) {
    sourceEnv = rawEnv;
  } else {
    loadDotenvOnce();
    sourceEnv = process.env;
  }

  const parsed = RawEnvSchema.parse(sourceEnv);
  const repoRoot = resolveRepoRoot();
  const adminApiKey =
    parsed.ADMIN_API_KEY ??
    (parsed.NODE_ENV === 'production' ? undefined : DEFAULT_DEV_ADMIN_API_KEY);

  return {
    port: parsed.PORT,
    nodeEnv: parsed.NODE_ENV,
    frontendUrl: parsed.FRONTEND_URL,
    dbPath: resolveDataPath(parsed.DB_PATH, repoRoot),
    assetsDir: resolveDataPath(parsed.ASSETS_DIR, repoRoot),
    assetProvider: parsed.ASSET_PROVIDER,
    assetS3Bucket: parsed.ASSET_S3_BUCKET,
    assetS3Region: parsed.ASSET_S3_REGION,
    assetS3Endpoint: parsed.ASSET_S3_ENDPOINT,
    assetHttpBaseUrl: parsed.ASSET_HTTP_BASE_URL,
    mediaSeedPath: resolveDataPath(parsed.MEDIA_SEED_PATH, repoRoot),
    discordClientId: parsed.DISCORD_CLIENT_ID,
    discordClientSecret: parsed.DISCORD_CLIENT_SECRET,
    discordGuildId: parsed.DISCORD_GUILD_ID,
    discordRedirectUri: parsed.DISCORD_REDIRECT_URI,
    discordOAuthConfigured: Boolean(parsed.DISCORD_CLIENT_ID && parsed.DISCORD_CLIENT_SECRET),
    adminDiscordUserIds: parseCommaSeparatedIds(parsed.ADMIN_DISCORD_USER_IDS),
    adminApiKey,
    sessionSecret: parsed.SESSION_SECRET,
    dailySecret: parsed.DAILY_SECRET,
  };
}
