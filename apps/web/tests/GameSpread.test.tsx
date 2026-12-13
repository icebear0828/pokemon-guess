import './setup';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getStagePlan, type GameSessionResponse } from '@pokemon/shared';
import { GameSpread } from '../src/domains/game/components/GameSpread';

function makeSession(overrides: Partial<GameSessionResponse> = {}): GameSessionResponse {
  return {
    id: 'sess-spread-1',
    mode: 'daily',
    dateKey: '2026-12-12',
    difficulty: 'normal',
    generations: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    status: 'playing',
    currentStep: 1,
    maxSteps: 6,
    remainingTries: 6,
    stagePlan: getStagePlan('normal').map((step) => ({
      ...step,
      unlockedLevels: [...step.unlockedLevels],
    })),
    currentPotentialScore: 1000,
    score: 0,
    hardcoreTransform: 'none',
    imageUrl: '/api/sessions/sess-spread-1/image?step=1',
    clues: {},
    guesses: [],
    startedAt: '2026-12-12T10:00:00Z',
    finishedAt: null,
    ...overrides,
  };
}

describe('GameSpread dynamic focus layout', () => {
  it('uses centered open-meadow focus on step 1 with no clues or wrong guesses', () => {
    const { container } = render(
      <GameSpread
        session={makeSession()}
        catalog={[]}
        isLoadingCatalog={false}
        isSubmitting={false}
        actionError={null}
        onSubmitGuess={vi.fn()}
        onRequestHint={vi.fn()}
        onPlayAgain={vi.fn()}
        isGuest={true}
        onPromptLogin={vi.fn()}
      />,
    );

    const encounter = container.querySelector('.encounter');
    expect(encounter).toHaveAttribute('data-focus', 'center');
    expect(screen.queryByLabelText('野外观察笔记')).not.toBeInTheDocument();
  });

  it('transitions to split focus and mounts persistent observation card once a clue unlocks', () => {
    const { container } = render(
      <GameSpread
        session={makeSession({
          currentStep: 2,
          remainingTries: 5,
          currentPotentialScore: 800,
          clues: {
            lv2: {
              zhCharCount: 4,
              enCharCount: 6,
              generation: 2,
              regionZh: '城都地区',
              regionEn: 'Johto',
            },
          },
        })}
        catalog={[]}
        isLoadingCatalog={false}
        isSubmitting={false}
        actionError={null}
        onSubmitGuess={vi.fn()}
        onRequestHint={vi.fn()}
        onPlayAgain={vi.fn()}
        isGuest={true}
        onPromptLogin={vi.fn()}
      />,
    );

    const encounter = container.querySelector('.encounter');
    expect(encounter).toHaveAttribute('data-focus', 'split');
    const card = screen.getByLabelText('野外观察笔记');
    expect(card).toBeInTheDocument();
    expect(within(card).getByText(/城都地区/)).toBeInTheDocument();
  });

  it('transitions to split focus with in-place full Pokédex card on finish even after step-1 win', () => {
    const { container } = render(
      <GameSpread
        session={makeSession({
          status: 'won',
          score: 1000,
          answer: {
            slug: 'scizor',
            dexNumber: 212,
            generation: 2,
            regionZh: '城都地区',
            regionEn: 'Johto',
            nameZhHans: '巨钳螳螂',
            nameZhHant: '巨鉗螳螂',
            nameEn: 'Scizor',
            genusZh: '钳子宝可梦',
            genusEn: 'Pincer Pokémon',
            types: ['bug', 'steel'],
            typesZh: ['虫', '钢'],
            stats: { hp: 70, atk: 130, def: 100, spa: 55, spd: 80, spe: 65, bst: 500 },
            abilities: ['虫之预感', '技术高手'],
            debutGames: ['金', '银'],
            evolutionHintZh: '飞天螳螂 → 巨钳螳螂',
            flavorTextZh: '拥有钢铁般坚硬的身体。',
            flavorTextEn: 'It has a steel-hard body.',
            mediaAppearances: [],
            revealImageUrl: '/api/sessions/sess-spread-1/image?step=reveal',
          },
        })}
        catalog={[]}
        isLoadingCatalog={false}
        isSubmitting={false}
        actionError={null}
        onSubmitGuess={vi.fn()}
        onRequestHint={vi.fn()}
        onPlayAgain={vi.fn()}
        isGuest={true}
        onPromptLogin={vi.fn()}
      />,
    );

    const encounter = container.querySelector('.encounter');
    expect(encounter).toHaveAttribute('data-focus', 'split');
    expect(screen.getByLabelText('完整图鉴档案')).toBeInTheDocument();
    expect(screen.getByText('Scizor')).toBeInTheDocument();
  });
});
