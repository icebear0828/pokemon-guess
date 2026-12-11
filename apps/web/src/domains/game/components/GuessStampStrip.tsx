import type { GuessRecord, StagePlanStep } from '@pokemon/shared';
import { Check, FastForward, X } from 'lucide-react';
import { formatDexNumber } from '../../../shared/lib/format';

interface GuessStampStripProps {
  readonly guesses: readonly GuessRecord[];
  readonly stagePlan: readonly StagePlanStep[];
}

export function GuessStampStrip({ guesses, stagePlan }: GuessStampStripProps) {
  if (guesses.length === 0) {
    return null;
  }

  return (
    <div className="editorial-card-soft rounded-xl p-3">
      <div className="mb-2 flex items-center justify-between">
        <span
          className="font-mono text-[11px] font-bold tracking-wider uppercase"
          style={{ color: 'var(--ink-muted)' }}
        >
          鉴定记录 ({guesses.length})
        </span>
        <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          仅判对错 · 不剧透属性
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {guesses.map((record, index) => {
          const stepLabel = stagePlan[record.step - 1]?.label ?? `Lv${record.step}`;

          if (record.isCorrect) {
            return (
              <span
                key={`${record.step}-${index}`}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--accent-emerald-soft)',
                  color: 'var(--accent-emerald)',
                  border: '1px solid var(--accent-emerald-border)',
                }}
              >
                <Check className="h-3.5 w-3.5" />
                <span className="font-mono text-[10px]">{stepLabel}</span>
                <span>{record.guessedNameZh ?? record.guessedSlug}</span>
              </span>
            );
          }

          if (record.action === 'hint') {
            return (
              <span
                key={`${record.step}-${index}`}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--accent-brass-soft)',
                  color: 'var(--accent-brass)',
                  border: '1px solid var(--accent-brass-border)',
                }}
              >
                <FastForward className="h-3 w-3" />
                <span className="font-mono text-[10px]">{stepLabel}</span>
                <span>跳过要提示</span>
              </span>
            );
          }

          return (
            <span
              key={`${record.step}-${index}`}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--accent-vermilion-soft)',
                color: 'var(--accent-vermilion)',
                border: '1px solid var(--accent-vermilion-border)',
              }}
            >
              <X className="h-3.5 w-3.5" />
              <span className="font-mono text-[10px]">{stepLabel}</span>
              <span className="line-through decoration-current/60">
                {record.guessedDexNumber ? `${formatDexNumber(record.guessedDexNumber)} ` : ''}
                {record.guessedNameZh ?? record.guessedSlug ?? '未知'}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
