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
  if (mode === 'daily') {
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr
              className="border-b font-mono text-[11px] uppercase"
              style={{ borderColor: 'var(--border-soft)', color: 'var(--ink-muted)' }}
            >
              <th className="py-2.5 pr-3 font-bold">名次</th>
              <th className="py-2.5 pr-3 font-bold">训练家</th>
              <th className="py-2.5 pr-3 font-bold">得分</th>
              <th className="py-2.5 pr-3 font-bold">步数</th>
              <th className="py-2.5 text-right font-bold">耗时</th>
            </tr>
          </thead>
          <tbody>
            {dailyEntries.map((entry) => {
              const isMe = currentUserId === entry.discordId;
              return (
                <tr
                  key={entry.discordId}
                  className="border-b transition"
                  style={{
                    borderColor: 'var(--border-muted)',
                    backgroundColor: isMe ? 'var(--accent-brass-soft)' : 'transparent',
                  }}
                >
                  <td className="py-2.5 pr-3">
                    <span
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md font-mono text-xs font-black"
                      style={{
                        backgroundColor: 'var(--bg-card-subtle)',
                        color: 'var(--ink-primary)',
                        border: '1px solid var(--border-soft)',
                      }}
                    >
                      {entry.rank}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2">
                      {entry.displayAvatarUrl ? (
                        <img
                          src={entry.displayAvatarUrl}
                          alt={entry.displayName}
                          className="h-7 w-7 rounded-md object-cover"
                          style={{ border: '1px solid var(--border-soft)' }}
                        />
                      ) : (
                        <div
                          className="flex h-7 w-7 items-center justify-center rounded-md text-xs font-black text-white"
                          style={{ backgroundColor: 'var(--ink-secondary)' }}
                        >
                          {getTrainerInitial(entry.displayName)}
                        </div>
                      )}
                      <span className="font-bold" style={{ color: 'var(--ink-primary)' }}>
                        {entry.displayName}
                      </span>
                      {entry.isGuildMember && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: 'var(--accent-emerald-soft)',
                            color: 'var(--accent-emerald)',
                          }}
                        >
                          群成员
                        </span>
                      )}
                      {isMe && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-black text-white"
                          style={{ backgroundColor: 'var(--accent-vermilion)' }}
                        >
                          我
                        </span>
                      )}
                    </div>
                  </td>
                  <td
                    className="py-2.5 pr-3 font-mono text-sm font-black tabular-nums"
                    style={{ color: 'var(--accent-brass)' }}
                  >
                    {entry.score}
                  </td>
                  <td
                    className="py-2.5 pr-3 font-mono font-bold tabular-nums"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {entry.status === 'won' ? `${entry.stepsUsed}/${entry.maxSteps}` : '未猜中'}
                  </td>
                  <td
                    className="py-2.5 text-right font-mono tabular-nums"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {formatDurationMs(entry.durationMs)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr
            className="border-b font-mono text-[11px] uppercase"
            style={{ borderColor: 'var(--border-soft)', color: 'var(--ink-muted)' }}
          >
            <th className="py-2.5 pr-3 font-bold">名次</th>
            <th className="py-2.5 pr-3 font-bold">训练家</th>
            <th className="py-2.5 pr-3 font-bold">最高连胜</th>
            <th className="py-2.5 pr-3 font-bold">当前连胜</th>
            <th className="py-2.5 pr-3 font-bold">累计总分</th>
            <th className="py-2.5 text-right font-bold">胜场 / 场次</th>
          </tr>
        </thead>
        <tbody>
          {endlessEntries.map((entry) => {
            const isMe = currentUserId === entry.discordId;
            return (
              <tr
                key={entry.discordId}
                className="border-b transition"
                style={{
                  borderColor: 'var(--border-muted)',
                  backgroundColor: isMe ? 'var(--accent-brass-soft)' : 'transparent',
                }}
              >
                <td className="py-2.5 pr-3">
                  <span
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md font-mono text-xs font-black"
                    style={{
                      backgroundColor: 'var(--bg-card-subtle)',
                      color: 'var(--ink-primary)',
                      border: '1px solid var(--border-soft)',
                    }}
                  >
                    {entry.rank}
                  </span>
                </td>
                <td className="py-2.5 pr-3">
                  <div className="flex items-center gap-2">
                    {entry.displayAvatarUrl ? (
                      <img
                        src={entry.displayAvatarUrl}
                        alt={entry.displayName}
                        className="h-7 w-7 rounded-md object-cover"
                        style={{ border: '1px solid var(--border-soft)' }}
                      />
                    ) : (
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded-md text-xs font-black text-white"
                        style={{ backgroundColor: 'var(--ink-secondary)' }}
                      >
                        {getTrainerInitial(entry.displayName)}
                      </div>
                    )}
                    <span className="font-bold" style={{ color: 'var(--ink-primary)' }}>
                      {entry.displayName}
                    </span>
                    {entry.isGuildMember && (
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: 'var(--accent-emerald-soft)',
                          color: 'var(--accent-emerald)',
                        }}
                      >
                        群成员
                      </span>
                    )}
                    {isMe && (
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-black text-white"
                        style={{ backgroundColor: 'var(--accent-vermilion)' }}
                      >
                        我
                      </span>
                    )}
                  </div>
                </td>
                <td
                  className="py-2.5 pr-3 font-mono text-sm font-black tabular-nums"
                  style={{ color: 'var(--accent-vermilion)' }}
                >
                  {entry.endlessMaxStreak} 局
                </td>
                <td
                  className="py-2.5 pr-3 font-mono font-bold tabular-nums"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  {entry.endlessStreak} 局
                </td>
                <td
                  className="py-2.5 pr-3 font-mono font-black tabular-nums"
                  style={{ color: 'var(--accent-brass)' }}
                >
                  {entry.totalScore.toLocaleString()}
                </td>
                <td
                  className="py-2.5 text-right font-mono tabular-nums"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  {entry.endlessWon} / {entry.endlessPlayed}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
