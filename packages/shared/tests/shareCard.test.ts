import { describe, expect, it } from 'vitest';
import { formatDiscordShareCard, type GuessRecord } from '../src/index.js';

const sampleGuesses: GuessRecord[] = [
  {
    step: 1,
    action: 'guess',
    guessedSlug: 'raichu',
    guessedNameZh: '雷丘',
    isCorrect: false,
    at: '2026-12-11T10:00:00.000Z',
  },
  {
    step: 2,
    action: 'hint',
    isCorrect: false,
    at: '2026-12-11T10:01:00.000Z',
  },
  {
    step: 3,
    action: 'guess',
    guessedSlug: 'pikachu',
    guessedNameZh: '皮卡丘',
    isCorrect: true,
    at: '2026-12-11T10:02:00.000Z',
  },
];

describe('Discord share card formatter', () => {
  it('matches the exact spec format for a winning daily challenge with streak', () => {
    const card = formatDiscordShareCard({
      mode: 'daily',
      dateKey: '2026-12-11',
      difficulty: 'normal',
      status: 'won',
      score: 600,
      maxSteps: 6,
      winningStageLabel: 'Lv3',
      guesses: sampleGuesses,
      streak: 5,
    });

    expect(card).toBe(
      [
        '🔴 宝可梦猜猜看 · 每日挑战 2026-12-11',
        '❌ ⏭️ ✅ ⬜ ⬜ ⬜  |  Lv3 猜中 · 600 分 🔥 连胜 5 天',
      ].join('\n'),
    );
    // Must never leak the Pokemon name or slug
    expect(card).not.toContain('皮卡丘');
    expect(card).not.toContain('pikachu');
  });

  it('formats a losing daily challenge cleanly without streak flame', () => {
    const lostGuesses: GuessRecord[] = [
      { step: 1, action: 'guess', guessedSlug: 'bulbasaur', isCorrect: false, at: '2026-12-11T00:00:00Z' },
      { step: 2, action: 'hint', isCorrect: false, at: '2026-12-11T00:01:00Z' },
      { step: 3, action: 'hint', isCorrect: false, at: '2026-12-11T00:02:00Z' },
      { step: 4, action: 'guess', guessedSlug: 'charmander', isCorrect: false, at: '2026-12-11T00:03:00Z' },
      { step: 5, action: 'guess', guessedSlug: 'squirtle', isCorrect: false, at: '2026-12-11T00:04:00Z' },
      { step: 6, action: 'guess', guessedSlug: 'eevee', isCorrect: false, at: '2026-12-11T00:05:00Z' },
    ];

    const card = formatDiscordShareCard({
      mode: 'daily',
      dateKey: '2026-12-11',
      difficulty: 'normal',
      status: 'lost',
      score: 0,
      maxSteps: 6,
      guesses: lostGuesses,
      streak: 0,
    });

    expect(card).toBe(
      [
        '🔴 宝可梦猜猜看 · 每日挑战 2026-12-11',
        '❌ ⏭️ ⏭️ ❌ ❌ ❌  |  未猜中 · 0 分',
      ].join('\n'),
    );
  });

  it('formats endless hard mode with 4 tiles and endless streak wording', () => {
    const hardGuesses: GuessRecord[] = [
      { step: 1, action: 'hint', isCorrect: false, at: '2026-12-11T00:00:00Z' },
      { step: 2, action: 'guess', guessedSlug: 'mew', isCorrect: false, at: '2026-12-11T00:01:00Z' },
      { step: 3, action: 'guess', guessedSlug: 'mewtwo', isCorrect: true, at: '2026-12-11T00:02:00Z' },
    ];

    const card = formatDiscordShareCard({
      mode: 'endless',
      dateKey: null,
      difficulty: 'hard',
      status: 'won',
      score: 900,
      maxSteps: 4,
      winningStageLabel: 'Lv3',
      guesses: hardGuesses,
      streak: 3,
    });

    expect(card).toBe(
      [
        '🔴 宝可梦猜猜看 · 自由模式（硬核）',
        '⏭️ ❌ ✅ ⬜  |  Lv3 猜中 · 900 分 🔥 连胜 3 局',
      ].join('\n'),
    );
  });

  it('derives winning stage label automatically from difficulty when omitted', () => {
    const card = formatDiscordShareCard({
      mode: 'endless',
      dateKey: null,
      difficulty: 'easy',
      status: 'won',
      score: 640,
      maxSteps: 6,
      guesses: [
        { step: 1, action: 'guess', guessedSlug: 'pikachu', isCorrect: true, at: '2026-12-11T00:00:00Z' },
      ],
    });

    expect(card).toBe(
      [
        '🔴 宝可梦猜猜看 · 自由模式（简单）',
        '✅ ⬜ ⬜ ⬜ ⬜ ⬜  |  Lv2 猜中 · 640 分',
      ].join('\n'),
    );
  });
});
