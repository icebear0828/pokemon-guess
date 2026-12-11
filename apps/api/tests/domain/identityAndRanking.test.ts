import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  AdminAccessPolicy,
  AuthSession,
  DiscordUser,
} from '../../src/domain/identity/index.js';
import { PlayerStats } from '../../src/domain/ranking/index.js';
import type { HmacSignerPort } from '../../src/domain/shared/index.js';

const testSigner: HmacSignerPort = {
  hmacSha256Hex: (secret, message) => createHmac('sha256', secret).update(message).digest('hex'),
  hmacSha256Uint32: (secret, message) =>
    createHmac('sha256', secret).update(message).digest().readUInt32BE(0),
  sha256Hex: (data) => createHash('sha256').update(data).digest('hex'),
  sha256Uint32: (message) => createHash('sha256').update(message).digest().readUInt32BE(0),
  constantTimeEqual: (a, b) => a === b,
};

describe('Identity domain (DiscordUser, AuthSession, AdminAccessPolicy)', () => {
  it('prefers guild nickname and guild avatar over global profile', () => {
    const user = DiscordUser.fromOAuthProfile(
      {
        discordId: '100000000000000001',
        username: 'trainer_red',
        globalName: 'Red',
        guildNick: '关都冠军',
        avatarUrl: 'https://cdn.example/global.png',
        guildAvatarUrl: 'https://cdn.example/guild.png',
        isGuildMember: true,
      },
      new Date('2026-12-11T00:00:00.000Z'),
    );

    expect(user.getDisplayName()).toBe('关都冠军');
    expect(user.getDisplayAvatarUrl()).toBe('https://cdn.example/guild.png');
    expect(user.toAuthUser(true).isAdmin).toBe(true);

    user.updateFromDiscordProfile(
      {
        username: 'trainer_red',
        globalName: 'Red',
        guildNick: null,
        avatarUrl: 'https://cdn.example/global.png',
        guildAvatarUrl: null,
        isGuildMember: false,
      },
      new Date('2026-12-12T00:00:00.000Z'),
    );

    expect(user.getDisplayName()).toBe('Red');
    expect(user.getDisplayAvatarUrl()).toBe('https://cdn.example/global.png');
    expect(user.isGuildMember).toBe(false);
  });

  it('checks AuthSession expiration cleanly', () => {
    const session = AuthSession.create({
      hashedId: 'hash-1',
      discordId: '100000000000000001',
      now: new Date('2026-12-11T00:00:00.000Z'),
      ttlSeconds: 60,
    });

    expect(session.isExpired(new Date('2026-12-11T00:00:59.000Z'))).toBe(false);
    expect(session.isExpired(new Date('2026-12-11T00:01:00.000Z'))).toBe(true);
  });

  it('enforces dual AdminAccessPolicy (API key OR Discord admin allowlist)', () => {
    const policy = new AdminAccessPolicy({
      adminDiscordUserIds: ['100000000000000001'],
      adminApiKey: 'test-admin-secret',
      signer: testSigner,
    });

    expect(policy.authorize({ apiKey: 'test-admin-secret' })).toBe('api-key');

    const adminUser = DiscordUser.fromOAuthProfile(
      {
        discordId: '100000000000000001',
        username: 'admin',
        globalName: null,
        guildNick: null,
        avatarUrl: null,
        guildAvatarUrl: null,
        isGuildMember: true,
      },
      new Date(),
    ).toAuthUser(true);
    expect(policy.authorize({ user: adminUser })).toBe('100000000000000001');

    const normalUser = DiscordUser.fromOAuthProfile(
      {
        discordId: '200000000000000002',
        username: 'guest',
        globalName: null,
        guildNick: null,
        avatarUrl: null,
        guildAvatarUrl: null,
        isGuildMember: false,
      },
      new Date(),
    ).toAuthUser(false);

    expect(() => policy.authorize({ user: normalUser })).toThrowError(
      expect.objectContaining({ category: 'FORBIDDEN', code: 'ADMIN_FORBIDDEN' }),
    );
    expect(() => policy.authorize({ apiKey: 'wrong-key' })).toThrowError(
      expect.objectContaining({ category: 'UNAUTHORIZED', code: 'ADMIN_UNAUTHORIZED' }),
    );
  });
});

describe('PlayerStats aggregate streak & score math', () => {
  it('tracks consecutive daily streaks, gap resets, loss resets, and endless streaks accurately', () => {
    const t1 = new Date('2026-12-10T04:00:00.000Z');
    const stats = PlayerStats.createEmpty('100000000000000001', t1);

    // Day 1 win -> streak 1
    stats.recordDailyOutcome('2026-12-10', true, 800, t1);
    expect(stats.dailyStreak).toBe(1);
    expect(stats.dailyMaxStreak).toBe(1);

    // Day 2 consecutive win -> streak 2
    stats.recordDailyOutcome('2026-12-11', true, 1000, new Date('2026-12-11T04:00:00.000Z'));
    expect(stats.dailyStreak).toBe(2);
    expect(stats.dailyMaxStreak).toBe(2);
    expect(stats.bestScore).toBe(1000);
    expect(stats.totalScore).toBe(1800);

    // Skipped Day 3, win on Day 4 -> streak resets to 1, max stays 2
    stats.recordDailyOutcome('2026-12-13', true, 600, new Date('2026-12-13T04:00:00.000Z'));
    expect(stats.dailyStreak).toBe(1);
    expect(stats.dailyMaxStreak).toBe(2);

    // Day 5 loss -> streak resets to 0
    stats.recordDailyOutcome('2026-12-14', false, 0, new Date('2026-12-14T04:00:00.000Z'));
    expect(stats.dailyStreak).toBe(0);
    expect(stats.dailyPlayed).toBe(4);
    expect(stats.dailyWon).toBe(3);

    // Endless wins + loss
    stats.recordEndlessOutcome(true, 1500, new Date('2026-12-14T05:00:00.000Z'));
    stats.recordEndlessOutcome(true, 900, new Date('2026-12-14T05:05:00.000Z'));
    expect(stats.endlessStreak).toBe(2);
    expect(stats.endlessMaxStreak).toBe(2);
    expect(stats.bestScore).toBe(1500);

    stats.recordEndlessOutcome(false, 0, new Date('2026-12-14T05:10:00.000Z'));
    expect(stats.endlessStreak).toBe(0);
    expect(stats.endlessMaxStreak).toBe(2);
    expect(stats.endlessPlayed).toBe(3);
    expect(stats.endlessWon).toBe(2);
  });
});
