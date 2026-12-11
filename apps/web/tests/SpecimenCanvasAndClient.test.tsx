import './setup';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getStagePlan, type GameSessionResponse } from '@pokemon/shared';
import { SpecimenCanvas } from '../src/domains/game/components/SpecimenCanvas';
import { getOrCreateGuestToken } from '../src/domains/identity/api/guestToken';
import { gameApi } from '../src/domains/game/api/gameApi';

describe('SpecimenCanvas', () => {
  it('renders hardcore transform badge, 4-step stamp rail, and masked image URL', () => {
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
    expect(screen.getByText('Lv5+6')).toBeInTheDocument();
    expect(screen.getByText('1500')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAttribute('src', '/api/sessions/sess-hard-1/image?step=1');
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
