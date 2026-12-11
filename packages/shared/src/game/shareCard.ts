import type { Difficulty, GameMode } from '../schemas/common.js';
import type { GuessRecord } from '../schemas/session.js';
import { getStepConfig } from './ladder.js';
import { DIFFICULTY_META } from './regions.js';

export interface DiscordShareCardInput {
  readonly mode: GameMode;
  readonly dateKey?: string | null;
  readonly difficulty: Difficulty;
  readonly status: 'won' | 'lost';
  readonly score: number;
  readonly maxSteps: number;
  readonly winningStageLabel?: string;
  readonly guesses: readonly GuessRecord[];
  readonly streak?: number;
}

export function formatGuessTiles(guesses: readonly GuessRecord[], maxSteps: number): string {
  const tiles: string[] = [];
  for (let i = 0; i < maxSteps; i += 1) {
    const record = guesses[i];
    if (!record) {
      tiles.push('⬜');
    } else if (record.isCorrect) {
      tiles.push('✅');
    } else if (record.action === 'hint') {
      tiles.push('⏭️');
    } else {
      tiles.push('❌');
    }
  }
  return tiles.join(' ');
}

export function formatDiscordShareCard(input: DiscordShareCardInput): string {
  const header =
    input.mode === 'daily'
      ? `🔴 宝可梦猜猜看 · 每日挑战 ${input.dateKey ?? ''}`.trim()
      : `🔴 宝可梦猜猜看 · 自由模式（${DIFFICULTY_META[input.difficulty].labelZh}）`;

  const tiles = formatGuessTiles(input.guesses, input.maxSteps);

  let resultText: string;
  if (input.status === 'won') {
    const winningGuess = input.guesses.find((g) => g.isCorrect);
    const derivedLabel = winningGuess
      ? getStepConfig(input.difficulty, winningGuess.step)?.label ?? `Lv${winningGuess.step}`
      : 'Lv1';
    const stageLabel = input.winningStageLabel ?? derivedLabel;
    resultText = `${stageLabel} 猜中 · ${input.score} 分`;
  } else {
    resultText = '未猜中 · 0 分';
  }

  const streakUnit = input.mode === 'daily' ? '天' : '局';
  const streakSuffix =
    input.streak !== undefined && input.streak > 0
      ? ` 🔥 连胜 ${input.streak} ${streakUnit}`
      : '';

  return `${header}\n${tiles}  |  ${resultText}${streakSuffix}`;
}
