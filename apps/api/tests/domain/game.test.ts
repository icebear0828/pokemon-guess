import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  ACTIVE_HARDCORE_TRANSFORMS,
  SessionAnswerSchema,
  SessionCluesSchema,
  getStagePlan,
  type PokemonBaseRecord,
} from '@pokemon/shared';
import { PokemonEntry } from '../../src/domain/catalog/index.js';
import {
  DailySelectionPolicy,
  GameSession,
  HardcoreTransformPolicy,
  HintLadderPolicy,
} from '../../src/domain/game/index.js';
import {
  DomainError,
  type ClockPort,
  type HmacSignerPort,
  type IdGeneratorPort,
} from '../../src/domain/shared/index.js';

const testSigner: HmacSignerPort = {
  hmacSha256Hex: (secret, message) => createHmac('sha256', secret).update(message).digest('hex'),
  hmacSha256Uint32: (secret, message) =>
    createHmac('sha256', secret).update(message).digest().readUInt32BE(0),
  sha256Hex: (data) => createHash('sha256').update(data).digest('hex'),
  sha256Uint32: (message) => createHash('sha256').update(message).digest().readUInt32BE(0),
  constantTimeEqual: (a, b) => a === b,
};

function makeClock(iso: string): ClockPort {
  return { now: () => new Date(iso) };
}

