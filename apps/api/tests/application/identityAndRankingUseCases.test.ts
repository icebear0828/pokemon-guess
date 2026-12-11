import { describe, expect, it } from 'vitest';
import {
  BeginDiscordAuthUseCase,
  CompleteDiscordAuthUseCase,
  GetCurrentUserUseCase,
  LogoutUseCase,
} from '../../src/application/identity/index.js';
import {
  GetDailyLeaderboardUseCase,
  GetEndlessLeaderboardUseCase,
  GetPlayerStatsUseCase,
} from '../../src/application/ranking/index.js';
import { PokemonEntry } from '../../src/domain/catalog/index.js';
import { GameSession } from '../../src/domain/game/index.js';
import { AdminAccessPolicy, DiscordUser } from '../../src/domain/identity/index.js';
import { PlayerStats } from '../../src/domain/ranking/index.js';
import {
  FakeDiscordOAuth,
  FixedClock,
  InMemoryAuthSessionRepo,
  InMemoryCatalogRepo,
  InMemoryGameSessionRepo,
  InMemoryPlayerStatsRepo,
  InMemoryUserRepo,
  PredictableIdGen,
  makePokemonBase,
  testCryptoSigner,
} from './fakes.js';

describe('Identity application use cases', () => {
  it('handles unconfigured OAuth2 cleanly and completes login -> me -> expiry -> logout', async () => {
    const users = new InMemoryUserRepo();
    const authSessions = new InMemoryAuthSessionRepo(users);
    const playerStats = new InMemoryPlayerStatsRepo(users);
    const clock = new FixedClock('2026-12-11T04:00:00.000Z');
    const idGen = new PredictableIdGen();
    const adminPolicy = new AdminAccessPolicy({
      adminDiscordUserIds: ['100000000000000001'],
      adminApiKey: 'test-key',
      signer: testCryptoSigner,
    });

    const discordOAuth = new FakeDiscordOAuth(false, {
      discordId: '100000000000000001',
      username: 'red',
      globalName: 'Red',
      guildNick: '训练家小智',
      avatarUrl: 'https://cdn.example/a.png',
      guildAvatarUrl: 'https://cdn.example/g.png',
      isGuildMember: true,
    });

    const beginAuth = new BeginDiscordAuthUseCase(discordOAuth, idGen);
    const completeAuth = new CompleteDiscordAuthUseCase({
      discordOAuth,
      users,
      authSessions,
      playerStats,
      adminPolicy,
      clock,
      idGen,
      signer: testCryptoSigner,
      sessionSecret: 'test-session-secret',
    });
    const getCurrentUser = new GetCurrentUserUseCase({
      authSessions,
      discordOAuth,
      adminPolicy,
      clock,
      signer: testCryptoSigner,
      sessionSecret: 'test-session-secret',
    });
    const logout = new LogoutUseCase({
      authSessions,
      signer: testCryptoSigner,
      sessionSecret: 'test-session-secret',
    });

    // Unconfigured OAuth throws UNAVAILABLE and /me reports oauthConfigured=false
    expect(() => beginAuth.execute()).toThrowError(
      expect.objectContaining({ category: 'UNAVAILABLE', code: 'DISCORD_OAUTH_NOT_CONFIGURED' }),
    );
    expect(await getCurrentUser.execute(null)).toEqual({ user: null, oauthConfigured: false });

    // Enable OAuth -> complete login
    discordOAuth.configured = true;
    const started = beginAuth.execute();
    expect(started.url).toContain(started.state);

    const completed = await completeAuth.execute('code-123');
    expect(completed.user.displayName).toBe('训练家小智');
    expect(completed.user.isAdmin).toBe(true);
    expect(await playerStats.findByDiscordId('100000000000000001')).not.toBeNull();

    const me = await getCurrentUser.execute(completed.sessionToken);
    expect(me.oauthConfigured).toBe(true);
    expect(me.user?.discordId).toBe('100000000000000001');

    await logout.execute(completed.sessionToken);
    expect((await getCurrentUser.execute(completed.sessionToken)).user).toBeNull();
  });
});

