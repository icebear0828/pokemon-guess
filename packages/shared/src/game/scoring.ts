import type { Difficulty } from '../schemas/common.js';
import { getStepConfig } from './ladder.js';
import { DIFFICULTY_META } from './regions.js';

export function getDifficultyMultiplier(difficulty: Difficulty): number {
  return DIFFICULTY_META[difficulty].multiplier;
}

export function calculateScore(stageBaseScore: number, difficulty: Difficulty): number {
  if (stageBaseScore <= 0) {
    return 0;
  }
  return Math.round(stageBaseScore * getDifficultyMultiplier(difficulty));
}

export function getPotentialScore(difficulty: Difficulty, step: number): number {
  const stepConfig = getStepConfig(difficulty, step);
  if (!stepConfig) {
    return 0;
  }
  return calculateScore(stepConfig.baseScore, difficulty);
}

export interface SessionScoreInput {
  readonly difficulty: Difficulty;
  readonly step: number;
  readonly won: boolean;
}

export function calculateSessionScore(input: SessionScoreInput): number {
  if (!input.won) {
    return 0;
  }
  return getPotentialScore(input.difficulty, input.step);
}
