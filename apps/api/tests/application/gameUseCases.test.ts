import { describe, expect, it } from 'vitest';
import { GameSessionResponseSchema } from '@pokemon/shared';
import {
  GetSessionImageUseCase,
  GetSessionUseCase,
  PinDailyChallengeUseCase,
  RequestHintUseCase,
  StartSessionUseCase,
  SubmitGuessUseCase,
} from '../../src/application/game/index.js';
import {
  FakeImageMaskRenderer,
  FixedClock,
  InMemoryAssetStorage,
  InMemoryCatalogRepo,
  InMemoryDailyChallengeRepo,
  InMemoryGameSessionRepo,
  InMemoryPlayerStatsRepo,
  PredictableIdGen,
  makePokemonBase,
  testCryptoSigner,
} from './fakes.js';

describe('Game application use cases', () => {
  async function setup() {
    const catalog = new InMemoryCatalogRepo();
    const assets = new InMemoryAssetStorage();
    const sessions = new InMemoryGameSessionRepo(undefined, catalog);
    const dailyChallenges = new InMemoryDailyChallengeRepo();
    const playerStats = new InMemoryPlayerStatsRepo();
    const maskRenderer = new FakeImageMaskRenderer();
    const clock = new FixedClock('2026-12-11T04:00:00.000Z');
    const idGen = new PredictableIdGen();

    await catalog.upsertBaseMany([
      makePokemonBase({ slug: 'pikachu', dexNumber: 25, generation: 1 }),
      makePokemonBase({
        slug: 'scizor',
        dexNumber: 212,
        generation: 2,
        regionZh: '城都地区',
        regionEn: 'Johto',
        nameZhHans: '巨钳螳螂',
        nameZhHant: '巨鉗螳螂',
        nameEn: 'Scizor',
        aliases: [],
        baseAssetKey: 'base/scizor.png',
      }),
    ]);

    await assets.put('base/pikachu.png', Buffer.from('PNG!pikachu'), 'image/png');
    await assets.put('base/scizor.png', Buffer.from('PNG!scizor'), 'image/png');

    const startSession = new StartSessionUseCase({
      catalog,
      sessions,
      dailyChallenges,
      playerStats,
      clock,
      idGen,
      signer: testCryptoSigner,
      dailySecret: 'daily-test-secret',
    });

    const getSession = new GetSessionUseCase({
      catalog,
      sessions,
      playerStats,
      signer: testCryptoSigner,
    });

    const submitGuess = new SubmitGuessUseCase({
      catalog,
      sessions,
      playerStats,
      clock,
      signer: testCryptoSigner,
    });

    const requestHint = new RequestHintUseCase({
      catalog,
      sessions,
      playerStats,
      clock,
      signer: testCryptoSigner,
    });

    const getSessionImage = new GetSessionImageUseCase({
      sessions,
      catalog,
      assets,
      maskRenderer,
      signer: testCryptoSigner,
      sessionSecret: 'session-test-secret',
    });

    const pinDaily = new PinDailyChallengeUseCase({
      catalog,
      dailyChallenges,
      clock,
      signer: testCryptoSigner,
      dailySecret: 'daily-test-secret',
    });

    return {
      catalog,
      assets,
      sessions,
      dailyChallenges,
      playerStats,
      maskRenderer,
      clock,
      startSession,
      getSession,
      submitGuess,
      requestHint,
      getSessionImage,
      pinDaily,
    };
  }

  it('pins daily challenge, resumes idempotently, updates player stats on win, and guards anti-spoiler image ETag', async () => {
    const ctx = await setup();
    const actor = { userId: '100000000000000001', guestToken: null };

    const pinned = await ctx.pinDaily.execute('2026-12-11', {
      pokemonSlug: 'scizor',
      maskSeed: 'fixed-mask-seed',
    });
    expect(pinned.pokemonSlug).toBe('scizor');

    const first = await ctx.startSession.execute(actor, { mode: 'daily', difficulty: 'hard' });
    expect(first.created).toBe(true);
    expect(first.session.difficulty).toBe('normal');
    expect(first.session.answer).toBeUndefined();
    expect(GameSessionResponseSchema.parse(first.session)).toBeDefined();

    // Idempotent resume
    const second = await ctx.startSession.execute(actor, { mode: 'daily', difficulty: 'normal' });
    expect(second.created).toBe(false);
    expect(second.session.id).toBe(first.session.id);

    // GetSession enforces ownership
    const fetched = await ctx.getSession.execute(first.session.id, actor);
    expect(fetched.id).toBe(first.session.id);

    // Anti-spoiler image serving: opaque 32-char hex HMAC ETag NEVER exposes 'scizor'
    const img1 = await ctx.getSessionImage.execute(first.session.id, '1');
    expect(img1.etag).toMatch(/^[0-9a-f]{32}$/);
    expect(img1.etag).not.toContain('scizor');

    // Locked step and reveal rejected with FORBIDDEN
    await expect(ctx.getSessionImage.execute(first.session.id, '2')).rejects.toMatchObject({
      category: 'FORBIDDEN',
      code: 'STEP_LOCKED',
    });
    await expect(ctx.getSessionImage.execute(first.session.id, 'reveal')).rejects.toMatchObject({
      category: 'FORBIDDEN',
      code: 'REVEAL_FORBIDDEN',
    });

    // Hint advances to step 2, then correct guess wins 800pts and updates PlayerStats
    const afterHint = await ctx.requestHint.execute(first.session.id, actor);
    expect(afterHint.currentStep).toBe(2);

    const won = await ctx.submitGuess.execute(first.session.id, actor, 'scizor');
    expect(won.status).toBe('won');
    expect(won.score).toBe(800);
    expect(won.streak).toBe(1);
    expect(won.answer?.slug).toBe('scizor');

    // Reveal image now unlocked with opaque ETag
    const reveal = await ctx.getSessionImage.execute(first.session.id, 'reveal');
    expect(reveal.etag).toMatch(/^[0-9a-f]{32}$/);
    expect(reveal.etag).not.toContain('scizor');

    const savedStats = await ctx.playerStats.findByDiscordId('100000000000000001');
    expect(savedStats?.dailyWon).toBe(1);
    expect(savedStats?.dailyStreak).toBe(1);
    expect(savedStats?.totalScore).toBe(800);
  });

  it('respects generation filter and avoids repeating last endless Pokemon', async () => {
    const ctx = await setup();
    const guest = { userId: null, guestToken: 'guest_endless_1' };

    const g1 = await ctx.startSession.execute(guest, {
      mode: 'endless',
      difficulty: 'easy',
      generations: [1],
    });
    expect(g1.session.clues.lv2?.generation).toBe(1);

    // Next endless across Gen 1+2 avoids repeating pikachu -> must pick scizor
    const g2 = await ctx.startSession.execute(guest, {
      mode: 'endless',
      difficulty: 'hard',
      generations: [1, 2],
    });
    const storedG2 = await ctx.sessions.findById(g2.session.id);
    expect(storedG2?.pokemonSlug).toBe('scizor');
  });
});