describe('Ranking application use cases', () => {
  it('ranks daily & endless leaderboards by scope and strips in-progress targets in GetPlayerStatsUseCase', async () => {
    const catalog = new InMemoryCatalogRepo();
    const users = new InMemoryUserRepo();
    const sessions = new InMemoryGameSessionRepo(users, catalog);
    const playerStats = new InMemoryPlayerStatsRepo(users);
    const clock = new FixedClock('2026-12-11T04:00:00.000Z');

    const basePikachu = makePokemonBase();
    await catalog.upsertBase(basePikachu);
    const pikachu = PokemonEntry.compose(basePikachu, null);

    const guildUser = DiscordUser.fromOAuthProfile(
      {
        discordId: '100000000000000001',
        username: 'guild_member',
        globalName: 'GuildUser',
        guildNick: '群内选手',
        avatarUrl: null,
        guildAvatarUrl: null,
        isGuildMember: true,
      },
      clock.now(),
    );
    const globalUser = DiscordUser.fromOAuthProfile(
      {
        discordId: '200000000000000002',
        username: 'global_member',
        globalName: '全服选手',
        guildNick: null,
        avatarUrl: null,
        guildAvatarUrl: null,
        isGuildMember: false,
      },
      clock.now(),
    );
    await users.upsert(guildUser);
    await users.upsert(globalUser);

    // Global user wins daily at Lv1 (1000pts); guild user wins at Lv2 (800pts)
    const sGlobal = GameSession.start({
      id: 'sess-global',
      mode: 'daily',
      dateKey: '2026-12-11',
      difficulty: 'normal',
      actor: { userId: globalUser.discordId, guestToken: null },
      pokemonSlug: 'pikachu',
      maskSeed: 'seed-1',
      clock,
    });
    sGlobal.submitGuess(pikachu, clock);
    await sessions.save(sGlobal);

    const sGuild = GameSession.start({
      id: 'sess-guild',
      mode: 'daily',
      dateKey: '2026-12-11',
      difficulty: 'normal',
      actor: { userId: guildUser.discordId, guestToken: null },
      pokemonSlug: 'pikachu',
      maskSeed: 'seed-1',
      clock,
    });
    sGuild.requestHint(clock);
    sGuild.submitGuess(pikachu, clock);
    await sessions.save(sGuild);

    // Guild user also has an active in-progress endless session (must NOT leak in /me/stats)
    const sPlaying = GameSession.start({
      id: 'sess-playing',
      mode: 'endless',
      difficulty: 'normal',
      actor: { userId: guildUser.discordId, guestToken: null },
      pokemonSlug: 'pikachu',
      maskSeed: 'seed-2',
      clock,
    });
    await sessions.save(sPlaying);

    const guildStats = PlayerStats.createEmpty(guildUser.discordId, clock.now());
    guildStats.recordEndlessOutcome(true, 1000, clock.now());
    guildStats.recordEndlessOutcome(true, 800, clock.now());
    await playerStats.save(guildStats);

    const globalStats = PlayerStats.createEmpty(globalUser.discordId, clock.now());
    globalStats.recordEndlessOutcome(true, 1500, clock.now());
    await playerStats.save(globalStats);

    const dailyLb = new GetDailyLeaderboardUseCase(sessions, clock);
    const guildDaily = await dailyLb.execute('guild', '2026-12-11');
    expect(guildDaily.entries).toHaveLength(1);
    expect(guildDaily.entries[0]?.displayName).toBe('群内选手');

    const allDaily = await dailyLb.execute('all', '2026-12-11');
    expect(allDaily.entries).toHaveLength(2);
    expect(allDaily.entries[0]?.displayName).toBe('全服选手');
    expect(allDaily.entries[0]?.score).toBe(1000);

    const endlessLb = new GetEndlessLeaderboardUseCase(playerStats);
    const allEndless = await endlessLb.execute('all');
    expect(allEndless.entries[0]?.displayName).toBe('群内选手'); // streak 2 > streak 1

    const getMyStats = new GetPlayerStatsUseCase(playerStats, sessions, clock);
    const myStats = await getMyStats.execute(guildUser.discordId);
    const playingItem = myStats.recentSessions.find((s) => s.id === 'sess-playing');
    const finishedItem = myStats.recentSessions.find((s) => s.id === 'sess-guild');
    expect(playingItem?.pokemonSlug).toBeUndefined();
    expect(playingItem?.pokemonNameZh).toBeUndefined();
    expect(finishedItem?.pokemonSlug).toBe('pikachu');
    expect(finishedItem?.pokemonNameZh).toBe('皮卡丘');
  });
});
