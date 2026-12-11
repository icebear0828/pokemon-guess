import { describe, expect, it } from 'vitest';
import {
  ALL_GENERATIONS,
  AdminBatchOverridesRequestSchema,
  AdminOverridePatchRequestSchema,
  AuthMeResponseSchema,
  BaseStatsSchema,
  CreateSessionRequestSchema,
  DailyLeaderboardResponseSchema,
  EndlessLeaderboardResponseSchema,
  GENERATION_REGIONS,
  GameSessionResponseSchema,
  ImportPackManifestSchema,
  POKEMON_TYPE_LABELS_ZH,
  PokemonSearchItemSchema,
  RevealRegionsSchema,
  STAT_LABELS_ZH,
  SubmitGuessRequestSchema,
  getStagePlan,
} from '../src/index.js';

describe('shared Zod schemas and domain lookup tables', () => {
  it('validates CreateSessionRequestSchema and defaults difficulty to normal', () => {
    const parsed = CreateSessionRequestSchema.parse({ mode: 'daily' });
    expect(parsed.difficulty).toBe('normal');
    expect(parsed.generations).toBeUndefined();

    const endless = CreateSessionRequestSchema.parse({
      mode: 'endless',
      difficulty: 'hard',
      generations: [1, 3, 9],
    });
    expect(endless.generations).toEqual([1, 3, 9]);

    expect(() =>
      CreateSessionRequestSchema.parse({ mode: 'endless', generations: [] }),
    ).toThrow();
    expect(() =>
      CreateSessionRequestSchema.parse({ mode: 'endless', generations: [10] }),
    ).toThrow();
  });

  it('validates SubmitGuessRequestSchema slug format', () => {
    expect(SubmitGuessRequestSchema.parse({ pokemonSlug: 'pikachu' }).pokemonSlug).toBe('pikachu');
    expect(SubmitGuessRequestSchema.parse({ pokemonSlug: 'vulpix-alola' }).pokemonSlug).toBe(
      'vulpix-alola',
    );
    expect(() => SubmitGuessRequestSchema.parse({ pokemonSlug: 'Pikachu' })).toThrow();
    expect(() => SubmitGuessRequestSchema.parse({ pokemonSlug: '' })).toThrow();
  });

  it('validates BaseStatsSchema and RevealRegionsSchema bounds', () => {
    expect(
      BaseStatsSchema.parse({
        hp: 35,
        atk: 55,
        def: 40,
        spa: 50,
        spd: 50,
        spe: 90,
        bst: 320,
      }).bst,
    ).toBe(320);

    expect(() =>
      BaseStatsSchema.parse({ hp: 0, atk: 55, def: 40, spa: 50, spd: 50, spe: 90, bst: 285 }),
    ).toThrow();

    const regions = RevealRegionsSchema.parse({
      stage3: [{ cx: 0.5, cy: 0.5, r: 0.25 }],
      stage4: [
        { cx: 0.5, cy: 0.5, r: 0.25 },
        { cx: 0.35, cy: 0.35, r: 0.22 },
      ],
    });
    expect(regions.stage4).toHaveLength(2);

    expect(() =>
      RevealRegionsSchema.parse({
        stage3: [{ cx: 1.5, cy: 0.5, r: 0.25 }],
        stage4: [{ cx: 0.5, cy: 0.5, r: 0.3 }],
      }),
    ).toThrow();
    expect(() =>
      RevealRegionsSchema.parse({
        stage3: [{ cx: 0.5, cy: 0.5, r: 0 }],
        stage4: [{ cx: 0.5, cy: 0.5, r: 0.3 }],
      }),
    ).toThrow();
  });

  it('validates spoiler-safe PokemonSearchItemSchema', () => {
    const item = PokemonSearchItemSchema.parse({
      slug: 'pikachu',
      dexNumber: 25,
      nameZhHans: '皮卡丘',
      nameZhHant: '皮卡丘',
      nameEn: 'Pikachu',
      pinyin: 'pikaqiu',
      pinyinInitials: 'pkq',
      generation: 1,
    });
    expect(item.dexNumber).toBe(25);
  });

  it('validates ImportPackManifestSchema requiring slug or dexNumber', () => {
    const valid = ImportPackManifestSchema.parse({
      version: 1,
      name: 'Custom Movie Pack',
      items: [
        {
          slug: 'pikachu',
          mediaAppearances: [
            { type: 'movie', title: '剧场版 宝可梦：就决定是你了！', year: 2017 },
          ],
          assetFile: 'images/pikachu.png',
        },
        {
          dexNumber: 150,
          customLoreZh: '经由基因重组诞生的神秘宝可梦。',
        },
      ],
    });
    expect(valid.items).toHaveLength(2);

    expect(() =>
      ImportPackManifestSchema.parse({
        version: 1,
        items: [{ customLoreZh: 'missing identifier' }],
      }),
    ).toThrow();
  });

  it('validates Admin override single and batch payloads', () => {
    const patch = AdminOverridePatchRequestSchema.parse({
      enabled: true,
      customLoreZh: '自定义背景故事',
      mediaAppearances: [
        { type: 'movie', title: '超梦的逆袭', year: 1998, roleNote: '主角之一' },
      ],
    });
    expect(patch.mediaAppearances).toHaveLength(1);

    const batch = AdminBatchOverridesRequestSchema.parse({
      items: [{ slug: 'mewtwo', ...patch }],
    });
    expect(batch.items[0]?.slug).toBe('mewtwo');
  });

  it('validates GameSessionResponseSchema while playing (no answer) and after winning', () => {
    const baseSession = {
      id: 'sess-001',
      mode: 'daily' as const,
      dateKey: '2026-12-11',
      difficulty: 'normal' as const,
      generations: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      status: 'playing' as const,
      currentStep: 1,
      maxSteps: 6,
      remainingTries: 6,
      stagePlan: [...getStagePlan('normal')],
      currentPotentialScore: 1000,
      score: 0,
      hardcoreTransform: 'none' as const,
      imageUrl: '/api/sessions/sess-001/image?step=1',
      clues: {},
      guesses: [],
      startedAt: '2026-12-11T10:00:00.000Z',
      finishedAt: null,
    };

    const playing = GameSessionResponseSchema.parse(baseSession);
    expect(playing.answer).toBeUndefined();
    expect(playing.clues.lv2).toBeUndefined();

    const won = GameSessionResponseSchema.parse({
      ...baseSession,
      status: 'won',
      score: 1000,
      remainingTries: 5,
      finishedAt: '2026-12-11T10:00:30.000Z',
      imageUrl: '/api/sessions/sess-001/image?step=reveal',
      answer: {
        slug: 'pikachu',
        dexNumber: 25,
        generation: 1,
        regionZh: '关都地区',
        regionEn: 'Kanto',
        nameZhHans: '皮卡丘',
        nameZhHant: '皮卡丘',
        nameEn: 'Pikachu',
        genusZh: '鼠宝可梦',
        genusEn: 'Mouse Pokémon',
        types: ['electric'],
        typesZh: ['电'],
        stats: { hp: 35, atk: 55, def: 40, spa: 50, spd: 50, spe: 90, bst: 320 },
        abilities: ['静电', '避雷针'],
        debutGames: ['红', '绿', '蓝'],
        evolutionHintZh: '3 阶进化链的第 2 阶',
        flavorTextZh: '两颊上有储电囊。',
        flavorTextEn: 'It has small electric sacs on both its cheeks.',
        mediaAppearances: [],
        revealImageUrl: '/api/sessions/sess-001/image?step=reveal',
      },
    });
    expect(won.answer?.slug).toBe('pikachu');
  });

  it('validates AuthMeResponseSchema and Leaderboard response schemas', () => {
    const guest = AuthMeResponseSchema.parse({ user: null, oauthConfigured: false });
    expect(guest.user).toBeNull();
    expect(guest.oauthConfigured).toBe(false);

    const dailyLb = DailyLeaderboardResponseSchema.parse({
      dateKey: '2026-12-11',
      scope: 'guild',
      entries: [
        {
          rank: 1,
          discordId: '100000000000000001',
          displayName: '图鉴大师',
          displayAvatarUrl: null,
          isGuildMember: true,
          score: 1000,
          stepsUsed: 1,
          maxSteps: 6,
          durationMs: 12000,
          status: 'won',
          finishedAt: '2026-12-11T10:00:12.000Z',
        },
      ],
    });
    expect(dailyLb.entries).toHaveLength(1);

    const endlessLb = EndlessLeaderboardResponseSchema.parse({
      scope: 'all',
      entries: [
        {
          rank: 1,
          discordId: '100000000000000001',
          displayName: '图鉴大师',
          displayAvatarUrl: null,
          isGuildMember: true,
          endlessMaxStreak: 12,
          endlessStreak: 5,
          totalScore: 9800,
          bestScore: 1500,
          endlessWon: 18,
          endlessPlayed: 20,
        },
      ],
    });
    expect(endlessLb.entries[0]?.endlessMaxStreak).toBe(12);
  });

  it('provides complete lookup tables for generations, types, and stats', () => {
    expect(ALL_GENERATIONS).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const gen of ALL_GENERATIONS) {
      expect(GENERATION_REGIONS[gen].regionZh).toBeTruthy();
      expect(GENERATION_REGIONS[gen].regionEn).toBeTruthy();
    }
    expect(Object.keys(POKEMON_TYPE_LABELS_ZH)).toHaveLength(18);
    expect(Object.keys(STAT_LABELS_ZH)).toHaveLength(6);
  });
});
