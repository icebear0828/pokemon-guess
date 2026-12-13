import { Medal, Trophy } from 'lucide-react';
import { useState } from 'react';
import type { AuthUser, LeaderboardScope } from '@pokemon/shared';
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

export function LeaderboardPage({ user, oauthConfigured, onPromptLogin }: LeaderboardPageProps) {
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
    <div className="ranking">
      <TrainerStatsCard
        user={user}
        oauthConfigured={oauthConfigured}
        stats={myStatsQuery.data?.stats}
        recentSessions={myStatsQuery.data?.recentSessions ?? []}
        isLoadingStats={myStatsQuery.isLoading}
        onPromptLogin={onPromptLogin}
      />

      <section className="game-card ledger-card">
        <div className="card-head">
          <h2>
            <Trophy aria-hidden="true" size={21} />
            研究协会榜册
          </h2>
          <div className="segment">
            <button aria-pressed={scope === 'guild'} onClick={() => setScope('guild')}>
              群内
            </button>
            <button aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
              全服
            </button>
          </div>
        </div>
        <div className="ledger-body">
          <div className="filters">
            <nav className="board-tabs" aria-label="榜单类型">
              <button
                aria-current={boardMode === 'daily' ? 'page' : undefined}
                onClick={() => setBoardMode('daily')}
              >
                每日榜
              </button>
              <button
                aria-current={boardMode === 'endless' ? 'page' : undefined}
                onClick={() => setBoardMode('endless')}
              >
                练习榜
              </button>
            </nav>
            {boardMode === 'daily' && (
              <input
                aria-label="榜单日期"
                type="date"
                value={selectedDate}
                max={todayKey}
                onChange={(e) =>
                  setSelectedDate(
                    e.target.value && e.target.value <= todayKey ? e.target.value : todayKey,
                  )
                }
              />
            )}
          </div>
          {isLoadingBoard ? (
            <p role="status" className="loading-panel">
              正在翻阅协会名册…
            </p>
          ) : isErrorBoard ? (
            <div className="loading-panel">
              <button
                className="btn-soft"
                onClick={() => void (boardMode === 'daily' ? dailyQuery : endlessQuery).refetch()}
              >
                载入失败，重试
              </button>
            </div>
          ) : hasEntries ? (
            <StandingsTable
              mode={boardMode}
              currentUserId={user?.discordId ?? null}
              dailyEntries={dailyEntries}
              endlessEntries={endlessEntries}
            />
          ) : (
            <div className="empty">
              <div className="empty-medal">
                <Medal size={38} aria-hidden="true" />
              </div>
              <h3>暂无上榜记录</h3>
              <p>
                {boardMode === 'daily'
                  ? '登录后完成每日挑战，就能在榜册留下名次。'
                  : '完成自由练习，挑战最长连胜纪录。'}
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
