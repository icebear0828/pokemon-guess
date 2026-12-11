import { describe, expect, it } from 'vitest';
import {
  calculateScore,
  calculateSessionScore,
  getDifficultyMultiplier,
  getPotentialScore,
} from '../src/index.js';

describe('scoring formula', () => {
  it('returns exact difficulty multipliers', () => {
    expect(getDifficultyMultiplier('easy')).toBe(0.8);
    expect(getDifficultyMultiplier('normal')).toBe(1.0);
    expect(getDifficultyMultiplier('hard')).toBe(1.5);
  });

  it('computes Math.round(stageBaseScore * difficultyMultiplier)', () => {
    // Normal (1.0x)
    expect(calculateScore(1000, 'normal')).toBe(1000);
    expect(calculateScore(800, 'normal')).toBe(800);
    expect(calculateScore(600, 'normal')).toBe(600);
    expect(calculateScore(450, 'normal')).toBe(450);
    expect(calculateScore(300, 'normal')).toBe(300);
    expect(calculateScore(150, 'normal')).toBe(150);

    // Easy (0.8x)
    expect(calculateScore(800, 'easy')).toBe(640);
    expect(calculateScore(600, 'easy')).toBe(480);
    expect(calculateScore(450, 'easy')).toBe(360);
    expect(calculateScore(300, 'easy')).toBe(240);
    expect(calculateScore(150, 'easy')).toBe(120);

    // Hard (1.5x)
    expect(calculateScore(1000, 'hard')).toBe(1500);
    expect(calculateScore(800, 'hard')).toBe(1200);
    expect(calculateScore(600, 'hard')).toBe(900);
    expect(calculateScore(300, 'hard')).toBe(450);
    expect(calculateScore(151, 'hard')).toBe(227); // 226.5 rounds to 227
  });

  it('returns potential score for each step across difficulties', () => {
    expect(getPotentialScore('normal', 1)).toBe(1000);
    expect(getPotentialScore('normal', 3)).toBe(600);
    expect(getPotentialScore('normal', 6)).toBe(150);

    expect(getPotentialScore('easy', 1)).toBe(640);
    expect(getPotentialScore('easy', 6)).toBe(120);

    expect(getPotentialScore('hard', 1)).toBe(1500);
    expect(getPotentialScore('hard', 4)).toBe(450);
    expect(getPotentialScore('hard', 5)).toBe(0);
  });

  it('awards 0 points when lost and step score when won', () => {
    expect(calculateSessionScore({ difficulty: 'normal', step: 3, won: true })).toBe(600);
    expect(calculateSessionScore({ difficulty: 'normal', step: 3, won: false })).toBe(0);
    expect(calculateSessionScore({ difficulty: 'hard', step: 1, won: true })).toBe(1500);
    expect(calculateSessionScore({ difficulty: 'hard', step: 4, won: false })).toBe(0);
    expect(calculateSessionScore({ difficulty: 'easy', step: 2, won: true })).toBe(480);
  });
});
