import {
  ALL_GENERATIONS,
  DIFFICULTY_META,
  GENERATION_REGIONS,
  type Difficulty,
  type Generation,
} from '@pokemon/shared';
import { Flame, Layers, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { formatGenerationRoman } from '../../../shared/lib/format';

interface EndlessControlStripProps {
  readonly difficulty: Difficulty;
  readonly generations: readonly Generation[];
  readonly streak: number;
  readonly isStarting: boolean;
  readonly onChangeDifficulty: (difficulty: Difficulty) => void;
  readonly onChangeGenerations: (generations: Generation[]) => void;
  readonly onStartNewRound: () => void;
}

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'] as const;

export function EndlessControlStrip({
  difficulty,
  generations,
  streak,
  isStarting,
  onChangeDifficulty,
  onChangeGenerations,
  onStartNewRound,
}: EndlessControlStripProps) {
  const selectedSet = new Set<Generation>(generations);
  const isAllSelected = generations.length === ALL_GENERATIONS.length;

  function handleToggleGeneration(gen: Generation) {
    if (selectedSet.has(gen)) {
      if (selectedSet.size <= 1) {
        return;
      }
      onChangeGenerations(generations.filter((g) => g !== gen));
    } else {
      onChangeGenerations([...generations, gen].sort((a, b) => a - b));
    }
  }

  return (
    <section
      aria-label="自由练习控制台"
      className="editorial-card space-y-2.5 rounded-2xl px-4 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Difficulty Selector Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1 text-xs font-black"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: 'var(--accent-vermilion)' }} />
            难度
          </span>

          <div
            className="inline-flex flex-wrap gap-1 rounded-xl p-1"
            style={{
              backgroundColor: 'var(--bg-card-subtle)',
              border: '1px solid var(--border-soft)',
            }}
          >
            {DIFFICULTIES.map((diff) => {
              const meta = DIFFICULTY_META[diff];
              const isActive = diff === difficulty;
              const activeBg =
                diff === 'hard'
                  ? 'var(--accent-vermilion)'
                  : diff === 'easy'
                    ? 'var(--accent-emerald)'
                    : 'var(--ink-primary)';
              const activeFg = diff === 'normal' ? 'var(--ink-inverse)' : '#FFFFFF';

              return (
                <button
                  key={diff}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onChangeDifficulty(diff)}
                  className="rounded-lg px-2.5 py-1 text-xs font-black transition"
                  style={
                    isActive
                      ? {
                          backgroundColor: activeBg,
                          color: activeFg,
                          border: '1px solid #1C1917',
                        }
                      : {
                          color: 'var(--ink-secondary)',
                          border: '1px solid transparent',
                        }
                  }
                >
                  {meta.shortLabelZh}
                </button>
              );
            })}
          </div>

          <span className="hidden text-xs xl:inline" style={{ color: 'var(--ink-muted)' }}>
            {DIFFICULTY_META[difficulty].descriptionZh}
          </span>
        </div>

        {/* Live Streak Badge + Next Round Button */}
        <div className="flex items-center gap-2.5">
          <div
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1"
            style={{
              backgroundColor: 'var(--accent-brass-soft)',
              border: '1px solid var(--accent-brass-border)',
            }}
          >
            <Flame className="h-4 w-4" style={{ color: 'var(--accent-vermilion)' }} />
            <span className="text-[11px] font-bold" style={{ color: 'var(--accent-brass)' }}>
              连胜
            </span>
            <span
              className="font-mono text-base font-black tabular-nums"
              style={{ color: 'var(--accent-brass)' }}
            >
              {streak}
            </span>
          </div>

          <button
            type="button"
            disabled={isStarting}
            onClick={onStartNewRound}
            className="editorial-button-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isStarting ? 'animate-spin' : ''}`} />
            <span>{isStarting ? '抽题中...' : '下一题'}</span>
          </button>
        </div>
      </div>

      {/* Compact Generation Multi-Select Chips */}
      <div
        className="flex flex-wrap items-center gap-1.5 border-t pt-2.5"
        style={{ borderColor: 'var(--border-muted)' }}
      >
        <span
          className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold"
          style={{ color: 'var(--ink-muted)' }}
        >
          <Layers className="h-3.5 w-3.5" />
          世代 ({generations.length}/9)
        </span>

        <button
          type="button"
          onClick={() => onChangeGenerations([...ALL_GENERATIONS])}
          className="rounded-md px-2 py-0.5 text-[11px] font-black transition"
          style={
            isAllSelected
              ? {
                  backgroundColor: 'var(--accent-vermilion)',
                  color: '#FFFFFF',
                  border: '1px solid #1C1917',
                }
              : {
                  backgroundColor: 'var(--bg-card-subtle)',
                  color: 'var(--ink-secondary)',
                  border: '1px solid var(--border-soft)',
                }
          }
        >
          全选
        </button>

        {ALL_GENERATIONS.map((gen) => {
          const info = GENERATION_REGIONS[gen];
          const isSelected = selectedSet.has(gen);
          return (
            <button
              key={gen}
              type="button"
              aria-pressed={isSelected}
              onClick={() => handleToggleGeneration(gen)}
              className="rounded-md px-2 py-0.5 text-[11px] font-bold transition"
              style={
                isSelected
                  ? {
                      backgroundColor: 'var(--bg-card)',
                      color: 'var(--ink-primary)',
                      border: '1.5px solid var(--border-strong)',
                    }
                  : {
                      backgroundColor: 'var(--bg-card-subtle)',
                      color: 'var(--ink-muted)',
                      border: '1px solid var(--border-soft)',
                      opacity: 0.72,
                    }
              }
            >
              <span className="font-mono font-black">{formatGenerationRoman(gen)}</span>{' '}
              <span>{info.regionZh.replace('地区', '')}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
