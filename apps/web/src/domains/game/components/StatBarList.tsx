import type { RevealedStat } from '@pokemon/shared';
import { STAT_BAR_HEX } from '../../../shared/lib/pokemonStyles';

interface StatBarListProps {
  readonly stats: readonly RevealedStat[];
  readonly bst?: number;
  readonly highlightKeys?: ReadonlySet<string>;
}

const STAT_VISUAL_MAX = 200;

export function StatBarList({ stats, bst, highlightKeys }: StatBarListProps) {
  return (
    <div className="space-y-2">
      {bst !== undefined && (
        <div
          className="flex items-center justify-between rounded-lg px-3 py-1.5"
          style={{
            backgroundColor: 'var(--accent-brass-soft)',
            border: '1px solid var(--accent-brass-border)',
          }}
        >
          <span className="text-xs font-bold" style={{ color: 'var(--accent-brass)' }}>
            种族值总和 (BST)
          </span>
          <span
            className="font-mono text-base font-black tabular-nums"
            style={{ color: 'var(--accent-brass)' }}
          >
            {bst}
          </span>
        </div>
      )}

      <div className="space-y-1.5">
        {stats.map((stat) => {
          const pct = Math.min(100, Math.max(6, Math.round((stat.value / STAT_VISUAL_MAX) * 100)));
          const barColor = STAT_BAR_HEX[stat.key];
          const isNew = highlightKeys?.has(stat.key) ?? false;

          return (
            <div key={stat.key} className="grid grid-cols-[4rem_2.5rem_1fr] items-center gap-2">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                  {stat.labelZh}
                </span>
                {isNew && (
                  <span
                    className="rounded px-1 py-0.5 font-mono text-[9px] font-black"
                    style={{
                      backgroundColor: 'var(--accent-vermilion-soft)',
                      color: 'var(--accent-vermilion)',
                    }}
                  >
                    +
                  </span>
                )}
              </div>
              <span
                className="text-right font-mono text-xs font-black tabular-nums"
                style={{ color: 'var(--ink-primary)' }}
              >
                {stat.value}
              </span>
              <div
                className="h-2.5 overflow-hidden rounded-full"
                style={{
                  backgroundColor: 'var(--bg-card-subtle)',
                  border: '1px solid var(--border-soft)',
                }}
              >
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${pct}%`, backgroundColor: barColor }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