function makeEntry(overrides: Partial<PokemonBaseRecord> = {}): PokemonEntry {
  const base: PokemonBaseRecord = {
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
    aliases: ['比卡超'],
    genusZh: '鼠宝可梦',
    genusEn: 'Mouse Pokémon',
    types: ['electric'],
    stats: { hp: 35, atk: 55, def: 40, spa: 50, spd: 50, spe: 90, bst: 320 },
    abilities: ['静电'],
    debutGames: ['红', '绿'],
    evolutionHintZh: '皮卡丘可进化为雷丘',
    flavorTextsZh: ['皮卡丘脸颊储存电流，比卡超受到惊吓时会放电。'],
    flavorTextsEn: ['Pikachu stores electricity in its cheeks.'],
    baseAssetKey: 'base/pikachu.png',
    syncedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
  return PokemonEntry.compose(base, null);
}

describe('GameSession aggregate invariants', () => {
  const pikachu = makeEntry();
  const lucario = makeEntry({
    slug: 'lucario',
    dexNumber: 448,
    generation: 4,
    regionZh: '神奥地区',
    regionEn: 'Sinnoh',
    nameZhHans: '路卡利欧',
    nameZhHant: '路卡利歐',
    nameEn: 'Lucario',
    aliases: [],
  });

  it('locks daily mode to normal difficulty and enforces ownership', () => {
    const clock = makeClock('2026-12-11T04:00:00.000Z');
    const session = GameSession.start({
      id: 'sess-daily-1',
      mode: 'daily',
      dateKey: '2026-12-11',
      difficulty: 'hard', // must be overridden to normal
      actor: { userId: 'user-1', guestToken: null },
      pokemonSlug: 'pikachu',
      maskSeed: 'seed-1',
      hardcoreTransform: 'rot90', // must be overridden to none
      clock,
    });

    expect(session.difficulty).toBe('normal');
    expect(session.hardcoreTransform).toBe('none');
    expect(session.maxSteps).toBe(6);
    expect(session.currentStep).toBe(1);
    expect(session.getRemainingTries()).toBe(6);

    expect(() => session.assertAccessibleBy({ userId: 'user-1', guestToken: null })).not.toThrow();
    expect(() => session.assertAccessibleBy({ userId: 'user-2', guestToken: null })).toThrowError(
      DomainError,
    );
  });

  it('enforces guess state machine, duplicate prevention, scoring, and post-finish lock', () => {
    const clock = makeClock('2026-12-11T04:00:00.000Z');
    const session = GameSession.start({
      id: 'sess-1',
      mode: 'endless',
      difficulty: 'normal',
      actor: { userId: null, guestToken: 'guest-1' },
      pokemonSlug: 'pikachu',
      maskSeed: 'seed-1',
      clock,
    });

    const wrong = session.submitGuess(lucario, clock);
    expect(wrong).toEqual({ isCorrect: false, finished: false, status: 'playing', score: 0 });
    expect(session.currentStep).toBe(2);
    expect(session.getRemainingTries()).toBe(5);

    // Duplicate guess rejected with CONFLICT
    expect(() => session.submitGuess(lucario, clock)).toThrowError(
      expect.objectContaining({ category: 'CONFLICT', code: 'DUPLICATE_GUESS' }),
    );

    // Hint advances to step 3
    const hint = session.requestHint(clock);
    expect(hint).toEqual({ finished: false, status: 'playing' });
    expect(session.currentStep).toBe(3);

    // Win on step 3 awards 600 points
    const win = session.submitGuess(pikachu, clock);
    expect(win).toEqual({ isCorrect: true, finished: true, status: 'won', score: 600 });
    expect(session.isFinished()).toBe(true);
    expect(session.getRemainingTries()).toBe(0);
    expect(session.getImageUrl()).toBe('/api/sessions/sess-1/image?step=reveal');

    // Actions after finish throw CONFLICT
    expect(() => session.submitGuess(pikachu, clock)).toThrowError(
      expect.objectContaining({ category: 'CONFLICT', code: 'SESSION_ALREADY_FINISHED' }),
    );
    expect(() => session.requestHint(clock)).toThrowError(
      expect.objectContaining({ category: 'CONFLICT', code: 'SESSION_ALREADY_FINISHED' }),
    );

    // Reconstitute round-trip preserves exact state
    const restored = GameSession.reconstitute(session.toSnapshot());
    expect(restored.toSnapshot()).toEqual(session.toSnapshot());
  });

  it('enforces anti-spoiler image step gates and clears hardcore transform on reveal', () => {
    const clock = makeClock('2026-12-11T04:00:00.000Z');
    const session = GameSession.start({
      id: 'sess-hard',
      mode: 'endless',
      difficulty: 'hard',
      actor: { userId: null, guestToken: 'guest-2' },
      pokemonSlug: 'pikachu',
      maskSeed: 'seed-hard',
      hardcoreTransform: 'rot180',
      clock,
    });

    // Step 1 allowed with rot180
    expect(session.getMaskRequest('1')).toEqual({
      pokemonSlug: 'pikachu',
      maskMode: 'silhouette',
      maskSeed: 'seed-hard',
      transform: 'rot180',
    });

    // Step 2 and reveal FORBIDDEN while on step 1
    expect(() => session.assertCanAccessImageStep('2')).toThrowError(
      expect.objectContaining({ category: 'FORBIDDEN', code: 'STEP_LOCKED' }),
    );
    expect(() => session.assertCanAccessImageStep('reveal')).toThrowError(
      expect.objectContaining({ category: 'FORBIDDEN', code: 'REVEAL_FORBIDDEN' }),
    );

    // Invalid step throws VALIDATION
    expect(() => session.assertCanAccessImageStep('9')).toThrowError(
      expect.objectContaining({ category: 'VALIDATION', code: 'INVALID_STEP' }),
    );

    // Exhaust 4 hints -> lost -> reveal unlocked with transform='none'
    session.requestHint(clock);
    session.requestHint(clock);
    session.requestHint(clock);
    const final = session.requestHint(clock);
    expect(final).toEqual({ finished: true, status: 'lost' });

    expect(session.getMaskRequest('reveal')).toEqual({
      pokemonSlug: 'pikachu',
      maskMode: 'reveal',
      maskSeed: 'seed-hard',
      transform: 'none',
    });
  });
});

describe('DailySelectionPolicy & HardcoreTransformPolicy', () => {
  it('computes Asia/Shanghai date keys across UTC midnight and shifts dates', () => {
    expect(DailySelectionPolicy.getShanghaiDateKey(new Date('2026-12-11T16:30:00.000Z'))).toBe(
      '2026-12-12',
    );
    expect(DailySelectionPolicy.getShanghaiDateKey(new Date('2026-12-11T15:59:00.000Z'))).toBe(
      '2026-12-11',
    );
    expect(DailySelectionPolicy.shiftDateKey('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('deterministically picks daily Pokemon avoiding recent 30-day slugs', () => {
    const pool = [
      makeEntry({ slug: 'bulbasaur', dexNumber: 1 }),
      makeEntry({ slug: 'charmander', dexNumber: 4 }),
      makeEntry({ slug: 'squirtle', dexNumber: 7 }),
    ];

    const chosen = DailySelectionPolicy.selectDailyPokemon({
      pool,
      recentSlugs: new Set(['bulbasaur', 'charmander']),
      dateKey: '2026-12-11',
      dailySecret: 'secret-daily',
      signer: testSigner,
    });
    expect(chosen.slug).toBe('squirtle');

    // Falls back cleanly if all pool entries were recently used
    const fallback = DailySelectionPolicy.selectDailyPokemon({
      pool,
      recentSlugs: new Set(['bulbasaur', 'charmander', 'squirtle']),
      dateKey: '2026-12-11',
      dailySecret: 'secret-daily',
      signer: testSigner,
    });
    expect(pool.map((p) => p.slug)).toContain(fallback.slug);
  });

  it('chooses active transform only for hard difficulty', () => {
    const idGen: IdGeneratorPort = {
      nextUuid: () => 'u',
      randomHex: () => 'aa',
      randomBase64Url: () => 'bb',
      randomInt: () => 2,
    };
    expect(HardcoreTransformPolicy.choose('easy', idGen)).toBe('none');
    expect(HardcoreTransformPolicy.choose('normal', idGen)).toBe('none');
    expect(ACTIVE_HARDCORE_TRANSFORMS).toContain(HardcoreTransformPolicy.choose('hard', idGen));
  });
});

describe('HintLadderPolicy', () => {
  it('omits locked levels, redacts Lv5/Lv6, skips Lv4 on hard mode, and keeps answer unredacted', () => {
    const pikachu = makeEntry();
    const hardPlan = getStagePlan('hard');

    const lv1 = HintLadderPolicy.buildClues(pikachu, hardPlan[0]!.unlockedLevels, 'seed', testSigner);
    expect(lv1).toEqual({});

    const hardFinal = HintLadderPolicy.buildClues(
      pikachu,
      hardPlan[3]!.unlockedLevels,
      'seed',
      testSigner,
    );
    expect(hardFinal.lv4).toBeUndefined();
    expect('lv4' in hardFinal).toBe(false);
    expect(hardFinal.lv5?.flavorTextZh).not.toContain('皮卡丘');
    expect(hardFinal.lv6?.hasMediaAppearances).toBe(false);
    expect(hardFinal.lv6?.fallback?.abilities).toEqual(['静电']);
    expect(SessionCluesSchema.parse(hardFinal)).toBeDefined();

    const answer = HintLadderPolicy.buildAnswer(pikachu, 'sess-99', 'seed', testSigner);
    expect(SessionAnswerSchema.parse(answer).flavorTextZh).toContain('皮卡丘');
  });
});
