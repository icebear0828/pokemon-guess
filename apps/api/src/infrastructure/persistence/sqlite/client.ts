import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { schema } from './schema.js';

export type AppDatabase = BetterSQLite3Database<typeof schema>;

export interface DatabaseContext {
  readonly sqlite: Database.Database;
  readonly db: AppDatabase;
  close: () => void;
}

const INIT_DDL_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS pokemon_base (
    slug TEXT PRIMARY KEY,
    dex_number INTEGER NOT NULL,
    form_key TEXT NOT NULL DEFAULT 'default',
    is_default_form INTEGER NOT NULL DEFAULT 1,
    generation INTEGER NOT NULL,
    region_zh TEXT NOT NULL,
    region_en TEXT NOT NULL,
    name_zh_hans TEXT NOT NULL,
    name_zh_hant TEXT NOT NULL,
    name_en TEXT NOT NULL,
    pinyin TEXT NOT NULL,
    pinyin_initials TEXT NOT NULL,
    aliases_json TEXT NOT NULL DEFAULT '[]',
    genus_zh TEXT NOT NULL DEFAULT '',
    genus_en TEXT NOT NULL DEFAULT '',
    types_json TEXT NOT NULL,
    stats_json TEXT NOT NULL,
    abilities_json TEXT NOT NULL DEFAULT '[]',
    debut_games_json TEXT NOT NULL DEFAULT '[]',
    evolution_hint_zh TEXT NOT NULL DEFAULT '',
    flavor_texts_zh_json TEXT NOT NULL DEFAULT '[]',
    flavor_texts_en_json TEXT NOT NULL DEFAULT '[]',
    base_asset_key TEXT NOT NULL,
    synced_at TEXT NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_pokemon_base_dex_number ON pokemon_base (dex_number);`,
  `CREATE INDEX IF NOT EXISTS idx_pokemon_base_generation ON pokemon_base (generation);`,
  `CREATE INDEX IF NOT EXISTS idx_pokemon_base_default_form ON pokemon_base (is_default_form, dex_number);`,

  `CREATE TABLE IF NOT EXISTS pokemon_overrides (
    slug TEXT PRIMARY KEY REFERENCES pokemon_base(slug) ON DELETE CASCADE,
    enabled INTEGER NOT NULL DEFAULT 1,
    custom_names_json TEXT,
    custom_aliases_json TEXT,
    custom_lore_zh TEXT,
    media_appearances_json TEXT,
    custom_extra_hints_json TEXT,
    custom_asset_key TEXT,
    reveal_regions_json TEXT,
    updated_by TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS users (
    discord_id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    global_name TEXT,
    guild_nick TEXT,
    avatar_url TEXT,
    guild_avatar_url TEXT,
    is_guild_member INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    last_login_at TEXT NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS auth_sessions (
    id TEXT PRIMARY KEY,
    discord_id TEXT NOT NULL REFERENCES users(discord_id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_auth_sessions_discord_id ON auth_sessions (discord_id);`,
  `CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at ON auth_sessions (expires_at);`,

  `CREATE TABLE IF NOT EXISTS daily_challenges (
    date_key TEXT PRIMARY KEY,
    pokemon_slug TEXT NOT NULL REFERENCES pokemon_base(slug) ON DELETE RESTRICT,
    mask_seed TEXT NOT NULL,
    created_at TEXT NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_daily_challenges_pokemon_slug ON daily_challenges (pokemon_slug);`,

  `CREATE TABLE IF NOT EXISTS game_sessions (
    id TEXT PRIMARY KEY,
    mode TEXT NOT NULL,
    date_key TEXT,
    difficulty TEXT NOT NULL,
    generations_json TEXT NOT NULL,
    user_id TEXT REFERENCES users(discord_id) ON DELETE SET NULL,
    guest_token TEXT,
    pokemon_slug TEXT NOT NULL REFERENCES pokemon_base(slug) ON DELETE RESTRICT,
    mask_seed TEXT NOT NULL,
    hardcore_transform TEXT NOT NULL DEFAULT 'none',
    stage_plan_json TEXT NOT NULL,
    current_step INTEGER NOT NULL DEFAULT 1,
    guesses_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'playing',
    score INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    finished_at TEXT
  );`,
  `CREATE INDEX IF NOT EXISTS idx_game_sessions_user_mode_date ON game_sessions (user_id, mode, date_key);`,
  `CREATE INDEX IF NOT EXISTS idx_game_sessions_guest_mode_date ON game_sessions (guest_token, mode, date_key);`,
  `CREATE INDEX IF NOT EXISTS idx_game_sessions_daily_leaderboard ON game_sessions (mode, date_key, status, score);`,
  `CREATE INDEX IF NOT EXISTS idx_game_sessions_started_at ON game_sessions (started_at);`,

  `CREATE TABLE IF NOT EXISTS user_stats (
    discord_id TEXT PRIMARY KEY REFERENCES users(discord_id) ON DELETE CASCADE,
    daily_played INTEGER NOT NULL DEFAULT 0,
    daily_won INTEGER NOT NULL DEFAULT 0,
    daily_streak INTEGER NOT NULL DEFAULT 0,
    daily_max_streak INTEGER NOT NULL DEFAULT 0,
    daily_last_date TEXT,
    endless_played INTEGER NOT NULL DEFAULT 0,
    endless_won INTEGER NOT NULL DEFAULT 0,
    endless_streak INTEGER NOT NULL DEFAULT 0,
    endless_max_streak INTEGER NOT NULL DEFAULT 0,
    total_score INTEGER NOT NULL DEFAULT 0,
    best_score INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_user_stats_endless_leaderboard ON user_stats (endless_max_streak, total_score);`,
];

export function initDatabase(dbPath: string): DatabaseContext {
  if (dbPath !== ':memory:') {
    const parentDir = path.dirname(dbPath);
    fs.mkdirSync(parentDir, { recursive: true });
  }

  const sqlite = new Database(dbPath);

  if (dbPath !== ':memory:') {
    sqlite.pragma('journal_mode = WAL');
  }
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');

  sqlite.exec(INIT_DDL_STATEMENTS.join('\n'));

  const db = drizzle(sqlite, { schema });

  return {
    sqlite,
    db,
    close: () => {
      sqlite.close();
    },
  };
}
