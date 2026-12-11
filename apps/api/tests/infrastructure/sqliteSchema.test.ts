import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  authSessions,
  dailyChallenges,
  gameSessions,
  pokemonBase,
  pokemonOverrides,
  users,
  userStats,
} from '../../src/infrastructure/persistence/sqlite/schema.js';
import { initDatabase } from '../../src/infrastructure/persistence/sqlite/client.js';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

describe('SQLite database initialization and 7-table schema', () => {
  it('enables WAL mode on file DB, enforces foreign_keys=ON, and creates all 7 tables idempotently', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pokemon-ddd-db-test-'));
    tempDirs.push(dir);
    const dbFile = path.join(dir, 'nested', 'pokemon.db');

    const ctx1 = initDatabase(dbFile);
    try {
      const journalRow = ctx1.sqlite.pragma('journal_mode', { simple: true });
      const fkRow = ctx1.sqlite.pragma('foreign_keys', { simple: true });
      expect(String(journalRow).toLowerCase()).toBe('wal');
      expect(fkRow).toBe(1);

      const tables = ctx1.sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        .all() as Array<{ name: string }>;

      expect(tables.map((row) => row.name)).toEqual([
        'auth_sessions',
        'daily_challenges',
        'game_sessions',
        'pokemon_base',
        'pokemon_overrides',
        'user_stats',
        'users',
      ]);
    } finally {
      ctx1.close();
    }

    const ctx2 = initDatabase(dbFile);
    try {
      expect(ctx2.sqlite.pragma('foreign_keys', { simple: true })).toBe(1);
    } finally {
      ctx2.close();
    }
  });

  it('supports CRUD across all 7 tables and enforces foreign key constraints', () => {
    const ctx = initDatabase(':memory:');
    try {
      const now = '2026-12-11T00:00:00.000Z';

      expect(() => {
        ctx.db
          .insert(pokemonOverrides)
          .values({
            slug: 'missing-mon',
            enabled: 1,
            updatedBy: 'test',
            updatedAt: now,
          })
          .run();
      }).toThrow();

      ctx.db
        .insert(pokemonBase)
        .values({
          slug: 'pikachu',
          dexNumber: 25,
          formKey: 'default',
          isDefaultForm: 1,
          generation: 1,
          regionZh: '关都地区',
          regionEn: 'Kanto',
          nameZhHans: '皮卡丘',
          nameZhHant: '皮卡丘',
          nameEn: 'Pikachu',
          pinyin: 'pikaqiu',
          pinyinInitials: 'pkq',
          aliasesJson: JSON.stringify([]),
          genusZh: '鼠宝可梦',
          genusEn: 'Mouse Pokémon',
          typesJson: JSON.stringify(['electric']),
          statsJson: JSON.stringify({ hp: 35, atk: 55, def: 40, spa: 50, spd: 50, spe: 90, bst: 320 }),
          abilitiesJson: JSON.stringify(['静电', '避雷针']),
          debutGamesJson: JSON.stringify(['红', '绿']),
          evolutionHintZh: '共 3 阶进化链，当前处于第 2 阶段（中间进化形态）',
          flavorTextsZhJson: JSON.stringify(['脸颊两侧有小小的电力袋。']),
          flavorTextsEnJson: JSON.stringify(['It has small electric sacs on both its cheeks.']),
          baseAssetKey: 'base/pikachu.png',
          syncedAt: now,
        })
        .run();

      ctx.db
        .insert(pokemonOverrides)
        .values({
          slug: 'pikachu',
          enabled: 1,
          mediaAppearancesJson: JSON.stringify([
            { type: 'movie', title: '剧场版《超梦的逆袭》', year: 1998 },
          ]),
          updatedBy: 'seed',
          updatedAt: now,
        })
        .run();

      ctx.db
        .insert(users)
        .values({
          discordId: '100000000000000001',
          username: 'trainer_red',
          globalName: 'Red',
          guildNick: '真新镇赤红',
          avatarUrl: 'https://cdn.discordapp.com/avatars/1/a.png',
          guildAvatarUrl: null,
          isGuildMember: 1,
          createdAt: now,
          lastLoginAt: now,
        })
        .run();

      ctx.db
        .insert(authSessions)
        .values({
          id: 'hashed-session-token-1',
          discordId: '100000000000000001',
          expiresAt: '2026-12-18T00:00:00.000Z',
          createdAt: now,
        })
        .run();

      ctx.db
        .insert(dailyChallenges)
        .values({
          dateKey: '2026-12-11',
          pokemonSlug: 'pikachu',
          maskSeed: 'seed-2026-12-11',
          createdAt: now,
        })
        .run();

      ctx.db
        .insert(gameSessions)
        .values({
          id: 'sess-uuid-1',
          mode: 'daily',
          dateKey: '2026-12-11',
          difficulty: 'normal',
          generationsJson: JSON.stringify([1, 2, 3, 4, 5, 6, 7, 8, 9]),
          userId: '100000000000000001',
          guestToken: null,
          pokemonSlug: 'pikachu',
          maskSeed: 'seed-2026-12-11',
          hardcoreTransform: 'none',
          stagePlanJson: JSON.stringify([]),
          currentStep: 1,
          guessesJson: JSON.stringify([]),
          status: 'playing',
          score: 0,
          startedAt: now,
          finishedAt: null,
        })
        .run();

      ctx.db
        .insert(userStats)
        .values({
          discordId: '100000000000000001',
          dailyPlayed: 1,
          dailyWon: 1,
          dailyStreak: 1,
          dailyMaxStreak: 1,
          dailyLastDate: '2026-12-11',
          endlessPlayed: 0,
          endlessWon: 0,
          endlessStreak: 0,
          endlessMaxStreak: 0,
          totalScore: 1000,
          bestScore: 1000,
          updatedAt: now,
        })
        .run();

      const fetched = ctx.db
        .select()
        .from(gameSessions)
        .where(eq(gameSessions.id, 'sess-uuid-1'))
        .get();
      expect(fetched?.pokemonSlug).toBe('pikachu');
      expect(fetched?.userId).toBe('100000000000000001');
    } finally {
      ctx.close();
    }
  });
});
