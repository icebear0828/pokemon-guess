import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const pokemonBase = sqliteTable(
  'pokemon_base',
  {
    slug: text('slug').primaryKey(),
    dexNumber: integer('dex_number').notNull(),
    formKey: text('form_key').notNull().default('default'),
    isDefaultForm: integer('is_default_form').notNull().default(1),
    generation: integer('generation').notNull(),
    regionZh: text('region_zh').notNull(),
    regionEn: text('region_en').notNull(),
    nameZhHans: text('name_zh_hans').notNull(),
    nameZhHant: text('name_zh_hant').notNull(),
    nameEn: text('name_en').notNull(),
    pinyin: text('pinyin').notNull(),
    pinyinInitials: text('pinyin_initials').notNull(),
    aliasesJson: text('aliases_json').notNull().default('[]'),
    genusZh: text('genus_zh').notNull().default(''),
    genusEn: text('genus_en').notNull().default(''),
    typesJson: text('types_json').notNull(),
    statsJson: text('stats_json').notNull(),
    abilitiesJson: text('abilities_json').notNull().default('[]'),
    debutGamesJson: text('debut_games_json').notNull().default('[]'),
    evolutionHintZh: text('evolution_hint_zh').notNull().default(''),
    flavorTextsZhJson: text('flavor_texts_zh_json').notNull().default('[]'),
    flavorTextsEnJson: text('flavor_texts_en_json').notNull().default('[]'),
    baseAssetKey: text('base_asset_key').notNull(),
    syncedAt: text('synced_at').notNull(),
  },
  (table) => [
    index('idx_pokemon_base_dex_number').on(table.dexNumber),
    index('idx_pokemon_base_generation').on(table.generation),
    index('idx_pokemon_base_default_form').on(table.isDefaultForm, table.dexNumber),
  ],
);

export const pokemonOverrides = sqliteTable('pokemon_overrides', {
  slug: text('slug')
    .primaryKey()
    .references(() => pokemonBase.slug, { onDelete: 'cascade' }),
  enabled: integer('enabled').notNull().default(1),
  customNamesJson: text('custom_names_json'),
  customAliasesJson: text('custom_aliases_json'),
  customLoreZh: text('custom_lore_zh'),
  mediaAppearancesJson: text('media_appearances_json'),
  customExtraHintsJson: text('custom_extra_hints_json'),
  customAssetKey: text('custom_asset_key'),
  revealRegionsJson: text('reveal_regions_json'),
  updatedBy: text('updated_by').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const users = sqliteTable('users', {
  discordId: text('discord_id').primaryKey(),
  username: text('username').notNull(),
  globalName: text('global_name'),
  guildNick: text('guild_nick'),
  avatarUrl: text('avatar_url'),
  guildAvatarUrl: text('guild_avatar_url'),
  isGuildMember: integer('is_guild_member').notNull().default(0),
  createdAt: text('created_at').notNull(),
  lastLoginAt: text('last_login_at').notNull(),
});

export const authSessions = sqliteTable(
  'auth_sessions',
  {
    id: text('id').primaryKey(),
    discordId: text('discord_id')
      .notNull()
      .references(() => users.discordId, { onDelete: 'cascade' }),
    expiresAt: text('expires_at').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('idx_auth_sessions_discord_id').on(table.discordId),
    index('idx_auth_sessions_expires_at').on(table.expiresAt),
  ],
);

export const dailyChallenges = sqliteTable(
  'daily_challenges',
  {
    dateKey: text('date_key').primaryKey(),
    pokemonSlug: text('pokemon_slug')
      .notNull()
      .references(() => pokemonBase.slug, { onDelete: 'restrict' }),
    maskSeed: text('mask_seed').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_daily_challenges_pokemon_slug').on(table.pokemonSlug)],
);

export const gameSessions = sqliteTable(
  'game_sessions',
  {
    id: text('id').primaryKey(),
    mode: text('mode').notNull(),
    dateKey: text('date_key'),
    difficulty: text('difficulty').notNull(),
    generationsJson: text('generations_json').notNull(),
    userId: text('user_id').references(() => users.discordId, { onDelete: 'set null' }),
    guestToken: text('guest_token'),
    pokemonSlug: text('pokemon_slug')
      .notNull()
      .references(() => pokemonBase.slug, { onDelete: 'restrict' }),
    maskSeed: text('mask_seed').notNull(),
    hardcoreTransform: text('hardcore_transform').notNull().default('none'),
    stagePlanJson: text('stage_plan_json').notNull(),
    currentStep: integer('current_step').notNull().default(1),
    guessesJson: text('guesses_json').notNull().default('[]'),
    status: text('status').notNull().default('playing'),
    score: integer('score').notNull().default(0),
    startedAt: text('started_at').notNull(),
    finishedAt: text('finished_at'),
  },
  (table) => [
    index('idx_game_sessions_user_mode_date').on(table.userId, table.mode, table.dateKey),
    index('idx_game_sessions_guest_mode_date').on(table.guestToken, table.mode, table.dateKey),
    index('idx_game_sessions_daily_leaderboard').on(
      table.mode,
      table.dateKey,
      table.status,
      table.score,
    ),
    index('idx_game_sessions_started_at').on(table.startedAt),
  ],
);

export const userStats = sqliteTable(
  'user_stats',
  {
    discordId: text('discord_id')
      .primaryKey()
      .references(() => users.discordId, { onDelete: 'cascade' }),
    dailyPlayed: integer('daily_played').notNull().default(0),
    dailyWon: integer('daily_won').notNull().default(0),
    dailyStreak: integer('daily_streak').notNull().default(0),
    dailyMaxStreak: integer('daily_max_streak').notNull().default(0),
    dailyLastDate: text('daily_last_date'),
    endlessPlayed: integer('endless_played').notNull().default(0),
    endlessWon: integer('endless_won').notNull().default(0),
    endlessStreak: integer('endless_streak').notNull().default(0),
    endlessMaxStreak: integer('endless_max_streak').notNull().default(0),
    totalScore: integer('total_score').notNull().default(0),
    bestScore: integer('best_score').notNull().default(0),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('idx_user_stats_endless_leaderboard').on(table.endlessMaxStreak, table.totalScore),
  ],
);

export const schema = {
  pokemonBase,
  pokemonOverrides,
  users,
  authSessions,
  dailyChallenges,
  gameSessions,
  userStats,
} as const;

export type PokemonBaseRow = typeof pokemonBase.$inferSelect;
export type NewPokemonBaseRow = typeof pokemonBase.$inferInsert;
export type PokemonOverrideRow = typeof pokemonOverrides.$inferSelect;
export type NewPokemonOverrideRow = typeof pokemonOverrides.$inferInsert;
export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
export type AuthSessionRow = typeof authSessions.$inferSelect;
export type NewAuthSessionRow = typeof authSessions.$inferInsert;
export type DailyChallengeRow = typeof dailyChallenges.$inferSelect;
export type NewDailyChallengeRow = typeof dailyChallenges.$inferInsert;
export type GameSessionRow = typeof gameSessions.$inferSelect;
export type NewGameSessionRow = typeof gameSessions.$inferInsert;
export type UserStatsRow = typeof userStats.$inferSelect;
export type NewUserStatsRow = typeof userStats.$inferInsert;
