import type {
  Difficulty,
  GameSessionResponse,
  Generation,
  PokemonSearchItem,
} from '@pokemon/shared';
import { EndlessControlStrip } from '../domains/game/components/EndlessControlStrip';
import { GameSpread } from '../domains/game/components/GameSpread';
import { useEndlessSession } from '../domains/game/hooks/useGameSession';

interface EndlessPageProps {
  readonly catalog: readonly PokemonSearchItem[];
  readonly isLoadingCatalog: boolean;
  readonly isGuest: boolean;
  readonly difficulty: Difficulty;
  readonly generations: readonly Generation[];
  readonly roundNonce: number;
  readonly localStreak: number;
  readonly onChangeDifficulty: (difficulty: Difficulty) => void;
  readonly onChangeGenerations: (generations: Generation[]) => void;
  readonly onStartNewRound: () => void;
  readonly onStreakChange: (nextStreak: number) => void;
  readonly onPromptLogin: () => void;
}

export function EndlessPage({
  catalog,
  isLoadingCatalog,
  isGuest,
  difficulty,
  generations,
  roundNonce,
  localStreak,
  onChangeDifficulty,
  onChangeGenerations,
  onStartNewRound,
  onStreakChange,
  onPromptLogin,
}: EndlessPageProps) {
  const endless = useEndlessSession(
    { roundNonce, difficulty, generations },
    {
      onFinished: (updated) => {
        if (updated.streak !== undefined) {
          onStreakChange(updated.streak);
        } else if (updated.status === 'won') {
          onStreakChange(localStreak + 1);
        } else {
          onStreakChange(0);
        }
      },
    },
  );

  const session = endless.session;
  const effectiveStreak = session?.streak ?? localStreak;
  const displaySession: GameSessionResponse | undefined = session
    ? { ...session, streak: effectiveStreak }
    : undefined;

  const controls = (
    <EndlessControlStrip
      difficulty={difficulty}
      generations={generations}
      streak={effectiveStreak}
      isStarting={endless.isFetching || endless.isSubmitting}
      onChangeDifficulty={(nextDifficulty) => {
        endless.clearError();
        onChangeDifficulty(nextDifficulty);
      }}
      onChangeGenerations={(nextGenerations) => {
        endless.clearError();
        onChangeGenerations(nextGenerations);
      }}
      onStartNewRound={() => {
        endless.clearError();
        onStartNewRound();
      }}
    />
  );

  if (endless.isLoading) {
    return (
      <div role="status" className="loading-stage">
        正在进入原野…
      </div>
    );
  }
  if (endless.isError || !displaySession) {
    return (
      <section className="game-card error-card">
        <div className="mb-4 flex justify-center">{controls}</div>
        <h2 role="alert">无法载入自由练习</h2>
        <button className="btn-soft" onClick={() => void endless.refetch()}>
          重新加载
        </button>
      </section>
    );
  }
  return (
    <GameSpread
      controls={controls}
      session={displaySession}
      catalog={catalog}
      isLoadingCatalog={isLoadingCatalog}
      isSubmitting={endless.isSubmitting}
      actionError={endless.actionError}
      onSubmitGuess={(slug) => endless.submitGuess(displaySession.id, slug)}
      onRequestHint={() => endless.requestHint(displaySession.id)}
      onPlayAgain={() => {
        endless.clearError();
        onStartNewRound();
      }}
      playAgainLabel="再来一局"
      isGuest={isGuest}
      onPromptLogin={onPromptLogin}
    />
  );
}
