import './setup';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { DailyLeaderboardEntry, EndlessLeaderboardEntry } from '@pokemon/shared';
import { LeaderboardPodium } from '../src/domains/ranking/components/LeaderboardPodium';
import { StandingsTable } from '../src/domains/ranking/components/StandingsTable';

const DAILY_ENTRIES: readonly DailyLeaderboardEntry[] = [
  {
    rank: 1,
    discordId: 'u1',
    displayName: '小智',
    displayAvatarUrl: null,
    isGuildMember: true,
    score: 1000,
    stepsUsed: 1,
    maxSteps: 6,
    durationMs: 14_000,
    status: 'won',
    finishedAt: '2026-12-11T08:00:00Z',
  },
  {
    rank: 2,
    discordId: 'u2',
    displayName: '竹兰',
    displayAvatarUrl: null,
    isGuildMember: true,
    score: 800,
    stepsUsed: 2,
    maxSteps: 6,
    durationMs: 28_000,
    status: 'won',
    finishedAt: '2026-12-11T08:05:00Z',
  },
  {
    rank: 3,
    discordId: 'u3',
    displayName: '大吾',
    displayAvatarUrl: null,
    isGuildMember: false,
    score: 600,
    stepsUsed: 3,
    maxSteps: 6,
    durationMs: 42_000,
    status: 'won',
    finishedAt: '2026-12-11T08:10:00Z',
  },
];

const ENDLESS_ENTRIES: readonly EndlessLeaderboardEntry[] = [
  {
    rank: 1,
    discordId: 'u1',
    displayName: '小智',
    displayAvatarUrl: null,
    isGuildMember: true,
    endlessMaxStreak: 12,
    endlessStreak: 4,
    totalScore: 15800,
    bestScore: 1500,
    endlessWon: 20,
    endlessPlayed: 22,
  },
];

describe('LeaderboardPodium & StandingsTable', () => {
  it('renders top-3 podium entries and full daily standings table', () => {
    render(
      <>
        <LeaderboardPodium mode="daily" dailyEntries={DAILY_ENTRIES} endlessEntries={[]} />
        <StandingsTable
          mode="daily"
          dailyEntries={DAILY_ENTRIES}
          endlessEntries={[]}
          currentUserId="u2"
        />
      </>,
    );

    expect(screen.getAllByText('小智').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('竹兰').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('大吾').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('14s')).toBeInTheDocument();
    expect(screen.getByText('我')).toBeInTheDocument();
  });

  it('renders endless standings table with streak and total score columns', () => {
    render(
      <StandingsTable
        mode="endless"
        dailyEntries={[]}
        endlessEntries={ENDLESS_ENTRIES}
        currentUserId={null}
      />,
    );

    expect(screen.getByText('12 局')).toBeInTheDocument();
    expect(screen.getByText('15,800')).toBeInTheDocument();
    expect(screen.getByText('20 / 22')).toBeInTheDocument();
  });
});
