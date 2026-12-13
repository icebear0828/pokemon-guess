import {
  ALL_GENERATIONS,
  DIFFICULTY_META,
  GENERATION_REGIONS,
  type Difficulty,
  type Generation,
} from '@pokemon/shared';
import { useState } from 'react';
import { Check, Flame, SlidersHorizontal } from 'lucide-react';
import { Sheet } from '../../../shared/ui/Sheet';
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
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState(difficulty);
  const [chosen, setChosen] = useState(generations);

  function toggle(gen: Generation) {
    if (chosen.includes(gen)) {
      if (chosen.length > 1) setChosen(chosen.filter((g) => g !== gen));
    } else {
      setChosen([...chosen, gen].sort((a, b) => a - b));
    }
  }

  return (
    <div className="practice-inline">
      <span className="practice-meta">
        {DIFFICULTY_META[difficulty].shortLabelZh} ·{' '}
        {generations.length === 9 ? '全世代' : `${generations.length} 世代`} · 连胜
        <b className="practice-streak">
          <Flame size={14} aria-hidden="true" />
          {streak}
        </b>
      </span>
      <button
        className="practice-gear"
        disabled={isStarting}
        onClick={() => {
          setMode(difficulty);
          setChosen(generations);
          setOpen(true);
        }}
      >
        <SlidersHorizontal size={14} aria-hidden="true" />
        练习设置
      </button>
      {open && (
        <Sheet title="练习设置" close={() => setOpen(false)}>
          <h3>难度</h3>
          <div className="choices levels">
            {DIFFICULTIES.map((d) => (
              <button key={d} aria-pressed={d === mode} onClick={() => setMode(d)}>
                {DIFFICULTY_META[d].shortLabelZh}
              </button>
            ))}
          </div>
          <p>{mode === 'hard' ? '4 回合 · 随机变换剪影，最多显示 25%' : '6 回合 · 最多显示 50%'}</p>
          <h3>
            世代范围 <small>已选 {chosen.length} / 9</small>
            <button onClick={() => setChosen(ALL_GENERATIONS)}>全选</button>
          </h3>
          <div className="choices">
            {ALL_GENERATIONS.map((g) => (
              <button key={g} aria-pressed={chosen.includes(g)} onClick={() => toggle(g)}>
                {chosen.includes(g) && <Check size={13} aria-hidden="true" />}
                {formatGenerationRoman(g)} {GENERATION_REGIONS[g].regionZh.replace('地区', '')}
              </button>
            ))}
          </div>
          <p>确认后将开始新一局，当前未结束的对局不计胜负。</p>
          <div className="actions">
            <button className="btn-soft" onClick={() => setOpen(false)}>
              取消
            </button>
            <button
              className="btn-primary"
              disabled={isStarting}
              onClick={() => {
                setOpen(false);
                onChangeDifficulty(mode);
                onChangeGenerations([...chosen]);
                onStartNewRound();
              }}
            >
              确认开新局
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
