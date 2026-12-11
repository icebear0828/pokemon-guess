import type { GameSessionResponse } from '@pokemon/shared';
import type { PokemonEntry } from '../../domain/catalog/PokemonEntry.js';
import type { GameSession } from '../../domain/game/GameSession.js';
import { HintLadderPolicy } from '../../domain/game/HintLadderPolicy.js';
import type { GameSessionRepository } from '../../domain/game/ports.js';
import type { PlayerStatsRepository } from '../../domain/ranking/ports.js';
import type { HmacSignerPort } from '../../domain/shared/ports.js';

export async function resolveSessionStreak(
  session: GameSession,
  sessionRepo: GameSessionRepository,
  statsRepo: PlayerStatsRepository,
): Promise<number | undefined> {
  if (session.userId !== null) {
    const stats = await statsRepo.findByDiscordId(session.userId);
    if (!stats) {
      return 0;
    }
    return stats.getStreak(session.mode);
  }

  if (session.guestToken !== null) {
    return sessionRepo.computeGuestStreak(session.guestToken, session.mode);
  }

  return undefined;
}

export function presentGameSession(params: {
  readonly session: GameSession;
  readonly pokemon: PokemonEntry;
  readonly streak?: number;
  readonly signer: HmacSignerPort;
}): GameSessionResponse {
  const { session, pokemon, streak, signer } = params;
  const clues = HintLadderPolicy.buildClues(
    pokemon,
    session.getUnlockedLevels(),
    session.maskSeed,
    signer,
  );

  const response: GameSessionResponse = {
    id: session.id,
    mode: session.mode,
    dateKey: session.dateKey,
    difficulty: session.difficulty,
    generations: [...session.generations],
    status: session.status,
    currentStep: session.currentStep,
    maxSteps: session.maxSteps,
    remainingTries: session.getRemainingTries(),
    stagePlan: session.stagePlan.map((step) => ({
      ...step,
      unlockedLevels: [...step.unlockedLevels],
    })),
    currentPotentialScore: session.getCurrentPotentialScore(),
    score: session.score,
    hardcoreTransform: session.hardcoreTransform,
    imageUrl: session.getImageUrl(),
    clues,
    guesses: session.guesses.map((g) => ({ ...g })),
    startedAt: session.startedAt,
    finishedAt: session.finishedAt,
  };

  if (streak !== undefined) {
    response.streak = streak;
  }

  // Strict anti-spoiler invariant: NEVER attach answer while status === 'playing'
  if (session.isFinished()) {
    response.answer = HintLadderPolicy.buildAnswer(pokemon, session.id, session.maskSeed, signer);
  }

  return response;
}
