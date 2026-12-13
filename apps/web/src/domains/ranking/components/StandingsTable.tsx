import type { DailyLeaderboardEntry, EndlessLeaderboardEntry } from '@pokemon/shared';
import { formatDurationMs } from '../../../shared/lib/format';
import { getTrainerInitial } from '../../identity/model/trainerProfile';

interface StandingsTableProps {
  readonly mode: 'daily' | 'endless';
  readonly dailyEntries: readonly DailyLeaderboardEntry[];
  readonly endlessEntries: readonly EndlessLeaderboardEntry[];
  readonly currentUserId: string | null;
}

export function StandingsTable({
  mode,
  dailyEntries,
  endlessEntries,
  currentUserId,
}: StandingsTableProps) {
  const entries = mode === 'daily' ? dailyEntries : endlessEntries;
  return (
    <table className="ledger">
      <thead>
        <tr>
          {(mode === 'daily'
            ? ['名次', '训练家', '回合', '用时', '得分']
            : ['名次', '训练家', '胜场', '连胜纪录', '总分']
          ).map((col) => (
            <th key={col}>{col}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {entries.map((e) => {
          const isMe = e.discordId === currentUserId;
          return (
            <tr key={e.discordId} data-me={isMe ? 'true' : undefined}>
              <td>
                <span className="rank-medal" data-rank={e.rank <= 3 ? e.rank : undefined}>
                  {e.rank}
                </span>
              </td>
              <td>
                <div className="ledger-player">
                  {e.displayAvatarUrl ? (
                    <img alt="" src={e.displayAvatarUrl} />
                  ) : (
                    <i>{getTrainerInitial(e.displayName)}</i>
                  )}
                  <span>{e.displayName}</span>
                  {isMe && <b className="me-tag">我</b>}
                </div>
              </td>
              {'stepsUsed' in e ? (
                <>
                  <td>
                    {e.stepsUsed}/{e.maxSteps}
                  </td>
                  <td>{formatDurationMs(e.durationMs)}</td>
                  <td>{e.status === 'won' ? e.score : '未中'}</td>
                </>
              ) : (
                <>
                  <td>
                    {e.endlessWon} / {e.endlessPlayed}
                  </td>
                  <td>{e.endlessMaxStreak} 局</td>
                  <td>{e.totalScore.toLocaleString('en-US')}</td>
                </>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
