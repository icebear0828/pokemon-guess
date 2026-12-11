import { useState } from 'react';
import type { AuthUser, LeaderboardScope } from '@pokemon/shared';
import { CalendarDays, Flame, Globe, Trophy, Users } from 'lucide-react';
import { LeaderboardPodium } from '../domains/ranking/components/LeaderboardPodium';
import { StandingsTable } from '../domains/ranking/components/StandingsTable';
import { TrainerStatsCard } from '../domains/ranking/components/TrainerStatsCard';
import {
  useDailyLeaderboard,
  useEndlessLeaderboard,
  useMyStats,
} from '../domains/ranking/hooks/useLeaderboard';
import { getTodayShanghaiDateKey } from '../shared/lib/format';

interface LeaderboardPageProps {
  readonly user: AuthUser | null;
  readonly oauthConfigured: boolean;
  readonly onPromptLogin: () => void;
}

type BoardMode = 'daily' | 'endless';

export function LeaderboardPage({
  user,
  oauthConfigured,
  onPromptLogin,
}: LeaderboardPageProps) {
  const [boardMode, setBoardMode] = useState<BoardMode>('daily');
  const [scope, setScope] = useState<LeaderboardScope>('guild');
  const todayKey = getTodayShanghaiDateKey();
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);

  const dailyQuery = useDailyLeaderboard(scope, selectedDate, boardMode === 'daily');
  const endlessQuery = useEndlessLeaderboard(scope, boardMode === 'endless');
  const myStatsQuery = useMyStats(user?.discordId ?? null);

  const dailyEntries = dailyQuery.data?.entries ?? [];
  const endlessEntries = endlessQuery.data?.entries ?? [];
  const isLoadingBoard = boardMode === 'daily' ? dailyQuery.isLoading : endlessQuery.isLoading;
  const isErrorBoard = boardMode === 'daily' ? dailyQuery.isError : endlessQuery.isError;
  const hasEntries = boardMode === 'daily' ? dailyEntries.length > 0 : endlessEntries.length > 0;

  return (
    <div className="space-y-5">
      <TrainerStatsCard
        user={user}
        oauthConfigured={oauthConfigured}
        stats={myStatsQuery.data?.stats}
        recentSessions={myStatsQuery.data?.recentSessions ?? []}
        isLoadingStats={myStatsQuery.isLoading}
        onPromptLogin={onPromptLogin}
      />

      <section className="editorial-card overflow-hidden rounded-2xl">
        {/* Controls Masthead */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{
            backgroundColor: 'var(--bg-card-subtle)',
            borderColor: 'var(--border-soft)',
          }}
        >
          {/* Board Mode Tabs */}
          <div
            className="inline-flex rounded-xl p-1"
            style={{
              backgroundColor: 'var(--bg-card)',
              border: '1px solid var(--border-soft)',
            }}
          >
            <button
              type="button"
              onClick={() => setBoardMode('daily')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-black transition"
              style={
                boardMode === 'daily'
                  ? {
                      backgroundColor: 'var(--accent-vermilion)',
                      color: '#FFFFFF',
                      border: '1px solid #1C1917',
                    }
                  : { color: 'var(--ink-secondary)', border: '1px solid transparent' }
              }
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>今日榜单</span>
            </button>
            <button
              type="button"
              onClick={() => setBoardMode('endless')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-black transition"
              style={
                boardMode === 'endless'
                  ? {
                      backgroundColor: 'var(--ink-primary)',
                      color: 'var(--ink-inverse)',
                      border: '1px solid var(--border-strong)',
                    }
                  : { color: 'var(--ink-secondary)', border: '1px solid transparent' }
              }
            >
              <Flame className="h-3.5 w-3.5" />
              <span>连胜总榜</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {boardMode === 'daily' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  aria-label="选择榜单日期"
                  value={selectedDate}
                  max={todayKey}
                  onChange={(e) => {
                    if (e.target.value) {
                      setSelectedDate(e.target.value);
                    }
                  }}
                  className="rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-soft)',
                  }}
                />
                {selectedDate !== todayKey && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayKey)}
                    className="editorial-button-secondary rounded-lg px-2.5 py-1 text-xs font-bold"
                  >
                    今日
                  </button>
                )}
              </div>
            )}

            {/* Guild / Global Scope Toggle */}
            <div
              className="inline-flex rounded-xl p-1"
              style={{
                backgroundColor: 'var(--bg-card)',
                border: '1px solid var(--border-soft)',
              }}
            >
              <button
                type="button"
                onClick={() => setScope('guild')}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black transition"
                style={
                  scope === 'guild'
                    ? {
                        backgroundColor: 'var(--accent-emerald)',
                        color: '#FFFFFF',
                        border: '1px solid #1C1917',
                      }
                    : { color: 'var(--ink-secondary)', border: '1px solid transparent' }
                }
              >
                <Users className="h-3.5 w-3.5" />
                <span>群内榜</span>
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black transition"
                style={
                  scope === 'all'
                    ? {
                        backgroundColor: 'var(--ink-primary)',
                        color: 'var(--ink-inverse)',
                        border: '1px solid var(--border-strong)',
                      }
                    : { color: 'var(--ink-secondary)', border: '1px solid transparent' }
                }
              >
                <Globe className="h-3.5 w-3.5" />
                <span>全服榜</span>
              </button>
            </div>
          </div>
        </div>

        {/* Standings Body */}
        <div className="p-5">
          {isLoadingBoard ? (
            <div className="space-y-2.5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-14 animate-pulse rounded-xl"
                  style={{ backgroundColor: 'var(--bg-card-subtle)' }}
                />
              ))}
            </div>
          ) : isErrorBoard ? (
            <div
              className="py-10 text-center text-xs font-bold"
              style={{ color: 'var(--accent-vermilion)' }}
            >
              拉取排行榜数据失败，请稍后重试。
            </div>
          ) : !hasEntries ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              {boardMode === 'daily' ? (
                <Trophy className="h-9 w-9" style={{ color: 'var(--ink-muted)' }} />
              ) : (
                <Flame className="h-9 w-9" style={{ color: 'var(--ink-muted)' }} />
              )}
              <p className="text-sm font-black" style={{ color: 'var(--ink-primary)' }}>
                {boardMode === 'daily' ? `${selectedDate} ` : ''}
                {scope === 'guild' ? '群内榜' : '全服榜'}暂无上榜记录
              </p>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {boardMode === 'daily'
                  ? '登录后完成今日挑战，率先在图鉴名录留名！'
                  : '在「自由练习」中冲击连胜纪录，刷新最高分！'}
              </p>
            </div>
          ) : (
            <>
              <LeaderboardPodium
                mode={boardMode}
                dailyEntries={dailyEntries}
                endlessEntries={endlessEntries}
              />
              <StandingsTable
                mode={boardMode}
                dailyEntries={dailyEntries}
                endlessEntries={endlessEntries}
                currentUserId={user?.discordId ?? null}
              />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
