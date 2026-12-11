import type { DailyLeaderboardEntry, EndlessLeaderboardEntry } from '@pokemon/shared';
import { Crown, Flame, Medal } from 'lucide-react';
import { formatDurationMs } from '../../../shared/lib/format';
import { getTrainerInitial } from '../../identity/model/trainerProfile';

interface LeaderboardPodiumProps {
  readonly mode: 'daily' | 'endless';
  readonly dailyEntries: readonly DailyLeaderboardEntry[];
  readonly endlessEntries: readonly EndlessLeaderboardEntry[];
}

interface PodiumSlot {
  readonly rank: number;
  readonly discordId: string;
  readonly displayName: string;
  readonly displayAvatarUrl: string | null;
  readonly isGuildMember: boolean;
  readonly primaryMetric: string;
  readonly secondaryMetric: string;
}

export function LeaderboardPodium({
  mode,
  dailyEntries,
  endlessEntries,
}: LeaderboardPodiumProps) {
  const slots: PodiumSlot[] =
    mode === 'daily'
      ? dailyEntries.slice(0, 3).map((e) => ({
          rank: e.rank,
          discordId: e.discordId,
          displayName: e.displayName,
          displayAvatarUrl: e.displayAvatarUrl,
          isGuildMember: e.isGuildMember,
          primaryMetric: `${e.score} 分`,
          secondaryMetric:
            e.status === 'won'
              ? `${e.stepsUsed}/${e.maxSteps} 步 · ${formatDurationMs(e.durationMs)}`
              : '未猜中',
        }))
      : endlessEntries.slice(0, 3).map((e) => ({
          rank: e.rank,
          discordId: e.discordId,
          displayName: e.displayName,
          displayAvatarUrl: e.displayAvatarUrl,
          isGuildMember: e.isGuildMember,
          primaryMetric: `最高 ${e.endlessMaxStreak} 连胜`,
          secondaryMetric: `总分 ${e.totalScore.toLocaleString()} · 胜 ${e.endlessWon}/${e.endlessPlayed}`,
        }));

  if (slots.length === 0) {
    return null;
  }

  // Visual podium ordering on desktop: #2 left, #1 center elevated, #3 right (when 3 slots exist)
  const orderedSlots =
    slots.length === 3 ? [slots[1]!, slots[0]!, slots[2]!] : slots;

  return (
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
      {orderedSlots.map((slot) => {
        const isFirst = slot.rank === 1;
        const accentColor =
          slot.rank === 1
            ? 'var(--accent-brass)'
            : slot.rank === 2
              ? 'var(--ink-secondary)'
              : 'var(--accent-vermilion)';

        return (
          <div
            key={slot.discordId}
            className={`relative flex flex-col items-center rounded-2xl p-4 text-center ${
              isFirst ? 'editorial-card sm:-translate-y-1.5' : 'editorial-inset'
            }`}
          >
            <div
              className="mb-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-black"
              style={{
                backgroundColor: isFirst ? 'var(--accent-brass-soft)' : 'var(--bg-card)',
                color: accentColor,
                border: `1px solid ${isFirst ? 'var(--accent-brass-border)' : 'var(--border-soft)'}`,
              }}
            >
              {isFirst ? <Crown className="h-3.5 w-3.5" /> : <Medal className="h-3.5 w-3.5" />}
              <span>NO.{slot.rank}</span>
            </div>

            {slot.displayAvatarUrl ? (
              <img
                src={slot.displayAvatarUrl}
                alt={slot.displayName}
                className={`rounded-xl object-cover ${isFirst ? 'h-14 w-14' : 'h-11 w-11'}`}
                style={{ border: '1.5px solid var(--border-strong)' }}
              />
            ) : (
              <div
                className={`flex items-center justify-center rounded-xl font-black text-white ${
                  isFirst ? 'h-14 w-14 text-lg' : 'h-11 w-11 text-sm'
                }`}
                style={{
                  backgroundColor: isFirst ? 'var(--accent-vermilion)' : 'var(--ink-secondary)',
                }}
              >
                {getTrainerInitial(slot.displayName)}
              </div>
            )}

            <div className="mt-2 flex items-center gap-1">
              <span
                className="max-w-[140px] truncate text-sm font-black"
                style={{ color: 'var(--ink-primary)' }}
              >
                {slot.displayName}
              </span>
              {slot.isGuildMember && (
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
            </div>

            <div
              className="mt-1 inline-flex items-center gap-1 font-mono text-base font-black tabular-nums"
              style={{ color: accentColor }}
            >
              {mode === 'endless' && <Flame className="h-3.5 w-3.5" />}
              <span>{slot.primaryMetric}</span>
            </div>
            <div className="mt-0.5 font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {slot.secondaryMetric}
            </div>
          </div>
        );
      })}
    </div>
  );
}
