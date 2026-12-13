import './setup';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getStagePlan, type GameSessionResponse } from '@pokemon/shared';
import { SpecimenCanvas } from '../src/domains/game/components/SpecimenCanvas';
import { getOrCreateGuestToken } from '../src/domains/identity/api/guestToken';
import { gameApi } from '../src/domains/game/api/gameApi';

describe('SpecimenCanvas', () => {
  it('renders unified HUD ribbon with score, visual try pips, hardcore transform badge, and masked image URL', () => {
    const hardcoreSession: GameSessionResponse = {
      id: 'sess-hard-1',
      mode: 'endless',
      dateKey: null,
      difficulty: 'hard',
      generations: [1, 2, 3],
      status: 'playing',
      currentStep: 1,
      maxSteps: 4,
      remainingTries: 4,
      stagePlan: getStagePlan('hard').map((step) => ({
        ...step,
        unlockedLevels: [...step.unlockedLevels],
      })),
      currentPotentialScore: 1500,
      score: 0,
      hardcoreTransform: 'rot90',
      imageUrl: '/api/sessions/sess-hard-1/image?step=1',
      clues: {},
      guesses: [],
      startedAt: '2026-12-11T10:00:00Z',
      finishedAt: null,
    };

    render(<SpecimenCanvas session={hardcoreSession} />);

    expect(screen.getByText(/顺时针旋转 90°/)).toBeInTheDocument();
    expect(screen.getByText('剩余 4 次机会')).toBeInTheDocument();
    expect(screen.getAllByTestId('step-pip')).toHaveLength(4);
    expect(screen.queryByRole('heading', { name: '谁在草丛里？' })).not.toBeInTheDocument();
    expect(screen.getByText('1500')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAttribute(
      'src',
      '/api/sessions/sess-hard-1/image?step=1',
    );
  });

  it('shows celebratory banner and official reveal image once the round ends', () => {
    const wonSession: GameSessionResponse = {
      id: 'sess-daily-won',
      mode: 'daily',
      dateKey: '2026-12-12',
      difficulty: 'normal',
      generations: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      status: 'won',
      currentStep: 2,
      maxSteps: 6,
      remainingTries: 4,
      stagePlan: getStagePlan('normal').map((step) => ({
        ...step,
        unlockedLevels: [...step.unlockedLevels],
      })),
      currentPotentialScore: 800,
      score: 800,
      hardcoreTransform: 'none',
      imageUrl: '/api/sessions/sess-daily-won/image?step=reveal',
      clues: {},
      guesses: [],
      startedAt: '2026-12-12T10:00:00Z',
      finishedAt: '2026-12-12T10:00:20Z',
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
        abilities: ['静电'],
        debutGames: ['红', '绿'],
        evolutionHintZh: '皮丘 → 皮卡丘 → 雷丘',
        flavorTextZh: '两颊储电的宝可梦。',
        flavorTextEn: 'Stores electricity in its cheeks.',
        mediaAppearances: [],
        revealImageUrl: '/api/sessions/sess-daily-won/image?step=reveal',
      },
    };

    render(<SpecimenCanvas session={wonSession} />);

    expect(screen.getByText('猜对了！')).toBeInTheDocument();
    expect(screen.getByText('800')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '皮卡丘' })).toHaveAttribute(
      'src',
      '/api/sessions/sess-daily-won/image?step=reveal',
    );
  });
});

describe('guestToken & gameApi', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('persists guest token in localStorage and sends X-Guest-Token header on session creation', async () => {
    const tokenA = getOrCreateGuestToken();
    const tokenB = getOrCreateGuestToken();
    expect(tokenA).toBe(tokenB);
    expect(tokenA.startsWith('guest_')).toBe(true);

    const mockResponseBody: GameSessionResponse = {
      id: 'sess-mock-1',
      mode: 'daily',
      dateKey: '2026-12-11',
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
      imageUrl: '/api/sessions/sess-mock-1/image?step=1',
      clues: {},
      guesses: [],
      startedAt: '2026-12-11T10:00:00Z',
      finishedAt: null,
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(mockResponseBody),
    });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const session = await gameApi.createSession({ mode: 'daily', difficulty: 'normal' });
      expect(session.id).toBe('sess-mock-1');
      const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
      const headers = init?.headers as Record<string, string> | undefined;
      expect(headers?.['X-Guest-Token']).toBe(tokenA);
      expect(init?.credentials).toBe('include');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
