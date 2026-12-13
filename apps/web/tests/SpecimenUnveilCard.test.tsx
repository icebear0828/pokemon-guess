import './setup';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getStagePlan, type GameSessionResponse } from '@pokemon/shared';
import { SpecimenUnveilCard } from '../src/domains/game/components/SpecimenUnveilCard';

const WON_SESSION: GameSessionResponse = {
  id: 'sess-daily-1',
  mode: 'daily',
  dateKey: '2026-12-11',
  difficulty: 'normal',
  generations: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  status: 'won',
  currentStep: 3,
  maxSteps: 6,
  remainingTries: 3,
  stagePlan: getStagePlan('normal').map((step) => ({
    ...step,
    unlockedLevels: [...step.unlockedLevels],
  })),
  currentPotentialScore: 600,
  score: 600,
  hardcoreTransform: 'none',
  imageUrl: '/api/sessions/sess-daily-1/image?step=reveal',
  clues: {},
  guesses: [
    {
      step: 1,
      action: 'guess',
      guessedSlug: 'raichu',
      guessedNameZh: '雷丘',
      guessedNameEn: 'Raichu',
      guessedDexNumber: 26,
      isCorrect: false,
      at: '2026-12-11T10:00:00Z',
    },
    {
      step: 2,
      action: 'hint',
      isCorrect: false,
      at: '2026-12-11T10:00:10Z',
    },
    {
      step: 3,
      action: 'guess',
      guessedSlug: 'pikachu',
      guessedNameZh: '皮卡丘',
      guessedNameEn: 'Pikachu',
      guessedDexNumber: 25,
      isCorrect: true,
      at: '2026-12-11T10:00:20Z',
    },
  ],
  startedAt: '2026-12-11T10:00:00Z',
  finishedAt: '2026-12-11T10:00:20Z',
  streak: 5,
  answer: {
    slug: 'pikachu',
    dexNumber: 25,
    generation: 1,
    regionZh: '关都地区',
    regionEn: 'Kanto',
    nameZhHans: '皮卡丘',
    nameZhHant: '皮卡丘',
    nameEn: 'Pikachu',
    genusZh: '鼠宝可梦',
    genusEn: 'Mouse Pokémon',
    types: ['electric'],
    typesZh: ['电'],
    stats: { hp: 35, atk: 55, def: 40, spa: 50, spd: 50, spe: 90, bst: 320 },
    abilities: ['静电', '避雷针'],
    debutGames: ['红', '绿'],
    evolutionHintZh: '皮丘 → 皮卡丘 → 雷丘',
    flavorTextZh: '两颊上有储存电力的囊袋，生气时会一口气释放出来。',
    flavorTextEn: 'It has small electric sacs on both its cheeks.',
    mediaAppearances: [
      {
        type: 'movie',
        title: '名侦探皮卡丘',
        year: 2019,
        roleNote: '主角搭档侦探。',
      },
    ],
    revealImageUrl: '/api/sessions/sess-daily-1/image?step=reveal',
  },
};

describe('SpecimenUnveilCard (zero-modal in-place Pokédex reveal)', () => {
  it('renders full Pokédex reveal dossier directly without needing a modal, copies Discord share card, and triggers play again', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const onPlayAgain = vi.fn();
    const onCopied = vi.fn();

    render(
      <SpecimenUnveilCard
        session={WON_SESSION}
        onPlayAgain={onPlayAgain}
        playAgainLabel="去自由练习继续刷题"
        onCopied={onCopied}
      />,
    );

    // Full Pokédex info is visible immediately in place (zero modal click required)
    expect(screen.queryByRole('button', { name: '查看图鉴' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('完整图鉴档案')).toBeInTheDocument();
    expect(screen.getAllByText('皮卡丘').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Pikachu')).toBeInTheDocument();
    expect(screen.getByText('名侦探皮卡丘')).toBeInTheDocument();
    expect(screen.getByText('320')).toBeInTheDocument();
    expect(screen.getByText('× 雷丘')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /复制 Discord 战绩卡/ }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    const copied = writeText.mock.calls[0]?.[0] as string;
    expect(copied).toContain('每日挑战 2026-12-11');
    expect(copied).toContain('Lv3 猜中 · 600 分');
    expect(onCopied).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /去自由练习继续刷题/ }));
    expect(onPlayAgain).toHaveBeenCalledTimes(1);
  });
});
